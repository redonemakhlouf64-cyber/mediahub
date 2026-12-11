#!/usr/bin/env python3
"""Merge research fragments into the canonical repository directory.

Reads research/_fragments/batch-*.json, validates every record against the
required schema, deduplicates by repository name, sorts by category/stars and
writes:

  research/repository-directory.json   (machine-readable)
  research/repository-directory.md     (human-readable)
  reports/repository-audit.json        (summary counts for reports/

Working fragments are gitignored (merged outputs are committed), so when no
fragments are present — e.g. on CI — the script validates the committed
repository-directory.json against the same schema instead of failing.

Usage:  python3 scripts/merge_research.py
"""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRAGMENTS = ROOT / "research" / "_fragments"
OUT_JSON = ROOT / "research" / "repository-directory.json"
OUT_MD = ROOT / "research" / "repository-directory.md"
OUT_AUDIT = ROOT / "reports" / "repository-audit.json"

REQUIRED_KEYS = {
    "name", "url", "description", "category", "primaryLanguage", "license",
    "lastMeaningfulUpdate", "releaseActivity", "stars", "forks",
    "installComplexity", "dependencies", "cpu", "gpu", "vramGb",
    "browserCapable", "runsLocally", "requiresApiCredentials",
    "requiresPaidService", "worksOffline", "suitableForProduction",
    "securityRisks", "licenseCompatibility", "integrationStrategy",
    "recommendedModule", "auditNotes",
}
BOOL_KEYS = {
    "browserCapable", "runsLocally", "requiresApiCredentials",
    "requiresPaidService", "worksOffline",
}
VALID_ACTIVITY = {"active", "occasional", "stale", "none"}
VALID_COMPLEXITY = {"low", "medium", "high"}
VALID_GPU = {"none", "optional", "required"}
VALID_PROD = {"yes", "conditional", "no"}


def validate_record(rec: dict, where: str) -> tuple[list[str], bool]:
    """Validate one record. Returns (errors, include_in_output).

    include is False only when required keys are missing (the record cannot
    be used downstream); other errors are reported but keep the record.
    """
    if not isinstance(rec, dict):
        return [f"{where}: record must be an object"], False
    missing = REQUIRED_KEYS - set(rec)
    if missing:
        return [f"{where} ({rec.get('name', '?')}): missing keys {sorted(missing)}"], False
    errors: list[str] = []
    for k in BOOL_KEYS:
        if not isinstance(rec[k], bool):
            errors.append(f"{where} ({rec['name']}): {k} must be bool")
    if rec["releaseActivity"] not in VALID_ACTIVITY:
        errors.append(f"{where} ({rec['name']}): bad releaseActivity")
    if rec["installComplexity"] not in VALID_COMPLEXITY:
        errors.append(f"{where} ({rec['name']}): bad installComplexity")
    if rec["gpu"] not in VALID_GPU:
        errors.append(f"{where} ({rec['name']}): bad gpu")
    if rec["suitableForProduction"] not in VALID_PROD:
        errors.append(f"{where} ({rec['name']}): bad suitableForProduction")
    if not isinstance(rec["stars"], int) or not isinstance(rec["forks"], int):
        errors.append(f"{where} ({rec['name']}): stars/forks must be int")
    if not str(rec["url"]).startswith("https://github.com/"):
        errors.append(f"{where} ({rec['name']}): url must be a GitHub URL")
    return errors, True


def load_records() -> tuple[list[dict] | None, list[str]]:
    """Load fragment files. Returns (None, []) when no fragments exist."""
    records: list[dict] = []
    errors: list[str] = []
    # models.json uses a different schema and is handled by build_model_directory
    files = sorted(f for f in FRAGMENTS.glob("*.json") if f.name != "models.json")
    if not files:
        return None, []
    for f in files:
        try:
            data = json.loads(f.read_text(encoding="utf-8"))
        except json.JSONDecodeError as exc:
            errors.append(f"{f.name}: invalid JSON — {exc}")
            continue
        if not isinstance(data, list):
            errors.append(f"{f.name}: root must be an array")
            continue
        for i, rec in enumerate(data):
            rec_errors, include = validate_record(rec, f"{f.name}[{i}]")
            errors.extend(rec_errors)
            if include:
                records.append(rec)
    return records, errors


def validate_committed() -> None:
    """No fragments on disk (CI): validate the committed directory instead.

    The working fragments are gitignored by design, so this path keeps the
    schema gate meaningful on checkouts that only contain merged outputs.
    """
    if not OUT_JSON.exists():
        print(f"Missing {OUT_JSON.relative_to(ROOT)} — nothing to validate.", file=sys.stderr)
        sys.exit(1)
    try:
        payload = json.loads(OUT_JSON.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"repository-directory.json: invalid JSON — {exc}", file=sys.stderr)
        sys.exit(2)
    repos = payload.get("repositories") if isinstance(payload, dict) else None
    if not isinstance(repos, list) or not repos:
        print("repository-directory.json: 'repositories' must be a non-empty array", file=sys.stderr)
        sys.exit(1)
    errors: list[str] = []
    for i, rec in enumerate(repos):
        rec_errors, _ = validate_record(rec, f"repositories[{i}]")
        errors.extend(rec_errors)
    if payload.get("repository_count") != len(repos):
        errors.append(
            f"repository_count {payload.get('repository_count')!r} != {len(repos)} actual records"
        )
    names = [str(r.get("name", "")).lower() for r in repos if isinstance(r, dict)]
    if len(names) != len(set(names)):
        errors.append(f"{len(names) - len(set(names))} duplicate repository names")
    if errors:
        print(f"SCHEMA ERRORS ({len(errors)}):", file=sys.stderr)
        for e in errors[:40]:
            print(f"  - {e}", file=sys.stderr)
        sys.exit(2)
    print(
        f"OK: {len(repos)} repositories validated in committed directory "
        "(no fragments present — merge skipped)"
    )


def dedupe(records: list[dict]) -> tuple[list[dict], int]:
    seen: dict[str, dict] = {}
    for rec in records:
        key = rec["name"].lower()
        if key in seen:
            # keep the record with more audit detail
            if len(json.dumps(rec)) > len(json.dumps(seen[key])):
                seen[key] = rec
        else:
            seen[key] = rec
    return list(seen.values()), len(records) - len(seen)


def main() -> None:
    records, errors = load_records()
    if records is None:
        validate_committed()
        return
    if errors:
        print(f"SCHEMA ERRORS ({len(errors)}):", file=sys.stderr)
        for e in errors[:40]:
            print(f"  - {e}", file=sys.stderr)

    unique, dupes = dedupe(records)
    unique.sort(key=lambda r: (r["category"], -r["stars"]))

    payload = {
        "generated_by": "scripts/merge_research.py",
        "repository_count": len(unique),
        "duplicates_removed": dupes,
        "schema_errors": len(errors),
        "repositories": unique,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Human-readable directory
    by_cat: dict[str, list[dict]] = {}
    for r in unique:
        by_cat.setdefault(r["category"], []).append(r)

    lines = [
        "# Repository Directory",
        "",
        f"**{len(unique)} unique audited repositories** across "
        f"{len(by_cat)} research categories "
        f"({dupes} duplicates removed, {len(errors)} schema errors).",
        "",
        "Every record was fetched from the GitHub API (`gh api`) and assessed for "
        "license, activity, dependencies, hardware needs, security risk and "
        "integration strategy. Stars are research context only.",
        "",
        "| # | Repository | Category | License | Language | Updated | Stars | Production | Module |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for i, r in enumerate(unique, 1):
        lines.append(
            f"| {i} | [{r['name']}]({r['url']}) | {r['category']} | {r['license']} | "
            f"{r['primaryLanguage']} | {r['lastMeaningfulUpdate']} | {r['stars']} | "
            f"{r['suitableForProduction']} | {r['recommendedModule']} |"
        )

    lines += ["", "## Category breakdown", ""]
    for cat in sorted(by_cat):
        lines.append(f"### {cat} ({len(by_cat[cat])})")
        lines.append("")
        for r in by_cat[cat]:
            lines.append(f"- **[{r['name']}]({r['url']})** — {r['description']}")
            lines.append(
                f"  - license `{r['license']}` · {r['primaryLanguage']} · updated "
                f"{r['lastMeaningfulUpdate']} ({r['releaseActivity']}) · install "
                f"{r['installComplexity']} · gpu `{r['gpu']}` · browser "
                f"{'yes' if r['browserCapable'] else 'no'} · offline "
                f"{'yes' if r['worksOffline'] else 'no'} · production "
                f"**{r['suitableForProduction']}**"
            )
            lines.append(f"  - integration: {r['integrationStrategy']}")
            if r["auditNotes"]:
                lines.append(f"  - audit: {r['auditNotes']}")
        lines.append("")
    OUT_MD.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # Summary audit report
    licenses = Counter(r["license"] for r in unique)
    risky = [r for r in unique if r["suitableForProduction"] == "no"]
    unclear = [r for r in unique if r["license"] in {"UNCLEAR", "NONE", "NOASSERTION"}]
    summary = {
        "repository_count": len(unique),
        "duplicates_removed": dupes,
        "schema_errors": len(errors),
        "by_license": dict(licenses.most_common()),
        "by_category": {k: len(v) for k, v in sorted(by_cat.items())},
        "not_suitable_for_production": [r["name"] for r in risky],
        "unclear_licenses": [r["name"] for r in unclear],
        "requires_paid_service": [r["name"] for r in unique if r["requiresPaidService"]],
        "requires_api_credentials": [r["name"] for r in unique if r["requiresApiCredentials"]],
        "abandoned_or_stale": [
            r["name"] for r in unique if r["releaseActivity"] in {"stale", "none"}
        ],
    }
    OUT_AUDIT.parent.mkdir(exist_ok=True)
    OUT_AUDIT.write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")

    print(f"OK: {len(unique)} repositories → {OUT_JSON.relative_to(ROOT)}")
    if errors:
        print(f"WARNING: {len(errors)} schema errors (see above)")
        sys.exit(2)


if __name__ == "__main__":
    main()

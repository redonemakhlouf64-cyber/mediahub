#!/usr/bin/env python3
"""Build derived research artifacts.

Reads research/repository-directory.json and research/_fragments/models.json
and writes:

  research/repository-license-audit.json
  research/model-directory.json
  docs/MODEL_CATALOG.md

Usage:  python3 scripts/build_research_docs.py
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
REPO_DIR = ROOT / "research" / "repository-directory.json"
MODELS = ROOT / "research" / "_fragments" / "models.json"
OUT_LICENSE = ROOT / "research" / "repository-license-audit.json"
OUT_MODELS = ROOT / "research" / "model-directory.json"
OUT_MODEL_MD = ROOT / "docs" / "MODEL_CATALOG.md"

MIT_COMPATIBLE = {"MIT", "Apache-2.0", "BSD-2-Clause", "BSD-3-Clause", "ISC", "Unlicense", "CC0-1.0", "0BSD", "Zlib"}
COPYLEFT = {"GPL-3.0", "AGPL-3.0", "GPL-2.0", "AGPL-1.0", "SSPL-1.0", "EUPL-1.2", "MPL-2.0", "LGPL-3.0", "LGPL-2.1"}


def build_license_audit(repos: list[dict]) -> dict:
    by_license = Counter(r["license"] for r in repos)
    per_repo = []
    for r in repos:
        lic = r["license"]
        if lic in MIT_COMPATIBLE:
            verdict = "compatible"
            reason = "Permissive license compatible with shipping an MIT-licensed application."
        elif lic in COPYLEFT:
            verdict = "process_isolate_only"
            reason = (
                "Copyleft/GPL-family license: usable only as a separately invoked "
                "process or service (CLI/API boundary); no code may be vendored into "
                "the MIT codebase."
            )
        elif lic in {"UNCLEAR", "NONE", "NOASSERTION", ""}:
            verdict = "blocked"
            reason = "License could not be verified from the repository metadata; do not vendor."
        elif lic.startswith("CC-BY-NC") or lic in {"CC-BY-NC-4.0", "CC-BY-NC-SA-4.0"}:
            verdict = "non_commercial_weights"
            reason = "Non-commercial license: weights/models only, never default-on; user-supplied weights required."
        else:
            verdict = "review_required"
            reason = "License not in the known allow/deny lists; manual review required before integration."
        per_repo.append(
            {
                "name": r["name"],
                "url": r["url"],
                "license": lic,
                "verdict": verdict,
                "reason": reason,
                "integrationStrategy": r["integrationStrategy"],
                "recommendedModule": r["recommendedModule"],
            }
        )
    verdicts = Counter(p["verdict"] for p in per_repo)
    return {
        "generated_by": "scripts/build_research_docs.py",
        "repository_count": len(repos),
        "target_license": "MIT",
        "summary": {
            "by_license": dict(by_license.most_common()),
            "by_verdict": dict(verdicts.most_common()),
            "blocked_count": verdicts.get("blocked", 0),
            "copyleft_count": verdicts.get("process_isolate_only", 0),
        },
        "policy": (
            "Kaleido Studio ships as MIT. Permissive code may be vendored with "
            "attribution. Copyleft code may only run as a separate process invoked "
            "over a documented CLI/HTTP boundary (no linking, no derived works). "
            "Unknown-license repositories are never vendored. Non-commercial model "
            "weights are never bundled or default-enabled."
        ),
        "repositories": sorted(per_repo, key=lambda p: (p["verdict"], p["name"].lower())),
    }


def build_model_directory(models: list[dict]) -> tuple[dict, str]:
    tasks = Counter(m.get("task", "?") for m in models)
    licenses = Counter(m.get("license", "?") for m in models)
    for m in models:
        lic = m.get("license", "")
        if lic in MIT_COMPATIBLE or lic in {"Apache-2.0", "MIT"}:
            m.setdefault("licenseCompatibility", "compatible")
        elif "NC" in lic:
            m.setdefault("licenseCompatibility", "non_commercial")
        elif lic in COPYLEFT:
            m.setdefault("licenseCompatibility", "copyleft")
        else:
            m.setdefault("licenseCompatibility", "review_required")
        m.setdefault("integrationStrategy", "deferred_backend_integration")
        m.setdefault("browserCapable", bool(m.get("cpuCapable")) and "onnx" in (m.get("formats") or []))
        m.setdefault("auditNotes", m.get("licenseNotes", ""))

    payload = {
        "generated_by": "scripts/build_research_docs.py",
        "model_count": len(models),
        "by_task": dict(tasks.most_common()),
        "by_license": dict(licenses.most_common()),
        "honesty_note": (
            "No model weights are bundled with this release. Every AI capability "
            "listed here is REQUIRES_BACKEND or NOT_IMPLEMENTED in the tool "
            "registry until a local backend with the weights is configured."
        ),
        "models": models,
    }

    lines = [
        "# Model Catalog",
        "",
        f"**{len(models)} researched models** across {len(tasks)} tasks. "
        "**No model weights ship with this release** — see the honesty note below.",
        "",
        "| # | Model | Task | License | VRAM | CPU capable | Formats |",
        "| --- | --- | --- | --- | --- | --- | --- |",
    ]
    for i, m in enumerate(sorted(models, key=lambda x: (x.get("task", ""), x.get("name", ""))), 1):
        lines.append(
            f"| {i} | [{m.get('name', '?')}]({m.get('sourceUrl', '')}) | {m.get('task', '?')} | "
            f"{m.get('license', '?')} | {m.get('vramGb', '?')} GB | "
            f"{'yes' if m.get('cpuCapable') else 'no'} | {', '.join(m.get('formats', []) or [])} |"
        )
    lines += [
        "",
        "## Honesty note",
        "",
        payload["honesty_note"],
        "",
        "Integration policy per task:",
        "",
    ]
    for task, count in tasks.most_common():
        lines.append(f"- **{task}** — {count} model(s) researched; backend integration deferred to the local-backend roadmap stage.")
    lines.append("")
    return payload, "\n".join(lines) + "\n"


def main() -> None:
    repos = json.loads(REPO_DIR.read_text(encoding="utf-8"))["repositories"]
    license_audit = build_license_audit(repos)
    OUT_LICENSE.write_text(json.dumps(license_audit, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    models = json.loads(MODELS.read_text(encoding="utf-8"))
    model_payload, model_md = build_model_directory(models)
    OUT_MODELS.write_text(json.dumps(model_payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    OUT_MODEL_MD.write_text(model_md, encoding="utf-8")

    print(f"OK: {OUT_LICENSE.relative_to(ROOT)} ({len(repos)} repos)")
    print(f"OK: {OUT_MODELS.relative_to(ROOT)} ({len(models)} models)")
    print(f"OK: {OUT_MODEL_MD.relative_to(ROOT)}")


if __name__ == "__main__":
    main()

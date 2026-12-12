# KALEIDO STUDIO — Delivery Report: Downloader Center Rebuild & i18n Sweep

Date: 2026-12-12 · Branch `main` · Repo `redonemakhlouf64-cyber/mediahub`
Live: **https://mediahub-ib1e.netlify.app/** · Netlify project `mediahub-ib1e`

---

## 1. Priority order — outcomes

| # | Priority | Outcome |
|---|---|---|
| P0 | Downloader Center rebuild | ✅ Six-step workflow, 16 individual provider modules (frontend + backend), truthful six-status vocabulary, live detection + honest failures, browser-native paths |
| P1 | yt-dlp / Netlify evaluation | ✅ `docs/DOWNLOADER_BACKEND_EVALUATION.md` — no paid service introduced, costs shown |
| P2 | i18n sweep | ✅ +164 EN/AR keys (305/language); Downloader, Home, Help, Dashboard, Settings, Queue, Favorites fully translated |
| P3 | Onboarding | ✅ First-visit card on Home (dismissable, `localStorage`, never a modal trap) |
| P4 | QA, deploy, report | ✅ All gates green, CI green ×3, deployed & verified live |

## 2. Downloader Center (the P0 repair)

- **Six-step workflow** with live step chips (aria-current): Paste URL → Detect source →
  Check availability → Media details → Choose quality → Download.
- **16 individual provider modules** — `frontend/src/downloader/providers/` (16 + registry
  with host-then-path detection) and `backend/app/providers/` (16 + defensive loader).
  One broken module records an error (`REGISTRY_ERRORS` → `/api/health`) and cannot break
  detection — proven by a simulated-broken-module test.
- **Truthful six-status vocabulary** shared by both sides: `available` (archive), `limited`
  (direct URL — host CORS), `backend_required` (12 platforms), `unsupported` (Threads),
  `auth_required` (LinkedIn), `temp_unavailable` (reserved, zero members — documented,
  not faked). Status pills + per-provider notes + official-alternative links in the UI.
- **Honest resolution paths**: backend `/api/download/resolve` when connected; otherwise
  browser-native for direct media URLs and archive.org metadata (CORS `*` verified);
  otherwise a specific failure card (backend required / unsupported / auth / network) with
  an official alternative and a Settings link — never a silent dead end.
- **New endpoint** `GET /api/download/providers`; capabilities and health now carry
  status/note/official per provider.
- Honest truncation: format lists capped at 60 files with a visible "showing first N
  files" note on both local and backend paths.

## 3. Backend architecture

- `providers/base.py`: status constants (`STATUS_*`, `ALL_STATUSES`), `note`, `official`,
  derived `available`, per-status `unavailable_message()`.
- `providers/registry.py`: defensive module loader, `provider_statuses()`, lazy PEP 562
  re-exports so existing imports keep working.
- Per-status failure messages keep the contracts tested by the existing suite
  ("not installed", "authenticated", "never bypasses", "permitted").
- 49/49 backend tests, pyflakes clean. No secrets anywhere in frontend code.

## 4. Open-source & cost evaluation (P1)

`docs/DOWNLOADER_BACKEND_EVALUATION.md`:

- **yt-dlp** — chosen for the optional backend: Unlicense (audited MIT-compatible),
  active (2026-12-09), 214k★, pure Python, argument-list subprocess (no shell), runs
  under the existing SSRF-validated FastAPI backend. **Not yet wired**: platform
  providers stay `backend_required` until a pipeline actually runs and is tested.
- Alternatives with verdicts: youtube-dl (legacy), yt-dlp-web-ui (**GPL-3.0** — copyleft,
  rejected), NewPipeExtractor (GPL-3.0 + Java), youtube-dl-gui (AGPL).
- **Netlify Functions** (verified limits: 10 credits/GB-hour, 1024 MB default, free tier
  3,000 credits/month ≈ 300 GB-hours, 10 s default timeout, Background Functions ≤ 15 min):
  **not used** — no Python runtime, no ffmpeg, and the frontend is fully usable without
  any backend. Verdict, math and "what would fit" documented; **zero cost incurred,
  no paid service introduced, nothing proposed without approval**.

## 5. i18n & RTL (P2)

- **305 keys per language**, parity test green (both directions, no empties).
- This round: Downloader (workflow + 16 provider notes + 6 status labels), Home
  (studios, sections, templates, onboarding), Help (fully rewritten with keys),
  Dashboard, Settings (entire page incl. job actions), Queue, Favorites.
- Arabic is genuine translation, no transliteration; RTL verified live
  (`/?lang=ar#/downloader` mirrored steps/notes, `/?lang=ar#/settings` fully Arabic).
- `paddingLeft` → `paddingInlineStart` on Help/Settings lists for RTL correctness.
- Scope note (documented): long-form tool descriptions remain in their authored language.

## 6. Onboarding & UX (P3)

- First-visit card on Home: three concrete tips + "Got it", persisted in
  `localStorage` (`kaleido.v1.onboarded`), degrades to session-only in private mode.
- Buttons, pills, step chips and notices reuse the existing design system; new CSS
  (`.dl-steps`, `.dl-format`, `.spin`) uses design tokens only, with a
  `prefers-reduced-motion` guard.

## 7. Test evidence (all green, pre-commit)

| Gate | Result |
|---|---|
| `npx tsc --noEmit` | clean |
| `npx eslint .` | **0 errors**, 19 warnings (baseline advisory set, deliberately non-gating) |
| `npx vitest run` | **611/611** (54 files) — +38 new: detection for all sources, frontend↔backend status lockstep (parses backend modules), workflow paths |
| `pytest -q` | **49/49** — +7 provider-status tests incl. broken-module isolation |
| `pyflakes app tests` | 0 violations |
| `npm run build` | ✓ ~16.7 s |
| CI (GitHub Actions) | success ×3: `48993642482`, `48994690658`, `48999332127` |

## 8. Deploy & verification

| Item | Value |
|---|---|
| Commits | `2dc5d96` (rebuild), `9a4e636` (truncation honesty), `670369a` (i18n sweep) + this report commit |
| Push | fast-forward only, no force-push; CINEMAX untouched; no secrets in diff |
| Netlify deploy | `6b1d7a2f4f56a013cd918d31` — **ready** (after two transient `fetch failed` uploads, resolved with a fresh proxy token) |
| Live bundle | `assets/index-BHfYu8e2.js` served, HTTP 200 |
| Live URL | https://mediahub-ib1e.netlify.app/ |

Visual QA on the deployed site (cloud-browser screenshots): Downloader at 320/390/768/
1024 px (no horizontal overflow, steps wrap, pills and grid render), Arabic RTL at 390 px,
Home with onboarding card, Settings in Arabic. Workflow *interactions* (paste → detect →
check → fail/resolve → download) are covered by the 38 jsdom/RTL tests — no Playwright is
available on Termux, so no scripted end-to-end browser run exists.

## 9. Honest limitations

- **Platform extraction is not implemented** — 12 platforms truthfully report
  `backend_required`; installing yt-dlp into a backend will not flip a status by itself
  (the pipeline must run and be tested first).
- Direct downloads depend on the host allowing CORS (`limited`); failures explain this.
- `temp_unavailable` exists in the vocabulary with zero members — reserved, not faked.
- Threads has no permitted extractor (official app offered); LinkedIn is behind login and
  is never bypassed.
- Archive file lists are capped at 60 entries with a visible truncation note.
- 19 lint warnings are known advisory React-compiler patterns, kept visible on purpose.
- Netlify deploys from this device can hit transient network failures (retried; the
  token is single-use per attempt).
- No console-error automation in the visual pass (browser tool has no console capture);
  runtime behavior is guarded by the test suite instead.

## 10. Final state & cost

- Full six-step Downloader Center with 16 individually testable providers, honest
  statuses, EN/AR throughout, onboarding, and system pages fully translated.
- **Cost this round: $0.** Static hosting on the existing Netlify free site, optional
  backend free and self-hosted, no Functions, no paid services, no approvals required.
- Next honest step (if desired): wire yt-dlp into the optional backend and flip statuses
  only after the pipeline is verified end-to-end.

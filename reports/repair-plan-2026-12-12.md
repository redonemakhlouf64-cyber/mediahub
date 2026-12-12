# Repair Plan — 2026-12-12 mission

Prioritized findings from a full re-inspection against the mission brief.
Governing rule: real improvements only; never claim an unavailable function works.

## P0 — Downloader Center (major rebuild)

**Discovered problems**
1. The page guesses availability from a static `browserCapable` flag and **never calls
   the existing `/api/download/resolve` endpoint** — steps 3–5 of the required
   workflow (check actual availability, show media info + formats, choose quality)
   do not exist.
2. Statuses are binary ("Available" / "Needs backend"); the brief requires six
   truthful statuses: Available · Limited support · Backend required · Temporarily
   unavailable · Unsupported · Authentication required.
3. Provider cards have no icons, no per-provider explanation, and live in one inline
   array instead of individual provider modules.
4. The entire page is English-only (violates the i18n requirement).

**Plan**
- `frontend/src/downloader/providers/` — one module per source (16) + `types.ts` +
  `registry.ts` (detect, status, notes, official-alternative links).
- Rewrite `pages/Downloader.tsx` as the six-step workflow:
  1 paste → 2 detect → 3 availability check (backend `/api/download/resolve` when
  online; browser-native probe for direct/archive) → 4 media info + formats →
  5 format/quality choice → 6 download (browser-native fetch with progress) or an
  honest explanation with an official alternative.
- Full EN/AR translation via the existing i18n dictionary.
- Backend: split `providers/registry.py` into individual provider modules with a
  defensive registry (one broken module cannot break detection), add the status
  vocabulary, expose `GET /api/download/providers`.

## P1 — Research & cost evaluation (required docs)

- `docs/DOWNLOADER_BACKEND_EVALUATION.md`:
  - yt-dlp evaluation (data verified from our research directory: Unlicense —
    MIT-compatible; active; 214k★; last update 2026-12-09; stdlib-first
    dependencies; runs in the optional FastAPI backend; security notes:
    arg-list subprocess, SSRF validation, no frontend secrets).
  - Alternatives compared (yt-dlp-web-ui GPL-3.0 → not vendored; youtube-dl legacy).
  - Netlify Functions / Background Functions evaluation with current published
    limits and prices; verdict: which jobs fit, which do not, what it costs.
- No paid service is introduced; any cost option is shown, not applied.

## P2 — i18n completeness sweep

- Downloader page (all strings), HelpPage prose, and a sweep for remaining
  English-only UI text in listed pages.

## P3 — First-time onboarding

- Short, dismissible onboarding card on Home (localStorage-persisted): what the
  platform is, honest-status idea, where to start. No modal traps.

## P4 — Verification & delivery

- Gates: tsc · eslint (0 errors) · vitest · pytest · production build.
- Live screenshots: Downloader workflow at 390px + desktop, RTL `?lang=ar`.
- Deploy to the existing Netlify project, verify the live URL.
- Final delivery report (10 required sections).

## Explicitly out of scope (already delivered in earlier rounds — verify, don't redo)

Design system, mobile viewport matrix, i18n framework + RTL, video editor +
Generate My Video, honest tool registry, backend jobs API, CI green.

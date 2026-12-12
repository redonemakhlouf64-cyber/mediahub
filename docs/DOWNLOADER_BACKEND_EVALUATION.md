# Downloader Backend Evaluation — yt-dlp, alternatives, and Netlify Functions

Date: 2026-12-12 · Status: evaluation only — **no paid service introduced, no cost incurred**

This document answers the mission brief's research questions with verified data:

1. Evaluate yt-dlp and other suitable open-source solutions.
2. Evaluate Netlify Functions / Background Functions, browser processing and an
   optional external worker — honestly, with costs.

All repository data below comes from our own audited directory
(`research/repository-directory.json`, `docs/REPOSITORY_RESEARCH.md`,
`docs/LICENSE_AUDIT.md`). Netlify limits come from Netlify's own docs
(`docs.netlify.com/functions/usage-and-billing`, `…/functions/limits`,
`…/functions/background-functions`) fetched on 2026-12-12.

---

## 1. Open-source extraction solutions

| Solution | License | Maintenance (last release) | Stars | Verdict |
|---|---|---|---|---|
| **yt-dlp/yt-dlp** | Unlicense | active — 2026-12-09 | 214,376 | **Chosen** as the extractor for the optional backend |
| ytdl-org/youtube-dl | Unlicense | maintained — 2026-11-28 | 141,749 | Rejected: legacy codebase, slower fix cadence than yt-dlp |
| marcopiovanello/yt-dlp-web-ui | **GPL-3.0** | active — 2026-08-21 | 2,591 | Rejected for vendoring: GPL-3.0 is copyleft and incompatible with this MIT project. Fine as a *separate* self-hosted service, but it adds a Go daemon for no benefit here |
| TeamNewPipe/NewPipeExtractor | GPL-3.0 | active — 2026-12-09 | 2,105 | Rejected: GPL-3.0 + Java runtime, no fit |
| jely2002/youtube-dl-gui | AGPL-3.0 | active — 2026-10-31 | 9,849 | Rejected: AGPL copyleft + GUI shell |

### yt-dlp evaluation (brief's checklist)

- **Maintenance status** — active. Last release in our audited data:
  2026-12-09 (three days before this writing); 214k★; the most actively
  maintained extractor project in the ecosystem.
- **License compatibility** — *Unlicense* (public-domain dedication).
  Audited in `docs/LICENSE_AUDIT.md`: "Unlicense (public domain) — fully
  MIT-compatible." It can be combined with this MIT project without
  relicensing or obligations.
- **Supported public sources** — 1,000+ sites, covering every platform
  provider module in this project (YouTube, TikTok, Instagram, Facebook,
  Reddit, X, Pinterest, Vimeo, Dailymotion, Twitch, SoundCloud, Tumblr,
  …) for **public** content.
- **Dependencies** — pure Python, standard-library-first (its own vendored
  dependencies; `pip install yt-dlp` needs nothing beyond Python ≥3.9).
  Optional extras: `ffmpeg` on PATH for merging/splitting streams — the
  optional backend already documents FFmpeg as its media dependency.
- **Deployment compatibility** — runs anywhere Python runs: the project's
  optional FastAPI backend (`backend/`) in a venv, a Docker container, a
  small VPS. It does **not** run on Netlify Functions (no Python runtime —
  see §3) and does not belong in the browser.
- **Security implications** —
  - used as a library/subprocess with an **argument list** (never a shell
    string) → no command injection;
  - our backend performs **SSRF/URL validation before any network I/O**
    (`backend/app/security/urls.py`) and re-validates inside every
    provider's `resolve()`;
  - no API keys or secrets exist in frontend code; extraction runs only on
    the user's own backend;
  - policy: no authentication bypass, no DRM circumvention, no private
    accounts, no anti-bot defeat — enforced by provider statuses
    (`auth_required` / `unsupported`) rather than by pretending.
- **Actual runtime behavior in this build** — the extraction pipeline is
  **not wired yet**. The14 platform providers report
  `backend_required` and raise an honest `ProviderUnavailable`
  ("extractor is not installed in this backend"). Installing a package
  never flips a status: the status changes only when the pipeline actually
  runs and is tested. The Internet Archive provider and direct-media
  provider are fully implemented and tested (49 backend tests).

## 2. Where extraction must run

| Option | Fits? | Why |
|---|---|---|
| **Optional self-hosted backend (FastAPI + yt-dlp)** | ✅ chosen | Python available, unlimited runtime, free, user-controlled, honest offline fallback when absent |
| Browser-native | ⚠️ partial only | Direct media URLs and archive.org work browser-side (CORS verified `*`); platform pages cannot be extracted browser-side without violating CORS/ToS |
| Netlify Functions | ❌ for extraction | No Python runtime, no ffmpeg,10-second default timeout — see §3 |
| External worker (VPS) | 🔶 optional, not needed yet | For heavy transcoding at scale; ~$4–6/month class VPS — **would require explicit approval before introducing** |

## 3. Netlify Functions evaluation (with real numbers)

Verified facts (Netlify docs, 2026-12-12):

- Functions are billed as **compute: 10 credits per GB-hour**, default
  memory **1024 MB** (1 GB) → one hour of one function ≈ 10 credits.
- **Free plan: 3,000 credits/month**, hard spending limit (cannot overspend).
  → 300 GB-hours of 1 GB function time, or ≈ **1.08M invocations of
  1-second functions** per month.
- Standard function **default timeout: 10 seconds** (ceiling under ~30
  seconds on paid plans).
- **Background Functions: up to 15 minutes** (async, retry-on-error) —
  still the same Node/Go/Deno runtimes, still no Python.
- Free plan can never incur a bill (hard limit).

### What fits on Netlify Functions (if ever wanted)

Lightweight API operations under ~10 seconds with no native binaries:
URL validation, provider-status caching, webhook fan-out, metadata
pinging. At free-tier math these cost ≈0.0028 credits per 1-second call —
essentially free within3,000 credits.

### What does not fit

- **yt-dlp extraction** — Python; Netlify Functions run Node/Go/Deno.
  No container escape hatch.
- **ffmpeg merging/transcoding** — native binary + minutes of CPU;
  would exhaust the free credit budget quickly even if the runtime allowed
  it (15-minute background cap aside).
- **Long media jobs** — the brief itself warns not to pretend Functions
  are unlimited; a single large transcode can be GB-hours of compute.

### Verdict

**No Netlify Functions are introduced in this build.** Reasons: (a) the
frontend is fully usable without any backend; (b) the optional FastAPI
backend already covers extraction and heavy jobs for free on the user's
own machine; (c) adding Functions would add cost surface and a second
backend for jobs they cannot run anyway. If a hosted lightweight endpoint
is ever needed (e.g., provider-status cache), it fits comfortably in the
**free**3,000-credit tier — a paid plan would only be required above that,
at the price listed on netlify.com/pricing at the time (not quoted here
because it was not verified for this document).

## 4. Cost summary

| Component | Cost today |
|---|---|
| Frontend on Netlify (static) | $0 — existing free site |
| Optional backend (FastAPI + yt-dlp + FFmpeg) | $0 — self-hosted, user's machine |
| Browser-native downloads (direct + archive) | $0 |
| Netlify Functions | $0 — not used (evaluation above) |
| Paid services introduced | **none** (none proposed without approval) |

## 5. Honest provider state (this build)

| Status | Providers |
|---|---|
| `available` (works end-to-end now) | Public Media Archives |
| `limited` (conditional) | Direct media URL (host must allow CORS) |
| `backend_required` | YouTube, TikTok, Instagram, Facebook, Reddit, X, Pinterest, Vimeo, Dailymotion, Twitch, SoundCloud, Tumblr |
| `unsupported` | Threads (no reliable permitted extractor; official app offered) |
| `auth_required` | LinkedIn (login wall; never bypassed; official tools offered) |
| `temp_unavailable` | reserved vocabulary — no provider currently in this state |

The same vocabulary and per-provider statuses are enforced in code by
`frontend/src/downloader/__tests__/registry.test.ts`, which parses the
backend provider modules and fails if the two registries ever drift.

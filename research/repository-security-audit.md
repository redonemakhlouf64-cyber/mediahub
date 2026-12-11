# Repository Security Audit

Scope: all **204 unique repositories** in `research/repository-directory.json`, audited for supply-chain, licensing, runtime and abuse risk before any integration decision. Companion files: `research/repository-license-audit.json` (license verdicts), `research/repository-security-audit.md` (this file), `docs/LICENSE_AUDIT.md`.

## Method

For every repository the audit recorded:

1. **License clarity** — SPDX detection from the GitHub API (`license` field), cross-checked against the LICENSE file. `NOASSERTION`/`UNCLEAR` results are treated as *unverifiable*, not as permission.
2. **Runtime risk class** — what the code actually does when integrated: parses untrusted media, executes user-supplied code, unpickles model weights, shells out to subprocesses, makes network calls, or is inert data/UI.
3. **Maintenance risk** — last meaningful commit, release cadence, open CVE history, archived status.
4. **Abuse surface** — impersonation/deepfake capability, scraping/ToS exposure, credential handling, non-commercial weight licenses.
5. **Integration verdict** — one of `vendor` (permissive license, low risk), `process-isolate` (copyleft or high-risk native code, invoked only over a CLI/HTTP boundary), `reject` (unknown license, abandoned, or abuse-prone), `defer` (model weights, backend roadmap).

Risk tiers used below:

| Tier | Meaning |
| --- | --- |
| **HIGH** | Parses attacker-controllable input (media/images/PDFs), executes code, or unpickles weights — needs sandboxing, size limits and pinned versions even when vendored. |
| **MEDIUM** | Significant dependency surface or network egress; needs input validation and monitoring. |
| **LOW** | Mostly pure logic/UI/data; standard review suffices. |

## Aggregate results

- **204** repositories audited, **0** schema errors, **0** secrets or credentials embedded in audit records.
- License verdicts: **127 compatible** (MIT/Apache/BSD/ISC…), **32 process-isolate only** (GPL/AGPL/MPL family), **26 blocked** (unverifiable license), **7 review required** (model weights with ambiguous terms).
- **45** repositories are stale/abandoned (`releaseActivity: stale|none`) — none are integration candidates for runtime code.
- **1** repository requires a paid API (`logocreator` → Together AI): rejected as a dependency, reimplemented as local Canvas text tools instead.
- **8** repositories require API credentials (instaloader, Promptflow, Reddit bot, twikit, YouTubeTLDR…) — all excluded from the default product; anything network-account-bound stays out of scope per the downloader policy.

## HIGH-risk repositories and required mitigations

These were not rejected for risk alone; risk is paired with the mitigation that applies if/when they are integrated:

| Repository | Risk | Required mitigation |
| --- | --- | --- |
| FFmpeg / HandBrake / ImageMagick | Decoder CVEs on crafted media; huge demuxer surface | Invoke pinned static builds in the local backend only; enforce upload size/type limits; disable unused demuxers/filters; never expose the HTTP endpoint publicly |
| ExifTool | Metadata write-mode mutation; historical parsing CVEs | Read-only invocation, sandboxed temp dir, version-pinned binary |
| Celery / Airflow / Dask / MLflow / Node-RED / BullMQ | Arbitrary code execution via jobs, pickles, flows | Not integrated. Job orchestration is a small in-browser queue (`src/lib/jobs.ts`) with no server-side code execution path |
| ComfyUI / custom nodes | Community nodes are arbitrary Python in-process | Not vendored; any future use is an isolated subprocess with no network |
| EasyOCR / all `.pth` checkpoints | PyTorch pickle deserialization → RCE | Weights never auto-download; user-supplied weights only, loaded in a sandboxed backend process |
| PDF.js / Gotenberg | PDF rendering sandbox-escape class bugs; Chromium remote fetch | Not integrated in this phase |
| ImageMagick-style image pipelines in-browser | — | Browser-side Canvas pipeline used instead (`src/tools/image/`), no native decoder |
| MLflow / PyTorch ecosystem | Model-code execution / pickle RCE | Deferred with the backend roadmap; documented in `SECURITY.md` |

## Abuse-prone repositories (rejected or gated)

- **Impersonation / deepfake**: OpenVoice, RVC-WebUI, SadTalker, LivePortrait, Wav2Lip, CodeFormer, GFPGAN — any future integration requires an explicit consent gate and output watermarking. Not integrated now.
- **Scraping / ToS exposure**: TikTokDownloader, twikit, facebook-downloader, reddit-media-downloader, twitter-video-downloader, yt-dlp ecosystems — the Downloader Center only resolves **public, direct media URLs** with per-source availability honesty; no auth bypass, no DRM circumvention, no anti-bot evasion (see `SECURITY.md` § Downloader policy).
- **Data egress**: YouTubeTLDR sends transcripts to a third-party LLM — rejected.

## Licensing blockers (from `repository-license-audit.json`)

- **26 blocked** (`NOASSERTION`/`UNCLEAR`): includes FFmpeg, ImageMagick, HandBrake, lucide, Video.js, hls.js, n8n, Celery, RQ, OpenShot, VMAF, you-get, SadTalker, LivePortrait, Wav2Lip, HunyuanVideo, ncnn, Motrix, reddit-media-downloader. *Not vendored.* Where the project is famous and effectively GPL (FFmpeg, ImageMagick, HandBrake), integration is **process-isolate only** via a user-installed binary, with no code copied.
- **32 copyleft** (GPL-3.0: pedalboard, darktable, pyvideotrans, kdenlive, shotcut, lossless-cut, gyroflow, gallery-dl, NewPipeExtractor, aria2, jellyfin, Penpot, RobustVideoMatting…): CLI/service boundary only, never linked into the MIT codebase.
- **Non-commercial weights**: MusicGen/AudioGen (CC-BY-NC), OpenVoice V2, RVC models, NTU S-Lab entries — never bundled, never default-enabled.

## Data-handling checks

- No API keys, tokens, or credentials exist in the repository (`.gitignore` blocks `.env*`; CI runs a secret-pattern scan).
- All research records were fetched from the public GitHub API without authentication where possible; the audit stores only public metadata (stars, forks, license, dates).
- Upload handling validates magic bytes and strips path components (`src/lib/upload.ts`); backend URL resolution enforces SSRF rules (scheme allow-list, DNS resolution, private-range blocking) — `backend/app/security/urls.py`.
- Rate limiting is applied to backend endpoints (`backend/app/main.py`).

## Residual risk statement

The static frontend performs **no network calls to third parties** and loads **no model weights**. The optional local backend only runs when the user starts it themselves. The largest realistic residual risk in this release is **processing untrusted media files in the browser and (optionally) in the local FFmpeg backend** — mitigated by size limits, type validation, pinned binaries and the absence of any public-facing deployment of the backend.

## Round-2 additions (2026-12-10): +13 verified repositories → 204

Each new record was fetched from the public GitHub API (license, activity, archived flag) and risk-reviewed:

| Repository | Risk assessment |
| --- | --- |
| Remotion | License risk (source-available, paid tiers) — blocked from bundling; no runtime exposure. |
| MoviePy | Mature MIT; subprocess/FFmpeg argument-injection concern applies only if server-side with untrusted metadata → backend reference only. |
| auto-editor | Unlicense CLI, no network — concept reference only (our TypeScript implementation is original). |
| SAM 2 | Large PyTorch stack + externally downloaded weights (provenance check required) → backend-only. |
| mp4-muxer / webm-muxer | Pure byte-level muxing, no network/eval — safe but stale and unneeded this round. |
| Motion Canvas | Runs user-authored TS locally (same trust model as any build script) → reference only. |
| react-timeline-editor | Tiny render-only component — safe, but not adopted. |
| Piper (archived) / Coqui TTS | Archived/stale + weight downloads → no runtime dependency. |
| OpenCut | Next.js server surface (larger attack surface than our static SPA) → UX comparison only. |
| whisper.cpp | Native binary + model downloads → backend candidate with pinned builds; nothing bundled. |
| Fabric.js | Safe MIT canvas lib; untrusted-JSON deserialization caveat noted for the future designer milestone. |

No new dependency was added to the shipped bundle; the frontend still performs **zero third-party network calls** and ships **zero model weights**.

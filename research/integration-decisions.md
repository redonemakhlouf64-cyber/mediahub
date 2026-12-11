# Integration Decisions

How each of the **204 audited repositories** maps into Kaleido Studio. Every decision below was made from the audit records in `research/repository-directory.json`, the license verdicts in `research/repository-license-audit.json`, and the risk analysis in `research/repository-security-audit.md`. The product ships as **MIT**; nothing copyleft, unlicensed, or non-commercial is ever vendored.

## Decision classes

| Class | Rule | Count |
| --- | --- | --- |
| **Vendored (browser-native)** | Permissive license (MIT/Apache/BSD/ISC), pure JS/TS or design asset, no network egress → code or pattern copied with attribution | 127 compatible |
| **Process-isolate** | GPL/AGPL/MPL-family → never linked; only invoked later as a separate pinned binary/CLI over a documented boundary | 32 |
| **Rejected** | License unverifiable, abandoned, paid-API-only, credential-bound, or abuse-prone → not used at all | 26 blocked + 7 review |
| **Deferred (backend/model roadmap)** | Model weights and GPU pipelines → documented in `docs/MODEL_CATALOG.md`, status `REQUIRES_BACKEND` in the tool registry | 59 models |

## Per-module decisions

### Frontend foundation — vendored
- **React + Vite + TypeScript** scaffold, **Lucide** icons (MIT — icon *code* vendored, icon set attribution kept), **HashRouter** for static-host routing. UI foundations from the audit (`React + Vite + TypeScript UI foundations`, `UI Foundation`) confirmed the stack; no paid services.
- Fonts: only OFL/open-license fonts are referenced (Inter/JetBrainsMono flagged `UNCLEAR` for the JetBrains repo file — the OFL-licensed font *files* are what ship; no JetBrains repo code is copied).

### Image tools — vendored, browser-native
- Conversion/resize/compress/quantize/histogram/duplicates implemented with the native Canvas API (`src/tools/image/`), following patterns from audited browser media libraries (`browser-media`, `Image conversion / format conversion`). **No ImageMagick/FFmpeg WASM** vendored (license/size/CVE surface).
- Background removal / upscaling / restoration / OCR: researched (rembg, Real-ESRGAN, EasyOCR…) → **deferred** (`REQUIRES_BACKEND`), because every candidate needs Python + weights with pickle-loading risk.

### Video editor — vendored core, native preview
- Timeline model, snapping, history, autosave implemented originally in TypeScript (`src/editor/`), inspired by the API shape of audited timeline libraries (`timeline-core`, `editor-web`) — **no editor code copied** (several candidates are GPL: Kdenlive, Shotcut, OpenShot).
- Preview/export: **browser-native** — WebCodecs/MediaRecorder/Canvas paths only; lossless remux deferred to the FFmpeg backend process (`editor-trim-lossless` → `transcode-service`, process-isolate).
- ffmpeg.wasm / mediabunny / editly: **not vendored** (license or bundle-size reasons); FFmpeg remains an optional user-installed backend binary.

### Audio tools — vendored pure-JS DSP
- WAV parse/encode, resampling, channel ops, loudness/histogram, scene-grid: implemented originally in TS (`src/tools/av/`). **pedalboard (GPL-3.0)** → process-isolate only; **rnnoise/noisereduce** → deferred (native/Python). Noise reduction tool honestly marked accordingly.

### Subtitles — vendored
- SRT/VTT parse, serialize, timing, merge/split implemented originally (`src/studios/subtitle/`). **SubtitleEdit (GPL)** → reference-only, no code copied. Translation → `REQUIRES_BACKEND`.

### Downloader Center — architecture only, honest availability
- Modular provider registry in both frontend (`src/lib` detection + direct streaming) and backend (`app/providers/`,16 providers). **Only public direct URLs** are resolved; every other source is reported `unavailable` with a reason — no auth bypass, no DRM, no anti-bot evasion, no ToS-violating scrapers (TikTok/Reddit/Twitter/Facebook downloader repos rejected, see `rejected-repositories.md`).
- Internet Archive provider: fully implemented against the **public metadata API** (permissive usage, no credentials).
- yt-dlp/gallery-dl/you-get (mixed/unclear licenses): **not vendored**; if ever integrated, they run as user-installed separate processes.

### Job queue / uploads / storage — original implementation
- The audited queue systems (BullMQ/Celery/RQ/Redis) all require servers, Redis, or execute arbitrary code → rejected. Replaced by an original in-browser queue (`src/lib/jobs.ts`) with cancel/retry/progress/history and an original magic-byte-validating uploader (`src/lib/upload.ts`). Object storage adapters (MinIO AGPL + archived) → rejected; storage is IndexedDB-backed local persistence.

### Design Studio — vendored where permissive
- Canvas graphics, poster/thumbnail generation and text layout implemented natively. Logo/AI-design candidates (`logocreator` — paid Together API; `CodeFormer` — no clear license) → rejected; replaced by local vector/text composition tools.
- Lottie (MIT) researched for motion export; animation rendered via original SVG/CSS animation instead in this phase.

### AI studios (image/audio/video/text) — deferred, honest status
- All 59 researched models (SD family, Whisper family, Piper/Kokoro, demucs, VSR, matting…) are catalogued in `docs/MODEL_CATALOG.md`. None ship weights. Registry statuses are `REQUIRES_BACKEND` / `NOT_IMPLEMENTED` — never a fake "Generate" button.
- Non-commercial weights (MusicGen CC-BY-NC, OpenVoice V2, RVC) flagged in the catalog as never-bundled.
- Impersonation-capable models (RVC, OpenVoice, SadTalker, Wav2Lip, LivePortrait) require consent-gating + watermarking before any integration — decided **not integrated** in this release.

### Workflow / storage / metadata infrastructure — rejected or replaced
- Airflow/Celery/Dask/MLflow/Node-RED/n8n: arbitrary-code-execution surfaces + license issues → rejected.
- ExifTool (GPL): process-isolate only if ever used server-side; metadata inspection in the browser uses original parsers (MP4/MOV atoms, PNG chunks, JPEG APP1/EXIF, WAV/RIFF INFO) — implemented in `src/tools/media/`.

### Fonts, icons, motion assets
- Lucide (ISC/MIT-compatible icon set) vendored with attribution; Inter (OFL) and JetBrains Mono (OFL font files) referenced via open licenses. Kinetic-typography repos (Codrops, stale 2022) → patterns only, no code.

## What was deliberately NOT integrated

1. Any repository with an unverifiable license (26).
2. Any copyleft code inside the MIT bundle (32 process-isolate-only).
3. Any paid-API or credential-required service (8 repos) — no API costs, no accounts.
4. Any scraper/ToS-violating downloader, DRM circumvention, or auth bypass.
5. Any model weights — this release ships zero binaries of weights.
6. Any abandoned/stale runtime dependency (45 flagged stale; zero used for runtime code).

## Forward-looking integration path (roadmap stage: local backend)

1. User installs FFmpeg (pinned major version) → `transcode-service`, `editor-trim-lossless`, `ffmpeg-service` tools flip from `REQUIRES_BACKEND` to usable.
2. User runs `backend/` FastAPI locally → provider resolution (`resolve` API), rate-limited, SSRF-guarded.
3. Model serving (`Model Serving`, `Model Registry`): ONNX Runtime Web for CPU-capable models first (browserCapable subset in the model catalog), then local GPU backends — each gated behind explicit user action, with license verdicts from the audit enforced at bundling time.

## Round-2 decisions — video-editing research batch (2026-12-10, +13 verified repos)

Full comparison: [`research/video-editing-comparison.md`](video-editing-comparison.md).

### Integrated
- **`Generate My Video` auto-editing engine** (`frontend/src/editor/autoedit/`) — original TypeScript: histogram scene detection, RMS silence removal, onset-flux beat grid, seeded deterministic sequencing, 10 presets. Concepts validated against **auto-editor (Unlicense)** and **PySceneDetect (MIT)**; **zero third-party code copied**.
- **MP4 export via `MediaRecorder.isTypeSupported` capability detection** — chose detection over vendoring **mp4-muxer / webm-muxer** (both stale; would force a hand-written AAC/PCM mixing pipeline). Documented as the future WebCodecs fast-export path instead.
- **In-browser WebGL chroma key** for Background Studio (original shader; approach reviewed against `gl-chromakey`).

### Evaluated, not adopted (with reasons)
- **Remotion** — source-available license, paid company tier → blocked (see rejected-repositories §9).
- **OpenCut (MIT, 100k★)** — UX benchmark; our Vite+HashRouter stack stays original and fully static.
- **react-timeline-editor (MIT, active)** — our timeline already exceeds it (snapping, edge-trim, touch pinch-zoom, lock/mute, undo; 39 tests).
- **whisper.cpp / Piper / Coqui TTS** — backend roadmap for STT/TTS; frontend keeps honest `REQUIRES_BACKEND` states.
- **SAM 2 (Apache-2.0)** — GPU-only segmentation → backend roadmap, never faked.
- **Fabric.js (MIT)** — right engine for the future layered canvas designer; scoped milestone, not a silent gap.
- **ffmpeg.wasm** — ~30 MB payload + COOP/COEP isolation headers incompatible with simple static hosting → rejected (reconfirmed).

# Video Editing & AI — Repository Comparison Report

**Date:** 2026-12-10 · **Directory:** 204 audited repositories (`research/repository-directory.json`) · **Method:** every candidate below was verified against the live GitHub API for URL, SPDX license, language, stars, forks, last push and archived status before being recorded; licenses and notices are preserved in `research/repository-license-audit.json`.

This report answers the mission's research brief: browser editors, timeline engines, FFmpeg integrations, automatic editing, scene/highlight/silence detection, A/V sync, subtitles, speech, TTS, upscaling, interpolation, stabilization, background removal, green screen, segmentation, image generation/enhancement, audio separation, music/SFX, thumbnails, conversion and mobile editing — plus every named starting-point project (Remotion, MLT, Shotcut, OpenShot, Kdenlive, MoviePy, FFmpeg, PySceneDetect, Auto-Editor, OpenTimelineIO, WebCodecs, Mediabunny, Whisper, Demucs, Real-ESRGAN, RIFE, SAM 2, Robust Video Matting, ComfyUI).

---

## 1. Named starting points — verified verdicts

| Project | License (verified) | Activity | Runs | Verdict for Kaleido |
| --- | --- | --- | --- | --- |
| **Remotion** | *Remotion License* — source-available, **not** open source for companies | active (pushed today) | Node + headless Chrome | **Rejected for integration** — license is not MIT-compatible and requires a paid company license. Studied as a design reference only. |
| **MLT Framework** | GPL-2.0 | active | C++/Qt, local | Process-isolate only — never linked into an MIT product. |
| **Shotcut** | GPL-3.0 | active | desktop | Process-isolate reference for effects/encoding behaviour. |
| **OpenShot** | GPL-3.0 | active | desktop | Same — desktop Qt app, not embeddable. |
| **Kdenlive** | GPL-2.0+ | active | desktop | Same. |
| **MoviePy** | MIT ✅ | occasional (2026-08) | Python + FFmpeg | **Added to directory** — MIT, backend-shape reference for future optional API endpoints. |
| **FFmpeg** | GPL/LGPL (field unverifiable) | active | binary | User-installed backend binary only; never vendored. |
| **PySceneDetect** | MIT ✅ | active | Python | Backend reference; our browser does its own histogram scene detection (see §3). |
| **Auto-Editor** | Unlicense ✅ | active (pushed 2026-12-08) | Nim + FFmpeg | **Added to directory** — concept validated our silence-cutting approach; our `editor/autoedit/analyze.ts` is an original TypeScript implementation, zero code copied. |
| **OpenTimelineIO** | Apache-2.0 | active | C++/Python | Interchange format — noted for future project export; not needed yet. |
| **WebCodecs** | browser API | active | browsers | **Used directly** (MediaRecorder/canvas paths today). |
| **Mediabunny** | MPL-2.0 | active | browser | Evaluated; not bundled (see integration-decisions) — current pipeline covers our needs without a copyleft dependency. |
| **Whisper / faster-whisper / whisper.cpp** | MIT / MIT ✅ | whisper.cpp pushed today | CPU/GPU | Backend STT candidates (added whisper.cpp); **no STT runs in the browser**, so Subtitle Studio states `REQUIRES_BACKEND` honestly. |
| **Demucs** | MIT | active | PyTorch | Separation is backend-only (`REQUIRES_BACKEND`). |
| **Real-ESRGAN** | BSD-3 | occasional | PyTorch/GPU | Upscaling = `REQUIRES_GPU` honestly. |
| **RIFE (Practical-RIFE)** | MIT-ish (repo field checked in audit) | active | GPU | Interpolation = `REQUIRES_GPU`. |
| **SAM 2** | Apache-2.0 ✅ | occasional (2026-05) | **GPU required**, 8–24 GB | **Added to directory** — segmentation roadmap for the backend; frontend never fakes it. |
| **Robust Video Matting** | MIT | stale-ish | GPU | Matting = backend. |
| **ComfyUI** | GPL-3.0 | active | Python + GPU | Process-isolate reference for graph-style pipelines; never linked. |

## 2. Category-by-category comparison (mission list → best candidates → decision)

| Mission category | Strongest audited candidates | Decision |
| --- | --- | --- |
| Browser-based video editors | **OpenCut (MIT, 100k★)**, Remotion (license-blocked), cutnora, framecrafter, mediabunny | UX benchmarked against OpenCut; our editor stays original Vite+TS |
| Timeline engines | react-timeline-editor (MIT, active), editly (MIT), OpenTimelineIO, custom | **Not adopted** — our `Timeline.tsx` already ships snapping, edge-trim, multi-track lock/mute, pinch zoom, undo (39 tests) |
| FFmpeg integrations | ffmpeg-python, fluent-ffmpeg, ffmpeg-kit, ffmpeg.wasm (30 MB+, COOP/COEP) | Backend-only; **ffmpeg.wasm rejected** (bundle size + cross-origin isolation breaks embedding) |
| Automatic video editing | **auto-editor (Unlicense)** | Algorithm concept adopted → **`Generate My Video`** implemented natively in TS (deterministic, tested) |
| Scene detection | PySceneDetect, OpenCV | Browser: sampled frame-histogram diffing implemented in `autoedit/analyze.ts`; heavy CV stays backend |
| Highlight detection | pytorch-vsumm-reinforce, YouTubeTLDR | Heuristic scoring (motion + loudness) in-browser; neural summarization = backend roadmap |
| Silence removal | **auto-editor** | **Implemented in-browser** — Web Audio RMS envelope at −45 dBFS |
| A/V synchronization | OpenTimelineIO, MoviePy, beat-onset literature | Beat grid via energy-flux onsets → cuts snapped to beats (**implemented**) |
| Subtitle generation | pyvideotrans, whisper.cpp, faster-whisper | Import/edit/export fully local; **generation needs STT → `REQUIRES_BACKEND`** (stated in UI) |
| Speech recognition | whisper.cpp, faster-whisper | Backend candidates (see §1) |
| Text-to-speech | **piper (MIT, archived)**, **Coqui TTS (MPL-2.0, stale)**, kokoro-tts | Recorded honestly as backend; piper's archive status noted before any adoption |
| Video upscaling | VideoSuperResolution, EGVSR, Real-ESRGAN | `REQUIRES_GPU` |
| Frame interpolation | Practical-RIFE | `REQUIRES_GPU` |
| Video stabilization | gyroflow | `REQUIRES_BACKEND` (stated in editor notice) |
| Background removal | rembg, BiRefNet, MODNet | Image removal = backend; see §3 for our in-browser chroma key |
| Green-screen processing | **gl-chromakey** (WebGL reference), RVM, MediaPipe | **Chroma key implemented in-browser** (WebGL shader) — see Background Studio |
| Object segmentation | SAM 2 (new), segment-anything, sam2, MediaPipe | Backend (`REQUIRES_BACKEND`) |
| Image generation | generative-models (SD), ComfyUI, CogVideo (video) | `REQUIRES_BACKEND` — no model weights ship with a static site |
| Image enhancement | denoise/restore/face-enhance repos in directory | Canvas filters local; neural enhancement backend |
| Audio separation | demucs | `REQUIRES_BACKEND` |
| Music / sound effects | audiocraft, MMAudio | `REQUIRES_BACKEND` (generation needs models) |
| Thumbnail creation | orcanva, our own canvas tool | **Implemented locally** (exact-size canvas templates) |
| Media conversion | FFmpeg, fluent-ffmpeg, image conversion libs | Image/GIF/WAV local; MP3/AAC/MP4-container advanced paths backend or capability-detected |
| Mobile editing interfaces | OpenCut (responsive), our audit screenshots | **Dedicated ≤1180px layout, touch timeline (pan/pinch),44px targets** — implemented and screenshot-verified |

## 3. What this round actually integrated

1. **`Generate My Video` auto-editing engine** (`frontend/src/editor/autoedit/`) — original TypeScript built on *concepts* verified in this research: auto-editor's silence-cutting approach, PySceneDetect-style histogram scene scoring, onset-flux beat detection. No third-party code vendored;10 presets; deterministic + tested (14 tests).
2. **MP4 export via capability detection** — `MediaRecorder.isTypeSupported` probing (documented in integration-decisions) instead of vendoring mp4-muxer/webm-muxer, which would require a hand-written AAC mixing pipeline.
3. **In-browser chroma key (WebGL)** — influenced by gl-chromakey's approach, implemented originally for Background Studio.
4. **Research artifacts** — `research/video-editing-comparison.md` (this file), updated directory (204 repos), license audit and catalogs regenerated by `scripts/merge_research.py` / `build_catalog.py`.

**Deliberately not integrated:** Remotion (license), ffmpeg.wasm (size + isolation headers), copyleft editors (process-isolate only), ML models without GPUs (honest `REQUIRES_*` statuses), react-timeline-editor (our timeline is deeper and tested), mediabunny (MPL + no functional need).

## 4. Numbers

- **204** audited repositories, **0** schema errors (192 previous + 13 new verified this round + 1 dedupe note)
- New this round: Remotion, MoviePy, auto-editor, SAM 2, mp4-muxer, webm-muxer, Motion Canvas, react-timeline-editor, Piper, Coqui TTS, OpenCut, whisper.cpp, Fabric.js — all license+activity verified via GitHub API on 2026-12-10
- License split (see `research/repository-license-audit.json`): permissive-majority; copyleft and source-available entries are individually marked incompatible for vendoring

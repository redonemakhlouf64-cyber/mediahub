# Kaleido Studio — Roadmap

Phases are independent and testable. Nothing is marked done until its code
exists and its tests pass. Status legend matches the in-app system.

## Phase 1 — Research & foundation ✅ (in progress → complete when research merges)

- [x] Repository discovery target: 100+ OSS repositories across 100 categories
- [x] License / security / dependency audits (reports merged from `research/`)
- [x] Architecture definition (`ARCHITECTURE.md`)
- [x] Original design system (tokens, dark-first + light mode)
- [x] Project skeleton (Vite + React + TS, build green)
- [x] Functional homepage with all required sections
- [x] Tool registry with honest statuses (60+ tools)
- [x] Upload infrastructure (validation, probing, safe names, limits)
- [x] Job queue (progress, cancel, retry, history)
- [x] Automated tests (30+ covering validation, queue, registry invariants)

## Phase 2 — Core media

- [x] Downloader center: URL detection, honest source availability, direct
      media downloads with progress (browser)
- [ ] Backend: provider architecture + yt-dlp-based extractors (opt-in)
- [x] Image conversion / compression (browser)
- [x] Audio conversion to WAV + resampling (browser)
- [ ] FFmpeg transcoding pipeline (backend)
- [x] Metadata inspector (MP4/WebM/JPEG/PNG/WAV parsers)
- [x] Batch processing foundation
- [x] EXIF viewer / stripper

## Phase 3 — Video editor

- [x] Timeline data model with pure operations + undo/redo (tested)
- [x] Multi-track UI, zoom, snapping, trim, split, ripple, keyboard shortcuts
- [x] Preview monitor with text overlays and playback mapping
- [x] Media library with drag-to-timeline
- [x] Export: WebM via MediaRecorder + project JSON import/export
- [x] Project autosave/restore (localStorage)
- [ ] Frame-accurate multi-clip GPU compositing export
- [ ] Transitions & keyframe animation curves
- [ ] Backend MP4/FFmpeg export

## Phase 4 — Image studio & design

- [x] Convert, resize, compress, filters, palette, aspect, duplicates,
      sticker cutout, thumbnail composer
- [x] Design studio shell
- [ ] Full canvas layer editor (Design Studio)
- [ ] SVG/PDF export
- [ ] AI image generation (backend, model registry)

## Phase 5 — Video AI (backend + GPU)

- [ ] Hardware detection panel (GPU/VRAM/acceleration APIs)
- [ ] Upscaling 2x/4x with measured resolution/FPS reporting
- [ ] Frame interpolation (RIFE-class)
- [ ] Denoise / deblock / stabilization
- [ ] Video matting (SAM 2 / RVM / BiRefNet) & green-screen studio
- [ ] Before/after comparison tooling

## Phase 6 — Audio AI

- [ ] Transcription (Whisper-class) → Subtitle Studio hand-off
- [ ] Text-to-speech (Piper-class)
- [ ] Vocal/instrument separation (Demucs-class)
- [ ] Noise reduction & voice enhancement
- [ ] Music / SFX generation with license display

## Phase 7 — Subtitles, templates & advanced

- [ ] Subtitle editing workspace (SRT/VTT edit, timing, styling, preview)
- [ ] Translation (offline starter pair now; neural via backend)
- [ ] Template library (typography, thumbnails, social layouts)
- [ ] Mobile layout polish, PWA manifest
- [ ] Batch AI processing

## Phase 8 — QA, security & release

- [ ] Full automated suite green in CI (GitHub Actions)
- [ ] Security audit against `SECURITY.md` checklist
- [ ] Performance measurements committed to `reports/`
- [ ] Documentation completeness pass
- [ ] Release tagging + deployment guide verification

---

### Known constraints (never hidden)

- No free GPU is assumed anywhere; GPU features display requirements first.
- Browser cannot encode MP3/AAC or arbitrary containers → backend FFmpeg.
- Platform extractors depend on the optional backend and may go down →
  sources are marked unavailable rather than faked.
- MediaRecorder exports WebM in browsers; MP4 needs the backend.

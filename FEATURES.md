# Features

Every feature below maps to real code. Statuses use the platform's
seven-value honesty system (see `TOOLS_CATALOG.md` for the generated
per-tool list).

## Status legend

| Status | Meaning |
| --- | --- |
| `IMPLEMENTED` | End-to-end pipeline works in this build |
| `IMPLEMENTED_WITH_LIMITATIONS` | Works, with documented constraints |
| `EXPERIMENTAL` | Real code, may be unstable |
| `REQUIRES_GPU` | Needs a GPU to run acceptably |
| `REQUIRES_BACKEND` | Needs the optional processing backend |
| `BLOCKED` | Cannot ship until an external blocker clears |
| `NOT_IMPLEMENTED` | Planned — no code yet |

## 1. Platform & UX

- Homepage with logo, navigation, global search (Ctrl/⌘K), upload,
  recent projects, favorites, featured AI tools, studio entry points,
  templates, tool library, processing queue, settings — **IMPLEMENTED**
- Dashboard with measured stats (tools by status/category, jobs, history)
  — **IMPLEMENTED**
- Dark-first design system with optional light mode, category accent colors,
  glass surfaces, responsive layout, accessible focus states — **IMPLEMENTED**
- Global search palette over tools/pages/actions — **IMPLEMENTED**
- Favorites, history, projects, settings (theme, limits, backend endpoint,
  privacy) — **IMPLEMENTED**
- Keyboard shortcuts (search, escape) — **IMPLEMENTED**
- English/Arabic UI (141-key dictionary, parity-tested), instant language
  switcher, `?lang=ar|en` deep links, document-level RTL via logical CSS —
  **IMPLEMENTED**
- Mobile-first layouts verified with rendered screenshots at 320–1024px
  (no horizontal overflow; tablet collapses to a drawer shell) —
  **IMPLEMENTED**

## 2. Upload & processing infrastructure

- Multi-file drag-and-drop upload with progress — **IMPLEMENTED**
- Magic-byte + MIME validation, mismatch rejection, size caps — **IMPLEMENTED**
- Filename sanitising (traversal/control/length) — **IMPLEMENTED**
- Native media probing (dimensions, duration) — **IMPLEMENTED**
- Job queue with real progress, cancellation, retry, failure reporting,
  history integration — **IMPLEMENTED**
- Object URL lifecycle management — **IMPLEMENTED**
- Optional backend job queue API (submit/poll/cancel/retry/delete, real
  progress only, host-detected model registry) — **IMPLEMENTED**
  (optional backend)

## 3. Downloader center

- Six-step workflow (paste → detect → check availability → media details →
  format choice → download, or an honest explanation with an official
  alternative) — **IMPLEMENTED**
- Six-status truthful provider vocabulary (available · limited · backend
  required · temporarily unavailable · unsupported · authentication
  required), synced frontend ↔ backend by test — **IMPLEMENTED**
- Individual provider modules for all 16 sources (frontend
  `src/downloader/providers/`, backend `backend/app/providers/`) with a
  defensive registry — one broken module cannot break detection —
  **IMPLEMENTED**
- `GET /api/download/providers` status listing + `POST /api/download/resolve`
  format listing — **IMPLEMENTED** (optional backend)
- Direct media URL download with streaming progress and safe filenames —
  **IMPLEMENTED** (status `limited`: host must allow CORS)
- Internet Archive provider — public metadata API, browser-native
  (CORS verified `*`) and backend — **IMPLEMENTED**
- Platform extractors (YouTube/TikTok/Instagram/Facebook/Reddit/X/
  Pinterest/Vimeo/Dailymotion/Twitch/SoundCloud/Tumblr) —
  **REQUIRES_BACKEND** (registered but honestly unavailable without it;
  Threads = unsupported, LinkedIn = auth_required — never bypassed)
- Backend URL/SSRF validation with private-range blocking — **IMPLEMENTED**
- Backend provider registry with `ProviderUnavailable` honesty contract —
  **IMPLEMENTED**

## 4. Video editor

- Timeline data model (tracks/clips/keyframes) with pure operations —
  **IMPLEMENTED**
- Multi-track UI: zoom, snapping, trim handles, split, ripple, reorder,
  keyboard shortcuts, undo/redo — **IMPLEMENTED**
- Preview monitor with text overlays and playback mapping — **IMPLEMENTED**
- Media library with drag-to-timeline — **IMPLEMENTED**
- Mobile-first editor layout with touch timeline — **IMPLEMENTED**
- Non-destructive crop (rect mask, live preview) — **IMPLEMENTED**
- "Generate My Video": local auto-edit engine (scene/silence/beat
  analysis → editable timeline proposal) with presets, preview,
  regenerate and honest skipped-step reporting — **IMPLEMENTED**
- Export: WebM via MediaRecorder, MP4 only when the browser reports
  support (capability-detected, honest label otherwise) + project JSON
  import/export — **IMPLEMENTED_WITH_LIMITATIONS**
- Project autosave/restore — **IMPLEMENTED**
- Frame-accurate multi-clip GPU compositing and keyframe curves —
  **NOT_IMPLEMENTED** (backend/next phase)

## 5. Image studio & tools

- Convert / resize / compress with measured real output sizes —
  **IMPLEMENTED**
- Filter chain (brightness, contrast, saturation, temperature, sharpen,
  blur, vignette, grain…) with before/after — **IMPLEMENTED**
- Palette extraction, aspect conversion, perceptual duplicate detection,
  sticker cutout, thumbnail composer — **IMPLEMENTED**
- Batch processing across files — **IMPLEMENTED**

## 6. Audio tools

- Audio → WAV conversion with resampling/downmix — **IMPLEMENTED**
- Compression/normalization chain with measured dB reporting —
  **IMPLEMENTED**
- Waveform viewer with peak/RMS stats — **IMPLEMENTED**
- Transcription, TTS, separation, music generation — **REQUIRES_BACKEND**

## 7. Media utilities

- QR generator (own encoder, decode-verified in tests) — **IMPLEMENTED**
- GIF maker (own GIF89a/LZW encoder, decode-verified) — **IMPLEMENTED**
- GIF ⇄ video — **IMPLEMENTED_WITH_LIMITATIONS** (WebM only, browser-bound)
- Container metadata inspector (MP4/WebM/JPEG/PNG/WAV parsers) —
  **IMPLEMENTED**
- EXIF viewer/stripper — **IMPLEMENTED**
- Scene detector, contact sheet, frame extraction, smart renamer —
  **IMPLEMENTED**
- PDF ⇄ image, duplicate detection, aspect tools — **IMPLEMENTED**
- Subtitle Studio: SRT/VTT editor with automatic Arabic RTL (bidi) cue
  direction and preview — **IMPLEMENTED**

## 8. Text & design

- Typography studio: searchable original preset library, animation state
  machine, PNG export of current frame, local font loading —
  **IMPLEMENTED**
- Rule-based offline writing assistant (titles/descriptions/hashtags/prompts)
  — **IMPLEMENTED_WITH_LIMITATIONS**
- Design template gallery with live previews wired to the Thumbnail
  Maker — **IMPLEMENTED**
- Full layer-based design editor — **NOT_IMPLEMENTED** (Phase 4)

## 9. AI workspaces

- Model registry foundation with license/VRAM display — **EXPERIMENTAL**
- Image/video/audio AI pipelines (generation, enhancement, matting,
  transcription, TTS, separation) — **REQUIRES_BACKEND** / **REQUIRES_GPU**
  (hardware detected before jobs launch; no fake results)
- Background Studio: in-browser WebGL chroma key (YUV chroma distance +
  spill suppression) with honest WebGL-unavailable fallback; AI subject
  matting stays backend-only — **IMPLEMENTED_WITH_LIMITATIONS**

## 10. Security & privacy

- Local-only processing by default, no telemetry, no third-party scripts —
  **IMPLEMENTED**
- Backend SSRF defences, argument-array subprocess policy, rate limiting,
  temp storage TTL — **IMPLEMENTED** (core); full queue isolation in Phase 2

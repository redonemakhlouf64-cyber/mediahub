# Kaleido Studio — Feature Audit

**Date:** 2026-12-10 · **Audited commit:** `2472e67` (main) · **Live:** https://mediahub-ib1e.netlify.app

Method: full source inspection of every route, component, service and pipeline; production build
+ typecheck + test suite; rendered-page inspection with a real browser at 320 / 360 / 375 / 390 /
768 / 1024 widths against the live site. A feature is only "Fully working" when its code path is
implemented **and** exercised — interface existence alone is never counted.

## Status vocabulary (per mission spec)

`Fully working` · `Partially working` · `UI only` · `Requires backend` · `Broken` · `Not implemented`

---

## 1. Routes & pages

| Route | Status | Evidence / gap |
|---|---|---|
| `/` Home | Fully working | 15 sections, live counts from registry, real links. **Layout bug:** badge row overflows at 320px. |
| `/dashboard` | Fully working | Real stats from registry + storage (favorites/queue/recent). |
| `/tools` | Fully working | 59 tools, category/status filters, favorites. **Layout bug:** status pill spills outside card at 768px. |
| `/tools/:toolId` | Fully working | Renders real `TOOL_UI` workspace for usable tools; honest state pages for backend tools. |
| `/downloader` | Fully working | Live URL detection, direct + archive sources usable, platform extractors honestly marked "Needs backend". No auth/DRM bypass anywhere. |
| `/queue` | Fully working | Real job queue (localStorage + progress events), cancel/retry actions. |
| `/history` `/favorites` `/projects` | Fully working | Persistent real data via `lib/storage`. |
| `/settings` | Fully working | Theme, API base URL, data reset — persisted. |
| `/help` | Fully working | Static but accurate. |
| `/video-editor` | Partially working | Real editing + WebM export on desktop; **mobile layout inadequate** (header overflow at 390px, no dedicated touch layout, wheel-only zoom); duplicate/crop/volume actions missing from UI though volume/duplicate exist in the model. |
| `/image-studio` | Fully working | Real canvas pipeline (convert/compress/filters/aspect/palette/detect/sticker/thumbnail). |
| `/audio-studio` | Partially working | Aggregates 3 real tools (waveform, converter, compressor). Trim/fade editor + MP3/AAC = not implemented (honest note). |
| `/design-studio` | Partially working | Aggregates typography/thumbnail/sticker/palette. Layered canvas designer = not implemented (honest note). |
| `/subtitle-studio` | Fully working | SRT/VTT import-edit-validate-merge-split-export + styled preview; renders well at 375px. Transcription/translation/burn-in = Requires backend (honest). |
| `/background-studio` | Requires backend | Chroma key / segmentation not implemented in browser yet (mission: add in-browser chroma key). |
| `/ai/:area` (7 workspaces) | Requires backend | Honest capability shells linking to backend roadmap. `ai-translate` correctly downgraded (no engine ships). |
| `*` | Fully working | Redirects home. |

**No broken links, no `alert()`, no TODO stubs, no empty handlers found in source** (grepped).

## 2. Video editor feature matrix

| Feature | Status | Notes |
|---|---|---|
| Import video/images/audio (validated + probed) | Fully working | `importMedia.ts` |
| Trim / split / move / reorder / delete | Fully working | model `ops.ts` + pointer-driven timeline |
| Duplicate clip | Partially working | model implements `duplicateClip`; **no UI button** |
| Crop | Not implemented | transform has x/y/scale/rotate only |
| Resize / rotate | Fully working | inspector Transform |
| Multi-track video/audio/text/overlay | Fully working | 4 track kinds, snapping, zoom |
| Text overlays + typography | Fully working | style/position/outline |
| Transitions & filters | Fully working | crossfade/blur/brightness… applied in preview + export |
| Volume | Partially working | model + export honour it; **no inspector slider** |
| Timeline zoom | Partially working | wheel zoom only — **no pinch/touch zoom** |
| Playback & seeking | Fully working | synced media elements, scrub, keyboard |
| Autosave / project save-load JSON | Fully working | localStorage + download/upload |
| Undo/redo | Fully working | coalesced gestures |
| Export (WebM VP9/VP8+Opus, realtime) | Fully working | queue job with progress; MP4 = backend (honest) |
| Mobile layout | Broken | project-name header overflows at 390px; panels are desktop columns squeezed onto phones; controls can crowd the preview |
| Auto-edit ("Generate My Video") | Not implemented | mission #5 — to be built |

## 3. Design / responsive audit (live site, real screenshots)

| Width | Result |
|---|---|
| 320px | **Broken:** hero badge row overflows right edge. Topbar OK, drawer nav OK. |
| 360px | Downloader page OK; grids borderline (`.grid-2` minmax(340px) leaves ~0 slack). |
| 375px | Subtitle Studio good (toolbar wraps, touch-sized rows). |
| 390px | **Broken:** editor header (project input) overflows; editor dropzone text clipped. |
| 768px | **Broken:** tool-card status pill spills outside card; otherwise 3-col grid fine. |
| 1024px | Desktop layout fine. |

Other findings: single breakpoint (960px) — no phone-specific tuning; tables not wrapped in
scroll containers; touch targets ~36–38px (<44px recommendation); **no RTL support and no
i18n at all** (English hardcoded); `.btn` hover transform on touch is harmless but spacing at
320px is tight.

## 4. Other studios / features

| Area | Status |
|---|---|
| AI Image / AI Video / Background / TTS / STT / separation / music / video-gen | Requires backend (honest shells, no fake buttons) |
| Downloader platform extractors (YouTube…LinkedIn) | Requires backend (documented extractors only; never bypasses auth/DRM) |
| QR / GIF / metadata / EXIF viewers | Fully working (in-house encoders + parsers) |
| PDF → image | Requires backend (honest); image → PDF Fully working |
| Model registry / hardware reporting | UI only today (static research data, no runtime capability API) |
| Backend jobs API (submit/queue/progress/cancel/retry/results) | Partially working — FastAPI ships health/capabilities/resolve + rate limiting (26 tests); **no job endpoints yet** |
| i18n EN/AR + RTL | Not implemented |
| Linting | Not implemented (typecheck + tests only) |

## 5. Priority repair list (this mission)

1. **Fix broken layout** — 320/390/768 overflow bugs, table wrappers, card pill spill, phone breakpoints.
2. **Coherence** — consistent touch targets, spacing, loading/empty states everywhere.
3. **Mobile first** — dedicated editor mobile layout, touch timeline (pinch zoom, tap-select, horizontal scroll), expandable panels, i18n + RTL.
4. **Editor completeness** — duplicate button, volume slider, crop controls.
5. **Auto-edit** — real "Generate My Video" pipeline with presets producing an editable timeline.
6. **Research** — 100+ repo verification + comparison report; integrate only compatible pieces.
7. **Studios** — in-browser chroma key, noise reduction, templates, before/after compare, subtitle RTL.
8. **Backend** — job submission/progress/cancel/retry/results + hardware reporting API.
9. **QA** — lint, integration/browser/viewport/RTL tests, then deploy + verify.

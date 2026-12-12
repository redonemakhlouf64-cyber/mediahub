# Kaleido Studio — Architecture

## 1. Overview

Kaleido Studio is a **two-tier, independently deployable** creative media
platform:

```
┌────────────────────────────────────────────────────────────────────┐
│  FRONTEND (static, deployable anywhere)                           │
│  React 18 · Vite · TypeScript · CSS design tokens                 │
│                                                                    │
│  ┌──────────────┐ ┌──────────────┐ ┌────────────────────────────┐  │
│  │ Tool registry │ │ Job registry │ │ Upload manager            │  │
│  │ (statuses)    │ │ (queue)      │ │ (validation, probing)     │  │
│  └──────────────┘ └──────────────┘ └────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │ Browser pipelines: Canvas/WebGL · Web Audio · WebCodecs ·    │  │
│  │ MediaRecorder · Web Workers · WASM                           │  │
│  └──────────────────────────────────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │ Tool workspaces (tools/<area>/*) · Studios · Editor core     │  │
│  └──────────────────────────────────────────────────────────────┘  │
└───────────────▲──────────────────────────────────────▲─────────────┘
                │ /api (optional)                      │ fetch (direct
                │                                      │ media URLs)
┌───────────────┴──────────────────────────────────────┴─────────────┐
│  OPTIONAL BACKEND (Python 3 · FastAPI · FFmpeg · queue)           │
│  ┌──────────┐ ┌───────────┐ ┌───────────┐ ┌──────────────────────┐ │
│  │ Provider  │ │ FFmpeg    │ │ Model     │ │ Job queue + workers  │ │
│  │ registry  │ │ adapter   │ │ registry  │ │ (cancel/progress)    │ │
│  └──────────┘ └───────────┘ └───────────┘ └──────────────────────┘ │
│  Storage adapter: local temp dir (S3-compatible later)             │
└────────────────────────────────────────────────────────────────────┘
```

**Key decisions**

| Decision | Rationale |
| --- | --- |
| Static frontend, no Next.js | Deployable to any static host; no SSR lock-in |
| No mandatory Cloudflare | Any host or local `npx serve dist` works |
| Browser-first processing | Free, private, offline-capable for core tools |
| Optional backend | Unlocks extractors, FFmpeg and AI without forcing them |
| Provider pattern (download sources) | A broken source is marked unavailable; others keep working |
| Model registry (AI) | Licenses, VRAM and runtime shown *before* a job starts |
| Job registry (long ops) | Uniform progress, cancel, retry, history across all pipelines |
| Honest status system | 7-value `ImplementationStatus` on every tool, machine-readable |

## 2. Frontend structure

```
frontend/src/
├── main.tsx               # theme bootstrap, mount
├── App.tsx                # HashRouter routes (static-host friendly)
├── types.ts               # Tool, MediaFile, UploadRecord, ProcessingJob…
├── registry/tools.ts      # single source of truth: every tool + status
├── i18n/                  # EN/AR dictionaries, t()/useT(), RTL document switch
├── editor/                # video editor workspace + Generate My Video wizard
├── studios/               # subtitle/design studio workspaces
├── styles/                # app/editor/subtitle CSS (logical properties, RTL pins)
├── lib/
│   ├── upload.ts          # magic-byte validation, probing, safe names
│   ├── jobs.ts            # job queue: runners, progress, cancel, retry
│   ├── storage.ts         # namespaced localStorage: theme/favorites/quota
│   └── status.ts          # status → label/color helpers
├── components/            # Layout, SearchPalette, UploadsPanel, QueuePanel…
├── pages/                 # Home, Dashboard, Catalog, ToolPage, Downloader…
├── pages/studios/         # Video/Image/Audio/Design/Subtitle/AI workspaces
└── tools/<area>/          # real tool implementations, owned per area:
    ├── media/             #   QR, GIF, metadata, EXIF
    ├── image/             #   convert, compress, filters, palette…
    ├── av/                #   audio conversion, waveform, scenes, frames…
    └── text/              #   typography studio, writing assistant
```

### 2.1 The tool registry contract

Every tool record carries:

- `status`: `IMPLEMENTED | IMPLEMENTED_WITH_LIMITATIONS | EXPERIMENTAL |
  REQUIRES_GPU | REQUIRES_BACKEND | BLOCKED | NOT_IMPLEMENTED`
- `runtime`: `browser | backend | hybrid | none`
- `statusNote`: the human-readable capability report shown on its page
- `gpuUseful`: whether GPU changes the experience meaningfully

Invariant (enforced by tests): **a tool whose runtime is `backend` can never
be marked usable**, and every status must come from the allowed set.

### 2.2 The job registry contract

```ts
registerRunner(toolId, async (job, { signal, onProgress }) => {
  onProgress(40, "encoding");
  return { resultUrl, resultName }; // real object URL of the output
});
enqueue(toolId, title, detail);      // drives the runner
```

- Progress values come from real pipeline stages — never simulated.
- `AbortSignal` cancellation is honoured by every runner.
- Failures store the thrown message and appear in History.
- Jobs with no runner fail loudly with an explicit error (no silent fake).

### 2.3 Upload manager

1. Size limit (configurable in Settings).
2. Magic-byte sniffing (PNG/JPEG/WebP/GIF/MP4/WebM/RIFF/ID3/OGG/FLAC/PDF).
3. Declared-MIME vs sniffed-kind mismatch → rejected.
4. Filename sanitising (traversal, control chars, length cap).
5. Native-decoder probing for dimensions/duration.
6. Object-URL lifecycle: created on ingest, revoked on removal/cleanup.

Files never leave the device in browser-only mode.

## 3. Backend structure (Phase 2+)

```
backend/
├── app/
│   ├── main.py            # FastAPI app, CORS, rate limit, error mapping,
│   │                      #   /api/jobs*, /api/models, /api/health,
│   │                      #   /api/download/providers + /resolve
│   ├── config.py          # env-driven settings (no secrets in code)
│   ├── jobs.py            # job store + workers: progress, cancel, retry,
│   │                      #   system-check handler, host model detection
│   ├── providers/         # one module per download source + registry
│   └── security/          # SSRF checks, URL allow-list, rate limiting
└── tests/                 # pytest suite (42 tests)
```

Rules:

- FFmpeg invoked via `subprocess` with an **argument array** — no
  `shell=True`, no string interpolation of user input.
- All URLs from users validated (scheme allow-list, DNS resolution
  checks, private-range blocking) — SSRF defence.
- Uploads land in per-job temp directories with TTL cleanup.
- Job IDs are UUIDv4; no sequential enumeration.

## 4. Data flow examples

**Image compression (browser-only):**
file → validation → `createImageBitmap` → canvas re-encode (quality binary
search measured against the real blob) → download link + history entry.

**Video trim & export (browser):**
import → asset probe → timeline model ops (pure, undoable) → preview via
`<video>.currentTime` mapping → export via canvas `captureStream()` +
MediaRecorder → WebM.

**Platform download (backend):**
URL → provider detection → provider `resolve(url)` returns formats
(thumbnail, duration, size when known) → user picks → job downloads to
temp storage → streaming response → TTL cleanup. If `resolve` throws
`ProviderUnavailable`, the UI shows the source as unavailable.

**AI enhancement (backend):**
hardware probe → model registry shows VRAM/requirements → job enqueued →
worker runs model with progress callbacks → output + measured stats
(input/output resolution, FPS, codec, processing time) reported — never
invented quality percentages.

## 5. Security architecture

See [SECURITY.md](SECURITY.md) for the full threat model. Summary:

- Untrusted inputs: uploaded files, external URLs, filenames, model outputs.
- Browser: MIME/magic-byte validation, size caps, `rel`-safe links, no
  `dangerouslySetInnerHTML` for user content, no third-party script CDNs.
- Backend: argument-array subprocess calls, URL allow-lists + private-IP
  blocking, rate limiting, per-job isolation, temp TTL, no secrets in repo.
- Privacy: no telemetry; local storage only; backend runs where you run it.

## 6. Performance architecture

- Route-level and area-level **code splitting**: tool areas load lazily.
- Icons: explicit import map (no `icons` catch-all).
- AI model weights are **never** loaded at page start; downloads happen on
  demand and are cached by the backend.
- Job queue caps (queue depth + file size) prevent runaway memory use.
- Object URLs are revoked on removal; finished jobs can be cleared.
- Budgets and measured numbers: [PERFORMANCE.md](PERFORMANCE.md).

## 7. Extension points

| Extension point | How |
| --- | --- |
| New tool | Add record in `registry/tools.ts` + component in `tools/<area>/` + entry in that area's index |
| New download source | New provider module in `backend/app/providers/` + registry entry; frontend source list update |
| New AI model | Entry in model registry (license, VRAM, loader, task) — UI picks it up automatically |
| New export preset | Data entry in the owning tool's preset module |
| New theme accent | Token in `styles/tokens.css` |

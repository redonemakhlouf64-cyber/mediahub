# Kaleido Studio

**An open-source, all-in-one AI media creative & downloading platform.**

Video editing · image processing · audio workspaces · subtitles · design ·
downloader center · AI pipelines — one consistent interface, honest capability
reporting, local-first processing.

> **Status:** active development. Every tool in the app carries a real
> implementation status (`IMPLEMENTED`, `IMPLEMENTED_WITH_LIMITATIONS`,
> `EXPERIMENTAL`, `REQUIRES_GPU`, `REQUIRES_BACKEND`, `BLOCKED`,
> `NOT_IMPLEMENTED`). Nothing is ever labelled complete unless a working
> pipeline backs it.

---

## What is this?

Kaleido Studio is a self-hostable creative studio:

| Layer | Technology | Runs where |
| --- | --- | --- |
| Frontend | React 18 + Vite + TypeScript | Any static host or locally |
| Browser pipelines | Canvas/WebGL, Web Audio, WebCodecs, Web Workers, WASM | On your device, offline |
| Optional backend | Python + FastAPI + FFmpeg + job queue | Your own machine/server |
| AI models | Open weights, registry-driven, downloaded on demand | Your GPU or CPU |

The frontend is fully deployable on its own (GitHub Pages, Netlify, or
`npx serve dist`). The optional backend unlocks platform extractors,
FFmpeg transcoding and AI model inference. **No Cloudflare, Next.js or
vendor lock-in is required.**

## Quick start (frontend)

```bash
cd frontend
npm install
npm run dev        # http://localhost:5180
npm test           # vitest suite (573 tests)
npm run lint       # ESLint (0 errors)
npm run build      # static bundle in dist/
```

### Windows / macOS / Linux

Requirements: Node.js 20+ (tested on 22). The same three commands work on all
three platforms; on Windows use PowerShell or Git Bash.

### Optional backend (Phase 2+)

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --port 8400
```

Then point the frontend at it in **Settings → Optional processing backend**
(the dev server proxies `/api` automatically). The backend exposes an
optional job queue (`POST/GET /api/jobs` with cancel/retry/delete and live
progress) and an honest model-availability registry (`GET /api/models`) —
availability is detected on the host, never assumed.

### Languages

The UI ships in English and Arabic (141-key dictionary, tested for parity).
The globe button in the topbar switches instantly; `https://…/?lang=ar`
opens the site directly in RTL.

## Documentation

| Document | Purpose |
| --- | --- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | System design, modules, data flow |
| [ROADMAP.md](ROADMAP.md) | Phases and what ships when |
| [FEATURES.md](FEATURES.md) | Feature inventory |
| [TOOLS_CATALOG.md](TOOLS_CATALOG.md) | Every tool + status (generated) |
| [docs/REPOSITORY_RESEARCH.md](docs/REPOSITORY_RESEARCH.md) | 100+ audited OSS repositories |
| [docs/MODEL_CATALOG.md](docs/MODEL_CATALOG.md) | AI models, licenses, VRAM |
| [docs/LICENSE_AUDIT.md](docs/LICENSE_AUDIT.md) | License compatibility audit |
| [SECURITY.md](SECURITY.md) | Threat model and controls |
| [PERFORMANCE.md](PERFORMANCE.md) | Budgets and measured numbers |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Hosting options |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to contribute |

Machine-readable reports live in [`reports/`](reports/).

## Principles

1. **Honest capability reporting** — a source that stops working is marked
   unavailable; a tool without a pipeline is marked not implemented.
2. **Local-first** — files stay on your device unless you explicitly connect
   a backend you control.
3. **No fake buttons** — every control drives real code.
4. **License hygiene** — only compatible, documented open-source components
   are integrated; everything else is recorded in the research audit.
5. **Respectful downloading** — public content you are entitled to access
   only. No auth bypass, no DRM circumvention, no private content.

## License

MIT — see [LICENSE](LICENSE). Third-party components keep their own
licenses; see [docs/LICENSE_AUDIT.md](docs/LICENSE_AUDIT.md).

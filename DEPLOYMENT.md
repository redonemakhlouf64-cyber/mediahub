# Deployment

Kaleido Studio is **two independently deployable pieces**. The frontend
works alone; the backend is optional.

## Frontend (static)

### Any static host

```bash
cd frontend
npm ci
npm run build          # → frontend/dist
```

Upload `dist/` to GitHub Pages, Netlify, Cloudflare Pages, S3, nginx, or
any static file server. The app uses `HashRouter` and a relative base
(`base: "./"`), so it works from a subpath (e.g. GitHub Pages project
sites) without configuration.

Local preview:

```bash
npx vite preview        # http://localhost:4173
# or
npx serve dist
```

### Development

```bash
cd frontend
npm install
npm run dev             # http://localhost:5180 (proxies /api → :8400)
npm test                # vitest
npm run typecheck
```

### Platform notes

- **Linux / macOS**: Node 20+.
- **Windows**: same commands in PowerShell or Git Bash.
- **Termux (Android)**: works with Node 20+; `ffmpeg` backend features need
  `pkg install ffmpeg` and running the backend with `termux-open`-free
  networking on `127.0.0.1`.

### Environment (frontend)

No secrets are used. Optional runtime config:

| Key (localStorage) | Purpose |
| --- | --- |
| `kaleido.v1.theme` | `dark` / `light` |
| `kaleido.v1.backendUrl` | Backend base URL (Settings UI) |
| `kaleido.v1.quota` | File-size cap / queue depth |

## Backend (optional)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8400
```

Health check: `curl http://127.0.0.1:8400/api/health`

### Configuration (environment variables)

| Variable | Default | Purpose |
| --- | --- | --- |
| `KALEIDO_HOST` | `127.0.0.1` | Bind address (keep local unless you add auth) |
| `KALEIDO_PORT` | `8400` | Port |
| `KALEIDO_CORS` | `http://localhost:5180` | Allowed origins |
| `KALEIDO_ALLOW_PRIVATE_URLS` | `false` | Set `true` only for LAN development |
| `KALEIDO_MAX_DOWNLOAD` | 4 GiB | Per-download cap |
| `KALEIDO_RATE_LIMIT` | 60/min | Per-IP request limit |
| `KALEIDO_TEMP_TTL` | `1800` | Temp file lifetime (seconds) |

**Do not expose the backend publicly without adding authentication** — it
intentionally runs on loopback by default.

### Reverse proxy example (nginx)

```nginx
server {
  listen 443 ssl;
  server_name studio.example.com;
  # frontend
  root /var/www/kaleido/dist;
  location / { try_files $uri $uri/ /index.html; }
  location /api/ {
    proxy_pass http://127.0.0.1:8400;
    proxy_read_timeout 300s;      # long media jobs
    client_max_body_size 4g;      # upload cap
  }
}
```

## CI

GitHub Actions workflow (`.github/workflows/ci.yml`) runs typecheck, tests
and build for the frontend and pytest for the backend on every push/PR.

## Cost

Everything in this repository is designed to run on free tiers:
static hosting (free), self-hosted backend on your own machine, open-source
models downloaded once. **No paid service or domain is required.**

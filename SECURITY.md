# Security & Privacy — Kaleido Studio

## Trust model

| Asset | Threat source | Control |
| --- | --- | --- |
| User's local files | Malicious file content | Magic-byte validation, size caps, no auto-execution, decoder isolation in browser |
| User's device | Backend compromise | Backend is optional & self-hosted; frontend runs without it |
| Downloaded media | Hostile URLs / servers | Scheme allow-list, size/time limits, safe filenames, no header injection |
| Backend host | SSRF via user URLs | DNS + private-range blocking, redirect re-validation, egress allow-list option |
| Backend host | Command injection | FFmpeg/yt-dlp invoked with argument arrays — never shell strings |
| Backend host | Resource exhaustion | Queue depth caps, per-job temp dirs, TTL cleanup, rate limiting |
| User privacy | Data exfiltration | No telemetry, no third-party scripts, no CDN fonts, local-only storage by default |
| Secrets | Repository leaks | No secrets in code; env-driven config; `.gitignore` blocks `.env` |

## Browser-side controls

1. **File validation** — declared MIME must agree with sniffed magic bytes;
   unknown content is rejected (test-covered).
2. **Filename safety** — traversal segments, control characters and unsafe
   symbols stripped;180-char cap.
3. **Size & queue limits** — configurable per-file cap (default 2 GiB) and
   queue depth (default 20); enforced before ingest.
4. **Object URL hygiene** — previews revoked on removal/cleanup.
5. **No `dangerouslySetInnerHTML`** for user-provided content anywhere.
6. **No external script/font CDNs** — the app works offline after load.
7. **CSP recommendation** for deployments: `default-src 'self'`;
   `img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'`
   (plus backend origin when configured).

## Backend controls (Phase 2+)

- **URL validation**: http/https only; resolve DNS and reject loopback,
  link-local, and private ranges unless explicitly enabled for LAN use;
  re-validate on every redirect hop.
- **Provider isolation**: extractors run with timeouts; a failing provider
  raises `ProviderUnavailable` → the UI marks the source unavailable.
- **No auth bypass**: providers must not implement cookie/credential
  reuse, CAPTCHA bypass, DRM circumvention or private-content access.
- **Subprocess safety**: `subprocess.run([ffmpeg, "-i", src, …])` — user
  input never reaches a shell; output paths generated server-side from
  sanitized stems.
- **Job IDs**: UUIDv4, non-enumerable; results only downloadable with the
  matching job token until TTL expiry.
- **Temp storage**: per-job directories, deleted on completion or after
  TTL (default 30 min), sweeper on startup.
- **Rate limiting**: per-IP request limits on resolve/download endpoints.
- **Error hygiene**: no stack traces or internal paths in responses.

## Reporting

If you discover a vulnerability, please report it privately via GitHub
Security Advisories on the project repository. Do not open public issues
for exploitable bugs.

## Compliance notes for operators

- Download features are intended for **public content you are entitled to
  access**. Operators are responsible for their local laws and the terms
  of the sources they enable.
- AI voice/face features must not be used to impersonate real people
  without consent; model cards in `docs/MODEL_CATALOG.md` list licenses
  and restrictions.

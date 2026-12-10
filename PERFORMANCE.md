# Performance

Budgets and **measured** numbers. Measurements are recorded in
`reports/performance-results.json` after each release candidate; numbers
below are the budgets the code is held to.

## Budgets

| Metric | Budget | Measured (fill per release) |
| --- | --- | --- |
| Initial JS (gzip) | < 150 KB | see report |
| Initial CSS (gzip) | < 15 KB | see report |
| First paint (mid-range mobile) | < 1.8 s | see report |
| Time to interactive (homepage) | < 2.5 s | see report |
| Homepage total weight (gzip) | < 300 KB | see report |
| Upload validation (200 MB file) | < 300 ms (sniff only) | see report |
| Job enqueue → running | < 50 ms | see report |
| Search palette response | < 16 ms per keystroke | see report |

## Design techniques in use

- **Code splitting**: react/icons in separate chunks; tool areas are
  isolated modules (route-level splitting wired progressively).
- **Explicit icon imports**: no `icons` catch-all → tree-shaken bundle.
- **No model weights at page load**: AI models download on demand via the
  backend and are cached there.
- **Local processing**: no upload round-trips for browser-side tools —
  the fastest network is the one not used.
- **Object URL hygiene**: previews revoked on removal; finished jobs
  clearable to release memory.
- **Queue caps**: file-size and queue-depth limits (Settings) bound memory.
- **Streaming downloads**: direct downloads read via `ReadableStream`
  instead of buffering when length is unknown — progress stays real.
- **Reduced motion**: honours `prefers-reduced-motion`.

## Measuring

```bash
cd frontend
npm run build            # dist/ sizes printed by rollup
npx vitest run           # functional suite
npx vite preview         # then measure with Lighthouse / DevTools
```

Backend latency for `resolve` and `health` is measured by
`backend/tests/test_providers.py` (functional) and can be load-tested with
`hey`/`ab` when deployed.

## Known performance constraints

- Real-time MediaRecorder export runs at 1× speed (browser limitation).
- Preview composites the active clip; full multi-clip GPU compositing is
  planned — do not claim realtime multi-layer effects yet.
- Frame sampling for GIF/scene detection is O(frames × pixels); large
  videos downsample to a working resolution first (documented per tool).
- Termux/Android and low-RAM devices: defaults favor smaller working sets
  (queue depth 20, 2 GiB file cap) over throughput.

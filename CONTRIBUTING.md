# Contributing

Thanks for helping build Kaleido Studio.

## Ground rules

1. **Honesty over feature count.** Never mark a tool `IMPLEMENTED` unless
   its pipeline really works. Use `IMPLEMENTED_WITH_LIMITATIONS`,
   `EXPERIMENTAL`, `REQUIRES_BACKEND`, `REQUIRES_GPU`, `BLOCKED` or
   `NOT_IMPLEMENTED` as appropriate — the statuses are a contract with
   users.
2. **No fake UI.** Every button must drive real code. If a feature can't
   ship yet, show its status instead of a dead control.
3. **Local-first.** Prefer browser-side processing; backend features must
   degrade gracefully when the backend is absent.
4. **License hygiene.** Only contribute code under MIT-compatible
   licenses (MIT, Apache-2.0, BSD, ISC, MPL-2.0 for isolated files).
   Copyleft (GPL/AGPL) components require an isolation plan documented in
   `docs/LICENSE_AUDIT.md`. Non-commercial model weights must be recorded
   in `docs/MODEL_CATALOG.md`.
5. **Security.** Treat uploads, URLs and filenames as untrusted. No shell
   interpolation, no secrets in code, no telemetry.

## Development

```bash
cd frontend
npm install
npm run dev
npm test            # must pass
npm run typecheck   # must pass
npm run build       # must pass

cd ../backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
pytest              # must pass
```

## Adding a tool

1. Add a record to `frontend/src/registry/tools.ts` (id, name, category,
   icon, route, status, runtime, statusNote).
2. Implement the workspace component inside your area directory
   (`frontend/src/tools/<area>/`) and register it in that area's
   `index.ts` record.
3. If it processes in the background, `registerRunner(toolId, runner)`
   with real `onProgress` calls and `AbortSignal` handling.
4. Add tests for all pure logic.
5. Update `FEATURES.md` and let `TOOLS_CATALOG.md` regenerate.

## Commits

- Small, reviewable commits with imperative subjects.
- Reference issue numbers when applicable.
- Run the full suite before pushing.

## Pull requests

- Describe what changed, why, and how it was tested.
- Include screenshots/GIFs for UI changes.
- List license implications for any new dependency.

## Reporting bugs / security

Use GitHub Issues for bugs (include browser, OS, steps, console output).
Report security vulnerabilities privately via GitHub Security Advisories.

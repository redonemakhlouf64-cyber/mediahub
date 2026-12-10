import { useState } from "react";
import {
  getTheme,
  setTheme,
  getQuota,
  setQuota,
  type QuotaPrefs,
  type Theme,
} from "../lib/storage";

export function SettingsPage() {
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [quota, setQuotaState] = useState<QuotaPrefs>(getQuota());
  const [backend, setBackend] = useState(
    () => localStorage.getItem("kaleido.v1.backendUrl") ?? "",
  );
  const [saved, setSaved] = useState(false);
  const [backendState, setBackendState] = useState<"unknown" | "ok" | "down">("unknown");

  const save = () => {
    setQuota(quota);
    localStorage.setItem("kaleido.v1.backendUrl", backend.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const probe = async () => {
    setBackendState("unknown");
    try {
      const base = backend.trim().replace(/\/$/, "");
      const r = await fetch(`${base}/api/health`);
      setBackendState(r.ok ? "ok" : "down");
    } catch {
      setBackendState("down");
    }
  };

  return (
    <div>
      <div className="page-head">
        <h1>Settings</h1>
        <p>Preferences are stored locally. Nothing here is sent to a third party.</p>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="tool-name">Appearance</div>
          <div className="tool-desc" style={{ marginBottom: 12 }}>
            Dark is the default; light mode is fully supported.
          </div>
          <div className="row" style={{ gap: 8 }}>
            {(["dark", "light"] as Theme[]).map((t) => (
              <button
                key={t}
                className={`btn ${theme === t ? "btn-primary" : ""}`}
                onClick={() => {
                  setTheme(t);
                  setThemeState(t);
                }}
                aria-pressed={theme === t}
              >
                {t === "dark" ? "Dark" : "Light"}
              </button>
            ))}
          </div>
        </div>

        <div className="card">
          <div className="tool-name">Processing limits</div>
          <div className="tool-desc" style={{ marginBottom: 12 }}>
            File-size cap and queue depth. Defaults protect against runaway jobs.
          </div>
          <label className="small muted" htmlFor="max-size">
            Max file size (MB)
          </label>
          <input
            id="max-size"
            type="number"
            min={1}
            max={8192}
            value={Math.round(quota.maxFileBytes / 1024 / 1024)}
            onChange={(e) =>
              setQuotaState({
                ...quota,
                maxFileBytes: Math.max(1, Number(e.target.value)) * 1024 * 1024,
              })
            }
            className="btn"
            style={{ width: "100%", marginTop: 6, marginBottom: 12 }}
          />
          <label className="small muted" htmlFor="max-queue">
            Max queue depth
          </label>
          <input
            id="max-queue"
            type="number"
            min={1}
            max={200}
            value={quota.maxQueueDepth}
            onChange={(e) =>
              setQuotaState({
                ...quota,
                maxQueueDepth: Math.max(1, Number(e.target.value)),
              })
            }
            className="btn"
            style={{ width: "100%", marginTop: 6 }}
          />
        </div>

        <div className="card">
          <div className="tool-name">Optional processing backend</div>
          <div className="tool-desc" style={{ marginBottom: 12 }}>
            Point at your self-hosted Kaleido backend to unlock extractors, FFmpeg jobs and
            AI models. Leave empty for browser-only mode.
          </div>
          <div className="row" style={{ gap: 8 }}>
            <input
              value={backend}
              onChange={(e) => setBackend(e.target.value)}
              placeholder="http://127.0.0.1:8400"
              aria-label="Backend base URL"
              className="btn"
              style={{ flex: 1 }}
            />
            <button className="btn" onClick={probe}>
              Test
            </button>
          </div>
          <div style={{ marginTop: 10 }}>
            {backendState === "ok" && (
              <span className="pill pill-ok">Backend reachable</span>
            )}
            {backendState === "down" && (
              <span className="pill pill-err">Not reachable</span>
            )}
            {backendState === "unknown" && backend === "" && (
              <span className="pill pill-muted">Browser-only mode</span>
            )}
          </div>
        </div>

        <div className="card">
          <div className="tool-name">Privacy</div>
          <div className="tool-desc">
            <ul style={{ margin: "8px 0 0", paddingLeft: 18 }}>
              <li>Files are processed locally and never uploaded without consent.</li>
              <li>No analytics, no telemetry, no third-party trackers.</li>
              <li>No API keys are embedded in this app.</li>
              <li>Clearing site data removes projects, favorites and history.</li>
            </ul>
          </div>
        </div>
      </div>

      <div className="row" style={{ marginTop: 18, gap: 10 }}>
        <button className="btn btn-primary" onClick={save}>
          Save settings
        </button>
        {saved && <span className="pill pill-ok">Saved</span>}
      </div>
    </div>
  );
}

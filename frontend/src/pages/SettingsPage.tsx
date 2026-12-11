import { useCallback, useEffect, useState } from "react";
import { useT } from "../i18n";
import {
  cancelJob,
  deleteJob,
  fetchHealth,
  fetchModels,
  listJobs,
  retryJob,
  submitJob,
  summarizeResult,
  type ApiResult,
  type BackendJob,
  type BackendModel,
} from "../lib/backend";
import {
  getTheme,
  setTheme,
  getQuota,
  setQuota,
  type QuotaPrefs,
  type Theme,
} from "../lib/storage";

function pillFor(state: BackendJob["state"]): string {
  switch (state) {
    case "succeeded":
      return "pill pill-ok";
    case "failed":
      return "pill pill-err";
    case "running":
      return "pill pill-warn";
    case "cancelled":
      return "pill pill-muted";
    default:
      return "pill pill-info";
  }
}

export function SettingsPage() {
  const t = useT();
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [quota, setQuotaState] = useState<QuotaPrefs>(getQuota());
  const [backend, setBackend] = useState(
    () => localStorage.getItem("kaleido.v1.backendUrl") ?? "",
  );
  const [saved, setSaved] = useState(false);
  const [backendState, setBackendState] = useState<"unknown" | "ok" | "down">("unknown");
  const [models, setModels] = useState<BackendModel[] | null>(null);
  const [jobs, setJobs] = useState<BackendJob[]>([]);
  const [jobError, setJobError] = useState<string | null>(null);

  const refreshJobs = useCallback(async () => {
    const r = await listJobs();
    if (r.ok) {
      setJobs(r.data.jobs);
      setJobError(null);
    } else if (!r.offline) {
      setJobError(r.error);
    }
  }, []);

  // poll while anything is queued/running so progress is live
  const anyActive = jobs.some((j) => j.state === "queued" || j.state === "running");
  useEffect(() => {
    if (!anyActive) return;
    const t = setInterval(() => {
      void refreshJobs();
    }, 600);
    return () => clearInterval(t);
  }, [anyActive, refreshJobs]);

  const act = useCallback(
    async (fn: (id: string) => Promise<ApiResult<unknown>>, id: string) => {
      const r = await fn(id);
      setJobError(r.ok ? null : r.error);
      await refreshJobs();
    },
    [refreshJobs],
  );

  const save = () => {
    setQuota(quota);
    localStorage.setItem("kaleido.v1.backendUrl", backend.trim());
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };

  const probe = async () => {
    setBackendState("unknown");
    setJobError(null);
    const r = await fetchHealth();
    setBackendState(r.ok ? "ok" : "down");
    if (r.ok) {
      const m = await fetchModels();
      setModels(m.ok ? m.data.models : null);
      await refreshJobs();
    } else {
      setModels(null);
      setJobs([]);
    }
  };

  const runSystemCheck = async () => {
    setJobError(null);
    const r = await submitJob("system-check", "Manual capability probe from Settings");
    if (!r.ok) setJobError(r.error);
    else await refreshJobs();
  };

  return (
    <div>
      <div className="page-head">
        <h1>{t("page.settings")}</h1>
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

          {backendState === "ok" && (
            <div style={{ marginTop: 12, display: "grid", gap: 10 }}>
              <div className="row wrap" style={{ gap: 8 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void runSystemCheck()}
                >
                  Run system check
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void refreshJobs()}
                >
                  Refresh jobs
                </button>
                {jobError && <span className="pill pill-err">{jobError}</span>}
              </div>

              {jobs.length > 0 && (
                <div style={{ display: "grid", gap: 6 }}>
                  <span className="small muted">Recent backend jobs</span>
                  {jobs.slice(0, 6).map((j) => (
                    <div key={j.id} className="row wrap" style={{ gap: 8 }}>
                      <span className={pillFor(j.state)}>{j.state}</span>
                      <span className="mono small">{j.id}</span>
                      <span className="small">{j.detail || j.tool}</span>
                      {j.state === "running" && (
                        <span className="small muted">
                          {j.progress}% · {j.step}
                        </span>
                      )}
                      {j.state === "succeeded" && (
                        <span className="small muted">{summarizeResult(j.result) ?? "Done"}</span>
                      )}
                      {j.state === "failed" && (
                        <span className="small" style={{ color: "var(--err, #ff6b6b)" }}>
                          {j.error}
                        </span>
                      )}
                      <span className="spacer" />
                      {(j.state === "queued" || j.state === "running") && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => void act(cancelJob, j.id)}
                        >
                          {j.cancel_requested ? "Cancelling…" : "Cancel"}
                        </button>
                      )}
                      {(j.state === "failed" || j.state === "cancelled") && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => void act(retryJob, j.id)}
                        >
                          Retry
                        </button>
                      )}
                      {(j.state === "succeeded" ||
                        j.state === "failed" ||
                        j.state === "cancelled") && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          onClick={() => void act(deleteJob, j.id)}
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {models && (
                <div style={{ display: "grid", gap: 4 }}>
                  <span className="small muted">
                    Model registry — availability detected on the backend host
                  </span>
                  {models.map((m) => (
                    <div key={m.id} className="row wrap" style={{ gap: 8 }}>
                      <span className={`pill ${m.available ? "pill-ok" : "pill-muted"}`}>
                        {m.available ? "available" : "unavailable"}
                      </span>
                      <span className="mono small">{m.id}</span>
                      <span className="small muted">{m.note}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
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

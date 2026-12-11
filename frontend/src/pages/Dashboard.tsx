import { useMemo } from "react";
import { categoryKey, statusKey, useT } from "../i18n";
import { Link } from "react-router-dom";
import { TOOLS } from "../registry/tools";
import { CATEGORY_LABEL, isUsable, CATEGORY_VAR } from "../lib/status";
import type { ImplementationStatus, ToolCategory } from "../types";
import { useJobs } from "../components/QueuePanel";
import { getHistory, getFavorites } from "../lib/storage";
import { uploads } from "../lib/upload";
import { UploadsPanel } from "../components/UploadsPanel";

const ALL_STATUSES: ImplementationStatus[] = [
  "IMPLEMENTED",
  "IMPLEMENTED_WITH_LIMITATIONS",
  "EXPERIMENTAL",
  "REQUIRES_GPU",
  "REQUIRES_BACKEND",
  "BLOCKED",
  "NOT_IMPLEMENTED",
];

export function Dashboard() {
  const t = useT();
  const jobs = useJobs();
  const history = getHistory();
  const favorites = getFavorites();
  const byStatus = useMemo(() => {
    const m = new Map<ImplementationStatus, number>();
    ALL_STATUSES.forEach((s) => m.set(s, 0));
    TOOLS.forEach((t) => m.set(t.status, (m.get(t.status) ?? 0) + 1));
    return m;
  }, []);

  const running = jobs.filter((j) => j.state === "running").length;
  const queued = jobs.filter((j) => j.state === "queued").length;

  return (
    <div>
      <div className="page-head">
        <h1>{t("page.dashboard")}</h1>
        <p>Live status of your studio: tools, jobs, files and history — all measured, not estimated.</p>
      </div>

      <div className="stat-grid">
        <div className="stat">
          <div className="s-val">{TOOLS.length}</div>
          <div className="s-key">Registered tools</div>
        </div>
        <div className="stat">
          <div className="s-val" style={{ color: "var(--ok)" }}>
            {TOOLS.filter((t) => isUsable(t.status)).length}
          </div>
          <div className="s-key">Usable today</div>
        </div>
        <div className="stat">
          <div className="s-val" style={{ color: "var(--info)" }}>
            {running + queued}
          </div>
          <div className="s-key">Active jobs</div>
        </div>
        <div className="stat">
          <div className="s-val">{uploads.list.length}</div>
          <div className="s-key">Files loaded</div>
        </div>
        <div className="stat">
          <div className="s-val">{history.length}</div>
          <div className="s-key">History entries</div>
        </div>
        <div className="stat">
          <div className="s-val" style={{ color: "var(--warn)" }}>
            {favorites.length}
          </div>
          <div className="s-key">Favorites</div>
        </div>
      </div>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t("sec.status")}</h2>
          <Link className="btn btn-sm btn-ghost" to="/tools">
            Full catalog
          </Link>
        </div>
        <div className="grid grid-3">
          {ALL_STATUSES.map((s) => (
            <div className="card" key={s}>
              <div className="row">
                <span className="pill pill-muted">{t(statusKey(s))}</span>
                <div className="spacer" />
                <strong style={{ fontSize: "1.3rem" }}>{byStatus.get(s) ?? 0}</strong>
              </div>
              <div className="tool-desc" style={{ marginTop: 8 }}>
                {s === "IMPLEMENTED" && "End-to-end pipeline works in this build."}
                {s === "IMPLEMENTED_WITH_LIMITATIONS" && "Works, with documented constraints."}
                {s === "EXPERIMENTAL" && "Real code, but may be unstable."}
                {s === "REQUIRES_GPU" && "Needs a GPU to run acceptably."}
                {s === "REQUIRES_BACKEND" && "Needs the optional processing backend."}
                {s === "BLOCKED" && "Cannot ship until an external blocker clears."}
                {s === "NOT_IMPLEMENTED" && "Planned — no code yet. Shown honestly."}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t("sec.by-category")}</h2>
        </div>
        <div className="card">
          <div className="table-wrap"><table className="table">
            <thead>
              <tr>
                <th>Category</th>
                <th>Tools</th>
                <th>Usable now</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(CATEGORY_LABEL) as ToolCategory[]).map((c) => {
                const list = TOOLS.filter((t) => t.category === c);
                return (
                  <tr key={c}>
                    <td>
                      <span
                        style={{
                          display: "inline-block",
                          width: 8,
                          height: 8,
                          borderRadius: "50%",
                          background: CATEGORY_VAR[c],
                          marginRight: 8,
                        }}
                      />
                      <strong>{t(categoryKey(c))}</strong>
                    </td>
                    <td>{list.length}</td>
                    <td>{list.filter((t) => isUsable(t.status)).length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table></div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t("sec.load-files")}</h2>
        </div>
        <UploadsPanel compact />
      </section>
    </div>
  );
}

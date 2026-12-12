import { createElement } from "react";
import { Link } from "react-router-dom";
import { useT } from "../../i18n";
import { ArrowRight, Cpu, Shield } from "lucide-react";
import { getTool, TOOLS } from "../../registry/tools";
import { icon as resolveIcon } from "../../components/iconMap";
import { StatusPill } from "../../components/Bits";
import { UploadsPanel } from "../../components/UploadsPanel";
import { QueuePanel } from "../../components/QueuePanel";
import { CATEGORY_LABEL, CATEGORY_VAR, isUsable } from "../../lib/status";

/**
 * Shared studio shell used by workspaces that are still landing.
 * It reports capability honestly — never a fake UI pretending to work.
 */
export function StudioShell({
  toolId,
  roadmap,
  children,
}: {
  toolId: string;
  roadmap: string[];
  children?: React.ReactNode;
}) {
  const t = useT();
  const tool = getTool(toolId);
  if (!tool) return null;
  const toolIcon = createElement(resolveIcon(tool.icon), { size: 26 });
  const related = TOOLS.filter((t) => t.category === tool.category && t.id !== tool.id).slice(0, 5);

  return (
    <div>
      <div className="page-head row wrap" style={{ gap: 16, alignItems: "flex-start" }}>
        <div
          className="tool-icon"
          style={{ ["--tool-accent" as string]: CATEGORY_VAR[tool.category], width: 52, height: 52 }}
        >
          {toolIcon}
        </div>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="row wrap" style={{ gap: 10 }}>
            <h1 style={{ margin: 0 }}>{tool.name}</h1>
            <StatusPill status={tool.status} />
            <span className="chip" style={{ pointerEvents: "none" }}>
              {CATEGORY_LABEL[tool.category]}
            </span>
          </div>
          <p style={{ marginTop: 8 }}>{tool.description}</p>
        </div>
        <Link className="btn btn-ghost" to="/tools">
          All tools <ArrowRight size={14} />
        </Link>
      </div>

      {tool.statusNote && (
        <div
          className={`notice ${isUsable(tool.status) ? "notice-ok" : "notice-info"}`}
          style={{ marginBottom: 18 }}
        >
          <Shield size={16} style={{ flex: "none", marginTop: 2 }} />
          <div>
            <strong>Capability report:</strong> {tool.statusNote}
          </div>
        </div>
      )}

      {children}

      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">{t("sec.next")}</h2>
            <p className="section-sub">Tracked in ROADMAP.md — not promised as done.</p>
          </div>
        </div>
        <div className="card">
          <ul style={{ margin: 0, paddingLeft: 18, color: "var(--text-secondary)" }}>
            {roadmap.map((r) => (
              <li key={r} style={{ marginBottom: 6 }}>
                {r}
              </li>
            ))}
          </ul>
          <div className="row" style={{ gap: 8, marginTop: 12 }}>
            <Cpu size={14} className="muted" />
            <span className="muted small">
              {tool.gpuUseful
                ? "GPU improves this workspace; CPU fallback exists where feasible."
                : "CPU-only workspace."}
            </span>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t("sec.files")}</h2>
        </div>
        <UploadsPanel />
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t("sec.queue")}</h2>
        </div>
        <QueuePanel limit={5} />
      </section>

      {related.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">{t("sec.related")}</h2>
          </div>
          <div className="row wrap" style={{ gap: 8 }}>
            {related.map((t) => (
              <Link key={t.id} className="chip" to={`/tools/${t.id}`}>
                {t.name} <ArrowRight size={12} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

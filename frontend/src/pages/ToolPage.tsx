import { createElement } from "react";
import { useParams, Link } from "react-router-dom";
import { Cpu, Gauge, Shield, ArrowRight } from "lucide-react";
import { getTool, TOOLS } from "../registry/tools";
import { icon as resolveIcon } from "../components/iconMap";
import { StatusPill } from "../components/Bits";
import { useT } from "../i18n";
import { UploadsPanel } from "../components/UploadsPanel";
import { QueuePanel } from "../components/QueuePanel";
import { CATEGORY_LABEL, CATEGORY_VAR, isUsable } from "../lib/status";
import { getFavorites, toggleFavorite } from "../lib/storage";
import { hasRunner } from "../lib/jobs";
import { TOOL_UI } from "../tools/uiRegistry";
import { useState } from "react";

/**
 * Generic tool workspace: honest capability report + the upload/queue
 * infrastructure shared by every pipeline-based tool. Tools with a real
 * registered runner can be driven from here.
 */
export function ToolPage({ fixedToolId }: { fixedToolId?: string }) {
  const t = useT();
  const params = useParams();
  const tool = getTool(fixedToolId ?? params.toolId);
  const [favorites, setFavorites] = useState(getFavorites());

  if (!tool) {
    return (
      <div>
        <div className="page-head">
          <h1>Tool not found</h1>
          <p>
            No tool is registered at this address.{" "}
            <Link to="/tools">Browse the catalog</Link>.
          </p>
        </div>
      </div>
    );
  }

  const toolIcon = createElement(resolveIcon(tool.icon), { size: 26 });
  const related = TOOLS.filter(
    (t) => t.category === tool.category && t.id !== tool.id,
  ).slice(0, 4);
  const runnerAvailable = hasRunner(tool.id);
  const usable = isUsable(tool.status);
  const fav = favorites.includes(tool.id);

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
        <div className="row" style={{ gap: 8 }}>
          <button
            className={`btn ${fav ? "" : "btn-ghost"}`}
            aria-pressed={fav}
            onClick={() => {
              toggleFavorite(tool.id);
              setFavorites(getFavorites());
            }}
          >
            {fav ? "★ Favorited" : "☆ Favorite"}
          </button>
          <Link className="btn btn-ghost" to="/tools">
            All tools
          </Link>
        </div>
      </div>

      {tool.statusNote && (
        <div
          className={`notice ${usable ? "notice-ok" : tool.status === "NOT_IMPLEMENTED" ? "notice-warn" : "notice-info"}`}
          style={{ marginBottom: 18 }}
        >
          <Shield size={16} style={{ flex: "none", marginTop: 2 }} />
          <div>
            <strong>Capability report:</strong> {tool.statusNote}
          </div>
        </div>
      )}

      {(() => {
        const Workspace = TOOL_UI[tool.id];
        if (!Workspace) return null;
        return (
          <div style={{ marginBottom: 20 }}>
            <Workspace />
          </div>
        );
      })()}

      <div className="grid grid-3" style={{ marginBottom: 20 }}>
        <div className="card">
          <div className="row" style={{ gap: 8 }}>
            <Gauge size={16} className="muted" />
            <strong className="small">Runtime</strong>
          </div>
          <div className="tool-desc" style={{ marginTop: 6 }}>
            {tool.runtime === "browser" && "Runs entirely in your browser — offline capable."}
            {tool.runtime === "backend" && "Runs on the optional self-hosted backend."}
            {tool.runtime === "hybrid" && "Core runs in-browser; advanced modes use the backend."}
            {tool.runtime === "none" && "Not wired yet."}
          </div>
        </div>
        <div className="card">
          <div className="row" style={{ gap: 8 }}>
            <Cpu size={16} className="muted" />
            <strong className="small">Hardware</strong>
          </div>
          <div className="tool-desc" style={{ marginTop: 6 }}>
            {tool.gpuUseful
              ? "GPU acceleration improves speed/quality. CPU fallback exists where possible."
              : "CPU-only — no GPU required."}
          </div>
        </div>
        <div className="card">
          <div className="row" style={{ gap: 8 }}>
            <Shield size={16} className="muted" />
            <strong className="small">This session</strong>
          </div>
          <div className="tool-desc" style={{ marginTop: 6 }}>
            {runnerAvailable
              ? "A processing runner is registered — jobs can execute now."
              : usable
                ? "Interactive workspace available; no background runner needed."
                : tool.status === "REQUIRES_BACKEND"
                  ? "Backend not connected — see Settings to point at your instance."
                  : tool.status === "REQUIRES_GPU"
                    ? "No compatible GPU detected on this device."
                    : "Not available in this build."}
          </div>
        </div>
      </div>

      <section className="section" style={{ marginTop: 8 }}>
        <div className="section-head">
          <h2 className="section-title">{t("sec.files")}</h2>
        </div>
        <UploadsPanel />
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t("sec.tool-jobs")}</h2>
        </div>
        <QueuePanel limit={6} />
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

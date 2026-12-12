import { createElement } from "react";
import { Star } from "lucide-react";
import { icon } from "./iconMap";
import type { Tool } from "../types";
import { CATEGORY_VAR, STATUS_CLASS } from "../lib/status";
import { statusKey, useT } from "../i18n";

/** Original Kaleido mark: a prismatic aperture splitting light into a spectrum. */
export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="Kaleido Studio"
      style={{ flex: "none" }}
    >
      <defs>
        <linearGradient id="kl-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#7c5cff" />
          <stop offset="55%" stopColor="#21d0b2" />
          <stop offset="100%" stopColor="#ff7a59" />
        </linearGradient>
      </defs>
      <path
        d="M24 3.5 42.5 14v20L24 44.5 5.5 34V14z"
        fill="none"
        stroke="url(#kl-g)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M24 12.5 35 19v12.5L24 38 13 31.5V19z"
        fill="url(#kl-g)"
        opacity="0.9"
      />
      <circle cx="24" cy="25" r="3.4" fill="#0c0d10" />
    </svg>
  );
}

export function StatusPill({ status }: { status: Tool["status"] }) {
  const t = useT();
  return <span className={`pill ${STATUS_CLASS[status]}`}>{t(statusKey(status))}</span>;
}

export function ToolCard({
  tool,
  favorite,
  onToggleFavorite,
}: {
  tool: Tool;
  favorite: boolean;
  onToggleFavorite: (id: string) => void;
}) {
  const t = useT();
  const toolIcon = createElement(icon(tool.icon), { size: 20, "aria-hidden": true });
  return (
    <a
      className="card hoverable tool-card"
      href={`#${tool.route}`}
      style={{ ["--tool-accent" as string]: CATEGORY_VAR[tool.category] }}
      data-testid={`tool-${tool.id}`}
    >
      <div className="tool-card-top">
        <div className="tool-icon">
          {toolIcon}
        </div>
        <button
          className={`fav-btn ${favorite ? "on" : ""}`}
          aria-label={
            favorite ? t("card.remove-fav", { name: tool.name }) : t("card.add-fav", { name: tool.name })
          }
          aria-pressed={favorite}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleFavorite(tool.id);
          }}
        >
          <Star size={16} />
        </button>
      </div>
      <div>
        <div className="tool-name">{tool.name}</div>
        <div className="tool-desc">{tool.description}</div>
      </div>
      <div className="tool-card-foot">
        <StatusPill status={tool.status} />
        {tool.gpuUseful && (
          <span className="pill pill-ai" title="GPU acceleration is useful for this tool">
            GPU
          </span>
        )}
      </div>
    </a>
  );
}

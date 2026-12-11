import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Search, CornerDownLeft } from "lucide-react";
import { TOOLS } from "../registry/tools";
import { icon } from "./iconMap";
import { statusKey, useT } from "../i18n";

interface Entry {
  id: string;
  label: string;
  hint: string;
  route: string;
  group: string;
  iconName: string;
}

const STATIC: Entry[] = [
  { id: "nav-home", label: "Go to Home", hint: "Page", route: "/", group: "Navigation", iconName: "Home" },
  { id: "nav-queue", label: "Open Processing Queue", hint: "Page", route: "/queue", group: "Navigation", iconName: "ListTodo" },
  { id: "nav-settings", label: "Open Settings", hint: "Page", route: "/settings", group: "Navigation", iconName: "Settings" },
  { id: "nav-history", label: "Open History", hint: "Page", route: "/history", group: "Navigation", iconName: "History" },
  { id: "nav-fav", label: "Open Favorites", hint: "Page", route: "/favorites", group: "Navigation", iconName: "Star" },
  { id: "nav-help", label: "Open Help & About", hint: "Page", route: "/help", group: "Navigation", iconName: "HelpCircle" },
];

export function SearchPalette({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);

  const entries = useMemo<Entry[]>(() => {
    const tools: Entry[] = TOOLS.map((tool) => ({
      id: tool.id,
      label: tool.name,
      hint: t(statusKey(tool.status)),
      route: tool.route,
      group: "Tools",
      iconName: tool.icon,
    }));
    const pool = [...tools, ...STATIC];
    const needle = q.trim().toLowerCase();
    if (!needle) return pool.slice(0, 12);
    return pool
      .map((e) => {
        const tool = TOOLS.find((t) => t.id === e.id);
        const hay = [
          e.label,
          e.group,
          ...(tool?.keywords ?? []),
          tool?.description ?? "",
        ]
          .join(" ")
          .toLowerCase();
        const score = hay.includes(needle)
          ? e.label.toLowerCase().startsWith(needle)
            ? 2
            : 1
          : 0;
        return { e, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.e)
      .slice(0, 14);
  }, [q, t]);

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setSel(0), [q]);

  const go = (route: string) => {
    navigate(route);
    onClose();
  };

  return (
    <div className="palette-backdrop" onClick={onClose} role="dialog" aria-modal aria-label="Global search">
      <div className="palette" onClick={(e) => e.stopPropagation()}>
        <div className="palette-input">
          <Search size={17} className="muted" />
          <input
            ref={inputRef}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tools, pages and actions…"
            aria-label="Search query"
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setSel((s) => Math.min(s + 1, entries.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setSel((s) => Math.max(s - 1, 0));
              } else if (e.key === "Enter" && entries[sel]) {
                go(entries[sel].route);
              }
            }}
          />
          <span className="kbd">Esc</span>
        </div>
        <div className="palette-list">
          {entries.length === 0 && (
            <div className="palette-empty">
              No matches for “{q}”. Try “convert”, “subtitle”, “upscale”…
            </div>
          )}
          {entries.map((e, i) => {
            const Icon = icon(e.iconName);
            return (
              <button
                key={e.id}
                className={`palette-item ${i === sel ? "sel" : ""}`}
                onMouseEnter={() => setSel(i)}
                onClick={() => go(e.route)}
              >
                <Icon size={16} className="muted" aria-hidden />
                <span>{e.label}</span>
                <span className="pi-meta">
                  {e.group} · {e.hint} {i === sel && <CornerDownLeft size={11} style={{ verticalAlign: -1 }} />}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

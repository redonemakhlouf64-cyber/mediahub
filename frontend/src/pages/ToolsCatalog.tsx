import { useMemo, useState } from "react";
import { categoryKey, statusKey, useT } from "../i18n";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { TOOLS } from "../registry/tools";
import { ToolCard } from "../components/Bits";
import {
  CATEGORY_LABEL,
  isUsable,
} from "../lib/status";
import { getFavorites, toggleFavorite } from "../lib/storage";
import type { ImplementationStatus, ToolCategory } from "../types";

const STATUSES: ImplementationStatus[] = [
  "IMPLEMENTED",
  "IMPLEMENTED_WITH_LIMITATIONS",
  "EXPERIMENTAL",
  "REQUIRES_GPU",
  "REQUIRES_BACKEND",
  "NOT_IMPLEMENTED",
];

export function ToolsCatalog() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState("");
  const [favorites, setFavorites] = useState(getFavorites());
  const cat = params.get("cat") as ToolCategory | null;
  const status = params.get("status") as ImplementationStatus | null;

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return TOOLS.filter((t) => {
      if (cat && t.category !== cat) return false;
      if (status && t.status !== status) return false;
      if (!needle) return true;
      return [t.name, t.description, ...(t.keywords ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [q, cat, status]);

  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  return (
    <div>
      <div className="page-head">
        <h1>{t("page.tools")}</h1>
        <p>
          Every tool in Kaleido Studio with its real implementation status. Filter by
          category or status to see exactly what works today.
        </p>
      </div>

      <div className="row wrap" style={{ gap: 10, marginBottom: 18 }}>
        <label
          className="row"
          style={{
            gap: 8,
            background: "var(--bg-raised)",
            border: "1px solid var(--glass-border)",
            borderRadius: "var(--r-sm)",
            padding: "8px 12px",
            flex: "1 1 260px",
            maxWidth: 420,
          }}
        >
          <Search size={15} className="muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search tools…"
            aria-label="Search tools"
            style={{ border: "none", background: "transparent", outline: "none", flex: 1 }}
          />
        </label>
        <select
          className="btn"
          value={cat ?? ""}
          onChange={(e) => setParam("cat", e.target.value || null)}
          aria-label="Filter by category"
        >
          <option value="">{t("tools.all-categories")}</option>
          {(Object.keys(CATEGORY_LABEL) as ToolCategory[]).map((c) => (
            <option key={c} value={c}>
              {t(categoryKey(c))}
            </option>
          ))}
        </select>
        <select
          className="btn"
          value={status ?? ""}
          onChange={(e) => setParam("status", e.target.value || null)}
          aria-label="Filter by status"
        >
          <option value="">{t("tools.all-statuses")}</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {t(statusKey(s))}
            </option>
          ))}
        </select>
        <button
          className="btn btn-ghost"
          onClick={() => {
            setQ("");
            setParams(new URLSearchParams(), { replace: true });
          }}
        >
          Reset
        </button>
        <span className="muted small">
          {list.length} / {TOOLS.length} tools · {TOOLS.filter((t) => isUsable(t.status)).length} usable now
        </span>
      </div>

      <div className="grid grid-4">
        {list.map((t) => (
          <ToolCard
            key={t.id}
            tool={t}
            favorite={favorites.includes(t.id)}
            onToggleFavorite={(id) => {
              toggleFavorite(id);
              setFavorites(getFavorites());
            }}
          />
        ))}
      </div>
      {list.length === 0 && (
        <div className="empty">
          No tools match those filters.{" "}
          <button
            className="btn btn-sm"
            onClick={() => {
              setQ("");
              setParams(new URLSearchParams(), { replace: true });
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

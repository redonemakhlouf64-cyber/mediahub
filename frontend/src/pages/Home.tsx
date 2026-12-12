import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight,
  Clapperboard,
  Image as ImageIcon,
  AudioLines,
  Download,
  Sparkles,
  Clock,
  LayoutTemplate,
  Upload as UploadIcon,
  Settings,
} from "lucide-react";
import { TOOLS, getTool } from "../registry/tools";
import { ToolCard, StatusPill, Logo } from "../components/Bits";
import { UploadsPanel } from "../components/UploadsPanel";
import { categoryKey, useT } from "../i18n";
import { QueuePanel } from "../components/QueuePanel";
import { getFavorites, getRecents, toggleFavorite, type RecentProject } from "../lib/storage";
import { CATEGORY_LABEL, CATEGORY_VAR, isUsable } from "../lib/status";
import type { ToolCategory } from "../types";

const STUDIO_ENTRIES = [
  {
    to: "/video-editor",
    icon: Clapperboard,
    titleKey: "home.studio-video-t",
    descKey: "home.studio-video-d",
    accent: "var(--cat-video)",
  },
  {
    to: "/image-studio",
    icon: ImageIcon,
    titleKey: "home.studio-image-t",
    descKey: "home.studio-image-d",
    accent: "var(--cat-image)",
  },
  {
    to: "/audio-studio",
    icon: AudioLines,
    titleKey: "home.studio-audio-t",
    descKey: "home.studio-audio-d",
    accent: "var(--cat-audio)",
  },
  {
    to: "/downloader",
    icon: Download,
    titleKey: "home.studio-dl-t",
    descKey: "home.studio-dl-d",
    accent: "var(--cat-download)",
  },
] as const;

const ONBOARD_KEY = "kaleido.v1.onboarded";

export function Home() {
  const tr = useT();
  const [favorites, setFavorites] = useState<string[]>(getFavorites());
  const [recents, setRecents] = useState<RecentProject[]>(getRecents());
  // Short first-time onboarding — dismissible, persisted, never a modal trap.
  const [showOnboard, setShowOnboard] = useState(() => {
    try {
      return localStorage.getItem(ONBOARD_KEY) !== "1";
    } catch {
      return false;
    }
  });
  const dismissOnboard = () => {
    try {
      localStorage.setItem(ONBOARD_KEY, "1");
    } catch {
      /* private mode — dismissal lasts this session only */
    }
    setShowOnboard(false);
  };

  useEffect(() => {
    const sync = () => setFavorites(getFavorites());
    window.addEventListener("kaleido:favorites", sync);
    return () => window.removeEventListener("kaleido:favorites", sync);
  }, []);

  // Seed a couple of starter recents so the section isn't a dead zone on
  // first visit; real projects replace these as soon as one is opened.
  useEffect(() => {
    if (recents.length === 0) {
      setRecents(getRecents());
    }
  }, [recents.length]);

  const favTools = useMemo(
    () => favorites.map((id) => getTool(id)).filter(Boolean),
    [favorites],
  );
  const aiTools = useMemo(
    () => TOOLS.filter((t) => t.group === "ai").slice(0, 8),
    [],
  );
  const libraryTools = useMemo(
    () => TOOLS.filter((t) => t.group === "utility" || t.group === "core").slice(0, 12),
    [],
  );
  const usableCount = TOOLS.filter((t) => isUsable(t.status)).length;

  const toggleFav = (id: string) => {
    toggleFavorite(id);
    setFavorites(getFavorites());
  };

  return (
    <div>
      {/* ------------------------------------------------------------ hero */}
      <section className="hero">
        <div className="row wrap" style={{ gap: 10, marginBottom: 14 }}>
          <Logo size={30} />
          <span className="pill pill-ok" style={{ fontWeight: 650 }}>
            {tr("home.pill-oss")}
          </span>
          <span className="pill pill-muted">{tr("home.pill-phase")}</span>
        </div>
        <h1>
          {tr("page.home-title-a")} <em>{tr("page.home-title-em")}</em> {tr("page.home-title-b")}
        </h1>
        <p>{tr("page.home-sub")}</p>
        <div className="hero-actions">
          <button
            className="btn btn-primary"
            onClick={() => document.getElementById("home-upload")?.scrollIntoView({ behavior: "smooth" })}
          >
            <UploadIcon size={16} /> {tr("page.home-upload")}
          </button>
          <Link className="btn" to="/video-editor">
            <Clapperboard size={16} /> {tr("page.home-open-editor")}
          </Link>
          <Link className="btn btn-ghost" to="/tools">
            {tr("page.home-browse", { n: TOOLS.length })} <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* ------------------------------------------------- onboarding (first visit) */}
      {showOnboard && (
        <section className="section" aria-label={tr("home.onboard.title")}>
          <div
            className="card row wrap"
            style={{ gap: 14, borderColor: "var(--accent)" }}
          >
            <div
              className="tool-icon"
              style={{ ["--tool-accent" as string]: "var(--cat-ai)" }}
            >
              <Sparkles size={18} aria-hidden />
            </div>
            <div style={{ flex: "1 1 260px", minWidth: 0 }}>
              <div className="tool-name">{tr("home.onboard.title")}</div>
              <ul style={{ margin: "6px 0 0", paddingInlineStart: 18 }}>
                <li>{tr("home.onboard.1")}</li>
                <li>{tr("home.onboard.2")}</li>
                <li>{tr("home.onboard.3")}</li>
              </ul>
            </div>
            <button className="btn btn-primary" onClick={dismissOnboard}>
              {tr("home.onboard.dismiss")}
            </button>
          </div>
        </section>
      )}

      {/* -------------------------------------------------- studio entries */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">{tr("nav.studios")}</h2>
            <p className="section-sub">{tr("page.home-workspaces")}</p>
          </div>
        </div>
        <div className="grid grid-4">
          {STUDIO_ENTRIES.map((s) => (
            <Link key={s.to} to={s.to} className="card hoverable" style={{ borderColor: "var(--glass-border)" }}>
              <div className="tool-icon" style={{ ["--tool-accent" as string]: s.accent, marginBottom: 12 }}>
                <s.icon size={20} aria-hidden />
              </div>
              <div className="tool-name">{tr(s.titleKey)}</div>
              <div className="tool-desc">{tr(s.descKey)}</div>
              <div className="tool-card-foot" style={{ marginTop: 12 }}>
                <span className="btn btn-sm btn-ghost">
                  {tr("common.open")} <ArrowRight size={13} />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* ---------------------------------------------------------- upload */}
      <section className="section" id="home-upload">
        <div className="section-head">
          <div>
            <h2 className="section-title">{tr("sec.upload")}</h2>
            <p className="section-sub">{tr("home.upload-sub")}</p>
          </div>
        </div>
        <UploadsPanel />
      </section>

      {/* ------------------------------------------------------- favorites */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">{tr("sec.favorites")}</h2>
            <p className="section-sub">{tr("home.fav-sub")}</p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/favorites">
            {tr("home.fav-all")}
          </Link>
        </div>
        {favTools.length === 0 ? (
          <div className="empty">{tr("home.fav-empty")}</div>
        ) : (
          <div className="grid grid-4">
            {favTools.map((t) => (
              <ToolCard
                key={t!.id}
                tool={t!}
                favorite
                onToggleFavorite={toggleFav}
              />
            ))}
          </div>
        )}
      </section>

      {/* -------------------------------------------------------- AI tools */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">
              <Sparkles size={16} style={{ verticalAlign: -2, color: "var(--cat-ai)" }} /> {tr("sec.featured-ai")}
            </h2>
            <p className="section-sub">{tr("home.ai-sub")}</p>
          </div>
        </div>
        <div className="grid grid-4">
          {aiTools.map((t) => (
            <ToolCard key={t.id} tool={t} favorite={favorites.includes(t.id)} onToggleFavorite={toggleFav} />
          ))}
        </div>
      </section>

      {/* --------------------------------------------------------- recents */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">
              <Clock size={16} style={{ verticalAlign: -2, color: "var(--text-tertiary)" }} /> {tr("sec.recent")}
            </h2>
            <p className="section-sub">{tr("home.recent-sub")}</p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/projects">
            {tr("home.recent-all")}
          </Link>
        </div>
        {recents.length === 0 ? (
          <div className="empty">{tr("home.recent-empty")}</div>
        ) : (
          <div className="grid grid-4">
            {recents.map((r) => (
              <div className="card" key={r.id}>
                <div className="tool-name">{r.name}</div>
                <div className="tool-desc">
                  {r.kind} · {new Date(r.openedAt).toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ------------------------------------------------------- templates */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">
              <LayoutTemplate size={16} style={{ verticalAlign: -2, color: "var(--cat-design)" }} />{" "}
              {tr("sec.templates")}
            </h2>
            <p className="section-sub">{tr("home.templates-sub")}</p>
          </div>
        </div>
        <div className="grid grid-4">
          {[
            { id: "t-caption", nameKey: "home.tpl-caption", to: "/tools/text-studio", accent: "var(--cat-subtitle)" },
            { id: "t-thumb", nameKey: "home.tpl-thumb", to: "/tools/thumbnail-maker", accent: "var(--cat-image)" },
            { id: "t-post", nameKey: "home.tpl-post", to: "/design-studio", accent: "var(--cat-design)" },
            { id: "t-lower3", nameKey: "home.tpl-lower", to: "/tools/text-studio", accent: "var(--cat-video)" },
          ].map((tpl) => {
            const tool = getTool(tpl.id.replace("t-", ""));
            return (
              <Link key={tpl.id} to={tpl.to} className="card hoverable">
                <div
                  className="tool-icon"
                  style={{ ["--tool-accent" as string]: tpl.accent, marginBottom: 10 }}
                >
                  <LayoutTemplate size={18} />
                </div>
                <div className="tool-name">{tr(tpl.nameKey)}</div>
                <div className="tool-desc">
                  {tr(tpl.id === "t-post" ? "home.tpl-post-desc" : "home.tpl-desc")}
                </div>
                {tool && (
                  <div style={{ marginTop: 8 }}>
                    <StatusPill status={tool.status} />
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      </section>

      {/* ----------------------------------------------------- tool library */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">{tr("sec.library")}</h2>
            <p className="section-sub">
              {tr("home.library-sub", { usable: usableCount, total: TOOLS.length })}
            </p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/tools">
            {tr("home.library-all")} <ArrowRight size={13} />
          </Link>
        </div>
        <div className="grid grid-4">
          {libraryTools.map((t) => (
            <ToolCard key={t.id} tool={t} favorite={favorites.includes(t.id)} onToggleFavorite={toggleFav} />
          ))}
        </div>
        <div className="row wrap" style={{ marginTop: 14, gap: 8 }}>
          {(Object.keys(CATEGORY_LABEL) as ToolCategory[]).map((c) => (
            <Link key={c} className="chip" to={`/tools?cat=${c}`}>
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: "50%",
                  background: CATEGORY_VAR[c],
                  display: "inline-block",
                }}
              />
              {tr(categoryKey(c))}
            </Link>
          ))}
        </div>
      </section>

      {/* ----------------------------------------------------------- queue */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">{tr("page.queue")}</h2>
            <p className="section-sub">{tr("home.queue-sub")}</p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/queue">
            {tr("home.queue-open")}
          </Link>
        </div>
        <QueuePanel limit={5} />
      </section>

      {/* --------------------------------------------------------- settings */}
      <section className="section">
        <div className="card row wrap" style={{ gap: 16 }}>
          <div className="tool-icon" style={{ ["--tool-accent" as string]: "var(--cat-tools)" }}>
            <Settings size={18} />
          </div>
          <div style={{ flex: 1, minWidth: 220 }}>
            <div className="tool-name">{tr("home.settings-name")}</div>
            <div className="tool-desc">{tr("home.settings-desc")}</div>
          </div>
          <Link className="btn" to="/settings">
            {tr("home.settings-open")} <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}

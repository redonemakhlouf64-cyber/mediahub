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
import { QueuePanel } from "../components/QueuePanel";
import { getFavorites, getRecents, toggleFavorite, type RecentProject } from "../lib/storage";
import { CATEGORY_LABEL, CATEGORY_VAR, isUsable } from "../lib/status";
import type { ToolCategory } from "../types";

const STUDIO_ENTRIES = [
  {
    to: "/video-editor",
    icon: Clapperboard,
    title: "Video Editor",
    desc: "Multi-track timeline: trim, split, merge, text, transitions, export.",
    accent: "var(--cat-video)",
  },
  {
    to: "/image-studio",
    icon: ImageIcon,
    title: "Image Studio",
    desc: "Convert, resize, compress, filter and annotate — fully local.",
    accent: "var(--cat-image)",
  },
  {
    to: "/audio-studio",
    icon: AudioLines,
    title: "Audio Studio",
    desc: "Waveform editing, fades, normalization and export.",
    accent: "var(--cat-audio)",
  },
  {
    to: "/downloader",
    icon: Download,
    title: "Downloader Center",
    desc: "Detect sources, inspect formats, download what you're entitled to.",
    accent: "var(--cat-download)",
  },
] as const;

export function Home() {
  const [favorites, setFavorites] = useState<string[]>(getFavorites());
  const [recents, setRecents] = useState<RecentProject[]>(getRecents());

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
            Open source · MIT
          </span>
          <span className="pill pill-muted">Phase 1 foundation</span>
        </div>
        <h1>
          One studio for <em>video, image, audio</em> and the AI tools between them.
        </h1>
        <p>
          Kaleido Studio is an all-in-one creative media platform: a real multi-track
          editor, local-first media processing, a downloader center, subtitle and design
          workspaces — with honest status on every tool and no fake buttons.
        </p>
        <div className="hero-actions">
          <button
            className="btn btn-primary"
            onClick={() => document.getElementById("home-upload")?.scrollIntoView({ behavior: "smooth" })}
          >
            <UploadIcon size={16} /> Upload media
          </button>
          <Link className="btn" to="/video-editor">
            <Clapperboard size={16} /> Open Video Editor
          </Link>
          <Link className="btn btn-ghost" to="/tools">
            Browse all {TOOLS.length} tools <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      {/* -------------------------------------------------- studio entries */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">Studios</h2>
            <p className="section-sub">Four workspaces, one consistent design language.</p>
          </div>
        </div>
        <div className="grid grid-4">
          {STUDIO_ENTRIES.map((s) => (
            <Link key={s.to} to={s.to} className="card hoverable" style={{ borderColor: "var(--glass-border)" }}>
              <div className="tool-icon" style={{ ["--tool-accent" as string]: s.accent, marginBottom: 12 }}>
                <s.icon size={20} aria-hidden />
              </div>
              <div className="tool-name">{s.title}</div>
              <div className="tool-desc">{s.desc}</div>
              <div className="tool-card-foot" style={{ marginTop: 12 }}>
                <span className="btn btn-sm btn-ghost">
                  Open <ArrowRight size={13} />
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
            <h2 className="section-title">Upload</h2>
            <p className="section-sub">
              Drag-and-drop, multi-file, validated by magic bytes. Files stay on your
              device.
            </p>
          </div>
        </div>
        <UploadsPanel />
      </section>

      {/* ------------------------------------------------------- favorites */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">Favorite tools</h2>
            <p className="section-sub">Star any tool to pin it here.</p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/favorites">
            All favorites
          </Link>
        </div>
        {favTools.length === 0 ? (
          <div className="empty">
            No favorites yet — tap the ★ on a tool card to pin it here.
          </div>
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
              <Sparkles size={16} style={{ verticalAlign: -2, color: "var(--cat-ai)" }} /> Featured
              AI tools
            </h2>
            <p className="section-sub">
              Model registry included. GPU tools state their requirements before running.
            </p>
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
              <Clock size={16} style={{ verticalAlign: -2, color: "var(--text-tertiary)" }} /> Recent
              projects
            </h2>
            <p className="section-sub">Stored locally in your browser.</p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/projects">
            My Projects
          </Link>
        </div>
        {recents.length === 0 ? (
          <div className="empty">
            No projects yet. Open a studio and start editing — sessions appear here
            automatically.
          </div>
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
              Templates
            </h2>
            <p className="section-sub">
              Open-license presets — typography, thumbnails and social layouts.
            </p>
          </div>
        </div>
        <div className="grid grid-4">
          {[
            { id: "t-caption", name: "Caption preset pack", to: "/tools/text-studio", accent: "var(--cat-subtitle)" },
            { id: "t-thumb", name: "Thumbnail layouts", to: "/tools/thumbnail-maker", accent: "var(--cat-image)" },
            { id: "t-post", name: "Social post grids", to: "/design-studio", accent: "var(--cat-design)" },
            { id: "t-lower3", name: "Lower thirds", to: "/tools/text-studio", accent: "var(--cat-video)" },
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
                <div className="tool-name">{tpl.name}</div>
                <div className="tool-desc">
                  {tpl.id === "t-post"
                    ? "Grid-based post layouts with snap guides."
                    : "Original presets with open-license fonts."}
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
            <h2 className="section-title">Creative tools library</h2>
            <p className="section-sub">
              {usableCount} of {TOOLS.length} tools are usable today — every card shows its
              real implementation status.
            </p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/tools">
            Full catalog <ArrowRight size={13} />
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
              {CATEGORY_LABEL[c]}
            </Link>
          ))}
        </div>
      </section>

      {/* ----------------------------------------------------------- queue */}
      <section className="section">
        <div className="section-head">
          <div>
            <h2 className="section-title">Processing queue</h2>
            <p className="section-sub">Live progress, cancellation and retry.</p>
          </div>
          <Link className="btn btn-sm btn-ghost" to="/queue">
            Open queue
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
            <div className="tool-name">User settings</div>
            <div className="tool-desc">
              Theme, file-size limits, queue depth, backend endpoint and privacy controls.
            </div>
          </div>
          <Link className="btn" to="/settings">
            Open Settings <ArrowRight size={14} />
          </Link>
        </div>
      </section>
    </div>
  );
}

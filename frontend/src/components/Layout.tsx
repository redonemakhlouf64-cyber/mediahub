import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Home,
  LayoutDashboard,
  Clapperboard,
  Image as ImageIcon,
  AudioLines,
  Download,
  Captions,
  Palette,
  Sparkles,
  FolderOpen,
  ListTodo,
  History,
  Settings,
  HelpCircle,
  Search,
  Upload,
  Sun,
  Moon,
  Menu,
  X,
  Star,
} from "lucide-react";
import { Logo } from "./Bits";
import { getTheme, setTheme, type Theme, getFavorites } from "../lib/storage";
import { subscribeJobs } from "../lib/jobs";
import { SearchPalette } from "./SearchPalette";

const NAV = [
  {
    label: "Studios",
    items: [
      { to: "/", label: "Home", icon: Home, end: true },
      { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { to: "/video-editor", label: "Video Editor", icon: Clapperboard },
      { to: "/image-studio", label: "Image Studio", icon: ImageIcon },
      { to: "/audio-studio", label: "Audio Studio", icon: AudioLines },
      { to: "/design-studio", label: "Design Studio", icon: Palette },
      { to: "/subtitle-studio", label: "Subtitle Studio", icon: Captions },
      { to: "/downloader", label: "Downloader", icon: Download },
    ],
  },
  {
    label: "AI",
    items: [
      { to: "/ai/image", label: "AI Image", icon: Sparkles },
      { to: "/ai/video", label: "AI Video", icon: Clapperboard },
      { to: "/ai/video-gen", label: "AI Video Gen", icon: Sparkles },
      { to: "/ai/tts", label: "Speech", icon: AudioLines },
      { to: "/ai/music", label: "Music & SFX", icon: AudioLines },
      { to: "/background-studio", label: "Backgrounds", icon: Palette },
    ],
  },
  {
    label: "Library",
    items: [
      { to: "/tools", label: "All Tools", icon: Palette },
      { to: "/favorites", label: "Favorites", icon: Star },
      { to: "/queue", label: "Processing Queue", icon: ListTodo },
      { to: "/history", label: "History", icon: History },
      { to: "/projects", label: "My Projects", icon: FolderOpen },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/settings", label: "Settings", icon: Settings },
      { to: "/help", label: "Help & About", icon: HelpCircle },
    ],
  },
] as const;

export function Layout() {
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [mobileNav, setMobileNav] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [queueCount, setQueueCount] = useState(0);
  const [favCount, setFavCount] = useState(getFavorites().length);
  const loc = useLocation();

  useEffect(() => setTheme(theme), [theme]);
  useEffect(() => setMobileNav(false), [loc.pathname]);
  useEffect(() => subscribeJobs((jobs) => setQueueCount(jobs.length)), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
      if (e.key === "Escape") setPaletteOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  useEffect(() => {
    const onFav = () => setFavCount(getFavorites().length);
    window.addEventListener("kaleido:favorites", onFav);
    return () => window.removeEventListener("kaleido:favorites", onFav);
  }, []);

  return (
    <div className="app">
      {mobileNav && (
        <div className="sidebar-scrim" onClick={() => setMobileNav(false)} aria-hidden />
      )}
      <aside className={`sidebar ${mobileNav ? "open" : ""}`} aria-label="Main navigation">
        <div className="sidebar-brand">
          <Logo />
          <div className="brand-name">
            Kaleido <span>Studio</span>
          </div>
          <button
            className="btn btn-icon btn-ghost mobile-only"
            style={{ marginLeft: "auto" }}
            onClick={() => setMobileNav(false)}
            aria-label="Close navigation"
          >
            <X size={16} />
          </button>
        </div>
        {NAV.map((section) => (
          <nav className="nav-section" key={section.label}>
            <div className="nav-label">{section.label}</div>
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={"end" in item ? item.end : false}
                className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              >
                <item.icon size={16} aria-hidden />
                {item.label}
                {item.to === "/queue" && queueCount > 0 && (
                  <span className="nav-count">{queueCount}</span>
                )}
                {item.to === "/favorites" && favCount > 0 && (
                  <span className="nav-count">{favCount}</span>
                )}
              </NavLink>
            ))}
          </nav>
        ))}
        <div style={{ flex: 1 }} />
        <div className="muted small" style={{ padding: "8px 10px", fontSize: 11 }}>
          v0.1.0 · MIT licensed · processing stays on your device
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn btn-icon btn-ghost mobile-only"
            onClick={() => setMobileNav(true)}
            aria-label="Open navigation"
          >
            <Menu size={18} />
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => setPaletteOpen(true)}
            aria-label="Open global search"
            style={{ flex: 1, maxWidth: 460, justifyContent: "flex-start", color: "var(--text-tertiary)" }}
          >
            <Search size={15} />
            <span className="hide-mobile">Search tools, actions, presets…</span>
            <span className="spacer" />
            <span className="kbd hide-mobile">Ctrl K</span>
          </button>
          <div className="spacer" />
          <label className="btn btn-ghost" style={{ cursor: "pointer" }} title="Upload files">
            <Upload size={15} />
            <span className="hide-mobile">Upload</span>
            <input
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files?.length) {
                  window.dispatchEvent(
                    new CustomEvent("kaleido:upload", { detail: e.target.files }),
                  );
                  if (location.hash === "" || location.hash === "#/") {
                    /* handled by home panel */
                  }
                }
                e.target.value = "";
              }}
            />
          </label>
          <button
            className="btn btn-icon btn-ghost"
            onClick={() => {
              const next: Theme = theme === "dark" ? "light" : "dark";
              setTheme(next);
              setThemeState(next);
            }}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </button>
        </header>

        <main className="content" id="main">
          <Outlet />
        </main>
      </div>

      {paletteOpen && <SearchPalette onClose={() => setPaletteOpen(false)} />}
    </div>
  );
}

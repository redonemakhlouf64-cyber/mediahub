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
  Globe,
} from "lucide-react";
import { Logo } from "./Bits";
import { getTheme, setTheme, type Theme, getFavorites } from "../lib/storage";
import { subscribeJobs } from "../lib/jobs";
import { SearchPalette } from "./SearchPalette";
import { getLang, setLang, useT, type Lang } from "../i18n";

const NAV = [
  {
    label: "nav.studios",
    items: [
      { to: "/", label: "nav.home", icon: Home, end: true },
      { to: "/dashboard", label: "nav.dashboard", icon: LayoutDashboard },
      { to: "/video-editor", label: "nav.video-editor", icon: Clapperboard },
      { to: "/image-studio", label: "nav.image-studio", icon: ImageIcon },
      { to: "/audio-studio", label: "nav.audio-studio", icon: AudioLines },
      { to: "/design-studio", label: "nav.design-studio", icon: Palette },
      { to: "/subtitle-studio", label: "nav.subtitle-studio", icon: Captions },
      { to: "/downloader", label: "nav.downloader", icon: Download },
    ],
  },
  {
    label: "nav.ai",
    items: [
      { to: "/ai/image", label: "nav.ai-image", icon: Sparkles },
      { to: "/ai/video", label: "nav.ai-video", icon: Clapperboard },
      { to: "/ai/video-gen", label: "nav.ai-video-gen", icon: Sparkles },
      { to: "/ai/tts", label: "nav.speech", icon: AudioLines },
      { to: "/ai/music", label: "nav.music", icon: AudioLines },
      { to: "/background-studio", label: "nav.backgrounds", icon: Palette },
    ],
  },
  {
    label: "nav.library",
    items: [
      { to: "/tools", label: "nav.all-tools", icon: Palette },
      { to: "/favorites", label: "nav.favorites", icon: Star },
      { to: "/queue", label: "nav.queue", icon: ListTodo },
      { to: "/history", label: "nav.history", icon: History },
      { to: "/projects", label: "nav.projects", icon: FolderOpen },
    ],
  },
  {
    label: "nav.system",
    items: [
      { to: "/settings", label: "nav.settings", icon: Settings },
      { to: "/help", label: "nav.help", icon: HelpCircle },
    ],
  },
] as const;

export function Layout() {
  const t = useT();
  const [theme, setThemeState] = useState<Theme>(getTheme());
  const [lang, setLangState] = useState<Lang>(getLang());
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
            style={{ marginInlineStart: "auto" }}
            onClick={() => setMobileNav(false)}
            aria-label={t("layout.close-nav")}
          >
            <X size={16} />
          </button>
        </div>
        {NAV.map((section) => (
          <nav className="nav-section" key={section.label}>
            <div className="nav-label">{t(section.label)}</div>
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={"end" in item ? item.end : false}
                className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
              >
                <item.icon size={16} aria-hidden />
                {t(item.label)}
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
          {t("layout.footer")}
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <button
            className="btn btn-icon btn-ghost mobile-only"
            onClick={() => setMobileNav(true)}
            aria-label={t("layout.open-nav")}
          >
            <Menu size={18} />
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => setPaletteOpen(true)}
            aria-label={t("layout.open-search")}
            style={{ flex: 1, maxWidth: 460, justifyContent: "flex-start", color: "var(--text-tertiary)" }}
          >
            <Search size={15} />
            <span className="hide-mobile">{t("layout.search")}</span>
            <span className="spacer" />
            <span className="kbd hide-mobile">Ctrl K</span>
          </button>
          <div className="spacer" />
          <label className="btn btn-ghost" style={{ cursor: "pointer" }} title={t("layout.upload")}>
            <Upload size={15} />
            <span className="hide-mobile">{t("layout.upload")}</span>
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
            className="btn btn-ghost"
            onClick={() => {
              const next: Lang = lang === "ar" ? "en" : "ar";
              setLang(next);
              setLangState(next);
            }}
            aria-label={t("layout.language")}
            title={t("layout.language")}
            data-testid="lang-switch"
          >
            <Globe size={15} />
            <span>{lang === "ar" ? "EN" : "ع"}</span>
          </button>
          <button
            className="btn btn-icon btn-ghost"
            onClick={() => {
              const next: Theme = theme === "dark" ? "light" : "dark";
              setTheme(next);
              setThemeState(next);
            }}
            aria-label={theme === "dark" ? t("layout.theme-to-light") : t("layout.theme-to-dark")}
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

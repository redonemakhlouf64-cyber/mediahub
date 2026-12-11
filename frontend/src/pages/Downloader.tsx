import { useEffect, useMemo, useState } from "react";
import { useT } from "../i18n";
import {
  Link,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Download as DlIcon,
} from "lucide-react";

/**
 * Downloader Center.
 *
 * Honest model: URL detection and direct-media downloads work fully
 * browser-side. Platform extractors need the optional self-hosted backend;
 * until it is connected those sources are labelled unavailable instead of
 * faking results. No auth bypass, no DRM circumvention, no private content.
 */

type SourceId =
  | "youtube"
  | "tiktok"
  | "instagram"
  | "facebook"
  | "reddit"
  | "x"
  | "pinterest"
  | "vimeo"
  | "dailymotion"
  | "twitch"
  | "soundcloud"
  | "tumblr"
  | "threads"
  | "linkedin"
  | "archive"
  | "direct"
  | "unknown";

interface SourceDef {
  id: SourceId;
  name: string;
  color: string;
  patterns: RegExp[];
  /** Browser-side capability today. */
  browserCapable: boolean;
  note: string;
}

const SOURCES: SourceDef[] = [
  { id: "youtube", name: "YouTube", color: "#ff5f56", patterns: [/(^|\.)youtube\.com$/, /(^|\.)youtu\.be$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "tiktok", name: "TikTok", color: "#6ff7e6", patterns: [/(^|\.)tiktok\.com$/, /(^|\.)vm\.tiktok\.com$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "instagram", name: "Instagram", color: "#f7a1c4", patterns: [/(^|\.)instagram\.com$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "facebook", name: "Facebook", color: "#7db4ff", patterns: [/(^|\.)facebook\.com$/, /(^|\.)fb\.watch$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "reddit", name: "Reddit", color: "#ff9060", patterns: [/(^|\.)reddit\.com$/, /(^|\.)redd\.it$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "x", name: "X / Twitter", color: "#c9d1e0", patterns: [/(^|\.)twitter\.com$/, /(^|\.)x\.com$/, /(^|\.)t\.co$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "pinterest", name: "Pinterest", color: "#ff8a8a", patterns: [/(^|\.)pinterest\.[a-z.]+$/, /(^|\.)pin\.it$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "vimeo", name: "Vimeo", color: "#9ad7ff", patterns: [/(^|\.)vimeo\.com$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "dailymotion", name: "Dailymotion", color: "#a6ffcf", patterns: [/(^|\.)dailymotion\.com$/, /(^|\.)dai\.ly$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "twitch", name: "Twitch", color: "#c4a6ff", patterns: [/(^|\.)twitch\.tv$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "soundcloud", name: "SoundCloud", color: "#ffbc7a", patterns: [/(^|\.)soundcloud\.com$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "tumblr", name: "Tumblr", color: "#c3e5ff", patterns: [/(^|\.)tumblr\.com$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "threads", name: "Threads", color: "#d6d6e6", patterns: [/(^|\.)threads\.net$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "linkedin", name: "LinkedIn", color: "#9ec5ff", patterns: [/(^|\.)linkedin\.com$/, /(^|\.)lnkd\.in$/], browserCapable: false, note: "Extractor runs on the optional backend." },
  { id: "archive", name: "Public Archives", color: "#ffd79a", patterns: [/(^|\.)archive\.org$/], browserCapable: true, note: "Direct file URLs download in-browser." },
  { id: "direct", name: "Direct media URL", color: "#9fe7c7", patterns: [/\.(mp4|webm|mkv|mov|m4v|mp3|wav|ogg|flac|m4a|jpg|jpeg|png|webp|gif|pdf)(\?|$)/i], browserCapable: true, note: "Streams directly with progress and safe filenames." },
];

function detect(url: string): SourceDef | null {
  try {
    const u = new URL(url.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const host = u.hostname.toLowerCase();
    return SOURCES.find((s) => s.patterns.some((p) => p.test(host))) ?? null;
  } catch {
    return null;
  }
}

export function Downloader() {
  const t = useT();
  const [url, setUrl] = useState("");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const source = useMemo(() => (url.trim() ? detect(url) : null), [url]);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState<string | null>(null);

  // Probe the optional backend once — never fake availability.
  useEffect(() => {
    let alive = true;
    fetch("/api/health", { method: "GET" })
      .then((r) => alive && setBackendOnline(r.ok))
      .catch(() => alive && setBackendOnline(false));
    return () => {
      alive = false;
    };
  }, []);

  async function downloadDirect() {
    setError(null);
    setDone(null);
    if (!source) return;
    setDownloading(true);
    setProgress(0);
    try {
      const res = await fetch(url, { mode: "cors" });
      if (!res.ok) throw new Error(`Server responded ${res.status}`);
      const total = Number(res.headers.get("content-length") ?? 0);
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;
      if (reader) {
        for (;;) {
          const { done: d, value } = await reader.read();
          if (d) break;
          if (value) {
            chunks.push(value);
            received += value.length;
            setProgress(total ? Math.round((received / total) * 100) : 0);
          }
        }
      }
      const blob = new Blob(chunks as BlobPart[], {
        type: res.headers.get("content-type") ?? "application/octet-stream",
      });
      const name =
        (source.id === "direct"
          ? decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "download")
          : `${source.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-download`) ||
        "download";
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name.slice(0, 180);
      a.click();
      URL.revokeObjectURL(a.href);
      setDone(`Saved ${name} (${(blob.size / 1024 / 1024).toFixed(1)} MB)`);
    } catch (e) {
      setError(
        e instanceof Error
          ? `${e.message}. If the host blocks cross-origin requests, download the file directly or use the backend.`
          : "Download failed.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div>
      <div className="page-head">
        <h1>Downloader Center</h1>
        <p>
          Paste a URL to identify the source and what can be fetched. Only public content
          you are entitled to access — no authentication bypass, no DRM circumvention.
        </p>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="row wrap" style={{ gap: 10 }}>
          <input
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
              setDone(null);
            }}
            placeholder="https://…  (video, audio or image URL)"
            aria-label="Media URL"
            style={{
              flex: "1 1 320px",
              background: "var(--bg-sunken)",
              border: "1px solid var(--glass-border)",
              borderRadius: "var(--r-sm)",
              padding: "12px 14px",
              outline: "none",
            }}
          />
          <button
            className="btn btn-primary"
            disabled={!source?.browserCapable || downloading}
            onClick={downloadDirect}
            title={
              source && !source.browserCapable
                ? "This source needs the optional backend"
                : undefined
            }
          >
            <DlIcon size={15} />
            {downloading ? `Downloading… ${progress}%` : "Download"}
          </button>
        </div>

        <div style={{ marginTop: 14 }}>
          {!url.trim() && (
            <div className="muted small">
              Detection is live — start typing a URL. Try a direct .mp4/.mp3 link, an
              archive.org page, or a platform link to see availability.
            </div>
          )}
          {url.trim() && !source && (
            <div className="notice notice-err" role="alert">
              <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
              <div>
                <strong>Unsupported or invalid URL.</strong> Only http(s) URLs from known
                sources or direct media links are accepted.
              </div>
            </div>
          )}
          {source && (
            <div className="notice notice-info">
              <CheckCircle2 size={16} style={{ flex: "none", marginTop: 2, color: "var(--ok)" }} />
              <div>
                <strong>{source.name}</strong> detected — {source.note}{" "}
                {source.browserCapable ? (
                  backendOnline === false ? (
                    <span style={{ color: "var(--warn)" }}>
                      Backend not detected; direct downloads still work.
                    </span>
                  ) : (
                    <span style={{ color: "var(--ok)" }}>Ready.</span>
                  )
                ) : (
                  <span style={{ color: "var(--warn)" }}>
                    Unavailable right now — the extractor backend is not connected. It will
                    not pretend to succeed.
                  </span>
                )}
              </div>
            </div>
          )}
          {progress > 0 && downloading && (
            <div className="progress" style={{ marginTop: 10 }}>
              <i style={{ width: `${progress}%` }} />
            </div>
          )}
          {error && (
            <div className="notice notice-err" style={{ marginTop: 10 }} role="alert">
              <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
              <div>{error}</div>
            </div>
          )}
          {done && (
            <div className="notice notice-ok" style={{ marginTop: 10 }}>
              <CheckCircle2 size={16} style={{ flex: "none", marginTop: 2, color: "var(--ok)" }} />
              <div>{done}</div>
            </div>
          )}
        </div>
      </div>

      <div className="section-head">
        <div>
          <h2 className="section-title">{t("sec.sources")}</h2>
          <p className="section-sub">
            Modular provider architecture — each source is an independent provider that can
            be marked unavailable without affecting the rest.
          </p>
        </div>
      </div>
      <div className="grid grid-4">
        {SOURCES.map((s) => (
          <div className="card platform-card" key={s.id}>
            <span className="platform-badge" style={{ background: s.color }}>
              {s.name.slice(0, 2)}
            </span>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div className="pc-name">{s.name}</div>
              <div className="pc-sub">{s.browserCapable ? "Browser direct" : "Backend extractor"}</div>
              <span
                className={`pill ${s.browserCapable ? "pill-ok" : "pill-ai"}`}
                style={{ marginTop: 6 }}
              >
                {s.browserCapable ? "Available" : "Needs backend"}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div className="notice notice-warn" style={{ marginTop: 20 }}>
        <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
        <div>
          Extractors must never bypass authentication, DRM, private accounts or anti-bot
          protections. If a source changes its public behavior, the provider is marked
          unavailable rather than silently failing.{" "}
          <Link to="/help" className="row" style={{ display: "inline-flex", gap: 4 }}>
            Read the policy <ExternalLink size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}

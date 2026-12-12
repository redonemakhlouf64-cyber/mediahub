import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  CircleCheck,
  ExternalLink,
  Download as DlIcon,
  Link2,
  Loader,
  Settings,
} from "lucide-react";
import { useT } from "../i18n";
import type { ProviderDef, ProviderStatus } from "../downloader/types";
import {
  PROVIDERS,
  detectProvider,
  mergeRemoteStatuses,
  type RemoteProvider,
} from "../downloader/providers";

/**
 * Downloader Center — six-step workflow with truthful provider statuses.
 *
 * 1 paste · 2 detect · 3 check availability · 4 media details ·
 * 5 choose format · 6 download (or an honest explanation with an
 * official alternative).
 *
 * The optional backend (`GET /api/download/providers`,
 * `POST /api/download/resolve`) is the runtime source of truth when it is
 * connected; without it the page uses the static truthful statuses and the
 * two browser-native paths (direct URLs, archive.org). No auth bypass, no
 * DRM circumvention, no private content, no fake availability.
 */

interface RemoteFormat {
  format_id: string;
  ext: string;
  quality: string;
  url: string | null;
  filesize_bytes: number | null;
  has_audio: boolean;
  has_video: boolean;
}

interface MediaInfo {
  title: string;
  thumbnail?: string | null;
  duration_seconds?: number | null;
  note?: string | null;
  formats: RemoteFormat[];
  /** True when the item has more files than we list (honest truncation). */
  truncated?: boolean;
  checkedBy: "backend" | "local";
}

type Failure =
  | { kind: "url" }
  | { kind: "backend"; official?: string }
  | { kind: "resolve"; detail: string; official?: string }
  | { kind: "unsupported"; note: string; official?: string }
  | { kind: "auth"; note: string; official?: string }
  | { kind: "temp"; note: string }
  | { kind: "net"; detail: string };

const MAX_ARCHIVE_FILES = 60;

function sanitizeFilename(name: string): string {
  return (
    name
      // eslint-disable-next-line no-control-regex -- strip control chars only
      .replace(/[\u0000-\u001f\u007f/\\:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 150) || "download"
  );
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, "0")}`;
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

/** Client-side resolve for direct file URLs (no backend needed). */
function resolveDirect(raw: string): MediaInfo {
  const path = new URL(raw).pathname;
  const name = decodeURIComponent(path.split("/").pop() || "download");
  const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
  return {
    title: name,
    formats: [
      {
        format_id: "direct",
        ext: ext || "bin",
        quality: "as-published",
        url: raw,
        filesize_bytes: null,
        has_audio: true,
        has_video: true,
      },
    ],
    checkedBy: "local",
  };
}

/**
 * Client-side resolve for Internet Archive items via the public metadata
 * API (verified `Access-Control-Allow-Origin: *`).
 */
async function resolveArchive(raw: string): Promise<MediaInfo> {
  const parts = new URL(raw).pathname.split("/").filter(Boolean);
  const identifier = parts[1];
  if (!identifier || !["details", "download", "stream"].includes(parts[0])) {
    throw new Error("Not an Internet Archive item URL.");
  }
  const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(identifier)}`);
  if (!res.ok) throw new Error(`Archive metadata returned ${res.status}.`);
  const data = (await res.json()) as {
    files?: Array<Record<string, unknown>>;
    metadata?: Record<string, unknown>;
  };
  const files = Array.isArray(data.files) ? data.files : [];
  if (files.length === 0) throw new Error("Item has no files.");
  const title = String(data.metadata?.title ?? identifier);
  const durationRaw = data.metadata?.length;
  const duration =
    typeof durationRaw === "string" || typeof durationRaw === "number"
      ? Number(durationRaw) || null
      : null;
  const formats: RemoteFormat[] = files.slice(0, MAX_ARCHIVE_FILES).map((f) => {
    const name = String(f.name ?? "");
    const quality = String(f.format ?? "file");
    const size = Number(f.size);
    return {
      format_id: `${quality}:${name}`,
      ext: name.includes(".") ? name.split(".").pop()!.toLowerCase() : "bin",
      quality,
      url: `https://archive.org/download/${encodeURIComponent(identifier)}/${name
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      filesize_bytes: Number.isFinite(size) ? size : null,
      has_audio: /audio|mp3|ogg/i.test(quality),
      has_video: /video|mpeg4|h\.264/i.test(quality),
    };
  });
  return {
    title,
    thumbnail: `https://archive.org/services/img/${encodeURIComponent(identifier)}`,
    duration_seconds: duration,
    note: "archive",
    formats,
    truncated: files.length > MAX_ARCHIVE_FILES,
    checkedBy: "local",
  };
}

export function Downloader() {
  const t = useT();
  const [url, setUrl] = useState("");
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [remote, setRemote] = useState<RemoteProvider[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [phase, setPhase] = useState<"idle" | "resolved" | "failed">("idle");
  const [media, setMedia] = useState<MediaInfo | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [formatId, setFormatId] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const detected = useMemo(() => (url.trim() ? detectProvider(url) : null), [url]);

  /** Registry with backend runtime statuses merged over the static truth. */
  const providers = useMemo(
    () => (remote ? mergeRemoteStatuses(PROVIDERS, remote) : PROVIDERS),
    [remote],
  );

  /** Effective status for any provider (by id). */
  const statusOf = (p: ProviderDef): ProviderStatus =>
    providers.find((x) => x.id === p.id)?.status ?? p.status;

  // Probe the optional backend once — never fake availability.
  useEffect(() => {
    let alive = true;
    fetch("/api/health")
      .then((r) => {
        if (!alive) return;
        if (!r.ok) throw new Error("health");
        setBackendOnline(true);
        return fetch("/api/download/providers").then((r2) =>
          r2.ok ? r2.json() : null,
        );
      })
      .then((body: { providers?: RemoteProvider[] } | null | undefined) => {
        if (alive && body?.providers) setRemote(body.providers);
      })
      .catch(() => {
        if (alive) setBackendOnline(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const resetOutput = () => {
    setMedia(null);
    setFailure(null);
    setError(null);
    setDone(null);
    setProgress(0);
  };

  /** Step 3 — check actual availability (backend first, honest local paths). */
  async function runCheck() {
    setDone(null);
    setError(null);
    if (!detected) {
      setMedia(null);
      setFailure({ kind: "url" });
      setPhase("failed");
      return;
    }
    const status = statusOf(detected);
    if (status === "unsupported") {
      setMedia(null);
      setFailure({ kind: "unsupported", note: t(detected.noteKey), official: detected.official });
      setPhase("failed");
      return;
    }
    if (status === "auth_required") {
      setMedia(null);
      setFailure({ kind: "auth", note: t(detected.noteKey), official: detected.official });
      setPhase("failed");
      return;
    }
    if (status === "temp_unavailable") {
      setMedia(null);
      setFailure({ kind: "temp", note: t(detected.noteKey) });
      setPhase("failed");
      return;
    }

    resetOutput();
    setChecking(true);
    try {
      if (backendOnline) {
        const res = await fetch("/api/download/resolve", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: url.trim() }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            title: string;
            thumbnail?: string | null;
            duration_seconds?: number | null;
            note?: string | null;
            formats: RemoteFormat[];
          };
          setMedia({
            ...data,
            formats: data.formats.slice(0, MAX_ARCHIVE_FILES),
            truncated: data.formats.length > MAX_ARCHIVE_FILES,
            checkedBy: "backend",
          });
          setFormatId(data.formats[0]?.format_id ?? null);
          setPhase("resolved");
          return;
        }
        const body = (await res.json().catch(() => null)) as { detail?: unknown } | null;
        setFailure({
          kind: "resolve",
          detail:
            typeof body?.detail === "string" ? body.detail : `The server responded ${res.status}.`,
          official: detected.official,
        });
        setPhase("failed");
        return;
      }

      // No backend: only the two genuinely browser-native paths run.
      if (detected.id === "direct") {
        setMedia(resolveDirect(url.trim()));
        setFormatId("direct");
        setPhase("resolved");
        return;
      }
      if (detected.id === "archive") {
        setMedia(await resolveArchive(url.trim()));
        setFormatId(null);
        setPhase("resolved");
        return;
      }
      setFailure({ kind: "backend", official: detected.official });
      setPhase("failed");
    } catch (e) {
      setFailure({
        kind: "net",
        detail: e instanceof Error ? e.message : "Network error.",
      });
      setPhase("failed");
    } finally {
      setChecking(false);
    }
  }

  /** Step 6 — browser-native transfer with progress. */
  async function download() {
    const fmt = media?.formats.find((f) => f.format_id === formatId);
    if (!fmt) return;
    if (!fmt.url) {
      setError(t("dl.err-proxy"));
      return;
    }
    setDownloading(true);
    setProgress(0);
    setError(null);
    setDone(null);
    try {
      const res = await fetch(fmt.url, { mode: "cors" });
      if (!res.ok) throw new Error(`The server responded ${res.status}.`);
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
      const base = sanitizeFilename(
        (media?.title ?? "download").replace(/\.[^.]+$/, ""),
      );
      const name = `${base}.${fmt.ext || "bin"}`;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
      setDone(t("dl.done", { name, size: (blob.size / 1024 / 1024).toFixed(1) }));
    } catch (e) {
      setError(
        `${e instanceof Error ? e.message : t("dl.err-failed")} ${t("dl.err-cors")}`,
      );
    } finally {
      setDownloading(false);
    }
  }

  // ---- step indicator -----------------------------------------------------
  const resolved = phase === "resolved";
  const stepFlags = [
    !!url.trim(),
    !!detected,
    phase !== "idle",
    resolved,
    resolved,
    done !== null,
  ];
  const currentStep = !url.trim()
    ? 1
    : !detected
      ? 2
      : phase === "idle" || phase === "failed"
        ? 3
        : 6;
  const stepLabels = [
    t("dl.step1"),
    t("dl.step2"),
    t("dl.step3"),
    t("dl.step4"),
    t("dl.step5"),
    t("dl.step6"),
  ];

  const statusLabel = (s: ProviderStatus) => t(`dl.status.${s}`);
  const statusPill = (s: ProviderStatus) =>
    s === "available"
      ? "pill pill-ok"
      : s === "limited"
        ? "pill pill-warn"
        : s === "backend_required"
          ? "pill pill-info"
          : s === "auth_required"
            ? "pill pill-ai"
            : "pill pill-err";

  return (
    <div>
      <div className="page-head">
        <h1>{t("dl.title")}</h1>
        <p>{t("dl.sub")}</p>
      </div>

      {/* ---- steps1–3: paste, detect, check ---- */}
      <ol className="dl-steps" aria-label={t("dl.steps-label")}>
        {stepLabels.map((label, i) => {
          const n = i + 1;
          const flag = stepFlags[i] ?? false;
          const doneStep =
            flag && (n < currentStep || (n === 6 && currentStep === 6 && resolved && done !== null));
          const active = n === currentStep && !doneStep;
          return (
            <li
              key={label}
              className={`dl-step${active ? " on" : ""}${doneStep ? " done" : ""}`}
              aria-current={active ? "step" : undefined}
            >
              <span className="dl-step-n" aria-hidden>
                {doneStep ? <CircleCheck size={14} /> : n}
              </span>
              <span className="dl-step-label">{label}</span>
              {n < stepLabels.length && <ChevronRight size={13} className="dl-step-sep" />}
            </li>
          );
        })}
      </ol>

      <div className="card" style={{ marginBottom: 20 }}>
        <label className="small muted" htmlFor="dl-url" style={{ display: "block", marginBottom: 8 }}>
          {t("dl.input-label")}
        </label>
        <div className="row wrap" style={{ gap: 10 }}>
          <input
            id="dl-url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              resetOutput();
              setPhase("idle");
            }}
            placeholder={t("dl.placeholder")}
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            style={{
              flex: "1 1 320px",
              minHeight: 44,
              background: "var(--bg-sunken)",
              border: "1px solid var(--glass-border)",
              borderRadius: "var(--r-sm)",
              padding: "12px 14px",
              outline: "none",
              color: "var(--text-primary)",
            }}
          />
          <button
            className="btn btn-primary"
            style={{ minHeight: 44 }}
            disabled={!url.trim() || checking}
            onClick={runCheck}
          >
            {checking ? <Loader size={15} className="spin" /> : <CheckCircle2 size={15} />}
            {checking ? t("dl.checking") : t("dl.check")}
          </button>
        </div>

        <div style={{ marginTop: 14 }}>
          {!url.trim() && <div className="muted small">{t("dl.hint-empty")}</div>}

          {url.trim() && !detected && !failure && (
            <div className="notice notice-info">
              <Link2 size={16} style={{ flex: "none", marginTop: 2 }} />
              <div>{t("dl.err-url")}</div>
            </div>
          )}

          {detected && (
            <div className="notice notice-info">
              <detected.icon size={16} style={{ flex: "none", marginTop: 2 }} />
              <div>
                <strong>{detected.name}</strong> — {t(detected.noteKey)}{" "}
                <span className={statusPill(statusOf(detected))} style={{ marginLeft: 6 }}>
                  {statusLabel(statusOf(detected))}
                </span>
                {backendOnline === false && (
                  <div className="muted small" style={{ marginTop: 4 }}>
                    {t("dl.checked-local")}
                  </div>
                )}
              </div>
            </div>
          )}

          {failure && (
            <div className="notice notice-err" role="alert" style={{ marginTop: 10 }}>
              <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
              <div>
                <strong>
                  {failure.kind === "url"
                    ? t("dl.err-url-title")
                    : failure.kind === "backend"
                      ? t("dl.fail-backend-title")
                      : failure.kind === "resolve"
                        ? t("dl.fail-resolve-title")
                        : failure.kind === "unsupported"
                          ? t("dl.fail-unsupported-title")
                          : failure.kind === "auth"
                            ? t("dl.fail-auth-title")
                            : failure.kind === "temp"
                              ? t("dl.fail-temp-title")
                              : t("dl.fail-net-title")}
                </strong>
                <div style={{ marginTop: 4 }}>
                  {failure.kind === "url" && t("dl.err-url")}
                  {failure.kind === "backend" && t("dl.fail-backend-detail")}
                  {failure.kind === "resolve" && failure.detail}
                  {(failure.kind === "unsupported" ||
                    failure.kind === "auth" ||
                    failure.kind === "temp") &&
                    failure.note}
                  {failure.kind === "net" &&
                    `${t("dl.fail-net")} (${failure.detail})`}
                </div>
                <div className="row wrap" style={{ gap: 12, marginTop: 8 }}>
                  {"official" in failure && failure.official && (
                    <a href={failure.official} target="_blank" rel="noreferrer noopener" className="row" style={{ gap: 4 }}>
                      <ExternalLink size={13} /> {t("dl.official")}
                    </a>
                  )}
                  {failure.kind === "backend" && (
                    <Link to="/settings" className="row" style={{ gap: 4 }}>
                      <Settings size={13} /> {t("dl.connect-settings")}
                    </Link>
                  )}
                </div>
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

      {/* ---- steps4–5–6: media details, format choice, download ---- */}
      {media && phase === "resolved" && (
        <div className="card" style={{ marginBottom: 20 }}>
          <div className="row wrap" style={{ gap: 14, alignItems: "flex-start" }}>
            {media.thumbnail && (
              <img
                src={media.thumbnail}
                alt=""
                width={84}
                height={84}
                style={{ objectFit: "cover", borderRadius: "var(--r-sm)", flex: "none" }}
              />
            )}
            <div style={{ flex: "1 1 240px", minWidth: 0 }}>
              <div className="tool-name">{media.title}</div>
              <div className="row wrap muted small" style={{ gap: 10, marginTop: 4 }}>
                {detected && <span>{detected.name}</span>}
                {media.duration_seconds != null && (
                  <span>{formatDuration(media.duration_seconds)}</span>
                )}
                <span>
                  {media.checkedBy === "backend"
                    ? t("dl.checked-backend")
                    : t("dl.checked-local")}
                </span>
              </div>
            </div>
          </div>

          <fieldset style={{ border: 0, padding: 0, margin: "16px 0 0" }}>
            <legend className="small muted" style={{ marginBottom: 8 }}>
              {t("dl.formats")}
              {media.truncated && (
                <span> — {t("dl.formats-truncated", { n: MAX_ARCHIVE_FILES })}</span>
              )}
            </legend>
            <div className="dl-formats" role="radiogroup">
              {media.formats.map((f) => (
                <label
                  key={f.format_id}
                  className={`dl-format${formatId === f.format_id ? " on" : ""}`}
                >
                  <input
                    type="radio"
                    name="dl-format"
                    checked={formatId === f.format_id}
                    onChange={() => setFormatId(f.format_id)}
                    style={{ flex: "none" }}
                  />
                  <span className="dl-format-main">
                    <strong>{f.quality}</strong>
                    <span className="chip" style={{ pointerEvents: "none" }}>
                      .{f.ext}
                    </span>
                    {f.filesize_bytes != null && (
                      <span className="muted small">{formatBytes(f.filesize_bytes)}</span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="row wrap" style={{ gap: 10, marginTop: 16 }}>
            <button
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              disabled={!formatId || downloading}
              onClick={download}
            >
              <DlIcon size={15} />
              {downloading
                ? t("dl.downloading", { pct: progress })
                : t("dl.download")}
            </button>
            {detected?.official && (
              <a
                href={detected.official}
                target="_blank"
                rel="noreferrer noopener"
                className="btn btn-ghost"
                style={{ minHeight: 44 }}
              >
                <ExternalLink size={15} />
                {t("dl.official")}
              </a>
            )}
          </div>
        </div>
      )}

      {/* ---- provider registry ---- */}
      <div className="section-head">
        <div>
          <h2 className="section-title">{t("sec.sources")}</h2>
          <p className="section-sub">{t("dl.grid-sub")}</p>
        </div>
      </div>
      <div className="grid grid-4">
        {providers.map((p) => {
          const Icon = p.icon;
          const s = statusOf(p);
          return (
            <div className="card platform-card" key={p.id}>
              <span
                className="platform-badge"
                style={{ background: "var(--bg-sunken)", color: "var(--text-primary)" }}
                aria-hidden
              >
                <Icon size={18} />
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="pc-name">{p.name}</div>
                <div className="pc-sub">{t(p.noteKey)}</div>
                <span className={statusPill(s)} style={{ marginTop: 6, display: "inline-block" }}>
                  {statusLabel(s)}
                </span>
                {s !== "available" && p.official && (
                  <div style={{ marginTop: 6 }}>
                    <a
                      href={p.official}
                      target="_blank"
                      rel="noreferrer noopener"
                      className="small row"
                      style={{ gap: 4, display: "inline-flex" }}
                    >
                      <ExternalLink size={12} /> {t("dl.official")}
                    </a>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="notice notice-warn" style={{ marginTop: 20 }}>
        <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
        <div>
          {t("dl.policy")}{" "}
          <Link to="/help" className="row" style={{ display: "inline-flex", gap: 4 }}>
            {t("dl.policy-link")} <ExternalLink size={12} />
          </Link>
        </div>
      </div>
    </div>
  );
}

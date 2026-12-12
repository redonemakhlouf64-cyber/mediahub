import { useCallback, useEffect, useState } from "react";
import {
  Upload as UploadIcon,
  Download as DlIcon,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { UploadsPanel } from "../../components/UploadsPanel";
import { uploads, formatBytes, safeFilename } from "../../lib/upload";
import type { UploadRecord } from "../../types";

/**
 * Image Studio — the first fully-implemented vertical slice.
 *
 * Real pipeline: local file → Canvas decode → transform (convert / resize /
 * quality) → encode → download. Every step executes on-device; the output
 * file is a genuine encoded image, and reported dimensions are measured
 * from the actual output bitmap.
 */

type Op = "convert" | "resize" | "compress";

const FORMATS = ["image/png", "image/jpeg", "image/webp"] as const;
const FORMAT_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
};

interface Result {
  id: string;
  name: string;
  width: number;
  height: number;
  bytes: number;
  url: string;
  inBytes: number;
  inW?: number;
  inH?: number;
  ms: number;
}

export function ImageStudio() {
  const [records, setRecords] = useState<UploadRecord[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [op, setOp] = useState<Op>("convert");
  const [format, setFormat] = useState<string>("image/jpeg");
  const [quality, setQuality] = useState(0.85);
  const [maxW, setMaxW] = useState(1920);
  const [keepSize, setKeepSize] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<Result[]>([]);

  useEffect(() => uploads.subscribe(setRecords), []);

  const imageFiles = records.filter(
    (r) => r.file.kind === "image" && r.state === "completed",
  );

  // Select the first image during render; converges on the next pass.
  if (!selected && imageFiles.length) setSelected(imageFiles[0].file.id);

  const current = imageFiles.find((r) => r.file.id === selected);

  const run = useCallback(async () => {
    if (!current) return;
    setBusy(true);
    setError(null);
    const t0 = performance.now();
    try {
      const res = await fetch(current.file.previewUrl!);
      const blob = await res.blob();
      const bitmap = await createImageBitmap(blob);
      const inW = bitmap.width;
      const inH = bitmap.height;

      const targetW = op === "resize" && !keepSize ? maxW : bitmap.width;
      const scale = keepSize ? Math.min(1, maxW / bitmap.width) : targetW / bitmap.width;
      const outW = op === "resize" ? Math.max(1, Math.round(bitmap.width * scale)) : bitmap.width;
      const outH = op === "resize" ? Math.max(1, Math.round(bitmap.height * scale)) : bitmap.height;

      const canvas = document.createElement("canvas");
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D is unavailable in this browser.");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(bitmap, 0, 0, outW, outH);
      bitmap.close();

      const outBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Encoding failed — try a different format."))),
          op === "convert" ? format : current.file.type || format,
          quality,
        );
      });

      const base = safeFilename(current.file.name).replace(/\.[^.]+$/, "");
      const ext = FORMAT_EXT[op === "convert" ? format : current.file.type] ?? "png";
      const url = URL.createObjectURL(outBlob);
      setResults((prev) => [
        {
          id: crypto.randomUUID(),
          name: `${base}-kaleido.${ext}`,
          width: outW,
          height: outH,
          bytes: outBlob.size,
          url,
          inBytes: current.file.size,
          inW,
          inH,
          ms: Math.round(performance.now() - t0),
        },
        ...prev,
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Processing failed.");
    } finally {
      setBusy(false);
    }
  }, [current, op, format, quality, maxW, keepSize]);

  return (
    <div>
      <div className="page-head row wrap" style={{ gap: 16, alignItems: "flex-start" }}>
        <div style={{ flex: 1, minWidth: 260 }}>
          <div className="row wrap" style={{ gap: 10 }}>
            <h1 style={{ margin: 0 }}>Image Studio</h1>
            <span className="pill pill-ok">Implemented</span>
            <span className="chip" style={{ pointerEvents: "none" }}>
              Local · offline
            </span>
          </div>
          <p style={{ marginTop: 8 }}>
            Convert, resize and compress images entirely on your device. Output
            dimensions and file sizes below are measured from the real encoded file.
          </p>
        </div>
      </div>

      <section className="section" style={{ marginTop: 8 }}>
        <div className="section-head">
          <h2 className="section-title">1 · Load images</h2>
        </div>
        <UploadsPanel />
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">2 · Operation</h2>
        </div>

        {imageFiles.length === 0 ? (
          <div className="empty">Upload or drop an image to begin.</div>
        ) : (
          <div className="grid grid-2">
            <div className="card">
              <div className="row wrap" style={{ gap: 8, marginBottom: 14 }}>
                <span className="muted small">Source</span>
                <select
                  className="btn"
                  value={selected ?? ""}
                  onChange={(e) => setSelected(e.target.value)}
                  aria-label="Choose source image"
                  style={{ flex: 1 }}
                >
                  {imageFiles.map((r) => (
                    <option key={r.file.id} value={r.file.id}>
                      {r.file.name}
                    </option>
                  ))}
                </select>
              </div>

              {current && (
                <div
                  style={{
                    background:
                      "repeating-conic-gradient(var(--bg-hover) 0% 25%, transparent 0% 50%) 0 0/22px 22px",
                    borderRadius: "var(--r-md)",
                    padding: 12,
                    display: "grid",
                    placeItems: "center",
                    minHeight: 180,
                  }}
                >
                  <img
                    src={current.file.previewUrl}
                    alt={`Preview of ${current.file.name}`}
                    style={{ maxWidth: "100%", maxHeight: 260, objectFit: "contain" }}
                  />
                </div>
              )}
              {current && (
                <div className="muted small" style={{ marginTop: 8 }}>
                  Source: {current.file.meta?.width ?? "?"}×{current.file.meta?.height ?? "?"} ·{" "}
                  {formatBytes(current.file.size)}
                </div>
              )}
            </div>

            <div className="card">
              <div className="row wrap" style={{ gap: 8, marginBottom: 14 }}>
                {( [
                  ["convert", "Convert format"],
                  ["resize", "Resize"],
                  ["compress", "Compress"],
                ] as [Op, string][]).map(([id, label]) => (
                  <button
                    key={id}
                    className={`chip ${op === id ? "on" : ""}`}
                    onClick={() => setOp(id)}
                    aria-pressed={op === id}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {op === "convert" && (
                <label className="small muted" style={{ display: "block", marginBottom: 6 }}>
                  Target format
                  <select
                    className="btn"
                    style={{ width: "100%", marginTop: 6 }}
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                  >
                    {FORMATS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(op === "resize" || op === "compress" || op === "convert") && (
                <>
                  <label className="small muted" style={{ display: "block", marginBottom: 6 }}>
                    Max width: {maxW}px
                    <input
                      type="range"
                      min={64}
                      max={4096}
                      step={16}
                      value={maxW}
                      onChange={(e) => setMaxW(Number(e.target.value))}
                      style={{ width: "100%", marginTop: 6 }}
                      aria-label="Maximum output width"
                    />
                  </label>
                  <label className="row small muted" style={{ gap: 8, marginBottom: 14 }}>
                    <input
                      type="checkbox"
                      checked={keepSize}
                      onChange={(e) => setKeepSize(e.target.checked)}
                    />
                    Keep aspect ratio (only shrink, never upscale)
                  </label>
                </>
              )}

              <label className="small muted" style={{ display: "block", marginBottom: 6 }}>
                Quality: {Math.round(quality * 100)}%
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.01}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  style={{ width: "100%", marginTop: 6 }}
                  aria-label="Encoding quality"
                />
              </label>

              <div className="row wrap" style={{ gap: 8, marginTop: 6 }}>
                <button
                  className="btn btn-primary"
                  onClick={run}
                  disabled={busy || !current}
                  aria-busy={busy}
                >
                  <UploadIcon size={15} />
                  {busy ? "Processing…" : "Run operation"}
                </button>
                <button
                  className="btn btn-ghost"
                  onClick={() => {
                    setResults((r) => {
                      r.forEach((x) => URL.revokeObjectURL(x.url));
                      return [];
                    });
                    setError(null);
                  }}
                  disabled={results.length === 0}
                >
                  <RotateCcw size={14} /> Clear results
                </button>
              </div>

              {error && (
                <div className="notice notice-err" style={{ marginTop: 12 }} role="alert">
                  <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
                  <div>{error}</div>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {results.length > 0 && (
        <section className="section">
          <div className="section-head">
            <div>
              <h2 className="section-title">3 · Results</h2>
              <p className="section-sub">
                Measured from the actual output file — never estimated.
              </p>
            </div>
          </div>
          <div className="grid" style={{ gap: "var(--sp-2)" }}>
            {results.map((r) => (
              <div className="upload-row" key={r.id}>
                <CheckCircle2 size={16} style={{ color: "var(--ok)", flex: "none" }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ur-name">{r.name}</div>
                  <div className="ur-sub">
                    {r.width}×{r.height} · {formatBytes(r.bytes)} · {r.ms}ms
                    {r.inBytes !== r.bytes && (
                      <>
                        {" "}
                        ·{" "}
                        {r.bytes <= r.inBytes
                          ? `−${Math.round((1 - r.bytes / r.inBytes) * 100)}%`
                          : `+${Math.round((r.bytes / r.inBytes - 1) * 100)}%`}{" "}
                        vs source
                      </>
                    )}
                  </div>
                </div>
                <a className="btn btn-sm" href={r.url} download={r.name}>
                  <DlIcon size={13} /> Download
                </a>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

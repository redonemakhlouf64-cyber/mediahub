import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, RotateCcw, Shuffle, Wand2 } from "lucide-react";
import {
  DEFAULT_ADJUSTMENTS,
  applyAdjustments,
  isNeutral,
  type Adjustments,
} from "./adjustments";
import {
  closeSource,
  createCanvas,
  decodeImage,
  drawToCanvas,
  encodeCanvas,
  measureBlob,
  readPixels,
  writePixels,
} from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
import { outName } from "../converter/format";
import {
  ErrorBox,
  FileDrop,
  LimitNote,
  Select,
  Slider,
  type ResultItem,
} from "../common/ui";
import { bytes } from "../common/file";
import { usePickedFiles } from "../common/hooks";;

/** Preview is processed at ≤720 px so sliders stay responsive; export is full-res. */
const PREVIEW_MAX = 720;

/**
 * Image Filters — every adjustment runs through the pure `applyAdjustments`
 * pipeline on RGBA buffers: first on the ≤720 px live preview (debounced),
 * then on the full-resolution image inside a queued job for export.
 */
export function Filters() {
  const { picked, add, remove } = usePickedFiles();
  const active = picked[0] ?? null;

  const [adj, setAdj] = useState<Adjustments>(DEFAULT_ADJUSTMENTS);
  const [split, setSplit] = useState(50);
  const [format, setFormat] = useState("image/png");
  const [quality, setQuality] = useState(0.92);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [previewReady, setPreviewReady] = useState(false);

  const beforeRef = useRef<HTMLCanvasElement>(null);
  const afterRef = useRef<HTMLCanvasElement>(null);
  const baseRef = useRef<{ w: number; h: number; data: Uint8ClampedArray } | null>(null);

  function set<K extends keyof Adjustments>(k: K, v: Adjustments[K]): void {
    setAdj((a) => ({ ...a, [k]: v }));
  }

  /* ------------------------------------------------- load preview base */

  useEffect(() => {
    let alive = true;
    baseRef.current = null;
    setPreviewReady(false);
    if (!active) return;
    const file = active.file;
    void (async () => {
      try {
        const src = await decodeImage(file);
        const scale = Math.min(1, PREVIEW_MAX / Math.max(src.width, src.height));
        const w = Math.max(1, Math.round(src.width * scale));
        const h = Math.max(1, Math.round(src.height * scale));
        const handle = createCanvas(w, h);
        handle.ctx.drawImage(src, 0, 0, w, h);
        closeSource(src);
        const data = readPixels(handle.ctx, w, h);
        if (!alive) return;
        baseRef.current = { w, h, data };
        const b = beforeRef.current;
        if (b) {
          b.width = w;
          b.height = h;
          const ctx = b.getContext("2d");
          if (ctx) {
            const img = ctx.createImageData(w, h);
            img.data.set(data);
            ctx.putImageData(img, 0, 0);
          }
        }
        setPreviewReady(true);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Could not decode this image.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [active]);

  /* ------------------------------------------- debounced live preview */

  useEffect(() => {
    const base = baseRef.current;
    const after = afterRef.current;
    if (!base || !after) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      const out = applyAdjustments(base.data, base.w, base.h, adj);
      after.width = base.w;
      after.height = base.h;
      const ctx = after.getContext("2d");
      if (ctx) {
        const img = ctx.createImageData(base.w, base.h);
        img.data.set(out);
        ctx.putImageData(img, 0, 0);
      }
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [adj, previewReady]);

  /* ------------------------------------------------------- full-res run */

  const run = () => {
    if (!active || busy) return;
    const file = active.file;
    const adjRun = adj;
    setBusy(true);
    setError(null);
    const mime = format;
    const lossy = mime !== "image/png";
    enqueueImageJob(
      "filters",
      file.name,
      `Full-resolution export · ${mime === "image/png" ? "PNG" : `JPEG ${Math.round(quality * 100)}%`}`,
      async (_job, { signal, onProgress }) => {
        try {
          onProgress(8, "Decoding…");
          const src = await decodeImage(file);
          throwIfAborted(signal);
          const w = src.width;
          const h = src.height;
          const handle = createCanvas(w, h);
          drawToCanvas(handle, src, w, h);
          closeSource(src);

          onProgress(40, "Applying adjustments…");
          const data = readPixels(handle.ctx, w, h);
          throwIfAborted(signal);
          const out = applyAdjustments(data, w, h, adjRun);
          writePixels(handle.ctx, out, w, h);

          onProgress(75, `Encoding ${mime === "image/png" ? "PNG" : "JPEG"}…`);
          const blob = await encodeCanvas(handle.canvas, mime, lossy ? quality : undefined);
          throwIfAborted(signal);
          const dims = await measureBlob(blob);
          const name = outName(file.name, mime);
          const url = URL.createObjectURL(blob);
          setResults((prev) => [
            {
              id: crypto.randomUUID(),
              name,
              meta: `${w}×${h} → ${dims.width}×${dims.height} · ${bytes(file.size)} → ${bytes(blob.size)}`,
              url,
            },
            ...prev,
          ]);
          onProgress(99, "Done");
          return { resultUrl: url, resultName: name };
        } finally {
          setBusy(false);
        }
      },
    );
  };

  /* ------------------------------------------------------------ render */

  const lossy = format !== "image/png";
  const neutral = isNeutral(adj);

  const group = (title: string, children: ReactNode) => (
    <div style={{ marginTop: 10 }}>
      <div
        className="small muted"
        style={{ textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 6 }}
      >
        {title}
      </div>
      {children}
    </div>
  );

  return (
    <div>
      <FileDrop
        label={active ? "Replace image" : "Drop an image to adjust"}
        multiple={false}
        onFiles={add}
        disabled={busy}
      />

      {active && picked.length > 1 && (
        <div className="grid" style={{ gap: "var(--sp-2)", marginTop: 12 }}>
          {picked.map((p) => (
            <div className="upload-row" key={p.id}>
              <img
                src={p.url}
                alt=""
                width={34}
                height={34}
                style={{ objectFit: "cover", borderRadius: "var(--r-sm)", flex: "none" }}
              />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ur-name">{p.file.name}</div>
                <div className="ur-sub">{bytes(p.file.size)}</div>
              </div>
              <button
                className="btn btn-sm btn-ghost"
                onClick={() => remove(p.id)}
                disabled={busy}
                aria-label={`Remove ${p.file.name}`}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {active && (
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.3fr) minmax(0,1fr)", gap: "var(--sp-3)", marginTop: 14 }}>
          {/* --------------------------------------------------- preview */}
          <div className="card">
            <div className="small muted" style={{ marginBottom: 8 }}>
              Before / after — drag the slider to compare
            </div>
            <div
              style={{
                position: "relative",
                background:
                  "repeating-conic-gradient(#2a2b31 0 25%, #232429 0 50%) 0 0 / 24px 24px",
                borderRadius: "var(--r-sm)",
                overflow: "hidden",
                minHeight: 160,
              }}
            >
              <canvas
                ref={beforeRef}
                style={{ display: "block", width: "100%", height: "auto" }}
              />
              <canvas
                ref={afterRef}
                style={{
                  display: "block",
                  width: "100%",
                  height: "auto",
                  position: "absolute",
                  inset: 0,
                  clipPath: `inset(0 ${100 - split}% 0 0)`,
                }}
              />
              <div
                aria-hidden
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: `${split}%`,
                  width: 2,
                  background: "#fff",
                  boxShadow: "0 0 4px rgba(0,0,0,.6)",
                  pointerEvents: "none",
                }}
              />
            </div>
            <Slider
              label="Comparison split"
              value={split}
              min={0}
              max={100}
              onChange={setSplit}
              format={(v) => `${Math.round(v)}% adjusted`}
            />
            <div className="small muted">
              Preview runs at ≤{PREVIEW_MAX} px for speed; export applies the identical
              pipeline at full resolution.
            </div>
          </div>

          {/* ------------------------------------------------- controls */}
          <div className="card" style={{ maxHeight: 560, overflowY: "auto" }}>
            {group(
              "Light",
              <>
                <Slider label="Brightness" value={adj.brightness} min={-100} max={100} onChange={(v) => set("brightness", v)} />
                <Slider label="Contrast" value={adj.contrast} min={-100} max={100} onChange={(v) => set("contrast", v)} />
                <Slider label="Highlights" value={adj.highlights} min={-100} max={100} onChange={(v) => set("highlights", v)} />
                <Slider label="Shadows" value={adj.shadows} min={-100} max={100} onChange={(v) => set("shadows", v)} />
              </>,
            )}
            {group(
              "Colour",
              <>
                <Slider label="Saturation" value={adj.saturation} min={-100} max={100} onChange={(v) => set("saturation", v)} />
                <Slider label="Hue rotate" value={adj.hue} min={-180} max={180} onChange={(v) => set("hue", v)} format={(v) => `${v}°`} />
                <Slider label="Temperature" value={adj.temperature} min={-100} max={100} onChange={(v) => set("temperature", v)} format={(v) => (v < 0 ? `${v} cool` : v > 0 ? `+${v} warm` : "neutral")} />
                <Slider label="Sepia" value={adj.sepia} min={0} max={100} onChange={(v) => set("sepia", v)} />
                <label className="small muted" style={{ display: "flex", gap: 14, marginTop: 4 }}>
                  <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="checkbox" checked={adj.grayscale} onChange={(e) => set("grayscale", e.target.checked)} />
                    Grayscale
                  </span>
                  <span style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="checkbox" checked={adj.invert} onChange={(e) => set("invert", e.target.checked)} />
                    Invert
                  </span>
                </label>
              </>,
            )}
            {group(
              "Detail & finish",
              <>
                <Slider label="Sharpen" value={adj.sharpen} min={0} max={100} onChange={(v) => set("sharpen", v)} />
                <Slider label="Blur" value={adj.blur} min={0} max={20} onChange={(v) => set("blur", v)} format={(v) => `${v} px`} />
                <Slider label="Vignette" value={adj.vignette} min={0} max={100} onChange={(v) => set("vignette", v)} />
                <Slider label="Film grain" value={adj.grain} min={0} max={100} onChange={(v) => set("grain", v)} />
                <div className="row" style={{ gap: 8, alignItems: "center" }}>
                  <label className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    Seed
                    <input
                      className="btn"
                      type="number"
                      min={0}
                      max={999999}
                      style={{ width: 90 }}
                      value={adj.grainSeed}
                      onChange={(e) => set("grainSeed", Math.max(0, Number(e.target.value) || 0))}
                      aria-label="Grain seed"
                    />
                  </label>
                  <button
                    className="btn btn-sm btn-ghost"
                    onClick={() => set("grainSeed", Math.floor(Math.random() * 999999))}
                    title="New noise seed"
                  >
                    <Shuffle size={13} /> New seed
                  </button>
                </div>
                <div className="small muted">Same seed ⇒ identical grain, so exports are reproducible.</div>
              </>,
            )}

            <div className="row" style={{ gap: 8, marginTop: 14 }}>
              <button className="btn btn-ghost" onClick={() => setAdj(DEFAULT_ADJUSTMENTS)} disabled={neutral}>
                <RotateCcw size={14} /> Reset
              </button>
              <span className="small muted">{neutral ? "No adjustments yet" : "Adjusted"}</span>
            </div>
          </div>
        </div>
      )}

      {active && (
        <div className="grid grid-2" style={{ marginTop: 14, gap: "var(--sp-3)" }}>
          <div className="card">
            <Select
              label="Export format"
              value={format}
              onChange={setFormat}
              options={[
                { value: "image/png", label: "PNG (keeps transparency)" },
                { value: "image/jpeg", label: "JPEG (lossless alpha → black)" },
              ]}
            />
            <Slider
              label="JPEG quality"
              value={quality}
              min={0.5}
              max={1}
              step={0.01}
              disabled={!lossy}
              onChange={setQuality}
              format={(v) => (lossy ? `${Math.round(v * 100)}%` : "lossless")}
            />
            <div className="row" style={{ gap: 8, marginTop: 10 }}>
              <button className="btn btn-primary" onClick={run} disabled={busy}>
                <Wand2 size={15} />
                {busy ? "Exporting…" : "Export full resolution"}
              </button>
            </div>
            {busy && (
              <div className="small muted" style={{ marginTop: 8 }}>
                Running in the processing queue — open the queue panel for live progress and
                cancellation.
              </div>
            )}
          </div>
          <div className="card">
            <div className="small muted" style={{ marginBottom: 6 }}>
              Pipeline order (identical preview & export)
            </div>
            <div className="tool-desc mono" style={{ fontSize: 12 }}>
              blur → sharpen → brightness → contrast → saturation → hue → temperature →
              highlights/shadows → grayscale → sepia → invert → vignette → grain
            </div>
          </div>
        </div>
      )}

      <ErrorBox message={error} />

      {results.length > 0 ? (
        <div style={{ marginTop: 12 }}>
          <div className="grid" style={{ gap: "var(--sp-2)" }}>
            {results.map((r) => (
              <div className="upload-row" key={r.id}>
                <Download size={16} style={{ color: "var(--ok)", flex: "none" }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ur-name">{r.name}</div>
                  <div className="ur-sub">{r.meta}</div>
                </div>
                <a className="btn btn-sm" href={r.url} download={r.name}>
                  Download
                </a>
              </div>
            ))}
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => setResults([])}>
            Clear results
          </button>
        </div>
      ) : (
        <div className="empty" style={{ marginTop: 12 }}>
          Adjusted exports appear here with measured dimensions and sizes.
        </div>
      )}

      <LimitNote>
        One image is edited at a time. The preview is processed at ≤{PREVIEW_MAX} px so
        sliders stay fluid — the export job re-runs the exact same pure pipeline on the
        full-resolution pixels, so what you compare is what you get. JPEG cannot store
        transparency: transparent pixels become black — export PNG to keep alpha. EXIF
        metadata is not carried over.
      </LimitNote>
    </div>
  );
}

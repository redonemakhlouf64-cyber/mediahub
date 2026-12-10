import { useEffect, useRef, useState } from "react";
import { Crop, Download, Trash2 } from "lucide-react";
import {
  RATIO_PRESETS,
  parseRatio,
  planCompose,
  targetDims,
  type ComposeMode,
} from "./geometry";
import {
  closeSource,
  createCanvas,
  decodeImage,
  encodeCanvas,
  measureBlob,
  type ImageSource,
} from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
import { outName } from "../converter/format";
import {
  ErrorBox,
  FileDrop,
  LimitNote,
  Select,
  Slider,
  bytes,
  usePickedFiles,
  type ResultItem,
} from "../common/ui";

/** Preview canvas cap on the longest side. */
const PREVIEW_MAX = 720;

/**
 * Aspect Ratio Converter — fit / fill / pad / crop reframing driven by the
 * pure `planCompose` geometry (unit-tested), previewed live and exported at
 * full resolution through the shared job queue.
 */
export function AspectConverter() {
  const { picked, add, clear } = usePickedFiles();
  const active = picked[0] ?? null;

  const [ratioId, setRatioId] = useState("16:9");
  const [customRatio, setCustomRatio] = useState("3:2");
  const [mode, setMode] = useState<ComposeMode>("fit");
  const [outWidth, setOutWidth] = useState(1920);
  const [focusX, setFocusX] = useState(0.5);
  const [focusY, setFocusY] = useState(0.5);
  const [bg, setBg] = useState("#0c0d10");
  const [useGradient, setUseGradient] = useState(false);
  const [gradFrom, setGradFrom] = useState("#111318");
  const [gradTo, setGradTo] = useState("#7c5cff");
  const [padFrac, setPadFrac] = useState(0.08);
  const [format, setFormat] = useState("image/png");
  const [quality, setQuality] = useState(0.92);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [tick, setTick] = useState(0);

  const srcRef = useRef<ImageSource | null>(null);
  const dimRef = useRef<{ w: number; h: number } | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  /* -------------------------------------------------------- load source */

  useEffect(() => {
    let alive = true;
    if (srcRef.current) {
      closeSource(srcRef.current);
      srcRef.current = null;
    }
    dimRef.current = null;
    if (!active) {
      setTick((t) => t + 1);
      return;
    }
    const file = active.file;
    void (async () => {
      try {
        const src = await decodeImage(file);
        if (!alive) {
          closeSource(src);
          return;
        }
        srcRef.current = src;
        dimRef.current = { w: src.width, h: src.height };
        setTick((t) => t + 1);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Could not decode this image.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [active]);

  /* ---------------------------------------------------------- ratio math */

  const ratio =
    ratioId === "custom" ? parseRatio(customRatio) : (RATIO_PRESETS.find((p) => p.id === ratioId) ?? null);
  const ratioError =
    ratioId === "custom" && !parseRatio(customRatio)
      ? `Invalid ratio "${customRatio}" — use e.g. 3:2, 16/9 or 1.78`
      : null;

  /* ------------------------------------------------------------ preview */

  useEffect(() => {
    const src = srcRef.current;
    const dims = dimRef.current;
    const cv = previewRef.current;
    if (!src || !dims || !cv || !ratio) return;

    const full = targetDims(ratio.w, ratio.h, outWidth);
    const scale = Math.min(1, PREVIEW_MAX / Math.max(full.width, full.height));
    const pw = Math.max(1, Math.round(full.width * scale));
    const plan = planCompose(dims.w, dims.h, mode, pw, ratio.w, ratio.h, focusX, focusY);
    const draw = applyPadding(plan.draw, mode === "pad" ? padFrac : 0);

    cv.width = plan.out.width;
    cv.height = plan.out.height;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    fillBackground(ctx, plan.out.width, plan.out.height, bg, useGradient, gradFrom, gradTo);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      src,
      plan.source.x,
      plan.source.y,
      plan.source.width,
      plan.source.height,
      draw.x,
      draw.y,
      draw.width,
      draw.height,
    );
  }, [tick, ratio, mode, outWidth, focusX, focusY, bg, useGradient, gradFrom, gradTo, padFrac]);

  /* ------------------------------------------------------------- export */

  const run = () => {
    if (!active || busy || !ratio || ratioError) return;
    const file = active.file;
    const r = ratio;
    const mime = format;
    const lossy = mime !== "image/png";
    setBusy(true);
    setError(null);
    enqueueImageJob(
      "aspect-converter",
      file.name,
      `${mode} ${r.w}:${r.h} · ${outWidth}px wide`,
      async (_job, { signal, onProgress }) => {
        try {
          onProgress(8, "Decoding…");
          const src = await decodeImage(file);
          throwIfAborted(signal);
          const handle = createCanvas(1, 1); // sized by the plan below
          const plan = planCompose(src.width, src.height, mode, outWidth, r.w, r.h, focusX, focusY);
          const draw = applyPadding(plan.draw, mode === "pad" ? padFrac : 0);
          handle.canvas.width = plan.out.width;
          handle.canvas.height = plan.out.height;
          fillBackground(handle.ctx, plan.out.width, plan.out.height, bg, useGradient, gradFrom, gradTo);
          handle.ctx.imageSmoothingEnabled = true;
          handle.ctx.imageSmoothingQuality = "high";
          throwIfAborted(signal);
          onProgress(40, `Composing ${plan.out.width}×${plan.out.height}…`);
          handle.ctx.drawImage(
            src,
            plan.source.x,
            plan.source.y,
            plan.source.width,
            plan.source.height,
            draw.x,
            draw.y,
            draw.width,
            draw.height,
          );
          closeSource(src);
          onProgress(70, `Encoding ${mime === "image/png" ? "PNG" : "JPEG"}…`);
          const blob = await encodeCanvas(handle.canvas, mime, lossy ? quality : undefined);
          throwIfAborted(signal);
          const dims = await measureBlob(blob);
          const name = outName(file.name, mime);
          const url = URL.createObjectURL(blob);
          setResults((prev) => [
            {
              id: crypto.randomUUID(),
              name,
              meta:
                `${dims.width}×${dims.height} · ${mode} ${r.w}:${r.h} · ` +
                `${bytes(file.size)} → ${bytes(blob.size)}`,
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
  const showFocus = mode === "fill" || mode === "crop";

  return (
    <div>
      <FileDrop
        label={active ? "Replace image" : "Drop an image to reframe"}
        multiple={false}
        onFiles={add}
        disabled={busy}
      />

      {active && (
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: "var(--sp-3)", marginTop: 14 }}>
          {/* --------------------------------------------------- preview */}
          <div className="card">
            <div className="small muted" style={{ marginBottom: 8 }}>
              Composed preview — the export re-runs this exact geometry at full resolution
            </div>
            <div
              style={{
                background: "repeating-conic-gradient(#2a2b31 0 25%, #232429 0 50%) 0 0 / 24px 24px",
                borderRadius: "var(--r-sm)",
                padding: 8,
                display: "flex",
                justifyContent: "center",
              }}
            >
              {ratio ? (
                <canvas
                  ref={previewRef}
                  style={{ maxWidth: "100%", height: "auto", borderRadius: 4, display: "block" }}
                />
              ) : (
                <div className="muted small" style={{ padding: 40 }}>
                  Fix the custom ratio to see the preview.
                </div>
              )}
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>
              Source: {dimRef.current ? `${dimRef.current.w}×${dimRef.current.h}` : "…"} ·{" "}
              Output: {ratio ? `${targetDims(ratio.w, ratio.h, outWidth).width}×${targetDims(ratio.w, ratio.h, outWidth).height}` : "—"}
            </div>
          </div>

          {/* -------------------------------------------------- controls */}
          <div className="card">
            <Select
              label="Aspect ratio"
              value={ratioId}
              onChange={setRatioId}
              options={[
                ...RATIO_PRESETS.map((p) => ({ value: p.id, label: p.label })),
                { value: "custom", label: "Custom…" },
              ]}
            />
            {ratioId === "custom" && (
              <label className="small muted" style={{ display: "block", marginBottom: 8 }}>
                Custom ratio (w:h)
                <input
                  className="btn"
                  style={{ width: "100%", marginTop: 4 }}
                  value={customRatio}
                  placeholder="e.g. 3:2"
                  onChange={(e) => setCustomRatio(e.target.value)}
                  aria-label="Custom ratio"
                />
              </label>
            )}
            <Select
              label="Mode"
              value={mode}
              onChange={(v) => setMode(v as ComposeMode)}
              options={[
                { value: "fit", label: "Fit — whole image inside, letterboxed" },
                { value: "fill", label: "Fill — cover the frame, crop overflow" },
                { value: "pad", label: "Pad — fit plus extra margin" },
                { value: "crop", label: "Crop — largest exact-ratio slice" },
              ]}
            />
            <Slider
              label="Output width"
              value={outWidth}
              min={320}
              max={3840}
              step={20}
              onChange={setOutWidth}
              format={(v) => `${v} px`}
            />
            {showFocus && (
              <>
                <Slider label="Focus X" value={focusX} min={0} max={1} step={0.01} onChange={setFocusX} format={(v) => `${Math.round(v * 100)}%`} />
                <Slider label="Focus Y" value={focusY} min={0} max={1} step={0.01} onChange={setFocusY} format={(v) => `${Math.round(v * 100)}%`} />
              </>
            )}
            {mode === "pad" && (
              <Slider label="Extra padding" value={padFrac} min={0} max={0.3} step={0.01} onChange={setPadFrac} format={(v) => `${Math.round(v * 100)}%`} />
            )}

            <div className="small muted" style={{ marginTop: 6, marginBottom: 4 }}>
              Background (visible in fit/pad letterbox bars)
            </div>
            <div className="row" style={{ gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} aria-label="Background color" style={{ width: 42, height: 32, padding: 0, border: "1px solid var(--border, #333)", borderRadius: 6, background: "none" }} />
              <label className="small muted" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                <input type="checkbox" checked={useGradient} onChange={(e) => setUseGradient(e.target.checked)} />
                Gradient instead
              </label>
              {useGradient && (
                <>
                  <input type="color" value={gradFrom} onChange={(e) => setGradFrom(e.target.value)} aria-label="Gradient from" style={{ width: 42, height: 32, padding: 0, border: "1px solid var(--border, #333)", borderRadius: 6, background: "none" }} />
                  <input type="color" value={gradTo} onChange={(e) => setGradTo(e.target.value)} aria-label="Gradient to" style={{ width: 42, height: 32, padding: 0, border: "1px solid var(--border, #333)", borderRadius: 6, background: "none" }} />
                </>
              )}
            </div>

            <div className="row" style={{ gap: 8, marginTop: 12 }}>
              <Select
                label="Format"
                value={format}
                onChange={setFormat}
                options={[
                  { value: "image/png", label: "PNG" },
                  { value: "image/jpeg", label: "JPEG" },
                ]}
                style={{ flex: 1 }}
              />
              <div style={{ flex: 1 }}>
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
              </div>
            </div>

            <div className="row" style={{ gap: 8, marginTop: 6 }}>
              <button className="btn btn-primary" onClick={run} disabled={busy || !ratio || !!ratioError}>
                <Crop size={15} />
                {busy ? "Reframing…" : "Reframe & export"}
              </button>
              <button className="btn btn-ghost" onClick={() => { clear(); setError(null); }} disabled={busy}>
                <Trash2 size={14} /> Clear
              </button>
            </div>
            {busy && (
              <div className="small muted" style={{ marginTop: 8 }}>
                Running in the processing queue — see the queue panel for live progress.
              </div>
            )}
          </div>
        </div>
      )}

      <ErrorBox message={error ?? ratioError} />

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
          Reframed files appear here with measured output dimensions.
        </div>
      )}

      <LimitNote>
        Images only — video reframing needs the optional backend (the registry marks this
        tool IMPLEMENTED_WITH_LIMITATIONS for that reason). Fit/pad can upscale a source
        that is smaller than the output box; fill/crop never invent pixels outside the
        source (they crop first, then scale). Gradient backgrounds run top→bottom.
      </LimitNote>
    </div>
  );
}

/* ------------------------------------------------------------- helpers */

/** Shrink a draw rect around its centre while preserving aspect (pad mode). */
function applyPadding(
  draw: { x: number; y: number; width: number; height: number },
  frac: number,
): { x: number; y: number; width: number; height: number } {
  if (frac <= 0) return draw;
  const k = 1 - Math.min(0.9, frac);
  const width = Math.max(1, draw.width * k);
  const height = Math.max(1, draw.height * k);
  return {
    x: draw.x + (draw.width - width) / 2,
    y: draw.y + (draw.height - height) / 2,
    width,
    height,
  };
}

function fillBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  solid: string,
  gradient: boolean,
  from: string,
  to: string,
): void {
  if (gradient) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = solid;
  }
  ctx.fillRect(0, 0, w, h);
}

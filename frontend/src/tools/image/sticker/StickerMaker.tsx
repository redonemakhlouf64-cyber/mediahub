import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import {
  Brush,
  Circle,
  Download,
  Droplets,
  Redo2,
  RotateCcw,
  Square,
  Undo2,
} from "lucide-react";
import {
  canRedo,
  canUndo,
  clearEllipseArea,
  clearRectArea,
  createHistory,
  diffPatch,
  floodClear,
  interpolateLine,
  pushPatch,
  redoPatch,
  stampEraser,
  undoPatch,
  type History,
} from "./cutout";
import {
  closeSource,
  createCanvas,
  decodeImage,
  encodeCanvas,
  measureBlob,
  writePixels,
} from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
import { outName } from "../converter/format";
import {
  ErrorBox,
  FileDrop,
  LimitNote,
  Slider,
  type ResultItem,
} from "../common/ui";
import { bytes } from "../common/file";
import { usePickedFiles } from "../common/hooks";;

/** Editing happens on a copy capped to this longest side. */
const EDIT_MAX = 1600;

type Tool = "brush" | "rect" | "ellipse" | "flood";

interface Stroke {
  before: Uint8ClampedArray;
  start: { x: number; y: number };
  last: { x: number; y: number };
  current?: { x: number; y: number };
}

/**
 * Sticker Maker — manual cutout editor: feathered brush eraser, rectangle /
 * ellipse clearing, near-colour flood removal, all backed by the pure
 * patch-based undo history in `cutout.ts`. Exports a transparent PNG.
 */
export function StickerMaker() {
  const { picked, add, remove } = usePickedFiles();
  const active = picked[0] ?? null;

  const [tool, setTool] = useState<Tool>("brush");
  const [brushSize, setBrushSize] = useState(48);
  const [hardness, setHardness] = useState(0.6);
  const [tolerance, setTolerance] = useState(25);
  const [history, setHistory] = useState<History>(() => createHistory());
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [loaded, setLoaded] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dataRef = useRef<Uint8ClampedArray | null>(null);
  const imgRef = useRef<ImageData | null>(null);
  const originalRef = useRef<Uint8ClampedArray | null>(null);
  const sizeRef = useRef<{ w: number; h: number } | null>(null);
  const strokeRef = useRef<Stroke | null>(null);

  /* ------------------------------------------------------------ painting */

  function paint(band?: { x0: number; y0: number; x1: number; y1: number; ellipse: boolean }): void {
    const cv = canvasRef.current;
    const img = imgRef.current;
    const size = sizeRef.current;
    if (!cv || !img || !size) return;
    if (cv.width !== size.w || cv.height !== size.h) {
      cv.width = size.w;
      cv.height = size.h;
    }
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.putImageData(img, 0, 0);
    if (band) {
      const x = Math.min(band.x0, band.x1);
      const y = Math.min(band.y0, band.y1);
      const w = Math.abs(band.x1 - band.x0);
      const h = Math.abs(band.y1 - band.y0);
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = Math.max(1, size.w / 500);
      ctx.setLineDash([8, 5]);
      if (band.ellipse) {
        ctx.beginPath();
        ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeRect(x, y, w, h);
      }
      ctx.restore();
    }
  }

  /* ---------------------------------------------------------- load image */

  useEffect(() => {
    let alive = true;
    dataRef.current = null;
    imgRef.current = null;
    originalRef.current = null;
    sizeRef.current = null;
    setLoaded(false);
    setHistory(createHistory());
    setStatus(null);
    if (!active) return;
    const file = active.file;
    void (async () => {
      try {
        const src = await decodeImage(file);
        const srcW = src.width;
        const srcH = src.height;
        const scale = Math.min(1, EDIT_MAX / Math.max(srcW, srcH));
        const w = Math.max(1, Math.round(srcW * scale));
        const h = Math.max(1, Math.round(srcH * scale));
        const handle = createCanvas(w, h);
        handle.ctx.drawImage(src, 0, 0, w, h);
        closeSource(src);
        if (!alive) return;
        const img = handle.ctx.getImageData(0, 0, w, h);
        imgRef.current = img;
        dataRef.current = img.data;
        originalRef.current = new Uint8ClampedArray(img.data);
        sizeRef.current = { w, h };
        setLoaded(true);
        paint();
        setStatus(
          scale < 1
            ? `Editing a ${w}×${h} copy (source ${srcW}×${srcH} downscaled to stay responsive)`
            : `Editing at ${w}×${h}`,
        );
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Could not decode this image.");
      }
    })();
    return () => {
      alive = false;
    };
     
  }, [active]);

  /* -------------------------------------------------------- pointer tools */

  function toImage(e: RPointerEvent<HTMLCanvasElement>): { x: number; y: number } {
    const cv = e.currentTarget;
    const rect = cv.getBoundingClientRect();
    const size = sizeRef.current ?? { w: 1, h: 1 };
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * size.w;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * size.h;
    return {
      x: Math.min(size.w - 1, Math.max(0, x)),
      y: Math.min(size.h - 1, Math.max(0, y)),
    };
  }

  function commit(before: Uint8ClampedArray, label: string): void {
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!data || !size) return;
    const p = diffPatch(before, data, size.w, size.h);
    if (p) {
      setHistory((h) => pushPatch(h, p));
      setStatus(label);
    }
  }

  const onPointerDown = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!data || !size || !loaded) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toImage(e);

    if (tool === "flood") {
      const before = new Uint8ClampedArray(data);
      const cleared = floodClear(data, size.w, size.h, pt.x, pt.y, tolerance);
      commit(before, cleared > 0 ? `Flood-cleared ${cleared.toLocaleString()} px` : "Nothing within tolerance there");
      paint();
      return;
    }

    const stroke: Stroke = { before: new Uint8ClampedArray(data), start: pt, last: pt, current: pt };
    strokeRef.current = stroke;
    if (tool === "brush") {
      stampEraser(data, size.w, size.h, pt.x, pt.y, brushSize / 2, hardness);
      paint();
    } else {
      paint({ x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y, ellipse: tool === "ellipse" });
    }
  };

  const onPointerMove = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const st = strokeRef.current;
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!st || !data || !size) return;
    const pt = toImage(e);

    if (tool === "brush") {
      const spacing = Math.max(1, brushSize * 0.2);
      const pts = interpolateLine(st.last.x, st.last.y, pt.x, pt.y, spacing);
      const r = brushSize / 2;
      for (const p of pts) stampEraser(data, size.w, size.h, p.x, p.y, r, hardness);
      st.last = pt;
      paint();
    } else {
      st.current = pt;
      paint({ x0: st.start.x, y0: st.start.y, x1: pt.x, y1: pt.y, ellipse: tool === "ellipse" });
    }
  };

  const onPointerUp = (e: RPointerEvent<HTMLCanvasElement>): void => {
    const st = strokeRef.current;
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!st || !data || !size) return;
    strokeRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (tool === "rect" || tool === "ellipse") {
      const a = st.start;
      const b = st.current ?? st.start;
      const x = Math.min(a.x, b.x);
      const y = Math.min(a.y, b.y);
      const w = Math.abs(b.x - a.x);
      const h = Math.abs(b.y - a.y);
      if (w < 2 || h < 2) {
        paint();
        return; // accidental click — no edit, no history entry
      }
      if (tool === "rect") clearRectArea(data, size.w, size.h, x, y, w, h);
      else clearEllipseArea(data, size.w, size.h, x + w / 2, y + h / 2, w / 2, h / 2);
      commit(st.before, `Cleared ${tool} area`);
    } else {
      commit(st.before, "Erased stroke");
    }
    paint();
  };

  /* -------------------------------------------------------- undo / reset */

  const undo = (): void => {
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!data || !size) return;
    const r = undoPatch(data, size.w, history);
    if (r.changed) {
      setHistory(r.history);
      setStatus("Undid last edit");
      paint();
    }
  };

  const redo = (): void => {
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!data || !size) return;
    const r = redoPatch(data, size.w, history);
    if (r.changed) {
      setHistory(r.history);
      setStatus("Redid edit");
      paint();
    }
  };

  const resetAll = (): void => {
    const data = dataRef.current;
    const original = originalRef.current;
    if (!data || !original) return;
    data.set(original);
    setHistory(createHistory());
    setStatus("Restored the original image");
    paint();
  };

  /* ------------------------------------------------------------- export */

  const runExport = () => {
    const data = dataRef.current;
    const size = sizeRef.current;
    if (!data || !size || busy) return;
    const snapshot = new Uint8ClampedArray(data);
    const { w, h } = size;
    setBusy(true);
    setError(null);
    enqueueImageJob(
      "sticker-maker",
      active ? outName(active.file.name, "image/png") : "sticker.png",
      `Transparent PNG · ${w}×${h}`,
      async (_job, { signal, onProgress }) => {
        try {
          onProgress(20, "Drawing sticker…");
          const handle = createCanvas(w, h);
          writePixels(handle.ctx, snapshot, w, h);
          onProgress(60, "Encoding transparent PNG…");
          const blob = await encodeCanvas(handle.canvas, "image/png");
          throwIfAborted(signal);
          const dims = await measureBlob(blob);
          const name = active ? outName(active.file.name, "image/png") : "sticker.png";
          const url = URL.createObjectURL(blob);
          setResults((prev) => [
            {
              id: crypto.randomUUID(),
              name,
              meta: `${dims.width}×${dims.height} transparent · ${bytes(blob.size)}`,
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

  /* -------------------------------------------------------------- render */

  const tools: { id: Tool; label: string; icon: typeof Brush }[] = [
    { id: "brush", label: "Eraser brush", icon: Brush },
    { id: "rect", label: "Rectangle", icon: Square },
    { id: "ellipse", label: "Ellipse", icon: Circle },
    { id: "flood", label: "Remove color", icon: Droplets },
  ];

  return (
    <div>
      <FileDrop
        label={active ? "Replace image" : "Drop an image to cut out a sticker"}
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
              <button className="btn btn-sm btn-ghost" onClick={() => remove(p.id)} aria-label={`Remove ${p.file.name}`}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}

      {active && (
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.5fr) minmax(0,1fr)", gap: "var(--sp-3)", marginTop: 14 }}>
          {/* ---------------------------------------------------- canvas */}
          <div className="card">
            <div className="small muted" style={{ marginBottom: 8 }}>
              Checkerboard = transparency. Drag with the active tool to cut.
            </div>
            <div
              style={{
                background: "repeating-conic-gradient(#3a3b42 0 25%, #2c2d34 0 50%) 0 0 / 22px 22px",
                borderRadius: "var(--r-sm)",
                padding: 8,
                display: "flex",
                justifyContent: "center",
              }}
            >
              <canvas
                ref={canvasRef}
                style={{
                  maxWidth: "100%",
                  maxHeight: 460,
                  height: "auto",
                  cursor: "crosshair",
                  touchAction: "none",
                  display: "block",
                  borderRadius: 4,
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
            </div>
            <div className="small muted" style={{ marginTop: 8 }}>
              {status ?? (loaded ? "Ready." : "Loading…")}
            </div>
          </div>

          {/* -------------------------------------------------- controls */}
          <div className="card">
            <div className="small muted" style={{ marginBottom: 6 }}>
              Tool
            </div>
            <div className="row" style={{ gap: 6, flexWrap: "wrap" }}>
              {tools.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    className={`btn btn-sm ${tool === t.id ? "btn-primary" : ""}`}
                    onClick={() => setTool(t.id)}
                    aria-pressed={tool === t.id}
                  >
                    <Icon size={13} /> {t.label}
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: 12 }}>
              <Slider
                label="Brush size"
                value={brushSize}
                min={4}
                max={240}
                onChange={setBrushSize}
                format={(v) => `${v} px`}
                disabled={tool !== "brush"}
              />
              <Slider
                label="Hardness"
                value={hardness}
                min={0}
                max={1}
                step={0.05}
                onChange={setHardness}
                format={(v) => (v >= 1 ? "hard edge" : `${Math.round(v * 100)}% core`)}
                disabled={tool !== "brush"}
              />
              <Slider
                label="Color tolerance (flood)"
                value={tolerance}
                min={1}
                max={100}
                onChange={setTolerance}
                format={(v) => `${v}%`}
                disabled={tool !== "flood"}
              />
              <div className="small muted">
                {tool === "brush"
                  ? "Drag to erase with a feathered circle — alpha is multiplied, so soft edges stay soft."
                  : tool === "flood"
                    ? "Click a colour to clear its connected region within the tolerance."
                    : "Drag out a rectangle/ellipse to clear everything inside it."}
              </div>
            </div>

            <div className="row" style={{ gap: 6, marginTop: 14, flexWrap: "wrap" }}>
              <button className="btn btn-sm" onClick={undo} disabled={!canUndo(history)}>
                <Undo2 size={13} /> Undo
              </button>
              <button className="btn btn-sm" onClick={redo} disabled={!canRedo(history)}>
                <Redo2 size={13} /> Redo
              </button>
              <button className="btn btn-sm btn-ghost" onClick={resetAll} disabled={history.undo.length === 0 && history.redo.length === 0}>
                <RotateCcw size={13} /> Reset
              </button>
            </div>
            <div className="small muted" style={{ marginTop: 6 }}>
              {history.undo.length} edit{history.undo.length === 1 ? "" : "s"} in history
              (bounded diff patches — only touched pixels are stored).
            </div>

            <div className="row" style={{ gap: 8, marginTop: 14 }}>
              <button className="btn btn-primary" onClick={runExport} disabled={busy || !loaded}>
                <Download size={15} />
                {busy ? "Exporting…" : "Export transparent PNG"}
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

      <ErrorBox message={error} />

      {results.length > 0 && (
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
      )}

      <LimitNote>
        Manual cutout only — there is no AI subject detection here (the registry marks this
        tool IMPLEMENTED_WITH_LIMITATIONS for that reason; background removal with local
        models lives in AI Image Studio). Editing happens on a copy capped at {EDIT_MAX} px
        on the longest side, and the exported PNG keeps exactly that resolution with full
        alpha. Undo history is bounded (30 steps).
      </LimitNote>
    </div>
  );
}

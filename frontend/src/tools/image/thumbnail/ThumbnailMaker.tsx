import { useEffect, useRef, useState } from "react";
import { Download, Layers, Type } from "lucide-react";
import {
  EXPORT_SIZES,
  FONT_STACKS,
  TEMPLATES,
  resolveScene,
  type SceneOptions,
  type ThumbnailRecipe,
} from "./templates";
import { renderScene } from "./render";
import {
  closeSource,
  createCanvas,
  decodeImage,
  encodeCanvas,
  measureBlob,
  type ImageSource,
} from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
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

/** Preview is rendered at this cap on the longest side; export is full size. */
const PREVIEW_MAX = 640;

/** Hex + alpha → rgba() string (color inputs can't express alpha). */
function withAlpha(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * Thumbnail Maker — 4 template layouts resolved by pure geometry
 * (`resolveScene`) and drawn by `renderScene`, exported at exact target
 * sizes (1280×720, 1920×1080, 1080×1080, 1080×1920) through the job queue.
 *
 * `intent` lets the Design Studio gallery apply a one-click recipe (size +
 * layout + copy + palette); standalone use passes nothing.
 */
export function ThumbnailMaker({ intent }: { intent?: ThumbnailRecipe | null } = {}) {
  const { picked, add, remove } = usePickedFiles();
  const active = picked[0] ?? null;

  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [sizeId, setSizeId] = useState(EXPORT_SIZES[0].id);
  const [title, setTitle] = useState("My Thumbnail");
  const [subtitle, setSubtitle] = useState("Kaleido Studio");
  const [fontId, setFontId] = useState(FONT_STACKS[0].id);
  const [fontScale, setFontScale] = useState(1);
  const [titleColor, setTitleColor] = useState("#ffffff");
  const [subtitleColor, setSubtitleColor] = useState("#c9cbd4");
  const [strokeColor, setStrokeColor] = useState("#000000");
  const [strokeWidth, setStrokeWidth] = useState(8);
  const [gradFrom, setGradFrom] = useState("#000000");
  const [gradFromAlpha, setGradFromAlpha] = useState(0);
  const [gradTo, setGradTo] = useState("#000000");
  const [gradToAlpha, setGradToAlpha] = useState(0.88);
  const [shapeColor, setShapeColor] = useState("#7c5cff");
  const [format, setFormat] = useState("image/png");
  const [quality, setQuality] = useState(0.92);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ResultItem[]>([]);
  const [tick, setTick] = useState(0);

  const imgRef = useRef<ImageSource | null>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);

  const template = TEMPLATES.find((t) => t.id === templateId) ?? TEMPLATES[0];
  const size = EXPORT_SIZES.find((s) => s.id === sizeId) ?? EXPORT_SIZES[0];
  const font = FONT_STACKS.find((f) => f.id === fontId) ?? FONT_STACKS[0];
  const lossy = format !== "image/png";

  /* ------------------------------------------------ gallery recipe apply */

  // Apply a Design Studio recipe when the prop changes — tracked during
  // render (intent identity is stable: it lives in the studio's useState).
  const [appliedIntent, setAppliedIntent] = useState<typeof intent>(null);
  if (intent !== appliedIntent) {
    setAppliedIntent(intent);
    if (intent) {
      if (EXPORT_SIZES.some((s) => s.id === intent.sizeId)) setSizeId(intent.sizeId);
      if (TEMPLATES.some((t) => t.id === intent.templateId)) setTemplateId(intent.templateId);
      setTitle(intent.title);
      setSubtitle(intent.subtitle);
      setShapeColor(intent.shapeColor);
      setGradTo(intent.gradTo);
      setGradToAlpha(0.88);
      setError(null);
      setTick((t) => t + 1);
    }
  }

  /* ------------------------------------------------------ base image */

  useEffect(() => {
    let alive = true;
    if (imgRef.current) {
      closeSource(imgRef.current);
      imgRef.current = null;
    }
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
        imgRef.current = src;
        setTick((t) => t + 1);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Could not decode this image.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [active]);

  /* ----------------------------------------------------- preview draw */

  function sceneOptions(w: number, h: number): SceneOptions {
    return {
      width: w,
      height: h,
      title,
      subtitle,
      fontFamily: font.css,
      fontScale,
      titleColor,
      subtitleColor,
      strokeColor,
      strokeWidth,
      gradientFrom: withAlpha(gradFrom, gradFromAlpha),
      gradientTo: withAlpha(gradTo, gradToAlpha),
      shapeColor,
    };
  }

  useEffect(() => {
    const cv = previewRef.current;
    if (!cv) return;
    try {
      const s = Math.min(PREVIEW_MAX / size.width, PREVIEW_MAX / size.height, 1);
      const pw = Math.max(1, Math.round(size.width * s));
      const ph = Math.max(1, Math.round(size.height * s));
      const scene = resolveScene(template, sceneOptions(pw, ph));
      renderScene(cv, scene, imgRef.current);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    tick,
    templateId,
    sizeId,
    title,
    subtitle,
    fontId,
    fontScale,
    titleColor,
    subtitleColor,
    strokeColor,
    strokeWidth,
    gradFrom,
    gradFromAlpha,
    gradTo,
    gradToAlpha,
    shapeColor,
  ]);

  /* ---------------------------------------------------------- export */

  const run = () => {
    if (busy) return;
    const file = active?.file ?? null;
    setBusy(true);
    setError(null);
    const ext = lossy ? (format === "image/webp" ? "webp" : "jpg") : "png";
    const name = `${template.id}-${size.id}.${ext}`;
    enqueueImageJob(
      "thumbnail-maker",
      name,
      `${size.width}×${size.height} · ${template.name}`,
      async (_job, { signal, onProgress }) => {
        try {
          let image: ImageSource | null = null;
          if (file) {
            onProgress(10, "Decoding image…");
            image = await decodeImage(file);
            throwIfAborted(signal);
          }
          onProgress(40, "Composing scene…");
          const scene = resolveScene(template, sceneOptions(size.width, size.height));
          const handle = createCanvas(scene.width, scene.height);
          renderScene(handle.canvas, scene, image);
          if (image) closeSource(image);
          onProgress(70, `Encoding ${lossy ? "JPEG" : "PNG"}…`);
          const blob = await encodeCanvas(handle.canvas, format, lossy ? quality : undefined);
          throwIfAborted(signal);
          const dims = await measureBlob(blob);
          const url = URL.createObjectURL(blob);
          setResults((prev) => [
            {
              id: crypto.randomUUID(),
              name,
              meta: `${dims.width}×${dims.height} · ${bytes(blob.size)} · ${template.name}${file ? "" : " · no source image"}`,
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

  const colorInput = (label: string, value: string, set: (v: string) => void) => (
    <label className="small muted" style={{ display: "flex", gap: 8, alignItems: "center" }}>
      {label}
      <input
        type="color"
        value={value}
        onChange={(e) => set(e.target.value)}
        aria-label={label}
        style={{ width: 40, height: 28, padding: 0, border: "1px solid var(--border, #333)", borderRadius: 6, background: "none" }}
      />
    </label>
  );

  return (
    <div>
      <FileDrop
        label={active ? "Replace background image" : "Drop a background image (optional)"}
        multiple={false}
        onFiles={add}
        disabled={busy}
      />
      {active && picked.length > 0 && (
        <div className="upload-row" style={{ marginTop: 12 }}>
          <img
            src={active.url}
            alt=""
            width={34}
            height={34}
            style={{ objectFit: "cover", borderRadius: "var(--r-sm)", flex: "none" }}
          />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ur-name">{active.file.name}</div>
            <div className="ur-sub">{bytes(active.file.size)}</div>
          </div>
          <button className="btn btn-sm btn-ghost" onClick={() => remove(active.id)} disabled={busy} aria-label="Remove image">
            ×
          </button>
        </div>
      )}

      <div className="grid" style={{ gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr)", gap: "var(--sp-3)", marginTop: 14 }}>
        {/* ------------------------------------------------------ preview */}
        <div className="card">
          <div className="small muted" style={{ marginBottom: 8 }}>
            Preview — rendered with the exact same scene math as the export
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
            <canvas
              ref={previewRef}
              style={{ maxWidth: "100%", height: "auto", borderRadius: 4, display: "block" }}
            />
          </div>
          <div className="small muted" style={{ marginTop: 8 }}>
            {size.width}×{size.height} · {template.name} — {template.description}
          </div>
        </div>

        {/* ----------------------------------------------------- controls */}
        <div className="card" style={{ maxHeight: 620, overflowY: "auto" }}>
          <Select
            label="Template"
            value={templateId}
            onChange={setTemplateId}
            options={TEMPLATES.map((t) => ({ value: t.id, label: t.name }))}
          />
          <Select
            label="Export size"
            value={sizeId}
            onChange={setSizeId}
            options={EXPORT_SIZES.map((s) => ({ value: s.id, label: s.label }))}
          />

          <div className="small muted" style={{ textTransform: "uppercase", letterSpacing: "0.06em", margin: "10px 0 6px" }}>
            <Type size={12} style={{ verticalAlign: -2 }} /> Copy
          </div>
          <label className="small muted" style={{ display: "block", marginBottom: 6 }}>
            Title
            <input
              className="btn"
              style={{ width: "100%", marginTop: 4 }}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={120}
              aria-label="Title"
            />
          </label>
          <label className="small muted" style={{ display: "block", marginBottom: 8 }}>
            Subtitle
            <input
              className="btn"
              style={{ width: "100%", marginTop: 4 }}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              maxLength={160}
              aria-label="Subtitle"
            />
          </label>
          <Select
            label="Font"
            value={fontId}
            onChange={setFontId}
            options={FONT_STACKS.map((f) => ({ value: f.id, label: f.label }))}
          />
          <Slider
            label="Font scale"
            value={fontScale}
            min={0.5}
            max={2}
            step={0.05}
            onChange={setFontScale}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Title stroke width (at 1080p ref)"
            value={strokeWidth}
            min={0}
            max={24}
            onChange={setStrokeWidth}
            format={(v) => (v === 0 ? "none" : `${v} px`)}
          />

          <div className="small muted" style={{ textTransform: "uppercase", letterSpacing: "0.06em", margin: "10px 0 6px" }}>
            <Layers size={12} style={{ verticalAlign: -2 }} /> Colours
          </div>
          <div className="row" style={{ gap: 10, flexWrap: "wrap" }}>
            {colorInput("Title", titleColor, setTitleColor)}
            {colorInput("Subtitle", subtitleColor, setSubtitleColor)}
            {colorInput("Stroke", strokeColor, setStrokeColor)}
            {colorInput("Shapes", shapeColor, setShapeColor)}
          </div>

          <div className="small muted" style={{ margin: "10px 0 4px" }}>
            Bottom fade gradient (template-driven slots)
          </div>
          <div className="row" style={{ gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            {colorInput("From", gradFrom, setGradFrom)}
            <Slider label="From α" value={gradFromAlpha} min={0} max={1} step={0.05} onChange={setGradFromAlpha} format={(v) => v.toFixed(2)} />
            {colorInput("To", gradTo, setGradTo)}
            <Slider label="To α" value={gradToAlpha} min={0} max={1} step={0.05} onChange={setGradToAlpha} format={(v) => v.toFixed(2)} />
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

          <div className="row" style={{ gap: 8, marginTop: 8 }}>
            <button className="btn btn-primary" onClick={run} disabled={busy}>
              <Download size={15} />
              {busy ? "Exporting…" : `Export ${size.width}×${size.height}`}
            </button>
          </div>
          {busy && (
            <div className="small muted" style={{ marginTop: 8 }}>
              Running in the processing queue — see the queue panel for live progress.
            </div>
          )}
        </div>
      </div>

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
          Exported thumbnails appear here with measured dimensions.
        </div>
      )}

      <LimitNote>
        Text uses system font stacks (no webfont downloads), so exact glyphs vary slightly
        between devices. Shapes (rect / ellipse / line), panels and gradients come from the
        selected template as data — the colour controls recolour them; freeform drawing
        lives in the Design Studio instead. Without a background image the templates render
        over their fallback colour. Export sizes are exact pixel dimensions, not scaled
        uploads.
      </LimitNote>
    </div>
  );
}

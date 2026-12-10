import { useEffect, useMemo, useRef, useState } from "react";
import { Copy, Download, Palette } from "lucide-react";
import { hexList, quantize, type QuantizeMethod, type Swatch } from "./quantize";
import { closeSource, createCanvas, decodeImage, encodeCanvas, readPixels } from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
import {
  ErrorBox,
  FileDrop,
  LimitNote,
  Select,
  Slider,
  bytes,
  copyText,
  usePickedFiles,
} from "../common/ui";

/** Downsample cap — quantization runs on this many pixels at most. */
const SAMPLE_MAX = 1024;
/** Rough pixel budget passed to `samplePixels`. */
const PIXEL_BUDGET = 20000;

/**
 * Color Palette — median-cut or seeded k-means++ quantization over pixels
 * sampled from the real image, with copyable HEX swatches plus PNG / text
 * exports of the computed palette.
 */
export function ColorPalette() {
  const { picked, add, remove } = usePickedFiles();
  const active = picked[0] ?? null;

  const [count, setCount] = useState(8);
  const [method, setMethod] = useState<QuantizeMethod>("median-cut");
  const [seed, setSeed] = useState(1);
  const [swatches, setSwatches] = useState<Swatch[]>([]);
  const [computing, setComputing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [samplesTick, setSamplesTick] = useState(0);
  const [exportUrl, setExportUrl] = useState<{ url: string; name: string } | null>(null);
  const [exporting, setExporting] = useState(false);

  const samplesRef = useRef<number[][] | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  /* --------------------------------------------------- sample the image */

  useEffect(() => {
    let alive = true;
    samplesRef.current = null;
    setSwatches([]);
    setExportUrl(null);
    if (!active) return;
    const file = active.file;
    void (async () => {
      try {
        const src = await decodeImage(file);
        const scale = Math.min(1, SAMPLE_MAX / Math.max(src.width, src.height));
        const w = Math.max(1, Math.round(src.width * scale));
        const h = Math.max(1, Math.round(src.height * scale));
        const handle = createCanvas(w, h);
        handle.ctx.drawImage(src, 0, 0, w, h);
        closeSource(src);
        const rgba = readPixels(handle.ctx, w, h);
        const step = Math.max(1, Math.round((w * h) / PIXEL_BUDGET));
        const samples: number[][] = [];
        for (let i = 0; i + 3 < rgba.length; i += 4 * step) {
          if (rgba[i + 3] < 128) continue;
          samples.push([rgba[i], rgba[i + 1], rgba[i + 2]]);
        }
        if (!alive) return;
        if (samples.length === 0) {
          setError("Every sampled pixel is transparent — there is no palette to extract.");
          return;
        }
        samplesRef.current = samples;
        // paint the sampled preview
        const cv = canvasRef.current;
        if (cv) {
          cv.width = w;
          cv.height = h;
          const ctx = cv.getContext("2d");
          if (ctx) {
            const img = ctx.createImageData(w, h);
            img.data.set(rgba);
            ctx.putImageData(img, 0, 0);
          }
        }
        setSamplesTick((t) => t + 1);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Could not decode this image.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [active]);

  /* ------------------------------------------------------- quantize */

  useEffect(() => {
    const samples = samplesRef.current;
    if (!samples || samples.length === 0) return;
    let alive = true;
    setComputing(true);
    const timer = setTimeout(() => {
      try {
        const sw = quantize(samples, count, method, seed);
        if (alive) {
          setSwatches(sw);
          setError(null);
        }
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "Quantization failed.");
      } finally {
        if (alive) setComputing(false);
      }
    }, 20);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [samplesTick, count, method, seed]);

  /* --------------------------------------------------------- exports */

  const textList = useMemo(() => {
    if (swatches.length === 0) return "";
    const lines = swatches.map(
      (s) => `${s.hex}  rgb(${s.r}, ${s.g}, ${s.b})  ${((s.count / total(swatches)) * 100).toFixed(1)}%`,
    );
    return `Kaleido Studio palette (${swatches.length} colors, ${method})\n${lines.join("\n")}\n`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swatches, method]);

  function total(sw: Swatch[]): number {
    return sw.reduce((n, s) => n + s.count, 0);
  }

  const listUrl = useMemo(() => {
    if (!textList) return null;
    return URL.createObjectURL(new Blob([textList], { type: "text/plain" }));
  }, [textList]);

  useEffect(() => () => { if (listUrl) URL.revokeObjectURL(listUrl); }, [listUrl]);

  const runExport = () => {
    if (swatches.length === 0 || exporting) return;
    setExporting(true);
    setError(null);
    const palette = [...swatches];
    enqueueImageJob(
      "color-palette",
      `palette-${palette.length}.png`,
      `${palette.length} swatches · ${method}`,
      async (_job, { signal, onProgress }) => {
        try {
          onProgress(20, "Drawing swatches…");
          const chip = 120;
          const cols = Math.min(palette.length, 8);
          const rows = Math.ceil(palette.length / cols);
          const handle = createCanvas(cols * chip, rows * chip);
          palette.forEach((s, i) => {
            const x = (i % cols) * chip;
            const y = Math.floor(i / cols) * chip;
            handle.ctx.fillStyle = s.hex;
            handle.ctx.fillRect(x, y, chip, chip);
          });
          onProgress(60, "Encoding PNG…");
          const blob = await encodeCanvas(handle.canvas, "image/png");
          throwIfAborted(signal);
          const url = URL.createObjectURL(blob);
          const name = `palette-${palette.length}.png`;
          setExportUrl({ url, name });
          onProgress(99, "Done");
          return { resultUrl: url, resultName: name };
        } finally {
          setExporting(false);
        }
      },
    );
  };

  const copy = async (text: string, key: string) => {
    const ok = await copyText(text);
    setCopied(ok ? key : `fail:${key}`);
    setTimeout(() => setCopied(null), 1400);
  };

  const totalPixels = total(swatches);

  /* ------------------------------------------------------------ render */

  return (
    <div>
      <FileDrop
        label={active ? "Replace image" : "Drop an image to extract its palette"}
        multiple={false}
        onFiles={add}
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
        <div className="grid" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.4fr)", gap: "var(--sp-3)", marginTop: 14 }}>
          <div className="card">
            <div className="small muted" style={{ marginBottom: 8 }}>
              Source (sampled at ≤{SAMPLE_MAX} px)
            </div>
            <canvas
              ref={canvasRef}
              style={{ width: "100%", height: "auto", borderRadius: "var(--r-sm)", display: "block" }}
            />
            <div className="small muted" style={{ marginTop: 8 }}>
              {samplesRef.current
                ? `${samplesRef.current.length.toLocaleString()} pixels sampled (transparent pixels skipped)`
                : "Sampling…"}
            </div>
          </div>

          <div className="card">
            <Select
              label="Method"
              value={method}
              onChange={(v) => setMethod(v as QuantizeMethod)}
              options={[
                { value: "median-cut", label: "Median cut (fast, even coverage)" },
                { value: "k-means", label: "K-means++ (seeded, centroid-accurate)" },
              ]}
            />
            <Slider
              label="Color count"
              value={count}
              min={4}
              max={24}
              onChange={setCount}
              format={(v) => `${v} colors`}
            />
            {method === "k-means" && (
              <Slider
                label="Seed (reproducible)"
                value={seed}
                min={1}
                max={999}
                onChange={setSeed}
                format={(v) => `#${v}`}
              />
            )}
            <div className="small muted">
              {computing
                ? "Quantizing…"
                : `${swatches.length} swatches · ${totalPixels.toLocaleString()} pixels weighted`}
            </div>
            <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: "wrap" }}>
              <button
                className="btn btn-sm"
                disabled={swatches.length === 0}
                onClick={() => copy(hexList(swatches), "all")}
              >
                <Copy size={13} /> {copied === "all" ? "Copied!" : "Copy all HEX"}
              </button>
              <a
                className={`btn btn-sm ${listUrl ? "" : "btn-ghost"}`}
                href={listUrl ?? undefined}
                download="palette.txt"
                aria-disabled={!listUrl}
                onClick={(e) => {
                  if (!listUrl) e.preventDefault();
                }}
              >
                <Download size={13} /> List (.txt)
              </a>
              <button className="btn btn-sm btn-primary" onClick={runExport} disabled={exporting || swatches.length === 0}>
                <Palette size={13} /> {exporting ? "Exporting…" : "Palette PNG"}
              </button>
            </div>
          </div>
        </div>
      )}

      {swatches.length > 0 && (
        <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "var(--sp-2)", marginTop: 14 }}>
          {swatches.map((s) => (
            <div key={s.hex} className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ height: 64, background: s.hex }} />
              <div style={{ padding: 8, display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mono small" style={{ color: "var(--text-primary)" }}>
                    {s.hex.toUpperCase()}
                  </div>
                  <div className="small muted">
                    {((s.count / Math.max(1, totalPixels)) * 100).toFixed(1)}% · rgb({s.r},{s.g},{s.b})
                  </div>
                </div>
                <button
                  className="btn btn-sm btn-ghost"
                  onClick={() => copy(s.hex, s.hex)}
                  aria-label={`Copy ${s.hex}`}
                >
                  <Copy size={13} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <ErrorBox message={error} />

      {exportUrl && (
        <div className="upload-row" style={{ marginTop: 12 }}>
          <Download size={16} style={{ color: "var(--ok)", flex: "none" }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ur-name">{exportUrl.name}</div>
            <div className="ur-sub">Swatch grid rendered from the computed palette</div>
          </div>
          <a className="btn btn-sm" href={exportUrl.url} download={exportUrl.name}>
            Download
          </a>
        </div>
      )}

      <LimitNote>
        Palettes are computed in-browser from a ≤{SAMPLE_MAX} px downsample (≈
        {PIXEL_BUDGET.toLocaleString()} pixels), so tiny accents may not survive sampling —
        raise the color count or use a smaller source region for more detail. PNG export is
        a grid of solid swatches (no labels baked in); the .txt list carries HEX, RGB and
        population shares. Nothing is uploaded anywhere.
      </LimitNote>
    </div>
  );
}

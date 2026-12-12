import { useEffect, useState } from "react";
import { FileImage, Trash2 } from "lucide-react";
import {
  IMAGE_FORMATS,
  deltaLabel,
  isLossy,
  outName,
} from "./format";
import {
  closeSource,
  createCanvas,
  decodeImage,
  drawToCanvas,
  encodeCanvas,
  measureBlob,
  supportsEncoding,
} from "../common/canvasio";
import { enqueueImageJob, throwIfAborted } from "../common/jobsBridge";
import {
  ErrorBox,
  FileDrop,
  JobProgress,
  LimitNote,
  ResultList,
  Select,
  Slider,
  type ResultItem,
} from "../common/ui";
import { bytes } from "../common/file";
import { usePickedFiles } from "../common/hooks";;

/**
 * Image Converter — batch convert between PNG / JPEG / WebP / AVIF.
 *
 * Every output is really encoded by the browser, then re-measured from the
 * encoded blob (dimensions) and its byte length is taken from the blob
 * itself. Format support is feature-detected by probing a real encode.
 */
export function ImageConverter() {
  const { picked, add, remove, clear } = usePickedFiles();
  const [format, setFormat] = useState("image/png");
  const [quality, setQuality] = useState(0.9);
  const [support, setSupport] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [finished, setFinished] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<ResultItem[]>([]);

  // Feature-detect every format with a real 2×2 encode probe.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const entries = await Promise.all(
        IMAGE_FORMATS.map(
          async (f) => [f.mime, await supportsEncoding(f.mime)] as const,
        ),
      );
      if (alive) setSupport(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
    };
  }, []);

  // If the chosen format turns out unsupported, fall back to a working one.
  useEffect(() => {
    if (support && support[format] === false) {
      const fallback = IMAGE_FORMATS.find((f) => support[f.mime]);
      if (fallback) setFormat(fallback.mime);
    }
  }, [support, format]);

  useEffect(() => {
    if (busy && total > 0 && finished >= total) setBusy(false);
  }, [busy, total, finished]);

  const lossy = isLossy(format);
  const fmtLabel = IMAGE_FORMATS.find((f) => f.mime === format)?.label ?? format;

  const run = () => {
    if (picked.length === 0 || busy) return;
    const batch = [...picked];
    setBusy(true);
    setError(null);
    setFinished(0);
    setTotal(batch.length);

    const settle = () => setFinished((f) => f + 1);

    batch.forEach((p) => {
      enqueueImageJob(
        "image-converter",
        p.file.name,
        `Convert to ${fmtLabel} · ${bytes(p.file.size)}`,
        async (_job, { signal, onProgress }) => {
          try {
            onProgress(8, "Decoding…");
            const src = await decodeImage(p.file);
            throwIfAborted(signal);
            const w = src.width;
            const h = src.height;
            const handle = createCanvas(w, h);
            drawToCanvas(handle, src, w, h);
            closeSource(src);

            onProgress(45, `Encoding ${fmtLabel}…`);
            const blob = await encodeCanvas(handle.canvas, format, lossy ? quality : undefined);
            throwIfAborted(signal);

            onProgress(75, "Measuring output…");
            const dims = await measureBlob(blob);
            const name = outName(p.file.name, format);
            const url = URL.createObjectURL(blob);

            setResults((prev) => [
              {
                id: crypto.randomUUID(),
                name,
                meta:
                  `${w}×${h} ${bytes(p.file.size)} → ${dims.width}×${dims.height} ${bytes(blob.size)}` +
                  ` · ${deltaLabel(p.file.size, blob.size)}`,
                url,
              },
              ...prev,
            ]);
            onProgress(99, "Done");
            return { resultUrl: url, resultName: name };
          } catch (e) {
            setResults((prev) => [
              {
                id: crypto.randomUUID(),
                name: p.file.name,
                meta: `FAILED — ${e instanceof Error ? e.message : "conversion failed"}`,
                url: "",
              },
              ...prev,
            ]);
            throw e;
          } finally {
            settle();
          }
        },
      );
    });
  };

  return (
    <div>
      <FileDrop
        label={picked.length > 0 ? `Add more images (${picked.length} selected)` : "Drop images to convert"}
        multiple
        onFiles={add}
        disabled={busy}
      />

      {picked.length > 0 && (
        <div className="grid" style={{ gap: "var(--sp-2)", marginTop: 12 }}>
          {picked.map((p) => (
            <div className="upload-row" key={p.id}>
              <img
                src={p.url}
                alt=""
                width={38}
                height={38}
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
                <Trash2 size={13} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-2" style={{ marginTop: 14, gap: "var(--sp-3)" }}>
        <div className="card">
          <Select
            label="Target format"
            value={format}
            onChange={setFormat}
            options={IMAGE_FORMATS.map((f) => ({
              value: f.mime,
              label: support
                ? `${f.label}${support[f.mime] ? "" : " — unsupported in this browser"}`
                : `${f.label} — detecting…`,
              disabled: support ? !support[f.mime] : false,
            }))}
          />
          <Slider
            label="Quality"
            value={quality}
            min={0.3}
            max={1}
            step={0.01}
            disabled={!lossy}
            onChange={setQuality}
            format={(v) => (lossy ? `${Math.round(v * 100)}%` : "lossless")}
          />
          {!lossy && (
            <div className="small muted">PNG is lossless — quality has no effect.</div>
          )}
          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn btn-primary" onClick={run} disabled={busy || picked.length === 0}>
              <FileImage size={15} />
              {busy
                ? "Converting…"
                : picked.length > 0
                  ? `Convert ${picked.length} file${picked.length === 1 ? "" : "s"}`
                  : "Convert"}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                clear();
                setError(null);
              }}
              disabled={busy || picked.length === 0}
            >
              Clear files
            </button>
          </div>
        </div>

        <div className="card">
          <div className="small muted" style={{ marginBottom: 6 }}>
            What will happen
          </div>
          <div className="tool-desc">
            Each file is decoded, drawn to a canvas and re-encoded as{" "}
            <strong>{fmtLabel}</strong>
            {lossy ? ` at ${Math.round(quality * 100)}% quality` : " (lossless)"}. Output
            dimensions and sizes below are measured from the encoded file itself.
          </div>
          {support && (
            <div className="small muted" style={{ marginTop: 8 }}>
              Encoding support in this browser:{" "}
              {IMAGE_FORMATS.map((f) => `${f.label} ${support[f.mime] ? "✓" : "✗"}`).join(" · ")}
            </div>
          )}
        </div>
      </div>

      {busy && (
        <JobProgress
          value={(finished / Math.max(1, total)) * 100}
          label={`${finished} of ${total} file${total === 1 ? "" : "s"} finished`}
        />
      )}

      <ErrorBox message={error} />

      <ResultList
        items={results}
        onClear={() => setResults([])}
        emptyHint="Converted files appear here with measured before/after sizes."
      />

      <LimitNote>
        AVIF and WebP encoding depend on your browser — unsupported formats are disabled
        honestly rather than silently falling back to PNG. Animated GIFs convert their first
        frame only (use the GIF Maker for animation). Metadata (EXIF) is not carried over.
      </LimitNote>
    </div>
  );
}

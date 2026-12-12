import { useEffect, useState } from "react";
import { Minimize2, Trash2 } from "lucide-react";
import { isLossy, outName } from "../converter/format";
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
import { findQualityForSize, fitWithin, savedPercent } from "./search";
import {
  ErrorBox,
  FileDrop,
  JobProgress,
  LimitNote,
  Select,
  Slider,
  type ResultItem,
} from "../common/ui";
import { bytes } from "../common/file";
import { usePickedFiles } from "../common/hooks";;

/**
 * Image Compressor — every reported number is measured from a real encoded
 * blob:
 *  - target-size mode binary-searches quality against *actual* encoder
 *    output (`findQualityForSize` encodes for real at each probe),
 *  - max-dimension mode scales down with `fitWithin` then encodes once.
 */
interface CompResult extends ResultItem {
  /** Object URL of the source file for the before/after comparison. */
  beforeUrl: string;
  beforeSize: number;
  afterSize: number;
  /** True when the target size was actually reached. */
  reached?: boolean;
}

type Mode = "target" | "dimension";

const TARGET_FORMATS = ["image/jpeg", "image/webp", "image/avif"];

export function ImageCompressor() {
  const { picked, add, remove, clear } = usePickedFiles();
  const [mode, setMode] = useState<Mode>("target");
  const [targetKB, setTargetKB] = useState(500);
  const [maxDim, setMaxDim] = useState(1920);
  const [format, setFormat] = useState("image/jpeg");
  const [quality, setQuality] = useState(0.85);
  const [support, setSupport] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [total, setTotal] = useState(0);
  const [finished, setFinished] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<CompResult[]>([]);

  // Feature-detect each candidate format with a real encode probe.
  useEffect(() => {
    let alive = true;
    void (async () => {
      const mimes = ["image/png", ...TARGET_FORMATS];
      const entries = await Promise.all(
        mimes.map(async (m) => [m, await supportsEncoding(m)] as const),
      );
      if (alive) setSupport(Object.fromEntries(entries));
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Keep the chosen format valid for the current mode / browser support.
  useEffect(() => {
    const allowed = mode === "target" ? TARGET_FORMATS : ["image/png", ...TARGET_FORMATS];
    if (!allowed.includes(format)) {
      const fallback = allowed.find((m) => !support || support[m]) ?? allowed[0];
      setFormat(fallback);
    }
  }, [mode, format, support]);

  useEffect(() => {
    if (busy && total > 0 && finished >= total) setBusy(false);
  }, [busy, total, finished]);

  const fmtLabel = (() => {
    if (format === "image/png") return "PNG";
    if (format === "image/jpeg") return "JPEG";
    if (format === "image/webp") return "WebP";
    return "AVIF";
  })();
  const lossy = isLossy(format);
  const targetBytes = Math.max(1, Math.round(targetKB * 1024));

  const labelFor = (m: string): string => {
    const names: Record<string, string> = {
      "image/png": "PNG",
      "image/jpeg": "JPEG",
      "image/webp": "WebP",
      "image/avif": "AVIF",
    };
    const suffix = support ? (support[m] ? "" : " — unsupported in this browser") : " — detecting…";
    return `${names[m] ?? m}${suffix}`;
  };

  const run = () => {
    if (picked.length === 0 || busy) return;
    const batch = [...picked];
    setBusy(true);
    setError(null);
    setFinished(0);
    setTotal(batch.length);

    const settle = () => setFinished((f) => f + 1);

    batch.forEach((p) => {
      const detail =
        mode === "target"
          ? `Target ${bytes(targetBytes)} · ${fmtLabel}`
          : `Longest side ≤ ${maxDim}px · ${fmtLabel}`;
      enqueueImageJob(
        "image-compressor",
        p.file.name,
        detail,
        async (_job, { signal, onProgress }) => {
          try {
            onProgress(5, "Decoding…");
            const src = await decodeImage(p.file);
            throwIfAborted(signal);
            const w = src.width;
            const h = src.height;
            const handle = createCanvas(w, h);

            let blob: Blob;
            let chosenQuality = quality;
            let reached = true;

            if (mode === "target") {
              // Real binary search: every probe encodes the actual canvas.
              onProgress(12, "Searching quality…");
              const search = await findQualityForSize(
                async (q) => {
                  throwIfAborted(signal);
                  const encoded = await encodeCanvas(handle.canvas, format, q);
                  return { size: encoded.size, payload: encoded };
                },
                targetBytes,
                { iterations: 8, min: 0.05, max: 0.95 },
              );
              blob = search.payload;
              chosenQuality = search.quality;
              reached = search.reached;
              onProgress(70, reached ? `Quality ${search.quality.toFixed(2)}` : "Target unreachable");
            } else {
              const dims = fitWithin(w, h, maxDim, maxDim);
              throwIfAborted(signal);
              const scaled = createCanvas(dims.width, dims.height);
              drawToCanvas(scaled, src, dims.width, dims.height);
              onProgress(45, `Encoding ${fmtLabel}…`);
              blob = await encodeCanvas(scaled.canvas, format, lossy ? quality : undefined);
              throwIfAborted(signal);
              onProgress(75, "Measuring output…");
            }

            closeSource(src);
            const dims = await measureBlob(blob);
            throwIfAborted(signal);

            const name = outName(p.file.name, format);
            const url = URL.createObjectURL(blob);
            const beforeUrl = URL.createObjectURL(p.file);
            const pct = savedPercent(p.file.size, blob.size);
            const meta =
              `${fmtLabel}${lossy ? ` q=${chosenQuality.toFixed(2)}` : ""} · ` +
              `${w}×${h} ${bytes(p.file.size)} → ${dims.width}×${dims.height} ${bytes(blob.size)} · ` +
              `${pct >= 0 ? "saved" : "grew"} ${Math.abs(pct).toFixed(1)}%` +
              (mode === "target"
                ? reached
                  ? ` · target ${bytes(targetBytes)} reached`
                  : ` · target ${bytes(targetBytes)} NOT reachable — this is the smallest real output`
                : "");

            setResults((prev) => [
              {
                id: crypto.randomUUID(),
                name,
                meta,
                url,
                beforeUrl,
                beforeSize: p.file.size,
                afterSize: blob.size,
                reached,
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
                meta: `FAILED — ${e instanceof Error ? e.message : "compression failed"}`,
                url: "",
                beforeUrl: "",
                beforeSize: p.file.size,
                afterSize: 0,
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
        label={
          picked.length > 0
            ? `Add more images (${picked.length} selected)`
            : "Drop images to compress"
        }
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
            label="Mode"
            value={mode}
            onChange={(v) => setMode(v as Mode)}
            options={[
              { value: "target", label: "Hit a target file size (quality search)" },
              { value: "dimension", label: "Limit longest side (resize + quality)" },
            ]}
          />

          {mode === "target" ? (
            <label className="small muted" style={{ display: "block", marginBottom: 8 }}>
              Target size
              <span style={{ display: "flex", gap: 8, marginTop: 4 }}>
                <input
                  className="btn"
                  type="number"
                  min={1}
                  max={102400}
                  value={targetKB}
                  style={{ width: 110 }}
                  onChange={(e) => setTargetKB(Math.max(1, Number(e.target.value) || 1))}
                  aria-label="Target size in kilobytes"
                />
                <span style={{ alignSelf: "center" }}>KB</span>
              </span>
            </label>
          ) : (
            <Slider
              label="Longest side"
              value={maxDim}
              min={256}
              max={4096}
              step={64}
              onChange={setMaxDim}
              format={(v) => `${v} px`}
            />
          )}

          <Select
            label="Format"
            value={format}
            onChange={setFormat}
            options={[
              { value: "image/png", label: labelFor("image/png"), disabled: mode === "target" },
              ...TARGET_FORMATS.map((m) => ({
                value: m,
                label: labelFor(m),
                disabled: support ? !support[m] : false,
              })),
            ]}
          />
          <Slider
            label="Quality (dimension mode)"
            value={quality}
            min={0.3}
            max={1}
            step={0.01}
            disabled={!lossy || mode === "target"}
            onChange={setQuality}
            format={(v) => (lossy ? `${Math.round(v * 100)}%` : "lossless")}
          />
          {mode === "target" && (
            <div className="small muted">
              Quality is chosen automatically by a real encode search (up to 10 encodes per file).
            </div>
          )}

          <div className="row" style={{ gap: 8, marginTop: 10 }}>
            <button className="btn btn-primary" onClick={run} disabled={busy || picked.length === 0}>
              <Minimize2 size={15} />
              {busy
                ? "Compressing…"
                : picked.length > 0
                  ? `Compress ${picked.length} file${picked.length === 1 ? "" : "s"}`
                  : "Compress"}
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
            {mode === "target" ? (
              <>
                Each file is encoded repeatedly at different qualities until the{" "}
                <strong>measured</strong> output fits {bytes(targetBytes)} — the search runs
                against real encoder output, never an estimate. If even the lowest quality
                misses the target, you get the smallest real result and an honest note.
              </>
            ) : (
              <>
                Each file is scaled so its longest side is at most{" "}
                <strong>{maxDim} px</strong> (never enlarged), then encoded as {fmtLabel} at{" "}
                {lossy ? `${Math.round(quality * 100)}% quality` : "lossless quality"}.
              </>
            )}
          </div>
          {support && (
            <div className="small muted" style={{ marginTop: 8 }}>
              Encoding support:{" "}
              {["image/png", ...TARGET_FORMATS]
                .map((m) => `${labelFor(m).split(" —")[0]} ${support[m] ? "✓" : "✗"}`)
                .join(" · ")}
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

      {results.length > 0 ? (
        <div style={{ marginTop: 12 }}>
          <div className="grid" style={{ gap: "var(--sp-2)" }}>
            {results.map((r) => (
              <div className="upload-row" key={r.id}>
                {r.beforeUrl ? (
                  <span style={{ display: "flex", gap: 6, flex: "none", alignItems: "center" }}>
                    <img
                      src={r.beforeUrl}
                      alt=""
                      width={34}
                      height={34}
                      style={{ objectFit: "cover", borderRadius: "var(--r-sm)", opacity: 0.75 }}
                    />
                    <img
                      src={r.url || r.beforeUrl}
                      alt=""
                      width={34}
                      height={34}
                      style={{ objectFit: "cover", borderRadius: "var(--r-sm)" }}
                    />
                  </span>
                ) : null}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ur-name">{r.name}</div>
                  <div className="ur-sub">{r.meta}</div>
                </div>
                {r.url ? (
                  <a className="btn btn-sm" href={r.url} download={r.name}>
                    Download
                  </a>
                ) : null}
              </div>
            ))}
          </div>
          <button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={() => setResults([])}>
            Clear results
          </button>
        </div>
      ) : (
        <div className="empty" style={{ marginTop: 12 }}>
          Compressed files appear here with measured before/after sizes and previews.
        </div>
      )}

      <LimitNote>
        JPEG/WebP/AVIF encoding support is feature-detected in your browser; unsupported
        formats are disabled. Target-size mode uses up to 10 real encodes per file — large
        batches take a while (watch the queue for progress). Growing past the source size
        happens when the source is already smaller than the target; the numbers always come
        from the encoded file itself.
      </LimitNote>
    </div>
  );
}

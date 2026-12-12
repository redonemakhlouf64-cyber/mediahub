/**
 * Shared "images → frames → GIF" panel used by the GIF Maker and by the
 * frames→GIF half of the GIF⇄Video tool.
 *
 * Decoding is real (browser image decoder + canvas), encoding is the in-house
 * GIF89a encoder — no simulated output anywhere.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Film, Trash2 } from "lucide-react";
import { encodeGif, type GifFrame } from "./gif-encoder";
import { filesToFrames } from "./frames";
import { createObjectUrl, downloadBytes, revokeUrl } from "../common/download";
import { Field, MediaDropzone, Notice, Stat } from "../common/ui";
import { errorMessage, formatBytes } from "../common/format";;

export interface FramesToGifProps {
  title: string;
  hint: string;
  accept?: string;
  dropTitle: string;
  dropHint: string;
  /** Honest limitation shown under the controls. */
  limitation?: ReactNode;
}

interface Output {
  url: string;
  size: number;
  bytes: Uint8Array;
}

export function FramesToGif({
  title,
  hint,
  accept = "image/*",
  dropTitle,
  dropHint,
  limitation,
}: FramesToGifProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [frames, setFrames] = useState<GifFrame[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [scaled, setScaled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [delayMs, setDelayMs] = useState(100);
  const [maxColors, setMaxColors] = useState(256);
  const [loopForever, setLoopForever] = useState(true);
  const [transparency, setTransparency] = useState(false);
  const [maxDim, setMaxDim] = useState(512);
  const [output, setOutput] = useState<Output | null>(null);
  const [notice, setNotice] = useState<{ kind: "info" | "warn" | "err" | "ok"; msg: string } | null>(
    null,
  );
  const outputRef = useRef<string | null>(null);

  const releaseOutput = useCallback(() => {
    revokeUrl(outputRef.current);
    outputRef.current = null;
    setOutput(null);
  }, []);

  useEffect(() => () => revokeUrl(outputRef.current), []);

  const addFiles = async (incoming: File[]): Promise<void> => {
    setNotice(null);
    setBusy(true);
    try {
      const result = await filesToFrames(incoming, { maxDim, delayMs });
      setFiles((prev) => [...prev, ...incoming]);
      setFrames((prev) => [...prev, ...result.frames]);
      setErrors(result.errors);
      if (result.scaled) setScaled(true);
      releaseOutput();
      if (result.errors.length > 0) {
        setNotice({
          kind: "warn",
          msg: `${result.frames.length} frame(s) added, ${result.errors.length} file(s) could not be decoded.`,
        });
      } else {
        setNotice({ kind: "ok", msg: `${result.frames.length} frame(s) added.` });
      }
    } finally {
      setBusy(false);
    }
  };

  const removeAt = (index: number): void => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
    setFrames((prev) => prev.filter((_, i) => i !== index));
    releaseOutput();
  };

  const move = (index: number, dir: -1 | 1): void => {
    const target = index + dir;
    if (target < 0 || target >= frames.length) return;
    const swap = <T,>(arr: T[]): T[] => {
      const copy = [...arr];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    };
    setFiles(swap);
    setFrames(swap);
    releaseOutput();
  };

  const clearAll = (): void => {
    setFiles([]);
    setFrames([]);
    setErrors([]);
    setScaled(false);
    setNotice(null);
    releaseOutput();
  };

  const encode = (): void => {
    if (frames.length === 0) return;
    setNotice(null);
    try {
      const timed = frames.map((f) => ({ ...f, delayMs }));
      const bytes = encodeGif(timed, {
        loop: loopForever ? 0 : 1,
        loopExtension: true,
        maxColors,
        transparency,
      });
      const url = createObjectUrl(
        new Blob([bytes.slice().buffer as ArrayBuffer], { type: "image/gif" }),
      );
      if (outputRef.current) revokeUrl(outputRef.current);
      outputRef.current = url;
      setOutput({ url, size: bytes.length, bytes });
      setNotice({ kind: "ok", msg: `Encoded ${frames.length} frames → ${formatBytes(bytes.length)}.` });
    } catch (e) {
      setNotice({ kind: "err", msg: errorMessage(e) });
    }
  };

  const totalMs = frames.reduce((sum, f) => sum + f.delayMs, 0);
  const first = frames[0];

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <div>
        <strong>{title}</strong>
        <div className="muted small">{hint}</div>
      </div>

      {frames.length === 0 ? (
        <MediaDropzone
          accept={accept}
          multiple
          title={dropTitle}
          hint={dropHint}
          onFiles={(f) => void addFiles(f)}
        />
      ) : (
        <div className="card" style={{ display: "grid", gap: 12 }}>
          <div className="row wrap" style={{ gap: 8 }}>
            <Film size={16} />
            <strong data-testid="frames-count">{frames.length} frames</strong>
            <span className="muted small">
              {first ? `${first.width}×${first.height}` : ""} · {(totalMs / 1000).toFixed(2)} s
            </span>
            <div className="spacer" />
            <button className="btn btn-sm btn-ghost" onClick={clearAll}>
              <Trash2 size={14} /> Clear
            </button>
          </div>

          <MediaDropzone
            accept={accept}
            multiple
            title="Drop more images"
            hint="They are appended in the order you add them."
            onFiles={(f) => void addFiles(f)}
          />

          <ul
            data-testid="frames-list"
            className="small"
            style={{ display: "grid", gap: 4, maxHeight: 160, overflow: "auto", margin: 0, paddingLeft: 18 }}
          >
            {files.map((file, i) => (
              <li key={`${file.name}-${i}`} className="row" style={{ gap: 8 }}>
                <span className="mono muted">#{i + 1}</span>
                <span className="mono">{file.name}</span>
                <div className="spacer" />
                <button
                  className="btn btn-sm btn-ghost"
                  aria-label={`Move frame ${i + 1} up`}
                  disabled={i === 0}
                  onClick={() => move(i, -1)}
                >
                  <ArrowUp size={13} />
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  aria-label={`Move frame ${i + 1} down`}
                  disabled={i === frames.length - 1}
                  onClick={() => move(i, 1)}
                >
                  <ArrowDown size={13} />
                </button>
                <button
                  className="btn btn-sm btn-ghost"
                  aria-label={`Remove frame ${i + 1}`}
                  onClick={() => removeAt(i)}
                >
                  <Trash2 size={13} />
                </button>
              </li>
            ))}
          </ul>

          <div className="grid grid-3" style={{ gap: 12 }}>
            <Field label="Frame delay (ms)" hint="Applied to every frame at encode time.">
              <input
                className="mono"
                type="number"
                min={10}
                max={10_000}
                step={10}
                value={delayMs}
                onChange={(e) => {
                  setDelayMs(Math.max(10, Number(e.target.value) || 100));
                  releaseOutput();
                }}
                style={{ width: "100%" }}
              />
            </Field>
            <Field label="Palette colours" hint="GIF is 8-bit: max 256 per animation.">
              <input
                className="mono"
                type="number"
                min={2}
                max={256}
                step={1}
                value={maxColors}
                onChange={(e) => {
                  setMaxColors(Math.min(256, Math.max(2, Number(e.target.value) || 256)));
                  releaseOutput();
                }}
                style={{ width: "100%" }}
              />
            </Field>
            <Field label="Longest side (px)" hint="New images larger than this are scaled down.">
              <input
                className="mono"
                type="number"
                min={32}
                max={2048}
                step={16}
                value={maxDim}
                onChange={(e) => setMaxDim(Math.min(2048, Math.max(32, Number(e.target.value) || 512)))}
                style={{ width: "100%" }}
              />
            </Field>
          </div>

          <div className="row wrap" style={{ gap: 16 }}>
            <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={loopForever}
                onChange={(e) => {
                  setLoopForever(e.target.checked);
                  releaseOutput();
                }}
              />
              Loop forever
            </label>
            <label className="small" style={{ display: "flex", gap: 6, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={transparency}
                onChange={(e) => {
                  setTransparency(e.target.checked);
                  releaseOutput();
                }}
              />
              Keep binary transparency
            </label>
            <div className="spacer" />
            <button className="btn btn-primary" disabled={busy || frames.length === 0} onClick={encode}>
              <Film size={15} /> Encode GIF
            </button>
          </div>

          {errors.length > 0 && (
            <Notice kind="warn">
              <strong>{errors.length} file(s) were skipped:</strong>
              <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            </Notice>
          )}
          {scaled && (
            <Notice kind="info">
              At least one image was larger than {maxDim}px and was scaled down to fit — GIF frames all
              share one canvas size.
            </Notice>
          )}
          {notice && <Notice kind={notice.kind}>{notice.msg}</Notice>}

          {output && (
            <div className="row wrap" style={{ gap: 12, alignItems: "center" }} data-testid="gif-output">
              <img
                src={output.url}
                alt="Encoded GIF preview"
                style={{ maxHeight: 140, background: "#fff", borderRadius: 6, padding: 6 }}
              />
              <div className="stat-grid">
                <Stat k="Size" v={formatBytes(output.size)} />
                <Stat k="Frames" v={String(frames.length)} />
                <Stat k="Duration" v={`${(totalMs / 1000).toFixed(2)} s`} />
                <Stat k="Colours" v={`≤ ${maxColors}`} />
              </div>
              <button
                className="btn btn-primary"
                onClick={() => {
                  try {
                    downloadBytes(output.bytes, "animation.gif", "image/gif");
                    setNotice({ kind: "ok", msg: "GIF downloaded." });
                  } catch (e) {
                    setNotice({ kind: "err", msg: errorMessage(e) });
                  }
                }}
              >
                Download GIF
              </button>
            </div>
          )}

          {limitation && <Notice kind="warn">{limitation}</Notice>}
        </div>
      )}
    </div>
  );
}

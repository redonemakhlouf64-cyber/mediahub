/**
 * Shared workspace UI for the image tools: file drop zone, sliders,
 * progress, error/limitation notices and result rows with real downloads.
 */

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Info,
  Upload,
} from "lucide-react";

/* --------------------------------------------------------------- file drop */

const IMAGE_EXT = /\.(png|jpe?g|webp|avif|gif|bmp|svg)$/i;

export function isImageFile(f: File, accept = "image/*"): boolean {
  if (accept === "*") return true;
  if (f.type.startsWith("image/")) return true;
  // some systems report an empty MIME type — fall back to the extension
  return f.type === "" && IMAGE_EXT.test(f.name);
}

export interface FileDropProps {
  label: string;
  hint?: string;
  accept?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  disabled?: boolean;
}

/** Drag & drop + click-to-pick zone using the shared `.dropzone` styles. */
export function FileDrop({
  label,
  hint = "PNG, JPEG, WebP, GIF, AVIF · drag & drop or click to browse",
  accept = "image/*",
  multiple = true,
  onFiles,
  disabled = false,
}: FileDropProps) {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const take = useCallback(
    (list: FileList | null) => {
      if (!list) return;
      const files = Array.from(list).filter((f) => isImageFile(f, accept));
      if (files.length > 0) onFiles(files);
    },
    [accept, onFiles],
  );

  return (
    <div
      className={`dropzone ${over ? "over" : ""}`}
      role="button"
      tabIndex={disabled ? -1 : 0}
      aria-disabled={disabled}
      style={disabled ? { opacity: 0.55, pointerEvents: "none" } : undefined}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (!disabled) take(e.dataTransfer.files);
      }}
    >
      <Upload size={20} aria-hidden />
      <h3>{label}</h3>
      <p>{hint}</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        disabled={disabled}
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

/* ------------------------------------------------------------- file list */

export interface PickedFile {
  id: string;
  file: File;
  /** Object URL for preview — revoked when the file is removed or on unmount. */
  url: string;
}

/** Track picked files with preview URLs; all URLs are revoked on cleanup. */
export function usePickedFiles() {
  const [picked, setPicked] = useState<PickedFile[]>([]);
  const urlsRef = useRef<Set<string>>(new Set());

  const add = useCallback((files: File[]) => {
    const added: PickedFile[] = files.map((file) => ({
      id: crypto.randomUUID(),
      file,
      url: URL.createObjectURL(file),
    }));
    added.forEach((p) => urlsRef.current.add(p.url));
    setPicked((prev) => [...prev, ...added]);
    return added;
  }, []);

  const remove = useCallback((id: string) => {
    setPicked((prev) => {
      const gone = prev.find((p) => p.id === id);
      if (gone) {
        URL.revokeObjectURL(gone.url);
        urlsRef.current.delete(gone.url);
      }
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const clear = useCallback(() => {
    setPicked((prev) => {
      prev.forEach((p) => {
        URL.revokeObjectURL(p.url);
        urlsRef.current.delete(p.url);
      });
      return [];
    });
  }, []);

  useEffect(
    () => () => {
      urlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      urlsRef.current.clear();
    },
    [],
  );

  return { picked, add, remove, clear };
}

/* ---------------------------------------------------------------- controls */

export interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format?: (v: number) => string;
  disabled?: boolean;
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
  disabled = false,
}: SliderProps) {
  return (
    <label className="small muted" style={{ display: "block", marginBottom: 8 }}>
      <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
        <span>{label}</span>
        <span className="mono" style={{ color: "var(--text-primary)" }}>
          {format ? format(value) : value}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        style={{ width: "100%", marginTop: 4 }}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export interface SelectProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string; disabled?: boolean }[];
  onChange: (v: T) => void;
  style?: CSSProperties;
}

export function Select<T extends string>({ label, value, options, onChange, style }: SelectProps<T>) {
  return (
    <label className="small muted" style={{ display: "block", marginBottom: 8, ...style }}>
      {label}
      <select
        className="btn"
        style={{ width: "100%", marginTop: 4 }}
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/* ----------------------------------------------------------------- notices */

export function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="notice notice-err" role="alert" style={{ marginTop: 12 }}>
      <AlertTriangle size={16} style={{ flex: "none", marginTop: 2 }} />
      <div>{message}</div>
    </div>
  );
}

/** Honest limitation / capability note. */
export function LimitNote({ children }: { children: ReactNode }) {
  return (
    <div className="notice notice-info" style={{ marginTop: 12 }}>
      <Info size={16} style={{ flex: "none", marginTop: 2 }} />
      <div>{children}</div>
    </div>
  );
}

/* --------------------------------------------------------------- progress */

export function JobProgress({ value, label }: { value: number; label?: string }) {
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div style={{ marginTop: 10 }}>
      {label && (
        <div className="small muted" style={{ marginBottom: 2 }}>
          {label}
        </div>
      )}
      <div
        className="progress"
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={label ?? "Progress"}
      >
        <i style={{ width: `${Math.max(2, pct)}%` }} />
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- results */

export interface ResultItem {
  id: string;
  name: string;
  meta: string;
  url: string;
}

/** Measured results with download links for the real encoded files. */
export function ResultList({
  items,
  onClear,
  emptyHint,
}: {
  items: ResultItem[];
  onClear?: () => void;
  emptyHint?: string;
}) {
  if (items.length === 0) {
    return emptyHint ? <div className="empty" style={{ marginTop: 12 }}>{emptyHint}</div> : null;
  }
  return (
    <div style={{ marginTop: 12 }}>
      <div className="grid" style={{ gap: "var(--sp-2)" }}>
        {items.map((r) => (
          <div className="upload-row" key={r.id}>
            <CheckCircle2 size={16} style={{ color: "var(--ok)", flex: "none" }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="ur-name">{r.name}</div>
              <div className="ur-sub">{r.meta}</div>
            </div>
            <a className="btn btn-sm" href={r.url} download={r.name}>
              <Download size={13} /> Download
            </a>
          </div>
        ))}
      </div>
      {onClear && (
        <button className="btn btn-ghost" style={{ marginTop: 10 }} onClick={onClear}>
          Clear results
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ misc */

/** Bytes → human string (mirrors lib/upload.formatBytes without pulling the store). */
export function bytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/** Copy text to the clipboard with a truthful success/failure result. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

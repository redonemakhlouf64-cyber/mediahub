/**
 * Shared UI building blocks for the media tools: dropzone, form field,
 * notices and stat tiles. Styled with the app's shared classes from
 * styles/app.css (no tool-specific CSS).
 */
import { useRef, useState, type ReactNode } from "react";
import { Upload } from "lucide-react";

export function MediaDropzone({
  accept,
  multiple = false,
  title,
  hint,
  onFiles,
}: {
  accept: string;
  multiple?: boolean;
  title: string;
  hint: string;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const pick = (): void => inputRef.current?.click();
  return (
    <div
      className={`dropzone ${over ? "over" : ""}`}
      role="button"
      tabIndex={0}
      aria-label={title}
      onClick={pick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          pick();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files);
        if (files.length > 0) onFiles(files);
      }}
    >
      <Upload size={22} style={{ opacity: 0.8 }} />
      <h3>{title}</h3>
      <p>{hint}</p>
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) onFiles(files);
          e.target.value = "";
        }}
      />
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
      <span className="small muted" style={{ fontWeight: 600 }}>
        {label}
      </span>
      {children}
      {hint && (
        <span className="muted" style={{ fontSize: "var(--fs-xs)" }}>
          {hint}
        </span>
      )}
    </div>
  );
}

export type NoticeKind = "info" | "warn" | "err" | "ok";

export function Notice({ kind, children }: { kind: NoticeKind; children: ReactNode }) {
  return <div className={`notice notice-${kind}`}>{children}</div>;
}

export function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="stat">
      <div className="s-val">{v}</div>
      <div className="s-key">{k}</div>
    </div>
  );
}

/** Human-readable byte size (KiB/MiB). */
export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MiB`;
}

/** Error → message helper. */
export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

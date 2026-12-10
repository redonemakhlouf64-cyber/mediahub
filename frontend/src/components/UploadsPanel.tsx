import { useCallback, useEffect, useRef, useState } from "react";
import { Upload, Trash2, CheckCircle2, AlertCircle, XCircle } from "lucide-react";
import { uploads } from "../lib/upload";
import type { UploadRecord } from "../types";
import { formatBytes } from "../lib/upload";

/**
 * Drag-and-drop multi-file upload panel.
 * Files are validated (magic bytes + MIME + size), probed for media
 * metadata and previewed locally — nothing is sent anywhere.
 */
export function UploadsPanel({ compact = false }: { compact?: boolean }) {
  const [records, setRecords] = useState<UploadRecord[]>(uploads.list);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => uploads.subscribe(setRecords), []);

  const onFiles = useCallback((files: FileList | File[] | null) => {
    if (files && (files as FileList).length) void uploads.add(files as FileList);
  }, []);

  useEffect(() => {
    const handler = (e: Event) => onFiles((e as CustomEvent<FileList>).detail);
    window.addEventListener("kaleido:upload", handler);
    return () => window.removeEventListener("kaleido:upload", handler);
  }, [onFiles]);

  const visible = compact ? records.slice(0, 5) : records;

  return (
    <div className="grid" style={{ gap: "var(--sp-3)" }}>
      <div
        className={`dropzone ${over ? "over" : ""}`}
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          onFiles(e.dataTransfer.files);
        }}
        aria-label="Upload files"
      >
        <Upload size={22} style={{ color: "var(--brand-2)" }} aria-hidden />
        <h3>Drop files here or click to browse</h3>
        <p>
          Video, audio, images and PDFs · multi-file · validated locally · never leaves
          your device
        </p>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => {
            onFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {visible.length > 0 && (
        <>
          <div className="row">
            <span className="muted small">
              {records.length} file{records.length === 1 ? "" : "s"}
            </span>
            <div className="spacer" />
            <button
              className="btn btn-sm btn-ghost"
              onClick={() => uploads.clearFinished()}
            >
              <Trash2 size={13} /> Clear finished
            </button>
          </div>
          <div className="grid" style={{ gap: "var(--sp-2)" }}>
            {visible.map((r) => (
              <div className="upload-row" key={r.file.id}>
                <span
                  className={`state-dot state-${r.state}`}
                  aria-label={r.state}
                  title={r.state}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="ur-name">{r.file.name}</div>
                  <div className="ur-sub">
                    {formatBytes(r.file.size)} · {r.file.kind}
                    {r.file.meta?.width
                      ? ` · ${r.file.meta.width}×${r.file.meta.height}`
                      : ""}
                    {r.file.meta?.durationSec
                      ? ` · ${r.file.meta.durationSec.toFixed(1)}s`
                      : ""}
                    {r.state === "running" ? " · reading…" : ""}
                    {r.state === "completed" ? " · ready" : ""}
                  </div>
                  {r.state === "running" && (
                    <div className="progress">
                      <i style={{ width: `${r.progress}%` }} />
                    </div>
                  )}
                  {r.error && (
                    <div
                      className="ur-sub"
                      style={{ color: "var(--err)", marginTop: 3 }}
                      role="alert"
                    >
                      {r.error}
                    </div>
                  )}
                </div>
                {r.state === "completed" && (
                  <CheckCircle2 size={15} style={{ color: "var(--ok)" }} aria-hidden />
                )}
                {r.state === "failed" && (
                  <AlertCircle size={15} style={{ color: "var(--err)" }} aria-hidden />
                )}
                <button
                  className="btn btn-icon btn-ghost btn-sm"
                  onClick={() => uploads.remove(r.file.id)}
                  aria-label={`Remove ${r.file.name}`}
                >
                  <XCircle size={14} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

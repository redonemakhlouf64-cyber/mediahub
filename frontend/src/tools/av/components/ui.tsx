/**
 * Shared UI building blocks for the AV tool workspaces: file dropzone,
 * job progress with cancel/retry, download buttons, stats and notes.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, Upload, RotateCcw, X } from "lucide-react";
import { subscribeJobs, getJobs, cancelJob, retryJob } from "../../../lib/jobs";
import type { ProcessingJob } from "../../../types";

/** Live view of the shared job queue. */
export function useAvJobs(): ProcessingJob[] {
  const [jobs, setJobs] = useState<ProcessingJob[]>(getJobs);
  useEffect(() => subscribeJobs(setJobs), []);
  return jobs;
}

/** Object URL for a local blob preview; revoked on change/unmount. */
export function useObjectUrl(data: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!data) {
      setUrl(null);
      return;
    }
    const u = URL.createObjectURL(data);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [data]);
  return url;
}

export function Dropzone({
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
  const pick = () => inputRef.current?.click();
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
    <div style={{ display: "grid", gap: 4, alignContent: "start" }}>
      <span className="small muted" style={{ fontWeight: 600 }}>
        {label}
      </span>
      {children}
      {hint && <span className="muted" style={{ fontSize: "var(--fs-xs)" }}>{hint}</span>}
    </div>
  );
}

/** Live progress / state / cancel / retry for the tool's current job. */
export function JobBar({ job }: { job?: ProcessingJob }) {
  if (!job) return null;
  const running = job.state === "running" || job.state === "queued";
  return (
    <div className="card" style={{ padding: 12, marginTop: 12 }}>
      <div className="row">
        <span className={`state-dot state-${job.state}`} />
        <span className="small">
          <strong>{job.state}</strong>
          {running && ` · ${job.progress}%`}
          {job.detail ? ` · ${job.detail}` : ""}
        </span>
        <div className="spacer" />
        {running && (
          <button className="btn btn-sm btn-ghost" onClick={() => cancelJob(job.id)}>
            <X size={13} /> Cancel
          </button>
        )}
        {(job.state === "failed" || job.state === "cancelled") && (
          <button className="btn btn-sm btn-ghost" onClick={() => retryJob(job.id)}>
            <RotateCcw size={13} /> Retry
          </button>
        )}
      </div>
      {running && (
        <div className="progress">
          <i style={{ width: `${Math.max(2, job.progress)}%` }} />
        </div>
      )}
      {job.state === "failed" && job.error && (
        <div className="notice notice-err" style={{ marginTop: 10 }}>
          {job.error}
        </div>
      )}
      {job.state === "cancelled" && (
        <div className="muted small" style={{ marginTop: 8 }}>
          Cancelled — the partial output was discarded.
        </div>
      )}
    </div>
  );
}

export function DownloadLink({
  href,
  name,
  label = "Download",
}: {
  href: string;
  name: string;
  label?: string;
}) {
  return (
    <a className="btn btn-sm" href={href} download={name}>
      <Download size={13} /> {label}
    </a>
  );
}

export function Limitation({ children }: { children: ReactNode }) {
  return (
    <div className="notice notice-warn" style={{ marginTop: 12 }}>
      <span style={{ flex: "none", fontWeight: 700 }}>!</span>
      <div>{children}</div>
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <div className="notice notice-err" style={{ marginTop: 12 }}>
      <div>{children}</div>
    </div>
  );
}

export function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="stat">
      <div className="s-val">{v}</div>
      <div className="s-key">{k}</div>
    </div>
  );
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Click a download for one object URL. */
export function triggerDownload(url: string, name: string): void {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** Sequential anchor clicks — browsers allow one download per click. */
export async function downloadSequentially(
  items: { url: string; name: string }[],
  delayMs = 400,
): Promise<void> {
  for (const item of items) {
    triggerDownload(item.url, item.name);
    await sleep(delayMs);
  }
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { X, RotateCcw, Pause as PauseIcon, Download as Dl } from "lucide-react";
import {
  subscribeJobs,
  getJobs,
  cancelJob,
  retryJob,
  removeJob,
  clearFinishedJobs,
} from "../lib/jobs";
import type { ProcessingJob } from "../types";
import { getTool } from "../registry/tools";

export function useJobs(): ProcessingJob[] {
  const [jobs, setJobs] = useState<ProcessingJob[]>(getJobs);
  useEffect(() => {
    setJobs(getJobs());
    return subscribeJobs(setJobs);
  }, []);
  return jobs;
}

export function QueuePanel({ limit }: { limit?: number }) {
  const jobs = useJobs();
  const shown = limit ? jobs.slice(0, limit) : jobs;

  if (jobs.length === 0) {
    return (
      <div className="empty">
        No jobs yet. Processing jobs you start appear here with live progress, cancel
        and retry.
      </div>
    );
  }

  return (
    <div className="grid" style={{ gap: "var(--sp-2)" }}>
      <div className="row">
        <span className="muted small">{jobs.length} job(s)</span>
        <div className="spacer" />
        <button className="btn btn-sm btn-ghost" onClick={() => clearFinishedJobs()}>
          Clear finished
        </button>
      </div>
      {shown.map((job) => {
        const tool = getTool(job.toolId);
        const running = job.state === "running" || job.state === "queued";
        return (
          <div className="job-row" key={job.id}>
            <div className="jr-main">
              <div className="jr-title">{job.title}</div>
              <div className="jr-detail">
                {tool?.name ?? job.toolId}
                {job.detail ? ` · ${job.detail}` : ""}
                {job.state === "running" ? ` · ${job.progress}%` : ""}
                {job.error ? ` · ${job.error}` : ""}
              </div>
              {running && (
                <div className="progress">
                  <i style={{ width: `${Math.max(2, job.progress)}%` }} />
                </div>
              )}
            </div>
            <span
              className={`pill ${
                job.state === "completed"
                  ? "pill-ok"
                  : job.state === "failed"
                    ? "pill-err"
                    : job.state === "cancelled"
                      ? "pill-warn"
                      : "pill-info"
              }`}
            >
              {job.state}
            </span>
            {job.state === "completed" && job.resultUrl && (
              <a className="btn btn-sm" href={job.resultUrl} download={job.resultName}>
                <Dl size={13} /> Save
              </a>
            )}
            {running && (
              <button
                className="btn btn-icon btn-sm btn-ghost"
                onClick={() => cancelJob(job.id)}
                aria-label="Cancel job"
              >
                <PauseIcon size={14} />
              </button>
            )}
            {(job.state === "failed" || job.state === "cancelled") && (
              <button
                className="btn btn-icon btn-sm btn-ghost"
                onClick={() => retryJob(job.id)}
                aria-label="Retry job"
              >
                <RotateCcw size={14} />
              </button>
            )}
            <button
              className="btn btn-icon btn-sm btn-ghost"
              onClick={() => removeJob(job.id)}
              aria-label="Remove job"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
      {limit !== undefined && jobs.length > limit && (
        <Link className="btn btn-ghost" to="/queue">
          View all {jobs.length} jobs →
        </Link>
      )}
    </div>
  );
}

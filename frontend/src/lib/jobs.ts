import type { ProcessingJob } from "../types";
import { getTool } from "../registry/tools";
import { pushHistory } from "./storage";

/**
 * Client-side processing job registry.
 *
 * Real pipelines register a `run` function; the queue drives it, tracks
 * progress, supports cancellation via AbortSignal and records history.
 * There is no simulated progress — jobs without a runner are rejected.
 */

export type JobRunner = (
  job: ProcessingJob,
  ctx: {
    signal: AbortSignal;
    onProgress: (pct: number, detail?: string) => void;
  },
) => Promise<{ resultUrl?: string; resultName?: string }>;

const runners = new Map<string, JobRunner>();
const controllers = new Map<string, AbortCounter>();

interface AbortCounter {
  controller: AbortController;
}

export function registerRunner(toolId: string, run: JobRunner): void {
  runners.set(toolId, run);
}

export function hasRunner(toolId: string): boolean {
  return runners.has(toolId);
}

type Listener = (jobs: ProcessingJob[]) => void;
const listeners = new Set<Listener>();
let jobs: ProcessingJob[] = [];

function emit() {
  const snap = [...jobs];
  listeners.forEach((l) => l(snap));
}

export function subscribeJobs(fn: Listener): () => void {
  listeners.add(fn);
  fn(jobs);
  return () => listeners.delete(fn);
}

export function getJobs(): ProcessingJob[] {
  return jobs;
}

export function enqueue(toolId: string, title: string, detail?: string): ProcessingJob {
  const job: ProcessingJob = {
    id: crypto.randomUUID(),
    toolId,
    title,
    detail,
    state: "queued",
    progress: 0,
    startedAt: Date.now(),
  };
  jobs = [job, ...jobs];
  emit();
  void runNext(job.id);
  return job;
}

async function runNext(jobId: string): Promise<void> {
  const job = jobs.find((j) => j.id === jobId);
  if (!job) return;
  const runner = runners.get(job.toolId);
  if (!runner) {
    patch(jobId, {
      state: "failed",
      error: `No implementation is registered for “${getTool(job.toolId)?.name ?? job.toolId}” in this session.`,
      finishedAt: Date.now(),
    });
    return;
  }
  const controller = new AbortController();
  controllers.set(jobId, { controller });
  patch(jobId, { state: "running", progress: 1, startedAt: Date.now() });

  try {
    const res = await runner(job, {
      signal: controller.signal,
      onProgress: (pct, detail) =>
        patch(jobId, {
          progress: Math.max(1, Math.min(99, Math.round(pct))),
          detail: detail ?? job.detail,
        }),
    });
    patch(jobId, {
      state: "completed",
      progress: 100,
      finishedAt: Date.now(),
      resultUrl: res.resultUrl,
      resultName: res.resultName,
    });
    pushHistory({
      toolId: job.toolId,
      toolName: getTool(job.toolId)?.name ?? job.toolId,
      fileName: job.title,
      outcome: "completed",
    });
  } catch (e) {
    const cancelled = controller.signal.aborted;
    patch(jobId, {
      state: cancelled ? "cancelled" : "failed",
      error: cancelled
        ? "Cancelled."
        : e instanceof Error
          ? e.message
          : "Processing failed.",
      finishedAt: Date.now(),
    });
    pushHistory({
      toolId: job.toolId,
      toolName: getTool(job.toolId)?.name ?? job.toolId,
      fileName: job.title,
      outcome: cancelled ? "cancelled" : "failed",
    });
  } finally {
    controllers.delete(jobId);
  }
}

export function cancelJob(id: string): void {
  controllers.get(id)?.controller.abort();
}

export function retryJob(id: string): void {
  const job = jobs.find((j) => j.id === id);
  if (!job || job.state === "running" || job.state === "queued") return;
  patch(id, { state: "queued", progress: 0, error: undefined, finishedAt: undefined });
  void runNext(id);
}

export function removeJob(id: string): void {
  cancelJob(id);
  jobs = jobs.filter((j) => j.id !== id);
  emit();
}

export function clearFinishedJobs(): void {
  jobs = jobs.filter((j) => j.state === "running" || j.state === "queued");
  emit();
}

function patch(id: string, p: Partial<ProcessingJob>): void {
  jobs = jobs.map((j) => (j.id === id ? { ...j, ...p } : j));
  emit();
}

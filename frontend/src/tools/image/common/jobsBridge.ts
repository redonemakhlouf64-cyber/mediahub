/**
 * Bridge between the image workspaces and the shared processing queue
 * (`lib/jobs`).
 *
 * The queue's `enqueue(toolId, title, detail)` carries no payload, so each
 * tool keeps a FIFO of pending work closures; `enqueueImageJob` pushes the
 * work first and the registered runner shifts it. `enqueue` invokes its
 * runner synchronously, so the pairing is exact even with several jobs in
 * flight.
 */

import { registerRunner, enqueue, type JobRunner } from "../../../lib/jobs";
import type { ProcessingJob } from "../../../types";

type WorkCtx = Parameters<JobRunner>[1];
type WorkResult = Awaited<ReturnType<JobRunner>>;

/** One unit of real processing for a queued job. */
export type ImageWork = (job: ProcessingJob, ctx: WorkCtx) => Promise<WorkResult>;

/** Every image tool id that ships a registered runner. */
export const IMAGE_TOOL_IDS = [
  "image-converter",
  "image-compressor",
  "filters",
  "color-palette",
  "aspect-converter",
  "duplicate-detector",
  "sticker-maker",
  "thumbnail-maker",
] as const;

const pending = new Map<string, ImageWork[]>();
const registered = new Set<string>();
/** Per-tool execution chain: one file in flight at a time keeps peak memory sane. */
const chains = new Map<string, Promise<unknown>>();

function withChain<T>(toolId: string, fn: () => Promise<T>): Promise<T> {
  const prev = chains.get(toolId) ?? Promise.resolve();
  const run = prev.then(fn, fn);
  chains.set(
    toolId,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

function ensureRunner(toolId: string): void {
  if (registered.has(toolId)) return;
  registered.add(toolId);
  registerRunner(toolId, async (job, ctx) => {
    const queue = pending.get(toolId);
    const work = queue && queue.shift();
    if (!work) {
      throw new Error(
        "This job's work data is no longer in memory (the page was reloaded or the job retried). Run it again from the workspace.",
      );
    }
    return withChain(toolId, () => work(job, ctx));
  });
}

/** Register all image runners at module load (ToolPage reports them). */
export function registerImageRunners(): void {
  for (const id of IMAGE_TOOL_IDS) ensureRunner(id);
}

/**
 * Queue real work for a tool: pushes the closure, then enqueues the job.
 * The returned job is also visible in the global Queue panel with live
 * progress, cancel/retry and a download link for `resultUrl`.
 */
export function enqueueImageJob(
  toolId: string,
  title: string,
  detail: string | undefined,
  work: ImageWork,
): ProcessingJob {
  ensureRunner(toolId);
  let queue = pending.get(toolId);
  if (!queue) {
    queue = [];
    pending.set(toolId, queue);
  }
  queue.push(work);
  try {
    return enqueue(toolId, title, detail);
  } catch (e) {
    queue.pop(); // never leak unpaired work if enqueue itself failed
    throw e;
  }
}

/** Convenience: fail fast when the user cancels between units of work. */
export function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new Error("Cancelled.");
}

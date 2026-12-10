import { enqueue } from "../../lib/jobs";
import type { ProcessingJob } from "../../types";

/**
 * Config bridge between tool components and the shared job queue.
 *
 * `enqueue` starts the registered runner immediately (before it returns),
 * so the runner first awaits one microtask — by then the enqueuing turn
 * has stored the config under the job id. Configs are kept for the session
 * so Queue-panel retries of failed jobs still find their input.
 */

const configs = new Map<string, unknown>();

/** Enqueue a job together with the input/options its runner needs. */
export function enqueueWithConfig<T>(
  toolId: string,
  title: string,
  detail: string | undefined,
  config: T,
): ProcessingJob {
  const job = enqueue(toolId, title, detail);
  configs.set(job.id, config);
  return job;
}

/** Read (and keep) the config for a job. Returns undefined when unknown. */
export async function takeConfig<T>(jobId: string): Promise<T | undefined> {
  await Promise.resolve(); // let the enqueuing turn register the config first
  return configs.get(jobId) as T | undefined;
}

/** Drop a config (used when a tool forgets its files on unmount). */
export function forgetConfig(jobId: string): void {
  configs.delete(jobId);
}

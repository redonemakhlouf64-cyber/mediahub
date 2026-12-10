import { describe, it, expect, beforeEach } from "vitest";
import {
  registerRunner,
  enqueue,
  subscribeJobs,
  cancelJob,
  retryJob,
  getJobs,
  hasRunner,
} from "../jobs";
import type { ProcessingJob } from "../../types";

function waitUntil(pred: () => boolean, timeout = 2000): Promise<void> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = () => {
      if (pred()) return resolve();
      if (Date.now() - t0 > timeout) return reject(new Error("timeout"));
      setTimeout(tick, 10);
    };
    tick();
  });
}

beforeEach(() => {
  // drain jobs between tests
  getJobs().forEach(() => undefined);
});

describe("processing job registry", () => {
  it("rejects jobs with no registered runner", async () => {
    const job = enqueue("video-converter", "nope.mp4");
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "failed");
    const done = getJobs().find((j) => j.id === job.id)!;
    expect(done.error).toMatch(/No implementation is registered/);
  });

  it("runs a registered runner to completion with real progress", async () => {
    registerRunner("test-tool", async (_job, ctx) => {
      ctx.onProgress(50, "halfway");
      ctx.onProgress(90);
      return { resultUrl: "blob:x", resultName: "out.bin" };
    });
    const job = enqueue("test-tool", "file.bin");
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "completed");
    const done = getJobs().find((j) => j.id === job.id)!;
    expect(done.progress).toBe(100);
    expect(done.resultName).toBe("out.bin");
    expect(hasRunner("test-tool")).toBe(true);
  });

  it("records failures with the thrown message", async () => {
    registerRunner("fail-tool", async () => {
      throw new Error("boom");
    });
    const job = enqueue("fail-tool", "x");
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "failed");
    expect(getJobs().find((j) => j.id === job.id)!.error).toBe("boom");
  });

  it("cancels a running job via AbortSignal", async () => {
    registerRunner("slow-tool", async (_job, ctx) => {
      await new Promise<void>((resolve, reject) => {
        const t = setTimeout(resolve, 5000);
        ctx.signal.addEventListener("abort", () => {
          clearTimeout(t);
          reject(new DOMException("aborted", "AbortError"));
        });
      });
      return {};
    });
    const job = enqueue("slow-tool", "slow");
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "running");
    cancelJob(job.id);
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "cancelled");
    expect(getJobs().find((j) => j.id === job.id)!.state).toBe("cancelled");
  });

  it("notifies subscribers", async () => {
    const seen: ProcessingJob[][] = [];
    const unsub = subscribeJobs((j) => seen.push(j));
    registerRunner("ok-tool", async () => ({ resultName: "a" }));
    const job = enqueue("ok-tool", "a");
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "completed");
    unsub();
    expect(seen.length).toBeGreaterThan(1);
  });

  it("retries failed jobs", async () => {
    let attempts = 0;
    registerRunner("retry-tool", async () => {
      attempts++;
      if (attempts === 1) throw new Error("first");
      return { resultName: "ok" };
    });
    const job = enqueue("retry-tool", "r");
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "failed");
    retryJob(job.id);
    await waitUntil(() => getJobs().find((j) => j.id === job.id)?.state === "completed");
    expect(attempts).toBe(2);
  });
});

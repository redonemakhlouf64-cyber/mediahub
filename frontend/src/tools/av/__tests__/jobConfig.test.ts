import { describe, it, expect } from "vitest";
import { enqueueWithConfig, takeConfig, forgetConfig } from "../jobConfig";
import { registerRunner, getJobs, retryJob } from "../../../lib/jobs";
import type { ProcessingJob } from "../../../types";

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

const stateOf = (id: string) => getJobs().find((j) => j.id === id)?.state;

describe("jobConfig bridge", () => {
  it("hands the config to a runner that starts before enqueue returns", async () => {
    const seen: Array<{ v: number } | undefined> = [];
    registerRunner("av-config-test", async (job: ProcessingJob) => {
      const cfg = await takeConfig<{ v: number }>(job.id);
      seen.push(cfg);
      return { resultName: "ok" };
    });
    const job = enqueueWithConfig("av-config-test", "title", "detail", { v: 42 });
    await waitUntil(() => stateOf(job.id) === "completed");
    expect(seen).toEqual([{ v: 42 }]);
    forgetConfig(job.id);
  });

  it("keeps the config available for queue retries", async () => {
    let runs = 0;
    registerRunner("av-config-retry", async (job: ProcessingJob) => {
      runs++;
      const cfg = await takeConfig<{ v: number }>(job.id);
      if (!cfg) throw new Error("config missing");
      if (runs === 1) throw new Error("first attempt fails");
      return { resultName: `ok-${cfg.v}` };
    });
    const job = enqueueWithConfig("av-config-retry", "t", undefined, { v: 7 });
    await waitUntil(() => stateOf(job.id) === "failed");
    retryJob(job.id);
    await waitUntil(() => stateOf(job.id) === "completed");
    const done = getJobs().find((j) => j.id === job.id)!;
    expect(done.resultName).toBe("ok-7");
    forgetConfig(job.id);
  });

  it("returns undefined for unknown jobs so runners fail honestly", async () => {
    expect(await takeConfig("definitely-not-a-job")).toBeUndefined();
  });
});

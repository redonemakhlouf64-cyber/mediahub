/**
 * Backend client: honest result classification (data / server error /
 * offline), correct endpoints and payload shape, plus the system-check
 * result summariser.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  backendBase,
  cancelJob,
  deleteJob,
  fetchHealth,
  fetchModels,
  listJobs,
  retryJob,
  submitJob,
  summarizeResult,
} from "../backend";

function jsonResponse(data: unknown, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data } as Response;
}

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("backendBase", () => {
  it("defaults to same-origin (browser-only mode)", () => {
    expect(backendBase()).toBe("");
  });

  it("reads the stored URL and strips trailing slashes", () => {
    localStorage.setItem("kaleido.v1.backendUrl", "  http://127.0.0.1:8400/  ");
    expect(backendBase()).toBe("http://127.0.0.1:8400");
  });
});

describe("request classification", () => {
  it("returns data on success", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ status: "ok", version: "0.1.0" })),
    );
    const r = await fetchHealth();
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.status).toBe("ok");
  });

  it("reports offline honestly when fetch cannot connect", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("ECONNREFUSED");
      }),
    );
    localStorage.setItem("kaleido.v1.backendUrl", "http://127.0.0.1:8400");
    const r = await fetchHealth();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.offline).toBe(true);
      expect(r.error).toContain("unreachable at http://127.0.0.1:8400");
    }
  });

  it("surfaces the server's own message for a rejected job (400)", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        jsonResponse({ detail: "No handler registered for tool “x” — nothing was queued." }, 400),
      ),
    );
    const r = await submitJob("x");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.offline).toBe(false);
      expect(r.error).toContain("No handler registered");
    }
  });

  it("treats an unparseable success body as a server problem, not offline", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => { throw new Error("bad"); } }) as unknown as Response),
    );
    const r = await fetchModels();
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.offline).toBe(false);
      expect(r.error).toContain("malformed");
    }
  });
});

describe("endpoints", () => {
  it("POSTs the tool payload as JSON to /api/jobs", async () => {
    const mock = vi.fn(async () => jsonResponse({ id: "abc", state: "queued" }));
    vi.stubGlobal("fetch", mock);
    const r = await submitJob("system-check", "manual probe");
    expect(r.ok).toBe(true);
    const [url, init] = mock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/jobs");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      tool: "system-check",
      detail: "manual probe",
    });
  });

  it("targets cancel / retry / delete endpoints", async () => {
    const mock = vi.fn(async () => jsonResponse({ id: "abc" }));
    vi.stubGlobal("fetch", mock);
    await cancelJob("abc");
    await retryJob("abc");
    await deleteJob("abc");
    const calls = mock.mock.calls as unknown as [string, RequestInit][];
    expect(calls.map(([u, i]) => `${i.method} ${u}`)).toEqual([
      "POST /api/jobs/abc/cancel",
      "POST /api/jobs/abc/retry",
      "DELETE /api/jobs/abc",
    ]);
  });

  it("passes the optional state filter when listing", async () => {
    const mock = vi.fn(async () => jsonResponse({ jobs: [] }));
    vi.stubGlobal("fetch", mock);
    const r = await listJobs("running");
    expect(r.ok).toBe(true);
    expect((mock.mock.calls[0] as unknown as [string])[0]).toBe("/api/jobs?state=running");
    await listJobs();
    expect((mock.mock.calls[1] as unknown as [string])[0]).toBe("/api/jobs");
  });
});

describe("summarizeResult", () => {
  it("summarises the real system-check fields", () => {
    const s = summarizeResult({
      python: "3.14.10",
      cpu_count: 8,
      ffmpeg: "/usr/bin/ffmpeg",
      gpu: { nvidia: false, name: null },
    });
    expect(s).toContain("Python 3.14.10");
    expect(s).toContain("8 cores");
    expect(s).toContain("ffmpeg ✓");
    expect(s).toContain("no NVIDIA GPU detected");
  });

  it("reports a missing ffmpeg honestly", () => {
    expect(summarizeResult({ python: "3.14", cpu_count: 4, ffmpeg: null })).toContain("ffmpeg ✗");
  });

  it("shows the real GPU name only when one exists", () => {
    expect(summarizeResult({ gpu: { nvidia: true, name: "RTX 4090" } })).toContain("RTX 4090");
  });

  it("returns null without a result", () => {
    expect(summarizeResult(null)).toBeNull();
  });
});

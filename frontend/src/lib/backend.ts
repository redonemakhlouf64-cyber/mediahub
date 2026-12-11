/**
 * Client for the optional self-hosted Kaleido backend
 * (health, model registry, job queue).
 *
 * Honest failure model: every call resolves to an `ApiResult` instead of
 * throwing — `offline: true` means the backend could not be reached at all,
 * otherwise `error` carries the server's own message (e.g. “No handler
 * registered for tool X”). No call ever invents a result.
 *
 * The base URL comes from Settings (`kaleido.v1.backendUrl`); empty means
 * same-origin (e.g. a Netlify proxy), which is the default browser-only
 * mode when nothing answers.
 */

export interface BackendJob {
  id: string;
  tool: string;
  detail: string;
  state: "queued" | "running" | "succeeded" | "failed" | "cancelled";
  progress: number;
  step: string;
  error: string | null;
  result: Record<string, unknown> | null;
  attempt: number;
  cancel_requested: boolean;
  created_at: number;
  updated_at: number;
}

export interface BackendModel {
  id: string;
  task: string;
  available: boolean;
  note: string;
}

export interface BackendHealth {
  status: string;
  version: string;
  uptime_seconds: number;
  ffmpeg: boolean;
  providers_available: number;
  providers_total: number;
}

export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; offline: boolean };

const TIMEOUT_MS = 8000;

/** Stored base URL with trailing slash normalised ("" = same-origin). */
export function backendBase(): string {
  try {
    return (localStorage.getItem("kaleido.v1.backendUrl") ?? "").trim().replace(/\/+$/, "");
  } catch {
    return "";
  }
}

async function request<T>(
  path: string,
  init?: { method?: "GET" | "POST" | "DELETE"; body?: unknown },
): Promise<ApiResult<T>> {
  const base = backendBase();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${base}${path}`, {
      method: init?.method ?? "GET",
      headers: { "Content-Type": "application/json" },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal,
    });
    if (!res.ok) {
      let detail = `Backend responded ${res.status}.`;
      try {
        const body = (await res.json()) as { detail?: unknown };
        if (body && typeof body.detail === "string" && body.detail) detail = body.detail;
      } catch {
        /* non-JSON error body — keep the status line */
      }
      return { ok: false, error: detail, offline: false };
    }
    try {
      return { ok: true, data: (await res.json()) as T };
    } catch {
      return { ok: false, error: "Backend returned a malformed response.", offline: false };
    }
  } catch {
    return {
      ok: false,
      error: base
        ? `Backend unreachable at ${base} — start it with \`python -m uvicorn app.main:app\`.`
        : "No backend answered this request — running in browser-only mode.",
      offline: true,
    };
  } finally {
    clearTimeout(timer);
  }
}

export function fetchHealth(): Promise<ApiResult<BackendHealth>> {
  return request<BackendHealth>("/api/health");
}

export function fetchModels(): Promise<ApiResult<{ models: BackendModel[] }>> {
  return request<{ models: BackendModel[] }>("/api/models");
}

export function listJobs(state?: BackendJob["state"]): Promise<ApiResult<{ jobs: BackendJob[] }>> {
  return request<{ jobs: BackendJob[] }>(state ? `/api/jobs?state=${state}` : "/api/jobs");
}

export function getJob(id: string): Promise<ApiResult<BackendJob>> {
  return request<BackendJob>(`/api/jobs/${id}`);
}

export function submitJob(
  tool: string,
  detail = "",
): Promise<ApiResult<BackendJob>> {
  return request<BackendJob>("/api/jobs", { method: "POST", body: { tool, detail } });
}

export function cancelJob(id: string): Promise<ApiResult<BackendJob>> {
  return request<BackendJob>(`/api/jobs/${id}/cancel`, { method: "POST" });
}

export function retryJob(id: string): Promise<ApiResult<BackendJob>> {
  return request<BackendJob>(`/api/jobs/${id}/retry`, { method: "POST" });
}

export function deleteJob(id: string): Promise<ApiResult<{ deleted: string }>> {
  return request<{ deleted: string }>(`/api/jobs/${id}`, { method: "DELETE" });
}

/** One-line human summary of a succeeded system-check result (honest fields). */
export function summarizeResult(result: Record<string, unknown> | null): string | null {
  if (!result) return null;
  const parts: string[] = [];
  if (typeof result.python === "string") parts.push(`Python ${result.python}`);
  if (typeof result.cpu_count === "number") parts.push(`${result.cpu_count} cores`);
  if (typeof result.ffmpeg === "string") parts.push("ffmpeg ✓");
  else if (result.ffmpeg === null) parts.push("ffmpeg ✗");
  const gpu = result.gpu as { name?: string | null } | undefined;
  parts.push(gpu?.name ? `GPU: ${gpu.name}` : "no NVIDIA GPU detected");
  return parts.join(" · ");
}

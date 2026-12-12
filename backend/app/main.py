"""Kaleido Studio backend — FastAPI entrypoint.

Endpoints:
  GET    /api/health          liveness + component availability
  GET    /api/capabilities    providers, ffmpeg, hardware detection
  GET    /api/models          honest model availability (real detection)
  GET    /api/download/providers truthful per-provider status listing
  POST   /api/download/resolve URL → provider detection + format listing
  POST   /api/jobs            submit a job to the in-memory queue
  GET    /api/jobs            list queued/running/finished jobs
  GET    /api/jobs/{id}       poll progress / result / error
  POST   /api/jobs/{id}/cancel  cooperative cancel
  POST   /api/jobs/{id}/retry   requeue a failed/cancelled job
  DELETE /api/jobs/{id}       remove a finished job
"""

from __future__ import annotations

import shutil
import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .config import settings
from .jobs import (
    STATES,
    JobStateError,
    JOBS,
    UnknownTool,
    detect_models,
)
from .providers.base import ProviderUnavailable
from .providers.registry import PROVIDERS, REGISTRY_ERRORS, provider_statuses, resolve

APP_START = time.time()
VERSION = "0.1.0"

app = FastAPI(title="Kaleido Studio Backend", version=VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["*"],
)


# ------------------------------------------------------------------ rate limit
class RateLimiter:
    """Simple in-memory sliding-window limiter (per client IP)."""

    def __init__(self, per_minute: int) -> None:
        self.per_minute = per_minute
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        window = self._hits[key]
        while window and now - window[0] > 60.0:
            window.popleft()
        if len(window) >= self.per_minute:
            raise HTTPException(status_code=429, detail="Rate limit exceeded.")
        window.append(now)


limiter = RateLimiter(settings.rate_limit_per_minute)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


# -------------------------------------------------------------------- endpoints
class ResolveRequest(BaseModel):
    url: str = Field(min_length=1, max_length=4096)


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "version": VERSION,
        "uptime_seconds": round(time.time() - APP_START, 1),
        "ffmpeg": shutil.which("ffmpeg") is not None,
        "providers_available": sum(1 for p in PROVIDERS if p.available),
        "providers_total": len(PROVIDERS),
        # a module that failed to import is recorded, never hidden
        "provider_errors": list(REGISTRY_ERRORS),
    }


@app.get("/api/capabilities")
def capabilities(request: Request) -> dict:
    limiter.check(client_ip(request))
    ffmpeg = shutil.which("ffmpeg")
    nvidia = shutil.which("nvidia-smi")
    gpu_name = None
    if nvidia and shutil.which("nvidia-smi"):
        try:
            import subprocess

            out = subprocess.run(
                ["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"],
                capture_output=True,
                text=True,
                timeout=5,
                check=False,
            )
            if out.returncode == 0 and out.stdout.strip():
                gpu_name = out.stdout.strip().splitlines()[0]
        except Exception:
            gpu_name = None
    return {
        "providers": [
            {
                "id": p.id,
                "name": p.name,
                "available": p.available,
                "status": p.status,
                "note": p.note,
                "official": p.official,
            }
            for p in PROVIDERS
        ],
        "ffmpeg": {"present": ffmpeg is not None, "path": ffmpeg},
        "gpu": {"nvidia": nvidia is not None, "name": gpu_name},
        "limits": {
            "max_download_bytes": settings.max_download_bytes,
            "resolve_timeout_seconds": settings.resolve_timeout_seconds,
            "rate_limit_per_minute": settings.rate_limit_per_minute,
        },
    }


@app.get("/api/download/providers")
def download_providers() -> dict:
    """Truthful status for every provider module (one broken module cannot
    appear here as anything but an honest status or a recorded error)."""
    return {"providers": provider_statuses(), "errors": list(REGISTRY_ERRORS)}


@app.post("/api/download/resolve")
def download_resolve(req: ResolveRequest, request: Request) -> dict:
    limiter.check(client_ip(request))
    try:
        media = resolve(req.url)
    except ProviderUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:  # pragma: no cover - defensive
        raise HTTPException(status_code=400, detail=f"Resolution failed: {exc}") from exc
    return {
        "source": media.source,
        "title": media.title,
        "page_url": media.page_url,
        "thumbnail": media.thumbnail,
        "duration_seconds": media.duration_seconds,
        "note": media.note,
        "formats": [
            {
                "format_id": f.format_id,
                "ext": f.ext,
                "quality": f.quality,
                "url": f.url,
                "filesize_bytes": f.filesize_bytes,
                "has_audio": f.has_audio,
                "has_video": f.has_video,
            }
            for f in media.formats
        ],
    }


# ------------------------------------------------------------------ job queue
class SubmitJobRequest(BaseModel):
    tool: str = Field(min_length=1, max_length=64)
    detail: str = Field(default="", max_length=500)


def _job_or_404(job_id: str):
    job = JOBS.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail=f"Job “{job_id}” does not exist.")
    return job


@app.get("/api/models")
def models(request: Request) -> dict:
    """Model registry with availability detected on this host — no claims
    are made about hardware or models that are not actually present."""
    limiter.check(client_ip(request))
    return {"models": detect_models()}


@app.post("/api/jobs")
def submit_job(req: SubmitJobRequest, request: Request) -> dict:
    limiter.check(client_ip(request))
    try:
        job = JOBS.submit(req.tool, req.detail)
    except UnknownTool as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return job.to_dict()


@app.get("/api/jobs")
def list_jobs(request: Request, state: str | None = None) -> dict:
    limiter.check(client_ip(request))
    if state is not None and state not in STATES:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown state “{state}” — use one of: {', '.join(STATES)}.",
        )
    return {"jobs": [j.to_dict() for j in JOBS.list(state)]}


@app.get("/api/jobs/{job_id}")
def get_job(job_id: str, request: Request) -> dict:
    limiter.check(client_ip(request))
    return _job_or_404(job_id).to_dict()


@app.post("/api/jobs/{job_id}/cancel")
def cancel_job(job_id: str, request: Request) -> dict:
    limiter.check(client_ip(request))
    _job_or_404(job_id)
    try:
        return JOBS.cancel(job_id).to_dict()
    except JobStateError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.post("/api/jobs/{job_id}/retry")
def retry_job(job_id: str, request: Request) -> dict:
    limiter.check(client_ip(request))
    _job_or_404(job_id)
    try:
        return JOBS.retry(job_id).to_dict()
    except JobStateError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: str, request: Request) -> dict:
    limiter.check(client_ip(request))
    _job_or_404(job_id)
    try:
        JOBS.delete(job_id)
    except JobStateError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
    return {"deleted": job_id}

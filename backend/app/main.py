"""Kaleido Studio backend — FastAPI entrypoint.

Endpoints are read-only inspection endpoints in Phase 1/2:
  GET  /api/health          liveness + component availability
  GET  /api/capabilities    providers, ffmpeg, hardware detection
  POST /api/download/resolve URL → provider detection + format listing

Long-running job endpoints arrive with the processing queue (Phase 2+).
"""

from __future__ import annotations

import shutil
import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .config import settings
from .providers.base import ProviderUnavailable
from .providers.registry import PROVIDERS, resolve

APP_START = time.time()
VERSION = "0.1.0"

app = FastAPI(title="Kaleido Studio Backend", version=VERSION)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_methods=["GET", "POST"],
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
            {"id": p.id, "name": p.name, "available": p.available} for p in PROVIDERS
        ],
        "ffmpeg": {"present": ffmpeg is not None, "path": ffmpeg},
        "gpu": {"nvidia": nvidia is not None, "name": gpu_name},
        "limits": {
            "max_download_bytes": settings.max_download_bytes,
            "resolve_timeout_seconds": settings.resolve_timeout_seconds,
            "rate_limit_per_minute": settings.rate_limit_per_minute,
        },
    }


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

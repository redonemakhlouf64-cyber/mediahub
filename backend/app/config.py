"""Environment-driven configuration. No secrets live in the repository."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path


def _int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def _bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    host: str = os.environ.get("KALEIDO_HOST", "127.0.0.1")
    port: int = _int("KALEIDO_PORT", 8400)

    # Storage
    temp_dir: Path = field(
        default_factory=lambda: Path(
            os.environ.get("KALEIDO_TEMP_DIR", Path.home() / ".kaleido" / "tmp")
        )
    )
    temp_ttl_seconds: int = _int("KALEIDO_TEMP_TTL", 1800)

    # Limits
    max_upload_bytes: int = _int("KALEIDO_MAX_UPLOAD", 2 * 1024**3)
    max_download_bytes: int = _int("KALEIDO_MAX_DOWNLOAD", 4 * 1024**3)
    resolve_timeout_seconds: int = _int("KALEIDO_RESOLVE_TIMEOUT", 20)
    rate_limit_per_minute: int = _int("KALEIDO_RATE_LIMIT", 60)

    # Security
    allow_private_urls: bool = _bool("KALEIDO_ALLOW_PRIVATE_URLS", False)
    cors_origins: tuple[str, ...] = tuple(
        o.strip()
        for o in os.environ.get("KALEIDO_CORS", "http://localhost:5180").split(",")
        if o.strip()
    )

    # Jobs
    max_queue_depth: int = _int("KALEIDO_MAX_QUEUE", 20)


settings = Settings()

"""Download provider architecture.

Each source is an independent provider implementing `resolve()`. A provider
that cannot work right now must raise `ProviderUnavailable` — the API then
reports the source as unavailable instead of faking a result.

Providers must only support public content the user is entitled to access.
No authentication bypass, no DRM circumvention, no private content.
"""

from __future__ import annotations

import abc
from dataclasses import dataclass, field


class ProviderUnavailable(RuntimeError):
    """The source cannot serve requests right now (by design or upstream change)."""


@dataclass(frozen=True)
class MediaFormat:
    format_id: str
    ext: str
    quality: str
    url: str | None = None  # None when the backend must proxy the transfer
    filesize_bytes: int | None = None
    has_audio: bool = True
    has_video: bool = True


@dataclass(frozen=True)
class ResolvedMedia:
    source: str
    title: str
    page_url: str
    thumbnail: str | None = None
    duration_seconds: float | None = None
    formats: list[MediaFormat] = field(default_factory=list)
    note: str | None = None


class Provider(abc.ABC):
    """Base class for a download source."""

    id: str = "abstract"
    name: str = "Abstract"
    #: False → the API reports this source as needing the backend/extractor.
    available: bool = False

    @abc.abstractmethod
    def matches(self, url: str) -> bool:
        """Return True when this provider owns the URL."""

    @abc.abstractmethod
    def resolve(self, url: str) -> ResolvedMedia:
        """Inspect the URL and list available formats. May raise ProviderUnavailable."""


class DirectProvider(Provider):
    """Direct links to media files (mp4, mp3, images…). Always available."""

    id = "direct"
    name = "Direct media URL"
    available = True

    _EXTS = (
        ".mp4", ".webm", ".mkv", ".mov", ".m4v", ".avi",
        ".mp3", ".wav", ".ogg", ".oga", ".flac", ".m4a", ".aac",
        ".jpg", ".jpeg", ".png", ".webp", ".gif", ".avif", ".pdf",
    )

    def matches(self, url: str) -> bool:
        path = url.lower().split("?", 1)[0].split("#", 1)[0]
        return any(path.endswith(ext) for ext in self._EXTS)

    def resolve(self, url: str) -> ResolvedMedia:
        from ..security.urls import validate_url

        validate_url(url)  # SSRF defence before any network I/O
        from urllib.parse import unquote, urlparse

        path = unquote(urlparse(url).path)
        name = path.rsplit("/", 1)[-1] or "download"
        ext = name.rsplit(".", 1)[-1].lower() if "." in name else "bin"
        return ResolvedMedia(
            source=self.id,
            title=name,
            page_url=url,
            formats=[
                MediaFormat(
                    format_id="direct",
                    ext=ext,
                    quality="as-published",
                    url=url,
                )
            ],
            note="Direct file URL — downloaded as published by the host.",
        )

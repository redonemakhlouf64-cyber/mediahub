"""Internet Archive — public metadata API, fully implemented."""

from __future__ import annotations

import re
from urllib.parse import urlparse

import httpx

from ..config import settings
from ..security.urls import validate_url
from .base import (
    STATUS_AVAILABLE,
    MediaFormat,
    Provider,
    ProviderUnavailable,
    ResolvedMedia,
)


class ArchiveProvider(Provider):
    """Internet Archive items via the public metadata API.

    Verified: archive.org serves `Access-Control-Allow-Origin: *` on both
    metadata and download endpoints, so the whole flow works browser-side
    without a backend — honest `available`."""

    id = "archive"
    name = "Public Media Archives"
    status = STATUS_AVAILABLE
    note = (
        "Public archive items: file lists come from archive.org's public "
        "metadata API and files download directly in the browser."
    )
    official = "https://archive.org"

    _HOST = re.compile(r"(^|\.)archive\.org$")
    _IDENT = re.compile(r"[A-Za-z0-9._-]{1,200}")

    def matches(self, url: str) -> bool:
        try:
            host = (urlparse(url).hostname or "").lower()
        except ValueError:
            return False
        return bool(self._HOST.search(host))

    def resolve(self, url: str) -> ResolvedMedia:
        validate_url(url)
        parsed = urlparse(url)
        parts = [p for p in parsed.path.split("/") if p]
        # Accept /details/<identifier> and /download/<identifier>/<file>
        if not parts or parts[0] not in {"details", "download", "stream"} or len(parts) < 2:
            raise ProviderUnavailable("Not an Internet Archive item URL.")
        identifier = parts[1]
        if not self._IDENT.fullmatch(identifier):
            raise ProviderUnavailable("Malformed archive identifier.")
        meta_url = f"https://archive.org/metadata/{identifier}"
        try:
            resp = httpx.get(
                meta_url,
                timeout=settings.resolve_timeout_seconds,
                follow_redirects=True,
                headers={"User-Agent": "KaleidoStudio/0.1 (+self-hosted)"},
            )
        except httpx.HTTPError as exc:
            raise ProviderUnavailable(f"Archive metadata request failed: {exc}") from exc
        if resp.status_code != 200:
            raise ProviderUnavailable(f"Archive metadata returned {resp.status_code}.")
        data = resp.json()
        files = data.get("files") or []
        title = data.get("metadata", {}).get("title") or identifier
        duration = data.get("metadata", {}).get("length")
        try:
            duration_f = float(duration) if duration is not None else None
        except (TypeError, ValueError):
            duration_f = None

        formats: list[MediaFormat] = []
        for f in files:
            name = str(f.get("name", ""))
            fmt = str(f.get("format", ""))
            size = f.get("size")
            try:
                size_i = int(size) if size is not None else None
            except (TypeError, ValueError):
                size_i = None
            url_f = f"https://archive.org/download/{identifier}/{name}"
            formats.append(
                MediaFormat(
                    format_id=f"{fmt or 'file'}:{name}",
                    ext=name.rsplit(".", 1)[-1].lower() if "." in name else "bin",
                    quality=fmt or "file",
                    url=url_f,
                    filesize_bytes=size_i,
                    has_audio=any(k in fmt.lower() for k in ("audio", "mp3", "vbr mp3", "ogg")),
                    has_video=any(k in fmt.lower() for k in ("video", "mpeg4", "h.264")),
                )
            )
        if not formats:
            raise ProviderUnavailable("Item has no files.")
        return ResolvedMedia(
            source=self.id,
            title=str(title),
            page_url=url,
            thumbnail=(
                f"https://archive.org/services/img/{identifier}"
                if data.get("metadata")
                else None
            ),
            duration_seconds=duration_f,
            formats=formats,
            note="Public archive item — files listed as published by the archive.",
        )

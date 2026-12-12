"""Direct media URLs (mp4, mp3, images, pdf…) — browser-native download."""

from __future__ import annotations

from .base import (
    STATUS_LIMITED,
    MediaFormat,
    Provider,
    ResolvedMedia,
)


class DirectProvider(Provider):
    """Direct links to media files. Resolve always works; the transfer is a
    browser-native fetch, so hosts that block cross-origin reads (CORS) fail
    with an honest explanation — hence `limited`, not `available`."""

    id = "direct"
    name = "Direct media URL"
    status = STATUS_LIMITED
    note = (
        "Downloads in the browser with progress. Works when the host allows "
        "cross-origin reads (CORS); blocked hosts fail with a clear explanation."
    )
    official = None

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
        from urllib.parse import unquote, urlparse

        validate_url(url)  # SSRF defence before any network I/O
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

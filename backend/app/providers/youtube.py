"""YouTube provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class YouTubeProvider(ExtractorProvider):
    id = "youtube"
    name = "YouTube"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public videos and audio need the optional extractor backend. Private, age-gated and live content are never processed."
    )
    official = "https://www.youtube.com"
    _host = r"(^|\.)youtube\.com$|(^|\.)youtu\.be$"

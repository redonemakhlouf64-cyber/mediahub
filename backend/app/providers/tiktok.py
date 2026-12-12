"""TikTok provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class TikTokProvider(ExtractorProvider):
    id = "tiktok"
    name = "TikTok"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public videos need the optional extractor backend. Private and direct-message content is never processed."
    )
    official = "https://www.tiktok.com"
    _host = r"(^|\.)tiktok\.com$|(^|\.)vm\.tiktok\.com$"

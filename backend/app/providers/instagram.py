"""Instagram provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class InstagramProvider(ExtractorProvider):
    id = "instagram"
    name = "Instagram"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public posts, reels and stories need the optional extractor backend. Private accounts are never processed."
    )
    official = "https://www.instagram.com"
    _host = r"(^|\.)instagram\.com$"

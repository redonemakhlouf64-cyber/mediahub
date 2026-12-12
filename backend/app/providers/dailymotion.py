"""Dailymotion provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class DailymotionProvider(ExtractorProvider):
    id = "dailymotion"
    name = "Dailymotion"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public videos need the optional extractor backend."
    )
    official = "https://www.dailymotion.com"
    _host = r"(^|\.)dailymotion\.com$|(^|\.)dai\.ly$"

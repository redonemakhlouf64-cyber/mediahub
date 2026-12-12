"""Pinterest provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class PinterestProvider(ExtractorProvider):
    id = "pinterest"
    name = "Pinterest"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public image and video pins need the optional extractor backend. Boards, stories and authenticated content are out of scope."
    )
    official = "https://www.pinterest.com"
    _host = r"(^|\.)pinterest\.[a-z.]+$|(^|\.)pin\.it$"

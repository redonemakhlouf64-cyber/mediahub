"""Facebook provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class FacebookProvider(ExtractorProvider):
    id = "facebook"
    name = "Facebook"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public videos need the optional extractor backend. Friends-only posts and private groups are never processed."
    )
    official = "https://www.facebook.com"
    _host = r"(^|\.)facebook\.com$|(^|\.)fb\.watch$"

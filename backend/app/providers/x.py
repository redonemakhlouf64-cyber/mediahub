"""X / Twitter provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class XProvider(ExtractorProvider):
    id = "x"
    name = "X / Twitter"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public posts need the optional extractor backend. X heavily restricts unauthenticated access, so support stays limited to plain public posts."
    )
    official = "https://x.com"
    _host = r"(^|\.)twitter\.com$|(^|\.)x\.com$|(^|\.)t\.co$"

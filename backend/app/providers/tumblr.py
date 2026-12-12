"""Tumblr provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class TumblrProvider(ExtractorProvider):
    id = "tumblr"
    name = "Tumblr"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public posts need the optional extractor backend."
    )
    official = "https://www.tumblr.com"
    _host = r"(^|\.)tumblr\.com$"

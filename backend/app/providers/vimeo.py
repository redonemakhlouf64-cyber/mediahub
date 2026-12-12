"""Vimeo provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class VimeoProvider(ExtractorProvider):
    id = "vimeo"
    name = "Vimeo"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public videos need the optional extractor backend. Password-protected and private videos are never processed."
    )
    official = "https://vimeo.com"
    _host = r"(^|\.)vimeo\.com$"

"""Threads provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_UNSUPPORTED, ExtractorProvider


class ThreadsProvider(ExtractorProvider):
    id = "threads"
    name = "Threads"
    status = STATUS_UNSUPPORTED
    note = (
        "No reliable, permitted extractor exists for Threads in this build. Open the official app or share the post's media link from there."
    )
    official = "https://www.threads.net"
    _host = r"(^|\.)threads\.net$"

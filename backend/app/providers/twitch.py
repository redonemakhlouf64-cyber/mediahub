"""Twitch provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class TwitchProvider(ExtractorProvider):
    id = "twitch"
    name = "Twitch"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public VODs and clips need the optional extractor backend. Subscriber-only streams are never processed."
    )
    official = "https://www.twitch.tv"
    _host = r"(^|\.)twitch\.tv$"

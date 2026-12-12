"""SoundCloud provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class SoundCloudProvider(ExtractorProvider):
    id = "soundcloud"
    name = "SoundCloud"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public tracks need the optional extractor backend. Private tracks are never processed."
    )
    official = "https://soundcloud.com"
    _host = r"(^|\.)soundcloud\.com$"

"""Reddit provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_BACKEND_REQUIRED, ExtractorProvider


class RedditProvider(ExtractorProvider):
    id = "reddit"
    name = "Reddit"
    status = STATUS_BACKEND_REQUIRED
    note = (
        "Public posts with hosted media need the optional extractor backend. Private subreddits are never processed."
    )
    official = "https://www.reddit.com"
    _host = r"(^|\.)reddit\.com$|(^|\.)redd\.it$"

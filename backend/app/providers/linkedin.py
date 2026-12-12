"""LinkedIn provider — independent module so one broken source cannot
break the rest of the Downloader registry."""

from __future__ import annotations

from .base import STATUS_AUTH_REQUIRED, ExtractorProvider


class LinkedInProvider(ExtractorProvider):
    id = "linkedin"
    name = "LinkedIn"
    status = STATUS_AUTH_REQUIRED
    note = (
        "LinkedIn content requires a logged-in session and this app never bypasses authentication. Use LinkedIn's own save/export features."
    )
    official = "https://www.linkedin.com"
    _host = r"(^|\.)linkedin\.com$|(^|\.)lnkd\.in$"

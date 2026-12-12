"""Download provider architecture.

Each source is an independent provider module implementing `resolve()`. A
provider that cannot work right now must raise `ProviderUnavailable` — the
API then reports the source as unavailable instead of faking a result.

Provider statuses come from one truthful vocabulary (mirrored by the
frontend provider registry):

    available          — works end-to-end in this build right now
    limited            — works conditionally (scope or host limitations)
    backend_required   — needs the optional server-side extractor to run
    temp_unavailable   — disabled after an upstream change until verified
    unsupported        — no reliable, permitted way to process it
    auth_required      — content needs a login; authentication is never bypassed

Providers must only support public content the user is entitled to access.
No authentication bypass, no DRM, no private content, no anti-bot circumvention.
"""

from __future__ import annotations

import abc
from dataclasses import dataclass, field

# --------------------------------------------------------------------- status

STATUS_AVAILABLE = "available"
STATUS_LIMITED = "limited"
STATUS_BACKEND_REQUIRED = "backend_required"
STATUS_TEMP_UNAVAILABLE = "temp_unavailable"
STATUS_UNSUPPORTED = "unsupported"
STATUS_AUTH_REQUIRED = "auth_required"

ALL_STATUSES: tuple[str, ...] = (
    STATUS_AVAILABLE,
    STATUS_LIMITED,
    STATUS_BACKEND_REQUIRED,
    STATUS_TEMP_UNAVAILABLE,
    STATUS_UNSUPPORTED,
    STATUS_AUTH_REQUIRED,
)


class ProviderUnavailable(RuntimeError):
    """The source cannot serve requests right now (by design or upstream change)."""


@dataclass(frozen=True)
class MediaFormat:
    format_id: str
    ext: str
    quality: str
    url: str | None = None  # None when the backend must proxy the transfer
    filesize_bytes: int | None = None
    has_audio: bool = True
    has_video: bool = True


@dataclass(frozen=True)
class ResolvedMedia:
    source: str
    title: str
    page_url: str
    thumbnail: str | None = None
    duration_seconds: float | None = None
    formats: list[MediaFormat] = field(default_factory=list)
    note: str | None = None


class Provider(abc.ABC):
    """Base class for a download source."""

    id: str = "abstract"
    name: str = "Abstract"
    #: One of ALL_STATUSES — the single source of truth for UI + API.
    status: str = STATUS_BACKEND_REQUIRED
    #: Short honest explanation shown next to the status.
    note: str = ""
    #: Official service link offered when we cannot process the URL.
    official: str | None = None

    @property
    def available(self) -> bool:
        """True when this provider can serve requests right now."""
        return self.status in (STATUS_AVAILABLE, STATUS_LIMITED)

    @abc.abstractmethod
    def matches(self, url: str) -> bool:
        """Return True when this provider owns the URL."""

    @abc.abstractmethod
    def resolve(self, url: str) -> ResolvedMedia:
        """Inspect the URL and list available formats. May raise ProviderUnavailable."""


class ExtractorProvider(Provider):
    """Base for sources that need the optional server-side extractor stack.

    The status stays `backend_required` until the extraction pipeline is
    actually wired in — installing a package never makes us claim a feature
    that is not implemented.
    """

    status = STATUS_BACKEND_REQUIRED
    _host = r"example\.invalid"

    def __init__(self) -> None:
        import re

        self._matches_re = re.compile(self._host)

    def matches(self, url: str) -> bool:
        from urllib.parse import urlparse

        try:
            host = (urlparse(url).hostname or "").lower()
        except ValueError:
            return False
        return bool(self._matches_re.search(host))

    def resolve(self, url: str) -> ResolvedMedia:
        from ..security.urls import validate_url

        validate_url(url)  # SSRF defence even for the honest-failure path
        raise ProviderUnavailable(self.unavailable_message())

    def unavailable_message(self) -> str:
        """Truthful failure text for the current status."""
        if self.status == STATUS_AUTH_REQUIRED:
            return (
                f"{self.name} content requires an authenticated session; "
                "Kaleido Studio never bypasses login walls. Use the official "
                "service instead."
            )
        if self.status == STATUS_UNSUPPORTED:
            return (
                f"{self.name} has no reliable, permitted extractor in this build; "
                "use the official service instead."
            )
        if self.status == STATUS_TEMP_UNAVAILABLE:
            return (
                f"{self.name} is temporarily unavailable after an upstream change "
                "and stays disabled until it can be verified again."
            )
        return (
            f"{self.name} extractor is not installed in this backend. "
            "Install the optional extractor stack to enable it."
        )

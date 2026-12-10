"""Provider registry: URL → owning provider.

Platform extractors ship as *registered but unavailable* until the optional
extractor stack (yt-dlp based) is installed — they report honestly instead
of pretending. The Internet Archive provider is fully implemented against
the public metadata API.
"""

from __future__ import annotations

import re
from typing import Callable
from urllib.parse import urlparse

import httpx

from ..config import settings
from ..security.urls import InvalidURLError, validate_url
from .base import (
    DirectProvider,
    MediaFormat,
    Provider,
    ProviderUnavailable,
    ResolvedMedia,
)


def _host_matches(*patterns: str) -> Callable[[str], bool]:
    compiled = [re.compile(p) for p in patterns]

    def matches(url: str) -> bool:
        try:
            host = (urlparse(url).hostname or "").lower()
        except ValueError:
            return False
        return any(p.search(host) for p in compiled)

    return matches


class _ExtractorProvider(Provider):
    """Base for sources that need the optional extractor stack.

    `available` flips to True only when an extractor runtime is detected
    (Phase 2: yt-dlp installed in the backend environment).
    """

    available = False
    _host = r"example\.invalid"

    def __init__(self) -> None:
        self._matches = _host_matches(self._host)

    def matches(self, url: str) -> bool:
        return self._matches(url)

    def resolve(self, url: str) -> ResolvedMedia:
        validate_url(url)
        raise ProviderUnavailable(
            f"{self.name} extractor is not installed in this backend. "
            "Install the optional extractor stack to enable it."
        )


class YouTubeProvider(_ExtractorProvider):
    id, name, _host = "youtube", "YouTube", r"(^|\.)youtube\.com$|(^|\.)youtu\.be$"


class TikTokProvider(_ExtractorProvider):
    id, name, _host = "tiktok", "TikTok", r"(^|\.)tiktok\.com$"


class InstagramProvider(_ExtractorProvider):
    id, name, _host = "instagram", "Instagram", r"(^|\.)instagram\.com$"


class FacebookProvider(_ExtractorProvider):
    id, name, _host = "facebook", "Facebook", r"(^|\.)facebook\.com$|(^|\.)fb\.watch$"


class RedditProvider(_ExtractorProvider):
    id, name, _host = "reddit", "Reddit", r"(^|\.)reddit\.com$|(^|\.)redd\.it$"


class XProvider(_ExtractorProvider):
    id, name, _host = "x", "X / Twitter", r"(^|\.)twitter\.com$|(^|\.)x\.com$"


class PinterestProvider(_ExtractorProvider):
    id, name, _host = "pinterest", "Pinterest", r"(^|\.)pinterest\.[a-z.]+$|(^|\.)pin\.it$"


class VimeoProvider(_ExtractorProvider):
    id, name, _host = "vimeo", "Vimeo", r"(^|\.)vimeo\.com$"


class DailymotionProvider(_ExtractorProvider):
    id, name, _host = "dailymotion", "Dailymotion", r"(^|\.)dailymotion\.com$|(^|\.)dai\.ly$"


class TwitchProvider(_ExtractorProvider):
    id, name, _host = "twitch", "Twitch", r"(^|\.)twitch\.tv$"


class SoundCloudProvider(_ExtractorProvider):
    id, name, _host = "soundcloud", "SoundCloud", r"(^|\.)soundcloud\.com$"


class TumblrProvider(_ExtractorProvider):
    id, name, _host = "tumblr", "Tumblr", r"(^|\.)tumblr\.com$"


class ThreadsProvider(_ExtractorProvider):
    id, name, _host = "threads", "Threads", r"(^|\.)threads\.net$"


class LinkedInProvider(_ExtractorProvider):
    id, name, _host = "linkedin", "LinkedIn", r"(^|\.)linkedin\.com$|(^|\.)lnkd\.in$"


_archive_match = _host_matches(r"(^|\.)archive\.org$")


class ArchiveProvider(Provider):
    """Internet Archive — public metadata API, fully implemented."""

    id = "archive"
    name = "Public Media Archives"
    available = True

    def matches(self, url: str) -> bool:
        return _archive_match(url)

    def resolve(self, url: str) -> ResolvedMedia:
        validate_url(url)
        parsed = urlparse(url)
        parts = [p for p in parsed.path.split("/") if p]
        # Accept /details/<identifier> and /download/<identifier>/<file>
        if not parts or parts[0] not in {"details", "download", "stream"} or len(parts) < 2:
            raise ProviderUnavailable("Not an Internet Archive item URL.")
        identifier = parts[1]
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,200}", identifier):
            raise ProviderUnavailable("Malformed archive identifier.")
        meta_url = f"https://archive.org/metadata/{identifier}"
        try:
            resp = httpx.get(
                meta_url,
                timeout=settings.resolve_timeout_seconds,
                follow_redirects=True,
                headers={"User-Agent": "KaleidoStudio/0.1 (+self-hosted)"},
            )
        except httpx.HTTPError as exc:
            raise ProviderUnavailable(f"Archive metadata request failed: {exc}") from exc
        if resp.status_code != 200:
            raise ProviderUnavailable(f"Archive metadata returned {resp.status_code}.")
        data = resp.json()
        files = data.get("files") or []
        title = data.get("metadata", {}).get("title") or identifier
        duration = data.get("metadata", {}).get("length")
        try:
            duration_f = float(duration) if duration is not None else None
        except (TypeError, ValueError):
            duration_f = None

        formats: list[MediaFormat] = []
        for f in files:
            name = str(f.get("name", ""))
            fmt = str(f.get("format", ""))
            size = f.get("size")
            try:
                size_i = int(size) if size is not None else None
            except (TypeError, ValueError):
                size_i = None
            url_f = f"https://archive.org/download/{identifier}/{name}"
            formats.append(
                MediaFormat(
                    format_id=f"{fmt or 'file'}:{name}",
                    ext=name.rsplit(".", 1)[-1].lower() if "." in name else "bin",
                    quality=fmt or "file",
                    url=url_f,
                    filesize_bytes=size_i,
                    has_audio=any(k in fmt.lower() for k in ("audio", "mp3", "vbr mp3", "ogg")),
                    has_video=any(k in fmt.lower() for k in ("video", "mpeg4", "h.264")),
                )
            )
        if not formats:
            raise ProviderUnavailable("Item has no files.")
        return ResolvedMedia(
            source=self.id,
            title=str(title),
            page_url=url,
            thumbnail=(
                f"https://archive.org/services/img/{identifier}"
                if data.get("metadata")
                else None
            ),
            duration_seconds=duration_f,
            formats=formats,
            note="Public archive item — files listed as published by the archive.",
        )


PROVIDERS: list[Provider] = [
    DirectProvider(),
    ArchiveProvider(),
    YouTubeProvider(),
    TikTokProvider(),
    InstagramProvider(),
    FacebookProvider(),
    RedditProvider(),
    XProvider(),
    PinterestProvider(),
    VimeoProvider(),
    DailymotionProvider(),
    TwitchProvider(),
    SoundCloudProvider(),
    TumblrProvider(),
    ThreadsProvider(),
    LinkedInProvider(),
]


def detect(url: str) -> Provider | None:
    for provider in PROVIDERS:
        try:
            if provider.matches(url):
                return provider
        except Exception:  # a broken matcher must not break detection
            continue
    return None


def resolve(url: str) -> ResolvedMedia:
    """Detect the owning provider and resolve. Raises honest errors."""
    try:
        validate_url(url)
    except InvalidURLError as exc:
        raise ProviderUnavailable(str(exc)) from exc
    provider = detect(url)
    if provider is None:
        raise ProviderUnavailable("Unsupported URL — no provider claims it.")
    return provider.resolve(url)

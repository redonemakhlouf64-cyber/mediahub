"""Provider registry: URL → owning provider.

Modular and defensive: every provider lives in its own module and is loaded
independently — if one module fails to import, it is recorded in
`REGISTRY_ERRORS` and skipped, so a single broken source can never take the
detection or the rest of the Downloader down.

Class names (DirectProvider, YouTubeProvider, …) are re-exported lazily for
callers and tests via module `__getattr__`.
"""

from __future__ import annotations

import importlib

from ..security.urls import InvalidURLError, validate_url
from .base import (  # noqa: F401  (re-exported for convenience)
    ALL_STATUSES,
    STATUS_AUTH_REQUIRED,
    STATUS_AVAILABLE,
    STATUS_BACKEND_REQUIRED,
    STATUS_LIMITED,
    STATUS_TEMP_UNAVAILABLE,
    STATUS_UNSUPPORTED,
    Provider,
    ProviderUnavailable,
    ResolvedMedia,
)

__all__ = [
    "ALL_STATUSES",
    "STATUS_AUTH_REQUIRED",
    "STATUS_AVAILABLE",
    "STATUS_BACKEND_REQUIRED",
    "STATUS_LIMITED",
    "STATUS_TEMP_UNAVAILABLE",
    "STATUS_UNSUPPORTED",
    "Provider",
    "ProviderUnavailable",
    "ResolvedMedia",
    "PROVIDERS",
    "REGISTRY_ERRORS",
    "detect",
    "resolve",
    "get_provider",
    "provider_statuses",
    "_load_providers",
]

#: One entry per provider module — order defines detection priority
#: (specific hosts before generic ones).
_PROVIDER_MODULES: tuple[str, ...] = (
    "direct",
    "archive",
    "youtube",
    "tiktok",
    "instagram",
    "facebook",
    "reddit",
    "x",
    "pinterest",
    "vimeo",
    "dailymotion",
    "twitch",
    "soundcloud",
    "tumblr",
    "threads",
    "linkedin",
)


def _load_providers() -> tuple[list[Provider], list[str]]:
    """Import every provider module defensively.

    Returns (providers, errors). A module that raises is skipped and its
    failure recorded instead of propagating.
    """
    providers: list[Provider] = []
    errors: list[str] = []
    for name in _PROVIDER_MODULES:
        try:
            mod = importlib.import_module(f".{name}", __package__)
        except Exception as exc:  # noqa: BLE001 - isolation is the point
            errors.append(f"{name}: {exc.__class__.__name__}: {exc}")
            continue
        try:
            for value in vars(mod).values():
                if (
                    isinstance(value, type)
                    and issubclass(value, Provider)
                    and value is not Provider
                    and value.__module__ == mod.__name__
                    and not getattr(value, "__abstractmethods__", None)
                ):
                    providers.append(value())
        except Exception as exc:  # noqa: BLE001 - a broken class must not kill the rest
            errors.append(f"{name}: instantiation failed: {exc.__class__.__name__}: {exc}")
    return providers, errors


PROVIDERS, REGISTRY_ERRORS = _load_providers()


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


def get_provider(provider_id: str) -> Provider | None:
    for provider in PROVIDERS:
        if provider.id == provider_id:
            return provider
    return None


def provider_statuses() -> list[dict]:
    """Status payload for the API and the frontend registry merge."""
    return [
        {
            "id": p.id,
            "name": p.name,
            "status": p.status,
            "available": p.available,
            "note": p.note,
            "official": p.official,
        }
        for p in PROVIDERS
    ]


def __getattr__(name: str):
    """Lazy class re-exports (DirectProvider, YouTubeProvider, …).

    Resolved through the module loader so importing a class never forces a
    broken provider module to break `import registry` itself.
    """
    for mod_name in _PROVIDER_MODULES:
        try:
            mod = importlib.import_module(f".{mod_name}", __package__)
        except Exception:  # noqa: BLE001 - skip broken modules silently here
            continue
        obj = getattr(mod, name, None)
        if obj is not None:
            return obj
    raise AttributeError(f"module {__name__!r} has no attribute {name!r}")

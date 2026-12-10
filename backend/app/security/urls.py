"""URL validation with SSRF defences.

Every URL that originates from a user is treated as untrusted:

1. scheme allow-list (http/https),
2. no credentials in the URL,
3. hostname syntax check,
4. DNS resolution → reject loopback / link-local / private / reserved
   ranges (unless explicitly enabled for LAN development),
5. re-validation performed on each redirect hop by the caller.
"""

from __future__ import annotations

import ipaddress
import socket
from urllib.parse import urlparse

from ..config import settings

ALLOWED_SCHEMES = {"http", "https"}


class InvalidURLError(ValueError):
    """Raised when a URL fails validation."""


def _is_private(ip: ipaddress.IPv4Address | ipaddress.IPv6Address) -> bool:
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped is not None:
        ip = ip.ipv4_mapped
    return bool(
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def validate_url(url: str) -> str:
    """Validate an untrusted URL. Returns the normalised URL or raises."""
    if not isinstance(url, str) or not url.strip():
        raise InvalidURLError("URL is empty.")
    if len(url) > 4096:
        raise InvalidURLError("URL is too long.")

    parsed = urlparse(url.strip())
    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise InvalidURLError("Only http and https URLs are allowed.")
    if parsed.username or parsed.password:
        raise InvalidURLError("URLs with embedded credentials are not allowed.")
    host = parsed.hostname
    if not host:
        raise InvalidURLError("URL has no hostname.")

    # Literal IP host?
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None:
        if not settings.allow_private_urls and _is_private(ip):
            raise InvalidURLError("Private or loopback addresses are not allowed.")
        return url.strip()

    # Hostname: basic syntax + resolve all addresses.
    if " " in host or ".." in host:
        raise InvalidURLError("Malformed hostname.")
    try:
        infos = socket.getaddrinfo(host, None)
    except socket.gaierror as exc:
        raise InvalidURLError(f"Could not resolve host: {host}") from exc
    if not infos:
        raise InvalidURLError(f"Could not resolve host: {host}")
    if not settings.allow_private_urls:
        for info in infos:
            addr = info[4][0]
            try:
                ip = ipaddress.ip_address(addr)
            except ValueError:
                continue
            if _is_private(ip):
                raise InvalidURLError(
                    f"Host {host} resolves to a private address and is blocked."
                )
    return url.strip()


def safe_filename(name: str, fallback: str = "download") -> str:
    """Strip traversal/control/unsafe characters from an untrusted name."""
    base = name.replace("\\", "/").split("/")[-1]
    cleaned = "".join(
        ch if ch.isprintable() and ch not in '<>:"|?*' else "_" for ch in base
    )
    cleaned = cleaned.strip().lstrip(".").strip()
    return (cleaned or fallback)[:180]

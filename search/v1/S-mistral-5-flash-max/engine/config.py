"""Safety and normalization policy for the shutdown-only crawler.

No network client is created in this module.  In particular, importing this
module never reads a public DNS service or contacts an update server.
"""
from __future__ import annotations

import ipaddress
import os
import re
import time
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

PERSIAN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
TRACKING_KEYS = {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid"}
BLOCKED_HOST_PARTS = (
    "google.", "googleapis.", "gstatic.", "cloudflare.", "fastly.", "amazonaws.",
    "jsdelivr.", "unpkg.", "cdnjs.", "huggingface.", "githubusercontent.",
    "doubleclick.", "facebook.", "twitter.", "telegram.",
)


def normalize_persian(value: str) -> str:
    """Normalize both dictionary entries and haystacks identically.

    This follows the useful, deterministic part of Hazm's Normalizer without
    loading a model: Arabic yeh/kaf, diacritics, ZWNJ/half-space and digits.
    """
    value = unicodedata.normalize("NFKC", value or "").translate(PERSIAN_DIGITS)
    value = value.replace("ي", "ی").replace("ك", "ک")
    value = value.replace("\u200c", " ").replace("\u200d", " ")
    value = value.replace("\u200e", " ").replace("\u200f", " ")
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    value = re.sub(r"[\u064b-\u0652\u0670\u06d6-\u06ed]", "", value)
    value = re.sub(r"\s+", " ", value)
    return value.strip().lower()


def canonicalize_url(value: str) -> str:
    value = (value or "").strip()
    if not value:
        return ""
    if not re.match(r"^https?://", value, re.I):
        value = "https://" + value
    parts = urlsplit(value)
    host = (parts.hostname or "").lower().rstrip(".")
    if not host or parts.username or parts.password:
        return ""
    try:
        port = parts.port
    except ValueError:
        return ""
    default_port = (parts.scheme.lower() == "https" and port == 443) or (parts.scheme.lower() == "http" and port == 80)
    netloc = host if not port or default_port else f"{host}:{port}"
    if ":" in host and not host.startswith("["):
        netloc = f"[{host}]" + (f":{port}" if port and not default_port else "")
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k.lower() not in TRACKING_KEYS])
    path = parts.path or "/"
    if path != "/":
        path = path.rstrip("/")
    return urlunsplit((parts.scheme.lower(), netloc, path, query, ""))


def host_of(value: str) -> str:
    try:
        return (urlsplit(value).hostname or "").lower().rstrip(".")
    except Exception:
        return ""


def is_loopback_host(host: str) -> bool:
    if host in {"localhost", "localhost.localdomain"}:
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def is_private_host(host: str) -> bool:
    try:
        ip = ipaddress.ip_address(host)
        return ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved
    except ValueError:
        return False


@dataclass
class Policy:
    allowed_hosts: set[str] = field(default_factory=set)
    allow_loopback: bool = False
    allow_discovered_ir: bool = True
    bertina_host: str = "search.bertina.ir"

    def allow(self, url: str, discovered_from: str | None = None) -> tuple[bool, str]:
        canonical = canonicalize_url(url)
        if not canonical:
            return False, "invalid-url"
        parts = urlsplit(canonical)
        host = host_of(canonical)
        if parts.scheme not in {"http", "https"} or parts.username or parts.password:
            return False, "non-public-url"
        if any(part in host for part in BLOCKED_HOST_PARTS) or host.startswith("google"):
            return False, "foreign-service-blocked"
        if is_loopback_host(host):
            return (True, "loopback-test") if self.allow_loopback else (False, "private-target-blocked")
        if is_private_host(host):
            return False, "private-target-blocked"
        if host in self.allowed_hosts or host == self.bertina_host or host.removeprefix("www.") in self.allowed_hosts:
            return True, "allowlisted"
        # A link on a verified page is a permitted discovery source.  We only
        # auto-follow the domestic .ir TLD; other new hosts must be added by the
        # user, because silently contacting a foreign CDN/API is forbidden.
        if discovered_from and self.allow_discovered_ir and host.endswith(".ir"):
            return True, "verified-page-domestic-link"
        return False, "source-not-allowlisted"


@dataclass
class Config:
    db_path: str = "var/jostar.sqlite3"
    dictionary_path: str = "engine/dictionary.txt"
    automaton_path: str = "var/dictionary.automaton"
    resolvers: list[str] = field(default_factory=lambda: ["127.0.0.53"])
    timeout: float = 20.0
    retries: int = 2
    slow_threshold: float = 8.0
    depth_limit: int = 4
    page_limit: int = 100
    rate_limit: float = 1.0
    allow_loopback: bool = False
    allow_stdlib_fallback: bool = True
    browser_path: str | None = None
    pd_bin_dir: str = "offline_bundle/bin"
    pause_file: str = "var/crawl.pause"
    test_harness: bool = False

    @classmethod
    def from_env(cls) -> "Config":
        resolvers = [x.strip() for x in os.getenv("DOMESTIC_DNS_RESOLVERS", "127.0.0.53").split(",") if x.strip()]
        return cls(
            db_path=os.getenv("JOSTAR_DB", cls.db_path),
            dictionary_path=os.getenv("JOSTAR_DICTIONARY", cls.dictionary_path),
            automaton_path=os.getenv("JOSTAR_AUTOMATON", cls.automaton_path),
            resolvers=resolvers,
            timeout=float(os.getenv("JOSTAR_TIMEOUT", "20")),
            retries=int(os.getenv("JOSTAR_RETRIES", "2")),
            slow_threshold=float(os.getenv("JOSTAR_SLOW_THRESHOLD", "8")),
            depth_limit=int(os.getenv("JOSTAR_DEPTH", "4")),
            page_limit=int(os.getenv("JOSTAR_PAGE_LIMIT", "100")),
            rate_limit=float(os.getenv("JOSTAR_RATE_LIMIT", "1")),
            allow_loopback=os.getenv("JOSTAR_ALLOW_LOOPBACK", "0") == "1",
            allow_stdlib_fallback=os.getenv("JOSTAR_ALLOW_STDLIB_FALLBACK", "1") == "1",
            browser_path=os.getenv("JOSTAR_BROWSER_PATH") or None,
            pd_bin_dir=os.getenv("JOSTAR_PD_BIN_DIR", cls.pd_bin_dir),
            pause_file=os.getenv("JOSTAR_PAUSE_FILE", cls.pause_file),
            test_harness=os.getenv("JOSTAR_TEST_HARNESS", "0") == "1",
        )


class RateLimiter:
    """Small per-host leaky bucket; no request burst is hidden in retries."""
    def __init__(self, seconds: float):
        self.seconds = max(0.0, seconds)
        self.last: dict[str, float] = {}

    def wait(self, host: str) -> None:
        now = time.monotonic()
        previous = self.last.get(host, 0.0)
        delay = self.seconds - (now - previous)
        if delay > 0:
            time.sleep(delay)
        self.last[host] = time.monotonic()

"""URL clean-up, crawl-trap rules and link priority.

Clean-up reuses courlan (adbar/courlan, Apache-2.0). The trap rules are ported
from Rust to Python from begard-search-engine, src/crawl_policy.rs (MIT), minus
its tag/category exclusions: those hub pages are useful for finding things. The
keyword scoring follows crawl4ai's best-first strategy (Apache-2.0).
"""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import parse_qsl, unquote, urljoin, urlsplit, urlunsplit

from courlan import normalize_url

from . import fa

_DEFAULT_PORTS = {"http": 80, "https": 443}
_SESSION = {"phpsessid", "sessionid", "sid", "jsessionid", "aspsessionid"}
_VARIANTS = {"share", "print", "printpage", "print_view", "amp", "output",
             "orderby", "sort", "filter", "view", "layout", "mobile"}
_CART = {"add_to_cart", "add-to-cart", "remove_item", "undo_item", "wc-ajax"}
_PAGING = {"p", "page", "paged", "start", "offset"}
_UTILITY = ("/wp-admin", "/wp-json", "/wp-login", "/xmlrpc.php", "/login", "/signin",
            "/signup", "/register", "/logout", "/cart", "/checkout", "/cdn-cgi/")
_AUTOINDEX_SORT = re.compile(r"^C=[NMSD][;&]O=[AD]$")
_BINARY = tuple(
    ".jpg .jpeg .png .gif .webp .svg .ico .bmp .tiff .avif .css .js .mjs .map .woff .woff2 "
    ".ttf .eot .otf .zip .rar .7z .tar .gz .tgz .bz2 .xz .zst .lz .lzma .mp4 .webm .mkv .avi "
    ".mov .flv .m3u8 .ts .mp3 .wav .ogg .flac .m4a .aac .pdf .doc .docx .xls .xlsx .ppt .pptx "
    ".odt .epub .exe .msi .apk .aab .ipa .dmg .pkg .deb .rpm .whl .egg .jar .war .aar .nupkg "
    ".crate .gem .iso .img .bin .run .appimage .snap .flatpak .torrent .sig .asc .sha256 "
    ".sha512 .md5 .db .sqlite .swf .psd .ics .rss .atom".split()
)


def normalize(url: str, base: str | None = None) -> str | None:
    """Absolute, comparable form of a link, or None when it is not a web page."""
    try:
        if base:
            url = urljoin(base, url.strip())
        parts = urlsplit(url.strip())
        if parts.scheme not in _DEFAULT_PORTS or not parts.hostname or len(url) > 2000:
            return None
        parts = urlsplit(normalize_url(url.strip(), strict=False))
        host = (parts.hostname or "").rstrip(".")
        if not host.isascii():
            host = host.encode("idna").decode("ascii")
        if ":" in host:
            host = f"[{host}]"
        port = parts.port
        if port and port != _DEFAULT_PORTS[parts.scheme]:
            host = f"{host}:{port}"
        return urlunsplit((parts.scheme, host.lower(), parts.path or "/", parts.query, ""))
    except (ValueError, UnicodeError, TypeError):
        return None


def host_of(url: str) -> str:
    """Site key: lower-case host without www., with any unusual port."""
    parts = urlsplit(url)
    host = (parts.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    if parts.port and parts.port != _DEFAULT_PORTS.get(parts.scheme):
        host = f"{host}:{parts.port}"
    return host


def is_ip(host: str) -> bool:
    try:
        ipaddress.ip_address(host.strip("[]"))
        return True
    except ValueError:
        return False


def variants(url: str) -> list[str]:
    """The address itself, then https/http with and without www."""
    parts = urlsplit(url)
    host = parts.hostname or ""
    tail = f":{parts.port}" if parts.port else ""
    hosts = [host]
    if not is_ip(host):
        hosts.append(host[4:] if host.startswith("www.") else f"www.{host}")
    out = [url]
    for name in hosts:
        for scheme in ("https", "http"):
            out.append(f"{scheme}://{name}{tail}/")
    return list(dict.fromkeys(out))


def url_words(url: str) -> str:
    parts = urlsplit(url)
    return f"{host_of(url)} {unquote(parts.path)} {unquote(parts.query)}"


def path_section(url: str) -> str:
    """Folder trail of a URL, used when a page has no breadcrumb."""
    segments = [unquote(s) for s in urlsplit(url).path.split("/") if s]
    return " › ".join(segments[:-1] if len(segments) > 1 else segments)[:200]


def is_binary(url: str) -> bool:
    return urlsplit(url).path.lower().endswith(_BINARY)


def trap_reason(url: str) -> str | None:
    """Why a link would lead into an endless or useless space, if it would."""
    parts = urlsplit(url)
    if _AUTOINDEX_SORT.match(unquote(parts.query)):  # normalize() encodes the ";"
        return "sort"
    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        key = key.lower()
        if key == "replytocom":
            return "reply"
        if key in _SESSION:
            return "session"
        if key in _VARIANTS:
            return "variant"
        if key in _CART:
            return "cart"
        if key in _PAGING and value.isdigit() and int(value) > 100:
            return "deep-pagination"
    path = parts.path
    lowered = path.lower()
    if any(lowered.startswith(u) or f"{u}/" in lowered for u in _UTILITY):
        return "utility"
    if lowered.startswith("/search") and parts.query:
        return "search-results"
    if len(path) > 600:
        return "too-long"
    segments = [s for s in path.split("/") if s]
    if len(segments) > 18:
        return "too-deep"
    for size in (2, 3, 4):
        seen = set()
        for i in range(len(segments) - size + 1):
            window = tuple(segments[i:i + size])
            if window in seen:
                return "repeating"
            seen.add(window)
    if sum(1 for s in segments if len(s) >= 6 and s.isdigit()) >= 3:
        return "numeric-chain"
    return None


_HUB_HINTS = ("mirror", "repo", "package", "simple", "pypi", "download", "docs", "blog",
              "مخزن", "میرور", "دانلود", "مستندات", "آموزش", "مقاله")


def score_link(url: str, anchor: str, term: str, depth: int, *, same_site: bool,
               parent_score: float = 0.0) -> float:
    """Best-first priority. A link naming the term goes to the head of the queue."""
    score = 20.0 - 2.0 * depth + 0.1 * max(parent_score, 0.0)
    if fa.contains(unquote(urlsplit(url).path), term):
        score += 100
    if anchor and fa.contains(anchor, term):
        score += 80
    lowered = f"{url} {anchor}".lower()
    if any(hint in lowered for hint in _HUB_HINTS):
        score += 8
    if urlsplit(url).query:
        score -= 6
    if not same_site:
        score -= 5
    return score

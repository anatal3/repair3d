"""Shared rules: URL handling, Persian normalisation, source policy, settings.

Importing this module never touches the network.
"""
from __future__ import annotations

import bisect
import ipaddress
import os
import re
import unicodedata
from pathlib import Path
from urllib.parse import parse_qsl, quote, unquote, urlencode, urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parent.parent
BUNDLE = ROOT / "offline_bundle"
VAR = Path(os.getenv("JOSTAR_VAR", str(ROOT / "var")))

# Domestic resolvers: the "local" category of MiravaOrg/Mirava mirrors_list.yaml.
DOMESTIC_RESOLVERS = [
    "178.22.122.100", "185.51.200.2", "10.202.10.10", "10.202.10.11",
    "78.157.42.100", "185.55.226.26", "10.202.10.202",
]
FOREIGN_RESOLVERS = {
    "8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1", "9.9.9.9", "149.112.112.112",
    "208.67.222.222", "208.67.220.220", "94.140.14.14", "94.140.15.15",
    "4.2.2.4", "4.2.2.2", "4.2.2.1", "64.6.64.6", "64.6.65.6", "77.88.8.8", "76.76.2.0",
}

DEFAULTS = {
    "resolvers": "",          # empty = system (if not foreign) + DOMESTIC_RESOLVERS
    "depth": 6,
    "max_pages": 3000,
    "per_host_pages": 300,
    "stop_after": 10,
    "host_delay": 1.0,
    "concurrency": 8,
    "timeout": 60,
    "rounds": 2,
    "slow_seconds": 8,
    "respect_robots": 1,
    "reuse_days": 7,
    "recheck_minutes": 10,
    "background_verify": 1,
}
LIMITS = {
    "depth": (1, 50), "max_pages": (1, 200000), "per_host_pages": (1, 20000), "stop_after": (1, 1000),
    "host_delay": (0.2, 60), "concurrency": (1, 32), "timeout": (10, 300), "rounds": (1, 5),
    "slow_seconds": (1, 120), "respect_robots": (0, 1), "reuse_days": (0, 365),
    "recheck_minutes": (1, 1440), "background_verify": (0, 1),
}

USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) Jostar/1.0 (local intranet search)"
BERTINA = "search.bertina.ir"

# Foreign services that must never be contacted, matched on the domain suffix.
BLOCKED_SUFFIXES = (
    "google.com", "googleapis.com", "gstatic.com", "googletagmanager.com", "google-analytics.com",
    "googleusercontent.com", "googlesyndication.com", "doubleclick.net", "youtube.com", "ytimg.com",
    "cloudflare.com", "cdnjs.com", "jsdelivr.net", "unpkg.com", "fastly.net", "amazonaws.com",
    "cloudfront.net", "akamaihd.net", "bootstrapcdn.com", "jquery.com", "fontawesome.com",
    "facebook.com", "fbcdn.net", "instagram.com", "twitter.com", "x.com", "t.me", "telegram.org",
    "whatsapp.com", "linkedin.com", "pinterest.com", "huggingface.co",
)
FILTER_NET = ipaddress.ip_network("10.10.34.0/24")
FILE_EXT = re.compile(
    r"\.(zip|rar|7z|gz|tgz|bz2|xz|zst|tar|whl|deb|rpm|apk|exe|msi|dmg|iso|img|jar|aar|pdf|docx?|xlsx?|pptx?|"
    r"mp3|mp4|mkv|avi|mov|wav|ogg|webm|jpe?g|png|gif|svg|webp|ico|bmp|css|js|mjs|woff2?|ttf|eot|otf|sig|asc|"
    r"sha\d+|md5|nupkg|gem|crate|bin|dll|so|msu|cab|torrent)$", re.I)

_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_LETTERS = str.maketrans({"ي": "ی", "ى": "ی", "ئ": "ی", "ك": "ک", "ة": "ه", "ۀ": "ه", "أ": "ا", "إ": "ا", "ٱ": "ا", "ؤ": "و", "ـ": None})
_INVISIBLE = re.compile("[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff\u00ad]")


def normalize(value: str) -> str:
    """One form for text, queries and dictionary terms (ی/ي, ک/ك, half-space, digits, diacritics)."""
    value = unicodedata.normalize("NFKC", value or "").translate(_DIGITS).translate(_LETTERS)
    value = _INVISIBLE.sub("", value).replace("\u200c", " ").replace("\u200d", " ")
    value = "".join(ch for ch in unicodedata.normalize("NFC", value) if not unicodedata.combining(ch))
    return re.sub(r"\s+", " ", value).strip().lower()


def joined_forms(value: str) -> str:
    """Half-space words written solid (می‌شود -> میشود), so both spellings match."""
    words = {normalize(w.replace("\u200c", "")) for w in re.findall(r"[^\s\u200c]+(?:\u200c[^\s\u200c]+)+", value or "")}
    return " ".join(sorted(words))


def url_words(url: str) -> str:
    parts = urlsplit(url)
    return normalize(re.sub(r"[^\w]+|_", " ", unquote((parts.hostname or "") + " " + parts.path + " " + parts.query)))


def canonical(value: str) -> str:
    """Canonical public http(s) URL. Trailing slashes are kept: relative links depend on them."""
    value = (value or "").strip()
    if not value:
        return ""
    if not re.match(r"^[a-z][a-z0-9+.-]*:", value, re.I) or re.match(r"^[\w.-]+:\d+(/|$)", value):
        value = "https://" + value.lstrip("/")
    try:
        parts = urlsplit(value)
        port = parts.port
        host = (parts.hostname or "").rstrip(".").lower()
    except ValueError:
        return ""
    if parts.scheme.lower() not in ("http", "https") or not host or parts.username or parts.password:
        return ""
    if not host.isascii():
        try:
            host = host.encode("idna").decode()
        except UnicodeError:
            return ""
    if ":" not in host and not re.fullmatch(r"[a-z0-9_.-]+", host):
        return ""
    scheme = parts.scheme.lower()
    netloc = f"[{host}]" if ":" in host else host
    if port and port != (443 if scheme == "https" else 80):
        netloc += f":{port}"
    path = quote(unquote(parts.path or "/"), safe="/%:@!$&'()*+,;=~-._") if "%" not in parts.path else quote(parts.path, safe="/%:@!$&'()*+,;=~-._")
    query = urlencode([(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
                       if not k.lower().startswith("utm_") and k.lower() not in ("fbclid", "gclid", "sessionid", "phpsessid", "jsessionid")])
    return urlunsplit((scheme, netloc, path, query, ""))


def host_of(url: str) -> str:
    """Hostname without www.; the identity of a site."""
    try:
        return (urlsplit(url).hostname or "").lower().rstrip(".").removeprefix("www.")
    except ValueError:
        return ""


def registrable(host: str) -> str:
    labels = host.split(".")
    if len(labels) >= 3 and labels[-1] == "ir" and labels[-2] in {"co", "ac", "gov", "org", "net", "sch", "id"}:
        return ".".join(labels[-3:])
    return ".".join(labels[-2:])


def as_ip(value: str):
    try:
        return ipaddress.ip_address(value)
    except ValueError:
        return None


def is_filter_ip(value: str) -> bool:
    ip = as_ip(value)
    return bool(ip and ((ip.version == 4 and ip in FILTER_NET) or str(ip).startswith("d0::")))


class IranRanges:
    """Iranian IPv4 ranges from the Chocolate4U snapshot, used to accept new non-.ir hosts."""
    def __init__(self, path: Path | None = None):
        nets = []
        path = path or BUNDLE / "initial" / "ir_cidr.txt"
        if path.is_file():
            for line in path.read_text().splitlines():
                line = line.strip()
                if line and not line.startswith("#") and ":" not in line:
                    nets.append(ipaddress.ip_network(line, strict=False))
        self.ranges = [(int(n.network_address), int(n.broadcast_address)) for n in ipaddress.collapse_addresses(nets)]
        self.ranges.sort()
        self.starts = [r[0] for r in self.ranges]

    def __contains__(self, value: str) -> bool:
        ip = as_ip(value)
        if not ip or ip.version != 4:
            return False
        i = bisect.bisect_right(self.starts, int(ip)) - 1
        return i >= 0 and self.ranges[i][0] <= int(ip) <= self.ranges[i][1]


def system_resolvers() -> list[str]:
    found = []
    try:
        for line in Path("/etc/resolv.conf").read_text().splitlines():
            m = re.match(r"\s*nameserver\s+(\S+)", line)
            if m and as_ip(m.group(1)) and m.group(1) not in FOREIGN_RESOLVERS:
                found.append(m.group(1))
    except OSError:
        pass
    return found


def clean_resolvers(value: str) -> list[str]:
    """Accept 'ip' or 'ip:port'; refuse well-known foreign public resolvers."""
    out = []
    for item in re.split(r"[\s,]+", value or ""):
        ip = item.rsplit(":", 1)[0] if item.count(":") == 1 else item
        if item and as_ip(ip) and ip not in FOREIGN_RESOLVERS and item not in out:
            out.append(item)
    return out


def active_resolvers(settings: dict) -> list[str]:
    chosen = clean_resolvers(str(settings.get("resolvers") or ""))
    return chosen or list(dict.fromkeys(system_resolvers() + DOMESTIC_RESOLVERS))


class Policy:
    """Which URLs may be contacted at all. `store` answers 'is this host in the database / deleted'."""
    def __init__(self, store, iran: IranRanges, test_hosts: frozenset[str] = frozenset()):
        self.store, self.iran, self.test_hosts = store, iran, test_hosts

    def check(self, url: str) -> tuple[str, str]:
        """-> ('ok'|'iran-ip-only'|'no', reason)"""
        url = canonical(url)
        host = host_of(url)
        if not url:
            return "no", "invalid URL"
        if host in self.test_hosts:
            return "ok", "test host"
        if any(host == s or host.endswith("." + s) for s in BLOCKED_SUFFIXES):
            return "no", "blocked foreign service"
        if self.store.is_deleted(host):
            return "no", "deleted by user"
        ip = as_ip(host)
        if ip:
            return ("ok", "Iranian address") if host in self.iran else ("no", "private or foreign address")
        if host == "localhost" or "." not in host:
            return "no", "local name"
        if host == BERTINA or self.store.is_trusted(host):
            return "ok", "in database"
        if host.endswith((".ir", ".xn--mgba3a4f16a")):
            return "ok", "domestic TLD"
        return "iran-ip-only", "unknown host: allowed only if it resolves to an Iranian address"

    def ip_ok(self, host: str, ip: str, verdict: str) -> bool:
        if host in self.test_hosts:
            return True
        addr = as_ip(ip)
        if not addr or addr.is_loopback or addr.is_link_local or addr.is_multicast or addr.is_unspecified:
            return False
        if addr.is_private and not is_filter_ip(ip):
            # Some Iranian intranet services really live on 10.x; allow only for domestic names.
            return verdict == "ok"
        return verdict == "ok" or ip in self.iran

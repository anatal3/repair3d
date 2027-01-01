"""Safety policy, Persian normalization and explicit-resolver selection.

Importing this module performs no network access.
"""
from __future__ import annotations

import ipaddress
import os
import re
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import parse_qsl, quote, urlencode, urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parent.parent
USER_AGENT = "JostarLocalIndex/1.0 (personal shutdown-time index; public pages only; honors robots.txt)"
ROBOTS_AGENT = "JostarLocalIndex"
BERTINA_HOST = "search.bertina.ir"
BERTINA_URL = "https://search.bertina.ir/search?q={query}"
FILTER_NET4 = ipaddress.ip_network("10.10.34.0/24")
FILTER_ADDR6 = ipaddress.ip_address("d0::11")

# Connectivity canaries: a TLS handshake to a fixed IP (no DNS, no HTTP request) whose
# certificate must validate for the named host, so a middlebox cannot fake it.
# Targets are non-Google, non-CDN institutions (Wikimedia, Internet Archive). These are
# the only deliberate foreign connection attempts the app makes; detecting
# international connectivity is impossible without one.
DEFAULT_CANARIES = ["tls://185.15.59.224:443#www.wikipedia.org", "tls://208.80.154.224:443#www.wikipedia.org", "tls://207.241.224.2:443#archive.org"]
DEFAULT_CONTROLS = ["tcp://iran.chabokan.net:443", "tcp://search.bertina.ir:443", "tcp://radio.9craft.ir:443"]

_MAP = {"ي": "ی", "ى": "ی", "ك": "ک", "ة": "ه", "ۀ": "ه", "أ": "ا", "إ": "ا", "ؤ": "و", "ـ": "", "\u200c": " ", "\u00a0": " "}
_MAP.update({d: str(i) for i, d in enumerate("۰۱۲۳۴۵۶۷۸۹")})
_MAP.update({d: str(i) for i, d in enumerate("٠١٢٣٤٥٦٧٨٩")})
_TRANS = str.maketrans(_MAP)
TRACKING = {"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "fbclid", "gclid", "yclid", "mc_eid"}


def normalize_persian(value: str) -> str:
    """One normalization for dictionary, index and query.

    Arabic yeh/kaf and hamza carriers -> Persian letters, digits -> ASCII,
    half-space (ZWNJ) -> plain space, diacritics/tatweel removed, lower-cased.
    Deterministic rules in the spirit of Hazm's Normalizer; no model is loaded.
    """
    value = unicodedata.normalize("NFKC", value or "").translate(_TRANS)
    value = "".join(ch for ch in value if unicodedata.category(ch) not in ("Mn", "Cf"))
    return re.sub(r"\s+", " ", value).strip().lower()


def canonicalize_url(value: str, keep_fragment: bool = False) -> str:
    """Canonical http(s) URL or ''. Trailing slashes are preserved on purpose:
    stripping them breaks relative links on directory listings."""
    value = (value or "").strip()
    if not value:
        return ""
    if value.startswith("//"):
        value = "https:" + value
    if not re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", value):
        value = "https://" + value
    try:
        parts = urlsplit(value)
        host = (parts.hostname or "").rstrip(".").lower()
        port = parts.port
    except ValueError:
        return ""
    scheme = parts.scheme.lower()
    if scheme not in ("http", "https") or not host or parts.username or parts.password:
        return ""
    if any(ch.isspace() for ch in host):
        return ""
    try:
        if not host.isascii():
            host = host.encode("idna").decode("ascii")
    except UnicodeError:
        return ""
    default = (scheme == "https" and port == 443) or (scheme == "http" and port == 80)
    netloc = f"[{host}]" if ":" in host else host
    if port and not default:
        netloc += f":{port}"
    path = quote(parts.path or "/", safe="/%:@!$&'()*+,;=~-._")
    pairs = [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True) if k.lower() not in TRACKING]
    fragment = quote(parts.fragment, safe="%-._~!$&'()*+,;=:@/?") if keep_fragment else ""
    return urlunsplit((scheme, netloc, path, urlencode(pairs), fragment))


def host_of(value: str) -> str:
    try:
        return (urlsplit(value).hostname or "").lower().rstrip(".")
    except ValueError:
        return ""


def site_key(host: str) -> str:
    return host[4:] if host.startswith("www.") else host


def parse_ip(value: str):
    try:
        return ipaddress.ip_address(str(value).strip("[]"))
    except ValueError:
        return None


def is_filter_ip(value: str) -> bool:
    ip = parse_ip(value)
    return bool(ip and ((ip.version == 4 and ip in FILTER_NET4) or ip == FILTER_ADDR6))


def is_blocked_target_ip(value: str) -> bool:
    """Loopback/link-local/home-LAN targets are never fetched. 10.0.0.0/8 is
    allowed because Iran's national network serves real sites from it; the
    filtering range inside it is handled separately as Filtered."""
    ip = parse_ip(value)
    if not ip:
        return False
    if ip.is_loopback or ip.is_link_local or ip.is_multicast or ip.is_unspecified:
        return True
    if ip.version == 4:
        return ip in ipaddress.ip_network("192.168.0.0/16") or ip in ipaddress.ip_network("172.16.0.0/12") or ip in ipaddress.ip_network("100.64.0.0/10")
    return ip.is_private


# Never contacted, even if someone adds them by hand ("No Google").
HARD_BLOCK = ("google.com", "googleapis.com", "gstatic.com", "googleusercontent.com", "googletagmanager.com", "google-analytics.com",
              "googlesyndication.com", "googleadservices.com", "doubleclick.net", "youtube.com", "ytimg.com", "ggpht.com", "gmail.com",
              "withgoogle.com", "recaptcha.net", "android.com", "goo.gl", "g.co")
# Skipped when merely discovered as a link; no point knocking on foreign infrastructure.
FOREIGN_SERVICES = ("cloudflare.com", "cloudflare.net", "cdnjs.com", "cloudflareinsights.com", "cloudfront.net", "amazonaws.com", "fastly.net",
                    "fastly.com", "akamai.net", "akamaihd.net", "akamaized.net", "akamaiedge.net", "edgekey.net", "edgesuite.net", "azureedge.net",
                    "windows.net", "msecnd.net", "jsdelivr.net", "unpkg.com", "bootstrapcdn.com", "fontawesome.com", "typekit.net", "jquery.com",
                    "huggingface.co", "hf.co", "github.com", "githubusercontent.com", "githubassets.com", "github.io", "gitlab.com",
                    "facebook.com", "fbcdn.net", "facebook.net", "instagram.com", "whatsapp.com", "twitter.com", "twimg.com", "x.com", "t.co",
                    "telegram.org", "t.me", "telegram.me", "linkedin.com", "tiktok.com", "openai.com", "microsoft.com", "apple.com",
                    "wikipedia.org", "wikimedia.org", "archive.org", "yahoo.com", "bing.com", "yandex.ru", "yandex.com", "baidu.com",
                    "duckduckgo.com", "npmjs.org", "npmjs.com", "pypi.org", "pythonhosted.org", "docker.com", "docker.io", "mozilla.org",
                    "gravatar.com", "wp.com", "wordpress.com", "wordpress.org", "w3.org", "schema.org", "creativecommons.org", "hotjar.com",
                    "clarity.ms", "sentry.io", "hcaptcha.com", "pinterest.com", "reddit.com", "amazon.com", "paypal.com", "stripe.com")


def _suffix_match(host: str, suffixes) -> bool:
    return any(host == s or host.endswith("." + s) for s in suffixes)


def is_hard_blocked(host: str) -> bool:
    return _suffix_match(host, HARD_BLOCK) or "google" in host.split(".")


def is_foreign_service(host: str) -> bool:
    return _suffix_match(host, FOREIGN_SERVICES)


@dataclass
class Policy:
    allowed_hosts: set = field(default_factory=set)   # site keys from the database / user sources
    denied_hosts: set = field(default_factory=set)    # deleted by the user (permanent)
    denied_urls: set = field(default_factory=set)
    allow_loopback: bool = False
    harness: bool = False                             # mock-only mode: loopback and *.test exclusively

    def allow(self, url: str, discovered_from: str | None = None) -> tuple[bool, str]:
        url = canonicalize_url(url)
        if not url:
            return False, "invalid-or-non-http-url"
        host = host_of(url)
        key = site_key(host)
        if key in self.denied_hosts or url in self.denied_urls:
            return False, "deleted-by-user"
        if is_hard_blocked(host):
            return False, "google-family-blocked"
        ip = parse_ip(host)
        if ip is not None:
            if ip.is_loopback:
                return (True, "loopback-mock") if self.allow_loopback else (False, "loopback-blocked")
            if self.harness:
                return False, "harness-mode-loopback-only"
            if is_blocked_target_ip(host) or is_filter_ip(host):
                return False, "private-address-blocked"
            return (True, "allowlisted-ip") if key in self.allowed_hosts else (False, "ip-literal-not-allowlisted")
        if host == "localhost" or host.endswith(".localhost"):
            return (True, "loopback-mock") if self.allow_loopback else (False, "loopback-blocked")
        if self.harness and not host.endswith(".test"):
            return False, "harness-mode-loopback-only"
        if key in self.allowed_hosts:
            return True, "allowlisted"
        if host == BERTINA_HOST:
            return True, "bertina"
        if is_foreign_service(host):
            return False, "foreign-service-skipped"
        if discovered_from:
            return True, "link-on-verified-page"
        return False, "source-not-allowlisted"


# Well-known foreign public resolvers. "System resolver" does not excuse these.
FOREIGN_RESOLVERS = {"8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1", "1.1.1.2", "1.0.0.2", "1.1.1.3", "1.0.0.3", "9.9.9.9", "149.112.112.112",
                     "9.9.9.10", "149.112.112.10", "9.9.9.11", "208.67.222.222", "208.67.220.220", "208.67.222.123", "208.67.220.123",
                     "4.2.2.1", "4.2.2.2", "4.2.2.3", "4.2.2.4", "4.2.2.5", "4.2.2.6", "94.140.14.14", "94.140.15.15", "94.140.14.15",
                     "94.140.15.16", "76.76.2.0", "76.76.10.0", "76.76.19.19", "76.223.122.150", "185.228.168.9", "185.228.169.9",
                     "64.6.64.6", "64.6.65.6", "156.154.70.1", "156.154.71.1", "77.88.8.8", "77.88.8.1", "114.114.114.114", "223.5.5.5",
                     "223.6.6.6", "180.76.76.76", "119.29.29.29", "8.26.56.26", "8.20.247.20", "84.200.69.80", "84.200.70.40",
                     "2001:4860:4860::8888", "2001:4860:4860::8844", "2606:4700:4700::1111", "2606:4700:4700::1001", "2620:fe::fe", "2620:fe::9"}
FALLBACK_DOMESTIC = ["178.22.122.100", "185.51.200.2", "78.157.42.100", "78.157.42.101", "185.55.226.26", "185.55.225.25",
                     "87.107.110.109", "87.107.110.110", "10.202.10.10", "10.202.10.11", "10.202.10.202", "10.202.10.102"]


def split_resolver(value: str) -> tuple[str, int]:
    value = value.strip()
    if value.startswith("["):
        host, _, rest = value[1:].partition("]")
        return host, int(rest[1:]) if rest.startswith(":") and rest[1:].isdigit() else 53
    if value.count(":") == 1:
        host, port = value.split(":")
        return host, int(port) if port.isdigit() else 53
    return value, 53


def mirava_local_dns(path: Path) -> list[str]:
    """Iranian ('local') resolvers from the bundled Mirava snapshot; global ones are ignored."""
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()
    except OSError:
        return []
    out: list[str] = []
    cats: list[str] = []
    servers: list[str] = []
    section = ""
    active = False
    for line in lines + ["- name: end"]:
        if line.startswith("dns_servers:"):
            active = True
            continue
        if not active:
            continue
        s = line.strip()
        if s.startswith("- name:"):
            if "local" in cats:
                out.extend(servers)
            cats, servers, section = [], [], ""
        elif s == "categories:":
            section = "c"
        elif s == "servers:":
            section = "s"
        elif s.startswith("- "):
            value = s[2:].strip().strip("'\"")
            if section == "c":
                cats.append(value)
            elif section == "s":
                servers.append(value)
        elif line and not line.startswith((" ", "-")):
            break
    return [x for x in dict.fromkeys(out) if parse_ip(x)]


def system_resolvers() -> list[str]:
    found: list[str] = []
    for path in ("/run/systemd/resolve/resolv.conf", "/etc/resolv.conf"):
        try:
            for line in Path(path).read_text(encoding="utf-8").splitlines():
                match = re.match(r"^\s*nameserver\s+(\S+)", line)
                if match and parse_ip(match.group(1).split("%")[0]):
                    found.append(match.group(1).split("%")[0])
        except OSError:
            continue
    return list(dict.fromkeys(found))


def select_resolvers(configured: list[str] | None, mirava_path: Path, limit: int = 6) -> dict:
    """Explicit resolver list for every tool: configured -> system -> domestic.
    Known foreign public resolvers are dropped and reported, never used."""
    skipped: list[str] = []
    use: list[str] = []
    sources: dict[str, str] = {}

    def add(values, label):
        for value in values:
            ip, _port = split_resolver(value)
            if not parse_ip(ip):
                continue
            if ip in FOREIGN_RESOLVERS:
                if value not in skipped:
                    skipped.append(value)
                continue
            if value not in use:
                use.append(value)
                sources[value] = label
    if configured:
        add(configured, "configured")
    else:
        add(system_resolvers(), "system")
        add(mirava_local_dns(mirava_path) or FALLBACK_DOMESTIC, "domestic (Mirava local list)")
    return {"use": use[:limit], "skipped_foreign": skipped, "sources": {k: sources[k] for k in use[:limit]}}


def _env_list(name: str, default: list[str]) -> list[str]:
    raw = os.getenv(name)
    if raw is None:
        return list(default)
    return [x.strip() for x in raw.split(",") if x.strip()]


@dataclass
class Config:
    db_path: str = str(ROOT / "var/jostar.sqlite3")
    dictionary_paths: list = field(default_factory=lambda: [str(ROOT / "engine/dictionary.txt"), str(ROOT / "engine/dictionary.enriched.txt")])
    automaton_path: str = str(ROOT / "offline_bundle/dictionary.automaton")
    fingerprints_path: str = str(ROOT / "engine/fingerprints_ir.csv")
    snapshot_domains: str = str(ROOT / "offline_bundle/initial/iran-hosted-domains.txt")
    snapshot_mirrors: str = str(ROOT / "offline_bundle/initial/mirava-mirrors.yaml")
    pd_bin_dir: str = str(ROOT / "offline_bundle/bin")
    browsers_dir: str = str(ROOT / "offline_bundle/browsers")
    browser_path: str | None = None
    resolvers: list | None = None          # None -> select_resolvers()
    canaries: list = field(default_factory=lambda: list(DEFAULT_CANARIES))
    domestic_controls: list = field(default_factory=lambda: list(DEFAULT_CONTROLS))
    gate_ttl: float = 45.0
    canary_timeout: float = 4.0
    control_timeout: float = 6.0
    timeout: float = 20.0
    retries: int = 2
    slow_threshold: float = 8.0
    verify_deadline: float = 420.0
    depth_limit: int = 4
    page_limit: int = 100
    result_limit: int = 20
    per_host_limit: int = 60
    rate_limit: float = 1.0
    max_body: int = 3_000_000
    page_ttl_hours: float = 24.0
    katana_seconds: int = 90
    use_pd_tools: bool = True
    use_bertina: bool = True
    bootstrap_snapshot: bool = True
    allow_loopback: bool = False
    harness: bool = False                  # set ONLY by the test suite, never from the environment

    @classmethod
    def from_env(cls) -> "Config":
        cfg = cls()
        cfg.db_path = os.getenv("JOSTAR_DB", cfg.db_path)
        cfg.pd_bin_dir = os.getenv("JOSTAR_PD_BIN_DIR", cfg.pd_bin_dir)
        cfg.browser_path = os.getenv("JOSTAR_BROWSER_PATH") or None
        resolvers = _env_list("DOMESTIC_DNS_RESOLVERS", [])
        cfg.resolvers = resolvers or None
        cfg.canaries = _env_list("INTERNATIONAL_CANARIES", DEFAULT_CANARIES)
        cfg.domestic_controls = _env_list("DOMESTIC_CONTROLS", DEFAULT_CONTROLS)
        for name, attr, cast in (("JOSTAR_TIMEOUT", "timeout", float), ("JOSTAR_RETRIES", "retries", int), ("JOSTAR_SLOW_THRESHOLD", "slow_threshold", float),
                                 ("JOSTAR_DEPTH", "depth_limit", int), ("JOSTAR_PAGE_LIMIT", "page_limit", int), ("JOSTAR_RESULT_LIMIT", "result_limit", int),
                                 ("JOSTAR_RATE_LIMIT", "rate_limit", float), ("JOSTAR_PER_HOST_LIMIT", "per_host_limit", int)):
            if os.getenv(name):
                try:
                    setattr(cfg, attr, cast(os.environ[name]))
                except ValueError:
                    pass
        return cfg

    def validate(self) -> None:
        self.timeout = min(120.0, max(1.0, float(self.timeout)))
        self.retries = min(5, max(0, int(self.retries)))
        self.depth_limit = min(12, max(0, int(self.depth_limit)))
        self.page_limit = min(5000, max(1, int(self.page_limit)))
        self.result_limit = min(500, max(1, int(self.result_limit)))
        self.rate_limit = min(60.0, max(0.0, float(self.rate_limit)))
        if not self.harness:
            self.rate_limit = max(0.2, self.rate_limit)   # production never hammers a host
            return
        # Mock-only mode must be physically unable to reach a real host.
        targets = list(self.resolvers or []) + [t.split("://", 1)[-1] for t in self.canaries + self.domestic_controls]
        if not self.resolvers or not self.allow_loopback:
            raise ValueError("harness mode requires explicit loopback resolvers")
        for target in targets:
            ip = parse_ip(split_resolver(target)[0])
            if not ip or not ip.is_loopback:
                raise ValueError(f"harness mode refuses non-loopback target: {target}")

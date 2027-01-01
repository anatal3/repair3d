"""URL rules: one spelling per page, crawl traps, and hosts we never contact."""

from __future__ import annotations

import ipaddress
import re
from urllib.parse import parse_qsl, quote, unquote, urlencode, urljoin, urlsplit, urlunsplit

MAX_URL = 900

# Google is excluded by rule; the others are foreign services that every site
# links to. During a shutdown they cannot answer, so contacting them is useless.
FOREIGN = (
    "google.com google.co.uk googleapis.com gstatic.com googletagmanager.com google-analytics.com "
    "googlesyndication.com googleusercontent.com googlevideo.com doubleclick.net recaptcha.net "
    "youtube.com youtu.be ytimg.com blogger.com blogspot.com withgoogle.com goo.gl g.co ggpht.com "
    "android.com chrome.com firebaseio.com firebaseapp.com appspot.com web.dev "
    "facebook.com fb.com fbcdn.net instagram.com cdninstagram.com whatsapp.com wa.me messenger.com "
    "twitter.com x.com t.co twimg.com telegram.org telegram.me t.me linkedin.com licdn.com lnkd.in "
    "pinterest.com reddit.com tiktok.com discord.com discord.gg snapchat.com tumblr.com threads.net "
    "cloudflare.com cdnjs.cloudflare.com cloudflareinsights.com jsdelivr.net unpkg.com jquery.com "
    "bootstrapcdn.com fontawesome.com typekit.net fonts.net gravatar.com wp.com w.org wordpress.org "
    "microsoft.com live.com office.com bing.com apple.com icloud.com itunes.com amazon.com "
    "amazonaws.com cloudfront.net akamaihd.net fastly.net github.com githubusercontent.com github.io "
    "gitlab.com stackoverflow.com medium.com vimeo.com spotify.com soundcloud.com paypal.com "
    "hotjar.com clarity.ms sentry.io intercom.io yandex.ru yandex.com baidu.com duckduckgo.com "
    "yahoo.com w3.org schema.org creativecommons.org wikipedia.org wikimedia.org archive.org"
).split()
_FOREIGN = frozenset(FOREIGN)

_SECOND_LEVEL = {"ac", "co", "gov", "id", "net", "org", "sch", "com", "edu"}
_TRACKING = re.compile(r"^(utm_|fbclid|gclid|yclid|_ga|mc_|igshid|ref_src)", re.I)
_LISTING_SORT = re.compile(r"^[CSONMD]=[A-Z](?:[;&][CSONMD]=[A-Z])*$")
_ACTION = re.compile(
    r"(?:^|[/?&=_-])(?:logout|log-out|signout|sign-out|wp-login|add-to-cart|addtocart|add_to_cart|"
    r"remove_item|delete|unsubscribe|replytocom|share=|print=)",
    re.I,
)
_FILE = re.compile(
    r"\.(?:zip|rar|7z|tar|t?gz|tgz|bz2|xz|zst|lz4|iso|img|dmg|exe|msi|apk|xapk|aab|ipa|deb|rpm|whl|egg|gem|"
    r"jar|war|nupkg|crate|snap|appimage|flatpak|bin|run|pkg|cab|mp4|mkv|avi|mov|webm|m3u8|ts|mp3|ogg|"
    r"wav|flac|m4a|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|psd|pdf|docx?|xlsx?|pptx?|epub|mobi|csv|"
    r"sql|db|sqlite|css|js|mjs|map|woff2?|ttf|otf|eot|sig|asc|sha1|sha256|sha512|md5|torrent|swf|"
    r"json|xml|rss|atom|txt\.gz|diff|patch|dsc|udeb|drpm|onnx|pt|pth|safetensors|gguf|parquet)$",
    re.I,
)
_ASSET = re.compile(r"\.(?:css|m?js|map|woff2?|ttf|otf|eot|ico|svg|png|jpe?g|gif|webp|avif|bmp)$", re.I)


def split_host(netloc: str) -> tuple[str, str]:
    netloc = netloc.rsplit("@", 1)[-1].lower().rstrip(".")
    if netloc.startswith("["):
        host, _, port = netloc[1:].partition("]")
        return host, port.lstrip(":")
    host, _, port = netloc.partition(":")
    return host.rstrip("."), port


def ascii_host(host: str) -> str:
    try:
        return host.encode("ascii").decode()
    except UnicodeEncodeError:
        try:
            return host.encode("idna").decode()
        except UnicodeError:
            return ""


def normalize(raw: str, base: str | None = None) -> str:
    """Canonical http(s) URL, or an empty string when it is not one."""
    raw = raw.strip().replace("\n", "").replace("\r", "").replace("\t", "")
    if not raw or len(raw) > 4000:
        return ""
    if base is None and "://" not in raw:
        raw = "http://" + raw.lstrip("/")
    try:
        parts = urlsplit(urljoin(base, raw) if base else raw)
        host, port = split_host(parts.netloc)
    except ValueError:
        return ""
    scheme = parts.scheme.lower()
    host = ascii_host(host)
    if scheme not in ("http", "https") or not host or " " in host:
        return ""
    if "." not in host and ":" not in host:
        return ""
    if port and (not port.isdigit() or not 0 < int(port) < 65536):
        return ""
    if port and int(port) == (443 if scheme == "https" else 80):
        port = ""
    shown = f"[{host}]" if ":" in host else host
    path = quote(parts.path, safe="/%:@!$&'()*+,;=~-._") or "/"
    path = re.sub(r"/{2,}", "/", path)
    query = parts.query
    if query:
        if _LISTING_SORT.match(query):
            query = ""
        elif _TRACKING.search(query) or "&" in query:
            kept = [(k, v) for k, v in parse_qsl(query, keep_blank_values=True) if not _TRACKING.match(k)]
            query = urlencode(kept)
        else:
            query = quote(query, safe="=&%/:?@!$'()*+,;~-._")
    url = urlunsplit((scheme, shown + (f":{port}" if port else ""), path, query, ""))
    return url if len(url) <= MAX_URL else ""


def site_key(url_or_host: str) -> str:
    """One key per site: host without ``www.``, port kept when unusual."""
    netloc = urlsplit(url_or_host).netloc if "://" in url_or_host else url_or_host.split("/", 1)[0]
    host, port = split_host(netloc)
    host = ascii_host(host)
    if host.startswith("www.") and host.count(".") > 1:
        host = host[4:]
    return host + (f":{port}" if port and port not in ("80", "443") else "")


def bare_host(key: str) -> str:
    return split_host(key)[0]


def registrable(host: str) -> str:
    labels = bare_host(host).split(".")
    if len(labels) <= 2:
        return ".".join(labels)
    size = 3 if len(labels[-1]) == 2 and labels[-2] in _SECOND_LEVEL else 2
    return ".".join(labels[-size:])


def is_foreign_service(host: str) -> bool:
    labels = bare_host(host).split(".")
    return any(".".join(labels[index:]) in _FOREIGN for index in range(len(labels) - 1))


def is_forbidden_address(value: str, allow_loopback: bool = False) -> bool:
    """Loopback, link-local and home-network addresses are never sites."""
    try:
        address = ipaddress.ip_address(value.strip("[]"))
    except ValueError:
        return value == "localhost" or value.endswith((".localhost", ".local", ".test", ".example", ".invalid"))
    if address.is_loopback:
        return not allow_loopback
    if address.is_link_local or address.is_multicast or address.is_unspecified:
        return True
    # 10/8 is used by services inside the national network, so it stays allowed.
    return any(address in network for network in _HOME) if address.version == 4 else False


_HOME = (ipaddress.ip_network("192.168.0.0/16"), ipaddress.ip_network("172.16.0.0/12"))


def is_file(url: str) -> bool:
    return bool(_FILE.search(urlsplit(url).path))


def is_asset(url: str) -> bool:
    return bool(_ASSET.search(urlsplit(url).path))


def is_trap(url: str) -> bool:
    """Endless or side-effect URLs: loops, carts, logouts, huge filters."""
    parts = urlsplit(url)
    segments = [segment for segment in parts.path.split("/") if segment]
    if len(segments) > 14:
        return True
    if any(segments.count(segment) > 2 for segment in set(segments)):
        return True
    if parts.query.count("&") > 5:
        return True
    return bool(_ACTION.search(parts.path + "?" + parts.query))


def template(url: str) -> str:
    """Shape of a URL with its numbers removed, to spot endless listings."""
    parts = urlsplit(url)
    path = re.sub(r"\d+", "0", unquote(parts.path))
    keys = "&".join(sorted(key for key, _ in parse_qsl(parts.query, keep_blank_values=True)))
    return f"{parts.netloc}{path}?{keys}"


def readable(url: str) -> str:
    """Words of a URL, for matching and tagging."""
    parts = urlsplit(url)
    return unquote(f"{parts.path} {parts.query}")

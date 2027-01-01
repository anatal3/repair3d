"""HTML -> title, headings, text, links and assets (lxml + w3lib + trafilatura)."""
import hashlib
import re
from dataclasses import dataclass, field
from html import unescape
from urllib.parse import parse_qsl, unquote, urljoin, urlsplit

import lxml.html
from lxml import etree
from w3lib.url import canonicalize_url, safe_url_string, url_query_cleaner

from .netinfo import clean_host
from .text import Term, tokens

# Opened never, listed always: we do not download or run files.
FILE_EXT = frozenset("""7z aab aac apk appimage asc avi bin bmp br bz2 cab crx csv deb dmg doc docx egg eot epub exe flac flv
gem gif gz ico img ipa iso jar jpeg jpg json.gz lz4 m3u8 m4a m4v md5 mkv mov mp3 mp4 mpeg mpg msi msix nupkg odt ogg otf pdf
pkg png ppt pptx rar rpm run sha1 sha256 sha512 sig snap svg swf tar tbz tgz tif tiff torrent ts ttf txz wasm wav webm webp
whl wma wmv woff woff2 xls xlsx xpi xz zip zst css js mjs map""".split())
SESSION_KEYS = ("utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "utm_id", "fbclid", "gclid",
                "phpsessid", "jsessionid", "sessionid", "session_id", "oscsid", "aspsessionid", "yclid", "_ga")
HUGE = 8_000_000  # above this a full DOM costs too much memory; use a scanner
_ANCHOR = re.compile(r"""<a\b[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>(.*?)</a>""", re.I | re.S)
_TAG = re.compile(r"<[^>]*>")
_PLAIN = re.compile(r"/?[A-Za-z0-9_~-][A-Za-z0-9._~/-]*\Z")    # no scheme, query, escapes or leading dots


@dataclass(slots=True)
class Link:
    url: str
    anchor: str
    kind: str


@dataclass
class Page:
    url: str
    title: str = ""
    headings: list[str] = field(default_factory=list)
    text: str = ""
    own_text: str = ""           # visible text that is not inside a link
    links: list[Link] = field(default_factory=list)
    assets: list[str] = field(default_factory=list)
    frames: list[str] = field(default_factory=list)
    refresh: str = ""
    scripts: int = 0
    media: int = 0
    password: bool = False
    truncated: bool = False

    @property
    def digest(self) -> str:
        """Whitespace-blind checksum, changedetection.io's way of ignoring noise."""
        return hashlib.md5("".join(self.text.split()).encode()).hexdigest()

    @property
    def fingerprint(self) -> str:
        """Text AND links. Pages that read the same but lead elsewhere are not copies."""
        links = "\n".join(sorted(k.url for k in self.links))
        return hashlib.md5(f"{self.digest}\n{links}".encode()).hexdigest()


def clean_url(url: str, base: str = "") -> str:
    """Absolute http(s) URL without fragment, session ids or tracking. '' if unusable."""
    url = url.strip()
    if not url or url.startswith(("#", "javascript:", "mailto:", "tel:", "data:", "blob:")):
        return ""
    try:
        url = safe_url_string(urljoin(base, url) if base else url)
        parts = urlsplit(url)
        if parts.scheme not in ("http", "https") or not clean_host(parts.hostname or ""):
            return ""
        _ = parts.port
    except ValueError:
        return ""
    if parts.query and any(k.lower() in SESSION_KEYS for k, _ in parse_qsl(parts.query, keep_blank_values=True)):
        drop = [k for k, _ in parse_qsl(parts.query, keep_blank_values=True) if k.lower() in SESSION_KEYS]
        url = url_query_cleaner(url, drop, remove=True)
        parts = urlsplit(url)
    path = re.sub(r";jsessionid=[^/?#]*", "", parts.path, flags=re.I) or "/"
    query = f"?{parts.query}" if parts.query else ""
    return f"{parts.scheme}://{parts.netloc.lower()}{path}{query}"


def url_key(url: str) -> int:
    """Same page, same key: ignores scheme, www, query order and percent style."""
    canon = re.sub(r"^https?://(www\.)?", "", canonicalize_url(url)).rstrip("/")
    return int.from_bytes(hashlib.blake2b(canon.encode(), digest_size=8).digest(), "big", signed=True)


def host_of(url: str) -> str:
    try:
        return clean_host(urlsplit(url).hostname or "")
    except ValueError:
        return ""


def link_kind(url: str) -> str:
    if url.endswith("/"):
        return "page"
    name = urlsplit(url).path.rsplit("/", 1)[-1].lower()
    return "file" if "." in name and name.rsplit(".", 1)[-1] in FILE_EXT else "page"


def is_trap(url: str) -> bool:
    """Endless link generators: very long, very deep, or repeating paths."""
    if len(url) > 700:
        return True
    parts = [p for p in urlsplit(url).path.split("/") if p]
    return len(parts) > 16 or any(parts.count(p) > 2 for p in set(parts))


def url_shape(url: str) -> str:
    """/news/123?page=4 -> /news/#?page (katana's filter-similar idea)."""
    parts = urlsplit(url)
    path = re.sub(r"\d+|[0-9a-f]{12,}", "#", unquote(parts.path))
    return path + "?" + "&".join(sorted({k for k, _ in parse_qsl(parts.query, keep_blank_values=True)}))


def unwrap(url: str) -> str:
    """Search engines link through /redirect?url=...; return the real target."""
    for _, value in parse_qsl(urlsplit(url).query):
        if value.startswith(("http://", "https://")):
            return value
    return url


def _squash(value: str) -> str:
    return " ".join(value.split())


def parse(html: str, url: str, truncated: bool = False) -> Page:
    page = Page(url=url, truncated=truncated)
    if len(html) > HUGE:
        return _scan(html, page)
    try:
        doc = lxml.html.fromstring(html.encode("utf-8", "replace"), parser=lxml.html.HTMLParser(encoding="utf-8", huge_tree=True))
    except (etree.ParserError, etree.XMLSyntaxError, ValueError):
        page.text = page.own_text = _squash(unescape(_TAG.sub(" ", html)))
        return page
    base = urljoin(url, next(iter(doc.xpath("//base/@href")), "") or "")
    page.title = _squash(next(iter(doc.xpath("//title/text()")), "") or "")[:400]
    page.scripts = len(doc.xpath("//script"))
    page.media = len(doc.xpath("//img|//video|//canvas|//picture|//svg|//object|//embed"))
    page.password = bool(doc.xpath("//input[translate(@type,'PASWORD','pasword')='password']"))
    page.frames = [urljoin(base, s.strip()) for s in doc.xpath("//iframe/@src|//frame/@src") if s.strip()]
    for content in doc.xpath("//meta[translate(@http-equiv,'REFSH','refsh')='refresh']/@content"):
        found = re.search(r"url\s*=\s*['\"]?([^'\";]+)", content, re.I)
        page.refresh = urljoin(base, found.group(1).strip()) if found else page.refresh
    for src in doc.xpath("//link[contains(translate(@rel,'STYLEH','styleh'),'stylesheet')]/@href|//script/@src|//img/@src"):
        absolute = clean_url(src, base)
        if absolute and absolute not in page.assets and len(page.assets) < 40:
            page.assets.append(absolute)
    seen: dict[str, Link] = {}
    for node in doc.xpath("//a[@href]|//area[@href]|//iframe[@src]|//frame[@src]"):
        target = clean_url(node.get("href") or node.get("src") or "", base)
        if not target:
            continue
        label = _squash(node.text_content() or "") or node.get("title") or " ".join(node.xpath(".//img/@alt"))
        old = seen.get(target)
        if old is None:
            seen[target] = Link(target, _squash(label)[:300], link_kind(target))
        elif not old.anchor:
            old.anchor = _squash(label)[:300]
    page.links = list(seen.values())
    etree.strip_elements(doc, "script", "style", "noscript", "template", "svg", etree.Comment, with_tail=False)
    page.headings = [h for h in (_squash(n.text_content()) for n in doc.xpath("//h1|//h2|//h3")) if h][:80]
    body = doc.xpath("//body") or [doc]
    page.text = _squash(" ".join(body[0].xpath(".//text()")))
    page.own_text = _squash(" ".join(body[0].xpath(".//text()[not(ancestor::a)]")))
    description = next(iter(doc.xpath("//meta[@name='description']/@content")), "")
    if description:
        page.text += " " + _squash(description)
    return page


def _scan(html: str, page: Page) -> Page:
    """For giant listings (a PyPI mirror's /simple/ is ~40 MB): no DOM."""
    title = re.search(r"<title[^>]*>(.*?)</title>", html[:200_000], re.I | re.S)
    page.title = _squash(unescape(title.group(1)))[:400] if title else ""
    seen, parts = {}, urlsplit(page.url)
    root = f"{parts.scheme}://{parts.netloc.lower()}"
    folder = root + (parts.path.rsplit("/", 1)[0] + "/")
    for match in _ANCHOR.finditer(html):
        href, label = match[1] or match[2] or match[3] or "", match[4]
        if _PLAIN.match(href) and ".." not in href and "//" not in href and "/./" not in href:
            target = root + href if href[0] == "/" else folder + href
        else:
            target = clean_url(unescape(href), page.url)
        if target and target not in seen:
            label = unescape(_TAG.sub(" ", label)) if "<" in label or "&" in label else label
            seen[target] = Link(target, _squash(label)[:300], link_kind(target))
    page.links = list(seen.values())
    page.text = _squash(unescape(_TAG.sub(" ", re.sub(r"<(script|style)\b.*?</\1>", " ", html, flags=re.I | re.S))))
    page.own_text = page.title
    return page


def main_text(html: str) -> str:
    """The article itself without menus, for cleaner tags. Empty when unsure."""
    if len(html) > 1_500_000:
        return ""
    try:
        import trafilatura
        return trafilatura.extract(html, include_comments=False, include_tables=True, no_fallback=True) or ""
    except Exception:  # noqa: BLE001 - a tagging aid must never lose the page
        return ""


def section_of(html: str, term: Term) -> str:
    """id of the closest section above the first mention, for page#section links."""
    if len(html) > HUGE:
        return ""
    try:
        doc = lxml.html.fromstring(html.encode("utf-8", "replace"), parser=lxml.html.HTMLParser(encoding="utf-8"))
        etree.strip_elements(doc, "script", "style", "noscript", "template", "svg", etree.Comment, with_tail=False)
    except (etree.ParserError, etree.XMLSyntaxError, ValueError):
        return ""
    current, wrappers = "", {"html", "body", "main"}
    for node in (doc.xpath("//body") or [doc])[0].iter():
        if isinstance(node.tag, str):
            mark = node.get("id") or (node.get("name") if node.tag == "a" else "")
            if mark and node.tag not in wrappers and node.tag in ("h1", "h2", "h3", "h4", "section", "article", "div", "a", "dt", "tr", "li"):
                current = mark
        for piece in (node.text, None):
            if piece and term.in_words(" ".join(tokens(piece))):
                inside = node.xpath("ancestor-or-self::*[@id][1]/@id")
                wrapper = inside[0] if inside else ""
                return current or wrapper
    return ""

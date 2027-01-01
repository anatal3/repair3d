"""HTML in; words, sections and links out.

Two texts are kept on purpose. ``text`` is every visible word, because a term
that only appears in a directory listing or a menu must still be found.
``main`` is trafilatura's article text, used for tagging, where menus are noise.
"""
from __future__ import annotations

import posixpath
import re
from dataclasses import dataclass, field
from urllib.parse import parse_qsl, quote, unquote, urlencode, urljoin, urlsplit, urlunsplit

from lxml import etree, html as lxml_html

try:
    import trafilatura
except ImportError:  # tagging then uses the full text
    trafilatura = None

SKIP = {"script", "style", "noscript", "template", "svg", "head", "iframe", "object", "canvas"}
BLOCK = {
    "address", "article", "aside", "blockquote", "br", "dd", "div", "dl", "dt", "fieldset",
    "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header",
    "hr", "li", "main", "nav", "ol", "option", "p", "pre", "section", "table", "td", "th",
    "tr", "ul",
}
HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
ANCHORABLE = HEADINGS | {"dt", "section", "article", "li", "tr"}
MAX_TEXT = 600_000
MAX_LINKS = 4000
MAX_SECTIONS = 500
_SPACE = re.compile(r"[^\S\n]+")
_TRACKING = re.compile(r"^(utm_|fbclid$|gclid$|yclid$|_ga$|ref_src$|mc_)", re.I)
_SESSION = re.compile(r"^(phpsessid|jsessionid|sid|sessionid|aspsessionid\w*)$", re.I)
FILE_TYPES = re.compile(
    r"\.(zip|rar|7z|gz|tgz|bz2|xz|zst|tar|iso|img|exe|msi|apk|aab|ipa|dmg|pkg|deb|rpm|whl|egg|gem|"
    r"jar|war|crate|nupkg|bin|run|appimage|mp3|mp4|mkv|avi|mov|webm|flac|wav|ogg|m4a|m3u8|ts|"
    r"jpe?g|png|gif|webp|svg|ico|bmp|tiff?|woff2?|ttf|otf|eot|css|js|mjs|map|pdf|docx?|xlsx?|pptx?|epub)$",
    re.I,
)


@dataclass
class Doc:
    url: str
    title: str = ""
    descr: str = ""
    text: str = ""
    main: str = ""
    sections: list[dict] = field(default_factory=list)  # {at, id, title}
    links: list[tuple[str, str]] = field(default_factory=list)  # (url, anchor)
    frames: list[str] = field(default_factory=list)
    assets: list[str] = field(default_factory=list)
    foreign_assets: int = 0
    scripts: int = 0
    images: int = 0
    passwords: int = 0
    refresh: str = ""
    raw: str = field(default="", repr=False)  # markup, kept only until add_main() has run

    @property
    def shell(self) -> bool:
        """True for pages that are drawn entirely by JavaScript."""
        return self.scripts > 0 and len(self.text) < 200 and len(self.links) < 3


# -------------------------------------------------------------------- URLs
def clean_url(href: str, base: str | None = None) -> str | None:
    """Absolute http(s) URL without fragment, tracking or session parameters."""
    href = (href or "").strip()
    if not href or href.startswith(("#", "javascript:", "mailto:", "tel:", "data:")):
        return None
    try:
        parts = urlsplit(urljoin(base, href) if base else href)
        host = (parts.hostname or "").rstrip(".").lower()
        port = parts.port
    except ValueError:
        return None
    if parts.scheme not in ("http", "https") or not host or "." not in host and host != "localhost":
        return None
    try:
        host = host.encode("idna").decode() if not host.isascii() else host
    except UnicodeError:
        return None
    if port and port != (443 if parts.scheme == "https" else 80):
        host = f"{host}:{port}"
    path = quote(unquote(parts.path), safe="/:@!$&'()*+,;=~-._%") or "/"
    if "/../" in path or path.endswith("/.."):
        path = posixpath.normpath(path) + ("/" if path.endswith("/") else "")
    query = urlencode(
        [(k, v) for k, v in parse_qsl(parts.query, keep_blank_values=True)
         if not _TRACKING.match(k) and not _SESSION.match(k)]
    )
    url = urlunsplit((parts.scheme, host, path, query, ""))
    return url if len(url) <= 1500 else None


def host_of(url: str) -> str:
    """Site identity: host without www, with the port only when it is unusual."""
    parts = urlsplit(url)
    host = (parts.hostname or "").lower().removeprefix("www.")
    try:
        port = parts.port
    except ValueError:
        port = None
    return f"{host}:{port}" if port and port not in (80, 443) else host


def url_key(url: str) -> str:
    """Same page = same key: ignores scheme, www and parameter order."""
    parts = urlsplit(url)
    query = "&".join(sorted(parts.query.split("&"))) if parts.query else ""
    path = unquote(parts.path) or "/"
    return host_of(url) + path + (f"?{query}" if query else "")


def is_file(url: str) -> bool:
    return bool(FILE_TYPES.search(urlsplit(url).path))


def path_words(url: str) -> str:
    parts = urlsplit(url)
    return re.sub(r"[/\-_.+=&?]+", " ", unquote(f"{parts.path} {parts.query}")).strip()


# -------------------------------------------------------------------- HTML
def parse(markup: str | bytes, url: str) -> Doc:
    doc = Doc(url=url)
    data = markup.encode("utf-8", "replace") if isinstance(markup, str) else markup
    if not data.strip():
        return doc
    encoding = "utf-8" if isinstance(markup, str) else None
    parser = lxml_html.HTMLParser(encoding=encoding, huge_tree=True)
    try:
        root = lxml_html.document_fromstring(data, parser=parser)
    except (etree.ParserError, etree.XMLSyntaxError, ValueError):
        return doc

    base = url
    for tag in root.iter("base"):
        if tag.get("href"):
            base = urljoin(url, tag.get("href"))
        break

    title = root.find(".//title")
    doc.title = _one_line("".join(title.itertext()) if title is not None else "")[:300]
    for meta in root.iter("meta"):
        name = (meta.get("name") or meta.get("property") or "").lower()
        if name in ("description", "og:description") and not doc.descr:
            doc.descr = _one_line(meta.get("content") or "")[:500]
        elif name == "og:title" and not doc.title:
            doc.title = _one_line(meta.get("content") or "")[:300]
        elif (meta.get("http-equiv") or "").lower() == "refresh":
            target = re.search(r"url\s*=\s*['\"]?([^'\";]+)", meta.get("content") or "", re.I)
            doc.refresh = clean_url(target.group(1), base) or "" if target else ""

    _collect_assets(root, base, doc)
    _collect_links(root, base, doc)
    _collect_text(root, doc)
    return doc


def add_main(doc: Doc) -> Doc:
    """Fill in the article text. Slower than parse(), so only for pages that are being saved."""
    if trafilatura is not None and doc.raw and len(doc.text) > 400:
        try:
            doc.main = trafilatura.extract(doc.raw, include_comments=False, favor_recall=True) or ""
        except Exception:  # malformed markup must never lose the page itself
            doc.main = ""
    doc.raw = ""
    return doc


def _one_line(value: str) -> str:
    return re.sub(r"\s+", " ", value).strip()


def _collect_assets(root, base: str, doc: Doc) -> None:
    own = host_of(base)
    for el in root.iter("script", "link", "img", "iframe", "frame", "input"):
        if el.tag == "input":
            doc.passwords += (el.get("type") or "").lower() == "password"
            continue
        src = el.get("src") or (el.get("href") if el.tag == "link" else None)
        if el.tag in ("iframe", "frame"):
            if src:
                doc.frames.append(src.strip())
            continue
        doc.scripts += el.tag == "script"
        doc.images += el.tag == "img"
        if el.tag == "link" and "stylesheet" not in (el.get("rel") or "").lower():
            continue
        target = clean_url(src, base) if src else None
        if not target:
            continue
        if host_of(target) == own or host_of(target).endswith("." + own):
            if target not in doc.assets and len(doc.assets) < 40:
                doc.assets.append(target)
        else:
            doc.foreign_assets += 1


def _collect_links(root, base: str, doc: Doc) -> None:
    seen: dict[str, int] = {}
    for el in root.iter("a", "area"):
        target = clean_url(el.get("href"), base)
        if not target:
            continue
        anchor = _one_line(" ".join(el.itertext()) or el.get("title") or el.get("alt") or "")[:200]
        if not anchor:
            anchor = next((_one_line(i.get("alt") or "")[:200] for i in el.iter("img") if i.get("alt")), "")
        if target in seen:
            index = seen[target]
            if anchor and not doc.links[index][1]:
                doc.links[index] = (target, anchor)
            continue
        if len(doc.links) >= MAX_LINKS:
            break
        seen[target] = len(doc.links)
        doc.links.append((target, anchor))


def _collect_text(root, doc: Doc) -> None:
    body = root.find("body")
    body = root if body is None else body
    out: list[str] = []
    size = 0
    last = "\n"

    def add(chunk: str | None) -> None:
        nonlocal size, last
        if not chunk or size >= MAX_TEXT:
            return
        chunk = _SPACE.sub(" ", chunk.replace("\n", " ").replace("\r", " "))
        if last in " \n":
            chunk = chunk.lstrip(" ")
        if chunk:
            out.append(chunk)
            size += len(chunk)
            last = chunk[-1]

    def newline() -> None:
        nonlocal size, last
        if last != "\n":
            out.append("\n")
            size += 1
            last = "\n"

    walker = etree.iterwalk(body, events=("start", "end"))
    for event, el in walker:
        tag = el.tag if isinstance(el.tag, str) else None
        if event == "start":
            if tag is None or tag in SKIP or el.get("hidden") is not None and tag != "div":
                walker.skip_subtree()
                continue
            if tag in BLOCK:
                newline()
            if tag in ANCHORABLE and len(doc.sections) < MAX_SECTIONS:
                _open_section(el, tag, size, doc)
            add(el.text)
            if tag == "img" and el.get("alt"):
                add(f" {el.get('alt')} ")
        else:
            if tag in BLOCK:
                newline()
            if el is not body:
                add(el.tail)
    doc.text = "".join(out).strip("\n")


def _open_section(el, tag: str, at: int, doc: Doc) -> None:
    anchor = el.get("id") or ""
    if tag in HEADINGS:
        if not anchor:
            inner = el.xpath(".//*[@id or @name][1]")
            anchor = (inner[0].get("id") or inner[0].get("name")) if inner else ""
        if not anchor:
            parent = el.getparent()
            if parent is not None and parent.tag in ("section", "article", "div") and parent.get("id"):
                anchor = parent.get("id")
        doc.sections.append({"at": at, "id": anchor, "title": _one_line("".join(el.itertext()))[:160]})
    elif anchor:
        doc.sections.append({"at": at, "id": anchor, "title": _one_line("".join(el.itertext()))[:80]})


def section_at(sections: list[dict], position: int) -> dict | None:
    """The last section that starts at or before a character position."""
    found = None
    for section in sections:
        if section["at"] > position:
            break
        found = section
    return found

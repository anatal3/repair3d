"""HTML -> words, links, sections.

Two views of the same page are kept. The full visible text (lxml) is indexed so
that nothing on the page is missed, including directory listings. trafilatura's
main text is used for the summary and gives article words more weight in tags.
"""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from html import unescape
from urllib.parse import urljoin

import lxml.html
import trafilatura
from lxml import etree

from . import fa, urls

MAX_TEXT = 3_000_000
MAX_LINKS = 1500

_SKIP = {"script", "style", "noscript", "template", "svg", "head", "iframe", "object"}
_BLOCK = {"p", "div", "li", "ul", "ol", "tr", "td", "th", "table", "section", "article",
          "header", "footer", "nav", "main", "aside", "br", "hr", "pre", "form", "dl", "dt",
          "dd", "h1", "h2", "h3", "h4", "h5", "h6", "option", "figure", "blockquote"}
_META_CHARSET = re.compile(rb"""<meta[^>]+charset\s*=\s*["']?\s*([\w-]+)""", re.I)
_XML_DECLARATION = re.compile(r"^\s*<\?xml[^>]*\?>", re.I)
_JS_ROOTS = {"root", "app", "__next", "__nuxt", "__gatsby", "svelte", "q-app"}
_JS_HINT = re.compile(r"enable javascript|javascript (?:is )?(?:required|disabled)|جاوا ?اسکریپت", re.I)


@dataclass
class Page:
    url: str
    title: str = ""
    description: str = ""
    text: str = ""
    main_text: str = ""
    forms: str = ""
    section: str = ""
    links: list[tuple[str, str]] = field(default_factory=list)
    marks: list[list] = field(default_factory=list)
    assets: list[str] = field(default_factory=list)
    iframes: list[str] = field(default_factory=list)
    internal_links: int = 0
    images: int = 0
    has_password: bool = False
    needs_js: bool = False
    links_cut: int = 0


def decode(body: bytes, content_type: str = "") -> str:
    """Bytes -> text, with windows-1256 as the fallback for old Persian sites.

    UTF-8 is tried first whatever the page declares: httpx converts old pages to
    UTF-8 but leaves their charset tag alone, and text in a legacy encoding is
    practically never valid UTF-8 by accident.
    """
    declared = re.search(r"charset=([\w-]+)", content_type or "", re.I)
    in_page = _META_CHARSET.search(body[:4096])
    candidates = [
        "utf-8",
        declared.group(1) if declared else None,
        in_page.group(1).decode("ascii", "ignore") if in_page else None,
        "windows-1256",
    ]
    for name in candidates:
        if not name:
            continue
        try:
            return body.decode(name)
        except (LookupError, UnicodeDecodeError):
            continue
    return body.decode("utf-8", "replace")


def _squash(text: str) -> str:
    return " ".join(text.split())


def _parse(html: str):
    html = _XML_DECLARATION.sub("", html.replace("\x00", ""))
    if not html.strip():
        return None
    try:
        root = lxml.html.document_fromstring(html)
    except (etree.ParserError, etree.XMLSyntaxError, ValueError):
        return None
    etree.strip_tags(root, etree.Comment, etree.ProcessingInstruction)
    return root


def _walk(root) -> tuple[str, list[list]]:
    """Visible text plus [offset, element id] marks for jumping to a section."""
    pieces: list[str] = []
    marks: list[list] = []
    size = 0

    def add(chunk: str) -> None:
        nonlocal size
        pieces.append(chunk)
        size += len(chunk)

    walker = etree.iterwalk(root, events=("start", "end"))
    for event, element in walker:
        tag = element.tag if isinstance(element.tag, str) else ""
        if event == "start":
            if tag in _SKIP or element.get("hidden") is not None:
                walker.skip_subtree()
                element.set("data-rz-skip", "1")
                continue
            if tag in _BLOCK and pieces and pieces[-1] != "\n":
                add("\n")
            name = element.get("id") or (element.get("name") if tag == "a" else None)
            if name and len(marks) < 2000 and " " not in name and len(name) < 120:
                marks.append([size, name])
            text = element.text
        else:
            if tag in _BLOCK and pieces and pieces[-1] != "\n":
                add("\n")
            text = element.tail
        if text and (text := _squash(fa.clean(text))):
            add(text + " ")
        if size > MAX_TEXT:
            break
    return "".join(pieces).strip("\n"), marks


def _breadcrumb(root) -> str:
    found = root.xpath(
        "//*[contains(@class,'breadcrumb') or contains(@id,'breadcrumb') "
        "or contains(translate(@aria-label,'B','b'),'breadcrumb')]"
    )
    for element in found[:3]:
        parts = [_squash(fa.clean(a.text_content())) for a in element.xpath(".//a|.//li[not(.//a)]")]
        parts = [p for p in parts if 0 < len(p) < 80]
        if parts:
            return " › ".join(dict.fromkeys(parts))[:200]
    for script in root.xpath("//script[@type='application/ld+json']")[:10]:
        try:
            data = json.loads(script.text or "")
        except ValueError:
            continue
        nodes = data if isinstance(data, list) else data.get("@graph", [data]) if isinstance(data, dict) else []
        for node in nodes:
            if isinstance(node, dict) and node.get("@type") == "BreadcrumbList":
                names = []
                for item in node.get("itemListElement") or []:
                    if isinstance(item, dict):
                        inner = item.get("item")
                        names.append(item.get("name") or (inner.get("name") if isinstance(inner, dict) else ""))
                names = [_squash(fa.clean(str(n))) for n in names if n]
                if names:
                    return " › ".join(names)[:200]
    return ""


def _meta(root, *names: str) -> str:
    for name in names:
        for value in root.xpath("//meta[@name=$n or @property=$n]/@content", n=name):
            if value.strip():
                return _squash(fa.clean(value))[:600]
    return ""


def _links(root, base: str, page_url: str, keep=None) -> tuple[list[tuple[str, str]], int]:
    """Unique page links. When there are too many, links matching keep() win."""
    found: dict[str, str] = {}
    own = urls.normalize(page_url)
    for element in root.iter("a", "area", "link", "frame", "iframe"):
        if element.tag == "link":
            if (element.get("rel") or "").lower() != "next":
                continue
            href, anchor = element.get("href"), ""
        elif element.tag in ("frame", "iframe"):
            href, anchor = element.get("src"), element.get("title") or ""
        else:
            href = element.get("href")
            anchor = element.text_content() if element.tag == "a" else element.get("alt") or ""
            anchor = anchor.strip() or element.get("title") or element.get("aria-label") or ""
        if not href or href.startswith(("#", "javascript:", "mailto:", "tel:", "data:")):
            continue
        target = urls.normalize(href, base)
        if not target or target == own:
            continue
        anchor = _squash(fa.clean(anchor))[:200]
        if len(anchor) > len(found.get(target, "")) or target not in found:
            found[target] = anchor
    items = list(found.items())
    cut = max(0, len(items) - MAX_LINKS)
    if cut and keep:
        wanted = [i for i in items if keep(*i)]
        rest = [i for i in items if not keep(*i)]
        items = wanted + rest[: max(0, MAX_LINKS - len(wanted))]
    elif cut:
        items = items[:MAX_LINKS]
    return items, cut


_ANCHOR = re.compile(r"""<a\s[^>]*?href\s*=\s*["']?([^"'\s>]+)["']?[^>]*>(.*?)</a>""", re.I | re.S)
_TITLE = re.compile(r"<title[^>]*>(.*?)</title>", re.I | re.S)
_TAGS = re.compile(r"<[^>]+>")
HUGE = 6_000_000


def _huge_listing(html: str, url: str, keep) -> Page:
    """Package indexes can hold hundreds of thousands of links in one page.

    Building a DOM for that needs gigabytes, so links are read with one regular
    expression. Every link naming the term is kept; the rest is capped.
    """
    page = Page(url=url, section=urls.path_section(url))
    title = _TITLE.search(html)
    page.title = _squash(fa.clean(unescape(title.group(1)))) if title else urls.path_section(url)
    names: list[str] = []
    size = total = 0
    found: dict[str, str] = {}
    for match in _ANCHOR.finditer(html):
        total += 1
        href, name = unescape(match.group(1)), _squash(unescape(_TAGS.sub("", match.group(2))))
        if size < MAX_TEXT:
            names.append(name)
            size += len(name) + 1
        if len(found) < MAX_LINKS or (keep and keep(href, name)):
            target = urls.normalize(href, url)
            if target:
                found.setdefault(target, name[:200])
    page.text = fa.normalize("\n".join(names))
    page.links = list(found.items())
    page.links_cut = max(0, total - len(found))
    page.internal_links = len(page.links)
    page.description = page.text[:240].replace("\n", " ")
    return page


def extract(html: str, url: str, *, content_type: str = "", keep=None) -> Page:
    page = Page(url=url)
    is_html = "html" in content_type.lower() or "<" in html[:2000]
    if is_html and len(html) > HUGE:
        return _huge_listing(html, url, keep)
    if not is_html:
        cleaned = "\n".join(_squash(line) for line in fa.clean(html[:MAX_TEXT]).splitlines())
        page.text, page.main_text = cleaned, cleaned
        page.title = urls.path_section(url) or urls.host_of(url)
        page.section = urls.path_section(url)
        page.forms = fa.alternate_forms(cleaned[:400_000])
        page.text = page.text.replace(fa.ZWNJ, " ")
        return page
    root = _parse(html)
    if root is None:
        return page
    base = url
    for href in root.xpath("//base/@href")[:1]:
        base = urljoin(url, href.strip())

    titles = root.xpath("//title")
    page.title = _squash(fa.clean(titles[0].text_content()))[:300] if titles else ""
    if not page.title:
        page.title = _meta(root, "og:title", "twitter:title")
    if not page.title:
        headings = root.xpath("//h1")
        page.title = _squash(fa.clean(headings[0].text_content()))[:300] if headings else ""
    page.description = _meta(root, "description", "og:description")
    page.section = _meta(root, "article:section") or _breadcrumb(root) or urls.path_section(url)
    page.links, page.links_cut = _links(root, base, url, keep)
    own_host = urls.host_of(url)
    page.internal_links = sum(1 for u, _ in page.links if urls.host_of(u) == own_host)
    page.iframes = [s for s in root.xpath("//iframe/@src|//frame/@src") if s][:10]
    page.has_password = bool(root.xpath("//input[translate(@type,'PASWORD','pasword')='password']"))
    page.images = len(root.xpath("//img"))
    sources = root.xpath("//link[contains(@rel,'stylesheet')]/@href|//script/@src|//img/@src")
    page.assets = list(dict.fromkeys(
        a for a in (urls.normalize(s, base) for s in sources[:60]) if a
    ))
    scripts = root.xpath("//script")
    roots = {(e.get("id") or "").lower() for e in root.xpath("//body//*[@id]")[:200]}
    hint = " ".join(e.text_content() for e in root.xpath("//noscript")[:5])

    text, page.marks = _walk(root)
    page.forms = fa.alternate_forms(text[:400_000])
    page.text = text.replace(fa.ZWNJ, " ")
    page.needs_js = len(page.text) < 200 and bool(scripts) and (
        bool(roots & _JS_ROOTS) or bool(_JS_HINT.search(hint)) or len(page.text) < 20
    )
    if len(html) < 1_500_000 and len(page.text) > 200:
        try:
            main = trafilatura.extract(
                html, include_comments=False, include_tables=True, favor_recall=True
            )
        except Exception:  # noqa: BLE001 - extraction must never lose a page
            main = None
        page.main_text = _squash(fa.clean(main or "")).replace(fa.ZWNJ, " ")
    if not page.description:
        page.description = (page.main_text or page.text)[:240].replace("\n", " ")
    return page


def section_anchor(page_text: str, marks: list[list], term: str) -> str:
    """Id of the section that contains the first match, for url#section links."""
    tokens = fa.words(fa.normalize(term).lower())
    if not tokens or not marks:
        return ""
    pattern = r"[\W_]+".join(re.escape(t) for t in tokens)
    match = re.search(rf"(?<![^\W_]){pattern}", page_text, re.I)
    if not match:
        return ""
    best = ""
    for offset, name in marks:
        if offset > match.start():
            break
        if offset > 0:
            best = name
    return best

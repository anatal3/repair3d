"""HTML to words, links and assets (parsing by selectolax/Lexbor).

trafilatura was evaluated and rejected here: it removes navigation, tables and
link lists as boilerplate, which is exactly where a package folder is listed.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import parse_qsl, unquote, urlsplit

from selectolax.lexbor import LexborHTMLParser

from .text import Term, clean, fold
from .urls import is_asset, normalize

MAX_TEXT = 2_000_000
MAX_LINKS = 5000

_SCRIPT_URL = re.compile(r"https?:(?:\\?/){2}[^\s\"'<>\\]{4,600}")
_REFRESH = re.compile(r"url\s*=\s*['\"]?([^'\";]+)", re.I)
_JS_JUMP = re.compile(r"(?:location(?:\.href)?\s*=|location\.(?:replace|assign)\()\s*['\"]([^'\"]+)")


@dataclass
class Link:
    url: str
    anchor: str


@dataclass
class Page:
    title: str = ""
    description: str = ""
    keywords: str = ""
    headings: str = ""
    text: str = ""
    links: list[Link] = field(default_factory=list)
    assets: list[str] = field(default_factory=list)
    frames: list[str] = field(default_factory=list)
    jumps: list[str] = field(default_factory=list)
    scripts: int = 0
    password: bool = False
    noscript: str = ""
    partial: bool = False


def _meta(tree: LexborHTMLParser, *names: str) -> str:
    for node in tree.css("meta"):
        attributes = node.attributes
        name = (attributes.get("name") or attributes.get("property") or "").lower()
        if name in names and attributes.get("content"):
            return clean(attributes["content"] or "")[:600]
    return ""


def parse(html: str, base: str) -> Page:
    page = Page()
    if not html.strip():
        return page
    if "<" not in html[:2000]:
        page.text = clean(html[:MAX_TEXT])
        return page
    tree = LexborHTMLParser(html)
    base_node = tree.css_first("base[href]")
    if base_node is not None:
        base = normalize(base_node.attributes.get("href") or "", base) or base

    title = tree.css_first("title")
    page.title = clean(title.text())[:300] if title is not None else ""
    page.description = _meta(tree, "description", "og:description")
    page.keywords = _meta(tree, "keywords")
    page.password = tree.css_first("input[type=password]") is not None

    scripts = tree.css("script")
    page.scripts = len(scripts)
    page.noscript = clean(" ".join(node.text() for node in tree.css("noscript")))[:500]

    seen: set[str] = set()

    def asset(raw: str | None) -> None:
        url = normalize(raw or "", base) if raw and not raw.startswith("data:") else ""
        if url and url not in seen:
            seen.add(url)
            page.assets.append(url)

    for node in tree.css("link[rel=stylesheet][href]"):
        asset(node.attributes.get("href"))
    for node in scripts:
        asset(node.attributes.get("src"))
        jump = _JS_JUMP.search(node.text() or "") if not node.attributes.get("src") else None
        if jump:
            page.jumps.append(jump.group(1))
    for node in tree.css("img[src]"):
        asset(node.attributes.get("src"))

    for node in tree.css("iframe[src], frame[src]"):
        page.frames.append((node.attributes.get("src") or "").strip())
    for node in tree.css("meta[http-equiv]"):
        if (node.attributes.get("http-equiv") or "").lower() == "refresh":
            target = _REFRESH.search(node.attributes.get("content") or "")
            if target:
                page.jumps.append(target.group(1).strip())

    links: dict[str, Link] = {}
    for node in tree.css("a[href], area[href], iframe[src], frame[src], link[rel=next][href]"):
        attributes = node.attributes
        raw = (attributes.get("href") or attributes.get("src") or "").strip()
        if not raw or raw.startswith(("#", "mailto:", "tel:", "javascript:", "data:", "sms:", "intent:")):
            continue
        url = normalize(raw, base)
        if not url:
            continue
        anchor = clean(node.text(separator=" "))[:200]
        if not anchor:
            image = node.css_first("img[alt]")
            anchor = clean(attributes.get("title") or attributes.get("aria-label") or "")[:200]
            if not anchor and image is not None:
                anchor = clean(image.attributes.get("alt") or "")[:200]
        known = links.get(url)
        if known is None:
            if len(links) < MAX_LINKS:
                links[url] = Link(url, anchor)
            else:
                page.partial = True
        elif anchor and anchor not in known.anchor:
            known.anchor = f"{known.anchor} {anchor}".strip()[:200]
    for jump in page.jumps:
        url = normalize(jump, base)
        if url and url not in links:
            links[url] = Link(url, "")
    page.links = list(links.values())

    page.headings = clean(" . ".join(node.text(separator=" ") for node in tree.css("h1, h2, h3")))[:4000]
    for tag in ("script", "style", "noscript", "template", "svg"):
        for node in tree.css(tag):
            node.decompose()
    body = tree.body
    page.text = clean(body.text(separator=" "))[:MAX_TEXT] if body is not None else ""
    return page


_ANCHOR = re.compile(r"<a\s[^>]*?href\s*=\s*[\"']?([^\"'\s>]+)[^>]*>([^<]{0,300})", re.I)


def parse_listing(html: str, base: str, term: Term) -> Page:
    """Very long listings, e.g. the index of a whole PyPI mirror (tens of MB).

    All names go into the text, so later searches find them. Links are kept for
    names that match the current term plus the first few thousand; ``partial``
    marks the page so a search for another term reads it again.
    """
    page = Page(partial=True)
    title = re.search(r"<title[^>]*>(.*?)</title>", html[:20_000], re.I | re.S)
    page.title = clean(title.group(1))[:300] if title else ""
    names: list[str] = []
    for match in _ANCHOR.finditer(html):
        name = match.group(2)
        names.append(name)
        wanted = False
        if all(word in fold(f"{name} {match.group(1)}") for word in term.words):
            wanted = term.level(f"{name} {match.group(1)}") > 0
        if wanted or len(page.links) < 2000:
            url = normalize(match.group(1), base)
            if url:
                page.links.append(Link(url, clean(name)[:200]))
    page.text = clean(" ".join(names))[:20_000_000]
    return page


def unwrap(url: str) -> str:
    """Target of a redirect-style link such as ``/go?url=https://site.ir/``."""
    for _, value in parse_qsl(urlsplit(url).query):
        if value.startswith(("http://", "https://")):
            return normalize(value) or url
    return url


def search_results(html: str, page: Page, own: str) -> list[Link]:
    """Outside links on a search results page.

    Bertina streams results inside hidden React segments, so hidden nodes are
    read as normal links and script payloads are used when no link is found.
    """
    found: dict[str, Link] = {}

    def keep(url: str, anchor: str) -> None:
        url = unwrap(url)
        host = urlsplit(url).netloc.lower()
        if host and not host.endswith(own) and not is_asset(url) and url not in found:
            found[url] = Link(url, anchor)

    for link in page.links:
        keep(link.url, link.anchor)
    if not found:
        for raw in _SCRIPT_URL.findall(html):
            url = normalize(unquote(raw.replace("\\/", "/")))
            if url:
                keep(url, "")
    return list(found.values())

"""HTML -> title, sections (with their #anchor), links and assets, using lxml."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import urljoin

import lxml.etree as etree
import lxml.html as LH

from config import canonical

SKIP = {"script", "style", "noscript", "template", "svg", "head"}
BLOCK = {"p", "div", "li", "tr", "td", "th", "br", "section", "article", "table", "ul", "ol", "dd", "dt", "pre", "h1", "h2", "h3", "h4", "h5", "h6", "option"}
HEAD = re.compile(r"^h[1-6]$")


@dataclass
class Page:
    title: str = ""
    sections: list = field(default_factory=list)   # (anchor, heading, text)
    links: list = field(default_factory=list)      # (url, anchor text)
    assets: list = field(default_factory=list)
    iframes: list = field(default_factory=list)
    scripts: int = 0
    password: bool = False
    refresh: str = ""

    @property
    def text(self) -> str:
        return " ".join(s[2] for s in self.sections)


def decode(body: bytes, content_type: str = "") -> str:
    tried = re.findall(r"charset=[\"']?([\w-]+)", content_type, re.I)
    tried += [m.decode("ascii", "ignore") for m in re.findall(rb"charset=[\"']?([\w-]+)", body[:4096], re.I)]
    for enc in tried + ["utf-8", "windows-1256"]:
        try:
            return body.decode(enc)
        except (UnicodeDecodeError, LookupError):
            continue
    return body.decode(tried[0] if tried and tried[0].lower() != "utf-8" else "utf-8", "replace") if tried else body.decode("utf-8", "replace")


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s or "").strip()


def parse(html: str, base: str, content_type: str = "text/html") -> Page:
    page = Page()
    if "html" not in content_type.lower() and not re.search(r"<(html|body|a|div|title|table)\b", html[:5000], re.I):
        page.sections = [("", "", clean(html)[:400000])]
        return page
    html = re.sub(r"^\s*<\?xml[^>]*\?>", "", html.replace("\x00", ""))
    try:
        root = LH.document_fromstring(html or "<html></html>", parser=LH.HTMLParser(recover=True, huge_tree=True))
    except (etree.ParserError, ValueError):
        return page
    b = root.find(".//base[@href]")
    if b is not None:
        base = urljoin(base, b.get("href"))
    page.title = clean(root.findtext(".//title"))[:300]
    for m in root.iter("meta"):
        if (m.get("http-equiv") or "").lower() == "refresh":
            r = re.search(r"url\s*=\s*['\"]?([^'\"\s;]+)", m.get("content") or "", re.I)
            page.refresh = canonical(urljoin(base, r.group(1))) if r else ""
    for el in root.iter("script", "img", "link", "input", "iframe", "frame"):
        if el.tag == "script":
            page.scripts += 1
        if el.tag == "input" and (el.get("type") or "").lower() == "password":
            page.password = True
        src = el.get("src") or (el.get("href") if el.tag == "link" and "stylesheet" in (el.get("rel") or "") else None)
        if not src or src.startswith("data:"):
            continue
        if el.tag in ("iframe", "frame"):
            page.iframes.append(urljoin(base, src))
        elif el.tag != "input":
            page.assets.append(urljoin(base, src))

    seen: dict[str, str] = {}
    ids: list[tuple] = []          # open elements that carry an id
    state = {"heading": "", "hid": ""}
    buf: list[str] = []
    key = ("", "")

    def flush(new):
        nonlocal key
        text = clean("".join(buf))
        if text and new != key:
            if page.sections and (len(page.sections) >= 400 or page.sections[-1][:2] == key):
                a, h, t = page.sections[-1]
                page.sections[-1] = (a, h, t + " " + text)
            else:
                page.sections.append((*key, text))
            buf.clear()
        key = new

    def current():
        return (state["hid"] or (ids[-1][1] if ids else ""), state["heading"])

    walker = etree.iterwalk(root, events=("start", "end"))
    for event, el in walker:
        tag = el.tag if isinstance(el.tag, str) else None
        if event == "start":
            if tag is None or tag in SKIP:
                walker.skip_subtree()
                continue
            if tag in BLOCK:
                buf.append(" ")
            if HEAD.match(tag):
                flush(("\0", ""))
                inner = el.get("id") or next((x.get("id") or x.get("name") for x in el.iter("a", "span") if x.get("id") or x.get("name")), "")
                state.update(heading=clean(el.text_content())[:200], hid=inner or "")
                flush(current())
            elif el.get("id") and tag not in ("html", "body", "form", "input"):
                ids.append((el, el.get("id")))
                state["hid"] = ""
                flush(current())
            if tag in ("a", "area", "iframe", "frame"):
                url = canonical(urljoin(base, el.get("href") or el.get("src") or "")) if (el.get("href") or el.get("src")) else ""
                raw = (el.get("href") or "").strip().lower()
                if url and not raw.startswith(("#", "javascript:", "mailto:", "tel:", "data:")):
                    text = clean(el.text_content())[:200] or clean(el.get("title") or el.get("aria-label") or "")
                    if url not in seen or (text and not seen[url]):
                        seen[url] = text
            if el.text:
                buf.append(el.text)
        else:
            if ids and ids[-1][0] is el:
                flush(("\0", ""))
                ids.pop()
                state["hid"] = ""
                flush(current())
            if tag in BLOCK:
                buf.append(" ")
        if event == "end" and el.tail and el is not root:
            buf.append(el.tail)
    flush(("\0", ""))
    page.links = list(seen.items())[:5000]
    return page

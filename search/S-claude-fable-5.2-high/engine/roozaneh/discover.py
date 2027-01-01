"""New addresses from the only allowed places: Bertina and pages you add."""
import asyncio
import re
from urllib.parse import quote, urlsplit

from . import tools
from .classify import judge
from .extract import Link, clean_url, host_of, is_trap, link_kind, parse, unwrap
from .netinfo import is_foreign_service

SECOND_LEVEL = {"ac", "co", "gov", "org", "net", "sch", "id", "com"}
_WRITTEN = re.compile(r"https?://[^\s<>\"'«»،؛]+")


def family(host: str) -> str:
    """example.co.ir for www.shop.example.co.ir."""
    parts = host.split(".")
    keep = 3 if len(parts) > 2 and len(parts[-1]) == 2 and parts[-2] in SECOND_LEVEL else 2
    return ".".join(parts[-keep:])


def outward(links: list[Link], home: str, directory: bool) -> list[Link]:
    """Links that leave the page, redirect wrappers removed.

    A directory often lists its owner's other hosts (iran.chabokan.net lists
    mirror2.chabokan.net), so only the page's own host is left out. A search
    engine's sister hosts are its own tabs and are left out too.
    """
    found: dict[str, Link] = {}
    for link in links:
        url = clean_url(unwrap(link.url))
        host = host_of(url)
        same = host == home if directory else family(host) == family(home)
        if url and not same and not is_foreign_service(host) and not is_trap(url) and link_kind(url) == "page":
            found.setdefault(url, Link(url, link.anchor, "page"))
    return list(found.values())


def written(text: str) -> list[Link]:
    """Addresses printed as plain text, like a mirror's setup instructions.

    Only an address ending in "/" is kept whole. Anything else may be a file or
    an example path, so just its site is kept.
    """
    found = []
    for raw in _WRITTEN.findall(text):
        url = clean_url(raw.rstrip(".,:;)]}"))
        if url:
            parts = urlsplit(url)
            found.append(Link(url if parts.path.endswith("/") and not parts.query else f"{parts.scheme}://{parts.netloc}/", "", "page"))
    return found


class Discovery:
    def __init__(self, settings: dict, gateway, verifier, browser):
        self.settings, self.gateway, self.verifier, self.browser = settings, gateway, verifier, browser

    @staticmethod
    def _links(page, home: str, directory: bool) -> list[Link]:
        return outward(page.links + (written(page.text) if directory else []), home, directory)

    async def read(self, url: str, enough: int, patient: bool = True, directory: bool = True) -> tuple[list[Link], str]:
        """Outward links of a page: httpx, then Chromium, then katana."""
        timeout, tries = (self.settings["probe_timeout_long"], 2) if patient else (30, 1)
        home, note, best = host_of(url), "پاسخی نرسید", []
        async for row in tools.httpx([url], self.gateway.url("httpx"), self.verifier.servers, timeout, tries):
            if tools.httpx_failure(row):
                continue
            final = row.get("final_url") or url
            page = await asyncio.to_thread(parse, row.get("body") or "", final)
            verdict = judge(row.get("status_code") or 0, row.get("body") or "", page, final)
            note, best = verdict.reason, self._links(page, home, directory)
            if verdict.status in ("filtered", "unknown") and not verdict.need_browser:
                return [], note
        if len(best) >= enough:
            return best, "از HTML خوانده شد"
        shown = await self.browser.open(url, settle=12)
        if shown.html and not shown.error:
            page = await asyncio.to_thread(parse, shown.html, shown.url)
            verdict = judge(shown.status or 200, shown.html, page, shown.url, rendered=True)
            rendered = self._links(page, home, directory)
            if len(rendered) > len(best):
                best, note = rendered, "با مرورگر خوانده شد"
            elif best:
                note = "از HTML خوانده شد"
            elif verdict.status != "working":
                note = verdict.reason
        if len(best) >= enough or not patient:
            return best, note
        pairs = await tools.katana(url, self.gateway.url("katana"), self.verifier.servers, depth=2)
        extra = outward([Link(u, "", "page") for u, _ in pairs], home, directory)
        return (extra, "با katana خوانده شد") if len(extra) > len(best) else (best, note)

    async def reachable(self, urls: list[str]) -> str:
        """The first of these addresses that answers at all; the first one if none does."""
        answered = set()
        async for row in tools.httpx(urls, self.gateway.url("httpx"), self.verifier.servers, self.settings["probe_timeout"], 0, read=2000):
            if not tools.httpx_failure(row):
                answered.add(row.get("input"))
        return next((u for u in urls if u in answered), urls[0])

    async def ask(self, template: str, term: str) -> tuple[list[Link], str]:
        """Results of a search page. Bertina sends its results after the first part
        of the page, so a short list from the raw HTML is checked again with the browser."""
        links, note = await self.read(template.replace("{query}", quote(term)), enough=5, patient=False, directory=False)
        return links[:60], note

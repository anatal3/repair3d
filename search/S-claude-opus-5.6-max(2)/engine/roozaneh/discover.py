"""New addresses from the only allowed places: Bertina and pages you add."""
import asyncio
from urllib.parse import quote

from . import tools
from .classify import judge
from .extract import Link, clean_url, host_of, is_trap, link_kind, parse, unwrap
from .netinfo import is_foreign_service

SECOND_LEVEL = {"ac", "co", "gov", "org", "net", "sch", "id", "com"}


def family(host: str) -> str:
    """example.co.ir for www.shop.example.co.ir."""
    parts = host.split(".")
    keep = 3 if len(parts) > 2 and len(parts[-1]) == 2 and parts[-2] in SECOND_LEVEL else 2
    return ".".join(parts[-keep:])


def outward(links: list[Link], home: str) -> list[Link]:
    """Links that leave the page's own site, redirect wrappers removed."""
    found: dict[str, Link] = {}
    for link in links:
        url = clean_url(unwrap(link.url))
        host = host_of(url)
        if url and family(host) != family(home) and not is_foreign_service(host) and not is_trap(url) and link_kind(url) == "page":
            found.setdefault(url, Link(url, link.anchor, "page"))
    return list(found.values())


class Discovery:
    def __init__(self, settings: dict, gateway, verifier, browser):
        self.settings, self.gateway, self.verifier, self.browser = settings, gateway, verifier, browser

    async def read(self, url: str, enough: int, patient: bool = True) -> tuple[list[Link], str]:
        """Outward links of a page: httpx, then Chromium, then katana."""
        timeout, tries = (self.settings["probe_timeout_long"], 2) if patient else (30, 1)
        home, note, best = host_of(url), "پاسخی نرسید", []
        async for row in tools.httpx([url], self.gateway.url("httpx"), self.verifier.servers, timeout, tries):
            if tools.httpx_failure(row):
                continue
            final = row.get("final_url") or url
            page = await asyncio.to_thread(parse, row.get("body") or "", final)
            verdict = judge(row.get("status_code") or 0, row.get("body") or "", page, final)
            note, best = verdict.reason, outward(page.links, home)
            if verdict.status in ("filtered", "unknown") and not verdict.need_browser:
                return [], note
        if len(best) >= enough:
            return best, "از HTML خوانده شد"
        shown = await self.browser.open(url, settle=12)
        if shown.html and not shown.error:
            page = await asyncio.to_thread(parse, shown.html, shown.url)
            verdict = judge(shown.status or 200, shown.html, page, shown.url, rendered=True)
            rendered = outward(page.links, home)
            if len(rendered) > len(best):
                best, note = rendered, "با مرورگر خوانده شد"
            elif verdict.status != "working":
                note = verdict.reason
        if len(best) >= enough or not patient:
            return best, note
        pairs = await tools.katana(url, self.gateway.url("katana"), self.verifier.servers, depth=2)
        extra = outward([Link(u, "", "page") for u, _ in pairs], home)
        return (extra, "با katana خوانده شد") if len(extra) > len(best) else (best, note)

    async def bertina(self, term: str) -> tuple[list[Link], str]:
        url = self.settings["bertina_url"].replace("{query}", quote(term))
        links, note = await self.read(url, enough=1, patient=False)
        return links[:60], note

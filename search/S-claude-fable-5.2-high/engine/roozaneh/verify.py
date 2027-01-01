"""The verification engine: is this site's own content reachable?

    round 1  httpx, https/http, then the www forms            (20 s)
    round 2  the same with fresh DNS and long timeouts         (75 s, 3 tries)
    round 3  headless Chromium                                 (90 s)

"Unreachable" needs all three to fail AND a guard probe started afterwards that
still proves domestic DNS works. Otherwise the batch is thrown away.
"""
import asyncio
import ssl
import time
from dataclasses import dataclass, field

import certifi

from . import tools
from .classify import FAILURES, RANK, Verdict, failure_reason, judge
from .extract import Page, parse
from .guard import NO_CHECK_TIME, now_ms
from .netinfo import is_iranian, is_private, parse_ip

NOT_ASKED = {   # our own rules refused, so the site cannot be judged
    "foreign-service": "طبق قانون «بدون سرویس خارجی» بررسی نشد",
    "private-ip": "نشانی این سایت در شبکهٔ خصوصی است. اگر به آن اعتماد دارید، محدوده‌اش را در تنظیمات مجاز کنید",
    "closed": "",
}


@dataclass
class Outcome:
    host: str
    entry: str = ""
    verdict: Verdict | None = None
    page: Page | None = None
    html: str = ""
    final_url: str = ""
    plain_url: str = ""          # an http:// address that also works
    http_status: int | None = None
    load_ms: int | None = None
    attempts: list[dict] = field(default_factory=list)
    causes: list[str] = field(default_factory=list)

    @property
    def settled(self) -> bool:
        return self.verdict is not None and not self.verdict.need_browser

    def offer(self, verdict: Verdict, page: Page, html: str, url: str, status: int | None, ms: int) -> None:
        """Keep the best answer seen so far."""
        def value(v: Verdict, address: str) -> tuple:
            return RANK[v.status], not v.need_browser, address.startswith("https:")
        if verdict.status == "working" and url.startswith("http:"):
            self.plain_url = self.plain_url or url
        if self.verdict is None or value(verdict, url) > value(self.verdict, self.final_url):
            self.verdict, self.page, self.html = verdict, page, html
            self.final_url, self.http_status, self.load_ms = url, status, ms


def duration_ms(text: str) -> int:
    """Go durations: 1.2s, 340ms, 1m3s."""
    total, number = 0.0, ""
    units = {"h": 3.6e6, "m": 6e4, "s": 1e3, "ms": 1, "µs": 1e-3, "us": 1e-3, "ns": 1e-6}
    unit = ""
    for char in f"{text} ":
        if char.isdigit() or char == ".":
            if unit:
                total += float(number) * units.get(unit, 0)
                number, unit = "", ""
            number += char
        elif char.isalpha() or char == "µ":
            unit += char
    return int(total + (float(number) * units.get(unit, 0) if number and unit else 0))


class Verifier:
    def __init__(self, settings: dict, resolver, guard, gateway, browser):
        self.settings, self.resolver, self.guard = settings, resolver, guard
        self.gateway, self.browser = gateway, browser

    @property
    def servers(self) -> list[str]:
        alive = [s["server"] for s in self.resolver.servers if s["server"] in self.resolver.alive]
        return alive or [s["server"] for s in self.resolver.servers]

    async def _ask(self, targets: dict[str, Outcome], timeout: int, retries: int, threads: int) -> None:
        async for row in tools.httpx(list(targets), self.gateway.url("httpx"), self.servers, timeout, retries, threads=threads):
            url = row.get("input", "")
            outcome = targets.get(url)
            if outcome is None:
                continue
            ms, cause = duration_ms(row.get("time") or ""), tools.httpx_failure(row)
            if cause:
                outcome.causes.append(cause)
                outcome.attempts.append({"url": url, "via": "httpx", "result": cause, "ms": ms})
                if cause == "filtered-dns":
                    outcome.offer(Verdict("filtered", "DNS نشانی فیلترینگ (‎10.10.34.x) برگرداند"), Page(url), "", url, None, ms)
                continue
            html, final = row.get("body") or "", row.get("final_url") or url
            page = await asyncio.to_thread(parse, html, final)
            kind = row.get("content_type") or "text/html"
            verdict = judge(row.get("status_code") or 0, html, page, final, kind)
            outcome.attempts.append({"url": url, "via": "httpx", "result": f"{row.get('status_code')} {verdict.status}", "ms": ms})
            outcome.offer(verdict, page, html, final, row.get("status_code"), ms)

    async def _round(self, outcomes: list[Outcome], timeout: int, retries: int, threads: int = 40) -> None:
        for prefix in ("", "www."):
            targets = {}
            for o in outcomes:
                if o.settled or (prefix and parse_ip(o.host)):
                    continue
                targets.update({f"{scheme}://{prefix}{o.host}": o for scheme in ("https", "http")})
                if not prefix and o.entry:
                    targets[o.entry] = o
            if targets:
                await self._ask(targets, timeout, retries, threads)

    async def _render(self, outcome: Outcome) -> None:
        since = time.monotonic()
        answered = [a["url"] for a in outcome.attempts if a["result"][:1].isdigit()]
        for url in list(dict.fromkeys([*answered, f"https://{outcome.host}", f"http://{outcome.host}"]))[:3]:
            shown = await self.browser.open(url)
            if shown.html and not shown.error:
                page = await asyncio.to_thread(parse, shown.html, shown.url)
                verdict = judge(shown.status or 200, shown.html, page, shown.url, rendered=True)
                if shown.partial:
                    if len(page.text) < 40:     # nothing readable arrived in time
                        outcome.attempts.append({"url": url, "via": "browser", "result": "timeout", "ms": shown.load_ms})
                        continue
                    verdict.flags |= {"slow", "incomplete"}
                if shown.missing:
                    verdict.flags.add("incomplete")
                outcome.attempts.append({"url": url, "via": "browser", "result": f"{shown.status or 200} {verdict.status}", "ms": shown.load_ms})
                outcome.offer(verdict, page, shown.html, shown.url, shown.status or None, shown.load_ms)
                if outcome.verdict.status == "working":
                    return
            else:
                outcome.attempts.append({"url": url, "via": "browser", "result": shown.error[:60] or "empty", "ms": shown.load_ms})
        outcome.causes += [c for c in self.gateway.causes(outcome.host, since) if c != "ok"]

    async def _quality(self, outcome: Outcome) -> None:
        """Slow, incomplete and bad-certificate marks for a site that works."""
        flags = outcome.verdict.flags
        if (outcome.load_ms or 0) >= self.settings["slow_ms"]:
            flags.add("slow")
        assets = (outcome.page.assets if outcome.page else [])[:8]
        if assets and "incomplete" not in flags:
            answered = set()
            async for row in tools.httpx(assets, self.gateway.url("httpx"), self.servers, 15, 0, read=2000):
                if not tools.httpx_failure(row) and (row.get("status_code") or 500) < 400:
                    answered.add(row.get("input"))
            if any(a not in answered for a in assets):
                flags.add("incomplete")
        if outcome.final_url.startswith("https://") and not await self._certificate(outcome.final_url.split("/")[2]):
            flags.add("tls")        # certificates expire in a long shutdown; http avoids the warning page
            outcome.final_url = outcome.plain_url or outcome.final_url

    async def _certificate(self, netloc: str) -> bool:
        """Would the user's own browser accept this certificate? (Expiry counts.)"""
        host, _, port = netloc.partition(":")
        writer = None
        try:
            async with asyncio.timeout(25):
                reader, writer = await asyncio.open_connection("127.0.0.1", self.gateway.ports["httpx"])
                writer.write(f"CONNECT {host}:{port or 443} HTTP/1.1\r\n\r\n".encode())
                if b" 200 " not in await reader.readuntil(b"\r\n\r\n"):
                    return True
                await writer.start_tls(ssl.create_default_context(cafile=self.settings["anchor_ca"] or certifi.where()), server_hostname=host)
                return True
        except ssl.SSLCertVerificationError:
            return False
        except (OSError, TimeoutError, asyncio.IncompleteReadError):
            return True   # unknown is not "bad"
        finally:
            if writer:
                writer.transport.abort()

    async def full(self, sites: list[dict], progress=None) -> dict[str, Outcome] | None:
        """All rounds. None when connectivity changed meanwhile: record nothing.

        An outcome without a verdict means we never asked (see NOT_ASKED)."""
        outcomes = [Outcome(s["host"], s.get("entry") or "") for s in sites]
        say = progress or (lambda *_: None)
        say("بررسی سریع", len(outcomes))
        await self._round(outcomes, self.settings["probe_timeout"], 1)
        left = [o for o in outcomes if not o.settled]
        if left:
            say("تلاش دوباره با مهلت طولانی", len(left))
            await asyncio.sleep(2)
            await asyncio.gather(*(self.resolver.lookup(h, fresh=True) for o in left for h in (o.host, f"www.{o.host}") if not parse_ip(o.host)))
            await self._round(left, self.settings["probe_timeout_long"], 2)
        left = [o for o in outcomes if not o.settled and any(not c.startswith("dns-") and c not in NOT_ASKED for c in o.causes or ["x"])]
        if left:
            say("باز کردن با مرورگر", len(left))
            await asyncio.gather(*(self._render(o) for o in left))
        say("کیفیت بارگذاری", len(outcomes))
        await asyncio.gather(*(self._quality(o) for o in outcomes if o.verdict and o.verdict.status == "working"))
        for o in outcomes:
            if o.verdict is None:
                if o.causes and set(o.causes) <= NOT_ASKED.keys():
                    continue
                o.verdict = Verdict("unreachable", failure_reason(o.causes))
        if not await self.guard.confirm(now_ms()):
            return None
        return {o.host: o for o in outcomes}

    async def quick(self, hosts: list[str]) -> dict[str, Outcome] | None:
        """One short round for large batches. Failures are NOT verdicts."""
        servers = self.servers
        answers = await asyncio.gather(*(tools.dnsx(hosts, s) for s in servers[:3]))
        # An address outside Iran cannot answer now, or our list is wrong about it:
        # either way it is left to the full engine, not judged here.
        near = [h for h in hosts if any(is_iranian(ip) or is_private(ip) for a in answers for ip in a.get(h) or ())]
        outcomes = [Outcome(h) for h in near]
        await self._round(outcomes, 12, 0, threads=100)
        if not await self.guard.confirm(now_ms()):
            return None
        return {o.host: o for o in outcomes if o.settled}


__all__ = ["Verifier", "Outcome", "FAILURES", "NO_CHECK_TIME"]

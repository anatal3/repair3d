"""Verification engine: a site is only given up on after everything was tried.

quick  dnsx, a TCP knock, then httpx on https and http with a short timeout.
       Success is final; anything else only moves the site to the long lane and
       leaves its status alone (uptime-kuma's PENDING idea).
long   https/http x with/without www, every domestic resolver, two TCP knocks
       with growing patience, httpx with long timeouts, then the headless
       browser. Only this lane may say "unreachable".

The knock makes 135,000 mostly dead addresses affordable: an address that
refuses every TCP connection cannot answer HTTP either, so the expensive steps
are kept for those that do accept one.
"""

from __future__ import annotations

import asyncio
from urllib.parse import urlsplit

from . import classify, config, extract, urls
from .classify import Verdict
from .db import now
from .tools import Response

QUICK_BATCH = 300
LONG_BATCH = 200


class Outcome:
    """One answered address: verdict, response, extracted page, HTML."""

    __slots__ = ("verdict", "response", "page", "html")

    def __init__(self, verdict: Verdict, response: Response, page, html: str):
        self.verdict, self.response, self.page, self.html = verdict, response, page, html


def _stronger(a: Outcome | None, b: Outcome | None) -> Outcome | None:
    if a is None or b is None:
        return a or b
    return b if classify.RANK[b.verdict.status] > classify.RANK[a.verdict.status] else a


def _hostname(url: str) -> str:
    return urlsplit(url).hostname or ""


class Verifier:
    def __init__(self, engine):
        self.engine = engine
        self.checking: dict[int, str] = {}

    # ---- reading one response ----

    def _judge(self, response: Response, html: str | None = None, broken: int = 0,
               refused: int = 0, keep=None) -> Outcome:
        via_browser = response.via == "browser"
        if html is None:
            html = extract.decode(response.body, response.content_type)
        page = extract.extract(html, response.final_url or response.url,
                               content_type=response.content_type, keep=keep)
        declared = response.headers.get("content-length", "")
        cut = (declared.isdigit() and "content-encoding" not in response.headers
               and len(response.body) + 64 < int(declared) and not via_browser)
        foreign = refused or sum(
            1 for a in page.assets
            if urlsplit(a).path.endswith((".css", ".js"))
            and self.engine.egress.blocked_category(_hostname(a)) == "foreign-cdn"
        )
        verdict = classify.assess(
            page, html, status=response.status, final_url=response.final_url,
            content_type=response.content_type, location=response.headers.get("location", ""),
            ip=response.ip, ms=response.ms, slow_ms=self.engine.settings["slow_ms"],
            cut_short=cut, broken_assets=broken, foreign_assets=foreign, via_browser=via_browser,
        )
        return Outcome(verdict, response, page, html)

    async def judge(self, response: Response, **kwargs) -> Outcome | None:
        if response.error or not response.status:
            return None
        return await asyncio.to_thread(self._judge, response, **kwargs)

    async def _knock(self, addresses, timeout: float, *, every: bool = False) -> set[str]:
        """The addresses whose host accepts a TCP connection."""
        doors: dict[tuple[str, int], list[str]] = {}
        for url in addresses:
            parts = urlsplit(url)
            port = parts.port or (443 if parts.scheme == "https" else 80)
            doors.setdefault((parts.hostname or "", port), []).append(url)
        slots = asyncio.Semaphore(400)

        async def one(door):
            async with slots:
                return door if await self.engine.egress.knock(*door, timeout, every=every) else None

        opened = await asyncio.gather(*(one(d) for d in doors))
        return {url for door in opened if door for url in doors[door]}

    # ---- lanes ----

    async def quick(self, sites: list) -> None:
        """First look at a batch. Records successes, queues the rest."""
        settings = self.engine.settings
        by_host = {s["host"].split(":")[0]: s for s in sites}
        looked_up = await self.engine.tools.dnsx([h for h in by_host if not urls.is_ip(h)])
        plan: dict[str, int] = {}
        for site in sites:
            answer = looked_up.get(site["host"].split(":")[0])
            if answer and answer["code"] == "NXDOMAIN":
                continue  # straight to the long lane, which asks every resolver
            parts = urlsplit(site["url"])
            for scheme in ("https", "http"):
                plan[f"{scheme}://{parts.netloc}/"] = site["id"]
        alive = await self._knock(plan, min(8, settings["quick_timeout_s"]))
        responses = await self.engine.tools.httpx(
            [u for u in plan if u in alive], timeout=settings["quick_timeout_s"], threads=50
        )
        best = await self._collect(responses, plan)
        done = {i: o for i, o in best.items() if o.verdict.status == "working"}
        await self._check_assets(done)
        await self._commit(sites, done, "quick")

    async def long(self, sites: list, stage: str = "long", *, thorough: bool = False) -> None:
        settings, facts = self.engine.settings, self.engine.egress.facts
        plan: dict[str, int] = {}
        for site in sites:
            for url in urls.variants(site["url"]):
                plan[url] = site["id"]
            for row in self.engine.store.all(
                "SELECT url FROM seed_urls WHERE site_id=? LIMIT 2", (site["id"],)
            ):
                plan[row["url"]] = site["id"]
        for url in plan:  # judge this attempt only, not what an earlier one saw
            facts.pop(_hostname(url), None)

        alive = await self._knock(plan, 20, every=True)
        heard = {plan[u] for u in alive}
        again = [u for u, i in plan.items()
                 if i not in heard and facts.get(_hostname(u), {}).get("dns") == "ok"]
        if again:
            alive |= await self._knock(again, 45, every=True)
        responses = await self.engine.tools.httpx(
            [u for u in plan if u in alive], timeout=settings["long_timeout_s"], retries=1, threads=60
        )
        best = await self._collect(responses, plan)

        async def with_browser(site) -> None:
            current = best.get(site["id"])
            if current and not current.verdict.needs_browser:
                return
            if current:
                targets = [current.response.final_url or current.response.url]
            else:
                # "Check now" tries the browser even where every knock failed.
                pool = alive if not thorough else {
                    u for u in plan if facts.get(_hostname(u), {}).get("dns") == "ok"}
                targets = [u for u, i in plan.items() if i == site["id"] and u in pool][:2]
            for url in targets:
                outcome = await self.render(url)
                best[site["id"]] = _stronger(best.get(site["id"]), outcome)
                if outcome and outcome.verdict.status == "working":
                    return

        await asyncio.gather(*(with_browser(s) for s in sites))
        for outcome in best.values():
            # A script-built page whose shell arrived is open, just not complete.
            if outcome and outcome.verdict.reason == "ok_shell" and outcome.page.title:
                flags = [*outcome.verdict.flags]
                if "incomplete" not in flags:
                    flags.append("incomplete")
                outcome.verdict = Verdict("working", "ok_shell", flags)
        await self._check_assets({
            i: o for i, o in best.items()
            if o and o.verdict.status == "working" and o.response.via == "httpx"
        })
        final = {s["id"]: best.get(s["id"]) or self._silent(s, plan) for s in sites}
        await self._commit(sites, final, stage)

    async def render(self, url: str) -> Outcome | None:
        shown = await self.engine.browser.render(
            url, timeout_s=self.engine.settings["browser_timeout_s"]
        )
        if shown.error or not (shown.status or shown.html):
            return None
        response = Response(
            url=url, final_url=shown.final_url, status=shown.status or 200, headers=shown.headers,
            ms=shown.ms, via="browser",
        )
        return await self.judge(response, html=shown.html, broken=shown.broken, refused=shown.refused)

    async def _collect(self, responses: list[Response], plan: dict[str, int]) -> dict[int, Outcome]:
        best: dict[int, Outcome] = {}
        for response in responses:
            site_id = plan.get(response.url)
            if site_id is None:
                continue
            outcome = await self.judge(response)
            if outcome:
                best[site_id] = _stronger(best.get(site_id), outcome)
        return best

    async def _check_assets(self, outcomes: dict[int, Outcome]) -> None:
        """Ask for up to three of a page's own files to spot broken pages."""
        plan: dict[str, int] = {}
        for site_id, outcome in outcomes.items():
            own = urls.host_of(outcome.page.url)
            files = [a for a in outcome.page.assets if urls.host_of(a) == own]
            for asset in files[:3]:
                plan[asset] = site_id
        if not plan:
            return
        answered = {
            r.url for r in await self.engine.tools.httpx(
                list(plan), timeout=self.engine.settings["quick_timeout_s"], threads=40, max_bytes=4096
            ) if r.status and r.status < 400
        }
        for asset, site_id in plan.items():
            verdict = outcomes[site_id].verdict
            if asset not in answered and "incomplete" not in verdict.flags:
                verdict.flags.append("incomplete")
                verdict.reason = "ok_partial"

    def _silent(self, site, plan: dict[str, int]) -> Outcome:
        """Verdict for a site that never sent a readable answer."""
        facts = [self.engine.egress.facts.get(_hostname(u), {}) for u, i in plan.items() if i == site["id"]]
        names = {f.get("dns") for f in facts if f}
        if any(f.get("tcp") for f in facts) and not self.engine.guard.intercepted:
            verdict = Verdict("unknown", "tcp_only")
        elif "filtered" in names and "ok" not in names:
            verdict = Verdict("filtered", "filter_ip")
        elif names and names <= {"nxdomain", "nodata"}:
            verdict = Verdict("unreachable", "no_dns")
        else:
            verdict = Verdict("unreachable", "no_answer")
        return Outcome(verdict, Response(url=site["url"], final_url=site["url"]), None, "")

    # ---- saving ----

    async def _commit(self, sites: list, outcomes: dict[int, Outcome], stage: str) -> None:
        # The laptop may have lost its network, or the shutdown may have ended,
        # while the batch was running. Then none of these results mean anything.
        await self.engine.guard.require(20)
        await asyncio.to_thread(self._save, sites, outcomes, stage)

    def _save(self, sites: list, outcomes: dict[int, Outcome], stage: str) -> None:
        indexer = self.engine.indexer
        with self.engine.store.write() as conn:
            for site in sites:
                outcome = outcomes.get(site["id"])
                if outcome is None:
                    conn.execute("UPDATE sites SET needs_long_check=1 WHERE id=?", (site["id"],))
                    continue
                if indexer.is_deleted(site["url"]):
                    continue
                self._save_one(conn, indexer, site, outcome, stage)

    def _save_one(self, conn, indexer, site, outcome: Outcome, stage: str) -> None:
        verdict, response, page = outcome.verdict, outcome.response, outcome.page
        flags = ",".join(verdict.flags)
        shown_url = response.final_url or response.url
        conn.execute(
            "INSERT INTO check_history (site_id, checked_at, url, status, reason, flags, stage, "
            "http_status, load_ms) VALUES (?,?,?,?,?,?,?,?,?)",
            (site["id"], now(), shown_url, verdict.status, verdict.reason, flags,
             f"{stage}:{response.via}", response.status or None, response.ms),
        )
        conn.execute(
            "DELETE FROM check_history WHERE site_id=? AND id NOT IN "
            "(SELECT id FROM check_history WHERE site_id=? ORDER BY id DESC LIMIT 50)",
            (site["id"], site["id"]),
        )
        fails = site["fail_count"] + 1 if verdict.status == "unreachable" else 0
        if verdict.status == "unreachable":
            steps = config.RECHECK_AFTER_FAILURE_MIN
            wait = steps[min(fails - 1, len(steps) - 1)]
        else:
            wait = {"working": config.RECHECK_WORKING_MIN, "unknown": config.RECHECK_UNKNOWN_MIN,
                    "filtered": config.RECHECK_FILTERED_MIN}[verdict.status]
        manual = site["host"] in indexer.working_hosts
        conn.execute(
            "UPDATE sites SET status=?, reason=?, flags=?, load_ms=?, http_status=?, "
            "working_url=COALESCE(?, working_url), last_check_at=?, next_check_at=?, fail_count=?, "
            "needs_long_check=0 WHERE id=?",
            ("working" if manual else verdict.status, "manual" if manual else verdict.reason, flags,
             response.ms, response.status or None,
             shown_url if verdict.status == "working" else None, now(), now() + wait * 60, fails, site["id"]),
        )
        if verdict.status != "working" or page is None:
            return
        # The home page is content too: index it and follow what it links to.
        if page.title:
            conn.execute("UPDATE sites SET title=? WHERE id=?", (page.title[:200], site["id"]))
            conn.execute("UPDATE sites_fts SET title=? WHERE rowid=?",
                         (page.title.replace("\u200c", " ")[:200], site["id"]))
        if page.description and not site["description"]:
            conn.execute("UPDATE sites SET description=? WHERE id=?", (page.description[:400], site["id"]))
        page.url = urls.normalize(page.url) or page.url
        indexer.save_page(conn, page, outcome.html, http_status=response.status, flags=verdict.flags,
                          depth=0, parent=None, via=response.via, load_ms=response.ms)
        indexer.discover(conn, page.links, urls.host_of(page.url))

    # ---- entry points ----

    async def check_now(self, site_id: int) -> None:
        """The "check now" button: every stage, for one site."""
        if site_id in self.checking:
            return
        self.checking[site_id] = "quick"
        try:
            await self.engine.guard.require(20)
            site = self.engine.store.one("SELECT * FROM sites WHERE id=?", (site_id,))
            if not site:
                return
            newest = "SELECT MAX(id) FROM check_history WHERE site_id=?"
            before = self.engine.store.value(newest, (site_id,), 0)
            await self.quick([site])
            if self.engine.store.value(newest, (site_id,), 0) == before:
                self.checking[site_id] = "long"
                await self.long([site], "check-now", thorough=True)
        finally:
            self.checking.pop(site_id, None)

    async def quick_due(self) -> bool:
        """First looks and scheduled re-checks, curated sites first."""
        batch = self.engine.store.all(
            "SELECT * FROM sites WHERE needs_long_check=0 AND next_check_at<=? "
            "ORDER BY priority DESC, next_check_at LIMIT ?", (now(), QUICK_BATCH))
        if batch:
            await self.quick(batch)
        return bool(batch)

    async def long_due(self) -> bool:
        batch = self.engine.store.all(
            "SELECT * FROM sites WHERE needs_long_check=1 ORDER BY priority DESC, id LIMIT ?", (LONG_BATCH,))
        if batch:
            await self.long(batch)
        return bool(batch)

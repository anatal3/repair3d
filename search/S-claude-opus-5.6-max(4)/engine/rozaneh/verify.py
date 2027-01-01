"""Verification engine. Its worst possible mistake is a false "dead".

fast : many sites at once, one generous try. Can only confirm good news or an
       explicit answer; silence moves the site to the full queue instead.
full : every resolver, http and https, with and without www, long timeouts,
       then the browser. Only this path may say "unreachable", and only while
       the domestic network itself is proven to be alive.

Both work on batches that share one run of each tool, because a run costs far
more than one more address in it.
"""

from __future__ import annotations

import asyncio
import hashlib
import time
from dataclasses import dataclass, field
from typing import TYPE_CHECKING, Any, Callable
from urllib.parse import urlsplit

from .browser import Rendered
from .classify import Answer, Verdict, is_filter_address, judge
from .text import fa
from .urls import is_foreign_service, registrable, site_key, split_host

if TYPE_CHECKING:
    from .engine import Engine

Records = dict[str, dict[str, list[str]]]  # host -> resolver -> addresses
Judged = list[tuple[Answer, Verdict]]

_RANK = {"content": 4, "shell": 3, "filtered": 2, "unknown": 1, "failed": 0}
TIMED_OUT = "زمان انتظار تمام شد"
HOUR = 3600


@dataclass
class Outcome:
    site: dict[str, Any]
    status: str
    reason: str
    method: str
    answer: Answer | None = None
    verdict: Verdict | None = None
    slow: bool = False
    incomplete: bool = False
    again: bool = False  # opened as an empty shell: let the full check render it
    detail: dict[str, Any] = field(default_factory=dict)


def host_of(url: str) -> str:
    return split_host(urlsplit(url).netloc)[0]


def is_ip(host: str) -> bool:
    return host.replace(".", "").isdigit()


def digest(text: str) -> str:
    return hashlib.sha1(" ".join(text.split()).encode("utf8", "replace")).hexdigest()


def variants(site: dict[str, Any], every: bool) -> list[str]:
    """https and http, with and without www. No other name is ever tried."""
    host, port = split_host(urlsplit(site["url"]).netloc)
    if port:
        return [f"{scheme}://{host}:{port}/" for scheme in ("https", "http")]
    base = host[4:] if host.startswith("www.") else host
    names = list(dict.fromkeys([host, base, f"www.{base}"])) if every and not is_ip(base) else [host]
    return [f"{scheme}://{name}/" for name in names for scheme in ("https", "http")]


def best_of(judged: Judged) -> tuple[Answer, Verdict] | None:
    real = [item for item in judged if item[1].kind != "failed"]

    def quality(item: tuple[Answer, Verdict]) -> tuple[int, bool, int]:
        answer, verdict = item
        secure = (answer.final_url or answer.url).startswith("https://")
        return _RANK[verdict.kind], secure, -(answer.ms or 0)

    return max(real, key=quality) if real else None


def only_filter_answers(rows: dict[str, list[str]]) -> bool:
    return bool(rows) and all(is_filter_address(value) for values in rows.values() for value in values)


class Verifier:
    def __init__(self, engine: "Engine") -> None:
        self.engine = engine
        self._alive = (0.0, False)

    # -- helpers -----------------------------------------------------------

    async def _addresses(self, hosts: list[str], servers: list[str]) -> Records:
        """Ask every resolver separately, so disagreement stays visible."""
        names = [host for host in dict.fromkeys(hosts) if not is_ip(host)]
        found: Records = {host: {} for host in hosts}
        if names:
            tables = await asyncio.gather(*(self.engine.tools.dns(names, server) for server in servers))
            for server, table in zip(servers, tables):
                for host, values in table.items():
                    found.setdefault(host, {})[server] = values
        return found

    def _judge(self, answer: Answer) -> Verdict:
        verdict = judge(answer)
        page = verdict.page
        # The same short page for many unrelated domains is an injected or
        # parking page, not the site's own content.
        if verdict.kind == "content" and page is not None and len(page.text) < 1500:
            same = self.engine.store.value(
                "SELECT COUNT(*) FROM sites WHERE home_hash=? AND host<>?", (digest(page.text), site_key(answer.url))
            )
            if same and same >= 6:
                return Verdict("unknown", f"همین صفحه برای {fa(same)} دامنهٔ دیگر هم آمده؛ احتمالاً صفحهٔ واسط است", page)
        return verdict

    async def _assets(self, items: Judged, limit: int = 5) -> list[str]:
        """Do the pages' own style, script and image files load? One note per page."""
        own: list[list[str]] = []
        foreign: list[bool] = []
        for answer, verdict in items:
            home = registrable(host_of(answer.final_url or answer.url))
            assets = verdict.page.assets if verdict.page else []
            outside = [url for url in assets if is_foreign_service(host_of(url))]
            foreign.append(any(url.split("?")[0].endswith((".js", ".css")) or "css" in url for url in outside))
            own.append([
                url for url in assets
                if url not in outside and (registrable(host_of(url)) == home or host_of(url).endswith(".ir"))
            ][:limit])
        got = await self.engine.tools.fetch(
            [url for urls in own for url in urls], timeout=12, retries=0, purpose="بررسی اجزای صفحه",
            threads=40, rate=80, body=False,
        )
        notes = []
        for urls, outside_used in zip(own, foreign):
            broken = [url for url in urls if not got[url].status or got[url].status >= 400]
            parts = []
            if broken:
                parts.append(f"{fa(len(broken))} از {fa(len(urls))} فایل ظاهری یا اسکریپت باز نشد")
            if outside_used:
                parts.append("به فایل‌های سرویس‌های خارجی وابسته است")
            notes.append("؛ ".join(parts))
        return notes

    def _working(self, site: dict[str, Any], answer: Answer, verdict: Verdict, method: str, note: str, late: bool) -> Outcome:
        slow = late or (answer.ms or 0) >= self.engine.settings["slow_ms"]
        incomplete = bool(note) or verdict.kind == "shell"
        if "\ufffd" * 3 in answer.body:
            note = "؛ ".join(filter(None, [note, "بخشی از نویسه‌ها خوانا نیست"]))
        reason = "؛ ".join(filter(None, [verdict.reason, note]))
        return Outcome(site, "working", reason, method, answer, verdict, slow, incomplete)

    async def _network_alive(self) -> bool:
        moment, alive = self._alive
        if time.monotonic() - moment > 15:
            alive = await self.engine.net.domestic_alive()
            self._alive = (time.monotonic(), alive)
        return alive

    # -- fast --------------------------------------------------------------

    async def fast(self, sites: list[dict[str, Any]], extra: dict[str, str] | None = None) -> list[Outcome | None]:
        """One outcome per site; None means "silent so far, needs the full check"."""
        settings = self.engine.settings
        names = {site["host"]: host_of(site["url"]) for site in sites}
        records = await self._addresses(list(names.values()), self.engine.resolvers()[:2])
        plan: dict[str, list[str]] = {}
        filtered: set[str] = set()
        for site in sites:
            rows = records.get(names[site["host"]], {})
            if only_filter_answers(rows):
                filtered.add(site["host"])
            elif not any(is_filter_address(value) for values in rows.values() for value in values):
                plan[site["host"]] = variants(site, every=False)
                special = (extra or {}).get(site["host"])
                if special:
                    plan[site["host"]].append(special)
            # else: resolvers disagree, and only the full check can tell.
        answers = await self.engine.tools.fetch(
            [url for urls in plan.values() for url in urls], timeout=settings["fast_timeout"], retries=0,
            purpose="بررسی سایت", threads=settings["parallel_checks"] * 2, rate=settings["parallel_checks"] * 2,
        )
        best = {host: best_of([(answers[url], self._judge(answers[url])) for url in urls]) for host, urls in plan.items()}
        opened = [(host, item) for host, item in best.items() if item and item[1].opened]
        notes = dict(zip([host for host, _ in opened], await self._assets([item for _, item in opened])))

        outcomes: list[Outcome | None] = []
        for site in sites:
            host = site["host"]
            item = best.get(host)
            if host in filtered:
                outcomes.append(Outcome(site, "filtered", "DNS داخلی نشانی صفحهٔ فیلترینگ را برگرداند", "dnsx",
                                        detail={"dns": {names[host]: records[names[host]]}}))
            elif item is None:
                outcomes.append(None)
            elif item[1].opened:
                outcome = self._working(site, *item, "httpx", notes[host], late=False)
                outcome.again = item[1].kind == "shell" and self.engine.can_render
                outcomes.append(outcome)
            else:
                status = "filtered" if item[1].kind == "filtered" else "unknown"
                outcomes.append(Outcome(site, status, item[1].reason, "httpx", *item))
        return outcomes

    # -- full --------------------------------------------------------------

    async def full(self, site: dict[str, Any], step: Callable[[str], None] = lambda text: None) -> Outcome | None:
        return (await self.full_batch([site], step))[0]

    async def full_batch(
        self, sites: list[dict[str, Any]], step: Callable[[str], None] = lambda text: None
    ) -> list[Outcome | None]:
        """Every means we have. None: the domestic network itself is down."""
        settings = self.engine.settings
        servers = self.engine.resolvers()[:6]
        plans = {site["host"]: variants(site, every=True) for site in sites}
        step("پرسش از همهٔ DNSهای داخلی")
        records = await self._addresses([host_of(url) for urls in plans.values() for url in urls], servers)
        judged: dict[str, Judged] = {host: [] for host in plans}
        late: set[str] = set()
        # If every resolver returns the filtering page, there is nothing to open.
        waiting = [
            host for host, urls in plans.items()
            if not only_filter_answers({f"{name}@{server}": values for name in map(host_of, urls)
                                        for server, values in records.get(name, {}).items()})
        ]
        for timeout, retries, label in (
            (settings["fast_timeout"], 1, "تلاش اول: http و https، با www و بدون آن"),
            (settings["long_timeout"], 2, "تلاش دوم با زمان انتظار بلند"),
        ):
            step(label)
            groups: dict[tuple[str, ...], list[str]] = {}
            for host in waiting:
                groups.setdefault(self._honest(plans[host], records, servers), []).extend(plans[host])
            answers: dict[str, Answer] = {}
            for part in await asyncio.gather(*(
                self.engine.tools.fetch(
                    urls, timeout=timeout, retries=retries, purpose="بررسی کامل سایت", servers=list(good),
                    threads=min(150, max(8, len(urls))), rate=60,
                )
                for good, urls in groups.items()
            )):
                answers.update(part)
            again = []
            for host in waiting:
                round_ = [(answers[url], self._judge(answers[url])) for url in plans[host]]
                judged[host] += round_
                best = best_of(judged[host])
                if best and best[1].opened:
                    continue
                late.add(host)
                if best is None or any(answer.error == TIMED_OUT for answer, _ in round_):
                    again.append(host)
            waiting = again
            if not waiting:
                break
        return list(await asyncio.gather(*(
            self._conclude(site, plans[site["host"]], records, judged[site["host"]], site["host"] in late, step)
            for site in sites
        )))

    @staticmethod
    def _honest(urls: list[str], records: Records, servers: list[str]) -> tuple[str, ...]:
        """Resolvers that do not lie about this site; a lying one must not open it."""
        lying = {
            server for url in urls for server, values in records.get(host_of(url), {}).items()
            if values and all(is_filter_address(value) for value in values)
        }
        return tuple(server for server in servers if server not in lying) or tuple(servers)

    async def _conclude(
        self, site: dict[str, Any], urls: list[str], records: Records, judged: Judged, late: bool,
        step: Callable[[str], None],
    ) -> Outcome | None:
        settings = self.engine.settings
        mine = {host: records.get(host, {}) for host in dict.fromkeys(host_of(url) for url in urls)}
        detail: dict[str, Any] = {
            "dns": mine,
            "tries": [
                {"url": answer.url, "http": answer.status, "result": verdict.reason, "ms": answer.ms}
                for answer, verdict in judged
            ],
        }

        async def open_with(answer: Answer, verdict: Verdict, method: str, was_late: bool) -> Outcome:
            note = (await self._assets([(answer, verdict)]))[0]
            outcome = self._working(site, answer, verdict, method, note, was_late)
            outcome.detail = detail
            return outcome

        best = best_of(judged)
        if best and best[1].kind == "content":
            return await open_with(*best, "httpx", late)

        # A clear refusal (captcha, login, 403) is final. A 404 or a server error on
        # one address says nothing about the others, so the browser still tries.
        blocked = best is not None and best[1].kind == "unknown" and best[0].status not in (400, 404, 410, *range(500, 600))
        browser = settings["use_browser"] and self.engine.browser.available
        if browser and not blocked:
            step("باز کردن با مرورگر واقعی")
            rendered = await self._browse(urls, mine, best[0] if best else None, detail)
            if rendered is not None:
                verdict = self._judge(rendered.answer)
                if verdict.kind == "content" or (verdict.opened and best is None):
                    outcome = await open_with(rendered.answer, verdict, "browser", late and best is None)
                    if rendered.failed or not rendered.complete:
                        outcome.incomplete = True
                    if not rendered.complete:
                        outcome.reason += "؛ صفحه تا آخر بار نشد"
                    return outcome
                if best is None and verdict.kind != "failed":
                    best = (rendered.answer, verdict)

        if best is not None:
            answer, verdict = best
            if verdict.opened:
                return await open_with(answer, verdict, "httpx", late)
            status = "filtered" if verdict.kind == "filtered" else "unknown"
            return Outcome(site, status, verdict.reason, answer.tool, answer, verdict, detail=detail)

        answered = [rows for rows in mine.values() if rows]
        if answered and all(only_filter_answers(rows) for rows in answered):
            return Outcome(site, "filtered", "همهٔ DNSهای داخلی نشانی صفحهٔ فیلترینگ را برگرداندند", "dnsx", detail=detail)

        # Silence everywhere. Is it the site, or is it us?
        step("اطمینان از سالم بودن شبکهٔ داخلی")
        if not await self._network_alive():
            return None
        errors = sorted({answer.error for answer, _ in judged if answer.error})
        why = "، ".join(errors) if answered else "هیچ DNS داخلی نشانی‌اش را نمی‌شناسد"
        means = "http، https، www" + ("، مرورگر" if browser and answered else "")
        return Outcome(site, "unreachable", f"پس از همهٔ تلاش‌ها ({means}): {why or 'پاسخی نیامد'}", "full", detail=detail)

    async def _accepts(self, url: str, address: str) -> bool:
        """Does anything listen there? Decides how patient the browser should be."""
        self.engine.net.require()
        port = split_host(urlsplit(url).netloc)[1] or ("443" if url.startswith("https") else "80")
        try:
            _, writer = await asyncio.wait_for(asyncio.open_connection(address, int(port)), 15)
            writer.close()
            return True
        except (OSError, asyncio.TimeoutError):
            return False

    async def _browse(self, urls: list[str], records: Records, seen: Answer | None, detail: dict[str, Any]) -> Rendered | None:
        engine = self.engine
        addresses = {host_of(url): host_of(url) for url in urls if is_ip(host_of(url))}
        for host, rows in records.items():
            good = [value for values in rows.values() for value in values if not is_filter_address(value)]
            if good:
                addresses[host] = good[0]
        order = [url for url in urls if host_of(url) in addresses]
        if seen and seen.status and seen.final_url and seen.final_url not in order:
            target = host_of(seen.final_url)
            if target not in addresses:
                got = await self._addresses([target], engine.resolvers()[:2])
                values = [value for rows in got.values() for row in rows.values() for value in row if not is_filter_address(value)]
                if values:
                    addresses[target] = values[0]
            if target in addresses:
                order.insert(0, seen.final_url)
        if not order:
            return None
        listening = await asyncio.gather(*(self._accepts(url, addresses[host_of(url)]) for url in order))
        engine.log([
            ("rozaneh", "آزمون اتصال پیش از مرورگر (TCP)", host_of(url), addresses[host_of(url)],
             engine.net.zones.of(addresses[host_of(url)]), there)
            for url, there in zip(order, listening)
        ])
        patience = engine.settings["browser_timeout"]
        chosen = [url for url, there in zip(order, listening) if there][:3]
        if not chosen:  # nothing accepts a connection: one last, shorter try
            chosen, patience = order[:1], min(30, patience)

        best: Rendered | None = None
        for url in chosen:
            host = host_of(url)
            for _attempt in range(2):
                engine.net.require()
                rendered = await engine.browser.open(url, addresses, patience)
                answer = rendered.answer
                zone = engine.net.zones.of(addresses[host])
                engine.log([("chromium", "بررسی با مرورگر", host, addresses[host], zone, bool(answer.status))])
                verdict = judge(answer)
                detail["tries"].append(
                    {"url": url, "http": answer.status, "result": f"مرورگر: {verdict.reason}", "ms": answer.ms}
                )
                if verdict.kind == "content":
                    return rendered
                best = best or (rendered if verdict.kind != "failed" else None)
                # Content may come from another domestic host: resolve it and retry once.
                missing = [name for name in rendered.unresolved if not is_foreign_service(name)][:12]
                if not missing or verdict.kind != "shell":
                    break
                got = await self._addresses(missing, engine.resolvers()[:2])
                fresh = {
                    name: next((v for values in rows.values() for v in values if not is_filter_address(v)), "")
                    for name, rows in got.items()
                }
                fresh = {name: ip for name, ip in fresh.items() if ip}
                if not fresh:
                    break
                addresses.update(fresh)
        return best

    # -- scheduling --------------------------------------------------------

    def next_check(self, status: str, fails: int, now: int) -> int:
        """Re-check times, after uptime-kuma's retry interval idea: silence is
        re-tested soon and then less often, but never dropped."""
        hours = self.engine.settings
        if status == "unreachable":
            wait = [10 * 60, 30 * 60, 2 * HOUR, 6 * HOUR, 12 * HOUR]
            return now + (wait[fails] if fails < len(wait) else 24 * HOUR)
        return now + HOUR * {"working": hours["recheck_working_h"], "unknown": hours["recheck_unknown_h"]}.get(status, 24)

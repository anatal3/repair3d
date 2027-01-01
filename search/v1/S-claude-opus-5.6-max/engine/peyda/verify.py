"""Is this site open? Asked with rising patience before the answer is ever "no".

    1. DNS on every resolver at once
    2. httpx: http and https, with and without www
    3. httpx again with long timeouts and retries
    4. a real browser
    5. before recording "no answer": is the domestic network itself still up?

A site that fails the quick round is never recorded as unreachable; it waits for
the patient one.
"""
from __future__ import annotations

import asyncio
import ipaddress
import ssl
from typing import Callable
from urllib.parse import urlsplit

import certifi

from . import tools
from .browser import Browser
from .classify import ANSWERED, WORKING, Attempt, Verdict, best, is_filter_ip, judge
from .db import Database, GateClosed, now
from .egress import Egress
from .extract import add_main, host_of, parse
from .index import Index
from .resolver import Resolver

PATIENT = 12  # patient checks at a time; they mostly wait
WAITING = "در دور سریع پاسخ نداد؛ در نوبت بررسی صبورانه است"
NO_ANSWER = {
    "dns-no-answer": "هیچ دی‌ان‌اسی نشانی‌اش را نداد",
    "dns-filtered": "دی‌ان‌اس آن را به صفحه‌ی فیلترینگ می‌فرستد",
    "connect-failed": "سرورش به اتصال جواب نداد",
    "private-address": "نشانی داخلی شبکه‌ی خودتان است و باز نشد",
    "blocked-foreign-service": "سرویس خارجی است و باز نشد",
}


def variants(url: str) -> list[str]:
    """http/https, with/without www, plus the home page of a deep address."""
    parts = urlsplit(url)
    host, port = parts.hostname or "", f":{parts.port}" if parts.port else ""
    hosts = [host]
    try:
        ipaddress.ip_address(host)
    except ValueError:
        if host.startswith("www."):
            hosts.append(host[4:])
        elif host.count(".") <= 2:
            hosts.append(f"www.{host}")
    schemes = [parts.scheme, "http" if parts.scheme == "https" else "https"]
    path = parts.path + (f"?{parts.query}" if parts.query else "")
    out = [f"{s}://{h}{port}{path or '/'}" for h in hosts for s in schemes]
    if path not in ("", "/"):
        out += [f"{s}://{host}{port}/" for s in schemes]
    return list(dict.fromkeys(out))


class Verifier:
    def __init__(self, db: Database, index: Index, egress: Egress, resolver: Resolver, browser: Browser,
                 confirm_network: Callable[[], object]):
        self.db, self.index, self.egress = db, index, egress
        self.resolver, self.browser = resolver, browser
        self.confirm_network = confirm_network  # re-runs the gate probes
        self.active: dict[int, str] = {}
        self._patient = asyncio.Semaphore(PATIENT)

    # -- one site ---------------------------------------------------------
    async def examine(self, url: str, *, patient: bool = True, assets: bool = True) -> tuple[Verdict | None, list[dict]]:
        """(verdict, attempts). None means: our own network failed, so say nothing."""
        conf = self.db.settings()
        log: list[dict] = []
        verdicts: list[Verdict] = []

        def take(attempt: Attempt) -> Verdict:
            host = urlsplit(attempt.final_url or attempt.url).hostname or ""
            first = urlsplit(attempt.url).hostname or ""
            attempt.ip = attempt.ip or self.egress.last_ip.get(host, "")
            attempt.connected = attempt.connected or first in self.egress.last_ip
            code = attempt.error if attempt.error in NO_ANSWER else self.egress.last_refusal.get(first, "")
            attempt.error = NO_ANSWER.get(code, "در زمان مقرر پاسخ نداد" if attempt.error else "")
            verdict = judge(attempt, slow_after=conf["slow_after"])
            verdict.url = verdict.url or attempt.url
            log.append(verdict.as_attempt(attempt.via))
            verdicts.append(verdict)
            return verdict

        wanted = variants(url)
        names = list(dict.fromkeys(urlsplit(u).hostname or "" for u in wanted))
        answers = dict(zip(names, await asyncio.gather(*(self.resolver.lookup(n, fresh=patient) for n in names))))
        self.egress.forget(names)
        open_ = [u for u in wanted if answers[urlsplit(u).hostname or ""].ips]
        for name in names:
            if answers[name].all_filtered:
                take(Attempt(url=f"http://{name}/", via="dns", dns_filtered=True))
        if not open_ and not verdicts:
            take(Attempt(url=wanted[0], via="dns", error="dns-no-answer"))

        proxy, servers = self.egress.url("httpx"), self.resolver.servers
        if open_:
            async for attempt in tools.httpx(open_, proxy=proxy, resolvers=servers, timeout=conf["first_timeout"], retries=1):
                take(attempt)
        top = best(verdicts)
        if top.rank < WORKING and patient and open_:
            async with self._patient:
                if top.rank < ANSWERED:  # a server that did answer is not asked again and again
                    async for attempt in tools.httpx(open_, proxy=proxy, resolvers=servers,
                                                     timeout=conf["patient_timeout"], retries=2, via="httpx-patient"):
                        if take(attempt).rank >= WORKING:
                            break
                    top = best(verdicts)
                if top.rank < WORKING and top.needs_browser:
                    tries = [top.url] if top.status != "unreachable" else open_[:2]
                    for target in tries:
                        attempt = await self.browser.open(target, conf["browser_timeout"])
                        if attempt is not None and take(attempt).rank >= WORKING:
                            break
                    top = best(verdicts)

        if top.status == "working" and assets:
            if not top.incomplete and top.doc is not None and top.doc.assets:
                await self._check_assets(top, conf)
            if top.url.startswith("https:") and not await self._certificate_ok(top.url):
                self._add_note(top, "گواهی امنیتی معتبر نیست")
        if top.status == "unreachable":
            await self.confirm_network()
            if self.db.gate() != "shutdown":
                return None, log
        return top, log

    async def _check_assets(self, verdict: Verdict, conf: dict) -> None:
        """Ask for a few of the page's own files; missing ones make it "incomplete", never less."""
        missing = asked = 0
        async for attempt in tools.httpx(verdict.doc.assets[:6], proxy=self.egress.url("httpx"),
                                         resolvers=self.resolver.servers, timeout=conf["first_timeout"], retries=1, threads=2):
            asked += 1
            missing += not attempt.status or attempt.status >= 400
        if missing:
            self._add_note(verdict, f"{missing} فایل از {asked} فایل آزمایش‌شده‌ی صفحه باز نشد")

    @staticmethod
    def _add_note(verdict: Verdict, note: str) -> None:
        verdict.incomplete = True
        verdict.reason = note if verdict.reason == "محتوای سایت باز شد" else f"{verdict.reason}، {note}"

    async def _certificate_ok(self, url: str) -> bool:
        """Expired certificates are common in a long shutdown. Worth a note, never a rejection."""
        parts = urlsplit(url)
        target = f"{parts.hostname}:{parts.port or 443}"
        reader, writer = await asyncio.open_connection("127.0.0.1", self.egress.ports["httpx"])
        try:
            writer.write(f"CONNECT {target} HTTP/1.1\r\nHost: {target}\r\n\r\n".encode())
            head = await asyncio.wait_for(reader.readuntil(b"\r\n\r\n"), 40)
            if b" 200 " in head.split(b"\r\n")[0]:
                context = ssl.create_default_context(cafile=certifi.where())
                await asyncio.wait_for(writer.start_tls(context, server_hostname=parts.hostname), 20)
            return True
        except ssl.SSLCertVerificationError:
            return False
        except (OSError, asyncio.TimeoutError, asyncio.IncompleteReadError):
            return True  # no evidence either way
        finally:
            writer.close()

    async def check(self, site_id: int, origin: str) -> dict | None:
        """Full check of a stored site; records the verdict and what the page contained."""
        row = self.db.one("SELECT id, url, host FROM sites WHERE id=?", (site_id,))
        if row is None or site_id in self.active:
            return None
        self.active[site_id] = row["host"]
        try:
            verdict, log = await self.examine(row["url"])
            if verdict is None:
                return {"recorded": False, "note": "شبکه‌ی داخلی هم پاسخ نمی‌دهد؛ نتیجه‌ای ثبت نشد"}
            await asyncio.to_thread(self.store, site_id, verdict, origin, log)
            return {"recorded": True, "status": verdict.status, "reason": verdict.reason}
        except GateClosed:
            return {"recorded": False, "note": "اینترنت بین‌الملل وصل شد؛ نتیجه‌ای ثبت نشد"}
        finally:
            self.active.pop(site_id, None)

    def store(self, site_id: int, verdict: Verdict, origin: str, log: list[dict]) -> None:
        self.index.record_check(site_id, verdict, origin, log)
        doc = verdict.doc
        if verdict.status == "working" and doc is not None and (doc.text or doc.title):
            add_main(doc)
            self.index.save_page(doc, depth=0, parent=None, status=verdict.code, load_ms=verdict.load_ms)
            self.index.discover(doc)

    # -- many sites -------------------------------------------------------
    async def quick_round(self, rows: list) -> None:
        """dnsx, then one httpx run. Anything not clearly open waits for a patient check."""
        hosts = {r["id"]: urlsplit(r["url"]).hostname or "" for r in rows}
        found = await tools.dnsx(list(hosts.values()), self.resolver.servers)
        for host in hosts.values():  # dnsx picks a resolver per name itself; this is the most it can have asked
            self.egress.note("dnsx", host, "", 53, "answered" if found.get(host) else "no answer", quiet=True)
        urls: dict[str, int] = {}
        later: list[tuple[int, int]] = []
        for row in rows:
            ips = [ip for ip in found.get(hosts[row["id"]], []) if not is_filter_ip(ip)]
            if ips:
                for scheme in ("https", "http"):
                    urls[f"{scheme}://{urlsplit(row['url']).netloc}/"] = row["id"]
            else:
                # Every resolver is asked in the patient check; at once if this one pointed at the filter.
                later.append((now() + (0 if found.get(hosts[row["id"]]) else 900), row["id"]))
        self.egress.forget(list(hosts.values()))
        conf = self.db.settings()
        per_site: dict[int, list[Verdict]] = {}
        async for attempt in tools.httpx(list(urls), proxy=self.egress.url("httpx"), resolvers=self.resolver.servers,
                                         timeout=conf["first_timeout"], retries=0, threads=conf["concurrency"] * 5):
            site_id = urls.get(attempt.url)
            if site_id is None:
                continue
            attempt.ip = self.egress.last_ip.get(urlsplit(attempt.final_url or attempt.url).hostname or "", "")
            verdict = judge(attempt, slow_after=conf["slow_after"])
            verdict.url = verdict.url or attempt.url
            per_site.setdefault(site_id, []).append(verdict)
        for site_id in {*urls.values()}:
            top = best(per_site[site_id]) if per_site.get(site_id) else None
            if top is not None and top.rank >= WORKING:
                await asyncio.to_thread(self.store, site_id, top, "sweep", [v.as_attempt("httpx") for v in per_site[site_id]])
            else:
                later.append((now(), site_id))
        with self.db.write() as c:
            c.executemany("UPDATE sites SET stage=1, reason=?, next_check=? WHERE id=?",
                          [(WAITING, when, site_id) for when, site_id in later])

    def _may_run(self) -> bool:
        return self.db.gate() == "shutdown" and self.db.settings()["auto_verify"]

    async def quick_loop(self) -> None:
        """First look at sites nobody has checked, best-known lists first."""
        await self._repeat(lambda: self.db.all(
            "SELECT id, url FROM sites WHERE stage=0 ORDER BY rank DESC, id LIMIT 200"), self.quick_round)

    async def patient_loop(self) -> None:
        """Sites that failed the quick look, and every site whose re-check is due."""
        async def look(rows: list) -> None:
            await asyncio.gather(*(self.check(r["id"], "schedule") for r in rows))

        await self._repeat(lambda: self.db.all(
            "SELECT id FROM sites WHERE stage>0 AND forced=0 AND next_check<=? ORDER BY rank DESC, next_check LIMIT ?",
            (now(), PATIENT)), look)

    async def _repeat(self, find: Callable[[], list], work: Callable) -> None:
        while True:
            await asyncio.sleep(3)
            try:
                rows = find() if self._may_run() else []
                if rows:
                    await work(rows)
                else:
                    await asyncio.sleep(5)
            except GateClosed:
                continue
            except Exception as error:
                print(f"verify: {error!r}", flush=True)
                await asyncio.sleep(10)


async def read_directory(url: str, verifier: Verifier) -> tuple[list[tuple[str, str]], str]:
    """Outgoing links of a directory page: plain HTML, then scripts (katana), then a browser."""
    conf, egress = verifier.db.settings(), verifier.egress
    own = host_of(url)

    def outgoing(links) -> list[tuple[str, str]]:
        return [(u, a) for u, a in links if host_of(u) != own]

    html, how = "", "پاسخی نیامد"
    async for attempt in tools.httpx([url], proxy=egress.url("httpx"), resolvers=verifier.resolver.servers,
                                     timeout=conf["patient_timeout"], retries=2):
        html = attempt.html
    links = outgoing(parse(html, url).links) if html else []
    if links:
        return links, "از متن صفحه"
    if html and "<script" in html.lower():
        found = await tools.katana(url, proxy=egress.url("katana"), resolvers=verifier.resolver.servers)
        links = outgoing((u, "") for u in found)
        how = "از فایل‌های اسکریپت صفحه"
    if not links:
        attempt = await verifier.browser.open(url, conf["browser_timeout"])
        if attempt is not None and attempt.html:
            links = outgoing(parse(attempt.html, attempt.final_url or url).links)
            how = "پس از بازشدن در مرورگر"
    return links, how if links else ("پیوند بیرونی نداشت" if html else how)


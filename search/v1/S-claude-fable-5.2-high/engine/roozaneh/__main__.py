"""The engine: guard, gateway, job runner and background re-checks.

    python -m roozaneh

The UI and the engine meet in SQLite (jobs table) and data/run/*.json. Nothing
listens on the network except the gateway, on 127.0.0.1.
"""
import asyncio
import fcntl
import json
import logging
import os
import signal
import sys
from logging.handlers import RotatingFileHandler
from urllib.parse import urlsplit

from . import paths, settings as config
from .browser import Browser
from .discover import Discovery
from .extract import clean_url, host_of
from .gateway import EgressLog, Gateway
from .guard import Guard, now_ms
from .resolver import Resolver
from .store import Locked, Store, create
from .tagger import Tagger
from .text import Term
from .verify import NOT_ASKED, Verifier

log = logging.getLogger("roozaneh")


class Engine:
    def __init__(self) -> None:
        self.settings = config.load()
        create()
        self.egress = EgressLog()
        self.resolver = Resolver(self.settings, self.egress)
        self.guard = Guard(self.settings, self.resolver, self.egress)
        self.gateway = Gateway(self.settings, self.resolver, self.guard, self.egress)
        self.browser = Browser(self.settings, self.gateway)
        self.verifier = Verifier(self.settings, self.resolver, self.guard, self.gateway, self.browser)
        self.discovery = Discovery(self.settings, self.gateway, self.verifier, self.browser)
        self.store = Store(gate=lambda: self.guard.open, settings=self.settings)
        self.tagger: Tagger | None = None
        self.running: dict[str, asyncio.Task] = {}
        self.spider: asyncio.subprocess.Process | None = None
        self.stamp = self._settings_stamp()

    @staticmethod
    def _settings_stamp() -> float:
        return paths.SETTINGS.stat().st_mtime if paths.SETTINGS.exists() else 0

    async def run(self) -> None:
        await self.gateway.start()
        self.guard.extra.update(gateway=self.gateway.ports, browser=bool(paths.chromium()), background="")
        self.guard.publish()
        self.tagger = await asyncio.to_thread(Tagger)
        self.guard.extra["dictionary"] = len(self.tagger.terms)
        loops = [asyncio.create_task(f()) for f in (self.guard.run, self.jobs, self.background, self.watch)]
        done, _ = await asyncio.wait(loops, return_when=asyncio.FIRST_COMPLETED)
        for item in done:
            item.result()

    async def watch(self) -> None:
        """Settings changed: restart cleanly. Running jobs continue from SQLite."""
        parent = int(os.environ.get("ROOZANEH_PARENT") or 0)
        while self._settings_stamp() == self.stamp:
            if parent and os.getppid() != parent:
                return      # the UI is gone; do not linger as an orphan
            self.guard.extra["egress"] = dict(self.egress.totals)
            self.guard.extra["sandbox"] = self.browser.sandboxed
            await asyncio.sleep(1.5)
        await self.shutdown()
        os.execv(sys.executable, [sys.executable, "-m", "roozaneh"])

    async def shutdown(self) -> None:
        self.end_spider()
        await self.browser.close()

    def end_spider(self) -> None:
        if self.spider and self.spider.returncode is None:
            try:
                self.spider.terminate()
            except ProcessLookupError:
                pass    # it left by itself a moment ago

    # --- jobs -----------------------------------------------------------------
    async def jobs(self) -> None:
        while True:
            if self.guard.open:
                for kind in ("search", "verify", "extract"):
                    if kind in self.running and not self.running[kind].done():
                        continue
                    job = self.store.one("SELECT * FROM jobs WHERE kind=? AND state IN ('queued','running') ORDER BY (state='running') DESC, id LIMIT 1", (kind,))
                    if job:
                        self.running[kind] = asyncio.create_task(self.run_job(dict(job)))
            self.guard.busy = any(not t.done() for t in self.running.values())
            await asyncio.sleep(0.7)

    async def run_job(self, job: dict) -> None:
        try:
            if job["want"] != "run":
                self.finish(job["id"], "paused" if job["want"] == "pause" else "stopped")
                return
            await self.guard.confirm(now_ms() - 5000)
            self.update(job["id"], state="running", started_at=job["started_at"] or now_ms())
            await getattr(self, f"job_{job['kind']}")(job, json.loads(job["params"]))
        except Locked:
            await asyncio.sleep(2)      # connectivity changed; the row still says "running" and resumes later
        except Exception as error:  # noqa: BLE001
            log.exception("job %s", job["id"])
            try:
                self.finish(job["id"], "failed", repr(error)[:300])
            except Locked:
                pass

    def update(self, job_id: int, **values) -> None:
        with self.store.write() as db:
            db.execute(f"UPDATE jobs SET {','.join(f'{k}=?' for k in values)} WHERE id=?", (*values.values(), job_id))

    def finish(self, job_id: int, state: str, message: str = "") -> None:
        self.update(job_id, state=state, message=message, finished_at=now_ms())

    async def job_verify(self, job: dict, params: dict) -> None:
        marks = ",".join("?" * len(params["sites"]))
        sites = [dict(r) for r in self.store.rows(f"SELECT id, host, url AS entry FROM sites WHERE id IN ({marks})", params["sites"])]
        for site in sites:
            extra = self.store.one("SELECT url FROM site_urls WHERE site_id=? ORDER BY source='user' DESC LIMIT 1", (site["id"],))
            site["entry"] = extra["url"] if extra else ""
        if await self.check(sites, lambda phase, n: self.update(job["id"], phase=f"{phase} ({n})")):
            self.finish(job["id"], "done")

    async def check(self, sites: list[dict], progress=None) -> bool:
        """Full verification of a few sites, then record."""
        found = await self.verifier.full(sites, progress)
        if found is None:
            return False
        with self.store.write() as db:
            for site in sites:
                o = found.get(site["host"])
                if o is None or o.verdict is None:
                    why = next((NOT_ASKED[c] for c in o.causes if NOT_ASKED[c]), "") if o else ""
                    db.execute("UPDATE sites SET reason=?, next_check_at=NULL WHERE id=?", (why or "هنوز بررسی نشده", site["id"]))
                    continue
                self.store.save_check(db, site["id"], o.verdict.status, o.verdict.reason, o.verdict.flags, o.load_ms, o.http_status,
                                      o.final_url, o.attempts, "engine", o.page.title if o.page and o.verdict.status == "working" else "")
                if o.page and o.verdict.status == "working" and self.tagger:
                    self.site_tags(db, site["id"], o)
        return True

    def site_tags(self, db, site_id: int, outcome) -> None:
        page, hidden = outcome.page, self.store.suppressed_tags(outcome.host)
        tags = self.tagger.tag(page.title, " \n ".join(page.headings), page.text, outcome.host, 8)
        db.executemany("INSERT OR REPLACE INTO tags VALUES (?,0,?,?)", ((site_id, t, s) for t, s in tags if t not in hidden))

    async def job_extract(self, job: dict, params: dict) -> None:
        source = self.store.one("SELECT * FROM sources WHERE id=?", (params["source"],))
        address = source["url"]
        parts = urlsplit(address)
        if parts.path in ("", "/") and not parts.query:     # a bare site: http or https, whichever answers
            other = ("http" if parts.scheme == "https" else "https") + address[len(parts.scheme):]
            address = await self.discovery.reachable([address, other])
        links, note = await self.discovery.read(address, enough=5)
        if not await self.guard.confirm(now_ms()):
            return
        with self.store.write() as db:
            before = db.execute("SELECT COUNT(*) FROM sites").fetchone()[0]
            self.store.add_site(db, host_of(source["url"]), "user", 70)    # the page you named is a site too
            for link in links:
                self.store.add_site(db, link.url, f"dir:{host_of(source['url'])}", 70, link.anchor)
            added = db.execute("SELECT COUNT(*) FROM sites").fetchone()[0] - before
            db.execute("UPDATE sources SET last_run_at=?, last_result=?, links_found=? WHERE id=?", (now_ms(), note, len(links), source["id"]))
        self.finish(job["id"], "done", f"{len(links)} پیوند، {added} سایت تازه")

    # --- deep search ------------------------------------------------------------
    async def job_search(self, job: dict, params: dict) -> None:
        job_id, term = job["id"], Term(job["term"])
        if job["phase"] != "crawl":
            self.update(job_id, phase="db")
            self.seed_from_index(job_id, term)
            self.update(job_id, phase="crawl", message="برتینا: در حال پرسیدن")
        live = paths.RUN / f"job-{job_id}.json"
        live.unlink(missing_ok=True)
        self.spider = await asyncio.create_subprocess_exec(
            sys.executable, "-m", "roozaneh.spider", "--job", str(job_id), "--proxy", self.gateway.url("crawler"), cwd=paths.PKG.parent)
        # Two lanes supply the crawler side by side, so a dead Bertina delays nothing.
        feeder = asyncio.create_task(self.supply(job_id, term, live, not params.get("bertina_asked")))
        try:
            reason, grace = "", 0
            while self.spider.returncode is None:
                await asyncio.sleep(0.5)
                now = self.live(live)
                reason = now.get("reason") or reason
                grace += bool(now.get("closed"))    # nothing is waiting to be recorded any more
                if grace > 4 or self.guard.state == "international":
                    self.end_spider()
                    await self.spider.wait()
            reason = self.live(live).get("reason") or reason
        finally:
            feeder.cancel()
            await asyncio.gather(feeder, return_exceptions=True)
        if reason == "guard" or not self.guard.open:
            return
        state = {"paused": "paused", "stopped": "stopped"}.get(reason, "done" if reason else "failed")
        text = {"hits": "پیدا شد", "limit": "به سقف صفحات رسید", "exhausted": "همهٔ پیوندهای در دسترس باز شد"}.get(reason, "")
        with self.store.write() as db:
            db.execute("UPDATE jobs SET state=?, message=?, finished_at=? WHERE id=? AND state='running'",
                       (state, text or ("" if state != "failed" else "خزنده ناگهان بسته شد؛ «ادامه» را بزنید"), now_ms(), job_id))

    async def supply(self, job_id: int, term: Term, live, ask_bertina: bool) -> None:
        async with asyncio.TaskGroup() as lanes:
            if ask_bertina:
                lanes.create_task(self.ask_searchers(job_id, term))
            lanes.create_task(self.feed(job_id, term, live))
        self.update(job_id, fed=1)      # both lanes are dry

    async def ask_searchers(self, job_id: int, term: Term) -> None:
        """Bertina, and side by side the search pages you added yourself."""
        yours = self.store.rows("SELECT id, url FROM sources WHERE kind='search'")
        answers = await asyncio.gather(self.discovery.ask(self.settings["bertina_url"], term.raw),
                                       *(self.discovery.ask(row["url"], term.raw) for row in yours))
        if not await self.guard.confirm(now_ms()):
            return
        with self.store.write() as db:
            for row, (links, note) in zip([None, *yours], answers):
                for link in links:
                    self.store.add_site(db, host_of(link.url), "search" if row else "bertina", 60, "")
                self.store.add_frontier(db, job_id, [(k.url, 0, 700 - i, "") for i, k in enumerate(links)])
                db.execute("UPDATE sources SET last_run_at=?, last_result=?, links_found=? WHERE " + ("id=?" if row else "kind='bertina'"),
                           (now_ms(), note, len(links), *([row["id"]] if row else [])))
            (links, note), others = answers[0], sum(len(found) for found, _ in answers[1:])
            message = f"برتینا: {len(links)} نتیجه ({note})" + (f"؛ جستجوگرهای شما: {others} نتیجه" if yours else "")
            db.execute("UPDATE jobs SET message=?, params=json_set(params,'$.bertina_asked',1) WHERE id=?", (message, job_id))

    @staticmethod
    def live(path) -> dict:
        try:
            return json.loads(path.read_text())
        except (OSError, ValueError):
            return {}

    def seed_from_index(self, job_id: int, term: Term) -> None:
        """What we already know: links naming the term, your pages, related sites."""
        items = [(r["url"], (r["depth"] or 0) + 1, 950, r["parent"]) for r in self.store.indexed_links(term)]
        opened = {r[0] for r in self.store.rows("SELECT p.url FROM pages_fts f JOIN pages p ON p.id=f.rowid WHERE pages_fts MATCH ? LIMIT 2000", (term.fts(),))}
        items = [i for i in items if i[0] not in opened]
        for row in self.store.rows("SELECT u.url FROM site_urls u JOIN sites s ON s.id=u.site_id WHERE u.source='user' AND s.status<>'filtered'"):
            items.append((row["url"], 0, 640, ""))
        for row in self.store.related_sites(term, self.tagger.routes(term.phrase)):
            if row["status"] == "working":
                items += self.entries(row, 600 + 10 * min(row["affinity"], 8))
        with self.store.write() as db:
            self.store.add_frontier(db, job_id, items)

    def entries(self, row, priority: int) -> list[tuple]:
        """A site's root plus its known entry points."""
        root = row["url"] or f"https://{row['host']}/"
        urls = [root, *(r[0] for r in self.store.rows("SELECT url FROM site_urls WHERE site_id=? LIMIT 20", (row["id"],)))]
        return [(u, 0, priority, "") for u in dict.fromkeys(clean_url(u) or u for u in urls)]

    async def feed(self, job_id: int, term: Term, live) -> None:
        """Keeps the crawler supplied: related sites first, then everything else.

        Unverified sites get one quick probe; only the ones that answer are
        crawled, and silence is not recorded as a verdict.
        """
        tried: set[int] = set()
        related = [dict(r) for r in self.store.related_sites(term, self.tagger.routes(term.phrase))]
        since = now_ms() - 6 * 3_600_000
        while True:
            state = self.live(live)
            if state.get("queue", 0) > 80 or not self.guard.open:
                await asyncio.sleep(1.5)
                continue
            batch = [r for r in related if r["id"] not in tried][:80]
            if not batch:
                batch = [dict(r) for r in self.store.rows(
                    "SELECT *, 0 AS affinity FROM sites s WHERE (status='working' OR (status='unverified' AND (probed_at IS NULL OR probed_at<?))) "
                    "AND id NOT IN (SELECT value FROM json_each(?)) ORDER BY (status='working') DESC, priority DESC, id LIMIT 120",
                    (since, json.dumps(sorted(tried))))]
            if not batch:
                return
            tried.update(r["id"] for r in batch)
            fresh = [r for r in batch if r["status"] == "unverified"]
            ready = [r for r in batch if r["status"] == "working"]
            found = await self.verifier.quick([r["host"] for r in fresh]) if fresh else {}
            if found is None:
                tried.difference_update(r["id"] for r in fresh)
                continue
            with self.store.write() as db:
                self.save_quick(db, fresh, found)
                for row in ready + [r for r in fresh if r["host"] in found and found[r["host"]].verdict.status == "working"]:
                    outcome = found.get(row["host"])
                    if outcome:
                        row["url"] = outcome.final_url
                    self.store.add_frontier(db, job_id, self.entries(row, (590 if row["affinity"] else 200) + 5 * min(row["affinity"], 8)))
            await asyncio.sleep(1)

    def save_quick(self, db, rows: list[dict], found: dict) -> None:
        for row in rows:
            o = found.get(row["host"])
            if o:
                self.store.save_check(db, row["id"], o.verdict.status, o.verdict.reason, o.verdict.flags, o.load_ms, o.http_status,
                                      o.final_url, o.attempts, "quick", o.page.title if o.page and o.verdict.status == "working" else "")
                if o.page and o.verdict.status == "working":
                    self.site_tags(db, row["id"], o)
            else:
                db.execute("UPDATE sites SET probed_at=? WHERE id=?", (now_ms(), row["id"]))

    # --- re-checks ----------------------------------------------------------------
    async def background(self) -> None:
        """Idle time: due re-checks first, then the never-seen, then the silent."""
        while True:
            await asyncio.sleep(3)
            self.guard.extra["background"] = ""
            if not self.guard.open or self.guard.busy or not self.settings["background_verify"]:
                continue
            try:
                source = self.store.one("SELECT id FROM sources WHERE kind='directory' AND (last_run_at IS NULL OR (links_found=0 AND last_run_at<?)) LIMIT 1",
                                        (now_ms() - 6 * 3_600_000,))
                if source:
                    with self.store.write() as db:
                        db.execute("UPDATE sources SET last_run_at=? WHERE id=?", (now_ms(), source["id"]))
                        db.execute("INSERT INTO jobs (kind,params,created_at) VALUES ('extract',?,?)", (json.dumps({"source": source["id"]}), now_ms()))
                    continue
                due = self.store.rows("SELECT id, host, '' AS entry FROM sites WHERE next_check_at<=? ORDER BY next_check_at LIMIT 12", (now_ms(),))
                if due:
                    self.guard.extra["background"] = f"بازبینی {len(due)} سایت"
                    await self.check([dict(r) for r in due])
                    continue
                fresh = [dict(r) for r in self.store.rows(
                    "SELECT id, host FROM sites WHERE status='unverified' AND probed_at IS NULL ORDER BY priority DESC, id LIMIT 150")]
                if fresh:
                    self.guard.extra["background"] = f"بررسی سریع {len(fresh)} سایت تازه"
                    found = await self.verifier.quick([r["host"] for r in fresh])
                    if found is not None:
                        with self.store.write() as db:
                            self.save_quick(db, fresh, found)
                    continue
                silent = self.store.rows("SELECT id, host, '' AS entry FROM sites WHERE status='unverified' AND next_check_at IS NULL "
                                         "AND reason='' ORDER BY priority DESC, probed_at LIMIT 30")
                if silent:
                    self.guard.extra["background"] = f"بررسی کامل {len(silent)} سایت بی‌پاسخ"
                    await self.check([dict(r) for r in silent])
            except Locked:
                continue
            except Exception:  # noqa: BLE001
                log.exception("background")
                await asyncio.sleep(10)


def main() -> None:
    paths.ensure()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s",
                        handlers=[RotatingFileHandler(paths.RUN / "engine.log", maxBytes=2_000_000, backupCount=2, encoding="utf-8")])
    lock = open(paths.RUN / "engine.lock", "w")  # noqa: SIM115 - held for the process lifetime
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("engine already running")
        return
    engine = Engine()

    async def serve() -> None:
        loop, stop = asyncio.get_running_loop(), asyncio.Event()
        for name in (signal.SIGTERM, signal.SIGINT):
            loop.add_signal_handler(name, stop.set)
        work = asyncio.create_task(engine.run())
        halt = asyncio.create_task(stop.wait())
        await asyncio.wait({work, halt}, return_when=asyncio.FIRST_COMPLETED)
        await engine.shutdown()
        if work.done():
            work.result()

    asyncio.run(serve())


if __name__ == "__main__":
    main()

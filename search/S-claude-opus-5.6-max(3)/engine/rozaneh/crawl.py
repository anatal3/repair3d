"""Deep search: follow links until the term is found.

The queue is a SQLite table, not memory: that is what makes pause, resume and a
restart in the middle of a search safe. katana fetches it in short waves. Order
is best-first (idea: crawl4ai), so links naming the term are opened first, while
every wave also opens a few new sites so that one huge site cannot use up the
whole page budget.
"""

from __future__ import annotations

import asyncio
import json
import re
import time
from collections import Counter
from urllib.parse import quote, urlsplit

from protego import Protego

from . import extract, fa, urls
from .db import RecordingBlocked, now
from .guard import Blocked

ROBOTS_AGENT = "Rozaneh"
WAVES = 3  # at the same time, never two on one host
PER_HOST_PER_WAVE = 8
SEEDS_PER_WAVE = 16
SCOUT_BATCH = 150
FRESH_SECONDS = 12 * 3600
_RAW_URL = re.compile(r"https?://[^\s\"'<>\\)]+")


class Job:
    def __init__(self, row):
        self.id = row["id"]
        self.term = row["term"]
        self.phase = row["phase"]
        self.options = json.loads(row["options"])
        self.counters = Counter(json.loads(row["counters"]))
        self.exact, self.every = fa.match_queries(self.term)
        self.match = f"({self.exact}) OR ({self.every})" if self.exact else ""
        self.host_pages: Counter = Counter()
        self.hosts_with_hits: set[str] = set()

        first = fa.words(fa.normalize(self.term).lower())[:1]
        self.hint = first[0] if first and first[0].isascii() else ""

    def keep(self, url: str, anchor: str) -> bool:
        text = f"{url} {anchor}"
        # Cheap test first: this runs for every link of very large listings.
        return (not self.hint or self.hint in text.lower()) and fa.contains(text, self.term)


class Crawler:
    def __init__(self, engine):
        self.engine = engine
        self.current: Job | None = None
        self._busy: set[str] = set()  # hosts in a running wave
        self.requests: dict[int, str] = {}
        self.wake = asyncio.Event()
        self._robots: dict[str, Protego | None] = {}
        self._cooldown: dict[str, int] = {}
        self._rest_until: dict[str, float] = {}
        self._adopted = False

    # ---- control ----

    def create(self, term: str) -> int:
        term = " ".join(term.split())
        if not fa.match_queries(term)[0]:
            raise ValueError("عبارت جست‌وجو خالی است")
        settings = self.engine.settings
        options = {k: settings[k] for k in (
            "max_depth", "max_pages_per_search", "max_pages_per_site", "stop_after_hits")}
        with self.engine.store.write() as conn:
            row = conn.execute(
                "SELECT id FROM jobs WHERE term=? AND state IN ('queued','running','paused')", (term,)
            ).fetchone()
            if row:
                job_id = row["id"]
                conn.execute("UPDATE jobs SET state='queued' WHERE id=? AND state='paused'", (job_id,))
            else:
                job_id = conn.execute(
                    "INSERT INTO jobs (term, state, options, created_at, updated_at) "
                    "VALUES (?, 'queued', ?, ?, ?)", (term, json.dumps(options), now(), now()),
                ).lastrowid
        self._make_way(job_id)
        return job_id

    def _make_way(self, job_id: int) -> None:
        """The search asked for last runs now; the one before it is paused."""
        if self.current is not None and self.current.id != job_id:
            self.requests[self.current.id] = "preempt"
            self.engine.tools.kill_all("katana")
        self.wake.set()

    def control(self, job_id: int, action: str) -> None:
        row = self.engine.store.one("SELECT state FROM jobs WHERE id=?", (job_id,))
        if not row:
            raise KeyError(job_id)
        running = self.current is not None and self.current.id == job_id
        if action == "resume":
            if row["state"] in ("paused", "done", "stopped"):
                # Resuming a finished search continues it with today's limits.
                options = {k: self.engine.settings[k] for k in (
                    "max_depth", "max_pages_per_search", "max_pages_per_site", "stop_after_hits")}
                with self.engine.store.write() as conn:
                    counters = json.loads(conn.execute(
                        "SELECT counters FROM jobs WHERE id=?", (job_id,)).fetchone()[0])
                    if row["state"] == "done":
                        counters["pages_before"] = counters.get("pages", 0)
                        counters["hits_before"] = counters.get("hits", 0)
                    conn.execute(
                        "UPDATE jobs SET state='queued', note='', options=?, counters=?, updated_at=? WHERE id=?",
                        (json.dumps(options), json.dumps(counters), now(), job_id))
            self.requests.pop(job_id, None)
            self._make_way(job_id)
        elif action in ("pause", "stop"):
            if running:
                self.requests[job_id] = action
                self.engine.tools.kill_all("katana")
            else:
                state = "paused" if action == "pause" else "stopped"
                with self.engine.store.write() as conn:
                    conn.execute("UPDATE jobs SET state=? WHERE id=? AND state<>'done'", (state, job_id))
        else:
            raise ValueError("دستور ناشناخته")

    async def run_forever(self) -> None:
        while True:
            if not self.engine.guard.is_open():
                await asyncio.sleep(1)
                continue
            try:
                if not self._adopted:
                    with self.engine.store.write() as conn:
                        conn.execute("UPDATE jobs SET state='paused' WHERE state='running'")
                    self._adopted = True
                row = self.engine.store.one(
                    "SELECT * FROM jobs WHERE state IN ('queued','running') ORDER BY updated_at DESC, id DESC LIMIT 1")
                if row is None:
                    self.wake.clear()
                    try:
                        await asyncio.wait_for(self.wake.wait(), 5)
                    except (asyncio.TimeoutError, TimeoutError):
                        pass
                    continue
                self.current = Job(row)
                await self._run(self.current)
            except (Blocked, RecordingBlocked):
                # The shutdown ended or the network dropped. The queue is safe
                # in SQLite; the loop continues when recording is allowed again.
                await asyncio.sleep(1)
            except Exception as exc:  # noqa: BLE001 - one bad job must not stop the engine
                self.engine.note_error("crawl", exc)
                await asyncio.sleep(2)
                try:
                    if self.current is not None:
                        self._finish(self.current, "paused", "error")
                except RecordingBlocked:
                    pass  # recording closed meanwhile; the job resumes later
            finally:
                self.current = None

    # ---- one search ----

    async def _run(self, job: Job) -> None:
        store = self.engine.store
        with store.write() as conn:
            conn.execute("UPDATE jobs SET state='running', note='', updated_at=? WHERE id=?", (now(), job.id))
            conn.execute("UPDATE frontier SET state='queued' WHERE job_id=? AND state='fetching'", (job.id,))
        for row in store.all(
            "SELECT host, COUNT(*) n FROM frontier WHERE job_id=? AND state='done' GROUP BY host", (job.id,)
        ):
            job.host_pages[row["host"]] = row["n"]
        if job.phase == "":
            await asyncio.to_thread(self._from_database, job)
            self._phase(job, "bertina")
        waves: dict[asyncio.Task, bool] = {}  # running waves -> is it a patient one?
        # Work beside the waves: asking Bertina, checking the next sites of the
        # database. A slow or dead Bertina must not hold up the rest.
        helpers: dict[asyncio.Task, str] = {}
        if job.phase == "bertina":
            helpers[asyncio.create_task(self._from_bertina(job))] = "bertina"
        sites_left = True
        try:
            while True:
                ending = self._ending(job)
                if ending and helpers:
                    for task in helpers:
                        task.cancel()
                    await asyncio.gather(*helpers, return_exceptions=True)
                    helpers.clear()
                if ending and not waves:
                    self.requests.pop(job.id, None)
                    self._finish(job, *ending)
                    return
                await self.engine.guard.require(60)
                added, waiting = 0, None
                if not ending and len(waves) < WAVES:
                    added = await asyncio.to_thread(self._add_seeds, job)
                    # Pages that failed once get their own wave with a long
                    # timeout, so slow sites neither starve nor hold up others.
                    for patient in (True, False):
                        if patient and any(waves.values()):
                            continue
                        batch, left = self._next_batch(job, patient)
                        if batch:
                            self._busy.update(r["host"] for r in batch)
                            waves[asyncio.create_task(self._wave(job, batch, patient))] = patient
                        elif left is not None:
                            waiting = left if waiting is None else min(waiting, left)
                if (not ending and sites_left and "scout" not in helpers.values()
                        and self._queued_seeds(job) < SEEDS_PER_WAVE):
                    helpers[asyncio.create_task(self._scout(job))] = "scout"
                if waves or helpers:
                    done, _ = await asyncio.wait(
                        [*waves, *helpers], timeout=1, return_when=asyncio.FIRST_COMPLETED)
                    for task in done:
                        waves.pop(task, None)
                        helper, result = helpers.pop(task, ""), task.result()
                        if helper == "scout":
                            sites_left = result > 0
                        elif helper == "bertina":
                            self._phase(job, "crawl")
                elif waiting is not None:
                    await asyncio.sleep(min(max(waiting, 0.1), 5))  # every host left is resting
                elif not added and not ending:
                    self._finish(job, "done", "exhausted")
                    return
        finally:
            running = [*waves, *helpers]
            for task in running:
                task.cancel()
            await asyncio.gather(*running, return_exceptions=True)
            self._busy.clear()

    def _ending(self, job: Job) -> tuple[str, str] | None:
        """Why the search should stop now, as (state, note)."""
        request = self.requests.get(job.id)
        if request:
            return ("stopped" if request == "stop" else "paused"), request
        counters, options = job.counters, job.options
        if counters["pages"] - counters["pages_before"] >= options["max_pages_per_search"]:
            return "done", "page-limit"
        if counters["hits"] - counters["hits_before"] >= options["stop_after_hits"]:
            return "done", "enough"
        return None

    def _phase(self, job: Job, phase: str) -> None:
        job.phase = phase
        with self.engine.store.write() as conn:
            conn.execute("UPDATE jobs SET phase=?, counters=?, updated_at=? WHERE id=?",
                         (phase, json.dumps(job.counters), now(), job.id))

    def _finish(self, job: Job, state: str, note: str) -> None:
        with self.engine.store.write() as conn:
            conn.execute("UPDATE jobs SET state=?, note=?, counters=?, updated_at=? WHERE id=?",
                         (state, note, json.dumps(job.counters), now(), job.id))
            conn.execute("UPDATE frontier SET state='queued' WHERE job_id=? AND state='fetching'", (job.id,))

    # ---- where links come from ----

    def _from_database(self, job: Job) -> None:
        """Pages indexed by earlier searches answer first."""
        with self.engine.store.write() as conn:
            rows = conn.execute(
                "SELECT p.id, p.depth FROM pages_fts f JOIN pages p ON p.id=f.rowid "
                "WHERE pages_fts MATCH ? LIMIT 500", (job.match,)).fetchall()
            conn.executemany("INSERT OR IGNORE INTO job_hits VALUES (?,?,?,?)",
                             [(job.id, r["id"], r["depth"], now()) for r in rows])
            job.counters["from_index"] = len(rows)

    async def _from_bertina(self, job: Job) -> None:
        """Results of the domestic search engine Bertina, opened like any link."""
        address = self.engine.options.bertina_url.format(query=quote(job.term))
        own = ".".join((urlsplit(address).hostname or "").split(".")[-2:])

        def foreign(items):
            return [(u, a) for u, a in items if not (urlsplit(u).hostname or "").endswith(own)]

        found: list[tuple[str, str]] = []
        # Results are drawn by script, so the browser is tried first.
        shown = await self.engine.browser.render(
            address, timeout_s=60, settle_ms=6000, wait_for="main a[href^='http']")
        if shown.html:
            found = foreign(extract.extract(shown.html, address).links)
        if not found:
            for response in await self.engine.tools.httpx([address], timeout=45, retries=1):
                if response.status == 200:
                    text = extract.decode(response.body, response.content_type)
                    found = foreign(extract.extract(text, address).links)
                    if not found:
                        raw = (urls.normalize(u) for u in _RAW_URL.findall(text.replace("\\/", "/")))
                        found = foreign([(u, "") for u in dict.fromkeys(raw) if u and not urls.is_binary(u)])
        await self.engine.guard.require(30)
        job.counters["bertina"] = len(found)
        with self.engine.store.write() as conn:
            self._enqueue(conn, job, [(u, 0, 60.0 + (20 if job.keep(u, a) else 0), None) for u, a in found[:60]])
            self.engine.indexer.discover(conn, found[:60], "برتینا")

    async def _scout(self, job: Job) -> int:
        """Send the next unverified sites through the quick lane.

        Most listed sites are down during a shutdown. Checking 150 of them at
        once, over https and http, costs seconds; crawling them blindly would
        cost a timeout each. Those that open are indexed and become seeds.
        """
        store = self.engine.store
        fresh = "s.status='unverified' AND s.needs_long_check=0"
        rows = store.all(
            f"SELECT s.* FROM sites_fts x JOIN sites s ON s.id=x.rowid WHERE sites_fts MATCH ? "
            f"AND {fresh} LIMIT ?", (job.match, SCOUT_BATCH))
        if len(rows) < SCOUT_BATCH:
            chosen = {r["id"] for r in rows}
            more = store.all(f"SELECT s.* FROM sites s WHERE {fresh} ORDER BY s.priority DESC, s.id LIMIT ?",
                             (SCOUT_BATCH,))
            rows += [r for r in more if r["id"] not in chosen][:SCOUT_BATCH - len(rows)]
        if rows:
            await self.engine.verifier.quick(rows)
            job.counters["checked"] += len(rows)
        return len(rows)

    def _queued_seeds(self, job: Job) -> int:
        return self.engine.store.value(
            "SELECT COUNT(*) FROM frontier WHERE job_id=? AND state='queued' AND depth=0", (job.id,), 0)

    def _add_seeds(self, job: Job) -> int:
        """Add the next few initial links, the most promising first."""
        store = self.engine.store
        if self._queued_seeds(job) >= SEEDS_PER_WAVE:
            return 0
        address = "COALESCE(s.working_url, s.url) AS url"
        absent = "NOT EXISTS (SELECT 1 FROM frontier f WHERE f.job_id=? AND f.host=s.host)"
        items: list[tuple] = []
        # 1. Sites whose name, description or keywords mention the term.
        rows = store.all(
            f"SELECT {address} FROM sites_fts x JOIN sites s ON s.id=x.rowid WHERE sites_fts MATCH ? "
            f"AND s.status IN ('working','unknown') AND {absent} LIMIT ?", (job.match, job.id, SEEDS_PER_WAVE))
        items += [(r["url"], 0, 70.0, None) for r in rows]
        # 2. Exact addresses from the lists and from you, such as /simple/ of a
        #    package mirror. For the name of a tool or package they go first.
        technical = self.engine.tagger.is_technical(job.term)
        rows = store.all(
            "SELECT u.url, u.title FROM seed_urls u JOIN sites s ON s.id=u.site_id "
            "WHERE s.status<>'filtered' "
            "AND NOT EXISTS (SELECT 1 FROM frontier f WHERE f.job_id=? AND f.url=u.url) "
            "ORDER BY s.priority DESC LIMIT ?", (job.id, SEEDS_PER_WAVE if technical else 5))
        items += [(r["url"], 0, 70.0 if job.keep(r["url"], r["title"]) else 40.0, None) for r in rows]
        # 3. Every other site that opens; new ones arrive through _scout().
        for status, score in (("working", 34.0), ("unknown", 20.0)):
            if len(items) >= SEEDS_PER_WAVE:
                break
            rows = store.all(
                f"SELECT {address} FROM sites s WHERE s.status='{status}' AND {absent} "
                f"ORDER BY s.priority DESC, s.id LIMIT ?", (job.id, SEEDS_PER_WAVE - len(items)))
            items += [(r["url"], 0, score, None) for r in rows]
        if not items:
            return 0
        with store.write() as conn:
            return self._enqueue(conn, job, items)

    def _enqueue(self, conn, job: Job, items: list[tuple]) -> int:
        """Queue (url, depth, score, parent) rows that are worth opening."""
        rows = []
        for url, depth, score, parent in items:
            clean = urls.normalize(url)
            if not clean or urls.is_binary(clean):
                continue
            if depth > job.options["max_depth"]:
                job.counters["too_deep"] += 1
                continue
            if urls.trap_reason(clean):
                job.counters["traps"] += 1
                continue
            host = urls.host_of(clean)
            if self.engine.egress.blocked_category(host.split(":")[0]) or self.engine.indexer.is_deleted(clean):
                continue
            if job.host_pages[host] >= job.options["max_pages_per_site"]:
                job.counters["site_limit"] += 1
                continue
            score -= 0.05 * job.host_pages[host]
            if host in job.hosts_with_hits and score < 100:
                score -= 40  # already found there: other sites go first
            rows.append((job.id, clean, host, depth, score, parent))
        before = conn.total_changes
        conn.executemany(
            "INSERT INTO frontier (job_id, url, host, depth, score, parent_url) VALUES (?,?,?,?,?,?) "
            "ON CONFLICT (job_id, url) DO UPDATE SET score=MAX(score, excluded.score), "
            "depth=MIN(depth, excluded.depth) WHERE state='queued' AND excluded.score>score", rows)
        return conn.total_changes - before

    # ---- waves ----

    def _next_batch(self, job: Job, patient: bool) -> tuple[list, float | None]:
        """The best queued pages, and how long until a resting host may be asked."""
        rows = self.engine.store.all(
            "SELECT url, host, depth, score, parent_url, tries FROM frontier "
            f"WHERE job_id=? AND state='queued' AND tries{'>' if patient else '='}0 "
            "ORDER BY score DESC, depth LIMIT 800", (job.id,))
        chosen, per_host, waiting = [], Counter(), None
        tick = time.monotonic()
        for row in rows:
            host = row["host"]
            if host in self._busy:
                continue
            left = max(self._cooldown.get(host, 0) - now(), self._rest_until.get(host, 0) - tick)
            if left > 0:
                waiting = left if waiting is None else min(waiting, left)
                continue
            if per_host[host] >= PER_HOST_PER_WAVE:
                continue
            per_host[host] += 1
            chosen.append(row)
            if len(chosen) >= self.engine.settings["wave_size"]:
                break
        return chosen, waiting

    async def _load_robots(self, rows: list) -> None:
        missing = {}
        for row in rows:
            if row["host"] in self._robots:
                continue
            saved = self.engine.store.one(
                "SELECT robots, robots_at FROM host_rules WHERE host=?", (row["host"],))
            if saved and saved["robots_at"] > now() - 86400:
                self._robots[row["host"]] = Protego.parse(saved["robots"]) if saved["robots"] else None
            else:
                parts = urlsplit(row["url"])
                missing[f"{parts.scheme}://{parts.netloc}/robots.txt"] = row["host"]
        if not missing:
            return
        texts = {host: "" for host in missing.values()}
        for response in await self.engine.tools.httpx(
            list(missing), timeout=self.engine.settings["quick_timeout_s"], max_bytes=300_000
        ):
            body = response.body.decode("utf-8", "replace")
            if response.status == 200 and "<html" not in body[:500].lower() and response.url in missing:
                texts[missing[response.url]] = body
        await self.engine.guard.require(60)
        with self.engine.store.write() as conn:
            for host, text in texts.items():
                self._robots[host] = Protego.parse(text) if text.strip() else None
                conn.execute(
                    "INSERT INTO host_rules (host, robots, robots_at) VALUES (?,?,?) "
                    "ON CONFLICT (host) DO UPDATE SET robots=excluded.robots, robots_at=excluded.robots_at",
                    (host, text, now()))

    async def _wave(self, job: Job, batch: list, patient: bool) -> None:
        hosts = {r["host"] for r in batch}
        try:
            await self._open_pages(job, batch, patient)
        finally:
            # katana limits requests inside a wave; the rest keeps waves apart.
            for host in hosts:
                self._rest_until[host] = time.monotonic() + 1.0
            self._busy -= hosts

    async def _open_pages(self, job: Job, batch: list, patient: bool) -> None:
        store, settings = self.engine.store, self.engine.settings
        fresh_after = now() - FRESH_SECONDS
        # A page whose link list was cut must be read again for a new term.
        known = [r for r in batch if store.one(
            "SELECT 1 FROM pages WHERE url=? AND fetched_at>? AND flags NOT LIKE '%cut%'",
            (r["url"], fresh_after))]
        if known:
            await asyncio.to_thread(self._expand_known, job, known)
            seen = {r["url"] for r in known}
            batch = [r for r in batch if r["url"] not in seen]
        if not batch:
            return
        refused: list[str] = []
        if settings["respect_robots"]:
            await self._load_robots(batch)
            for row in batch:
                rules = self._robots.get(row["host"])
                if rules is not None and not rules.can_fetch(row["url"], ROBOTS_AGENT):
                    refused.append(row["url"])
            batch = [r for r in batch if r["url"] not in refused]
        rows = {r["url"]: r for r in batch}
        with store.write() as conn:
            conn.executemany("UPDATE frontier SET state='robots' WHERE job_id=? AND url=?",
                             [(job.id, u) for u in refused])
            conn.executemany("UPDATE frontier SET state='fetching' WHERE job_id=? AND url=?",
                             [(job.id, u) for u in rows])
        job.counters["robots"] += len(refused)
        if not rows:
            return
        responses = await self.engine.tools.katana(
            list(rows), timeout=settings["long_timeout_s"] if patient else 20, retries=int(patient),
            per_host=settings["per_host_per_second"], max_bytes=settings["max_page_mb"] * 1024 * 1024)

        outcomes, moved, scripted, garbled = [], [], [], []
        answered: set[str] = set()
        for response in responses:
            row = rows.get(response.url)
            if row is None or response.error or not response.status or response.url in answered:
                continue
            answered.add(response.url)
            location = response.headers.get("location")
            if 300 <= response.status < 400 and location:
                target = urls.normalize(location, response.url)
                if target and "10.10.34." not in target:
                    moved.append((row, target))
                    continue
            if response.status in (429, 503):
                wait = response.headers.get("retry-after", "")
                pause = min(int(wait), 3600) if wait.isdigit() else 60 * (row["tries"] + 1)
                self._cooldown[row["host"]] = now() + max(pause, 10)
                if row["tries"] < 3:
                    answered.discard(response.url)
                    continue
            if response.body.count(b"\xef\xbf\xbd") > 5:
                garbled.append(response.url)  # not UTF-8; katana's JSON lost the bytes
                continue
            outcome = await self.engine.verifier.judge(response, keep=job.keep)
            if outcome.verdict.reason == "ok_shell":
                scripted.append((row, outcome))
            else:
                outcomes.append((row, outcome))
        if garbled:
            for response in await self.engine.tools.httpx(garbled, timeout=30):
                outcome = await self.engine.verifier.judge(response, keep=job.keep)
                if outcome and response.url in rows:
                    outcomes.append((rows[response.url], outcome))
        for index, (row, shell) in enumerate(scripted):
            shown = None
            if index < 4 and job.id not in self.requests:
                shown = await self.engine.verifier.render(row["url"])
            if shown is None and shell.page.title:
                shell.verdict.status = "working"
                shell.verdict.flags.append("incomplete")
            outcomes.append((row, shown or shell))
        interrupted = job.id in self.requests
        await self.engine.guard.require(30)
        await asyncio.to_thread(self._save_wave, job, rows, outcomes, moved, answered, interrupted)

    def _expand_known(self, job: Job, known: list) -> None:
        """Recently crawled pages are read from the database, not downloaded."""
        read: dict[int, object] = {}
        with self.engine.store.write() as conn:
            for row in known:
                conn.execute("UPDATE frontier SET state='done' WHERE job_id=? AND url=?", (job.id, row["url"]))
                page = conn.execute("SELECT id FROM pages WHERE url=?", (row["url"],)).fetchone()
                if page is None:  # deleted a moment ago
                    continue
                read[page["id"]] = row
                job.counters["pages"] += 1
                job.counters["reused"] += 1
                job.host_pages[row["host"]] += 1
                links = conn.execute(
                    "SELECT to_url, anchor FROM links WHERE from_page=?", (page["id"],)).fetchall()
                self._follow(conn, job, row, [(link["to_url"], link["anchor"]) for link in links])
            self._record_hits(conn, job, read)

    def _follow(self, conn, job: Job, row, links: list[tuple[str, str]]) -> None:
        depth = row["depth"] + 1
        self._enqueue(conn, job, [
            (u, depth, urls.score_link(
                u, a, job.term, depth, same_site=urls.host_of(u) == row["host"],
                parent_score=min(row["score"], 60)), row["url"])
            for u, a in links
        ])

    def _save_wave(self, job: Job, rows: dict, outcomes: list, moved: list, answered: set,
                   interrupted: bool) -> None:
        indexer, counters = self.engine.indexer, job.counters
        saved: dict[int, object] = {}
        with self.engine.store.write() as conn:
            def state(url: str, value: str) -> None:
                conn.execute("UPDATE frontier SET state=? WHERE job_id=? AND url=?", (value, job.id, url))

            for row, outcome in outcomes:
                verdict, page = outcome.verdict, outcome.page
                if verdict.status != "working":
                    counters["unreadable"] += 1
                    state(row["url"], verdict.status)
                    self._ask_for_check(conn, row["host"])
                    continue
                page.url = row["url"]
                flags = [*verdict.flags, "cut"] if page.links_cut else verdict.flags
                page_id = indexer.save_page(
                    conn, page, outcome.html, http_status=outcome.response.status, flags=flags,
                    depth=row["depth"], parent=row["parent_url"], via=outcome.response.via)
                state(row["url"], "done")
                if page_id is None:
                    continue
                saved[page_id] = row
                counters["pages"] += 1
                counters["deepest"] = max(counters["deepest"], row["depth"])
                job.host_pages[row["host"]] += 1
                self._seen_working(conn, row, outcome)
                indexer.discover(conn, page.links, row["host"])
                copies = conn.execute(
                    "SELECT COUNT(*) FROM pages WHERE site_id=(SELECT site_id FROM pages WHERE id=?) "
                    "AND content_hash=(SELECT content_hash FROM pages WHERE id=?)", (page_id, page_id),
                ).fetchone()[0]
                if copies > 3:
                    counters["traps"] += 1  # same text under many addresses: do not go deeper
                else:
                    self._follow(conn, job, row, page.links)
            for row, target in moved:
                state(row["url"], "moved")
                self._enqueue(conn, job, [(target, row["depth"], row["score"] + 1, row["parent_url"])])
            for url, row in rows.items():
                if url in answered:
                    continue
                if interrupted:
                    state(url, "queued")
                elif row["tries"] < 2:
                    conn.execute(
                        "UPDATE frontier SET state='queued', tries=tries+1, score=score-15 "
                        "WHERE job_id=? AND url=?", (job.id, url))
                else:
                    counters["failed"] += 1
                    state(url, "failed")
                    self._ask_for_check(conn, row["host"])
            self._record_hits(conn, job, saved)
            conn.execute("UPDATE jobs SET counters=?, updated_at=? WHERE id=?",
                         (json.dumps(counters), now(), job.id))

    def _record_hits(self, conn, job: Job, saved: dict) -> None:
        if not saved:
            return
        marks = ",".join("?" * len(saved))
        for hit in conn.execute(
            f"SELECT rowid FROM pages_fts WHERE pages_fts MATCH ? AND rowid IN ({marks})",
            (job.match, *saved),
        ).fetchall():
            row = saved[hit[0]]
            added = conn.execute("INSERT OR IGNORE INTO job_hits VALUES (?,?,?,?)",
                                 (job.id, hit[0], row["depth"], now())).rowcount
            job.counters["hits"] += added
            if row["host"] not in job.hosts_with_hits:
                job.hosts_with_hits.add(row["host"])
                conn.execute("UPDATE frontier SET score=score-40 WHERE job_id=? AND host=? "
                             "AND state='queued' AND score<100", (job.id, row["host"]))

    @staticmethod
    def _ask_for_check(conn, host: str) -> None:
        """The crawler never judges a site; it asks the verification engine to."""
        conn.execute("UPDATE sites SET needs_long_check=1 WHERE host=? AND status='unverified'", (host,))

    def _seen_working(self, conn, row, outcome) -> None:
        site = conn.execute("SELECT id, status FROM sites WHERE host=?", (row["host"],)).fetchone()
        if site is None or site["status"] == "working":
            return
        conn.execute(
            "UPDATE sites SET status='working', reason=?, flags=?, http_status=?, working_url=?, "
            "last_check_at=?, next_check_at=?, fail_count=0, needs_long_check=0 WHERE id=?",
            (outcome.verdict.reason, ",".join(outcome.verdict.flags), outcome.response.status, row["url"],
             now(), now() + 6 * 3600, site["id"]))
        conn.execute(
            "INSERT INTO check_history (site_id, checked_at, url, status, reason, flags, stage, http_status, "
            "load_ms) VALUES (?,?,?,'working',?,?,?,?,NULL)",
            (site["id"], now(), row["url"], outcome.verdict.reason, ",".join(outcome.verdict.flags),
             f"crawl:{outcome.response.via}", outcome.response.status))

    # ---- status for the interface ----

    def describe(self, row) -> dict:
        live = self.current if self.current is not None and self.current.id == row["id"] else None
        counters = dict(live.counters) if live else json.loads(row["counters"])
        queue = self.engine.store.value(
            "SELECT COUNT(*) FROM frontier WHERE job_id=? AND state IN ('queued','fetching')", (row["id"],), 0)
        sites = self.engine.store.value(
            "SELECT COUNT(DISTINCT host) FROM frontier WHERE job_id=? AND state='done'", (row["id"],), 0)
        found = self.engine.store.value(
            "SELECT COUNT(*) FROM job_hits WHERE job_id=?", (row["id"],), 0)
        return {
            "id": row["id"], "term": row["term"], "state": row["state"], "phase": live.phase if live else row["phase"],
            "note": row["note"], "options": json.loads(row["options"]), "counters": counters,
            "queue": queue, "sites": sites, "found": found, "hosts_now": sorted(self._busy) if live else [],
            "stopping": self.requests.get(row["id"], ""), "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

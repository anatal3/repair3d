"""Deep search: a persistent best-first crawl that stops only when it should.

The queue lives in SQLite and is shared by all searches, so a page is fetched
once, pause and resume are exact, and every search leaves the index richer.
katana does the fetching (one process per host at a time, which is also the
politeness limit); this file only decides what to open next.
"""

from __future__ import annotations

import asyncio
import json
import re
import sqlite3
import time
from collections import Counter, deque
from typing import TYPE_CHECKING, Any
from urllib.parse import quote, urlsplit

from .classify import Answer, judge
from .extract import Link, Page, parse, parse_listing
from .store import DONE, FAILED, READY, SKIPPED, WAITING, now
from .text import Term
from .tools import MAX_BODY, ToolMissing
from .netstate import NotInShutdown
from .urls import is_file, is_trap, normalize, readable, site_key, template
from .verify import digest

if TYPE_CHECKING:
    from .engine import Engine

BOOST_LINK = 60_000  # the term is in the link text or address
BOOST_ENGINE = 40_000  # result of Bertina
BOOST_SITE = 20_000  # site whose name, note or tag has the term
BATCH = 8


class Robots:
    """robots.txt by RFC 9309 (longest match, * and $).

    Own code because urllib.robotparser ignores wildcards, which would make us
    crawl what a site asked not to be crawled.
    """

    def __init__(self, text: str) -> None:
        self.rules: list[tuple[str, bool]] = []
        self.delay = 0.0
        groups: list[tuple[set[str], list[tuple[str, bool]], list[float]]] = []
        open_group = False
        for raw in text.splitlines()[:5000]:
            line = raw.split("#", 1)[0].strip()
            if ":" not in line:
                continue
            key, value = (part.strip() for part in line.split(":", 1))
            key = key.lower()
            if key == "user-agent":
                if not open_group:
                    groups.append((set(), [], []))
                    open_group = True
                groups[-1][0].add(value.lower())
                continue
            open_group = False
            if not groups:
                continue
            if key in ("allow", "disallow") and value:
                groups[-1][1].append((value, key == "allow"))
            elif key == "crawl-delay":
                try:
                    groups[-1][2].append(float(value))
                except ValueError:
                    pass
        for wanted in ("rozaneh", "*"):
            chosen = [group for group in groups if wanted in group[0]]
            if chosen:
                self.rules = [rule for group in chosen for rule in group[1]]
                self.delay = max([delay for group in chosen for delay in group[2]], default=0.0)
                break

    def allows(self, url: str) -> bool:
        parts = urlsplit(url)
        path = parts.path + (f"?{parts.query}" if parts.query else "")
        best = (-1, True)
        for pattern, allow in self.rules:
            regex = re.escape(pattern).replace(r"\*", ".*")
            if regex.endswith(r"\$"):
                regex = regex[:-2] + "$"
            if re.match(regex, path) and (len(pattern), allow) > best:
                best = (len(pattern), allow)
        return best[1]


class Indexer:
    """Stores a page with its words, links and tags, and queues new links."""

    def __init__(self, engine: "Engine") -> None:
        self.engine = engine

    def add(self, answer: Answer, page: Page, site: dict[str, Any], depth: int, term: Term | None,
            extra: list[str] | None = None) -> int:
        """Returns how well the page matches the current term (0: not at all)."""
        store = self.engine.store
        self.engine.net.require()
        url = normalize(answer.final_url or answer.url) or answer.url
        known = {link.url for link in page.links}
        links = page.links + [Link(item, "") for item in dict.fromkeys(extra or []) if item not in known]
        with store.write() as db:  # done either way, or the queue would offer it again forever
            db.execute("UPDATE queue SET state=? WHERE url IN (?,?)", (DONE, url, answer.url))
        page_digest = digest(f"{page.title} {page.text}")
        twin = store.value("SELECT url FROM pages WHERE hash=? AND site_id=? AND url<>? LIMIT 1",
                           (page_digest, site["id"], url))
        if twin and page.text:
            return 0  # same content under another address: nothing new, and a common loop
        body_words = f"{page.title} {page.headings} {page.description} {page.keywords}"
        tags = self.engine.tagger.tag([
            (page.title, 6), (page.headings, 2.5), (f"{page.description} {page.keywords}", 3),
            (re.sub(r"[.\-:]", " ", site["host"]), 2), (page.text[:80_000], 1),
        ])
        store.save_page(
            url=url, site_id=site["id"], depth=depth, http_status=answer.status, title=page.title,
            description=page.description, headings=page.headings, text=page.text, html=answer.body, digest=page_digest,
            links=[(link.url, link.anchor) for link in links], page_tags=tags, partial=page.partial,
            keep_html=self.engine.settings["save_html"],
        )
        with store.write():
            self._queue(links, site, depth, term)
        if term is None:
            return 0
        return max(term.level(body_words), term.level(readable(url)), term.level(page.text))

    def _queue(self, links: list[Link], site: dict[str, Any], depth: int, term: Term | None) -> None:
        store = self.engine.store
        base = max(0, int(site["priority"]) - 40 * (depth + 1))
        plain = 0
        hosts: dict[str, bool] = {}
        for link in links:
            url = link.url
            if is_file(url) or is_trap(url):
                continue
            host = site_key(url)
            if host not in hosts:
                hosts[host] = store.acceptable(url)
                if hosts[host] and host != site["host"]:
                    origin = "{0.scheme}://{0.netloc}/".format(urlsplit(url))
                    store.add_site(origin, "link", priority=20 if host.endswith(".ir") else 5)
            if not hosts[host]:
                continue
            words = f"{link.anchor} {readable(url)}"
            boost = BOOST_LINK - depth * 100 if term and term.level(words) else 0
            if not boost:
                plain += 1
                if plain > 600:
                    continue
            inside = host == site["host"]
            store.enqueue(url, depth + 1, base if inside else max(0, base // 4), boost, words)


class DeepSearch:
    """One user search. ``state``: running, paused, done, stopped."""

    def __init__(self, engine: "Engine", row: dict[str, Any]) -> None:
        self.engine = engine
        self.id: int = row["id"]
        self.term = Term(row["term"])
        self.limits: dict[str, int] = {**engine.search_limits(), **json.loads(row["limits"] or "{}")}
        saved = json.loads(row["stats"] or "{}")
        self.stats: dict[str, Any] = {
            "pages": 0, "sites": 0, "found_pages": 0, "found_hosts": [], "deepest": 0, "robots": 0,
            "bertina": "", "bertina_found": 0, "seconds": 0, "silent": 0, **saved,
        }
        self.state = "running"
        self.message = ""
        self.events: deque[dict[str, Any]] = deque(maxlen=14)
        self._wanted = "running"
        self._busy: set[str] = set()
        self._skip: set[str] = set()
        self._asked: set[str] = set()
        self._cool: dict[str, float] = {}
        self._denied: Counter[str] = Counter()
        self._per_host: Counter[str] = Counter()
        self._found_on: Counter[str] = Counter()
        self._shapes: Counter[str] = Counter()
        self._rendered: Counter[str] = Counter()
        self._feeding = True
        self._bertina_busy = True
        self._begin = time.monotonic()
        self._before = int(self.stats["seconds"])
        # "Search deeper" grants the same budget again, counted from here.
        self._start_pages = int(self.stats["pages"])
        self._start_found = len(self.stats["found_hosts"])
        self._late: set[asyncio.Task[None]] = set()

    # -- control -----------------------------------------------------------

    def request(self, state: str) -> None:
        self._wanted = state

    @property
    def going(self) -> bool:
        return self._wanted == "running"

    def note(self, text: str, url: str = "", kind: str = "info") -> None:
        self.events.appendleft({"at": now(), "text": text, "url": url, "kind": kind})

    def view(self) -> dict[str, Any]:
        return {
            "id": self.id, "term": self.term.raw, "state": self.state, "message": self.message, "limits": self.limits,
            "stats": {**self.stats, "found_sites": len(self.stats["found_hosts"])}, "events": list(self.events),
            "busy": sorted(self._busy)[:8],
        }

    def save(self) -> None:
        self.stats["seconds"] = self._before + int(time.monotonic() - self._begin)
        with self.engine.store.write() as db:
            db.execute(
                "UPDATE searches SET state=?, stats=?, message=?, updated_at=? WHERE id=?",
                (self.state, json.dumps(self.stats, ensure_ascii=False), self.message, now(), self.id),
            )

    # -- main --------------------------------------------------------------

    async def run(self) -> None:
        keeper: asyncio.Task[None] | None = None
        try:
            self._boost_known()
            self.save()
            workers = [asyncio.create_task(self._worker()) for _ in range(self.engine.settings["workers"])]
            others = [asyncio.create_task(self._feeder()), asyncio.create_task(self._bertina())]
            keeper = asyncio.create_task(self._keeper())
            results = await asyncio.gather(*workers, *others, return_exceptions=True)
            for result in results:
                readonly = isinstance(result, sqlite3.OperationalError) and self.engine.store.frozen
                if isinstance(result, NotInShutdown) or readonly:
                    self._wanted = "paused"
                    self.message = "اینترنت بین‌الملل وصل شد یا شبکه قطع شد؛ جست‌وجو نگه داشته شد"
                elif isinstance(result, ToolMissing):
                    self._wanted = "paused"
                    self.message = f"ابزار {result} نصب نیست"
                elif isinstance(result, Exception):
                    self._wanted = "paused"
                    self.message = f"خطای داخلی: {type(result).__name__}: {result}"
        finally:
            for task in [*self._late, *([keeper] if keeper else [])]:
                task.cancel()
            self.state = self._wanted if self._wanted != "running" else "done"
            try:
                self.save()
            except Exception:  # noqa: BLE001 - read-only during international access
                pass

    async def _keeper(self) -> None:
        while True:
            await asyncio.sleep(2)
            self.save()

    def _finish(self, message: str) -> None:
        if self.going:
            self._wanted = "done"
            self.message = message

    def _limits_reached(self) -> bool:
        if len(self.stats["found_hosts"]) - self._start_found >= self.limits["stop_after_sites"]:
            self._finish("به تعداد سایتی که خواسته بودید رسید")
        elif self.stats["pages"] - self._start_pages >= self.limits["max_pages"]:
            self._finish("به سقف تعداد صفحه رسید")
        return not self.going

    def _boost_known(self) -> None:
        """What the database already knows about the term comes first."""
        store, words = self.engine.store, self.term.words
        where = " AND ".join("hint LIKE ?" for _ in words)
        with store.write() as db:
            db.execute("UPDATE queue SET score=base WHERE score<>base")
            # Failed pages about this term deserve another try, too.
            db.execute(
                f"UPDATE queue SET score=base+{BOOST_LINK}, tries=CASE WHEN state=2 THEN 1 ELSE tries END, "
                f"state=CASE WHEN state=2 THEN 0 ELSE state END WHERE state IN (0,2,5,6) AND {where}",
                [f"%{word}%" for word in words],
            )
            # Pages read long ago are read again, after everything that is new.
            db.execute(
                "UPDATE queue SET state=0, score=base-5000 WHERE state=1 AND url IN "
                "(SELECT url FROM pages WHERE fetched_at<?)",
                (now() - 14 * 24 * 3600,),
            )
            # A listing that was too long to keep every link is read again for this term.
            db.execute(
                f"UPDATE queue SET state=0, score=base+{BOOST_LINK} WHERE url IN (SELECT p.url FROM pages_fts "
                "JOIN pages p ON p.id=pages_fts.rowid WHERE pages_fts MATCH ? AND p.partial=1 LIMIT 40)",
                (self.term.fts(),),
            )
            for site in store.match_sites(self.term, 200, ("unverified", "working", "unknown", "unreachable")):
                db.execute(
                    f"UPDATE queue SET score=MAX(score, base+{BOOST_SITE}-depth*500), "
                    "state=CASE WHEN state=6 AND ?='unreachable' THEN 5 ELSE state END "
                    "WHERE host=? AND state IN (0,5,6)",
                    (site["status"], site["host"]),
                )
        self.note("پایگاه محلی بررسی شد")

    async def _bertina(self) -> None:
        try:
            results, note = await self.engine.ask_bertina(self.term.raw)
            self.stats["bertina"] = note
            self.stats["bertina_found"] = len(results)
            store = self.engine.store
            with store.write():
                for index, link in enumerate(results):
                    if store.add_site(link.url, "bertina", priority=120, title="") is None:
                        continue
                    store.enqueue(link.url, 0, 120, BOOST_ENGINE - index * 20, f"{link.anchor} {readable(link.url)}")
            self.note(f"برتینا: {note}", kind="ok" if results else "warn")
        finally:
            self._bertina_busy = False

    # -- opening unverified sites -----------------------------------------

    async def _feeder(self) -> None:
        store = self.engine.store
        size = self.engine.settings["parallel_checks"]
        try:
            while self.going and not self._limits_reached():
                rows = store.all(
                    "SELECT url, host, depth, score-base AS boost FROM queue WHERE state=? AND depth<=? "
                    "AND host NOT IN (SELECT value FROM json_each(?)) ORDER BY score DESC LIMIT 400",
                    (WAITING, self.limits["max_depth"], json.dumps(list(self._asked))),
                )
                if not rows:
                    if self._bertina_busy or self._busy:
                        await asyncio.sleep(0.5)
                        continue
                    break
                chosen: dict[str, str] = {}
                for row in rows:
                    if row["host"] not in chosen and len(chosen) < size:
                        chosen[row["host"]] = row["url"]
                self._asked.update(chosen)
                sites = [site for host in chosen if (site := store.one("SELECT * FROM sites WHERE host=?", (host,)))]
                again = [site for site in sites if site["status"] in ("unreachable", "filtered")]
                fresh = [site for site in sites if site not in again]
                extra = {host: url for host, url in chosen.items() if urlsplit(url).path not in ("", "/")}
                outcomes = await self.engine.verifier.fast(fresh, extra) if fresh else []
                for site, outcome in zip(fresh, outcomes):
                    self.stats["sites"] += 1
                    if outcome is None:
                        self.stats["silent"] += 1
                        self.engine.postpone(site["id"])
                        continue
                    self._opened(site, self.engine.apply(outcome, self.term), outcome.status, extra.get(site["host"], ""))
                for site in again[:4]:
                    # Long retries run beside the search, not in front of it.
                    task = asyncio.create_task(self._retry(site))
                    self._late.add(task)
                    task.add_done_callback(self._late.discard)
            while self._late and self.going:
                await asyncio.wait(set(self._late), timeout=1)
        finally:
            self._feeding = False

    async def _retry(self, site: dict[str, Any]) -> None:
        try:
            outcome = await self.engine.verifier.full(site)
            self.stats["sites"] += 1
            if outcome is not None:
                self._opened(site, self.engine.apply(outcome, self.term), outcome.status, "")
        except (NotInShutdown, ToolMissing, sqlite3.OperationalError):
            pass  # the main tasks notice the same thing and report it

    def _opened(self, site: dict[str, Any], level: int, status: str, special: str) -> None:
        if status == "working":
            self.stats["pages"] += 1
            self._per_host[site["host"]] += 1
        if level:
            self._hit(site["host"], special or site["url"])
        else:
            words = {"working": "باز شد", "unknown": "پاسخ داد ولی خوانده نشد", "filtered": "فیلتر است",
                     "unreachable": "پاسخ نداد"}
            self.note(words.get(status, status), site["url"], "ok" if status == "working" else "warn")

    def _hit(self, host: str, url: str) -> None:
        self.stats["found_pages"] += 1
        self._found_on[host] += 1
        if host not in self.stats["found_hosts"]:
            self.stats["found_hosts"].append(host)
        self.note("پیدا شد", url, "hit")

    # -- reading pages -----------------------------------------------------

    def _pick(self) -> tuple[str, list[dict[str, Any]]] | None:
        store = self.engine.store
        moment = time.monotonic()
        resting = [host for host, until in self._cool.items() if until > moment]
        closed = json.dumps([*self._busy, *self._skip, *resting])
        for row in store.all(
            "SELECT q.host, q.score-q.base AS boost FROM queue q WHERE q.state=? AND q.depth<=? "
            "AND q.host NOT IN (SELECT value FROM json_each(?)) ORDER BY q.score DESC LIMIT 60",
            (READY, self.limits["max_depth"], closed),
        ):
            host = row["host"]
            only_boosted = self._per_host[host] >= self.limits["max_pages_per_site"] or self._found_on[host] >= 6
            if only_boosted and not row["boost"]:
                self._skip.add(host)
                continue
            rows = store.all(
                "SELECT url, depth, score-base AS boost, tries FROM queue WHERE host=? AND state=? AND depth<=? "
                "ORDER BY score DESC LIMIT ?",
                (host, READY, self.limits["max_depth"], BATCH),
            )
            rows = [item for item in rows if item["boost"] or not only_boosted]
            if rows:
                return host, rows
        return None

    async def _worker(self) -> None:
        while self.going and not self._limits_reached():
            picked = self._pick()
            if picked is None:
                resting = any(until > time.monotonic() for until in self._cool.values())
                if not self._busy and not self._feeding and not self._bertina_busy and not resting:
                    self._finish("همهٔ پیوندهای در دسترس بررسی شد")
                    return
                await asyncio.sleep(0.4)
                continue
            host, rows = picked
            self._busy.add(host)
            try:
                await self._read(host, rows)
            finally:
                self._busy.discard(host)

    def _mark(self, url: str, state: int) -> None:
        with self.engine.store.write() as db:
            db.execute("UPDATE queue SET state=?, tries=tries+1 WHERE url=?", (state, url))

    async def _read(self, host: str, rows: list[dict[str, Any]]) -> None:
        engine = self.engine
        site = engine.store.one("SELECT * FROM sites WHERE host=?", (host,))
        if site is None:
            return
        robots = await engine.robots(site)
        by_url: dict[str, dict[str, Any]] = {}
        for row in rows:
            shape = template(row["url"])
            self._shapes[shape] += 1
            blocked = engine.settings["respect_robots"] and not robots.allows(row["url"])
            if blocked:
                self.stats["robots"] += 1
            if blocked or (self._shapes[shape] > 60 and not row["boost"]):
                self._mark(row["url"], SKIPPED)
                continue
            by_url[row["url"]] = row
        if not by_url:
            return
        rate = engine.settings["per_host_rate"]
        if robots.delay:
            rate = 1
            self._cool[host] = time.monotonic() + min(60.0, robots.delay * len(by_url))
        extra: dict[str, list[str]] = {}
        answers: list[Answer] = []
        shells: list[Answer] = []

        async def take(answer: Answer) -> None:
            if not answer.status or "\ufffd" in answer.body or len(answer.body) >= MAX_BODY * 0.95:
                answers.append(answer)
            elif engine.can_render and self._rendered[host] < 25 and judge(answer).kind == "shell":
                self._rendered[host] += 1
                shells.append(answer)
            else:
                self._take(answer, by_url[answer.url], site, extra.get(answer.url))

        def link(source: str, target: str) -> None:
            if target.startswith("redirect:"):
                extra.setdefault(source, []).append(target[9:])
            elif (url := normalize(target)):
                extra.setdefault(source, []).append(url)

        retry = [url for url, row in by_url.items() if row["tries"]]
        first = [url for url in by_url if url not in retry]
        if first:
            await engine.tools.crawl(first, rate=rate, timeout=engine.settings["crawl_timeout"],
                                     address=site["ip"], on_answer=take, on_link=link)
        for answer in shells:  # empty without scripts: let the browser fill it in
            if not self.going:
                return  # still queued, so a resumed search continues here
            rendered = await engine.render(answer.url)
            better = rendered is not None and rendered.status and judge(rendered).kind == "content"
            self._take(rendered if better and rendered else answer, by_url[answer.url], site, extra.get(answer.url))
        # katana drops non-UTF-8 text, so old windows-1256 pages, very long
        # listings and pages that failed once are read again with httpx.
        again = [*retry, *(answer.url for answer in answers if answer.status)]
        for answer in answers:
            if not answer.status:
                self._mark(answer.url, READY if by_url[answer.url]["tries"] < 1 else FAILED)
        if again and self.going:
            got = await engine.tools.fetch(
                again, timeout=engine.settings["long_timeout"], retries=1, purpose="خواندن دوبارهٔ صفحه",
                threads=2, rate=rate, max_body=60_000_000,
            )
            for url, answer in got.items():
                if answer.status and len(answer.body) > MAX_BODY:
                    # Tens of megabytes of names: work beside the event loop, not in it.
                    await asyncio.to_thread(self._take, answer, by_url[url], site, extra.get(url))
                elif answer.status:
                    self._take(answer, by_url[url], site, extra.get(url))
                else:
                    self._mark(url, FAILED)

    def _take(self, answer: Answer, row: dict[str, Any], site: dict[str, Any], extra: list[str] | None) -> None:
        host = site["host"]
        if len(answer.body) > MAX_BODY * 0.95:
            page = parse_listing(answer.body, answer.final_url or answer.url, self.term)
            opened = True
        else:
            verdict = judge(answer)
            page = verdict.page or parse(answer.body, answer.url)
            opened = verdict.opened
            if verdict.kind == "filtered":
                self._mark(answer.url, FAILED)
                self._skip.add(host)
                self.note(verdict.reason, answer.url, "warn")
                return
        if answer.status in (429, 503):
            wait = answer.headers.get("retry-after", "")
            self._cool[host] = time.monotonic() + min(3600, int(wait) if wait.isdigit() else 120)
            with self.engine.store.write() as db:
                db.execute("UPDATE queue SET tries=tries+1, state=? WHERE url=?",
                           (READY if row["tries"] < 2 else FAILED, answer.url))
            self.note("سایت خواست آهسته‌تر برویم؛ کمی بعد ادامه می‌دهیم", answer.url, "warn")
            return
        if not opened:
            self._denied[host] += answer.status in (401, 403)
            if self._denied[host] >= 4:
                self._skip.add(host)
            self._mark(answer.url, FAILED)
            return
        self.stats["pages"] += 1
        self._per_host[host] += 1
        self.stats["deepest"] = max(self.stats["deepest"], row["depth"])
        level = self.engine.indexer.add(answer, page, site, row["depth"], self.term, extra)
        if level:
            self._hit(host, answer.url)
        elif self.stats["pages"] % 3 == 0:
            self.note("خوانده شد", answer.url)


def bertina_address(term: str) -> str:
    return f"https://search.bertina.ir/search?q={quote(term)}"



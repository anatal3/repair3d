"""Puts the parts together: state guard, background checks, sources, searches."""

from __future__ import annotations

import asyncio
import json
import threading
import time
from pathlib import Path
from typing import Any, Awaitable, Callable
from urllib.parse import urlsplit

from .browser import Browser
from .classify import Answer, is_filter_address, judge
from .crawl import DeepSearch, Indexer, Robots, bertina_address
from .extract import Link, search_results
from .netstate import NetState, NotInShutdown, Zones, pick_resolvers
from .store import Store, now
from .tagger import Tagger
from .text import Term, fa
from .tools import Tools, ToolMissing
from .urls import is_foreign_service, normalize, site_key
from .verify import Outcome, Verifier, digest, host_of, is_ip

ROOT = Path(__file__).resolve().parents[2]

# Domestic resolvers published by Mirava and iran.chabokan.net, each one checked
# against Iran's address ranges in data/seed/ir-cidr.txt.
DEFAULT_RESOLVERS = [
    "217.218.127.127", "217.218.155.155", "178.22.122.100", "185.51.200.2",
    "185.98.113.113", "45.9.252.80", "5.200.200.200", "78.157.42.100",
]

DEFAULTS: dict[str, Any] = {
    "resolvers": DEFAULT_RESOLVERS,
    "use_system_resolver": True,
    "max_depth": 6,
    "max_pages": 3000,
    "max_pages_per_site": 300,
    "stop_after_sites": 10,
    "workers": 6,
    "per_host_rate": 2,
    "parallel_checks": 60,
    "fast_timeout": 15,
    "crawl_timeout": 30,
    "long_timeout": 60,
    "browser_timeout": 90,
    "slow_ms": 8000,
    "background": True,
    "respect_robots": True,
    "use_browser": True,
    "save_html": True,
    "recheck_working_h": 24,
    "recheck_unknown_h": 6,
}

RANGES = {
    "max_depth": (1, 30), "max_pages": (10, 200_000), "max_pages_per_site": (5, 20_000), "stop_after_sites": (1, 500),
    "workers": (1, 16), "per_host_rate": (1, 10), "parallel_checks": (5, 200), "fast_timeout": (5, 60),
    "crawl_timeout": (5, 120), "long_timeout": (20, 300), "browser_timeout": (20, 300), "slow_ms": (1000, 60_000),
    "recheck_working_h": (1, 720), "recheck_unknown_h": (1, 720),
}


class Engine:
    def __init__(
        self,
        data: Path,
        *,
        seed: Path | None = ROOT / "data/seed/seed.tsv.gz",
        runtime: Path = ROOT / ".runtime",
        allow_loopback: bool = False,
        probes: list[tuple[str, str, str]] | None = None,
        overrides: dict[str, Any] | None = None,
        bertina: str | None = None,
    ) -> None:
        """``allow_loopback``, ``probes``, ``overrides`` and ``bertina`` exist for
        the test suite only. They are constructor arguments on purpose: no
        setting, file or environment variable can switch them on."""
        self.data = data
        self.seed = seed
        self.allow_loopback = allow_loopback
        self.phase = "starting"
        self.problem = ""
        data.mkdir(parents=True, exist_ok=True)
        self.settings_file = data / "settings.json"
        self.settings = {**DEFAULTS, **self._saved_settings(), **(overrides or {})}
        self.zones = Zones(ROOT / "data/seed/ir-cidr.txt")
        self.store = Store(data / "rozaneh.sqlite", allow_loopback)
        self.net = NetState(self.zones, self.resolvers, probes)
        self.net.on_change = self._on_state
        self.net.anchors = lambda: [
            row["ip"] for row in self.store.all(
                "SELECT ip FROM sites WHERE status='working' AND ip<>'' ORDER BY last_ok DESC LIMIT 4")
        ]
        self.net.log = self.log
        self.tools = Tools(runtime / "bin", data / "tool-home", self.net, self.resolvers, self.log)
        self.browser = Browser(runtime / "browsers")
        self.tagger = Tagger(ROOT / "data/dictionary/terms.tsv.gz", ROOT / "data/dictionary/topics.txt", data / "cache")
        self.verifier = Verifier(self)
        self.indexer = Indexer(self)
        self.bertina_url = bertina
        self.search: DeepSearch | None = None
        self.manual: dict[int, dict[str, Any]] = {}
        self.activity = ""
        self._robots: dict[str, tuple[float, Robots]] = {}
        self._search_task: asyncio.Task[None] | None = None
        self._pending_log: list[tuple[str, str, str, str, str, bool]] = []
        self._log_lock = threading.Lock()
        self.loop: asyncio.AbstractEventLoop | None = None

    # -- settings ----------------------------------------------------------

    def _saved_settings(self) -> dict[str, Any]:
        try:
            saved = json.loads(self.settings_file.read_text("utf8"))
        except (OSError, ValueError):
            return {}
        return {key: value for key, value in saved.items() if key in DEFAULTS}

    def change_settings(self, wanted: dict[str, Any]) -> dict[str, Any]:
        """Settings are a separate file, so they can change in any state."""
        fresh = dict(self.settings)
        for key, value in wanted.items():
            if key in RANGES:
                low, high = RANGES[key]
                fresh[key] = max(low, min(high, int(value)))
            elif key in DEFAULTS and isinstance(DEFAULTS[key], bool):
                fresh[key] = bool(value)
            elif key == "resolvers":
                items = [str(item).strip() for item in value if str(item).strip()]
                foreign = [item for item in items if self.zones.of(item) not in ("ir", "local")]
                if foreign:
                    raise ValueError(f"این DNS در محدودهٔ نشانی‌های ایران نیست و پذیرفته نشد: {'، '.join(foreign)}")
                if not items:
                    raise ValueError("دست‌کم یک DNS داخلی لازم است")
                fresh[key] = items[:16]
        self.settings.update(fresh)
        self.settings_file.write_text(json.dumps(self.settings, ensure_ascii=False, indent=2), "utf8")
        return self.settings

    def search_limits(self) -> dict[str, int]:
        return {key: self.settings[key] for key in ("max_depth", "max_pages", "max_pages_per_site", "stop_after_sites")}

    def resolvers(self) -> list[str]:
        return self.resolver_report()[0]

    def resolver_report(self) -> tuple[list[str], list[str]]:
        return pick_resolvers(
            self.settings["resolvers"], self.settings["use_system_resolver"], self.zones, self.allow_loopback
        )

    # -- state -------------------------------------------------------------

    def _on_state(self, state: str) -> None:
        # International internet: SQLite itself refuses writes from here on.
        self.store.freeze(state in ("international", "checking"))
        if state != "domestic" and self.search:
            self.search.request("paused")
        print(f"state: {state}", flush=True)

    def writable(self) -> None:
        if self.net.state in ("international", "checking"):
            raise NotInShutdown(self.net.state)

    def log(self, rows: list[tuple[str, str, str, str, str, bool]]) -> None:
        with self._log_lock:
            self._pending_log.extend(rows)

    def _flush_log(self) -> None:
        with self._log_lock:
            rows, self._pending_log = self._pending_log, []
        if rows and not self.store.frozen:
            self.store.log_connections(rows)

    # -- life cycle --------------------------------------------------------

    async def prepare(self) -> None:
        self.loop = asyncio.get_running_loop()
        self.phase = "database"
        if self.seed and self.seed.exists():
            added = await asyncio.to_thread(self.store.import_seed, self.seed)
            if added:
                print(f"initial database: {added} sites", flush=True)
        with self.store.write() as db:
            db.execute("UPDATE searches SET state='paused' WHERE state='running'")
        self.phase = "dictionary"
        try:
            await asyncio.to_thread(self.tagger.load)
            await asyncio.to_thread(self._tag_seed)
        except Exception as error:  # noqa: BLE001 - search works without tags
            self.problem = f"واژه‌نامه بارگذاری نشد: {error}"
            print("tagger:", error, flush=True)
        self.store.freeze(True)
        self.phase = "ready"

    def _tag_seed(self) -> None:
        """Entries with a description get their first tags from it."""
        if self.store.value("SELECT value FROM meta WHERE key='seed_tags'"):
            return
        rows = self.store.all("SELECT id, host, note, title FROM sites WHERE note<>''")
        with self.store.write() as db:
            for row in rows:
                found = self.tagger.tag([(row["note"], 3), (row["title"], 3)], 8)
                self.store.set_site_tags(row["id"], row["host"], found)
            db.execute("INSERT OR REPLACE INTO meta(key,value) VALUES('seed_tags','1')")

    async def run(self) -> None:
        await self.prepare()
        await asyncio.gather(
            self.net.watch(), self._repeat(self.quick_step, 8), self._repeat(self.full_step, 15), self._flusher()
        )

    async def _flusher(self) -> None:
        while True:
            await asyncio.sleep(3)
            try:
                self._flush_log()
            except Exception as error:  # noqa: BLE001
                print("log:", error, flush=True)

    async def _repeat(self, job: Callable[[], Awaitable[bool]], pause: float) -> None:
        """Run a background job while the shutdown lasts; it returns True if it worked."""
        while True:
            worked = False
            try:
                if self.net.active and self.settings["background"]:
                    worked = await job()
            except (NotInShutdown, ToolMissing) as error:
                self.activity = "" if isinstance(error, NotInShutdown) else f"ابزار {error} نصب نیست"
            except Exception as error:  # noqa: BLE001 - keep the loop alive
                if not self.store.frozen:
                    print("background:", type(error).__name__, error, flush=True)
            await asyncio.sleep(0.5 if worked else pause)

    async def quick_step(self) -> bool:
        """Directory pages first, then a batch of sites that are due."""
        due = self.store.one(
            "SELECT * FROM sources WHERE kind='directory' AND (last_run IS NULL OR last_run<?) ORDER BY last_run LIMIT 1",
            (now() - 24 * 3600,),
        )
        if due:
            self.activity = f"خواندن فهرست {due['url']}"
            await self.extract_source(due)
            return True
        if self.search is not None and self.search.state == "running":
            self.activity = ""
            return False  # the search opens new sites itself, in a better order
        fresh = self.store.all(
            "SELECT * FROM sites WHERE stage=0 AND next_check<=? ORDER BY priority DESC, next_check LIMIT ?",
            (now(), self.settings["parallel_checks"]),
        )
        self.activity = f"در حال بررسی {fa(len(fresh))} سایت" if fresh else ""
        for site, outcome in zip(fresh, await self.verifier.fast(fresh) if fresh else []):
            if outcome is None:
                self.postpone(site["id"])
            else:
                self.apply(outcome, None)
        return bool(fresh)

    async def full_step(self) -> bool:
        """Sites that were silent once get every retry. Slow, so it has its own loop."""
        silent = self.store.all(
            "SELECT * FROM sites WHERE stage=1 AND next_check<=? ORDER BY priority DESC, last_ok DESC LIMIT ?",
            (now(), max(4, self.settings["parallel_checks"] // 3)),
        )
        for site, outcome in zip(silent, await self.verifier.full_batch(silent) if silent else []):
            if outcome is None:
                # Our own network failed: the site keeps its state and is tried later.
                with self.store.write() as db:
                    db.execute("UPDATE sites SET next_check=? WHERE id=?", (now() + 300, site["id"]))
            else:
                self.apply(outcome, None)
        return bool(silent)

    def postpone(self, site_id: int) -> None:
        """No answer in the quick pass proves nothing; queue the full check."""
        with self.store.write() as db:
            db.execute("UPDATE sites SET stage=1, next_check=0 WHERE id=?", (site_id,))

    def apply(self, outcome: Outcome, term: Term | None) -> int:
        """Record a check and index the home page. Returns the match level."""
        self.net.require()
        site, answer, verdict = outcome.site, outcome.answer, outcome.verdict
        page = verdict.page if verdict else None
        opened = outcome.status == "working" and answer is not None and page is not None
        url = site["url"]
        # A deep result may prove that a site works, but its address stays the home page.
        if answer and opened and urlsplit(answer.url).path in ("", "/"):
            url = normalize(answer.final_url or answer.url) or url
        self.store.record_check(
            site["id"], url=url, status=outcome.status, reason=outcome.reason, method=outcome.method,
            slow=outcome.slow, incomplete=outcome.incomplete, load_ms=answer.ms if answer else None,
            ip=answer.ip if answer else "", title=page.title if opened and page else "",
            home_hash=digest(page.text) if page and page.text else "",
            next_check=self.verifier.next_check(outcome.status, site["fails"], now()), detail=outcome.detail,
        )
        if outcome.again:
            self.postpone(site["id"])
        if not opened or answer is None or page is None:
            return 0
        fresh = self.store.one("SELECT * FROM sites WHERE id=?", (site["id"],)) or site
        return self.indexer.add(answer, page, fresh, 0, term)

    # -- user actions ------------------------------------------------------

    async def check_now(self, site_id: int) -> None:
        site = self.store.one("SELECT * FROM sites WHERE id=?", (site_id,))
        if site is None:
            return
        entry = self.manual[site_id] = {"running": True, "step": "شروع بررسی", "result": ""}
        try:
            outcome = await self.verifier.full(site, lambda text: entry.update(step=text))
            if outcome is None:
                entry["result"] = "شبکهٔ داخلی پاسخ نمی‌دهد؛ نتیجه‌ای دربارهٔ سایت ثبت نشد"
            else:
                self.apply(outcome, self.search.term if self.search else None)
                entry["result"] = outcome.reason
        except NotInShutdown:
            entry["result"] = "اینترنت بین‌الملل وصل است؛ چیزی ثبت نشد"
        except ToolMissing as error:
            entry["result"] = f"ابزار {error} نصب نیست"
        except Exception as error:  # noqa: BLE001 - shown to the user
            entry["result"] = f"بررسی ناتمام ماند: {type(error).__name__}"
            print("check_now:", type(error).__name__, error, flush=True)
        finally:
            entry["running"] = False

    async def ask_bertina(self, term: str) -> tuple[list[Link], str]:
        """Outside results of search.bertina.ir for this term."""
        url = self.bertina_url.replace("{query}", term) if self.bertina_url else bertina_address(term)
        got = await self.tools.fetch([url], timeout=self.settings["long_timeout"], retries=2, purpose="جست‌وجو در برتینا")
        answer = got[url]
        verdict = judge(answer)
        own = site_key(url).split(".", 1)[-1] if not self.bertina_url else site_key(url)
        results = search_results(answer.body, verdict.page, own) if verdict.page and verdict.opened else []
        if not results and self.can_render and verdict.kind in ("content", "shell", "failed"):
            rendered = await self.render(url)
            if rendered is not None:
                verdict = judge(rendered)
                if verdict.page and verdict.opened:
                    results = search_results(rendered.body, verdict.page, own)
        if results:
            return results[:60], f"{fa(len(results))} نتیجه"
        if verdict.kind == "failed":
            return [], "پاسخ نداد"
        return [], "نتیجه‌ای نداشت" if verdict.opened else verdict.reason

    @property
    def can_render(self) -> bool:
        return bool(self.settings["use_browser"]) and self.browser.available

    async def render(self, url: str) -> Answer | None:
        """Open one page in the browser, for content that scripts create."""
        host = host_of(url)
        addresses = {host: host} if is_ip(host) else {}
        wanted, answer = [host], None
        for _ in range(2):
            names = [name for name in wanted if name not in addresses]
            found = await self.tools.dns(names, self.resolvers()[0]) if names else {}
            for name in names:
                address = next((ip for ip in found.get(name, []) if not is_filter_address(ip)), "")
                if address:
                    addresses[name] = address
            if host not in addresses or (answer is not None and not found):
                break
            self.net.require()
            rendered = await self.browser.open(url, addresses, self.settings["browser_timeout"], patient=True)
            answer = rendered.answer
            self.log([("chromium", "باز کردن با مرورگر", host, addresses[host],
                       self.zones.of(addresses[host]), bool(answer.status))])
            # The page may load its data from another domestic host: allow it, once.
            wanted = [name for name in rendered.unresolved if not is_foreign_service(name)][:12]
            if not wanted:
                break
        return answer

    async def extract_source(self, source: dict[str, Any]) -> None:
        """Read a directory page and add every outside link as unverified."""
        url = source["url"]
        got = await self.tools.fetch([url], timeout=self.settings["long_timeout"], retries=2, purpose="خواندن صفحهٔ فهرست")
        verdict = judge(got[url])
        page = verdict.page if verdict.opened else None
        if verdict.kind in ("shell", "failed") and self.can_render:
            rendered = await self.render(url)
            if rendered is not None:
                second = judge(rendered)
                if second.opened:
                    verdict, page = second, second.page
        found = 0
        if page is not None:
            own = site_key(url)
            with self.store.write():
                for link in page.links:
                    if site_key(link.url) == own:
                        self.store.enqueue(link.url, 1, 260, 0, link.anchor)
                    elif self.store.add_site(link.url, f"dir:{own}", 300, link.anchor) is not None:
                        found += 1
                        if link.url.split("/", 3)[3]:
                            self.store.enqueue(link.url, 0, 300, 0, link.anchor)
        with self.store.write() as db:
            db.execute(
                "UPDATE sources SET last_run=?, result=?, found=? WHERE id=?",
                (now(), f"{fa(found)} پیوند بیرونی پیدا شد" if page else verdict.reason, found, source["id"]),
            )

    def add_sources(self, text: str, kind: str) -> dict[str, Any]:
        added, refused = 0, []
        for line in text.replace(",", "\n").splitlines():
            line = line.strip()
            if not line:
                continue
            url = normalize(line)
            if not url or self.store.add_site(line, "user", 800) is None:
                refused.append(line[:120])
                continue
            with self.store.write() as db:
                db.execute(
                    "INSERT INTO sources(url,kind,origin,added_at) VALUES(?,?,?,?) "
                    "ON CONFLICT(url) DO UPDATE SET kind=excluded.kind, last_run=NULL",
                    (url, kind, "user", now()),
                )
                # Something the user adds is checked first, even if it failed before.
                db.execute("UPDATE sites SET next_check=0, stage=0 WHERE host=?", (site_key(url),))
            if url.split("/", 3)[3]:
                self.store.enqueue(url, 0, 800, 0, "")
            added += 1
        return {"added": added, "refused": refused}

    async def start_search(self, term: str, limits: dict[str, Any] | None = None, resume: int | None = None) -> int:
        self.net.require()
        await self.stop_search("paused")
        if resume is None:
            wanted = {**self.search_limits()}
            for key, value in (limits or {}).items():
                if key in wanted:
                    low, high = RANGES[key]
                    wanted[key] = max(low, min(high, int(value)))
            clean = Term(term)
            if not clean:
                raise ValueError("واژه‌ای برای جست‌وجو وارد نشده است")
            with self.store.write() as db:
                resume = db.execute(
                    "INSERT INTO searches(term,key,state,limits,started_at,updated_at) VALUES(?,?,?,?,?,?)",
                    (clean.raw, clean.key, "running", json.dumps(wanted), now(), now()),
                ).lastrowid
        row = self.store.one("SELECT * FROM searches WHERE id=?", (resume,))
        if row is None:
            raise ValueError("این جست‌وجو پیدا نشد")
        self.search = DeepSearch(self, row)
        self._search_task = asyncio.create_task(self.search.run())
        return self.search.id

    async def stop_search(self, state: str) -> None:
        if self.search and self._search_task and not self._search_task.done():
            self.search.request(state)
            done, _ = await asyncio.wait({self._search_task}, timeout=2)
            if not done:
                self._search_task.cancel()
                await asyncio.gather(self._search_task, return_exceptions=True)
                self.search.state = state
                if not self.store.frozen:
                    self.search.save()

    async def robots(self, site: dict[str, Any]) -> Robots:
        host = site["host"]
        kept = self._robots.get(host)
        if kept and time.time() - kept[0] < 24 * 3600:
            return kept[1]
        address = "/".join(site["url"].split("/", 3)[:3]) + "/robots.txt"
        got = await self.tools.fetch([address], timeout=12, retries=0, purpose="خواندن robots.txt", threads=1)
        answer = got[address]
        plain = answer.status == 200 and "<html" not in answer.body[:400].lower()
        rules = Robots(answer.body if plain else "")
        self._robots[host] = (time.time(), rules)
        return rules

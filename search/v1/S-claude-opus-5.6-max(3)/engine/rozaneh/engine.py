"""Wires everything together and owns the background loops."""

from __future__ import annotations

import asyncio
import hashlib
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit

from . import config, search, urls
from .browser import Browser
from .crawl import Crawler
from .db import RecordingBlocked, Store, now
from .egress import Egress, EgressLog, PinnedDNS
from .guard import Blocked, Guard
from .indexer import Indexer
from .tagger import Tagger
from .tools import Toolbox
from .verify import Verifier

USER_SOURCE = "افزوده‌ی شما"


@dataclass
class Options:
    data_dir: Path
    runtime: Path
    seed_file: Path | None = config.SEED_DIR / "sites.tsv.gz"
    dictionary: Path | None = config.SEED_DIR / "dictionary.tsv.gz"
    # Only the acceptance tests pass the values below. They are constructor
    # arguments on purpose: no setting or environment variable reaches them, so
    # the installed app has no "trial mode".
    anchors: list[dict] | None = None
    resolvers: list[str] | None = None
    domestic_names: list[str] | None = None
    ca_file: str | None = None
    bertina_url: str = config.BERTINA_URL
    allow_private: bool = False
    probe_timeout: float = 6.0


class Engine:
    def __init__(self, options: Options):
        if options.allow_private and options.data_dir.resolve() == (config.USER_DIR / "data").resolve():
            raise RuntimeError("test options must not touch the real database")
        self.options = options
        self.started_at = now()
        self.errors: list[dict] = []
        self.store = Store(options.data_dir / "rozaneh.sqlite3")
        self.settings = {k: spec[0] for k, spec in config.SETTINGS.items()}
        self._load_settings()

        listed = config.load_json("resolvers.json")
        usable, self.refused_dns = config.system_resolvers()
        self.system_dns = usable
        self.extra_dns = [
            s for s in self.store.value("SELECT value FROM settings WHERE key='extra_dns'", default="").split(",") if s
        ]
        if options.resolvers is not None:
            servers = options.resolvers
        else:
            servers = self.extra_dns + usable + [s for group in listed["resolvers"] for s in group["servers"]]
        self.log = EgressLog()
        self.dns = PinnedDNS(servers, self.log.add)
        self.guard = Guard(
            options.anchors if options.anchors is not None else config.load_json("guard_anchors.json"),
            self.dns, self.log.add, domestic_names=options.domestic_names or listed["domestic_names"],
            ca_file=options.ca_file, on_change=self._on_guard_change, timeout=options.probe_timeout,
        )
        self.egress = Egress(self.dns, config.blocked_suffixes(), self.log, self.guard.is_open,
                             options.allow_private)
        self.tagger = Tagger(options.dictionary, options.data_dir)
        self.indexer = Indexer(self.store, self.tagger, self.egress.blocked_category)
        self.tools = Toolbox(options.runtime, options.data_dir / "work", self.egress)
        self.browser = Browser(options.runtime, self.egress)
        self.verifier = Verifier(self)
        self.crawler = Crawler(self)
        self._tasks: list[asyncio.Task] = []
        self._import_seed()
        self.store.set_writable(False)  # until the guard has looked around

    # ---- start and stop ----

    def _load_settings(self) -> None:
        for row in self.store.all("SELECT key, value FROM settings"):
            if row["key"] in config.SETTINGS:
                default = config.SETTINGS[row["key"]][0]
                value = row["value"]
                self.settings[row["key"]] = value == "1" if isinstance(default, bool) else int(value)

    def _import_seed(self) -> None:
        """Part of installation: the packaged list, never the network."""
        seed = self.options.seed_file
        if not seed or not Path(seed).exists():
            return
        stamp = hashlib.sha256(Path(seed).read_bytes()).hexdigest()[:16]
        if self.store.value("SELECT value FROM meta WHERE key='seed'") == stamp:
            return
        self.indexer.import_seed(Path(seed))
        with self.store.write() as conn:
            conn.execute("INSERT OR REPLACE INTO meta VALUES ('seed', ?)", (stamp,))

    async def start(self) -> None:
        threading.Thread(target=self._load_tagger, daemon=True).start()
        await self.egress.start()
        self._tasks = [asyncio.create_task(loop) for loop in (
            self._guard_loop(), self._flush_loop(), self.crawler.run_forever(),
            self._verify_loop(self.verifier.quick_due, False), self._verify_loop(self.verifier.long_due, True))]

    def _load_tagger(self) -> None:
        try:
            self.tagger.load()
        except Exception as exc:  # noqa: BLE001 - search still works without tags
            self.tagger.error = str(exc)
            self.note_error("tagger", exc)

    async def stop(self) -> None:
        for task in self._tasks:
            task.cancel()
        self.tools.kill_all()
        await self.browser.close()
        await self.egress.stop()
        self.flush_log()
        self.store.close()

    def note_error(self, where: str, exc: BaseException) -> None:
        self.errors = [*self.errors[-19:], {"at": now(), "where": where, "error": f"{type(exc).__name__}: {exc}"[:300]}]

    def _on_guard_change(self, state: str) -> None:
        self.store.set_writable(state == "shutdown")
        if state != "shutdown":
            self.tools.kill_all()

    # ---- background loops ----

    async def _guard_loop(self) -> None:
        while True:
            try:
                await self.guard.probe()
            except Exception as exc:  # noqa: BLE001
                self.note_error("guard", exc)
            busy = self.crawler.current is not None or self.verifier.checking
            await asyncio.sleep(30 if busy else 60)

    async def _verify_loop(self, step, during_search: bool) -> None:
        """Runs one lane of the verifier in the background.

        The long lane keeps going during a search: slow sites it rescues join
        that search. The quick lane does not, the search feeds it by itself.
        """
        while True:
            worked = False
            idle = self.crawler.current is None
            if self.guard.is_open() and self.settings["auto_verify"] and (idle or during_search):
                try:
                    worked = await step()
                except (Blocked, RecordingBlocked):
                    pass
                except Exception as exc:  # noqa: BLE001
                    self.note_error("verify", exc)
                    await asyncio.sleep(10)
            await asyncio.sleep(1 if worked else 4)

    async def _flush_loop(self) -> None:
        while True:
            await asyncio.sleep(10)
            try:
                self.flush_log()
                if self.crawler.current is None and not self.verifier.checking:
                    await self.browser.close_if_idle()
            except Exception as exc:  # noqa: BLE001 - the log must outlive any single error
                self.note_error("log", exc)

    def flush_log(self) -> None:
        """Save connection totals, but only while recording is allowed."""
        if not self.store.writable or not self.log.totals:
            return
        try:
            with self.store.write() as conn:
                conn.executemany(
                    "INSERT INTO outgoing VALUES (?,?,?,?,?,?,?,?,?,?) "
                    "ON CONFLICT (day, tool, host, ip, port, outcome) DO UPDATE SET hits=hits+excluded.hits, "
                    "bytes_in=bytes_in+excluded.bytes_in, bytes_out=bytes_out+excluded.bytes_out, "
                    "last_at=excluded.last_at", self.log.drain())
        except RecordingBlocked:
            pass

    # ---- actions ----

    def set_settings(self, values: dict) -> dict:
        checked = {}
        for key, value in values.items():
            if key == "extra_dns":
                servers = [s.strip() for s in str(value).replace("\n", ",").split(",") if s.strip()]
                for server in servers:
                    try:
                        ip, _ = config.parse_server(server)
                    except ValueError:
                        raise ValueError(f"«{server}» نشانی IP معتبری نیست") from None
                    if ip in config.FOREIGN_DNS:
                        raise ValueError(f"{ip} یک DNS خارجی است و پذیرفته نمی‌شود")
                checked[key] = ",".join(servers)
            else:
                checked[key] = config.coerce_setting(key, value)
        with self.store.write() as conn:
            for key, value in checked.items():
                saved = ("1" if value else "0") if isinstance(value, bool) else str(value)
                conn.execute("INSERT OR REPLACE INTO settings VALUES (?,?)", (key, saved))
        if "extra_dns" in checked:
            self.extra_dns = [s for s in checked.pop("extra_dns").split(",") if s]
            known = [f"{ip}:{port}" for ip, port in self.dns.servers]
            self.dns.configure([*self.extra_dns, *known])
        self.settings.update(checked)
        return self.settings

    def add_sources(self, addresses: list[str], directory: bool) -> dict:
        """URLs typed by the user; directory pages are read for their links."""
        added, skipped = [], []
        with self.store.write() as conn:
            for raw in addresses:
                raw = raw.strip()
                if not raw:
                    continue
                url = urls.normalize(raw if "://" in raw else f"https://{raw}")
                host = urlsplit(url).hostname if url else ""
                if not url or "." not in (host or ""):
                    skipped.append({"url": raw, "why": "نشانی معتبر نیست"})
                elif self.indexer.is_deleted(url):
                    skipped.append({"url": raw, "why": "این سایت را قبلاً برای همیشه حذف کرده‌اید"})
                elif self.egress.blocked_category(host):
                    skipped.append({"url": raw, "why": "سرویس خارجی است و برنامه به آن وصل نمی‌شود"})
                else:
                    self.indexer.add_seed_url(conn, url, "", "", USER_SOURCE)
                    conn.execute("UPDATE sites SET priority=MAX(priority, 90), next_check_at=0 WHERE host=?",
                                 (urls.host_of(url),))
                    conn.execute(
                        "INSERT INTO sources (url, kind, added_at) VALUES (?,?,?) "
                        "ON CONFLICT (url) DO UPDATE SET kind=excluded.kind",
                        (url, "directory" if directory else "site", now()))
                    added.append(url)
        return {"added": added, "skipped": skipped}

    async def read_directory(self, url: str) -> int:
        """Extract every site listed on a directory page the user added."""
        await self.guard.require(30)
        responses = await self.tools.httpx([url], timeout=self.settings["long_timeout_s"], retries=1)
        outcome = await self.verifier.judge(responses[0]) if responses else None
        if outcome is None or outcome.verdict.needs_browser or not outcome.page.links:
            outcome = await self.verifier.render(url) or outcome
        await self.guard.require(30)
        found, note = 0, ""
        with self.store.write() as conn:
            if outcome is None:
                note = "صفحه باز نشد؛ با دکمه‌ی خواندن دوباره امتحان کنید"
            elif outcome.verdict.status != "working":
                note = outcome.verdict.text
            else:
                page = outcome.page
                own = urls.host_of(url)
                page.url = url
                self.indexer.save_page(conn, page, outcome.html, http_status=outcome.response.status,
                                       flags=outcome.verdict.flags, depth=0, parent=None,
                                       via=outcome.response.via, source=USER_SOURCE)
                for link, anchor in page.links:
                    host = urls.host_of(link)
                    if host == own or self.egress.blocked_category(host.split(":")[0]) or self.indexer.is_deleted(link):
                        continue
                    self.indexer.add_seed_url(conn, link, anchor[:120], "", f"فهرست {own}")
                    conn.execute("UPDATE sites SET priority=MAX(priority, 80) WHERE host=?", (host,))
                    found += 1
            conn.execute("UPDATE sources SET read_at=?, found=?, note=? WHERE url=?", (now(), found, note, url))
        return found

    # ---- reports ----

    def status(self) -> dict:
        store = self.store
        counts = {"unverified": 0, "working": 0, "unknown": 0, "filtered": 0, "unreachable": 0}
        for row in store.all("SELECT status, COUNT(*) n FROM sites GROUP BY status"):
            counts[row["status"]] = row["n"]
        active = store.one("SELECT * FROM jobs WHERE state IN ('running','queued') ORDER BY id LIMIT 1")
        return {
            "guard": self.guard.snapshot(), "recording": store.writable, "counts": counts,
            "pages": store.value("SELECT COUNT(*) FROM pages", default=0),
            "waiting_long": store.value("SELECT COUNT(*) FROM sites WHERE needs_long_check=1", default=0),
            "tools": {**self.tools.available(), "chromium": self.browser.executable() is not None},
            "browser_sandbox": self.browser.sandboxed, "browser_error": self.browser.last_error,
            "dictionary": {"ready": self.tagger.ready, "size": self.tagger.size,
                           "load_ms": self.tagger.load_ms, "error": self.tagger.error},
            "resolvers": [
                {"server": ip if port == 53 else f"{ip}:{port}", "ok": s["ok"], "fail": s["fail"],
                 "ms": round(s["ms"]) if s["ms"] is not None else None}
                for (ip, port), s in ((x, self.dns.stats[x]) for x in self.dns.ranked())],
            "system_dns": self.system_dns, "refused_dns": self.refused_dns, "extra_dns": self.extra_dns,
            "job": self.crawler.describe(active) if active else None,
            "auto_verify": self.settings["auto_verify"], "errors": self.errors[-5:],
            "uptime_s": now() - self.started_at,
        }

    def outgoing(self) -> dict:
        self.flush_log()
        rows = [dict(r) for r in self.store.all(
            "SELECT tool, host, ip, port, outcome, SUM(hits) hits, SUM(bytes_in) bytes_in, "
            "SUM(bytes_out) bytes_out, MAX(last_at) last_at FROM outgoing "
            "GROUP BY tool, host, ip, port, outcome ORDER BY last_at DESC LIMIT 300")]
        # While recording is off the totals exist in memory only.
        for (_, tool, host, ip, port, outcome), (hits, bytes_in, bytes_out, at) in list(self.log.totals.items()):
            rows.append({"tool": tool, "host": host, "ip": ip, "port": port, "outcome": outcome, "hits": hits,
                         "bytes_in": bytes_in, "bytes_out": bytes_out, "last_at": at})
        rows.sort(key=lambda r: -r["last_at"])
        return {"rows": rows[:300], "saved": self.store.writable}

    def search(self, term: str) -> dict:
        answer = search.search(self, term)
        job = self.store.one("SELECT * FROM jobs WHERE term=? ORDER BY id DESC LIMIT 1", (" ".join(term.split()),))
        answer["job"] = self.crawler.describe(job) if job else None
        return answer


def wait_until(predicate, timeout: float, step: float = 0.1) -> bool:
    """Small helper for tests and the command line."""
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if predicate():
            return True
        time.sleep(step)
    return False


__all__ = ["Engine", "Options", "Blocked", "RecordingBlocked", "wait_until", "field"]

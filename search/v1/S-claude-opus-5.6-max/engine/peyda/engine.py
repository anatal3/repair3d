"""Wires the parts together and runs them on one asyncio loop in a thread."""
from __future__ import annotations

import asyncio
import json
import threading
from pathlib import Path
from typing import Callable

from . import config, tools
from .browser import Browser
from .db import Database, GateClosed, now
from .egress import Egress, flush_loop
from .extract import clean_url, host_of
from .index import Index
from .jobs import Jobs
from .netgate import Gate
from .resolver import Resolver, acceptable, is_private, system_resolvers
from .tagger import Tagger
from .verify import Verifier, read_directory


class Engine:
    """``gate``, ``resolvers`` and ``allow_private`` exist for the test harness, which
    passes objects from Python. No setting, flag or variable reaches them."""

    def __init__(self, home: Path, *, gate: Callable[[], str] | None = None, resolvers: list[str] | None = None,
                 allow_private: bool = False):
        self.home = home
        self.gate_file = home / "gate.json"
        self.resolver = Resolver(resolvers or [])
        self.fixed_resolvers = resolvers is not None
        self.egress = Egress(self.resolver, lambda: self.gate(), allow_private)
        self.resolver.note = self.egress.note
        self.gate = gate or Gate(self.gate_file, self.resolver, self.egress.note)
        self.db = Database(home / "peyda.db", lambda: self.gate())
        self.tagger = Tagger(home)
        self.index = Index(self.db, self.tagger)
        self.browser = Browser(self.egress)
        self.verifier = Verifier(self.db, self.index, self.egress, self.resolver, self.browser, self.confirm_network)
        self.jobs = Jobs(self.db, self.egress, home, self.gate_file)
        self.refused_resolvers: list[str] = []
        self.loop = asyncio.new_event_loop()
        self.ready = threading.Event()
        self._thread = threading.Thread(target=self._run, name="engine", daemon=True)

    # -- life cycle -------------------------------------------------------
    def start(self) -> None:
        tools.disable_proxies()
        self._thread.start()
        self.ready.wait(20)

    def _run(self) -> None:
        asyncio.set_event_loop(self.loop)
        self._task = self.loop.create_task(self._main())
        self.loop.run_forever()
        left = asyncio.all_tasks(self.loop)
        for task in left:
            task.cancel()
        self.loop.run_until_complete(asyncio.gather(*left, return_exceptions=True))

    async def _main(self) -> None:
        self.apply_resolvers()
        self.egress.private_hosts = {
            host_of(r["url"]).split(":")[0] for r in self.db.all("SELECT url FROM sources")}
        await self.egress.start()
        self.ready.set()
        loops = [flush_loop(self.egress, self.db), self.verifier.quick_loop(), self.verifier.patient_loop(), self.jobs.run(), self.read_sources()]
        if isinstance(self.gate, Gate):
            loops.append(self.gate.run())
        await asyncio.gather(*loops)

    def call(self, coroutine, timeout: float | None = 30):
        return asyncio.run_coroutine_threadsafe(coroutine, self.loop).result(timeout)

    def background(self, coroutine) -> None:
        asyncio.run_coroutine_threadsafe(coroutine, self.loop)

    def stop(self) -> None:
        async def close() -> None:
            self._task.cancel()
            await self.jobs.stop()
            await self.browser.close()
            await self.egress.stop()

        try:
            self.call(close(), 25)
        finally:
            self.loop.call_soon_threadsafe(self.loop.stop)
            self._thread.join(10)

    async def confirm_network(self) -> None:
        if isinstance(self.gate, Gate):
            await self.gate.check()

    # -- resolvers --------------------------------------------------------
    def apply_resolvers(self) -> None:
        if self.fixed_resolvers:
            return
        conf = self.db.settings()
        chosen = [s for s in conf["resolvers"] if acceptable(s)]
        refused = [s for s in conf["resolvers"] if not acceptable(s)]
        if conf["use_system_resolver"]:
            system, foreign = system_resolvers()
            chosen, refused = [*system, *chosen], [*refused, *foreign]
        self.refused_resolvers = list(dict.fromkeys(refused))
        self.resolver.set_servers(chosen or [s for s in config.DOMESTIC_RESOLVERS if acceptable(s)])

    # -- sources the user adds --------------------------------------------
    def add_source(self, raw: str, kind: str) -> int:
        url = clean_url(raw if "://" in raw else f"https://{raw.strip()}")
        if not url:
            raise ValueError("این نشانی درست نیست. مثال: https://example.ir/links")
        if self.index.deleted(url):
            raise ValueError("این سایت را قبلاً حذف کرده‌اید و دیگر برنمی‌گردد")
        with self.db.write() as c:
            c.execute("INSERT INTO sources(url,kind,added_at) VALUES(?,?,?) ON CONFLICT(url) DO UPDATE SET "
                      "kind=excluded.kind, state='waiting', note=NULL", (url, kind, now()))
            site = self.index.ensure_site(c, url, "user", rank=95)
            if site is None:
                raise ValueError("این نشانی در فهرست سرویس‌های خارجی ممنوع است")
        self.egress.private_hosts.add(host_of(url).split(":")[0])
        return site

    async def read_sources(self) -> None:
        while True:
            await asyncio.sleep(2)
            if self.db.gate() != "shutdown":
                continue
            row = self.db.one("SELECT * FROM sources WHERE state='waiting' ORDER BY id LIMIT 1")
            if row is None:
                continue
            try:
                await self._read_source(row)
            except GateClosed:
                continue
            except Exception as error:
                print(f"sources: {error!r}", flush=True)
                await asyncio.sleep(10)

    async def _read_source(self, row) -> None:
        site = self.db.value("SELECT id FROM sites WHERE host=?", (host_of(row["url"]),))
        result = await self.verifier.check(site, "source") if site else None
        found, note = 0, (result or {}).get("reason") or (result or {}).get("note") or ""
        state = "done" if result and result.get("status") in ("working", "unknown") else "failed"
        if row["kind"] == "directory":
            links, how = await read_directory(row["url"], self.verifier)
            state, note = ("done", how) if links else ("failed", how)
            with self.db.write() as c:
                known: set[str] = set()
                for url, title in links:
                    if host_of(url) in known:
                        c.execute("INSERT OR IGNORE INTO entries(site_id,url,title) SELECT id,?,? FROM sites WHERE host=?",
                                  (url, title, host_of(url)))
                        continue
                    known.add(host_of(url))
                    found += self.index.ensure_site(c, url, "directory", rank=60, title=title, found_on=row["url"]) is not None
        with self.db.write() as c:
            c.execute("UPDATE sources SET state=?, found=?, note=?, extracted_at=? WHERE id=?",
                      (state, found, note, now(), row["id"]))

    # -- views ------------------------------------------------------------
    def status(self) -> dict:
        counts = {"unverified": 0, "working": 0, "unknown": 0, "filtered": 0, "unreachable": 0}
        for r in self.db.all("SELECT CASE WHEN forced THEN 'working' ELSE status END AS s, COUNT(*) AS n FROM sites GROUP BY s"):
            counts[r["s"]] = r["n"]
        gate = self.gate.report() if isinstance(self.gate, Gate) else {"state": self.gate()}
        running = self.db.one("SELECT * FROM jobs WHERE state='running' ORDER BY updated_at DESC LIMIT 1")
        seed = config.DATA_DIR / "seed.json"
        return {
            "gate": gate, "counts": counts, "sites": sum(counts.values()),
            "pages": self.db.value("SELECT COUNT(*) FROM pages WHERE kind='page'"),
            "links": self.db.value("SELECT COUNT(*) FROM links"),
            "phrases": len(self.tagger), "checking": list(self.verifier.active.values()),
            "autoVerify": self.db.settings()["auto_verify"],
            "job": self.jobs.view(running) if running else None,
            "tools": {**tools.available(), "browser": (config.runtime() / "browsers").exists(),
                      "browserProblem": self.browser.problem},
            "resolvers": self.resolver.servers, "refusedResolvers": self.refused_resolvers,
            "seedBuiltAt": json.loads(seed.read_text())["built_at"] if seed.exists() else None,
        }

    def connections(self) -> dict:
        rows = self.db.all("SELECT tool,host,ip,port,outcome,hits,bytes,first_at,last_at FROM egress ORDER BY last_at DESC LIMIT 500")
        totals = self.db.all("SELECT outcome, SUM(hits) AS hits, COUNT(DISTINCT host) AS hosts FROM egress GROUP BY outcome ORDER BY hits DESC")
        return {
            "recent": list(self.egress.recent)[::-1][:200],
            "stored": [{**dict(r), "where": place(r["ip"])} for r in rows], "totals": [dict(r) for r in totals],
            "resolvers": [{"server": s, "asked": self.resolver.stats.get(s, [0, 0])[0],
                           "answered": self.resolver.stats.get(s, [0, 0])[1]} for s in self.resolver.servers],
            "refusedResolvers": self.refused_resolvers,
            "foreignProbes": [{"host": h, "ips": ips} for h, ips in config.FOREIGN_PROBES],
            "domesticProbes": config.DOMESTIC_PROBES, "blocked": list(config.BLOCKED_SUFFIXES),
        }


def place(ip: str) -> str:
    from .resolver import in_iran

    return "" if not ip else "local" if is_private(ip) else "iran" if in_iran(ip) else "foreign"

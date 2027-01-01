"""Acceptance tests. Run with engine/tests/run.sh (isolated network, root inside it).

The real httpx, dnsx, katana and Chromium run against mock sites. The shutdown
is real too: foreign addresses are routed to an interface that drops packets,
and the normal detector has to notice it by itself.
"""

from __future__ import annotations

import asyncio
import hashlib
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import time
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
sys.path.insert(0, str(HERE))

from rozaneh import wheels  # noqa: E402

TEMP = Path(tempfile.mkdtemp(prefix="rozaneh-test-"))
wheels.ensure(TEMP)

from mockworld import SITES, World  # noqa: E402
from rozaneh.api import Api  # noqa: E402
from rozaneh.engine import ROOT, Engine  # noqa: E402
from rozaneh.netstate import NotInShutdown, Probe  # noqa: E402
from rozaneh.text import Term  # noqa: E402

FAST = {
    "fast_timeout": 3, "crawl_timeout": 6, "long_timeout": 11, "browser_timeout": 14, "slow_ms": 3000,
    "use_system_resolver": False, "background": False, "per_host_rate": 10, "workers": 4,
}
RUNTIME = Path(os.environ.get("ROZANEH_RUNTIME") or ROOT / ".runtime")
REAL_DATA = [ROOT / ".data", Path.home() / ".local/share/rozaneh/data"]


def fingerprint(folder: Path) -> str:
    files = sorted(path for path in folder.rglob("*") if path.is_file()) if folder.exists() else []
    return hashlib.sha256(json.dumps([(str(path), path.stat().st_size, path.stat().st_mtime_ns) for path in files]).encode()).hexdigest()


class Acceptance(unittest.IsolatedAsyncioTestCase):
    world: World
    results: dict[str, dict] = {}
    facts: dict[str, object] = {}

    @classmethod
    def setUpClass(cls) -> None:
        cls.real_before = [fingerprint(path) for path in REAL_DATA]
        cls.world = World()
        cls.servers = cls.world.start()

    def engine(self, name: str, **extra) -> Engine:  # type: ignore[no-untyped-def]
        return Engine(
            TEMP / name, seed=None, runtime=RUNTIME, allow_loopback=True, bertina="https://bertina.ir/search?q={query}",
            overrides={**FAST, "resolvers": self.servers, **extra},
        )

    async def shutdown(self, engine: Engine) -> None:
        await engine.prepare()
        self.assertEqual(engine.phase, "ready")
        self.assertTrue(engine.store.frozen, "nothing may be written before the state is known")
        await engine.net.check()
        self.assertFalse(engine.net.active, "one quiet round is not enough proof")
        await engine.net.check()
        self.assertEqual(engine.net.state, "domestic", [vars(probe) for probe in engine.net.probes])

    async def test_1_verification(self) -> None:
        engine = self.engine("verify")
        await self.shutdown(engine)
        for name in SITES:
            engine.store.add_site(f"https://{name}.ir/", "test", 100)
        sites = {name: engine.store.one("SELECT * FROM sites WHERE host=?", (f"{name}.ir",)) for name in SITES}

        started = time.monotonic()
        for name, outcome in zip(SITES, await engine.verifier.full_batch(list(sites.values()))):
            self.assertIsNotNone(outcome, name)
            engine.apply(outcome, None)
        rows = {name: engine.store.one("SELECT * FROM sites WHERE host=?", (f"{name}.ir",)) for name in SITES}
        for name, row in rows.items():
            flags = " ".join(filter(None, ["slow" if row["slow"] else "", "incomplete" if row["incomplete"] else ""]))
            Acceptance.results[name] = {"status": row["status"], "flags": flags, "reason": row["reason"], "ms": row["load_ms"]}
        expected = {
            "working": "healthy slow broken stall article mixed wonly plain spa deep repo loop private old",
            "unknown": "captcha challenge login forbidden crash",
            "filtered": "filtered dnsfiltered",
            "unreachable": "dead nodns revive",
        }
        for status, names in expected.items():
            for name in names.split():
                with self.subTest(site=name):
                    self.assertEqual(rows[name]["status"], status, rows[name]["reason"])
        self.assertTrue(rows["slow"]["slow"], "very slow page must carry the slow tag")
        self.assertTrue(rows["broken"]["incomplete"], "broken assets must carry the incomplete tag")
        self.assertTrue(rows["stall"]["incomplete"])
        self.assertFalse(rows["healthy"]["slow"] or rows["healthy"]["incomplete"])
        for row in rows.values():
            self.assertTrue(row["reason"] and row["last_check"] and row["next_check"] > time.time())
        history = engine.store.all("SELECT * FROM check_history")
        self.assertEqual(len(history), len(SITES))

        # A site that comes back is found again by "check now".
        self.world.revived = True
        await engine.check_now(sites["revive"]["id"])
        self.assertEqual(engine.store.value("SELECT status FROM sites WHERE host='revive.ir'"), "working")

        # The user's word beats the engine, also after the next check.
        engine.store.override("working", "domain", "captcha.ir")
        await engine.check_now(sites["captcha"]["id"])
        row = engine.store.one("SELECT status, manual, reason FROM sites WHERE host='captcha.ir'")
        self.assertEqual((row["status"], row["manual"]), ("working", 1))
        Acceptance.facts["verification_seconds"] = round(time.monotonic() - started)

    async def test_2_quick_pass_never_says_dead(self) -> None:
        engine = self.engine("quick")
        await self.shutdown(engine)
        for name in ("slow", "dead", "nodns", "healthy", "mixed"):
            engine.store.add_site(f"https://{name}.ir/", "test", 100)
        await engine.quick_step()
        rows = {row["host"]: row for row in engine.store.all("SELECT * FROM sites")}
        self.assertEqual(rows["healthy.ir"]["status"], "working")
        for host in ("slow.ir", "dead.ir", "nodns.ir", "mixed.ir"):
            self.assertEqual((rows[host]["status"], rows[host]["stage"]), ("unverified", 1), host)

    async def test_3_deep_search(self) -> None:
        engine = self.engine("search")
        await self.shutdown(engine)
        for name in ("healthy", "loop", "private", "old", "spa"):
            engine.store.add_site(f"https://{name}.ir/", "test", 100)
        engine.store.add_site("https://directory.ir/", "test", 300)
        await engine.quick_step()
        await engine.full_step()  # renders the JavaScript-only home page
        self.world.seen.clear()
        await engine.start_search("pytorch", {"max_pages": 400, "stop_after_sites": 50, "max_pages_per_site": 80})
        search = engine.search
        # Pause in the middle, then resume: no page may be read twice.
        await asyncio.sleep(3)
        await engine.stop_search("paused")
        paused_at = search.stats["pages"]
        self.assertEqual(engine.store.value("SELECT state FROM searches"), "paused")
        await engine.start_search("", resume=search.id)
        search = engine.search
        self.assertGreaterEqual(search.stats["pages"], paused_at)
        for _ in range(240):
            await asyncio.sleep(0.5)
            if search.state != "running":
                break
        self.assertEqual(search.state, "done", search.message)
        found = engine.store.search(Term("pytorch"))
        urls = [row["url"] for row in found]
        Acceptance.facts["pytorch_results"] = urls
        Acceptance.facts["search"] = {key: search.stats[key] for key in ("pages", "sites", "found_pages", "deepest", "robots", "bertina", "seconds")}
        Acceptance.facts["search_end"] = search.message
        self.assertIn("https://deep.ir/tools/science/item-7.html", urls, "page four links deep, by its exact address")
        self.assertIn("https://repo.ir/simple/pytorch/", urls, "the package folder, not the home page")
        self.assertLess(urls.index("https://repo.ir/simple/pytorch/"), urls.index("https://repo.ir/simple/"))
        self.assertNotIn("https://deep.ir/", urls)
        self.assertEqual(engine.store.value("SELECT depth FROM pages WHERE url LIKE '%item-7.html'"), 4)
        # Files are listed, never fetched. robots.txt is obeyed. Loops end.
        folder = next(row for row in found if row["url"].endswith("/simple/pytorch/"))
        self.assertTrue(any(link["file"] for link in folder["links"]), "the archive itself is listed as a link")
        self.assertFalse([url for url in self.world.seen if url.endswith((".whl", ".tar.gz"))])
        self.assertFalse([url for url in self.world.seen if "hidden" in url])
        self.assertGreaterEqual(search.stats["robots"], 1)
        self.assertLessEqual(sum(count for url, count in self.world.seen.items() if url.startswith("loop.ir")), 90)
        repeated = {url: count for url, count in self.world.seen.items() if "deep.ir/tools" in url and count > 1}
        self.assertFalse(repeated, "resume must not read pages again")

        # The second search for anything already read answers from disk.
        before = sum(self.world.seen.values())
        clock = time.perf_counter()
        again = engine.store.search(Term("خوشنویسی"))
        Acceptance.facts["second_search_ms"] = round((time.perf_counter() - clock) * 1000, 1)
        self.assertEqual([row["url"] for row in again], ["https://old.ir/inner.html"], "windows-1256 page, ي/ی spelling")
        self.assertEqual(engine.store.search(Term("package 000777"))[0]["url"], "https://repo.ir/simple/")
        self.assertEqual(engine.store.search(Term("زرافه شناس"))[0]["url"], "https://spa.ir/inside.html", "page built by scripts")
        self.assertEqual(engine.store.search(Term("چیزی‌که‌نیست")), [])
        self.assertEqual(before, sum(self.world.seen.values()))

        # Another package of the same huge listing: its folder is found as well.
        await engine.start_search("package-045678", {"max_pages": 60})
        for _ in range(120):
            await asyncio.sleep(0.5)
            if engine.search.state != "running":
                break
        self.assertEqual(engine.store.search(Term("package-045678"))[0]["url"], "https://repo.ir/simple/package-045678/")

        # Wrong tag, delete, and links discovered on the way.
        api = Api(engine)
        site = engine.store.one("SELECT * FROM sites WHERE host='repo.ir'")
        tag = engine.store.tags_of(site["id"])[0]
        api.override({"kind": "wrong_tag", "scope": "domain", "target": "repo.ir", "tag": tag})
        self.assertNotIn(tag, engine.store.tags_of(site["id"]))
        self.assertIsNotNone(engine.store.one("SELECT 1 FROM sites WHERE host='newfound.ir'"), "database grows by itself")
        self.assertIsNone(engine.store.one("SELECT 1 FROM sites WHERE host LIKE '%google%' OR host='t.me'"))
        api.override({"kind": "delete", "scope": "domain", "target": "deep.ir"})
        self.assertIsNone(engine.store.add_site("https://deep.ir/", "bertina", 900), "a deleted site never returns")
        self.assertFalse([row for row in engine.store.search(Term("pytorch")) if row["host"] == "deep.ir"])
        status, _ = api.handle("GET", "/status", {}, {})
        self.assertEqual(status, 200)
        engine._flush_log()
        Acceptance.facts["connections"] = [
            f"{row['tool']} | {row['purpose']} | {row['zone']} | {row['n']}" for row in api.connections()["groups"]
        ]

    async def test_4_directory_page(self) -> None:
        engine = self.engine("directory")
        await self.shutdown(engine)
        engine.add_sources("directory.ir", "directory")
        await engine.quick_step()
        hosts = {row["host"]: row["status"] for row in engine.store.all("SELECT host, status FROM sites")}
        self.assertEqual(hosts.get("newfound.ir"), "unverified")
        self.assertNotIn("www.google.com", hosts)

    async def test_5_own_network_down_blames_nobody(self) -> None:
        engine = self.engine("offline")
        await self.shutdown(engine)
        engine.store.add_site("https://dead.ir/", "test", 100)
        site = engine.store.one("SELECT * FROM sites WHERE host='dead.ir'")
        engine.settings["resolvers"] = ["10.99.0.53"]  # cable unplugged: DNS silent as well
        engine.settings["use_browser"] = False
        self.assertIsNone(await engine.verifier.full(site), "no verdict about the site while we are offline")

    async def test_6_test_data_stays_out(self) -> None:
        real = Engine(TEMP / "like-real", seed=None)
        for address in ("http://127.0.0.1/", "http://localhost/", "http://192.168.1.1/", "http://site.test/"):
            self.assertIsNone(real.store.add_site(address, "user"), address)
        self.assertEqual(self.real_before, [fingerprint(path) for path in REAL_DATA], "the real database was touched")

    async def test_7_foreign_dns_is_refused(self) -> None:
        engine = self.engine("dns")
        for foreign in ("8.8.8.8", "1.1.1.1", "9.9.9.9"):
            with self.assertRaises(ValueError):
                engine.change_settings({"resolvers": [foreign]})
        engine.settings["resolvers"] = ["8.8.8.8"]
        self.assertEqual(engine.resolvers(), [])
        with self.assertRaises(NotInShutdown):
            engine.net.require()

    async def test_8_international_access_stops_everything(self) -> None:
        engine = self.engine("returning")
        await self.shutdown(engine)
        for name in ("loop", "repo", "healthy"):
            engine.store.add_site(f"https://{name}.ir/", "test", 100)
        await engine.start_search("pytorch", {"max_pages": 400})
        await asyncio.sleep(4)

        async def answered(host: str, ip: str, place: str) -> Probe:
            return Probe(host, ip, place, True, 40, "test")

        engine.net._handshake = answered  # type: ignore[method-assign]
        await engine.net.check()
        self.assertEqual(engine.net.state, "international")
        self.assertTrue(engine.store.frozen)
        await asyncio.sleep(3)
        self.assertNotEqual(engine.search.state, "running")
        tables = ("sites", "pages", "links", "check_history", "tags", "queue", "user_overrides", "connections", "searches")
        count = lambda: [engine.store.value(f"SELECT COUNT(*) FROM {table}") for table in tables]  # noqa: E731
        before, requests = count(), sum(self.world.seen.values())
        api = Api(engine)
        for path, body in (
            ("/search", {"term": "docker"}), ("/sources", {"text": "https://old.ir/"}), ("/sites/1/check", {}),
            ("/overrides", {"kind": "delete", "scope": "domain", "target": "loop.ir"}),
        ):
            engine.loop = asyncio.get_running_loop()
            status, reply = await asyncio.to_thread(api.handle, "POST", path, {}, body)
            self.assertEqual((status, reply.get("state")), (409, "international"), path)
        with self.assertRaises(sqlite3.OperationalError):
            engine.store.add_site("https://old.ir/", "test")
        with self.assertRaises(NotInShutdown):
            await engine.tools.fetch(["https://old.ir/"], timeout=3, retries=0, purpose="test")
        await asyncio.sleep(2)
        self.assertEqual(before, count(), "nothing is recorded")
        self.assertEqual(requests, sum(self.world.seen.values()), "nothing is contacted")

    @classmethod
    def tearDownClass(cls) -> None:
        cls.facts["user_agents"] = sorted(cls.world.agents)
        Path(os.environ.get("ROZANEH_REPORT", "/tmp/rozaneh-acceptance.json")).write_text(
            json.dumps({"sites": cls.results, "facts": cls.facts}, ensure_ascii=False, indent=2), "utf8")
        shutil.rmtree(TEMP, ignore_errors=True)


if __name__ == "__main__":
    unittest.main(verbosity=2)

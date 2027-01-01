#!/usr/bin/env python3
"""Acceptance and safety tests.

Everything here is loopback: a mock web server, two mock DNS resolvers and
temporary SQLite files. The engine runs in mock-only mode, in which its policy
refuses every non-loopback host, so these tests cannot touch a real site or
the real index. The whole suite runs twice: with the bundled ProjectDiscovery
binaries, and with them disabled (stdlib/dnspython fallback).
"""
from __future__ import annotations

import json
import shutil
import socket
import sqlite3
import struct
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))

from config import Config, Policy, host_of, normalize_persian, select_resolvers  # noqa: E402
from engine import Engine, GateBlocked  # noqa: E402

LONG = " ".join(["این یک مقالهٔ بلند و خوانا دربارهٔ امنیت وب است که هر کسی می‌تواند آن را بخواند."] * 40)
PAGES = {
    "/healthy": "<html><head><title>Healthy public page</title></head><body><h1>Public healthy content</h1><p>This page is readable and belongs to the site itself.</p></body></html>",
    "/slow": "<html><head><title>Slow public page</title></head><body><p>Very slow, but the site's own content is readable.</p></body></html>",
    "/broken": '<html><head><title>Broken assets</title><link rel="stylesheet" href="/missing.css"></head><body><p>Own content stays readable although its assets are missing.</p><img src="/missing.png"><script src="/missing.js"></script></body></html>',
    "/captcha": '<html><head><title>Just a moment</title></head><body><div class="g-recaptcha"></div><p>Please complete the CAPTCHA to continue</p></body></html>',
    "/filtered": '<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1256"><title>M5-8</title></head><body><iframe src="http://10.10.34.34?type=Invalid Site&policy=MainPolicy " style="width: 100%; height: 100%" scrolling="no" marginwidth="0" marginheight="0" frameborder="0" vspace="0" hspace="0"></iframe></body></html>',
    "/article": f'<html><head><title>مقاله دربارهٔ فیلترینگ و captcha</title></head><body><form><input type="password" name="p"></form><article><p>{LONG}</p><p>Here the word captcha, the address 10.10.34.34 and peyvandha.ir/1-2 are only mentioned as text: &lt;iframe src=&quot;http://10.10.34.34&quot;&gt;</p></article></body></html>',
    "/deep/start": '<html><head><title>Start</title></head><body><p>Entry page of a package mirror.</p><a href="/deep/one?utm_source=test">one</a> <a href="/private/secret">private</a></body></html>',
    "/deep/one": '<html><head><title>One</title></head><body><p>First level.</p><a href="two">two</a> <a href="/deep/start">back</a></body></html>',
    "/deep/two": '<html><head><title>Two</title></head><body><p>Second level.</p><a href="/deep/three">three</a></body></html>',
    "/deep/three": '<html><head><title>Three</title></head><body><p>Third level.</p><a href="/deep/level4">packages</a></body></html>',
    "/deep/level4": '<html><head><title>Package repository</title></head><body><div id="intro"><p>Index of packages hosted on this mirror. Nothing special in this paragraph.</p></div><section id="pytorch-folder"><h2>Deep learning</h2><p>The pytorch folder with wheels and documentation.</p></section></body></html>',
    "/private/secret": "<html><head><title>Private</title></head><body><p>pytorch is mentioned here but robots.txt disallows this path.</p></body></html>",
    "/cycle/a": '<html><head><title>A</title></head><body><p>Page A of a loop.</p><a href="/cycle/b">b</a> <a href="/cycle/a?utm_campaign=x">self</a></body></html>',
    "/cycle/b": '<html><head><title>B</title></head><body><p>Page B of a loop.</p><a href="/cycle/a">a</a> <a href="/cycle/b#top">self</a></body></html>',
    "/fa": "<html><head><title>راهنما</title></head><body><p>كتابخانه‌ي پاي‌تورچ براي يادگيري ماشين در اين مخزن قرار دارد.</p></body></html>",
    "/tags": "<html><head><title>Python and Docker tutorial</title></head><body><p>Python is used with Docker in this tutorial. Python scripts run inside Docker containers; a Python pipeline builds the Docker image.</p><p>The mailbox is available in the capital; the pipeline is domain specific.</p></body></html>",
    "/robots.txt": "User-agent: *\nDisallow: /private/\n",
}
CHAIN = 12
HITS: list[str] = []
DNS_LOG: dict[int, list] = {}


class MockSite(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802
        path = self.path.split("?")[0]
        HITS.append(path)
        if path == "/slow":
            time.sleep(0.45)
        if path == "/redirect":
            self.send_response(302)
            self.send_header("Location", "/healthy")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        status, ctype, body = 404, "text/html; charset=utf-8", "<html><body>not found</body></html>"
        if path.startswith("/chain/"):
            time.sleep(0.15)
            index = int(path.rsplit("/", 1)[-1])
            if 0 <= index < CHAIN:
                needle = "<p>The needlexyz is finally here.</p>" if index == CHAIN - 1 else f'<a href="/chain/{index + 1}">next</a>'
                status, body = 200, f"<html><head><title>Chain {index}</title></head><body><p>Chain page number {index}.</p>{needle}</body></html>"
        elif path in PAGES:
            status, body = 200, PAGES[path]
            if path == "/robots.txt":
                ctype = "text/plain; charset=utf-8"
        data = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except OSError:
            pass    # the client (a paused crawler) went away

    def log_message(self, *_args):
        return


def mock_dns(records: dict[str, list[str]]) -> int:
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    DNS_LOG[port] = []

    def loop():
        while True:
            try:
                data, addr = sock.recvfrom(4096)
                index, labels = 12, []
                while data[index] != 0:
                    size = data[index]
                    labels.append(data[index + 1:index + 1 + size].decode())
                    index += 1 + size
                name = ".".join(labels).lower()
                qtype = struct.unpack(">H", data[index + 1:index + 3])[0]
                DNS_LOG[port].append((name, qtype))
                ips = records.get(name)
                flags = 0x8183 if ips is None else 0x8180
                answers = ips if (ips and qtype == 1) else []
                body = b"".join(b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 30, 4) + socket.inet_aton(ip) for ip in answers)
                sock.sendto(data[:2] + struct.pack(">HHHHH", flags, 1, len(answers), 0, 0) + data[12:index + 5] + body, addr)
            except Exception:
                continue
    threading.Thread(target=loop, daemon=True).start()
    return port


def closed_port() -> int:
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    return port


class Shared:
    ready = False

    @classmethod
    def start(cls):
        if cls.ready:
            return
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), MockSite)
        threading.Thread(target=cls.server.serve_forever, daemon=True).start()
        cls.port = cls.server.server_port
        cls.dns1 = mock_dns({"ok.mock.test": ["127.0.0.1"], "filtered.mock.test": ["10.10.34.35"]})
        cls.dns2 = mock_dns({"ok.mock.test": ["127.0.0.1"], "filtered.mock.test": ["10.10.34.35"], "second.mock.test": ["127.0.0.1"]})
        cls.closed = closed_port()
        cls.tmp = tempfile.mkdtemp(prefix="jostar-acceptance-")
        cls.engines: list[Engine] = []
        cls.ready = True


class AcceptanceTests(unittest.TestCase):
    USE_PD = True
    MODE = "bundled ProjectDiscovery binaries"

    @classmethod
    def setUpClass(cls):
        Shared.start()
        cls.base = f"http://127.0.0.1:{Shared.port}"
        cls.named = f"http://ok.mock.test:{Shared.port}"

    def make_engine(self, **overrides) -> Engine:
        directory = Path(tempfile.mkdtemp(prefix="case-", dir=Shared.tmp))
        cfg = Config(db_path=str(directory / "index.sqlite3"), automaton_path=str(directory / "dictionary.automaton"),
                     resolvers=[f"127.0.0.1:{Shared.dns1}", f"127.0.0.1:{Shared.dns2}"], canaries=[f"tcp://127.0.0.1:{Shared.closed}"],
                     domestic_controls=[f"tcp://127.0.0.1:{Shared.port}"], timeout=4, retries=1, slow_threshold=0.2, depth_limit=6, page_limit=40,
                     rate_limit=0, gate_ttl=30, allow_loopback=True, harness=True, bootstrap_snapshot=False, use_bertina=False,
                     use_pd_tools=self.USE_PD, katana_seconds=40)
        for key, value in overrides.items():
            setattr(cfg, key, value)
        engine = Engine(cfg)
        Shared.engines.append(engine)
        return engine

    def crawl(self, engine: Engine, query: str) -> dict:
        job = engine.crawl_start(query)
        self.assertTrue(job["ok"], job)
        return engine.run_job(job["jobId"])

    # ---- the six required acceptance tests ---------------------------------
    def test_01_healthy_page_is_working(self):
        result = self.make_engine().verify(self.base + "/healthy")
        self.assertEqual(result["status"], "working", result)
        self.assertEqual(result["flags"], [], result)

    def test_02_very_slow_page_is_working_and_tagged_slow(self):
        result = self.make_engine().verify(self.base + "/slow")
        self.assertEqual(result["status"], "working", result)
        self.assertIn("slow", result["flags"], result)

    def test_03_broken_assets_page_is_working_and_tagged_incomplete(self):
        result = self.make_engine().verify(self.base + "/broken")
        self.assertEqual(result["status"], "working", result)
        self.assertIn("incomplete", result["flags"], result)

    def test_04_captcha_page_is_unknown(self):
        result = self.make_engine().verify(self.base + "/captcha")
        self.assertEqual(result["status"], "unknown", result)

    def test_05_filtering_page_with_http_200_is_filtered(self):
        result = self.make_engine().verify(self.base + "/filtered")
        self.assertEqual(result["status"], "filtered", result)
        self.assertTrue(any(a["httpStatus"] == 200 and a["status"] == "filtered" for a in result["attempts"]), result)

    def test_06_pytorch_four_links_deep_is_returned_by_exact_url(self):
        engine = self.make_engine()
        engine.add_source(self.base + "/deep/start")
        status = self.crawl(engine, "pytorch")
        target = self.base + "/deep/level4"
        hits = [r for r in status["results"] if r["url"] == target]
        self.assertTrue(hits, status)
        self.assertEqual(hits[0]["depth"], 4, hits[0])
        self.assertEqual(hits[0]["section"], "pytorch-folder", hits[0])       # not the earlier #intro block
        self.assertEqual(hits[0]["exactUrl"], target + "#pytorch-folder", hits[0])
        self.assertEqual(hits[0]["matchIn"], "body", hits[0])
        self.assertFalse(any(r["url"] == self.base + "/deep/start" for r in status["results"]), "home page must not be returned for the term")
        before = engine.store.outgoing_count()
        again = engine.search("pytorch")                                       # next search: instant, from the index
        self.assertEqual(engine.store.outgoing_count(), before, "a repeated search must not touch the network")
        self.assertTrue(any(r["exactUrl"] == target + "#pytorch-folder" for r in again["results"]), again)
        self.assertNotIn("/private/secret", HITS, "robots.txt Disallow must be respected")

    # ---- never a false 'dead' ------------------------------------------------
    def test_07_dns_answer_in_filtering_range_is_filtered(self):
        result = self.make_engine().verify(f"http://filtered.mock.test:{Shared.port}/healthy")
        self.assertEqual(result["status"], "filtered", result)
        self.assertIn(("filtered.mock.test", 1), DNS_LOG[Shared.dns1], "the explicit resolver must have been queried")

    def test_08_second_domestic_resolver_rescues_the_site(self):
        result = self.make_engine().verify(f"http://second.mock.test:{Shared.port}/healthy")
        self.assertEqual(result["status"], "working", result)
        resolvers = [a["resolver"] for a in result["attempts"]]
        self.assertIn(f"127.0.0.1:{Shared.dns1}", resolvers, result)
        self.assertEqual(result["attempts"][-1]["resolver"], f"127.0.0.1:{Shared.dns2}", result)

    def test_09_unreachable_only_after_every_variant_and_resolver(self):
        engine = self.make_engine()
        result = engine.verify(f"http://nowhere.mock.test:{Shared.port}/")
        self.assertEqual(result["status"], "unreachable", result)
        tried = {a["url"] for a in result["attempts"]}
        for variant in (f"http://nowhere.mock.test:{Shared.port}/", f"http://www.nowhere.mock.test:{Shared.port}/",
                        f"https://nowhere.mock.test:{Shared.port}/", f"https://www.nowhere.mock.test:{Shared.port}/"):
            self.assertIn(variant, tried, result)
        self.assertGreaterEqual(len([a for a in result["attempts"] if a["status"] == "unreachable"]), 8, result)
        site = engine.store.site_by_url(f"http://nowhere.mock.test:{Shared.port}/")
        self.assertIsNotNone(site, "an unreachable site is kept")
        self.assertGreater(site["next_check_at"], time.time(), "and scheduled for re-checking")
        self.assertGreaterEqual(len(engine.store.history(site["id"])), 8, "every attempt is stored with reason and time")

    def test_10_readable_article_mentioning_captcha_and_filtering_is_working(self):
        result = self.make_engine().verify(self.base + "/article")
        self.assertEqual(result["status"], "working", result)

    def test_11_redirect_is_followed(self):
        result = self.make_engine().verify(self.base + "/redirect")
        self.assertEqual(result["status"], "working", result)

    # ---- shutdown-only gate ----------------------------------------------------
    def test_12_international_connectivity_blocks_and_records_nothing(self):
        engine = self.make_engine(canaries=[f"tcp://127.0.0.1:{Shared.port}"])   # a reachable "foreign" canary
        seen = len([h for h in HITS if h == "/healthy"])
        url = self.base + "/healthy"
        for call in (lambda: engine.verify(url), lambda: engine.add_source(url), lambda: engine.crawl_start("pytorch"),
                     lambda: engine.override("delete", url), lambda: engine.recheck_due(3)):
            with self.assertRaises(GateBlocked):
                call()
        self.assertEqual(engine.evaluate_gate()["state"], "international")
        for table in ("sites", "pages", "links", "check_history", "tags", "user_overrides", "crawl_jobs", "crawl_queue"):
            self.assertEqual(engine.store.q(f"SELECT COUNT(*) n FROM {table}")[0]["n"], 0, f"{table} must stay empty")
        self.assertEqual(len([h for h in HITS if h == "/healthy"]), seen, "no page may be fetched while the gate is closed")

    def test_13_no_domestic_answer_is_inconclusive_and_locked(self):
        engine = self.make_engine(domestic_controls=[f"tcp://127.0.0.1:{Shared.closed}"])
        self.assertEqual(engine.evaluate_gate()["state"], "inconclusive")
        with self.assertRaises(GateBlocked):
            engine.verify(self.base + "/healthy")
        faked = self.make_engine(canaries=[f"tls://127.0.0.1:{Shared.port}#example.test"])   # answers TCP, but is not the real host
        self.assertEqual(faked.evaluate_gate()["state"], "inconclusive", "an unverifiable answer proves neither shutdown nor connectivity")
        with self.assertRaises(GateBlocked):
            faked.verify(self.base + "/healthy")

    def test_14_mock_mode_cannot_reach_real_hosts(self):
        engine = self.make_engine()
        with self.assertRaises(ValueError):
            engine.add_source("https://iran.chabokan.net/")
        self.assertEqual(engine.fetch("https://iran.chabokan.net/").error, "policy:harness-mode-loopback-only")
        with self.assertRaises(ValueError):
            Config(harness=True, allow_loopback=True, resolvers=["178.22.122.100"]).validate()

    # ---- permanent overrides -----------------------------------------------------
    def test_15_deleted_site_never_returns(self):
        engine = self.make_engine()
        start = self.named + "/deep/start"
        engine.add_source(start)
        self.assertTrue(self.crawl(engine, "pytorch")["results"])
        engine.override("delete", start)
        self.assertEqual(engine.search("pytorch")["results"], [])
        self.assertEqual(engine.dashboard()["sites"], [])
        with self.assertRaises(ValueError):
            engine.add_source(start)
        fetched = engine.store.outgoing_count()
        status = self.crawl(engine, "pytorch")
        self.assertEqual(status["results"], [])
        self.assertEqual(status["job"]["pagesScanned"], 0)
        self.assertFalse(any(o["kind"] == "http" for o in engine.store.outgoing(400)[:engine.store.outgoing_count() - fetched]), "a deleted site is not contacted again")

    def test_16_manual_working_wins_over_the_engine(self):
        engine = self.make_engine()
        url = self.base + "/captcha"
        self.assertEqual(engine.verify(url)["status"], "unknown")
        engine.override("manual-working", url)
        again = engine.verify(url)
        self.assertEqual(again["status"], "working", again)
        self.assertEqual(again["engineStatus"], "unknown", again)

    def test_17_tags_are_whole_words_and_wrong_tag_is_permanent(self):
        engine = self.make_engine()
        url = self.base + "/tags"
        engine.verify(url)
        tags = engine.dashboard()["sites"][0]["tags"]
        self.assertIn("Python", tags, tags)
        self.assertIn("Docker", tags, tags)
        for wrong in ("pip", "AI", "API", "map"):
            self.assertNotIn(wrong, tags, "substrings of other words must not become tags")
        engine.override("wrong-tag", url, "Python", "domain")
        self.assertNotIn("Python", engine.dashboard()["sites"][0]["tags"])
        engine.verify(url)                                                      # re-indexing must not resurrect it
        self.assertNotIn("Python", engine.dashboard()["sites"][0]["tags"])
        self.assertIn("Docker", engine.dashboard()["sites"][0]["tags"])

    def test_18_automaton_is_persisted_and_reloaded(self):
        first = self.make_engine()
        self.assertIn("pyahocorasick", first.tagger.mode, first.tagger.mode)
        second = self.make_engine(automaton_path=first.cfg.automaton_path)
        self.assertIn("loaded from disk", second.tagger.mode, second.tagger.mode)
        self.assertEqual(dict(second.tagger.tags("docker docker docker", "", "http://x.test/")).keys(), {"Docker"})

    # ---- Persian, loops, limits, honesty ------------------------------------------
    def test_19_persian_normalization_in_search(self):
        self.assertEqual(normalize_persian("كتابخانه‌ي"), normalize_persian("کتابخانه ی"))
        engine = self.make_engine()
        engine.verify(self.base + "/fa")
        for query in ("کتابخانه ی پای تورچ", "پای‌تورچ", "يادگيري ماشين"):
            self.assertTrue(engine.search(query)["results"], query)

    def test_20_loops_end_and_negative_answer_is_bounded(self):
        engine = self.make_engine()
        engine.add_source(self.base + "/cycle/a")
        status = self.crawl(engine, "termthatisnowhere")
        self.assertEqual(status["job"]["status"], "done", status)
        self.assertEqual(status["job"]["pagesScanned"], 2, "two pages exist; tracking parameters and fragments are the same page")
        self.assertEqual(status["results"], [])
        self.assertIn("2 صفحهٔ اسکن‌شده یافت نشد", status["job"]["message"])
        self.assertIn("هیچ ادعایی نمی‌شود", status["job"]["message"])

    def test_21_page_limit_is_respected(self):
        engine = self.make_engine(page_limit=3, depth_limit=12)
        engine.add_source(self.base + "/chain/0")
        status = self.crawl(engine, "needlexyz")
        self.assertEqual(status["job"]["pagesScanned"], 3, status["job"])
        self.assertFalse(status["job"]["complete"], status["job"])
        self.assertEqual(status["results"], [])
        self.assertTrue(engine.resume(status["job"]["id"])["ok"])              # "continue" grants one more batch
        more = Engine(engine.cfg).run_job(status["job"]["id"])
        self.assertEqual(more["job"]["pagesScanned"], 6, more["job"])
        waiting = engine.crawl_start("needlexyz")["jobId"]                       # paused before its worker starts
        engine.pause(waiting)
        idle = Engine(engine.cfg).run_job(waiting)
        self.assertEqual((idle["job"]["status"], idle["job"]["pagesScanned"]), ("paused", 0), idle["job"])

    def test_22_pause_and_resume(self):
        engine = self.make_engine(depth_limit=12)
        engine.add_source(self.base + "/chain/0")
        job_id = engine.crawl_start("needlexyz")["jobId"]
        worker = Engine(engine.cfg)
        Shared.engines.append(worker)
        thread = threading.Thread(target=worker.run_job, args=(job_id,), daemon=True)
        thread.start()
        deadline = time.time() + 30
        while time.time() < deadline and engine.store.job(job_id)["pages_scanned"] < 1:
            time.sleep(0.02)
        engine.pause(job_id)
        thread.join(40)
        paused = engine.job_status(job_id)
        self.assertEqual(paused["job"]["status"], "paused", paused["job"])
        self.assertLess(paused["job"]["pagesScanned"], CHAIN, paused["job"])
        self.assertGreater(paused["queue"].get("pending", 0), 0, paused)
        self.assertEqual(paused["results"], [])
        self.assertTrue(engine.resume(job_id)["ok"])
        finished = Engine(engine.cfg).run_job(job_id)
        self.assertEqual(finished["job"]["status"], "done", finished["job"])
        self.assertEqual(finished["job"]["pagesScanned"], CHAIN, finished["job"])
        self.assertTrue(any(r["url"] == f"{self.base}/chain/{CHAIN - 1}" and r["depth"] == CHAIN - 1 for r in finished["results"]), finished["results"])

    # ---- production policy object (no network involved) -----------------------------
    def test_23_source_policy_and_resolver_rules(self):
        policy = Policy(allowed_hosts={"digikala.com", "google.com"})
        self.assertTrue(policy.allow("https://www.digikala.com/")[0])
        self.assertFalse(policy.allow("https://www.google.com/")[0], "Google is never contacted, even if listed")
        self.assertFalse(policy.allow("https://unknown-site.com/")[0], "not a discovery source")
        self.assertTrue(policy.allow("https://unknown-site.com/", discovered_from="https://www.digikala.com/")[0], "links on verified pages are a source")
        for url in ("https://cdn.jsdelivr.net/x.js", "https://fonts.googleapis.com/css", "http://192.168.1.1/", "http://127.0.0.1/", "https://user:pw@digikala.com/"):
            self.assertFalse(policy.allow(url, discovered_from="https://www.digikala.com/")[0], url)
        policy.denied_hosts.add("digikala.com")
        self.assertFalse(policy.allow("https://www.digikala.com/")[0], "deleted wins over everything")
        chosen = select_resolvers(["8.8.8.8", "1.1.1.1", "178.22.122.100"], Path("/nonexistent"))
        self.assertEqual(chosen["use"], ["178.22.122.100"])
        self.assertEqual(chosen["skipped_foreign"], ["8.8.8.8", "1.1.1.1"])


class FallbackTransportTests(AcceptanceTests):
    """Same suite with the ProjectDiscovery binaries disabled."""
    USE_PD = False
    MODE = "fallback (stdlib HTTP + dnspython, no binaries)"


class Recorder(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.outcomes: dict[str, str] = {}

    def addSuccess(self, test):
        super().addSuccess(test)
        self.outcomes[test.id()] = "pass"

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.outcomes[test.id()] = "fail"

    def addError(self, test, err):
        super().addError(test, err)
        self.outcomes[test.id()] = "error"


def real_database_check() -> dict:
    path = ROOT / "var/jostar.sqlite3"
    if not path.is_file():
        return {"path": str(path), "present": False, "mockRows": 0}
    conn = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        count = 0
        for table, column in (("sites", "url"), ("pages", "url"), ("check_history", "attempted_url"), ("crawl_queue", "url")):
            count += conn.execute(f"SELECT COUNT(*) FROM {table} WHERE {column} LIKE '%127.0.0.1%' OR {column} LIKE '%.mock.test%'").fetchone()[0]
        return {"path": str(path), "present": True, "mockRows": count}
    finally:
        conn.close()


def run_suite() -> dict:
    loader = unittest.defaultTestLoader
    suite = unittest.TestSuite([loader.loadTestsFromTestCase(AcceptanceTests), loader.loadTestsFromTestCase(FallbackTransportTests)])
    result = unittest.TextTestRunner(verbosity=1, resultclass=Recorder).run(suite)
    tests = []
    for test_id, outcome in sorted(result.outcomes.items()):
        _module, klass, name = test_id.rsplit(".", 2)
        tests.append({"name": name, "mode": "fallback" if klass == "FallbackTransportTests" else "bundled-tools", "outcome": outcome,
                      "required": name[:7] in {f"test_0{i}" for i in range(1, 7)}})

    def tally(mode: str, required: bool) -> dict:
        chosen = [t for t in tests if t["mode"] == mode and t["required"] == required]
        return {"passed": len([t for t in chosen if t["outcome"] == "pass"]), "total": len(chosen)}
    outgoing, transports, kinds, stray = 0, set(), {}, []
    for engine in Shared.engines:
        for row in engine.store.outgoing(100000):
            outgoing += 1
            kinds[row["kind"]] = kinds.get(row["kind"], 0) + 1
            if row["kind"] == "blocked":
                continue        # refused by policy, never contacted
            if row["kind"] in ("http", "browser"):
                transports.add(row["detail"])
            target = row["target"]
            host = host_of(target if "://" in target else "http://" + target) or target
            if not (host == "127.0.0.1" or host.endswith(".mock.test") or target == "katana"):
                stray.append(target)
    report = {
        "ok": result.wasSuccessful() and not stray,
        "generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "required": tally("bundled-tools", True),
        "requiredFallback": tally("fallback", True),
        "additional": tally("bundled-tools", False),
        "additionalFallback": tally("fallback", False),
        "tests": tests,
        "outgoing": {"total": outgoing, "byKind": kinds, "nonLoopbackTargets": sorted(set(stray)), "httpTransports": sorted(transports)},
        "mockResolverQueries": {str(port): len(log) for port, log in DNS_LOG.items()},
        "realDatabase": real_database_check(),
        "notes": [
            "Mock-only mode: the policy refuses every non-loopback host and the resolvers are loopback mocks.",
            "The headless-browser step is not covered: the build sandbox lacks Chromium's system libraries.",
            "search.bertina.ir was unreachable from the build sandbox; its result-page parsing is untested against the real site.",
        ],
    }
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs/acceptance-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    for engine in Shared.engines:
        try:
            engine.store.close()
        except Exception:
            pass
    shutil.rmtree(Shared.tmp, ignore_errors=True)
    return report


if __name__ == "__main__":
    outcome = run_suite()
    print(json.dumps({k: outcome[k] for k in ("ok", "required", "requiredFallback", "additional", "additionalFallback")}, ensure_ascii=False))
    print(json.dumps({"outgoing": outcome["outgoing"], "realDatabase": outcome["realDatabase"]}, ensure_ascii=False))
    raise SystemExit(0 if outcome["ok"] else 1)

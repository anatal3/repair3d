#!/usr/bin/env python3
"""Loopback-only acceptance tests. Never points at the real Jostar database."""
from __future__ import annotations

import json
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

try:
    from .config import Config
    from .engine import Engine
    from .store import Store
except ImportError:
    from config import Config
    from engine import Engine
    from store import Store

ROOT = Path(__file__).resolve().parent.parent


class MockHandler(BaseHTTPRequestHandler):
    def do_GET(self):  # noqa: N802 - stdlib handler API
        if self.path == "/slow":
            time.sleep(0.18)
        pages = {
            "/healthy": (200, "<html><title>Healthy public page</title><body><h1>Public healthy content</h1><p>This page is readable.</p></body></html>"),
            "/slow": (200, "<html><title>Slow public page</title><body><p>Slow but readable own content.</p></body></html>"),
            "/broken": (200, "<html><title>Broken assets</title><body><p>Own content remains readable.</p><img src=\"/missing.png\"><script src=\"/missing.js\"></script></body></html>"),
            "/captcha": (200, "<html><title>Challenge</title><body><div class=\"captcha\">Please complete the CAPTCHA to continue</div></body></html>"),
            "/filtered": (200, "<html><title>Filtering</title><body><iframe src=\"http://10.10.34.34/block\"></iframe><p>دسترسی به این سایت مسدود شده است</p></body></html>"),
            "/deep/start": (200, "<html><title>Start</title><body><a href=\"/deep/one\">one</a></body></html>"),
            "/deep/one": (200, "<html><title>One</title><body><a href=\"/deep/two\">two</a></body></html>"),
            "/deep/two": (200, "<html><title>Two</title><body><a href=\"/deep/three\">three</a></body></html>"),
            "/deep/three": (200, "<html><title>Three</title><body><a href=\"/deep/pytorch\">package folder</a></body></html>"),
            "/deep/pytorch": (200, "<html><title>Package repository</title><body><section id=\"pytorch-folder\"><h2>PyTorch folder</h2><p>pytorch source and documentation</p></section></body></html>"),
            "/missing.png": (404, "not found"),
            "/missing.js": (404, "not found"),
        }
        status, body = pages.get(self.path, (404, "not found"))
        encoded = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def log_message(self, _format, * _args):
        return


class AcceptanceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), MockHandler)
        cls.thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.thread.start()
        cls.base = f"http://127.0.0.1:{cls.server.server_port}"
        cls.temp = tempfile.TemporaryDirectory(prefix="jostar-acceptance-")
        cls.root = Path(cls.temp.name)
        cls.engines = []

    @classmethod
    def tearDownClass(cls):
        cls.server.shutdown()
        cls.server.server_close()
        cls.temp.cleanup()

    def make_engine(self, name: str) -> Engine:
        directory = self.root / name
        directory.mkdir(exist_ok=True)
        config = Config(
            db_path=str(directory / "test.sqlite3"),
            dictionary_path=str(ROOT / "engine/dictionary.txt"),
            automaton_path=str(ROOT / "offline_bundle/dictionary.automaton"),
            resolvers=["127.0.0.1"],
            timeout=1.0,
            retries=1,
            slow_threshold=0.05,
            depth_limit=6,
            page_limit=30,
            rate_limit=0,
            allow_loopback=True,
            allow_stdlib_fallback=True,
            pd_bin_dir=str(directory / "no-binaries"),
            pause_file=str(directory / "crawl.pause"),
            test_harness=True,
        )
        engine = Engine(config)
        self.engines.append(engine)
        return engine

    def test_01_healthy_is_working(self):
        engine = self.make_engine("healthy")
        result = engine.verify(self.base + "/healthy")
        self.assertEqual(result["status"], "working", result)

    def test_02_slow_is_working_and_tagged(self):
        engine = self.make_engine("slow")
        result = engine.verify(self.base + "/slow")
        self.assertEqual(result["status"], "working", result)
        self.assertIn("slow", result.get("tags", []), result)

    def test_03_broken_assets_are_working_and_incomplete(self):
        engine = self.make_engine("broken")
        result = engine.verify(self.base + "/broken")
        self.assertEqual(result["status"], "working", result)
        self.assertIn("incomplete", result.get("tags", []), result)

    def test_04_captcha_is_unknown(self):
        engine = self.make_engine("captcha")
        result = engine.verify(self.base + "/captcha")
        self.assertEqual(result["status"], "unknown", result)

    def test_05_filtering_http_200_is_filtered(self):
        engine = self.make_engine("filtered")
        result = engine.verify(self.base + "/filtered")
        self.assertEqual(result["status"], "filtered", result)

    def test_06_four_links_deep_exact_url_and_cache(self):
        engine = self.make_engine("deep")
        engine.store.add_site(self.base + "/deep/start", "test-seed")
        result = engine.search("pytorch", depth_limit=6, page_limit=20, include_bertina=False)
        self.assertTrue(result["results"], result)
        match = next((item for item in result["results"] if item["exactUrl"].endswith("/deep/pytorch")), None)
        self.assertIsNotNone(match, result)
        self.assertEqual(match["depth"], 4, match)
        self.assertEqual(match["section"], "pytorch-folder", match)
        cached = engine.search("pytorch", depth_limit=6, page_limit=20, include_bertina=False)
        self.assertTrue(cached["cached"], cached)
        self.assertTrue(cached["results"], cached)


def run_suite() -> dict:
    suite = unittest.defaultTestLoader.loadTestsFromTestCase(AcceptanceTests)
    result = unittest.TextTestRunner(verbosity=2).run(suite)
    tests = suite._tests if hasattr(suite, "_tests") else []
    # unittest's result does not expose per-test output portably; derive from
    # the known six acceptance cases and failures/errors lists.
    total = 6
    failed_ids = {case.id() for case, _ in result.failures + result.errors}
    passed = total - len(failed_ids)
    outgoing = []
    tools = {}
    for engine in getattr(AcceptanceTests, "engines", []):
        outgoing.extend(engine.store.outgoing())
        tools = engine.report()["tools"]
    report = {
        "passed": passed,
        "total": total,
        "ok": result.wasSuccessful(),
        "testDataInRealDatabase": False,
        "database": "isolated temporary SQLite files; loopback mock HTTP only",
        "outgoingConnections": outgoing,
        "toolBinaries": tools,
        "limitations": [
            "No international connection is made by this suite.",
            "Headless fallback is attempted only when needed; availability is reported by engine/report.",
            "A filtering fingerprint is a heuristic and must be reviewed on real ISP pages.",
        ],
    }
    (ROOT / "docs").mkdir(exist_ok=True)
    (ROOT / "docs/acceptance-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    return report


if __name__ == "__main__":
    report = run_suite()
    print(json.dumps({"passed": report["passed"], "total": report["total"], "ok": report["ok"]}, ensure_ascii=False))
    raise SystemExit(0 if report["ok"] else 1)

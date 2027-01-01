#!/usr/bin/env python3
"""Acceptance tests. Everything runs on 127.0.0.1 against mock sites, a mock DNS server and temporary databases.
The engine under test is the real one: real dnsx/httpx binaries, real Chromium, real SQLite."""
from __future__ import annotations

import json
import os
import shutil
import socket
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import dns.flags  # noqa: E402
import dns.message  # noqa: E402
import dns.rcode  # noqa: E402
import dns.rrset  # noqa: E402

from config import ROOT, VAR, IranRanges, normalize  # noqa: E402
from daemon import App  # noqa: E402
from gate import Gate, GateClosed  # noqa: E402
from store import Store  # noqa: E402
from tagger import Tagger  # noqa: E402

LONG = "<p>" + "این متن واقعی و خواندنی سایت است و محتوای خودش را نشان می‌دهد. " * 20 + "</p>"
NAV = "".join(f'<a href="/n{i}">بخش {i}</a> ' for i in range(10))
REAL_DB = VAR / "jostar.sqlite3"
HITS: list[str] = []
TAGGER = Tagger()


def html(title, body, head=""):
    return f"<html><head><title>{title}</title>{head}</head><body>{body}</body></html>"


def respond(h, host, path):
    """-> (status, body, headers) for the virtual hosts of the mock web."""
    name = host.split(".jtest.ir")[0]
    name = name if name == "www.wwwonly" else name.removeprefix("www.")
    if name == "healthy": return 200, html("سایت سالم", LONG + NAV)
    if name == "slow":
        time.sleep(12 if path == "/" else 0)
        return 200, html("سایت کند", LONG)
    if name == "broken": return (200, html("دارایی شکسته", LONG + '<img src="/x.png">', '<link rel="stylesheet" href="/x.css"><script src="/x.js"></script>')) if path == "/" else (404, "no")
    if name == "captcha": return 200, html("Just a moment", '<div class="g-recaptcha"></div>Verify you are human')
    if name == "filtered": return 200, html("", '<iframe src="http://10.10.34.34?type=Invalid Site" style="width:100%"></iframe>')
    if name == "widget": return 200, html("فروشگاه", LONG + NAV + '<form><input type=password></form><script src="https://www.google.com/recaptcha/api.js"></script>')
    if name == "phrase": return 200, html("مقاله", LONG + NAV + '<p>دسترسی به این سایت مسدود شده بود؛ خبر دربارهٔ فیلترینگ</p><iframe src="/shop?filter=1"></iframe>')
    if name == "login": return 200, html("ورود", '<form><input name=u><input type=password></form>')
    if name == "forbidden": return 403, html("403", "Forbidden")
    if name == "error500": return 500, html("500", "Internal error")
    if name == "www.wwwonly": return 200, html("فقط www", LONG)
    if name == "cp1256": return 200, ("<html><head><meta charset=windows-1256><title>قديمي</title></head><body>" + "كتاب فارسي " * 40 + "</body></html>").encode("cp1256")
    if name == "cut": return "cut", html("نیمه", LONG)
    if name == "jsonly":
        if path == "/app.js": return 200, "fetch('/data.json').then(r=>r.json()).then(d=>{document.body.innerHTML='<h1>'+d.t+'</h1><a href=\"/deep-js\">link</a>'+'<p>'+d.t.repeat(30)+'</p>'})", {"Content-Type": "text/javascript"}
        if path == "/data.json": return 200, '{"t":"محتوای ساخته شده با اسکریپت "}', {"Content-Type": "application/json"}
        return 200, html("", '<div id="root"></div><script src="/app.js"></script>')
    if name == "pdjs": return (200, 'var a=document.createElement("a");a.href="/only/in/script";a.textContent="x";document.body.append(a)', {"Content-Type": "text/javascript"}) if path == "/m.js" else (200, html("پنهان", LONG + "ghalyan")) if path == "/only/in/script" else (200, html("js links", LONG + '<script src="/m.js"></script>'))
    if name == "deep":
        chain = {"/": "/a/", "/a/": "/a/b/", "/a/b/": "/a/b/c/", "/a/b/c/": "/a/b/c/x17/"}
        if path in chain: return 200, html("مخزن", LONG + f'<a href="{chain[path]}">پوشهٔ بعدی</a><a href="/other{len(path)}">دیگر</a>')
        if path == "/a/b/c/x17/": return 200, html("بسته‌ها", '<h2 id="numpy">numpy</h2><p>array library</p><section id="torch-folder"><h2>PyTorch</h2><p>pytorch wheels for linux</p></section><h2 id="end">پایان</h2>')
        return 200, html("دیگر", LONG + "کلمهٔ اختصاصی زرافه‌بان اینجاست")
    if name == "mirror":
        if path == "/": return 200, html("Index of /", '<a href="simple/">simple/</a>')
        if path == "/simple/": return 200, html("Simple index", "".join(f'<a href="pkg{i}/">pkg{i}</a>' for i in range(200)) + '<a href="libzarrin/">libzarrin</a>')
        if path == "/simple/libzarrin/": return 200, html("Links for libzarrin", '<a href="/files/libzarrin-2.1-cp312.whl">libzarrin-2.1-cp312.whl</a>')
        return 200, html("Links", "empty")
    if name == "many": return 200, html("فهرست" if path == "/" else "balang", LONG + ("".join(f'<a href="/m{i}">{i}</a>' for i in range(8)) if path == "/" else "balang"))
    if name == "loop":
        n = int(path.strip("/").split("/")[-1] or 0) if path.strip("/").split("/")[-1].isdigit() else 0
        return 200, html("تقویم", f'روز {n} ' + LONG + f'<a href="/d/{n + 1}">فردا</a><a href="?s={time.time()}">خود</a><a href="x/">x</a>')
    if name == "search.bertina": return 200, html("برتینا", 'نتایج kharchang <a href="http://frombertina.jtest.ir:%d/p">نتیجه</a>' % h.server.server_port)
    if name == "frombertina": return 200, html("صفحه", LONG + "kharchang")
    return 200, html(name, LONG)


class Mock(BaseHTTPRequestHandler):
    def do_GET(self):
        host = self.headers.get("Host", "").split(":")[0]
        HITS.append(f"{host}{self.path}")
        if self.path == "/robots.txt":
            body = b"User-agent: *\nDisallow: /secret\n" if host.startswith("robots") else b""
            self.send_response(200 if body else 404); self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body); return
        status, body, *rest = respond(self, host, self.path.split("?")[0])
        body = body.encode() if isinstance(body, str) else body
        try:
            self.send_response(200 if status == "cut" else status)
            self.send_header("Content-Type", "text/html" if host.startswith("cp1256") else "text/html; charset=utf-8") if not rest else [self.send_header(k, v) for k, v in rest[0].items()]
            self.send_header("Content-Length", str(len(body) * (2 if status == "cut" else 1)))
            self.end_headers()
            self.wfile.write(body)
            if status == "cut":
                self.wfile.flush(); self.connection.shutdown(socket.SHUT_RDWR)
        except OSError:
            pass

    def log_message(self, *_): pass


class MockDNS(threading.Thread):
    def __init__(self):
        super().__init__(daemon=True)
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); self.sock.bind(("127.0.0.1", 0)); self.port = self.sock.getsockname()[1]

    def run(self):
        while True:
            data, peer = self.sock.recvfrom(4096)
            q = dns.message.from_wire(data)
            r = dns.message.make_response(q); r.flags |= dns.flags.RA
            name = q.question[0].name.to_text(True).lower()
            if not name.endswith("jtest.ir") or name in ("nx.jtest.ir", "www.nx.jtest.ir", "wwwonly.jtest.ir"):
                r.set_rcode(dns.rcode.NXDOMAIN)
            elif q.question[0].rdtype == 1:
                r.answer.append(dns.rrset.from_text(q.question[0].name, 60, "IN", "A", "10.10.34.34" if "dnsfiltered" in name else "127.0.0.1"))
            self.sock.sendto(r.to_wire(), peer)


class TestHosts:
    def __contains__(self, host): return host.endswith("jtest.ir")


class Acceptance(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = Path(tempfile.mkdtemp(prefix="jostar-test-"))
        cls.web = ThreadingHTTPServer(("127.0.0.1", 0), Mock); threading.Thread(target=cls.web.serve_forever, daemon=True).start()
        cls.port = cls.web.server_port
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1", "-subj", "/CN=wrong.name", "-keyout", cls.tmp / "k", "-out", cls.tmp / "c"], check=True, capture_output=True)
        cls.tls = ThreadingHTTPServer(("127.0.0.1", 0), Mock)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(cls.tmp / "c", cls.tmp / "k")
        cls.tls.socket = ctx.wrap_socket(cls.tls.socket, server_side=True); threading.Thread(target=cls.tls.serve_forever, daemon=True).start()
        cls.dns = MockDNS(); cls.dns.start()
        cls.real_before = cls.real_rows()

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    @staticmethod
    def real_rows():
        if not REAL_DB.is_file():
            return None
        s = Store(REAL_DB)
        return s.one("SELECT count(*) n FROM sites WHERE host LIKE '%jtest%'")["n"], s.one("SELECT count(*) n FROM pages WHERE host LIKE '%jtest%'")["n"]

    def app(self, name=None, **settings) -> App:
        store = Store(self.tmp / f"{name or self.id().split('.')[-1]}.sqlite3")
        store.save_settings({"host_delay": 0.2, "timeout": 30, **settings})
        store.run("INSERT OR REPLACE INTO settings VALUES('resolvers',?)", (f"127.0.0.1:{self.dns.port}",))
        store.run("INSERT OR REPLACE INTO settings VALUES('host_delay','0.0')")
        a = App(store, {"canaries": [], "controls": []}, TestHosts(), TAGGER)
        a.gate.state, a.gate.checked = "shutdown", time.time() + 1e6
        a.engine.bertina_url = f"http://search.bertina.jtest.ir:{self.port}/search?q={{q}}"
        return a

    def check(self, name, port=None, scheme="http", **settings):
        a = self.app(**settings)
        host = a.store.add_site(f"{scheme}://{name}.jtest.ir:{port or self.port}/", "user")
        r = a.engine.verify(host)
        s = a.store.site(host)
        self.assertEqual((s["status"], s["reason"]), (r["status"], r["reason"]))
        self.assertTrue(a.history({"host": host})["history"][0]["at"])
        return a, r

    # ---- required by the specification
    def test_01_healthy_working(self): self.assertEqual(self.check("healthy")[1]["status"], "working")

    def test_02_very_slow_working(self):
        r = self.check("slow")[1]
        self.assertEqual(r["status"], "working"); self.assertIn("slow", r["flags"]); self.assertGreater(r["loadMs"], 11000)

    def test_03_broken_assets_working(self):
        r = self.check("broken")[1]
        self.assertEqual(r["status"], "working"); self.assertIn("incomplete", r["flags"])

    def test_04_captcha_unknown(self): self.assertEqual(self.check("captcha")[1]["status"], "unknown")

    def test_05_filter_page_http200(self): self.assertEqual(self.check("filtered")[1]["status"], "filtered")

    def test_06_pytorch_four_links_deep(self):
        a = self.app()
        a.store.add_site(f"http://deep.jtest.ir:{self.port}/", "user")
        a.engine.run_job(a.engine.start_search("pytorch"))
        r = a.search({"q": "pytorch"})["results"]
        self.assertEqual(r[0]["url"], f"http://deep.jtest.ir:{self.port}/a/b/c/x17/")
        self.assertEqual(r[0]["exactUrl"], r[0]["url"] + "#torch-folder")
        self.assertEqual(len([x for x in r if x["kind"] == "page"]), 1)
        # the next search, and a search for something else seen on the way, need no network
        before, t = len(HITS), time.time()
        self.assertTrue(a.search({"q": "pytorch"})["results"]); self.assertTrue(a.search({"q": "زرافه بان"})["results"])
        self.assertEqual(before, len(HITS)); self.assertLess(time.time() - t, 0.5)

    def test_07_test_data_not_in_real_database(self):
        self.assertIn(self.real_rows(), (None, (0, 0)))

    # ---- never call an openable site dead or blocked
    def test_10_recaptcha_widget_on_healthy_page(self): self.assertEqual(self.check("widget")[1]["status"], "working")
    def test_11_article_about_filtering(self): self.assertEqual(self.check("phrase")[1]["status"], "working")
    def test_12_bad_certificate(self): self.assertEqual(self.check("healthy", self.tls.server_port, "https")[1]["status"], "working")
    def test_13_wrong_scheme_listed(self): self.assertEqual(self.check("healthy", scheme="https")[1]["status"], "working")
    def test_14_only_www_exists(self): self.assertEqual(self.check("wwwonly")[1]["status"], "working")

    def test_15_connection_cut_midway(self):
        r = self.check("cut")[1]
        self.assertEqual(r["status"], "working"); self.assertIn("incomplete", r["flags"])

    def test_16_javascript_only_site_in_chromium(self):
        a, r = self.check("jsonly")
        self.assertEqual(r["status"], "working", r); self.assertEqual(r["attempts"][-1]["tool"], "chromium")
        self.assertTrue(a.search({"q": "ساخته شده با اسکریپت"})["results"])

    def test_17_dead_resolver_then_good_one(self):
        a = self.app()
        dead = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); dead.bind(("127.0.0.1", 0))
        a.store.run("UPDATE settings SET value=? WHERE key='resolvers'", (f"127.0.0.1:{dead.getsockname()[1]},127.0.0.1:{self.dns.port}",))
        h = a.store.add_site(f"http://healthy.jtest.ir:{self.port}/", "user")
        self.assertEqual(a.engine.verify(h)["status"], "working"); dead.close()

    def test_18_unknown_cases(self):
        for name in ("login", "forbidden", "error500"):
            with self.subTest(name): self.assertEqual(self.check(name)[1]["status"], "unknown")

    def test_19_dns_filter_address(self): self.assertEqual(self.check("dnsfiltered")[1]["status"], "filtered")

    def test_20_silent_site_kept_and_rechecked(self):
        s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
        a, r = self.check("healthy", port)
        self.assertEqual(r["status"], "unreachable"); self.assertGreaterEqual(len(r["attempts"]), 8)
        self.assertGreater(a.store.site("healthy.jtest.ir")["next_check"], time.time())
        a.store.run("UPDATE sites SET url=?", (f"http://healthy.jtest.ir:{self.port}/",))    # the site comes back
        self.assertEqual(a.engine.verify("healthy.jtest.ir")["status"], "working")

    def test_21_batch_with_real_dnsx_and_httpx(self):
        a = self.app()
        for n in ("healthy", "captcha", "nx", "dnsfiltered", "phrase"):
            a.store.add_site(f"http://{n}.jtest.ir:{self.port}/", "user")
        rest = a.engine.verify_batch([f"{n}.jtest.ir" for n in ("healthy", "captcha", "nx", "dnsfiltered", "phrase")])
        self.assertEqual(sorted(rest), ["captcha.jtest.ir", "dnsfiltered.jtest.ir", "nx.jtest.ir"])
        self.assertEqual(a.store.site("healthy.jtest.ir")["status"], "working"); self.assertEqual(a.store.site("nx.jtest.ir")["status"], "unverified")

    def test_22_link_created_by_script_is_followed(self):
        a = self.app()
        a.store.add_site(f"http://pdjs.jtest.ir:{self.port}/", "user")
        a.engine.run_job(a.engine.start_search("ghalyan"))
        self.assertEqual([x["url"] for x in a.search({"q": "ghalyan"})["results"]], [f"http://pdjs.jtest.ir:{self.port}/only/in/script"])
        print("\nchromium sandbox:", a.net.browser.sandbox)

    # ---- deep search
    def test_30_package_folder_and_file(self):
        a = self.app()
        a.store.add_site(f"http://mirror.jtest.ir:{self.port}/", "user")
        before = len(HITS)
        a.engine.run_job(a.engine.start_search("libzarrin"))
        r = a.search({"q": "libzarrin"})["results"]
        self.assertEqual(r[0]["url"], f"http://mirror.jtest.ir:{self.port}/simple/libzarrin/")
        self.assertTrue(any(x["kind"] == "link" and x["url"].endswith(".whl") for x in r))
        self.assertFalse([h for h in HITS[before:] if h.endswith(".whl")], "files must not be downloaded")

    def test_31_endless_site_terminates(self):
        a = self.app(per_host_pages=40, max_pages=200)
        a.store.add_site(f"http://loop.jtest.ir:{self.port}/", "user")
        t = time.time(); end = a.engine.run_job(a.engine.start_search("nonexistentterm"))
        self.assertIn(end, ("done", "limit")); self.assertLess(time.time() - t, 90)
        s = a.search({"q": "nonexistentterm"})
        self.assertEqual(s["results"], []); self.assertGreater(s["pagesInIndex"], 0)

    def test_32_pause_restart_resume(self):
        a = self.app("resume")
        a.store.add_site(f"http://deep.jtest.ir:{self.port}/", "user")
        job = a.engine.start_search("pytorch")
        a.store.run("UPDATE settings SET value='1.0' WHERE key='host_delay'")
        t = threading.Thread(target=a.engine.run_job, args=(job,)); t.start(); time.sleep(3.5)
        a.job({"id": job, "action": "pause"}); t.join(30)
        pages = a.store.stats()["pages"]
        self.assertEqual(a.store.one("SELECT status FROM jobs")["status"], "paused"); self.assertFalse(a.search({"q": "pytorch"})["results"])
        n = len(HITS); time.sleep(1.5); self.assertEqual(n, len(HITS))
        b = self.app("resume")                      # as after a reboot
        b.job({"id": job, "action": "resume"}); b.engine.run_job(job)
        self.assertTrue(b.search({"q": "pytorch"})["results"])
        fetched = [h for h in HITS[n:] if h == "deep.jtest.ir/"]
        self.assertFalse(fetched, "already scanned pages are not fetched again"); self.assertGreater(b.store.stats()["pages"], pages)

    def test_33_bertina_links_used_but_not_its_own_page(self):
        a = self.app()
        a.engine.run_job(a.engine.start_search("kharchang"))
        self.assertEqual([x["host"] for x in a.search({"q": "kharchang"})["results"]], ["frombertina.jtest.ir"])

    def test_35_search_more_continues(self):
        a = self.app(stop_after=2, concurrency=1)
        a.store.add_site(f"http://many.jtest.ir:{self.port}/", "user")
        job = a.engine.start_search("balang"); self.assertEqual(a.engine.run_job(job), "found")
        first = len(a.search({"q": "balang"})["results"]); self.assertLess(first, 8)
        self.assertEqual(a.engine.start_search("balang"), job); a.engine.run_job(job)
        self.assertGreater(a.engine.count_found("balang"), 2)

    def test_34_robots_respected(self):
        a = self.app()
        self.assertFalse(a.engine.robots_ok(f"http://robots.jtest.ir:{self.port}/secret/x")); self.assertTrue(a.engine.robots_ok(f"http://robots.jtest.ir:{self.port}/open"))

    # ---- Persian text, tags, overrides, gate
    def test_40_persian_forms_match(self):
        a, r = self.check("cp1256")
        self.assertEqual(r["status"], "working")
        for q in ("کتاب فارسی", "كتاب فارسي"): self.assertTrue(a.search({"q": q})["results"], q)
        b, _ = self.check("healthy")
        for q in ("می‌دهد", "می دهد", "میدهد"): self.assertTrue(b.search({"q": q})["results"], q)
        self.assertEqual(normalize("مي‌رود ك ۱۲"), "می رود ک 12")

    def test_41_tags_whole_words_only(self):
        self.assertNotIn("AI", [t for t, _ in TAGGER.tags("email maintenance", "", "email maintain")])
        self.assertFalse({"index", "website"} & {t for t, _ in TAGGER.tags("Index of /", "", "سایت website index of")})
        self.assertIn("PyTorch", [t for t, _ in TAGGER.tags("دانلود پای تورچ", "", "pytorch")])

    def test_42_overrides_are_permanent(self):
        a = self.app("resume")
        host = "deep.jtest.ir"
        tag = a.store.site_tags([host])[host]
        if tag:
            a.override({"action": "wrong-tag", "host": host, "tag": tag[0]})
            self.assertNotIn(tag[0], a.store.site_tags([host])[host])
        a.override({"action": "delete", "host": host})
        b = self.app("resume")
        self.assertEqual(b.search({"q": "pytorch"})["results"], [])
        self.assertEqual(b.store.add_site(f"http://{host}:{self.port}/", "discovered"), "")
        self.assertEqual(b.sites({"q": host})["total"], 0)
        c, _ = self.check("captcha")
        c.override({"action": "working", "host": "captcha.jtest.ir"}); c.engine.verify("captcha.jtest.ir")
        self.assertEqual(c.store.site("captcha.jtest.ir")["status"], "working")

    def test_43_gate(self):
        a = self.app()
        class G(Gate):
            answers = {}
            def handshake(self, host, ip, verify, port=443): return self.answers.get(host, "timeout")
            def probe_control(self, host): return [{"role": "domestic", "host": host, "address": "x", "result": self.handshake(host, "x", False)}]
        g = G(a.net, IranRanges(), [(f"{n}.jtest.ir", ["192.0.2.1"]) for n in ("foreign", "foreign2", "foreign3")], ["home.jtest.ir"])
        a.gate = a.engine.gate = g
        g.answers = {"home.jtest.ir": "ok"}; self.assertEqual(g.check()["state"], "shutdown"); self.assertTrue(g.open())
        g.answers = {"home.jtest.ir": "ok", "foreign.jtest.ir": "ok"}; self.assertEqual(g.check()["state"], "shutdown", "one whitelisted foreign site is not international access")
        host = a.store.add_site(f"http://healthy.jtest.ir:{self.port}/", "user")
        for answers, state in (({"home.jtest.ir": "ok", "foreign.jtest.ir": "ok", "foreign2.jtest.ir": "ok"}, "international"), ({}, "offline")):
            g.answers = answers; self.assertEqual(g.check()["state"], state)
            count = lambda: [a.store.one(f"SELECT count(*) n FROM {t}")["n"] for t in ("sites", "pages", "check_history", "jobs", "user_overrides", "connections")]
            n = count(); a.net.fetch(f"http://healthy.jtest.ir:{self.port}/"); self.assertTrue(a.store.memory_log)
            for call in (lambda: a.engine.verify(host), lambda: a.engine.start_search("x"), lambda: a.add({"urls": "http://new.jtest.ir"}), lambda: a.override({"action": "delete", "host": host}), lambda: a.check({"host": host})):
                with self.assertRaises(GateClosed): call()
            self.assertEqual(n, count())

    def test_44_policy_blocks_foreign_and_private(self):
        p = self.app().net.policy
        for u in ("https://www.google.com/", "https://cdn.jsdelivr.net/x", "http://192.168.1.1/", "http://8.8.8.8/", "http://localhost/", "file:///etc/passwd"): self.assertEqual(p.check(u)[0], "no", u)
        self.assertEqual(p.check("https://unknown-site.com/")[0], "iran-ip-only"); self.assertFalse(p.ip_ok("unknown-site.com", "93.184.216.34", "iran-ip-only")); self.assertTrue(p.ip_ok("unknown-site.com", "2.144.0.9", "iran-ip-only"))


class Recorder(unittest.TextTestResult):
    def __init__(self, *a, **k): super().__init__(*a, **k); self.rows = []; self.t = 0
    def startTest(self, test): self.t = time.time(); super().startTest(test)
    def stopTest(self, test):
        bad = any(t is test or getattr(t, "test_case", None) is test for t, _ in self.failures + self.errors)
        self.rows.append({"name": test.id().split(".")[-1], "ok": not bad, "seconds": round(time.time() - self.t, 1)}); super().stopTest(test)


if __name__ == "__main__":
    only = sys.argv[1:]
    suite = unittest.defaultTestLoader.loadTestsFromNames([f"__main__.Acceptance.{n}" for n in only] or ["__main__.Acceptance"])
    res = unittest.TextTestRunner(verbosity=1, resultclass=Recorder).run(suite)
    report = {"ok": res.wasSuccessful(), "passed": sum(r["ok"] for r in res.rows), "total": len(res.rows), "finishedAt": time.time(), "tests": res.rows,
              "scope": "loopback mock sites and DNS only; the real Iranian network was not available to these tests"}
    if not only and not os.getenv("JOSTAR_NO_REPORT"):
        (ROOT / "docs").mkdir(exist_ok=True); (ROOT / "docs/acceptance-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), "utf-8")
    print(json.dumps({k: report[k] for k in ("ok", "passed", "total")}))
    sys.stdout.flush()
    os._exit(0 if report["ok"] else 1)

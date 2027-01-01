#!/usr/bin/env python3
"""Local service: owns the gate, verifier, crawler and a JSON API on 127.0.0.1 only."""
from __future__ import annotations

import json
import os
import sys
import threading
import time
import traceback
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parent))

from config import ROOT, VAR, IranRanges, Policy, active_resolvers, canonical, host_of, normalize  # noqa: E402
from crawler import Engine  # noqa: E402
from gate import Gate, GateClosed  # noqa: E402
from net import Net  # noqa: E402
from store import Store  # noqa: E402
from tagger import Tagger  # noqa: E402

PORT = int(os.getenv("JOSTAR_ENGINE_PORT", "8799"))


class App:
    def __init__(self, store: Store, gate_args: dict | None = None, test_hosts=frozenset(), tagger: Tagger | None = None):
        self.store, self.iran = store, IranRanges()
        self.net = Net(store, Policy(store, self.iran, test_hosts))
        self.gate = Gate(self.net, self.iran, **(gate_args or {}))
        self.engine = Engine(store, self.net, self.gate, tagger or Tagger())
        store.recording = lambda: self.gate.open()
        self.checking: dict[str, float] = {}
        self.errors: list[str] = []
        self.pool = ThreadPoolExecutor(8, thread_name_prefix="verify")
        self.stop = threading.Event()
        self.batch_note = ""

    # --- background work ------------------------------------------------
    def loop(self, work, pause: float):
        while not self.stop.is_set():
            try:
                busy = work()
            except GateClosed:
                busy = False
            except Exception:  # noqa: BLE001 - one failure must not stop the service; it is shown in the report
                self.errors = (self.errors + [time.strftime("%H:%M ") + traceback.format_exc(limit=3)[-600:]])[-20:]
                busy = False
            self.stop.wait(0.2 if busy else pause)

    def start(self):
        for work, pause in ((self.watch_gate, 45), (self.run_jobs, 2), (self.recheck, 20), (self.sweep, 15)):
            threading.Thread(target=self.loop, args=(work, pause), daemon=True, name=work.__name__).start()

    def watch_gate(self):
        self.gate.check()

    def run_jobs(self) -> bool:
        if not self.gate.open():
            return False
        job = self.store.one("SELECT id FROM jobs WHERE status IN('queued','waiting','running') ORDER BY id DESC LIMIT 1")
        if job:
            self.engine.run_job(job["id"])
        return bool(job)

    def verify_now(self, host: str):
        if host in self.checking:
            return
        self.checking[host] = time.time()

        def work():
            try:
                self.engine.verify(host)
            except GateClosed:
                pass
            except Exception:  # noqa: BLE001
                self.errors = (self.errors + [f"{host}: " + traceback.format_exc(limit=3)[-600:]])[-20:]
            finally:
                self.checking.pop(host, None)
        self.pool.submit(work)

    def recheck(self) -> bool:
        """Re-check schedule: silent sites are tried again and again, with growing intervals."""
        self.gate.require()
        rows = self.store.rows("""SELECT host FROM sites WHERE next_check<=? AND NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND o.host=sites.host)
          ORDER BY next_check LIMIT ?""", (time.time(), max(0, 16 - len(self.checking))))
        for r in rows:
            self.verify_now(r["host"])
        self.engine.promote_candidates()
        return False

    def sweep(self) -> bool:
        """Verify the initial database in the background, best-known sites first."""
        self.gate.require()
        if not self.store.settings()["background_verify"] or len(self.checking) > 8:
            return False
        rows = self.store.rows("""SELECT host FROM sites WHERE status='unverified' AND next_check IS NULL
          AND NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND o.host=sites.host) ORDER BY rank,id LIMIT 100""")
        hosts = [r["host"] for r in rows]
        if not hosts:
            return False
        rest = self.engine.verify_batch(hosts)
        now = time.time()
        for n, h in enumerate(rest):
            # Not opened by the quick pass: queue for the full retry sequence, never marked dead here.
            self.store.run("UPDATE sites SET next_check=? WHERE host=?", (now + n * 0.2, h))
        self.batch_note = f"{len(hosts) - len(rest)}/{len(hosts)}"
        return True

    # --- API ------------------------------------------------------------
    def state(self, _):
        jobs = [dict(r) for r in self.store.rows("SELECT * FROM jobs ORDER BY id DESC LIMIT 30")]
        for j in jobs:
            j["queued"] = self.store.one("SELECT count(*) n FROM frontier WHERE job_id=? AND state=0", (j["id"],))["n"]
        return {"gate": self.gate.view(), "stats": self.store.stats(), "jobs": jobs, "checking": list(self.checking),
                "settings": self.store.settings(), "resolvers": active_resolvers(self.store.settings())}

    def search(self, q):
        query = (q.get("q") or "").strip()
        if not normalize(query):
            raise ValueError("عبارت جستجو خالی است")
        job = self.store.one("SELECT * FROM jobs WHERE query=? ORDER BY id DESC LIMIT 1", (query,))
        st = self.store.stats()
        return {"query": query, "results": self.store.results(query), "sites": self.store.site_matches(query), "pagesInIndex": st["pages"],
                "sitesInIndex": st["pageHosts"], "job": dict(job) if job else None}

    def sites(self, q):
        return self.store.list_sites(q.get("q") or "", q.get("status") or "all", int(q.get("offset") or 0))

    def history(self, q):
        rows = self.store.rows("SELECT status,reason,load_ms,attempts,at FROM check_history WHERE host=? ORDER BY at DESC LIMIT 20", (host_of(canonical(q.get("host") or "")),))
        return {"history": [{**dict(r), "attempts": json.loads(r["attempts"])} for r in rows]}

    def report(self, _):
        accept = None
        try:
            accept = json.loads((ROOT / "docs/acceptance-report.json").read_text("utf-8"))
            accept = {k: accept.get(k) for k in ("passed", "total", "ok", "finishedAt", "tests")}
        except (OSError, ValueError):
            pass
        log, total = self.store.connection_log()
        return {"connections": log, "connectionTotal": total,
                "tools": {**{t: bool(self.net.tool(t)) for t in ("dnsx", "httpx")}, "chromium": self.net.browser.available()},
                "browserError": self.net.browser.error, "browserSandbox": self.net.browser.sandbox, "dictionary": {"loaded": self.engine.tagger.auto is not None, "terms": len(self.engine.tagger.auto) if self.engine.tagger.auto else None, "loadSeconds": self.engine.tagger.load_seconds},
                "errors": self.errors, "acceptance": accept, "gate": self.gate.view()}

    def add(self, b):
        self.gate.require()
        added = []
        for line in str(b.get("urls") or "").split():
            url = canonical(line)
            verdict, why = self.net.policy.check(url) if url else ("no", "نشانی نامعتبر")
            host = self.store.add_site(url, "user", trusted=True, rank=1) if verdict != "no" else ""
            if host:
                self.verify_now(host)
            added.append({"input": line, "host": host, "error": "" if host else why})
        if not added:
            raise ValueError("نشانی وارد نشده است")
        return {"added": added}

    def check(self, b):
        self.gate.require()
        host = host_of(canonical(str(b.get("host") or "")))
        if not self.store.site(host):
            raise ValueError("این سایت در پایگاه نیست")
        self.verify_now(host)
        return {"checking": host}

    def deep(self, b):
        query = str(b.get("q") or "").strip()
        if not normalize(query):
            raise ValueError("عبارت جستجو خالی است")
        return {"job": self.engine.start_search(query)}

    def job(self, b):
        new = {"pause": "paused", "resume": "queued", "stop": "stopped"}.get(str(b.get("action")))
        if not new:
            raise ValueError("عملیات نامعتبر")
        if new == "queued":
            self.gate.require()
            self.engine.extend(int(b["id"]))
        self.store.run("UPDATE jobs SET status=?, updated_at=? WHERE id=?", (new, time.time(), int(b["id"])))
        return {"status": new}

    def override(self, b):
        self.gate.require()
        host = host_of(canonical(str(b.get("host") or "")))
        self.store.override(str(b.get("action")), host, canonical(str(b.get("url"))) if b.get("url") else "", str(b.get("tag") or ""))
        return {"ok": True}

    def save(self, b):
        # Configuration only, no site data: wrong resolvers must stay fixable even while the gate is closed.
        return {"settings": self.store.save_settings(b), "resolvers": active_resolvers(self.store.settings())}

    def probe(self, _):
        return self.gate.check()


def handler(app: App):
    get = {"/state": app.state, "/search": app.search, "/sites": app.sites, "/history": app.history, "/report": app.report}
    post = {"/sites": app.add, "/check": app.check, "/deep": app.deep, "/job": app.job, "/override": app.override, "/settings": app.save, "/gate": app.probe}

    class H(BaseHTTPRequestHandler):
        def reply(self, code: int, data: dict):
            raw = json.dumps(data, ensure_ascii=False).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def serve(self, table, arg):
            # Only the local web app may talk to this port (blocks web pages that guess it).
            if self.headers.get("X-Jostar") != "1":
                return self.reply(403, {"error": "forbidden"})
            fn = table.get(urlsplit(self.path).path)
            if not fn:
                return self.reply(404, {"error": "not found"})
            try:
                self.reply(200, fn(arg()))
            except GateClosed as e:
                self.reply(423, {"error": str(e), "gate": app.gate.view()})
            except (ValueError, KeyError, TypeError) as e:
                self.reply(400, {"error": str(e)})
            except Exception as e:  # noqa: BLE001
                traceback.print_exc()
                self.reply(500, {"error": f"{type(e).__name__}: {e}"})

        def do_GET(self):
            self.serve(get, lambda: {k: v[0] for k, v in parse_qs(urlsplit(self.path).query).items()})

        def do_POST(self):
            size = min(int(self.headers.get("Content-Length") or 0), 1_000_000)
            self.serve(post, lambda: json.loads(self.rfile.read(size) or b"{}"))

        def log_message(self, *_): pass

    return H


def main():
    server = ThreadingHTTPServer(("127.0.0.1", PORT), None)   # taking the port first guarantees a single instance
    db = VAR / "jostar.sqlite3"
    if not db.is_file():
        from build_db import build
        print("building the initial database:", build(db), flush=True)
    app = App(Store(db))
    server.RequestHandlerClass = handler(app)
    app.start()
    print(f"engine ready on 127.0.0.1:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        app.stop.set(); app.engine.stop.set()


if __name__ == "__main__":
    main()

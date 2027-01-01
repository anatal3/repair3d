"""Local JSON API, 127.0.0.1 only. The web interface is its only client.

Two checks keep other web pages out: the Host header must be a loopback name
(stops DNS rebinding) and every request needs the X-Peyda header, which a page
from another origin cannot send without a pre-flight that is never approved.
"""
from __future__ import annotations

import json
import re
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlsplit

from .db import GateClosed
from .engine import Engine
from .search import search, site_view, tags_of
from .text import fts_exact

GATE_FA = {
    "international": "اینترنت بین‌الملل وصل است؛ در این حالت چیزی ثبت نمی‌شود",
    "offline": "شبکه‌ی داخلی هم پاسخ نمی‌دهد؛ تا وصل شدنش چیزی ثبت نمی‌شود",
    "checking": "هنوز وضعیت شبکه روشن نشده است؛ چند ثانیه‌ی دیگر دوباره امتحان کنید",
}
STATUSES = ("working", "unknown", "unverified", "unreachable", "filtered")


class ApiError(Exception):
    def __init__(self, status: int, message: str, code: str = "error"):
        super().__init__(message)
        self.status, self.message, self.code = status, message, code


class Api:
    def __init__(self, engine: Engine):
        self.e = engine

    # -- reading ----------------------------------------------------------
    def status(self, q, body):
        return self.e.status()

    def search(self, q, body):
        term = q.get("q", "")[:200]
        result = search(self.e.db, self.e.index, term)
        result["job"] = self.e.jobs.for_term(term) if term.strip() else None
        return result

    def jobs(self, q, body):
        return {"jobs": self.e.jobs.latest()}

    def sites(self, q, body):
        db, where, args = self.e.db, [], []
        size, page = 50, max(0, int(q.get("page", 0) or 0))
        status = q.get("status", "")
        if status == "working":
            where.append("(s.status='working' OR s.forced=1)")
        elif status in STATUSES:
            where.append("s.status=? AND s.forced=0")
            args.append(status)
        if q.get("source"):
            where.append("s.source=?")
            args.append(q["source"])
        if q.get("tag"):
            where.append("s.id IN(SELECT x.site_id FROM site_tags x JOIN tags t ON t.id=x.tag_id WHERE t.name=?)")
            args.append(q["tag"])
        text = fts_exact(q.get("q", ""))
        if text:
            where.append("s.id IN(SELECT rowid FROM sites_fts WHERE sites_fts MATCH ?)")
            args.append(text)
        clause = f"WHERE {' AND '.join(where)}" if where else ""
        rows = db.all(f"SELECT s.* FROM sites s {clause} ORDER BY s.rank DESC, s.checked_at DESC, s.id LIMIT ? OFFSET ?",
                      (*args, size, page * size))
        tags = tags_of(db, "site_tags", "site_id", [r["id"] for r in rows], 6)
        return {"total": db.value(f"SELECT COUNT(*) FROM sites s {clause}", args), "page": page, "size": size,
                "sites": [site_view(r, tags[r["id"]]) for r in rows]}

    def site(self, q, body, site_id):
        db = self.e.db
        row = db.one("SELECT * FROM sites WHERE id=?", (site_id,))
        if row is None:
            raise ApiError(404, "این سایت در پایگاه نیست", "missing")
        history = db.all("SELECT * FROM check_history WHERE site_id=? ORDER BY checked_at DESC, id DESC LIMIT 20", (site_id,))
        pages = db.all("SELECT id, url, title, kind, fetched_at AS fetchedAt FROM pages WHERE site_id=? "
                       "ORDER BY depth, id LIMIT 60", (site_id,))
        return {"site": site_view(row, tags_of(db, "site_tags", "site_id", [site_id], 20)[site_id]),
                "pageCount": db.value("SELECT COUNT(*) FROM pages WHERE site_id=?", (site_id,)),
                "pages": [dict(p) for p in pages], "checking": site_id in self.e.verifier.active,
                "history": [{"id": h["id"], "status": h["status"], "slow": bool(h["slow"]), "incomplete": bool(h["incomplete"]),
                             "reason": h["reason"], "loadMs": h["load_ms"], "at": h["checked_at"], "origin": h["origin"],
                             "attempts": json.loads(h["attempts"])} for h in history]}

    def sources(self, q, body):
        rows = self.e.db.all("SELECT * FROM sources ORDER BY id DESC")
        lists = self.e.db.all("SELECT source, COUNT(*) AS n, SUM(status='working' OR forced=1) AS working "
                              "FROM sites GROUP BY source ORDER BY n DESC")
        return {"sources": [dict(r) for r in rows], "lists": [dict(r) for r in lists]}

    def overrides(self, q, body):
        rows = self.e.db.all("SELECT kind, scope, target, tag, created_at AS at FROM user_overrides ORDER BY id DESC LIMIT 500")
        return {"overrides": [dict(r) for r in rows]}

    def tags(self, q, body):
        rows = self.e.db.all("SELECT t.name, t.category, COUNT(*) AS n FROM site_tags x JOIN tags t ON t.id=x.tag_id "
                             "JOIN sites s ON s.id=x.site_id WHERE s.status IN('working','unknown') OR s.forced=1 OR s.rank>=60 "
                             "GROUP BY t.id ORDER BY n DESC LIMIT 60")
        return {"tags": [dict(r) for r in rows]}

    def connections(self, q, body):
        return self.e.connections()

    def settings(self, q, body):
        from . import config

        return {"settings": self.e.db.settings(), "defaults": config.DEFAULTS, "limits": config.LIMITS}

    # -- changing ---------------------------------------------------------
    def start_job(self, q, body):
        term = str(body.get("term", "")).strip()[:200]
        if not fts_exact(term):
            raise ApiError(400, "یک واژه بنویسید", "empty")
        return {"id": self.e.jobs.start(term)}

    def job_action(self, q, body, job_id, action):
        if self.e.db.one("SELECT 1 FROM jobs WHERE id=?", (job_id,)) is None:
            raise ApiError(404, "این جست‌وجو پیدا نشد", "missing")
        if action == "deeper":
            self.e.jobs.deeper(job_id)
        else:
            self.e.jobs.set_state(job_id, {"pause": "paused", "resume": "running", "stop": "stopped"}[action])
        return {"ok": True}

    def check_site(self, q, body, site_id):
        self._site_url(site_id)
        self._need_shutdown()
        self.e.background(self.e.verifier.check(site_id, "manual"))
        return {"started": True}

    def mark_working(self, q, body, site_id):
        self.e.index.override("mark_working", "domain", self._site_url(site_id))
        return {"ok": True}

    def unmark_working(self, q, body, site_id):
        self.e.index.unmark_working(self._site_url(site_id))
        return {"ok": True}

    def delete(self, q, body):
        self.e.index.override("delete", self._scope(body), self._url(body))
        return {"ok": True}

    def wrong_tag(self, q, body):
        tag = str(body.get("tag", "")).strip()
        if not tag:
            raise ApiError(400, "برچسب مشخص نیست", "empty")
        self.e.index.override("wrong_tag", self._scope(body), self._url(body), tag)
        return {"ok": True}

    def add_source(self, q, body):
        kind = "directory" if body.get("kind") == "directory" else "url"
        added, problems = 0, []
        for line in filter(None, (part.strip() for part in str(body.get("url", "")).splitlines()[:200])):
            try:
                self.e.add_source(line, kind)
                added += 1
            except ValueError as error:
                problems.append(f"{line}: {error}")
        if not added:
            raise ApiError(400, problems[0] if problems else "نشانی را بنویسید", "invalid")
        return {"added": added, "problems": problems}

    def reread_source(self, q, body, source_id):
        with self.e.db.write() as c:
            c.execute("UPDATE sources SET state='waiting' WHERE id=?", (source_id,))
        return {"ok": True}

    def save_settings(self, q, body):
        try:
            saved = self.e.db.save_settings(body)
        except (TypeError, ValueError):
            raise ApiError(400, "یکی از مقدارها درست نیست", "invalid") from None
        self.e.loop.call_soon_threadsafe(self.e.apply_resolvers)
        return {"settings": saved}

    # -- helpers ----------------------------------------------------------
    def _need_shutdown(self):
        if self.e.gate() != "shutdown":
            raise GateClosed(self.e.gate())

    def _site_url(self, site_id: int) -> str:
        url = self.e.db.value("SELECT url FROM sites WHERE id=?", (site_id,))
        if url is None:
            raise ApiError(404, "این سایت در پایگاه نیست", "missing")
        return url

    @staticmethod
    def _scope(body) -> str:
        return "url" if body.get("scope") == "url" else "domain"

    @staticmethod
    def _url(body) -> str:
        url = str(body.get("url", ""))
        if not url.startswith(("http://", "https://")):
            raise ApiError(400, "نشانی درست نیست", "invalid")
        return url


ROUTES = [
    ("GET", r"/status", "status"), ("GET", r"/search", "search"), ("GET", r"/jobs", "jobs"),
    ("POST", r"/jobs", "start_job"), ("POST", r"/jobs/(\d+)/(pause|resume|stop|deeper)", "job_action"),
    ("GET", r"/sites", "sites"), ("GET", r"/sites/(\d+)", "site"), ("POST", r"/sites/(\d+)/check", "check_site"),
    ("POST", r"/sites/(\d+)/mark-working", "mark_working"), ("POST", r"/sites/(\d+)/unmark-working", "unmark_working"),
    ("POST", r"/delete", "delete"), ("POST", r"/wrong-tag", "wrong_tag"),
    ("GET", r"/sources", "sources"), ("POST", r"/sources", "add_source"), ("POST", r"/sources/(\d+)/reread", "reread_source"),
    ("GET", r"/overrides", "overrides"), ("GET", r"/tags", "tags"), ("GET", r"/connections", "connections"),
    ("GET", r"/settings", "settings"), ("POST", r"/settings", "save_settings"),
]
COMPILED = [(method, re.compile(pattern + r"$"), name) for method, pattern, name in ROUTES]
LOOPBACK = {"127.0.0.1", "localhost", "[::1]"}


def make_server(engine: Engine, port: int) -> ThreadingHTTPServer:
    api = Api(engine)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args) -> None:
            pass

        def do_GET(self) -> None:
            self._handle("GET")

        def do_POST(self) -> None:
            self._handle("POST")

        def _handle(self, method: str) -> None:
            length = int(self.headers.get("Content-Length") or 0)
            raw = self.rfile.read(min(length, 1 << 20)) if length else b""
            try:
                self._send(200, self._answer(method, raw))
            except GateClosed as closed:
                self._send(423, {"error": GATE_FA.get(str(closed), "ثبت ممکن نیست"), "code": "gate", "state": str(closed)})
            except ApiError as error:
                self._send(error.status, {"error": error.message, "code": error.code})
            except Exception:
                traceback.print_exc()
                self._send(500, {"error": "خطای داخلی موتور؛ جزئیات در engine.log است", "code": "crash"})

        def _answer(self, method: str, raw: bytes):
            if (self.headers.get("Host") or "").rsplit(":", 1)[0] not in LOOPBACK or not self.headers.get("X-Peyda"):
                raise ApiError(403, "forbidden", "forbidden")
            parts = urlsplit(self.path)
            query = {k: v[0] for k, v in parse_qs(parts.query).items()}
            try:
                body = json.loads(raw) if raw else {}
            except ValueError:
                raise ApiError(400, "bad json", "invalid") from None
            for wanted, pattern, name in COMPILED:
                match = pattern.match(unquote(parts.path))
                if match and wanted == method:
                    args = [int(g) if g.isdigit() else g for g in match.groups()]
                    try:
                        return getattr(api, name)(query, body, *args)
                    finally:
                        engine.db.close()  # one connection per request thread
            raise ApiError(404, "not found", "missing")

        def _send(self, status: int, payload: dict) -> None:
            data = json.dumps(payload, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    return server

"""JSON API on a private Unix socket (never on a network port).

Standard library only: the web interface is the single client, so a framework
would add packages to the offline bundle without adding anything useful.
"""

from __future__ import annotations

import asyncio
import json
import os
import re
import socketserver
import sqlite3
from http.server import BaseHTTPRequestHandler
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, urlsplit

from . import __version__
from .engine import Engine
from .netstate import NotInShutdown
from .store import STATUSES, tag_key
from .text import Term
from .tools import ToolMissing

BLOCKED = {
    "international": "اینترنت بین‌الملل وصل است؛ در این حالت هیچ چیزی ثبت نمی‌شود.",
    "checking": "هنوز در حال تشخیص وضعیت اینترنت هستیم؛ تا آن زمان چیزی ثبت نمی‌شود.",
    "offline": "شبکهٔ داخلی هم پاسخ نمی‌دهد؛ اتصال مودم یا وای‌فای را بررسی کنید.",
}


class Refused(Exception):
    def __init__(self, status: int, message: str) -> None:
        super().__init__(message)
        self.status = status


class Api:
    def __init__(self, engine: Engine) -> None:
        self.engine = engine
        self.routes: list[tuple[str, re.Pattern[str], Callable[..., Any]]] = [
            ("GET", re.compile(r"^/status$"), self.status),
            ("GET", re.compile(r"^/search$"), self.search),
            ("POST", re.compile(r"^/search$"), self.start),
            ("POST", re.compile(r"^/search/(\d+)/(pause|resume|stop)$"), self.control),
            ("GET", re.compile(r"^/searches$"), self.searches),
            ("GET", re.compile(r"^/sites$"), self.sites),
            ("GET", re.compile(r"^/sites/(\d+)$"), self.site),
            ("POST", re.compile(r"^/sites/(\d+)/check$"), self.check),
            ("GET", re.compile(r"^/pages/(\d+)$"), self.page),
            ("GET", re.compile(r"^/overrides$"), self.overrides),
            ("POST", re.compile(r"^/overrides$"), self.override),
            ("POST", re.compile(r"^/overrides/(\d+)/undo$"), self.undo),
            ("GET", re.compile(r"^/sources$"), self.sources),
            ("POST", re.compile(r"^/sources$"), self.add_sources),
            ("GET", re.compile(r"^/settings$"), self.settings),
            ("POST", re.compile(r"^/settings$"), self.save_settings),
            ("POST", re.compile(r"^/net/check$"), self.net_check),
            ("GET", re.compile(r"^/connections$"), self.connections),
        ]

    def handle(self, method: str, path: str, query: dict[str, str], body: dict[str, Any]) -> tuple[int, Any]:
        for verb, pattern, action in self.routes:
            match = pattern.match(path)
            if verb == method and match:
                try:
                    return 200, action(*match.groups(), query=query, body=body)
                except Refused as error:
                    return error.status, {"error": str(error)}
                except NotInShutdown as error:
                    return 409, {"error": BLOCKED.get(str(error), "اکنون ممکن نیست"), "state": str(error)}
                except ToolMissing as error:
                    return 503, {"error": f"ابزار {error} نصب نیست"}
                except sqlite3.OperationalError as error:
                    if "readonly" in str(error) or "read-only" in str(error):
                        return 409, {"error": BLOCKED["international"], "state": "international"}
                    raise
                except ValueError as error:
                    return 400, {"error": str(error)}
        return 404, {"error": "not found"}

    def _run(self, job: Any, timeout: float = 20) -> Any:
        assert self.engine.loop
        return asyncio.run_coroutine_threadsafe(job, self.engine.loop).result(timeout)

    # -- reading -----------------------------------------------------------

    def status(self, **_: Any) -> dict[str, Any]:
        engine, store = self.engine, self.engine.store
        counts = {name: 0 for name in STATUSES}
        for row in store.all("SELECT status, COUNT(*) AS n FROM sites GROUP BY status"):
            counts[row["status"]] = row["n"]
        servers, refused = engine.resolver_report()
        return {
            "version": __version__, "phase": engine.phase, "problem": engine.problem, "net": engine.net.view(),
            "counts": counts, "pages": store.value("SELECT COUNT(*) FROM pages"),
            "waiting_full": store.value("SELECT COUNT(*) FROM sites WHERE stage=1"),
            "terms": len(engine.tagger), "activity": engine.activity if engine.net.active else "",
            "background": engine.settings["background"],
            "tools": {**engine.tools.available(), "browser": engine.browser.available},
            "browser_sandbox": engine.browser.sandboxed,
            "resolvers": servers, "refused_resolvers": refused,
            "search": engine.search.view() if engine.search else None,
        }

    def search(self, query: dict[str, str], **_: Any) -> dict[str, Any]:
        """Instant answer from what has already been read."""
        term, tag = Term(query.get("q", "")), query.get("tag", "").lstrip("#")
        store = self.engine.store
        results = store.search(term, tag=tag) if term or tag else []
        shown = {row["site_id"] for row in results}
        sites = store.match_sites(term, 80) if term else []
        if tag and not term:
            sites = store.match_sites(Term(tag.replace("_", " ")), 80)
        live = self.engine.search
        same = live is not None and bool(term) and live.term.key == term.key
        last = None
        if term and not same:
            last = store.one("SELECT * FROM searches WHERE key=? ORDER BY id DESC LIMIT 1", (term.key,))
        return {
            "term": term.raw, "tag": tag, "results": results,
            "sites": [row for row in sites if row["id"] not in shown and row["status"] in ("working", "unknown")],
            "candidates": [row for row in sites if row["status"] == "unverified"][:30],
            "unread": store.unread(term) if term else [],
            "scanned": store.value("SELECT COUNT(*) FROM pages"),
            "scanned_sites": store.value("SELECT COUNT(DISTINCT site_id) FROM pages"),
            "live": live.view() if same and live else None,
            "last": {
                "id": last["id"], "state": last["state"], "message": last["message"], "limits": json.loads(last["limits"]),
                "stats": json.loads(last["stats"]), "updated_at": last["updated_at"],
            } if last else None,
            "manual": self.engine.manual,
        }

    def searches(self, **_: Any) -> list[dict[str, Any]]:
        rows = self.engine.store.all(
            "SELECT id, term, state, stats, message, updated_at FROM searches ORDER BY id DESC LIMIT 12")
        for row in rows:
            row["stats"] = json.loads(row["stats"])
        return rows

    def sites(self, query: dict[str, str], **_: Any) -> dict[str, Any]:
        store = self.engine.store
        where, args = ["1=1"], []
        if query.get("status") in STATUSES:
            where.append("s.status=?")
            args.append(query["status"])
        if query.get("q"):
            text = query["q"].strip().lower()
            where.append("(s.host LIKE ? OR s.title LIKE ? OR s.note LIKE ?)")
            args += [f"%{text}%"] * 3
        if query.get("tag"):
            where.append("s.id IN (SELECT site_id FROM tags WHERE key=? AND page_id=0)")
            args.append(tag_key(query["tag"]))
        if query.get("source"):
            where.append("(',' || s.sources || ',') LIKE ?")
            args.append(f"%,{query['source']},%")
        clause = " AND ".join(where)
        size, page = 40, max(1, int(query.get("page", "1") or 1))
        total = store.value(f"SELECT COUNT(*) FROM sites s WHERE {clause}", args)
        rows = store.all(
            f"SELECT s.*, (SELECT COUNT(*) FROM pages p WHERE p.site_id=s.id) AS pages FROM sites s WHERE {clause} "
            "ORDER BY s.last_check IS NULL, s.priority DESC, s.last_check DESC, s.id LIMIT ? OFFSET ?",
            (*args, size, (page - 1) * size),
        )
        for row in rows:
            row["tags"] = store.tags_of(row["id"])
        tags = store.all("SELECT tag, COUNT(*) AS n FROM tags WHERE page_id=0 GROUP BY tag ORDER BY n DESC LIMIT 40")
        return {"total": total, "page": page, "size": size, "rows": rows, "tags": tags, "manual": self.engine.manual}

    def site(self, site_id: str, **_: Any) -> dict[str, Any]:
        store = self.engine.store
        row = store.one("SELECT * FROM sites WHERE id=?", (int(site_id),))
        if row is None:
            raise Refused(404, "این سایت در پایگاه نیست")
        history = store.all("SELECT * FROM check_history WHERE site_id=? ORDER BY at DESC, id DESC LIMIT 20", (row["id"],))
        for item in history:
            item["detail"] = json.loads(item["detail"] or "{}")
        pages = store.all(
            "SELECT id, url, title, depth, words, fetched_at FROM pages WHERE site_id=? ORDER BY depth, id LIMIT 60",
            (row["id"],))
        return {"site": {**row, "tags": store.tags_of(row["id"])}, "history": history, "pages": pages,
                "manual": self.engine.manual.get(row["id"])}

    def page(self, page_id: str, **_: Any) -> dict[str, Any]:
        row = self.engine.store.saved_page(int(page_id))
        if row is None:
            raise Refused(404, "این صفحه ذخیره نشده است")
        return row

    def overrides(self, **_: Any) -> list[dict[str, Any]]:
        return self.engine.store.all("SELECT * FROM user_overrides ORDER BY id DESC LIMIT 500")

    def sources(self, **_: Any) -> dict[str, Any]:
        store = self.engine.store
        lists = store.all(
            "SELECT CASE WHEN instr(sources,',')>0 THEN substr(sources,1,instr(sources,',')-1) ELSE sources END AS name, "
            "COUNT(*) AS n, SUM(status='working') AS working FROM sites GROUP BY name ORDER BY n DESC LIMIT 40")
        return {"rows": store.all("SELECT * FROM sources ORDER BY origin='user' DESC, id DESC LIMIT 200"), "lists": lists}

    def settings(self, **_: Any) -> dict[str, Any]:
        servers, refused = self.engine.resolver_report()
        return {"settings": self.engine.settings, "active_resolvers": servers, "refused_resolvers": refused}

    def connections(self, **_: Any) -> dict[str, Any]:
        store = self.engine.store
        return {
            "groups": store.all(
                "SELECT tool, purpose, zone, COUNT(DISTINCT host) AS hosts, SUM(count) AS n, SUM(ok) AS ok, "
                "MAX(last_at) AS last_at FROM connections GROUP BY tool, purpose, zone ORDER BY n DESC"),
            "recent": store.all(
                "SELECT tool, purpose, host, ip, zone, SUM(count) AS n, SUM(ok) AS ok, MAX(last_at) AS last_at "
                "FROM connections GROUP BY tool, purpose, host, ip ORDER BY last_at DESC LIMIT 150"),
            "net": self.engine.net.view(),
        }

    # -- changing ----------------------------------------------------------

    def start(self, body: dict[str, Any], **_: Any) -> dict[str, Any]:
        limits = body.get("limits") if isinstance(body.get("limits"), dict) else None
        return {"id": self._run(self.engine.start_search(str(body.get("term", "")), limits))}

    def control(self, search_id: str, action: str, body: dict[str, Any], **_: Any) -> dict[str, Any]:
        engine = self.engine
        if action == "resume":
            if isinstance(body.get("limits"), dict):
                engine.writable()
                row = engine.store.one("SELECT limits FROM searches WHERE id=?", (int(search_id),))
                if row:
                    from .engine import RANGES

                    merged = json.loads(row["limits"])
                    for key, value in body["limits"].items():
                        if key in merged:
                            merged[key] = max(RANGES[key][0], min(RANGES[key][1], int(value)))
                    with engine.store.write() as db:
                        db.execute("UPDATE searches SET limits=? WHERE id=?", (json.dumps(merged), int(search_id)))
            return {"id": self._run(engine.start_search("", resume=int(search_id)))}
        self._run(engine.stop_search("paused" if action == "pause" else "stopped"))
        return {"ok": True}

    def check(self, site_id: str, **_: Any) -> dict[str, Any]:
        engine = self.engine
        engine.net.require()
        if engine.manual.get(int(site_id), {}).get("running"):
            return {"ok": True}
        assert engine.loop
        engine.manual[int(site_id)] = {"running": True, "step": "در صف", "result": ""}
        asyncio.run_coroutine_threadsafe(engine.check_now(int(site_id)), engine.loop)
        return {"ok": True}

    def override(self, body: dict[str, Any], **_: Any) -> dict[str, Any]:
        self.engine.writable()
        kind, scope = str(body.get("kind")), str(body.get("scope"))
        if kind not in ("delete", "wrong_tag", "working") or scope not in ("url", "domain"):
            raise ValueError("درخواست نامعتبر است")
        self.engine.store.override(kind, scope, str(body.get("target", "")), str(body.get("tag", "")))
        return {"ok": True}

    def undo(self, override_id: str, **_: Any) -> dict[str, Any]:
        self.engine.writable()
        self.engine.store.drop_override(int(override_id))
        return {"ok": True}

    def add_sources(self, body: dict[str, Any], **_: Any) -> dict[str, Any]:
        self.engine.writable()
        kind = "directory" if body.get("kind") == "directory" else "site"
        return self.engine.add_sources(str(body.get("text", ""))[:200_000], kind)

    def save_settings(self, body: dict[str, Any], **_: Any) -> dict[str, Any]:
        self.engine.change_settings(body)
        return self.settings()

    def net_check(self, **_: Any) -> dict[str, Any]:
        self._run(self.engine.net.check(), 40)
        return self.engine.net.view()


def serve(engine: Engine, socket_path: Path) -> socketserver.BaseServer:
    api = Api(engine)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def _reply(self) -> None:
            parts = urlsplit(self.path)
            query = {key: values[-1] for key, values in parse_qs(parts.query).items()}
            body: dict[str, Any] = {}
            length = int(self.headers.get("Content-Length") or 0)
            if length:
                try:
                    loaded = json.loads(self.rfile.read(min(length, 2_000_000)))
                    body = loaded if isinstance(loaded, dict) else {}
                except ValueError:
                    body = {}
            try:
                status, value = api.handle(self.command, parts.path, query, body)
            except Exception as error:  # noqa: BLE001 - reported, not hidden
                print("api:", self.path, type(error).__name__, error, flush=True)
                status, value = 500, {"error": f"خطای داخلی موتور: {type(error).__name__}"}
            data = json.dumps(value, ensure_ascii=False).encode("utf8", "replace")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        do_GET = do_POST = _reply

        def address_string(self) -> str:
            return "local"

        def log_message(self, *_: Any) -> None:
            return

    class Server(socketserver.ThreadingMixIn, socketserver.UnixStreamServer):
        daemon_threads = True

    socket_path.parent.mkdir(parents=True, exist_ok=True)
    socket_path.unlink(missing_ok=True)
    previous = os.umask(0o177)
    try:
        return Server(str(socket_path), Handler)
    finally:
        os.umask(previous)

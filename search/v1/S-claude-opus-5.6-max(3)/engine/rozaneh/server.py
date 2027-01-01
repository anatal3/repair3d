"""Local JSON API. Bound to 127.0.0.1 and protected by a token.

The token matters: pages you open from the results run in the same browser, and
without it any of them could send commands to this port.
"""

from __future__ import annotations

import asyncio
import hmac
import json
import re
import secrets
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from . import config, search
from .db import RecordingBlocked
from .guard import Blocked

BLOCKED_TEXT = {
    "international": "اینترنت بین‌الملل وصل است. روزنه در این حالت چیزی ثبت نمی‌کند.",
    "no_network": "لپ‌تاپ به شبکه‌ی داخلی هم وصل نیست. تا وصل نشود چیزی ثبت نمی‌شود.",
    "checking": "روزنه هنوز وضعیت اتصال را بررسی می‌کند. چند ثانیه‌ی دیگر دوباره امتحان کنید.",
}


def token_for(data_dir: Path) -> str:
    path = Path(data_dir) / "engine.token"
    if path.exists():
        return path.read_text(encoding="ascii").strip()
    path.parent.mkdir(parents=True, exist_ok=True)
    token = secrets.token_urlsafe(32)
    path.touch(mode=0o600)
    path.write_text(token, encoding="ascii")
    return token


class Api:
    def __init__(self, engine, loop: asyncio.AbstractEventLoop):
        self.engine = engine
        self.loop = loop

    def _run(self, coroutine, timeout: float = 60):
        return asyncio.run_coroutine_threadsafe(coroutine, self.loop).result(timeout)

    def _background(self, coroutine) -> None:
        future = asyncio.run_coroutine_threadsafe(coroutine, self.loop)

        def report(done):
            error = done.exception()
            if error and not isinstance(error, (Blocked, RecordingBlocked)):
                self.engine.note_error("task", error)

        future.add_done_callback(report)

    def _writable(self) -> None:
        if not self.engine.store.writable:
            raise RecordingBlocked()

    def get(self, path: str, query: dict) -> dict:
        engine, first = self.engine, lambda key, default="": query.get(key, [default])[0]
        if path == "/health":
            return {"ok": True, "state": engine.guard.state}
        if path == "/status":
            return engine.status()
        if path == "/search":
            return engine.search(first("q")[:300])
        if path == "/jobs":
            rows = engine.store.all("SELECT * FROM jobs ORDER BY id DESC LIMIT 30")
            return {"jobs": [engine.crawler.describe(r) for r in rows]}
        if path == "/sites":
            return search.list_sites(engine, status=first("status"), query=first("q")[:200],
                                     offset=max(0, int(first("offset", "0"))))
        if path == "/sources":
            return {"sources": [dict(r) for r in engine.store.all(
                "SELECT * FROM sources ORDER BY added_at DESC LIMIT 100")]}
        if path == "/settings":
            return {"values": engine.settings, "extra_dns": engine.extra_dns,
                    "ranges": {k: list(v[1:]) for k, v in config.SETTINGS.items()},
                    "defaults": {k: v[0] for k, v in config.SETTINGS.items()}}
        if path == "/outgoing":
            return engine.outgoing()
        if path == "/report":
            file = config.REPORT_DIR / "acceptance.json"
            return {"acceptance": json.loads(file.read_text(encoding="utf-8")) if file.exists() else None,
                    "blocked_hosts": len(engine.egress.blocked), "anchors": engine.guard.anchors}
        if match := re.fullmatch(r"/jobs/(\d+)", path):
            row = engine.store.one("SELECT * FROM jobs WHERE id=?", (int(match[1]),))
            if row is None:
                raise KeyError(path)
            return engine.crawler.describe(row)
        if match := re.fullmatch(r"/sites/(\d+)", path):
            return search.site_detail(engine, int(match[1]))
        if match := re.fullmatch(r"/pages/(\d+)", path):
            return search.saved_page(engine, int(match[1]))
        raise KeyError(path)

    def post(self, path: str, body: dict) -> dict:
        engine = self.engine
        if path == "/guard/check":
            self._run(engine.guard.probe(), 90)
            return engine.guard.snapshot()
        self._writable()  # everything below records something
        if path == "/jobs":
            return {"id": self._run(self._call(engine.crawler.create, str(body.get("term", ""))[:300]))}
        if match := re.fullmatch(r"/jobs/(\d+)/(pause|resume|stop)", path):
            self._run(self._call(engine.crawler.control, int(match[1]), match[2]))
            return {"ok": True}
        if match := re.fullmatch(r"/sites/(\d+)/check", path):
            self._background(engine.verifier.check_now(int(match[1])))
            return {"ok": True}
        if match := re.fullmatch(r"/sites/(\d+)/working", path):
            engine.indexer.mark_working(int(match[1]), bool(body.get("value", True)))
            return {"ok": True}
        if path == "/sources":
            directory = bool(body.get("directory"))
            result = engine.add_sources([str(u) for u in body.get("urls", [])][:500], directory)
            if directory:
                for url in result["added"]:
                    self._background(engine.read_directory(url))
            return result
        if path == "/delete":
            scope, target = self._target(body)
            engine.indexer.delete(scope, target)
            return {"ok": True}
        if path == "/wrong-tag":
            scope, target = self._target(body)
            tag = str(body.get("tag", "")).strip()
            if not tag:
                raise ValueError("برچسب مشخص نیست")
            engine.indexer.wrong_tag(scope, target, tag)
            return {"ok": True}
        if path == "/settings":
            return {"values": engine.set_settings(body)}
        raise KeyError(path)

    @staticmethod
    async def _call(function, *args):
        return function(*args)

    @staticmethod
    def _target(body: dict) -> tuple[str, str]:
        scope, target = body.get("scope"), str(body.get("target", "")).strip()
        if scope not in ("url", "domain") or not target:
            raise ValueError("نشانی مشخص نیست")
        return scope, target


def make_server(engine, loop, port: int, token: str) -> ThreadingHTTPServer:
    api = Api(engine, loop)

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def _send(self, code: int, payload: dict) -> None:
            data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
            self.send_response(code)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def _handle(self, action) -> None:
            given = self.headers.get("X-Rozaneh-Token", "")
            if not hmac.compare_digest(given.encode(), token.encode()):
                self._send(403, {"error": "forbidden"})
                return
            try:
                self._send(200, action())
            except (RecordingBlocked, Blocked):
                state = engine.guard.state
                self._send(409, {"error": "recording_blocked", "state": state,
                                 "message": BLOCKED_TEXT.get(state, BLOCKED_TEXT["checking"])})
            except KeyError:
                self._send(404, {"error": "not_found", "message": "پیدا نشد"})
            except ValueError as exc:
                self._send(400, {"error": "bad_request", "message": str(exc)})
            except BrokenPipeError:
                pass
            except Exception as exc:  # noqa: BLE001
                engine.note_error("api", exc)
                self._send(500, {"error": "internal", "message": "خطای داخلی موتور. جزئیات در صفحه‌ی گزارش است."})

        def do_GET(self):
            parts = urlsplit(self.path)
            self._handle(lambda: api.get(parts.path, parse_qs(parts.query)))

        def do_POST(self):
            size = min(int(self.headers.get("Content-Length") or 0), 1_000_000)
            raw = self.rfile.read(size)

            def action():
                body = json.loads(raw or b"{}")
                if not isinstance(body, dict):
                    raise ValueError("ورودی نامعتبر است")
                return api.post(urlsplit(self.path).path, body)

            self._handle(action)

    server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    server.daemon_threads = True
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server

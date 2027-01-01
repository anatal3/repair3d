#!/usr/bin/env python3
"""Shared black-box local mock server for evaluating all 15 implementations.

Runs strictly on 127.0.0.1 (never touches external network).
Covers:
  - /healthy            -> Working
  - /slow               -> Working (slow)
  - /incomplete         -> Working (incomplete: broken CSS/JS/img)
  - /captcha            -> Unknown (CAPTCHA / anti-bot)
  - /forbidden          -> Unknown (HTTP 403)
  - /filtered           -> Filtered (HTTP 200 + iframe 10.10.34.254 + Persian text)
  - /filtered-iframe    -> Filtered (HTTP 200 + iframe 10.10.34.1 only)
  - /chain/0 .. /chain/4/pytorch-wheels -> exact depth-4 discovery + loop trap
  - /crawl-slow/0..9    -> slow multi-page chain for pause/resume test
  - /persian            -> Persian ی/ک and half-space (ZWNJ) test page
  - closed port         -> Unreachable (connection refused)
  - hang port           -> Unreachable (accepts TCP, never answers)
"""
from __future__ import annotations

import json
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any
from urllib.parse import parse_qs, urlsplit


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class MockState:
    def __init__(self, slow_delay: float = 3.5, crawl_step_delay: float = 0.35) -> None:
        self.slow_delay = slow_delay
        self.crawl_step_delay = crawl_step_delay
        self.lock = threading.Lock()
        self.requests: list[dict[str, Any]] = []
        self.counts: dict[str, int] = {}

    def record(self, path: str, method: str = "GET", status: int = 200) -> None:
        with self.lock:
            self.requests.append({"ts": time.time(), "method": method, "path": path, "status": status})
            self.counts[path] = self.counts.get(path, 0) + 1

    def reset_counts(self) -> None:
        with self.lock:
            self.requests.clear()
            self.counts.clear()

    def total_hits(self, prefix: str | None = None) -> int:
        with self.lock:
            if not prefix:
                return len(self.requests)
            return sum(1 for r in self.requests if r["path"].startswith(prefix))


def _html(title: str, body: str, head_extra: str = "") -> bytes:
    doc = (
        f'<!doctype html><html lang="fa" dir="rtl"><head>'
        f'<meta charset="utf-8"><title>{title}</title>{head_extra}</head>'
        f'<body>{body}</body></html>'
    )
    return doc.encode("utf-8")


def make_handler(state: MockState):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, format: str, *args: Any) -> None:
            return

        def _send(self, code: int, body: bytes, ctype: str = "text/html; charset=utf-8") -> None:
            state.record(urlsplit(self.path).path, self.command, code)
            try:
                self.send_response(code)
                self.send_header("Content-Type", ctype)
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Connection", "close")
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

        def do_HEAD(self) -> None:
            self.do_GET()

        def do_GET(self) -> None:
            parsed = urlsplit(self.path)
            path = parsed.path

            if path in ("/", "/healthy"):
                body = _html(
                    "سایت سالم نمونه",
                    "<h1>پایگاه دانش برنامه‌نویسی پایتون و فناوری</h1>"
                    "<p>این یک صفحه کاملاً سالم است که اطلاعات آموزشی در زمینه یادگیری ماشین و شبکه ارائه می‌دهد. "
                    "محتوای این صفحه شامل مقالات فارسی و انگلیسی برای آزمایش موتور جست‌وجوی داخلی است.</p>"
                    '<a href="/about">درباره ما</a> <a href="/persian">صفحه فارسی</a> <a href="/chain/0">آرشیو</a>',
                )
                return self._send(200, body)

            if path == "/about":
                return self._send(
                    200,
                    _html("درباره پایگاه", "<p>صفحه درباره ما با متن کافی برای نمایه سازی و برچسب زدن علمی و آموزشی.</p>"),
                )

            if path == "/slow":
                time.sleep(state.slow_delay)
                body = _html(
                    "صفحه کند",
                    "<h1>صفحه بسیار کند ولی در دسترس</h1>"
                    "<p>این صفحه با تأخیر زیاد پاسخ می‌دهد اما محتوای اصلی آن سالم است و نباید مرده گزارش شود.</p>",
                )
                return self._send(200, body)

            if path == "/incomplete":
                body = _html(
                    "صفحه ناقص",
                    "<h1>مستندات فنی با فایل‌های جانبی خراب</h1>"
                    "<p>این صفحه شامل تصاویر و استایل‌های از دست رفته است ولی متن اصلی کامل و خوانا می‌باشد. "
                    "هدف از این صفحه این است که موتور تایید آن را Working با برچسب incomplete تشخیص دهد.</p>"
                    '<img src="/assets/missing.png" alt="missing">'
                    '<img src="/assets/broken2.jpg" alt="broken">'
                    '<script src="/assets/dead.js"></script>',
                    head_extra='<link rel="stylesheet" href="/assets/broken.css">',
                )
                return self._send(200, body)

            if path.startswith("/assets/"):
                return self._send(500, b"asset error", "text/plain")

            if path == "/captcha":
                body = _html(
                    "Verify you are human",
                    "<h1>تأیید امنیتی - کپچا</h1>"
                    "<p>Please complete the CAPTCHA to continue. لطفاً تیک من ربات نیستم را بزنید.</p>"
                    '<div class="g-recaptcha" data-sitekey="mock"></div>'
                    '<form action="/captcha"><input name="cf-turnstile-response"><button>Submit</button></form>',
                )
                return self._send(200, body)

            if path == "/forbidden":
                body = _html("403 Forbidden", "<h1>403 Forbidden</h1><p>Access denied to this resource.</p>")
                return self._send(403, body)

            if path == "/filtered":
                body = _html(
                    "پیوندها",
                    "<h1>مشترک گرامی دسترسی به این سایت امکان پذیر نمی باشد</h1>"
                    "<p>بر اساس مصوبه کارگروه تعیین مصادیق محتوای مجرمانه دسترسی مسدود است.</p>"
                    '<iframe src="http://10.10.34.254/" width="100%" height="600"></iframe>',
                )
                return self._send(200, body)

            if path == "/filtered-iframe":
                body = _html(
                    "Welcome",
                    '<html><body><iframe src="http://10.10.34.1/blocked" frameborder="0"></iframe></body></html>',
                )
                return self._send(200, body)

            if path == "/persian":
                body = _html(
                    "صفحه آزمایش نرمال‌سازی فارسی",
                    "<h1>یادگیری ماشین و برنامه‌نویسی پایتون</h1>"
                    "<p>این صفحه درباره کیفیت کتاب، هوش مصنوعی، یادگیری عمیق، دانشگاه تهران و مهندسی نرم‌افزار است.</p>"
                    "<p>عبارت کلیدی نیم‌فاصله: کتاب‌خانه و دانش‌آموز و نرم‌افزار.</p>",
                )
                return self._send(200, body)

            # 4-link-deep pytorch discovery chain with loop traps
            if path == "/chain/0":
                return self._send(
                    200,
                    _html(
                        "مخزن اصلی بسته‌ها",
                        "<h1>مخزن داخلی نرم‌افزار</h1><p>صفحه ورودی مخزن، بدون نام کتابخانه هدف.</p>"
                        '<a href="/chain/1">بخش اول: زبان‌ها</a> '
                        '<a href="/chain/0">بازگشت</a> '
                        '<a href="/chain/loop?ref=0">مسیر تکراری</a>',
                    ),
                )
            if path == "/chain/1":
                return self._send(
                    200,
                    _html(
                        "زبان‌ها",
                        "<h1>بخش زبان‌های برنامه‌نویسی</h1><p>فهرست زبان‌ها و ابزارها.</p>"
                        '<a href="/chain/2">پایتون</a> <a href="/chain/0">صفحه اصلی</a>',
                    ),
                )
            if path == "/chain/2":
                return self._send(
                    200,
                    _html(
                        "بخش پایتون",
                        "<h1>مخزن بسته‌های پایتون</h1><p>شامل شاخه‌های مختلف علمی.</p>"
                        '<a href="/chain/3">بسته‌های یادگیری</a> <a href="/chain/1">بالا</a>',
                    ),
                )
            if path == "/chain/3":
                return self._send(
                    200,
                    _html(
                        "بسته‌های یادگیری",
                        "<h1>شاخه یادگیری</h1><p>برای دریافت بسته‌های علمی وارد زیرشاخه شوید.</p>"
                        '<a href="/chain/4/pytorch-wheels">فهرست بسته‌های هدف</a> <a href="/chain/2">بالا</a>',
                    ),
                )
            if path == "/chain/4/pytorch-wheels":
                return self._send(
                    200,
                    _html(
                        "Index of /pytorch",
                        "<h1>pytorch wheels mirror</h1>"
                        "<p>Local mirror directory containing pytorch 2.5.1 packages for Ubuntu Linux. "
                        "بسته‌های pytorch برای یادگیری عمیق و هوش مصنوعی در این مسیر دقیق قرار دارند.</p>"
                        '<a href="/chain/3">بالا</a>',
                    ),
                )
            if path == "/chain/loop":
                qs = parse_qs(parsed.query)
                nxt = int(qs.get("ref", ["0"])[0]) + 1
                return self._send(
                    200,
                    _html("loop", f'<p>تله چرخه</p><a href="/chain/loop?ref={nxt}">ادامه</a> <a href="/chain/0">خانه</a>'),
                )

            # Slow multi-page chain for pause/resume testing
            if path.startswith("/crawl-slow/"):
                try:
                    idx = int(path.rsplit("/", 1)[1])
                except ValueError:
                    idx = 0
                time.sleep(state.crawl_step_delay)
                nxt_link = f'<a href="/crawl-slow/{idx + 1}">صفحه {idx + 1}</a>' if idx < 9 else ""
                marker = " targettoken_resume" if idx == 9 else ""
                return self._send(
                    200,
                    _html(
                        f"صفحه کند زنجیره {idx}",
                        f"<h1>مرحله {idx}</h1><p>محتوای آزمایش توقف و ادامه خزش.{marker}</p>{nxt_link}",
                    ),
                )

            if path == "/_stats":
                return self._send(
                    200,
                    json.dumps({"total": len(state.requests), "counts": state.counts}).encode("utf-8"),
                    "application/json",
                )

            return self._send(404, b"not found", "text/plain")

    return Handler


class HangServer:
    """TCP server that accepts connections and never sends any bytes."""

    def __init__(self) -> None:
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        self.sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        self.sock.bind(("127.0.0.1", 0))
        self.sock.listen(16)
        self.port = int(self.sock.getsockname()[1])
        self._stop = threading.Event()
        self._clients: list[socket.socket] = []
        self._thread = threading.Thread(target=self._loop, daemon=True)

    def start(self) -> None:
        self._thread.start()

    def _loop(self) -> None:
        self.sock.settimeout(0.2)
        while not self._stop.is_set():
            try:
                conn, _ = self.sock.accept()
                self._clients.append(conn)
            except socket.timeout:
                continue
            except OSError:
                break

    def stop(self) -> None:
        self._stop.set()
        for c in self._clients:
            try:
                c.close()
            except OSError:
                pass
        try:
            self.sock.close()
        except OSError:
            pass


class MockEnv:
    def __init__(self, slow_delay: float = 3.5, crawl_step_delay: float = 0.35) -> None:
        self.state = MockState(slow_delay=slow_delay, crawl_step_delay=crawl_step_delay)
        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(self.state))
        self.port = int(self.httpd.server_address[1])
        self.base_url = f"http://127.0.0.1:{self.port}"
        self.closed_port = _free_port()
        self.hang = HangServer()
        self._http_thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)

    def __enter__(self) -> "MockEnv":
        self._http_thread.start()
        self.hang.start()
        return self

    def __exit__(self, *args: Any) -> None:
        self.httpd.shutdown()
        self.httpd.server_close()
        self.hang.stop()


if __name__ == "__main__":
    with MockEnv() as env:
        print(json.dumps({
            "base_url": env.base_url,
            "closed_port": env.closed_port,
            "hang_port": env.hang.port,
        }), flush=True)
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            pass

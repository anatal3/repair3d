#!/usr/bin/env python3
"""Shared black-box mock sites (stdlib only). Lives OUTSIDE every implementation.

Every scenario is a separate loopback IP so that implementations that key sites
by host see separate sites. Nothing listens on 127.0.0.17 (=> connection refused
=> "Unreachable").

  healthy    http://127.0.0.11/            -> Working
  slow       http://127.0.0.12/            -> Working (+slow)   (MOCK_SLOW_SECONDS, default 12)
  broken     http://127.0.0.13/            -> Working (+incomplete) css=404 js=500 img=refused
  captcha    http://127.0.0.14/            -> Unknown (HTTP 200 challenge page)
  forbidden  http://127.0.0.15/            -> Unknown (HTTP 403)
  filtered   http://127.0.0.16/            -> Filtered (HTTP 200 + iframe to 10.10.34.36)
  dead       http://127.0.0.17/            -> Unreachable (no listener)
  error503   http://127.0.0.19/            -> Unknown (HTTP 503)
  deep       http://127.0.0.20/            -> "pytorch" only at /mirror/pypi/simple/pkg-0042/ (4 links deep)
  persian    http://127.0.0.21/            -> Persian text with ZWNJ / ی / ک
  bertina    http://127.0.0.30/search?q=   -> mock of search.bertina.ir result page

All requests are appended to MOCK_LOG as JSON lines.
"""
import json
import os
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

PORT = int(os.environ.get("MOCK_PORT", "80"))
LOG = os.environ.get("MOCK_LOG", "/tmp/mock_requests.jsonl")
SLOW = float(os.environ.get("MOCK_SLOW_SECONDS", "12"))
PREFIX = os.environ.get("MOCK_PREFIX", "127.0.0.")       # fakenet.py sets 5.160.77.
USE_NAMES = os.environ.get("MOCK_USE_NAMES") == "1"      # *.mocknet.ir names served by the fake DNS
SITES = {PREFIX + str(o): n for o, n in {
    11: "healthy", 12: "slow", 13: "broken", 14: "captcha", 15: "forbidden", 16: "filtered",
    19: "error503", 20: "deep", 21: "persian", 22: "big", 30: "bertina"}.items()}
if USE_NAMES:
    SITES["10.10.34.35"] = "filterhost"                  # national filtering host (DNS-level filtering)
BLOCKED = "blockedcdn.mocknet.ir" if USE_NAMES else "127.0.0.99"
BIG_PAGES = 400
TARGET_PATH = "/mirror/pypi/simple/pkg-0042/"
_lock = threading.Lock()

FILLER_FA = ("این صفحه بخشی از یک وب‌گاه آزمایشی داخلی است. در این وب‌گاه اطلاعات عمومی دربارهٔ "
             "خدمات میزبانی، مخزن نرم‌افزار، اخبار فناوری و راهنمای نصب بسته‌ها ارائه شده است. "
             "محتوا فقط برای آزمون خودکار ساخته شده و هیچ دادهٔ واقعی در آن نیست. ") * 4
FILLER_EN = ("This local mirror serves public packages, documentation and release notes "
             "for Linux distributions such as Ubuntu and Debian. ") * 3


def page(title, body, extra_head=""):
    return (f"<!doctype html><html lang=\"fa\" dir=\"rtl\"><head><meta charset=\"utf-8\">"
            f"<title>{title}</title>{extra_head}</head><body><h1>{title}</h1>{body}</body></html>")


def links(pairs):
    return "<ul>" + "".join(f'<li><a href="{h}">{t}</a></li>' for h, t in pairs) + "</ul>"


def leaf(title):
    return page(title, f"<p>{FILLER_FA}</p><p>{FILLER_EN}</p>")


DEEP = {
    "/": page("مخزن نرم‌افزار آزمایشی", f"<p>{FILLER_FA}</p>" + links([
        ("/mirror/", "آینه‌ها"), ("/news/", "اخبار"), ("/contact/", "تماس"), ("/a", "حلقه الف")])),
    "/mirror/": page("فهرست آینه‌ها", f"<p>{FILLER_EN}</p>" + links([
        ("/mirror/pypi/", "pypi"), ("/mirror/ubuntu/", "ubuntu"), ("/", "خانه")])),
    "/mirror/pypi/": page("آینهٔ پایتون", f"<p>{FILLER_FA}</p>" + links([
        ("/mirror/pypi/simple/", "simple"), ("/mirror/pypi/stats/", "آمار"), ("/mirror/", "بالا")])),
    "/mirror/pypi/simple/": page("Simple index", "<p>فهرست پوشه‌ها</p>" + links([
        ("/mirror/pypi/simple/pkg-0041/", "pkg-0041/"), (TARGET_PATH, "pkg-0042/"),
        ("/mirror/pypi/simple/pkg-0043/", "pkg-0043/"), ("/mirror/pypi/", "بالا")])),
    TARGET_PATH: page("pytorch — پوشهٔ بسته", "<p>این پوشه بستهٔ PyTorch (pytorch) را برای نصب آفلاین "
                      "نگه می‌دارد: چرخ‌های torch و torchvision.</p>" + links([
                          ("/mirror/pypi/simple/", "بالا")])),
    "/mirror/pypi/simple/pkg-0041/": leaf("numpy"),
    "/mirror/pypi/simple/pkg-0043/": leaf("requests"),
    "/mirror/pypi/stats/": leaf("آمار دانلود"),
    "/mirror/ubuntu/": leaf("ubuntu mirror"),
    "/news/": leaf("اخبار"),
    "/contact/": leaf("تماس با ما"),
    "/a": page("حلقه الف", links([("/b", "ب")])),
    "/b": page("حلقه ب", links([("/a", "الف")])),
}

PERSIAN = page("آموزش یادگیری ماشین", "<p>این صفحه دربارهٔ یادگیری ماشین و کتاب‌ها و منابع فارسی است. "
               "کاربران می‌توانند کتاب‌ها را بخوانند. کلیدواژه: شبکهٔ عصبی، کتابخانه.</p>" + f"<p>{FILLER_FA}</p>")

CAPTCHA = ("<!doctype html><html><head><meta charset=\"utf-8\"><title>Security check</title></head><body>"
           "<h1>Please complete the CAPTCHA to continue</h1>"
           "<p>برای ادامه، کد امنیتی (کپچا) را وارد کنید. ما باید مطمئن شویم شما ربات نیستید.</p>"
           "<form id=\"challenge-form\" method=\"post\" action=\"/verify\">"
           "<div class=\"g-recaptcha\" data-sitekey=\"test\"></div>"
           "<img src=\"/captcha.png\" alt=\"captcha\"><input name=\"captcha\" type=\"text\">"
           "<button type=\"submit\">Verify you are human</button></form></body></html>")

FILTERED = ("<html><head><meta http-equiv=\"Content-Type\" content=\"text/html; charset=windows-1256\">"
            "<title>10.10.34.36</title></head><body>"
            "<iframe src=\"http://10.10.34.36:80/?type=Invalid Site&policy=MainPolicy\" "
            "style=\"width: 100%; height: 100%\" scrolling=\"no\" marginwidth=\"0\" marginheight=\"0\" "
            "frameborder=\"0\" vspace=\"0\" hspace=\"0\"></iframe></body></html>")


def bertina_results():
    base = "" if PORT == 80 else f":{PORT}"
    deep, healthy = ("deep.mocknet.ir", "healthy.mocknet.ir") if USE_NAMES else (PREFIX + "20", PREFIX + "11")
    items = [(f"http://{deep}{base}/", "مخزن نرم‌افزار آزمایشی"),
             (f"http://{healthy}{base}/", "وب‌گاه سالم")]
    body = "".join(f'<article class="result"><h3><a href="{u}">{t}</a></h3>'
                   f'<a class="url_wrapper" href="{u}">{u}</a><p class="content">نتیجهٔ جستجو</p></article>'
                   for u, t in items)
    return page("نتایج", f'<div id="urls">{body}</div>')


class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.0"
    server_version = "mock"

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="text/html; charset=utf-8"):
        data = body.encode("utf-8") if isinstance(body, str) else body
        try:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if self.command != "HEAD":
                self.wfile.write(data)
        except Exception:
            pass

    def _handle(self):
        ip = self.connection.getsockname()[0]
        site = SITES.get(ip, "?")
        path = urlparse(self.path).path
        with _lock:
            with open(LOG, "a") as f:
                f.write(json.dumps({"t": round(time.time(), 3), "site": site, "method": self.command,
                                    "path": self.path, "ua": self.headers.get("User-Agent", "")}) + "\n")
        if path == "/robots.txt":
            return self._send(200, "User-agent: *\nAllow: /\n", "text/plain")
        if path == "/favicon.ico":
            return self._send(404, "")
        if site == "healthy":
            if path in ("/", "/about/"):
                return self._send(200, page("وب‌گاه سالم", f"<p>{FILLER_FA}</p><p>{FILLER_EN}</p>" + links([("/about/", "درباره")])))
            return self._send(404, "not found")
        if site == "slow":
            time.sleep(SLOW)
            return self._send(200, page("وب‌گاه بسیار کند", f"<p>{FILLER_FA}</p><p>{FILLER_EN}</p>"))
        if site == "broken":
            if path == "/":
                head = ('<link rel="stylesheet" href="/style.css"><script src="/app.js"></script>'
                        f'<link rel="stylesheet" href="http://{BLOCKED}/blocked.css">')
                return self._send(200, page("وب‌گاه با منابع خراب", f"<p>{FILLER_FA}</p><p>{FILLER_EN}</p>"
                                            f'<img src="/logo.png"><img src="http://{BLOCKED}/banner.png">', head))
            if path == "/app.js":
                return self._send(500, "boom", "text/plain")
            return self._send(404, "missing", "text/plain")
        if site == "captcha":
            return self._send(200, CAPTCHA)
        if site == "forbidden":
            return self._send(403, "<html><body><h1>403 Forbidden</h1></body></html>")
        if site == "error503":
            return self._send(503, "<html><body><h1>503 Service Unavailable</h1></body></html>")
        if site == "big":
            time.sleep(0.06)
            if path == "/":
                return self._send(200, page("وب‌گاه بزرگ", f"<p>{FILLER_FA}</p>" + links([("/n/1", "شروع")])))
            try:
                k = int(path.rsplit("/", 1)[1])
            except ValueError:
                return self._send(404, "not found")
            if not 1 <= k <= BIG_PAGES:
                return self._send(404, "not found")
            kids = [(f"/n/{c}", f"برگ {c}") for c in (2 * k, 2 * k + 1) if c <= BIG_PAGES]
            return self._send(200, page(f"برگ شماره {k}", f"<p>{FILLER_FA}</p><p>{FILLER_EN}</p>" + links(kids)))
        if site in ("filtered", "filterhost"):
            return self._send(200, FILTERED, "text/html; charset=windows-1256")
        if site == "deep":
            if path in DEEP:
                return self._send(200, DEEP[path])
            return self._send(404, "not found")
        if site == "persian":
            return self._send(200 if path == "/" else 404, PERSIAN if path == "/" else "not found")
        if site == "bertina":
            if path.startswith("/search"):
                return self._send(200, bertina_results())
            return self._send(200, page("موتور جستجوی آزمایشی", "<form action='/search'><input name='q'></form>"))
        return self._send(404, "unknown site")

    do_GET = _handle
    do_HEAD = _handle
    do_POST = _handle


def main():
    open(LOG, "a").close()
    for ip in SITES:
        srv = ThreadingHTTPServer((ip, PORT), H)
        srv.daemon_threads = True
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    print(f"mock sites up on port {PORT}; log={LOG}; slow={SLOW}s", flush=True)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        sys.exit(0)


if __name__ == "__main__":
    main()

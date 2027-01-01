#!/usr/bin/env python3
"""Shared black-box mock sites for ALL 15 implementations (stdlib only).

Routes (all on 127.0.0.1, ephemeral port):
  /healthy      -> 200, real content (Working)
  /slow         -> 200 after 3s delay (Working + slow)
  /broken       -> 200 with <img> 404 + <script> 404 (Working + incomplete)
  /captcha      -> 200 with reCAPTCHA challenge, no real content (Unknown)
  /forbidden    -> 403 (Unknown)
  /filtered     -> 200 with iframe to http://10.10.34.36 (Filtered, never Working)
  /deep1 -> /deep2 -> /deep3 -> /deep4 (pytorch on /deep4, exact URL)
  /persian-ar    -> Arabic ي/ك text (normalization target)
  /persian-half  -> half-space (ZWNJ) variants
  /bertina?q=    -> mock Bertina: returns link to /via-bertina (pytorch)
  /via-bertina   -> pytorch page reachable only via Bertina result
  /login         -> 200 with login form only (Unknown)
  /empty         -> 200 empty body (Unknown/Unreachable boundary)
  /slow-asset    -> 200 but asset host is foreign CDN (incomplete, not filtered)

No test data ever enters a real database: this server binds localhost only
and every test uses an isolated temp DB / temp dir.
"""
from __future__ import annotations
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

LONG = "متن واقعی صفحه دربارهٔ برنامه‌نویسی و هوش مصنوعی. " * 40

def page(title: str, body: str) -> bytes:
    return f"<!DOCTYPE html><html lang='fa' dir='rtl'><head><meta charset='utf-8'><title>{title}</title></head><body>{body}</body></html>".encode("utf-8")

class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):  # silence
        pass

    def _send(self, code: int, body: bytes, ctype: str = "text/html; charset=utf-8"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        u = urlparse(self.path)
        p = u.path
        q = parse_qs(u.query)
        if p == "/healthy":
            self._send(200, page("سایت سالم", f"<h1>سایت سالم</h1><p>{LONG}</p><a href='/deep1'>عمیق</a>"))
        elif p == "/slow":
            time.sleep(3)
            self._send(200, page("سایت کند", f"<h1>سایت کند</h1><p>{LONG}</p>"))
        elif p == "/broken":
            self._send(200, page("سایت ناقص", f"<h1>سایت ناقص</h1><p>{LONG}</p><img src='/missing.png'><script src='/missing.js'></script>"))
        elif p == "/captcha":
            self._send(200, page("بررسی امنیتی", "<h1>بررسی امنیتی</h1><div class='g-recaptcha'></div><p>لطفاً صبر کنید</p>"))
        elif p == "/forbidden":
            self._send(403, page("ممنوع", "<h1>403 Forbidden</h1>"))
        elif p == "/filtered":
            self._send(200, page("M1-6", '<body><iframe src="http://10.10.34.36?type=Invalid Site&policy=MainPolicy" style="width:100%;height:100%"></iframe></body>'))
        elif p == "/deep1":
            self._send(200, page("عمق ۱", "<h1>عمق ۱</h1><p>" + LONG + "</p><a href='/deep2'>بعدی</a>"))
        elif p == "/deep2":
            self._send(200, page("عمق ۲", "<h1>عمق ۲</h1><p>" + LONG + "</p><a href='/deep3'>بعدی</a>"))
        elif p == "/deep3":
            self._send(200, page("عمق ۳", "<h1>عمق ۳</h1><p>" + LONG + "</p><a href='/deep4'>بعدی</a>"))
        elif p == "/deep4":
            self._send(200, page("pytorch", "<h1>pytorch</h1><p>مخزن بستهٔ pytorch: نصب و آموزش مدل. " + LONG + "</p>"))
        elif p == "/persian-ar":
            # Arabic ي (U+064A) and ك (U+0643)
            self._send(200, page("قديمي", "<h1>سايت قديمي</h1><p>يادگيري عميق و چارچوب ها " + LONG + "</p>"))
        elif p == "/persian-half":
            self._send(200, page("نیم‌فاصله", "<h1>می‌خواهم</h1><p>چارچوب‌ها و می‌خواهم " + LONG + "</p>"))
        elif p == "/bertina":
            term = (q.get("q") or [""])[0]
            self._send(200, page("برتینا", f"<h1>نتایج برای {term}</h1><a href='/via-bertina'>نتیجهٔ برتینا</a>"))
        elif p == "/via-bertina":
            self._send(200, page("pytorch", "<h1>pytorch via bertina</h1><p>" + LONG + "</p>"))
        elif p == "/login":
            self._send(200, page("ورود", "<h1>ورود به حساب</h1><form><input type='password' name='pw'><input type='submit'></form>"))
        elif p == "/empty":
            self._send(200, b"")
        elif p == "/missing.png" or p == "/missing.js":
            self._send(404, b"not found", "text/plain")
        else:
            self._send(404, page("یافت نشد", "<h1>404</h1>"))

def serve(port: int = 0) -> ThreadingHTTPServer:
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    return srv

if __name__ == "__main__":
    import sys
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 18080
    print(f"mock on 127.0.0.1:{port}", flush=True)
    serve(port).serve_forever()

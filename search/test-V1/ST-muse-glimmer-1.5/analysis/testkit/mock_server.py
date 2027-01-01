"""Shared black-box mock sites for the shutdown-search acceptance tests.

Stdlib only. Serves on 127.0.0.1 only; no external dependency.
Routes (each on its own path so one server can play every role):
  /healthy            200 rich own content
  /slow              200 after 12 s delay (tag: slow, still Working)
  /broken-assets     200 with <img>/<script> pointing at 404 assets
  /captcha           200 CAPTCHA/anti-bot page (Unknown)
  /filtered          200 with injected iframe http://10.10.34.36/ (Filtered)
  /forbidden         403
  /empty             200 empty body
  /depth/1..4        chain; "pytorch" appears only at /depth/4/packages/pytorch/index.html
  /dead              connection accepted then closed without a response
Silent (nothing listening) is tested by pointing at a closed port.
"""
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

def page(title, body):
    return f"<html><head><title>{title}</title></head><body><h1>{title}</h1>{body}</body></html>".encode()

ROUTES = {
    "/healthy": lambda: (200, page("سالم", "<p>" + "متن مفید. " * 40 + "</p>" + "".join(f'<a href="/p{i}">لینک {i}</a>' for i in range(10)))),
    "/broken-assets": lambda: (200, page("خراب", '<img src="/missing.png"><script src="/missing.js"></script><p>' + "متن. " * 30 + "</p>")),
    "/captcha": lambda: (200, b'<html><head><title>Just a moment...</title></head><body><p>checking your browser</p><div class="g-recaptcha"></div></body></html>'),
    "/filtered": lambda: (200, b'<html><head><title>Blocked</title></head><body><iframe src="http://10.10.34.36/?type=Invalid Site"></iframe><p>short</p></body></html>'),
    "/forbidden": lambda: (403, b"<html><body><h1>Forbidden</h1></body></html>"),
    "/empty": lambda: (200, b"<html><head><title></title></head><body></body></html>"),
}
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        if self.path == "/slow":
            time.sleep(12)
            return self._send(200, page("کند", "<p>" + "متن. " * 30 + "</p>"))
        if self.path == "/dead":
            self.connection.close(); return
        if self.path.startswith("/depth/"):
            n = int(self.path.split("/")[2])
            if n < 4:
                return self._send(200, page(f"عمق {n}", f'<a href="/depth/{n+1}">next</a>'))
            return self._send(200, page("PyTorch", "<p>pytorch package folder</p>"))
        if self.path in ROUTES:
            code, body = ROUTES[self.path]()
            return self._send(code, body)
        return self._send(404, b"not found")
    def _send(self, code, body):
        self.send_response(code); self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body))); self.end_headers()
        try: self.wfile.write(body)
        except BrokenPipeError: pass
if __name__ == "__main__":
    import sys
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f"mock sites on http://127.0.0.1:{port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", port), H).serve_forever()

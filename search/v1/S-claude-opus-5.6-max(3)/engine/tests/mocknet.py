"""A small fake internet: DNS servers, web sites and a TLS server on 127.0.0.1."""

from __future__ import annotations

import socket
import ssl
import subprocess
import threading
import time
from collections import defaultdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import dns.flags
import dns.message
import dns.rcode
import dns.rrset

HTTP_PORT = 18080
TLS_PORT = 18443
FAKE_TLS_PORT = 18444
DNS_PORTS = (15353, 15354)
P = f":{HTTP_PORT}"

LONG = ("این صفحه برای آزمایش ساخته شده و متن واقعی و خواندنی دارد. " * 14).strip()


class MockDNS(threading.Thread):
    def __init__(self, port: int, records: dict[str, str]):
        super().__init__(daemon=True)
        self.records = records
        self.asked: list[str] = []
        self.socket = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.socket.bind(("127.0.0.1", port))

    def run(self) -> None:
        while True:
            try:
                data, peer = self.socket.recvfrom(4096)
                query = dns.message.from_wire(data)
            except Exception:  # noqa: BLE001
                continue
            reply = dns.message.make_response(query)
            reply.flags |= dns.flags.RA
            question = query.question[0]
            name = question.name.to_text(omit_final_dot=True).lower()
            self.asked.append(name)
            ip = self.records.get(name)
            if ip is None:
                reply.set_rcode(dns.rcode.NXDOMAIN)
            elif question.rdtype == 1:
                reply.answer.append(dns.rrset.from_text(question.name, 60, "IN", "A", ip))
            self.socket.sendto(reply.to_wire(), peer)


def page(title: str, body: str, head: str = "") -> str:
    return (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>{title}</title>{head}'
            f"</head><body>{body}</body></html>")


def links(*items: tuple[str, str]) -> str:
    return "<ul>" + "".join(f'<li><a href="{u}">{t}</a></li>' for u, t in items) + "</ul>"


class Web:
    """Sites by host name. Handlers return (status, headers, body[, delay])."""

    def __init__(self):
        self.requests: list[tuple[float, str, str, str]] = []
        self.counts: dict[tuple[str, str], int] = defaultdict(int)
        self.busy_left = 2
        self.new_text = False

    def seen(self, host: str, since: int = 0) -> list[str]:
        return [p for _, h, p, _ in self.requests[since:] if h == host]

    def answer(self, host: str, path: str, query: dict):
        name = host.split(".")[0] if host != "www.wwwonly.mock.ir" else "wwwonly"
        handler = getattr(self, f"site_{name}", None)
        if handler is None or path == "/robots.txt" and name != "robots":
            return 404, {}, "not found"
        return handler(path, query)

    # ---- verification ----

    def site_healthy(self, path, query):
        if path == "/style.css":
            return 200, {"Content-Type": "text/css"}, "body{color:#222}"
        if path == "/new":
            return 200, {}, page("خبر تازه", f"<p>{LONG}</p>")
        extra = "گیاهان دارویی و زعفران خراسان " * 6 if self.new_text else ""
        return 200, {}, page(
            "سایت سالم کشاورزی", f"<h1>کشاورزی ایران</h1><p>{LONG} زعفران زعفران زعفران {extra}</p>"
            + links(("/new", "تازه‌ها"), ("/files/setup.exe", "دانلود برنامه"),
                    (f"http://linked.mock.ir{P}/", "سایت همکار")),
            '<link rel="stylesheet" href="/style.css">'
            '<script async src="https://www.googletagmanager.com/gtm.js"></script>')

    def site_linked(self, path, query):
        return 200, {}, page("سایت همکار", f"<p>{LONG}</p>" + links((f"http://healthy.mock.ir{P}/", "سایت سالم")))

    def site_slow(self, path, query):
        return 200, {}, page("سایت خیلی کند", f"<p>{LONG}</p>"), 12

    def site_broken(self, path, query):
        if path != "/":
            return 404, {}, "gone"
        return 200, {}, page("سایت نیمه‌خراب", f'<img src="/logo.png"><p>{LONG}</p>',
                             '<link rel="stylesheet" href="/main.css"><script src="/app.js"></script>')

    def site_captcha(self, path, query):
        return 200, {}, page("بررسی امنیتی", '<p>برای ادامه نشان دهید ربات نیستید.</p>'
                             '<div class="arcaptcha" data-site-key="x"></div>')

    def site_filtered(self, path, query):
        return 200, {}, ('<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1256">'
                         '<title>M1-6</title></head><body><iframe src="http://10.10.34.36?type=Invalid Site&policy='
                         'MainPolicy" style="width: 100%; height: 100%" scrolling="no"></iframe></body></html>')

    def site_article(self, path, query):
        form = '<form><input name="msg"><div class="g-recaptcha"></div><button>ارسال</button></form>'
        return 200, {}, page("مقاله‌ای درباره‌ی فیلترینگ", f"<p>صفحه‌ی فیلترینگ روی 10.10.34.34 است. {LONG}</p>{form}"
                             + links(*((f"/n/{i}", f"نوشته {i}") for i in range(14))))

    def site_login(self, path, query):
        return 200, {}, page("ورود", '<form>نام کاربری <input name="u"> گذرواژه <input type="password" name="p"></form>')

    def site_forbidden(self, path, query):
        return 403, {}, "<h1>403 Forbidden</h1>"

    def site_error(self, path, query):
        return 500, {}, "<h1>Internal Server Error</h1>"

    def site_wwwonly(self, path, query):
        return 200, {}, page("فقط با www", f"<p>{LONG}</p>")

    def site_seconddns(self, path, query):
        return 200, {}, page("فقط در DNS دوم", f"<p>{LONG}</p>")

    def site_secure(self, path, query):
        if path == "/inner":
            return 200, {}, page("صفحه‌ی داخلی رمزدار", f"<p>گواهی این سایت منقضی شده است. {LONG}</p>")
        return 200, {}, page("فقط HTTPS با گواهی نامعتبر", f"<p>{LONG}</p>" + links(("/inner", "داخل")))

    def site_spa(self, path, query):
        if path == "/app.js":
            return 200, {"Content-Type": "text/javascript"}, (
                "document.getElementById('root').innerHTML='<h1>برنامه‌ی تک‌صفحه‌ای</h1><p>'+"
                "'محتوای ساخته‌شده با اسکریپت '.repeat(20)+'</p>'")
        return 200, {}, page("برنامه", '<noscript>You need to enable JavaScript to run this app.</noscript>'
                             '<div id="root"></div>', '<script defer src="/app.js"></script>')

    def site_old(self, path, query):
        text = ("شعر حافظ شیرازی و غزل سعدی در این سایت قدیمی است. " * 12)
        html = f'<html><head><meta charset="windows-1256"><title>سایت قدیمي</title></head><body><p>{text}</p></body></html>'
        # This encoding has no Persian ye; real sites of that era use the Arabic one.
        return 200, {"Content-Type": "text/html"}, html.replace("ی", "ي").encode("windows-1256", "replace")

    def site_dead(self, path, query):
        return 200, {}, page("دوباره روشن شد", f"<p>{LONG}</p>")

    # ---- crawling ----

    def site_deep(self, path, query):
        tree = {
            "/": ("آموزشگاه", [("/lang/", "زبان‌ها"), ("/about", "درباره")]),
            "/about": ("درباره", []),
            "/lang/": ("زبان‌ها", [("/lang/python/", "پایتون"), ("/lang/go/", "گو")]),
            "/lang/go/": ("گو", []),
            "/lang/python/": ("پایتون", [("/lang/python/packages/", "بسته‌ها")]),
            "/lang/python/packages/": ("بسته‌ها", [
                ("/lang/python/packages/p-16/", "بسته‌ی ۱۶"), ("/lang/python/packages/p-17/", "بسته‌ی ۱۷")]),
            "/lang/python/packages/p-16/": ("بسته‌ی ۱۶", []),
        }
        if path == "/lang/python/packages/p-17/":
            return 200, {}, page("بسته‌ی ۱۷", f'<h2 id="intro">معرفی</h2><p>{LONG}</p><h2 id="install">نصب</h2>'
                                 "<p>برای نصب PyTorch این دستور را اجرا کنید.</p>")
        if path in tree:
            title, items = tree[path]
            return 200, {}, page(title, f"<h1>{title}</h1><p>{LONG}</p>" + links(*items))
        return 404, {}, "not found"

    def site_repo(self, path, query):
        names = ["ansible", "numpy", "pandas", "pytorch", "scipy", "tensorflow"]
        if path == "/":
            return 200, {}, page("مخزن بسته", f"<p>مخزن داخلی. {LONG}</p>" + links(("/simple/", "simple")))
        if path == "/simple/":
            return 200, {}, page("Index of /simple/", "<h1>Index of /simple/</h1><pre>" + "".join(
                f'<a href="{n}/">{n}/</a>\n' for n in names) + '<a href="?C=N;O=D">Name</a></pre>')
        name = path.strip("/").split("/")[-1]
        if name in names:
            return 200, {}, page(f"Index of /simple/{name}/", f"<h1>Index of /simple/{name}/</h1><pre>"
                                 f'<a href="{name}-2.1-cp312.whl">{name}-2.1-cp312.whl</a></pre>')
        return 404, {}, "not found"

    def site_viabertina(self, path, query):
        if path == "/":
            return 200, {}, page("وبلاگ", f"<p>{LONG}</p>")
        return 200, {}, page("تجربه‌ی کار با پای‌تورچ", f"<p>در این نوشته PyTorch را آزمایش کردیم. {LONG}</p>")

    def site_search(self, path, query):
        """Stands in for Bertina: results are drawn by script, as on the real site."""
        target = f"http://viabertina.mock.ir{P}/post/12"
        script = ("setTimeout(()=>{document.querySelector('main').innerHTML="
                  f"'<a href=\"{target}\">تجربه‌ی کار با پای‌تورچ</a>'}},400)")
        hits = script if "pytorch" in query.get("q", [""])[0] else ""
        return 200, {}, page("جستجوی وب", f"<header><a href='/'>خانه</a></header><main></main><script>{hits}</script>")

    def site_trap(self, path, query):
        day = int(query.get("d", ["0"])[0])
        return 200, {}, page(f"تقویم روز {day}", f"<p>رویدادهای روز {day}. {LONG}</p>"
                             + links((f"/cal?d={day + 1}", "روز بعد"), (f"/a/b/a/b/{day}", "تکرار")))

    def site_directory(self, path, query):
        return 200, {}, page("فهرست سایت‌های داخلی", f"<p>{LONG}</p>" + links(
            (f"http://first.listed.ir{P}/", "سایت اول"), (f"http://second.listed.ir{P}/docs/", "مستندات سایت دوم"),
            ("https://www.instagram.com/x", "اینستاگرام"), ("/about", "درباره")))

    def site_lazy(self, path, query):
        if path == "/report":  # slower than the first timeout of a deep search
            return 200, {}, page("گزارش دیررس", f"<p>واژه‌ی دیرپیدا فقط این‌جا آمده است. {LONG}</p>"), 24
        return 200, {}, page("سایت با یک صفحه‌ی کند", f"<p>{LONG}</p>" + links(("/report", "گزارش سالانه")))

    def site_busy(self, path, query):
        if self.busy_left > 0 and path != "/":
            self.busy_left -= 1
            return 429, {"Retry-After": "10"}, "slow down"
        return 200, {}, page("سایت شلوغ", f"<p>{LONG}</p>" + links(("/inner", "صفحه‌ی داخلی")))

    def site_robots(self, path, query):
        if path == "/robots.txt":
            return 200, {"Content-Type": "text/plain"}, "User-agent: *\nDisallow: /private/\n"
        return 200, {}, page("سایت با robots", f"<p>{LONG}</p>"
                             + links(("/private/x", "بخش خصوصی"), ("/public", "بخش عمومی")))


def _handler(web: Web):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def log_message(self, *args):
            pass

        def do_GET(self):
            host = (self.headers.get("Host") or "").split(":")[0].lower()
            parts = urlsplit(self.path)
            web.requests.append((time.monotonic(), host, self.path, self.headers.get("User-Agent", "")))
            status, headers, body, *delay = web.answer(host, parts.path, parse_qs(parts.query))
            if delay:
                time.sleep(delay[0])
            data = body if isinstance(body, bytes) else body.encode("utf-8")
            try:
                self.send_response(status)
                for key, value in {"Content-Type": "text/html; charset=utf-8", **headers}.items():
                    self.send_header(key, value)
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except OSError:
                pass

    return Handler


def _certificates(folder: Path) -> None:
    def openssl(*args):
        subprocess.run(["openssl", *args], cwd=folder, check=True, capture_output=True)

    openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30", "-subj", "/CN=Rozaneh Test CA",
            "-keyout", "ca.key", "-out", "ca.crt")
    openssl("req", "-newkey", "rsa:2048", "-nodes", "-subj", "/CN=anchor.mock.test",
            "-keyout", "server.key", "-out", "server.csr")
    (folder / "san.ext").write_text("subjectAltName=DNS:anchor.mock.test")
    openssl("x509", "-req", "-in", "server.csr", "-CA", "ca.crt", "-CAkey", "ca.key", "-CAcreateserial",
            "-days", "30", "-extfile", "san.ext", "-out", "server.crt")
    openssl("req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "30", "-subj", "/CN=anchor.mock.test",
            "-addext", "subjectAltName=DNS:anchor.mock.test", "-keyout", "fake.key", "-out", "fake.crt")


def start(folder: Path) -> tuple[Web, list[MockDNS]]:
    _certificates(folder)
    web = Web()
    local = [n[5:] for n in dir(Web) if n.startswith("site_") and n not in ("site_wwwonly", "site_search")]
    records = {f"{n}.mock.ir": "127.0.0.1" for n in local}
    records |= {
        "irnic.ir": "127.0.0.1", "www.wwwonly.mock.ir": "127.0.0.1", "search.bertina-mock.ir": "127.0.0.1",
        "dnsfilter.mock.ir": "10.10.34.34", "www.dnsfilter.mock.ir": "10.10.34.34",
        "dead.mock.ir": "127.0.0.77",  # nothing listens there until the test revives it
    }
    second = dict(records)
    records.pop("seconddns.mock.ir")
    servers = [MockDNS(DNS_PORTS[0], records), MockDNS(DNS_PORTS[1], second)]
    for server in servers:
        server.start()
    plain = ThreadingHTTPServer(("127.0.0.1", HTTP_PORT), _handler(web))
    listeners = [plain]
    for port, name in ((TLS_PORT, "server"), (FAKE_TLS_PORT, "fake")):
        secure = ThreadingHTTPServer(("127.0.0.1", port), _handler(web))
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(folder / f"{name}.crt", folder / f"{name}.key")
        secure.socket = context.wrap_socket(secure.socket, server_side=True)
        listeners.append(secure)
    for listener in listeners:
        listener.daemon_threads = True
        threading.Thread(target=listener.serve_forever, daemon=True).start()
    return web, servers

"""A small fake internet on loopback: two DNS servers, one HTTP and one HTTPS server.

Every name ends in .test, a reserved suffix that cannot exist on a real network.
"""
from __future__ import annotations

import datetime
import socketserver
import ssl
import tempfile
import threading
import time
from collections import Counter
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import dns.message
import dns.rcode
import dns.rrset

LOREM = ("این یک متن فارسی برای آزمایش است و محتوای واقعی سایت را نشان می‌دهد. " * 14).strip()
SLOW_SECONDS = 24  # longer than the quick round is willing to wait
FILTER_PAGE = (
    '<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1256"><title>M1-6</title></head>'
    '<body><iframe src="http://10.10.34.34?type=Invalid Site&policy=MainPolicy " style="width: 100%; height: 100%" '
    'scrolling="no" marginwidth="0" marginheight="0" frameborder="0" vspace="0" hspace="0"></iframe></body></html>')


def page(title: str, body: str, head: str = "") -> str:
    return (f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>{title}</title>{head}</head>'
            f"<body>{body}</body></html>")


class _Dns(socketserver.BaseRequestHandler):
    def handle(self) -> None:
        data, sock = self.request
        query = dns.message.from_wire(data)
        reply = dns.message.make_response(query)
        name = query.question[0].name.to_text(omit_final_dot=True).lower()
        ip = self.server.table(name.removeprefix("www."), self.server.label)
        if ip:
            reply.answer.append(dns.rrset.from_text(query.question[0].name, 30, "IN", "A", ip))
        else:
            reply.set_rcode(dns.rcode.NXDOMAIN)
        sock.sendto(reply.to_wire(), self.client_address)


def dns_table(name: str, server: str) -> str | None:
    if name == "dnsfiltered.test":
        return "10.10.34.35"
    if name == "halffiltered.test":  # one resolver lies, the other does not
        return "10.10.34.35" if server == "a" else "127.0.0.1"
    if name == "dead.test":
        return "127.0.0.9"  # an address nothing listens on
    if name.endswith(".test") and name != "missing.test":
        return "127.0.0.1"
    return None


class MockWeb:
    def __init__(self) -> None:
        self.seen: Counter[str] = Counter()
        self.dns = []
        for label in ("a", "b"):
            server = socketserver.ThreadingUDPServer(("127.0.0.1", 0), _Dns)
            server.table, server.label, server.daemon_threads = dns_table, label, True
            self.dns.append(server)
        web = self

        class Handler(BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def log_message(self, *args) -> None:
                pass

            def do_HEAD(self) -> None:
                self.do_GET()

            def do_GET(self) -> None:
                host = (self.headers.get("Host") or "").split(":")[0].removeprefix("www.")
                web.seen[f"{host}{self.path}"] += 1
                try:
                    web.answer(self, host.removesuffix(".test"), urlsplit(self.path))
                except (BrokenPipeError, ConnectionResetError):
                    pass

        self.http = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.https = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.http.daemon_threads = self.https.daemon_threads = True
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(_expired_certificate())
        self.https.socket = context.wrap_socket(self.https.socket, server_side=True)
        for server in (*self.dns, self.http, self.https):
            threading.Thread(target=server.serve_forever, daemon=True).start()

    @property
    def resolvers(self) -> list[str]:
        return [f"127.0.0.1:{s.server_address[1]}" for s in self.dns]

    def url(self, name: str, path: str = "/", secure: bool = False) -> str:
        server = self.https if secure else self.http
        return f"{'https' if secure else 'http'}://{name}.test:{server.server_address[1]}{path}"

    def close(self) -> None:
        for server in (*self.dns, self.http, self.https):
            server.shutdown()

    # -- the sites --------------------------------------------------------
    def answer(self, h: BaseHTTPRequestHandler, site: str, url) -> None:
        path, query = url.path, parse_qs(url.query)
        if path == "/robots.txt":
            return self.send(h, 200, "User-agent: *\nDisallow: /private/\n", "text/plain")
        handler = getattr(self, f"site_{site}", None)
        if handler is None:
            return self.send(h, 200, page(site, f"<h1>{site}</h1><p>{LOREM}</p>"))
        return handler(h, path, query)

    @staticmethod
    def send(h, code: int, body: str | bytes, kind: str = "text/html; charset=utf-8", **headers) -> None:
        data = body.encode() if isinstance(body, str) else body
        h.send_response(code)
        h.send_header("Content-Type", kind)
        h.send_header("Content-Length", str(len(data)))
        for name, value in headers.items():
            h.send_header(name.replace("_", "-"), value)
        h.end_headers()
        if h.command != "HEAD":
            h.wfile.write(data)

    def site_healthy(self, h, path, query):
        if path == "/style.css":
            return self.send(h, 200, "body{color:#222}", "text/css")
        self.send(h, 200, page("سایت سالم", f'<h1>دانشگاه نمونه</h1><p>{LOREM}</p><a href="/about">درباره</a>',
                               '<link rel="stylesheet" href="/style.css">'))

    def site_slow(self, h, path, query):
        time.sleep(SLOW_SECONDS)
        data = page("سایت خیلی کند", f"<h1>کند ولی زنده</h1><p>{LOREM}</p>").encode()
        h.send_response(200)
        h.send_header("Content-Type", "text/html; charset=utf-8")
        h.send_header("Content-Length", str(len(data)))
        h.end_headers()
        step = len(data) // 4 + 1
        for start in range(0, len(data), step):  # and the body arrives in drips
            h.wfile.write(data[start:start + step])
            h.wfile.flush()
            time.sleep(0.5)

    def site_broken(self, h, path, query):
        if path != "/":
            return self.send(h, 404, "missing", "text/plain")
        self.send(h, 200, page(
            "سایت با فایل‌های شکسته", f'<h1>متن هست</h1><p>{LOREM}</p><img src="/a.png"><img src="/b.png">'
            '<img src="https://fonts.googleapis.com/x.png">',
            '<link rel="stylesheet" href="/gone.css"><script src="/gone.js"></script>'))

    def site_captcha(self, h, path, query):
        self.send(h, 200, page("بررسی امنیتی", '<form><p>برای ادامه، حروف تصویر را بنویسید</p>'
                                             '<img src="/captcha.png" alt="captcha"><input name="captcha"><button>ادامه</button></form>'))

    def site_filterpage(self, h, path, query):
        self.send(h, 200, FILTER_PAGE)

    def site_article(self, h, path, query):
        self.send(h, 200, page("مقاله درباره‌ی فیلترینگ", f"<h1>فیلترینگ چگونه کار می‌کند؟</h1><p>{LOREM}</p>"
                               '<pre>&lt;iframe src="http://10.10.34.34"&gt;</pre><p>نشانی 10.10.34.34 صفحه‌ی فیلترینگ است.</p>'))

    def site_shop(self, h, path, query):
        items = "".join(f'<li><a href="/item/{i}">کالای شماره {i}</a></li>' for i in range(20))
        self.send(h, 200, page("فروشگاه", f'<form><input name="user"><input type="password"></form><h1>فروشگاه</h1><p>{LOREM}</p>'
                                         f'<ul>{items}</ul><div class="g-recaptcha" data-sitekey="x"></div>'))

    def site_login(self, h, path, query):
        self.send(h, 200, page("ورود", '<form><input name="user"><input type="password"><button>ورود</button></form>'))

    def site_forbidden(self, h, path, query):
        self.send(h, 403, page("403", "<h1>Forbidden</h1>"))

    def site_servererror(self, h, path, query):
        self.send(h, 500, page("خطا", "<h1>Internal Server Error</h1>"))

    def site_oddstatus(self, h, path, query):  # wrong status code, complete site
        links = "".join(f'<a href="/p{i}">بخش {i}</a> ' for i in range(15))
        self.send(h, 404, page("سایت با کد اشتباه", f"<h1>همه چیز هست</h1><p>{LOREM}</p>{links}"))

    def site_expired(self, h, path, query):
        self.send(h, 200, page("گواهی منقضی", f"<h1>سایت با گواهی منقضی</h1><p>{LOREM}</p>"))

    def site_app(self, h, path, query):
        if path == "/app.js":
            return self.send(h, 200, (
                'const sites=[["http://%s/","مخزن اول"],["http://%s/","مخزن دوم"]];'
                'document.getElementById("root").innerHTML="<h1>فهرست سایت‌ها</h1><p>%s</p>"+'
                'sites.map(s=>`<a href="${s[0]}">${s[1]}</a>`).join(" ");'
                % (self.url("listed-one")[7:-1], self.url("listed-two")[7:-1], LOREM)), "text/javascript; charset=utf-8")
        self.send(h, 200, page("برنامه", '<div id="root"></div><script src="/app.js"></script>'))

    def site_directory(self, h, path, query):
        links = "".join(f'<li><a href="{self.url(f"entry{i}")}">سایت {i}</a></li>' for i in range(5))
        self.send(h, 200, page("فهرست", f"<h1>فهرست پیوندها</h1><p>{LOREM}</p><ul>{links}</ul>"))

    def site_deep(self, h, path, query):
        """pytorch sits four links below the home page, next to an endless calendar."""
        def step(title: str, *links: tuple[str, str]) -> str:
            items = "".join(f'<li><a href="{to}">{name}</a></li>' for to, name in links)
            return page(title, f"<h1>{title}</h1><p>{LOREM}</p><ul>{items}</ul>")

        pages = {
            "/": step("مخزن بسته‌ها", ("/packages/", "بسته‌ها"), ("/calendar?m=1", "تقویم"), ("/private/x", "خصوصی"), ("/about", "درباره")),
            "/packages/": step("بسته‌ها", ("/packages/science/", "علمی"), ("/packages/games/", "بازی")),
            "/packages/science/": step("علمی", ("/packages/science/learning/", "یادگیری"), ("/packages/science/maths/", "ریاضی")),
            "/packages/science/learning/": step("یادگیری", ("/packages/science/learning/frameworks/", "چارچوب‌ها")),
            "/packages/science/learning/frameworks/": page(
                "چارچوب‌ها", f'<h1>چارچوب‌ها</h1><p>{LOREM}</p><h2 id="other">بقیه</h2><p>{LOREM}</p>'
                             f'<h2 id="torch">پای‌تورچ</h2><p>نسخه‌های pytorch برای لینوکس. {LOREM}</p>'
                             '<a href="/files/pytorch-2.9.0-cp312-linux_x86_64.whl">pytorch-2.9.0.whl</a>'),
            "/packages/games/": step("بازی"), "/packages/science/maths/": step("ریاضی"), "/about": step("درباره"),
            "/private/x": step("خصوصی pytorch"),
        }
        if path == "/calendar":
            month = int(query.get("m", ["1"])[0])
            return self.send(h, 200, step(f"ماه {month}", (f"/calendar?m={month + 1}", "ماه بعد")))
        if path.endswith(".whl"):
            return self.send(h, 200, b"\0" * 5_000_000, "application/octet-stream")
        body = pages.get(path)
        return self.send(h, 200, body) if body else self.send(h, 404, page("نیست", "<p>نیست</p>"))

    def site_bertina(self, h, path, query):
        """Shell first, results in a late streamed block, the way the real page is built."""
        term = query.get("q", [""])[0]
        hit = self.url("bybertina", "/docs/install")
        self.send(h, 200, page(f"{term} - جستجوی وب", (
            '<nav><a href="/news?q=x">اخبار</a></nav><!--$?--><template id="B:1"></template><!--/$-->'
            f'<div hidden id="S:1"><a href="{hit}"><h3>راهنمای نصب {term}</h3></a></div>'
            '<script>$RC=function(){};$RC("B:1","S:1")</script>')))

    def site_bybertina(self, h, path, query):
        self.send(h, 200, page("راهنمای نصب", f"<h1>نصب گلوریتکس</h1><p>آموزش نصب glorytex روی اوبونتو. {LOREM}</p>"))

    def site_wide(self, h, path, query):
        """Many small pages, for pausing half-way."""
        n = int(path.strip("/") or 0) if path.strip("/").isdigit() else 0
        links = "".join(f'<a href="/{n * 6 + i}">برگ {n * 6 + i}</a> ' for i in range(1, 7) if n * 6 + i <= 120)
        time.sleep(0.05)
        self.send(h, 200, page(f"برگ {n}", f"<h1>برگ {n}</h1><p>شماره {n}. {LOREM}</p>{links}"))


def _expired_certificate() -> str:
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "expired.test")])
    today = datetime.datetime.now(datetime.timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(1).not_valid_before(today - datetime.timedelta(days=90))
            .not_valid_after(today - datetime.timedelta(days=5))
            .add_extension(x509.SubjectAlternativeName([x509.DNSName("expired.test")]), False)
            .sign(key, hashes.SHA256()))
    path = Path(tempfile.mkdtemp(prefix="peyda-cert-")) / "cert.pem"
    path.write_bytes(key.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                       serialization.NoEncryption()) + cert.public_bytes(serialization.Encoding.PEM))
    return str(path)

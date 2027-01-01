"""A small fake national network: DNS servers and web sites on loopback.

Used only by the acceptance tests and by the interface demo. It never touches
the real data folder: everything lives in a temporary directory.
"""

from __future__ import annotations

import http.server
import socket
import socketserver
import ssl
import struct
import subprocess
import tempfile
import threading
import time
from collections import Counter
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

FILTER_PAGE = (
    '<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1256"><title>M5-8</title></head>'
    '<body><iframe src="http://10.10.34.36?type=Invalid Site&policy=MainPolicy " style="width: 100%; height: 100%" '
    'scrolling="no" marginwidth="0" marginheight="0" frameborder="0" vspace="0" hspace="0"></iframe></body></html>'
)
FILLER = (
    "این سایت نمونه برای آزمون ساخته شده و متن آن مربوط به خود سایت است. در این صفحه مطالبی دربارهٔ آموزش، دانلود نرم‌افزار "
    "و خبرهای روز نوشته شده تا طول متن شبیه یک صفحهٔ واقعی باشد. "
)
BLACKHOLE = "10.99.0.77"  # routed to the dummy interface, where packets vanish


def html(title: str, body: str, head: str = "") -> str:
    return f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>{title}</title>{head}</head><body>{body}</body></html>'


def links(*items: tuple[str, str]) -> str:
    return "".join(f'<li><a href="{href}">{text}</a></li>' for href, text in items)


class World:
    """Every request is kept in ``seen`` so tests can prove what was not opened."""

    def __init__(self) -> None:
        self.seen: Counter[str] = Counter()
        self.agents: set[str] = set()
        self.dns_seen: Counter[str] = Counter()
        self.revived = False
        packages = [f"package-{index:06d}" for index in range(90_000)]
        packages.insert(61_000, "pytorch")
        self.simple = html("Simple index", "".join(f'<a href="/simple/{name}/">{name}</a><br>' for name in packages))

    # -- web ---------------------------------------------------------------

    def respond(self, host: str, path: str, secure: bool, send) -> None:  # type: ignore[no-untyped-def]
        name = host.removesuffix(".ir").replace(".", "_").replace("-", "_")
        page = getattr(self, f"site_{name}", None) or getattr(self, f"site_{name.removeprefix('www_')}", None)
        if page is None:
            return send(404, html("404", "<p>not found</p>"))
        return page(path, secure, send)

    def site_healthy(self, path, secure, send):
        send(200, html("سایت سالم", f"<h1>خوش آمدید</h1><p>{FILLER * 2}</p>" + links(("/about", "دربارهٔ ما"))))

    def site_slow(self, path, secure, send):
        time.sleep(7)
        send(200, html("سایت بسیار کند", f"<h1>دیر رسیدم ولی رسیدم</h1><p>{FILLER}</p>"))

    def site_broken(self, path, secure, send):
        if path != "/":
            return send(500, "boom", "text/css")
        send(200, html(
            "سایت با اجزای خراب", f"<h1>متن سالم است</h1><p>{FILLER}</p><img src='/lost.png'>",
            '<link rel="stylesheet" href="/missing.css"><script src="/missing.js"></script>'
            '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn">',
        ))

    def site_stall(self, path, secure, send):
        body = html("سایت نیمه‌کاره", f"<h1>نیمهٔ اول رسید</h1><p>{FILLER * 6}</p>").encode()
        send(200, body, stall=len(body) + 90_000)

    def site_captcha(self, path, secure, send):
        send(200, html("تأیید", '<p>لطفاً ثابت کنید ربات نیستید</p><div class="g-recaptcha" data-sitekey="x"></div>'))

    def site_challenge(self, path, secure, send):
        send(403, html("Just a moment...", '<div id="cf-chl-widget"></div><noscript>Enable JavaScript</noscript>'))

    def site_login(self, path, secure, send):
        send(200, html("ورود", '<form><input name="u"><input type="password" name="p"><button>ورود</button></form>'))

    def site_forbidden(self, path, secure, send):
        send(403, html("403", "<h1>Forbidden</h1>"))

    def site_crash(self, path, secure, send):
        send(502, html("502", "<h1>Bad Gateway</h1>"))

    def site_filtered(self, path, secure, send):
        send(200, FILTER_PAGE)

    def site_article(self, path, secure, send):
        send(200, html("مقاله", f"<h1>فیلترینگ چگونه کار می‌کند</h1><p>نشانی 10.10.34.36 صفحهٔ فیلتر است. {FILLER * 8}</p>"))

    def site_mixed(self, path, secure, send):
        send(200, html("سایت با DNS دوگانه", f"<p>{FILLER}</p>"))

    def site_www_wonly(self, path, secure, send):
        send(200, html("فقط با www", f"<p>{FILLER}</p>"))

    def site_plain(self, path, secure, send):
        if secure:
            raise ConnectionResetError
        send(200, html("فقط http", f"<p>{FILLER}</p>"))

    def site_spa(self, path, secure, send):
        if path == "/app.js":
            return send(200, f"""const inside = location.pathname === '/inside.html';
                document.getElementById('root').innerHTML = inside
                  ? '<h1>صفحهٔ درونی</h1><p>گفت‌وگو با زرافه‌شناس. {FILLER}</p>'
                  : '<h1>برنامهٔ جاوااسکریپتی</h1><p>{FILLER}</p><a href="/inside.html">درون</a>';""", "text/javascript")
        send(200, html("برنامه", '<noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div>'
                                  '<script src="/app.js"></script>'))

    def site_revive(self, path, secure, send):
        if not self.revived:
            raise ConnectionResetError
        send(200, html("سایت برگشته", f"<p>{FILLER}</p>"))

    def site_deep(self, path, secure, send):
        pages = {
            "/": html("کتابخانهٔ ابزارها", f"<p>{FILLER}</p>" + links(("/tools/", "ابزارها"), ("/news/", "خبرها"))),
            "/news/": html("خبرها", f"<p>{FILLER} خبر تازه‌ای نیست.</p>" + links(("/", "خانه"))),
            "/tools/": html("ابزارها", f"<p>{FILLER} فهرست.</p>" + links(("/tools/science/", "علمی"), ("/", "خانه"))),
            "/tools/science/": html("علمی", f"<p>{FILLER} بخش علمی.</p>" + links(("/tools/science/list.html", "فهرست کامل"))),
            "/tools/science/list.html": html("فهرست کامل", f"<p>{FILLER} همهٔ موارد.</p>" + links(("/tools/science/item-7.html", "مورد هفتم"))),
            "/tools/science/item-7.html": html("مورد هفتم", f"<p>راهنمای نصب PyTorch روی لینوکس با کارت گرافیک. {FILLER}</p>"),
        }
        send(200, pages[path]) if path in pages else send(404, html("404", "نیست"))

    def site_repo(self, path, secure, send):
        if path == "/":
            return send(200, html("میرور بسته‌ها", f"<h1>مخزن</h1><p>{FILLER}</p>" + links(("/simple/", "Simple index"), ("/files/", "فایل‌ها"))))
        if path == "/simple/":
            return send(200, self.simple)
        if path == "/simple/pytorch/":
            return send(200, html("Links for pytorch", "<h1>Links for pytorch</h1>" + links(("/files/pytorch-1.0.2.tar.gz", "pytorch-1.0.2.tar.gz"))))
        if path == "/files/":
            return send(200, html("Index of /files/", "<h1>Index of /files/</h1>" + links(("/files/numpy-2.whl", "numpy-2.whl"), ("/files/pandas-3.whl", "pandas-3.whl"))))
        if path.startswith("/simple/package-"):
            return send(200, html("Links", "<h1>Links</h1><p>یک بستهٔ معمولی</p>" + path))
        send(404, html("404", "نیست"))

    def site_loop(self, path, secure, send):
        day = int(parse_qs(urlsplit(path).query).get("day", ["0"])[0])
        send(200, html(f"تقویم روز {day}", f"<p>روز شماره {day}. {FILLER}</p>" + links((f"/?day={day + 1}", "روز بعد"), (f"/?day={day + 2}", "دو روز بعد"))))

    def site_private(self, path, secure, send):
        if path == "/robots.txt":
            return send(200, "User-agent: *\nDisallow: /hidden/\n", "text/plain")
        if path == "/":
            return send(200, html("سایت با محدودیت", f"<p>{FILLER}</p>" + links(("/hidden/secret.html", "بخش pytorch"))))
        send(200, html("پنهان", "pytorch"))

    def site_old(self, path, secure, send):
        body = ('<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1256"><title>سايت قديمي</title></head>'
                '<body><p>آموزش زبان پايتون و نصب كتاب</p><a href="/inner.html">صفحه</a></body></html>')
        if path == "/inner.html":
            body = body.replace("آموزش زبان", "درسنامه خوشنويسي")
        send(200, body.encode("cp1256", "replace"), "text/html")

    def site_directory(self, path, secure, send):
        send(200, html("فهرست سایت‌ها", f"<p>{FILLER}</p>" + links(
            ("https://healthy.ir/", "سایت سالم"), ("https://newfound.ir/", "سایت تازه"), ("https://www.google.com/", "گوگل"),
            ("https://t.me/x", "تلگرام"))))

    def site_newfound(self, path, secure, send):
        send(200, html("سایت تازه", f"<p>{FILLER}</p>"))

    def site_bertina(self, path, secure, send):
        found = links(("https://deep.ir/", "کتابخانهٔ ابزارها"), ("/go?url=https%3A%2F%2Frepo.ir%2F", "میرور"))
        send(200, html("pytorch - جستجوی وب", f"<nav><a href='/news?q=x'>اخبار</a></nav><div hidden id='S:1'>{found}</div>"))

    # -- servers -----------------------------------------------------------

    def start(self) -> list[str]:
        """Start everything; returns the addresses of the two DNS servers."""
        world = self

        class Handler(http.server.BaseHTTPRequestHandler):
            protocol_version = "HTTP/1.1"

            def do_GET(self) -> None:
                host = (self.headers.get("Host") or "").split(":")[0].lower()
                secure = isinstance(self.connection, ssl.SSLSocket)
                world.seen[f"{host}{self.path}"] += 1
                world.agents.add(self.headers.get("User-Agent") or "")

                def send(status, body, kind="text/html; charset=utf-8", stall=0):  # type: ignore[no-untyped-def]
                    data = body if isinstance(body, bytes) else body.encode()
                    self.send_response(status)
                    self.send_header("Content-Type", kind)
                    self.send_header("Content-Length", str(stall or len(data)))
                    self.end_headers()
                    self.wfile.write(data)
                    self.wfile.flush()
                    if stall:
                        time.sleep(120)

                try:
                    world.respond(host, self.path, secure, send)
                except (ConnectionResetError, BrokenPipeError):
                    self.close_connection = True

            do_HEAD = do_GET

            def log_message(self, *_: object) -> None:
                return

        class Web(socketserver.ThreadingMixIn, http.server.HTTPServer):
            daemon_threads = True
            allow_reuse_address = True
            request_queue_size = 128

            def handle_error(self, *_: object) -> None:
                return

        folder = Path(tempfile.mkdtemp(prefix="rozaneh-tls-"))
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=mock.ir",
             "-keyout", str(folder / "key.pem"), "-out", str(folder / "cert.pem")],
            check=True, capture_output=True,
        )
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(folder / "cert.pem", folder / "key.pem")
        for port in (80, 443):
            server = Web(("127.0.0.1", port), Handler)
            if port == 443:
                server.socket = context.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
            threading.Thread(target=server.serve_forever, daemon=True).start()
        addresses = []
        for number, address in enumerate(("127.0.0.1", "127.0.0.2")):
            self._dns(address, number)
            addresses.append(address)
        return addresses

    def resolve(self, name: str, server: int) -> str:
        """Empty string: the name does not exist."""
        name = name.lower().rstrip(".")
        base = name.removeprefix("www.")
        if name in ("nodns.ir", "www.nodns.ir", "wonly.ir"):
            return ""
        if base == "dnsfiltered.ir":
            return "10.10.34.36"
        if base == "mixed.ir" and server == 1:
            return "10.10.34.35"
        if base == "dead.ir":
            return BLACKHOLE
        known = base.removesuffix(".ir").replace("-", "_")
        if name.endswith(".ir") and (hasattr(self, f"site_{known}") or name == "www.wonly.ir"):
            return "127.0.0.1"
        return ""

    def _dns(self, address: str, number: int) -> None:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.bind((address, 53))

        def loop() -> None:
            while True:
                data, peer = sock.recvfrom(4096)
                try:
                    labels, offset = [], 12
                    while data[offset]:
                        size = data[offset]
                        labels.append(data[offset + 1 : offset + 1 + size].decode())
                        offset += size + 1
                    kind = struct.unpack(">H", data[offset + 1 : offset + 3])[0]
                    question = data[12 : offset + 5]
                    name = ".".join(labels)
                    self.dns_seen[name] += 1
                    ip = self.resolve(name, number)
                    answer = b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 60, 4) + socket.inet_aton(ip) if ip and kind == 1 else b""
                    flags = 0x8180 if ip else 0x8183
                    sock.sendto(data[:2] + struct.pack(">HHHHH", flags, 1, 1 if answer else 0, 0, 0) + question + answer, peer)
                except (IndexError, UnicodeDecodeError, OSError):
                    continue

        threading.Thread(target=loop, daemon=True).start()


SITES = (
    "healthy slow broken stall captcha challenge login forbidden crash filtered dnsfiltered article mixed wonly plain spa "
    "revive dead nodns deep repo loop private old"
).split()

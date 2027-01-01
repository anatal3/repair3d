"""A fake domestic network for scripts/rehearsal.sh. Runs only inside its isolated
network, where these real addresses exist on the loopback device and nowhere else.

It answers on the real resolver addresses and invents a small site for every name,
so the installed program can be run unmodified: real gate, real lists, real tools.
"""
from __future__ import annotations

import hashlib
import socketserver
import ssl
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import dns.message
import dns.rcode
import dns.rrset

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from peyda import config  # noqa: E402
from tests.mockweb import FILTER_PAGE, LOREM, _expired_certificate, page  # noqa: E402

NETWORK = "185.143.232"  # an Iranian range
ALWAYS = {h.removeprefix("www.") for h in config.DOMESTIC_PROBES}
MIRROR = "mirror.shatel.ir"  # from the Mirava list
FOREIGN = {h.removeprefix("www.") for h, _ in config.FOREIGN_PROBES}


def fate(host: str) -> str:
    """The same name always behaves the same way."""
    if host in ALWAYS or host == MIRROR:
        return "fine"
    if host in FOREIGN or host.endswith((".org", ".io")):
        return "missing"
    roll = int(hashlib.md5(host.encode()).hexdigest(), 16) % 100
    for limit, name in ((8, "missing"), (14, "filtered-dns"), (18, "filtered-page"), (24, "closed"), (30, "forbidden"),
                        (34, "captcha"), (38, "slow")):
        if roll < limit:
            return name
    return "fine"


def address(host: str) -> str | None:
    kind = fate(host)
    if kind == "missing":
        return None
    if kind == "filtered-dns":
        return "10.10.34.35"
    if kind == "closed":
        return "2.144.0.9"  # an Iranian address that does not exist in this network
    return f"{NETWORK}.{int(hashlib.md5(host.encode()).hexdigest(), 16) % 250 + 1}"


class Dns(socketserver.BaseRequestHandler):
    def handle(self) -> None:
        data, sock = self.request
        query = dns.message.from_wire(data)
        reply = dns.message.make_response(query)
        ip = address(query.question[0].name.to_text(omit_final_dot=True).lower().removeprefix("www."))
        if ip:
            reply.answer.append(dns.rrset.from_text(query.question[0].name, 60, "IN", "A", ip))
        else:
            reply.set_rcode(dns.rcode.NXDOMAIN)
        sock.sendto(reply.to_wire(), self.client_address)


def listing(title: str, names: list[str]) -> str:
    rows = "".join(f'<li><a href="{n}">{n}</a></li>' for n in names)
    return page(title, f"<h1>{title}</h1><p>{LOREM}</p><ul>{rows}</ul>")


TREE = {
    "/": listing("میرور شاتل", ["ubuntu/", "debian/", "pypi/"]),
    "/ubuntu/": listing("Index of /ubuntu", ["dists/", "pool/"]),
    "/debian/": listing("Index of /debian", ["dists/", "pool/"]),
    "/pypi/": listing("Index of /pypi", ["simple/", "packages/"]),
    "/pypi/simple/": listing("Simple index", ["numpy/", "requests/", "pytorch/", "flask/"]),
    "/pypi/simple/pytorch/": listing("Links for pytorch", ["pytorch-2.9.0-cp312-linux_x86_64.whl", "pytorch-2.8.0.tar.gz"]),
}


class Web(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *args) -> None:
        pass

    def do_GET(self) -> None:
        host = (self.headers.get("Host") or "").split(":")[0].lower().removeprefix("www.")
        path = self.path.split("?")[0]
        kind, code = fate(host), 200
        if path == "/robots.txt":
            return self.reply(200, "User-agent: *\nAllow: /\n", "text/plain")
        if kind == "slow":
            time.sleep(10)
        if kind == "filtered-page":
            body = FILTER_PAGE
        elif kind == "forbidden":
            code, body = 403, page("403", "Forbidden")
        elif kind == "captcha":
            body = page("بررسی", '<img src="/captcha.png" alt="captcha"><input name="captcha">')
        elif host == MIRROR:
            body = TREE.get(path) or listing(path, [])
        elif host == "search.bertina.ir":
            body = page("جستجوی وب", '<nav><a href="/news">اخبار</a></nav><a href="https://soft98.ir/">نتیجه</a>')
        elif path == "/":
            body = page(f"سایت {host}", f'<h1>{host}</h1><p>{LOREM}</p><a href="/about">درباره</a> <a href="/news">خبرها</a>')
        elif path in ("/about", "/news"):
            body = page(f"{path[1:]} {host}", f"<h1>{path[1:]}</h1><p>{LOREM} {host}</p>")
        else:
            code, body = 404, page("404", "نیست")
        return self.reply(code, body, "text/html; charset=utf-8")

    def reply(self, code: int, body: str, kind: str) -> None:
        data = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except (BrokenPipeError, ConnectionResetError):
            pass


class Busy(ThreadingHTTPServer):
    daemon_threads = True
    request_queue_size = 1024

    def handle_error(self, *args) -> None:
        pass


def main() -> None:
    routes = subprocess.run(["ip", "route", "show", "default"], capture_output=True, text=True).stdout.strip()
    if routes:
        sys.exit("refusing to run: this network has a way out")
    for server in config.DOMESTIC_RESOLVERS:
        dns_server = socketserver.ThreadingUDPServer((server, 53), Dns)
        dns_server.daemon_threads = True
        threading.Thread(target=dns_server.serve_forever, daemon=True).start()
    plain = Busy(("0.0.0.0", 80), Web)
    secure = Busy(("0.0.0.0", 443), Web)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(_expired_certificate())
    secure.socket = context.wrap_socket(secure.socket, server_side=True, do_handshake_on_connect=False)
    threading.Thread(target=plain.serve_forever, daemon=True).start()
    print("fake network ready", flush=True)
    secure.serve_forever()


if __name__ == "__main__":
    main()

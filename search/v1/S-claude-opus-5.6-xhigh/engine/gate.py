"""Shutdown gate: the app may record only while international connectivity is absent.

The canaries are the only foreign addresses the app ever contacts: a TLS handshake with a
verified certificate, no HTTP request, no foreign DNS. None of them is Google or a DNS/CDN service.
"""
from __future__ import annotations

import socket
import ssl
import threading
import time
from concurrent.futures import ThreadPoolExecutor

CANARIES = [
    ("www.wikipedia.org", ["185.15.59.224", "208.80.154.224"]),
    ("www.debian.org", ["130.89.148.77", "128.31.0.62"]),
    ("archive.org", ["207.241.224.2"]),
    ("home.cern", ["188.184.76.40"]),
    ("www.openbsd.org", ["199.185.178.80"]),
    ("www.postgresql.org", ["217.196.149.50", "72.32.157.230", "87.238.57.232"]),
]
# In the January 2026 shutdown a few foreign sites stayed whitelisted, so one answer alone is not "international".
NEEDED = 2
CONTROLS = ["www.digikala.com", "www.aparat.com", "divar.ir", "www.varzesh3.com", "iran.chabokan.net", "www.isna.ir"]
MAX_AGE = 120


class GateClosed(Exception):
    pass


class Gate:
    def __init__(self, net, iran, canaries=None, controls=None):
        self.net, self.iran = net, iran
        self.canaries = CANARIES if canaries is None else canaries
        self.controls = CONTROLS if controls is None else controls
        self.state, self.message, self.probes, self.checked = "checking", "در حال بررسی اتصال…", [], 0.0
        self.lock = threading.Lock()

    def handshake(self, host: str, ip: str, verify: bool, port: int = 443) -> str:
        ctx = ssl.create_default_context()
        if not verify:
            ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
        try:
            with socket.create_connection((ip, port), 7) as raw:
                raw.settimeout(7)
                with ctx.wrap_socket(raw, server_hostname=host):
                    return "ok"
        except (OSError, ssl.SSLError) as e:
            return (str(e) or type(e).__name__)[:90]

    def probe_canary(self, host: str, ips: list[str]) -> list[dict]:
        # Domestic resolvers may know a newer address than the built-in one.
        known = list(dict.fromkeys(ips + [i for i in self.net.dns.lookup(host)[0] if not i.startswith("10.") and i not in self.iran][:2]))
        return [{"role": "international", "host": host, "address": ip, "result": self.handshake(host, ip, True)} for ip in known]

    def probe_control(self, host: str) -> list[dict]:
        ips = [i for i in self.net.dns.lookup(host)[0] if i in self.iran][:2]
        if not ips:
            return [{"role": "domestic", "host": host, "address": "", "result": "no Iranian address from the resolvers"}]
        return [{"role": "domestic", "host": host, "address": ip, "result": self.handshake(host, ip, False)} for ip in ips]

    def check(self) -> dict:
        with self.lock:
            with ThreadPoolExecutor(12) as ex:
                a = [ex.submit(self.probe_canary, h, i) for h, i in self.canaries]
                b = [ex.submit(self.probe_control, h) for h in self.controls]
                foreign = [p for f in a for p in f.result()]
                home = [p for f in b for p in f.result()]
            reached = {p["host"] for p in foreign if p["result"] == "ok"}
            if len(reached) >= NEEDED:
                state, msg = "international", "اتصال بین‌المللی برقرار است. این برنامه فقط برای زمان قطعی است و اکنون چیزی ثبت نمی‌کند."
            elif any(p["result"] == "ok" for p in home):
                state, msg = "shutdown", "اینترنت بین‌المللی قطع است و شبکهٔ داخلی کار می‌کند." + (f" (فقط {next(iter(reached))} از خارج باز است؛ احتمالاً در فهرست سفید است.)" if reached else "")
            else:
                state, msg = "offline", "نه اینترنت بین‌المللی در دسترس است و نه سایت‌های داخلیِ کنترل. برای جلوگیری از «خرابِ» اشتباه، چیزی ثبت نمی‌شود."
            self.state, self.message, self.probes, self.checked = state, msg, foreign + home, time.time()
            return self.view()

    def view(self) -> dict:
        return {"state": self.state, "message": self.message, "canWrite": self.open(), "checkedAt": self.checked or None, "probes": self.probes}

    def open(self) -> bool:
        return self.state == "shutdown" and time.time() - self.checked < MAX_AGE

    def require(self):
        if not self.open():
            raise GateClosed(self.message)

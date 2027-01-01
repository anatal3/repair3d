#!/usr/bin/env python3
"""Fake "Iran during shutdown" network for the shared test kit.

Run as:  unshare -r -n -m python3 fakenet.py -- <command ...>

Inside a fresh network namespace (no route to anything real):
  * 5.160.77.0/24 addresses on lo  -> mock sites (*.mocknet.ir) and a generic domestic host (.1)
  * well-known Iranian resolver IPs on lo -> fake DNS (UDP+TCP 53), every query is logged
  * 10.10.34.35 on lo -> national filtering host (block page), name dnsfiltered.mocknet.ir points at it
  * .ir names -> 5.160.77.1 (HTTP 200 on :80, bare TCP accept on :443)
  * any other (foreign) name -> 198.51.100.7, which is unreachable, like a real shutdown
  * /etc/resolv.conf -> Iranian resolvers only
Nothing in this file is implementation specific.
"""
import json
import os
import socket
import struct
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

HERE = os.path.dirname(os.path.abspath(__file__))
PREFIX = "5.160.77."
RESOLVERS = ("178.22.122.100 185.51.200.2 78.157.42.100 78.157.42.101 217.218.127.127 217.218.155.155 "
             "10.202.10.10 10.202.10.202 10.202.10.11 10.202.10.102 185.98.113.113 185.98.114.114 "
             "45.9.252.80 45.9.253.53 185.55.226.26 185.55.225.25 5.200.200.200 87.107.110.110 "
             "87.107.110.109 5.202.100.100 2.144.0.10 172.29.0.100 172.29.2.100 127.0.0.53 127.0.0.1").split()
NAMES = {"healthy": 11, "slow": 12, "broken": 13, "captcha": 14, "forbidden": 15, "filtered": 16,
         "dead": 17, "error503": 19, "deep": 20, "persian": 21, "big": 22, "bertina": 30}
DOMESTIC_EXTRA = set(os.environ.get(
    "FAKE_DOMESTIC_NAMES", "aparat.com www.aparat.com digikala.com www.digikala.com snapp.ir").split())
DNSLOG = os.environ.get("FAKEDNS_LOG", "/tmp/fakedns.jsonl")
_lock = threading.Lock()


def sh(*a):
    return subprocess.run(a, check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode


def resolve(name):
    """-> ip, or None for NXDOMAIN"""
    name = name.rstrip(".").lower()
    if name == "search.bertina.ir":
        return PREFIX + "30"
    if name.endswith("mocknet.ir"):
        parts = name.split(".")
        label = parts[-3] if len(parts) >= 3 else ""
        if label in NAMES:
            return PREFIX + str(NAMES[label])
        if label == "dnsfiltered":
            return "10.10.34.35"
        if label == "blockedcdn":
            return PREFIX + "99"          # not on lo -> unreachable asset host
        if label == "nxdomain":
            return None
        return PREFIX + "1"
    if name.endswith(".ir") or name in DOMESTIC_EXTRA:
        return PREFIX + "1"
    return "198.51.100.7"                   # foreign: resolves, never answers


def dns_answer(data, server_ip):
    i, labels = 12, []
    while data[i]:
        n = data[i]
        labels.append(data[i + 1:i + 1 + n].decode("ascii", "replace"))
        i += 1 + n
    i += 1
    qtype, _ = struct.unpack(">HH", data[i:i + 4])
    question = data[12:i + 4]
    name = ".".join(labels)
    ip = resolve(name)
    with _lock:
        with open(DNSLOG, "a") as f:
            f.write(json.dumps({"t": round(time.time(), 3), "resolver": server_ip, "name": name,
                                "qtype": qtype, "answer": ip}) + "\n")
    if ip is None:
        return data[:2] + b"\x85\x83" + struct.pack(">HHHH", 1, 0, 0, 0) + question
    if qtype == 1:
        ans = b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 60, 4) + socket.inet_aton(ip)
        return data[:2] + b"\x85\x80" + struct.pack(">HHHH", 1, 1, 0, 0) + question + ans
    return data[:2] + b"\x85\x80" + struct.pack(">HHHH", 1, 0, 0, 0) + question


def dns_udp(ip):
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.bind((ip, 53))
    while True:
        try:
            data, addr = s.recvfrom(4096)
            s.sendto(dns_answer(data, ip), addr)
        except Exception:
            pass


def dns_tcp(ip):
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind((ip, 53))
    s.listen(16)
    while True:
        try:
            c, _ = s.accept()
            c.settimeout(3)
            raw = c.recv(4096)
            if len(raw) > 2:
                out = dns_answer(raw[2:], ip)
                c.sendall(struct.pack(">H", len(out)) + out)
            c.close()
        except Exception:
            pass


class Domestic(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        body = ("<!doctype html><html lang='fa' dir='rtl'><head><meta charset='utf-8'><title>سایت داخلی</title>"
                "</head><body><p>این یک میزبان داخلی عمومی در شبکهٔ آزمایشی است.</p></body></html>").encode()
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    do_HEAD = do_GET


def accept_and_close(ip, port):
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind((ip, port))
    s.listen(16)
    while True:
        try:
            c, _ = s.accept()
            c.close()
        except Exception:
            pass


def main():
    cmd = sys.argv[sys.argv.index("--") + 1:]
    sh("ip", "link", "set", "lo", "up")
    for ip in [PREFIX + "1", "10.10.34.35"] + [PREFIX + str(o) for o in NAMES.values()] + \
            [r for r in RESOLVERS if not r.startswith("127.")]:
        sh("ip", "addr", "add", ip + "/32", "dev", "lo")
    rc = os.path.join(os.environ.get("KIT_WORK", "/tmp"), "resolv.conf")
    with open(rc, "w") as f:
        f.write("nameserver 178.22.122.100\nnameserver 185.51.200.2\noptions timeout:2 attempts:1\n")
    mounted = sh("mount", "--bind", rc, os.path.realpath("/etc/resolv.conf"))
    for ip in RESOLVERS:
        threading.Thread(target=dns_udp, args=(ip,), daemon=True).start()
        threading.Thread(target=dns_tcp, args=(ip,), daemon=True).start()
    web = ThreadingHTTPServer((PREFIX + "1", 80), Domestic)
    threading.Thread(target=web.serve_forever, daemon=True).start()
    # domestic control host also speaks TLS (self-signed), like many real domestic sites behind odd certificates
    work = os.environ.get("KIT_WORK", "/tmp")
    crt, key = os.path.join(work, "dom.crt"), os.path.join(work, "dom.key")
    sh("openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=domestic.mocknet.ir",
       "-keyout", key, "-out", crt)
    try:
        import ssl
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(crt, key)
        tls = ThreadingHTTPServer((PREFIX + "1", 443), Domestic)
        tls.socket = ctx.wrap_socket(tls.socket, server_side=True)
        threading.Thread(target=tls.serve_forever, daemon=True).start()
    except Exception as e:  # noqa: BLE001
        print("TLS domestic host unavailable:", e, flush=True)
        threading.Thread(target=accept_and_close, args=(PREFIX + "1", 443), daemon=True).start()
    env = dict(os.environ, MOCK_PREFIX=PREFIX, MOCK_PORT="80", MOCK_USE_NAMES="1")
    mock = subprocess.Popen([sys.executable, os.path.join(HERE, "mock_sites.py")], env=env)
    time.sleep(0.8)
    print(f"fakenet ready (resolv.conf bind rc={mounted}); running: {' '.join(cmd)}", flush=True)
    try:
        code = subprocess.call(cmd)
    finally:
        mock.terminate()
    sys.exit(code)


if __name__ == "__main__":
    main()

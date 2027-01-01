#!/usr/bin/env python3
"""Leak test. Run as:  unshare -rn python3 engine/test_leaks.py
Inside an empty network namespace every IPv4 address is routed to this process, so any DNS query or
connection that the app or a bundled tool attempts is caught and compared with what is allowed."""
import json, os, socket, subprocess, sys, tempfile, threading, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
IRAN_IP, SEEN = "2.144.0.10", set()


def sh(*a): subprocess.run(a, check=True)


def dns_server():
    import dns.flags, dns.message, dns.rrset
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.setsockopt(socket.IPPROTO_IP, 8, 1); s.bind(("0.0.0.0", 53))   # IP_PKTINFO
    while True:
        data, anc, _, peer = s.recvmsg(4096, 256)
        dst = socket.inet_ntoa(anc[0][2][8:12])
        q = dns.message.from_wire(data); name = q.question[0].name.to_text(True)
        SEEN.add(("dns", dst, name))
        r = dns.message.make_response(q); r.flags |= dns.flags.RA
        if q.question[0].rdtype == 1: r.answer.append(dns.rrset.from_text(q.question[0].name, 60, "IN", "A", IRAN_IP))
        # answer from the address that was asked
        s.sendmsg([r.to_wire()], [(socket.IPPROTO_IP, 8, b"\0\0\0\0" + socket.inet_aton(dst) + b"\0\0\0\0")], 0, peer)


def tcp_server(port):
    s = socket.socket(); s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); s.bind(("0.0.0.0", port)); s.listen(64)
    while True:
        c, _ = s.accept(); SEEN.add(("tcp", c.getsockname()[0], str(port)))
        def serve(c=c):
            try:
                c.settimeout(3); c.recv(4096)
                if port == 80: c.sendall(b"HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: 70\r\nConnection: close\r\n\r\n<html><title>t</title><body>sample text <a href='/a'>a</a></body></html>"[:-1])
            except OSError: pass
            c.close()
        threading.Thread(target=serve, daemon=True).start()


def main():
    sh("ip", "link", "set", "lo", "up"); sh("ip", "route", "add", "local", "0.0.0.0/0", "dev", "lo")
    threading.Thread(target=dns_server, daemon=True).start()
    for p in (80, 443, 853, 5353, 8080): threading.Thread(target=tcp_server, args=(p,), daemon=True).start()
    time.sleep(.5)
    socket.socket(socket.AF_INET, socket.SOCK_DGRAM).sendto(bytes.fromhex("000101000001000000000000") + b"\x05probe\x04test\0\0\1\0\1", ("203.0.113.9", 53)); time.sleep(.3)
    assert ("dns", "203.0.113.9", "probe.test") in SEEN, "the trap itself does not work"
    SEEN.clear()

    from config import active_resolvers
    from daemon import App
    from gate import CANARIES
    from store import Store
    from tagger import Tagger
    tmp = Path(tempfile.mkdtemp()); store = Store(tmp / "x.sqlite3"); app = App(store, tagger=Tagger())
    store.save_settings({"resolvers": "178.22.122.100,185.51.200.2", "timeout": 10})
    allowed_dns = set(active_resolvers(store.settings())); steps = {}

    def step(name, fn, extra=frozenset()):
        SEEN.clear(); fn(); time.sleep(1)
        bad = sorted(x for x in SEEN if not ((x[0] == "dns" and x[1] in allowed_dns) or (x[0] == "tcp" and (x[1] == IRAN_IP or x[1] in extra))))
        steps[name] = {"contacted": sorted({f"{k} {d}" for k, d, _ in SEEN}), "unexpected": [" ".join(x) for x in bad]}

    step("dnsx", lambda: app.net.dnsx(["a.example.ir", "b.example.ir"]))
    step("httpx", lambda: app.net.pd_httpx(["http://a.example.ir/", "https://a.example.ir/"], 5))
    step("python-httpx", lambda: app.net.fetch("http://a.example.ir/", 5))
    step("chromium", lambda: app.net.browser.render("http://a.example.ir/", 10))
    step("gate", app.gate.check, {ip for _, ips in CANARIES for ip in ips})
    steps["chromium"]["sandbox"], steps["chromium"]["error"] = app.net.browser.sandbox, app.net.browser.error
    SEEN.clear()
    suite = subprocess.run([sys.executable, str(Path(__file__).with_name("test_acceptance.py"))], env={**os.environ, "JOSTAR_NO_REPORT": "1"}, capture_output=True, text=True)
    steps["whole acceptance suite"] = {"result": suite.stdout.strip().splitlines()[-1:], "contacted": sorted({f"{k} {d}" for k, d, _ in SEEN if d != "127.0.0.1"}), "unexpected": sorted({" ".join(x) for x in SEEN if x[1] != "127.0.0.1"})}
    ok = not any(s["unexpected"] for s in steps.values())
    Path(__file__).resolve().parent.parent.joinpath("docs/leak-report.json").write_text(json.dumps({"ok": ok, "finishedAt": time.time(), "steps": steps, "note": "ports watched: UDP 53; TCP 80, 443, 853, 5353, 8080; IPv4"}, indent=1, ensure_ascii=False))
    print(json.dumps({"ok": ok, "steps": steps}, indent=1, ensure_ascii=False)); sys.stdout.flush(); os._exit(0 if ok else 1)


main()

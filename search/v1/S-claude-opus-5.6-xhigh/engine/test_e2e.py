#!/usr/bin/env python3
"""End-to-end test of an installed bundle in a simulated shutdown.
  unshare -rn python3 engine/test_e2e.py /path/to/unpacked/jostar
The namespace has no network. Every address is answered by this process: Iranian ones as mock sites,
foreign ones without a valid certificate, which is how the gate recognises a shutdown."""
import json, os, re, signal, socket, ssl, subprocess, sys, tempfile, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(sys.argv[1]).resolve(); SHOTS = Path("/tmp/shots"); SHOTS.mkdir(exist_ok=True)
SEEN, IRAN, out = set(), "2.144.0.10", {}
TEXT = "<p>" + "این متن نمونهٔ یک سایت داخلی است و دربارهٔ آموزش برنامه نویسی پایتون نوشته شده است. " * 12 + "</p>"
env = {"HOME": tempfile.mkdtemp(), "PATH": "/usr/bin:/bin", "LANG": "C.UTF-8"}


class Web(BaseHTTPRequestHandler):
    def do_GET(self):
        host = self.headers.get("Host", "").split(":")[0].removeprefix("www."); path = self.path.split("?")[0]; code = 200
        body = f"<title>{host}</title>{TEXT}<a href='/about'>درباره</a><a href='https://linked-{len(host)}.ir/'>پیوند</a>"
        if path == "/robots.txt": code, body = 404, ""
        elif host == "search.bertina.ir": body = "<title>برتینا</title><p>نتایج برای pytorch</p><a href='https://repo.iut.ac.ir/'>مخزن</a>"
        elif host == "repo.iut.ac.ir":
            tree = {"/": "pypi/", "/pypi/": "simple/", "/pypi/simple/": "pytorch/"}
            body = f"<title>Index of {path}</title><h1>Index of {path}</h1>" + (f"<a href='{tree[path]}'>{tree[path]}</a>" if path in tree else "<a href='/files/torch-2.9.0-cp312-linux_x86_64.whl'>torch-2.9.0-cp312-linux_x86_64.whl</a><p>PyTorch wheels</p>")
        elif host == "divar.ir": body = "<title>Just a moment</title><div class='g-recaptcha'></div>captcha"
        elif host == "snapp.ir": body = "<iframe src='http://10.10.34.34/'></iframe>"
        raw = f"<html><body>{body}</body></html>".encode()
        try:
            self.send_response(code); self.send_header("Content-Type", "text/html; charset=utf-8"); self.send_header("Content-Length", str(len(raw))); self.end_headers(); self.wfile.write(raw)
        except OSError: pass
    def log_message(self, *_): pass


class Server(ThreadingHTTPServer):
    request_queue_size = 256
    def finish_request(self, request, client):
        SEEN.add(("tcp", request.getsockname()[0], self.server_port))
        try:
            request.settimeout(20)
            if self.server_port == 443: request.do_handshake()
            super().finish_request(request, client)
        except OSError: pass
    def handle_error(self, *_): pass


def dns_loop():
    import dns.flags, dns.message, dns.rcode, dns.rrset
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM); s.setsockopt(socket.IPPROTO_IP, 8, 1); s.bind(("0.0.0.0", 53))
    while True:
        data, anc, _, peer = s.recvmsg(4096, 256); dst = socket.inet_ntoa(anc[0][2][8:12])
        q = dns.message.from_wire(data); name = q.question[0].name.to_text(True).lower(); SEEN.add(("dns", dst, 53))
        r = dns.message.make_response(q); r.flags |= dns.flags.RA
        if name.endswith(".org") and not name.startswith("linked"): r.set_rcode(dns.rcode.SERVFAIL)
        elif sum(name.removeprefix("www.").encode()) % 5 == 0 and "bertina" not in name and "repo.iut" not in name and name.removeprefix("www.") not in ("divar.ir", "snapp.ir", "digikala.com", "aparat.com"): r.set_rcode(dns.rcode.NXDOMAIN)
        elif q.question[0].rdtype == 1: r.answer.append(dns.rrset.from_text(q.question[0].name, 60, "IN", "A", IRAN))
        s.sendmsg([r.to_wire()], [(socket.IPPROTO_IP, 8, b"\0" * 4 + socket.inet_aton(dst) + b"\0" * 4)], 0, peer)


def ui():
    from playwright.sync_api import sync_playwright
    exe = next((ROOT / "offline_bundle/browser").glob("*/chrome-linux/headless_shell")); chrome_env = {**env, "LD_LIBRARY_PATH": str(ROOT / "offline_bundle/browser/libs")}
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=str(exe), env=chrome_env); ctx = b.new_context(viewport={"width": 1200, "height": 900}, locale="fa-IR"); page = ctx.new_page()
        logs = []; page.on("console", lambda m: logs.append(m.text) if m.type == "error" else None); page.on("pageerror", lambda e: logs.append(str(e)))
        foreign = []; page.on("request", lambda r: foreign.append(r.url) if not r.url.startswith(("http://127.0.0.1:3000", "data:", "blob:")) else None)
        page.goto("http://127.0.0.1:3000"); page.get_by_text("آماده:").wait_for(timeout=60000)
        t = time.time(); page.get_by_label("عبارت جستجو").fill("pytorch"); page.get_by_role("button", name="جستجو", exact=True).last.click()
        link = page.locator("a[href='https://repo.iut.ac.ir/pypi/simple/pytorch/']").first; link.wait_for(timeout=120000); out["pytorch found after (s)"] = round(time.time() - t, 1)
        page.screenshot(path=SHOTS / "1-search.png", full_page=True)
        page.reload(); page.get_by_text("آماده:").wait_for(); page.get_by_label("عبارت جستجو").fill("pytorch"); t = time.time(); page.get_by_role("button", name="جستجو", exact=True).last.click(); link.wait_for(); out["second search (s)"] = round(time.time() - t, 2)
        page.get_by_role("button", name="سایت‌ها").click()
        for host, want in (("divar.ir", "نامشخص"), ("snapp.ir", "فیلترشده"), ("digikala.com", "فعال")):
            page.get_by_label("جستجو در نام سایت‌ها").fill(host); row = page.locator("main li").filter(has=page.locator(".url", has_text=re.compile(f"^{re.escape(host)}$"))).first
            row.wait_for(); row.get_by_role("button", name="بررسی اکنون").click(); row.get_by_text(want, exact=True).first.wait_for(timeout=90000); out[host] = want
        row.get_by_role("button", name="سابقه").click(); page.wait_for_timeout(800); page.screenshot(path=SHOTS / "2-site.png", full_page=True)
        row.get_by_role("button", name="حذف", exact=True).click(); row.get_by_role("button", name="حذف همیشگی").click(); row.wait_for(state="detached"); out["deleted from UI"] = True
        page.get_by_label("جستجو در نام سایت‌ها").fill(""); page.wait_for_timeout(1200); page.screenshot(path=SHOTS / "3-sites.png")
        for n, name in ((4, "خزش‌ها"), (5, "گزارش"), (6, "تنظیمات")):
            page.get_by_role("button", name=name, exact=True).click(); page.wait_for_timeout(1500); page.screenshot(path=SHOTS / f"{n}.png", full_page=n != 5)
        page.set_viewport_size({"width": 390, "height": 800}); page.get_by_role("button", name="جستجو", exact=True).first.click(); page.wait_for_timeout(500); page.screenshot(path=SHOTS / "7-mobile.png")
        out["sideways scroll on phone width"] = page.evaluate("document.documentElement.scrollWidth > innerWidth")
        out["browser console errors"], out["foreign requests from the page"] = logs[:5], foreign[:5]
        b.close()


def main():
    subprocess.run("ip link set lo up; ip route add local 0.0.0.0/0 dev lo", shell=True, check=True)
    t = time.time(); r = subprocess.run(["./install.sh"], cwd=ROOT, env=env, capture_output=True, text=True); print(r.stdout[-900:], r.stderr[-900:]); out["install"] = {"ok": r.returncode == 0, "seconds": round(time.time() - t, 1)}
    if r.returncode: return
    sys.path.insert(0, str(ROOT / "var/python")); sys.path.insert(0, str(ROOT / "engine"))
    threading.Thread(target=dns_loop, daemon=True).start()
    d = tempfile.mkdtemp(); subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "2", "-subj", "/CN=mock", "-keyout", d + "/k", "-out", d + "/c"], check=True, capture_output=True)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); ctx.load_cert_chain(d + "/c", d + "/k")
    for port in (80, 443):
        s = Server(("0.0.0.0", port), Web)
        if port == 443: s.socket = ctx.wrap_socket(s.socket, server_side=True, do_handshake_on_connect=False)
        threading.Thread(target=s.serve_forever, daemon=True).start()
    app = subprocess.Popen(["./start.sh"], cwd=ROOT, env=env, stdout=open("/tmp/p/start.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
    try:
        for _ in range(60):
            try: socket.create_connection(("127.0.0.1", 3000), 1).close(); break
            except OSError: time.sleep(1)
        listen = subprocess.run(["ss", "-ltnH"], capture_output=True, text=True).stdout; out["app ports"] = sorted(l.split()[3] for l in listen.splitlines() if l.split()[3].rsplit(":", 1)[1] in ("3000", "8799"))
        try: ui()
        except Exception as e: out["UI FAILED"] = str(e)[:900]
        time.sleep(20)
        import sqlite3
        c = sqlite3.connect(ROOT / "var/jostar.sqlite3"); out["statuses"] = dict(c.execute("select status,count(*) from sites group by 1")); out["pages"] = c.execute("select count(*) from pages").fetchone()[0]
        out["job"] = c.execute("select query,status,fetched,reused,failed,found,note from jobs").fetchall(); out["digikala.com in results after delete"] = json.loads(__import__("urllib.request").request.urlopen("http://127.0.0.1:3000/api/engine/sites?q=digikala.com").read())["total"] - c.execute("select count(*) from sites where host like '%digikala.com%' and host<>'digikala.com'").fetchone()[0]; out["tags sample"] = c.execute("select tag,count(*) from tags group by 1 order by 2 desc limit 8").fetchall()
        out["unreachable sample"] = c.execute("select host,reason from sites where status='unreachable' limit 2").fetchall()
        import urllib.request
        rep = json.loads(urllib.request.urlopen("http://127.0.0.1:3000/api/engine/report").read()); out["engine errors"], out["tools"] = rep["errors"][-3:], {**rep["tools"], "sandbox": rep["browserSandbox"], "browserError": rep["browserError"]}
    finally: os.killpg(app.pid, signal.SIGTERM)
    from config import DOMESTIC_RESOLVERS
    from gate import CANARIES
    ok = {IRAN, "127.0.0.1", *(i for _, ips in CANARIES for i in ips)}
    out["unexpected connections"] = sorted(f"{k} {ip}:{p}" for k, ip, p in SEEN if not (ip in ok or (k == "dns" and ip in DOMESTIC_RESOLVERS)))


main(); print(json.dumps(out, ensure_ascii=False, indent=1)); sys.stdout.flush()
Path(__file__).resolve().parent.parent.joinpath("docs/e2e-report.json").write_text(json.dumps({"finishedAt": time.time(), **out}, ensure_ascii=False, indent=1)); os._exit(0)

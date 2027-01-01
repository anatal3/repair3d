#!/usr/bin/env python3
"""Shared mock "national network" for the black-box kit. Runs INSIDE a network namespace.

DNS on every domestic resolver address (UDP+TCP 53), web on 80/443 with a lab CA.
Every DNS query and web request is appended to $LAB_LOG/{dns,web}.jsonl.
"""
import json, os, ssl, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from socketserver import ThreadingTCPServer, ThreadingUDPServer, BaseRequestHandler
from urllib.parse import urlsplit, parse_qs, unquote
from dnslib import DNSRecord, RR, A, QTYPE, RCODE

LOG = os.environ["LAB_LOG"]; CERTS = os.environ["LAB_CERTS"]
PORTAL = "5.160.10.10"
NET = "5.160.10."
# host -> ip ; dead = route to a black hole, refused = nothing listens
SITES = {
    "salem-lab.ir": NET+"11", "kond-lab.ir": NET+"12", "naghes-lab.ir": NET+"13", "captcha-lab.ir": NET+"14",
    "mamnoo-lab.ir": NET+"15", "filter-lab.ir": NET+"16", "anbar-lab.ir": NET+"17", "farsi-lab.ir": NET+"18",
    "khabar-lab.ir": NET+"19", "onlyhttp-lab.ir": NET+"20", "badcert-lab.ir": NET+"21", "www.wwwonly-lab.ir": NET+"22",
    "splitdns-lab.ir": NET+"23", "khata-lab.ir": NET+"24", "kheylikond-lab.ir": NET+"25", "dastebandi-lab.ir": NET+"26",
    "jsapp-lab.ir": NET+"27", "maze-lab.ir": NET+"28", "halqe-lab.ir": NET+"29", "dnsfilter-lab.ir": "10.10.34.35",
    "dead-lab.ir": "5.160.99.99", "refused-lab.ir": NET+"200", "mute-lab.ir": NET+"30",
    "dakheli-lab.ir": "10.10.50.50",   # a national-network site on a private address
}
PORTALS = """www.aparat.com aparat.com www.digikala.com digikala.com www.irna.ir irna.ir www.shaparak.ir shaparak.ir divar.ir
search.bertina.ir bertina.ir irnic.ir www.irnic.ir nic.ir www.nic.ir ito.gov.ir irancell.ir www.varzesh3.com varzesh3.com
iran.chabokan.net chabokan.net radio.9craft.ir www.isna.ir isna.ir www.ict.gov.ir ict.gov.ir my.gov.ir www.leader.ir bale.ai
rubika.ir eitaa.com telewebion.com snapp.ir tic.ir www.tic.ir www.tci.ir www.ito.gov.ir dolat.ir iran.ir www.iran.ir soft98.ir
www.mci.ir mci.ir zoomit.ir www.zoomit.ir blog.ir virgool.io namasha.com www.namasha.com tabnak.ir www.tabnak.ir
mehrnews.com www.mehrnews.com farsnews.ir www.tasnimnews.com tasnimnews.com""".split()
HOSTS = {**{h: PORTAL for h in PORTALS}, **SITES}
BAD_DNS = "178.22.122.100"      # this resolver lies about splitdns-lab.ir


def log(kind, **row):
    row["t"] = round(time.time(), 2)
    with open(f"{LOG}/{kind}.jsonl", "a") as f:
        f.write(json.dumps(row, ensure_ascii=False) + "\n")


class Dns(BaseRequestHandler):
    def handle(self):
        tcp = not isinstance(self.request, tuple)
        try:
            if tcp:
                n = int.from_bytes(self.request.recv(2), "big"); data = self.request.recv(n)
            else:
                data, sock = self.request
            q = DNSRecord.parse(data)
        except Exception:
            return
        name = str(q.q.qname).rstrip(".").lower(); kind = QTYPE[q.q.qtype]
        server = self.server.server_address[0]; r = q.reply()
        ip = HOSTS.get(name) or (HOSTS.get(name[4:]) if name.startswith("www.") else None)
        if name.endswith("splitdns-lab.ir") and server == BAD_DNS:
            ip = "10.10.34.34"
        if not ip:
            r.header.rcode = RCODE.NXDOMAIN
        elif kind == "A":
            r.add_answer(RR(q.q.qname, QTYPE.A, rdata=A(ip), ttl=60))
        log("dns", server=server, name=name, type=kind)
        out = r.pack()
        if tcp:
            self.request.sendall(len(out).to_bytes(2, "big") + out)
        else:
            sock.sendto(out, self.client_address)


LOREM = "این یک متن آزمایشی دربارهٔ موضوع‌های گوناگون است. کتاب، دانشگاه، فناوری، آموزش و پژوهش در این صفحه آمده است. " * 6


def page(title, body, head=""):
    return f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>{title}</title>{head}</head><body><h1>{title}</h1>{body}</body></html>'


def links(*pairs):
    return "<ul>" + "".join(f'<li><a href="{u}">{t}</a></li>' for u, t in pairs) + "</ul>"


def answer(host, path, q):
    html = {"Content-Type": "text/html; charset=utf-8"}
    bare = host.removeprefix("www.")
    if path == "/robots.txt":
        return 404, html, "not found"
    if bare == "search.bertina.ir":
        term = (q.get("q") or [""])[0]
        log("web", bertina=term)
        out = [("https://khabar-lab.ir/", "خبرگزاری نمونه")]
        if "pytorch" in term.lower(): out.append(("https://anbar-lab.ir/", "مخزن بسته‌های نرم‌افزاری"))
        if "مل" in term: out.append(("https://farsi-lab.ir/", "درگاه فارسی"))
        return 200, html, page("برتینا - " + term, '<form action="/search"><input name="q"></form><div class="results">' +
            "".join(f'<div class="result"><h3><a href="{u}">{t}</a></h3><cite>{u}</cite><p>نتیجه برای {term}</p></div>' for u, t in out) + "</div>")
    if bare == "salem-lab.ir":
        return 200, html, page("سایت سالم", f"<p>{LOREM}</p>" + links(("/about", "درباره ما"), ("https://khabar-lab.ir/", "خبر")))
    if bare == "kond-lab.ir":
        time.sleep(14); return 200, html, page("سایت کند", f"<p>{LOREM}</p>")
    if bare == "kheylikond-lab.ir":
        time.sleep(38); return 200, html, page("سایت خیلی کند", f"<p>{LOREM}</p>")
    if bare == "naghes-lab.ir":
        if path.startswith("/static"): return 500, html, "err"
        return 200, html, page("سایت ناقص", f'<p>{LOREM}</p><img src="/static/a.png">',
            '<link rel="stylesheet" href="/static/main.css"><script src="/static/app.js"></script>'
            '<script src="https://ajax.googleapis.com/ajax/libs/jquery/3.6.0/jquery.min.js"></script>'
            '<link href="https://fonts.googleapis.com/css2?family=Vazirmatn" rel="stylesheet">')
    if bare == "captcha-lab.ir":
        return 200, html, page("بررسی امنیتی", '<form><div class="g-recaptcha" data-sitekey="x"></div><p>لطفا ثابت کنید ربات نیستید. کد امنیتی را وارد کنید (captcha)</p></form>')
    if bare == "mamnoo-lab.ir": return 403, html, page("403 Forbidden", "<p>Access denied</p>")
    if bare == "khata-lab.ir": return 502, html, page("502 Bad Gateway", "<hr>nginx")
    if bare == "filter-lab.ir":
        return 200, html, '<html><head><meta charset="utf-8"><title>M</title></head><body><iframe src="http://10.10.34.35?type=Invalid Site&policy=MainPolicy" style="width:100%;height:100%" scrolling="no"></iframe></body></html>'
    if bare == "anbar-lab.ir":   # pytorch is FOUR links below the home page; upper levels never say the word
        tree = {"/": ("مخزن بسته‌ها", [("/repo/", "فهرست مخزن"), ("/help", "راهنما")]),
                "/repo/": ("فهرست مخزن", [("python/", "python/"), ("debian/", "debian/")]),
                "/repo/python/": ("python", [("wheels/", "wheels/"), ("sdist/", "sdist/")]),
                "/repo/python/wheels/": ("wheels", [("p/", "p/"), ("n/", "n/")]),
                "/help": ("راهنما", []), "/repo/debian/": ("debian", []), "/repo/python/sdist/": ("sdist", []),
                "/repo/python/wheels/n/": ("n", [])}
        if path == "/repo/python/wheels/p/":
            return 200, html, page("پوشهٔ چارچوب یادگیری", "<p>pytorch torch-2.9 wheels for linux. بستهٔ pytorch برای پایتون</p>")
        if path in tree: return 200, html, page(tree[path][0], f"<p>{LOREM[:200]}</p>" + links(*tree[path][1]))
        return 404, html, page("404", "یافت نشد")
    if bare == "farsi-lab.ir":   # Arabic ye / kaf and a half-space on purpose
        if path == "/ketab": return 200, html, page("\u0643تاب\u062eانه\u200c\u064a مل\u064a", "<p>این صفحه دربارهٔ \u0643تابخانه\u200c\u064a مل\u064a ایران و نسخه\u200cها\u064a خط\u064a است.</p>")
        return 200, html, page("درگاه فارسی", f"<p>{LOREM}</p>" + links(("/ketab", "بخش نسخه‌ها")))
    if bare == "khabar-lab.ir":
        if path.startswith("/n/"):
            time.sleep(0.3)
            return 200, html, page("خبر " + path[3:], f"<p>گزارش خبری شماره {path[3:]} دربارهٔ اقتصاد و فوتبال. {LOREM}</p>" + links(("/", "خانه")))
        return 200, html, page("خبرگزاری نمونه", f"<p>بحث دربارهٔ filtering و login و captcha در یک مقالهٔ سالم. {LOREM}</p>" + links(*[(f"/n/{i}", f"خبر {i}") for i in range(1, 13)], ("https://salem-lab.ir/", "سایت سالم"), ("https://kashf-lab.ir/", "ناموجود")))
    if bare in ("dakheli-lab.ir", "onlyhttp-lab.ir", "badcert-lab.ir", "wwwonly-lab.ir", "splitdns-lab.ir"):
        return 200, html, page("باز " + bare, f"<p>نشانی {bare}. {LOREM}</p>")
    if bare == "jsapp-lab.ir":
        return 200, html, '<!doctype html><html><head><meta charset="utf-8"><title></title></head><body><div id="root"></div><script>document.title="برنامهٔ جاوااسکریپتی";document.getElementById("root").innerHTML="<h1>فروشگاه</h1><p>' + "متن ساخته‌شده با جاوااسکریپت. " * 8 + '</p>"</script></body></html>'
    if bare == "dastebandi-lab.ir":
        return 200, html, page("فهرست سایت‌ها", links(("https://salem-lab.ir/", "سالم"), ("https://khabar-lab.ir/", "خبر"), ("https://farsi-lab.ir/", "فارسی"), ("https://www.google.com/", "گوگل"), ("http://127.0.0.1:5432/", "محلی"), ("javascript:alert(1)", "x")))
    if bare == "maze-lab.ir":
        return 200, html, page("هزارتو", f"<p>{LOREM}</p>" + links(*[(f"{path.rstrip('/')}/{i}/", str(i)) for i in range(4)]))
    if bare == "halqe-lab.ir": return 302, {"Location": f"https://{host}/?r={time.time()}"}, ""
    return 200, html, page("درگاه " + bare, f"<p>درگاه {bare}. {LOREM}</p>")


class Web(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a): pass

    def do_GET(self, head=False):
        host = (self.headers.get("Host") or "").split(":")[0].lower(); u = urlsplit(self.path)
        secure = isinstance(self.connection, ssl.SSLSocket)
        log("web", host=host, path=self.path, tls=secure, ua=(self.headers.get("User-Agent") or "")[:60])
        if host.endswith("mute-lab.ir"): time.sleep(400); return
        if host.endswith("onlyhttp-lab.ir") and secure: self.close_connection = True; return
        code, headers, body = answer(host, unquote(u.path), parse_qs(u.query))
        raw = body.encode()
        try:
            self.send_response(code)
            for k, v in headers.items(): self.send_header(k, v)
            self.send_header("Content-Length", str(len(raw))); self.end_headers()
            if not head: self.wfile.write(raw)
        except OSError: pass

    def do_HEAD(self): self.do_GET(True)


class V(ThreadingHTTPServer):
    daemon_threads = True; request_queue_size = 256
    def handle_error(self, *a): pass


class TlsServer(V):
    def finish_request(self, request, addr):
        request.settimeout(60)
        try: s = CTX.wrap_socket(request, server_side=True)
        except (OSError, ssl.SSLError): return
        s.settimeout(None); self.RequestHandlerClass(s, addr, self)
        try: s.close()
        except OSError: pass


def ctx(name):
    c = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); c.load_cert_chain(f"{CERTS}/{name}.crt", f"{CERTS}/{name}.key"); return c


if __name__ == "__main__":
    CTX = ctx("lab"); BAD = ctx("bad")
    def pick(s, name, c):
        if name and name.endswith("badcert-lab.ir"): s.context = BAD
    CTX.sni_callback = pick
    ThreadingTCPServer.allow_reuse_address = True
    for ip in sys.argv[1].split(","):
        for S in (ThreadingUDPServer, ThreadingTCPServer):
            s = S((ip, 53), Dns); s.daemon_threads = True
            threading.Thread(target=s.serve_forever, daemon=True).start()
    for ip in sorted({i for i in HOSTS.values() if (i.startswith(NET) or i == "10.10.50.50") and i != NET + "200"}):
        threading.Thread(target=V((ip, 80), Web).serve_forever, daemon=True).start()
        threading.Thread(target=TlsServer((ip, 443), Web).serve_forever, daemon=True).start()
    print("lab ready", flush=True); threading.Event().wait()

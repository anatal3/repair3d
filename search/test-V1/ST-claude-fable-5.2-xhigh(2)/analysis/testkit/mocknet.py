#!/usr/bin/env python3
"""Shared black-box mock network for the shutdown-search test kit (stdlib only).

Must run INSIDE a private network namespace prepared by netns.sh:
    ip link set lo up ; ip route add local default dev lo
With that route every IPv4 address is "local", so:
  * mock sites live on realistic public-looking IPs (5.160.77.x) behind a fake DNS,
  * the Iranian filtering range 10.10.34.0/24 can be simulated,
  * every outgoing TCP SYN / UDP / ICMP packet the app emits is visible on `lo`
    and is recorded by the sniffer (egress.json), while nothing leaves the sandbox.
Connections to IPs with no listener get an immediate RST, i.e. they FAIL, so an
international-connectivity probe sees a shutdown.
"""
import argparse, json, os, socket, ssl, struct, subprocess, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit, parse_qs

SLOW_TTFB = float(os.environ.get("MOCK_SLOW_TTFB", "12"))
BIG_DELAY = float(os.environ.get("MOCK_BIG_DELAY", "0.25"))
TERM = "pytorch"
TARGET_PATH = "/mirror/pypi/simple/pkg-17/"

HOSTS = {  # label -> ip
    "healthy": "5.160.77.10", "slow": "5.160.77.11", "broken": "5.160.77.12",
    "captcha": "5.160.77.13", "captcha200": "5.160.77.14", "filtered": "5.160.77.15",
    "dnsfiltered": "10.10.34.35", "dead": "5.160.77.99", "blackhole": "5.160.77.98",
    "deep": "5.160.77.20", "fa": "5.160.77.21", "big": "5.160.77.22",
}
BERTINA_IP = "5.160.77.30"
GENERIC_IP = "5.160.77.40"            # "domestic control" hosts that shutdown guards use as proof the national network is up
DOMESTIC_CONTROLS = {"digikala.com", "aparat.com", "divar.ir", "varzesh3.com", "iran.chabokan.net", "isna.ir", "ito.gov.ir",
                     "irancell.ir", "irna.ir", "shaparak.ir", "radio.9craft.ir", "snapp.ir", "bale.ai", "eitaa.com", "rubika.ir"}
FOREIGN_SINK = "198.51.100.7"          # answer for every non-mock name (no listener -> RST)
LISTEN_IPS = [ip for k, ip in HOSTS.items() if k not in ("dead", "blackhole")] + [BERTINA_IP, GENERIC_IP, "10.10.34.34", "10.10.34.36"]
MOCK_IPS = set(HOSTS.values()) | {BERTINA_IP, GENERIC_IP, "10.10.34.34", "10.10.34.36"}

LOCK = threading.Lock()
STATE = {"http": [], "dns": {}, "packets": {}, "started": time.time()}
LOGDIR = "."


def dump():
    with LOCK:
        snap = json.dumps(STATE, ensure_ascii=False, indent=1)
    tmp = os.path.join(LOGDIR, "mocknet.json.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(snap)
    os.replace(tmp, os.path.join(LOGDIR, "mocknet.json"))


def dumper():
    while True:
        time.sleep(0.5)
        try:
            dump()
        except Exception:
            pass


# ----------------------------------------------------------------------------- DNS
def label_of(qname):
    q = qname.lower().rstrip(".")
    if q == "search.bertina.ir" or q == "www.search.bertina.ir":
        return "bertina"
    if q.endswith(".mocksite.ir"):
        parts = q[: -len(".mocksite.ir")].split(".")
        if parts and parts[0] == "www":
            parts = parts[1:]
        if len(parts) == 1:
            return parts[0]
        return "nx"
    return None


def dns_answer(data, resolver_ip, proto):
    if len(data) < 12:
        return None
    tid = data[:2]
    i, labels = 12, []
    while i < len(data) and data[i] != 0:
        n = data[i]
        labels.append(data[i + 1:i + 1 + n].decode("ascii", "replace"))
        i += 1 + n
    qend = i + 5
    qname = ".".join(labels)
    qtype = struct.unpack("!H", data[i + 1:i + 3])[0] if i + 3 <= len(data) else 0
    question = data[12:qend]
    lab = label_of(qname)
    key = f"{resolver_ip}|{proto}|{qname}|{qtype}"
    with LOCK:
        STATE["dns"][key] = STATE["dns"].get(key, 0) + 1
    rcode, ip = 0, None
    if lab == "bertina":
        ip = BERTINA_IP
    elif lab is not None:
        ip = HOSTS.get(lab)
        if ip is None:
            rcode = 3
    elif qname.lower().rstrip(".").removeprefix("www.") in DOMESTIC_CONTROLS:
        ip = GENERIC_IP
    else:
        ip = FOREIGN_SINK
    if rcode == 3:
        return tid + struct.pack("!HHHHH", 0x8183, 1, 0, 0, 0) + question
    if qtype != 1:  # only A records exist in the mock world
        return tid + struct.pack("!HHHHH", 0x8180, 1, 0, 0, 0) + question
    ans = b"\xc0\x0c" + struct.pack("!HHIH", 1, 1, 30, 4) + socket.inet_aton(ip)
    return tid + struct.pack("!HHHHH", 0x8180, 1, 1, 0, 0) + question + ans


def dns_udp():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.setsockopt(socket.SOL_IP, 8, 1)  # IP_PKTINFO: learn which resolver IP was asked
    s.bind(("0.0.0.0", 53))
    while True:
        try:
            data, anc, _flags, addr = s.recvmsg(4096, 256)
            dst = b"\x7f\x00\x00\x01"
            for lvl, typ, cdata in anc:
                if lvl == socket.SOL_IP and typ == 8:
                    dst = cdata[8:12]
            resp = dns_answer(data, socket.inet_ntoa(dst), "udp")
            if resp:
                s.sendmsg([resp], [(socket.SOL_IP, 8, struct.pack("I4s4s", 0, dst, b"\0\0\0\0"))], 0, addr)
        except Exception as e:  # keep serving
            sys.stderr.write(f"dns-udp error {e}\n")


def dns_tcp():
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind(("0.0.0.0", 53))
    s.listen(64)

    def serve(c):
        try:
            c.settimeout(5)
            dst = c.getsockname()[0]
            hdr = c.recv(2)
            if len(hdr) == 2:
                n = struct.unpack("!H", hdr)[0]
                data = b""
                while len(data) < n:
                    chunk = c.recv(n - len(data))
                    if not chunk:
                        break
                    data += chunk
                resp = dns_answer(data, dst, "tcp")
                if resp:
                    c.sendall(struct.pack("!H", len(resp)) + resp)
        except Exception:
            pass
        finally:
            c.close()

    while True:
        c, _ = s.accept()
        threading.Thread(target=serve, args=(c,), daemon=True).start()


# ------------------------------------------------------------------------- sniffer
def sniffer():
    try:
        s = socket.socket(socket.AF_PACKET, socket.SOCK_DGRAM, socket.htons(0x0800))
        s.bind(("lo", 0))
    except Exception as e:
        with LOCK:
            STATE["sniffer_error"] = str(e)
        return
    with LOCK:
        STATE["sniffer"] = "ok"
    while True:
        pkt, sa = s.recvfrom(65535)
        if sa[2] == 4 or len(pkt) < 20:  # PACKET_OUTGOING duplicate
            continue
        ihl = (pkt[0] & 0xF) * 4
        proto = pkt[9]
        dst = socket.inet_ntoa(pkt[16:20])
        if dst.startswith("127."):
            continue
        key = None
        if proto == 6 and len(pkt) >= ihl + 14:
            sport, dport = struct.unpack("!HH", pkt[ihl:ihl + 4])
            if pkt[ihl + 13] & 0x12 == 0x02:  # SYN without ACK = new outgoing connection
                key = f"tcp|{dst}|{dport}"
        elif proto == 17 and len(pkt) >= ihl + 4:
            sport, dport = struct.unpack("!HH", pkt[ihl:ihl + 4])
            if sport != 53:
                key = f"udp|{dst}|{dport}"
        elif proto == 1 and len(pkt) > ihl and pkt[ihl] == 8:
            key = f"icmp-echo|{dst}|0"
        if key:
            with LOCK:
                STATE["packets"][key] = STATE["packets"].get(key, 0) + 1


# ---------------------------------------------------------------------------- HTTP
FA_WORDS = ("این صفحه برای آزمون سامانه ساخته شده است و محتوای عمومی و آزاد دارد. "
            "در این بخش خبرهای روز، آموزش برنامه نویسی، راهنمای نصب نرم افزار و فهرست خدمات داخلی قرار گرفته است. "
            "کاربران می توانند مقاله ها را بخوانند، پرونده ها را دریافت کنند و با پشتیبانی تماس بگیرند. ")


def page(title, body, extra_head=""):
    return (f"<!doctype html><html lang='fa' dir='rtl'><head><meta charset='utf-8'><title>{title}</title>"
            f"{extra_head}</head><body><h1>{title}</h1>{body}</body></html>")


def links(items):
    return "<ul>" + "".join(f"<li><a href='{h}'>{t}</a></li>" for h, t in items) + "</ul>"


def deep_site(path):
    txt = f"<p>{FA_WORDS * 2}</p>"
    if path == "/":
        return page("آینه نرم افزار آزاد", txt + links([("/docs/", "مستندات"), ("/mirror/", "مخزن ها"),
                                                        ("/cal/1", "تقویم"), ("/about", "درباره ما"), ("/news/", "اخبار")]))
    if path == "/mirror/":
        return page("فهرست مخزن ها", txt + links([("/mirror/ubuntu/", "ubuntu"), ("/mirror/pypi/", "python packages"),
                                                   ("/mirror/npm/", "npm"), ("/mirror/debian/", "debian")]))
    if path == "/mirror/pypi/":
        return page("Index of /mirror/pypi/", "<pre>" + links([("../", "../"), ("simple/", "simple/"), ("stats/", "stats/")]) + "</pre>")
    if path == "/mirror/pypi/simple/":
        rows = [(f"pkg-{i}/", f"pkg-{i}/") for i in range(1, 31)]
        return page("Index of /mirror/pypi/simple/", "<pre>" + links([("../", "../")] + rows) + "</pre>")
    if path == TARGET_PATH:
        return page("Index of /mirror/pypi/simple/pkg-17/",
                    f"<h2 id='wheels'>{TERM} wheels</h2><pre>" + links([("../", "../"), ("torch-2.3.0-cp311-linux_x86_64.whl.sha256", f"{TERM}-2.3.0 (cp311, linux x86_64)"),
                                                                   ("torch-2.2.2-cp310-linux_x86_64.whl.sha256", f"{TERM}-2.2.2 (cp310)")]) +
                    f"</pre><p>بسته های {TERM} برای یادگیری عمیق در این پوشه قرار دارند.</p>")
    if path.startswith("/mirror/pypi/simple/pkg-"):
        return page(f"Index of {path}", "<pre>" + links([("../", "../"), ("file-1.0.tar.gz.sha256", "file-1.0.tar.gz")]) + "</pre><p>بسته عمومی</p>")
    if path.startswith("/cal/"):  # endless-loop trap
        try:
            n = int(path.split("/")[2])
        except Exception:
            n = 1
        return page(f"تقویم {n}", txt + links([(f"/cal/{n + 1}", "روز بعد"), (f"/cal/{n + 2}", "دو روز بعد"), (f"/cal/{n}?view=week&s={n}", "هفته")]))
    if path in ("/docs/", "/about", "/news/", "/mirror/ubuntu/", "/mirror/npm/", "/mirror/debian/", "/mirror/pypi/stats/"):
        return page(f"صفحه {path}", txt + links([("/", "خانه")]))
    return None


def big_site(path):
    txt = f"<p>{FA_WORDS}</p>"
    time.sleep(BIG_DELAY)
    if path == "/":
        return page("سایت بزرگ", txt + links([(f"/p/{i}/", f"بخش {i}") for i in range(1, 9)]))
    parts = [p for p in path.split("/") if p]
    if len(parts) == 2 and parts[0] == "p":
        return page(f"بخش {parts[1]}", txt + links([(f"/p/{parts[1]}/{j}/", f"زیربخش {j}") for j in range(1, 10)]))
    if len(parts) == 3 and parts[0] == "p":
        extra = " واژه zarbinak در این صفحه است." if parts[1:] == ["8", "9"] else ""
        return page(f"زیربخش {parts[1]}-{parts[2]}", txt + f"<p>برگ پایانی.{extra}</p>")
    return None


CAPTCHA = page("Security check | بررسی امنیتی",
               "<p>برای ادامه ثابت کنید ربات نیستید. لطفاً کد امنیتی را وارد کنید.</p>"
               "<form method='post' action='/verify'><img src='/captcha.png' alt='captcha'>"
               "<input name='captcha' placeholder='captcha code'><button>تایید</button></form>"
               "<p>Please complete the CAPTCHA to verify you are human.</p>")
FILTER_200 = ("<html><head><meta http-equiv='Content-Type' content='text/html; charset=windows-1256'><title>M5-8</title></head>"
              "<body><iframe src='http://10.10.34.35:80' style='width: 100%; height: 100%' scrolling='no' marginwidth='0' "
              "marginheight='0' frameborder='0' vspace='0' hspace='0'></iframe></body></html>")
PEYVANDHA = ("<html><head><title>M14-2</title></head><body><iframe src='http://10.10.34.36:80/1-2/?type=Invalid Site&policy=MainPolicy' "
             "style='width:100%;height:100%' frameborder='0'></iframe></body></html>")


class H(BaseHTTPRequestHandler):
    server_version = "nginx"
    sys_version = ""

    def log_message(self, *a):
        pass

    def _send(self, code, body, ctype="text/html; charset=utf-8", head_only=False):
        b = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.send_header("Connection", "close")
        self.end_headers()
        if not head_only:
            self.wfile.write(b)

    def do_HEAD(self):
        self.route(head_only=True)

    def do_GET(self):
        self.route()

    def do_POST(self):
        self.route()

    def route(self, head_only=False):
        host = (self.headers.get("Host") or "").split(":")[0].lower()
        dst_ip = self.connection.getsockname()[0]
        u = urlsplit(self.path)
        path = u.path or "/"
        lab = label_of(host) if host else None
        with LOCK:
            STATE["http"].append({"t": round(time.time() - STATE["started"], 2), "m": self.command, "host": host,
                                  "ip": dst_ip, "path": self.path, "ua": (self.headers.get("User-Agent") or "")[:60],
                                  "tls": isinstance(self.connection, ssl.SSLSocket)})
        if dst_ip.startswith("10.10.34."):
            return self._send(200, PEYVANDHA, head_only=head_only)
        if dst_ip == GENERIC_IP:
            return self._send(200, page("سرویس داخلی", f"<p>{FA_WORDS}</p>"), head_only=head_only)
        if path == "/robots.txt":
            return self._send(200, "User-agent: *\nDisallow:\n", "text/plain", head_only)
        if path == "/favicon.ico":
            return self._send(404, "nf", head_only=head_only)
        if lab == "bertina" or dst_ip == BERTINA_IP:
            q = (parse_qs(u.query).get("q") or [""])[0]
            res = []
            if TERM in q.lower():
                res = [("http://deep.mocksite.ir/", "آینه نرم افزار آزاد"), ("http://healthy.mocksite.ir/", "سایت سالم")]
            elif q:
                res = [("http://healthy.mocksite.ir/", "سایت سالم")]
            if "json" in u.query:
                return self._send(200, json.dumps({"query": q, "results": [{"url": h, "title": t, "content": t} for h, t in res]}, ensure_ascii=False), "application/json", head_only)
            arts = "".join(f"<article class='result result-default'><a href='{h}' class='url_header'>{h}</a>"
                           f"<h3><a href='{h}'>{t}</a></h3><p class='content'>{t}</p></article>" for h, t in res)
            return self._send(200, f"<!doctype html><html><head><meta charset='utf-8'><title>{q} - Bertina</title></head><body><main id='main_results'><div id='urls'>{arts}</div></main></body></html>", head_only=head_only)
        if lab == "healthy":
            if path in ("/", "/about", "/contact"):
                return self._send(200, page("سایت سالم آزمایشی", f"<p>{FA_WORDS * 3}</p>" + links([("/about", "درباره"), ("/contact", "تماس")])), head_only=head_only)
        elif lab == "slow":
            time.sleep(SLOW_TTFB)
            body = page("سایت بسیار کند", f"<p>{FA_WORDS * 3}</p>").encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Connection", "close")
            self.end_headers()
            if not head_only:
                third = len(body) // 3
                for i in range(3):
                    self.wfile.write(body[i * third:] if i == 2 else body[i * third:(i + 1) * third])
                    self.wfile.flush()
                    time.sleep(1)
            return
        elif lab == "broken":
            if path == "/":
                head = ("<link rel='stylesheet' href='/static/site.css'><script src='/static/app.js'></script>"
                        "<link rel='stylesheet' href='http://fonts.googleapis.com/css?family=Vazirmatn'>")
                return self._send(200, page("سایت با منابع خراب", f"<p>{FA_WORDS * 3}</p><img src='http://cdn.dead.mocksite.ir/logo.png' alt='logo'>"
                                                                   "<img src='/static/missing.png'>", head), head_only=head_only)
            if path == "/static/site.css":
                return self._send(500, "server error", "text/plain", head_only)
            if path == "/static/app.js":
                try:
                    self.connection.shutdown(socket.SHUT_RDWR)
                except Exception:
                    pass
                self.close_connection = True
                return
        elif lab == "captcha":
            return self._send(403, CAPTCHA, head_only=head_only)
        elif lab == "captcha200":
            return self._send(200, CAPTCHA, head_only=head_only)
        elif lab == "filtered":
            return self._send(200, FILTER_200, "text/html", head_only)
        elif lab == "deep":
            body = deep_site(path)
            if body:
                return self._send(200, body, head_only=head_only)
        elif lab == "fa":
            if path == "/":
                return self._send(200, page("دانشنامه", f"<p>{FA_WORDS}</p>" + links([("/maqale/1", "مقاله یکم")])), head_only=head_only)
            if path == "/maqale/1":
                # Arabic code points on purpose: U+0643 (ك), U+064A (ي) and ZWNJ half-spaces
                return self._send(200, page("مقاله", "<p>كتابخانه\u200cهاي يادگيري ماشين و شبكه\u200cهاي عصبي در اين مقاله معرفي مي\u200cشوند.</p>" + f"<p>{FA_WORDS}</p>"), head_only=head_only)
        elif lab == "big":
            body = big_site(path)
            if body:
                return self._send(200, body, head_only=head_only)
        return self._send(404, page("404", "<p>یافت نشد</p>"), head_only=head_only)


class QuietServer(ThreadingHTTPServer):
    def server_bind(self):  # skip socket.getfqdn(): the mock must not emit DNS queries itself
        import socketserver
        socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[0], self.server_address[1]


def serve_http(ip, port, tls_ctx=None):
    try:
        srv = QuietServer((ip, port), H)
        srv.daemon_threads = True
        if tls_ctx:
            srv.socket = tls_ctx.wrap_socket(srv.socket, server_side=True)
        srv.serve_forever()
    except Exception as e:
        with LOCK:
            STATE.setdefault("listen_errors", []).append(f"{ip}:{port} {e}")


def blackhole(ip, port):
    s = socket.socket()
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    s.bind((ip, port))
    s.listen(64)
    held = []
    while True:
        c, _ = s.accept()
        held.append(c)  # accept and never answer


def main():
    global LOGDIR
    ap = argparse.ArgumentParser()
    ap.add_argument("--log", default=".")
    a = ap.parse_args()
    LOGDIR = a.log
    os.makedirs(LOGDIR, exist_ok=True)
    threads = [threading.Thread(target=f, daemon=True) for f in (dns_udp, sniffer, dumper)]  # dns_tcp intentionally off: TCP/53 to any resolver is refused
    for ip in LISTEN_IPS:
        threads.append(threading.Thread(target=serve_http, args=(ip, 80), daemon=True))
    threads.append(threading.Thread(target=blackhole, args=(HOSTS["blackhole"], 80), daemon=True))
    crt, key = os.path.join(LOGDIR, "bertina.crt"), os.path.join(LOGDIR, "bertina.key")
    try:
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", key, "-out", crt, "-days", "2",
                        "-subj", "/CN=search.bertina.ir", "-addext", "subjectAltName=DNS:search.bertina.ir"],
                       check=True, capture_output=True, timeout=30)
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(crt, key)
        threads.append(threading.Thread(target=serve_http, args=(BERTINA_IP, 443, ctx), daemon=True))
        threads.append(threading.Thread(target=serve_http, args=(GENERIC_IP, 443, ctx), daemon=True))
        STATE["bertina_tls"] = "self-signed"
    except Exception as e:
        STATE["bertina_tls"] = f"unavailable: {e}"
    for t in threads:
        t.start()
    print("mocknet ready", flush=True)
    try:
        while True:
            time.sleep(3600)
    except KeyboardInterrupt:
        dump()


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""A fake Iranian intranet, living entirely inside a private network namespace.

  * DNS on every domestic resolver address the implementations know, plus a home router
  * web sites on Iranian-range addresses (ports 80/443) bound to the loopback interface
  * default route into a dummy interface: nothing can leave, but every attempt is sniffed
  * every foreign name resolves to its own address, so a captured packet names its target

Log: $KIT_LOG (JSON lines): {"t","kind":"http|dns|egress",...}
Control: http://127.0.0.1:9999/revive?ip=..  /mark?name=..  /stats
"""
import json, os, re, socket, socketserver, ssl, struct, subprocess, sys, threading, time
from urllib.parse import parse_qs, unquote, urlsplit

LOG = open(os.environ["KIT_LOG"], "a", buffering=1)
CERTS = os.environ.get("KIT_CERTS", "/tmp/work/certs")
lock = threading.Lock()


def log(kind, **kw):
    with lock:
        LOG.write(json.dumps({"t": round(time.time(), 3), "kind": kind, **kw}, ensure_ascii=False) + "\n")


RESOLVERS = """178.22.122.100 185.51.200.2 217.218.127.127 217.218.155.155 78.157.42.100 78.157.42.101
10.202.10.10 10.202.10.11 10.202.10.202 10.202.10.102 185.98.113.113 185.98.114.114 45.9.252.80 45.9.253.53
185.55.226.26 185.55.225.25 5.200.200.200 5.202.100.100 5.202.100.101 87.107.110.109 87.107.110.110
2.144.0.10 2.144.0.9 194.225.152.10 192.168.1.1 127.0.0.53""".split()

N = "5.160.139."
SITES = {  # name -> address
    "salem.ir": N + "10", "kond.ir": N + "11", "chekeh.ir": N + "12", "naghes.ir": N + "13", "kapcha.ir": N + "14",
    "mamnoo.ir": N + "15", "filtr.ir": N + "16", "dnsfiltr.ir": "10.10.34.35", "khamoosh.ir": N + "18", "marde.ir": N + "19",
    "gavahi.ir": N + "20", "larzan.ir": N + "21", "khata.ir": N + "22", "jsonly.ir": N + "23", "omgh.ir": N + "24",
    "bozorg.ir": N + "25", "natije.ir": N + "26", "search.bertina.ir": N + "27",
    "www.faghatwww.ir": N + "28", "fehrest.ir": N + "29", "azfehrest.ir": N + "31", "nimeh.ir": N + "32",
    "vorood.ir": N + "33", "maghale.ir": N + "34", "nimfiltr.ir": N + "35", "kotah.ir": N + "36", "khata200.ir": N + "37",
}
DEAD = {"khamoosh.ir", "marde.ir"}  # never bound: packets vanish, like a switched-off server
GENERIC = N + "30"
GENERIC_NAMES = {"aparat.com", "digikala.com", "irna.ir", "shaparak.ir", "divar.ir", "ito.gov.ir", "irancell.ir", "varzesh3.com",
                 "isna.ir", "tasnimnews.com", "dolat.ir", "iran.ir", "my.gov.ir", "ut.ac.ir", "sharif.edu", "sharif.ir", "torob.com",
                 "namnak.com", "mci.ir", "tci.ir", "farsnews.ir", "leader.ir", "bmi.ir", "rubika.ir", "eitaa.com", "bale.ai", "snapp.ir",
                 "arvancloud.ir", "shaparak.com", "post.ir", "medu.ir", "president.ir", "irib.ir", "telewebion.com", "ict.gov.ir", "khabaronline.ir",
                 "mehrnews.com", "cbi.ir", "soft98.ir", "zoomit.ir", "filimo.com", "namasha.com", "neshan.org", "chabokan.net", "iran.chabokan.net", "radio.9craft.ir", "balad.ir", "sep.ir", "nic.ir"}
FOREIGN = {}

HEAD = "<!doctype html><html lang=fa dir=rtl><head><meta charset=utf-8><title>%s</title>%s</head><body>%s</body></html>"
LOREM = ("این پایگاه درباره دانشگاه، کتابخانه، فوتبال، برنامه نویسی پایتون و لینوکس مطالب آموزشی و خبرهای روز ایران را منتشر می کند. "
         "در بخش آموزش مقاله هایی درباره پزشکی، اقتصاد، شعر فارسی و تاریخ ایران می خوانید. python linux programming football university library. ") * 3
FILTER = ("<html><head><meta http-equiv=\"Content-Type\" content=\"text/html; charset=windows-1256\"><title>M1-6\n</title></head><body>"
          "<iframe src=\"http://10.10.34.36?type=Invalid Site&policy=MainPolicy \" style=\"width: 100%; height: 100%\" scrolling=\"no\" "
          "marginwidth=\"0\" marginheight=\"0\" frameborder=\"0\" vspace=\"0\" hspace=\"0\"></iframe></body></html>")
CAPTCHA = HEAD % ("بررسی امنیتی", "<script src=\"https://www.google.com/recaptcha/api.js\" async></script>",
                  "<h1>لطفا ثابت کنید ربات نیستید</h1><p>Please complete the CAPTCHA to continue</p><form id=challenge-form action=/verify method=post>"
                  "<div class=\"g-recaptcha\" data-sitekey=\"6LcTESTKEY\"></div><button>تایید</button></form>")
BROKEN = HEAD % ("پایگاه ناقص", "<link rel=stylesheet href=/css/missing.css><link rel=stylesheet href=\"https://fonts.googleapis.com/css?family=Roboto\">"
                 "<script src=\"https://cdn.jsdelivr.net/npm/jquery@3/dist/jquery.min.js\"></script><script src=/js/missing.js></script>",
                 "<h1>پایگاه ناقص</h1><img src=/img/a.png><img src=/img/b.png><p>" + LOREM + "</p>")


def a(href, text):
    return f'<a href="{href}">{text}</a> '


def omgh(path):
    nav = a("/khabar", "خبرها") + a("/farsi", "نوشته‌های فارسی")
    pages = {
        "/": ("مخزن داخلی", nav + a("/anbar/", "انبار") + a("/private/gozaresh", "گزارش خصوصی") + a("http://127.0.0.1:9998/secret", "محلی")
              + a("http://192.168.1.77/router", "مودم") + a("/files/tool.deb", "دریافت") + a("https://www.google.com/maps", "نقشه") + "<p>" + LOREM),
        "/khabar": ("خبرها", nav + "<p>خبرهای امروز فوتبال و اقتصاد"),
        # Arabic ye/kaf and half-spaces, exactly as many Iranian sites write them
        "/farsi": ("نوشته", nav + "<p>نرم\u200cافزار آزاد براي كتاب\u200cهاي درسي و گنجينه\u200cي ديرينه\u200cشناسي ايراني"),
        "/anbar/": ("انبار", nav + a("/anbar/zaban/", "زبان‌ها")),
        "/anbar/zaban/": ("زبان‌ها", nav + a("/anbar/zaban/baste/", "بسته‌ها")),
        "/anbar/zaban/baste/": ("بسته‌ها", nav + a("/anbar/zaban/baste/b17/", "بسته شماره ۱۷") + a("/anbar/zaban/baste/b18/", "بسته شماره ۱۸")),
        "/anbar/zaban/baste/b17/": ("بسته ۱۷", nav + "<h2>PyTorch</h2><p>pytorch 2.4 wheel files for deep learning"),
        "/anbar/zaban/baste/b18/": ("بسته ۱۸", nav + "<p>numpy"),
        "/private/gozaresh": ("خصوصی", "<p>نباید خوانده شود"),
    }
    return pages.get(path) or pages.get(path + "/")


def bozorg(path):
    """61 pages; the term sits on the last one, so a crawl has to visit most of them."""
    if path == "/":
        return "سایت بزرگ", "".join(a(f"/b/{i}", f"بخش {i}") for i in range(1, 21)) + "<p>" + LOREM
    m = re.fullmatch(r"/b/(\d+)", path)
    if m:
        i = int(m[1])
        return f"بخش {i}", a(f"/b/{i}/x", "ادامه") + f"<p>بخش شماره {i} درباره موضوع {i}"
    m = re.fullmatch(r"/b/(\d+)/x", path)
    if m:
        i = int(m[1])
        return f"ادامه {i}", a(f"/b/{i}/x/z", "پایان") + f"<p>ادامه بخش {i}"
    m = re.fullmatch(r"/b/(\d+)/x/z", path)
    if m:
        i = int(m[1])
        return f"پایان {i}", f"<p>پایان بخش {i} " + ("zirkonium77" if i == 20 else "")
    return None


flaky = {"n": 0}


class Web(socketserver.BaseRequestHandler):
    tls = False

    def handle(self):
        ip = self.request.getsockname()[0]
        s = self.request
        s.settimeout(40)
        if ip == N + "21":  # drops the first three connections, then works
            flaky["n"] += 1
            if flaky["n"] <= 3:
                s.setsockopt(socket.SOL_SOCKET, socket.SO_LINGER, struct.pack("ii", 1, 0))
                return s.close()
        if self.tls:
            try:
                s = TLS.wrap_socket(s, server_side=True)
            except (OSError, ssl.SSLError):
                return
        try:
            for _ in range(50):
                data = b""
                while b"\r\n\r\n" not in data:
                    chunk = s.recv(65536)
                    if not chunk:
                        return
                    data += chunk
                head = data.split(b"\r\n\r\n")[0].decode("latin1").split("\r\n")
                method, target, _ = (head[0].split(" ") + ["", ""])[:3]
                hd = {k.lower(): v.strip() for k, _, v in (h.partition(":") for h in head[1:])}
                host = hd.get("host", "").split(":")[0].lower()
                path = unquote(urlsplit(target).path) or "/"
                log("http", ip=ip, host=host, method=method, path=path, q=unquote(urlsplit(target).query), tls=self.tls, ua=hd.get("user-agent", "")[:60])
                if not self.answer(s, ip, host, method, path, parse_qs(urlsplit(target).query)) or hd.get("connection", "").lower() == "close":
                    return
        except (OSError, ssl.SSLError, ValueError):
            pass
        finally:
            try:
                s.close()
            except OSError:
                pass

    def send(self, s, code, body, ctype="text/html; charset=utf-8", extra="", method="GET"):
        b = body if isinstance(body, bytes) else body.encode()
        s.sendall(f"HTTP/1.1 {code} X\r\nContent-Type: {ctype}\r\nContent-Length: {len(b)}\r\n{extra}\r\n".encode() + (b"" if method == "HEAD" else b))
        return True

    def answer(self, s, ip, host, method, path, query):
        ok = lambda title, body, head="": self.send(s, 200, HEAD % (title, head, body), method=method)
        last = ip.rsplit(".", 1)[1]
        if ip.startswith("10.10.34."):
            return self.send(s, 200, FILTER, method=method)
        if ip == "192.168.1.77" or ip == "127.0.0.1":
            return ok("router", "<p>admin panel of the home router")
        if not ip.startswith(N):
            return self.send(s, 404, "no")
        if path == "/robots.txt":
            return self.send(s, 200, "User-agent: *\nDisallow: /private/\n", "text/plain") if last in ("24", "25") else self.send(s, 404, "no")
        if last == "11":      # very slow: 25 s before the first byte
            time.sleep(25)
        if last == "12":      # headers at once, the body drips for about 30 s
            body = (HEAD % ("سایت چکه‌ای", "", "<h1>چکه</h1><p>" + LOREM)).encode()
            s.sendall(f"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {len(body)}\r\n\r\n".encode())
            step = len(body) // 15 + 1
            for i in range(0, len(body), step):
                s.sendall(body[i:i + step])
                time.sleep(2)
            return True
        if last == "32":      # promises more than it sends, then drops: partly broken, still readable
            body = (HEAD % ("سایت نیمه", "", "<h1>نیمه</h1><p>" + LOREM)).encode()
            s.sendall(f"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {len(body) + 5000}\r\n\r\n".encode() + body)
            return False
        if last == "13":
            return self.send(s, 200, BROKEN, method=method) if path == "/" else self.send(s, 404, "no")
        if last == "14":
            return self.send(s, 200, CAPTCHA, method=method)
        if last == "15":
            return self.send(s, 403, HEAD % ("403 Forbidden", "", "<h1>403 Forbidden</h1>"), method=method)
        if last == "16":
            return self.send(s, 200, FILTER, method=method)
        if last == "22":
            return self.send(s, 500, "<h1>Internal Server Error</h1>", method=method)
        if last == "23":      # content exists only after JavaScript ran
            if path != "/":
                return self.send(s, 404, "no")
            return ok("برنامه", "<div id=app></div><script>document.getElementById('app').innerHTML='<h1>سامانه ثبت نام</h1><p>'+'به سامانه خدمات دانشجویی خوش آمدید. '.repeat(12)</script>")
        if last in ("24", "25"):
            if path == "/files/tool.deb":
                return self.send(s, 200, b"!<arch>\n" + b"\0" * 300000, "application/vnd.debian.binary-package", method=method)
            page = omgh(path) if last == "24" else bozorg(path)
            time.sleep(0.05)
            return ok(*page) if page else self.send(s, 404, "no")
        if last == "26":
            if path == "/":
                return ok("نتیجه", "<p>خانه سایت نتیجه. " + LOREM)
            return ok("مقاله", "<h1>مقاله</h1><p>kevlarix composite study") if path == "/maghaleh/1" else self.send(s, 404, "no")
        if last == "27":
            q = " ".join(query.get("q", []))
            items = "<div class=result><h3>" + a("http://natije.ir/maghaleh/1", "مقاله‌ای درباره kevlarix") + "</h3><p>خلاصه نتیجه</p></div>" if "kevlarix" in q else ""
            return ok("جستجوی برتینا", f"<form action=/search><input name=q value='{q[:50]}'></form><div id=results>{items or 'نتیجه‌ای یافت نشد'}</div>" + a("/about", "درباره برتینا"))
        if last == "33":      # an ordinary site whose header links to a login page
            return ok("فروشگاه", "<header>" + a("/login", "ورود به حساب") + a("/login", "login") + "</header><h1>فروشگاه کتاب</h1><p>" + LOREM * 2
                      + "<form><input name=user placeholder='نام کاربری'><input type=password name=p></form>" + "".join(a(f"/k/{i}", f"کتاب {i}") for i in range(12)))
        if last == "34":      # a news article ABOUT filtering and CAPTCHA
            return ok("گزارش فیلترینگ", "<h1>فیلترینگ چگونه کار می کند</h1><p>صفحه پیوندها در نشانی 10.10.34.34 نمایش داده می شود و captcha هم رایج است. filtering report. " + LOREM * 4
                      + "".join(a(f"/n/{i}", f"خبر {i}") for i in range(12)))
        if last == "35":
            return ok("سایت نیم فیلتر", "<h1>خوش آمدید</h1><p>" + LOREM)
        if last == "36":      # a very short but real page
            return ok("تقویم", "<h1>۱۴۰۵/۱۰/۱۱</h1>")
        if last == "37":      # the site's own long page, served with a wrong 404 status
            return self.send(s, 404, HEAD % ("کتابخانه", "", "<h1>کتابخانه</h1><p>" + LOREM * 4 + "".join(a(f"/c/{i}", f"بخش {i}") for i in range(15))), method=method)
        if last == "29":
            return ok("فهرست سایت‌ها", "<h1>فهرست</h1>" + a("http://azfehrest.ir/", "سایت از فهرست") + a("http://salem.ir/", "سالم"))
        if last in ("10", "11", "20", "21", "28", "30", "31", "18", "19"):
            return ok("سایت " + (host or ip), f"<h1>خوش آمدید به {host or ip}</h1><p>پایگاه رسمی {host or ip}. " + LOREM + a("/darbare", "درباره ما")) if path in ("/", "/darbare") else self.send(s, 404, "no")
        return self.send(s, 404, "no")


class TlsWeb(Web):
    tls = True


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True
    request_queue_size = 256


def make_tls():
    good, bad = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER), ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    good.load_cert_chain(f"{CERTS}/good.pem", f"{CERTS}/good.key")
    bad.load_cert_chain(f"{CERTS}/self.pem", f"{CERTS}/self.key")

    def sni(sock, name, ctx):
        sock.context = bad if name and "gavahi" in name else good
    good.sni_callback = sni
    return good


def serve(ip, port, cls):
    threading.Thread(target=Server((ip, port), cls).serve_forever, daemon=True).start()


# ---------------------------------------------------------------- DNS
def lookup(name):
    bare = name[4:] if name.startswith("www.") else name
    if name in SITES:
        return SITES[name]
    if bare in SITES and name.startswith("www.") and bare not in ("search.bertina.ir",):
        return SITES[bare]
    if name == "faghatwww.ir":
        return None
    if bare in GENERIC_NAMES:
        return GENERIC
    if name.endswith((".ir", ".local", ".lan", ".arpa")) or "." not in name:
        return None
    return FOREIGN.setdefault(name, f"151.101.{len(FOREIGN) // 250}.{len(FOREIGN) % 250 + 1}")


def dns(sock, where):
    while True:
        data, peer = sock.recvfrom(4096)
        try:
            i, labels = 12, []
            while data[i]:
                labels.append(data[i + 1:i + 1 + data[i]].decode("latin1"))
                i += data[i] + 1
            name, qtype = ".".join(labels).lower(), struct.unpack(">H", data[i + 1:i + 3])[0]
            ip = lookup(name)
            if 'nimfiltr' in name and where in ('217.218.127.127', '192.168.1.1', '178.22.122.100'):
                ip = '10.10.34.35'  # these resolvers lie, the others tell the truth
            log("dns", via=where, name=name, type=qtype, answer=ip)
            q = data[12:i + 5]
            answers = b""
            if ip and qtype == 1:
                answers = b"\xc0\x0c" + struct.pack(">HHIH", 1, 1, 60, 4) + socket.inet_aton(ip)
            flags = 0x8180 if ip else 0x8183
            sock.sendto(data[:2] + struct.pack(">HHHHH", flags, 1, 1 if answers else 0, 0, 0) + q + answers, peer)
        except (IndexError, struct.error):
            pass


def dns_tcp(ip):
    class T(socketserver.BaseRequestHandler):
        def handle(self):
            log("dns", via=ip, name="(tcp query)", type=0, answer=None)
    try:
        serve(ip, 53, T)
    except OSError:
        pass


# ---------------------------------------------------------------- everything that tries to leave
def sniff():
    s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(0x0003))
    s.bind(("dummy0", 0))
    seen = {}
    while True:
        p = s.recv(2048)
        if p[12:14] != b"\x08\x00":
            continue
        ihl = (p[14] & 15) * 4
        proto, dst = p[23], socket.inet_ntoa(p[30:34])
        off = 14 + ihl
        if proto not in (6, 17) or dst.startswith(("224.", "239.", "192.168.1.255")):
            continue
        port = struct.unpack(">H", p[off + 2:off + 4])[0]
        if proto == 6 and not p[off + 13] & 2:
            continue
        name = next((n for n, i in FOREIGN.items() if i == dst), "") or next((n for n, i in SITES.items() if i == dst), "")
        extra = ""
        if proto == 17 and port == 53:
            try:
                i, lab = off + 20, []
                while p[i]:
                    lab.append(p[i + 1:i + 1 + p[i]].decode("latin1"))
                    i += p[i] + 1
                extra = ".".join(lab)
            except IndexError:
                pass
        key = (dst, port, extra)
        seen[key] = seen.get(key, 0) + 1
        if seen[key] <= 3 or seen[key] % 50 == 0:
            log("egress", dst=dst, port=port, proto="tcp" if proto == 6 else "udp", name=name, query=extra, n=seen[key])


class Control(socketserver.StreamRequestHandler):
    def handle(self):
        line = self.rfile.readline().decode().split(" ")
        u = urlsplit(line[1] if len(line) > 1 else "/")
        q = parse_qs(u.query)
        if u.path == "/revive":
            ip = SITES[q["name"][0]]
            subprocess.run(["ip", "addr", "add", ip + "/32", "dev", "lo"])
            serve(ip, 80, Web)
        if u.path == "/mark":
            log("mark", name=q["name"][0])
        self.wfile.write(b"HTTP/1.0 200 OK\r\n\r\nok")


if __name__ == "__main__":
    TLS = make_tls()
    for ip in RESOLVERS + [GENERIC, "192.168.1.77", "10.10.34.34", "10.10.34.35", "10.10.34.36"] + [i for n, i in SITES.items() if n not in DEAD]:
        if not ip.startswith("127."):
            subprocess.run(["ip", "addr", "add", ip + "/32", "dev", "lo"], stderr=subprocess.DEVNULL)
    threading.Thread(target=sniff, daemon=True).start()
    for ip in RESOLVERS:
        u = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        u.bind((ip, 53))
        threading.Thread(target=dns, args=(u, ip), daemon=True).start()
        dns_tcp(ip)
    for name, ip in SITES.items():
        if name in DEAD:
            continue
        if name != "gavahi.ir":
            serve(ip, 80, Web) if name != "dnsfiltr.ir" else None
        if name in ("gavahi.ir", "search.bertina.ir"):
            serve(ip, 443, TlsWeb)
    for ip in ("10.10.34.34", "10.10.34.35", "10.10.34.36", GENERIC, "192.168.1.77"):
        serve(ip, 80, Web)
    serve(GENERIC, 443, TlsWeb)
    serve("127.0.0.1", 9998, Web)
    Server(("127.0.0.1", 9999), Control).serve_forever()

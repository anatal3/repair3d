"""Local mock internet for the acceptance tests: DNS, web sites, foreign anchors."""
import asyncio
import datetime
import ssl
from collections import Counter
from pathlib import Path

import dns.message
import dns.rcode
import dns.rrset

WEB, TLS, DEAD, HOLE = "127.0.1.1", "127.0.1.2", "127.0.1.9", "5.160.0.1"
SITES = """healthy slow drip broken captcha filtered forbidden error login article spa flaky empty deep repo docs bertina
directory files robots found1 found2 pause added portal mirror.portal extra1 extra2""".split()
requests: list[tuple[str, str, str]] = []
connections: Counter = Counter()
silent = False      # True: the modem is unplugged, DNS answers nobody


def zone(name: str, server: int) -> tuple[int, list[str]]:
    ok, nx, fail = dns.rcode.NOERROR, dns.rcode.NXDOMAIN, dns.rcode.SERVFAIL
    base = name.removesuffix(".").removesuffix(".test").removeprefix("www.")
    special = {
        "wwwonly": (ok, [WEB]) if name.startswith("www.") else (nx, []),
        "halfdns": (fail, []) if server == 1 else (ok, [WEB]),
        "poisoned": (ok, ["10.10.34.35"]) if server == 1 else (ok, [WEB]),
        "dnsfiltered": (ok, ["10.10.34.36"]),
        "selfsigned": (ok, [TLS]),
        "dead": (ok, [DEAD]),
        "blackhole": (ok, [HOLE]),
        "intranet": (ok, ["10.77.0.5"]),
    }
    if name.endswith(".test.") and base in special:
        return special[base]
    return (ok, [WEB]) if name.endswith(".test.") and base in SITES else (nx, [])


class Dns(asyncio.DatagramProtocol):
    def __init__(self, server: int):
        self.server = server

    def connection_made(self, transport):
        self.transport = transport

    def datagram_received(self, data, peer):
        if silent:
            return
        query = dns.message.from_wire(data)
        question = query.question[0]
        code, ips = zone(question.name.to_text().lower(), self.server)
        reply = dns.message.make_response(query)
        reply.set_rcode(code)
        if question.rdtype == 1 and ips:
            reply.answer.append(dns.rrset.from_text(question.name, 60, "IN", "A", *ips))
        self.transport.sendto(reply.to_wire(), peer)


def page(title: str, body: str, head: str = "") -> str:
    return f'<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><title>{title}</title>{head}</head><body>{body}</body></html>'


STORY = " ".join(["این یک نوشتهٔ واقعی دربارهٔ زندگی روزمره، کتاب‌خانه‌ها و دانشگاه‌های کشور است."] * 14)
MENU = " ".join(f'<a href="/s{i}">بخش {i}</a>' for i in range(10))


def respond(host: str, path: str) -> tuple[int, str, str] | None:
    """(status, content type, body) for the ordinary sites."""
    html = "text/html; charset=utf-8"
    if path == "/robots.txt":
        return (200, "text/plain", "User-agent: *\nDisallow: /private/\n") if host == "robots" else (404, "text/plain", "")
    route = path.split("?")[0]
    if host in ("healthy", "wwwonly", "halfdns", "poisoned", "selfsigned", "flaky"):
        return 200, html, page("سایت سالم", f"<h1>خوش آمدید</h1><p>{STORY}</p>{MENU}")
    if host == "broken" and route == "/":
        return 200, html, page("سایت ناقص", f"<h1>فروشگاه</h1><p>{STORY}</p><img src=/gone.png>",
                               '<link rel=stylesheet href="/missing.css"><script src="/gone.js"></script>'
                               '<link rel=stylesheet href="https://fonts.googleapis.com/css?family=X">')
    if host == "captcha":
        return 200, html, page("بررسی امنیتی", '<form><img src="/c.png"><label>کد امنیتی را وارد کنید</label><input name=captcha></form>')
    if host == "filtered":
        return 200, "text/html", ('<html><head><meta http-equiv="Content-Type" content="text/html; charset=windows-1256"><title>M2-6</title></head>'
                                  '<body><iframe src="http://10.10.34.35:80" style="width: 100%; height: 100%" scrolling="no" marginwidth="0" '
                                  'marginheight="0" frameborder="0" vspace="0" hspace="0"></iframe></body></html>')
    if host == "forbidden":
        return 403, html, page("403", "<h1>Forbidden</h1>")
    if host == "error":
        return 500, html, page("500", "<h1>Internal Server Error</h1>")
    if host == "login":
        return 200, html, page("ورود", '<form action="/login"><input name=u><input type="password" name=p><button>ورود</button></form>')
    if host == "article":
        return 200, html, page("فیلترینگ چگونه کار می‌کند", f"<h1>فیلترینگ</h1><p>صفحهٔ فیلترینگ معمولاً به 10.10.34.34 می‌رود و گاهی captcha هم دیده می‌شود. {STORY}</p>"
                                                        f'{MENU}<form><div class="g-recaptcha"></div><input type=password></form>')
    if host == "spa":
        return 200, html, page("", '<div id="app"></div><script>setTimeout(()=>{document.title="برنامهٔ تک‌صفحه‌ای";document.getElementById("app").innerHTML='
                                   '"<h1>محتوای ساخته‌شده با جاوااسکریپت</h1><p>این متن در HTML خام نیست.</p>"},400)</script>')
    if host == "empty":
        return 200, html, ""
    if host == "deep":
        chain = {"/": "/a", "/a": "/a/b", "/a/b": "/a/b/c", "/a/b/c": "/a/b/c/d.html"}
        if route in chain:
            loops = f'<a href="/">خانه</a><a href="{route}?sid=12&PHPSESSID=abc">تکرار</a><a href="/cal?month=1">تقویم</a>'
            return 200, html, page(f"لایهٔ {route}", f'<p>برگهٔ میانی numpy</p><a href="{chain[route]}">ادامه</a>{loops}')
        if route == "/a/b/c/d.html":
            return 200, html, page("یادداشت پنهان", "<p>نصب کتابخانهٔ PyTorch روی لینوکس</p>")
        if route == "/cal":     # an endless calendar
            month = int(path.rsplit("=", 1)[-1]) + 1
            return 200, html, page("تقویم", f'<p>ماه {month}</p><a href="/cal?month={month}">بعدی</a><a href="/cal?month={month + 1}">بعدتر</a>')
    if host == "repo":
        names = ["flask", "numpy", "pytorch", "torchvision"]
        listing = {"/": '<a href="simple/">simple/</a>', "/simple/": "".join(f'<a href="{n}/">{n}</a><br>' for n in names)}
        if route in listing:
            return 200, html, f"<html><head><title>Index of {route}</title></head><body><h1>Index of {route}</h1><pre>{listing[route]}</pre></body></html>"
        name = route.strip("/").split("/")[-1]
        if name in names:
            return 200, html, f'<html><head><title>Links for {name}</title></head><body><h1>Links for {name}</h1><a href="/files/{name}-2.5.whl">{name}-2.5.whl</a></body></html>'
    if host == "docs":
        if route == "/":
            return 200, html, page("مستندات", '<h1>مستندات</h1><a href="/guide">راهنما</a>')
        return 200, html, page("راهنمای نصب", f'<h2 id="cpu">پردازنده</h2><p>{STORY}</p><h2 id="gpu">کارت گرافیک</h2><p>برای این کار pytorch را نصب کنید.</p>')
    if host == "bertina":
        if "pytorch" not in path.lower():
            return 200, html, page("برتینا", '<p>نتیجه‌ای نبود</p><a href="https://bertina.test/about">درباره</a>')
        return 200, html, page("برتینا", '<a href="/redirect?url=http%3A%2F%2Frepo.test%2F">مخزن</a><a href="http://docs.test/">مستندات</a>'
                                         '<a href="https://www.google.com/search?q=x">google</a>')
    if host == "directory":
        return 200, html, page("فهرست", "".join(f'<a href="http://{h}.test/">{h}</a>' for h in ("found1", "found2", "healthy", "deep", "docs", "files")))
    if host in ("found1", "found2", "added", "extra1", "extra2", "mirror.portal"):
        return 200, html, page("سایت تازه", f"<p>{STORY}</p>")
    if host == "portal":    # a directory like iran.chabokan.net: sister hosts and addresses printed as text
        return 200, html, page("درگاه ابزارها", '<a href="http://mirror.portal.test/">میرور ما</a><a href="http://extra1.test/">یک سایت</a>'
                               "<p>pip install --index-url <code>http://repo.test/simple/</code> نام‌بسته</p><code>wget http://extra2.test/files/setup.tar.gz</code>"
                               "<code>npm config set registry https://registry.npmjs.org/</code>")
    if host == "files":
        return 200, html, page("دانلودها", '<h1>دانلودها</h1><a href="/dl/pytorch-2.5.zip">بستهٔ فشرده</a><a href="http://192.168.1.1/">مودم</a>')
    if host == "robots":
        return 200, html, page("محدود", '<p>صفحهٔ آزاد</p><a href="/private/pytorch.html">pytorch</a>')
    if host == "pause":
        n = int(route.strip("/p") or 0)
        if n >= 60:
            return 200, html, page("پایان", "<p>کلیدواژهٔ پایان‌زنجیره اینجاست: zanjirak</p>")
        return 200, html, page(f"برگهٔ {n}", f'<p>شمارهٔ {n} از یک زنجیره</p><a href="/p{n + 1}">بعد</a>')
    return 404, html, page("404", "<p>یافت نشد</p>")


async def web(reader: asyncio.StreamReader, writer: asyncio.StreamWriter) -> None:
    try:
        head = (await reader.readuntil(b"\r\n\r\n")).decode("latin-1")
        path = head.split(" ")[1]
        fields = {k.lower(): v.strip() for k, _, v in (r.partition(":") for r in head.split("\r\n")[1:])}
        host = fields.get("host", "").split(":")[0].removeprefix("www.").removesuffix(".test")
        requests.append((host, path, fields.get("user-agent", "")))
        connections[host] += 1
        if host == "flaky" and connections[host] <= 6:
            return
        if host == "slow":
            await asyncio.sleep(12)
            answer = 200, "text/html; charset=utf-8", page("سایت کند", f"<h1>بالاخره باز شد</h1><p>{STORY}</p>")
        elif host == "drip":        # starts well and never finishes
            writer.write(b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: 900000\r\n\r\n")
            writer.write(f"<html><head><title>قطره‌ای</title></head><body><h1>آغاز صفحه</h1><p>{STORY}</p>".encode())
            for _ in range(400):
                writer.write(b" ")
                await writer.drain()
                await asyncio.sleep(1)
            return
        else:
            answer = respond(host, path)
        status, kind, body = answer
        data = body.encode()
        writer.write(f"HTTP/1.1 {status} X\r\nContent-Type: {kind}\r\nContent-Length: {len(data)}\r\nConnection: close\r\n\r\n".encode() + data)
        await writer.drain()
    except (ConnectionError, asyncio.IncompleteReadError, IndexError):
        pass
    finally:
        writer.close()


def certificates(folder: Path) -> dict[str, ssl.SSLContext]:
    """A throw-away CA, two valid foreign names and one self-signed impostor."""
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.x509.oid import NameOID

    def make(name: str, issuer=None, key_of_issuer=None):
        key = ec.generate_private_key(ec.SECP256R1())
        subject = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, name)])
        now = datetime.datetime.now(datetime.timezone.utc)
        cert = (x509.CertificateBuilder().subject_name(subject).issuer_name(issuer or subject).public_key(key.public_key())
                .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(1)).not_valid_after(now + datetime.timedelta(9))
                .add_extension(x509.SubjectAlternativeName([x509.DNSName(name)]), False)
                .add_extension(x509.BasicConstraints(ca=name == "ca", path_length=None), True).sign(key_of_issuer or key, hashes.SHA256()))
        file = folder / f"{name}.pem"
        file.write_bytes(cert.public_bytes(serialization.Encoding.PEM) + key.private_bytes(
            serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8, serialization.NoEncryption()))
        return file, subject, key

    ca, subject, ca_key = make("ca")
    contexts = {}
    for name, signed in (("anchor-a.org", True), ("anchor-b.org", True), ("anchor-c.org", False), ("selfsigned.test", False)):
        file, *_ = make(name, subject if signed else None, ca_key if signed else None)
        contexts[name] = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        contexts[name].load_cert_chain(file)
    contexts["ca"] = str(ca)
    return contexts


async def start(folder: Path) -> dict:
    loop = asyncio.get_running_loop()
    contexts = certificates(folder)
    for number in (1, 2):
        await loop.create_datagram_endpoint(lambda n=number: Dns(n), local_addr=(f"127.0.0.{number}", 5300))
    for ip in (WEB, TLS):
        await asyncio.start_server(web, ip, 80)
    await asyncio.start_server(web, TLS, 443, ssl=contexts["selfsigned.test"])
    # a middlebox that accepts every connection but cannot prove who it is
    await asyncio.start_server(lambda r, w: None, "127.0.2.3", 443, ssl=contexts["anchor-c.org"])
    return contexts


async def international(contexts: dict) -> list[asyncio.Server]:
    """The outside world comes back."""
    return [await asyncio.start_server(lambda r, w: None, ip, 443, ssl=contexts[name])
            for name, ip in (("anchor-a.org", "127.0.2.1"), ("anchor-b.org", "127.0.2.2"))]

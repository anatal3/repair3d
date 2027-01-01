"""All network access. Three ways out, each with explicitly chosen resolvers:

1. python-httpx with a network backend that connects only to addresses found by dnspython
   on our resolver list (the operating system resolver is never used);
2. ProjectDiscovery dnsx and httpx, always started with -r and -duc (katana is not used: in
   engine/test_leaks.py it queried the system resolver despite -r);
3. Chromium (Playwright), which has no network of its own: every request is answered by (1).
"""
from __future__ import annotations

import json
import os
import queue
import re
import shutil
import ssl
import subprocess
import tempfile
import threading
import time
from concurrent.futures import Future, ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.parse import urljoin, urlsplit

import dns.exception
import dns.resolver
import httpcore
import httpx

from classify import Fetch
from config import BUNDLE, FILE_EXT, USER_AGENT, VAR, active_resolvers, as_ip, canonical, host_of, is_filter_ip
from extract import decode, parse

MAX_BODY = 4_000_000
TEXTUAL = re.compile(r"text/|html|json|xml|javascript|^$", re.I)


class NotAllowed(Exception):
    pass


class FilterAddress(Exception):
    def __init__(self, ip): super().__init__(ip); self.ip = ip


class Resolver:
    def __init__(self, store):
        self.store, self.cache, self.lock = store, {}, threading.Lock()
        self.pool = ThreadPoolExecutor(128, thread_name_prefix="dns")
        self.silent: dict[str, tuple[int, float]] = {}   # resolver -> (timeouts in a row, last time)

    def _ask(self, server: str, host: str) -> tuple[list[str], str]:
        r = dns.resolver.Resolver(configure=False)
        ip, _, port = server.partition(":") if server.count(":") == 1 else (server, "", "")
        r.nameservers, r.lifetime, r.timeout = [ip], 6, 3
        if port:
            r.port = int(port)
        try:
            ips = [a.to_text() for a in r.resolve(host, "A", raise_on_no_answer=False, search=False)]
            out = "ok" if ips else "no A record"
        except dns.resolver.NXDOMAIN:
            ips, out = [], "NXDOMAIN"
        except dns.exception.DNSException as e:
            ips, out = [], type(e).__name__
        bad = out in ("LifetimeTimeout", "Timeout", "NoNameservers")
        self.silent[server] = (self.silent.get(server, (0, 0))[0] + 1 if bad else 0, time.time())
        self.store.log("dns", "dnspython", host, server, out)
        return ips, out

    def lookup(self, host: str, fresh: bool = False) -> tuple[list[str], str]:
        """First real answer wins. With fresh=True (a retry) every resolver is heard and the answers are merged."""
        if as_ip(host):
            return [host], "literal"
        with self.lock:
            hit = self.cache.get(host)
            if hit and not fresh and time.time() - hit[0] < (600 if hit[1] else 60):
                return hit[1], hit[2]
        servers = active_resolvers(self.store.settings())
        if not fresh:   # skip resolvers that have just been silent several times, unless nothing else is left
            alive = [x for x in servers if not (self.silent.get(x, (0, 0))[0] >= 3 and time.time() - self.silent[x][1] < 60)]
            servers = alive or servers
        answers = []
        for done in as_completed([self.pool.submit(self._ask, x, host) for x in servers]):
            answers.append(done.result())
            if not fresh and any(not is_filter_ip(i) for i in answers[-1][0]):
                break
        ips = list(dict.fromkeys(ip for a, _ in answers for ip in a))
        ips.sort(key=is_filter_ip)
        note = "" if ips else "DNS: " + ", ".join(sorted({o for _, o in answers}))
        with self.lock:
            self.cache[host] = (time.time(), ips, note)
        return ips, note


class Backend(httpcore.SyncBackend):
    """httpcore backend that never calls the OS resolver."""
    def __init__(self, net): self.net = net

    def connect_tcp(self, host, port, timeout=None, local_address=None, socket_options=None):
        net, name = self.net, host.removeprefix("www.")
        verdict, why = net.policy.check(f"http://{host}/")
        if verdict == "no":
            raise NotAllowed(why)
        ips, note = net.dns.lookup(host)
        if not ips:
            raise httpcore.ConnectError(note)
        usable = [ip for ip in ips if not is_filter_ip(ip) and net.policy.ip_ok(name, ip, verdict)]
        if not usable:
            bad = next((ip for ip in ips if is_filter_ip(ip)), None)
            if bad:
                raise FilterAddress(bad)
            raise NotAllowed("resolves outside Iranian address ranges")
        last = None
        for ip in usable[:3]:
            try:
                s = super().connect_tcp(ip, port, timeout, local_address, socket_options)
                net.seen.ip = ip
                net.store.log("tcp", "python-httpx", host, f"{ip}:{port}", "connected")
                return s
            except (httpcore.ConnectError, httpcore.ConnectTimeout) as e:
                last = e
                net.store.log("tcp", "python-httpx", host, f"{ip}:{port}", type(e).__name__)
        raise last


def lenient_tls() -> ssl.SSLContext:
    """Expired or self-signed certificates and old TLS are common in a shutdown; they must not mean 'dead'."""
    ctx = ssl.create_default_context()
    ctx.check_hostname, ctx.verify_mode = False, ssl.CERT_NONE
    ctx.minimum_version = ssl.TLSVersion.TLSv1
    ctx.set_ciphers("ALL:@SECLEVEL=0")
    ctx.options |= getattr(ssl, "OP_LEGACY_SERVER_CONNECT", 0x4)
    return ctx


class HostPacer:
    """One request at a time per host, spaced by the configured delay, Crawl-delay or Retry-After."""
    def __init__(self, store):
        self.store, self.next, self.extra, self.lock = store, {}, {}, threading.Lock()

    def wait(self, host: str):
        with self.lock:
            now = time.time()
            at = max(now, self.next.get(host, 0))
            self.next[host] = at + max(float(self.store.settings()["host_delay"]), self.extra.get(host, 0))
        time.sleep(max(0, min(at - now, 120)))

    def penalise(self, host: str, seconds: float):
        with self.lock:
            self.next[host] = max(self.next.get(host, 0), time.time() + min(seconds, 600))


class Net:
    def __init__(self, store, policy):
        self.store, self.policy = store, policy
        self.dns, self.pacer, self.seen = Resolver(store), HostPacer(store), threading.local()
        self.transport = httpx.HTTPTransport(verify=lenient_tls(), trust_env=False, limits=httpx.Limits(max_connections=128, max_keepalive_connections=32, keepalive_expiry=15))
        self.transport._pool._network_backend = Backend(self)
        self.browser = Browser(self)

    # --- plain HTTP ----------------------------------------------------
    def fetch(self, url: str, timeout: float = 30, pace: bool = True, method: str = "GET", headers: dict | None = None, data: bytes | None = None, files: bool = False) -> Fetch:
        """GET with policy-checked redirects. Keeps whatever arrived if the transfer breaks midway."""
        url, start, hops = canonical(url), time.time(), 0
        client = httpx.Client(transport=self.transport, trust_env=False, timeout=httpx.Timeout(timeout, connect=min(timeout, 25)))
        while True:
            verdict, why = self.policy.check(url)
            if verdict == "no":
                return Fetch(url, error=f"اجازهٔ اتصال ندارد: {why}", tool="policy")
            host = host_of(url)
            if pace:
                self.pacer.wait(host)
            self.seen.ip, out = "", Fetch(url, tool="python-httpx")
            began = time.time()
            try:
                hdr = {"User-Agent": USER_AGENT, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8", "Accept-Language": "fa,en;q=0.7", **(headers or {})}
                with client.stream(method, url, headers=hdr, content=data) as r:
                    out.status, out.content_type = r.status_code, r.headers.get("content-type", "")
                    out.headers = dict(r.headers)
                    out.is_file = r.status_code < 300 and (not TEXTUAL.search(out.content_type) or "attachment" in r.headers.get("content-disposition", ""))
                    if files or not out.is_file:
                        got = []
                        try:
                            size = 0
                            for chunk in r.iter_bytes():
                                got.append(chunk); size += len(chunk)
                                if size > MAX_BODY or time.time() - began > timeout * 2:
                                    out.partial = True
                                    break
                        except (httpx.HTTPError, httpcore.NetworkError, httpcore.ProtocolError):
                            out.partial = True
                        out.body = b"".join(got)
            except FilterAddress as e:
                out.ip, out.error = e.ip, "filter address"
                return out
            except NotAllowed as e:
                out.error, out.tool = f"اجازهٔ اتصال ندارد: {e}", "policy"
                return out
            except (httpx.HTTPError, httpcore.NetworkError, httpcore.TimeoutException, ssl.SSLError, OSError, ValueError) as e:
                out.error = (str(e) or type(e).__name__)[:200]
            out.ip, out.seconds = getattr(self.seen, "ip", ""), time.time() - start
            if out.error:
                self.store.log("http", "python-httpx", host, out.ip, out.error)
                return out
            self.store.log("http", "python-httpx", host, out.ip, f"HTTP {out.status}")
            if out.status in (429, 503):
                try:
                    self.pacer.penalise(host, float(out.headers.get("retry-after", 30)))
                except ValueError:
                    self.pacer.penalise(host, 60)
            out.html = decode(out.body, out.content_type) if not out.is_file else ""
            target = ""
            if out.status in (301, 302, 303, 307, 308) and out.headers.get("location"):
                target = canonical(urljoin(url, out.headers["location"]))
            elif out.html and len(out.html) < 4000:
                page = parse(out.html, url)
                if page.refresh and page.refresh != url and len(page.text) < 300:
                    target = page.refresh
            if not target or method != "GET" or hops >= 8:
                return out
            t_host = urlsplit(target).hostname or ""
            if is_filter_ip(t_host) or t_host.removeprefix("www.") in ("peyvandha.ir", "internet.ir"):
                out.url = target
                return out
            if self.policy.check(target)[0] == "no":
                out.error = f"انتقال به نشانی غیرمجاز: {t_host}"
                return out
            url, hops = target, hops + 1

    # --- ProjectDiscovery tools -----------------------------------------
    def tool(self, name: str) -> str | None:
        p = BUNDLE / "bin" / name
        return str(p) if p.is_file() and os.access(p, os.X_OK) else None

    def _pd(self, name: str, args: list[str], lines: list[str], timeout: float) -> list[dict]:
        exe = self.tool(name)
        if not exe or not lines:
            return []
        home = VAR / "toolhome"
        home.mkdir(parents=True, exist_ok=True)
        env = {"HOME": str(home), "PATH": "/usr/bin:/bin", "NO_PROXY": "*", "LANG": "C.UTF-8"}
        with tempfile.TemporaryDirectory() as tmp:
            hosts, res, out = Path(tmp, "in"), Path(tmp, "resolvers"), Path(tmp, "out")
            hosts.write_text("\n".join(lines) + "\n")
            res.write_text("\n".join(r if r.count(":") == 1 else r + ":53" for r in active_resolvers(self.store.settings())) + "\n")
            with out.open("wb") as sink:
                try:
                    subprocess.run([exe, "-list", str(hosts), "-r", str(res), "-duc", "-silent", "-nc", *args],
                                   stdin=subprocess.DEVNULL, stdout=sink, stderr=subprocess.DEVNULL, timeout=timeout, env=env, cwd=tmp)
                except subprocess.TimeoutExpired:
                    pass  # keep what was written
            rows = []
            for line in out.read_text("utf-8", "replace").splitlines():
                try:
                    rows.append(json.loads(line))
                except json.JSONDecodeError:
                    continue
            return rows

    def dnsx(self, hosts: list[str]) -> dict[str, list[str]]:
        rows = self._pd("dnsx", ["-a", "-json", "-retry", "2", "-t", "40", "-rl", "80"], hosts, 60 + len(hosts))
        found = {r["host"]: r.get("a") or [] for r in rows if r.get("host")}
        self.store.log("dns", "dnsx", f"{len(hosts)} hosts (batch)", ",".join(active_resolvers(self.store.settings())), f"{len(found)} answered")
        return found

    def pd_httpx(self, urls: list[str], timeout: int = 25) -> dict[str, Fetch]:
        allowed = [u for u in urls if self.policy.check(u)[0] == "ok"]
        rows = self._pd("httpx", ["-json", "-irr", "-fhr", "-maxr", "5", "-nfs", "-timeout", str(timeout), "-retries", "1", "-t", "25", "-rl", "40",
                                  "-random-agent=false", "-H", f"User-Agent: {USER_AGENT}", "-rstr", str(MAX_BODY), "-no-stdin", "-auth=false"], allowed, 60 + len(allowed) * 3)
        out = {}
        for r in rows:
            if not r.get("status_code"):
                continue
            head = r.get("header") or {}
            f = Fetch(url=canonical(r.get("final_url") or r.get("url") or r["input"]), status=int(r["status_code"]), content_type=r.get("content_type") or "",
                      html=r.get("body") or "", seconds=duration(r.get("time") or "0s"), ip=r.get("host_ip") or "", tool="pd-httpx", headers={k: str(v) for k, v in head.items()})
            f.is_file = f.status < 300 and not TEXTUAL.search(f.content_type)
            out[r["input"]] = f
            self.store.log("http", "pd-httpx", host_of(f.url), f.ip, f"HTTP {f.status}")
        return out


def duration(value: str) -> float:
    """Go duration ('1.53ms', '1m2.5s') -> seconds."""
    unit = {"h": 3600, "m": 60, "s": 1, "ms": 1e-3, "µs": 1e-6, "us": 1e-6, "ns": 1e-9}
    return sum(float(n) * unit[u] for n, u in re.findall(r"([\d.]+)(ms|µs|us|ns|h|m|s)", str(value)))


class Browser:
    """Headless Chromium on its own thread. It cannot resolve or connect: each request is fulfilled by Net.fetch."""
    def __init__(self, net):
        self.net, self.jobs, self.thread, self.error, self.sandbox = net, queue.Queue(), None, "", None
        self.lock = threading.Lock()

    @staticmethod
    def executable() -> str | None:
        if os.getenv("JOSTAR_BROWSER_PATH"):
            return os.environ["JOSTAR_BROWSER_PATH"]
        return next((str(p) for p in sorted((BUNDLE / "browser").glob("*/chrome-linux/headless_shell"))), None) or shutil.which("chromium")

    def available(self) -> bool:
        return bool(self.executable()) and not self.error

    def render(self, url: str, timeout: float = 60) -> Fetch:
        if not self.available():
            return Fetch(url, error="مرورگر headless در دسترس نیست: " + (self.error or "در بسته نیست"), tool="chromium")
        with self.lock:
            if not self.thread or not self.thread.is_alive():
                self.thread = threading.Thread(target=self._loop, daemon=True, name="browser")
                self.thread.start()
        done: Future = Future()
        self.jobs.put((url, timeout, done))
        try:
            return done.result(timeout * 2 + 60)
        except Exception as e:  # noqa: BLE001 - reported, never treated as a dead site
            return Fetch(url, error=f"headless: {str(e)[:160]}", tool="chromium")

    def _launch(self, pw, env, args):
        """Use Chromium's own sandbox; fall back only where the system forbids it, and say so in the report."""
        for sandbox in (True, False):
            try:
                chrome = pw.chromium.launch(executable_path=self.executable(), headless=True, env=env, args=args, chromium_sandbox=sandbox)
                self.sandbox = sandbox
                return chrome
            except Exception:  # noqa: BLE001
                if not sandbox:
                    raise

    def _loop(self):
        from playwright.sync_api import sync_playwright
        env = dict(os.environ)
        libs = BUNDLE / "browser" / "libs"
        missing = subprocess.run(["ldd", self.executable()], capture_output=True, text=True).stdout.count("not found")
        if missing and libs.is_dir():   # bundled copies only where the system lacks them
            env["LD_LIBRARY_PATH"] = str(libs) + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")
        try:
            with sync_playwright() as pw:
                chrome = self._launch(pw, env, [
                    "--host-resolver-rules=MAP * ~NOTFOUND", "--no-proxy-server", "--disable-background-networking", "--disable-component-update",
                    "--disable-sync", "--no-first-run", "--disable-default-apps", "--disable-domain-reliability", "--no-pings",
                    "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"])
                while True:
                    try:
                        url, timeout, done = self.jobs.get(timeout=300)
                    except queue.Empty:
                        chrome.close()
                        return
                    try:
                        done.set_result(self._render(chrome, url, timeout))
                    except Exception as e:  # noqa: BLE001
                        done.set_exception(e)
                        if not chrome.is_connected():
                            return
        except Exception as e:  # noqa: BLE001 - e.g. missing system library
            self.error = str(e).strip().splitlines()[0][:300] if str(e).strip() else type(e).__name__
            while not self.jobs.empty():
                self.jobs.get()[2].set_exception(RuntimeError(self.error))

    def _render(self, chrome, url: str, timeout: float) -> Fetch:
        ctx = chrome.new_context(accept_downloads=False, ignore_https_errors=True, user_agent=USER_AGENT, locale="fa-IR", service_workers="block")
        page, start, main, failed = ctx.new_page(), time.time(), {}, []

        def handle(route):
            req = route.request
            # Images, media and fonts are not needed to read a page; foreign hosts are refused by policy.
            if req.resource_type in ("image", "media", "font") or req.method not in ("GET", "POST") or time.time() - start > timeout * 1.5:
                return route.abort()
            keep = {k: v for k, v in req.headers.items() if k in ("accept", "content-type", "referer", "x-requested-with", "origin", "cookie")}
            f = self.net.fetch(req.url, timeout=min(timeout, 30), pace=False, method=req.method, headers=keep, data=req.post_data_buffer, files=True)
            if req.is_navigation_request() and req.frame == page.main_frame:
                main["f"] = f
            if f.error or not f.status:
                failed.append(req.url)
                return route.abort()
            head = {k: v for k, v in f.headers.items() if k.lower() not in ("content-encoding", "content-length", "transfer-encoding", "connection", "location")}
            route.fulfill(status=f.status if f.status not in (301, 302, 303, 307, 308) else 200, headers=head, body=f.body)

        try:
            ctx.route("**/*", handle)
            try:
                page.goto(url, wait_until="domcontentloaded", timeout=timeout * 1000)
                page.wait_for_load_state("networkidle", timeout=15000)
            except Exception:  # noqa: BLE001 - use whatever has been rendered so far
                pass
            f = main.get("f") or Fetch(url, error="صفحه در مرورگر باز نشد")
            out = Fetch(url=f.url, status=f.status, content_type=f.content_type, ip=f.ip, tool="chromium", error=f.error, seconds=time.time() - start, headers=f.headers, partial=bool(failed))
            if not f.error:
                out.html = page.content()
            self.net.store.log("browser", "chromium", host_of(url), f.ip, f"HTTP {f.status}" if f.status else "no answer")
            return out
        finally:
            ctx.close()


def is_file_url(url: str) -> bool:
    return bool(FILE_EXT.search(urlsplit(url).path))

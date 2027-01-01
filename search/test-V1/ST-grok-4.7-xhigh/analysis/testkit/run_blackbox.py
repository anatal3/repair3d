#!/usr/bin/env python3
"""Shared black-box kit for the 15 shutdown-search implementations.

Lives outside the implementations. Serves local mock pages only, then asks each
implementation's own classify/verify/search code to judge them.

Evidence levels written into the JSON:
  VERIFIED-E2E      implementation fetched the mock URL itself and decided
  VERIFIED-CLASSIFY implementation's judge ran on bytes this kit fetched
  VERIFIED-POLICY   implementation's allow/normalize/override function ran
  SKIPPED           could not execute; reason recorded (not guessed)

Does not run an implementation's own acceptance tests.
Does not write into an implementation's var/ or the app database.
Outgoing connects and DNS lookups are logged and refused unless they target
127.0.0.1 / localhost. That refusal is itself recorded.
"""
from __future__ import annotations

import json
import os
import socket
import subprocess
import sys
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
SEARCH = Path(os.environ.get("SEARCH_ROOT", "/tmp/repair3d/search"))
PYLIBS = os.environ.get("PYLIBS", "/tmp/pylibs")
RESULTS = ROOT / "results"
ESBUILD = os.environ.get("ESBUILD", "/app/node_modules/esbuild/bin/esbuild")
NODE = os.environ.get("NODE", "node")

HEALTHY = """<!doctype html><html lang="fa"><head><title>آزمایشگاه سالم</title></head>
<body><h1>آزمایشگاه سالم</h1>
<p>این یک صفحهٔ عمومی و سالم است با متن کافی برای نمایه‌سازی. خدمات محلی، مستندات و کتابخانه.</p>
<p>Healthy public page with its own readable content and a local title.</p>
<a href="/healthy-more">ادامه</a></body></html>"""

SLOW = """<!doctype html><html><head><title>صفحه کند</title></head>
<body><h1>صفحهٔ کند اما باز</h1>
<p>محتوای خود سایت است و فقط دیر رسیده است. Slow but the site's own content opened.</p>
<a href="/healthy">home</a></body></html>"""

INCOMPLETE = """<!doctype html><html><head><title>ناقص</title>
<link rel="stylesheet" href="/missing.css">
</head><body><h1>صفحه با دارایی خراب</h1>
<p>محتوای اصلی سایت خوانده می‌شود حتی اگر فایل‌های جانبی باز نشوند. broken-asset asset-error</p>
<img src="/missing.png" alt="missing">
<script src="/missing.js"></script>
<a href="/healthy">home</a></body></html>"""

CAPTCHA = """<!doctype html><html><head><title>Verify you are human</title></head>
<body><div class="g-recaptcha"></div><p>Please complete the captcha. من ربات نیستم.</p></body></html>"""

FORBIDDEN = """<!doctype html><html><head><title>403</title></head><body><h1>403 Forbidden</h1><p>access denied</p></body></html>"""

FILTERED = """<!doctype html><html><head><title>Blocked</title></head><body>
<iframe src="http://10.10.34.36/?type=Invalid%20Site&amp;policy=MainPolicy"></iframe>
<p>دسترسی به این سایت امکان پذیر نمی باشد</p></body></html>"""

ARTICLE = """<!doctype html><html><head><title>گزارش فیلترینگ</title></head><body>
<h1>گزارشی دربارهٔ فیلترینگ</h1>
<p>""" + ("این مقاله دربارهٔ نحوهٔ کار صفحهٔ فیلترینگ است و نشانی 10.10.34.36 را فقط نقل می‌کند. " * 40) + """</p>
<p>The word captcha appears here only as journalism, not as a challenge. A long article must stay Working.</p>
<a href="/healthy">منبع</a><a href="/d0">دیگر</a><a href="/pkg/pytorch">پیوند</a>
<a href="/fa">فارسی</a><a href="/chain">chain</a>
</body></html>"""

FA = """<!doctype html><html lang="fa"><head><title>کتاب‌خانه</title></head><body>
<h1>کتاب‌خانهٔ محلی</h1>
<p>این صفحه دربارهٔ کتاب‌خانه و نرم‌افزار است. واژهٔ pytorch هم برای آزمون دوم اینجاست.</p>
<a href="/pkg/pytorch">pytorch</a></body></html>"""

def chain(n: int, nxt: str, extra: str = "") -> str:
    return f"""<!doctype html><html><head><title>depth {n}</title></head><body>
<h1>گام {n}</h1><p>صفحهٔ میانی شماره {n}. هنوز واژهٔ هدف اینجا نیست. {extra}</p>
<p>{"متن پرکننده برای اینکه صفحه خالی یا پوسته حساب نشود. " * 8}</p>
<a href="{nxt}">next</a></body></html>"""

PYTORCH = """<!doctype html><html><head><title>pytorch folder</title></head><body>
<h1 id="pytorch">pytorch</h1>
<p>This is the exact pytorch folder inside the package repository. بستهٔ pytorch اینجاست.</p>
<p>""" + ("documentation mirror listing for pytorch wheels and source. " * 6) + """</p>
</body></html>"""

PAGES = {
    "/healthy": (200, "text/html; charset=utf-8", HEALTHY, 0),
    "/healthy-more": (200, "text/html; charset=utf-8", "<html><body><h1>more</h1><p>another healthy page with enough text to count as content.</p></body></html>", 0),
    "/slow": (200, "text/html; charset=utf-8", SLOW, 3.2),
    "/incomplete": (200, "text/html; charset=utf-8", INCOMPLETE, 0),
    "/missing.css": (404, "text/css", "missing", 0),
    "/missing.png": (404, "image/png", "missing", 0),
    "/missing.js": (404, "text/javascript", "missing", 0),
    "/captcha": (200, "text/html; charset=utf-8", CAPTCHA, 0),
    "/forbidden": (403, "text/html; charset=utf-8", FORBIDDEN, 0),
    "/filtered": (200, "text/html; charset=utf-8", FILTERED, 0),
    "/article": (200, "text/html; charset=utf-8", ARTICLE, 0),
    "/fa": (200, "text/html; charset=utf-8", FA, 0),
    "/d0": (200, "text/html; charset=utf-8", chain(0, "/d1"), 0),
    "/d1": (200, "text/html; charset=utf-8", chain(1, "/d2"), 0),
    "/d2": (200, "text/html; charset=utf-8", chain(2, "/d3"), 0),
    "/d3": (200, "text/html; charset=utf-8", chain(3, "/pkg/pytorch"), 0),
    "/pkg/pytorch": (200, "text/html; charset=utf-8", PYTORCH, 0),
}


class Handler(BaseHTTPRequestHandler):
    requests: list = []

    def do_GET(self):  # noqa: N802
        path = self.path.split("?", 1)[0]
        Handler.requests.append({"path": path, "host": self.headers.get("Host"), "ua": (self.headers.get("User-Agent") or "")[:80]})
        status, ctype, body, delay = PAGES.get(path, (404, "text/plain", "missing " + path, 0))
        if delay:
            time.sleep(delay)
        raw = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Connection", "close")
        self.end_headers()
        self.wfile.write(raw)

    def log_message(self, fmt, *args):
        return


def start_mock() -> tuple[ThreadingHTTPServer, int]:
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def start_blackhole() -> int:
    sock = socket.socket()
    sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    sock.bind(("127.0.0.1", 0))
    sock.listen(64)
    port = sock.getsockname()[1]

    def loop():
        while True:
            try:
                conn, _ = sock.accept()
            except OSError:
                return
            # Accept and never send a byte. The client should time out.
            threading.Thread(target=lambda c=conn: (time.sleep(30), c.close()), daemon=True).start()

    threading.Thread(target=loop, daemon=True).start()
    return port


def closed_port() -> int:
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    return port


def fetch(url: str, timeout: float = 8) -> tuple[int, str, float]:
    started = time.perf_counter()
    try:
        with urlopen(Request(url, headers={"User-Agent": "analysis-testkit"}), timeout=timeout) as res:
            body = res.read(500_000).decode("utf-8", "replace")
            return res.status, body, time.perf_counter() - started
    except HTTPError as err:
        body = err.read(200_000).decode("utf-8", "replace")
        return err.code, body, time.perf_counter() - started


# ---------------------------------------------------------------------------
# Child: one implementation, isolated process
# ---------------------------------------------------------------------------

def install_guard(log: list) -> None:
    orig_connect = socket.socket.connect
    orig_gai = socket.getaddrinfo

    def allowed(host: str) -> bool:
        host = (host or "").strip("[]")
        if host in {"127.0.0.1", "::1", "localhost", ""}:
            return True
        try:
            return socket.inet_aton(host) and host.startswith("127.")
        except OSError:
            return False

    def connect(self, address):  # type: ignore
        host = address[0] if isinstance(address, tuple) else str(address)
        port = address[1] if isinstance(address, tuple) and len(address) > 1 else None
        log.append({"op": "connect", "host": str(host), "port": port})
        if not allowed(str(host)):
            raise OSError(101, f"testkit refused connect to {host}")
        return orig_connect(self, address)

    def gai(host, port, *args, **kwargs):
        log.append({"op": "getaddrinfo", "host": str(host), "port": port})
        if not allowed(str(host)):
            try:
                socket.inet_aton(str(host).strip("[]"))
            except OSError:
                raise socket.gaierror(8, f"testkit refused DNS for {host}")
        return orig_gai(host, port, *args, **kwargs)

    socket.socket.connect = connect  # type: ignore
    socket.getaddrinfo = gai  # type: ignore


def norm_status(value) -> str:
    text = str(value or "").lower()
    if text in {"working", "content", "ok", "alive"}:
        return "working"
    if text in {"shell"}:
        return "working"
    if "filter" in text:
        return "filtered"
    if text in {"unknown", "answered", "challenge"}:
        return "unknown"
    if text in {"unreachable", "noanswer", "failed", "silent", "dead"}:
        return "unreachable"
    return text


def flags_of(obj) -> list:
    if obj is None:
        return []
    if isinstance(obj, dict):
        raw = obj.get("flags") or obj.get("health_flags") or []
        extra = []
        reason = str(obj.get("reason") or obj.get("status_reason") or "").lower()
        if obj.get("slow") or obj.get("isSlow") or "slow" in reason:
            extra.append("slow")
        if obj.get("incomplete") or obj.get("isIncomplete") or "incomplete" in reason:
            extra.append("incomplete")
        if isinstance(raw, str):
            raw = [x for x in raw.split(",") if x]
        return list(raw) + extra
    raw = getattr(obj, "flags", None)
    out = list(raw) if raw else []
    if getattr(obj, "slow", False):
        out.append("slow")
    if getattr(obj, "incomplete", False):
        out.append("incomplete")
    return out


def status_of(obj) -> str:
    if obj is None:
        return ""
    if isinstance(obj, dict):
        return norm_status(obj.get("status") or obj.get("kind") or obj.get("outcome"))
    for attr in ("status", "kind", "outcome"):
        if hasattr(obj, attr):
            return norm_status(getattr(obj, attr))
    if isinstance(obj, tuple) and obj:
        return norm_status(obj[0])
    return norm_status(obj)


def add_case(cases: list, name: str, expected: str, obj, evidence: str, note: str = "", elapsed=None):
    got = status_of(obj)
    flags = flags_of(obj)
    reason = ""
    if isinstance(obj, dict):
        reason = str(obj.get("reason") or obj.get("status_reason") or "")[:240]
    else:
        reason = str(getattr(obj, "reason", "") or "")[:240]
    ok = got == expected
    if expected == "working+slow":
        ok = got == "working" and "slow" in flags
    elif expected == "working+incomplete":
        ok = got == "working" and "incomplete" in flags
    elif expected == "working-not-filtered":
        ok = got == "working"
    cases.append({
        "name": name,
        "expected": expected,
        "got": got,
        "flags": flags,
        "reason": reason,
        "ok": ok,
        "evidence": evidence,
        "note": note,
        "elapsed": elapsed,
    })


def load_cases(base: str) -> dict:
    out = {}
    for path in ("/healthy", "/slow", "/incomplete", "/captcha", "/forbidden", "/filtered", "/article", "/fa", "/pkg/pytorch"):
        status, body, elapsed = fetch(base + path, timeout=8)
        out[path] = {"status": status, "body": body, "elapsed": elapsed, "url": base + path}
    return out


def child(impl: str) -> dict:
    base = os.environ["MOCK_BASE"]
    blackhole = int(os.environ["BLACKHOLE_PORT"])
    closed = int(os.environ["CLOSED_PORT"])
    log: list = []
    started = time.perf_counter()
    result = {"impl": impl, "evidence": "SKIPPED", "cases": [], "notes": [], "outgoing": [], "error": None, "ram_kb": None, "seconds": None}
    sys.path.insert(0, PYLIBS)
    try:
        result.update(run_impl(impl, base, blackhole, closed, log))
    except Exception:
        result["error"] = traceback.format_exc()[-2000:]
        result["evidence"] = "SKIPPED"
    result["outgoing"] = log
    result["seconds"] = round(time.perf_counter() - started, 3)
    try:
        for line in open("/proc/self/status", encoding="utf-8"):
            if line.startswith("VmHWM:"):
                result["ram_kb"] = int(line.split()[1])
    except OSError:
        pass
    return result


def run_impl(impl: str, base: str, blackhole: int, closed: int, log: list) -> dict:
    folder = SEARCH / impl
    if impl == "S-claude-fable-5.2-high":
        return classify_roozaneh(folder / "engine", base, "roozaneh", log)
    if impl == "S-claude-opus-5.6-max(2)":
        return classify_roozaneh(folder / "engine", base, "roozaneh", log)
    if impl == "S-claude-opus-5.6-max":
        return classify_peyda(folder / "engine", base, log)
    if impl == "S-claude-opus-5.6-max(3)":
        return classify_opus3(folder / "engine", base, log)
    if impl == "S-claude-opus-5.6-max(4)":
        return classify_opus4(folder / "engine", base, log)
    if impl == "S-claude-opus-5.6-xhigh":
        return classify_xhigh(folder / "engine", base, log)
    if impl == "S-gemini-3.8-flash-high":
        return classify_g38(folder / "src/engine", base, log)
    if impl == "S-gemini-4-carbon-high":
        return classify_g4(folder, base, log)
    if impl == "S-claude-fable-5.2-max":
        return e2e_fable52max(folder, base, blackhole, closed, log)
    if impl == "S-mistral-5-flash-max":
        return e2e_mistral(folder, base, blackhole, log)
    return {
        "evidence": "SKIPPED",
        "cases": [],
        "notes": ["No Python entry point executed in this child. TypeScript path is run by the parent."],
    }


def fresh_modules(*names: str) -> None:
    for key in list(sys.modules):
        if key.split(".")[0] in names:
            del sys.modules[key]


def classify_roozaneh(engine_dir: Path, base: str, pkg: str, log: list) -> dict:
    sys.path.insert(0, str(engine_dir))
    fresh_modules(pkg)
    install_guard(log)
    pages = load_cases(base)
    from roozaneh.extract import parse
    from roozaneh.classify import judge
    from roozaneh.text import normalize
    cases = []

    def judge_page(path, status=None, elapsed=None):
        page = pages[path]
        parsed = parse(page["body"], page["url"])
        return judge(status if status is not None else page["status"], page["body"], parsed, page["url"])

    add_case(cases, "healthy", "working", judge_page("/healthy"), "VERIFIED-CLASSIFY")
    slow = judge_page("/slow")
    # elapsed is not an argument of this judge(); slow is decided by the fetcher.
    add_case(cases, "slow-html-only", "working", slow, "VERIFIED-CLASSIFY", note="judge() has no elapsed argument; slow tag is not decided here")
    add_case(cases, "incomplete-html-only", "working", judge_page("/incomplete"), "VERIFIED-CLASSIFY", note="asset failures are not visible to judge() without a fetcher")
    add_case(cases, "captcha", "unknown", judge_page("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", judge_page("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", judge_page("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", judge_page("/article"), "VERIFIED-CLASSIFY")
    silent = judge(0, "", parse("", base + "/silent"), base + "/silent")
    add_case(cases, "no-status", "unreachable", silent, "VERIFIED-CLASSIFY", note="status 0 is not unreachable in this function; verify.py decides that")
    variants = [normalize("کتاب‌خانه"), normalize("كتابخانه"), normalize("کتاب خانه"), normalize("كتاب‌خانه")]
    return {
        "evidence": "VERIFIED-CLASSIFY",
        "cases": cases,
        "notes": ["Persian normalize variants: " + " | ".join(variants), "equal=" + str(len(set(variants)) == 1)],
        "persian_equal": len(set(variants)) == 1,
    }


def classify_peyda(engine_dir: Path, base: str, log: list) -> dict:
    sys.path.insert(0, str(engine_dir))
    fresh_modules("peyda")
    install_guard(log)
    pages = load_cases(base)
    from peyda.classify import Attempt, judge
    cases = []

    def one(path, status=None, load_ms=50, failed_assets=0):
        page = pages[path]
        attempt = Attempt(
            url=page["url"], via="http", final_url=page["url"], status=page["status"] if status is None else status,
            html=page["body"], load_ms=load_ms, failed_assets=failed_assets,
        )
        return judge(attempt, slow_after=2.0)

    add_case(cases, "healthy", "working", one("/healthy"), "VERIFIED-CLASSIFY")
    add_case(cases, "slow", "working+slow", one("/slow", load_ms=9000), "VERIFIED-CLASSIFY", note="load_ms injected; page itself was fetched quickly by the kit")
    add_case(cases, "incomplete", "working+incomplete", one("/incomplete", failed_assets=2), "VERIFIED-CLASSIFY", note="failed_assets injected; judge does not fetch assets")
    add_case(cases, "captcha", "unknown", one("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", one("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", one("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", one("/article"), "VERIFIED-CLASSIFY")
    add_case(cases, "no-answer", "unreachable", judge(Attempt(url=base + "/none", via="http", status=0, html="", error="timeout")), "VERIFIED-CLASSIFY")
    return {"evidence": "VERIFIED-CLASSIFY", "cases": cases, "notes": ["slow/incomplete flags require the caller to pass timings or asset failures"]}


def classify_opus3(engine_dir: Path, base: str, log: list) -> dict:
    sys.path.insert(0, str(engine_dir))
    fresh_modules("rozaneh")
    install_guard(log)
    pages = load_cases(base)
    from rozaneh.extract import extract
    from rozaneh.classify import assess
    cases = []

    def one(path, ms=40, broken=0):
        page = pages[path]
        parsed = extract(page["body"], page["url"])
        return assess(parsed, page["body"], status=page["status"], final_url=page["url"], ms=ms, slow_ms=2000, broken_assets=broken)

    add_case(cases, "healthy", "working", one("/healthy"), "VERIFIED-CLASSIFY")
    add_case(cases, "slow", "working+slow", one("/slow", ms=9000), "VERIFIED-CLASSIFY", note="ms injected")
    add_case(cases, "incomplete", "working+incomplete", one("/incomplete", broken=2), "VERIFIED-CLASSIFY", note="broken_assets injected")
    add_case(cases, "captcha", "unknown", one("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", one("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", one("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", one("/article"), "VERIFIED-CLASSIFY")
    return {"evidence": "VERIFIED-CLASSIFY", "cases": cases, "notes": []}


def classify_opus4(engine_dir: Path, base: str, log: list) -> dict:
    sys.path.insert(0, str(engine_dir))
    fresh_modules("rozaneh")
    install_guard(log)
    pages = load_cases(base)
    from rozaneh.classify import Answer, judge
    cases = []

    def one(path, ms=40):
        page = pages[path]
        return judge(Answer(url=page["url"], final_url=page["url"], status=page["status"], body=page["body"], ms=ms))

    add_case(cases, "healthy", "working", one("/healthy"), "VERIFIED-CLASSIFY")
    slow = one("/slow", ms=9000)
    add_case(cases, "slow", "working+slow", slow, "VERIFIED-CLASSIFY", note="judge() stores no slow flag; ms is recorded but not turned into a tag here")
    add_case(cases, "incomplete-html-only", "working", one("/incomplete"), "VERIFIED-CLASSIFY", note="no incomplete flag in this judge()")
    add_case(cases, "captcha", "unknown", one("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", one("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", one("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", one("/article"), "VERIFIED-CLASSIFY")
    add_case(cases, "no-answer", "unreachable", judge(Answer(url=base + "/none", status=0, error="timeout")), "VERIFIED-CLASSIFY")
    return {"evidence": "VERIFIED-CLASSIFY", "cases": cases, "notes": ["kind content/shell mapped to working"]}


def classify_xhigh(engine_dir: Path, base: str, log: list) -> dict:
    sys.path.insert(0, str(engine_dir))
    fresh_modules("classify", "extract", "config")
    install_guard(log)
    pages = load_cases(base)
    from classify import Fetch, classify
    from extract import parse
    cases = []

    def one(path, seconds=0.05, partial=False):
        page = pages[path]
        parsed = parse(page["body"], page["url"])
        fetched = Fetch(url=page["url"], status=page["status"], html=page["body"], seconds=seconds, partial=partial)
        return classify(fetched, parsed, 2.0, "127.0.0.1")

    add_case(cases, "healthy", "working", one("/healthy"), "VERIFIED-CLASSIFY")
    add_case(cases, "slow", "working+slow", one("/slow", seconds=9), "VERIFIED-CLASSIFY", note="seconds injected")
    add_case(cases, "incomplete", "working+incomplete", one("/incomplete", partial=True), "VERIFIED-CLASSIFY", note="partial flag injected; HTML alone does not mark incomplete")
    add_case(cases, "captcha", "unknown", one("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", one("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", one("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", one("/article"), "VERIFIED-CLASSIFY")
    add_case(cases, "no-answer", "unreachable", classify(Fetch(url=base + "/none", status=0, error="timeout"), None, 2.0), "VERIFIED-CLASSIFY")
    return {"evidence": "VERIFIED-CLASSIFY", "cases": cases, "notes": ["noanswer mapped to unreachable"]}


def classify_g38(engine_dir: Path, base: str, log: list) -> dict:
    sys.path.insert(0, str(engine_dir))
    fresh_modules("detector", "verifier", "connectivity")
    install_guard(log)
    pages = load_cases(base)
    from detector import detect_health_tags, is_captcha_or_auth, is_content_filtered
    cases = []

    def decide(path, elapsed=0.1):
        page = pages[path]
        filtered, why = is_content_filtered(page["url"], page["url"], page["body"], page["status"])
        if filtered:
            return {"status": "filtered", "reason": why, "flags": []}
        unknown, uwhy = is_captcha_or_auth(page["status"], page["body"])
        if unknown:
            return {"status": "unknown", "reason": uwhy, "flags": []}
        if page["status"] in (200, 206) or (page["status"] < 400 and len(page["body"]) > 50):
            return {"status": "working", "reason": "detector rules", "flags": detect_health_tags(elapsed, page["body"], page["status"])}
        return {"status": "unknown", "reason": f"http {page['status']}", "flags": []}

    add_case(cases, "healthy", "working", decide("/healthy"), "VERIFIED-CLASSIFY")
    add_case(cases, "slow", "working+slow", decide("/slow", 3.2), "VERIFIED-CLASSIFY", note="elapsed injected; detector threshold is 2.5s")
    add_case(cases, "incomplete", "working+incomplete", decide("/incomplete"), "VERIFIED-CLASSIFY", note="page contains the literal markers broken-asset and asset-error")
    add_case(cases, "captcha", "unknown", decide("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", decide("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", decide("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", decide("/article"), "VERIFIED-CLASSIFY")
    notes = ["Combined detector.py functions the same way verifier.py does after a response exists. Did not call verify_site_sync: it queries domestic DNS resolvers before fetching."]
    return {"evidence": "VERIFIED-CLASSIFY", "cases": cases, "notes": notes}


def classify_g4(folder: Path, base: str, log: list) -> dict:
    sys.path.insert(0, str(folder))
    sys.path.insert(0, PYLIBS)
    fresh_modules("engine")
    install_guard(log)
    pages = load_cases(base)
    from engine.verifier import detect_filtering_in_content, detect_unknown_gate
    from engine.normalizer import normalize_persian_english
    cases = []

    def visible(html: str) -> str:
        import re
        text = re.sub(r"<script[\s\S]*?</script>", " ", html, flags=re.I)
        text = re.sub(r"<[^>]+>", " ", text)
        return re.sub(r"\s+", " ", text).strip()

    def decide(path):
        page = pages[path]
        text = visible(page["body"])
        filtered, why = detect_filtering_in_content(page["url"], page["body"], [])
        if filtered:
            return {"status": "filtered", "reason": str(why)[:200], "flags": []}
        unknown, uwhy = detect_unknown_gate(page["status"], page["body"], text)
        if unknown:
            return {"status": "unknown", "reason": str(uwhy)[:200], "flags": []}
        if 200 <= page["status"] < 400 and text:
            return {"status": "working", "reason": "no filter/unknown gate", "flags": []}
        if page["status"] >= 400:
            return {"status": "unknown", "reason": f"http {page['status']}", "flags": []}
        return {"status": "unknown", "reason": "empty", "flags": []}

    add_case(cases, "healthy", "working", decide("/healthy"), "VERIFIED-CLASSIFY")
    add_case(cases, "slow-html-only", "working", decide("/slow"), "VERIFIED-CLASSIFY", note="these two functions do not receive elapsed time")
    add_case(cases, "incomplete-html-only", "working", decide("/incomplete"), "VERIFIED-CLASSIFY", note="incomplete is decided later in SiteVerifier, not here")
    add_case(cases, "captcha", "unknown", decide("/captcha"), "VERIFIED-CLASSIFY")
    add_case(cases, "forbidden", "unknown", decide("/forbidden"), "VERIFIED-CLASSIFY")
    add_case(cases, "filtered-200", "filtered", decide("/filtered"), "VERIFIED-CLASSIFY")
    add_case(cases, "article-about-filter", "working-not-filtered", decide("/article"), "VERIFIED-CLASSIFY")
    variants = [normalize_persian_english(s) for s in ("کتاب‌خانه", "كتابخانه", "کتاب خانه")]
    return {
        "evidence": "VERIFIED-CLASSIFY",
        "cases": cases,
        "notes": ["Persian variants: " + " | ".join(variants), "equal=" + str(len(set(variants)) == 1)],
        "persian_equal": len(set(variants)) == 1,
    }


def e2e_fable52max(folder: Path, base: str, blackhole: int, closed: int, log: list) -> dict:
    sys.path.insert(0, str(folder / "engine"))
    fresh_modules("engine", "config", "store")
    install_guard(log)
    from config import Config
    from engine import Engine, GateBlocked
    db = Path("/tmp/ana-dbs") / "fable52max.sqlite3"
    db.parent.mkdir(parents=True, exist_ok=True)
    if db.exists():
        db.unlink()
    port = int(base.rsplit(":", 1)[1])
    cfg = Config(
        db_path=str(db),
        harness=True,
        allow_loopback=True,
        resolvers=["127.0.0.1"],
        canaries=[f"tcp://127.0.0.1:{closed}"],
        domestic_controls=[f"tcp://127.0.0.1:{port}"],
        timeout=4.0,
        retries=0,
        slow_threshold=2.0,
        rate_limit=0.0,
        bootstrap_snapshot=False,
        use_bertina=False,
        use_pd_tools=False,
        verify_deadline=25.0,
        depth_limit=4,
        page_limit=30,
        gate_ttl=0.0,
    )
    eng = Engine(cfg)
    cases = []
    notes = ["E2E uses harness=True and allow_loopback=True so the engine may open 127.0.0.1. Gate canaries are a closed loopback port; domestic control is the mock server."]
    gate = eng.evaluate_gate(force=True)
    notes.append("gate=" + json.dumps({k: gate.get(k) for k in ("state", "canWrite", "message")}, ensure_ascii=False)[:400])

    def check(path, expected, timeout_note=""):
        t0 = time.perf_counter()
        try:
            got = eng.verify(base + path)
        except Exception as exc:
            got = {"status": "error", "reason": f"{type(exc).__name__}: {exc}"}
        add_case(cases, path, expected, got, "VERIFIED-E2E", note=timeout_note, elapsed=round(time.perf_counter() - t0, 3))
        return got

    check("/healthy", "working")
    check("/slow", "working+slow")
    check("/incomplete", "working+incomplete")
    check("/captcha", "unknown")
    check("/forbidden", "unknown")
    check("/filtered", "filtered")
    check("/article", "working-not-filtered")
    # unreachable: blackhole accepts and sends nothing
    t0 = time.perf_counter()
    try:
        dead = eng.verify(f"http://127.0.0.1:{blackhole}/silent")
    except Exception as exc:
        dead = {"status": "error", "reason": str(exc)}
    add_case(cases, "blackhole", "unreachable", dead, "VERIFIED-E2E", elapsed=round(time.perf_counter() - t0, 3))

    # deep search
    search_note = ""
    t0 = time.perf_counter()
    try:
        eng.verify(base + "/d0")
        started_job = eng.crawl_start("pytorch", depth=4, page_limit=25)
        job_id = started_job.get("jobId")
        ran = eng.run_job(job_id) if job_id else started_job
        urls = []
        try:
            urls = [r["url"] if isinstance(r, dict) else str(r) for r in eng.store.result_urls(job_id)]
        except Exception as exc:
            search_note += f" result_urls failed: {exc}"
        exact = base + "/pkg/pytorch"
        found = any(exact in u for u in urls)
        # also search stored pages
        pages = []
        try:
            from config import normalize_persian
            pages = [dict(r) for r in eng.store.search_pages(normalize_persian("pytorch"), 20)]
        except Exception as exc:
            search_note += f" search_pages failed: {exc}"
        page_urls = [p.get("url") for p in pages]
        found = found or any(exact == u for u in page_urls)
        cases.append({
            "name": "pytorch-4-deep",
            "expected": "exact url",
            "got": page_urls[:8] or urls[:8],
            "ok": found,
            "evidence": "VERIFIED-E2E",
            "elapsed": round(time.perf_counter() - t0, 3),
            "note": f"job={started_job} ran_keys={list(ran)[:8] if isinstance(ran, dict) else type(ran)} {search_note}",
        })
        # second search should hit the index
        t1 = time.perf_counter()
        again = [dict(r) for r in eng.store.search_pages(normalize_persian("pytorch"), 20)]
        cases.append({
            "name": "search-again-local",
            "expected": "local index hit",
            "got": [r.get("url") for r in again][:6],
            "ok": any(r.get("url") == exact for r in again),
            "evidence": "VERIFIED-E2E",
            "elapsed": round(time.perf_counter() - t1, 3),
            "note": "store.search_pages, no network required",
        })
    except Exception:
        cases.append({"name": "pytorch-4-deep", "ok": False, "evidence": "VERIFIED-E2E", "error": traceback.format_exc()[-800]})

    # overrides
    try:
        marked = base + "/forbidden"
        eng.override("manual-working", marked)
        again = eng.verify(marked)
        add_case(cases, "mark-working-survives-recheck", "working", again, "VERIFIED-E2E")
        eng.override("wrong-tag", base + "/healthy", tag="pytorch", scope="url")
        rows = eng.store.overrides()
        cases.append({"name": "wrong-tag-stored", "ok": any(r.get("action") == "wrong-tag" for r in rows), "got": rows[:4], "evidence": "VERIFIED-E2E"})
        eng.override("delete", base + "/healthy")
        listed = eng.dashboard(limit=50)
        # dashboard may still show it; deleted_sets should contain it
        denied_hosts, denied_urls = eng.store.deleted_sets()
        cases.append({
            "name": "delete-stored",
            "ok": (base + "/healthy") in denied_urls or "127.0.0.1" in denied_hosts,
            "got": {"hosts": list(denied_hosts)[:4], "urls": list(denied_urls)[:6]},
            "evidence": "VERIFIED-E2E",
            "note": "domain-wide delete of 127.0.0.1 would also hide the mock host",
        })
    except Exception:
        cases.append({"name": "overrides", "ok": False, "error": traceback.format_exc()[-600], "evidence": "VERIFIED-E2E"})

    # policy: google must not be fetched
    before = len(log)
    try:
        blocked = eng.fetch("https://www.google.com/")
        notes.append("google fetch result error=" + str(getattr(blocked, "error", blocked))[:180])
    except Exception as exc:
        notes.append("google fetch raised " + str(exc)[:180])
    notes.append("connects after google attempt: " + json.dumps(log[before:], ensure_ascii=False)[:400])
    outgoing = eng.store.outgoing()
    notes.append("store.outgoing count=" + str(len(outgoing)))
    foreign = [row for row in outgoing if "google" in json.dumps(row).lower() or "8.8.8.8" in json.dumps(row)]
    cases.append({"name": "no-google-connect", "ok": not any(item.get("host") not in {"127.0.0.1", "localhost"} for item in log), "evidence": "VERIFIED-E2E", "got": log[-8:], "note": f"foreign log rows in store: {len(foreign)}"})
    return {"evidence": "VERIFIED-E2E", "cases": cases, "notes": notes, "db": str(db)}


def e2e_mistral(folder: Path, base: str, blackhole: int, log: list) -> dict:
    sys.path.insert(0, str(folder / "engine"))
    os.chdir("/tmp")
    fresh_modules("engine", "config", "store")
    install_guard(log)
    from config import Config, normalize_persian
    from engine import Engine, GateBlocked
    db = Path("/tmp/ana-dbs/mistral.sqlite3")
    db.parent.mkdir(parents=True, exist_ok=True)
    if db.exists():
        db.unlink()
    pause = Path("/tmp/ana-dbs/mistral.pause")
    if pause.exists():
        pause.unlink()
    cfg = Config(
        db_path=str(db),
        dictionary_path=str(folder / "engine/dictionary.txt"),
        automaton_path=str(Path("/tmp/ana-dbs/mistral.automaton")),
        resolvers=["127.0.0.1"],
        timeout=4.0,
        retries=1,
        slow_threshold=2.0,
        rate_limit=0.0,
        allow_loopback=True,
        test_harness=True,
        pause_file=str(pause),
        depth_limit=4,
        page_limit=20,
    )
    notes = ["test_harness=True forces shutdown state without probing (engine.py ensure_shutdown). allow_loopback=True."]
    # default gate, separate db, no harness
    try:
        bare = Engine(Config(db_path="/tmp/ana-dbs/mistral-bare.sqlite3", test_harness=False, allow_loopback=False, resolvers=["127.0.0.1"]))
        try:
            bare.ensure_shutdown()
            notes.append("default ensure_shutdown returned without error")
        except GateBlocked as exc:
            notes.append("default ensure_shutdown blocked: " + str(exc)[:240])
        bare.store.close()
    except Exception as exc:
        notes.append("bare engine: " + str(exc)[:200])

    eng = Engine(cfg)
    cases = []

    def check(path, expected):
        t0 = time.perf_counter()
        try:
            got = eng.verify(base + path)
        except Exception as exc:
            got = {"status": "error", "reason": f"{type(exc).__name__}: {exc}"}
        add_case(cases, path, expected, got, "VERIFIED-E2E", elapsed=round(time.perf_counter() - t0, 3))
        return got

    check("/healthy", "working")
    check("/slow", "working+slow")
    check("/incomplete", "working+incomplete")
    check("/captcha", "unknown")
    check("/forbidden", "unknown")
    check("/filtered", "filtered")
    check("/article", "working-not-filtered")
    t0 = time.perf_counter()
    try:
        dead = eng.verify(f"http://127.0.0.1:{blackhole}/silent")
    except Exception as exc:
        dead = {"status": "error", "reason": str(exc)}
    add_case(cases, "blackhole", "unreachable", dead, "VERIFIED-E2E", elapsed=round(time.perf_counter() - t0, 3))

    # deep search from the chain seed
    try:
        eng.verify(base + "/d0")
        t0 = time.perf_counter()
        found = eng.search("pytorch", depth_limit=4, page_limit=20, include_bertina=False)
        urls = [r.get("exactUrl") or r.get("url") for r in found.get("results", [])]
        exact = base + "/pkg/pytorch"
        cases.append({
            "name": "pytorch-4-deep",
            "expected": exact,
            "got": urls[:8],
            "ok": exact in urls,
            "evidence": "VERIFIED-E2E",
            "elapsed": round(time.perf_counter() - t0, 3),
            "note": found.get("message"),
            "pagesScanned": found.get("pagesScanned"),
        })
        t1 = time.perf_counter()
        again = eng.search("pytorch", include_bertina=False)
        cases.append({
            "name": "search-again-local",
            "expected": "cached or fts",
            "got": again.get("message"),
            "ok": bool(again.get("cached")) and exact in [r.get("url") or r.get("exactUrl") for r in again.get("results", [])],
            "evidence": "VERIFIED-E2E",
            "elapsed": round(time.perf_counter() - t1, 3),
            "cached": again.get("cached"),
        })
    except Exception:
        cases.append({"name": "pytorch-4-deep", "ok": False, "error": traceback.format_exc()[-800], "evidence": "VERIFIED-E2E"})

    # Persian variants
    try:
        eng.verify(base + "/fa")
        hits = {}
        for q in ("کتاب‌خانه", "كتابخانه", "کتاب خانه", "كتاب‌خانه"):
            res = eng.search(q, include_bertina=False, depth_limit=1, page_limit=5)
            hits[q] = [r.get("url") for r in res.get("results", [])][:3]
        cases.append({
            "name": "persian-variants",
            "ok": all(any("/fa" in (u or "") for u in urls) for urls in hits.values()),
            "got": hits,
            "evidence": "VERIFIED-E2E",
            "note": "normalize equal=" + str(len({normalize_persian(q) for q in hits}) == 1),
        })
    except Exception:
        cases.append({"name": "persian-variants", "ok": False, "error": traceback.format_exc()[-500], "evidence": "VERIFIED-E2E"})

    # pause file
    try:
        pause.write_text("1")
        t0 = time.perf_counter()
        holder = {}

        def run_search():
            try:
                holder["res"] = eng.search("pause-probe-term-xyz", include_bertina=False, depth_limit=1, page_limit=3)
            except Exception as exc:
                holder["err"] = str(exc)

        thread = threading.Thread(target=run_search, daemon=True)
        thread.start()
        time.sleep(0.8)
        jobs_paused = eng.store.jobs()
        paused = any((j["status"] if not isinstance(j, dict) else j.get("status")) == "paused" for j in jobs_paused)
        pause.unlink()
        thread.join(8)
        cases.append({
            "name": "pause-resume",
            "ok": paused and "res" in holder,
            "got": {"paused_seen": paused, "after": holder.get("res", holder.get("err"))},
            "evidence": "VERIFIED-E2E",
            "elapsed": round(time.perf_counter() - t0, 3),
            "note": "pause file created before search; removed after paused state observed",
        })
    except Exception:
        cases.append({"name": "pause-resume", "ok": False, "error": traceback.format_exc()[-500], "evidence": "VERIFIED-E2E"})

    # overrides survive recheck
    try:
        target = base + "/forbidden"
        eng.store.override("manual-working", target)
        again = eng.verify(target)
        add_case(cases, "mark-working-survives-recheck", "working", again, "VERIFIED-E2E")
        eng.store.override("wrong-tag", base + "/fa", tag="pytorch")
        suppressed = eng.store.tag_suppressed(eng.store.get_site(base + "/fa")["id"], None, "pytorch")
        cases.append({"name": "wrong-tag-suppressed", "ok": bool(suppressed), "evidence": "VERIFIED-E2E"})
        eng.store.override("delete", base + "/fa")
        gone = eng.store.is_deleted(base + "/fa")
        listed = [s["url"] for s in eng.store.list_sites()]
        cases.append({"name": "delete-hidden", "ok": gone and base + "/fa" not in listed, "got": listed[:8], "evidence": "VERIFIED-E2E"})
    except Exception:
        cases.append({"name": "overrides", "ok": False, "error": traceback.format_exc()[-600], "evidence": "VERIFIED-E2E"})

    before = len(log)
    try:
        eng.network.fetch("https://www.google.com/")
    except Exception as exc:
        notes.append("google fetch raised " + str(exc)[:160])
    notes.append("connects after google attempt: " + json.dumps(log[before:], ensure_ascii=False)[:300])
    outgoing = eng.store.outgoing()
    notes.append("outgoing rows=" + str(len(outgoing)))
    cases.append({
        "name": "no-google-connect",
        "ok": not any(item.get("host") not in {"127.0.0.1", "localhost", None} for item in log),
        "evidence": "VERIFIED-E2E",
        "got": [item for item in log if item.get("host") not in {"127.0.0.1", "localhost"}],
    })
    return {"evidence": "VERIFIED-E2E", "cases": cases, "notes": notes, "db": str(db)}


# ---------------------------------------------------------------------------
# TypeScript classifiers via esbuild, still outside the implementations
# ---------------------------------------------------------------------------

def bundle(entry: Path, outfile: Path, alias: dict | None = None, node_paths: list[str] | None = None) -> str:
    outfile.parent.mkdir(parents=True, exist_ok=True)
    cmd = [ESBUILD, str(entry), "--bundle", "--platform=node", "--format=cjs", f"--outfile={outfile}", "--log-level=warning"]
    for key, val in (alias or {}).items():
        cmd.append(f"--alias:{key}={val}")
    env = os.environ.copy()
    if node_paths:
        env["NODE_PATH"] = os.pathsep.join(node_paths)
    proc = subprocess.run(cmd, capture_output=True, text=True, env=env, cwd=str(entry.parent))
    if proc.returncode != 0:
        raise RuntimeError(proc.stderr[-800:] or proc.stdout[-800:])
    return str(outfile)


def run_node(script: str, timeout: int = 30) -> dict:
    proc = subprocess.run([NODE, "-e", script], capture_output=True, text=True, timeout=timeout)
    if proc.returncode != 0:
        raise RuntimeError((proc.stderr or proc.stdout)[-800:])
    return json.loads(proc.stdout)


def ts_cases() -> list[dict]:
    out = []
    stubs = Path("/tmp/ana-ts-stubs")
    stubs.mkdir(parents=True, exist_ok=True)
    (stubs / "db.js").write_text("exports.db={}; exports.sites={}; exports.checkHistory={};\n", encoding="utf-8")
    (stubs / "drizzle.js").write_text("exports.eq=()=>({}); exports.and=()=>({}); exports.sql=()=>({});\n", encoding="utf-8")
    base_port_note = os.environ.get("MOCK_BASE", "")
    # parent passes pages via a json file
    pages_path = os.environ["PAGES_JSON"]
    node_paths = ["/tmp/node-extra/node_modules", "/app/node_modules"]

    def record(impl, evidence, cases, notes, error=None):
        out.append({"impl": impl, "evidence": evidence, "cases": cases, "notes": notes, "error": error, "outgoing": [], "seconds": None})

    # fable 5.1
    try:
        entry = SEARCH / "S-claude-fable-5.1-max/src/lib/verify/classify.ts"
        bundled = bundle(entry, Path("/tmp/ana-ts/fable51.js"), {"@": str(SEARCH / "S-claude-fable-5.1-max/src")}, node_paths)
        script = f"""
const c = require({json.dumps(bundled)});
const pages = require({json.dumps(pages_path)});
function decide(p, ms) {{
  const r = {{ ok: p.status>0 && p.status<400, status: p.status, body: p.body, finalUrl: p.url, ms, error: p.status? null:'no answer', errorCode: p.status? null:'timeout', filteredRedirect: false, tlsAuthorized: true, redirects: [] }};
  return c.classifyFetch(r, 2000);
}}
const cases = [];
function add(name, expected, obj, note) {{
  const flags = obj.flags || [];
  let ok = obj.verdict === expected;
  if (expected === 'working+slow') ok = obj.verdict==='working' && flags.includes('slow');
  if (expected === 'working+incomplete') ok = obj.verdict==='working' && flags.includes('incomplete');
  if (expected === 'working-not-filtered') ok = obj.verdict==='working';
  cases.push({{name, expected, got: obj.verdict, flags, reason: obj.reason, ok, evidence:'VERIFIED-CLASSIFY', note: note||''}});
}}
add('healthy','working', decide(pages['/healthy'], 40));
add('slow','working+slow', decide(pages['/slow'], 9000), 'ms injected');
add('incomplete-html-only','working', decide(pages['/incomplete'], 40), 'classifyFetch does not fetch assets; incomplete only if text<40 and html<400');
add('captcha','unknown', decide(pages['/captcha'], 40));
add('forbidden','unknown', decide(pages['/forbidden'], 40));
add('filtered-200','filtered', decide(pages['/filtered'], 40));
add('article-about-filter','working-not-filtered', decide(pages['/article'], 40));
const silent = c.classifyFetch({{ok:false,status:0,body:'',finalUrl:'http://127.0.0.1/none',ms:100,error:'no answer',errorCode:'timeout',filteredRedirect:false,tlsAuthorized:true,redirects:[]}}, 2000);
add('no-answer','unreachable', silent);
const n = require({json.dumps(str(SEARCH / 'S-claude-fable-5.1-max/src/lib/text/normalize.ts'))});
"""
        # normalize is TS; bundle it too
        npath = bundle(SEARCH / "S-claude-fable-5.1-max/src/lib/text/normalize.ts", Path("/tmp/ana-ts/fable51-norm.js"))
        script = script.replace(
            f"require({json.dumps(str(SEARCH / 'S-claude-fable-5.1-max/src/lib/text/normalize.ts'))})",
            f"require({json.dumps(npath)})",
        )
        script += """
const variants = ['کتاب‌خانه','كتابخانه','کتاب خانه','كتاب‌خانه'].map(s => n.normalizePersian(s));
console.log(JSON.stringify({cases, notes:['persian='+variants.join(' | ')+' equal='+(new Set(variants).size===1)], persian_equal: new Set(variants).size===1}));
"""
        data = run_node(script)
        record("S-claude-fable-5.1-max", "VERIFIED-CLASSIFY", data["cases"], data["notes"])
    except Exception as exc:
        record("S-claude-fable-5.1-max", "SKIPPED", [], ["tsx/esbuild classify run failed"], str(exc)[-600:])

    # opus 5.6 and sonnet share classify.ts logic; run both bundles
    for impl in ("S-claude-opus-5.6", "S-claude-sonnet-5.6-high"):
        try:
            folder = SEARCH / impl / "src/engine"
            bundled = bundle(folder / "classify.ts", Path(f"/tmp/ana-ts/{impl}-classify.js"))
            parse_b = bundle(
                folder / "parse.ts",
                Path(f"/tmp/ana-ts/{impl}-parse.js"),
                {"cheerio": "/tmp/node-extra/node_modules/cheerio"},
                node_paths,
            )
            script = f"""
const c = require({json.dumps(bundled)});
const p = require({json.dumps(parse_b)});
const pages = require({json.dumps(pages_path)});
function decide(path, extra) {{
  const page = pages[path];
  const parsed = p.parsePage(page.body, page.url);
  const r = Object.assign({{
    url: page.url, finalUrl: page.url, status: page.status, body: page.body, raw: Buffer.from(page.body),
    responded: page.status>0, connected: page.status>0, loadMs: 40, truncated: false, badCert: false,
    dnsFiltered: false, filtered: '', isText: true, error: '', headers: {{}}
  }}, extra||{{}});
  return c.classify(r, parsed, 2000);
}}
const cases=[];
function add(name, expected, obj, note) {{
  const flags=obj.flags||[];
  let ok=obj.status===expected;
  if (expected==='working+slow') ok=obj.status==='working' && flags.includes('slow');
  if (expected==='working+incomplete') ok=obj.status==='working' && flags.includes('incomplete');
  if (expected==='working-not-filtered') ok=obj.status==='working';
  cases.push({{name, expected, got: obj.status, flags, reason: obj.reason, ok, evidence:'VERIFIED-CLASSIFY', note:note||''}});
}}
add('healthy','working', decide('/healthy'));
add('slow','working+slow', decide('/slow', {{loadMs:9000}}), 'loadMs injected');
add('incomplete','working+incomplete', decide('/incomplete', {{truncated:true}}), 'truncated injected; HTML alone does not mark incomplete');
add('captcha','unknown', decide('/captcha'));
add('forbidden','unknown', decide('/forbidden'));
add('filtered-200','filtered', decide('/filtered'));
add('article-about-filter','working-not-filtered', decide('/article'));
add('no-answer','unreachable', c.classify({{responded:false, connected:false, status:0, body:'', raw:Buffer.alloc(0), loadMs:100, error:'timeout', filtered:'', isText:true, truncated:false, badCert:false, dnsFiltered:false}}, null, 2000));
console.log(JSON.stringify({{cases}}));
"""
            data = run_node(script)
            record(impl, "VERIFIED-CLASSIFY", data["cases"], ["classify.ts + parse.ts bundled with esbuild; no network"])
        except Exception as exc:
            record(impl, "SKIPPED", [], ["esbuild classify failed"], str(exc)[-600:])

    # muse classifyResponse with stubs so db/fetcher are not loaded for real
    try:
        entry = SEARCH / "S-muse-ember-max/src/lib/verifier.ts"
        # rewrite imports by aliasing relative modules that pull the database
        fetcher_stub = stubs / "fetcher.js"
        fetcher_stub.write_text("exports.fetchWithResolvers=()=>{throw new Error('stub')};\n", encoding="utf-8")
        settings_stub = stubs / "settings.js"
        settings_stub.write_text("exports.getSettings=()=>({});\n", encoding="utf-8")
        rewritten = stubs / "muse-verifier.ts"
        source = entry.read_text(encoding="utf-8")
        source = source.replace('from "@/db"', 'from "./db.js"').replace('from "@/db/schema"', 'from "./db.js"')
        source = source.replace('from "./fetcher"', 'from "./fetcher.js"').replace('from "./settings"', 'from "./settings.js"')
        rewritten.write_text(source, encoding="utf-8")
        bundled = bundle(rewritten, Path("/tmp/ana-ts/muse-verifier.js"), {"drizzle-orm": str(stubs / "drizzle.js")})
        script = f"""
const v = require({json.dumps(bundled)});
const pages = require({json.dumps(pages_path)});
function decide(path, extra) {{
  const page = pages[path];
  const res = Object.assign({{status: page.status, body: page.body, loadMs: 40, url: page.url, finalUrl: page.url, dnsIps: [], remoteAddress: '127.0.0.1'}}, extra||{{}});
  const out = v.classifyResponse(res, 2000);
  return out;
}}
const cases=[];
function add(name, expected, obj, note) {{
  let ok = obj.status===expected;
  if (expected==='working+slow') ok = obj.status==='working' && obj.isSlow;
  if (expected==='working+incomplete') ok = false;
  if (expected==='working-not-filtered') ok = obj.status==='working';
  cases.push({{name, expected, got: obj.status, flags: obj.isSlow?['slow']:[], reason: obj.reason, ok, evidence:'VERIFIED-CLASSIFY', note:note||''}});
}}
add('healthy','working', decide('/healthy'));
add('slow','working+slow', decide('/slow', {{loadMs:9000}}), 'loadMs injected; isSlow not a flag string');
add('incomplete','working+incomplete', decide('/incomplete'), 'classifyResponse never sets incomplete');
add('captcha','unknown', decide('/captcha'));
add('forbidden','unknown', decide('/forbidden'));
add('filtered-200','filtered', decide('/filtered'));
add('article-about-filter','working-not-filtered', decide('/article'));
add('no-answer','unreachable', v.classifyResponse({{status:0, body:'', loadMs:100, dnsIps:[], remoteAddress:''}}, 2000), 'status 0 falls through to unknown in this function');
console.log(JSON.stringify({{cases}}));
"""
        data = run_node(script)
        record("S-muse-ember-max", "VERIFIED-CLASSIFY", data["cases"], ["classifyResponse only; db and fetcher replaced with stubs so this is not a full verify()"])
    except Exception as exc:
        record("S-muse-ember-max", "SKIPPED", [], ["muse bundle failed"], str(exc)[-700:])

    # inkling detectBlocking + a small inline of its filter check is not the full verify().
    try:
        bundled = bundle(SEARCH / "S-inkling-2-small/src/lib/html.ts", Path("/tmp/ana-ts/inkling-html.js"))
        norm = bundle(SEARCH / "S-inkling-2-small/src/lib/persian.ts", Path("/tmp/ana-ts/inkling-fa.js"))
        script = f"""
const h = require({json.dumps(bundled)});
const n = require({json.dumps(norm)});
const pages = require({json.dumps(pages_path)});
const cases=[];
function add(name, expected, got, note) {{
  cases.push({{name, expected, got, ok: got===expected, evidence:'VERIFIED-CLASSIFY', note: note||'detectBlocking only covers captcha/login, not Working/Filtered'}});
}}
for (const path of ['/healthy','/captcha','/forbidden','/filtered','/article']) {{
  const page = pages[path];
  const text = h.stripHtml(page.body).text;
  const block = h.detectBlocking(page.body, text);
  add('detectBlocking '+path, path==='/captcha' ? 'captcha' : 'null', block.kind || 'null');
}}
const variants = ['کتاب‌خانه','كتابخانه','کتاب خانه'].map(s => n.normalizePersian(s));
console.log(JSON.stringify({{cases, notes:['persian='+variants.join(' | ')+' equal='+(new Set(variants).size===1)]}}));
"""
        data = run_node(script)
        record("S-inkling-2-small", "VERIFIED-CLASSIFY", data["cases"], data.get("notes", []) + ["Full verify.ts was not executed: it imports undici, drizzle and Postgres. Only html.detectBlocking and normalizePersian ran."])
    except Exception as exc:
        record("S-inkling-2-small", "SKIPPED", [], ["inkling bundle failed"], str(exc)[-600:])

    return out


def dump_pages(base: str, path: Path) -> None:
    pages = {}
    for key in PAGES:
        if key.startswith("/missing"):
            continue
        try:
            status, body, elapsed = fetch(base + key, timeout=8)
        except Exception as exc:
            status, body, elapsed = 0, str(exc), 0
        pages[key] = {"status": status, "body": body, "elapsed": elapsed, "url": base + key}
    path.write_text(json.dumps(pages), encoding="utf-8")


def main() -> None:
    if "--child" in sys.argv:
        impl = sys.argv[sys.argv.index("--child") + 1]
        print(json.dumps(child(impl), ensure_ascii=False, default=str))
        return
    RESULTS.mkdir(parents=True, exist_ok=True)
    httpd, port = start_mock()
    base = f"http://127.0.0.1:{port}"
    blackhole = start_blackhole()
    closed = closed_port()
    pages_path = Path("/tmp/ana-pages.json")
    dump_pages(base, pages_path)
    env = os.environ.copy()
    env.update({
        "MOCK_BASE": base,
        "BLACKHOLE_PORT": str(blackhole),
        "CLOSED_PORT": str(closed),
        "PYTHONPATH": PYLIBS,
        "PAGES_JSON": str(pages_path),
        "SEARCH_ROOT": str(SEARCH),
    })
    impls = [
        "S-claude-fable-5.2-high",
        "S-claude-opus-5.6-max(2)",
        "S-claude-opus-5.6-max",
        "S-claude-opus-5.6-max(3)",
        "S-claude-opus-5.6-max(4)",
        "S-claude-opus-5.6-xhigh",
        "S-gemini-3.8-flash-high",
        "S-gemini-4-carbon-high",
        "S-claude-fable-5.2-max",
        "S-mistral-5-flash-max",
    ]
    only = os.environ.get("ONLY")
    if only:
        impls = [x for x in impls if x in only.split(",")]
    results = []
    for impl in impls:
        print(f"RUN {impl}", flush=True)
        timeout = 150 if impl in {"S-claude-fable-5.2-max", "S-mistral-5-flash-max"} else 60
        try:
            proc = subprocess.run(
                [sys.executable, str(Path(__file__).resolve()), "--child", impl],
                capture_output=True, text=True, timeout=timeout, env=env,
            )
            if proc.returncode != 0 or not proc.stdout.strip():
                results.append({"impl": impl, "evidence": "SKIPPED", "error": (proc.stderr or proc.stdout)[-1500:], "cases": []})
            else:
                results.append(json.loads(proc.stdout))
        except subprocess.TimeoutExpired as exc:
            results.append({"impl": impl, "evidence": "SKIPPED", "error": f"timeout {timeout}s", "stderr": (exc.stderr or b"")[-400:].decode("utf-8", "replace") if isinstance(exc.stderr, bytes) else str(exc.stderr)[-400:], "cases": []})
        print(f"DONE {impl} {results[-1].get('evidence')} cases={len(results[-1].get('cases') or [])}", flush=True)

    os.environ["MOCK_BASE"] = base
    os.environ["PAGES_JSON"] = str(pages_path)
    print("RUN typescript classifiers", flush=True)
    try:
        results.extend(ts_cases())
    except Exception:
        results.append({"impl": "typescript", "evidence": "SKIPPED", "error": traceback.format_exc()[-800], "cases": []})

    httpd.shutdown()
    summary = {
        "mockBase": base,
        "blackhole": blackhole,
        "closedPort": closed,
        "mockRequests": Handler.requests,
        "searchRoot": str(SEARCH),
        "results": results,
    }
    (RESULTS / "blackbox.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
    lines = ["# Black-box raw results", "", f"Mock server was {base}. Requests seen by the mock: {len(Handler.requests)}.", ""]
    for row in results:
        ok = sum(1 for c in row.get("cases") or [] if c.get("ok"))
        total = len(row.get("cases") or [])
        lines.append(f"## {row.get('impl')} — {row.get('evidence')} {ok}/{total}")
        if row.get("error"):
            lines.append("ERROR: " + str(row["error"])[:500])
        for case in row.get("cases") or []:
            mark = "PASS" if case.get("ok") else "FAIL"
            lines.append(f"- {mark} {case.get('name')}: expected {case.get('expected')} got {case.get('got')} flags={case.get('flags')} {case.get('note') or ''}")
        for note in row.get("notes") or []:
            lines.append(f"  note: {note}")
        lines.append("")
    (RESULTS / "blackbox.md").write_text("\n".join(lines), encoding="utf-8")
    print("WROTE", RESULTS / "blackbox.json")


if __name__ == "__main__":
    main()

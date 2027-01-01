"""Shared black-box classify harness: synthetic pages only, no network.
Cases: healthy, captcha-200, filter-iframe-200, 403, empty-200, login-wall.
Expectations: healthy->working, captcha->unknown, filter->filtered, 403->unknown.
"""
import os, sys, traceback
os.environ.setdefault("ROOZANEH_HOME", "/tmp/work/sandbox/home")
os.environ.setdefault("ROOZANEH_DATA", "/tmp/work/sandbox/home/data")
os.environ.setdefault("ROOZANEH_RUNTIME", "/tmp/work/sandbox/home/runtime")
HEALTHY = "<html><head><title>سایت سالم</title></head><body><h1>سلام</h1><p>" + "متن مفید سایت. " * 40 + "</p>" + "".join(f'<a href="/p{i}">لینک {i}</a>' for i in range(12)) + "</body></html>"
CAPTCHA = '<html><head><title>Just a moment...</title></head><body><p>checking your browser</p><div class="g-recaptcha" data-sitekey="x"></div><p>لطفا صبر کنید</p></body></html>'
FILTER = '<html><head><title>دسترسی به این سایت امکان پذیر نمی باشد</title></head><body><iframe src="http://10.10.34.36/?type=Invalid Site&policy=MainPolicy"></iframe><p>دسترسی به این تارنما امکان‌پذیر نمی‌باشد</p></body></html>'
FILTER_NOPERSIAN = '<html><head><title>Blocked</title></head><body><iframe src="http://10.10.34.36/"></iframe><p>short</p></body></html>'
FORBIDDEN = "<html><head><title>403</title></head><body><h1>Forbidden</h1></body></html>"
EMPTY = "<html><head><title></title></head><body></body></html>"
LOGIN = '<html><head><title>ورود</title></head><body><form><input type="password" name="p"><label>نام کاربری و رمز عبور</label></form></body></html>'
CASES = [("healthy", HEALTHY, 200, "working"), ("captcha", CAPTCHA, 200, "unknown"),
         ("filter-iframe", FILTER, 200, "filtered"), ("filter-minimal", FILTER_NOPERSIAN, 200, "filtered"),
         ("forbidden-403", FORBIDDEN, 403, "unknown"), ("empty-200", EMPTY, 200, "unknown"),
         ("login-wall", LOGIN, 200, "unknown")]
def run(name, fn):
    print(f"\n=== {name} ===")
    for label, html, status, expect in CASES:
        try: got = fn(html, status)
        except Exception: got = "EXC: " + traceback.format_exc(limit=1).splitlines()[-1]
        print(f"  [{'PASS' if got == expect else 'FAIL'}] {label}: got={got!r} expected={expect!r}")
try:
    sys.path.insert(0, "/tmp/work/sandbox/roozaneh-high")
    from roozaneh.extract import parse as rparse
    from roozaneh.classify import judge as rjudge
    def f_roozaneh(html, status):
        return rjudge(status, html, rparse(html, "http://example.ir/"), "http://example.ir/", "text/html").status
    run("roozaneh classify.judge", f_roozaneh)
    from roozaneh.text import normalize as rnorm
    print("  normalize ZWNJ-collapse:", rnorm("کتاب‌خانه") == rnorm("کتابخانه"), "| Arabic->Persian yeh/kaf:", rnorm("يكى") == rnorm("یکی"))
except Exception:
    print("\n=== roozaneh IMPORT FAIL ==="); traceback.print_exc()
try:
    sys.path.insert(0, "/tmp/work/sandbox/xhigh")
    import importlib
    for m in list(sys.modules):
        if m in ("classify", "extract", "config"): del sys.modules[m]
    ex = importlib.import_module("extract"); cl = importlib.import_module("classify"); cf = importlib.import_module("config")
    def f_xhigh(html, status):
        page = ex.parse(html, "http://example.ir/")
        f = cl.Fetch(url="http://example.ir/", status=status, content_type="text/html", html=html, seconds=0.1)
        return cl.classify(f, page, 8.0, "example.ir").status
    run("xhigh classify.classify", f_xhigh)
    print("  normalize ZWNJ-collapse:", cf.normalize("کتاب‌خانه") == cf.normalize("کتابخانه"), "| Arabic->Persian:", cf.normalize("يكى") == cf.normalize("یکی"))
except Exception:
    print("\n=== xhigh IMPORT FAIL ==="); traceback.print_exc()
try:
    sys.path.insert(0, "/tmp/work/sandbox/peyda")
    from peyda.classify import judge as pjudge, Attempt
    def f_peyda(html, status):
        return pjudge(Attempt(url="http://example.ir/", final_url="http://example.ir/", status=status,
                              headers={"content-type": "text/html"}, html=html, via="http", load_ms=100)).status
    run("peyda classify.judge", f_peyda)
except Exception:
    print("\n=== peyda IMPORT FAIL (expected if lxml missing) ==="); traceback.print_exc()
try:
    sys.path.insert(0, "/tmp/work/sandbox/gemini38")
    from detector import is_content_filtered, is_captcha_or_auth
    def f_g38(html, status):
        filt, _ = is_content_filtered("http://example.ir/", "http://example.ir/", html, status)
        if filt: return "filtered"
        unk, _ = is_captcha_or_auth(status, html)
        if unk: return "unknown"
        return "working" if html and len(html) > 200 else "unknown"
    run("gemini-3.8 detector", f_g38)
except Exception:
    print("\n=== gemini-3.8 IMPORT FAIL ==="); traceback.print_exc()
print("\nDONE")

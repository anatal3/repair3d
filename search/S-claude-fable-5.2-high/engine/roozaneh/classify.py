"""What an answer means. Pure functions, no network.

Order matters: filtering page, then challenge/login, then real content. When a
site shows its own content in any form the verdict is Working.

The challenge patterns marked [c4] are adapted from crawl4ai's
antibot_detector.py (Apache-2.0, (c) 2024 UncleCode). crawl4ai prefers false
alarms; here a false alarm would hide a healthy site, so generic words only
count on pages that have almost no content of their own.
"""
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from .extract import Page
from .netinfo import is_filter_ip
from .text import normalize

RANK = {"unreachable": 0, "unknown": 1, "filtered": 2, "working": 3}


@dataclass
class Verdict:
    status: str
    reason: str
    flags: set[str] = field(default_factory=set)
    need_browser: bool = False


# Structural markers: enough on their own.
_HARD = [(re.compile(p, re.I | re.S), name) for p, name in [
    (r"Reference\s*#\s*\d+\.[0-9a-f]+\.\d+\.[0-9a-f]+", "Akamai"),            # [c4]
    (r"challenge-form.*?__cf_chl_f_tk=", "Cloudflare"),                        # [c4]
    (r"/cdn-cgi/challenge-platform/\S+orchestrate", "Cloudflare"),             # [c4]
    (r"<span\s+class=\"cf-error-code\">\d{4}</span>", "Cloudflare"),           # [c4]
    (r"captcha-delivery\.com|captcha\.px-cdn\.net|window\._pxAppId\s*=", "DataDome/PerimeterX"),  # [c4]
    (r"_Incapsula_Resource|Incapsula\s+incident\s+ID", "Imperva"),             # [c4]
    (r"Sucuri\s+WebSite\s+Firewall", "Sucuri"),                                # [c4]
    (r"__arcsjs|/__arc_|arvancloud[^<]{0,80}challenge", "ArvanCloud"),
]]
# Words: only on a page with almost nothing else.
_SOFT = [(re.compile(p, re.I), name) for p, name in [
    (r"captcha|کپچا", "CAPTCHA"),
    (r"کد امنیتی|تصویر امنیتی|عبارت امنیتی", "CAPTCHA"),
    (r"ربات نیستم|not a robot|are you human|verify (that )?you are (a )?human", "CAPTCHA"),  # [c4]
    (r"checking your browser|just a moment|ddos protection by|pardon our interruption", "ضدربات"),  # [c4]
    (r"در حال بررسی مرورگر|در حال انتقال به سایت مورد نظر|transferring to the website", "ضدربات"),
    (r"access denied|request unsuccessful|blocked by security|web application firewall", "دیوار امنیتی"),  # [c4]
]]
_BLOCK_TEXT = re.compile(r"دسترسی به (این )?(تارنمای|سایت|وب ?سایت)( فراخوانده شده| مورد نظر)? امکان ?پذیر ن(می ?باشد|یست)")
_BLOCK_HOSTS = {"internet.ir", "peyvandha.ir"}  # national block page hosts in OONI's fingerprints
_LOGIN = re.compile(r"/(login|log-in|signin|sign-in|sso|cas|oauth|auth|account/login|users/sign_in|ورود)\b", re.I)


def is_block_url(url: str) -> bool:
    try:
        host = (urlsplit(url).hostname or "").lower()
    except ValueError:
        return False
    return is_filter_ip(host) or (host.removeprefix("www.") in _BLOCK_HOSTS and urlsplit(url).path.startswith("/1-"))


def filtering_sign(html: str, page: Page, final_url: str) -> str:
    """Why this is the filtering page, or ''. A story ABOUT filtering is not one."""
    if is_block_url(final_url):
        return "انتقال به نشانی فیلترینگ"
    if page.refresh and is_block_url(page.refresh):
        return "انتقال خودکار به صفحهٔ فیلترینگ"
    own = len(page.own_text)
    if any(is_block_url(src) for src in page.frames) and own < 400:
        return "قاب (iframe) صفحهٔ فیلترینگ تزریق شده"
    if own < 400 and re.search(r"location(\.href)?\s*=\s*['\"]https?://10\.10\.34\.\d+", html):
        return "هدایت به نشانی فیلترینگ"
    if own < 900 and _BLOCK_TEXT.search(normalize(page.text)):
        return "متن رسمی صفحهٔ فیلترینگ"
    return ""


def challenge_sign(html: str, page: Page) -> str:
    small = len(page.own_text) < 700 and len(page.links) < 25
    if small:
        for pattern, name in _HARD:
            if pattern.search(html):
                return name
    if len(page.own_text) < 450 and len(page.links) < 12:
        words = f"{page.title} {page.text}"
        for pattern, name in _SOFT:
            if pattern.search(words):
                return name
        if re.search(r"class=[\"'](g-recaptcha|h-captcha|arcaptcha)", html):
            return "CAPTCHA"
    return ""


def is_login_wall(page: Page, final_url: str) -> bool:
    return page.password and len(page.own_text) < 500 and (
        bool(_LOGIN.search(urlsplit(final_url).path)) or len(page.links) < 10)


def judge(status: int, html: str, page: Page, final_url: str, content_type: str = "text/html",
          rendered: bool = False) -> Verdict:
    kind = content_type.split(";")[0].strip().lower()
    if status and status < 300 and kind and not kind.startswith("text/html") and "xhtml" not in kind:
        if html or not kind.startswith("text/"):
            return Verdict("working", "محتوای سایت دریافت شد", need_browser=False)
    sign = filtering_sign(html, page, final_url)
    if sign:
        return Verdict("filtered", sign)
    challenge = challenge_sign(html, page)
    if challenge:
        return Verdict("unknown", f"صفحهٔ راستی‌آزمایی ({challenge})؛ محتوا خوانده نشد")
    if status in (401, 407):
        return Verdict("unknown", "سایت نام کاربری و رمز می‌خواهد (401)")
    if is_login_wall(page, final_url):
        return Verdict("unknown", "سایت فقط پس از ورود محتوا نشان می‌دهد")

    length, rich = len(page.text), len(page.own_text) >= 500 and len(page.links) >= 8
    if status >= 400 or status == 0:
        if rich:  # the site's own page did open, whatever the status line says
            return Verdict("working", f"صفحهٔ خود سایت باز شد (با کد {status})", {"incomplete"})
        names = {403: "سایت دسترسی را رد کرد (403)", 404: "صفحهٔ اصلی وجود ندارد (404)، ولی سرور پاسخ می‌دهد",
                 429: "سرور درخواست‌ها را محدود کرده (429)", 503: "سرویس موقتاً در دسترس نیست (503)"}
        text = names.get(status) or (f"خطای سرور ({status})" if status >= 500 else f"پاسخ ناموفق ({status})")
        return Verdict("unknown", text, need_browser=status in (403, 404, 500, 502, 503) and not rendered)
    shell = page.scripts > 0 and len(page.own_text) < 60 and len(page.links) < 3
    if shell and not rendered:
        return Verdict("working" if length > 20 else "unknown", "محتوا با جاوااسکریپت ساخته می‌شود", need_browser=True)
    if length >= 2 or page.title or page.media:
        return Verdict("working", "محتوای سایت باز شد")
    return Verdict("unknown", "سرور پاسخ داد ولی صفحه خالی بود", need_browser=not rendered)


FAILURES = {
    "dns-nxdomain": "هیچ DNS داخلی این نام را نمی‌شناسد",
    "dns-failed": "DNSهای داخلی برای این نام پاسخی نداشتند",
    "timeout": "سرور در مهلت طولانی هم پاسخ نداد",
    "refused": "سرور اتصال را رد کرد",
    "no-route": "مسیری به سرور نبود",
    "tls-cut": "اتصال امن پس از اعلام نام سایت قطع شد (شبیه فیلترینگ نام دامنه)",
    "private-ip": "نشانی سایت در شبکهٔ خصوصی است و اجازهٔ آن داده نشده",
}


def failure_reason(causes: list[str]) -> str:
    for code in ("tls-cut", "refused", "timeout", "no-route", "private-ip", "dns-failed", "dns-nxdomain"):
        if code in causes:
            return FAILURES[code]
    return "هیچ پاسخی نرسید"

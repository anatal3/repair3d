"""Turns one response into Working / Unknown / Filtered. Unreachable is decided only after all retries."""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from config import host_of, is_filter_ip, normalize
from extract import Page

# Iranian fingerprints from mafalamanero/blocking-fingerprints (ooni.ir_0..5, cl.nat_ir_*).
FILTER_HOSTS = {"peyvandha.ir", "internet.ir"}
FILTER_PHRASES = [normalize(p) for p in (
    "دسترسی به این سایت امکان پذیر نیست", "دسترسی به تارنمای فراخوانده شده امکان پذیر نیست", "مشترک گرامی",
    "این سایت فیلتر شده", "دسترسی به این سایت مسدود", "کارگروه تعیین مصادیق", "دستور مقامات قضایی", "قانون جرایم رایانه ای")]
CHALLENGE = re.compile(
    r"cf[_-]chl|challenge-platform|cf-challenge|__arcsjs|arcaptcha|g-recaptcha|hcaptcha|h-captcha|\bcaptcha\b|ddos-guard|"
    r"verify(ing)? (that )?you are (a )?human|checking your browser|کپچا|ربات نیستم|در حال بررسی مرورگر|در حال انتقال به سایت مورد نظر", re.I)
HARD_CHALLENGE = re.compile(r"cf_chl_opt|challenge-platform/|__arcsjs", re.I)


@dataclass
class Fetch:
    url: str                      # final URL after allowed redirects
    status: int = 0
    content_type: str = ""
    body: bytes = b""
    html: str = ""
    seconds: float = 0.0
    ip: str = ""
    tool: str = ""
    error: str = ""
    partial: bool = False
    is_file: bool = False
    headers: dict = field(default_factory=dict)


@dataclass
class Verdict:
    status: str                   # working | unknown | filtered | noanswer
    reason: str
    flags: list = field(default_factory=list)
    needs_js: bool = False


def _filter_url(url: str) -> bool:
    host = (urlsplit(url).hostname or "").lower()
    return is_filter_ip(host) or host.removeprefix("www.") in FILTER_HOSTS


def classify(f: Fetch, page: Page | None, slow_seconds: float, asked_host: str = "") -> Verdict:
    if is_filter_ip(f.ip):
        return Verdict("filtered", f"نشانی صفحهٔ فیلترینگ ({f.ip})")
    if f.error and not f.status:
        return Verdict("noanswer", f.error)
    if asked_host not in FILTER_HOSTS and _filter_url(f.url):
        return Verdict("filtered", "انتقال به صفحهٔ فیلترینگ")
    page = page or Page()
    hit = next((s for s in page.iframes if _filter_url(s)), None)
    if hit and asked_host not in FILTER_HOSTS:
        return Verdict("filtered", f"iframe تزریق‌شدهٔ فیلترینگ (HTTP {f.status})")

    text = page.text
    size, nlinks = len(text), len(page.links)
    small = size < 600 and nlinks < 8
    if small and any(p in normalize(text) for p in FILTER_PHRASES):
        return Verdict("filtered", f"متن صفحهٔ فیلترینگ (HTTP {f.status})")
    if (small and CHALLENGE.search(f.html)) or (size < 1500 and nlinks < 8 and HARD_CHALLENGE.search(f.html)):
        return Verdict("unknown", f"صفحهٔ ضدربات یا CAPTCHA (HTTP {f.status})", ["challenge"])
    if f.status in (401, 407):
        return Verdict("unknown", f"نیاز به ورود (HTTP {f.status})")
    if f.status >= 400:
        # Some sites serve their real content with a wrong status; a bare error page is small.
        if f.status not in (403, 429) and f.status < 500 and size >= 600 and nlinks >= 8:
            return Verdict("working", f"محتوای سایت با کد HTTP {f.status} باز شد", ["incomplete"])
        return Verdict("unknown", f"سرور پاسخ داد ولی محتوا خوانده نشد (HTTP {f.status})")
    if page.password and small:
        return Verdict("unknown", "فقط صفحهٔ ورود دیده شد")
    flags = []
    if f.seconds > slow_seconds:
        flags.append("slow")
    if f.partial:
        flags.append("incomplete")
    if f.is_file:
        return Verdict("working", f"فایل در دسترس است (HTTP {f.status})", flags)
    if not text.strip():
        if page.scripts or f.html.strip():
            return Verdict("unknown", "صفحه بدون متن است و به جاوااسکریپت نیاز دارد", flags, needs_js=True)
        return Verdict("unknown", f"پاسخ خالی (HTTP {f.status})", flags)
    needs_js = size < 200 and nlinks < 3 and page.scripts > 0
    return Verdict("working", f"محتوای سایت باز شد (HTTP {f.status})", flags, needs_js=needs_js)


def same_site(a: str, b: str) -> bool:
    return host_of(a) == host_of(b)

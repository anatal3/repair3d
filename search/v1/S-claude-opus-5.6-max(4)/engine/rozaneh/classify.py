"""What does one HTTP answer mean? No network access in this file.

Filtering signatures are adapted from the Iran entries (ooni.ir_*, cl.nat_ir_*,
cp.b_nat_ir_*) of github.com/mafalamanero/blocking-fingerprints and from the
address rule in github.com/hatamiarash7/CheckFiltering (MIT). Unlike those
lists, a plain mention of 10.10.34.x inside an article is not enough here.
"""

from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from .extract import Page, parse

FILTER_NET = ipaddress.ip_network("10.10.34.0/24")
FILTER_V6 = {ipaddress.ip_address("d0::11"), ipaddress.ip_address("d0:0:0:0:0:0:0:11")}

_FILTER_TARGET = re.compile(
    r"^(?:https?:)?//(?:10\.10\.\d{1,3}\.\d{1,3}|\[d0(?::0){0,6}:{1,2}11\]|"
    r"(?:www\.)?peyvandha\.ir|(?:www\.)?internet\.ir)(?::\d+)?(?:[/?#]|$)",
    re.I,
)
_FILTER_BODY = re.compile(
    r"<i?frame[^>]+src\s*=\s*[\"']?(?:https?:)?//(?:10\.10\.\d{1,3}\.\d{1,3}|\[d0(?::0){0,6}:{1,2}11\])", re.I
)
_FILTER_SMALL = re.compile(r"10\.10\.34\.\d{1,3}|internet\.ir/1-2|peyvandha\.ir/1-2", re.I)

_CHALLENGE_HARD = re.compile(
    r"cf-chl|challenge-platform|cf_chl_opt|<title>\s*just a moment|ddos-guard|__arcsjs|arvancloud.{0,60}challenge|"
    r"transferring to the website|در حال انتقال به سایت مورد نظر|sucuri_cloudproxy|imunify360|_incapsula_|"
    r"checking your browser before|verify you are (?:a )?human|bot verification|px-captcha",
    re.I | re.S,
)
_CHALLENGE_SOFT = re.compile(
    r"g-recaptcha|h-captcha|hcaptcha\.com|cf-turnstile|recaptcha/api|captcha|کپچا|کد امنیتی|کد تصویر|"
    r"من ربات نیستم|ربات نیستید|are you a robot|unusual traffic",
    re.I,
)
_PLACEHOLDER = re.compile(
    r"welcome to nginx|apache2 (?:ubuntu|debian) default page|test page for the .{0,30}http server|"
    r"this account has been suspended|account suspended|حساب کاربری مسدود|سرویس شما مسدود|"
    r"website is under construction by|default web site page|iis windows server|index of /cgi-sys|"
    r"این دامنه به فروش می|domain is for sale|دامنه پارک شده",
    re.I,
)
_LOGIN = re.compile(r"ورود|log ?in|sign ?in|نام کاربری|username|password|رمز عبور|کلمه عبور", re.I)
_LOGIN_PATH = re.compile(r"/(?:login|signin|sign-in|auth|sso|cas|account/login|wp-login\.php)(?:[/?]|$)", re.I)

ENOUGH_TEXT = 600


@dataclass
class Answer:
    """One HTTP answer, whichever tool produced it."""

    url: str
    final_url: str = ""
    status: int = 0
    headers: dict[str, str] = field(default_factory=dict)
    body: str = ""
    ip: str = ""
    ms: int | None = None
    chain: list[str] = field(default_factory=list)
    error: str = ""
    tool: str = "httpx"


@dataclass
class Verdict:
    kind: str  # content | shell | unknown | filtered | failed
    reason: str
    page: Page | None = None

    @property
    def opened(self) -> bool:
        return self.kind in ("content", "shell")


def is_filter_address(value: str) -> bool:
    try:
        address = ipaddress.ip_address(value.strip("[]"))
    except ValueError:
        return False
    return address in FILTER_NET if address.version == 4 else address in FILTER_V6


def _filtered(answer: Answer, page: Page) -> str:
    if is_filter_address(answer.ip):
        return f"نشانی پاسخ‌دهنده {answer.ip} در محدودهٔ صفحهٔ فیلترینگ است"
    for hop in [*answer.chain, answer.final_url]:
        if hop and _FILTER_TARGET.match(hop):
            return f"به صفحهٔ فیلترینگ هدایت شد ({urlsplit(hop).netloc})"
    for target in [*page.frames, *page.jumps]:
        if _FILTER_TARGET.match(target):
            return "قاب (iframe) صفحهٔ فیلترینگ در پاسخ تزریق شده است"
    if _FILTER_BODY.search(answer.body):
        return "قاب (iframe) صفحهٔ فیلترینگ در پاسخ تزریق شده است"
    if len(answer.body) < 2500 and len(page.text) < 250 and _FILTER_SMALL.search(answer.body):
        return "متن پاسخ همان صفحهٔ فیلترینگ است"
    return ""


def judge(answer: Answer) -> Verdict:
    if not answer.status:
        return Verdict("failed", answer.error or "پاسخی نیامد")
    page = parse(answer.body, answer.final_url or answer.url)
    status = answer.status

    injected = _filtered(answer, page)
    if injected:
        suffix = f" (HTTP {status})" if status == 200 else ""
        return Verdict("filtered", injected + suffix, page)

    visible = len(page.text)
    headers = answer.headers
    if headers.get("cf_mitigated") == "challenge" or headers.get("cf-mitigated") == "challenge":
        return Verdict("unknown", "صفحهٔ ضدربات نمایش داده شد؛ محتوا خوانده نشد", page)
    if _CHALLENGE_HARD.search(answer.body[:200_000]) and visible < ENOUGH_TEXT:
        return Verdict("unknown", "صفحهٔ ضدربات نمایش داده شد؛ محتوا خوانده نشد", page)
    if _CHALLENGE_SOFT.search(answer.body[:200_000]) and visible < ENOUGH_TEXT and len(page.links) < 12:
        return Verdict("unknown", "کپچا جلوی محتوا را گرفته است", page)

    if status in (401, 407):
        return Verdict("unknown", f"سرور ورود می‌خواهد (HTTP {status})", page)
    if status in (403, 451):
        return Verdict("unknown", f"سرور پاسخ داد ولی اجازهٔ خواندن نداد (HTTP {status})", page)
    if status == 429:
        return Verdict("unknown", "سرور گفت تعداد درخواست زیاد است (HTTP 429)", page)
    if status >= 500:
        return Verdict("unknown", f"سرور پاسخ داد ولی خطای داخلی دارد (HTTP {status})", page)
    if status >= 400:
        return Verdict("unknown", f"سرور پاسخ داد ولی این نشانی محتوایی ندارد (HTTP {status})", page)
    if 300 <= status < 400:
        return Verdict("unknown", f"هدایت ناتمام ماند (HTTP {status})", page)

    if visible < 1500 and _PLACEHOLDER.search(f"{page.title} {page.text[:1500]}"):
        return Verdict("unknown", "صفحهٔ پیش‌فرض یا تعلیق‌شدهٔ هاست باز شد، نه محتوای سایت", page)
    if page.password and visible < 350 and len(page.links) < 10 and _LOGIN.search(answer.body):
        return Verdict("unknown", "فقط صفحهٔ ورود باز شد", page)
    if _LOGIN_PATH.search(urlsplit(answer.final_url or answer.url).path) and page.password:
        return Verdict("unknown", "سایت به صفحهٔ ورود هدایت می‌کند", page)

    if visible >= 40 or (visible and page.scripts == 0):
        return Verdict("content", "محتوای خود سایت باز شد", page)
    kind = headers.get("content_type") or headers.get("content-type") or ""
    if answer.body and "html" not in kind and "<html" not in answer.body[:500].lower():
        return Verdict("content", "سرور محتوای غیر HTML داد", page)
    if page.scripts or page.frames or page.title:
        return Verdict("shell", "پوستهٔ صفحه باز شد؛ محتوا با جاوااسکریپت ساخته می‌شود", page)
    if visible or page.links or page.assets:
        return Verdict("content", "صفحهٔ کوتاهی باز شد", page)
    return Verdict("unknown", "سرور پاسخ خالی داد", page)

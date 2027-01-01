"""Turns one response into a verdict.

Order of precedence when several addresses of a site were tried:
working > filtered > unknown > (nothing). A site is only "unreachable" when no
address produced any verdict at all; that decision is made in verify.py.

Filtering signatures come from the Iran rows of blocking-fingerprints (OONI,
Censored Planet) and from CheckFiltering. A page that merely writes about
10.10.34.34 is not a filtering page, so only iframes, redirects and near-empty
bodies count.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from .egress import is_filter_ip
from .extract import Page

RANK = {"working": 3, "filtered": 2, "unknown": 1}

REASONS = {
    "ok": "محتوای سایت باز شد",
    "ok_partial": "سایت باز شد، بخشی از آن ناقص است",
    "ok_js": "سایت با مرورگر باز شد",
    "ok_shell": "سایت پاسخ داد اما محتوایش با اسکریپت ساخته می‌شود و کامل دیده نشد",
    "ok_file": "سایت پاسخ داد (محتوای غیر HTML)",
    "filter_page": "صفحه‌ی فیلترینگ به‌جای سایت برگشت",
    "filter_ip": "نشانی سایت به صفحه‌ی فیلترینگ اشاره می‌کند",
    "captcha": "سایت کپچا یا بررسی ضدربات نشان داد",
    "login": "محتوا پشت صفحه‌ی ورود است",
    "http_401": "سایت نام کاربری و گذرواژه می‌خواهد",
    "http_403": "سرور دسترسی را رد کرد (۴۰۳)",
    "http_404": "سرور روشن است اما این نشانی صفحه‌ای ندارد (۴۰۴)",
    "http_429": "سرور گفت درخواست‌ها زیاد است (۴۲۹)",
    "http_4xx": "سرور درخواست را نپذیرفت",
    "http_5xx": "سرور خطای داخلی داد",
    "empty": "سرور پاسخ خالی داد",
    "default_page": "فقط صفحه‌ی پیش‌فرض سرور باز شد",
    "suspended": "میزبان سایت را مسدود یا تعلیق کرده است",
    "redirect": "سایت پشت سر هم به نشانی دیگری می‌فرستد",
    "tcp_only": "سرور ارتباط را پذیرفت اما محتوایی نفرستاد",
    "no_dns": "هیچ DNS داخلی نشانی این سایت را ندارد",
    "no_answer": "با همه‌ی روش‌ها هیچ پاسخی نرسید",
    "manual": "خودتان این سایت را سالم علامت زده‌اید",
}

_FILTER_FRAME = re.compile(
    r"https?://(?:10\.10\.\d{1,3}\.\d{1,3}|\[?d0:0:0:0:0:0:0:11(?::80)?\]?|\[?d0::11\]?)", re.I
)
_FILTER_TARGET = re.compile(
    r"^https?://(?:10\.10\.34\.\d{1,3}|(?:www\.)?peyvandha\.ir|(?:www\.)?internet\.ir/1-2)", re.I
)
_CHALLENGE = re.compile(
    r"cf-chl|cf_chl_opt|just a moment\.\.\.|attention required! \| cloudflare|ddos-guard"
    r"|__arcsjs|checking your browser|sucuri_cloudproxy|_incapsula_resource|px-captcha"
    r"|captcha|cf-turnstile|کپچا|کد امنیتی|ربات نیست|robot check|verify you are (?:a )?human"
    r"|are you (?:a )?human|not a robot|در حال انتقال به سایت مورد نظر",
    re.I,
)
_LOGIN_PATH = re.compile(r"/(?:log-?in|sign-?in|sso|auth|account/login)(?:[/?.]|$)", re.I)
_DEFAULT_PAGE = re.compile(
    r"welcome to nginx|apache2? .{0,20}default page|it works!|iis windows server"
    r"|default web site page|directadmin .{0,30}default|plesk .{0,20}default", re.I
)
_SUSPENDED = re.compile(
    r"account (?:has been )?suspended|this domain is for sale|domain (?:is )?parked"
    r"|حساب .{0,30}(?:مسدود|تعلیق)|این دامنه .{0,20}فروش", re.I
)


@dataclass
class Verdict:
    status: str
    reason: str
    flags: list[str] = field(default_factory=list)
    needs_browser: bool = False

    @property
    def text(self) -> str:
        return REASONS.get(self.reason, self.reason)


def _rich(page: Page) -> bool:
    size = len(page.text)
    return size >= 400 or (size >= 120 and page.internal_links >= 5)


def is_filter_page(html: str, page: Page | None, final_url: str = "", location: str = "",
                   ip: str = "") -> bool:
    if ip and is_filter_ip(ip):
        return True
    if _FILTER_TARGET.match(final_url or "") or _FILTER_TARGET.match(location or ""):
        return True
    if page and any(_FILTER_FRAME.search(src) for src in page.iframes):
        return True
    small = len(html) < 3000 and (page is None or (page.internal_links == 0 and len(page.text) < 200))
    return small and bool(re.search(r"10\.10\.34\.\d{1,3}|d0::11", html))


def assess(page: Page, html: str, *, status: int, final_url: str, content_type: str = "",
           location: str = "", ip: str = "", ms: int | None = None, slow_ms: int = 8000,
           cut_short: bool = False, broken_assets: int = 0, foreign_assets: int = 0,
           via_browser: bool = False) -> Verdict:
    """Verdict for one answered request."""
    if is_filter_page(html, page, final_url, location, ip):
        return Verdict("filtered", "filter_page")

    size = len(page.text)
    links = page.internal_links
    thin = size < 900 and links < 12

    if thin and _CHALLENGE.search(f"{page.title} {html[:200_000]}"):
        return Verdict("unknown", "captcha")
    if status == 401:
        return Verdict("unknown", "http_401")
    if page.has_password and (
        (size < 700 and links < 15) or (_LOGIN_PATH.search(final_url) and size < 1500)
    ):
        return Verdict("unknown", "login")

    flags: list[str] = []
    if ms is not None and ms >= slow_ms:
        flags.append("slow")
    if cut_short or broken_assets or foreign_assets:
        flags.append("incomplete")

    if status >= 400:
        # An error status with a real page behind it still opens for a person.
        if _rich(page) and status not in (403, 429) and links >= 5:
            if "incomplete" not in flags:
                flags.append("incomplete")
            return Verdict("working", "ok_partial", flags)
        code = {403: "http_403", 404: "http_404", 410: "http_404", 429: "http_429"}.get(
            status, "http_5xx" if status >= 500 else "http_4xx"
        )
        return Verdict("unknown", code, needs_browser=status == 403)
    if status >= 300:
        return Verdict("unknown", "redirect", needs_browser=True)

    head = f"{page.title} {page.text[:600]}"
    if size < 2500 and _DEFAULT_PAGE.search(head):
        return Verdict("unknown", "default_page")
    if size < 2500 and _SUSPENDED.search(head):
        return Verdict("unknown", "suspended")
    if "html" not in content_type.lower() and content_type and (size or html):
        return Verdict("working", "ok_file", flags)
    if page.needs_js and not via_browser:
        return Verdict("unknown", "ok_shell", flags, needs_browser=True)
    if size >= 20 or page.images >= 1 or links >= 1:
        reason = "ok_partial" if "incomplete" in flags else "ok_js" if via_browser else "ok"
        return Verdict("working", reason, flags)
    if page.title or size:
        if "incomplete" not in flags:
            flags.append("incomplete")
        return Verdict("working", "ok_shell", flags, needs_browser=not via_browser)
    return Verdict("unknown", "empty", needs_browser=not via_browser)


def better(a, b):
    """The stronger of two (verdict, ...) tuples; first one wins a tie."""
    if a is None:
        return b
    if b is None:
        return a
    return b if RANK[b[0].status] > RANK[a[0].status] else a


def looks_like_login_url(url: str) -> bool:
    return bool(_LOGIN_PATH.search(urlsplit(url).path))

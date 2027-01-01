"""Verdict rules: Working, Unknown, Filtered or Unreachable.

One rule outranks every other: a site that can be opened is never reported as
dead. So several attempts are judged separately and the *best* one wins, and a
page only becomes Unknown when it holds a challenge AND little of its own
content. A shop with a login box in its header is a working shop.

Filtering signatures come from mafalamanero/blocking-fingerprints (OONI,
Censored Planet and CensorBib patterns for IR); the DNS side follows
hatamiarash7/CheckFiltering, widened from three addresses to the whole /24.
"""
from __future__ import annotations

import ipaddress
import re
from dataclasses import dataclass, field
from urllib.parse import urlsplit

from .extract import Doc, host_of, parse

FILTER_NET = ipaddress.ip_network("10.10.34.0/24")

_FILTER_ADDR = r"(?:10\.10\.34\.\d{1,3}|\[d0:0:0:0:0:0:0:11:80\]|\[d0::11\])"
_FILTER_FRAME = re.compile(rf"^(?:https?:)?//{_FILTER_ADDR}(?::\d+)?(?:[/?#]|$)", re.I)
_FILTER_JUMP = re.compile(
    rf"location(?:\.href)?\s*(?:=|\.replace\(|\.assign\()\s*['\"]https?://(?:{_FILTER_ADDR}|(?:www\.)?peyvandha\.ir)", re.I)
_FILTER_TITLE = re.compile(r"^\s*M\d{1,2}-\d{1,2}\s*$")
_FILTER_WORDS = re.compile(r"دسترسی به (?:این )?(?:تارنما|سایت|وب.?سایت)[یي]? (?:فراخوانده شده|مورد نظر).{0,40}(?:امکان.?پذیر ن|مقدور ن)")
_FILTER_HOSTS = {"peyvandha.ir", "internet.ir"}

_ANTIBOT = re.compile(
    r"just a moment|checking your browser|verif(?:y|ying) (?:that )?you are (?:a )?human|attention required!|"
    r"/cdn-cgi/challenge-platform/|ddos protection by|__arcsjs|transferring to (?:the )?website|"
    r"در حال انتقال به (?:سایت|وب.?سایت)|در حال بررسی مرورگر|بررسی امنیت مرورگر|are you a robot|"
    r"من ربات نیستم|ربات نیستید|enable javascript and cookies to continue", re.I)
_CAPTCHA = re.compile(r"captcha|cf-turnstile|کد امنیتی|تصویر امنیتی|عبارت امنیتی", re.I)
_SUSPENDED = re.compile(r"account (?:has been )?suspended|این (?:حساب|سایت|وب.?سایت) .{0,30}(?:مسدود|معلق|تعلیق)", re.I)

STATUS_FA = {
    400: "درخواست را نپذیرفت", 401: "ورود می‌خواهد", 403: "اجازه‌ی دسترسی نداد", 404: "صفحه را پیدا نکرد",
    407: "احراز هویت پراکسی می‌خواهد", 429: "درخواست‌ها را محدود کرده", 451: "به دلیل حقوقی بسته است",
    500: "خطای داخلی دارد", 502: "پشت‌صحنه‌اش پاسخ نمی‌دهد", 503: "فعلاً سرویس نمی‌دهد", 504: "پشت‌صحنه‌اش دیر پاسخ داد",
}

WORKING, ANSWERED, FILTERED, TOUCHED, SILENT = 50, 40, 30, 20, 10


@dataclass
class Attempt:
    """One try at opening one address with one tool."""
    url: str
    via: str
    final_url: str = ""
    status: int = 0
    headers: dict = field(default_factory=dict)
    html: str = ""
    ip: str = ""
    error: str = ""
    load_ms: int = 0
    partial: bool = False
    failed_assets: int = 0
    dns_filtered: bool = False
    connected: bool = False


@dataclass
class Verdict:
    status: str
    rank: int
    reason: str
    url: str = ""
    load_ms: int = 0
    slow: bool = False
    incomplete: bool = False
    needs_browser: bool = False
    code: int = 0
    doc: Doc | None = None

    def as_attempt(self, via: str) -> dict:
        return {"url": self.url, "via": via, "status": self.status, "reason": self.reason, "ms": self.load_ms}


def is_filter_ip(ip: str) -> bool:
    try:
        return ipaddress.ip_address(ip) in FILTER_NET
    except ValueError:
        return False


def filtered_by(attempt: Attempt, doc: Doc) -> str:
    """Why this is the filtering page, or an empty string."""
    if attempt.ip and is_filter_ip(attempt.ip):
        return f"نشانی به {attempt.ip} (صفحه‌ی فیلترینگ) می‌رود"
    final = urlsplit(attempt.final_url or attempt.url)
    asked = host_of(attempt.url)
    if final.hostname and (is_filter_ip(final.hostname)
                           or final.hostname.removeprefix("www.") in _FILTER_HOSTS and asked not in _FILTER_HOSTS):
        return f"به صفحه‌ی فیلترینگ ({final.hostname}) فرستاده شد"
    if doc.refresh and is_filter_ip(urlsplit(doc.refresh).hostname or ""):
        return "به صفحه‌ی فیلترینگ فرستاده می‌شود"
    # An article *about* filtering may quote the address. Only a real frame with
    # nothing else on the page, or a script that leaves for it, is the filter.
    if len(doc.text) < 400 and any(_FILTER_FRAME.match(src) for src in doc.frames):
        return "قاب (iframe) صفحه‌ی فیلترینگ تزریق شده است"
    if len(doc.text) < 400 and _FILTER_JUMP.search(attempt.html[:20_000]):
        return "به صفحه‌ی فیلترینگ فرستاده می‌شود"
    if _FILTER_TITLE.match(doc.title) or (len(doc.text) < 3000 and _FILTER_WORDS.search(doc.text)):
        return "متن صفحه، صفحه‌ی فیلترینگ است"
    return ""


def challenge_in(attempt: Attempt, doc: Doc) -> str:
    """Why the content cannot be read, for thin pages only."""
    head = attempt.html[:60_000]
    if attempt.headers.get("cf-mitigated") or _ANTIBOT.search(doc.title) or _ANTIBOT.search(head):
        return "صفحه‌ی ضدربات نشان می‌دهد"
    if _CAPTCHA.search(head):
        return "کپچا می‌خواهد"
    if doc.passwords:
        return "فقط صفحه‌ی ورود دیده می‌شود"
    if _SUSPENDED.search(doc.text):
        return "میزبان، این حساب را بسته است"
    return ""


def judge(attempt: Attempt, *, slow_after: float = 8) -> Verdict:
    base = {"url": attempt.final_url or attempt.url, "load_ms": attempt.load_ms, "code": attempt.status}

    if not attempt.status and not attempt.html:
        if attempt.dns_filtered:
            return Verdict("filtered", FILTERED, "دی‌ان‌اس آن را به صفحه‌ی فیلترینگ می‌فرستد", **base)
        if attempt.connected:
            return Verdict("unknown", TOUCHED, "اتصال برقرار شد ولی پاسخی نیامد", needs_browser=True, **base)
        return Verdict("unreachable", SILENT, attempt.error or "پاسخی نیامد", needs_browser=True, **base)

    kind = attempt.headers.get("content-type", "").lower()
    if kind and "html" not in kind and "xml" not in kind:
        doc = Doc(url=base["url"], text=attempt.html[:4000])
    else:
        doc = parse(attempt.html, base["url"])
        doc.raw = attempt.html
    base["doc"] = doc

    why = filtered_by(attempt, doc)
    if why:
        return Verdict("filtered", FILTERED, why, **base)

    thin = len(doc.text) < 600 and len(doc.links) < 10
    code = attempt.status
    if thin:
        why = challenge_in(attempt, doc)
        if why:
            return Verdict("unknown", ANSWERED, why, **base)
        if code >= 400:
            note = STATUS_FA.get(code, "خطا داد")
            return Verdict("unknown", ANSWERED, f"سرور {note} (HTTP {code})", needs_browser=code != 404, **base)

    notes, incomplete = [], False
    if code >= 400:
        notes.append(f"محتوا باز شد، با اینکه کد HTTP {code} است")
        incomplete = True
    if attempt.partial:
        notes.append("بارگذاری کامل نشد")
        incomplete = True
    if attempt.failed_assets:
        notes.append(f"{attempt.failed_assets} فایل صفحه باز نشد")
        incomplete = True
    if doc.foreign_assets:
        notes.append(f"{doc.foreign_assets} فایل از سرور دیگری می‌خواهد")
        incomplete = True

    if not doc.text and not doc.title and not doc.images and not doc.frames:
        if attempt.via == "browser" or not attempt.html.strip():
            return Verdict("unknown", ANSWERED, "سرور پاسخ داد ولی صفحه خالی است", needs_browser=True, **base)
    slow = attempt.load_ms >= slow_after * 1000
    if slow:
        notes.append(f"{round(attempt.load_ms / 1000)} ثانیه طول کشید")
    verdict = Verdict("working", WORKING, "، ".join(notes) or "محتوای سایت باز شد",
                      slow=slow, incomplete=incomplete, **base)
    if doc.shell and attempt.via != "browser":
        verdict.needs_browser = True
        verdict.rank -= 1  # let the rendered version replace this one
        verdict.incomplete = True
        verdict.reason = "پوسته‌ی سایت باز شد؛ محتوایش با جاوااسکریپت ساخته می‌شود"
    return verdict


def best(verdicts: list[Verdict]) -> Verdict:
    """The most favourable verdict; on a tie, the complete and quick one."""
    return max(verdicts, key=lambda v: (v.rank, not v.incomplete, not v.slow, -v.load_ms))

"""Resilient Multi-Stage Verification & Content Extraction Engine.

Priority #1: NEVER report a site as dead (`unreachable`) if it can be opened in any way.
A false "dead" is the worst failure.

Pipeline per target:
1. Check permanent `user_overrides` (`delete` -> skip; `mark_working` -> wins over engine).
2. Explicit Domestic/System DNS Resolution (`offline_bundle/bin/dnsx` + `dnspython` with `configure=False`).
   Detects `10.10.34.0/24` Iranian ISP DNS poisoning (`CheckFiltering` / OONI fingerprints).
3. URL Variant Matrix (`https://`, `http://`, without `www` and with `www`) via `offline_bundle/bin/httpx`
   (`-duc -auth=false -r <resolvers>`) + resilient Python HTTP probe with long timeouts and retries.
4. Headless Browser Verification (`playwright` + local `/usr/bin/chromium`) for JS/SPA pages,
   slow servers, and subresource failure tracking (`#incomplete` / `#ناقص`, `#slow` / `#کند`).
5. Exact 4-state verdict: `working`, `unknown`, `filtered`, `unreachable` + full `check_history` & outgoing audit.
"""

from __future__ import annotations
import json
import os
import re
import shutil
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import ssl
from pathlib import Path
from urllib.parse import urljoin, urlparse, urlunparse

import dns.resolver
import trafilatura
from bs4 import BeautifulSoup

from engine.db import IntranetDB, canonicalize_url, extract_domain
from engine.normalizer import normalize_persian_english
from engine.shutdown_guard import (
    build_explicit_resolver_list,
    is_filtering_ip,
    write_resolvers_file,
)
from engine.tagger import get_tagger

ROOT_DIR = Path(__file__).resolve().parent.parent
BIN_DIR = ROOT_DIR / "offline_bundle" / "bin"
DNSX_BIN = BIN_DIR / "dnsx"
HTTPX_BIN = BIN_DIR / "httpx"

# Never download or execute binary/archive files (Hard Rule)
BINARY_EXTENSIONS = {
    ".exe", ".msi", ".bat", ".cmd", ".sh", ".run", ".appimage", ".deb", ".rpm", ".apk",
    ".dmg", ".pkg", ".iso", ".img", ".zip", ".rar", ".7z", ".tar", ".gz", ".bz2", ".xz",
    ".zst", ".whl", ".egg", ".jar", ".war", ".so", ".dll", ".dylib", ".bin",
    ".mp3", ".mp4", ".mkv", ".avi", ".mov", ".flac", ".ogg", ".webm",
    ".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx",
}

# Iranian Censorship Blockpage Fingerprints (even with HTTP 200)
FILTERING_HTML_PATTERNS = [
    re.compile(r"10\.10\.34\.\d{1,3}", re.IGNORECASE),
    re.compile(r"peyvandha\.ir", re.IGNORECASE),
    re.compile(r"دسترسی به تارنمای مورد نظر امکان.?پذیر نمی.?باشد"),
    re.compile(r"کارگروه تعیین مصادیق محتوای مجرمانه"),
    re.compile(r" مشترک گرامی.*دسترسی به این سایت امکان.?پذیر نمی.?باشد"),
]

# CAPTCHA & Anti-Bot Fingerprints -> `unknown` (never bypass!)
CAPTCHA_PATTERNS = [
    re.compile(r"g-recaptcha|h-captcha|cf-turnstile|arcaptcha|bibot", re.IGNORECASE),
    re.compile(r"captcha-form|captcha_image|recaptcha/api", re.IGNORECASE),
    re.compile(r"کد امنیتی را وارد کنید|لطفا.? تایید کنید ربات نیستید|تأیید هویت امنیتی|کپچا"),
    re.compile(r"verify you are human|complete the security check|attention required! \| cloudflare", re.IGNORECASE),
    re.compile(r"checking your browser before accessing|arvancloud security|لطفا چند لحظه صبر کنید.*آروان", re.IGNORECASE),
]


def is_binary_url(url: str) -> bool:
    path = (urlparse(url).path or "").lower()
    for ext in BINARY_EXTENSIONS:
        if path.endswith(ext):
            return True
    return False


def find_chromium_executable() -> str | None:
    for candidate in ("/usr/bin/chromium", "/usr/bin/chromium-browser", "/usr/bin/google-chrome"):
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            return candidate
    return shutil.which("chromium") or shutil.which("chromium-browser") or shutil.which("google-chrome")


def generate_url_variants(raw_url: str) -> list[str]:
    """Generate http/https and www/non-www URL variants while preserving path and port."""
    cleaned = raw_url.strip()
    if "://" not in cleaned:
        cleaned = f"https://{cleaned}"
    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if not host:
        return []

    port = parsed.port
    path = parsed.path or "/"
    query = parsed.query

    # Localhost / IP literals don't have www variants and should prioritize explicit scheme first
    is_ip_or_local = host in ("localhost", "127.0.0.1", "::1") or bool(
        re.match(r"^\d{1,3}(\.\d{1,3}){3}$", host)
    )
    if is_ip_or_local:
        schemes = [parsed.scheme.lower()] if parsed.scheme else ["http"]
        if "http" not in schemes and port is None:
            schemes.append("http")
        hosts = [host]
    else:
        bare = host[4:] if host.startswith("www.") else host
        www = f"www.{bare}"
        hosts = [host, www if host == bare else bare]
        schemes = ["https", "http"] if parsed.scheme.lower() == "https" else ["http", "https"]

    variants: list[str] = []
    for sch in schemes:
        for h in hosts:
            netloc = f"{h}:{port}" if port else h
            v = urlunparse((sch, netloc, path, "", query, ""))
            if v not in variants:
                variants.append(v)
    return variants


def detect_filtering_in_content(final_url: str, html: str, resolved_ips: list[str]) -> tuple[bool, str]:
    """Detect Iranian DNS/HTTP-200/iframe censorship fingerprints."""
    for ip in resolved_ips:
        if is_filtering_ip(ip):
            return True, f"مسدودسازی DNS شناسایی شد (آدرس فیلترینگ {ip} در رنج 10.10.34.0/24)"

    host = (urlparse(final_url).hostname or "").lower()
    if is_filtering_ip(host) or "peyvandha.ir" in host:
        return True, f"تغییرمسیر به صفحهٔ فیلترینگ ({host})"

    if html:
        soup = BeautifulSoup(html[:80000], "lxml")
        for iframe in soup.find_all("iframe"):
            src = (iframe.get("src") or "").strip()
            if "10.10.34." in src or "peyvandha.ir" in src:
                return True, f"تزریق iframe فیلترینگ با کد ۲۰۰ شناسایی شد ({src})"

        norm_sample = normalize_persian_english(html[:50000])
        for pat in FILTERING_HTML_PATTERNS:
            if pat.search(html[:50000]) or pat.search(norm_sample):
                return True, "امضای صفحهٔ فیلترینگ ایران در محتوای پاسخ شناسایی شد (حتی با HTTP 200)"

    return False, ""


def detect_unknown_gate(http_status: int, html: str, visible_text: str) -> tuple[bool, str]:
    """Detect CAPTCHA, anti-bot WAF, login wall, or server error where content cannot be read."""
    if http_status in (401, 407):
        return True, f"نیازمند ورود/احراز هویت (HTTP {http_status}) — طبق قانون دور زده نمی‌شود"
    if http_status == 429:
        return True, "محدودیت نرخ درخواست سرور (HTTP 429) — رعایت محدودیت نرخ"

    sample_html = (html or "")[:60000]
    for pat in CAPTCHA_PATTERNS:
        if pat.search(sample_html):
            # Only classify as unknown if page doesn't already expose rich public article/directory content
            if len(visible_text.strip()) < 750:
                return True, "صفحهٔ چالش امنیتی / CAPTCHA یا ضدربات شناسایی شد (محتوا قابل خواندن خودکار نیست)"

    if http_status == 403 and len(visible_text.strip()) < 500:
        return True, "دسترسی توسط فایروال/ضدربات محدود شده است (HTTP 403)"

    if http_status >= 500 and len(visible_text.strip()) < 400:
        return True, f"سرور پاسخ داد اما خطای داخلی برگرداند (HTTP {http_status})"

    # Detect pure login gate (<input type="password">) with minimal public text
    if "<input" in sample_html.lower() and 'type="password"' in sample_html.lower().replace("'", '"'):
        if len(visible_text.strip()) < 380:
            return True, "صفحهٔ ورود به حساب کاربری (بدون محتوای عمومی قابل نمایه)"

    return False, ""


def extract_page_content_and_sections(base_url: str, html: str) -> dict:
    """Extract title, clean main text, section anchors, and public links (adapted from trafilatura + PersianCrawler)."""
    if not html:
        return {"title": "", "text": "", "sections": [], "links": []}

    soup = BeautifulSoup(html, "lxml")
    title = ""
    if soup.title and soup.title.string:
        title = soup.title.string.strip()

    # Extract structured sections (h1-h4 with optional id/anchor, plus directory folder rows)
    sections: list[dict] = []
    for heading_tag in soup.find_all(["h1", "h2", "h3", "h4"]):
        h_text = heading_tag.get_text(" ", strip=True)
        if not h_text:
            continue
        sec_id = heading_tag.get("id") or ""
        if not sec_id:
            a_anchor = heading_tag.find("a", attrs={"id": True}) or heading_tag.find("a", attrs={"name": True})
            if a_anchor:
                sec_id = a_anchor.get("id") or a_anchor.get("name") or ""
        sec_url = f"{base_url}#{sec_id}" if sec_id else base_url

        # Gather following sibling text up to next heading
        para_parts: list[str] = []
        for sib in heading_tag.find_next_siblings():
            if sib.name in ("h1", "h2", "h3", "h4"):
                break
            txt = sib.get_text(" ", strip=True)
            if txt:
                para_parts.append(txt)
            if sum(len(x) for x in para_parts) > 500:
                break
        sections.append(
            {
                "heading": h_text[:180],
                "url": sec_url,
                "text": " ".join(para_parts)[:600],
            }
        )

    # Extract outbound links AND treat repository subfolder/package links as navigable sections
    links: list[dict] = []
    seen_hrefs: set[str] = set()
    for a_tag in soup.find_all("a", href=True):
        raw_href = (a_tag.get("href") or "").strip()
        if not raw_href or raw_href.startswith(("javascript:", "mailto:", "tel:", "data:", "#")):
            continue
        abs_url = urljoin(base_url, raw_href)
        canon_link = canonicalize_url(abs_url)
        if not canon_link or canon_link in seen_hrefs:
            continue
        seen_hrefs.add(canon_link)
        anchor = a_tag.get_text(" ", strip=True)[:160]

        # If link is a binary package file (.whl, .tar.gz, .deb), index its name in section text WITHOUT following/downloading it!
        if is_binary_url(canon_link):
            sections.append(
                {
                    "heading": anchor or Path(urlparse(canon_link).path).name,
                    "url": base_url,
                    "text": f"بسته/فایل در مخزن: {anchor} {Path(urlparse(canon_link).path).name}",
                }
            )
            continue

        links.append({"url": canon_link, "anchor": anchor})

    # Primary text extraction with trafilatura, merged with visible DOM text so directory indexes aren't lost
    traf_text = ""
    try:
        traf_text = trafilatura.extract(
            html,
            include_links=False,
            include_tables=True,
            favor_recall=True,
        ) or ""
    except Exception:
        traf_text = ""

    # Remove script/style/noscript for fallback visible text
    for noise in soup(["script", "style", "noscript", "template"]):
        noise.decompose()
    dom_text = soup.get_text(" ", strip=True)

    combined_text = traf_text if len(traf_text) >= len(dom_text) * 0.55 and len(traf_text) > 120 else dom_text
    if traf_text and traf_text != combined_text:
        combined_text = f"{traf_text}\n{dom_text}"

    return {
        "title": title,
        "text": combined_text[:120000],
        "sections": sections[:40],
        "links": links[:300],
    }


class SiteVerifier:
    """Multi-resolver, multi-protocol, headless-backed verifier."""

    def __init__(
        self,
        db: IntranetDB,
        custom_resolvers: list[str] | None = None,
        mock_dns_map: dict[str, list[str]] | None = None,
        http_timeout_sec: float = 14.0,
        slow_threshold_ms: int = 2000,
    ) -> None:
        self.db = db
        resolver_info = build_explicit_resolver_list(custom_resolvers)
        self.resolvers: list[str] = resolver_info["resolvers"]
        self.rejected_foreign_resolvers: list[str] = resolver_info["system_rejected_foreign"]
        self.mock_dns_map = mock_dns_map or {}
        self.http_timeout_sec = http_timeout_sec
        self.slow_threshold_ms = slow_threshold_ms
        self.tagger = get_tagger()

    def resolve_domain_domestic(self, host: str) -> dict:
        """Resolve domain using explicit domestic/system resolvers via dnsx + dnspython."""
        clean_host = host.strip().lower()
        if clean_host in ("localhost", "127.0.0.1", "::1"):
            return {
                "ips": ["127.0.0.1"],
                "resolver_used": "loopback",
                "tool_used": "local-loopback",
                "all_filtered": False,
            }

        if clean_host in self.mock_dns_map:
            ips = self.mock_dns_map[clean_host]
            self.db.log_connection(
                tool="mock_dns",
                destination=clean_host,
                resolved_ip=",".join(ips),
                resolver_used="mock-local-resolver",
                purpose="آزمون محلی DNS",
                status="ok",
                latency_ms=1,
            )
            return {
                "ips": ips,
                "resolver_used": "mock-local-resolver",
                "tool_used": "mock_dns",
                "all_filtered": bool(ips) and all(is_filtering_ip(ip) for ip in ips),
            }

        # Direct IPv4 literal
        if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", clean_host):
            return {
                "ips": [clean_host],
                "resolver_used": "ip-literal",
                "tool_used": "ip-literal",
                "all_filtered": is_filtering_ip(clean_host),
            }

        collected_ips: list[str] = []
        winning_resolver = ""
        tool_used = "dnspython"

        # 1. Run ProjectDiscovery `dnsx` with `-duc -auth=false -r <explicit_resolvers>`
        if DNSX_BIN.exists() and self.resolvers:
            with tempfile.TemporaryDirectory(prefix="intranet_dnsx_") as tmpd:
                res_file = write_resolvers_file(self.resolvers[:6], Path(tmpd) / "resolvers.txt")
                t0 = time.monotonic()
                try:
                    proc = subprocess.run(
                        [
                            str(DNSX_BIN),
                            "-duc",
                            "-auth=false",
                            "-silent",
                            "-json",
                            "-a",
                            "-resp",
                            "-retry", "2",
                            "-timeout", "4s",
                            "-r", str(res_file),
                        ],
                        input=f"{clean_host}\n",
                        text=True,
                        capture_output=True,
                        timeout=12,
                    )
                    elapsed_ms = int((time.monotonic() - t0) * 1000)
                    for line in (proc.stdout or "").splitlines():
                        line = line.strip()
                        if not line:
                            continue
                        data = json.loads(line)
                        a_recs = data.get("a") or []
                        res_used = (data.get("resolver") or [""])[0] if isinstance(data.get("resolver"), list) else str(data.get("resolver") or "")
                        for ip in a_recs:
                            if ip not in collected_ips:
                                collected_ips.append(ip)
                        if a_recs:
                            winning_resolver = res_used or self.resolvers[0]
                            tool_used = "dnsx"
                    self.db.log_connection(
                        tool="dnsx",
                        destination=clean_host,
                        resolved_ip=",".join(collected_ips),
                        resolver_used=winning_resolver or ",".join(self.resolvers[:3]),
                        purpose="ابهام‌زدایی DNS با dnsx (بدون سرور خارجی)",
                        status="ok" if collected_ips else "no_answer",
                        latency_ms=elapsed_ms,
                    )
                except Exception as exc:
                    self.db.log_connection(
                        tool="dnsx",
                        destination=clean_host,
                        resolver_used=",".join(self.resolvers[:3]),
                        purpose="ابهام‌زدایی DNS با dnsx",
                        status="error",
                        notes=type(exc).__name__,
                    )

        # 2. Query multiple domestic resolvers individually with dnspython (`configure=False`)
        #    Especially important if first resolver returned 10.10.34.x or timed out!
        non_filtered_ips = [ip for ip in collected_ips if not is_filtering_ip(ip)]
        if not non_filtered_ips:
            for resolver_ip in self.resolvers[:6]:
                res = dns.resolver.Resolver(configure=False)
                res.nameservers = [resolver_ip]
                res.timeout = 3.5
                res.lifetime = 4.5
                t0 = time.monotonic()
                try:
                    ans = res.resolve(clean_host, "A")
                    elapsed_ms = int((time.monotonic() - t0) * 1000)
                    ans_ips = [rdata.address for rdata in ans]
                    for ip in ans_ips:
                        if ip not in collected_ips:
                            collected_ips.append(ip)
                    self.db.log_connection(
                        tool="dnspython",
                        destination=clean_host,
                        resolved_ip=",".join(ans_ips),
                        resolver_used=resolver_ip,
                        purpose="پرس‌وجوی مستقیم DNS داخلی",
                        status="ok",
                        latency_ms=elapsed_ms,
                    )
                    if any(not is_filtering_ip(ip) for ip in ans_ips):
                        winning_resolver = resolver_ip
                        tool_used = f"{tool_used}+dnspython" if tool_used == "dnsx" else "dnspython"
                        break
                    elif not winning_resolver:
                        winning_resolver = resolver_ip
                except Exception as exc:
                    elapsed_ms = int((time.monotonic() - t0) * 1000)
                    self.db.log_connection(
                        tool="dnspython",
                        destination=clean_host,
                        resolver_used=resolver_ip,
                        purpose="پرس‌وجوی مستقیم DNS داخلی",
                        status="failed",
                        latency_ms=elapsed_ms,
                        notes=type(exc).__name__,
                    )

        # Prefer non-filtered IPs if at least one domestic resolver returned clean IP
        clean_ips = [ip for ip in collected_ips if not is_filtering_ip(ip)]
        ordered_ips = clean_ips + [ip for ip in collected_ips if is_filtering_ip(ip)]
        all_filtered = bool(ordered_ips) and len(clean_ips) == 0

        return {
            "ips": ordered_ips,
            "resolver_used": winning_resolver,
            "tool_used": tool_used,
            "all_filtered": all_filtered,
        }

    def _probe_httpx_cli(self, variant_url: str) -> dict | None:
        """Probe URL with ProjectDiscovery httpx binary (`-duc -auth=false -r <resolvers>`)."""
        if not HTTPX_BIN.exists():
            return None
        parsed = urlparse(variant_url)
        is_local = (parsed.hostname or "") in ("127.0.0.1", "localhost")
        with tempfile.TemporaryDirectory(prefix="intranet_httpx_") as tmpd:
            cmd = [
                str(HTTPX_BIN),
                "-duc",
                "-auth=false",
                "-silent",
                "-json",
                "-u", variant_url,
                "-status-code",
                "-title",
                "-response-time",
                "-follow-redirects",
                "-maxr", "5",
                "-timeout", str(max(5, int(self.http_timeout_sec))),
                "-retries", "1",
            ]
            if not is_local and self.resolvers:
                res_file = write_resolvers_file(self.resolvers[:6], Path(tmpd) / "resolvers.txt")
                cmd.extend(["-r", str(res_file)])

            t0 = time.monotonic()
            try:
                proc = subprocess.run(cmd, text=True, capture_output=True, timeout=int(self.http_timeout_sec) + 8)
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                for line in (proc.stdout or "").splitlines():
                    line = line.strip()
                    if not line:
                        continue
                    obj = json.loads(line)
                    self.db.log_connection(
                        tool="httpx",
                        destination=variant_url,
                        resolved_ip=str(obj.get("host") or ""),
                        resolver_used="explicit-domestic" if not is_local else "loopback",
                        purpose="بررسی اولیه HTTP/HTTPS با httpx",
                        status=str(obj.get("status_code") or "ok"),
                        latency_ms=elapsed_ms,
                    )
                    return obj
            except Exception as exc:
                self.db.log_connection(
                    tool="httpx",
                    destination=variant_url,
                    purpose="بررسی اولیه HTTP/HTTPS با httpx",
                    status="error",
                    notes=type(exc).__name__,
                )
        return None

    def _fetch_http_python(self, variant_url: str) -> dict:
        """Fetch raw HTML body & headers via Python urllib with permissive TLS for legacy domestic certs."""
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE

        req = urllib.request.Request(
            variant_url,
            headers={
                "User-Agent": "Mozilla/5.0 (X11; Ubuntu; Linux x86_64) IntranetSearch/1.0",
                "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                "Accept-Language": "fa-IR,fa;q=0.9,en-US;q=0.7,en;q=0.6",
            },
        )
        t0 = time.monotonic()
        try:
            with urllib.request.urlopen(req, timeout=self.http_timeout_sec, context=ctx) as resp:
                status_code = int(resp.getcode() or 200)
                final_url = resp.geturl() or variant_url
                ctype = (resp.headers.get("Content-Type") or "").lower()
                if any(bin_ct in ctype for bin_ct in ("application/octet-stream", "application/zip", "application/x-msdownload", "video/", "audio/")):
                    raw_bytes = b""
                else:
                    raw_bytes = resp.read(1_500_000)
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                html = raw_bytes.decode("utf-8", errors="replace")
                self.db.log_connection(
                    tool="python.urllib",
                    destination=variant_url,
                    purpose="دریافت محتوای HTML صفحه",
                    status=str(status_code),
                    latency_ms=elapsed_ms,
                )
                return {
                    "ok": True,
                    "status_code": status_code,
                    "final_url": final_url,
                    "html": html,
                    "load_time_ms": elapsed_ms,
                    "content_type": ctype,
                }
        except urllib.error.HTTPError as he:
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            try:
                err_body = he.read(300_000).decode("utf-8", errors="replace")
            except Exception:
                err_body = ""
            self.db.log_connection(
                tool="python.urllib",
                destination=variant_url,
                purpose="دریافت محتوای HTML صفحه",
                status=str(he.code),
                latency_ms=elapsed_ms,
                notes=f"HTTPError {he.code}",
            )
            return {
                "ok": True,
                "status_code": int(he.code),
                "final_url": he.geturl() or variant_url,
                "html": err_body,
                "load_time_ms": elapsed_ms,
                "content_type": (he.headers.get("Content-Type") or "").lower() if he.headers else "",
            }
        except Exception as exc:
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            self.db.log_connection(
                tool="python.urllib",
                destination=variant_url,
                purpose="دریافت محتوای HTML صفحه",
                status="unreachable",
                latency_ms=elapsed_ms,
                notes=type(exc).__name__,
            )
            return {
                "ok": False,
                "status_code": 0,
                "final_url": variant_url,
                "html": "",
                "load_time_ms": elapsed_ms,
                "error": str(exc),
            }

    def _probe_headless_chromium(self, target_url: str) -> dict:
        """Open URL in local headless Chromium via Playwright, tracking broken subresources & JS DOM."""
        chromium_bin = find_chromium_executable()
        if not chromium_bin:
            return {"ok": False, "error": "chromium-not-installed"}

        from playwright.sync_api import sync_playwright

        broken_assets: list[str] = []
        main_status = 0
        final_url = target_url
        html = ""
        t0 = time.monotonic()

        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(
                    executable_path=chromium_bin,
                    headless=True,
                    args=[
                        "--no-sandbox",
                        "--disable-dev-shm-usage",
                        "--disable-background-networking",
                        "--disable-component-update",
                        "--disable-domain-reliability",
                        "--disable-sync",
                        "--no-pings",
                        "--no-first-run",
                        "--ignore-certificate-errors",
                    ],
                )
                context = browser.new_context(
                    locale="fa-IR",
                    ignore_https_errors=True,
                    accept_downloads=False,  # Never download files!
                )
                page = context.new_page()

                def on_request_failed(req):
                    if req.resource_type in ("stylesheet", "script", "image", "font", "media"):
                        broken_assets.append(req.url)

                def on_response(resp):
                    if resp.request.resource_type in ("stylesheet", "script", "image", "font"):
                        if resp.status >= 400:
                            broken_assets.append(f"{resp.url} ({resp.status})")

                page.on("requestfailed", on_request_failed)
                page.on("response", on_response)

                nav_resp = page.goto(
                    target_url,
                    wait_until="load",
                    timeout=int(self.http_timeout_sec * 1000),
                )
                if nav_resp is not None:
                    main_status = nav_resp.status
                final_url = page.url or target_url
                html = page.content() or ""
                elapsed_ms = int((time.monotonic() - t0) * 1000)
                browser.close()

            self.db.log_connection(
                tool="chromium.headless",
                destination=target_url,
                purpose="رندر بدون رابط گرافیکی و بررسی منابع صفحه",
                status=str(main_status or 200),
                latency_ms=elapsed_ms,
                notes=f"broken_assets={len(broken_assets)}",
            )
            return {
                "ok": True,
                "status_code": main_status or 200,
                "final_url": final_url,
                "html": html,
                "load_time_ms": elapsed_ms,
                "broken_assets": broken_assets,
            }
        except Exception as exc:
            elapsed_ms = int((time.monotonic() - t0) * 1000)
            self.db.log_connection(
                tool="chromium.headless",
                destination=target_url,
                purpose="رندر بدون رابط گرافیکی و بررسی منابع صفحه",
                status="failed",
                latency_ms=elapsed_ms,
                notes=type(exc).__name__,
            )
            return {"ok": False, "error": str(exc), "load_time_ms": elapsed_ms, "broken_assets": broken_assets}

    def verify_and_index_url(
        self,
        url: str,
        save_page_content: bool = True,
        use_headless_for_assets: bool = True,
        depth: int = 0,
    ) -> dict:
        """Run full verification waterfall on `url` and persist check_history (+ page/tags/links if working)."""
        canon = canonicalize_url(url)
        if not canon:
            raise ValueError("آدرس واردشده معتبر نیست.")

        if self.db.is_deleted(canon):
            return {"url": canon, "status": "deleted", "reason": "این سایت توسط کاربر برای همیشه حذف شده است."}

        variants = generate_url_variants(canon)
        primary_host = urlparse(variants[0]).hostname or ""

        # Step 1: Explicit Domestic DNS Check
        dns_res = self.resolve_domain_domestic(primary_host)
        resolved_ips: list[str] = dns_res["ips"]
        resolver_used: str = dns_res["resolver_used"]
        tools_chain: list[str] = [dns_res["tool_used"]]

        if dns_res["all_filtered"]:
            return self.db.record_verification_result(
                url=canon,
                engine_status="filtered",
                reason=f"پاسخ DNS در رنج فیلترینگ 10.10.34.0/24 ({','.join(resolved_ips)})",
                http_status=0,
                load_time_ms=0,
                resolved_ip=",".join(resolved_ips),
                resolver_used=resolver_used,
                tool_used="+".join(tools_chain),
            )

        # Also check www/bare alternate DNS if primary didn't resolve
        if not resolved_ips and len(variants) > 1:
            alt_host = urlparse(variants[1]).hostname or ""
            if alt_host and alt_host != primary_host:
                alt_dns = self.resolve_domain_domestic(alt_host)
                resolved_ips = alt_dns["ips"]
                resolver_used = alt_dns["resolver_used"] or resolver_used
                if alt_dns["all_filtered"]:
                    return self.db.record_verification_result(
                        url=canon,
                        engine_status="filtered",
                        reason=f"پاسخ DNS دامنهٔ جایگزین در رنج فیلترینگ ({','.join(resolved_ips)})",
                        resolved_ip=",".join(resolved_ips),
                        resolver_used=resolver_used,
                        tool_used="+".join(tools_chain),
                    )

        best_unknown: dict | None = None
        best_filtered: dict | None = None

        # Step 2: Try URL variants (`https`/`http`, `www`/non-`www`) with httpx + Python + Headless Chromium
        for variant in variants:
            if is_binary_url(variant):
                continue

            httpx_meta = self._probe_httpx_cli(variant)
            if httpx_meta and "httpx" not in tools_chain:
                tools_chain.append("httpx")

            http_res = self._fetch_http_python(variant)
            broken_assets: list[str] = []

            # Inspect subresources or fallback to Headless Chromium when:
            # - HTTP probe failed, OR
            # - Page has <link rel="stylesheet">/<script src=>/<img> and `use_headless_for_assets` is True, OR
            # - Body looks like a JS/SPA shell (< 200 chars of visible text)
            needs_headless = not http_res["ok"]
            if http_res["ok"] and use_headless_for_assets:
                raw_html = http_res["html"]
                extracted_pre = extract_page_content_and_sections(http_res["final_url"], raw_html)
                has_subresources = any(tag in raw_html.lower() for tag in ("<link ", "<script ", "<img "))
                if len(extracted_pre["text"].strip()) < 220 or has_subresources:
                    needs_headless = True

            if needs_headless:
                hl = self._probe_headless_chromium(variant)
                if hl.get("ok"):
                    if "chromium.headless" not in tools_chain:
                        tools_chain.append("chromium.headless")
                    broken_assets = hl.get("broken_assets") or []
                    # Keep the longer / richer HTML between raw fetch and JS-rendered DOM
                    if not http_res["ok"] or len(hl.get("html") or "") >= len(http_res.get("html") or "") * 0.8:
                        http_res = {
                            "ok": True,
                            "status_code": hl["status_code"],
                            "final_url": hl["final_url"],
                            "html": hl["html"],
                            "load_time_ms": max(http_res.get("load_time_ms", 0), hl["load_time_ms"]),
                            "content_type": "text/html",
                        }

            if not http_res["ok"]:
                continue

            final_url = http_res["final_url"]
            status_code = int(http_res["status_code"] or 200)
            html = http_res["html"] or ""
            load_time_ms = int(http_res["load_time_ms"] or 0)

            # Check Filtering (even with HTTP 200!)
            is_filt, filt_reason = detect_filtering_in_content(final_url, html, resolved_ips)
            if is_filt:
                best_filtered = {
                    "reason": filt_reason,
                    "status_code": status_code,
                    "load_time_ms": load_time_ms,
                    "final_url": final_url,
                }
                continue

            parsed_content = extract_page_content_and_sections(final_url, html)
            visible_text = parsed_content["text"]

            # Check CAPTCHA / Anti-Bot / Login / 5xx (`unknown`)
            is_unk, unk_reason = detect_unknown_gate(status_code, html, visible_text)
            if is_unk:
                best_unknown = {
                    "reason": unk_reason,
                    "status_code": status_code,
                    "load_time_ms": load_time_ms,
                    "final_url": final_url,
                    "title": parsed_content["title"],
                }
                continue

            # If ANY readable content opened (even with broken assets or slow load), it is WORKING!
            if visible_text.strip() or parsed_content["title"] or parsed_content["links"] or status_code < 400:
                is_slow = load_time_ms >= self.slow_threshold_ms
                has_broken = len(broken_assets) > 0
                auto_tags: list[str] = []
                notes_parts: list[str] = ["محتوای سایت با موفقیت باز شد"]
                if is_slow:
                    auto_tags.extend(["کند", "slow"])
                    notes_parts.append(f"بارگذاری کند ({load_time_ms}ms)")
                if has_broken:
                    auto_tags.extend(["ناقص", "incomplete"])
                    notes_parts.append(f"{len(broken_assets)} منبع جانبی شکسته/ناقص")

                suppressed = self.db.get_suppressed_tags(canon)
                dict_tags = self.tagger.extract_tags(
                    f"{parsed_content['title']} {visible_text}",
                    suppressed_tags=suppressed,
                )
                all_tags = list(dict.fromkeys(auto_tags + dict_tags))

                rec = self.db.record_verification_result(
                    url=canon,
                    engine_status="working",
                    reason=" — ".join(notes_parts),
                    http_status=status_code,
                    load_time_ms=load_time_ms,
                    resolved_ip=",".join(resolved_ips),
                    resolver_used=resolver_used,
                    tool_used="+".join(tools_chain),
                    auto_tags=all_tags,
                    effective_url=final_url,
                    title=parsed_content["title"],
                )

                page_info = None
                if save_page_content:
                    page_info = self.db.save_crawled_page(
                        url=final_url,
                        title=parsed_content["title"],
                        raw_text=visible_text,
                        sections=parsed_content["sections"],
                        outbound_links=parsed_content["links"],
                        extracted_tags=all_tags,
                        http_status=status_code,
                        load_time_ms=load_time_ms,
                        has_broken_assets=has_broken,
                        is_slow=is_slow,
                        depth=depth,
                    )
                    # Also ensure canonical requested URL has tags if redirected cleanly
                    if canonicalize_url(final_url) != canon and page_info is not None:
                        rec["crawled_url"] = canonicalize_url(final_url)

                rec["extracted"] = {
                    "title": parsed_content["title"],
                    "word_count": page_info["word_count"] if page_info else len(visible_text.split()),
                    "links": parsed_content["links"],
                    "sections": parsed_content["sections"],
                    "broken_assets_count": len(broken_assets),
                    "is_slow": is_slow,
                }
                return rec

        # Step 3: If no variant opened working content, classify honestly as `filtered`, `unknown`, or `unreachable`
        if best_filtered is not None:
            return self.db.record_verification_result(
                url=canon,
                engine_status="filtered",
                reason=best_filtered["reason"],
                http_status=best_filtered["status_code"],
                load_time_ms=best_filtered["load_time_ms"],
                resolved_ip=",".join(resolved_ips),
                resolver_used=resolver_used,
                tool_used="+".join(tools_chain),
                effective_url=best_filtered["final_url"],
            )

        if best_unknown is not None:
            return self.db.record_verification_result(
                url=canon,
                engine_status="unknown",
                reason=best_unknown["reason"],
                http_status=best_unknown["status_code"],
                load_time_ms=best_unknown["load_time_ms"],
                resolved_ip=",".join(resolved_ips),
                resolver_used=resolver_used,
                tool_used="+".join(tools_chain),
                effective_url=best_unknown["final_url"],
                title=best_unknown.get("title") or "",
            )

        return self.db.record_verification_result(
            url=canon,
            engine_status="unreachable",
            reason="پس از تلاش با تمام پروتکل‌ها (http/https)، با/بدون www، چندین DNS داخلی و مرورگر بدون رابط گرافیکی پاسخی دریافت نشد",
            http_status=0,
            load_time_ms=0,
            resolved_ip=",".join(resolved_ips),
            resolver_used=resolver_used,
            tool_used="+".join(tools_chain),
        )

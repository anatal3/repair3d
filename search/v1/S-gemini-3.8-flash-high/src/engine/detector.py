"""
Filtering, Anti-bot, and Page Health Detector.
Reuses rules and fingerprints from:
- hatamiarash7/CheckFiltering
- mafalamanero/blocking-fingerprints
- Domestic CRA / TIC censorship IP ranges and iframe fingerprints
"""

import ipaddress
import re
from urllib.parse import urlparse

# Iranian filtering landing IP range: 10.10.34.0/24 (CRA national filtering IP block)
FILTERING_SUBNET = ipaddress.ip_network("10.10.34.0/24")

# Filtering keywords and URL patterns
FILTERING_KEYWORDS = [
    "peyvandha.ir",
    "پیوندها",
    "کارگروه تعیین مصادیق",
    "محتوای مجرمانه",
    "دسترسی به تارنمای فراخوانده شده غیر مجاز است",
    "دسترسی به این تارنما امکان‌پذیر نمی‌باشد",
    "تارنمای مورد نظر مسدود گردیده است",
    "10.10.34.",
]

FILTERING_IFRAME_PATTERN = re.compile(
    r'<iframe[^>]+src=["\']?(https?://(?:10\.10\.34\.\d+|[^"\']*peyvandha\.ir)[^"\']*)["\']?',
    re.IGNORECASE
)

# CAPTCHA / Anti-bot / Cloudflare / DDOS-Guard patterns
CAPTCHA_PATTERNS = [
    r'recaptcha',
    r'hcaptcha',
    r'cf-turnstile',
    r'challenges\.cloudflare\.com',
    r'ddos-guard',
    r'کد امنیتی',
    r'کپچا',
    r'تصویر امنیتی',
    r'لطفاً کد امنیتی را وارد کنید',
    r'تایید هویت کاربر',
    r'please verify you are a human',
    r'security check to access',
    r'just a moment\.\.\.',
    r'attention required! \| cloudflare',
    r'bot verification',
    r'protected by arvancloud',
]
CAPTCHA_REGEX = re.compile('|'.join(CAPTCHA_PATTERNS), re.IGNORECASE)

# Login requirement patterns (where site responds but content is behind auth)
AUTH_REQUIRED_PATTERNS = [
    r'ورود به سیستم الزامی است',
    r'لطفاً ابتدا وارد حساب کاربری خود شوید',
    r'دسترسی نیازمند احراز هویت است',
    r'login is required to view',
    r'please log in to continue',
]
AUTH_REGEX = re.compile('|'.join(AUTH_REQUIRED_PATTERNS), re.IGNORECASE)


def is_ip_filtered(ip_str: str) -> bool:
    """Checks if resolved IP address belongs to the 10.10.34.0/24 filtering block."""
    if not ip_str:
        return False
    try:
        ip_obj = ipaddress.ip_address(ip_str)
        return ip_obj in FILTERING_SUBNET
    except ValueError:
        return False


def is_content_filtered(url: str, final_url: str, html: str, status_code: int) -> tuple[bool, str]:
    """
    Determines if page is a censorship / filtering landing page even with HTTP 200.
    Returns (is_filtered, reason).
    """
    # Check if final URL redirected to peyvandha or 10.10.34.x
    parsed_final = urlparse(final_url)
    if "peyvandha.ir" in parsed_final.netloc.lower():
        return True, "هدایت به دامنه پیوندها (peyvandha.ir)"
    if parsed_final.netloc.startswith("10.10.34."):
        return True, f"هدایت به آدرس پالایش ملی ({parsed_final.netloc})"

    if not html:
        return False, ""

    lower_html = html.lower()

    # Check for injected filtering iframe (classic Iranian ISP transparent proxy injection)
    if FILTERING_IFRAME_PATTERN.search(html):
        return True, "آی‌فریم پالایش پیوندها در صفحه یافت شد"

    # Check for text fingerprints
    for kw in FILTERING_KEYWORDS:
        if kw in lower_html:
            return True, f"متن پالایش ملی یافت شد: '{kw}'"

    return False, ""


def is_captcha_or_auth(status_code: int, html: str) -> tuple[bool, str]:
    """
    Determines if site is responsive but blocked by anti-bot, captcha, login, or HTTP 403.
    Categorized as UNKNOWN.
    """
    if status_code in (401, 403):
        return True, f"پاسخ امنیتی HTTP {status_code} (دسترسی محدود)"
    if status_code == 429:
        return True, "محدودیت نرخ درخواست (Rate Limit - HTTP 429)"
    if status_code in (500, 502, 503, 504):
        return True, f"خطای سرور HTTP {status_code} با محتوای غیرقابل پردازش"

    if not html:
        return False, ""

    if CAPTCHA_REGEX.search(html):
        return True, "شناسایی سامانه کپچا یا بررسی امنیتی ضد ربات"

    if AUTH_REGEX.search(html):
        return True, "محتوا نیازمند ورود و احراز هویت است"

    return False, ""


def detect_health_tags(load_time_sec: float, html: str, status_code: int) -> list[str]:
    """
    Detects health badges for WORKING sites:
    - 'slow': latency > 3.0s
    - 'incomplete': broken assets, missing resources, or partial response
    """
    tags = []
    if load_time_sec >= 2.5:
        tags.append("slow")

    # Incomplete detection: very short HTML, missing closing tags, or error asset references
    if html:
        has_closing = "</html>" in html.lower() or "</body>" in html.lower()
        if not has_closing and len(html) < 400:
            tags.append("incomplete")
        elif "broken-asset" in html or "asset-error" in html or status_code == 206:
            tags.append("incomplete")

    return tags

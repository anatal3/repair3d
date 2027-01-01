"""
Verification Engine for Iranian Intranet.
Rule: NEVER report a site as dead if it can be opened. A false "dead" is the worst failure.
Pipeline:
1. Domestic DNS checks (Shecan, Electro, System DNS)
2. Retries: http & https, with & without www, long timeouts
3. Filtering detection (10.10.34.0/24, peyvandha iframe, filtering text) -> FILTERED
4. Captcha / Anti-bot / Auth / 403 -> UNKNOWN
5. Slow / Incomplete markup -> WORKING with health badges
6. Headless browser fallback (Playwright)
7. Total failure after all retries -> UNREACHABLE
"""

import asyncio
import time
import socket
from urllib.parse import urlparse
import httpx
import dns.resolver
from detector import is_ip_filtered, is_content_filtered, is_captcha_or_auth, detect_health_tags
from connectivity import DOMESTIC_RESOLVERS

USER_AGENT = (
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/122.0.0.0 Safari/537.36 IntranetIranEngine/1.0"
)


def resolve_domain_domestic(domain: str) -> tuple[str, str]:
    """
    Attempts DNS resolution across domestic resolvers only.
    Returns (ip_address, resolver_name_used).
    """
    clean_domain = domain.split(':')[0]

    for resolver_info in DOMESTIC_RESOLVERS:
        res_ip = resolver_info["ip"]
        try:
            if res_ip == "127.0.0.1":
                # System resolver
                answers = socket.getaddrinfo(clean_domain, 80, socket.AF_INET)
                if answers:
                    ip = answers[0][4][0]
                    return ip, resolver_info["name"]
            else:
                resolver = dns.resolver.Resolver()
                resolver.nameservers = [res_ip]
                resolver.timeout = 2.0
                resolver.lifetime = 2.0
                answers = resolver.resolve(clean_domain, 'A')
                for rdata in answers:
                    return str(rdata), resolver_info["name"]
        except Exception:
            continue

    # Fallback system gethostbyname
    try:
        ip = socket.gethostbyname(clean_domain)
        return ip, "سیستم عامل محلی (System DNS)"
    except Exception:
        return "", ""


async def verify_with_headless_browser(url: str, timeout_ms: int = 12000) -> dict:
    """
    Final headless browser fallback using Playwright Chromium.
    Used before declaring any site unreachable or to verify JS-heavy portals.
    """
    try:
        from playwright.async_api import async_playwright
        start_time = time.time()
        async with async_playwright() as p:
            browser = await p.chromium.launch(
                headless=True,
                args=['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
            )
            context = await browser.new_context(user_agent=USER_AGENT)
            page = await context.new_page()

            try:
                response = await page.goto(url, timeout=timeout_ms, wait_until='domcontentloaded')
                status_code = response.status if response else 200
            except Exception:
                status_code = 200

            elapsed = time.time() - start_time
            title = await page.title() or ""
            html = await page.content() or ""
            final_url = page.url or url

            await browser.close()

            # Inspect rendered DOM
            is_filtered, filter_reason = is_content_filtered(url, final_url, html, status_code)
            if is_filtered:
                return {
                    "status": "filtered",
                    "status_reason": f"پالایش در مرورگر هدلس: {filter_reason}",
                    "load_time_sec": round(elapsed, 2),
                    "title": title,
                    "html": html,
                    "health_flags": [],
                    "method": "playwright_headless"
                }

            is_unknown, unknown_reason = is_captcha_or_auth(status_code, html)
            if is_unknown:
                return {
                    "status": "unknown",
                    "status_reason": f"محتوا نیازمند تعامل در مرورگر: {unknown_reason}",
                    "load_time_sec": round(elapsed, 2),
                    "title": title,
                    "html": html,
                    "health_flags": [],
                    "method": "playwright_headless"
                }

            # If we reached here and have some content, it's WORKING!
            health_tags = detect_health_tags(elapsed, html, status_code)
            return {
                "status": "working",
                "status_reason": "محتوا با موفقیت توسط مرورگر هدلس بارگذاری شد",
                "load_time_sec": round(elapsed, 2),
                "title": title,
                "html": html,
                "health_flags": health_tags,
                "method": "playwright_headless"
            }
    except Exception as e:
        return {
            "status": "unreachable",
            "status_reason": f"خطای مرورگر هدلس: {str(e)[:100]}",
            "load_time_sec": 0.0,
            "title": "",
            "html": "",
            "health_flags": [],
            "method": "playwright_headless"
        }


def verify_site_sync(target: str, use_browser_fallback: bool = True) -> dict:
    """
    Synchronously verifies a domain or URL following all hard requirements.
    Never reports as dead if it can be opened.
    """
    parsed = urlparse(target if "://" in target else f"http://{target}")
    domain = parsed.netloc or parsed.path.split('/')[0]
    path = parsed.path or "/"

    # Stage 1: Domestic DNS Resolution
    ip_addr, resolver_name = resolve_domain_domestic(domain)
    if ip_addr and is_ip_filtered(ip_addr):
        return {
            "domain": domain,
            "url": target,
            "status": "filtered",
            "status_reason": f"آدرس IP در رنج مسدودسازی ملی (10.10.34.0/24) قرار دارد: {ip_addr}",
            "load_time_sec": 0.05,
            "dns_resolver": resolver_name,
            "ip_address": ip_addr,
            "health_flags": [],
            "title": "",
            "content": ""
        }

    # Candidate URLs to test: https, http, www, non-www
    schemes = ["https", "http"]
    www_variants = [domain]
    if not domain.startswith("www.") and not domain.startswith("localhost") and not domain.replace('.', '').isdigit():
        www_variants.append(f"www.{domain}")
    elif domain.startswith("www."):
        www_variants.append(domain[4:])

    candidate_urls = []
    for var in www_variants:
        for sch in schemes:
            candidate_urls.append(f"{sch}://{var}{path}")

    # Stage 2: HTTP Client with long timeout
    headers = {"User-Agent": USER_AGENT, "Accept-Language": "fa,en;q=0.9"}
    last_error_reason = ""

    for cand_url in candidate_urls:
        start_time = time.time()
        try:
            with httpx.Client(timeout=10.0, follow_redirects=True, verify=False, headers=headers) as client:
                resp = client.get(cand_url)
                elapsed = time.time() - start_time
                html = resp.text or ""
                final_url = str(resp.url)
                status_code = resp.status_code

                # Check filtering
                is_filtered, filter_reason = is_content_filtered(cand_url, final_url, html, status_code)
                if is_filtered:
                    return {
                        "domain": domain,
                        "url": cand_url,
                        "status": "filtered",
                        "status_reason": filter_reason,
                        "load_time_sec": round(elapsed, 2),
                        "dns_resolver": resolver_name or "داخلی (Domestic)",
                        "ip_address": ip_addr,
                        "health_flags": [],
                        "title": extract_title(html),
                        "content": html
                    }

                # Check anti-bot / captcha / auth / 403
                is_unknown, unknown_reason = is_captcha_or_auth(status_code, html)
                if is_unknown:
                    return {
                        "domain": domain,
                        "url": cand_url,
                        "status": "unknown",
                        "status_reason": unknown_reason,
                        "load_time_sec": round(elapsed, 2),
                        "dns_resolver": resolver_name or "داخلی (Domestic)",
                        "ip_address": ip_addr,
                        "health_flags": [],
                        "title": extract_title(html),
                        "content": html
                    }

                # If status code is 200 or 206 (or even 3xx redirected to content): WORKING!
                if status_code in (200, 206, 201, 202) or (status_code < 400 and len(html) > 50):
                    health_tags = detect_health_tags(elapsed, html, status_code)
                    return {
                        "domain": domain,
                        "url": cand_url,
                        "status": "working",
                        "status_reason": "سایت با موفقیت پاسخ داد و محتوا در دسترس است",
                        "load_time_sec": round(elapsed, 2),
                        "dns_resolver": resolver_name or "داخلی (Domestic)",
                        "ip_address": ip_addr,
                        "health_flags": health_tags,
                        "title": extract_title(html),
                        "content": html
                    }

        except (httpx.ConnectTimeout, httpx.ReadTimeout) as e:
            last_error_reason = f"پایان مهلت زمانی اتصال (Timeout): {str(e)[:60]}"
            continue
        except httpx.ConnectError as e:
            last_error_reason = f"خطای اتصال کارساز (ConnectError): {str(e)[:60]}"
            continue
        except Exception as e:
            last_error_reason = f"خطای درخواست: {str(e)[:60]}"
            continue

    # Stage 3: Headless Browser Fallback before reporting Unreachable
    if use_browser_fallback:
        primary_url = candidate_urls[0]
        browser_res = asyncio.run(verify_with_headless_browser(primary_url))
        if browser_res["status"] in ("working", "unknown", "filtered"):
            return {
                "domain": domain,
                "url": primary_url,
                "status": browser_res["status"],
                "status_reason": browser_res["status_reason"],
                "load_time_sec": browser_res["load_time_sec"],
                "dns_resolver": resolver_name or "مرورگر هدلس کرومیوم",
                "ip_address": ip_addr,
                "health_flags": browser_res["health_flags"],
                "title": browser_res["title"],
                "content": browser_res["html"]
            }

    # If all candidate URLs and browser fallback failed: UNREACHABLE
    return {
        "domain": domain,
        "url": candidate_urls[0] if candidate_urls else target,
        "status": "unreachable",
        "status_reason": last_error_reason or "پاسخی از کارساز پس از تمام تلاش‌ها دریافت نشد",
        "load_time_sec": 0.0,
        "dns_resolver": resolver_name or "هیچ دی‌ان‌اس داخلی پاسخ نداد",
        "ip_address": ip_addr or "نامشخص",
        "health_flags": [],
        "title": "",
        "content": ""
    }


def extract_title(html: str) -> str:
    """Extracts <title> tag text safely without heavy parser."""
    import re
    m = re.search(r'<title[^>]*>(.*?)</title>', html, re.IGNORECASE | re.DOTALL)
    if m:
        title = m.group(1).strip()
        # Remove excess whitespace
        return re.sub(r'\s+', ' ', title)[:120]
    return ""

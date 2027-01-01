"""
Deep Search & Crawling Engine for Shutdown Intranet.
Features:
- Discovery: Initial database + verified links + Bertina (https://search.bertina.ir/search?q={query})
- Deep multi-level crawling up to configurable depth and page limit
- Returns exact page or section URL (e.g. /packages/pytorch/)
- Stores every page, text, links, and #tags into SQLite FTS5
- Pause / Resume / Stop capabilities
- Avoids loops, respects rate limits, never bypasses anti-bot/login
"""

import time
import re
from urllib.parse import urlparse, urljoin, quote_plus
import httpx
from bs4 import BeautifulSoup
from normalizer import normalize_persian_text
from tagger import get_tagger
from detector import is_content_filtered, is_captcha_or_auth, detect_health_tags
from db import (
    save_page_and_index,
    add_or_update_site,
    get_db_connection,
    DEFAULT_DB_PATH
)
from connectivity import get_connectivity_status

USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36 IntranetIranEngine/1.0"


def canonicalize_url(url: str) -> str:
    """Standardizes URL to avoid duplicate crawls and endless loops."""
    if not url:
        return ""
    parsed = urlparse(url)
    # Exclude non-http schemes, mailto, tel, javascript
    if parsed.scheme not in ("http", "https"):
        return ""
    # Strip fragment and query trackers
    clean_path = parsed.path or "/"
    clean_netloc = parsed.netloc.lower()
    return f"{parsed.scheme}://{clean_netloc}{clean_path}"


def extract_clean_text_and_links(html: str, base_url: str) -> tuple[str, str, list[str]]:
    """Extracts page title, clean text content, and valid outbound links."""
    soup = BeautifulSoup(html, 'html.parser')

    # Extract title
    title = ""
    if soup.title and soup.title.string:
        title = soup.title.string.strip()

    # Remove script, style, noscript, iframe, svg
    for el in soup(['script', 'style', 'noscript', 'iframe', 'svg', 'head']):
        el.decompose()

    # Get clean text
    text = soup.get_text(separator=' ', strip=True)

    # Extract outbound links
    links = []
    for a in soup.find_all('a', href=True):
        href = a['href'].strip()
        if not href or href.startswith(('#', 'javascript:', 'mailto:', 'tel:')):
            continue
        try:
            full_url = urljoin(base_url, href)
            canon = canonicalize_url(full_url)
            # Avoid downloading binary files
            if canon and not re.search(r'\.(zip|tar|gz|iso|exe|deb|rpm|mp4|mkv|pdf|png|jpg|jpeg|gif)$', canon, re.IGNORECASE):
                links.append(canon)
        except Exception:
            continue

    return title, text, links


def fetch_bertina_results(query: str, timeout: float = 6.0) -> list[str]:
    """Queries domestic Bertina search engine: https://search.bertina.ir/search?q={query}"""
    target_url = f"https://search.bertina.ir/search?q={quote_plus(query)}"
    urls = []
    try:
        with httpx.Client(timeout=timeout, verify=False, headers={"User-Agent": USER_AGENT}) as client:
            resp = client.get(target_url)
            if resp.status_code == 200:
                soup = BeautifulSoup(resp.text, 'html.parser')
                for a in soup.find_all('a', href=True):
                    href = a['href']
                    if href.startswith("http") and "bertina.ir" not in href:
                        urls.append(canonicalize_url(href))
    except Exception:
        # If Bertina is unreachable during shutdown, gracefully proceed
        pass
    return list(dict.fromkeys(urls))[:15]


class CrawlJob:
    """Manages an active deep search and crawl session with pause/resume support."""

    def __init__(self, query: str, max_depth: int = 4, max_pages: int = 100, db_path: str = DEFAULT_DB_PATH):
        self.query = query.strip()
        self.normalized_query = normalize_persian_text(query)
        self.max_depth = max_depth
        self.max_pages = max_pages
        self.db_path = db_path

        self.queue = []  # list of (url, depth)
        self.seen_urls = set()
        self.pages_scanned = 0
        self.pages_found = 0
        self.exact_hits = []

        self.status = "idle"  # idle, running, paused, stopped, completed
        self.current_url = ""
        self.log_messages = []

    def log(self, msg: str):
        ts = time.strftime("%H:%M:%S")
        entry = f"[{ts}] {msg}"
        self.log_messages.append(entry)
        if len(self.log_messages) > 100:
            self.log_messages.pop(0)

    def initialize_queue(self):
        """Builds discovery queue from DB seeds + verified sites + Bertina."""
        self.log(f"آغاز ساخت صف خزش برای عبارت: '{self.query}'")

        # 1. Fetch initial domestic seeds from database
        conn = get_db_connection(self.db_path)
        cur = conn.cursor()
        cur.execute("SELECT domain, status FROM sites WHERE is_deleted = 0 LIMIT 30")
        for r in cur.fetchall():
            domain = r['domain']
            url = f"http://{domain}"
            if url not in self.seen_urls:
                self.queue.append((url, 0))

        conn.close()

        # 2. Search Bertina
        bertina_links = fetch_bertina_results(self.query)
        if bertina_links:
            self.log(f"تعداد {len(bertina_links)} پیوند از موتور جستجوی برتینا (Bertina) دریافت شد.")
            for url in bertina_links:
                if url not in self.seen_urls:
                    self.queue.insert(0, (url, 0))
        else:
            self.log("جستجوی برتینا موقتاً در دسترس نیست یا پیوندی نیافت؛ ادامه خزش بر روی مخازن و دامنه‌های محلی.")

    def step(self) -> bool:
        """
        Processes one URL from queue.
        Returns True if there is more work to do, False if finished or stopped.
        """
        if self.status != "running":
            return False

        if not self.queue or self.pages_scanned >= self.max_pages:
            self.status = "completed"
            self.record_scan_summary()
            self.log(f"پایان عملیات خزش. تعداد صفحات بررسی‌شده: {self.pages_scanned}، یافته‌ها: {self.pages_found}")
            return False

        url, depth = self.queue.pop(0)
        if url in self.seen_urls or depth > self.max_depth:
            return True

        self.seen_urls.add(url)
        self.current_url = url
        self.pages_scanned += 1

        parsed = urlparse(url)
        domain = parsed.netloc.lower()

        # Enforce international connectivity lock
        conn_status = get_connectivity_status()
        if conn_status.get("international_detected"):
            self.status = "stopped"
            self.log("هشدار: اتصال بین‌الملل فعال است! ضبط و خزش طبق قانون متوقف گردید.")
            return False

        start_t = time.time()
        try:
            with httpx.Client(timeout=8.0, follow_redirects=True, verify=False, headers={"User-Agent": USER_AGENT}) as client:
                resp = client.get(url)
                load_time = time.time() - start_t
                status_code = resp.status_code
                html = resp.text or ""
                final_url = str(resp.url)

                # Check filtering
                is_filt, filt_reason = is_content_filtered(url, final_url, html, status_code)
                if is_filt:
                    self.log(f"سایت پالایش شده ({domain}): {filt_reason}")
                    add_or_update_site(domain, status="filtered", status_reason=filt_reason,
                                       load_time_sec=load_time, db_path=self.db_path)
                    return True

                # Check captcha / auth / 403
                is_unk, unk_reason = is_captcha_or_auth(status_code, html)
                if is_unk:
                    self.log(f"سایت نامشخص/محافظت‌شده ({domain}): {unk_reason}")
                    add_or_update_site(domain, status="unknown", status_reason=unk_reason,
                                       load_time_sec=load_time, db_path=self.db_path)
                    return True

                if status_code in (200, 206) or (status_code < 400 and len(html) > 50):
                    title, clean_text, outbound_links = extract_clean_text_and_links(html, final_url)
                    health_badges = detect_health_tags(load_time, html, status_code)

                    # Tag with Aho-Corasick automaton
                    tagger = get_tagger()
                    tags = tagger.tag_text(f"{title} {clean_text}")

                    # Index page into SQLite FTS5
                    save_page_and_index(
                        url=final_url,
                        title=title or domain,
                        content=clean_text,
                        depth=depth,
                        load_time_sec=load_time,
                        tags=tags,
                        status="working",
                        status_code=status_code,
                        db_path=self.db_path
                    )

                    add_or_update_site(
                        domain=domain,
                        title=title or domain,
                        status="working",
                        status_reason="سایت فعال و محتوا ایندکس شد",
                        load_time_sec=load_time,
                        health_flags=health_badges,
                        db_path=self.db_path
                    )

                    # Check if search term is in page content
                    norm_content = normalize_persian_text(f"{title} {clean_text}")
                    if self.normalized_query in norm_content or self.query.lower() in clean_text.lower():
                        self.pages_found += 1
                        self.exact_hits.append({
                            "url": final_url,
                            "title": title or domain,
                            "depth": depth,
                            "tags": tags
                        })
                        self.log(f"★ عبارت '{self.query}' در پیوند دقیق پیدا شد: {final_url}")

                    # Enqueue outbound links if depth allows
                    if depth < self.max_depth:
                        for lk in outbound_links[:15]:
                            if lk not in self.seen_urls:
                                self.queue.append((lk, depth + 1))

        except Exception as e:
            self.log(f"خطا در خواندن {url}: {str(e)[:50]}")

        # Polite crawler rate limit delay
        time.sleep(0.04)
        return True

    def run_sync_batch(self, count: int = 15):
        """Runs a batch of steps."""
        if self.status == "idle":
            self.initialize_queue()
            self.status = "running"

        steps_done = 0
        while steps_done < count and self.status == "running":
            has_more = self.step()
            steps_done += 1
            if not has_more:
                break

    def record_scan_summary(self):
        """Records scan summary to search_scans table."""
        try:
            conn = get_db_connection(self.db_path)
            cur = conn.cursor()
            now_iso = time.strftime("%Y-%m-%d %H:%M:%S")
            cur.execute("""
            INSERT INTO search_scans (query, scanned_pages_count, found_count, last_scan_time)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(query) DO UPDATE SET
                scanned_pages_count = excluded.scanned_pages_count,
                found_count = excluded.found_count,
                last_scan_time = excluded.last_scan_time;
            """, (self.query.strip().lower(), self.pages_scanned, self.pages_found, now_iso))
            conn.commit()
            conn.close()
        except Exception:
            pass


# Global active job tracker
_active_crawl_job = None

def get_or_create_crawl_job(query: str, max_depth: int = 4, max_pages: int = 100, db_path: str = DEFAULT_DB_PATH) -> CrawlJob:
    global _active_crawl_job
    if _active_crawl_job is None or _active_crawl_job.query != query or _active_crawl_job.status in ("completed", "stopped"):
        _active_crawl_job = CrawlJob(query, max_depth, max_pages, db_path)
    return _active_crawl_job

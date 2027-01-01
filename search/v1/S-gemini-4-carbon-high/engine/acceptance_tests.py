"""Mandatory Isolated Local Mock Acceptance Test Suite.

Verifies every acceptance criterion against a local `127.0.0.1` mock HTTP server
using a strictly ephemeral SQLite DB in `/tmp/intranet_acceptance_<uuid>.db`:
1. Healthy page -> `working`
2. Very slow page -> `working` + `#کند` / `#slow`
3. Page with broken assets -> `working` + `#ناقص` / `#incomplete`
4. CAPTCHA page -> `unknown`
5. Filtering page with HTTP 200 (+ DNS 10.10.34.35 check) -> `filtered` (never in Working results)
6. Page containing "pytorch" 4 links deep -> found & returned by exact deep URL
7. Opportunistic indexing ("numpy" seen at depth 2 found instantly) + honest "not found in N pages scanned"
8. Permanent user overrides (`wrong_tag`, `mark_working`, `delete` never returns)
9. Cryptographic SHA-256 verification that ZERO test data entered the real `data/intranet_search.db`
10. Full report of every outgoing connection and honest limitations
"""

from __future__ import annotations
import hashlib
import json
import sys
import tempfile
import threading
import time
import uuid
import warnings
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

warnings.filterwarnings("ignore")
_ROOT = Path(__file__).resolve().parent.parent
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from engine.crawler import DeepSearchCrawler
from engine.db import DEFAULT_SQLITE_PATH, IntranetDB
from engine.verifier import SiteVerifier


def _sha256_file(path: Path) -> str:
    if not path.exists():
        return "NOT_EXISTS"
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        while chunk := fh.read(65536):
            h.update(chunk)
    return h.hexdigest()


class _MockIntranetHandler(BaseHTTPRequestHandler):
    def log_message(self, format: str, *args) -> None:
        pass  # Silence stdout noise so CLI JSON output stays pure

    def _send_html(self, status_code: int, body: str) -> None:
        encoded = body.encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self) -> None:
        p = self.path.split("?", 1)[0]

        if p == "/healthy":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>مخزن سالم آزمایشی</title></head>
                <body><h1>درگاه مستندات داخلی اوبونتو و پایتون</h1>
                <p>این صفحهٔ سالم برای بررسی عملکرد موتور جستجوی اینترانت ملی طراحی شده است و با سرعت بالا باز می‌شود.</p>
                </body></html>""",
            )
            return

        if p == "/very-slow":
            time.sleep(2.25)
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>آینهٔ کند آزمایشی</title></head>
                <body><h1>مخزن کند اما فعال داکر و کوبرنتیز</h1>
                <p>با وجود تأخیر بالا در پاسخگویی سرور، محتوای اصلی سایت کاملاً خوانا است و هرگز نباید مرده اعلام شود.</p>
                </body></html>""",
            )
            return

        if p == "/broken-assets":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head>
                <title>سایت دارای منابع شکسته</title>
                <link rel="stylesheet" href="/assets/missing-style.css" />
                <script src="/assets/broken-bundle.js"></script>
                </head><body>
                <h1>پورتال دانشگاهی با فایل‌های جانبی ناقص</h1>
                <img src="/assets/missing-logo.png" alt="لوگو" />
                <p>متن علمی و مقالات این سامانه در دسترس است هرچند فایل‌های استایل و اسکریپت جانبی خطای ۴۰۴ دارند.</p>
                </body></html>""",
            )
            return

        if p.startswith("/assets/"):
            self._send_html(404, "Not Found")
            return

        if p == "/captcha-gate":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>بررسی امنیتی</title></head>
                <body><form id="captcha-form"><div class="g-recaptcha" data-sitekey="mock"></div>
                <p>لطفاً کد امنیتی را وارد کنید و تایید کنید ربات نیستید.</p></form></body></html>""",
            )
            return

        if p == "/filtered-200":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>پیوندها</title></head>
                <body>
                <iframe src="http://10.10.34.34/blockpage" width="100%" height="600"></iframe>
                <p>مشترک گرامی، دسترسی به تارنمای مورد نظر امکان‌پذیر نمی‌باشد. کارگروه تعیین مصادیق محتوای مجرمانه - peyvandha.ir</p>
                </body></html>""",
            )
            return

        # 4-Links-Deep Hierarchy for `pytorch`:
        # Depth 0: / -> Depth 1: /d1-mirrors -> Depth 2: /d1-mirrors/d2-scientific -> Depth 3: /d1-mirrors/d2-scientific/d3-wheels -> Depth 4: /d1-mirrors/d2-scientific/d3-wheels/d4-ai-packages/index.html
        if p in ("/", "/index.html"):
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>فهرست ریشهٔ مخازن محلی</title></head>
                <body><h1>درگاه اصلی مخازن نرم‌افزاری</h1>
                <p>خوش آمدید. برای مشاهدهٔ فهرست آینه‌ها وارد بخش زیر شوید:</p>
                <a href="/d1-mirrors">ورود به شاخهٔ آینه‌های نرم‌افزاری (سطح ۱)</a>
                </body></html>""",
            )
            return

        if p == "/d1-mirrors":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>سطح اول — آینه‌های توزیع‌ها</title></head>
                <body><h1>مخازن اوبونتو و دبیان</h1>
                <p>در این شاخه بسته‌های پایهٔ لینوکس نگهداری می‌شوند.</p>
                <a href="/d1-mirrors/d2-scientific">بخش کتابخانه‌های محاسبات علمی (سطح ۲)</a>
                </body></html>""",
            )
            return

        if p == "/d1-mirrors/d2-scientific":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>سطح دوم — محاسبات علمی</title></head>
                <body><h1>کتابخانه‌های تحلیل داده و numpy</h1>
                <p>بسته‌های محاسبات عددی مانند numpy و scipy در این فهرست معرفی شده‌اند.</p>
                <a href="/d1-mirrors/d2-scientific/d3-wheels">پوشهٔ چرخ‌های باینری لینوکس (سطح ۳)</a>
                </body></html>""",
            )
            return

        if p == "/d1-mirrors/d2-scientific/d3-wheels":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>سطح سوم — آرشیو بسته‌های هوش مصنوعی</title></head>
                <body><h1>شاخهٔ فریمورک‌های یادگیری عمیق</h1>
                <p>انتخاب زیرشاخهٔ چارچوب‌های شبکهٔ عصبی:</p>
                <a href="/d1-mirrors/d2-scientific/d3-wheels/d4-ai-packages/index.html">ورود به پوشهٔ اختصاصی بسته‌های شبکه عصبی (سطح ۴)</a>
                </body></html>""",
            )
            return

        if p == "/d1-mirrors/d2-scientific/d3-wheels/d4-ai-packages/index.html":
            self._send_html(
                200,
                """<!doctype html><html lang="fa" dir="rtl"><head><title>مخزن اختصاصی PyTorch در شبکه داخلی</title></head>
                <body><h1 id="pytorch-folder">پوشهٔ رسمی بستهٔ pytorch (نسخهٔ لینوکس x86_64)</h1>
                <p>در این پوشه مستندات و شاخص نصب آفلاین pytorch و torchvision برای پردازنده‌های لینوکسی قرار دارد.</p>
                <ul>
                  <li><a href="/d1-mirrors/d2-scientific/d3-wheels/d4-ai-packages/torch-2.5.0-cp311-linux_x86_64.whl">torch-2.5.0-cp311-linux_x86_64.whl</a></li>
                </ul>
                </body></html>""",
            )
            return

        self._send_html(404, "<html><body>404 Not Found</body></html>")


def run_acceptance_suite(real_db_path: Path | str = DEFAULT_SQLITE_PATH) -> dict:
    """Execute all mandatory acceptance tests in strict isolation and return structured report."""
    real_path = Path(real_db_path)
    hash_before = _sha256_file(real_path)

    server = ThreadingHTTPServer(("127.0.0.1", 0), _MockIntranetHandler)
    port = server.server_address[1]
    base_url = f"http://127.0.0.1:{port}"
    srv_thread = threading.Thread(target=server.serve_forever, daemon=True)
    srv_thread.start()

    assertions: list[dict] = []
    outgoing_connections: list[dict] = []
    started_t = time.monotonic()

    try:
        with tempfile.TemporaryDirectory(prefix="intranet_acceptance_") as tmp_dir:
            isolated_db_path = Path(tmp_dir) / f"isolated_test_{uuid.uuid4().hex[:8]}.db"
            assert isolated_db_path.resolve() != real_path.resolve()

            test_db = IntranetDB(db_path=isolated_db_path, readonly=False)
            test_db.init_schema()

            verifier = SiteVerifier(
                db=test_db,
                mock_dns_map={"poisoned-censored.test": ["10.10.34.35"]},
                http_timeout_sec=10.0,
                slow_threshold_ms=1800,
            )

            # 1. Healthy page -> Working
            res_healthy = verifier.verify_and_index_url(f"{base_url}/healthy", use_headless_for_assets=True)
            assertions.append(
                {
                    "id": "healthy_working",
                    "title_fa": "صفحهٔ سالم باید «فعال (Working)» تشخیص داده شود",
                    "passed": res_healthy["status"] == "working",
                    "actual": res_healthy["status"],
                    "expected": "working",
                    "details": f"زمان بارگذاری: {res_healthy['load_time_ms']}ms — تگ‌ها: {', '.join(res_healthy.get('tags', []))}",
                }
            )

            # 2. Very slow page -> Working + #slow / #کند
            res_slow = verifier.verify_and_index_url(f"{base_url}/very-slow", use_headless_for_assets=False)
            slow_tags = set(res_slow.get("tags") or [])
            assertions.append(
                {
                    "id": "slow_working",
                    "title_fa": "صفحهٔ بسیار کند باید «فعال (Working)» باشد و تگ #کند / #slow بگیرد",
                    "passed": res_slow["status"] == "working" and ("کند" in slow_tags or "slow" in slow_tags),
                    "actual": f"{res_slow['status']} (tags={sorted(slow_tags)})",
                    "expected": "working + #کند/#slow",
                    "details": f"زمان بارگذاری اندازه‌گیری‌شده: {res_slow['load_time_ms']}ms",
                }
            )

            # 3. Broken assets page -> Working + #incomplete / #ناقص (via Headless Chromium)
            res_broken = verifier.verify_and_index_url(f"{base_url}/broken-assets", use_headless_for_assets=True)
            broken_tags = set(res_broken.get("tags") or [])
            broken_cnt = (res_broken.get("extracted") or {}).get("broken_assets_count", 0)
            assertions.append(
                {
                    "id": "broken_assets_working",
                    "title_fa": "صفحهٔ دارای فایل‌های جانبی شکسته باید «فعال (Working)» باشد و تگ #ناقص / #incomplete بگیرد",
                    "passed": res_broken["status"] == "working" and ("ناقص" in broken_tags or "incomplete" in broken_tags),
                    "actual": f"{res_broken['status']} (broken_assets={broken_cnt}, tags={sorted(broken_tags)})",
                    "expected": "working + #ناقص/#incomplete",
                    "details": f"{broken_cnt} منبع جانبی خراب توسط مرورگر بدون رابط گرافیکی شناسایی شد ولی متن سایت حفظ گردید.",
                }
            )

            # 4. CAPTCHA page -> Unknown
            res_captcha = verifier.verify_and_index_url(f"{base_url}/captcha-gate", use_headless_for_assets=False)
            assertions.append(
                {
                    "id": "captcha_unknown",
                    "title_fa": "صفحهٔ دارای CAPTCHA باید «نامشخص (Unknown)» گزارش شود (بدون تلاش برای دور زدن)",
                    "passed": res_captcha["status"] == "unknown",
                    "actual": res_captcha["status"],
                    "expected": "unknown",
                    "details": res_captcha["reason"],
                }
            )

            # 5. Filtering page with HTTP 200 (+ DNS 10.10.34.35) -> Filtered
            res_filt_200 = verifier.verify_and_index_url(f"{base_url}/filtered-200", use_headless_for_assets=False)
            res_filt_dns = verifier.verify_and_index_url("http://poisoned-censored.test/", use_headless_for_assets=False)
            assertions.append(
                {
                    "id": "filtering_http_200_filtered",
                    "title_fa": "صفحهٔ فیلترینگ با کد HTTP 200 و آدرس 10.10.34.0/24 باید «فیلترشده (Filtered)» باشد و هرگز Working نشود",
                    "passed": res_filt_200["status"] == "filtered" and res_filt_dns["status"] == "filtered",
                    "actual": f"HTTP200={res_filt_200['status']}, DNS10.10.34.35={res_filt_dns['status']}",
                    "expected": "filtered",
                    "details": f"{res_filt_200['reason']} | {res_filt_dns['reason']}",
                }
            )

            # 6. Deep Search: "pytorch" 4 links deep -> exact URL returned
            crawler = DeepSearchCrawler(db=test_db, verifier=verifier, per_host_delay_sec=0.01)
            job_id = crawler.create_deep_crawl_job(
                query="pytorch",
                max_depth=4,
                max_pages=20,
                seed_urls=[f"{base_url}/"],
                enable_bertina=False,
                stop_on_first_exact=True,
            )
            crawl_state = crawler.run_crawl_steps(job_id, step_budget=15, use_katana=True)
            fts_pytorch = test_db.search_fts("pytorch")
            expected_deep_url = f"{base_url}/d1-mirrors/d2-scientific/d3-wheels/d4-ai-packages/index.html"
            found_urls = [r["url"] for r in fts_pytorch["results"]]
            found_exact_urls = [r["exact_url"] for r in fts_pytorch["results"]]
            deep_passed = any(u.startswith(expected_deep_url) for u in found_exact_urls) and (
                f"{base_url}/" not in found_urls
            )
            assertions.append(
                {
                    "id": "deep_4_links_pytorch_exact_url",
                    "title_fa": "یافتن واژهٔ «pytorch» در عمق ۴ پیوند و بازگرداندن نشانی دقیق زیرپوشه (نه صفحهٔ اصلی)",
                    "passed": deep_passed,
                    "actual": found_exact_urls[0] if found_exact_urls else "یافت نشد",
                    "expected": f"{expected_deep_url}#pytorch-folder",
                    "details": f"تعداد صفحات پویش‌شده در خزش: {crawl_state['pages_scanned']}",
                }
            )

            # 7. Opportunistic indexing ("numpy" seen at depth 2 answers instantly) + honest coverage count
            fts_numpy = test_db.search_fts("numpy")
            fts_missing = test_db.search_fts("واژه_ناموجود_آزمایشی_۹۹۹")
            opp_passed = (
                len(fts_numpy["results"]) >= 1
                and "/d1-mirrors/d2-scientific" in fts_numpy["results"][0]["url"]
                and str(fts_missing["total_pages_scanned"]) in fts_missing["honest_coverage_fa"]
            )
            assertions.append(
                {
                    "id": "opportunistic_index_and_honest_coverage",
                    "title_fa": "نمایه‌سازی فرصت‌طلبانهٔ صفحات میانی («numpy» در عمق ۲) و گزارش صادقانهٔ تعداد صفحات پویش‌شده",
                    "passed": opp_passed,
                    "actual": f"numpy_hits={len(fts_numpy['results'])}, msg={fts_missing['honest_coverage_fa']}",
                    "expected": "یافتن فوری numpy + اعلام دقیق تعداد صفحات پویش‌شده",
                    "details": fts_numpy["results"][0]["url"] if fts_numpy["results"] else "",
                }
            )

            # 8. Permanent overrides: Wrong tag, Mark as working, Delete never returns
            test_db.apply_override("wrong_tag", expected_deep_url, scope_type="url", tag_value="pytorch")
            after_wrong_tag = test_db.search_fts("pytorch")
            tag_suppressed = all("pytorch" not in r["tags"] for r in after_wrong_tag["results"])

            test_db.apply_override("mark_working", f"{base_url}/captcha-gate", scope_type="url")
            recheck_captcha = verifier.verify_and_index_url(f"{base_url}/captcha-gate", use_headless_for_assets=False)
            mark_working_won = recheck_captcha["status"] == "working"

            test_db.apply_override("delete", expected_deep_url, scope_type="url")
            verifier.verify_and_index_url(expected_deep_url, use_headless_for_assets=False)
            after_delete = test_db.search_fts("pytorch")
            deleted_stayed_gone = all(r["url"] != expected_deep_url for r in after_delete["results"])

            assertions.append(
                {
                    "id": "permanent_user_overrides",
                    "title_fa": "پایداری دائمی بازنویسی‌های کاربر («تگ اشتباه»، «علامت‌گذاری فعال» و «حذف همیشگی»)",
                    "passed": tag_suppressed and mark_working_won and deleted_stayed_gone,
                    "actual": f"wrong_tag={tag_suppressed}, mark_working={mark_working_won}, delete_permanent={deleted_stayed_gone}",
                    "expected": "True, True, True",
                    "details": "حذف سایت حتی پس از خزش مجدد بازنگشت و تایید دستی بر موتور غلبه کرد.",
                }
            )

            outgoing_connections = test_db.list_connections(limit=200)

    finally:
        server.shutdown()
        server.server_close()

    # 9. Verify real database was NEVER touched!
    hash_after = _sha256_file(real_path)
    leaked_rows = 0
    if real_path.exists():
        real_db_ro = IntranetDB(db_path=real_path, readonly=True)
        with real_db_ro.connect() as conn:
            leaked_rows = int(
                conn.execute(
                    "SELECT COUNT(*) AS c FROM pages WHERE url LIKE '%127.0.0.1%' OR url LIKE '%poisoned-censored%'"
                ).fetchone()["c"]
            ) + int(
                conn.execute(
                    "SELECT COUNT(*) AS c FROM sites WHERE url LIKE '%127.0.0.1%' OR url LIKE '%poisoned-censored%'"
                ).fetchone()["c"]
            )

    isolation_passed = (hash_before == hash_after) and (leaked_rows == 0)
    assertions.append(
        {
            "id": "real_db_strict_isolation",
            "title_fa": "عدم ورود هرگونه دادهٔ آزمایشی به پایگاه‌دادهٔ اصلی (بررسی هش SHA-256 قبل و بعد)",
            "passed": isolation_passed,
            "actual": f"sha256_equal={hash_before == hash_after}, leaked_rows={leaked_rows}",
            "expected": "sha256_equal=True, leaked_rows=0",
            "details": f"SHA-256 پایگاه‌دادهٔ اصلی ثابت ماند: {hash_after[:24]}...",
        }
    )

    all_passed = all(a["passed"] for a in assertions)
    total_ms = int((time.monotonic() - started_t) * 1000)

    limitations_fa = [
        "صفحات محافظت‌شده با CAPTCHA، ضدربات (۴۰۳/WAF) یا فرم ورود هرگز دور زده نمی‌شوند و صادقانه با وضعیت «نامشخص (Unknown)» نمایش می‌یابند.",
        "سامانه هرگز ادعا نمی‌کند واژه‌ای در کل یک دامنه وجود ندارد؛ نتیجهٔ منفی صرفاً محدود به تعداد صفحات واقعاً پویش‌شده (N صفحه) است.",
        "فایل‌های باینری و آرشیوی (.whl, .tar.gz, .deb, .exe, .apk) طبق قانون امنیتی هرگز دانلود یا اجرا نمی‌شوند و فقط نام آن‌ها از صفحهٔ فهرست نمایه می‌گردد.",
        "در صورت شناسایی اتصال اینترنت بین‌الملل، سامانه هیچ حالت آزمایشی یا عادی ندارد و نوشتن در پایگاه‌دادهٔ اصلی را به طور کامل قفل می‌کند.",
    ]

    return {
        "all_passed": all_passed,
        "passed_count": sum(1 for a in assertions if a["passed"]),
        "total_count": len(assertions),
        "duration_ms": total_ms,
        "real_db_sha256_before": hash_before,
        "real_db_sha256_after": hash_after,
        "assertions": assertions,
        "outgoing_connections": outgoing_connections,
        "honest_limitations_fa": limitations_fa,
    }


if __name__ == "__main__":
    report = run_acceptance_suite()
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if not report["all_passed"]:
        raise SystemExit(1)

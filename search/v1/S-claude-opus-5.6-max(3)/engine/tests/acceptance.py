"""Acceptance tests: the real engine and the real tools against a mock internet.

    engine/tests/run.sh          (adds a network namespace with no way out)

Everything lives in a temporary folder. The real database is fingerprinted
before and after to prove that no test data reached it.
"""

from __future__ import annotations

import asyncio
import fcntl
import hashlib
import json
import os
import platform
import shutil
import socket
import sqlite3
import struct
import sys
import tempfile
import time
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import mocknet  # noqa: E402
from mocknet import FAKE_TLS_PORT, P, TLS_PORT  # noqa: E402

from rozaneh import config  # noqa: E402
from rozaneh.db import RecordingBlocked  # noqa: E402
from rozaneh.engine import Engine, Options  # noqa: E402

CLOSED = [{"name": "closed", "host": "anchor.mock.test", "ip": "127.0.0.1", "port": 1}]
OPEN = [{"name": "open", "host": "anchor.mock.test", "ip": "127.0.0.1", "port": TLS_PORT}]
FAKE = [{"name": "middlebox", "host": "anchor.mock.test", "ip": "127.0.0.1", "port": FAKE_TLS_PORT}]
RESOLVERS = [f"127.0.0.1:{p}" for p in mocknet.DNS_PORTS]

results: list[dict] = []


def check(group: str, title: str, expected, got, ok: bool | None = None) -> None:
    ok = expected == got if ok is None else ok
    results.append({"group": group, "title": title, "expected": str(expected), "got": str(got), "ok": bool(ok)})
    print(f"{'PASS' if ok else 'FAIL'}  {title}  [expected: {expected} | got: {got}]", flush=True)


def loopback_up() -> None:
    """Inside a fresh network namespace even 127.0.0.1 is down at first."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        request = struct.pack("16sh", b"lo", 0x1 | 0x40)
        try:
            fcntl.ioctl(s, 0x8914, request)
        except OSError:
            pass


def outside_reachable() -> bool:
    try:
        with socket.create_connection(("209.51.188.116", 443), 3):
            return True
    except OSError:
        return False


def fingerprint(path: Path) -> str:
    if not path.exists():
        return "absent"
    with sqlite3.connect(f"{path.as_uri()}?mode=ro", uri=True) as db:
        rows = [db.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in ("sites", "pages", "check_history", "jobs")]
        mock = db.execute("SELECT COUNT(*) FROM sites WHERE host LIKE '%mock.ir:%'").fetchone()[0]
    return hashlib.sha256(repr((rows, mock)).encode()).hexdigest()[:16] + f" mock={mock}"


def options(folder: Path, runtime: Path, anchors, resolvers=None) -> Options:
    return Options(
        data_dir=folder, runtime=runtime, seed_file=None, anchors=anchors, resolvers=resolvers or RESOLVERS,
        domestic_names=["irnic.ir"], ca_file=str(folder.parent / "certs" / "ca.crt"),
        bertina_url=f"http://search.bertina-mock.ir{P}/search?q={{query}}", allow_private=True, probe_timeout=2.0,
    )


async def until(predicate, timeout: float) -> bool:
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if predicate():
            return True
        await asyncio.sleep(0.2)
    return False


def tune(engine: Engine) -> None:
    engine.settings.update(quick_timeout_s=4, long_timeout_s=30, browser_timeout_s=30, auto_verify=False,
                           per_host_per_second=4, max_pages_per_site=15)


def site(engine, host: str):
    return engine.store.one("SELECT * FROM sites WHERE host=?", (host + P,))


async def finish(engine, job_id: int, timeout: float = 150) -> str:
    def state():
        return engine.store.value("SELECT state FROM jobs WHERE id=?", (job_id,))

    await until(lambda: state() in ("done", "paused", "stopped"), timeout)
    return state()


async def verification(engine, web, servers) -> None:
    g = "تأیید سایت‌ها"
    names = ["healthy", "slow", "broken", "captcha", "filtered", "article", "login", "forbidden", "error", "wwwonly",
             "seconddns", "spa", "old", "dead", "dnsfilter"]
    engine.add_sources([f"http://{n}.mock.ir{P}/" for n in names] + [f"https://secure.mock.ir:{TLS_PORT}/"], False)
    await engine.verifier.quick_due()
    pending = site(engine, "slow.mock.ir")
    check(g, "سایتی که در نگاه اول باز نشد رد نمی‌شود، به صف تلاش طولانی می‌رود", "unverified, 1",
          f"{pending['status']}, {pending['needs_long_check']}")
    await engine.verifier.long_due()
    got = {n: site(engine, f"{n}.mock.ir") for n in names}
    show = {n: f"{r['status']}{'+' + r['flags'] if r['flags'] else ''}" for n, r in got.items()}
    check(g, "صفحه‌ی سالم", "working", show["healthy"])
    check(g, "صفحه‌ی خیلی کند (۱۲ ثانیه، سه برابر مهلت اول)", "working+slow", show["slow"])
    check(g, "صفحه با فایل‌های خراب", "working+incomplete", show["broken"])
    check(g, "صفحه‌ی کپچا", "unknown", show["captcha"])
    check(g, "صفحه‌ی فیلترینگ با HTTP 200", "filtered", show["filtered"])
    check(g, "DNS که به 10.10.34.34 اشاره می‌کند", "filtered", show["dnsfilter"])
    check(g, "مقاله‌ای که درباره‌ی فیلترینگ است و فرم کپچادار دارد", "working", show["article"])
    check(g, "صفحه‌ی ورود", "unknown", show["login"])
    check(g, "پاسخ ۴۰۳", "unknown", show["forbidden"])
    check(g, "پاسخ ۵۰۰", "unknown", show["error"])
    check(g, "سایتی که فقط با www باز می‌شود", "working", show["wwwonly"])
    check(g, "سایتی که فقط DNS دوم می‌شناسد", "working", show["seconddns"])
    check(g, "سایتی که فقط با مرورگر دیده می‌شود", "working", show["spa"])
    check(g, "سایت قدیمی با کدگذاری windows-1256", "working", show["old"])
    secure = engine.store.one("SELECT status FROM sites WHERE host=?", (f"secure.mock.ir:{TLS_PORT}",))
    check(g, "سایت HTTPS با گواهی نامعتبر", "working", secure["status"])
    check(g, "سایت خاموش", "unreachable", show["dead"])
    dead = got["dead"]
    check(g, "سایت خاموش می‌ماند و نوبت بررسی بعدی دارد", True, bool(dead["next_check_at"] > dead["last_check_at"]))
    row = engine.store.one("SELECT * FROM check_history WHERE site_id=? ORDER BY id DESC", (got["slow"]["id"],))
    check(g, "دلیل، زمان بارگذاری و زمان بررسی ثبت می‌شود", True,
          bool(row["reason"] and row["load_ms"] >= 12000 and row["checked_at"]))

    for server in servers:
        server.records["dead.mock.ir"] = "127.0.0.1"
    engine.dns._cache.clear()
    await engine.verifier.check_now(dead["id"])
    check(g, "«بررسی کن» سایت روشن‌شده را پیدا می‌کند", "working", site(engine, "dead.mock.ir")["status"])

    captcha = got["captcha"]
    engine.indexer.mark_working(captcha["id"], True)
    await engine.verifier.check_now(captcha["id"])
    last = engine.store.value("SELECT status FROM check_history WHERE site_id=? ORDER BY id DESC", (captcha["id"],))
    check(g, "علامت دستی «سالم» بر نظر موتور مقدم است", "working / unknown",
          f"{site(engine, 'captcha.mock.ir')['status']} / {last}")


async def deep_search(engine, web) -> None:
    g = "جست‌وجوی عمیق"
    engine.add_sources([f"http://{n}.mock.ir{P}/" for n in ("deep", "repo", "trap", "busy", "robots", "lazy")], False)
    started = len(web.requests)
    state = await finish(engine, engine.crawler.create("pytorch"))
    answer = engine.search("pytorch")
    found = [r["url"] for r in answer["results"]]
    check(g, "جست‌وجو به پایان می‌رسد (تقویم بی‌پایان متوقفش نمی‌کند)", "done", state)
    deep = f"http://deep.mock.ir{P}/lang/python/packages/p-17/"
    check(g, "pytorch در عمق چهار پیوند با نشانی دقیق", deep, next((u for u in found if "deep." in u), "not found"))
    hit = next((r for r in answer["results"] if r["url"] == deep), None)
    check(g, "عمق و بخش دقیق صفحه", "4 #install", f"{hit['depth']} #{hit['anchor']}" if hit else "-")
    repo = [u for u in found if "repo." in u]
    check(g, "پوشه‌ی pytorch در مخزن، پیش از صفحه‌ی فهرست", f"http://repo.mock.ir{P}/simple/pytorch/",
          repo[0] if repo else "not found")
    check(g, "نتیجه‌ی برتینا (ساخته‌شده با اسکریپت) باز شد", True, f"http://viabertina.mock.ir{P}/post/12" in found)
    inner = f"https://secure.mock.ir:{TLS_PORT}/inner"
    check(g, "صفحه‌های داخلی سایت HTTPS با گواهی نامعتبر هم خوانده می‌شود", 1,
          engine.store.value("SELECT COUNT(*) FROM pages WHERE url=?", (inner,)))
    late = [r["url"] for r in engine.search("دیرپیدا")["results"]]
    check(g, "صفحه‌ی ۲۴ ثانیه‌ای وسط جست‌وجو کنار گذاشته نمی‌شود", f"http://lazy.mock.ir{P}/report",
          late[0] if late else "not found")
    trap = len(set(web.seen("trap.mock.ir", started)))
    check(g, "سقف صفحه برای هر سایت رعایت می‌شود", "<= 17", trap, trap <= 17)
    check(g, "فایل اجرایی هرگز درخواست نمی‌شود", 0, sum(".exe" in p or ".whl" in p for _, _, p, _ in web.requests))
    check(g, "پیوندهای مرتب‌سازی فهرست فایل دنبال نمی‌شود", 0, sum("?C=" in p for _, _, p, _ in web.requests))
    check(g, "robots.txt رعایت می‌شود", 0, sum(p.startswith("/private") for p in web.seen("robots.mock.ir")))
    check(g, "بعد از ۴۲۹ صبر می‌کند و دوباره می‌آید", True, len(web.seen("busy.mock.ir", started)) >= 3
          and any(r["url"].endswith("/inner") for r in engine.store.all("SELECT url FROM pages")))
    times = sorted(t for t, h, _, ua in web.requests[started:] if h == "trap.mock.ir")
    # katana counts per clock second, so two neighbouring seconds may touch.
    burst = max((sum(1 for b in times if a <= b < a + 1) for a in times), default=0)
    average = round(len(times) / max(times[-1] - times[0], 1), 1)
    check(g, "سقف ۴ درخواست در ثانیه برای هر سایت: میانگین و بیشترین", "<= 4, <= 8", f"{average}, {burst}",
          average <= 4 and burst <= 8)

    before = len(web.requests)
    other = engine.search("tensorflow")
    check(g, "عبارت دیگری که سر راه دیده شده، فوری و بدون شبکه پیدا می‌شود", "found, 0 requests",
          f"{'found' if other['results'] else 'missing'}, {len(web.requests) - before} requests")
    check(g, "زمان پاسخ از بایگانی (میلی‌ثانیه)", "< 200", other["took_ms"], other["took_ms"] < 200)
    nothing = engine.search("کلمه‌ای‌که‌نیست")
    check(g, "«پیدا نشد» همراه تعداد صفحه‌های بررسی‌شده", True,
          not nothing["results"] and nothing["coverage"]["pages"] > 20)

    listing = f"http://directory.mock.ir{P}/"
    engine.add_sources([listing], True)
    await engine.read_directory(listing)
    listed = [f"{r['host'].split(':')[0]}={r['status']}" for r in engine.store.all(
        "SELECT host, status FROM sites WHERE host LIKE '%listed.ir%' ORDER BY host")]
    check(g, "سایت‌های یک صفحه‌ی فهرست به‌صورت «بررسی‌نشده» اضافه می‌شوند",
          "first.listed.ir=unverified, second.listed.ir=unverified", ", ".join(listed))
    check(g, "نشانی دقیق داخل فهرست هم نگه داشته می‌شود", 1, engine.store.value(
        "SELECT COUNT(*) FROM seed_urls WHERE url LIKE '%second.listed.ir%/docs/'"))

    # A term that does not exist keeps the search busy long enough to pause it.
    engine.settings["max_pages_per_site"] = 40
    engine.settings["per_host_per_second"] = 2
    since = len(web.requests)
    job_id = engine.crawler.create("ناموجودستان")
    await until(lambda: len(web.requests) - since >= 6, 60)
    engine.crawler.control(job_id, "pause")
    paused = await finish(engine, job_id, 30)
    at_pause = len(web.requests)
    await asyncio.sleep(3)
    check(g, "مکث: هیچ درخواست تازه‌ای فرستاده نمی‌شود", "paused, 0", f"{paused}, {len(web.requests) - at_pause}")
    engine.crawler.control(job_id, "resume")
    await until(lambda: engine.crawler.current is not None and engine.crawler.current.id == job_id, 20)
    newer = engine.crawler.create("گزارش دیررس")
    await finish(engine, job_id, 40)
    older = engine.store.one("SELECT state, note FROM jobs WHERE id=?", (job_id,))
    check(g, "جست‌وجوی تازه‌تر فوری اجرا می‌شود و قبلی مکث می‌کند", "paused preempt, done",
          f"{older['state']} {older['note']}, {await finish(engine, newer)}")
    engine.crawler.control(job_id, "resume")
    check(g, "ادامه: از همان جا تا پایان", "done", await finish(engine, job_id))
    fetched = [f"{h}{p}" for _, h, p, ua in web.requests[since:] if h == "trap.mock.ir" and "robots" not in p]
    check(g, "ادامه صفحه‌ای را دو بار نمی‌گیرد (به‌جز صفحه‌ی نیمه‌کاره‌ی لحظه‌ی مکث)", "<= 8",
          len(fetched) - len(set(fetched)), len(fetched) - len(set(fetched)) <= 8)


async def tags_and_overrides(engine, web, folder: Path, runtime: Path) -> Engine:
    g = "برچسب و تغییرات کاربر"
    healthy = site(engine, "healthy.mock.ir")
    url = f"http://healthy.mock.ir{P}/"

    def tags():
        return {r["tag"] for r in engine.store.all(
            "SELECT t.tag FROM tags t JOIN pages p ON p.id=t.target_id WHERE t.target='page' AND p.url=?", (url,))}

    check(g, "برچسب خودکار از واژه‌نامه", True, "زعفران" in tags())
    engine.indexer.wrong_tag("url", url, "زعفران")
    web.new_text = True  # changed text forces the page to be tagged again
    await engine.verifier.check_now(healthy["id"])
    check(g, "برچسب اشتباه بعد از خواندن دوباره برنمی‌گردد", False, "زعفران" in tags())
    check(g, "ي و ك عربی با ی و ک فارسی یکی است", True,
          any("old." in r["url"] for r in engine.search("سايت قديمي")["results"]))
    check(g, "نیم‌فاصله، فاصله و چسبیده یکی است", "1 1 1", " ".join(
        str(int(bool(engine.search(q)["results"]))) for q in ("پای‌تورچ", "پای تورچ", "پایتورچ")))

    engine.indexer.delete("domain", f"healthy.mock.ir{P}")
    await engine.verifier.check_now(engine.store.value("SELECT id FROM sites WHERE host=?", (f"linked.mock.ir{P}",), 0))
    check(g, "سایت حذف‌شده با پیوند سایت دیگر برنمی‌گردد", None, site(engine, "healthy.mock.ir"))
    refused = engine.add_sources([url], False)
    check(g, "سایت حذف‌شده با افزودن دستی هم برنمی‌گردد", 1, len(refused["skipped"]))

    await engine.stop()
    again = Engine(options(folder, runtime, CLOSED))
    await again.start()
    tune(again)
    await until(again.guard.is_open, 20)
    kept = again.search("pytorch")
    check(g, "بعد از راه‌اندازی دوباره، نتیجه‌ها و حذف‌ها سر جایشان است", True,
          bool(kept["results"]) and site(again, "healthy.mock.ir") is None)
    return again


async def guard_rules(engine, web, base: Path, runtime: Path) -> None:
    g = "نگهبان اتصال"

    def rows(e):
        return [e.store.value(f"SELECT COUNT(*) FROM {t}", default=0) for t in ("sites", "pages", "check_history", "jobs", "outgoing")]

    online = Engine(options(base / "online", runtime, OPEN))
    await online.start()
    await until(lambda: online.guard.state != "checking", 20)
    check(g, "سرور خارجی با گواهی معتبر پاسخ داد", "international", online.guard.state)
    blocked = 0
    for attempt in (lambda: online.add_sources([f"http://healthy.mock.ir{P}/"], False),
                    lambda: online.crawler.create("pytorch"), lambda: online.set_settings({"max_depth": 3}),
                    lambda: online.indexer.delete("domain", "x.ir")):
        try:
            attempt()
        except RecordingBlocked:
            blocked += 1
    before = len(web.requests)
    await online.tools.httpx([f"http://deep.mock.ir{P}/"], timeout=4)
    check(g, "وصل بودن بین‌الملل: هیچ چیز ثبت نمی‌شود", "4 blocked, rows 0", f"{blocked} blocked, rows {sum(rows(online))}")
    check(g, "وصل بودن بین‌الملل: دروازه بسته است", 0, len(web.requests) - before)
    await online.stop()

    fake = Engine(options(base / "fake", runtime, FAKE))
    await fake.start()
    await until(lambda: fake.guard.state != "checking", 20)
    check(g, "گواهی جعلی تجهیزات فیلترینگ، اینترنت حساب نمی‌شود", "shutdown", fake.guard.state)
    await fake.stop()

    alone = Engine(options(base / "alone", runtime, CLOSED, ["127.0.0.1:15999"]))
    await alone.start()
    await until(lambda: alone.guard.state != "checking", 30)
    check(g, "لپ‌تاپ بدون شبکه: هیچ سایتی مرده ثبت نمی‌شود", "no_network, rows 0", f"{alone.guard.state}, rows {sum(rows(alone))}")
    await alone.stop()

    engine.settings.update(max_pages_per_site=60, per_host_per_second=1)
    job_id = engine.crawler.create("نیمه‌راه‌قطع")
    since = len(web.requests)
    await until(lambda: len(web.requests) - since >= 3, 60)
    engine.guard.anchors = OPEN
    await engine.guard.probe()
    frozen = rows(engine)[:4]
    await asyncio.sleep(4)
    check(g, "وصل شدن اینترنت وسط جست‌وجو: ثبت همان لحظه می‌ایستد", frozen, rows(engine)[:4])
    engine.guard.anchors = CLOSED
    await engine.guard.probe()
    check(g, "با قطع دوباره، جست‌وجو ادامه پیدا می‌کند", "done", await finish(engine, job_id))


async def main() -> int:
    if os.environ.get("ROZANEH_NETNS") == "1":
        loopback_up()
    real = config.USER_DIR / "data" / "rozaneh.sqlite3"
    real_before = fingerprint(real)
    runtime = config.runtime_dir()
    base = Path(tempfile.mkdtemp(prefix="rozaneh-test-"))
    started = time.time()
    try:
        (base / "certs").mkdir()
        web, servers = mocknet.start(base / "certs")
        folder = base / "main"
        engine = Engine(options(folder, runtime, CLOSED))
        await engine.start()
        tune(engine)
        await until(lambda: engine.guard.is_open() and engine.tagger.ready, 60)
        check("نگهبان اتصال", "قطع بین‌الملل و وصل بودن شبکه‌ی داخلی", "shutdown", engine.guard.state)
        await verification(engine, web, servers)
        await deep_search(engine, web)
        outgoing = engine.outgoing()["rows"]
        engine = await tags_and_overrides(engine, web, folder, runtime)
        await guard_rules(engine, web, base, runtime)
        outgoing += engine.outgoing()["rows"]
        sandboxed, errors = engine.browser.sandboxed, engine.errors
        await engine.stop()
        reached = sorted({r["ip"] for r in outgoing if r["ip"]})
        check("اتصال‌ها", "همه‌ی اتصال‌ها فقط به شبکه‌ی آزمایشی بود (192.0.2.1 نشانی ناموجود نگهبان است)",
              "127.0.0.1, 127.0.0.77, 192.0.2.1", ", ".join(reached),
              set(reached) <= {"127.0.0.1", "127.0.0.77", "192.0.2.1"})
        google = [r for r in outgoing if "google" in r["host"] and r["outcome"] == "connected"]
        check("اتصال‌ها", "هیچ اتصالی به گوگل برقرار نشد", 0, len(google))
        check("اتصال‌ها", "خطای داخلی در موتور", [], errors)
    finally:
        shutil.rmtree(base, ignore_errors=True)
    check("جدا بودن داده‌ها", "پایگاه واقعی پیش و پس از آزمون یکی است", real_before, fingerprint(real))

    failed = [r for r in results if not r["ok"]]
    totals: dict[tuple, int] = {}
    for row in outgoing:
        key = (row["tool"], row["host"], row["ip"], row["port"], row["outcome"])
        totals[key] = max(totals.get(key, 0), row["hits"])
    report = {
        "ran_at": int(started), "seconds": round(time.time() - started), "passed": len(results) - len(failed),
        "failed": len(failed), "isolated": not outside_reachable(),
        "system": f"{platform.system()} {platform.machine()}, Python {platform.python_version()}, SQLite {sqlite3.sqlite_version}",
        "browser_sandbox": sandboxed, "tests": results,
        "outgoing": [dict(zip(("tool", "host", "ip", "port", "outcome", "hits"), (*k, v))) for k, v in sorted(totals.items())],
    }
    config.REPORT_DIR.mkdir(exist_ok=True)
    (config.REPORT_DIR / "acceptance.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"\n{report['passed']} passed, {report['failed']} failed, {report['seconds']} s, isolated={report['isolated']}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))

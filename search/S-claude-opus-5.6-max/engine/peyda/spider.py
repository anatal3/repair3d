"""Deep search for one term, as its own process (Scrapy).

Scrapy supplies downloading, throttling, robots.txt, redirects and retries. Its
stock disk queue is only written on a clean exit, so the queue here lives in
SQLite instead: a crash or a power cut loses nothing, "pause" is simply not
taking the next row, and the screen can show how much is left.

Order of work, best first (the idea of Crawl4AI's keyword scorer): an address or
link text that contains the term, then package lists and indexes, then the rest.
"""
from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import re
import socket
import time
from collections import Counter, deque
from pathlib import Path
from urllib.parse import parse_qsl, quote, urlsplit

import scrapy
from scrapy import signals
from scrapy.core.scheduler import BaseScheduler
from scrapy.crawler import CrawlerProcess
from scrapy.exceptions import CloseSpider, DontCloseSpider, IgnoreRequest, StopDownload
from twisted.internet.task import LoopingCall

from . import config
from .browser import LAUNCH_ARGS, launch_env, sandbox_allowed
from .classify import Attempt, judge
from .db import Database, GateClosed, now
from .extract import Doc, add_main, clean_url, host_of, is_file, parse, path_words, url_key
from .index import Index, blocked
from .netgate import FileGate
from .tagger import Tagger
from .text import finder, fts_exact, words

TERM = 1000  # priority bonus for an address that names the term
SEED_BATCH = 400
FILES_PER_PAGE = 10
HUB = re.compile(r"mirror|repo|package|simple|pypi|npm|maven|docs?\b|download|software|archive|index|list|"
                 r"categor|tags?\b|sitemap|dist|release|pool|library|مخزن|میرور|دانلود|بسته|فهرست|آرشیو|دسته|مستندات", re.I)
DULL = re.compile(r"login|signin|signup|register|logout|cart|checkout|basket|wishlist|compare|share|print|reply|"
                  r"replytocom|add-to-|account|password|captcha|calendar|ورود|ثبت.?نام|سبد خرید", re.I)


def trap(url: str) -> bool:
    """Addresses that signal an endless loop: repeating folders or piles of parameters."""
    parts = urlsplit(url)
    folders = [f for f in parts.path.split("/") if f]
    if len(folders) > 14 or folders and max(Counter(folders).values()) > 2:
        return True
    return len(parse_qsl(parts.query)) > 6


def result_links(markup: str, base: str) -> list[tuple[str, str]]:
    """Outgoing results on a Bertina page, whatever its layout.

    Reads ordinary links, redirect links that carry the real address in a
    parameter, and addresses inside the page's streamed JSON.
    """
    own = ".".join(host_of(base).split(".")[-2:])
    found: dict[str, str] = {}

    def keep(url: str | None, title: str) -> None:
        host = host_of(url) if url else ""
        if host and host != own and not host.endswith("." + own) and not blocked(host) and not is_file(url):
            found[url] = found.get(url) or title

    for url, title in parse(markup, base).links:
        keep(url, title)
        for _, value in parse_qsl(urlsplit(url).query):
            if value.startswith(("http://", "https://")):
                keep(clean_url(value), title)
    for match in re.finditer(r'\\?"(?:url|link|href)\\?"\s*:\s*\\?"(https?:[^"\\\s]*(?:\\/[^"\\\s]*)*)', markup):
        keep(clean_url(match.group(1).replace("\\/", "/")), "")
    return list(found.items())


class SqliteScheduler(BaseScheduler):
    """Feeds Scrapy from the queue table. Redirects and retries stay in memory:
    their row is still marked "in flight", so a crash puts them back."""

    def __init__(self) -> None:
        self.hot: deque = deque()
        self.spider: PeydaSpider | None = None

    @classmethod
    def from_crawler(cls, crawler):
        return cls()

    def open(self, spider):
        self.spider = spider

    def close(self, reason):
        return None

    def has_pending_requests(self) -> bool:
        return bool(self.hot) or self.spider.waiting()

    def enqueue_request(self, request) -> bool:
        self.hot.append(request)
        return True

    def next_request(self):
        return self.hot.popleft() if self.hot else self.spider.next_from_queue()


class PeydaSpider(scrapy.Spider):
    name = "peyda"

    def __init__(self, *args, job_id: int, db: Database, index: Index, bertina: str, browser: bool, **kw):
        super().__init__(*args, **kw)
        self.job_id, self.db, self.index = job_id, db, index
        self.bertina, self.browser = bertina, browser
        job = db.one("SELECT * FROM jobs WHERE id=?", (job_id,))
        self.term = job["term"]
        self.conf = {**config.DEFAULTS, **json.loads(job["settings"])}
        self.pattern = finder(self.term)
        self.joined = "".join(words(self.term))
        self.scanned, self.errors, self.robots = job["scanned"], job["errors"], job["robots"]
        self.seeds_at, self.bertina_state = job["seeds_at"], job["bertina"]
        self.sites_hit = {r[0] for r in db.all(
            "SELECT DISTINCT p.site_id FROM job_hits h JOIN pages p ON p.id=h.page_id WHERE h.job_id=?", (job_id,))}
        self.pages_hit = db.value("SELECT COUNT(*) FROM job_hits WHERE job_id=?", (job_id,))
        self.per_site = Counter({r[0]: r[1] for r in db.all(
            "SELECT host, COUNT(*) FROM queue WHERE job_id=? AND state=2 GROUP BY host", (job_id,))})
        self.busy: Counter = Counter()
        self.quiet_until: dict[str, float] = {}
        self.bodies: Counter = Counter()  # identical pages per site: a sign of a loop
        self.current = ""
        self.outcome = ""

    @classmethod
    def from_crawler(cls, crawler, *args, **kw):
        spider = super().from_crawler(crawler, *args, **kw)
        crawler.signals.connect(spider.opened, signal=signals.spider_opened)
        crawler.signals.connect(spider.on_headers, signal=signals.headers_received)
        crawler.signals.connect(spider.on_idle, signal=signals.spider_idle)
        crawler.signals.connect(spider.on_closed, signal=signals.spider_closed)
        return spider

    # -- control ----------------------------------------------------------
    def opened(self) -> None:
        with self.db.write() as c:  # whatever was in flight when the last run ended
            c.execute("UPDATE queue SET state=0 WHERE job_id=? AND state=1", (self.job_id,))
        self.ticker = LoopingCall(self.tick)
        self.ticker.start(1.0, now=False)

    def tick(self) -> None:
        if self.db.gate() != "shutdown":
            return self.finish("gate")
        try:
            self.save_progress()
        except GateClosed:
            return self.finish("gate")
        state = self.db.value("SELECT state FROM jobs WHERE id=?", (self.job_id,))
        if state != "running":
            self.finish(state or "stopped")

    def finish(self, outcome: str) -> None:
        if not self.outcome:
            self.outcome = outcome
            asyncio.get_event_loop().create_task(self.crawler.engine.close_spider_async(reason=outcome))

    def save_progress(self, **extra) -> None:
        fields = {"scanned": self.scanned, "errors": self.errors, "robots": self.robots,
                  "sites_hit": len(self.sites_hit), "pages_hit": self.pages_hit, "current": self.current,
                  "seeds_at": self.seeds_at, "bertina": self.bertina_state, "updated_at": now(), **extra}
        with self.db.write() as c:
            c.execute(f"UPDATE jobs SET {', '.join(f'{k}=?' for k in fields)} WHERE id=?",
                      (*fields.values(), self.job_id))

    def on_closed(self, reason: str) -> None:
        outcome = self.outcome or reason
        ended = {"found": "found", "limit": "limit", "finished": "exhausted"}.get(outcome)
        try:
            if ended:
                self.save_progress(state="done", note=ended, ended_at=now(), current="")
            else:  # paused, stopped, gate closed or engine stopping: the queue stays as it is
                self.save_progress(current="")
        except GateClosed:
            pass

    # -- queue ------------------------------------------------------------
    def waiting(self) -> bool:
        return self.db.one("SELECT 1 FROM queue WHERE job_id=? AND state=0 LIMIT 1", (self.job_id,)) is not None

    def next_from_queue(self):
        if self.outcome or self.scanned + self.busy.total() >= self.conf["max_pages"]:
            return None
        stamp = time.time()
        shut = [h for h, n in self.busy.items() if n >= self.conf["per_host"]]
        shut += [h for h, until in self.quiet_until.items() if until > stamp]
        for _ in range(50):
            marks = ",".join("?" * len(shut))
            row = self.db.one(
                f"SELECT * FROM queue WHERE job_id=? AND state=0 AND not_before<=? AND host NOT IN({marks}) "
                f"ORDER BY priority DESC, id LIMIT 1", (self.job_id, int(stamp), *shut))
            if row is None:
                return None
            full = self.per_site[row["host"]] >= self.conf["max_pages_per_site"] and row["priority"] < TERM
            skip = full or self.index.deleted(row["url"])
            try:
                with self.db.write() as c:
                    c.execute("UPDATE queue SET state=?, tries=tries+1 WHERE id=?", (4 if skip else 1, row["id"]))
            except GateClosed:
                self.finish("gate")
                return None
            if not skip:
                self.busy[row["host"]] += 1
                self.per_site[row["host"]] += 1
                self.current = row["url"]
                return self.request(row["url"], {"qid": row["id"], "host": row["host"], "depth": row["depth"],
                                                 "parent": row["parent"], "tries": row["tries"]})
        return None

    def request(self, url: str, meta: dict, **kw):
        return scrapy.Request(url, callback=self.on_page, errback=self.on_error, dont_filter=True,
                              meta=meta, **kw)

    def close_row(self, meta: dict, state: int, wait: int = 0) -> None:
        self.busy[meta["host"]] = max(0, self.busy[meta["host"]] - 1)
        try:
            with self.db.write() as c:
                c.execute("UPDATE queue SET state=?, not_before=? WHERE id=?",
                          (state, now() + wait if wait else 0, meta["qid"]))
        except GateClosed:
            self.finish("gate")

    def add(self, rows: list[tuple]) -> int:
        """rows: (url, depth, priority, parent, anchor)"""
        with self.db.write() as c:
            before = c.total_changes
            c.executemany("INSERT OR IGNORE INTO queue(job_id,key,url,host,depth,priority,parent,anchor) "
                          "VALUES(?,?,?,?,?,?,?,?)",
                          [(self.job_id, url_key(u), u, host_of(u), d, p, parent, a) for u, d, p, parent, a in rows])
            return c.total_changes - before

    # -- where to begin ---------------------------------------------------
    def load_seeds(self) -> int:
        """Queue the next batch of starting points: curated and verified sites first, then
        the long unverified list. Returns 0 only when every known site is already queued."""
        rows: list[tuple] = []
        if self.seeds_at == 0:
            query = fts_exact(self.term)
            for r in self.db.all("SELECT l.url, l.anchor, p.url AS parent, p.depth FROM links_fts JOIN links l ON "
                                 "l.id=links_fts.rowid JOIN pages p ON p.id=l.page_id WHERE links_fts MATCH ? LIMIT 300", (query,)):
                if not is_file(r["url"]):
                    rows.append((r["url"], 1, TERM + 600, r["parent"], r["anchor"]))
            for r in self.db.all("SELECT s.url FROM sites_fts JOIN sites s ON s.id=sites_fts.rowid WHERE sites_fts "
                                 "MATCH ? AND s.status<>'filtered' ORDER BY s.rank DESC LIMIT 60", (query,)):
                rows.append((r["url"], 0, TERM + 300, None, None))
            for r in self.db.all("SELECT e.url, s.rank FROM entries e JOIN sites s ON s.id=e.site_id"):
                rows.append((r["url"], 0, 460 + r["rank"], None, None))
            self.add(rows)
        # Asking for "not queued yet" rather than keeping a position: statuses change while we
        # crawl, so a position in a sorted list would skip sites or never reach the end.
        batch = self.db.all(
            "SELECT s.url, s.rank, (s.forced=1 OR s.status='working') AS known FROM sites s "
            "WHERE (s.status<>'filtered' OR s.forced=1) AND NOT EXISTS("
            "  SELECT 1 FROM queue q WHERE q.job_id=? AND q.host=s.host) "
            "ORDER BY known * 40 + s.rank - (s.status='unreachable') * 60 DESC, s.id LIMIT ?", (self.job_id, SEED_BATCH))
        self.add([(r["url"], 0, 360 + r["rank"] + 40 * r["known"], None, None) for r in batch])
        self.seeds_at += len(rows) + len(batch)
        return len(batch)

    async def start(self):
        if self.seeds_at == 0:
            self.load_seeds()
        if self.conf["use_bertina"] and self.bertina and not self.bertina_state:
            yield self.ask_bertina(render=False)

    def on_idle(self) -> None:
        if self.outcome or self.busy.total():
            return
        try:
            more = self.load_seeds()
        except GateClosed:
            return self.finish("gate")
        if more:
            raise DontCloseSpider

    # -- Bertina ----------------------------------------------------------
    def ask_bertina(self, render: bool):
        """Exactly one page per typed term, like opening it by hand. Bertina's robots.txt
        asks crawlers to stay out of /search; the user named this address as a source."""
        meta = {"dont_obey_robotstxt": True, "rendered": render, "download_timeout": 60}
        if render:
            meta.update(self.render_options())
        return scrapy.Request(self.bertina.replace("{query}", quote(self.term)), callback=self.on_bertina,
                              errback=self.on_bertina_lost, dont_filter=True, meta=meta)

    def on_bertina(self, response):
        found = result_links(getattr(response, "text", ""), response.url) if response.status < 400 else []
        if not found and not response.meta["rendered"] and self.browser and response.status < 400:
            yield self.ask_bertina(render=True)
            return
        if response.status >= 400:
            self.bertina_state = f"error:{response.status}"
        else:
            self.bertina_state = f"ok:{len(found)}" if found else "empty"
            self.add([(url, 0, TERM + 900 - i, response.url, title) for i, (url, title) in enumerate(found[:30])
                      if not self.index.deleted(url)])

    def on_bertina_lost(self, failure):
        self.bertina_state = "unreachable"

    # -- pages ------------------------------------------------------------
    @staticmethod
    def render_options() -> dict:
        from scrapy_playwright.page import PageMethod

        return {"playwright": True, "playwright_page_goto_kwargs": {"wait_until": "domcontentloaded"},
                "playwright_page_methods": [PageMethod("wait_for_timeout", 3000)]}

    def on_headers(self, headers, body_length, request) -> None:
        """Files are never downloaded: stop as soon as the headers say it is not text."""
        kind = (headers.get("Content-Type") or b"").decode("latin-1").lower()
        if kind and not any(k in kind for k in ("html", "xml", "text/plain", "json")):
            raise StopDownload(fail=False)

    def matches(self, text: str) -> bool:
        return bool(text) and self.pattern.search(text) is not None

    def names_term(self, url: str, anchor: str = "") -> bool:
        return self.matches(anchor) or self.joined in "".join(words(path_words(url)))

    def on_page(self, response):
        meta = response.meta
        code = response.status
        if code in (429, 503) and meta["tries"] < 3:  # the site asked us to slow down: leave it alone for a while
            header = (response.headers.get("Retry-After") or b"").decode("latin-1")
            wait = min(int(header) if header.isdigit() else 60 * 2 ** meta["tries"], 900)
            self.quiet_until[meta["host"]] = time.time() + wait
            self.close_row(meta, 0, wait)
            return
        if "download_stopped" in response.flags or is_file(response.url):
            self.close_row(meta, 2)
            if self.names_term(response.url):
                self.save_file(response.url, "", meta["depth"], meta["parent"])
            return
        attempt = Attempt(
            url=response.request.url, via="crawler", final_url=response.url, status=code,
            headers={k.decode("latin-1").lower(): response.headers.get(k, b"").decode("latin-1") for k in response.headers},
            html=getattr(response, "text", "") or response.body.decode("utf-8", "replace"),
            load_ms=round(1000 * float(meta.get("download_latency") or 0)))
        verdict = judge(attempt, slow_after=self.conf["slow_after"])
        doc = verdict.doc
        if verdict.status != "working" or doc is None:
            self.errors += 1
            self.close_row(meta, 3)
            self.ask_for_check(meta)
            return
        if doc.shell and self.browser and not meta.get("playwright"):
            yield self.request(response.url, {k: meta[k] for k in ("qid", "host", "depth", "parent", "tries")}
                               | self.render_options())
            return
        try:
            self.keep(doc, meta, code, attempt.load_ms, verdict)
        except GateClosed:
            self.finish("gate")
            return
        self.close_row(meta, 2)
        if len(self.sites_hit) >= self.conf["stop_after_sites"]:
            self.outcome = "found"
            raise CloseSpider("found")
        if self.scanned >= self.conf["max_pages"]:
            self.outcome = "limit"
            raise CloseSpider("limit")

    def keep(self, doc: Doc, meta: dict, code: int, load_ms: int, verdict) -> None:
        depth = meta["depth"]
        body = (host_of(doc.url), hash(doc.text))
        self.bodies[body] += 1
        looping = self.bodies[body] > 5 and len(doc.text) > 0
        page_id = self.index.save_page(add_main(doc), depth=depth, parent=meta["parent"], status=code, load_ms=load_ms)
        self.scanned += 1
        if page_id is None:
            return
        with self.db.write() as c:
            site = c.execute("SELECT s.id, s.status FROM sites s JOIN pages p ON p.site_id=s.id WHERE p.id=?",
                             (page_id,)).fetchone()
            if site["status"] != "working":  # reading a page is proof that the site opens
                c.execute("UPDATE sites SET status='working', slow=?, incomplete=?, reason=?, load_ms=?, checked_at=?, "
                          "stage=2, fails=0, next_check=? WHERE id=?",
                          (verdict.slow, verdict.incomplete, verdict.reason, load_ms, now(), now() + 12 * 3600, site["id"]))
                c.execute("INSERT INTO check_history(site_id,url,status,slow,incomplete,reason,load_ms,checked_at,origin) "
                          "VALUES(?,?,'working',?,?,?,?,?,'crawl')",
                          (site["id"], doc.url, verdict.slow, verdict.incomplete, verdict.reason, load_ms, now()))
            if doc.title and urlsplit(doc.url).path in ("", "/"):
                named = c.execute("UPDATE sites SET title=?, descr=COALESCE(NULLIF(descr,''),?) WHERE id=? "
                                  "AND COALESCE(title,'')=''", (doc.title, doc.descr, site["id"])).rowcount
                if named:
                    self.index.index_site(c, site["id"])
            if self.matches(doc.text) or self.names_term(doc.url, doc.title):
                self.sites_hit.add(site["id"])
                self.pages_hit += c.execute("INSERT OR IGNORE INTO job_hits(job_id,page_id,found_at) VALUES(?,?,?)",
                                            (self.job_id, page_id, now())).rowcount
        self.index.discover(doc)
        if not looping:
            self.follow(doc, depth)

    def follow(self, doc: Doc, depth: int) -> None:
        own, rows, files = host_of(doc.url), [], 0
        known: dict[str, bool] = {}
        for url, anchor in doc.links:
            host = host_of(url)
            if blocked(host) or self.index.deleted(url) or trap(url):
                continue
            named = self.names_term(url, anchor)
            if is_file(url):
                if named and files < FILES_PER_PAGE:  # the rest are still in the links table
                    files += 1
                    self.save_file(url, anchor, depth + 1, doc.url)
                continue
            if depth >= self.conf["max_depth"]:
                continue
            if host not in known:
                known[host] = host.endswith(".ir") or self.db.one(
                    "SELECT 1 FROM sites WHERE host=? AND source<>'link'", (host,)) is not None
            priority = 500 - 20 * depth
            if named:
                priority += TERM
            elif HUB.search(f"{path_words(url)} {anchor}"):
                priority += 120
            if DULL.search(f"{url} {anchor}"):
                priority -= 150
            if host != own:
                priority -= 60 if known[host] else 300
            if "?" in url:
                priority -= 30
            rows.append((url, depth + 1, priority, doc.url, anchor))
        if rows:
            self.add(rows)

    def save_file(self, url: str, anchor: str, depth: int, parent: str | None) -> None:
        """A file that names the term is listed with its exact address, but never fetched."""
        doc = Doc(url=url, title=anchor or urlsplit(url).path.rsplit("/", 1)[-1])
        self.index.save_page(doc, depth=depth, parent=parent, status=0, load_ms=0, kind="file")

    def ask_for_check(self, meta: dict) -> None:
        """A start page that did not open is not judged here; the patient check decides."""
        if meta["depth"] == 0:
            try:
                with self.db.write() as c:
                    c.execute("UPDATE sites SET stage=1, next_check=? WHERE host=? AND status='unverified'",
                              (now(), meta["host"]))
            except GateClosed:
                self.finish("gate")

    def on_error(self, failure):
        meta = failure.request.meta
        if failure.check(IgnoreRequest):
            self.robots += 1
            self.close_row(meta, 4)
            return
        self.errors += 1
        self.close_row(meta, 3)
        self.ask_for_check(meta)


def settings_for(conf: dict, proxy: str, browser: bool) -> dict:
    handler = "scrapy_playwright.handler.ScrapyPlaywrightDownloadHandler"
    return {
        "SCHEDULER": "peyda.spider.SqliteScheduler",
        "DUPEFILTER_CLASS": "scrapy.dupefilters.BaseDupeFilter",  # the queue table is unique by address
        "USER_AGENT": config.USER_AGENT,
        "DEFAULT_REQUEST_HEADERS": {"Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
                                    "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.7"},
        "ROBOTSTXT_OBEY": conf["obey_robots"], "COOKIES_ENABLED": False, "TELNETCONSOLE_ENABLED": False,
        "CONCURRENT_REQUESTS": conf["concurrency"], "CONCURRENT_REQUESTS_PER_DOMAIN": conf["per_host"],
        "DOWNLOAD_DELAY": conf["delay"], "RANDOMIZE_DOWNLOAD_DELAY": True,
        "AUTOTHROTTLE_ENABLED": conf["delay"] > 0, "AUTOTHROTTLE_START_DELAY": conf["delay"],
        "AUTOTHROTTLE_MAX_DELAY": 30, "AUTOTHROTTLE_TARGET_CONCURRENCY": float(conf["per_host"]),
        "DOWNLOAD_TIMEOUT": conf["patient_timeout"], "DOWNLOAD_MAXSIZE": 8 << 20, "DOWNLOAD_WARNSIZE": 0,
        "RETRY_TIMES": 1, "RETRY_HTTP_CODES": [500, 502, 504, 408], "HTTPERROR_ALLOW_ALL": True,
        "REDIRECT_MAX_TIMES": 10, "LOG_LEVEL": "ERROR", "REQUEST_FINGERPRINTER_CLASS": "scrapy.utils.request.RequestFingerprinter",
        **({"DOWNLOAD_HANDLERS": {"http": handler, "https": handler},
            "PLAYWRIGHT_LAUNCH_OPTIONS": {"headless": True, "args": LAUNCH_ARGS, "proxy": {"server": proxy}, "env": launch_env(),
                                          "chromium_sandbox": sandbox_allowed()},
            "PLAYWRIGHT_CONTEXTS": {"default": {"ignore_https_errors": True, "accept_downloads": False,
                                                "service_workers": "block"}},
            "PLAYWRIGHT_MAX_PAGES_PER_CONTEXT": 3, "PLAYWRIGHT_DEFAULT_NAVIGATION_TIMEOUT": conf["browser_timeout"] * 1000,
            } if browser else {}),
    }


def use_gateway_only(proxy: str) -> None:
    """Everything this process requests goes through the gateway, including what Scrapy asks
    for on its own (robots.txt). Name look-ups are switched off, so a slip fails closed."""
    os.environ["http_proxy"] = os.environ["https_proxy"] = proxy
    os.environ.pop("no_proxy", None)
    real = socket.getaddrinfo

    def loopback_only(host, *args, **kw):
        if host not in ("127.0.0.1", "localhost", None):
            raise socket.gaierror(f"direct look-up of {host} refused")
        return real(host, *args, **kw)

    def no_lookup(host):
        if host != "127.0.0.1":
            raise socket.gaierror(f"direct look-up of {host} refused")
        return host

    socket.getaddrinfo, socket.gethostbyname = loopback_only, no_lookup


def main() -> None:
    args = argparse.ArgumentParser()
    for name in ("--db", "--gate", "--home", "--proxy"):
        args.add_argument(name, required=True)
    args.add_argument("--job", type=int, required=True)
    args.add_argument("--bertina", default="")
    args.add_argument("--browser", action="store_true")
    o = args.parse_args()
    use_gateway_only(o.proxy)
    os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", str(config.runtime() / "browsers"))
    db = Database(o.db, FileGate(Path(o.gate)))
    index = Index(db, Tagger(Path(o.home)))
    conf = {**config.DEFAULTS, **json.loads(db.value("SELECT settings FROM jobs WHERE id=?", (o.job,)))}
    process = CrawlerProcess(settings_for(conf, o.proxy, o.browser))
    for name in ("robotstxt", "retry"):  # a silent site is normal here, and already counted in the job
        logging.getLogger(f"scrapy.downloadermiddlewares.{name}").addFilter(lambda record: False)
    process.crawl(PeydaSpider, job_id=o.job, db=db, index=index, bertina=o.bertina, browser=o.browser)
    process.start()


if __name__ == "__main__":
    main()

"""Deep search for one term: a best-first Scrapy crawl in its own process.

Scrapy supplies downloading, retries, robots.txt, per-host throttling and
charset handling; scrapy-playwright renders pages that need JavaScript. The
queue lives in SQLite (not Scrapy's JOBDIR, which needs a clean stop), so a flat
battery or raised limits never lose it.

Two-phase recording: finished pages wait in memory until the guard proves that
a probe started AFTER the download still saw a shutdown. If the international
internet came back in between, they are dropped.
"""
import argparse
import asyncio
import heapq
import json
import logging
import os
import time
from collections import Counter
from urllib.parse import unquote

os.environ.setdefault("PLAYWRIGHT_BROWSERS_PATH", "")

from scrapy import Request, Spider, signals  # noqa: E402
from scrapy.crawler import CrawlerProcess  # noqa: E402
from scrapy.exceptions import DontCloseSpider, IgnoreRequest, StopDownload  # noqa: E402
from scrapy.resolver import CachingThreadedResolver  # noqa: E402
from twisted.internet import defer, task  # noqa: E402
from w3lib.encoding import html_to_unicode  # noqa: E402

from . import paths, settings as config, tools  # noqa: E402
from .browser import ARGS  # noqa: E402
from .classify import judge  # noqa: E402
from .extract import host_of, is_trap, main_text, parse, section_of, unwrap, url_key, url_shape  # noqa: E402
from .guard import now_ms, read_state  # noqa: E402
from .netinfo import is_foreign_service, is_reserved, parse_ip  # noqa: E402
from .store import CHUNK, Locked, Store  # noqa: E402
from .tagger import Tagger  # noqa: E402
from .text import Term, joined, normalize, path_text, tokens, words  # noqa: E402

HOT = 500                    # links that mention the term
LISTING = 5000               # of a longer list, only this many unrelated links are queued
SEED_PRIORITY = 600
STRONG = ("url", "title", "section", "text", "file", "words")
HINTS = {"simple", "pypi", "python", "packages", "package", "repo", "repository", "mirror", "mirrors", "pool", "dists",
         "npm", "conda", "wheels", "مخزن", "میرور", "پایتون"}
SITE_LIMIT = "سقف صفحات سایت"
log = logging.getLogger("roozaneh.spider")


class NoLocalDns(CachingThreadedResolver):
    """Scrapy only ever talks to our gateway; a name lookup here is a bug."""

    def getHostByName(self, name, timeout=()):
        return defer.succeed(name) if parse_ip(name) else defer.fail(OSError(f"local DNS refused: {name}"))


class RetryAfter:
    """Scrapy has no Retry-After support; katana's rule (capped wait) is used."""

    def __init__(self, crawler):
        self.crawler = crawler

    @classmethod
    def from_crawler(cls, crawler):
        return cls(crawler)

    def process_response(self, request, response, spider=None):
        value = response.headers.get("Retry-After", b"").decode("latin-1").strip()
        if response.status in (429, 503) and value.isdigit():
            slot = self.crawler.engine.downloader.slots.get(request.meta.get("download_slot"))
            if slot:
                slot.delay = max(slot.delay, min(int(value), 60))
        return response


def abort_request(request) -> bool:
    """Rendered crawl pages need text and links, not pictures or foreign scripts."""
    return request.resource_type in ("image", "media", "font") or is_foreign_service(host_of(request.url))


class TermSpider(Spider):
    name = "roozaneh"

    def __init__(self, job_id: int, opts: dict, proxy: str, **kwargs):
        super().__init__(**kwargs)
        self.job_id, self.opts, self.proxy = job_id, opts, proxy
        self.state_now = read_state()
        self.store = Store(gate=lambda: self.state_now["state"] == "shutdown", settings=opts)
        job = self.store.one("SELECT * FROM jobs WHERE id=?", (job_id,))
        self.term = Term(job["term"])
        self.tagger = Tagger()
        self.hints = HINTS if self.tagger.routes(self.term.phrase) else set()
        self.pages, self.deepest = job["pages"], job["max_depth"]
        self.hits = self.store.one("SELECT COUNT(*) FROM hits WHERE job_id=? AND kind<>'link'", (job_id,))[0]
        self.heap: list[tuple] = []
        self.seen: set[int] = set()
        self.parents: dict[str, str] = {}
        self.flying: dict[str, str] = {}
        self.outstanding: Counter = Counter()
        self.per_site: Counter = Counter()
        self.shapes: Counter = Counter()
        self.digests: Counter = Counter()
        self.skipped: Counter = Counter()
        self.checked_hosts: set[str] = set()
        self.katana_done: set[str] = set()
        self.buffer: list[dict] = []
        self.tail: list[list] = []      # [page id, links still to be written, checksum]
        self.seq = self.renders = self.beat = 0
        self.reason = ""
        self.live = paths.RUN / f"job-{job_id}.json"

    @classmethod
    def from_crawler(cls, crawler, *args, **kwargs):
        spider = super().from_crawler(crawler, *args, **kwargs)
        crawler.signals.connect(spider.on_idle, signal=signals.spider_idle)
        crawler.signals.connect(spider.on_headers, signal=signals.headers_received)
        return spider

    # --- queue ----------------------------------------------------------------
    def push(self, url: str, depth: int, priority: int, parent: str) -> None:
        self.seq += 1
        heapq.heappush(self.heap, (-priority, depth, self.seq, url, parent))

    def reopen(self) -> None:
        """Continue an earlier run: know what was opened, and use raised limits."""
        with self.store.write() as db:
            db.execute("UPDATE frontier SET state=0, note='' WHERE job_id=? AND ((state=5 AND depth<=?) OR (state=4 AND note=?))",
                       (self.job_id, self.opts["max_depth"], SITE_LIMIT))
        for row in self.store.rows("SELECT url, parent FROM frontier WHERE job_id=? AND state<>0", (self.job_id,)):
            self.seen.add(url_key(row["url"]))
            self.parents[row["url"]] = row["parent"]

    def absorb(self) -> None:
        """Take over waiting rows from the database (seeds, feeder, resume)."""
        for row in self.store.rows("SELECT url,depth,priority,parent FROM frontier WHERE job_id=? AND state=0 "
                                   "ORDER BY priority DESC, depth LIMIT 4000", (self.job_id,)):
            key = url_key(row["url"])
            if key not in self.seen or row["url"] not in self.parents:
                if key in self.seen and row["url"] not in self.flying:
                    continue
                self.seen.add(key)
                self.parents.setdefault(row["url"], row["parent"])
                self.push(row["url"], row["depth"], row["priority"], row["parent"])

    def refill(self) -> list[Request]:
        ready, parked = [], []
        if self.state_now["state"] != "shutdown":
            return ready        # the network is away: hold the queue, burn nothing
        room = self.opts["crawl_concurrency"] * 2 - len(self.flying)
        while room > 0 and self.heap and not self.reason and self.pages + len(self.flying) < self.opts["max_pages"]:
            item = heapq.heappop(self.heap)
            minus, depth, _, url, parent = item
            host = host_of(url)
            if self.store.is_deleted(host):
                self.buffer.append({"at": 0, "done": (url, 4, "حذف‌شده")})
                continue
            if self.per_site[host] >= self.opts["max_pages_per_site"] and -minus < HOT:
                self.skipped["site_limit"] += 1
                self.buffer.append({"at": 0, "done": (url, 4, SITE_LIMIT)})
                continue
            if self.outstanding[host] >= self.opts["per_host_concurrency"] * 2:
                parked.append(item)
                if len(parked) > 3000:
                    break
                continue
            ready.append(self.request(url, depth, parent, -minus))
            room -= 1
        for item in parked:
            heapq.heappush(self.heap, item)
        return ready

    def request(self, url: str, depth: int, parent: str, priority: int, render: bool = False) -> Request:
        host = host_of(url)
        self.outstanding[host] += 1
        self.flying[url] = host
        meta = {"entry": url, "hop": depth, "parent": parent, "rank": priority}
        if render:
            meta.update(playwright=True, playwright_page_goto_kwargs={"wait_until": "domcontentloaded"}, playwright_page_methods=[])
            from scrapy_playwright.page import PageMethod
            meta["playwright_page_methods"] = [PageMethod("wait_for_timeout", 3000)]
        return Request(url, callback=self.parse_page, errback=self.failed, dont_filter=True, priority=priority, meta=meta)

    def land(self, url: str) -> None:
        host = self.flying.pop(url, None)
        if host:
            self.outstanding[host] -= 1

    async def start(self):
        self.loop = task.LoopingCall(self.tick)
        while True:
            try:
                self.reopen()
                break
            except Locked:      # connectivity is being re-checked this very moment
                await asyncio.sleep(1)
                self.state_now = read_state()
        self.absorb()
        self.loop.start(1.0, now=False)
        for request in self.refill():
            yield request

    # --- every second ----------------------------------------------------------
    def tick(self) -> None:
        try:
            self.state_now = read_state()
            self.commit()
            self.write_tail()
            job = self.store.one("SELECT want, fed FROM jobs WHERE id=?", (self.job_id,))
            if self.state_now["state"] == "international":
                self.reason = "guard"
            elif job["want"] != "run":
                self.reason = self.reason or {"pause": "paused", "stop": "stopped"}[job["want"]]
            elif self.hits >= self.opts["stop_after_hits"]:
                self.reason = self.reason or "hits"
            elif self.pages >= self.opts["max_pages"] and not self.flying:
                self.reason = self.reason or "limit"
            if not self.reason:
                self.beat += 1
                if len(self.heap) < 200 or self.beat % 5 == 0:
                    self.absorb()       # seeds arrive while we crawl (Bertina, the feeder)
                for request in self.refill():
                    self.crawler.engine.crawl(request)
                if not (self.heap or self.flying or self.buffer) and job["fed"]:
                    self.reason = "exhausted"
            self.publish()
            if self.reason and not self.buffer and not self.tail:
                self.loop.stop()
                self.crawler.engine.close_spider(self, self.reason)
        except Exception:  # noqa: BLE001 - a hiccup (locked db) must not kill the crawl
            log.exception("tick")

    def on_idle(self) -> None:
        if not self.reason or self.buffer or self.tail:
            raise DontCloseSpider

    def publish(self) -> None:
        data = {"t": now_ms(), "pages": self.pages, "hits": self.hits, "queue": len(self.heap), "depth": self.deepest,
                "sites": len(self.per_site), "open": list(self.flying)[:4], "waiting": len(self.buffer) + len(self.tail),
                "skipped": dict(self.skipped), "reason": self.reason, "closed": bool(self.reason and not self.buffer and not self.tail)}
        temp = self.live.with_suffix(".tmp")
        temp.write_text(json.dumps(data, ensure_ascii=False))
        os.replace(temp, self.live)

    def commit(self) -> None:
        state = self.state_now
        if state["state"] == "international":
            self.buffer.clear()
            return
        if state["state"] != "shutdown":
            # offline: failures of this moment say nothing about the sites
            lost = [u for u in self.buffer if u["done"][1] == 3 and "again" in u]
            self.buffer = [u for u in self.buffer if u not in lost]
            for unit in lost:
                self.push(*unit["again"])
            return
        ready = [u for u in self.buffer if u["at"] <= state["confirmed_at"]]
        if not ready:
            return
        now = now_ms()
        try:
            with self.store.write() as db:
                for unit in ready:
                    self.record(db, unit, now)
                db.execute("UPDATE jobs SET pages=?, hits=(SELECT COUNT(*) FROM hits WHERE job_id=? AND kind<>'link'), max_depth=? WHERE id=?",
                           (self.pages, self.job_id, self.deepest, self.job_id))
        except Locked:
            return
        done = {id(u) for u in ready}
        self.buffer = [u for u in self.buffer if id(u) not in done]
        self.hits = self.store.one("SELECT hits FROM jobs WHERE id=?", (self.job_id,))[0]

    def write_tail(self) -> None:
        """The rest of a giant listing, one slice per second."""
        if self.state_now["state"] == "international":
            self.tail.clear()
        if not self.tail or self.state_now["state"] != "shutdown":
            return
        page_id, rows, digest = self.tail[0]
        try:
            with self.store.write() as db:
                if db.execute("SELECT 1 FROM pages WHERE id=?", (page_id,)).fetchone():
                    self.store.add_links(db, page_id, rows[:CHUNK], digest if len(rows) <= CHUNK else "")
                else:
                    rows = []       # you deleted it meanwhile
        except Locked:
            return
        self.tail[0][1] = rows[CHUNK:]
        if not self.tail[0][1]:
            self.tail.pop(0)

    def record(self, db, unit: dict, now: int) -> None:
        for host in unit.get("hosts", ()):
            self.store.add_site(db, host, "link", 2)
        if unit.get("doc"):
            doc = unit["doc"]
            page_id = self.store.save_page(db, doc)
            if page_id and len(doc["links"]) > CHUNK and not db.execute("SELECT text_hash FROM pages WHERE id=?", (page_id,)).fetchone()[0]:
                self.tail.append([page_id, doc["links"][CHUNK:], doc["hash"]])
        if unit.get("frontier"):
            self.store.add_frontier(db, self.job_id, unit["frontier"])
        if unit.get("below"):
            self.store.add_frontier(db, self.job_id, unit["below"], 5)
        url, code, note = unit["done"]
        db.execute("UPDATE frontier SET state=?, note=? WHERE job_id=? AND url=?", (code, note, self.job_id, url))
        if unit.get("check"):
            host, verdict, load, status, final = unit["check"]
            site_id = self.store.add_site(db, host, "link", 2)
            if site_id:
                self.store.save_check(db, site_id, verdict.status, verdict.reason, verdict.flags, load, status, final, via="crawl")
        if unit.get("recheck"):
            db.execute("UPDATE sites SET next_check_at=? WHERE host=? AND status<>'filtered'", (now, unit["recheck"]))
        if unit.get("hit"):
            hit = unit["hit"]
            if not self.store.is_deleted(hit["url"]):
                db.execute("INSERT OR IGNORE INTO hits (job_id,url,page_url,kind,depth,trail,found_at) VALUES (?,?,?,?,?,?,?)",
                           (self.job_id, hit["url"], hit["page"], hit["kind"], hit["depth"], json.dumps(hit["trail"], ensure_ascii=False), now))

    # --- responses --------------------------------------------------------------
    def on_headers(self, headers, body_length, request, spider) -> None:
        kind = headers.get("Content-Type", b"").decode("latin-1").lower()
        if kind and not any(k in kind for k in ("text/", "html", "xml", "json")):
            raise StopDownload(fail=False)      # a file: noted, never downloaded

    def failed(self, failure):
        request = failure.request
        url = request.meta["entry"]
        self.land(url)
        text = str(failure.value)
        again = (url, request.meta["hop"], request.meta["rank"], request.meta["parent"])
        if "roozaneh-closed" in text:
            self.push(*again)       # our own gateway was shut, the site was never asked
            return
        robots = failure.check(IgnoreRequest) is not None
        self.skipped["robots" if robots else "failed"] += 1
        unit = {"at": now_ms(), "done": (url, 4 if robots else 3, "robots.txt" if robots else text[:200]), "again": again}
        if not robots and request.meta["hop"] == 0:
            unit["recheck"] = host_of(url)      # only the full engine may call a site dead
        self.buffer.append(unit)
        yield from self.refill()

    async def parse_page(self, response):
        meta, url = response.meta, response.meta["entry"]
        self.land(url)
        rendered, depth, host = bool(meta.get("playwright")), meta["hop"], host_of(response.url) or host_of(url)
        kind = response.headers.get("Content-Type", b"").decode("latin-1")
        refused = response.headers.get("X-Roozaneh", b"").decode("latin-1")
        unit: dict = {"at": now_ms(), "done": (url, 2, "")}
        load = int(1000 * meta.get("download_latency", 0))
        again = (url, depth, meta["rank"], meta["parent"])
        if refused == "closed":
            self.push(*again)
            return
        if refused or "stop_download" in response.flags or (kind and not any(k in kind.lower() for k in ("text/", "html", "xml", "json"))):
            unit["done"] = (url, 3 if refused else 4, refused or f"فایل {kind.split(';')[0]}")
            unit["again"] = again
            if refused and depth == 0:
                unit["recheck"] = host_of(url)
            self.buffer.append(unit)
            for request in self.refill():
                yield request
            return

        html = response.text if hasattr(response, "encoding") else html_to_unicode(kind, response.body)[1]
        page = await asyncio.to_thread(parse, html, response.url, "download_maxsize" in response.flags)
        verdict = judge(response.status, html, page, response.url, kind or "text/html", rendered)
        if verdict.need_browser and not rendered and self.renders < 80 and response.status < 400:
            self.renders += 1
            yield self.request(url, depth, meta["parent"], meta["rank"], render=True)
            return
        if host not in self.checked_hosts and verdict.status == "working":
            self.checked_hosts.add(host)
            if load >= self.opts["slow_ms"]:
                verdict.flags.add("slow")
            unit["check"] = (host, verdict, load, response.status, response.url)
        elif depth == 0 and verdict.status != "working":
            unit["recheck"] = host      # a crawler can be turned away where a visitor is not
        self.pages += 1
        self.per_site[host] += 1
        self.deepest = max(self.deepest, depth)
        digest = page.fingerprint
        self.digests[(host, digest)] += 1
        if verdict.status != "working":
            unit["done"] = (url, 3, verdict.reason)
        elif self.digests[(host, digest)] > 3:
            unit["done"] = (url, 4, "محتوای تکراری")      # endless generators repeat themselves
        else:
            if rendered and len(page.links) < 3 and host not in self.katana_done and len(self.katana_done) < 8:
                self.katana_done.add(host)
                from .extract import Link, clean_url, link_kind
                servers = [r["server"] for r in self.state_now.get("resolvers", []) if r.get("alive")]
                ports = self.state_now.get("gateway", {})
                for found, _ in await tools.katana(response.url, f"http://127.0.0.1:{ports.get('katana')}", servers, seconds=60):
                    if clean_url(found) and all(found != k.url for k in page.links):
                        page.links.append(Link(clean_url(found), "", link_kind(found)))
            await asyncio.to_thread(self.digest_page, unit, page, html, response, depth, load, rendered)
        self.buffer.append(unit)
        for request in self.refill():
            yield request

    def digest_page(self, unit: dict, page, html: str, response, depth: int, load: int, rendered: bool) -> None:
        url = page.url
        heads = " \n ".join(page.headings)
        links = [(k.url, normalize(k.anchor), path_text(k.url), k.kind) for k in page.links]
        unit["doc"] = {
            "url": url, "title": page.title or (page.headings[0] if page.headings else ""), "status": response.status,
            "content_type": response.headers.get("Content-Type", b"").decode("latin-1").split(";")[0], "load_ms": load,
            "bytes": len(response.body), "depth": depth, "hash": page.digest, "truncated": page.truncated,
            "via": "browser" if rendered else "scrapy", "fetched_at": unit["at"],
            "title_n": normalize(page.title), "headings_n": normalize(heads), "body_n": normalize(page.text),
            "joined": joined(f"{page.title} {heads} {page.text}"), "path": path_text(url),
            "links": links,
            "tags": self.tagger.tag(page.title, heads, main_text(html) or page.text, f"{host_of(url)} {path_text(url)}"),
        }
        near = [k for k in links if self.term.near(k[1]) or self.term.near(k[2])]
        unit["hit"] = self.find(page, near, html, depth)
        self.follow(unit, page.url, near, links, depth)

    # --- the term ----------------------------------------------------------------
    def find(self, page, near: list[tuple], html: str, depth: int) -> dict | None:
        term, own = self.term, " ".join(tokens(page.own_text))
        title = " ".join(tokens(f"{page.title} {' '.join(page.headings)}"))
        path = " ".join(tokens(path_text(page.url.split("?")[0])))
        section = ""
        if term.in_words(path):
            kind = "url"
        elif term.in_words(title):
            kind = "title"
        elif term.in_words(own):
            kind = "text"
        elif any(kind == "file" and term.in_words(words(f"{anchor} {where}")) for _, anchor, where, kind in near):
            kind = "file"
        elif term.all_tokens(f"{title} {own}"):
            kind = "words"
        elif any(term.in_words(words(anchor)) for _, anchor, _, _ in near):
            kind = "link"       # only named here; the link itself is opened next
        else:
            return None
        if kind in ("title", "text"):
            section = section_of(html, term)
            kind = "section" if section and kind == "text" else kind
        trail, step = [page.url], self.parents.get(page.url) or self.parents.get(page.url.rstrip("/")) or ""
        while step and step not in trail and len(trail) < 14:
            trail.append(step)
            step = self.parents.get(step, "")
        return {"url": f"{page.url}#{section}" if section else page.url, "page": page.url, "kind": kind,
                "depth": depth, "trail": trail[::-1]}

    def follow(self, unit: dict, source: str, near: list[tuple], links: list[tuple], depth: int) -> None:
        """Rank the links: those naming the term first, then breadth-first."""
        here, rows, below, hosts, pushed = host_of(source), [], [], set(), 0
        if len(links) > LISTING:
            chosen = {k[0] for k in near}
            others = [k for k in links if k[0] not in chosen]
            self.skipped["listing"] += max(0, len(others) - LISTING)    # their names are indexed all the same
            links = near + others[:LISTING]
        for address, label, where, kind in links:
            if kind != "page":
                continue
            url = unwrap(address) if "?" in address else address
            host = host_of(url)
            if not host or is_foreign_service(host) or (self.store.real and is_reserved(host)):
                continue
            key = url_key(url)
            if key in self.seen:
                continue
            if is_trap(url):
                self.skipped["trap"] += 1
                continue
            anchor, path = words(label), words(where if url is address else path_text(url))
            tail = words(normalize(unquote(url.split("?")[0].rstrip("/").rsplit("/", 1)[-1])))
            if self.term.exact(tail) or self.term.exact(anchor) and len(anchor) < 60:
                priority = 1000
            elif self.term.in_words(f"{anchor} {path}"):
                priority = 800
            elif any(f" {t}" in f" {anchor} {path}" for t in self.term.tokens if len(t) > 2):
                priority = HOT
            else:
                priority = (300 if host == here else 160) - 12 * depth
                if self.hints & set(f"{anchor} {path}".split()):
                    priority += 80
            if host != here:
                hosts.add(host)
            if depth + 1 > self.opts["max_depth"]:
                self.skipped["depth_limit"] += 1
                self.seen.add(key)
                below.append((url, depth + 1, priority, source))
                continue
            if priority < HOT:
                shape = (host, url_shape(url))
                self.shapes[shape] += 1
                if self.shapes[shape] > 60:
                    self.skipped["same_shape"] += 1
                    continue
            self.seen.add(key)
            self.parents[url] = source
            rows.append((url, depth + 1, priority, source))
            if priority >= HOT or pushed < 3000:
                pushed += 1
                self.push(url, depth + 1, priority, source)
        unit["frontier"], unit["below"], unit["hosts"] = rows, below, sorted(hosts)[:3000]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--job", type=int, required=True)
    parser.add_argument("--proxy", required=True)
    args = parser.parse_args()
    opts = config.load()
    store = Store()
    job = store.one("SELECT params FROM jobs WHERE id=?", (args.job,))
    opts.update({k: v for k, v in json.loads(job["params"]).items() if k in config.DEFAULTS})
    # robots.txt requests carry no meta, so the proxy is set process-wide
    os.environ.update(http_proxy=args.proxy, https_proxy=args.proxy)
    for name in ("no_proxy", "NO_PROXY", "all_proxy", "ALL_PROXY"):
        os.environ.pop(name, None)
    handler = "scrapy_playwright.handler.ScrapyPlaywrightDownloadHandler"
    process = CrawlerProcess({
        "LOG_LEVEL": "WARNING", "LOG_FILE": str(paths.RUN / "spider.log"), "TELNETCONSOLE_ENABLED": False,
        "USER_AGENT": tools.AGENT, "ROBOTSTXT_OBEY": opts["obey_robots"], "ROBOTSTXT_USER_AGENT": "Roozaneh",
        "DEFAULT_REQUEST_HEADERS": {"Accept": "text/html,application/xhtml+xml,*/*;q=0.8", "Accept-Language": "fa-IR,fa;q=0.9,en;q=0.6"},
        "CONCURRENT_REQUESTS": opts["crawl_concurrency"], "CONCURRENT_REQUESTS_PER_DOMAIN": opts["per_host_concurrency"],
        "DOWNLOAD_DELAY": opts["crawl_delay"], "AUTOTHROTTLE_ENABLED": True, "AUTOTHROTTLE_START_DELAY": opts["crawl_delay"],
        "AUTOTHROTTLE_MAX_DELAY": 30, "AUTOTHROTTLE_TARGET_CONCURRENCY": opts["per_host_concurrency"],
        "DOWNLOAD_TIMEOUT": max(180, opts["probe_timeout_long"]), "DOWNLOAD_MAXSIZE": opts["max_html_mb"] << 20, "DOWNLOAD_WARNSIZE": 0,
        "RETRY_TIMES": 1, "HTTPERROR_ALLOW_ALL": True, "TWISTED_DNS_RESOLVER": "roozaneh.spider.NoLocalDns",
        "DOWNLOADER_MIDDLEWARES": {"roozaneh.spider.RetryAfter": 545},
        "DOWNLOAD_HANDLERS": {"http": handler, "https": handler},
        "PLAYWRIGHT_LAUNCH_OPTIONS": {"executable_path": paths.chromium(), "proxy": {"server": args.proxy}, "args": ARGS},
        "PLAYWRIGHT_CONTEXTS": {"default": {"ignore_https_errors": True, "service_workers": "block", "accept_downloads": False, "locale": "fa-IR"}},
        "PLAYWRIGHT_ABORT_REQUEST": "roozaneh.spider.abort_request",
        "PLAYWRIGHT_DEFAULT_NAVIGATION_TIMEOUT": 60_000,
    })
    process.crawl(TermSpider, job_id=args.job, opts=opts, proxy=args.proxy)
    began = time.time()
    process.start()
    log.warning("job %s ended after %.0fs", args.job, time.time() - began)


if __name__ == "__main__":
    main()

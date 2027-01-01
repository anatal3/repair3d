"""Verification with full retries, and deep search with a persistent, resumable queue."""
from __future__ import annotations

import re
import threading
import time
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from urllib.parse import parse_qsl, quote, unquote, urlsplit
from urllib.robotparser import RobotFileParser

from classify import Fetch, Verdict, classify
from config import BERTINA, canonical, host_of, is_filter_ip, normalize
from extract import Page, parse
from gate import GateClosed
from net import is_file_url

RANK = {"noanswer": 0, "unknown": 1, "filtered": 2, "working": 3}


def variants(url: str) -> list[str]:
    """http/https × with/without www, for the same path the site is listed with."""
    p = urlsplit(url)
    bare = (p.hostname or "").removeprefix("www.")
    port = f":{p.port}" if p.port else ""
    hosts = [p.hostname, bare if p.hostname != bare else "www." + bare]
    schemes = [p.scheme, "http" if p.scheme == "https" else "https"]
    return [f"{s}://{h}{port}{p.path or '/'}{'?' + p.query if p.query else ''}" for s in schemes for h in hosts]


class Engine:
    def __init__(self, store, net, gate, tagger):
        self.store, self.net, self.gate, self.tagger = store, net, gate, tagger
        self.robots: dict[str, RobotFileParser | None] = {}
        self.stop = threading.Event()
        self.active: int | None = None
        self.bertina_url = f"https://{BERTINA}/search?q={{q}}"

    # ------------------------------------------------------------------ verification
    def look(self, f: Fetch, asked: str) -> tuple[Verdict, Page | None]:
        page = parse(f.html, f.url, f.content_type or "text/html") if f.html else None
        return classify(f, page, self.store.settings()["slow_seconds"], asked), page

    def verify(self, host: str) -> dict:
        """Working as soon as any way opens it; Unreachable only when every way stayed silent."""
        self.gate.require()
        s, st = self.store.site(host), self.store.settings()
        if not s:
            raise ValueError("unknown site")
        seed = self.store.one("SELECT url FROM seeds WHERE host=? LIMIT 1", (host,))
        urls = variants(s["url"]) + ([seed["url"]] if seed else [])
        attempts, best = [], None

        def consider(f: Fetch, url: str):
            nonlocal best
            v, page = self.look(f, host)
            attempts.append({"url": url, "tool": f.tool, "ip": f.ip, "http": f.status, "seconds": round(f.seconds, 2), "result": v.status, "reason": v.reason})
            if best is None or (RANK[v.status], not v.needs_js) > (RANK[best[0].status], not best[0].needs_js):
                best = (v, f, page)
            return v.status == "working" and not v.needs_js

        rounds = int(st["rounds"])
        for n in range(rounds):
            timeout = float(st["timeout"]) if n == rounds - 1 else min(25.0, float(st["timeout"]))
            resolved = False
            opened = False
            for url in urls:
                ips, _ = self.net.dns.lookup(urlsplit(url).hostname, fresh=n > 0)
                resolved = resolved or bool(ips)
                if consider(self.net.fetch(url, timeout), url):
                    opened = True
                    break
            if opened:
                break
            if resolved and best[0].status == "noanswer":
                # A second, independent HTTP/TLS implementation before giving up on this round.
                if any(consider(f, u) for u, f in self.net.pd_httpx(urls[:4], int(timeout)).items()):
                    break
            if best[0].status != "noanswer":
                break
        v, f, page = best
        challenge = "challenge" in v.flags
        if (v.needs_js or v.status in ("unknown", "noanswer")) and not challenge and any(a["ip"] and not is_filter_ip(a["ip"]) for a in attempts):
            r = self.net.browser.render(f.url or urls[0], float(st["timeout"]))
            if consider(r, r.url):
                v, f, page = best
        v, f, page = best
        flags = [x for x in v.flags if x != "challenge"]
        if v.status == "noanswer":
            # Make sure it is the site that is silent, not our own line.
            if time.time() - self.gate.checked > 15:
                self.gate.check()
            status = "unreachable"
            reason = f"پس از {len(attempts)} تلاش پاسخی نیامد: {v.reason}"
        else:
            status, reason = v.status, v.reason
        self.gate.require()
        if status == "working" and page and "incomplete" not in flags and self.broken_assets(f.url, page):
            flags.append("incomplete")
        fails = s["fails"] + 1
        again = {"working": 86400, "unknown": 21600, "filtered": 43200}.get(status, min(43200, st["recheck_minutes"] * 60 * 2 ** min(fails - 1, 7)))
        ms = int(f.seconds * 1000) if f.status else None
        self.store.finish_check(host, status, reason, flags, ms, attempts, time.time() + again)
        if status == "working" and page and not f.is_file:
            self.index(f, page)
        return {"host": host, "status": status, "reason": reason, "flags": flags, "loadMs": ms, "attempts": attempts}

    def broken_assets(self, base: str, page: Page) -> bool:
        own = [a for a in dict.fromkeys(page.assets) if host_of(a) == host_of(base)][:3]
        return any(r.error or r.status >= 400 for r in (self.net.fetch(a, 15) for a in own))

    def verify_batch(self, hosts: list[str]) -> list[str]:
        """Fast triage with dnsx + ProjectDiscovery httpx. Only successes are recorded; the rest get the full retries."""
        found = self.net.dnsx(hosts)
        urls = {self.store.site(h)["url"]: h for h in hosts if any(not is_filter_ip(i) for i in found.get(h, []))}
        done = set()
        for url, f in self.net.pd_httpx(list(urls)).items():
            host = urls.get(url)
            v, page = self.look(f, host or "")
            if host and v.status == "working" and not v.needs_js and page and host_of(f.url) == host:
                self.gate.require()
                self.store.finish_check(host, "working", v.reason, v.flags, int(f.seconds * 1000),
                                        [{"url": url, "tool": f.tool, "ip": f.ip, "http": f.status, "seconds": round(f.seconds, 2), "result": "working", "reason": v.reason}], time.time() + 86400)
                self.index(f, page)
                done.add(host)
        return [h for h in hosts if h not in done]

    # ------------------------------------------------------------------ indexing
    def index(self, f: Fetch, page: Page) -> int:
        """Save every word and link of the page, tag it, and add newly seen sites to the database."""
        self.gate.require()
        main = ""
        if len(f.html) > 2000:
            try:
                import trafilatura
                main = trafilatura.extract(f.html, include_comments=False, favor_recall=True) or ""
            except Exception:  # noqa: BLE001 - tagging falls back to the full text
                main = ""
        tags = self.tagger.tags(page.title, " . ".join(dict.fromkeys(s[1] for s in page.sections if s[1]))[:5000], main if len(main) > 200 else page.text)
        pid = self.store.save_page(f.url, page.title, page.sections, page.links, tags, int(f.seconds * 1000))
        seen = {host_of(f.url)}
        for url, _ in page.links:
            h = host_of(url)
            if h in seen:
                continue
            seen.add(h)
            verdict = self.net.policy.check(url)[0]
            if verdict == "ok":
                self.store.add_site(url, "discovered", trusted=False, rank=40)
            elif verdict == "iran-ip-only":
                self.store.run("INSERT OR IGNORE INTO candidates(host,url) VALUES(?,?)", (h, url))
        return pid

    def promote_candidates(self, n: int = 40):
        """A new non-.ir host joins the database only if our resolvers give it an Iranian address."""
        for r in self.store.rows("SELECT host,url FROM candidates WHERE tried_at IS NULL LIMIT ?", (n,)):
            ips, _ = self.net.dns.lookup(r["host"])
            self.gate.require()
            if any(i in self.gate.iran for i in ips):
                self.store.add_site(r["url"], "discovered", trusted=False, rank=40)
            self.store.run("UPDATE candidates SET tried_at=? WHERE host=?", (time.time(), r["host"]))

    def robots_ok(self, url: str) -> bool:
        p = urlsplit(url)
        origin = f"{p.scheme}://{p.netloc}"
        if origin not in self.robots:
            f = self.net.fetch(origin + "/robots.txt", 15, files=True)
            rp = None
            if f.status == 200 and "html" not in f.content_type:
                rp = RobotFileParser()
                rp.parse(f.body.decode("utf-8", "replace").splitlines())
                self.net.pacer.extra[host_of(url)] = min(float(rp.crawl_delay("Jostar") or 0), 30)
            self.robots[origin] = rp
        rp = self.robots[origin]
        return rp is None or rp.can_fetch("Jostar", url)

    # ------------------------------------------------------------------ deep search
    def start_search(self, query: str) -> int:
        self.gate.require()
        st, term = self.store.settings(), normalize(query)
        old = self.store.one("SELECT id FROM jobs WHERE query=? AND status IN('queued','running','paused','waiting','found','limit','stopped') ORDER BY id DESC LIMIT 1", (query,))
        if old:
            self.extend(old["id"])
            self.store.run("UPDATE jobs SET status='queued' WHERE id=?", (old["id"],))
            return old["id"]
        now = time.time()
        job = self.store.run("INSERT INTO jobs(query,status,target,depth,max_pages,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
                             (query, "queued", self.count_found(query) + st["stop_after"], st["depth"], st["max_pages"], now, now)).lastrowid
        items = []
        # 1) the database: known links and site names that carry the term
        for r in self.store.results(query, 200):
            if r["kind"] == "link" and not is_file_url(r["url"]):
                items.append((r["url"], host_of(r["url"]), 1, 0, "page"))
        like = "%" + re.sub(r"[%_]", "", term) + "%"
        for r in self.store.rows("SELECT url,host FROM sites WHERE (host LIKE ? OR title LIKE ?) AND status<>'filtered' ORDER BY rank LIMIT 100", (like, like)):
            items.append((r["url"], r["host"], 0, 3, "page"))
        # 2) Bertina
        items.append((canonical(self.bertina_url.format(q=quote(query))), host_of(self.bertina_url), 0, 1, "bertina"))
        # 3) initial links: curated directories and mirrors, then sites already verified
        items += [(r["url"], r["host"], 0, 10, "page") for r in self.store.rows("SELECT url,host FROM seeds")]
        items += [(r["url"], r["host"], 0, 12, "page") for r in self.store.rows("SELECT url,host FROM sites WHERE status='working' ORDER BY rank,id LIMIT 5000")]
        self.store.push(job, items)
        return job

    def extend(self, job_id: int):
        """Continuing a finished search means: look for more than it already has."""
        st = self.store.settings()
        self.store.run("UPDATE jobs SET target=found+? WHERE id=? AND found>=target", (st["stop_after"], job_id))
        self.store.run("UPDATE jobs SET max_pages=max_pages+? WHERE id=? AND status='limit'", (st["max_pages"], job_id))

    def top_up(self, job) -> bool:
        """When the queue runs dry, continue with the not-yet-verified part of the database."""
        rows = self.store.rows("""SELECT id,url,host FROM sites WHERE status IN('unverified','unknown','unreachable') AND id>? ORDER BY id LIMIT 300""", (job["seed_cursor"],))
        if not rows:
            return False
        self.store.push(job["id"], [(r["url"], r["host"], 0, 40, "page") for r in rows])
        self.store.run("UPDATE jobs SET seed_cursor=? WHERE id=?", (rows[-1]["id"], job["id"]))
        return True

    def bump(self, job: int, field: str, n: int = 1):
        self.store.run(f"UPDATE jobs SET {field}={field}+?, updated_at=? WHERE id=?", (n, time.time(), job))

    def count_found(self, query: str) -> int:
        q = self.store.fts_query(query)
        if not q:
            return 0
        return self.store.one("""SELECT count(DISTINCT p.id) n FROM sections_fts JOIN sections s ON s.id=sections_fts.rowid JOIN pages p ON p.id=s.page_id
          WHERE sections_fts MATCH ? AND NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND o.host=p.host)""", (q[0],))["n"]

    def run_job(self, job_id: int) -> str:
        """Runs until found, exhausted, limited, paused or the gate closes. Everything needed to resume is in SQLite."""
        st = self.store.settings()
        self.store.run("UPDATE frontier SET state=0 WHERE job_id=? AND state=1", (job_id,))
        self.store.run("UPDATE jobs SET status='running' WHERE id=? AND status IN('queued','waiting')", (job_id,))
        self.active = job_id
        running: dict = {}
        end = ""
        pool = ThreadPoolExecutor(int(st["concurrency"]), thread_name_prefix="crawl")
        try:
            while not end:
                job = self.store.one("SELECT * FROM jobs WHERE id=?", (job_id,))
                if self.stop.is_set():
                    end = "queued"
                elif job["status"] != "running":
                    end = job["status"]
                elif not self.gate.open():
                    end = "waiting"
                elif job["fetched"] + len(running) >= job["max_pages"]:
                    end = "limit" if not running else ""
                else:
                    found = self.count_found(job["query"])
                    self.store.run("UPDATE jobs SET found=?, updated_at=? WHERE id=?", (found, time.time(), job_id))
                    if found >= job["target"]:
                        end = "found"
                        break
                    while len(running) < int(st["concurrency"]):
                        row = self.store.pop(job_id, {h for _, h in running.values()})
                        if not row:
                            if not running and not self.top_up(job):
                                end = "done"
                            break
                        running[pool.submit(self.process, job, row, st)] = (row["id"], row["host"])
                if running:
                    done, _ = wait(running, timeout=1, return_when=FIRST_COMPLETED)
                    for fut in done:
                        rid, _ = running.pop(fut)
                        err = fut.exception()
                        # An interrupted page goes back to the queue; a failing one is counted and never stops the job.
                        self.store.run("UPDATE frontier SET state=? WHERE id=?", (0 if isinstance(err, GateClosed) else 2, rid))
                        if err and not isinstance(err, GateClosed):
                            self.bump(job_id, "failed")
                            self.store.run("UPDATE jobs SET note=? WHERE id=?", (f"{type(err).__name__}: {str(err)[:150]}", job_id))
        finally:
            pool.shutdown(wait=True)
            for fut, (rid, _) in running.items():
                self.store.run("UPDATE frontier SET state=? WHERE id=?", (0 if fut.exception() else 2, rid))
            self.active = None
        found = self.count_found(self.store.one("SELECT query FROM jobs WHERE id=?", (job_id,))["query"])
        self.store.run("UPDATE jobs SET status=?, found=?, updated_at=? WHERE id=? AND status IN('running',?)", (end, found, time.time(), job_id, end))
        return end

    def process(self, job, row, st):
        url, term = row["url"], normalize(job["query"])
        if row["kind"] == "bertina":
            return self.bertina(job, row, st)
        known = self.store.one("SELECT id,url FROM pages WHERE url=? AND fetched_at>?", (url, time.time() - st["reuse_days"] * 86400))
        if known:
            links = [(r["url"], r["text"]) for r in self.store.rows("SELECT url,text FROM links WHERE page_id=?", (known["id"],))]
            self.bump(job["id"], "reused")
        else:
            if st["respect_robots"] and not self.robots_ok(url):
                return self.bump(job["id"], "robots")
            f = self.net.fetch(url, float(st["timeout"]))
            v, page = self.look(f, row["host"])
            if v.needs_js and "challenge" not in v.flags:
                r = self.net.browser.render(f.url, float(st["timeout"]))
                rv, rp = self.look(r, row["host"])
                if rv.status == "working":
                    f, v, page = r, rv, rp
            self.gate.require()
            if v.status != "working" or not page:
                self.bump(job["id"], "failed")
                if v.status != "working" and row["depth"] == 0:
                    # One quick miss proves nothing: hand the site to the full verifier instead of judging it here.
                    self.store.run("UPDATE sites SET next_check=? WHERE host=? AND status='unverified'", (time.time(), row["host"]))
                return None
            self.index(f, page)
            self.bump(job["id"], "fetched")
            site = self.store.site(host_of(f.url))
            if site and site["status"] != "working":
                self.store.finish_check(site["host"], "working", v.reason, v.flags, int(f.seconds * 1000), [{"url": url, "tool": f.tool, "ip": f.ip, "http": f.status, "result": "working", "reason": "crawl"}], time.time() + 86400)
            if f.url != url:
                self.store.run("INSERT OR IGNORE INTO frontier(job_id,url,host,depth,priority,state) VALUES(?,?,?,?,0,2)", (job["id"], f.url, host_of(f.url), row["depth"]))
            url, links = f.url, list(page.links)
            if row["depth"] == 0 and page.scripts and len(links) < 5:
                # Links that only exist after scripts have run.
                _, rp = self.look(self.net.browser.render(url, float(st["timeout"])), row["host"])
                links += [x for x in (rp.links if rp else []) if x[0] not in dict(links)]
        if self.store.duplicates(url) <= 3:
            self.expand(job, row["depth"], url, links, term, st)

    def expand(self, job, depth: int, url: str, links, term: str, st):
        here, words, items = host_of(url), term.split(), []
        room = st["per_host_pages"] - self.store.one("SELECT count(*) n FROM frontier WHERE job_id=? AND host=?", (job["id"], here))["n"]
        for link, text in links:
            host = host_of(link)
            if is_file_url(link) or trap(link) or self.net.policy.check(link)[0] == "no":
                continue
            label = normalize(f"{text} " + re.sub(r"[^\w]+|_", " ", unquote(urlsplit(link).path + " " + urlsplit(link).query)))
            hit = all(w in label for w in words)
            if depth + 1 > job["depth"] + (1 if hit else 0):
                continue
            if host == here:
                if not hit and room <= 0:
                    continue
                room -= 1
                items.append((link, host, depth + 1, 0 if hit else 15 + 5 * (depth + 1), "page"))
            else:
                items.append((link, host, depth + 1, 2 if hit else 45 + depth, "page"))
        if items:
            self.store.push(job["id"], items)

    def bertina(self, job, row, st):
        """Bertina is only a source of links: its own page echoes the query, so it is never indexed or counted as a result."""
        home = host_of(self.bertina_url)

        def theirs(u):
            return host_of(u) == home or host_of(u).endswith("bertina.ir")

        def outside(page):
            out = []
            for u, _ in page.links if page else []:
                inner = next((canonical(v) for _, v in parse_qsl(urlsplit(u).query) if v.startswith(("http://", "https://"))), "") if theirs(u) else u
                if inner and not theirs(inner) and self.net.policy.check(inner)[0] != "no":
                    out.append(inner)
            return list(dict.fromkeys(out))
        f = self.net.fetch(row["url"], float(st["timeout"]))
        page = self.look(f, home)[1]
        urls = outside(page)
        if not urls:
            r = self.net.browser.render(row["url"], float(st["timeout"]))
            page = self.look(r, home)[1] or page
            urls = outside(page)
        self.gate.require()
        for u in urls:
            self.store.add_site(u, "bertina", trusted=False, rank=15) if self.net.policy.check(u)[0] == "ok" else None
        items = [(u, host_of(u), 0, 1, "page") for u in urls if not is_file_url(u)]
        if page and row["depth"] < 4:
            items += [(u, home, row["depth"] + 1, 4, "bertina") for u, _ in page.links
                      if host_of(u) == home and urlsplit(u).path == "/search" and dict(parse_qsl(urlsplit(u).query)).get("q") == job["query"]]
        self.store.push(job["id"], items)
        note = f"برتینا: {len(urls)} پیوند" if urls else f"برتینا نتیجه‌ای نداد ({f.error or 'HTTP ' + str(f.status)})"
        self.store.run("UPDATE jobs SET note=? WHERE id=?", (note, job["id"]))


def trap(url: str) -> bool:
    """Addresses typical of endless loops."""
    p = urlsplit(url)
    segments = [s for s in p.path.split("/") if s]
    return len(url) > 600 or len(segments) > 25 or any(segments.count(s) > 3 for s in set(segments)) or len(parse_qsl(p.query)) > 8

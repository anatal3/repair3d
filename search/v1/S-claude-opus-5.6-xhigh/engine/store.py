"""SQLite storage: sites, pages, FTS5 sections, links, history, tags, overrides, crawl queue."""
from __future__ import annotations

import hashlib
import json
import re
import sqlite3
import threading
import time
from pathlib import Path
from urllib.parse import unquote, urlsplit

from config import DEFAULTS, LIMITS, canonical, clean_resolvers, host_of, joined_forms, normalize, registrable, url_words

SCHEMA = """
CREATE TABLE IF NOT EXISTS sites(
 id INTEGER PRIMARY KEY, host TEXT NOT NULL UNIQUE, domain TEXT NOT NULL, url TEXT NOT NULL, title TEXT,
 status TEXT NOT NULL DEFAULT 'unverified', reason TEXT, flags TEXT NOT NULL DEFAULT '', load_ms INTEGER,
 checked_at REAL, next_check REAL, fails INTEGER NOT NULL DEFAULT 0, source TEXT NOT NULL,
 trusted INTEGER NOT NULL DEFAULT 1, rank INTEGER NOT NULL DEFAULT 50, added_at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS sites_domain ON sites(domain);
CREATE INDEX IF NOT EXISTS sites_status ON sites(status, rank, id);
CREATE INDEX IF NOT EXISTS sites_next ON sites(next_check) WHERE next_check IS NOT NULL;
CREATE TABLE IF NOT EXISTS seeds(url TEXT PRIMARY KEY, host TEXT NOT NULL, source TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS candidates(host TEXT PRIMARY KEY, url TEXT NOT NULL, tried_at REAL);
CREATE TABLE IF NOT EXISTS pages(
 id INTEGER PRIMARY KEY, url TEXT NOT NULL UNIQUE, host TEXT NOT NULL, title TEXT, content_hash TEXT,
 fetched_at REAL NOT NULL, load_ms INTEGER);
CREATE INDEX IF NOT EXISTS pages_host ON pages(host);
CREATE TABLE IF NOT EXISTS sections(
 id INTEGER PRIMARY KEY, page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
 anchor TEXT, heading TEXT, text TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS sections_page ON sections(page_id);
CREATE VIRTUAL TABLE IF NOT EXISTS sections_fts USING fts5(title, heading, body, url, joined, tokenize='unicode61 remove_diacritics 0');
CREATE TABLE IF NOT EXISTS links(
 id INTEGER PRIMARY KEY, page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE, url TEXT NOT NULL, text TEXT);
CREATE INDEX IF NOT EXISTS links_page ON links(page_id);
CREATE VIRTUAL TABLE IF NOT EXISTS links_fts USING fts5(text, url, tokenize='unicode61 remove_diacritics 0');
CREATE TABLE IF NOT EXISTS check_history(
 id INTEGER PRIMARY KEY, host TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL, load_ms INTEGER,
 attempts TEXT NOT NULL, at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS history_host ON check_history(host, at);
CREATE TABLE IF NOT EXISTS tags(page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE, host TEXT NOT NULL,
 tag TEXT NOT NULL, score REAL NOT NULL, PRIMARY KEY(page_id, tag));
CREATE INDEX IF NOT EXISTS tags_host ON tags(host);
CREATE TABLE IF NOT EXISTS user_overrides(
 id INTEGER PRIMARY KEY, action TEXT NOT NULL, host TEXT NOT NULL, url TEXT NOT NULL DEFAULT '', tag TEXT NOT NULL DEFAULT '',
 at REAL NOT NULL, UNIQUE(action, host, url, tag));
CREATE TABLE IF NOT EXISTS jobs(
 id INTEGER PRIMARY KEY, query TEXT NOT NULL, status TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', fetched INTEGER NOT NULL DEFAULT 0,
 reused INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, robots INTEGER NOT NULL DEFAULT 0, found INTEGER NOT NULL DEFAULT 0,
 seed_cursor INTEGER NOT NULL DEFAULT 0, target INTEGER NOT NULL DEFAULT 10, depth INTEGER NOT NULL, max_pages INTEGER NOT NULL, created_at REAL NOT NULL, updated_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS frontier(
 id INTEGER PRIMARY KEY, job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, url TEXT NOT NULL, host TEXT NOT NULL,
 depth INTEGER NOT NULL, priority INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'page', state INTEGER NOT NULL DEFAULT 0, UNIQUE(job_id, url));
CREATE INDEX IF NOT EXISTS frontier_next ON frontier(job_id, state, priority, id);
CREATE INDEX IF NOT EXISTS frontier_host ON frontier(job_id, host, state);
CREATE TABLE IF NOT EXISTS connections(
 kind TEXT NOT NULL, tool TEXT NOT NULL, target TEXT NOT NULL, address TEXT NOT NULL, outcome TEXT NOT NULL,
 count INTEGER NOT NULL, first_at REAL NOT NULL, last_at REAL NOT NULL, PRIMARY KEY(kind, tool, target, address, outcome));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT NOT NULL);
"""
NOT_DELETED = "NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND o.host={0})"


class Store:
    def __init__(self, path: str | Path):
        self.path = str(path)
        Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.lock = threading.RLock()
        self.db = self._open()
        self.db.executescript("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;" + SCHEMA)
        self.local = threading.local()
        self.recording = lambda: True          # replaced by the app: nothing is written while the gate is closed
        self.memory_log: dict[tuple, list] = {}

    def _open(self) -> sqlite3.Connection:
        c = sqlite3.connect(self.path, timeout=60, check_same_thread=False, isolation_level=None)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys=ON")
        return c

    def rows(self, sql: str, args=()) -> list[sqlite3.Row]:
        if not hasattr(self.local, "c"):
            self.local.c = self._open()
        return self.local.c.execute(sql, args).fetchall()

    def one(self, sql: str, args=()):
        r = self.rows(sql, args)
        return r[0] if r else None

    def run(self, sql: str, args=()) -> sqlite3.Cursor:
        with self.lock:
            return self.db.execute(sql, args)

    class _Tx:
        def __init__(self, s): self.s = s
        def __enter__(self):
            self.s.lock.acquire(); self.s.db.execute("BEGIN IMMEDIATE"); return self.s.db
        def __exit__(self, et, *_):
            try: self.s.db.execute("ROLLBACK" if et else "COMMIT")
            finally: self.s.lock.release()

    def tx(self): return Store._Tx(self)

    # --- settings -------------------------------------------------------
    def settings(self) -> dict:
        out = dict(DEFAULTS)
        for r in self.rows("SELECT key,value FROM settings"):
            if r["key"] in out:
                out[r["key"]] = type(DEFAULTS[r["key"]])(float(r["value"])) if r["key"] != "resolvers" else r["value"]
        return out

    def save_settings(self, values: dict) -> dict:
        for key, value in values.items():
            if key == "resolvers":
                value = ",".join(clean_resolvers(str(value)))
            elif key in LIMITS:
                lo, hi = LIMITS[key]
                value = min(hi, max(lo, float(value)))
            else:
                continue
            self.run("INSERT OR REPLACE INTO settings VALUES(?,?)", (key, str(value)))
        return self.settings()

    # --- sites ----------------------------------------------------------
    def is_deleted(self, host: str) -> bool:
        return bool(self.one("SELECT 1 FROM user_overrides WHERE action='delete' AND host=?", (host,)))

    def is_trusted(self, host: str) -> bool:
        return bool(self.one("SELECT 1 FROM sites WHERE trusted=1 AND (host=? OR domain=?) LIMIT 1", (host, registrable(host))))

    def add_site(self, url: str, source: str, trusted: bool = True, rank: int = 50, title: str | None = None) -> str:
        url = canonical(url)
        host = host_of(url)
        if not host or self.is_deleted(host):
            return ""
        root = "{0.scheme}://{0.netloc}/".format(urlsplit(url))
        self.run("""INSERT INTO sites(host,domain,url,title,source,trusted,rank,added_at) VALUES(?,?,?,?,?,?,?,?)
          ON CONFLICT(host) DO UPDATE SET trusted=max(trusted,excluded.trusted), rank=min(rank,excluded.rank)""",
                 (host, registrable(host), root, title, source, int(trusted), rank, time.time()))
        if urlsplit(url).path not in ("", "/") and trusted:
            self.run("INSERT OR IGNORE INTO seeds VALUES(?,?,?)", (url, host, source))
        return host

    def site(self, host: str):
        return self.one("SELECT * FROM sites WHERE host=?", (host,))

    def manual_working(self, host: str) -> bool:
        return bool(self.one("SELECT 1 FROM user_overrides WHERE action='working' AND host=?", (host,)))

    def finish_check(self, host: str, status: str, reason: str, flags: list[str], load_ms: int | None, attempts: list, next_check: float | None):
        """Every check is kept in history; a manual 'working' mark always wins for the shown status."""
        now = time.time()
        shown, why = (("working", "تأیید دستی شما؛ آخرین نتیجهٔ موتور: " + reason) if self.manual_working(host) else (status, reason))
        with self.tx() as db:
            db.execute("INSERT INTO check_history(host,status,reason,load_ms,attempts,at) VALUES(?,?,?,?,?,?)",
                       (host, status, reason, load_ms, json.dumps(attempts, ensure_ascii=False), now))
            db.execute("""UPDATE sites SET status=?,reason=?,flags=?,load_ms=?,checked_at=?,next_check=?,
              fails=CASE WHEN ?='working' THEN 0 ELSE fails+1 END WHERE host=?""",
                       (shown, why, ",".join(flags), load_ms, now, next_check, status, host))

    def override(self, action: str, host: str, url: str = "", tag: str = ""):
        if action not in ("delete", "working", "wrong-tag") or not host or (action == "wrong-tag" and not tag):
            raise ValueError("invalid override")
        self.run("INSERT OR IGNORE INTO user_overrides(action,host,url,tag,at) VALUES(?,?,?,?,?)", (action, host, url, tag, time.time()))
        if action == "delete":
            self.run("UPDATE frontier SET state=2 WHERE host=? AND state=0", (host,))
        if action == "working":
            self.run("UPDATE sites SET status='working', reason='تأیید دستی شما' WHERE host=?", (host,))

    # --- pages ----------------------------------------------------------
    def save_page(self, url: str, title: str, sections: list[tuple], links: list[tuple[str, str]], tags: list[tuple[str, float]], load_ms: int | None) -> int:
        host, words, ntitle = host_of(url), url_words(url), normalize(title)
        digest = hashlib.sha1("\n".join(s[2] for s in sections).encode()).hexdigest()
        with self.tx() as db:
            old = db.execute("SELECT id FROM pages WHERE url=?", (url,)).fetchone()
            if old:
                pid = old["id"]
                db.execute("DELETE FROM sections_fts WHERE rowid IN(SELECT id FROM sections WHERE page_id=?)", (pid,))
                db.execute("DELETE FROM links_fts WHERE rowid IN(SELECT id FROM links WHERE page_id=?)", (pid,))
                for t in ("sections", "links", "tags"):
                    db.execute(f"DELETE FROM {t} WHERE page_id=?", (pid,))
                db.execute("UPDATE pages SET title=?,content_hash=?,fetched_at=?,load_ms=? WHERE id=?", (title, digest, time.time(), load_ms, pid))
            else:
                pid = db.execute("INSERT INTO pages(url,host,title,content_hash,fetched_at,load_ms) VALUES(?,?,?,?,?,?)",
                                 (url, host, title, digest, time.time(), load_ms)).lastrowid
            for n, (anchor, heading, text) in enumerate(sections or [("", "", "")]):
                sid = db.execute("INSERT INTO sections(page_id,anchor,heading,text) VALUES(?,?,?,?)", (pid, anchor, heading, text)).lastrowid
                first = n == 0
                db.execute("INSERT INTO sections_fts(rowid,title,heading,body,url,joined) VALUES(?,?,?,?,?,?)",
                           (sid, ntitle if first else "", normalize(heading), normalize(text), words if first else "", joined_forms(heading + " " + text)))
            for link, text in links:
                lid = db.execute("INSERT INTO links(page_id,url,text) VALUES(?,?,?)", (pid, link, text)).lastrowid
                db.execute("INSERT INTO links_fts(rowid,text,url) VALUES(?,?,?)", (lid, normalize(text), normalize(re.sub(r"[^\w]+|_", " ", unquote(urlsplit(link).path + " " + urlsplit(link).query)))))
            db.executemany("INSERT OR REPLACE INTO tags VALUES(?,?,?,?)", [(pid, host, t, s) for t, s in tags])
            if urlsplit(url).path in ("", "/"):
                db.execute("UPDATE sites SET title=? WHERE host=?", (title[:200], host))
        return pid

    def duplicates(self, url: str) -> int:
        """How many other pages of this host have identical content (endless calendars, sessions…)."""
        r = self.one("SELECT (SELECT count(*) FROM pages q WHERE q.host=p.host AND q.content_hash=p.content_hash AND q.id<>p.id) n FROM pages p WHERE url=?", (url,))
        return r["n"] if r else 0

    def site_tags(self, hosts: list[str], limit: int = 8) -> dict[str, list[str]]:
        out: dict[str, list[str]] = {h: [] for h in hosts}
        for h in out:
            out[h] = [r["tag"] for r in self.rows("""SELECT tag, sum(score) s FROM tags t WHERE host=? AND NOT EXISTS(
              SELECT 1 FROM user_overrides o WHERE o.action='wrong-tag' AND o.host=t.host AND o.tag=t.tag AND o.url='') GROUP BY tag ORDER BY s DESC LIMIT ?""", (h, limit))]
        return out

    def page_tags(self, page_id: int, limit: int = 8) -> list[str]:
        return [r["tag"] for r in self.rows("""SELECT t.tag FROM tags t JOIN pages p ON p.id=t.page_id WHERE t.page_id=? AND NOT EXISTS(
          SELECT 1 FROM user_overrides o WHERE o.action='wrong-tag' AND o.host=t.host AND o.tag=t.tag AND (o.url='' OR o.url=p.url)) ORDER BY t.score DESC LIMIT ?""", (page_id, limit))]

    # --- search ---------------------------------------------------------
    @staticmethod
    def fts_query(query: str) -> list[str]:
        """Exact phrase first, then all words on one section. The typed term is never changed or expanded."""
        words = re.findall(r"\w+", normalize(query).replace("_", " "))
        if not words:
            return []
        q = ['"' + " ".join(words) + '"*']
        if len(words) > 1:
            q[0] += ' OR joined:"' + "".join(words) + '"'
            q.append(" ".join(f'"{w}"' for w in words))
        return q

    def results(self, query: str, limit: int = 100) -> list[dict]:
        term = normalize(query)
        pages: dict[int, dict] = {}
        for exact, match in zip((True, False), self.fts_query(query)):
            if pages:
                break
            for r in self.rows(f"""SELECT s.anchor, s.heading, s.text, p.id pid, p.url, p.host, p.title, p.fetched_at, p.load_ms,
               bm25(sections_fts, 8, 6, 1, 10, 2) score, snippet(sections_fts, 2, '', '', '…', 30) snip
               FROM sections_fts JOIN sections s ON s.id=sections_fts.rowid JOIN pages p ON p.id=s.page_id
               WHERE sections_fts MATCH ? AND {NOT_DELETED.format('p.host')} ORDER BY score LIMIT 600""", (match,)):
                if r["pid"] in pages:
                    pages[r["pid"]]["more"] += 1
                    continue
                last = normalize(re.sub(r"[-_]+", " ", unquote(urlsplit(r["url"]).path.rstrip("/").rsplit("/", 1)[-1])))
                pages[r["pid"]] = {
                    "kind": "page", "pid": r["pid"], "url": r["url"], "exactUrl": r["url"] + ("#" + r["anchor"] if r["anchor"] else ""),
                    "title": r["title"] or r["url"], "host": r["host"], "heading": r["heading"] or "", "snippet": r["snip"] or r["text"][:220],
                    "fetchedAt": r["fetched_at"], "loadMs": r["load_ms"], "more": 0, "phrase": exact,
                    "_s": r["score"] - (50 if last == term else 0)}
        out = sorted(pages.values(), key=lambda x: x["_s"])[:limit]
        known = {p["url"] for p in out}
        # A link whose name or address holds the term, e.g. a package file that is listed but never downloaded.
        for match in self.fts_query(query)[:1]:
            for r in self.rows(f"""SELECT l.url, l.text, p.url src, p.title, p.host, p.fetched_at, bm25(links_fts) score FROM links_fts JOIN links l ON l.id=links_fts.rowid
               JOIN pages p ON p.id=l.page_id WHERE links_fts MATCH ? AND {NOT_DELETED.format('p.host')} ORDER BY score LIMIT 400""", (match.split(" OR joined:")[0],)):
                if len(out) >= limit:
                    break
                if r["url"] in known or self.is_deleted(host_of(r["url"])) or self.one("SELECT 1 FROM pages WHERE url=?", (r["url"],)):
                    continue
                known.add(r["url"])
                name = normalize(re.sub(r"[-_]+", " ", unquote(urlsplit(r["url"]).path.rstrip("/").rsplit("/", 1)[-1])))
                # A folder named exactly like the term comes before pages that merely mention it.
                out.insert(0 if name == term else len(out), {"kind": "link", "pid": 0, "url": r["url"], "exactUrl": r["url"], "title": r["text"] or r["url"], "host": host_of(r["url"]),
                            "heading": "", "snippet": "", "foundOn": r["src"], "fetchedAt": r["fetched_at"], "loadMs": None, "more": 0, "phrase": True, "_s": 0})
        for item in out:
            s = self.site(item["host"])
            item["status"] = s["status"] if s else "unverified"
            item["flags"] = [f for f in (s["flags"].split(",") if s else []) if f]
            item["tags"] = self.page_tags(item["pid"]) if item["pid"] else []
            item.pop("_s")
        return out

    def site_matches(self, query: str, limit: int = 20) -> list[dict]:
        """Sites whose own name holds the term and that answered (Working or Unknown)."""
        term = normalize(query)
        if len(term) < 2:
            return []
        like = "%" + term.replace("%", "").replace("_", "") + "%"
        rows = self.rows(f"SELECT * FROM sites WHERE status IN('working','unknown') AND (host LIKE ? OR title LIKE ?) AND {NOT_DELETED.format('sites.host')} ORDER BY status='working' DESC, length(host) LIMIT ?", (like, like, limit))
        return self.present(rows)

    def present(self, rows) -> list[dict]:
        tags = self.site_tags([r["host"] for r in rows])
        return [{"host": r["host"], "url": r["url"], "title": r["title"], "status": r["status"], "reason": r["reason"], "flags": [f for f in r["flags"].split(",") if f],
                 "loadMs": r["load_ms"], "checkedAt": r["checked_at"], "nextCheck": r["next_check"], "source": r["source"],
                 "manual": self.manual_working(r["host"]), "tags": tags[r["host"]]} for r in rows]

    def list_sites(self, q: str, status: str, offset: int, limit: int = 50) -> dict:
        where, args = [NOT_DELETED.format("sites.host")], []
        if status and status != "all":
            where.append("status=?"); args.append(status)
        if q:
            where.append("(host LIKE ? OR title LIKE ?)"); args += ["%" + q.lower() + "%"] * 2
        w = " AND ".join(where)
        order = "checked_at DESC, rank, id" if status not in ("", "all", "unverified") else "checked_at IS NULL, rank, checked_at DESC, id"
        return {"total": self.one(f"SELECT count(*) n FROM sites WHERE {w}", args)["n"],
                "sites": self.present(self.rows(f"SELECT * FROM sites WHERE {w} ORDER BY {order} LIMIT ? OFFSET ?", (*args, limit, offset)))}

    def stats(self) -> dict:
        out = {k: 0 for k in ("working", "unknown", "unreachable", "filtered", "unverified")}
        for r in self.rows(f"SELECT status, count(*) n FROM sites WHERE {NOT_DELETED.format('sites.host')} GROUP BY status"):
            out[r["status"]] = r["n"]
        out["total"] = sum(out.values())
        out["pages"] = self.one("SELECT count(*) n FROM pages")["n"]
        out["pageHosts"] = self.one("SELECT count(DISTINCT host) n FROM pages")["n"]
        return out

    # --- crawl queue ----------------------------------------------------
    def push(self, job: int, items: list[tuple]):
        """items: (url, host, depth, priority, kind). UNIQUE(job,url) is what prevents endless loops."""
        with self.tx() as db:
            db.executemany("""INSERT INTO frontier(job_id,url,host,depth,priority,kind) VALUES(?,?,?,?,?,?)
              ON CONFLICT(job_id,url) DO UPDATE SET priority=min(priority,excluded.priority), depth=min(depth,excluded.depth) WHERE state=0""",
                           [(job, *i) for i in items])

    def pop(self, job: int, busy: set[str]):
        marks = ",".join("?" * len(busy)) or "''"
        with self.lock:
            r = self.db.execute(f"SELECT * FROM frontier WHERE job_id=? AND state=0 AND host NOT IN({marks}) ORDER BY priority,id LIMIT 1", (job, *busy)).fetchone()
            if r:
                self.db.execute("UPDATE frontier SET state=1 WHERE id=?", (r["id"],))
            return r

    def log(self, kind: str, tool: str, target: str, address: str, outcome: str):
        now = time.time()
        if not self.recording():
            with self.lock:
                row = self.memory_log.setdefault((kind, tool, target, address, outcome[:120]), [0, now, now])
                row[0] += 1; row[2] = now
            return
        self.run("""INSERT INTO connections VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(kind,tool,target,address,outcome)
          DO UPDATE SET count=count+1, last_at=excluded.last_at""", (kind, tool, target, address, outcome[:120], now, now))

    def connection_log(self, limit: int = 300) -> tuple[list[dict], int]:
        rows = [dict(r) for r in self.rows("SELECT * FROM connections ORDER BY last_at DESC LIMIT ?", (limit,))]
        with self.lock:
            rows += [dict(zip(("kind", "tool", "target", "address", "outcome", "count", "first_at", "last_at"), (*k, *v))) for k, v in self.memory_log.items()]
            extra = sum(v[0] for v in self.memory_log.values())
        rows.sort(key=lambda r: -r["last_at"])
        return rows[:limit], self.one("SELECT coalesce(sum(count),0) n FROM connections")["n"] + extra

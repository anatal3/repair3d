"""SQLite index: FTS5 plus pages, links, check_history, tags, user_overrides,
crawl jobs/queue and the outgoing-connection audit. Single source of truth for
everything the crawler learns."""
from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import unquote, urlsplit

try:
    from .config import canonicalize_url, host_of, normalize_persian, site_key
except ImportError:
    from config import canonicalize_url, host_of, normalize_persian, site_key

SCHEMA_VERSION = 2
NOT_DELETED = "NOT EXISTS (SELECT 1 FROM user_overrides o WHERE o.action='delete' AND (o.domain=s.domain OR o.url=s.url))"
HUB_SOURCES = "(s.source IN ('chabokan','9craft','user','test-seed') OR s.source LIKE 'MiravaOrg/Mirava%')"


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


SCHEMA = """
CREATE TABLE IF NOT EXISTS sites(
 id INTEGER PRIMARY KEY, url TEXT NOT NULL UNIQUE, domain TEXT NOT NULL, title TEXT,
 status TEXT NOT NULL DEFAULT 'unverified', reason TEXT, flags TEXT NOT NULL DEFAULT '', load_time REAL,
 last_checked_at TEXT, next_check_at REAL, fail_count INTEGER NOT NULL DEFAULT 0,
 source TEXT NOT NULL DEFAULT 'offline-bundle', manual_working INTEGER NOT NULL DEFAULT 0,
 checking REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_sites_domain ON sites(domain);
CREATE INDEX IF NOT EXISTS idx_sites_status ON sites(status, updated_at);
CREATE INDEX IF NOT EXISTS idx_sites_due ON sites(next_check_at);
CREATE TABLE IF NOT EXISTS pages(
 id INTEGER PRIMARY KEY, site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE, url TEXT NOT NULL UNIQUE,
 title TEXT, anchors TEXT NOT NULL DEFAULT '[]', depth INTEGER NOT NULL DEFAULT 0, http_status INTEGER,
 content_hash TEXT, crawled_at REAL NOT NULL);
CREATE INDEX IF NOT EXISTS idx_pages_site ON pages(site_id);
CREATE TABLE IF NOT EXISTS links(
 from_page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE, to_url TEXT NOT NULL, anchor TEXT,
 PRIMARY KEY(from_page_id, to_url)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS check_history(
 id INTEGER PRIMARY KEY, site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE, url TEXT NOT NULL,
 attempted_url TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL, http_status INTEGER,
 load_time REAL, resolver TEXT, transport TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_history_site ON check_history(site_id, id);
CREATE TABLE IF NOT EXISTS tags(
 id INTEGER PRIMARY KEY, site_id INTEGER, page_id INTEGER REFERENCES pages(id) ON DELETE CASCADE,
 name TEXT NOT NULL, normalized_name TEXT NOT NULL, score REAL NOT NULL DEFAULT 1,
 source TEXT NOT NULL DEFAULT 'ahocorasick', UNIQUE(page_id, normalized_name));
CREATE INDEX IF NOT EXISTS idx_tags_site ON tags(site_id);
CREATE INDEX IF NOT EXISTS idx_tags_name ON tags(normalized_name);
CREATE TABLE IF NOT EXISTS user_overrides(
 id INTEGER PRIMARY KEY, action TEXT NOT NULL, url TEXT, domain TEXT, tag TEXT, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_over_domain ON user_overrides(action, domain);
CREATE INDEX IF NOT EXISTS idx_over_url ON user_overrides(action, url);
CREATE TABLE IF NOT EXISTS outgoing_connections(
 id INTEGER PRIMARY KEY, kind TEXT NOT NULL, target TEXT NOT NULL, resolver TEXT, outcome TEXT NOT NULL,
 detail TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS crawl_jobs(
 id INTEGER PRIMARY KEY, query TEXT NOT NULL, normalized_query TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'queued',
 depth_limit INTEGER NOT NULL, page_limit INTEGER NOT NULL, pages_scanned INTEGER NOT NULL DEFAULT 0,
 found_count INTEGER NOT NULL DEFAULT 0, message TEXT, complete INTEGER NOT NULL DEFAULT 0,
 expanded_hosts TEXT NOT NULL DEFAULT '[]', worker_pid INTEGER, heartbeat_at REAL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS crawl_queue(
 seq INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL, url TEXT NOT NULL, depth INTEGER NOT NULL,
 parent TEXT NOT NULL DEFAULT '', priority INTEGER NOT NULL DEFAULT 2, state TEXT NOT NULL DEFAULT 'pending',
 note TEXT, UNIQUE(job_id, url));
CREATE INDEX IF NOT EXISTS idx_queue_next ON crawl_queue(job_id, state, priority, depth, seq);
CREATE TABLE IF NOT EXISTS job_results(
 job_id INTEGER NOT NULL, url TEXT NOT NULL, page_id INTEGER, PRIMARY KEY(job_id, url)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS host_access(
 host TEXT PRIMARY KEY, next_at REAL NOT NULL DEFAULT 0, robots TEXT, robots_at REAL, crawl_delay REAL);
CREATE TABLE IF NOT EXISTS kv(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at REAL NOT NULL);
"""


class Store:
    def __init__(self, path: str):
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(self.path, timeout=30, isolation_level=None, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.lock = threading.RLock()
        self.conn.execute("PRAGMA journal_mode=WAL")
        self.conn.execute("PRAGMA busy_timeout=30000")
        self.conn.execute("PRAGMA synchronous=NORMAL")
        self.conn.execute("PRAGMA foreign_keys=ON")
        version = self.conn.execute("PRAGMA user_version").fetchone()[0]
        legacy = self.conn.execute("SELECT 1 FROM sqlite_master WHERE name='sites'").fetchone()
        if version not in (0, SCHEMA_VERSION) or (version == 0 and legacy):
            raise RuntimeError(f"incompatible index database at {self.path}; move it away and restart")
        self.conn.executescript(SCHEMA)
        self.fts_mode = self._ensure_fts()
        self.conn.execute(f"PRAGMA user_version={SCHEMA_VERSION}")

    def close(self) -> None:
        self.conn.close()

    def _ensure_fts(self) -> str:
        if self.conn.execute("SELECT 1 FROM sqlite_master WHERE name='pages_fts'").fetchone():
            return (self.kv_get("fts_mode") or {}).get("mode", "trigram")
        try:
            # Trigram gives substring matching, consistent with crawl-time matching and Persian affixes.
            self.conn.execute("CREATE VIRTUAL TABLE pages_fts USING fts5(title, body, url, tokenize='trigram')")
            mode = "trigram"
        except sqlite3.OperationalError:
            self.conn.execute("CREATE VIRTUAL TABLE pages_fts USING fts5(title, body, url, tokenize='unicode61 remove_diacritics 2')")
            mode = "unicode61"
        self.kv_set("fts_mode", {"mode": mode})
        return mode

    def q(self, sql: str, params: tuple | list = ()) -> list[sqlite3.Row]:
        with self.lock:
            return self.conn.execute(sql, params).fetchall()

    def x(self, sql: str, params: tuple | list = ()) -> sqlite3.Cursor:
        with self.lock:
            return self.conn.execute(sql, params)

    # ---- key/value -------------------------------------------------------
    def kv_get(self, key: str) -> Any:
        rows = self.q("SELECT value FROM kv WHERE key=?", (key,))
        return json.loads(rows[0]["value"]) if rows else None

    def kv_set(self, key: str, value: Any) -> None:
        self.x("INSERT INTO kv(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value,updated_at=excluded.updated_at",
               (key, json.dumps(value, ensure_ascii=False), time.time()))

    # ---- sites -----------------------------------------------------------
    def site_count(self) -> int:
        return int(self.q("SELECT COUNT(*) n FROM sites")[0]["n"])

    def add_sites_bulk(self, rows: list[tuple[str, str, str]]) -> None:
        stamp = now_iso()
        with self.lock:
            self.conn.execute("BEGIN")
            self.conn.executemany("INSERT OR IGNORE INTO sites(url,domain,source,created_at,updated_at) VALUES(?,?,?,?,?)",
                                  [(u, d, s, stamp, stamp) for u, d, s in rows])
            self.conn.execute("COMMIT")

    def add_site(self, url: str, source: str = "user", title: str | None = None) -> int:
        url = canonicalize_url(url)
        if not url:
            raise ValueError("invalid URL")
        stamp = now_iso()
        self.x("INSERT OR IGNORE INTO sites(url,domain,title,source,created_at,updated_at) VALUES(?,?,?,?,?,?)",
               (url, site_key(host_of(url)), title, source, stamp, stamp))
        if source == "user":
            self.x("UPDATE sites SET source='user' WHERE url=? AND source NOT IN ('user')", (url,))
        return int(self.q("SELECT id FROM sites WHERE url=?", (url,))[0]["id"])

    def site_by_url(self, url: str):
        rows = self.q("SELECT * FROM sites WHERE url=?", (canonicalize_url(url),))
        return rows[0] if rows else None

    def site_by_id(self, site_id: int):
        rows = self.q("SELECT * FROM sites WHERE id=?", (site_id,))
        return rows[0] if rows else None

    def site_for_url(self, url: str, source: str = "discovered") -> int:
        """Site row owning a page URL: exact URL, else same domain, else a new origin-root site."""
        url = canonicalize_url(url)
        rows = self.q("SELECT id FROM sites WHERE url=?", (url,))
        if rows:
            return int(rows[0]["id"])
        rows = self.q("SELECT id FROM sites WHERE domain=? ORDER BY id LIMIT 1", (site_key(host_of(url)),))
        if rows:
            return int(rows[0]["id"])
        parts = urlsplit(url)
        return self.add_site(f"{parts.scheme}://{parts.netloc}/", source)

    def known_domain(self, domain: str) -> bool:
        return bool(self.q("SELECT 1 FROM sites WHERE domain=? LIMIT 1", (domain,)))

    def set_checking(self, site_id: int, active: bool) -> None:
        self.x("UPDATE sites SET checking=? WHERE id=?", (time.time() if active else 0, site_id))

    def record_attempt(self, site_id, url, attempted, status, reason, http_status, load_time, resolver, transport) -> None:
        self.x("INSERT INTO check_history(site_id,url,attempted_url,status,reason,http_status,load_time,resolver,transport,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
               (site_id, url, attempted, status, reason, http_status or None, load_time, resolver, transport, now_iso()))

    def finalize_check(self, site_id: int, status: str, reason: str, flags: str, load_time, next_check_at: float, fail_count: int, title: str | None = None) -> None:
        row = self.site_by_id(site_id)
        if row and row["manual_working"] and status != "working":
            reason = f"تأیید دستی شما برقرار است (آخرین نتیجهٔ موتور: {status} — {reason})"
            status = "working"
        self.x("UPDATE sites SET status=?,reason=?,flags=?,load_time=?,last_checked_at=?,next_check_at=?,fail_count=?,title=COALESCE(?,title),updated_at=? WHERE id=?",
               (status, reason, flags, load_time, now_iso(), next_check_at, fail_count, title or None, now_iso(), site_id))

    def history(self, site_id: int, limit: int = 40) -> list[dict]:
        return [dict(r) for r in self.q("SELECT attempted_url,status,reason,http_status,load_time,resolver,transport,created_at FROM check_history WHERE site_id=? ORDER BY id DESC LIMIT ?", (site_id, limit))]

    def _site_filter(self, query: str, status: str) -> tuple[str, list]:
        where, params = [NOT_DELETED], []
        if status and status != "all":
            where.append("s.status=?")
            params.append(status)
        if query:
            like = "%" + query.replace("%", "").replace("_", "\\_") + "%"
            where.append("(s.domain LIKE ? ESCAPE '\\' OR s.title LIKE ? ESCAPE '\\' OR s.url LIKE ? ESCAPE '\\')")
            params += [like, like, like]
        return " AND ".join(where), params

    def list_sites(self, query: str = "", status: str = "all", limit: int = 100, offset: int = 0) -> tuple[list[dict], int]:
        where, params = self._site_filter(query.strip().lower(), status)
        total = int(self.q(f"SELECT COUNT(*) n FROM sites s WHERE {where}", params)[0]["n"])
        rows = self.q(f"""SELECT s.* FROM sites s WHERE {where}
            ORDER BY CASE s.status WHEN 'working' THEN 0 WHEN 'unknown' THEN 1 WHEN 'filtered' THEN 2 WHEN 'unreachable' THEN 3 ELSE 4 END,
                     CASE WHEN {HUB_SOURCES} THEN 0 ELSE 1 END, s.updated_at DESC, s.id LIMIT ? OFFSET ?""", params + [limit, offset])
        return [dict(r) for r in rows], total

    def stats(self) -> dict[str, int]:
        result = {k: 0 for k in ("working", "unknown", "unreachable", "filtered", "unverified")}
        for row in self.q(f"SELECT s.status st, COUNT(*) n FROM sites s WHERE {NOT_DELETED} GROUP BY s.status"):
            result[row["st"]] = int(row["n"])
        result["total"] = sum(result.values())
        result["pages"] = int(self.q("SELECT COUNT(*) n FROM pages")[0]["n"])
        result["links"] = int(self.q("SELECT COUNT(*) n FROM links")[0]["n"])
        result["deleted"] = int(self.q("SELECT COUNT(*) n FROM user_overrides WHERE action='delete'")[0]["n"])
        return result

    def allowed_hosts(self) -> set[str]:
        return {r["domain"] for r in self.q("SELECT DISTINCT domain FROM sites")}

    def deleted_sets(self) -> tuple[set[str], set[str]]:
        rows = self.q("SELECT url,domain FROM user_overrides WHERE action='delete'")
        return {r["domain"] for r in rows if r["domain"]}, {r["url"] for r in rows if r["url"] and not r["domain"]}

    def wrong_tags(self) -> tuple[set, set]:
        rows = self.q("SELECT url,domain,tag FROM user_overrides WHERE action='wrong-tag'")
        by_domain = {(normalize_persian(r["tag"] or ""), r["domain"]) for r in rows if r["domain"]}
        by_url = {(normalize_persian(r["tag"] or ""), r["url"]) for r in rows if r["url"]}
        return by_url, by_domain

    def seed_candidates(self, norm_query: str) -> list[tuple[str, int]]:
        """Seeds for a deep search, best first. The bulk unverified list is an
        allowlist and a verification backlog; it is not crawled blindly."""
        seeds: dict[str, int] = {}
        like = "%" + norm_query.replace("%", "").replace("_", "") + "%"
        for row in self.q(f"SELECT s.url FROM sites s WHERE {NOT_DELETED} AND (s.domain LIKE ? OR s.title LIKE ?) ORDER BY CASE s.status WHEN 'working' THEN 0 ELSE 1 END LIMIT 30", (like, like)):
            seeds.setdefault(row["url"], 0)
        for row in self.q(f"SELECT DISTINCT s.url FROM tags t JOIN sites s ON s.id=t.site_id WHERE t.normalized_name=? AND {NOT_DELETED} LIMIT 30", (norm_query,)):
            seeds.setdefault(row["url"], 0)
        for row in self.q(f"SELECT s.url FROM sites s WHERE {NOT_DELETED} AND {HUB_SOURCES} ORDER BY CASE s.status WHEN 'working' THEN 0 WHEN 'unverified' THEN 1 ELSE 2 END, s.id LIMIT 150"):
            seeds.setdefault(row["url"], 2)
        for row in self.q(f"SELECT s.url FROM sites s WHERE {NOT_DELETED} AND s.status='working' ORDER BY s.last_checked_at DESC LIMIT 100"):
            seeds.setdefault(row["url"], 3)
        return list(seeds.items())

    def recent_working(self, limit: int = 3) -> list[str]:
        return [r["url"] for r in self.q("SELECT url FROM sites WHERE status='working' AND manual_working=0 ORDER BY last_checked_at DESC LIMIT ?", (limit,))]

    def due_sites(self, limit: int) -> list[str]:
        now = time.time()
        due = [r["url"] for r in self.q(f"SELECT s.url FROM sites s WHERE {NOT_DELETED} AND s.next_check_at IS NOT NULL AND s.next_check_at<=? ORDER BY s.next_check_at LIMIT ?", (now, limit))]
        if len(due) < limit:
            due += [r["url"] for r in self.q(f"SELECT s.url FROM sites s WHERE {NOT_DELETED} AND s.status='unverified' ORDER BY CASE WHEN {HUB_SOURCES} THEN 0 ELSE 1 END, s.id LIMIT ?", (limit - len(due),))]
        return due

    # ---- pages / FTS -----------------------------------------------------
    def save_page(self, url: str, site_id: int, title: str, body: str, anchors: list, depth: int, http_status: int) -> int:
        url = canonicalize_url(url)
        digest = hashlib.sha256(body.encode("utf-8")).hexdigest()
        with self.lock:
            row = self.conn.execute("SELECT id,depth FROM pages WHERE url=?", (url,)).fetchone()
            if row:
                page_id = int(row["id"])
                self.conn.execute("UPDATE pages SET site_id=?,title=?,anchors=?,depth=?,http_status=?,content_hash=?,crawled_at=? WHERE id=?",
                                  (site_id, title, json.dumps(anchors), min(depth, row["depth"]), http_status, digest, time.time(), page_id))
                self.conn.execute("DELETE FROM pages_fts WHERE rowid=?", (page_id,))
            else:
                page_id = int(self.conn.execute("INSERT INTO pages(site_id,url,title,anchors,depth,http_status,content_hash,crawled_at) VALUES(?,?,?,?,?,?,?,?)",
                                                (site_id, url, title, json.dumps(anchors), depth, http_status, digest, time.time())).lastrowid)
            self.conn.execute("INSERT INTO pages_fts(rowid,title,body,url) VALUES(?,?,?,?)", (page_id, normalize_persian(title), body, normalize_persian(unquote(url))))
        return page_id

    def replace_links(self, page_id: int, links: list[tuple[str, str]]) -> None:
        with self.lock:
            self.conn.execute("BEGIN")
            self.conn.execute("DELETE FROM links WHERE from_page_id=?", (page_id,))
            self.conn.executemany("INSERT OR IGNORE INTO links(from_page_id,to_url,anchor) VALUES(?,?,?)", [(page_id, u, t[:200]) for u, t in links])
            self.conn.execute("COMMIT")

    def get_page(self, url: str):
        rows = self.q("SELECT p.*, f.body body, f.title title_norm FROM pages p JOIN pages_fts f ON f.rowid=p.id WHERE p.url=?", (canonicalize_url(url),))
        return rows[0] if rows else None

    def page_links(self, page_id: int) -> list[tuple[str, str]]:
        return [(r["to_url"], r["anchor"] or "") for r in self.q("SELECT to_url,anchor FROM links WHERE from_page_id=?", (page_id,))]

    def search_pages(self, norm_query: str, limit: int = 300) -> list[sqlite3.Row]:
        base = """SELECT p.id, p.url, p.title, p.anchors, p.depth, p.crawled_at, p.site_id, f.body body, f.title title_norm, f.url url_norm,
                         s.domain, s.status, s.flags, s.load_time
                  FROM pages_fts f JOIN pages p ON p.id=f.rowid LEFT JOIN sites s ON s.id=p.site_id WHERE """
        try:
            if self.fts_mode == "trigram" and len(norm_query) >= 3:
                return self.q(base + "pages_fts MATCH ? LIMIT ?", ('"' + norm_query.replace('"', '""') + '"', limit))
        except sqlite3.OperationalError:
            pass
        like = "%" + norm_query.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%"
        return self.q(base + "(f.body LIKE ? ESCAPE '\\' OR f.title LIKE ? ESCAPE '\\' OR f.url LIKE ? ESCAPE '\\') LIMIT ?", (like, like, like, limit))

    # ---- tags / overrides --------------------------------------------------
    def set_page_tags(self, site_id: int, page_id: int, tags: list[tuple[str, float]]) -> None:
        with self.lock:
            self.conn.execute("BEGIN")
            self.conn.execute("DELETE FROM tags WHERE page_id=?", (page_id,))
            self.conn.executemany("INSERT OR IGNORE INTO tags(site_id,page_id,name,normalized_name,score) VALUES(?,?,?,?,?)",
                                  [(site_id, page_id, name, normalize_persian(name), score) for name, score in tags])
            self.conn.execute("COMMIT")

    def tags_for(self, column: str, ids: list[int], per: int = 8) -> dict[int, list[str]]:
        if not ids or column not in ("site_id", "page_id"):
            return {}
        marks = ",".join("?" for _ in ids)
        out: dict[int, list[str]] = {}
        for row in self.q(f"SELECT {column} k, name, SUM(score) sc FROM tags WHERE {column} IN ({marks}) GROUP BY {column}, normalized_name ORDER BY sc DESC", ids):
            bucket = out.setdefault(int(row["k"]), [])
            if len(bucket) < per:
                bucket.append(row["name"])
        return out

    def add_override(self, action: str, url: str | None, domain: str | None, tag: str | None) -> None:
        self.x("INSERT INTO user_overrides(action,url,domain,tag,created_at) VALUES(?,?,?,?,?)", (action, url, domain, tag, now_iso()))
        if action == "manual-working":
            self.x("UPDATE sites SET manual_working=1,status='working',reason='تأیید دستی شما؛ بر نتیجهٔ موتور مقدم است',updated_at=? WHERE url=? OR domain=?", (now_iso(), url, domain))
        elif action == "wrong-tag" and tag:
            norm = normalize_persian(tag)
            if domain:
                self.x("DELETE FROM tags WHERE normalized_name=? AND site_id IN (SELECT id FROM sites WHERE domain=?)", (norm, domain))
            if url:
                self.x("DELETE FROM tags WHERE normalized_name=? AND page_id IN (SELECT id FROM pages WHERE url=?)", (norm, url))

    def overrides(self) -> list[dict]:
        return [dict(r) for r in self.q("SELECT action,url,domain,tag,created_at FROM user_overrides ORDER BY id DESC LIMIT 200")]

    # ---- audit ------------------------------------------------------------
    def record_outgoing(self, kind: str, target: str, resolver: str, outcome: str, detail: str = "") -> None:
        self.x("INSERT INTO outgoing_connections(kind,target,resolver,outcome,detail,created_at) VALUES(?,?,?,?,?,?)",
               (kind, target, resolver, str(outcome)[:300], detail[:300], now_iso()))

    def outgoing(self, limit: int = 300) -> list[dict]:
        return [dict(r) for r in self.q("SELECT id,kind,target,resolver,outcome,detail,created_at FROM outgoing_connections ORDER BY id DESC LIMIT ?", (limit,))]

    def outgoing_count(self) -> int:
        return int(self.q("SELECT COUNT(*) n FROM outgoing_connections")[0]["n"])

    # ---- politeness -------------------------------------------------------
    def reserve_host_slot(self, host: str, delay: float) -> float:
        """Cross-process per-host rate limit; returns seconds the caller must wait."""
        if delay <= 0:
            return 0.0
        with self.lock:
            now = time.time()
            self.conn.execute("BEGIN IMMEDIATE")
            row = self.conn.execute("SELECT next_at FROM host_access WHERE host=?", (host,)).fetchone()
            start = max(now, row["next_at"] if row else 0.0)
            self.conn.execute("INSERT INTO host_access(host,next_at) VALUES(?,?) ON CONFLICT(host) DO UPDATE SET next_at=excluded.next_at", (host, start + delay))
            self.conn.execute("COMMIT")
        return max(0.0, start - now)

    def robots_get(self, host: str):
        rows = self.q("SELECT robots,robots_at,crawl_delay FROM host_access WHERE host=?", (host,))
        return rows[0] if rows and rows[0]["robots_at"] else None

    def robots_set(self, host: str, text: str, crawl_delay) -> None:
        self.x("INSERT INTO host_access(host,robots,robots_at,crawl_delay) VALUES(?,?,?,?) ON CONFLICT(host) DO UPDATE SET robots=excluded.robots,robots_at=excluded.robots_at,crawl_delay=excluded.crawl_delay",
               (host, text, time.time(), crawl_delay))

    # ---- jobs --------------------------------------------------------------
    def create_job(self, query: str, depth: int, limit: int) -> int:
        stamp = now_iso()
        return int(self.x("INSERT INTO crawl_jobs(query,normalized_query,status,depth_limit,page_limit,created_at,updated_at) VALUES(?,?,'queued',?,?,?,?)",
                          (query, normalize_persian(query), depth, limit, stamp, stamp)).lastrowid)

    def job(self, job_id: int):
        rows = self.q("SELECT * FROM crawl_jobs WHERE id=?", (job_id,))
        return rows[0] if rows else None

    def jobs(self, limit: int = 12) -> list[dict]:
        return [dict(r) for r in self.q("SELECT * FROM crawl_jobs ORDER BY id DESC LIMIT ?", (limit,))]

    def last_job_for(self, norm_query: str):
        rows = self.q("SELECT * FROM crawl_jobs WHERE normalized_query=? ORDER BY id DESC LIMIT 1", (norm_query,))
        return rows[0] if rows else None

    def active_job(self, stale_after: float = 180.0):
        for row in self.q("SELECT * FROM crawl_jobs WHERE status IN ('running','pausing') ORDER BY id DESC"):
            if row["heartbeat_at"] and time.time() - row["heartbeat_at"] < stale_after:
                return row
        return None

    def update_job(self, job_id: int, **values: Any) -> None:
        values["updated_at"] = now_iso()
        self.x(f"UPDATE crawl_jobs SET {','.join(k + '=?' for k in values)} WHERE id=?", (*values.values(), job_id))

    def enqueue(self, job_id: int, url: str, depth: int, parent: str, priority: int) -> bool:
        return self.x("INSERT OR IGNORE INTO crawl_queue(job_id,url,depth,parent,priority) VALUES(?,?,?,?,?)", (job_id, url, depth, parent, priority)).rowcount > 0

    def next_queue(self, job_id: int):
        rows = self.q("SELECT url,depth,parent,priority FROM crawl_queue WHERE job_id=? AND state='pending' ORDER BY priority, depth, seq LIMIT 1", (job_id,))
        return rows[0] if rows else None

    def queue_state(self, job_id: int, url: str) -> str:
        rows = self.q("SELECT state FROM crawl_queue WHERE job_id=? AND url=?", (job_id, url))
        return rows[0]["state"] if rows else ""

    def mark_queue(self, job_id: int, url: str, state: str, note: str = "") -> None:
        self.x("UPDATE crawl_queue SET state=?,note=? WHERE job_id=? AND url=?", (state, note[:200], job_id, url))

    def queue_counts(self, job_id: int) -> dict[str, int]:
        return {r["state"]: int(r["n"]) for r in self.q("SELECT state, COUNT(*) n FROM crawl_queue WHERE job_id=? GROUP BY state", (job_id,))}

    def queue_notes(self, job_id: int) -> dict[str, int]:
        return {r["note"]: int(r["n"]) for r in self.q("SELECT note, COUNT(*) n FROM crawl_queue WHERE job_id=? AND state='skipped' GROUP BY note ORDER BY n DESC LIMIT 12", (job_id,))}

    def add_result(self, job_id: int, url: str, page_id: int) -> None:
        self.x("INSERT OR IGNORE INTO job_results(job_id,url,page_id) VALUES(?,?,?)", (job_id, url, page_id))

    def result_urls(self, job_id: int) -> list[str]:
        return [r["url"] for r in self.q("SELECT url FROM job_results WHERE job_id=?", (job_id,))]

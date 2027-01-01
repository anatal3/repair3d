"""SQLite persistence, including a real FTS5 index and permanent overrides."""
from __future__ import annotations

import hashlib
import json
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from config import canonicalize_url, host_of, normalize_persian


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


SCHEMA = """
PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS sites (
 id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT NOT NULL UNIQUE, domain TEXT NOT NULL,
 title TEXT, status TEXT NOT NULL DEFAULT 'unverified', reason TEXT, load_time REAL,
 last_checked_at TEXT, source TEXT NOT NULL DEFAULT 'offline-bundle', deleted INTEGER NOT NULL DEFAULT 0,
 manual_working INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS pages (
 id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
 url TEXT NOT NULL UNIQUE, title TEXT, text TEXT NOT NULL DEFAULT '', section TEXT,
 depth INTEGER NOT NULL DEFAULT 0, content_hash TEXT, crawled_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS links (
 id INTEGER PRIMARY KEY AUTOINCREMENT, from_page_id INTEGER REFERENCES pages(id) ON DELETE CASCADE,
 to_url TEXT NOT NULL, discovered_at TEXT NOT NULL, UNIQUE(from_page_id,to_url)
);
CREATE TABLE IF NOT EXISTS check_history (
 id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
 url TEXT NOT NULL, status TEXT NOT NULL, reason TEXT NOT NULL, load_time REAL,
 resolver TEXT, attempted_url TEXT NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tags (
 id INTEGER PRIMARY KEY AUTOINCREMENT, site_id INTEGER REFERENCES sites(id) ON DELETE CASCADE,
 page_id INTEGER REFERENCES pages(id) ON DELETE CASCADE, name TEXT NOT NULL,
 normalized_name TEXT NOT NULL, source TEXT NOT NULL DEFAULT 'ahocorasick', suppressed INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS user_overrides (
 id INTEGER PRIMARY KEY AUTOINCREMENT, url TEXT, domain TEXT, action TEXT NOT NULL,
 tag TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS outgoing_connections (
 id INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT NOT NULL, target TEXT NOT NULL,
 resolver TEXT, outcome TEXT NOT NULL, detail TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS crawl_jobs (
 id INTEGER PRIMARY KEY AUTOINCREMENT, query TEXT NOT NULL, normalized_query TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'queued', depth_limit INTEGER NOT NULL, page_limit INTEGER NOT NULL,
 pages_scanned INTEGER NOT NULL DEFAULT 0, found_count INTEGER NOT NULL DEFAULT 0,
 pause_file TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS search_cache (
 normalized_query TEXT PRIMARY KEY, query TEXT NOT NULL, results_json TEXT NOT NULL,
 pages_scanned INTEGER NOT NULL DEFAULT 0, complete INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(url UNINDEXED, title, text, section);
CREATE INDEX IF NOT EXISTS idx_pages_site ON pages(site_id);
CREATE INDEX IF NOT EXISTS idx_history_site ON check_history(site_id,created_at);
CREATE INDEX IF NOT EXISTS idx_outgoing_created ON outgoing_connections(created_at);
"""


class Store:
    def __init__(self, path: str):
        self.path = path
        if path != ":memory:":
            Path(path).parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self.conn.execute("PRAGMA foreign_keys=ON")
        self.conn.executescript(SCHEMA)
        self.lock = threading.RLock()

    def close(self) -> None:
        self.conn.close()

    def add_site(self, url: str, source: str = "user", title: str | None = None) -> int:
        url = canonicalize_url(url)
        if not url:
            raise ValueError("invalid URL")
        domain = host_of(url).removeprefix("www.")
        with self.lock:
            self.conn.execute("INSERT OR IGNORE INTO sites(url,domain,title,source,created_at,updated_at) VALUES(?,?,?,?,?,?)", (url, domain, title, source, now(), now()))
            row = self.conn.execute("SELECT id FROM sites WHERE url=?", (url,)).fetchone()
            if title and row:
                self.conn.execute("UPDATE sites SET title=COALESCE(title,?),updated_at=? WHERE id=?", (title, now(), row["id"]))
            self.conn.commit()
            return int(row["id"])

    def add_sites_bulk(self, rows: list[tuple[str, str, str]]) -> None:
        """One-transaction import for a trusted pre-shutdown snapshot."""
        timestamp = now()
        with self.lock:
            self.conn.executemany("INSERT OR IGNORE INTO sites(url,domain,title,source,created_at,updated_at) VALUES(?,?,NULL,?,?,?)", [(url, domain, source, timestamp, timestamp) for url, domain, source in rows])
            self.conn.commit()

    def get_site(self, url: str) -> sqlite3.Row | None:
        return self.conn.execute("SELECT * FROM sites WHERE url=?", (canonicalize_url(url),)).fetchone()

    def list_sites(self, limit: int = 250) -> list[dict[str, Any]]:
        rows = self.conn.execute("SELECT * FROM sites WHERE deleted=0 AND NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND (o.url=sites.url OR o.domain=sites.domain)) ORDER BY updated_at DESC LIMIT ?", (limit,)).fetchall()
        result = []
        ids = [int(row["id"]) for row in rows]
        tag_map: dict[int, list[str]] = {}
        if ids:
            placeholders = ",".join("?" for _ in ids)
            for tag in self.conn.execute(f"SELECT site_id,name FROM tags WHERE suppressed=0 AND site_id IN ({placeholders})", ids):
                tag_map.setdefault(int(tag["site_id"]), []).append(tag["name"])
        for row in rows:
            item = dict(row)
            item["tags"] = tag_map.get(int(row["id"]), [])
            if row["manual_working"]:
                item["status"] = "working"
                item["reason"] = "override: marked working by user"
            result.append(item)
        return result

    def allowed_hosts(self) -> set[str]:
        rows = self.conn.execute("SELECT DISTINCT domain FROM sites WHERE deleted=0 AND NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND (o.url=sites.url OR o.domain=sites.domain))").fetchall()
        return {str(row["domain"]).removeprefix("www.") for row in rows if row["domain"]}

    def seed_sites(self) -> list[tuple[str, str]]:
        rows = self.conn.execute("SELECT url,source FROM sites WHERE deleted=0 AND NOT EXISTS(SELECT 1 FROM user_overrides o WHERE o.action='delete' AND (o.url=sites.url OR o.domain=sites.domain))").fetchall()
        return [(str(row["url"]), str(row["source"])) for row in rows]

    def is_deleted(self, url: str, domain: str | None = None) -> bool:
        domain = domain or host_of(url).removeprefix("www.")
        row = self.conn.execute("SELECT 1 FROM user_overrides WHERE action='delete' AND (url=? OR domain=?) LIMIT 1", (url, domain)).fetchone()
        site = self.conn.execute("SELECT deleted FROM sites WHERE url=?", (url,)).fetchone()
        return bool(row or (site and site["deleted"]))

    def record_attempt(self, site_id: int | None, url: str, status: str, reason: str, load_time: float | None, resolver: str, attempted_url: str) -> None:
        with self.lock:
            self.conn.execute("INSERT INTO check_history(site_id,url,status,reason,load_time,resolver,attempted_url,created_at) VALUES(?,?,?,?,?,?,?,?)", (site_id, url, status, reason, load_time, resolver, attempted_url, now()))
            self.conn.commit()

    def finalize_check(self, site_id: int, status: str, reason: str, load_time: float | None) -> None:
        with self.lock:
            row = self.conn.execute("SELECT manual_working FROM sites WHERE id=?", (site_id,)).fetchone()
            if row and row["manual_working"]:
                status, reason = "working", "override: marked working by user"
            self.conn.execute("UPDATE sites SET status=?,reason=?,load_time=?,last_checked_at=?,updated_at=? WHERE id=?", (status, reason, load_time, now(), now(), site_id))
            self.conn.commit()

    def save_page(self, url: str, site_id: int | None, title: str, text: str, section: str | None, depth: int, links: list[str]) -> int:
        url = canonicalize_url(url)
        digest = hashlib.sha256(text.encode("utf-8")).hexdigest()
        with self.lock:
            existing = self.conn.execute("SELECT id FROM pages WHERE url=?", (url,)).fetchone()
            if existing:
                page_id = int(existing["id"])
                self.conn.execute("UPDATE pages SET site_id=?,title=?,text=?,section=?,depth=?,content_hash=?,crawled_at=? WHERE id=?", (site_id, title, text, section, depth, digest, now(), page_id))
                self.conn.execute("DELETE FROM pages_fts WHERE rowid=?", (page_id,))
            else:
                cur = self.conn.execute("INSERT INTO pages(site_id,url,title,text,section,depth,content_hash,crawled_at) VALUES(?,?,?,?,?,?,?,?)", (site_id, url, title, text, section, depth, digest, now()))
                page_id = int(cur.lastrowid)
            self.conn.execute("INSERT INTO pages_fts(rowid,url,title,text,section) VALUES(?,?,?,?,?)", (page_id, url, title, text, section or ""))
            for link in links:
                self.conn.execute("INSERT OR IGNORE INTO links(from_page_id,to_url,discovered_at) VALUES(?,?,?)", (page_id, canonicalize_url(link), now()))
            self.conn.commit()
            return page_id

    def add_tag(self, site_id: int | None, page_id: int | None, name: str, source: str = "ahocorasick") -> None:
        normalized = normalize_persian(name)
        if self.tag_suppressed(site_id, page_id, name):
            return
        with self.lock:
            self.conn.execute("INSERT INTO tags(site_id,page_id,name,normalized_name,source,suppressed) SELECT ?,?,?,?, ?,0 WHERE NOT EXISTS(SELECT 1 FROM tags WHERE site_id IS ? AND page_id IS ? AND normalized_name=?)", (site_id, page_id, name, normalized, source, site_id, page_id, normalized))
            self.conn.commit()

    def tag_suppressed(self, site_id: int | None, page_id: int | None, name: str) -> bool:
        site = self.conn.execute("SELECT url,domain FROM sites WHERE id=?", (site_id,)).fetchone() if site_id else None
        page = self.conn.execute("SELECT url FROM pages WHERE id=?", (page_id,)).fetchone() if page_id else None
        url = page["url"] if page else (site["url"] if site else None)
        domain = site["domain"] if site else (host_of(url).removeprefix("www.") if url else None)
        row = self.conn.execute("SELECT 1 FROM user_overrides WHERE action='wrong-tag' AND tag=? AND (url=? OR domain=?) LIMIT 1", (name, url, domain)).fetchone()
        return bool(row)

    def override(self, action: str, url: str | None = None, domain: str | None = None, tag: str | None = None) -> None:
        if action not in {"delete", "wrong-tag", "manual-working"}:
            raise ValueError("unknown override")
        url = canonicalize_url(url) if url else None
        domain = (domain or (host_of(url).removeprefix("www.") if url else None))
        with self.lock:
            self.conn.execute("INSERT INTO user_overrides(url,domain,action,tag,created_at) VALUES(?,?,?,?,?)", (url, domain, action, tag, now()))
            if action == "delete":
                self.conn.execute("UPDATE sites SET deleted=1,updated_at=? WHERE url=? OR domain=?", (now(), url, domain))
            elif action == "manual-working":
                self.conn.execute("UPDATE sites SET manual_working=1,status='working',reason='override: marked working by user',updated_at=? WHERE url=? OR domain=?", (now(), url, domain))
            elif action == "wrong-tag":
                self.conn.execute("UPDATE tags SET suppressed=1 WHERE name=? AND (site_id IN(SELECT id FROM sites WHERE url=? OR domain=?) OR page_id IN(SELECT id FROM pages WHERE url=?))", (tag, url, domain, url))
            self.conn.commit()

    def record_outgoing(self, kind: str, target: str, resolver: str, outcome: str, detail: str = "") -> None:
        with self.lock:
            self.conn.execute("INSERT INTO outgoing_connections(kind,target,resolver,outcome,detail,created_at) VALUES(?,?,?,?,?,?)", (kind, target, resolver, outcome, detail, now()))
            self.conn.commit()

    def outgoing(self) -> list[dict[str, Any]]:
        return [dict(row) for row in self.conn.execute("SELECT * FROM outgoing_connections ORDER BY id")]

    def search_fts(self, query: str) -> list[dict[str, Any]]:
        normalized = normalize_persian(query)
        if not normalized:
            return []
        # A quoted phrase preserves the user's term; no suggestions or expansion.
        match = '"' + normalized.replace('"', '""') + '"'
        try:
            rows = self.conn.execute("SELECT p.id,p.url,p.title,p.text,p.section,p.depth,s.domain,s.status,s.load_time,snippet(pages_fts,2,'[',']','…',18) AS snippet FROM pages_fts JOIN pages p ON p.id=pages_fts.rowid LEFT JOIN sites s ON s.id=p.site_id WHERE pages_fts MATCH ? AND COALESCE(s.deleted,0)=0 ORDER BY rank LIMIT 100", (match,)).fetchall()
        except sqlite3.OperationalError:
            return []
        return [dict(row) for row in rows]

    def cached_search(self, query: str) -> dict[str, Any] | None:
        row = self.conn.execute("SELECT * FROM search_cache WHERE normalized_query=? AND complete=1", (normalize_persian(query),)).fetchone()
        return dict(row) if row else None

    def cache_search(self, query: str, results: list[dict[str, Any]], pages_scanned: int, complete: bool = True) -> None:
        with self.lock:
            self.conn.execute("INSERT OR REPLACE INTO search_cache(normalized_query,query,results_json,pages_scanned,complete,created_at) VALUES(?,?,?,?,?,?)", (normalize_persian(query), query, json.dumps(results, ensure_ascii=False), pages_scanned, int(complete), now()))
            self.conn.commit()

    def create_job(self, query: str, depth: int, limit: int, pause_file: str) -> int:
        with self.lock:
            cur = self.conn.execute("INSERT INTO crawl_jobs(query,normalized_query,status,depth_limit,page_limit,pause_file,created_at,updated_at) VALUES(?,?, 'running',?,?,?,?,?)", (query, normalize_persian(query), depth, limit, pause_file, now(), now()))
            self.conn.commit()
            return int(cur.lastrowid)

    def update_job(self, job_id: int, **values: Any) -> None:
        values["updated_at"] = now()
        keys = ",".join(f"{key}=?" for key in values)
        with self.lock:
            self.conn.execute(f"UPDATE crawl_jobs SET {keys} WHERE id=?", (*values.values(), job_id))
            self.conn.commit()

    def jobs(self) -> list[dict[str, Any]]:
        return [dict(row) for row in self.conn.execute("SELECT * FROM crawl_jobs ORDER BY id DESC LIMIT 30")]

    def stats(self) -> dict[str, int]:
        rows = self.conn.execute("SELECT status,COUNT(*) AS n FROM sites WHERE deleted=0 GROUP BY status").fetchall()
        result = {status: 0 for status in ("working", "unknown", "unreachable", "filtered", "unverified")}
        for row in rows:
            result[row["status"]] = int(row["n"])
        result["total"] = sum(result.values())
        result["pages"] = int(self.conn.execute("SELECT COUNT(*) FROM pages").fetchone()[0])
        return result

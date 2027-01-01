"""SQLite storage: FTS5 plus pages, links, check_history, tags, user_overrides.

One writer connection behind a lock, one reader connection per thread (WAL).
While international internet is reachable the writer is switched to
``PRAGMA query_only``: SQLite itself then refuses every write, so "records
nothing" does not depend on each caller remembering the rule.
"""

from __future__ import annotations

import gzip
import json
import sqlite3
import threading
import time
import zlib
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterable, Iterator

from .text import Term, clean, fold, joined_forms, tokens
from .urls import (
    bare_host,
    is_file,
    is_forbidden_address,
    is_foreign_service,
    normalize,
    readable,
    site_key,
)

STATUSES = ("unverified", "working", "unknown", "unreachable", "filtered")

# queue.state
READY, DONE, FAILED, SKIPPED, WAITING, PARKED = 0, 1, 2, 3, 5, 6

SCHEMA = """
CREATE TABLE IF NOT EXISTS meta(key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS sites(
  id INTEGER PRIMARY KEY,
  host TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'unverified'
    CHECK(status IN ('unverified','working','unknown','unreachable','filtered')),
  slow INTEGER NOT NULL DEFAULT 0,
  incomplete INTEGER NOT NULL DEFAULT 0,
  manual INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT '',
  load_ms INTEGER,
  last_check INTEGER,
  last_ok INTEGER,
  next_check INTEGER NOT NULL DEFAULT 0,
  fails INTEGER NOT NULL DEFAULT 0,
  stage INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  sources TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  home_hash TEXT NOT NULL DEFAULT '',
  first_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sites_due ON sites(stage, priority DESC, next_check);
CREATE INDEX IF NOT EXISTS sites_status ON sites(status, priority DESC);
CREATE INDEX IF NOT EXISTS sites_hash ON sites(home_hash) WHERE home_hash <> '';

CREATE TABLE IF NOT EXISTS pages(
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  depth INTEGER NOT NULL DEFAULT 0,
  http_status INTEGER,
  title TEXT NOT NULL DEFAULT '',
  text BLOB NOT NULL,
  html BLOB,
  words INTEGER NOT NULL DEFAULT 0,
  partial INTEGER NOT NULL DEFAULT 0,
  hash TEXT NOT NULL,
  fetched_at INTEGER NOT NULL,
  changed_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pages_site ON pages(site_id);
CREATE INDEX IF NOT EXISTS pages_hash ON pages(hash);

CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
  title, head, url, body, joined, links,
  tokenize = "unicode61 remove_diacritics 2"
);

CREATE TABLE IF NOT EXISTS links(
  page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  anchor TEXT NOT NULL DEFAULT '',
  file INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(page_id, url)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS check_history(
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  at INTEGER NOT NULL,
  status TEXT NOT NULL,
  slow INTEGER NOT NULL DEFAULT 0,
  incomplete INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  load_ms INTEGER,
  method TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS history_site ON check_history(site_id, at DESC);

CREATE TABLE IF NOT EXISTS tags(
  tag TEXT NOT NULL,
  key TEXT NOT NULL,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  page_id INTEGER NOT NULL DEFAULT 0,
  score REAL NOT NULL DEFAULT 0,
  PRIMARY KEY(site_id, page_id, tag)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS tags_key ON tags(key, page_id);

CREATE TABLE IF NOT EXISTS user_overrides(
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('delete','wrong_tag','working')),
  scope TEXT NOT NULL CHECK(scope IN ('url','domain')),
  target TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  UNIQUE(kind, scope, target, tag)
);

CREATE TABLE IF NOT EXISTS queue(
  url TEXT PRIMARY KEY,
  host TEXT NOT NULL,
  depth INTEGER NOT NULL DEFAULT 0,
  base INTEGER NOT NULL DEFAULT 0,
  score INTEGER NOT NULL DEFAULT 0,
  state INTEGER NOT NULL DEFAULT 5,
  tries INTEGER NOT NULL DEFAULT 0,
  hint TEXT NOT NULL DEFAULT ''
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS queue_pick ON queue(state, score DESC);
CREATE INDEX IF NOT EXISTS queue_host ON queue(host, state);

CREATE TABLE IF NOT EXISTS searches(
  id INTEGER PRIMARY KEY,
  term TEXT NOT NULL,
  key TEXT NOT NULL,
  state TEXT NOT NULL,
  limits TEXT NOT NULL,
  stats TEXT NOT NULL DEFAULT '{}',
  message TEXT NOT NULL DEFAULT '',
  started_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sources(
  id INTEGER PRIMARY KEY,
  url TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN ('site','directory')),
  origin TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  last_run INTEGER,
  result TEXT NOT NULL DEFAULT '',
  found INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS connections(
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  purpose TEXT NOT NULL,
  host TEXT NOT NULL,
  ip TEXT NOT NULL DEFAULT '',
  zone TEXT NOT NULL DEFAULT '',
  count INTEGER NOT NULL DEFAULT 0,
  ok INTEGER NOT NULL DEFAULT 0,
  last_at INTEGER NOT NULL,
  PRIMARY KEY(day, tool, purpose, host, ip)
) WITHOUT ROWID;
"""


def now() -> int:
    return int(time.time())


def tag_key(tag: str) -> str:
    """Comparable form of a tag: «یادگیری_ماشین» and «يادگيري ماشين» are equal."""
    return " ".join(tokens(tag))


class Store:
    def __init__(self, path: Path, allow_loopback: bool = False) -> None:
        self.path = path
        self.allow_loopback = allow_loopback
        path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._local = threading.local()
        self._depth = 0
        self.frozen = False
        self._writer = self._connect()
        self._writer.execute("PRAGMA journal_mode=WAL")
        self._writer.executescript(SCHEMA)
        self._deleted_sites: set[str] = set()
        self._deleted_urls: set[str] = set()
        self._load_deleted()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.path, timeout=30, check_same_thread=False, isolation_level=None)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys=ON")
        connection.execute("PRAGMA synchronous=NORMAL")
        connection.execute("PRAGMA cache_size=-32000")
        connection.execute("PRAGMA temp_store=MEMORY")
        return connection

    def _reader(self) -> sqlite3.Connection:
        connection = getattr(self._local, "connection", None)
        if connection is None:
            connection = self._connect()
            connection.execute("PRAGMA query_only=ON")
            self._local.connection = connection
        return connection

    def freeze(self, frozen: bool) -> None:
        with self._lock:
            self.frozen = frozen
            self._writer.execute(f"PRAGMA query_only={'ON' if frozen else 'OFF'}")

    @contextmanager
    def write(self) -> Iterator[sqlite3.Connection]:
        with self._lock:
            outer = self._depth == 0
            self._depth += 1
            try:
                if outer:
                    self._writer.execute("BEGIN IMMEDIATE")
                yield self._writer
                if outer:
                    self._writer.execute("COMMIT")
            except BaseException:
                if outer and self._writer.in_transaction:
                    self._writer.execute("ROLLBACK")
                raise
            finally:
                self._depth -= 1

    def all(self, sql: str, args: Iterable[Any] = ()) -> list[dict[str, Any]]:
        return [dict(row) for row in self._reader().execute(sql, tuple(args))]

    def one(self, sql: str, args: Iterable[Any] = ()) -> dict[str, Any] | None:
        row = self._reader().execute(sql, tuple(args)).fetchone()
        return dict(row) if row else None

    def value(self, sql: str, args: Iterable[Any] = ()) -> Any:
        row = self._reader().execute(sql, tuple(args)).fetchone()
        return row[0] if row else None

    def close(self) -> None:
        with self._lock:
            self._writer.close()

    # -- overrides ---------------------------------------------------------

    def _load_deleted(self) -> None:
        rows = self._writer.execute("SELECT scope, target FROM user_overrides WHERE kind='delete'").fetchall()
        self._deleted_sites = {row["target"] for row in rows if row["scope"] == "domain"}
        self._deleted_urls = {row["target"] for row in rows if row["scope"] == "url"}

    def is_deleted(self, url_or_host: str) -> bool:
        host = site_key(url_or_host)
        labels = host.split(".")
        if any(".".join(labels[index:]) in self._deleted_sites for index in range(len(labels) - 1)):
            return True
        return url_or_host in self._deleted_urls

    def override(self, kind: str, scope: str, target: str, tag: str = "") -> None:
        target = site_key(target) if scope == "domain" else normalize(target)
        if not target:
            raise ValueError("نشانی نامعتبر است")
        tag = tag.strip().lstrip("#") if kind == "wrong_tag" else ""
        if kind == "wrong_tag" and not tag:
            raise ValueError("برچسب مشخص نشده است")
        with self.write() as db:
            db.execute(
                "INSERT OR IGNORE INTO user_overrides(kind,scope,target,tag,at) VALUES(?,?,?,?,?)",
                (kind, scope, target, tag, now()),
            )
            if kind == "delete" and scope == "domain":
                self._deleted_sites.add(target)
                rows = db.execute(
                    "SELECT id FROM sites WHERE host=? OR host LIKE ?", (target, f"%.{target}")
                ).fetchall()
                for row in rows:
                    db.execute(
                        "DELETE FROM pages_fts WHERE rowid IN (SELECT id FROM pages WHERE site_id=?)", (row["id"],)
                    )
                    db.execute("DELETE FROM sites WHERE id=?", (row["id"],))
                db.execute("DELETE FROM queue WHERE host=? OR host LIKE ?", (target, f"%.{target}"))
            elif kind == "delete":
                self._deleted_urls.add(target)
                row = db.execute("SELECT id FROM pages WHERE url=?", (target,)).fetchone()
                if row:
                    db.execute("DELETE FROM pages_fts WHERE rowid=?", (row["id"],))
                    db.execute("DELETE FROM tags WHERE page_id=?", (row["id"],))
                    db.execute("DELETE FROM pages WHERE id=?", (row["id"],))
                db.execute("DELETE FROM queue WHERE url=?", (target,))
            elif kind == "wrong_tag" and scope == "domain":
                db.execute(
                    "DELETE FROM tags WHERE tag=? AND site_id IN (SELECT id FROM sites WHERE host=?)", (tag, target)
                )
            elif kind == "wrong_tag":
                db.execute(
                    "DELETE FROM tags WHERE tag=? AND page_id IN (SELECT id FROM pages WHERE url=?)", (tag, target)
                )
            elif kind == "working":
                self.add_site(target if scope == "domain" else target, "user", priority=900)
                db.execute(
                    "UPDATE sites SET manual=1, status='working', reason=? WHERE host=?",
                    ("با تصمیم شما «کار می‌کند» علامت خورده است", site_key(target)),
                )
                self._release(db, site_key(target))

    def drop_override(self, override_id: int) -> None:
        with self.write() as db:
            row = db.execute("SELECT * FROM user_overrides WHERE id=?", (override_id,)).fetchone()
            if row is None:
                return
            db.execute("DELETE FROM user_overrides WHERE id=?", (override_id,))
            if row["kind"] == "delete":
                self._load_deleted()
                self.add_site(row["target"], "user", priority=500)
            elif row["kind"] == "working":
                db.execute(
                    "UPDATE sites SET manual=0, status='unverified', reason='', next_check=0, stage=0 WHERE host=?",
                    (site_key(row["target"]),),
                )

    def suppressed_tags(self, host: str, url: str = "") -> set[str]:
        rows = self.all(
            "SELECT tag FROM user_overrides WHERE kind='wrong_tag' AND "
            "((scope='domain' AND target=?) OR (scope='url' AND target=?))",
            (host, url),
        )
        return {row["tag"] for row in rows}

    # -- sites and queue ---------------------------------------------------

    def acceptable(self, url: str) -> bool:
        host = site_key(url)
        return bool(
            host
            and not is_foreign_service(host)
            and not is_forbidden_address(bare_host(host), self.allow_loopback)
            and not self.is_deleted(url)
        )

    def add_site(self, url_or_host: str, source: str, priority: int = 0, note: str = "", title: str = "") -> int | None:
        """Add a candidate as "unverified"; returns its id, or None if refused."""
        url = normalize(url_or_host)
        if not url or not self.acceptable(url):
            return None
        host = site_key(url)
        scheme = "http" if url.startswith("http://") and "://" in url_or_host else "https"
        netloc = url.split("/", 3)[2]
        home = f"{scheme}://{netloc}/"
        with self.write() as db:
            row = db.execute("SELECT id, sources, priority, note FROM sites WHERE host=?", (host,)).fetchone()
            if row is None:
                cursor = db.execute(
                    "INSERT INTO sites(host,url,sources,priority,note,title,first_seen) VALUES(?,?,?,?,?,?,?)",
                    (host, home, source, priority, note[:500], title[:200], now()),
                )
                db.execute(
                    "INSERT OR IGNORE INTO queue(url,host,depth,base,score,state,hint) VALUES(?,?,0,?,?,?,?)",
                    (home, host, priority, priority, WAITING, fold(f"{host} {title} {note}")[:300]),
                )
                return cursor.lastrowid
            known = [item for item in row["sources"].split(",") if item]
            if source not in known:
                known.append(source)
            db.execute(
                "UPDATE sites SET sources=?, priority=MAX(priority,?), note=CASE WHEN note='' THEN ? ELSE note END "
                "WHERE id=?",
                (",".join(known[:8]), priority, note[:500], row["id"]),
            )
            return row["id"]

    def enqueue(self, url: str, depth: int, base: int, boost: int, hint: str, state: int | None = None) -> None:
        host = site_key(url)
        with self.write() as db:
            if state is None:
                row = db.execute("SELECT status FROM sites WHERE host=?", (host,)).fetchone()
                status = row["status"] if row else "unverified"
                state = READY if status == "working" else WAITING if status == "unverified" else PARKED
                if boost and state == PARKED:
                    state = READY if status == "unknown" else WAITING
            db.execute(
                "INSERT INTO queue(url,host,depth,base,score,state,hint) VALUES(?,?,?,?,?,?,?) "
                "ON CONFLICT(url) DO UPDATE SET depth=MIN(depth,excluded.depth), "
                "score=MAX(score,excluded.score), "
                "state=CASE WHEN queue.state=6 AND excluded.state<>6 THEN excluded.state ELSE queue.state END",
                (url, host, depth, base, base + boost, state, fold(hint)[:300]),
            )

    def _release(self, db: sqlite3.Connection, host: str) -> None:
        db.execute("UPDATE queue SET state=? WHERE host=? AND state IN (?,?)", (READY, host, WAITING, PARKED))

    def record_check(
        self,
        site_id: int,
        *,
        url: str,
        status: str,
        reason: str,
        method: str,
        slow: bool = False,
        incomplete: bool = False,
        load_ms: int | None = None,
        ip: str = "",
        title: str = "",
        home_hash: str = "",
        next_check: int = 0,
        detail: dict[str, Any] | None = None,
    ) -> str:
        """Store one check. Returns the status the user sees afterwards."""
        at = now()
        with self.write() as db:
            site = db.execute("SELECT host, manual FROM sites WHERE id=?", (site_id,)).fetchone()
            if site is None:
                return status
            db.execute(
                "INSERT INTO check_history(site_id,url,at,status,slow,incomplete,reason,load_ms,method,detail) "
                "VALUES(?,?,?,?,?,?,?,?,?,?)",
                (site_id, url, at, status, slow, incomplete, reason, load_ms, method,
                 json.dumps(detail or {}, ensure_ascii=False)),
            )
            db.execute(
                "DELETE FROM check_history WHERE site_id=? AND id NOT IN "
                "(SELECT id FROM check_history WHERE site_id=? ORDER BY at DESC, id DESC LIMIT 50)",
                (site_id, site_id),
            )
            shown = "working" if site["manual"] else status
            text = f"با تصمیم شما «کار می‌کند»؛ نظر موتور: {reason}" if site["manual"] and status != "working" else reason
            db.execute(
                "UPDATE sites SET status=?, slow=?, incomplete=?, reason=?, load_ms=?, last_check=?, "
                "last_ok=CASE WHEN ?='working' THEN ? ELSE last_ok END, next_check=?, stage=0, "
                "fails=CASE WHEN ?='unreachable' THEN fails+1 ELSE 0 END, ip=?, "
                "title=CASE WHEN ?<>'' THEN ? ELSE title END, "
                "url=CASE WHEN ?='working' THEN ? ELSE url END, "
                "home_hash=CASE WHEN ?<>'' THEN ? ELSE home_hash END WHERE id=?",
                (shown, slow, incomplete, text, load_ms, at, status, at, next_check, status, ip,
                 title, title[:300], status, url, home_hash, home_hash, site_id),
            )
            if shown == "working":
                self._release(db, site["host"])
            elif shown == "unknown":
                db.execute(
                    "UPDATE queue SET state=CASE WHEN score-base>0 THEN ? ELSE ? END WHERE host=? AND state=?",
                    (READY, PARKED, site["host"], WAITING),
                )
            else:
                db.execute(
                    "UPDATE queue SET state=? WHERE host=? AND state IN (?,?)", (PARKED, site["host"], READY, WAITING)
                )
            return shown

    # -- pages -------------------------------------------------------------

    def save_page(
        self,
        *,
        url: str,
        site_id: int,
        depth: int,
        http_status: int,
        title: str,
        description: str,
        headings: str,
        text: str,
        html: str,
        digest: str,
        links: list[tuple[str, str]],
        page_tags: list[tuple[str, float]],
        partial: bool = False,
        keep_html: bool = True,
    ) -> int | None:
        if self.is_deleted(url):
            return None
        at = now()
        body = f"{description} {text}".strip()
        packed = zlib.compress(body.encode("utf8"), 6)
        page_html = zlib.compress(html[:1_500_000].encode("utf8", "replace"), 6) if keep_html and html else None
        words = len(tokens(body))
        with self.write() as db:
            old = db.execute("SELECT id, hash, changed_at FROM pages WHERE url=?", (url,)).fetchone()
            if old is None:
                page_id = db.execute(
                    "INSERT INTO pages(url,site_id,depth,http_status,title,text,html,words,partial,hash,fetched_at,changed_at) "
                    "VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (url, site_id, depth, http_status, title, packed, page_html, words, partial, digest, at, at),
                ).lastrowid
            else:
                page_id = old["id"]
                changed = at if old["hash"] != digest else old["changed_at"]
                db.execute(
                    "UPDATE pages SET site_id=?, depth=MIN(depth,?), http_status=?, title=?, text=?, html=?, words=?, partial=?, "
                    "hash=?, fetched_at=?, changed_at=? WHERE id=?",
                    (site_id, depth, http_status, title, packed, page_html, words, partial, digest, at, changed, page_id),
                )
                db.execute("DELETE FROM pages_fts WHERE rowid=?", (page_id,))
                db.execute("DELETE FROM links WHERE page_id=?", (page_id,))
                db.execute("DELETE FROM tags WHERE page_id=?", (page_id,))
            link_words = " ".join(dict.fromkeys(tokens(" ".join(readable(link) for link, _ in links))))
            db.execute(
                "INSERT INTO pages_fts(rowid,title,head,url,body,joined,links) VALUES(?,?,?,?,?,?,?)",
                (page_id, fold(title), fold(headings), fold(f"{site_key(url)} {readable(url)}"), fold(body),
                 joined_forms(f"{title} {body}"), link_words[:60_000]),
            )
            db.executemany(
                "INSERT OR IGNORE INTO links(page_id,url,anchor,file) VALUES(?,?,?,?)",
                [(page_id, link, anchor, is_file(link)) for link, anchor in links],
            )
            hidden = self.suppressed_tags(site_key(url), url)
            kept = [(tag, score) for tag, score in page_tags if tag not in hidden]
            db.executemany(
                "INSERT OR REPLACE INTO tags(tag,key,site_id,page_id,score) VALUES(?,?,?,?,?)",
                [(tag, tag_key(tag), site_id, page_id, score) for tag, score in kept],
            )
            if depth == 0 or page_id % 8 == 0:
                self._site_tags(db, site_id)
        return page_id

    def _site_tags(self, db: sqlite3.Connection, site_id: int) -> None:
        rows = db.execute(
            "SELECT tag, SUM(score) AS total FROM tags WHERE site_id=? AND page_id<>0 GROUP BY tag "
            "ORDER BY total DESC LIMIT 14",
            (site_id,),
        ).fetchall()
        if rows:
            db.execute("DELETE FROM tags WHERE site_id=? AND page_id=0", (site_id,))
            db.executemany(
                "INSERT OR REPLACE INTO tags(tag,key,site_id,page_id,score) VALUES(?,?,?,0,?)",
                [(row["tag"], tag_key(row["tag"]), site_id, row["total"]) for row in rows],
            )

    def set_site_tags(self, site_id: int, host: str, found: list[tuple[str, float]]) -> None:
        hidden = self.suppressed_tags(host)
        with self.write() as db:
            db.executemany(
                "INSERT OR REPLACE INTO tags(tag,key,site_id,page_id,score) VALUES(?,?,?,0,?)",
                [(tag, tag_key(tag), site_id, score) for tag, score in found if tag not in hidden],
            )

    def tags_of(self, site_id: int, page_id: int = 0) -> list[str]:
        rows = self.all(
            "SELECT tag FROM tags WHERE site_id=? AND page_id=? ORDER BY score DESC LIMIT 12", (site_id, page_id)
        )
        return [row["tag"] for row in rows]

    # -- search ------------------------------------------------------------

    def search(self, term: Term, limit: int = 120, tag: str = "") -> list[dict[str, Any]]:
        """Pages on Working or Unknown sites that contain the term."""
        rows: list[dict[str, Any]] = []
        if term:
            rows = self.all(
                "SELECT p.id, p.url, p.title, p.text, p.depth, p.fetched_at, p.changed_at, s.id AS site_id, s.host, "
                "s.status, s.slow, s.incomplete, s.manual, s.reason, s.load_ms, s.last_check, "
                "bm25(pages_fts, 12.0, 6.0, 9.0, 1.0, 1.0, 2.0) AS rank "
                "FROM pages_fts JOIN pages p ON p.id=pages_fts.rowid JOIN sites s ON s.id=p.site_id "
                "WHERE pages_fts MATCH ? AND s.status IN ('working','unknown') ORDER BY rank LIMIT 400",
                (term.fts(),),
            )
        elif tag:
            rows = self.all(
                "SELECT p.id, p.url, p.title, p.text, p.depth, p.fetched_at, p.changed_at, s.id AS site_id, s.host, "
                "s.status, s.slow, s.incomplete, s.manual, s.reason, s.load_ms, s.last_check, -t.score AS rank "
                "FROM tags t JOIN pages p ON p.id=t.page_id JOIN sites s ON s.id=p.site_id "
                "WHERE t.key=? AND s.status IN ('working','unknown') ORDER BY t.score DESC LIMIT 400",
                (tag_key(tag),),
            )
        results = []
        for row in rows:
            text = zlib.decompress(row.pop("text")).decode("utf8")
            in_title = term.level(row["title"]) if term else 0
            in_url = term.level(readable(row["url"])) if term else 0
            in_text = term.level(text) if term else 0
            level = max(in_title, in_url, in_text)
            linked = []
            if term:
                linked = self._matching_links(row["id"], term)
                if not level and not linked:
                    continue
            row["level"] = level
            # The folder or page about the term beats a page that merely links to it.
            row["order"] = (
                -(in_url * 4 + in_title * 3 + in_text * 2 - (1 if linked else 0)),
                row["status"] != "working",
                row.pop("rank"),
            )
            row["snippet"] = (term.snippet(text) if term else None) or {
                "before": text[:220], "hit": "", "after": ""
            }
            row["links"] = linked
            results.append(row)
        results.sort(key=lambda item: item["order"])
        for row in results:
            row.pop("order")
        results = results[:limit]
        for row in results:
            row["tags"] = self.tags_of(row["site_id"], row["id"]) or self.tags_of(row["site_id"])
        return results

    def _matching_links(self, page_id: int, term: Term, limit: int = 6) -> list[dict[str, Any]]:
        """Folders and files on this page whose name or address has the term."""
        needle = f"%{term.words[0]}%"
        rows = self.all(
            "SELECT url, anchor, file FROM links WHERE page_id=? AND (lower(url) LIKE ? OR lower(anchor) LIKE ?) LIMIT 300",
            (page_id, needle, needle),
        )
        found = []
        for row in rows:
            level = max(term.level(row["anchor"]), term.level(readable(row["url"])))
            if level and not self.is_deleted(row["url"]):
                found.append((-level, row["file"], len(row["url"]), row))
        found.sort(key=lambda item: item[:3])
        return [item[3] for item in found[:limit]]

    def match_sites(self, term: Term, limit: int = 60, statuses: tuple[str, ...] = STATUSES) -> list[dict[str, Any]]:
        """Sites whose address, title, note or tag contains the term."""
        marks = ",".join("?" * len(statuses))
        compact = "".join(term.words)
        rows = self.all(
            f"SELECT s.* FROM sites s WHERE s.status IN ({marks}) AND (s.host LIKE ? OR s.title LIKE ? OR s.note LIKE ? "
            "OR s.id IN (SELECT site_id FROM tags WHERE page_id=0 AND key=?)) "
            "ORDER BY s.status='working' DESC, s.priority DESC LIMIT ?",
            (*statuses, f"%{compact}%", f"%{term.raw}%", f"%{term.raw}%", term.key, limit),
        )
        for row in rows:
            row["tags"] = self.tags_of(row["id"])
        return rows

    def unread(self, term: Term, limit: int = 20) -> list[dict[str, Any]]:
        """Links whose text or address has the term, but whose page we could not read."""
        rows = self.all(
            "SELECT q.url, q.state, q.hint, s.id AS site_id, s.host, s.status, s.reason FROM queue q "
            f"JOIN sites s ON s.host=q.host WHERE q.state IN ({FAILED},{SKIPPED},{PARKED}) "
            "AND s.status IN ('working','unknown') AND " + " AND ".join("q.hint LIKE ?" for _ in term.words) +
            " ORDER BY s.status='working' DESC, q.score DESC LIMIT 200",
            [f"%{word}%" for word in term.words],
        )
        found = []
        for row in rows:
            if not term.level(row.pop("hint")) or self.is_deleted(row["url"]):
                continue
            if row.pop("state") == SKIPPED:
                row["reason"] = "سایت در robots.txt خواسته است که این صفحه خودکار خوانده نشود"
            elif row["status"] == "working":
                row["reason"] = "این صفحه باز نشد یا محتوایش خوانده نشد"
            row["status"] = "unknown"
            row["tags"] = self.tags_of(row["site_id"])
            found.append(row)
        return found[:limit]

    def saved_page(self, page_id: int) -> dict[str, Any] | None:
        row = self.one(
            "SELECT p.id, p.url, p.title, p.text, p.words, p.fetched_at, p.changed_at, s.host, s.status "
            "FROM pages p JOIN sites s ON s.id=p.site_id WHERE p.id=?",
            (page_id,),
        )
        if row is None:
            return None
        row["text"] = zlib.decompress(row["text"]).decode("utf8")
        row["links"] = self.all("SELECT url, anchor, file FROM links WHERE page_id=? LIMIT 400", (page_id,))
        return row

    # -- connections -------------------------------------------------------

    def log_connections(self, rows: list[tuple[str, str, str, str, str, bool]]) -> None:
        """rows: (tool, purpose, host, ip, zone, ok)"""
        if not rows:
            return
        at = now()
        day = time.strftime("%Y-%m-%d", time.localtime(at))
        with self.write() as db:
            db.executemany(
                "INSERT INTO connections(day,tool,purpose,host,ip,zone,count,ok,last_at) VALUES(?,?,?,?,?,?,1,?,?) "
                "ON CONFLICT(day,tool,purpose,host,ip) DO UPDATE SET count=count+1, ok=ok+excluded.ok, "
                "last_at=excluded.last_at",
                [(day, tool, purpose, host, ip, zone, int(ok), at) for tool, purpose, host, ip, zone, ok in rows],
            )

    # -- initial database --------------------------------------------------

    def import_seed(self, path: Path) -> int:
        """Load data/seed/seed.tsv.gz once. Every entry starts as unverified."""
        signature = f"{path.stat().st_size}"
        if self.value("SELECT value FROM meta WHERE key='seed'") == signature:
            return 0
        added = 0
        with gzip.open(path, "rt", encoding="utf8") as lines, self.write() as db:
            for line in lines:
                parts = line.rstrip("\n").split("\t")
                if len(parts) < 3 or line.startswith("#"):
                    continue
                url, source, priority = parts[0], parts[1], int(parts[2])
                note = clean(parts[3]) if len(parts) > 3 else ""
                kind = parts[4] if len(parts) > 4 else ""
                if self.add_site(url, source, priority, note) is not None:
                    added += 1
                if kind == "directory":
                    db.execute(
                        "INSERT OR IGNORE INTO sources(url,kind,origin,added_at) VALUES(?,?,?,?)",
                        (normalize(url), "directory", source, now()),
                    )
                page = normalize(url)
                if page and page.split("/", 3)[3]:
                    self.enqueue(page, 0, priority, 0, note)
            db.execute("INSERT OR REPLACE INTO meta(key,value) VALUES('seed',?)", (signature,))
        return added

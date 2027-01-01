"""SQLite access. Every write passes one gate: no proven shutdown, no write."""
import gzip
import json
import os
import shutil
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from . import paths
from .extract import host_of, url_key
from .guard import now_ms
from .netinfo import clean_host, is_foreign_service, is_reserved
from .text import Term

HOUR = 3_600_000
CHUNK = 20_000      # links written per transaction; a giant listing must not lock the UI out


class Locked(RuntimeError):
    """A write was attempted while recording is not allowed."""


def create(path: Path = paths.DB, kind: str = "real") -> None:
    """First run: unpack the seed database (real) or an empty schema (test)."""
    if path.exists():
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(f".new{os.getpid()}")
    if kind == "real":
        with gzip.open(paths.SEED / "seed.db.gz") as src, open(temp, "wb") as dst:
            shutil.copyfileobj(src, dst)
    else:
        db = sqlite3.connect(temp)
        db.executescript((paths.PKG / "schema.sql").read_text("utf-8"))
        db.execute("INSERT INTO meta VALUES ('kind', ?), ('schema', '1')", (kind,))
        db.commit()
        db.close()
    try:
        os.link(temp, path)     # the UI may be doing the same; whoever is first wins
    except FileExistsError:
        pass
    finally:
        temp.unlink()


class Store:
    def __init__(self, path: Path = paths.DB, gate=None, settings: dict | None = None):
        self.db = sqlite3.connect(path, timeout=30, isolation_level=None, check_same_thread=False)
        self.db.row_factory = sqlite3.Row
        for pragma in ("journal_mode=WAL", "synchronous=NORMAL", "foreign_keys=ON", "busy_timeout=30000",
                       "cache_size=-65536", "temp_store=MEMORY", "journal_size_limit=67108864"):
            self.db.execute(f"PRAGMA {pragma}")
        self.gate, self.settings = gate, settings or {}
        row = self.db.execute("SELECT value FROM meta WHERE key='kind'").fetchone()
        self.real = not row or row[0] == "real"

    @contextmanager
    def write(self):
        if self.gate and not self.gate():
            raise Locked("recording is not allowed right now")
        self.db.execute("BEGIN IMMEDIATE")
        try:
            yield self.db
            self.db.execute("COMMIT")
        except BaseException:
            self.db.execute("ROLLBACK")
            raise

    def rows(self, sql: str, args=()) -> list[sqlite3.Row]:
        return self.db.execute(sql, args).fetchall()

    def one(self, sql: str, args=()):
        return self.db.execute(sql, args).fetchone()

    # --- permanent user decisions -------------------------------------------
    def is_deleted(self, url_or_host: str) -> bool:
        host = host_of(url_or_host) if "://" in url_or_host else clean_host(url_or_host)
        return bool(self.one(
            "SELECT 1 FROM user_overrides WHERE kind='delete' AND ((scope='domain' AND target=?) OR (scope='url' AND target=?))",
            (host, url_or_host)))

    def suppressed_tags(self, url_or_host: str) -> set[str]:
        host = host_of(url_or_host) if "://" in url_or_host else clean_host(url_or_host)
        return {r[0] for r in self.rows(
            "SELECT tag FROM user_overrides WHERE kind='wrong_tag' AND ((scope='domain' AND target=?) OR (scope='url' AND target=?))",
            (host, url_or_host))}

    # --- sites ---------------------------------------------------------------
    def add_site(self, db, value: str, source: str, priority: int = 0, title: str = "") -> int | None:
        """Existing or new site id. None for deleted, reserved or foreign-service names."""
        url = value if "://" in value else ""
        host = host_of(url) if url else clean_host(value)
        if not host or is_foreign_service(host) or self.is_deleted(host):
            return None
        if self.real and is_reserved(host):
            return None  # test names and private addresses never enter the real database
        db.execute("INSERT OR IGNORE INTO sites (host,title,source,priority,added_at) VALUES (?,?,?,?,?)",
                   (host, title[:200], source, priority, now_ms()))
        site_id = db.execute("SELECT id FROM sites WHERE host=?", (host,)).fetchone()[0]
        if url and url.split("//", 1)[1].partition("/")[2]:
            db.execute("INSERT OR IGNORE INTO site_urls VALUES (?,?,?)", (site_id, url, source))
        return site_id

    def save_check(self, db, site_id: int, status: str, reason: str, flags=(), load_ms=None, http_status=None,
                   final_url: str = "", attempts=(), via: str = "engine", title: str = "", at: int | None = None) -> None:
        now = at or now_ms()
        site = db.execute("SELECT * FROM sites WHERE id=?", (site_id,)).fetchone()
        if site is None or self.is_deleted(site["host"]):
            return
        db.execute("INSERT INTO check_history (site_id,checked_at,status,reason,flags,load_ms,http_status,final_url,attempts,via) "
                   "VALUES (?,?,?,?,?,?,?,?,?,?)",
                   (site_id, now, status, reason, ",".join(sorted(flags)), load_ms, http_status, final_url,
                    json.dumps(list(attempts), ensure_ascii=False), via))
        s, shown, why, marks = self.settings, status, reason, set(flags)
        streak = site["fail_streak"] + 1 if status == "unreachable" else 0
        wait = {"working": s.get("recheck_hours_working", 24) * HOUR, "unknown": s.get("recheck_hours_unknown", 6) * HOUR,
                "filtered": s.get("recheck_hours_filtered", 24) * HOUR}.get(status)
        if status == "unreachable":
            base = s.get("recheck_minutes_unreachable", 30) * 60_000
            wait = min(24 * HOUR, base * 2 ** min(streak - 1, 6))
            if site["status"] == "working" and streak < 2:
                # uptime-kuma's "pending": one failed round does not turn a site dead
                shown, wait = "working", 10 * 60_000
                marks.add("unstable")
                why = f"بار آخر باز نشد ({reason}). به‌زودی دوباره بررسی می‌شود"
        if db.execute("SELECT 1 FROM user_overrides WHERE kind='working' AND scope='domain' AND target=?", (site["host"],)).fetchone():
            if status != "working":
                why = f"با تأیید شما «کارکننده» است. نظر موتور: {reason}"
            shown = "working"
            marks.add("manual")
        db.execute("UPDATE sites SET status=?, reason=?, flags=?, load_ms=COALESCE(?,load_ms), checked_at=?, probed_at=?, fail_streak=?, "
                   "next_check_at=?, last_ok_at=CASE WHEN ?='working' THEN ? ELSE last_ok_at END, url=CASE WHEN ?<>'' THEN ? ELSE url END, "
                   "title=CASE WHEN ?<>'' THEN ? ELSE title END WHERE id=?",
                   (shown, why, ",".join(sorted(marks)), load_ms, now, now, streak, now + wait, status, now,
                    final_url if status == "working" else "", final_url, title[:200], title[:200], site_id))

    # --- pages ---------------------------------------------------------------
    def save_page(self, db, doc: dict) -> int | None:
        """Page, words, links and tags in one go. Unchanged pages are not rewritten.

        Beyond CHUNK links the caller adds the rest with add_links(); until then
        the checksum stays empty, so an interrupted page is read again.
        """
        if self.is_deleted(doc["url"]) or self.is_deleted(host_of(doc["url"])):
            return None
        site_id = self.add_site(db, host_of(doc["url"]), doc.get("source", "link"), 1)
        if site_id is None:
            return None
        old = db.execute("SELECT id, text_hash FROM pages WHERE url=?", (doc["url"],)).fetchone()
        if old and old["text_hash"] == doc["hash"]:
            db.execute("UPDATE pages SET fetched_at=?, load_ms=?, http_status=? WHERE id=?",
                       (doc["fetched_at"], doc["load_ms"], doc["status"], old["id"]))
            return old["id"]
        values = (site_id, doc["title"], doc["status"], doc["content_type"], doc["load_ms"], doc["bytes"], doc["depth"],
                  doc["hash"] if len(doc["links"]) <= CHUNK else "", int(doc["truncated"]), doc["via"], doc["fetched_at"])
        if old:
            page_id = old["id"]
            db.execute("DELETE FROM links WHERE page_id=?", (page_id,))
            db.execute("DELETE FROM pages_fts WHERE rowid=?", (page_id,))
            db.execute("DELETE FROM tags WHERE site_id=? AND page_id=?", (site_id, page_id))
            db.execute("UPDATE pages SET site_id=?,title=?,http_status=?,content_type=?,load_ms=?,bytes=?,depth=?,text_hash=?,truncated=?,"
                       "via=?,fetched_at=?,changed_at=? WHERE id=?", (*values, doc["fetched_at"], page_id))
        else:
            page_id = db.execute("INSERT INTO pages (url,site_id,title,http_status,content_type,load_ms,bytes,depth,text_hash,truncated,via,"
                                 "fetched_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", (doc["url"], *values)).lastrowid
        db.execute("INSERT INTO pages_fts (rowid,title,headings,body,joined,path) VALUES (?,?,?,?,?,?)",
                   (page_id, doc["title_n"], doc["headings_n"], doc["body_n"], doc["joined"], doc["path"]))
        self.add_links(db, page_id, doc["links"][:CHUNK])
        hidden = self.suppressed_tags(doc["url"])
        db.executemany("INSERT OR REPLACE INTO tags VALUES (?,?,?,?)",
                       ((site_id, page_id, t, s) for t, s in doc["tags"] if t not in hidden))
        return page_id

    @staticmethod
    def add_links(db, page_id: int, rows, digest: str = "") -> None:
        db.executemany("INSERT OR IGNORE INTO links (page_id,url,anchor,path,kind) VALUES (?,?,?,?,?)",
                       ((page_id, u, a, p, k) for u, a, p, k in rows))
        if digest:
            db.execute("UPDATE pages SET text_hash=? WHERE id=?", (digest, page_id))

    # --- choosing where to look ----------------------------------------------
    def related_sites(self, term: Term, routes: tuple[str, ...], limit: int = 400) -> list[sqlite3.Row]:
        """Sites whose name, title or tags speak for this term, best first."""
        likes = [f"%{t}%" for t in term.tokens if len(t) > 2] or ["\0"]
        named = " OR ".join("(s.host LIKE ? OR s.title LIKE ?)" for _ in likes)
        marks = ",".join("?" * (len(routes) + 1))
        return self.rows(
            f"SELECT s.*, ({named}) * 3 + (SELECT COUNT(DISTINCT t.tag) FROM tags t WHERE t.site_id=s.id AND t.tag IN ({marks})) AS affinity "
            f"FROM sites s WHERE s.status IN ('working','unknown','unverified') AND (({named}) OR s.id IN (SELECT site_id FROM tags WHERE tag IN ({marks}))) "
            f"ORDER BY affinity DESC, (s.status='working') DESC, s.priority DESC LIMIT ?",
            (*[x for k in likes for x in (k, k)], *routes, term.phrase, *[x for k in likes for x in (k, k)], *routes, term.phrase, limit))

    def indexed_links(self, term: Term, limit: int = 200) -> list[sqlite3.Row]:
        """Links already seen anywhere whose text or path carries the term."""
        return self.rows("SELECT l.url, l.anchor, p.url AS parent, p.depth FROM links_fts f JOIN links l ON l.id=f.rowid "
                         "JOIN pages p ON p.id=l.page_id WHERE links_fts MATCH ? AND l.kind='page' ORDER BY f.rank LIMIT ?", (term.fts(), limit))

    def add_frontier(self, db, job_id: int, items, state: int = 0) -> None:
        """items: (url, depth, priority, parent)."""
        db.executemany("INSERT OR IGNORE INTO frontier (job_id,url,host,depth,priority,parent,state) VALUES (?,?,?,?,?,?,?)",
                       ((job_id, u, host_of(u), d, p, parent, state) for u, d, p, parent in items if not self.is_deleted(host_of(u))))


__all__ = ["Store", "Locked", "create", "url_key"]

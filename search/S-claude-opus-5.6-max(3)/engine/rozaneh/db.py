"""SQLite storage. One writer, many readers, and a hard read-only switch.

While international connectivity is up (or unknown) the writer connection runs
with PRAGMA query_only=ON, so "records nothing" is enforced by SQLite itself
rather than by remembering to check a flag before every write.
"""

from __future__ import annotations

import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS sites (
  id INTEGER PRIMARY KEY,
  host TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',
  priority INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (status IN ('unverified','working','unknown','filtered','unreachable')),
  reason TEXT NOT NULL DEFAULT '',
  flags TEXT NOT NULL DEFAULT '',
  load_ms INTEGER,
  http_status INTEGER,
  working_url TEXT,
  last_check_at INTEGER,
  next_check_at INTEGER NOT NULL DEFAULT 0,
  fail_count INTEGER NOT NULL DEFAULT 0,
  needs_long_check INTEGER NOT NULL DEFAULT 0,
  added_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sites_due ON sites(needs_long_check, next_check_at, priority DESC);
CREATE INDEX IF NOT EXISTS sites_status ON sites(status, priority DESC, id);

CREATE TABLE IF NOT EXISTS seed_urls (
  url TEXT PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  title TEXT NOT NULL DEFAULT '',
  keywords TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS pages (
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  url TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  section TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  http_status INTEGER,
  status TEXT NOT NULL DEFAULT 'working',
  flags TEXT NOT NULL DEFAULT '',
  depth INTEGER NOT NULL DEFAULT 0,
  parent_url TEXT,
  content_hash TEXT NOT NULL DEFAULT '',
  text_len INTEGER NOT NULL DEFAULT 0,
  link_count INTEGER NOT NULL DEFAULT 0,
  marks TEXT NOT NULL DEFAULT '[]',
  via TEXT NOT NULL DEFAULT '',
  load_ms INTEGER,
  fetched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pages_site ON pages(site_id);
CREATE INDEX IF NOT EXISTS pages_hash ON pages(site_id, content_hash);

CREATE TABLE IF NOT EXISTS page_html (
  page_id INTEGER PRIMARY KEY REFERENCES pages(id) ON DELETE CASCADE,
  html BLOB NOT NULL
);

CREATE TABLE IF NOT EXISTS links (
  from_page INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  to_url TEXT NOT NULL,
  anchor TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (from_page, to_url)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS links_to ON links(to_url);

CREATE TABLE IF NOT EXISTS check_history (
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  checked_at INTEGER NOT NULL,
  url TEXT NOT NULL,
  status TEXT NOT NULL,
  reason TEXT NOT NULL,
  flags TEXT NOT NULL DEFAULT '',
  stage TEXT NOT NULL,
  http_status INTEGER,
  load_ms INTEGER
);
CREATE INDEX IF NOT EXISTS history_site ON check_history(site_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS tags (
  target TEXT NOT NULL CHECK (target IN ('site','page')),
  target_id INTEGER NOT NULL,
  tag TEXT NOT NULL,
  score REAL NOT NULL,
  PRIMARY KEY (target, target_id, tag)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS tags_tag ON tags(tag, target);

CREATE TABLE IF NOT EXISTS user_overrides (
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('deleted','working','wrong_tag')),
  scope TEXT NOT NULL CHECK (scope IN ('url','domain')),
  target TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (kind, scope, target, tag)
);

CREATE TABLE IF NOT EXISTS jobs (
  id INTEGER PRIMARY KEY,
  term TEXT NOT NULL,
  state TEXT NOT NULL,
  phase TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  options TEXT NOT NULL DEFAULT '{}',
  counters TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS frontier (
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  host TEXT NOT NULL,
  depth INTEGER NOT NULL,
  score REAL NOT NULL,
  state TEXT NOT NULL DEFAULT 'queued',
  parent_url TEXT,
  tries INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (job_id, url)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS frontier_next ON frontier(job_id, state, score DESC, depth);
CREATE INDEX IF NOT EXISTS frontier_host ON frontier(job_id, host, state);

CREATE TABLE IF NOT EXISTS job_hits (
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  depth INTEGER NOT NULL,
  found_at INTEGER NOT NULL,
  PRIMARY KEY (job_id, page_id)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS host_rules (
  host TEXT PRIMARY KEY,
  robots TEXT NOT NULL DEFAULT '',
  robots_at INTEGER NOT NULL DEFAULT 0,
  cooldown_until INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS sources (
  url TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  added_at INTEGER NOT NULL,
  read_at INTEGER,
  found INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS outgoing (
  day TEXT NOT NULL,
  tool TEXT NOT NULL,
  host TEXT NOT NULL,
  ip TEXT NOT NULL,
  port INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  hits INTEGER NOT NULL,
  bytes_in INTEGER NOT NULL,
  bytes_out INTEGER NOT NULL,
  last_at INTEGER NOT NULL,
  PRIMARY KEY (day, tool, host, ip, port, outcome)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE VIRTUAL TABLE IF NOT EXISTS sites_fts USING fts5(
  host_words, title, description, keywords, forms,
  tokenize = "unicode61 remove_diacritics 2"
);
CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
  title, url_words, section, anchors, body, forms,
  tokenize = "unicode61 remove_diacritics 2"
);
"""


class RecordingBlocked(Exception):
    """A write was attempted while recording is not allowed."""


def now() -> int:
    return int(time.time())


class Store:
    def __init__(self, path: Path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._readers = threading.local()
        self._writer = sqlite3.connect(
            self.path, check_same_thread=False, isolation_level=None, timeout=60
        )
        self._writer.row_factory = sqlite3.Row
        for pragma in (
            "journal_mode=WAL", "synchronous=NORMAL", "foreign_keys=ON",
            "cache_size=-65536", "temp_store=MEMORY",
        ):
            self._writer.execute(f"PRAGMA {pragma}")
        self._writer.executescript(SCHEMA)
        self.writable = True

    def set_writable(self, allowed: bool) -> None:
        with self._lock:
            self._writer.execute(f"PRAGMA query_only={'OFF' if allowed else 'ON'}")
            self.writable = allowed

    @contextmanager
    def write(self):
        """Transaction on the single writer connection."""
        with self._lock:
            if not self.writable:
                raise RecordingBlocked()
            self._writer.execute("BEGIN IMMEDIATE")
            try:
                yield self._writer
            except BaseException:
                self._writer.execute("ROLLBACK")
                raise
            self._writer.execute("COMMIT")

    def reader(self) -> sqlite3.Connection:
        conn = getattr(self._readers, "conn", None)
        if conn is None:
            conn = sqlite3.connect(
                f"{self.path.resolve().as_uri()}?mode=ro", uri=True, timeout=60,
                check_same_thread=False,
            )
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA cache_size=-32768")
            self._readers.conn = conn
        return conn

    def all(self, sql: str, params=()) -> list[sqlite3.Row]:
        return self.reader().execute(sql, params).fetchall()

    def one(self, sql: str, params=()) -> sqlite3.Row | None:
        return self.reader().execute(sql, params).fetchone()

    def value(self, sql: str, params=(), default=None):
        row = self.one(sql, params)
        return default if row is None or row[0] is None else row[0]

    def close(self) -> None:
        with self._lock:
            self._writer.close()

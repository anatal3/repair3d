"""SQLite storage and the write gate.

Every change to the database goes through ``Database.write()``. That method asks
the gate whether a shutdown is confirmed, both when the transaction opens and
again just before it commits. If international connectivity is detected in
between, the transaction is rolled back. There is no switch that disables this.
"""
from __future__ import annotations

import json
import sqlite3
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Callable, Iterable, Iterator

from . import config

SCHEMA = """
CREATE TABLE sites(
  id INTEGER PRIMARY KEY,
  host TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  title TEXT, descr TEXT,
  source TEXT NOT NULL,
  rank INTEGER NOT NULL DEFAULT 10,
  status TEXT NOT NULL DEFAULT 'unverified'
    CHECK(status IN('unverified','working','unknown','filtered','unreachable')),
  forced INTEGER NOT NULL DEFAULT 0,
  slow INTEGER NOT NULL DEFAULT 0,
  incomplete INTEGER NOT NULL DEFAULT 0,
  reason TEXT, load_ms INTEGER, checked_at INTEGER,
  stage INTEGER NOT NULL DEFAULT 0,
  fails INTEGER NOT NULL DEFAULT 0,
  next_check INTEGER NOT NULL DEFAULT 0,
  found_on TEXT, added_at INTEGER NOT NULL
);
CREATE INDEX sites_due ON sites(next_check, rank DESC);
CREATE INDEX sites_status ON sites(status, rank DESC);

-- Curated addresses deeper than a home page, such as …/pypi/simple/.
CREATE TABLE entries(
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  url TEXT NOT NULL UNIQUE, title TEXT
);

CREATE TABLE pages(
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  key TEXT NOT NULL UNIQUE,
  url TEXT NOT NULL,
  title TEXT, text TEXT NOT NULL DEFAULT '', sections TEXT NOT NULL DEFAULT '[]',
  kind TEXT NOT NULL DEFAULT 'page',
  depth INTEGER, parent TEXT, http_status INTEGER, load_ms INTEGER,
  hash TEXT, fetched_at INTEGER NOT NULL, changed_at INTEGER NOT NULL
);
CREATE INDEX pages_site ON pages(site_id);

CREATE TABLE links(
  id INTEGER PRIMARY KEY,
  page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  key TEXT NOT NULL, url TEXT NOT NULL, host TEXT NOT NULL, anchor TEXT,
  UNIQUE(page_id, key)
);
CREATE INDEX links_host ON links(host);

CREATE TABLE check_history(
  id INTEGER PRIMARY KEY,
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  url TEXT NOT NULL, status TEXT NOT NULL,
  slow INTEGER NOT NULL DEFAULT 0, incomplete INTEGER NOT NULL DEFAULT 0,
  reason TEXT, load_ms INTEGER, checked_at INTEGER NOT NULL,
  origin TEXT NOT NULL, attempts TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX history_site ON check_history(site_id, checked_at DESC);

CREATE TABLE tags(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, category TEXT);
CREATE TABLE page_tags(
  page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id), score REAL NOT NULL,
  PRIMARY KEY(page_id, tag_id)) WITHOUT ROWID;
CREATE TABLE site_tags(
  site_id INTEGER NOT NULL REFERENCES sites(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id), score REAL NOT NULL,
  PRIMARY KEY(site_id, tag_id)) WITHOUT ROWID;
CREATE INDEX site_tags_tag ON site_tags(tag_id);

-- Permanent. Nothing in the program deletes a 'delete' or 'wrong_tag' row.
CREATE TABLE user_overrides(
  id INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN('delete','wrong_tag','mark_working')),
  scope TEXT NOT NULL CHECK(scope IN('url','domain')),
  target TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL,
  UNIQUE(kind, scope, target, tag)
);

CREATE TABLE sources(
  id INTEGER PRIMARY KEY, url TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL CHECK(kind IN('url','directory')),
  state TEXT NOT NULL DEFAULT 'waiting', found INTEGER NOT NULL DEFAULT 0,
  note TEXT, added_at INTEGER NOT NULL, extracted_at INTEGER
);

CREATE TABLE jobs(
  id INTEGER PRIMARY KEY, term TEXT NOT NULL, term_norm TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN('running','paused','done','stopped','failed')),
  note TEXT, settings TEXT NOT NULL,
  scanned INTEGER NOT NULL DEFAULT 0, errors INTEGER NOT NULL DEFAULT 0,
  robots INTEGER NOT NULL DEFAULT 0, sites_hit INTEGER NOT NULL DEFAULT 0,
  pages_hit INTEGER NOT NULL DEFAULT 0, seeds_at INTEGER NOT NULL DEFAULT 0,
  bertina TEXT, current TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, ended_at INTEGER
);
CREATE INDEX jobs_term ON jobs(term_norm, id DESC);
CREATE TABLE queue(
  id INTEGER PRIMARY KEY,
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  key TEXT NOT NULL, url TEXT NOT NULL, host TEXT NOT NULL,
  depth INTEGER NOT NULL, priority INTEGER NOT NULL,
  parent TEXT, anchor TEXT,
  state INTEGER NOT NULL DEFAULT 0, -- 0 waiting, 1 in flight, 2 done, 3 failed, 4 skipped
  tries INTEGER NOT NULL DEFAULT 0, not_before INTEGER NOT NULL DEFAULT 0,
  UNIQUE(job_id, key)
);
CREATE INDEX queue_next ON queue(job_id, state, priority DESC, id);
CREATE INDEX queue_host ON queue(job_id, host);
CREATE TABLE job_hits(
  job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  page_id INTEGER NOT NULL REFERENCES pages(id) ON DELETE CASCADE,
  found_at INTEGER NOT NULL, PRIMARY KEY(job_id, page_id)) WITHOUT ROWID;

CREATE TABLE egress(
  tool TEXT NOT NULL, host TEXT NOT NULL, ip TEXT NOT NULL, port INTEGER NOT NULL,
  outcome TEXT NOT NULL, hits INTEGER NOT NULL, bytes INTEGER NOT NULL,
  first_at INTEGER NOT NULL, last_at INTEGER NOT NULL,
  PRIMARY KEY(tool, host, ip, port, outcome)) WITHOUT ROWID;
CREATE INDEX egress_last ON egress(last_at DESC);

CREATE TABLE settings(key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;

CREATE VIRTUAL TABLE pages_fts USING fts5(title, heads, body, path,
  content='', contentless_delete=1, tokenize="unicode61 remove_diacritics 2");
CREATE VIRTUAL TABLE links_fts USING fts5(anchor, path,
  content='', contentless_delete=1, tokenize="unicode61 remove_diacritics 2");
CREATE VIRTUAL TABLE sites_fts USING fts5(host, title, descr, tags,
  content='', contentless_delete=1, tokenize="unicode61 remove_diacritics 2");

-- Deleting a row always removes it from the matching index as well.
CREATE TRIGGER pages_gone AFTER DELETE ON pages BEGIN
  DELETE FROM pages_fts WHERE rowid = old.id; END;
CREATE TRIGGER links_gone AFTER DELETE ON links BEGIN
  DELETE FROM links_fts WHERE rowid = old.id; END;
CREATE TRIGGER sites_gone AFTER DELETE ON sites BEGIN
  DELETE FROM sites_fts WHERE rowid = old.id; END;
"""


def now() -> int:
    return int(time.time())


class GateClosed(RuntimeError):
    """Raised instead of writing whenever a shutdown is not confirmed."""


class Database:
    def __init__(self, path: Path | str, gate: Callable[[], str]):
        self.path = Path(path)
        self.gate = gate
        self._local = threading.local()

    # -- connections ------------------------------------------------------
    def conn(self) -> sqlite3.Connection:
        existing = getattr(self._local, "conn", None)
        if existing is None:
            if not self.path.exists():
                raise FileNotFoundError(self.path)
            existing = connect(self.path)
            self._local.conn = existing
        return existing

    def close(self) -> None:
        existing = getattr(self._local, "conn", None)
        if existing is not None:
            existing.close()
            self._local.conn = None

    # -- reading ----------------------------------------------------------
    def all(self, sql: str, args: Iterable = ()) -> list[sqlite3.Row]:
        return self.conn().execute(sql, tuple(args)).fetchall()

    def one(self, sql: str, args: Iterable = ()) -> sqlite3.Row | None:
        return self.conn().execute(sql, tuple(args)).fetchone()

    def value(self, sql: str, args: Iterable = ()):
        row = self.one(sql, args)
        return row[0] if row else None

    # -- writing ----------------------------------------------------------
    @contextmanager
    def write(self) -> Iterator[sqlite3.Connection]:
        self._require_shutdown()
        conn = self.conn()
        if conn.in_transaction:  # nested use joins the outer transaction
            yield conn
            return
        conn.execute("BEGIN IMMEDIATE")
        try:
            yield conn
            self._require_shutdown()
            conn.execute("COMMIT")
        except BaseException:
            if conn.in_transaction:
                conn.execute("ROLLBACK")
            raise

    def _require_shutdown(self) -> None:
        state = self.gate()
        if state != "shutdown":
            raise GateClosed(state)

    # -- settings ---------------------------------------------------------
    def settings(self) -> dict:
        stored = {r["key"]: json.loads(r["value"]) for r in self.all("SELECT key, value FROM settings")}
        return {**config.DEFAULTS, **{k: v for k, v in stored.items() if k in config.DEFAULTS}}

    def save_settings(self, raw: dict) -> dict:
        clean = config.clean_settings(raw)
        with self.write() as c:
            c.executemany(
                "INSERT INTO settings(key, value) VALUES(?, ?) "
                "ON CONFLICT(key) DO UPDATE SET value = excluded.value",
                [(k, json.dumps(v)) for k, v in clean.items()],
            )
        return self.settings()


def connect(path: Path | str) -> sqlite3.Connection:
    conn = sqlite3.connect(path, isolation_level=None, timeout=60)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA busy_timeout = 60000")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.execute("PRAGMA temp_store = MEMORY")
    conn.execute("PRAGMA cache_size = -65536")
    return conn


def create(path: Path) -> sqlite3.Connection:
    """Create an empty database. Installation only; refuses to touch an existing one."""
    if path.exists():
        raise FileExistsError(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = connect(path)
    conn.execute("PRAGMA journal_mode = WAL")
    conn.executescript(SCHEMA)
    return conn

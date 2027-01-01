-- Roozaneh local database. One SQLite file, shared by the Python engine and the
-- Next.js UI (WAL mode). Times are epoch milliseconds.

CREATE TABLE IF NOT EXISTS meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sites (
  id            INTEGER PRIMARY KEY,
  host          TEXT NOT NULL UNIQUE,
  title         TEXT NOT NULL DEFAULT '',
  url           TEXT NOT NULL DEFAULT '',
  source        TEXT NOT NULL DEFAULT '',
  status        TEXT NOT NULL DEFAULT 'unverified'
                CHECK (status IN ('unverified','working','unknown','unreachable','filtered')),
  reason        TEXT NOT NULL DEFAULT '',
  flags         TEXT NOT NULL DEFAULT '',
  load_ms       INTEGER,
  checked_at    INTEGER,
  last_ok_at    INTEGER,
  probed_at     INTEGER,
  fail_streak   INTEGER NOT NULL DEFAULT 0,
  next_check_at INTEGER,
  priority      INTEGER NOT NULL DEFAULT 0,
  added_at      INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sites_status ON sites (status, priority DESC, id);
CREATE INDEX IF NOT EXISTS sites_due ON sites (next_check_at) WHERE next_check_at IS NOT NULL;

-- Extra entry points of a site (a mirror's /pypi folder, a page you added).
CREATE TABLE IF NOT EXISTS site_urls (
  site_id INTEGER NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
  url     TEXT NOT NULL,
  source  TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (site_id, url)
) WITHOUT ROWID;

CREATE TABLE IF NOT EXISTS pages (
  id           INTEGER PRIMARY KEY,
  url          TEXT NOT NULL UNIQUE,
  site_id      INTEGER NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
  title        TEXT NOT NULL DEFAULT '',
  http_status  INTEGER,
  content_type TEXT NOT NULL DEFAULT '',
  load_ms      INTEGER,
  bytes        INTEGER,
  depth        INTEGER NOT NULL DEFAULT 0,
  text_hash    TEXT NOT NULL DEFAULT '',
  truncated    INTEGER NOT NULL DEFAULT 0,
  via          TEXT NOT NULL DEFAULT 'scrapy',
  fetched_at   INTEGER NOT NULL,
  changed_at   INTEGER
);
CREATE INDEX IF NOT EXISTS pages_site ON pages (site_id);

-- rowid = pages.id. "joined" holds half-space words written together, so
-- کتاب‌خانه is found by کتابخانه as well as کتاب خانه.
CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5 (
  title, headings, body, joined, path,
  tokenize = "unicode61 remove_diacritics 2"
);

CREATE TABLE IF NOT EXISTS links (
  id      INTEGER PRIMARY KEY,
  page_id INTEGER NOT NULL REFERENCES pages (id) ON DELETE CASCADE,
  url     TEXT NOT NULL,
  anchor  TEXT NOT NULL DEFAULT '',
  path    TEXT NOT NULL DEFAULT '',
  kind    TEXT NOT NULL DEFAULT 'page' CHECK (kind IN ('page','file')),
  UNIQUE (page_id, url)
);
CREATE INDEX IF NOT EXISTS links_url ON links (url);

CREATE VIRTUAL TABLE IF NOT EXISTS links_fts USING fts5 (
  anchor, path, content = 'links', content_rowid = 'id',
  tokenize = "unicode61 remove_diacritics 2"
);
CREATE TRIGGER IF NOT EXISTS links_ai AFTER INSERT ON links BEGIN
  INSERT INTO links_fts (rowid, anchor, path) VALUES (new.id, new.anchor, new.path);
END;
CREATE TRIGGER IF NOT EXISTS links_ad AFTER DELETE ON links BEGIN
  INSERT INTO links_fts (links_fts, rowid, anchor, path) VALUES ('delete', old.id, old.anchor, old.path);
END;
CREATE TRIGGER IF NOT EXISTS pages_ad AFTER DELETE ON pages BEGIN
  DELETE FROM pages_fts WHERE rowid = old.id;
END;

CREATE TABLE IF NOT EXISTS check_history (
  id          INTEGER PRIMARY KEY,
  site_id     INTEGER NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
  checked_at  INTEGER NOT NULL,
  status      TEXT NOT NULL,
  reason      TEXT NOT NULL DEFAULT '',
  flags       TEXT NOT NULL DEFAULT '',
  load_ms     INTEGER,
  http_status INTEGER,
  final_url   TEXT NOT NULL DEFAULT '',
  attempts    TEXT NOT NULL DEFAULT '[]',
  via         TEXT NOT NULL DEFAULT 'engine'
);
CREATE INDEX IF NOT EXISTS history_site ON check_history (site_id, checked_at DESC);

-- page_id 0 = tag that came with the seed data for the whole site.
CREATE TABLE IF NOT EXISTS tags (
  site_id INTEGER NOT NULL REFERENCES sites (id) ON DELETE CASCADE,
  page_id INTEGER NOT NULL DEFAULT 0,
  tag     TEXT NOT NULL,
  score   REAL NOT NULL DEFAULT 1,
  PRIMARY KEY (site_id, page_id, tag)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS tags_tag ON tags (tag);

-- Permanent. Nothing in the engine ever deletes a row from this table.
CREATE TABLE IF NOT EXISTS user_overrides (
  id         INTEGER PRIMARY KEY,
  kind       TEXT NOT NULL CHECK (kind IN ('delete','wrong_tag','working')),
  scope      TEXT NOT NULL CHECK (scope IN ('url','domain')),
  target     TEXT NOT NULL,
  tag        TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (kind, scope, target, tag)
);

CREATE TABLE IF NOT EXISTS sources (
  id          INTEGER PRIMARY KEY,
  url         TEXT NOT NULL UNIQUE,
  kind        TEXT NOT NULL CHECK (kind IN ('bertina','directory','list','search')),
  title       TEXT NOT NULL DEFAULT '',
  added_at    INTEGER NOT NULL DEFAULT 0,
  last_run_at INTEGER,
  last_result TEXT NOT NULL DEFAULT '',
  links_found INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS jobs (
  id          INTEGER PRIMARY KEY,
  kind        TEXT NOT NULL CHECK (kind IN ('search','verify','extract')),
  term        TEXT NOT NULL DEFAULT '',
  params      TEXT NOT NULL DEFAULT '{}',
  state       TEXT NOT NULL DEFAULT 'queued'
              CHECK (state IN ('queued','running','paused','done','stopped','failed')),
  want        TEXT NOT NULL DEFAULT 'run' CHECK (want IN ('run','pause','stop')),
  phase       TEXT NOT NULL DEFAULT '',
  fed         INTEGER NOT NULL DEFAULT 0,
  pages       INTEGER NOT NULL DEFAULT 0,
  hits        INTEGER NOT NULL DEFAULT 0,
  max_depth   INTEGER NOT NULL DEFAULT 0,
  message     TEXT NOT NULL DEFAULT '',
  created_at  INTEGER NOT NULL,
  started_at  INTEGER,
  finished_at INTEGER
);
CREATE INDEX IF NOT EXISTS jobs_state ON jobs (state, kind);

-- state: 0 waiting, 2 opened, 3 failed, 4 skipped, 5 below the depth limit (kept for "go deeper")
CREATE TABLE IF NOT EXISTS frontier (
  job_id   INTEGER NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  url      TEXT NOT NULL,
  host     TEXT NOT NULL,
  depth    INTEGER NOT NULL,
  priority INTEGER NOT NULL,
  state    INTEGER NOT NULL DEFAULT 0,
  parent   TEXT NOT NULL DEFAULT '',
  note     TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (job_id, url)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS frontier_next ON frontier (job_id, state, priority DESC, depth);

CREATE TABLE IF NOT EXISTS hits (
  id       INTEGER PRIMARY KEY,
  job_id   INTEGER NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  url      TEXT NOT NULL,
  page_url TEXT NOT NULL DEFAULT '',
  kind     TEXT NOT NULL,
  depth    INTEGER NOT NULL DEFAULT 0,
  trail    TEXT NOT NULL DEFAULT '[]',
  found_at INTEGER NOT NULL,
  UNIQUE (job_id, url)
);

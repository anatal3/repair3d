"""SQLite + FTS5 storage layer for the Shutdown-Only Intranet Search Engine.

Implements:
- `pages_fts` (SQLite FTS5 virtual table)
- `sites`, `pages`, `links`, `check_history`, `tags`, `user_overrides`
- `crawl_jobs`, `crawl_queue` (for pause/resume deep search)
- `connection_audit` (honest log of every outgoing network connection)
- `settings` (explicit domestic DNS resolvers & rate-limit configuration)
- Permanent override precedence:
  * `delete`: purges URL/domain and blocks it from ever returning
  * `wrong_tag`: permanently suppresses `#tag` for that URL or domain
  * `mark_working`: permanently overrides verification engine status to `working`
"""

from __future__ import annotations
import hashlib
import json
import sqlite3
import time
from pathlib import Path
from urllib.parse import urlparse, urlunparse, parse_qsl, urlencode

from engine.normalizer import build_fts_index_text, normalize_persian_english, normalize_zwnj_variants

DEFAULT_SQLITE_PATH = Path(__file__).resolve().parent.parent / "data" / "intranet_search.db"

TRACKING_PARAMS = {
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "fbclid", "gclid", "ref", "yclid", "_hsenc", "_hsmi",
}


def utc_now_iso() -> str:
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def extract_domain(url: str) -> str:
    try:
        parsed = urlparse(url if "://" in url else f"https://{url}")
        host = (parsed.hostname or "").strip().lower()
        if host.startswith("www."):
            host = host[4:]
        if parsed.port and parsed.port not in (80, 443):
            return f"{host}:{parsed.port}"
        return host
    except Exception:
        return ""


def canonicalize_url(url: str, keep_fragment: bool = False) -> str:
    """Normalize URL for deduplication and loop avoidance."""
    raw = (url or "").strip()
    if not raw:
        return ""
    if "://" not in raw:
        raw = f"https://{raw}"
    parsed = urlparse(raw)
    scheme = (parsed.scheme or "https").lower()
    if scheme not in ("http", "https"):
        return ""
    netloc = (parsed.netloc or "").lower()
    if netloc.endswith(":80") and scheme == "http":
        netloc = netloc[:-3]
    elif netloc.endswith(":443") and scheme == "https":
        netloc = netloc[:-4]

    path = parsed.path or "/"
    # Collapse duplicate slashes
    while "//" in path:
        path = path.replace("//", "/")

    # Filter tracking query parameters and sort remaining
    filtered_q = [
        (k, v)
        for k, v in parse_qsl(parsed.query, keep_blank_values=False)
        if k.lower() not in TRACKING_PARAMS
    ]
    filtered_q.sort()
    query_str = urlencode(filtered_q)
    fragment = parsed.fragment if keep_fragment else ""
    return urlunparse((scheme, netloc, path, "", query_str, fragment))


SCHEMA_SQL = """
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;

CREATE TABLE IF NOT EXISTS sites (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    url TEXT NOT NULL UNIQUE,
    canonical_domain TEXT NOT NULL,
    title TEXT DEFAULT '',
    description TEXT DEFAULT '',
    source_origin TEXT NOT NULL DEFAULT 'seed',
    is_directory INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'unverified',
    status_reason TEXT DEFAULT 'در انتظار بررسی اولیه',
    last_http_status INTEGER DEFAULT 0,
    last_load_time_ms INTEGER DEFAULT 0,
    last_resolved_ip TEXT DEFAULT '',
    last_resolver_used TEXT DEFAULT '',
    last_checked_at TEXT DEFAULT '',
    next_check_at TEXT DEFAULT '',
    check_count INTEGER NOT NULL DEFAULT 0,
    discovered_from TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sites_domain ON sites(canonical_domain);
CREATE INDEX IF NOT EXISTS idx_sites_status ON sites(status);
CREATE INDEX IF NOT EXISTS idx_sites_next_check ON sites(next_check_at);

CREATE TABLE IF NOT EXISTS pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site_id INTEGER,
    url TEXT NOT NULL UNIQUE,
    canonical_url TEXT NOT NULL,
    domain TEXT NOT NULL,
    title TEXT DEFAULT '',
    section_title TEXT DEFAULT '',
    exact_section_url TEXT DEFAULT '',
    sections_json TEXT DEFAULT '[]',
    normalized_text TEXT NOT NULL DEFAULT '',
    raw_excerpt TEXT DEFAULT '',
    word_count INTEGER NOT NULL DEFAULT 0,
    http_status INTEGER DEFAULT 200,
    load_time_ms INTEGER DEFAULT 0,
    content_hash TEXT DEFAULT '',
    has_broken_assets INTEGER NOT NULL DEFAULT 0,
    is_slow INTEGER NOT NULL DEFAULT 0,
    crawled_at TEXT NOT NULL,
    FOREIGN KEY(site_id) REFERENCES sites(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_pages_domain ON pages(domain);
CREATE INDEX IF NOT EXISTS idx_pages_site_id ON pages(site_id);

CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(
    page_id UNINDEXED,
    url UNINDEXED,
    domain UNINDEXED,
    title,
    section_title,
    fts_body,
    tags_text,
    tokenize = 'unicode61'
);

CREATE TABLE IF NOT EXISTS links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    from_page_id INTEGER,
    from_url TEXT NOT NULL,
    to_url TEXT NOT NULL,
    to_domain TEXT NOT NULL,
    anchor_text TEXT DEFAULT '',
    depth INTEGER NOT NULL DEFAULT 0,
    discovered_at TEXT NOT NULL,
    UNIQUE(from_url, to_url),
    FOREIGN KEY(from_page_id) REFERENCES pages(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_links_to_domain ON links(to_domain);

CREATE TABLE IF NOT EXISTS check_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    site_id INTEGER,
    url TEXT NOT NULL,
    status TEXT NOT NULL,
    reason TEXT NOT NULL,
    http_status INTEGER DEFAULT 0,
    load_time_ms INTEGER DEFAULT 0,
    resolved_ip TEXT DEFAULT '',
    resolver_used TEXT DEFAULT '',
    tool_used TEXT DEFAULT '',
    checked_at TEXT NOT NULL,
    FOREIGN KEY(site_id) REFERENCES sites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_check_history_site ON check_history(site_id, checked_at DESC);

CREATE TABLE IF NOT EXISTS tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    target_url TEXT NOT NULL,
    domain TEXT NOT NULL,
    tag TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'ahocorasick',
    created_at TEXT NOT NULL,
    UNIQUE(target_url, tag)
);

CREATE INDEX IF NOT EXISTS idx_tags_url ON tags(target_url);
CREATE INDEX IF NOT EXISTS idx_tags_domain ON tags(domain);
CREATE INDEX IF NOT EXISTS idx_tags_tag ON tags(tag);

CREATE TABLE IF NOT EXISTS user_overrides (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scope_type TEXT NOT NULL CHECK(scope_type IN ('url', 'domain')),
    scope_value TEXT NOT NULL,
    override_type TEXT NOT NULL CHECK(override_type IN ('delete', 'wrong_tag', 'mark_working')),
    tag_value TEXT NOT NULL DEFAULT '',
    note TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    UNIQUE(scope_type, scope_value, override_type, tag_value)
);

CREATE INDEX IF NOT EXISTS idx_overrides_lookup ON user_overrides(scope_type, scope_value, override_type);

CREATE TABLE IF NOT EXISTS crawl_jobs (
    id TEXT PRIMARY KEY,
    query TEXT NOT NULL,
    normalized_query TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running',
    max_depth INTEGER NOT NULL DEFAULT 4,
    max_pages INTEGER NOT NULL DEFAULT 40,
    pages_scanned INTEGER NOT NULL DEFAULT 0,
    matches_found INTEGER NOT NULL DEFAULT 0,
    stop_on_first_exact INTEGER NOT NULL DEFAULT 0,
    bertina_checked INTEGER NOT NULL DEFAULT 0,
    warnings_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS crawl_queue (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    job_id TEXT NOT NULL,
    url TEXT NOT NULL,
    depth INTEGER NOT NULL DEFAULT 0,
    priority INTEGER NOT NULL DEFAULT 100,
    discovered_from TEXT DEFAULT '',
    visited INTEGER NOT NULL DEFAULT 0,
    matched INTEGER NOT NULL DEFAULT 0,
    visited_at TEXT DEFAULT '',
    UNIQUE(job_id, url),
    FOREIGN KEY(job_id) REFERENCES crawl_jobs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_crawl_queue_next ON crawl_queue(job_id, visited, priority ASC, depth ASC);

CREATE TABLE IF NOT EXISTS connection_audit (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    timestamp TEXT NOT NULL,
    tool TEXT NOT NULL,
    destination TEXT NOT NULL,
    resolved_ip TEXT DEFAULT '',
    resolver_used TEXT DEFAULT '',
    purpose TEXT DEFAULT '',
    status TEXT NOT NULL,
    latency_ms INTEGER DEFAULT 0,
    notes TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
"""


class IntranetDB:
    """SQLite + FTS5 repository with strict read-only lock support."""

    def __init__(self, db_path: Path | str = DEFAULT_SQLITE_PATH, readonly: bool = False) -> None:
        self.db_path = Path(db_path)
        self.readonly = readonly
        if not readonly:
            self.db_path.parent.mkdir(parents=True, exist_ok=True)

    def connect(self) -> sqlite3.Connection:
        if self.readonly and self.db_path.exists():
            uri = f"file:{self.db_path.as_posix()}?mode=ro"
            conn = sqlite3.connect(uri, uri=True, timeout=15.0)
        else:
            conn = sqlite3.connect(str(self.db_path), timeout=15.0)
        conn.row_factory = sqlite3.Row
        return conn

    def init_schema(self) -> None:
        if self.readonly:
            raise PermissionError("Database is opened in read-only mode (International connectivity guard).")
        with self.connect() as conn:
            conn.executescript(SCHEMA_SQL)

    # -------------------------
    # Settings & Audit Logging
    # -------------------------
    def get_setting(self, key: str, default=None):
        if not self.db_path.exists():
            return default
        with self.connect() as conn:
            row = conn.execute("SELECT value_json FROM settings WHERE key = ?", (key,)).fetchone()
            if not row:
                return default
            try:
                return json.loads(row["value_json"])
            except Exception:
                return default

    def set_setting(self, key: str, value) -> None:
        if self.readonly:
            raise PermissionError("Recording disabled while international internet is active.")
        now = utc_now_iso()
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO settings(key, value_json, updated_at)
                VALUES(?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
                """,
                (key, json.dumps(value, ensure_ascii=False), now),
            )

    def log_connection(
        self,
        tool: str,
        destination: str,
        resolved_ip: str = "",
        resolver_used: str = "",
        purpose: str = "",
        status: str = "ok",
        latency_ms: int = 0,
        notes: str = "",
    ) -> None:
        if self.readonly:
            return
        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO connection_audit(timestamp, tool, destination, resolved_ip, resolver_used, purpose, status, latency_ms, notes)
                VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (utc_now_iso(), tool, destination, resolved_ip, resolver_used, purpose, status, int(latency_ms), notes),
            )

    def list_connections(self, limit: int = 80) -> list[dict]:
        if not self.db_path.exists():
            return []
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM connection_audit ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    # -------------------------
    # User Overrides (Permanent)
    # -------------------------
    def is_deleted(self, url: str, conn: sqlite3.Connection | None = None) -> bool:
        canon = canonicalize_url(url)
        dom = extract_domain(canon or url)
        own_conn = conn is None
        c = self.connect() if own_conn else conn
        assert c is not None
        try:
            row = c.execute(
                """
                SELECT 1 FROM user_overrides
                WHERE override_type = 'delete'
                  AND ((scope_type = 'url' AND scope_value = ?) OR (scope_type = 'domain' AND scope_value = ?))
                LIMIT 1
                """,
                (canon, dom),
            ).fetchone()
            return row is not None
        finally:
            if own_conn:
                c.close()

    def is_marked_working(self, url: str, conn: sqlite3.Connection | None = None) -> bool:
        canon = canonicalize_url(url)
        dom = extract_domain(canon or url)
        own_conn = conn is None
        c = self.connect() if own_conn else conn
        assert c is not None
        try:
            row = c.execute(
                """
                SELECT 1 FROM user_overrides
                WHERE override_type = 'mark_working'
                  AND ((scope_type = 'url' AND scope_value = ?) OR (scope_type = 'domain' AND scope_value = ?))
                LIMIT 1
                """,
                (canon, dom),
            ).fetchone()
            return row is not None
        finally:
            if own_conn:
                c.close()

    def get_suppressed_tags(self, url: str, conn: sqlite3.Connection | None = None) -> set[str]:
        canon = canonicalize_url(url)
        dom = extract_domain(canon or url)
        own_conn = conn is None
        c = self.connect() if own_conn else conn
        assert c is not None
        try:
            rows = c.execute(
                """
                SELECT tag_value FROM user_overrides
                WHERE override_type = 'wrong_tag'
                  AND ((scope_type = 'url' AND scope_value = ?) OR (scope_type = 'domain' AND scope_value = ?))
                """,
                (canon, dom),
            ).fetchall()
            return {r["tag_value"] for r in rows if r["tag_value"]}
        finally:
            if own_conn:
                c.close()

    def apply_override(
        self,
        override_type: str,
        target_url: str,
        scope_type: str = "domain",
        tag_value: str = "",
        note: str = "",
    ) -> dict:
        if self.readonly:
            raise PermissionError("امکان تغییر پایگاه‌داده در زمان برقراری اینترنت بین‌الملل وجود ندارد.")

        canon_url = canonicalize_url(target_url)
        dom = extract_domain(canon_url or target_url)
        scope_val = canon_url if scope_type == "url" else dom
        if not scope_val:
            raise ValueError("آدرس یا دامنهٔ نامعتبر است.")

        norm_tag = normalize_persian_english(tag_value).lstrip("#").replace(" ", "-") if tag_value else ""
        now = utc_now_iso()

        with self.connect() as conn:
            conn.execute(
                """
                INSERT INTO user_overrides(scope_type, scope_value, override_type, tag_value, note, created_at)
                VALUES(?, ?, ?, ?, ?, ?)
                ON CONFLICT(scope_type, scope_value, override_type, tag_value)
                DO UPDATE SET note = excluded.note, created_at = excluded.created_at
                """,
                (scope_type, scope_val, override_type, norm_tag, note, now),
            )

            if override_type == "delete":
                if scope_type == "domain":
                    page_ids = [
                        r["id"]
                        for r in conn.execute("SELECT id FROM pages WHERE domain = ?", (dom,)).fetchall()
                    ]
                    for pid in page_ids:
                        conn.execute("DELETE FROM pages_fts WHERE page_id = ?", (pid,))
                    conn.execute("DELETE FROM pages WHERE domain = ?", (dom,))
                    conn.execute("DELETE FROM tags WHERE domain = ?", (dom,))
                    conn.execute("DELETE FROM crawl_queue WHERE url LIKE ?", (f"%{dom}%",))
                    conn.execute(
                        "UPDATE sites SET status = 'deleted', status_reason = 'حذف دائمی توسط کاربر', updated_at = ? WHERE canonical_domain = ?",
                        (now, dom),
                    )
                else:
                    page_ids = [
                        r["id"]
                        for r in conn.execute(
                            "SELECT id FROM pages WHERE canonical_url = ? OR url = ?",
                            (canon_url, target_url),
                        ).fetchall()
                    ]
                    for pid in page_ids:
                        conn.execute("DELETE FROM pages_fts WHERE page_id = ?", (pid,))
                    conn.execute("DELETE FROM pages WHERE canonical_url = ? OR url = ?", (canon_url, target_url))
                    conn.execute("DELETE FROM tags WHERE target_url = ?", (canon_url,))
                    conn.execute("DELETE FROM crawl_queue WHERE url = ?", (canon_url,))
                    conn.execute(
                        "UPDATE sites SET status = 'deleted', status_reason = 'حذف دائمی توسط کاربر', updated_at = ? WHERE url = ?",
                        (now, canon_url),
                    )

            elif override_type == "wrong_tag" and norm_tag:
                if scope_type == "domain":
                    conn.execute("DELETE FROM tags WHERE domain = ? AND tag = ?", (dom, norm_tag))
                    affected = conn.execute("SELECT id, canonical_url FROM pages WHERE domain = ?", (dom,)).fetchall()
                else:
                    conn.execute("DELETE FROM tags WHERE target_url = ? AND tag = ?", (canon_url, norm_tag))
                    affected = conn.execute(
                        "SELECT id, canonical_url FROM pages WHERE canonical_url = ?",
                        (canon_url,),
                    ).fetchall()
                for prow in affected:
                    rem_tags = [
                        t["tag"]
                        for t in conn.execute(
                            "SELECT tag FROM tags WHERE target_url = ?",
                            (prow["canonical_url"],),
                        ).fetchall()
                    ]
                    conn.execute(
                        "UPDATE pages_fts SET tags_text = ? WHERE page_id = ?",
                        (build_fts_index_text(" ".join(rem_tags)), prow["id"]),
                    )

            elif override_type == "mark_working":
                reason = "تایید دستی کاربر (دارای اولویت دائمی بر موتور بررسی)"
                if scope_type == "domain":
                    updated = conn.execute(
                        """
                        UPDATE sites
                        SET status = 'working', status_reason = ?, updated_at = ?
                        WHERE canonical_domain = ? AND status != 'deleted'
                        """,
                        (reason, now, dom),
                    ).rowcount
                    if updated == 0 and canon_url:
                        conn.execute(
                            """
                            INSERT INTO sites(url, canonical_domain, source_origin, status, status_reason, created_at, updated_at)
                            VALUES(?, ?, 'user_override', 'working', ?, ?, ?)
                            """,
                            (canon_url, dom, reason, now, now),
                        )
                else:
                    conn.execute(
                        """
                        INSERT INTO sites(url, canonical_domain, source_origin, status, status_reason, created_at, updated_at)
                        VALUES(?, ?, 'user_override', 'working', ?, ?, ?)
                        ON CONFLICT(url) DO UPDATE SET
                          status = 'working',
                          status_reason = excluded.status_reason,
                          updated_at = excluded.updated_at
                        """,
                        (canon_url, dom, reason, now, now),
                    )

        return {
            "ok": True,
            "override_type": override_type,
            "scope_type": scope_type,
            "scope_value": scope_val,
            "tag_value": norm_tag,
        }

    def list_overrides(self, limit: int = 100) -> list[dict]:
        if not self.db_path.exists():
            return []
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT * FROM user_overrides ORDER BY id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [dict(r) for r in rows]

    # -------------------------
    # Sites & Discovery
    # -------------------------
    def add_site_if_allowed(
        self,
        url: str,
        title: str = "",
        description: str = "",
        source_origin: str = "user",
        is_directory: bool = False,
        discovered_from: str = "",
        conn: sqlite3.Connection | None = None,
    ) -> int | None:
        if self.readonly:
            raise PermissionError("امکان افزودن سایت در زمان اتصال اینترنت بین‌الملل وجود ندارد.")
        canon = canonicalize_url(url)
        dom = extract_domain(canon)
        if not canon or not dom:
            return None

        own_conn = conn is None
        c = self.connect() if own_conn else conn
        assert c is not None
        try:
            if self.is_deleted(canon, conn=c):
                return None
            initial_status = "working" if self.is_marked_working(canon, conn=c) else "unverified"
            reason = (
                "تایید دستی کاربر (دارای اولویت دائمی)"
                if initial_status == "working"
                else "ثبت اولیه — هنوز بررسی نشده (unverified)"
            )
            now = utc_now_iso()
            c.execute(
                """
                INSERT INTO sites(
                    url, canonical_domain, title, description, source_origin,
                    is_directory, status, status_reason, discovered_from, created_at, updated_at
                )
                VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(url) DO UPDATE SET
                    title = CASE WHEN sites.title = '' THEN excluded.title ELSE sites.title END,
                    description = CASE WHEN sites.description = '' THEN excluded.description ELSE sites.description END,
                    is_directory = MAX(sites.is_directory, excluded.is_directory)
                """,
                (
                    canon,
                    dom,
                    title.strip(),
                    description.strip(),
                    source_origin,
                    1 if is_directory else 0,
                    initial_status,
                    reason,
                    discovered_from,
                    now,
                    now,
                ),
            )
            row = c.execute("SELECT id FROM sites WHERE url = ?", (canon,)).fetchone()
            if own_conn:
                c.commit()
            return int(row["id"]) if row else None
        finally:
            if own_conn:
                c.close()

    def record_verification_result(
        self,
        url: str,
        engine_status: str,
        reason: str,
        http_status: int = 0,
        load_time_ms: int = 0,
        resolved_ip: str = "",
        resolver_used: str = "",
        tool_used: str = "",
        auto_tags: list[str] | None = None,
        effective_url: str = "",
        title: str = "",
    ) -> dict:
        if self.readonly:
            raise PermissionError("ثبت نتایج در زمان برقراری اینترنت بین‌الملل غیرفعال است.")

        canon = canonicalize_url(url)
        dom = extract_domain(canon)
        now = utc_now_iso()

        with self.connect() as conn:
            if self.is_deleted(canon, conn=conn):
                return {"url": canon, "status": "deleted", "reason": "حذف دائمی توسط کاربر"}

            # Permanent manual override wins over engine
            if self.is_marked_working(canon, conn=conn):
                final_status = "working"
                final_reason = f"تایید دستی کاربر (نتیجهٔ خام موتور: {engine_status} — {reason})"
            else:
                final_status = engine_status
                final_reason = reason

            # Uptime-Kuma style adaptive re-check schedule
            row_prev = conn.execute("SELECT id, check_count FROM sites WHERE url = ?", (canon,)).fetchone()
            prev_count = int(row_prev["check_count"]) if row_prev else 0
            new_count = prev_count + 1
            if final_status == "unreachable":
                # Keep re-checking unreachable sites (2m -> 5m -> 15m -> 30m cap)
                delay_sec = min(1800, 120 * (2 ** min(new_count - 1, 4)))
            elif final_status == "unknown":
                delay_sec = 900
            else:
                delay_sec = 3600
            next_check = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + delay_sec))

            conn.execute(
                """
                INSERT INTO sites(
                    url, canonical_domain, title, source_origin, status, status_reason,
                    last_http_status, last_load_time_ms, last_resolved_ip, last_resolver_used,
                    last_checked_at, next_check_at, check_count, created_at, updated_at
                )
                VALUES(?, ?, ?, 'verifier', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(url) DO UPDATE SET
                    title = CASE WHEN excluded.title != '' THEN excluded.title ELSE sites.title END,
                    status = excluded.status,
                    status_reason = excluded.status_reason,
                    last_http_status = excluded.last_http_status,
                    last_load_time_ms = excluded.last_load_time_ms,
                    last_resolved_ip = excluded.last_resolved_ip,
                    last_resolver_used = excluded.last_resolver_used,
                    last_checked_at = excluded.last_checked_at,
                    next_check_at = excluded.next_check_at,
                    check_count = excluded.check_count,
                    updated_at = excluded.updated_at
                """,
                (
                    canon,
                    dom,
                    title.strip(),
                    final_status,
                    final_reason,
                    int(http_status),
                    int(load_time_ms),
                    resolved_ip,
                    resolver_used,
                    now,
                    next_check,
                    new_count,
                    now,
                    now,
                ),
            )
            site_row = conn.execute("SELECT id FROM sites WHERE url = ?", (canon,)).fetchone()
            site_id = int(site_row["id"]) if site_row else None

            conn.execute(
                """
                INSERT INTO check_history(
                    site_id, url, status, reason, http_status, load_time_ms,
                    resolved_ip, resolver_used, tool_used, checked_at
                )
                VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    site_id,
                    effective_url or canon,
                    final_status,
                    final_reason,
                    int(http_status),
                    int(load_time_ms),
                    resolved_ip,
                    resolver_used,
                    tool_used,
                    now,
                ),
            )

            suppressed = self.get_suppressed_tags(canon, conn=conn)
            saved_tags: list[str] = []
            for t in auto_tags or []:
                norm_t = normalize_persian_english(t).lstrip("#").replace(" ", "-")
                if norm_t and norm_t not in suppressed:
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO tags(target_url, domain, tag, source, created_at)
                        VALUES(?, ?, ?, 'verifier', ?)
                        """,
                        (canon, dom, norm_t, now),
                    )
                    saved_tags.append(norm_t)

            conn.commit()

        return {
            "site_id": site_id,
            "url": canon,
            "effective_url": effective_url or canon,
            "status": final_status,
            "reason": final_reason,
            "http_status": http_status,
            "load_time_ms": load_time_ms,
            "resolved_ip": resolved_ip,
            "resolver_used": resolver_used,
            "tool_used": tool_used,
            "tags": saved_tags,
            "checked_at": now,
        }

    # -------------------------
    # Page Indexing, Links & Tags
    # -------------------------
    def save_crawled_page(
        self,
        url: str,
        title: str,
        raw_text: str,
        sections: list[dict],
        outbound_links: list[dict],
        extracted_tags: list[str],
        http_status: int = 200,
        load_time_ms: int = 0,
        has_broken_assets: bool = False,
        is_slow: bool = False,
        depth: int = 0,
    ) -> dict | None:
        """Persist crawled page, FTS5 words, tags, and discovered links."""
        if self.readonly:
            raise PermissionError("ذخیرهٔ صفحه در زمان اتصال اینترنت بین‌الملل مجاز نیست.")

        canon = canonicalize_url(url)
        dom = extract_domain(canon)
        if not canon or not dom:
            return None

        now = utc_now_iso()
        norm_text = normalize_persian_english(raw_text)
        fts_body = build_fts_index_text(raw_text)
        words = [w for w in norm_text.split() if w]
        excerpt = raw_text.strip()[:420]
        content_hash = hashlib.sha256(norm_text.encode("utf-8")).hexdigest()
        primary_section = sections[0]["heading"] if sections else ""
        primary_section_url = sections[0].get("url", canon) if sections else canon

        with self.connect() as conn:
            if self.is_deleted(canon, conn=conn):
                return None

            # Ensure parent site row exists
            site_row = conn.execute(
                "SELECT id, status FROM sites WHERE canonical_domain = ? ORDER BY id ASC LIMIT 1",
                (dom,),
            ).fetchone()
            if site_row:
                site_id = int(site_row["id"])
            else:
                root_url = f"{urlparse(canon).scheme}://{urlparse(canon).netloc}/"
                site_id = self.add_site_if_allowed(
                    root_url,
                    title=title,
                    source_origin="crawler_discovered",
                    conn=conn,
                )

            suppressed = self.get_suppressed_tags(canon, conn=conn)
            final_tags: list[str] = []
            all_candidate_tags = list(extracted_tags)
            if is_slow:
                all_candidate_tags.extend(["کند", "slow"])
            if has_broken_assets:
                all_candidate_tags.extend(["ناقص", "incomplete"])

            for t in all_candidate_tags:
                nt = normalize_persian_english(t).lstrip("#").replace(" ", "-")
                if nt and nt not in suppressed and nt not in final_tags:
                    final_tags.append(nt)

            conn.execute(
                """
                INSERT INTO pages(
                    site_id, url, canonical_url, domain, title, section_title, exact_section_url,
                    sections_json, normalized_text, raw_excerpt, word_count, http_status,
                    load_time_ms, content_hash, has_broken_assets, is_slow, crawled_at
                )
                VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(url) DO UPDATE SET
                    site_id = excluded.site_id,
                    title = excluded.title,
                    section_title = excluded.section_title,
                    exact_section_url = excluded.exact_section_url,
                    sections_json = excluded.sections_json,
                    normalized_text = excluded.normalized_text,
                    raw_excerpt = excluded.raw_excerpt,
                    word_count = excluded.word_count,
                    http_status = excluded.http_status,
                    load_time_ms = excluded.load_time_ms,
                    content_hash = excluded.content_hash,
                    has_broken_assets = excluded.has_broken_assets,
                    is_slow = excluded.is_slow,
                    crawled_at = excluded.crawled_at
                """,
                (
                    site_id,
                    canon,
                    canon,
                    dom,
                    title.strip(),
                    primary_section,
                    primary_section_url,
                    json.dumps(sections[:30], ensure_ascii=False),
                    norm_text,
                    excerpt,
                    len(words),
                    int(http_status),
                    int(load_time_ms),
                    content_hash,
                    1 if has_broken_assets else 0,
                    1 if is_slow else 0,
                    now,
                ),
            )
            page_row = conn.execute("SELECT id FROM pages WHERE url = ?", (canon,)).fetchone()
            page_id = int(page_row["id"])

            # Save tags
            for nt in final_tags:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO tags(target_url, domain, tag, source, created_at)
                    VALUES(?, ?, ?, 'ahocorasick', ?)
                    """,
                    (canon, dom, nt, now),
                )

            all_saved_tags = [
                r["tag"]
                for r in conn.execute("SELECT tag FROM tags WHERE target_url = ?", (canon,)).fetchall()
                if r["tag"] not in suppressed
            ]

            # Synchronize SQLite FTS5 row
            conn.execute("DELETE FROM pages_fts WHERE page_id = ?", (page_id,))
            sections_concat = " ".join(
                f"{s.get('heading', '')} {s.get('text', '')}" for s in sections[:30]
            )
            conn.execute(
                """
                INSERT INTO pages_fts(page_id, url, domain, title, section_title, fts_body, tags_text)
                VALUES(?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    page_id,
                    canon,
                    dom,
                    build_fts_index_text(title),
                    build_fts_index_text(sections_concat or primary_section),
                    fts_body + " " + build_fts_index_text(canon.replace("/", " ").replace("-", " ").replace("_", " ")),
                    build_fts_index_text(" ".join(all_saved_tags)),
                ),
            )

            # Save outbound links & self-update initial sites DB with newly discovered hosts as 'unverified'
            saved_links = 0
            for link in outbound_links:
                to_u = canonicalize_url(link.get("url", ""))
                to_d = extract_domain(to_u)
                if not to_u or not to_d:
                    continue
                if self.is_deleted(to_u, conn=conn):
                    continue
                conn.execute(
                    """
                    INSERT OR IGNORE INTO links(from_page_id, from_url, to_url, to_domain, anchor_text, depth, discovered_at)
                    VALUES(?, ?, ?, ?, ?, ?, ?)
                    """,
                    (page_id, canon, to_u, to_d, (link.get("anchor") or "")[:160], int(depth), now),
                )
                saved_links += 1
                # Auto-register newly found domain root as 'unverified' if not already known
                existing_dom = conn.execute(
                    "SELECT 1 FROM sites WHERE canonical_domain = ? LIMIT 1",
                    (to_d,),
                ).fetchone()
                if not existing_dom:
                    parsed_to = urlparse(to_u)
                    root_new = f"{parsed_to.scheme}://{parsed_to.netloc}/"
                    self.add_site_if_allowed(
                        root_new,
                        title="",
                        source_origin="discovered_link",
                        discovered_from=canon,
                        conn=conn,
                    )

            conn.commit()

        return {
            "page_id": page_id,
            "url": canon,
            "domain": dom,
            "word_count": len(words),
            "tags": all_saved_tags,
            "links_saved": saved_links,
        }

    # -------------------------
    # Instant FTS5 Exact Search
    # -------------------------
    def search_fts(self, raw_query: str, tag_filter: str = "", limit: int = 50) -> dict:
        """Search crawled pages in SQLite FTS5 + seed/unknown sites, returning exact section URLs and honest scan counts."""
        if not self.db_path.exists():
            return {
                "query": raw_query,
                "normalized_query": normalize_persian_english(raw_query),
                "total_pages_scanned": 0,
                "total_sites": 0,
                "results": [],
                "site_matches": [],
                "honest_coverage_fa": "پایگاه‌داده هنوز مقداردهی نشده است (۰ صفحه پویش شده).",
            }

        norm_q = normalize_persian_english(raw_query.lstrip("#"))
        variants = normalize_zwnj_variants(raw_query.lstrip("#"))

        with self.connect() as conn:
            total_pages_scanned = int(conn.execute("SELECT COUNT(*) AS c FROM pages").fetchone()["c"])
            total_sites = int(conn.execute("SELECT COUNT(*) AS c FROM sites WHERE status != 'deleted'").fetchone()["c"])

            if not norm_q and not tag_filter:
                return {
                    "query": raw_query,
                    "normalized_query": "",
                    "total_pages_scanned": total_pages_scanned,
                    "total_sites": total_sites,
                    "results": [],
                    "site_matches": [],
                    "honest_coverage_fa": f"تا این لحظه {total_pages_scanned} صفحه در پایگاه‌داده نمایه شده است.",
                }

            # Build safe FTS5 query across ZWNJ variants (quoted phrases ORed)
            fts_clauses = []
            for v in variants:
                safe_v = v.replace('"', " ").strip()
                if safe_v:
                    tokens = [f'"{tok}"' for tok in safe_v.split() if tok]
                    if tokens:
                        fts_clauses.append("(" + " AND ".join(tokens) + ")")

            results: list[dict] = []
            if fts_clauses and total_pages_scanned > 0:
                fts_expr = " OR ".join(fts_clauses)
                rows = conn.execute(
                    """
                    SELECT
                        p.id AS page_id,
                        p.url,
                        p.domain,
                        p.title,
                        p.section_title,
                        p.exact_section_url,
                        p.sections_json,
                        p.normalized_text,
                        p.raw_excerpt,
                        p.word_count,
                        p.http_status,
                        p.load_time_ms,
                        p.has_broken_assets,
                        p.is_slow,
                        p.crawled_at,
                        COALESCE(s.status, 'working') AS site_status,
                        COALESCE(s.status_reason, '') AS site_reason,
                        bm25(pages_fts, 0.0, 0.0, 0.0, 5.0, 4.0, 1.5, 3.5) AS rank_score
                    FROM pages_fts
                    JOIN pages p ON p.id = pages_fts.page_id
                    LEFT JOIN sites s ON s.id = p.site_id
                    WHERE pages_fts MATCH ?
                    ORDER BY rank_score ASC, p.crawled_at DESC
                    LIMIT ?
                    """,
                    (fts_expr, limit * 2),
                ).fetchall()

                for r in rows:
                    page_url = r["url"]
                    if self.is_deleted(page_url, conn=conn):
                        continue
                    site_status = "working" if self.is_marked_working(page_url, conn=conn) else r["site_status"]
                    # Never show 'filtered' or 'deleted' in search results; show 'working' and 'unknown'
                    if site_status in ("filtered", "deleted"):
                        continue
                    if site_status not in ("working", "unknown"):
                        # A crawled page with readable content is working unless overridden
                        site_status = "working"

                    suppressed = self.get_suppressed_tags(page_url, conn=conn)
                    page_tags = [
                        t["tag"]
                        for t in conn.execute("SELECT tag FROM tags WHERE target_url = ?", (page_url,)).fetchall()
                        if t["tag"] not in suppressed
                    ]

                    if tag_filter:
                        norm_tf = normalize_persian_english(tag_filter).lstrip("#").replace(" ", "-")
                        if norm_tf not in page_tags:
                            continue

                    # Pinpoint exact matching section or subfolder URL if present
                    exact_url = page_url
                    matched_section = r["section_title"] or ""
                    snippet = r["raw_excerpt"] or ""

                    try:
                        sections = json.loads(r["sections_json"] or "[]")
                    except Exception:
                        sections = []

                    for sec in sections:
                        sec_haystack = normalize_persian_english(
                            f"{sec.get('heading', '')} {sec.get('text', '')} {sec.get('url', '')}"
                        )
                        if any(v in sec_haystack for v in variants):
                            matched_section = sec.get("heading") or matched_section
                            if sec.get("url"):
                                exact_url = sec["url"]
                            if sec.get("text"):
                                snippet = sec["text"][:320]
                            break

                    # Build centered snippet around query term if available in normalized_text
                    norm_body = r["normalized_text"] or ""
                    for v in variants:
                        idx = norm_body.find(v)
                        if idx != -1:
                            start = max(0, idx - 110)
                            end = min(len(norm_body), idx + len(v) + 150)
                            prefix = "… " if start > 0 else ""
                            suffix = " …" if end < len(norm_body) else ""
                            snippet = f"{prefix}{norm_body[start:end].strip()}{suffix}"
                            break

                    results.append(
                        {
                            "page_id": r["page_id"],
                            "url": page_url,
                            "exact_url": exact_url,
                            "domain": r["domain"],
                            "title": r["title"] or page_url,
                            "matched_section": matched_section,
                            "snippet": snippet,
                            "word_count": r["word_count"],
                            "load_time_ms": r["load_time_ms"],
                            "has_broken_assets": bool(r["has_broken_assets"]),
                            "is_slow": bool(r["is_slow"]),
                            "crawled_at": r["crawled_at"],
                            "site_status": site_status,
                            "site_reason": r["site_reason"],
                            "tags": page_tags,
                        }
                    )
                    if len(results) >= limit:
                        break

            # Also check verified `working` or `unknown` sites (e.g. CAPTCHA/WAF `unknown` sites or domain matches)
            like_pat = f"%{norm_q}%"
            site_rows = conn.execute(
                """
                SELECT id, url, canonical_domain, title, description, status, status_reason,
                       last_load_time_ms, last_checked_at
                FROM sites
                WHERE status IN ('working', 'unknown', 'unverified')
                  AND (LOWER(url) LIKE ? OR LOWER(title) LIKE ? OR LOWER(description) LIKE ?)
                ORDER BY
                  CASE status WHEN 'working' THEN 0 WHEN 'unknown' THEN 1 ELSE 2 END,
                  id ASC
                LIMIT 25
                """,
                (like_pat, like_pat, like_pat),
            ).fetchall()

            seen_urls = {item["url"] for item in results}
            site_matches = []
            for sr in site_rows:
                if sr["url"] in seen_urls or self.is_deleted(sr["url"], conn=conn):
                    continue
                suppressed = self.get_suppressed_tags(sr["url"], conn=conn)
                stags = [
                    t["tag"]
                    for t in conn.execute("SELECT tag FROM tags WHERE target_url = ?", (sr["url"],)).fetchall()
                    if t["tag"] not in suppressed
                ]
                site_matches.append(
                    {
                        "site_id": sr["id"],
                        "url": sr["url"],
                        "domain": sr["canonical_domain"],
                        "title": sr["title"] or sr["canonical_domain"],
                        "description": sr["description"] or "",
                        "status": "working" if self.is_marked_working(sr["url"], conn=conn) else sr["status"],
                        "status_reason": sr["status_reason"],
                        "load_time_ms": sr["last_load_time_ms"],
                        "checked_at": sr["last_checked_at"],
                        "tags": stags,
                    }
                )

        unique_domains = len({r["domain"] for r in results})
        if results:
            coverage_msg = (
                f"یافت شد در {len(results)} صفحه از {unique_domains} سایت "
                f"(بر اساس {total_pages_scanned} صفحهٔ پویش‌شده در پایگاه‌داده)."
            )
        else:
            coverage_msg = (
                f"عبارت «{raw_query}» در {total_pages_scanned} صفحهٔ پویش‌شده تا این لحظه یافت نشد. "
                "سامانه هرگز ادعا نمی‌کند این واژه در صفحات پویش‌نشدهٔ سایت‌ها وجود ندارد؛ برای ادامه، «جستجوی عمیق و خزش» را اجرا کنید."
            )

        return {
            "query": raw_query,
            "normalized_query": norm_q,
            "total_pages_scanned": total_pages_scanned,
            "total_sites": total_sites,
            "results": results,
            "site_matches": site_matches,
            "honest_coverage_fa": coverage_msg,
        }

    def get_dashboard_stats(self) -> dict:
        if not self.db_path.exists():
            return {
                "initialized": False,
                "sites_by_status": {},
                "total_sites": 0,
                "total_pages": 0,
                "total_links": 0,
                "total_tags": 0,
                "total_overrides": 0,
                "top_tags": [],
            }
        with self.connect() as conn:
            status_rows = conn.execute(
                "SELECT status, COUNT(*) AS cnt FROM sites GROUP BY status"
            ).fetchall()
            by_status = {r["status"]: int(r["cnt"]) for r in status_rows}
            total_pages = int(conn.execute("SELECT COUNT(*) AS c FROM pages").fetchone()["c"])
            total_links = int(conn.execute("SELECT COUNT(*) AS c FROM links").fetchone()["c"])
            total_tags = int(conn.execute("SELECT COUNT(*) AS c FROM tags").fetchone()["c"])
            total_overrides = int(conn.execute("SELECT COUNT(*) AS c FROM user_overrides").fetchone()["c"])
            top_tag_rows = conn.execute(
                "SELECT tag, COUNT(*) AS cnt FROM tags GROUP BY tag ORDER BY cnt DESC, tag ASC LIMIT 24"
            ).fetchall()
            recent_checks = conn.execute(
                "SELECT * FROM check_history ORDER BY id DESC LIMIT 15"
            ).fetchall()

        return {
            "initialized": True,
            "sites_by_status": by_status,
            "total_sites": sum(v for k, v in by_status.items() if k != "deleted"),
            "total_pages": total_pages,
            "total_links": total_links,
            "total_tags": total_tags,
            "total_overrides": total_overrides,
            "top_tags": [{"tag": r["tag"], "count": int(r["cnt"])} for r in top_tag_rows],
            "recent_checks": [dict(r) for r in recent_checks],
        }

    def list_sites(self, status_filter: str = "all", search_text: str = "", limit: int = 80) -> list[dict]:
        if not self.db_path.exists():
            return []
        with self.connect() as conn:
            clauses = ["status != 'deleted'"]
            params: list = []
            if status_filter and status_filter != "all":
                clauses.append("status = ?")
                params.append(status_filter)
            if search_text.strip():
                pat = f"%{search_text.strip().lower()}%"
                clauses.append("(LOWER(url) LIKE ? OR LOWER(title) LIKE ? OR LOWER(description) LIKE ?)")
                params.extend([pat, pat, pat])
            where_sql = " AND ".join(clauses)
            rows = conn.execute(
                f"""
                SELECT * FROM sites
                WHERE {where_sql}
                ORDER BY
                  CASE status
                    WHEN 'working' THEN 0
                    WHEN 'unknown' THEN 1
                    WHEN 'unreachable' THEN 2
                    WHEN 'unverified' THEN 3
                    WHEN 'filtered' THEN 4
                    ELSE 5
                  END,
                  updated_at DESC,
                  id ASC
                LIMIT ?
                """,
                (*params, limit),
            ).fetchall()
            out = []
            for r in rows:
                d = dict(r)
                suppressed = self.get_suppressed_tags(d["url"], conn=conn)
                d["tags"] = [
                    t["tag"]
                    for t in conn.execute("SELECT tag FROM tags WHERE target_url = ?", (d["url"],)).fetchall()
                    if t["tag"] not in suppressed
                ]
                out.append(d)
            return out

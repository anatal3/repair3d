"""Writes pages, links, tags and newly discovered sites; applies overrides."""

from __future__ import annotations

import gzip
import hashlib
import json
import zlib
from pathlib import Path
from urllib.parse import urlsplit

from . import fa, urls
from .db import Store, now
from .extract import Page


class Indexer:
    def __init__(self, store: Store, tagger, blocked_category):
        self.store = store
        self.tagger = tagger
        self.blocked_category = blocked_category
        self.reload_overrides()

    # ---- user overrides: permanent, and checked before every write ----

    def reload_overrides(self) -> None:
        self.deleted_urls: set[str] = set()
        self.deleted_hosts: set[str] = set()
        self.working_hosts: set[str] = set()
        self.wrong_tags: dict[str, set[str]] = {}
        for row in self.store.all("SELECT kind, scope, target, tag FROM user_overrides"):
            if row["kind"] == "deleted":
                (self.deleted_urls if row["scope"] == "url" else self.deleted_hosts).add(row["target"])
            elif row["kind"] == "working":
                self.working_hosts.add(row["target"])
            else:
                self.wrong_tags.setdefault(row["target"], set()).add(row["tag"])

    def is_deleted(self, url: str) -> bool:
        if url in self.deleted_urls:
            return True
        host = urls.host_of(url)
        labels = host.split(".")
        return any(".".join(labels[i:]) in self.deleted_hosts for i in range(len(labels)))

    def suppressed_tags(self, url: str) -> set[str]:
        return self.wrong_tags.get(url, set()) | self.wrong_tags.get(urls.host_of(url), set())

    # ---- sites ----

    def _add_site(self, conn, url: str, *, title="", description="", keywords="", source="",
                  priority=0) -> int | None:
        host = urls.host_of(url)
        parts = urlsplit(url)
        root = f"{parts.scheme}://{parts.netloc}/"
        cursor = conn.execute(
            "INSERT OR IGNORE INTO sites (host, url, title, description, keywords, source, "
            "priority, added_at) VALUES (?,?,?,?,?,?,?,?)",
            (host, root, title, description, keywords, source, priority, now()),
        )
        if not cursor.rowcount:
            return None
        site_id = cursor.lastrowid
        plain = [fa.clean(t) for t in (title, description, keywords)]
        conn.execute(
            "INSERT INTO sites_fts (rowid, host_words, title, description, keywords, forms) "
            "VALUES (?,?,?,?,?,?)",
            (site_id, host, *(p.replace(fa.ZWNJ, " ") for p in plain), fa.alternate_forms(" ".join(plain))),
        )
        return site_id

    def site_id(self, conn, url: str, source: str = "") -> int:
        row = conn.execute("SELECT id FROM sites WHERE host=?", (urls.host_of(url),)).fetchone()
        return row[0] if row else self._add_site(conn, url, source=source)

    def discover(self, conn, links: list[tuple[str, str]], from_host: str) -> int:
        """Sites linked from a page that opened become new, unverified entries."""
        fresh = 0
        seen: set[str] = {from_host}
        for url, anchor in links:
            host = urls.host_of(url)
            if host in seen:
                continue
            seen.add(host)
            name = host.split(":")[0]
            if "." not in name or urls.is_ip(name) or self.blocked_category(name) or self.is_deleted(url):
                continue
            if self._add_site(conn, url, title=anchor[:120], source=f"پیوند از {from_host}", priority=10):
                fresh += 1
        return fresh

    def import_seed(self, path: Path) -> int:
        """Load the packaged initial database. Existing rows are left alone."""
        added = 0
        with self.store.write() as conn, gzip.open(path, "rt", encoding="utf-8") as lines:
            for line in lines:
                url, title, description, keywords, source, priority = line.rstrip("\n").split("\t")
                if self.is_deleted(url):
                    continue
                if self._add_site(conn, url, title=title, description=description,
                                  keywords=keywords, source=source, priority=int(priority)):
                    added += 1
                if urlsplit(url).path not in ("", "/"):
                    self.add_seed_url(conn, url, title, keywords, source)
        return added

    def add_seed_url(self, conn, url: str, title: str, keywords: str, source: str) -> None:
        conn.execute(
            "INSERT OR IGNORE INTO seed_urls (url, site_id, title, keywords, source) VALUES (?,?,?,?,?)",
            (url, self.site_id(conn, url, source), title, keywords, source),
        )

    # ---- pages ----

    def save_page(self, conn, page: Page, html: str, *, http_status: int, flags: list[str],
                  depth: int, parent: str | None, via: str, load_ms: int | None = None,
                  source: str = "") -> int | None:
        """Store one page that opened. Returns its id, or None if it was deleted."""
        url = page.url
        if self.is_deleted(url):
            return None
        site_id = self.site_id(conn, url, source)
        digest = hashlib.sha1(page.text.encode("utf-8", "replace")).hexdigest()
        old = conn.execute("SELECT id, content_hash FROM pages WHERE url=?", (url,)).fetchone()
        if old and old["content_hash"] == digest:
            # Unchanged text: refresh the timestamp only (idea: changedetection.io).
            conn.execute(
                "UPDATE pages SET fetched_at=?, load_ms=COALESCE(?, load_ms), flags=? WHERE id=?",
                (now(), load_ms, ",".join(flags), old["id"]),
            )
            return old["id"]
        values = (site_id, page.title, page.section, page.description, http_status, ",".join(flags),
                  depth, parent, digest, len(page.text), len(page.links),
                  json.dumps(page.marks, ensure_ascii=False), via, load_ms, now())
        if old:
            page_id = old["id"]
            conn.execute(
                "UPDATE pages SET site_id=?, title=?, section=?, description=?, http_status=?, flags=?, "
                "depth=MIN(depth, ?), parent_url=COALESCE(parent_url, ?), content_hash=?, text_len=?, "
                "link_count=?, marks=?, via=?, load_ms=?, fetched_at=? WHERE id=?",
                (*values, page_id),
            )
            conn.execute("DELETE FROM pages_fts WHERE rowid=?", (page_id,))
            conn.execute("DELETE FROM links WHERE from_page=?", (page_id,))
        else:
            page_id = conn.execute(
                "INSERT INTO pages (site_id, title, section, description, http_status, flags, depth, "
                "parent_url, content_hash, text_len, link_count, marks, via, load_ms, fetched_at, url) "
                "VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (*values, url),
            ).lastrowid
        inbound = conn.execute(
            "SELECT DISTINCT anchor FROM links WHERE to_url=? AND anchor<>'' LIMIT 12", (url,)
        ).fetchall()
        conn.execute(
            "INSERT INTO pages_fts (rowid, title, url_words, section, anchors, body, forms) "
            "VALUES (?,?,?,?,?,?,?)",
            (page_id, page.title.replace(fa.ZWNJ, " "), urls.url_words(url),
             page.section.replace(fa.ZWNJ, " "), " ".join(r[0] for r in inbound), page.text, page.forms),
        )
        conn.executemany(
            "INSERT OR IGNORE INTO links (from_page, to_url, anchor) VALUES (?,?,?)",
            [(page_id, u, a) for u, a in page.links],
        )
        conn.execute(
            "INSERT OR REPLACE INTO page_html (page_id, html) VALUES (?,?)",
            (page_id, zlib.compress(html[:2_000_000].encode("utf-8", "replace"), 6)),
        )
        self._save_tags(conn, page_id, site_id, page)
        return page_id

    def _save_tags(self, conn, page_id: int, site_id: int, page: Page) -> None:
        suppressed = self.suppressed_tags(page.url)
        found = self.tagger.tag(
            title=page.title, section=page.section, url=urls.url_words(page.url),
            main=page.main_text, body=page.text,
        )
        conn.execute("DELETE FROM tags WHERE target='page' AND target_id=?", (page_id,))
        conn.executemany(
            "INSERT OR REPLACE INTO tags (target, target_id, tag, score) VALUES ('page',?,?,?)",
            [(page_id, tag, score) for tag, score in found if tag not in suppressed],
        )
        self.refresh_site_tags(conn, site_id)

    @staticmethod
    def refresh_site_tags(conn, site_id: int) -> None:
        """A site's tags are the strongest tags of its pages."""
        conn.execute("DELETE FROM tags WHERE target='site' AND target_id=?", (site_id,))
        conn.execute(
            "INSERT INTO tags (target, target_id, tag, score) "
            "SELECT 'site', ?, t.tag, SUM(t.score) FROM pages p "
            "JOIN tags t ON t.target='page' AND t.target_id=p.id "
            "WHERE p.site_id=? GROUP BY t.tag ORDER BY SUM(t.score) DESC LIMIT 15",
            (site_id, site_id),
        )

    # ---- user actions ----

    def delete(self, scope: str, target: str) -> None:
        with self.store.write() as conn:
            self._override(conn, "deleted", scope, target)
            if scope == "url":
                pages = "SELECT id FROM pages WHERE url=?"
                args = (target,)
            else:
                pages = ("SELECT p.id FROM pages p JOIN sites s ON s.id=p.site_id "
                         "WHERE s.host=? OR s.host LIKE '%.' || ?")
                args = (target, target)
            conn.execute(f"DELETE FROM pages_fts WHERE rowid IN ({pages})", args)
            conn.execute(f"DELETE FROM tags WHERE target='page' AND target_id IN ({pages})", args)
            if scope == "url":
                conn.execute("DELETE FROM pages WHERE url=?", args)
                conn.execute("DELETE FROM seed_urls WHERE url=?", args)
            else:
                gone = "SELECT id FROM sites WHERE host=? OR host LIKE '%.' || ?"
                conn.execute(f"DELETE FROM sites_fts WHERE rowid IN ({gone})", args)
                conn.execute(f"DELETE FROM tags WHERE target='site' AND target_id IN ({gone})", args)
                conn.execute("DELETE FROM frontier WHERE host=? OR host LIKE '%.' || ?", args)
                conn.execute("DELETE FROM sites WHERE host=? OR host LIKE '%.' || ?", args)
        self.reload_overrides()

    def wrong_tag(self, scope: str, target: str, tag: str) -> None:
        with self.store.write() as conn:
            self._override(conn, "wrong_tag", scope, target, tag)
            if scope == "url":
                row = conn.execute("SELECT id, site_id FROM pages WHERE url=?", (target,)).fetchone()
                if row:
                    conn.execute("DELETE FROM tags WHERE target='page' AND target_id=? AND tag=?",
                                 (row["id"], tag))
                    self.refresh_site_tags(conn, row["site_id"])
            else:
                row = conn.execute("SELECT id FROM sites WHERE host=?", (target,)).fetchone()
                if row:
                    conn.execute(
                        "DELETE FROM tags WHERE tag=? AND ((target='site' AND target_id=?) OR "
                        "(target='page' AND target_id IN (SELECT id FROM pages WHERE site_id=?)))",
                        (tag, row["id"], row["id"]),
                    )
        self.reload_overrides()

    def mark_working(self, site_id: int, working: bool) -> None:
        with self.store.write() as conn:
            row = conn.execute("SELECT host FROM sites WHERE id=?", (site_id,)).fetchone()
            if not row:
                raise KeyError(site_id)
            if working:
                self._override(conn, "working", "domain", row["host"])
                conn.execute("UPDATE sites SET status='working', reason='manual' WHERE id=?", (site_id,))
            else:
                conn.execute("DELETE FROM user_overrides WHERE kind='working' AND target=?", (row["host"],))
                last = conn.execute(
                    "SELECT status, reason FROM check_history WHERE site_id=? ORDER BY id DESC LIMIT 1",
                    (site_id,),
                ).fetchone()
                conn.execute("UPDATE sites SET status=?, reason=? WHERE id=?",
                             (last["status"] if last else "unverified", last["reason"] if last else "", site_id))
        self.reload_overrides()

    @staticmethod
    def _override(conn, kind: str, scope: str, target: str, tag: str = "") -> None:
        conn.execute(
            "INSERT OR IGNORE INTO user_overrides (kind, scope, target, tag, created_at) VALUES (?,?,?,?,?)",
            (kind, scope, target, tag, now()),
        )

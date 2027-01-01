"""The only code that stores sites, pages, links, tags and overrides.

Both the engine and the crawler process use it, so the permanent rules (deleted
stays deleted, a wrong tag stays away) hold wherever a page comes from.
"""
from __future__ import annotations

import hashlib
import json
import sqlite3
import time

from . import config
from .classify import Verdict
from .db import Database, now
from .extract import Doc, host_of, is_file, path_words, url_key
from .tagger import Tagger
from .text import joined_forms, norm

# How long until the next look at a site, by verdict. A silent site is retried
# soon and then less and less often, but never given up (after uptime-kuma's
# separate retry interval).
RECHECK = {"working": 12 * 3600, "unknown": 3 * 3600, "filtered": 12 * 3600}


def recheck_after(status: str, fails: int) -> int:
    if status == "unreachable":
        return min(600 * 2 ** min(fails, 6), 6 * 3600)
    return RECHECK.get(status, 3600)


def blocked(host: str) -> bool:
    name = host.split(":")[0]
    return any(name == s or name.endswith("." + s) for s in config.BLOCKED_SUFFIXES)


class Index:
    def __init__(self, db: Database, tagger: Tagger | None):
        self.db = db
        self.tagger = tagger
        self._rules_at = 0.0
        self._hosts: set[str] = set()
        self._urls: set[str] = set()
        self._wrong: set[tuple[str, str, str]] = set()

    # -- permanent rules --------------------------------------------------
    def rules(self, fresh: bool = False) -> None:
        if not fresh and time.monotonic() - self._rules_at < 2:
            return
        hosts, urls, wrong = set(), set(), set()
        for row in self.db.all("SELECT kind, scope, target, tag FROM user_overrides"):
            if row["kind"] == "delete":
                (hosts if row["scope"] == "domain" else urls).add(row["target"])
            elif row["kind"] == "wrong_tag":
                wrong.add((row["scope"], row["target"], row["tag"]))
        self._hosts, self._urls, self._wrong = hosts, urls, wrong
        self._rules_at = time.monotonic()

    def deleted(self, url: str) -> bool:
        self.rules()
        return host_of(url) in self._hosts or url_key(url) in self._urls

    def _tag_allowed(self, url: str, tag: str) -> bool:
        return ("url", url_key(url), tag) not in self._wrong and ("domain", host_of(url), tag) not in self._wrong

    # -- sites ------------------------------------------------------------
    def ensure_site(self, c: sqlite3.Connection, url: str, source: str, *, rank: int = 10,
                    found_on: str | None = None, title: str = "", descr: str = "") -> int | None:
        """The site's id, creating it as "unverified". None if deleted or never allowed."""
        host = host_of(url)
        if not host or blocked(host) or self.deleted(url):
            return None
        row = c.execute("SELECT id, rank FROM sites WHERE host = ?", (host,)).fetchone()
        if row:
            if rank > row["rank"]:
                c.execute("UPDATE sites SET rank = ? WHERE id = ?", (rank, row["id"]))
            return row["id"]
        home = url.split("/", 3)
        address = url if rank >= 40 else "/".join(home[:3]) + "/"
        cursor = c.execute(
            "INSERT INTO sites(host, url, title, descr, source, rank, found_on, added_at) VALUES(?,?,?,?,?,?,?,?)",
            (host, address, title, descr, source, rank, found_on, now()))
        if cursor.rowcount < 1:  # turned away by the no_test_sites trigger
            return None
        site_id = cursor.lastrowid
        self.index_site(c, site_id)
        return site_id

    @staticmethod
    def index_site(c: sqlite3.Connection, site_id: int) -> None:
        row = c.execute("SELECT host, title, descr FROM sites WHERE id = ?", (site_id,)).fetchone()
        tags = " ".join(r[0].replace("_", " ") for r in c.execute(
            "SELECT t.name FROM site_tags s JOIN tags t ON t.id = s.tag_id WHERE s.site_id = ? "
            "ORDER BY s.score DESC LIMIT 20", (site_id,)))
        c.execute("DELETE FROM sites_fts WHERE rowid = ?", (site_id,))
        c.execute("INSERT INTO sites_fts(rowid, host, title, descr, tags) VALUES(?,?,?,?,?)",
                  (site_id, norm(row["host"].replace(".", " ").replace("-", " ")), norm(row["title"] or ""),
                   norm(row["descr"] or ""), norm(tags)))

    def record_check(self, site_id: int, verdict: Verdict, origin: str, attempts: list[dict]) -> None:
        """One verdict: updates the site and appends to its history."""
        stamp = now()
        with self.db.write() as c:
            row = c.execute("SELECT fails, title FROM sites WHERE id = ?", (site_id,)).fetchone()
            if row is None:
                return
            fails = row["fails"] + 1 if verdict.status == "unreachable" else 0
            c.execute(
                "UPDATE sites SET status=?, slow=?, incomplete=?, reason=?, load_ms=?, checked_at=?, stage=2, fails=?, "
                "next_check=? WHERE id=?",
                (verdict.status, verdict.slow, verdict.incomplete, verdict.reason, verdict.load_ms or None, stamp,
                 fails, stamp + recheck_after(verdict.status, fails), site_id))
            c.execute(
                "INSERT INTO check_history(site_id,url,status,slow,incomplete,reason,load_ms,checked_at,origin,attempts) "
                "VALUES(?,?,?,?,?,?,?,?,?,?)",
                (site_id, verdict.url, verdict.status, verdict.slow, verdict.incomplete, verdict.reason,
                 verdict.load_ms or None, stamp, origin, json.dumps(attempts, ensure_ascii=False)))
            if verdict.doc is not None and verdict.status == "working":
                if not row["title"] and verdict.doc.title:
                    c.execute("UPDATE sites SET title=?, descr=COALESCE(NULLIF(descr,''),?) WHERE id=?",
                              (verdict.doc.title, verdict.doc.descr, site_id))
                    self.index_site(c, site_id)

    # -- pages ------------------------------------------------------------
    def save_page(self, doc: Doc, *, depth: int, parent: str | None, status: int, load_ms: int,
                  source: str = "link", kind: str = "page") -> int | None:
        """Store a page with its words, links and tags. Unchanged pages only get a new date."""
        if self.deleted(doc.url):
            return None
        stamp, key = now(), url_key(doc.url)
        digest = hashlib.md5(f"{doc.title}\n{doc.text}".encode("utf-8", "replace")).hexdigest()
        with self.db.write() as c:
            site_id = self.ensure_site(c, doc.url, source, found_on=parent)
            if site_id is None:
                return None
            old = c.execute("SELECT id, hash FROM pages WHERE key = ?", (key,)).fetchone()
            if old and old["hash"] == digest:
                c.execute("UPDATE pages SET fetched_at=?, load_ms=?, http_status=? WHERE id=?",
                          (stamp, load_ms, status, old["id"]))
                return old["id"]
            title = doc.title or next((s["title"] for s in doc.sections if s["title"]), "") or path_words(doc.url)
            values = (site_id, doc.url, title, doc.text, json.dumps(doc.sections, ensure_ascii=False), kind,
                      depth, parent, status, load_ms, digest, stamp, stamp)
            if old:
                page_id = old["id"]
                c.execute("UPDATE pages SET site_id=?, url=?, title=?, text=?, sections=?, kind=?, depth=?, parent=?, "
                          "http_status=?, load_ms=?, hash=?, fetched_at=?, changed_at=? WHERE id=?", (*values, page_id))
                c.execute("DELETE FROM pages_fts WHERE rowid=?", (page_id,))
                c.execute("DELETE FROM links WHERE page_id=?", (page_id,))
                c.execute("DELETE FROM page_tags WHERE page_id=?", (page_id,))
            else:
                page_id = c.execute(
                    "INSERT INTO pages(site_id,url,title,text,sections,kind,depth,parent,http_status,load_ms,hash,"
                    "fetched_at,changed_at,key) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)", (*values, key)).lastrowid
            heads = " \n".join([doc.descr, *(s["title"] for s in doc.sections)])
            words_in_path = path_words(doc.url)
            c.execute("INSERT INTO pages_fts(rowid,title,heads,body,path) VALUES(?,?,?,?,?)",
                      (page_id, norm(title), norm(heads), f"{norm(doc.text)} {joined_forms(doc.text)}", norm(words_in_path)))
            self._save_links(c, page_id, doc)
            self._save_tags(c, page_id, site_id, doc, title, heads, words_in_path)
            return page_id

    @staticmethod
    def _save_links(c: sqlite3.Connection, page_id: int, doc: Doc) -> None:
        for url, anchor in doc.links:
            host = host_of(url)
            if blocked(host):
                continue
            cursor = c.execute("INSERT OR IGNORE INTO links(page_id,key,url,host,anchor) VALUES(?,?,?,?,?)",
                               (page_id, url_key(url), url, host, anchor))
            if cursor.rowcount:
                c.execute("INSERT INTO links_fts(rowid,anchor,path) VALUES(?,?,?)",
                          (cursor.lastrowid, norm(anchor), norm(path_words(url))))

    def _save_tags(self, c, page_id: int, site_id: int, doc: Doc, title: str, heads: str, path: str) -> None:
        if self.tagger is None:
            return
        self.rules()
        found = self.tagger.tag(title=title, heads=heads, body=doc.main or doc.text, path=path)
        for name, category, score in found:
            if not self._tag_allowed(doc.url, name):
                continue
            tag_id = self.tag_id(c, name, category)
            c.execute("INSERT OR REPLACE INTO page_tags(page_id,tag_id,score) VALUES(?,?,?)", (page_id, tag_id, score))
            c.execute("INSERT INTO site_tags(site_id,tag_id,score) VALUES(?,?,?) "
                      "ON CONFLICT DO UPDATE SET score = score + excluded.score", (site_id, tag_id, score))
        if found:
            self.index_site(c, site_id)

    @staticmethod
    def tag_id(c: sqlite3.Connection, name: str, category: str = "") -> int:
        row = c.execute("SELECT id FROM tags WHERE name=?", (name,)).fetchone()
        return row[0] if row else c.execute(
            "INSERT INTO tags(name, category) VALUES(?,?)", (name, category)).lastrowid

    def discover(self, doc: Doc, limit: int = 200) -> int:
        """Add sites that a verified page links to. They start as "unverified"."""
        fresh: dict[str, str] = {}
        own = host_of(doc.url)
        for url, _ in doc.links:
            host = host_of(url)
            if host != own and host not in fresh and not is_file(url):
                fresh[host] = url
        added = 0
        if fresh:
            with self.db.write() as c:
                for host, url in list(fresh.items())[:limit]:
                    if not c.execute("SELECT 1 FROM sites WHERE host=?", (host,)).fetchone():
                        added += self.ensure_site(c, url, "link", found_on=doc.url) is not None
        return added

    # -- what the user decides --------------------------------------------
    def override(self, kind: str, scope: str, target_url: str, tag: str = "") -> None:
        target = host_of(target_url) if scope == "domain" else url_key(target_url)
        with self.db.write() as c:
            c.execute("INSERT OR IGNORE INTO user_overrides(kind,scope,target,tag,created_at) VALUES(?,?,?,?,?)",
                      (kind, scope, target, tag, now()))
            if kind == "delete" and scope == "domain":
                c.execute("DELETE FROM queue WHERE host=?", (target,))
                c.execute("DELETE FROM sites WHERE host=?", (target,))
            elif kind == "delete":
                c.execute("DELETE FROM queue WHERE key=?", (target,))
                c.execute("DELETE FROM pages WHERE key=?", (target,))
            elif kind == "mark_working":
                c.execute("UPDATE sites SET forced=1 WHERE host=?", (target,))
            elif kind == "wrong_tag":
                row = c.execute("SELECT id FROM tags WHERE name=?", (tag,)).fetchone()
                if row and scope == "domain":
                    c.execute("DELETE FROM site_tags WHERE tag_id=? AND site_id IN(SELECT id FROM sites WHERE host=?)",
                              (row[0], target))
                    c.execute("DELETE FROM page_tags WHERE tag_id=? AND page_id IN(SELECT p.id FROM pages p "
                              "JOIN sites s ON s.id=p.site_id WHERE s.host=?)", (row[0], target))
                    site = c.execute("SELECT id FROM sites WHERE host=?", (target,)).fetchone()
                    if site:
                        self.index_site(c, site[0])
                elif row:
                    c.execute("DELETE FROM page_tags WHERE tag_id=? AND page_id IN(SELECT id FROM pages WHERE key=?)",
                              (row[0], target))
        self.rules(fresh=True)

    def unmark_working(self, url: str) -> None:
        host = host_of(url)
        with self.db.write() as c:
            c.execute("DELETE FROM user_overrides WHERE kind='mark_working' AND target=?", (host,))
            c.execute("UPDATE sites SET forced=0 WHERE host=?", (host,))

"""Installation: create the database, or add a newer bundle's sites to an existing one.

This is the one step that may run while the internet is still up, because it is
installation, not recording. Nothing that is already known is changed, and a site
you deleted is not brought back.
"""
from __future__ import annotations

import gzip
from pathlib import Path

from . import config
from .db import connect, create, now
from .extract import clean_url, host_of
from .index import Index
from .text import norm


# Only the real database has this rule; the test harness builds its own without it.
NO_TEST_SITES = """
CREATE TRIGGER no_test_sites BEFORE INSERT ON sites
WHEN new.host GLOB '*.test' OR new.host GLOB '*.test:*' OR new.host GLOB 'localhost*'
  OR new.host GLOB '*.invalid' OR new.host GLOB '*.example' OR new.host GLOB '127.*'
BEGIN SELECT RAISE(IGNORE); END;
"""


def _rows(path: Path) -> list[list[str]]:
    if not path.exists():
        return []
    with gzip.open(path, "rt", encoding="utf-8") as lines:
        return [line.rstrip("\n").split("\t") for line in lines]


def install(target: Path, data: Path | None = None) -> int:
    """Returns how many sites were added."""
    data = data or config.DATA_DIR
    if target.exists():
        conn = connect(target)
    else:
        conn = create(target)
        conn.executescript(NO_TEST_SITES)
    deleted = {r[0] for r in conn.execute("SELECT target FROM user_overrides WHERE kind='delete' AND scope='domain'")}
    stamp, added = now(), 0
    conn.execute("BEGIN IMMEDIATE")
    for host, url, source, rank, title, descr, tags in _rows(data / "seed.tsv.gz"):
        if host in deleted:
            continue
        cursor = conn.execute(
            "INSERT OR IGNORE INTO sites(host,url,title,descr,source,rank,added_at) VALUES(?,?,?,?,?,?,?)",
            (host, url, title, descr, source, int(rank), stamp))
        if cursor.rowcount < 1:  # already known
            continue
        added += 1
        site_id = cursor.lastrowid
        names = [t for t in tags.split(",") if t]
        for name in names:
            conn.execute("INSERT OR IGNORE INTO site_tags(site_id,tag_id,score) VALUES(?,?,20)",
                         (site_id, Index.tag_id(conn, name)))
        conn.execute("INSERT INTO sites_fts(rowid,host,title,descr,tags) VALUES(?,?,?,?,?)",
                     (site_id, norm(host.replace(".", " ").replace("-", " ")), norm(title), norm(descr),
                      norm(" ".join(names).replace("_", " "))))
    for host, url, title in _rows(data / "entries.tsv.gz"):
        conn.execute("INSERT OR IGNORE INTO entries(site_id,url,title) SELECT id,?,? FROM sites WHERE host=?",
                     (url, title, host))
    mine = data / "my-sources.txt"  # one address per line; "dir" in front marks a directory page
    for line in mine.read_text("utf-8").splitlines() if mine.exists() else []:
        line = line.split("#", 1)[0].strip()
        directory = line.lower().startswith("dir ")
        address = line[4:].strip() if directory else line
        url = clean_url(address if "://" in address else f"https://{address}") if address else None
        if url and host_of(url) not in deleted:
            conn.execute("INSERT OR IGNORE INTO sources(url,kind,added_at) VALUES(?,?,?)",
                         (url, "directory" if directory else "url", stamp))
            cursor = conn.execute("INSERT OR IGNORE INTO sites(host,url,source,rank,added_at) VALUES(?,?,'user',95,?)",
                                  (host_of(url), url, stamp))
            if cursor.rowcount > 0:
                added += 1
                Index.index_site(conn, cursor.lastrowid)
            else:
                conn.execute("UPDATE sites SET rank=95 WHERE host=? AND rank<95", (host_of(url),))
    conn.execute("COMMIT")
    conn.execute("PRAGMA wal_checkpoint(TRUNCATE)")
    conn.close()
    return added

"""Instant answers from what has already been read.

The result is always qualified by how much was scanned: "found on these pages"
or "not found in the N pages scanned". It never says a site lacks a term.
"""
from __future__ import annotations

import json
from urllib.parse import unquote, urlsplit

from .db import Database
from .extract import section_at
from .index import Index
from .text import finder, fts_exact, fts_scattered, snippet, words

VISIBLE = "(s.forced = 1 OR s.status IN('working','unknown'))"
PAGES_PER_SITE = 4
FILES_PER_SITE = 2


def site_view(row, tags: list[dict]) -> dict:
    return {
        "id": row["id"], "host": row["host"], "url": row["url"], "title": row["title"] or "",
        "descr": row["descr"] or "", "status": "working" if row["forced"] else row["status"],
        "engineStatus": row["status"], "forced": bool(row["forced"]), "slow": bool(row["slow"]),
        "incomplete": bool(row["incomplete"]), "reason": row["reason"] or "", "loadMs": row["load_ms"],
        "checkedAt": row["checked_at"], "nextCheck": row["next_check"], "source": row["source"],
        "foundOn": row["found_on"], "tags": tags,
    }


def tags_of(db: Database, table: str, column: str, ids: list[int], limit: int) -> dict[int, list[dict]]:
    out: dict[int, list[dict]] = {i: [] for i in ids}
    if ids:
        marks = ",".join("?" * len(ids))
        for r in db.all(f"SELECT x.{column} AS owner, t.name, t.category FROM {table} x JOIN tags t ON t.id = x.tag_id "
                        f"WHERE x.{column} IN({marks}) ORDER BY x.score DESC", ids):
            if len(out[r["owner"]]) < limit:
                out[r["owner"]].append({"name": r["name"], "category": r["category"] or ""})
    return out


def scanned(db: Database) -> dict:
    row = db.one("SELECT COUNT(*) AS pages, COUNT(DISTINCT site_id) AS sites FROM pages WHERE kind='page'")
    return {"pages": row["pages"], "sites": row["sites"]}


def _closeness(url: str, title: str, term_words: list[str]) -> float:
    """How directly an address is *about* the term: …/simple/pytorch/ beats a passing mention."""
    joined = "".join(term_words)
    segments = [s for s in unquote(urlsplit(url).path).split("/") if s]
    score = 0.0
    for index, segment in enumerate(reversed(segments)):
        have = "".join(words(segment))
        if have == joined:
            score = max(score, 100 - 12 * index)
        elif have.startswith(joined):
            score = max(score, 60 - 12 * index)
        elif joined in have:
            score = max(score, 30 - 6 * index)
    name = words(urlsplit(url).query)
    if joined and joined in "".join(name):
        score = max(score, 35)
    heading = "".join(words(title))
    if heading == joined:
        score += 45
    elif joined in heading:
        score += 25
    return score


def search(db: Database, index: Index, term: str, max_sites: int = 40) -> dict:
    term = term.strip()
    parts = words(term)
    result = {"term": term, "scanned": scanned(db), "found": {"sites": 0, "pages": 0, "files": 0}, "hidden": 0,
              "scattered": False, "results": [], "seenLinks": [], "unverifiedSites": 0}
    if not parts:
        return result

    query = fts_exact(term)
    select = (f"SELECT p.id, p.site_id, p.url, p.title, p.kind, bm25(pages_fts, 8.0, 3.0, 1.0, 6.0) AS score "
              f"FROM pages_fts JOIN pages p ON p.id = pages_fts.rowid JOIN sites s ON s.id = p.site_id "
              f"WHERE pages_fts MATCH ? AND {VISIBLE} ORDER BY score LIMIT 600")
    rows = db.all(select, (query,))
    if not rows and fts_scattered(term):
        rows = db.all(select, (fts_scattered(term),))
        if rows:
            query, result["scattered"] = fts_scattered(term), True
    totals = db.one(f"SELECT SUM({VISIBLE} AND p.kind='page') AS pages, SUM({VISIBLE} AND p.kind='file') AS files, "
                    f"SUM(NOT {VISIBLE}) AS hidden, COUNT(DISTINCT CASE WHEN {VISIBLE} THEN p.site_id END) AS sites "
                    f"FROM pages_fts JOIN pages p ON p.id = pages_fts.rowid JOIN sites s ON s.id = p.site_id "
                    f"WHERE pages_fts MATCH ?", (query,))
    result["hidden"] = totals["hidden"] or 0
    result["found"] = {"sites": totals["sites"], "pages": totals["pages"] or 0, "files": totals["files"] or 0}

    ranked: dict[int, list[tuple[float, int]]] = {}
    files: set[int] = set()
    for row in rows:
        score = _closeness(row["url"], row["title"] or "", parts) - row["score"]
        if row["kind"] == "file":  # never opened, so it cannot outrank a page that was
            files.add(row["id"])
            score -= 200
        ranked.setdefault(row["site_id"], []).append((score, row["id"]))
    order = sorted(ranked, key=lambda s: -max(ranked[s])[0])[:max_sites]

    # Sites whose name, description or tags match, even if no page was read yet.
    by_name = db.all(f"SELECT s.id, {VISIBLE} AS visible FROM sites_fts JOIN sites s ON s.id = sites_fts.rowid "
                     f"WHERE sites_fts MATCH ? ORDER BY bm25(sites_fts, 6.0, 5.0, 2.0, 2.0) - s.rank / 50.0 LIMIT 500",
                     (query,))
    result["unverifiedSites"] = sum(1 for r in by_name if not r["visible"])
    order += [r["id"] for r in by_name if r["visible"] and r["id"] not in ranked][:max(0, max_sites - len(order))]

    chosen: dict[int, list[int]] = {}
    for site_id in order:
        best = [i for _, i in sorted(ranked.get(site_id, []), reverse=True)]
        listed = [i for i in best if i in files][:FILES_PER_SITE]
        chosen[site_id] = [i for i in best if i not in files][:PAGES_PER_SITE] + listed
    page_ids = [i for ids in chosen.values() for i in ids]
    pages = {r["id"]: r for r in _by_ids(db, "SELECT * FROM pages WHERE id IN({})", page_ids)}
    sites = {r["id"]: r for r in _by_ids(db, "SELECT * FROM sites WHERE id IN({})", order)}
    site_tags = tags_of(db, "site_tags", "site_id", order, 10)
    page_tags = tags_of(db, "page_tags", "page_id", page_ids, 6)
    for site_id in order:
        view = site_view(sites[site_id], site_tags[site_id])
        view["pages"] = [_page_view(pages[i], term, page_tags[i]) for i in chosen[site_id]]
        view["morePages"] = max(0, len(ranked.get(site_id, [])) - len(chosen[site_id]))
        result["results"].append(view)

    links = db.all(
        "SELECT l.url, l.anchor, l.key, p.url AS parent FROM links_fts JOIN links l ON l.id = links_fts.rowid "
        "JOIN pages p ON p.id = l.page_id WHERE links_fts MATCH ? "
        "AND NOT EXISTS(SELECT 1 FROM pages q WHERE q.key = l.key) ORDER BY links_fts.rank LIMIT 200", (query,))
    seen: set[str] = set()
    for row in links:
        if row["key"] not in seen and not index.deleted(row["url"]) and len(seen) < 25:
            seen.add(row["key"])
            result["seenLinks"].append({"url": row["url"], "anchor": row["anchor"] or "", "parent": row["parent"]})
    return result


def _by_ids(db: Database, sql: str, ids: list[int]) -> list:
    return db.all(sql.format(",".join("?" * len(ids))), ids) if ids else []


def _page_view(row, term: str, tags: list[dict]) -> dict:
    """One page, narrowed to the section that holds the term when the page has anchors."""
    hit = finder(term).search(row["text"])
    section = section_at(json.loads(row["sections"]), hit.start()) if hit else None
    view = {
        "id": row["id"], "url": row["url"], "title": row["title"] or "", "kind": row["kind"], "section": None,
        "snippet": snippet(row["text"], term), "loadMs": row["load_ms"], "fetchedAt": row["fetched_at"],
        "depth": row["depth"], "parent": row["parent"], "tags": tags,
    }
    if section and section["title"]:
        view["section"] = {"title": section["title"],
                           "url": f"{row['url']}#{section['id']}" if section["id"] else None}
    return view

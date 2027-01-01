"""Instant search over everything that has been crawled so far."""

from __future__ import annotations

import json
import time

from . import classify, extract, fa, urls

# bm25 weights: title, url_words, section, anchors, body, forms
_WEIGHTS = "10.0, 7.0, 4.0, 6.0, 1.0, 1.0"
_OPEN, _CLOSE = "\u0002", "\u0003"


def tags_of(store, target: str, target_id: int, limit: int = 10) -> list[str]:
    return [r["tag"] for r in store.all(
        "SELECT tag FROM tags WHERE target=? AND target_id=? ORDER BY score DESC LIMIT ?",
        (target, target_id, limit))]


def trail(store, parent_url: str | None) -> list[dict]:
    """How the crawler got to a page: home page first."""
    steps: list[dict] = []
    seen = set()
    while parent_url and parent_url not in seen and len(steps) < 12:
        seen.add(parent_url)
        row = store.one("SELECT url, title, parent_url FROM pages WHERE url=?", (parent_url,))
        if row is None:
            break
        steps.append({"url": row["url"], "title": row["title"] or urls.url_words(row["url"])})
        parent_url = row["parent_url"]
    return steps[::-1]


def site_view(row, manual: bool = False) -> dict:
    return {
        "id": row["id"], "host": row["host"], "url": row["working_url"] or row["url"],
        "title": row["title"], "description": row["description"], "source": row["source"],
        "status": row["status"], "reason": classify.REASONS.get(row["reason"], row["reason"]),
        "flags": [f for f in row["flags"].split(",") if f], "load_ms": row["load_ms"],
        "http_status": row["http_status"], "last_check_at": row["last_check_at"],
        "next_check_at": row["next_check_at"], "fail_count": row["fail_count"],
        "waiting_long": bool(row["needs_long_check"]), "manual": manual,
    }


def search(engine, term: str, limit: int = 100) -> dict:
    started = time.perf_counter()
    store = engine.store
    exact, every = fa.match_queries(term)
    pages = store.value("SELECT COUNT(*) FROM pages", default=0)
    answer = {
        "term": term, "results": [], "sites_found": 0,
        "coverage": {"pages": pages, "sites": store.value("SELECT COUNT(DISTINCT site_id) FROM pages", default=0)},
        "unverified_matches": 0,
    }
    if not exact:
        return answer
    results: list[dict] = []
    seen_pages: set[int] = set()
    seen_sites: set[int] = set()
    queries = [("exact", exact)] + ([("all", every)] if len(fa.words(term)) > 1 else [])
    for kind, query in queries:
        rows = store.all(
            f"SELECT f.rowid AS page_id, bm25(pages_fts, {_WEIGHTS}) AS rank, "
            f"snippet(pages_fts, 4, '{_OPEN}', '{_CLOSE}', ' … ', 30) AS snippet, "
            "p.url, p.title AS page_title, p.section, p.flags AS page_flags, p.depth, p.parent_url, "
            "p.fetched_at, p.marks, s.* "
            "FROM pages_fts f JOIN pages p ON p.id=f.rowid JOIN sites s ON s.id=p.site_id "
            "WHERE pages_fts MATCH ? AND s.status IN ('working','unknown') ORDER BY rank LIMIT ?",
            (query, limit))
        for row in rows:
            if row["page_id"] in seen_pages or len(results) >= limit:
                continue
            seen_pages.add(row["page_id"])
            seen_sites.add(row["id"])
            anchor = ""
            if len(results) < 40 and row["marks"] != "[]":
                body = store.value("SELECT body FROM pages_fts WHERE rowid=?", (row["page_id"],), "")
                anchor = extract.section_anchor(body, json.loads(row["marks"]), term)
            flags = sorted({f for f in f"{row['flags']},{row['page_flags']}".split(",") if f})
            results.append({
                "kind": "page", "page_id": row["page_id"], "site_id": row["id"], "host": row["host"],
                "url": row["url"] if "url" in row.keys() else "", "anchor": anchor,
                "title": row["page_title"] or urls.url_words(row["url"]), "section": row["section"],
                "snippet": " ".join(row["snippet"].split()), "status": row["status"],
                "reason": classify.REASONS.get(row["reason"], row["reason"]), "flags": flags,
                "load_ms": row["load_ms"], "checked_at": row["fetched_at"], "depth": row["depth"],
                "trail": trail(store, row["parent_url"]), "match": kind,
                "tags": tags_of(store, "page", row["page_id"]),
            })
    # Sites whose own name or description matches, when no page of theirs did.
    for row in store.all(
        "SELECT s.* FROM sites_fts x JOIN sites s ON s.id=x.rowid WHERE sites_fts MATCH ? "
        "AND s.status IN ('working','unknown') ORDER BY bm25(sites_fts) LIMIT 40", (exact,)
    ):
        if row["id"] in seen_sites:
            continue
        seen_sites.add(row["id"])
        view = site_view(row)
        results.append({
            "kind": "site", "page_id": None, "site_id": row["id"], "host": row["host"], "url": view["url"],
            "anchor": "", "title": row["title"] or row["host"], "section": "", "snippet": row["description"],
            "status": row["status"], "reason": view["reason"], "flags": view["flags"], "load_ms": row["load_ms"],
            "checked_at": row["last_check_at"], "depth": 0, "trail": [], "match": "site",
            "tags": tags_of(store, "site", row["id"]),
        })
    answer["results"] = results
    answer["sites_found"] = len(seen_sites)
    answer["unverified_matches"] = store.value(
        "SELECT COUNT(*) FROM sites_fts x JOIN sites s ON s.id=x.rowid "
        "WHERE sites_fts MATCH ? AND s.status='unverified'", (exact,), 0)
    answer["took_ms"] = round((time.perf_counter() - started) * 1000, 1)
    return answer


def list_sites(engine, *, status: str = "", query: str = "", offset: int = 0, limit: int = 50) -> dict:
    store = engine.store
    where, args = [], []
    source = "sites s"
    if query.strip():
        exact, _ = fa.match_queries(query)
        plain = "".join(query.split()).lower()
        if exact and not ("." in plain and plain.isascii()):
            source = "sites_fts x JOIN sites s ON s.id=x.rowid"
            where.append("sites_fts MATCH ?")
            args.append(exact)
        else:
            where.append("instr(s.host, ?) > 0")
            args.append(plain)
    if status:
        where.append("s.status=?")
        args.append(status)
    clause = f"WHERE {' AND '.join(where)}" if where else ""
    total = store.value(f"SELECT COUNT(*) FROM {source} {clause}", args, 0)
    rows = store.all(
        f"SELECT s.* FROM {source} {clause} ORDER BY s.priority DESC, s.id LIMIT ? OFFSET ?",
        (*args, limit, offset))
    manual = engine.indexer.working_hosts
    checking = engine.verifier.checking
    return {
        "total": total,
        "sites": [{**site_view(r, r["host"] in manual), "checking": checking.get(r["id"], ""),
                   "tags": tags_of(store, "site", r["id"], 6)} for r in rows],
    }


def site_detail(engine, site_id: int) -> dict:
    store = engine.store
    row = store.one("SELECT * FROM sites WHERE id=?", (site_id,))
    if row is None:
        raise KeyError(site_id)
    return {
        **site_view(row, row["host"] in engine.indexer.working_hosts),
        "checking": engine.verifier.checking.get(site_id, ""),
        "tags": tags_of(store, "site", site_id, 15),
        "history": [{**dict(h), "reason": classify.REASONS.get(h["reason"], h["reason"])} for h in store.all(
            "SELECT checked_at, url, status, reason, flags, stage, http_status, load_ms FROM check_history "
            "WHERE site_id=? ORDER BY id DESC LIMIT 20", (site_id,))],
        "pages_total": store.value("SELECT COUNT(*) FROM pages WHERE site_id=?", (site_id,), 0),
        "pages": [dict(p) for p in store.all(
            "SELECT id, url, title, depth, fetched_at FROM pages WHERE site_id=? ORDER BY depth, id LIMIT 30",
            (site_id,))],
    }


def saved_page(engine, page_id: int) -> dict:
    store = engine.store
    row = store.one("SELECT * FROM pages WHERE id=?", (page_id,))
    if row is None:
        raise KeyError(page_id)
    return {
        "id": row["id"], "url": row["url"], "title": row["title"], "section": row["section"],
        "fetched_at": row["fetched_at"], "tags": tags_of(store, "page", page_id),
        "text": store.value("SELECT body FROM pages_fts WHERE rowid=?", (page_id,), "")[:60_000],
        "text_len": row["text_len"], "link_count": row["link_count"],
        "links": [dict(r) for r in store.all(
            "SELECT to_url AS url, anchor FROM links WHERE from_page=? LIMIT 200", (page_id,))],
    }

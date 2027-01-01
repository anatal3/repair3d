"""
CLI Bridge for Next.js App Router.
Provides JSON-based commands for search, crawling, verification, user overrides,
connectivity status, and acceptance testing.
"""

import sys
import json
import os

# Add engine directory to sys.path
sys.path.append(os.path.dirname(os.path.abspath(__file__)))

from db import (
    init_db,
    search_fts5,
    add_or_update_site,
    save_page_and_index,
    add_user_override,
    get_user_overrides,
    get_db_connection,
    get_scan_stats_for_query,
    DEFAULT_DB_PATH
)
from initial_data import seed_initial_database
from verifier import verify_site_sync
from crawler import get_or_create_crawl_job, CrawlJob, extract_clean_text_and_links
from connectivity import get_connectivity_status, set_force_shutdown_mode
from acceptance_tests import run_all_acceptance_tests
import httpx


def cmd_init():
    init_db()
    seeded = seed_initial_database()
    print(json.dumps({"status": "ok", "seeded_count": seeded}, ensure_ascii=False))


def cmd_search(query: str, limit: int = 50):
    init_db()
    hits = search_fts5(query, limit=limit)
    stats = get_scan_stats_for_query(query)
    print(json.dumps({
        "query": query,
        "hits": hits,
        "stats": stats
    }, ensure_ascii=False))


def cmd_verify(target: str):
    init_db()
    res = verify_site_sync(target)
    # Save result to DB
    domain = res.get("domain") or target
    site_id = add_or_update_site(
        domain=domain,
        title=res.get("title", ""),
        status=res.get("status", "unknown"),
        status_reason=res.get("status_reason", ""),
        load_time_sec=res.get("load_time_sec", 0.0),
        dns_resolver=res.get("dns_resolver", ""),
        ip_address=res.get("ip_address", ""),
        health_flags=res.get("health_flags", [])
    )
    res["site_id"] = site_id
    print(json.dumps(res, ensure_ascii=False))


def cmd_crawl(action: str, query: str = "", max_depth: int = 4, max_pages: int = 100):
    init_db()
    job = get_or_create_crawl_job(query or "عمومی", max_depth=max_depth, max_pages=max_pages)

    if action == "start":
        job.status = "running"
        job.run_sync_batch(count=15)
    elif action == "step":
        if job.status in ("running", "idle"):
            job.status = "running"
            job.run_sync_batch(count=10)
    elif action == "pause":
        job.status = "paused"
        job.log("خزش موقتاً متوقف شد (Paused)")
    elif action == "resume":
        job.status = "running"
        job.log("خزش مجدداً از سر گرفته شد (Resumed)")
        job.run_sync_batch(count=10)
    elif action == "stop":
        job.status = "stopped"
        job.record_scan_summary()
        job.log("عملیات خزش خاتمه یافت (Stopped)")

    print(json.dumps({
        "query": job.query,
        "status": job.status,
        "pages_scanned": job.pages_scanned,
        "pages_found": job.pages_found,
        "queue_length": len(job.queue),
        "current_url": job.current_url,
        "exact_hits": job.exact_hits[-10:],
        "recent_logs": job.log_messages[-10:]
    }, ensure_ascii=False))


def cmd_sites(filter_status: str = "all", tag: str = "", search: str = ""):
    init_db()
    conn = get_db_connection()
    cur = conn.cursor()

    query = "SELECT * FROM sites WHERE is_deleted = 0"
    params = []

    if filter_status and filter_status != "all":
        query += " AND status = ?"
        params.append(filter_status)

    if search:
        query += " AND (domain LIKE ? OR title LIKE ?)"
        params.extend([f"%{search}%", f"%{search}%"])

    query += " ORDER BY last_check_time DESC, id DESC LIMIT 100"
    cur.execute(query, params)
    sites = [dict(r) for r in cur.fetchall()]

    for s in sites:
        try:
            s["health_flags"] = json.loads(s.get("health_flags") or "[]")
        except Exception:
            s["health_flags"] = []

        cur.execute("SELECT DISTINCT tag FROM tags WHERE domain = ?", (s["domain"],))
        s["tags"] = [t["tag"] for t in cur.fetchall()]

    conn.close()
    print(json.dumps({"sites": sites}, ensure_ascii=False))


def cmd_add_source(url: str):
    """
    Adds a new URL or directory page.
    Automatically extracts outbound links and adds them to initial database.
    """
    init_db()
    ver_res = verify_site_sync(url)
    domain = ver_res["domain"]
    title = ver_res.get("title") or domain

    add_or_update_site(
        domain=domain,
        title=title,
        status=ver_res["status"],
        status_reason=ver_res["status_reason"],
        load_time_sec=ver_res["load_time_sec"],
        dns_resolver=ver_res["dns_resolver"],
        ip_address=ver_res["ip_address"],
        health_flags=ver_res["health_flags"]
    )

    extracted_links = []
    if ver_res.get("content"):
        _, _, links = extract_clean_text_and_links(ver_res["content"], url)
        extracted_links = links[:30]
        # Add extracted domains as unverified
        for lk in extracted_links:
            from urllib.parse import urlparse
            p = urlparse(lk)
            d = p.netloc.lower()
            if d and d != domain:
                add_or_update_site(domain=d, title=f"استخراج شده از {domain}", status="unverified",
                                   status_reason=f"یافت شده در فهرست {url}")

    print(json.dumps({
        "status": "ok",
        "domain": domain,
        "verification": ver_res,
        "extracted_links_count": len(extracted_links)
    }, ensure_ascii=False))


def cmd_override(override_type: str, domain: str, url: str = "", value: str = ""):
    init_db()
    add_user_override(override_type, domain, target_url=url, value=value)
    print(json.dumps({"status": "ok", "override_type": override_type, "domain": domain}, ensure_ascii=False))


def cmd_connectivity(force_mode: str = None):
    if force_mode is not None:
        set_force_shutdown_mode(force_mode.lower() in ("true", "1", "yes"))
    status = get_connectivity_status(force_recheck=True)
    print(json.dumps(status, ensure_ascii=False))


def cmd_tests():
    res = run_all_acceptance_tests()
    print(json.dumps(res, ensure_ascii=False))


def cmd_stats():
    init_db()
    conn = get_db_connection()
    cur = conn.cursor()

    cur.execute("SELECT COUNT(*) as total_sites FROM sites WHERE is_deleted = 0")
    total_sites = cur.fetchone()['total_sites']

    cur.execute("SELECT COUNT(*) as working_sites FROM sites WHERE status = 'working' AND is_deleted = 0")
    working_sites = cur.fetchone()['working_sites']

    cur.execute("SELECT COUNT(*) as unknown_sites FROM sites WHERE status = 'unknown' AND is_deleted = 0")
    unknown_sites = cur.fetchone()['unknown_sites']

    cur.execute("SELECT COUNT(*) as filtered_sites FROM sites WHERE status = 'filtered' AND is_deleted = 0")
    filtered_sites = cur.fetchone()['filtered_sites']

    cur.execute("SELECT COUNT(*) as unreachable_sites FROM sites WHERE status = 'unreachable' AND is_deleted = 0")
    unreachable_sites = cur.fetchone()['unreachable_sites']

    cur.execute("SELECT COUNT(*) as total_pages FROM pages")
    total_pages = cur.fetchone()['total_pages']

    cur.execute("SELECT COUNT(DISTINCT tag) as total_tags FROM tags")
    total_tags = cur.fetchone()['total_tags']

    conn.close()
    print(json.dumps({
        "total_sites": total_sites,
        "working_sites": working_sites,
        "unknown_sites": unknown_sites,
        "filtered_sites": filtered_sites,
        "unreachable_sites": unreachable_sites,
        "total_pages": total_pages,
        "total_tags": total_tags
    }, ensure_ascii=False))


if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No command specified"}))
        sys.exit(1)

    cmd = sys.argv[1]

    if cmd == "init":
        cmd_init()
    elif cmd == "search":
        q = sys.argv[2] if len(sys.argv) > 2 else ""
        cmd_search(q)
    elif cmd == "verify":
        target = sys.argv[2] if len(sys.argv) > 2 else ""
        cmd_verify(target)
    elif cmd == "crawl":
        action = sys.argv[2] if len(sys.argv) > 2 else "start"
        q = sys.argv[3] if len(sys.argv) > 3 else ""
        depth = int(sys.argv[4]) if len(sys.argv) > 4 else 4
        pages = int(sys.argv[5]) if len(sys.argv) > 5 else 100
        cmd_crawl(action, q, depth, pages)
    elif cmd == "sites":
        status_filter = sys.argv[2] if len(sys.argv) > 2 else "all"
        search_kw = sys.argv[3] if len(sys.argv) > 3 else ""
        cmd_sites(status_filter, search=search_kw)
    elif cmd == "add_source":
        url = sys.argv[2] if len(sys.argv) > 2 else ""
        cmd_add_source(url)
    elif cmd == "override":
        ov_type = sys.argv[2]
        dom = sys.argv[3]
        url = sys.argv[4] if len(sys.argv) > 4 else ""
        val = sys.argv[5] if len(sys.argv) > 5 else ""
        cmd_override(ov_type, dom, url, val)
    elif cmd == "connectivity":
        fmode = sys.argv[2] if len(sys.argv) > 2 else None
        cmd_connectivity(fmode)
    elif cmd == "tests":
        cmd_tests()
    elif cmd == "stats":
        cmd_stats()
    else:
        print(json.dumps({"error": f"Unknown command {cmd}"}))

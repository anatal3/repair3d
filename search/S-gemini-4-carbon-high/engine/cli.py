"""Unified JSON CLI entrypoint for the Shutdown-Only Intranet Search Engine.

Invoked by Next.js server routes via `.venv/bin/python engine/cli.py <action>`
with JSON payload on stdin and UTF-8 JSON response on stdout.
"""

from __future__ import annotations
import json
import sqlite3
import sys
import warnings
from pathlib import Path

warnings.filterwarnings("ignore")

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import ahocorasick  # noqa: E402
import trafilatura  # noqa: E402

from engine.acceptance_tests import run_acceptance_suite  # noqa: E402
from engine.crawler import DeepSearchCrawler  # noqa: E402
from engine.db import DEFAULT_SQLITE_PATH, IntranetDB  # noqa: E402
from engine.seed_builder import build_initial_database  # noqa: E402
from engine.shutdown_guard import (  # noqa: E402
    build_explicit_resolver_list,
    check_international_connectivity,
    is_forbidden_foreign_dns,
)
from engine.tagger import get_tagger  # noqa: E402
from engine.verifier import DNSX_BIN, HTTPX_BIN, SiteVerifier, find_chromium_executable  # noqa: E402
from engine.crawler import KATANA_BIN  # noqa: E402


HONEST_LIMITATIONS_FA = [
    "محتوای پشت فرم ورود (Login)، چالش CAPTCHA و فایروال ضدربات (HTTP 403/429) طبق قوانین اخلاقی هرگز دور زده نمی‌شود و با برچسب «نامشخص (Unknown)» نمایش می‌یابد.",
    "سامانه هرگز ادعا نمی‌کند واژه‌ای در کل یک سایت وجود ندارد؛ گزارش عدم یافتن صرفاً محدود به تعداد صفحات واقعاً پویش‌شده (N صفحه) است.",
    "فایل‌های باینری و آرشیوی (.whl, .tar.gz, .deb, .exe, .apk, .iso) هرگز دانلود یا اجرا نمی‌شوند؛ صرفاً متن و نام پیوند آن‌ها در صفحات فهرست نمایه می‌گردد.",
    "هیچ حدس نام دامنه، مسیر مخفی یا Brute-force انجام نمی‌شود؛ منابع کشف صرفاً پایگاه‌دادهٔ اولیه، پیوندهای صفحات تاییدشده، ورودی‌های کاربر و search.bertina.ir هستند.",
    "در صورت برقراری اینترنت بین‌الملل، سامانه هیچ حالت عادی یا آزمایشی ندارد و از ثبت هرگونه داده در پایگاه‌دادهٔ اصلی خودداری می‌کند.",
]


def _read_stdin_json() -> dict:
    if sys.stdin.isatty():
        return {}
    raw = sys.stdin.read().strip()
    if not raw:
        return {}
    return json.loads(raw)


def _guard_live_write(net_state: dict) -> dict | None:
    """If international connectivity is detected, return warning payload and record NOTHING."""
    if net_state["international_connected"]:
        return {
            "ok": False,
            "blocked_by_shutdown_guard": True,
            "network": net_state,
            "error_fa": net_state["warning_fa"],
        }
    return None


def main() -> None:
    action = sys.argv[1] if len(sys.argv) > 1 else "status"
    payload = _read_stdin_json()

    # Ensure pre-shutdown initial seed database exists (built strictly from local offline_bundle/seeds/)
    if action == "init-db":
        limit = int(payload.get("bootmortis_limit", 2500))
        res = build_initial_database(DEFAULT_SQLITE_PATH, bootmortis_limit=limit)
        print(json.dumps(res, ensure_ascii=False))
        return

    if not DEFAULT_SQLITE_PATH.exists():
        build_initial_database(DEFAULT_SQLITE_PATH, bootmortis_limit=2500)

    if action == "run-acceptance-tests":
        report = run_acceptance_suite(DEFAULT_SQLITE_PATH)
        print(json.dumps(report, ensure_ascii=False))
        return

    # Read-only queries NEVER write to data/intranet_search.db
    ro_db = IntranetDB(DEFAULT_SQLITE_PATH, readonly=True)
    saved_resolvers = ro_db.get_setting("custom_resolvers", default=[]) or []
    resolver_info = build_explicit_resolver_list(saved_resolvers)

    if action == "status":
        net_state = check_international_connectivity()
        tagger = get_tagger()
        stats = ro_db.get_dashboard_stats()
        overrides = ro_db.list_overrides(limit=40)
        persisted_conns = ro_db.list_connections(limit=60)
        # Merge current sentinel probe report transparently without writing to DB if international is live
        live_conns = net_state["probes"] + persisted_conns

        tools_info = {
            "sqlite_fts5": sqlite3.sqlite_version,
            "pyahocorasick": getattr(ahocorasick, "__version__", "2.x"),
            "trafilatura": getattr(trafilatura, "__version__", "2.x"),
            "httpx_binary": HTTPX_BIN.exists(),
            "dnsx_binary": DNSX_BIN.exists(),
            "katana_binary": KATANA_BIN.exists(),
            "headless_chromium": bool(find_chromium_executable()),
            "automaton_patterns": tagger.pattern_count,
            "automaton_tags": tagger.tag_count,
        }

        print(
            json.dumps(
                {
                    "ok": True,
                    "network": net_state,
                    "resolvers": resolver_info,
                    "stats": stats,
                    "tools": tools_info,
                    "overrides": overrides,
                    "connections": live_conns,
                    "honest_limitations_fa": HONEST_LIMITATIONS_FA,
                },
                ensure_ascii=False,
            )
        )
        return

    if action == "search":
        query = str(payload.get("query") or "").strip()
        tag_filter = str(payload.get("tag_filter") or "").strip()
        net_state = check_international_connectivity()
        search_res = ro_db.search_fts(query, tag_filter=tag_filter, limit=60)
        print(
            json.dumps(
                {
                    "ok": True,
                    "network": net_state,
                    "search": search_res,
                },
                ensure_ascii=False,
            )
        )
        return

    if action == "list-sites":
        status_filter = str(payload.get("status_filter") or "all")
        search_text = str(payload.get("search_text") or "")
        limit = int(payload.get("limit") or 80)
        sites = ro_db.list_sites(status_filter=status_filter, search_text=search_text, limit=limit)
        print(
            json.dumps(
                {
                    "ok": True,
                    "sites": sites,
                    "overrides": ro_db.list_overrides(limit=50),
                },
                ensure_ascii=False,
            )
        )
        return

    if action == "crawl-state":
        job_id = str(payload.get("job_id") or "").strip()
        rw_check = IntranetDB(DEFAULT_SQLITE_PATH, readonly=True)
        verifier = SiteVerifier(db=rw_check, custom_resolvers=saved_resolvers)
        crawler = DeepSearchCrawler(db=rw_check, verifier=verifier)
        print(json.dumps({"ok": True, "job": crawler.get_job_state(job_id)}, ensure_ascii=False))
        return

    # ==========================================================
    # ALL MUTATING / LIVE NETWORK ACTIONS ENFORCE SHUTDOWN GUARD
    # ==========================================================
    net_state = check_international_connectivity()
    blocked = _guard_live_write(net_state)
    if blocked is not None:
        print(json.dumps(blocked, ensure_ascii=False))
        return

    # Shutdown confirmed -> open writable DB and persist sentinel probes honestly
    db = IntranetDB(DEFAULT_SQLITE_PATH, readonly=False)
    for p in net_state["probes"]:
        db.log_connection(
            tool=p["tool"],
            destination=p["destination"],
            resolved_ip=p["resolved_ip"],
            resolver_used=p["resolver_used"],
            purpose=p["purpose"],
            status=p["status"],
            latency_ms=p["latency_ms"],
            notes=p["notes"],
        )

    verifier = SiteVerifier(
        db=db,
        custom_resolvers=saved_resolvers,
        http_timeout_sec=float(payload.get("http_timeout_sec") or 18.0),
        slow_threshold_ms=int(payload.get("slow_threshold_ms") or 2500),
    )
    crawler = DeepSearchCrawler(
        db=db,
        verifier=verifier,
        per_host_delay_sec=float(payload.get("per_host_delay_sec") or 0.35),
    )

    if action == "add-source":
        raw_urls = payload.get("urls") or []
        if isinstance(raw_urls, str):
            raw_urls = [u.strip() for u in raw_urls.splitlines() if u.strip()]
        is_dir = bool(payload.get("is_directory", False))
        added: list[str] = []
        dir_reports: list[dict] = []

        for u in raw_urls:
            if is_dir:
                rep = crawler.extract_directory_page(u)
                dir_reports.append(rep)
                added.append(rep["directory_url"])
            else:
                sid = db.add_site_if_allowed(u, source_origin="user_added", is_directory=False)
                if sid is not None:
                    added.append(u)

        print(
            json.dumps(
                {
                    "ok": True,
                    "added_count": len(added),
                    "directory_extractions": dir_reports,
                    "network": net_state,
                },
                ensure_ascii=False,
            )
        )
        return

    if action == "verify-now":
        target_url = str(payload.get("url") or "").strip()
        res = verifier.verify_and_index_url(target_url, save_page_content=True, use_headless_for_assets=True)
        print(json.dumps({"ok": True, "result": res, "network": net_state}, ensure_ascii=False))
        return

    if action == "verify-batch":
        batch_size = min(15, max(1, int(payload.get("batch_size") or 5)))
        mode = str(payload.get("mode") or "unverified")
        with db.connect() as conn:
            if mode == "unreachable":
                rows = conn.execute(
                    "SELECT url FROM sites WHERE status = 'unreachable' ORDER BY next_check_at ASC, id ASC LIMIT ?",
                    (batch_size,),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT url FROM sites WHERE status = 'unverified' ORDER BY is_directory DESC, id ASC LIMIT ?",
                    (batch_size,),
                ).fetchall()
        results = [
            verifier.verify_and_index_url(r["url"], save_page_content=True, use_headless_for_assets=True)
            for r in rows
        ]
        print(json.dumps({"ok": True, "checked": len(results), "results": results, "network": net_state}, ensure_ascii=False))
        return

    if action == "crawl-start":
        query = str(payload.get("query") or "").strip()
        max_depth = int(payload.get("max_depth") or 4)
        max_pages = int(payload.get("max_pages") or 30)
        stop_first = bool(payload.get("stop_on_first_exact", False))
        job_id = crawler.create_deep_crawl_job(
            query=query,
            max_depth=max_depth,
            max_pages=max_pages,
            enable_bertina=True,
            stop_on_first_exact=stop_first,
        )
        job_state = crawler.run_crawl_steps(job_id, step_budget=int(payload.get("step_budget") or 4))
        print(json.dumps({"ok": True, "job": job_state, "network": net_state}, ensure_ascii=False))
        return

    if action == "crawl-step":
        job_id = str(payload.get("job_id") or "").strip()
        step_budget = int(payload.get("step_budget") or 4)
        job_state = crawler.run_crawl_steps(job_id, step_budget=step_budget)
        print(json.dumps({"ok": True, "job": job_state, "network": net_state}, ensure_ascii=False))
        return

    if action == "crawl-control":
        job_id = str(payload.get("job_id") or "").strip()
        status_cmd = str(payload.get("status") or "paused")
        job_state = crawler.set_job_status(job_id, status_cmd)
        print(json.dumps({"ok": True, "job": job_state, "network": net_state}, ensure_ascii=False))
        return

    if action == "override":
        override_type = str(payload.get("override_type") or "")
        target_url = str(payload.get("url") or "")
        scope_type = str(payload.get("scope_type") or "domain")
        tag_value = str(payload.get("tag_value") or "")
        note = str(payload.get("note") or "")
        res = db.apply_override(
            override_type=override_type,
            target_url=target_url,
            scope_type=scope_type,
            tag_value=tag_value,
            note=note,
        )
        print(json.dumps({**res, "network": net_state}, ensure_ascii=False))
        return

    if action == "save-resolvers":
        raw_list = payload.get("resolvers") or []
        if isinstance(raw_list, str):
            raw_list = [x.strip() for x in raw_list.replace(",", "\n").splitlines() if x.strip()]
        invalid_foreign = [ip for ip in raw_list if is_forbidden_foreign_dns(ip)]
        if invalid_foreign:
            print(
                json.dumps(
                    {
                        "ok": False,
                        "error_fa": f"استفاده از DNS خارجی غیرمجاز رد شد: {', '.join(invalid_foreign)}. فقط DNS داخلی یا سیستمی مجاز است.",
                    },
                    ensure_ascii=False,
                )
            )
            return
        db.set_setting("custom_resolvers", raw_list)
        updated_info = build_explicit_resolver_list(raw_list)
        print(json.dumps({"ok": True, "resolvers": updated_info, "network": net_state}, ensure_ascii=False))
        return

    print(json.dumps({"ok": False, "error_fa": f"دستور ناشناخته: {action}"}, ensure_ascii=False))


if __name__ == "__main__":
    main()

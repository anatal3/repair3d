# Adapter: S-gemini-4-carbon-high  (CLI: python -m engine.cli <action>, JSON payload on stdin; database path fixed inside the folder copy)
import os, sys, json
from urllib.parse import urlsplit
S = {"job": None}
def run(action, payload=None, timeout=500): return sh([sys.executable, "-m", "engine.cli", action], stdin=json.dumps(payload or {}), timeout=timeout, cwd=IMPL)
def start(): return {"init": run("init-db", {"bootmortis_limit": 20}), "status": {k: v for k, v in (run("status") or {}).items() if k in ("network", "tools", "resolvers")}}
def verify(url):
    run("add-source", {"urls": [url]})
    return run("verify-now", {"url": url})
def _job(term, seed, budget):
    run("add-source", {"urls": [seed]}); run("verify-now", {"url": seed})
    r = run("crawl-start", {"query": term, "max_depth": 6, "max_pages": 400, "step_budget": budget})
    S["job"] = find_id(r)
    return r
def deep(term, seed):
    r = _job(term, seed, 40)
    for _ in range(30):
        if TARGET in blob(r) or "running" not in blob(r)[:3000]: break
        r = run("crawl-step", {"job_id": S["job"], "step_budget": 40})
    return {"search": run("search", {"query": term})}
def search_local(term): return run("search", {"query": term})
def crawl_start(term, seed): return _job(term, seed, 10)
def pause(): return run("crawl-control", {"job_id": S["job"], "status": "paused"})
def tick(): return run("crawl-step", {"job_id": S["job"], "step_budget": 10})
def resume(): return run("crawl-control", {"job_id": S["job"], "status": "running"})
def override(kind, url, tag=None):
    return run("override", {"override_type": {"working": "mark_working", "delete": "delete", "wrong_tag": "wrong_tag"}[kind], "url": url,
                            "scope_type": "url" if kind == "wrong_tag" else "domain", "tag_value": tag or ""})
def site_status(url): return run("list-sites", {"search_text": urlsplit(url).hostname}).get("sites")
def listing(q): return run("list-sites", {"search_text": q}).get("sites")
def tags(url): return collect_tags(run("list-sites", {"search_text": urlsplit(url).hostname}).get("sites"))

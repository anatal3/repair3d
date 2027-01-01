# Adapter: S-gemini-3.8-flash-high  (CLI: src/engine/cli.py <command> ...; database path is fixed inside the folder copy)
import os, sys
from urllib.parse import urlsplit
BASE = [sys.executable, os.path.join(IMPL, "src", "engine", "cli.py")]
S = {"term": None}
def run(*a, timeout=500): return sh(BASE + list(a), timeout=timeout, cwd=IMPL)
def start():
    os.makedirs(os.path.join(IMPL, "data"), exist_ok=True)
    return {"init": run("init"), "connectivity": run("connectivity")}
def verify(url): return run("verify", url)
def deep(term, seed):
    run("add_source", seed); run("verify", seed)
    r = run("crawl", "start", term, "6", "400")
    for _ in range(40):
        if TARGET in blob(r) or str(r.get("status")) not in ("running", "idle"): break
        r = run("crawl", "step", term, "6", "400")
    return {"job": {k: r.get(k) for k in ("status", "pages_scanned", "queue_length")}, "search": run("search", term)}
def search_local(term): return run("search", term)
def crawl_start(term, seed):
    S["term"] = term; run("add_source", seed); run("verify", seed); return run("crawl", "start", term, "6", "400")
def pause(): return run("crawl", "pause", S["term"])
def tick(): return run("crawl", "step", S["term"], "6", "400")
def resume(): return run("crawl", "resume", S["term"])
def override(kind, url, tag=None):
    return run("override", {"working": "mark_working", "delete": "delete", "wrong_tag": "wrong_tag"}[kind], urlsplit(url).hostname, url, tag or "")
def site_status(url): return run("sites", "all", urlsplit(url).hostname)
def listing(q): return run("sites", "all", q)
def tags(url): return collect_tags(run("sites", "all", urlsplit(url).hostname))

# Adapter: S-claude-opus-5.6-max(4)  (daemon: python -m rozaneh --data --socket, JSON API on a Unix socket)
import os, sys
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit
from _http import link_bins, spawn
from _daemon import Daemon, export
SOCK = os.path.join(WORK, "engine.sock")
def _done(d):
    s = d.search_local(d.term)
    live, last = s.get("live"), s.get("last") or {}
    return live is None and str(last.get("state")) not in ("running", "queued", "None")
CFG = dict(unix=SOCK, headers={}, sites="/sites?q={q}", detail="/sites/{id}", search="/search?q={q}",
    add=lambda d, url: d.api("POST", "/sources", {"text": url, "kind": "site"}), check=lambda d, row: d.api("POST", f"/sites/{row['id']}/check", {}),
    job=lambda d, term: d.api("POST", "/search", {"term": term, "limits": {"max_depth": 6, "max_pages": 400}}), job_done=_done,
    pause=lambda d: d.api("POST", f"/search/{d.job}/pause", {}), resume=lambda d: d.api("POST", f"/search/{d.job}/resume", {}),
    override=lambda d, kind, url, tag: d.api("POST", "/overrides", {"kind": kind, "scope": "domain", "target": urlsplit(url).hostname, "tag": tag or ""}))
D = Daemon(CFG, dict(find_id=find_id, TARGET=TARGET, blob=blob, collect_tags=collect_tags))
def start():
    link_bins(os.path.join(WORK, "runtime"))
    D.p = spawn([sys.executable, "-m", "rozaneh", "--data", os.path.join(WORK, "data"), "--socket", SOCK, "--runtime", os.path.join(WORK, "runtime")], os.path.join(IMPL, "engine"), {}, os.path.join(WORK, "daemon.log"), ready="engine ready on", timeout=500)
    return {"net": D.api("POST", "/net/check", {}, timeout=200)}
export(D, globals())

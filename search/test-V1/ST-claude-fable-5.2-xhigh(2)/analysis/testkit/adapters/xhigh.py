# Adapter: S-claude-opus-5.6-xhigh  (daemon engine/daemon.py, HTTP 127.0.0.1:8799, header X-Jostar)
import os, sys
sys.path.insert(0, os.path.join(KIT, "adapters"))
from urllib.parse import urlsplit
from _http import spawn
from _daemon import Daemon, export
def _jobs(d): return [j for j in (d.api("GET", "/state").get("jobs") or []) if str(j.get("id")) == str(d.job)]
CFG = dict(port=8799, headers={"X-Jostar": "1"}, sites="/sites?q={q}", detail="/history?host={host}", search="/search?q={q}",
    add=lambda d, url: d.api("POST", "/sites", {"urls": url}), check=lambda d, row: d.api("POST", "/check", {"host": row["host"]}),
    job=lambda d, term: d.api("POST", "/deep", {"q": term}),
    job_done=lambda d: all(j.get("status") not in ("queued", "running") for j in _jobs(d)),
    pause=lambda d: d.api("POST", "/job", {"id": d.job, "action": "pause"}), resume=lambda d: d.api("POST", "/job", {"id": d.job, "action": "resume"}),
    override=lambda d, kind, url, tag: d.api("POST", "/override", {"action": {"working": "working", "delete": "delete", "wrong_tag": "wrong-tag"}[kind], "host": urlsplit(url).hostname, "tag": tag or ""}))
D = Daemon(CFG, dict(find_id=find_id, TARGET=TARGET, blob=blob, collect_tags=collect_tags))
def start():
    D.p = spawn([sys.executable, "daemon.py"], os.path.join(IMPL, "engine"), {"JOSTAR_VAR": os.path.join(WORK, "var"), "JOSTAR_ENGINE_PORT": "8799"}, os.path.join(WORK, "daemon.log"), ready="engine ready", timeout=500)
    return {"gate": D.api("POST", "/gate", {}, timeout=200)}
export(D, globals())

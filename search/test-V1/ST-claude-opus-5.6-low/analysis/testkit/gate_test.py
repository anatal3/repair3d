#!/usr/bin/env python3
"""International internet is UP (run in the normal network, not in the lab): the app must record nothing.

    gate_test.py NAME WORKDIR OUT.json     needs PostgreSQL on 127.0.0.1:5544 (trust)
Adds one harmless address through the app's own API and looks whether it was stored.
"""
import json, os, signal, subprocess, sys, time
NAME, W, OUT = sys.argv[1:4]; LOG = f"{W}/logs/gate-{NAME}"; os.makedirs(LOG, exist_ok=True)
sys.argv = ["runner.py", NAME, W, LOG, OUT]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import runner as r
PORT = "3977"; r.BASE = f"http://127.0.0.1:{PORT}"; ad = r.ad = r.ADAPT[NAME]()
env = {**r.env(), "PORT": PORT, "DATABASE_URL": f"postgresql://postgres@127.0.0.1:5544/g_{NAME}", "ROOZANEH_HOME": f"{LOG}/home/rz", "ROZANEH_DATA": f"{LOG}/data", "PEYDA_HOME": f"{LOG}/home/peyda"}
p = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", PORT], cwd=r.APP, env=env, stdout=open(LOG + "/app.log", "w"), stderr=subprocess.STDOUT, start_new_session=True)
out = {"name": NAME}
try:
    for _ in range(60):
        if r.http("GET", "/api/health", timeout=5)[0] == 200: break
        time.sleep(.5)
    ad.boot(); time.sleep(25)
    code, body = ad.add("https://salem-lab.ir"); time.sleep(5); row = ad.row("salem-lab.ir")
    job = ad.start("zzqq-gate") if NAME != "mis" else ("", {})
    out.update(add_http=code, add_answer=r.dumps(body)[:300], stored=row is not None, row=r.dumps(row)[:200], crawl_answer=r.dumps(job[1])[:200])
    out["pass"] = row is None
finally:
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    json.dump(out, open(OUT, "w"), ensure_ascii=False, indent=1); print(r.dumps(out)[:500])

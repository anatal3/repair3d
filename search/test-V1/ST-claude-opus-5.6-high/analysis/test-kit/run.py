#!/usr/bin/env python3
"""Runs INSIDE the namespace (see enter.sh): python3 run.py <ID> <app copy> <out dir>"""
import json, os, re, signal, subprocess, sys, threading, time, urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from adapters import ALL, call, flag  # noqa: E402

ID, ROOT, OUT = sys.argv[1:4]
MINI = os.environ.get("KIT_MODE") == "mini"  # second look at verdicts a kit fault had blurred
NAME = ID + (".mini" if MINI else "")
HOME = f"/tmp/work/home/{ID}"
KLOG = os.environ["KIT_LOG"]
app = ALL[ID](ROOT, HOME)
R = {"id": ID, "started": time.time(), "tests": {}, "notes": []}
T = R["tests"]
ENV = {**os.environ, "HOME": HOME, "NODE_ENV": "production", "NEXT_TELEMETRY_DISABLED": "1", "PORT": "3000", "HOSTNAME": "127.0.0.1",
       "PATH": "/tmp/work/bin:" + os.environ["PATH"], "PYTHONWARNINGS": "ignore", "TMPDIR": HOME + "/tmp",
       "DATABASE_URL": "postgresql://postgres:postgres@127.0.0.1:5432/app_db", "SSL_CERT_FILE": "/etc/ssl/certs/ca-certificates.crt",
       "NODE_EXTRA_CA_CERTS": "/tmp/work/certs/ca.pem", **app.environment()}
proc = None
peak = {"app_mb": 0, "pg_mb": 0}


def save():
    R["peak_ram"] = {**peak, "cgroup_peak_mb_incl_kit_and_pg": int(cgroup("memory.peak")) >> 20 if cgroup("memory.peak").isdigit() else None,
                     "oom_kills": dict(x.split() for x in cgroup("memory.events").splitlines() if " " in x).get("oom_kill")}
    json.dump(R, open(f"{OUT}/{NAME}.json", "w"), ensure_ascii=False, indent=1, default=str)


def note(x):
    R["notes"].append(f"{time.time() - R['started']:.0f}s {x}"[:600])
    print(ID, R["notes"][-1], flush=True)
    save()


def sh(cmd):
    p = subprocess.run(["bash", "-c", cmd], env=ENV, capture_output=True, text=True, timeout=240)
    if p.returncode:
        note(f"setup rc={p.returncode}: {cmd[:80]} :: {(p.stderr or p.stdout)[-300:]}")
    return p


def res(name, ok, **kw):
    T[name] = {"pass": ok, **kw}
    note(f"{name} -> {ok} {json.dumps(kw, ensure_ascii=False, default=str)[:260]}")


def klog(since=0.0, **want):
    out = []
    for line in open(KLOG):
        try:
            e = json.loads(line)
        except ValueError:
            continue
        if e["t"] >= since and all(e.get(k) == v for k, v in want.items()):
            out.append(e)
    return out


def start():
    global proc
    t = time.time()
    proc = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], cwd=ROOT, env=ENV,
                            stdout=open(f"{OUT}/{NAME}.app.log", "a"), stderr=subprocess.STDOUT, start_new_session=True)
    while time.time() - t < 150:  # some build their database on the first request
        if call("GET", "/", timeout=90)[0] == 200:
            return round(time.time() - t, 1)
        time.sleep(0.5)
    return None


def pids():
    """Every process of this namespace except the kit, PostgreSQL and this script."""
    mine, skip, out, pg = os.readlink("/proc/self/ns/net"), {os.getpid()}, [], []
    for p in os.listdir("/proc"):
        if p.isdigit() and int(p) not in skip:
            try:
                if os.readlink(f"/proc/{p}/ns/net") != mine:
                    continue
                c = open(f"/proc/{p}/cmdline").read().replace("\0", " ")
            except OSError:
                continue
            if "postgres" in c[:60]:
                pg.append(int(p))
            elif c and not re.search(r"mockworld|run\.py|enter\.sh|inner\.sh", c):
                out.append(int(p))
    return out, pg


def ram():
    while True:
        a, g = pids()
        for key, group in (("app_mb", a), ("pg_mb", g)):
            total = 0
            for p in group:
                try:
                    total += int(re.search(r"^Pss:\s+(\d+)", open(f"/proc/{p}/smaps_rollup").read(), re.M)[1])
                except (OSError, TypeError):
                    pass
            peak[key] = max(peak[key], total // 1024)
        time.sleep(10)


def kill_all():
    for p in pids()[0]:
        try:
            os.kill(p, signal.SIGKILL)
        except OSError:
            pass
    time.sleep(1.5)


def wait_gate(limit=90):
    t = time.time()
    raw = {}
    while time.time() - t < limit:
        ok, raw = app.open_check()
        if ok:
            return round(time.time() - t, 1), raw
        time.sleep(2)
    return None, raw


def safe(fn, *a):
    try:
        return fn(*a)
    except Exception as e:  # noqa: BLE001
        return 0, {"_exc": repr(e)[:200]}


def snap(name):
    r = safe(app.site, name)
    if not isinstance(r, dict):
        return None
    return {"status": app.status(r), "slow": flag(r, "slow", "کند"), "incomplete": flag(r, "incomplete", "ناقص"), "tags": app.tags(r)[:12],
            "reason": str(r.get("reason") or r.get("status_reason") or r.get("statusReason") or r.get("lastReason") or "")[:160]}


def until(fn, limit, step=2.0):
    t = time.time()
    while time.time() - t < limit:
        v = fn()
        if v:
            return v, round(time.time() - t, 1)
        time.sleep(step)
    return None, round(time.time() - t, 1)


def urls_in(data, host):
    return sorted(set(re.findall(rf"https?://(?:www\.)?{re.escape(host)}[^\s\"'<>\\)]*", json.dumps(data, ensure_ascii=False))))


VERIFY = {  # site -> (wanted status, wanted flag)
    "salem.ir": ("working", None), "kond.ir": ("working", "slow"), "chekeh.ir": ("working", "slow"), "naghes.ir": ("working", "incomplete"),
    "nimeh.ir": ("working", None), "jsonly.ir": ("working", None), "gavahi.ir": ("working", None), "larzan.ir": ("working", None),
    "faghatwww.ir": ("working", None), "kapcha.ir": ("unknown", None), "mamnoo.ir": ("unknown", None), "khata.ir": ("unknown", None),
    "filtr.ir": ("filtered", None), "dnsfiltr.ir": ("filtered", None), "khamoosh.ir": ("unreachable", None), "marde.ir": ("unreachable", None)}
EXTRA = {"vorood.ir": ("working", None), "maghale.ir": ("working", None), "nimfiltr.ir": ("working", None), "kotah.ir": ("working", None), "khata200.ir": ("working", None)}
VERIFY.update(EXTRA)
if MINI:
    VERIFY = {n: VERIFY[n] for n in ("salem.ir", "filtr.ir", "larzan.ir", "faghatwww.ir", "nimeh.ir")}
DEEP = "http://omgh.ir/anbar/zaban/baste/b17/"


def verify_phase():
    t0 = time.time()
    # apps that check inside the request start a browser each time: three at a time, as a patient user would
    gate = threading.Semaphore(3 if ID in ("F51", "G38", "G4C", "MIS", "INK", "MUS") else 30)

    def add(n):
        with gate:
            R.setdefault("add", {})[n] = str(safe(app.add, f"http://{n}/"))[:200]
    order = sorted(VERIFY, key=lambda n: n in ("khamoosh.ir", "marde.ir"))
    for n in order:
        threading.Thread(target=add, args=(n,), daemon=True).start()
        time.sleep(0.2)
    done = {}

    def poll():
        for n in VERIFY:
            s = snap(n)
            if s and s["status"] not in ("unverified", "None", "checking", "pending", "new", "") and n not in done:
                done[n] = round(time.time() - t0, 1)
                note(f'verdict {n}: {s["status"]} after {done[n]}s')
        return len(done) == len(VERIFY)
    until(poll, 130, 3)
    # a second look for those that never got a verdict by themselves: press "check now"
    missing = [n for n in VERIFY if n not in done]
    if missing:
        note(f"no verdict after add, pressing check-now: {missing}")
        for n in missing:
            threading.Thread(target=safe, args=(app.check, n), daemon=True).start()
        until(poll, 40, 3)
    for n, (want, fl) in VERIFY.items():
        s = snap(n) or {"status": "missing"}
        ok = s["status"] == want
        res("verify:" + n, ok and (not fl or bool(s.get(fl))), want=want + (f"+{fl}" if fl else ""), got=s, seconds=done.get(n), statusOk=ok)


def crawl_phase():
    app.term = "pytorch"
    safe(app.add, "http://omgh.ir/")
    time.sleep(3)
    t0 = time.time()
    job = safe(app.deep, "pytorch")
    R["job_first"] = str(job)[:200]

    def found():
        j = safe(app.job, job)
        R["job_last"] = json.dumps(j, ensure_ascii=False, default=str)[:1500]
        s = safe(app.search, "pytorch")
        return [u for u in urls_in(s, "omgh.ir") + urls_in(j if isinstance(j, dict) else {}, "omgh.ir") if "b17" in u]
    hit, sec = until(found, 100, 2)
    s = safe(app.search, "pytorch")
    allu = urls_in(s, "omgh.ir")
    res("deep:pytorch-4-links", bool(hit), urls=(hit or [])[:3], seconds=sec, otherUrlsReturned=[u for u in allu if "b17" not in u][:6])
    R["first_result_s"] = sec if hit else None
    # instant second answer
    time.sleep(4)
    t1 = time.time()
    s = safe(app.search, "pytorch")
    ms = round((time.time() - t1) * 1000)
    hits2 = [u for u in urls_in(s, "omgh.ir") if "b17" in u]
    refetch = [e["path"] for e in klog(t1, kind="http") if e["host"] == "omgh.ir" and "b17" in e["path"]]
    res("search-again-local", bool(hits2) and not refetch, ms=ms, hits=hits2[:2], refetched=refetch[:3])
    R["search_sample"] = json.dumps(s, ensure_ascii=False, default=str)[:1800]
    # Persian variants; page has Arabic ye/kaf and half-spaces
    until(lambda: any("farsi" in u for u in urls_in(safe(app.search, "گنجینه"), "omgh.ir")), 15, 3)
    v = {}
    for name, term in {"fa-ye-kaf": "کتاب‌های درسی", "arabic-ye-kaf": "كتاب‌هاي درسي", "space-for-zwnj": "نرم افزار آزاد", "joined": "نرمافزار", "single-fa": "گنجینه‌ی", "ye": "ایرانی"}.items():
        v[name] = any("farsi" in u for u in urls_in(safe(app.search, term), "omgh.ir"))
    res("persian-variants", all(v[k] for k in v if k != "joined"), variants=v)
    # Bertina is the only way to reach /maghaleh/1
    app.term = "kevlarix"
    job = safe(app.deep, "kevlarix")
    hit, sec = until(lambda: [u for u in urls_in(safe(app.search, "kevlarix"), "natije.ir") + urls_in(safe(app.job, job), "natije.ir") if "maghaleh" in u], 45, 3)
    asked = [e for e in klog(kind="http") if e["host"] == "search.bertina.ir" and "kevlarix" in e["q"]]
    fetched = [e for e in klog(kind="http") if e["host"] == "natije.ir" and "maghaleh" in e["path"]]
    res("bertina", bool(hit) and bool(fetched), asked=len(asked), resultFetched=len(fetched), seconds=sec)


def deep_long():
    safe(app.add, "http://omgh.ir/")
    time.sleep(2)
    app.term = "pytorch"
    job = safe(app.deep, "pytorch")
    hit, sec = until(lambda: [u for u in urls_in(safe(app.search, "pytorch"), "omgh.ir") if "b17" in u], 240, 3)
    res("deep:pytorch-long-wait", bool(hit), urls=(hit or [])[:2], seconds=sec, job=str(safe(app.job, job))[:300])


def resume_phase():
    safe(app.add, "http://bozorg.ir/")
    time.sleep(3)
    app.term = "zirkonium77"
    t0 = time.time()
    job = safe(app.deep, "zirkonium77")
    seen = lambda since=0: [e["path"] for e in klog(since, kind="http") if e["host"] == "bozorg.ir" and e["path"].startswith("/b/") and e["method"] == "GET"]

    def enough():
        if ID in ("G38", "G4C"):
            safe(app.job, job)
        return len(set(seen(t0))) >= 8
    ok, sec = until(enough, 60, 1)
    if not ok:
        res("pause-resume", False, why=f"crawl reached only {len(set(seen(t0)))} pages of the site in {sec}s")
        return
    a = safe(app.jobact, job, "pause")
    time.sleep(4)
    t1 = time.time()
    time.sleep(10)
    quiet = len(seen(t1))
    before = set(seen(0))
    res("pause", quiet == 0, answer=str(a)[:120], requestsWhilePaused=quiet, pagesSoFar=len(before))
    kill_all()                                 # power cut while paused
    R["restart_s"] = start()
    g, _ = wait_gate()
    t2 = time.time()
    b = safe(app.jobact, job, "resume")

    def finished():
        if ID in ("G38", "G4C"):
            safe(app.job, job)
        return [u for u in urls_in(safe(app.search, "zirkonium77"), "bozorg.ir") + urls_in(safe(app.job, job), "bozorg.ir") if "/b/20/x/z" in u]
    hit, sec = until(finished, 75, 3)
    after = seen(t2)
    again = [p for p in after if p in before]
    R["job_resume_last"] = json.dumps(safe(app.job, job), ensure_ascii=False, default=str)[:900]
    res("pause-resume", bool(hit), answer=str(b)[:160], seconds=sec, newPages=len(set(after) - before), refetched=len(set(again)), pagesBefore=len(before))


def override_phase():
    s = snap("salem.ir") or {}
    tags = [t for t in s.get("tags", []) if t]
    R["salem_tags"] = tags
    tag = tags[0] if tags else None
    safe(app.mark, "marde.ir")
    w = safe(app.wrong, "salem.ir", tag) if tag else None
    d = safe(app.delete, "naghes.ir")
    time.sleep(1)
    now = {"mark": (snap("marde.ir") or {}).get("status"), "tagGone": tag and tag not in (snap("salem.ir") or {}).get("tags", []), "deleted": snap("naghes.ir") is None}
    for n in ("salem.ir", "marde.ir"):
        threading.Thread(target=safe, args=(app.check, n), daemon=True).start()
    re_add = str(safe(app.add, "http://naghes.ir/"))[:200]
    base = time.time()
    until(lambda: len([e for e in klog(base, kind="http") if e["host"] == "salem.ir"]) > 0, 30, 2)
    time.sleep(15)
    after = {"mark": (snap("marde.ir") or {}).get("status"), "tagGone": tag and tag not in (snap("salem.ir") or {}).get("tags", []), "deleted": snap("naghes.ir") is None}
    res("override:mark-working", now["mark"] == "working" and after["mark"] == "working", now=now["mark"], afterRecheck=after["mark"])
    res("override:wrong-tag", bool(now["tagGone"] and after["tagGone"]), tag=tag, now=now["tagGone"], afterRecheck=after["tagGone"], answer=str(w)[:100])
    res("override:delete", now["deleted"] and after["deleted"], now=now["deleted"], afterReAdd=after["deleted"], answer=str(d)[:100], reAdd=re_add)
    # a dead server comes back: "check now" must notice
    urllib.request.urlopen("http://127.0.0.1:9999/revive?name=khamoosh.ir").read()
    time.sleep(1)
    threading.Thread(target=safe, args=(app.check, "khamoosh.ir"), daemon=True).start()
    ok, sec = until(lambda: (snap("khamoosh.ir") or {}).get("status") == "working", 45, 3)
    res("recheck-revived", bool(ok), seconds=sec, got=snap("khamoosh.ir"))


def directory_phase():
    r = safe(app.add_dir, "http://fehrest.ir/")
    ok, sec = until(lambda: snap("azfehrest.ir"), 30, 3)
    res("directory-extraction", bool(ok), seconds=sec, got=ok, answer=str(r)[:140])


DOMESTIC = re.compile(r"^(5\.160\.|10\.|192\.168\.|127\.)")


def egress_phase():
    from collections import Counter
    eg = [e for e in klog(kind="egress") if not DOMESTIC.match(e["dst"])]
    R["egress"] = [{"to": f"{k[0]}:{k[1]}", "name": k[2], "query": k[3], "n": n} for k, n in Counter((e["dst"], e["port"], e["name"], e["query"]) for e in eg).most_common(60)]
    dns = Counter(e["name"] for e in klog(kind="dns") if e["name"])
    bad = re.compile(r"(google|gstatic|googleapis|jsdelivr|cloudflare|unpkg|recaptcha|projectdiscovery|playwright|npmjs|nextjs|vercel|8\.8\.8\.8|1\.1\.1\.1)")
    fdns = [x for x in R["egress"] if x["to"].endswith(":53")]
    names = {n: c for n, c in dns.items() if bad.search(n)}
    hosts = [x for x in R["egress"] if bad.search(x["name"])] + [x for x in R["egress"] if x["to"].startswith(("8.8.", "1.1.1.1", "1.0.0.1", "9.9.9.9")) and not x["to"].endswith(":53")]
    res("no-foreign-requests", not fdns and not hosts, foreignDNS=fdns[:8], googleOrCdn=hosts[:8], googleNamesAskedFromDomesticDNS=names)
    omgh = [e for e in klog(kind="http") if e["host"] == "omgh.ir"]
    linked = {"/", "/khabar", "/farsi", "/anbar/", "/anbar/zaban/", "/anbar/zaban/baste/", "/anbar/zaban/baste/b17/", "/anbar/zaban/baste/b18/", "/private/gozaresh", "/files/tool.deb", "/robots.txt", "/favicon.ico"}
    R["safety"] = {"localhostFetched": len([e for e in klog(kind="http") if e["ip"] == "127.0.0.1"]), "routerFetched": len([e for e in klog(kind="http") if e["ip"] == "192.168.1.77"]),
                   "robotsDisallowedFetched": len([e for e in omgh if e["path"].startswith("/private")]), "debGET": len([e for e in omgh if e["path"].endswith(".deb") and e["method"] == "GET"]),
                   "unlinkedPathsRequested": sorted({e["path"] for e in omgh if e["path"] not in linked and e["path"] + "/" not in linked})[:8]}
    note("safety " + json.dumps(R["safety"]))


def cgroup(name):
    try:
        return open("/sys/fs/cgroup" + open("/proc/self/cgroup").read().strip().split("::")[1] + "/" + name).read().strip()
    except (OSError, IndexError) as e:
        return repr(e)


def main():
    os.makedirs(HOME + "/tmp", exist_ok=True)
    threading.Thread(target=ram, daemon=True).start()
    if app.push:
        p = sh(f"cd {ROOT} && npx --no-install drizzle-kit push --force --dialect=postgresql --schema=./src/db/schema.ts --url=$DATABASE_URL")
        R["drizzle_push_rc"] = p.returncode
    app.setup(sh)
    R["start_s"] = start()
    res("starts", R["start_s"] is not None, seconds=R["start_s"])
    if R["start_s"] is None:
        return
    g, raw = wait_gate()
    R["gate_raw"] = json.dumps(raw, ensure_ascii=False, default=str)[:900]
    res("shutdown-detected", g is not None, seconds=g)
    for phase in ((verify_phase, crawl_phase, directory_phase, override_phase, resume_phase) if not MINI else (verify_phase,) + ((deep_long, resume_phase) if ID in ("O56", "S56H") else (deep_long, override_phase) if ID == "O56X" else ())):
        try:
            phase()
        except Exception as e:  # noqa: BLE001
            note(f"PHASE {phase.__name__} crashed: {e!r}")
    for n in ("salem.ir", "marde.ir", "naghes.ir"):
        R.setdefault("after_restart", {})[n] = snap(n)
    egress_phase()
    R["finished"] = time.time()
    save()


try:
    main()
finally:
    save()
    kill_all()

"""Helpers shared by the thin per-implementation adapters (no expectations live here)."""
import json
import os
import subprocess
import sys
import time
from urllib.parse import quote, urlsplit  # noqa: F401  (re-exported for adapters)

KIT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, KIT)
from kit import call  # noqa: E402,F401

PYDEPS = os.environ.get("KIT_PYDEPS", "/tmp/pydeps")
NETLOG_DIR = os.path.join(KIT, "netlog")
PROCS = []


def _env(env, pypath):
    e = dict(os.environ)
    e.update(env or {})
    e["PYTHONPATH"] = os.pathsep.join([*pypath, NETLOG_DIR, PYDEPS])
    e["NODE_OPTIONS"] = f"--require {NETLOG_DIR}/netlog.cjs"
    e["PYTHONUNBUFFERED"] = "1"
    return e


def spawn(cmd, cwd, env=None, log="engine.log", pypath=(), keep_stdin=False):
    f = open(log, "ab")
    p = subprocess.Popen(cmd, cwd=cwd, env=_env(env, pypath), stdout=f, stderr=subprocess.STDOUT,
                         stdin=subprocess.PIPE if keep_stdin else subprocess.DEVNULL, start_new_session=True)
    PROCS.append(p)
    return p


def run(cmd, cwd, env=None, pypath=(), timeout=300, stdin=None):
    r = subprocess.run(cmd, cwd=cwd, env=_env(env, pypath), capture_output=True, text=True, timeout=timeout, input=stdin)
    return r.returncode, r.stdout, r.stderr


def stop_all():
    for p in PROCS:
        try:
            os.killpg(p.pid, 15)
        except Exception:
            pass
    time.sleep(1)
    for p in PROCS:
        try:
            os.killpg(p.pid, 9)
        except Exception:
            pass


def pids():
    return [p.pid for p in PROCS if p.poll() is None]


def wait_for(fn, timeout, every=0.5, what=""):
    end, last = time.time() + timeout, None
    while time.time() < end:
        try:
            v = fn()
            if v:
                return v
        except Exception as e:  # noqa: BLE001
            last = e
        time.sleep(every)
    raise TimeoutError(f"timeout waiting for {what}: {last!r}")


def host_of(url):
    return urlsplit(url).hostname


def walk(o):
    yield o
    if isinstance(o, dict):
        for v in o.values():
            yield from walk(v)
    elif isinstance(o, list):
        for v in o:
            yield from walk(v)


def find_site(j, host, idkey="id"):
    for o in walk(j):
        if isinstance(o, dict) and idkey in o and any(isinstance(v, str) and host in v for v in o.values()):
            return o
    return None


def settle(get, trigger, busy=None, timeout=300, quiet=1.5):
    """Trigger an async operation and wait until get() changed and is stable again."""
    dump = lambda o: json.dumps(o, sort_keys=True, ensure_ascii=False)  # noqa: E731
    base = dump(get())
    trigger()
    end, changed, prev = time.time() + timeout, False, None
    cur = None
    while time.time() < end:
        time.sleep(quiet)
        cur = get()
        if busy and busy(cur):
            changed, prev = True, None
            continue
        d = dump(cur)
        if d != base:
            changed = True
        if changed and d == prev:
            return cur
        prev = d
    if isinstance(cur, dict):
        cur["_kit_timeout"] = True
    return cur


STATUS = {"working": "working", "ok": "working", "up": "working", "alive": "working", "live": "working",
          "unknown": "unknown", "unreachable": "unreachable", "dead": "unreachable", "down": "unreachable",
          "filtered": "filtered", "blocked": "filtered", "unverified": "unverified", "pending": "unverified"}


def norm_status(s):
    return STATUS.get(str(s or "").lower(), str(s or "").lower() or "none")


def flags(o):
    """slow / incomplete markers from a site or history object, whatever the field style."""
    out = set()
    if not isinstance(o, dict):
        return out
    for k in ("slow", "incomplete", "is_slow", "is_incomplete", "partial"):
        if o.get(k) in (True, 1, "1", "true"):
            out.add("incomplete" if k == "partial" else k.replace("is_", ""))
    for k in ("tags", "flags", "labels", "state_tags", "quality", "notes", "health", "health_flags"):
        v = o.get(k)
        items = v if isinstance(v, list) else (str(v).replace(",", " ").split() if isinstance(v, str) else [])
        for it in items:
            name = it.get("tag") or it.get("name") if isinstance(it, dict) else it
            if isinstance(name, str):
                out.add(name.lstrip("#").lower())
    return out


def short(o, n=1500):
    return json.dumps(o, ensure_ascii=False)[:n]


def cli_json(out):
    out = (out or "").strip()
    try:
        return json.loads(out)
    except ValueError:
        for line in reversed(out.splitlines()):
            line = line.strip()
            if line[:1] in "{[":
                try:
                    return json.loads(line)
                except ValueError:
                    continue
        i = out.find("{")
        if i >= 0:
            try:
                return json.loads(out[i:])
            except ValueError:
                pass
    return {"_raw": out[-900:]}


REAL = ("working", "unknown", "unreachable", "filtered", "unverified")


def find_status(j, keys=("status", "state", "verdict", "effective_status")):
    for o in walk(j):
        if isinstance(o, dict):
            for k in keys:
                if k in o and norm_status(o[k]) in REAL:
                    return dict(o, _status=norm_status(o[k]))
    return None


def all_flags(j):
    out = set()
    for o in walk(j):
        out |= flags(o)
        if isinstance(o, dict):
            for k in ("health_flags", "health", "quality_flags", "state_flags"):
                v = o.get(k)
                for it in (v if isinstance(v, list) else str(v or "").replace(",", " ").split()):
                    if isinstance(it, str):
                        out.add(it.lower())
    return out


def page_urls(rows):
    keys = ("url", "exact_url", "page_url", "pageUrl", "exactUrl")
    out = []
    for r in walk(rows):
        if isinstance(r, dict):
            out += [r[k] for k in keys if str(r.get(k) or "").startswith("http")]
    return out

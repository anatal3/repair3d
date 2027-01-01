"""Tiny helpers shared by adapters of daemon-style engines (no test logic here)."""
import http.client, json, os, socket, subprocess, time
class _Unix(http.client.HTTPConnection):
    def __init__(self, path, timeout):
        super().__init__("localhost", timeout=timeout); self._p = path
    def connect(self):
        s = socket.socket(socket.AF_UNIX); s.settimeout(self.timeout); s.connect(self._p); self.sock = s
def call(method, path, body=None, headers=None, port=None, unix=None, timeout=120):
    conn = _Unix(unix, timeout) if unix else http.client.HTTPConnection("127.0.0.1", port, timeout=timeout)
    data = json.dumps(body).encode() if body is not None else None
    h = {"Content-Type": "application/json"}; h.update(headers or {})
    try:
        conn.request(method, path, body=data, headers=h)
        r = conn.getresponse(); raw = r.read().decode("utf-8", "replace"); code = r.status
    except Exception as e:
        return {"_error": f"{type(e).__name__}: {e}"}
    finally:
        conn.close()
    try: j = json.loads(raw)
    except Exception: j = {"_text": raw[:400]}
    if isinstance(j, dict): j["_http"] = code
    return j
def find_row(raw, host):
    q = [raw]
    while q:
        c = q.pop(0)
        if isinstance(c, dict):
            if "status" in c and any(isinstance(v, str) and host in v for v in c.values()): return c
            q.extend(v for v in c.values() if isinstance(v, (dict, list)))
        elif isinstance(c, list): q.extend(v for v in c if isinstance(v, (dict, list)))
    return None
def hist_len(raw):
    q = [raw]
    while q:
        c = q.pop(0)
        if isinstance(c, dict):
            for k, v in c.items():
                if isinstance(v, list) and ("hist" in k.lower() or "checks" in k.lower()): return len(v)
            q.extend(v for v in c.values() if isinstance(v, (dict, list)))
    return 0
def wait(fn, timeout=300, step=1.0):
    end = time.time() + timeout
    while time.time() < end:
        try:
            v = fn()
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
def spawn(cmd, cwd, env, log, ready=None, port=None, unix=None, timeout=400):
    e = dict(os.environ); e.update(env)
    p = subprocess.Popen(cmd, cwd=cwd, env=e, stdout=open(log, "w"), stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL)
    def up():
        if p.poll() is not None: raise RuntimeError("engine exited: " + open(log).read()[-500:])
        if ready and ready in open(log, errors="replace").read(): return True
        if unix and os.path.exists(unix): return True
        if port:
            s = socket.socket(); s.settimeout(1)
            try: s.connect(("127.0.0.1", port)); return True
            except Exception: return False
            finally: s.close()
        return False
    end = time.time() + timeout
    while time.time() < end:
        if up(): return p
        time.sleep(0.5)
    raise RuntimeError("engine not ready: " + open(log, errors="replace").read()[-500:])
def rss(p):
    """Peak resident memory (MB) of the process and all its descendants (sum of VmHWM)."""
    try:
        kids = {}
        for d in os.listdir("/proc"):
            if d.isdigit():
                try:
                    kids.setdefault(int(open(f"/proc/{d}/stat").read().rsplit(")", 1)[1].split()[1]), []).append(int(d))
                except Exception:
                    pass
        todo, total = [p.pid], 0.0
        while todo:
            pid = todo.pop()
            todo += kids.get(pid, [])
            try:
                for line in open(f"/proc/{pid}/status"):
                    if line.startswith("VmHWM"):
                        total += int(line.split()[1]) / 1024
            except Exception:
                pass
        return round(total, 1)
    except Exception:
        return None

def link_bins(runtime_dir):
    """Expose the pinned projectdiscovery binaries (dnsx, httpx, katana) where the engine expects its runtime/bin."""
    src = os.environ.get("PDBIN") or ""
    made = []
    if src and os.path.isdir(src):
        os.makedirs(os.path.join(runtime_dir, "bin"), exist_ok=True)
        for n in os.listdir(src):
            dst = os.path.join(runtime_dir, "bin", n)
            if not os.path.exists(dst):
                os.symlink(os.path.join(src, n), dst)
            made.append(n)
    return made

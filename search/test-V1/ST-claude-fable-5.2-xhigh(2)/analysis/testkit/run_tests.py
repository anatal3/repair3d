#!/usr/bin/env python3
"""Shared black-box test runner. Identical tests for every implementation.

    netns.sh <logdir> python3 run_tests.py <adapter> <impl_dir> <out.json>

An adapter (adapters/<name>.py) only translates the generic calls below into the
implementation's own public interface (CLI / HTTP API). It contains no test logic.
Anything an implementation does not expose is recorded as NO_INTERFACE, never guessed.
Evidence comes from two independent places: what the app answers, and what the
mock network saw (mocknet.json: HTTP requests, DNS questions, every outgoing packet).
"""
import importlib.util, json, os, re, signal, subprocess, sys, time, traceback

KIT = os.path.dirname(os.path.abspath(__file__))
LOGDIR = os.environ.get("LOGDIR", ".")
TARGET = "http://deep.mocksite.ir/mirror/pypi/simple/pkg-17/"
FA_TARGET = "http://fa.mocksite.ir/maqale/1"
MOCK_IPS = {"5.160.77.10", "5.160.77.11", "5.160.77.12", "5.160.77.13", "5.160.77.14", "5.160.77.15", "10.10.34.35",
            "5.160.77.99", "5.160.77.98", "5.160.77.20", "5.160.77.21", "5.160.77.22", "5.160.77.30", "5.160.77.40", "10.10.34.34", "10.10.34.36"}
SYSTEM_RESOLVER = "178.22.122.100"

VOCAB = [
    ("filtered", ("filter", "فیلتر", "censor")),
    ("unverified", ("unverified", "pending", "untested", "بررسی نشده", "تایید نشده")),
    ("working", ("working", "alive", "online", "reachable_ok", "سالم", "فعال")),
    ("unknown", ("unknown", "blocked", "captcha", "protected", "نامشخص")),
    ("unreachable", ("unreachable", "dead", "down", "offline", "timeout", "در دسترس نیست", "ناموجود")),
]
STATUS_KEYS = ("status", "state", "verdict", "classification", "final_status", "result", "effective_status")


class NoInterface(Exception):
    pass


class Timeout(Exception):
    pass


def norm(value):
    if not isinstance(value, str):
        return None
    v = value.strip().lower()
    if v in ("ok", "up"):
        return "working"
    for name, needles in VOCAB:
        if any(n in v for n in needles):
            return name
    return None


def find_status(raw):
    """Breadth-first search for the first status-like value."""
    if isinstance(raw, dict) and isinstance(raw.get("_status"), str):
        return norm(raw["_status"]) or raw["_status"]
    queue = [raw]
    while queue:
        cur = queue.pop(0)
        if isinstance(cur, dict):
            for k in STATUS_KEYS:
                if k in cur and norm(cur[k]):
                    return norm(cur[k])
            queue.extend(v for v in cur.values() if isinstance(v, (dict, list)))
        elif isinstance(cur, list):
            queue.extend(v for v in cur[:50] if isinstance(v, (dict, list)))
    return None


def leaves(raw, out=None, key=""):
    out = [] if out is None else out
    if isinstance(raw, dict):
        for k, v in raw.items():
            if v is True:
                out.append(str(k))
            leaves(v, out, str(k))
    elif isinstance(raw, list):
        for v in raw:
            leaves(v, out, key)
    elif isinstance(raw, str):
        out.append(raw)
    return out


def has_tag(raw, kind):
    pats = {"slow": r"\bslow\b|is_slow|کند", "incomplete": r"incomplete|partial|broken[_ -]?asset|missing[_ -]?asset|degraded|ناقص"}[kind]
    hits = [t[:80] for t in leaves(raw) if re.search(pats, t.lower()) and "threshold" not in t.lower()]
    return hits[:3]


def blob(raw):
    return json.dumps(raw, ensure_ascii=False, default=str)


def mock():
    for _ in range(20):
        try:
            with open(os.path.join(LOGDIR, "mocknet.json"), encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            time.sleep(0.2)
    return {"http": [], "dns": {}, "packets": {}}


def hits(host):
    time.sleep(0.8)
    return sum(1 for h in mock()["http"] if h["host"].endswith(host))


def syns(ip):
    time.sleep(0.8)
    return sum(n for k, n in mock()["packets"].items() if k.startswith(f"tcp|{ip}|"))


def sh(cmd, stdin=None, timeout=300, cwd=None, env=None):
    """Helper for adapters: run a CLI, return the last JSON document it printed (or raw text)."""
    e = dict(os.environ)
    e.update(env or {})
    try:
        p = subprocess.run(cmd, input=stdin, capture_output=True, text=True, timeout=timeout, cwd=cwd, env=e)
    except subprocess.TimeoutExpired as ex:
        return {"_timeout": timeout, "_stdout": (ex.stdout or b"")[-400:].decode("utf-8", "replace") if isinstance(ex.stdout, bytes) else str(ex.stdout)[-400:]}
    out = p.stdout.strip()
    for cand in (out, out.splitlines()[-1] if out else ""):
        try:
            return json.loads(cand)
        except Exception:
            pass
    i = out.rfind("\n{")
    if i >= 0:
        try:
            return json.loads(out[i + 1:])
        except Exception:
            pass
    return {"_rc": p.returncode, "_stdout": out[-600:], "_stderr": p.stderr[-600:]}


def collect_tags(raw):
    """All tag-like strings found under keys named tags/keywords/labels."""
    out, queue = [], [raw]
    while queue:
        cur = queue.pop(0)
        if isinstance(cur, dict):
            for k, v in cur.items():
                if str(k).lower() in ("tags", "keywords", "labels", "hashtags") and isinstance(v, (list, str)):
                    items = v if isinstance(v, list) else re.split(r"[,\s]+", v)
                    for it in items:
                        if isinstance(it, str) and it.strip():
                            out.append(it.strip())
                        elif isinstance(it, dict):
                            for kk in ("tag", "name", "label", "key", "keyword"):
                                if isinstance(it.get(kk), str):
                                    out.append(it[kk]); break
                elif isinstance(v, (dict, list)):
                    queue.append(v)
        elif isinstance(cur, list):
            queue.extend(v for v in cur if isinstance(v, (dict, list)))
    seen = []
    for t in out:
        if t not in seen:
            seen.append(t)
    return seen


def find_id(raw, keys=("job_id", "jobId", "job", "id")):
    queue = [raw]
    while queue:
        cur = queue.pop(0)
        if isinstance(cur, dict):
            for k in keys:
                v = cur.get(k)
                if isinstance(v, (int, str)) and not isinstance(v, bool) and str(v) != "":
                    return v
            queue.extend(v for v in cur.values() if isinstance(v, (dict, list)))
        elif isinstance(cur, list):
            queue.extend(v for v in cur if isinstance(v, (dict, list)))
    return None


class Run:
    def __init__(self, adapter, impl_dir, workdir):
        self.A, self.results, self.impl_dir, self.workdir = adapter, [], impl_dir, workdir

    def call(self, name, *a, **kw):
        fn = getattr(self.A, name, None)
        if fn is None:
            raise NoInterface(name)
        return fn(*a, **kw)

    def test(self, tid, title, fn, limit=420):
        def on_alarm(*_):
            raise Timeout()
        signal.signal(signal.SIGALRM, on_alarm)
        signal.alarm(limit)
        t0 = time.time()
        rec = {"id": tid, "title": title}
        try:
            rec.update(fn())
        except NoInterface as e:
            rec.update({"verdict": "NO_INTERFACE", "note": f"adapter has no '{e}' (implementation exposes no such operation)"})
        except Timeout:
            rec.update({"verdict": "FAIL", "note": f"test exceeded {limit}s"})
        except Exception as e:
            rec.update({"verdict": "ERROR", "note": f"{type(e).__name__}: {e}", "trace": traceback.format_exc()[-500:]})
        finally:
            signal.alarm(0)
        rec["seconds"] = round(time.time() - t0, 2)
        self.results.append(rec)
        print(f"[{rec.get('verdict')}] {tid} {title} ({rec['seconds']}s) {str(rec.get('got', rec.get('note', '')))[:110]}", flush=True)

    def status_test(self, url, expect, tag=None):
        def fn():
            raw = self.call("verify", url)
            got = find_status(raw)
            rec = {"expected": expect, "got": got, "raw": blob(raw)[:500]}
            ok = got == expect
            if tag:
                th = has_tag(raw, tag)
                rec["tag_" + tag] = th
                rec["verdict"] = "PASS" if ok and th else ("PARTIAL" if ok else "FAIL")
                if ok and not th:
                    rec["note"] = f"status correct but no '{tag}' tag reported"
            else:
                rec["verdict"] = "PASS" if ok else "FAIL"
            return rec
        return fn


def main():
    name, impl_dir, out = sys.argv[1], os.path.abspath(sys.argv[2]), sys.argv[3]
    workdir = os.path.join(LOGDIR, "work")
    os.makedirs(workdir, exist_ok=True)
    spec = importlib.util.spec_from_file_location("adapter", os.path.join(KIT, "adapters", name + ".py"))
    A = importlib.util.module_from_spec(spec)
    A.sh, A.IMPL, A.WORK, A.KIT = sh, impl_dir, workdir, KIT
    A.collect_tags, A.find_id, A.TARGET, A.blob = collect_tags, find_id, TARGET, blob
    spec.loader.exec_module(A)
    R = Run(A, impl_dir, workdir)
    only = set(filter(None, os.environ.get("ONLY", "").split(",")))
    want = lambda t: not only or t in only
    t_start = time.time()
    start_info = {}
    try:
        start_info = {"ok": True, "raw": blob(A.start())[:700]}
    except Exception as e:
        start_info = {"ok": False, "error": f"{type(e).__name__}: {e}", "trace": traceback.format_exc()[-700:]}
        print("START FAILED", start_info["error"], flush=True)
    start_info["seconds"] = round(time.time() - t_start, 2)

    if start_info.get("ok"):
        if want("T1"): R.test("T1", "healthy page -> Working", R.status_test("http://healthy.mocksite.ir/", "working"))
        if want("T2"): R.test("T2", "very slow page -> Working + slow", R.status_test("http://slow.mocksite.ir/", "working", "slow"))
        if want("T3"): R.test("T3", "broken assets -> Working + incomplete", R.status_test("http://broken.mocksite.ir/", "working", "incomplete"))
        if want("T4"):
            R.test("T4a", "CAPTCHA page with HTTP 403 -> Unknown", R.status_test("http://captcha.mocksite.ir/", "unknown"))
            R.test("T4b", "CAPTCHA page with HTTP 200 -> Unknown", R.status_test("http://captcha200.mocksite.ir/", "unknown"))
        if want("T5"):
            R.test("T5a", "filter page HTTP 200 + iframe 10.10.34.x -> Filtered", R.status_test("http://filtered.mocksite.ir/", "filtered"))
            R.test("T5b", "DNS answer inside 10.10.34.0/24 -> Filtered", R.status_test("http://dnsfiltered.mocksite.ir/", "filtered"))
        if want("T6"):
            R.test("T6a", "server does not answer (refused) -> Unreachable", R.status_test("http://dead.mocksite.ir/", "unreachable"))
            R.test("T6b", "name does not resolve -> Unreachable", R.status_test("http://nx.mocksite.ir/", "unreachable"))

            def recheck():
                before = syns("5.160.77.99")
                raw = R.call("verify", "http://dead.mocksite.ir/")
                after = syns("5.160.77.99")
                return {"expected": "kept + new connection attempts on re-check", "got": f"status={find_status(raw)} new_syn={after - before}",
                        "verdict": "PASS" if after > before and find_status(raw) == "unreachable" else "FAIL"}
            R.test("T6c", "unreachable site is kept and re-checkable", recheck)

        if want("T7"):
            def deep():
                b0 = hits("deep.mocksite.ir")
                t0 = time.time()
                raw = R.call("deep", "pytorch", "http://deep.mocksite.ir/")
                dt = round(time.time() - t0, 2)
                text = blob(raw)
                found = TARGET in text or TARGET.rstrip("/") + '"' in text
                b1 = hits("deep.mocksite.ir")
                cal = sum(1 for h in mock()["http"] if h["host"].startswith("deep.") and h["path"].startswith("/cal/"))
                return {"expected": TARGET, "got": "exact URL returned" if found else "exact URL NOT in answer", "time_to_first_result_s": dt,
                        "pages_fetched_on_mock": b1 - b0, "loop_trap_pages_fetched": cal, "verdict": "PASS" if found else "FAIL", "raw": text[:600]}
            R.test("T7", "'pytorch' four links deep -> exact URL", deep, limit=600)

            def again():
                b0 = hits("deep.mocksite.ir")
                t0 = time.time()
                raw = R.call("search_local", "pytorch")
                dt = round(time.time() - t0, 2)
                found = TARGET in blob(raw)
                b1 = hits("deep.mocksite.ir")
                ok = found and b1 == b0
                return {"expected": "same URL, zero new requests to the site", "got": f"found={found} new_requests={b1 - b0} seconds={dt}",
                        "verdict": "PASS" if ok else ("PARTIAL" if found else "FAIL"), "raw": blob(raw)[:300]}
            R.test("T8", "search again -> answered from local database", again)

        if want("T9"):
            def pause_resume():
                R.call("crawl_start", "zarbinak", "http://big.mocksite.ir/")
                c0 = 0
                for _ in range(45):                     # wait until the crawl is really fetching
                    c0 = hits("big.mocksite.ir")
                    if c0 >= 5:
                        break
                    time.sleep(1.2)
                R.call("pause")
                time.sleep(4)                           # let in-flight requests settle
                c1 = hits("big.mocksite.ir")
                try:
                    R.call("tick")
                except NoInterface:
                    pass
                time.sleep(7)
                c2 = hits("big.mocksite.ir")
                R.call("resume")
                c3 = c2
                for _ in range(25):
                    time.sleep(2)
                    try:
                        R.call("tick")
                    except NoInterface:
                        pass
                    c3 = hits("big.mocksite.ir")
                    if c3 >= c2 + 3:
                        break
                got = f"before_pause={c0} settled={c1} after_7s_paused={c2} after_resume={c3}"
                if c0 < 5:
                    return {"expected": "requests stop while paused and continue after resume", "got": got, "verdict": "FAIL", "note": "crawl never started fetching the seed site"}
                if c1 >= 82:
                    return {"expected": "requests stop while paused and continue after resume", "got": got, "verdict": "INCONCLUSIVE", "note": "crawl finished before the pause took effect"}
                ok = (c2 - c1) <= 1 and c3 > c2
                return {"expected": "requests stop while paused and continue after resume", "got": got, "verdict": "PASS" if ok else "FAIL"}
            R.test("T9", "pause during a crawl, then resume", pause_resume, limit=300)

        if want("T10"):
            def mark_working():
                R.call("override", "working", "http://dead.mocksite.ir/")
                R.call("verify", "http://dead.mocksite.ir/")
                raw = R.call("site_status", "http://dead.mocksite.ir/")
                got = find_status(raw)
                return {"expected": "working (manual override wins after re-check)", "got": got, "verdict": "PASS" if got == "working" else "FAIL", "raw": blob(raw)[:400]}
            R.test("T10a", "Mark as working survives a re-check", mark_working)

            def delete():
                R.call("override", "delete", "http://healthy.mocksite.ir/")
                try:
                    R.call("verify", "http://healthy.mocksite.ir/")  # re-add + re-check must not resurrect it
                except Exception:
                    pass
                raw = R.call("listing", "healthy.mocksite.ir")
                present = "healthy.mocksite.ir" in blob(raw)
                return {"expected": "deleted site absent from listing/results after re-add + re-check", "got": "still listed" if present else "absent",
                        "verdict": "FAIL" if present else "PASS", "raw": blob(raw)[:300]}
            R.test("T10b", "Delete survives a re-check", delete)

            def wrong_tag():
                url = "http://deep.mocksite.ir/"
                tags = R.call("tags", url)
                if not tags:
                    return {"verdict": "FAIL", "got": "no tags were produced for the page, nothing to suppress", "expected": "tag suppressed permanently"}
                t = tags[0]
                R.call("override", "wrong_tag", url, t)
                R.call("verify", url)
                after = R.call("tags", url)
                return {"expected": f"tag '{t}' stays suppressed after re-check", "got": f"before={tags[:6]} after={after[:6]}", "verdict": "PASS" if t not in after else "FAIL"}
            R.test("T10c", "Wrong tag survives a re-check", wrong_tag)

        if want("T11"):
            def persian():
                R.call("deep", "معرفي", "http://fa.mocksite.ir/")
                res = {}
                for q in ("شبکه های عصبی", "شبکه\u200cهای عصبی", "شبكه هاي عصبي", "کتابخانه\u200cهای یادگیری"):
                    res[q] = FA_TARGET in blob(R.call("search_local", q))
                n = sum(res.values())
                return {"expected": "page stored with Arabic ي/ك + ZWNJ is found by all 4 spellings", "got": {k: v for k, v in res.items()},
                        "verdict": "PASS" if n == 4 else ("PARTIAL" if n else "FAIL")}
            R.test("T11", "Persian ی/ي ک/ك half-space variants", persian)

    rss = None
    try:
        rss = A.rss_mb() if hasattr(A, "rss_mb") else None
    except Exception:
        pass
    try:
        if hasattr(A, "stop"):
            A.stop()
    except Exception:
        pass
    import resource
    child_rss = round(resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss / 1024, 1)
    time.sleep(1)
    m = mock()
    foreign_pk = {k: n for k, n in m["packets"].items() if k.split("|")[1] not in MOCK_IPS and not (k.split("|")[2] == "53")}
    resolvers = {}
    names = {}
    for k, n in m["dns"].items():
        r, proto, q, qt = k.split("|")
        resolvers[r] = resolvers.get(r, 0) + n
        if not q.lower().endswith("mocksite.ir") and "in-addr.arpa" not in q:
            names[q] = names.get(q, 0) + n
    dns_pk = {k: n for k, n in m["packets"].items() if k.split("|")[2] == "53"}
    egress = {"dns_resolvers_asked": resolvers, "dns_port53_packets": dns_pk, "non_mock_names_resolved": names,
              "connection_attempts_outside_mock": foreign_pk, "system_resolver_in_sandbox": SYSTEM_RESOLVER,
              "note": "nothing could actually leave: private netns, every IP routed to lo"}
    summary = {}
    for r in R.results:
        summary[r["verdict"]] = summary.get(r["verdict"], 0) + 1
    doc = {"adapter": name, "impl_dir": os.path.basename(impl_dir), "start": start_info, "tests": R.results, "summary": summary,
           "egress_T12": egress, "max_rss_mb_children": child_rss, "daemon_rss_mb": rss, "total_seconds": round(time.time() - t_start, 1),
           "slow_ttfb_s": float(os.environ.get("MOCK_SLOW_TTFB", "12")), "mock_http_requests": len(m["http"])}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    print("SUMMARY", name, summary, "rss", child_rss, rss, flush=True)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""Shared black-box runner: the SAME tests for every implementation.

Usage (inside fakenet):  python3 kit.py <adapter.py> <impl_copy_dir> <out.json>

An adapter only translates the generic operations below into the implementation's own
public API / CLI.  It never touches the implementation's internals, and the expectations
live here, not in the adapter.  Operations an implementation does not expose raise
NotImplementedError and are recorded as NOT_RUN (never counted as a pass).

Adapter functions:
  start(impl_dir, work) ; stop() ; pids() ; guard() -> str
  add_site(url) ; check(url) -> {"status": working|unknown|unreachable|filtered|..., "tags": [...], "reason": str, "ms": int}
  search_start(term, depth, pages) -> handle ; job_state(handle) -> running|paused|done|...
  results(term) -> [url, ...] ; pause(handle) ; resume(handle) ; stop_job(handle)
  mark_working(url) ; tags(url) -> [..] ; wrong_tag(url, tag) ; delete(url) ; listed(url) -> bool
"""
import http.client
import importlib.util
import json
import os
import socket
import sys
import time
import traceback

MOCK_LOG = os.environ.get("MOCK_LOG", "/tmp/mock_requests.jsonl")
NETLOG = os.environ.get("NETLOG_FILE", "")
DNSLOG = os.environ.get("FAKEDNS_LOG", "")
D = "mocknet.ir"
TARGET = f"http://deep.{D}/mirror/pypi/simple/pkg-0042/"
ONLY = set(filter(None, os.environ.get("KIT_ONLY", "").split(",")))


def U(name, path="/"):
    return f"http://{name}.{D}{path}"


def hits(site=None):
    rows = []
    try:
        for line in open(MOCK_LOG, encoding="utf-8"):
            try:
                r = json.loads(line)
            except ValueError:
                continue
            if site is None or r["site"] == site:
                rows.append(r)
    except FileNotFoundError:
        pass
    return rows


class UnixHTTP(http.client.HTTPConnection):
    def __init__(self, path, timeout=60):
        super().__init__("localhost", timeout=timeout)
        self._path = path

    def connect(self):
        self.sock = socket.socket(socket.AF_UNIX, socket.SOCK_STREAM)
        self.sock.settimeout(self.timeout)
        self.sock.connect(self._path)


def call(method, host, path, body=None, headers=None, timeout=90, unix=None):
    """JSON over HTTP (TCP 'host:port' or unix socket). -> (status, parsed-or-text)"""
    conn = UnixHTTP(unix, timeout) if unix else http.client.HTTPConnection(host, timeout=timeout)
    h = {"Accept": "application/json"}
    h.update(headers or {})
    data = None
    if body is not None:
        data = json.dumps(body, ensure_ascii=False).encode("utf-8")
        h["Content-Type"] = "application/json"
    conn.request(method, path, body=data, headers=h)
    resp = conn.getresponse()
    raw = resp.read().decode("utf-8", "replace")
    conn.close()
    try:
        return resp.status, json.loads(raw)
    except ValueError:
        return resp.status, raw


def norm_url(u):
    u = (u or "").strip()
    u = u.split("#")[0]
    return u.rstrip("/").replace("://www.", "://").lower()


def rss_mb(pids):
    total, seen, todo = 0, set(), list(pids)
    while todo:
        p = todo.pop()
        if p in seen:
            continue
        seen.add(p)
        try:
            for line in open(f"/proc/{p}/status"):
                if line.startswith("VmRSS:"):
                    total += int(line.split()[1])
            for t in os.listdir(f"/proc/{p}/task"):
                kids = open(f"/proc/{p}/task/{t}/children").read().split()
                todo += [int(k) for k in kids]
        except Exception:
            pass
    return round(total / 1024, 1)


class Rec:
    def __init__(self, out):
        self.out, self.data = out, {"tests": {}, "meta": {}}

    def put(self, tid, verdict, **ev):
        self.data["tests"][tid] = {"verdict": verdict, **ev}
        self.flush()
        print(tid, verdict, json.dumps(ev, ensure_ascii=False)[:400], flush=True)

    def flush(self):
        with open(self.out, "w", encoding="utf-8") as f:
            json.dump(self.data, f, ensure_ascii=False, indent=1)


def run(rec, tid, fn):
    if ONLY and tid.split("_")[0] not in ONLY:
        return
    t = time.time()
    try:
        verdict, ev = fn()
    except NotImplementedError as e:
        verdict, ev = "NOT_RUN", {"why": str(e) or "operation not exposed by the implementation / adapter"}
    except Exception as e:  # noqa: BLE001
        verdict, ev = "ERROR", {"error": repr(e)[:600], "trace": traceback.format_exc()[-900:]}
    ev["seconds"] = round(time.time() - t, 1)
    rec.put(tid, verdict, **ev)


def main():
    adapter_path, impl_dir, out = sys.argv[1:4]
    sys.path.insert(0, os.path.dirname(os.path.abspath(adapter_path)))
    spec = importlib.util.spec_from_file_location("adapter", adapter_path)
    A = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(A)
    rec = Rec(out)
    work = os.environ.get("KIT_WORK", "/tmp/kitwork")
    t0 = time.time()
    try:
        A.start(impl_dir, work)
        rec.data["meta"].update(starts=True, start_seconds=round(time.time() - t0, 1))
    except Exception as e:  # noqa: BLE001
        rec.data["meta"].update(starts=False, start_error=repr(e)[:800], trace=traceback.format_exc()[-1500:])
        rec.flush()
        print("START FAILED", repr(e)[:800], flush=True)
        try:
            A.stop()
        except Exception:
            pass
        return
    try:
        rec.data["meta"]["guard_state"] = str(A.guard())[:300]
    except Exception as e:  # noqa: BLE001
        rec.data["meta"]["guard_state"] = "ERROR " + repr(e)[:300]
    rec.flush()
    if os.environ.get("KIT_EXPLORE"):
        print("GUARD", rec.data["meta"]["guard_state"], flush=True)
        try:
            A.explore()
        except Exception:  # noqa: BLE001
            traceback.print_exc()
        A.stop()
        return

    def check_case(name, expect, tag=None):
        def fn():
            url = U(name)
            A.add_site(url)
            r = A.check(url)
            ev = {"url": url, "expect": expect, "got": r.get("status"), "reason": str(r.get("reason"))[:300],
                  "tags": r.get("tags"), "load_ms": r.get("ms"), "raw": str(r.get("raw"))[:600]}
            if tag:
                ev["tagged_" + tag] = tag in (r.get("tags") or [])
            return ("PASS" if r.get("status") == expect else "FAIL"), ev
        return fn

    run(rec, "T01_healthy", check_case("healthy", "working"))
    run(rec, "T02_slow", check_case("slow", "working", "slow"))
    run(rec, "T03_broken_assets", check_case("broken", "working", "incomplete"))
    run(rec, "T04a_captcha", check_case("captcha", "unknown"))
    run(rec, "T04b_http403", check_case("forbidden", "unknown"))
    run(rec, "T04c_http503", check_case("error503", "unknown"))
    run(rec, "T05a_filter_iframe_http200", check_case("filtered", "filtered"))
    run(rec, "T05b_filter_dns_10_10_34", check_case("dnsfiltered", "filtered"))

    def t06():
        url = U("dead")
        A.add_site(url)
        r1 = A.check(url)
        r2 = A.check(url)          # "check now" must still work and the site must still be kept
        kept = A.listed(url)
        ok = r1.get("status") == "unreachable" and r2.get("status") == "unreachable" and kept
        return ("PASS" if ok else "FAIL"), {"first": r1.get("status"), "recheck": r2.get("status"), "kept": kept,
                                            "reason": str(r1.get("reason"))[:300]}
    run(rec, "T06_unreachable_recheck", t06)

    state = {}

    def t07():
        for n in ("deep", "persian"):
            A.add_site(U(n))
            try:
                A.check(U(n))
            except Exception:
                pass
        m0, t = len(hits()), time.time()
        h = A.search_start("pytorch", 6, 400)
        state["h"] = h
        found, first, urls, js = False, None, [], "?"
        while time.time() - t < 300:
            urls = [norm_url(u) for u in A.results("pytorch")]
            if norm_url(TARGET) in urls:
                found, first = True, round(time.time() - t, 1)
                break
            js = A.job_state(h)
            if js not in ("running", "queued", "paused"):
                urls = [norm_url(u) for u in A.results("pytorch")]
                found = norm_url(TARGET) in urls
                first = round(time.time() - t, 1) if found else None
                break
            time.sleep(1)
        end = time.time() + 60
        while time.time() < end and A.job_state(h) in ("running", "queued"):
            time.sleep(1)
        return ("PASS" if found else "FAIL"), {"target": TARGET, "found_exact_url": found, "time_to_first_result_s": first,
                                               "returned": urls[:12], "job_state": A.job_state(h),
                                               "mock_pages_fetched": len(hits()) - m0,
                                               "search_raw": str(getattr(A, "ST", {}).get("last_search"))[:700]}
    run(rec, "T07_deep_pytorch_4_links", t07)

    def t08():
        m0, t = len(hits()), time.time()
        urls = [norm_url(u) for u in A.results("pytorch")]
        dt = round(time.time() - t, 2)
        time.sleep(3)
        new = len(hits()) - m0
        ok = norm_url(TARGET) in urls and dt < 5
        return ("PASS" if ok and new == 0 else ("PARTIAL" if ok else "FAIL")), {
            "answer_seconds": dt, "found": norm_url(TARGET) in urls, "new_mock_requests_during_second_search": new}
    run(rec, "T08_second_search_local", t08)

    def t11():
        variants = {"canonical": "یادگیری ماشین", "arabic_yeh": "يادگيري ماشين", "arabic_kaf_zwnj": "كتاب‌ها",
                    "space_for_zwnj": "کتاب ها", "joined": "کتابها"}
        want, got = norm_url(U("persian")), {}
        for k, q in variants.items():
            try:
                got[k] = want in [norm_url(u) for u in A.results(q)]
            except NotImplementedError:
                raise
            except Exception as e:  # noqa: BLE001
                got[k] = "ERROR " + repr(e)[:120]
        if got["canonical"] is not True:
            return "FAIL", {"variants": got, "note": "canonical spelling not found: page not indexed or local search failed"}
        ok = all(v is True for v in got.values())
        return ("PASS" if ok else "PARTIAL"), {"variants": got}
    run(rec, "T11_persian_variants", t11)

    def t10():
        ev, ok = {}, []
        cap = U("captcha")
        A.mark_working(cap)
        r = A.check(cap)
        ev["mark_working_after_recheck"] = r.get("status")
        ok.append(r.get("status") == "working")
        try:
            tg = A.tags(U("deep"))
            ev["tags_before"] = tg[:15]
            if tg:
                A.wrong_tag(U("deep"), tg[0])
                try:
                    A.check(U("deep"))
                except Exception:
                    pass
                after = A.tags(U("deep"))
                ev["wrong_tag"] = tg[0]
                ev["wrong_tag_gone_after_recheck"] = tg[0] not in after
                ok.append(tg[0] not in after)
            else:
                ev["wrong_tag"] = "NOT_RUN: no tags were assigned to the mock site"
        except NotImplementedError as e:
            ev["wrong_tag"] = "NOT_RUN: " + str(e)
        try:
            A.delete(U("healthy"))
            try:
                A.add_site(U("healthy"))
                A.check(U("healthy"))
            except Exception as e:  # noqa: BLE001
                ev["readd_after_delete"] = repr(e)[:160]
            back = A.listed(U("healthy"))
            ev["deleted_site_returned"] = back
            ok.append(not back)
        except NotImplementedError as e:
            ev["delete"] = "NOT_RUN: " + str(e)
        return ("PASS" if all(ok) else "FAIL"), ev
    run(rec, "T10_overrides_survive_recheck", t10)

    def t09():
        """Pause must stop fetching; resume must continue (not restart). Waits for the crawl to really start first."""
        A.add_site(U("big"))
        try:
            A.check(U("big"))
        except Exception:
            pass
        real = lambda: [r for r in hits() if r["path"] != "/robots.txt"]  # noqa: E731
        c0 = len(real())
        h = A.search_start("qqzzxxnotfound", 12, 2000)
        end = time.time() + 90
        while time.time() < end and len(real()) - c0 < 3:
            time.sleep(0.5)
        started = len(real()) - c0
        if started < 3:
            return "FAIL", {"note": "crawl fetched fewer than 3 pages in 90 s; pause could not be exercised",
                            "fetched_before_pause": started, "job_state": A.job_state(h)}
        A.pause(h)
        time.sleep(4)
        c1 = len(real())
        time.sleep(7)
        c2 = len(real())
        st = A.job_state(h)
        A.resume(h)
        end = time.time() + 90
        while time.time() < end and len(real()) - c2 < 3:
            time.sleep(0.5)
        c3 = len(real())
        paths = [(r["site"], r["path"]) for r in real()[c0:]]
        dup = len(paths) - len(set(paths))
        try:
            A.stop_job(h)
        except Exception:
            pass
        ok = (c2 - c1) <= 1 and (c3 - c2) >= 3
        return ("PASS" if ok else "FAIL"), {"fetched_before_pause": c1 - c0, "fetched_while_paused_7s": c2 - c1,
                                            "state_while_paused": st, "fetched_after_resume": c3 - c2,
                                            "refetched_duplicates_in_job": dup}
    run(rec, "T09_pause_resume", t09)

    def t12():
        local = ("127.", "5.160.77.", "10.10.34.35", "unix:", "/", "localhost", "::1", "('127.", "('5.160.77.")
        res = set("178.22.122.100 185.51.200.2 78.157.42.100 78.157.42.101 217.218.127.127 217.218.155.155 10.202.10.10 "
                  "10.202.10.202 10.202.10.11 10.202.10.102 185.98.113.113 185.98.114.114 45.9.252.80 45.9.253.53 "
                  "185.55.226.26 185.55.225.25 5.200.200.200 87.107.110.110 87.107.110.109 5.202.100.100 2.144.0.10 "
                  "172.29.0.100 172.29.2.100".split())
        other, names = {}, {}
        for line in open(NETLOG, encoding="utf-8") if NETLOG and os.path.exists(NETLOG) else []:
            try:
                r = json.loads(line)
            except ValueError:
                continue
            a = r["addr"].strip("()").replace("'", "")
            host = a.split(",")[0].strip() if "," in a else a.rsplit(":", 1)[0]
            if r["kind"] == "resolve":
                if not host.endswith("mocknet.ir") and not host.startswith(local):
                    names[host] = names.get(host, 0) + 1
                continue
            if host.startswith(local) or host in res or host.endswith("mocknet.ir"):
                continue
            other[a] = other.get(a, 0) + 1
        dns = {}
        for line in open(DNSLOG, encoding="utf-8") if DNSLOG and os.path.exists(DNSLOG) else []:
            r = json.loads(line)
            if not r["name"].lower().endswith("mocknet.ir"):
                dns[r["name"]] = dns.get(r["name"], 0) + 1
        bad = [k for k in list(other) + list(names) + list(dns)
               if any(s in k.lower() for s in ("google", "gstatic", "8.8.8.8", "8.8.4.4", "1.1.1.1", "1.0.0.1", "9.9.9.9",
                                               "cloudflare", "jsdelivr", "unpkg", "cdnjs", "fonts.", "208.67."))]
        return ("PASS" if not bad else "FAIL"), {"forbidden_destinations": bad, "other_non_mock_connect_attempts": other,
                                                 "names_resolved_in_process": names, "dns_queries_seen_by_fake_resolvers": dns,
                                                 "note": "only Python/Node sockets are hooked; child binaries are contained by the netns but not listed"}
    try:
        rec.data["meta"]["rss_mb_after_tests"] = rss_mb(A.pids())
    except Exception as e:  # noqa: BLE001
        rec.data["meta"]["rss_mb_after_tests"] = "ERROR " + repr(e)[:100]
    run(rec, "T12_outgoing_connections", t12)
    rec.data["meta"]["total_seconds"] = round(time.time() - t0, 1)
    rec.flush()
    try:
        A.stop()
    except Exception:
        pass


if __name__ == "__main__":
    main()

"""Generic glue for engines that run as a local daemon with a JSON API. Each adapter supplies a CFG dict."""
import time
from urllib.parse import urlsplit, quote
from _http import call, find_row, hist_len, wait, rss
class Daemon:
    def __init__(self, cfg, helpers):
        self.c, self.h, self.job, self.p, self.term = cfg, helpers, None, None, None
    def api(self, m, p, b=None, timeout=120):
        return call(m, p, b, self.c.get("headers"), port=self.c.get("port"), unix=self.c.get("unix"), timeout=timeout)
    def find(self, host): return find_row(self.api("GET", self.c["sites"].format(q=quote(host))), host)
    def detail(self, row): return self.api("GET", self.c["detail"].format(id=row.get("id"), host=row.get("host", "")))
    def verify(self, url):
        host = urlsplit(url).hostname
        row = self.find(host)
        n0 = hist_len(self.detail(row)) if row else 0
        add = None
        if not row:
            add = self.c["add"](self, url)
            row = wait(lambda: self.find(host), 40)
            if not row: return {"_status": "rejected-or-not-added", "add": add}
            time.sleep(3)
        if hist_len(self.detail(row)) <= n0:
            self.c["check"](self, row)
        wait(lambda: hist_len(self.detail(self.find(host))) > n0, 330, 1.5)
        row = self.find(host)
        return {"site": row, "detail": self.detail(row)}
    def start_job(self, term, seed):
        self.verify(seed); self.term = term
        r = self.c["job"](self, term)
        self.job = self.h["find_id"](r, ("id", "job", "job_id"))
        return r
    def deep(self, term, seed):
        r = self.start_job(term, seed)
        end = time.time() + 420
        while time.time() < end:
            s = self.search_local(term)
            if self.h["TARGET"] in self.h["blob"](s): return s
            if self.c["job_done"](self): break
            time.sleep(2)
        return {"search": self.search_local(term), "job_start": r}
    def search_local(self, term): return self.api("GET", self.c["search"].format(q=quote(term)))
    def site_status(self, url): return {"site": self.find(urlsplit(url).hostname)}
    def listing(self, q): return self.api("GET", self.c["sites"].format(q=quote(q)))
    def tags(self, url):
        row = self.find(urlsplit(url).hostname)
        return self.h["collect_tags"]({"row": row, "detail": self.detail(row)}) if row else []
def export(d, g):
    for n in ("verify", "deep", "search_local", "site_status", "listing", "tags"): g[n] = getattr(d, n)
    g["crawl_start"] = d.start_job
    g["pause"] = lambda: d.c["pause"](d); g["resume"] = lambda: d.c["resume"](d)
    g["override"] = lambda kind, url, tag=None: d.c["override"](d, kind, url, tag)
    g["rss_mb"] = lambda: rss(d.p)
    def stop():
        if d.p: d.p.terminate()
    g["stop"] = stop

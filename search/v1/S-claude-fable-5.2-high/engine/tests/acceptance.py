"""Acceptance tests against the real engine, on a machine-made shutdown.

    python engine/tests/acceptance.py [--ui] [--report FILE] [--demo SECONDS]

--ui also starts the built interface (run `npm run build` first) and repeats the
user's actions through its HTTP API, exactly as the buttons do.

The script re-runs itself in a network namespace that has no way out, so the
engine really is cut off; the app itself has no test switch. Everything that
tries to leave is recorded on the dead-end interface by a packet socket.
A temporary data folder is used; the real database is only read, to prove it.
"""
import argparse
import asyncio
import hashlib
import json
import os
import shutil
import signal
import socket
import sqlite3
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent), str(HERE)]
SETUP = ("ip link set lo up; ip link add out0 type dummy; ip addr add 100.99.0.2/24 dev out0; ip link set out0 up; "
         "ip route add default dev out0; exec \"$@\"")


def isolate() -> None:
    if os.environ.get("ROOZANEH_NETNS"):
        return
    env = {**os.environ, "ROOZANEH_NETNS": "1"}
    tail = ["bash", "-c", SETUP, "_", sys.executable, *sys.argv]
    works = subprocess.run(["unshare", "-rn", "true"], capture_output=True).returncode == 0
    command = ["unshare", "-rn", *tail] if works else ["sudo", "-E", "unshare", "-n", *tail]
    os.execvpe(command[0], command, env)


class Sniffer(threading.Thread):
    """Every packet leaving the machine, whatever program sent it."""

    def __init__(self):
        super().__init__(daemon=True)
        self.seen: Counter = Counter()
        self.sock = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.htons(0x0003))
        self.sock.bind(("out0", 0))

    def run(self):
        while True:
            frame = self.sock.recv(200)
            if frame[12:14] != b"\x08\x00":
                continue
            ip = frame[14:]
            size, proto, dst = (ip[0] & 15) * 4, ip[9], socket.inet_ntoa(ip[16:20])
            port = struct.unpack("!H", ip[size + 2:size + 4])[0] if proto in (6, 17) else 0
            self.seen[({6: "tcp", 17: "udp"}.get(proto, str(proto)), dst, port)] += 1


class Lab:
    def __init__(self, data: Path):
        self.data, self.results, self.engine, self.ui = data, [], None, None
        self.db_path = data / "roozaneh.db"

    def check(self, name: str, passed: bool, detail: str = "") -> None:
        self.results.append((name, bool(passed), detail))
        print(f"{'PASS' if passed else 'FAIL'}  {name}  {detail}", flush=True)

    def db(self) -> sqlite3.Connection:
        db = sqlite3.connect(self.db_path, timeout=30, isolation_level=None)
        db.row_factory = sqlite3.Row
        return db

    def rows(self, sql: str, *args) -> list[dict]:
        db = self.db()
        try:
            return [dict(r) for r in db.execute(sql, args)]
        finally:
            db.close()

    def run(self, sql: str, *args) -> int:
        db = self.db()
        try:
            return db.execute(sql, args).lastrowid
        finally:
            db.close()

    def job(self, kind: str, term: str = "", **params) -> int:
        return self.run("INSERT INTO jobs (kind,term,params,created_at) VALUES (?,?,?,?)", kind, term, json.dumps(params), int(time.time() * 1000))

    async def finished(self, job_id: int, limit: float, states=("done", "failed", "stopped", "paused")) -> dict:
        end = time.time() + limit
        while time.time() < end:
            row = self.rows("SELECT * FROM jobs WHERE id=?", job_id)[0]
            if row["state"] in states:
                return row
            await asyncio.sleep(0.3)
        return {**row, "state": f"timeout ({row['state']}, {row['phase']})"}

    def start_engine(self) -> None:
        env = {**os.environ, "ROOZANEH_DATA": str(self.data)}
        self.engine = subprocess.Popen([sys.executable, "-m", "roozaneh"], cwd=HERE.parent, env=env)

    async def start_ui(self) -> None:
        """The real interface, with the same environment install.sh gives it."""
        env = {**os.environ, "ROOZANEH_DATA": str(self.data), "ROOZANEH_ENGINE_OFF": "1", "NEXT_TELEMETRY_DISABLED": "1",
               "HOSTNAME": "127.0.0.1", "PORT": "3111", "ROOZANEH_STRICT_HOST": "1"}
        root = HERE.parent.parent
        self.ui = subprocess.Popen([str(root / "node_modules/.bin/next"), "start"], cwd=root, env=env,
                                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        await self.wait(lambda: self.call("GET", "/api/health").get("ok"), 40)

    def call(self, method: str, path: str, body=None, headers=None) -> dict:
        request = urllib.request.Request(f"http://127.0.0.1:3111{path}", method=method,
                                         data=json.dumps(body).encode() if body is not None else None,
                                         headers={"content-type": "application/json", **(headers or {})})
        try:
            with urllib.request.urlopen(request, timeout=30) as reply:
                data, status = json.loads(reply.read() or b"null"), reply.status
        except urllib.error.HTTPError as error:
            raw = error.read()
            data, status = (json.loads(raw) if raw[:1] in (b"{", b"[") else {"text": raw.decode("utf-8", "replace")}), error.code
        except OSError:
            return {}
        return {"rows": data, "_status": status} if isinstance(data, list) else {**(data or {}), "_status": status}

    async def api(self, method: str, path: str, body=None, headers=None) -> dict:
        return await asyncio.to_thread(self.call, method, path, body, headers)

    async def wait(self, probe, limit: float):
        """Polls until probe() is truthy (in a thread: the mock sites live in this loop)."""
        end = time.time() + limit
        while time.time() < end:
            found = await asyncio.to_thread(probe)
            if found:
                return found
            await asyncio.sleep(0.5)
        return None

    def stop_engine(self) -> None:
        if self.ui:
            self.ui.terminate()
        self.engine.send_signal(signal.SIGTERM)
        try:
            self.engine.wait(20)
        except subprocess.TimeoutExpired:
            self.engine.kill()

    def state(self) -> dict:
        try:
            return json.loads((self.data / "run/state.json").read_text())
        except (OSError, ValueError):
            return {}

    async def until(self, state: str, limit: float = 40) -> bool:
        end = time.time() + limit
        while time.time() < end:
            now = self.state()
            if now.get("state") == state and time.time() * 1000 - now.get("heartbeat", 0) < 30_000:
                return True
            await asyncio.sleep(0.3)
        return False

    def snapshot(self) -> str:
        db = self.db()
        digest = hashlib.sha256()
        for table in ("sites", "site_urls", "pages", "links", "check_history", "tags", "sources", "frontier", "hits", "jobs"):
            for row in db.execute(f"SELECT * FROM {table}"):
                digest.update(repr(tuple(row)).encode())
        db.close()
        return digest.hexdigest()


EXPECT = {
    "healthy": ("working", "", "صفحهٔ سالم"), "slow": ("working", "slow", "صفحهٔ بسیار کند (۱۲ ثانیه)"),
    "broken": ("working", "incomplete", "صفحه با CSS/JS خراب"), "drip": ("working", "incomplete", "صفحه‌ای که بارگذاری‌اش تمام نمی‌شود"),
    "wwwonly": ("working", "", "فقط با www باز می‌شود"), "halfdns": ("working", "", "فقط یک DNS نامش را می‌داند"),
    "poisoned": ("working", "", "یک DNS نشانی فیلتر می‌دهد، دیگری درست"), "flaky": ("working", "", "شش اتصال اول قطع می‌شود"),
    "selfsigned": ("working", "tls", "گواهی امنیتی نامعتبر"), "spa": ("working", "", "محتوا فقط با جاوااسکریپت"),
    "article": ("working", "", "مقاله‌ای دربارهٔ فیلترینگ و کپچا (نباید اشتباه شود)"),
    "captcha": ("unknown", "", "صفحهٔ CAPTCHA با HTTP 200"), "login": ("unknown", "", "فقط فرم ورود"),
    "forbidden": ("unknown", "", "HTTP 403"), "error": ("unknown", "", "HTTP 500"), "empty": ("unknown", "", "پاسخ خالی"),
    "filtered": ("filtered", "", "صفحهٔ فیلترینگ با HTTP 200"), "dnsfiltered": ("filtered", "", "DNS فقط 10.10.34.36 می‌دهد"),
    "dead": ("unreachable", "", "اتصال رد می‌شود"), "blackhole": ("unreachable", "", "بدون پاسخ"),
}


async def tests(lab: Lab, contexts: dict, mocks, sniffer: Sniffer) -> None:
    ids = {r["host"].removesuffix(".test"): r["id"] for r in lab.rows("SELECT id, host FROM sites")}
    lab.check("تشخیص خاموشی: پاسخ جعلی TCP/TLS با اینترنت بین‌الملل اشتباه نمی‌شود", await lab.until("shutdown"),
              "؛ ".join(f"{a['host']}: {a['note']}" for a in lab.state().get("anchors", []) if a["host"].startswith("anchor")))

    began = time.time()
    job = await lab.finished(lab.job("verify", sites=[ids[h] for h in [*EXPECT, "intranet"]]), 420)
    lab.check("بررسی همهٔ سایت‌های نمونه تمام شد", job["state"] == "done", f"{time.time() - began:.0f} ثانیه")
    now = {r["host"].removesuffix(".test"): r for r in lab.rows("SELECT * FROM sites")}
    for host, (status, flag, title) in EXPECT.items():
        row = now[host]
        lab.check(f"{title} ← {status}{' + ' + flag if flag else ''}", row["status"] == status and flag in row["flags"],
                  f"{row['status']} [{row['flags']}] {row['reason']} ({row['load_ms']} ms)")
    history = lab.rows("SELECT * FROM check_history WHERE site_id=?", ids["slow"])
    lab.check("تاریخچه: دلیل، زمان بارگذاری و زمان بررسی ثبت شد", bool(history) and history[0]["reason"] and history[0]["load_ms"] >= 11_000 and history[0]["checked_at"] > 0)

    row = lab.rows("SELECT status, reason FROM sites WHERE host='intranet.test'")[0]
    lab.check("سایتی با نشانی خصوصی که خودمان بازش نکردیم «بی‌پاسخ» اعلام نشد", row["status"] == "unverified" and "خصوصی" in row["reason"], row["reason"])
    lab.run("DELETE FROM sites WHERE host IN ('drip.test','slow.test','blackhole.test')")   # only to save time below

    lab.run("INSERT OR IGNORE INTO sources (url,kind) VALUES ('http://bertina.test/search?q={query}','bertina')")

    # --- directory page ------------------------------------------------------
    source = lab.run("INSERT INTO sources (url,kind) VALUES ('http://directory.test/','directory')")
    job = await lab.finished(lab.job("extract", source=source), 90)
    found = {r["host"] for r in lab.rows("SELECT host FROM sites WHERE source='dir:directory.test'")}
    lab.check("سایت‌های تازه از صفحهٔ فهرست استخراج شد", {"found1.test", "found2.test"} <= found, job["message"])

    # --- deep search -----------------------------------------------------------
    began = time.time()
    first = lab.job("search", "PyTorch", max_depth=6, max_pages=300, max_pages_per_site=40, stop_after_hits=50, crawl_delay=0.05)
    job = await lab.finished(first, 240)
    hits = {r["url"]: r for r in lab.rows("SELECT * FROM hits WHERE job_id=?", first)}
    summary = f"{job['state']}، {job['pages']} صفحه، {time.time() - began:.0f} ثانیه"
    deep = hits.get("http://deep.test/a/b/c/d.html")
    lab.check("«pytorch» در عمق چهار پیوند پیدا شد، با نشانی دقیق صفحه", bool(deep) and deep["depth"] == 4, f"{deep and deep['url']} عمق {deep and deep['depth']}؛ {summary}")
    lab.check("پوشهٔ pytorch داخل مخزن برگردانده شد، نه صفحهٔ اصلی", "http://repo.test/simple/pytorch/" in hits)
    lab.check("بخش دقیق صفحه (#gpu) برگردانده شد", "http://docs.test/guide#gpu" in hits)
    asked = lab.rows("SELECT links_found AS n, last_result AS note FROM sources WHERE kind='bertina'")[0]
    lab.check("نتایج برتینا خوانده و باز شد (پیوند redirect باز شده، گوگل کنار گذاشته شده)", asked["n"] == 2 and
              len(lab.rows("SELECT 1 FROM frontier WHERE job_id=? AND state=2 AND url IN ('http://repo.test/','http://docs.test/')", first)) == 2, f"{asked['n']} نتیجه، {asked['note']}")
    lab.check("تقویم بی‌پایان خزنده را گیر نینداخت", job["state"] == "done" and sum(1 for h, p, _ in mocks.requests if h == "deep" and p.startswith("/cal")) <= 45)
    lab.check("هیچ فایلی دانلود نشد", not [p for _, p, _ in mocks.requests if p.endswith((".whl", ".zip"))])
    lab.check("robots.txt رعایت شد", not [p for h, p, _ in mocks.requests if h == "robots" and p.startswith("/private")])
    lab.check("نشانی خصوصی مودم (192.168.1.1) باز نشد", not [k for k in sniffer.seen if k[1].startswith("192.168.")])
    pages = lab.rows("SELECT COUNT(*) AS n FROM pages")[0]["n"]
    other = lab.rows("SELECT p.url FROM pages_fts f JOIN pages p ON p.id=f.rowid WHERE pages_fts MATCH '\"numpy\" *'")
    lab.check("جستجوی بعدی (numpy) فوری از نمایهٔ همان خزش پاسخ گرفت", any("repo.test/simple/" in r["url"] for r in other), f"{len(other)} صفحه از {pages}")
    tags = {r["tag"] for r in lab.rows("SELECT tag FROM tags t JOIN sites s ON s.id=t.site_id WHERE s.host='repo.test'")}
    lab.check("برچسب‌گذاری از واژه‌نامه", bool({"مخزن", "pytorch"} & tags), "، ".join(sorted(tags)[:8]))

    missing = lab.job("search", "ناموجودواژه", max_pages=300, max_pages_per_site=20, crawl_delay=0.05)
    job = await lab.finished(missing, 200)
    lab.check("واژهٔ ناموجود: «در N صفحهٔ پویش‌شده پیدا نشد»", job["state"] == "done" and job["hits"] == 0 and job["pages"] > 0, f"{job['pages']} صفحه")

    shallow = lab.job("search", "پنهان", max_depth=2, max_pages=300, max_pages_per_site=40, crawl_delay=0.05)
    lab.run("DELETE FROM pages WHERE url LIKE 'http://deep.test/%'")
    job = await lab.finished(shallow, 200)
    opened = {r["url"] for r in lab.rows("SELECT url FROM frontier WHERE job_id=? AND state=2", shallow)}
    before = len(mocks.requests)
    lab.run("UPDATE jobs SET want='run', state='queued', fed=0, params=json_set(params,'$.max_depth',6) WHERE id=?", shallow)
    deeper = await lab.finished(shallow, 200)
    repeated = [p for h, p, _ in mocks.requests[before:] if h == "deep" and f"http://deep.test{p}" in opened]
    lab.check("بالا بردن سقف عمق، همان جستجو را بدون تکرار پایین‌تر می‌برد", job["hits"] == 0 and deeper["hits"] == 1 and not repeated,
              f"عمق ۲: {job['hits']} نتیجه؛ عمق ۶: {deeper['hits']} نتیجه؛ صفحهٔ تکراری: {len(repeated)}")

    # --- pause and resume ---------------------------------------------------------
    lab.run("INSERT OR IGNORE INTO sites (host,url,status,source,priority) VALUES ('pause.test','http://pause.test/','working','user',99)")
    chain = lab.job("search", "zanjirak", max_depth=70, max_pages=400, stop_after_hits=1, crawl_delay=0.25)
    for _ in range(200):
        await asyncio.sleep(0.2)
        if lab.rows("SELECT COUNT(*) AS n FROM frontier WHERE job_id=? AND host='pause.test' AND state=2", chain)[0]["n"] >= 5:
            break
    lab.run("UPDATE jobs SET want='pause' WHERE id=?", chain)
    held = await lab.finished(chain, 60, ("paused",))
    count = sum(1 for h, _, _ in mocks.requests if h == "pause")
    await asyncio.sleep(3)
    still = sum(1 for h, _, _ in mocks.requests if h == "pause")
    lab.check("توقف موقت: خزنده واقعاً ایستاد", held["state"] == "paused" and still == count and 0 < count < 61, f"پس از {held['pages']} صفحه")
    lab.run("UPDATE jobs SET want='run', state='queued' WHERE id=?", chain)
    job = await lab.finished(chain, 200)
    seen = Counter(p for h, p, _ in mocks.requests if h == "pause" and p != "/robots.txt")
    lab.check("ادامه از همان‌جا و پیدا کردن واژه در پایان زنجیره", job["hits"] == 1 and job["state"] == "done", f"{job['pages']} صفحه، عمق {job['max_depth']}، صفحهٔ دوباره‌خوانده: {sum(1 for n in seen.values() if n > 2)}")

    # --- the modem drops out in the middle of a crawl ------------------------------
    lab.run("DELETE FROM pages WHERE url LIKE 'http://pause.test/%'")
    base = sum(1 for h, _, _ in mocks.requests if h == "pause")
    chain = lab.job("search", "zanjirak", max_depth=70, max_pages=400, stop_after_hits=1, crawl_delay=0.25)
    while sum(1 for h, _, _ in mocks.requests if h == "pause") < base + 8:
        await asyncio.sleep(0.1)
    mocks.silent = True
    away = await lab.until("offline", 40)
    await asyncio.sleep(4)
    mocks.silent = False
    job = await lab.finished(chain, 200)
    lab.check("قطع موقت شبکه وسط خزش: چیزی «خراب» ثبت نشد و واژه پیدا شد", away and job["hits"] == 1 and not lab.rows(
        "SELECT 1 FROM frontier WHERE job_id=? AND host='pause.test' AND state=3", chain), f"{job['state']}، {job['pages']} صفحه")
    down = lab.rows("SELECT host FROM sites WHERE status='unreachable'")
    lab.check("قطع شبکه هیچ سایتی را «بی‌پاسخ» نکرد", {r["host"] for r in down} <= {"dead.test"}, str([r["host"] for r in down]))

    # --- permanent user decisions ----------------------------------------------------
    stamp = int(time.time() * 1000)
    lab.run("INSERT INTO user_overrides (kind,scope,target,created_at) VALUES ('delete','domain','deep.test',?)", stamp)
    lab.run("DELETE FROM sites WHERE host='deep.test'")
    lab.run("INSERT INTO user_overrides (kind,scope,target,tag,created_at) VALUES ('wrong_tag','domain','repo.test','مخزن',?)", stamp)
    lab.run("DELETE FROM tags WHERE tag='مخزن' AND site_id=?", ids["repo"])
    lab.run("INSERT INTO user_overrides (kind,scope,target,created_at) VALUES ('working','domain','captcha.test',?)", stamp)
    lab.run("UPDATE pages SET text_hash='' ")
    again = lab.job("search", "pytorch", max_pages=120, max_pages_per_site=20, stop_after_hits=50, crawl_delay=0.05)
    await lab.finished(again, 200)
    await lab.finished(lab.job("extract", source=source), 90)
    await lab.finished(lab.job("verify", sites=[ids["captcha"], ids["repo"]]), 200)
    lab.check("سایت حذف‌شده برنگشت (نه با خزش، نه از فهرست)", not lab.rows("SELECT 1 FROM sites WHERE host='deep.test'"))
    lab.check("«برچسب نادرست» پس از خزش و بررسی دوباره برنگشت", not lab.rows("SELECT 1 FROM tags WHERE tag='مخزن' AND site_id=?", ids["repo"]))
    manual = lab.rows("SELECT status, reason FROM sites WHERE id=?", ids["captcha"])[0]
    lab.check("«کارکننده است» بر نظر موتور مقدم ماند", manual["status"] == "working" and "تأیید شما" in manual["reason"], manual["reason"])

    # --- the international internet returns in the middle of a crawl ---------------------
    lab.run("DELETE FROM pages WHERE url LIKE 'http://pause.test/%'")
    lab.job("search", "zanjirak", max_depth=70, max_pages=400, stop_after_hits=1, crawl_delay=0.25)
    base = sum(1 for h, _, _ in mocks.requests if h == "pause")
    while sum(1 for h, _, _ in mocks.requests if h == "pause") < base + 6:
        await asyncio.sleep(0.1)
    servers = await mocks.international(contexts)
    flipped = await lab.until("international", 30)
    before = lab.snapshot()
    egress_before = len(mocks.requests)
    lab.run("INSERT INTO jobs (kind,term,created_at) VALUES ('search','healthy',1)")
    lab.run("DELETE FROM jobs WHERE created_at=1")
    await asyncio.sleep(10)
    if lab.ui:
        start = await lab.api("POST", "/api/jobs", {"term": "pytorch"})
        add = await lab.api("POST", "/api/sites", {"text": "http://added.test/"})
        delete = await lab.api("POST", "/api/results", {"action": "delete", "scope": "domain", "target": "repo.test"})
        read = await lab.api("GET", "/api/search?q=pytorch")
        lab.check("رابط، هنگام وصل بودن اینترنت بین‌الملل: هر سه نوشتن رد شد (423) و جستجوی نمایهٔ موجود کار کرد",
                  [start["_status"], add["_status"], delete["_status"]] == [423] * 3 and read["_status"] == 200 and read["total"] > 0,
                  start.get("error", ""))
    lab.check("با وصل شدن اینترنت بین‌الملل: هشدار، و هیچ چیز ثبت نشد", flipped and lab.snapshot() == before,
              f"درخواست‌های وب پس از تشخیص: {len(mocks.requests) - egress_before}")
    for server in servers:
        server.close()
    lab.check("پس از قطع دوباره، کار نیمه‌تمام خودکار ادامه یافت", await lab.until("shutdown", 60) and
              (await lab.finished(lab.rows("SELECT MAX(id) AS id FROM jobs")[0]["id"], 200))["state"] == "done")

    if lab.ui:
        await ui_tests(lab, ids)

    # --- nothing else left the machine --------------------------------------------------------
    allowed = {a["ip"] for a in lab.state()["anchors"]} | {"192.0.2.1", mocks.HOLE}
    strange = {k: n for k, n in sniffer.seen.items() if k[1] not in allowed}
    lab.check("ضبط بسته‌ها: هیچ اتصال ناخواسته‌ای از هیچ ابزاری خارج نشد", not strange, str(strange or f"{len(sniffer.seen)} مقصد، همه شناخته‌شده"))
    blocked = Counter()
    for line in (lab.data / "run/egress.jsonl").read_text().splitlines():
        row = json.loads(line)
        blocked[row["note"]] += row["result"] == "blocked"
    lab.check("سرویس‌های خارجی داخل صفحه‌ها (Google Fonts) مسدود شد", blocked["foreign-service"] > 0, str(dict(+blocked)))


async def ui_tests(lab: Lab, ids: dict) -> None:
    """The user's actions, sent to the interface's own API."""
    api = lab.api

    def site(host: str) -> dict:
        rows = lab.rows("SELECT * FROM sites WHERE host=?", host)
        return rows[0] if rows else {}

    def idle() -> bool:
        return not lab.rows("SELECT 1 FROM jobs WHERE kind IN ('verify','extract') AND state IN ('queued','running')")

    strange = await api("GET", "/api/state", headers={"Host": "evil.example"})
    lab.check("رابط فقط با نشانی localhost پاسخ می‌دهد (نام دیگری که به 127.0.0.1 اشاره کند رد می‌شود)", strange["_status"] == 421)
    foreign = await api("POST", "/api/results", {"action": "delete", "scope": "domain", "target": "repo.test"}, {"Sec-Fetch-Site": "cross-site"})
    lab.check("رابط: درخواست نوشتن از سایت دیگر رد شد", foreign["_status"] == 403 and bool(site("repo.test")))

    # undo a delete
    kept = (await api("GET", "/api/overrides"))["rows"]
    gone = next(r for r in kept if r["kind"] == "delete" and r["target"] == "deep.test")
    await api("DELETE", f"/api/overrides?id={gone['id']}")
    lab.check("رابط: «لغو» حذف، سایت را بررسی‌نشده برمی‌گرداند", site("deep.test").get("status") == "unverified")

    # add addresses
    reply = await api("POST", "/api/sites", {"text": "http://added.test/docs/\nwww.google.com\nhttp://192.168.1.1/\nhealthy.test"})
    await lab.wait(lambda: site("added.test").get("status") == "working", 150)
    entry = lab.rows("SELECT 1 FROM site_urls u JOIN sites s ON s.id=u.site_id WHERE s.host='added.test' AND u.url='http://added.test/docs/' AND u.source='user'")
    lab.check("رابط: افزودن نشانی ← خودکار بررسی شد؛ گوگل و نشانی خصوصی پذیرفته نشد",
              reply.get("added") == 2 and len(reply.get("refused", [])) == 2 and site("added.test").get("status") == "working" and bool(entry),
              "؛ ".join(f"{r['value']}: {r['why']}" for r in reply.get("refused", [])))

    # add a directory page
    await api("POST", "/api/sites", {"text": "portal.test", "directory": True})    # no scheme typed; the site has http only
    await lab.wait(lambda: site("extra2.test") and idle(), 240)
    hosts = {h for h in ("portal.test", "mirror.portal.test", "extra1.test", "extra2.test") if site(h)}
    written = lab.rows("SELECT 1 FROM site_urls WHERE url='http://repo.test/simple/' AND source='dir:portal.test'")
    junk = lab.rows("SELECT host FROM sites WHERE host LIKE '%npmjs%' OR host LIKE '%google%'")
    lab.check("رابط: صفحهٔ فهرست ← سایت‌های هم‌خانواده و نشانی‌های نوشته‌شده در متن هم استخراج شد", len(hosts) == 4 and bool(written) and not junk,
              f"{sorted(hosts)}؛ نشانی متنی: {bool(written)}")

    # a search page of the user's own, asked next to Bertina
    mine = await api("POST", "/api/sites", {"text": "http://bertina.test/find?q={query}"})

    # deep search
    began = time.time()
    await api("POST", "/api/jobs", {"term": "pytorch", "limits": {"max_depth": 6, "max_pages": 800, "stop_after_hits": 50}})
    result = await lab.wait(lambda: (lambda r: r if (r.get("job") or {}).get("state") in ("done", "failed", "stopped") else None)(
        lab.call("GET", "/api/search?q=pytorch")), 300) or {}
    found = {p["open"]: p for g in result.get("groups", []) for p in g["pages"]}
    deep = found.get("http://deep.test/a/b/c/d.html", {})
    lab.check("رابط: جستجوی «pytorch» ← صفحهٔ عمق ۴ با نشانی دقیق و مسیر رسیدن، پوشهٔ مخزن و بخش صفحه",
              deep.get("depth") == 4 and len(deep.get("trail", [])) == 5 and {"http://repo.test/simple/pytorch/", "http://docs.test/guide#gpu"} <= set(found),
              f"{(result.get('job') or {}).get('state')}، {(result.get('job') or {}).get('pages')} صفحه، {time.time() - began:.0f} ثانیه؛ مسیر: {' ← '.join(deep.get('trail', []))}")
    asked = lab.rows("SELECT links_found AS n, last_result AS note FROM sources WHERE kind='search'")
    lab.check("رابط: صفحهٔ جستجویی که خودتان افزودید (با {query}) در کاوش پرسیده شد", mine.get("searchers") == 1 and bool(asked) and asked[0]["n"] == 2,
              f"{asked[0]['n'] if asked else 0} نتیجه، {asked[0]['note'] if asked else ''}")
    names = found.get("http://files.test/", {})
    lab.check("رابط: فایلی که نامش واژه را دارد با صفحه‌اش نشان داده شد (بدون دانلود)", names.get("kind") == "file" and "pytorch-2.5.zip" in names.get("snippet", ""))
    nothing = await api("GET", "/api/search?q=%D9%86%D8%A7%D9%85%D9%88%D8%AC%D9%88%D8%AF%D9%88%D8%A7%DA%98%D9%87")
    lab.check("رابط: واژهٔ ناموجود ← صفر نتیجه همراه با شمار صفحه‌های پویش‌شده", nothing.get("total") == 0 and not nothing.get("groups") and nothing.get("scanned", 0) > 0,
              f"{nothing.get('scanned')} صفحه از {nothing.get('scannedSites')} سایت")

    # the three buttons of a result
    folder = found.get("http://repo.test/simple/pytorch/", {})
    tag = (folder.get("tags") or [""])[0]
    await api("POST", "/api/results", {"action": "wrong-tag", "scope": "url", "target": folder.get("url", ""), "tag": tag})
    await api("POST", "/api/results", {"action": "delete", "scope": "url", "target": "http://docs.test/guide"})
    lab.run("UPDATE pages SET text_hash=''")
    await api("POST", "/api/jobs", {"term": "pytorch", "limits": {"max_depth": 6, "max_pages": 800, "stop_after_hits": 50}})
    again = await lab.wait(lambda: (lambda r: r if (r.get("job") or {}).get("state") == "done" and r["job"]["id"] != result["job"]["id"] else None)(
        lab.call("GET", "/api/search?q=pytorch")), 300) or {}
    after = {p["open"]: p for g in again.get("groups", []) for p in g["pages"]}
    lab.check("رابط: «برچسب نادرست» و «حذف» صفحه، پس از یک خزش کامل دیگر هم برنگشتند",
              bool(tag) and tag not in after.get("http://repo.test/simple/pytorch/", {"tags": [tag]})["tags"]
              and not any(url.startswith("http://docs.test/guide") for url in after) and "http://deep.test/a/b/c/d.html" in after, f"برچسب «{tag}»")

    # mark as working, check now
    number = ids["forbidden"]
    await api("PATCH", f"/api/sites/{number}", {"action": "working"})
    marked = site("forbidden.test")
    await api("PATCH", f"/api/sites/{number}", {"action": "check"})
    await lab.wait(lambda: idle() and site("forbidden.test")["checked_at"] > marked["checked_at"], 200)
    held = site("forbidden.test")
    await api("PATCH", f"/api/sites/{number}", {"action": "not-manual"})
    await api("PATCH", f"/api/sites/{number}", {"action": "check"})
    await lab.wait(lambda: idle() and site("forbidden.test")["checked_at"] > held["checked_at"], 200)
    lab.check("رابط: «کارکننده است» پس از «همین حالا بررسی کن» ماند؛ با لغو آن، نظر موتور برگشت",
              marked["status"] == "working" and held["status"] == "working" and "manual" in held["flags"] and site("forbidden.test")["status"] == "unknown",
              held["reason"])
    again = await api("POST", "/api/results", {"action": "delete", "scope": "domain", "target": "added.test"})
    refused = await api("POST", "/api/sites", {"text": "added.test"})
    lab.check("رابط: سایت حذف‌شده را دوباره نمی‌توان افزود مگر با لغو حذف", again["_status"] == 200 and not site("added.test") and refused.get("added") == 0,
              (refused.get("refused") or [{}])[0].get("why", ""))


def real_database_untouched(lab: Lab, before: str) -> None:
    from roozaneh import paths
    from roozaneh.store import Store, create
    lab.check("پایگاه دادهٔ واقعی دست نخورد", before == real_stamp())
    probe = lab.data / "real-copy.db"
    create(probe, "real")
    store = Store(probe)
    with store.write() as db:
        refused = [store.add_site(db, h, "test") for h in ("healthy.test", "http://127.0.0.1/", "http://192.168.1.1/x", "www.google.com")]
        accepted = store.add_site(db, "namoone-sait.ir", "test")
    lab.check("پایگاه واقعی نام‌های آزمایشی، نشانی‌های خصوصی و گوگل را نمی‌پذیرد", refused == [None] * 4 and bool(accepted))
    states = store.rows("SELECT status, COUNT(*) FROM sites WHERE host<>'namoone-sait.ir' GROUP BY 1")
    lab.check("همهٔ سایت‌های پایگاه اولیه «بررسی‌نشده»اند", [tuple(r) for r in states] and all(r[0] == "unverified" for r in states), f"{states[0][1]:,} سایت")
    _ = paths


def real_stamp() -> str:
    home = Path(os.environ.get("ROOZANEH_REAL") or Path.home() / ".local/share/roozaneh/data")
    db = home / "roozaneh.db"
    return hashlib.sha256(db.read_bytes()).hexdigest() if db.exists() else "absent"


async def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--report", type=Path)
    parser.add_argument("--ui", action="store_true", help="also test through the built interface")
    parser.add_argument("--demo", type=int, default=0, help="keep mocks and engine running for a look at the UI")
    parser.add_argument("--data", type=Path)
    args = parser.parse_args()
    import mocks

    before = real_stamp()
    data = args.data or Path(tempfile.mkdtemp(prefix="roozaneh-test-"))
    data.mkdir(parents=True, exist_ok=True)
    os.environ["ROOZANEH_DATA"] = str(data)
    from roozaneh import settings
    from roozaneh.store import create
    create(data / "roozaneh.db", "test")
    contexts = await mocks.start(data)
    sniffer = Sniffer()
    sniffer.start()
    (data / "settings.json").write_text(json.dumps({
        "resolvers": ["127.0.0.1:5300", "127.0.0.2:5300"], "use_system_resolvers": False, "allow_private": ["127.0.0.0/8"],
        "domestic_names": ["healthy.test"], "bertina_url": "http://bertina.test/search?q={query}", "background_verify": False,
        "anchors": [{"host": "anchor-a.org", "ip": "127.0.2.1"}, {"host": "anchor-b.org", "ip": "127.0.2.2"},
                    {"host": "anchor-c.org", "ip": "127.0.2.3"}, *settings.ANCHORS],
        "anchor_ca": contexts["ca"], "guard_interval": 5, "guard_interval_busy": 2, "anchor_timeout": 2,
        "probe_timeout": 8, "probe_timeout_long": 25, "browser_timeout": 15, "slow_ms": 5000, "crawl_delay": 0.05}))
    lab = Lab(data)
    for host in [*EXPECT, "intranet", "deep", "repo", "robots", "files"]:
        lab.run("INSERT OR IGNORE INTO sites (host,source,priority,added_at) VALUES (?,?,50,?)", f"{host}.test", "test", int(time.time() * 1000))
    lab.start_engine()
    try:
        if args.ui:
            await lab.start_ui()
        if args.demo:
            await asyncio.sleep(args.demo)
            print("packets that left:", dict(sniffer.seen))
            return 0
        await tests(lab, contexts, mocks, sniffer)
    finally:
        lab.stop_engine()
        if not args.demo:
            real_database_untouched(lab, before)
    failed = [r for r in lab.results if not r[1]]
    print(f"\n{len(lab.results) - len(failed)}/{len(lab.results)} passed")
    print("packets that left:", dict(sniffer.seen))
    if args.report:
        lines = ["# Acceptance run", "", f"`python engine/tests/acceptance.py{' --ui' if lab.ui else ''}`, {time.strftime('%Y-%m-%d %H:%M')} UTC, "
                 f"{len(lab.results) - len(failed)} of {len(lab.results)} passed.", "",
                 "The engine ran in a network namespace with no way out, against the mock sites in `engine/tests/mocks.py`.", "",
                 "Lines starting with «رابط» were done through the interface's own HTTP API, as its buttons do." if lab.ui else "", "",
                 "| Result | Test | Observed |", "|---|---|---|",
                 *(f"| {'pass' if ok else 'FAIL'} | {name} | {str(note).replace('|', '/')} |" for name, ok, note in lab.results), "",
                 "## Every packet destination that tried to leave the machine", "",
                 "Recorded by a packet socket on the only outward interface, for all programs together.", "",
                 "| Protocol | Address | Port | Packets | What it is |", "|---|---|---|---|---|"]
        names = {a["ip"]: f"connectivity check, {a['host']}" for a in settings.ANCHORS} | {
            "192.0.2.1": "interception check (TEST-NET-1)", mocks.HOLE: "the mock site that never answers"}
        lines += [f"| {k[0]} | {k[1]} | {k[2]} | {n} | {names.get(k[1], 'UNEXPECTED')} |" for k, n in sorted(sniffer.seen.items())]
        args.report.write_text("\n".join(lines) + "\n", "utf-8")
    if not failed and not args.data:
        shutil.rmtree(data, ignore_errors=True)
    elif failed:
        print("data kept in", data)
    return bool(failed)


if __name__ == "__main__":
    isolate()
    sys.exit(asyncio.run(main()))

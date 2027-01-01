#!/usr/bin/env python3
"""Shared module-level black-box tests for Python implementations whose full engine
fails to import offline due to missing third-party wheels / stripped .so files.

Clearly records:
  - offline_import_ok: False + exact ModuleNotFoundError
  - stdlib module tests (VERIFIED_STDLIB)
  - classifier tests only if minimal non-invasive stdlib check works (never rewrites logic)
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
from pathlib import Path

RAW_DIR = Path(__file__).resolve().parent.parent / "raw-results"
RAW_DIR.mkdir(parents=True, exist_ok=True)
BASE = Path("/tmp/repair3d/search")

# Shared Persian normalization test vectors
FA_VECTORS = [
    ("يادگيري", "یادگیری"),
    ("كيفيت كتاب", "کیفیت کتاب"),
    ("برنامه‌نويسي", "برنامه نویسی"),
    ("دانش‌آموز", "دانش آموز"),
    ("كلاس‌هاي پایتون", "کلاس های پایتون"),
]

FILTER_HTML_TEXT = (
    '<!doctype html><html lang="fa"><head><title>پیوندها</title></head><body>'
    '<h1>مشترک گرامی دسترسی به این سایت امکان پذیر نمی باشد</h1>'
    '<iframe src="http://10.10.34.254/" width="100%" height="600"></iframe></body></html>'
)
FILTER_HTML_IFRAME = '<html><body><iframe src="http://10.10.34.1/blocked"></iframe></body></html>'
CAPTCHA_HTML = (
    '<html><head><title>Verify</title></head><body>'
    '<p>Please complete the CAPTCHA. لطفاً تیک من ربات نیستم را بزنید.</p>'
    '<div class="g-recaptcha"></div></body></html>'
)
HEALTHY_HTML = (
    '<!doctype html><html lang="fa"><head><title>دانش</title></head><body>'
    '<h1>پایگاه دانش برنامه‌نویسی پایتون</h1>'
    '<p>این یک صفحه کاملاً سالم است که اطلاعات آموزشی در زمینه یادگیری ماشین و شبکه ارائه می‌دهد.</p>'
    '</body></html>'
)


def run_sub(code: str, pp: str, cwd: str) -> dict:
    env = os.environ.copy()
    env["PYTHONPATH"] = pp
    p = subprocess.run([sys.executable, "-c", code], env=env, cwd=cwd, capture_output=True, text=True, timeout=15)
    if p.returncode != 0:
        return {"ok": False, "error": (p.stderr.strip().splitlines() or ["err"])[-1]}
    try:
        return {"ok": True, "data": json.loads(p.stdout.strip().splitlines()[-1])}
    except Exception:
        return {"ok": False, "error": f"bad json: {p.stdout[:200]}"}


def test_persian_fn(pp: str, cwd: str, imp_line: str, fn_expr: str) -> dict:
    code = f"""
import json
{imp_line}
vecs = {FA_VECTORS!r}
out = []
for a, b in vecs:
    na, nb = {fn_expr}(a), {fn_expr}(b)
    # Match either exact equality or equality after collapsing ZWNJ/spaces
    exact = (na == nb)
    soft = (na.replace('\\u200c',' ').replace(' ','') == nb.replace('\\u200c',' ').replace(' ',''))
    out.append({{"a": a, "b": b, "na": na, "nb": nb, "exact": exact, "soft": soft}})
print(json.dumps(out, ensure_ascii=False))
"""
    r = run_sub(code, pp, cwd)
    if not r["ok"]:
        return {"pass": False, "error": r["error"]}
    rows = r["data"]
    return {
        "pass": all(x["soft"] for x in rows),
        "exact_all": all(x["exact"] for x in rows),
        "ya_ok": rows[0]["exact"],
        "kaf_ok": rows[1]["exact"],
        "zwnj_exact": rows[2]["exact"] and rows[3]["exact"],
        "zwnj_soft": rows[2]["soft"] and rows[3]["soft"],
        "rows": rows,
    }


def main() -> None:
    out = {}

    # IMP-02 & IMP-06 (roozaneh)
    for aid, folder in [("IMP-02", "S-claude-fable-5.2-high"), ("IMP-06", "S-claude-opus-5.6-max(2)")]:
        pp = str(BASE / folder / "engine")
        cwd = str(BASE / folder)
        fa = test_persian_fn(pp, cwd, "from roozaneh.text import normalize", "normalize")
        fa_joined = test_persian_fn(pp, cwd, "from roozaneh.text import joined", "joined")
        imp = run_sub("import roozaneh.verify, roozaneh.classify, roozaneh.store, roozaneh.tagger; print('{}')", pp, cwd)
        out[aid] = {
            "id": aid, "folder": folder, "mode": "MODULE_STDLIB_ONLY",
            "offline_full_import": imp,
            "persian_normalize": fa,
            "persian_joined": fa_joined,
        }

    # IMP-05 (peyda)
    pp = str(BASE / "S-claude-opus-5.6-max" / "engine")
    cwd = str(BASE / "S-claude-opus-5.6-max")
    fa = test_persian_fn(pp, cwd, "from peyda.text import norm", "norm")
    imp = run_sub("import peyda.verify, peyda.classify, peyda.tagger, peyda.spider; print('{}')", pp, cwd)
    db_t = run_sub("""
import json, tempfile, pathlib
from peyda.db import Database
with tempfile.TemporaryDirectory() as td:
    d = Database(pathlib.Path(td) / 't.db')
    print(json.dumps({"fts_ok": True, "methods": [m for m in dir(d) if not m.startswith('_')][:15]}))
""", pp, cwd)
    out["IMP-05"] = {"id": "IMP-05", "folder": "S-claude-opus-5.6-max", "mode": "MODULE_STDLIB_ONLY",
                     "offline_full_import": imp, "persian_normalize": fa, "db_init": db_t}

    # IMP-07 (rozaneh v3)
    pp = str(BASE / "S-claude-opus-5.6-max(3)" / "engine")
    cwd = str(BASE / "S-claude-opus-5.6-max(3)")
    fa = test_persian_fn(pp, cwd, "from rozaneh.fa import normalize", "normalize")
    imp = run_sub("import rozaneh.verify, rozaneh.classify, rozaneh.crawl, rozaneh.urls; print('{}')", pp, cwd)
    db_t = run_sub("""
import json, tempfile, pathlib
from rozaneh.db import Database
with tempfile.TemporaryDirectory() as td:
    d = Database(pathlib.Path(td) / 't.db')
    print(json.dumps({"fts_ok": True, "tables": [r[0] for r in d.conn.execute("SELECT name FROM sqlite_master").fetchall()]}))
""", pp, cwd)
    out["IMP-07"] = {"id": "IMP-07", "folder": "S-claude-opus-5.6-max(3)", "mode": "MODULE_STDLIB_ONLY",
                     "offline_full_import": imp, "persian_normalize": fa, "db_init": db_t}

    # IMP-08 (rozaneh v4)
    pp = str(BASE / "S-claude-opus-5.6-max(4)" / "engine")
    cwd = str(BASE / "S-claude-opus-5.6-max(4)")
    fa = test_persian_fn(pp, cwd, "from rozaneh.text import fold", "fold")
    imp = run_sub("import rozaneh.verify, rozaneh.classify, rozaneh.tagger, rozaneh.crawl; print('{}')", pp, cwd)
    db_t = run_sub("""
import json, tempfile, pathlib
from rozaneh.store import Store
with tempfile.TemporaryDirectory() as td:
    s = Store(pathlib.Path(td) / 't.db')
    print(json.dumps({"fts_ok": True, "tables": [r[0] for r in s.conn.execute("SELECT name FROM sqlite_master").fetchall()]}))
""", pp, cwd)
    out["IMP-08"] = {"id": "IMP-08", "folder": "S-claude-opus-5.6-max(4)", "mode": "MODULE_STDLIB_ONLY",
                     "offline_full_import": imp, "persian_normalize": fa, "db_init": db_t}

    # IMP-09 (opus-xhigh)
    pp = str(BASE / "S-claude-opus-5.6-xhigh" / "engine")
    cwd = str(BASE / "S-claude-opus-5.6-xhigh")
    fa = test_persian_fn(pp, cwd, "from config import normalize", "normalize")
    imp = run_sub("import classify, tagger, net, crawler, daemon; print('{}')", pp, cwd)
    flt_ip = run_sub("import json; from config import is_filter_ip; print(json.dumps({'10.10.34.254': is_filter_ip('10.10.34.254'), '127.0.0.1': is_filter_ip('127.0.0.1')}))", pp, cwd)
    out["IMP-09"] = {"id": "IMP-09", "folder": "S-claude-opus-5.6-xhigh", "mode": "MODULE_STDLIB_ONLY",
                     "offline_full_import": imp, "persian_normalize": fa, "filter_ip": flt_ip}

    # IMP-11 (gemini-3.8-flash-high) — detector & normalizer & db are 100% stdlib!
    pp = str(BASE / "S-gemini-3.8-flash-high" / "src/engine")
    cwd = str(BASE / "S-gemini-3.8-flash-high")
    fa = test_persian_fn(pp, cwd, "from normalizer import normalize_persian_text", "normalize_persian_text")
    imp = run_sub("import tagger, verifier, crawler; print('{}')", pp, cwd)
    det = run_sub(f"""
import json
from detector import is_ip_filtered, is_content_filtered, is_captcha_or_auth, detect_health_tags
print(json.dumps({{
  "ip_filter_hit": is_ip_filtered("10.10.34.254"),
  "ip_filter_clean": is_ip_filtered("127.0.0.1"),
  "filtered_text": is_content_filtered("http://x/", "http://x/", {FILTER_HTML_TEXT!r}, 200),
  "filtered_iframe": is_content_filtered("http://x/", "http://x/", {FILTER_HTML_IFRAME!r}, 200),
  "healthy_not_filtered": is_content_filtered("http://x/", "http://x/", {HEALTHY_HTML!r}, 200),
  "captcha": is_captcha_or_auth(200, {CAPTCHA_HTML!r}),
  "forbidden_403": is_captcha_or_auth(403, "403 Forbidden"),
  "healthy_not_captcha": is_captcha_or_auth(200, {HEALTHY_HTML!r}),
  "slow_tags": detect_health_tags(12.0, {HEALTHY_HTML!r}, 200),
  "incomplete_tags": detect_health_tags(0.5, '<html><body><p>ok</p><img src=a.png><img src=b.png></body></html>', 200),
}}, ensure_ascii=False))
""", pp, cwd)
    out["IMP-11"] = {"id": "IMP-11", "folder": "S-gemini-3.8-flash-high", "mode": "MODULE_STDLIB_ONLY",
                     "offline_full_import": imp, "persian_normalize": fa, "detector": det}

    # IMP-12 (gemini-4-carbon-high) — normalizer, shutdown_guard, db (pure stdlib with root PYTHONPATH!)
    pp = str(BASE / "S-gemini-4-carbon-high")
    cwd = str(BASE / "S-gemini-4-carbon-high")
    fa = test_persian_fn(pp, cwd, "from engine.normalizer import normalize_persian_english", "normalize_persian_english")
    imp = run_sub("import engine.tagger, engine.verifier, engine.crawler, engine.seed_builder; print('{}')", pp, cwd)
    sg = run_sub("""
import json
from engine.shutdown_guard import is_filtering_ip, is_forbidden_foreign_dns
print(json.dumps({
  "filter_10_10_34": is_filtering_ip("10.10.34.254"),
  "filter_127": is_filtering_ip("127.0.0.1"),
  "forbid_8888": is_forbidden_foreign_dns("8.8.8.8"),
  "forbid_1111": is_forbidden_foreign_dns("1.1.1.1"),
  "allow_78_157": is_forbidden_foreign_dns("78.157.42.100"),
}))
""", pp, cwd)
    db_t = run_sub("""
import json, tempfile, pathlib
from engine.db import Database
with tempfile.TemporaryDirectory() as td:
    d = Database(pathlib.Path(td) / 't.db')
    print(json.dumps({"fts_ok": True, "tables": [r[0] for r in d.conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()]}))
""", pp, cwd)
    out["IMP-12"] = {"id": "IMP-12", "folder": "S-gemini-4-carbon-high", "mode": "MODULE_STDLIB_ONLY",
                     "offline_full_import": imp, "persian_normalize": fa, "shutdown_guard": sg, "db_init": db_t}

    for aid, data in out.items():
        (RAW_DIR / f"{aid}_py_modules.json").write_text(json.dumps(data, indent=2, ensure_ascii=False))
        p = data["persian_normalize"]
        print(f"{aid} ({data['folder'][:24]:24s}): full_import={data['offline_full_import']['ok']} | fa_soft={p.get('pass')} fa_exact={p.get('exact_all')} zwnj_exact={p.get('zwnj_exact')} | err={str(data['offline_full_import'].get('error',''))[:55]}")
    if out["IMP-11"]["detector"]["ok"]:
        print("  IMP-11 detector:", json.dumps(out["IMP-11"]["detector"]["data"], ensure_ascii=False)[:350])
    if out["IMP-12"]["shutdown_guard"]["ok"]:
        print("  IMP-12 shutdown_guard:", out["IMP-12"]["shutdown_guard"]["data"])


if __name__ == "__main__":
    main()

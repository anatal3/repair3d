#!/usr/bin/env python3
"""Uniform static evidence scan (READ-level evidence) over every implementation.

Usage: python3 static_scan.py <search_dir> <out.json>
Vendored / generated code is skipped for pattern scans but its size is reported.
"""
import json
import os
import re
import sys

VENDORED = ("node_modules", "vendor", "var", "site-packages", "pylibs", ".next", "dist", "__pycache__", "wheels",
            "browsers", "browser", ".venv")
DATA_DIRS = ("initial", "seeds", "seed", "data", "snapshots", "irwatch")
CODE_EXT = (".py", ".ts", ".tsx", ".sh", ".mjs", ".js", ".sql", ".css")
TEST_HINT = re.compile(r"(^|/)(tests?|__tests__)(/|$)|test_|acceptance|mock|fake_iran|lab\.py|demo\.py", re.I)

PATTERNS = {
    "fts5": r"fts5", "tsvector": r"tsvector|to_tsquery|ts_rank", "bm25": r"bm25\(|ts_rank",
    "filter_subnet": r"10\.10\.34", "filter_iframe": r"iframe",
    "force_or_trial_mode": r"force_shutdown|force_mode|FORCE_SHUTDOWN|bypass_guard|trial|demo_mode|allow_international|SKIP_GUARD|NODE_ENV\s*[!=]==?\s*['\"](development|test)",
    "bertina": r"bertina", "aparat": r"aparat", "bale": r"\bbale\b|bale\.ai|ble\.ir",
    "norm_yeh_kaf": r"\\u064a|\\u0643|ي|ك", "norm_zwnj": r"\\u200c|‌",
    "automaton_persist": r"\.save\(|pickle\.(dump|load)|ahocorasick\.load|automaton.*\.(bin|pkl|json)",
    "pyahocorasick": r"import ahocorasick|ahocorasick\.Automaton", "own_aho": r"class\s+AhoCorasick|buildFailure|failure\s*link|goto\s*\[",
    "ssrf_guard": r"is_private|is_loopback|is_link_local|isPrivate|ipaddress\.ip_|private.?ip|169\.254|127\.0\.0\.0/8|192\.168",
    "shell_true": r"shell\s*=\s*True|os\.system\(|execSync\(|exec\(\s*[`'\"]|shell:\s*true",
    "subprocess": r"subprocess\.|child_process|spawn\(",
    "unsafe_html": r"dangerouslySetInnerHTML|innerHTML\s*=",
    "eval": r"\beval\(|new Function\(",
    "robots": r"robots", "rate_limit": r"rate.?limit|per_host|crawl_delay|politeness|delay",
    "pause_resume": r"\bpause|\bresume", "frontier_queue": r"frontier|crawl_queue|queue",
    "playwright": r"playwright", "httpx_pd": r"httpx", "dnsx": r"dnsx", "katana": r"katana", "trafilatura": r"trafilatura",
    "rtl": r"dir=[\"']rtl|direction:\s*rtl", "lang_fa": r"lang=[\"']fa",
    "remote_font_or_cdn": r"next/font/google|fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|unpkg\.com|cdnjs\.cloudflare",
    "foreign_dns_literal": r"\b8\.8\.8\.8\b|\b1\.1\.1\.1\b|\b9\.9\.9\.9\b",
    "stub_words": r"TODO|FIXME|placeholder|not implemented|NotImplemented|simulat|dummy|Math\.random\(|random\.(random|choice)\(",
    "check_history": r"check_history|checkHistory", "user_overrides": r"user_overrides|userOverrides|overrides",
    "mark_working": r"manual.?working|mark.?working|forced", "wrong_tag": r"wrong.?tag", "never_return": r"deleted|tombstone",
    "www_variant": r"www\.", "captcha": r"captcha", "login_detect": r"login|password",
}
INSTALL_NET = re.compile(r"\b(curl|wget|apt(-get)?\s+install|npm\s+(i|install|ci)\b|pip3?\s+install(?!.*--no-index)|git\s+clone|playwright\s+install|npx\s)", re.I)


def is_vendored(rel):
    parts = rel.split(os.sep)
    return any(p in VENDORED for p in parts[:-1])


def scan(root):
    out = {"vendored": {}, "patterns": {}, "files": {"code": 0, "loc": 0, "test_loc": 0}, "tables": [], "data_files": [],
           "install_network": [], "licenses": [], "tests": []}
    compiled = {k: re.compile(v, re.I if k not in ("norm_yeh_kaf", "norm_zwnj") else 0) for k, v in PATTERNS.items()}
    tables = set()
    for base, dirs, files in os.walk(root):
        rel_base = os.path.relpath(base, root)
        for d in list(dirs):
            if d in VENDORED:
                full = os.path.join(base, d)
                size = n = so = 0
                for b2, _, f2 in os.walk(full):
                    for f in f2:
                        n += 1
                        so += f.endswith(".so") or ".so." in f
                        try:
                            size += os.path.getsize(os.path.join(b2, f))
                        except OSError:
                            pass
                out["vendored"][os.path.join(rel_base, d)] = {"mb": round(size / 1e6, 1), "files": n, "native_so": so,
                                                               "dist_info": len([x for x in os.listdir(full) if x.endswith(".dist-info")])}
                dirs.remove(d)
        for f in files:
            path = os.path.join(base, f)
            rel = os.path.relpath(path, root)
            low = f.lower()
            if low.startswith(("license", "copying", "notice")):
                out["licenses"].append(rel)
            in_data = any(p in DATA_DIRS for p in rel.split(os.sep)[:-1]) or "dictionar" in low or "seed" in low
            if in_data and not f.endswith(CODE_EXT):
                size = os.path.getsize(path)
                lines = None
                if size < 40e6 and f.endswith((".txt", ".tsv", ".csv", ".json", ".yaml", ".yml")):
                    try:
                        with open(path, "rb") as fh:
                            lines = sum(1 for _ in fh)
                    except OSError:
                        pass
                if size > 20000 or "dictionar" in low:
                    out["data_files"].append({"path": rel, "kb": round(size / 1000), "lines": lines})
            if not f.endswith(CODE_EXT) or f in ("eslint.config.mjs", "postcss.config.mjs"):
                continue
            try:
                text = open(path, encoding="utf-8", errors="replace").read()
            except OSError:
                continue
            lines = text.splitlines()
            is_test = bool(TEST_HINT.search(rel))
            out["files"]["code"] += 1
            out["files"]["test_loc" if is_test else "loc"] += len(lines)
            if is_test:
                out["tests"].append(f"{rel}:{len(lines)}")
            for m in re.finditer(r"CREATE\s+(?:VIRTUAL\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[\"`]?([A-Za-z_]+)|pgTable\(\s*[\"']([A-Za-z_]+)", text):
                tables.add(m.group(1) or m.group(2))
            if f.endswith(".sh") and re.search(r"install|bundle|setup|fetch|start|pack", low):
                for i, line in enumerate(lines, 1):
                    if INSTALL_NET.search(line) and not line.strip().startswith("#"):
                        out["install_network"].append(f"{rel}:{i}: {line.strip()[:110]}")
            if is_test:
                continue
            for key, rx in compiled.items():
                for i, line in enumerate(lines, 1):
                    if rx.search(line):
                        e = out["patterns"].setdefault(key, {"n": 0, "first": []})
                        e["n"] += 1
                        if len(e["first"]) < 3:
                            e["first"].append(f"{rel}:{i}")
    out["tables"] = sorted(tables)
    out["data_files"] = sorted(out["data_files"], key=lambda d: -d["kb"])[:14]
    out["install_network"] = out["install_network"][:12]
    return out


def main():
    search, dest = sys.argv[1:3]
    res = {d: scan(os.path.join(search, d)) for d in sorted(os.listdir(search)) if os.path.isdir(os.path.join(search, d))}
    json.dump(res, open(dest, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    for name, r in res.items():
        p = r["patterns"]
        g = lambda k: (f"{p[k]['n']}@{p[k]['first'][0]}" if k in p else "0")  # noqa: E731
        print(f"=== {name} | loc={r['files']['loc']} test_loc={r['files']['test_loc']} | licenses={r['licenses'][:2]}")
        print("  vendored:", {k: f"{v['mb']}MB/{v['files']}f/so={v['native_so']}" for k, v in r["vendored"].items()})
        print("  tables:", ",".join(r["tables"])[:300])
        for grp in (("fts5", "tsvector", "bm25", "check_history", "user_overrides", "never_return"),
                    ("filter_subnet", "filter_iframe", "captcha", "force_or_trial_mode", "foreign_dns_literal"),
                    ("bertina", "aparat", "bale", "robots", "pause_resume", "playwright", "katana", "dnsx"),
                    ("pyahocorasick", "own_aho", "automaton_persist", "norm_yeh_kaf", "norm_zwnj"),
                    ("ssrf_guard", "shell_true", "unsafe_html", "eval", "remote_font_or_cdn", "stub_words", "rtl", "lang_fa")):
            print("  " + " | ".join(f"{k}={g(k)}" for k in grp))
        print("  data:", "; ".join(f"{d['path']}({d['kb']}kB,{d['lines']}l)" for d in r["data_files"][:7])[:420])
        print("  install_net:", "; ".join(r["install_network"][:5])[:420])
        print("  tests:", " ".join(r["tests"])[:260])


if __name__ == "__main__":
    main()

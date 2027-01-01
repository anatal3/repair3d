#!/usr/bin/env python3
"""Static facts per implementation (READ-level evidence): counts of patterns in first-party source only."""
import json, os, re, sys
ROOT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/work/search"
SKIP = ("/node_modules/", "/vendor/", "/var/", "/site-packages/", "/.next/", "/__pycache__/", "/pylibs/", "/browsers/", "/wheels/")
CODE = (".py", ".ts", ".tsx", ".sh", ".mjs", ".sql")
PAT = {
 "bertina": r"bertina", "aparat_bale_code": r"aparat|\bbale\b|بله|آپارات", "filter_range": r"10\.10\.34", "iframe_check": r"iframe",
 "foreign_probe_google_cf": r"google\.com/generate_204|gstatic\.com/generate_204|connectivitycheck|cloudflare\.com/cdn-cgi|['\"]1\.1\.1\.1['\"]|['\"]8\.8\.8\.8['\"]",
 "shell_true_or_system": r"shell\s*=\s*True|os\.system\(|execSync\(|child_process\"\)\.exec\(|\beval\(", "dangerous_html": r"dangerouslySetInnerHTML",
 "ssrf_ip_checks": r"is_private|is_loopback|isPrivate|ipaddress\.ip_|is_global|BlockList|private.?ip", "robots": r"robots", "rate_limit": r"rate_limit|per_host|host_delay|crawl.?delay|politeness|DOWNLOAD_DELAY",
 "rtl": r"dir=[\"']rtl|direction:\s*rtl", "lang_fa": r"lang=[\"']fa", "google_fonts": r"next/font/google|fonts\.googleapis|fonts\.gstatic",
 "fts5": r"fts5", "pg_fulltext": r"tsvector|to_tsvector|pg_trgm|ilike", "ahocorasick": r"ahocorasick", "automaton_persist": r"\.save\(|ahocorasick\.load|automaton.*(dump|pickle|save)",
 "katana": r"katana", "httpx_bin": r"httpx", "dnsx": r"dnsx", "playwright": r"playwright|chromium", "trafilatura": r"trafilatura", "scrapy": r"scrapy",
 "zwnj_norm": r"u200c|\\u200C|‌", "arabic_yeh_kaf": r"ي|ك|u064a|u0643", "pause_resume": r"pause|resume", "check_history": r"check_history|checkHistory", "user_overrides": r"user_overrides|userOverrides",
 "update_check_off": r"-duc|disable-update-check|DISABLE_UPDATE|NEXT_TELEMETRY_DISABLED|PLAYWRIGHT_SKIP",
}
out = {}
for impl in sorted(os.listdir(ROOT)):
    base = os.path.join(ROOT, impl)
    if not os.path.isdir(base): continue
    rec = {k: 0 for k in PAT}; rec["files"] = {}; loc = {"py": 0, "ts": 0, "sh": 0, "test_loc": 0}; big = []; lic = []
    for dp, dn, fn in os.walk(base):
        p = dp.replace(os.sep, "/") + "/"
        if any(s in p for s in SKIP): dn[:] = []; continue
        for f in fn:
            full = os.path.join(dp, f); rel = os.path.relpath(full, base)
            if f.upper().startswith(("LICENSE", "COPYING", "NOTICE")): lic.append(rel)
            try: size = os.path.getsize(full)
            except OSError: continue
            if f.endswith((".txt", ".tsv", ".json", ".yaml", ".yml", ".csv", ".gz", ".md")) and size > 40_000:
                try: n = sum(1 for _ in open(full, "rb"))
                except Exception: n = -1
                big.append((rel, n, size // 1024))
            if not f.endswith(CODE) or size > 600_000: continue
            try: text = open(full, encoding="utf-8", errors="replace").read()
            except Exception: continue
            n = text.count("\n")
            is_test = bool(re.search(r"test|mock|acceptance|fake_", rel.lower()))
            if f.endswith(".py"): loc["py"] += n
            elif f.endswith((".ts", ".tsx")): loc["ts"] += n
            elif f.endswith(".sh"): loc["sh"] += n
            if is_test: loc["test_loc"] += n
            for k, rx in PAT.items():
                c = len(re.findall(rx, text, re.I))
                if c:
                    rec[k] += c
                    rec["files"].setdefault(k, [])
                    if len(rec["files"][k]) < 4: rec["files"][k].append(f"{rel}({c})")
    rec["loc"] = loc; rec["data_files"] = sorted(big, key=lambda x: -x[2])[:8]; rec["license_files"] = lic[:5]
    out[impl] = rec
json.dump(out, open(sys.argv[2] if len(sys.argv) > 2 else "static_scan.json", "w"), ensure_ascii=False, indent=1)
keys = ["bertina", "aparat_bale_code", "filter_range", "iframe_check", "foreign_probe_google_cf", "shell_true_or_system", "dangerous_html", "ssrf_ip_checks", "robots", "rate_limit", "rtl", "lang_fa", "google_fonts", "fts5", "pg_fulltext", "ahocorasick", "automaton_persist", "katana", "httpx_bin", "dnsx", "playwright", "trafilatura", "scrapy", "check_history", "user_overrides", "update_check_off"]
print("columns:", " ".join(f"{i}={k}" for i, k in enumerate(keys)))
for impl, r in out.items():
    print(impl[2:].ljust(26), " ".join(str(r[k]).rjust(3) for k in keys), "| loc", r["loc"], "| lic", len(r["license_files"]))

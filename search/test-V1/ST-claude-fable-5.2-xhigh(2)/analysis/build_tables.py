#!/usr/bin/env python3
"""Single source of truth for the scores. Writes components.json and fills the placeholders of REPORT.md
(<!--SCORES-->, <!--MATRIX-->, <!--EGRESS-->, <!--BEST-->) from this file and testkit/results/SUMMARY.json.

Evidence levels:  V = VERIFIED (ran in the shared test kit)   R = READ (code inspected / static scan)   C = CLAIMED (README only)
"""
import json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
COMP = {"A": "verification engine", "B": "filtering + shutdown detection", "C": "deep crawler, queue, resume", "D": "Bertina adapter",
        "E": "link/directory extraction, initial DB, sources", "F": "tagging, dictionary, Persian normalization", "G": "schema, FTS5, overrides",
        "H": "search and ranking", "I": "UI (Persian, RTL)", "J": "offline bundle + installer", "K": "Aparat + Bale", "L": "safety", "M": "tests + code quality"}
ORDER = ["S-claude-opus-5.6-max(3)", "S-claude-opus-5.6-max", "S-claude-fable-5.2-high", "S-claude-opus-5.6-max(2)", "S-claude-opus-5.6-xhigh",
         "S-claude-opus-5.6-max(4)", "S-claude-fable-5.2-max", "S-gemini-4-carbon-high", "S-claude-fable-5.1-max", "S-muse-ember-max",
         "S-claude-opus-5.6", "S-claude-sonnet-5.6-high", "S-inkling-2-small", "S-gemini-3.8-flash-high", "S-mistral-5-flash-max"]
STACK = {"S-claude-opus-5.6-max(3)": "Python daemon (HTTP+token) · SQLite FTS5 · dnsx/httpx · own asyncio crawler", "S-claude-opus-5.6-max": "Python daemon (HTTP) · SQLite FTS5 · Scrapy",
         "S-claude-fable-5.2-high": "Python worker · SQLite shared with UI · Scrapy", "S-claude-opus-5.6-max(2)": "near-copy of fable-5.2-high (72% identical files)",
         "S-claude-opus-5.6-xhigh": "Python daemon (HTTP) · SQLite FTS5 · httpx library", "S-claude-opus-5.6-max(4)": "Python daemon (Unix socket) · SQLite FTS5 · dnsx",
         "S-claude-fable-5.2-max": "Python CLI per request · SQLite FTS5", "S-gemini-4-carbon-high": "Python CLI per request · SQLite FTS5",
         "S-claude-fable-5.1-max": "TypeScript only · PostgreSQL", "S-muse-ember-max": "TypeScript only · PostgreSQL", "S-claude-opus-5.6": "TypeScript only · PostgreSQL",
         "S-claude-sonnet-5.6-high": "near-copy of opus-5.6 (75% identical files)", "S-inkling-2-small": "TypeScript only · PostgreSQL",
         "S-gemini-3.8-flash-high": "Python CLI per request · SQLite FTS5", "S-mistral-5-flash-max": "Python CLI (60% same paths as fable-5.2-max)"}
# score, evidence level per component
S = {
 "S-claude-opus-5.6-max(3)": dict(A=(5, "V"), B=(4.5, "V"), C=(4.5, "V"), D=(4.5, "V"), E=(3, "R"), F=(3, "V"), G=(4.5, "V"), H=(4.5, "V"), I=(4, "R"), J=(3.5, "R"), K=(0, "R"), L=(4.5, "R"), M=(4, "R")),
 "S-claude-opus-5.6-max":    dict(A=(5, "V"), B=(4.5, "V"), C=(4.5, "V"), D=(3, "R"), E=(3.5, "R"), F=(4, "V"), G=(4, "V"), H=(4, "V"), I=(3.5, "R"), J=(3.5, "R"), K=(0.5, "R"), L=(4, "R"), M=(4.5, "R")),
 "S-claude-fable-5.2-high":  dict(A=(5, "V"), B=(4.5, "V"), C=(4.5, "V"), D=(4, "V"), E=(3, "R"), F=(3.5, "V"), G=(4.5, "V"), H=(4, "V"), I=(3.5, "R"), J=(3, "R"), K=(0, "R"), L=(3.5, "R"), M=(4, "R")),
 "S-claude-opus-5.6-max(2)": dict(A=(5, "V"), B=(4.5, "V"), C=(4.5, "V"), D=(4, "V"), E=(3, "R"), F=(3.5, "V"), G=(4.5, "V"), H=(4, "V"), I=(3.5, "R"), J=(3, "R"), K=(0, "R"), L=(4, "R"), M=(4, "R")),
 "S-claude-opus-5.6-xhigh":  dict(A=(4.5, "V"), B=(4, "V"), C=(3.5, "V"), D=(3.5, "R"), E=(5, "V"), F=(4.5, "V"), G=(4, "V"), H=(3.5, "V"), I=(3, "R"), J=(4, "V"), K=(0.5, "R"), L=(3.5, "R"), M=(4, "R")),
 "S-claude-opus-5.6-max(4)": dict(A=(4.5, "V"), B=(4.5, "V"), C=(4, "V"), D=(4, "V"), E=(3, "R"), F=(2, "V"), G=(4.5, "V"), H=(3, "V"), I=(4, "R"), J=(4, "R"), K=(0, "R"), L=(4.5, "R"), M=(4, "R")),
 "S-claude-fable-5.2-max":   dict(A=(4.5, "V"), B=(4, "V"), C=(3, "V"), D=(3, "R"), E=(3.5, "R"), F=(2.5, "V"), G=(4, "V"), H=(3, "V"), I=(2.5, "R"), J=(3, "R"), K=(0, "R"), L=(3.5, "R"), M=(3, "R")),
 "S-gemini-4-carbon-high":   dict(A=(4, "V"), B=(4, "V"), C=(3.5, "V"), D=(3.5, "V"), E=(4, "V"), F=(3, "V"), G=(3.5, "V"), H=(4, "V"), I=(3, "R"), J=(2.5, "R"), K=(0.5, "R"), L=(3, "R"), M=(3, "R")),
 "S-claude-fable-5.1-max":   dict(A=(4.5, "V"), B=(3, "V"), C=(4, "V"), D=(3.5, "V"), E=(3.5, "R"), F=(2, "V"), G=(2, "V"), H=(3.5, "V"), I=(3, "R"), J=(1, "R"), K=(0, "R"), L=(2.5, "R"), M=(3, "V")),
 "S-muse-ember-max":         dict(A=(4.5, "V"), B=(2, "V"), C=(4, "V"), D=(2.5, "R"), E=(2.5, "R"), F=(2.5, "V"), G=(2, "V"), H=(4, "V"), I=(3.5, "R"), J=(0, "R"), K=(0.5, "R"), L=(2, "R"), M=(3, "V")),
 "S-claude-opus-5.6":        dict(A=(3, "V"), B=(3, "V"), C=(4, "V"), D=(3.5, "V"), E=(2.5, "R"), F=(2, "V"), G=(2, "V"), H=(3.5, "V"), I=(3, "R"), J=(2, "R"), K=(0, "R"), L=(2, "R"), M=(3, "V")),
 "S-claude-sonnet-5.6-high": dict(A=(3, "V"), B=(3, "V"), C=(4, "V"), D=(3.5, "V"), E=(2.5, "R"), F=(2, "V"), G=(2, "V"), H=(3.5, "V"), I=(3, "R"), J=(2, "R"), K=(0, "R"), L=(2, "R"), M=(3, "V")),
 "S-inkling-2-small":        dict(A=(2, "V"), B=(2.5, "V"), C=(3.5, "V"), D=(2.5, "R"), E=(3, "R"), F=(2, "V"), G=(1.5, "V"), H=(3, "V"), I=(3.5, "R"), J=(0, "R"), K=(0.5, "R"), L=(2, "R"), M=(2.5, "V")),
 "S-gemini-3.8-flash-high":  dict(A=(1.5, "V"), B=(1.5, "V"), C=(1, "V"), D=(2, "R"), E=(1.5, "R"), F=(1.5, "V"), G=(3, "V"), H=(1, "V"), I=(2.5, "R"), J=(0, "R"), K=(0.5, "R"), L=(1.5, "R"), M=(1.5, "V")),
 "S-mistral-5-flash-max":    dict(A=(3.5, "V"), B=(3, "V"), C=(2, "V"), D=(1.5, "R"), E=(2.5, "R"), F=(2.5, "V"), G=(3.5, "V"), H=(1.5, "V"), I=(2.5, "R"), J=(2, "R"), K=(0.5, "R"), L=(3, "R"), M=(2, "V")),
}
RUNS = {  # does it run from the repository as-is?  (VERIFIED)
 "S-claude-opus-5.6-max(3)": "بله، با dnsx/httpx (بدون آن‌ها T1–T3 رد می‌شود)؛ واژه‌نامه ساخته‌نشده",
 "S-claude-opus-5.6-max": "خیر از مخزن خام: dictionary/seed ساخته نشده + نیاز به SQLite ≥ 3.43؛ پس از تأمین، بله",
 "S-claude-fable-5.2-high": "خیر از مخزن خام: seed.db.gz و dictionary.tsv.gz و فونت‌ها نیستند؛ پس از تأمین، بله (موتور + رابط)",
 "S-claude-opus-5.6-max(2)": "مثل fable-5.2-high",
 "S-claude-opus-5.6-xhigh": "بله، از مخزن خام (پایگاه ۱۳۶٬۶۲۳ سایتی را خودش می‌سازد)",
 "S-claude-opus-5.6-max(4)": "بله ولی بدون dnsx هیچ سایتی بررسی نمی‌شود؛ واژه‌نامه ساخته‌نشده",
 "S-claude-fable-5.2-max": "بله",
 "S-gemini-4-carbon-high": "بله",
 "S-claude-fable-5.1-max": "بله (نیازمند PostgreSQL)",
 "S-muse-ember-max": "بله (نیازمند PostgreSQL)",
 "S-claude-opus-5.6": "بله (نیازمند PostgreSQL)",
 "S-claude-sonnet-5.6-high": "بله (نیازمند PostgreSQL)",
 "S-inkling-2-small": "بله (نیازمند PostgreSQL)",
 "S-gemini-3.8-flash-high": "بله، ولی خزش عمیق کار نمی‌کند",
 "S-mistral-5-flash-max": "بله، فقط پس از تنظیم دستی دروازه و **بدون** باینری‌های PD؛ با dnsx/httpx روی هر بررسی می‌شکند (۱/۱۷)",
}
LICENSE = "none stated anywhere in the repository (no LICENSE file in the repo root or in any implementation folder) — ask the owner before redistribution"
DEP_LIC = "upstream licences as published, NOT re-checked in this session: httpx/dnsx/katana MIT · pyahocorasick BSD-3 · trafilatura Apache-2.0 · courlan Apache-2.0 · Protego BSD-3 · lxml BSD-3 · dnspython ISC · Scrapy BSD-3 · Playwright Apache-2.0 · selectolax MIT"
P = []
def part(pid, folder, paths, comp, deps, diff, ev, evidence):
    P.append({"id": pid, "source_folder": "search/" + folder, "paths": paths, "component": comp + " — " + COMP[comp], "score": S[folder][comp][0],
              "dependencies": deps, "license": LICENSE, "dependency_licenses": DEP_LIC, "extraction_difficulty": diff, "evidence_level": ev, "evidence": evidence})
B3, PE, RZ, XH, R4, F51 = "S-claude-opus-5.6-max(3)", "S-claude-opus-5.6-max", "S-claude-fable-5.2-high", "S-claude-opus-5.6-xhigh", "S-claude-opus-5.6-max(4)", "S-claude-fable-5.1-max"
part("verify-b3", B3, ["engine/rozaneh/verify.py", "engine/rozaneh/classify.py", "engine/rozaneh/tools.py", "engine/rozaneh/browser.py"], "A", ["dnsx", "httpx (binary)", "dnspython", "playwright (optional)"], "base (no extraction)", "VERIFIED",
     "T1–T6c all PASS with the pinned binaries (testkit/results/S-claude-opus-5.6-max(3).json); without them T1–T3 fail (…no-pd-binaries.json). verify.py:101 quick(), :123 long(), :179 render(), :202 _check_assets(), :304 check_now().")
part("verify-peyda", PE, ["engine/peyda/verify.py", "engine/peyda/classify.py", "engine/peyda/resolver.py"], "A", ["dnsx/httpx", "dnspython"], "needs adapter (different db layer)", "VERIFIED", "T1–T6c all PASS (results/S-claude-opus-5.6-max.json).")
part("verify-roozaneh", RZ, ["engine/roozaneh/verify.py", "engine/roozaneh/classify.py", "engine/roozaneh/resolver.py"], "A", ["dnsx/httpx", "dnspython", "cryptography"], "needs adapter", "VERIFIED",
     "T1–T6c all PASS. verify.py:140 _quality() (slow/incomplete/bad-certificate marks), :157 _certificate(), :206 quick() 'Failures are NOT verdicts'. classify.py:30-52 structural vs. word markers, OONI block hosts.")
part("guard-b3", B3, ["engine/rozaneh/guard.py", "engine/rozaneh/egress.py", "engine/config/guard_anchors.json", "engine/config/blocked_hosts.txt", "engine/config/resolvers.json"], "B", ["dnspython"], "base (no extraction)", "VERIFIED",
     "Shutdown recognised in the rig; T5a/T5b PASS; packet log: 18 domestic resolvers, 9 fixed-IP non-Google anchors on :443, no Google/CDN/foreign-DNS name or address (results/SUMMARY.json).")
part("guard-roozaneh", RZ, ["engine/roozaneh/guard.py", "engine/roozaneh/gateway.py", "engine/roozaneh/netinfo.py", "engine/roozaneh/foreign-services.txt", "engine/seed/ir-cidr.txt"], "B", ["cryptography"], "needs adapter", "VERIFIED",
     "guard.py:24 NO_CHECK_TIME (wrong laptop clock), :69 _intercepts() (detects a captive/intercepting network), :99 confirm(since). One leak seen: DNS lookup of fonts.googleapis.com while checking a page's assets.")
part("crawler-b3", B3, ["engine/rozaneh/crawl.py", "engine/rozaneh/extract.py", "engine/rozaneh/urls.py", "engine/rozaneh/indexer.py"], "C", ["trafilatura", "courlan", "Protego", "lxml"], "base (no extraction)", "VERIFIED",
     "T7 exact URL in 55.7 s, T8 zero new requests, T9 pause/resume PASS, 7 loop-trap pages. Own asyncio crawler (677 lines) — katana is not used for the crawl.")
part("crawler-peyda", PE, ["engine/peyda/spider.py", "engine/peyda/jobs.py", "engine/peyda/extract.py"], "C", ["Scrapy", "scrapy-playwright", "Twisted"], "tightly coupled (Scrapy process + its db layer)", "VERIFIED",
     "T7 in 23.1 s, T9 PASS, only 1 loop-trap page fetched (best). jobs.py:107 replaces PYTHONPATH for the spider subprocess (packages must be in site-packages).")
part("section-anchor", RZ, ["engine/roozaneh/spider.py", "engine/roozaneh/extract.py (pick of heading ids)"], "C", ["Scrapy"], "needs adapter (port the idea: nearest heading id → url#id)", "VERIFIED",
     "hits row returned http://deep.mocksite.ir/mirror/pypi/simple/pkg-17/#wheels — exact page AND section.")
part("bertina-b3", B3, ["engine/rozaneh/crawl.py (Bertina seeding)", "engine/rozaneh/urls.py:130"], "D", [], "base (no extraction)", "VERIFIED", "3 HTTPS requests reached the mock Bertina and its results were crawled. Real Bertina markup not tested by anyone.")
part("initial-db-data", XH, ["offline_bundle/initial/*", "engine/build_db.py", "offline_bundle/dictionary.tsv"], "E", [], "needs adapter (write rows into the base schema)", "VERIFIED",
     "First start built 136,623 sites from 7 sources (iran-hosted-domains 86,078 · +chocolate4u 40,981 · IrWatch 9,496 · Mirava 63 · awesome-iran 3 · chabokan 1 · 9craft 1) — daemon log of the run.")
part("seed-builder", PE, ["engine/tools/build_seed.py", "engine/data/snapshots/*.tsv", "engine/data/core.tsv"], "E", [], "standalone", "READ", "Builder and snapshots exist; output files are not committed, so the engine does not start from the raw repo.")
part("dictionary-data", XH, ["offline_bundle/dictionary.tsv (232,811 lines)", "engine/build_dictionary.py", "engine/tagger.py"], "F", ["pyahocorasick"], "needs adapter (column format)", "VERIFIED",
     "Tags produced for crawled pages and Wrong-tag survived re-check (T10c PASS). Only implementation that ships a large dictionary in the repo.")
part("tagger-peyda", PE, ["engine/peyda/tagger.py", "engine/peyda/text.py", "engine/tools/build_dictionary.py"], "F", ["pyahocorasick"], "standalone (69 lines)", "VERIFIED",
     "tagger.py:26-38 automaton saved to disk keyed by dictionary checksum; :43-58 title×5 / path×4 / headings×2 weighting. T10c and T11 PASS with a small dictionary.")
part("persian-normalise", RZ, ["engine/roozaneh/text.py", "engine/roozaneh/chars.json", "src/lib/text.ts"], "F", [], "standalone", "VERIFIED", "T11 PASS; one character table shared by Python and TypeScript; 'کتاب خانه' also finds 'کتابخانه' (src/lib/text.ts:26-28).")
part("schema-b3", B3, ["engine/rozaneh/db.py", "engine/rozaneh/indexer.py", "engine/rozaneh/server.py:101-138"], "G", ["SQLite ≥ 3.35 with FTS5"], "base (no extraction)", "VERIFIED", "T10a/T10b PASS, T10c not testable (no dictionary shipped). Works on the sandbox's SQLite 3.40.")
part("search-b3", B3, ["engine/rozaneh/search.py", "engine/rozaneh/fa.py"], "H", [], "base (no extraction)", "VERIFIED", "T8 PASS with zero new requests, T11 PASS (all four spellings).")
part("ui-b3", B3, ["src/components/*.tsx", "src/lib/engine-route.ts", "src/lib/engine-process.ts", "src/app/api/engine/**"], "I", ["Next.js 16", "@fontsource-variable/vazirmatn (local)"], "base (no extraction)", "READ", "Type-checks (tsc exit 0). Not looked at in a browser: no visual verification for any implementation.")
part("ui-sources-view", R4, ["src/components/sources-view.tsx", "src/components/progress.tsx"], "I", ["Next.js 16"], "needs adapter (different API shape)", "READ", "Separate sources page and live progress component; tsc exit 0.")
part("bundle-r4", R4, ["bundle/fetch-runtime.sh", "bundle/build-bundle.sh", "bundle/install.sh", "engine/rozaneh/wheels.py"], "J", ["python-build-standalone", "node", "chrome-headless-shell"], "needs adapter (paths)", "READ",
     "fetch-runtime.sh:12-21 every download pinned by SHA-256; install.sh has no network command; wheels.py unpacks bundled wheels without pip. Not executed (would download ≈300 MB).")
part("apparmor+deathsig", B3, ["bundle/apparmor-rozaneh", "bundle/install.sh", "engine/rozaneh/__main__.py:20-22"], "L", [], "base (no extraction)", "READ", "AppArmor profile for the engine; engine dies with its parent (PR_SET_PDEATHSIG); API token compared with hmac.compare_digest (server.py).")
part("unix-socket-api", R4, ["engine/rozaneh/api.py:281-327"], "L", [], "needs adapter", "VERIFIED", "API on a 0600 Unix socket, no TCP port at all; the kit drove every test through it.")
part("rehearsal+audit", PE, ["scripts/rehearsal.sh", "scripts/audit-connections.sh", "engine/tests/fake_iran.py", "engine/tests/lab.py"], "M", [], "standalone", "READ", "Dress-rehearsal and connection-audit scripts; not executed.")
part("ts-verify-fallback", F51, ["src/lib/verify/checker.ts", "src/lib/verify/classify.ts", "src/lib/net/http.ts"], "A", ["Node 22", "PostgreSQL (must be removed)"], "tightly coupled (Drizzle/PostgreSQL sink)", "VERIFIED", "16/17 in the kit. Listed for ideas only: wrong storage, and its guard connects to 1.1.1.1 / 9.9.9.9 / 208.67.222.222 on :443.")

def fmt(x):
    return str(int(x)) if float(x).is_integer() else str(x)

def main():
    json.dump({"generated_by": "analysis/build_tables.py", "evidence_levels": {"VERIFIED": "ran in analysis/testkit", "READ": "code inspected only", "CLAIMED": "README only"},
               "license_note": LICENSE, "components": P,
               "scores": {k: {c: {"score": v[0], "evidence": {"V": "VERIFIED", "R": "READ", "C": "CLAIMED"}[v[1]]} for c, v in S[k].items()} for k in ORDER}},
              open(os.path.join(HERE, "components.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    summ = json.load(open(os.path.join(HERE, "testkit", "results", "SUMMARY.json"), encoding="utf-8"))
    rows = ["| پیاده‌سازی | " + " | ".join(COMP) + " | جمع وزنی* | آزمون مشترک | اجرا می‌شود؟ |", "|" + "---|" * (len(COMP) + 4)]
    W = dict(A=3, B=2, C=2, D=1, E=1, F=1, G=1.5, H=1, I=1, J=1, K=0.5, L=1.5, M=1)
    for k in ORDER:
        tot = sum(S[k][c][0] * W[c] for c in COMP) / sum(W.values())
        r = summ.get(k, {})
        rows.append(f"| {k} | " + " | ".join(fmt(S[k][c][0]) + ("" if S[k][c][1] == "V" else "ʳ") for c in COMP) + f" | {tot:.2f} | {r.get('pass', '–')}/17 | {RUNS[k]} |")
    scores_md = "\n".join(rows) + "\n\nʳ = فقط READ (کد خوانده شد، اجرا نشد). بدون علامت = VERIFIED. *وزن‌ها: A×3، B×2، C×2، G×1.5، L×1.5، K×0.5، بقیه ×1.\n"
    best = ["| مؤلفه | بهترین منبع | نفر دوم |", "|---|---|---|"]
    for c in COMP:
        rk = sorted(ORDER, key=lambda k: (-S[k][c][0], ORDER.index(k)))
        best.append(f"| {c} — {COMP[c]} | {rk[0]} ({fmt(S[rk[0]][c][0])}) | {rk[1]} ({fmt(S[rk[1]][c][0])}) |")
    eg = ["| پیاده‌سازی | DNSهای پرسیده‌شده | نام Google/Cloudflare/CDN | پرس‌وجوی DNS خارجی (:53) | تماس با IP سرویس DNS خارجی | نام‌های خارجی دیگر | لنگرهای خارجی (IP ثابت) | برتینا: DNS / HTTP رسیده |", "|---|---|---|---|---|---|---|---|"]
    for k in ORDER:
        r = summ.get(k, {})
        if not r.get("ran"):
            eg.append(f"| {k} | اجرا تمام نشد | | | | | | |"); continue
        other = [n for n in r["foreign_names_resolved"] if n not in r["google_cloudflare_cdn_names"]]
        eg.append(f"| {k} | {len(r['dns_resolvers_used'])} | {', '.join(r['google_cloudflare_cdn_names']) or '—'} | {', '.join(r['foreign_dns_resolvers_queried']) or '—'} | {', '.join(r['foreign_dns_provider_ip_contacted']) or '—'} | {', '.join(other[:5]) or '—'}{' …' if len(other) > 5 else ''} | {len(r['foreign_anchor_ips_probed'])} | {r['bertina_dns_queries']} / {r['bertina_http_requests_served']} |")
    matrix = open(os.path.join(HERE, "testkit", "results", "SUMMARY.md"), encoding="utf-8").read()
    p = os.path.join(HERE, "REPORT.md")
    if os.path.exists(p):
        t = open(p, encoding="utf-8").read()
        for tag, body in (("SCORES", scores_md), ("MATRIX", matrix), ("EGRESS", "\n".join(eg) + "\n"), ("BEST", "\n".join(best) + "\n")):
            t = re.sub(rf"<!--{tag}-->.*?<!--/{tag}-->", lambda m: f"<!--{tag}-->\n{body}\n<!--/{tag}-->", t, flags=re.S)
        open(p, "w", encoding="utf-8").write(t)
    print(scores_md)

if __name__ == "__main__":
    main()

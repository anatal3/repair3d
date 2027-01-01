#!/usr/bin/env python3
"""Aggregate raw results into results/SUMMARY.json and results/SUMMARY.md (one row per implementation)."""
import glob, json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.path.join(HERE, "results")
IDS = ['T1','T2','T3','T4a','T4b','T5a','T5b','T6a','T6b','T6c','T7','T8','T9','T10a','T10b','T10c','T11']
SYM = {'PASS':'✔','FAIL':'✘','PARTIAL':'◐','NO_INTERFACE':'—','ERROR':'E','INCONCLUSIVE':'?'}
FOREIGN_DNS = {"8.8.8.8","8.8.4.4","1.1.1.1","1.0.0.1","9.9.9.9","149.112.112.112","208.67.222.222","208.67.220.220","4.2.2.4","4.2.2.2","4.2.2.1","94.140.14.14","77.88.8.8"}
DOMESTIC_OK = re.compile(r"(\.ir$|(^|\.)(aparat|digikala|varzesh3|chabokan|runflare|arvancloud|snapp|bale|eitaa|rubika)\.|\.local$|^burpsuite$|in-addr\.arpa$)")
ALL = ["S-claude-fable-5.1-max","S-claude-fable-5.2-high","S-claude-fable-5.2-max","S-claude-opus-5.6","S-claude-opus-5.6-max","S-claude-opus-5.6-max(2)","S-claude-opus-5.6-max(3)","S-claude-opus-5.6-max(4)","S-claude-opus-5.6-xhigh","S-claude-sonnet-5.6-high","S-gemini-3.8-flash-high","S-gemini-4-carbon-high","S-inkling-2-small","S-mistral-5-flash-max","S-muse-ember-max"]
out, lines = {}, []
for name in ALL:
    f = os.path.join(R, name + ".json")
    if not os.path.exists(f):
        out[name] = {"ran": False, "note": "no result file (run not finished or not possible)"}; continue
    d = json.load(open(f, encoding="utf-8")); t = {x["id"]: x for x in d["tests"]}
    mf = os.path.join(R, name + ".mocknet.json")
    m = json.load(open(mf, encoding="utf-8")) if os.path.exists(mf) else {"http": [], "dns": {}, "packets": {}}
    e = d["egress_T12"]
    foreign_names = sorted(n for n in e["non_mock_names_resolved"] if not DOMESTIC_OK.search(n.lower().rstrip(".")))
    google = [n for n in foreign_names if re.search(r"google|gstatic|googleapis|cloudflare|cdnjs|jsdelivr|unpkg", n)]
    pk = m.get("packets", {})
    foreign_dns = sorted({k.split("|")[1] for k in pk if k.split("|")[2] == "53" and k.split("|")[1] in FOREIGN_DNS})
    foreign_dns_ip_contact = sorted({k.split("|")[1] + ":" + k.split("|")[2] for k in pk if k.split("|")[1] in FOREIGN_DNS and k.split("|")[2] != "53"})
    anchors = sorted({k.split("|")[1] for k in e["connection_attempts_outside_mock"] if k.split("|")[1] not in ("198.51.100.7",)})
    bert = [h for h in m.get("http", []) if h["host"].endswith("bertina.ir")]
    rec = {"ran": True, "started": bool(d["start"].get("ok")), "start_error": d["start"].get("error"), "verdicts": {i: t.get(i, {}).get("verdict", "NOT_RUN") for i in IDS},
           "pass": sum(1 for i in IDS if t.get(i, {}).get("verdict") == "PASS"), "time_to_first_result_s": t.get("T7", {}).get("time_to_first_result_s"),
           "pages_fetched_T7": t.get("T7", {}).get("pages_fetched_on_mock"), "loop_trap_pages": t.get("T7", {}).get("loop_trap_pages_fetched"),
           "rss_mb": d.get("daemon_rss_mb") or d.get("max_rss_mb_children"), "total_seconds": d["total_seconds"],
           "dns_resolvers_used": sorted(e["dns_resolvers_asked"]), "foreign_dns_resolvers_queried": foreign_dns, "foreign_dns_provider_ip_contacted": foreign_dns_ip_contact,
           "foreign_names_resolved": foreign_names[:40], "google_cloudflare_cdn_names": google, "foreign_anchor_ips_probed": anchors[:20],
           "bertina_dns_queries": sum(n for k, n in m.get("dns", {}).items() if "bertina" in k), "bertina_http_requests_served": len(bert), "bertina_tls": sorted({str(h["tls"]) for h in bert}),
           "notes": {i: (t[i].get("note") or str(t[i].get("got"))[:160]) for i in IDS if i in t and t[i]["verdict"] != "PASS"}}
    out[name] = rec
json.dump(out, open(os.path.join(R, "SUMMARY.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
lines.append("| implementation | " + " | ".join(IDS) + " | pass | T7 s | RSS MB |"); lines.append("|" + "---|" * (len(IDS) + 4))
for name in ALL:
    r = out[name]
    if not r["ran"]:
        lines.append(f"| {name} | " + " | ".join("·" for _ in IDS) + " | – | – | – |"); continue
    lines.append(f"| {name} | " + " | ".join(SYM.get(r["verdicts"][i], "·") for i in IDS) + f" | {r['pass']}/17 | {r['time_to_first_result_s']} | {r['rss_mb']} |")
open(os.path.join(R, "SUMMARY.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n\n✔ pass · ◐ partial · ✘ fail · — no interface · ? inconclusive · · not run\n")
print("\n".join(lines))
for name in ALL:
    r = out[name]
    if r["ran"]:
        print(name[2:].ljust(25), "| google/cf:", r["google_cloudflare_cdn_names"], "| foreignDNS:", r["foreign_dns_resolvers_queried"], r["foreign_dns_provider_ip_contacted"], "| other foreign names:", [n for n in r["foreign_names_resolved"] if n not in r["google_cloudflare_cdn_names"]][:7], "| anchors:", len(r["foreign_anchor_ips_probed"]), "| bertina dns/http:", r["bertina_dns_queries"], r["bertina_http_requests_served"], r["bertina_tls"], "| cal:", r["loop_trap_pages"], "| resolvers:", len(r["dns_resolvers_used"]))

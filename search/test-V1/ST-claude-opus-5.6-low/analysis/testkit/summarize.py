#!/usr/bin/env python3
"""summarize.py RESULTS IR_CIDR -- turns raw results into matrix.json / matrix.md.
Re-judges two things the runner cannot: whether a contacted address is Iranian, and
'no verdict yet' (still in the patient queue), which is not a false "dead"."""
import glob, ipaddress, json, sys
R, CIDR = sys.argv[1:3]
nets = [ipaddress.ip_network(x.strip()) for x in open(CIDR) if x.strip() and x[0] != "#" and ":" not in x]
ir = lambda ip: ipaddress.ip_address(ip).is_private or any(ipaddress.ip_address(ip) in n for n in nets)
BAD = ("8.8.", "1.1.1.1", "1.0.0.1", "9.9.9.9", "208.67.")
out = {}
for f in sorted(glob.glob(R + "/*.json")):
    d = json.load(open(f))
    if "tests" not in d or f.count(".") > 1: continue
    row = {}
    import re
    told = dict(m.groups() for e in d.get("events", []) if (m := re.search(r' add (\S+) 200 .*?"status": "(\w+)"', e)))   # verdict given in the answer to "add"
    for s, st in told.items():
        t = d["tests"].get("verify:" + s)
        if t and t.get("got") == "no-verdict" and st != "unverified": t["got"] = st; t["pass"] = st in t["want"].split("|")
    for k, v in d["tests"].items(): row[k] = "pass" if v["pass"] else ("pending" if v.get("got") == "no-verdict" else "FAIL " + str(v.get("got", "")))
    if "foreign" in d: contacts = d["foreign"]
    else:   # interrupted run: use the sniffer's own log
        try: contacts = sorted({(r["dst"], r["port"], r["proto"], r["dns"]) for r in map(json.loads, open(f"{R}/logs/{d['name']}.foreign.jsonl")) if r["t"] >= d["app_start"] and r["dst"] != "5.160.99.99" and not r["dst"].startswith("10.10.34.")})
        except OSError: contacts = []
    ext = [x for x in contacts if not ir(x[0])]
    dns = sorted({x[0] for x in ext if x[1] == 53}); bad = sorted({x[0] for x in ext if x[0].startswith(BAD)})
    names = d.get("foreign_names_asked", [])
    google = [n for n in names if "google" in n or "cloudflare" in n]
    row["egress:no_google_or_foreign_dns"] = "pass" if not (dns or bad or google) else "FAIL " + ",".join(dns + bad + google)[:90]
    for only in ("persian", "extra"):      # focused retests on a fresh database win
        try: again = json.load(open(f"{R}/{d['name']}.{only}.json"))["tests"]
        except OSError: continue
        for k, v in again.items():
            if k != "starts": row[k] = "pass (retest)" if v["pass"] else "FAIL " + str(v.get("got", ""))
    if not d["tests"].get("deep:pytorch", {}).get("pass"): row["again:local"] = "n/a"
    try: row["gate: internet up, nothing stored"] = "pass" if not json.load(open(f"{R}/gate/{d['name']}.json"))["stored"] else "FAIL stored"
    except OSError: pass
    out[d["name"]] = {"tests": row, "start_s": d.get("start_seconds"), "ram_peak_mb": d.get("ram_peak_mb"), "verify_s": d.get("verify_seconds"), "pytorch_s": d["tests"].get("deep:pytorch", {}).get("seconds"),
                      "foreign_contacts": sorted({f"{x[0]}:{x[1]}/{x[2]}" for x in ext}), "foreign_names": names}
json.dump(out, open(R + "/matrix.json", "w"), ensure_ascii=False, indent=1)
keys = list(dict.fromkeys(k for v in out.values() for k in v["tests"])); ns = list(out)
md = "| test | " + " | ".join(ns) + " |\n|" + "---|" * (len(ns) + 1) + "\n"
for k in keys: md += f"| {k} | " + " | ".join(out[n]["tests"].get(k, "-") for n in ns) + " |\n"
for k in ("start_s", "ram_peak_mb", "verify_s", "pytorch_s"): md += f"| {k} | " + " | ".join(str(out[n][k]) for n in ns) + " |\n"
open(R + "/matrix.md", "w").write(md); print(md)

#!/usr/bin/env python3
"""Inject generated tables into ../REPORT.md, fill the kit column of ../scores.json, rewrite ../PROGRESS.md.
Idempotent: can be re-run whenever results/*.json change (run summarize.py first)."""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
summary = json.load(open(os.path.join(HERE, "results", "summary.json"), encoding="utf-8"))
scores = json.load(open(os.path.join(ROOT, "scores.json"), encoding="utf-8"))
N = 15


def verdict(name, test):
    return (summary.get(name, {}).get("verdicts") or {}).get(test, "NOT_RUN")


for im in scores["implementations"]:
    r = summary.get(im["short"], {})
    im["kit"] = f"{r.get('pass', 0)}/{N}" if r.get("ran") and r.get("starts") else "–"
    if im["short"] in ("opus-5.6-max", "fable-5.2-high", "opus-5.6-max(2)"):   # filled from whatever finished in time
        t07, t08, t09 = (verdict(im["short"], t) for t in ("T07_deep_pytorch_4_links", "T08_second_search_local", "T09_pause_resume"))
        im["scores"]["C"] = None if t07 == "NOT_RUN" else (4 if (t07, t09) == ("PASS", "PASS") else 3 if t07 == "PASS" else 2)
        im["scores"]["H"] = None if t07 == "NOT_RUN" else (4 if (t07, t08) == ("PASS", "PASS") else 2)
        if im["short"] != "opus-5.6-max" and t07 == "NOT_RUN":
            im["scores"]["C"] = im["scores"]["H"] = None
json.dump(scores, open(os.path.join(ROOT, "scores.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

keys = list(scores["components"])
score_table = ["| پیاده‌سازی | " + " | ".join(keys) + " | اجرا می‌شود؟ | کیت |", "|---|" + "---|" * len(keys) + "---|---|"]
for im in scores["implementations"]:
    cells = ["–" if im["scores"].get(k) is None else str(im["scores"][k]) for k in keys]
    score_table.append(f"| `{im['short']}` | " + " | ".join(cells) + f" | {im['runs']} | {im['kit']} |")
kit_table = [l for l in open(os.path.join(HERE, "results", "SUMMARY.md"), encoding="utf-8").read().splitlines() if l.startswith("|")]
kit_table = [re.sub(r"^\| ([^|]+?) \|", lambda m: f"| `{m.group(1)}` |" if m.group(1) != "implementation" else "| پیاده‌سازی |", l) for l in kit_table]

path = os.path.join(ROOT, "REPORT.md")
text = open(path, encoding="utf-8").read()
for tag, rows in (("SCORE_TABLE", score_table), ("KIT_TABLE", kit_table)):
    block = f"<!--{tag}_START-->\n" + "\n".join(rows) + f"\n<!--{tag}_END-->"
    if f"@@{tag}@@" in text:
        text = text.replace(f"@@{tag}@@", block)
    else:
        text = re.sub(rf"<!--{tag}_START-->.*?<!--{tag}_END-->", lambda m: block, text, flags=re.S)
open(path, "w", encoding="utf-8").write(text)

READ = {"opus-5.6-max(3)": "API, guard, verify outline, tools, config", "opus-5.6-max(4)": "API, netstate, wheels, verify/classify outline, engine.ts",
        "opus-5.6-max": "server, config, netgate outline, seed, tagger head", "opus-5.6-xhigh": "daemon, gate, store.override, crawler outline",
        "fable-5.2-high": "gateway/guard outline, engine.ts, db/index.ts, API routes, tagger head", "opus-5.6-max(2)": "diff against fable-5.2-high only",
        "fable-5.1-max": "API routes, connectivity probe", "opus-5.6": "API routes, guard head", "sonnet-5.6-high": "diff against opus-5.6 only",
        "fable-5.2-max": "CLI parser, route mapping, crawl_start", "mistral-5-flash-max": "CLI parser, ensure_shutdown",
        "gemini-4-carbon-high": "cli.py actions, shutdown_guard head", "gemini-3.8-flash-high": "cli.py, crawler seeds, db overrides",
        "inkling-2-small": "API routes", "muse-ember-max": "API routes (sites, search)"}
lines = ["# PROGRESS (resume file)", "",
         "Spec: the prompt text pasted in the task message (`fable-prompt.md` was NOT in the repo and not attached).",
         "Source: https://github.com/anatal3/repair3d @ fcbb80b, folder `search/` (15 subfolders). Work copies under /tmp (sandbox, uid 1001, no root, no secrets).",
         "Phase status: analysis finished within the time budget; see REPORT.md section 0 for what could not be completed.", "",
         "| # | folder | inventory + static scan | code read (targeted, never line-by-line) | shared kit | started in kit |", "|---|---|---|---|---|---|"]
for i, im in enumerate(scores["implementations"], 1):
    r = summary.get(im["short"], {})
    lines.append(f"| {i} | {im['folder']} | done | {READ.get(im['short'], 'static scan only')} | {im['kit']} | {'yes' if r.get('starts') else 'no'} |")
open(os.path.join(ROOT, "PROGRESS.md"), "w", encoding="utf-8").write("\n".join(lines) + "\n")
print("finalized:", {im["short"]: im["kit"] for im in scores["implementations"]})

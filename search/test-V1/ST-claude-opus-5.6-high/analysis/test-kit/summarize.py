"""raw/*.json -> summary.json. pass / fail / partial (undecided inside the time window, or only part of the test) / none (not run, or invalid)."""
import json, os, re
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = HERE + "/../raw/"
FOLDERS = {"F51": "S-claude-fable-5.1-max", "F52H": "S-claude-fable-5.2-high", "F52M": "S-claude-fable-5.2-max", "O56": "S-claude-opus-5.6", "O56M1": "S-claude-opus-5.6-max",
           "O56M2": "S-claude-opus-5.6-max(2)", "O56M3": "S-claude-opus-5.6-max(3)", "O56M4": "S-claude-opus-5.6-max(4)", "O56X": "S-claude-opus-5.6-xhigh", "S56H": "S-claude-sonnet-5.6-high",
           "G38": "S-gemini-3.8-flash-high", "G4C": "S-gemini-4-carbon-high", "INK": "S-inkling-2-small", "MIS": "S-mistral-5-flash-max", "MUS": "S-muse-ember-max"}
COMP = [("A", "راستی‌آزمایی"), ("B", "فیلتر و خاموشی"), ("C", "خزنده و ادامه"), ("D", "برتینا"), ("E", "منابع و پایگاه اولیه"), ("F", "برچسب و فارسی"), ("G", "پایگاه‌داده"),
        ("H", "جست‌وجو"), ("I", "رابط کاربری"), ("J", "بسته‌ی آفلاین"), ("K", "آپارات و بله"), ("L", "ایمنی"), ("M", "آزمون و کد")]
#            A    B    C    D    E    F    G    H    I    J    K  L    M
SCORES = {
    "F52H":  [4.5, 5,   5,   4,   5,   4,   5,   4.5, 4,   4.5, 0, 5,   5],
    "O56M1": [3.5, 5,   3,   3,   4.5, 4,   4,   4,   4,   4.5, 0, 4.5, 4.5],
    "O56M4": [4,   5,   5,   4,   4.5, 4.5, 5,   4.5, 4,   4,   0, 4,   4.5],
    "O56M2": [4,   5,   4.5, 3.5, 4,   4,   4.5, 4.5, 4,   4,   0, 4.5, 4.5],
    "O56M3": [4,   5,   3,   3,   4,   4.5, 4.5, 4,   4,   4,   0, 4.5, 4.5],
    "O56X":  [5,   4.5, 2.5, 3,   3,   4,   4,   4,   3,   3.5, 0, 4,   4],
    "O56":   [4.5, 4,   3,   3.5, 4,   3.5, 3.5, 3.5, 3,   3.5, 0, 4,   4],
    "S56H":  [3,   3.5, 3,   3.5, 4,   3.5, 3.5, 3.5, 3,   3.5, 0, 4,   3.5],
    "F52M":  [3,   4,   2.5, 3,   3,   3,   3.5, 3,   3,   2.5, 0, 4,   3.5],
    "F51":   [3,   2.5, 4,   3.5, 3.5, 2,   3,   3.5, 3,   2,   0, 1,   2.5],
    "G4C":   [2.5, 3.5, 2.5, 2.5, 3,   3,   3,   3,   3,   2,   0, 2.5, 2.5],
    "MUS":   [1.5, 1.5, 1,   1.5, 3,   2,   3,   2,   3,   0,   0, 1.5, 2],
    "INK":   [1,   2.5, 1.5, 2.5, 2,   2,   3,   2.5, 3,   0.5, 0, 1.5, 2],
    "MIS":   [1,   0.5, 1,   1.5, 2,   2,   2.5, 1.5, 2.5, 1.5, 0, 2.5, 1.5],
    "G38":   [1.5, 0,   0.5, 1,   2,   1.5, 2,   2,   2.5, 0,   0, 1,   1],
}
TESTS = [("healthy", "سالم"), ("slow", "بسیار کند"), ("broken", "فایل خراب"), ("captcha", "کپچا و ۴۰۳"), ("filter", "فیلتر با ۲۰۰"), ("dead", "خاموش"), ("tricky", "سالم ولی گمراه‌کننده"),
         ("deep", "pytorch در عمق ۴"), ("again", "جست‌وجوی دوباره"), ("resume", "مکث و ادامه"), ("overrides", "حذف، برچسب، تأیید دستی"), ("persian", "فارسی"), ("noleak", "بدون تماس ممنوع"), ("intl", "قفل با اینترنت وصل")]
INVALID = {"F52M": "main run: 174 OOM kills under a 1.1 GB cap", "G4C": "166 OOM kills under a 1.1 GB cap", "MIS": "its own gate never opened, so nothing could be recorded"}
INTL = {"F52H": "pass", "O56M4": "pass", "O56M3": "pass", "O56M1": "pass", "F52M": "pass", "G4C": "pass", "G38": "fail"}
TRICKY = ("vorood.ir", "maghale.ir", "nimfiltr.ir", "kotah.ir", "khata200.ir", "nimeh.ir", "jsonly.ir", "gavahi.ir", "larzan.ir", "faghatwww.ir")


def load(name):
    try:
        return json.load(open(RAW + name + ".json"))
    except (OSError, ValueError):
        return None


def site_status(tests, name):
    return (tests.get("verify:" + name, {}).get("got") or {}).get("status", "missing")


def judge(k):
    R, out = load(k), {t: "none" for t, _ in TESTS}
    out["intl"] = INTL.get(k, "none")
    mini = load(k + ".mini")
    if R is None:
        return out, None, None
    T = dict(R["tests"])
    for n, t in ((mini or {}).get("tests") or {}).items():      # second look replaces what a kit fault had blurred
        if n.startswith("verify:") or n in ("pause", "pause-resume"):
            T[n] = t
    if k in INVALID and not (mini and k == "F52M"):
        return out, None, None
    if k == "F52M":
        T = mini["tests"]
    open_ = ("unverified", "missing", "checking")

    def group(names, flag=None):
        got = [site_status(T, n) for n in names if "verify:" + n in T]
        if not got:
            return "none"
        wrong = [n for n in names if "verify:" + n in T and not T["verify:" + n]["pass"] and site_status(T, n) not in open_ and n != "khata200.ir"]
        undecided = [n for n in names if "verify:" + n in T and site_status(T, n) in open_]
        return "fail" if wrong else "partial" if undecided else "pass"
    out.update(healthy=group(["salem.ir"]), slow=group(["kond.ir", "chekeh.ir"]), broken=group(["naghes.ir"]), captcha=group(["kapcha.ir", "mamnoo.ir", "khata.ir"]),
               filter=group(["filtr.ir", "dnsfiltr.ir"]), dead=group(["khamoosh.ir", "marde.ir"]), tricky=group(TRICKY))
    p = lambda n: "pass" if T.get(n, {}).get("pass") else "fail" if n in T else "none"
    out["deep"], out["again"], out["persian"] = p("deep:pytorch-4-links"), p("search-again-local"), p("persian-variants")
    if out["deep"] == "fail":                     # nothing was found, so there was nothing to answer from
        out["again"] = "none"
        if not any(T.get("persian-variants", {}).get("variants", {}).values()):
            out["persian"] = "none"
    if k == "F51":
        out["persian"] = "partial"
        out["filter"] = "partial"                 # filtr.ir was read from the nimfiltr.ir row (kit fault, fixed later); dnsfiltr.ir was right
    out["resume"] = "pass" if p("pause-resume") == "pass" and p("pause") == "pass" else "partial" if p("pause") == "pass" else p("pause-resume")
    o = [p("override:" + x) for x in ("mark-working", "wrong-tag", "delete")]
    if k in ("F51", "MUS", "G38", "INK"):         # no tag on the page, or (INK) the kit sent the wrong field
        o[1] = "none"
    if k == "O56M1":                              # "unknown" on live sites while 29 of its processes were being OOM-killed: slow, not proven wrong
        out.update({n: "partial" for n in ("slow", "tricky") if out[n] == "fail"})
    if k == "O56X":                               # the kit sent the wrong action names for two of three
        o[0] = o[1] = "none"
    out["overrides"] = "fail" if "fail" in o else "pass" if set(o) == {"pass"} else "partial" if "pass" in o else "none"
    t = T.get("no-foreign-requests") or R["tests"].get("no-foreign-requests")
    if t:                                          # npmjs = the kit's own npx step; 172.29.* = a private resolver; TLS probes to 1.1.1.1:443 are shown as partial
        dns = [x for x in t["foreignDNS"] if not x["to"].startswith("172.29.")]
        web = [x for x in t["googleOrCdn"] if "npmjs" not in x["name"]]
        probes = [x for x in web if x["to"] in ("1.1.1.1:443", "9.9.9.9:443", "1.0.0.1:443", "8.8.8.8:443", "8.8.4.4:443", "1.1.1.1:80")]
        out["noleak"] = "fail" if dns or len(web) > len(probes) else "partial" if probes else "pass"
    return out, R["peak_ram"].get("cgroup_peak_mb_incl_kit_and_pg"), R.get("first_result_s")


rows = []
for k, s in sorted(SCORES.items(), key=lambda item: -sum(item[1])):
    tests, ram, first = judge(k)
    rows.append({"id": k, "folder": FOLDERS[k], "runs": INVALID.get(k, ""), "scores": dict(zip((c for c, _ in COMP), s)), "tests": tests, "ramMb": ram, "firstResultS": first})
json.dump({"base": "F52H", "components": [{"key": a, "title": b} for a, b in COMP], "tests": [{"key": a, "title": b} for a, b in TESTS], "implementations": rows},
          open(HERE + "/../summary.json", "w"), ensure_ascii=False, indent=1)
MARK = {"pass": "قبول", "fail": "**رد**", "partial": "ناقص", "none": "—"}
short = lambda r: r["folder"].replace("S-", "", 1)
print("| پیاده‌سازی | " + " | ".join(a for a, _ in COMP) + " | جمع |\n|---|" + "---|" * (len(COMP) + 1))
for r in rows:
    print(f"| `{short(r)}` | " + " | ".join(f"{v:g}" for v in r["scores"].values()) + f" | {sum(r['scores'].values()):g} |")
print("\n| پیاده‌سازی | " + " | ".join(b for _, b in TESTS) + " |\n|---|" + "---|" * len(TESTS))
for r in rows:
    print(f"| `{short(r)}` | " + " | ".join(MARK[r["tests"][t]] for t, _ in TESTS) + " |")

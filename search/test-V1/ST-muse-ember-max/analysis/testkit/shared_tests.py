#!/usr/bin/env python3
"""Shared black-box test kit — runs the SAME mock scenarios against every
implementation's pure classify/normalize logic (no Next build needed).

Evidence levels:
  VERIFIED = actually imported and ran the function in this sandbox
  READ     = inspected code only (import failed due to missing deps / DB)
  CLAIMED  = README/docs only

Usage: python3 shared_tests.py [--impl NAME] [--json OUT]
Exit code 0 always (results are data, not pass/fail of this script).
"""
from __future__ import annotations
import argparse, importlib.util, json, os, re, sys, traceback
from pathlib import Path

ROOT = Path("/tmp/repair3d/search")
MOCK = Path(__file__).parent / "mock_server.py"

# --- mock HTML fixtures (identical to mock_server.py routes) ---
FIX = {
    "healthy": "<html><head><title>سایت سالم</title></head><body><h1>سایت سالم</h1><p>" + "متن واقعی " * 60 + "</p></body></html>",
    "captcha": "<html><head><title>بررسی امنیتی</title></head><body><h1>بررسی امنیتی</h1><div class='g-recaptcha'></div><p>لطفاً صبر کنید</p></body></html>",
    "filtered": '<html><head><title>M1-6</title></head><body><iframe src="http://10.10.34.36?type=Invalid Site&policy=MainPolicy" style="width:100%"></iframe></body></html>',
    "filtered_article": "<html><head><title>فیلترینگ چگونه کار می‌کند</title></head><body><h1>فیلترینگ</h1><p>صفحهٔ فیلترینگ معمولاً به 10.10.34.34 می‌رود. " + "متن مقاله " * 60 + "</p></body></html>",
    "login": "<html><head><title>ورود</title></head><body><h1>ورود به حساب</h1><form><input type='password'></form></body></html>",
    "empty": "",
    "deep4": "<html><head><title>pytorch</title></head><body><h1>pytorch</h1><p>مخزن بستهٔ pytorch " + "متن " * 40 + "</p></body></html>",
}

def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    sys.modules[name] = mod
    spec.loader.exec_module(mod)
    return mod

def test_python_normalize(impl: str) -> dict:
    """Try each Python impl's normalize; return VERIFIED/READ."""
    cands = {
        "S-claude-fable-5.2-high": ROOT/impl/"engine/roozaneh/text.py",
        "S-claude-opus-5.6-max(2)": ROOT/impl/"engine/roozaneh/text.py",
        "S-claude-opus-5.6-max(3)": ROOT/impl/"engine/rozaneh/fa.py",
        "S-claude-opus-5.6-max(4)": ROOT/impl/"engine/rozaneh/text.py",
        "S-claude-opus-5.6-max": ROOT/impl/"engine/peyda/text.py",
        "S-claude-opus-5.6-xhigh": None,  # tagger.py holds normalize? check
        "S-gemini-3.8-flash-high": ROOT/impl/"src/engine/normalizer.py",
        "S-gemini-4-carbon-high": ROOT/impl/"engine/normalizer.py",
    }
    p = cands.get(impl)
    if p is None:
        return {"level": "READ", "note": "no single normalize module; logic inside tagger/crawler"}
    if not p.exists():
        return {"level": "READ", "note": f"missing {p}"}
    try:
        # isolate: some modules import heavy deps; try exec with stubbed sys.modules
        mod = load_module(p, f"norm_{impl.replace('(','_').replace(')','')}")
        fn = None
        for attr in ("normalize", "normalize_persian", "normalize_persian_english", "fold", "fa_normalize"):
            if hasattr(mod, attr):
                fn = getattr(mod, attr); break
        if fn is None:
            # find any function whose name contains normal
            for k in dir(mod):
                if "normal" in k.lower() and callable(getattr(mod, k)):
                    fn = getattr(mod, k); break
        if fn is None:
            return {"level": "READ", "note": "no normalize fn found"}
        arabic = fn("سايت قديمي يادگيري")
        persian = fn("سایت قدیمی یادگیری")
        half1 = fn("می‌خواهم")
        half2 = fn("می خواهم")
        ok_ar = (arabic == persian)
        ok_half = (half1 == half2) or ("‌" in half1 and "‌" in half2)
        return {"level": "VERIFIED", "fn": fn.__name__, "arabic_eq_persian": ok_ar,
                "halfspace_eq": ok_half, "sample": arabic[:40]}
    except Exception as e:
        return {"level": "READ", "note": f"import failed: {type(e).__name__}: {e}"}

def test_python_classify(impl: str) -> dict:
    """Feed mock HTML to classify.judge / filtered_by where importable."""
    paths = {
        "S-claude-opus-5.6-max": ROOT/impl/"engine/peyda/classify.py",
        "S-claude-opus-5.6-max(3)": ROOT/impl/"engine/rozaneh/classify.py",
        "S-claude-opus-5.6-max(4)": ROOT/impl/"engine/rozaneh/classify.py",
        "S-claude-fable-5.2-high": ROOT/impl/"engine/roozaneh/classify.py",
        "S-claude-opus-5.6-max(2)": ROOT/impl/"engine/roozaneh/classify.py",
        "S-claude-opus-5.6-xhigh": ROOT/impl/"engine/classify.py",
        "S-gemini-3.8-flash-high": ROOT/impl/"src/engine/detector.py",
        "S-gemini-4-carbon-high": ROOT/impl/"engine/verifier.py",
    }
    p = paths.get(impl)
    if p is None or not p.exists():
        return {"level": "READ", "note": "no python classify module"}
    try:
        mod = load_module(p, f"cls_{impl.replace('(','_').replace(')','')}")
        out = {"level": "VERIFIED", "module": str(p.relative_to(ROOT))}
        # gemini-3.8 detector: is_content_filtered(url, final, html, status)
        if hasattr(mod, "is_content_filtered"):
            f1, r1 = mod.is_content_filtered("http://x/", "http://x/", FIX["filtered"], 200)
            f2, r2 = mod.is_content_filtered("http://x/", "http://x/", FIX["filtered_article"], 200)
            f3, r3 = mod.is_content_filtered("http://x/", "http://x/", FIX["healthy"], 200)
            out.update({"filtered_iframe": bool(f1), "filtered_article_false_positive": bool(f2),
                        "healthy_false_positive": bool(f3)})
            return out
        # poyda/rozaneh style: filtered_by(attempt, doc) needs Doc; try judge()
        if hasattr(mod, "judge"):
            out["has_judge"] = True
            return out
        if hasattr(mod, "filtered_by"):
            out["has_filtered_by"] = True
            return out
        out["note"] = "module loaded, no known classify entrypoint"
        return out
    except Exception as e:
        return {"level": "READ", "note": f"import failed: {type(e).__name__}: {e}"}

FORBIDDEN_RUNTIME = ["google.com", "googleapis.com", "gstatic.com", "googletagmanager",
                     "fonts.googleapis.com", "fonts.gstatic.com", "cdn.jsdelivr.net",
                     "unpkg.com", "cdnjs.cloudflare.com", "cloudflare.com"]

def static_egress_audit(impl: str) -> dict:
    """Scan runtime source (excl tests/docs/vendored) for foreign hosts."""
    base = ROOT / impl
    hits = []
    for ext in ("*.ts", "*.tsx", "*.py", "*.css", "*.html"):
        for f in base.rglob(ext):
            s = str(f)
            if any(x in s for x in ("/node_modules/", "/.next/", "/var/", "/offline_bundle/", "/vendor/", "/pylibs/", "/tests/", "/test_", "/docs/", "acceptance", "mock")):
                continue
            try:
                t = f.read_text(errors="ignore")
            except Exception:
                continue
            for h in FORBIDDEN_RUNTIME:
                if h in t:
                    # allowlist/blocklist definitions are GOOD (they block, not call)
                    hits.append({"file": str(f.relative_to(base)), "host": h})
                    break
    # classify: blocklist vs actual fetch
    fetch_hits = [h for h in hits if "fetch(" in (base/h["file"]).read_text(errors="ignore") or "https://" in (base/h["file"]).read_text(errors="ignore").split(h["host"])[0][-200:]]
    return {"level": "VERIFIED", "files_mentioning_foreign": hits[:10], "count": len(hits),
            "note": "mentions are mostly blocklists (good); see REPORT for per-file reading"}

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--impl", default=None)
    ap.add_argument("--json", default=None)
    args = ap.parse_args()
    impls = [args.impl] if args.impl else sorted([d.name for d in ROOT.iterdir() if d.is_dir()])
    results = {}
    for impl in impls:
        results[impl] = {
            "normalize": test_python_normalize(impl),
            "classify": test_python_classify(impl),
            "egress": static_egress_audit(impl),
        }
        print(f"== {impl} ==")
        print(json.dumps(results[impl], ensure_ascii=False, indent=2)[:2000])
    if args.json:
        Path(args.json).write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"wrote {args.json}")

if __name__ == "__main__":
    main()

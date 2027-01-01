#!/usr/bin/env bash
# prepare.sh WORKDIR -- supplies what the GitHub upload lost (every binary file) to the COPIES in run/.
# Same runtime for everybody: Python venv, httpx 1.13.1, dnsx 1.3.1, katana 1.9.0, one Chromium.
# Seeds and dictionaries are replaced with a tiny neutral one, so this tests engines, not data.
set -e; W=$1; cd "$W"; RT=$W/rt/runtime; CHROME=$(ls -d "$W"/rt/browsers/chromium_headless_shell-*)
rm -rf "$RT"; mkdir -p "$RT/python/bin"; ln -s "$W/rt/binp" "$RT/bin"; ln -s "$W/rt/browsers" "$RT/browsers"; ln -s "$CHROME" "$RT/chromium"
printf '#!/bin/sh\nexec %s/rt/venv/bin/python "$@"\n' "$W" > "$RT/python/bin/python3"; chmod +x "$RT/python/bin/python3"
SHELL_BIN=$(find "$CHROME" -name 'chrome-headless-shell' -type f | head -1)
V=$(find run/*/node_modules/vazirmatn -name 'Vazirmatn*wght*.woff2' 2>/dev/null | head -1)
L=$(find run/*/node_modules/@fontsource/lalezar -name '*arabic-400-normal.woff2' 2>/dev/null | head -1)
[ -d run/f52high ] && for s in f52high o56max2; do mkdir -p run/$s/src/app/fonts; cp "$V" run/$s/src/app/fonts/vazirmatn.woff2; cp "$L" run/$s/src/app/fonts/lalezar.woff2; done
mkdir -p run/o56max/src/fonts run/o56max4/src/app/fonts run/o56xhigh/src/app/fonts
cp "$V" run/o56max/src/fonts/Vazirmatn.woff2; cp "$L" run/o56max/src/fonts/Lalezar.woff2; cp "$V" run/o56max4/src/app/fonts/Vazirmatn.woff2
for n in $(grep -rhoE '"\./fonts/[^"]+\.woff2"' run/o56xhigh/src/app/*.tsx | tr -d '"'); do cp "$V" "run/o56xhigh/src/app/$n"; done
"$W/rt/venv/bin/python" - <<'P'
import gzip, sqlite3, time, pathlib
R = pathlib.Path("run"); gz = lambda p, t: (p.parent.mkdir(parents=True, exist_ok=True), p.write_bytes(gzip.compress(t.encode())))
WORDS = "فوتبال اقتصاد دانشگاه کتاب فناوری آموزش پژوهش خبر پایتون pytorch python linux فروشگاه".split()
S = ["iran.chabokan.net", "radio.9craft.ir"]
for s in ("f52high", "o56max2"):
    gz(R/s/"engine/seed/dictionary.tsv.gz", "".join(f"{w}\ttopic\t2.0\n" for w in WORDS))
    p = R/s/"engine/seed/seed.tmp"; p.unlink(missing_ok=True); db = sqlite3.connect(p)
    db.executescript((R/s/"engine/roozaneh/schema.sql").read_text("utf-8")); now = int(time.time()*1000)
    db.execute("INSERT INTO meta VALUES ('kind','real'),('schema','1')")
    db.executemany("INSERT INTO sources(url,kind,title,added_at) VALUES(?,?,?,?)", [("https://search.bertina.ir/search?q={query}", "bertina", "b", now), ("https://iran.chabokan.net/", "directory", "c", now)])
    db.executemany("INSERT INTO sites(host,source,priority,added_at) VALUES(?,'seed',10,?)", [(h, now) for h in S])
    db.commit(); db.close(); (R/s/"engine/seed/seed.db.gz").write_bytes(gzip.compress(p.read_bytes())); p.unlink()
gz(R/"o56max/engine/data/dictionary.tsv.gz", "".join(f"{w}\t{w}\ttopic\t2.0\n" for w in WORDS))
gz(R/"o56max/engine/data/seed.tsv.gz", "".join(f"{h}\thttps://{h}/\tseed\t10\t{h}\t\t\n" for h in S)); gz(R/"o56max/engine/data/entries.tsv.gz", "")
gz(R/"o56max3/engine/seed/dictionary.tsv.gz", "".join(f"{w}\t{w}\ttopic\t2.0\n" for w in WORDS))
gz(R/"o56max3/engine/seed/sites.tsv.gz", "".join(f"https://{h}/\t{h}\t\t\tseed\t10\n" for h in S))
gz(R/"o56max4/data/dictionary/terms.tsv.gz", "")
gz(R/"o56max4/data/seed/seed.tsv.gz", "".join(f"https://{h}/\tseed\t10\t\t\n" for h in S))
for s in ("o56", "son56"): gz(R/s/"data/seed.tsv.gz", "".join(f"{h}\thttps://{h}/\tseed\t10\t\n" for h in S))
P
for s in f52max mis; do rm -rf run/$s/var/python; mkdir -p run/$s/offline_bundle; rm -rf run/$s/offline_bundle/bin run/$s/offline_bundle/browsers; ln -s "$W/rt/binp" run/$s/offline_bundle/bin; ln -s "$W/rt/browsers" run/$s/offline_bundle/browsers; done
rm -rf run/g4/offline_bundle/pylibs; ln -sfn "$W/rt/binp" run/g4/offline_bundle/bin
ln -sfn "$W/rt/binp" run/o56xhigh/offline_bundle/bin; rm -rf run/o56xhigh/offline_bundle/browser
mkdir -p run/o56xhigh/offline_bundle/browser/chromium_headless_shell-1169; ln -s "$(dirname "$SHELL_BIN")" run/o56xhigh/offline_bundle/browser/chromium_headless_shell-1169/chrome-linux
ln -sfn "$(basename "$SHELL_BIN")" "$(dirname "$SHELL_BIN")/headless_shell"
for s in o56 son56; do rm -rf run/$s/vendor; mkdir -p run/$s/vendor; ln -s "$W/rt/binp" run/$s/vendor/bin; ln -s "$W/rt/browsers" run/$s/vendor/browsers; done
mkdir -p run/f51max/tools; for t in httpx dnsx katana; do ln -sfn "$W/rt/binp/$t" run/f51max/tools/$t; done
ln -sfn "$RT" run/o56max4/.runtime
echo prepared

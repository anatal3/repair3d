#!/usr/bin/env bash
# Downloads the CC0 MakeHuman data that tools/bake_heads.mjs turns into public/film/heads/head.{json,bin}.
#   bash tools/fetch_makehuman.sh /tmp/mhd && node tools/bake_heads.mjs /tmp/mhd public/film/heads
# Source: https://github.com/makehumancommunity/makehuman (assets: CC0, see its LICENSE.md, section C)
set -euo pipefail
OUT="${1:-/tmp/mhd}"
B="https://raw.githubusercontent.com/makehumancommunity/makehuman/master/makehuman/data"
mkdir -p "$OUT/targets/macrodetails" "$OUT/targets/expr"
curl -fsSL -o "$OUT/base_mh.obj" "$B/3dobjs/base.obj"
curl -fsSL -o "$OUT/weights_mh.mhw" "$B/rigs/default_weights.mhw"
curl -fsSL -o "$OUT/mods_mh.json" "$B/modifiers/modeling_modifiers.json"

# every face/neck modifier target listed in MakeHuman's own modifier table
python3 - "$OUT" <<'PY'
import json, sys
out = sys.argv[1]
names = set()
for g in json.load(open(out + '/mods_mh.json')):
    if g['group'] not in ('head', 'forehead', 'eyebrows', 'neck', 'eyes', 'nose', 'mouth', 'ears', 'chin', 'cheek'):
        continue
    for m in g['modifiers']:
        t = m.get('target')
        if not t:
            continue
        ends = [e for e in (m.get('min'), m.get('max')) if e]
        for n in ([f"{t}-{e}" for e in ends] if ends else [t]):
            names.add(f"{g['group']}/{n}")
open(out + '/targets.txt', 'w').write('\n'.join(sorted(names)) + '\n')
PY
xargs -P 16 -I{} sh -c 'mkdir -p "'"$OUT"'/targets/$(dirname {})"; curl -fsSL -o "'"$OUT"'/targets/{}.target" "'"$B"'/targets/{}.target"' < "$OUT/targets.txt"

# age / sex macros
for g in male female; do for a in baby child young old; do
  curl -fsSL -o "$OUT/targets/macrodetails/caucasian-$g-$a.target" "$B/targets/macrodetails/caucasian-$g-$a.target"
done; done

# expression units used for blink, smile and brow movement
for n in eye-left-closure eye-right-closure eye-left-slit eye-right-slit eyebrows-left-down eyebrows-right-down \
         eyebrows-left-up eyebrows-right-up eyebrows-left-inner-up eyebrows-right-inner-up eyebrows-left-extern-up \
         eyebrows-right-extern-up mouth-corner-puller mouth-open mouth-compression mouth-elevation mouth-depression mouth-retraction; do
  curl -fsSL -o "$OUT/targets/expr/$n.target" "$B/targets/expression/units/caucasian/$n.target"
done
echo "MakeHuman data ready in $OUT"

#!/usr/bin/env bash
# build_all.sh WORKDIR  -- copies every implementation and builds it with NO network (loopback only).
# npm install scripts are disabled because the code is untrusted.
W=$1; cd "$W"; : > build.status; rm -rf run; mkdir -p run home npmc
while IFS='|' read -r s d; do
  cp -r "repair3d/search/$d" "run/$s"; cd "run/$s"
  export HOME=$W/home npm_config_cache=$W/npmc NEXT_TELEMETRY_DISABLED=1
  export DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/$s
  t0=$(date +%s)
  (npm ci --ignore-scripts --no-audit --no-fund || npm install --ignore-scripts --no-audit --no-fund) > "$W/log.$s.npm" 2>&1 </dev/null; a=$?
  t1=$(date +%s)
  timeout 300 unshare -rn bash -c 'ip link set lo up; exec npx next build' > "$W/log.$s.build" 2>&1 </dev/null; b=$?
  echo "$s npm=$a $((t1-t0))s build_offline=$b $(( $(date +%s)-t1 ))s" >> "$W/build.status"
  cd "$W"
done < names.txt
echo ALL >> build.status

#!/usr/bin/env bash
# run_one.sh NAME WORKDIR OUTDIR -- one implementation, in its own isolated network namespace
[ -z "$FORCE" ] && { [ -f "$3/$1.json" ] || [ -d "$2/logs/$1/pg" ]; } && { echo "skip $1"; exit 0; }
S=$1; W=$2; OUT=$3; KIT=$(cd "$(dirname "$0")" && pwd); LOG=$W/logs/$S; PY=$W/rt/venv/bin/python
export LAB_PY=$PY LAB_CERTS=$W/certs
sudo rm -rf "$LOG"; mkdir -p "$LOG" "$OUT"
sudo LAB_PY="$PY" LAB_CERTS="$W/certs" bash "$KIT/lab.sh" up "lab-$S" "$LOG" || exit 1
U=$(id -un)
# no-new-privs: nothing started in here can use sudo; clean environment: no secrets
IN="sudo ip netns exec lab-$S setpriv --reuid $U --regid $U --clear-groups --no-new-privs env -i PATH=/usr/local/bin:/usr/bin:/bin LANG=C.UTF-8 HOME=$LOG/home TMPDIR=$LOG/tmp MAXCHECK=${MAXCHECK:-480} ONLY=$ONLY"
mkdir -p "$LOG/home" "$LOG/tmp"
PG=$(ls -d /usr/lib/postgresql/*/bin | tail -1)
$IN "$PG/initdb" -D "$LOG/pg" -U postgres -A trust >/dev/null 2>&1
$IN "$PG/pg_ctl" -D "$LOG/pg" -l "$LOG/pg.log" -o "-k $LOG/tmp -c listen_addresses=127.0.0.1 -c fsync=off" -w start >/dev/null 2>&1
$IN psql -h 127.0.0.1 -U postgres -qc 'create database app' postgres
# its schema needs this extension, but nothing in that repository creates it
[ "$S" = muse ] && $IN psql -h 127.0.0.1 -U postgres -qc 'create extension pg_trgm' app
( cd "$W/run/$S"; DB=postgresql://postgres:postgres@127.0.0.1:5432/app
  if ! grep -q '"sqlite"' drizzle.config.json 2>/dev/null; then
    timeout 90 $IN DATABASE_URL=$DB node node_modules/.bin/drizzle-kit push --force --dialect=postgresql --schema=./src/db/schema.ts --url="$DB" </dev/null > "$LOG/push.log" 2>&1; fi
  [ "$S" = ink ]  && $IN DATABASE_URL=$DB node scripts/seed.mjs > "$LOG/seed.log" 2>&1
  [ "$S" = muse ] && $IN DATABASE_URL=$DB node "$W/run/o56/node_modules/tsx/dist/cli.mjs" src/db/seed.ts > "$LOG/seed.log" 2>&1
)
timeout "${LIMIT:-1500}" $IN "$PY" "$KIT/runner.py" "$S" "$W" "$LOG" "$LOG/result.json" > "$LOG/runner.log" 2>&1 </dev/null
cp "$LOG/result.json" "$OUT/$S${ONLY:+.$ONLY}.json" 2>/dev/null
mkdir -p "$OUT/logs"; cp "$LOG/runner.log" "$OUT/logs/$S${ONLY:+.$ONLY}.runner.txt"; cp "$LOG/foreign.jsonl" "$OUT/logs/$S.foreign.jsonl" 2>/dev/null; tail -c 20000 "$LOG/app.log" > "$OUT/logs/$S.app.txt" 2>/dev/null
sudo bash "$KIT/lab.sh" down "lab-$S" x

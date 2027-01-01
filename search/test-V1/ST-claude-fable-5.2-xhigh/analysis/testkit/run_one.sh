#!/bin/bash
# usage: run_one.sh <adapter> <impl-folder> <tag>     (env: KIT_EXPLORE=1, KIT_ONLY=T01,T02, KIT_TIMEOUT=secs)
# Sandboxing: fresh copy of the implementation, clean environment (no secrets), unprivileged user
# namespace + private network namespace (no route to the real network) + private mount namespace.
KIT=/app/analysis/testkit; SRC=${KIT_SRC:-/tmp/work/repair3d/search}
tag="$3"; W=/tmp/kw/$tag; rm -rf "$W"; mkdir -p "$W/home"
${KIT_CP:-cp -a} "$SRC/$2" "$W/impl"
[ -n "$KIT_DATABASE_URL" ] && (timeout 2000 python3 "$KIT/relay.py" "unix:$W/pg.sock" tcp:127.0.0.1:5432 > /dev/null 2>&1 &)
[ -d /tmp/sb/node_modules ] && ln -sfn /tmp/sb/node_modules /tmp/kw/node_modules
exec env -i PATH="${KIT_TOOLS-/tmp/pdbin:}$PATH" KIT_SQLITE_SHIM="$KIT_SQLITE_SHIM" DATABASE_URL="$KIT_DATABASE_URL" HOME="$W/home" LANG=C.UTF-8 KIT_WORK="$W" MOCK_LOG="$W/mock.jsonl" FAKEDNS_LOG="$W/dns.jsonl" \
  NETLOG_FILE="$W/net.jsonl" KIT_EXPLORE="$KIT_EXPLORE" KIT_ONLY="$KIT_ONLY" MOCK_SLOW_SECONDS="${MOCK_SLOW_SECONDS:-12}" \
  timeout "${KIT_TIMEOUT:-1200}" unshare -r -n -m python3 "$KIT/fakenet.py" -- \
  python3 "$KIT/kit.py" "$KIT/adapters/$1.py" "$W/impl" "$KIT/results/$tag.json" > "$KIT/results/$tag.log" 2>&1

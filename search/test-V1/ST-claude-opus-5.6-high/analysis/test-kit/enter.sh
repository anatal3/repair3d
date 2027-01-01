#!/bin/bash
# usage: enter.sh <ID> <app copy> <out dir>   (no root: an unprivileged user+network+mount namespace)
set -e
export KIT=$(cd "$(dirname "$0")" && pwd) OUT=$(mkdir -p "$3"; cd "$3" && pwd) ID=$1 APP=$2 KIT_LOG=
export KIT_LOG=$OUT/$ID${KIT_MODE:+.$KIT_MODE}.world.jsonl; rm -f "$KIT_LOG" "$OUT/$ID${KIT_MODE:+.$KIT_MODE}.app.log"
exec unshare -U --map-current-user --keep-caps -n -m --pid --fork --mount-proc bash "$KIT/inner.sh"

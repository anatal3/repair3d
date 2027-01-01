#!/bin/bash
# Kill every leftover test-kit process (runner, mock networks, engines started from the sandbox copy).
# The caller's own process tree is skipped.
skip=" $$ "
p=$PPID
while [ -n "$p" ] && [ "$p" != "0" ] && [ "$p" != "1" ]; do
  skip="$skip$p "
  p=$(ps -o ppid= -p "$p" 2>/dev/null | tr -d ' ')
done
n=0
for pid in $(pgrep -f 'run_tests[.]py|mocknet[.]py|/tmp/work/search/S-|engine/daemon[.]py|-m rozaneh|-m roozaneh|-m peyda|-m engine[.]cli|next dev|next-server|pgrelay'); do
  case "$skip" in *" $pid "*) continue ;; esac
  kill -9 "$pid" 2>/dev/null && n=$((n + 1))
done
echo "killed $n leftover processes"

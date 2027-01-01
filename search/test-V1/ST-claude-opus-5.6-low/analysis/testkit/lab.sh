#!/usr/bin/env bash
# lab.sh up|down NAME LOGDIR
# Root is needed ONLY to create the isolated namespace; the apps and the mock sites run as an ordinary user.
set -euo pipefail
NS=$2; LOG=$3; PY=${LAB_PY:-python3}; HERE=$(cd "$(dirname "$0")" && pwd); U=${SUDO_USER:-user}
RES="217.218.127.127,217.218.155.155,178.22.122.100,185.51.200.2,78.157.42.100,78.157.42.101,185.98.113.113,185.98.114.114,45.9.252.80,10.202.10.10,10.202.10.11,10.202.10.202,10.202.10.102,185.55.226.26,185.55.225.25,194.225.62.80,194.225.152.10,127.0.0.53,5.202.100.100,5.202.100.101,185.97.117.187,194.225.70.83,80.191.40.41"
if [ "$1" = down ]; then
  ip netns pids "$NS" 2>/dev/null | xargs -r kill -9 2>/dev/null || true
  sleep 0.5; ip netns del "$NS" 2>/dev/null || true; exit 0
fi
ip netns del "$NS" 2>/dev/null || true; mkdir -p "$LOG" "/etc/netns/$NS"; chown "$U" "$LOG"
echo "nameserver ${LAB_SYSTEM_DNS:-217.218.127.127}" > "/etc/netns/$NS/resolv.conf"
ip netns add "$NS"; N="ip netns exec $NS"
$N ip link set lo up
echo 0 | $N tee /proc/sys/net/ipv4/ip_unprivileged_port_start >/dev/null
for a in ${RES//,/ }; do [[ $a == 127.* ]] || $N ip addr add "$a/32" dev lo; done
for i in $(seq 10 30) 200; do $N ip addr add "5.160.10.$i/32" dev lo; done
$N ip addr add 10.10.50.50/32 dev lo
$N ip link add x0 type dummy; $N ip link set x0 up; $N ip addr add 192.168.77.2/24 dev x0
$N ip route add default dev x0          # everything foreign disappears here and is logged
LAB_LOG=$LOG setsid $N "$PY" "$HERE/sniff.py" >"$LOG/sniff.err" 2>&1 </dev/null &
setsid $N setpriv --reuid "$U" --regid "$U" --clear-groups --no-new-privs env LAB_LOG="$LOG" LAB_CERTS="$LAB_CERTS" \
  "$PY" "$HERE/mockworld.py" "$RES" >"$LOG/world.log" 2>&1 </dev/null &
for _ in $(seq 40); do grep -q ready "$LOG/world.log" 2>/dev/null && exit 0; sleep 0.25; done
cat "$LOG/world.log"; exit 1

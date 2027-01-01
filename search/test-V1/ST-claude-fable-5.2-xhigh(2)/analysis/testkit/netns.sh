#!/bin/bash
# Shared launcher: run a command inside a private, loopback-only network namespace
# with the mock network (mocknet.py) started. No root and no secrets needed.
#   usage: netns.sh <logdir> <command...>
# - every IPv4 address is routed to lo (nothing can leave the sandbox)
# - /etc/resolv.conf is replaced by a domestic-looking "system resolver" (178.22.122.100)
set -u
KIT="$(cd "$(dirname "$0")" && pwd)"
LOGDIR="$1"; shift
mkdir -p "$LOGDIR"
echo "nameserver 178.22.122.100" > "$LOGDIR/resolv.conf"
export KIT LOGDIR
exec unshare -rnm bash -c '
  ip link set lo up
  ip route add local default dev lo
  echo 1 > /proc/sys/net/ipv4/icmp_echo_ignore_all 2>/dev/null   # foreign pings must not be answered
  mount --bind "$LOGDIR/resolv.conf" /etc/resolv.conf
  python3 "$KIT/mocknet.py" --log "$LOGDIR" > "$LOGDIR/mocknet.out" 2>&1 &
  MPID=$!
  for i in $(seq 1 50); do grep -q "mocknet ready" "$LOGDIR/mocknet.out" 2>/dev/null && break; sleep 0.1; done
  sleep 0.3
  "$@"
  RC=$?
  sleep 0.8
  kill $MPID 2>/dev/null
  exit $RC
' netns "$@"

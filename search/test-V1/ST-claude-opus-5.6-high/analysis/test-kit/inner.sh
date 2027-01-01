#!/bin/bash
# no packet can leave: the default route is a dummy interface, which mockworld.py sniffs
W=/tmp/work; H=$W/home/$ID;  N=$ID${KIT_MODE:+.$KIT_MODE}; rm -rf "$H"; mkdir -p "$H"
ip link set lo up; ip link add dummy0 type dummy; ip addr add 192.168.1.50/24 dev dummy0; ip link set dummy0 up; ip route add default dev dummy0
ip neigh add 192.168.1.1 lladdr 02:00:00:00:00:01 dev dummy0 2>/dev/null
echo "nameserver 192.168.1.1" > "$H/resolv"; mount --bind "$H/resolv" /etc/resolv.conf
mount --bind $W/certs/bundle.crt /etc/ssl/certs/ca-certificates.crt
/usr/bin/python3 "$KIT/mockworld.py" > "$OUT/$N.world.err" 2>&1 &
PG=$(ls -d /usr/lib/postgresql/*/bin | head -1)
$PG/initdb -D "$H/pg" -U postgres --auth=trust >/dev/null 2>&1 && $PG/pg_ctl -D "$H/pg" -o "-h 127.0.0.1 -k $H" -l "$H/pg.log" -w start >/dev/null
$PG/createdb -h 127.0.0.1 -U postgres app_db
sleep 2
timeout ${LIMIT:-1500} /usr/bin/python3 "$KIT/run.py" "$ID" "$APP" "$OUT" > "$OUT/$N.run.log" 2>&1
$PG/pg_ctl -D "$H/pg" -m immediate stop >/dev/null 2>&1

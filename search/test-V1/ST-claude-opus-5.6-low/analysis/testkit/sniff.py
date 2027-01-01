#!/usr/bin/env python3
"""Logs every IPv4 packet that tries to leave the lab (default route = dummy device x0)."""
import json, os, socket, struct, time

s = socket.socket(socket.AF_PACKET, socket.SOCK_RAW, socket.ntohs(0x0003)); s.bind(("x0", 0))
out = open(os.environ["LAB_LOG"] + "/foreign.jsonl", "a", buffering=1); seen = {}
while True:
    p = s.recv(2048)
    if p[12:14] != b"\x08\x00": continue
    ihl = (p[14] & 15) * 4; proto = p[23]; dst = socket.inet_ntoa(p[30:34]); port = 0; name = ""
    if proto in (6, 17):
        o = 14 + ihl; port = struct.unpack(">H", p[o+2:o+4])[0]
        if proto == 17 and port == 53:
            q = p[o+20:]; parts = []
            while q and q[0]: parts.append(q[1:1+q[0]].decode("latin1")); q = q[1+q[0]:]
            name = ".".join(parts)
    k = (dst, port, proto, name)
    if time.time() - seen.get(k, 0) > 20:
        out.write(json.dumps({"t": round(time.time(), 1), "dst": dst, "port": port, "proto": {6: "tcp", 17: "udp"}.get(proto, proto), "dns": name}) + "\n")
        seen[k] = time.time()

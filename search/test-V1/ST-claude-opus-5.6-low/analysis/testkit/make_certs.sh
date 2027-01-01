#!/usr/bin/env bash
# make_certs.sh DIR  -- lab CA (trusted in the lab) + an untrusted self-signed certificate
set -e
KIT=$(cd "$(dirname "$0")" && pwd); PY=${LAB_PY:-python3}; mkdir -p "$1"; cd "$1"
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -keyout ca.key -out ca.crt -subj "/CN=Lab CA" 2>/dev/null
openssl req -newkey rsa:2048 -nodes -keyout lab.key -out lab.csr -subj "/CN=lab" 2>/dev/null
LAB_LOG=/tmp LAB_CERTS=/tmp "$PY" -B - "$KIT" > ext.cnf <<'P'
import sys; sys.path.insert(0, sys.argv[1])
import mockworld as m
names = sorted({h for h in m.HOSTS} | {"www." + h for h in m.HOSTS})
print("basicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\nsubjectAltName=" + ",".join("DNS:" + n for n in names))
P
openssl x509 -req -in lab.csr -CA ca.crt -CAkey ca.key -CAcreateserial -days 825 -extfile ext.cnf -out lab.crt 2>/dev/null
openssl req -x509 -newkey rsa:2048 -nodes -days 3650 -keyout bad.key -out bad.crt -subj "/CN=wrong.invalid" 2>/dev/null

"""Test-kit network recorder for Python processes (loaded through PYTHONPATH).

Logs every socket connect / sendto / getaddrinfo destination to NETLOG_FILE so the
kit can list each outgoing connection ATTEMPT of an implementation. It does not
change behaviour; isolation itself is done by the network namespace.
"""
import json
import os
import socket
import time

_LOG = os.environ.get("NETLOG_FILE")
if _LOG:
    def _rec(kind, addr):
        try:
            with open(_LOG, "a") as f:
                f.write(json.dumps({"t": round(time.time(), 3), "pid": os.getpid(), "rt": "python",
                                    "kind": kind, "addr": str(addr)}) + "\n")
        except Exception:
            pass

    _c, _cx, _st, _gai = (socket.socket.connect, socket.socket.connect_ex,
                          socket.socket.sendto, socket.getaddrinfo)

    def connect(self, addr):
        _rec("connect", addr)
        return _c(self, addr)

    def connect_ex(self, addr):
        _rec("connect", addr)
        return _cx(self, addr)

    def sendto(self, *a):
        _rec("sendto", a[-1])
        return _st(self, *a)

    def getaddrinfo(host, *a, **k):
        _rec("resolve", host)
        return _gai(host, *a, **k)

    socket.socket.connect = connect
    socket.socket.connect_ex = connect_ex
    socket.socket.sendto = sendto
    socket.getaddrinfo = getaddrinfo

# Optional environment shim (NOT a change to any implementation): use a newer SQLite build when the
# system one is too old for an implementation's schema. Enabled per run with KIT_SQLITE_SHIM=1 and reported.
if os.environ.get("KIT_SQLITE_SHIM") == "1":
    try:
        import sys
        import pysqlite3
        sys.modules["sqlite3"] = pysqlite3
        sys.modules["sqlite3.dbapi2"] = pysqlite3.dbapi2
    except Exception:
        pass

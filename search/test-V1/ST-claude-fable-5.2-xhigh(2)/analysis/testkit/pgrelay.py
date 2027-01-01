#!/usr/bin/env python3
"""Byte relay so that apps inside the private network namespace can reach the sandbox PostgreSQL.
   host  : unix socket /tmp/pgrelay.sock  -> tcp 127.0.0.1:5432 (outside the namespace)
   netns : tcp 127.0.0.1:5432 (inside)    -> unix socket /tmp/pgrelay.sock
Only needed for the implementations that store their data in PostgreSQL instead of SQLite."""
import os, socket, sys, threading
SOCK = "/tmp/pgrelay.sock"
def pipe(a, b):
    try:
        while True:
            d = a.recv(65536)
            if not d: break
            b.sendall(d)
    except Exception:
        pass
    finally:
        for s in (a, b):
            try: s.shutdown(socket.SHUT_RDWR)
            except Exception: pass
def serve(listener, connect):
    while True:
        c, _ = listener.accept()
        try: u = connect()
        except Exception:
            c.close(); continue
        threading.Thread(target=pipe, args=(c, u), daemon=True).start()
        threading.Thread(target=pipe, args=(u, c), daemon=True).start()
if sys.argv[1] == "host":
    if os.path.exists(SOCK): os.unlink(SOCK)
    l = socket.socket(socket.AF_UNIX); l.bind(SOCK); os.chmod(SOCK, 0o666); l.listen(128)
    serve(l, lambda: socket.create_connection(("127.0.0.1", 5432)))
else:
    l = socket.socket(); l.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1); l.bind(("127.0.0.1", 5432)); l.listen(128)
    def cu():
        s = socket.socket(socket.AF_UNIX); s.connect(SOCK); return s
    serve(l, cu)

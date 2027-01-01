# Shared black-box test kit

Needs Linux, root only for `ip netns`, Python 3.11+, Node 22, PostgreSQL binaries.

1. `make_certs.sh DIR` creates the lab CA. Add `ca.crt` to the system store and to certifi of the test venv.
2. `build_all.sh WORKDIR` builds every implementation without network (`WORKDIR/names.txt`: `short|folder`).
3. `prepare.sh WORKDIR` supplies the binaries the GitHub upload lost, to the copies only.
4. `run_one.sh NAME WORKDIR OUT` runs one implementation in its own namespace. `ONLY=persian` and `ONLY=extra` are focused retests on a fresh database.
5. `gate_test.py` runs with the real internet up: nothing may be stored.
6. `summarize.py OUT IR_CIDR` writes `results/matrix.md` and `matrix.json`.

`mockworld.py` is the fake national network, `sniff.py` logs every packet that tries to leave it.
Run at most three at a time on 4 GB of memory.

`PASS` for `resume` means: no requests while paused, then new pages after `kill -9` and restart.

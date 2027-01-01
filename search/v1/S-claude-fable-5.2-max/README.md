# جُستار — shutdown-only intranet search

A local, Persian, right-to-left web app that finds, verifies, tags and searches the sites that still open
during an international internet shutdown in Iran. It refuses to record anything while international
connectivity is present.

* `src/` — Next.js interface and one API route (`/api/engine/*`) that drives the engine.
* `engine/` — the engine (Python): gate, verification, deep search, tagging, SQLite/FTS5 index, tests.
* `offline_bundle/` — everything needed offline: tools, wheels, Node, headless browser, initial lists, install/start scripts.
* `docs/REUSE_AND_LIMITATIONS.md` — what is reused, what is custom, what is **not** implemented or tested. Read this first.
* `docs/OUTGOING_CONNECTIONS.md` — every class of outgoing connection, and what happened during the build.
* `docs/acceptance-report.json` — result of the last test run (also shown in the app under «گزارش و آزمون‌ها»).

## On the ZBook

```bash
bash offline_bundle/install.sh     # verifies hashes, installs from the bundle only
bash offline_bundle/start.sh       # http://127.0.0.1:3000
```

Before you rely on it, **while your internet still works**, run:

```bash
PYTHONPATH=var/python python3 engine/engine.py gate --force
```

It must print `"state": "international"`. If it does not, the default canaries are not reachable from your
line in normal times and the gate would wrongly confirm a shutdown; set `INTERNATIONAL_CANARIES` to targets that are.

## Tests

```bash
PYTHONPATH=var/python python3 engine/test_acceptance.py
```

Loopback mocks and temporary databases only; the engine's mock mode refuses every real host.

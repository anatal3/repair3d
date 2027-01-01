# engine/

| File | Role |
| --- | --- |
| `config.py` | Persian normalization, URL canonicalization, source policy, explicit-resolver selection, defaults |
| `store.py` | SQLite index: `pages_fts` (FTS5, trigram), `sites`, `pages`, `links`, `check_history`, `tags`, `user_overrides`, crawl jobs/queue, outgoing-connection log |
| `engine.py` | Shutdown gate, verification, classification, deep-search jobs, tagging, CLI (one JSON document per command) |
| `offline_import.py` | Reads the bundled pre-shutdown snapshots (first run, no network) |
| `enrich_dictionary.py` | Optional: grow the tag dictionary from local dataset exports (no network code) |
| `fingerprints_ir.csv` | The 9 Iran rows of mafalamanero/blocking-fingerprints |
| `test_acceptance.py` | 46 loopback-only tests; writes `docs/acceptance-report.json` |

```bash
export PYTHONPATH=var/python
python3 engine/test_acceptance.py          # loopback mocks and temporary databases only
python3 engine/engine.py gate --force      # shutdown gate
python3 engine/engine.py dashboard --q=chabokan
python3 engine/engine.py check https://iran.chabokan.net/     # refused (exit 3) unless the gate says "shutdown"
python3 engine/engine.py report            # tools, resolvers, every logged connection
```

There is no flag or environment variable that turns the gate off or enables loopback targets;
the test suite sets that mode in code, and in that mode the policy refuses every non-loopback host.

See `docs/REUSE_AND_LIMITATIONS.md` and `docs/OUTGOING_CONNECTIONS.md`.

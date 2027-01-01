# Progress — 15 implementations
Source: https://github.com/anatal3/repair3d folder search/ (cloned to /tmp/repair3d)
Date: analysis run (sandbox copy, no secrets, no root)

## List (15)
1. S-claude-fable-5.1-max — TS/Next + Postgres (Drizzle pgTable), pure-TS engine (src/lib/*), cheerio. 68 files, ~4393 LOC.
2. S-claude-fable-5.2-high — Next (SQLite Drizzle) + Python engine roozaneh (engine/roozaneh/*). 89 files, ~6553 LOC.
3. S-claude-fable-5.2-max — Next (Postgres, minimal schema) + Python engine (engine/engine.py). Vendored var/ 27M + offline_bundle 1.8M.
4. S-claude-opus-5.6 — TS/Next + Postgres, pure-TS engine (src/engine/*), cheerio+playwright-core. ~3752 LOC. Near-identical to #10.
5. S-claude-opus-5.6-max — Next + Python poyda (Scrapy). ~7238 LOC.
6. S-claude-opus-5.6-max(2) — Next (SQLite) + Python roozaneh. Near-identical to #2 (diff: 5 engine files + seed + shell). ~6229 LOC.
7. S-claude-opus-5.6-max(3) — Next + Python rozaneh (different from roozaneh). ~7661 LOC.
8. S-claude-opus-5.6-max(4) — Next + Python rozaneh (variant of #7, different modules). ~7606 LOC.
9. S-claude-opus-5.6-xhigh — Next + Python flat engine (engine/*.py). offline_bundle 14M. ~3473 LOC.
10. S-claude-sonnet-5.6-high — TS/Next + Postgres, pure-TS engine. Near-identical to #4 (diff: 10 files). ~3752 LOC.
11. S-gemini-3.8-flash-high — Next + Python engine (src/engine/*.py). ~4067 LOC. No README/bundle docs.
12. S-gemini-4-carbon-high — Next + Python engine. offline_bundle/pylibs vendored (~406k LOC incl vendored). ~33M total.
13. S-inkling-2-small — Pure TS/Next + Postgres, no Python. ~3802 LOC.
14. S-mistral-5-flash-max — Next + Python engine (near-copy of #3: same engine.py/store.py/config.py). ~3141 LOC.
15. S-muse-ember-max — Pure TS/Next + Postgres. ~5586 LOC.

## Near-identical pairs (verified by diff -rq)
- #2 vs #6: 5 engine files differ + extra-sites.tsv + proxy.ts. Same architecture, same schema.sql lineage.
- #4 vs #10: 10 files differ (search/status/App/guard/net/scheduler/store/verify). Same engine.
- #3 vs #14: engine.py/store.py/config.py/offline_import.py/enrich_dictionary.py identical names; mistral is trimmed copy of fable-5.2-max (3141 vs 4237 LOC, fewer docs).
- #7 vs #8: same rozaneh name but substantially different modules (fa.py/indexer.py/server.py vs hazm_tables.py/netstate.py/store.py/api.py). NOT identical — separate attempts.

## Status
- [x] Inventory + sizes + vendored audit
- [x] Near-identical diff
- [ ] Shared test kit (mock sites) — in progress
- [ ] Per-component scoring A–M
- [ ] REPORT.md (Persian), ASSEMBLY_PLAN.md, components.json

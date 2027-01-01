# Assembly plan (phase 2 input — nothing here has been executed)

Evidence tags as in REPORT.md: **VERIFIED** (ran in `analysis/testkit`), **READ** (code only), **CLAIMED** (README only).
Scores and part list: `components.json`. Raw results: `testkit/results/`.

## 1. The ONE base: `search/S-claude-opus-5.6-max(3)`

Why this one:

| criterion | evidence |
|---|---|
| Never reports a live site dead | T1–T6c all PASS, with slow + incomplete marks (VERIFIED) |
| Hard network rules | 18 domestic resolvers, 9 fixed-IP non-Google anchors, no Google/CDN/foreign-DNS name or address in the packet log (VERIFIED) |
| Deep search, local re-answer, pause/resume, Persian variants | T7, T8 (zero new requests), T9, T11 PASS (VERIFIED) |
| Overrides | Mark-as-working and Delete survive a re-check (VERIFIED); Wrong-tag not testable until a dictionary exists |
| Clean seam between UI and engine | UI routes are 5-line proxies to one token-protected loopback API (`src/app/api/engine/**`, `src/lib/engine-route.ts`) (READ) |
| Smallest dependency set of the top group | `engine/requirements.txt`: 8 packages (certifi, courlan, dnspython, lxml, playwright, Protego, pyahocorasick, trafilatura) vs. 63 for opus-5.6-max (READ) |
| Runs on stock SQLite | works on SQLite 3.40 (VERIFIED); opus-5.6-max needs ≥ 3.43 |
| Safety | egress control module, API token, AppArmor profile, dies with parent (READ) |

What speaks against it — be aware before approving:

* **Without the dnsx and httpx binaries it fails even the healthy-page test** (`testkit/results/S-claude-opus-5.6-max(3).no-pd-binaries.json`, VERIFIED). The bundle must contain them, or a pure-Python fallback must be added (step 8).
* It ships **no dictionary and no initial database** (build scripts only). Tagging is therefore unverified for the base.
* Its crawler is hand-written (677 lines), not katana/Scrapy. It passed every crawl test, so replacing it is not recommended, but it is a deviation from "reuse first".
* Slowest first result of the top group (56 s vs 23–30 s).
* The margin over the runner-up **`S-claude-opus-5.6-max`** (also 16/17, tagging verified, best loop avoidance) is small. I prefer (3) because of the dependency count, the SQLite requirement and the cleaner API; if Scrapy is preferred, the runner-up is a legitimate base and steps 2–3 become unnecessary for tagging code (data is still needed).

Not chosen as base although they scored well in the kit: `fable-5.1-max` and `muse-ember-max` (TypeScript + PostgreSQL, no SQLite FTS5, no pyahocorasick; both contact Google/Cloudflare or foreign DNS-provider addresses), the two "roozaneh" folders (16 pass + 1 partial once their web UI is running — equal to the top — but UI and engine share one SQLite file with two writers, the UI is tied to the schema, neither engine nor UI starts from a clean checkout, and the dependency set is Scrapy/Twisted-sized).

## 2. Exactly what to take, and from where

Fewer sources on purpose: **base + 2 code/data sources**. Everything else is "ideas and test fixtures only".

| # | take | from | into | difficulty | evidence |
|---|---|---|---|---|---|
| 1 | whole engine and UI | `S-claude-opus-5.6-max(3)/engine/rozaneh/*`, `engine/config/*`, `src/**`, `bundle/*` | base | — | VERIFIED |
| 2 | initial lists (7 sources, 136,623 sites) | `S-claude-opus-5.6-xhigh/offline_bundle/initial/*`, loader logic of `engine/build_db.py` | base `engine/seed/` + the base's `engine/tools/build_seed.py` | needs adapter (row format of the base `sites` table) | VERIFIED in xhigh |
| 3 | dictionary data (232,811 lines) | `S-claude-opus-5.6-xhigh/offline_bundle/dictionary.tsv` | input of base `engine/tools/build_dictionary.py` / `engine/rozaneh/tagger.py` | needs adapter — **the base's dictionary file format was not inspected in this phase; read `tagger.py` first** | VERIFIED in xhigh |
| 4 | bundle builder with SHA-256 pins, pip-less wheel install | `S-claude-opus-5.6-max(4)/bundle/fetch-runtime.sh`, `bundle/build-bundle.sh`, `engine/rozaneh/wheels.py` | replace/merge with base `bundle/make-bundle.sh`, `bundle/pins.txt` | needs adapter (paths; same package name `rozaneh` helps) | READ |

Ideas / fixtures only (do **not** copy code unless a later test fails):

* Section anchor in results (`url#heading-id`): `S-claude-fable-5.2-high/engine/roozaneh/spider.py`, `extract.py` — VERIFIED there (`…/pkg-17/#wheels`).
* Filter-page markers and OONI block hosts: `S-claude-fable-5.2-high/engine/roozaneh/classify.py:30-52` — use as regression fixtures for the base's `classify.py`.
* Guard hardening: wrong-clock tolerance and interception check, `S-claude-fable-5.2-high/engine/roozaneh/guard.py:24,69`.
* Tag weighting and checksum-keyed automaton file: `S-claude-opus-5.6-max/engine/peyda/tagger.py`.
* Rehearsal and connection audit scripts: `S-claude-opus-5.6-max/scripts/rehearsal.sh`, `scripts/audit-connections.sh`.
* Unix-socket API instead of a TCP port: `S-claude-opus-5.6-max(4)/engine/rozaneh/api.py:281-327`.

## 3. Interface and schema conflicts

| conflict | where | resolution |
|---|---|---|
| PostgreSQL + Drizzle template vs. SQLite | every folder has `src/db/index.ts`, `drizzle.config.json`, `/api/health` from the template; the five TS-only folders really use PostgreSQL | Final app: **no PostgreSQL**. The engine owns one SQLite file; the UI never opens it. Delete `src/db/*`, `drizzle.config.json`, `pg`, `drizzle-orm`. Nothing from the PostgreSQL implementations is imported, so there is no schema to migrate. |
| TypeScript engine code vs. Python engine | `fable-5.1-max/src/lib/**`, `opus-5.6/src/engine/**`, `muse`, `inkling` | Not merged. Their behaviour is covered by the same kit; port single ideas by hand only. |
| Two different "rozaneh" packages | `(3)/engine/rozaneh` and `(4)/engine/rozaneh` share a name but not an API (HTTP+token vs. Unix socket; `/jobs` vs. `/search`) | Never overlay folders. Take only the three bundle files of (4) listed above. |
| Dictionary formats | xhigh `dictionary.tsv`; peyda `phrase⇥tag⇥category⇥weight`; roozaneh `term⇥kind:topic⇥weight`; base: unknown | Write one converter script; keep xhigh's file as the single source. |
| Seed formats | xhigh text lists; peyda `seed.tsv.gz`/`entries.tsv.gz`; roozaneh `seed.db.gz`; gemini-4 JSON | Use xhigh's lists as the source; generate whatever the base's `build_seed.py` emits. |
| Status vocabulary | all top engines use `unverified / working / unknown / unreachable / filtered`; marks `slow`, `incomplete` | No conflict. |
| Override model | base: `/delete`, `/wrong-tag` with `scope=url|domain`, `/sites/{id}/working` (`server.py:101-138`) | Keep the base's. |
| SQLite version | peyda needs ≥ 3.43 (FTS5 `contentless_delete`) | Irrelevant if peyda's schema is not taken. If the bundle ships its own Python, note its SQLite version anyway. |
| TLS verification | base accepted the mock Bertina's self-signed certificate | Decide explicitly: verify for Bertina, tolerate for site checks (broken certificates are common) and mark such sites. |

## 4. Order of assembly — one test after every step

The kit is the gate: `analysis/testkit/run_one.sh rozaneh3 "<folder>"` then `collect.sh`. A step is done only when the listed tests pass **and no earlier test regresses**.

| step | work | test that must pass |
|---|---|---|
| 0 | Copy the base unchanged into the new project; run the kit | 16/17 exactly as in `results/S-claude-opus-5.6-max(3).json` (baseline) |
| 1 | Remove PostgreSQL/Drizzle leftovers; UI keeps proxying to the engine | `tsc`, `next build`; kit still 16/17 |
| 2 | Import xhigh's initial lists through the base's seed builder | engine starts from a clean checkout with > 130,000 unverified sites; T1–T8 unchanged; **new test:** T7 and T9 with the full-size database finish inside the time limit (xhigh itself did not) |
| 3 | Convert xhigh's dictionary; build and persist the automaton | **T10c passes for the first time**; automaton loads from disk on second start (measure load time); T11 unchanged |
| 4 | Stop resolving/fetching page assets on block-listed hosts; silence the `burpsuite` lookup of the PD tools | packet log: no `fonts.googleapis.com`, no `burpsuite`, still no Google/CDN/foreign DNS |
| 5 | Result points to the section (`url#id`) when the term is under a heading with an id | T7 answer contains `…/pkg-17/#wheels` |
| 6 | Bertina: decide TLS policy; capture the real result markup **once, before the shutdown, by hand** and add it as a fixture | kit Bertina test + fixture test |
| 7 | Bundle: SHA-256-pinned builder from (4); include python, node, dnsx, httpx, katana (only if used), headless shell, wheels, data | on a clean Ubuntu VM with the network cable unplugged: install, start, kit 17/17 |
| 8 | Fallback when dnsx/httpx are missing or crash (pure-Python path, as xhigh has) | kit with `PDBIN=` (no binaries): T1–T6c pass |
| 9 | New kit tests (section 5) | all pass |
| 10 | Dress rehearsal script (peyda's idea) + final connection audit | written report of every outgoing connection |

## 5. Missing from all 15 — must be written or decided

1. **Aparat and Bale support** — absent everywhere.
2. **A tested offline install** — nobody ships a complete bundle; nothing was installable without the internet in this phase.
3. **katana / YaCy** — not used for crawling by any top engine. Either accept the base's own crawler (it passed) or justify it in the final "what was reused" list.
4. **Tests the kit does not have yet:** SSRF (loopback, link-local, private ranges, redirects into them); a deleted site must not return through a discovered link; headless-browser path; login-wall page; HTTP 5xx with and without content; very large pages and binary files; rate-limit observance per host; full-size database performance.
5. **Dictionary enrichment from Hugging Face** — scripts exist (peyda, xhigh), outputs are not in the repo except xhigh's.
6. **Licence** — no licence file anywhere in the repository.
7. **International-connectivity probe policy** — every guard must contact *something* abroad. Fixed-IP, non-Google anchors are the least bad option; this must be stated to the user, with the list editable.

## 6. Simplify the stack for an offline laptop? Yes.

* **Drop PostgreSQL entirely** (spec asks for SQLite FTS5; PostgreSQL adds a service, a port and ~100 MB to the bundle).
* **One Python engine process + one SQLite file**; the engine is the only writer.
* **UI:** keep the base's Next.js UI only as a thin proxy. Cheaper alternative worth a spike: `next build` with static export, served by the Python engine itself — removes the Node runtime (~100 MB, one more process) from the bundle. Not tried in this phase.
* **Headless browser:** ship `chrome-headless-shell` only (as (4) pins), start it on demand.
* **No pip at install time:** unpack wheels (as `(4)/engine/rozaneh/wheels.py`) or ship a relocatable Python.
* Keep dnsx/httpx (spec-mandated reuse, and the base depends on them); add katana only if step 3 of section 5 decides to use it.

## 7. Stop here

No merge, fix or rewrite was done. Waiting for approval of: (a) the base, (b) the three sources in section 2, (c) the TLS and probe policies, (d) dropping PostgreSQL and possibly Node.

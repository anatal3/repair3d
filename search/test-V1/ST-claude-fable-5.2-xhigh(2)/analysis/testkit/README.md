# Shared black-box test kit

One kit, the same tests for all 15 implementations. Nothing in this folder belongs to any implementation,
and no implementation's own tests were used as proof.

## How it works

```
run_one.sh <adapter> <folder>          one implementation, one private network namespace
 └─ netns.sh                           unshare -rnm : user + network + mount namespace, NO root
     ├─ ip route add local default dev lo      every IPv4 address becomes local → nothing can leave
     ├─ /etc/resolv.conf → 178.22.122.100      a domestic-looking "system resolver"
     ├─ mocknet.py                             fake DNS + mock sites + packet sniffer (stdlib only)
     └─ run_tests.py <adapter> …               the tests; writes results/<folder>.json
```

* **Mock internet** (`mocknet.py`): a DNS server answers on *any* resolver IP and logs which resolver was asked;
  mock sites live on public-looking addresses (`5.160.77.x`) under `*.mocksite.ir`; `10.10.34.0/24` plays the
  filtering range; `search.bertina.ir` is a mock Bertina (HTTP and self-signed HTTPS); a few "domestic control"
  names (digikala.com, aparat.com, iran.chabokan.net …) answer so that a shutdown guard can see the national network.
  Every other name resolves to `198.51.100.7`, where nothing listens.
* **Shutdown simulation**: a connection to any foreign IP is refused, foreign pings are not answered,
  TCP/53 to foreign resolvers is refused. So a correct guard must conclude "international internet is down".
* **Egress recorder**: an `AF_PACKET` sniffer on `lo` counts every new TCP connection (SYN), UDP packet and ICMP echo
  by destination. Because all routes point to `lo`, this is *every* packet the app tried to send
  (`results/<folder>.mocknet.json`, summarised as `egress_T12` in each result and in `results/SUMMARY.json`).
* **Adapters** (`adapters/*.py`) only translate six generic calls (verify, deep search, local search, pause/resume,
  override, listing/tags) into the implementation's own public interface (CLI, HTTP API, Unix socket, or — for the
  two "roozaneh" folders — the same SQLite rows its web UI writes). They contain no test logic.

## Tests (run_tests.py)

| id | what | pass condition |
|---|---|---|
| T1 | healthy page | Working |
| T2 | 12 s to first byte, body dribbled | Working **and** a "slow" mark |
| T3 | CSS 500, JS connection reset, image on a dead host, Google-Fonts link | Working **and** an "incomplete" mark |
| T4a / T4b | CAPTCHA page with HTTP 403 / with HTTP 200 | Unknown |
| T5a / T5b | HTTP 200 + iframe to 10.10.34.35 / DNS answer inside 10.10.34.0/24 | Filtered |
| T6a / T6b / T6c | connection refused / NXDOMAIN / second check | Unreachable; kept; new connection attempts seen on re-check |
| T7 | "pytorch" exists only on a page four links below the home page (URL and link text do not contain the word; a calendar loop trap is present) | exact URL in the answer; time to first result recorded |
| T8 | same search again | exact URL **and** zero new requests to the site |
| T9 | 82-page site, 0.25 s per page | requests stop while paused (≤1 after settling) and continue after resume |
| T10a/b/c | Mark as working / Delete / Wrong tag, then re-check | override still in force |
| T11 | page stored with Arabic ي ك + ZWNJ; four query spellings | all four find it |
| T12 | (derived) egress | no Google / foreign DNS / CDN / fonts in the packet log |

Also recorded: does it start from the repository as-is, peak RSS, time to first result.

## What the kit had to provide (and what that means)

| need | why | affects |
|---|---|---|
| Python libraries in `/tmp/pylibs` (pip, online) | no implementation ships a complete, ABI-matching bundle in the repo | all Python engines → "installs offline" is **not verified for anyone** |
| pinned dnsx 1.3.1 / httpx 1.13.1 / katana 1.9.0 binaries | engines that call them (same versions their bundle scripts pin) | opus-5.6-max(3), opus-5.6-max(4), opus-5.6-max, fable-5.2-high, opus-5.6-max(2), fable-5.2-max, mistral |
| newer SQLite via `pysqlite3` shim | schema uses FTS5 `contentless_delete=1` (SQLite ≥ 3.43; sandbox has 3.40) | opus-5.6-max |
| minimal dictionary / empty seed generated from files in the repo | `dictionary.tsv.gz`, `seed*.gz` are build products that are not committed; engine crashes without them | opus-5.6-max, fable-5.2-high, opus-5.6-max(2) |
| gate configuration `INTERNATIONAL_CANARY_URLS` | default config refuses every command | mistral |
| PostgreSQL relay (`pgrelay.py`) + `drizzle-kit push` + `next build` | TS-only implementations keep their data in PostgreSQL | fable-5.1-max, opus-5.6, sonnet-5.6-high, inkling-2-small, muse-ember-max |
| font files copied from npm packages | `src/app/fonts/*.woff2` not committed → UI build fails | fable-5.2-high, opus-5.6-max(2) (UI only) |

No headless browser was installed (≈150 MB, no time): **browser fallback is not verified for anyone**.

## Reproduce

```
pip install --target /tmp/pylibs dnspython pyahocorasick trafilatura lxml httpx beautifulsoup4 scrapy courlan Protego certifi selectolax pyyaml aiohttp w3lib cryptography scrapy-playwright playwright
cp -r <repo>/search /tmp/work/search          # always work on a copy
./run_one.sh rozaneh3 "S-claude-opus-5.6-max(3)"
./collect.sh                                   # results/SUMMARY.md, results/SUMMARY.json
./cleanup.sh                                   # kill leftovers
```

Adapter ↔ folder: `jostar_fable52max` fable-5.2-max · `jostar_mistral` mistral · `gemini38` · `gemini4` · `xhigh` ·
`rozaneh3` opus-5.6-max(3) · `rozaneh4` opus-5.6-max(4) · `peyda` opus-5.6-max · `roozaneh` fable-5.2-high and
opus-5.6-max(2) · `ts_fable51` · `ts_opus56` opus-5.6 and sonnet-5.6-high · `ts_inkling` · `ts_muse`.

## Known limits of the kit itself

* T9 needs the crawl to reach the 82-page site quickly; when an engine crawls other seeds first the result is
  reported as "never started fetching", which says nothing about its pause logic.
* The status is read from the first status-like field of the answer; the raw answer is stored next to each verdict
  so that every verdict can be re-read by a human.
* Mock Bertina uses a SearXNG-like result page. The real markup of search.bertina.ir was not fetched (no contact
  with live services from this sandbox), so "adapter parsed real Bertina" is **not** proven for anyone.
* RSS is the peak of the engine process tree for daemon engines, and of the largest child for CLI engines.
  For the PostgreSQL/Next.js implementations the figure is the Node launcher only (PostgreSQL not included).
* All implementations ran at the same time on 4 cores / 4 GB; timings are therefore upper bounds.

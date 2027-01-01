# Reuse survey (done before coding)

**Depth of review:** most decisions rest on a short look at each README (sometimes only its
opening lines or a flag list), not on a source-code review. Source or data files were read
for CheckFiltering, blocking-fingerprints, hazm's normaliser, Mirava and the domain lists.
The yt-dlp PR was checked by title only, python-bale-bot was not examined, and there was
no broad search for better alternatives. "Idea" rows are the general design of that
project, not adapted code.

| Project | License | Decision | Why |
|---|---|---|---|
| WojciechMula/pyahocorasick | BSD-3 | **Library** (`tools/tagger.py`) | Required tagger; `save()`/`load()` persistence. |
| roshan-research/hazm | MIT | **Adapted** character map in `src/engine/normalize.ts` | The package pulls gensim/fasttext/etc.; only normalisation is needed. |
| projectdiscovery/httpx | MIT | **Binary**, second opinion before "Unreachable" | Independent HTTP/TLS stack, `-r` resolvers, `-duc`. |
| projectdiscovery/dnsx | MIT | **Binary**, extra resolution before "Unreachable" | `-r` explicit resolvers. |
| projectdiscovery/katana | MIT | **Binary**, optional, links inside JavaScript | Our frontier must be pausable/resumable in the DB, so katana is not the main crawler. |
| playwright-core + Chromium | Apache-2.0 / BSD | **Library** (`src/engine/browser.ts`) | Headless rendering with all traffic routed through our resolver. |
| cheerio, robots-parser | MIT | **Libraries** | HTML parsing, robots.txt. |
| vazirmatn | OFL-1.1 | **Font, served locally** | No Google Fonts / CDN. |
| hatamiarash7/CheckFiltering | MIT | **Adopted** block IP list (10.10.34.34-36) | The tool is DNS-only and defaults to 8.8.8.8, so it is not run. |
| mafalamanero/blocking-fingerprints | no license file found | **Adopted** the Iran (OONI) signature strings only | 10.10.x iframe, peyvandha.ir, internet.ir block pages. |
| Danialsamadi/iran-internet-monitor | - | Idea + TIC resolver address | |
| louislam/uptime-kuma | MIT | Idea: interval + backoff + N failures before "down" | |
| dgtlmoon/changedetection.io | Apache-2.0 | Idea: content hash to detect change/duplicates | |
| bootmortis/iran-hosted-domains | MIT | **Data** (`domains.txt`) | |
| chocolate4u/Iran-v2ray-rules | GPL-3.0 | **Data** (`geosite.dat`, IR categories) | Mind GPL if you redistribute the bundle. |
| MiravaOrg/Mirava | Apache-2.0 | **Data** (`mirrors_list.yaml`) | |
| iran.chabokan.net | site | **Data** (mirror/tool links) | |
| radio.9craft.ir | site | Added as a source; it is a music radio app, not a link directory | |
| HaniehPoostchi/persian_ner (ARMAN) | CC-BY-4.0 | **Data**, dictionary enrichment | Entities only; no model at runtime. |
| github-linguist/linguist | MIT | **Data**, language names | |
| hugovk/top-pypi-packages | MIT | **Data**, package names | |
| yacy/yacy_search_server | GPL-2 | Not used | Java, P2P by default, own index; no Working/Unknown/Filtered verdicts, no Persian tag overrides. |
| scrapy, scrapy-playwright, crawl4ai | BSD / Apache | Not used | Would be a second engine beside the app; crawl4ai targets LLM pipelines/cloud. |
| adbar/trafilatura | Apache-2.0 | Not used | Keeps main article text only; directory listings and nav links matter here. |
| pourmand1376/PersianCrawler | - | Not used | Hand-written CSS selectors per news site. Sectioning here uses heading ids. |
| P1shi/IR-Dns-Scanner | - | Not used | A list of ~7.8k scanned IPs of unknown trust. |
| GhostFlagged/IrWatch | - | Not used | Certificate-log .ir snapshots; not one of your sources. |
| Ali-F-Harandi/awesome-iran | - | Not used automatically | Not in your source list; you may add it as a source. |
| superagents-lab/jev-search | - | Not used | Depends on external decision services. |
| yt-dlp PR 18128, smart-dl, AparatChi | - | Not used | Downloaders; this app never downloads files. |
| python-bale-bot, ArchiveBox | - | Not used | No bot needed; only page text is stored. |
| margani/netcheck | - | **Not found (404)** | |

## Written from scratch, and why
- Verdict rules (Working / Unknown / Unreachable / Filtered): no existing tool implements "never report dead if it opens".
- Best-first, pausable frontier stored in the database.
- A ~30 line reader for `geosite.dat` (protobuf), to avoid a schema compiler for two fields.

## Deviation from the request
**PostgreSQL full-text search is used instead of SQLite FTS5**, because this project's
platform provides PostgreSQL + Drizzle. The table design is the same (pages, links,
check_history, tags, user_overrides).

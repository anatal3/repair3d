# What was reused, and what was not

Every repository in the brief was cloned and its README and relevant source read on 31 Dec 2026, except
`margani/netcheck`, which is no longer public.

## Used as they are

| Need | Project | Licence | How |
| --- | --- | --- | --- |
| DNS through domestic resolvers | projectdiscovery/dnsx 1.3.1 | MIT | one run per resolver, so disagreement between resolvers is visible |
| Is a site open? | projectdiscovery/httpx 1.13.1 | MIT | http and https, with and without www, redirects, timing, body |
| Reading pages and links | projectdiscovery/katana 1.9.0 | MIT | exact batches, one host at a time |
| Last check, JavaScript sites | Playwright 1.66.1, Chromium headless shell | Apache-2.0, BSD | real browser, no stealth |
| Tagging | WojciechMula/pyahocorasick 2.3.1 | BSD-3 | automaton saved to disk, loads in about 2.5 s |
| HTML parsing | selectolax 1.0.2 (Lexbor) | MIT | tolerant of broken HTML |
| Storage and search | SQLite with FTS5 | public domain | as requested |
| Interface | Next.js, Vazirmatn font | MIT, OFL | font is served from the laptop |

Findings from reading their source that changed the design:

- httpx, dnsx and katana all fall back to 1.1.1.1 and 8.8.8.8 when `-r` is missing, and check for updates without `-duc`.
  The wrapper always passes both, and refuses to start a tool when no domestic resolver is available.
- katana damages windows-1256 pages (old Persian sites). Such pages are read again with httpx, which decodes them.
- `katana -d 0` prints nothing. Depth 1 with a scope limited to the given addresses reads exactly one batch and reports
  every link it sees, which is what makes pause and resume exact.

## Adapted code or data

| Part | Source | Licence |
| --- | --- | --- |
| Persian character tables | roshan-research/hazm | MIT |
| Filtering page signatures | mafalamanero/blocking-fingerprints (Iran entries) | no licence file; only the patterns were used |
| Filtering address rule | hatamiarash7/CheckFiltering | MIT |
| Growing re-check intervals | idea from louislam/uptime-kuma | MIT |
| Change detection by content hash | idea from dgtlmoon/changedetection.io | Apache-2.0 |

## Initial database

| Source | Entries used | Note |
| --- | --- | --- |
| bootmortis/iran-hosted-domains | 126,693 | MIT |
| chocolate4u/Iran-v2ray-rules | 57,559 compared | GPL-3.0; almost entirely contained in the list above, used to raise priority. Its Iran address ranges are in `data/seed/ir-cidr.txt` |
| MiravaOrg/Mirava | 85 | Apache-2.0, package mirrors with descriptions |
| iran.chabokan.net | 26 links | page is also read live during a shutdown |
| radio.9craft.ir | 1 | it is an online radio, not a list of sites |
| Ali-F-Harandi/awesome-iran | 556 | addresses, names and tags; the project has no licence file |
| GhostFlagged/IrWatch | not used | raw certificate log, no licence, mostly subdomains |

## Dictionary (720,000 terms)

hazm word list (MIT), Persian Wikipedia titles (CC BY-SA 4.0), Princeton WordNet 3.1, Stack Overflow tag names
(CC BY-SA 4.0), PyPI package names, and named entities from `mansoorhamidzadeh/Persian-NER-Dataset-500k` (Apache-2.0).
Weights come from how rare a term is in `HooshvareLab/pn_summary` (MIT), 93,000 Persian news articles.

## Read and not used

| Project | Why |
| --- | --- |
| yacy/yacy_search_server | Covers crawling and indexing, but needs Java 17 and is peer-to-peer by default. It has no notion of filtered, unknown or unreachable, no permanent user decisions and no Persian normalization. Changing that would be more work than this engine. GPL-2.0 |
| unclecode/crawl4ai | Ships stealth and anti-detection packages and an LLM client, which conflicts with "no bypassing" |
| scrapy, scrapy-playwright | Good, but a second crawler next to katana |
| adbar/trafilatura | Removes menus, tables and link lists on purpose. A package folder is listed exactly there |
| P1shi/IR-Dns-Scanner | GPL-3.0 scanner for thousands of open resolvers; a short checked list is enough and politer |
| Danialsamadi/iran-internet-monitor | Monitoring site; its resolver list confirmed ours |
| pourmand1376/PersianCrawler | Eight site-specific spiders from 2023; confirmed that no generic sectioning code exists to reuse |
| yt-dlp PR 18128, smart-dl, AparatChi, python-bale-bot | Would add Aparat or Bale as discovery sources, which the brief does not allow |
| ArchiveBox | Heavy; the engine already stores text, HTML and links of every page |
| superagents-lab/jev-search | Depends on external services; ideas only, nothing taken |

## Written from scratch, and why

- **Shutdown detection.** No listed tool proves international access without DNS lookups or HTTP requests abroad.
- **Persistent queue.** katana resumes by target, not by page, so exact pause and resume needs its own queue.
- **robots.txt rules.** Python's standard parser ignores wildcards.
- **Verdict rules.** No project combines Iranian filtering pages, challenges, logins and partial loads.

# What was reused, adapted and rejected

Every repository in the brief was cloned and its source read, except
`margani/netcheck`, which GitHub reports as missing or private.

## Used as a tool or library

| Project | Licence | Used for |
|---|---|---|
| projectdiscovery/dnsx | MIT | first DNS look at many names |
| projectdiscovery/httpx | MIT | opening addresses, quick and patient rounds |
| projectdiscovery/katana | MIT | links inside the script files of JavaScript-only pages |
| scrapy/scrapy | BSD-3 | the deep crawl: throttling, robots.txt, retries, redirects |
| scrapy-plugins/scrapy-playwright | BSD-3 | pages that are drawn by scripts, during the crawl |
| microsoft/playwright, Chromium | Apache-2.0, BSD | last attempt before "no answer" |
| adbar/trafilatura | Apache-2.0 | article text, so that menus do not become tags |
| WojciechMula/pyahocorasick | BSD-3 | matching 100,000 phrases in one pass |
| rthalley/dnspython | ISC | asking all domestic resolvers at once |
| SQLite FTS5 | public domain | the index |
| Vazirmatn, Lalezar | OFL 1.1 | fonts, stored in the project |

## Adapted: rules, tables and ideas

| Project | What was taken |
|---|---|
| roshan-research/hazm (MIT) | the character table for ی/ي, ک/ك and half-spaces |
| mafalamanero/blocking-fingerprints | the published patterns for Iran's filtering page (no licence file; facts only) |
| hatamiarash7/CheckFiltering (MIT) | the DNS test, widened from three addresses to 10.10.34.0/24. It defaults to 8.8.8.8, so it could not be used directly |
| Danialsamadi/iran-internet-monitor (MIT) | the list of Iranian address ranges; the warning that middleboxes accept any connection, which is why the connectivity check validates certificates |
| unclecode/crawl4ai (Apache-2.0) | scoring links by the search term |
| louislam/uptime-kuma (MIT) | a separate, growing retry interval for sites that do not answer |
| dgtlmoon/changedetection.io (Apache-2.0) | comparing content hashes, so unchanged pages are not indexed again |

## Data in the initial database and the dictionary

| Source | Licence | Contribution |
|---|---|---|
| bootmortis/iran-hosted-domains | MIT | 127,068 names |
| chocolate4u/Iran-v2ray-rules | GPL-3.0 | 57,556 names, nearly all also in the list above |
| MiravaOrg/Mirava | Apache-2.0 | package mirrors and domestic resolvers |
| Ali-F-Harandi/awesome-iran | "feel free to adapt and share" | 556 described and tagged sites |
| iran.chabokan.net | public page | 30 links, some of them deep mirror addresses |
| radio.9craft.ir | public page | itself and one link. It is a radio player, not a directory |
| Persian Wikipedia titles | CC BY-SA 4.0 | tag phrases, kept only if Persian news uses them |
| pn_summary (Hugging Face) | MIT | the news text used for that test |
| ARMAN (CC BY 4.0), ParsTwiNER | see left | names of people, places and organisations |
| linguist, top-pypi-packages, npm-high-impact, Debian | names only | software names |

## Read and not used

| Project | Why |
|---|---|
| yacy/yacy_search_server | Needs Java 17, stores in Solr rather than SQLite, contacts foreign seed lists by default, and has neither filter detection nor Persian normalisation |
| katana as the main crawler | Its "priority" order favours shallow pages and words such as admin and login, not the search term. It also keeps no memory of pages between searches |
| crawl4ai as a library | Brings LLM clients and anti-detection packages |
| pourmand1376/PersianCrawler | Builds archive addresses from dates, which is guessing paths |
| P1shi/IR-Dns-Scanner | Its list holds many consumer addresses, probably home routers |
| GhostFlagged/IrWatch | No licence; a certificate-log dump aimed at vulnerability hunting |
| superagents-lab/jev-search | Relies on external services |
| yt-dlp, smart-dl, AparatChi, python-bale-bot, ArchiveBox | Downloading and archiving are not part of the brief |

## Written here, and why

| Part | Reason |
|---|---|
| Gateway (`egress.py`) | One place has to resolve names, apply the gate, refuse foreign services and keep the log. A general proxy would need all of that added as a plug-in, in a process without access to the gate |
| Verdict rules (`classify.py`) | No project separates "working but broken" from "answers but unreadable" |
| Crawl queue (`spider.py`) | Scrapy's disk queue is only written on a clean exit; a power cut would lose the search |
| Connectivity gate (`netgate.py`) | Existing checkers rely on Google, Cloudflare or foreign APIs |
| Interface | Specific to this program |

# What was reused, and why

Every repository in the request was cloned, except one that is not public. For those listed under "run" and "adapted"
the relevant source was read; the ones set aside were judged from their README, options and the code in question.
Licences are as stated in each repository.

## Run as they are

| Project | Licence | Used for |
|---|---|---|
| projectdiscovery/httpx 1.13.1 | MIT | opening sites, robots.txt, checking page files |
| projectdiscovery/dnsx 1.3.1 | MIT | bulk DNS lookups before the first look at a batch |
| projectdiscovery/katana 1.9.0 | MIT | fetching pages of a deep search, with its per-host rate limit |
| Playwright 1.66 + Chromium | Apache-2.0 / BSD | pages that plain HTTP cannot read, Bertina's results |
| WojciechMula/pyahocorasick 2.3.1 | BSD-3 | tag matching, automaton saved on disk |
| adbar/trafilatura 2.4, courlan 1.5 | Apache-2.0 | main text for summaries and tags, URL clean-up |
| scrapy/protego 0.7 | BSD-3 | robots.txt rules |
| dnspython 2.9, lxml 6.2 | ISC / BSD | DNS inside the gateway, HTML parsing |
| SQLite FTS5 | public domain | the search index |

## Adapted code and data

| Project | Licence | What was taken |
|---|---|---|
| roshan-research/hazm | MIT | character map, stop words, word list. The package itself needs NLTK and gensim, so only the data is used |
| hatamiarash7/CheckFiltering | MIT | filtering by DNS answer, widened from three addresses to 10.10.34.0/24 |
| mafalamanero/blocking-fingerprints | none stated | the Iran signatures (iframe to 10.10.x.x, peyvandha.ir, internet.ir), as facts, not code |
| iamnotmamad/begard-search-engine | MIT | crawl-trap rules, ported from Rust; its Persian site list |
| unclecode/crawl4ai | Apache-2.0 | idea: best-first order by keyword |
| Ali30mhi/rahyab | MIT | idea: probe several places in parallel to detect a shutdown; its mirror list |
| Danialsamadi/iran-internet-monitor | MIT | idea: a test address that must never answer reveals networks that intercept TCP |
| louislam/uptime-kuma | MIT | idea: "pending" before "down", growing re-check intervals |
| dgtlmoon/changedetection.io | Apache-2.0 | idea: skip pages whose text checksum did not change |
| pourmand1376/PersianCrawler | MIT | idea: use a site's own breadcrumb as the section |

## Initial database (135,376 sites)

| Source | Licence | Note |
|---|---|---|
| bootmortis/iran-hosted-domains | MIT | the bulk of the list; its advertising list is excluded |
| chocolate4u/Iran-v2ray-rules | GPL-3.0 | adds no new name; entries found in both lists are checked earlier |
| MiravaOrg/Mirava | Apache-2.0 | mirrors, and the domestic DNS servers |
| Ali-F-Harandi/awesome-iran | "feel free to adapt and share" | names and descriptions |
| iran.chabokan.net, radio.9craft.ir | web pages | links; more domestic DNS servers |

## Dictionary (297,383 terms)

hazm words; organisations, places and products from `mansoorhamidzadeh/Persian-NER-Dataset-500k` (Apache-2.0);
GitHub topics (`github/explore`, CC-BY-4.0); Stack Overflow tags (CC BY-SA 4.0); popular PyPI names
(`hugovk/top-pypi-packages`); Debian package names; SCOWL English words. Names of persons were left out on purpose.
The two suggested Hugging Face collections hold chat, Telegram and raw web text, which are no source of keywords.

## Read and not used

| Project | Why |
|---|---|
| yacy/yacy_search_server | needs Java, joins a worldwide peer network by default, has no notion of a filtering page, tags or per-tool DNS |
| scrapy/scrapy, scrapy-playwright | good crawler, but katana already fetches and the queue must live in SQLite next to the index |
| abhinavsingh/proxy.py | resolves DNS synchronously and tries one address only, so one slow resolver would stall all sites |
| P1shi/IR-Dns-Scanner, forghani77/ir-resolvers | about 7,800 open resolvers found by scanning; not public services |
| GhostFlagged/IrWatch | names from certificate logs, many never published; conflicts with "no guessing names". No licence |
| ArchiveBox/ArchiveBox | a separate application with its own database; pages are already stored here with text and HTML |
| yt-dlp PR 18128, smart-dl, AparatChi | download videos; nothing in the request downloads files |
| python-bale-bot | needs a bot account; public Bale pages are read like any other page |
| superagents-lab/jev-search | depends on outside services, as you noted |
| margani/netcheck | not publicly accessible, so it could not be read |

## Written for this project

- **Gateway** (`egress.py`): one door for all tools. Nothing found resolves asynchronously through a fixed list of
  resolvers, retries other addresses and closes on command.
- **Crawl queue and verification lanes** (`crawl.py`, `verify.py`): they join the tools above. katana's resume file
  holds its starting URLs, not a prioritised queue, so an exact pause needs its own table.
- **Classifier** (`classify.py`): "filtered", "unknown" and "working but incomplete" are specific to this request.
- **Interface** (`src/`).

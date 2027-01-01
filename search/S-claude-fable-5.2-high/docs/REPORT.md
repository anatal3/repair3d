# Report

## 1. What is reused

Read from source before writing code. "Used" means it runs or its data is inside.

| Project | Licence | Decision |
|---|---|---|
| projectdiscovery/dnsx 1.3.1 | MIT | **Used.** Skims large batches, one run per domestic resolver |
| projectdiscovery/httpx 1.13.1 | MIT | **Used.** All site checks: https/http, with and without www, two rounds |
| projectdiscovery/katana 1.9.0 | MIT | **Used** for links that only JavaScript produces. Not the main crawler: its queue cannot be ordered by your term, and its resume refuses a crawl whose limits changed |
| scrapy 2.20 | BSD-3 | **Used.** The deep crawler: downloading, retries, robots.txt, per-host throttling |
| scrapy-playwright, Playwright + Chromium | BSD-3, Apache-2.0 | **Used.** Pages that need JavaScript, and the last round of a site check |
| adbar/trafilatura | Apache-2.0 | **Used.** Article text without menus, for cleaner tags |
| pyahocorasick | BSD-3 | **Used.** Tagging; the automaton is stored on disk |
| SQLite FTS5, dnspython, lxml, w3lib | public domain, ISC, BSD | **Used** |
| roshan-research/hazm | MIT | **Data used:** letter table, noun list, stop words. The package itself needs nltk, crfsuite and huggingface-hub |
| unclecode/crawl4ai | Apache-2.0 | **Patterns adapted** from its anti-bot detector. Not a dependency: it installs stealth browsers and LLM clients |
| hatamiarash7/CheckFiltering | MIT | Its three filtering addresses; the whole /24 is used, as you specified |
| mafalamanero/blocking-fingerprints | none | No licence, so the file is not copied. The Iran facts in it come from OONI (iframe to 10.10.x, `internet.ir/1-2`, `peyvandha.ir/1-2`, `d0::11`) and are written anew |
| Danialsamadi/iran-internet-monitor | MIT | Idea used: dial 192.0.2.1 to notice a network that fakes TCP answers |
| louislam/uptime-kuma | MIT | Idea used: one failed round makes a working site "unstable", not dead |
| dgtlmoon/changedetection.io | Apache-2.0 | Idea used: whitespace-blind checksum to skip unchanged pages |
| P1shi/IR-Dns-Scanner | GPL-3.0 | Not used: about 7,850 open resolvers whose owners are unknown |
| yacy/yacy_search_server | GPL-2.0+ | Rejected as the whole engine: its intranet mode accepts private addresses only, its default mode starts from foreign peers, it has no filtered/unknown/unreachable logic, and it needs Java |
| pourmand1376/PersianCrawler | MIT | Read. Its section numbers are fixed per news site, so nothing carried over |
| jev-search | MIT | Idea only: each source is a separate lane, and one failing does not stop the others |
| yt-dlp PR 18128, smart-dl, AparatChi, python-bale-bot, ArchiveBox | various | Out of scope: they download media, archive or send messages. The yt-dlp request was closed without merging |
| margani/netcheck | – | Could not be read: the repository is private or deleted |

**Initial database** (127,299 sites, all "unverified"): bootmortis/iran-hosted-domains (MIT, ad servers removed),
chocolate4u/Iran-v2ray-rules (GPL-3.0; also the Iranian IP ranges), MiravaOrg/Mirava (Apache-2.0, with package types as tags),
awesome-iran (no licence: address and name only), and the two pages you named (`engine/seed/extra-sites.tsv`):
iran.chabokan.net is a real directory, and its 22 links and mirror addresses are in; radio.9craft.ir is an online radio,
not a directory, so the radio itself and its one outward link are in. Both stay registered as sources and are read again during a shutdown. IrWatch has no licence either and is left out;
`tools/build_seed.py --with-irwatch` adds its names for personal use.

**Dictionary**: hazm nouns, Persian Wikipedia titles that occur in the pn_summary news corpus (CC BY-SA 4.0; MIT),
WordNet nouns, PyPI and Debian package names, three MIT datasets from Hugging Face (brands, medicines, food), and the
named entities of the ARMAN corpus from its authors' own release (CC BY 4.0). 244,307 terms in all.
ParsTwiNER and the hezarai copy of ARMAN state no licence and are not included.

**Mirava's "local" DNS list contains foreign servers** (OpenDNS, NextDNS and others). Only addresses inside Iranian
ranges are used, and this is checked again at every start. Four more resolvers come from Chabokan's page (Asiatech and 01),
thirteen in all.

### Written for this project, and why

- **The gateway** (`gateway.py`). Every tool has to use the same domestic DNS, obey the same rules and be logged. The
  closest existing proxy, proxy.py, fixes the connect timeout at 10 seconds, tries one address per site and cannot say why a connection failed.
- **The shutdown detector** (`guard.py`). Nothing found separates "international" from "domestic" when the network fakes TCP answers.
- **The verdict rules** (`classify.py`), the crawl order and two-phase recording (`spider.py`), and the interface.

## 2. Every outgoing connection

| Who | Where to | When |
|---|---|---|
| Detector | TLS handshake only, no request, to: www.wikipedia.org 185.15.59.224, www.debian.org 128.31.0.62, www.heise.de 193.99.144.85, archive.org 207.241.224.2, ubuntu.com 185.125.190.20, www.gnu.org 209.51.188.116, www.uni-heidelberg.de 129.206.13.71 | every 20 s; every 4 s during a job |
| Detector | TCP to 192.0.2.1:443, an address that belongs to nobody | once per start |
| DNS (engine, dnsx, httpx, katana) | the listed domestic resolvers, and the system's own if they are domestic | with the detector, and for each site |
| httpx, Scrapy, Chromium, katana | only 127.0.0.1 (the gateway) | – |
| Gateway | the sites being checked or crawled, Bertina, and the pages and search pages you add | only while a shutdown is proven |
| Interface | nothing | – |
| A source checkout with no runtime | github.com, pypi.org and cdn.playwright.dev, for the pinned engine runtime | once, at first start; never in an installed copy |

Contacting foreign addresses is the only way to learn whether they can be reached, so the detector is the one exception to
"nothing foreign". The gateway refuses Google, Cloudflare, CDNs and similar services (`foreign-services.txt`), private
addresses, and page assets hosted outside Iran. «اتصال‌ها» shows all of it live. `docs/ACCEPTANCE.md` lists what a packet capture saw.

## 3. Limitations

**Not tested on the real thing**

- No test ran inside Iran, or on Ubuntu or your ZBook. The bundle was built, installed and started without any network on
  Debian 12; the systemd service, the menu entry and the AppArmor step of `install.sh` were not exercised.
- Bertina does not answer the build machine. Through a separate fetch I could see that it sends its results after the first
  part of the page, but not the results themselves. So the app reads the whole response, and when that holds fewer than five
  outside links it opens the page in the browser and keeps the longer list. This path is tested on a mock, not on Bertina.
  Run one search early and check on the Sites page that «جستجوی برتینا» shows results.
- The filtering rules are tested on copies of the known pages. A new kind of filtering page would show as Working or Unknown
  until a rule is added to `classify.py`.

**Shutdown detector**

- Two of seven foreign addresses must answer for "international". If the state allows two of them through during a shutdown, the
  app will refuse to record; remove them from `anchors` in `data/settings.json`.
- Those addresses can change over the years. If most do, a normal day would look like a shutdown. Check «اتصال‌ها» now and then.

**Verdicts**

- A site cut off after its name is sent looks filtered but cannot be proven so. It is listed as Unreachable with that reason.
- Sites on addresses outside Iran are skipped by the first quick sweep and get the full check later, so they stay "unverified" longer.
- The first sweep of 127,299 sites will take many hours (estimated, not measured). Sites related to your search are always taken first.
- Anti-bot pages are never waited out, so some sites your own browser opens will show as Unknown. Use «کارکننده است».

**Search and tags**

- "Not found" covers the pages scanned, and the interface says how many.
- robots.txt is obeyed, so parts of some mirrors stay closed. You can turn this off in Settings.
- HTML is read up to 60 MB per page. Larger pages are marked as partly read.
- From a list of more than 5,000 links, every name is indexed, but only links naming your term and 5,000 others are opened.
- A page that never finishes loading counts as Working but may not get indexed.
- Files are never opened: a file is found by its name or address, not by what is inside it.
- At most 80 pages per search are rendered with the browser. Links that appear only after a click are missed.
- «کتاب خانه» (with a space) also finds «کتابخانه», but not the other way round. The half-space forms are matched both ways.
- Tags come from word counts, not understanding. Expect some odd ones.
- Deleting a site covers that host, not its subdomains.
- Aparat and Bale get no special treatment.

**Security**

- The installed app answers only under `localhost` or `127.0.0.1`, and refuses writes that come from another site's page.
  It has no password: anyone who can use your desktop session can use it.
- Chromium runs in its own sandbox when the system allows it. On Ubuntu 23.10 and later that needs the AppArmor profile
  `install.sh` offers; without it the browser still works, but unprotected.

# Jostar (جُستار): search for the domestic network during a shutdown

## Install on the laptop (no internet, no root)

1. Before a shutdown, copy `dist/jostar-offline.tar.gz` to the laptop. `./pack.sh` rebuilds it on a connected machine.
2. `tar -xzf jostar-offline.tar.gz && cd jostar && ./install.sh`
3. `./start.sh`, then open http://localhost:3000

Needs 64-bit Ubuntu with Python 3.10 to 3.14 (already part of Ubuntu). Your data is `var/jostar.sqlite3`; reinstalling keeps it.

## What is reused

| Part | Project | Use |
|---|---|---|
| Bulk DNS and HTTP checks | ProjectDiscovery dnsx 1.3.1, httpx 1.12.0 (MIT) | bundled programs, always with `-r` and `-duc` |
| Crawling HTTP, DNS | python-httpx / httpcore (BSD), dnspython (ISC) | connects only to addresses from the chosen resolvers |
| JavaScript pages | Chromium headless shell + Playwright (Apache-2.0) | last attempt; has no network of its own, each request passes through the crawler |
| Main text for tagging | trafilatura (Apache-2.0), lxml (BSD) | library |
| Tags | pyahocorasick (BSD-3) | library; automaton is built at install and kept on disk |
| Index | SQLite FTS5 | built into Python |
| Filter fingerprints | mafalamanero/blocking-fingerprints | the Iranian entries |
| Initial database | bootmortis, Chocolate4U, Mirava, IrWatch, awesome-iran | snapshots in `offline_bundle/initial` |
| Dictionary | hazm word list (MIT), WordNet, Persian Wikipedia titles, top PyPI names | `offline_bundle/dictionary.tsv` |
| Font | Vazirmatn (OFL) | served locally |

Considered and not used (judged from their documentation, not a full source review):

- **katana**: in `engine/test_leaks.py` it queried the system DNS (8.8.8.8 there) even with `-r`. Chromium covers script-made links.
- **YaCy**: its index has no four-way status, filter detection, permanent overrides or exact-section results; adding them means changing a large Java code base. Peer-to-peer is also on by default.
- **Scrapy, scrapy-playwright, Crawl4AI**: their queues cannot be tied to the shutdown gate, resolver pinning and the SQLite index without replacing most of them.
- **CheckFiltering**: compares three fixed addresses and defaults to 8.8.8.8. The whole 10.10.34.0/24 range is checked here instead.
- **hazm** as a library: needs Python 3.12+; only its word list is used and normalisation is a short function.
- **IR-Dns-Scanner** (GPL-3): a list of open resolvers found by scanning; Mirava's named domestic services are used instead.
- **iran-internet-monitor** (MIT): its notes on the January 2026 whitelist led to the rule that two foreign sites must answer.
- **uptime-kuma, changedetection.io**: only the idea of re-checking with growing intervals.
- **PersianCrawler**: selectors for four fixed news sites.
- **yt-dlp, smart-dl, AparatChi, python-bale-bot, ArchiveBox**: video, chat and archiving are not part of this version. Their code was not reviewed.
- **margani/netcheck**: not publicly available when this was written.

Own code: the gate, the status decision, the resumable queue, the overrides and the interface.

## How a status is decided

Every site is tried over http and https, with and without `www`, in two rounds, with all resolvers, a second HTTP program and finally Chromium.
**Working** wins as soon as one way opens. **Unreachable** is given only if every way stayed silent and the line itself is still up; it is retried after 10, 20, 40… minutes (12 hours at most).

## Outgoing connections

While running: the configured domestic DNS servers, domestic sites, Bertina, and every ~45 seconds a TLS handshake (no page request) with six foreign sites to detect international access: wikipedia.org, debian.org, archive.org, home.cern, openbsd.org, postgresql.org. Two of them must answer to count as international.
`docs/leak-report.json` shows what was contacted when every address in the world was routed to a listener. The live list is under گزارش.

While preparing this bundle (not repeated by the app): GitHub, Hugging Face (search only), PyPI, npm, nodejs.org, Playwright's download server, Debian packages, dumps.wikimedia.org, hugovk.dev.

## Limits

- Tested with mock sites only. The real Iranian network, Bertina's real result page, iran.chabokan.net and radio.9craft.ir could not be reached from the build machine. The last two are in the database as starting pages and their lists are extracted at first contact.
- Tested on Debian 12 with Python 3.11. Packages for Ubuntu's Python versions are included and resolve, but were not run on Ubuntu or on the ZBook.
- If Ubuntu lacks Chromium's libraries, bundled copies are used; they need Ubuntu 24.04 or newer. Without Chromium, script-only sites show as Unknown.
- If international access returns during a crawl, pages can still be saved until the next check, about a minute.
- Certificates are not verified, so an expired one never makes a site "dead".
- New hosts outside `.ir` are opened only if they have an Iranian address (Chocolate4U ranges).
- Files are never downloaded: names and links are searchable, the text inside PDFs is not.
- `robots.txt` is respected by default (can be switched off in settings); skipped pages are counted.
- Tags come from a dictionary, not from understanding the page, so some will be wrong.

## Tests

    export PYTHONPATH=var/python
    python3 engine/test_acceptance.py                       # docs/acceptance-report.json
    unshare -rn python3 engine/test_leaks.py                # docs/leak-report.json
    unshare -rn python3 engine/test_e2e.py /unpacked/jostar # docs/e2e-report.json

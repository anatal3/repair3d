# جستجوی اینترانت — Shutdown-only intranet search

A local Persian (RTL) web app that finds, verifies, tags and searches the sites that
really open during an international internet shutdown. Reuse decisions:
[docs/REUSE.md](docs/REUSE.md).

## Install (Ubuntu, x86_64)

1. **Before the shutdown**, on a connected machine or VM with the *same Ubuntu release*:
   `bash scripts/make-bundle.sh`
2. Copy `intranet-search-bundle.tar` to the laptop, unpack, run `./install.sh`
   (no network needed).
3. Open <http://127.0.0.1:3000>.

Re-run step 1 now and then to refresh the lists.

## استفاده
- **جستجو**: فقط عبارت را بنویسید (مثلاً `pytorch`). نتیجه‌ی نمایه فوری است و کاوش عمیق در پس‌زمینه ادامه دارد (مکث / ادامه).
- **پایگاه سایت‌ها**: همه‌ی سایت‌ها و وضعیتشان، دکمه‌ی «بررسی همین حالا».
- **منابع**: افزودن نشانی یا صفحه‌ی فهرست.
- **حذف**، **برچسب اشتباه** و **علامت‌گذاری سالم** دائمی هستند.

## Verdicts
| Status | Meaning |
|---|---|
| Working | The site's own content opened in any way. Flags: slow, incomplete, bad certificate. |
| Unknown | Something answered but content is unreadable: CAPTCHA, anti-bot, login, 4xx/5xx, connection accepted with no page. |
| Unreachable | Nothing answered on http/https, with/without www, all resolvers, short and long timeouts, Chromium and httpx. Kept and re-checked. |
| Filtered | 10.10.34.x address, filtering redirect or injected iframe (even with HTTP 200). |

A site that used to open is downgraded only after **three** failed rounds. Quick checks
made while crawling never record "Unreachable". "Mark as working" overrides everything.

## Every outgoing connection
| What | Where | When |
|---|---|---|
| DNS | the system resolver and the configured domestic resolvers (217.218.127.127, 217.218.155.155, 185.98.113.113, 185.98.114.114). Known foreign resolvers are refused, including as the system resolver. | before fetching |
| Own-network check | a DNS question for `search.bertina.ir` to the same resolvers | when a lookup fails everywhere, or after 15 s of silence |
| HTTP(S) GET | sites in your database, links found on verified pages, your sources, `search.bertina.ir` | checks and searches |
| Sub-requests (Chromium) | same site or `.ir` hosts only, GET only | JavaScript pages |
| httpx / dnsx / katana | the same sites, explicit resolvers, `-duc` (no update check) | second opinion / JS links |
| **Connectivity probe** | TLS handshake only, no data: **1.1.1.1, 9.9.9.9, www.wikipedia.org, www.debian.org, www.kernel.org** on port 443 | at most every 30 s |

Links to well-known foreign platforms (Google, YouTube, Instagram, GitHub, public CDNs,
Wikipedia and others; list in `src/engine/url.ts`) are never contacted or added. The list
is **not exhaustive**: a verified page can link to some other foreign host, and the app
will then try to resolve and open it (during a real shutdown that attempt simply fails).

The probe is the one deliberate contact with foreign addresses: international
connectivity cannot be detected without trying to reach something abroad.

Seen while tracing system calls: dnsx, httpx and Chromium call `connect()` on a **UDP**
socket to `2001:4860:4860::8888` (a Google address) to ask the kernel for a local
route. A UDP `connect()` sends no packet and none was captured, but the test machine had
no IPv6 route. Turn off "httpx / dnsx / katana" and "headless browser" to avoid it.

The "Open" button uses *your* web browser, which makes its own connections. Before the
shutdown, `make-bundle.sh` downloads from GitHub, nodejs.org, the Ubuntu archive, PyPI,
npm and the Playwright CDN. The app never does.

If port 3000 is taken: `PORT=3200 ./install.sh`.

## Limitations (please read)
- **PostgreSQL full-text search is used instead of SQLite FTS5** (platform constraint).
- **Never run against real Iranian sites or a real shutdown.** Bertina, Chabokan and
  the domestic resolvers did not answer from the development machine. Bertina's page is
  filled in by JavaScript; its parser was tested with a mock page only.
- `make-bundle.sh` and `install.sh` were executed end to end on **Debian 12**, the installer
  with all outgoing traffic blocked. They were **not** run on Ubuntu or on the ZBook.
  The bundle is about 1.8 GB.
- A shutdown was simulated with the installed app, a firewall, a real local DNS server and
  mock HTTPS sites. That is still not a real shutdown.
- If no resolver answers at all, the app assumes your own network is down: it pauses,
  records nothing and continues by itself when DNS returns.
- Verdicts are heuristics. A new block page design may read as Working or Unknown; a tiny
  real page containing a CAPTCHA widget may read as Unknown.
- "Never falsely dead" cannot be guaranteed: a site down for three rounds, or one that
  only answers very rarely, will show as Unreachable. IPv6-only sites are not supported.
- Expired or self-signed certificates are accepted and flagged; this is read-only public
  content, but treat such pages with care. Old TLS 1.0 is allowed for the same reason.
- The initial database has ~127,000 domains, mostly unverified. A full first pass takes
  days; many entries are not websites.
- robots.txt is respected below the home page; per-host delay and Retry-After are honoured.
  Logins, CAPTCHAs and anti-bot checks are never bypassed; files are never downloaded.
- Search matches whole words (and URL words). No stemming.
- Folder listings larger than 8 MB (e.g. a full PyPI index) are read only partly.
- The connectivity result is cached for 30 s, so a few records may be written right after
  the international link returns. If all five probes are blocked while the internet is
  otherwise open, the app will think there is a shutdown.
- radio.9craft.ir appears to be a music radio app, not a link directory.
- httpx, dnsx and katana are used only when the binaries are in `vendor/bin`,
  `INTRANET_BIN_DIR` or `PATH` (the bundle installs them). The Status tab shows which are
  found. Without them there is less second-opinion coverage before "Unreachable".
- Tagging is dictionary-only (~7,500 terms), so some tags will be wrong: use "Wrong tag".
- The app has no password; it must stay bound to 127.0.0.1.

## Development
```
npx tsx scripts/build-seed.ts          # rebuild data/seed.tsv.gz (connected)
python3 tools/build_dictionary.py      # rebuild data/dictionary.tsv (connected)
INTRANET_BIN_DIR=vendor/bin npx tsx tests/acceptance.ts
```
Tests use a temporary `<db>_test` database and local mock sites.

## Data credits
bootmortis/iran-hosted-domains (MIT) · Chocolate4U/Iran-v2ray-rules (GPL-3.0) ·
MiravaOrg/Mirava (Apache-2.0) · iran.chabokan.net · ARMAN NER corpus, H. Poostchi et al.
(CC-BY-4.0) · github-linguist (MIT) · top-pypi-packages (MIT) · OONI fingerprints via
mafalamanero/blocking-fingerprints · hazm (MIT).

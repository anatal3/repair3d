# Every outgoing connection

The page «اتصال‌ها» in the program shows these live. `scripts/audit-connections.sh`
checks them from outside, by tracing system calls.

## While the program runs

| Who | Where to | When | Can it be avoided? |
|---|---|---|---|
| Connectivity check | `www.debian.org`, `www.openbsd.org`, `www.postgresql.org`, `www.netfilter.org`, `www.vim.org`, port 443 | every 45 s in a shutdown, every 20 s otherwise | **No. These are the only foreign addresses contacted.** Without trying, nothing can tell that the link is cut. It is a TLS handshake only: no page is requested. They are the projects' own servers, not Google, a DNS service, a CDN or an API |
| Connectivity check | `www.aparat.com`, `www.digikala.com`, `www.irna.ir`, `www.shaparak.ir`, `divar.ir`, `search.bertina.ir`, port 443 | same, if the foreign hosts are silent | No. It separates "cut off" from "this laptop is offline" |
| DNS (engine and dnsx) | the domestic resolvers on the «اتصال‌ها» page, port 53 | for every site | The list can be edited. A foreign resolver is refused, including one set in Ubuntu |
| Site checks, crawl | sites in the database, links found on them, addresses you add | in a confirmed shutdown only | Automatic checking can be switched off |
| Bertina | `search.bertina.ir`, one page per new search term | in a confirmed shutdown only | Yes, in the settings |

Everything except DNS and the connectivity check passes one local gateway. It
refuses, before any packet is sent:

- everything, unless a shutdown is confirmed
- Google, font, CDN, analytics and social-media hosts, even when a page asks for them
- page files that sit on servers outside Iran
- addresses on your home network, unless you added them yourself
- incomplete names. katana asks its proxy for `http://burpsuite` to identify it; this is where that ends

One thing will show up if you trace the program yourself. When httpx, dnsx and
Chromium start, each asks the kernel whether this computer has an IPv6 route, by
tying a UDP socket to Google's address `2001:4860:4860::8888`. **Nothing is sent:**
no packet leaves, and the socket is closed. None of the three has a switch for it.
`scripts/audit-connections.sh` lists these as "prepared, nothing sent".

Update checks are disabled in every tool. The interface has a content policy that
stops the browser from loading anything from another server.

## Before the shutdown

`scripts/build-bundle.sh` contacts GitHub, PyPI, npm, nodejs.org, Playwright's
download server, iran.chabokan.net and radio.9craft.ir. With
`--refresh-dictionary` it also contacts Hugging Face, Wikimedia and Debian.
Installing the bundle contacts nothing.

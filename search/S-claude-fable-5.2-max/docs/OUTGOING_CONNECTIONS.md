# Outgoing connections

## What the running app can contact

| Class | Target | When | Logged as |
| --- | --- | --- | --- |
| Shutdown canaries | TLS handshake to `185.15.59.224` and `208.80.154.224` (www.wikipedia.org) and `207.241.224.2` (archive.org): fixed IPs, certificate validated, no DNS, no HTTP request | page load, then at most every 45 s while something is being done | `gate-canary` |
| Interception guard | TCP SYN to `192.0.2.1:443` (TEST-NET-1, unroutable by definition) | with the canaries | `gate-guard` |
| Domestic controls | TCP connect to `iran.chabokan.net`, `search.bertina.ir`, `radio.9craft.ir` and up to three recently Working sites | only when no canary answered | `gate-control` |
| DNS | the explicit resolvers only (system resolvers that are not foreign public ones, then Mirava's Iranian list) | before every fetch | `dns` |
| HTTP | hosts allowed by the source policy; `/robots.txt` of hosts being crawled | checks and crawls, only while the gate says `shutdown` | `http` |
| Same-host crawl | katana, one host at a time | during a crawl | `katana` + one `http` row per response it returned |
| Headless browser | the page's own host only | last resort | `browser` |
| Refused | anything the policy rejects (Google family, known foreign services, private addresses, deleted sites) | never contacted | `blocked` |

The browser interface itself talks only to its own origin (`/api/engine/*`). It loads no external font,
script, style, image, analytics or CDN resource; fonts are the system's, icons are compiled in.

`GET /api/engine/report` (the "گزارش و آزمون‌ها" tab) shows the log. It is an application-level log: one row per
DNS lookup, per HTTP request made through httpx or the fallback, per response katana returned, per gate probe.
Requests katana made that produced no output row, and packet-level activity inside the three Go binaries, are not in it.

Framework note: `next build` and `next dev` may contact Next.js telemetry/version endpoints. `offline_bundle/start.sh`
runs only `next start` with `NEXT_TELEMETRY_DISABLED=1`, and `.env` now sets the same variable; do not build on the shutdown machine.
In the build sandbox, `next build` was run several times **before** that variable was set and printed Next.js's telemetry notice,
so those builds may have sent anonymous build telemetry to Next.js. I did not capture packets and cannot say whether they did.

## The acceptance run

46 tests, 266 logged connections, every target `127.0.0.1` or a `*.mock.test` name answered by a loopback mock
resolver; two `blocked` rows are real hostnames the policy refused without contacting (that is the test).
The suite asserts this and writes it to `docs/acceptance-report.json` (`outgoing.nonLoopbackTargets: []`).
The real index was opened read-only afterwards and contains no mock rows.

## What happened in the build sandbox for this delivery

The sandbox has full internet access, so the gate (correctly) stayed closed: no real site was checked, crawled or recorded.

Made by the app or engine itself while I exercised it:

* TLS handshakes to the three canary IPs (several gate evaluations); earlier in the session, bare TCP connects to the same IPs and to `198.35.26.96`.
* TCP to `192.0.2.1:443`, answered locally in 2 ms by the sandbox's own network, which is how I learned that bare TCP connects prove nothing there.
* One gate evaluation, before the canaries-first fix, sent DNS queries for the three domestic control names to Iranian resolvers from Mirava's list (`178.22.122.100`, `185.51.200.2`, `10.202.10.10`, `10.202.10.11`); none answered.
* `httpx`, `dnsx`, `katana` started with `-duc`. A logging HTTP(S) proxy set in their environment recorded **no** request, i.e. no update check or telemetry through a proxy-aware client. This is not packet capture (`strace`/`tcpdump` are absent in the sandbox).

Connected preparation (downloads that end up in the bundle or the project):

* npm registry: `lucide-react`.
* PyPI: wheels for CPython 3.10–3.13 (dnspython, pyahocorasick, trafilatura, playwright and dependencies), pip; an earlier, now removed, set for 3.11 that also contained the Python `httpx` and BeautifulSoup packages.
* GitHub releases: httpx 1.12.0, dnsx 1.3.1, katana 1.9.0.
* nodejs.org: Node v22 Linux x64 tarball.
* Playwright's download host: Chromium headless shell build 1169.
* raw.githubusercontent.com: `iran-hosted-domains` `domains.txt`, Mirava `mirrors_list.yaml`, Iran-v2ray-rules `geosite.dat`, blocking-fingerprints `fingerprints_http.csv` and `fingerprints_dns.csv`.

Research and checks:

* GitHub pages of the repositories listed in `docs/REUSE_AND_LIMITATIONS.md` (through the platform's fetch tool), three web searches for release versions, five README fetches from raw.githubusercontent.com, one GitHub API call (answered 403).
* One `curl` to `https://search.bertina.ir/search?q=pytorch` (timed out, nothing received).

Not contacted at any point: Hugging Face, any AI service, Google services. (The sandbox's own system resolver is `8.8.8.8`;
`curl`, `pip` and `npm` used it during preparation. The engine itself refuses it and reports it as skipped.)

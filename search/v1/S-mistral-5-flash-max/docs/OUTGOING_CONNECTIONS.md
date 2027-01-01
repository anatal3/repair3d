# Outgoing connection report

## Runtime / acceptance

The application has no Google, foreign DNS, CDN, foreign API, external font,
telemetry, or update-check URL in its client bundle. Runtime discovery is
limited by `engine/config.py` and the API gate to the initial database, explicit
user sources, verified-page links subject to the domestic allowlist, and
`https://search.bertina.ir/search?q={query}`. The exact requests made by the
six acceptance tests are recorded in `docs/acceptance-report.json`; they are
all ephemeral `127.0.0.1` mock requests. Test SQLite files are temporary and
are deleted by the test harness. The real PostgreSQL snapshot contains public
list entries only, all marked `unverified`.

The engine report (`GET /api/report`) lists HTTP, DNS, browser, blocked and tool
invocations stored in SQLite, plus connectivity audit events in PostgreSQL.
ProjectDiscovery tools can perform internal retries; the log identifies the
tool invocation and result, not every packet. A packet-level claim would require
local OS capture and is not fabricated here.

## Connected preparation performed for this delivery

These requests happened in the development sandbox before the offline runtime
was assembled. They are not hidden and are not repeated by `install.sh` or by
the app:

1. Documentation/read requests to GitHub repositories named in
   `docs/REUSE_AND_LIMITATIONS.md` (YaCy, ProjectDiscovery, Scrapy,
   scrapy-playwright, Crawl4AI, Trafilatura, PersianCrawler, CheckFiltering,
   blocking-fingerprints, Uptime Kuma, changedetection.io, pyahocorasick, Hazm,
   bootmortis, Chocolate4U and Mirava), plus web search results used to identify
   pinned release assets.
2. `npm install -S lucide-react` from the configured npm registry. The resulting
   dependency is bundled by Next.js; no browser CDN is used.
3. `pip download -r engine/requirements.txt` from the configured Python package
   index into `offline_bundle/wheels`, followed by an installation test using
   only `pip --no-index --find-links=offline_bundle/wheels`.
4. Pinned GitHub release downloads:
   - `projectdiscovery/httpx` v1.12.0 Linux amd64
   - `projectdiscovery/dnsx` v1.3.1 Linux amd64
   - `projectdiscovery/katana` v1.9.0 Linux amd64
5. Public initial-list snapshots from raw.githubusercontent.com:
   - `bootmortis/iran-hosted-domains` release `domains.txt`
   - `MiravaOrg/Mirava` main `mirrors_list.yaml`
   - `chocolate4u/Iran-v2ray-rules` release `geosite.dat`

No Chromium/CDN download was performed. Playwright's Python wheel is present,
but a compatible browser executable is not provisioned in this sandbox; the
report says so and headless fallback is not claimed as tested. No Hugging Face
dataset download or domestic/foreign AI request was made. Dictionary enrichment
is an optional local-export script only.

## Remaining measurement limitation

The development research fetches were made through the provided web tools and
package managers, not through a packet capture under my control. Therefore this
document lists every connection category and every explicit download endpoint
used for implementation, but does not claim a packet-level history for those
external development tools. Runtime and acceptance connections are logged by
the application itself as described above.

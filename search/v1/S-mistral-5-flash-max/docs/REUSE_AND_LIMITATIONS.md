# Source review, reuse decisions, and honest limitations

## Read before implementation

The READMEs and relevant public documentation were reviewed for YaCy,
ProjectDiscovery katana/httpx/dnsx, Scrapy, scrapy-playwright, Crawl4AI,
Trafilatura, PersianCrawler, CheckFiltering, blocking-fingerprints,
Uptime Kuma, changedetection.io, pyahocorasick, Hazm, bootmortis
iran-hosted-domains, Chocolate4U Iran-v2ray-rules, and Mirava. The important
source facts are recorded here rather than hidden in UI copy.

- YaCy is GPL-2.0+ and supports intranet search, but its normal peer-to-peer
  index exchange is disabled by design here. It is not bundled or contacted.
- Katana (MIT) provides scoped standard/headless crawling and rate limits.
  Its knowledge-base/model download, automatic forms, destructive actions,
  CAPTCHA solver, Jev/AI provider, and update checks are disabled/not used.
- httpx/dnsx (MIT) provide retries and explicit resolvers. dnsx's documented
  default public resolvers are never accepted. CheckFiltering (MIT) is only a
  DNS heuristic; its documented foreign default nameservers are not used.
- Scrapy (BSD) and scrapy-playwright (BSD-3-Clause) informed queue/download
  handler separation. Crawl4AI (Apache-2.0) has useful local browser ideas,
  but its cloud API, hosted search, stealth and model features are excluded.
- Trafilatura (Apache-2.0 for current versions) performs text extraction.
  PersianCrawler is a site-specific older crawler; no hard-coded news selectors
  are reused as a general solution.
- pyahocorasick (BSD-3-Clause) persists the automaton. Hazm supplies the
  normalization behavior (Arabic/Persian characters, diacritics, ZWNJ); no
  pretrained model or Hugging Face connection is needed at runtime.
- blocking-fingerprints documents that fingerprints have false-positive
  potential. The engine therefore treats fingerprints as reviewable evidence,
  not proof of a site's permanent status.
- Uptime Kuma (MIT) and changedetection.io (GPL-3.0) informed scheduling and
  content hashes only; their servers, notification integrations, browser
  steps, AI summaries and update mechanisms are not included.
- bootmortis/iran-hosted-domains (MIT), Mirava and Chocolate4U lists are
  pre-shutdown data sources, not evidence that a site works. Mirava also lists
  foreign mirrors and has network-changing/bootstrap features; those are not
  run. Chocolate4U's binary geosite format needs a provisioned parser/import
  step and is not silently guessed.

## Custom code justification

General crawlers do not enforce this application's shutdown gate, Iranian
source allowlist, conservative false-dead policy, permanent user overrides,
or Persian RTL workflow. Those policies and the API/UI adapter are custom.
The HTTP pinned fallback is only for a minimally provisioned offline machine
and is prominently reported; production should use the bundled maintained
binaries rather than treating the fallback as equivalent.

## Limitations that remain

1. A shutdown canary cannot prove that every international route is down. The
   gate fails closed when the domestic control or canary result is inconclusive.
2. DNS filtering, HTTP filtering, TLS interference and routing failures are
   different phenomena. No single fingerprint can classify all of them.
3. A headless browser executes page JavaScript by nature; downloaded executables
   are never run and downloads are disabled. Cross-origin assets are blocked.
4. ProjectDiscovery tools can make internal retries. The audit log records the
   tool invocation and result; exact packet-level connections require OS-level
   capture (for example, a locally administered `tcpdump` during acceptance).
5. The connected preparation imported 127,139 unique public entries from the
   bootmortis/Mirava/chabokan/9craft snapshots, all as `unverified`. The UI
   reads a bounded worklist and SQL totals. Chocolate4U's binary geosite snapshot
   is present but is not imported until a reviewed protobuf parser is provisioned;
   no completeness claim is made for that binary source.
6. Automatic following of newly discovered non-.ir hosts is disabled unless the
   user allowlists them. This intentionally trades recall for the hard no-
   foreign-connection rule.
7. No local AI model, foreign font, CDN, update check, Google service, foreign
   DNS, or domestic/foreign AI plugin is required or contacted by the app.

## Development-time connections

Research/documentation fetches and npm dependency installation were performed
by the development environment before the offline runtime was built. They are
not runtime behavior. The acceptance suite itself is loopback-only; its actual
requests are listed in `docs/acceptance-report.json`.

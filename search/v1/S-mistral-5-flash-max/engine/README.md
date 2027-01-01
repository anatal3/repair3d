# Jostar engine — offline operation

## Reused components and why

- ProjectDiscovery **httpx** (`-r`, `-timeout`, `-retries`, `-nf`, `-duc`) and **dnsx** (`-r`, `-retry`, `-duc`) are preferred for production probes. Their defaults are not trusted: dnsx otherwise selects public foreign resolvers.
- **katana** is used only with an explicit `-cs` scope, depth/page/rate limits, `-duc`, no knowledge-base model download, no form filling and no CAPTCHA solver. Extracted links are checked again by `Policy` before every request.
- **Playwright/Chromium** is the final headless attempt. It uses a host-resolver rule, direct proxy mode, disabled background networking/update checks, blocked cross-origin assets and `accept_downloads=False`. It never solves CAPTCHAs or logs in.
- **Trafilatura** and BeautifulSoup extract public text; **pyahocorasick** builds and persists the normalized dictionary automaton; SQLite **FTS5** answers repeated searches.
- YaCy, Crawl4AI Cloud, Jev, Mirava's installer/optimizer, Uptime Kuma and changedetection.io are not runtime dependencies. Their distributed/cloud/update behavior is incompatible with this app's hard rules. Uptime Kuma and changedetection.io informed recheck/change-history design only.

## Provision from an offline bundle

On a connected preparation machine, make a wheelhouse and copy the exact
ProjectDiscovery release binaries and a compatible Chromium build into
`offline_bundle/`. Verify SHA-256 manifests before transferring the bundle to
the HP ZBook. On the ZBook:

```bash
python3 -m pip install --no-index --find-links=offline_bundle/wheels -r engine/requirements.txt
python3 engine/engine.py --db var/jostar.sqlite3 init
```

No command in the runtime path runs `pip install` without `--no-index`, `apt
update`, `playwright install`, `go install`, a curl bootstrap, or a tool update
check. `offline_bundle/SHA256SUMS` must cover every binary/wheel. The browser
executable is selected with `JOSTAR_BROWSER_PATH`; if it is absent, the report
says so and HTTP retries still take priority over declaring a site dead.

## Safety boundary

`Policy` blocks credentials, private targets (except the explicitly constructed
loopback test harness), Google/foreign CDN/font/API hosts, and non-allowlisted
sources. Only the initial database, user-added sources, links on verified pages
(subject to the domestic-link restriction), and the exact Bertina search URL are
seeds. New non-`.ir` cross-domain links require explicit user allowlisting;
this is an intentional limitation to avoid silently making foreign connections.
No path brute force, login, CAPTCHA solving, anti-bot evasion, downloaded-file
execution, or destructive browser action is implemented.

The Next.js control plane uses PostgreSQL/Drizzle for its web records. This
engine owns the local SQLite crawl index and its separate FTS5/history/tag/
override/audit tables. The two are synchronized by the API adapter; the
acceptance suite never opens either real database.

## Tests

```bash
python3 engine/test_acceptance.py
```

The suite creates temporary SQLite files and an ephemeral loopback HTTP server.
It checks healthy, slow, broken-assets, CAPTCHA, filtering-with-HTTP-200, and a
four-link-deep `pytorch` page with exact URL/section and cached repeat search.
See `docs/acceptance-report.json` for the actual result and outgoing log.

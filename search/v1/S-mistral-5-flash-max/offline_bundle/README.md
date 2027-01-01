# Trusted offline bundle

Contents:

- `wheels/`: pinned Python wheels and transitive dependencies for CPython 3.11
  on Linux x86_64 (httpx, dnspython, pyahocorasick, BeautifulSoup, Trafilatura,
  Playwright and dependencies).
- `bin/`: pinned ProjectDiscovery httpx 1.12.0, dnsx 1.3.1 and katana 1.9.0
  Linux amd64 executables. They are tools explicitly requested by the app, not
  files downloaded from crawled pages.
- `initial/`: connected-preparation snapshots of bootmortis domains, Mirava
  YAML and Chocolate4U geosite.dat. The first two are imported by
  `engine/offline_import.py`; the binary geosite needs a reviewed protobuf
  parser and is not silently guessed.
- `dictionary.automaton`: persisted pyahocorasick automaton built from the
  normalized local dictionary. Only load this trusted file; pickle is not a
  safe format for untrusted downloads.
- `SHA256SUMS`: integrity manifest for the bundle.

Install on the ZBook with `bash offline_bundle/install.sh`. The script uses
`pip --no-index`, verifies hashes, and never contacts an update service. Set
`DOMESTIC_DNS_RESOLVERS` to the domestic/system resolvers for the actual ISP;
`127.0.0.53` is only an explicit local-system default. Set
`JOSTAR_BROWSER_PATH` to a pre-provisioned compatible Chromium executable if
headless fallback is required. No browser download is performed by this bundle.

The Next.js server must bind to `127.0.0.1`, not `0.0.0.0`. Keep PostgreSQL and
SQLite files on the local disk. The connected preparation downloads are listed
in `docs/OUTGOING_CONNECTIONS.md`; they are not repeated at runtime.

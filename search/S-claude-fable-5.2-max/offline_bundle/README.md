# Offline bundle

Everything here was downloaded once, during connected preparation, and is covered by `SHA256SUMS`.
`install.sh` verifies the hashes and installs with no network access; `start.sh` serves the app on `127.0.0.1`.

| Path | What | Verified in the build sandbox? |
| --- | --- | --- |
| `bin/httpx`, `bin/dnsx`, `bin/katana` | ProjectDiscovery httpx 1.12.0, dnsx 1.3.1, katana 1.9.0 (Linux amd64, MIT) | Yes: run against loopback mocks in the test suite |
| `wheels/` | dnspython, pyahocorasick, trafilatura, playwright and dependencies for CPython 3.10, 3.11, 3.12, 3.13 (x86_64) plus a pip wheel | Installed with `--no-index` on 3.11 only; 3.10/3.12/3.13 wheels were downloaded but not installed anywhere |
| `node/` | Node.js v22 Linux x64 tarball | Downloaded; extraction path not exercised (the sandbox already has Node) |
| `browsers/` | Chromium headless shell matching Playwright 1.52 | **No.** The sandbox lacks 14 system libraries, so it never launched |
| `initial/iran-hosted-domains.txt` | bootmortis/iran-hosted-domains release list | Imported automatically on first run (127,068 lines) |
| `initial/mirava-mirrors.yaml` | MiravaOrg/Mirava mirrors and DNS lists | Iranian mirrors imported; its "local" DNS list is the domestic resolver fallback |
| `initial/iran-v2ray-geosite.dat` | Chocolate4U geosite (binary protobuf) | **Not imported** (no reviewed parser) |
| `dictionary.automaton` (+ `.json`) | pyahocorasick automaton of the normalized dictionary | Built, saved and reloaded in the tests |

## Not in the bundle (you must collect these before the shutdown)

* **PostgreSQL.** The app needs a local PostgreSQL server (it stores only your settings). I could not package it:
  the build sandbox is Debian and your Ubuntu release is unknown. On a connected machine with the *same Ubuntu release*:
  `sudo apt-get install --download-only postgresql` and copy `/var/cache/apt/archives/*.deb`, then `sudo dpkg -i *.deb` on the ZBook.
* **System libraries for the headless browser** (same method): `libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libatspi2.0-0
  libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libxkbcommon0 libasound2`. A normal Ubuntu desktop usually has most of them; `install.sh` tells you which are missing.
* **`node_modules/` and `.next/`**: copy the whole project directory as built; `npm install` is impossible offline.

## Install and run

```bash
bash offline_bundle/install.sh
bash offline_bundle/start.sh        # http://127.0.0.1:3000
```

Optional environment (all have safe defaults):

* `DOMESTIC_DNS_RESOLVERS=ip[,ip...]` — otherwise: the system resolvers, then Mirava's Iranian list. Well-known foreign public resolvers are dropped even if they are the system's.
* `INTERNATIONAL_CANARIES`, `DOMESTIC_CONTROLS` — the shutdown gate's targets (see `docs/REUSE_AND_LIMITATIONS.md`).
* `JOSTAR_BROWSER_PATH=/usr/bin/chromium` — use an installed browser for the headless step instead of the bundled one.

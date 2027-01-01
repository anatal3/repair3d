# روزنه · Rozaneh

A search engine for the sites that still work in Iran while international internet is cut off.
Persian, right to left, on your own laptop only. It finds sites, checks them, tags them, follows their
links and answers searches from what it has read.

It works **only during a shutdown**. While international internet is up it shows a warning, opens no
site and writes nothing.

## Before the shutdown: build the bundle

On any x86-64 Linux machine with internet (the ZBook itself is ideal), Node.js 22+, git, curl and unzip:

```bash
bundle/make-bundle.sh --refresh
```

The result is `dist/rozaneh-offline.tar.gz`. It holds everything: Python, Node.js, httpx, dnsx, katana,
Chromium, the site list, the dictionary and the interface. Every downloaded tool is pinned by checksum in
`bundle/pins.txt`. Keep a copy on a USB stick.

To add your own addresses to the initial database, write them in `engine/seed/extra_urls.txt` first.

## Install (no internet, no root)

```bash
tar xzf rozaneh-offline.tar.gz
./rozaneh/install.sh
```

Then open «روزنه» from the applications menu, or run `rozaneh`. The page is at http://127.0.0.1:3311 and is
reachable from this laptop only.

| Command | Does |
|---|---|
| `rozaneh` | starts it and opens the browser |
| `rozaneh stop` | stops it |
| `rozaneh doctor` | shows the network state, tools and DNS servers |
| `rozaneh test` | runs the acceptance tests against a mock internet (about three minutes) |
| `rozaneh log` | last lines of the log |

Installing again upgrades the program and keeps your database, which is in `~/.local/share/rozaneh/data`.

## How it works

```
browser ─ Next.js (127.0.0.1:3311) ─ Python engine (127.0.0.1:8765) ─ SQLite + FTS5
                                          │
              httpx · dnsx · katana · Chromium
                                          │
                              local gateway ─ domestic DNS only ─ sites
```

- **Gateway** (`engine/rozaneh/egress.py`): every tool reaches the network through it, for web traffic (`-proxy`) and
  for DNS (`-r`). It asks domestic DNS servers only, refuses Google and foreign DNS, CDN, API and font hosts, closes
  when international internet is up, and logs each connection. The log is on the «گزارش» page.
- **Guard** (`guard.py`): decides between *shutdown*, *international* and *no network*. Outside *shutdown* the
  database connection is switched to read-only.
- **Verification** (`verify.py`, `classify.py`): quick look, then every scheme, `www` variant and DNS server with
  long timeouts, then the browser. Only then may a site be called unreachable, and it is still re-checked.
- **Deep search** (`crawl.py`): the queue is a SQLite table, so pause, resume and restarts lose nothing.
- **Tags** (`tagger.py`): 297,000 Persian and English terms in a pyahocorasick automaton saved on disk.

What was reused, what was not, and why: [docs/REUSE.md](docs/REUSE.md).

## Things to know

- **The only foreign connections** the app makes on its own are the guard's: a TCP connection and TLS handshake to
  eight university and GNU/BSD servers, one to three times a minute. No HTTP request, no foreign DNS. Without trying
  something abroad there is no way to know whether abroad is reachable. The list is
  `engine/config/guard_anchors.json`. It also tries 192.0.2.1, an address that does not exist, to notice networks
  that answer for everything.
- Links to sites hosted abroad are tried too, because some may still open. Only the hosts in
  `engine/config/blocked_hosts.txt` are never tried.
- If one of those servers is exempted during a real shutdown, the app will believe international internet is up.
  The report page shows which one answered; remove it from the list and restart.
- "Not found" always means "not in the pages read so far".
- Text inside PDFs, images, videos and archives is not read. File names in listings are.
- `robots.txt` is respected. Some package mirrors forbid crawlers there; you can turn this off in settings.
- Filtering that silently drops connections looks the same as a dead server.
- Bertina's result page could not be fully tested from outside Iran. If it returns nothing, the search goes on with
  the site list.

### Browser sandbox on Ubuntu 23.10 and later

Ubuntu blocks the sandbox of browsers it does not know. Rozaneh then runs Chromium without it and says so on the
report page. `install.sh` prints two optional `sudo` commands that allow it.

## Development

Both commands use the tools in `~/.local/share/rozaneh/runtime`, so install a bundle once first.

```bash
npm run build && npm run start      # starts the engine as well
engine/tests/run.sh                 # acceptance tests
```

The project template came with PostgreSQL and Drizzle (`src/db`). The app does not use them: SQLite with FTS5 was a
requirement, and a database server would only make the offline installation heavier.

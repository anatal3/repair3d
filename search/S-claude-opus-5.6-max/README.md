# Peyda (پیدا)

A Persian, right-to-left search engine for the sites that still open when Iran's
international internet is cut. It runs on your own computer, finds and verifies
sites, reads them, and answers with the exact page.

It works **only** during a confirmed shutdown. While the international internet is
up it shows a warning, checks nothing and records nothing. There is no switch for
this.

## 1. Before the shutdown: build the bundle

On the laptop itself, while it still has internet:

```bash
scripts/build-bundle.sh
```

This downloads the current public lists, Python, Node, Chromium, dnsx, httpx and
katana, and writes `peyda-offline-DATE.tar.gz` (about 360 MB). Python, Node and the
three tools are checked against their published checksums. Keep a copy on a USB stick.

To include your own addresses from the start, first write them in
`engine/data/my-sources.txt`, one per line. Put `dir ` in front of a page whose
links should be extracted:

```
https://example.ir
dir https://another.ir/useful-links
```

## 2. Install (no network, no root)

```bash
tar xzf peyda-offline-DATE.tar.gz
peyda-offline/install.sh
```

Then prove it works on your machine. This uses local mock pages and a temporary
folder, never your data:

```bash
peyda test
```

To see the whole program at work before a shutdown, rehearse it in an isolated
network that has no way out. It needs `sudo` to create that network, uses a
temporary folder, and deletes everything afterwards:

```bash
sudo scripts/rehearsal.sh peyda-offline
```

## 3. During the shutdown

```bash
peyda
```

The interface opens at <http://127.0.0.1:7716>. Type one word and press Enter.

| Command | What it does |
|---|---|
| `peyda` | start and open the interface |
| `peyda stop` | stop |
| `peyda net` | show what the connectivity check sees right now |
| `peyda test` | run the acceptance tests |

Everything lives in `~/.local/share/peyda`. Your data is `peyda.db`; copy that one
file to back it up. Installing a newer bundle keeps it and adds the sites that are
new in the lists; what you deleted stays deleted.

## How a search runs

1. Everything already read is searched at once (SQLite FTS5).
2. For a new word, Bertina is asked once, then the known sites are opened, best
   first: curated mirrors, sites known to be open, then the long list.
3. Links inside each page are followed until the word is found on enough sites or
   a limit is reached. Links that name the word go first.
4. Every page is stored, whatever it was found for, so later searches are instant.

## Read before relying on it

- [docs/LIMITS.md](docs/LIMITS.md): what it cannot do and what was not tested
- [docs/CONNECTIONS.md](docs/CONNECTIONS.md): every address it contacts, and why
- [docs/REUSE.md](docs/REUSE.md): which projects were reused, adapted or rejected

## For development

```
engine/peyda     the engine (Python)
engine/tests     acceptance tests and the mock internet they run on
engine/tools     list and dictionary builders, run before a shutdown only
src              the interface (Next.js)
scripts          bundle, installer, launcher, connection audit
```

`src/db` and `drizzle.config.json` belong to the hosting template this project was
developed in. Peyda does not use PostgreSQL; its only database is SQLite.

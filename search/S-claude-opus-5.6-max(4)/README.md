# روزنه (Rozaneh)

A local Persian search engine for the sites that still open in Iran while international internet is shut down.
It finds candidates, verifies them, reads their pages, tags them and searches them. It runs only on your laptop.

There is no normal or trial mode. If international internet is reachable, the app shows a warning and the database
becomes read-only.

## Before the shutdown: build the offline bundle

On any x86-64 Linux machine with Node 22, npm, Python 3 and curl:

```bash
bundle/build-bundle.sh              # uses the site lists in this project
bundle/build-bundle.sh --refresh    # downloads the public site lists again first
```

The result is one file, `offline-bundle/rozaneh-offline-<date>.tar.gz`. Copy it to a USB stick.

Your own sites can go into `data/seed/my-sources.txt` first, one per line. Add the word `directory` after a page that
is itself a list of links.

## Install on the laptop (no internet, no root)

```bash
tar xzf rozaneh-offline-*.tar.gz
rozaneh-offline-*/install.sh
~/.local/bin/rozaneh open
```

The interface opens at <http://127.0.0.1:7171>. Other commands: `rozaneh start`, `stop`, `status`, `log`.
`install.sh --uninstall` removes the program and keeps the database.

## How it works

```
browser ── Next.js (127.0.0.1) ── private Unix socket ── Python engine ── SQLite + FTS5
                                                              ├─ dnsx      domestic DNS, one resolver at a time
                                                              ├─ httpx     open and check sites
                                                              ├─ katana    read pages and links
                                                              ├─ Chromium  last resort
                                                              └─ pyahocorasick  tags
```

| File | Role |
| --- | --- |
| `engine/rozaneh/netstate.py` | Is this a shutdown? Nothing runs or is written unless the answer is yes |
| `engine/rozaneh/verify.py`, `classify.py` | Working, Unknown, Filtered or Unreachable, and why |
| `engine/rozaneh/crawl.py` | Deep search with a persistent queue |
| `engine/rozaneh/store.py` | SQLite tables: sites, pages, links, check_history, tags, user_overrides, queue |
| `engine/rozaneh/text.py`, `tagger.py` | Persian normalization and #keywords |
| `src/` | Persian, right-to-left interface |
| `docs/REUSE.md` | What was reused from other projects and what was not |
| `docs/ACCEPTANCE.md` | Test results, every outgoing connection, known limits |

## Rules the code enforces

- **Shutdown only.** International access counts as proven when two foreign hosts in different networks complete a TLS
  handshake with a valid certificate. SQLite is then switched to `query_only`, so no code path can write.
- **Domestic DNS only.** Every tool gets its resolvers explicitly. A resolver outside Iran's address ranges is refused,
  including the system's own one.
- **No false "dead".** A quick check can never say so. Only the full check can: all resolvers, http and https, with and
  without www, long timeouts, then the browser, and only while the domestic network itself answers.
- **Your decisions win.** Deleted sites, wrong tags and "it opens for me" are permanent.
- **Polite and public.** No logins, no challenge solving, no guessed names, no file downloads. `robots.txt` and
  `Retry-After` are respected.

Test overrides (loopback sites, mock Bertina) are constructor arguments used by `engine/tests` only. No setting or
environment variable can enable them.

## Tests

```bash
bundle/fetch-runtime.sh          # once, online: tools, Python, Chromium
sudo engine/tests/run.sh         # isolated network; root is needed only to create it
```

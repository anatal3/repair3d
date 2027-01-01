# روزنه (Roozaneh)

A local, Persian search engine for one situation: the international internet is
cut off and only the domestic network works. It finds the sites that really open
then, checks and tags them, and searches them page by page.

It records only while a shutdown is proven. With international access it shows a
warning and writes nothing. There is no switch to change that.

## Install

**1. Before a shutdown**, on a connected x86-64 Ubuntu of the same release as the laptop:

```bash
bundle/build-bundle.sh                   # writes dist/roozaneh-offline.tar.xz
```

It downloads pinned versions of Node, Python, httpx, dnsx, katana, Chromium and
all packages, checks their SHA-256, and packs them with the app. Needs `curl`,
`unzip`, `xz-utils` and `apt-utils`. Add `--refresh-seed` to rebuild the site
database and dictionary from the public lists first.

**2. On the laptop**, with or without a network:

```bash
tar -xf roozaneh-offline.tar.xz && cd roozaneh && ./install.sh
```

Then open <http://localhost:3737>. It starts with your session, listens on
127.0.0.1 only, and keeps its data in `~/.local/share/roozaneh/data`.
Installing a newer bundle keeps your data. `uninstall.sh` removes the program.

**3. While the internet still works**, open «اتصال‌ها» once. The foreign signs
should say «رسید، گواهی معتبر». If most do not, update the list (see the report).

## Use

- **جستجو**: type a term. Known pages answer at once. A new term also starts a
  deep search: database, then Bertina, then links inside links. You can pause it,
  resume it, and raise its limits.
- **سایت‌ها**: add addresses or directory pages, check a site now, mark it as
  working, delete it, read its check history. An address containing `{query}`
  (a site's own search page) is asked in every deep search, next to Bertina.
- **اتصال‌ها**: why the app thinks there is a shutdown, which DNS servers it
  uses, and every connection it made or blocked.
- **تنظیمات**: limits, timeouts, DNS, and your permanent decisions (undo is here).

## Test

```bash
npm run build
~/.local/share/roozaneh/runtime/python/bin/python3 engine/tests/acceptance.py --ui --report docs/ACCEPTANCE.md
```

Takes about thirteen minutes. It cuts itself off from the network, so the app
needs no test mode, and uses a temporary database. `--ui` repeats the user's
actions through the interface's own API.

## Running from source

`npm run build && npm start` works in a checkout. If the engine runtime is
missing, the first start fetches the pinned one with `bundle/fetch-runtime.sh`
(about 350 MB, checksums verified) and the interface says «موتور روشن نیست»
until Python is ready. Set `ROOZANEH_NO_BOOTSTRAP=1` to forbid that. The
installed bundle does not contain the script and never downloads anything.
Chromium's system libraries are not fetched this way; install them with
`sudo ~/.local/share/roozaneh/runtime/python/bin/python3 -m playwright install-deps chromium`.

## Where things are

| Path | What |
|---|---|
| `engine/roozaneh` | the engine: `guard` (shutdown detector), `gateway` (the one way out), `verify` + `classify`, `spider` (deep search), `tagger`, `store` |
| `engine/seed` | initial database, dictionary, Iranian IP ranges, topic list |
| `src` | the interface (Next.js), reading the same SQLite file |
| `tools` | builders for the database and the dictionary |
| `docs/REPORT.md` | what is reused, every outgoing connection, limitations |

`drizzle.config.json`, `pg` and `DATABASE_URL` are left over from the project
template. The app uses SQLite only.

Logs and live state are in `data/run`. `ROOZANEH_HOME` moves everything.

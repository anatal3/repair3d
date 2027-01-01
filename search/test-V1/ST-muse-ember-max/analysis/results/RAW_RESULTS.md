# Raw results — shared test kit (VERIFIED in sandbox, no secrets, no root)

## 1. Shared mock server (analysis/testkit/mock_server.py)
Routes: /healthy, /slow (3s), /broken (404 assets), /captcha, /forbidden (403),
/filtered (iframe 10.10.34.36, HTTP 200), /deep1→/deep2→/deep3→/deep4 (pytorch),
/persian-ar (Arabic ي/ك), /persian-half (ZWNJ), /bertina?q=, /via-bertina,
/login, /empty. Binds 127.0.0.1 only. Test data never enters a real DB.

## 2. Persian normalization — VERIFIED (ran the function)
| Implementation | Function | Arabic ي/ك == Persian | Half-space می‌خواهم == می خواهم | Evidence |
|---|---|---|---|---|
| fable-5.2-high (roozaneh/text.py) | normalize | YES | YES (ZWNJ→space) | VERIFIED (package import) |
| opus-max(3) (rozaneh/fa.py) | normalize | YES | YES | VERIFIED |
| opus-max(4) (rozaneh/text.py) | fold | YES | YES | VERIFIED |
| opus-max (peyda/text.py) | norm | YES | YES | VERIFIED |
| xhigh (config.py) | normalize | YES | YES | VERIFIED |
| fable-5.2-max (config.py) | normalize_persian | YES | YES | VERIFIED |
| gemini-3.8 (normalizer.py) | normalize_persian_text | YES | NO (keeps ZWNJ distinct) | VERIFIED |
| gemini-4 (normalizer.py) | normalize_persian_english | YES | YES | VERIFIED |
| fable-5.1 (normalize.ts) | normalizePersian | YES | NO (ZWNJ→"" joined: می‌خواهم→میخواهم ≠ می خواهم) | VERIFIED (node replica + READ lines) |
| opus-5.6/sonnet (normalize.ts) | normalize | YES | YES (ZWNJ→space) | VERIFIED (node replica) |
| inkling (persian.ts) | normalizePersian | YES | YES | VERIFIED (node replica) |
| muse (normalize.ts) | normalizePersian | YES | YES | VERIFIED (node replica) |

## 3. Classify — VERIFIED (ran detector on mock HTML)
- gemini-3.8 detector.is_content_filtered: filtered iframe → True (correct);
  article ABOUT filtering (mentions 10.10.34.34 in long text) → True (FALSE POSITIVE —
  real content would be hidden as Filtered); healthy → False (correct). VERIFIED.
- Others: READ (import needs httpx/scrapy/lxml binaries not present in sandbox;
  regexes inspected — see REPORT per-impl).

## 4. Own acceptance tests — VERIFIED (ran in sandbox copies)
- mistral-5-flash-max: 6/6 OK in 0.9s (stdlib only). Slow=0.18s (not "very slow").
- fable-5.2-max: 38/46 pass in fallback mode (httpx binary missing → stdlib).
  8 failures: DNS-filtered→unreachable, second-resolver rescue, deleted-site,
  automaton persisted (pyahocorasick missing → substring fallback). VERIFIED.
- gemini-3.8: cannot run (needs httpx, not vendored). VERIFIED import failure.
- gemini-4: cannot run (vendored lxml lacks compiled .so for Python 3.11;
  needs Python 3.12 + wheels). VERIFIED import failure.
- xhigh: cannot run (needs dns + lxml.etree). VERIFIED import failure.
- fable-5.2-high / opus-max(2) / opus-max(3) / opus-max(4) / opus-max:
  cannot run full suite (need httpx/dnsx/katana binaries + Scrapy/Playwright,
  not present). Pure functions verified separately. READ for full engine.
- TS impls (fable-5.1, opus-5.6, sonnet, inkling, muse): need Next build +
  Postgres; not run end-to-end in this phase. READ + node replicas. CLAIMED
  for their own acceptance routes (not counted as proof).

## 5. Static egress audit — VERIFIED (grep, runtime code excl tests/docs/vendored)
- No implementation fetches Google/CDN/fonts at runtime. All mentions are
  blocklists (good). Only gemini-3.8 page.tsx uses dangerouslySetInnerHTML
  with hit.snippet (XSS risk if snippet contains HTML — READ).
- All 15 layouts are lang=fa dir=rtl (VERIFIED grep). Fonts: npm packages
  (vazirmatn/@fontsource) bundled locally, no Google Fonts link (VERIFIED).

## 6. What was NOT run (honest gaps)
- No Next.js production build per impl (would need npm install per impl +
  Postgres; time-boxed). "Does it run" = engine import + own tests where
  possible, not full UI boot. See REPORT §0.
- No RAM / time-to-first-result measurement (needs full stack + browser).
  Recorded as NOT MEASURED, not guessed.
- No live Bertina / Chabokan / 9craft fetch (would be outgoing to real hosts;
  forbidden in sandbox). Bertina adapters READ only.

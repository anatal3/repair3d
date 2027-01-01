# Test kit (shared, outside the implementations)

- `mock_server.py` — stdlib mock sites (healthy / slow 12s / broken-assets / captcha / filtered iframe 10.10.34.36 / 403 / empty / 4-deep pytorch chain / dead). Loopback only.
- `harness_classify.py` — pure-function classify harness run against sandbox **copies** of 4 Python engines (no network, no root, no secrets). Raw output: `results-classify.txt`.
- Raw acceptance runs (sandbox copies, deps installed only into `/tmp/work/sandbox/pylibs`):
  - `results-fable-max-acceptance.txt` — first run (artifact: copied only `engine/`, ROOT broke) 36/46.
  - `results-fable-max-acceptance2.txt` — full-tree rerun: **46/46 OK (VERIFIED)**.
  - `results-xhigh-acceptance2.txt` — full-tree: **28/31** (3 failures need Chromium / dnsx / httpx binaries, absent here).
  - `results-gemini38-acceptance.txt` — **7/7, all_passed: true (VERIFIED)**.
  - `results-rozaneh3-acceptance.txt` — **NOT verified**: crashes in sandbox (all sites `unreachable` without bundled httpx/dnsx runtime); shipped `acceptance.json` claiming 62/62 is CLAIMED only.

No full Next.js app was installed/built/started for any of the 15 folders (needs `npm install` + PostgreSQL + bundled Go binaries/Chromium). Install scripts were reviewed (READ) only. No implementation was merged, fixed or rewritten.

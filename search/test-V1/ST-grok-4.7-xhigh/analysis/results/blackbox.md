# Black-box raw results

Mock server was http://127.0.0.1:43893. Requests seen by the mock: 135.

## S-claude-fable-5.2-high — VERIFIED-CLASSIFY 7/8
- PASS healthy: expected working got working flags=[] 
- PASS slow-html-only: expected working got working flags=[] judge() has no elapsed argument; slow tag is not decided here
- PASS incomplete-html-only: expected working got working flags=[] asset failures are not visible to judge() without a fetcher
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- FAIL no-status: expected unreachable got unknown flags=[] status 0 is not unreachable in this function; verify.py decides that
  note: Persian normalize variants: کتاب خانه | کتابخانه | کتاب خانه | کتاب خانه
  note: equal=False

## S-claude-opus-5.6-max(2) — VERIFIED-CLASSIFY 7/8
- PASS healthy: expected working got working flags=[] 
- PASS slow-html-only: expected working got working flags=[] judge() has no elapsed argument; slow tag is not decided here
- PASS incomplete-html-only: expected working got working flags=[] asset failures are not visible to judge() without a fetcher
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- FAIL no-status: expected unreachable got unknown flags=[] status 0 is not unreachable in this function; verify.py decides that
  note: Persian normalize variants: کتاب خانه | کتابخانه | کتاب خانه | کتاب خانه
  note: equal=False

## S-claude-opus-5.6-max — VERIFIED-CLASSIFY 8/8
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] load_ms injected; page itself was fetched quickly by the kit
- PASS incomplete: expected working+incomplete got working flags=['incomplete'] failed_assets injected; judge does not fetch assets
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- PASS no-answer: expected unreachable got unreachable flags=[] 
  note: slow/incomplete flags require the caller to pass timings or asset failures

## S-claude-opus-5.6-max(3) — VERIFIED-CLASSIFY 7/7
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] ms injected
- PASS incomplete: expected working+incomplete got working flags=['incomplete'] broken_assets injected
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 

## S-claude-opus-5.6-max(4) — VERIFIED-CLASSIFY 7/8
- PASS healthy: expected working got working flags=[] 
- FAIL slow: expected working+slow got working flags=[] judge() stores no slow flag; ms is recorded but not turned into a tag here
- PASS incomplete-html-only: expected working got working flags=[] no incomplete flag in this judge()
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- PASS no-answer: expected unreachable got unreachable flags=[] 
  note: kind content/shell mapped to working

## S-claude-opus-5.6-xhigh — VERIFIED-CLASSIFY 8/8
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] seconds injected
- PASS incomplete: expected working+incomplete got working flags=['incomplete'] partial flag injected; HTML alone does not mark incomplete
- PASS captcha: expected unknown got unknown flags=['challenge'] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- PASS no-answer: expected unreachable got unreachable flags=[] 
  note: noanswer mapped to unreachable

## S-gemini-3.8-flash-high — VERIFIED-CLASSIFY 6/7
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] elapsed injected; detector threshold is 2.5s
- PASS incomplete: expected working+incomplete got working flags=['incomplete'] page contains the literal markers broken-asset and asset-error
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- FAIL article-about-filter: expected working-not-filtered got filtered flags=[] 
  note: Combined detector.py functions the same way verifier.py does after a response exists. Did not call verify_site_sync: it queries domestic DNS resolvers before fetching.

## S-gemini-4-carbon-high — VERIFIED-CLASSIFY 6/7
- PASS healthy: expected working got working flags=[] 
- PASS slow-html-only: expected working got working flags=[] these two functions do not receive elapsed time
- PASS incomplete-html-only: expected working got working flags=[] incomplete is decided later in SiteVerifier, not here
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- FAIL article-about-filter: expected working-not-filtered got filtered flags=[] 
  note: Persian variants: کتاب‌خانه | کتابخانه | کتاب خانه
  note: equal=False

## S-claude-fable-5.2-max — VERIFIED-E2E 14/14
- PASS /healthy: expected working got working flags=[] 
- PASS /slow: expected working+slow got working flags=['slow'] 
- PASS /incomplete: expected working+incomplete got working flags=['incomplete'] 
- PASS /captcha: expected unknown got unknown flags=[] 
- PASS /forbidden: expected unknown got unknown flags=[] 
- PASS /filtered: expected filtered got filtered flags=[] 
- PASS /article: expected working-not-filtered got working flags=[] 
- PASS blackhole: expected unreachable got unreachable flags=[] 
- PASS pytorch-4-deep: expected exact url got ['http://127.0.0.1:43893/pkg/pytorch', 'http://127.0.0.1:43893/fa'] flags=None job={'ok': True, 'jobId': 1, 'seeds': 9} ran_keys=['ok', 'job', 'results', 'hiddenUnavailable', 'indexedPages', 'queue', 'skipped'] 
- PASS search-again-local: expected local index hit got ['http://127.0.0.1:43893/pkg/pytorch', 'http://127.0.0.1:43893/fa'] flags=None store.search_pages, no network required
- PASS mark-working-survives-recheck: expected working got working flags=[] 
- PASS wrong-tag-stored: expected None got [{'action': 'wrong-tag', 'url': 'http://127.0.0.1:43893/healthy', 'domain': None, 'tag': 'pytorch', 'created_at': '2027-01-01T13:34:17+00:00'}, {'action': 'manual-working', 'url': 'http://127.0.0.1:43893/forbidden', 'domain': None, 'tag': None, 'created_at': '2027-01-01T13:34:17+00:00'}] flags=None 
- PASS delete-stored: expected None got {'hosts': ['127.0.0.1'], 'urls': []} flags=None domain-wide delete of 127.0.0.1 would also hide the mock host
- PASS no-google-connect: expected None got [{'op': 'getaddrinfo', 'host': '127.0.0.1', 'port': 35873}, {'op': 'connect', 'host': '127.0.0.1', 'port': 35873}, {'op': 'getaddrinfo', 'host': '127.0.0.1', 'port': 43893}, {'op': 'connect', 'host': '127.0.0.1', 'port': 43893}, {'op': 'getaddrinfo', 'host': '127.0.0.1', 'port': 35873}, {'op': 'connect', 'host': '127.0.0.1', 'port': 35873}, {'op': 'getaddrinfo', 'host': '127.0.0.1', 'port': 43893}, {'op': 'connect', 'host': '127.0.0.1', 'port': 43893}] flags=None foreign log rows in store: 1
  note: E2E uses harness=True and allow_loopback=True so the engine may open 127.0.0.1. Gate canaries are a closed loopback port; domestic control is the mock server.
  note: gate={"state": "shutdown", "canWrite": true, "message": "قطعی بین‌المللی تأیید شد: منابع داخلی در دسترس‌اند و هیچ نشانگر خارجی پاسخ نداد."}
  note: google fetch result error=policy:google-family-blocked
  note: connects after google attempt: []
  note: store.outgoing count=117

## S-mistral-5-flash-max — VERIFIED-E2E 14/16
- PASS /healthy: expected working got working flags=[] 
- PASS /slow: expected working+slow got working flags=['slow'] 
- PASS /incomplete: expected working+incomplete got working flags=['incomplete'] 
- PASS /captcha: expected unknown got unknown flags=[] 
- PASS /forbidden: expected unknown got unknown flags=[] 
- PASS /filtered: expected filtered got filtered flags=[] 
- FAIL /article: expected working-not-filtered got filtered flags=[] 
- PASS blackhole: expected unreachable got unreachable flags=[] 
- PASS pytorch-4-deep: expected http://127.0.0.1:43893/pkg/pytorch got ['http://127.0.0.1:43893/d3', 'http://127.0.0.1:43893/pkg/pytorch'] flags=None یافت شد در 2 صفحه
- PASS search-again-local: expected cached or fts got پاسخ از شاخص محلی flags=None 
- FAIL persian-variants: expected None got {'کتاب\u200cخانه': ['http://127.0.0.1:43893/fa'], 'كتابخانه': ['http://127.0.0.1:43893/healthy'], 'کتاب خانه': ['http://127.0.0.1:43893/fa'], 'كتاب\u200cخانه': ['http://127.0.0.1:43893/fa']} flags=None normalize equal=False
- PASS pause-resume: expected None got {'paused_seen': True, 'after': {'query': 'pause-probe-term-xyz', 'results': [], 'cached': False, 'pagesScanned': 3, 'jobId': 2, 'message': 'در 3 صفحه اسکن\u200cشده یافت نشد؛ این به معنای نبودن اصطلاح در کل سایت نیست.', 'complete': False}} flags=None pause file created before search; removed after paused state observed
- PASS mark-working-survives-recheck: expected working got working flags=[] 
- PASS wrong-tag-suppressed: expected None got None flags=None 
- PASS delete-hidden: expected None got [] flags=None 
- PASS no-google-connect: expected None got [] flags=None 
  note: test_harness=True forces shutdown state without probing (engine.py ensure_shutdown). allow_loopback=True.
  note: default ensure_shutdown blocked: Shutdown gate is unconfigured; refusing all writes and network probes
  note: connects after google attempt: []
  note: outgoing rows=39

## S-claude-fable-5.1-max — VERIFIED-CLASSIFY 7/8
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] ms injected
- PASS incomplete-html-only: expected working got working flags=[] classifyFetch does not fetch assets; incomplete only if text<40 and html<400
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- FAIL article-about-filter: expected working-not-filtered got filtered flags=[] 
- PASS no-answer: expected unreachable got unreachable flags=[] 
  note: persian=کتابخانه | کتابخانه | کتاب خانه | کتابخانه equal=false

## S-claude-opus-5.6 — VERIFIED-CLASSIFY 8/8
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] loadMs injected
- PASS incomplete: expected working+incomplete got working flags=['incomplete'] truncated injected; HTML alone does not mark incomplete
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- PASS no-answer: expected unreachable got unreachable flags=[] 
  note: classify.ts + parse.ts bundled with esbuild; no network

## S-claude-sonnet-5.6-high — VERIFIED-CLASSIFY 8/8
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] loadMs injected
- PASS incomplete: expected working+incomplete got working flags=['incomplete'] truncated injected; HTML alone does not mark incomplete
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- PASS article-about-filter: expected working-not-filtered got working flags=[] 
- PASS no-answer: expected unreachable got unreachable flags=[] 
  note: classify.ts + parse.ts bundled with esbuild; no network

## S-muse-ember-max — VERIFIED-CLASSIFY 5/8
- PASS healthy: expected working got working flags=[] 
- PASS slow: expected working+slow got working flags=['slow'] loadMs injected; isSlow not a flag string
- FAIL incomplete: expected working+incomplete got working flags=[] classifyResponse never sets incomplete
- PASS captcha: expected unknown got unknown flags=[] 
- PASS forbidden: expected unknown got unknown flags=[] 
- PASS filtered-200: expected filtered got filtered flags=[] 
- FAIL article-about-filter: expected working-not-filtered got filtered flags=[] 
- FAIL no-answer: expected unreachable got unknown flags=[] status 0 falls through to unknown in this function
  note: classifyResponse only; db and fetcher replaced with stubs so this is not a full verify()

## S-inkling-2-small — VERIFIED-CLASSIFY 4/5
- PASS detectBlocking /healthy: expected null got null flags=None detectBlocking only covers captcha/login, not Working/Filtered
- PASS detectBlocking /captcha: expected captcha got captcha flags=None detectBlocking only covers captcha/login, not Working/Filtered
- FAIL detectBlocking /forbidden: expected null got captcha flags=None detectBlocking only covers captcha/login, not Working/Filtered
- PASS detectBlocking /filtered: expected null got null flags=None detectBlocking only covers captcha/login, not Working/Filtered
- PASS detectBlocking /article: expected null got null flags=None detectBlocking only covers captcha/login, not Working/Filtered
  note: persian=کتاب خانه | کتابخانه | کتاب خانه equal=false
  note: Full verify.ts was not executed: it imports undici, drizzle and Postgres. Only html.detectBlocking and normalizePersian ran.

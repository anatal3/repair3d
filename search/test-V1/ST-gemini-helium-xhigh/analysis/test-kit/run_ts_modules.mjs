#!/usr/bin/env node
// Shared black-box module tests for TypeScript/Next.js implementations (IMP-01, 04, 10, 13, 15).
// Uses Node 22 built-in --experimental-strip-types (zero external node_modules needed).
// Clearly records offline_app_start: false (missing node_modules & PostgreSQL).
import { writeFileSync, mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const BASE = '/tmp/repair3d/search';
const RAW_DIR = path.resolve('analysis/raw-results');
mkdirSync(RAW_DIR, { recursive: true });

const FA_VECTORS = [
  ['يادگيري', 'یادگیری'],
  ['كيفيت كتاب', 'کیفیت کتاب'],
  ['برنامه‌نويسي', 'برنامه نویسی'],
  ['دانش‌آموز', 'دانش آموز'],
  ['كلاس‌هاي پایتون', 'کلاس های پایتون'],
];

const FILTER_HTML_TEXT =
  '<!doctype html><html lang="fa"><head><title>پیوندها</title></head><body>' +
  '<h1>مشترک گرامی دسترسی به این سایت امکان پذیر نمی باشد</h1>' +
  '<iframe src="http://10.10.34.254/" width="100%" height="600"></iframe></body></html>';
const FILTER_HTML_IFRAME = '<html><body><iframe src="http://10.10.34.1/blocked"></iframe></body></html>';
const CAPTCHA_HTML =
  '<html><head><title>Verify</title></head><body>' +
  '<p>Please complete the CAPTCHA. لطفاً تیک من ربات نیستم را بزنید.</p>' +
  '<div class="g-recaptcha"></div></body></html>';
const HEALTHY_HTML =
  '<!doctype html><html lang="fa"><head><title>دانش</title></head><body>' +
  '<h1>پایگاه دانش برنامه‌نویسی پایتون</h1>' +
  '<p>این یک صفحه کاملاً سالم است که اطلاعات آموزشی در زمینه یادگیری ماشین و شبکه ارائه می‌دهد.</p>' +
  '</body></html>';

async function load(rel) {
  return import(pathToFileURL(path.join(BASE, rel)).href);
}

function testFa(fn) {
  const rows = FA_VECTORS.map(([a, b]) => {
    const na = String(fn(a));
    const nb = String(fn(b));
    return {
      a, b, na, nb,
      exact: na === nb,
      soft: na.replace(/\u200c/g, ' ').replace(/\s+/g, '') === nb.replace(/\u200c/g, ' ').replace(/\s+/g, ''),
    };
  });
  return {
    pass: rows.every((r) => r.soft),
    exact_all: rows.every((r) => r.exact),
    ya_ok: rows[0].exact,
    kaf_ok: rows[1].exact,
    zwnj_exact: rows[2].exact && rows[3].exact,
    rows,
  };
}

async function run() {
  const results = {};

  // IMP-01
  try {
    const norm = await load('S-claude-fable-5.1-max/src/lib/text/normalize.ts');
    const aho = await load('S-claude-fable-5.1-max/src/lib/text/ahocorasick.ts');
    const url = await load('S-claude-fable-5.1-max/src/lib/url.ts');
    const ac = new aho.AhoCorasick();
    ac.addWord(norm.normalizePersian('پایتون'), 'python');
    ac.addWord(norm.normalizePersian('یادگیری ماشین'), 'ml');
    ac.addWord('pytorch', 'pytorch');
    if (ac.makeAutomaton) ac.makeAutomaton();
    const hay = norm.normalizePersian('آموزش پایتون و يادگيري ماشين با pytorch');
    const hits = typeof ac.iter === 'function' ? [...ac.iter(hay)] : (typeof ac.search === 'function' ? ac.search(hay) : []);
    results['IMP-01'] = {
      id: 'IMP-01', folder: 'S-claude-fable-5.1-max', mode: 'NODE_STRIP_TYPES_STDLIB',
      offline_app_start: { pass: false, reason: 'no node_modules / requires PostgreSQL + cheerio' },
      persian_normalize: testFa(norm.normalizePersian),
      aho: { pass: hits.length === 3, count: hits.length, sample: hits.slice(0, 5) },
      url_norm_sample: url.normalizeUrl('https://WWW.Example.IR/foo/#bar'),
      persists_automaton_json: typeof ac.toJSON === 'function' || typeof ac.serialize === 'function',
    };
  } catch (e) { results['IMP-01'] = { id: 'IMP-01', folder: 'S-claude-fable-5.1-max', error: String(e) }; }

  // IMP-04 & IMP-10
  for (const [aid, folder] of [['IMP-04', 'S-claude-opus-5.6'], ['IMP-10', 'S-claude-sonnet-5.6-high']]) {
    try {
      const norm = await load(`${folder}/src/engine/normalize.ts`);
      const cls = await load(`${folder}/src/engine/classify.ts`);
      const url = await load(`${folder}/src/engine/url.ts`);
      const mk = (rOverrides = {}, pageOverrides = {}) => cls.classify(
        {
          url: 'http://x.ir/', finalUrl: 'http://x.ir/', responded: true, connected: true,
          status: 200, headers: {}, body: HEALTHY_HTML, raw: Buffer.from(HEALTHY_HTML),
          isText: true, loadMs: 120, truncated: false, badCert: false, dnsFiltered: false,
          filtered: '', error: '', ...rOverrides,
        },
        { title: 't', text: 'x'.repeat(200), links: [], assets: [], scripts: 0, hasPassword: false, ...pageOverrides },
        8000,
      );
      results[aid] = {
        id: aid, folder, mode: 'NODE_STRIP_TYPES_STDLIB',
        offline_app_start: { pass: false, reason: 'no node_modules / requires PostgreSQL + cheerio + playwright-core' },
        persian_normalize: testFa(norm.normalize),
        classify: {
          healthy: mk(),
          slow: mk({ loadMs: 15000 }),
          incomplete: mk({ truncated: true }),
          captcha: mk({ body: CAPTCHA_HTML }, { text: 'Please complete the CAPTCHA' }),
          forbidden_403: mk({ status: 403, body: '<h1>403 Forbidden</h1>' }, { text: '403 Forbidden' }),
          filtered_text: mk({ body: FILTER_HTML_TEXT }, { text: 'مشترک گرامی دسترسی به این سایت امکان پذیر نمی باشد' }),
          filtered_iframe: mk({ body: FILTER_HTML_IFRAME }, { text: '' }),
          filtered_ip: mk({ filtered: 'DNS resolved to 10.10.34.254' }),
          unreachable_closed: mk({ responded: false, connected: false, error: 'ECONNREFUSED' }, null),
          connected_no_body: mk({ responded: false, connected: true, error: 'timeout after connect' }, null),
        },
        foreign_host_check: {
          google: url.isForeignHost('fonts.googleapis.com'),
          chabokan: url.isForeignHost('iran.chabokan.net'),
        },
      };
    } catch (e) { results[aid] = { id: aid, folder, error: String(e) }; }
  }

  // IMP-13
  try {
    const fa = await load('S-inkling-2-small/src/lib/persian.ts');
    const html = await load('S-inkling-2-small/src/lib/html.ts');
    const aho = await load('S-inkling-2-small/src/lib/ahocorasick.ts');
    const ac = new aho.AhoCorasick();
    if (typeof ac.add === 'function') {
      ac.add(fa.normalizePersian('پایتون'), 'python');
      ac.add(fa.normalizePersian('یادگیری ماشین'), 'ml');
      ac.add('pytorch', 'pytorch');
      ac.build();
    }
    const hay = fa.normalizePersian('آموزش پایتون و يادگيري ماشين با pytorch');
    const hits = typeof ac.match === 'function' ? ac.match(hay) : (typeof ac.search === 'function' ? ac.search(hay) : []);
    results['IMP-13'] = {
      id: 'IMP-13', folder: 'S-inkling-2-small', mode: 'NODE_STRIP_TYPES_STDLIB',
      offline_app_start: { pass: false, reason: 'no node_modules / requires PostgreSQL + undici' },
      persian_normalize: testFa(fa.normalizePersian),
      aho: { pass: hits.length >= 2, count: hits.length, sample: hits.slice(0, 5), has_disk_cache: typeof aho.saveAutomatonCache === 'function' },
      html_blocking: {
        healthy: html.detectBlocking(HEALTHY_HTML, 'پایگاه دانش برنامه نویسی پایتون و اطلاعات آموزشی در زمینه یادگیری ماشین'),
        captcha: html.detectBlocking(CAPTCHA_HTML, 'Please complete the CAPTCHA'),
        empty: html.detectBlocking('<html><body></body></html>', ''),
      },
      extract_links_sample: html.extractLinks('<a href="/chain/1">next</a><a href="http://10.10.34.1/b">f</a>', 'http://x.ir/chain/0'),
    };
  } catch (e) { results['IMP-13'] = { id: 'IMP-13', folder: 'S-inkling-2-small', error: String(e) }; }

  // IMP-15
  try {
    const norm = await load('S-muse-ember-max/src/lib/normalize.ts');
    const aho = await load('S-muse-ember-max/src/lib/aho.ts');
    const ac = new aho.AhoCorasick([norm.normalizePersian('پایتون'), norm.normalizePersian('یادگیری ماشین'), 'pytorch']);
    const hay = norm.normalizePersian('آموزش پایتون و يادگيري ماشين با pytorch');
    const hits = typeof ac.find === 'function' ? ac.find(hay) : (typeof ac.search === 'function' ? ac.search(hay) : (typeof ac.match === 'function' ? ac.match(hay) : []));
    results['IMP-15'] = {
      id: 'IMP-15', folder: 'S-muse-ember-max', mode: 'NODE_STRIP_TYPES_STDLIB',
      offline_app_start: { pass: false, reason: 'no node_modules / requires PostgreSQL + tsx' },
      persian_normalize: testFa(norm.normalizePersian),
      aho: { pass: hits.length === 3, count: hits.length, sample: hits.slice(0, 5) },
    };
  } catch (e) { results['IMP-15'] = { id: 'IMP-15', folder: 'S-muse-ember-max', error: String(e) }; }

  for (const [aid, data] of Object.entries(results)) {
    writeFileSync(path.join(RAW_DIR, `${aid}_ts_modules.json`), JSON.stringify(data, null, 2));
    const fa = data.persian_normalize || {};
    console.log(`${aid} (${data.folder}): err=${data.error || 'none'} | fa_soft=${fa.pass} fa_exact=${fa.exact_all} zwnj_exact=${fa.zwnj_exact}`);
    if (data.classify) console.log('  classify:', JSON.stringify(Object.fromEntries(Object.entries(data.classify).map(([k, v]) => [k, `${v?.status}(${(v?.flags || []).join(',')})`]))));
    if (data.html_blocking) console.log('  html_blocking:', JSON.stringify(data.html_blocking));
    if (data.aho) console.log('  aho:', JSON.stringify(data.aho));
  }
}

run();

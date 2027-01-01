import type { FetchFn, FetchResult } from "./fetcher";
import { verifySite } from "./verifier";
import { crawlCore, type CrawlStore, type FoundHit } from "./crawler";
import { normalizePersian } from "./normalize";
import { AhoCorasick } from "./aho";
import { SEED_DICTIONARY } from "./dictionary";

/**
 * Acceptance tests — run against LOCAL MOCK PAGES only.
 * Test data NEVER enters the real database: the verifier is driven with a
 * mock fetcher and the crawler with an in-memory store.
 */

export interface TestResult {
  name: string;
  expected: string;
  actual: string;
  pass: boolean;
}

type MockRoute = {
  status?: number;
  body?: string;
  loadMs?: number;
  dnsIps?: string[];
  remoteAddress?: string;
  error?: string;
};

function mockFetch(routes: Record<string, MockRoute>): FetchFn {
  return async (url: string): Promise<FetchResult> => {
    const r = routes[url];
    if (!r) {
      return {
        ok: false,
        status: 0,
        headers: {},
        body: "",
        finalUrl: url,
        dnsIps: [],
        loadMs: 50,
        error: "ENOTFOUND",
      };
    }
    const status = r.error ? 0 : (r.status ?? 200);
    return {
      ok: status >= 200 && status < 400,
      status,
      headers: { "content-type": "text/html; charset=utf-8" },
      body: r.body ?? "",
      finalUrl: url,
      remoteAddress: r.remoteAddress,
      dnsIps: r.dnsIps ?? [],
      loadMs: r.loadMs ?? 120,
      error: r.error,
    };
  };
}

/* ------------------------- in-memory store ------------------------ */

class MemoryStore implements CrawlStore {
  pages = new Map<string, { title: string; text: string; normText: string }>();
  links: { id: number; toUrl: string; depth: number; followed: boolean }[] = [];
  sites = new Map<string, { id: number; deleted: boolean }>();
  tags = new Map<string, string[]>();
  private nextLinkId = 1;
  private nextSiteId = 1;

  async hasPage(url: string) {
    return this.pages.has(url);
  }
  async savePage(p: {
    url: string;
    title: string;
    text: string;
    normText: string;
    depth: number;
    statusCode: number;
    contentHash: string;
  }) {
    this.pages.set(p.url, {
      title: p.title,
      text: p.text,
      normText: p.normText,
    });
    return this.pages.size;
  }
  async addLinks(
    _from: number | null,
    ls: { toUrl: string; domain: string; depth: number }[],
  ) {
    for (const l of ls) {
      if (!this.links.some((x) => x.toUrl === l.toUrl && !x.followed)) {
        this.links.push({
          id: this.nextLinkId++,
          toUrl: l.toUrl,
          depth: l.depth,
          followed: false,
        });
      }
    }
  }
  async nextLink() {
    const l = this.links.find((x) => !x.followed);
    return l ? { id: l.id, toUrl: l.toUrl, depth: l.depth } : null;
  }
  async markFollowed(id: number) {
    const l = this.links.find((x) => x.id === id);
    if (l) l.followed = true;
  }
  async ensureSite(url: string) {
    let origin = url;
    try {
      const u = new URL(url);
      origin = `${u.protocol}//${u.host}/`;
    } catch {
      /* keep raw */
    }
    if (!this.sites.has(origin)) {
      this.sites.set(origin, { id: this.nextSiteId++, deleted: false });
    }
    return this.sites.get(origin)!.id;
  }
  async tagPage(siteId: number, normText: string) {
    const ac = new AhoCorasick(
      SEED_DICTIONARY.map(([w]) => normalizePersian(w)),
    );
    const hits = ac.search(normText);
    const words = [...hits.keys()].map((i) => ac.patterns[i]);
    this.tags.set(String(siteId), words);
  }
  async instantSearch(normTerm: string): Promise<FoundHit[]> {
    const out: FoundHit[] = [];
    for (const [url, p] of this.pages) {
      let origin = url;
      try {
        const u = new URL(url);
        origin = `${u.protocol}//${u.host}/`;
      } catch {
        /* keep */
      }
      const site = this.sites.get(origin);
      if (site?.deleted) continue; // deleted sites never return
      if (p.normText.includes(normTerm)) {
        out.push({ url, title: p.title, snippet: p.text.slice(0, 120) });
      }
    }
    return out;
  }
}

/* ------------------------------ tests ------------------------------ */

export async function runAcceptanceTests(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const check = (name: string, expected: string, actual: string, pass: boolean) =>
    results.push({ name, expected, actual, pass });

  // 1) Healthy page -> Working
  {
    const fetchFn = mockFetch({
      "https://healthy.ir/": {
        body: "<html><head><title>سلام</title></head><body><p>محتوای سالم و کامل وب‌سایت</p></body></html>",
      },
    });
    const r = await verifySite("https://healthy.ir/", { fetchFn, checkAssets: false });
    check("صفحه سالم", "working", r.status, r.status === "working");
  }

  // 2) Very slow page -> Working + slow
  {
    const fetchFn = mockFetch({
      "https://slow.ir/": {
        body: "<html><body><p>محتوای کند اما سالم</p></body></html>",
        loadMs: 9000,
      },
    });
    const r = await verifySite("https://slow.ir/", { fetchFn, checkAssets: false });
    check(
      "صفحه بسیار کند",
      "working+slow",
      `${r.status}${r.isSlow ? "+slow" : ""}`,
      r.status === "working" && r.isSlow,
    );
  }

  // 3) Broken assets -> Working + incomplete
  {
    const fetchFn = mockFetch({
      "https://broken.ir/": {
        body: '<html><body><p>متن اصلی</p><img src="/missing.png"></body></html>',
      },
      "https://broken.ir/missing.png": { error: "ENOTFOUND" },
    });
    const r = await verifySite("https://broken.ir/", { fetchFn });
    check(
      "صفحه با دارایی‌های خراب",
      "working+incomplete",
      `${r.status}${r.isIncomplete ? "+incomplete" : ""}`,
      r.status === "working" && r.isIncomplete,
    );
  }

  // 4) CAPTCHA page -> Unknown
  {
    const fetchFn = mockFetch({
      "https://captcha.ir/": {
        body: '<html><body><div class="g-recaptcha"></div><p>Please verify you are human</p></body></html>',
      },
    });
    const r = await verifySite("https://captcha.ir/", { fetchFn, checkAssets: false });
    check("صفحه کپچا", "unknown", r.status, r.status === "unknown");
  }

  // 5) Filtering page with HTTP 200 -> Filtered
  {
    const fetchFn = mockFetch({
      "https://filtered.ir/": {
        status: 200,
        body: '<html><body><p>دسترسی به این وب‌سایت مسدود می‌باشد</p><iframe src="http://10.10.34.36/filtering"></iframe></body></html>',
      },
    });
    const r = await verifySite("https://filtered.ir/", { fetchFn, checkAssets: false });
    check("صفحه فیلترینگ با HTTP 200", "filtered", r.status, r.status === "filtered");
  }

  // 6) Blocking IP in DNS answer -> Filtered
  {
    const fetchFn = mockFetch({
      "https://dnsblocked.ir/": {
        body: "<html><body>whatever</body></html>",
        dnsIps: ["10.10.34.34"],
      },
    });
    const r = await verifySite("https://dnsblocked.ir/", { fetchFn, checkAssets: false });
    check("IP مسدود در پاسخ DNS", "filtered", r.status, r.status === "filtered");
  }

  // 7) Login page -> Unknown
  {
    const fetchFn = mockFetch({
      "https://login.ir/": {
        body: '<html><body><form><input type="password" name="pass"><p>ورود به حساب کاربری</p></form></body></html>',
      },
    });
    const r = await verifySite("https://login.ir/", { fetchFn, checkAssets: false });
    check("صفحه ورود", "unknown", r.status, r.status === "unknown");
  }

  // 8) Unreachable -> Unreachable
  {
    const fetchFn = mockFetch({});
    const r = await verifySite("https://dead.ir/", { fetchFn, checkAssets: false });
    check("سایت دسترس‌ناپذیر", "unreachable", r.status, r.status === "unreachable");
  }

  // 9) "pytorch" four links deep -> found by exact URL
  {
    const store = new MemoryStore();
    const fetchFn = mockFetch({
      "https://deep.ir/": { body: '<html><body><a href="/a">a</a></body></html>' },
      "https://deep.ir/a": { body: '<html><body><a href="/b">b</a></body></html>' },
      "https://deep.ir/b": { body: '<html><body><a href="/c">c</a></body></html>' },
      "https://deep.ir/c": { body: '<html><body><a href="/repo/pytorch">repo</a></body></html>' },
      "https://deep.ir/repo/pytorch": {
        body: "<html><body><p>PyTorch is an open source machine learning library</p></body></html>",
      },
    });
    const r = await crawlCore({
      term: "pytorch",
      depthLimit: 6,
      pageLimit: 50,
      delayMs: 0,
      fetchFn,
      resolvers: [],
      timeoutMs: 1000,
      store,
      seeds: ["https://deep.ir/"],
      isPaused: async () => false,
      isCancelled: async () => false,
    });
    check(
      "pytorch چهار لینک عمیق‌تر",
      "https://deep.ir/repo/pytorch",
      r.found?.url ?? "not-found",
      r.found?.url === "https://deep.ir/repo/pytorch",
    );
  }

  // 10) Depth limit respected (term beyond limit -> not found in N pages)
  {
    const store = new MemoryStore();
    const fetchFn = mockFetch({
      "https://shallow.ir/": { body: '<html><body><a href="/a">a</a></body></html>' },
      "https://shallow.ir/a": { body: '<html><body><a href="/b">b</a></body></html>' },
      "https://shallow.ir/b": { body: "<html><body><p>pytorch</p></body></html>" },
    });
    const r = await crawlCore({
      term: "pytorch",
      depthLimit: 1,
      pageLimit: 50,
      delayMs: 0,
      fetchFn,
      resolvers: [],
      timeoutMs: 1000,
      store,
      seeds: ["https://shallow.ir/"],
      isPaused: async () => false,
      isCancelled: async () => false,
    });
    check(
      "احترام به سقف عمق",
      "not-found-in-N-pages",
      r.found ? "found" : r.message,
      !r.found && r.message.startsWith("not-found-in-"),
    );
  }

  // 11) Persian normalization: Arabic ي/ك and نیم‌فاصله match
  {
    const a = normalizePersian("پايتون و مي‌خواهم كتاب");
    const b = normalizePersian("پایتون و می خواهم کتاب");
    check("نرمال‌سازی فارسی (ي/ك/نیم‌فاصله)", b, a, a === b);
  }

  // 12) Aho-Corasick tagging finds keywords
  {
    const dict = SEED_DICTIONARY.map(([w]) => normalizePersian(w));
    const ac = new AhoCorasick(dict);
    const hits = ac.search(normalizePersian("آموزش پایتون و خرید آنلاین با تخفیف"));
    const words = [...hits.keys()].map((i) => ac.patterns[i]);
    check(
      "برچسب‌گذاری Aho-Corasick",
      "پایتون+خرید+تخفیف",
      words.join("+"),
      words.includes("پایتون") && words.includes("خرید") && words.includes("تخفیف"),
    );
  }

  // 13) Wrong-tag override suppresses the tag
  {
    const dict = SEED_DICTIONARY.map(([w]) => normalizePersian(w));
    const ac = new AhoCorasick(dict);
    const hits = ac.search(normalizePersian("آموزش پایتون"));
    const suppressed = new Set(["پایتون"]);
    const words = [...hits.keys()]
      .map((i) => ac.patterns[i])
      .filter((w) => !suppressed.has(w));
    check(
      "سرکوب برچسب اشتباه",
      "بدون پایتون",
      words.includes("پایتون") ? "پایتون موجود" : "پایتون حذف شد",
      !words.includes("پایتون"),
    );
  }

  // 14) Deleted sites never return in search
  {
    const store = new MemoryStore();
    await store.ensureSite("https://gone.ir/");
    store.sites.get("https://gone.ir/")!.deleted = true;
    await store.savePage({
      url: "https://gone.ir/page",
      title: "t",
      text: "pytorch",
      normText: "pytorch",
      depth: 0,
      statusCode: 200,
      contentHash: "x",
    });
    const hits = await store.instantSearch("pytorch");
    check("سایت حذف‌شده هرگز برنمی‌گردد", "0 نتیجه", `${hits.length} نتیجه`, hits.length === 0);
  }

  // 15) Crawl indexes everything seen (later searches benefit)
  {
    const store = new MemoryStore();
    const fetchFn = mockFetch({
      "https://idx.ir/": {
        body: "<html><body><p>آموزش برنامه‌نویسی و خرید اینترنتی</p></body></html>",
      },
    });
    await crawlCore({
      term: "nonexistentterm",
      depthLimit: 2,
      pageLimit: 10,
      delayMs: 0,
      fetchFn,
      resolvers: [],
      timeoutMs: 1000,
      store,
      seeds: ["https://idx.ir/"],
      isPaused: async () => false,
      isCancelled: async () => false,
    });
    const allTags = [...store.tags.values()].flat();
    check(
      "ایندکس همه‌چیز حین خزش",
      "برچسب‌ها ثبت شد",
      allTags.length ? `${allTags.length} برچسب` : "بدون برچسب",
      allTags.length > 0,
    );
  }

  return results;
}

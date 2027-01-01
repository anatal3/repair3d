/**
 * Acceptance tests — local mock pages only. Test data NEVER enters app_db.
 * Run: npx tsx scripts/acceptance.ts   (with DATABASE_URL already pointed at app_db_test)
 */
import http from "http";
import type { AddressInfo } from "net";

// Hard guard: never run against the real database
const url = process.env.DATABASE_URL ?? "";
if (!url.includes("app_db_test")) {
  console.error(`FATAL: DATABASE_URL must point at app_db_test, got: ${url || "(unset)"}`);
  process.exit(2);
}

import { db, pool } from "@/db";
import { sites, pages, matches, checkHistory, siteTags, tags, tagSuppressions, userOverrides, settings, crawlJobs, frontier } from "@/db/schema";
import { sql, eq } from "drizzle-orm";

let passed = 0, failed = 0;
const ok = (cond: boolean, name: string, extra = "") => {
  if (cond) { passed++; console.log(`  ✓ PASS  ${name}`); }
  else { failed++; console.error(`  ✗ FAIL  ${name}${extra ? ` — ${extra}` : ""}`); }
};

const LONG_FA = "این یک صفحهٔ آزمایشی سالم با محتوای کافی است و باید به عنوان صفحهٔ کار‌کننده شناسایی شود. ".repeat(6);
const chainD = `<!doctype html><html lang="fa"><head><title>PyTorch داخلی</title></head><body>
<h1>PyTorch — فریم‌ورک یادگیری عمیق</h1><p>PyTorch ابزار اصلی تیم ما برای یادگیری عمیق است. مخزن PyTorch داخلی روی آینهٔ ملی در دسترس است. PyTorch را از همین‌جا بگیرید.</p>
</body></html>`;
const healthyHtml = `<!doctype html><html lang="fa"><head><title>فروشگاه کتاب داخلی</title></head><body><h1>خوش آمدید</h1><p>${LONG_FA}</p></body></html>`;
const brokenHtml = `<!doctype html><html lang="fa"><head><title>صفحهٔ دارایی‌شکسته</title>
<link rel="stylesheet" href="/assets/missing.css"><script src="/assets/missing.js"></script></head>
<body><h1>صفحه با دارایی‌های مرده</h1><img src="/assets/missing.png" alt=""><p>${LONG_FA}</p></body></html>`;
const captchaHtml = `<!doctype html><html><head><title>تأیید هویت</title></head><body><div class="g-recaptcha" data-sitekey="x"></div><p>لطفاً کد امنیتی را وارد کنید. من ربات نیستم</p></body></html>`;
const loginHtml = `<!doctype html><html><head><title>ورود</title></head><body><form method="post"><label>نام کاربری</label><input name="user"><label>گذرواژه</label><input type="password" name="password"><button>ورود به حساب</button></form></body></html>`;
const filteredHtml = `<!doctype html><html lang="fa"><head><title>پایگاه اطلاع‌رسانی فیلترینگ</title></head><body><h1>این سایت فیلتر شده است</h1><p>دسترسی به این آدرس بر اساس قوانین جمهوری اسلامی ایران محدود شده است.</p></body></html>`;
const chainA = `<!doctype html><html><head><title>گره آ</title></head><body><h1>گرهٔ اول</h1><p>${LONG_FA}</p><a href="/chain/b">به بی</a></body></html>`;
const chainB = `<!doctype html><html><head><title>گره بی</title></head><body><h1>گرهٔ دوم</h1><p>${LONG_FA}</p><a href="/chain/c">به سی</a></body></html>`;
const chainC = `<!doctype html><html><head><title>گره سی</title></head><body><h1>گرهٔ سوم</h1><p>${LONG_FA}</p><a href="/chain/d">به دی</a></body></html>`;
const homeHtml = `<!doctype html><html><head><title>خانهٔ تست</title></head><body><h1>خانهٔ زنجیره</h1><p>${LONG_FA}</p><a href="/chain/a">شروع زنجیره</a></body></html>`;

async function main() {
  // Reset test DB (NEVER app_db)
  await db.execute(sql`TRUNCATE sites, pages, links, check_history, tags, site_tags, tag_suppressions, user_overrides, crawl_jobs, frontier, matches, settings RESTART IDENTITY CASCADE`);
  await db.insert(settings).values({ key: "bertinaEnabled", value: false as never }).onConflictDoNothing();

  const server = http.createServer((req, res) => {
    const u = new URL(req.url ?? "/", "http://127.0.0.1");
    const send = (code: number, html: string, delay = 0) => {
      setTimeout(() => { res.writeHead(code, { "content-type": "text/html; charset=utf-8" }); res.end(html); }, delay);
    };
    switch (u.pathname) {
      case "/healthy": return send(200, healthyHtml);
      case "/slow": return send(200, healthyHtml, 2000);
      case "/broken-assets": return send(200, brokenHtml);
      case "/captcha": return send(200, captchaHtml);
      case "/login": return send(200, loginHtml);
      case "/forbidden": return send(403, "<html><body>forbidden</body></html>");
      case "/filtered": return send(200, filteredHtml);
      case "/": return send(200, homeHtml);
      case "/chain/a": return send(200, chainA);
      case "/chain/b": return send(200, chainB);
      case "/chain/c": return send(200, chainC);
      case "/chain/d": return send(200, chainD);
      case "/assets/missing.css":
      case "/assets/missing.js":
      case "/assets/missing.png": return send(404, "not found");
      case "/robots.txt": res.writeHead(404); return res.end("not found");
      default: return send(404, "<html><body>404</body></html>");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  const base = `http://127.0.0.1:${port}`;
  console.log(`mock server on ${base}\n`);

  const { verifySite, __test } = await import("@/lib/verify");
  const { startCrawl, runCrawl } = await import("@/lib/crawl");
  const { searchLocal } = await import("@/lib/search");
  const { getMarkWorkingSet, effectiveStatus } = await import("@/lib/effective");
  const { tagSiteFromText } = await import("@/lib/tagger");
  const { normalizePersian, normalizeUrl, domainOf } = await import("@/lib/persian");

  console.log("== تأییدکنندهٔ سایت ==");
  const mk = async (path: string) => {
    const u = `${base}${path}`;
    const [row] = await db.insert(sites).values({ url: u, domain: "127.0.0.1", name: path, source: "user", status: "unverified" }).returning();
    return row.id as number;
  };
  const v = async (path: string) => verifySite(await mk(path));

  ok((await v("/healthy")).outcome === "working", "صفحةٔ سالم → working");
  const slow = await v("/slow");
  ok(slow.outcome === "working", "صفحةٔ بسیار کند → working (هرگز مرده نیست)");
  ok((slow.loadTimeMs ?? 0) >= 1800, "زمان بارگذاری کند ثبت شد", `got ${slow.loadTimeMs}ms`);
  ok((await v("/broken-assets")).outcome === "working", "صفحةٔ دارای‌دارایی‌شکسته (404 assets) → working");
  ok((await v("/captcha")).outcome === "unknown", "صفحةٔ کپچا → unknown");
  ok((await v("/login")).outcome === "unknown", "صفحةٔ ورود → unknown");
  ok((await v("/forbidden")).outcome === "unknown", "HTTP 403 → unknown");
  const filtered = await v("/filtered");
  ok(filtered.outcome === "filtered", "صفحهٔ فیلترینگ با HTTP 200 → filtered", `got ${filtered.outcome}`);
  ok(__test.ipInRange("10.10.34.17", "10.10.34.0/24") && !__test.ipInRange("10.10.35.17", "10.10.34.0/24"), "تطبیق بازهٔ فیلترینگ ۱۰.۱۰.۳۴.۰/۲۴");
  const unreachableId = await mk("/nonexistent-host-closed");
  // verify against a guaranteed-closed port instead
  await db.update(sites).set({ url: "http://127.0.0.1:9/unreachable-check" }).where(eq(sites.id, unreachableId));
  const unr = await verifySite(unreachableId);
  ok(unr.outcome === "unreachable", "میزبان بی‌پاسخ → unreachable (و سایت نگه داشته می‌شود)", `got ${unr.outcome}`);
  const stillThere = await db.select().from(sites).where(eq(sites.id, unreachableId));
  ok(stillThere.length === 1, "سایت نرسیدنی حذف نمی‌شود");

  console.log("\n== خزش عمیق + یافتن عبارت در عمق ۴ لینک ==");
  const jobId = await startCrawl("pytorch", { maxDepth: 6, maxPages: 30, extraSeeds: [`${base}/`] });
  await runCrawl(jobId);
  const [job] = await db.select().from(crawlJobs).where(eq(crawlJobs.id, jobId));
  ok(job?.status === "done", `خزش پایان یافت (status=${job?.status})`, job?.message ?? "");
  const mRows = await db.select({ pageUrl: pages.url, depth: pages.depth, jobId: matches.jobId, text: pages.text })
    .from(matches).innerJoin(pages, eq(pages.id, matches.pageId)).where(eq(matches.jobId, jobId));
  const deep = mRows.find((r) => r.pageUrl.endsWith("/chain/d"));
  ok(!!deep, "صفحةٔ pytorch در /chain/d پیدا شد", JSON.stringify(mRows.map((r) => r.pageUrl)));
  ok(deep?.depth === 4, "صفحهٔ پیدا شده در عمق ۴ لینک است", `got depth=${deep?.depth}`);
  const dPage = await db.select().from(pages).where(eq(pages.url, `${base}/chain/d`));
  ok(dPage.length === 1 && (dPage[0].text ?? "").includes("PyTorch"), "متن صفحهٔ عمق۴ در پایگاه ذخیره شد");

  console.log("\n== جستجوی نمایهٔ محلی بعد از خزش ==");
  const local = await searchLocal("pytorch");
  ok(local.hits.some((h) => (h.pageUrl ?? "").endsWith("/chain/d")), "نتیجهٔ نمایهٔ محلی شامل URL دقیق /chain/d است");
  ok(local.scannedPages > 0, `صفحات ذخیره‌شده شمارش می‌شوند (${local.scannedPages})`);
  ok(!!local.message.includes("یافت"), "پیام شفاف نتیجه وجود دارد");

  console.log("\n== overrideها ==");
  // manual mark working beats engine
  const [markSite] = await db.insert(sites).values({ url: `${base}/marked-working`, domain: "127.0.0.1", source: "user", status: "unreachable" }).returning();
  await db.insert(userOverrides).values({ siteId: markSite.id, type: "mark_working" });
  const marks = await getMarkWorkingSet([markSite.id]);
  ok(effectiveStatus("unreachable", marks.has(markSite.id)).status === "working", "ثبت دستی «کار می‌کند» بر موتور مقدم است");

  // wrong tag suppression is permanent and retroactive
  const tagNorm = normalizePersian("پایتون");
  const [tagSite] = await db.insert(sites).values({ url: `${base}/tagtest`, domain: "tagtest.local", source: "user", status: "unverified" }).returning();
  await tagSiteFromText(tagSite.id, tagSite.url, "tagtest.local", "آموزش پایتون و جنگو و پایتون پیشرفته " + LONG_FA);
  const before = await db.execute(sql`SELECT t.norm FROM site_tags st JOIN tags t ON t.id = st.tag_id WHERE st.site_id = ${tagSite.id}`);
  ok((before.rows as { norm: string }[]).some((r) => r.norm === tagNorm), "برچسب «پایتون» خودکار ثبت شد");
  await db.insert(tagSuppressions).values({ scope: "url", target: tagSite.url, tagNorm }).onConflictDoNothing();
  const [tagSite2] = await db.insert(sites).values({ url: `${base}/tagtest2`, domain: "tagtest2.local", source: "user", status: "unverified" }).returning();
  await db.insert(tagSuppressions).values({ scope: "url", target: tagSite2.url, tagNorm }).onConflictDoNothing();
  await tagSiteFromText(tagSite2.id, tagSite2.url, "tagtest2.local", "آموزش پایتون و جنگو و پایتون پیشرفته " + LONG_FA);
  const after = await db.execute(sql`SELECT t.norm FROM site_tags st JOIN tags t ON t.id = st.tag_id WHERE st.site_id = ${tagSite2.id}`);
  ok(!(after.rows as { norm: string }[]).some((r) => r.norm === tagNorm), "«برچسب اشتباه» دائمی است و بازنمی‌گردد");

  // delete is permanent: deleted site excluded from local search
  const [delSite] = await db.insert(sites).values({ url: `${base}/todelete`, domain: "todelete.local", name: "سایت حذف‌شونده", source: "user", status: "working" }).returning();
  await db.insert(pages).values({ siteId: delSite.id, url: `${base}/todelete/page`, depth: 0, normText: "کلمهٔ یکتایدئولوژی xyzabc123 در این صفحه است", text: "x", title: "x" });
  await db.update(sites).set({ deleted: true }).where(eq(sites.id, delSite.id));
  const delSearch = await searchLocal("xyzabc123");
  ok(!delSearch.hits.some((h) => h.siteId === delSite.id), "سایت حذف‌شده در نتایج دیده نمی‌شود");

  console.log(`\nنتیجه: ${passed} موفق · ${failed} ناموفق`);
  await pool.end();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(async (e) => {
  console.error("FATAL:", e);
  try { await pool.end(); } catch { /* ignore */ }
  process.exit(1);
});

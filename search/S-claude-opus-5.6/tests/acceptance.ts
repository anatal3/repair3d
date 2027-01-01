/**
 * Acceptance tests:  npx tsx tests/acceptance.ts
 * Uses a throw-away database "<name>_test" and local mock sites only.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import dotenv from "dotenv";
import pg from "pg";
import { startMock, startMute, state } from "./mock-server";

dotenv.config({ quiet: true });
const realUrl = process.env.DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:5432/app_db";
const testUrl = new URL(realUrl);
testUrl.pathname += "_test";
const testDb = testUrl.pathname.slice(1);
assert.ok(testDb.endsWith("_test"));
process.env.DATABASE_URL = testUrl.toString();

async function admin(url: string, sql: string) {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query(sql)).rows;
  } finally {
    await client.end();
  }
}

/** Fingerprint of the real database, to prove the tests never touch it. */
async function realSnapshot() {
  try {
    const [row] = await admin(realUrl, `select (select count(*) from pages) p, (select count(*) from user_overrides) o,
      (select count(*) from sites where host like '%mock.test%') m, (select count(*) from jobs) j`);
    return JSON.stringify(row);
  } catch {
    return "no-schema";
  }
}

let passed = 0;
const failures: string[] = [];
async function test(name: string, fn: () => Promise<void>) {
  const started = Date.now();
  try {
    await fn();
    passed++;
    console.log(`  ✔ ${name} (${((Date.now() - started) / 1000).toFixed(1)}s)`);
  } catch (e) {
    failures.push(name);
    console.log(`  ✘ ${name}\n    ${(e as Error).message}`);
  }
}

async function main() {
  const before = await realSnapshot();
  await admin(realUrl, `drop database if exists ${testDb} with (force)`);
  await admin(realUrl, `create database ${testDb}`);
  const ddl = execFileSync("npx", ["drizzle-kit", "export", "--dialect", "postgresql", "--schema", "./src/db/schema.ts"]).toString();
  await admin(testUrl.toString(), ddl);

  const { hooks, netState } = await import("../src/engine/net");
  const { db, pool } = await import("../src/db");
  const s = await import("../src/db/schema");
  const { saveSettings } = await import("../src/engine/settings");
  const { checkSite } = await import("../src/engine/scheduler");
  const search = await import("../src/engine/search");
  const store = await import("../src/engine/store");
  const { addSource } = await import("../src/engine/sources");
  const { checkUrl } = await import("../src/engine/verify");
  const { closeBrowser, chromiumPath } = await import("../src/engine/browser");
  const { stopTagger, taggerStatus } = await import("../src/engine/tagger");
  const { eq, sql } = await import("drizzle-orm");

  const mock = await startMock();
  const url = (name: string, path = "/", port = mock.port) => `http://${name}.mock.test:${port}${path}`;
  let connected = false;
  hooks.connectivity = async () => connected;
  hooks.resolve = (host) =>
    host.endsWith("filterdns.mock.test") ? ["10.10.34.34"] : host.endsWith(".test") ? ["127.0.0.1"] : [];
  hooks.bertina = `http://bertina.engine.test:${mock.port}/search?q=`;
  await saveSettings({ delayMs: 0, timeoutMs: 2500, longTimeoutMs: 9000, slowMs: 3000, resolvers: ["system"], autoVerify: false, maxPages: 60 });

  const site = async (address: string) => {
    await store.addSites([address], "user", 50);
    await checkSite(address);
    const host = new URL(address).host;
    const [row] = await db.select().from(s.sites).where(eq(s.sites.host, host));
    return row;
  };
  const count = async (table: string) => (await db.execute(sql.raw(`select count(*)::int n from ${table}`))).rows[0].n as number;
  const finished = async (id: number) => {
    await search.ensureWorker(id);
    const [job] = await db.select().from(s.jobs).where(eq(s.jobs.id, id));
    return job;
  };

  console.log("\nAcceptance tests");

  await test("tagger (pyahocorasick) loads the persisted automaton", async () => {
    const t = await taggerStatus();
    assert.ok(t.ok, t.error);
    assert.ok(t.terms > 5000);
  });

  await test("connectivity detected: warning path, nothing recorded", async () => {
    connected = true;
    await assert.rejects(search.startJob("pytorch"), /اتصال بین‌الملل/);
    await assert.rejects(addSource(url("healthy"), "site"), /اتصال بین‌الملل/);
    await store.addSites([url("healthy")], "test-setup", 1);
    assert.equal(await checkSite(url("healthy")), null);
    assert.equal(await count("check_history"), 0);
    assert.equal(await count("pages"), 0);
    assert.equal(await count("jobs"), 0);
    await db.delete(s.sites);
    connected = false;
  });

  await test("pytorch four links deep is found via Bertina and returned by exact URL", async () => {
    const job = await finished(await search.startJob("pytorch"));
    assert.equal(job.status, "done", job.message);
    const { results } = await search.searchIndex("pytorch");
    const hit = results.find((r) => r.url === url("repo", "/mirrors/python/simple/t/"));
    assert.ok(hit, `not found, got ${results.map((r) => r.url).join(" ")}`);
    assert.equal(hit.openUrl, `${hit.url}#torch`);
    assert.equal(hit.status, "working");
  });

  await test("file links are listed but never downloaded", async () => {
    const { results } = await search.searchIndex("pytorch");
    assert.ok(results.some((r) => r.type === "link" && r.url.endsWith("torch-2.0.whl")));
    assert.ok(!state.hits.some((h) => h.endsWith(".whl")));
  });

  await test("second search answers instantly from the index; unknown term is bounded to scanned pages", async () => {
    const t = Date.now();
    assert.ok((await search.searchIndex("pytorch")).results.length);
    assert.ok(Date.now() - t < 1500);
    const none = await search.searchIndex("qqnotpresent");
    assert.equal(none.results.length, 0);
    assert.ok(none.scannedTotal >= 5);
  });

  await test("pause and resume", async () => {
    await db.delete(s.pages);
    const id = await search.startJob("zzmissing");
    await search.controlJob(id, "pause");
    const paused = await finished(id);
    assert.equal(paused.status, "paused");
    await search.controlJob(id, "resume");
    const done = await finished(id);
    assert.equal(done.status, "done", done.message);
    assert.ok(done.scanned > paused.scanned && done.scanned < 60, `scanned ${done.scanned}`);
  });

  await test("own network down: nothing recorded, crawl budget kept, crawl continues afterwards", async () => {
    await db.delete(s.pages);
    await db.delete(s.jobs);
    await db.delete(s.frontier);
    const history = await count("check_history");
    let down = false;
    const normal = hooks.resolve!;
    hooks.networkDown = () => down;
    const id = await search.startJob("pytorch");
    hooks.resolve = (h) => (down ? [] : normal(h));
    down = true;
    await search.ensureWorker(id);
    const during = await count("pages");
    const [job] = await db.select().from(s.jobs).where(eq(s.jobs.id, id));
    assert.equal(job.status, "running");
    await checkSite(url("healthy"));
    assert.ok((await count("check_history")) <= history + 1);
    assert.equal(await count("pages"), during);
    down = false;
    const done = await finished(id);
    assert.equal(done.status, "done");
    assert.ok((await search.searchIndex("pytorch")).results.some((r) => r.url === url("repo", "/mirrors/python/simple/t/")));
    hooks.networkDown = undefined;
    hooks.resolve = normal;
  });

  await test("dead addresses do not use the page budget, and a slow site does not block the others", async () => {
    await db.delete(s.sites);
    await db.delete(s.pages);
    const dead = Array.from({ length: 130 }, (_, i) => `http://dead${i}.mock.test:${mock.closedPort}/`);
    await store.addSites([url("slow"), ...dead], "test", 99);
    await store.addSites([url("healthy")], "test", 1);
    const id = await search.startJob("zzbudget", { maxPages: 20 });
    const begun = Date.now();
    let healthyAt = 0;
    const watch = setInterval(async () => {
      if (!healthyAt && (await db.select().from(s.pages).where(eq(s.pages.url, url("healthy")))).length) healthyAt = Date.now() - begun;
    }, 100);
    const job = await finished(id);
    clearInterval(watch);
    assert.equal(job.status, "done", job.message);
    assert.ok(job.scanned < 20, `scanned ${job.scanned}`);
    assert.ok(healthyAt > 0 && healthyAt < 5000, `healthy page read after ${healthyAt}ms`);
  });

  await test("resume works at once even while a slow request is still under way", async () => {
    await db.delete(s.sites);
    await db.delete(s.pages);
    await store.addSites([url("slow")], "test", 99);
    const id = await search.startJob("zzresume");
    while (!state.hits.slice(-3).some((h) => h.startsWith("slow"))) await new Promise((r) => setTimeout(r, 50));
    await search.controlJob(id, "pause");
    await new Promise((r) => setTimeout(r, 700));
    await store.addSites([url("healthy")], "test", 1);
    await search.controlJob(id, "resume");
    await new Promise((r) => setTimeout(r, 1500));
    const slowDone = (await db.select().from(s.pages).where(eq(s.pages.url, url("slow")))).length;
    const healthyDone = (await db.select().from(s.pages).where(eq(s.pages.url, url("healthy")))).length;
    assert.deepEqual([slowDone, healthyDone], [0, 1]);
    assert.equal((await finished(id)).status, "done");
  });

  await test("healthy page is Working and tagged", async () => {
    const row = await site(url("healthy"));
    assert.equal(row.status, "working", row.reason);
    const tags = (await db.select().from(s.tags).where(eq(s.tags.host, row.host))).map((t) => t.tag);
    assert.ok(tags.includes("#پایتون"), tags.join(" "));
  });

  await test("very slow page is Working + slow (succeeds on the long retry)", async () => {
    const row = await site(url("slow"));
    assert.equal(row.status, "working", row.reason);
    assert.ok(row.flags.includes("slow"), row.flags.join());
  });

  await test("slow pages are read without any browser, as sites and as deep links", async () => {
    await saveSettings({ renderJs: false, useExternalTools: false });
    for (const thorough of [true, false]) {
      const r = await checkUrl(url("slow"), thorough);
      assert.equal(r.status, "working", `thorough=${thorough}: ${r.reason}`);
      assert.equal(r.method, "http-long");
    }
    await saveSettings({ renderJs: true, useExternalTools: true });
  });

  await test("broken assets: Working + incomplete", async () => {
    const row = await site(url("broken"));
    assert.equal(row.status, "working", row.reason);
    assert.ok(row.flags.includes("incomplete"), row.flags.join());
  });

  await test("body that stalls half-way: Working + incomplete", async () => {
    const row = await site(url("stall"));
    assert.equal(row.status, "working", row.reason);
    assert.ok(row.flags.includes("incomplete"), row.flags.join());
  });

  await test("CAPTCHA page is Unknown", async () => {
    const row = await site(url("captcha"));
    assert.equal(row.status, "unknown", row.reason);
    assert.match(row.reason, /CAPTCHA/);
  });

  await test("403 is Unknown", async () => assert.equal((await site(url("forbidden"))).status, "unknown"));

  await test("filtering page with HTTP 200 is Filtered", async () => {
    const row = await site(url("filtered"));
    assert.equal(row.status, "filtered", row.reason);
  });

  await test("DNS answer 10.10.34.34 is Filtered", async () => {
    assert.equal((await site(url("filterdns"))).status, "filtered");
  });

  await test("JavaScript-only page is read with the headless browser", async () => {
    assert.ok(chromiumPath(), "Chromium not installed");
    const outcome = await checkUrl(url("js"));
    assert.equal(outcome.status, "working");
    assert.equal(outcome.method, "headless-render", outcome.reason);
    assert.match(outcome.page!.text, /zzrendered/);
  });

  await test("nothing answering is Unreachable and stays in the database", async () => {
    const row = await site(url("dead", "/", mock.closedPort));
    assert.equal(row.status, "unreachable", row.reason);
    assert.ok(row.nextCheck && row.nextCheck > new Date());
  });

  await test("server that accepts the connection but sends nothing is Unknown, not dead", async () => {
    const mute = await startMute();
    const row = await site(url("mute", "/", mute.port));
    assert.equal(row.status, "unknown", row.reason);
    mute.close();
  });

  await test("a small page merely linking to peyvandha.ir is not Filtered", async () => {
    const { classify } = await import("../src/engine/classify");
    const { fetchUrl } = await import("../src/engine/net");
    const { parsePage } = await import("../src/engine/parse");
    const real = await fetchUrl(url("healthy"));
    const body = '<html><title>x</title><body><a href="http://peyvandha.ir/">پیوندها</a> سلام</body></html>';
    assert.equal(classify({ ...real, body, raw: Buffer.from(body) }, parsePage(body, real.url), 3000).status, "working");
  });

  await test("Google and other foreign platforms are never contacted or added", async () => {
    const { fetchUrl } = await import("../src/engine/net");
    for (const address of ["https://www.google.com/", "https://fonts.googleapis.com/css", "https://cdn.jsdelivr.net/x.js", "https://instagram.com/a"]) {
      const r = await fetchUrl(address);
      assert.equal(r.error, "foreign host, never contacted");
      await store.addSites([address], "link", 15);
    }
    const rows = await db.execute(sql`select 1 from sites where host ~ '(google|jsdelivr|instagram)'`);
    assert.equal(rows.rows.length, 0);
    assert.ok(!netState.ring.some((e) => /google|jsdelivr|instagram/.test(e.host)));
  });

  await test("links on a verified page update the database", async () => {
    await store.savePage(url("healthy", "/links"), {
      status: "working", reason: "", flags: [], method: "test", url: "", httpStatus: 200, loadMs: 1, inconclusive: false, networkDown: false, silent: false,
      page: { title: "t", text: "t", assets: [], sections: [], scripts: 0, hasPassword: false, links: [{ url: "http://newly-found.example.ir/a", anchor: "n" }] },
    }, await store.loadOverrides());
    const [row] = await db.select().from(s.sites).where(eq(s.sites.host, "newly-found.example.ir"));
    assert.equal(row?.status, "unverified");
  });

  await test("a previously working site is not called dead after one or two failures", async () => {
    const second = await startMock();
    const address = url("healthy", "/", second.port);
    assert.equal((await site(address)).status, "working");
    second.close();
    assert.equal((await site(address)).status, "working");
    assert.equal((await site(address)).status, "working");
    assert.equal((await site(address)).status, "unreachable");
  });

  await test("manual 'mark as working' wins over the engine", async () => {
    const host = `filtered.mock.test:${mock.port}`;
    await store.addOverride({ kind: "mark_working", scope: "domain", target: host });
    await checkSite(url("filtered"));
    const hit = (await search.searchIndex("filtered")).results.find((r) => r.host === host);
    assert.ok(hit, "marked site missing from results");
    assert.equal(hit.status, "working");
  });

  await test("'wrong tag' stays suppressed after re-indexing", async () => {
    const host = `healthy.mock.test:${mock.port}`;
    await store.addOverride({ kind: "wrong_tag", scope: "domain", target: host, tag: "#پایتون" });
    await checkSite(url("healthy"));
    const tags = (await db.select().from(s.tags).where(eq(s.tags.host, host))).map((t) => t.tag);
    assert.ok(!tags.includes("#پایتون"), tags.join(" "));
  });

  await test("a deleted site never returns (crawl, discovery, source, index)", async () => {
    await store.addOverride({ kind: "delete", scope: "domain", target: `repo.mock.test:${mock.port}` });
    await db.delete(s.pages);
    await finished(await search.startJob("pytorch"));
    await store.addSites([url("repo", "/mirrors/")], "link", 90);
    await assert.rejects(addSource(url("repo"), "site"));
    const rows = await db.select().from(s.sites).where(eq(s.sites.host, `repo.mock.test:${mock.port}`));
    assert.equal(rows.length, 0);
    assert.ok(!(await search.searchIndex("pytorch")).results.some((r) => r.host.startsWith("repo.")));
  });

  await test("directory source: links are extracted automatically", async () => {
    const { extractSource } = await import("../src/engine/sources");
    await db.insert(s.sources).values({ url: `http://bertina.engine.test:${mock.port}/`, kind: "directory" });
    await db.delete(s.userOverrides);
    await extractSource(`http://bertina.engine.test:${mock.port}/`);
    const rows = await db.select().from(s.sites).where(eq(s.sites.source, "directory"));
    assert.ok(rows.some((r) => r.host.startsWith("repo.mock.test")));
  });

  await test("no connection left this machine", async () => {
    const outside = netState.ring.filter((e) => e.via !== "dns" && e.address && !/^127\./.test(e.address) && !e.address.includes(","));
    assert.equal(outside.length, 0, JSON.stringify(outside.slice(0, 5)));
  });

  await test("test data did not enter the real database", async () => assert.equal(await realSnapshot(), before));

  stopTagger();
  await closeBrowser();
  mock.close();
  await pool.end();
  await admin(realUrl, `drop database if exists ${testDb} with (force)`);
  console.log(`\n${passed} passed, ${failures.length} failed`);
  process.exit(failures.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

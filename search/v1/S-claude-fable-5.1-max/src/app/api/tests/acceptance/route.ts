// Acceptance tests against the local mock pages. Uses MemorySink +
// MemoryFrontier and persistLog=false, so nothing reaches the real database.
import { NextResponse } from "next/server";
import { checkHost } from "@/lib/verify/checker";
import { MemorySink } from "@/lib/store";
import { MemoryFrontier, runCrawl, termVariants, type Hit } from "@/lib/crawl/engine";
import { DEFAULTS, getAllSettings } from "@/lib/settings";
import { normalizePersian } from "@/lib/text/normalize";
import { getAutomaton, tagText } from "@/lib/text/tagger";
import { recentConnections } from "@/lib/net/connlog";
import { handleError } from "@/lib/api";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

interface TestResult {
  name: string;
  pass: boolean;
  expected: string;
  got: string;
  detail?: string;
  ms: number;
}

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const hostHeader = req.headers.get("host") ?? url.host;
    const base = `http://${hostHeader.replace(/^localhost/, "127.0.0.1")}/api/mock`;
    const real = await getAllSettings();
    const settings = { ...DEFAULTS, ...real, slowThresholdMs: 1500, httpTimeoutMs: 20000, httpLongTimeoutMs: 25000, perHostDelayMs: 50, concurrency: 2 };
    const sink = new MemorySink();
    const connBefore = recentConnections().length;
    const results: TestResult[] = [];
    const host = new URL(base).hostname;

    const expectVerdict = async (name: string, path: string, expected: string, extra?: (o: { flags: string[]; reason: string }) => string | null) => {
      const t0 = Date.now();
      const o = await checkHost(host, { preferredUrl: `${base}/${path}`, settings, persistLog: false, useTools: false, skipDns: true });
      const extraFail = extra ? extra(o) : null;
      results.push({ name, pass: o.verdict === expected && !extraFail, expected, got: o.verdict + (o.flags.length ? ` [${o.flags.join(", ")}]` : ""), detail: extraFail ?? o.reason, ms: Date.now() - t0 });
      await sink.applyCheck(host, o);
    };

    await expectVerdict("صفحهٔ سالم → Working", "healthy", "working");
    await expectVerdict("صفحهٔ خیلی کند → Working + slow", "slow?ms=4000", "working", (o) => (o.flags.includes("slow") ? null : "flag 'slow' missing"));
    await expectVerdict("صفحه با فایل‌های شکسته → Working + incomplete", "broken-assets", "working", (o) => (o.flags.includes("incomplete") ? null : "flag 'incomplete' missing"));
    await expectVerdict("صفحهٔ CAPTCHA → Unknown", "captcha", "unknown");
    await expectVerdict("صفحهٔ فیلترینگ با HTTP 200 → Filtered", "filtered", "filtered");

    // deep search: term 4 links deep must be returned by its exact URL
    {
      const t0 = Date.now();
      const frontier = new MemoryFrontier();
      await frontier.push([{ url: `${base}/deep?n=0`, depth: 0, priority: 1 }]);
      const hits: Hit[] = [];
      const res = await runCrawl(termVariants("pytorch"), frontier, sink, { onHit: async (h) => void hits.push(h), onProgress: async () => undefined, shouldStop: async () => false }, settings, { maxDepth: 6, maxPages: 40, persistLog: false, stopOnFirstHit: true });
      const want = `${base}/deep?n=4`;
      const exact = hits.find((h) => h.url === want || h.url.startsWith(want + "#"));
      results.push({
        name: "واژهٔ pytorch چهار لینک عمیق‌تر → با نشانی دقیق برگردد",
        pass: !!exact,
        expected: want,
        got: hits.map((h) => `${h.kind}:${h.url}`).join(" | ") || "(no hits)",
        detail: `${res.scanned} pages scanned, ${res.reason}; depth of hit: ${exact?.depth ?? "-"}`,
        ms: Date.now() - t0,
      });
    }

    // normalization + tagging
    {
      const t0 = Date.now();
      const n = normalizePersian("كتاب‌هاي آموزشي PyTorch");
      const t = tagText(n, getAutomaton()).map((x) => x.tag);
      const pass = n.includes("کتاب") && !n.includes("ك") && t.includes("pytorch");
      results.push({ name: "نرمال‌سازی فارسی (ی/ي، ک/ك، نیم‌فاصله) و برچسب Aho-Corasick", pass, expected: "ک/ی فارسی + تگ pytorch", got: `${n} → #${t.join(" #")}`, ms: Date.now() - t0 });
    }

    // isolation: nothing persisted
    const conns = recentConnections().slice(0, recentConnections().length - connBefore);
    const foreign = conns.filter((c) => c.host !== host && c.host !== "localhost");
    results.push({ name: "جداسازی: داده‌های آزمون وارد پایگاه واقعی نشوند", pass: !sink.persist && foreign.length === 0, expected: "MemorySink, فقط اتصال به 127.0.0.1", got: `${sink.pages.length} pages in memory, ${conns.length} connections, ${foreign.length} non-local`, ms: 0 });

    return NextResponse.json({
      pass: results.every((r) => r.pass),
      results,
      connections: conns.map((c) => ({ host: c.host, port: c.port, protocol: c.protocol, purpose: c.purpose, outcome: c.outcome, ms: c.ms })),
      note: "Nothing from this run was written to the database (MemorySink, persistLog=false).",
    });
  } catch (e) {
    return handleError(e);
  }
}

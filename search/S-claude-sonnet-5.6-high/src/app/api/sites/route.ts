import { and, asc, desc, eq, inArray, or, sql, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { sites, tags } from "@/db/schema";
import { loadOverrides, tagHidden } from "@/engine/store";
import { handle } from "../respond";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return handle(async () => {
    const params = new URL(request.url).searchParams;
    const q = (params.get("q") ?? "").trim().slice(0, 100);
    const status = params.get("status") ?? "";
    const page = Math.max(0, Number(params.get("page")) || 0);
    const o = await loadOverrides();
    const marked = [...o.workingHosts, ...o.workingUrls.values()].map((t) => t.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, ""));
    const filters: SQL[] = [];
    if (q.startsWith("#")) filters.push(sql`${sites.host} in (select host from tags where tag = ${q})`);
    else if (q) {
      const like = `%${q.replace(/[%_\\]/g, "\\$&")}%`;
      filters.push(sql`(${sites.host} ilike ${like} or ${sites.title} ilike ${like})`);
    }
    if (status === "working" && marked.length) filters.push(or(eq(sites.status, "working"), inArray(sites.host, marked))!);
    else if (status) filters.push(eq(sites.status, status));
    const where = filters.length ? and(...filters) : undefined;
    const rows = await db
      .select()
      .from(sites)
      .where(where)
      .orderBy(sql`${sites.lastChecked} desc nulls last`, desc(sites.priority), asc(sites.id))
      .limit(40)
      .offset(page * 40);
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(sites).where(where);
    const tagRows = rows.length ? await db.select().from(tags).where(inArray(tags.host, rows.map((r) => r.host))) : [];
    return {
      total: n,
      sites: rows.map((s) => {
        const manual = o.workingHosts.has(s.host) || o.workingUrls.has(s.url);
        return {
          ...s,
          status: manual ? "working" : s.status,
          markedWorking: manual,
          tags: [...new Set(tagRows.filter((t) => t.host === s.host && !tagHidden(o, t.url, t.tag)).map((t) => t.tag))].slice(0, 10),
        };
      }),
    };
  });
}

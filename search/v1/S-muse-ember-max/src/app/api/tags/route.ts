import { db } from "@/db";
import { tags, overrides, sites } from "@/db/schema";
import { eq, desc, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const tagStats = await db
    .select({
      keyword: tags.keyword,
      category: sql<string>`''`,
      sites: sql<number>`count(distinct ${tags.siteId})::int`,
      totalHits: sql<number>`coalesce(sum(${tags.hits}),0)::int`,
    })
    .from(tags)
    .innerJoin(sites, eq(tags.siteId, sites.id))
    .where(eq(sites.deleted, false))
    .groupBy(tags.keyword)
    .orderBy(sql`count(distinct ${tags.siteId}) desc`)
    .limit(200);

  const wrongTags = await db
    .select({
      id: overrides.id,
      keyword: overrides.keyword,
      domain: overrides.domain,
      siteId: overrides.siteId,
      createdAt: overrides.createdAt,
    })
    .from(overrides)
    .where(eq(overrides.kind, "wrong_tag"))
    .orderBy(desc(overrides.id))
    .limit(100);

  return Response.json({ tagStats, wrongTags });
}

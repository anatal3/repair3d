import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { assertShutdownAllowed } from "@/lib/connectivity";
import { apiError, bodyOf, numberIn } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db.select().from(appSettings);
    return Response.json({ settings: Object.fromEntries(rows.map((row) => [row.key, row.value])) });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await assertShutdownAllowed();
    const body = await bodyOf(request);
    const values = {
      depth: String(numberIn(body.depth, 4, 0, 12)),
      pageLimit: String(numberIn(body.pageLimit, 100, 1, 2000)),
      rateLimit: String(Math.max(0.1, Number(body.rateLimit) || 1)),
    };
    for (const [key, value] of Object.entries(values)) {
      await db.insert(appSettings).values({ key, value, updatedAt: new Date() }).onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
    }
    return Response.json({ ok: true, settings: values });
  } catch (error) {
    return apiError(error);
  }
}

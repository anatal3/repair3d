import { db } from "@/db";
import { jobs } from "@/db/schema";
import { recording } from "@/lib/guard";
import { listSources } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await listSources());
}

export const POST = recording(async (request) => {
  const id = Number((await request.json().catch(() => null))?.id);
  if (!id) return Response.json({ error: "منبع مشخص نیست." }, { status: 400 });
  await db.insert(jobs).values({ kind: "extract", params: JSON.stringify({ source: id }), createdAt: Date.now() });
  return Response.json({ ok: true });
});

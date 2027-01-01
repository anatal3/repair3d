import { db } from "@/db";
import { jobs } from "@/db/schema";
import { markWorking } from "@/lib/actions";
import { recording } from "@/lib/guard";
import { siteHistory } from "@/lib/queries";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_: Request, { params }: Context) {
  return Response.json(await siteHistory(Number((await params).id)));
}

export const PATCH = recording<Context>(async (request, { params }) => {
  const id = Number((await params).id);
  const body = await request.json().catch(() => null);
  if (body?.action === "check") {
    await db.insert(jobs).values({ kind: "verify", params: JSON.stringify({ sites: [id] }), createdAt: Date.now() });
  } else if (body?.action === "working" || body?.action === "not-manual") {
    await markWorking(id, body.action === "working");
  } else {
    return Response.json({ error: "دستور ناشناخته است." }, { status: 400 });
  }
  return Response.json({ ok: true });
});

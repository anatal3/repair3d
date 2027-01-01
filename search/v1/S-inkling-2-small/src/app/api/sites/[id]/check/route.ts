import { verifySite } from "@/lib/verify";
import { assertRecordingAllowed, ConnectivityError } from "@/lib/connectivity";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    await assertRecordingAllowed();
  } catch (e) {
    if (e instanceof ConnectivityError) return Response.json({ error: e.message, code: e.code }, { status: 423 });
    throw e;
  }
  const { id } = await ctx.params;
  const siteId = Number(id);
  try {
    const result = await verifySite(siteId);
    return Response.json({ result });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

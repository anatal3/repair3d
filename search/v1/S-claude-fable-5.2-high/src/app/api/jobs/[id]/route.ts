import { steerJob } from "@/lib/actions";
import { recording } from "@/lib/guard";
import { readLimits } from "@/lib/limits";

export const PATCH = recording<{ params: Promise<{ id: string }> }>(async (request, { params }) => {
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!["pause", "resume", "stop"].includes(body?.action)) return Response.json({ error: "دستور ناشناخته است." }, { status: 400 });
  await steerJob(Number(id), body.action, readLimits(body?.limits));
  return Response.json({ ok: true });
});

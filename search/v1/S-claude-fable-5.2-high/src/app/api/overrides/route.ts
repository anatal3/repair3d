import { undoOverride } from "@/lib/actions";
import { recording } from "@/lib/guard";
import { listOverrides } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await listOverrides());
}

export const DELETE = recording(async (request) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!id) return Response.json({ error: "موردی انتخاب نشده است." }, { status: 400 });
  await undoOverride(id);
  return Response.json({ ok: true });
});

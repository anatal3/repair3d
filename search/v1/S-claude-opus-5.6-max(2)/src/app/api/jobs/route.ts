import { startSearch } from "@/lib/actions";
import { recording } from "@/lib/guard";
import { readLimits } from "@/lib/limits";
import { makeTerm } from "@/lib/text";

export const POST = recording(async (request) => {
  const body = await request.json().catch(() => null);
  const term = String(body?.term ?? "").trim().slice(0, 200);
  if (!makeTerm(term)) return Response.json({ error: "واژه‌ای برای جستجو نیست." }, { status: 400 });
  return Response.json({ id: await startSearch(term, readLimits(body?.limits)) });
});

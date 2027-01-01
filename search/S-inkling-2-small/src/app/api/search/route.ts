import { searchLocal } from "@/lib/search";
import { getMarkWorkingSet, effectiveStatus } from "@/lib/effective";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  if (!q) return Response.json({ error: "عبارت جستجو را وارد کنید" }, { status: 400 });
  const result = await searchLocal(q);
  const marks = await getMarkWorkingSet([...new Set(result.hits.map((h) => h.siteId))]);
  const hits = result.hits.map((h) => ({
    ...h,
    effectiveStatus: effectiveStatus(h.siteStatus, marks.has(h.siteId)).status,
    manualOverride: marks.has(h.siteId),
  }));
  return Response.json({ ...result, hits });
}

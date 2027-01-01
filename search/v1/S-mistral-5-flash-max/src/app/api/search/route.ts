import { assertShutdownAllowed } from "@/lib/connectivity";
import { runEngine, syncSearch } from "@/lib/engine-adapter";
import { apiError, bodyOf, numberIn } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await assertShutdownAllowed();
    const body = await bodyOf(request);
    const query = String(body.query || "").trim();
    if (!query) throw new Error("عبارت جستجو را بنویسید");
    const depth = numberIn(body.depth, 4, 0, 12);
    const pageLimit = numberIn(body.pageLimit, 100, 1, 2000);
    const result = await runEngine<Record<string, unknown>>("search", [query], { depth, pageLimit, timeoutMs: 110_000 });
    await syncSearch(query, result, depth, pageLimit);
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return apiError(error);
  }
}

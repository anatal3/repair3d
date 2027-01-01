import { assertShutdownAllowed } from "@/lib/connectivity";
import { runEngine, syncCheck, type EngineCheck } from "@/lib/engine-adapter";
import { apiError, bodyOf, publicUrl } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await assertShutdownAllowed();
    const body = await bodyOf(request);
    const url = publicUrl(body.url);
    const result = await runEngine<EngineCheck>("check", [url], { timeoutMs: 90_000 });
    await syncCheck(result);
    return Response.json({ ok: true, result });
  } catch (error) {
    return apiError(error);
  }
}

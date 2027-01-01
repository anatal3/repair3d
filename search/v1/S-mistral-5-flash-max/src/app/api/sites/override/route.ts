import { assertShutdownAllowed } from "@/lib/connectivity";
import { runEngine, syncOverride } from "@/lib/engine-adapter";
import { apiError, bodyOf, publicUrl } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await assertShutdownAllowed();
    const body = await bodyOf(request);
    const action = String(body.action || "");
    if (!['delete', 'wrong-tag', 'manual-working'].includes(action)) throw new Error("عملیات override نامعتبر است");
    const url = body.url ? publicUrl(body.url) : undefined;
    const domain = body.domain ? String(body.domain).toLowerCase().replace(/^www\./, "") : undefined;
    const tag = body.tag ? String(body.tag) : undefined;
    const args = [action, ...(url ? ["--url", url] : []), ...(domain ? ["--domain", domain] : []), ...(tag ? ["--tag", tag] : [])];
    await runEngine("override", args);
    await syncOverride(action, url, domain, tag);
    return Response.json({ ok: true });
  } catch (error) {
    return apiError(error);
  }
}

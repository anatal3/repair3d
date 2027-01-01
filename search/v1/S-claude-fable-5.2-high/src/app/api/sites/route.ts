import { addAddresses } from "@/lib/actions";
import { recording } from "@/lib/guard";
import { listSites } from "@/lib/queries";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams;
  const page = Math.max(0, Number(query.get("page")) || 0);
  return Response.json(await listSites(query.get("status") ?? "", query.get("q") ?? "", page));
}

export const POST = recording(async (request) => {
  const body = await request.json().catch(() => null);
  const lines = String(body?.text ?? "").split(/[\n,\s]+/).filter(Boolean);
  if (!lines.length) return Response.json({ error: "نشانی‌ای ننوشته‌اید." }, { status: 400 });
  return Response.json(await addAddresses(lines, Boolean(body?.directory)));
});

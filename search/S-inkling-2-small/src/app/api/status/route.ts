import { probeInternational } from "@/lib/connectivity";
import { stats } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const force = url.searchParams.get("refresh") === "1";
  const connectivity = await probeInternational(force);
  const s = await stats().catch(() => null);
  return Response.json({ connectivity, stats: s });
}

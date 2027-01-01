import { checkInternational } from "@/lib/gate";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const force = url.searchParams.get("refresh") === "1";
  const gate = await checkInternational(force);
  return Response.json(gate);
}

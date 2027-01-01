import { stats } from "@/lib/search";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await stats());
}

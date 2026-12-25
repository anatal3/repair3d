import { getDossier } from "@/lib/dossier-store";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await getDossier());
}

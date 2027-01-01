import { ensureSeeded, getImpls } from "@/lib/store";

export const dynamic = "force-dynamic";

export async function GET() {
  const ok = await ensureSeeded();
  const { rows, fromDb } = await getImpls();
  return Response.json({ seeded: ok, fromDb, implementations: rows.length });
}

import { engineIsUp } from "@/lib/engine";

export const dynamic = "force-dynamic";

/** The web server is healthy on its own; the engine is reported beside it, never hidden. */
export async function GET() {
  return Response.json({ ok: true, engine: (await engineIsUp()) ? "up" : "down" });
}

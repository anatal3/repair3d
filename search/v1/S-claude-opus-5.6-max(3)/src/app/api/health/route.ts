import { callEngine } from "@/lib/engine-process";

export const dynamic = "force-dynamic";

/**
 * The web server is healthy as soon as it answers. The engine starts a moment
 * later, so its state is reported next to it instead of failing the check.
 */
export async function GET() {
  try {
    const answer = await callEngine("/health");
    const body = (await answer.json()) as { state?: string };
    return Response.json({ ok: true, engine: answer.ok ? body.state : "refused" });
  } catch {
    return Response.json({ ok: true, engine: "starting" });
  }
}

import { RAW_FILES, readResult, readText } from "@/lib/analysis";

export const dynamic = "force-dynamic";

/** Serves the raw deliverables (read-only, allow-listed names or bare result file names). */
export async function GET(_request: Request, context: { params: Promise<{ name: string }> }) {
  const { name } = await context.params;
  const decoded = decodeURIComponent(name);
  const text = decoded in RAW_FILES ? await readText(RAW_FILES[decoded]) : await readResult(decoded);
  if (text === null) {
    return Response.json({ error: "not found" }, { status: 404 });
  }
  const type = decoded.endsWith(".json") ? "application/json" : "text/plain";
  return new Response(text, {
    headers: { "Content-Type": `${type}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

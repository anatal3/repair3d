import { runAcceptanceTests } from "@/lib/tests";

export const dynamic = "force-dynamic";

/**
 * Acceptance tests run against local mock pages only.
 * They make NO outgoing connections and write NOTHING to the real database.
 */
export async function POST() {
  const results = await runAcceptanceTests();
  const passed = results.filter((r) => r.pass).length;
  return Response.json({ results, passed, total: results.length });
}

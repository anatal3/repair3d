import { loadComponents, loadSummary } from "@/lib/analysis";

export const dynamic = "force-dynamic";

/** Machine-readable copy of the analysis: shared-test results and the reusable-part list. */
export async function GET() {
  const components = loadComponents();
  return Response.json({
    phase: "analysis only — waiting for approval",
    tests: loadSummary(),
    scores: components.scores,
    components: components.components,
    license_note: components.license_note ?? null,
  });
}

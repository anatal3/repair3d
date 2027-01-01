import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

const FILES: Record<string, string> = {
  REPORT: "analysis/REPORT.md",
  ASSEMBLY_PLAN: "analysis/ASSEMBLY_PLAN.md",
  PROGRESS: "analysis/PROGRESS.md",
  "components": "analysis/components.json",
  "testkit-readme": "analysis/testkit/README.md",
  "testkit-results": "analysis/testkit/results/results.json",
  "mock-server": "analysis/testkit/mock-server.mjs",
  "runner": "analysis/testkit/run.mjs",
};

export async function GET(_req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const rel = FILES[name];
  if (!rel) return Response.json({ ok: false, error: "unknown doc" }, { status: 404 });
  try {
    const body = await readFile(path.join(process.cwd(), rel), "utf8");
    const filename = rel.split("/").pop() ?? name;
    return new Response(body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return Response.json({ ok: false, error: "not found" }, { status: 404 });
  }
}

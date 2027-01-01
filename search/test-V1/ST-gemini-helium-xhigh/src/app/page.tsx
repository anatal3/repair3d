import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import AnalysisDashboard from "@/components/AnalysisDashboard";

export const dynamic = "force-dynamic";

function readJson<T>(subpath: string): T | null {
  const fp = path.join(process.cwd(), "analysis", subpath);
  if (!existsSync(fp)) return null;
  try {
    return JSON.parse(readFileSync(fp, "utf-8")) as T;
  } catch {
    return null;
  }
}

function readText(subpath: string): string {
  const fp = path.join(process.cwd(), "analysis", subpath);
  if (!existsSync(fp)) return "";
  return readFileSync(fp, "utf-8");
}

export default function HomePage() {
  const summary = readJson<Parameters<typeof AnalysisDashboard>[0]["summary"]>("raw-results/summary.json");
  const compFile = readJson<{ components: Parameters<typeof AnalysisDashboard>[0]["components"] }>("components.json");
  const reportMd = readText("REPORT.md");
  const assemblyMd = readText("ASSEMBLY_PLAN.md");
  const imp03 = readJson<Parameters<typeof AnalysisDashboard>[0]["nativeTests"]["imp03"]>("raw-results/IMP-03_native.json");
  const imp14 = readJson<Parameters<typeof AnalysisDashboard>[0]["nativeTests"]["imp14"]>("raw-results/IMP-14_native.json");

  if (!summary) {
    return (
      <main className="p-8 text-center text-slate-300">
        فایل <code>analysis/raw-results/summary.json</code> یافت نشد.
      </main>
    );
  }

  return (
    <AnalysisDashboard
      summary={summary}
      components={compFile?.components ?? []}
      reportMd={reportMd}
      assemblyMd={assemblyMd}
      nativeTests={{ imp03, imp14 }}
    />
  );
}

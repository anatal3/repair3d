import { notFound } from "next/navigation";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { mdToHtml } from "@/lib/md";

export const dynamic = "force-dynamic";

const FILES: Record<string, { file: string; title: string }> = {
  REPORT: { file: "analysis/REPORT.md", title: "REPORT.md — گزارش تحلیل (فارسی)" },
  ASSEMBLY_PLAN: { file: "analysis/ASSEMBLY_PLAN.md", title: "ASSEMBLY_PLAN.md — طرح مونتاژ" },
  PROGRESS: { file: "analysis/PROGRESS.md", title: "PROGRESS.md — فایل پیشرفت و رزومه" },
};

export default async function DocPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const meta = FILES[name];
  if (!meta) notFound();
  let md = "";
  try {
    md = await readFile(path.join(process.cwd(), meta.file), "utf8");
  } catch {
    notFound();
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <a href="/" className="text-sm font-bold text-amber-700">→ بازگشت</a>
        <a href={`/api/docs/${name}`} className="rounded-lg bg-stone-950 px-3 py-1.5 text-sm font-bold text-amber-400">دانلود فایل خام</a>
      </div>
      <article className="doc-body rounded-2xl bg-white p-6 shadow-sm md:p-8" dangerouslySetInnerHTML={{ __html: mdToHtml(md) }} />
    </div>
  );
}

import { notFound } from "next/navigation";
import { DOCS, readDoc, type DocName } from "@/lib/analysis";
import { Markdown } from "@/lib/markdown";

export const dynamic = "force-dynamic";

export default async function DocPage({ params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!Object.prototype.hasOwnProperty.call(DOCS, name)) notFound();
  const doc = DOCS[name as DocName];
  return (
    <section className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200 sm:p-8">
      <p className="mb-4 text-xs text-slate-500">
        <span>{doc.title}</span> · <code dir="ltr">analysis/{doc.file}</code>
      </p>
      <Markdown source={readDoc(name as DocName)} dir={doc.dir} />
    </section>
  );
}

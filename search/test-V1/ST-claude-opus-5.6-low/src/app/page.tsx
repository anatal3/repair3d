import { readFile } from "node:fs/promises";
import { join } from "node:path";
import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

export const dynamic = "force-dynamic";

const DOCS = {
  report: { label: "گزارش", file: "REPORT.md" },
  plan: { label: "برنامه‌ی مونتاژ", file: "ASSEMBLY_PLAN.md" },
  components: { label: "قطعه‌ها", file: "components.json" },
} as const;

type Key = keyof typeof DOCS;
type Part = {
  component: string; name: string; source_folder: string; paths: string[]; score: number;
  extraction: string; evidence: string; role: string; license: string;
};

async function load(file: string) {
  return readFile(join(process.cwd(), "analysis", file), "utf8");
}

function Parts({ parts }: { parts: Part[] }) {
  return (
    <div className="doc">
      <h1>قطعه‌های قابل استفاده</h1>
      <div className="scroll">
        <table>
          <thead>
            <tr><th>جزء</th><th>قطعه</th><th>پوشه</th><th>مسیر</th><th>امتیاز</th><th>نقش</th><th>جداسازی</th><th>سند</th><th>مجوز</th></tr>
          </thead>
          <tbody>
            {parts.map((p) => (
              <tr key={p.source_folder + p.name}>
                <td>{p.component}</td><td>{p.name}</td><td><code>{p.source_folder}</code></td>
                <td>{p.paths.map((x) => <code key={x} className="path">{x}</code>)}</td>
                <td>{p.score}</td><td>{p.role}</td><td>{p.extraction}</td><td>{p.evidence}</td><td>{p.license}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ doc?: string }> }) {
  const { doc } = await searchParams;
  const key: Key = doc && doc in DOCS ? (doc as Key) : "report";
  const text = await load(DOCS[key].file);
  return (
    <>
      <nav className="tabs" aria-label="سندها">
        {(Object.keys(DOCS) as Key[]).map((k) => (
          <Link key={k} href={`/?doc=${k}`} aria-current={k === key ? "page" : undefined}>{DOCS[k].label}</Link>
        ))}
      </nav>
      <main>
        {key === "components" ? (
          <Parts parts={(JSON.parse(text) as { parts: Part[] }).parts} />
        ) : (
          <article className="doc">
            <Markdown remarkPlugins={[remarkGfm]} components={{ table: (p) => <div className="scroll"><table>{p.children}</table></div> }}>{text}</Markdown>
          </article>
        )}
      </main>
    </>
  );
}

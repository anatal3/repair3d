import type { JobView, Rung } from "@/lib/types";
import { fa } from "@/lib/format";

const WIDTH = 16;

/** Panes for one depth: found first, then opened, waiting, and not opened. */
function panes(rung: Rung): string[] {
  const total = rung.opened + rung.waiting + rung.failed;
  if (!total) return [];
  const scale = Math.max(1, total / WIDTH);
  const size = (n: number) => (n ? Math.max(1, Math.round(n / scale)) : 0);
  const found = Math.min(size(rung.hits), WIDTH);
  const row = [
    ...Array<string>(found).fill("bg-saffron"),
    ...Array<string>(Math.max(0, size(rung.opened) - found)).fill("bg-glass"),
    ...Array<string>(size(rung.waiting)).fill("border border-glass/60"),
    ...Array<string>(size(rung.failed)).fill("bg-line"),
  ];
  return row.slice(0, WIDTH);
}

/** How deep the crawl went, link by link, and where the term turned up. */
export function DepthLadder({ job }: { job: JobView }) {
  const deepest = Math.max(job.maxDepth, ...job.ladder.map((r) => r.depth), 0);
  const rungs = Array.from({ length: deepest + 1 }, (_, depth) =>
    job.ladder.find((r) => r.depth === depth) ?? { depth, opened: 0, waiting: 0, failed: 0, hits: 0 });
  return (
    <figure>
      <figcaption className="mb-2 text-sm text-soft">عمق پیوندها، از صفحهٔ آغاز تا پایین‌ترین لایه</figcaption>
      <ol className="space-y-1">
        {rungs.map((rung) => (
          <li key={rung.depth} className="grid grid-cols-[1.5rem_1fr_3rem] items-center gap-2 text-sm"
            aria-label={`عمق ${fa(rung.depth)}: ${fa(rung.opened)} صفحه باز شده، ${fa(rung.hits)} مورد پیدا شده، ${fa(rung.waiting)} در صف`}>
            <span className="text-soft">{fa(rung.depth)}</span>
            <span aria-hidden className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${WIDTH}, 1fr)` }}>
              {panes(rung).map((tone, i) => <span key={i} className={`pane-new h-4 ${tone}`} />)}
            </span>
            <span className="text-end">{fa(rung.opened)}</span>
          </li>
        ))}
      </ol>
      <p aria-hidden className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-soft">
        <Key tone="bg-saffron" text="پیدا شد" />
        <Key tone="bg-glass" text="باز شد" />
        <Key tone="border border-glass/60" text="در صف" />
        <Key tone="bg-line" text="باز نشد" />
      </p>
    </figure>
  );
}

function Key({ tone, text }: { tone: string; text: string }) {
  return <span className="inline-flex items-center gap-1.5"><span className={`size-3 ${tone}`} />{text}</span>;
}

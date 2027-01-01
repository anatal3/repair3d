import type { ReactNode } from "react";

/** Small, dependency-free Markdown renderer for the analysis documents (headings, tables, lists, quotes, code). */

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let last = 0;
  let index = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) out.push(text.slice(last, match.index));
    const token = match[0];
    const key = `${keyBase}-${index++}`;
    if (token.startsWith("`")) {
      out.push(
        <code key={key} dir="ltr" className="rounded bg-slate-100 px-1 py-0.5 text-[0.85em] text-slate-800 [unicode-bidi:isolate]">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      out.push(<strong key={key} className="font-semibold text-slate-950">{inline(token.slice(2, -2), key)}</strong>);
    }
    last = match.index + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const LIST = /^(\s*)([-*]|\d+\.)\s+(.*)$/;
const isSeparator = (row: string[]) => row.length > 0 && row.every((cell) => /^:?-+:?$/.test(cell));
const splitRow = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());

export function Markdown({ source, dir }: { source: string; dir: "rtl" | "ltr" }) {
  const lines = source.replace(/<!--[\s\S]*?-->/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let key = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.trim().startsWith("```")) {
      const buffer: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) buffer.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={key++} dir="ltr" className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-left text-xs leading-6 text-slate-100">
          {buffer.join("\n")}
        </pre>,
      );
      continue;
    }
    const heading = /^(#{1,4})\s+(.*)$/.exec(line);
    if (heading) {
      const level = heading[1].length;
      const content = inline(heading[2], `h${key}`);
      if (level === 1) blocks.push(<h1 key={key++} className="mt-2 text-2xl font-bold leading-10 text-slate-950">{content}</h1>);
      else if (level === 2) blocks.push(<h2 key={key++} className="mt-10 border-b border-slate-200 pb-2 text-xl font-bold text-slate-950">{content}</h2>);
      else blocks.push(<h3 key={key++} className="mt-7 text-base font-bold text-slate-900">{content}</h3>);
      i++;
      continue;
    }
    if (line.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) rows.push(splitRow(lines[i++]));
      const [head, ...rest] = rows;
      const body = rest.filter((row) => !isSeparator(row));
      const tableKey = key++;
      blocks.push(
        <div key={tableKey} className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-max border-collapse text-sm">
            <thead className="bg-slate-50">
              <tr>
                {head.map((cell, c) => (
                  <th key={c} dir="auto" className="border-b border-slate-200 px-3 py-2 text-start font-semibold text-slate-700">
                    {inline(cell, `t${tableKey}h${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {body.map((row, r) => (
                <tr key={r} className="odd:bg-white even:bg-slate-50/60">
                  {row.map((cell, c) => (
                    <td key={c} dir="auto" className="max-w-md border-b border-slate-100 px-3 py-2 align-top leading-6 text-slate-800">
                      {inline(cell, `t${tableKey}r${r}c${c}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*>/.test(line)) {
      const buffer: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) buffer.push(lines[i++].replace(/^\s*>\s?/, ""));
      const quoteKey = key++;
      blocks.push(
        <blockquote key={quoteKey} className="rounded-xl border-s-4 border-amber-400 bg-amber-50 px-4 py-3 text-sm leading-7 text-amber-950">
          {buffer.map((text, n) => (
            <p key={n}>{inline(text, `q${quoteKey}-${n}`)}</p>
          ))}
        </blockquote>,
      );
      continue;
    }
    if (LIST.test(line)) {
      const items: { indent: number; marker: string; text: string }[] = [];
      while (i < lines.length && lines[i].trim()) {
        const item = LIST.exec(lines[i]);
        if (item) items.push({ indent: item[1].length, marker: item[2], text: item[3] });
        else if (items.length) items[items.length - 1].text += " " + lines[i].trim();
        i++;
      }
      const listKey = key++;
      blocks.push(
        <ul key={listKey} className="space-y-2 text-[0.95rem] leading-7 text-slate-800">
          {items.map((item, n) => (
            <li key={n} className="flex gap-2" style={{ marginInlineStart: `${Math.min(item.indent, 8) * 0.6}rem` }}>
              <span className="shrink-0 select-none text-slate-400">{/^\d/.test(item.marker) ? item.marker : "•"}</span>
              <span>{inline(item.text, `l${listKey}-${n}`)}</span>
            </li>
          ))}
        </ul>,
      );
      continue;
    }
    const buffer: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*>|```)/.test(lines[i]) && !lines[i].trim().startsWith("|") && !LIST.test(lines[i])) {
      buffer.push(lines[i++].trim());
    }
    if (!buffer.length) buffer.push(lines[i++].trim());
    blocks.push(
      <p key={key} className="text-[0.95rem] leading-8 text-slate-800">
        {inline(buffer.join(" "), `p${key}`)}
      </p>,
    );
    key++;
  }

  return (
    <article dir={dir} className="space-y-4">
      {blocks}
    </article>
  );
}

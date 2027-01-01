import type { ReactNode } from "react";

/** Small dependency-free Markdown renderer (headings, lists, tables, code, quotes, inline bold/code/links). */

function inline(text: string, keyBase: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyBase}-${i++}`;
    if (tok.startsWith("**")) {
      out.push(<strong key={key} className="font-semibold text-slate-900">{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("`")) {
      out.push(
        <code key={key} dir="ltr" className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em] text-teal-900 [unicode-bidi:isolate]">
          {tok.slice(1, -1)}
        </code>,
      );
    } else {
      const mm = /\[([^\]]+)\]\(([^)]+)\)/.exec(tok)!;
      const safe = /^(https?:\/\/|\/|#)/.test(mm[2]) ? mm[2] : "#";
      out.push(<a key={key} href={safe} className="text-teal-700 underline underline-offset-2">{mm[1]}</a>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

export function Markdown({ source }: { source: string }) {
  const lines = source.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const line = lines[i];
    const key = `b${k++}`;
    if (!line.trim()) {
      i++;
      continue;
    }
    if (line.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) buf.push(lines[i++]);
      i++;
      blocks.push(
        <pre key={key} dir="ltr" className="my-3 overflow-x-auto rounded-lg bg-slate-900 p-3 text-left font-mono text-xs leading-relaxed text-slate-100">
          {buf.join("\n")}
        </pre>,
      );
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = h[1].length;
      const cls = [
        "mt-2 mb-4 text-2xl font-bold text-slate-900",
        "mt-8 mb-3 border-b border-slate-200 pb-2 text-xl font-bold text-slate-900",
        "mt-6 mb-2 text-lg font-semibold text-teal-900",
        "mt-4 mb-1 text-base font-semibold text-slate-800",
      ][level - 1];
      const content = inline(h[2], key);
      blocks.push(
        level === 1 ? <h1 key={key} className={cls}>{content}</h1>
          : level === 2 ? <h2 key={key} className={cls}>{content}</h2>
            : level === 3 ? <h3 key={key} className={cls}>{content}</h3>
              : <h4 key={key} className={cls}>{content}</h4>,
      );
      i++;
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={key} className="my-4 overflow-x-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-slate-50 text-slate-700">
              <tr>{head.map((c, j) => <th key={j} className="border-b border-slate-200 px-2.5 py-2 text-start font-semibold">{inline(c, `${key}h${j}`)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className="odd:bg-white even:bg-slate-50/60">
                  {r.map((c, j) => <td key={j} className="border-b border-slate-100 px-2.5 py-1.5 align-top leading-relaxed">{inline(c, `${key}r${ri}c${j}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^\s*([-*]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: { text: string; depth: number }[] = [];
      while (i < lines.length && (/^\s*([-*]|\d+\.)\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const mm = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (mm) items.push({ text: mm[3], depth: mm[1].length >= 2 ? 1 : 0 });
        else items[items.length - 1].text += " " + lines[i].trim();
        i++;
      }
      const body = items.map((it, j) => (
        <li key={j} className={it.depth ? "ms-6 list-[circle]" : ""}>{inline(it.text, `${key}i${j}`)}</li>
      ));
      blocks.push(
        ordered
          ? <ol key={key} className="my-2 list-decimal space-y-1 ps-6 leading-relaxed">{body}</ol>
          : <ul key={key} className="my-2 list-disc space-y-1 ps-6 leading-relaxed">{body}</ul>,
      );
      continue;
    }
    if (line.startsWith(">")) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) buf.push(lines[i++].replace(/^>\s?/, ""));
      blocks.push(
        <blockquote key={key} className="my-3 rounded-e-lg border-s-4 border-amber-400 bg-amber-50 px-4 py-2 leading-relaxed text-amber-950">
          {inline(buf.join(" "), key)}
        </blockquote>,
      );
      continue;
    }
    if (/^-{3,}$/.test(line.trim())) {
      blocks.push(<hr key={key} className="my-6 border-slate-200" />);
      i++;
      continue;
    }
    const buf: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|```|>|\s*\||\s*([-*]|\d+\.)\s)/.test(lines[i])) buf.push(lines[i++]);
    blocks.push(<p key={key} className="my-2 leading-8 text-slate-700">{inline(buf.join(" "), key)}</p>);
  }
  return <article className="max-w-none">{blocks}</article>;
}

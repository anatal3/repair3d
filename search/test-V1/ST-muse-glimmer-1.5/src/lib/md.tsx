import { Fragment, type ReactNode } from "react";

/** Minimal, safe markdown renderer for the analysis reports (no external deps, no raw HTML). */
function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function inline(text: string, keyPrefix: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(<Fragment key={`${keyPrefix}-t${i++}`}>{text.slice(last, m.index)}</Fragment>);
    const tok = m[0];
    if (tok.startsWith("**")) {
      parts.push(<strong key={`${keyPrefix}-b${i++}`}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith("`")) {
      parts.push(<code key={`${keyPrefix}-c${i++}`} dir="ltr" className="rounded bg-slate-100 px-1 py-0.5 text-[0.85em]">{tok.slice(1, -1)}</code>);
    } else {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) parts.push(<a key={`${keyPrefix}-a${i++}`} href={lm[2]} dir="ltr" className="text-sky-700 underline">{lm[1]}</a>);
      else parts.push(<Fragment key={`${keyPrefix}-x${i++}`}>{tok}</Fragment>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) parts.push(<Fragment key={`${keyPrefix}-end`}>{text.slice(last)}</Fragment>);
  return parts;
}

export function renderMarkdown(src: string): ReactNode[] {
  const lines = src.split(/\r?\n/);
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  const nextKey = () => `k${key++}`;
  while (i < lines.length) {
    const line = lines[i];
    if (line.trim() === "") { i++; continue; }
    // Fenced code block
    if (line.startsWith("```")) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) { buf.push(lines[i]); i++; }
      i++;
      out.push(<pre key={nextKey()} dir="ltr" className="overflow-x-auto rounded-xl bg-slate-900 p-4 text-left text-[13px] leading-6 text-slate-100">{buf.join("\n")}</pre>);
      continue;
    }
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) {
      const level = h[1].length;
      const cls = level === 1 ? "text-3xl font-black" : level === 2 ? "mt-8 border-b border-slate-200 pb-2 text-2xl font-black" : level === 3 ? "mt-6 text-xl font-bold" : "mt-5 text-lg font-bold";
      const Tag = `h${level}` as "h1" | "h2" | "h3" | "h4";
      out.push(<Tag key={nextKey()} className={cls}>{inline(h[2], nextKey())}</Tag>);
      i++; continue;
    }
    // Table
    if (line.trim().startsWith("|") && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
      const header = line.split("|").slice(1, -1).map((c) => c.trim());
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(lines[i].split("|").slice(1, -1).map((c) => c.trim()));
        i++;
      }
      out.push(
        <div key={nextKey()} className="overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full border-collapse text-sm">
            <thead><tr className="bg-slate-100">{header.map((c, ci) => <th key={ci} className="border-b border-slate-200 px-3 py-2 text-right font-bold">{inline(c, `th${ci}`)}</th>)}</tr></thead>
            <tbody>{rows.map((r, ri) => <tr key={ri} className={ri % 2 ? "bg-slate-50" : ""}>{r.map((c, ci) => <td key={ci} className="border-b border-slate-100 px-3 py-2 align-top">{inline(c, `r${ri}c${ci}`)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      );
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(<li key={nextKey()} className="my-1 leading-7">{inline(lines[i].replace(/^[-*]\s+/, ""), nextKey())}</li>);
        i++;
      }
      out.push(<ul key={nextKey()} className="list-disc space-y-1 pr-6">{items}</ul>);
      continue;
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(<li key={nextKey()} className="my-1 leading-7">{inline(lines[i].replace(/^\d+\.\s+/, ""), nextKey())}</li>);
        i++;
      }
      out.push(<ol key={nextKey()} className="list-decimal space-y-1 pr-6">{items}</ol>);
      continue;
    }
    if (line.startsWith("> ")) {
      out.push(<blockquote key={nextKey()} className="rounded-r-xl border-r-4 border-sky-600 bg-sky-50 px-4 py-3 leading-7">{inline(line.slice(2), nextKey())}</blockquote>);
      i++; continue;
    }
    // Paragraph (join wrapped lines)
    const buf = [line]; i++;
    while (i < lines.length && lines[i].trim() !== "" && !lines[i].startsWith("#") && !lines[i].trim().startsWith("|") && !/^[-*]\s+/.test(lines[i]) && !/^\d+\.\s+/.test(lines[i])) {
      buf.push(lines[i]); i++;
    }
    out.push(<p key={nextKey()} className="my-3 leading-8">{inline(buf.join(" "), nextKey())}</p>);
  }
  return out;
}

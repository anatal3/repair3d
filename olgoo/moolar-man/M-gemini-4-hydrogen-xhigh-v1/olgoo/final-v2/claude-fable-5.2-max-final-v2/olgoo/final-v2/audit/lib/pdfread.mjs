/**
 * خوانندهٔ مستقل PDF: جدول xref، جریان‌های فشرده و عملگرهای رسم را خودش می‌خواند و ماتریس تبدیل را دنبال می‌کند.
 * هیچ چیزی از کد برنامه import نمی‌کند. خروجی هر برگ: فهرست شکل‌های رسم‌شده با مختصات روی کاغذ بر حسب میلی‌متر
 * (مبدأ بالا-چپ برگ)، تا مقیاس، نقطه‌ها و کادر متن‌ها از روی خودِ فایل اندازه گرفته شوند.
 */
import { inflateSync } from "node:zlib";

const MM = 25.4 / 72;
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const ID = [1, 0, 0, 1, 0, 0];

export function parsePdf(bytes) {
  const buf = Buffer.from(bytes);
  const txt = buf.toString("latin1");
  if (!txt.startsWith("%PDF-")) throw new Error("not a PDF");
  const sx = txt.lastIndexOf("startxref");
  const xrefPos = parseInt(txt.slice(sx + 9).trim(), 10);
  const head = /^xref\s+(\d+)\s+(\d+)\s*\n/.exec(txt.slice(xrefPos, xrefPos + 40));
  if (!head) throw new Error("xref not found");
  const count = +head[2];
  let p = xrefPos + head[0].length;
  const offs = [];
  for (let i = 0; i < count; i++, p += 20) offs.push(parseInt(txt.slice(p, p + 10), 10));
  const trailer = txt.slice(p);
  const root = +/\/Root (\d+) 0 R/.exec(trailer)[1];
  const order = offs.map((o, i) => [o, i]).filter(([, i]) => i > 0).sort((a, b) => a[0] - b[0]);
  const objs = {};
  let raw = "";
  order.forEach(([o, i], k) => {
    const end = k + 1 < order.length ? order[k + 1][0] : xrefPos;
    const body = txt.slice(o, end);
    if (!body.startsWith(`${i} 0 obj`)) throw new Error(`xref offset of object ${i} is wrong`);
    const sm = body.indexOf("stream\n");
    let dict = body;
    let stream = null;
    if (sm >= 0 && /\/Length \d+/.test(body.slice(0, sm))) {
      dict = body.slice(0, sm);
      const len = +/\/Length (\d+)/.exec(dict)[1];
      let data = buf.subarray(o + sm + 7, o + sm + 7 + len);
      if (/\/FlateDecode/.test(dict)) data = inflateSync(data);
      stream = data.toString("latin1");
    }
    objs[i] = { dict, stream };
    raw += `${dict}\n${stream ?? ""}\n`;
  });
  const pagesId = +/\/Pages (\d+) 0 R/.exec(objs[root].dict)[1];
  const kids = [.../(\d+) 0 R/g[Symbol.matchAll](/\/Kids \[([^\]]*)\]/.exec(objs[pagesId].dict)[1])].map((m) => +m[1]);
  const pages = kids.map((id) => {
    const d = objs[id].dict;
    const mb = /\/MediaBox \[([^\]]*)\]/.exec(d)[1].trim().split(/\s+/).map(Number);
    const xo = /\/XObject << \/P (\d+) 0 R >>/.exec(d);
    return { id, w: (mb[2] - mb[0]) * MM, h: (mb[3] - mb[1]) * MM, wPt: mb[2], hPt: mb[3], content: objs[+/\/Contents (\d+) 0 R/.exec(d)[1]].stream, form: xo ? objs[+xo[1]] : null };
  });
  // هیچ عدد نامعتبری نباید در فایل باشد
  const bad = (raw.match(/\b(?:NaN|-?Infinity)\b/g) ?? []).length;
  return { pages, objs, bad, bytes: buf.length };
}

const TOKEN = /\[[^\]]*\]|\/[^\s[\]<>()/]+|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[A-Za-z*]+/g;

/**
 * اجرای یک جریان محتوا. toPaper نقطهٔ دستگاه (pt) را به mm روی کاغذ می‌برد؛ برای خواندن خودِ فرم، همانی بده.
 * خروجی: [{ kind: stroke|fill|clip|text, sub: [{ pts, closed, curves, rect }], scale, lw, form, box }]
 */
export function interpret(content, toPaper, form = null, ctm0 = ID, out = [], inForm = false) {
  const tokens = content.match(TOKEN) ?? [];
  let ctm = ctm0;
  const stack = [];
  let ops = [];
  let subs = [];
  let cur = null;
  let lw = 1;
  let text = null; // بلوک متن: q با cm خیلی کوچک (قلم/۱۰۰۰)
  const tp = (x, y) => toPaper(ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]);
  const scale = () => Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2]));
  const boxOf = (ss) => {
    const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    for (const s of ss) for (const q of s.pts) {
      b.x0 = Math.min(b.x0, q[0]); b.x1 = Math.max(b.x1, q[0]); b.y0 = Math.min(b.y0, q[1]); b.y1 = Math.max(b.y1, q[1]);
    }
    return b;
  };
  const paint = (kind) => {
    if (cur) subs.push(cur);
    if (subs.length) {
      const box = boxOf(subs);
      if (text && kind === "fill") {
        text.n++;
        text.box.x0 = Math.min(text.box.x0, box.x0); text.box.x1 = Math.max(text.box.x1, box.x1);
        text.box.y0 = Math.min(text.box.y0, box.y0); text.box.y1 = Math.max(text.box.y1, box.y1);
      } else out.push({ kind, sub: subs, scale: scale(), lw, form: inForm, box });
    }
    subs = [];
    cur = null;
  };
  let last = [0, 0];
  for (const t of tokens) {
    const c = t.charCodeAt(0);
    if (t[0] === "[" || t[0] === "/" || (c >= 48 && c <= 57) || c === 45 || c === 43 || c === 46) {
      ops.push(t[0] === "[" || t[0] === "/" ? t : Number(t));
      continue;
    }
    switch (t) {
      case "q": stack.push({ ctm, lw, text }); break;
      case "Q": {
        const s = stack.pop();
        if (text && s && s.text !== text) out.push({ kind: "text", sub: [], scale: scale(), lw, form: inForm, box: text.box, glyphs: text.n });
        if (s) ({ ctm, lw, text } = s);
        break;
      }
      case "cm": {
        const m = ops.slice(-6);
        ctm = mul(m, ctm);
        if (Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) < 0.02) text = { n: 0, box: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity } };
        break;
      }
      case "m": if (cur) subs.push(cur); last = ops.slice(-2); cur = { pts: [tp(...last)], closed: false, curves: 0, user: [last] }; break;
      case "l": last = ops.slice(-2); cur?.pts.push(tp(...last)); cur?.user.push(last); break;
      case "c": {
        const a = ops.slice(-6);
        if (cur) {
          const p0 = last;
          for (const u of [0.25, 0.5, 0.75, 1]) {
            const v = 1 - u;
            cur.pts.push(tp(v * v * v * p0[0] + 3 * v * v * u * a[0] + 3 * v * u * u * a[2] + u * u * u * a[4], v * v * v * p0[1] + 3 * v * v * u * a[1] + 3 * v * u * u * a[3] + u * u * u * a[5]));
          }
          cur.curves++;
          cur.user.push([a[4], a[5]]);
        }
        last = [a[4], a[5]];
        break;
      }
      case "h": if (cur) cur.closed = true; break;
      case "re": {
        const [x, y, w, h] = ops.slice(-4);
        if (cur) subs.push(cur);
        cur = { pts: [tp(x, y), tp(x + w, y), tp(x + w, y + h), tp(x, y + h)], closed: true, curves: 0, rect: true, user: [[x, y], [x + w, y + h]] };
        break;
      }
      case "S": paint("stroke"); break;
      case "f": case "F": case "f*": paint("fill"); break;
      case "B": case "B*": paint("fill"); break;
      case "n": paint("clip"); break;
      case "W": case "W*": break;
      case "w": lw = ops[ops.length - 1]; break;
      case "Do": if (form?.stream) interpret(form.stream, toPaper, null, ctm, out, true); break;
      default: break;
    }
    ops = [];
  }
  return out;
}

/** همهٔ شکل‌های یک برگ روی کاغذ (mm، مبدأ بالا-چپ) */
export const pagePrims = (page) => interpret(page.content, (X, Y) => [X * MM, (page.hPt - Y) * MM], page.form);
/** شکل‌های خودِ فرم الگو در مختصات خودش (همان mm صحنه) */
export const formPrims = (page) => (page.form ? interpret(page.form.stream, (X, Y) => [X, Y]) : []);
/** نسبت مقیاس یک شکل به ۱:۱ (۱ یعنی هر واحد رسم دقیقاً یک میلی‌متر روی کاغذ) */
export const K_PT = 72 / 25.4;
export const isLine2 = (p) => p.kind === "stroke" && p.sub.length === 1 && p.sub[0].pts.length === 2 && !p.sub[0].curves;

/**
 * خوانندهٔ مستقل PDF: جدول xref، جریان محتوای هر برگ و مفسر کوچک عملگرهای مسیر.
 * خروجی مختصات همه بر حسب میلی‌متر و y رو به پایین از لبهٔ بالای برگ است.
 * از هیچ کد برنامهٔ الگو استفاده نمی‌شود.
 */
import zlib from "node:zlib";

const K = 72 / 25.4;
const mul = (m, c) => [
  m[0] * c[0] + m[1] * c[2],
  m[0] * c[1] + m[1] * c[3],
  m[2] * c[0] + m[3] * c[2],
  m[2] * c[1] + m[3] * c[3],
  m[4] * c[0] + m[5] * c[2] + c[4],
  m[4] * c[1] + m[5] * c[3] + c[5],
];

export function interpret(content, ph, xobj = null, ctm0 = [1, 0, 0, 1, 0, 0]) {
  const T = content.split(/\s+/).filter(Boolean);
  let ctm = ctm0;
  let name = "";
  let sc = [0, 0, 0];
  let fc = [0, 0, 0];
  let lw = 1;
  const stack = [];
  const strokes = [];
  const fills = [];
  const texts = [];
  let text = null;
  const textStack = [];
  let sub = null;
  let path = [];
  const nums = [];
  const X = (x, y) => [(ctm[0] * x + ctm[2] * y + ctm[4]) / K, ph - (ctm[1] * x + ctm[3] * y + ctm[5]) / K];
  const boxOf = (p) => {
    const b = [Infinity, Infinity, -Infinity, -Infinity];
    const g = (q) => {
      b[0] = Math.min(b[0], q[0]);
      b[1] = Math.min(b[1], q[1]);
      b[2] = Math.max(b[2], q[0]);
      b[3] = Math.max(b[3], q[1]);
    };
    for (const s of p)
      for (const e of s.segs) {
        g(e.a);
        if (e.k === "L") g(e.b);
        else
          for (let i = 0; i <= 12; i++) {
            const t = i / 12;
            const m = 1 - t;
            g([
              m * m * m * e.a[0] + 3 * m * m * t * e.c1[0] + 3 * m * t * t * e.c2[0] + t * t * t * e.b[0],
              m * m * m * e.a[1] + 3 * m * m * t * e.c1[1] + 3 * m * t * t * e.c2[1] + t * t * t * e.b[1],
            ]);
          }
      }
    return b;
  };
  const isCircle = (p) => p.length === 1 && p[0].segs.filter((e) => e.k === "C").length === 4 && p[0].segs.length <= 5;
  for (const t of T) {
    const c0 = t[0];
    if (c0 === "-" || c0 === "." || (c0 >= "0" && c0 <= "9")) {
      nums.push(Number(t));
      continue;
    }
    const n = nums;
    if (c0 === "/") name = t;
    switch (t) {
      case "q":
        stack.push({ ctm, sc, fc, lw });
        if (text) textStack.push(text);
        text = null;
        break;
      case "Q": {
        if (text) {
          texts.push(text);
          text = null;
        }
        const s = stack.pop();
        if (s) ({ ctm, sc, fc, lw } = s);
        text = textStack.pop() || null;
        break;
      }
      case "cm":
        ctm = mul(n, ctm);
        if (!text && Math.abs(n[0]) < 0.05 && Math.abs(n[3]) < 0.05) text = { bbox: null, glyphs: 0 };
        break;
      case "m":
        sub = { segs: [], start: X(n[0], n[1]) };
        path.push(sub);
        break;
      case "l": {
        const q = X(n[0], n[1]);
        sub.segs.push({ k: "L", a: sub.segs.length ? sub.segs.at(-1).b : sub.start, b: q });
        break;
      }
      case "c": {
        const q = X(n[4], n[5]);
        sub.segs.push({ k: "C", a: sub.segs.length ? sub.segs.at(-1).b : sub.start, c1: X(n[0], n[1]), c2: X(n[2], n[3]), b: q });
        break;
      }
      case "h":
        if (sub) sub.segs.push({ k: "L", a: sub.segs.at(-1)?.b ?? sub.start, b: sub.start });
        break;
      case "re": {
        const p = [X(n[0], n[1]), X(n[0] + n[2], n[1]), X(n[0] + n[2], n[1] + n[3]), X(n[0], n[1] + n[3]), X(n[0], n[1])];
        sub = { start: p[0], rect: true, segs: p.slice(1).map((b, i) => ({ k: "L", a: p[i], b })) };
        path.push(sub);
        break;
      }
      case "S":
      case "s":
        strokes.push({ color: sc, width: lw * Math.hypot(ctm[0], ctm[1]), subs: path.map((s) => s.segs), rects: path.filter((s) => s.rect).length });
        path = [];
        sub = null;
        break;
      case "f":
      case "F":
      case "f*":
      case "B":
      case "B*":
      case "b":
      case "b*": {
        const box = path.length ? boxOf(path) : null;
        if (text && box) {
          text.glyphs++;
          if (!text.bbox) text.bbox = box;
          else {
            text.bbox = [Math.min(text.bbox[0], box[0]), Math.min(text.bbox[1], box[1]), Math.max(text.bbox[2], box[2]), Math.max(text.bbox[3], box[3])];
          }
        } else if (box) fills.push({ color: fc, box, circle: isCircle(path) });
        path = [];
        sub = null;
        break;
      }
      case "n":
        path = [];
        sub = null;
        break;
      case "Do": {
        // محتوای یک Form XObject (مثل الگوی مشترک کاشی‌ها) با همان ماتریس جاری رسم می‌شود
        const sub = xobj?.[name];
        if (sub) {
          const r = interpret(sub, ph, xobj, ctm);
          strokes.push(...r.strokes);
          fills.push(...r.fills);
          texts.push(...r.texts.map((t) => ({ ...t, xo: true })));
        }
        break;
      }
      case "w":
        lw = n[0];
        break;
      case "RG":
        sc = [n[0], n[1], n[2]];
        break;
      case "rg":
        fc = [n[0], n[1], n[2]];
        break;
      case "G":
        sc = [n[0], n[0], n[0]];
        break;
      case "g":
        fc = [n[0], n[0], n[0]];
        break;
      default:
    }
    nums.length = 0;
  }
  return { strokes, fills, texts };
}

export function parsePdf(bytes) {
  const buf = Buffer.from(bytes);
  const latin = buf.toString("latin1");
  const sx = latin.lastIndexOf("startxref");
  const xrefPos = Number(latin.slice(sx + 9).trim().split(/\s+/)[0]);
  const head = latin.slice(xrefPos, xrefPos + 64);
  const hm = /^xref\s+(\d+)\s+(\d+)\s*\n/.exec(head);
  if (!hm) throw new Error("xref not found");
  const start = Number(hm[1]);
  const count = Number(hm[2]);
  let p = xrefPos + hm[0].length;
  const offs = [];
  for (let i = 0; i < count; i++) {
    const line = latin.slice(p, p + 20);
    if (line[17] === "n") offs[start + i] = Number(line.slice(0, 10));
    p += 20;
  }
  const objects = new Map();
  const read = (id) => {
    if (objects.has(id)) return objects.get(id);
    const pos = offs[id];
    if (pos === undefined) return null;
    const m = /^(\d+) 0 obj\n/.exec(latin.slice(pos, pos + 32));
    if (!m || Number(m[1]) !== id) throw new Error(`object ${id} not at xref offset`);
    const from = pos + m[0].length;
    const si = latin.indexOf("stream", from);
    const ei = latin.indexOf("endobj", from);
    let dict;
    let data = null;
    if (si >= 0 && si < ei && si - from < 4000) {
      dict = latin.slice(from, si);
      const len = Number(/\/Length (\d+)/.exec(dict)[1]);
      let ds = si + 6;
      if (latin[ds] === "\r") ds++;
      if (latin[ds] === "\n") ds++;
      data = buf.subarray(ds, ds + len);
      if (/FlateDecode/.test(dict)) data = new Uint8Array(zlib.inflateSync(data));
    } else dict = latin.slice(from, ei);
    const o = { dict, data };
    objects.set(id, o);
    return o;
  };
  const all = [];
  for (let i = 0; i < count; i++) if (offs[i] !== undefined) all.push(read(i));
  const pagesObj = all.find((o) => /\/Type \/Pages\b/.test(o.dict));
  const kids = [...pagesObj.dict.matchAll(/(\d+) 0 R/g)].map((m) => Number(m[1]));
  const pages = kids.map((id) => {
    const pg = read(id);
    const mb = /\/MediaBox \[([^\]]+)\]/.exec(pg.dict)[1].trim().split(/\s+/).map(Number);
    const cid = Number(/\/Contents (\d+) 0 R/.exec(pg.dict)[1]);
    const content = new TextDecoder().decode(read(cid).data);
    const xm = /\/XObject <<([^>]*)>>/.exec(pg.dict);
    const xobj = {};
    if (xm) for (const g of xm[1].matchAll(/\/(\w+) (\d+) 0 R/g)) xobj[`/${g[1]}`] = new TextDecoder().decode(read(Number(g[2])).data);
    const pw = mb[2] / K;
    const ph = mb[3] / K;
    return { pw, ph, mediabox: mb, ...interpret(content, ph, xobj) };
  });
  const bad = { nan: /NaN/.test(latin), inf: /Infinity/.test(latin) };
  return { pages, ...bad };
}

/**
 * خوانندهٔ مستقل PDF: جریان محتوای هر برگ را باز می‌کند و عملگرهای ترسیم را
 * در مختصات میلی‌متر برمی‌گرداند. هیچ کدی از برنامهٔ الگوکش استفاده نمی‌کند.
 */
import zlib from "node:zlib";

const K = 72 / 25.4; // point per mm

function inflate(bytes) {
  try {
    return zlib.inflateSync(Buffer.from(bytes));
  } catch {
    try {
      return zlib.inflateRawSync(Buffer.from(bytes));
    } catch {
      return bytes;
    }
  }
}

const enc = new TextDecoder("latin1");

/** جدول xref را می‌خواند تا هر شیء دقیقاً از روی آفست خودش بریده شود */
function parseXref(raw) {
  const txt = latin(raw);
  const m = /startxref\s+(\d+)/.exec(txt);
  if (!m) return null;
  const start = Number(m[1]);
  const head = latin(raw.subarray(start, Math.min(raw.length, start + 4096)));
  const size = /\/Size\s+(\d+)/.exec(head)?.[1];
  if (!size) return null;
  const offs = [];
  const re = /(\d{10})\s+(\d{5})\s+([nf])/g;
  let mm;
  while ((mm = re.exec(head))) offs.push(mm[1] === "0000000000" ? -1 : Number(mm[1]));
  return { offs, size: Number(size) };
}

const latin = (b) => Buffer.from(b).toString("latin1");

function objectsFrom(raw) {
  const out = new Map();
  const x = parseXref(raw);
  if (x) {
    for (let i = 1; i < x.offs.length; i++) {
      const off = x.offs[i];
      if (off < 0 || off >= raw.length) continue;
      const head = latin(raw.subarray(off, Math.min(raw.length, off + 400)));
      const m = /^\s*(\d+)\s+0\s+obj/.exec(head);
      if (!m) continue;
      const id = Number(m[1]);
      const si = head.indexOf("stream", m[0].length);
      const dictEnd = head.indexOf("endobj");
      if (si >= 0 && (dictEnd < 0 || si < dictEnd)) {
        const dict = head.slice(m[0].length, si);
        const len = Number(/\/Length\s+(\d+)/.exec(dict)?.[1] ?? NaN);
        const nl = raw.subarray(off + si + 6, off + si + 9);
        const skip = nl[0] === 13 && nl[1] === 10 ? 2 : nl[0] === 10 || nl[0] === 13 ? 1 : 0;
        const begin = off + si + 6 + skip;
        const buf = Number.isFinite(len) ? raw.subarray(begin, begin + len) : raw.subarray(begin, raw.indexOf("endstream", begin));
        out.set(id, { dict, stream: /FlateDecode/.test(dict) ? inflate(buf) : buf });
      } else {
        out.set(id, { dict: head.slice(m[0].length, dictEnd < 0 ? undefined : dictEnd) });
      }
    }
    return out;
  }
  // بدون xref: جست‌وجوی ساده
  const txt = latin(raw);
  const re = /(\d+)\s+0\s+obj/g;
  let mm;
  while ((mm = re.exec(txt))) {
    const start = mm.index + mm[0].length;
    const end = txt.indexOf("endobj", start);
    out.set(Number(mm[1]), { dict: txt.slice(start, end) });
  }
  return out;
}

function streamOf(obj, raw) {
  if (!obj) return null;
  if (obj.stream) return obj.stream;
  const i = obj.dict.indexOf("stream");
  if (i < 0) return null;
  const after = obj.dict.slice(i + 6).replace(/^\r?\n/, "");
  const j = after.indexOf("endstream");
  return j < 0 ? null : (/FlateDecode/.test(obj.dict) ? inflate(Buffer.from(after.slice(0, j), "latin1")) : Buffer.from(after.slice(0, j), "latin1"));
}

function dict(objTxt) {
  const i = objTxt.indexOf("<<");
  const j = objTxt.lastIndexOf(">>");
  return i >= 0 && j > i ? objTxt.slice(i, j + 2) : "";
}

const num = (v) => parseFloat(v);

/** ضرب ماتریس‌های PDF: اول a روی نقطه، بعد b */
const mul = (a, b) => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];
const app = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
/** وارون ماتریس، برای برگرداندن نقطه به مختصات میلی‌متر */
const inv = (m) => {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) return [1, 0, 0, 1, 0, 0];
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
};

/** تمام عملگرهای ترسیم یک جریان محتوا را به فهرست تخت عملیات تبدیل می‌کند */
function runContent(content, ctm0, resources, objects, raw, out, depth = 0, pageH = 0) {
  const toks = content.match(/\/[A-Za-z0-9*]+|<<|>>|\[[^\]]*\]|[^\s]+/g) ?? [];
  let ctm = ctm0;
  let stack = [];
  // نقطهٔ مختصات محتوا → میلی‌متر صفحه (واحد کاربر PDF نقطه است و ۱ میلی‌متر = K نقطه)
  const mmOf = (p) => ({ x: p.x / K, y: pageH - p.y / K });
  let cur = [];
  let sub = [];
  let op = "";
  let lw = 0;
  let color = "";
  let dash = "";
  const flush = (kind) => {
    if (sub.length) {
      cur.push({ pts: sub, op: kind });
      sub = [];
    }
  };
  const emit = (kind) => {
    flush(kind);
    if (cur.length) {
      out.paths.push({ op: kind, width: lw, color, dash, ctm: [...ctm], scale: Math.sqrt(Math.abs(ctm[0] * ctm[3] - ctm[1] * ctm[2])) / K, paths: cur });
      cur = [];
    }
    op = "";
  };
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (t === "q") { stack.push([ctm, lw, color, dash]); }
    else if (t === "Q") { const s = stack.pop(); if (s) { ctm = s[0]; lw = s[1]; color = s[2]; dash = s[3]; } }
    else if (t === "cm") {
      const v = toks.slice(i - 6, i).map(num);
      ctm = mul(v, ctm);
    } else if (t === "m" || t === "l") {
      const v = toks.slice(i - 2, i).map(num);
      if (t === "m") flush(op || "m");
      sub.push(mmOf(app(ctm, v[0], v[1])));
    } else if (t === "c") {
      const v = toks.slice(i - 6, i).map(num);
      for (let k = 0; k < 6; k += 2) sub.push(mmOf(app(ctm, v[k], v[k + 1])));
    } else if (t === "re") {
      const v = toks.slice(i - 4, i).map(num);
      const [x, y, w, h] = v;
      flush(op || "m");
      sub.push(mmOf(app(ctm, x, y)), mmOf(app(ctm, x + w, y)), mmOf(app(ctm, x + w, y + h)), mmOf(app(ctm, x, y + h)), mmOf(app(ctm, x, y)));
    } else if (t === "h") { flush(op || "m"); }
    else if (t === "S" || t === "s" || t === "f" || t === "f*" || t === "B" || t === "b" || t === "n" || t === "W n" || t === "W") {
      if (t === "W" && toks[i + 1] === "n") { emit("clip"); i++; } else emit(t === "s" ? "S" : t === "b" ? "B" : t);
    } else if (t === "w") lw = num(toks[i - 1]);
    else if (t === "RG" || t === "rg") color = toks.slice(i - 3, i).map(num).join(",");
    else if (t === "d") dash = toks[i - 1];
    else if (t === "Do") {
      const name = toks[i - 1].slice(1);
      const xo = (resources.match(new RegExp(`/${name}\\s+(\\d+)\\s+0\\s+R`)) ?? [])[1];
      if (xo && depth < 6) {
        const o = objects.get(Number(xo));
        if (o) {
          const c = latin(streamOf(o, raw) ?? Buffer.alloc(0));
          const m2 = o.dict.match(/\/BBox \[([^\]]*)\]/);
          out.forms.push({ name, bbox: m2 ? m2[1].split(/\s+/).map(num) : null, ctm: [...ctm] });
          runContent(c, ctm, dict(o.dict), objects, raw, out, depth + 1, pageH);
        }
      }
    } else if (t === "Tm") out.texts.push({ ctm: [...ctm], args: toks.slice(i - 6, i).map(num) });
  }
}

/** کل فایل را تجزیه می‌کند و برای هر برگ مختصات میلی‌متری می‌دهد */
export function readPdf(bytes) {
  const raw = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
  const objects = objectsFrom(raw);
  const pages = [];
  for (const [id, o] of objects) {
    const d = o.dict;
    if (!/\/Type\s*\/Page\b/.test(d) || /\/Type\s*\/Pages\b/.test(d)) continue;
    const mb = d.match(/\/MediaBox\s*\[([^\]]*)\]/);
    const box = mb ? mb[1].trim().split(/\s+/).map(num) : [0, 0, 0, 0];
    const cm = d.match(/\/Contents\s+(\d+)\s+0\s+R/);
    const out = { id, mediaBox: { w: (box[2] - box[0]) / K, h: (box[3] - box[1]) / K }, paths: [], forms: [], texts: [] };
    if (cm) {
      const c = objects.get(Number(cm[1]));
      if (c) {
        const content = latin(streamOf(c, raw) ?? Buffer.alloc(0));
        // ماتریس پایه: میلی‌متر → نقطه، با محور y وارونه
        // مختصات محتوا خودش میلی‌متر است و «cm» بیرونی آن را به نقطه می‌برد؛ پس ماتریس اولیه یکه است
        runContent(content, [1, 0, 0, 1, 0, 0], dict(d), objects, raw, out, 0, (box[3] - box[1]) / K);
      }
    }
    pages.push(out);
  }
  pages.sort((a, b) => a.id - b.id);
  return { pages, objects, text: latin(raw) };
}

/** مربع کالیبراسیون: چهارضلعیِ بستهٔ تقریباً ۱۰۰×۱۰۰ میلی‌متر */
export function findSquare(page) {
  const hits = [];
  for (const p of page.paths) {
    const all = p.paths.flatMap((s) => s.pts);
    if (all.length < 4) continue;
    const xs = all.map((q) => q.x), ys = all.map((q) => q.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (Math.abs(w - 100) < 1.5 && Math.abs(h - 100) < 1.5) hits.push({ w, h, scale: p.scale, op: p.op, pts: all });
  }
  return hits;
}

/** خط‌کش‌ها: پاره‌خط‌های افقی به طول ۵۰ میلی‌متر و نوار زرد ۱۸۰ میلی‌متری */
export function findRulers(page) {
  const r50 = [];
  const tape = [];
  for (const p of page.paths) {
    for (const s of p.paths) {
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], b = s.pts[i];
        if (Math.abs(a.y - b.y) < 0.02 && Math.abs(Math.abs(b.x - a.x) - 50) < 0.05 && p.op === "S") r50.push({ a, b, width: p.width, scale: p.scale });
      }
    }
    const all = p.paths.flatMap((s) => s.pts);
    if (all.length >= 4) {
      const xs = all.map((q) => q.x), ys = all.map((q) => q.y);
      const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      if (Math.abs(w - 180) < 1 && Math.abs(h - 6) < 1 && p.op === "f") tape.push({ w, h, scale: p.scale });
    }
  }
  return { r50, tape };
}

/** دایره‌های توپر (نقاط شماره‌دار): مسیر بستهٔ چهار قوس با شعاع ۰٫۷۵ میلی‌متر */
export function findDiscs(page) {
  const out = [];
  for (const p of page.paths) {
    if (p.op !== "f") continue;
    const n = p.paths.reduce((c, s) => c + s.pts.length, 0);
    if (n < 12 || n > 20) continue;
    const all = p.paths.flatMap((s) => s.pts);
    const xs = all.map((q) => q.x), ys = all.map((q) => q.y);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (Math.abs(p.scale - 1) > 1e-6) continue;
    const r = (w + h) / 4;
    if (r > 0.4 && r < 1.4) {
      // آزمون دایره بودن: همهٔ نقاط به یک اندازه از مرکز دور باشند
      const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
      const err = Math.max(...all.map((q) => Math.abs(Math.hypot(q.x - cx, q.y - cy) - r)));
      out.push({ cx, cy, r, err, scale: p.scale, color: p.color, closed: Math.hypot(all[0].x - all[all.length - 1].x, all[0].y - all[all.length - 1].y) < 0.05 });
    }
  }
  return out;
}

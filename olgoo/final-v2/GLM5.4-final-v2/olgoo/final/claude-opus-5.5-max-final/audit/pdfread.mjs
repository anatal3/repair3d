// خوانندهٔ مستقل PDF (به کد برنامه وابسته نیست): اشیا، برگ‌ها و مفسر محتوای صفحه.
import zlib from "node:zlib";

const latin = (b) => Buffer.from(b).toString("latin1");

export function readPdf(bytes) {
  const buf = Buffer.from(bytes);
  const s = latin(buf);
  const objs = new Map();
  const re = /(\d+) 0 obj\n/g;
  let m;
  while ((m = re.exec(s))) {
    const id = +m[1];
    const start = m.index + m[0].length;
    const st = s.indexOf("stream\n", start);
    const eo = s.indexOf("\nendobj", start);
    if (st !== -1 && st < eo && s.slice(start, st).includes("/Length")) {
      const dict = s.slice(start, st);
      const len = +/\/Length (\d+)/.exec(dict)[1];
      const data = buf.subarray(st + 7, st + 7 + len);
      const content = /FlateDecode/.test(dict) ? zlib.inflateSync(data).toString("latin1") : latin(data);
      objs.set(id, { dict, content });
      re.lastIndex = st + 7 + len;
    } else objs.set(id, { dict: s.slice(start, eo) });
  }
  const root = +/\/Root (\d+) 0 R/.exec(s)[1];
  const pagesId = +/\/Pages (\d+) 0 R/.exec(objs.get(root).dict)[1];
  const kids = [...objs.get(pagesId).dict.match(/\/Kids \[(.*?)\]/)[1].matchAll(/(\d+) 0 R/g)].map((k) => +k[1]);
  const pages = kids.map((k) => {
    const d = objs.get(k).dict;
    const mb = /\/MediaBox \[([^\]]+)\]/.exec(d)[1].trim().split(/\s+/).map(Number);
    const contents = +/\/Contents (\d+) 0 R/.exec(d)[1];
    const xo = /\/XObject << \/P (\d+) 0 R/.exec(d);
    return {
      mediaBox: mb, wPt: mb[2] - mb[0], hPt: mb[3] - mb[1], wMm: ((mb[2] - mb[0]) * 25.4) / 72, hMm: ((mb[3] - mb[1]) * 25.4) / 72,
      content: objs.get(contents).content, form: xo ? objs.get(+xo[1]) : null,
      extra: /\/(Rotate|CropBox|UserUnit|TrimBox|BleedBox)/.test(d),
    };
  });
  return { objs, pages, catalog: objs.get(root).dict };
}

const mulM = (a, b) => [ // a سپس b  (a اول اعمال می‌شود)
  a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
];
const ap = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

/**
 * محتوای یک برگ را اجرا می‌کند و فهرست شکل‌ها را در «میلی‌متر برگ» (مبدأ بالا-چپ، y رو به پایین) می‌دهد.
 * تبدیل pt→mm فقط از MediaBox و 25.4/72 می‌آید، نه از کد برنامه.
 */
export function interpret(page) {
  const shapes = [];
  const toMm = ([x, y]) => [(x * 25.4) / 72, ((page.hPt - y) * 25.4) / 72];
  const run = (content, ctm0, clip0, inForm) => {
    let st = { ctm: ctm0, clip: clip0, w: 1, dash: "", stroke: "0 0 0", fill: "0 0 0" };
    const stack = [];
    let subs = [];
    let cur = null;
    let pendingClip = false;
    const nums = [];
    const flush = (kind) => {
      if (pendingClip) {
        // فقط برش مستطیلی (re W n)
        const pts = subs.flatMap((q) => q.pts);
        const xs = pts.map((p) => p[0]);
        const ys = pts.map((p) => p[1]);
        const c = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
        st.clip = st.clip ? [Math.max(c[0], st.clip[0]), Math.max(c[1], st.clip[1]), Math.min(c[2], st.clip[2]), Math.min(c[3], st.clip[3])] : c;
        pendingClip = false;
      } else if (kind !== "n") {
        for (const q of subs) shapes.push({ kind, pts: q.pts, segs: q.segs, closed: q.closed, clip: st.clip, w: st.w, dash: st.dash, stroke: st.stroke, fill: st.fill, inForm, scale: Math.hypot(st.ctm[0], st.ctm[1]) * 25.4 / 72 });
      }
      subs = [];
      cur = null;
    };
    const P = (x, y) => toMm(ap(st.ctm, x, y));
    for (const tok of content.split(/\s+/)) {
      if (tok === "") continue;
      if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(tok)) { nums.push(+tok); continue; }
      if (tok.startsWith("/") || tok.startsWith("[") || tok.endsWith("]")) { nums.push(tok); continue; }
      const a = nums.splice(0);
      switch (tok) {
        case "q": stack.push({ ...st }); break;
        case "Q": st = stack.pop(); break;
        case "cm": st.ctm = mulM(a, st.ctm); break;
        case "w": st.w = a[0]; break;
        case "d": st.dash = a.slice(0, -1).join(" "); break;
        case "RG": st.stroke = a.join(" "); break;
        case "rg": st.fill = a.join(" "); break;
        case "J": case "j": break;
        case "m": cur = { pts: [P(a[0], a[1])], segs: [], closed: false, last: [a[0], a[1]] }; subs.push(cur); break;
        case "l": { const p = P(a[0], a[1]); cur.segs.push({ k: "L", a: cur.pts[cur.pts.length - 1], b: p }); cur.pts.push(p); cur.last = [a[0], a[1]]; break; }
        case "c": {
          const p0 = cur.pts[cur.pts.length - 1];
          const c1 = P(a[0], a[1]); const c2 = P(a[2], a[3]); const p3 = P(a[4], a[5]);
          cur.segs.push({ k: "C", a: p0, c1, c2, b: p3 });
          const NS = Math.max(8, Math.ceil((Math.hypot(c1[0] - p0[0], c1[1] - p0[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(p3[0] - c2[0], p3[1] - c2[1])) / 0.5));
          for (let i = 1; i <= NS; i++) {
            const t = i / NS; const u = 1 - t;
            cur.pts.push([u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]]);
          }
          cur.last = [a[4], a[5]];
          break;
        }
        case "h": if (cur) { cur.closed = true; cur.pts.push(cur.pts[0]); } break;
        case "re": {
          const [x, y, w, h] = a;
          cur = { pts: [P(x, y), P(x + w, y), P(x + w, y + h), P(x, y + h), P(x, y)], segs: [], closed: true, rect: true };
          subs.push(cur);
          break;
        }
        case "W": pendingClip = true; break;
        case "n": flush("n"); break;
        case "S": flush("S"); break;
        case "f": flush("f"); break;
        case "B": flush("B"); break;
        case "Do": {
          const f = page.form;
          const bb = /\/BBox \[([^\]]+)\]/.exec(f.dict)[1].trim().split(/\s+/).map(Number);
          const hasMatrix = /\/Matrix/.test(f.dict);
          const c0 = P(bb[0], bb[1]); const c1 = P(bb[2], bb[3]);
          const bc = [Math.min(c0[0], c1[0]), Math.min(c0[1], c1[1]), Math.max(c0[0], c1[0]), Math.max(c0[1], c1[1])];
          const cl = st.clip ? [Math.max(bc[0], st.clip[0]), Math.max(bc[1], st.clip[1]), Math.min(bc[2], st.clip[2]), Math.min(bc[3], st.clip[3])] : bc;
          shapes.formInfo = { bbox: bb, hasMatrix, origin: P(0, 0), unit: [P(1, 0), P(0, 1)], clip: cl, bboxFinite: bb.every(Number.isFinite) };
          run(f.content, st.ctm, cl, true);
          break;
        }
        default: throw new Error("عملگر ناشناخته: " + tok);
      }
    }
  };
  run(page.content, [1, 0, 0, 1, 0, 0], null, false);
  return shapes;
}

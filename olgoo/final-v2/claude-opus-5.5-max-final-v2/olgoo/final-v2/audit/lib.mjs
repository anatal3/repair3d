// ابزارهای مستقل آزمون: ارزیابی بزیه، چندضلعی، تقاطع، و یک مفسر کوچک PDF.
// هیچ‌کدام از فرمول‌های برنامه را صدا نمی‌زند؛ همه‌چیز از روی هندسهٔ کشیده‌شده یا بایت‌های PDF خوانده می‌شود.
import zlib from "node:zlib";

export const K = 72 / 25.4; // pt در هر mm

// ———————— هندسه ————————
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function bez(s, t) {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const m = 1 - t;
  const A = m * m * m, B = 3 * m * m * t, C = 3 * m * t * t, D = t * t * t;
  return { x: A * s.a.x + B * s.c1.x + C * s.c2.x + D * s.b.x, y: A * s.a.y + B * s.c1.y + C * s.c2.y + D * s.b.y };
}
/** نمونه‌برداری پیوسته از یک مسیر (نقطهٔ اول هر قطعه فقط اگر با انتهای قبلی یکی نباشد) */
export function sample(segs, n = 64) {
  const out = [];
  for (const s of segs) {
    const k = s.k === "L" ? 1 : n;
    for (let i = 0; i <= k; i++) {
      const p = bez(s, i / k);
      if (!out.length || dist(p, out[out.length - 1]) > 1e-9) out.push(p);
    }
  }
  return out;
}
export const polyLen = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; };
export const rot = (p, c, a) => {
  const co = Math.cos(a), si = Math.sin(a);
  const x = p.x - c.x, y = p.y - c.y;
  return { x: c.x + x * co - y * si, y: c.y + x * si + y * co };
};
/** زاویهٔ علامت‌دار از بردار u به v */
export const angleFrom = (u, v) => Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);

/** حلقهٔ بسته: حذف نقاط تکراری پشت سر هم و نقطهٔ پایانی تکراری */
export function ring(pts) {
  const q = [];
  for (const p of pts) if (!q.length || dist(p, q[q.length - 1]) > 1e-6) q.push(p);
  while (q.length > 2 && dist(q[0], q[q.length - 1]) <= 1e-6) q.pop();
  return q;
}
const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
/** تعداد تقاطع‌های واقعی (عبور) بین ضلع‌های غیرهمسایهٔ یک چندضلعی بسته؛ با جاروب روی x */
export function selfCrossings(ringPts) {
  const q = ringPts;
  const n = q.length;
  if (n < 4) return 0;
  const seg = (i) => [q[i], q[(i + 1) % n]];
  const mnx = new Float64Array(n), mxx = new Float64Array(n), mny = new Float64Array(n), mxy = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const [a, b] = seg(i);
    mnx[i] = Math.min(a.x, b.x); mxx[i] = Math.max(a.x, b.x); mny[i] = Math.min(a.y, b.y); mxy[i] = Math.max(a.y, b.y);
  }
  const order = [...Array(n).keys()].sort((a, b) => mnx[a] - mnx[b]);
  let count = 0;
  for (let ii = 0; ii < n; ii++) {
    const i = order[ii];
    for (let jj = ii + 1; jj < n; jj++) {
      const j = order[jj];
      if (mnx[j] > mxx[i]) break;
      if (mny[j] > mxy[i] || mny[i] > mxy[j]) continue;
      const d = Math.abs(i - j);
      if (d <= 1 || d === n - 1) continue;
      const [a, b] = seg(i);
      const [c, e] = seg(j);
      const scale = Math.max(1e-9, dist(a, b) * dist(c, e));
      const o1 = orient(a, b, c) / scale, o2 = orient(a, b, e) / scale, o3 = orient(c, e, a) / scale, o4 = orient(c, e, b) / scale;
      if (o1 * o2 < -1e-12 && o3 * o4 < -1e-12) count++;
    }
  }
  return count;
}
/** زائدهٔ رفت‌وبرگشتی: جایی که مسیر تقریباً ۱۸۰ درجه برمی‌گردد (زاویهٔ چرخش بیش از ۱۷۰ درجه) */
export function spurs(ringPts, maxTurnDeg = 170) {
  const q = ringPts;
  const n = q.length;
  let count = 0;
  const lim = Math.cos((maxTurnDeg * Math.PI) / 180);
  for (let k = 0; k < n; k++) {
    const a = q[(k - 1 + n) % n], b = q[k], c = q[(k + 1) % n];
    const ux = b.x - a.x, uy = b.y - a.y, vx = c.x - b.x, vy = c.y - b.y;
    const lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    if (lu < 1e-6 || lv < 1e-6) continue;
    // چرخش = زاویهٔ بین جهت ورود و خروج؛ نزدیک ۱۸۰ یعنی برگشت روی خودش
    if ((ux * vx + uy * vy) / (lu * lv) < lim) count++;
  }
  return count;
}

// ———————— PRNG با بذر ثابت ————————
export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ———————— PDF ————————
/** اشیای PDF را با تکیه بر /Length می‌خواند (نه با جست‌وجوی endobj) و جریان‌ها را باز می‌کند */
export function parsePdf(bytes) {
  const buf = Buffer.from(bytes);
  const s = buf.toString("latin1");
  const objs = new Map();
  const re = /(\d+) 0 obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const id = +m[1];
    const start = m.index + m[0].length;
    const end = s.indexOf("endobj", start);
    const si = s.indexOf("stream", start);
    if (si >= 0 && si < end && s.slice(start, si).includes("/Length")) {
      const dict = s.slice(start, si);
      const len = +/\/Length (\d+)/.exec(dict)[1];
      let p = si + 6;
      if (s[p] === "\r") p++;
      if (s[p] === "\n") p++;
      const raw = buf.subarray(p, p + len);
      const data = /FlateDecode/.test(dict) ? zlib.inflateSync(raw) : raw;
      objs.set(id, { dict, stream: data.toString("latin1") });
      re.lastIndex = s.indexOf("endobj", p + len) + 6;
    } else {
      objs.set(id, { dict: s.slice(start, end), stream: null });
      re.lastIndex = end + 6;
    }
  }
  const pagesObj = [...objs.values()].find((o) => /\/Type \/Pages\b/.test(o.dict));
  const kids = [...pagesObj.dict.matchAll(/(\d+) 0 R/g)].map((x) => +x[1]);
  const pages = kids.map((k) => {
    const d = objs.get(k).dict;
    const mb = /\/MediaBox \[([^\]]+)\]/.exec(d)[1].trim().split(/\s+/).map(Number);
    const contents = +/\/Contents (\d+) 0 R/.exec(d)[1];
    const xo = /\/P (\d+) 0 R/.exec(d);
    return { w: mb[2], h: mb[3], content: objs.get(contents).stream, form: xo ? objs.get(+xo[1]).stream : null };
  });
  return { objs, pages, text: s };
}

const mul = (m, n) => [
  m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5],
];
/**
 * محتوای یک برگ را اجرا می‌کند و هر رنگ‌آمیزی (S/f/...) را با جعبهٔ مرزی در مختصات برگ (mm، y رو به پایین) برمی‌گرداند.
 * ops: دستورهای مسیر در مختصات محلی همان لحظه (برای شناختن خط صفرطول، مربع و خط‌کش)
 */
export function runPage(page) {
  const events = [];
  const H = page.h;
  let st = { ctm: [1, 0, 0, 1, 0, 0], sc: "", fc: "", clip: false, block: 0, form: false };
  const stack = [];
  let blockId = 0;
  let path = [];
  let ops = [];
  const tx = (x, y) => {
    const c = st.ctm;
    const px = c[0] * x + c[2] * y + c[4];
    const py = c[1] * x + c[3] * y + c[5];
    return { x: px / K, y: (H - py) / K };
  };
  const exec = (content, inForm) => {
    const toks = content.match(/\[[^\]]*\]|\/[^\s/[\]]+|[^\s[\]/]+/g) || [];
    let args = [];
    for (const t of toks) {
      if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t) || t[0] === "[" || t[0] === "/") { args.push(t); continue; }
      const a = args.map(Number);
      switch (t) {
        case "q": stack.push(st); st = { ...st, block: ++blockId }; break;
        case "Q": st = stack.pop(); break;
        case "cm": st = { ...st, ctm: mul(a, st.ctm) }; break;
        case "m": path.push(tx(a[0], a[1])); ops.push(["m", a[0], a[1]]); break;
        case "l": path.push(tx(a[0], a[1])); ops.push(["l", a[0], a[1]]); break;
        case "c": path.push(tx(a[0], a[1]), tx(a[2], a[3]), tx(a[4], a[5])); ops.push(["c", ...a]); break;
        case "re": path.push(tx(a[0], a[1]), tx(a[0] + a[2], a[1]), tx(a[0] + a[2], a[1] + a[3]), tx(a[0], a[1] + a[3])); ops.push(["re", ...a]); break;
        case "h": break;
        case "RG": st = { ...st, sc: a.join(" ") }; break;
        case "rg": st = { ...st, fc: a.join(" ") }; break;
        case "W": case "W*": st = { ...st, clip: true }; break;
        case "Do": if (page.form) exec(page.form, true); break;
        case "S": case "s": case "f": case "F": case "f*": case "B": case "B*": case "b": case "b*": case "n": {
          if (t !== "n" && path.length) {
            let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
            for (const p of path) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
            const c = st.ctm;
            events.push({
              op: t, sc: st.sc, fc: st.fc, clip: st.clip, block: st.block, form: inForm, box: { x0, y0, x1, y1 }, ops, pts: path,
              scale: Math.hypot(c[0], c[1]) / K, ctm: c,
            });
          }
          path = []; ops = [];
          break;
        }
        default: break; // w d J j و ...
      }
      args = [];
    }
  };
  exec(page.content, false);
  return events;
}
export const hex2rgb = (hex) => [1, 3, 5].map((i) => String(Math.round((parseInt(hex.slice(i, i + 2), 16) / 255) * 1000) / 1000)).join(" ");

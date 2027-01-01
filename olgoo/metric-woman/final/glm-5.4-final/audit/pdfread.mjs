// Independent reader for the PDFs the app writes. It shares no code with the app.
import { inflateSync } from "node:zlib";

export const PT = 72 / 25.4; // pt per mm
const dec = new TextDecoder("latin1");

/** Pages in file order with their MediaBox (pt), inflated content stream and, for pattern pages, the form XObject. */
export function readPdf(bytes) {
  const s = dec.decode(bytes);
  const x = s.lastIndexOf("\nxref\n") + 1; // not the "xref" inside "startxref"
  if (x <= 0) throw new Error("no xref");
  const lines = s.slice(x).split("\n");
  const count = +lines[1].split(" ")[1];
  const offs = lines.slice(2, 2 + count).map((l) => +l.slice(0, 10));
  const objs = new Map();
  for (let i = 1; i < count; i++) objs.set(i, s.slice(offs[i] + `${i} 0 obj\n`.length, s.indexOf("endobj", offs[i])));
  const stream = (id) => {
    const t = objs.get(id);
    if (t === undefined) return null;
    const i = t.indexOf("stream\n");
    if (i < 0) return null;
    let data = Buffer.from(t.slice(i + 7, t.length - "\nendstream".length), "latin1");
    if (/\/FlateDecode/.test(t.slice(0, i))) data = inflateSync(data);
    return dec.decode(data);
  };
  const pages = [];
  for (const [id, t] of objs) {
    if (!/\/Type \/Page\b/.test(t)) continue;
    const mb = t.match(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/);
    const xo = t.match(/\/XObject << \/P (\d+) 0 R >>/);
    pages.push({ id, w: +mb[1], h: +mb[2], content: stream(+t.match(/\/Contents (\d+) 0 R/)[1]), form: xo ? stream(+xo[1]) : null });
  }
  pages.sort((a, b) => a.id - b.id);
  return { pages };
}

/**
 * Walks a content stream.
 * lines: every stroked or filled path outside text runs, points in millimetres (y up), as [p0,p1] or cubic [p0,p1,p2,p3]
 * lws:   line width of each line entry
 * pts:   every path point including glyphs
 * rects: `re` rectangles as [p, q]
 * cms:   matrices set by `cm`, with the nesting depth
 * baseScale: scale of the outermost transform; 1 for a form XObject.
 */
export function paths(content, baseScale = null) {
  let ctm = [1, 0, 0, 1, 0, 0];
  let base = baseScale;
  const stack = [];
  let nums = [];
  let cur = null;
  let lw = 0;
  const lines = [], lws = [], pts = [], rects = [], cms = [];
  const T = (x, y) => {
    const px = (ctm[0] * x + ctm[2] * y + ctm[4]) / PT;
    const py = (ctm[1] * x + ctm[3] * y + ctm[5]) / PT;
    pts.push([px, py]);
    return [px, py];
  };
  const glyph = () => base !== null && Math.abs(Math.hypot(ctm[0], ctm[1]) / base - 1) > 1e-9;
  for (const tok of content.split(/\s+/)) {
    if (!tok) continue;
    if (tok === "[" || tok === "]") {
      nums = [];
      continue;
    }
    if (/^-?\d*\.?\d+$/.test(tok)) {
      nums.push(+tok);
      continue;
    }
    switch (tok) {
      case "q":
        stack.push(ctm);
        break;
      case "Q":
        ctm = stack.pop() ?? ctm;
        break;
      case "cm": {
        const [a, b, c, d, e, f] = nums;
        const m = ctm;
        ctm = [a * m[0] + b * m[2], a * m[1] + b * m[3], c * m[0] + d * m[2], c * m[1] + d * m[3], e * m[0] + f * m[2] + m[4], e * m[1] + f * m[3] + m[5]];
        cms.push({ m: ctm.slice(), depth: stack.length });
        if (base === null) base = Math.hypot(ctm[0], ctm[1]);
        break;
      }
      case "m":
        cur = T(nums[0], nums[1]);
        break;
      case "l": {
        const p = T(nums[0], nums[1]);
        if (cur && !glyph()) {
          lines.push([cur, p]);
          lws.push(lw);
        }
        cur = p;
        break;
      }
      case "c": {
        const q1 = T(nums[0], nums[1]);
        const q2 = T(nums[2], nums[3]);
        const p = T(nums[4], nums[5]);
        if (cur && !glyph()) {
          lines.push([cur, q1, q2, p]);
          lws.push(lw);
        }
        cur = p;
        break;
      }
      case "re": {
        const p = T(nums[0], nums[1]);
        const q = T(nums[0] + nums[2], nums[1] + nums[3]);
        rects.push([p, q]);
        T(nums[0], nums[1] + nums[3]);
        T(nums[0] + nums[2], nums[1]);
        break;
      }
      case "w":
        lw = nums[0];
        break;
      default:
        if (/^(f|F|f\*|B|B\*|b|b\*|S|s|n|N)$/.test(tok)) cur = null;
        break;
    }
    nums = [];
  }
  return { lines, lws, pts, rects, cms };
}

export const flatten = (lines) => {
  const segs = [];
  for (const ln of lines) {
    if (ln.length === 2) {
      segs.push([ln[0], ln[1]]);
      continue;
    }
    let prev = ln[0];
    for (let i = 1; i <= 64; i++) {
      const t = i / 64;
      const m = 1 - t;
      const p = [0, 1].map((k) => m * m * m * ln[0][k] + 3 * m * m * t * ln[1][k] + 3 * m * t * t * ln[2][k] + t * t * t * ln[3][k]);
      segs.push([prev, p]);
      prev = p;
    }
  }
  return segs;
};

export const dseg = (p, a, b) => {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const l2 = vx * vx + vy * vy;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * vx, p[1] - a[1] - t * vy);
};

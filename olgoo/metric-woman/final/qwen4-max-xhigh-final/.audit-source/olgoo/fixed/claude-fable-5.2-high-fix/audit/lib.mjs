// Independent measuring library: PDF object parser + content-stream interpreter.
// Nothing here imports the app's PDF writer; all sizes are re-derived from the bytes.
import zlib from "node:zlib";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const K = 72 / 25.4; // pt per mm (definition, not taken from the app)
export const load = (name) => import(path.join(HERE, "build", `${name}.mjs`));
export const sha = (b) => crypto.createHash("sha256").update(b).digest("hex");

/** Build a PDF exactly the way StudioPage + ExportDialog do. */
export async function make(mod, o = {}) {
  const M = { ...mod.fields.DEFAULT_M, ...(o.M ?? {}) };
  const E = { ...mod.fields.DEFAULT_E, ...(o.E ?? {}) };
  const S = { ...mod.fields.DEFAULT_S, ...(o.S ?? {}), seam: { ...mod.fields.DEFAULT_S.seam, ...(o.S?.seam ?? {}) } };
  const draft = mod.draft.buildDraft(M, E, S);
  const scene = mod.scene.buildScene(draft);
  const audit = mod.audit.auditDraft(draft, scene);
  let layers = new Set(["outline", ...mod.scene.LAYERS.map((l) => l.id)]);
  if (S.seam.on) layers.add("seam"); else layers.delete("seam");
  if (o.plain) {
    const s = new Set(["outline", "darts", "grain", "waist"]);
    if (layers.has("seam")) s.add("seam");
    layers = s;
  }
  if (o.layers) layers = new Set(o.layers);
  const pieces = o.pieces ?? ["back", "front", "sleeve"];
  const input = { draft, scene, audit, title: o.title ?? "الگوی آزمایشی", client: o.client ?? "مشتری", date: "۱ فروردین ۱۴۰۴", paper: o.paper ?? "A4", pieces, layers };
  const bytes = o.noPdf ? null : await mod.pdf.makePdf(input);
  return { bytes, draft, scene, audit, layers, pieces, M, E, S };
}

// ————— PDF objects —————
export function parsePdf(bytes) {
  const buf = Buffer.from(bytes);
  const txt = buf.toString("latin1");
  const objs = new Map();
  const re = /(\d+) 0 obj\n/g;
  let m;
  while ((m = re.exec(txt))) {
    const id = +m[1];
    const start = m.index + m[0].length;
    const end = txt.indexOf("\nendobj", start);
    const body = txt.slice(start, end);
    const si = body.indexOf(">>\nstream\n");
    if (si >= 0) {
      const dict = body.slice(0, si + 2);
      const len = +/\/Length (\d+)/.exec(dict)[1];
      const off = start + si + 10;
      let data = buf.subarray(off, off + len);
      if (/\/FlateDecode/.test(dict)) data = zlib.inflateSync(data);
      objs.set(id, { dict, stream: data.toString("latin1") });
      re.lastIndex = off + len;
    } else objs.set(id, { dict: body, stream: null });
  }
  const trailer = txt.slice(txt.lastIndexOf("trailer"));
  const root = +/\/Root (\d+) 0 R/.exec(trailer)[1];
  const pagesId = +/\/Pages (\d+) 0 R/.exec(objs.get(root).dict)[1];
  const kids = [...objs.get(pagesId).dict.matchAll(/(\d+) 0 R/g)].map((k) => +k[1]);
  const pages = kids.map((id) => {
    const d = objs.get(id).dict;
    const mb = /\/MediaBox \[([^\]]+)\]/.exec(d)[1].trim().split(/\s+/).map(Number);
    const xo = /\/XObject << \/P (\d+) 0 R/.exec(d);
    return {
      id, dict: d, mediaBox: mb, wMm: (mb[2] - mb[0]) / K, hMm: (mb[3] - mb[1]) / K,
      content: objs.get(+/\/Contents (\d+) 0 R/.exec(d)[1]).stream, form: xo ? +xo[1] : null,
      extra: /\/(Rotate|CropBox|UserUnit|TrimBox|BleedBox)/.exec(d)?.[1] ?? null,
    };
  });
  return { objs, pages, catalog: objs.get(root).dict, text: txt };
}

// ————— content interpreter —————
const mulM = (a, b) => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const ap = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

/**
 * Runs a page's content. Returns primitives in *device millimetres from the top-left corner*:
 *   { segs:[{k,a,b,(c1,c2)}], op, w (stroke width mm), col, clip:{x0,y0,x1,y1}|null, inForm, depth }
 * plus `forms`: [{ctm (user->pt), clip}] for every Do.
 */
export function run(pdf, page) {
  const H = page.mediaBox[3];
  const dev = (p) => ({ x: p.x / K, y: (H - p.y) / K });
  const prims = [];
  const forms = [];
  const exec = (stream, base, baseClip, inForm) => {
    let ctm = base;
    let clip = baseClip;
    let st = { w: 1, sc: "", fc: "", dash: "" };
    const stack = [];
    let cur = [];
    let p0 = null;
    let pen = null;
    let pendingClip = false;
    let ops = [];
    const toks = stream.match(/\[[^\]]*\]|[^\s\[\]]+/g) ?? [];
    const flush = (op) => {
      if (pendingClip) {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const s of cur) for (const q of [s.a, s.b]) { x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
        const c = { x0, y0, x1, y1 };
        clip = clip ? { x0: Math.max(clip.x0, c.x0), y0: Math.max(clip.y0, c.y0), x1: Math.min(clip.x1, c.x1), y1: Math.min(clip.y1, c.y1) } : c;
        pendingClip = false;
      }
      if (op !== "n" && cur.length) prims.push({ segs: cur, op, w: st.w * Math.hypot(ctm[0], ctm[1]) / K, col: op === "f" ? st.fc : st.sc, fill: st.fc, dash: st.dash, clip, inForm, scale: Math.hypot(ctm[0], ctm[1]) / K });
      cur = [];
      pen = p0 = null;
    };
    for (const t of toks) {
      if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) { ops.push(+t); continue; }
      if (t[0] === "/" || t[0] === "[") { ops.push(t); continue; }
      const a = ops;
      ops = [];
      switch (t) {
        case "q": stack.push({ ctm, clip, st: { ...st } }); break;
        case "Q": ({ ctm, clip, st } = stack.pop()); break;
        case "cm": ctm = mulM(a, ctm); break;
        case "w": st.w = a[0]; break;
        case "d": st.dash = a[0]; break;
        case "J": case "j": break;
        case "RG": st.sc = a.join(" "); break;
        case "rg": st.fc = a.join(" "); break;
        case "m": pen = p0 = dev(ap(ctm, a[0], a[1])); break;
        case "l": { const b = dev(ap(ctm, a[0], a[1])); cur.push({ k: "L", a: pen, b }); pen = b; break; }
        case "c": { const c1 = dev(ap(ctm, a[0], a[1])), c2 = dev(ap(ctm, a[2], a[3])), b = dev(ap(ctm, a[4], a[5])); cur.push({ k: "C", a: pen, c1, c2, b }); pen = b; break; }
        case "h": if (pen && p0 && (pen.x !== p0.x || pen.y !== p0.y)) cur.push({ k: "L", a: pen, b: p0 }); pen = p0; break;
        case "re": {
          const [x, y, w, h] = a;
          const P = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([X, Y]) => dev(ap(ctm, X, Y)));
          for (let i = 0; i < 4; i++) cur.push({ k: "L", a: P[i], b: P[(i + 1) % 4], re: true });
          break;
        }
        case "W": pendingClip = true; break;
        case "n": flush("n"); break;
        case "S": flush("S"); break;
        case "f": flush("f"); break;
        case "B": flush("B"); break;
        case "Do": {
          forms.push({ ctm: [...ctm], clip });
          const f = pdf.objs.get(page.form);
          exec(f.stream, ctm, clip, true);
          break;
        }
        default: throw new Error(`unknown operator ${t}`);
      }
    }
  };
  exec(page.content, [1, 0, 0, 1, 0, 0], null, false);
  return { prims, forms, H };
}

export const segAt = (s, t) => {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const m = 1 - t;
  return {
    x: m * m * m * s.a.x + 3 * m * m * t * s.c1.x + 3 * m * t * t * s.c2.x + t * t * t * s.b.x,
    y: m * m * m * s.a.y + 3 * m * m * t * s.c1.y + 3 * m * t * t * s.c2.y + t * t * t * s.b.y,
  };
};
export const segLen = (s) => {
  let L = 0, p = s.a;
  const N = s.k === "L" ? 1 : 64;
  for (let i = 1; i <= N; i++) { const q = segAt(s, i / N); L += Math.hypot(q.x - p.x, q.y - p.y); p = q; }
  return L;
};

/** All axis-aligned stroked rectangles on a page: [{x,y,w,h,lw}] (device mm) */
export const rects = (r) => r.prims.filter((p) => p.op === "S" && p.segs.length === 4 && p.segs.every((s) => s.re)).map((p) => {
  const xs = p.segs.flatMap((s) => [s.a.x, s.b.x]), ys = p.segs.flatMap((s) => [s.a.y, s.b.y]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys), lw: p.w, inForm: p.inForm };
});

/** Registration cross centres on a tile page (device mm): the 2 mm-radius circle drawn by crossMark. */
export function crosses(r) {
  const out = [];
  for (const p of r.prims) {
    if (p.inForm || p.op !== "S" || p.segs.length !== 4 || !p.segs.every((s) => s.k === "C")) continue;
    const xs = p.segs.flatMap((s) => [s.a.x, s.b.x]), ys = p.segs.flatMap((s) => [s.a.y, s.b.y]);
    const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
    if (Math.abs(w - 4) < 0.01 && Math.abs(h - 4) < 0.01) {
      const c = { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: (Math.max(...ys) + Math.min(...ys)) / 2 };
      const cl = p.clip;
      out.push({ ...c, visible: !cl || (c.x >= cl.x0 && c.x <= cl.x1 && c.y >= cl.y0 && c.y <= cl.y1) });
    }
  }
  return out;
}

/** Reference ink of one piece straight from a scene (mm): sampled points with their half-width. */
export function refInk(mod, scene, piece, layers, step = 0.5) {
  const pts = [];
  const { STROKE_MM, TEXT_MM, grainHeads } = mod.scene;
  for (const it of scene.items) {
    if (it.piece !== piece || !layers.has(it.layer)) continue;
    if (it.t === "dot") pts.push({ x: it.p.x, y: it.p.y, r: 0.75, kind: "dot" });
    else if (it.t === "path") {
      const hw = STROKE_MM[it.stroke].w / 2;
      const lines = [...it.segs];
      if (it.stroke === "grain") for (const h of grainHeads(it, 4)) lines.push({ k: "L", a: h[0], b: h[1] }, { k: "L", a: h[1], b: h[2] });
      for (const s of lines) {
        const n = Math.max(1, Math.ceil(segLen(s) / step));
        for (let i = 0; i <= n; i++) pts.push({ ...segAt(s, i / n), r: hw, kind: it.stroke });
      }
    } else {
      // real glyph outlines of the text, not its box
      const sh = mod.outline.shape(it.text);
      const k = TEXT_MM[it.size] / 1000;
      const x0 = it.align === "l" ? 0 : it.align === "r" ? -sh.w : -sh.w / 2;
      const a = (it.rot * Math.PI) / 180;
      for (const g of sh.glyphs) for (const c of mod.outline.parseD(g.d)) for (let i = 0; i + 1 < c.a.length; i += 2) {
        const x = (c.a[i] + g.x + x0) * k, y = c.a[i + 1] * k;
        pts.push({ x: it.p.x + x * Math.cos(a) - y * Math.sin(a), y: it.p.y + x * Math.sin(a) + y * Math.cos(a), r: 0, kind: "text" });
      }
    }
  }
  return pts;
}

/** Stroked geometry the Form XObject should contain, in drawing order (pattern mm). */
export function refStrokes(mod, scene, piece, layers) {
  const out = [];
  for (const it of scene.items) {
    if (it.piece !== piece || !layers.has(it.layer)) continue;
    if (it.t === "dot") out.push({ k: "L", a: it.p, b: it.p });
    else if (it.t === "path") {
      out.push(...it.segs);
      if (it.stroke === "grain") for (const h of mod.scene.grainHeads(it, 4)) out.push({ k: "L", a: h[0], b: h[1] }, { k: "L", a: h[1], b: h[2] });
    }
  }
  return out;
}

/**
 * Full measurement of one PDF against a reference scene.
 * Returns page-size error, scale error, calibration square, ruler, assembly error, missing ink, shape error.
 */
export function measure(mod, bytes, ref, want) {
  const pdf = parsePdf(bytes);
  const res = { pages: pdf.pages.length, sizeErr: 0, sizes: new Set(), extra: [], scaleErr: 0, square: null, rulers: [], rulerErr: 0, asmErr: 0, asmPairs: 0, hiddenMarks: 0, weakJoins: 0, missing: 0, inkPts: 0, shapeErr: 0, shapeCountDiff: 0, tilePages: 0 };
  const groups = new Map();
  pdf.pages.forEach((pg, i) => {
    res.sizes.add(`${pg.wMm.toFixed(4)}x${pg.hMm.toFixed(4)}`);
    if (want) {
      const direct = Math.max(Math.abs(pg.wMm - want[0]), Math.abs(pg.hMm - want[1]));
      const turned = Math.max(Math.abs(pg.wMm - want[1]), Math.abs(pg.hMm - want[0]));
      res.sizeErr = Math.max(res.sizeErr, want.allowTurn ? Math.min(direct, turned) : direct);
    }
    if (pg.extra) res.extra.push(pg.extra);
    const r = run(pdf, pg);
    if (i === 0) {
      const sq = rects(r).filter((q) => Math.abs(q.w - 100) < 2 && Math.abs(q.h - 100) < 2);
      res.square = sq.length === 1 ? { w: sq[0].w, h: sq[0].h, inside: sq[0].x >= 0 && sq[0].y >= 0 && sq[0].x + sq[0].w <= pg.wMm && sq[0].y + sq[0].h <= pg.hMm } : { count: sq.length };
    }
    if (pg.form) {
      res.tilePages++;
      const f = r.forms[0];
      res.scaleErr = Math.max(res.scaleErr, Math.abs(f.ctm[0] - K), Math.abs(f.ctm[3] + K), Math.abs(f.ctm[1]), Math.abs(f.ctm[2]));
      // footer ruler: stroke 0.25 mm, horizontal, outside the form
      const rl = r.prims.filter((p) => !p.inForm && p.op === "S" && Math.abs(p.w - 0.25) < 1e-6 && p.segs.length === 1 && Math.abs(p.segs[0].a.y - p.segs[0].b.y) < 1e-9 && segLen(p.segs[0]) > 20);
      for (const q of rl) { const L = segLen(q.segs[0]); res.rulers.push(L); res.rulerErr = Math.max(res.rulerErr, Math.abs(L - 50)); }
      if (rl.length !== 1) res.rulerErr = Infinity;
      // pattern (mm) -> device (mm): X = x + ox, Y = y + oy   (scale already checked)
      const o0 = ap(f.ctm, 0, 0);
      const off = { x: o0.x / K, y: (r.H - o0.y) / K };
      const cover = { x0: f.clip.x0 - off.x, y0: f.clip.y0 - off.y, x1: f.clip.x1 - off.x, y1: f.clip.y1 - off.y };
      const marks = crosses(r).map((c) => ({ x: c.x - off.x, y: c.y - off.y, visible: c.visible }));
      if (!groups.has(pg.form)) groups.set(pg.form, []);
      groups.get(pg.form).push({ page: i + 1, off, cover, marks, r, clipDev: f.clip, wMm: pg.wMm, hMm: pg.hMm });
    }
  });
  // per piece
  const order = ref.pieces;
  let gi = 0;
  for (const [formId, tiles] of groups) {
    const piece = order[gi++];
    // (a) assembly: the same registration mark, seen from two sheets, must be the same pattern point
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
      let shared = 0;
      for (const a of tiles[i].marks) for (const b of tiles[j].marks) {
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 1) {
          res.asmErr = Math.max(res.asmErr, d); res.asmPairs++; shared++;
          if (!a.visible || !b.visible) res.hiddenMarks++;
        }
      }
      const A = tiles[i].cover, B = tiles[j].cover;
      const ox = Math.min(A.x1, B.x1) - Math.max(A.x0, B.x0), oy = Math.min(A.y1, B.y1) - Math.max(A.y0, B.y0);
      // edge-adjacent sheets (overlap strip longer than a corner) need >= 2 shared marks to fix rotation
      if (ox > 0 && oy > 0 && Math.max(ox, oy) > 20 && shared < 2) res.weakJoins++;
    }
    // (b) nothing lost: every reference ink point lies on at least one printed sheet
    const ink = refInk(ref.mod, ref.scene, piece, ref.layers);
    res.inkPts += ink.length;
    for (const p of ink) {
      if (!tiles.some((t) => p.x - p.r >= t.cover.x0 - 1e-6 && p.x + p.r <= t.cover.x1 + 1e-6 && p.y - p.r >= t.cover.y0 - 1e-6 && p.y + p.r <= t.cover.y1 + 1e-6)) res.missing++;
    }
    // (c) shape: stroked geometry inside the Form equals the reference, in pattern mm
    const t0 = tiles[0];
    const got = t0.r.prims.filter((p) => p.inForm && p.op === "S").flatMap((p) => p.segs);
    const exp = refStrokes(ref.mod, ref.scene, piece, ref.layers);
    if (got.length !== exp.length) res.shapeCountDiff += Math.abs(got.length - exp.length);
    else got.forEach((s, k) => {
      const e = exp[k];
      for (const key of ["a", "c1", "c2", "b"]) if (e[key]) res.shapeErr = Math.max(res.shapeErr, Math.abs(s[key].x - t0.off.x - e[key].x), Math.abs(s[key].y - t0.off.y - e[key].y));
    });
    // sheets must stay inside the page with the page's 10 mm margin
    for (const t of tiles) if (t.clipDev.x0 < -1e-6 || t.clipDev.y0 < -1e-6 || t.clipDev.x1 > t.wMm + 1e-6 || t.clipDev.y1 > t.hMm + 1e-6) res.weakJoins += 1000;
  }
  res.sizes = [...res.sizes];
  return res;
}

// Independent engines: MuPDF (WASM) and pdf.js. usage: node t4_engines.mjs <bundle>
import * as mupdf from "mupdf";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "@napi-rs/canvas";
import { load, make, parsePdf, run, rects, K } from "./lib.mjs";
const name = process.argv[2] ?? "v2orig";
const T = await load(name);
const DPI = 600, S = DPI / 72, PX = 25.4 / DPI;
const muRender = (bytes, i) => { const doc = mupdf.Document.openDocument(bytes, "application/pdf"); const pg = doc.loadPage(i); const pix = pg.toPixmap(mupdf.Matrix.scale(S, S), mupdf.ColorSpace.DeviceRGB, false, true); return { w: pix.getWidth(), h: pix.getHeight(), n: pix.getNumberOfComponents(), px: pix.getPixels() }; };
const pjRender = async (bytes, i) => { const doc = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise; const pg = await doc.getPage(i + 1); const vp = pg.getViewport({ scale: S }); const cc = doc.canvasFactory.create(Math.ceil(vp.width), Math.ceil(vp.height)); const cv = cc.canvas, ctx = cc.context; ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, cv.width, cv.height); await pg.render({ canvasContext: ctx, viewport: vp, canvas: cv }).promise; return { w: cv.width, h: cv.height, n: 4, px: ctx.getImageData(0, 0, cv.width, cv.height).data }; };
const dark = (im, x, y) => { if (x < 0 || y < 0 || x >= im.w || y >= im.h) return 0; const o = (y * im.w + x) * im.n; return 1 - (im.px[o] + im.px[o + 1] + im.px[o + 2]) / 765; };
// centroid of the dark line near `at` (mm) along one axis
const edge = (im, at, fixed, horiz) => { let s = 0, m = 0; for (let p = Math.round((at - 1.2) / PX); p <= Math.round((at + 1.2) / PX); p++) { const d = horiz ? dark(im, p, Math.round(fixed / PX)) : dark(im, Math.round(fixed / PX), p); s += d * (p + 0.5); m += d; } return (s / m) * PX; };

// ——— A: page bounds by MuPDF (independent parser) + file opens without repair ———
let worst = 0, files = 0, pages = 0;
for (const [w, h] of [[148, 210], [210, 148], [182, 257], [215.9, 279.4], [300, 200], [163.37, 291.11], [594, 841], [5000, 5000]]) {
  const o = await make(T, { paper: { w, h } }); const doc = mupdf.Document.openDocument(o.bytes, "application/pdf"); files++;
  for (let i = 0; i < doc.countPages(); i++) { const b = doc.loadPage(i).getBounds(); worst = Math.max(worst, Math.abs((b[2] - b[0]) / K - w), Math.abs((b[3] - b[1]) / K - h)); pages++; }
}
console.log(`A MuPDF page bounds: ${files} files, ${pages} pages, worst error ${worst.toExponential(2)} mm`);
// ——— B: calibration square measured in pixels at 600 dpi ———
for (const paper of [{ w: 148, h: 210 }, { w: 210, h: 148 }, { w: 300, h: 200 }, "A4"]) {
  const o = await make(T, { paper }); const pdf = parsePdf(o.bytes); const sq = rects(run(pdf, pdf.pages[0])).find((q) => Math.abs(q.w - 100) < 2 && Math.abs(q.h - 100) < 2);
  const out = [];
  for (const [eng, im] of [["MuPDF", muRender(o.bytes, 0)], ["pdf.js", await pjRender(o.bytes, 0)]]) {
    const wmm = edge(im, sq.x + 100, sq.y + 35, true) - edge(im, sq.x, sq.y + 35, true);
    const hmm = edge(im, sq.y + 100, sq.x + 15, false) - edge(im, sq.y, sq.x + 15, false);
    out.push(`${eng} ${wmm.toFixed(3)} x ${hmm.toFixed(3)} mm`);
  }
  console.log("B square", JSON.stringify(paper), out.join(" | "), `(1 px = ${PX.toFixed(4)} mm)`);
}
// ——— C: are the numbered construction dots painted? ———
{ const o = await make(T, { paper: "A4" }); const pdf = parsePdf(o.bytes); let res = { MuPDF: [], "pdf.js": [] }; let n = 0;
  for (let i = 0; i < pdf.pages.length && n < 16; i++) { const pg = pdf.pages[i]; if (!pg.form) continue; const r = run(pdf, pg);
    // dots: either a zero-length round-cap stroke (old) or a small filled circle (new) — located from the scene itself
    const f = r.forms[0]; const off = { x: f.ctm[4] / K, y: (r.H - f.ctm[5]) / K };
    const dots = o.scene.items.filter((it) => it.t === "dot").map((it) => ({ x: it.p.x + off.x, y: it.p.y + off.y })).filter((q) => q.x > f.clip.x0 + 2 && q.x < f.clip.x1 - 2 && q.y > f.clip.y0 + 2 && q.y < f.clip.y1 - 2);
    if (!dots.length) continue; const ims = { MuPDF: muRender(o.bytes, i), "pdf.js": await pjRender(o.bytes, i) };
    for (const q of dots) { if (n >= 16) break; n++; for (const e of Object.keys(ims)) { let a = 0, c = 0; const R = Math.round(0.6 / PX); const cx = Math.round(q.x / PX), cy = Math.round(q.y / PX); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (x * x + y * y <= R * R) { c++; if (dark(ims[e], cx + x, cy + y) > 0.25) a++; } res[e].push(Math.round((100 * a) / c)); } } }
  console.log("C dots: % of a 1.2 mm disc painted at each dot centre\n   MuPDF :", res.MuPDF.join(" "), "\n   pdf.js:", res["pdf.js"].join(" ")); }

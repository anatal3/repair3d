#!/usr/bin/env node
/**
 * آزمون مستقل الگوی پیراهن مولر — اجرا: node audit/run.mjs
 * هندسهٔ رسم‌شده را با کد خودش (نه توابع audit برنامه) اندازه می‌گیرد: سینه/کمر/باسن از برخورد خط افقی با لبه‌ها،
 * (Bw+Sw+Cw) از نقاط حدی حلقه، یقه و کاپ از طول واقعی منحنی‌ها، درزهای جفت، تقاطع خط خالص و خط برش،
 * و در PDF: اندازهٔ برگ، مقیاس ۱:۱ (مربع ۱۰۰ میلی‌متری = ۲۸۳٫۴۶pt) و نبودِ قطعهٔ بریده یا جاافتاده.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const APP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function resolvePkg(name) {
  for (const dir of [APP, path.resolve(APP, ".."), path.resolve(APP, "../.."), process.cwd()]) {
    const pj = path.join(dir, "package.json");
    if (!fs.existsSync(pj)) continue;
    try { return createRequire(pj).resolve(name); } catch { /* next */ }
  }
  throw new Error(`esbuild پیدا نشد؛ اول در ${APP} دستور npm install را اجرا کن.`);
}
const esbuild = await import(pathToFileURL(resolvePkg("esbuild")).href);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shirt-audit-"));
const out = path.join(tmp, "core.mjs");
const src = (p) => JSON.stringify(path.join(APP, p));
await esbuild.build({
  stdin: { contents: `
export { buildDraft, outline, PIECE_IDS } from ${src("src/core/draft.ts")};
export { auditDraft } from ${src("src/core/audit.ts")};
export { buildScene, activePieces } from ${src("src/core/scene.ts")};
export { defaultInput, bodyFromTable, SIZES, resolveParams } from ${src("src/core/fields.ts")};
export { seamPath } from ${src("src/core/seam.ts")};
export { makePdf, planTiles, pageCount, OVERLAP } from ${src("src/export/pdf.ts")};
export { sceneToSvg } from ${src("src/export/svg.ts")};
`, resolveDir: APP, loader: "ts" },
  bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error",
});
const C = await import(pathToFileURL(out).href);

// ——— هندسهٔ مستقل ———
function bez(s, t) {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const u = 1 - t;
  return {
    x: u * u * u * s.a.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t * t * t * s.b.x,
    y: u * u * u * s.a.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t * t * t * s.b.y,
  };
}
function pts(segs, n = 400) {
  const o = [];
  for (const s of segs) { const k = s.k === "L" ? 1 : n; for (let i = 0; i < k; i++) o.push(bez(s, i / k)); }
  if (segs.length) o.push(segs[segs.length - 1].b);
  return o;
}
const plen = (p) => p.reduce((L, q, i) => (i ? L + Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) : 0), 0);
const len = (segs) => plen(pts(segs));
function xsAt(segs, y) {
  const p = pts(segs, 300);
  const xs = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  }
  return xs.sort((a, b) => a - b);
}
function crosses(segs) {
  const p = pts(segs, 60).filter((q, i, a) => !i || Math.hypot(q.x - a[i - 1].x, q.y - a[i - 1].y) > 1e-6);
  const n = p.length - 1;
  const o = (a, b, c) => (c.y - a.y) * (b.x - a.x) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    const a = p[i], b = p[i + 1], c = p[j], d = p[j + 1];
    if (Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.min(c.x, d.x) > Math.max(a.x, b.x) || Math.max(c.y, d.y) < Math.min(a.y, b.y) || Math.min(c.y, d.y) > Math.max(a.y, b.y)) continue;
    const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
    if (d1 * d2 < -1e-12 && d3 * d4 < -1e-12) return true;
  }
  return false;
}
const E = (g, id) => g.edges.find((e) => e.id === id)?.segs ?? [];

function inspect(inp) {
  const d = C.buildDraft(inp);
  const { back, yoke, frontR, frontL, sleeve, stand, collar, cuff, under } = d.pieces;
  const P = d.P, v = d.v, B = inp.body;
  const res = [];
  const chk = (name, got, want, tol) => res.push({ name, got, want, ok: Math.abs(got - want) <= tol + 1e-9, diff: got - want });
  const pleat = back.marks.find((m) => m.kind === "pleat");
  const cb = pleat ? pleat.segs[0].a.x : Math.min(...pts(E(back, "cbB")).map((q) => q.x));
  const cf = frontR.marks.find((m) => m.id === "cf").segs[0].a.x;
  const armB = [...E(yoke, "armY"), ...E(back, "armB")];
  const armF = E(frontR, "armF");
  const minB = Math.min(...pts(armB).map((q) => q.x));
  const maxF = Math.max(...pts(armF).map((q) => q.x));
  chk("(Bw+Sw+Cw)−Cg/2 = E", (minB - cb) + (maxF - minB) + (cf - maxF) - B.cg / 2, P.E, 0.1);
  chk("Bw رسم‌شده = فرمول", minB - cb, v.Bw, 0.1);
  chk("Sw رسم‌شده = فرمول", maxF - minB, v.Sw, 0.1);
  chk("Cw رسم‌شده = فرمول", cf - maxF, v.Cw, 0.1);
  const bo = C.outline(back), fo = C.outline(frontR);
  const wB = (y) => { const h = xsAt(bo, y); return h[h.length - 1] - cb; };
  const wF = (y) => cf - xsAt(fo, y)[0];
  const dart = back.marks.find((m) => m.kind === "dart");
  const dW = dart ? (() => { const h = xsAt(dart.segs, v.yW); return h[h.length - 1] - h[0]; })() : 0;
  chk("دور سینه", 2 * (wB(v.ySd) + wF(v.ySd)), B.cg + 2 * P.E, 0.2);
  chk("دور کمر", 2 * (wB(v.yW) - dW + wF(v.yW)), 2 * v.Ww + v.waistUnmet, 0.2);
  chk("دور باسن", 2 * (wB(v.yHip) + wF(v.yHip)), B.hg + 2 * P.hipHalf, 0.2);
  // یقه: نصف خط یقهٔ تنه (یوک + جلو تا CF) در برابر دوخت پایه تا CF
  const fn = pts(E(frontR, "neckF"), 800);
  let Lf = 0;
  for (let i = 1; i < fn.length; i++) { if (fn[i].x > cf) { const t = (cf - fn[i - 1].x) / (fn[i].x - fn[i - 1].x); Lf += Math.hypot(fn[i].x - fn[i - 1].x, fn[i].y - fn[i - 1].y) * t; break; } Lf += Math.hypot(fn[i].x - fn[i - 1].x, fn[i].y - fn[i - 1].y); }
  const neckBody = len(E(yoke, "neckY")) + Lf;
  const cfm = stand.marks.find((m) => m.id === "cf").segs[0];
  const sn = pts(E(stand, "stNeck"), 800).reverse();
  let best = Infinity, Ls = 0, acc = 0;
  for (let i = 0; i < sn.length; i++) { if (i) acc += Math.hypot(sn[i].x - sn[i - 1].x, sn[i].y - sn[i - 1].y); const dd = Math.hypot(sn[i].x - cfm.a.x, sn[i].y - cfm.a.y); if (dd < best) { best = dd; Ls = acc; } }
  chk("دوخت پایهٔ یقه = خط یقهٔ تنه", Ls, neckBody, 0.2);
  const st = pts(E(stand, "stTop"), 800);
  best = Infinity; let Lt = 0; acc = 0;
  for (let i = 0; i < st.length; i++) { if (i) acc += Math.hypot(st[i].x - st[i - 1].x, st[i].y - st[i - 1].y); const dd = Math.hypot(st[i].x - cfm.b.x, st[i].y - cfm.b.y); if (dd < best) { best = dd; Lt = acc; } }
  chk("برگردان = لبهٔ بالای پایه", len(E(collar, "colNeck")), Lt, 0.2);
  const cap = E(sleeve, "cap");
  chk("کاپ پشت = حلقهٔ پشت + خورد", len([cap[0]]), len(armB) + (P.capEase * P.capBack) / 100, 0.1);
  chk("کاپ جلو = حلقهٔ جلو + خورد", len([cap[1]]), len(armF) + (P.capEase * (100 - P.capBack)) / 100, 0.1);
  chk("درز پهلو پشت/جلوی راست", len(E(back, "sideB")), len(E(frontR, "sideF")), 0.1);
  chk("درز پهلو پشت/جلوی چپ", len(E(back, "sideB")), len(E(frontL, "sideF")), 0.1);
  chk("درز شانه یوک/جلو", len(E(yoke, "shY")), len(E(frontR, "shF")), 0.1);
  const pleatIn = cb - Math.min(...pts(E(back, "cbB")).map((q) => q.x));
  chk("درز یوک", len(E(yoke, "yokeSeamY")), len(E(back, "yokeSeamB")) - pleatIn, 0.1);
  chk("درز زیر آستین", len(E(sleeve, "ulF")), len(E(sleeve, "ulB")), 0.1);
  const pl = sleeve.marks.filter((m) => m.kind === "pleat").reduce((s, m) => s + Math.abs(m.segs[1].a.x - m.segs[0].a.x), 0);
  const over = cuff.marks.find((m) => m.id === "cuffOverNotch").segs[0].a.x;
  chk("مچ = دهانه − پیلی + هم‌پوشانی", len(E(cuff, "cuffAttach")), len(E(sleeve, "hemS")) - pl + over, 0.2);
  chk("دور بستهٔ مچ = مچ + آزادی", len(E(cuff, "cuffAttach")) - over, B.wrg + P.cuffEase, 0.1);
  const slit = sleeve.marks.find((m) => m.kind === "slit").segs[0];
  chk("زیرپلاکت = چاک", Math.abs(E(under, "und")[0].a.y), Math.abs(slit.b.y - slit.a.y), 0.05);
  const probe = inp.seam.on ? inp.seam : { on: true, main: 1, curve: 1, hem: 1 };
  const bad = [];
  for (const id of C.PIECE_IDS) {
    const g = d.pieces[id];
    if (!g.active) continue;
    if (crosses(C.outline(g))) bad.push(`${id}:خالص`);
    if (crosses(C.seamPath(g.edges, probe).path)) bad.push(`${id}:برش`);
  }
  res.push({ name: "بدون تقاطع (خالص و برش)", got: bad.length, want: 0, ok: bad.length === 0, diff: bad.join(" ") });
  const hipEase = (wB(v.yHip) + wF(v.yHip)) - B.hg / 2;
  res.push({ name: "آزادی نصف باسن ≥ حداقل", got: hipEase, want: P.hipMinHalf, ok: hipEase >= P.hipMinHalf - 0.05, diff: hipEase - P.hipMinHalf });
  const appBad = C.auditDraft(d).filter((r) => r.level === "bad");
  res.push({ name: "کنترل درون‌برنامه بدون خطا", got: appBad.length, want: 0, ok: appBad.length === 0, diff: appBad.map((r) => r.label).join("، ") });
  return { d, res };
}

// ——— اجرا ———
const lines = [];
const log = (s = "") => { console.log(s); lines.push(s); };
let total = 0, failed = 0;
const fails = [];
const run = (name, inp) => {
  const { d, res } = inspect(inp);
  total++;
  const f = res.filter((r) => !r.ok);
  if (f.length) { failed++; fails.push(`${name}: ${f.map((r) => `${r.name} (${typeof r.diff === "number" ? r.diff.toFixed(3) : r.diff})`).join(" | ")}`); }
  return { d, res };
};
const fits = ["slim", "regular", "loose"];
log("# نتیجهٔ آزمون مستقل پیراهن مولر");
log(`تاریخ اجرا: ${new Date().toISOString()}`);
log("");
log("## ۱. همهٔ سایزهای ۴۴ تا ۶۴ × سه فرم × دو جدول");
log("| جدول | سایز | فرم | Cg | E | Bw+Sw+Cw−Cg/2 | سینه | کمر | باسن | Ac | کاپ | یقه Δ | وضعیت |");
log("|---|---|---|---|---|---|---|---|---|---|---|---|---|");
for (const table of ["A", "B"]) for (const size of C.SIZES) for (const fit of fits) {
  const inp = C.defaultInput(table, size, fit);
  const { d, res } = run(`${table}-${size}-${fit}`, inp);
  const g = (n) => res.find((r) => r.name === n);
  log(`| ${table} | ${size} | ${fit} | ${inp.body.cg} | ${d.P.E} | ${g("(Bw+Sw+Cw)−Cg/2 = E").got.toFixed(3)} | ${g("دور سینه").got.toFixed(2)} | ${g("دور کمر").got.toFixed(2)} | ${g("دور باسن").got.toFixed(2)} | ${d.v.Ac.toFixed(2)} | ${d.v.CH.toFixed(2)} | ${g("دوخت پایهٔ یقه = خط یقهٔ تنه").diff.toFixed(3)} | ${res.every((r) => r.ok) ? "✔" : "✘"} |`);
}
log("");
log("## ۲. مرز Cg = 112 (جدول B سایز ۵۶ با Cg دستی)");
log("| حالت | Cg | شاخه | Bw خام | Cw خام | Bw+Sw+Cw خام − Cg/2 | وضعیت هندسه |");
log("|---|---|---|---|---|---|---|");
const bound = [];
for (const mode of ["doc", "smooth"]) for (const cg of [108, 111.9, 112, 112.1, 113, 116]) {
  const inp = C.defaultInput("B", 56, "regular");
  inp.body.cg = cg; inp.bwMode = mode; inp.edited = ["cg"];
  const { d, res } = run(`bound-${mode}-${cg}`, inp);
  bound.push({ mode, cg, bw: d.v.bwRaw, cw: d.v.cwRaw });
  log(`| ${mode} | ${cg} | ${d.v.bwBranch} | ${d.v.bwRaw.toFixed(3)} | ${d.v.cwRaw.toFixed(3)} | ${(d.v.bwRaw + d.v.swRaw + d.v.cwRaw - cg / 2).toFixed(4)} | ${res.every((r) => r.ok) ? "✔" : "✘"} |`);
}
const j = (mode) => { const a = bound.find((b) => b.mode === mode && b.cg === 112), b = bound.find((b) => b.mode === mode && b.cg === 112.1); return (b.bw - a.bw).toFixed(3); };
log(`پرش Bw خام بین ۱۱۲ و ۱۱۲٫۱: سند = ${j("doc")} سانت، پیوسته‌سازی = ${j("smooth")} سانت. جمع سه جزء در همهٔ حالت‌ها = Cg/2.`);
log("");
log("## ۳. گونه‌ها");
const variants = [
  ["رهبر ارکستر", (i) => { i.conductor = true; }],
  ["سجاف جدا", (i) => { i.placket = "separate"; }],
  ["سجاف رودوز", (i) => { i.topstitched = true; }],
  ["بدون پیلی پشت", (i) => { i.pleat = false; }],
  ["پنس پشت در معمولی", (i) => { i.darts = true; }],
  ["جای دوخت ۱ سانت روشن", (i) => { i.seam = { on: true, main: 1, curve: 1, hem: 1 }; }],
  ["جای دوخت ۱٫۵ سانت", (i) => { i.seam = { on: true, main: 1.5, curve: 1, hem: 2 }; }],
  ["اندام شکم‌دار Cg110 Wg118", (i) => { i.body.cg = 110; i.body.wg = 118; i.body.hg = 112; }],
  ["اندام توپر Cg104 Wg100", (i) => { i.body.cg = 104; i.body.wg = 100; }],
  ["اندازه‌های گروه دوم", (i) => { i.body.bwlM = 46; i.body.sdM = 23; i.body.bwM = 19.5; }],
];
for (const [name, f] of variants) for (const fit of fits) {
  const inp = C.defaultInput("B", 50, fit);
  f(inp);
  const { res } = run(`${name}-${fit}`, inp);
  log(`- ${name} / ${fit}: ${res.every((r) => r.ok) ? "✔ همهٔ کنترل‌ها" : "✘ " + res.filter((r) => !r.ok).map((r) => r.name).join("، ")}`);
}
log("");
log("## ۴. PDF کاشی‌شده و SVG");
const papers = [["A4", "A4"], ["A3", "A3"], ["دلخواه ۶۱۰×۹۱۴", { w: 610, h: 914 }]];
const cfgs = [["B-50-regular + جای دوخت", (() => { const i = C.defaultInput("B", 50, "regular"); i.seam = { on: true, main: 1, curve: 1, hem: 1 }; return i; })()], ["A-64-loose", C.defaultInput("A", 64, "loose")], ["A-44-slim سجاف جدا", (() => { const i = C.defaultInput("A", 44, "slim"); i.placket = "separate"; return i; })()]];
const LAYERS = new Set(["outline", "grain", "marks", "darts", "seam", "guide"]);
for (const [cname, inp] of cfgs) for (const [pname, paper] of papers) {
  total++;
  const d = C.buildDraft(inp);
  const scene = C.buildScene(d);
  const pieces = C.activePieces(d);
  const audit = C.auditDraft(d);
  const bytes = await C.makePdf({ draft: d, scene, audit, title: "آزمون", client: "", date: "۱۴۰۶", paper, pieces, layers: LAYERS });
  const raw = Buffer.from(bytes).toString("latin1");
  const [pw, ph] = paper === "A4" ? [210, 297] : paper === "A3" ? [297, 420] : [paper.w, paper.h];
  const K = 72 / 25.4;
  const boxes = [...raw.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((m) => [+m[1], +m[2]]);
  const sizeOk = boxes.length > 0 && boxes.every(([w, h]) => (Math.abs(w - pw * K) < 0.6 && Math.abs(h - ph * K) < 0.6) || (Math.abs(w - ph * K) < 0.6 && Math.abs(h - pw * K) < 0.6));
  let content = "";
  for (const m of raw.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const buf = Buffer.from(m[1], "latin1");
    try { content += zlib.inflateSync(buf).toString("latin1"); } catch { content += m[1]; }
  }
  const scaleOk = /2\.83464567 0 0 -2\.83464567/.test(content) && / 100 100 re/.test(content);
  const plans = C.planTiles(scene, pieces, LAYERS, paper);
  const missing = pieces.filter((p) => !plans.find((q) => q.piece === p && q.tiles.some((t) => t.page > 0)));
  // هر نقطهٔ هر قطعه باید داخل پنجرهٔ چاپی یکی از برگ‌های غیرخالی باشد
  const cut = [];
  for (const pl of plans) {
    const sx = pl.w - C.OVERLAP, sy = pl.h - C.OVERLAP;
    const items = scene.items.filter((it) => it.piece === pl.piece && LAYERS.has(it.layer) && it.t === "path");
    for (const it of items) for (const q of pts(it.segs, 12)) {
      const inside = pl.tiles.some((t) => t.page > 0 && q.x >= pl.ox + t.col * sx - 1e-6 && q.x <= pl.ox + t.col * sx + pl.w + 1e-6 && q.y >= pl.oy + t.row * sy - 1e-6 && q.y <= pl.oy + t.row * sy + pl.h + 1e-6);
      if (!inside) { cut.push(pl.piece); break; }
    }
  }
  const pagesOk = boxes.length === C.pageCount(plans, paper);
  const svg = C.sceneToSvg(scene, { layers: LAYERS, pieces, text: "outline", title: "t" });
  const svgOk = pieces.every((p) => svg.includes(`"${p}`) || svg.includes(`-${p}`) || svg.includes(p));
  const ok = sizeOk && scaleOk && missing.length === 0 && cut.length === 0 && pagesOk && svgOk;
  if (!ok) { failed++; fails.push(`PDF ${cname} ${pname}: size=${sizeOk} scale=${scaleOk} missing=${missing} cut=${[...new Set(cut)]} pages=${pagesOk} svg=${svgOk}`); }
  log(`- ${cname} / ${pname}: ${boxes.length} برگ، اندازهٔ برگ ${sizeOk ? "✔" : "✘"}، مقیاس ۱:۱ (مربع ۱۰۰mm) ${scaleOk ? "✔" : "✘"}، قطعهٔ جاافتاده ${missing.length ? "✘ " + missing : "ندارد ✔"}، قطعهٔ بریده ${cut.length ? "✘ " + [...new Set(cut)] : "ندارد ✔"}، شمار برگ ${pagesOk ? "✔" : "✘"}، SVG ${svgOk ? "✔" : "✘"}`);
}
log("");
log(`## جمع: ${total - failed} از ${total} مورد بی‌خطا`);
if (fails.length) { log("### موارد ناموفق"); for (const f of fails) log(`- ${f}`); }
fs.writeFileSync(path.join(APP, "audit", "RESULTS.md"), lines.join("\n") + "\n");
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failed ? 1 : 0);

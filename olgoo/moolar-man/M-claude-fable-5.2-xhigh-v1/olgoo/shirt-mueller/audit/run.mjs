#!/usr/bin/env node
/**
 * آزمون مستقل الگوی پیراهن مردانه (مولر).
 * این فایل هندسهٔ رسم‌شده را با کد خودش اندازه می‌گیرد (چندضلعی‌سازی بزیه، طول، برخورد)
 * و هدف‌ها را با فرمول‌های سند دوباره حساب می‌کند؛ از توابع اندازه‌گیری برنامه استفاده نمی‌کند.
 * اجرا:  node audit/run.mjs        (از پوشهٔ olgoo/shirt-mueller)
 */
import { build } from "esbuild";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const out = join(mkdtempSync(join(tmpdir(), "shirt-audit-")), "core.mjs");
await build({ entryPoints: [join(here, "entry.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent" });
const A = await import(pathToFileURL(out).href);

// ————————————————— ابزار اندازه‌گیری مستقل —————————————————
const bez = (s, t) => {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const m = 1 - t;
  const f = (k) => m * m * m * s.a[k] + 3 * m * m * t * s.c1[k] + 3 * m * t * t * s.c2[k] + t * t * t * s.b[k];
  return { x: f("x"), y: f("y") };
};
const flat = (segs, n = 240) => {
  const p = [];
  for (const s of segs) {
    const k = s.k === "L" ? 1 : n;
    for (let i = p.length ? 1 : 0; i <= k; i++) p.push(bez(s, i / k));
  }
  return p;
};
const polyLen = (p) => p.reduce((n, q, i) => (i ? n + Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) : 0), 0);
const len = (segs) => polyLen(flat(segs));
const bbox = (segs) => flat(segs, 400).reduce((b, q) => ({ x0: Math.min(b.x0, q.x), x1: Math.max(b.x1, q.x), y0: Math.min(b.y0, q.y), y1: Math.max(b.y1, q.y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
const xAtY = (segs, y) => {
  const p = flat(segs, 2000);
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1];
    const b = p[i];
    if ((a.y - y) * (b.y - y) <= 0 && a.y !== b.y) return a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x);
  }
  return NaN;
};
const edge = (piece, id) => piece.edges.find((e) => e.id === id)?.segs ?? [];
const ring = (piece) => piece.edges.flatMap((e) => e.segs);
const maxGap = (segs) => segs.reduce((g, s, i) => Math.max(g, Math.hypot(s.b.x - segs[(i + 1) % segs.length].a.x, s.b.y - segs[(i + 1) % segs.length].a.y)), 0);
function crossings(segs, n = 24) {
  const p = flat(segs, n);
  if (Math.hypot(p[0].x - p.at(-1).x, p[0].y - p.at(-1).y) < 1e-6) p.pop();
  const N = p.length;
  let hits = 0;
  for (let i = 0; i < N; i++) {
    const a = p[i];
    const b = p[(i + 1) % N];
    for (let j = i + 2; j < N; j++) {
      if (i === 0 && j === N - 1) continue;
      const c = p[j];
      const d = p[(j + 1) % N];
      if (Math.max(a.x, b.x) < Math.min(c.x, d.x) || Math.max(c.x, d.x) < Math.min(a.x, b.x) || Math.max(a.y, b.y) < Math.min(c.y, d.y) || Math.max(c.y, d.y) < Math.min(a.y, b.y)) continue;
      const det = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x);
      if (Math.abs(det) < 1e-12) continue;
      const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / det;
      const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / det;
      if (t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7) hits++;
    }
  }
  return hits;
}
const area = (p) => Math.abs(p.reduce((s, q, i) => s + q.x * p[(i + 1) % p.length].y - p[(i + 1) % p.length].x * q.y, 0) / 2);
const distToPoly = (q, p) => {
  let best = Infinity;
  for (let i = 0; i < p.length; i++) {
    const a = p[i];
    const b = p[(i + 1) % p.length];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l2)) : 0;
    best = Math.min(best, Math.hypot(q.x - a.x - t * dx, q.y - a.y - t * dy));
  }
  return best;
};

// ————————————————— فرمول‌های سند، بازنویسی مستقل —————————————————
const docAux = (Bh, Cg, Wg, neck) => {
  const Sw = Cg / 10 + 2;
  const Bw = Cg <= 112 ? (2 * Cg) / 10 - 1 : Cg / 10 + 10.5;
  const Cw = Cg <= 112 ? (2 * Cg) / 10 - 1 : Cg / 2 - Bw - Sw;
  return { Bwl: Bh / 4, Sd: Cg / 10 + 12, Bw, Sw, Cw, Nw: neck / 6, Abw: Wg / 4 - 0.75 };
};

// ————————————————— اجرای یک حالت —————————————————
let fails = 0;
let checks = 0;
const failLog = [];
const summary = [];
function runCase(name, M, P, S, opt = {}) {
  const errs = [];
  const ok = (cond, msg) => {
    checks++;
    if (!cond) errs.push(msg);
  };
  const near = (v, t, tol, msg) => ok(Math.abs(v - t) <= tol, `${msg}: ${v.toFixed(4)} ≠ ${t.toFixed(4)} (±${tol})`);
  let d;
  try {
    d = A.buildDraft(M, P, S);
  } catch (e) {
    fails++;
    failLog.push(`${name}: خطای ساخت: ${e.message}`);
    return null;
  }
  const g = (id) => d.pieces.find((p) => p.id === id);
  const back = g("back");
  const yoke = g("yoke");
  const fr = g("frontR");
  const fl = g("frontL");
  const sl = g("sleeve");
  const stand = g("stand");
  const collar = g("collar");
  const cuff = g("cuff");
  for (const id of ["back", "yoke", "frontR", "frontL", "plkL", "plkR", "sleeve", "towerO", "towerU", "cuff", "stand", "collar"]) ok(!!g(id), `قطعهٔ ${id} نیست`);
  ok(!!g("pocket") === !!S.pocket, "وجود جیب با تنظیم نمی‌خواند");
  if (!back || !yoke || !fr || !fl || !sl || !stand || !collar || !cuff) {
    fails++;
    failLog.push(`${name}: ${errs.join(" | ")}`);
    return null;
  }
  const aux = docAux(M.height, M.chest, M.waist, M.neck);
  if (!S.blend112) {
    near(d.aux.Bw, aux.Bw, 1e-9, "Bw خام");
    near(d.aux.Cw, aux.Cw, 1e-9, "Cw خام");
  }
  near(d.aux.Sw, aux.Sw, 1e-9, "Sw خام");
  near(d.aux.Bw + d.aux.Sw + d.aux.Cw, M.chest / 2, 1e-9, "جمع خام = نصف سینه");
  near(d.aux.Nw, M.neck / 6, 1e-9, "Nw از دور گردن");

  // ۱) تراز سینه از روی هندسه
  const sd = (M.sd ?? aux.Sd) + P.sdEase;
  const waistY = (M.bwl ?? aux.Bwl) + P.bwlEase;
  const hipY = waistY + P.hipDepth;
  const xCB = bbox(edge(back, "cb")).x0;
  const xCF = bbox(edge(fr, "neck")).x1;
  const Bw = Math.min(bbox(edge(back, "armhole")).x0, bbox(edge(yoke, "armhole")).x0) - xCB;
  const Cw = xCF - bbox(edge(fr, "armhole")).x1;
  const sideB = (y) => xAtY(edge(back, "side"), y) - xCB;
  const sideF = (y) => xCF - xAtY(edge(fr, "side"), y);
  const Sw = sideB(sd + 1e-6) - Bw + sideF(sd + 1e-6) - Cw;
  near(Bw + Sw + Cw - M.chest / 2, P.e, 0.1, "(Bw+Sw+Cw) − Cg/2");
  const chest = 2 * (sideB(sd + 1e-6) + sideF(sd + 1e-6));
  near(chest, M.chest + 2 * P.e, 0.1, "دور سینهٔ تمام‌شده");
  // ۲) کمر و باسن: هدف مستقل
  const W = M.chest / 2 + P.e;
  const wi = Math.min(P.waistIn, (W - M.waist / 2 - P.minWaist) / 2);
  const hipHalfT = Math.max(W, M.hip / 2 + P.minHip, W - 2 * wi);
  const waist = 2 * (sideB(waistY) + sideF(waistY));
  const hip = 2 * (sideB(hipY) + sideF(hipY));
  near(waist, 2 * (W - 2 * wi), 0.1, "دور کمر تمام‌شده");
  near(hip, 2 * hipHalfT, 0.1, "دور باسن تمام‌شده");
  ok(waist - M.waist >= 2 * P.minWaist - 0.05, `آزادی کمر کم است: ${(waist - M.waist).toFixed(2)}`);
  ok((hip - M.hip) / 2 >= P.minHip - 0.05, `آزادی نصفهٔ باسن کم است: ${((hip - M.hip) / 2).toFixed(2)}`);
  // ۳) یقه
  const neckBody = 2 * (len(edge(yoke, "neck")) + len(edge(fr, "neck")));
  if (!d.calc.neckClamped) near(neckBody, M.neck + P.collarEase, 0.1, "خط یقهٔ تنه = دور گردن + آزادی");
  near(len(edge(stand, "neck")), neckBody / 2, 0.2, "دوخت پایهٔ یقه = نصف خط یقه");
  near(len(edge(collar, "standSeam")), len(edge(stand, "top")), 0.1, "برگردان = لبهٔ بالای پایه");
  // ۴) آستین
  const armhole = len(edge(back, "armhole")) + len(edge(yoke, "armhole")) + len(edge(fr, "armhole"));
  const cap = len(edge(sl, "cap"));
  near(cap, armhole + P.capEase, 0.1, "کاپ = حلقه + خورد");
  const capB = bbox(edge(sl, "cap"));
  const capH = capB.y1 - capB.y0;
  const capT = Math.min(Math.max(armhole / 3 - P.capK, 3), armhole * 0.36);
  const sleeveW = capB.x1 - capB.x0;
  ok(capH <= capT + 0.05, `قد تاج بیشتر از Ac/3 − k است: ${capH.toFixed(2)}`);
  if (sleeveW > M.arm + P.armEase + 0.05) near(capH, capT, 0.05, "قد تاج = Ac/3 − k");
  ok(capH > 2 && capH < armhole / 2, `قد تاج نامعقول: ${capH.toFixed(2)}`);
  ok(sleeveW - M.arm >= P.armEase - 0.05 || capH <= 3.01, `آستین در بازو تنگ است: ${(sleeveW - M.arm).toFixed(2)}`);
  // ۵) درزهای جفت
  const pair = (a, b, msg, tol = 0.05) => near(a, b, tol, msg);
  pair(len(edge(yoke, "shoulder")), len(edge(fr, "shoulder")), "سرشانه یوک/جلو");
  pair(len(edge(yoke, "yoke")), len(edge(back, "yoke")), "درز یوک");
  pair(len(edge(back, "side")), len(edge(fr, "side")), "درز پهلو");
  pair(len(edge(sl, "seamF")), len(edge(sl, "seamB")), "درز زیر آستین");
  for (const id of ["side", "shoulder", "armhole", "neck"]) pair(len(edge(fl, id)), len(edge(fr, id)), `جلوی چپ/راست: ${id}`);
  // ۶) مچ، پیلی، چاک
  const pleats = sl.lines.filter((l) => l.style === "pleat").reduce((n, l) => n + Math.abs(l.segs[1].a.x - l.segs[0].a.x), 0);
  near(len(edge(cuff, "sleeveEdge")), len(edge(sl, "hem")) - pleats + P.plkW, 0.1, "مچ = دهانه − پیلی + پلاکت");
  near(Math.abs(cuff.holes[0].p.x - cuff.buttons[0].x), M.wrist + P.cuffEase, 0.01, "فاصلهٔ دکمه تا جادکمهٔ مچ = دور بستهٔ مچ");
  near(pleats, Math.round(P.pleatN) * P.pleatW, 1e-6, "گودی پیلی‌ها");
  // ۷) سجاف و دکمه: جادکمه چپ پوشنده، دکمه راست
  ok(fl.holes.length > 0 && fl.buttons.length === 0, "جلوی چپ باید فقط جادکمه داشته باشد");
  ok(fr.buttons.length > 0 && fr.holes.length === 0, "جلوی راست باید فقط دکمه داشته باشد");
  ok(fl.holes.length === fr.buttons.length, "تعداد دکمه و جادکمه برابر نیست");
  near(bbox(ring(fr)).x1 - xCF, P.ov + 2 * 2 * P.ov, 1e-6, "سجاف راست = هم‌پوشانی + ۲ × پهنا");
  const flB = bbox(ring(fl));
  const flCF = bbox(edge(fl, "neck")).x0;
  near(flCF - flB.x0, P.ov + 3 * 2 * P.ov, 1e-6, "سجاف چپ = هم‌پوشانی + ۳ × پهنا");
  const cfNeckY = bbox(edge(fr, "neck")).y1;
  near(fr.buttons[0].y - cfNeckY, P.btnTop, 1e-6, "دکمهٔ اول زیر خط یقه");
  for (let i = 1; i < fr.buttons.length; i++) near(fr.buttons[i].y - fr.buttons[i - 1].y, P.btnGap, 1e-6, "فاصلهٔ دکمه‌ها");
  fr.buttons.forEach((b) => near(b.x, xCF, 1e-6, "دکمه روی وسط جلو"));
  // ۸) بسته بودن و تقاطع خط دوخت
  for (const p of d.pieces) {
    ok(maxGap(ring(p)) < 1e-6, `دور ${p.id} بسته نیست`);
    ok(crossings(ring(p)) === 0, `خط دوخت ${p.id} خودش را می‌برد`);
  }
  // ۹) جای دوخت: لایهٔ مستقل، بدون تقاطع، دور خط دوخت
  const sm = { on: true, main: opt.seam?.main ?? 1, curve: opt.seam?.curve ?? 1, hem: opt.seam?.hem ?? 1.5 };
  for (const p of d.pieces) {
    const r = A.seamPath(p.edges, sm);
    const cp = flat(r.path, 24);
    const np = flat(ring(p), 24);
    ok(maxGap(r.path) < 1e-4, `خط برش ${p.id} بسته نیست`);
    ok(crossings(r.path) === 0, `خط برش ${p.id} خودش را می‌برد`);
    ok(area(cp) >= area(np) - 1e-6, `خط برش ${p.id} از خط دوخت کوچک‌تر است`);
    const far = Math.max(...cp.map((q) => distToPoly(q, np)));
    const maxW = Math.max(sm.main, sm.curve, sm.hem);
    ok(far <= maxW * 2.45 + 0.01, `خط برش ${p.id} بیش از حد دور شد: ${far.toFixed(2)}`);
    const kinds = new Set(p.edges.map((e) => e.kind));
    if (kinds.has("seam") || kinds.has("curve") || kinds.has("hem")) ok(far >= Math.min(sm.main, sm.curve, sm.hem) - 0.02, `خط برش ${p.id} جای دوخت ندارد: ${far.toFixed(2)}`);
  }
  // ۱۰) خود الگو بدون جای دوخت است: با خاموش و روشن بودن درز، خط دوخت یکی است
  const d2 = A.buildDraft(M, P, { ...S, seam: { ...sm, on: !S.seam.on } });
  ok(JSON.stringify(d2.pieces.map((p) => p.edges)) === JSON.stringify(d.pieces.map((p) => p.edges)), "جای دوخت روی خط دوخت خالص اثر گذاشته است");
  // ۱۱) برنامه هم باید همین را بگوید
  const scene = A.buildScene(d);
  const rows = A.auditDraft(d, scene);
  const bad = rows.filter((r) => r.level === "bad");
  ok(bad.length === 0, `ممیزی برنامه خطا دارد: ${bad.map((r) => r.label).join("، ")}`);
  ok(A.buildSteps(d).length >= 13, "مراحل آموزش کم است");
  for (const p of d.pieces) ok(!!scene.boxes[p.id] && p.cutN >= 1 && p.cut.length > 0 && p.grain.length === 2, `برچسب/راه‌پارچهٔ ${p.id} ناقص است`);

  if (errs.length) {
    fails++;
    failLog.push(`${name}: ${errs.join(" | ")}`);
  }
  const row = {
    name, Bw: +Bw.toFixed(2), Sw: +Sw.toFixed(2), Cw: +Cw.toFixed(2), chest: +chest.toFixed(1), waist: +waist.toFixed(1), hip: +hip.toFixed(1),
    hipHalfEase: +((hip - M.hip) / 2).toFixed(2), Ac: +armhole.toFixed(2), capH: +capH.toFixed(2), sleeveW: +sleeveW.toFixed(1), armEase: +(sleeveW - M.arm).toFixed(1),
    neckDepth: +d.calc.neckDepth.toFixed(2), shExt: +d.calc.shExt.toFixed(2), shAuto: d.calc.shExtAuto, ok: errs.length === 0,
  };
  summary.push(row);
  return { d, scene, rows };
}

// ————————————————— حالت‌ها —————————————————
const mk = (fit, over = {}) => ({ ...A.DEFAULT_P, ...A.FIT_P[fit], ...over });
const S0 = (table, size, fit, over = {}) => ({ ...A.DEFAULT_S, table, size, fit, ...over });
const FIT = ["slim", "regular", "loose"];
let kept = null;
for (const table of ["A", "B"]) {
  for (const size of A.SIZES) {
    for (const fit of FIT) {
      const r = runCase(`${table}-${size}-${fit}`, A.sizeRow(table, size).m, mk(fit), S0(table, size, fit));
      if (table === "A" && size === 50 && fit === "regular") kept = r;
    }
  }
}
const nGrid = summary.length;
// مرز ۱۱۲: دو طرف مرز، با و بدون هموارسازی
const base56 = A.sizeRow("A", 56).m;
const jump = {};
for (const Cg of [108, 111, 111.9, 112, 112.1, 113, 116]) {
  for (const fit of FIT) {
    for (const blend of [false, true]) {
      runCase(`مرز112-Cg${Cg}-${fit}${blend ? "-هموار" : ""}`, { ...base56, chest: Cg }, mk(fit), S0("A", null, fit, { blend112: blend }));
    }
  }
  const a = A.auxFormulas({ ...base56, chest: Cg }, false);
  jump[Cg] = { Bw: +a.Bw.toFixed(3), Cw: +a.Cw.toFixed(3), sum: +(a.Bw + a.Sw + a.Cw).toFixed(3) };
}
// اندازه‌های مرزی و اندام‌های ویژه
const m50 = A.sizeRow("A", 50).m;
const edgeCases = [
  ["شکم‌دار", { ...m50, chest: 112, waist: 122, hip: 118, neck: 44 }],
  ["شکم‌دار-بزرگ", { ...A.sizeRow("A", 64).m, waist: 140, hip: 134 }],
  ["توپر", { ...m50, waist: 97 }],
  ["کمرباریک", { ...m50, waist: 76, hip: 96 }],
  ["باسن-بزرگ", { ...m50, hip: 118 }],
  ["کوتاه-قد", { ...m50, height: 158, sleeve: 57 }],
  ["بلند-قد", { ...m50, height: 202, sleeve: 72 }],
  ["گردن-باریک", { ...m50, neck: 36 }],
  ["گردن-پهن", { ...m50, neck: 46 }],
  ["کوچک‌ترین", { ...A.sizeRow("B", 44).m, chest: 84, waist: 72, hip: 86, neck: 35, arm: 28, wrist: 15.5 }],
  ["بزرگ‌ترین", { ...A.sizeRow("A", 64).m, chest: 136, waist: 134, hip: 140, neck: 49, arm: 43 }],
  ["اندازهٔ-مستقیم", { ...m50, bwl: 46, sd: 23.5 }],
];
for (const [n, M] of edgeCases) for (const fit of FIT) runCase(`${n}-${fit}`, M, mk(fit), S0("A", null, fit));
// مرز آزادی‌ها و گزینه‌ها
for (const [fit, e] of [["slim", 4], ["slim", 6], ["regular", 6.5], ["regular", 8.5], ["loose", 9], ["loose", 10.5]]) runCase(`آزادی-${fit}-${e}`, m50, mk(fit, { e }), S0("A", 50, fit));
runCase("بدون-جابه‌جایی-سرشانه", m50, mk("regular", { shift: 0 }), S0("A", 50, "regular"));
runCase("بدون-پیلی", m50, mk("regular", { pleatN: 0 }), S0("A", 50, "regular"));
runCase("سجاف-رودوز-1.2", m50, mk("regular", { ov: 1.2 }), S0("A", 50, "regular"));
runCase("بدون-جیب", m50, mk("regular"), S0("A", 50, "regular", { pocket: false }));
runCase("دامن-صاف", m50, mk("regular", { hemRise: 0 }), S0("A", 50, "regular"));
runCase("تاج-k3", m50, mk("regular", { capK: 3 }), S0("A", 50, "regular"));
runCase("تاج-k8-رهبر", m50, mk("regular", { capK: 8, sdEase: 4 }), S0("A", 50, "regular"));
runCase("درز-باریک", m50, mk("slim"), S0("A", 50, "slim"), { seam: { main: 0.7, curve: 0.7, hem: 1 } });
runCase("درز-پهن", m50, mk("loose"), S0("A", 50, "loose"), { seam: { main: 1.5, curve: 1.2, hem: 3 } });

// ————————————————— آزمون تصادفی با بذر ثابت (تکرارپذیر) —————————————————
let seed = 20261231;
const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
const rr = (a, b) => a + (b - a) * rnd();
const r5 = (v) => Math.round(v * 2) / 2;
const nBeforeFuzz = summary.length;
for (let i = 0; i < 150; i++) {
  const chest = r5(rr(84, 136));
  const M = {
    height: r5(rr(158, 202)), chest, waist: r5(chest - rr(-12, 14)), hip: r5(chest + rr(-6, 8)), neck: r5(chest * 0.385 + rr(-1.5, 2.5)),
    sleeve: r5(rr(57, 72)), wrist: r5(rr(15.5, 20.5)), arm: r5(chest * 0.32 + rr(-2, 3)), bwl: rnd() < 0.2 ? r5(rr(41, 50)) : null, sd: null,
  };
  const fit = FIT[i % 3];
  const range = { slim: [4, 6], regular: [6.5, 8.5], loose: [9, 10.5] }[fit];
  const P = mk(fit, { e: r5(rr(range[0], range[1])), capK: r5(rr(3, 6)), collarEase: r5(rr(0.5, 3)), hemRise: r5(rr(0, 8)), yoke: r5(rr(8, 12)), shift: r5(rr(0, 3)), ov: rnd() < 0.3 ? 1.2 : 1.5, pleatN: Math.floor(rr(0, 3)) });
  runCase(`تصادفی-${i + 1}-${fit}`, M, P, S0(rnd() < 0.5 ? "A" : "B", null, fit, { blend112: rnd() < 0.3, pocket: rnd() < 0.8 }));
}
const fuzzFails = summary.slice(nBeforeFuzz).filter((x) => !x.ok).length;

// ————————————————— جدول‌های سایز —————————————————
const tableErrs = [];
for (const size of A.SIZES) {
  const a = A.sizeRow("A", size);
  const b = A.sizeRow("B", size);
  checks += 3;
  if (a.necklineGirth !== null) tableErrs.push(`جدول A سایز ${size} نباید دور خط یقه داشته باشد`);
  if (!(b.necklineGirth > b.m.neck)) tableErrs.push(`جدول B سایز ${size}: neckline_girth باید از neck_girth جدا و بزرگ‌تر باشد`);
  if (a.m.chest !== b.m.chest) tableErrs.push(`سینهٔ دو جدول در سایز ${size} یکی نیست`);
}
checks += 4;
if (A.sizeRow("A", 50).m.height !== 177 || A.sizeRow("B", 50).m.height !== 179) tableErrs.push("قد سایز ۵۰ در جدول A/B با سند نمی‌خواند");
if (A.sizeRow("A", 56).m.hip !== 116 || A.sizeRow("B", 56).m.hip !== 111) tableErrs.push("باسن سایز ۵۶ در جدول A/B با سند نمی‌خواند");
const ex = docAux(177, 100, 90, 40);
if (Math.abs(ex.Bwl - 44.25) > 1e-9 || ex.Sd !== 22 || ex.Bw !== 19 || ex.Sw !== 12 || ex.Cw !== 19 || Math.abs(ex.Nw - 6.667) > 1e-3) tableErrs.push("مثال عددی سایز ۵۰ سند برقرار نیست");
if (Math.abs(46.8 / 3 - 6 - 9.6) > 1e-9) tableErrs.push("مثال تاج آستین سند (Ac=46.8 → 9.6) برقرار نیست");
if (tableErrs.length) {
  fails++;
  failLog.push(...tableErrs);
}

// ————————————————— نبودِ فرمول زنانه در کد —————————————————
const banned = /پنس|نوک سینه|شومیز|\bdart|\bbust\b|\bbps\b|\bsbp\b/i;
const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? walk(join(dir, f.name)) : [join(dir, f.name)]));
const dirty = walk(join(root, "src")).filter((f) => /\.(ts|tsx)$/.test(f) && !f.endsWith("glyphs.ts") && banned.test(readFileSync(f, "utf8")));
checks++;
if (dirty.length) {
  fails++;
  failLog.push(`رد پای فرمول زنانه در: ${dirty.join(", ")}`);
}

// ————————————————— PDF و SVG —————————————————
const pdfLog = [];
async function pdfCase(name, r, paper, seamOn) {
  const errs = [];
  const ok = (c, m) => {
    checks++;
    if (!c) errs.push(m);
  };
  const d = seamOn ? A.buildDraft(r.d.M, r.d.P, { ...r.d.S, seam: { ...r.d.S.seam, on: true } }) : r.d;
  const scene = A.buildScene(d);
  const layers = new Set(["seam", "guide", "marks", "grain", "label"]);
  const sheets = scene.sheets.filter((s) => s.cut).map((s) => s.id);
  const bytes = await A.makePdf({ draft: d, scene, audit: A.auditDraft(d, scene), title: "آزمون", client: "", date: "", paper, sheets, layers });
  const plans = A.planTiles(scene, sheets, layers, paper);
  const raw = Buffer.from(bytes);
  const txt = raw.toString("latin1");
  const K = 72 / 25.4;
  const [pw, ph] = A.paperSize(paper);
  // صفحه‌ها و اندازهٔ کاغذ
  const boxes = [...txt.matchAll(/\/Type \/Page \/Parent[^>]*?\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)].map((m) => [+m[1] / K, +m[2] / K]);
  ok(boxes.length === A.pageCount(plans, paper), `تعداد برگ‌ها ${boxes.length} ≠ ${A.pageCount(plans, paper)}`);
  ok(boxes.every(([w, h]) => (Math.abs(w - pw) < 0.01 && Math.abs(h - ph) < 0.01) || (Math.abs(w - ph) < 0.01 && Math.abs(h - pw) < 0.01)), "اندازهٔ برگ با کاغذ انتخابی نمی‌خواند");
  // محتوای هر جریان: مقیاس ۱:۱ و کادر برش
  const streams = [];
  const re = /([^\n]*)\/Length (\d+)( \/Filter \/FlateDecode)? >>\nstream\n/g;
  let mm;
  while ((mm = re.exec(txt))) {
    const start = mm.index + mm[0].length;
    const buf = raw.subarray(start, start + +mm[2]);
    streams.push({ dict: mm[1], body: mm[3] ? inflateSync(buf).toString("latin1") : buf.toString("latin1") });
  }
  const pages = streams.filter((s) => !/XObject/.test(s.dict));
  ok(pages.length === boxes.length, "شمار جریان صفحه با شمار برگ نمی‌خواند");
  const scaleOk = pages.every((s) => {
    const m = /^q\n([\d.]+) 0 0 (-[\d.]+) 0 ([\d.]+) cm/.exec(s.body);
    return m && Math.abs(+m[1] - K) < 1e-6 && Math.abs(+m[2] + K) < 1e-6;
  });
  ok(scaleOk, "مقیاس صفحه ۱:۱ (72/25.4) نیست");
  ok(pages.some((s) => /\b100 100 re S/.test(s.body)), "مربع کالیبراسیون ۱۰۰×۱۰۰ نیست");
  ok(/\/PrintScaling \/None/.test(txt), "PrintScaling /None نیست");
  // کاشی‌ها از خود PDF: کادر برش و جابه‌جایی
  const tiles = pages.map((s) => /\n10 10 ([\d.]+) ([\d.]+) re W n\n1 0 0 1 (-?[\d.]+) (-?[\d.]+) cm\nq \/P Do Q/.exec(s.body)).filter(Boolean)
    .map((m) => ({ w: +m[1], h: +m[2], x0: 10 - +m[3], y0: 10 - +m[4] }));
  const planned = plans.reduce((n, p) => n + p.tiles.filter((t) => t.page).length, 0);
  ok(tiles.length === planned, `برگ‌های الگو ${tiles.length} ≠ ${planned}`);
  // پوشش: هر نقطهٔ هر قطعه و هر گوشهٔ هر متن باید درون کادر برش دست‌کم یک برگ باشد
  const inTile = (x, y) => tiles.some((t) => x >= t.x0 - 1e-3 && x <= t.x0 + t.w + 1e-3 && y >= t.y0 - 1e-3 && y <= t.y0 + t.h + 1e-3);
  let missing = 0;
  let count = 0;
  for (const sid of sheets) {
    const cov = A.coverage(A.printable(scene, sid, layers));
    for (const p of cov.pts) {
      count++;
      if (!inTile(p.x, p.y)) missing++;
    }
    for (const b of cov.boxes) {
      for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]]) {
        count++;
        if (!inTile(x, y)) missing++;
      }
    }
  }
  ok(missing === 0, `${missing} نقطه از ${count} روی هیچ برگی نیست (قطعهٔ بریده یا جاافتاده)`);
  for (const p of d.pieces) ok(sheets.includes(p.sheet), `قطعهٔ ${p.id} در هیچ برگه‌ای نیست`);
  // هر قطعه در XObject خودش: تعداد فرم‌ها = تعداد برگه‌ها
  ok(streams.filter((s) => /XObject/.test(s.dict)).length === plans.filter((p) => p.tiles.some((t) => t.page)).length, "شمار فرم‌های قطعه با برگه‌ها نمی‌خواند");
  // اندازهٔ واقعی از خودِ فایل: مختصات مسیرهای هر فرم باید همان میلی‌مترهای صحنه باشد (نه کوچک، نه جابه‌جا)
  const forms = streams.filter((s) => /XObject/.test(s.dict));
  plans.filter((p) => p.tiles.some((t) => t.page)).forEach((p, i) => {
    const grow = (b, x, y) => { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); };
    const got = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    const stack = [];
    for (const tok of (forms[i]?.body ?? "").replace(/^q .*cm\n[\s\S]*?^Q$/gm, "").split(/\s+/)) {
      if (/^-?\d*\.?\d+$/.test(tok)) stack.push(+tok);
      else {
        if ((tok === "m" || tok === "l" || tok === "c") && stack.length >= 2) grow(got, stack.at(-2), stack.at(-1));
        stack.length = 0;
      }
    }
    const want = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
    for (const it of A.printable(scene, p.sheet, layers)) {
      if (it.t === "path") for (const s of it.segs) { grow(want, s.a.x, s.a.y); grow(want, s.b.x, s.b.y); }
      else if (it.t === "dot") { grow(want, it.p.x - it.r, it.p.y - it.r); grow(want, it.p.x + it.r, it.p.y + it.r); }
    }
    const dev = Math.max(Math.abs(got.x0 - want.x0), Math.abs(got.x1 - want.x1), Math.abs(got.y0 - want.y0), Math.abs(got.y1 - want.y1));
    ok(dev < 0.002, `برگهٔ ${p.sheet}: هندسهٔ درون PDF با صحنه ${dev.toFixed(4)} میلی‌متر اختلاف دارد`);
    ok(Math.abs((want.x1 - want.x0) * K - (got.x1 - got.x0) * K) < 0.01, `برگهٔ ${p.sheet}: پهنای چاپی درست نیست`);
  });
  // سلامت ساختار فایل: جدول xref و توازن q/Q
  const sx = /startxref\n(\d+)\n%%EOF/.exec(txt);
  const xr = sx ? txt.slice(+sx[1]) : "";
  const offs = [...xr.matchAll(/(\d{10}) 00000 n /g)].map((m) => +m[1]);
  ok(offs.length > 0 && offs.every((o, i) => txt.startsWith(`${i + 1} 0 obj`, o)), "جدول xref به شیءها اشاره نمی‌کند");
  ok(streams.every((s) => (s.body.match(/(^|\s)q(?=\s)/g) ?? []).length === (s.body.match(/(^|\s)Q(?=\s|$)/g) ?? []).length), "توازن q/Q در جریان صفحه به هم خورده است");
  // SVG یک به یک
  const svg = A.sceneToSvg(scene, { layers, sheets, title: "آزمون" });
  const sm = /width="([\d.]+)mm" height="([\d.]+)mm" viewBox="(-?[\d.]+) (-?[\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  ok(!!sm && Math.abs(+sm[1] - +sm[5]) < 1e-6 && Math.abs(+sm[2] - +sm[6]) < 1e-6, "SVG یک به یک نیست");
  pdfLog.push({ name, pages: boxes.length, tiles: tiles.length, points: count, bytes: bytes.length, ok: errs.length === 0 });
  if (errs.length) {
    fails++;
    failLog.push(`PDF ${name}: ${errs.join(" | ")}`);
  }
  return bytes;
}
if (kept) {
  const big = runCase("PDF-پایه-64-آزاد", A.sizeRow("A", 64).m, mk("loose"), S0("A", 64, "loose"));
  const small = runCase("PDF-پایه-44-جذب", A.sizeRow("B", 44).m, mk("slim"), S0("B", 44, "slim"));
  const sample = await pdfCase("50-معمولی-A4-با‌درز", kept, "A4", true);
  await pdfCase("50-معمولی-A4-بی‌درز", kept, "A4", false);
  await pdfCase("50-معمولی-A3", kept, "A3", true);
  await pdfCase("50-معمولی-دلخواه-914×1200", kept, { w: 914, h: 1200 }, true);
  await pdfCase("50-معمولی-دلخواه-148×210", kept, { w: 148, h: 210 }, true);
  if (big) await pdfCase("64-آزاد-A4", big, "A4", true);
  if (big) await pdfCase("64-آزاد-دلخواه-300×500", big, { w: 300, h: 500 }, false);
  if (small) await pdfCase("44-جذب-A3", small, "A3", true);
  writeFileSync(join(here, "sample-50-regular-A4.pdf"), sample);
}

// ————————————————— گزارش —————————————————
const grid = summary.slice(0, nGrid);
const pad = (s, n) => String(s).padEnd(n);
console.log("\nسایزهای ۴۴ تا ۶۴ × دو جدول × سه فرم (اندازه‌گیری مستقل از روی هندسه)");
console.log(pad("حالت", 16), pad("Bw", 7), pad("Sw", 7), pad("Cw", 7), pad("سینه", 7), pad("کمر", 7), pad("باسن", 7), pad("½آ.باسن", 9), pad("Ac", 7), pad("تاج", 7), pad("آستین", 7), pad("آ.بازو", 7), pad("سرشانه", 7));
for (const r of grid) console.log(pad(r.name, 16), pad(r.Bw, 7), pad(r.Sw, 7), pad(r.Cw, 7), pad(r.chest, 7), pad(r.waist, 7), pad(r.hip, 7), pad(r.hipHalfEase, 9), pad(r.Ac, 7), pad(r.capH, 7), pad(r.sleeveW, 7), pad(r.armEase, 7), pad(r.shExt + (r.shAuto ? "*" : ""), 7), r.ok ? "" : "✗");
console.log("\nپرش فرمول در مرز Cg = 112 (بدون هموارسازی):", JSON.stringify(jump));
console.log("\nPDF/SVG:");
for (const p of pdfLog) console.log(" ", pad(p.name, 34), `برگ ${p.pages}`, `کاشی ${p.tiles}`, `نقطهٔ پوشش ${p.points}`, `${(p.bytes / 1024).toFixed(0)}KB`, p.ok ? "✓" : "✗");
console.log(`\nآزمون تصادفی: ۱۵۰ حالت، ناموفق ${fuzzFails}`);
console.log(`\nحالت‌ها: ${summary.length}  |  کنترل‌ها: ${checks}  |  ناموفق: ${fails}`);
if (failLog.length) console.log("\nخطاها:\n" + failLog.map((f) => " ✗ " + f).join("\n"));
writeFileSync(join(here, "last-report.json"), JSON.stringify({ when: new Date().toISOString(), cases: summary.length, checks, fails, failLog, jump, pdf: pdfLog, grid }, null, 1));
process.exit(fails ? 1 : 0);

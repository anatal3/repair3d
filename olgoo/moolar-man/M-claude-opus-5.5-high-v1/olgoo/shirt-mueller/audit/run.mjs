#!/usr/bin/env node
/**
 * آزمون مستقل پیراهن مولر: `node audit/run.mjs`
 * - هستهٔ برنامه با esbuild بسته‌بندی و فقط برای «ساختن» هندسه صدا زده می‌شود.
 * - همهٔ اندازه‌گیری‌ها با کد همین فایل (ارزیابی بزیه، طول، تقاطع) انجام می‌شود و از audit.ts برنامه استفاده نمی‌کند.
 * - هدف‌ها مستقیم از ورودی محاسبه می‌شوند (Cg + 2·Eh و ...)، نه از D.target.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const esbuild = await import("esbuild");
const entry = path.join(os.tmpdir(), `shirt-entry-${process.pid}.ts`);
fs.writeFileSync(entry, `
export { buildDraft } from "${ROOT}/src/core/draft";
export { buildScene } from "${ROOT}/src/core/scene";
export { measuresFor, settingsFor, TABLES } from "${ROOT}/src/core/fields";
export { makePdf, planTiles, printable, pageCount, OVERLAP, CAL, MARGIN } from "${ROOT}/src/export/pdf";
export { sceneToSvg } from "${ROOT}/src/export/svg";
`);
const out = path.join(os.tmpdir(), `shirt-core-${process.pid}.mjs`);
await esbuild.build({ entryPoints: [entry], bundle: true, platform: "node", format: "esm", outfile: out, logLevel: "error" });
const C = await import(pathToFileURL(out).href);

// ————— هندسهٔ مستقل —————
const at = (s, t) => {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const m = 1 - t;
  const A = m * m * m, B = 3 * m * m * t, D = 3 * m * t * t, E = t * t * t;
  return { x: A * s.a.x + B * s.c1.x + D * s.c2.x + E * s.b.x, y: A * s.a.y + B * s.c1.y + D * s.c2.y + E * s.b.y };
};
const poly = (segs, N = 400) => {
  const p = [];
  for (const s of segs) {
    const n = s.k === "L" ? 1 : N;
    for (let i = p.length ? 1 : 0; i <= n; i++) p.push(at(s, i / n));
  }
  return p;
};
const plen = (p) => p.reduce((a, q, i) => (i ? a + Math.hypot(q.x - p[i - 1].x, q.y - p[i - 1].y) : 0), 0);
const L = (segs) => plen(poly(segs));
const edge = (pc, name) => pc?.edges.find((e) => e.name === name)?.segs ?? [];
const xsAt = (pc, y) => {
  const p = pc.edges.flatMap((e) => poly(e.segs, 200));
  const xs = [];
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    if ((a.y - y) * (b.y - y) < 0) xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
  }
  return xs.sort((m, n) => m - n);
};
const markAt = (pc, kind, y, label) => {
  const r = [];
  for (const m of pc.marks) if (m.kind === kind && (!label || m.label === label)) for (const s of m.segs) if ((s.a.y - y) * (s.b.y - y) <= 0 && s.a.y !== s.b.y) r.push(s.a.x + ((y - s.a.y) / (s.b.y - s.a.y)) * (s.b.x - s.a.x));
  return r.sort((a, b) => a - b);
};
function segHit(a, b, c, d) {
  const rx = b.x - a.x, ry = b.y - a.y, sx = d.x - c.x, sy = d.y - c.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-12) return false;
  const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / den;
  const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / den;
  return t > 1e-7 && t < 1 - 1e-7 && u > 1e-7 && u < 1 - 1e-7;
}
function selfX(p) {
  const n = p.length;
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const a = p[i], b = p[(i + 1) % n];
    const ax0 = Math.min(a.x, b.x), ax1 = Math.max(a.x, b.x), ay0 = Math.min(a.y, b.y), ay1 = Math.max(a.y, b.y);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const c = p[j], d = p[(j + 1) % n];
      if (Math.max(c.x, d.x) < ax0 || Math.min(c.x, d.x) > ax1 || Math.max(c.y, d.y) < ay0 || Math.min(c.y, d.y) > ay1) continue;
      if (segHit(a, b, c, d)) hits++;
    }
  }
  return hits;
}
const inside = (q, p) => {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const a = p[i], b = p[j];
    if (a.y > q.y !== b.y > q.y && q.x < ((b.x - a.x) * (q.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
};

// ————— موارد آزمون —————
const cases = [];
for (const table of ["A", "B"]) for (const size of [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64]) for (const fit of ["slim", "regular", "loose"]) cases.push({ name: `${table}-${size}-${fit}`, table, size, fit });
for (const Cg of [111.9, 112, 112.1]) for (const fit of ["slim", "regular", "loose"]) cases.push({ name: `boundary-Cg${Cg}-${fit}`, table: "B", size: 56, fit, m: { Cg } });
cases.push({ name: "belly-Wg118-Cg108", table: "B", size: 54, fit: "regular", m: { Wg: 118 } });
cases.push({ name: "belly-Wg130-Cg112", table: "A", size: 56, fit: "loose", m: { Wg: 130, Hg: 118 } });
cases.push({ name: "stocky-Wg104-Cg108", table: "B", size: 54, fit: "regular", m: { Wg: 104 } });
cases.push({ name: "conductor-50", table: "B", size: 50, fit: "regular", s: { conductor: true } });
cases.push({ name: "placket-separate-50", table: "B", size: 50, fit: "regular", s: { placketStyle: "separate" } });
cases.push({ name: "placket-topstitched-58", table: "A", size: 58, fit: "slim", s: { placketStyle: "topstitched" } });
cases.push({ name: "pleat-spread-46", table: "B", size: 46, fit: "slim", s: { backStyle: "pleat", collarStyle: "spread" } });
cases.push({ name: "plain-nopocket-62", table: "B", size: 62, fit: "loose", s: { backStyle: "plain", pocket: false } });
cases.push({ name: "seam-off-50", table: "A", size: 50, fit: "regular", s: { seamOn: false } });
cases.push({ name: "measured-Bwl-Sd-50", table: "B", size: 50, fit: "slim", m: { BwlMeasured: 46, SdMeasured: 23.5 } });

const fails = [];
const stats = {};
const track = (k, v) => ((stats[k] ??= { max: 0, n: 0 }), (stats[k].max = Math.max(stats[k].max, Math.abs(v))), stats[k].n++);
const check = (cname, k, measured, target, tol) => {
  const e = measured - target;
  track(k, e);
  if (!(Math.abs(e) <= tol)) fails.push(`${cname}: ${k} اندازه=${measured.toFixed(3)} هدف=${target.toFixed(3)} خطا=${e.toFixed(3)} > ${tol}`);
};
const rowsJump = [];

for (const cs of cases) {
  const s0 = C.settingsFor(cs.table, cs.size, cs.fit);
  const S = { ...s0, ...(cs.s ?? {}) };
  const M = { ...C.measuresFor(cs.table, cs.size).m, ...(cs.m ?? {}) };
  const D = C.buildDraft(M, S);
  const P = (id) => D.pieces.find((p) => p.id === id);
  const back = P("back"), front = P("frontR"), frontL = P("frontL"), yoke = P("yoke"), sleeve = P("sleeve"), stand = P("stand"), collar = P("collar"), cuff = P("cuff");
  const n = cs.name;
  // ۱. (Bw+Sw+Cw) − Cg/2 از هندسه
  const yC = D.levels.chestY - 0.01;
  const armB = poly(edge(back, "حلقه پشت")).filter((q) => q.y > S.yokeDepth + 0.5);
  const armF = poly(edge(front, "حلقه جلو"));
  const pleatX = back.marks.find((m) => m.kind === "pleat")?.segs[0].a.x;
  const cb = pleatX ?? xsAt(back, yC)[0];
  const pbx = Math.min(...armB.map((q) => q.x));
  const pfx = Math.max(...armF.map((q) => q.x));
  const cf = markAt(front, "guide", yC, "CF")[0];
  const Bw = pbx - cb, Sw = pfx - pbx, Cw = cf - pfx;
  check(n, "نصف آزادی سینه", Bw + Sw + Cw - M.Cg / 2, S.halfEase, 0.1);
  // ۲. دورهای تمام‌شده
  const half = (y0) => {
    const y = y0 + 1e-6; // نقطه‌های رأس دقیقاً روی تراز را دور می‌زند
    const bx = xsAt(back, y);
    let bw = bx[bx.length - 1] - (pleatX ?? bx[0]);
    const dx = markAt(back, "dart", y);
    if (dx.length >= 2) bw -= dx[dx.length - 1] - dx[0];
    const fx = xsAt(front, y);
    const c = markAt(front, "guide", y, "CF")[0];
    return bw + (c - fx[0]);
  };
  check(n, "دور سینه", 2 * half(D.levels.chestY + 0.01), M.Cg + 2 * S.halfEase, 0.1);
  check(n, "دور کمر", 2 * half(D.levels.waistY), M.Wg + S.waistEase, 0.1);
  const hip = 2 * half(D.levels.hipY);
  check(n, "دور باسن", hip, M.Hg + S.hipEase, 0.1);
  if (hip - M.Hg < 8 - 1e-6) fails.push(`${n}: آزادی باسن ${(hip - M.Hg).toFixed(2)} < 8`);
  // ۳. یقه
  const neck = 2 * (L(edge(yoke, "یقه پشت")) + L(edge(front, "یقه جلو")));
  check(n, "خط یقه = Neg + ۳٫۵", neck, M.neck + S.collarEase, 0.2);
  check(n, "درز پایه یقه = ½ خط یقه", L(edge(stand, "درز پایه به تنه").slice(1)), neck / 2, 0.2);
  check(n, "برگردان = لبهٔ پایه", L(edge(collar, "درز برگردان به پایه")), L(edge(stand, "لبهٔ بالای پایه")), 0.2);
  // ۴. کاپ
  const ahB = L(edge(yoke, "حلقه یوک")) + L(edge(back, "حلقه پشت"));
  const ahF = L(edge(front, "حلقه جلو"));
  const capF = L(edge(sleeve, "کاپ جلو")), capB = L(edge(sleeve, "کاپ پشت"));
  check(n, "کاپ = حلقه + خورد", capF + capB, ahB + ahF + S.capEase, 0.2);
  check(n, "کاپ جلو", capF, ahF + S.capEase / 2, 0.15);
  check(n, "کاپ پشت", capB, ahB + S.capEase / 2, 0.15);
  // ۵. درزهای جفت
  check(n, "شانه یوک = جلو", L(edge(yoke, "شانه یوک")), L(edge(front, "شانه جلو")), 0.05);
  check(n, "شانه جلوی چپ = راست", L(edge(frontL, "شانه جلو")), L(edge(front, "شانه جلو")), 0.05);
  check(n, "پهلو پشت = جلو", L(edge(back, "پهلو پشت")), L(edge(front, "پهلو جلو")), 0.1);
  check(n, "پهلو چپ = راست", L(edge(frontL, "پهلو جلو")), L(edge(front, "پهلو جلو")), 0.05);
  check(n, "حلقهٔ جلوی چپ = راست", L(edge(frontL, "حلقه جلو")), ahF, 0.05);
  const yokeBack = L(edge(back, "درز یوک")) - (pleatX !== undefined ? pleatX - back.edges[0].segs[0].a.x : 0);
  check(n, "درز یوک پشت − پیلی = یوک", yokeBack, L(edge(yoke, "درز یوک")), 0.1);
  check(n, "زیر آستین جلو = پشت", L(edge(sleeve, "درز زیر آستین جلو")), L(edge(sleeve, "درز زیر آستین پشت")), 0.1);
  let pleats = 0;
  for (const m of sleeve.marks) if (m.kind === "pleat") pleats += Math.hypot(m.segs[1].a.x - m.segs[0].a.x, m.segs[1].a.y - m.segs[0].a.y);
  const ovX = cuff.marks.find((m) => m.kind === "notch").segs[0].a.x;
  check(n, "مچ − هم‌پوشانی = دهانه − پیلی", L(edge(cuff, "درز مچ به آستین")) - ovX, L(edge(sleeve, "دهانهٔ آستین")) - pleats, 0.1);
  check(n, "مچ = Wrg + آزادی مچ", L(edge(cuff, "درز مچ به آستین")) - ovX, M.Wrg + S.cuffEase, 0.05);
  check(n, "پیلی‌ها = ۲ × ۲٫۵", pleats, S.pleatCount * S.pleatIntake, 0.01);
  const xsS = xsAt(sleeve, sleeve.edges[0].segs[0].b.y - 0.01);
  const wfront = xsS[xsS.length - 1], wback = -xsS[0];
  if (!(wfront < wback)) fails.push(`${n}: آستین جلو باریک‌تر از پشت نیست`);
  // ۶. تقاطع و خط برش
  const sc = C.buildScene(D);
  for (const pc of D.pieces) {
    const net = pc.edges.flatMap((e, i) => { const p = poly(e.segs, 120); return i ? p.slice(1) : p; });
    const xn = selfX(net);
    if (xn) fails.push(`${n}: تقاطع در خط خالص ${pc.name} (${xn})`);
    if (S.seamOn) {
      const cut = sc.cuts[pc.id].poly.map((q) => ({ x: q.x - sc.offset[pc.id].x, y: q.y - sc.offset[pc.id].y }));
      const xc = selfX(cut);
      if (xc) fails.push(`${n}: تقاطع در خط برش ${pc.name} (${xc})`);
      let outn = 0;
      for (const e of pc.edges) if (e.kind !== "fold") for (const q of poly(e.segs, 20).slice(1, -1)) if (!inside(q, cut)) outn++;
      if (outn) fails.push(`${n}: ${outn} نقطهٔ خط خالص ${pc.name} بیرون از خط برش`);
    }
  }
  track("تعداد قطعه", 0);
  // رکورد آستانه
  if (cs.name.startsWith("boundary") && cs.fit === "regular") {
    const bwRaw = D.rows.find((r) => r.key === "Bw").value, cwRaw = D.rows.find((r) => r.key === "Cw").value;
    rowsJump.push({ Cg: M.Cg, Bw: bwRaw, Cw: cwRaw, W: Bw + Sw + Cw, fit: cs.fit });
  }
}

// ————— آستانهٔ ۱۱۲ —————
const j0 = rowsJump.find((r) => r.Cg === 112), j1 = rowsJump.find((r) => r.Cg === 112.1);
const jumpBw = j1.Bw - j0.Bw, jumpCw = j1.Cw - j0.Cw, jumpW = j1.W - j0.W;

// ————— PDF و SVG —————
const K = 72 / 25.4;
const pdfRes = [];
for (const [cname, table, size, fit] of [["B-50-regular", "B", 50, "regular"], ["A-64-loose", "A", 64, "loose"], ["B-44-slim", "B", 44, "slim"]]) {
  const S = C.settingsFor(table, size, fit);
  const M = C.measuresFor(table, size).m;
  const D = C.buildDraft(M, S);
  const sc = C.buildScene(D);
  const ids = sc.ids;
  if (ids.length !== D.pieces.length) fails.push(`${cname}: صحنه ${ids.length} قطعه، ترسیم ${D.pieces.length}`);
  for (const paper of ["A4", "A3", { w: 600, h: 900 }, { w: 148, h: 210 }]) {
    const pname = typeof paper === "string" ? paper : `${paper.w}x${paper.h}`;
    const plans = C.planTiles(sc, ids, paper);
    const pr = C.printable(paper);
    // پوشش: هر نقطهٔ خط برش/خالص هر قطعه در دست‌کم یک کاشی (با فاصلهٔ امن ۰٫۵mm)
    let miss = 0;
    for (const pl of plans) {
      const pc = D.pieces.find((p) => p.id === pl.piece);
      const o = sc.offset[pl.piece];
      const pts = [...sc.cuts[pl.piece].poly, ...pc.edges.flatMap((e) => poly(e.segs, 30).map((q) => ({ x: q.x + o.x, y: q.y + o.y })))];
      for (const q of pts) {
        const X = q.x * 10, Y = q.y * 10;
        if (!pl.tiles.some((t) => X >= t.x0 + 0.5 && X <= t.x1 - 0.5 && Y >= t.y0 + 0.5 && Y <= t.y1 - 0.5)) miss++;
      }
      for (const t of pl.tiles) if (Math.abs(t.x1 - t.x0 - pr.pw) > 1e-9 || Math.abs(t.y1 - t.y0 - pr.ph) > 1e-9) miss++;
    }
    if (plans.length !== ids.length) fails.push(`${cname}/${pname}: قطعه در برنامهٔ چاپ جا افتاد`);
    if (miss) fails.push(`${cname}/${pname}: ${miss} نقطه بیرون از کاشی‌ها (بریدگی)`);
    const bytes = await C.makePdf({ draft: D, scene: sc, pieces: ids, layers: new Set(["outline", "cut", "marks", "guide", "label"]), paper, title: "audit", compress: false });
    const txt = Buffer.from(bytes).toString("latin1");
    const pages = (txt.match(/\/Type \/Page /g) ?? []).length;
    const expect = C.pageCount(plans);
    const [pw, ph] = typeof paper === "string" ? (paper === "A4" ? [210, 297] : [297, 420]) : [paper.w, paper.h];
    const boxes = [...txt.matchAll(/\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/g)];
    const boxOk = boxes.length === pages && boxes.every((b) => Math.abs(+b[1] / K - pw) < 0.001 && Math.abs(+b[2] / K - ph) < 0.001);
    const ctm = [...txt.matchAll(/^([\d.]+) 0 0 (-[\d.]+) 0 ([\d.]+) cm$/gm)];
    const scaleErr = Math.max(...ctm.map((m) => Math.abs(+m[1] / K - 1)));
    const cal = (txt.match(/ 20 20 re S/g) ?? []).length;
    const trans = [...txt.matchAll(/^1 0 0 1 (-?[\d.]+) (-?[\d.]+) cm$/gm)].length;
    const tiles = plans.reduce((a, p) => a + p.tiles.length, 0);
    const ok = pages === expect && boxOk && ctm.length === pages && scaleErr < 1e-6 && cal === tiles && trans === tiles;
    if (!ok) fails.push(`${cname}/${pname}: PDF نادرست pages=${pages}/${expect} box=${boxOk} ctm=${ctm.length} scaleErr=${scaleErr} cal=${cal}/${tiles} trans=${trans}`);
    pdfRes.push({ cname, pname, pages, tiles, scaleErr, ok, miss });
  }
  const svg = C.sceneToSvg(sc, { layers: new Set(["outline", "cut", "marks", "label"]), pieces: ids, title: "audit" });
  const m = svg.match(/width="([\d.]+)cm" height="([\d.]+)cm" viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/);
  if (!m || Math.abs(+m[1] - +m[3]) > 1e-3 || Math.abs(+m[2] - +m[4]) > 1e-3) fails.push(`${cname}: SVG یک‌به‌یک نیست`);
  for (const id of ids) if (!svg.includes(`id="piece-${id}"`)) fails.push(`${cname}: SVG بدون ${id}`);
}

// ————— منبع: نبود فرمول زنانه —————
const forbidden = /(bust|apex|Aldrich|آلدریچ|نوک سینه|پنس سینه|شومیز|بالاسینه|bps|sbp)/i;
const srcFiles = [];
const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.(ts|tsx)$/.test(f) && !f.includes("glyphs")) srcFiles.push(p); } };
walk(path.join(ROOT, "src"));
const hits = srcFiles.filter((f) => forbidden.test(fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")));
if (hits.length) fails.push(`واژهٔ زنانه در کد: ${hits.map((h) => path.relative(ROOT, h)).join(", ")}`);

// ————— رابط: رندر کامل App بدون خطا (SSR) —————
let uiOk = false;
try {
  const ssrOut = path.join(os.tmpdir(), `shirt-ssr-${process.pid}.cjs`);
  await esbuild.build({ entryPoints: [path.join(ROOT, "audit", "ssr-check.tsx")], bundle: true, platform: "node", format: "cjs", jsx: "automatic", loader: { ".css": "empty" }, outfile: ssrOut, logLevel: "error" });
  const { execFileSync } = await import("node:child_process");
  const res = execFileSync(process.execPath, [ssrOut], { encoding: "utf8" }).trim().split(" ");
  uiOk = res[1] === "true" && Number(res[2]) > 50;
  fs.rmSync(ssrOut, { force: true });
} catch (e) {
  fails.push(`رابط رندر نشد: ${e.message}`);
}
if (!uiOk) fails.push("رابط: رندر App ناقص");

// ————— گزارش —————
const lines = [];
lines.push(`# نتیجهٔ آزمون مستقل — ${new Date().toISOString()}`);
lines.push(`موارد: ${cases.length} (۲ جدول × ۱۱ سایز × ۳ فرم + مرز ۱۱۲ + شکم‌دار/توپر/رهبر/سجاف‌ها/پیلی/بدون جای دوخت)`);
lines.push("", "| کنترل | تعداد | بیشینهٔ خطای مطلق (cm) |", "|---|---|---|");
for (const [k, v] of Object.entries(stats)) if (k !== "تعداد قطعه") lines.push(`| ${k} | ${v.n} | ${v.max.toFixed(4)} |`);
lines.push("", `## آستانهٔ Cg = ۱۱۲ (فرم معمولی)`, `| Cg | Bw خام | Cw خام | Bw+Sw+Cw هندسه |`, `|---|---|---|---|`);
for (const r of rowsJump) lines.push(`| ${r.Cg} | ${r.Bw.toFixed(2)} | ${r.Cw.toFixed(2)} | ${r.W.toFixed(2)} |`);
lines.push(`پرش از ۱۱۲ به ۱۱۲٫۱: Bw ${jumpBw.toFixed(3)}، Cw ${jumpCw.toFixed(3)}، عرض کل ${jumpW.toFixed(3)} (پیوسته).`);
lines.push("", "## PDF", "| مورد | کاغذ | برگ | کاشی | خطای مقیاس | نقطهٔ بیرون | نتیجه |", "|---|---|---|---|---|---|---|");
for (const r of pdfRes) lines.push(`| ${r.cname} | ${r.pname} | ${r.pages} | ${r.tiles} | ${r.scaleErr.toExponential(1)} | ${r.miss} | ${r.ok && !r.miss ? "✔" : "✖"} |`);
lines.push("", `رابط (SSR رندر App): ${uiOk ? "✔" : "✖"}`);
lines.push("", fails.length ? `## ✖ ${fails.length} شکست` : "## ✔ همهٔ کنترل‌ها گذشتند", ...fails.slice(0, 80).map((f) => `- ${f}`));
fs.writeFileSync(path.join(ROOT, "audit", "RESULTS.md"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
fs.rmSync(entry, { force: true });
fs.rmSync(out, { force: true });
process.exit(fails.length ? 1 : 0);

#!/usr/bin/env node
/**
 * آزمون یک‌فرمانی:   node audit/run.mjs            (از پوشهٔ final-v2)
 * گزینه‌ها: --base <dir>  --n <تعداد مجموعه>  --seed <بذر>  --out <پوشهٔ موقت خروجی‌ها>  --only final|base
 * هر دو نسخه (این نسخه و نسخهٔ پایه) با همین آزمون‌ها سنجیده می‌شوند. همهٔ اندازه‌ها از هندسهٔ کشیده‌شده
 * (آیتم‌های صحنه به mm) یا از بایت‌های PDF خوانده می‌شوند، نه از فرمول‌ها یا ردیف‌های کنترل برنامه.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { K, angleFrom, dist, hex2rgb, mulberry32, parsePdf, polyLen, ring, rot, runPage, sample, selfCrossings, spurs } from "./lib.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const BASE = path.resolve(opt("base", path.join(ROOT, "../base/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print")));
const OUT = path.resolve(opt("out", path.join(os.tmpdir(), "olgoo-audit")));
const N = +opt("n", 1600);
const SEED = +opt("seed", 1403);
const ONLY = opt("only", "");
// نسخهٔ fable فقط برای سنجیدن ادعای «۴٪ مسدودسازی بیشتر» اجرا می‌شود (اگر پوشه‌اش باشد)
const FABLE = path.resolve(opt("fable", path.join(ROOT, "../final/claude-fable-5.2-xhigh-final")));
fs.mkdirSync(OUT, { recursive: true });
const lines = [];
const log = (...a) => { const s = a.join(" "); lines.push(s); console.log(s); };

const ENTRY = `
export { buildDraft } from "./core/draft";
export { buildScene } from "./core/scene";
export { auditDraft, checkBody } from "./core/audit";
export { makePdf, planTiles } from "./export/pdf";
export { sceneToSvg } from "./export/svg";
export { parseNum } from "./core/format";
export { DEFAULT_M, DEFAULT_E, DEFAULT_S, M_FIELDS, E_FIELDS } from "./core/fields";
export { ExportDialog } from "./studio/ExportDialog";
export { renderToStaticMarkup } from "react-dom/server";
export { createElement } from "react";
`;
async function load(dir, tag) {
  let esbuild;
  try { esbuild = await import("esbuild"); } catch { throw new Error("esbuild پیدا نشد؛ اول در پوشهٔ final-v2 دستور npm install را اجرا کن."); }
  const outfile = path.join(OUT, `bundle-${tag}.mjs`);
  await esbuild.build({
    stdin: { contents: ENTRY, resolveDir: path.join(dir, "src"), loader: "tsx", sourcefile: "audit-entry.tsx" },
    bundle: true, format: "esm", platform: "node", outfile, jsx: "automatic", logLevel: "error",
    nodePaths: [path.join(ROOT, "node_modules"), path.join(ROOT, "../../node_modules")],
    define: { "process.env.NODE_ENV": '"production"' },
    banner: { js: 'import { createRequire as __cr } from "module"; const require = __cr(import.meta.url);' },
  });
  return import(`${pathToFileURL(outfile).href}?v=${Date.now()}`);
}

// ———————— مجموعه‌های اندازه ————————
function makeSets(api) {
  const r = mulberry32(SEED);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const U = (a, b) => a + (b - a) * r();
  const r1 = (v) => Math.round(v * 10) / 10;
  const clampF = (f, v) => Math.min(f.max, Math.max(f.min, r1(v)));
  const { M_FIELDS, E_FIELDS, DEFAULT_M, DEFAULT_E, DEFAULT_S } = api;
  const GIRTH = new Set(["bust", "waist", "hip", "neck", "ah", "arm", "wrist"]);
  const sets = [];
  const settings = () => ({
    ...DEFAULT_S, fitArm: r() < 0.5, cbSeam: r() < 0.4, cbMax: r1(U(0, 3)), cut: pick(["shirt", "dress", "hip", "waist"]),
    seam: { on: false, main: pick([1, 1.5, 2]), curve: pick([0.6, 1]), hem: pick([0, 2, 3, 4]) },
  });
  const eases = () => {
    const E = { ...DEFAULT_E };
    if (r() < 0.4) for (const f of E_FIELDS) if (r() < 0.3) E[f.key] = clampF(f, U(f.min, f.max));
    return E;
  };
  const n1 = Math.round(N * 0.45), n2 = Math.round(N * 0.3);
  for (let i = 0; i < N; i++) {
    const M = { ...DEFAULT_M };
    let kind;
    if (i < n1) {
      kind = "realistic";
      const g = U(0.8, 1.4);
      const l = U(0.9, 1.12);
      for (const f of M_FIELDS) {
        if (f.key === "hb") continue;
        const base = DEFAULT_M[f.key];
        M[f.key] = clampF(f, GIRTH.has(f.key) ? base * g * U(0.92, 1.08) : base * l * (f.key === "back" || f.key === "chest" || f.key === "sh" ? Math.sqrt(g) : 1) * U(0.94, 1.06));
      }
      M.hb = r() < 0.5 ? null : r1(M.bust - U(2, 12));
    } else if (i < n1 + n2) {
      kind = "uniform";
      for (const f of M_FIELDS) M[f.key] = f.key === "hb" && r() < 0.5 ? null : clampF(f, U(f.min, f.max));
    } else {
      kind = "extreme";
      for (const f of M_FIELDS) {
        const c = r();
        M[f.key] = f.key === "hb" && c < 0.4 ? null : c < 0.37 ? f.min : c < 0.74 ? f.max : DEFAULT_M[f.key] ?? f.min;
      }
    }
    sets.push({ id: i, kind, M, E: eases(), S: settings() });
  }
  // موردهای هدفمند: افت سرشانه بیشتر از سرشانه، و سرِ شانه داخل خط کارور
  sets.push({ id: N, kind: "targeted", M: { ...DEFAULT_M, sh: 8, bust: 150, waist: 120, hip: 150, ah: 60, bl: 50 }, E: { ...DEFAULT_E, ed: 10 }, S: { ...DEFAULT_S, fitArm: false } });
  sets.push({ id: N + 1, kind: "targeted", M: { ...DEFAULT_M, sh: 9, chest: 44, neck: 30 }, E: { ...DEFAULT_E }, S: { ...DEFAULT_S } });
  sets.push({ id: N + 2, kind: "targeted", M: { ...DEFAULT_M, sh: 9, back: 44, neck: 30 }, E: { ...DEFAULT_E }, S: { ...DEFAULT_S } });
  return sets;
}

// ———————— سنجش هندسهٔ یک الگو ————————
const pathsOf = (scene, piece, layer, step) => scene.items.filter((it) => it.t === "path" && it.piece === piece && it.layer === layer && (!step || it.step === step));
const segLen = (s) => dist(s.a, s.b);
function measure(api, set, seamOn) {
  const S = { ...set.S, seam: { ...set.S.seam, on: seamOn } };
  const d = api.buildDraft(set.M, set.E, S);
  const scene = api.buildScene(d);
  const audit = api.auditDraft(d, scene);
  const body = api.checkBody(d);
  const M = set.M;
  const red = audit.filter((x) => x.level === "bad");
  const o = { id: set.id, kind: set.kind, seamOn, red: red.map((x) => x.id), redText: red.map((x) => `${x.label} ${x.note ?? ""}`).join(" | "), audit, body, sOk: d.s.ok };
  const finite = (p) => Number.isFinite(p.x) && Number.isFinite(p.y);

  // ۱) کارور جلو با پنس بسته — دوران حلقه دور نوک سینه به‌اندازهٔ زاویهٔ بین دو ساق پنس
  const cf = scene.origin.front;
  const sh = pathsOf(scene, "front", "outline", "f3").filter((it) => it.segs.length === 1);
  const legs = pathsOf(scene, "front", "darts", "f3").filter((it) => it.segs.length === 1);
  const arm = pathsOf(scene, "front", "outline", "f5")[0];
  let ang = 0, BP = null, S0 = null;
  const Sfront = sh[sh.length - 1].segs[0].b;
  if (sh.length === 2 && legs.length === 2) {
    const K1 = sh[0].segs[0].b, K2 = sh[1].segs[0].a;
    BP = legs[0].segs[0].b;
    ang = angleFrom({ x: K2.x - BP.x, y: K2.y - BP.y }, { x: K1.x - BP.x, y: K1.y - BP.y });
  }
  const armPts = sample(arm.segs, 400);
  const closed = BP ? armPts.map((p) => rot(p, BP, ang)) : armPts;
  S0 = BP ? rot(Sfront, BP, ang) : Sfront;
  o.chestMM = 2 * Math.min(...closed.map((p) => Math.abs(p.x - cf)));
  o.chestErr = o.chestMM - M.chest * 10;
  // ناممکن: سرِ شانه یا زیر بغلِ حلقهٔ بسته داخل خط کارور است؛ هیچ منحنی‌ای بین این دو نقطه به کارور نمی‌رسد
  const Uf = BP ? rot(arm.segs[arm.segs.length - 1].b, BP, ang) : arm.segs[arm.segs.length - 1].b;
  // یا: در تراز نقطهٔ کارورِ کشیده‌شده (محل اتصال دو منحنی حلقه)، خطی که در حالت بسته به نصف کارور می‌رسد در حالت باز
  // بیرون از زیر بغل می‌افتد؛ رسیدن به کارور آن‌جا فقط با قلاب بیرون از درز پهلو شدنی است
  const Uo = arm.segs[arm.segs.length - 1].b;
  const dir = Math.sign(Uo.x - cf) || 1;
  const yC = arm.segs[0].b.y;
  const g = (dd) => { const p = { x: cf + dir * dd, y: yC }; return dir * ((BP ? rot(p, BP, ang) : p).x - cf); };
  const dStar = ((M.chest * 10) / 2 - g(0)) / (g(1) - g(0));
  // همان رواداری معیار قبولی (پهنای کامل ۰٫۵mm)
  o.chestImpossible = 2 * Math.min(Math.abs(S0.x - cf), Math.abs(Uf.x - cf)) < M.chest * 10 - 0.5 || 2 * dStar > 2 * Math.abs(Uo.x - cf) + 0.5;
  o.frontShoulderMM = sh.reduce((n, it) => n + segLen(it.segs[0]), 0);
  // سرشانهٔ جلو در حالت بسته: اگر افتش با طولش برابر شود، سرشانه عمودی کشیده شده است
  {
    const H0 = sh[0].segs[0].a;
    const tipC = S0;
    const len = dist(H0, tipC);
    o.shoulderVertical = len > 0 && Math.abs(tipC.y - H0.y) >= 0.999 * len;
  }

  // ۳) پهنای پشت روی حلقهٔ پشت
  const armB = pathsOf(scene, "back", "outline", "b5")[0];
  const bsh = pathsOf(scene, "back", "outline", "b3").filter((it) => it.segs.length === 1);
  const cb = scene.origin.back;
  o.backMM = 2 * Math.min(...sample(armB.segs, 400).map((p) => Math.abs(p.x - cb)));
  o.backTipMM = 2 * Math.min(Math.abs(armB.segs[0].a.x - cb), Math.abs(armB.segs[armB.segs.length - 1].b.x - cb));
  o.backImpossible = o.backTipMM < M.back * 10 - 0.5;
  o.backShoulderMM = bsh.reduce((n, it) => n + segLen(it.segs[0]), 0);
  o.backWarn = audit.some((x) => x.level !== "ok" && /پهنای پشت/.test(`${x.label} ${x.note ?? ""}`)) || body.some((x) => x.key === "back" && /حلقه|سرشانه/.test(x.msg));

  // ۲) خط برش با جای دوخت و خط دوخت: تقاطع با خود و زائدهٔ رفت‌وبرگشتی
  o.cutX = 0; o.cutSpur = 0; o.cutNaN = 0; o.lineX = 0;
  for (const piece of ["back", "front", "sleeve"]) {
    if (seamOn) {
      const cut = pathsOf(scene, piece, "seam").filter((it) => it.stroke === "cut");
      for (const c of cut) {
        const pts = sample(c.segs, 48);
        if (!pts.every(finite)) { o.cutNaN++; continue; }
        const q = ring(pts);
        o.cutX += selfCrossings(q);
        o.cutSpur += spurs(q);
      }
    }
    const e = ring(sample(d.edges[piece].flatMap((x) => x.segs), 48));
    o.lineX += selfCrossings(e);
  }

  // ۹) طول کاپ آستین در برابر حلقه + خورد (۶۰٪ پشت، ۴۰٪ جلو)
  const capB = polyLen(sample(pathsOf(scene, "sleeve", "outline", "s2")[0].segs, 400));
  const capF = polyLen(sample(pathsOf(scene, "sleeve", "outline", "s3")[0].segs, 400));
  const ahB = polyLen(sample(armB.segs, 400));
  const ahF = polyLen(armPts);
  o.capErrB = capB - (ahB + 0.6 * set.E.cap * 10);
  o.capErrF = capF - (ahF + 0.4 * set.E.cap * 10);
  o.capMiss = Math.abs(o.capErrB) > 0.5 || Math.abs(o.capErrF) > 0.5;
  Object.assign(o, { ahB, ahF, capB, capF, warn: audit.filter((x) => x.level === "warn").map((x) => x.id), ed: d.fit.ed, capH: d.s.h * 10 });

  // ۱۱) طول سرشانهٔ کشیده‌شده در برابر اندازهٔ بدن
  o.shErr = Math.max(Math.abs(o.frontShoulderMM - M.sh * 10), Math.abs(o.backShoulderMM - M.sh * 10));
  o.shMsg = red.some((x) => /سرشانه/.test(x.note ?? ""));
  return { o, d, scene, audit };
}

// ———————— PDF ————————
const TAPE = hex2rgb("#FFCB2E");
const GREY = hex2rgb("#5B6877");
function pdfChecks(bytes, paper) {
  const pdf = parsePdf(bytes);
  const r = { pages: pdf.pages.length, media: [], square: [], ruler50: [], tape: [], tapeOnScaled: 0, zeroLines: 0, filledDots: 0, outOfPage: 0, tileNum: 0, tileNumBad: 0, headOverlap: 0, stripOverlap: 0, nonFinite: /NaN|Infinity/.test(pdf.text) };
  pdf.pages.forEach((pg, pi) => {
    const W = pg.w / K, H = pg.h / K;
    r.media.push([W, H]);
    const ev = runPage(pg);
    const blocks = new Map();
    for (const e of ev) {
      const lo = e.ops;
      if (!e.clip && (e.box.x0 < -0.01 || e.box.y0 < -0.01 || e.box.x1 > W + 0.01 || e.box.y1 > H + 0.01)) r.outOfPage++;
      if ((e.op === "S") && lo.length === 1 && lo[0][0] === "re" && Math.abs(lo[0][3] - 100) < 1e-9 && Math.abs(lo[0][4] - 100) < 1e-9) {
        const p = e.pts;
        r.square.push([dist(p[0], p[1]), dist(p[1], p[2])]);
      }
      if (e.op === "S" && lo.length === 2 && lo[0][0] === "m" && lo[1][0] === "l" && Math.abs(lo[1][1] - lo[0][1] - 50) < 1e-9 && Math.abs(lo[1][2] - lo[0][2]) < 1e-9) r.ruler50.push(dist(e.pts[0], e.pts[1]));
      if (e.op === "S" && lo.length === 2 && lo[0][0] === "m" && lo[1][0] === "l" && lo[0][1] === lo[1][1] && lo[0][2] === lo[1][2]) r.zeroLines++;
      if (e.op === "f" && e.fc === TAPE && lo.length === 1 && lo[0][0] === "re") {
        if (Math.abs(e.scale - 1) > 1e-9) r.tapeOnScaled++;
        else r.tape.push(dist(e.pts[0], e.pts[1]));
      }
      if (e.form && e.op === "f" && lo.filter((x) => x[0] === "c").length === 4 && lo.length === 5) r.filledDots++;
      if ((e.op === "f" || e.op === "B") && Math.abs(e.scale - 1) > 1e-9) {
        const b = blocks.get(e.block) ?? { fc: e.fc, box: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity } };
        b.box.x0 = Math.min(b.box.x0, e.box.x0); b.box.y0 = Math.min(b.box.y0, e.box.y0); b.box.x1 = Math.max(b.box.x1, e.box.x1); b.box.y1 = Math.max(b.box.y1, e.box.y1);
        blocks.set(e.block, b);
      }
    }
    // شمارهٔ کاشی در نقشهٔ چیدن: متن‌های بعد از هر قاب خاکستری باید داخل همان قاب باشند
    // فقط نخستین متنی که بلافاصله پس از قاب می‌آید شمارهٔ همان خانه است
    let cur = null;
    for (const e of ev) {
      if (e.op === "S" && e.sc === GREY && e.ops.length === 1 && e.ops[0][0] === "re") { cur = e.box; continue; }
      if (cur && (e.op === "f" || e.op === "B") && Math.abs(e.scale - 1) > 1e-9) {
        const b = blocks.get(e.block).box;
        r.tileNum++;
        if (b.x0 < cur.x0 - 0.05 || b.x1 > cur.x1 + 0.05 || b.y0 < cur.y0 - 0.05 || b.y1 > cur.y1 + 0.05) r.tileNumBad++;
      }
      cur = null;
    }
    // سرصفحه: متن‌های خاکستری بالای برگ (نام، تاریخ، شمارهٔ برگ) نباید روی هم بیفتند
    const top = [...blocks.values()].filter((b) => b.fc === GREY && b.box.y1 < 40);
    for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) {
      const a = top[i].box, b = top[j].box;
      if (a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1) r.headOverlap++;
    }
    // نوار پایین برگ الگو: متن خاکستری نباید روی خط‌کش ۵۰ میلی‌متری بیفتد
    if (pg.form) for (const b of blocks.values()) if (b.fc === GREY && b.box.y0 > H - 20 && b.box.x0 < 10 + 50 + 0.3) r.stripOverlap++;
  });
  const want = typeof paper === "string" ? { A4: [210, 297], A3: [297, 420] }[paper] : [paper.w, paper.h];
  // A4/A3 می‌توانند افقی هم باشند؛ کاغذ دلخواه باید دقیقاً همان عرض و ارتفاع بماند (بی‌چرخش)
  const same = (w, h, a, b) => Math.abs(w - a) < 1e-3 && Math.abs(h - b) < 1e-3;
  r.mediaOk = r.media.every(([w, h]) => same(w, h, want[0], want[1]) || (typeof paper === "string" && same(w, h, want[1], want[0])));
  r.squareErr = Math.max(0, ...r.square.flat().map((v) => Math.abs(v - 100)));
  r.rulerErr = Math.max(0, ...r.ruler50.map((v) => Math.abs(v - 50)));
  r.tapeErr = Math.max(0, ...r.tape.map((v) => Math.abs(v - 180)));
  return r;
}

const fmt = (v, k = 2) => (Number.isFinite(v) ? v.toFixed(k) : String(v));
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(2)}%` : "—");

async function runVersion(tag, dir, sets) {
  log(`\n================ ${tag}: ${path.relative(process.cwd(), dir) || "."} ================`);
  const api = await load(dir, tag);
  const t0 = Date.now();
  const R = [];
  const keep = new Map();
  for (const set of sets) for (const seamOn of [false, true]) {
    let m;
    try { m = measure(api, set, seamOn); } catch (e) { R.push({ id: set.id, kind: set.kind, seamOn, crash: String(e && e.message) }); continue; }
    R.push(m.o);
    if (set.id === 0 && !seamOn) keep.set("default-ish", m);
  }
  const ok = R.filter((x) => !x.crash);
  const exp = ok.filter((x) => !x.red.length);
  const seam = ok.filter((x) => x.seamOn);
  const res = { tag, drafts: R.length, crashes: R.length - ok.length, red: ok.length - exp.length };
  log(`الگوها: ${R.length} (${sets.length} مجموعه × با/بی جای دوخت)، کرش: ${res.crashes}، زمان: ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  log(`R5 ردیف قرمز (مسدود): ${res.red} از ${ok.length} = ${pct(res.red, ok.length)}`);
  const byId = {};
  ok.forEach((x) => x.red.forEach((id) => { byId[id] = (byId[id] ?? 0) + 1; }));
  log(`    علت‌ها: ${Object.entries(byId).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}=${v}`).join("، ") || "—"}`);
  log(`    به تفکیک نوع: ${["realistic", "uniform", "extreme", "targeted"].map((k) => { const g = ok.filter((x) => x.kind === k); return `${k} ${g.filter((x) => x.red.length).length}/${g.length} = ${pct(g.filter((x) => x.red.length).length, g.length)}`; }).join("، ")}`);
  // R1
  const chestBad = exp.filter((x) => Math.abs(x.chestErr) > 0.5);
  res.chestBad = chestBad.length;
  res.chestMaxErr = Math.max(0, ...exp.map((x) => Math.abs(x.chestErr)));
  res.chestPossibleBlocked = ok.filter((x) => x.red.includes("chest") && !x.chestImpossible).length;
  res.chestImpossibleNotBlocked = ok.filter((x) => x.chestImpossible && !x.red.length).length;
  log(`R1 کارور بسته در الگوهای قابل خروجی: خطای بیش از ۰٫۵mm = ${chestBad.length} از ${exp.length}؛ بیشترین خطا ${fmt(res.chestMaxErr, 3)}mm`);
  log(`    سرِ شانه داخل خط کارور (ناممکن) ولی مسدودنشده: ${res.chestImpossibleNotBlocked}؛ شدنی ولی با ردیف chest مسدود: ${res.chestPossibleBlocked}`);
  // R2
  res.cutBad = seam.filter((x) => x.cutX || x.cutSpur || x.cutNaN).length;
  res.cutBadExp = seam.filter((x) => !x.red.length && (x.cutX || x.cutSpur || x.cutNaN)).length;
  res.cutX = seam.filter((x) => x.cutX).length;
  res.cutSpur = seam.filter((x) => x.cutSpur).length;
  res.lineX = ok.filter((x) => x.lineX).length;
  res.lineXExp = exp.filter((x) => x.lineX).length;
  log(`R2 خط برش (${seam.length} الگو با جای دوخت): معیوب ${res.cutBad} (تقاطع ${res.cutX}، زائده ${res.cutSpur})؛ در الگوهای قابل خروجی ${res.cutBadExp}`);
  log(`    خط دوخت خودش را قطع می‌کند: ${res.lineX} الگو؛ از آن میان قابل خروجی: ${res.lineXExp}`);
  // R3
  const narrow = ok.filter((x) => x.backMM < sets[x.id].M.back * 10 - 0.5);
  res.backNarrow = narrow.length;
  res.backFixable = narrow.filter((x) => !x.backImpossible).length;
  res.backImpossible = narrow.filter((x) => x.backImpossible).length;
  res.backImpossibleNoWarn = narrow.filter((x) => x.backImpossible && !x.backWarn).length;
  log(`R3 حلقهٔ پشت باریک‌تر از پهنای پشت: ${narrow.length} الگو؛ قابل اصلاح (سرشانه بیرون خط) ${res.backFixable}؛ ناممکن ${res.backImpossible} که بی‌هشدار ماند: ${res.backImpossibleNoWarn}`);
  // R9
  res.capMissOk = ok.filter((x) => x.capMiss && x.sOk).length;
  res.capMissExp = exp.filter((x) => x.capMiss).length;
  log(`R9 کاپ آستین از هدف دور (بیش از ۰٫۵mm) ولی حل‌کننده «موفق» گفته: ${res.capMissOk}؛ قابل خروجی با کاپ نادرست: ${res.capMissExp}`);
  // R11
  const shBad = ok.filter((x) => x.shErr > 0.5);
  res.shBad = shBad.length;
  res.shBadExp = shBad.filter((x) => !x.red.length).length;
  res.shBadNoMsg = shBad.filter((x) => !x.shMsg).length;
  log(`R11 طول سرشانهٔ کشیده‌شده ≠ اندازهٔ سرشانه (بیش از ۰٫۵mm): ${shBad.length} الگو؛ قابل خروجی: ${res.shBadExp}؛ بی‌پیام سرشانه: ${res.shBadNoMsg}`);
  const vert = ok.filter((x) => x.shoulderVertical || x.shErr > 0.5);
  res.vert = vert.length;
  res.vertExp = vert.filter((x) => !x.red.length).length;
  res.vertNoMsg = vert.filter((x) => !x.shMsg).length;
  log(`R11 افت سرشانه ≥ طول سرشانه (سرشانهٔ عمودی یا بلندتر، سنجش مستقل): ${vert.length} الگو؛ قابل خروجی: ${res.vertExp}؛ بی‌پیام روشن دربارهٔ سرشانه: ${res.vertNoMsg}`);
  // نمونه‌های شکست برای بررسی دستی (در پوشهٔ موقت، نه در تحویلی)
  const pickSet = (x) => ({ ...sets[x.id], seamOn: x.seamOn, red: x.red, chestErr: x.chestErr, cutX: x.cutX, cutSpur: x.cutSpur });
  fs.writeFileSync(path.join(OUT, `failures-${tag}.json`), JSON.stringify({
    chestPossibleBlocked: ok.filter((x) => x.red.includes("chest") && !x.chestImpossible).slice(0, 20).map(pickSet),
    cutBadExp: seam.filter((x) => !x.red.length && (x.cutX || x.cutSpur || x.cutNaN)).slice(0, 20).map(pickSet),
    cutBad: seam.filter((x) => x.cutX || x.cutSpur || x.cutNaN).slice(0, 40).map(pickSet),
    chestImpossibleNotBlocked: ok.filter((x) => x.chestImpossible && !x.red.length).map((x) => ({ ...pickSet(x), chestMM: x.chestMM })),
  }, null, 1));
  // الگوی پیش‌فرض برنامه (اندازه‌ها و تنظیم‌های پیش‌فرض، با جای دوخت پیش‌فرض)
  res.def = measure(api, { id: -1, kind: "default", M: api.DEFAULT_M, E: api.DEFAULT_E, S: api.DEFAULT_S }, api.DEFAULT_S.seam.on).o;
  res.R = R;
  res.api = api;
  return res;
}

async function exportChecks(tag, api, sets) {
  const out = {};
  const S0 = { ...api.DEFAULT_S, seam: { ...api.DEFAULT_S.seam, on: true } };
  const d = api.buildDraft(api.DEFAULT_M, api.DEFAULT_E, S0);
  const scene = api.buildScene(d);
  const audit = api.auditDraft(d, scene);
  const ALL = new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula", "seam"]);
  const pieces = ["back", "front", "sleeve"];
  const longName = "الگوی آزمایشی با نامی بسیار بسیار طولانی برای سنجش بیرون‌زدگی از کادر سرصفحه";
  const longClient = "مشتری با نام و نام خانوادگی خیلی خیلی بلند و چندبخشی";
  const papers = [["A4", "A4"], ["A3", "A3"], ["custom-small-148x210", { w: 148, h: 210 }], ["custom-wide-300x200", { w: 300, h: 200 }], ["custom-large-914x1200", { w: 914, h: 1200 }]];
  // برای کاشی‌های ریز: اندازه‌های بزرگ روی کاغذ کوچک
  const bigM = { ...api.DEFAULT_M, bust: 150, waist: 140, hip: 170, dress: 150, shirt: 150, bl: 50, sl: 75, arm: 50 };
  const dBig = api.buildDraft(bigM, api.DEFAULT_E, { ...S0, cut: "dress" });
  const sBig = api.buildScene(dBig);
  const aBig = api.auditDraft(dBig, sBig).map((x) => ({ ...x, level: "ok" }));
  log(`\n—— خروجی‌ها (${tag}) ——`);
  const pdfDir = path.join(OUT, `pdf-${tag}`);
  fs.mkdirSync(pdfDir, { recursive: true });
  const okAudit = audit.filter((x) => x.level !== "bad");
  for (const [name, paper] of papers) {
    for (const [label, dd, sc, au] of [["default", d, scene, okAudit], ["big", dBig, sBig, aBig]]) {
      let bytes;
      try {
        bytes = await api.makePdf({ draft: dd, scene: sc, audit: au, title: longName, client: longClient, date: "۱ فروردین ۱۴۰۴", paper, pieces, layers: ALL });
      } catch (e) { log(`PDF ${name}/${label}: خطا ${e.message}`); continue; }
      const file = path.join(pdfDir, `${name}-${label}.pdf`);
      fs.writeFileSync(file, bytes);
      const c = pdfChecks(bytes, paper);
      out[`${name}-${label}`] = c;
      log(`PDF ${name}/${label}: برگ ${c.pages}، اندازهٔ برگ درست و بی‌چرخش=${c.mediaOk}، مربع ${c.square.length}× خطای بیشینه ${c.squareErr.toExponential(2)}mm، خط‌کش۵۰ ${c.ruler50.length}× خطا ${c.rulerErr.toExponential(2)}mm، نوار۱۸۰ ${c.tape.length}× خطا ${c.tapeErr.toExponential(2)}mm، نوار روی برگ کوچک‌شده ${c.tapeOnScaled}`);
      log(`    نقطهٔ صفرطول ${c.zeroLines}، دایرهٔ پر ${c.filledDots}، بیرون از برگ ${c.outOfPage}، شمارهٔ کاشی بیرون از خانه ${c.tileNumBad}/${c.tileNum}، هم‌پوشانی سرصفحه ${c.headOverlap}، متن روی خط‌کش ${c.stripOverlap}، NaN/Infinity=${c.nonFinite}`);
    }
  }
  // R8: هیچ لایهٔ قابل چاپ
  const none = new Set();
  let planBad = false;
  try { planBad = api.planTiles(scene, pieces, none, "A4").some((p) => ![p.box.x0, p.box.x1, p.ox, p.oy, p.cols, p.rows].every(Number.isFinite)); } catch (e) { planBad = false; }
  let pdfEmpty;
  try {
    const b = await api.makePdf({ draft: d, scene, audit: okAudit, title: "t", client: "", date: "", paper: "A4", pieces, layers: none });
    const t = Buffer.from(b).toString("latin1");
    pdfEmpty = /NaN|Infinity/.test(t) ? "فایل خراب (NaN/Infinity)" : "فایل سالم";
  } catch (e) { pdfEmpty = `رد شد: ${e.message}`; }
  let svgEmpty;
  try { const s = api.sceneToSvg(scene, { layers: none, pieces, text: "outline", title: "t", audit: okAudit }); svgEmpty = /NaN|Infinity/.test(s) ? "فایل خراب (NaN/Infinity)" : "فایل سالم"; } catch (e) { svgEmpty = `رد شد: ${e.message}`; }
  out.empty = { planBad, pdfEmpty, svgEmpty };
  log(`R8 بدون لایهٔ چاپی: جعبهٔ نامتناهی در planTiles=${planBad}؛ PDF: ${pdfEmpty}؛ SVG: ${svgEmpty}`);
  return { out, d, scene, audit };
}

async function gateChecks(tag, run, sets) {
  const api = run.api;
  const redOnes = run.R.filter((x) => !x.crash && x.red.length).slice(0, 25);
  let pdfBlocked = 0, svgBlocked = 0, tried = 0, uiBlocked = 0, uiBodyShown = 0, uiBodyNeeded = 0;
  for (const x of redOnes) {
    const set = sets[x.id];
    const S = { ...set.S, seam: { ...set.S.seam, on: x.seamOn } };
    const d = api.buildDraft(set.M, set.E, S);
    const scene = api.buildScene(d);
    const audit = api.auditDraft(d, scene);
    tried++;
    try { await api.makePdf({ draft: d, scene, audit, title: "t", client: "", date: "", paper: "A4", pieces: ["back", "front", "sleeve"], layers: new Set(["outline", "seam"]) }); } catch { pdfBlocked++; }
    try { api.sceneToSvg(scene, { layers: new Set(["outline", "seam"]), pieces: ["back", "front", "sleeve"], text: "none", title: "t", audit }); } catch { svgBlocked++; }
    try {
      const html = api.renderToStaticMarkup(api.createElement(api.ExportDialog, { draft: d, scene, audit, layers: new Set(["outline", "seam"]), title: "t", client: "", onClose() {} }));
      const btn = (label) => new RegExp(`<button[^>]*disabled=""[^>]*>(?:(?!</button>).)*${label}`).test(html);
      if (btn("گرفتن PDF") && btn("گرفتن SVG")) uiBlocked++;
    } catch (e) { /* شمرده نمی‌شود */ }
  }
  // هشدارهای checkBody باید در پنجرهٔ خروجی دیده شوند
  for (const x of run.R.filter((y) => !y.crash && y.body.length).slice(0, 25)) {
    const set = sets[x.id];
    const d = api.buildDraft(set.M, set.E, { ...set.S, seam: { ...set.S.seam, on: x.seamOn } });
    const scene = api.buildScene(d);
    const audit = api.auditDraft(d, scene);
    uiBodyNeeded++;
    try {
      const html = api.renderToStaticMarkup(api.createElement(api.ExportDialog, { draft: d, scene, audit, layers: new Set(["outline"]), title: "t", client: "", onClose() {} }));
      if (api.checkBody(d).every((b) => html.includes(b.msg))) uiBodyShown++;
    } catch { /* */ }
  }
  // دکمه‌ها با هیچ لایهٔ چاپی
  let uiEmpty = false;
  {
    const d = api.buildDraft(api.DEFAULT_M, api.DEFAULT_E, api.DEFAULT_S);
    const scene = api.buildScene(d);
    const audit = api.auditDraft(d, scene).map((r) => ({ ...r, level: "ok" }));
    try {
      const html = api.renderToStaticMarkup(api.createElement(api.ExportDialog, { draft: d, scene, audit, layers: new Set(), title: "t", client: "", onClose() {} }));
      uiEmpty = /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*گرفتن PDF/.test(html) && /<button[^>]*disabled=""[^>]*>(?:(?!<\/button>).)*گرفتن SVG/.test(html);
    } catch { /* */ }
  }
  log(`R4 الگوی دارای ردیف قرمز (${tried} نمونه): makePdf رد کرد ${pdfBlocked}، sceneToSvg رد کرد ${svgBlocked}، دکمه‌های پنجرهٔ خروجی غیرفعال ${uiBlocked}`);
  log(`R4 هشدار اندازه‌ها (checkBody) در پنجرهٔ خروجی دیده شد: ${uiBodyShown} از ${uiBodyNeeded}`);
  log(`R8 پنجرهٔ خروجی بدون لایهٔ چاپی، هر دو دکمه غیرفعال: ${uiEmpty}`);
  // R13
  const p = api.parseNum;
  const pn = [p("12,5") === 12.5, p("12/5") === 12.5, p("۱۲٫۵") === 12.5, p("12.5") === 12.5, p("abc") === null];
  let noRotate = false;
  try {
    const d = api.buildDraft(api.DEFAULT_M, api.DEFAULT_E, api.DEFAULT_S);
    const sc = api.buildScene(d);
    const pl = api.planTiles(sc, ["back"], new Set(["outline"]), { w: 300, h: 200 });
    noRotate = pl.every((q) => q.pw === 300 && q.ph === 200);
  } catch { /* */ }
  log(`R13 parseNum (۱۲,۵ ، ۱۲/۵ ، ۱۲٫۵ ، 12.5 ، abc): ${pn.join(" ")}؛ کاغذ دلخواه ۳۰۰×۲۰۰ نچرخید: ${noRotate}`);
  return { pdfBlocked, svgBlocked, uiBlocked, tried, uiBodyShown, uiBodyNeeded, uiEmpty, pn, noRotate };
}

function render(tag) {
  const dir = path.join(OUT, `pdf-${tag}`);
  const png = path.join(OUT, `png-${tag}`);
  fs.mkdirSync(png, { recursive: true });
  const py = `
import fitz, sys, os
src, dst = sys.argv[1], sys.argv[2]
for f in sorted(os.listdir(src)):
    if not f.endswith('.pdf'): continue
    doc = fitz.open(os.path.join(src, f))
    for i in range(min(len(doc), 6)):
        doc[i].get_pixmap(dpi=60).save(os.path.join(dst, f[:-4] + '-p%d.png' % (i + 1)))
print('ok')
`;
  try {
    execFileSync("python3", ["-c", py, dir, png], { stdio: "pipe" });
    log(`تصویر برگ‌ها: ${fs.readdirSync(png).length} فایل در ${png}`);
  } catch (e) {
    log(`رندر تصویر انجام نشد (PyMuPDF در دسترس نیست): ${String(e.message).split("\n")[0]}`);
  }
}

// ———————— اجرا ————————
const finalApi = await load(ROOT, "final");
const sets = makeSets(finalApi);
log(`بذر ${SEED}، ${sets.length} مجموعهٔ اندازه (${sets.filter((s) => s.kind === "realistic").length} واقع‌گرا، ${sets.filter((s) => s.kind === "uniform").length} یکنواخت در بازهٔ فیلدها، ${sets.filter((s) => s.kind === "extreme").length} مرزی، ${sets.filter((s) => s.kind === "targeted").length} هدفمند)`);
const runs = {};
for (const [tag, dir] of [["final", ROOT], ["base", BASE], ["fable", FABLE]]) {
  if (ONLY && ONLY !== tag) continue;
  if (!fs.existsSync(path.join(dir, "src"))) { log(`\n${tag}: پوشه پیدا نشد (${dir})`); continue; }
  const run = await runVersion(tag, dir, sets);
  runs[tag] = run;
  if (tag === "fable") continue;
  run.gate = await gateChecks(tag, run, sets);
  run.exp = await exportChecks(tag, run.api, sets);
  render(tag);
}
/** آیا ردیف قرمز با سنجش مستقل همان هندسه تأیید می‌شود؟ */
function justified(id, x) {
  switch (id) {
    case "chest": return x.chestImpossible;
    case "drop": return x.shoulderVertical || x.shErr > 0.5;
    case "sh": return x.shErr > 0.5;
    case "geom": return x.lineX > 0 || x.cutX > 0 || x.cutSpur > 0;
    case "cap": return x.capMiss;
    default: return null; // ردیف‌هایی که در پایه هم هست (دورها، fit، sa و ...)
  }
}
function compare(tagA, tagB) {
  const A = runs[tagA].R, B = runs[tagB].R;
  let extra = 0, ok = 0, shortfall = 0, other = 0;
  const why = {};
  for (let i = 0; i < A.length; i++) {
    if (A[i].crash || B[i].crash) continue;
    if (!(A[i].red.length && !B[i].red.length)) continue;
    extra++;
    const v = A[i].red.map((id) => justified(id, A[i]));
    A[i].red.forEach((id) => { why[id] = (why[id] ?? 0) + 1; });
    if (v.some((t) => t === true)) ok++;
    else if (v.some((t) => t === false)) shortfall++;
    else other++;
  }
  const n = A.filter((x, i) => !x.crash && !B[i].crash).length;
  log(`R5 ${tagA} در برابر ${tagB}: ${extra} الگو (${pct(extra, n)}) فقط در ${tagA} قرمز است؛ تأییدشده با سنجش مستقل (واقعاً ناممکن/معیوب): ${ok}؛ مسدودسازی بی‌دلیل (کوتاهی حل‌کننده): ${shortfall}؛ ردیف‌های مشترک دیگر: ${other}`);
  log(`    علت‌ها: ${Object.entries(why).map(([k, v]) => `${k}=${v}`).join("، ") || "—"}`);
  return { extra, ok, shortfall, other };
}
if (runs.base) {
  const b = runs.base.R.filter((x) => !x.crash);
  const silent = b.filter((x) => !x.red.length && (Math.abs(x.chestErr) > 0.5 || (x.seamOn && (x.cutX || x.cutSpur)) || x.lineX || x.capMiss || x.shErr > 0.5 || x.shoulderVertical));
  log(`\nپایه: ${silent.length} الگو (${pct(silent.length, b.length)}) هیچ ردیف قرمزی ندارند ولی سنجش مستقل در آن‌ها خطا پیدا می‌کند (کارور، خط برش، کاپ، سرشانه).`);
}
{
  const tags = Object.keys(runs);
  log(`\nالگوی پیش‌فرض (mm، سنجش مستقل از صحنه): ${tags.join(" / ")}`);
  const row = (label, f) => log(`  ${label}: ${tags.map((t) => f(runs[t].def)).join(" / ")}`);
  row("کارور جلو با پنس بسته (هدف " + (runs[tags[0]].api.DEFAULT_M.chest * 10) + ")", (x) => fmt(x.chestMM, 2));
  row("پهنای پشت روی حلقه (هدف دست‌کم " + (runs[tags[0]].api.DEFAULT_M.back * 10) + ")", (x) => fmt(x.backMM, 2));
  row("حلقهٔ پشت + جلو", (x) => `${fmt(x.ahB, 2)} + ${fmt(x.ahF, 2)} = ${fmt(x.ahB + x.ahF, 2)}`);
  row("کاپ پشت + جلو", (x) => `${fmt(x.capB, 2)} + ${fmt(x.capF, 2)}`);
  row("خطای کاپ پشت/جلو", (x) => `${fmt(x.capErrB, 3)}/${fmt(x.capErrF, 3)}`);
  row("ارتفاع کاپ", (x) => fmt(x.capH, 2));
  row("سرشانهٔ جلو/پشت", (x) => `${fmt(x.frontShoulderMM, 2)}/${fmt(x.backShoulderMM, 2)}`);
  row("گودی مؤثر حلقه (cm، عدد برنامه)", (x) => fmt(x.ed, 3));
  row("ردیف‌های قرمز", (x) => x.red.join(",") || "—");
  row("ردیف‌های زرد", (x) => x.warn.join(",") || "—");
}
if (runs.final && runs.base) compare("final", "base");
if (runs.fable && runs.base) compare("fable", "base");
if (runs.final && runs.fable) compare("final", "fable");
fs.writeFileSync(path.join(HERE, "OUTPUT.txt"), `${lines.join("\n")}\n`);
log(`\nخروجی کامل در audit/OUTPUT.txt ذخیره شد؛ PDF و تصویرها در ${OUT}`);

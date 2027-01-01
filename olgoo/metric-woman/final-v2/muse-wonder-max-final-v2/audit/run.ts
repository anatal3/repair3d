/**
 * آزمون مستقل الگوکش — یک فرمان:  npm run audit
 * نسخهٔ دیگری را هم می‌توان سنجید:  AUDIT_TARGET=/path/to/app npm run audit
 *
 * اصل: هر عددی که اینجا گزارش می‌شود از روی هندسهٔ کشیده‌شده با نمونه‌برداریِ همین فایل
 * به دست می‌آید، نه از فرمول‌ها و ردیف‌های کنترل خود برنامه. تنها چیزی که از برنامه گرفته
 * می‌شود «قطعه‌های رسم‌شده» و «تصمیم‌هایش» (ok بودن آستین، ردیف‌های قرمز) است تا با
 * اندازه‌گیری مستقل مقایسه شود.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import zlib from "node:zlib";
import { buildCorpus } from "./corpus";
import * as mz from "./measure";

const T0 = Date.now();
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SELF = path.resolve(HERE, "..");
const target = path.resolve(process.env.AUDIT_TARGET ?? process.argv[2] ?? SELF);
const STRICT = target === SELF && !process.env.AUDIT_LENIENT;
const imp = (rel: string) => import(pathToFileURL(path.join(target, rel)).href);

const draftM: any = await imp("src/core/draft.ts");
const sceneM: any = await imp("src/core/scene.ts");
const auditM: any = await imp("src/core/audit.ts");
const fieldsM: any = await imp("src/core/fields.ts");
const pdfM: any = await imp("src/export/pdf.ts");
const svgM: any = await imp("src/export/svg.ts");
const formatM: any = await imp("src/core/format.ts");

const TOL_MM = 0.5; // نیم میلی‌متر، بر حسب نیاز شمارهٔ ۱
const out: string[] = [];
const failures: string[] = [];
const say = (s = "") => { out.push(s); console.log(s); };
const fail = (id: string, s: string) => { failures.push(`${id}: ${s}`); say(`  ✗ ${id}: ${s}`); };

say(`هدف آزمون: ${target}${STRICT ? " (حالت سخت‌گیر: خروجی ناموفق = خطا)" : ""}`);

// ————————————————— پیکرهٔ اندازه‌ها —————————————————
const corpus = buildCorpus(20240817, Number(process.env.AUDIT_N ?? 1600), Number(process.env.AUDIT_X ?? 400));
const classes = (name: string) => name === "default" ? "default" : name.startsWith("p") ? "plausible" : name.startsWith("hard") ? "hard" : "extreme";
say(`پیکره: ${corpus.length} مجموعه اندازه (بذر ثابت)`);

interface Stat { n: number; [k: string]: number }
const S: Record<string, Stat> = {};
const st = (k: string): Stat => (S[k] ??= { n: 0 });
const bump = (k: string, key: string, v = 1) => { const s = st(k); s[key] = (s[key] ?? 0) + v; };
const examples: Record<string, string> = {};
const note = (k: string, s: string) => { if (!examples[k]) examples[k] = s; };

const finiteDraft = (d: any): boolean => {
  const walk = (v: any): boolean => {
    if (typeof v === "number") return Number.isFinite(v);
    if (Array.isArray(v)) return v.every(walk);
    if (v && typeof v === "object") return Object.values(v).every(walk);
    return true;
  };
  return [d.b, d.s].every(walk);
};

/** خانوادهٔ کاپ آستین، بازنویسی‌شده از روی توصیف هندسی draft.ts؛ حل‌کنندهٔ اینجا مستقل است (جست‌وجوی شبکه‌ای) */
function capBackSegs(ax: number, h: number): mz.Seg[] {
  const f = (x: number, y: number) => ({ x: x * ax, y: h * (1 - y) });
  const m = 1.636;
  const g = (dx: number) => f(0.38 + dx, 0.45 + dx * m);
  return [
    { k: "C", a: f(0, 0), c1: f(0.2, 0), c2: g(-0.115), b: g(0) },
    { k: "C", a: g(0), c1: g(0.165), c2: f(0.68, 1), b: f(1, 1) },
  ];
}
function capFrontSegs(bx: number, h: number): mz.Seg[] {
  const f = (x: number, y: number) => ({ x: bx * (1 - x), y: h * (1 - y) });
  const m = 1.783;
  const g = (dx: number) => f(0.42 + dx, 0.45 + dx * m);
  return [
    { k: "C", a: f(1, 1), c1: f(0.66, 1), c2: g(0.16), b: g(0) },
    { k: "C", a: g(0), c1: g(-0.12), c2: f(0.25, 0), b: f(0, 0) },
  ];
}
/** آیا در خانوادهٔ کاپ و در همان قیدهای حل‌کنندهٔ برنامه (h ≤ min(tB,tF,sl−8)) جوابی با خطای ≤ نیم میلی‌متر هست؟ */
function sleeveFeasible(W: number, tB: number, tF: number, sl: number): number {
  const hMax = Math.min(tB, tF, sl - 8);
  if (!(W < tB + tF) || hMax <= 0.5) return Infinity;
  let best = Infinity;
  for (let hi = 0; hi <= 60; hi++) {
    const h = 0.5 + ((hMax - 0.5) * hi) / 60;
    // ax با دوبخشی روی طول کاپ پشت (یکنوا در ax)
    let lo = 0.05;
    let hiA = Math.min(tB, W - 0.05);
    if (mz.pathLenDense(capBackSegs(hiA, h), 60) < tB) continue;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hiA) / 2;
      if (mz.pathLenDense(capBackSegs(mid, h), 60) < tB) lo = mid; else hiA = mid;
    }
    const ax = (lo + hiA) / 2;
    const res = Math.max(Math.abs(mz.pathLenDense(capBackSegs(ax, h), 60) - tB), Math.abs(mz.pathLenDense(capFrontSegs(W - ax, h), 60) - tF));
    best = Math.min(best, res);
  }
  return best; // بهترین خطای دست‌یافتنی (cm)
}

const seamBigEvery = 4;
let idx = 0;
for (const c of corpus) {
  idx++;
  const cls = classes(c.name);
  const tag = `${c.name} (bust=${c.M.bust}, waist=${c.M.waist}, hip=${c.M.hip}, chest=${c.M.chest}, back=${c.M.back}, sh=${c.M.sh}, arm=${c.M.arm}, eb=${c.E.eb}, ed=${c.E.ed}, cap=${c.E.cap})`;
  const S0 = { fitArm: false, cbSeam: false, cbMax: 2, cut: "shirt" as const, seam: { on: false, main: 1.5, curve: 1, hem: 3 } };
  let d: any;
  try {
    d = draftM.buildDraft(c.M, c.E, S0);
  } catch (e) {
    bump(cls, "exception"); bump("all", "exception");
    note("exception", `${tag}: ${String(e).slice(0, 120)}`);
    continue;
  }
  bump(cls, "n"); bump("all", "n");
  if (!finiteDraft(d)) { bump(cls, "nan"); bump("all", "nan"); note("nan", tag); continue; }
  const sc = sceneM.buildScene(d);
  const rows: any[] = auditM.auditDraft(d, sc);
  const blocked = rows.some((r) => r.level === "bad");
  if (blocked) { bump(cls, "blocked"); bump("all", "blocked"); }

  // ——— ۱) کارور جلو با پنس بسته: باریک‌ترین نقطهٔ کل منحنیِ چرخیده ———
  const cm = mz.closedArmMinX(d.b.front.arm, d.b.front.BP, d.b.theta);
  const chestErrMm = (cm.minX - c.M.chest / 2) * 10;
  const chestRow = rows.find((r) => r.id === "chest");
  const chestBadMeasured = Math.abs(chestErrMm) > TOL_MM;
  bump("chest", "n");
  S.chest.worst = Math.max(S.chest.worst ?? 0, Math.abs(chestErrMm));
  if (chestBadMeasured) {
    bump("chest", "measBad"); bump(cls, "chestMeasBad"); bump("all", "chestMeasBad");
    note("chestMeasBad", `${tag}: خطا ${chestErrMm.toFixed(2)}mm در قطعهٔ ${cm.seg} و t=${cm.t.toFixed(2)}`);
    if (chestRow && chestRow.level !== "bad") { bump("chest", "silentBad"); note("chestSilent", tag); }
  }
  if (chestRow?.level === "bad" && !chestBadMeasured) {
    bump("chest", "falseBlock"); bump(cls, "chestFalseBlock"); bump("all", "chestFalseBlock");
    note("chestFalseBlock", `${tag}: اندازه‌گیری ${chestErrMm.toFixed(2)}mm ولی ردیف قرمز است`);
  }

  // ——— ۳) حلقهٔ پشت در برابر خط پهنای پشت ———
  const lineX = c.M.back / 2 + 0.5;
  const backMin = mz.pathMinX(d.b.back.arm);
  const violMm = (lineX - backMin) * 10;
  const shoulderInside = d.b.back.Sb.x < lineX - 1e-9;
  bump("back", "n");
  if (violMm > TOL_MM) {
    bump("back", "viol"); bump(cls, "backViol"); bump("all", "backViol");
    if (shoulderInside) bump("back", "violInside"); else bump("back", "violOutside");
    note("backViol", `${tag}: نقض ${violMm.toFixed(2)}mm، نوک سرشانه ${shoulderInside ? "داخل" : "بیرون"} خط است`);
  }
  const warnedBack = rows.some((r) => r.level !== "ok" && `${r.label} ${r.note ?? ""}`.includes("پهنای پشت"));
  if (violMm > TOL_MM && !warnedBack) bump("back", "violSilent");
  if (shoulderInside) bump("back", "inside");

  // ——— ۹) حل‌کنندهٔ آستین: ادعای موفقیت با اندازه‌گیری مستقل طول کاپ ———
  const armB = mz.pathLenDense(d.b.back.arm);
  const armF = mz.pathLenDense(d.b.front.arm);
  bump("sleeve", "n");
  if (d.s.ok) {
    const eB = mz.pathLenDense(d.s.capB) - (armB + 0.6 * c.E.cap);
    const eF = mz.pathLenDense(d.s.capF) - (armF + 0.4 * c.E.cap);
    const res = Math.max(Math.abs(eB), Math.abs(eF));
    S.sleeve.worstOkResid = Math.max(S.sleeve.worstOkResid ?? 0, res);
    if (res * 10 > TOL_MM) {
      bump("sleeve", "falseOk"); bump(cls, "sleeveFalseOk"); bump("all", "sleeveFalseOk");
      note("sleeveFalseOk", `${tag}: پسماند پشت ${eB.toFixed(3)}cm جلو ${eF.toFixed(3)}cm`);
    }
  } else {
    bump("sleeve", "notOk"); bump(cls, "sleeveNotOk"); bump("all", "sleeveNotOk");
    const best = sleeveFeasible(d.s.W, armB + 0.6 * c.E.cap, armF + 0.4 * c.E.cap, c.M.sl);
    if (best * 10 <= TOL_MM) {
      bump("sleeve", "shortfall"); bump(cls, "sleeveShortfall"); bump("all", "sleeveShortfall");
      note("sleeveShortfall", `${tag}: حل‌کننده گفته نشد ولی با خطای ${best.toFixed(3)}cm شدنی است`);
    } else bump("sleeve", "trulyImpossible");
  }

  // ——— ۱۱) افت سرشانهٔ جلو بیشتر از طول سرشانه (dyf > sh) ———
  bump("dyf", "n");
  if (d.b.dyf > c.M.sh) {
    bump("dyf", "hit"); bump(cls, "dyfHit"); bump("all", "dyfHit");
    const sig = rows.some((r) => r.level === "bad" && (r.id === "dyf" || /افت سرشانه/.test(`${r.label} ${r.note ?? ""}`)));
    if (sig) bump("dyf", "signaled"); else note("dyfSilent", `${tag}: dyf=${d.b.dyf.toFixed(2)} sh=${c.M.sh}`);
  }

  // خط دور بدون جای دوخت نباید خودش را ببرد (برش از روی همین خط انجام می‌شود)
  bump("outline", "n");
  for (const piece of ["back", "front", "sleeve"] as const) {
    const segs = d.edges[piece].flatMap((e: any) => e.segs);
    const pts = mz.samplePath(segs, 48);
    const f = mz.polylineFaults(pts, 0.05, 1); // مختصات cm: ۰٫۵mm، کمان ۱cm
    if (f.crossings > 0) { bump("outline", "cross"); bump("all", "outlineCross"); note("outlineCross", `${tag}: ${piece}`); break; }
  }

  // ——— ۲) خط برش با جای دوخت: خودتقاطعی و رفت‌وبرگشت ———
  const seamCfgs: any[] = [{ on: true, main: 1.5, curve: 1, hem: 3 }];
  if (idx % seamBigEvery === 0) seamCfgs.push({ on: true, main: 2.5, curve: 1.5, hem: 5 });
  for (const seam of seamCfgs) {
    // جای دوخت فقط صحنه را عوض می‌کند، نه هندسهٔ الگو را؛ همان پیش‌نویس با تنظیم تازه کافی است
    const scUse = sceneM.buildScene({ ...d, S: { ...d.S, seam } });
    bump("cut", "n");
    for (const piece of ["back", "front", "sleeve"] as const) {
      const item = scUse.items.find((it: any) => it.t === "path" && it.stroke === "cut" && it.piece === piece);
      if (!item) { bump("cut", "missing"); note("cutMissing", `${tag}: ${piece}`); continue; }
      const pts = mz.samplePath(item.segs, 32); // mm
      if (!pts.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) { bump("cut", "nan"); continue; }
      const f = mz.polylineFaults(pts, 0.2, 3); // ۰٫۲mm و کمان ۳mm
      if (f.crossings > 0) { bump("cut", "cross"); bump("all", "cutCross"); note("cutCross", `${tag}: ${piece} seam=${seam.main}/${seam.curve}/${seam.hem}`); }
      if (f.revisits > 0) { bump("cut", "spur"); bump("all", "cutSpur"); note("cutSpur", `${tag}: ${piece} seam=${seam.main}/${seam.curve}/${seam.hem}`); }
    }
  }

  // ——— ۹ب) تطبیق حلقه (fitArm) روی یک‌پنجم پیکره ———
  if (idx % 5 === 0) {
    const dF = draftM.buildDraft(c.M, c.E, { ...S0, fitArm: true });
    bump("fit", "n");
    bump("fit", `st_${dF.fit.status}`);
    if (dF.fit.status === "ok") {
      const ahMeas = mz.pathLenDense(dF.b.back.arm) + mz.pathLenDense(dF.b.front.arm);
      if (Math.abs(ahMeas - c.M.ah) * 10 > TOL_MM) { bump("fit", "falseOk"); note("fitFalseOk", `${tag}: اندازه‌گیری ${ahMeas.toFixed(2)} در برابر هدف ${c.M.ah}`); }
    } else if (dF.fit.status === "low" || dF.fit.status === "high" || dF.fit.status === "invalid") {
      // آیا در همان بازهٔ گودی مجاز خود برنامه، هدف دست‌یافتنی است؟
      const base = (c.M.hb === null ? c.M.bust : c.M.hb + 5) / 5;
      const edMin = Math.max(12, c.M.bl * 0.3) - base;
      const edMax = c.M.bl - 6 - base;
      let vals: number[] = [];
      try {
        vals = [0, 0.25, 0.5, 0.75, 1].map((k) => draftM.buildBodice(c.M, c.E, edMin + (edMax - edMin) * k, S0).AH);
      } catch { /* بدنه ساخته نشد */ }
      const lo = Math.min(...vals);
      const hi = Math.max(...vals);
      if (vals.length && c.M.ah >= lo - 1e-9 && c.M.ah <= hi + 1e-9) { bump("fit", "shortfall"); note("fitShortfall", `${tag}: وضعیت ${dF.fit.status} ولی دور هدف داخل بازهٔ [${lo.toFixed(1)}, ${hi.toFixed(1)}] است`); }
      else bump("fit", "outOfRange");
    }
  }

  // ——— cbSeam روی یک‌پنجم پیکره: فقط نرخ قرمز ———
  if (idx % 5 === 1) {
    const dC = draftM.buildDraft(c.M, c.E, { ...S0, cbSeam: true, cbMax: 3 });
    const rowsC: any[] = auditM.auditDraft(dC, sceneM.buildScene(dC));
    bump("cb", "n");
    if (rowsC.some((r) => r.level === "bad")) bump("cb", "blocked");
  }
}

// ————————————————— گزارش هندسه —————————————————
say("\n—— هندسه (اندازه‌گیری مستقل، تلرانس ۰٫۵mm) ——");
const pc = (a: number, b: number) => (b ? `${((100 * a) / b).toFixed(1)}٪` : "—");
say(`[۱ کارور] n=${S.chest.n} | بدِ واقعی=${S.chest.measBad ?? 0} | قرمزِ بی‌دلیل (بلوک کاذب)=${S.chest.falseBlock ?? 0} | بدِ بی‌صدا=${S.chest.silentBad ?? 0} | بدترین |خطا|=${(S.chest.worst ?? 0).toFixed(2)}mm`);
if ((S.chest.measBad ?? 0) > 0) fail("R1", `کارورِ بسته در ${S.chest.measBad} مجموعه بیش از ۰٫۵mm خطا دارد`);
say(`[۳ حلقهٔ پشت] n=${S.back.n} | داخل‌تر از پهنای پشت=${S.back.viol ?? 0} (نوک سرشانه داخل=${S.back.violInside ?? 0}، بیرون=${S.back.violOutside ?? 0}) | نقضِ بی‌هشدار=${S.back.violSilent ?? 0} | کلِ «نوک داخل خط»=${S.back.inside ?? 0}`);
if ((S.back.violOutside ?? 0) > 0) fail("R3", `حلقهٔ پشت در ${S.back.violOutside} مجموعه با وجود نوک سرشانهٔ بیرون، از خط پهنای پشت داخل‌تر است`);
if ((S.back.violSilent ?? 0) > 0) fail("R3b", `نقض پهنای پشت در ${S.back.violSilent} مجموعه بدون هشدار است`);
say(`[۹ آستین] n=${S.sleeve.n} | ok=${S.sleeve.n - (S.sleeve.notOk ?? 0)} | موفقیتِ کاذب=${S.sleeve.falseOk ?? 0} | نشد=${S.sleeve.notOk ?? 0} (شدنی ولی حل‌نشده=${S.sleeve.shortfall ?? 0}، واقعاً نشدنی=${S.sleeve.trulyImpossible ?? 0}) | بدترین پسماندِ ok=${((S.sleeve.worstOkResid ?? 0) * 10).toFixed(2)}mm`);
if ((S.sleeve.falseOk ?? 0) > 0) fail("R9", `حل‌کنندهٔ آستین در ${S.sleeve.falseOk} مجموعه با طول کاپِ نارسیده ok گزارش کرده است`);
say(`[۹ب fitArm] n=${S.fit.n} | ok=${S.fit.st_ok ?? 0} low=${S.fit.st_low ?? 0} high=${S.fit.st_high ?? 0} invalid=${S.fit.st_invalid ?? 0} | موفقیت کاذب=${S.fit.falseOk ?? 0} | نشدِ قابل‌حل در بازه=${S.fit.shortfall ?? 0} | بیرون از بازه=${S.fit.outOfRange ?? 0}`);
if ((S.fit.falseOk ?? 0) > 0) fail("R9b", `fitArm در ${S.fit.falseOk} مجموعه ok گفته ولی محیط حلقه به هدف نرسیده است`);
say(`[۱۱ dyf>sh] n=${S.dyf.n} | رخداد=${S.dyf.hit ?? 0} | با ردیف قرمزِ مشخص=${S.dyf.signaled ?? 0}`);
if ((S.dyf.hit ?? 0) > 0 && (S.dyf.signaled ?? 0) < (S.dyf.hit ?? 0)) fail("R11", `افت سرشانه>طول سرشانه در ${S.dyf.hit} مجموعه رخ داده و فقط ${S.dyf.signaled ?? 0} موردش علامت خورده است`);
say(`[۲ خط برش] n=${S.cut.n} قطعه-پیکربندی | قطعهٔ دارای خودتقاطعی=${S.cut.crossPieces ?? 0} | قطعهٔ دارای رفت‌وبرگشت=${S.cut.spurPieces ?? 0} | از این‌ها در قطعهٔ پشت با زاپاس=${S.cut.hemFaultPieces ?? 0}/${S.cut.hemN ?? 0} | گمشده=${S.cut.missing ?? 0} | خط دور بدون دوخت: خودتقاطعی در ${S.outline.cross ?? 0} از ${S.outline.n}`);
if ((S.cut.crossPieces ?? 0) > 0 || (S.cut.spurPieces ?? 0) > 0) fail("R2", `خط برش: ${S.cut.crossPieces ?? 0} قطعه خودتقاطعی و ${S.cut.spurPieces ?? 0} قطعه رفت‌وبرگشت دارد`);
if ((S.cut.missing ?? 0) > 0) fail("R2b", `خط برش برای ${S.cut.missing} قطعه پیدا نشد`);
say(`[۵ بلوک] از ${S.all.n} مجموعه: قرمز و مسدود=${S.all.blocked ?? 0} (${pc(S.all.blocked ?? 0, S.all.n)}) | به تفکیک: plausible=${S.plausible?.blocked ?? 0}/${S.plausible?.n ?? 0}، hard=${S.hard?.blocked ?? 0}/${S.hard?.n ?? 0}، extreme=${S.extreme?.blocked ?? 0}/${S.extreme?.n ?? 0}، cbSeam قرمز=${S.cb?.blocked ?? 0}/${S.cb?.n ?? 0}`);
say(`[استثنا/NaN] exception=${S.all.exception ?? 0}، NaN=${S.all.nan ?? 0}`);
if ((S.all.exception ?? 0) > 0 || (S.all.nan ?? 0) > 0) fail("ROBUST", `ساخت الگو در ${S.all.exception ?? 0} مجموعه پرتاب و در ${S.all.nan ?? 0} مجموعه NaN داده است`);
for (const [k, v] of Object.entries(examples)) say(`  نمونهٔ ${k}: ${v}`);

// ————————————————— الگوی پیش‌فرض (برای مقایسه با نسخهٔ پایه) —————————————————
{
  const M = fieldsM.DEFAULT_M;
  const E = fieldsM.DEFAULT_E;
  const d = draftM.buildDraft(M, E, fieldsM.DEFAULT_S);
  say(`\n—— الگوی پیش‌فرضِ این نسخه ——`);
  say(`گودی حلقه D=${d.b.D.toFixed(3)} | chestGap=${d.b.chestGap.toFixed(3)} | نقطهٔ ۱۶: C.x=${d.b.front.C.x.toFixed(3)} (هدف ${(M.chest / 2).toFixed(2)}) | کمینهٔ بسته=${mz.closedArmMinX(d.b.front.arm, d.b.front.BP, d.b.theta).minX.toFixed(3)}`);
  say(`حلقهٔ پشت=${mz.pathLenDense(d.b.back.arm).toFixed(3)} | حلقهٔ جلو=${mz.pathLenDense(d.b.front.arm).toFixed(3)} | مجموع=${(mz.pathLenDense(d.b.back.arm) + mz.pathLenDense(d.b.front.arm)).toFixed(3)} (بدن ${M.ah})`);
  say(`آستین: ok=${d.s.ok} W=${d.s.W.toFixed(2)} h=${d.s.h.toFixed(2)} کاپ پشت=${mz.pathLenDense(d.s.capB).toFixed(3)} جلو=${mz.pathLenDense(d.s.capF).toFixed(3)}`);
  say(`کمترین x حلقهٔ پشت=${mz.pathMinX(d.b.back.arm).toFixed(3)} (خط پهنای پشت ${(M.back / 2 + 0.5).toFixed(2)})`);
}

// ————————————————— ۱۳) parseNum و کاغذ دلخواه —————————————————
say("\n—— رفتارهای حفظ‌شده ——");
{
  const cases: [string, number | null][] = [["12,5", 12.5], ["12/5", 12.5], ["۱۲٫۵", 12.5], ["12.5", 12.5], ["-3", -3], ["abc", null], ["", null], ["1.2.3", null]];
  const badCases = cases.filter(([s, want]) => formatM.parseNum(s) !== want);
  say(`[۱۳ parseNum] ${cases.length - badCases.length}/${cases.length} درست`);
  if (badCases.length) fail("R13", `parseNum: ${badCases.map(([s]) => JSON.stringify(s)).join("، ")}`);
  const d = draftM.buildDraft(fieldsM.DEFAULT_M, fieldsM.DEFAULT_E, fieldsM.DEFAULT_S);
  const scene = sceneM.buildScene(d);
  const allLayers = new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula", "seam"]);
  const p1 = pdfM.planTiles(scene, ["back", "front", "sleeve"], allLayers, { w: 300, h: 200 });
  const p2 = pdfM.planTiles(scene, ["back", "front", "sleeve"], allLayers, { w: 200, h: 300 });
  const rotOk = p1.every((p: any) => p.pw === 300 && p.ph === 200) && p2.every((p: any) => p.pw === 200 && p.ph === 300);
  say(`[۱۳ کاغذ دلخواه نچرخد] ۳۰۰×۲۰۰→${p1[0].pw}×${p1[0].ph}، ۲۰۰×۳۰۰→${p2[0].pw}×${p2[0].ph}: ${rotOk ? "درست" : "غلط"}`);
  if (!rotOk) fail("R13b", "کاغذ دلخواه خودکار چرخیده است");
}

// ————————————————— ۸) انتخاب خالی، ۶) نقطه‌ها، ۱۲) مقیاس PDF —————————————————
const K = 72 / 25.4;
function streams(bytes: Uint8Array): string[] {
  const raw = new TextDecoder("latin1").decode(bytes);
  const outS: string[] = [];
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const end = raw.indexOf("endstream", m.index);
    if (end < 0) break;
    const chunk = bytes.subarray(m.index + m[0].length, end);
    try { outS.push(new TextDecoder("latin1").decode(zlib.inflateSync(chunk))); }
    catch {
      // جریان فشرده‌ای که باز نشد دادهٔ دودویی است، نه متن فرمان؛ در جست‌وجوی توکن‌ها حسابش نمی‌کنیم
      const txt = new TextDecoder("latin1").decode(chunk);
      outS.push(/[\x00-\x08\x0e-\x1f]/.test(txt) ? "" : txt);
    }
  }
  return outS;
}
const pageCountOf = (bytes: Uint8Array) => (new TextDecoder("latin1").decode(bytes).match(/\/Type \/Page[^s]/g) ?? []).length;

say("\n—— PDF ——");
const outDir = path.join(HERE, "out");
await fs.mkdir(outDir, { recursive: true });
{
  const d = draftM.buildDraft(fieldsM.DEFAULT_M, fieldsM.DEFAULT_E, { ...fieldsM.DEFAULT_S, seam: { on: true, main: 1.5, curve: 1, hem: 3 } });
  const scene = sceneM.buildScene(d);
  const rows = auditM.auditDraft(d, scene);
  const allLayers = new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula", "seam"]);
  const papers: [string, any][] = [
    ["A4", "A4"], ["A3", "A3"],
    ["custom-300x200", { w: 300, h: 200 }], ["custom-200x300", { w: 200, h: 300 }],
    ["custom-148x210", { w: 148, h: 210 }], ["custom-500x700", { w: 500, h: 700 }],
  ];
  const LONG = "نام خانوادگیِ بسیار بلندِ مشتری برای آزمون جا شدن در سربرگ برگ‌ها و نوار شناسنامه";
  for (const [name, paper] of papers) {
    const bytes: Uint8Array = await pdfM.makePdf({ draft: d, scene, audit: rows, title: LONG, client: LONG, date: "۱ فروردین ۱۴۰۵", paper, pieces: ["back", "front", "sleeve"], layers: allLayers });
    await fs.writeFile(path.join(outDir, `pattern-${name}.pdf`), bytes);
    const ss = streams(bytes);
    const all = ss.join("\n");
    // توکن بد یا در متن فرمان‌هاست یا در دیکشنری آبجکت‌ها (مثل BBox)؛ دادهٔ فشردهٔ دودویی جزوشان نیست
    const dicts = new TextDecoder("latin1").decode(bytes).replace(/stream\r?\n[\s\S]*?endstream/g, "stream");
    const badTok = /Infinity|NaN/.test(all) || /Infinity|NaN/.test(dicts);
    // مربع ۱۰۰×۱۰۰: چهاروجهی «x y 100 100 re» و مقیاس صفحهٔ خودش
    let sqErr = Infinity;
    let rulerErr = Infinity;
    let tapeBad = 0;
    for (const s of ss) {
      const cmm = s.match(/([\d.]+) 0 0 (-?[\d.]+) 0 [\d.]+ cm/);
      const a = cmm ? Number(cmm[1]) : K;
      const inner = s.match(/q ([\d.]+) 0 0 \1 [\d.]+ 0 cm/);
      const si = inner ? Number(inner[1]) : 1;
      const sq = s.match(/[\d.]+ [\d.]+ 100 100 re/);
      if (sq) sqErr = Math.min(sqErr, Math.abs(100 * (a / K) * si - 100));
      if (/[\d.]+ 12 180 6 re/.test(s) && si < 0.9999) tapeBad++; // نوار متر روی برگ کوچک‌شده = خط‌کش دروغ
      const rl = s.match(/10 ([\d.]+) m 60 \1 l/);
      if (rl) rulerErr = Math.min(rulerErr, Math.abs(50 * (a / K) - 50));
      // نقطه‌های PDF: خط صفرطول «x y m x y l» — باید دایرهٔ پر باشد، نه خط
    }
    const zeroLines = (all.match(/([\d.]+) ([\d.]+) m \1 \2 l S/g) ?? []).length;
    const expected = pdfM.pageCount(pdfM.planTiles(scene, ["back", "front", "sleeve"], allLayers, paper), paper);
    const got = pageCountOf(bytes);
    say(`[${name}] برگ=${got} (انتظار ${expected}) | خطای مربع ۱۰۰=${sqErr === Infinity ? "یافت نشد!" : sqErr.toFixed(4) + "mm"} | خطای خط‌کش ۵۰=${rulerErr === Infinity ? "یافت نشد" : rulerErr.toFixed(4) + "mm"} | نوارمتر روی برگ کوچک‌شده=${tapeBad} | خط صفرطول=${zeroLines} | توکن بد=${badTok ? "بله" : "نه"}`);
    if (badTok) fail("R8/R12", `${name}: توکن Infinity/NaN در PDF`);
    if (got !== expected) fail("R12", `${name}: شمار برگ ${got} ولی انتظار ${expected}`);
    if (sqErr === Infinity || sqErr > 0.01) fail("R12", `${name}: مربع کالیبراسیون ${sqErr === Infinity ? "پیدا نشد" : `با خطای ${sqErr}mm`}`);
    if (rulerErr !== Infinity && rulerErr > 0.01) fail("R12", `${name}: خط‌کش ۵۰mm با خطای ${rulerErr}mm`);
    if (tapeBad > 0) fail("R12b", `${name}: روی ${tapeBad} برگِ کوچک‌شده نوار متر کشیده شده است`);
    if (zeroLines > 0) fail("R6", `${name}: ${zeroLines} نقطه به صورت خط صفرطول کشیده شده است`);
  }

  // ۸) هیچ لایه/قطعهٔ قابل چاپی انتخاب نشده
  const noLayers = new Set<string>();
  const plans0 = pdfM.planTiles(scene, ["back", "front", "sleeve"], noLayers, "A4");
  const plansFinite = plans0.every((p: any) => [p.ox, p.oy, p.w, p.h].every(Number.isFinite));
  const bytes0: Uint8Array = await pdfM.makePdf({ draft: d, scene, audit: rows, title: "t", client: "", date: "x", paper: "A4", pieces: ["back", "front", "sleeve"], layers: noLayers });
  await fs.writeFile(path.join(outDir, "pattern-empty.pdf"), bytes0);
  const raw0 = new TextDecoder("latin1").decode(bytes0);
  const dicts0 = raw0.replace(/stream\r?\n[\s\S]*?endstream/g, "stream");
  const svg0: string = svgM.sceneToSvg(scene, { layers: noLayers, pieces: ["back", "front", "sleeve"], text: "outline", title: "t" });
  const svgEmptyOk = !/Infinity|NaN/.test(svg0);
  const pdfEmptyOk = plansFinite && !/Infinity|NaN/.test(dicts0) && !/Infinity|NaN/.test(streams(bytes0).join("\n")) && bytes0.length > 200 && raw0.startsWith("%PDF");
  say(`[۸ انتخاب خالی] planTiles متناهی=${plansFinite} | PDF معتبر=${pdfEmptyOk} (${pageCountOf(bytes0)} برگ) | SVG بدون Infinity/NaN=${svgEmptyOk}`);
  if (!pdfEmptyOk || !svgEmptyOk) fail("R8", "انتخاب خالی خروجی خراب می‌سازد");

  // برگ خلاصه‌ای که مجبور به کوچک شدن است نباید نوار متر (خط‌کش) داشته باشد
  const longNote = "این هشدارِ مصنوعی و بلند است تا صفحهٔ پروو از ارتفاع برگ A4 بگذرد و مجبور به کوچک شدن شود و بشود دید که خط‌کش دروغ رویش می‌ماند یا نه.";
  const fatRows = Array.from({ length: 24 }, (_, i) => ({ id: `x${i}`, group: "دورها", label: `ردیف آزمایشی ${i}`, value: "۱", target: "۱", level: "warn", note: longNote }));
  const bytesS: Uint8Array = await pdfM.makePdf({ draft: d, scene, audit: fatRows, title: "t", client: "", date: "x", paper: "A4", pieces: ["back"], layers: allLayers });
  await fs.writeFile(path.join(outDir, "pattern-scaledflow.pdf"), bytesS);
  const ssS = streams(bytesS);
  let shrunk = 0;
  let tapeOnShrunk = 0;
  for (const s of ssS) {
    const inner = s.match(/q ([\d.]+) 0 0 \1 [\d.]+ 0 cm/);
    const si = inner ? Number(inner[1]) : 1;
    if (si < 0.9999) {
      shrunk++;
      if (/[\d.]+ 12 180 6 re/.test(s)) tapeOnShrunk++;
    }
  }
  say(`[۱۲ برگ کوچک‌شده] برگ خلاصهٔ کوچک‌شده=${shrunk} | نوار متر روی آن‌ها=${tapeOnShrunk}`);
  if (shrunk === 0) say("  (هشدار: هیچ برگی کوچک نشد؛ این آزمون تهی است)");
  if (tapeOnShrunk > 0) fail("R12c", `روی ${tapeOnShrunk} برگِ کوچک‌شده نوار متر با اندازهٔ دروغ مانده است`);
}

// ————————————————— نتیجه —————————————————
say(`\n—— نتیجه ——`);
say(failures.length ? `${failures.length} مورد ناموفق:\n${failures.map((f) => `- ${f}`).join("\n")}` : "همهٔ آزمون‌های سخت‌گیر قبول شدند.");
await fs.writeFile(path.join(outDir, "summary.txt"), out.join("\n") + "\n");
if (STRICT && failures.length) process.exit(1);

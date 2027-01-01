#!/usr/bin/env node
/**
 * آزمون کامل الگوکش — با یک فرمان:
 *   node audit/run.mjs
 *
 *   node audit/run.mjs --src <پوشهٔ src نسخه> --base <پوشهٔ src نسخهٔ پایه> --cases 1500
 *
 * هیچ عددی از فرمول‌های برنامه یا از ردیف‌های کنترل نهایی خوانده نمی‌شود؛
 * همهٔ اندازه‌گیری‌ها از روی مسیرهای رسم‌شده و از روی خودِ فایل PDF انجام می‌شود.
 */
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadApp } from "./lib/app.mjs";
import { makeCases, withSeam, withoutSeam } from "./lib/cases.mjs";
import { measure } from "./lib/measure.mjs";
import { readPdf, findSquare, findRulers, findDiscs } from "./lib/pdfio.mjs";
import { raster, encodePng } from "./lib/raster.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "out");
mkdirSync(OUT, { recursive: true });

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const N = Number(arg("cases", 1500));
const SEED = Number(arg("seed", 20260117));
const SRC = arg("src", path.join(HERE, "..", "src"));
const BASE = arg(
  "base",
  path.join(HERE, "..", "olgoo", "base", "metric-pattern-maker-custom-print-new-v2", "metric-pattern-maker-custom-print"),
);

const tolChest = 0.05; // ۰٫۵ میلی‌متر = ۰٫۰۵ سانتی‌متر
const capTol = 0.05;

/* ————————————————— آمار ————————————————— */
function summarise(rep, A) {
  A.n++;
  const put = (k, v) => (A[k] = (A[k] ?? 0) + (v ? 1 : 0));
  if (rep.chestErr !== null) {
    A.chest.push(Math.abs(rep.chestErr));
    put("chestFail", Math.abs(rep.chestErr) > tolChest);
    if (!rep.dartClosed) put("noDartClosed");
  } else put("chestMissing");
  if (rep.backDip !== undefined) {
    A.backDip.push(rep.backDip);
    put("backNarrow", rep.backDip > 0.05);
    put("tipInside", rep.tipInside === true);
  }
  for (const c of rep.cut) {
    put(`cutCross_${c.piece}`, c.cross);
    put(`cutSpur_${c.piece}`, c.spurs > 0);
  }
  for (const [k, v] of Object.entries(rep.outline)) {
    put(`outlineClosed_${k}`, v.closed);
    put(`outlineCross_${k}`, v.cross);
  }
  put("capFalseOk", rep.sOk && rep.capMiss > capTol);
  put("capNotOk", !rep.sOk);
  put("capMissBig", rep.capMiss > 1);
  put("dyfOver", rep.dyfOver);
  put("dybOver", rep.dybOver);
  put("blocked", rep.bad.length > 0);
  put("bodyWarn", rep.body.length > 0);
  if (rep.bad.length) A.badIds.push(...rep.bad);
  if (rep.warn.length) A.warnIds.push(...rep.warn);
  if (rep.body.length) A.bodyIds.push(...rep.body);
  const key = rep.bad.slice().sort().join("+");
  if (key) A.combos[key] = (A.combos[key] ?? 0) + 1;
  if (rep.bad.length && A.examples.length < 40) A.examples.push({ i: rep.i, bad: rep.bad, seam: rep.seam });
  if (rep.chestErr !== null && Math.abs(rep.chestErr) > tolChest && A.chestWorst.length < 10)
    A.chestWorst.push({ i: rep.i, err: rep.chestErr, got: rep.chest, want: rep.chestTarget });
  if (rep.backDip > 0.05 && A.backWorst.length < 10) A.backWorst.push({ i: rep.i, dip: rep.backDip, tip: rep.tip, ref: rep.tipRef });
  if (rep.sOk && rep.capMiss > capTol && A.capWorst.length < 10) A.capWorst.push({ i: rep.i, miss: rep.capMiss, ...rep.capTargets });
  if (rep.dyfOver && A.dyfCases.length < 10) A.dyfCases.push({ i: rep.i, dyf: rep.dyf, sh: rep.sh, bad: rep.bad });
}

const blank = () => ({
  n: 0, chest: [], backDip: [], badIds: [], warnIds: [], bodyIds: [], combos: {}, examples: [],
  chestWorst: [], backWorst: [], capWorst: [], dyfCases: [],
});

const pct = (a, b) => (b ? ((100 * a) / b).toFixed(2) : "0");
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const mx = (a) => (a.length ? Math.max(...a) : NaN);
const hist = (ids) => {
  const h = {};
  for (const k of ids) h[k] = (h[k] ?? 0) + 1;
  return h;
};

async function sweep(app, cases, label) {
  const acc = blank();
  let threw = 0;
  const t0 = Date.now();
  for (const c of cases) {
    try {
      const { rep } = measure(app, c);
      summarise(rep, acc);
    } catch (e) {
      threw++;
      if (threw < 6) console.log(`  ! ${label} case ${c.i}: ${e.message}`);
    }
  }
  console.log(`  [${label}] ${acc.n} الگو در ${((Date.now() - t0) / 1000).toFixed(1)} ثانیه، ${threw} خطای اجرا`);
  return { acc, threw };
}

/* ————————————————— آزمون PDF ————————————————— */
async function pdfTests(app, label) {
  const res = { label, cases: [] };
  const M = app.fields.DEFAULT_M;
  const E = app.fields.DEFAULT_E;
  const papers = {
    A4: "A4",
    A3: "A3",
    "دلخواه کوچک": { w: 148, h: 210 },
    "دلخواه پهن": { w: 400, h: 200 },
    "دلخواه بزرگ": { w: 1000, h: 1400 },
  };
  let k = 0;
  for (const [name, paper] of Object.entries(papers)) {
    for (const seamOn of [false, true]) {
      k++;
      const S = { ...app.fields.DEFAULT_S, seam: { ...app.fields.DEFAULT_S.seam, on: seamOn } };
      const d = app.draft.buildDraft(M, E, S);
      const scene = app.scene.buildScene(d);
      const rows = app.audit.auditDraft(d, scene);
      const layers = new Set(["outline", "darts", "grain", "points", "waist", "guide", "formula"]);
      const bytes = await app.pdf.makePdf({
        draft: d, scene, audit: rows, title: "آزمون مقیاس یک‌به‌یک", client: "کاربر آزمون",
        date: "۱۷ دی ۱۴۰۴", paper, pieces: ["back", "front", "sleeve"], layers,
      });
      const pdf = readPdf(bytes);
      const sq = findSquare(pdf.pages[0]);
      const entry = {
        name, seamOn, pages: pdf.pages.length, bytes: bytes.length,
        square: sq.length ? { w: sq[0].w, h: sq[0].h, scale: sq[0].scale } : null,
        squareErr: sq.length ? Math.max(Math.abs(sq[0].w - 100), Math.abs(sq[0].h - 100)) : null,
        rulers: pdf.pages.map((p, i) => {
          const r = findRulers(p);
          return {
            page: i + 1, mmW: +p.mediaBox.w.toFixed(2), mmH: +p.mediaBox.h.toFixed(2),
            r50err: r.r50.length ? Math.abs(Math.abs(r.r50[0].b.x - r.r50[0].a.x) - 50) : null,
            r50scale: r.r50.length ? r.r50[0].scale : null, r50count: r.r50.length,
            tape: r.tape.length, tapeScale: r.tape[0]?.scale ?? null,
          };
        }),
        discs: pdf.pages.reduce((c, p) => c + findDiscs(p).filter((q) => q.closed && q.err < 0.05).length, 0),
        discsAll: pdf.pages.reduce((c, p) => c + findDiscs(p).length, 0),
      };
      res.cases.push(entry);
      // برای دو حالت، تصویر می‌سازیم تا بتوان چشمی نگاه کرد
      if (k <= 4) {
        const tag = `${k}-${name.replace(/\s+/g, "")}${seamOn ? "seam" : "plain"}`;
        for (const pi of [0, Math.min(4, pdf.pages.length - 1)]) {
          const r = raster(pdf.pages[pi], 110);
          writeFileSync(path.join(OUT, `${label}-p${pi + 1}-${tag}.png`), encodePng(r.w, r.h, r.rgba));
        }
        const r2 = raster(pdf.pages[Math.min(4, pdf.pages.length - 1)], 300, [0, 0, 60, 60]);
        writeFileSync(path.join(OUT, `${label}-dots-${tag}.png`), encodePng(r2.w, r2.h, r2.rgba));
      }
    }
  }
  return res;
}

/* ————————————————— آزمون SVG ————————————————— */
function svgTests(app, label) {
  const M = app.fields.DEFAULT_M, E = app.fields.DEFAULT_E, S = app.fields.DEFAULT_S;
  const d = app.draft.buildDraft(M, E, S);
  const scene = app.scene.buildScene(d);
  const res = { label, cases: [] };
  const build = (layers, pieces, text = "outline") => {
    const svg = app.svg.sceneToSvg(scene, { layers: new Set(layers), pieces, text, title: "آزمون" });
    const w = /width="([^"]*)"/.exec(svg)?.[1] ?? "";
    const h = /height="([^"]*)"/.exec(svg)?.[1] ?? "";
    return {
      w, h,
      ok: Number.isFinite(parseFloat(w)) && Number.isFinite(parseFloat(h)) && !/NaN|Infinity/.test(svg.slice(0, 900)),
      paths: (svg.match(/<path /g) ?? []).length,
    };
  };
  res.cases.push({ name: "همهٔ لایه‌ها", ...build(["outline", "darts", "grain", "points", "waist", "guide", "formula", "seam"], ["back", "front", "sleeve"]) });
  res.cases.push({ name: "هیچ لایه‌ای", ...build([], ["back", "front", "sleeve"]) });
  res.cases.push({ name: "هیچ قطعه‌ای", ...build(["outline"], []) });
  res.cases.push({ name: "یک قطعه و یک لایه", ...build(["outline"], ["sleeve"]) });
  res.cases.push({ name: "بی‌متن", ...build(["outline"], ["back", "front"], "none") });
  return res;
}

/* ————————————————— اجرا ————————————————— */
const versions = [];
if (exists(BASE)) versions.push(["پایه", BASE]);
if (exists(SRC)) versions.push(["نهایی", SRC]);

console.log(`# آزمون الگوکش — ${N} مجموعهٔ اندازه (بذر ${SEED})`);
const cases = makeCases(N, SEED);
const results = {};

for (const [label, dir] of versions) {
  console.log(`\n## نسخهٔ ${label} — ${path.relative(process.cwd(), dir) || dir}`);
  const app = await loadApp(dir);
  const r = { label, dir: path.resolve(dir) };
  r.sweep = await sweep(app, cases, label);
  // خط برش روی همهٔ موارد، هم با جای دوخت و هم بدون آن
  r.cut = {};
  for (const [nm, cs] of [["با جای دوخت", withSeam(cases)], ["بدون جای دوخت", withoutSeam(cases)]]) {
    const acc = blank();
    for (const c of cs) {
      try {
        const { rep } = measure(app, c);
        summarise(rep, acc);
      } catch { /* در گذر اصلی شمرده شده */ }
    }
    r.cut[nm] = {
      n: acc.n,
      cross: ["back", "front", "sleeve"].reduce((a, p) => a + (acc[`cutCross_${p}`] ?? 0), 0),
      spur: ["back", "front", "sleeve"].reduce((a, p) => a + (acc[`cutSpur_${p}`] ?? 0), 0),
      byPiece: Object.fromEntries(["back", "front", "sleeve"].map((p) => [p, { cross: acc[`cutCross_${p}`] ?? 0, spur: acc[`cutSpur_${p}`] ?? 0 }])),
    };
  }
  r.pdf = await pdfTests(app, label);
  r.svg = svgTests(app, label);
  results[label] = r;
  app.dispose?.();
}

writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 1));
printReport(results);

function exists(p) {
  try {
    statSync(p);
    return true;
  } catch {
    return false;
  }
}

function printReport(results) {
  const base = results["پایه"];
  const fin = results["نهایی"] ?? results["پایه"];
  if (!fin) return console.log("هیچ نسخه‌ای پیدا نشد.");
  const B = base?.sweep.acc ?? blank();
  const F = fin.sweep.acc;
  const line = (t, a, b, unit = "") => console.log(`  ${t.padEnd(44)} پایه: ${String(a).padEnd(10)} نهایی: ${String(b).padEnd(10)}${unit}`);
  const sum = (r, f) => ["back", "front", "sleeve"].reduce((a, p) => a + (r[f + "_" + p] ?? 0), 0);
  console.log("\nالزام ۱ — کارور جلو با پنس بسته (هدف: خطا ≤ ۰٫۵ میلی‌متر)");
  line("الگوهایی با خطا بیشتر از ۰٫۵ میلی‌متر", B.chestFail ?? 0, F.chestFail ?? 0, ` از ${F.n}`);
  line("بیشترین خطا / میانگین (سانتی‌متر)", `${mx(B.chest).toFixed(3)} / ${mean(B.chest).toFixed(4)}`, `${mx(F.chest).toFixed(3)} / ${mean(F.chest).toFixed(4)}`);
  console.log("\nالزام ۲ — خط برش بدون خودبریدگی و زائده");
  line("خودبریدگی، همهٔ الگوها با جای دوخت", base?.cut["با جای دوخت"].cross ?? 0, fin.cut["با جای دوخت"].cross ?? 0);
  line("زائدهٔ رفت‌وبرگشتی، همهٔ الگوها با جای دوخت", base?.cut["با جای دوخت"].spur ?? 0, fin.cut["با جای دوخت"].spur ?? 0);
  line("خودبریدگی، بدون جای دوخت (خط دور)", base?.cut["بدون جای دوخت"].cross ?? 0, fin.cut["بدون جای دوخت"].cross ?? 0);
  line("زائده، بدون جای دوخت (خط دور)", base?.cut["بدون جای دوخت"].spur ?? 0, fin.cut["بدون جای دوخت"].spur ?? 0);
  for (const p of ["back", "front", "sleeve"]) line(`  ${p}: زائده با جای دوخت`, base?.cut["با جای دوخت"].byPiece[p].spur ?? 0, fin.cut["با جای دوخت"].byPiece[p].spur ?? 0);
  console.log("\nالزام ۳ — حلقهٔ پشت در برابر پهنای پشت");
  line("حلقهٔ پشت تنگ‌تر از پهنای پشت", B.backNarrow ?? 0, F.backNarrow ?? 0);
  line("سرشانهٔ پشت داخل خط پهنای پشت", B.tipInside ?? 0, F.tipInside ?? 0);
  line("بیشترین تنگی (سانتی‌متر)", mx(B.backDip).toFixed(3), mx(F.backDip).toFixed(3));
  console.log("\nالزام ۹ — خورد آستین");
  line("گزارش موفق اما کاپ به هدف نمی‌رسد", B.capFalseOk ?? 0, F.capFalseOk ?? 0);
  line("گزارش «جور نشد»", B.capNotOk ?? 0, F.capNotOk ?? 0);
  console.log("\nالزام ۱۱ — افت سرشانه بیشتر از طول سرشانه");
  line("تعداد موارد dyf > sh", B.dyfOver ?? 0, F.dyfOver ?? 0);
  console.log("\nالزام ۴ و ۵ — بلاک شدن خروجی");
  line("الگوهای با ردیف «خطا»", B.blocked ?? 0, F.blocked ?? 0, ` (${pct(B.blocked ?? 0, B.n)}٪ → ${pct(F.blocked ?? 0, F.n)}٪)`);
  console.log("  ترکیب ردیف‌های خطا — پایه:", JSON.stringify(hist(B.badIds)));
  console.log("  ترکیب ردیف‌های خطا — نهایی:", JSON.stringify(hist(F.badIds)));
  console.log("  هشدارهای اندازهٔ بدن:", JSON.stringify(hist(F.bodyIds)));
  console.log("\nالزام ۶، ۷، ۱۲ — PDF");
  for (const c of fin.pdf.cases) {
    console.log(
      `  ${c.name} (جای دوخت ${c.seamOn ? "روشن" : "خاموش"}): ${c.pages} برگ، مربع ${c.square ? `${c.square.w.toFixed(3)}×${c.square.h.toFixed(3)} مقیاس ${c.square.scale.toFixed(4)}` : "پیدا نشد"}, ` +
        `خطای مربع ${c.squareErr === null ? "—" : c.squareErr.toFixed(4)} میلی‌متر، نقاط توپر ${c.discs}/${c.discsAll}`,
    );
  }
  const badRuler = fin.pdf.cases.filter((c) => c.rulers.some((r) => r.tape > 0 && r.tapeScale !== null && Math.abs(r.tapeScale - 1) > 1e-6));
  console.log(`  برگ‌های کوچک‌شده که خط‌کش دارند: ${badRuler.length}`);
  const rulerErr = Math.max(...fin.pdf.cases.flatMap((c) => c.rulers.filter((r) => r.r50err !== null && Math.abs(r.r50scale - 1) < 1e-6).map((r) => r.r50err)));
  console.log(`  بیشترین خطای خط‌کش ۵۰ میلی‌متری: ${Number.isFinite(rulerErr) ? rulerErr.toFixed(4) : "—"} میلی‌متر`);
  console.log("\nالزام ۸ — SVG");
  for (const c of fin.svg.cases) console.log(`  ${c.name}: width=${c.w} height=${c.h} سالم=${c.ok} مسیر=${c.paths}`);
  console.log(`\nخروجی کامل: ${path.relative(process.cwd(), path.join(OUT, "results.json"))}`);
  console.log(`تصویرها: ${OUT}`);
}

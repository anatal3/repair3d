#!/usr/bin/env node
/**
 * ممیزی یک‌فرمانی:  node audit/run.mjs   (یا npm run audit)
 * همان آزمون‌ها روی نسخهٔ پایه، نسخهٔ fable (اگر کنار پروژه باشد) و همین نسخه اجرا می‌شود.
 * گزینه‌ها: --quick (نمونهٔ کوچک برای توسعه؛ گزارش را به‌روز نمی‌کند)  --only=final,base
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { TOL_CM, allowanceShortfall, hardDefects, measureScene } from "./lib/geo.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = join(HERE, "out");
const args = process.argv.slice(2);
const QUICK = args.includes("--quick");
const ONLY = (args.find((a) => a.startsWith("--only=")) ?? "").slice(7).split(",").filter(Boolean);
const SEED = 20250101;

export const TARGETS = [
  { id: "base", fa: "پایه", dir: resolve(ROOT, "../base/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print") },
  { id: "fable", fa: "fable", dir: resolve(ROOT, "../final/claude-fable-5.2-xhigh-final") },
  { id: "final", fa: "final-v2", dir: ROOT },
].filter((t) => existsSync(join(t.dir, "src/core/draft.ts")) && (!ONLY.length || ONLY.includes(t.id)));

// ————————————————— ساختن بستهٔ هر نسخه —————————————————
const TMP = join(tmpdir(), `olgoo-audit-${process.pid}`);
export async function load(t) {
  mkdirSync(TMP, { recursive: true });
  const has = (f) => existsSync(join(t.dir, "src", f));
  const entry = `
    export * as draft from "./core/draft";
    export * as scene from "./core/scene";
    export * as audit from "./core/audit";
    export * as fields from "./core/fields";
    export * as format from "./core/format";
    export * as pdf from "./export/pdf";
    export * as svg from "./export/svg";
    ${has("export/guard.ts") ? 'export * as guard from "./export/guard";' : "export const guard = null;"}
  `;
  const common = { bundle: true, format: "esm", platform: "node", logLevel: "silent", nodePaths: [join(ROOT, "node_modules")] };
  const file = join(TMP, `${t.id}.mjs`);
  await build({ ...common, stdin: { contents: entry, resolveDir: join(t.dir, "src"), loader: "ts" }, outfile: file });
  const mod = await import(pathToFileURL(file).href);
  // پنجرهٔ خروجی با react-dom/server رندر می‌شود تا دکمه‌ها و هشدارهای واقعی دیده شوند
  let renderDialog = null;
  try {
    const ui = join(TMP, `${t.id}-ui.cjs`);
    await build({
      ...common, format: "cjs", jsx: "automatic", define: { "process.env.NODE_ENV": '"production"' },
      stdin: {
        contents: `import { renderToStaticMarkup } from "react-dom/server"; import { createElement } from "react"; import { ExportDialog } from "./studio/ExportDialog";
          export const renderDialog = (p) => renderToStaticMarkup(createElement(ExportDialog, p));`,
        resolveDir: join(t.dir, "src"), loader: "tsx",
      },
      outfile: ui,
    });
    renderDialog = createRequire(import.meta.url)(ui).renderDialog;
  } catch (e) {
    console.warn(`[${t.id}] dialog bundle failed: ${String(e).slice(0, 200)}`);
  }
  return { ...t, ...mod, renderDialog };
}

// ————————————————— مجموعه‌های اندازه با بذر ثابت —————————————————
function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeSets(F) {
  const rnd = mulberry32(SEED);
  const U = (a, b) => a + (b - a) * rnd();
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const r1 = (v) => Math.round(v * 10) / 10;
  const mf = Object.fromEntries(F.M_FIELDS.map((f) => [f.key, f]));
  const ef = Object.fromEntries(F.E_FIELDS.map((f) => [f.key, f]));
  const clamp = (M, E) => {
    const m = {}, e = {};
    for (const k of Object.keys(mf)) m[k] = M[k] === null || M[k] === undefined ? null : r1(Math.min(mf[k].max, Math.max(mf[k].min, M[k])));
    for (const k of Object.keys(ef)) e[k] = r1(Math.min(ef[k].max, Math.max(ef[k].min, E[k])));
    return [m, e];
  };
  const rndS = (o = {}) => ({
    fitArm: rnd() < 0.3, cbSeam: rnd() < 0.3, cbMax: r1(U(0.5, 3)), cut: pick(["shirt", "dress", "hip", "waist"]),
    seam: { on: false, main: r1(U(0.5, 3)), curve: r1(U(0.3, 2)), hem: rnd() < 0.15 ? 0 : r1(U(0.3, 6)) }, ...o,
  });
  const sets = [];
  const push = (tag, M, E, S) => {
    const [m, e] = clamp(M, E);
    sets.push({ id: sets.length, tag, M: m, E: e, S });
  };
  const D = F.DEFAULT_M, DE = F.DEFAULT_E, DS = F.DEFAULT_S;
  push("default", D, DE, DS);
  // ۱) هر فیلد در دو سر بازه‌اش، بقیه پیش‌فرض
  for (const f of F.M_FIELDS) for (const v of [f.min, f.max]) push("edge", { ...D, [f.key]: v }, DE, DS);
  for (const f of F.E_FIELDS) for (const v of [f.min, f.max]) push("edge", D, { ...DE, [f.key]: v }, DS);
  // ۲) بدن‌های واقع‌نما
  const realistic = () => {
    const bust = U(76, 140), k = bust / 105, j = (v, p) => v * (1 + U(-p, p));
    const bl = U(38, 48), wh = U(18, 30);
    return [{
      bust, waist: bust * U(0.7, 0.95), hip: bust * U(0.98, 1.22), neck: j(41 * (0.6 + 0.4 * k), 0.05), back: j(39 * (0.5 + 0.5 * k), 0.06),
      chest: j(36 * (0.5 + 0.5 * k), 0.06), bps: j(23 * (0.6 + 0.4 * k), 0.08), ah: j(49 * (0.4 + 0.6 * k), 0.06), sbp: j(32 * (0.7 + 0.3 * k), 0.08),
      sh: U(11, 16), arm: j(37 * (0.4 + 0.6 * k), 0.08), wrist: U(14, 22), wh, bl, shirt: bl + U(15, 35), dress: bl + U(20, 70), sl: U(22, 66),
      hb: rnd() < 0.7 ? null : bust - U(0, 12),
    }, { eb: U(2, 20), ew: U(2, 20), eh: U(2, 14), ed: U(1, 4), ea: U(2, 9), dw: U(-1, 3), ec: U(2, 9), cap: U(0.5, 4), nd: U(1.5, 3), fd: U(-1, 4), sd: U(0, 2.5), bd: U(-2, 3) }];
  };
  const nReal = QUICK ? 60 : 700;
  for (let i = 0; i < nReal; i++) push("real", ...realistic(), rndS());
  // ۳) تصادفی در کل بازهٔ مجاز فیلدها (بیشترشان ناسازگارند: آزمون فشار)
  const nWide = QUICK ? 60 : 700;
  for (let i = 0; i < nWide; i++) {
    const lam = [0.3, 0.6, 1][i % 3];
    const M = {}, E = {};
    for (const f of F.M_FIELDS) M[f.key] = f.key === "hb" ? (rnd() < 0.6 ? null : U(f.min, f.max)) : D[f.key] + lam * (U(f.min, f.max) - D[f.key]);
    for (const f of F.E_FIELDS) E[f.key] = DE[f.key] + lam * (U(f.min, f.max) - DE[f.key]);
    push(`wide${lam}`, M, E, rndS());
  }
  // ۴) حالت‌های حدی هدفمند
  const T = (n, f) => { for (let i = 0; i < (QUICK ? Math.ceil(n / 5) : n); i++) f(); };
  T(20, () => { const [m, e] = realistic(); push("x-shoulder-drop", { ...m, bust: U(140, 180), hb: null, sh: U(8, 10) }, { ...e, ed: U(4, 14) }, rndS()); });
  T(30, () => { const [m, e] = realistic(); push("x-narrow-shoulder", { ...m, sh: U(8, 11), neck: U(28, 36), chest: U(38, 50), back: U(40, 52) }, e, rndS()); });
  T(20, () => { const [m, e] = realistic(); push("x-short-sleeve", { ...m, sl: U(20, 28) }, e, rndS()); });
  T(30, () => { const [m, e] = realistic(); push("x-flare-cut", { ...m, hip: m.waist * U(1.3, 1.6), shirt: m.bl + U(5, m.wh - 2) }, e, rndS({ cut: "shirt", seam: { on: false, main: r1(U(1, 3)), curve: r1(U(0.5, 1.5)), hem: r1(U(0.3, 6)) } })); });
  T(10, () => { const [m, e] = realistic(); push("x-above-waist", { ...m, shirt: U(40, m.bl - 2) }, e, rndS({ cut: "shirt" })); });
  T(15, () => { const [m, e] = realistic(); push("x-small-hem", { ...m, hip: m.waist * U(1.2, 1.5), shirt: m.bl + U(5, m.wh - 2) }, e, rndS({ cut: "shirt", seam: { on: false, main: r1(U(2, 3)), curve: 1, hem: r1(U(0.1, 0.5)) } })); });
  T(15, () => { const [m, e] = realistic(); push("x-tight-neck", { ...m, neck: U(28, 32) }, { ...e, nd: U(0.5, 1.5) }, rndS({ seam: { on: false, main: 1.5, curve: r1(U(1.5, 2)), hem: 3 } })); });
  return sets;
}

// ————————————————— جاروب هندسی —————————————————
const SHOULDER = /شانه/;
function sweep(T, sets) {
  const A = {
    n: 0, crash: 0, red: 0, redIds: {}, unconfirmed: 0, unconfirmedIds: {}, missed: 0, missedKinds: {},
    r1: { feasible: 0, miss: 0, maxMiss: 0, tipInside: 0, tipUnflagged: 0, tipMaxLow: 0, underInside: 0, underNotRed: 0 },
    r3: { feasible: 0, narrow: 0, maxShort: 0, tipInside: 0, tipUnflagged: 0, underInside: 0, underNotRed: 0 },
    r2: { n: 0, cross: 0, spur: 0, open: 0, outside: 0, any: 0, anyExportable: 0, exportable: 0, thin: 0, thinN: 0, thinMax: 0 },
    r9: { capMiss: 0, rowOk: 0, solverOk: 0, maxMiss: 0 }, r11: { miss: 0, notRed: 0 }, capWhy: {}, byTag: {},
    examples: {}, redBy: new Map(),
  };
  const ex = (k, s, on) => { (A.examples[k] ??= []).length < 6 && A.examples[k].push(`${s.id}${on ? "+" : ""}`); };
  for (const s of sets) {
    for (const on of [false, true]) {
      A.n++;
      let d, sc, rows, body, m;
      try {
        d = T.draft.buildDraft(s.M, s.E, { ...s.S, seam: { ...s.S.seam, on } });
        sc = T.scene.buildScene(d);
        rows = T.audit.auditDraft(d, sc);
        body = T.audit.checkBody(d);
        m = measureScene(sc, s.M, s.E);
      } catch (e) {
        A.crash++;
        ex("crash", s, on);
        continue;
      }
      const defects = hardDefects(m, s.M, s.S);
      if (d.s.why) A.capWhy[d.s.why] = (A.capWhy[d.s.why] ?? 0) + 1;
      const redRows = rows.filter((r) => r.level === "bad");
      const red = redRows.length > 0;
      const said = [...rows.filter((r) => r.level !== "ok").map((r) => `${r.label} ${r.note ?? ""}`), ...body.map((b) => b.msg)];
      A.redBy.set(`${s.id}${on ? "+" : ""}`, red);
      const grp = s.tag.startsWith("x-") ? "targeted" : s.tag.startsWith("wide") ? "wide" : s.tag === "real" ? "real" : "edge";
      const bt = (A.byTag[grp] ??= { n: 0, red: 0 });
      bt.n++;
      if (red) bt.red++;
      if (red) {
        A.red++;
        for (const r of redRows) A.redIds[r.id] = (A.redIds[r.id] ?? 0) + 1;
        if (!defects.length) {
          A.unconfirmed++;
          const k = redRows.map((r) => r.id).join("+");
          A.unconfirmedIds[k] = (A.unconfirmedIds[k] ?? 0) + 1;
          ex(`unconfirmed:${k}`, s, on);
        }
      } else if (defects.length) {
        A.missed++;
        for (const k of defects) {
          const kk = k.split(":")[0];
          A.missedKinds[kk] = (A.missedKinds[kk] ?? 0) + 1;
          ex(`missed:${k}`, s, on);
        }
      }
      if (m.front) {
        const f = m.front;
        if (f.cls === "feasible") {
          A.r1.feasible++;
          A.r1.maxMiss = Math.max(A.r1.maxMiss, Math.abs(f.miss));
          if (Math.abs(f.miss) > TOL_CM) { A.r1.miss++; ex("r1-miss", s, on); }
        } else if (f.cls === "tipInside") {
          A.r1.tipInside++;
          A.r1.tipMaxLow = Math.max(A.r1.tipMaxLow, f.target - f.tip);
          if (!said.some((t) => SHOULDER.test(t) && /کارور/.test(t))) { A.r1.tipUnflagged++; ex("r1-tip-unflagged", s, on); }
          A.r1.tipMaxDip = Math.max(A.r1.tipMaxDip ?? 0, f.dip, f.reentry);
          if ((f.dip > TOL_CM || f.reentry > TOL_CM) && !red) { A.r1.tipDip = (A.r1.tipDip ?? 0) + 1; ex("r1-tip-dip", s, on); }
        } else {
          A.r1.underInside++; // زیر بغل یا نوک سینه بیرون از خط کارور: رسم‌شدنی نیست
          if (!red) { A.r1.underNotRed++; ex("r1-under-notred", s, on); }
        }
      }
      if (m.back) {
        const b = m.back;
        if (b.cls === "feasible") {
          A.r3.feasible++;
          A.r3.maxShort = Math.max(A.r3.maxShort, b.short);
          if (b.short > TOL_CM) { A.r3.narrow++; ex("r3-narrow", s, on); }
        } else if (b.cls === "tipInside") {
          A.r3.tipInside++;
          if (!said.some((t) => SHOULDER.test(t) && /پهنای پشت/.test(t))) { A.r3.tipUnflagged++; ex("r3-tip-unflagged", s, on); }
          A.r3.tipMaxDip = Math.max(A.r3.tipMaxDip ?? 0, b.dip, b.reentry);
          if ((b.dip > TOL_CM || b.reentry > TOL_CM) && !red) { A.r3.tipDip = (A.r3.tipDip ?? 0) + 1; ex("r3-tip-dip", s, on); }
        } else {
          A.r3.underInside++;
          if (!red) { A.r3.underNotRed++; ex("r3-under-notred", s, on); }
        }
      }
      if (on) {
        A.r2.n++;
        if (!red) A.r2.exportable++;
        // پهنای جای دوخت: خط برشِ الگوی قابل خروجی نباید از کوچک‌ترین جای دوختِ همان الگو به خط دوخت نزدیک‌تر شود
        if (!red && s.S.seam.hem > 0) {
          const short = allowanceShortfall(sc, Math.min(s.S.seam.main, s.S.seam.curve, s.S.seam.hem) * 10);
          A.r2.thinN++;
          A.r2.thinMax = Math.max(A.r2.thinMax, short);
          if (short > 0.3) { A.r2.thin++; ex("r2-thin", s, on); }
        }
        let any = false;
        for (const p of Object.keys(m.cut)) {
          const c = m.cut[p];
          if (c.cross) { A.r2.cross++; ex(`r2-cross-${p}`, s, on); }
          if (c.spur) { A.r2.spur++; ex(`r2-spur-${p}`, s, on); }
          if (c.open) A.r2.open++;
          if (c.outside) { A.r2.outside++; ex(`r2-outside-${p}`, s, on); }
          if (c.cross || c.spur || c.open || c.outside) any = true;
        }
        if (any) {
          A.r2.any++;
          if (!red) { A.r2.anyExportable++; ex("r2-exportable", s, on); }
        }
      }
      if (m.sleeve && Math.abs(m.sleeve.miss) > TOL_CM) {
        A.r9.capMiss++;
        A.r9.maxMiss = Math.max(A.r9.maxMiss, Math.abs(m.sleeve.miss));
        if (!rows.some((r) => r.id === "cap" && r.level === "bad")) { A.r9.rowOk++; ex("r9-row-ok", s, on); }
        if (d.s.ok) { A.r9.solverOk++; ex("r9-solver-ok", s, on); }
      }
      const shMiss = (m.front && Math.abs(m.front.shoulder - s.M.sh) > TOL_CM) || (m.back && Math.abs(m.back.shoulder - s.M.sh) > TOL_CM);
      if (shMiss) {
        A.r11.miss++;
        if (!red) { A.r11.notRed++; ex("r11-notred", s, on); }
      }
    }
  }
  return A;
}

// ————————————————— اجرا —————————————————
async function main() {
const t0 = Date.now();
mkdirSync(TMP, { recursive: true });
mkdirSync(OUT, { recursive: true });
const loaded = [];
for (const t of TARGETS) loaded.push(await load(t));
const ref = loaded.find((t) => t.id === "final") ?? loaded[loaded.length - 1];
const sets = makeSets(ref.fields);
console.log(`مجموعه‌های اندازه: ${sets.length} (بذر ${SEED})، هر کدام با و بدون جای دوخت = ${sets.length * 2} الگو برای هر نسخه`);
const R = { seed: SEED, sets: sets.length, patterns: sets.length * 2, quick: QUICK, targets: {} };
for (const T of loaded) {
  const A = sweep(T, sets);
  const { redBy, ...rest } = A;
  R.targets[T.id] = { sweep: rest };
  T.redBy = redBy;
  console.log(`\n=== ${T.id} === (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  console.log(JSON.stringify(rest, (k, v) => (typeof v === "number" && !Number.isInteger(v) ? Math.round(v * 1e4) / 1e4 : v), 1).replace(/\n\s+/g, " "));
}
let extra = null;
if (existsSync(join(HERE, "lib/suite.mjs"))) {
  const { runSuite } = await import("./lib/suite.mjs");
  extra = await runSuite({ loaded, sets, R, OUT, ROOT, QUICK, args });
}
writeFileSync(join(OUT, "results.json"), JSON.stringify(R, null, 1));
rmSync(TMP, { recursive: true, force: true });
console.log(`\nپایان در ${((Date.now() - t0) / 1000).toFixed(1)} ثانیه`);
if (extra?.fail) process.exitCode = 1;
}
export const cleanup = () => rmSync(TMP, { recursive: true, force: true });
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();

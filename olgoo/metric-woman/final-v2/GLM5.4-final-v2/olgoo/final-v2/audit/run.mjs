#!/usr/bin/env node
/**
 * فرمان واحد آزمون‌ها:   node audit/run.mjs            (یا npm run audit)
 * همان آزمون‌ها روی نسخهٔ پایه:  node audit/run.mjs --only base
 * گزینه‌ها: --n <تعداد مجموعه‌ها>  --seed <عدد>  --only final|base  --base <پوشهٔ src پایه>  --no-render
 * همهٔ عددهای REPORT.fa.md از خروجی همین فرمان آمده است.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { DEFAULT, makeCases } from "./cases.mjs";
import * as G from "./geom.mjs";
import { parsePdf } from "./pdfparse.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const args = process.argv.slice(2);
const arg = (k, d) => (args.includes(k) ? args[args.indexOf(k) + 1] : d);
const N = Number(arg("--n", 2000));
const SEED = Number(arg("--seed", 20260101));
const only = arg("--only", "all");
const render = !args.includes("--no-render");
const baseSrc = path.resolve(root, arg("--base", "../base/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src"));
const outDir = path.join(here, "out");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
const cases = makeCases(N, SEED);

function targetPlugin(srcDir) {
  return {
    name: "target",
    setup(b) {
      b.onResolve({ filter: /^TARGET\// }, (a) => {
        const rel = a.path.slice(7);
        for (const p of [`${path.join(srcDir, rel)}.ts`, `${path.join(srcDir, rel)}.tsx`, path.join(srcDir, rel, "index.ts")]) if (fs.existsSync(p)) return { path: p };
        return { path: a.path, namespace: "missing" };
      });
      b.onLoad({ filter: /.*/, namespace: "missing" }, () => ({ contents: "export const __missing = true;", loader: "js" }));
    },
  };
}
async function load(label, srcDir) {
  const dir = path.join(here, ".tmp");
  fs.mkdirSync(dir, { recursive: true });
  const outfile = path.join(dir, `harness.${label}.mjs`);
  await build({ entryPoints: [path.join(here, "harness.ts")], bundle: true, platform: "node", format: "esm", outfile, jsx: "automatic", packages: "external", logLevel: "error", plugins: [targetPlugin(srcDir)] });
  return import(pathToFileURL(outfile).href);
}

// ————————————— سنجش مستقل هر الگو —————————————
function measure(r, cs) {
  const f = {};
  if (!r.ok) {
    f.threw = 1;
    return f;
  }
  const { M, E } = cs;
  const seamOn = r.variant === "seam";
  if (r.nonFinite) f.nonFinite = 1;
  // ۱) کارور جلو: حلقهٔ جلو را به اندازه‌ای که نوک سرشانهٔ چرخیده را روی سرشانهٔ بسته می‌نشاند حول نوک سینه برمی‌گردانیم
  const F = r.b.front;
  const ang = G.signedAngle(F.S, F.S0, F.BP);
  const k2 = G.rot(F.K2, F.BP, ang);
  f.dartClosed = Math.hypot(k2.x - F.K.x, k2.y - F.K.y) < 1e-6;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const map = ([x, y]) => {
    const dx = x - F.BP.x;
    const dy = y - F.BP.y;
    return [F.BP.x + dx * ca - dy * sa, F.BP.y + dx * sa + dy * ca];
  };
  let mx = Infinity;
  let my = 0;
  for (const p of G.segPolys(F.arm, 96).map((q) => q.map(map)))
    for (const q of p)
      if (q[0] < mx) {
        mx = q[0];
        my = q[1];
      }
  f.chest = 2 * mx;
  f.chestErr = Math.abs(f.chest - M.chest);
  f.chestY = my;
  f.tipInChest = F.S0.x < M.chest / 2 - 1e-9;
  // ۳) حلقهٔ پشت: باریک‌ترین جای نیمهٔ بالایی منحنی
  const bk = G.minX([r.b.back.arm[0]]);
  f.backW = 2 * bk.x;
  f.backNarrow = f.backW < M.back - 0.05;
  f.backTipIn = r.b.back.Sb.x < M.back / 2 + 0.5 - 1e-9;
  // ۹) طول کاپ در برابر هدف
  const aB = G.polyLen(r.b.back.arm);
  const aF = G.polyLen(r.b.front.arm);
  f.capErrB = Math.abs(G.polyLen(r.s.capB) - (aB + 0.6 * E.cap));
  f.capErrF = Math.abs(G.polyLen(r.s.capF) - (aF + 0.4 * E.cap));
  f.capWide = r.s.W >= aB + aF + E.cap;
  // ۱۱) افت سرشانه در برابر طول سرشانه
  const D = (M.hb === null ? M.bust : M.hb + 5) / 5 + E.ed;
  f.dyfOver = D / 5 + 0.3 > M.sh;
  f.dybOver = D / 5 - 0.7 > M.sh + E.sd;
  // ۲) خط برش با جای دوخت
  if (seamOn) {
    f.cutInfo = "";
    const sm = cs.seam;
    const far = Math.hypot(sm.main * 10, sm.hem * 10) + 1.45 * sm.main * 10 + 0.5; // گوشهٔ لبه: پهنای پهلو + عمق زاپاس
    for (const p of ["back", "front", "sleeve"]) {
      if (!r.cut[p].length) {
        f.cutMissing = 1;
        continue;
      }
      const t = G.outlineTests(r.cut[p], 0.05);
      if (t.gap > 0.05) f.cutOpen = 1;
      if (t.crossings) {
        f.cutCross = 1;
        f.cutInfo += ` ${p}:cross@${t.crossAt.map((q) => q.map((v) => (v / 10).toFixed(1)).join(",")).join("|")}`;
      }
      if (t.overlaps) {
        f.cutOverlap = 1;
        f.cutInfo += ` ${p}:overlap@${t.crossAt.map((q) => q.map((v) => (v / 10).toFixed(1)).join(",")).join("|")}`;
      }
      if (t.spikes) {
        // گوشهٔ تیزِ خط برش فقط وقتی عیب است که خط دوخت در همان جا گوشهٔ تیز نداشته باشد
        const org = r.origin[p === "back" ? "back" : p];
        const map = (q) => (p === "front" ? { x: org - q.x * 10, y: q.y * 10 } : { x: org + q.x * 10, y: q.y * 10 });
        const edges = r.edges[p].map((e) => e.segs.map((s) => ({ ...s, a: { ...map(s.a) }, b: { ...map(s.b) }, c1: s.c1 ? { ...map(s.c1) } : undefined, c2: s.c2 ? { ...map(s.c2) } : undefined })));
        // گوشه‌های خط دوخت روی کل خط دور قطعه (شامل جایی که دو لبهٔ مجزا به هم می‌رسند، مثل زیر بغل آستین)
        const sp = G.realSpurs(r.cut[p], [edges.flat()], 10 * Math.max(sm.main, sm.curve, sm.hem));
        if (sp.length) {
          f.cutSpikes = 1;
          f.spikeAngle = Math.min(...sp.map((q) => q.ang));
          f.cutInfo += ` ${p}:spur${f.spikeAngle.toFixed(0)}°@${(sp[0].x / 10).toFixed(1)},${(sp[0].y / 10).toFixed(1)}`;
        }
      }
      const ff = G.farFrom(r.cut[p], r.stitch[p], far);
      if (ff.length) {
        f.cutFar = 1;
        f.farDist = Math.max(...ff.map((q) => q.d));
      }
    }
    f.cutBad = f.cutOpen || f.cutCross || f.cutOverlap || f.cutSpikes || f.cutFar || f.cutMissing ? 1 : 0;
    if (!r.audit.some((a) => a.level === "bad")) f.cutBadExportable = f.cutBad;
  }
  for (const p of ["back", "front", "sleeve"]) {
    const t = G.outlineTests(r.edges[p].flatMap((e) => e.segs), 0.01);
    if (t.crossings || t.overlaps) f.outlineCross = 1;
    if (t.spikes) f.outlineSpike = 1;
  }
  // ردیف‌های قرمز و دلایل مستقل «نه‌شدنی»
  const bad = r.audit.filter((a) => a.level === "bad");
  f.blocked = bad.length ? 1 : 0;
  f.badIds = bad.map((a) => a.id);
  // جایی برای حلقه نمی‌ماند: نصف کارور یا خط پهنای پشت از خط پهلو (ربع سینه) رد می‌کند
  f.roomOut = M.chest / 2 >= r.b.Qb || M.back / 2 + 0.5 >= r.b.Qb;
  f.hard = f.dyfOver || f.dybOver || f.tipInChest || f.capWide || f.roomOut;
  if (f.dyfOver) {
    f.dyfBlocked = f.blocked;
    const txt = bad.map((a) => `${a.label} ${a.note ?? ""}`).join(" ");
    const need = ["دور سینه", "سرشانه", "گودی اضافهٔ حلقه", ...(M.hb === null ? [] : ["دور بالاسینه"])];
    f.dyfMsgOk = need.every((k) => txt.includes(k));
    f.dyfMsgMissing = need.filter((k) => !txt.includes(k));
  }
  if (f.backNarrow) f.backWarned = r.audit.some((a) => a.level !== "ok" && /پهنای پشت/.test(a.label)) ? 1 : 0;
  return f;
}

function measureAll(geo) {
  const c = {};
  const ex = {};
  const add = (k, n = 1, e) => {
    c[k] = (c[k] || 0) + n;
    if (n && e) (ex[k] ??= []).length < 8 && ex[k].push(e);
  };
  const max = (k, v) => {
    c[k] = Math.max(c[k] || 0, v);
  };
  for (const r of geo) {
    const cs = cases[r.i];
    add("variants");
    if (!r.ok) {
      add("threw", 1, `${r.i}/${r.variant}: ${r.error.slice(0, 60)}`);
      continue;
    }
    const f = measure(r, cs);
    if (f.nonFinite) add("nonFinite", 1, `${r.i}/${r.variant}`);
    if (!f.dartClosed) add("dartNotClosed", 1, `${r.i}/${r.variant}`);
    add("chestMeasured");
    if (f.chestErr > 0.05) {
      add("chestFail", 1, `${r.i}/${r.variant} kind=${r.kind} got=${f.chest.toFixed(2)} want=${cs.M.chest} sh=${cs.M.sh} tipX=${r.b.front.S0.x.toFixed(2)}/${cs.M.chest / 2} bw=${r.b.bw.toFixed(1)}`);
      add(`chestFail_${r.kind}`, 1);
      if (r.kind === "realistic" && f.tipInChest) add("chestFailRealisticTipInside", 1);
      if (f.tipInChest) add("chestFailTipInside", 1, `${r.i}/${r.variant} S0=${r.b.front.S0.x.toFixed(2)} chest/2=${cs.M.chest / 2}`);
      else add("chestFailOther", 1, `${r.i}/${r.variant} got=${f.chest.toFixed(3)} want=${cs.M.chest} kind=${r.kind} fit=${r.fit.status} S0=${r.b.front.S0.x.toFixed(2)}`);
    }
    max("chestMaxErrMm", f.chestErr * 10);
    if (f.backW < cs.M.back + 1 - 0.05) add("backBelowPoint6", 1, `${r.i}/${r.variant} ${f.backW.toFixed(2)} tip=${r.b.back.Sb.x.toFixed(2)} C=${r.b.back.C.x.toFixed(2)}`);
    if (f.backNarrow) {
      add("backNarrow", 1, `${r.i}/${r.variant} ${f.backW.toFixed(2)}/${cs.M.back} Sb=${r.b.back.Sb.x.toFixed(2)} C=${r.b.back.C.x.toFixed(2)}`);
      if (f.backTipIn) add("backNarrowTipInside", 1);
      else add("backNarrowFixable", 1, `${r.i}/${r.variant} ${f.backW.toFixed(2)}/${cs.M.back}`);
      add("backWarned", f.backWarned);
    }
    if (r.variant === "seam") {
      add("seamVariants");
      if (f.cutBad) {
        add("cutBad", 1, `${r.i}/${r.variant} open=${f.cutOpen || 0} cross=${f.cutCross || 0} ov=${f.cutOverlap || 0} spike=${f.cutSpikes || 0} far=${f.cutFar || 0} cut=${cs.S.cut} cb=${cs.S.cbSeam} hem=${cs.seam.hem} main=${cs.seam.main} |${f.cutInfo}`);
        for (const k of ["cutOpen", "cutCross", "cutOverlap", "cutSpikes", "cutFar"]) add(k, f[k] || 0);
      }
    }
    add("outlineCross", f.outlineCross || 0, `${r.i}/${r.variant}`);
    add("cutBadExportable", f.cutBadExportable || 0, `${r.i}/${r.variant} cross=${f.cutCross || 0} ov=${f.cutOverlap || 0} spike=${f.cutSpikes || 0} far=${f.cutFar || 0} |${f.cutInfo}`);
    if (f.outlineSpike || f.outlineCross) add(f.blocked ? "outlineBrokenBlocked" : "outlineBrokenExportable", 1, f.blocked ? undefined : `${r.i}/${r.variant}`);
    add("outlineSpike", f.outlineSpike || 0);
    if (r.s.ok) {
      add("capOk");
      if (f.capErrB > 1e-4 || f.capErrF > 1e-4) add("capFalseOk", 1, `${r.i}/${r.variant} errB=${(f.capErrB * 10).toFixed(3)}mm errF=${(f.capErrF * 10).toFixed(3)}mm`);
      max("capMaxErrMm", Math.max(f.capErrB, f.capErrF) * 10);
    } else add("capNotOk");
    if (f.blocked) {
      add("blocked", 1, `${r.i}/${r.variant} [${f.badIds.join(",")}]`);
      if (f.hard) add("blockedHard", 1);
      else add("blockedOther", 1, `${r.i}/${r.variant} [${f.badIds.join(",")}] ${r.kind} fit=${r.fit.status} cut=${cs.S.cut} hb=${cs.M.hb}`);
      for (const id of f.badIds) add(`bad_${id}`, 1);
      if (f.badIds.includes("geom")) {
        add("geomBlocked");
        if (f.hard) add("geomBlockedImpossible");
        else add("geomBlockedOther", 1, `${r.i}/${r.variant} bust=${cs.M.bust} back=${cs.M.back} chest=${cs.M.chest} sh=${cs.M.sh} neck=${cs.M.neck} bl=${cs.M.bl} sbp=${cs.M.sbp} bps=${cs.M.bps} fit=${r.fit.status} other=[${f.badIds.join(",")}]`);
      }
    }
    if (f.dyfOver) {
      add("dyfOverSh", 1);
      add("dyfBlocked", f.dyfBlocked || 0);
      add("dyfMsgOk", f.dyfMsgOk ? 1 : 0, f.dyfMsgOk ? undefined : `${r.i}/${r.variant} missing=${f.dyfMsgMissing.join("|")}`);
    }
    if (f.dybOver) add("dybOverSh", 1);
  }
  return { c, ex };
}

// ————————————— بررسی PDF و SVG —————————————
const inter = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const median = (xs) => {
  const s = [...xs].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : NaN;
};
function checkPdf(P, meta, c, ex) {
  const add = (k, n = 1, e) => {
    c[k] = (c[k] || 0) + n;
    if (n && e) (ex[k] ??= []).length < 6 && ex[k].push(e);
  };
  const max = (k, v) => {
    c[k] = Math.max(c[k] || 0, v);
  };
  const key = meta.name;
  add("pdfFiles");
  if (P.nan || P.inf) add("pdfBadNumber", 1, key);
  add("pdfPages", P.pages.length);
  const custom = Array.isArray(meta.paper);
  P.pages.forEach((pg, idx) => {
    const isTile = idx >= meta.summary;
    if (custom) {
      const [w, h] = meta.paper;
      if (Math.abs(pg.pw - w) > 0.001 || Math.abs(pg.ph - h) > 0.001) add("mediaBoxMismatch", 1, `${key} p${idx + 1} ${pg.pw.toFixed(2)}x${pg.ph.toFixed(2)}`);
    }
    // مربع ۱۰۰×۱۰۰
    for (const st of pg.strokes)
      for (const subs of st.subs) {
        if (subs.length !== 4 || !subs.every((e) => e.k === "L")) continue;
        const xs = subs.map((e) => e.a[0]);
        const ys = subs.map((e) => e.a[1]);
        const w = Math.max(...xs) - Math.min(...xs);
        const h = Math.max(...ys) - Math.min(...ys);
        if (Math.abs(w - 100) < 1.5 && Math.abs(h - 100) < 1.5) {
          const err = Math.max(Math.abs(w - 100), Math.abs(h - 100));
          add("calibSquares");
          max("calibMaxErrMm", err);
          if (err > 0.01) add("calibErr", 1, `${key} p${idx + 1} ${err.toFixed(4)}`);
        }
      }
    // خط‌کش‌ها
    const segs = [];
    for (const st of pg.strokes) for (const subs of st.subs) for (const e of subs) if (e.k === "L") segs.push(e);
    for (const s of segs) {
      const len = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]);
      if (Math.abs(s.b[1] - s.a[1]) > 0.01 || len < 8 || len > 200) continue;
      const x0 = Math.min(s.a[0], s.b[0]);
      const x1 = Math.max(s.a[0], s.b[0]);
      const y = s.a[1];
      const ticks = new Set();
      for (const t of segs) {
        if (Math.abs(t.b[0] - t.a[0]) > 0.01) continue;
        const tl = Math.abs(t.b[1] - t.a[1]);
        if (tl < 0.8 || tl > 5) continue;
        const fx = Math.abs(t.a[1] - y) < 0.06 ? t.a[0] : Math.abs(t.b[1] - y) < 0.06 ? t.b[0] : null;
        if (fx !== null && fx >= x0 - 0.06 && fx <= x1 + 0.06) ticks.add(+fx.toFixed(5));
      }
      if (ticks.size < 4) continue;
      const tx = [...ticks].sort((x, y2) => x - y2);
      const sp = median(tx.slice(1).map((x, i) => x - tx[i]));
      if (Math.abs(len - 50) < 0.1) {
        add("ruler50");
        let err = Math.abs(len - 50);
        for (const x of tx) {
          let best = Infinity;
          for (let k = 0; k <= 5; k++) best = Math.min(best, Math.abs(x - (x0 + 10 * k)));
          err = Math.max(err, best);
        }
        for (let k = 0; k <= 5; k++) err = Math.max(err, Math.min(...tx.map((x) => Math.abs(x - (x0 + 10 * k)))));
        max("ruler50MaxErrMm", err);
        if (err > 0.01) add("ruler50Err", 1, `${key} p${idx + 1} ${err.toFixed(4)}mm`);
      } else if (sp >= 5 && sp <= 15) {
        if (Math.abs(sp - 10) > 0.01) add("falseRuler10", 1, `${key} p${idx + 1} spacing=${sp.toFixed(3)}`);
      } else if (sp >= 0.5 && sp <= 2.2 && Math.abs(sp - 1) > 0.01) add("falseRuler1", 1, `${key} p${idx + 1} spacing=${sp.toFixed(3)}`);
    }
    // نقطه‌ها
    for (const s of segs) if (Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) < 1e-6) add("dotsZeroLength");
    for (const f of pg.fills) {
      const w = f.box[2] - f.box[0];
      const h = f.box[3] - f.box[1];
      if (f.circle && w > 0.5 && w < 3 && Math.abs(w - h) < 0.1) add("dotsFilled");
    }
    // متن‌ها: هم‌پوشانی، بیرون‌زدگی، شمارهٔ کاشی در خانهٔ خودش
    // متن‌های خودِ برگ (سربرگ، نوار شناسنامه، شمارهٔ کاشی‌ها)؛ نوشته‌های الگو که از بیرون ناحیهٔ چاپ برگ بریده می‌شوند حساب نمی‌شوند
    const texts = pg.texts.filter((t) => t.bbox && !t.xo);
    const sel = isTile ? texts.filter((t) => t.bbox[1] > pg.ph - 14.5) : texts;
    for (let i = 0; i < sel.length; i++) {
      const a = sel[i].bbox;
      const side = isTile ? 9.99 : 0.3;
      if (a[0] < side || a[2] > pg.pw - side || a[1] < 0.3 || a[3] > pg.ph - (isTile ? 9.99 : 0.3))
        add("textBoxOutside", 1, `${key} p${idx + 1} [${a.map((v) => v.toFixed(1)).join(",")}] page ${pg.pw.toFixed(0)}x${pg.ph.toFixed(0)}`);
      for (let j = i + 1; j < sel.length; j++) {
        const ar = inter(a, sel[j].bbox);
        if (ar > 0.3) add("textOverlap", 1, `${key} p${idx + 1} ${ar.toFixed(1)}mm² at y=${((a[1] + a[3]) / 2).toFixed(1)}`);
      }
    }
    if (idx === meta.summary - 2) {
      // خانه‌های نقشهٔ کاشی‌ها: مربع‌های خط‌کشیده‌شدهٔ بزرگ‌تر از ۵ میلی‌متر
      const rects = [];
      for (const st of pg.strokes)
        for (const subs of st.subs) {
          if (subs.length !== 4 || !subs.every((e) => e.k === "L")) continue;
          const xs = subs.map((e) => e.a[0]);
          const ys = subs.map((e) => e.a[1]);
          const b = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
          if (b[2] - b[0] > 5 && b[3] - b[1] > 5) rects.push(b);
        }
      // فقط متن‌هایی که داخل محدودهٔ خودِ نقشه افتاده‌اند (در برگ‌های کوچک، صفحه با نسبت کوچک می‌شود)
      const u = rects.reduce((q, r2) => [Math.min(q[0], r2[0]), Math.min(q[1], r2[1]), Math.max(q[2], r2[2]), Math.max(q[3], r2[3])], [Infinity, Infinity, -Infinity, -Infinity]);
      for (const t of texts) {
        const a = t.bbox;
        const cx = (a[0] + a[2]) / 2;
        const cy = (a[1] + a[3]) / 2;
        if (!rects.length || a[3] - a[1] > 6.5 || cx < u[0] - 0.5 || cx > u[2] + 0.5 || cy < u[1] - 0.5 || cy > u[3] + 0.5) continue;
        if (!rects.some((b) => a[0] >= b[0] - 0.05 && a[2] <= b[2] + 0.05 && a[1] >= b[1] - 0.05 && a[3] <= b[3] + 0.05))
          add("tileNumberOutside", 1, `${key} [${a.map((v) => v.toFixed(1)).join(",")}]`);
      }
    }
  });
}

async function renderer() {
  try {
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const canvas = await import("@napi-rs/canvas");
    Object.assign(globalThis, { Path2D: canvas.Path2D, DOMMatrix: canvas.DOMMatrix, ImageData: canvas.ImageData });
    return {
      async open(bytes) {
        const doc = await getDocument({ data: new Uint8Array(bytes), isOffscreenCanvasSupported: false }).promise;
        const n = doc.numPages;
        await doc.destroy();
        return n;
      },
      async page(bytes, n, pxPerMm, file) {
        const doc = await getDocument({ data: new Uint8Array(bytes), isOffscreenCanvasSupported: false }).promise;
        const pg = await doc.getPage(n);
        const vp = pg.getViewport({ scale: pxPerMm / (72 / 25.4) });
        const cv = canvas.createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
        const ctx = cv.getContext("2d");
        await pg.render({ canvasContext: ctx, viewport: vp }).promise;
        await doc.destroy();
        if (file) fs.writeFileSync(file, cv.toBuffer("image/png"));
        return (xmm, ymm) => {
          const d = ctx.getImageData(Math.round(xmm * pxPerMm), Math.round(ymm * pxPerMm), 1, 1).data;
          return d[0] < 235 || d[1] < 235 || d[2] < 235;
        };
      },
    };
  } catch (e) {
    return null;
  }
}

const fa80 = (s) => {
  let out = "";
  while (out.length < 80) out += s;
  return out.slice(0, 80);
};
function pdfJobs() {
  const all = (S, extra = {}) => ({ M: { ...DEFAULT.M }, E: { ...DEFAULT.E }, S, ...extra });
  const plain = { ...DEFAULT.S, seam: { ...DEFAULT.S.seam, on: false } };
  const seam = { ...DEFAULT.S, seam: { on: true, main: 1.5, curve: 1, hem: 3 } };
  const big = all(
    { ...seam, cut: "dress", seam: { on: true, main: 3, curve: 3, hem: 10 } },
    {
      M: { ...DEFAULT.M, bust: 180, waist: 150, hip: 200, back: 60, chest: 58, bps: 36, sh: 20, neck: 60, arm: 65, wrist: 32, sl: 80, dress: 160, shirt: 160, bl: 60, wh: 36, sbp: 48, ah: 80, hb: 170 },
      E: { ...DEFAULT.E, eb: 40, ew: 60, eh: 50, ea: 25, ec: 25, ed: 14, cap: 6 },
    },
  );
  const jobs = [];
  for (const [tag, paper] of [["A4", "A4"], ["A3", "A3"], ["c148x210", [148, 210]], ["c210x148", [210, 148]], ["c1000x1500", [1000, 1500]], ["c5000x2000", [5000, 2000]], ["c210x297", [210, 297]]])
    jobs.push({ ...all(plain), name: `default-${tag}`, paper });
  for (const [tag, paper] of [["A4", "A4"], ["A3", "A3"], ["c148x210", [148, 210]]])
    jobs.push({ ...all(plain), name: `longname-${tag}`, paper, title: fa80("آزمون نام بلند الگوی "), client: fa80("خانم مشتری آزمایشی ") });
  jobs.push({ ...all(plain), name: "latinname-A4", paper: "A4", title: fa80("Pattern Test 12345 "), client: fa80("Client Name XYZ 9876 ") });
  jobs.push({ ...all(plain), name: "latinname-c148x210", paper: [148, 210], title: fa80("Pattern Test 12345 "), client: fa80("Client Name XYZ 9876 ") });
  for (const [tag, paper] of [["A4", "A4"], ["c148x210", [148, 210]]]) jobs.push({ ...big, name: `big-${tag}`, paper, title: fa80("الگوی بزرگ آزمون "), client: fa80("مشتری ") });
  for (const [tag, paper] of [["A4", "A4"], ["c148x210", [148, 210]]]) jobs.push({ ...all(seam), name: `seam-${tag}`, paper });
  jobs.push({ ...all(plain), name: "empty-layers-A4", paper: "A4", layers: [] });
  jobs.push({ ...all(plain), name: "shirt-only-A4", paper: "A4", layers: ["shirt"] });
  jobs.push({ ...all(plain), name: "waist-only-A4", paper: "A4", layers: ["waist"] });
  return jobs;
}

// ————————————— اجرا —————————————
const results = {};
for (const [label, src] of [["final", path.resolve(root, "src")], ["base", baseSrc]]) {
  if (only !== "all" && only !== label) continue;
  if (!fs.existsSync(path.join(src, "core/draft.ts"))) {
    console.log(`[${label}] src not found (${src}); skipped`);
    continue;
  }
  const H = await load(label, src);
  const t0 = Date.now();
  const geo = H.geometry(cases);
  const { c, ex } = measureAll(geo);
  // الگوی پیش‌فرض: سنجش مستقل
  const DEF = { ...DEFAULT, seam: { on: true, main: 1.5, curve: 1, hem: 3 } };
  const dg = H.geometry([{ id: -1, kind: "default", ...DEF }]).map((r) => ({ r, f: measure(r, DEF) }));
  c.defaultChestClosedMm = Math.round(dg[0].f.chest * 10 * 1000) / 1000;
  c.defaultBackWidthMm = Math.round(dg[0].f.backW * 10 * 1000) / 1000;
  c.defaultCutBad = dg[1].f.cutBad || 0;
  const defs = H.defaults();
  const dir = path.join(outDir, label);
  const jobs = pdfJobs();
  const pdfs = await H.makePdfs(jobs, dir);
  const R = render ? await renderer() : null;
  if (!R) c.rendererUnavailable = 1;
  for (const meta of pdfs) {
    if (meta.error) {
      c.pdfExportThrew = (c.pdfExportThrew || 0) + 1;
      (ex.pdfExportThrew ??= []).push(`${meta.name}: ${meta.error.slice(0, 80)}`);
      continue;
    }
    const bytes = fs.readFileSync(meta.file);
    try {
      const P = parsePdf(bytes);
      checkPdf(P, meta, c, ex);
      if (R) {
        const n = await R.open(bytes);
        if (n !== meta.pages) c.pdfJsPageMismatch = (c.pdfJsPageMismatch || 0) + 1;
      }
      if (R && /^(default|seam)-A4$/.test(meta.name)) {
        // نقطه‌ها در تصویر واقعی: هر نقطه باید در پیکسل مرکزش رنگ داشته باشد
        let dots = [];
        let page = 0;
        for (let i = 0; i < P.pages.length && !dots.length; i++) {
          page = i + 1;
          const segs = P.pages[i].strokes.flatMap((s) => s.subs.flat()).filter((e) => e.k === "L" && Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) < 1e-6);
          dots = segs.map((e) => e.a);
          if (!dots.length) dots = P.pages[i].fills.filter((f) => f.circle).map((f) => [(f.box[0] + f.box[2]) / 2, (f.box[1] + f.box[3]) / 2]);
        }
        if (dots.length) {
          const px = await R.page(bytes, page, 12);
          for (const d of dots) {
            c.dotsOnPage = (c.dotsOnPage || 0) + 1;
            if (!px(d[0], d[1])) c.dotsInvisible = (c.dotsInvisible || 0) + 1;
          }
        }
      }
      if (R && /^(default|longname|big)-(A4|A3|c148x210)$|^seam-A4$|^default-c5000x2000$/.test(meta.name)) {
        for (const p of [1, meta.summary - 1, meta.summary + 1, meta.pages]) {
          if (p < 1 || p > meta.pages) continue;
          await R.page(bytes, p, 5, path.join(dir, `${meta.name}-p${p}.png`));
          c.pagesRendered = (c.pagesRendered || 0) + 1;
        }
      }
    } catch (e) {
      c.pdfUnreadable = (c.pdfUnreadable || 0) + 1;
      (ex.pdfUnreadable ??= []).push(`${meta.name}: ${String(e.message).slice(0, 80)}`);
    }
  }
  const svgs = H.makeSvgs(jobs.filter((j) => /^(default|empty-layers|shirt-only)-A4$/.test(j.name)), dir);
  for (const s of svgs) {
    c.svgFiles = (c.svgFiles || 0) + 1;
    if (s.error) c.svgThrew = (c.svgThrew || 0) + 1;
    if (s.badNumber) c.svgBadNumber = (c.svgBadNumber || 0) + 1;
    if (s.empty) c.svgEmptyFile = (c.svgEmptyFile || 0) + 1;
  }
  Object.assign(c, H.dialogs());
  const pn = H.parseNums();
  c.parseNumOk = pn.ok;
  const fld = H.fields();
  c.hintBlOk = /کنار گردن/.test(fld.M.find((f) => f.key === "bl").hint) ? 1 : 0;
  c.hintDressOk = /کنار گردن/.test(fld.M.find((f) => f.key === "dress").hint) ? 1 : 0;
  c.hintShirtOk = /کنار گردن/.test(fld.M.find((f) => f.key === "shirt").hint) ? 1 : 0;
  results[label] = { c, ex, defs, ms: Date.now() - t0, fields: fld };
}
fs.rmSync(path.join(here, ".tmp"), { recursive: true, force: true });

const TITLES = [
  ["مجموعه‌های آزمون", ["variants", "threw", "nonFinite", "dartNotClosed", "seamVariants", "seconds"]],
  ["۱) کارور جلو با پنس بسته (خطای بیش از ۰٫۵ میلی‌متر)", ["chestMeasured", "chestFail", "chestFailTipInside", "chestFailOther", "chestMaxErrMm", "chestFail_realistic", "chestFail_broad", "chestFail_extreme", "chestFail_targeted", "chestFailRealisticTipInside"]],
  ["۳) حلقهٔ پشت باریک‌تر از پهنای پشت", ["backNarrow", "backNarrowFixable", "backNarrowTipInside", "backWarned"]],
  ["۲) خط برش با جای دوخت (بدون خودبریدگی و زائده)", ["cutBadExportable", "cutBad", "cutOpen", "cutCross", "cutOverlap", "cutSpikes", "cutFar", "defaultCutBad"]],
  ["خط دور الگو (خط دوخت)", ["outlineCross", "outlineSpike", "outlineBrokenExportable", "outlineBrokenBlocked"]],
  ["۹) کاپ آستین", ["capOk", "capFalseOk", "capMaxErrMm", "capNotOk"]],
  ["۴ و ۵) ردیف قرمز و مسدود شدن خروجی", ["blocked", "blockedHard", "blockedOther", "geomBlocked", "geomBlockedImpossible", "geomBlockedOther", ...Object.keys(results.final?.c ?? {}).filter((k) => k.startsWith("bad_")).sort()]],
  ["۱۱) افت سرشانهٔ جلو بیشتر از طول سرشانه", ["dyfOverSh", "dyfBlocked", "dyfMsgOk", "dybOverSh"]],
  ["۸) بدون لایهٔ قابل چاپ", ["pdfExportThrew", "pdfBadNumber", "pdfUnreadable", "svgThrew", "svgBadNumber", "svgEmptyFile", "emptyLayersBlocks", "emptyLayersMsg", "pieceEmptyBlocks", "pieceEmptyMsg", "gateMissing", "gateBadBlocks", "gateEmptyBlocks", "gatePieceEmptyBlocks", "gateCleanAllows"]],
  ["۴) پنجرهٔ خروجی", ["badBlocksPdf", "badBlocksSvg", "warnAllows", "cleanAllows", "bodyShown", "dialogThrew"]],
  ["۶) نقطه‌ها در PDF", ["dotsZeroLength", "dotsFilled", "dotsOnPage", "dotsInvisible"]],
  ["۷) متن‌ها داخل کادر خودشان", ["textOverlap", "textBoxOutside", "tileNumberOutside"]],
  ["۱۲) مقیاس ۱:۱", ["pdfFiles", "pdfPages", "calibSquares", "calibMaxErrMm", "ruler50", "ruler50MaxErrMm", "ruler50Err", "falseRuler10", "falseRuler1", "pdfJsPageMismatch", "pagesRendered", "rendererUnavailable"]],
  ["۱۳) رفتارهای حفظ‌شده", ["parseNumOk", "mediaBoxMismatch"]],
];
const num = (v) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(4)) : "—");
console.log(`\nآزمون مستقل الگوکش — ${cases.length} مجموعه‌اندازه (seed ${SEED})، هر کدام بدون و با جای دوخت = ${cases.length * 2} الگو برای هر نسخه`);
console.log("ستون «پایه» فقط وقتی پر است که پوشهٔ نسخهٔ پایه کنار final-v2 باشد.\n");
for (const [title, keys] of TITLES) {
  console.log(`■ ${title}`);
  for (const k of keys) {
    const b = results.base?.c[k];
    const f = results.final?.c[k];
    if (b === undefined && f === undefined) continue;
    console.log(`   ${k.padEnd(24)} پایه=${num(b).padStart(11)}   نهایی=${num(f).padStart(11)}`);
  }
}
if (results.final) {
  console.log("\n■ الگوی پیش‌فرض (سانتی‌متر؛ از خروجی خود برنامه)");
  const d = results.final.defs;
  const b = results.base?.defs;
  for (const k of ["D", "AH", "armLenB", "armLenF", "neckLenB", "neckLenF", "chestGap", "theta", "cutY", "hemX"]) console.log(`   ${k.padEnd(12)} پایه=${b ? num(b[k]).padStart(9) : "    —"}   نهایی=${num(d[k]).padStart(9)}`);
  for (const k of ["Sb", "Cb", "S", "S0", "Cf", "BP", "U", "Wp"]) console.log(`   ${k.padEnd(12)} پایه=${b ? b[k].join(", ").padStart(12) : "     —"}   نهایی=${d[k].join(", ").padStart(12)}`);
  console.log(`   کارور بسته (مستقل)   پایه=${num(results.base?.c.defaultChestClosedMm)} mm  نهایی=${num(results.final.c.defaultChestClosedMm)} mm   (هدف ${(DEFAULT.M.chest * 10).toFixed(0)})`);
  console.log(`   پهنای پشت روی حلقه   پایه=${num(results.base?.c.defaultBackWidthMm)} mm  نهایی=${num(results.final.c.defaultBackWidthMm)} mm   (پهنای پشت ${(DEFAULT.M.back * 10).toFixed(0)}، نقطهٔ ۶ = ${((DEFAULT.M.back / 2 + 0.5) * 20).toFixed(0)})`);
  console.log(`   آستین ${JSON.stringify(d.sleeve)}${b ? `  | پایه ${JSON.stringify(b.sleeve)}` : ""}`);
}
if (args.includes("--examples")) {
  console.log("\n■ نمونه‌ها");
  for (const [label, r] of Object.entries(results))
    for (const [k, v] of Object.entries(r.ex)) {
      console.log(`  [${label}] ${k}:`);
      for (const e of v) console.log(`     ${e}`);
    }
}
fs.writeFileSync(path.join(outDir, "audit.json"), JSON.stringify(results, null, 1));
console.log(`\nفایل‌های ساخته‌شده: ${path.relative(process.cwd(), outDir)}`);

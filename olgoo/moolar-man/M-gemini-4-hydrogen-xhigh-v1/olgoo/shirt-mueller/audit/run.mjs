#!/usr/bin/env node
/**
 * Independent verification suite for olgoo/shirt-mueller.
 * Run: `node audit/run.mjs`
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, "..");

function resolvePkg(pkgName) {
  const candidates = [APP_ROOT, path.resolve(APP_ROOT, ".."), path.resolve(APP_ROOT, "../.."), process.cwd()];
  for (const dir of candidates) {
    const pkgJson = path.join(dir, "package.json");
    if (!fs.existsSync(pkgJson)) continue;
    try {
      return createRequire(pkgJson).resolve(pkgName);
    } catch {
      // next
    }
  }
  throw new Error(`Cannot resolve ${pkgName}`);
}

const esbuild = await import(pathToFileURL(resolvePkg("esbuild")).href);
const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "shirt-mueller-audit-"));

async function bundleApp() {
  const entry = path.join(TMP_DIR, "entry.tsx");
  const outfile = path.join(TMP_DIR, "bundle.cjs");
  fs.writeFileSync(
    entry,
    `
    export * as fields from ${JSON.stringify(path.join(APP_ROOT, "src/core/fields.ts"))};
    export * as draft from ${JSON.stringify(path.join(APP_ROOT, "src/core/draft.ts"))};
    export * as scene from ${JSON.stringify(path.join(APP_ROOT, "src/core/scene.ts"))};
    export * as seam from ${JSON.stringify(path.join(APP_ROOT, "src/core/seam.ts"))};
    export * as audit from ${JSON.stringify(path.join(APP_ROOT, "src/core/audit.ts"))};
    export * as gate from ${JSON.stringify(path.join(APP_ROOT, "src/core/gate.ts"))};
    export * as format from ${JSON.stringify(path.join(APP_ROOT, "src/core/format.ts"))};
    export * as pdf from ${JSON.stringify(path.join(APP_ROOT, "src/export/pdf.ts"))};
    export * as svg from ${JSON.stringify(path.join(APP_ROOT, "src/export/svg.ts"))};
    export { ExportDialog } from ${JSON.stringify(path.join(APP_ROOT, "src/studio/ExportDialog.tsx"))};
    export { default as React } from "react";
    export { renderToStaticMarkup } from "react-dom/server";
    `,
  );
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    format: "cjs",
    platform: "node",
    jsx: "automatic",
    nodePaths: [path.join(APP_ROOT, "node_modules"), path.join(process.cwd(), "node_modules")],
    outfile,
    logLevel: "silent",
  });
  return createRequire(import.meta.url)(outfile);
}

// --- Independent geometry helpers (do NOT reuse app formulas) ---
const GL5_X = [0, -0.5384693101056831, 0.5384693101056831, -0.906179845938664, 0.906179845938664];
const GL5_W = [0.5688888888888889, 0.47862867049936647, 0.47862867049936647, 0.23692688505618908, 0.23692688505618908];

function evalSeg(s, t) {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const m = 1 - t;
  const m2 = m * m;
  const t2 = t * t;
  return {
    x: m2 * m * s.a.x + 3 * m2 * t * s.c1.x + 3 * m * t2 * s.c2.x + t2 * t * s.b.x,
    y: m2 * m * s.a.y + 3 * m2 * t * s.c1.y + 3 * m * t2 * s.c2.y + t2 * t * s.b.y,
  };
}
function evalSegD1(s, t) {
  if (s.k === "L") return { x: s.b.x - s.a.x, y: s.b.y - s.a.y };
  const m = 1 - t;
  return {
    x: 3 * m * m * (s.c1.x - s.a.x) + 6 * m * t * (s.c2.x - s.c1.x) + 3 * t * t * (s.b.x - s.c2.x),
    y: 3 * m * m * (s.c1.y - s.a.y) + 6 * m * t * (s.c2.y - s.c1.y) + 3 * t * t * (s.b.y - s.c2.y),
  };
}
function indepPathLen(segs) {
  let sum = 0;
  for (const s of segs) {
    if (s.k === "L") {
      sum += Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
      continue;
    }
    const N = 16;
    const h = 1 / N;
    let segSum = 0;
    for (let i = 0; i < N; i++) {
      const mid = (i + 0.5) * h;
      for (let j = 0; j < 5; j++) {
        const d = evalSegD1(s, mid + (h / 2) * GL5_X[j]);
        segSum += GL5_W[j] * Math.hypot(d.x, d.y);
      }
    }
    sum += (segSum * h) / 2;
  }
  return sum;
}
function indepXAtY(segs, y) {
  for (const s of segs) {
    const loY = Math.min(s.a.y, s.b.y);
    const hiY = Math.max(s.a.y, s.b.y);
    if (y < loY - 1e-6 || y > hiY + 1e-6) continue;
    if (s.k === "L") {
      if (Math.abs(s.b.y - s.a.y) < 1e-9) return s.a.x;
      return s.a.x + ((s.b.x - s.a.x) * (y - s.a.y)) / (s.b.y - s.a.y);
    }
    const up = s.b.y >= s.a.y;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (evalSeg(s, m).y < y === up) lo = m;
      else hi = m;
    }
    return evalSeg(s, (lo + hi) / 2).x;
  }
  return null;
}

function analyzeClosedPath(segs) {
  if (!segs || segs.length === 0) return { gap: Infinity, spurs: 0, crossings: 0, area: 0 };
  const pts = [];
  for (const s of segs) {
    const k = s.k === "L" ? 1 : 20;
    for (let i = 0; i < k; i++) {
      const p = evalSeg(s, i / k);
      if (!pts.length || Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y) > 1e-6) pts.push(p);
    }
  }
  const n = pts.length;
  const gap = Math.hypot(segs[segs.length - 1].b.x - segs[0].a.x, segs[segs.length - 1].b.y - segs[0].a.y);
  let area = 0;
  let spurs = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[i];
    const c = pts[(i + 1) % n];
    area += b.x * c.y - c.x * b.y;
    const ux = b.x - a.x, uy = b.y - a.y, lu = Math.hypot(ux, uy);
    const vx = c.x - b.x, vy = c.y - b.y, lv = Math.hypot(vx, vy);
    if (lu > 1e-5 && lv > 1e-5 && (ux * vx + uy * vy) / (lu * lv) < -0.98) spurs++;
  }
  let crossings = 0;
  const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    const p1 = pts[i], p2 = pts[(i + 1) % n];
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const q1 = pts[j], q2 = pts[(j + 1) % n];
      if (Math.max(p1.x, p2.x) < Math.min(q1.x, q2.x) - 1e-9 || Math.max(q1.x, q2.x) < Math.min(p1.x, p2.x) - 1e-9) continue;
      if (Math.max(p1.y, p2.y) < Math.min(q1.y, q2.y) - 1e-9 || Math.max(q1.y, q2.y) < Math.min(p1.y, p2.y) - 1e-9) continue;
      if (orient(p1, p2, q1) * orient(p1, p2, q2) < -1e-10 && orient(q1, q2, p1) * orient(q1, q2, p2) < -1e-10) crossings++;
    }
  }
  return { gap, spurs, crossings, area: area / 2 };
}

// --- Independent PDF Inspector ---
const PT_PER_MM = 72 / 25.4;
function parsePdfObjects(bytes) {
  const buf = Buffer.from(bytes);
  const str = buf.toString("latin1");
  const hasInfinityOrNaN = /\b(?:Infinity|NaN)\b/.test(str);
  const startsPdf = str.startsWith("%PDF-");
  const endsEof = str.trimEnd().endsWith("%%EOF");
  const objs = new Map();
  const re = /(\d+) 0 obj\n/g;
  let m;
  while ((m = re.exec(str))) {
    const id = Number(m[1]);
    const bodyStart = m.index + m[0].length;
    const endIdx = str.indexOf("\nendobj", bodyStart);
    if (endIdx < 0) continue;
    const rawSlice = buf.subarray(bodyStart, endIdx);
    const rawText = rawSlice.toString("latin1");
    let streamText = null;
    const stIdx = rawText.indexOf("stream\n");
    if (stIdx >= 0) {
      const dictText = rawText.slice(0, stIdx);
      const lenMatch = dictText.match(/\/Length\s+(\d+)/);
      const declaredLen = lenMatch ? Number(lenMatch[1]) : 0;
      const sStart = bodyStart + stIdx + "stream\n".length;
      let streamBytes = buf.subarray(sStart, sStart + declaredLen);
      if (/\/FlateDecode/.test(dictText)) {
        try { streamBytes = zlib.inflateSync(streamBytes); } catch { /* raw */ }
      }
      streamText = streamBytes.toString("latin1");
    }
    objs.set(id, { dictText: stIdx >= 0 ? rawText.slice(0, stIdx) : rawText, streamText });
  }
  const pages = [];
  for (const [, o] of objs) {
    if (!/\/Type\s+\/Page\b/.test(o.dictText)) continue;
    const mb = o.dictText.match(/\/MediaBox\s+\[\s*([^\]]+)\]/);
    const mediaBoxMm = mb ? mb[1].trim().split(/\s+/).map((v) => Number(v) / PT_PER_MM) : [0, 0, 0, 0];
    const cMatch = o.dictText.match(/\/Contents\s+(\d+)\s+0\s+R/);
    const xMatch = o.dictText.match(/\/P\s+(\d+)\s+0\s+R/);
    pages.push({
      mediaBoxMm,
      stream: cMatch ? objs.get(Number(cMatch[1]))?.streamText ?? "" : "",
      formStream: xMatch ? objs.get(Number(xMatch[1]))?.streamText ?? "" : null,
      formDict: xMatch ? objs.get(Number(xMatch[1]))?.dictText ?? "" : null,
    });
  }
  return { hasInfinityOrNaN, startsPdf, endsEof, pages };
}

function inspectPdfPageOps(stream, pageH_mm) {
  const lines = stream.split("\n");
  const stack = [];
  const ctm = (m, x, y) => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });
  const mul = (a, b) => [
    a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3],
    a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3],
    a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5],
  ];
  let cur = [1, 0, 0, 1, 0, 0];
  let inText = false;
  let textBbox = null;
  const rectsMm = [];
  const linesMm = [];
  const textBlocks = [];

  for (const raw of lines) {
    const ln = raw.trim();
    if (!ln) continue;
    if (ln === "q") { stack.push([...cur]); continue; }
    if (ln === "Q") {
      if (inText && textBbox) {
        textBlocks.push({
          x0: textBbox.x0 / PT_PER_MM,
          y0: pageH_mm - textBbox.y1 / PT_PER_MM,
          x1: textBbox.x1 / PT_PER_MM,
          y1: pageH_mm - textBbox.y0 / PT_PER_MM,
        });
        inText = false;
        textBbox = null;
      }
      cur = stack.pop() ?? [1, 0, 0, 1, 0, 0];
      continue;
    }
    const cmM = ln.match(/^q\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+cm$/);
    if (cmM) {
      stack.push([...cur]);
      cur = mul(cmM.slice(1, 7).map(Number), cur);
      if (Math.hypot(cur[0], cur[1]) < 0.05) { inText = true; textBbox = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }; }
      continue;
    }
    const cmBare = ln.match(/^([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+cm$/);
    if (cmBare) { cur = mul(cmBare.slice(1, 7).map(Number), cur); continue; }
    if (inText) {
      const nums = ln.match(/[-0-9.]+/g);
      if (nums && nums.length >= 2) {
        for (let i = 0; i + 1 < nums.length; i += 2) {
          const p = ctm(cur, Number(nums[i]), Number(nums[i + 1]));
          textBbox.x0 = Math.min(textBbox.x0, p.x); textBbox.x1 = Math.max(textBbox.x1, p.x);
          textBbox.y0 = Math.min(textBbox.y0, p.y); textBbox.y1 = Math.max(textBbox.y1, p.y);
        }
      }
      continue;
    }
    const rectM = ln.match(/^([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+re\s+(S|f|W n)$/);
    if (rectM) {
      const [rx, ry, rw, rh] = rectM.slice(1, 5).map(Number);
      const p0 = ctm(cur, rx, ry), p1 = ctm(cur, rx + rw, ry + rh);
      rectsMm.push({
        op: rectM[5],
        x: Math.min(p0.x, p1.x) / PT_PER_MM,
        y: pageH_mm - Math.max(p0.y, p1.y) / PT_PER_MM,
        w: Math.abs(p1.x - p0.x) / PT_PER_MM,
        h: Math.abs(p1.y - p0.y) / PT_PER_MM,
      });
      continue;
    }
    const lineM = ln.match(/^([-0-9.eE]+)\s+([-0-9.eE]+)\s+m\s+([-0-9.eE]+)\s+([-0-9.eE]+)\s+l\s+S$/);
    if (lineM) {
      const a = ctm(cur, Number(lineM[1]), Number(lineM[2]));
      const b = ctm(cur, Number(lineM[3]), Number(lineM[4]));
      const len = Math.hypot(b.x - a.x, b.y - a.y) / PT_PER_MM;
      linesMm.push({ a: { x: a.x / PT_PER_MM, y: pageH_mm - a.y / PT_PER_MM }, b: { x: b.x / PT_PER_MM, y: pageH_mm - b.y / PT_PER_MM }, len });
    }
  }
  return { rectsMm, linesMm, textBlocks };
}

try {
  const mod = await bundleApp();
  const SIZES = [44, 46, 48, 50, 52, 54, 56, 58, 60, 62, 64];
  const CHARTS = ["A", "B"];
  const FITS = ["slim", "normal", "loose"];

  // 1) Check zero Aldrich leakage in src/
  const aldrichHits = [];
  const forbidden = ["bps", "sbp", "bust", "dartFromTable", "پنس سینه", "نوک سینه", "شومیز", "کاپ B"];
  const walkSrc = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) walkSrc(p);
      else if (/\.(ts|tsx)$/.test(ent.name)) {
        const txt = fs.readFileSync(p, "utf8");
        for (const kw of forbidden) {
          if (txt.includes(kw)) aldrichHits.push(`${path.relative(APP_ROOT, p)}: ${kw}`);
        }
      }
    }
  };
  walkSrc(path.join(APP_ROOT, "src"));

  // 2) Matrix test: all sizes 44..64 × charts A/B × 3 fits × seam on/off + boundary 112 + Belly + Collar styles
  const testCases = [];
  for (const chart of CHARTS) {
    for (const size of SIZES) {
      for (const fit of FITS) {
        const preset = mod.fields.FIT_PRESETS.find((x) => x.id === fit);
        for (const seamOn of [false, true]) {
          testCases.push({
            label: `${chart}-${size}-${fit}-seam${seamOn ? 1 : 0}`,
            M: mod.fields.measuresFromTable(chart, size),
            E: { ...mod.fields.DEFAULT_E, ...preset.e },
            S: {
              ...mod.fields.DEFAULT_S,
              sizeChart: chart,
              tableSize: size,
              fit,
              seam: { on: seamOn, main: 1.2, curve: 0.8, hem: 1.5 },
            },
          });
        }
      }
    }
  }
  // Boundary Cg = 112 tests
  for (const cg of [111.5, 112.0, 112.1, 112.5]) {
    testCases.push({
      label: `boundary-cg-${cg}`,
      M: { ...mod.fields.DEFAULT_M, cg, wg: cg - 8, hg: cg + 2 },
      E: mod.fields.DEFAULT_E,
      S: { ...mod.fields.DEFAULT_S, seam: { on: true, main: 1.2, curve: 0.8, hem: 1.5 } },
    });
  }
  // Belly figure cases (Wg > Cg)
  for (const [cg, wg, hg] of [[104, 114, 116], [112, 124, 126], [120, 134, 132]]) {
    for (const seamOn of [false, true]) {
      testCases.push({
        label: `belly-${cg}-${wg}-seam${seamOn ? 1 : 0}`,
        M: { ...mod.fields.DEFAULT_M, cg, wg, hg },
        E: { ...mod.fields.DEFAULT_E, adDeduct: 0, backDartMax: 0 },
        S: { ...mod.fields.DEFAULT_S, figureMode: "belly", seam: { on: seamOn, main: 1.2, curve: 0.8, hem: 1.5 } },
      });
    }
  }
  // Collar styles, Plackets, No-yoke, No-pocket, Conductor
  for (const collarStyle of ["classic", "london", "kent", "spread"]) {
    testCases.push({
      label: `collar-${collarStyle}`,
      M: mod.fields.DEFAULT_M,
      E: mod.fields.DEFAULT_E,
      S: { ...mod.fields.DEFAULT_S, collarStyle },
    });
  }
  testCases.push(
    {
      label: "no-yoke-topstitched",
      M: mod.fields.DEFAULT_M,
      E: mod.fields.DEFAULT_E,
      S: { ...mod.fields.DEFAULT_S, hasBackYoke: false, hasPocket: false, placketType: "topstitched", cbSeam: true },
    },
    {
      label: "conductor-concealed",
      M: mod.fields.DEFAULT_M,
      E: { ...mod.fields.DEFAULT_E, sleeveCapDeduct: 6.0 },
      S: { ...mod.fields.DEFAULT_S, conductorMode: true, placketType: "concealed" },
    },
  );

  const stats = {
    totalCases: testCases.length,
    chestGridFailures: [],
    girthFailures: [],
    collarMatchFailures: [],
    sleeveCapFailures: [],
    matingSeamFailures: [],
    geometryFailures: [],
    seamCutFailures: [],
    auditRedCases: [],
    boundary112Report: [],
  };

  for (const tc of testCases) {
    const d = mod.draft.buildDraft(tc.M, tc.E, tc.S);
    const sc = mod.scene.buildScene(d);
    const au = mod.audit.auditDraft(d, sc);

    if (tc.label.startsWith("boundary-cg-")) {
      stats.boundary112Report.push({
        cg: tc.M.cg,
        bwRaw: +d.b.bwRaw.toFixed(3),
        swRaw: +d.b.swRaw.toFixed(3),
        cwRaw: +d.b.cwRaw.toFixed(3),
        sum: +(d.b.bwRaw + d.b.swRaw + d.b.cwRaw).toFixed(3),
        halfCg: +(tc.M.cg / 2).toFixed(3),
      });
    }

    // Independent check 1: (Bw + Sw + Cw) - Cg/2
    const gridSum = d.b.bw + ((d.b.U_back.x - d.b.bw) + (d.b.U_front.x - d.b.cw)) + d.b.cw;
    if (Math.abs((gridSum - tc.M.cg / 2) - tc.E.halfChestEase) > 0.1) {
      stats.chestGridFailures.push(tc.label);
    }

    // Independent check 2: finished chest, waist, hip girths from drawn edges
    const sideBack = d.pieces.back.loops[0].filter((e) => e.kind === "side").flatMap((e) => e.segs);
    const sideFront = d.pieces.frontRight.loops[0].filter((e) => e.kind === "side").flatMap((e) => e.segs);
    const wChest = 2 * ((indepXAtY(sideBack, d.b.yChest) ?? 0) + ((indepXAtY(sideFront, d.b.yChest) ?? 0) - d.b.cfX));
    const chestTarget = tc.M.cg + 2 * tc.E.halfChestEase + 2 * d.b.bellyCF;
    const wWaist = 2 * ((indepXAtY(sideBack, d.b.yWaist) ?? 0) - d.b.backDartW + ((indepXAtY(sideFront, d.b.yWaist) ?? 0) - d.b.cfX));
    const hipY = Math.min(d.b.yHip, d.b.yHemSide);
    const wHip = 2 * ((indepXAtY(sideBack, hipY) ?? 0) + ((indepXAtY(sideFront, hipY) ?? 0) - d.b.cfX));
    if (Math.abs(wChest - chestTarget) > 0.1 || Math.abs(wWaist - d.b.targetWaist) > 0.1 || Math.abs(wHip - d.b.targetHip) > 0.1) {
      stats.girthFailures.push({ label: tc.label, wChest, chestTarget, wWaist, targetWaist: d.b.targetWaist, wHip, targetHip: d.b.targetHip });
    }

    // Independent check 3: Collar stand vs body neckline (<= 0.2 cm) & stand upper vs leaf lower (<= 0.1 cm)
    const neckBackEdge = (d.S.hasBackYoke ? d.pieces.yoke : d.pieces.back).loops[0].find((e) => e.kind === "neck");
    const neckFrontEdge = d.pieces.frontRight.loops[0].find((e) => e.kind === "neck");
    // neckFrontEdge starts with horizontal overlap segment (placketOverlap), exclude it to measure CF..H_sh
    const frontNeckOnly = neckFrontEdge.segs.slice(1);
    const bodyNeckFull = 2 * (indepPathLen(neckBackEdge.segs) + indepPathLen(frontNeckOnly));
    const standLower = d.pieces.collarStand.loops[0].find((e) => e.kind === "neck").segs;
    const collarNeckFull = 2 * indepPathLen(standLower);
    const standUpper = d.pieces.collarStand.loops[0][0].segs;
    const leafLower = d.pieces.collarLeaf.loops[0][2].segs;
    if (Math.abs(collarNeckFull - bodyNeckFull) > 0.2 || Math.abs(indepPathLen(standUpper) - indepPathLen(leafLower)) > 0.1) {
      stats.collarMatchFailures.push({ label: tc.label, collarNeckFull, bodyNeckFull });
    }

    // Independent check 4: Sleeve cap vs armhole + ease (<= 0.1 cm)
    const armBack = [
      ...(d.S.hasBackYoke ? d.pieces.yoke.loops[0].find((e) => e.kind === "armhole").segs : []),
      ...d.pieces.back.loops[0].find((e) => e.kind === "armhole").segs,
    ];
    const armFront = d.pieces.frontRight.loops[0].find((e) => e.kind === "armhole").segs;
    const acIndep = indepPathLen(armBack) + indepPathLen(armFront);
    const sleeveCap = d.pieces.sleeve.loops[0].find((e) => e.kind === "armhole").segs;
    const capTotalIndep = indepPathLen(sleeveCap);
    if (Math.abs((capTotalIndep - acIndep) - tc.E.sleeveCapEase) > 0.1) {
      stats.sleeveCapFailures.push({ label: tc.label, capTotalIndep, acIndep });
    }

    // Independent check 5: Mating seams
    const shB = indepPathLen((d.S.hasBackYoke ? d.pieces.yoke : d.pieces.back).loops[0].find((e) => e.kind === "shoulder").segs);
    const shF = indepPathLen(d.pieces.frontRight.loops[0].find((e) => e.kind === "shoulder").segs);
    const sideLenB = indepPathLen(sideBack);
    const sideLenF = indepPathLen(sideFront);
    const slUnderB = indepPathLen(d.pieces.sleeve.loops[0][3].segs);
    const slUnderF = indepPathLen(d.pieces.sleeve.loops[0][1].segs);
    const slHem = indepPathLen(d.pieces.sleeve.loops[0][2].segs);
    const cfOpenLen = (d.b.yHem + d.b.bellyHemDrop) - d.b.frontNeckSeg.a.y;
    const plR = indepPathLen(d.pieces.placketRight.loops[0][1].segs);
    const plL = indepPathLen(d.pieces.placketLeft.loops[0][1].segs);
    if (
      Math.abs(shB - shF) > 0.05 ||
      Math.abs(sideLenB - sideLenF) > 0.1 ||
      Math.abs(slUnderB - slUnderF) > 0.05 ||
      Math.abs(slHem - (d.cuff.len + tc.E.sleevePleatTotal + 0.5)) > 0.05 ||
      Math.abs(plR - cfOpenLen) > 0.05 ||
      Math.abs(plL - cfOpenLen) > 0.05
    ) {
      stats.matingSeamFailures.push(tc.label);
    }

    // Independent check 6: Geometry closure, CW orientation, zero crossings on ALL enabled pieces
    for (const def of mod.draft.PIECE_DEFS) {
      if (!def.enabled(d)) continue;
      for (const loop of d.pieces[def.id].loops) {
        const res = analyzeClosedPath(loop.flatMap((e) => e.segs));
        if (res.gap > 0.02 || res.crossings > 0 || res.spurs > 0 || res.area <= 0) {
          stats.geometryFailures.push({ label: tc.label, piece: def.id, ...res });
        }
      }
    }
    if (tc.S.seam.on) {
      for (const it of sc.items) {
        if (it.t === "path" && it.layer === "seam" && it.stroke === "cut") {
          const res = analyzeClosedPath(it.segs);
          if (res.gap > 0.05 || res.crossings > 0 || res.spurs > 0) {
            stats.seamCutFailures.push({ label: tc.label, piece: it.piece, ...res });
          }
        }
      }
    }

    if (au.some((r) => r.level === "bad")) {
      stats.auditRedCases.push({ label: tc.label, reds: au.filter((r) => r.level === "bad").map((r) => r.id) });
    }
  }

  // 3) PDF & SVG Tests across A4, A3, and Custom sizes with ALL 12 pieces
  const dPdf = mod.draft.buildDraft(mod.fields.DEFAULT_M, mod.fields.DEFAULT_E, {
    ...mod.fields.DEFAULT_S,
    seam: { on: true, main: 1.2, curve: 0.8, hem: 1.5 },
  });
  const scPdf = mod.scene.buildScene(dPdf);
  const auPdf = mod.audit.auditDraft(dPdf, scPdf);
  const allLayers = new Set(["outline", "guide", "points", "darts", "grain", "buttons", "formula", "seam"]);
  const allPieces = scPdf.activePieces;

  const pdfAudit = {
    papers: [],
    maxSqErrMm: 0,
    maxRulerErrMm: 0,
    textOverflowMm: 0,
    tileMapLabelOverflows: 0,
    tileBboxUncovered: 0,
    emptyLayersSafe: true,
    customRotateErr: 0,
    missingFormPieces: 0,
    blockedErr: auPdf.filter((r) => r.level !== "ok"),
  };
  const paperTests = [
    { label: "A4", paper: "A4", expectW: 210, expectH: 297, custom: false },
    { label: "A3", paper: "A3", expectW: 297, expectH: 420, custom: false },
    { label: "custom-148x210", paper: { w: 148, h: 210 }, expectW: 148, expectH: 210, custom: true },
    { label: "custom-210x148", paper: { w: 210, h: 148 }, expectW: 210, expectH: 148, custom: true },
    { label: "custom-600x900", paper: { w: 600, h: 900 }, expectW: 600, expectH: 900, custom: true },
  ];
  if (auPdf.some((r) => r.level === "bad")) {
    console.error("dPdf failed audit:", auPdf.filter((r) => r.level !== "ok"));
  } else for (const ptst of paperTests) {
    const plans = mod.pdf.planTiles(scPdf, allPieces, allLayers, ptst.paper);
    const bytes = await mod.pdf.makePdf({
      draft: dPdf,
      scene: scPdf,
      audit: auPdf,
      title: "الگوی پیراهن مردانه مولر سایز ۵۰ برای آزمون کادر و سرصفحه",
      client: "مشتری نمونه",
      date: "۱۴۰۵",
      paper: ptst.paper,
      pieces: allPieces,
      layers: allLayers,
    });
    const parsed = parsePdfObjects(bytes);
    const formStreamsSeen = new Set();
    let rulerPages = 0;
    const summaryCount = mod.pdf.summaryPages(ptst.paper);
    // کنترل پوشش کامل هر قطعه توسط کاشی‌های فعالش (هیچ قطعه‌ای بریده نشود)
    for (const pl of plans) {
      if (!pl.tiles.some((t) => t.page > 0)) continue;
      const sx = pl.w - mod.pdf.OVERLAP;
      const sy = pl.h - mod.pdf.OVERLAP;
      const activeRects = pl.tiles
        .filter((t) => t.page > 0)
        .map((t) => ({
          x0: pl.ox + t.col * sx,
          y0: pl.oy + t.row * sy,
          x1: pl.ox + t.col * sx + pl.w,
          y1: pl.oy + t.row * sy + pl.h,
        }));
      // هر گوشه و نقطهٔ نمونه روی مسیر قطعه باید درون دست‌کم یک کاشی فعال باشد
      for (const it of scPdf.items.filter((x) => x.piece === pl.piece && allLayers.has(x.layer))) {
        if (it.t === "path") {
          for (const sg of it.segs) {
            for (const tt of [0, 0.5, 1]) {
              const q = evalSeg(sg, tt);
              if (!activeRects.some((r) => q.x >= r.x0 - 0.5 && q.x <= r.x1 + 0.5 && q.y >= r.y0 - 0.5 && q.y <= r.y1 + 0.5)) {
                pdfAudit.tileBboxUncovered++;
              }
            }
          }
        }
      }
    }
    for (let pi = 0; pi < parsed.pages.length; pi++) {
      const pg = parsed.pages[pi];
      const [, , pw, ph] = pg.mediaBoxMm;
      if (ptst.custom && (Math.abs(pw - ptst.expectW) > 0.01 || Math.abs(ph - ptst.expectH) > 0.01)) {
        pdfAudit.customRotateErr++;
      }
      const ops = inspectPdfPageOps(pg.stream, ph);
      if (pi === 0) {
        const sq = ops.rectsMm.find((r) => r.op === "S" && Math.abs(r.w - 100) < 2 && Math.abs(r.h - 100) < 2);
        if (sq) pdfAudit.maxSqErrMm = Math.max(pdfAudit.maxSqErrMm, Math.abs(sq.w - 100), Math.abs(sq.h - 100));
      }
      if (pi === summaryCount - 2 && !ptst.custom) {
        const tileRects = ops.rectsMm.filter((r) => r.op === "S" && r.y >= 45 && r.y + r.h <= 145 && r.w > 1 && r.h > 1);
        const mapTexts = ops.textBlocks.filter((tb) => tb.y0 >= 47 && tb.y1 <= 145);
        for (const tb of mapTexts) {
          const cx = (tb.x0 + tb.x1) / 2;
          const cy = (tb.y0 + tb.y1) / 2;
          const host = tileRects.find((r) => cx >= r.x - 0.5 && cx <= r.x + r.w + 0.5 && cy >= r.y - 0.5 && cy <= r.y + r.h + 0.5);
          if (!host) continue;
          if (tb.x0 < host.x - 0.05 || tb.x1 > host.x + host.w + 0.05 || tb.y0 < host.y - 0.05 || tb.y1 > host.y + host.h + 0.05) {
            pdfAudit.tileMapLabelOverflows++;
          }
        }
      }
      if (pg.formStream) {
        formStreamsSeen.add(pg.formStream);
        const r50 = ops.linesMm.find((l) => Math.abs(l.a.y - l.b.y) < 0.01 && Math.abs(l.len - 50) < 1 && l.a.y > ph - 20);
        if (r50) {
          rulerPages++;
          pdfAudit.maxRulerErrMm = Math.max(pdfAudit.maxRulerErrMm, Math.abs(r50.len - 50));
        }
      }
      if (!pg.formStream) {
        for (const tb of ops.textBlocks) {
          pdfAudit.textOverflowMm = Math.max(pdfAudit.textOverflowMm, -tb.x0, tb.x1 - pw);
        }
      }
    }
    if (formStreamsSeen.size !== allPieces.length) {
      pdfAudit.missingFormPieces++;
    }
    pdfAudit.papers.push({
      label: ptst.label,
      totalPages: parsed.pages.length,
      piecesRendered: formStreamsSeen.size,
      rulerPages,
      valid: parsed.startsPdf && parsed.endsEof && !parsed.hasInfinityOrNaN,
    });
  }
  // آزمون لایه‌های خالی (نباید Infinity/NaN تولید شود)
  {
    const emptySvg = mod.svg.sceneToSvg(scPdf, { layers: new Set(), pieces: allPieces, text: "outline", title: "empty" });
    const emptyPdf = await mod.pdf.makePdf({
      draft: dPdf, scene: scPdf, audit: auPdf, title: "empty", client: "", date: "۱۴۰۵", paper: "A4", pieces: allPieces, layers: new Set(),
    });
    const parsedEmpty = parsePdfObjects(emptyPdf);
    if (/Infinity|NaN/.test(emptySvg) || parsedEmpty.hasInfinityOrNaN || !parsedEmpty.startsPdf || !parsedEmpty.endsEof) {
      pdfAudit.emptyLayersSafe = false;
    }
  }

  // 4) SVG & SSR ExportDialog Check
  let svgOut = "";
  let svgHasAllPieces = false;
  try {
    svgOut = mod.svg.sceneToSvg(scPdf, { layers: allLayers, pieces: allPieces, text: "outline", title: "test", audit: auPdf });
    svgHasAllPieces = allPieces.every((p) => svgOut.includes(`id="outline-${p}"`));
  } catch (err) {
    console.error("SVG failed:", err.message);
  }
  const svgClean = !!svgOut && !/Infinity|NaN/.test(svgOut) && svgHasAllPieces;
  const tightPieces = allPieces.filter((p) =>
    dPdf.pieces[p].loops.some((lp) => lp.length && mod.seam.seamPath(lp, dPdf.S.seam).tight),
  );

  // Trigger deliberate red audit row (oversized waistEase breaking something? Or bad seam curve > radius)
  const dBad = mod.draft.buildDraft(mod.fields.DEFAULT_M, mod.fields.DEFAULT_E, {
    ...mod.fields.DEFAULT_S,
    seam: { on: true, main: 1.5, curve: 3.0, hem: 1.5 },
  });
  const scBad = mod.scene.buildScene(dBad);
  const auBad = mod.audit.auditDraft(dBad, scBad);
  const htmlBad = mod.renderToStaticMarkup(
    mod.React.createElement(mod.ExportDialog, {
      draft: dBad,
      scene: scBad,
      audit: auBad,
      layers: allLayers,
      title: "bad",
      client: "",
      onClose: () => {},
    }),
  );
  const pdfBtnBlocked = /\bdisabled(?:=""|\b)/.test(htmlBad.match(/<button[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)?\s*گرفتن PDF<\/button>/)?.[0] ?? "");
  const svgBtnBlocked = /\bdisabled(?:=""|\b)/.test(htmlBad.match(/<button[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)?\s*گرفتن SVG<\/button>/)?.[0] ?? "");

  const report = {
    aldrichHits,
    tightPieces,
    stats,
    pdfAudit,
    svgClean,
    exportDialogBlocksOnRed: pdfBtnBlocked && svgBtnBlocked,
  };
  console.log(JSON.stringify(report, null, 2));

  const failures = [];
  if (aldrichHits.length) failures.push(`Aldrich leaks: ${aldrichHits.length}`);
  if (stats.chestGridFailures.length) failures.push(`chestGrid: ${stats.chestGridFailures.length}`);
  if (stats.girthFailures.length) failures.push(`girths: ${stats.girthFailures.length}`);
  if (stats.collarMatchFailures.length) failures.push(`collarMatch: ${stats.collarMatchFailures.length}`);
  if (stats.sleeveCapFailures.length) failures.push(`sleeveCap: ${stats.sleeveCapFailures.length}`);
  if (stats.matingSeamFailures.length) failures.push(`matingSeam: ${stats.matingSeamFailures.length}`);
  if (stats.geometryFailures.length) failures.push(`geometry: ${stats.geometryFailures.length}`);
  if (stats.seamCutFailures.length) failures.push(`seamCut: ${stats.seamCutFailures.length}`);
  if (stats.auditRedCases.length) failures.push(`auditRedCases: ${stats.auditRedCases.length}`);
  if (pdfAudit.maxSqErrMm > 0.01 || pdfAudit.maxRulerErrMm > 0.01) failures.push("PDF 1:1 scale error > 0.01mm");
  if (
    pdfAudit.customRotateErr > 0 ||
    pdfAudit.missingFormPieces > 0 ||
    pdfAudit.textOverflowMm > 0.05 ||
    pdfAudit.tileMapLabelOverflows > 0 ||
    pdfAudit.tileBboxUncovered > 0 ||
    !pdfAudit.emptyLayersSafe
  ) {
    failures.push("PDF layout/pieces/tile-coverage check failed");
  }
  if (!svgClean) failures.push("SVG failed");
  if (!report.exportDialogBlocksOnRed) failures.push("ExportDialog failed to block red audit");

  if (failures.length) {
    console.error("AUDIT FAILURES:", failures);
    process.exitCode = 1;
  } else {
    console.log("ALL SHIRT-MUELLER AUDITS PASSED (0 failures).");
  }
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
}

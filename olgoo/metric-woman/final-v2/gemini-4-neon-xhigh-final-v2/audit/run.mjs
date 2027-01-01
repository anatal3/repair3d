#!/usr/bin/env node
/**
 * Independent audit suite for olgoo/final-v2.
 * Run with a single command: `node audit/run.mjs`
 *
 * Measures drawn geometry, PDF vector coordinates, SVG output, and React ExportDialog
 * rendering independently without reusing the app's own formulas or audit rows.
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

// Resolve esbuild & react from local or ancestor node_modules so the audit runs cleanly
// even from a deliverable folder without its own node_modules directory.
function resolvePkg(pkgName) {
  const candidates = [
    APP_ROOT,
    path.resolve(APP_ROOT, ".."),
    path.resolve(APP_ROOT, "../.."),
    process.cwd(),
  ];
  for (const dir of candidates) {
    const pkgJson = path.join(dir, "package.json");
    if (!fs.existsSync(pkgJson)) continue;
    try {
      const req = createRequire(pkgJson);
      return req.resolve(pkgName);
    } catch {
      // try next ancestor
    }
  }
  throw new Error(`Could not resolve package "${pkgName}". Install dependencies in project root first.`);
}

const esbuild = await import(pathToFileURL(resolvePkg("esbuild")).href);

function findSiblingRepoDir(relCandidates, envKey) {
  if (envKey && process.env[envKey] && fs.existsSync(process.env[envKey])) {
    return path.resolve(process.env[envKey]);
  }
  const bases = [
    APP_ROOT,
    path.resolve(APP_ROOT, ".."),
    path.resolve(APP_ROOT, "../.."),
    "/tmp/repair3d/olgoo",
  ];
  for (const b of bases) {
    for (const rel of relCandidates) {
      const p = path.resolve(b, rel);
      if (fs.existsSync(path.join(p, "src/core/draft.ts"))) return p;
    }
  }
  return null;
}

const BASE_ROOT = findSiblingRepoDir(
  [
    "base/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print",
    "olgoo/base/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print",
  ],
  "OLGOO_BASE",
);
const FABLE_ROOT = findSiblingRepoDir(
  [
    "final/claude-fable-5.2-xhigh-final",
    "olgoo/final/claude-fable-5.2-xhigh-final",
  ],
  "OLGOO_FABLE",
);

const TMP_DIR = fs.mkdtempSync(path.join(os.tmpdir(), "olgoo-audit-"));

async function bundleVersion(tag, rootDir) {
  const entry = path.join(TMP_DIR, `entry_${tag}.tsx`);
  const outfile = path.join(TMP_DIR, `bundle_${tag}.cjs`);
  fs.writeFileSync(
    entry,
    `
    export * as draft from ${JSON.stringify(path.join(rootDir, "src/core/draft.ts"))};
    export * as audit from ${JSON.stringify(path.join(rootDir, "src/core/audit.ts"))};
    export * as scene from ${JSON.stringify(path.join(rootDir, "src/core/scene.ts"))};
    export * as seam from ${JSON.stringify(path.join(rootDir, "src/core/seam.ts"))};
    export * as fields from ${JSON.stringify(path.join(rootDir, "src/core/fields.ts"))};
    export * as format from ${JSON.stringify(path.join(rootDir, "src/core/format.ts"))};
    export * as pdf from ${JSON.stringify(path.join(rootDir, "src/export/pdf.ts"))};
    export * as svg from ${JSON.stringify(path.join(rootDir, "src/export/svg.ts"))};
    export * as outline from ${JSON.stringify(path.join(rootDir, "src/export/outline.ts"))};
    export { ExportDialog } from ${JSON.stringify(path.join(rootDir, "src/studio/ExportDialog.tsx"))};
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
    nodePaths: [
      path.join(APP_ROOT, "node_modules"),
      path.join(APP_ROOT, "../../node_modules"),
      path.join(process.cwd(), "node_modules"),
    ],
    outfile,
    logLevel: "silent",
  });
  const req = createRequire(import.meta.url);
  return req(outfile);
}

// ============================================================================
// 1. Independent Geometry & Math Measurement Functions (no app formula reuse)
// ============================================================================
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

function rotPt(p, c, ang) {
  const sn = Math.sin(ang);
  const cs = Math.cos(ang);
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  return { x: c.x + dx * cs - dy * sn, y: c.y + dx * sn + dy * cs };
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

/** Independent minimum-x finder on a curve with golden-section refinement around sample minimum */
function indepMinX(segs, mapPt = (p) => p) {
  let bestX = Infinity;
  let bestY = 0;
  const phi = (Math.sqrt(5) - 1) / 2;
  for (const s of segs) {
    const N = s.k === "L" ? 2 : 128;
    let bestI = 0;
    let localMin = Infinity;
    for (let i = 0; i <= N; i++) {
      const q = mapPt(evalSeg(s, i / N));
      if (q.x < localMin) {
        localMin = q.x;
        bestI = i;
      }
    }
    let a = Math.max(0, (bestI - 1) / N);
    let b = Math.min(1, (bestI + 1) / N);
    if (s.k === "C") {
      let c = b - phi * (b - a);
      let d = a + phi * (b - a);
      let fc = mapPt(evalSeg(s, c)).x;
      let fd = mapPt(evalSeg(s, d)).x;
      for (let it = 0; it < 36; it++) {
        if (fc < fd) {
          b = d;
          d = c;
          fd = fc;
          c = b - phi * (b - a);
          fc = mapPt(evalSeg(s, c)).x;
        } else {
          a = c;
          c = d;
          fc = fd;
          d = a + phi * (b - a);
          fd = mapPt(evalSeg(s, d)).x;
        }
      }
    }
    for (const t of [0, 1, (a + b) / 2]) {
      const q = mapPt(evalSeg(s, t));
      if (q.x < bestX) {
        bestX = q.x;
        bestY = q.y;
      }
    }
  }
  return { minX: bestX, minY: bestY };
}

/** Independent closed-path analyzer: checks closure gap, self-intersections, and back-and-forth spurs */
function analyzeClosedPath(segs) {
  if (!segs || segs.length === 0) return { gap: Infinity, spurs: 0, crossings: 0 };
  const pts = [];
  for (const s of segs) {
    const k = s.k === "L" ? 1 : 20;
    for (let i = 0; i < k; i++) {
      const p = evalSeg(s, i / k);
      if (!pts.length || Math.hypot(p.x - pts[pts.length - 1].x, p.y - pts[pts.length - 1].y) > 1e-6) {
        pts.push(p);
      }
    }
  }
  const n = pts.length;
  const gap = Math.hypot(segs[segs.length - 1].b.x - segs[0].a.x, segs[segs.length - 1].b.y - segs[0].a.y);

  // Back-and-forth spurs: consecutive edges reversing by > ~169 degrees (dot < -0.98)
  let spurs = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[(i - 1 + n) % n];
    const b = pts[i];
    const c = pts[(i + 1) % n];
    const ux = b.x - a.x;
    const uy = b.y - a.y;
    const lu = Math.hypot(ux, uy);
    const vx = c.x - b.x;
    const vy = c.y - b.y;
    const lv = Math.hypot(vx, vy);
    if (lu < 1e-5 || lv < 1e-5) continue;
    if ((ux * vx + uy * vy) / (lu * lv) < -0.98) spurs++;
  }

  // Non-adjacent segment crossings
  let crossings = 0;
  const orient = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  for (let i = 0; i < n; i++) {
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const minX1 = Math.min(p1.x, p2.x);
    const maxX1 = Math.max(p1.x, p2.x);
    const minY1 = Math.min(p1.y, p2.y);
    const maxY1 = Math.max(p1.y, p2.y);
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      const q1 = pts[j];
      const q2 = pts[(j + 1) % n];
      if (maxX1 < Math.min(q1.x, q2.x) - 1e-9 || Math.max(q1.x, q2.x) < minX1 - 1e-9) continue;
      if (maxY1 < Math.min(q1.y, q2.y) - 1e-9 || Math.max(q1.y, q2.y) < minY1 - 1e-9) continue;
      const o1 = orient(p1, p2, q1);
      const o2 = orient(p1, p2, q2);
      const o3 = orient(q1, q2, p1);
      const o4 = orient(q1, q2, p2);
      if (o1 * o2 < -1e-10 && o3 * o4 < -1e-10) crossings++;
    }
  }
  return { gap, spurs, crossings };
}

// ============================================================================
// 2. Seeded 1,800-case Dataset Generator (fixed seed = 20260415)
// ============================================================================
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round1 = (v) => Math.round(v * 10) / 10;

function generateDataset() {
  const rnd = makeRng(20260415);
  const u = (lo, hi) => lo + (hi - lo) * rnd();
  const cuts = ["shirt", "dress", "hip", "waist"];
  const cases = [];

  // A) 1,200 realistic anthropometric sets (XS..4XL, varied shapes, with & without seam allowance)
  for (let i = 0; i < 1200; i++) {
    const size = u(0, 1);
    const bust = round1(78 + size * 58 + u(-4, 4));
    const hb = rnd() < 0.35 ? round1(clamp(bust - u(3, 12), 68, bust - 1)) : null;
    const waist = round1(clamp(bust - u(10, 30), 56, 130));
    const hip = round1(clamp(waist + u(12, 42), 82, 165));
    const neck = round1(clamp(33 + size * 12 + u(-2, 2), 30, 50));
    const sh = round1(clamp(11.2 + size * 4.0 + u(-1.2, 1.4), 9.8, 17.5));
    const back = round1(clamp(31 + size * 12 + u(-2, 2), 28, 48));
    const chest = round1(clamp(29 + size * 11 + u(-2, 2), 26, 46));
    const bps = round1(clamp(16.5 + size * 8.5 + u(-1.5, 1.5), 14, Math.min(32, chest - 3)));
    const bl = round1(clamp(38 + size * 7 + u(-3, 3.5), 34, 52));
    const sbp = round1(clamp(23 + size * 10 + u(-2, 2), bl * 0.52, bl - 6));
    const wh = round1(clamp(18 + size * 8 + u(-2, 2), 15, 31));
    const ah = round1(clamp(37 + size * 18 + u(-3, 3.5), 33, 62));
    const arm = round1(clamp(25 + size * 17 + u(-2.5, 2.5), 21, 48));
    const wrist = round1(clamp(14.5 + size * 6 + u(-1.5, 1.5), 12.5, Math.min(25, arm - 4)));
    const shirt = round1(bl + u(6, wh + 14));
    const dress = round1(bl + wh + u(10, 55));
    const sl = round1(u(52, 68));
    const M = { neck, back, chest, bps, ah, sbp, bust, waist, hip, sh, arm, wrist, wh, bl, shirt, sl, dress, hb };
    const E = {
      eb: round1(u(5, 18)),
      ew: round1(u(3, 16)),
      eh: round1(u(5, 16)),
      ed: round1(u(1, 4.5)),
      ea: round1(u(2.5, 9)),
      dw: round1(u(-1.5, 2.5)),
      ec: round1(u(2, 8)),
      cap: round1(u(1, 3.5)),
      nd: round1(u(1.5, 3)),
      fd: round1(u(-0.5, 3)),
      sd: rnd() < 0.15 ? 0 : round1(u(0.5, 2.5)),
      bd: round1(u(-1.5, 2.5)),
    };
    const seamOn = i % 2 === 1;
    const hemChoices = [0, round1(u(0.1, 0.5)), round1(u(1, 4))];
    const S = {
      fitArm: rnd() < 0.3,
      cbSeam: rnd() < 0.4,
      cbMax: round1(u(1, 3)),
      seam: {
        on: seamOn,
        main: round1(u(1, 2)),
        curve: round1(u(0.7, 1.1)),
        hem: hemChoices[Math.floor(rnd() * hemChoices.length)],
      },
      cut: cuts[Math.floor(rnd() * cuts.length)],
    };
    cases.push({ group: "realistic", M, E, S });
  }

  // B) 300 targeted boundary/edge cases (narrow/wide shoulders, dyf > sh, short hems, negative flare, etc.)
  for (let i = 0; i < 300; i++) {
    const mode = i % 6;
    const bust = round1(mode === 0 ? u(135, 178) : u(78, 145));
    const hb = rnd() < 0.3 ? round1(clamp(bust - u(2, 16), 60, bust - 1)) : null;
    const waist = round1(mode === 3 ? clamp(bust + u(-2, 10), 70, 155) : clamp(bust - u(8, 30), 54, 130));
    const hip = round1(mode === 3 ? clamp(waist - u(0, 6), 70, 155) : clamp(waist + u(15, 45), 85, 175));
    const neck = round1(mode === 1 ? u(30, 36) : u(34, 48));
    const sh = round1(mode === 0 ? u(8, 10.2) : mode === 1 ? u(9, 12) : u(11, 16.5));
    const back = round1(mode === 1 ? u(38, 50) : clamp(bust * 0.36 + u(-3, 3), 28, 50));
    const chest = round1(mode === 2 ? u(36, 48) : clamp(bust * 0.34 + u(-3, 3), 26, 48));
    const bps = round1(clamp(chest * 0.58 + u(-2, 2), 14, Math.min(32, chest - 2)));
    const bl = round1(u(36, 52));
    const sbp = round1(clamp(bl * 0.65 + u(-2, 3), bl * 0.52, bl - 6));
    const wh = round1(u(16, 29));
    const ah = round1(mode === 4 ? u(32, 68) : clamp(bust * 0.45 + u(-4, 5), 34, 65));
    const arm = round1(mode === 4 ? u(20, 48) : clamp(bust * 0.33 + u(-3, 4), 22, 48));
    const wrist = round1(clamp(arm * 0.52 + u(-2, 2), 12, Math.min(26, arm - 3)));
    const shirt = round1(mode === 5 ? bl + u(1, wh - 1) : bl + wh + u(-4, 12));
    const dress = round1(bl + wh + u(8, 55));
    const sl = round1(u(48, 68));
    const M = { neck, back, chest, bps, ah, sbp, bust, waist, hip, sh, arm, wrist, wh, bl, shirt, sl, dress, hb };
    const E = {
      eb: round1(u(4, 18)),
      ew: round1(u(2, 18)),
      eh: round1(u(4, 16)),
      ed: round1(mode === 0 ? u(6, 13) : u(0.5, 5)),
      ea: round1(u(2, 10)),
      dw: round1(u(-1.5, 2.5)),
      ec: round1(u(2, 8)),
      cap: round1(u(0.5, 4)),
      nd: round1(u(1.5, 3)),
      fd: round1(u(-0.5, 3)),
      sd: mode === 0 ? 0 : round1(u(0, 2.5)),
      bd: round1(mode === 2 ? u(1, 5) : u(-1.5, 2.5)),
    };
    const S = {
      fitArm: mode !== 0 && rnd() < 0.35,
      cbSeam: rnd() < 0.5,
      cbMax: round1(u(1, 3.5)),
      seam: {
        on: i % 2 === 0 || mode === 5,
        main: round1(u(1, 2.2)),
        curve: round1(u(0.6, 1.2)),
        hem: mode === 5 ? round1(u(0.1, 0.7)) : round1(u(0, 4.5)),
      },
      cut: mode === 5 ? "shirt" : cuts[Math.floor(rnd() * cuts.length)],
    };
    cases.push({ group: "boundary", M, E, S });
  }

  // C) 300 fully extreme / adversarial sets across full field bounds
  for (let i = 0; i < 300; i++) {
    const bust = round1(u(62, 178));
    const hb = rnd() < 0.4 ? round1(clamp(bust - u(-2, 22), 58, 170)) : null;
    const waist = round1(u(48, 170));
    const hip = round1(u(65, 195));
    const neck = round1(u(29, 58));
    const back = round1(u(25, 58));
    const chest = round1(u(23, 56));
    const bps = round1(u(12, 34));
    const sh = round1(u(8, 19.5));
    const bl = round1(u(31, 59));
    const sbp = round1(u(19, 46));
    const wh = round1(u(12, 35));
    const ah = round1(u(30, 76));
    const arm = round1(u(19, 62));
    const wrist = round1(u(12, 30));
    const shirt = round1(u(42, 140));
    const dress = round1(u(42, 155));
    const sl = round1(u(22, 78));
    const M = { neck, back, chest, bps, ah, sbp, bust, waist, hip, sh, arm, wrist, wh, bl, shirt, sl, dress, hb };
    const E = {
      eb: round1(u(0, 30)),
      ew: round1(u(0, 40)),
      eh: round1(u(0, 35)),
      ed: round1(u(-2, 12)),
      ea: round1(u(0, 18)),
      dw: round1(u(-3, 5)),
      ec: round1(u(0, 15)),
      cap: round1(u(0, 5)),
      nd: round1(u(0.5, 5)),
      fd: round1(u(-1.5, 8)),
      sd: round1(u(0, 3)),
      bd: round1(u(-3, 6)),
    };
    const S = {
      fitArm: rnd() < 0.35,
      cbSeam: rnd() < 0.45,
      cbMax: round1(u(0, 4)),
      seam: {
        on: i % 2 === 1,
        main: round1(u(0.5, 2.5)),
        curve: round1(u(0.5, 1.8)),
        hem: round1(u(0, 5)),
      },
      cut: cuts[Math.floor(rnd() * cuts.length)],
    };
    cases.push({ group: "extreme", M, E, S });
  }
  return cases;
}

// ============================================================================
// 3. Independent PDF Stream & Coordinate Inspector
// ============================================================================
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
      const dataStart = stIdx + 7;
      const dataLen = lenMatch ? Number(lenMatch[1]) : rawText.indexOf("\nendstream", dataStart) - dataStart;
      const streamBuf = rawSlice.subarray(dataStart, dataStart + dataLen);
      if (/\/FlateDecode/.test(dictText)) {
        streamText = zlib.inflateSync(streamBuf).toString("latin1");
      } else {
        streamText = streamBuf.toString("latin1");
      }
    }
    objs.set(id, { id, rawText, streamText });
  }

  // Extract pages in order from /Type /Pages /Kids [...]
  const pages = [];
  for (const obj of objs.values()) {
    if (/\/Type\s*\/Pages\b/.test(obj.rawText)) {
      const kidsM = obj.rawText.match(/\/Kids\s*\[([^\]]+)\]/);
      if (kidsM) {
        for (const km of kidsM[1].matchAll(/(\d+)\s+0\s+R/g)) {
          const pid = Number(km[1]);
          const po = objs.get(pid);
          if (!po) continue;
          const mb = po.rawText.match(/\/MediaBox\s*\[\s*([^\]]+)\]/);
          const mediaBoxPt = mb ? mb[1].trim().split(/\s+/).map(Number) : null;
          const contM = po.rawText.match(/\/Contents\s+(\d+)\s+0\s+R/);
          const xobjM = po.rawText.match(/\/P\s+(\d+)\s+0\s+R/);
          const formObj = xobjM ? objs.get(Number(xobjM[1])) : null;
          const formBBoxM = formObj ? formObj.rawText.match(/\/BBox\s*\[\s*([^\]]+)\]/) : null;
          pages.push({
            id: pid,
            mediaBoxPt,
            mediaBoxMm: mediaBoxPt ? mediaBoxPt.map((v) => v / PT_PER_MM) : null,
            stream: contM ? objs.get(Number(contM[1]))?.streamText ?? "" : "",
            formStream: formObj?.streamText ?? null,
            formBBox: formBBoxM ? formBBoxM[1].trim().split(/\s+/).map(Number) : null,
          });
        }
      }
    }
  }
  return { startsPdf, endsEof, hasInfinityOrNaN, objCount: objs.size, pages };
}

function mulMat(m1, m2) {
  // PDF CTM multiplication: new = m2 * m1 (point p -> m2 applied first, then m1)
  return [
    m2[0] * m1[0] + m2[1] * m1[2],
    m2[0] * m1[1] + m2[1] * m1[3],
    m2[2] * m1[0] + m2[3] * m1[2],
    m2[2] * m1[1] + m2[3] * m1[3],
    m2[4] * m1[0] + m2[5] * m1[2] + m1[4],
    m2[4] * m1[1] + m2[5] * m1[3] + m1[5],
  ];
}
function applyMat(m, x, y) {
  return { x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] };
}

/**
 * Parses a PDF content stream (tracking q/Q/cm CTM stack) into page-space primitives in mm
 * (origin top-left, y down, matching paper coordinates!).
 */
function inspectPdfPageOps(stream, pageHeightMm) {
  const stack = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  let scaleMin = 1;
  const rectsMm = [];
  const linesMm = [];
  const zeroLenLines = [];
  const filledCircles = [];
  const textBlocks = []; // each q ... cm ... f/B ... Q glyph block

  const toPageMm = (xPt, yPt) => ({ x: xPt / PT_PER_MM, y: pageHeightMm - yPt / PT_PER_MM });
  const ptMm = (x, y) => {
    const p = applyMat(ctm, x, y);
    return toPageMm(p.x, p.y);
  };

  let curPath = [];
  let activeTextBlock = null;

  const lines = stream.split("\n").map((s) => s.trim()).filter(Boolean);
  for (const ln of lines) {
    // Handle single-line q ... cm
    if (ln === "q") {
      stack.push([...ctm]);
      continue;
    }
    if (ln === "Q") {
      if (stack.length) ctm = stack.pop();
      if (activeTextBlock && stack.length === activeTextBlock.depth) {
        if (activeTextBlock.hasPts) textBlocks.push(activeTextBlock.box);
        activeTextBlock = null;
      }
      continue;
    }
    const qcm = ln.match(/^q\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+cm$/);
    if (qcm) {
      stack.push([...ctm]);
      const mat = qcm.slice(1, 7).map(Number);
      ctm = mulMat(ctm, mat);
      const localScale = Math.hypot(mat[0], mat[1]);
      // Page flow scale (<1, >0.05) vs glyph scale (<= 0.02)
      if (localScale > 0.05 && localScale < 0.9999) scaleMin = Math.min(scaleMin, localScale);
      if (localScale <= 0.02) {
        activeTextBlock = {
          depth: stack.length - 1,
          hasPts: false,
          box: { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity },
        };
      }
      continue;
    }
    const cm = ln.match(/^([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+cm$/);
    if (cm) {
      const mat = cm.slice(1, 7).map(Number);
      ctm = mulMat(ctm, mat);
      const localScale = Math.hypot(mat[0], mat[1]);
      if (localScale > 0.05 && localScale < 0.9999 && Math.abs(localScale - PT_PER_MM) > 0.01) {
        scaleMin = Math.min(scaleMin, localScale);
      }
      continue;
    }
    const reM = ln.match(/^([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+([-0-9.e]+)\s+re\s+(S|f|W n)$/);
    if (reM) {
      const [x, y, w, h] = reM.slice(1, 5).map(Number);
      const p0 = ptMm(x, y);
      const p1 = ptMm(x + w, y + h);
      rectsMm.push({
        x: Math.min(p0.x, p1.x),
        y: Math.min(p0.y, p1.y),
        w: Math.abs(p1.x - p0.x),
        h: Math.abs(p1.y - p0.y),
        op: reM[5],
      });
      continue;
    }
    const lineM = ln.match(/^([-0-9.e]+)\s+([-0-9.e]+)\s+m\s+([-0-9.e]+)\s+([-0-9.e]+)\s+l\s+S$/);
    if (lineM) {
      const [x0, y0, x1, y1] = lineM.slice(1, 5).map(Number);
      const a = ptMm(x0, y0);
      const b = ptMm(x1, y1);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      linesMm.push({ a, b, len });
      if (len < 1e-6) zeroLenLines.push(a);
      continue;
    }
    // Check 4-cubic filled circle `... m ... c ... c ... c ... c h f`
    if (ln.endsWith(" c h f") && (ln.match(/ c /g)?.length ?? 0) === 4) {
      filledCircles.push(ln);
      continue;
    }
    // Inside glyph text block: record path points in page mm
    if (activeTextBlock) {
      const nums = ln.match(/[-0-9.]+/g);
      if (nums && (ln.endsWith(" m") || ln.endsWith(" l") || ln.endsWith(" c"))) {
        for (let i = 0; i + 1 < nums.length; i += 2) {
          const p = ptMm(Number(nums[i]), Number(nums[i + 1]));
          activeTextBlock.hasPts = true;
          activeTextBlock.box.x0 = Math.min(activeTextBlock.box.x0, p.x);
          activeTextBlock.box.x1 = Math.max(activeTextBlock.box.x1, p.x);
          activeTextBlock.box.y0 = Math.min(activeTextBlock.box.y0, p.y);
          activeTextBlock.box.y1 = Math.max(activeTextBlock.box.y1, p.y);
        }
      }
    }
    curPath.length = 0;
  }

  return { scaleMin, rectsMm, linesMm, zeroLenLines, filledCircles, textBlocks };
}

// ============================================================================
// 4. Full Audit Runner for a Single Version
// ============================================================================
async function runVersionAudit(tag, mod, cases) {
  const res = {
    tag,
    total: cases.length,
    byGroup: { realistic: { n: 0, blocked: 0 }, boundary: { n: 0, blocked: 0 }, extreme: { n: 0, blocked: 0 } },
    blockedTotal: 0,
    blockerIds: {},
    // Req 1: front chest width
    req1_errGt05mmAll: 0,
    req1_errGt05mmUnblocked: 0,
    req1_maxErrUnblockedMm: 0,
    req1_trulyImpossible: 0,
    req1_solverShortfall: 0,
    // Req 2: seam allowance cut line
    req2_testedPiecesWithSeam: 0,
    req2_spursAll: 0,
    req2_crossingsAll: 0,
    req2_spursUnblocked: 0,
    req2_crossingsUnblocked: 0,
    req2_hemCornerSpursUnblocked: 0,
    req2_gapBadUnblocked: 0,
    // Req 3: back armhole
    req3_narrowerThanBodyAll: 0,
    req3_fixableNarrowerThanBody: 0,
    req3_fixableNarrowerThanCb: 0,
    req3_unfixableCount: 0,
    req3_unfixableWithWarning: 0,
    // Req 4: export dialog
    req4_blocksPdfOnRed: false,
    req4_blocksSvgOnRed: false,
    req4_showsCheckBodyWhenCleanAudit: false,
    req4_showsCheckBodyWhenRedAudit: false,
    // Req 5: extra info
    req5_fitInvalidCount: 0,
    req5_true180WarnRealistic: 0,
    // Req 6: PDF dots
    req6_zeroLenDotLines: 0,
    req6_filledCircleDots: 0,
    // Req 7: Long names & tile numbers inside boxes
    req7_longNameOverflowMm: 0,
    req7_longNameOverlapCount: false,
    req7_tileLabelOverflows: 0,
    req7_totalTileBoxesChecked: 0,
    // Req 8: Empty printable layers
    req8_svgEmptyHasInfNaN: false,
    req8_pdfEmptyHasInfNaN: false,
    req8_pdfEmptyValid: false,
    req8_planEmptyFinite: false,
    // Req 9: Sleeve cap solver
    req9_sleeveOkButMiss: 0,
    req9_maxMissCm: 0,
    // Req 10: Field hints match app usage
    req10_hintsAccurate: false,
    req10_hintDetails: {},
    // Req 11: dyf > sh
    req11_dyfGtShCount: 0,
    req11_dyfGtShBlocked: 0,
    req11_dyfGtShClearMsg: 0,
    // Req 12: 1:1 scale & no false ruler
    req12_papers: [],
    req12_maxSquareErrMm: 0,
    req12_maxRulerErrMm: 0,
    req12_scaledPageHasRuler: false,
    // Req 13: parseNum & custom paper no auto-rotate
    req13_parseNumOk: false,
    req13_customNoRotateOk: false,
    // Default pattern snapshot
    defaultPattern: null,
  };

  // --- Default Pattern Snapshot (with & without seam allowance) ---
  {
    const M = mod.fields.DEFAULT_M;
    const E = mod.fields.DEFAULT_E;
    const S0 = mod.fields.DEFAULT_S;
    const d0 = mod.draft.buildDraft(M, E, S0);
    const sc0 = mod.scene.buildScene(d0);
    const au0 = mod.audit.auditDraft(d0, sc0);
    const closedMin = indepMinX(d0.b.front.arm, (p) => rotPt(p, d0.b.front.BP, -d0.b.theta));
    const pt16Closed = rotPt(d0.b.front.C, d0.b.front.BP, -d0.b.theta);
    const backMin = indepMinX(d0.b.back.arm);
    const SdressSeam = { ...S0, cut: "dress", seam: { on: true, main: 1.5, curve: 1, hem: 3 } };
    const dSeam = mod.draft.buildDraft(M, E, SdressSeam);
    let defDressSpurs = 0;
    let defDressCross = 0;
    for (const p of ["back", "front", "sleeve"]) {
      const a = analyzeClosedPath(mod.seam.seamPath(dSeam.edges[p], SdressSeam.seam).path);
      defDressSpurs += a.spurs;
      defDressCross += a.crossings;
    }
    res.defaultPattern = {
      frontClosedMinW: +(2 * closedMin.minX).toFixed(4),
      frontPt16ClosedW: +(2 * pt16Closed.x).toFixed(4),
      frontCfX: +d0.b.front.C.x.toFixed(4),
      frontChestGap: +d0.b.chestGap.toFixed(4),
      backArmMinW: +(2 * backMin.minX).toFixed(4),
      backArmLen: +indepPathLen(d0.b.back.arm).toFixed(3),
      frontArmLen: +indepPathLen(d0.b.front.arm).toFixed(3),
      AH: +(indepPathLen(d0.b.back.arm) + indepPathLen(d0.b.front.arm)).toFixed(3),
      sleeveH: +d0.s.h.toFixed(3),
      sleeveA: +d0.s.a.toFixed(3),
      sleeveCapLenB: +indepPathLen(d0.s.capB).toFixed(3),
      sleeveCapLenF: +indepPathLen(d0.s.capF).toFixed(3),
      true180: au0.find((r) => r.id === "true")?.value ?? "—",
      badRows: au0.filter((r) => r.level === "bad").length,
      warnRows: au0.filter((r) => r.level === "warn").length,
      dressSeamSpurs: defDressSpurs,
      dressSeamCrossings: defDressCross,
    };
  }

  // --- 1,800-case Sweep ---
  for (const c of cases) {
    const { group, M, E, S } = c;
    res.byGroup[group].n++;
    const d = mod.draft.buildDraft(M, E, S);
    const sc = mod.scene.buildScene(d);
    const au = mod.audit.auditDraft(d, sc);
    const bads = au.filter((r) => r.level === "bad");
    const blocked = bads.length > 0;
    if (blocked) {
      res.blockedTotal++;
      res.byGroup[group].blocked++;
      for (const b of bads) res.blockerIds[b.id] = (res.blockerIds[b.id] || 0) + 1;
    }
    if (d.fit.status === "invalid") res.req5_fitInvalidCount++;
    if (group === "realistic" && au.find((r) => r.id === "true")?.level !== "ok") {
      res.req5_true180WarnRealistic++;
    }

    // Req 1: Front chest width (half-width within 0.5 mm = 0.05 cm)
    const closedFront = indepMinX(d.b.front.arm, (p) => rotPt(p, d.b.front.BP, -d.b.theta));
    const halfChest = M.chest / 2;
    const errHalfCm = Math.abs(closedFront.minX - halfChest);
    const uClosedX = rotPt(d.b.U, d.b.front.BP, -d.b.theta).x;
    const cfAtFoldClosedX = rotPt({ x: 0.5, y: d.b.chestY }, d.b.front.BP, -d.b.theta).x;
    const impossibleChest =
      d.b.front.S0.x < halfChest - 0.05 ||
      uClosedX < halfChest - 0.05 ||
      cfAtFoldClosedX > halfChest + 0.05;
    if (errHalfCm > 0.05) {
      res.req1_errGt05mmAll++;
      if (!blocked) res.req1_errGt05mmUnblocked++;
      if (impossibleChest) res.req1_trulyImpossible++;
      else res.req1_solverShortfall++;
    }
    if (!blocked) res.req1_maxErrUnblockedMm = Math.max(res.req1_maxErrUnblockedMm, errHalfCm * 10);

    // Req 2: Seam allowance cut line
    if (S.seam.on && (S.seam.main > 0 || S.seam.curve > 0 || S.seam.hem > 0)) {
      for (const piece of ["back", "front", "sleeve"]) {
        res.req2_testedPiecesWithSeam++;
        const sr = mod.seam.seamPath(d.edges[piece], S.seam);
        const a = analyzeClosedPath(sr.path);
        if (a.spurs > 0) {
          res.req2_spursAll++;
          if (!blocked) {
            res.req2_spursUnblocked++;
            if (S.seam.hem > 0) res.req2_hemCornerSpursUnblocked++;
          }
        }
        if (a.crossings > 0) {
          res.req2_crossingsAll++;
          if (!blocked) res.req2_crossingsUnblocked++;
        }
        if (!blocked && a.gap > 1e-3) res.req2_gapBadUnblocked++;
      }
    }

    // Req 3: Back armhole narrower than back width
    const backMin = indepMinX(d.b.back.arm);
    const halfBack = M.back / 2;
    const cbX = d.b.back.C.x;
    const endpointsMinX = Math.min(d.b.back.Sb.x, d.b.U.x);
    if (backMin.minX < halfBack - 0.005) {
      res.req3_narrowerThanBodyAll++;
      if (endpointsMinX >= halfBack) res.req3_fixableNarrowerThanBody++;
    }
    if (endpointsMinX >= cbX && backMin.minX < cbX - 0.005) {
      res.req3_fixableNarrowerThanCb++;
    }
    if (endpointsMinX < halfBack - 0.05) {
      res.req3_unfixableCount++;
      const hasBackWarn =
        au.some((r) => (r.level === "warn" || r.level === "bad") && (r.id === "backWidth" || (r.note ?? "").includes("پهنای پشت"))) ||
        mod.audit.checkBody(d).some((w) => w.key === "back" && w.msg.includes("شانه"));
      if (hasBackWarn) res.req3_unfixableWithWarning++;
    }

    // Req 9: Sleeve cap solver reporting ok while missing target
    const tB = indepPathLen(d.b.back.arm) + 0.6 * E.cap;
    const tF = indepPathLen(d.b.front.arm) + 0.4 * E.cap;
    const gotB = indepPathLen(d.s.capB);
    const gotF = indepPathLen(d.s.capF);
    if (d.s.ok) {
      const miss = Math.max(Math.abs(gotB - tB), Math.abs(gotF - tF));
      if (miss > 0.05) {
        res.req9_sleeveOkButMiss++;
        res.req9_maxMissCm = Math.max(res.req9_maxMissCm, miss);
      }
    }

    // Req 11: dyf > sh
    if (d.b.dyf > M.sh) {
      res.req11_dyfGtShCount++;
      if (blocked) res.req11_dyfGtShBlocked++;
      const hasClearMsg = bads.some(
        (r) =>
          (r.note ?? "").includes("سرشانه") &&
          ((r.note ?? "").includes("سینه") || (r.note ?? "").includes("حلقه")),
      );
      if (hasClearMsg) res.req11_dyfGtShClearMsg++;
    }
  }

  // --- Req 4: ExportDialog React SSR Check ---
  {
    const layersAll = new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula"]);
    // 4a) Red audit row (dyf > sh case!)
    const Mred = { ...mod.fields.DEFAULT_M, bust: 160, sh: 8.5 };
    const Ered = { ...mod.fields.DEFAULT_E, ed: 10, sd: 0 };
    const dRed = mod.draft.buildDraft(Mred, Ered, mod.fields.DEFAULT_S);
    const scRed = mod.scene.buildScene(dRed);
    const auRed = mod.audit.auditDraft(dRed, scRed);
    const bodyRed = mod.audit.checkBody(dRed);
    const htmlRed = mod.renderToStaticMarkup(
      mod.React.createElement(mod.ExportDialog, {
        draft: dRed,
        scene: scRed,
        audit: auRed,
        body: bodyRed,
        layers: layersAll,
        title: "تست",
        client: "کاربر",
        onClose: () => {},
      }),
    );
    const pdfBtnRed = htmlRed.match(/<button[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)?\s*گرفتن PDF<\/button>/)?.[0] ?? "";
    const svgBtnRed = htmlRed.match(/<button[^>]*>[^<]*(?:<svg[\s\S]*?<\/svg>)?\s*گرفتن SVG<\/button>/)?.[0] ?? "";
    res.req4_blocksPdfOnRed = /\bdisabled(?:=""|\b)/.test(pdfBtnRed);
    res.req4_blocksSvgOnRed = /\bdisabled(?:=""|\b)/.test(svgBtnRed);
    res.req4_showsCheckBodyWhenRedAudit = bodyRed.length > 0 && bodyRed.every((w) => htmlRed.includes(w.msg));

    // 4b) Clean audit (no red rows) but WITH checkBody warnings (e.g. M.dress < M.bl)
    const Mwarn = { ...mod.fields.DEFAULT_M, dress: 40 };
    const dWarn = mod.draft.buildDraft(Mwarn, mod.fields.DEFAULT_E, mod.fields.DEFAULT_S);
    const scWarn = mod.scene.buildScene(dWarn);
    const auWarn = mod.audit.auditDraft(dWarn, scWarn);
    const bodyWarn = mod.audit.checkBody(dWarn);
    const htmlWarn = mod.renderToStaticMarkup(
      mod.React.createElement(mod.ExportDialog, {
        draft: dWarn,
        scene: scWarn,
        audit: auWarn,
        body: bodyWarn,
        layers: layersAll,
        title: "تست",
        client: "کاربر",
        onClose: () => {},
      }),
    );
    res.req4_showsCheckBodyWhenCleanAudit = bodyWarn.length > 0 && bodyWarn.every((w) => htmlWarn.includes(w.msg));
  }

  // --- Req 8: No printable layers ---
  {
    const d = mod.draft.buildDraft(mod.fields.DEFAULT_M, mod.fields.DEFAULT_E, mod.fields.DEFAULT_S);
    const sc = mod.scene.buildScene(d);
    const au = mod.audit.auditDraft(d, sc);
    const emptyCases = [
      { layers: new Set(), text: "outline" },
      { layers: new Set(["seam"]), text: "outline" },
      { layers: new Set(["formula"]), text: "none" },
    ];
    let svgInf = false;
    let pdfInf = false;
    let pdfValid = true;
    let planFinite = true;
    for (const ec of emptyCases) {
      const svgOut = mod.svg.sceneToSvg(sc, { layers: ec.layers, pieces: ["back", "front"], text: ec.text, title: "empty" });
      if (/Infinity|NaN/.test(svgOut)) svgInf = true;
      if (ec.text === "outline") {
        const plans = mod.pdf.planTiles(sc, ["back", "front"], ec.layers, "A4");
        for (const p of plans) {
          if (!Number.isFinite(p.box.x0) || !Number.isFinite(p.ox) || !Number.isFinite(p.cols)) planFinite = false;
        }
        const pdfBytes = await mod.pdf.makePdf({
          draft: d,
          scene: sc,
          audit: au,
          title: "empty",
          client: "",
          date: "۱۴۰۵",
          paper: "A4",
          pieces: ["back", "front"],
          layers: ec.layers,
        });
        const parsed = parsePdfObjects(pdfBytes);
        if (parsed.hasInfinityOrNaN) pdfInf = true;
        if (!parsed.startsPdf || !parsed.endsEof || parsed.pages.length < 3) pdfValid = false;
      }
    }
    res.req8_svgEmptyHasInfNaN = svgInf;
    res.req8_pdfEmptyHasInfNaN = pdfInf;
    res.req8_pdfEmptyValid = pdfValid;
    res.req8_planEmptyFinite = planFinite;
  }

  // --- Req 10: Field hints check ---
  {
    const byKey = Object.fromEntries(mod.fields.M_FIELDS.map((f) => [f.key, f.hint]));
    const blOk = !byKey.bl.includes("پشت گردن") && byKey.bl.includes("کنار گردن");
    const dressOk = !byKey.dress.includes("پشت گردن") && byKey.dress.includes("کنار گردن");
    const shirtOk = !byKey.shirt.includes("پشت گردن") && byKey.shirt.includes("کنار گردن");
    res.req10_hintDetails = { bl: byKey.bl, dress: byKey.dress, shirt: byKey.shirt, sbp: byKey.sbp, sh: byKey.sh };
    res.req10_hintsAccurate = blOk && dressOk && shirtOk;
  }

  // --- Req 6, 7, 12, 13: PDF Generation & Coordinate Audits across A4, A3, Small & Large Custom ---
  {
    const d = mod.draft.buildDraft(mod.fields.DEFAULT_M, mod.fields.DEFAULT_E, {
      ...mod.fields.DEFAULT_S,
      seam: { on: true, main: 1.5, curve: 1, hem: 3 },
    });
    const sc = mod.scene.buildScene(d);
    const au = mod.audit.auditDraft(d, sc);
    const allLayers = new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula", "seam"]);

    const paperTests = [
      { label: "A4", paper: "A4", expectW: 210, expectH: 297, custom: false },
      { label: "A3", paper: "A3", expectW: 297, expectH: 420, custom: false },
      { label: "custom-small-portrait", paper: { w: 148, h: 210 }, expectW: 148, expectH: 210, custom: true },
      { label: "custom-small-landscape", paper: { w: 210, h: 148 }, expectW: 210, expectH: 148, custom: true },
      { label: "custom-mid", paper: { w: 180, h: 240 }, expectW: 180, expectH: 240, custom: true },
      { label: "custom-large", paper: { w: 600, h: 900 }, expectW: 600, expectH: 900, custom: true },
      { label: "custom-wide-large", paper: { w: 900, h: 600 }, expectW: 900, expectH: 600, custom: true },
    ];

    let customNoRotateOk = true;
    const longTitle = "الگوی پایهٔ بسیار طولانی برای آزمون کادر سرصفحهٔ پی‌دی‌اف و جلوگیری از بیرون‌زدگی متن";
    const longClient = "مشتری نمونه با نام و نام خانوادگی طولانی و توضیحات اضافی پروو اول";

    // Also test long dress on tiny A5 custom paper to stress-test tile number boxes!
    const dLong = mod.draft.buildDraft(
      { ...mod.fields.DEFAULT_M, dress: 155 },
      mod.fields.DEFAULT_E,
      { ...mod.fields.DEFAULT_S, cut: "dress" },
    );
    const scLong = mod.scene.buildScene(dLong);
    const auLong = mod.audit.auditDraft(dLong, scLong);

    for (const ptst of paperTests) {
      const useLong = ptst.label === "custom-small-portrait";
      const pdfBytes = await mod.pdf.makePdf({
        draft: useLong ? dLong : d,
        scene: useLong ? scLong : sc,
        audit: useLong ? auLong : au,
        title: longTitle,
        client: longClient,
        date: "۲۶ فروردین ۱۴۰۵",
        paper: ptst.paper,
        pieces: ["back", "front", "sleeve"],
        layers: allLayers,
      });
      const parsed = parsePdfObjects(pdfBytes);

      let sqErr = null;
      let rulerMaxErr = 0;
      let rulerCount = 0;
      let scaledHasRuler = false;

      // Inspect Form XObjects for dots (Req 6) on A4
      if (ptst.label === "A4") {
        const seenForms = new Set();
        for (const pg of parsed.pages) {
          if (!pg.formStream || seenForms.has(pg.formStream)) continue;
          seenForms.add(pg.formStream);
          const fOps = inspectPdfPageOps(pg.formStream, pg.mediaBoxMm[3]);
          res.req6_zeroLenDotLines += fOps.zeroLenLines.length;
          res.req6_filledCircleDots += fOps.filledCircles.length;
        }
      }

      for (let pi = 0; pi < parsed.pages.length; pi++) {
        const pg = parsed.pages[pi];
        const [ , , pw, ph ] = pg.mediaBoxMm;
        if (ptst.custom) {
          if (Math.abs(pw - ptst.expectW) > 0.01 || Math.abs(ph - ptst.expectH) > 0.01) {
            customNoRotateOk = false;
          }
        }
        const ops = inspectPdfPageOps(pg.stream, ph);

        // Check scaled-down pages NEVER draw the 180 mm tape ruler
        if (ops.scaleMin < 0.999) {
          // A scaled header ruler would appear as a yellow rect of width ~180*s and height ~6*s with ~181 tick lines
          const hasTapeRect = ops.rectsMm.some(
            (r) => r.op === "f" && Math.abs(r.w - 180 * ops.scaleMin) < 1 && Math.abs(r.h - 6 * ops.scaleMin) < 0.5,
          );
          if (hasTapeRect) scaledHasRuler = true;
        }

        // Page 1: Calibration square (100x100 mm)
        if (pi === 0) {
          const sq = ops.rectsMm.find((r) => r.op === "S" && Math.abs(r.w - 100) < 2 && Math.abs(r.h - 100) < 2);
          if (sq) {
            sqErr = Math.max(Math.abs(sq.w - 100), Math.abs(sq.h - 100));
            res.req12_maxSquareErrMm = Math.max(res.req12_maxSquareErrMm, sqErr);
          }
        }

        // Tile pages: 50 mm ruler at bottom-left
        if (pg.formStream) {
          const r50 = ops.linesMm.find(
            (l) => Math.abs(l.a.y - l.b.y) < 0.01 && Math.abs(l.len - 50) < 1 && l.a.y > ph - 20,
          );
          if (r50) {
            rulerCount++;
            const err = Math.abs(r50.len - 50);
            rulerMaxErr = Math.max(rulerMaxErr, err);
            res.req12_maxRulerErrMm = Math.max(res.req12_maxRulerErrMm, err);
          }
        }

        // Req 7: Long name containment & no overlap on summary pages
        if (pi === 0 || (!pg.formStream && pi < 4)) {
          // Check ALL text blocks stay within [0, pw] horizontally!
          for (const tb of ops.textBlocks) {
            if (tb.x0 < -0.05) res.req7_longNameOverflowMm = Math.max(res.req7_longNameOverflowMm, -tb.x0);
            if (tb.x1 > pw + 0.05) res.req7_longNameOverflowMm = Math.max(res.req7_longNameOverflowMm, tb.x1 - pw);
          }
          // Specifically check page 1 / summary header line around y=34.5 (unscaled A4) for overlap between `who` and `count`
          if (ptst.label === "A4" && pi === 0) {
            const row34 = ops.textBlocks.filter((tb) => tb.y1 > 31 && tb.y0 < 36 && tb.x1 - tb.x0 > 8);
            if (row34.length >= 2) {
              row34.sort((a, b) => a.x0 - b.x0);
              for (let k = 0; k + 1 < row34.length; k++) {
                if (row34[k].x1 > row34[k + 1].x0 - 0.5) res.req7_longNameOverlapCount = true;
              }
            }
          }
        }

        // Req 7: Tile map page (summary - 2, 0-indexed) — verify EVERY tile number & "خالی" stays inside its box!
        const summaryCount = mod.pdf.summaryPages(ptst.paper);
        if (pi === summaryCount - 2) {
          // Tile map rectangles are stroked rects in upper area (y in [45*s, 145*s])
          const s = ops.scaleMin;
          const tileRects = ops.rectsMm.filter(
            (r) => r.op === "S" && r.y >= 45 * s && r.y + r.h <= 145 * s && r.w > 1 && r.h > 1,
          );
          const mapTexts = ops.textBlocks.filter((tb) => tb.y0 >= 47 * s && tb.y1 <= 145 * s);
          res.req7_totalTileBoxesChecked += tileRects.length;
          for (const tb of mapTexts) {
            // Find the tile rect whose center is closest / contains the text center
            const cx = (tb.x0 + tb.x1) / 2;
            const cy = (tb.y0 + tb.y1) / 2;
            const host = tileRects.find((r) => cx >= r.x - 0.5 && cx <= r.x + r.w + 0.5 && cy >= r.y - 0.5 && cy <= r.y + r.h + 0.5);
            if (!host) continue;
            if (tb.x0 < host.x - 0.05 || tb.x1 > host.x + host.w + 0.05 || tb.y0 < host.y - 0.05 || tb.y1 > host.y + host.h + 0.05) {
              res.req7_tileLabelOverflows++;
            }
          }
        }
      }

      if (scaledHasRuler) res.req12_scaledPageHasRuler = true;
      res.req12_papers.push({
        label: ptst.label,
        pages: parsed.pages.length,
        mediaMm: parsed.pages[0]?.mediaBoxMm.slice(2).map((v) => +v.toFixed(3)),
        sqErrMm: sqErr === null ? null : +sqErr.toFixed(6),
        rulerMaxErrMm: +rulerMaxErr.toFixed(6),
        rulerPages: rulerCount,
        scaledHasRuler,
        hasInfNaN: parsed.hasInfinityOrNaN,
      });
    }
    res.req13_customNoRotateOk = customNoRotateOk;
  }

  // --- Req 13: parseNum tests ---
  {
    const pn = mod.format.parseNum;
    const checks = [
      pn("12,5") === 12.5,
      pn("12/5") === 12.5,
      pn("۱۲/۵") === 12.5,
      pn("۱۲٫۵") === 12.5,
      pn("۱۲،۵") === 12.5,
      pn("۱۲,۵") === 12.5,
      pn("−۳/۲۵") === -3.25,
      pn("  105.5 ") === 105.5,
      pn("abc") === null,
      pn("") === null,
    ];
    res.req13_parseNumOk = checks.every(Boolean);
  }

  return res;
}

// ============================================================================
// 5. Execute & Print Full Audit Report
// ============================================================================
try {
  const cases = generateDataset();
  const finalMod = await bundleVersion("final_v2", APP_ROOT);
  const finalRes = await runVersionAudit("final-v2", finalMod, cases);

  let baseRes = null;
  if (BASE_ROOT) {
    const baseMod = await bundleVersion("base", BASE_ROOT);
    baseRes = await runVersionAudit("base", baseMod, cases);
  }

  let fableRes = null;
  if (FABLE_ROOT) {
    const fableMod = await bundleVersion("fable", FABLE_ROOT);
    fableRes = await runVersionAudit("fable", fableMod, cases);
  }

  const out = {
    seed: 20260415,
    dataset: {
      total: cases.length,
      realistic: cases.filter((c) => c.group === "realistic").length,
      boundary: cases.filter((c) => c.group === "boundary").length,
      extreme: cases.filter((c) => c.group === "extreme").length,
      withSeam: cases.filter((c) => c.S.seam.on).length,
      withoutSeam: cases.filter((c) => !c.S.seam.on).length,
    },
    base: baseRes,
    fable: fableRes,
    finalV2: finalRes,
  };

  console.log("==================== OLGOO FINAL-V2 AUDIT REPORT ====================");
  console.log(JSON.stringify(out, null, 2));

  // Assertions for final-v2 (strict — zero loosened tolerances!)
  const failures = [];
  const check = (cond, msg) => {
    if (!cond) failures.push(msg);
  };
  check(finalRes.req1_errGt05mmUnblocked === 0, `Req 1 failed: ${finalRes.req1_errGt05mmUnblocked} unblocked cases have front chest half-width error > 0.5 mm`);
  check(finalRes.req1_solverShortfall === 0, `Req 1/5 failed: ${finalRes.req1_solverShortfall} solver shortfalls on feasible front chest cases`);
  check(finalRes.req2_spursUnblocked === 0, `Req 2 failed: ${finalRes.req2_spursUnblocked} unblocked pieces with seam spurs`);
  check(finalRes.req2_crossingsUnblocked === 0, `Req 2 failed: ${finalRes.req2_crossingsUnblocked} unblocked pieces with seam crossings`);
  check(finalRes.req2_gapBadUnblocked === 0, `Req 2 failed: ${finalRes.req2_gapBadUnblocked} unblocked pieces with open seam path`);
  check(finalRes.req3_fixableNarrowerThanBody === 0, `Req 3 failed: ${finalRes.req3_fixableNarrowerThanBody} fixable back armholes narrower than M.back/2`);
  check(finalRes.req3_fixableNarrowerThanCb === 0, `Req 3 failed: ${finalRes.req3_fixableNarrowerThanCb} fixable back armholes narrower than Cb.x`);
  check(finalRes.req3_unfixableWithWarning === finalRes.req3_unfixableCount, `Req 3 failed: unfixable back armhole missing warning (${finalRes.req3_unfixableWithWarning}/${finalRes.req3_unfixableCount})`);
  check(finalRes.req4_blocksPdfOnRed && finalRes.req4_blocksSvgOnRed, "Req 4 failed: red audit row does not block both PDF and SVG export");
  check(finalRes.req4_showsCheckBodyWhenCleanAudit && finalRes.req4_showsCheckBodyWhenRedAudit, "Req 4 failed: checkBody warnings not visible in ExportDialog");
  check(finalRes.req5_fitInvalidCount === 0, `Req 5 failed: ${finalRes.req5_fitInvalidCount} fitArm invalid discontinuity failures`);
  check(finalRes.req6_zeroLenDotLines === 0 && finalRes.req6_filledCircleDots > 0, `Req 6 failed: zeroLen=${finalRes.req6_zeroLenDotLines}, filledCircles=${finalRes.req6_filledCircleDots}`);
  check(finalRes.req7_longNameOverflowMm <= 0.05 && !finalRes.req7_longNameOverlapCount, `Req 7 failed: longNameOverflow=${finalRes.req7_longNameOverflowMm}, overlap=${finalRes.req7_longNameOverlapCount}`);
  check(finalRes.req7_tileLabelOverflows === 0 && finalRes.req7_totalTileBoxesChecked > 0, `Req 7 failed: ${finalRes.req7_tileLabelOverflows} tile label overflows`);
  check(!finalRes.req8_svgEmptyHasInfNaN && !finalRes.req8_pdfEmptyHasInfNaN && finalRes.req8_pdfEmptyValid && finalRes.req8_planEmptyFinite, "Req 8 failed: empty printable layer produced Infinity/NaN or invalid file");
  check(finalRes.req9_sleeveOkButMiss === 0, `Req 9 failed: ${finalRes.req9_sleeveOkButMiss} sleeve caps reported ok while missing target`);
  check(finalRes.req10_hintsAccurate, "Req 10 failed: measurement field hints do not match app usage");
  check(finalRes.req11_dyfGtShCount > 0 && finalRes.req11_dyfGtShBlocked === finalRes.req11_dyfGtShCount && finalRes.req11_dyfGtShClearMsg === finalRes.req11_dyfGtShCount, `Req 11 failed: dyf>sh count=${finalRes.req11_dyfGtShCount}, blocked=${finalRes.req11_dyfGtShBlocked}, clearMsg=${finalRes.req11_dyfGtShClearMsg}`);
  check(finalRes.req12_maxSquareErrMm <= 0.01 && finalRes.req12_maxRulerErrMm <= 0.01 && !finalRes.req12_scaledPageHasRuler, `Req 12 failed: sqErr=${finalRes.req12_maxSquareErrMm}, rulerErr=${finalRes.req12_maxRulerErrMm}, scaledRuler=${finalRes.req12_scaledPageHasRuler}`);
  check(finalRes.req13_parseNumOk && finalRes.req13_customNoRotateOk, "Req 13 failed: parseNum or custom paper non-rotation regressed");

  console.log("\n==================== ASSERTION SUMMARY ====================");
  if (failures.length === 0) {
    console.log("ALL ASSERTIONS PASSED (0 failures).");
  } else {
    console.error(`FAILED (${failures.length} failures):`);
    for (const f of failures) console.error("  -", f);
    process.exitCode = 1;
  }
} finally {
  fs.rmSync(TMP_DIR, { recursive: true, force: true });
}

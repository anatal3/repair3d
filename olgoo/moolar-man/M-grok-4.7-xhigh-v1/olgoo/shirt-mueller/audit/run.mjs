#!/usr/bin/env node
/**
 * آزمون مستقل پیراهن مولر.
 * هندسه را با نمونه‌برداری خودش می‌سنجد، نه با تکرار فرمول‌های برنامه.
 * اجرا: node audit/run.mjs
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(__dirname, "..");

function resolvePkg(name) {
  const bases = [APP, path.resolve(APP, "../.."), process.cwd()];
  for (const dir of bases) {
    const pkg = path.join(dir, "package.json");
    if (!fs.existsSync(pkg)) continue;
    try {
      return createRequire(pkg).resolve(name);
    } catch { /* next */ }
  }
  throw new Error(`package ${name} not found`);
}

const esbuild = (await import(pathToFileURL(resolvePkg("esbuild")).href)).default ?? await import(pathToFileURL(resolvePkg("esbuild")).href);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "shirt-audit-"));
const entry = path.join(tmp, "entry.ts");
fs.writeFileSync(entry, `
export { buildDraft, pieceById } from ${JSON.stringify(path.join(APP, "src/core/draft.ts"))};
export { auditDraft } from ${JSON.stringify(path.join(APP, "src/core/audit.ts"))};
export { buildScene, PIECE_ORDER } from ${JSON.stringify(path.join(APP, "src/core/scene.ts"))};
export { measuresFromSize, easesFor, DEFAULT_S, SIZES, rawSections, assumeNeck } from ${JSON.stringify(path.join(APP, "src/core/fields.ts"))};
export { makePdf, planTiles } from ${JSON.stringify(path.join(APP, "src/export/pdf.ts"))};
export { at, pathLen } from ${JSON.stringify(path.join(APP, "src/core/bezier.ts"))};
`);
const bundled = path.join(tmp, "app.mjs");
await esbuild.build({ entryPoints: [entry], bundle: true, format: "esm", platform: "node", outfile: bundled, logLevel: "silent" });
const app = await import(pathToFileURL(bundled).href);

const fails = [];
const notes = [];
const check = (ok, msg) => { if (!ok) fails.push(msg); };

/** طول مستقل: ۲۰ وتر روی هر منحنی، بدون arcLen برنامه */
function polyLen(segs) {
  let n = 0;
  for (const s of segs) {
    let prev = s.a;
    const k = s.k === "L" ? 1 : 24;
    for (let i = 1; i <= k; i++) {
      const p = app.at(s, i / k);
      n += Math.hypot(p.x - prev.x, p.y - prev.y);
      prev = p;
    }
  }
  return n;
}
function xAt(segs, y) {
  for (const s of segs) {
    const y0 = Math.min(s.a.y, s.b.y);
    const y1 = Math.max(s.a.y, s.b.y);
    if (y < y0 - 0.05 || y > y1 + 0.05) continue;
    if (s.k === "L") {
      if (Math.abs(s.b.y - s.a.y) < 1e-9) return s.a.x;
      const t = (y - s.a.y) / (s.b.y - s.a.y);
      if (t < -0.02 || t > 1.02) continue;
      return s.a.x + (s.b.x - s.a.x) * Math.min(1, Math.max(0, t));
    }
    let lo = 0, hi = 1;
    const up = s.b.y >= s.a.y;
    for (let i = 0; i < 40; i++) {
      const m = (lo + hi) / 2;
      if ((app.at(s, m).y < y) === up) lo = m; else hi = m;
    }
    return app.at(s, (lo + hi) / 2).x;
  }
  return NaN;
}

function runCase(label, M, E, S) {
  const d = app.buildDraft(M, E, S);
  const scene = app.buildScene(d);
  const rows = app.auditDraft(d, scene);
  for (const r of rows) if (r.level === "bad") fails.push(`${label} audit ${r.id}: ${r.value} != ${r.target}`);
  const g = d.geom;
  const half = xAt(g.backSide, g.chestY) + xAt(g.frontSide, g.chestY);
  check(Math.abs(half - M.cg / 2 - E.halfChest) <= 0.1, `${label} half ease ${half}`);
  const chest = 2 * half;
  check(Math.abs(chest - (M.cg + 2 * E.halfChest)) <= 0.1, `${label} chest ${chest}`);
  const waist = 2 * ((xAt(g.backSide, g.waistY) - (xAt(g.cb, g.waistY) || 0) - g.dart) + xAt(g.frontSide, g.waistY));
  const hip = 2 * ((xAt(g.backSide, g.hipY) - (xAt(g.cb, g.hipY) || 0)) + xAt(g.frontSide, g.hipY));
  check(Math.abs(waist - (M.wg + E.waistEase)) <= 0.2, `${label} waist ${waist}`);
  check(Math.abs(hip - (M.hg + E.hipEase)) <= 0.2, `${label} hip ${hip}`);
  const neck = polyLen(g.backNeck) + polyLen(g.frontNeck);
  const collar = polyLen(g.collarNeck);
  check(Math.abs(neck - collar) <= 0.25, `${label} collar ${collar} neck ${neck}`);
  const arm = polyLen(g.backArm) + polyLen(g.frontArm);
  const cap = polyLen(g.capB) + polyLen(g.capF);
  check(Math.abs(cap - (arm + E.capEase)) <= 0.25, `${label} cap ${cap} arm ${arm}`);
  check(Math.abs(polyLen(g.backSide) - polyLen(g.frontSide)) <= 0.2, `${label} sides`);
  check(Math.abs(polyLen(g.backShoulder) - polyLen(g.frontShoulder)) <= 0.15, `${label} shoulders`);
  const cuff = app.pieceById(d, "cuff").edges.filter((e) => e.kind === "seam").reduce((n, e) => n + polyLen(e.segs), 0);
  const expect = M.wrg + E.wristEase;
  check(Math.abs(cuff - expect) <= 0.15, `${label} cuff ${cuff} vs ${expect}`);
  const leftMarks = (S.placket === "separate" ? app.pieceById(d, "placketHole") : app.pieceById(d, "frontLeft")).marks;
  const rightMarks = (S.placket === "separate" ? app.pieceById(d, "placketButton") : app.pieceById(d, "frontRight")).marks;
  check(leftMarks.every((m) => m.kind === "hole") && rightMarks.every((m) => m.kind === "button"), `${label} button sides`);
  check(d.pieces.length === 13, `${label} pieces`);
  return d;
}

let count = 0;
for (const size of app.SIZES) {
  for (const fit of ["slim", "regular", "loose"]) {
    for (const chart of ["B", "A"]) {
      const M = app.measuresFromSize(chart, size, false);
      const E = app.easesFor(fit);
      const S = { ...app.DEFAULT_S, chart, size, fit };
      runCase(`${chart}-${size}-${fit}`, M, E, S);
      count++;
    }
  }
}

const base = app.measuresFromSize("B", 50, false);
const reg = app.easesFor("regular");
runCase("boundary-112", { ...app.measuresFromSize("B", 56, false), cg: 112 }, reg, app.DEFAULT_S);
runCase("boundary-112.1", { ...app.measuresFromSize("B", 56, false), cg: 112.1 }, reg, app.DEFAULT_S);
runCase("boundary-111.9", { ...app.measuresFromSize("B", 56, false), cg: 111.9 }, reg, app.DEFAULT_S);
runCase("belly", { ...base, wg: 110, hg: 114 }, reg, app.DEFAULT_S);
runCase("stocky", { ...base, wg: 96 }, reg, app.DEFAULT_S);
runCase("grown", base, reg, { ...app.DEFAULT_S, placket: "grown" });
runCase("seam", base, reg, { ...app.DEFAULT_S, seam: { on: true, main: 1, curve: 0.7, hem: 1.2 } });
runCase("movement", base, reg, { ...app.DEFAULT_S, movement: true });
count += 8;

const a = app.rawSections(111.9);
const b = app.rawSections(112);
const c = app.rawSections(112.1);
notes.push(`پرش Bw از ۱۱۱٫۹ تا ۱۱۲٫۱: ${(c.bw - a.bw).toFixed(3)} cm`);
notes.push(`پرش Cw از ۱۱۱٫۹ تا ۱۱۲٫۱: ${(c.cw - a.cw).toFixed(3)} cm`);
notes.push(`جمع خام در ۱۱۱٫۹ / ۱۱۲ / ۱۱۲٫۱: ${a.sum.toFixed(3)} / ${b.sum.toFixed(3)} / ${c.sum.toFixed(3)}`);
check(Math.abs(a.sum - 111.9 / 2) < 0.02 && Math.abs(b.sum - 56) < 0.02 && Math.abs(c.sum - 112.1 / 2) < 0.02, "section sum continuity");
check(b.branch === "le112" && c.branch === "gt112", "112 branch");
const neckA = app.measuresFromSize("A", 50, false).neckGirth;
const neckB = app.measuresFromSize("B", 50, false).neckGirth;
check(neckA !== neckB && neckB === 40, `charts mixed neck A ${neckA} B ${neckB}`);
check(Math.abs(neckA - app.assumeNeck(50)) < 0.05, "chart A neck is assumption");

function mediaBox(buf) {
  const s = buf.toString("latin1");
  const m = s.match(/\/MediaBox \[0 0 ([0-9.]+) ([0-9.]+)\]/);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
const K = 72 / 25.4;
const d50 = app.buildDraft(base, reg, app.DEFAULT_S);
const scene = app.buildScene(d50);
const layers = new Set(["outline", "guide", "grain", "waist", "shirt", "formula", "marks", "seam"]);
for (const paper of ["A4", "A3", { w: 320, h: 450 }]) {
  const pdf = Buffer.from(await app.makePdf({
    draft: d50, scene, audit: app.auditDraft(d50, scene), title: "آزمون", client: "audit",
    date: "2026", paper, pieces: app.PIECE_ORDER, layers,
  }));
  const box = mediaBox(pdf);
  const expect = paper === "A4" ? [210 * K, 297 * K] : paper === "A3" ? [297 * K, 420 * K] : [paper.w * K, paper.h * K];
  check(!!box && Math.abs(box[0] - expect[0]) < 0.4 && Math.abs(box[1] - expect[1]) < 0.4, `mediabox ${JSON.stringify(paper)} ${box}`);
  const plans = app.planTiles(scene, app.PIECE_ORDER, layers, paper);
  for (const p of plans) {
    const used = p.tiles.filter((t) => t.page);
    check(used.length > 0, `missing tiles ${p.piece}`);
    const pts = scene.items.filter((it) => it.piece === p.piece && it.t === "path" && it.stroke === "main")
      .flatMap((it) => it.segs.flatMap((s) => [s.a, s.b]));
    for (const pt of pts) {
      const hit = p.tiles.some((t) => {
        if (!t.page) return false;
        const x0 = p.ox + t.col * (p.w - 15);
        const y0 = p.oy + t.row * (p.h - 15);
        return pt.x >= x0 - 1 && pt.x <= x0 + p.w + 1 && pt.y >= y0 - 1 && pt.y <= y0 + p.h + 1;
      });
      if (!hit) {
        fails.push(`clipped ${p.piece} at ${pt.x.toFixed(1)},${pt.y.toFixed(1)} on ${JSON.stringify(paper)}`);
        break;
      }
    }
  }
  fs.mkdirSync(path.join(__dirname, "out"), { recursive: true });
  const name = typeof paper === "string" ? paper : "custom";
  fs.writeFileSync(path.join(__dirname, "out", `shirt-${name}.pdf`), pdf);
}

const summary = [
  `cases ${count}`,
  `fails ${fails.length}`,
  ...notes,
  ...fails.slice(0, 40),
].join("\n");
fs.writeFileSync(path.join(__dirname, "out", "summary.txt"), summary);
console.log(summary);
if (fails.length) process.exit(1);

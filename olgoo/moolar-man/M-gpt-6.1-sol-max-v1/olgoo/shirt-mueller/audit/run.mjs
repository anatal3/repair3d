#!/usr/bin/env node
/**
 * Independent shirt audit. Run from the project root:
 *   node olgoo/shirt-mueller/audit/run.mjs
 * Measurements below do NOT import bezier/pathLen/sectionWidth or trust live audit flags.
 * They integrate and intersect the actual exported net paths independently.
 * PDF validation decodes the generated PDF itself, not only the tile planner.
 */
import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { PDFDocument, PDFName, PDFArray, PDFRawStream, PDFDict, decodePDFRawStream } from "pdf-lib";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, "../../.."), OUT = path.join(HERE, "out");
await mkdir(OUT, { recursive: true });
await build({ stdin: { contents: `export * from './src/core/fields'; export * from './src/core/draft'; export * from './src/core/seam'; export * from './src/core/scene'; export * from './src/core/audit'; export * from './src/export/pdf'; export * from './src/export/svg';`, resolveDir: path.resolve(HERE, ".."), loader: "ts" }, bundle: true, platform: "node", format: "cjs", outfile: path.join(OUT, "engine.cjs"), logLevel: "silent" });
const engine = createRequire(import.meta.url)(path.join(OUT, "engine.cjs"));
const started = Date.now(), failures = [], cases = [], pdfResults = [], maxErrors = {}, result = { geometryCases: 0, geometryAssertions: 0, tilePlans: 0, pdfDocuments: 0, pdfPages: 0, pdfAssertions: 0, guardAssertions: 0 };
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function point(s, t) { if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t }; const q = 1 - t; return { x: q ** 3 * s.a.x + 3 * q * q * t * s.c1.x + 3 * q * t * t * s.c2.x + t ** 3 * s.b.x, y: q ** 3 * s.a.y + 3 * q * q * t * s.c1.y + 3 * q * t * t * s.c2.y + t ** 3 * s.b.y }; }
function speed(s, t) { const q = 1 - t; return Math.hypot(3 * q * q * (s.c1.x - s.a.x) + 6 * q * t * (s.c2.x - s.c1.x) + 3 * t * t * (s.b.x - s.c2.x), 3 * q * q * (s.c1.y - s.a.y) + 6 * q * t * (s.c2.y - s.c1.y) + 3 * t * t * (s.b.y - s.c2.y)); }
function length(segments) { return segments.reduce((sum, s) => { if (s.k === "L") return sum + distance(s.a, s.b); const n = 512; let v = speed(s, 0) + speed(s, 1); for (let i = 1; i < n; i++) v += speed(s, i / n) * (i % 2 ? 4 : 2); return sum + v / (3 * n); }, 0); }
function flatten(segments, count = 64) { const out = []; for (const s of segments) { const n = s.k === "L" ? 1 : count; for (let i = 0; i <= n; i++) { const p = point(s, i / n); if (!out.length || distance(out[out.length - 1], p) > 1e-8) out.push(p); } } if (out.length > 1 && distance(out[0], out[out.length - 1]) < 1e-8) out.pop(); return out; }
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
const on = (a, b, p) => Math.abs(cross(a, b, p)) < 1e-7 && p.x >= Math.min(a.x, b.x) - 1e-8 && p.x <= Math.max(a.x, b.x) + 1e-8 && p.y >= Math.min(a.y, b.y) - 1e-8 && p.y <= Math.max(a.y, b.y) + 1e-8;
function intersects(poly) { const n = poly.length; for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; for (let j = i + 2; j < n; j++) { if ((j + 1) % n === i) continue; const c = poly[j], d = poly[(j + 1) % n]; if (Math.max(a.x, b.x) < Math.min(c.x, d.x) - 1e-8 || Math.max(c.x, d.x) < Math.min(a.x, b.x) - 1e-8 || Math.max(a.y, b.y) < Math.min(c.y, d.y) - 1e-8 || Math.max(c.y, d.y) < Math.min(a.y, b.y) - 1e-8) continue; if ((cross(a, b, c) * cross(a, b, d) < -1e-12 && cross(c, d, a) * cross(c, d, b) < -1e-12) || on(a, b, c) || on(a, b, d) || on(c, d, a) || on(c, d, b)) return true; } } return false; }
function inside(poly, p) { let yes = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[j], b = poly[i]; if (on(a, b, p)) return true; if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) yes = !yes; } return yes; }
function section(outline, y) { const xs = []; for (const s of outline) { const n = s.k === "L" ? 1 : 256; let a = point(s, 0); for (let i = 1; i <= n; i++) { const b = point(s, i / n); if (Math.abs(a.y - y) < 1e-8) xs.push(a.x); if ((a.y < y && b.y >= y) || (a.y > y && b.y <= y)) xs.push(a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)); a = b; } if (Math.abs(s.b.y - y) < 1e-8) xs.push(s.b.x); } assert(xs.length, "Horizontal section missing"); return Math.max(...xs.map(Math.abs)); }
function along(segments, target) { let prefix = 0, best = Infinity, answer = 0; for (const s of segments) { const n = s.k === "L" ? 1 : 2048; let a = point(s, 0); for (let i = 1; i <= n; i++) { const b = point(s, i / n), dx = b.x - a.x, dy = b.y - a.y, l = distance(a, b), t = Math.max(0, Math.min(1, ((target.x - a.x) * dx + (target.y - a.y) * dy) / (l * l || 1))), q = { x: a.x + dx * t, y: a.y + dy * t }, d = distance(q, target); if (d < best) { best = d; answer = prefix + t * l; } prefix += l; a = b; } } return answer; }
function ok(value, message) { result.geometryAssertions++; assert(value, message); }
function near(id, measured, target, tolerance = 0.1) { const error = Math.abs(measured - target); maxErrors[id] = Math.max(maxErrors[id] || 0, error); ok(Number.isFinite(error) && error <= tolerance, `${id}: actual=${measured}, expected=${target}, error=${error}`); }
const geometry = (project, draft, cuts) => {
  const pieces = Object.fromEntries(draft.pieces.map(p => [p.id, p])), { m, p } = project;
  const edge = (id, key) => { assert(pieces[id]?.edges[key], `Missing edge ${id}/${key}`); return pieces[id].edges[key]; };
  const guide = (id, key) => { const g = pieces[id].guides.find(g => g.id === key); assert(g, `Missing guide ${id}/${key}`); return g.segs; };
  ok(draft.pieces.length === (project.pocketEnabled ? 13 : 12), "Data-driven piece roster is incomplete");
  ok(new Set(draft.pieces.map(p => p.id)).size === draft.pieces.length, "Duplicate piece identifiers");
  for (const [level, target] of [["chest", m.chest + 2 * p.chest_half_ease], ["waist", m.waist + p.waist_ease], ["hip", m.hip + p.hip_ease]]) {
    const y = guide("back", level)[0].a.y;
    near(level, 2 * section(pieces.back.outline, y) + section(pieces.front_left.outline, y) + section(pieces.front_right.outline, y), target);
  }
  near("halfEase", length(guide("back", "bw")) + length(guide("back", "scye_back")) + length(guide("front_left", "cw")) + length(guide("front_left", "scye_front")) - m.chest / 2, p.chest_half_ease);
  near("abdomen", length(guide("front_left", "abdomen")), Math.max(m.waist / 4 - p.abdomen_deduction, length(guide("front_left", "cw"))), 0.05);
  near("frontBalance", length(edge("front_left", "placket_attach")) + edge("front_left", "neckline")[0].a.y - m.shirt_length, m.front_waist_length - m.back_waist_length, 0.05);
  const frontArm = length(edge("front_left", "armhole")), backArm = length([...edge("yoke", "armhole"), ...edge("back", "armhole")]);
  const neck = length(edge("yoke", "neckline")) + length(edge("front_left", "neckline"));
  near("collarBody", length(edge("collar_stand", "body_attach")), neck, 0.2);
  near("collarFall", length(edge("collar", "stand_attach")), length(edge("collar_stand", "collar_attach")), 0.1);
  near("cap", length([...edge("sleeve", "cap_front"), ...edge("sleeve", "cap_back")]), frontArm + backArm + p.cap_ease, 0.1);
  near("capFront", length(edge("sleeve", "cap_front")), frontArm + p.cap_ease * p.cap_front_ease_share, 0.1);
  near("capBack", length(edge("sleeve", "cap_back")), backArm + p.cap_ease * (1 - p.cap_front_ease_share), 0.1);
  const measuredHeight = edge("sleeve", "cap_front")[0].a.y - edge("sleeve", "cap_front").at(-1).b.y;
  near("capHeight", measuredHeight, (frontArm + backArm) / 3 - p.cap_subtract, 0.02);
  const sleeve = pieces.sleeve, intake = sleeve.marks.filter(mark => mark.type === "pleat").reduce((s, mark) => s + distance(mark.segs[0].a, mark.segs[1].a), 0);
  near("cuff", length(edge("sleeve", "opening")) - intake, length(edge("cuff", "attach")), 0.1);
  near("cuffWrist", length(edge("cuff", "attach")), m.wrist_girth + p.cuff_ease, 0.02);
  const cuffButton = pieces.cuff.marks.find(mark => mark.type === "button").segs[0], cuffHole = pieces.cuff.marks.find(mark => mark.type === "buttonhole").segs[0];
  near("closedCuff", Math.abs((cuffHole.a.x + cuffHole.b.x - cuffButton.a.x - cuffButton.b.x) / 2), m.wrist_girth + p.cuff_ease, 0.02);
  const standHole = pieces.collar_stand.marks.find(mark => mark.type === "buttonhole").segs[0];
  near("standClosureCF", (standHole.a.x + standHole.b.x) / 2, edge("collar_stand", "body_attach").at(-1).b.x, 0.02);
  ok(length(guide("sleeve", "bicep")) >= m.bicep_girth + p.bicep_ease - 0.1, "Actual bicep width below target");
  ok(Math.abs(edge("sleeve", "cap_front")[0].a.x) < Math.abs(edge("sleeve", "cap_back").at(-1).b.x) - 0.02, "Sleeve front not narrower than back");
  ok(neck * 2 >= m.neck_girth + p.neck_min_ease - 0.1, "Actual neckline has insufficient neck clearance");
  const pairs = [["back", "side", "front_left", "side"], ["back", "side", "front_right", "side"], ["yoke", "shoulder", "front_left", "shoulder"], ["yoke", "shoulder", "front_right", "shoulder"], ["yoke", "yoke", "back", "yoke"], ["sleeve", "underarm_front", "sleeve", "underarm_back"], ["placket_left", "attach", "front_left", "placket_attach"], ["placket_right", "attach", "front_right", "placket_attach"], ["tower_placket", "slit_attach", "sleeve", "slit"], ["underplacket", "slit_attach", "sleeve", "slit"]];
  for (const [a, ae, b, be] of pairs) near("pairedSeam", length(edge(a, ae)), length(edge(b, be)), 0.1);
  const fn = pieces.front_left.notches.find(n => n.id === "front"), sf = sleeve.notches.find(n => n.id === "front"), bn = [...pieces.back.notches, ...pieces.yoke.notches].find(n => n.id === "back"), sb = sleeve.notches.find(n => n.id === "back");
  ok(fn && sf && bn && sb, "Missing sleeve pitch notches");
  near("frontNotch", frontArm - along(edge("front_left", "armhole"), fn.p), along(edge("sleeve", "cap_front"), sf.p), 0.025);
  near("backNotch", backArm - along([...edge("yoke", "armhole"), ...edge("back", "armhole")], bn.p), length(edge("sleeve", "cap_back")) - along(edge("sleeve", "cap_back"), sb.p), 0.025);
  for (const piece of draft.pieces) {
    ok(piece.outline.every((s, i) => distance(s.b, piece.outline[(i + 1) % piece.outline.length].a) < 1e-7), `Disconnected outline ${piece.id}`);
    const ring = flatten(piece.outline, 80);
    ok(ring.every(p => Number.isFinite(p.x) && Number.isFinite(p.y)) && !intersects(ring), `Self-intersection in ${piece.id}`);
    ok(piece.cut > 0 && piece.grain && piece.name && piece.code, `Missing production metadata ${piece.id}`);
    for (const mark of piece.marks.filter(mark => ["button", "buttonhole", "slit"].includes(mark.type))) ok(flatten(mark.segs, 64).every(q => inside(ring, q)), `Functional mark outside ${piece.id}/${mark.id}`);
    if (project.seamEnabled) {
      ok(cuts[piece.id]?.paths.length === 1, `Cut line split ${piece.id}`);
      const cut = flatten(cuts[piece.id].paths[0]);
      ok(!intersects(cut), `Cut-line self-intersection ${piece.id}`);
      ok(ring.every(q => inside(cut, q)), `Cut line does not contain net geometry ${piece.id}`);
      if (piece.foldX !== undefined) ok(cut.every(q => q.x >= piece.foldX - 0.001), `Allowance on closed fold ${piece.id}`);
    }
  }
  if (pieces.pocket) { const anchor = pieces.front_left.marks.find(mark => mark.id === "pocket-position").segs[1].a; ok(flatten(pieces.pocket.outline).every(q => inside(flatten(pieces.front_left.outline, 128), { x: q.x + anchor.x, y: q.y + anchor.y })), "Pocket outside front"); }
  ok(pieces.front_left.marks.some(m => m.type === "buttonhole") && !pieces.front_left.marks.some(m => m.type === "button"), "Wrong wearer-left closure");
  ok(pieces.front_right.marks.some(m => m.type === "button") && !pieces.front_right.marks.some(m => m.type === "buttonhole"), "Wrong wearer-right closure");
};
function coveredRect(rect, tiles) {
  const xs = [...new Set([rect.x0, rect.x1, ...tiles.flatMap(t => [Math.max(rect.x0, t.x), Math.min(rect.x1, t.x + t.w)])].filter(x => x >= rect.x0 && x <= rect.x1))].sort((a, b) => a - b);
  const ys = [...new Set([rect.y0, rect.y1, ...tiles.flatMap(t => [Math.max(rect.y0, t.y), Math.min(rect.y1, t.y + t.h)])].filter(y => y >= rect.y0 && y <= rect.y1))].sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) for (let j = 1; j < ys.length; j++) { const x = (xs[i] + xs[i - 1]) / 2, y = (ys[j] + ys[j - 1]) / 2; assert(tiles.some(t => x >= t.x - 1e-6 && x <= t.x + t.w + 1e-6 && y >= t.y - 1e-6 && y <= t.y + t.h + 1e-6), "An interior area of the piece bounding box is missing from tile union"); }
}
const paperList = ["A4", "A3", { w: 500, h: 700 }, { w: 148, h: 210 }, { w: 210, h: 148 }];
function checkPlans(scene, project) { for (const paper of paperList) { const settings = { paper, margin: 10, overlap: 10, guides: false }, plans = engine.planTiles(scene, project.pocketEnabled ? engine.PIECE_DEFINITIONS.map(p => p.id) : engine.PIECE_DEFINITIONS.filter(p => p.id !== "pocket").map(p => p.id), settings); for (const plan of plans) { coveredRect(plan.box, plan.tiles.map(t => ({ x: t.ox, y: t.oy, w: plan.usableW, h: plan.usableH }))); result.tilePlans++; } } }
const add = (name, project, standard = false) => cases.push({ name, project, standard });
for (const table of ["A", "B"]) for (const size of engine.SIZES) for (const fit of ["slim", "regular", "loose"]) for (const seam of [false, true]) { const p = engine.createProject(table, size, fit); p.seamEnabled = seam; add(`${table}-${size}-${fit}-${seam ? "cut" : "net"}`, p, true); }
for (const table of ["A", "B"]) for (const chest of [111.9, 111.999, 112, 112.001, 112.1]) for (const fit of ["slim", "regular", "loose"]) for (const seam of [false, true]) { const p = engine.createProject(table, 50, fit); p.m.chest = chest; p.seamEnabled = seam; add(`threshold-${table}-${chest}-${fit}-${seam}`, p); }
for (const table of ["A", "B"]) for (const fit of ["slim", "regular", "loose"]) for (const balance of [0, 2]) for (const seam of [false, true]) { const p = engine.createProject(table, 50, fit); p.m.waist = 112; p.m.hip = 116; p.m.front_waist_length += balance; p.seamEnabled = seam; add(`belly-${table}-${fit}-balance${balance}-${seam}`, p); }
for (const table of ["A", "B"]) for (const fit of ["slim", "regular", "loose"]) { const p = engine.createProject(table, 50, fit); p.m.waist = 100; p.m.measured_scye_depth = 23; p.m.measured_back_width = 40; p.seamEnabled = true; add(`measured-stocky-${table}-${fit}`, p); }
for (const fit of ["slim", "regular", "loose"]) { const p = engine.createProject("B", 54, fit); p.pocketEnabled = false; p.seamEnabled = true; add(`no-pocket-${fit}`, p); }
for (const [table, size] of [["A", 50], ["B", 64]]) for (const fit of ["slim", "regular", "loose"]) for (const [cuffOverlap, frontOverlap] of [[1.5, 1], [4, 2]]) { const p = engine.createProject(table, size, fit); p.p.cuff_overlap = cuffOverlap; p.p.overlap = frontOverlap; p.seamEnabled = true; add(`closure-boundary-${table}-${size}-${fit}-${cuffOverlap}`, p); }
const standardA50 = engine.standardMeasures("A", 50), standardB50 = engine.standardMeasures("B", 50), standardA64 = engine.standardMeasures("A", 64), standardB64 = engine.standardMeasures("B", 64);
assert.deepEqual([standardA50.height, standardA50.chest, standardA50.waist, standardA50.hip, standardA50.sleeve_length], [177, 100, 90, 102, 64]);
assert.deepEqual([standardB50.height, standardB50.chest, standardB50.waist, standardB50.hip, standardB50.neck_girth, standardB50.neckline_girth, standardB50.sleeve_length], [179, 100, 90, 102, 40, 43.5, 64]);
assert.deepEqual([standardA64.height, standardA64.waist, standardA64.hip], [192, 126, 132]); assert.deepEqual([standardB64.height, standardB64.waist, standardB64.hip], [184, 125, 123]);
const below = engine.rawWidths(112), above = engine.rawWidths(112.000001);
assert(Math.abs((above.back - below.back) - 0.3) < 1e-6); assert(Math.abs((above.front - below.front) + 0.3) < 1e-6);
for (const c of [111.9, 112, 112.1, 128]) { const w = engine.rawWidths(c); assert(Math.abs(w.back + w.scye + w.front - c / 2) < 1e-9); }
for (const item of cases) {
  try {
    const draft = engine.draftShirt(item.project), cuts = engine.allCutLines(draft.pieces, item.project), scene = engine.buildScene(draft, cuts);
    geometry(item.project, draft, cuts); checkPlans(scene, item.project);
    const live = engine.auditDraft(draft, cuts); assert(live.canExport, `Live audit must not disagree with independent checks: ${live.rows.filter(r => r.level === "bad").map(r => r.id).join(",")}`);
    item.draft = draft; item.cuts = cuts; item.scene = scene; item.live = live; result.geometryCases++;
  } catch (e) { failures.push({ case: item.name, stage: "geometry", message: String(e.message) }); }
}
console.log(`Geometry: ${result.geometryCases}/${cases.length} cases passed; ${result.geometryAssertions} independent assertions.`);
function rawStream(context, ref) { const obj = context.lookup(ref); if (obj instanceof PDFArray) return [...Array(obj.size()).keys()].map(i => rawStream(context, obj.get(i))).join("\n"); assert(obj instanceof PDFRawStream, "Expected a PDF content stream"); return new TextDecoder().decode(decodePDFRawStream(obj).decode()); }
function matrixProduct(a, b) { return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]]; }
function drawnPoints(content) {
  const tokens = content.replace(/%[^\n]*/g, "").match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?|\/[A-Za-z_0-9]+|[A-Za-z*]+|[\[\]]/g) || [], out = [], stack = [], values = [];
  let matrix = [1, 0, 0, 1, 0, 0], previous = { x: 0, y: 0 };
  const transform = p => ({ x: matrix[0] * p.x + matrix[2] * p.y + matrix[4], y: matrix[1] * p.x + matrix[3] * p.y + matrix[5] });
  const push = (x, y) => out.push(transform({ x, y }));
  for (const token of tokens) {
    if (/^[-+]?\d|^\./.test(token)) { values.push(Number(token)); continue; }
    if (token.startsWith("/")) continue;
    if (token === "q") stack.push([...matrix]);
    else if (token === "Q") matrix = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (token === "cm") matrix = matrixProduct(matrix, values.slice(-6));
    else if (token === "m" || token === "l") { const v = values.slice(-2); push(v[0], v[1]); previous = { x: v[0], y: v[1] }; }
    else if (token === "c") { const v = values.slice(-6), s = { k: "C", a: previous, c1: { x: v[0], y: v[1] }, c2: { x: v[2], y: v[3] }, b: { x: v[4], y: v[5] } }; for (let i = 0; i <= 24; i++) { const p = point(s, i / 24); push(p.x, p.y); } previous = s.b; }
    else if (token === "re") { const [x, y, w, h] = values.slice(-4); push(x, y); push(x + w, y); push(x + w, y + h); push(x, y + h); }
    values.length = 0;
  }
  return out;
}
function netCommands(content) { const match = content.match(/\/Layer_net BMC\n([\s\S]*?)\nEMC/); assert(match, "Missing actual net path in PDF form"); return match[1].split("\n").map(line => line.trim()).filter(line => / [mlc]$/.test(line)).map(line => ({ op: line.at(-1), v: line.slice(0, -1).trim().split(/\s+/).map(Number) })); }
function pdfAssert(value, message) { result.pdfAssertions++; assert(value, message); }
async function inspectPdf(bytes, item, paper) {
  const doc = await PDFDocument.load(bytes), pages = doc.getPages(), [w, h] = typeof paper === "string" ? paper === "A4" ? [210, 297] : [297, 420] : [paper.w, paper.h], k = 72 / 25.4;
  const first = rawStream(doc.context, pages[0].node.get(PDFName.of("Contents"))), manifest = JSON.parse(first.match(/%OLGOO_MANIFEST (.*)/)?.[1] || "null");
  pdfAssert(manifest && manifest.pages === pages.length, "PDF manifest/page count mismatch");
  pdfAssert(manifest.pieces.length === item.draft.pieces.length, "A selected piece is missing from actual PDF manifest");
  const calibration = first.match(/\/CalibrationSquare BMC\n([^]*?)\nEMC/);
  pdfAssert(!!calibration && /20 36 100 100 re S/.test(calibration[1]), "Actual PDF calibration square is not 100mm by 100mm");
  const pageMatrix = first.match(/q\n([\d.e+-]+) 0 0 ([\d.e+-]+) 0 ([\d.e+-]+) cm/);
  pdfAssert(pageMatrix && Math.abs(Number(pageMatrix[1]) - k) < 1e-10 && Math.abs(Number(pageMatrix[2]) + k) < 1e-10, "Actual PDF page scale is not exactly mm-to-points");
  const byPiece = new Map(), formInfo = new Map();
  for (let i = 0; i < pages.length; i++) {
    const page = pages[i], size = page.getSize(); pdfAssert(Math.abs(size.width - w * k) < 0.001 && Math.abs(size.height - h * k) < 0.001, "Wrong physical PDF MediaBox");
    const content = rawStream(doc.context, page.node.get(PDFName.of("Contents")));
    const root = content.match(/q\n([\d.e+-]+) 0 0 ([\d.e+-]+) 0 ([\d.e+-]+) cm/);
    pdfAssert(root && Math.abs(Number(root[1]) - k) < 1e-10 && Math.abs(Number(root[2]) + k) < 1e-10, "Tile changed physical scale");
    if (i < 2) { const pts = drawnPoints(content); pdfAssert(pts.every(p => p.x >= -0.2 && p.x <= w * k + 0.2 && p.y >= -0.2 && p.y <= h * k + 0.2), `Cover page content is cropped on ${w}×${h}`); continue; }
    const meta = JSON.parse(content.match(/%OLGOO_TILE (.*)/)?.[1] || "null"); pdfAssert(meta && meta.page === i + 1 && manifest.pieces.includes(meta.piece), "Actual tile identity is wrong");
    const clip = content.match(/q\n([-\d.]+) ([-\d.]+) ([-\d.]+) ([-\d.]+) re W n\n1 0 0 1 ([-\d.]+) ([-\d.]+) cm\n\/P Do\nQ/);
    pdfAssert(clip, "Tile does not invoke its piece under the expected exact translation and clipping");
    const [cx, cy, cw, ch, tx, ty] = clip.slice(1).map(Number), tile = { x: cx - tx, y: cy - ty, w: cw, h: ch };
    pdfAssert(Math.abs(tile.x - meta.ox) < 0.001 && Math.abs(tile.y - meta.oy) < 0.001 && Math.abs(cw - meta.width) < 0.001 && Math.abs(ch - meta.height) < 0.001, "Tile metadata disagrees with actual PDF clipping transform");
    byPiece.set(meta.piece, [...(byPiece.get(meta.piece) || []), tile]);
    if (!formInfo.has(meta.piece)) {
      const resources = page.node.Resources(), xobj = resources.lookup(PDFName.of("XObject"), PDFDict), form = doc.context.lookup(xobj.get(PDFName.of("P")));
      pdfAssert(form instanceof PDFRawStream, "Missing actual piece form");
      const text = rawStream(doc.context, xobj.get(PDFName.of("P"))), commands = netCommands(text), piece = item.draft.pieces.find(p => p.id === meta.piece), expected = [];
      let previous;
      for (const s of piece.outline) { if (!previous || distance(previous, s.a) > 1e-7) expected.push({ op: "m", v: [s.a.x * 10, s.a.y * 10] }); expected.push(s.k === "L" ? { op: "l", v: [s.b.x * 10, s.b.y * 10] } : { op: "c", v: [s.c1.x * 10, s.c1.y * 10, s.c2.x * 10, s.c2.y * 10, s.b.x * 10, s.b.y * 10] }); previous = s.b; }
      pdfAssert(commands.length === expected.length && commands.every((c, n) => c.op === expected[n].op && c.v.every((v, j) => Math.abs(v - expected[n].v[j]) <= 0.00051)), "Actual PDF net geometry differs from drafted piece");
      const bb = form.dict.lookup(PDFName.of("BBox"), PDFArray).asArray().map(n => n.asNumber()), rect = { x0: bb[0], y0: bb[1], x1: bb[2], y1: bb[3] }, points = drawnPoints(text);
      pdfAssert(points.length > 10 && points.every(p => p.x >= rect.x0 - 0.01 && p.x <= rect.x1 + 0.01 && p.y >= rect.y0 - 0.01 && p.y <= rect.y1 + 0.01), `Actual form BBox crops a stroke or Persian glyph in ${meta.piece}`);
      formInfo.set(meta.piece, { rect, points });
    }
  }
  for (const id of manifest.pieces) { pdfAssert(byPiece.has(id) && formInfo.has(id), `Missing actual pages for ${id}`); const info = formInfo.get(id), tiles = byPiece.get(id); coveredRect(info.rect, tiles); pdfAssert(info.points.every(p => tiles.some(t => p.x >= t.x - 0.01 && p.x <= t.x + t.w + 0.01 && p.y >= t.y - 0.01 && p.y <= t.y + t.h + 0.01)), `Actual PDF tiles omit geometry/text of ${id}`); }
  result.pdfDocuments++; result.pdfPages += pages.length; return pages.length;
}
const pdfCases = cases.filter(c => c.standard && c.project.seamEnabled && c.live?.canExport);
for (const [i, item] of pdfCases.entries()) {
  for (const paper of ["A4", "A3", { w: 500, h: 700 }]) {
    try {
      const settings = { paper, overlap: 10, margin: 10, guides: false }, bytes = await engine.exportPdf(item.draft, item.scene, item.live, item.draft.pieces.map(p => p.id), settings), pages = await inspectPdf(bytes, item, paper);
      pdfResults.push({ case: item.name, paper: typeof paper === "string" ? paper : "500x700", pages, bytes: bytes.length });
      if (item.name === "A-50-regular-cut") await writeFile(path.join(OUT, `shirt-A50-regular-${typeof paper === "string" ? paper : "500x700"}.pdf`), bytes);
    } catch (e) { failures.push({ case: item.name, stage: "pdf", paper, message: String(e.message) }); }
  }
  if ((i + 1) % 11 === 0) console.log(`PDF: ${i + 1}/${pdfCases.length} standard cases inspected.`);
}
const sample = cases.find(c => c.name === "A-50-regular-cut" && c.live?.canExport);
if (sample) {
  for (const paper of [{ w: 148, h: 210 }, { w: 210, h: 148 }]) try { const bytes = await engine.exportPdf(sample.draft, sample.scene, sample.live, sample.draft.pieces.map(p => p.id), { paper, overlap: 10, margin: 10, guides: true }); await inspectPdf(bytes, sample, paper); await writeFile(path.join(OUT, `shirt-small-${paper.w}x${paper.h}.pdf`), bytes); } catch(e) { failures.push({ case: "small-paper", stage: "pdf", paper, message: e.message }); }
  const svg = engine.exportSvg(sample.draft, sample.scene, sample.live, sample.draft.pieces.map(p => p.id));
  assert(/width="[\d.]+mm" height="[\d.]+mm"/.test(svg) && svg.includes('id="calibration-100mm"') && !svg.includes('<script'), "SVG scale/calibration/safety");
  await writeFile(path.join(OUT, "shirt-A50-regular.svg"), svg);
  const guard = (fn, message) => { assert.throws(fn, undefined, message); result.guardAssertions++; };
  const corrupt = structuredClone(sample.draft); corrupt.pieces.find(p => p.id === "front_left").outline[0].b.x += 2;
  guard(() => engine.exportSvg(corrupt, sample.scene, sample.live, ["front_left"]), "Stale audit must not allow corrupted geometry");
  const scene = structuredClone(sample.scene); scene.local.back = scene.local.back.filter(it => it.layer !== "net");
  guard(() => engine.exportSvg(sample.draft, scene, sample.live, ["back"]), "Missing scene geometry must be blocked");
  guard(() => engine.exportSvg(sample.draft, sample.scene, sample.live, [], undefined), "Empty selection");
  guard(() => engine.exportSvg(sample.draft, sample.scene, sample.live, ["back"], ["labels"]), "Mandatory print layers");
  guard(() => engine.planTiles(sample.scene, ["back"], { paper: { w: 100, h: 100 }, margin: 10, overlap: 10 }), "Invalid paper");
  guard(() => engine.planTiles(sample.scene, ["back"], { paper: "A4", margin: 10, overlap: 31 }), "Invalid overlap");
  const invalid = structuredClone(sample.project); invalid.m.chest = NaN; guard(() => engine.validateProject(invalid), "Nonfinite measure");
  const stringValue = structuredClone(sample.project); stringValue.p.cap_ease = "0.5"; guard(() => engine.validateProject(stringValue), "String input");
  const short = structuredClone(sample.project); short.m.shirt_length = 60; const sd = engine.draftShirt(short), sa = engine.auditDraft(sd, engine.allCutLines(sd.pieces, short)); assert(!sa.canExport, "Bad vertical proportions were allowed"); result.guardAssertions++;
}
const allSource = (await Promise.all(["fields.ts", "draft.ts", "steps.ts"].map(name => readFile(path.join(HERE, "../src/core", name), "utf8")))).join("\n");
assert(!/DART_TABLE|dartFromTable|bust_point|bustDart|cup_size|sbp|\bbps\b/.test(allSource), "A women’s drafting rule survived");
const report = { generatedAt: new Date().toISOString(), durationSeconds: (Date.now() - started) / 1000, status: failures.length ? "failed" : "passed", ...result, totalGeometryCases: cases.length, maxErrorsCm: maxErrors, threshold112: { at112: below, above112: above, backJump: above.back - below.back, frontJump: above.front - below.front, policy: "literal piecewise formulas, no silent smoothing" }, pdfResults, failures, limitations: ["Independent path lengths use composite Simpson integration (512 subintervals); net self-intersection uses 80 samples per cubic. Cut lines are actual offset polygon edges.", "PDF tests inspect physical units, actual curve operators, Form BBox, calibration and complete tile-union coverage. No physical printer or paper measurements were performed.", "Toile, fit, fabric behaviour, true p.49 Müller coordinates, official belly block, complete placket folding and tower-placket sewing remain unverified.", "Hip ease is an editable engineering choice, not a verified universal Müller minimum."] };
await writeFile(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, pdfResults: `${pdfResults.length} entries in audit/out/report.json`, failures: failures.slice(0, 20) }, null, 2));
if (failures.length) process.exitCode = 1;

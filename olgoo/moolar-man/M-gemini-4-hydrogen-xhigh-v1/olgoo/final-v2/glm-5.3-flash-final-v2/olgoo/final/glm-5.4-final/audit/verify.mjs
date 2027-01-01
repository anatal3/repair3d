// Measurements on one bundled source tree:  node audit/verify.mjs [final|base|old|mut-<id>] [--only=a,b]
import { readPdf, paths, flatten, dseg, PT } from "./pdfread.mjs";
import { inflateSync } from "node:zlib";

const name = process.argv[2] || "final";
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "--only=").slice(7).split(",").filter(Boolean);
const L = await import(`../.audit-build/${name}.mjs`);
const { draft, fields, scene, seam, audit, pdf, bezier, outline, format } = L;

const results = [];
let fails = 0;
const t = (id, ok, msg) => {
  results.push({ id, ok, msg });
  console.log(`${ok ? "PASS" : "FAIL"} ${id}: ${msg}`);
  if (!ok) fails++;
};
const run = async (id, fn) => {
  if (only.length && !only.includes(id)) return;
  try {
    await fn();
  } catch (e) {
    t(id, false, "exception: " + (e && e.stack ? e.stack.split("\n").slice(0, 3).join(" | ") : e));
  }
};

const M0 = fields.DEFAULT_M;
const E0 = fields.DEFAULT_E;
const S0 = fields.DEFAULT_S;
const PIECES = ["back", "front", "sleeve"];
const ALL = ["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula", "seam"];
let seed = 20261227;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const r1 = (v) => Math.round(v * 10) / 10;
const jitter = (pct) => {
  const M = {};
  for (const k in M0) M[k] = M0[k] === null ? null : r1(M0[k] * (1 + (rnd() * 2 - 1) * pct));
  return M;
};
const size = (p) => (typeof p === "string" ? pdf.PAPER[p] : [p.w, p.h]);
const SEAM = { on: true, main: 1.5, curve: 1, hem: 3 };

async function gen(lib, M, E, S, paper, o = {}) {
  const d = lib.draft.buildDraft(M, E, S);
  const sc = lib.scene.buildScene(d);
  const a = lib.audit.auditDraft(d, sc);
  const layers = new Set(o.layers ?? ALL);
  const pieces = o.pieces ?? PIECES;
  return lib.pdf.makePdf({ draft: d, scene: sc, audit: a, title: o.title ?? "الگوی آزمون", client: o.client ?? "", date: "۱ دی ۱۴۰۵", paper, pieces, layers });
}
const make = async (M, E, S, paper, o = {}) => {
  const d = draft.buildDraft(M, E, S);
  const sc = scene.buildScene(d);
  const a = audit.auditDraft(d, sc);
  const layers = new Set(o.layers ?? ALL);
  const pieces = o.pieces ?? PIECES;
  const bytes = await gen(L, M, E, S, paper, o);
  return { d, sc, a, bytes, plans: pdf.planTiles(sc, pieces, layers, paper) };
};

const PAPERS = [["A4"], ["A3"], [{ w: 148, h: 210 }], [{ w: 210, h: 148 }], [{ w: 215.9, h: 279.4 }], [{ w: 300, h: 200 }], [{ w: 182, h: 257 }], [{ w: 210, h: 297 }], [{ w: 297, h: 420 }], [{ w: 1000, h: 700 }], [{ w: 5000, h: 5000 }]];
while (PAPERS.length < 25) {
  const a = r1(148 + rnd() * 400);
  PAPERS.push([{ w: a, h: r1(Math.max(a, 210) + rnd() * 900) }]);
}

// 1. every page is exactly the entered size
await run("pagesize", async () => {
  let worst = 0; let pages = 0; let turnedSheets = 0; for (const [p] of PAPERS) {
    const r = await make(M0, E0, S0, p);
    const doc = readPdf(r.bytes);
    const [pw, ph] = size(p);
    if (doc.pages.length !== pdf.pageCount(r.plans, p)) throw new Error(`page count ${doc.pages.length} != ${pdf.pageCount(r.plans, p)} at ${pw}x${ph}`);
    const mayTurn = typeof p === "string"; // A4 and A3 sheets may be turned for one piece; custom paper never is
    for (const pg of doc.pages) {
      pages++;
      const w = pg.w / PT, h = pg.h / PT;
      const turned = mayTurn && Math.abs(w - ph) < 0.001 && Math.abs(h - pw) < 0.001;
      if (turned) turnedSheets++;
      worst = Math.max(worst, Math.abs(w - (turned ? ph : pw)), Math.abs(h - (turned ? pw : ph)));
    }
  }
  t("pagesize", worst < 0.001, `${pages} pages in ${PAPERS.length} PDFs (A4, A3, ${PAPERS.length - 2} custom sizes 148x210 to 5000x5000); largest deviation from the entered size ${worst.toExponential(2)} mm; A4/A3 sheets turned for a piece ${turnedSheets}, custom sheets turned 0`);
});

// 2. 100 mm square and 50 mm ruler are true; pattern and calibration pages are never scaled
await run("scale", async () => {
  let sqErr = 0;
  let rulErr = 0;
  let tiles = 0;
  let bad = 0;
  let scaled = 0;
  const flow = /q 0\.\d{6} 0 0 0\.\d{6} [-\d.]+ 0 cm\nq [\d.]+ 0 0 -[\d.]+/;
  for (const [p] of PAPERS.slice(0, 16)) {
    const r = await make(M0, E0, S0, p);
    const doc = readPdf(r.bytes);
    const sq = paths(doc.pages[0].content).rects.filter(([a, b]) => Math.abs(b[0] - a[0] - 100) < 0.01 && Math.abs(Math.abs(b[1] - a[1]) - 100) < 0.01);
    if (sq.length !== 1) bad++;
    else sqErr = Math.max(sqErr, Math.abs(sq[0][1][0] - sq[0][0][0] - 100), Math.abs(Math.abs(sq[0][1][1] - sq[0][0][1]) - 100));
    if (flow.test(doc.pages[0].content)) scaled++;
    for (const pg of doc.pages) {
      if (!pg.form) continue;
      tiles++;
      const rulers = paths(pg.content).lines.filter((ln) => ln.length === 2 && Math.abs(ln[0][1] - ln[1][1]) < 1e-9 && Math.abs(Math.abs(ln[1][0] - ln[0][0]) - 50) < 0.01);
      if (rulers.length !== 1) bad++;
      else rulErr = Math.max(rulErr, Math.abs(Math.abs(rulers[0][1][0] - rulers[0][0][0]) - 50));
      if (flow.test(pg.content)) scaled++;
    }
  }
  t("scale", bad === 0 && sqErr < 0.001 && rulErr < 0.001 && scaled === 0, `100x100 mm square on 16 first pages: largest error ${sqErr.toExponential(1)} mm; 50 mm ruler on ${tiles} pattern pages: largest error ${rulErr.toExponential(1)} mm; pages with a missing square or ruler ${bad}; scaled pattern or calibration pages ${scaled}`);
});

// 3. nothing is drawn outside the page
await run("ink", async () => {
  let worst = -Infinity;
  let pages = 0;
  const sets = [{ title: "ن".repeat(80), client: "م".repeat(80) }, {}];
  for (const [p] of PAPERS.slice(0, 5)) {    for (const o of sets) {
      const doc = readPdf(await gen(L, M0, E0, S0, p, o));
      for (const pg of doc.pages) {
        pages++;
        const pw = pg.w / PT, ph = pg.h / PT; // each sheet against its own size
        for (const [x, y] of paths(pg.content).pts) worst = Math.max(worst, -x, x - pw, -y, y - ph);
      }
    }
  }
  t("ink", worst <= 0.05, `${pages} pages with a 160-character name and with a short name; farthest ink beyond a page edge ${worst.toFixed(2)} mm (negative means inside)`);
});

// 4. assembled sheets match the pattern; neighbouring sheets share the same marks
await run("assemble", async () => {
  const drafts = [
    [M0, E0, S0],
    [M0, E0, { ...S0, seam: SEAM }],
    [{ ...M0, shirt: 56 }, E0, { ...S0, seam: SEAM }],
    [M0, E0, { ...S0, cut: "waist" }],
    [M0, E0, { ...S0, fitArm: true, cbSeam: true }],
    [jitter(0.12), E0, S0],
  ];
  let worst = 0;
  let pts = 0;
  let offWorst = 0;
  let tiles = 0;
  let pairs = 0;
  let crossWorst = 0;
  let worstInfo = "";
  let worstAny = 0;
  let ctrlWorst = 0, ctrlN = 0;
  for (const [p] of PAPERS.slice(0, 5)) {
    const [pw, ph] = size(p);
    for (const [M, E, S] of drafts) {
      const r = await make(M, E, S, p);
      const doc = readPdf(r.bytes);
      const forms = new Map();
      for (const pg of doc.pages) if (pg.form && !forms.has(pg.form)) { forms.set(pg.form, flatten(paths(pg.form, 1).lines.map((ln) => ln.map(([x, y]) => [x * PT, y * PT]))));
      } // a form XObject has no page transform: undo the points-per-millimetre division
      const everySeg = [...forms.values()].flat();
      const toMM = {
        back: (q) => [q.x * 10, q.y * 10],
        front: (q) => [(r.sc.origin.front / 10 - q.x) * 10, q.y * 10],
        sleeve: (q) => [(r.sc.origin.sleeve / 10 + q.x) * 10, q.y * 10],
      };
      const tilePages = new Map();
      for (const plan of r.plans) {
        const seg = forms.get(doc.pages[plan.tiles.find((x) => x.page).page - 1].form);
        
          for (const e of r.d.edges[plan.piece]) {
          for (const s of e.segs) {
            const k = s.k === "L" ? 2 : 30;
            for (let i = 0; i <= k; i++) {
              const q = toMM[plan.piece](bezier.at(s, i / k));
              let best = Infinity;
              for (const [a, b] of seg) best = Math.min(best, dseg(q, a, b));
              pts++;
              let any = Infinity;
              for (const [a, b] of everySeg) any = Math.min(any, dseg(q, a, b));
              worstAny = Math.max(worstAny, any);
              if (best > worst) {
                worst = best;
                worstInfo = `${plan.piece} ${e.kind} at (${q.map((v) => v.toFixed(0))}) on ${pw}x${ph}`;
              }
            }
          }
        }
        const sx = plan.w - pdf.OVERLAP;
        const sy = plan.h - pdf.OVERLAP;
        for (const tl of plan.tiles) {
          if (!tl.page) continue;
          tiles++;
          const pg = doc.pages[tl.page - 1];
          const P = paths(pg.content);
          const tr = P.cms.find((c) => c.depth === 2 && c.m[1] === 0 && c.m[2] === 0 && Math.abs(c.m[0] - PT) < 1e-9);
          if (!tr) throw new Error("pattern page without placement");
          const tx = 10 - tr.m[4] / PT;
          const PH = pg.h / PT; // a turned A4/A3 sheet is wider than it is tall
          const ty = 10 + (tr.m[5] / PT - PH);
          offWorst = Math.max(offWorst, Math.abs(tx - (plan.ox + tl.col * sx)), Math.abs(ty - (plan.oy + tl.row * sy)));
          const clip = P.rects.find(([a, b]) => Math.abs(a[0] - 10) < 0.01 && Math.abs(Math.max(a[1], b[1]) - (PH - 10)) < 0.01 && Math.abs(b[0] - a[0] - plan.w) < 0.01 && Math.abs(Math.abs(b[1] - a[1]) - plan.h) < 0.01);
          if (!clip || plan.w > pg.w / PT - 20 + 1e-9 || plan.h > PH - 20 + 1e-9) throw new Error("pattern page without a printable clip");
          const toPattern = (q) => [q[0] - 10 + tx, PH - q[1] - 10 + ty];
          tilePages.set(tl.page, { pts: P.lines.flat().map(toPattern), tx, ty, plan, tl });
        }
      }
      for (const v of tilePages.values()) {
        const right = tilePages.get(r.plans.find((p) => p === v.plan).tiles.find((x) => x.row === v.tl.row && x.col === v.tl.col + 1 && x.page)?.page);
        if (!right) continue;
        pairs++;
        const xr = v.tx + (v.plan.w - pdf.OVERLAP) + pdf.OVERLAP / 2;
        for (const q of v.pts) {
          if (Math.abs(q[0] - xr) > 0.01) continue;
          let best = Infinity;
          for (const w of right.pts) best = Math.min(best, Math.hypot(q[0] - w[0], q[1] - w[1]));
          crossWorst = Math.max(crossWorst, best);
        }
      }
    }
  }
  t("assemble", worstAny <= 0.1 && offWorst <= 0.01 && crossWorst <= 0.01, `${pts} points of the cut lines compared with the assembled sheets over ${tiles} sheets: ${pts} points along the cut lines compared with the ink drawn on the assembled sheets: largest distance ${worstAny.toFixed(4)} mm (limit 0.1); sheet placement error ${offWorst.toFixed(4)} mm; marks shared by ${pairs} neighbouring sheet pairs differ by at most ${crossWorst.toFixed(4)} mm`);
});

// 5. A4 and A3 against old-v1: identical unless a listed fix touches that pattern
await run("old-equal", async () => {
  const O = await import("../.audit-build/old.mjs");
  const cases = [];
  for (let i = 0; i < 16; i++) cases.push({ M: jitter(0.1), E: E0, S: S0 });
  for (let i = 0; i < 8; i++) {
    const seam = i % 2 ? SEAM : S0.seam;
    const M = i % 4 === 2 ? { ...jitter(0.1), shirt: 56 } : jitter(0.1);
    cases.push({ M, E: E0, S: { ...S0, cut: ["waist", "hip", "dress"][i % 3], seam } });
  }
  cases.push({ M: { ...M0, dress: 72.5, shirt: 70.5 }, E: E0, S: S0 });
  cases.push({ M: M0, E: E0, S: S0, o: { title: "ن".repeat(80), client: "م".repeat(80) } });
  // which fixes change this pattern at all, judged from the two source trees and not from the PDFs
  const touchedBy = (c) => {
    const why = [];
    const dO = O.draft.buildDraft(c.M, c.E, c.S);
    const dN = draft.buildDraft(c.M, c.E, c.S);
    if (Math.abs(dO.b.back.arm[0].c1.x - dN.b.back.arm[0].c1.x) > 1e-12) why.push("armhole handle");
    if (c.S.seam.on) {
      const n = (lib, d) => PIECES.reduce((k, p) => k + lib.seam.seamPath(d.edges[p], c.S.seam).path.length, 0);
      if (n(O, dO) !== n(L, dN)) why.push("cut-line spur");
    }
    const pick = (lib, d) => JSON.stringify(lib.scene.buildScene(d).items.filter((it) => (it.t === "path" && it.layer === "grain") || (it.t === "text" && (it.layer === "dress" || it.layer === "shirt"))).map((it) => (it.t === "path" ? it.segs : it.text)));
    if (pick(O, dO) !== pick(L, dN)) why.push("grain line or length label");
    if (outline.textWidth([c.o?.title ?? "الگوی آزمون", c.o?.client ?? ""].filter(Boolean).join("، "), 3.6) > 170) why.push("long name");
    return why;
  };
  let same = 0;
  let diff = 0;
  let unexplained = 0;
  const whyCount = {};
  for (const c of cases) {
    for (const paper of ["A4", "A3"]) {
      const o = { ...c.o, layers: ALL.filter((l) => l !== "points") };
      const a = await gen(O, c.M, c.E, c.S, paper, o);
      const b = await gen(L, c.M, c.E, c.S, paper, o);
      const why = touchedBy(c);
      if (Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0) same++;
      else {
        diff++;
        for (const w of why) whyCount[w] = (whyCount[w] ?? 0) + 1;
        if (!why.length) unexplained++;
      }
    }
  }  // with the points layer on every file differs from old-v1; the difference must be the numbered points alone
  const C = "-?[\\d.]+";
  const DISC = new RegExp(`[\\d.]+ [\\d.]+ [\\d.]+ rg\n(${C}) (${C}) m (?:${C} ){5}${C} c (?:${C} ){5}${C} c (?:${C} ){5}${C} c (?:${C} ){5}${C} c h f\\n`, "g");
  const ZERO = /[\d.]+ [\d.]+ [\d.]+ RG\n1\.5 w \[\] 0 d\n(-?[\d.]+) (-?[\d.]+) m \1 \2 l S\n/g; // colour, width, path, stroke
  const objects = (buf) => {
    const s = new TextDecoder("latin1").decode(buf);
    const out = new Map();
    const re = /(\d+) 0 obj\n/g;
    let m;
    while ((m = re.exec(s))) out.set(+m[1], s.slice(m.index + m[0].length, s.indexOf("endobj", m.index)));
    return out;
  };
  const body = (t) => {
    const i = t.indexOf("stream\n");
    if (i < 0) return t;
    const raw = Buffer.from(t.slice(i + 7, t.length - 10), "latin1");
    return (/\/FlateDecode/.test(t) ? inflateSync(raw) : raw).toString("latin1");
  };
  let pointFiles = 0, pointOther = 0;
  const ptWhy = [];
  for (const c of [{ M: M0, E: E0, S: S0 }, { M: M0, E: E0, S: { ...S0, seam: SEAM } }, { M: M0, E: E0, S: { ...S0, cut: "waist" } }, { M: M0, E: E0, S: { ...S0, cut: "hip", fitArm: true } }]) {
    if (touchedBy(c).length) continue;
    for (const paper of ["A4", "A3"]) {
      const a = objects(await gen(O, c.M, c.E, c.S, paper));
      const b = objects(await gen(L, c.M, c.E, c.S, paper));
      let same = a.size === b.size;
      for (const [id, t] of a) {
        const strip = (s) => s.replace(/q [\s\S]*?\nQ\n/g, ""); // text runs
        const x = strip(body(t)).replace(ZERO, "");
        const y = strip(body(b.get(id) ?? "")).replace(DISC, "");
        if (x !== y) {
          same = false;
          let j = 0;
          while (x[j] === y[j]) j++;
          if (ptWhy.length < 2) ptWhy.push(`object ${id}: old "${x.slice(Math.max(0, j - 30), j + 50)}" | new "${y.slice(Math.max(0, j - 30), j + 50)}"`);
        }
      }
      if (same) pointFiles++;
      else pointOther++;
    }
  }
  t("old-equal", unexplained === 0 && pointOther === 0, `${cases.length * 2} A4/A3 files against old-v1: ${same} byte-identical, ${diff} different, of which ${diff - unexplained} are patterns touched by a listed fix (${Object.entries(whyCount).map(([k, v]) => `${k} ${v}`).join(", ")}); unexplained differences ${unexplained}; with the points layer on, ${pointFiles} of ${pointFiles + pointOther} otherwise untouched files differ from old-v1 in the numbered points alone${ptWhy.length ? "; first other difference: " + ptWhy.join(" ; ") : ""}`);
});

// 6. many random bodies: no NaN, joining seams match, cut line closed and clean
const walk = (o, depth = 0) => {
  if (typeof o === "number") return Number.isFinite(o) ? null : "non-finite number";
  if (o === null || typeof o !== "object" || depth > 6) return null;
  for (const k of ["b", "s", "edges", "notches", "side", "sideFull", "cbCut", "cutY", "bottom", "maxSlope"]) {
    if (!(k in o)) continue;
    const bad = JSON.stringify(o[k], (_, v) => (typeof v === "number" && !Number.isFinite(v) ? "BAD" : v)).includes("BAD");
    if (bad) return k;
  }
  return null;
};
const brokenOutline = (d) => {
  for (const piece of PIECES) {
    const pts = [];
    const segs = d.edges[piece].flatMap((e) => e.segs);
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (bezier.dist(s.b, segs[(i + 1) % segs.length].a) > 0.01) return "open";
      const k = s.k === "L" ? 1 : 60;
      for (let j = 1; j <= k; j++) pts.push(bezier.at(s, j / k));
    }
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const p = pts[i], p2 = pts[(i + 1) % n], q = pts[j], q2 = pts[(j + 1) % n];
        const rx = p2[0] - p[0], ry = p2[1] - p[1], sx = q2[0] - q[0], sy = q2[1] - q[1];
        const det = rx * sy - ry * sx;
        if (Math.abs(det) < 1e-12) continue;
        const dx = q[0] - p[0], dy = q[1] - p[1];
        const a = (dx * sy - dy * sx) / det;
        const b = (dx * ry - dy * rx) / det;
        if (a > 1e-5 && a < 1 - 1e-5 && b > 1e-5 && b < 1 - 1e-5) return "cross";
      }
    }
  }
  return null;
};
const backtrack = (path) => {
  let worst = 0;
  for (let j = 0; j + 1 < path.length; j++) {
    const a = path[j], c = path[j + 1];
    if (a.k !== "L" || c.k !== "L") continue;
    const l1 = bezier.dist(a.a, a.b), l2 = bezier.dist(c.a, c.b);
    const dot = ((a.b.x - a.a.x) * (c.b.x - c.a.x) + (a.b.y - a.a.y) * (c.b.y - c.a.y)) / (l1 * l2);
    const cr = Math.abs((a.b.x - a.a.x) * (c.b.y - c.a.y) - (a.b.y - a.a.y) * (c.b.x - c.a.x)) / (l1 * l2);
    if (dot < -0.999 && cr < 0.02) worst = Math.max(worst, Math.min(l1, l2));
  }
  return worst;
};
await run("robust", async () => {
  const N = +process.env.N || 2500;
  let tested = 0, nan = 0, broken = 0, unflagged = 0, seamBad = 0, spur = 0, open = 0, grain = 0, dip = 0, red = 0;
  const samples = [];
  for (let i = 0; i < N; i++) {
    const M = jitter(i % 5 === 0 ? 0.2 : 0.15);
    const S = { ...S0, cut: ["shirt", "dress", "hip", "waist"][i % 4], fitArm: i % 3 === 0, cbSeam: i % 4 === 1, seam: i % 2 ? { ...SEAM, hem: i % 4 ? 3 : 0 } : S0.seam };
    let d, sc, a;
    try {
      d = draft.buildDraft(M, E0, S);
      sc = scene.buildScene(d);
      a = audit.auditDraft(d, sc);
    } catch (e) {
      samples.push("exception: " + e.message);
      unflagged++;
      continue;
    }
    tested++;
    if (walk(d)) nan++;
    const br = brokenOutline(d);
    if (br) {
      broken++;
      if (!a.some((r) => r.id === "geom" && r.level === "bad")) unflagged++;
    }
    if (a.some((r) => r.level === "bad")) red++;
    const len = bezier.pathLen;
    const B = d.b, s = d.s;
    const shB = bezier.dist(B.back.N, B.back.k1) + bezier.dist(B.back.k2, B.back.Sb);
    const shF = bezier.dist(B.front.H, B.front.K) + bezier.dist(B.front.K2, B.front.S);
    const okSeam =
      Math.abs(len(d.edges.back[3].segs) - len(d.edges.front[3].segs)) < 1e-9 &&
      Math.abs(shB - shF) < 1e-9 &&
      (!s.ok || Math.abs(s.capLenB + s.capLenF - B.AH - E0.cap) < 1e-6) &&
      Math.abs(bezier.dist(s.Uf, s.Wf) - bezier.dist(s.Wb, s.Ub)) < 1e-9;
    if (!okSeam) {
      seamBad++;
      if (samples.length < 3) samples.push(`seams differ: side ${len(d.edges.back[3].segs)}/${len(d.edges.front[3].segs)} shoulder ${shB}/${shF}`);
    }
    if (S.seam.on) {
      for (const p of PIECES) {
        const r = seam.seamPath(d.edges[p], S.seam);
        if (backtrack(r.path) > 0.01) spur++;
        if (bezier.dist(r.path[0].a, r.path[r.path.length - 1].b) > 0.02) open++;
      }
    }
    for (const it of sc.items) if (it.t === "path" && it.layer === "grain" && it.piece !== "sleeve" && it.segs[0].b.y / 10 > d.cutY + 0.001) grain++;
    if (B.back.Sb.x > B.back.C.x) for (let k = 0; k < 100; k++) if (bezier.at(B.back.arm[0], k / 100).x < B.back.C.x - 1e-9) { dip++; break; }
  }
  t(
    "robust",
    nan === 0 && seamBad === 0 && spur === 0 && open === 0 && grain === 0 && unflagged === 0,
    `${tested} random bodies within ±15% and ±20% of the default (4 cut lines, seam allowance on and off, fit-arm and centre-back seam on and off): non-finite numbers ${nan}; mismatched seams ${seamBad}; cut lines doubling back ${spur}; cut lines not closed ${open}; grain lines past the cut edge ${grain}; back armholes inside the back-width line with the shoulder tip outside it ${dip}; broken outlines ${broken} (all flagged red: ${unflagged === 0}); bodies with a red row ${red}${samples.length ? "; " + samples.join("; ") : ""}`
  );
});

// 7. form hints and the outline check
await run("hints", async () => {
  const h = Object.fromEntries(fields.M_FIELDS.map((f) => [f.key, f.hint]));
  t("hints", !/پشت گردن/.test(h.bl + h.dress + h.shirt) && h.bl.includes("کنار گردن"), `قد بالاتنه: "${h.bl}" | قد لباس: "${h.dress}" | قد شومیز: "${h.shirt}"`);
});
await run("audit", async () => {
  const red = (M, E) => audit.auditDraft(draft.buildDraft(M, E, S0), scene.buildScene(draft.buildDraft(M, E, S0))).filter((r) => r.level === "bad").map((r) => r.id);
  const a = red({ ...M0, bust: 180 }, { ...E0, ed: 10 });
  const b = red({ ...M0, bust: 60, waist: 45, hip: 200 }, E0);
  const c = red(M0, E0);
  t("audit", a.includes("geom") && b.length > 0 && c.length === 0, `red rows — bust 180 with extra depth 10: [${a.join(", ")}]; bust 60, waist 45, hip 200: [${b.join(", ")}]; default body: [${c.join(", ")}]`);
});

console.log(`RESULT ${name}: ${results.length - fails} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);

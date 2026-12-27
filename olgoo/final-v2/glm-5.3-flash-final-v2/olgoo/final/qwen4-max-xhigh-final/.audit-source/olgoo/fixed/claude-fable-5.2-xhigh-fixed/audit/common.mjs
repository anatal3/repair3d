// ابزار مشترک آزمون‌ها: ساخت ورودی، نمونه‌برداری از صحنه، سنجش برگ‌های PDF
import { readPdf, interpret } from "./pdfread.mjs";

export const ALL_LAYERS = ["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula", "seam"];
export const PLAIN_LAYERS = ["outline", "darts", "grain", "waist"];

export function makeInput(lib, o = {}) {
  const M = { ...lib.fields.DEFAULT_M, ...(o.M ?? {}) };
  const E = { ...lib.fields.DEFAULT_E, ...(o.E ?? {}) };
  const S = { ...lib.fields.DEFAULT_S, ...(o.S ?? {}), seam: { ...lib.fields.DEFAULT_S.seam, ...(o.S?.seam ?? {}) } };
  const draft = lib.draft.buildDraft(M, E, S);
  const scene = lib.scene.buildScene(draft);
  const audit = lib.audit.auditDraft(draft, scene);
  const layers = new Set(o.layers ?? ALL_LAYERS);
  if (!S.seam.on) layers.delete("seam");
  return { draft, scene, audit, title: o.title ?? "الگوی آزمایشی", client: o.client ?? "مشتری", date: "۱ دی ۱۴۰۵", pieces: o.pieces ?? ["back", "front", "sleeve"], layers };
}

const bez = (s, t) => {
  if (s.k === "L") return { x: s.a.x + (s.b.x - s.a.x) * t, y: s.a.y + (s.b.y - s.a.y) * t };
  const u = 1 - t;
  return {
    x: u * u * u * s.a.x + 3 * u * u * t * s.c1.x + 3 * u * t * t * s.c2.x + t * t * t * s.b.x,
    y: u * u * u * s.a.y + 3 * u * u * t * s.c1.y + 3 * u * t * t * s.c2.y + t * t * t * s.b.y,
  };
};
/** نقطه‌های مرجع الگو (mm) با گام step از روی صحنه؛ مرجع مستقل از pdf.ts */
export function refPoints(lib, scene, piece, layers, step = 0.4) {
  const pts = [];
  for (const it of scene.items) {
    if (it.piece !== piece || !layers.has(it.layer)) continue;
    if (it.t === "dot") pts.push({ x: it.p.x, y: it.p.y, k: "dot" });
    else if (it.t === "path") {
      for (const s of it.segs) {
        const len = s.k === "L" ? Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y)
          : Math.hypot(s.c1.x - s.a.x, s.c1.y - s.a.y) + Math.hypot(s.c2.x - s.c1.x, s.c2.y - s.c1.y) + Math.hypot(s.b.x - s.c2.x, s.b.y - s.c2.y);
        const k = Math.max(2, Math.ceil(len / step));
        for (let i = 0; i <= k; i++) pts.push({ ...bez(s, i / k), k: it.stroke });
      }
      if (it.stroke === "grain") for (const h of lib.scene.grainHeads(it, 4)) for (const p of h) pts.push({ x: p.x, y: p.y, k: "head" });
    } else {
      const b = lib.svg.textBox(it, { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
      for (const [x, y] of [[b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1], [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]]) pts.push({ x, y, k: "text" });
    }
  }
  return pts;
}

const isLine = (s, len, w) => s.kind === "S" && s.pts.length === 2 && Math.abs(Math.hypot(s.pts[1][0] - s.pts[0][0], s.pts[1][1] - s.pts[0][1]) - len) < 2.5e-3 && (w === undefined || Math.abs(s.w - w) < 1e-9);

/** ضربدرهای یک برگ (مرکز به mm برگ): دو خط ۸ میلی‌متری عمود بر هم با پهنای ۰٫۲ */
export function crossMarks(shapes) {
  const out = [];
  const lines = shapes.filter((s) => !s.inForm && isLine(s, 8, 0.2));
  for (const a of lines) {
    if (Math.abs(a.pts[0][1] - a.pts[1][1]) > 1e-6) continue; // افقی (گرد شدن ۰٫۰۰۱ در مختصات مجاز است)
    const cx = (a.pts[0][0] + a.pts[1][0]) / 2;
    const cy = a.pts[0][1];
    if (lines.some((b) => Math.abs(b.pts[0][0] - b.pts[1][0]) < 1e-6 && Math.abs(b.pts[0][0] - cx) < 2e-3 && Math.abs((b.pts[0][1] + b.pts[1][1]) / 2 - cy) < 2e-3)) out.push([cx, cy]);
  }
  return out;
}

/**
 * سنجش کامل یک PDF. خروجی: خطاها و بیشینه‌ها.
 * - اندازهٔ همهٔ برگ‌ها = expect(w,h)
 * - مربع ۱۰۰×۱۰۰ روی برگ ۱ و خط‌کش ۵۰ روی هر برگ الگو (در mm واقعی برگ)
 * - چیدن برگ‌ها از روی ضربدرها و مقایسه با مرجع صحنه
 */
export function measurePdf(lib, bytes, input, paper, opt = {}) {
  const pdf = readPdf(bytes);
  const res = { pages: pdf.pages.length, sizeErr: 0, sizes: new Set(), square: null, rulerErr: 0, rulers: 0, scaleErr: 0, assembleErr: 0, lost: 0, lostKinds: {}, inkErr: 0, refPts: 0, tilePages: 0, extraBoxes: 0, bboxBad: 0, notes: [] };
  const [ew, eh] = typeof paper === "string" ? { A4: [210, 297], A3: [297, 420] }[paper] : [paper.w, paper.h];
  const plans = lib.pdf.planTiles(input.scene, input.pieces, input.layers, paper);
  const sum = lib.pdf.summaryPages ? lib.pdf.summaryPages(paper) : lib.pdf.SUMMARY_PAGES;
  pdf.pages.forEach((p, i) => {
    res.sizes.add(`${p.wMm.toFixed(3)}x${p.hMm.toFixed(3)}`);
    const direct = Math.max(Math.abs(p.wMm - ew), Math.abs(p.hMm - eh));
    const rot = Math.max(Math.abs(p.wMm - eh), Math.abs(p.hMm - ew));
    const e = typeof paper === "string" && i >= sum ? Math.min(direct, rot) : direct;
    res.sizeErr = Math.max(res.sizeErr, e);
    if (p.extra) res.extraBoxes++;
  });
  // برگ ۱: مربع کالیبراسیون
  const s1 = interpret(pdf.pages[0]);
  const sq = s1.filter((s) => s.kind === "S" && s.pts.length === 5 && s.closed).map((s) => {
    const xs = s.pts.map((q) => q[0]); const ys = s.pts.map((q) => q[1]);
    return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }).filter((r) => Math.abs(r[0] - 100) < 5 && Math.abs(r[1] - 100) < 5);
  res.square = sq.length === 1 ? sq[0] : null;
  if (sq.length === 1) res.squareInside = sq[0][2] >= 0 && sq[0][3] >= 0 && sq[0][4] <= pdf.pages[0].wMm && sq[0][5] <= pdf.pages[0].hMm;
  // نوار زرد درجه‌دار برگ‌های خلاصه (پهنای واقعی به mm)
  res.tapes = [];
  for (let i = 0; i < sum; i++) {
    const sh = i === 0 ? s1 : interpret(pdf.pages[i]);
    const tape = sh.find((s) => s.kind === "f" && s.pts.length === 5 && s.fill === "1 0.796 0.18");
    if (tape) {
      const xs = tape.pts.map((q) => q[0]);
      const ticks = sh.filter((s) => s.kind === "S" && s.pts.length === 2 && Math.abs(s.pts[0][0] - s.pts[1][0]) < 1e-9 && Math.abs(Math.min(s.pts[0][1], s.pts[1][1]) - Math.min(...tape.pts.map((q) => q[1]))) < 1e-6).length;
      res.tapes.push({ page: i + 1, width: Math.max(...xs) - Math.min(...xs), ticks });
    }
    // بیرون‌زدگی نوشته/شکل از لبهٔ برگ
    let minX = Infinity;
    for (const s of sh) for (const q of s.pts) minX = Math.min(minX, q[0]);
    res.minX = Math.min(res.minX ?? Infinity, minX);
  }
  // برگ‌های الگو
  let pageNo = sum;
  for (const plan of plans) {
    const ref = refPoints(lib, input.scene, plan.piece, input.layers);
    res.refPts += ref.length;
    const covered = new Uint8Array(ref.length);
    const placed = new Map(); // کلید col,row → {off:[dx,dy] جای برگ روی میز, marks, clip}
    const tiles = plan.tiles.filter((t) => t.page);
    let formPts = null;
    for (const t of tiles) {
      const page = pdf.pages[pageNo++];
      res.tilePages++;
      const sh = interpret(page);
      const fi = sh.formInfo;
      if (!fi) { res.notes.push("برگ الگو بدون فرم"); continue; }
      if (!fi.bboxFinite) res.bboxBad++;
      if (fi.hasMatrix) res.notes.push("فرم Matrix دارد");
      // مقیاس: یک واحد فرم باید دقیقاً ۱ mm روی برگ باشد
      const ux = Math.hypot(fi.unit[0][0] - fi.origin[0], fi.unit[0][1] - fi.origin[1]);
      const uy = Math.hypot(fi.unit[1][0] - fi.origin[0], fi.unit[1][1] - fi.origin[1]);
      res.scaleErr = Math.max(res.scaleErr, Math.abs(ux - 1), Math.abs(uy - 1), Math.abs(fi.unit[0][1] - fi.origin[1]), Math.abs(fi.unit[1][0] - fi.origin[0]));
      // خط‌کش ۵۰ میلی‌متری پانویس
      const rul = sh.filter((s) => !s.inForm && isLine(s, 50, 0.25));
      if (rul.length === 1) { res.rulers++; } else res.rulerErr++;
      placed.set(`${t.col},${t.row}`, { t, marks: crossMarks(sh), fi, sh, page });
      if (!formPts) formPts = sh.filter((s) => s.inForm);
    }
    // چیدن از روی ضربدرها: برگ اول در مبدأ؛ هر همسایه با انطباق ضربدرهای مشترک جا می‌گیرد (BFS)
    const first = tiles[0];
    if (!first) continue;
    const pos = new Map([[`${first.col},${first.row}`, [0, 0]]]);
    const queue = [first];
    while (queue.length) {
      const a = queue.shift();
      const A = placed.get(`${a.col},${a.row}`);
      const pa = pos.get(`${a.col},${a.row}`);
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const key = `${a.col + dc},${a.row + dr}`;
        const B = placed.get(key);
        if (!B || pos.has(key)) continue;
        // ضربدرهای لبهٔ مشترک: روی A نزدیک لبهٔ سمت B و روی B نزدیک لبهٔ سمت A
        const pw = A.page.wMm; const ph = A.page.hMm;
        const near = (m, side) => side === "R" ? m[0] > pw - 30 : side === "L" ? m[0] < 30 : side === "B" ? m[1] > ph - 45 : m[1] < 30;
        const sa = dc === 1 ? "R" : dc === -1 ? "L" : dr === 1 ? "B" : "T";
        const sb = dc === 1 ? "L" : dc === -1 ? "R" : dr === 1 ? "T" : "B";
        const ma = A.marks.filter((m) => near(m, sa)).sort((p, q) => (dc ? p[1] - q[1] : p[0] - q[0]));
        const mb = B.marks.filter((m) => near(m, sb)).sort((p, q) => (dc ? p[1] - q[1] : p[0] - q[0]));
        if (!ma.length || ma.length !== mb.length) { res.notes.push(`ضربدر ناجور ${plan.piece} ${a.col},${a.row}->${key}: ${ma.length}/${mb.length}`); continue; }
        // جابه‌جایی B نسبت به A از میانگین ضربدرها؛ پراکندگی = خطای خود ضربدرها
        const dx = ma.reduce((n, m, i) => n + m[0] - mb[i][0], 0) / ma.length;
        const dy = ma.reduce((n, m, i) => n + m[1] - mb[i][1], 0) / ma.length;
        ma.forEach((m, i) => { res.assembleErr = Math.max(res.assembleErr, Math.abs(m[0] - mb[i][0] - dx), Math.abs(m[1] - mb[i][1] - dy)); });
        pos.set(key, [pa[0] + dx, pa[1] + dy]);
        queue.push(B.t);
      }
    }
    if (pos.size !== tiles.length) res.notes.push(`${plan.piece}: ${tiles.length - pos.size} برگ با ضربدر به بقیه وصل نشد`);
    // جای مبدأ الگو روی میز از برگ اول؛ بعد هر برگ باید مبدأ الگو را همان‌جا بگذارد (خطای چیدن)
    const A0 = placed.get(`${first.col},${first.row}`);
    const org = A0.fi.origin;
    for (const [key, p] of pos) {
      const B = placed.get(key);
      const o = [B.fi.origin[0] + p[0], B.fi.origin[1] + p[1]];
      res.assembleErr = Math.max(res.assembleErr, Math.abs(o[0] - org[0]), Math.abs(o[1] - org[1]));
      // پوشش: نقطهٔ مرجع (mm الگو) → mm میز؛ باید داخل برش همین برگ باشد
      const c = B.fi.clip;
      ref.forEach((r, i) => {
        if (covered[i]) return;
        const x = r.x + B.fi.origin[0];
        const y = r.y + B.fi.origin[1];
        if (x >= c[0] - 1e-6 && x <= c[2] + 1e-6 && y >= c[1] - 1e-6 && y <= c[3] + 1e-6) covered[i] = 1;
      });
    }
    ref.forEach((r, i) => { if (!covered[i]) { res.lost++; res.lostKinds[r.k] = (res.lostKinds[r.k] ?? 0) + 1; } });
    // جوهر واقعی فرم (خط‌ها و طرح خودِ حروف، خوانده‌شده از PDF) در مختصات الگو: باید داخل BBox و داخل برش دست‌کم یک برگ باشد
    {
      const o0 = A0.fi.origin; const bb = A0.fi.bbox;
      const clips = [...pos.keys()].map((key) => { const B = placed.get(key); const c = B.fi.clip; const o = B.fi.origin; return [c[0] - o[0], c[1] - o[1], c[2] - o[0], c[3] - o[1]]; });
      for (const s of A0.sh) {
        if (!s.inForm) continue;
        for (const q of s.pts) {
          const x = q[0] - o0[0]; const y = q[1] - o0[1];
          res.inkPts = (res.inkPts ?? 0) + 1;
          if (x < bb[0] || x > bb[2] || y < bb[1] || y > bb[3]) res.bboxOut = (res.bboxOut ?? 0) + 1;
          if (!clips.some((c) => x >= c[0] - 1e-6 && x <= c[2] + 1e-6 && y >= c[1] - 1e-6 && y <= c[3] + 1e-6)) res.inkLost = (res.inkLost ?? 0) + 1;
        }
      }
    }
    // جوهر: هر نقطهٔ مرجعِ خط باید روی خطی از فرم باشد (فاصله ≤ ۰٫۰۵ mm) — در مختصات الگو
    if (opt.ink && formPts) {
      const cell = 2;
      const grid = new Map();
      const o = A0.fi.origin;
      for (const s of formPts) {
        if (s.kind !== "S") continue;
        for (let i = 0; i + 1 < s.pts.length || (s.pts.length === 1 && i === 0); i++) {
          const a = s.pts[i]; const b = s.pts[i + 1] ?? a;
          const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.5));
          for (let j = 0; j <= n; j++) {
            const x = a[0] + ((b[0] - a[0]) * j) / n - o[0]; const y = a[1] + ((b[1] - a[1]) * j) / n - o[1];
            const k = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
            (grid.get(k) ?? grid.set(k, []).get(k)).push([a[0] - o[0], a[1] - o[1], b[0] - o[0], b[1] - o[1]]);
          }
        }
      }
      for (const r of ref) {
        if (r.k === "text" || r.k === "head") continue;
        let best = Infinity;
        const gx = Math.floor(r.x / cell); const gy = Math.floor(r.y / cell);
        for (let ix = gx - 1; ix <= gx + 1; ix++) for (let iy = gy - 1; iy <= gy + 1; iy++) {
          for (const [ax, ay, bx, by] of grid.get(`${ix},${iy}`) ?? []) {
            const vx = bx - ax; const vy = by - ay; const L = vx * vx + vy * vy;
            const t = L > 0 ? Math.max(0, Math.min(1, ((r.x - ax) * vx + (r.y - ay) * vy) / L)) : 0;
            best = Math.min(best, Math.hypot(r.x - ax - vx * t, r.y - ay - vy * t));
          }
        }
        res.inkErr = Math.max(res.inkErr, best);
      }
    }
  }
  res.sizes = [...res.sizes];
  return res;
}

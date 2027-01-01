/**
 * آزمون‌های فایل خروجی، دروازهٔ خروجی، راهنمای فیلدها و جدول نهایی.
 * هر عددِ جدول از همین اجرا می‌آید؛ run.mjs همین جدول را در REPORT.fa.md هم می‌نویسد.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildCheck } from "./build.mjs";
import { measureScene, poly } from "./geo.mjs";
import { onePointPdf, pdfjsRenderer } from "./pdfjs.mjs";
import { K_PT, formPrims, isLine2, pagePrims, parsePdf } from "./pdfread.mjs";

const LONG_TITLE = "الگوی پیراهن مجلسی آستین‌بلند با یقهٔ ایستاده و سجاف جدا برای مشتری همیشگی مزون، نسخهٔ سوم پس از پروو دوم روی متقال";
const LONG_CLIENT = "سرکار خانم فاطمه‌زهرا حسینی‌نژاد اصفهانی (Fatemeh-Zahra Hosseini-Nejad Esfahani)، سفارش شمارهٔ ۱۴۰۳/۰۰۷۸۵";
const PAPERS = [
  { id: "A4", paper: "A4" },
  { id: "A3", paper: "A3" },
  { id: "custom-148x210", paper: { w: 148, h: 210 } },
  { id: "custom-210x148", paper: { w: 210, h: 148 } },
  { id: "custom-914x1300", paper: { w: 914, h: 1300 } },
  // الگوی خیلی پهن و بلند روی کاغذ کوچک: بیش از ۱۰۰ برگ و خانه‌های ریز در نقشهٔ چیدن
  { id: "wide-148x210", paper: { w: 148, h: 210 }, wide: true },
];
const PIECES = ["back", "front", "sleeve"];
const near = (a, b, t = 1e-3) => Math.abs(a - b) <= t;
const refusal = (e) => ["NothingToPrint", "RangeError", "ExportBlocked"].includes(e?.name) && /[\u0600-\u06FF]/.test(e?.message ?? "");

function make(T, M, E, S) {
  const draft = T.draft.buildDraft(M, E, S);
  const scene = T.scene.buildScene(draft);
  const audit = T.audit.auditDraft(draft, scene);
  const body = T.audit.checkBody(draft);
  const layers = new Set(["outline", ...T.scene.LAYERS.map((l) => l.id)]);
  if (!S.seam.on) layers.delete("seam");
  return { draft, scene, audit, body, layers };
}
const toPdf = (T, p, paper, o = {}) =>
  (T.guard?.exportPdf ?? T.pdf.makePdf)({ draft: p.draft, scene: p.scene, audit: p.audit, body: p.body, title: o.title ?? LONG_TITLE, client: o.client ?? LONG_CLIENT, date: "۱ فروردین ۱۴۰۴", paper, pieces: o.pieces ?? PIECES, layers: o.layers ?? p.layers });
const toSvg = (T, p, o = {}) => {
  const opt = { layers: o.layers ?? p.layers, pieces: o.pieces ?? PIECES, text: o.text ?? "outline", title: "آزمون" };
  return T.guard?.exportSvg ? T.guard.exportSvg(p.scene, p.audit, opt) : T.svg.sceneToSvg(p.scene, opt);
};

// ————————————————— سنجش یک PDF —————————————————
function checkPdf(bytes, P, p) {
  const doc = parsePdf(bytes);
  const m = { pages: doc.pages.length, bad: doc.bad, kb: Math.round(bytes.length / 1024) };
  const [ew, eh] = typeof P === "string" ? { A4: [210, 297], A3: [297, 420] }[P] : [P.w, P.h];
  m.mediaWrong = doc.pages.filter((g) => !(near(g.w, ew) && near(g.h, eh)) && !(typeof P === "string" && near(g.w, eh) && near(g.h, ew))).length;
  m.rotated = typeof P === "string" ? 0 : doc.pages.filter((g) => !(near(g.w, ew) && near(g.h, eh))).length;
  const tiles = doc.pages.filter((g) => g.form);
  m.tilePages = tiles.length;
  const summary = doc.pages.length - tiles.length;
  let squares = 0, squareErr = 0, rulers = 0, rulerErr = 0, scaleErr = 0, scaled = 0, falseRulers = 0, zero = 0, offPage = 0, overlap = 0, tileCells = 0, tileOverflow = 0, tapeErr = 0;
  const lineOf = (q) => ({ a: q.sub[0].pts[0], b: q.sub[0].pts[1] });
  doc.pages.forEach((g, gi) => {
    const prims = pagePrims(g);
    g.prims = prims;
    const own = prims.filter((q) => !q.form);
    for (const q of prims) {
      if (q.form && q.kind !== "text") scaleErr = Math.max(scaleErr, Math.abs(q.scale / K_PT - 1));
      if (isLine2(q) && Math.hypot(q.sub[0].pts[0][0] - q.sub[0].pts[1][0], q.sub[0].pts[0][1] - q.sub[0].pts[1][1]) < 1e-9) zero++;
    }
    // مربع ۱۰۰×۱۰۰
    for (const q of own) {
      if (q.kind === "stroke" && q.sub.length === 1 && q.sub[0].rect) {
        const w = q.box.x1 - q.box.x0, h = q.box.y1 - q.box.y0;
        if (Math.abs(w - 100) < 3 && Math.abs(h - 100) < 3) {
          squares++;
          squareErr = Math.max(squareErr, Math.abs(w - 100), Math.abs(h - 100), Math.abs(q.scale / K_PT - 1) * 100);
        }
      }
    }
    const lines = own.filter(isLine2).map(lineOf);
    const vert = lines.filter((l) => Math.abs(l.a[0] - l.b[0]) < 1e-6 && Math.abs(l.a[1] - l.b[1]) < 6);
    // خط‌کش ۵۰ میلی‌متری برگ‌های الگو
    if (g.form) {
      for (const l of lines) {
        const len = Math.abs(l.a[0] - l.b[0]);
        if (Math.abs(l.a[1] - l.b[1]) > 1e-6 || len < 45 || len > 55) continue;
        const x0 = Math.min(l.a[0], l.b[0]);
        const ticks = vert.filter((t) => (near(t.a[1], l.a[1], 1e-6) || near(t.b[1], l.a[1], 1e-6)) && t.a[0] >= x0 - 1e-6 && t.a[0] <= x0 + len + 1e-6).map((t) => t.a[0]).sort((a, b) => a - b);
        if (ticks.length < 6) continue;
        rulers++;
        rulerErr = Math.max(rulerErr, Math.abs(len - 50), Math.abs(ticks[0] - x0), Math.abs(ticks[ticks.length - 1] - x0 - len));
        for (let i = 1; i < ticks.length; i++) rulerErr = Math.max(rulerErr, Math.abs(ticks[i] - ticks[i - 1] - 10));
      }
    }
    // سری تیک‌های هم‌فاصله = خط‌کش. روی برگ کوچک‌شده نباید باشد؛ روی برگ ۱:۱ فاصله‌اش باید درست باشد
    const isScaled = own.some((q) => q.kind !== "text" && Math.abs(q.scale / K_PT - 1) > 1e-6);
    if (isScaled) scaled++;
    const groups = new Map();
    for (const t of vert) {
      const k = Math.round(Math.min(t.a[1], t.b[1]) * 1000);
      (groups.get(k) ?? groups.set(k, []).get(k)).push(t.a[0]);
    }
    for (const xs of groups.values()) {
      if (xs.length < 6) continue;
      xs.sort((a, b) => a - b);
      const step = xs[1] - xs[0];
      if (!xs.every((x, i) => i === 0 || Math.abs(x - xs[i - 1] - step) < 2e-3)) continue;
      if (isScaled) falseRulers++;
      else if (xs.length > 100) tapeErr = Math.max(tapeErr, Math.abs(step - 1), Math.abs(xs[xs.length - 1] - xs[0] - (xs.length - 1)));
    }
    // متن‌ها: درون برگ و بدون افتادن روی هم
    const texts = own.filter((q) => q.kind === "text" && q.glyphs > 0);
    for (const t of texts) if (t.box.x0 < 0 || t.box.y0 < 0 || t.box.x1 > g.w || t.box.y1 > g.h) offPage++;
    for (let i = 0; i < texts.length; i++) {
      for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i].box, b = texts[j].box;
        if (Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0.3 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0.3) overlap++;
      }
    }
    // نقشهٔ چیدن: شمارهٔ هر خانه درون همان خانه
    if (gi === summary - 2) {
      let rect = null;
      for (const q of own) {
        if (q.kind === "stroke" && q.sub.length === 1 && q.sub[0].rect) rect = q.box;
        else if (q.kind === "text" && rect) {
          tileCells++;
          if (q.box.x0 < rect.x0 - 0.05 || q.box.x1 > rect.x1 + 0.05 || q.box.y0 < rect.y0 - 0.05 || q.box.y1 > rect.y1 + 0.05) tileOverflow++;
          rect = null;
        } else if (q.kind !== "clip") rect = null;
      }
    }
  });
  // نقطه‌ها: دایرهٔ توپر در مختصات خودِ فرم = مختصات صحنه
  const seen = new Set();
  const discs = [];
  const verts = new Set();
  const key = (x, y) => `${Math.round(x * 1000) / 1000},${Math.round(y * 1000) / 1000}`;
  for (const g of tiles) {
    if (seen.has(g.form)) continue;
    seen.add(g.form);
    for (const q of formPrims(g)) {
      if (q.kind === "fill" && q.sub.length === 1 && q.sub[0].closed && q.sub[0].curves >= 4) {
        const w = q.box.x1 - q.box.x0, h = q.box.y1 - q.box.y0;
        if (w > 0.8 && w < 2.4 && Math.abs(w - h) < 0.01) discs.push({ x: (q.box.x0 + q.box.x1) / 2, y: (q.box.y0 + q.box.y1) / 2, d: w });
      }
      if (q.kind === "stroke") for (const s of q.sub) for (const u of s.user) verts.add(key(u[0], u[1]));
    }
  }
  const dots = p.scene.items.filter((it) => it.t === "dot" && p.layers.has(it.layer));
  const paths = p.scene.items.filter((it) => it.t === "path" && p.layers.has(it.layer));
  let sceneMiss = 0, scenePts = 0;
  for (const it of paths) for (const s of it.segs) for (const q of [s.a, s.b]) {
    scenePts++;
    if (!verts.has(key(q.x, q.y))) sceneMiss++;
  }
  Object.assign(m, {
    squares, squareErr, rulers, rulerErr, scaleErr, scaled, falseRulers, zero, offPage, overlap, tileCells, tileOverflow, tapeErr,
    dots: dots.length, dotsMissing: dots.filter((d) => !discs.some((c) => Math.hypot(c.x - d.p.x, c.y - d.p.y) < 0.002)).length, scenePts, sceneMiss,
  });
  return { m, doc };
}

// ————————————————— رندر با MuPDF (اختیاری) —————————————————
async function renderer() {
  try {
    const mupdf = await import("mupdf");
    const open = (bytes) => mupdf.Document.openDocument(Buffer.from(bytes), "application/pdf");
    const page = (bytes, i, pxPerMm) => {
      const s = (pxPerMm * 25.4) / 72;
      return open(bytes).loadPage(i).toPixmap(mupdf.Matrix.scale(s, s), mupdf.ColorSpace.DeviceRGB, false, true);
    };
    /** برش بزرگ‌نمایی‌شده دور یک نقطه (mm روی کاغذ) */
    const crop = (bytes, i, cx, cy, half, pxPerMm) => {
      const s = (pxPerMm * 25.4) / 72;
      const k = 72 / 25.4;
      const bbox = [Math.floor((cx - half) * k * s), Math.floor((cy - half) * k * s), Math.ceil((cx + half) * k * s), Math.ceil((cy + half) * k * s)];
      const pix = new mupdf.Pixmap(mupdf.ColorSpace.DeviceRGB, bbox, false);
      pix.clear(255);
      const dev = new mupdf.DrawDevice(mupdf.Matrix.scale(s, s), pix);
      open(bytes).loadPage(i).run(dev, mupdf.Matrix.identity);
      dev.close();
      return pix;
    };
    return { page, crop };
  } catch (e) {
    return null;
  }
}
/** سهم پیکسل‌های تیره درون دایرهٔ نقطه (۱ = کاملاً پر) */
function inkInDisc(pix, pxPerMm, half, r) {
  const w = pix.getWidth(), h = pix.getHeight(), n = pix.getNumberOfComponents(), px = pix.getPixels();
  let ink = 0, all = 0;
  const cx = w / 2, cy = h / 2, R = r * pxPerMm * 0.85;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > R) continue;
    all++;
    const o = (y * w + x) * n;
    if (px[o] + px[o + 1] + px[o + 2] < 600) ink++;
  }
  return all ? ink / all : 0;
}

// ————————————————— مجموعهٔ آزمون —————————————————
export async function runSuite({ loaded, sets, R, OUT, ROOT, QUICK }) {
  const F = loaded.find((t) => t.id === "final") ?? loaded[loaded.length - 1];
  const { DEFAULT_M: M0, DEFAULT_E: E0, DEFAULT_S: S0 } = F.fields;
  const SEAM = { ...S0, seam: { ...S0.seam, on: true } };
  const mu = await renderer();
  const pj = await pdfjsRenderer();
  const r2 = (v) => Math.round(v * 100) / 100;
  // ادعای «خط طول‌صفر در pdf.js دیده نمی‌شود»: فایل یک‌نقطه‌ای مستقل، در هر دو موتور
  R.onePoint = { pdfjs: pj ? pj.version : null };
  for (const kind of ["zero-length", "filled-circle"]) {
    const bytes = onePointPdf(kind);
    R.onePoint[kind] = {
      pdfjs: pj ? r2((await pj.inkAt(bytes, 0, [[10, 10]], 0.75))[0]) : null,
      mupdf: mu ? (() => { try { return r2(inkInDisc(mu.crop(bytes, 0, 10, 10, 2, 40), 40, 2, 0.75)); } catch (e) { return null; } })() : null,
    };
  }
  mkdirSync(join(OUT, "pdf"), { recursive: true });
  mkdirSync(join(OUT, "png"), { recursive: true });

  for (const T of loaded) {
    const X = (R.targets[T.id].suite = { pdf: {}, gate: {}, empty: {}, hints: {}, parse: {}, render: {} });
    // ——— PDFها ———
    const p0s = make(T, M0, E0, SEAM);
    const wide = make(T, { ...M0, waist: 120, hip: 200, dress: 160 }, { ...E0, eh: 50 }, { ...SEAM, cut: "dress" });
    X.defaultRed = p0s.audit.filter((r) => r.level === "bad").map((r) => r.id);
    X.wideRed = wide.audit.filter((r) => r.level === "bad").map((r) => r.id);
    for (const P of PAPERS) {
      const p = P.wide ? wide : p0s;
      try {
        const bytes = await toPdf(T, p, P.paper);
        const { m, doc } = checkPdf(bytes, P.paper, p);
        X.pdf[P.id] = m;
        if (T.id !== "fable") writeFileSync(join(OUT, "pdf", `${T.id}-${P.id}.pdf`), bytes);
        if (mu && T.id !== "fable") {
          // نقطه: اولین دایره/خط طول صفرِ درون کادر دیدنی یک برگ الگو
          const gi = doc.pages.findIndex((g) => g.form);
          const g = doc.pages[gi];
          const dot = g?.prims.find((q) => q.form && q.box.x0 > 14 && q.box.x1 < g.w - 14 && q.box.y0 > 14 && q.box.y1 < g.h - 24 && ((q.kind === "fill" && q.sub[0]?.curves >= 4 && q.box.x1 - q.box.x0 < 2.4 && q.box.x1 - q.box.x0 > 0.8) || (isLine2(q) && q.box.x1 - q.box.x0 < 1e-9 && q.box.y1 - q.box.y0 < 1e-9)));
          if (pj && P.id === "A4" && g) {
            // همهٔ نقطه‌های دیدنیِ همین برگ در pdf.js؛ کمترین سهم جوهر گزارش می‌شود
            const all = g.prims.filter((q) => q.form && q.box.x0 > 14 && q.box.x1 < g.w - 14 && q.box.y0 > 14 && q.box.y1 < g.h - 24 && ((q.kind === "fill" && q.sub[0]?.curves >= 4 && q.box.x1 - q.box.x0 < 2.4 && q.box.x1 - q.box.x0 > 0.8) || (isLine2(q) && q.box.x1 - q.box.x0 < 1e-9 && q.box.y1 - q.box.y0 < 1e-9)));
            try {
              const inks = await pj.inkAt(bytes, gi, all.map((q) => [(q.box.x0 + q.box.x1) / 2, (q.box.y0 + q.box.y1) / 2]), 0.75);
              X.render.pdfjsDots = inks.length;
              X.render.pdfjsMin = inks.length ? r2(Math.min(...inks)) : null;
            } catch (e) {
              X.render.pdfjsMin = null;
            }
          }
          if (dot && P.id === "A4") {
            const cx = (dot.box.x0 + dot.box.x1) / 2, cy = (dot.box.y0 + dot.box.y1) / 2;
            try {
              const pix = mu.crop(bytes, gi, cx, cy, 4, 60);
              X.render.dotInk = Math.round(inkInDisc(pix, 60, 4, 0.75) * 1000) / 1000;
              writeFileSync(join(OUT, "png", `${T.id}-A4-dot-crop.png`), pix.asPNG());
            } catch (e) {
              X.render.dotInk = null;
            }
          }
          if (T.id === "final") {
            const shots = { A4: [0, 1, gi], A3: [gi], "custom-148x210": [0, 1, 2, gi], "custom-210x148": [0], "custom-914x1300": [gi], "wide-148x210": [2] }[P.id] ?? [];
            for (const i of shots) {
              const pix = mu.page(bytes, i, Math.min(5, 1500 / Math.max(doc.pages[i].w, doc.pages[i].h)));
              writeFileSync(join(OUT, "png", `final-${P.id}-p${i + 1}.png`), pix.asPNG());
              X.render.pages = (X.render.pages ?? 0) + 1;
            }
          }
        }
      } catch (e) {
        X.pdf[P.id] = { error: String(e?.message ?? e).slice(0, 120) };
      }
    }
    // ——— SVG: واحد و اندازهٔ کادر ———
    try {
      const svg = toSvg(T, p0s);
      const w = /width="([\d.]+)mm"/.exec(svg), vb = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg);
      X.svgUnitErr = w && vb ? Math.abs(+w[1] - +vb[1]) : NaN;
      // مختصات خط‌های الگو در SVG باید همان مختصات صحنه (میلی‌متر) باشد
      const n4 = (v) => String(Math.round(v * 1e4) / 1e4);
      const pairs = new Set();
      for (const mt of svg.matchAll(/ d="([^"]+)"/g)) for (const q of mt[1].matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)) pairs.add(`${q[1]},${q[2]}`);
      X.svgPts = 0;
      X.svgMiss = 0;
      for (const it of p0s.scene.items) {
        if (it.t !== "path" || !p0s.layers.has(it.layer)) continue;
        for (const g of it.segs) for (const q of [g.a, g.b]) {
          X.svgPts++;
          if (!pairs.has(`${n4(q.x)},${n4(q.y)}`)) X.svgMiss++;
        }
      }
      X.svgDots = (svg.match(/<circle /g) ?? []).length - p0s.scene.items.filter((it) => it.t === "dot" && p0s.layers.has(it.layer)).length;
      if (T.id === "final") writeFileSync(join(OUT, "pdf", "final-default.svg"), svg);
    } catch (e) {
      X.svgUnitErr = NaN;
    }

    // ——— دروازه: الگوی دارای ردیف قرمز نباید فایل بدهد؛ الگوی سالم باید بدهد ———
    const red = [], clean = [];
    const want = QUICK ? 4 : 12;
    for (const s of sets) {
      if (red.length >= want && clean.length >= want) break;
      for (const on of [false, true]) {
        try {
          const q = make(T, s.M, s.E, { ...s.S, seam: { ...s.S.seam, on } });
          const bad = q.audit.some((r) => r.level === "bad");
          if (bad && red.length < want) red.push(q);
          if (!bad && clean.length < want) clean.push(q);
        } catch (e) { /* در جاروب شمرده شده */ }
      }
    }
    const G = (X.gate = { red: red.length, redPdfOut: 0, redSvgOut: 0, clean: clean.length, cleanPdfFail: 0, cleanSvgFail: 0 });
    for (const q of red) {
      try { await toPdf(T, q, "A4", { title: "آزمون", client: "" }); G.redPdfOut++; } catch (e) { if (e?.name !== "ExportBlocked") G.redPdfOut += 0; }
      try { toSvg(T, q); G.redSvgOut++; } catch (e) { /* بسته شد */ }
    }
    for (const q of clean) {
      try { const d = parsePdf(await toPdf(T, q, "A4", { title: "آزمون", client: "" })); if (d.bad || !d.pages.length) G.cleanPdfFail++; } catch (e) { G.cleanPdfFail++; }
      try { const s = toSvg(T, q); if (!/^<\?xml/.test(s) || /NaN|Infinity/.test(s)) G.cleanSvgFail++; } catch (e) { G.cleanSvgFail++; }
    }
    // پنجرهٔ خروجیِ واقعی (react-dom/server): دکمه‌ها و هشدارها
    G.dialog = "—";
    if (T.renderDialog) {
      const html = (q) => T.renderDialog({ draft: q.draft, scene: q.scene, audit: q.audit, body: q.body, layers: q.layers, title: "آزمون", client: "", onClose() {} });
      const disabled = (h, label) => {
        const mt = new RegExp(`<button[^>]*>(?:(?!</button>)[\\s\\S])*?${label}</button>`).exec(h);
        return mt ? /\sdisabled(=""|\s|>)/.test(mt[0].slice(0, mt[0].indexOf(">") + 1)) : null;
      };
      try {
        G.dlgRedEnabled = 0;
        for (const q of red) {
          const h = html(q);
          if (disabled(h, "گرفتن PDF") !== true) G.dlgRedEnabled++;
          if (disabled(h, "گرفتن SVG") !== true) G.dlgRedEnabled++;
        }
        G.dlgCleanDisabled = 0;
        for (const q of clean) if (disabled(html(q), "گرفتن SVG") !== false) G.dlgCleanDisabled++;
        // هشدارهای اندازه (checkBody) باید در پنجره دیده شوند
        G.bodyMsgs = 0;
        G.bodyHidden = 0;
        G.warnHidden = 0;
        for (const q of [...red, ...clean]) {
          const h = html(q);
          for (const w of q.body) {
            G.bodyMsgs++;
            if (!h.includes(w.msg)) G.bodyHidden++;
          }
          for (const r of q.audit.filter((r) => r.level === "warn")) if (!h.includes(r.label)) G.warnHidden++;
        }
        G.dialog = "ok";
      } catch (e) {
        G.dialog = `error: ${String(e).slice(0, 80)}`;
      }
    }

    // ——— افت سرشانه بیشتر از طول سرشانه: خروجی بسته و پیام روشن ———
    const Dr = (X.drop = { n: 0, out: 0, unclear: 0 });
    for (const s of sets.filter((q) => q.tag === "x-shoulder-drop")) {
      try {
        const q = make(T, s.M, s.E, s.S);
        const m = measureScene(q.scene, s.M, s.E);
        if (!(Math.abs(m.front.shoulder - s.M.sh) > 0.05 || Math.abs(m.back.shoulder - s.M.sh) > 0.05)) continue;
        Dr.n++;
        let out = 0;
        try { await toPdf(T, q, "A4", { title: "آزمون", client: "" }); out = 1; } catch (e) { /* بسته */ }
        try { toSvg(T, q); out = 1; } catch (e) { /* بسته */ }
        Dr.out += out;
        const said = [...q.audit.filter((r) => r.level !== "ok").map((r) => `${r.label} ${r.note ?? ""}`), ...q.body.map((w) => w.msg)];
        // پیام روشن: هم افت سرشانه را بگوید، هم نام اندازه‌هایی که باید دوباره دیده شوند
        if (!said.some((t) => /افت/.test(t) && /سرشانه/.test(t) && /(دور سینه|بالاسینه|گودی)/.test(t))) Dr.unclear++;
      } catch (e) { /* در جاروب شمرده شده */ }
    }

    // ——— هیچ لایهٔ چاپی ———
    const p0 = make(T, M0, E0, S0);
    const E = (X.empty = { cases: 0, broken: 0 });
    for (const layers of [new Set(), new Set(["seam"]), new Set(["formula"])]) {
      for (const kind of ["plan", "pdf", "svg", "svg-none"]) {
        E.cases++;
        try {
          if (kind === "plan") {
            const plans = T.pdf.planTiles(p0.scene, PIECES, layers, "A4");
            if (!plans.every((q) => [q.box.x0, q.box.y0, q.box.x1, q.box.y1, q.ox, q.oy, q.cols, q.rows].every(Number.isFinite))) E.broken++;
          } else if (kind === "pdf") {
            const d = parsePdf(await toPdf(T, p0, "A4", { layers, title: "آزمون", client: "" }));
            if (d.bad || d.pages.some((g) => !Number.isFinite(g.w + g.h))) E.broken++;
          } else {
            const s = toSvg(T, p0, { layers, text: kind === "svg" ? "outline" : "none" });
            if (/NaN|Infinity/.test(s)) E.broken++;
          }
        } catch (e) {
          if (!refusal(e)) E.broken++;
        }
      }
    }

    // ——— راهنمای فیلدها در برابر قراردادی که از روی رسم دیده می‌شود ———
    const ms = measureScene(p0.scene, M0, E0);
    const hint = Object.fromEntries(T.fields.M_FIELDS.map((f) => [f.key, f.hint]));
    const H = (X.hints = { checked: 0, wrong: [] });
    const expect = (key, holds, re) => {
      if (!holds) return;
      H.checked++;
      if (!re.test(hint[key])) H.wrong.push(key);
    };
    expect("bl", near(ms.conv.blFromSideNeck, M0.bl, 0.01) && !near(ms.conv.blFromNape, M0.bl, 0.01), /کنار گردن/);
    expect("shirt", near(ms.conv.shirtFromSideNeck, M0.shirt, 0.01), /کنار گردن/);
    expect("dress", near(ms.conv.dressFromSideNeck, M0.dress, 0.01), /کنار گردن/);
    expect("wh", near(ms.conv.whVertical, M0.wh, 0.01), /عمود/);
    expect("sbp", near(ms.front.sbp, M0.sbp, 0.01), /کنار گردن/);
    expect("sl", near(ms.sleeve.len, M0.sl, 0.01), /سرشانه|سر شانه|نوک کاپ/);

    // ——— parseNum ———
    const cases = [["12,5", 12.5], ["12/5", 12.5], ["12.5", 12.5], ["۱۲٫۵", 12.5], ["١٢٫٥", 12.5], ["۱۲/۵", 12.5], ["12،5", 12.5], ["−3", -3], ["-3,25", -3.25], [" 41 ", 41], [".5", 0.5], ["5.", 5], ["1,2,3", null], ["abc", null], ["", null], ["1/2/3", null]];
    X.parse = { cases: cases.length, wrong: cases.filter(([s, v]) => T.format.parseNum(s) !== v).length, values: cases.map(([s]) => T.format.parseNum(s)) };
  }

  // ——— الگوی پیش‌فرض: این نسخه در برابر پایه ———
  const B = loaded.find((t) => t.id === "base");
  if (B && F !== B) {
    const D = (R.defaultDiff = { seamOff: {}, pieces: {} });
    const a = make(B, M0, E0, S0), b = make(F, M0, E0, S0);
    const ma = measureScene(a.scene, M0, E0), mb = measureScene(b.scene, M0, E0);
    const row = (k, x, y) => (D.seamOff[k] = { base: x, final: y, diff: y - x });
    row("chest", 2 * ma.front.narrow, 2 * mb.front.narrow);
    row("frontArm", ma.front.len, mb.front.len);
    row("backArm", ma.back.len, mb.back.len);
    row("backNarrow", ma.back.narrow, mb.back.narrow);
    row("capH", ma.sleeve.capH, mb.sleeve.capH);
    row("capLen", ma.sleeve.capB + ma.sleeve.capF, mb.sleeve.capB + mb.sleeve.capF);
    row("bustGirth", ma.girth.bust, mb.girth.bust);
    row("waistGirth", ma.girth.waist, mb.girth.waist);
    const dense = (sc, piece) => sc.items.filter((it) => it.t === "path" && it.piece === piece && it.layer === "outline" && ["main", "stitch"].includes(it.stroke)).flatMap((it) => poly(it.segs, 200));
    for (const piece of PIECES) {
      const pa = dense(a.scene, piece), pb = dense(b.scene, piece);
      let worst = 0;
      for (const q of pb) {
        let best = Infinity;
        for (const r of pa) {
          const d = (q.x - r.x) ** 2 + (q.y - r.y) ** 2;
          if (d < best) best = d;
        }
        worst = Math.max(worst, Math.sqrt(best));
      }
      D.pieces[piece] = worst; // mm
    }
    D.pagesA4 = { base: R.targets.base.suite.pdf.A4?.pages, final: R.targets.final.suite.pdf.A4?.pages };
  }
  R.render = mu ? "mupdf" : "skipped (mupdf نصب نیست)";
  // ——— ساخت: tsc و vite روی همین پوشه (در حالت --quick اجرا نمی‌شود) ———
  const bc = (R.build = QUICK ? null : buildCheck(ROOT));

  // ————————————————— جدول نهایی —————————————————
  const ids = loaded.map((t) => t.id);
  const sw = (id) => R.targets[id].sweep, su = (id) => R.targets[id].suite;
  const pdfAll = (id, f) => PAPERS.map((P) => su(id).pdf[P.id]).map((m) => (m && !m.error ? f(m) : NaN));
  const max = (a) => (a.some((v) => !Number.isFinite(v)) ? NaN : Math.max(...a));
  const sum = (a) => a.reduce((n, v) => n + v, 0);
  const pct = (a, b) => (b ? Math.round((1000 * a) / b) / 10 : 0);
  const mm = (cm) => Math.round(cm * 1000) / 100; // cm → mm با دو رقم
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  const zero = (v) => v === 0;
  const C = [];
  const add = (req, label, f, pass) => C.push({ req, label, f, pass });
  add("۱", "کارور جلو: الگوهای شدنی که باریک‌ترین جای حلقهٔ بسته بیش از ۰٫۵ میلی‌متر با نصف کارور فرق دارد", (i) => sw(i).r1.miss, zero);
  add("۱", "کارور جلو: بزرگ‌ترین خطا در الگوهای شدنی (میلی‌متر)", (i) => mm(sw(i).r1.maxMiss), (v) => v <= 0.5);
  add("۱", "کارور جلو: سرِ شانه درون خط کارور (رسم‌نشدنی دقیق) و بدون هیچ هشدار", (i) => sw(i).r1.tipUnflagged, zero);
  add("۱", "کارور جلو: سرِ شانه درون خط، ولی حلقه از خودِ سرِ شانه هم تورفته‌تر یا دوباره به درون خط برگشته (بدون ردیف قرمز)", (i) => sw(i).r1.tipDip ?? 0, zero);
  add("۱", "کارور جلو: زیر بغل درون خط کارور و بدون ردیف قرمز", (i) => sw(i).r1.underNotRed, zero);
  add("۲", "خط برش: الگوهای قابل خروجی با تقاطع، زائده، باز بودن یا بریدن الگو", (i) => sw(i).r2.anyExportable, zero);
  add("۲", "خط برش: همین نقص‌ها در همهٔ الگوهای دارای جای دوخت (حتی قرمزها)", (i) => sw(i).r2.any, null);
  add("۲", "خط برش: شمار قطعه‌های دارای تقاطع با خود / دارای زائده", (i) => `${sw(i).r2.cross} / ${sw(i).r2.spur}`, null);
  add("۲", "خط برش: الگوهای قابل خروجی که خط برش بیش از ۰٫۳ میلی‌متر از کوچک‌ترین جای دوختِ همان الگو به خط دوخت نزدیک‌تر است", (i) => `${sw(i).r2.thin} از ${sw(i).r2.thinN}`, (v) => String(v).startsWith("0 "));
  add("۲", "خط برش: بزرگ‌ترین کمبود جای دوخت در الگوهای قابل خروجی (میلی‌متر)", (i) => Math.round(Math.max(0, sw(i).r2.thinMax) * 100) / 100, null);
  add("۳", "حلقهٔ پشت: الگوهای شدنی که حلقه از خط پهنای پشت تو رفته", (i) => sw(i).r3.narrow, zero);
  add("۳", "حلقهٔ پشت: بزرگ‌ترین تورفتگی در الگوهای شدنی (میلی‌متر)", (i) => mm(Math.max(0, sw(i).r3.maxShort)), (v) => v <= 0.5);
  add("۳", "حلقهٔ پشت: سرِ شانه درون خط پهنای پشت و بدون هیچ هشدار", (i) => sw(i).r3.tipUnflagged, zero);
  add("۳", "حلقهٔ پشت: سرِ شانه درون خط، ولی حلقه از خودِ سرِ شانه هم تورفته‌تر یا دوباره به درون خط برگشته (بدون ردیف قرمز)", (i) => sw(i).r3.tipDip ?? 0, zero);
  add("۳", "حلقهٔ پشت: زیر بغل درون خط پهنای پشت و بدون ردیف قرمز", (i) => sw(i).r3.underNotRed, zero);
  add("۴", "دروازه: الگوی دارای ردیف قرمز که PDF داد", (i) => su(i).gate.redPdfOut, zero);
  add("۴", "دروازه: الگوی دارای ردیف قرمز که SVG داد", (i) => su(i).gate.redSvgOut, zero);
  add("۴", "دروازه: الگوی سالم که PDF یا SVG نداد", (i) => su(i).gate.cleanPdfFail + su(i).gate.cleanSvgFail, zero);
  add("۴", "پنجرهٔ خروجی: دکمهٔ فعال با ردیف قرمز", (i) => su(i).gate.dlgRedEnabled ?? "—", zero);
  add("۴", "پنجرهٔ خروجی: هشدار اندازه (checkBody) که دیده نمی‌شود", (i) => (su(i).gate.dialog === "ok" ? `${su(i).gate.bodyHidden} از ${su(i).gate.bodyMsgs}` : "—"), (v) => String(v).startsWith("0 "));
  add("۵", "الگوهای دارای ردیف قرمز (از همهٔ الگوها)", (i) => `${sw(i).red} (${pct(sw(i).red, sw(i).n)}٪)`, null);
  add("۵", "ردیف قرمز بدون هیچ نقص مستقل در رسم (مسدودی کاذب)", (i) => sw(i).unconfirmed, zero);
  add("۵", "نقص سخت در رسم بدون ردیف قرمز (از دست رفته)", (i) => sw(i).missed, zero);
  add("۶", "PDF: نقطهٔ الگو که دایرهٔ توپر نیست", (i) => max(pdfAll(i, (m) => m.dotsMissing)), zero);
  add("۶", "PDF: خط به طول صفر", (i) => sum(pdfAll(i, (m) => m.zero)), zero);
  add("۶", "pdf.js: کمترین سهم جوهر در دایرهٔ نقطه‌های یک برگ الگو (۱ = کاملاً پر)", (i) => su(i).render.pdfjsMin ?? "—", (v) => v === "—" || v >= 0.9);
  add("۷", "PDF: متنی که از برگ بیرون زده (نام و عنوان بلند)", (i) => sum(pdfAll(i, (m) => m.offPage)), zero);
  add("۷", "PDF: جفت متنِ افتاده روی هم", (i) => sum(pdfAll(i, (m) => m.overlap)), zero);
  add("۷", "PDF: شمارهٔ برگ بیرون از خانهٔ خودش در نقشهٔ چیدن", (i) => `${sum(pdfAll(i, (m) => m.tileOverflow))} از ${sum(pdfAll(i, (m) => m.tileCells))}`, (v) => String(v).startsWith("0 "));
  add("۸", "بدون لایهٔ چاپی: کادر بی‌نهایت یا فایل خراب", (i) => `${su(i).empty.broken} از ${su(i).empty.cases}`, (v) => String(v).startsWith("0 "));
  add("۹", "کاپ آستین: طول کاپ بیش از ۰٫۵ میلی‌متر دور از هدف", (i) => sw(i).r9.capMiss, null);
  add("۹", "کاپ آستین: همین حالت ولی حل‌کننده «موفق» گزارش داده", (i) => sw(i).r9.solverOk, zero);
  add("۹", "کاپ آستین: همین حالت بدون ردیف قرمز", (i) => sw(i).r9.rowOk, zero);
  add("۱۰", "راهنمای فیلد ناسازگار با قرارداد رسم", (i) => `${su(i).hints.wrong.length} از ${su(i).hints.checked}${su(i).hints.wrong.length ? ` (${su(i).hints.wrong.join("، ")})` : ""}`, (v) => String(v).startsWith("0 "));
  add("۱۱", "سرشانهٔ کشیده‌شده با اندازه نمی‌خواند (افت بیشتر از طول)", (i) => sw(i).r11.miss, null);
  add("۱۱", "همین حالت بدون ردیف قرمز", (i) => sw(i).r11.notRed, zero);
  add("۱۱", "الگوهای هدفمندِ «افت بیشتر از طول سرشانه» که PDF یا SVG می‌دهند", (i) => `${su(i).drop.out} از ${su(i).drop.n}`, (v) => String(v).startsWith("0 "));
  add("۱۱", "همان الگوها بدون پیامی که افت سرشانه و اندازه‌های مشکوک را نام ببرد", (i) => `${su(i).drop.unclear} از ${su(i).drop.n}`, (v) => String(v).startsWith("0 "));
  add("۱۲", "مربع ۱۰۰×۱۰۰: شمار در هر فایل (باید ۱ باشد)", (i) => pdfAll(i, (m) => m.squares).join("، "), (v) => /^1(، 1)*$/.test(String(v)));
  add("۱۲", "مربع ۱۰۰×۱۰۰: بزرگ‌ترین خطا (میلی‌متر)", (i) => r4(max(pdfAll(i, (m) => m.squareErr))), (v) => v <= 0.01);
  add("۱۲", "خط‌کش ۵۰: برگ الگوی بدون خط‌کش", (i) => sum(pdfAll(i, (m) => m.tilePages - m.rulers)), zero);
  add("۱۲", "خط‌کش ۵۰: بزرگ‌ترین خطا (میلی‌متر)", (i) => r4(max(pdfAll(i, (m) => m.rulerErr))), (v) => v <= 0.01);
  add("۱۲", "مقیاس خودِ الگو روی برگ: خطا در هر ۱۰۰۰ میلی‌متر", (i) => r4(max(pdfAll(i, (m) => m.scaleErr)) * 1000), (v) => v <= 0.01);
  add("۱۲", "مختصات خط‌های الگو در PDF که با صحنه یکی نیست", (i) => `${sum(pdfAll(i, (m) => m.sceneMiss))} از ${sum(pdfAll(i, (m) => m.scenePts))}`, (v) => String(v).startsWith("0 "));
  add("۱۲", "برگ کوچک‌شده: شمار / خط‌کش روی آن‌ها", (i) => `${sum(pdfAll(i, (m) => m.scaled))} / ${sum(pdfAll(i, (m) => m.falseRulers))}`, (v) => String(v).endsWith("/ 0"));
  add("۱۲", "نوار متر برگ‌های ۱:۱: بزرگ‌ترین خطا (میلی‌متر)", (i) => r4(max(pdfAll(i, (m) => m.tapeErr))), (v) => v <= 0.01);
  add("۱۲", "SVG: اختلاف پهنای سند (mm) با viewBox", (i) => r4(su(i).svgUnitErr), (v) => v <= 0.001);
  add("۱۲", "SVG: مختصات خط‌های الگو که با صحنه یکی نیست", (i) => `${su(i).svgMiss} از ${su(i).svgPts}`, (v) => String(v).startsWith("0 "));
  add("۱۳", "parseNum: پاسخ نادرست", (i) => `${su(i).parse.wrong} از ${su(i).parse.cases}`, (v) => String(v).startsWith("0 "));
  add("۱۳", "parseNum: تفاوت با نسخهٔ پایه", (i) => (R.targets.base ? su(i).parse.values.filter((v, k) => v !== su("base").parse.values[k]).length : "—"), (v) => v === 0 || v === "—");
  add("۱۳", "کاغذ دلخواه: برگی که اندازه‌اش چرخیده یا عوض شده", (i) => sum(pdfAll(i, (m) => m.rotated + m.mediaWrong)), zero);
  add("ساخت", "tsc --noEmit: شمار خطا", (i) => (i === "final" && bc ? bc.tscErrors ?? "اجرا نشد" : "—"), (v) => v === 0 || v === "—");
  add("ساخت", "vite build: کد خروج", (i) => (i === "final" && bc ? bc.vite ?? "اجرا نشد" : "—"), (v) => v === 0 || v === "—");
  add("—", "خطای اجرا (crash) در جاروب", (i) => sw(i).crash, zero);
  add("—", "PDF: عدد نامعتبر (NaN/Infinity) در فایل‌ها", (i) => sum(pdfAll(i, (m) => m.bad)), zero);

  const rows = C.map((c) => ({ req: c.req, label: c.label, v: Object.fromEntries(ids.map((i) => { let v; try { v = c.f(i); } catch (e) { v = "خطا"; } return [i, { v, ok: v === "—" || !c.pass ? null : c.pass(v) === true }]; })) }));
  R.table = rows;
  R.fail = rows.filter((r) => r.v.final && r.v.final.ok === false).length;
  const cell = (x) => `${typeof x.v === "number" && Number.isNaN(x.v) ? "—" : x.v}${x.ok === null ? "" : x.ok ? " ✓" : " ✗"}`;
  const names = { base: "پایه", fable: "fable", final: "final-v2" };
  const L = [];
  L.push(`بذر ${R.seed}، ${R.sets} مجموعهٔ اندازه، هر کدام با و بدون جای دوخت = ${R.patterns} الگو برای هر نسخه. ✓ یعنی آزمون گذشت، ✗ یعنی رد شد؛ ردیف بدون نشان فقط گزارش است.`);
  L.push("");
  L.push(`| بند | آزمون | ${ids.map((i) => names[i]).join(" | ")} |`);
  L.push(`|---|---|${ids.map(() => "---").join("|")}|`);
  for (const r of rows) L.push(`| ${r.req} | ${r.label} | ${ids.map((i) => cell(r.v[i])).join(" | ")} |`);
  L.push("");
  const hist = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k}: ${v}`).join("، ") || "—";
  L.push("ردیف‌های قرمز به تفکیک شناسه (یک الگو می‌تواند چند ردیف قرمز داشته باشد):");
  L.push("");
  for (const i of ids) L.push(`- ${names[i]}: ${hist(sw(i).redIds)}`);
  L.push("");
  L.push("ردیف قرمزِ بدون نقص مستقل، به تفکیک شناسه:");
  L.push("");
  for (const i of ids) L.push(`- ${names[i]}: ${hist(sw(i).unconfirmedIds)}`);
  L.push("");
  L.push("نقص سختِ بدون ردیف قرمز، به تفکیک نوع:");
  L.push("");
  for (const i of ids) L.push(`- ${names[i]}: ${hist(sw(i).missedKinds)}`);
  L.push("");
  const gn = { real: "بدن واقع‌نما", edge: "پیش‌فرض و یک فیلد در سر بازه", wide: "تصادفی در کل بازهٔ فیلدها", targeted: "حدی هدفمند" };
  L.push("سهم الگوهای دارای ردیف قرمز به تفکیک نوع مجموعه:");
  L.push("");
  for (const g of Object.keys(gn)) {
    if (!sw(ids[0]).byTag?.[g]) continue;
    L.push(`- ${gn[g]} (${sw(ids[0]).byTag[g].n} الگو): ${ids.map((i) => `${names[i]} ${sw(i).byTag[g].red} (${pct(sw(i).byTag[g].red, sw(i).byTag[g].n)}٪)`).join("، ")}`);
  }
  L.push("");
  if (bc) L.push(`ساخت final-v2: tsc --noEmit کد خروج ${bc.tsc}، vite build کد خروج ${bc.vite}، فایل ساخته‌شده ${bc.kb} کیلوبایت.`);
  if (bc) L.push("");
  L.push(`دستهٔ الگوها در آزمون کارور جلو (final-v2): شدنی ${sw(F.id).r1.feasible}، سرِ شانه درون خط کارور ${sw(F.id).r1.tipInside} (بیشترین تورفتگی ${r4(sw(F.id).r1.tipMaxLow)} سانت)، زیر بغل درون خط ${sw(F.id).r1.underInside}.`);
  L.push(`دستهٔ الگوها در آزمون حلقهٔ پشت (final-v2): شدنی ${sw(F.id).r3.feasible}، سرِ شانه درون خط پهنای پشت ${sw(F.id).r3.tipInside}، زیر بغل درون خط ${sw(F.id).r3.underInside}.`);
  if (sw(F.id).capWhy) L.push(`نتیجهٔ حل‌کنندهٔ کاپ آستین (final-v2): ${hist(sw(F.id).capWhy)}.`);
  L.push("");
  L.push("فایل‌های PDF ساخته‌شده از الگوی پیش‌فرض با جای دوخت (برگ / برگ الگو / کیلوبایت):");
  L.push("");
  for (const i of ids) L.push(`- ${names[i]}: ${PAPERS.map((P) => { const m = su(i).pdf[P.id]; return `${P.id}: ${m?.error ? `خطا (${m.error})` : `${m.pages} / ${m.tilePages} / ${m.kb}`}`; }).join("؛ ")}`);
  L.push("");
  if (F.draft.MIN_UNDERARM !== undefined) L.push(`ثابت‌های کد final-v2 که در گزارش نام برده شده‌اند: MIN_UNDERARM = ${F.draft.MIN_UNDERARM} سانت (کمترین درز زیر بغل آستین)، DOT_R = ${F.pdf.DOT_R} میلی‌متر (شعاع نقطه در PDF).`);
  L.push("");
  L.push(`ردیف‌های قرمز الگوی پیش‌فرض / الگوی پهنِ آزمون نقشهٔ چیدن: ${ids.map((i) => `${names[i]} ${su(i).defaultRed.length} / ${su(i).wideRed.length}`).join("، ")}.`);
  L.push("");
  L.push(`رندر: ${R.render}${su(F.id).render.pages ? `؛ ${su(F.id).render.pages} برگ از final-v2 به PNG در audit/out/png` : ""}. سهم جوهر درون دایرهٔ یک نقطهٔ الگو در رندر MuPDF: ${ids.filter((i) => i !== "fable").map((i) => `${names[i]} ${su(i).render.dotInk ?? "—"}`).join("، ")}.`);
  const op = R.onePoint, show = (v) => (v === null || v === undefined ? "اجرا نشد" : v);
  L.push("");
  L.push(`فایل آزمایشی یک‌نقطه‌ای (مستقل از برنامه)، سهم جوهر درون دایرهٔ نقطه: خط طول‌صفر با سر گرد: pdf.js ${show(op["zero-length"].pdfjs)}، MuPDF ${show(op["zero-length"].mupdf)}؛ دایرهٔ توپر: pdf.js ${show(op["filled-circle"].pdfjs)}، MuPDF ${show(op["filled-circle"].mupdf)}. ${op.pdfjs ? `نسخهٔ pdfjs-dist ${op.pdfjs}، رندر روی canvas بستهٔ ‎@napi-rs/canvas در Node (نه در مرورگر).` : "pdf.js نصب نیست."}`);
  if (R.defaultDiff) {
    const D = R.defaultDiff, f2 = (v) => (Math.round(v * 100) / 100).toFixed(2);
    const nm = { chest: "کارور جلو با پنس بسته (۲ × باریک‌ترین جای حلقه)", frontArm: "طول حلقهٔ جلو", backArm: "طول حلقهٔ پشت", backNarrow: "باریک‌ترین جای حلقهٔ پشت از وسط پشت", capH: "ارتفاع کاپ آستین", capLen: "طول کاپ آستین", bustGirth: "دور سینه روی خط حلقه", waistGirth: "دور کمر با پنس بسته" };
    L.push("");
    L.push("الگوی پیش‌فرض، بدون جای دوخت، اندازه‌گیری مستقل از روی رسم (سانتی‌متر):");
    L.push("");
    L.push("| اندازه | پایه | final-v2 | تفاوت |");
    L.push("|---|---|---|---|");
    for (const [k, v] of Object.entries(D.seamOff)) L.push(`| ${nm[k]} | ${f2(v.base)} | ${f2(v.final)} | ${f2(v.diff)} |`);
    L.push("");
    L.push(`بیشترین جابه‌جایی خط الگوی پیش‌فرض نسبت به پایه (میلی‌متر): پشت ${f2(D.pieces.back)}، جلو ${f2(D.pieces.front)}، آستین ${f2(D.pieces.sleeve)}. شمار برگ PDF روی A4: پایه ${D.pagesA4.base}، final-v2 ${D.pagesA4.final}.`);
  }
  L.push("");
  L.push(`نتیجه: ${R.fail === 0 ? "همهٔ آزمون‌های final-v2 گذشت" : `${R.fail} آزمون final-v2 رد شد`}؛ آزمون‌های ردشدهٔ پایه: ${rows.filter((r) => r.v.base?.ok === false).length} از ${rows.filter((r) => r.v.base && r.v.base.ok !== null).length}.`);
  const md = L.join("\n");
  console.log(`\n${md}\n`);
  if (!QUICK) {
    writeFileSync(join(OUT, "summary.md"), `${md}\n`);
    const rp = join(ROOT, "REPORT.fa.md");
    if (existsSync(rp)) {
      const src = readFileSync(rp, "utf8");
      const a = "<!-- AUDIT:BEGIN -->", b = "<!-- AUDIT:END -->";
      if (src.includes(a) && src.includes(b)) writeFileSync(rp, `${src.slice(0, src.indexOf(a) + a.length)}\n${md}\n${src.slice(src.indexOf(b))}`);
    }
  }
  return { fail: R.fail };
}

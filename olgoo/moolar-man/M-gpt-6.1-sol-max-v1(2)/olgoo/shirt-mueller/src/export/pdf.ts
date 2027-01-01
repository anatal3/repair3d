import { jsPDF } from "jspdf";
import type { Seg } from "../core/bezier";
import type { Draft, PatternPiece } from "../core/types";
import { FONT_DATA } from "../assets/font";
import { evidenceFor, FIELDS, FIT_LABEL, ORIGIN_LABEL } from "../core/fields";
import { assertExportable } from "./guard";
import { planTiles, type PrintOptions, type PrintPlan } from "./tiles";

function path(
  doc: jsPDF,
  segs: Seg[],
  map: (x: number, y: number) => [number, number],
  closed = false,
) {
  const ops: { op: string; c: number[] }[] = [];
  let x = NaN,
    y = NaN;
  segs.forEach((s) => {
    if (
      !Number.isFinite(x) ||
      Math.abs(s.a.x - x) > 1e-6 ||
      Math.abs(s.a.y - y) > 1e-6
    )
      ops.push({ op: "m", c: map(s.a.x, s.a.y) });
    if (s.k === "L") ops.push({ op: "l", c: map(s.b.x, s.b.y) });
    else
      ops.push({
        op: "c",
        c: [
          ...map(s.c1.x, s.c1.y),
          ...map(s.c2.x, s.c2.y),
          ...map(s.b.x, s.b.y),
        ],
      });
    x = s.b.x;
    y = s.b.y;
  });
  if (closed) ops.push({ op: "h", c: [] });
  doc.path(ops).stroke();
}
function text(
  doc: jsPDF,
  str: string | string[],
  x: number,
  y: number,
  size = 9,
  align: "left" | "center" | "right" = "right",
) {
  doc.setFontSize(size);
  doc.text(str, x, y, { align });
}
function drawPiece(
  doc: jsPDF,
  p: PatternPiece,
  d: Draft,
  map: (x: number, y: number) => [number, number],
) {
  doc.setDrawColor(45, 55, 48);
  doc.setLineWidth(0.25);
  if (d.input.seamOn) {
    doc.setLineDashPattern([3, 1.8], 0);
    path(doc, p.cutPath, map, true);
    doc.setLineDashPattern([], 0);
  }
  doc.setLineWidth(0.33);
  path(doc, p.net, map, true);
  p.marks.forEach((m) => {
    doc.setDrawColor(
      m.kind === "slit" ? 110 : 105,
      m.kind === "slit" ? 60 : 117,
      m.kind === "slit" ? 50 : 105,
    );
    doc.setLineWidth(m.kind === "notch" ? 0.4 : 0.2);
    doc.setLineDashPattern(
      ["guide", "pocket", "fold"].includes(m.kind) ? [2, 1.5] : [],
      0,
    );
    path(doc, m.segs, map);
  });
  doc.setLineDashPattern([], 0);
  doc.setTextColor(40, 60, 48);
  const [x, y] = map(p.label.x, p.label.y);
  text(doc, `${p.name} | ${p.code}`, x, y, 9, "center");
  text(
    doc,
    `${p.cut} برش${p.onFold ? " روی دولای بسته" : ""}${p.mirrored ? " قرینه" : ""}`,
    x,
    y + 5,
    7,
    "center",
  );
  if (p.interfacing)
    text(
      doc,
      `${p.interfacing} لایی خالص${p.onFold ? " روی دولا" : ""}`,
      x,
      y + 9,
      6.5,
      "center",
    );
  if (p.id === "collar_stand")
    text(doc, "چپ: جادکمه؛ راست: دکمه", x, y + 13, 6, "center");
}
function frame(
  doc: jsPDF,
  plan: PrintPlan,
  name: string,
  d: Draft,
  page: number,
  sub: string,
) {
  const { width: w, height: h, options: o } = plan;
  doc.setTextColor(43, 63, 51);
  doc.setFont("helvetica");
  doc.setFontSize(7);
  const identity = `OLGOO / SHIRT ${d.input.size} / TABLE ${d.input.table} / 1:1`;
  const nameWidth = w - 2 * o.margin - doc.getTextWidth(identity) - 12;
  doc.setFont("Vazirmatn");
  doc.setFontSize(10);
  const full = `الگو | ${name.replace(/\s+/g, " ").trim()}`;
  let end = full.length;
  while (
    end > 1 &&
    doc.getTextWidth(full.slice(0, end) + (end < full.length ? "..." : "")) *
      1.1 >
      nameWidth
  )
    end--;
  text(
    doc,
    full.slice(0, end) + (end < full.length ? "..." : ""),
    w - o.margin,
    o.margin + 2,
    10,
  );
  doc.setFont("helvetica");
  text(doc, identity, o.margin, o.margin + 2, 7, "left");
  doc.setFont("Vazirmatn");
  doc.setDrawColor(145);
  doc.setLineWidth(0.2);
  doc.line(o.margin, o.margin + 6, w - o.margin, o.margin + 6);
  text(doc, sub, w - o.margin, h - o.margin - 4, 7);
  doc.setFont("helvetica");
  text(
    doc,
    `${page} / ${plan.pages} | 100% - NO FIT TO PAGE`,
    o.margin,
    h - o.margin - 4,
    7,
    "left",
  );
  doc.setFont("Vazirmatn");
}
function summary(doc: jsPDF, plan: PrintPlan, name: string, d: Draft) {
  const { width: w, height: h, options: o } = plan;
  frame(
    doc,
    plan,
    name,
    d,
    1,
    `فرم ${FIT_LABEL[d.input.fit]} | جدول ${d.input.table} | بازسازی مهندسی`,
  );
  const compact = h < 190;
  const shift = o.margin - 8;
  text(
    doc,
    "شناسنامه و راهنمای مونتاژ",
    w - o.margin,
    (compact ? 25 : 29) + shift,
    compact ? 14 : 17,
  );
  text(
    doc,
    `سایز ${d.input.size} | ${FIT_LABEL[d.input.fit]} | ${plan.pieces.length} قطعه | ${plan.pages} برگ`,
    w - o.margin,
    (compact ? 33 : 40) + shift,
    compact ? 8 : 10,
  );
  text(
    doc,
    `سینه ${d.input.values.chest} · کمر ${d.input.values.waist} · باسن ${d.input.values.hip} سانتی‌متر`,
    w - o.margin,
    (compact ? 39 : 49) + shift,
    compact ? 8 : 9,
  );
  text(
    doc,
    "راست و چپ همیشه از دید پوشنده است.",
    w - o.margin,
    (compact ? 46 : 57) + shift,
    8,
  );
  let y = (compact ? 55 : 68) + shift;
  const rowStep = compact ? 4.3 : h < 250 ? 4.7 : 5.4;
  const rows = compact ? Math.ceil(plan.pieces.length / 2) : plan.pieces.length;
  for (const [i, pp] of plan.pieces.entries()) {
    const p = pp.piece;
    const column = compact ? Math.floor(i / rows) : 0;
    const columnWidth = (w - 2 * o.margin) / (compact ? 2 : 1);
    const right = w - o.margin - column * columnWidth;
    const baseline = (compact ? 55 : 68) + shift + (i % rows) * rowStep;
    text(
      doc,
      `${p.code}  ${p.name} | ${p.cut} برش${p.onFold ? " روی دولا" : ""}${p.interfacing ? ` + ${p.interfacing} لایی` : ""}`,
      right,
      baseline,
      h < 250 ? 7 : 8,
    );
    doc.setFont("helvetica");
    text(
      doc,
      `p.${pp.tiles[0].page}-${pp.tiles[pp.tiles.length - 1].page}${compact ? "" : ` [${pp.cols} x ${pp.rows}]`}`,
      right - columnWidth + 2,
      baseline,
      compact ? 6 : 7,
      "left",
    );
    doc.setFont("Vazirmatn");
  }
  y = (compact ? 55 : 68) + shift + rows * rowStep + 4;
  const lines = [
    "سجاف دوختنی جداست؛ به جلوی پیراهن دوباره افزوده نشود.",
    "خط پیوسته: دوخت خالص. خط منقطع بیرونی: برش با جای دوخت.",
    `هم‌پوشانی برگ‌ها ${o.overlap} و حاشیه ${o.margin} میلی‌متر است.`,
    "ابتدا برگ ۲ را چاپ کنید و مربع را با خط‌کش اندازه بگیرید.",
    "منحنی‌ها و بلوک شکم‌دار با نسخه چاپی مولر تطبیق نشده‌اند.",
    "پیش از برش پارچه اصلی، نمونه متقال بدوزید.",
  ];
  lines.forEach((line) => {
    const wrapped = doc.splitTextToSize(line, w - 2 * o.margin);
    text(doc, wrapped, w - o.margin, y, 7.5);
    y += wrapped.length * (compact ? 3.8 : 4.2) + 1;
  });
  if (y > h - o.margin - 12)
    throw new Error(
      "شناسنامه روی این کاغذ جا نمی‌شود؛ اندازه بزرگ‌تری انتخاب کنید.",
    );
}
function calibration(doc: jsPDF, plan: PrintPlan, name: string, d: Draft) {
  const { width: w, height: h, options: o } = plan;
  frame(
    doc,
    plan,
    name,
    d,
    2,
    "کالیبراسیون | این برگ را پیش از بقیه کنترل کنید.",
  );
  const compact = h < 250;
  const squareY = compact ? o.margin + 13 : Math.max(55, (h - 100) / 2 - 7);
  text(
    doc,
    "اول اندازه، بعد برش",
    w / 2,
    compact ? squareY + 15 : 34,
    compact ? 12 : 16,
    "center",
  );
  if (!compact)
    text(
      doc,
      "چاپ در اندازه واقعی ۱۰۰٪؛ گزینه تطبیق با صفحه خاموش باشد.",
      w / 2,
      44,
      8,
      "center",
    );
  const x = (w - 100) / 2,
    y = squareY;
  doc.setDrawColor(30);
  doc.setLineWidth(0.25);
  doc.rect(x, y, 100, 100);
  text(doc, "مربع کالیبراسیون", w / 2, y + 44, 13, "center");
  doc.setFont("helvetica");
  text(doc, "100 x 100 mm", w / 2, y + 55, 13, "center");
  doc.setFont("Vazirmatn");
  for (let i = 0; i <= 10; i++)
    doc.line(
      x + i * 10,
      y + 100,
      x + i * 10,
      y + 100 + (i % 5 === 0 ? 3 : 1.5),
    );
  if (!compact) {
    text(
      doc,
      "هر ضلع باید دقیقاً ۱۰ سانتی‌متر باشد.",
      w / 2,
      y + 113,
      9,
      "center",
    );
    text(
      doc,
      "اندازه واقعی روی کاغذ، به چاپگر و تنظیمات آن هم وابسته است.",
      w / 2,
      Math.min(h - o.margin - 19, y + 124),
      7.5,
      "center",
    );
  }
}
export function exportPdf(
  d: Draft,
  name: string,
  options: PrintOptions,
): { bytes: Uint8Array; plan: PrintPlan } {
  assertExportable(d, options.ids, options.acknowledged);
  const plan = planTiles(d, options);
  const doc = new jsPDF({
    unit: "mm",
    format: [plan.width, plan.height],
    orientation: plan.width > plan.height ? "landscape" : "portrait",
    compress: false,
    putOnlyUsedFonts: true,
    precision: 6,
  });
  doc.addFileToVFS("Vazirmatn.ttf", FONT_DATA);
  doc.addFont("Vazirmatn.ttf", "Vazirmatn", "normal");
  doc.setFont("Vazirmatn");
  doc.setProperties({
    title: name,
    author: "Olgoo Shirt Mueller",
    creator: "Olgoo offline vector engine v1",
    subject: JSON.stringify({
      table: d.input.table,
      size: d.input.size,
      fit: d.input.fit,
      units: "mm",
      scale: 1,
      values: d.input.values,
      origins: Object.fromEntries(
        FIELDS.map((f) => [
          f.key,
          {
            value: d.input.values[f.key],
            ...evidenceFor(d.input, f.key),
            label: ORIGIN_LABEL[evidenceFor(d.input, f.key).kind],
          },
        ]),
      ),
      notes: d.notes,
    }),
  });
  summary(doc, plan, name, d);
  doc.addPage(
    [plan.width, plan.height],
    plan.width > plan.height ? "landscape" : "portrait",
  );
  calibration(doc, plan, name, d);
  for (const pp of plan.pieces)
    for (const tile of pp.tiles) {
      doc.addPage(
        [plan.width, plan.height],
        plan.width > plan.height ? "landscape" : "portrait",
      );
      const o = plan.options,
        m = o.margin,
        top = m + plan.header;
      frame(
        doc,
        plan,
        name,
        d,
        tile.page,
        `${pp.piece.name} | ردیف ${tile.row + 1} از ${pp.rows}، ستون ${tile.col + 1} از ${pp.cols} | جدول ${d.input.table}`,
      );
      (
        doc.internal as typeof doc.internal & { write: (s: string) => void }
      ).write(
        `% OLGOO-TILE ${JSON.stringify({ piece: pp.piece.id, row: tile.row, col: tile.col, x: tile.x, y: tile.y, m, top, cw: plan.contentWidth, ch: plan.contentHeight })}`,
      );
      doc.saveGraphicsState();
      doc.rect(m, top, plan.contentWidth, plan.contentHeight, null);
      doc.clip();
      doc.discardPath();
      drawPiece(doc, pp.piece, d, (x, y) => [
        m + x * 10 - tile.x,
        top + y * 10 - tile.y,
      ]);
      doc.restoreGraphicsState();
      doc.setLineDashPattern([2, 2], 0);
      doc.setLineWidth(0.15);
      doc.setDrawColor(175);
      doc.rect(m, top, plan.contentWidth, plan.contentHeight);
      if (tile.col > 0)
        doc.line(m + o.overlap, top, m + o.overlap, top + plan.contentHeight);
      if (tile.row > 0)
        doc.line(m, top + o.overlap, m + plan.contentWidth, top + o.overlap);
      doc.setLineDashPattern([], 0);
      doc.setDrawColor(75);
      doc.setLineWidth(0.2);
      for (const [x, y] of [
        [m, top],
        [m + plan.contentWidth, top],
        [m, top + plan.contentHeight],
        [m + plan.contentWidth, top + plan.contentHeight],
      ]) {
        doc.line(x - 2, y, x + 2, y);
        doc.line(x, y - 2, x, y + 2);
      }
    }
  return { bytes: new Uint8Array(doc.output("arraybuffer")), plan };
}

/** Exact vector PDF, tiled per data-driven piece. 1 mm is exactly 72/25.4 PDF points. */
import { type Scene, type SceneItem, type Layer, itemsBox, PRINT_LAYERS, STYLES } from "../core/scene";
import { type Box, pt, mapSeg } from "../core/bezier";
import type { Draft } from "../core/draft";
import { type AuditReport } from "../core/audit";
import { guardExport } from "./guard";
import { FITS, fa } from "../core/fields";
import { PdfCanvas, PdfFile, K, utf16 } from "./pdf-base";
import { shape } from "./outline";
function fitText(text: string, maxWidth: number, size: number): { text: string; size: number } {
  let value = text, font = size;
  while (shape(value).w * font / 1000 > maxWidth && font > 2.4) font -= 0.1;
  while (shape(value).w * font / 1000 > maxWidth && value.length > 4) value = value.slice(0, -4) + "...";
  return { text: value, size: font };
}
export type Paper = "A4" | "A3" | { w: number; h: number };
export interface PrintSettings { paper: Paper; overlap: number; margin: number; guides: boolean }
export const DEFAULT_PRINT: PrintSettings = { paper: "A4", overlap: 10, margin: 10, guides: false };
export function paperSize(paper: Paper): [number, number] {
  if (paper === "A4") return [210, 297]; if (paper === "A3") return [297, 420];
  if (!Number.isFinite(paper.w) || !Number.isFinite(paper.h) || Math.min(paper.w, paper.h) < 148 || Math.max(paper.w, paper.h) < 210 || Math.max(paper.w, paper.h) > 5000) throw new Error("کاغذ دلخواه باید حداقل ۱۴۸×۲۱۰ و حداکثر ۵۰۰۰ میلی‌متر باشد");
  return [paper.w, paper.h];
}
export interface Tile { page: number; row: number; col: number; ox: number; oy: number }
export interface TilePlan { piece: string; box: Box; cols: number; rows: number; pw: number; ph: number; usableW: number; usableH: number; tiles: Tile[] }
export function printLayers(settings: PrintSettings): Layer[] { return settings.guides ? [...PRINT_LAYERS, "guides"] : [...PRINT_LAYERS]; }
export function planTiles(scene: Scene, selected: string[], settings: PrintSettings): TilePlan[] {
  const [pw, ph] = paperSize(settings.paper), { margin, overlap } = settings;
  if (!Number.isFinite(margin) || margin < 5 || margin > 20 || !Number.isFinite(overlap) || overlap < 0 || overlap > 30) throw new Error("حاشیه یا هم‌پوشانی نامعتبر است");
  const usableW = pw - 2 * margin, usableH = ph - 2 * margin - 22;
  if (usableW <= overlap + 10 || usableH <= overlap + 10) throw new Error("ناحیهٔ چاپ برای این هم‌پوشانی کافی نیست");
  let page = 3;
  const layers = new Set(printLayers(settings));
  const plans = selected.map(piece => {
    if (!scene.local[piece]) throw new Error("قطعهٔ انتخابی وجود ندارد");
    const raw = itemsBox(scene.local[piece], layers), box = { x0: raw.x0 * 10 - 1, y0: raw.y0 * 10 - 1, x1: raw.x1 * 10 + 1, y1: raw.y1 * 10 + 1 };
    const cols = Math.max(1, Math.ceil((box.x1 - box.x0 - overlap) / (usableW - overlap))), rows = Math.max(1, Math.ceil((box.y1 - box.y0 - overlap) / (usableH - overlap)));
    const tiles: Tile[] = [];
    for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) tiles.push({ page: page++, row, col, ox: box.x0 + col * (usableW - overlap), oy: box.y0 + row * (usableH - overlap) });
    return { piece, box, cols, rows, pw, ph, usableW, usableH, tiles };
  });
  if (page > 402) throw new Error("تعداد برگ‌ها بیش از ۴۰۰ است؛ کاغذ بزرگ‌تر یا قطعات کمتر انتخاب کنید");
  return plans;
}
function drawItems(c: PdfCanvas, items: SceneItem[], layers: Set<Layer>) {
  for (const item of items) {
    if (!layers.has(item.layer)) continue;
    const style = STYLES[item.layer];
    c.raw(`/Layer_${item.layer} BMC`);
    if (item.kind === "path") { c.stroke(style.color, style.width * 10, style.dash ? style.dash.split(" ").map(Number).map(n => n * 10) : undefined); c.segs(item.segs.map(s => mapSeg(s, p => pt(p.x * 10, p.y * 10)))); }
    else c.text(item.p.x * 10, item.p.y * 10, item.text, item.size * 10, item.align ?? "c", style.color);
    c.raw("EMC");
  }
}
export async function exportPdf(draft: Draft, scene: Scene, audit: AuditReport, selected: string[], settings: PrintSettings): Promise<Uint8Array> {
  guardExport(draft, scene, audit);
  if (!selected.length) throw new Error("حداقل یک قطعه را برای چاپ انتخاب کنید");
  const plans = planTiles(scene, selected, settings), [pw, ph] = paperSize(settings.paper), layers = new Set(printLayers(settings));
  const f = new PdfFile(), catalog = f.reserve(), pages = f.reserve(), info = f.reserve(), pageIds: number[] = [];
  const forms = new Map<string, number>();
  for (const plan of plans) {
    const id = f.reserve(), c = new PdfCanvas(); drawItems(c, scene.local[plan.piece], layers);
    await f.stream(id, `/Type /XObject /Subtype /Form /FormType 1 /BBox [${plan.box.x0} ${plan.box.y0} ${plan.box.x1} ${plan.box.y1}] /Resources << >>`, c.toString()); forms.set(plan.piece, id);
  }
  const addPage = async (c: PdfCanvas, resources = "") => {
    const page = f.reserve(), content = f.reserve(); pageIds.push(page);
    await f.stream(content, "", `q\n${K} 0 0 ${-K} 0 ${ph * K} cm\n${c.toString()}\nQ`);
    f.set(page, `<< /Type /Page /Parent ${pages} 0 R /MediaBox [0 0 ${pw * K} ${ph * K}] /Resources << ${resources} >> /Contents ${content} 0 R >>`);
  };
  const summary = new PdfCanvas(), count = 2 + plans.reduce((n, p) => n + p.tiles.length, 0), project = draft.project;
  summary.text(pw - 12, 12, "اُلگو | کارگاه پیراهن مردانه", 5, "r", "#294c4d", 0, true);
  const summaryName = fitText(project.name, pw - 24, 3.6);
  summary.text(pw - 12, 21, summaryName.text, summaryName.size, "r");
  summary.text(pw - 12, 29, `جدول ${project.table} · سایز ${fa(project.size, 0)} · مقیاس ۱:۱`, 3, "r");
  summary.stroke("#294c4d", 0.35);
  summary.raw("/CalibrationSquare BMC"); summary.rect(20, 36, 100, 100); summary.raw("EMC");
  summary.text(70, 83, "۱۰۰ × ۱۰۰ میلی‌متر", 4, "c");
  summary.text(70, 91, "هر دو ضلع را با خط‌کش بسنجید", 2.8, "c");
  summary.text(pw - 12, ph - 5, "چاپ ۱۰۰٪، بدون تنظیم با صفحه", 2.8, "r");
  summary.raw(`%OLGOO_MANIFEST ${JSON.stringify({ version: 1, pieces: selected, pages: count, table: project.table, tableSource: project.table === "A" ? "سند پیوست: Fundamentals Menswear (A)" : "سند پیوست: Standard Sizes for Menswear Muller (B)", fit: project.fit, scale: K, inputs: { m: project.m, p: project.p, provenance: project.provenance, seamEnabled: project.seamEnabled, pocketEnabled: project.pocketEnabled } })}`);
  await addPage(summary);
  const instructions = new PdfCanvas();
  instructions.text(pw - 12, 17, "شناسنامه و راهنمای مونتاژ", 4.8, "r", "#294c4d", 0, true);
  const lines = [
    `${project.name} · جدول ${project.table} · سایز ${fa(project.size, 0)} · ${FITS.find(f => f.id === project.fit)!.label}`,
    `بدن: سینه ${fa(project.m.chest)} · کمر ${fa(project.m.waist)} · باسن ${fa(project.m.hip)} · گردن ${fa(project.m.neck_girth)}` ,
    `دور تمام‌شده: سینه ${fa(audit.measurements.chest)} · کمر ${fa(audit.measurements.waist)} · باسن ${fa(audit.measurements.hip)}` ,
    `برگ‌ها: ${fa(count, 0)} · قطعات انتخابی: ${fa(selected.length, 0)} · هم‌پوشانی: ${fa(settings.overlap)} mm`,
    "هر قطعه از یک شبکهٔ مستقل چاپ می‌شود؛ هیچ برگ خالی حذف نشده است.",
    "ردیف R و ستون C را به‌ترتیب شناسنامهٔ برگ‌ها کنار هم بگذارید.",
    "خط دوخت، خط برش و راه‌پارچه مستقل‌اند؛ روی دولا جای دوخت صفر است.",
    `کنترل هندسی: ${fa(audit.passed, 0)} سازگار؛ ${fa(audit.warnings, 0)} هشدار روش.`,
    "این الگو بازسازی مهندسی است، نه تأیید کامل بلوک رسمی مولر.",
    "حلقه، فرم کاپ، سجاف و پلاکت باید در پرو و نمونهٔ دوخت بررسی شوند.",
    "پیش از برش پارچه، حتماً نمونهٔ متقال بدوزید.",
  ];
  lines.forEach((text, i) => { const fitted = fitText(text, pw - 24, i === lines.length - 1 ? 3.7 : 2.8); instructions.text(pw - 12, 32 + i * 10, fitted.text, fitted.size, "r", i === lines.length - 1 ? "#a35d39" : "#62735b"); });
  await addPage(instructions);
  for (const plan of plans) {
    const piece = draft.pieces.find(p => p.id === plan.piece)!;
    for (const tile of plan.tiles) {
      const c = new PdfCanvas(), top = settings.margin + 12, left = settings.margin;
      c.raw(`%OLGOO_TILE ${JSON.stringify({ piece: piece.id, page: tile.page, row: tile.row, col: tile.col, ox: tile.ox, oy: tile.oy, width: plan.usableW, height: plan.usableH, overlap: settings.overlap })}`);
      const header = fitText(`${project.name}  |  ${piece.code} ${piece.name}`, pw - 2 * settings.margin - 38, 3.4);
      c.text(pw - settings.margin, settings.margin - 1, header.text, header.size, "r");
      c.text(settings.margin, settings.margin - 1, `A${tile.row + 1} · ${tile.col + 1}  /  ${tile.page}`, 3.2, "l");
      c.raw("q"); c.rect(left, top, plan.usableW, plan.usableH, "W n");
      c.raw(`1 0 0 1 ${left - tile.ox} ${top - tile.oy} cm\n/P Do\nQ`);
      c.stroke("#a7b7ad", 0.15, [2, 1]); c.rect(left, top, plan.usableW, plan.usableH);
      if (settings.overlap > 0) { c.line(left + plan.usableW - settings.overlap, top, left + plan.usableW - settings.overlap, top + plan.usableH); c.line(left, top + plan.usableH - settings.overlap, left + plan.usableW, top + plan.usableH - settings.overlap); }
      c.stroke("#294c4d", 0.25);
      for (const [x, y] of [[left, top], [left + plan.usableW, top], [left, top + plan.usableH], [left + plan.usableW, top + plan.usableH]]) { c.line(x - 2, y, x + 2, y); c.line(x, y - 2, x, y + 2); }
      const footer = ph - settings.margin + 1;
      c.text(pw - settings.margin, footer, `جدول ${project.table} · سایز ${fa(project.size, 0)} · برش ${fa(piece.cut, 0)}${piece.fold ? " روی دولا" : piece.mirrored ? " قرینه" : ""} · لایی ${fa(piece.interfacing, 0)}`, 2.8, "r");
      c.text(settings.margin, footer, `1:1 · ${tile.page}/${count} · R${tile.row + 1}C${tile.col + 1} · ${piece.code}`, 2.8, "l");
      c.text(pw / 2, footer + 4, "بدون تغییر مقیاس چاپ کنید · متقال الزامی", 2.5, "c");
      await addPage(c, `/XObject << /P ${forms.get(piece.id)} 0 R >>`);
    }
  }
  f.set(pages, `<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map(p => `${p} 0 R`).join(" ")}] >>`);
  f.set(catalog, `<< /Type /Catalog /Pages ${pages} 0 R /ViewerPreferences << /PrintScaling /None >> >>`);
  f.set(info, `<< /Title ${utf16(project.name)} /Creator (Olgoo Shirt Mueller) /Subject ${utf16(`جدول ${project.table}؛ ${project.fit}؛ بازسازی مهندسی نیازمند متقال`)} /Keywords (1:1, net-pattern, toile-required) >>`);
  return f.build(catalog, info);
}

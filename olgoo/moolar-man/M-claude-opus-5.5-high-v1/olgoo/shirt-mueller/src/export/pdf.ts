/**
 * سازندهٔ PDF برداری ۱:۱ (نویسندهٔ سطح پایین از پیاده‌سازی مرجع gemini-4-neon-xhigh-final-v2).
 * هر برگ: ماتریس ثابت 1mm = 72/25.4pt، برش به ناحیهٔ چاپ، هم‌پوشانی، مربع کالیبراسیون و شناسنامه.
 */
import type { Box, Seg } from "../core/bezier";
import type { Draft } from "../core/draft";
import { FIT_FA } from "../core/fields";
import { fa } from "../core/format";
import { type Item, type Layer, type Scene, INK, STROKE_MM, colorOf, pieceMeta } from "../core/scene";
import { parseD, shape } from "./outline";
const K = 72 / 25.4;
const n = (v: number) => String(Math.round(v * 1000) / 1000);

// ————————————————— نویسندهٔ محتوای صفحه —————————————————
class Canvas {
  out: string[] = [];
  raw(s: string) {
    this.out.push(s);
  }
  private rgb(hex: string, op: "RG" | "rg") {
    const v = [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255));
    this.out.push(`${v.join(" ")} ${op}`);
  }
  stroke(hex: string, w: number, dash?: readonly number[]) {
    this.rgb(hex, "RG");
    this.out.push(`${n(w)} w [${dash ? dash.join(" ") : ""}] 0 d`);
  }
  fill(hex: string) {
    this.rgb(hex, "rg");
  }
  line(x0: number, y0: number, x1: number, y1: number) {
    this.out.push(`${n(x0)} ${n(y0)} m ${n(x1)} ${n(y1)} l S`);
  }
  rect(x: number, y: number, w: number, h: number, op: "S" | "f" | "W n" = "S") {
    this.out.push(`${n(x)} ${n(y)} ${n(w)} ${n(h)} re ${op}`);
  }
  segs(segs: Seg[]) {
    let lx = NaN;
    let ly = NaN;
    for (const s of segs) {
      if (!(Math.abs(s.a.x - lx) < 1e-6 && Math.abs(s.a.y - ly) < 1e-6)) this.out.push(`${n(s.a.x)} ${n(s.a.y)} m`);
      this.out.push(
        s.k === "L"
          ? `${n(s.b.x)} ${n(s.b.y)} l`
          : `${n(s.c1.x)} ${n(s.c1.y)} ${n(s.c2.x)} ${n(s.c2.y)} ${n(s.b.x)} ${n(s.b.y)} c`,
      );
      lx = s.b.x;
      ly = s.b.y;
    }
    this.out.push("S");
  }
  text(x: number, y: number, txt: string, size: number, align: "l" | "c" | "r" = "r", color = INK, rot = 0, bold = false) {
    const s = shape(txt);
    const k = size / 1000;
    const x0 = Math.round(align === "l" ? 0 : align === "r" ? -s.w : -s.w / 2);
    const r = (rot * Math.PI) / 180;
    const c = k * Math.cos(r);
    const q = k * Math.sin(r);
    const e = (v: number) => String(Math.round(v * 1e6) / 1e6);
    this.out.push(`q ${e(c)} ${e(q)} ${e(-q)} ${e(c)} ${n(x)} ${n(y)} cm`);
    this.fill(color);
    if (bold) this.stroke(color, 35);
    const i = Math.round;
    for (const g of s.glyphs) {
      const ox = g.x + x0;
      let cx = 0;
      let cy = 0;
      for (const m of parseD(g.d)) {
        const a = m.a;
        if (m.c === "M" || m.c === "L") {
          this.out.push(`${a[0] + ox} ${a[1]} ${m.c === "M" ? "m" : "l"}`);
          [cx, cy] = a;
        } else if (m.c === "Q") {
          const [qx, qy, ex, ey] = a;
          this.out.push(
            `${i(cx + (2 / 3) * (qx - cx)) + ox} ${i(cy + (2 / 3) * (qy - cy))} ${i(ex + (2 / 3) * (qx - ex)) + ox} ${i(ey + (2 / 3) * (qy - ey))} ${ex + ox} ${ey} c`,
          );
          cx = ex;
          cy = ey;
        } else if (m.c === "C") {
          this.out.push(`${a[0] + ox} ${a[1]} ${a[2] + ox} ${a[3]} ${a[4] + ox} ${a[5]} c`);
          cx = a[4];
          cy = a[5];
        } else this.out.push("h");
      }
      this.out.push(bold ? "B" : "f");
    }
    this.out.push("Q");
  }
  toString() {
    return this.out.join("\n");
  }
}

// ————————————————— ساختار فایل —————————————————
const enc = new TextEncoder();
async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === "undefined") return null;
  try {
    const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

class PdfFile {
  private objs: (Uint8Array[] | null)[] = [];
  reserve(): number {
    this.objs.push(null);
    return this.objs.length;
  }
  set(id: number, body: string) {
    this.objs[id - 1] = [enc.encode(body)];
  }
  async stream(id: number, dict: string, content: string) {
    const rawBytes = enc.encode(content);
    const z = await deflate(rawBytes);
    const data = z ?? rawBytes;
    this.objs[id - 1] = [
      enc.encode(`<< ${dict} /Length ${data.length}${z ? " /Filter /FlateDecode" : ""} >>\nstream\n`), data, enc.encode("\nendstream"),
    ];
  }
  build(root: number, info: number): Uint8Array {
    const parts: Uint8Array[] = [enc.encode("%PDF-1.5\n%\u00e2\u00e3\n")];
    let pos = parts[0].length;
    const offs: number[] = [];
    const push = (b: Uint8Array) => {
      parts.push(b);
      pos += b.length;
    };
    this.objs.forEach((o, i) => {
      offs.push(pos);
      push(enc.encode(`${i + 1} 0 obj\n`));
      (o ?? [enc.encode("null")]).forEach(push);
      push(enc.encode("\nendobj\n"));
    });
    const xref = pos;
    push(enc.encode(
      `xref\n0 ${this.objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}` +
        `trailer\n<< /Size ${this.objs.length + 1} /Root ${root} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`,
    ));
    const out = new Uint8Array(pos);
    let p = 0;
    for (const b of parts) {
      out.set(b, p);
      p += b.length;
    }
    return out;
  }
}
const utf16 = (s: string) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;

// ————————————————— نقشهٔ کاشی‌ها —————————————————

// ————————————————— برنامهٔ کاشی‌ها —————————————————
export type Paper = "A4" | "A3" | { w: number; h: number };
export const PAPER: Record<"A4" | "A3", [number, number]> = { A4: [210, 297], A3: [297, 420] };
export const MARGIN = 8;
export const BAND = 26; // نوار شناسنامه پایین برگ (mm)
export const OVERLAP = 15;
export const CAL = 20; // ضلع مربع کالیبراسیون هر برگ (mm)
export const paperSize = (p: Paper): [number, number] => (typeof p === "string" ? PAPER[p] : [p.w, p.h]);
export const validPaper = (w: number, h: number) => Number.isFinite(w) && Number.isFinite(h) && w >= 100 && h >= 120 && w <= 2000 && h <= 5000;

export interface Tile {
  row: number;
  col: number;
  /** ناحیهٔ الگو (mm، مختصات صحنه ×۱۰) که در این برگ چاپ می‌شود */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
export interface Plan {
  piece: string;
  box: Box; // mm
  rows: number;
  cols: number;
  tiles: Tile[];
}
export function printable(p: Paper) {
  const [w, h] = paperSize(p);
  return { w, h, pw: w - 2 * MARGIN, ph: h - 2 * MARGIN - BAND };
}

export function planTiles(scene: Scene, pieces: string[], paper: Paper): Plan[] {
  const { pw, ph } = printable(paper);
  const out: Plan[] = [];
  for (const id of pieces) {
    const b0 = scene.boxes[id];
    if (!b0) continue;
    const pad = 3; // mm حاشیهٔ امن دور قطعه
    const box = { x0: b0.x0 * 10 - pad, y0: b0.y0 * 10 - pad, x1: b0.x1 * 10 + pad, y1: b0.y1 * 10 + pad };
    const W = box.x1 - box.x0;
    const H = box.y1 - box.y0;
    const cols = Math.max(1, Math.ceil((W - OVERLAP) / (pw - OVERLAP)));
    const rows = Math.max(1, Math.ceil((H - OVERLAP) / (ph - OVERLAP)));
    const tiles: Tile[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x0 = box.x0 + c * (pw - OVERLAP);
        const y0 = box.y0 + r * (ph - OVERLAP);
        tiles.push({ row: r, col: c, x0, y0, x1: x0 + pw, y1: y0 + ph });
      }
    out.push({ piece: id, box, rows, cols, tiles });
  }
  return out;
}
export const pageCount = (plans: Plan[]) => 1 + plans.reduce((n, p) => n + p.tiles.length, 0);

function drawItems(c: Canvas, items: Item[]) {
  for (const it of items) {
    if (it.t === "path") {
      const st = STROKE_MM[it.stroke];
      c.stroke(colorOf(it), st.w, st.dash);
      c.raw("1 J 1 j");
      c.segs(it.segs.map((s) => scaleSeg(s)));
    } else {
      c.text(it.p.x * 10, it.p.y * 10 + it.size * 3.5, it.text, it.size * 10, "c", colorOf(it), it.rot);
    }
  }
}
function scaleSeg(s: Seg): Seg {
  const m = (p: { x: number; y: number }) => ({ x: p.x * 10, y: p.y * 10 });
  return s.k === "L" ? { k: "L", a: m(s.a), b: m(s.b) } : { k: "C", a: m(s.a), c1: m(s.c1), c2: m(s.c2), b: m(s.b) };
}

export interface PdfInput {
  draft: Draft;
  scene: Scene;
  pieces: string[];
  layers: Set<Layer>;
  paper: Paper;
  title: string;
  compress?: boolean;
}

/** ماتریس صفحه: واحد mm، y رو به پایین */
const n6 = (v: number) => String(Math.round(v * 1e6) / 1e6);
export const pageCTM = (h: number) => `${n6(K)} 0 0 ${n6(-K)} 0 ${n6(h * K)} cm`;

export async function makePdf(o: PdfInput): Promise<Uint8Array> {
  const f = new PdfFile();
  const catalog = f.reserve();
  const pagesId = f.reserve();
  const info = f.reserve();
  const plans = planTiles(o.scene, o.pieces, o.paper);
  const { w, h, pw, ph } = printable(o.paper);
  const total = pageCount(plans);
  const kids: number[] = [];
  const S = o.draft.S;
  const idLine = `سایز ${fa(S.size, 0)} · جدول ${S.table} · ${FIT_FA[S.fit]}${S.conductor ? " · رهبر ارکستر" : ""}`;
  const addPage = async (content: string) => {
    const pid = f.reserve();
    const cid = f.reserve();
    if (o.compress === false) f.set(cid, `<< /Length ${new TextEncoder().encode(content).length} >>\nstream\n${content}\nendstream`);
    else await f.stream(cid, "", content);
    f.set(pid, `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${n6(w * K)} ${n6(h * K)}] /Contents ${cid} 0 R /Resources << >> >>`);
    kids.push(pid);
  };
  const calSquare = (c: Canvas, x: number, y: number, s: number) => {
    c.stroke(INK, 0.3);
    c.rect(x, y, s, s);
    c.text(x + s / 2, y + s / 2 + 1.2, `${fa(s / 10, 0)}×${fa(s / 10, 0)} سانت`, 2.6, "c");
  };

  // برگ ۱: راهنما + مربع ۱۰ سانتی
  {
    const c = new Canvas();
    c.raw(pageCTM(h));
    c.text(w - MARGIN, MARGIN + 8, `${o.title} — الگوی پیراهن مردانه (مولر و زون)`, 5, "r", INK, 0, true);
    c.text(w - MARGIN, MARGIN + 16, idLine, 3.6, "r");
    c.text(w - MARGIN, MARGIN + 23, "چاپ با مقیاس ۱۰۰٪ (Actual size). مربع زیر باید دقیقاً ۱۰×۱۰ سانت باشد.", 3.4, "r");
    const sq = Math.min(100, w - 2 * MARGIN);
    calSquare(c, (w - sq) / 2, MARGIN + 30, sq);
    let y = MARGIN + 30 + sq + 10;
    c.text(w - MARGIN, y, `برگ‌ها: ${fa(total, 0)} · هم‌پوشانی ${fa(OVERLAP / 10, 1)} سانت · برگ‌ها را روی خط‌چین هم‌پوشانی بچسبانید.`, 3.2, "r");
    y += 7;
    let page = 2;
    for (const p of plans) {
      if (y > h - MARGIN - 6) break;
      const meta = pieceMeta(p.piece);
      const pd = o.draft.pieces.find((q) => q.id === p.piece);
      c.text(w - MARGIN, y, `${meta.name}: ${fa(p.rows, 0)} ردیف × ${fa(p.cols, 0)} ستون، برگ ${fa(page, 0)} تا ${fa(page + p.tiles.length - 1, 0)} — ${pd?.cut ?? ""}${pd?.fuse ? " — لایی" : ""}`, 3, "r", meta.color);
      page += p.tiles.length;
      y += 5.2;
    }
    c.text(w - MARGIN, h - MARGIN - 4, "پیش از برش پارچهٔ اصلی، نمونهٔ متقال دوخته و پرو شود.", 3.4, "r", "#B3261E", 0, true);
    await addPage(c.toString());
  }

  let pageNo = 2;
  for (const p of plans) {
    const items = o.scene.items.filter((it) => it.piece === p.piece && o.layers.has(it.layer));
    const meta = pieceMeta(p.piece);
    for (const t of p.tiles) {
      const c = new Canvas();
      c.raw(pageCTM(h));
      // محتوای کاشی با برش
      c.raw("q");
      c.rect(MARGIN, MARGIN, pw, ph, "W n");
      c.raw(`1 0 0 1 ${n(MARGIN - t.x0)} ${n(MARGIN - t.y0)} cm`);
      drawItems(c, items);
      c.raw("Q");
      // قاب و هم‌پوشانی
      c.stroke("#9AA5B1", 0.2, [1.5, 1.5]);
      c.rect(MARGIN, MARGIN, pw, ph);
      if (t.col > 0) c.line(MARGIN + OVERLAP, MARGIN, MARGIN + OVERLAP, MARGIN + ph);
      if (t.row > 0) c.line(MARGIN, MARGIN + OVERLAP, MARGIN + pw, MARGIN + OVERLAP);
      // نشانه‌های جفت‌کردن گوشه‌ها
      c.stroke(INK, 0.25);
      for (const [x, y] of [[MARGIN, MARGIN], [MARGIN + pw, MARGIN], [MARGIN, MARGIN + ph], [MARGIN + pw, MARGIN + ph]]) {
        c.line(x - 3, y, x + 3, y);
        c.line(x, y - 3, x, y + 3);
      }
      // شناسنامهٔ برگ
      const by = h - MARGIN - BAND + 4;
      calSquare(c, MARGIN, by, CAL);
      c.text(w - MARGIN, by + 5, `${meta.name} — ردیف ${fa(t.row + 1, 0)} از ${fa(p.rows, 0)}، ستون ${fa(t.col + 1, 0)} از ${fa(p.cols, 0)} (از چپ)`, 3.6, "r", meta.color, 0, true);
      c.text(w - MARGIN, by + 11, `${idLine} · برگ ${fa(pageNo, 0)} از ${fa(total, 0)} · مقیاس ۱:۱`, 3, "r");
      c.text(w - MARGIN, by + 16.5, `هم‌پوشانی ${fa(OVERLAP / 10, 1)} سانت: لبهٔ برگ بعدی را روی خط‌چین بگذارید. مربع کنار = ${fa(CAL / 10, 0)} سانت.`, 2.8, "r");
      await addPage(c.toString());
      pageNo++;
    }
  }
  f.set(pagesId, `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`);
  f.set(catalog, `<< /Type /Catalog /Pages ${pagesId} 0 R >>`);
  f.set(info, `<< /Title ${utf16(o.title)} /Producer (shirt-mueller) >>`);
  return f.build(catalog, info);
}

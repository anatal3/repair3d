/** Generic vector PDF primitives adapted from the user-supplied reference, commit 830888c. No drafting rules. */
import type { Seg } from "../core/bezier";
import { parseD, shape } from "./outline";
const INK = "#253d3d";
export const K = 72 / 25.4;
const n = (v: number) => String(Math.round(v * 1000) / 1000);

// ————————————————— نویسندهٔ محتوای صفحه —————————————————
export class PdfCanvas {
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

export class PdfFile {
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
export const utf16 = (s: string) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("").toUpperCase()}>`;


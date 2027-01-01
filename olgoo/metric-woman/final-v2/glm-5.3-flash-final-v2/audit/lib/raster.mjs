/**
 * رستری‌ساز مستقل: عملیات میلی‌متریِ خوانده‌شده از PDF را به تصویر PNG تبدیل می‌کند.
 * برای بازبینی چشمی برگ‌ها و آزمون این‌که نقاط و خط‌ها واقعاً در چاپ می‌افتند.
 */
import zlib from "node:zlib";

const CRC = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return (b) => {
    let c = -1;
    for (const v of b) c = t[(c ^ v) & 0xff] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  };
})();

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(CRC(body));
  return Buffer.concat([len, body, crc]);
}

export function encodePng(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const rows = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) {
    rows[y * (w * 4 + 1)] = 0;
    rgba.copy(rows, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(rows, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const hexRgb = (c) => {
  const m = /^#([0-9a-f]{6})$/i.exec(c ?? "");
  return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16)] : [0, 0, 0];
};
const rgbOf = (c) => {
  const v = String(c ?? "").split(",").map(Number);
  if (v.length === 3 && v.every((n) => Number.isFinite(n))) return [Math.round(v[0] * 255), Math.round(v[1] * 255), Math.round(v[2] * 255)];
  return hexRgb(c);
};

export function raster(page, dpi = 120, clip = null) {
  const w = Math.round((page.mediaBox.w * dpi) / 25.4);
  const h = Math.round((page.mediaBox.h * dpi) / 25.4);
  const px = new Float32Array(w * h);
  const sx = dpi / 25.4;
  const toPx = (p) => ({ x: p.x * sx, y: (page.mediaBox.h - p.y) * sx });
  const dot = (x, y, r) => {
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.ceil(x + r));
    const y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.ceil(y + r));
    const r2 = r * r;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const dx = xx - x, dy = yy - y;
      if (dx * dx + dy * dy <= r2) px[yy * w + xx] = 1;
    }
  };
  const inClip = (x, y) => {
    if (!clip) return true;
    const [a, b, c, d] = clip; // mm
    return x >= a && x <= c && y >= b && y <= d;
  };
  for (const p of page.paths) {
    const [r, g, b] = rgbOf(p.color);
    const pts = p.paths.map((s) => s.pts.map(toPx));
    if (p.op === "f" || p.op === "f*" || p.op === "B") {
      // پرکردن با اسکن‌لاین
      for (const line of pts) {
        const ys = line.map((q) => q.y);
        const y0 = Math.max(0, Math.floor(Math.min(...ys))), y1 = Math.min(h - 1, Math.ceil(Math.max(...ys)));
        for (let yy = y0; yy <= y1; yy++) {
          const xs = [];
          for (let i = 1; i < line.length; i++) {
            const a = line[i - 1], c2 = line[i];
            if ((a.y <= yy && c2.y >= yy) || (c2.y <= yy && a.y >= yy)) {
              const d = c2.y - a.y;
              xs.push(Math.abs(d) < 1e-9 ? (a.x + c2.x) / 2 : a.x + ((c2.x - a.x) * (yy - a.y)) / d);
            }
          }
          xs.sort((m, n) => m - n);
          for (let k = 0; k + 1 < xs.length; k += 2) {
            for (let xx = Math.max(0, Math.ceil(xs[k])), e = Math.min(w - 1, Math.floor(xs[k + 1])); xx <= e; xx++) {
              const idx = yy * w + xx;
              const mmx = xx / sx, mmy = page.mediaBox.h - yy / sx;
              if (inClip(mmx, mmy)) px[idx] = 1;
            }
          }
        }
      }
    }
    if (p.op === "S" || p.op === "B") {
      const rad = Math.max(0.6, ((p.width || 0.3) * sx) / 2);
      for (const line of pts) {
        for (let i = 1; i < line.length; i++) {
          const a = line[i - 1], c2 = line[i];
          const L = Math.hypot(c2.x - a.x, c2.y - a.y);
          const steps = Math.max(1, Math.ceil(L));
          const mmx0 = a.x / sx, mmy0 = page.mediaBox.h - a.y / sx;
          const mmx1 = c2.x / sx, mmy1 = page.mediaBox.h - c2.y / sx;
          const vis = inClip(mmx0, mmy0) || inClip(mmx1, mmy1);
          if (!vis) continue;
          for (let k = 0; k <= steps; k++) dot(a.x + ((c2.x - a.x) * k) / steps, a.y + ((c2.y - a.y) * k) / steps, rad);
        }
      }
    }
    void r; void g; void b;
  }
  const rgba = Buffer.alloc(w * h * 4);
  for (let i = 0; i < px.length; i++) {
    const v = px[i] ? 28 : 255;
    rgba[i * 4] = v; rgba[i * 4 + 1] = v; rgba[i * 4 + 2] = px[i] ? 34 : 255; rgba[i * 4 + 3] = 255;
  }
  return { w, h, rgba, ink: px.reduce((a, v) => a + v, 0) };
}

/**
 * رندر با pdf.js (اختیاری): برای آزمودن ادعای «pdf.js خط طول‌صفر با سر گرد را نمی‌کشد».
 * به بسته‌های pdfjs-dist و ‎@napi-rs/canvas نیاز دارد؛ اگر نصب نباشند null برمی‌گرداند و بقیهٔ ممیزی اجرا می‌شود.
 */
export async function pdfjsRenderer() {
  try {
    const NC = await import("@napi-rs/canvas");
    // pdf.js باید همان Path2D و DOMMatrix خودِ canvas را ببیند، پیش از بار شدنش
    globalThis.Path2D ??= NC.Path2D;
    globalThis.DOMMatrix ??= NC.DOMMatrix;
    globalThis.ImageData ??= NC.ImageData;
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    /** سهم پیکسل‌های تیره درون ۸۵٪ شعاع دایره‌ای به مرکز (cx, cy) میلی‌متر روی برگ */
    const inkAt = async (bytes, pageIndex, points, r, pxPerMm = 40) => {
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(bytes), disableFontFace: true, verbosity: 0 }).promise;
      const page = await pdf.getPage(pageIndex + 1);
      const vp = page.getViewport({ scale: (pxPerMm * 25.4) / 72 });
      const canvas = NC.createCanvas(Math.ceil(vp.width), Math.ceil(vp.height));
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      const R = r * pxPerMm * 0.85;
      return points.map(([cx, cy]) => {
        const im = ctx.getImageData(Math.round(cx * pxPerMm - R), Math.round(cy * pxPerMm - R), Math.round(2 * R), Math.round(2 * R));
        let ink = 0, all = 0;
        for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) {
          if (Math.hypot(x + 0.5 - im.width / 2, y + 0.5 - im.height / 2) > R) continue;
          all++;
          const o = (y * im.width + x) * 4;
          if (im.data[o] + im.data[o + 1] + im.data[o + 2] < 600) ink++;
        }
        return all ? ink / all : 0;
      });
    };
    return { version: pdfjs.version, inkAt };
  } catch (e) {
    return null;
  }
}

/** PDF یک‌برگی ۲۰×۲۰ میلی‌متری با یک نقطه در مرکز؛ مستقل از برنامه نوشته می‌شود تا خودِ ادعا آزموده شود */
export function onePointPdf(kind, r = 0.75) {
  const K = 72 / 25.4;
  const k = 0.5522847498 * r;
  const x = 10, y = 10;
  const body = kind === "zero-length"
    ? `0 0 0 RG 1 J 1 j ${2 * r} w ${x} ${y} m ${x} ${y} l S`
    : `0 0 0 rg ${x + r} ${y} m ${x + r} ${y + k} ${x + k} ${y + r} ${x} ${y + r} c ${x - k} ${y + r} ${x - r} ${y + k} ${x - r} ${y} c ${x - r} ${y - k} ${x - k} ${y - r} ${x} ${y - r} c ${x + k} ${y - r} ${x + r} ${y - k} ${x + r} ${y} c h f`;
  const stream = `${K} 0 0 ${K} 0 0 cm\n${body}`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(20 * K).toFixed(4)} ${(20 * K).toFixed(4)}] /Resources << >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offs = [];
  objs.forEach((o, i) => {
    offs.push(out.length);
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

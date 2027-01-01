import type { Draft } from "../core/types";
import { buildScene, pathD } from "../core/scene";
import { evidenceFor, FIELDS, FIT_LABEL } from "../core/fields";
import { FONT_DATA } from "../assets/font";
import { assertExportable } from "./guard";
const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
export function exportSvg(
  d: Draft,
  name: string,
  ids: string[],
  acknowledged = false,
): string {
  assertExportable(d, ids, acknowledged);
  const scene = buildScene(d, ids),
    padding = 5,
    header = 8,
    calibrationSpace = 18;
  const width = Math.max(scene.width + padding * 2, 70),
    height = scene.height + padding * 2 + header + calibrationSpace;
  const meta = {
    app: "Olgoo Shirt Mueller",
    version: 1,
    units: "cm",
    physicalScale: "1 cm = 10 mm",
    input: d.input,
    evidence: Object.fromEntries(
      FIELDS.map((f) => [f.key, evidenceFor(d.input, f.key)]),
    ),
    notes: d.notes,
    selected: ids,
  };
  const heading = name.length > 36 ? name.slice(0, 33) + "..." : name;
  const parts = [
    `<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg" width="${width * 10}mm" height="${height * 10}mm" viewBox="0 0 ${width} ${height}"><title>${esc(name)}</title><metadata>${esc(JSON.stringify(meta))}</metadata><defs><style>@font-face{font-family:Vazirmatn;src:url(data:font/ttf;base64,${FONT_DATA})}text{font-family:Vazirmatn,sans-serif;fill:#243c32}.net{fill:none;stroke:#263e33;stroke-width:.035}.cut{fill:none;stroke:#333;stroke-width:.025;stroke-dasharray:.45 .25}.mark{fill:none;stroke:#64796d;stroke-width:.025}.guide{stroke-dasharray:.4 .25}</style></defs><rect width="100%" height="100%" fill="white"/><text x="${width - padding}" y="4" font-size="1.5" text-anchor="end" direction="rtl">الگو | ${esc(heading)}</text><text x="${width - padding}" y="7" font-size=".5" text-anchor="end" direction="rtl">پیراهن مردانه | جدول ${d.input.table} | سایز ${d.input.size} | فرم ${FIT_LABEL[d.input.fit]} | مقیاس واقعی ۱:۱</text>`,
  ];
  scene.placements.forEach(({ piece: p, x, y }) => {
    parts.push(
      `<g id="${p.id}" transform="translate(${x + padding} ${y + padding + header})" data-cut-count="${p.cut}" data-fold="${p.onFold}" data-interfacing="${p.interfacing}"><title>${esc(p.name)}: ${esc(p.note)}</title>`,
    );
    if (d.input.seamOn)
      parts.push(`<path class="cut" d="${pathD(p.cutPath, true)}"/>`);
    parts.push(`<path class="net" d="${pathD(p.net, true)}"/>`);
    p.marks.forEach((m) =>
      parts.push(
        `<path class="mark ${["guide", "pocket", "fold"].includes(m.kind) ? "guide" : ""}" data-mark="${m.id}" d="${pathD(m.segs)}"/>`,
      ),
    );
    parts.push(
      `<text x="${p.label.x}" y="${p.label.y}" font-size=".45" text-anchor="middle" direction="rtl">${esc(p.name)} · ${p.code}</text><text x="${p.label.x}" y="${p.label.y + 0.65}" font-size=".32" text-anchor="middle" direction="rtl">${p.cut} برش${p.onFold ? " روی دولا" : ""}${p.mirrored ? " قرینه" : ""} · ${p.interfacing} لایی خالص</text></g>`,
    );
  });
  const cy = height - padding - 12;
  parts.push(
    `<g id="calibration"><rect x="${padding}" y="${cy}" width="10" height="10" fill="none" stroke="#222" stroke-width=".025"/><text x="${padding + 5}" y="${cy + 4.7}" font-size=".6" text-anchor="middle">100 × 100 mm</text><text x="${padding + 5}" y="${cy + 6}" font-size=".4" text-anchor="middle" direction="rtl">مربع کالیبراسیون</text></g><text x="${width - padding}" y="${height - 4}" font-size=".48" text-anchor="end" direction="rtl">پیش از برش پارچه، نمونه متقال بدوزید. انطباق با نسخه چاپی و تن‌خور تأیید نشده است.</text></svg>`,
  );
  return parts.join("\n");
}

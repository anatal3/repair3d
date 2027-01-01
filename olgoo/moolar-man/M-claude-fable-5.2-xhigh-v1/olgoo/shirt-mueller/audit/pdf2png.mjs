#!/usr/bin/env node
/**
 * بازبینی چشمی PDF بدون نمایشگر PDF: مفسر کوچکی که فقط عملگرهای همین برنامه را می‌شناسد
 * (q Q cm m l c h re S f B n W w d RG rg J j Do) و هر برگ را به SVG و سپس PNG تبدیل می‌کند.
 *   node audit/pdf2png.mjs audit/sample-50-regular-A4.pdf 1 2 3 4 9
 * این جای باز کردن فایل در یک نمایشگر واقعی را نمی‌گیرد.
 */
import { readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import sharp from "sharp";

const file = process.argv[2];
const want = process.argv.slice(3).map(Number);
const raw = readFileSync(file);
const txt = raw.toString("latin1");
const objs = new Map();
for (const m of txt.matchAll(/(\d+) 0 obj\n/g)) {
  const start = m.index + m[0].length;
  const end = txt.indexOf("\nendobj", start);
  const head = txt.slice(start, Math.min(end, start + 600));
  const s = /\/Length (\d+)( \/Filter \/FlateDecode)? >>\nstream\n/.exec(head);
  let stream = null;
  if (s) {
    const a = start + s.index + s[0].length;
    const buf = raw.subarray(a, a + +s[1]);
    stream = (s[2] ? inflateSync(buf) : buf).toString("latin1");
  }
  objs.set(+m[1], { dict: s ? head.slice(0, s.index + s[0].length) : txt.slice(start, end), stream });
}
const kids = [...[...objs.values()].find((o) => /\/Type \/Pages/.test(o.dict)).dict.match(/\/Kids \[([^\]]*)\]/)[1].matchAll(/(\d+) 0 R/g)].map((m) => +m[1]);
const mul = (m, n) => [m[0] * n[0] + m[1] * n[2], m[0] * n[1] + m[1] * n[3], m[2] * n[0] + m[3] * n[2], m[2] * n[1] + m[3] * n[3], m[4] * n[0] + m[5] * n[2] + n[4], m[4] * n[1] + m[5] * n[3] + n[5]];
const hex = (r, g, b) => "#" + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("");

function render(pageNo) {
  const page = objs.get(kids[pageNo - 1]);
  const [, W, H] = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(page.dict).map(Number);
  const content = objs.get(+/\/Contents (\d+) 0 R/.exec(page.dict)[1]).stream;
  const form = /\/P (\d+) 0 R/.exec(page.dict);
  const out = [];
  const defs = [];
  let clipId = 0;
  const run = (code, ctm0) => {
    let st = { ctm: ctm0, sc: "#000000", fc: "#000000", w: 1, dash: "", open: 0 };
    const stack = [];
    let ops = [];
    let d = "";
    let rectPending = null;
    const P = (x, y) => {
      const c = st.ctm;
      return `${(c[0] * x + c[2] * y + c[4]).toFixed(2)} ${(H - (c[1] * x + c[3] * y + c[5])).toFixed(2)}`;
    };
    const scale = () => Math.sqrt(Math.abs(st.ctm[0] * st.ctm[3] - st.ctm[1] * st.ctm[2]));
    for (const tok of code.match(/\[[^\]]*\]|\S+/g) ?? []) {
      if (/^-?\d*\.?\d+(e-?\d+)?$/.test(tok)) { ops.push(+tok); continue; }
      if (tok[0] === "[") { ops.push(tok.slice(1, -1).trim().split(/\s+/).filter(Boolean).map(Number)); continue; }
      const o = ops;
      ops = [];
      switch (tok) {
        case "q": stack.push({ ...st, open: 0 }); [stack[stack.length - 1], st] = [st, stack[stack.length - 1]]; break;
        case "Q": for (let i = 0; i < st.open; i++) out.push("</g>"); st = stack.pop(); break;
        case "cm": st.ctm = mul(o, st.ctm); break;
        case "m": d += `M${P(o[0], o[1])}`; break;
        case "l": d += `L${P(o[0], o[1])}`; break;
        case "c": d += `C${P(o[0], o[1])} ${P(o[2], o[3])} ${P(o[4], o[5])}`; break;
        case "h": d += "Z"; break;
        case "re": d += `M${P(o[0], o[1])}L${P(o[0] + o[2], o[1])}L${P(o[0] + o[2], o[1] + o[3])}L${P(o[0], o[1] + o[3])}Z`; rectPending = d; break;
        case "W": defs.push(`<clipPath id="c${++clipId}"><path d="${d}"/></clipPath>`); out.push(`<g clip-path="url(#c${clipId})">`); st.open++; break;
        case "n": d = ""; break;
        case "S": out.push(`<path d="${d}" fill="none" stroke="${st.sc}" stroke-width="${(st.w * scale()).toFixed(3)}"${st.dash ? ` stroke-dasharray="${st.dash}"` : ""}/>`); d = ""; break;
        case "f": out.push(`<path d="${d}" fill="${st.fc}" stroke="none"/>`); d = ""; break;
        case "B": out.push(`<path d="${d}" fill="${st.fc}" stroke="${st.sc}" stroke-width="${(st.w * scale()).toFixed(3)}"/>`); d = ""; break;
        case "w": st.w = o[0]; break;
        case "d": st.dash = (o[0] ?? []).map((v) => (v * scale()).toFixed(2)).join(" "); break;
        case "RG": st.sc = hex(o[0], o[1], o[2]); break;
        case "rg": st.fc = hex(o[0], o[1], o[2]); break;
        case "Do": if (form) run(objs.get(+form[1]).stream, st.ctm); break;
        default: break; // J, j, /P
      }
    }
    void rectPending;
  };
  run(content, [1, 0, 0, 1, 0, 0]);
  return { W, H, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff"/><defs>${defs.join("")}</defs><g stroke-linecap="round" stroke-linejoin="round">${out.join("")}</g></svg>` };
}
for (const n of want) {
  const { svg, W, H } = render(n);
  const to = file.replace(/\.pdf$/, `-p${n}.png`);
  await sharp(Buffer.from(svg), { density: 110 }).png().toFile(to);
  console.log(to, `${(W / 72 * 25.4).toFixed(1)}×${(H / 72 * 25.4).toFixed(1)} mm`);
}

import fs from "fs";
const k = 72 / 25.4;
const ops = [`${k.toFixed(6)} 0 0 ${k.toFixed(6)} 0 0 cm`, "1 J 1 j", "0.114 0.353 0.651 RG", "1.5 w [] 0 d",
  "20 20 m 20 20 l S", "50 50 m 50 50 l S", "80 80 m 80 80 l S",           // همان عملگر برنامه (طول صفر)
  "0.114 0.353 0.651 rg", "20.75 80 m 20.75 80.414 20.414 80.75 20 80.75 c 19.586 80.75 19.25 80.414 19.25 80 c 19.25 79.586 19.586 79.25 20 79.25 c 20.414 79.25 20.75 79.586 20.75 80 c h f", // دایرهٔ توپر
  "80 20 m 80.01 20 l S"].join("\n");
const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
  `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${(100 * k).toFixed(4)} ${(100 * k).toFixed(4)}] /Contents 4 0 R >>`,
  `<< /Length ${ops.length} >>\nstream\n${ops}\nendstream`];
let out = "%PDF-1.4\n"; const off = [];
objs.forEach((o, i) => { off.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
const x = out.length; out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + off.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("") + `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`;
fs.writeFileSync("synth.pdf", out);

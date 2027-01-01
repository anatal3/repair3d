import { measure } from "./t2.mjs";
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs");
const f = (p) => `(${p.x.toFixed(3)},${p.y.toFixed(3)})`;
for (const [name, o] of [["shirt=56 seam", { M: { shirt: 56 }, S: { seam: { on: true } } }], ["default seam", { S: { seam: { on: true } } }], ["cut=waist seam", { S: { cut: "waist", seam: { on: true } } }]]) {
  const { D } = measure(o);
  for (const piece of ["back", "sleeve"]) {
    const res = L.seam.seamPath(D.edges[piece], D.S.seam);
    const ymax = Math.max(...res.path.map((s) => Math.max(s.a.y, s.b.y)));
    const idx = res.path.findIndex((s) => Math.abs(s.b.y - ymax) < 1e-9 || Math.abs(s.a.y - ymax) < 1e-9);
    console.log(`\n${name} / ${piece}: stitch hem corner ${f(D.edges[piece].find((e) => e.kind === "hem").segs[0].a)}  ymax=${ymax.toFixed(3)}`);
    for (let i = Math.max(0, idx - 3); i < Math.min(res.path.length, idx + 5); i++) { const s = res.path[i]; console.log(`  ${i} ${s.k} ${f(s.a)} -> ${f(s.b)}  len ${Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y).toFixed(3)}`); }
  }
}

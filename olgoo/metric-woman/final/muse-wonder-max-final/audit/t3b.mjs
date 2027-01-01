import { buildDraft } from "./lib/core/draft.js";
import { seamPath } from "./lib/core/seam.js";
import { DEFAULT_M, DEFAULT_E, DEFAULT_S } from "./lib/core/fields.js";
import { at } from "./lib/core/bezier.js";
const S2 = { ...DEFAULT_S, seam: { on: true, main: 1.5, curve: 1, hem: 3 }, cut: "shirt" };
const d = buildDraft({ ...DEFAULT_M, shirt: 56 }, DEFAULT_E, S2);
for (const piece of ["back", "front"]) {
  const { path } = seamPath(d.edges[piece], S2.seam);
  console.log(`--- ${piece}: ${path.length} قطعه`);
  path.forEach((s, i) => {
    const f = (p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`;
    console.log(i, s.k, f(s.a), "->", f(s.b), s.k === "C" ? `c1 ${f(s.c1)} c2 ${f(s.c2)}` : "");
  });
}

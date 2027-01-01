// Plants a deliberate error in a copy of the source and checks that verify.mjs catches it.
//   node audit/mutate.mjs
import { cpSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const K = "72 / 25.4";
const MUTATIONS = [
  ["scale-plus-0.1-percent", "src/export/pdf.ts", `const K = ${K};`, `const K = (${K}) * 1.001;`, "pagesize,scale"],
  ["paper-2pt-wider", "src/export/pdf.ts", "/MediaBox [0 0 ${(pw * K).toFixed(4)}", "/MediaBox [0 0 ${(pw * K + 2).toFixed(4)}", "pagesize"],
  ["sheet-moved-0.15mm", "src/export/pdf.ts", "${n(MARGIN - tx)} ${n(MARGIN - ty)} cm", "${n(MARGIN - tx + 0.15)} ${n(MARGIN - ty)} cm", "assemble"],
  ["ruler-49mm", "src/export/pdf.ts", "g.line(MARGIN, by, MARGIN + 50, by);", "g.line(MARGIN, by, MARGIN + 49, by);", "scale"],
  ["square-99mm", "src/export/pdf.ts", "c.rect(qx, qy, 100, 100);", "c.rect(qx, qy, 99, 100);", "scale"],
  ["long-name-again", "src/export/pdf.ts", "(175 - textWidth(", "(17500 + textWidth(", "ink"],
  ["sleeve-ease-wrong", "src/core/draft.ts", "const tB = b.back.armLen + 0.6 * E.cap;", "const tB = b.back.armLen + 0.3 * E.cap;", "robust"],
  ["not-a-number", "src/core/draft.ts", "const D = ref / 5 + ed;", "const D = ref / 5 + ed + (M.bust - M.bust) / (E.eb - E.eb);", "robust"],
  ["cut-line-spur-back", "src/core/seam.ts", 'if (back < -1e-9 && la.k === "L" && dist(la.a, ea) > -back) {', 'if (false && back < -1e-9 && la.k === "L" && dist(la.a, ea) > -back) {', "robust"],
  ["grain-past-edge", "src/core/scene.ts", "Math.min(d.cutY - 1, Math.max(b.D + 14, b.bl - 4))", "Math.max(b.D + 14, b.bl - 4)", "robust"],
  ["outline-check-off", "src/core/audit.ts", "if (broken) {", "if (broken && false) {", "audit"],
  ["old-hint", "src/core/fields.ts", "از کنار گردن روی سرشانه تا کمر", "پشت گردن تا کمر", "hints"],
];

const rows = [];
for (const [id, file, a, b, tests] of MUTATIONS) {
  const dir = resolve(`.audit-build/mut-${id}`);
  rmSync(dir, { recursive: true, force: true });
  cpSync("src", `${dir}/src`, { recursive: true });
  const src = readFileSync(`${dir}/${file}`, "utf8");
  if (src.split(a).length !== 2) {
    rows.push([id, "NOT PLANTED (anchor not found once)"]);
    continue;
  }
  writeFileSync(`${dir}/${file}`, src.replace(a, () => b));
  const build = spawnSync("node", ["audit/build.mjs", `mut-${id}`, dir], { encoding: "utf8" });
  if (build.status !== 0) {
    rows.push([id, "NOT PLANTED (copy does not build)"]);
    continue;
  }
  const r = spawnSync("node", ["audit/verify.mjs", `mut-${id}`, `--only=${tests}`], { encoding: "utf8", env: { ...process.env, N: "700" } });
  const failed = r.stdout.split("\n").filter((l) => l.startsWith("FAIL")).map((l) => l.split(":")[0].slice(5));
  rows.push([id, failed.length ? `caught by ${failed.join(", ")}` : r.status === 1 ? `caught (the run stopped with an error: ${(r.stderr.split("\n")[0] || "").slice(0, 70)})` : "MISSED"]);
}
for (const [id, v] of rows) console.log(`${v.startsWith("caught") ? "PASS" : "FAIL"} ${id}: ${v}`);
const missed = rows.filter(([, v]) => !v.startsWith("caught")).length;
console.log(`RESULT mutations: ${rows.length - missed} of ${rows.length} deliberate errors caught`);
process.exit(missed ? 1 : 0);

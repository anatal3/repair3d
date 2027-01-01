import { chromium } from "playwright"; import path from "node:path"; import { HERE } from "./lib.mjs";
const b = await chromium.launch();
for (const [tag, vw, vh, dsf] of [["desktop", 1366, 900, 1], ["mobile", 390, 844, 2]]) {
  const ctx = await b.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: dsf, reducedMotion: "reduce" }); const p = await ctx.newPage();
  await p.goto("file://" + path.resolve(HERE, "../dist/index.html")); await p.waitForTimeout(400);
  for (const id of ["table", "changes"]) { await p.evaluate((i) => { const y = document.getElementById(i).getBoundingClientRect().top + window.scrollY - 100; window.scrollTo({ top: y + (i === "table" ? 180 : 0), behavior: "instant" }); }, id); await p.waitForTimeout(400); await p.screenshot({ path: path.join(HERE, "shots", `settled-${tag}-${id}.png`) }); }
  const hdr = await p.evaluate(() => document.querySelector("header").getBoundingClientRect().top); console.log(tag, "sticky header top after scroll:", hdr, "px");
  await ctx.close();
}
await b.close();

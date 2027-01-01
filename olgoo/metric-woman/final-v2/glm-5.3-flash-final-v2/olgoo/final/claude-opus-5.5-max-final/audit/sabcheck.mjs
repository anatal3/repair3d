const { makeInput, measurePdf } = await import("./common.mjs");
for (const n of [1, 2]) { const L = await import(`./lib-sab${n}.mjs`); const paper = { w: 148, h: 210 }; const inp = makeInput(L, {}); const r = measurePdf(L, await L.pdf.makePdf({ ...inp, paper }), inp, paper, {});
  console.log(`sabotage ${n}: square ${r.square?.slice(0, 2).map((v) => v.toFixed(3)).join("x")}, sizeErr ${r.sizeErr.toFixed(3)} mm ->`, (Math.abs(r.square[0] - 100) > 0.001 || r.sizeErr > 0.001) ? "CAUGHT" : "missed"); }
for (const n of [3, 4]) { const L = await import(`./lib-sab${n}.mjs`); const inp = makeInput(L, {}); const red = inp.audit.filter((x) => x.level === "bad").map((x) => `${x.id}=${x.value}`);
  console.log(`sabotage ${n}: red rows in app audit: ${red.join(", ") || "none"} ->`, red.length ? "CAUGHT" : "missed"); }

// بازتولید ادعاهای مشخص بازبینی‌ها
import { measure } from "./t2.mjs";
import { makeInput } from "./common.mjs";
import { readPdf, interpret } from "./pdfread.mjs";
const L = await import(process.env.LIB ?? "./lib-new-v2.mjs");
const show = (name, o) => { const { r, D } = measure(o); const scene = L.scene.buildScene(D); const a = L.audit.auditDraft(D, scene); const body = L.audit.checkBody(D);
  console.log(`\n# ${name}\n  D=${r.D.toFixed(2)} bl=${D.b.bl} AH=${r.AHpattern.toFixed(2)} capH=${r.capH.toFixed(2)} ratio=${(r.capH / r.AHpattern * 100).toFixed(1)}% slope=${r.slope.toFixed(2)} sh=${r.shBackSewn.toFixed(3)}/${r.shFrontSewn.toFixed(3)} ease=${(r.capB + r.capF - r.AHpattern).toFixed(2)} ok=${r.ok} fit.ed=${D.fit.ed.toFixed(2)} flare=${D.b.flare.toFixed(2)} cap=${D.b.flareCap.toFixed(2)}\n  notches arm B/F=${r.notchBackArm.length}/${r.notchFrontArm.length} sleeve=${JSON.stringify(r.notchSleeve)} armF=${r.armF.toFixed(2)} capF=${r.capF.toFixed(2)}\n  audit: ${a.filter((x) => x.level !== "ok").map((x) => x.id + ":" + x.level).join(" ") || "همه درست"}\n  checkBody: ${body.map((x) => x.msg).join(" | ") || "—"}`); return { r, D, a }; };
show("پیش‌فرض", {});
show("پیش‌فرض + fitArm", { S: { fitArm: true } });
show("پیش‌فرض + cbSeam", { S: { cbSeam: true } });
show("پیش‌فرض + هر دو", { S: { fitArm: true, cbSeam: true } });
show("mistral: bust180 ed10", { M: { bust: 180 }, E: { ed: 10 } });
show("mistral: bl30 ed14", { M: { bl: 30 }, E: { ed: 14 } });
show("mistral no-block: bust60 hip200 waist45", { M: { bust: 60, hip: 200, waist: 45 } });
show("muse F8: bust170 ed14 sh8", { M: { bust: 170, sh: 8 }, E: { ed: 14 } });
show("fable R5: bust144.5 hb107 bps13", { M: { bust: 144.5, hb: 107, bps: 13 } });
show("fable R1: nd=4", { E: { nd: 4 } });
// parseNum
for (const s of ["210/297", "1/2", "148/210", "1,500", "297/420", "21 0", "1e3", "210mm", "+210", "۲۱۰٫۵", "2/5"]) console.log("parseNum", JSON.stringify(s), "=>", L.format.parseNum(s));
console.log("validSize(210.297,297)", L.pdf.validSize(210.297, 297));
// برگ‌شماری: A4 در برابر دلخواه ۲۱۰×۲۹۷ و A3 در برابر ۲۹۷×۴۲۰ / ۴۲۰×۲۹۷
const inp = makeInput(L, {});
for (const p of ["A4", { w: 210, h: 297 }, { w: 297, h: 210 }, "A3", { w: 297, h: 420 }, { w: 420, h: 297 }]) { const plans = L.pdf.planTiles(inp.scene, inp.pieces, inp.layers, p); console.log("pages", JSON.stringify(p), L.pdf.pageCount(plans, p), plans.map((q) => `${q.piece}:${q.pw}x${q.ph} ${q.cols}x${q.rows}`).join(" ")); }
// ورودی نامعتبر
let thrown = 0; const bad = [[147, 210], [148, 209], [0, 0], [NaN, 300], [5001, 100], [-5, 300], [Infinity, 300], [147.99, 300], [200, 200], [148, 148], [5000.01, 300]];
for (const [w, h] of bad) { try { await L.pdf.makePdf({ ...inp, paper: { w, h } }); } catch { thrown++; } }
console.log(`invalid paper rejected: ${thrown}/${bad.length}`);
// لایهٔ خالی → Infinity در BBox؟
try { const b = await L.pdf.makePdf({ ...inp, layers: new Set(), paper: "A4" }); const pdf = readPdf(b); const f = [...pdf.objs.values()].filter((o) => /BBox/.test(o.dict)).map((o) => /BBox \[[^\]]*\]/.exec(o.dict)[0]); console.log("empty layers:", f.join(" ; ")); } catch (e) { console.log("empty layers threw", e.message); }
// نوار زرد، نام بلند
const long = "ن".repeat(1) + "ام خیلی بلند الگو برای آزمون بیرون‌زدگی از لبهٔ برگ ".repeat(2).slice(0, 79);
for (const [title, client, tag] of [["الگوی آزمایشی", "مشتری", "نام کوتاه"], [long.slice(0, 80), long.slice(0, 80), "نام ۸۰+۸۰ حرفی"]]) for (const paper of ["A4", { w: 148, h: 210 }, { w: 210, h: 148 }, { w: 182, h: 257 }, { w: 300, h: 200 }, { w: 250, h: 280 }]) {
  const b = await L.pdf.makePdf({ ...inp, title, client, paper }); const pdf = readPdf(b); const sum = L.pdf.summaryPages(paper); const out = [];
  for (let i = 0; i < sum; i++) { const sh = interpret(pdf.pages[i]); const tape = sh.find((s) => s.kind === "f" && s.pts.length === 5 && s.fill === "1 0.796 0.18"); let minX = Infinity; for (const s of sh) for (const q of s.pts) minX = Math.min(minX, q[0]); let tw = "-", ticks = 0, gap = "";
    if (tape) { const xs = tape.pts.map((q) => q[0]); const y0 = Math.min(...tape.pts.map((q) => q[1])); tw = (Math.max(...xs) - Math.min(...xs)).toFixed(2); const tk = sh.filter((s) => s.kind === "S" && s.pts.length === 2 && Math.abs(s.pts[0][0] - s.pts[1][0]) < 1e-9 && Math.abs(Math.min(s.pts[0][1], s.pts[1][1]) - y0) < 1e-6).map((s) => s.pts[0][0]).sort((a, b) => a - b); ticks = tk.length; if (ticks > 1) gap = ((tk[tk.length - 1] - tk[0]) / (ticks - 1)).toFixed(4); }
    out.push(`p${i + 1}: tape=${tw} ticks=${ticks} tickGap=${gap} minX=${minX.toFixed(1)}`); }
  console.log(tag, JSON.stringify(paper), "|", out.join(" | "));
}

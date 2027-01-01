// Server-renders the real ExportDialog to read the PDF button state. Built by run_t5.sh.
import { renderToStaticMarkup } from "react-dom/server";
import { ExportDialog } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/studio/ExportDialog";
import { buildDraft } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/draft";
import { buildScene } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/scene";
import { auditDraft } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/audit";
import { DEFAULT_E, DEFAULT_M, DEFAULT_S } from "/home/user/sandbox/repair3d/olgoo/metric-pattern-maker-custom-print-new-v2/src/core/fields";
for (const [label, M] of [["default", {}], ["bust 60 / hip 200 / waist 45", { bust: 60, hip: 200, waist: 45 }]] as const) {
  const d = buildDraft({ ...DEFAULT_M, ...M }, DEFAULT_E, DEFAULT_S); const sc = buildScene(d); const au = auditDraft(d, sc);
  const html = renderToStaticMarkup(<ExportDialog draft={d} scene={sc} audit={au} layers={new Set(["outline", "guide", "points", "darts", "grain", "waist", "dress", "shirt", "formula"]) as never} title="t" client="c" onClose={() => {}} />);
  const btn = /<button[^>]*>(?:(?!<\/button>).)*گرفتن PDF<\/button>/.exec(html)?.[0] ?? "";
  console.log(`D dialog [${label}] red rows: ${au.filter((r) => r.level === "bad").map((r) => r.id).join(",") || "none"} | banner "نباید بریده شود": ${html.includes("نباید بریده شود")} | PDF button disabled: ${/\sdisabled(=""|\s|>)/.test(btn.slice(0, btn.indexOf(">") + 1))}`);
}

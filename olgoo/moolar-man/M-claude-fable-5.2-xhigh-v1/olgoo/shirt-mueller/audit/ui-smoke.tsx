// آزمون دود رابط: رندر سمت سرور صفحهٔ فهرست و استودیو با همهٔ زبانه‌ها؛ هر خطای زمان رندر را می‌گیرد.
const mem = new Map<string, string>();
const g = globalThis as Record<string, unknown>;
g.window = {
  matchMedia: (q: string) => ({ matches: /min-width: 1180/.test(q), addEventListener() {}, removeEventListener() {} }),
  location: { hash: "", protocol: "file:" },
  addEventListener() {}, removeEventListener() {},
  localStorage: { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) },
};
const { renderToString } = await import("react-dom/server");
const React = await import("react");
const { default: App } = await import("../src/App");
const { Studio } = await import("../src/studio/Studio");
const P = await import("../src/studio/Panels");
const { normalizeDoc } = await import("../src/store/model");
const F = await import("../src/core/fields");
const { buildDraft } = await import("../src/core/draft");
const { buildScene } = await import("../src/core/scene");
const { auditDraft } = await import("../src/core/audit");
const { buildSteps } = await import("../src/core/steps");
let n = 0;
const r = (name: string, el: React.ReactElement) => {
  const html = renderToString(el);
  if (html.length < 200) throw new Error(`${name}: خروجی خالی`);
  n++;
  return html;
};
r("فهرست", React.createElement(App));
for (const fit of ["slim", "regular", "loose"] as const) {
  for (const size of [44, 50, 64]) {
    const doc = normalizeDoc({ title: "آزمون", m: F.sizeRow("B", size).m, p: { ...F.DEFAULT_P, ...F.FIT_P[fit] }, s: { ...F.DEFAULT_S, table: "B", size, fit, seam: { on: true, main: 1, curve: 1, hem: 1.5 } } });
    const html = r(`استودیو ${size} ${fit}`, React.createElement(Studio, { doc, onUpdate() {}, onBack() {} }));
    if (!html.includes("<path") || !html.includes("خروجی")) throw new Error("استودیو بدون نقشه رندر شد");
    const d = buildDraft(doc.m, doc.p, doc.s);
    const scene = buildScene(d);
    r("کنترل", React.createElement(P.AuditPanel, { rows: auditDraft(d, scene) }));
    r("مراحل", React.createElement(P.StepsPanel, { steps: buildSteps(d), index: 2, onPick() {} }));
    r("قطعه‌ها", React.createElement(P.PiecesPanel, { d, onFocus() {} }));
    r("منابع", React.createElement(P.SourcesPanel, { d }));
    r("فرض‌ها", React.createElement(P.ParamPanel, { p: doc.p, s: doc.s, onP() {}, onS() {}, onReset() {} }));
    r("پروو", React.createElement(P.MuslinPanel, { done: {}, onChange() {} }));
  }
}
// محافظ خروجی: با یک ردیف خطا، دکمه‌های خروجی باید بسته باشند
{
  const { ExportDialog } = await import("../src/studio/ExportDialog");
  const d = buildDraft(F.sizeRow("A", 50).m, { ...F.DEFAULT_P, ...F.FIT_P.regular }, F.DEFAULT_S);
  const scene = buildScene(d);
  const layers = new Set(["guide", "marks", "grain", "label"] as const);
  const mk = (audit: ReturnType<typeof auditDraft>) => r("خروجی", React.createElement(ExportDialog, { draft: d, scene, audit, layers: layers as never, title: "آزمون", client: "", onClose() {} }));
  const open = mk(auditDraft(d, scene));
  const shut = mk([{ id: "x", label: "خطای ساختگی", value: "۱", target: "۰", level: "bad" }]);
  const disabled = (h: string) => (h.match(/<button[^>]*disabled=""[^>]*>/g) ?? []).length;
  if (disabled(open) !== 0) throw new Error("خروجی الگوی سالم بسته است");
  if (disabled(shut) !== 2 || !shut.includes("محافظ خروجی")) throw new Error("محافظ خروجی با وجود خطا باز است");
}
console.log(`رابط: ${n} رندر بدون خطا`);

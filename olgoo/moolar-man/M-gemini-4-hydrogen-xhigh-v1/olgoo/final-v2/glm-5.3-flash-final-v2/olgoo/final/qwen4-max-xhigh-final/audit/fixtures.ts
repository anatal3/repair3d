export async function load(target = 'final') {
  const base = target === 'base' ? '../.audit-source/olgoo/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src' : target === 'old' ? '../.audit-source/olgoo/metric-pattern-maker-custom-print-old-v1/src' : '../src';
  const fields = await import(base === '../src' ? '../src/core/fields.ts' : `${base}/core/fields.ts`);
  const draft = await import(base === '../src' ? '../src/core/draft.ts' : `${base}/core/draft.ts`);
  const scene = await import(base === '../src' ? '../src/core/scene.ts' : `${base}/core/scene.ts`);
  const audit = await import(base === '../src' ? '../src/core/audit.ts' : `${base}/core/audit.ts`);
  const pdf = await import(base === '../src' ? '../src/export/pdf.ts' : `${base}/export/pdf.ts`);
  const svg = await import(base === '../src' ? '../src/export/svg.ts' : `${base}/export/svg.ts`);
  const seam = await import(base === '../src' ? '../src/core/seam.ts' : `${base}/core/seam.ts`);
  return { fields, draft, scene, audit, pdf, svg, seam };
}
export const allLayers = new Set(['outline', 'guide', 'points', 'darts', 'grain', 'waist', 'dress', 'shirt', 'formula', 'seam'] as const);
export async function fixture(target = 'final', options: Record<string, any> = {}) {
  const L = await load(target), F = L.fields;
  const d = L.draft.buildDraft({ ...F.DEFAULT_M, ...options.M }, { ...F.DEFAULT_E, ...options.E }, { ...F.DEFAULT_S, ...options.S, seam: { ...F.DEFAULT_S.seam, ...options.S?.seam } });
  const scene = L.scene.buildScene(d);
  return { draft: d, scene, audit: L.audit.auditDraft(d, scene), title: 'الگوی آزمون', client: 'خانم نمونه', date: '۶ دی ۱۴۰۵', paper: 'A4', pieces: ['back', 'front', 'sleeve'], layers: allLayers, ...options } as any;
}

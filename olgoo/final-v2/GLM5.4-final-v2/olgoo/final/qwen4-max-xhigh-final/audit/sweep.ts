import fs from 'node:fs';
import { crossings, distance, flatten, length, turnBack, rng } from './geometry';
const base = process.argv[2] === 'base';
const F = await import(base ? '../.audit-source/olgoo/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src/core/fields.ts' : '../src/core/fields.ts');
const D = await import(base ? '../.audit-source/olgoo/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src/core/draft.ts' : '../src/core/draft.ts');
const SC = await import(base ? '../.audit-source/olgoo/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src/core/scene.ts' : '../src/core/scene.ts');
const AU = await import(base ? '../.audit-source/olgoo/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src/core/audit.ts' : '../src/core/audit.ts');
const { DEFAULT_M: M, DEFAULT_E: E, DEFAULT_S: S, M_FIELDS, E_FIELDS } = F;
const random = rng(31415926);
const round = (v: number) => Math.round(v * 10) / 10;
const pieces = ['back', 'front', 'sleeve'] as const;
const results: Record<string, { bodies: number; nan: number; open: number; outlineCross: number; cutCross: number; retrace: number; noRedRetrace: number; noRedCross: number; noMessageCross: number; shoulderMismatch: number; sleeveFlagWrong: number; notchMismatch: number; armDip: number; maxArmDip: number; maxSeamError: number; examples: unknown[] }> = {};
for (const group of ['plausible', 'full-range']) {
  const tally = results[group] = { bodies: 0, nan: 0, open: 0, outlineCross: 0, cutCross: 0, retrace: 0, noRedRetrace: 0, noRedCross: 0, noMessageCross: 0, shoulderMismatch: 0, sleeveFlagWrong: 0, notchMismatch: 0, armDip: 0, maxArmDip: 0, maxSeamError: 0, examples: [] };
  const count = group === 'plausible' ? 2500 : 750;
  for (let i = 0; i < count; i++) {
    const m = { ...M }, e = { ...E };
    for (const f of M_FIELDS) {
      if (f.key === 'hb') { m.hb = group === 'plausible' && random() < 0.7 ? null : round(f.min + random() * (f.max - f.min)); continue; }
      m[f.key] = round(group === 'plausible' ? Math.max(f.min, Math.min(f.max, M[f.key] * (0.85 + random() * 0.3))) : f.min + random() * (f.max - f.min));
    }
    if (group === 'plausible' && m.hb !== null) m.hb = round(Math.max(58, m.bust - 5 - random() * 10));
    for (const f of E_FIELDS) e[f.key] = round(group === 'plausible' ? Math.max(f.min, Math.min(f.max, E[f.key] + (random() - 0.5) * 2)) : f.min + random() * (f.max - f.min));
    const s = { ...S, fitArm: i % 2 === 0, cbSeam: i % 4 < 2, cut: (['shirt', 'dress', 'hip', 'waist'] as const)[Math.floor(i / 4) % 4], seam: { on: i % 8 < 4, main: 1.5, curve: 1, hem: 3 } };
    const d = D.buildDraft(m, e, s), scene = SC.buildScene(d), audit = AU.auditDraft(d, scene), body = AU.checkBody(d);
    tally.bodies++;
    let nonfinite = false, open = false, outlineCross = false, cutCross = false, retrace = false;
    for (const item of scene.items) for (const p of item.t === 'path' ? item.segs.flatMap(q => q.k === 'L' ? [q.a, q.b] : [q.a, q.c1, q.c2, q.b]) : [item.p]) if (!Number.isFinite(p.x + p.y)) nonfinite = true;
    for (const p of pieces) {
      const segs = d.edges[p].flatMap(edge => edge.segs);
      for (let j = 0; j < segs.length; j++) if (distance(segs[j].b, segs[(j + 1) % segs.length].a) > 1e-6) open = true;
      if (crossings(flatten(segs, 24)).length) outlineCross = true;
      const cut = scene.items.filter(it => it.piece === p && it.t === 'path' && it.stroke === 'cut').flatMap(it => it.t === 'path' ? it.segs : []);
      if (cut.length) { if (crossings(flatten(cut, 24)).length) cutCross = true; if (turnBack(cut) > 0.01) retrace = true; }
    }
    const b = d.b;
    const shB = distance(b.back.N, b.back.k1) + distance(b.back.k2, b.back.Sb);
    const shF = distance(b.front.H, b.front.K) + distance(b.front.K2, b.front.S);
    const seamError = Math.max(Math.abs(shB - shF), Math.abs(d.s.capLenB + d.s.capLenF - b.AH - (d.s.ok ? e.cap : d.s.capLenB + d.s.capLenF - b.AH)));
    tally.maxSeamError = Math.max(tally.maxSeamError, seamError);
    if (Math.abs(shB - shF) > 0.05) tally.shoulderMismatch++;
    if (d.s.ok && Math.abs(d.s.capLenB + d.s.capLenF - b.AH - e.cap) > 0.05) tally.sleeveFlagWrong++;
    if (d.notches.back.length + d.notches.front.length !== d.notches.sleeve.length - 1) tally.notchMismatch++;
    for (const p of ['back', 'front'] as const) {
      const seg = b[p].arm[0], min = Math.min(seg.a.x, seg.b.x);
      for (let j = 0; j <= 100; j++) {
        const q = seg.k === 'C' ? (() => { const t = j / 100, u = 1 - t; return u ** 3 * seg.a.x + 3 * u * u * t * seg.c1.x + 3 * u * t * t * seg.c2.x + t ** 3 * seg.b.x; })() : seg.a.x;
        const dip = min - q;
        if (dip > 0.02) tally.armDip++;
        tally.maxArmDip = Math.max(tally.maxArmDip, dip);
      }
    }
    const red = audit.some(r => r.level === 'bad'), crossed = outlineCross || cutCross;
    if (nonfinite) tally.nan++;
    if (open) tally.open++;
    if (outlineCross) tally.outlineCross++;
    if (cutCross) tally.cutCross++;
    if (retrace) tally.retrace++;
    if (retrace && !red) tally.noRedRetrace++;
    if (crossed && !red) tally.noRedCross++;
    if (crossed && !red && !body.length) tally.noMessageCross++;
    if ((crossed || nonfinite || open || (d.s.ok && Math.abs(d.s.capLenB + d.s.capLenF - b.AH - e.cap) > 0.05)) && tally.examples.length < 8) tally.examples.push({ m, e, s, nonfinite, open, outlineCross, cutCross, red, body, seams: { shB, shF, cap: d.s.capLenB + d.s.capLenF - b.AH }, independentLength: length(d.b.front.arm) });
  }
  console.log(group, JSON.stringify({ ...tally, examples: tally.examples.length }));
}
fs.writeFileSync(`verification/sweep-${base ? 'base' : 'final'}.json`, JSON.stringify(results, null, 2));
if (!base) {
  const p = results.plausible;
  if (p.nan || p.open || p.outlineCross || p.noRedCross || p.noMessageCross || p.noRedRetrace || p.shoulderMismatch || p.sleeveFlagWrong || p.notchMismatch || p.armDip) throw new Error('A realistic-body regression remains; inspect verification/sweep-final.json');
}

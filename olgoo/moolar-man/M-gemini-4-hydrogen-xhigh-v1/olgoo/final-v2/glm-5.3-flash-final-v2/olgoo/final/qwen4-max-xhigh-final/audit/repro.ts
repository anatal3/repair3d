import assert from 'node:assert/strict';
import { DEFAULT_M as M, DEFAULT_E as E, DEFAULT_S as S } from '../src/core/fields';
import { buildDraft } from '../src/core/draft';
import { buildScene } from '../src/core/scene';
import { auditDraft, checkBody } from '../src/core/audit';
import { seamPath } from '../src/core/seam';
import { closedChest, evaluate, turnBack } from './geometry';

const base = buildDraft(M, E, S);
for (const bust of [105, 122]) {
  const d = buildDraft({ ...M, bust }, E, S), f = d.b.front;
  const closed = closedChest(f.C, f.BP, d.b.theta);
  console.log('cross-front', { bust, closed: closed.x * 2, expected: M.chest, audit: auditDraft(d, buildScene(d)).find(r => r.id === 'chest')?.level });
}
const largeCup = buildDraft({ ...M, bust: 122, hb: 117 }, E, S);
console.log('large-cup cross-front', closedChest(largeCup.b.front.C, largeCup.b.front.BP, largeCup.b.theta).x * 2);
for (const sh of [14, 10, 8]) {
  const d = buildDraft({ ...M, sh }, E, S);
  for (const p of ['back', 'front'] as const) {
    const arm = d.b[p].arm[0];
    let intrusion = 0;
    const limit = Math.min(arm.a.x, arm.b.x);
    for (let i = 0; i <= 1000; i++) intrusion = Math.max(intrusion, limit - evaluate(arm, i / 1000).x);
    console.log('armhole indentation cm', { sh, piece: p, intrusion });
  }
}
const waist = buildDraft({ ...M, bust: 118.5, bl: 38.5 }, E, { ...S, cut: 'waist' });
for (const it of buildScene(waist).items) if (it.t === 'path' && it.stroke === 'grain' && it.piece !== 'sleeve') console.log('grain beyond hem mm', it.piece, it.segs[0].b.y - waist.cutY * 10);
const hem = buildDraft({ ...M, shirt: 56 }, E, { ...S, seam: { on: true, main: 1.5, curve: 1, hem: 3 } });
for (const p of ['back', 'front'] as const) console.log('hem retrace cm', p, turnBack(seamPath(hem.edges[p], hem.S.seam).path));
console.log('length label', { input: 72.5, label: buildScene(buildDraft({ ...M, shirt: 72.5 }, E, S)).items.find(it => it.t === 'text' && it.text.startsWith('قد شومیز')) });
console.log('default warnings', auditDraft(base, buildScene(base)).filter(r => r.level !== 'ok').map(r => ({ id: r.id, value: r.value, level: r.level })));
const wild = buildDraft({ ...M, bust: 180, arm: 18 }, { ...E, ea: 0 }, S);
console.log('solver flag versus actual ease', { ok: wild.s.ok, actual: wild.s.capLenB + wild.s.capLenF - wild.b.AH, target: E.cap, bad: auditDraft(wild, buildScene(wild)).filter(r => r.level === 'bad').map(r => r.id), body: checkBody(wild) });
assert(Math.abs(closedChest(base.b.front.C, base.b.front.BP, base.b.theta).x * 2 - M.chest) > 0.05, 'The base must reproduce the closed-dart defect before fixing it.');
console.log('Base defect reproduced; this is not the final regression suite.');

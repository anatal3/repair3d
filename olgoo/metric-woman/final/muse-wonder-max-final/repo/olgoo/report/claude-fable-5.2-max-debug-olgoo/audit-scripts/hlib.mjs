// Independent PDF reader + content-stream interpreter (auditor's own code; nothing imported from the app)
import zlib from 'node:zlib';
export const K = 72 / 25.4;
const mulM = (m, n) => [m[0]*n[0]+m[1]*n[2], m[0]*n[1]+m[1]*n[3], m[2]*n[0]+m[3]*n[2], m[2]*n[1]+m[3]*n[3], m[4]*n[0]+m[5]*n[2]+n[4], m[4]*n[1]+m[5]*n[3]+n[5]];
export function parsePdf(bytes) {
  const buf = Buffer.from(bytes); const s = buf.toString('latin1'); const issues = [];
  if (!s.startsWith('%PDF-1.')) issues.push('bad header');
  if (!s.endsWith('%%EOF\n')) issues.push('no EOF');
  const sx = s.lastIndexOf('startxref\n'); const xoff = parseInt(s.slice(sx + 10));
  if (!s.startsWith('xref\n', xoff)) issues.push('startxref wrong');
  const hm = /^xref\n0 (\d+)\n/.exec(s.slice(xoff, xoff + 40)); const count = +hm[1]; const ts = xoff + hm[0].length; const offs = [];
  for (let i = 0; i < count; i++) { const line = s.slice(ts + i * 20, ts + i * 20 + 20); offs.push(parseInt(line.slice(0, 10))); if (!/^\d{10} \d{5} [nf] \n$/.test(line)) issues.push('xref line ' + i); }
  const trailer = s.slice(ts + count * 20); const root = +/\/Root (\d+) 0 R/.exec(trailer)[1];
  if (+/\/Size (\d+)/.exec(trailer)[1] !== count) issues.push('trailer size');
  const objs = [null];
  for (let i = 1; i < count; i++) {
    const o = offs[i]; const head = `${i} 0 obj\n`;
    if (!s.startsWith(head, o)) { issues.push('offset obj ' + i); objs.push(null); continue; }
    const end = i + 1 < count ? offs[i + 1] : xoff; let body = s.slice(o + head.length, end);
    if (!body.endsWith('\nendobj\n')) issues.push('endobj ' + i);
    body = body.slice(0, -8);
    const sm = /^(<<[\s\S]*?>>)\nstream\n/.exec(body);
    if (sm) {
      const dict = sm[1]; const len = +/\/Length (\d+)/.exec(dict)[1]; const ds = o + head.length + sm[0].length; const raw = buf.subarray(ds, ds + len);
      if (s.slice(ds + len, ds + len + 10) !== '\nendstream') issues.push('stream length ' + i);
      const flate = /\/Filter \/FlateDecode/.test(dict); let data;
      try { data = flate ? zlib.inflateSync(raw) : raw; } catch (e) { issues.push('inflate ' + i); data = Buffer.alloc(0); }
      objs.push({ id: i, dict, stream: data.toString('latin1'), flate, rawLen: len });
    } else objs.push({ id: i, dict: body });
  }
  const cat = objs[root].dict; const pagesId = +/\/Pages (\d+) 0 R/.exec(cat)[1]; const pd = objs[pagesId].dict;
  const kids = [.../(\d+) 0 R/g[Symbol.matchAll](/\/Kids \[([^\]]*)\]/.exec(pd)[1])].map((m) => +m[1]);
  if (+/\/Count (\d+)/.exec(pd)[1] !== kids.length) issues.push('page count');
  const pages = kids.map((id, i) => {
    const d = objs[id].dict; const mb = /\/MediaBox \[([^\]]+)\]/.exec(d)[1].trim().split(/\s+/).map(Number);
    const xo = /\/XObject << \/P (\d+) 0 R >>/.exec(d);
    return { n: i + 1, id, dict: d, mb, W: mb[2] - mb[0], H: mb[3] - mb[1], wmm: (mb[2] - mb[0]) / K, hmm: (mb[3] - mb[1]) / K, content: objs[+/\/Contents (\d+) 0 R/.exec(d)[1]], xobjId: xo ? +xo[1] : 0, xobj: xo ? objs[+xo[1]] : null,
      extra: ['Rotate', 'CropBox', 'UserUnit', 'TrimBox', 'BleedBox'].filter((k) => d.includes('/' + k)) };
  });
  return { issues, objs, pages, catalog: cat, size: buf.length, flate: objs.some((o) => o && o.flate) };
}
const inter = (a, b) => (a ? [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.min(a[3], b[3])] : b);
export function primBox(p) { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const sp of p.path) for (const g of sp.segs) for (let i = 1; i < g.length; i++) { const q = g[i]; if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } return [x0, y0, x1, y1]; }
/** Interpret one page. All output coordinates are millimetres from the top-left page corner, converted with K = 72/25.4 from device points. */
export function interpPage(page, noForm = false) {
  const H = page.H; const prims = []; const does = []; const tgs = {}; let tgc = 0; const unknown = new Set(); const baseCm = [];
  const toMM = (x, y) => [x / K, (H - y) / K];
  const run = (content, st0, src) => {
    let st = st0; const stack = []; let args = []; let path = []; let cur = null; let pend = false; let cp = null; let sp0 = null;
    const P = (x, y) => { const m = st.ctm; return toMM(m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]); };
    for (const t of content.replace(/\[/g, ' [ ').replace(/\]/g, ' ] ').split(/\s+/)) {
      if (!t) continue;
      if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(t)) { args.push(+t); continue; }
      if (t === '[') { args.push('['); continue; }
      if (t === ']') { const i = args.lastIndexOf('['); const arr = args.splice(i); arr.shift(); args.push(arr); continue; }
      if (t[0] === '/') { args.push(t); continue; }
      switch (t) {
        case 'q': stack.push(st); break;
        case 'Q': st = stack.pop(); break;
        case 'cm': { const M = args.slice(-6); const m = st.ctm; if (src === 'page' && stack.length <= 1 && Math.abs(M[0]) > 0.05) baseCm.push(M);
          st = { ...st, ctm: mulM(M, m) };
          if (Math.abs(M[0]) < 0.05 && Math.abs(M[3]) < 0.05) { const id = ++tgc; const sc = Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) / K; tgs[id] = { id, at: toMM(m[0] * M[4] + m[2] * M[5] + m[4], m[1] * M[4] + m[3] * M[5] + m[5]), size: Math.hypot(M[0], M[1]) * 1000 * sc, rot: Math.atan2(M[1], M[0]) * 180 / Math.PI, src, clip: st.clip }; st.tg = id; }
          break; }
        case 'w': st = { ...st, lw: args.at(-1) }; break;
        case 'd': st = { ...st, dash: (args.at(-2) || []).join(' ') }; break;
        case 'J': st = { ...st, cap: args.at(-1) }; break;
        case 'j': st = { ...st, join: args.at(-1) }; break;
        case 'RG': st = { ...st, sc: args.slice(-3).join(' ') }; break;
        case 'rg': st = { ...st, fc: args.slice(-3).join(' ') }; break;
        case 'm': { const [x, y] = args.slice(-2); cp = P(x, y); sp0 = cp; cur = { segs: [], closed: false }; path.push(cur); break; }
        case 'l': { const [x, y] = args.slice(-2); const p = P(x, y); cur.segs.push(['L', cp, p]); cp = p; break; }
        case 'c': { const a = args.slice(-6); const p1 = P(a[0], a[1]), p2 = P(a[2], a[3]), p3 = P(a[4], a[5]); cur.segs.push(['C', cp, p1, p2, p3]); cp = p3; break; }
        case 'h': if (cur) { if (cp[0] !== sp0[0] || cp[1] !== sp0[1]) cur.segs.push(['L', cp, sp0]); cur.closed = true; cp = sp0; } break;
        case 're': { const [x, y, w, h] = args.slice(-4); const a = P(x, y), b = P(x + w, y), c = P(x + w, y + h), d = P(x, y + h); cur = { segs: [['L', a, b], ['L', b, c], ['L', c, d], ['L', d, a]], closed: true, rect: true }; path.push(cur); cp = a; sp0 = a; break; }
        case 'W': pend = true; break;
        case 'S': case 'f': case 'B': case 'n': {
          if (pend) { st = { ...st, clip: inter(st.clip, primBox({ path })) }; pend = false; }
          if (t !== 'n') { const sc = Math.sqrt(Math.abs(st.ctm[0] * st.ctm[3] - st.ctm[1] * st.ctm[2])) / K; prims.push({ op: t, path, sc: st.sc, fc: st.fc, lw: st.lw * sc, lwUser: st.lw, dash: st.dash || '', cap: st.cap, clip: st.clip, src, tg: st.tg || 0, scale: sc }); }
          path = []; cur = null; break; }
        case 'Do': { const form = page.xobj; const bb = /\/BBox \[([^\]]+)\]/.exec(form.dict)[1].trim().split(/\s+/).map(Number); const p0 = P(bb[0], bb[1]), p1 = P(bb[2], bb[3]);
          const fb = [Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1]), Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])];
          does.push({ ctm: st.ctm.slice(), clip: st.clip, bbox: bb, bboxPage: fb, t: [st.ctm[4] / K, (H - st.ctm[5]) / K], sx: st.ctm[0] / K, sy: -st.ctm[3] / K, skew: Math.abs(st.ctm[1]) + Math.abs(st.ctm[2]) });
          if (!noForm) run(form.stream, { ...st, clip: inter(st.clip, fb) }, "form"); break; }
        default: unknown.add(t);
      }
      args = [];
    }
  };
  run(page.content.stream, { ctm: [1, 0, 0, 1, 0, 0], lw: 1, dash: '', cap: 0, join: 0, sc: '0 0 0', fc: '0 0 0', clip: null, tg: 0 }, 'page');
  return { prims, does, tgs, unknown: [...unknown], baseCm };
}
export function flat(p, step) { // sample a primitive's outline every <= step mm
  const out = [];
  for (const sp of p.path) for (const g of sp.segs) {
    if (g[0] === 'L') { const [, a, b] = g; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); const n = Math.max(1, Math.ceil(L / step)); for (let i = 0; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); }
    else { const [, a, c1, c2, b] = g; const L = Math.hypot(c1[0] - a[0], c1[1] - a[1]) + Math.hypot(c2[0] - c1[0], c2[1] - c1[1]) + Math.hypot(b[0] - c2[0], b[1] - c2[1]); const n = Math.max(4, Math.ceil(L / step));
      for (let i = 0; i <= n; i++) { const t = i / n, m = 1 - t; out.push([m*m*m*a[0] + 3*m*m*t*c1[0] + 3*m*t*t*c2[0] + t*t*t*b[0], m*m*m*a[1] + 3*m*m*t*c1[1] + 3*m*t*t*c2[1] + t*t*t*b[1]]); } }
  }
  return out;
}
export const hexKey = (hex) => [1, 3, 5].map((i) => String(Math.round(parseInt(hex.slice(i, i + 2), 16) / 255 * 1000) / 1000)).join(' ');
/** Reference geometry parsed from the SVG text produced by src/export/svg.ts (independent drawing path). Units: mm, scene coordinates. */
export function parseSvg(svg) {
  const out = []; const num = (s) => s.trim().split(/[\s,]+/).filter(Boolean).map(Number);
  const dPath = (d, tf) => { const path = []; let cur = null, cp = null, s0 = null;
    for (const m of d.matchAll(/([MLCQZ])([^MLCQZ]*)/g)) { const a = num(m[2]); const P = (i) => tf(a[i], a[i + 1]);
      if (m[1] === 'M') { cp = P(0); s0 = cp; cur = { segs: [], closed: false }; path.push(cur); }
      else if (m[1] === 'L') { const p = P(0); cur.segs.push(['L', cp, p]); cp = p; }
      else if (m[1] === 'C') { const p1 = P(0), p2 = P(2), p3 = P(4); cur.segs.push(['C', cp, p1, p2, p3]); cp = p3; }
      else if (m[1] === 'Q') { const q = P(0), e = P(2); cur.segs.push(['C', cp, [cp[0] + 2 / 3 * (q[0] - cp[0]), cp[1] + 2 / 3 * (q[1] - cp[1])], [e[0] + 2 / 3 * (q[0] - e[0]), e[1] + 2 / 3 * (q[1] - e[1])], e]); cp = e; }
      else if (m[1] === 'Z') { if (cur && (cp[0] !== s0[0] || cp[1] !== s0[1])) cur.segs.push(['L', cp, s0]); if (cur) cur.closed = true; cp = s0; } }
    return path; };
  const id = (x, y) => [x, y];
  for (const m of svg.matchAll(/<path d="([^"]*)" fill="none" stroke="(#\w+)" stroke-width="([\d.]+)"(?: stroke-dasharray="([^"]*)")?/g)) out.push({ key: `S|${hexKey(m[2])}|${+m[3]}|${m[4] || ''}`, lw: +m[3], path: dPath(m[1], id) });
  for (const m of svg.matchAll(/<polyline points="([^"]*)" fill="none" stroke="(#\w+)" stroke-width="([\d.]+)"/g)) { const a = num(m[1]); const segs = []; for (let i = 2; i < a.length; i += 2) segs.push(['L', [a[i - 2], a[i - 1]], [a[i], a[i + 1]]]); out.push({ key: `S|${hexKey(m[2])}|${+m[3]}|`, lw: +m[3], path: [{ segs }] }); }
  for (const m of svg.matchAll(/<circle cx="([-\d.]+)" cy="([-\d.]+)" r="([\d.]+)" fill="(#\w+)"/g)) out.push({ key: `dot|${hexKey(m[4])}`, dot: [+m[1], +m[2]], r: +m[3], lw: 2 * +m[3], path: [] });
  for (const m of svg.matchAll(/<path transform="translate\(([-\d.]+) ([-\d.]+)\)(?: rotate\(([-\d.]+)\))?" fill="(#\w+)" stroke="none" d="([^"]*)"><title>([^<]*)<\/title>/g)) { const tx = +m[1], ty = +m[2], r = (+(m[3] || 0)) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    out.push({ key: `fill|${hexKey(m[4])}`, lw: 0, text: m[6], path: dPath(m[5], (x, y) => [tx + x * c - y * s, ty + x * s + y * c]) }); }
  return out;
}
export class Grid { constructor(cell) { this.c = cell; this.m = new Map(); }
  k(ix, iy) { return (ix + 2e6) * 8e6 + (iy + 2e6); }
  add(p) { const key = this.k(Math.floor(p[0] / this.c), Math.floor(p[1] / this.c)); const a = this.m.get(key); if (a) a.push(p); else this.m.set(key, [p]); }
  near(p) { const ix = Math.floor(p[0] / this.c), iy = Math.floor(p[1] / this.c); let best = Infinity; for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) { const a = this.m.get(this.k(ix + dx, iy + dy)); if (a) for (const q of a) { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); if (d < best) best = d; } } return best; } }

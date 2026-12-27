// Scenes 9–16: Baghcheh-ye Atfal, the special alphabet, the examination, the montage and the ending.
import * as THREE from 'three';
import { Character, Cast, sm, freeze } from './animation-manager';
import * as K from './sets';
import { col, prop, Sketch, WrittenText, drawingTex, cardTex } from './asset-loader';
import { Builder, Look, DAY, GOLD, NIGHT, INT_DAY, KG_LOOK, V, mixLook, stdUpdate, kgInterior, kgKids, studyRoom } from './scenes-a';

const PI = Math.PI;
function add(g: THREE.Object3D, o: THREE.Object3D, x = 0, y = 0, z = 0, ry = 0) { o.position.set(x, y, z); if (ry) o.rotation.y = ry; g.add(o); return o; }
function growBeds(beds: THREE.Object3D[], k: number) { for (const b of beds) b.children.forEach((f, i) => { if (i > 0) f.scale.setScalar(0.05 + 0.95 * sm(k * 1.3 - (f.userData.ph || 0) / 20)); }); }
function swayBeds(beds: THREE.Object3D[], t: number) { for (const b of beds) b.children.forEach((f, i) => { if (i > 0) f.rotation.z = Math.sin(t * 1.3 + (f.userData.ph || 0)) * 0.08; }); }
const card = (l: string, i = 0, s = 0.2) => K.wallArt(cardTex(l, i), s, s * 1.33);
const EXT: Look = { ...GOLD, sun: [0xffdcaa, 3.3, 14, 26, 30], shadow: 26, center: [0, 0, 10] };
const DEAF_KID = () => new Character({ age: 'kid', robe: 0x3f6a8a, sash: 0xb98f45, hat: 'araqchin', hatColor: 0x8a2f2a, skin: 0xd9a47c, hair: 0x2a1c14 });

// ================================================================ SCENE 9 — the idea of Baghcheh-ye Atfal
export const scene9: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  const kg = K.kgBuilding() as any; g.add(kg.g, K.sky(DAY.top, 0xf0dcb4), K.mountains(0x9a8f8a, 0xbcb4b0, true, 170, 14)); const cl = K.clouds(); g.add(cl.g); ups.push(cl);
  const IX = 100; const kin = kgInterior(1); kin.g.position.x = IX; g.add(kin.g); ups.push({ g: kin.g, update: kin.dustP.update });
  const tB = T.s[0] + 3.2, tC = T.s[2] - 0.6;
  const jo = Cast.jabbarMature(true).at(4.3, 14.6, PI + 0.3).do(0, 'stand').look(0.5, tB - 2.6, V(0, 4.2, 3.5)).walk(tB - 3, tB + 2, [2.3, 8.2]).expr(0, 0.4, 0.2).expr(tB - 2, 0.1, 0.5); g.add(jo.root); chars.push(jo);
  // interior preparation
  kin.chairs.forEach((c, i) => (c.userData.at = tB + 1.5 + i * ((tC - tB - 3) / kin.chairs.length)));
  const ji = Cast.jabbarMature(false).at(IX + 4.9, 2.2, -PI / 2).walk(tB, tB + 3.4, [IX + 1.6, 0.4], -PI / 2, 'carry').do(tB + 3.4, 'stand', 0.8, { armL: [-0.7, 0, 0.1], foreL: [-0.6, 0, 0], armR: [-0.7, 0, -0.1], foreR: [-0.6, 0, 0], spine: [0.35, 0, 0] })
    .do(tB + 6, 'stand', 1).walk(tB + 6.5, tB + 9.5, [IX + 3.4, -1.7], PI / 2).do(tB + 9.5, 'pointUp', 1).expr(0, 0.1, 0.45); g.add(ji.root); chars.push(ji);
  const carriedChair = prop('painted_wooden_chair_01', { h: 0.48 }); carriedChair.rotation.x = -0.3; ji.hold('R', carriedChair, 0.2, -0.3, 0.2);
  // opening day: Jabbar welcomes the first children at the door
  const jw = Cast.jabbarMature(false).at(-1.1, 4.7, 0.2).do(0, 'welcome').expr(0, 0.1, 0.7); g.add(jw.root); chars.push(jw);
  const kids: Character[] = [];
  for (let i = 0; i < 9; i++) { const k = i % 3 === 1 ? Cast.girl(i) : Cast.boy(i, 'kid'); const t0 = tC - 1 + i * 1.5; const sx = (i % 2 ? 1 : -1) * 0.9;
    k.at(sx, 26 + (i % 2), PI).do(0, 'stand').walk(t0, t0 + 7, [sx * 2.55, 13.2]).walk(t0 + 7, t0 + 11, [sx * 2.5, 7.6]).walk(t0 + 11, t0 + 15, [(i % 3 - 1) * 0.35, 4.6]).walk(t0 + 15, t0 + 17.5, [(i % 3 - 1) * 0.3, 1.5]).look(t0 + 8, t0 + 15, jw).expr(0, 0.3, 0.5); g.add(k.root); chars.push(k); kids.push(k); }
  const mum = Cast.woman(2).at(2.4, 25, PI).walk(tC, tC + 9, [4.7, 15.5], PI).look(tC + 9, T.dur, jw); g.add(mum.root); chars.push(mum);
  const upd = stdUpdate(chars, ups, kg.trees);
  return { g, mood: 'hope', amb: [['birds', 0, 0.3, 0.5], ['wind', 0, 0.3, 0.15], ['steps', (tB - 3) / T.dur, (tB + 3) / T.dur, 0.3], ['room', tB / T.dur, tC / T.dur, 0.3], ['birds', tC / T.dur, 1, 0.5], ['steps', tC / T.dur, 1, 0.25]],
    look: (t) => (t < tB || t >= tC ? EXT : { ...KG_LOOK, center: [IX, 0, 0] }),
    shots: [
      { u: [0, tB / T.dur], a: { p: [5.5, 1.7, 17.5], t: [0.4, 2.6, 4], fov: 38 }, b: { p: [3.6, 1.6, 15.5], t: [0.2, 2.4, 4], fov: 36 } },
      { u: [tB / T.dur, (tB + (tC - tB) * 0.55) / T.dur], a: { p: [IX - 2.6, 1.6, 2.7], t: [IX + 1.8, 0.8, 0.2], fov: 40 }, b: { p: [IX - 1.8, 1.4, 2.4], t: [IX + 1.6, 0.7, 0.2], fov: 38 }, soft: true },
      { u: [(tB + (tC - tB) * 0.55) / T.dur, tC / T.dur], a: { p: [IX + 1.2, 1.5, 0.6], t: [IX + 3.9, 1.5, -1.8], fov: 34 }, b: { p: [IX + 1.6, 1.5, 0.2], t: [IX + 4.0, 1.5, -1.8], fov: 32 } },
      { u: [tC / T.dur, tC / T.dur + (1 - tC / T.dur) * 0.45], a: { p: [1.5, 2.6, 9.5], t: [0, 3.3, 3.5], fov: 34 }, b: { p: [0.8, 2.9, 8.4], t: [0, 3.4, 3.5], fov: 30 }, soft: true },
      { u: [tC / T.dur + (1 - tC / T.dur) * 0.45, 1], a: { p: [-5.5, 1.3, 9.5], t: [0, 1.1, 6.5], fov: 36 }, b: { p: [-7, 3.6, 15], t: [0, 1.8, 6], fov: 40 }, soft: true },
    ],
    update: (t) => { upd(t); kin.g.visible = t >= tB && t < tC; kg.g.visible = !kin.g.visible; kg.sign.visible = t >= tC; growBeds(kg.beds, t < tC ? 0.25 : 0.25 + 0.75 * sm((t - tC) / (T.dur - tC))); swayBeds(kg.beds, t);
      kin.chairs.forEach((c) => (c.visible = t > c.userData.at)); carriedChair.visible = t < tB + 4.4; kin.cards.forEach((c, i) => (c.visible = t > tB + 10 + i * 0.6)); } };
};

// ================================================================ SCENE 10 — a child who needed a different kind of education
export const scene10: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const kin = kgInterior(1); g.add(kin.g, K.sky(DAY.top, DAY.hor));
  const kids = kgKids(g, kin.seats, 7, chars, [5, 6, 8]);
  const tIn = 1.5, tMeet = T.s[0] + 4.5, tKneel = T.s[1] + 6, tCard = T.s[2] - 0.5;
  const mum = Cast.woman(0).at(5.9, 2.25, -PI / 2).walk(tIn, tMeet, [3.25, 2.2], -PI / 2 - 0.2, 'walkHoldR').do(0, 'stand', 0, { armR: [0, 0, -0.4] }).do(tKneel, 'stand', 1.5).expr(0, 0.6, 0).expr(tKneel + 3, 0.5, 0.2).expr(tCard + 5, 0.2, 0.55); g.add(mum.root); chars.push(mum);
  const kid = DEAF_KID().at(5.9, 1.83, -PI / 2).walk(tIn, tMeet, [3.25, 1.78], -PI / 2 - 0.35, 'walkHoldUp').do(0, 'stand', 0, { armL: [0, 0, 2.2] }).do(tKneel, 'stand', 1.5).do(tCard + 2.5, 'readStand', 1.5).expr(0, 0.5, 0).expr(tKneel + 2, 0.3, 0.25).expr(tCard + 4, 0.1, 0.7); g.add(kid.root); chars.push(kid);
  const jb = Cast.jabbarMature(false).at(-0.6, -2.2, 0.5).do(0, 'teach').do(tIn + 1.5, 'stand', 1).walk(tIn + 2.5, tMeet, [2.2, 1.35], PI / 2 - 0.25).do(tMeet, 'welcome', 0.8).do(tKneel - 0.8, 'kneel', 1.6).look(tIn + 1, tMeet + 3, mum).look(tKneel - 1, T.dur, kid)
    .expr(0, 0.1, 0.4).expr(tMeet, 0.2, 0.6).expr(tKneel + 2, 0.55, 0.3).expr(tCard + 3, 0.2, 0.6).expr(T.dur - 3, -0.3, 0.45); g.add(jb.root); chars.push(jb);
  kid.look(tMeet - 2, tCard + 2, jb).look(tCard + 2.5, T.dur, V(2.6, 0.7, 1.6)); mum.look(tMeet - 2, tKneel, jb).look(tKneel + 0.5, T.dur, kid);
  kids.forEach((k, i) => i % 3 === 0 && k.look(tIn + 2, tMeet + 4, mum, 0.8));
  const cd = K.wallArt(drawingTex('flower'), 0.2, 0.2); cd.rotation.x = -0.4; jb.hold('R', cd, 0, -0.1, 0.06); const cd2 = K.wallArt(drawingTex('flower'), 0.2, 0.2); cd2.rotation.x = -1.0; kid.hold('L', cd2, -0.06, -0.06, 0.08);
  const upd = stdUpdate(chars, [kin.dustP]);
  return { g, mood: 'tender', amb: [['room', 0, 1, 0.3], ['steps', tIn / T.dur, tMeet / T.dur, 0.25], ['paper', 0.6, 0.9, 0.3], ['birds', 0, 1, 0.12]], look: () => ({ ...KG_LOOK, center: [0, 0, 0] }),
    shots: [
      { u: [0, tMeet / T.dur], a: { p: [0.6, 1.5, 3.0], t: [4.2, 1.0, 2.1], fov: 38 }, b: { p: [0.2, 1.45, 2.9], t: [3.2, 1.0, 1.9], fov: 36 } },
      { u: [tMeet / T.dur, (tKneel - 0.5) / T.dur], a: { p: [1.9, 1.5, 3.1], t: [2.7, 1.25, 1.7], fov: 34 }, b: { p: [2.1, 1.45, 3.0], t: [2.75, 1.2, 1.7], fov: 32 } },
      { u: [(tKneel - 0.5) / T.dur, tCard / T.dur], a: { p: [3.3, 0.95, 0.2], t: [2.75, 0.85, 1.6], fov: 34 }, b: { p: [3.0, 0.9, 0.35], t: [2.75, 0.85, 1.6], fov: 30 }, soft: true },
      { u: [tCard / T.dur, (tCard + (T.dur - tCard) * 0.55) / T.dur], a: { p: [2.85, 0.85, 0.6], t: [3.25, 0.8, 1.78], fov: 28 }, b: { p: [2.95, 0.85, 0.75], t: [3.25, 0.8, 1.78], fov: 26 }, soft: true },
      { u: [(tCard + (T.dur - tCard) * 0.55) / T.dur, 1], a: { p: [2.6, 1.05, 2.8], t: [2.35, 0.95, 1.4], fov: 28 }, b: { p: [1.6, 1.4, 3.05], t: [2.7, 0.9, 1.6], fov: 36 } },
    ], update: (t) => { upd(t); cd.visible = t > tKneel + 1 && t < tCard + 2.5; cd2.visible = t >= tCard + 2.5; } };
};

// ================================================================ SCENE 11 — the beginning of a great challenge
export const scene11: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const st = studyRoom(); g.add(st.g, K.sky(NIGHT.top, NIGHT.hor)); st.sh.visible = false;
  st.cards.forEach((c, i) => (c.visible = i < 2));
  const tW = T.dur * 0.5;
  const jb = Cast.jabbarMature(false).at(-0.5, -0.3, PI).do(0, 'sitChairThink').do(T.dur * 0.26, 'sitChairRead', 1.5).do(tW - 0.5, 'sitChairWrite', 1.4).do(T.dur * 0.77, 'sitChairThink', 1.5).look(T.dur * 0.82, T.dur, V(2.5, 1.9, -0.8), 0.7)
    .expr(0, 0.6, -0.1).expr(T.dur * 0.3, 0.3, 0).expr(tW, -0.2, 0.1).expr(T.dur * 0.85, -0.6, 0.35); g.add(jb.root); chars.push(jb);
  const pen = K.cyl(0.006, 0.004, 0.16, col(0x6a4a2e), 0, 0, 0, 6); pen.rotation.x = 0.6; jb.hold('R', pen, 0, -0.04, 0.03);
  jb.update(tW + 3); const hp = jb.handWorld('R').clone(); const sk = new Sketch('marks'); const pp = K.paper(sk.tex, 0.3, 0.3); add(g, pp, hp.x, 0.752, hp.z - 0.03);
  for (let i = 0; i < 3; i++) { const c = card(['ا', 'ب', 'د'][i], i, 0.13); c.rotation.x = -PI / 2; add(g, c, -0.05 + i * 0.16, 0.752, -0.72); c.rotation.z = (i - 1) * 0.2; }
  const upd = stdUpdate(chars, [st.dustP]);
  return { g, mood: 'night', amb: [['wind', 0, 1, 0.1], ['paper', 0.26, 0.5, 0.4], ['scratch', 0.5, 0.77, 0.45]], look: () => ({ ...NIGHT, hemi: [0x40528a, 0x16110e, 0.26], center: [0, 0, 0] }),
    shots: [
      { u: [0, 0.25], a: { p: [1.9, 1.7, 2.0], t: [-0.6, 0.9, -0.8], fov: 38 }, b: { p: [1.1, 1.5, 1.2], t: [-0.6, 0.95, -0.8], fov: 36 } },
      { u: [0.25, 0.5], a: { p: [-1.5, 1.1, -1.5], t: [-0.42, 1.0, -0.6], fov: 30 }, b: { p: [-1.38, 1.1, -1.4], t: [-0.42, 1.02, -0.6], fov: 27 }, soft: true },
      { u: [0.5, 0.76], a: { p: [hp.x + 0.85, 1.55, hp.z + 0.85], t: [hp.x - 0.05, 0.76, hp.z - 0.08], fov: 30 }, b: { p: [hp.x + 0.7, 1.45, hp.z + 0.9], t: [hp.x - 0.02, 0.76, hp.z - 0.05], fov: 26 }, soft: true },
      { u: [0.76, 1], a: { p: [0.75, 1.25, -1.0], t: [-0.5, 1.2, -0.45], fov: 28 }, b: { p: [0.95, 1.3, -0.6], t: [-0.5, 1.22, -0.5], fov: 30 } },
    ], update: (t, rig) => { upd(t); sk.set(sm((t - tW) / (T.dur * 0.27)) * 0.6); rig.pt(0, 0xffb466, 5.2 * K.flicker(t * 0.35), -0.95, 1.05, -1.0, 7); rig.pt(1, 0x6a84c8, 0.8, -2.1, 1.8, 0, 5); } };
};

// ================================================================ SCENE 12 — creating a special alphabet (day & night montage)
export const scene12: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const st = studyRoom(); g.add(st.g, K.sky(DAY.top, DAY.hor));
  const n = 8; const L = T.dur / n; const day = [1, 0, 1, 0, 1, 0, 0.5, 1];
  const letters = new WrittenText(['ا  ب  پ  ت', 'د  ر  س  م'], { w: 768, h: 420, size: 110, color: '#f0ede2', bg: '#1f2a26', weight: 400 });
  const bb = K.blackboard(letters.tex, 1.3, 0.75); add(g, bb, 1.5, 1.5, -1.7, -0.4);
  const D = [-0.5, -0.3], B = [1.29, -1.2], Wl = [1.9, -0.8];
  const jb = Cast.jabbarMature(false).at(D[0], D[1], PI); g.add(jb.root); chars.push(jb);
  const steps: [number[], number, string, any?][] = [[D, PI, 'sitChairRead'], [D, PI, 'sitChairWrite'], [B, PI - 0.4, 'writeWall'], [D, PI, 'sitChair', { armR: [-1.1, 0, -0.1], foreR: [-1.5, 0, 0.1], head: [0.1, 0, 0] }], [Wl, PI / 2, 'pointUp'], [D, PI, 'sitChairTired'], [D, PI, 'sitChairWrite'], [[1.3, -0.4], PI / 2, 'stand']];
  steps.forEach(([p, ry, clip, over], i) => { jb.walk(i * L, i * L, p, ry).do(i * L, clip, 0, over); });
  jb.look(7 * L, T.dur, V(2.5, 1.85, -0.8)).expr(0, 0.3, 0).expr(5 * L, 0.7, -0.2).expr(6 * L, -0.4, 0.1).expr(7 * L + 1, 0, 0.75);
  const pen = K.cyl(0.006, 0.004, 0.16, col(0x6a4a2e), 0, 0, 0, 6); pen.rotation.x = 0.6; jb.hold('R', pen, 0, -0.04, 0.03);
  const held = card('ب', 1, 0.16); held.rotation.x = -0.5; jb.hold('R', held, 0, -0.1, 0.05);
  jb.update(L * 1.5); const hp = jb.handWorld('R').clone(); const sk = new Sketch('marks'); add(g, K.paper(sk.tex, 0.3, 0.3), hp.x, 0.752, hp.z - 0.03);
  const balls = [0, 1, 2, 3, 4].map((i) => add(g, K.sph(0.05, col(0xe9dfc4, 1), 0, 0, 0, 1, 0.8, 1.1), 0.2 + i * 0.22 - (i % 2) * 0.5, 0.05, 0.2 + (i % 3) * 0.3));
  const upd = stdUpdate(chars, [st.dustP]);
  const DAYL: Look = { ...INT_DAY, sun: [0xffdcae, 3.6, -7, 4.6, 0.4], center: [0, 0, 0] }, NL: Look = { ...NIGHT, hemi: [0x40528a, 0x16110e, 0.26], center: [0, 0, 0] }, DAWN: Look = { ...DAYL, top: 0x4a5a8a, hor: 0xf0b890, sun: [0xffb07a, 2.2, -8, 2.4, 0.4], hemi: [0xb0a8c0, 0x5a4a3a, 0.36], env: 0.2 };
  const cams = [
    [[1.8, 1.6, 1.9], [-0.5, 1.0, -0.7], 38, [1.3, 1.5, 1.5], [-0.5, 1.0, -0.7], 36],
    [[hp.x + 0.95, 1.6, hp.z + 0.95], [hp.x, 0.78, hp.z - 0.05], 30, [hp.x + 0.8, 1.5, hp.z + 1.0], [hp.x, 0.78, hp.z - 0.03], 27],
    [[0.2, 1.5, 0.2], [1.45, 1.45, -1.6], 32, [0.5, 1.5, 0.0], [1.45, 1.45, -1.6], 30],
    [[-1.5, 1.2, -1.4], [-0.5, 1.15, -0.5], 28, [-1.35, 1.2, -1.3], [-0.5, 1.15, -0.5], 26],
    [[0.2, 1.6, 0.6], [2.5, 1.8, -0.8], 34, [0.5, 1.6, 0.3], [2.5, 1.8, -0.8], 32],
    [[0.9, 0.7, 1.5], [-0.4, 0.9, -0.4], 34, [0.6, 0.9, 1.3], [-0.5, 1.0, -0.4], 32],
    [[-1.9, 1.5, 0.6], [-0.5, 1.0, -0.7], 34, [-1.7, 1.4, 0.3], [-0.5, 1.05, -0.7], 32],
    [[0.2, 1.5, 0.6], [2.5, 1.75, -0.7], 34, [-0.4, 1.6, 1.2], [2.3, 1.6, -0.7], 38],
  ];
  return { g, mood: 'perseverance', amb: [['paper', 0, 0.12, 0.4], ['scratch', 0.125, 0.25, 0.45], ['scratch', 0.25, 0.375, 0.35], ['paper', 0.5, 0.7, 0.4], ['scratch', 0.75, 0.875, 0.45], ['birds', 0.86, 1, 0.3]],
    look: (t) => { const i = Math.min(n - 1, Math.floor(t / L)); return day[i] === 1 ? DAYL : day[i] === 0 ? NL : DAWN; },
    shots: cams.map((c: any, i) => ({ u: [i / n, (i + 1) / n], a: { p: c[0], t: c[1], fov: c[2] }, b: { p: c[3], t: c[4], fov: c[5] }, soft: i > 0 })),
    update: (t, rig) => { upd(t); const i = Math.min(n - 1, Math.floor(t / L)); const lit = day[i] !== 1;
      st.sh.visible = day[i] === 1; st.flame.visible = lit; if (lit) { rig.pt(0, 0xffb466, (day[i] === 0 ? 5.2 : 2.5) * K.flicker(t * 0.35), -0.95, 1.05, -1.0, 7); rig.pt(1, 0x6a84c8, 0.8, -2.1, 1.8, 0, 5); }
      sk.set(i < 1 ? 0 : i === 1 ? 0.1 + 0.5 * ((t - L) / L) : i < 6 ? 0.6 : 0.6 + 0.4 * sm((t - 6 * L) / L)); letters.set(i < 2 ? 0 : i === 2 ? (t - 2 * L) / L * 0.8 : 1);
      pen.visible = i === 1 || i === 2 || i === 6; held.visible = i === 3; balls.forEach((b, k) => (b.visible = i >= 5 && i < 7 && t > 5 * L + k * 0.5 || (i === 6)));
      st.cards.forEach((c, k) => (c.visible = i > 4 || (i === 4 && (t - 4 * L) / L > k / 9) || k < 2)); } };
};

// ================================================================ SCENE 13 — more children join
export const scene13: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const kin = kgInterior(1); g.add(kin.g, K.sky(DAY.top, DAY.hor));
  kgKids(g, kin.seats, 6, chars, [8, 9, 10, 11]);
  const tSit = T.s[0] + 6, tShow = T.s[1] - 0.5, tGuide = T.s[2] + 1.5;
  const newKids = [DEAF_KID(), Cast.girl(4), Cast.boy(9, 'kid')]; const seatIdx = [11, 8, 10];
  newKids.forEach((k, i) => { const s = kin.seats[seatIdx[i]]; k.at(5.8 + i * 0.5, 2.2 + (i - 1) * 0.3, -PI / 2).walk(1 + i * 0.7, tSit - 3 + i * 0.3, [2.9, 0.5 + i * 0.25]).walk(tSit - 2.6 + i * 0.3, tSit + i * 0.4, [s[0], s[1]], s[2]).do(0, 'stand').do(tSit + i * 0.4, 'sitChair', 0.9).do(tGuide - 2 + i, 'sitChairWrite', 1.5).expr(0, 0.3, 0.3).expr(tGuide + 4, 0.1, 0.65); g.add(k.root); chars.push(k); });
  const jb = Cast.jabbarMature(false).at(3.3, 1.2, PI / 2).do(0, 'welcome').do(tSit - 3, 'stand', 1).walk(tSit - 2, tSit + 1.5, [1.55, -2.35], 0.15).do(tShow - 1.5, 'showCard', 1.4).do(tGuide - 2.2, 'stand', 1).walk(tGuide - 1.8, tGuide, [0.85, -1.5], 0.9).do(tGuide, 'kneel', 1.4)
    .look(0.5, tSit - 3, newKids[1]).look(tShow, tGuide - 2, V(2.2, 1.25, 0.4), 0.6).look(tGuide, T.dur, V(1.66, 0.42, -0.9)).expr(0, 0.1, 0.65).expr(tShow, 0.2, 0.4).expr(tGuide + 3, 0.1, 0.65); g.add(jb.root); chars.push(jb);
  newKids.forEach((k) => k.look(tSit + 1.5, tGuide - 2.5, jb));
  const big = card('آ', 2, 0.26); big.rotation.x = -0.3; jb.hold('R', big, 0, -0.14, 0.06);
  const slate = new WrittenText(['آب', 'بابا'], { w: 256, h: 192, size: 64, color: '#f0ede2', bg: '#262b29', weight: 400 }); const sl = K.paper(slate.tex, 0.22, 0.165); add(g, sl, 1.66, 0.412, -0.9, 0); sl.rotation.z = -PI / 2; g.add(K.box(0.19, 0.01, 0.245, col(0x6a4a2e), 1.66, 0.405, -0.9));
  const upd = stdUpdate(chars, [kin.dustP]);
  return { g, mood: 'tender', amb: [['room', 0, 1, 0.3], ['steps', 0.03, tSit / T.dur, 0.25], ['scratch', (tGuide - 1) / T.dur, 1, 0.35], ['birds', 0, 1, 0.12]], look: () => ({ ...KG_LOOK, center: [0, 0, 0] }),
    shots: [
      { u: [0, (tSit - 1) / T.dur], a: { p: [0.9, 1.5, 3.0], t: [4.0, 0.9, 1.9], fov: 38 }, b: { p: [0.6, 1.4, 2.6], t: [3.2, 0.9, 1.2], fov: 36 } },
      { u: [(tSit - 1) / T.dur, tShow / T.dur], a: { p: [-0.9, 1.6, 1.4], t: [1.9, 0.8, -1.3], fov: 38 }, b: { p: [-0.4, 1.4, 0.9], t: [1.8, 0.8, -1.5], fov: 36 }, soft: true },
      { u: [tShow / T.dur, (tGuide - 1.5) / T.dur], a: { p: [2.9, 0.9, 0.2], t: [1.6, 1.15, -2.2], fov: 32 }, b: { p: [2.6, 0.85, -0.1], t: [1.6, 1.2, -2.3], fov: 28 }, soft: true },
      { u: [(tGuide - 1.5) / T.dur, (tGuide + (T.dur - tGuide) * 0.5) / T.dur], a: { p: [1.75, 1.3, -0.25], t: [1.64, 0.42, -0.9], fov: 30 }, b: { p: [1.72, 1.2, -0.35], t: [1.65, 0.42, -0.92], fov: 27 }, soft: true },
      { u: [(tGuide + (T.dur - tGuide) * 0.5) / T.dur, 1], a: { p: [2.7, 0.9, 0.3], t: [1.2, 0.75, -1.2], fov: 30 }, b: { p: [3.2, 1.3, 0.9], t: [1.2, 0.7, -1.1], fov: 34 } },
    ], update: (t) => { upd(t); big.visible = t > tShow - 1.5 && t < tGuide - 2; slate.set(sm((t - tGuide + 0.5) / (T.dur - tGuide - 2))); } };
};

// ================================================================ SCENE 14 — the final examination
export const scene14: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  const kg = K.kgBuilding() as any; g.add(kg.g, K.sky(DAY.top, 0xf3d6a4), K.mountains(0x9a8f8a, 0xbcb4b0, true, 170, 14)); const cl = K.clouds(); g.add(cl.g); ups.push(cl);
  const exam = new WrittenText(['بابا آب داد', 'من می‌نویسم'], { w: 768, h: 420, size: 104, color: '#f0ede2', bg: '#1f2a26', weight: 400 });
  const bb = K.blackboard(exam.tex, 1.5, 0.82); add(g, bb, -1.9, 1.35, 5.2, 0);
  const tb = prop('wooden_table_02', { h: 0.74 }); add(g, tb, 3.0, 0, 5.6, PI / 2); add(g, prop('book_encyclopedia_set_01', { h: 0.18 }), 3.0, 0.74, 5.6, 0.3);
  [5.1, 6.1].forEach((z, i) => { const m = Cast.man(i + 4); m.at(3.75, z, -PI / 2).do(0, 'sitChair').do(T.dur * 0.5 + i * 3, 'sitChairWrite', 1.5); g.add(m.root); chars.push(m); add(g, prop('painted_wooden_chair_01', { h: 0.9 }), 3.85, 0, z, -PI / 2); });
  const tWrite = T.dur * 0.2, tRead = T.dur * 0.66;
  const writer = DEAF_KID().at(-1.5, 5.72, PI).do(0, 'writeWall').look(T.dur * 0.55, T.dur, V(0, 1.4, 12)).do(T.dur * 0.56, 'stand', 1.5).expr(0, -0.2, 0.3).expr(T.dur * 0.6, 0, 0.75); g.add(writer.root); chars.push(writer);
  const chalk = K.cyl(0.008, 0.008, 0.06, col(0xf4f0e6, 0.9), 0, 0, 0, 6); chalk.rotation.x = 1.2; writer.hold('R', chalk, 0, -0.04, 0.03);
  writer.update(5); const hp0 = writer.handWorld('R').clone(); bb.position.y = hp0.y + 0.02;
  (writer as any).nudge = (t: number) => { const [u] = exam.set(sm((Math.min(t, T.dur * 0.56) - 2) / (T.dur * 0.5))); return [(-1.9 + (u - 0.5) * 1.5 - hp0.x) * 0.9, 0]; };
  const reader = Cast.girl(4).at(0.4, 5.9, 0).do(0, 'stand').do(tRead - 2, 'readStand', 1.5).expr(0, 0.2, 0.3).expr(tRead + 4, 0.1, 0.7); g.add(reader.root); chars.push(reader); const rb = K.bookOpen(0.24, 0.18); rb.rotation.set(-1.2, 0, 0); reader.hold('L', rb, -0.08, -0.02, 0.06);
  for (let i = 0; i < 5; i++) { const k = i % 2 ? Cast.girl(i + 6) : Cast.boy(i + 3, 'kid'); k.at(-0.6 + i * 0.55, 4.5, 0.1).do(0, 'stand').look(0, tRead - 3, writer).look(tRead - 2, T.dur, reader).expr(0, 0.2, 0.5); g.add(k.root); chars.push(k); }
  const jb = Cast.jabbarMature(false).at(-3.9, 5.6, PI / 2 + 0.5).do(0, 'stand').look(0, tRead - 3, writer).look(tRead - 2, T.dur, reader).expr(0, 0.3, 0.3).expr(T.dur * 0.6, 0.1, 0.7); g.add(jb.root); chars.push(jb);
  // parents and townspeople in the courtyard
  const front: Character[] = []; let n = 0;
  for (let row = 0; row < 4; row++) for (let i = 0; i < 9; i++) { const x = -8 + i * 2 + (row % 2) * 0.9 + Math.sin(i * 7.3 + row) * 0.3, z = 8 + row * 2.1 + Math.cos(i * 3.1) * 0.4; if (Math.abs(x) < 2.3 && z > 8.3 && z < 11.7) continue;
    const isFront = row === 0; const c = (i + row) % 3 === 0 ? Cast.woman(n, !isFront) : Cast.man(n, !isFront); c.at(x, z, PI + Math.atan2(x, z - 5) * 0.6).do(0, 'stand'); g.add(c.root); n++;
    if (isFront) { c.do(T.dur * 0.84 + (i % 3) * 0.5, 'clap', 1.5).look(0, tRead - 2, writer).look(tRead - 1, T.dur, reader).expr(0, 0.7, -0.1).expr(T.dur * 0.5, 0.6, 0.2).expr(T.dur * 0.66, 0.2, 0.75); chars.push(c); front.push(c); } else { c.update(n * 0.7); g.remove(c.root); g.add(freeze(c)); } }
  // people on the roof
  for (let i = 0; i < 11; i++) { const c = i % 4 === 0 ? Cast.woman(i) : Cast.man(i + 2, true); c.at(-5.5 + i * 1.1, 3.05 + (i % 2) * 0.25, 0, 4.55).do(0, 'stand', 0, { head: [0.4, 0, 0], spine: [0.15, 0, 0] }); c.update(i * 0.9); g.add(freeze(c)); }
  growBeds(kg.beds, 1);
  const upd = stdUpdate(chars, ups, kg.trees);
  return { g, mood: 'triumph', amb: [['birds', 0, 1, 0.35], ['room', 0, 1, 0.4], ['scratch', 0.18, 0.54, 0.4], ['wind', 0, 1, 0.12], ['clap', 0.85, 1, 0.4]], look: () => EXT,
    shots: [
      { u: [0, 0.18], a: { p: [-9, 10, 22], t: [0, 2.5, 5], fov: 40 }, b: { p: [-5, 6.5, 17], t: [0, 2.5, 5], fov: 40 } },
      { u: [0.18, 0.37], a: { p: [1.2, 1.7, 9.2], t: [-1.7, 1.25, 5.2], fov: 32 }, b: { p: [0.4, 1.6, 8.4], t: [-1.7, 1.25, 5.2], fov: 30 }, soft: true },
      { u: [0.37, 0.52], a: { p: [-1.2, hp0.y + 0.1, 6.3], t: [-1.8, hp0.y + 0.02, 5.2], fov: 26 }, b: { p: [-1.7, hp0.y + 0.1, 6.2], t: [-2.1, hp0.y + 0.02, 5.2], fov: 24 }, soft: true },
      { u: [0.52, 0.66], a: { p: [-3.4, 1.55, 6.2], t: [-0.5, 1.5, 8.2], fov: 30 }, b: { p: [-1.6, 1.55, 6.0], t: [1.5, 1.5, 8.2], fov: 30 }, soft: true },
      { u: [0.66, 0.84], a: { p: [1.5, 1.0, 7.2], t: [0.4, 0.85, 5.9], fov: 28 }, b: { p: [1.2, 0.95, 7.0], t: [0.4, 0.86, 5.9], fov: 25 }, soft: true },
      { u: [0.84, 1], a: { p: [5, 2.2, 13], t: [0, 2.4, 5], fov: 38 }, b: { p: [8, 8, 21], t: [0, 3, 4], fov: 40 }, soft: true },
    ], update: (t) => { upd(t); swayBeds(kg.beds, t); } };
};

// ================================================================ SCENE 15 — the meaning of a great life (montage)
export const scene15: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const kin = kgInterior(1); g.add(kin.g, K.sky(DAY.top, DAY.hor));
  const kids = kgKids(g, kin.seats, 8, chars, [1, 2]);
  const jb = Cast.jabbarMature(false).at(-0.6, -0.5, 0.25).do(0, 'stand').do(T.dur * 0.82, 'welcome', 2).expr(0, 0.2, 0.45).expr(T.dur * 0.85, 0.1, 0.75); g.add(jb.root); chars.push(jb);
  const near = [Cast.boy(3, 'kid'), Cast.girl(7), DEAF_KID()]; near.forEach((k, i) => { k.at(-1.2 + i * 0.6, 0.15 + (i % 2) * 0.2, PI + (i - 1) * 0.4).do(0, i === 1 ? 'readStand' : 'stand').look(0, T.dur, jb).expr(0, 0.2, 0.65); g.add(k.root); chars.push(k); });
  jb.look(2, T.dur * 0.14, near[0]).look(T.dur * 0.8, T.dur, near[2]); kids.forEach((k, i) => i % 2 === 0 && k.look(T.dur * 0.8, T.dur, jb, 0.8));
  const upd = stdUpdate(chars, [kin.dustP]);
  const fl = (i: number, sc: number, at: number, a: number[], ta: number[], b: number[], tb: number[], fov = 32) => ({ u: [0.14 + i * 0.0825, 0.14 + (i + 1) * 0.0825], a: { p: a, t: ta, fov }, b: { p: b, t: tb, fov: fov - 2 }, soft: true, flash: [sc, at] });
  return { g, mood: 'triumph', amb: [['room', 0, 0.14, 0.3], ['room', 0.8, 1, 0.3], ['birds', 0, 1, 0.15]], look: () => ({ ...KG_LOOK, center: [0, 0, 0] }),
    shots: [
      { u: [0, 0.14], a: { p: [1.8, 1.5, 2.9], t: [-0.6, 1.1, -0.4], fov: 36 }, b: { p: [1.2, 1.45, 2.4], t: [-0.6, 1.15, -0.4], fov: 34 } },
      fl(0, 1, 0.78, [0.7, 0.85, 1.6], [-0.35, 0.3, 0.35], [0.4, 0.8, 1.5], [-0.35, 0.3, 0.35], 28),
      fl(1, 2, 0.9, [0.9, 1.15, 1.6], [2.6, 0.95, 0.5], [1.1, 1.1, 1.5], [2.6, 0.95, 0.5], 30),
      fl(2, 3, 0.3, [2.9, 2.3, 2.7], [-0.6, 0.6, -1], [2.4, 2.0, 2.6], [-0.6, 0.6, -1], 42),
      fl(3, 4, 0.2, [4.6, 1.5, 3.5], [2.3, 1.3, 1.1], [4.2, 1.5, 3.3], [2.3, 1.35, 1.0], 32),
      fl(4, 6, 0.6, [1.4, 1.7, 3.1], [0, 1.3, -2.4], [1.0, 1.65, 2.8], [0, 1.3, -2.4], 40),
      fl(5, 9, 0.84, [2.2, 2.4, 11], [0, 3.2, 3.5], [1.6, 2.6, 9.8], [0, 3.3, 3.5], 34),
      fl(6, 12, 0.14, [-0.1, 1.35, 0.3], [-0.6, 0.85, -0.85], [-0.2, 1.3, 0.1], [-0.6, 0.85, -0.85], 30),
      fl(7, 14, 0.72, [2.9, 1.7, 11.0], [0.4, 0.9, 5.9], [2.5, 1.6, 10.2], [0.4, 0.9, 5.9], 28),
      { u: [0.8, 1], a: { p: [0.5, 1.45, 1.3], t: [-0.6, 1.4, -0.5], fov: 28 }, b: { p: [1.6, 1.6, 2.8], t: [-0.6, 1.1, -0.3], fov: 36 }, soft: true },
    ], update: (t) => upd(t) };
};

// ================================================================ SCENE 16 — final cinematic ending
export const scene16: Builder = (T) => {
  const g = new THREE.Group(); const chars: Character[] = []; const ups: K.Updatable[] = [];
  const kin = kgInterior(1); g.add(kin.g, K.sky(DAY.top, 0xf3d6a4)); ups.push(kin.dustP);
  kgKids(g, kin.seats, 11, chars, [7]);
  const jb = Cast.jabbarMature(false).at(-0.9, -0.3, PI / 2).do(0, 'stand').walk(4, 9, [1.3, 0.35], 0.5).do(9, 'kneel', 1.5).do(17, 'stand', 1.5).walk(18.5, 24, [-0.7, -2.2], 0.4).do(24, 'teach', 1.5).expr(0, 0.1, 0.6); g.add(jb.root); chars.push(jb);
  const EXX = 100; const kg = K.kgBuilding() as any; kg.g.position.x = EXX; g.add(kg.g, K.mountains(0x9a8f8a, 0xbcb4b0, true, 170, 14)); const cl = K.clouds(8, 40, 160, 0xffe6cc); cl.g.position.x = EXX; g.add(cl.g); ups.push(cl);
  growBeds(kg.beds, 1);
  const tE = T.dur * 0.5;
  for (let i = 0; i < 8; i++) { const k = i % 3 === 1 ? Cast.girl(i + 1) : Cast.boy(i + 5, 'kid'); const a = (i / 8) * PI * 2; const R = 2.35;
    k.at(EXX + Math.cos(a) * R, 10 + Math.sin(a) * 2.25, 0).do(0, 'stand');
    for (let s = 0; s < 6; s++) { const a2 = a + (s + 1) * 0.9 * (i % 2 ? 1 : -1); k.walk(tE - 2 + s * 7, tE + 4 + s * 7, [EXX + Math.cos(a2) * R, 10 + Math.sin(a2) * 2.25]); }
    k.expr(0, 0.2, 0.7); g.add(k.root); chars.push(k); }
  const jd = Cast.jabbarMature(false).at(EXX - 1.2, 4.8, 0.2).do(0, 'stand').do(tE + 6, 'welcome', 2).do(tE + 14, 'stand', 2).expr(0, 0.1, 0.7); g.add(jd.root); chars.push(jd);
  [0, 1].forEach((i) => { const k = i ? Cast.girl(3) : new Character({ age: 'kid', robe: 0x3f6a8a, sash: 0xb98f45, hat: 'araqchin', hatColor: 0x8a2f2a }); k.at(EXX - 0.3 + i * 0.7, 5.0, 0.1).do(0, i ? 'readStand' : 'stand').look(tE, T.dur, jd); g.add(k.root); chars.push(k); });
  const upd = stdUpdate(chars, ups, kg.trees);
  const EXL: Look = { ...GOLD, sun: [0xffc98a, 3.2, -22, 16, 30], center: [EXX, 0, 10], shadow: 28, warm: 0.14 };
  return { g, mood: 'ending', amb: [['room', 0, 0.5, 0.3], ['scratch', 0.05, 0.45, 0.2], ['paper', 0.1, 0.4, 0.3], ['birds', 0.5, 1, 0.5], ['wind', 0.5, 1, 0.15]],
    look: (t) => (t < tE ? { ...KG_LOOK, center: [0, 0, 0] } : EXL),
    shots: [
      { u: [0, 0.17], a: { p: [3.6, 1.25, 2.6], t: [-1.0, 0.8, 0.2], fov: 36 }, b: { p: [1.0, 1.15, 2.7], t: [-2.0, 0.6, 0.5], fov: 36 } },
      { u: [0.17, 0.33], a: { p: [-0.4, 0.9, 2.6], t: [0.7, 0.55, 1.4], fov: 32 }, b: { p: [1.9, 0.95, 2.7], t: [1.0, 0.55, 1.2], fov: 32 }, soft: true },
      { u: [0.33, 0.5], a: { p: [3.2, 1.4, 1.2], t: [0.5, 1.6, -3.2], fov: 36 }, b: { p: [0.6, 1.5, 1.6], t: [-1.0, 1.6, -3.2], fov: 36 }, soft: true },
      { u: [0.5, 0.66], a: { p: [EXX + 4.5, 1.4, 12.5], t: [EXX, 1.6, 5], fov: 38 }, b: { p: [EXX + 2.5, 2.2, 15], t: [EXX, 2.4, 4], fov: 36 }, soft: true },
      { u: [0.66, 1], a: { p: [EXX + 2.5, 2.2, 15], t: [EXX, 2.4, 4], fov: 36 }, b: { p: [EXX + 1, 11, 34], t: [EXX, 3.2, 4], fov: 36 } },
    ], update: (t) => { upd(t); kin.g.visible = t < tE; kg.g.visible = !kin.g.visible; swayBeds(kg.beds, t); } };
};

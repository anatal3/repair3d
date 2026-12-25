import * as THREE from 'three';
import { Actor } from '../actor';
import { tex } from '../assets';
import { arch, block, carpet, fortress, house, pavilionInterior, tent } from '../world/buildings';
import { fbm, ridged, rng, smooth } from '../world/noise';
import { cypress, instanceTrees, makeFire, makeFlowers, makeGrass, makeMotes, makeTree, makeWater, prop, riverRibbonGeo, rocks, smallTreeGeo } from '../world/nature';
import { autoWeights, makeDamavand, makeTerrain } from '../world/terrain';
import { makeArrow, makeBanner, makeShield, makeSpear, mats } from '../weapons';
import { Banner } from '../weapons';
import { freezeStatic, groundOf, travel } from './common';
import { Ctx, Horse, Stage, V, actor, afrasiabSpec, arashSpec, at, bakedRank, ease, look, move, portrait, shots, soldierSpec, villagerSpec } from './common';

const Y = Math.PI / 2;

/* ================================================================================================ BATTLEFIELD */
export function battlefield(): Stage {
  const group = new THREE.Group();
  const riverZ = (x: number) => -52 + Math.sin(x * 0.028) * 9;
  const H = (x: number, z: number) => {
    const d = Math.hypot(x, z * 1.15);
    let y = fbm(x * 0.035, z * 0.035) * 3.2 * smooth(18, 48, d);
    y += ridged(x * 0.012 + 3, z * 0.012) * 68 * smooth(105, 230, d);
    const rd = Math.abs(z - riverZ(x));
    return y * smooth(4, 16, rd) - (1 - smooth(4, 10, rd)) * 1.8;
  };
  group.add(
    makeTerrain({
      width: 620, depth: 620, segX: 300, segZ: 300, height: H,
      weights: (x, y, z, s) => {
        const w = autoWeights(x, y, z, s, 36);
        const trampled = smooth(34, 8, Math.hypot(x * 0.8, z * 1.4)) + smooth(8, 4, Math.abs(z - riverZ(x)));
        const k = Math.min(1, trampled) * (0.75 + fbm(x * 0.2, z * 0.2, 2) * 0.5);
        return [w[0] * (1 - k), w[1] + w[0] * k, w[2], w[3]];
      },
    }),
  );
  const G: (x: number, z: number) => number = groundOf(group);
  const water = makeWater(riverRibbonGeo('x', -310, 310, riverZ, 26, 120), '#1d4f55', false);
  water.position.set(0, -0.75, 0);
  group.add(freezeStatic(water));
  const peak = makeDamavand(150, 118);
  peak.position.set(-105, -6, -300);
  group.add(freezeStatic(peak));

  const fort = fortress(30);
  fort.position.set(-66, G(-66, -20), -20);
  fort.rotation.y = 1.15;
  group.add(freezeStatic(fort));
  [[-80, -8, 0.9], [-83, -24, 1.4], [-74, -36, 0.5], [-62, -38, 0.2], [-88, 4, 1.2], [-76, 10, 2.0]].forEach(([x, z, ry], i) => {
    const h = house(i + 2, 6 + (i % 3), 5.5, 3.6 + (i % 2));
    h.position.set(x, G(x, z), z);
    h.rotation.y = ry;
    group.add(freezeStatic(h));
  });

  const t1 = smallTreeGeo(3), t2 = smallTreeGeo(8);
  const r = rng(21);
  const trees: [number, number, number, number][][] = [[], [], []];
  for (let i = 0; i < 260; i++) {
    const x = -200 + r() * 400;
    const z = i % 2 ? riverZ(x) + (r() > 0.5 ? 13 + r() * 14 : -13 - r() * 14) : -60 - r() * 90;
    trees[i % 3].push([x, H(x, z) - 0.2, z, 0.8 + r() * 0.9]);
  }
  group.add(instanceTrees(t1, '#8fa558', trees[0]), instanceTrees(t2, '#a9a04e', trees[1]), instanceTrees(cypress(), '#4f7040', trees[2]));
  group.add(makeGrass({ count: 16000, x: [-48, 48], z: [-36, 44], heightAt: H, keep: (x, z) => Math.hypot(x * 0.8, z * 1.3) > 9 || Math.sin(x * 9 + z * 7) > 0.6, color: '#a3ab52', dry: '#e2c67a', size: 0.3 }));
  group.add(rocks('rockset', Array.from({ length: 70 }, (_, i) => {
    const x = -55 + r() * 110, z = -34 + r() * 70;
    return [x, H(x, z), z, 0.3 + r() * (i % 9 === 0 ? 2 : 0.7), r() * 6] as [number, number, number, number, number];
  })));

  // camps (placed on exact triangulated ground G so nothing hovers on slopes)
  const fires = [makeFire(-33, G(-33, 9), 9), makeFire(-31, G(-31, -13), -13), makeFire(33, G(33, -8), -8), makeFire(35, G(35, 12), 12)];
  fires.forEach((f) => group.add(f.group));
  [[-42, -16], [-45, -2], [-41, 14], [-50, 8]].forEach(([x, z], i) => {
    const t = tent(3.2 + (i % 2) * 0.6, '#d9c7a0', '#8c2b20');
    t.position.set(x, G(x, z) - 0.04, z);
    t.rotation.y = Y + (i - 1.5) * 0.15;
    group.add(freezeStatic(t));
  });
  [[42, -15], [46, 0], [41, 16], [52, 9]].forEach(([x, z], i) => {
    const t = tent(3.2 + (i % 2) * 0.6, '#57503f', '#2b3138');
    t.position.set(x, G(x, z) - 0.04, z);
    t.rotation.y = -Y + (i - 1.5) * 0.15;
    group.add(freezeStatic(t));
  });

  // remnants of the long war (no gore): damaged shields and spears
  for (let i = 0; i < 16; i++) {
    const s = makeShield(i % 2 ? 'iran' : 'turan', true);
    const x = -14 + r() * 28, z = -14 + r() * 30;
    s.position.set(x, G(x, z) + 0.06, z);
    s.rotation.set(-Y + (r() - 0.5) * 0.5, (r() - 0.5) * 0.4, r() * 6);
    group.add(freezeStatic(s));
    if (i % 2 === 0) {
      const sp = makeSpear();
      sp.position.set(x + 1.2, G(x + 1.2, z) - 0.3, z + 0.5);
      sp.rotation.set((r() - 0.5) * 1.1, 0, (r() - 0.5) * 1.1);
      group.add(freezeStatic(sp));
    }
  }

  const banners: Banner[] = [];
  ([[-19, -9, 'iran'], [-22, 3, 'iran'], [-20, 13, 'iran'], [-30, -5, 'iran'], [19, -10, 'turan'], [22, 2, 'turan'], [20, 12, 'turan'], [30, -4, 'turan']] as const).forEach(([x, z, side], i) => {
    const b = makeBanner(side, 4.8, i * 1.3);
    b.group.position.set(x, G(x, z) - 0.04, z);
    group.add(b.group);
    banners.push(b);
  });

  const front = (side: 'iran' | 'turan') =>
    Array.from({ length: 10 }, (_, i) => actor(soldierSpec(side, i), group));
  const iran = front('iran'), turan = front('turan');
  const rank = (side: 'iran' | 'turan', s: number) => {
    const list: [number, number, number, number][] = [];
    for (let row = 0; row < 4; row++)
      for (let c = 0; c < 9; c++) {
        const x = s * (23.5 + row * 1.8 + r() * 0.4), z = -12 + c * 2.7 + r() * 0.6;
        // exact rendered triangle height G(x, z) so distant soldiers stand solidly on the terrain!
        list.push([x, G(x, z), z, -s * Y + (r() - 0.5) * 0.3]);
      }
    return bakedRank(side, list);
  };
  group.add(rank('iran', -1), rank('turan', 1));

  const horses = [new Horse('#8a5a34', '#8c2b20', 0), new Horse('#3c2a20', '#8c2b20', 2), new Horse('#b59873', '#2b3b52', 4), new Horse('#5a3a28', '#3a3f46', 1)];
  [[-14, -13, 0.7], [-27, 18, 2.2], [15, 15, -2.4], [27, -16, -0.8]].forEach(([x, z, ry], i) => {
    horses[i].root.position.set(x, G(x, z) - 0.02, z);
    horses[i].root.rotation.y = ry;
    group.add(horses[i].root);
  });

  const dust = makeMotes(260, V(90, 7, 70), 5.5, '#d9b98c', V(1.6, 0.05, 0.3), 0.055);
  group.add(dust);
  const shieldsFor = [...iran, ...turan];

  return {
    group,
    ground: G,
    frame(ctx: Ctx) {
      const { local, time, wind, scene } = ctx;
      banners.forEach((b) => b.wave(time, wind.length() * 0.14));
      fires.forEach((f) => f.update(time));
      horses.forEach((h, i) => h.pose(i % 2 ? 'eat' : 'idle', time));
      const weary = scene.id === 2;
      dust.visible = true;
      [iran, turan].forEach((army, a) => {
        const s = a ? 1 : -1;
        army.forEach((m, i) => {
          const row = Math.floor(i / 5), c = i % 5;
          let x = s * (17 + row * 2.6), z = -9 + c * 4.6 + row * 1.7, ry = -s * Y + Math.sin(i * 7) * 0.18;
          let clip = ['polearm', 'idle', 'subtle', 'listen'][(i + a) % 4];
          if (weary) {
            // 100% grounded battle-weary poses (removed mid-air chair 'sit' pose!)
            const poses = ['tiredKneel', 'hurt', 'crouch', 'kneel', 'tired', 'subtle', 'cry', 'hurt'];
            clip = poses[(i + a * 3) % poses.length];
            x = s * (10 + row * 4 + (c % 2) * 1.6);
            z = -8 + c * 4.2 + row * 1.3;
            ry += Math.sin(i * 3.1) * 0.72;
          }
          const isLow = clip === 'kneel' || clip === 'tiredKneel' || clip === 'tired' || clip === 'crouch' || clip === 'cry';
          m.carrySpear(!isLow);
          m.shieldMode = isLow ? 'hip' : 'auto';
          m.place(x, G(x, z), z, ry);
          m.pose(clip, clip === 'kneel' ? 99 : time * 0.78 + m.phase);
          if (weary) {
            m.nodHead(0.14 + Math.sin(time * 0.7 + m.phase) * 0.04);
            if (!isLow) m.bend(0.08);
          } else {
            // subtle alert gaze scanning toward the opposing army
            m.lookAt(V(-s * 16, 1.8, z + Math.sin(time * 0.45 + m.phase) * 4.5), 0.35, 0.55);
          }
          m.expression(weary ? 'worry' : 'resolve', time);
        });
      });
      // two companions: one limps, one helps him walk
      if (weary) {
        const k = local - at(ctx, 'S02_03') + 3;
        const go = 0.5;
        const x = -9 + k * go, z = 9.5;
        const [hurt, friend] = [iran[4], iran[9]];
        hurt.place(x, G(x, z), z, Y);
        hurt.gait(k * go, go, time, 'walkHurt', 'hurt');
        friend.place(x - 0.04, G(x, z - 0.5), z - 0.5, Y);
        friend.gait(k * go, go, time, 'walkCare');
        // one arm across his friend's shoulders, the friend holds him around the back
        hurt.reach('l', friend.boneWorld('neck_01', V()).add(V(0.05, 0.05, -0.12)), 0.95);
        friend.reach('r', hurt.boneWorld('spine_02', V()).add(V(-0.16, 0.02, 0.05)), 0.9);
        hurt.nodHead(0.2);
        friend.lookAt(hurt.faceWorld(V()), 0.55, 0.7);
      }
      [iran[4], iran[9]].forEach((m) => {
        m.carrySpear(!weary);
        m.shieldMode = weary ? 'off' : 'auto';
      });
      for (const m of shieldsFor) m.update(time, wind);
      iran[4].holdBow('hidden');

      const view =
        scene.id === 1
          ? shots(ctx, [
              [0, move(V(-128, 58, 66), V(-106, 36, 34), V(-92, 30, -150), V(-58, 8, -40), 48)],
              [at(ctx, 'S01_02') - 0.5, move(V(-6, 36, 66), V(0, 9.5, 37), V(0, 2, -14), V(0, 2.2, -6), 46, 42)],
            ])
          : shots(ctx, [
              [0, move(V(10, 1.5, 17), V(12, 2.1, 9), V(22, 2.6, 0), V(23, 2.4, -3), 44)],
              [at(ctx, 'S02_02') - 0.4, move(V(-3.5, 1.5, 13.5), V(-7.5, 1.35, 3.5), V(-11, 0.8, 6), V(-13, 0.9, -4), 40)],
              [at(ctx, 'S02_03') - 0.4, (u) => ({ p: iran[4].root.position.clone().add(V(3.7 - u * 0.7, 1.45, 0.9)), t: iran[4].root.position.clone().add(V(0, 1.15, -0.28)), fov: 40, dof: 3.6 })],
              [at(ctx, 'S02_03') + 4.5, move(V(-12, 4, 22), V(-4, 17, 34), V(0, 1.5, 0), V(4, 2, -12), 44)],
            ]);
      return {
        view,
        look: weary
          ? look({ sky: ['dust', 'dust', 0], sunAz: 1.1, sunEl: 0.42, sunColor: '#ffd9a8', sun: 2.0, env: 0.7, fog: 0.0062, tint: '#d8c2a6', sat: 0.86, warm: 0.06 })
          : look({ sky: ['dawn', 'dawn', 0], sunAz: 0.45, sunEl: 0.27, sunColor: '#ffc58a', sun: 3.1, env: 0.7, fog: 0.0031, tint: '#fff2e4', warm: 0.05 }),
      };
    },
  };
}

/* ================================================================================================ AFRASIAB'S PAVILION */
export function pavilion(): Stage {
  const group = new THREE.Group();
  group.add(pavilionInterior());
  const fires = [makeFire(-3.7, 1.0, -2.6, 0.55, false), makeFire(3.7, 1.0, -2.6, 0.55, false), makeFire(0, 0.45, -5.6, 0.7, false)];
  fires.forEach((f) => group.add(f.group));
  for (const x of [-3.7, 3.7]) group.add(prop('firepit', 1.05, x, 0, -2.6), block(0.42, 0.75, 0.42, mats().bronze, x, 0.38, -2.6));
  const banners = [makeBanner('turan', 3.7, 1), makeBanner('turan', 3.7, 2.4)];
  banners[0].group.position.set(-3.1, 0, -6);
  banners[1].group.position.set(2.0, 0, -6);
  banners.forEach((b) => group.add(b.group));
  const key = new THREE.PointLight('#ffc27a', 14, 12, 1.6);
  key.position.set(0.6, 3.1, 0.9);
  key.intensity = 24;
  group.add(key);

  const boss = actor(afrasiabSpec, group);
  const cmd = [0, 1, 2, 3].map((i) => actor({ ...soldierSpec('turan', i + 20), spear: false, shield: undefined, headgear: i % 2 ? 'turanHelm' : 'cap', headColor: '#4a3426', beard: true, cloak: i === 1 ? '#5a2a20' : undefined }, group));
  const guards = [0, 1].map((i) => actor(soldierSpec('turan', i + 30), group));

  const G: (x: number, z: number) => number = () => 0.013;
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind } = ctx;
      fires.forEach((f) => f.update(time));
      banners.forEach((b) => b.wave(time, 0.03));
      const p2a = at(ctx, 'S03_02a'), p2b = at(ctx, 'S03_02b'), p3 = at(ctx, 'S03_03');
      const still = wind.clone().multiplyScalar(0.05);

      boss.place(0, 0, -1.42, 0);
      const point = THREE.MathUtils.smoothstep(local, p2b - 1.0, p2b + 0.4) * (1 - THREE.MathUtils.smoothstep(local, p3 - 0.9, p3 + 0.5));
      boss.pose(point > 0.02 ? 'subtle' : 'talk', time * 0.7);
      boss.bend(0.08 + point * 0.42);
      // the finger travels along the drawn path from Damavand to the river
      const along = THREE.MathUtils.smoothstep(local, p2b + 0.4, p3 - 1.0);
      boss.reach('r', V(-0.36 + along * 0.72, 1.07, -0.6 + Math.sin(along * 3) * 0.05), point);
      boss.reach('l', V(0.42, 1.03, -0.92), point * 0.9);
      const talkTo = V(Math.sin(time * 0.33) * 2.2, 1.6, 0.4);
      boss.lookAt(talkTo.lerp(V(-0.3 + along * 0.7, 1.0, -0.4), Math.max(point, 1 - THREE.MathUtils.smoothstep(Math.abs(local - p2a), 1.5, 3))), 0.8, 0.9);
      boss.expression('resolve', time);

      const spots: [number, number, number, string][] = [[-2.05, -0.25, Y * 0.95, 'folded'], [2.05, -0.15, -Y * 0.95, 'listen'], [-1.45, -1.75, 0.62, 'idle'], [1.5, -1.8, -0.62, 'subtle']];
      cmd.forEach((c, i) => {
        const [x, z, ry, clip] = spots[i];
        c.place(x, 0, z, ry);
        const n = local - p3 - 1.4 - i * 0.55;
        c.pose(clip, time * 0.8 + c.phase);
        c.bend(0.04 + point * 0.1);
        if (n > 0 && n < 2.4) c.nodHead(Math.sin((n / 2.4) * Math.PI) * (0.14 + 0.12 * Math.sin(n * 7)));
        c.lookAt((i % 2 === 0 && local < p3) || point > 0.5 ? V(0, 1.05, -0.2) : boss.faceWorld(V()), 0.7, 0.8);
        c.expression(i === 2 ? 'worry' : 'resolve', time);
        c.update(time, still);
      });
      guards.forEach((g, i) => {
        g.place(i ? 4.7 : -4.7, 0, 0.6, i ? -Y : Y);
        g.pose('polearm', time + g.phase);
        g.expression('calm', time);
        g.update(time, still);
      });
      boss.update(time, still);

      const view = shots(ctx, [
        [0, move(V(1.2, 2.7, 6.4), V(0.1, 2.15, 4.3), V(0, 1.35, -0.9), V(0, 1.4, -1.2), 46, 42)],
        [p2a - 4.2, portrait(boss, 0.32, 1.65, 0.02, 30)],
        [p2a, move(V(1.5, 2.55, 1.35), V(-0.6, 2.35, 1.3), V(0.15, 1.0, 0), V(-0.1, 1.0, -0.1), 38, 34)],
        [p2b, move(V(2.3, 2.2, 1.6), V(1.8, 2.0, 1.9), V(0, 1.35, -0.9), V(0, 1.4, -1.0), 36)],
        [p3, (u) => portrait(cmd[0], -0.5, 1.6, 0.04, 30)(u)],
        [p3 + 3.6, move(V(3.0, 2.3, 3.2), V(1.6, 3.0, 5.2), V(-0.3, 1.3, -1), V(0, 1.2, -1), 42, 46)],
      ]);
      return { view, look: look({ sky: ['dusk', 'dusk', 0], sunAz: 1.15, sunEl: 0.8, sunColor: '#ffbd78', sun: 1.25, fill: 0.55, env: 0.28, fog: 0.012, fogColor: '#241309', tint: '#885533', exposure: 1.12, warm: 0.05 }) };
    },
  };
}

/* ================================================================================================ SETTLEMENT */
export function village(): Stage {
  const group = new THREE.Group();
  const H = (x: number, z: number) => {
    const d = Math.hypot(x, z);
    return fbm(x * 0.03, z * 0.03) * 3 * smooth(24, 50, d) + ridged(x * 0.011, z * 0.011 + 8) * 55 * smooth(95, 200, d) * smooth(20, 70, Math.abs(x - 62) + Math.max(0, z));
  };
  group.add(makeTerrain({ width: 520, depth: 520, segX: 220, segZ: 220, height: H, weights: (x, y, z, s) => {
    const w = autoWeights(x, y, z, s, 34);
    const k = smooth(40, 18, Math.hypot(x, z));
    return [w[0] * (1 - k), w[1] + w[0] * k, w[2], w[3]];
  } }));
  const pave = new THREE.PlaneGeometry(30, 30);
  const uv = pave.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 9, uv.getY(i) * 9);
  const floor = new THREE.Mesh(pave, new THREE.MeshStandardMaterial({ map: tex.paving, normalMap: tex.paving_n, color: '#e2cba6', roughness: 0.93 }));
  floor.rotation.x = -Y;
  floor.position.y = 0.02;
  floor.receiveShadow = true;
  group.add(floor);

  ([[-12.5, -13, 0.25, 8, 4.6], [-2, -16.5, 0, 9, 5], [9.5, -15, -0.2, 7.5, 4.2], [-17, -2.5, Y * 0.96, 8, 4], [-16, 9.5, Y * 1.15, 7, 3.8], [17.5, -5, -Y * 0.9, 8, 4.2], [18, 8, -Y * 1.1, 7, 3.6], [-24, -18, 0.6, 7, 5.4], [3, -27, 0.1, 10, 6], [-14, -27, -0.1, 8, 4.4]] as const).forEach(([x, z, ry, w, h], i) => {
    const o = house(i + 1, w, 5.5, h);
    o.position.set(x, H(x, z), z);
    o.rotation.y = ry;
    group.add(o);
  });
  // stone howz with water
  const stone = new THREE.MeshStandardMaterial({ map: tex.stonewall, color: '#e6d3b0', roughness: 0.9 });
  const rim = new THREE.Mesh(new THREE.LatheGeometry([[1.75, 0], [2.15, 0], [2.2, 0.5], [2.3, 0.56], [2.25, 0.64], [1.8, 0.64], [1.72, 0.5], [1.75, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 8), stone);
  rim.position.set(-0.5, 0, -6);
  rim.castShadow = rim.receiveShadow = true;
  group.add(rim);
  const pool = makeWater(new THREE.CircleGeometry(1.8, 8), '#1e5a60', false);
  pool.position.set(-0.5, 0.46, -6);
  group.add(pool);

  const tg = smallTreeGeo(12);
  for (const [x, z, s] of [[-9.5, -8.5, 1.1], [9.8, -8.8, 1.2], [-12.5, 4, 1], [13, 2.5, 1.05]] as const) {
    const t = makeTree(tg, '#8fae52');
    t.position.set(x, 0, z);
    t.scale.setScalar(s);
    t.rotation.y = x;
    group.add(t);
  }
  const r = rng(4);
  group.add(instanceTrees(cypress(), '#55794a', Array.from({ length: 40 }, (_, i) => {
    const a = (i / 40) * 6.28, d = 25 + r() * 26;
    return [Math.cos(a) * d, H(Math.cos(a) * d, Math.sin(a) * d), Math.sin(a) * d, 0.8 + r() * 0.5] as [number, number, number, number];
  }).filter((t) => !(t[0] > 14 && t[2] < -6))));
  group.add(prop('vase', 1.1, -7.6, 0, -9.6), prop('vase', 0.8, -6.7, 0, -10.2, 1), prop('pot', 0.55, -6.9, 0, -8.9), prop('basket', 0.75, 7.4, 0, -8.6), prop('basket', 0.6, 8.3, 0, -7.9, 2), prop('ewer', 0.7, -0.5 + 2.1, 0.64, -6), prop('stump', 1.2, 8.6, 0, 3.4), prop('vase', 0.9, 11, 0, -6));
  group.add(carpet(3.2, 2.2, -7.5, 0.04, 3.2, 0.4), carpet(2.4, 1.8, 7.8, 0.04, -3.6, -0.3));
  const door = arch(3, 4.2, stone, new THREE.MeshStandardMaterial({ color: '#21150c' }));
  door.position.set(-2, 0, -13.7);
  group.add(door);
  group.add(makeGrass({ count: 5000, x: [-40, 40], z: [-40, 40], heightAt: H, keep: (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 15.5, color: '#6f8a3a' }));
  const peak = makeDamavand(130, 105);
  peak.position.set(215, -8, -95);
  group.add(freezeStatic(peak));
  const motes = makeMotes(160, V(30, 7, 30), 0.12, '#fff0cf', V(0.25, 0.02, 0.1), 0.5);
  group.add(motes);

  const C: Actor[] = [];
  const cast = (k: Parameters<typeof villagerSpec>[0], i: number) => {
    const a = actor(villagerSpec(k, i), group);
    C.push(a);
    return a;
  };
  const elder1 = cast('elder', 1), elder2 = cast('elder', 2), mum1 = cast('mother', 3), kid1 = cast('girl', 4), mum2 = cast('mother', 5), kid2 = cast('child', 6);
  const youth1 = cast('youth', 7), youth2 = cast('man', 8), woman = cast('mother', 9), man = cast('man', 10), elder3 = cast('elder', 12), kid3 = cast('child', 14), w2 = cast('mother', 16), m2 = cast('youth', 17);
  const herald = actor({ ...soldierSpec('iran', 2), shield: undefined, cloak: '#8c2b20', cloakLength: 0.9, spear: false }, group);
  const guard = actor(soldierSpec('iran', 5), group);

  const land = groundOf(group);
  const G: (x: number, z: number) => number = (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 15 ? 0.02 : land(x, z));
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind } = ctx;
      const s1 = at(ctx, 'S04_01'), s2 = at(ctx, 'S04_02a'), s2b = at(ctx, 'S04_02b'), s3 = at(ctx, 'S04_03');
      const run = travel(local, 9.2, herald.pace() * 1.18, 0.9);
      const hz = -10.8 + run.s;
      herald.place(0.9, G(0.9, hz), hz, 0);
      herald.gait(run.s, run.v, time, 'walkSlow', 'talk');
      if (run.v < 0.1) herald.lookAt(V(Math.sin(time * 0.5) * 3, 1.6, 4), 0.7, 0.8);
      herald.expression('worry', time);

      const heard = local > 4.5;
      const set = (a: Actor, x: number, z: number, ry: number, clip: string, mood: 'worry' | 'calm', target?: THREE.Vector3, w = 0.7) => {
        a.place(x, G(x, z), z, ry);
        a.pose(clip, time * 0.85 + a.phase);
        if (target && heard) a.lookAt(target, w);
        a.expression(heard ? mood : 'calm', time);
      };
      const hf = V(0.9, 1.6, hz);
      set(elder1, -3.1, 0.9, 0.95, local > s2 ? 'talk' : 'idle', 'worry', elder2.faceWorld(V()), local > s2 ? 0.9 : 0.4);
      set(elder2, -1.75, 1.5, -2.0, 'listen', 'worry', elder1.faceWorld(V()));
      set(mum1, 2.3, 1.2, -0.25, 'subtle', 'worry', local > s2b ? V(5, 2.4, 2) : hf);
      set(kid1, 2.95, 1.55, -0.5, 'idle', 'worry', mum1.faceWorld(V()), 0.9);
      set(mum2, -5.2, 3.6, 0.8, 'pray', 'worry', hf, 0.3);
      set(kid2, -4.5, 4.1, 0.7, 'subtle', 'calm', mum2.faceWorld(V()));
      set(youth1, 5.6, -0.4, Y * 0.85, 'folded', 'worry', V(40, 14, -16), 0.5);
      set(youth2, 6.0, 0.9, Y * 0.9, 'idle', 'worry', V(40, 14, -16), 0.5);
      set(woman, -4.2, -3.2, 0.9, 'hurt', 'worry', hf);
      set(man, 3.9, -3.8, -0.9, 'folded', 'worry', hf);
      set(elder3, 3.4, 4.1, -2.5, 'idle', 'worry', hf, 0.4);
      set(kid3, -0.9, -3.4, 0.7, 'idle', 'calm', hf);
      set(w2, -7.2, -0.6, 1.4, 'folded', 'worry', hf);
      set(m2, 1.9, -4.6, -0.4, 'listen', 'worry', hf);
      set(guard, -6.4, -5, 0.8, 'polearm', 'worry', hf);
      [...C, herald, guard].forEach((a) => a.update(time, wind));

      const view = shots(ctx, [
        [0, move(V(9, 7.5, 15.5), V(4.2, 3.4, 9.5), V(-0.5, 1, -4), V(-0.2, 1.3, -1.5), 46, 42)],
        [s2 - 0.3, (u) => {
          const t = elder1.faceWorld(V());
          return { p: t.clone().add(V(0.75 - u * 0.25, 0.08, 1.55 - u * 0.1)), t, fov: 31, dof: 1.7 };
        }],
        [s2b - 0.2, move(V(1.5, 1.55, 4.5), V(3.4, 1.5, 4.1), V(2.55, 1.25, 1.3), V(2.6, 1.25, 1.3), 34, 31)],
        [s2b + 4.4, portrait(mum2, 0.3, 1.6, 0.05, 30)],
        [s3 - 0.5, move(V(1.6, 2.4, 2.2), V(2.8, 2.15, 1.5), V(12, 2.5, -1.6), V(30, 8, -10), 46, 38)],
      ]);
      void s1;
      return { view, look: look({ sky: ['day', 'day', 0], sunAz: 1.45, sunEl: 0.72, sunColor: '#ffe9c6', sun: 2.6, fill: 1.0, env: 0.85, fog: 0.0036, tint: '#e6e2dc', sat: 0.96 }) };
    },
  };
}

/* ================================================================================================ VISTA (scenes 5 and 17) */
export function vista(): Stage {
  const group = new THREE.Group();
  const riverX = (z: number) => Math.sin(z * 0.018) * 22;
  const H = (x: number, z: number) => {
    const rx = Math.abs(x - riverX(z));
    let y = fbm(x * 0.022, z * 0.022) * 7 + ridged(x * 0.012, z * 0.012) * 52 * smooth(35, 130, Math.abs(x) + fbm(z * 0.03, 2) * 30);
    y += ridged(x * 0.02 + 5, z * 0.02) * 22 * Math.max(0, fbm(x * 0.008 + 2, z * 0.008)) * 2 * smooth(-40, -120, z);
    y = y * smooth(3, 20, rx) - (1 - smooth(3, 8, rx)) * 2.2;
    // promontory from which the people look east (toward -Z)
    const ledge = smooth(56, 66, z + fbm(x * 0.12, z * 0.12) * 5) * smooth(34, 14, Math.abs(x));
    return y * (1 - ledge) + (19 + fbm(x * 0.2, z * 0.2) * 0.5) * ledge;
  };
  group.add(makeTerrain({ width: 760, depth: 860, segX: 340, segZ: 380, cz: -300, height: H, weights: (x, y, z, s) => autoWeights(x, y, z, s, 44) }));
  // Curved river ribbon following riverX(z) so water stays cleanly inside the valley channel (no square lake artifacts!)
  const water = makeWater(riverRibbonGeo('z', -720, 75, riverX, 24, 180), '#1c5466', false);
  water.position.set(0, -0.9, 0);
  group.add(freezeStatic(water));
  const peak = makeDamavand(170, 140);
  peak.position.set(-190, -6, -390);
  group.add(freezeStatic(peak));
  const r = rng(31);
  const groups: [number, number, number, number][][] = [[], []];
  for (let i = 0; i < 700; i++) {
    const z = 40 - r() * 360;
    const x = riverX(z) + (r() > 0.5 ? 1 : -1) * (10 + r() * r() * 60);
    if (H(x, z) < 16) groups[i % 2].push([x, H(x, z) - 0.3, z, 0.7 + r() * 0.8]);
  }
  group.add(instanceTrees(smallTreeGeo(5), '#93a853', groups[0]), instanceTrees(cypress(), '#547443', groups[1]));
  [[-34, -60], [-41, -68], [-30, -72], [30, -130], [38, -122], [-24, -180]].forEach(([x, z], i) => {
    const h = house(i + 9, 7, 6, 4);
    h.position.set(x, H(x, z), z);
    h.rotation.y = i;
    group.add(h);
  });
  group.add(makeGrass({ count: 9000, x: [-18, 18], z: [57, 92], heightAt: H, color: '#8a8c40', dry: '#c4a95e' }));
  group.add(rocks('boulder2', Array.from({ length: 60 }, () => {
    const x = -34 + r() * 68, z = 50 + r() * 16;
    return [x, H(x, z), z, 1 + r() * 3.5, r() * 6] as [number, number, number, number, number];
  })));

  const arrow = makeArrow();
  arrow.scale.setScalar(4.2);
  group.add(arrow);
  const C = (['elder', 'mother', 'child', 'man', 'mother', 'elder', 'girl', 'youth'] as const).map((k, i) => actor(villagerSpec(k, i + 20), group));
  const clouds = makeMotes(60, V(600, 40, 600), 46, '#fff4e4', V(2.2, 0, 0.6), 0.14);
  clouds.position.set(0, 55, -240);
  group.add(clouds);

  const G: (x: number, z: number) => number = groundOf(group);
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind, scene, p } = ctx;
      const first = scene.id === 5;
      arrow.visible = first;
      arrow.position.set(0.1, 23.1 + Math.sin(time * 1.3) * 0.12, 55);
      arrow.rotation.set(0.03 + Math.sin(time * 0.9) * 0.015, Math.PI, time * 0.25);
      C.forEach((a, i) => {
        // the two shown in close-up (0 and 1) stand in front so nobody blocks them
        const x = (i - 3.5) * 1.3, z = i < 2 ? 67.2 : 69.4 + (i % 2) * 0.9;
        a.visible = true;
        a.place(x, G(x, z), z, Math.PI + (first ? Math.sin(i * 9) * 0.25 : 0));
        a.pose(a.spec.female && !a.spec.child ? 'pray' : i % 3 ? 'idle' : 'subtle', time * 0.8 + a.phase);
        a.expression(first ? 'worry' : 'calm', time);
        a.update(time, wind);
      });
      let view;
      if (first) {
        const s2 = at(ctx, 'S05_02a'), s3 = at(ctx, 'S05_03');
        view = shots(ctx, [
          [0, move(V(5.2, 24.6, 55.5), V(3.4, 23.8, 58.5), V(0, 22.9, 52.6), V(-0.4, 22.5, 51), 40)],
          [s2 - 0.6, move(V(2, 29, 68), V(0, 33, -70), V(0, 14, -40), V(0, 4, -250), 46, 50)],
          [s3 - 0.6, portrait(C[1], 0.35, 1.7, 0.08, 30)],
          [s3 + 3.2, portrait(C[0], -0.4, 1.7, 0.08, 30)],
          [s3 + 6.4, move(V(-2, 21.4, 60.5), V(1, 22.4, 58), V(0, 20.2, 69), V(0, 20.2, 69), 46)],
        ]);
      } else {
        view = move(V(8, 23.5, 80), V(-22, 62, 56), V(-26, 24, -40), V(-105, 40, -300), 50, 46)(ease(p));
      }
      void local;
      return {
        view,
        look: first
          ? look({ sky: ['day', 'day', 0], sunAz: 0.7, sunEl: 0.45, sunColor: '#ffe2b4', sun: 2.8, fog: 0.0026, tint: '#f6ece2' })
          : look({ sky: ['gold', 'gold', 0], sunAz: 0.25, sunEl: 0.22, sunColor: '#ffbe73', sun: 3.3, fog: 0.0022, tint: '#fff0da', warm: 0.07 }),
      };
    },
  };
}

/* ================================================================================================ TERRACE (scene 6) */
export function terrace(): Stage {
  const group = new THREE.Group();
  const H = (x: number, z: number) => {
    const d = Math.hypot(x, z);
    return -smooth(9, 40, d) * 22 + fbm(x * 0.05, z * 0.05) * 5 * smooth(10, 30, d) + ridged(x * 0.011, z * 0.013) * 45 * smooth(90, 190, d) - 0.06;
  };
  group.add(makeTerrain({ width: 520, depth: 520, segX: 260, segZ: 260, height: H }));
  const stone = new THREE.MeshStandardMaterial({ map: tex.stonewall, normalMap: tex.stonewall_n, color: '#dcc7a2', roughness: 0.92 });
  const carved = new THREE.MeshStandardMaterial({ map: tex.brick, normalMap: tex.brick_n, color: new THREE.Color('#f0d9b4').multiplyScalar(2.1), roughness: 0.92 });
  const paving = new THREE.MeshStandardMaterial({ map: tex.paving.clone(), color: '#d8c29e', roughness: 0.9, normalMap: tex.paving_n });
  paving.map!.repeat.set(5, 5);
  paving.map!.needsUpdate = true;
  const disk = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 7.9, 2.6, 40), [stone, paving, stone]);
  disk.position.y = -1.3;
  disk.receiveShadow = true;
  group.add(disk);
  for (let i = 0; i < 26; i++) {
    const a = Math.PI * 0.62 + (i / 25) * Math.PI * 1.76;
    const x = Math.sin(a) * 7, z = Math.cos(a) * 7;
    const b = block(0.55, i % 5 === 0 ? 1.15 : 0.75, 0.45, carved, x, (i % 5 === 0 ? 1.15 : 0.75) / 2, z, 1.4);
    b.rotation.y = a;
    group.add(b);
    if (i < 25) {
      const rail = block(1.7, 0.14, 0.52, carved, Math.sin(a + 0.11) * 7, 0.78, Math.cos(a + 0.11) * 7, 1.4);
      rail.rotation.y = a + 0.11;
      group.add(rail);
    }
  }
  for (const [x, z] of [[-9.5, -4], [9.8, -3], [-8, -10], [11, 4]]) {
    const t = makeTree(cypress(), '#54764a');
    t.position.set(x, H(x, z) - 0.3, z);
    t.scale.setScalar(1.15);
    group.add(t);
  }
  const fire = makeFire(-3.6, 1.05, -2.6, 0.8);
  group.add(fire.group, prop('firepit', 1.2, -3.6, 0, -2.6), block(0.5, 0.75, 0.5, stone, -3.6, 0.38, -2.6));
  group.add(prop('vase', 0.9, 3.8, 0, -3.8), prop('pot', 0.5, 4.5, 0, -3.1), prop('basket', 0.7, 3.2, 0, -4.6), carpet(3, 4, 0, 0.01, 0.2));
  const banner = makeBanner('iran', 4.6, 0);
  banner.group.position.set(4.6, 0, -4.4);
  banner.group.rotation.y = -0.4;
  group.add(banner.group);
  const r = rng(8);
  group.add(instanceTrees(smallTreeGeo(2), '#a3a04c', Array.from({ length: 220 }, () => {
    const a = r() * 6.28, d = 16 + r() * 70;
    return [Math.cos(a) * d, H(Math.cos(a) * d, Math.sin(a) * d) - 0.3, Math.sin(a) * d, 0.7 + r()] as [number, number, number, number];
  })));
  group.add(makeGrass({ count: 6000, x: [-30, 30], z: [-30, 30], heightAt: H, keep: (x, z) => Math.hypot(x, z) > 8.2 }));
  group.add(makeFlowers(350, [-22, 22], [-22, -9], H));
  const peak = makeDamavand(150, 125);
  peak.position.set(-85, -30, -265);
  group.add(freezeStatic(peak));
  const motes = makeMotes(120, V(16, 5, 16), 0.07, '#ffe6b8', V(0.3, 0.04, 0.1), 0.6);
  group.add(motes);

  const arash = actor(arashSpec, group);
  const arrow = makeArrow();
  group.add(arrow);

  const G: (x: number, z: number) => number = () => 0.01;
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind } = ctx;
      const a = at(ctx, 'S06_01'), b = at(ctx, 'S06_02a'), c = at(ctx, 'S06_02b');
      fire.update(time);
      banner.wave(time, 0.12);
      arash.place(0, 0, 0, 0.15);
      // lifts the arrow and studies it
      const lift = THREE.MathUtils.smoothstep(local, b - 3.4, b - 1.6) * (1 - THREE.MathUtils.smoothstep(local, c + 1.2, c + 2.8));
      arash.pose('idle', time * 0.8);
      arash.reach('r', arash.local(-0.12, 0.04, 0.28), lift * 0.65);
      arash.expression('resolve', time);
      if (lift > 0.45) arash.lookAt(arash.boneWorld('hand_r', V()), 0.45, 0.4);
      else arash.lookAt(local > c + 2 ? V(-14, 9, -30) : V(2, 1.75, 6), local > c + 2 ? 0.5 : 0.2, 0.45);
      arash.update(time, wind);
      arash.holdBow('hand');
      arash.holdArrow(arrow, lift > 0.3 ? 'pinch' : 'lowered');

      const view = shots(ctx, [
        [0, move(V(-4.6, 0.85, 4.4), V(-1.8, 1.1, 4.3), V(0, 1.25, 0), V(0, 1.35, 0), 40)],
        [a + 5.2, portrait(arash, 0.42, 1.35, 0.0, 28, 0.3)],
        [b - 1.4, (u) => {
          const h = arash.boneWorld('middle_01_r', V()).lerp(arash.faceWorld(V()), 0.3);
          return { p: h.clone().add(V(0.55 - u * 0.5, 0.12, 1.55)), t: h, fov: 33, dof: 1.62 };
        }],
        [c - 0.2, move(V(3.6, 0.55, 3.3), V(2.6, 0.45, 4.3), V(-0.4, 1.5, -0.3), V(-0.9, 2.0, -1.2), 40, 44)],
      ]);
      return { view, look: look({ sky: ['gold', 'gold', 0], sunAz: 0.85, sunEl: 0.33, sunColor: '#ffc27e', sun: 3.1, fill: 0.45, env: 0.7, fog: 0.0026, tint: '#fff0de', warm: 0.05 }) };
    },
  };
}

/* ================================================================================================ FOOT OF DAMAVAND */
export function foothill(): Stage {
  const group = new THREE.Group();
  const H = (x: number, z: number) => {
    const rise = smooth(-10, -90, z) * 14 + smooth(24, 80, Math.abs(x)) * ridged(x * 0.016, z * 0.016) * 40;
    return fbm(x * 0.045, z * 0.045) * 1.8 * smooth(9, 30, Math.hypot(x, z - 3)) + rise;
  };
  group.add(makeTerrain({ width: 560, depth: 560, segX: 280, segZ: 280, cz: -80, height: H, weights: (x, y, z, s) => autoWeights(x, y, z, s, 34) }));
  const peak = makeDamavand(165, 150);
  peak.position.set(0, 0, -250);
  group.add(freezeStatic(peak));
  group.add(makeGrass({ count: 26000, x: [-36, 36], z: [-48, 30], heightAt: H, color: '#6f8c38', dry: '#aeab55', size: 0.36 }));
  group.add(makeFlowers(1800, [-30, 30], [-40, 24], H));
  const r = rng(17);
  const t: [number, number, number, number][][] = [[], []];
  for (let i = 0; i < 260; i++) {
    const x = (r() > 0.5 ? 1 : -1) * (17 + r() * 75), z = 16 - r() * 130;
    t[i % 2].push([x, H(x, z) - 0.3, z, 0.7 + r() * 0.8]);
  }
  group.add(instanceTrees(smallTreeGeo(14), '#8ba44c', t[0]), instanceTrees(cypress(), '#4f7142', t[1]));
  group.add(rocks('boulder2', Array.from({ length: 46 }, (_, i) => {
    const x = (r() > 0.5 ? 1 : -1) * (7 + r() * 30), z = 10 - r() * 60;
    return [x, H(x, z), z, 0.6 + r() * (i % 7 === 0 ? 4.5 : 1.6), r() * 6] as [number, number, number, number, number];
  })));
  const banners = [makeBanner('iran', 4.8, 0), makeBanner('iran', 4.8, 2)];
  banners[0].group.position.set(-9, 0, 5);
  banners[1].group.position.set(9, 0, 5);
  banners.forEach((b) => group.add(b.group));

  const arash = actor(arashSpec, group);
  const kinds = ['mother', 'girl', 'elder', 'mother', 'man', 'child', 'elder', 'mother', 'youth', 'girl', 'mother', 'elder', 'child', 'man', 'mother', 'youth', 'elder', 'mother', 'man', 'child'] as const;
  const crowd = kinds.map((k, i) => actor(villagerSpec(k, i + 40), group));
  const soldiers = [0, 1, 2, 3].map((i) => actor(soldierSpec('iran', i + 50), group));
  const motes = makeMotes(160, V(30, 8, 30), 0.1, '#ffffff', V(0.5, 0.05, 0.1), 0.45);
  group.add(motes);

  const G: (x: number, z: number) => number = groundOf(group);
  return {
    group,
    ground: G,
    frame(ctx) {
      const { time, wind } = ctx;
      const a = at(ctx, 'S07_01'), b = at(ctx, 'S07_02');
      const span = ctx.scene.duration - b;
      banners.forEach((bn) => bn.wave(time, 0.15));
      const turn = THREE.MathUtils.smoothstep(ctx.local, b + span * 0.66, b + span * 0.9);
      arash.place(0, G(0, -3.5), -3.5, turn * Math.PI);
      arash.pose('idle', time * 0.8);
      arash.expression('resolve', time);
      if (turn > 0.9) arash.lookAt(V(0, 90, -250), 0.7);
      else arash.lookAt(V(Math.sin(time * 0.35) * 5, 1.4, 6), 0.5);
      arash.update(time, wind);
      arash.holdBow('hand');
      crowd.forEach((m, i) => {
        const row = Math.floor(i / 7), col = i % 7;
        const x = (col - 3) * 1.75 + (row % 2) * 0.85 + Math.sin(i * 2.7) * 0.25;
        const z = 1.6 + row * 2.1 + Math.cos(i * 1.9) * 0.3 + Math.abs(col - 3) * -0.12;
        m.place(x, G(x, z), z, Math.atan2(-x, -3.5 - z));
        const k = m.spec;
        const kneels = !!k.female && !k.child && i % 2 === 1;
        const clip = k.female && !k.child ? (kneels ? 'kneel' : 'pray') : k.staff ? 'hurt' : k.child ? (i % 2 ? 'subtle' : 'idle') : ['folded', 'idle', 'listen'][i % 3];
        m.pose(clip, kneels ? 99 : time * 0.75 + m.phase);
        m.lookAt(k.female && !k.child && i % 2 === 0 ? V(x * 0.5, 6, -8) : arash.faceWorld(V()), 0.65);
        if (k.staff) m.nodHead(0.12);
        m.expression(k.female && !k.child && i % 3 === 0 ? 'closed' : 'worry', time);
        m.update(time, wind);
      });
      soldiers.forEach((s, i) => {
        const x = (i < 2 ? -1 : 1) * (7.6 + (i % 2) * 1.4), z = 2 + (i % 2) * 2.4;
        s.place(x, G(x, z), z, Math.atan2(-x, -6 - z));
        s.pose('polearm', time + s.phase);
        s.expression('calm', time);
        s.update(time, wind);
      });
      const view = shots(ctx, [
        [0, move(V(10, 13, 32), V(2.5, 3.4, 18), V(0, 34, -150), V(0, 11, -60), 50, 46)],
        [b - 0.5, portrait(crowd[0], 0.45, 1.75, 0.15, 30, 0.3)],
        [b + span * 0.27, portrait(crowd[2], -0.4, 1.65, 0.1, 29, 0.3)],
        [b + span * 0.5, portrait(crowd[1], 0.3, 1.35, 0.25, 31, 0.3)],
        [b + span * 0.74, move(V(1.7, 1.9, 0.4), V(0.9, 1.75, 0.0), V(-0.4, 6, -30), V(-0.6, 30, -120), 48, 52)],
      ]);
      void a;
      return { view, look: look({ sky: ['day', 'day', 0], sunAz: 0.85, sunEl: 0.55, sunColor: '#fff0d4', sun: 2.7, fog: 0.0024, tint: '#f2f4f8' }) };
    },
  };
}

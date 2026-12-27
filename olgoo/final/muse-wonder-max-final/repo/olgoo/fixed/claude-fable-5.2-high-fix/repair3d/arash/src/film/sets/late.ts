import * as THREE from 'three';
import { house } from '../world/buildings';
import { fbm, noise, ridged, rng, smooth } from '../world/noise';
import { TreeGeo, cypress, growTree, instanceTrees, makeFlowers, makeGrass, makeMotes, makeTree, makeWater, prop, rocks, smallTreeGeo } from '../world/nature';
import { autoWeights, makeDamavand, makeTerrain, terrainMaterial } from '../world/terrain';
import { Banner, makeArrow, makeBanner, makeBow, makeQuiver, makeSpear } from '../weapons';
import { puffTexture } from '../textures';
import { Actor } from '../actor';
import { Route, freezeStatic, groundOf, stroll, travel, turnTo } from './common';
import { Stage, V, actor, arashSpec, at, ease, look, move, portrait, shots, soldierSpec, villagerSpec, View } from './common';

const Y = Math.PI / 2;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;

function cloudBank(count: number, seed: number, x: [number, number], y: [number, number], z: [number, number], size: number, opacity: number, color = '#ffffff') {
  const g = new THREE.Group();
  const r = rng(seed);
  for (let i = 0; i < count; i++) {
    const cx = lerp(x[0], x[1], r()), cy = lerp(y[0], y[1], r()), cz = lerp(z[0], z[1], r());
    for (let k = 0; k < 5; k++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffTexture(), color, transparent: true, depthWrite: false, opacity: opacity * (0.6 + r() * 0.5) }));
      s.position.set(cx + (r() - 0.5) * size * 1.4, cy + (r() - 0.5) * size * 0.18, cz + (r() - 0.5) * size * 0.8);
      s.scale.set(size * (0.7 + r()), size * (0.28 + r() * 0.22), 1);
      g.add(s);
    }
  }
  return g;
}

/** craggy rock that shares the terrain's triplanar material */
function crag(radiusTop: number, radiusBottom: number, h: number, seed: number, snow = 0): THREE.Mesh {
  const g = new THREE.CylinderGeometry(radiusTop, radiusBottom, h, 56, 14);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const top = y > h / 2 - 0.01;
    const a = Math.atan2(z, x);
    const k = 1 + fbm(Math.cos(a) * 2.6 + seed, Math.sin(a) * 2.6 + y * 1.3, 4) * 0.45 + (ridged(a * 3 + seed, y * 2, 3) - 0.4) * 0.16;
    p.setXYZ(i, x * k, top ? y + fbm(x * 1.4 + seed, z * 1.4, 3) * 0.06 : y + noise(a * 5, y * 3) * 0.12, z * k);
  }
  g.computeVertexNormals();
  const n = g.attributes.normal;
  const splat = new Float32Array(p.count * 4), col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const s = n.getY(i) > 0.7 ? snow * smooth(-0.1, 0.35, fbm(p.getX(i) * 0.8, p.getZ(i) * 0.8, 3)) : 0;
    splat.set([0, 0, 1 - s, s], i * 4);
    const v = 0.92 + fbm(p.getX(i), p.getY(i) * 2 + p.getZ(i), 3) * 0.4;
    col.set([v, v * 0.96, v * 0.92], i * 3);
  }
  g.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, terrainMaterial());
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* ================================================================================================ ASCENT (scene 8) */
export function ascent(): Stage {
  const group = new THREE.Group();
  const pathX = (z: number) => Math.sin(z * 0.11) * 1.7;
  const base = (z: number) => (24 - z) * 0.36 + smooth(-6.3, -7.3, z) * 3.1;
  const H = (x: number, z: number) => {
    const d = Math.abs(x - pathX(z));
    const side = -Math.pow(Math.max(0, d - 3.2), 1.22) * 1.15;
    const rough = (ridged(x * 0.09, z * 0.09) - 0.35) * 7 * smooth(2.0, 9, d) + fbm(x * 0.5, z * 0.5) * 0.35 * smooth(0.6, 2, d);
    const zc = clamp(z, -46, 40);
    const y = base(zc) + side + rough - smooth(-40, -75, z) * 30;
    const floor = -36 + fbm(x * 0.02, z * 0.02) * 9 + ridged(x * 0.009, z * 0.009) * 45 * smooth(110, 240, Math.hypot(x, z));
    return Math.max(y, floor);
  };
  group.add(
    makeTerrain({
      width: 130, depth: 130, segX: 300, segZ: 300, height: H,
      weights: (x, y, z, s) => {
        const d = Math.abs(x - pathX(z));
        const snow = smooth(9, 17, y + fbm(x * 0.2, z * 0.2) * 9) * (1 - smooth(0.3, 0.55, s));
        const path = smooth(1.6, 0.5, d);
        const grass = smooth(3, -4, y) * (1 - smooth(0.2, 0.4, s));
        const rock = Math.max(0, 1 - path - grass - snow);
        return [grass, path * (1 - snow * 0.6), rock + s * 0.3, snow];
      },
    }),
  );
  const far = makeTerrain({
    width: 700, depth: 700, segX: 200, segZ: 200,
    height: (x, z) => (Math.abs(x) < 62 && Math.abs(z) < 62 ? -46 : -36 + fbm(x * 0.02, z * 0.02) * 9 + ridged(x * 0.009, z * 0.009) * 45 * smooth(110, 240, Math.hypot(x, z))),
    weights: (x, y, z, s) => autoWeights(x, y, z, s, 8),
  });
  group.add(far);
  const peak = makeDamavand(105, 96);
  peak.position.set(-22, -8, -168);
  group.add(freezeStatic(peak));
  const r = rng(61);
  const list = (n: number, min: number, max: number, sMin: number, sMax: number) =>
    Array.from({ length: n }, () => {
      const z = -40 + r() * 68, side = r() > 0.5 ? 1 : -1;
      const x = pathX(z) + side * (min + r() * (max - min));
      // never large next to the path: that is where he walks and where the camera travels
      const size = Math.min(sMin + r() * r() * (sMax - sMin), Math.max(0.12, (Math.abs(x - pathX(z)) - (side > 0 ? 3.4 : 1.6)) * 0.8));
      return [x, H(x, z), z, size, r() * 6] as [number, number, number, number, number];
    });
  group.add(rocks('boulder2', list(120, 1.9, 9, 0.5, 4)), rocks('rockset', list(220, 1.0, 4, 0.12, 0.8)));
  group.add(makeGrass({ count: 2600, x: [-9, 9], z: [6, 30], heightAt: H, keep: (x, z) => Math.abs(x - pathX(z)) > 0.8, color: '#8a8a48', dry: '#c2a766', size: 0.3 }));
  const clouds = cloudBank(46, 3, [-130, 130], [-22, -6], [-130, 100], 30, 0.34);
  group.add(clouds);
  const snow = makeMotes(500, V(26, 14, 26), 0.07, '#ffffff', V(-3.6, -0.5, 1.2), 0.8);
  group.add(snow);

  const arash = actor(arashSpec, group);

  const G = groundOf(group);
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind, p, scene } = ctx;
      const dur = scene.duration;
      const t1 = at(ctx, 'S08_02'), t2 = at(ctx, 'S08_03');
      const climbStart = t1 + 6.2, grab = climbStart + 2.7, climbEnd = grab + 3.46;
      const speed = arash.pace() * 0.97, zBase = -5.7, zTop = -7.75;
      // the pull-up clip really travels 2.16 m forward and rises 0.36 m
      const RISE = 0.36;
      const yBase = G(pathX(zBase), zBase), yTop = G(pathX(zTop), zTop);
      const face = (y: number) => {
        let q = zBase;
        while (q > zTop && G(pathX(q), q) < y) q -= 0.03;
        return q;
      };
      const first = speed * (climbStart - 0.8);
      const ap = V();
      let z: number;
      if (local < climbStart) {
        const run = travel(local, first, speed, 0.8);
        z = zBase + first - run.s;
        const x = pathX(z), dx = pathX(z - 0.5) - x;
        arash.place(x, G(x, z), z, Math.PI + Math.atan2(-dx, 0.5));
        arash.gait(run.s * 1.05, run.v, time);
        arash.bend(0.2);
        ap.copy(arash.root.position);
      } else if (local < grab) {
        const u = (local - climbStart) / (grab - climbStart);
        const y = lerp(yBase, yTop - RISE, smooth(0.04, 1, u));
        z = lerp(zBase, face(y + 1.0) + 0.4, smooth(0, 0.25, u));
        arash.place(pathX(z), y, z, Math.PI);
        arash.pose('climb', (local - climbStart) * 1.05);
        ap.copy(arash.root.position);
      } else if (local < climbEnd) {
        const from = face(yTop - RISE + 1.0) + 0.4;
        z = from;
        arash.place(pathX(z), yTop - RISE, z, Math.PI);
        arash.pose('climbUp', local - grab);
        arash.rootMotion();
        ap.copy(arash.root.position);
      } else {
        const run = travel(local - climbEnd, speed * (dur - climbEnd + 2), speed, 0.9);
        z = zTop - run.s;
        const x = pathX(z), dx = pathX(z - 0.5) - x;
        arash.place(x, G(x, z), z, Math.PI + Math.atan2(-dx, 0.5));
        arash.gait(run.s * 1.05, run.v, time);
        arash.bend(0.2);
        ap.copy(arash.root.position);
      }
      arash.expression('resolve', time);
      if (local < climbStart || local > climbEnd) arash.lookAt(local > t2 + 4 && local < t2 + 9 ? V(40, ap.y + 2, z - 30) : V(pathX(z - 6), ap.y + 3.2, z - 6), 0.6, 0.8);
      const strong = wind.clone().multiplyScalar(0.6 + p * 1.4);
      arash.update(time, strong);
      arash.holdBow('back');

      const rel = (px: number, py: number, pz: number) => ap.clone().add(V(px, py, pz));
      const view = shots(ctx, [
        [0, (u) => ({ p: rel(9 - u * 2.5, 2.6, 7.5), t: rel(-0.5, 2.0, -3), fov: 44 })],
        [t1 - 1.4, (u) => ({ p: rel(3.9 - u * 0.6, 1.5, -1.6 + u), t: rel(0, 1.15, -0.2), fov: 40, dof: 4 })],
        [t1 + 2.6, () => ({ p: rel(1.25, 0.55, -1.35), t: rel(0, 0.28, 0), fov: 36, dof: 1.9 })],
        [climbStart - 0.2, (u) => ({ p: rel(2.5 - u, 1.55, 1.6), t: rel(0, 1.45, -0.3), fov: 36, dof: 2.9 })],
        [climbEnd, portrait(arash, 0.55, 1.5, -0.05, 30, 0.3)],
        [Math.max(t2 + 2, climbEnd + 3.8), (u) => ({ p: rel(6 + u * 15, 3 + u * 11, 5 + u * 19), t: rel(0, 1.2, -2 - u * 6), fov: 46 + u * 6 })],
      ]);
      return { view, look: look({ sky: ['day', 'day', 0], sunAz: 0.55, sunEl: 0.55, sunColor: '#ffeac8', sun: 2.9, fill: 0.45, env: 0.7, fog: 0.0042, tint: '#f4f6fa' }) };
    },
  };
}

/* ================================================================================================ SUMMIT (scenes 9-12 and 15) */
export function summit(): Stage {
  const group = new THREE.Group();
  const ramp = (x: number, z: number) => smooth(5.5, 2.2, Math.abs(x + Math.sin(z * 0.2) * 1.2)) * smooth(-3, -9, z);
  const H = (x: number, z: number) => {
    const d = Math.hypot(x, z);
    const rp = ramp(x, z);
    const fall = Math.pow(Math.max(0, d - 8.5), 1.18) * (1 - rp * 0.66);
    const rough = (ridged(x * 0.1, z * 0.1) - 0.3) * 6 * smooth(8, 18, d) * (1 - rp);
    return Math.max(-70, -fall * 1.05 + rough + fbm(x * 0.6, z * 0.6) * 0.16 * smooth(2, 4, d));
  };
  group.add(
    makeTerrain({
      width: 120, depth: 120, segX: 300, segZ: 300, height: H,
      weights: (x, y, z, s) => {
        const snow = smooth(-0.05, 0.3, fbm(x * 0.14, z * 0.14, 4) + (y < -3 ? 0.08 : -0.06)) * (1 - smooth(0.3, 0.55, s));
        return [0, (1 - snow) * 0.25 * (1 - s), 1 - snow, snow];
      },
    }),
  );
  const landH = (x: number, z: number) => {
    const river = Math.abs(x - 40 - Math.sin(z * 0.012) * 60);
    const y = fbm(x * 0.008, z * 0.008) * 16 + ridged(x * 0.0045, z * 0.0045) * 95 * smooth(160, 420, Math.hypot(x, z - 150) + Math.abs(x) * 0.4);
    return -92 + y * smooth(6, 40, river) - (1 - smooth(5, 14, river)) * 4;
  };
  group.add(makeTerrain({ width: 1500, depth: 1500, segX: 300, segZ: 300, height: (x, z) => (Math.abs(x) < 55 && Math.abs(z) < 55 ? -100 : landH(x, z)), weights: (x, y, z, s) => autoWeights(x, y, z, s, -36) }));
  const water = makeWater(new THREE.PlaneGeometry(1500, 1500), '#1f5a78', false);
  water.position.y = -94.2;
  group.add(water);
  group.add(cloudBank(90, 9, [-330, 330], [-48, -30], [-260, 380], 52, 0.3));
  group.add(cloudBank(8, 12, [-160, 160], [8, 30], [130, 300], 40, 0.2));

  const hero = crag(2.15, 2.75, 1.3, 2, 0);
  hero.position.y = 0.25;
  group.add(hero);
  const TOP = 0.9;
  for (const [x, z, s] of [[-5.6, 3.2, 1.6], [5.9, 2.4, 2.1], [6.4, -3.6, 1.3], [-6.6, -2.8, 2.4], [2.8, 7.2, 1.1], [-3.2, 7.4, 0.8]]) {
    const c = crag(s * 0.45, s * 0.8, s, x + 7, 0.8);
    c.position.set(x, H(x, z) + s * 0.3, z);
    group.add(c);
  }
  const r = rng(77);
  group.add(rocks('rockset', Array.from({ length: 240 }, () => {
    const a = r() * 6.28, d = 3 + r() * r() * 12;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    const path = (d > 2.6 && d < 5.4) || (Math.abs(x) < 3 && z < 0); // keep the way clear for people
    return [x, H(x, z), z, 0.06 + r() * r() * (path ? 0.12 : 0.8), r() * 6] as [number, number, number, number, number];
  })));
  const flakes = makeMotes(420, V(28, 12, 28), 0.055, '#ffffff', V(-2.8, -0.35, 1.5), 0.85);
  group.add(flakes);

  const banner = makeBanner('iran', 3.4, 2);
  banner.group.position.set(-4.4, H(-4.4, -5) - 0.2, -5);
  group.add(banner.group);

  // sun shafts for the prayer
  const shafts = new THREE.Group();
  const sm = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; void main(){ float edge = pow(abs(dot(normalize(vN), normalize(vV))), 3.0); float a = edge * smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.6, vUv.y); gl_FragColor = vec4(vec3(1.0, 0.82, 0.5) * a * 0.075, a); }`,
  });
  for (let i = 0; i < 6; i++) {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.15 + (i % 3) * 0.2, 0.8 + (i % 3) * 0.5, 40, 16, 1, true), sm);
    c.position.set(8 + i * 1.3 - 3, 17, 10 + (i % 2) * 3);
    c.rotation.set(0.42, 0, -0.45);
    shafts.add(c);
  }
  group.add(shafts);

  const arash = actor(arashSpec, group);
  const held = makeArrow();
  const flying = makeArrow();
  const restBow = makeBow();
  restBow.group.position.set(1.15, TOP + 0.04, 0.35);
  restBow.group.rotation.set(0, 0.5, Y);
  const restQuiver = makeQuiver();
  restQuiver.position.set(-1.2, TOP + 0.08, -0.45);
  restQuiver.rotation.set(Y, 0, 0.7);
  group.add(held, flying, restBow.group, restQuiver);

  const kinds = ['elder', 'mother', 'child', 'elder', 'mother', 'man', 'youth', 'mother', 'girl', 'man'] as const;
  const mourners = kinds.map((k, i) => actor(villagerSpec(k, i + 60), group));
  const soldiers = [0, 1].map((i) => actor({ ...soldierSpec('iran', i + 70), spear: false }, group));
  /** arrow trajectory after the release (continuous, eastward = +Z) */
  const path = new THREE.CatmullRomCurve3([V(0, 2.42, 0.75), V(0.02, 2.9, 8), V(0.1, 5.6, 36), V(0.3, 10.5, 110), V(0.2, 13, 230), V(0, 12, 420)]);
  const length = path.getLength();

  const G = groundOf(group);
  hero.updateMatrixWorld(true);
  const ray = new THREE.Raycaster();
  /** distance from the centre to the side of the great stone in a given direction */
  const rim = (a: number) => {
    ray.set(V(Math.sin(a) * 7, 0.2, Math.cos(a) * 7), V(-Math.sin(a), 0, -Math.cos(a)));
    const h = ray.intersectObject(hero)[0];
    return h ? 7 - h.distance : 2.9;
  };
  const stoneTop = (x: number, z: number) => {
    ray.set(V(x, 4, z), V(0, -1, 0));
    return ray.intersectObject(hero)[0]?.point.y ?? TOP;
  };
  const cells = new Map<string, number>();
  arash.ground = (x, z) => {
    const k = `${Math.round(x * 12)},${Math.round(z * 12)}`;
    if (!cells.has(k)) cells.set(k, stoneTop(Math.round(x * 12) / 12, Math.round(z * 12) / 12));
    return cells.get(k)!;
  };
  // where each person ends up around the stone (degrees from the front, + = right), and the way there
  const seats = [78, -72, 48, 108, -103, 136, -132, 163, -48, -160].map((deg, i) => {
    const a = THREE.MathUtils.degToRad(deg);
    const d = rim(a) + 0.62;
    const end: [number, number] = [Math.sin(a) * d, Math.cos(a) * d];
    const s0 = Math.sign(deg);
    // begin on the flat plateau behind the stone (not down the cliff edge), then walk around it
    const pts: [number, number][] = [[s0 * (0.5 + (i % 3) * 0.5), -8.15 - (i % 5) * 0.34], [s0 * 1.6, -6.9]];
    // go around the stone, never through it
    for (let q = 165; q > Math.abs(deg) + 14; q -= 28) {
      const b = THREE.MathUtils.degToRad(q * s0), e = rim(b) + 1.35;
      pts.push([Math.sin(b) * e, Math.cos(b) * e]);
    }
    pts.push(end);
    return { route: new Route(pts), face: Math.atan2(-end[0], -end[1]) };
  });
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind, scene, p } = ctx;
      const sid = scene.id;
      const blow = wind.clone().multiplyScalar(sid === 15 ? 0.45 : sid === 10 ? 0.9 : 1.55);
      banner.wave(time, sid === 15 ? 0.1 : 0.3);
      shafts.visible = sid === 10;
      held.visible = false;
      flying.visible = false;
      const fallen = sid === 15;
      restBow.group.visible = restQuiver.visible = fallen;
      if (arash.quiver) arash.quiver.visible = !fallen;
      mourners.forEach((m) => (m.visible = fallen));
      soldiers.forEach((m) => (m.visible = fallen));
      arash.visible = true;
      arash.place(0, arash.ground!(0, 0), 0, 0);
      arash.motion.life = 1;
      arash.motion.snap = false;
      arash.grip.r = 0;
      let view: View;
      let lk = look({ sky: ['day', 'day', 0], sunAz: 0.75, sunEl: 0.5, sunColor: '#ffe8c2', sun: 3.0, fill: 0.45, env: 0.7, fog: 0.0019, tint: '#eef2fa' });

      if (sid === 9) {
        const b = at(ctx, 'S09_01b'), c = at(ctx, 'S09_02');
        arash.pose('idle', time * 0.7);
        arash.expression('resolve', time);
        arash.lookAt(V(Math.sin(time * 0.2) * 3, 2.6, 20), 0.55);
        const show = ease((local - 2) / 2.2);
        arash.reach('r', arash.local(-0.2, -0.02, 0.33), show * 0.9);
        arash.grip.r = 0.75;
        arash.update(time, blow);
        arash.holdBow('hand');
        arash.holdArrow(held, show > 0.25 ? 'pinch' : 'lowered');
        view = shots(ctx, [
          [0, move(V(4.2, 1.35, 6.8), V(1.7, 1.75, 4.1), V(0, 2.05, 0), V(0, 2.1, 0), 38)],
          [b - 3.4, (u) => {
            const hl = arash.boneWorld('hand_l', V());
            return { p: hl.clone().add(V(1.0 - u * 0.35, 0.18, 1.15)), t: hl.clone().add(V(-0.08, 0.12, 0)), fov: 34, dof: 1.5 };
          }],
          [b + 0.4, portrait(arash, -0.5, 1.45, -0.04, 28, 0.35)],
          [c, move(V(-4.6, 2.3, -0.5), V(-3.7, 2.0, 2.5), V(0, 2.05, 0.6), V(0, 2.1, 0), 40)],
          [c + 5.4, move(V(1.0, 1.2, 3.8), V(0.6, 1.1, 3.3), V(0, 2.3, 0), V(0, 2.55, 0), 40, 36)],
        ]);
      } else if (sid === 10) {
        const b = at(ctx, 'S10_02'), c = at(ctx, 'S10_03');
        // stands, looks, goes down on his knees, then lifts his open hands
        const down = 1.6, settled = down + 2.9;
        if (local < down) arash.pose('idle', time * 0.7);
        else arash.pose('kneel', local - down, 'pray', time * 0.6, ease((local - settled + 0.4) / 1.6));
        arash.expression(local > b && local < c ? 'closed' : 'resolve', time);
        const lift = ease((local - settled) / 2.6);
        const sway = Math.sin(time * 0.8) * 0.012;
        arash.reach('r', arash.local(-0.19, 0.1 + sway, 0.3), lift * 0.95);
        arash.reach('l', arash.local(0.19, 0.1 + sway, 0.3), lift * 0.95);
        arash.lookAt(local > b - 2 && local < c + 2 ? V(1, 9, 8) : V(3, 0.5, 30), 0.5, 0.6);
        arash.update(time, blow);
        arash.holdBow('back');
        const face = () => arash.faceWorld(V());
        view = shots(ctx, [
          [0, move(V(-4.4, 2.7, 5.4), V(-1.8, 2.1, 4.4), V(0, 1.75, 0), V(0, 1.75, 0), 40)],
          [b - 0.4, portrait(arash, 0.5, 2.15, 0.02, 30, 0.3)],
          [b + (c - b) * 0.55, (u) => ({ p: V(3.8 - u * 0.6, 1.25, 1.9), t: face().add(V(0, -0.3, 0)), fov: 34, dof: 4 })],
          [c - 0.3, move(V(-1.7, 2.9, -3.2), V(1.6, 4.3, -5.4), V(0.2, 1.8, 3), V(4, -16, 80), 46, 52)],
        ]);
        lk = look({ sky: ['gold', 'gold', 0], sunAz: 0.9, sunEl: 0.46, sunColor: '#ffd89a', sun: 3.2, fill: 0.55, env: 0.72, fog: 0.0018, tint: '#fff2de', warm: 0.05 });
      } else if (sid === 11) {
        const b = at(ctx, 'S11_02'), c = at(ctx, 'S11_03a'), d = at(ctx, 'S11_03b');
        const start = b - 0.6;
        const ready = ease((local - (start - 2.4)) / 2.2);
        const pull = clamp((local - start) / 8.5, 0, 1);
        // a long draw: quick at first, slower as the bow fights back
        if (local < start) arash.pose('idle', time * 0.7, 'bowPull', 0, ready);
        else if (pull < 1) arash.pose('bowPull', (1 - Math.pow(1 - pull, 1.45)) * 2.49);
        else arash.pose('bowHold', 0);
        arash.expression('resolve', time);
        arash.grip.r = 0.8;
        const effort = smooth(start + 3, d, local);
        arash.motion.life = 1 - ready * 0.35;
        arash.update(time, blow);
        const tremble = effort * 0.0022;
        // bow and arrow travel from "carried" to "nocked" instead of switching
        arash.holdBow('hand');
        const bg = arash.bow!.group;
        const bowFrom = { p: bg.position.clone(), q: bg.quaternion.clone() };
        arash.holdArrow(flying, 'lowered');
        const arrowFrom = { p: flying.position.clone(), q: flying.quaternion.clone() };
        const res = arash.drawBow(time, Math.sin(time * 37) * tremble);
        const nock = res.nock, dir = res.dir;
        arash.seatArrow(flying, nock, dir);
        if (ready < 1) {
          Actor.ease(bg, bowFrom, ready);
          Actor.ease(flying, arrowFrom, ready);
        }
        flying.visible = true;
        const side = V(dir.z, 0, -dir.x).normalize();
        const face = () => arash.faceWorld(V());
        view = shots(ctx, [
          [0, move(V(3.9, 1.9, 2.8), V(3.3, 2.2, 1.9), V(0, 2.0, 0.2), V(0, 2.1, 0.3), 40)],
          [b + 2.6, (u) => ({ p: nock.clone().addScaledVector(side, -0.95 + u * 0.1).addScaledVector(dir, 0.28 + u * 0.25).add(V(0, 0.1, 0)), t: nock.clone().addScaledVector(dir, 0.14), fov: 34, dof: 0.95 })],
          [c - 1.2, (u) => ({ p: face().addScaledVector(dir, 1.05 - u * 0.2).addScaledVector(side, 0.42).add(V(0, 0.02, 0)), t: face(), fov: 22, dof: 1.12 })],
          [c + 3.6, (u) => ({ p: nock.clone().addScaledVector(dir, 1.55 + u * 0.2).addScaledVector(side, 0.55).add(V(0, 0.16, 0)), t: nock.clone().addScaledVector(dir, 0.5), fov: 32, dof: 1.2 })],
          [d - 2.2, (u) => ({ p: V(3.1, 1.15 + u * 0.3, 2.6), t: V(0, 2.15, 0.2), fov: 40 })],
          [d + 0.8, move(V(-2.0, 3.1, -3.0), V(-3.4, 4.4, -5.2), V(0, 2.3, 5), V(0, 0.4, 45), 46, 52)],
        ]);
        lk = look({ sky: ['noon', 'noon', 0], sunAz: 0.6, sunEl: 0.55, sunColor: '#ffefd0', sun: 3.2, fill: 0.45, env: 0.68, fog: 0.0016, tint: '#e6eefa', sat: 1.08 });
      } else if (sid === 12) {
        const release = at(ctx, 'S12_01') - 0.15;
        const b = at(ctx, 'S12_02'), c = at(ctx, 'S12_03');
        const since = local - release;
        const rest = ease((since - 2.2) / 2.0);
        const fall = since - 11.4;
        arash.motion.snap = since >= 0 && since < 0.7;
        if (since < 0) arash.pose('bowHold', 0);
        else if (fall < 0) arash.pose('bowRelease', since * 0.55, 'idle', time * 0.6, rest);
        else arash.pose('kneel', fall * 0.8);
        arash.expression(since > 7 ? 'worry' : 'resolve', time);
        // his strength leaves him: shoulders sink, the head follows
        const tired = ease((since - 4.5) / 5);
        if (fall < 0) arash.bend(tired * 0.2);
        arash.nodHead(tired * 0.1);
        arash.update(time, blow);
        const released = since >= 0;
        const vib = released && since < 2.2 ? Math.exp(-since * 2.6) * Math.sin(since * 46) * 0.085 : 0;
        const res = arash.drawBow(time, vib, released);
        if (rest > 0) {
          const bg = arash.bow!.group;
          const from = { p: bg.position.clone(), q: bg.quaternion.clone() };
          arash.holdBow('hand');
          Actor.ease(bg, from, rest);
        }
        flying.visible = true;
        let ap = V(), tg = V(0, 0, 1);
        if (!released) {
          ap.copy(res.nock);
          tg.copy(res.dir);
          arash.seatArrow(flying, ap, tg);
        } else {
          // slow motion first, then the arrow accelerates away
          const s = since < 3 ? since * 1.25 + since * since * 0.12 : 4.83 + (since - 3) * 2 + Math.pow(since - 3, 2) * 0.72;
          const u = clamp(s / length, 0, 0.999);
          path.getPointAt(u, ap);
          path.getTangentAt(u, tg);
        }
        if (released) {
          flying.position.copy(ap);
          flying.quaternion.setFromUnitVectors(V(0, 0, 1), tg);
          flying.rotateZ(since * 4);
          flying.scale.setScalar(1 + smooth(3, 9, since) * 0.6);
        }
        const mid = () => ap.clone().addScaledVector(tg, 0.5);
        view = shots(ctx, [
          [0, (u) => ({ p: V(-1.35 + u * 0.1, 2.42, 1.0), t: V(0, 2.3, 0.3), fov: 34, dof: 1.5 })],
          [release, (u) => ({ p: V(-2.1 - u * 0.5, 2.45, 0.8 + u * 1.2), t: V(0, 2.35, 0.55 + u * 1.3).lerp(mid(), u), fov: 40, dof: 2.3 })],
          [release + 3.4, () => ({ p: ap.clone().add(V(-1.8, 0.45, -1.4)), t: ap.clone().addScaledVector(tg, 1.6), fov: 42, dof: 2.4 })],
          [b - 0.2, portrait(arash, 0.5, 1.75, 0.06, 30, 0.3)],
          [b + (c - b) * 0.55, move(V(2.6, 1.3, 4.4), V(3.8, 2.0, 5.8), V(0, 1.9, 0), V(0, 2.2, 3), 40)],
          [c - 0.4, (u) => ({ p: ap.clone().add(V(-2.2 - u * 3.5, 0.5 + u * 2.6, -2.6 - u * 5)), t: ap.clone().addScaledVector(tg, 4 + u * 6), fov: 44 + u * 8 })],
        ]);
        lk = look({ sky: ['noon', 'noon', 0], sunAz: 0.6, sunEl: 0.55, sunColor: '#ffefd0', sun: 3.2, fill: 0.45, env: 0.68, fog: 0.0016, tint: '#e6eefa', sat: 1.08 });
      } else {
        const b = at(ctx, 'S15_02a'), c = at(ctx, 'S15_02b'), d = at(ctx, 'S15_03');
        restBow.set(0);
        // he lies on the stone as if asleep: completely still, only the cloak moves in the wind
        arash.recline(0.1, stoneTop(0.1, 0) - 0.01, 0, -Math.PI * 0.42);
        arash.holdBow('hidden');
        arash.expression('closed', time);
        arash.update(time, blow);
        const centre = V(0.2, TOP + 0.2, 0);
        mourners.forEach((m, i) => {
          const { route, face } = seats[i];
          const child = !!m.spec.child, old = !!m.spec.staff;
          const pace = 1.02 + (i % 3) * 0.07;
          const since = stroll(m, route, local - (i % 5) * 0.55, pace, face, G, time, old ? 'walkSlow' : undefined);
          const kneels = !old && !child && i % 3 !== 2;
          if (kneels && since > 1.1) {
            // goes down on one knee in a single continuous movement; some then fold their hands
            const t = since - 1.1;
            if (m.spec.female) m.pose('kneel', t * 0.85, 'pray', time * 0.5 + m.phase, ease((t - 3.6) / 1.8));
            else m.pose('kneel', t * 0.85);
          }
          const grief = ease((since + 0.5) / 2.5);
          m.lookAt(since < -2 ? V(0, 1.4, 0) : centre, 0.35 + grief * 0.35, 0.8);
          if (grief > 0) {
            m.bend(0.1 * grief);
            m.nodHead(0.14 * grief);
          }
          m.expression(grief > 0.9 && i % 3 === 0 ? 'closed' : 'worry', time);
          m.update(time, blow);
        });
        soldiers.forEach((m, i) => {
          const a = THREE.MathUtils.degToRad(i ? 118 : -118), d = rim(a) + 1.7;
          const x = Math.sin(a) * d, z = Math.cos(a) * d;
          m.shieldMode = 'hip';
          m.place(x, G(x, z), z, Math.atan2(-x, -z));
          m.pose('idle', time * 0.6 + m.phase);
          const bow = ease((local - 12 - i) / 3);
          m.bend(0.12 * bow);
          m.nodHead(0.22 * bow);
          m.expression('calm', time);
          m.update(time, blow);
        });
        view = shots(ctx, [
          // open from a high three-quarter aerial of the whole plateau so the mourners' ascent up the slope always reads against visible ground (a low slope-side angle made them look like they floated)
          [0, move(V(10.5, 12.5, -16), V(6.4, 7.2, -10.5), V(0, 0.2, -3.5), V(0, 0.7, -0.5), 46)],
          [b - 0.6, move(V(5.2, 5.6, 8.5), V(2.0, 2.9, 3.4), V(0, 0.8, 0.3), V(0, 1.0, 0.05), 40, 36)],
          [c - 0.4, portrait(mourners[1], -0.45, 1.55, 0.05, 30, 0.3)],
          [c + 3.0, portrait(mourners[0], 0.4, 1.6, 0.0, 30, 0.3)],
          [d - 0.5, move(V(-3.6, 2.6, 4.8), V(-7.5, 8.5, 9.5), V(0, 1.1, -0.2), V(0, 0.6, -0.5), 42, 46)],
        ]);
        lk = look({ sky: ['dusk', 'dusk', 0], sunAz: 0.95, sunEl: 0.24, sunColor: '#ffab6b', sun: 2.3, fill: 0.55, env: 0.8, fog: 0.0024, tint: '#ffe6da', sat: 0.88, warm: 0.04, exposure: 1.06 });
      }
      void p;
      return { view, look: lk };
    },
  };
}

/* ================================================================================================ THE GREAT FLIGHT (scene 13) */
export function flight(): Stage {
  const group = new THREE.Group();
  const riverX = (z: number) => Math.sin(z * 0.016) * 26 + Math.sin(z * 0.047) * 7;
  const crossing = (z: number, x: number) => Math.abs(z - 455 - Math.sin(x * 0.03) * 14);
  const H = (x: number, z: number) => {
    const ax = Math.abs(x);
    const high = 1 - smooth(90, 150, z), valley = smooth(90, 150, z) * (1 - smooth(235, 285, z)), ridge = smooth(575, 620, z) * (1 - smooth(700, 750, z));
    let y = fbm(x * 0.02, z * 0.02) * 6 + 2.8;
    y += high * (ridged(x * 0.017, z * 0.017) * 62 * smooth(8, 70, ax) + ridged(x * 0.05, z * 0.05) * 8);
    y += valley * ridged(x * 0.014, z * 0.014) * 54 * smooth(24, 85, ax);
    y += ridge * ridged(x * 0.028, z * 0.028) * 22;
    y += ridged(x * 0.012 + 9, z * 0.012) * 58 * smooth(75, 160, ax);
    const rx = Math.abs(x - riverX(z));
    const carve = smooth(2.5, 14, rx) * smooth(7, 22, crossing(z, x));
    return y * carve - (1 - smooth(3, 7, rx)) * 2 - (1 - smooth(8, 14, crossing(z, x))) * 3;
  };
  group.add(
    makeTerrain({
      width: 480, depth: 1080, segX: 300, segZ: 620, cz: 380, height: H,
      weights: (x, y, z, s) => autoWeights(x, y, z, s, 34),
      tint: (x, _y, z) => {
        const fields = smooth(250, 290, z) * (1 - smooth(420, 440, z));
        const cell = Math.abs(Math.floor(x / 17 + noise(z * 0.05, 1)) * 7 + Math.floor(z / 23) * 13) % 5;
        const c = [[1, 1, 1], [1.45, 1.22, 0.7], [0.72, 1.1, 0.66], [1.25, 0.9, 0.66], [1.1, 1.3, 0.8]][cell];
        const dry = smooth(560, 700, z);
        return [lerp(1, c[0], fields) * (1 + dry * 0.3), lerp(1, c[1], fields) * (1 + dry * 0.08), lerp(1, c[2], fields) * (1 - dry * 0.12)];
      },
    }),
  );
  const water = makeWater(new THREE.PlaneGeometry(480, 1080), '#1c5a70', false);
  water.position.set(0, -0.85, 380);
  group.add(water);
  const r = rng(123);
  const kinds: TreeGeo[] = [smallTreeGeo(21), smallTreeGeo(33), cypress()];
  const lists: [number, number, number, number][][] = [[], [], []];
  const add = (x: number, z: number, k: number, s: number) => {
    const y = H(x, z);
    if (y > -0.4 && y < 17) lists[k].push([x, y - 0.3, z, s]);
  };
  for (let i = 0; i < 560; i++) {
    const z = 130 + r() * 560;
    add(riverX(z) + (r() > 0.5 ? 1 : -1) * (7 + r() * 16), z, i % 3, 0.8 + r() * 0.9);
  }
  for (let i = 0; i < 620; i++) add((r() - 0.5) * 130, 485 + r() * 90, i % 3, 0.9 + r() * 1.1);
  for (let i = 0; i < 260; i++) add((r() - 0.5) * 180, -60 + r() * 800, i % 3, 0.8 + r());
  group.add(instanceTrees(kinds[0], '#8aa64c', lists[0]), instanceTrees(kinds[1], '#a7a14a', lists[1]), instanceTrees(kinds[2], '#4d6f40', lists[2]));
  const village = (cx: number, cz: number, seed: number) => {
    for (let i = 0; i < 9; i++) {
      const x = cx + ((i % 3) - 1) * 10 + r() * 3, z = cz + (Math.floor(i / 3) - 1) * 10 + r() * 3;
      const h = house(seed + i, 6 + r() * 2, 5.5, 3.6 + r());
      h.position.set(x, H(x, z), z);
      h.rotation.y = r() * 0.6 - 0.3;
      h.scale.setScalar(1.15);
      group.add(h);
    }
  };
  village(-26, 305, 40);
  village(30, 385, 60);
  group.add(rocks('boulder2', Array.from({ length: 220 }, (_, i) => {
    const z = i % 2 ? 580 + r() * 140 : -40 + r() * 190, x = (r() - 0.5) * 150;
    return [x, H(x, z), z, 2 + r() * 6, r() * 6] as [number, number, number, number, number];
  })));
  const peak = makeDamavand(190, 165);
  peak.position.set(-150, -10, -260);
  group.add(freezeStatic(peak));
  group.add(cloudBank(34, 15, [-140, 140], [68, 92], [-20, 760], 24, 0.24));
  group.add(cloudBank(14, 16, [-90, -20], [16, 26], [10, 130], 12, 0.2));
  const banner: Banner[] = [];
  const arrow = makeArrow();
  arrow.scale.setScalar(2.4);
  // paler ash wood and a touch of self-light so it reads against dark forest (no glow)
  arrow.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const c = (m.material as THREE.MeshStandardMaterial).clone();
    c.color.lerp(new THREE.Color('#fff0d0'), 0.45);
    c.emissive = c.color.clone().multiplyScalar(0.16);
    c.emissiveMap = c.map;
    c.metalness = Math.min(c.metalness, 0.5);
    m.material = c;
  });
  group.add(arrow);
  const wakeGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 40 }, () => V()));
  const wakeCol = new Float32Array(160);
  for (let i = 0; i < 40; i++) wakeCol.set([1, 1, 1, 0.5 * Math.pow(1 - i / 39, 1.6)], i * 4);
  wakeGeo.setAttribute('color', new THREE.BufferAttribute(wakeCol, 4));
  const wake = new THREE.Line(wakeGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  wake.frustumCulled = false;
  group.add(wake);
  const path = new THREE.CatmullRomCurve3([V(0, 52, -20), V(5, 45, 75), V(-7, 25, 195), V(6, 18, 315), V(-6, 24, 430), V(4, 22, 540), V(-2, 30, 640), V(0, 15, 750)]);
  const length = path.getLength();

  return {
    group,
    frame(ctx) {
      const { local, time, scene, p } = ctx;
      banner.forEach((b) => b.wave(time, 0.2));
      const u = clamp(p * 0.985 + 0.004, 0, 0.999);
      const ap = path.getPointAt(u), tg = path.getTangentAt(u);
      ap.y += Math.sin(local * 0.9) * 0.18;
      arrow.position.copy(ap).addScaledVector(tg, -1.2);
      arrow.quaternion.setFromUnitVectors(V(0, 0, 1), tg);
      arrow.rotateZ(local * 6);
      const wp = wakeGeo.attributes.position;
      for (let i = 0; i < 40; i++) {
        const q = path.getPointAt(clamp(u - (i * 0.55 + 2) / length, 0, 0.999));
        wp.setXYZ(i, q.x, q.y + Math.sin((local - i * 0.02) * 0.9) * 0.18, q.z);
      }
      wp.needsUpdate = true;
      const s2 = at(ctx, 'S13_02'), s3 = at(ctx, 'S13_03');
      // camera = offset from the arrow; offsets are blended, never cut, so the arrow is never lost
      type Off = { o: THREE.Vector3; l: THREE.Vector3; fov: number };
      const rigs: [number, Off][] = [
        [0, { o: V(-3.1, 0.7, -3.3), l: V(0, -0.2, 3.5), fov: 44 }],
        [s2 - 5.5, { o: V(-13, 9, -17), l: V(0, -3, 16), fov: 52 }],
        [s2 + 3.5, { o: V(-33, 4, 3), l: V(0, -3, 7), fov: 46 }],
        [s3 - 4.5, { o: V(-17, 20, -7), l: V(1, -3, 5), fov: 46 }],
        [s3 + 6.5, { o: V(-4.2, 1.9, -7), l: V(0, -0.5, 9), fov: 46 }],
      ];
      let i = 0;
      while (i < rigs.length - 1 && local >= rigs[i + 1][0]) i++;
      const cur = rigs[i][1], prev = rigs[Math.max(0, i - 1)][1];
      const k = i === 0 ? 1 : ease((local - rigs[i][0]) / 4);
      const o = prev.o.clone().lerp(cur.o, k), l = prev.l.clone().lerp(cur.l, k);
      o.x += Math.sin(local * 0.23) * 0.7;
      const view: View = { p: ap.clone().add(o), t: ap.clone().add(l), fov: lerp(prev.fov, cur.fov, k) };
      // stays readable in the wide shots
      const size = clamp(o.length() * 0.18, 2.2, 6), thick = clamp(o.length() / 9, 1, 3.2);
      arrow.scale.set(size * thick, size * thick, size);
      view.p.y = Math.max(view.p.y, H(view.p.x, view.p.z) + 3);
      const noonK = smooth(0.15, 0.85, p);
      void scene;
      return {
        view,
        look: look({ sky: ['dawn', 'noon', noonK], sunAz: lerp(0.15, 1.25, p), sunEl: lerp(0.22, 1.2, p), sunColor: '#' + new THREE.Color('#ffc890').lerp(new THREE.Color('#fff6e4'), noonK).getHexString(), sun: 3.1, fill: 0.45, env: 0.7, fog: 0.0022, tint: '#f4f4f8', sat: 1.1 }),
      };
    },
  };
}

/* ================================================================================================ JEYHUN AND THE WALNUT (scenes 14 and 16) */
export function jeyhun(): Stage {
  const group = new THREE.Group();
  const bank = (z: number) => Math.sin(z * 0.03) * 3;
  const H = (x: number, z: number) => {
    const rx = x - 26 - bank(z);
    let y = fbm(x * 0.04, z * 0.04) * 1.6 * smooth(6, 20, Math.hypot(x, z));
    y += ridged(x * 0.012, z * 0.012) * 34 * smooth(40, 110, -x - Math.max(0, -z) * 0.2) * smooth(30, 90, Math.hypot(x, z));
    y += ridged(x * 0.014 + 4, z * 0.014) * 30 * smooth(62, 130, x);
    y += ridged(x * 0.01, z * 0.01) * 42 * smooth(120, 230, Math.abs(z));
    y += smooth(9, 0, Math.hypot(x, z)) * 0.5;
    const river = 1 - smooth(10, 15, Math.abs(rx));
    return lerp(y, -2.6, river);
  };
  group.add(
    makeTerrain({
      width: 560, depth: 560, segX: 300, segZ: 300, height: H,
      weights: (x, y, z, s) => {
        const w = autoWeights(x, y, z, s, 30);
        const shore = smooth(18, 13, Math.abs(x - 26 - bank(z)));
        return [w[0] * (1 - shore), w[1] + w[0] * shore, w[2], w[3]];
      },
      tint: (x) => (x > 40 ? [1.25, 1.1, 0.82] : [1, 1, 1]),
    }),
  );
  const water = makeWater(new THREE.PlaneGeometry(40, 560), '#17525a', true);
  water.position.set(26, -0.75, 0);
  group.add(water);

  const walnutGeo = growTree({ seed: 5, trunkH: 5.4, trunkR: 0.95, boughs: 8, reach: 7, rise: 4.8, leaves: 5200, leafSize: 1.55 });
  const walnut = makeTree(walnutGeo, '#8fab4e');
  group.add(walnut);
  walnut.updateMatrixWorld(true);
  // exact point where the arrow meets the bark
  const HY = 3.1;
  const ray = new THREE.Raycaster(V(0.05, HY, -20), V(0, 0, 1));
  const hit = ray.intersectObject(walnut.children[0])[0];
  const hz = hit ? hit.point.z : -0.95;
  const scale = 1.35;
  const endNock = V(0.05, HY + 0.02, hz - 0.95 * scale + 0.11);
  const path = new THREE.CatmullRomCurve3([V(-1.5, 15, -86), V(-0.8, 10.5, -52), V(0, 6, -24), V(0.05, 3.7, -9), endNock]);

  const r = rng(202);
  const lists: [number, number, number, number][][] = [[], [], []];
  for (let i = 0; i < 420; i++) {
    const x = (r() - 0.5) * 240, z = (r() - 0.5) * 260;
    if (Math.abs(x - 26) < 17 || Math.hypot(x, z) < 22 || (Math.abs(x) < 8 && z < 0) || H(x, z) > 18) continue;
    lists[i % 3].push([x, H(x, z) - 0.3, z, 0.8 + r() * 0.9]);
  }
  group.add(instanceTrees(smallTreeGeo(41), '#95ac50', lists[0]), instanceTrees(smallTreeGeo(43), '#b0a24a', lists[1]), instanceTrees(cypress(), '#53743f', lists[2]));
  group.add(makeGrass({ count: 24000, x: [-34, 13], z: [-38, 36], heightAt: H, keep: (x, z) => Math.hypot(x, z) > 1.8, color: '#72903a', dry: '#b9ac58', size: 0.34 }));
  group.add(makeGrass({ count: 2500, x: [12, 15], z: [-60, 60], heightAt: H, color: '#6c8a3c', dry: '#a99c50', size: 0.95, seed: 9 }));
  group.add(makeFlowers(1400, [-26, 10], [-28, 26], H));
  group.add(rocks('boulder2', Array.from({ length: 70 }, () => {
    const z = (r() - 0.5) * 120, x = r() > 0.5 ? 13 + r() * 2.5 : 39 + r() * 3;
    return [x, H(x, z), z, 0.3 + r() * r() * 2.2, r() * 6] as [number, number, number, number, number];
  })));
  const peak = makeDamavand(120, 105);
  peak.position.set(-300, -8, -40);
  group.add(freezeStatic(peak));
  const peak2 = makeDamavand(75, 40);
  peak2.position.set(250, -8, 90);
  group.add(freezeStatic(peak2));
  group.add(cloudBank(18, 41, [-220, 220], [42, 70], [-220, 220], 30, 0.18));
  const petals = makeMotes(200, V(26, 9, 26), 0.09, '#ffe9a8', V(0.45, -0.12, 0.25), 0.75);
  group.add(petals);

  const arrow = makeArrow();
  arrow.scale.setScalar(scale);
  group.add(arrow);
  const stone = prop('boulder', 1.7, -3.7, H(-3.7, -3.4) - 0.15, -3.4, 1);
  group.add(stone);
  const memBow = makeBow();
  memBow.group.position.set(-3.55, H(-3.7, -3.4) + 1.0, -4.3);
  memBow.group.scale.setScalar(1.35);
  memBow.group.rotation.set(0.12, Math.PI / 2 + 0.25, 0.14);
  const memArrow = makeArrow();
  memArrow.position.set(-4.15, H(-3.7, -3.4) + 0.98, -3.5);
  memArrow.rotation.set(0, Y, 0.1);
  group.add(memBow.group, memArrow);

  const people = (['elder', 'mother', 'girl', 'man', 'mother', 'child', 'elder'] as const).map((k, i) => actor(villagerSpec(k, i + 90), group));
  const westS = [0, 1, 2].map((i) => actor({ ...soldierSpec('iran', i + 80), shield: undefined }, group));
  const eastS = [0, 1, 2, 3].map((i) => actor(soldierSpec('turan', i + 80), group));
  const banners = [makeBanner('iran', 4.6, 0), makeBanner('turan', 4.6, 2)];
  banners[0].group.position.set(-13, H(-13, 8), 8);
  banners[1].group.position.set(44, H(44, 6), 6);
  banners.forEach((b) => group.add(b.group));
  const spears = [-0.6, 0.6].map((s, i) => {
    const sp = makeSpear();
    sp.position.set(-9 + s, H(-9, 12) - 0.2, 12 + i);
    group.add(sp);
    return sp;
  });
  void spears;

  const G = groundOf(group);
  return {
    group,
    ground: G,
    frame(ctx) {
      const { local, time, wind, scene, p } = ctx;
      banners.forEach((b) => b.wave(time, 0.15));
      const sid = scene.id;
      const impact = 6.4;
      let u = 1;
      if (sid === 14) u = clamp(local / impact, 0, 1);
      const eased = u;
      const ap = path.getPointAt(eased), tg = path.getTangentAt(Math.min(eased, 0.999));
      arrow.position.copy(ap);
      arrow.quaternion.setFromUnitVectors(V(0, 0, 1), u < 1 ? tg : path.getTangentAt(0.999));
      const since = sid === 14 ? local - impact : 99;
      if (since > 0 && since < 2.5) {
        // the shaft quivers around the buried head
        const q = Math.exp(-since * 2.4) * Math.sin(since * 48) * 0.055;
        const tip = ap.clone().add(V(0, 0, 0.95 * scale).applyQuaternion(arrow.quaternion));
        arrow.rotateX(q);
        arrow.rotateY(q * 0.5);
        arrow.position.copy(tip).sub(V(0, 0, 0.95 * scale).applyQuaternion(arrow.quaternion));
      } else if (u < 1) arrow.rotateZ(local * 9);

      const showPeople = sid === 16;
      people.forEach((m, i) => {
        m.visible = showPeople;
        if (!showPeople) return;
        const x = -5.6 + (i % 4) * 1.15 + (i > 3 ? 0.5 : 0), z = -6.0 - Math.floor(i / 4) * 1.5 + Math.sin(i * 3) * 0.3;
        m.place(x, G(x, z), z, Math.atan2(-3.7 - x, -3.4 - z));
        const k = m.spec;
        if (i === 3 || i === 5) {
          // two people are still arriving
          const run = travel(local - 8, 3.4, m.pace());
          const zz = z - 3.4 + run.s;
          m.place(x, G(x, zz), zz, turnTo(0, Math.atan2(-3.7 - x, -3.4 - zz), ease(run.s / 3.4)));
          m.gait(run.s, run.v, time);
        } else if (k.female && !k.child && i % 2) m.pose('kneel', 99);
        else m.pose(k.female && !k.child ? 'pray' : ['idle', 'subtle', 'listen'][i % 3], time * 0.6 + m.phase);
        m.lookAt(i % 3 === 0 ? V(0, HY, -1) : V(-3.7, 0.9, -3.4), 0.35, 0.45);
        m.expression('calm', time);
        m.update(time, wind);
      });
      westS.forEach((m, i) => {
        const x = -8 - i * 1.6, z = 9 + i * 1.3;
        m.visible = sid === 14;
        m.place(x, G(x, z), z, Y - 0.3);
        m.pose(i === 0 ? 'polearm' : i === 1 ? 'subtle' : 'idle', time * 0.8 + m.phase);
        m.update(time, wind);
      });
      eastS.forEach((m, i) => {
        const x = 43.5 + (i % 2) * 1.5, z = -2 + i * 2.6;
        m.visible = sid === 14;
        m.place(x, G(x, z), z, -Y);
        m.pose('polearm', time + m.phase);
        m.update(time, wind);
      });

      const tip = V(0.05, HY, hz);
      let view: View;
      if (sid === 14) {
        const b = at(ctx, 'S14_02'), c = at(ctx, 'S14_03');
        view = shots(ctx, [
          [0, () => ({ p: ap.clone().add(V(-2.6, 0.55, -3.1)), t: ap.clone().addScaledVector(tg, 2.6), fov: 42 })],
          [impact - 2.0, move(V(-3.4, 3.5, -3.6), V(-3.0, 3.4, -3.3), V(0.05, HY, hz - 1.0), V(0.05, HY, hz - 0.6), 36)],
          [impact + 0.05, move(V(-1.9, 3.35, hz - 0.9), V(-1.25, 3.3, hz - 1.25), V(0.05, HY, hz - 0.45), tip, 34, 30)],
          [b - 0.8, move(V(-4, 3.6, -6), V(-20, 8.5, -25), V(0, 3.4, 0), V(5, 3.6, 3), 40, 50)],
          [c - 0.4, move(V(-24, 17, -34), V(-30, 30, -52), V(10, 3, 4), V(14, 0, 14), 50)],
        ]);
      } else {
        const b = at(ctx, 'S16_02'), c = at(ctx, 'S16_03');
        view = shots(ctx, [
          [0, move(V(-2.6, 3.5, hz - 1.0), V(-1.2, 3.55, hz - 2.6), V(0.05, HY, hz - 0.3), V(0.05, HY, hz - 0.3), 36)],
          [b - 1.4, move(V(-2.2, 1.55, -0.6), V(-1.0, 1.9, -1.6), V(-4.1, 0.95, -4.3), V(-4, 1.1, -4.4), 42)],
          [b + 4.6, move(V(1.5, 2.2, -10.5), V(-3, 3.2, -13), V(-3.4, 1.2, -5), V(-1, 2.6, -2), 42)],
          [c - 1.6, move(V(10, 5, -20), V(34, 34, -46), V(-4, 4, 0), V(-80, 30, -18), 46, 54)],
        ]);
      }
      void p;
      return {
        view,
        look:
          sid === 14
            ? look({ sky: ['noon', 'noon', 0], sunAz: -2.1, sunEl: 0.8, sunColor: '#fff4de', sun: 3.0, fill: 0.55, env: 0.75, fog: 0.0024, tint: '#eef4fc', sat: 1.08 })
            : look({ sky: ['gold', 'gold', 0], sunAz: -2.55, sunEl: 0.3, sunColor: '#ffbe6e', sun: 3.4, fill: 0.6, env: 0.85, fog: 0.0026, tint: '#fff0d8', warm: 0.09 }),
      };
    },
  };
}

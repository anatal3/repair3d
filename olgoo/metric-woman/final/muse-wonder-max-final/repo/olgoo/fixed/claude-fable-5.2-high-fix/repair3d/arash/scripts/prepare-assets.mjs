/**
 * Offline asset pipeline (run once, outputs are committed under src/assets).
 * Sources: Quaternius (CC0), Mesh2Motion (CC0 assets), Poly Haven (CC0).
 * Usage: NODE_PATH=<dir with @gltf-transform, sharp, meshoptimizer> node scripts/prepare-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(path.join(process.env.TOOLS ?? '/tmp/qa', 'x.js'));
const { NodeIO } = require('@gltf-transform/core');
const { ALL_EXTENSIONS } = require('@gltf-transform/extensions');
const F = require('@gltf-transform/functions');
const { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } = require('meshoptimizer');
const sharp = require('sharp');

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const OUT = 'src/assets';
const SRC = '/tmp/src';
const UBC = `${SRC}/ubc/universal-base-characters`;
const QO = `${SRC}/m2m/CC0-packs/Quaternius/Modular Character Outfits - Fantasy[Standard]/Exports/glTF (Godot-Unreal)/Outfits`;
const M2M = `${SRC}/m2mapp/static/assets`;
for (const d of ['models', 'anim', 'tex', 'sky']) fs.mkdirSync(`${OUT}/${d}`, { recursive: true });

async function fetchBuf(url) {
  for (let i = 0; i < 3; i++) {
    const r = await fetch(url, { headers: { 'User-Agent': 'arash-film-asset-pipeline/1.0' } });
    if (r.ok) return Buffer.from(await r.arrayBuffer());
  }
  throw new Error('download failed ' + url);
}
const fetchJson = async (u) => JSON.parse((await fetchBuf(u)).toString());

async function shrinkTextures(doc, baseSize, otherSize) {
  for (const tex of doc.getRoot().listTextures()) {
    const slots = F.listTextureSlots(tex);
    const isBase = slots.some((s) => /baseColor/i.test(s));
    // an outfit's skin texture only covers the hands, and hair needs no more than 512
    const owner = doc.getRoot().listMaterials().find((m) => [m.getBaseColorTexture(), m.getNormalTexture(), m.getMetallicRoughnessTexture()].includes(tex))?.getName() ?? '';
    const cap = /Regular|Hair/.test(owner) ? 512 : /Eye/.test(owner) ? 256 : 4096;
    const size = Math.min(cap, isBase ? baseSize : otherSize);
    const img = tex.getImage();
    if (!img) continue;
    const out = await sharp(Buffer.from(img)).resize(size, size, { fit: 'inside', withoutEnlargement: true }).webp({ quality: isBase ? 82 : 80 }).toBuffer();
    tex.setImage(out).setMimeType('image/webp').setURI('');
  }
  if (doc.getRoot().listTextures().length) {
    const { EXTTextureWebP } = require('@gltf-transform/extensions');
    doc.createExtension(EXTTextureWebP).setRequired(true);
  }
}

async function writeGlb(doc, file) {
  await doc.transform(F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  await io.write(file, doc);
  console.log('wrote', file, (fs.statSync(file).size / 1024).toFixed(0) + 'KB');
}

/** Keep only triangles whose vertices are skinned to head / neck (outfits replace the body). */
function cutToHead(doc) {
  const keep = new Set(['Head', 'head', 'neck_01', 'head_leaf']);
  for (const node of doc.getRoot().listNodes()) {
    const mesh = node.getMesh();
    const skin = node.getSkin();
    if (!mesh || !skin || !/superhero/i.test(node.getName())) continue;
    const joints = skin.listJoints().map((j) => j.getName());
    for (const prim of mesh.listPrimitives()) {
      const J = prim.getAttribute('JOINTS_0');
      const W = prim.getAttribute('WEIGHTS_0');
      const idx = prim.getIndices();
      const ok = new Uint8Array(J.getCount());
      const j = [], w = [];
      for (let v = 0; v < J.getCount(); v++) {
        J.getElement(v, j);
        W.getElement(v, w);
        let s = 0;
        for (let k = 0; k < 4; k++) if (keep.has(joints[j[k]])) s += w[k];
        ok[v] = s > 0.5 ? 1 : 0;
      }
      const out = [];
      for (let t = 0; t < idx.getCount(); t += 3) {
        const a = idx.getScalar(t), b = idx.getScalar(t + 1), c = idx.getScalar(t + 2);
        if (ok[a] && ok[b] && ok[c]) out.push(a, b, c);
      }
      idx.setArray(new Uint32Array(out));
    }
  }
}

async function characters() {
  for (const [out, file, skinTex] of [
    ['head_m', `${UBC}/Superhero_Male_FullBody.gltf`, `${UBC}/T_Superhero_Male_Dark.png`],
    ['head_f', `${UBC}/Superhero_Female_FullBody.gltf`, `${UBC}/T_Superhero_Female_Dark_BaseColor.png`],
  ]) {
    const doc = await io.read(file);
    cutToHead(doc);
    for (const m of doc.getRoot().listMaterials()) {
      m.setOcclusionTexture(null);
      if (/superhero/i.test(m.getName())) m.getBaseColorTexture().setImage(fs.readFileSync(skinTex)).setMimeType('image/png');
    }
    await doc.transform(F.prune(), F.dedup(), F.weld());
    // faces are seen in close-up: keep them sharp, normals included
    await shrinkTextures(doc, 2048, 1024);
    await writeGlb(doc, `${OUT}/models/${out}.glb`);
  }
  for (const [out, name] of [['hair_long', 'Hair_Long'], ['hair_parted', 'Hair_SimpleParted'], ['hair_buns', 'Hair_Buns'], ['hair_buzzed', 'Hair_Buzzed'], ['beard', 'Hair_Beard']]) {
    const doc = await io.read(`${UBC}/${name}.gltf`);
    // keep the strand normal map: it is what makes hair read as hair
    for (const m of doc.getRoot().listMaterials()) m.setOcclusionTexture(null);
    await doc.transform(F.prune(), F.weld());
    await shrinkTextures(doc, 1024, 1024);
    await writeGlb(doc, `${OUT}/models/${out}.glb`);
  }
  for (const [out, name] of [['outfit_ranger', 'Male_Ranger'], ['outfit_peasant_m', 'Male_Peasant'], ['outfit_peasant_f', 'Female_Peasant']]) {
    const doc = await io.read(`${QO}/${name}.gltf`);
    await doc.transform(F.prune(), F.dedup(), F.weld());
    await shrinkTextures(doc, 2048, 1024);
    await writeGlb(doc, `${OUT}/models/${out}.glb`);
  }
}

/** Compact animation format: per bone quantised quaternion keys (and pelvis/hips translation). */
async function packClips(dir, names, outFile, { transBones, transScale }) {
  const clips = {};
  const b64 = (ta) => Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).toString('base64');
  for (const [key, file] of names) {
    const doc = await io.read(`${dir}/${file}.glb`);
    const anim = doc.getRoot().listAnimations()[0];
    let duration = 0;
    const tracks = [];
    for (const ch of anim.listChannels()) {
      let bone = ch.getTargetNode().getName();
      if (/_leaf/.test(bone) || bone === 'root' || bone === 'Armature') continue;
      if (bone === 'head' && transBones.includes('pelvis')) bone = 'Head';
      const p = ch.getTargetPath();
      if (p === 'scale') continue;
      if (p === 'translation' && !transBones.includes(bone)) continue;
      const times = ch.getSampler().getInput().getArray();
      const vals = ch.getSampler().getOutput();
      const n = p === 'rotation' ? 4 : 3;
      duration = Math.max(duration, times[times.length - 1]);
      const keysT = [], keysV = [];
      let last = -1;
      const first = vals.getElement(0, []);
      let constant = true;
      for (let i = 0; i < times.length; i++) {
        const v = vals.getElement(i, []);
        if (v.some((x, k) => Math.abs(x - first[k]) > 0.002)) constant = false;
        if (i === times.length - 1 || times[i] - last >= 0.02) { // keep every source frame (24 fps)
          keysT.push(times[i]);
          keysV.push(...v.slice(0, n));
          last = times[i];
        }
      }
      if (constant) { keysT.length = 1; keysV.length = n; }
      const t16 = Uint16Array.from(keysT, (t) => Math.round(t * 1000));
      const v16 = Int16Array.from(keysV, (x) => Math.round(Math.max(-1, Math.min(1, p === 'rotation' ? x : (x * transScale) / 4)) * 32767));
      tracks.push([bone, p === 'rotation' ? 'q' : 'p', b64(t16), b64(v16)]);
    }
    clips[key] = { d: +duration.toFixed(3), t: tracks };
  }
  fs.writeFileSync(outFile, JSON.stringify(clips));
  console.log('wrote', outFile, (fs.statSync(outFile).size / 1024).toFixed(0) + 'KB');
}

async function animations() {
  const H = [
    ['idle', 'idle-a'], ['subtle', 'idle-subtle'], ['folded', 'idle-foldarms'], ['hurt', 'idle-hurt'], ['listen', 'idle-listening'],
    ['talk', 'idle-talking'], ['sit', 'sit-ground-idle'], ['cry', 'sit-ground-crying'], ['kneel', 'kneel'], ['tiredKneel', 'tired-kneeling'],
    ['pray', 'pray'], ['meditate', 'meditate'], ['bowPull', 'bow-pull'], ['bowHold', 'bow-pull-hold'], ['bowRelease', 'bow-release'],
    ['walk', 'walk'], ['walkHurt', 'walk-injured'], ['climb', 'climb-wall'], ['climbUp', 'ledge-climb-up'], ['help', 'help-one-arm'],
    ['reject', 'reject'], ['confused', 'confused'], ['nod', 'head-nod'], ['salute', 'salute'], ['polearm', 'polearm-idle'],
    ['sleep', 'sleeping'], ['interact', 'interact'], ['layUp', 'laytoidle'], ['tired', 'tired-hunched'], ['walkF', 'walk-female'],
    ['walkSlow', 'walk-relaxed'], ['walkCare', 'walk-cautious'], ['lantern', 'idle-lantern'], ['crouch', 'crouch-idle'],
  ];
  await packClips(`${M2M}/human/animations`, H, `${OUT}/anim/human.json`, { transBones: ['pelvis'], transScale: 0.949 / 0.917 });
  await packClips(`${M2M}/horse/animations`, [['idle', 'idle'], ['eat', 'eating'], ['walk', 'walk']], `${OUT}/anim/horse.json`, { transBones: ['hips'], transScale: 1 });
  const horse = await io.read(`${M2M}/horse/model.glb`);
  await horse.transform(F.prune(), F.weld());
  await shrinkTextures(horse, 512, 256);
  await writeGlb(horse, `${OUT}/models/horse.glb`);
}

async function textures() {
  const want = {
    grass: 'aerial_grass_rock', meadow: 'sparse_grass', dirt: 'dirt', rock: 'rock_face', cliff: 'aerial_rocks_02', snow: 'snow_02',
    brick: 'medieval_wall_02', stonewall: 'sandstone_blocks_08', paving: 'cobblestone_floor_08', planks: 'weathered_brown_planks',
    linen: 'rough_linen', bark: 'bark_brown_02',
  };
  for (const [name, id] of Object.entries(want)) {
    try {
      const f = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      const diff = await fetchBuf(f.Diffuse['1k'].jpg.url);
      await sharp(diff).resize(name === 'linen' ? 512 : 1024).webp({ quality: 74 }).toFile(`${OUT}/tex/${name}.webp`);
      const nor = await fetchBuf(f.nor_gl['1k'].jpg.url);
      await sharp(nor).resize(512).webp({ quality: 78 }).toFile(`${OUT}/tex/${name}_n.webp`);
      console.log('tex', name, id);
    } catch (e) { console.log('TEX FAIL', name, id, e.message); }
  }
  fs.writeFileSync(`${OUT}/tex/waternormals.webp`, await sharp(await fetchBuf('https://raw.githubusercontent.com/mrdoob/three.js/dev/examples/textures/waternormals.jpg')).resize(512).webp({ quality: 85 }).toBuffer());
}

async function skies() {
  const want = {
    dawn: 'qwantani_sunrise_puresky', dust: 'overcast_soil_puresky', day: 'kloofendal_48d_partly_cloudy_puresky',
    noon: 'qwantani_noon_puresky', gold: 'kloppenheim_06_puresky', dusk: 'qwantani_dusk_2_puresky',
  };
  for (const [name, id] of Object.entries(want)) {
    const f = await fetchJson(`https://api.polyhaven.com/files/${id}`);
    const jpg = await fetchBuf(f.tonemapped.url);
    await sharp(jpg, { limitInputPixels: false }).resize(2048, 1024).webp({ quality: 80 }).toFile(`${OUT}/sky/${name}.webp`);
    console.log('sky', name, id);
  }
}

async function props() {
  const want = [
    ['boulder', 'boulder_01', 1600], ['boulder2', 'namaqualand_boulder_02', 1600], ['rockset', 'rock_moss_set_01', 3000],
    ['stump', 'tree_stump_01', 1500], ['pot', 'brass_pot_01', 1400], ['vase', 'ceramic_vase_01', 1200], ['ewer', 'brass_vase_01', 1400],
    ['basket', 'wicker_basket_01', 1800], ['firepit', 'stone_fire_pit', 2500], ['lamp', 'brass_diya_lantern', 1500],
  ];
  for (const [name, id, tris] of want) {
    try {
      const f = await fetchJson(`https://api.polyhaven.com/files/${id}`);
      const g = f.gltf['1k'].gltf;
      const dir = `/tmp/ph/${id}`;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${dir}/m.gltf`, await fetchBuf(g.url));
      for (const [rel, inf] of Object.entries(g.include)) {
        fs.mkdirSync(path.dirname(`${dir}/${rel}`), { recursive: true });
        fs.writeFileSync(`${dir}/${rel}`, await fetchBuf(inf.url));
      }
      const doc = await io.read(`${dir}/m.gltf`);
      let count = 0;
      for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) count += (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3;
      await doc.transform(F.weld(), F.simplify({ simplifier: MeshoptSimplifier, ratio: Math.min(1, tris / count), error: 0.02 }), F.prune(), F.dedup());
      for (const m of doc.getRoot().listMaterials()) m.setOcclusionTexture(null).setMetallicRoughnessTexture(null).setRoughnessFactor(name === 'pot' || name === 'ewer' || name === 'lamp' ? 0.45 : 0.92).setMetallicFactor(name === 'pot' || name === 'ewer' || name === 'lamp' ? 0.7 : 0);
      await doc.transform(F.prune());
      await shrinkTextures(doc, 512, 256);
      await writeGlb(doc, `${OUT}/models/${name}.glb`);
    } catch (e) { console.log('PROP FAIL', name, id, e.message); }
  }
}

async function foliage() {
  const root = path.join(process.env.TOOLS ?? '/tmp/qa', 'node_modules/@dgreenheck/ez-tree');
  const found = [];
  (function walk(d) {
    for (const f of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, f.name);
      if (f.isDirectory()) walk(p);
      else if (/\.(png|jpg|webp)$/i.test(f.name)) found.push(p);
    }
  })(root);
  const oak = found.find((p) => /oak/i.test(p) && /lea/i.test(p)) ?? found.find((p) => /oak/i.test(path.basename(p)));
  console.log('foliage images:', found.map((p) => path.relative(root, p)).join(' '));
  if (oak) await sharp(oak).resize(512, 512, { fit: 'inside' }).webp({ quality: 85, alphaQuality: 90 }).toFile(`${OUT}/tex/leaves.webp`);
}

const steps = { characters, animations, textures, skies, props, foliage };
for (const s of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(steps)) await steps[s]();

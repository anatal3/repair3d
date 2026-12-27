import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer'; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) {
  const doc = await io.read(f); const r = doc.getRoot();
  const meshes = r.listMeshes().map(m => m.getName() + ':' + m.listPrimitives().map(p => p.getAttribute('POSITION')?.getCount()).join('+'));
  const skins = r.listSkins().map(s => s.listJoints().length);
  const anims = r.listAnimations().map(a => a.getName() + '(' + a.listChannels().length + 'ch,' + a.listSamplers()[0]?.getInput()?.getMax([])[0]?.toFixed(2) + 's)');
  const mats = r.listMaterials().map(m => m.getName() + (m.getBaseColorTexture() ? '[tex]' : '') + m.getBaseColorFactor().map(v=>v.toFixed(2)).join(','));
  console.log(f, '\n meshes', meshes.join(' '), '\n skins', skins, '\n anims', anims.join(' '), '\n mats', mats.join(' | '));
  if (process.env.BONES) console.log(' bones', r.listSkins()[0]?.listJoints().map(j => j.getName()).join(' '));
}

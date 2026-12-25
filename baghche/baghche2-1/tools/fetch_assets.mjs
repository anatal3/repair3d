// Downloads CC0 models from Poly Haven (1k glTF) into work/models/<id>/
import fs from 'fs'; import path from 'path';
const ids = process.argv.slice(2);
async function dl(url, dest){ fs.mkdirSync(path.dirname(dest),{recursive:true}); const r = await fetch(url); if(!r.ok) throw new Error(url+' '+r.status); fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer())); }
await Promise.all(ids.map(async id=>{ try{
  const j = await (await fetch('https://api.polyhaven.com/files/'+id)).json();
  const g = j.gltf['1k'].gltf; const dir = 'work/models/'+id;
  await dl(g.url, dir+'/'+id+'.gltf');
  await Promise.all(Object.entries(g.include||{}).map(([p,v])=>dl(v.url, dir+'/'+p)));
  console.log('ok', id, Object.keys(g.include||{}).length);
}catch(e){ console.log('FAIL', id, e.message); } }));

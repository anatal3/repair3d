import fs from 'fs'; import sharp from 'sharp';
const ids = process.argv.slice(2);
await Promise.all(ids.map(async id=>{ try{
  const j = await (await fetch('https://api.polyhaven.com/files/'+id)).json();
  for (const [key, out, q] of [['Diffuse','diff',72],['nor_gl','nor',70]]) {
    const u = j[key]['1k'].jpg.url; const b = Buffer.from(await (await fetch(u)).arrayBuffer());
    await sharp(b).resize(512,512).jpeg({quality:q}).toFile(`src/assets/textures/${id}_${out}.jpg`);
  }
  console.log('ok', id);
}catch(e){ console.log('FAIL', id, e.message); } }));

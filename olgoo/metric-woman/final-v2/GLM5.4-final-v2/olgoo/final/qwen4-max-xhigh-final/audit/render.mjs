import fs from 'node:fs';
import { createCanvas } from '@napi-rs/canvas';
import { fixture } from './fixtures.ts';
import { readPdf, interpret, PT } from './pdf-reader.mjs';
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
for (const target of ['base','final']) {
  const input=await fixture(target,{paper:{w:400,h:500},pieces:['back']});
  const L=await import(target==='base'?'../.audit-source/olgoo/metric-pattern-maker-custom-print-new-v2/metric-pattern-maker-custom-print/src/export/pdf.ts':'../src/export/pdf.ts');
  fs.writeFileSync(`verification/${target}-dots.pdf`,await L.makePdf(input));
}
const pdf=readPdf(fs.readFileSync('verification/base-dots.pdf'));
let chosen=null;
for(const page of pdf.pages){
  if(!page.form)continue;
  const r=interpret(pdf,page),place=r.placements[0];
  const dots=r.primitives.filter(p=>p.source==='form'&&p.op==='S'&&p.rawWidth===1.5&&p.segs.length===1&&Math.hypot(p.segs[0].a.x-p.segs[0].b.x,p.segs[0].a.y-p.segs[0].b.y)<1e-6).map(d=>({x:d.segs[0].a.x-place.x,y:d.segs[0].a.y-place.y,px:d.segs[0].a.x,py:d.segs[0].a.y}));
  const visible=dots.filter(p=>p.px>3&&p.py>3&&p.px<page.width-10&&p.py<page.height-40);
  if(visible.length){chosen={page:page.index,point:visible[0],dots:visible};break;}
}
if(!chosen)throw Error('No visible numbered dot found');
fs.writeFileSync('verification/dots.json',JSON.stringify(chosen,null,2));
async function render(file,pageNumber){
  const task=pdfjs.getDocument({data:new Uint8Array(fs.readFileSync(file)),useSystemFonts:true});
  try {
    const doc=await task.promise,page=await doc.getPage(pageNumber),viewport=page.getViewport({scale:300/72});
    const cc=doc.canvasFactory?.create(Math.ceil(viewport.width),Math.ceil(viewport.height));
    const canvas=cc?.canvas||createCanvas(Math.ceil(viewport.width),Math.ceil(viewport.height)),context=cc?.context||canvas.getContext('2d');
    await page.render({canvasContext:context,viewport,canvasFactory:doc.canvasFactory}).promise;
    return {canvas,version:pdfjs.version,ratio:canvas.width/(page.view[2]-page.view[0])};
  } finally {await task.destroy();}
}
const results=[];
for(const target of ['base','final']){
  const {canvas,version,ratio}=await render(`verification/${target}-dots.pdf`,chosen.page);
  fs.writeFileSync(`verification/${target}-dots.png`,canvas.toBuffer('image/png'));
  const ctx=canvas.getContext('2d'),measures=chosen.dots.map(p=>{
    const x=p.px*PT*ratio,y=p.py*PT*ratio,r=.55*PT*ratio,xx=Math.floor(x-r),yy=Math.floor(y-r),data=ctx.getImageData(xx,yy,Math.ceil(2*r)+1,Math.ceil(2*r)+1);let total=0,ink=0;
    for(let iy=0;iy<data.height;iy++)for(let ix=0;ix<data.width;ix++){if(Math.hypot(xx+ix-x,yy+iy-y)>r)continue;total++;const i=4*(iy*data.width+ix);if(data.data[i+3]>100&&Math.min(data.data[i],data.data[i+1],data.data[i+2])<180)ink++;}
    return {point:p,coverage:ink/total};
  });
  results.push({target,version,page:chosen.page,dots:measures.length,minCoverage:Math.min(...measures.map(m=>m.coverage)),maxCoverage:Math.max(...measures.map(m=>m.coverage)),measures});
}
fs.writeFileSync('verification/dots-node.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results.map(({measures,...r})=>r),null,2));

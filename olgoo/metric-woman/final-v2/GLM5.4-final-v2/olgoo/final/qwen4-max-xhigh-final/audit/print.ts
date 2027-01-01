import fs from 'node:fs';
import assert from 'node:assert/strict';
import { fixture, load, allLayers } from './fixtures';
import { readPdf, independentSizes, interpret, sample, marks, colorKey } from './pdf-reader.mjs';
import { rng } from './geometry';
const L=await load(), random=rng(271828);
const papers:any[]=['A4','A3',{w:148,h:210},{w:210,h:148},{w:215.9,h:279.4},{w:300,h:200},{w:182,h:257},{w:210,h:275},{w:400,h:500},{w:5000,h:148},{w:148,h:5000},{w:5000,h:5000}];
for(let i=0;i<8;i++)papers.push({w:Math.round((148+random()*400)*10)/10,h:Math.round((210+random()*500)*10)/10});
const configs=[{name:'default'},{name:'seam-fit-cb',S:{seam:{on:true},fitArm:true,cbSeam:true}},{name:'waist',S:{cut:'waist'}},{name:'long-name',title:'پیراهن مجلسی آستین‌بلند با یقه گرد و برش عصایی برای مراسم خانوادگی'.repeat(2).slice(0,80),client:'خانم فاطمه حسینی‌نژاد اصفهانی، سفارش ویژه مزون برای آخر ماه آینده'.repeat(2).slice(0,80)}];
const stats={pdfs:0,pages:0,tiles:0,skipped:0,referencePoints:0,lost:0,adjacentPairs:0,maxSizeError:0,maxSquareError:0,maxRulerError:0,maxAssemblyError:0,maxGeometryError:0,minTextSize:Infinity,identity:0,identityCases:0,invalidRejected:0};
function check(input:any,bytes:Uint8Array,mutate=false){
  const pdf=readPdf(bytes);assert.equal(pdf.problems.length,0);assert.equal(pdf.pages.length,L.pdf.pageCount(L.pdf.planTiles(input.scene,input.pieces,input.layers,input.paper),input.paper));
  const plans=L.pdf.planTiles(input.scene,input.pieces,input.layers,input.paper),summary=L.pdf.summaryPages(input.paper);let mutated=false;
  for(let i=0;i<summary;i++){
    const pg=pdf.pages[i],r=interpret(pdf,pg);assert.equal(r.unknown.length,0);
    const sq=r.primitives.filter((p:any)=>p.op==='S'&&p.rect&&p.rawWidth===0.35&&Math.abs(p.box[2]-p.box[0]-100)<1);
    if(i===0){assert.equal(sq.length,1);stats.maxSquareError=Math.max(stats.maxSquareError,Math.abs(sq[0].box[2]-sq[0].box[0]-100),Math.abs(sq[0].box[3]-sq[0].box[1]-100));}else assert.equal(sq.length,0);
    const tape=r.primitives.find((p:any)=>p.op==='f'&&p.fill===colorKey('#FFCB2E'));
    if(tape){const scale=(tape.box[2]-tape.box[0])/180;if(scale<0.999){const ticks=r.primitives.filter((p:any)=>p.op==='S'&&p.rawWidth===0.2&&p.box[1]>=tape.box[1]-0.01&&p.box[3]<=tape.box[3]+0.01&&p.box[2]-p.box[0]<0.01);assert.equal(ticks.length,0,'Scaled summary must not contain a false ruler');}}
    for(const g of r.texts.values())stats.minTextSize=Math.min(stats.minTextSize,(g as any).size);
    for(const p of r.primitives){assert(p.box[0]>=-0.02&&p.box[1]>=-0.02&&p.box[2]<=pg.width+0.02&&p.box[3]<=pg.height+0.02,`Ink outside summary page ${i+1}`);}
  }
  for(const plan of plans){
    const sheets=new Map<string,any>();let first=true;
    const items=input.scene.items.filter((it:any)=>it.piece===plan.piece&&input.layers.has(it.layer));
    const expected:any[]=[];for(const it of items){if(it.t==='path'){expected.push(it.segs);if(it.stroke==='grain')for(const h of L.scene.grainHeads(it,4))expected.push([{k:'L',a:h[0],b:h[1]},{k:'L',a:h[1],b:h[2]}]);}}
    for(const t of plan.tiles){
      if(!t.page){stats.skipped++;continue;}stats.tiles++;
      const pg=pdf.pages[t.page-1];
      if(mutate&&!mutated){const content=pg.content.stream;pg.content.stream=content.replace(/1 0 0 1 ([-\d.]+) ([-\d.]+) cm/,(_m:string,x:string,y:string)=>`1 0 0 1 ${(Number(x)+0.15).toFixed(3)} ${y} cm`);mutated=true;}
      const r=interpret(pdf,pg),d=r.placements[0];assert.equal(r.unknown.length,0);assert(Math.abs(d.sx-1)<1e-7&&Math.abs(d.sy-1)<1e-7&&d.skew<1e-7);
      const ruler=r.primitives.filter((p:any)=>p.source==='page'&&!p.clip&&p.rawWidth===0.25&&p.segs.length===1&&Math.abs(p.segs[0].a.y-p.segs[0].b.y)<1e-6&&Math.abs(p.segs[0].b.x-p.segs[0].a.x)>20);
      assert.equal(ruler.length,1);stats.maxRulerError=Math.max(stats.maxRulerError,Math.abs(ruler[0].segs[0].b.x-ruler[0].segs[0].a.x-50));
      const m=marks(r);sheets.set(`${t.row},${t.col}`,{t,d,m});
      if(first){
        first=false;const strokes=r.primitives.filter((p:any)=>p.source==='form'&&p.op==='S');assert.equal(strokes.length,expected.length);
        for(let j=0;j<expected.length;j++){const a=expected[j],b=strokes[j].segs;assert.equal(a.length,b.length);for(let k=0;k<a.length;k++){const keys=a[k].k==='L'?['a','b']:['a','c1','c2','b'];for(const key of keys)stats.maxGeometryError=Math.max(stats.maxGeometryError,Math.hypot(a[k][key].x-(b[k][key].x-d.x),a[k][key].y-(b[k][key].y-d.y)));}}
        const dots=r.primitives.filter((p:any)=>p.source==='form'&&p.op==='f'&&p.segs.length===5&&Math.abs(p.box[2]-p.box[0]-1.5)<0.003), refs=items.filter((it:any)=>it.t==='dot');assert.equal(dots.length,refs.length);
        for(let j=0;j<refs.length;j++)stats.maxGeometryError=Math.max(stats.maxGeometryError,Math.hypot(refs[j].p.x-((dots[j].box[0]+dots[j].box[2])/2-d.x),refs[j].p.y-((dots[j].box[1]+dots[j].box[3])/2-d.y)));
      }
    }
    for(const t of plan.tiles){if(!t.page)continue;const a=sheets.get(`${t.row},${t.col}`);for(const [dr,dc] of [[0,1],[1,0]]){const b=sheets.get(`${t.row+dr},${t.col+dc}`);if(!b)continue;stats.adjacentPairs++;
      const am=(dc?a.m.filter((p:any)=>Math.abs(p.x-(a.d.clip[2]-7.5))<0.01):a.m.filter((p:any)=>Math.abs(p.y-(a.d.clip[3]-7.5))<0.01)).sort((p:any,q:any)=>dc?p.y-q.y:p.x-q.x);
      const bm=(dc?b.m.filter((p:any)=>Math.abs(p.x-(b.d.clip[0]+7.5))<0.01):b.m.filter((p:any)=>Math.abs(p.y-(b.d.clip[1]+7.5))<0.01)).sort((p:any,q:any)=>dc?p.y-q.y:p.x-q.x);
      assert(am.length>=2&&am.length===bm.length,`Missing shared registration marks ${plan.piece} ${t.row},${t.col} -> ${t.row+dr},${t.col+dc}: ${am.length}/${bm.length}; ${JSON.stringify(a.m)}`);const dx=am[0].x-bm[0].x,dy=am[0].y-bm[0].y;
      for(let i=0;i<am.length;i++){assert(Math.abs(am[i].x-bm[i].x-dx)<0.003&&Math.abs(am[i].y-bm[i].y-dy)<0.003);stats.maxAssemblyError=Math.max(stats.maxAssemblyError,Math.hypot(b.d.x+dx-a.d.x,b.d.y+dy-a.d.y));}
    }}
    const wins=[...sheets.values()].map(s=>[s.d.clip[0]-s.d.x,s.d.clip[1]-s.d.y,s.d.clip[2]-s.d.x,s.d.clip[3]-s.d.y]);
    for(const it of items){const pts=it.t==='path'?sample({segs:it.segs},1):[it.p];const radius=it.t==='path'?0.4:it.t==='dot'?0.8:0;for(const p of pts){stats.referencePoints++;if(!wins.some((w:any)=>p.x-radius>=w[0]-0.002&&p.x+radius<=w[2]+0.002&&p.y-radius>=w[1]-0.002&&p.y+radius<=w[3]+0.002))stats.lost++;}}
  }
  stats.pdfs++;stats.pages+=pdf.pages.length;return pdf;
}
for(const paper of papers){for(const cfg of configs){try{const input=await fixture('final',{...cfg,paper});const bytes=await L.pdf.makePdf(input);const pdf=check(input,bytes);const sizes=await independentSizes(bytes);const [w,h]=typeof paper==='string'?L.pdf.PAPER[paper]:[paper.w,paper.h];for(const s of sizes){stats.maxSizeError=Math.max(stats.maxSizeError,Math.abs(s.width-w),Math.abs(s.height-h));const exact=Math.abs(s.width-w)<0.0001&&Math.abs(s.height-h)<0.0001,rotated=typeof paper==='string'&&Math.abs(s.width-h)<0.0001&&Math.abs(s.height-w)<0.0001;assert(exact||rotated);}if(paper===papers[2]&&cfg===configs[0])fs.writeFileSync('verification/final-a5.pdf',bytes);}catch(e){console.error('FAILED',paper,cfg.name,e);throw e;}}}
for(const paper of ['A4','A3']){const options={paper,M:{bps:36},layers:new Set(['outline','darts','grain','waist'])};const a=await fixture('base',options),b=await fixture('final',options);const old=await load('base');const ab=await old.pdf.makePdf(a),bb=await L.pdf.makePdf(b);stats.identityCases++;if(Buffer.compare(Buffer.from(ab),Buffer.from(bb))===0)stats.identity++;}
for(const paper of [{w:0,h:300},{w:147,h:210},{w:148,h:209},{w:5001,h:300},{w:NaN,h:300},{w:Infinity,h:300},{w:'210',h:'297'}]){const bad=await fixture('final',{paper});await assert.rejects(()=>L.pdf.makePdf(bad));stats.invalidRejected++;}
const empty=await fixture('final',{layers:new Set()});await assert.rejects(()=>L.pdf.makePdf(empty));stats.invalidRejected++;
const input=await fixture('final',{paper:{w:300,h:200}}),bytes=await L.pdf.makePdf(input);assert.throws(()=>check(input,bytes,true),/registration|Assembly|assert/);const mutation='0.15 mm translation rejected';
const CS=globalThis.CompressionStream;globalThis.CompressionStream=undefined as any;const raw=await L.pdf.makePdf(input);globalThis.CompressionStream=CS;const a=readPdf(bytes),b=readPdf(raw);assert.equal(a.pages.length,b.pages.length);for(let i=0;i<a.pages.length;i++){assert.equal(a.pages[i].content.stream,b.pages[i].content.stream);if(a.pages[i].form)assert.equal(a.pages[i].form.stream,b.pages[i].form.stream);}
assert.equal(stats.lost,0);assert(stats.maxAssemblyError<0.1&&stats.maxGeometryError<0.1);
fs.writeFileSync('verification/print.json',JSON.stringify({...stats,mutation,uncompressedBytes:raw.length,compressedBytes:bytes.length},null,2));console.log(JSON.stringify(stats,null,2));

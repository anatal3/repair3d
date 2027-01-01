import zlib from 'node:zlib';
import { PDFDocument } from 'pdf-lib';
export const PT = 72 / 25.4;
const multiply = (a, b) => [a[0]*b[0]+a[1]*b[2], a[0]*b[1]+a[1]*b[3], a[2]*b[0]+a[3]*b[2], a[2]*b[1]+a[3]*b[3], a[4]*b[0]+a[5]*b[2]+b[4], a[4]*b[1]+a[5]*b[3]+b[5]];
const intersect = (a,b) => a && b ? [Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])] : a || b;
export function readPdf(bytes) {
  const buffer = Buffer.from(bytes), text = buffer.toString('latin1'), problems = [];
  const start = parseInt(text.slice(text.lastIndexOf('startxref\n') + 10), 10);
  if (!text.startsWith('%PDF-') || !text.startsWith('xref\n',start)) throw Error('Invalid PDF header/xref');
  const header = /^xref\n0 (\d+)\n/.exec(text.slice(start)), count = Number(header[1]), table = start + header[0].length;
  const objects = new Map();
  for (let id=1; id<count; id++) {
    const offset = Number(text.slice(table+20*id,table+20*id+10));
    const head = `${id} 0 obj\n`;
    if (!text.startsWith(head,offset)) throw Error(`Invalid object offset ${id}`);
    const end = id+1<count ? Number(text.slice(table+20*(id+1),table+20*(id+1)+10)) : start;
    let body = text.slice(offset+head.length,end-8);
    const sm = /^(<<[\s\S]*?>>)\nstream\n/.exec(body);
    if (sm) {
      const dict=sm[1], length=Number(/\/Length (\d+)/.exec(dict)[1]), from=offset+head.length+sm[0].length;
      if (text.slice(from+length,from+length+10)!=='\nendstream') problems.push(`stream ${id}`);
      const raw=buffer.subarray(from,from+length), stream=/\/FlateDecode/.test(dict)?zlib.inflateSync(raw):raw;
      objects.set(id,{dict,stream:stream.toString('latin1')});
    } else objects.set(id,{dict:body});
  }
  const trailer=text.slice(table+20*count), root=Number(/\/Root (\d+) 0 R/.exec(trailer)[1]);
  const pagesId=Number(/\/Pages (\d+) 0 R/.exec(objects.get(root).dict)[1]);
  const kids=[...objects.get(pagesId).dict.matchAll(/(\d+) 0 R/g)].map(m=>Number(m[1]));
  const pages=kids.map((id,index)=>{
    const dict=objects.get(id).dict, box=/\/MediaBox \[([^\]]+)\]/.exec(dict)[1].trim().split(/\s+/).map(Number);
    const content=objects.get(Number(/\/Contents (\d+) 0 R/.exec(dict)[1]));
    const formId=/\/XObject << \/P (\d+) 0 R >>/.exec(dict)?.[1];
    return {index:index+1,id,dict,box,width:(box[2]-box[0])/PT,height:(box[3]-box[1])/PT,content,formId:formId?Number(formId):0,form:formId?objects.get(Number(formId)):null};
  });
  return {bytes:buffer,objects,pages,problems,catalog:objects.get(root).dict};
}
export async function independentSizes(bytes) {
  const doc=await PDFDocument.load(bytes);
  return doc.getPages().map(p=>({width:p.getWidth()/PT,height:p.getHeight()/PT}));
}
export function interpret(pdf,page,withForm=true) {
  const primitives=[], placements=[], texts=new Map(), unknown=new Set(); let group=0;
  const run=(content,state,source)=>{
    let st=state, current=null, point=null, first=null, pendingClip=false, args=[]; const stack=[];
    const transform=(x,y)=>{const m=st.m;return {x:(m[0]*x+m[2]*y+m[4])/PT,y:(page.box[3]-m[1]*x-m[3]*y-m[5])/PT};};
    const tokens=content.replace(/\[/g,' [ ').replace(/\]/g,' ] ').trim().split(/\s+/);
    for(const token of tokens){
      if(!token)continue;
      if(/^[-+]?(?:\d+\.?\d*|\.\d+)$/.test(token)){args.push(Number(token));continue;}
      if(token==='['){args.push('[');continue;}
      if(token===']'){const i=args.lastIndexOf('[');args.push(args.splice(i).slice(1));continue;}
      if(token[0]==='/'){args.push(token);continue;}
      const last=n=>args.slice(-n);
      switch(token){
        case 'q':stack.push(st);break;
        case 'Q':st=stack.pop();break;
        case 'cm':{
          const a=last(6), scale=Math.hypot(a[0],a[1]);
          if(scale<0.05){const id=++group; const p=transform(a[4],a[5]);texts.set(id,{id,...p,size:scale*1000/PT,source,clip:st.clip});st={...st,group:id};}
          st={...st,m:multiply(a,st.m)};break;
        }
        case 'w':st={...st,width:args.at(-1)};break;
        case 'J':st={...st,cap:args.at(-1)};break;
        case 'j':st={...st,join:args.at(-1)};break;
        case 'RG':st={...st,stroke:last(3).join(' ')};break;
        case 'rg':st={...st,fill:last(3).join(' ')};break;
        case 'd':st={...st,dash:(args.at(-2)||[]).join(' ')};break;
        case 'm':{const a=last(2);point=transform(...a);first=point;current={segs:[],closed:false};break;}
        case 'l':{const p=transform(...last(2));current.segs.push({k:'L',a:point,b:p});point=p;break;}
        case 'c':{const a=last(6);const p=transform(a[4],a[5]);current.segs.push({k:'C',a:point,c1:transform(a[0],a[1]),c2:transform(a[2],a[3]),b:p});point=p;break;}
        case 'h':if(point&&first)current.segs.push({k:'L',a:point,b:first});current.closed=true;point=first;break;
        case 're':{const [x,y,w,h]=last(4),a=transform(x,y),b=transform(x+w,y),c=transform(x+w,y+h),d=transform(x,y+h);current={segs:[{k:'L',a,b},{k:'L',a:b,b:c},{k:'L',a:c,b:d},{k:'L',a:d,b:a}],closed:true,rect:true};point=a;first=a;break;}
        case 'W':pendingClip=true;break;
        case 'S':case 'f':case 'B':case 'n':{
          const box=pathBox(current);
          if(pendingClip){st={...st,clip:intersect(st.clip,box)};pendingClip=false;}
          if(token!=='n')primitives.push({...current,op:token,source,stroke:st.stroke,fill:st.fill,width:st.width*Math.sqrt(Math.abs(st.m[0]*st.m[3]-st.m[1]*st.m[2]))/PT,rawWidth:st.width,cap:st.cap,dash:st.dash,clip:st.clip,group:st.group,scale:Math.sqrt(Math.abs(st.m[0]*st.m[3]-st.m[1]*st.m[2]))/PT,box});
          current=null;break;
        }
        case 'Do':{
          if(!page.form)throw Error('Unexpected XObject');
          const bb=/\/BBox \[([^\]]+)\]/.exec(page.form.dict)[1].trim().split(/\s+/).map(Number),p=transform(bb[0],bb[1]),q=transform(bb[2],bb[3]);
          const bbox=[Math.min(p.x,q.x),Math.min(p.y,q.y),Math.max(p.x,q.x),Math.max(p.y,q.y)];
          placements.push({x:st.m[4]/PT,y:(page.box[3]-st.m[5])/PT,sx:st.m[0]/PT,sy:-st.m[3]/PT,skew:Math.abs(st.m[1])+Math.abs(st.m[2]),clip:st.clip,bbox});
          if(withForm)run(page.form.stream,{...st,clip:intersect(st.clip,bbox)},'form');break;
        }
        default:unknown.add(token);
      }
      args=[];
    }
  };
  run(page.content.stream,{m:[1,0,0,1,0,0],width:1,cap:0,join:0,stroke:'0 0 0',fill:'0 0 0',dash:'',clip:null,group:0},'page');
  return {primitives,placements,texts,unknown:[...unknown]};
}
export function pathBox(path){const box=[Infinity,Infinity,-Infinity,-Infinity];for(const s of path.segs)for(const p of [s.a,s.b]) {box[0]=Math.min(box[0],p.x);box[1]=Math.min(box[1],p.y);box[2]=Math.max(box[2],p.x);box[3]=Math.max(box[3],p.y);}return box;}
export function sample(path,step=0.5){const out=[];for(const s of path.segs){const n=s.k==='L'?Math.max(1,Math.ceil(Math.hypot(s.b.x-s.a.x,s.b.y-s.a.y)/step)):Math.max(8,Math.ceil((Math.hypot(s.c1.x-s.a.x,s.c1.y-s.a.y)+Math.hypot(s.c2.x-s.c1.x,s.c2.y-s.c1.y)+Math.hypot(s.b.x-s.c2.x,s.b.y-s.c2.y))/step));for(let i=0;i<=n;i++){const t=i/n,u=1-t;out.push(s.k==='L'?{x:s.a.x+(s.b.x-s.a.x)*t,y:s.a.y+(s.b.y-s.a.y)*t}:{x:u**3*s.a.x+3*u*u*t*s.c1.x+3*u*t*t*s.c2.x+t**3*s.b.x,y:u**3*s.a.y+3*u*u*t*s.c1.y+3*u*t*t*s.c2.y+t**3*s.b.y});}}return out;}
export const colorKey=hex=>[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255).toFixed(3)).join(' ');
export function marks(interpreted){const lines=interpreted.primitives.filter(p=>p.source==='page'&&p.clip&&p.rawWidth===0.2&&p.segs.length===1).map(p=>p.segs[0]);const h=lines.filter(s=>Math.abs(s.a.y-s.b.y)<0.002&&Math.abs(Math.abs(s.b.x-s.a.x)-8)<0.003),v=lines.filter(s=>Math.abs(s.a.x-s.b.x)<0.002&&Math.abs(Math.abs(s.b.y-s.a.y)-8)<0.003);return h.flatMap(s=>v.filter(q=>Math.hypot((s.a.x+s.b.x)/2-(q.a.x+q.b.x)/2,(s.a.y+s.b.y)/2-(q.a.y+q.b.y)/2)<0.003).map(()=>({x:(s.a.x+s.b.x)/2,y:(s.a.y+s.b.y)/2})));}

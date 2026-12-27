import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { chromium, firefox } from 'playwright';
import { loadImage, createCanvas } from '@napi-rs/canvas';
import { readPdf, interpret, PT } from './pdf-reader.mjs';
const root=process.cwd();
const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');let file=path.resolve(root,'.'+decodeURIComponent(url.pathname));
  if(file!==root&&!file.startsWith(root+'/')){res.writeHead(403);res.end();return;}
  if(url.pathname==='/'||url.pathname==='/index.html')file=path.join(root,'dist/index.html');
  if(!fs.existsSync(file)||fs.statSync(file).isDirectory()){res.writeHead(404);res.end();return;}
  const ext=path.extname(file),types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.pdf':'application/pdf','.woff2':'font/woff2','.png':'image/png'};
  res.setHeader('Content-Type',types[ext]||'application/octet-stream');res.end(fs.readFileSync(file));
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const origin=`http://127.0.0.1:${server.address().port}`;
const results={origin,errors:[],downloads:[],firefox:[]};
const track=page=>{page.on('pageerror',e=>results.errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')results.errors.push(m.text());});};
try{
  const browser=await chromium.launch({headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true});
  const page=await context.newPage();track(page);let downloads=0;page.on('download',()=>downloads++);
  await page.goto(origin);await page.waitForTimeout(500);console.log('INITIAL',await page.locator('body').innerText());await page.getByLabel('نام',{exact:true}).fill('آزمایشگر');await page.getByLabel('نام کاربری').fill('audit');await page.getByLabel('رمز',{exact:true}).fill('123456');await page.getByRole('button',{name:'ساختن حساب'}).click();
  await page.getByRole('link',{name:'الگوی تازه',exact:true}).click();await page.getByLabel('نام الگو').fill('آزمون چاپ نهایی');await page.getByRole('button',{name:'ساختن الگو'}).click();await page.getByRole('button',{name:'خروجی',exact:true}).click();
  const dialog=page.getByRole('dialog');await dialog.getByText('دلخواه',{exact:true}).click();
  const width=dialog.getByLabel('عرض (میلی‌متر)'),height=dialog.getByLabel('ارتفاع (میلی‌متر)');
  for(const [name,w,h] of [['custom','300','200'],['portrait','۲۱۰٫۵','۲۹۷٫۳'],['letter','215.9','279.4']]){
    await width.fill(w);await height.fill(h);const wait=page.waitForEvent('download');await dialog.getByRole('button',{name:'گرفتن PDF'}).click();const dl=await wait;await dl.saveAs(path.join(root,`verification/browser-${name}.pdf`));results.downloads.push({name,file:dl.suggestedFilename(),pages:readPdf(fs.readFileSync(`verification/browser-${name}.pdf`)).pages.length});
  }
  await dialog.getByText('A4',{exact:true}).click();let wait=page.waitForEvent('download');await dialog.getByRole('button',{name:'گرفتن PDF'}).click();await (await wait).saveAs(path.join(root,'verification/browser-A4.pdf'));
  await dialog.getByText('A3',{exact:true}).click();wait=page.waitForEvent('download');await dialog.getByRole('button',{name:'گرفتن PDF'}).click();await (await wait).saveAs(path.join(root,'verification/browser-A3.pdf'));
  wait=page.waitForEvent('download');await dialog.getByRole('button',{name:'گرفتن SVG'}).click();await (await wait).saveAs(path.join(root,'verification/browser.svg'));
  await page.screenshot({path:'verification/export-desktop.png'});
  await dialog.getByText('دلخواه',{exact:true}).click();const before=downloads;
  for(const [w,h] of [['',''],['0','300'],['147','210'],['5001','300'],['abc','300'],['NaN','300']]){await width.fill(w);await height.fill(h);assert(await dialog.getByRole('button',{name:'گرفتن PDF'}).isDisabled());}
  await width.fill('147');await height.fill('210');await dialog.getByRole('button',{name:'گرفتن PDF'}).evaluate(b=>{b.disabled=false;b.click();});await page.waitForTimeout(100);assert.equal(downloads,before);
  await width.fill('210');await height.fill('297');await dialog.getByRole('button',{name:'جابه‌جایی عرض و ارتفاع'}).click();assert.equal(await width.inputValue(),'297');assert.equal(await height.inputValue(),'210');
  await page.setViewportSize({width:390,height:844});await width.fill('300');await height.fill('200');await dialog.getByRole('button',{name:'گرفتن PDF'}).scrollIntoViewIfNeeded();await page.screenshot({path:'verification/export-mobile.png'});
  const mobile=await dialog.evaluate(d=>({width:d.clientWidth,scrollWidth:d.scrollWidth,height:d.clientHeight,viewport:innerHeight}));assert(mobile.scrollWidth<=mobile.width+1);results.mobile=mobile;
  await page.getByRole('button',{name:'بستن',exact:true}).click();await page.setViewportSize({width:1440,height:1000});
  await page.getByRole('button',{name:'پخش مرحله‌به‌مرحله',exact:true}).click();await page.waitForTimeout(300);await page.getByRole('button',{name:'مکث',exact:true}).click();await page.getByRole('button',{name:'مرحلهٔ بعد',exact:true}).click();await page.getByRole('button',{name:'پایان پخش و نمایش کامل',exact:true}).click();
  await page.getByRole('button',{name:'بزرگ‌تر',exact:true}).click();await page.getByRole('button',{name:'جا دادن در صفحه',exact:true}).click();await page.screenshot({path:'verification/studio-desktop.png'});
  await page.getByRole('link',{name:'ویرایش مشخصات',exact:true}).click();await page.getByLabel(/دور سینه/).fill('180');await page.getByLabel(/قد بالاتنه/).fill('30');await page.getByRole('button',{name:'ذخیره',exact:true}).click();await page.getByRole('button',{name:'خروجی',exact:true}).click();assert(await page.getByRole('dialog').getByRole('button',{name:'گرفتن PDF'}).isDisabled());assert(await page.getByRole('dialog').getByRole('button',{name:'گرفتن SVG'}).isDisabled());results.invalidBlocked=true;await page.screenshot({path:'verification/blocked-export.png'});
  await browser.close();
  const meta=JSON.parse(fs.readFileSync('verification/dots.json','utf8'));
  for(const target of ['base','final']){
    const ff=await firefox.launch({headless:true,firefoxUserPrefs:{'pdfjs.disabled':false}});const fp=await ff.newPage({viewport:{width:1100,height:900}});track(fp);
    const url=`${origin}/verification/${target}-dots.pdf#page=${meta.page}&zoom=100`;
    await fp.goto(url);await fp.waitForFunction(()=>window.PDFViewerApplication?.initialized===true,{timeout:30000});await fp.evaluate(n=>{window.PDFViewerApplication.pdfViewer.currentPageNumber=n;},meta.page);await fp.waitForFunction(n=>window.PDFViewerApplication.pdfViewer.currentPageNumber===n&&window.PDFViewerApplication.pdfViewer.getPageView(n-1)?.canvas?.width>0,meta.page);await fp.waitForTimeout(1800);
    const measurement=await fp.evaluate(({page,dots})=>{
      const app=window.PDFViewerApplication,pv=app.pdfViewer.getPageView(page-1),canvas=pv.canvas,ctx=canvas.getContext('2d'),viewport=pv.viewport;
      const ratio=canvas.width/viewport.width;
      return {version:app.pdfViewer.viewer?.version||'bundled',url:location.href,page,canvas:[canvas.width,canvas.height],rect:canvas.getBoundingClientRect().toJSON(),viewport:[viewport.width,viewport.height],pageWidth:pv.pdfPage.view[2]/(72/25.4),pageHeight:pv.pdfPage.view[3]/(72/25.4),dots:dots.map(p=>{
        const x=p.px*72/25.4*ratio,y=p.py*72/25.4*ratio,r=.55*72/25.4*ratio,xx=Math.floor(x-r),yy=Math.floor(y-r),data=ctx.getImageData(xx,yy,Math.ceil(2*r)+1,Math.ceil(2*r)+1);let total=0,ink=0;
        for(let iy=0;iy<data.height;iy++)for(let ix=0;ix<data.width;ix++){if(Math.hypot(xx+ix-x,yy+iy-y)>r)continue;total++;const i=4*(iy*data.width+ix);if(data.data[i+3]>100&&Math.min(data.data[i],data.data[i+1],data.data[i+2])<180)ink++;}return {point:p,coverage:ink/total};})};
    },{page:meta.page,dots:meta.dots});
    measurement.version=await fp.evaluate(()=>window.pdfjsLib?.version||window.PDFViewerApplication.pdfDocument?._transport?.worker?.version||'unknown');
    const shot=await fp.screenshot({path:`verification/firefox-${target}.png`});const im=await loadImage(shot),cv=createCanvas(im.width,im.height),cx=cv.getContext('2d');cx.drawImage(im,0,0);const scale=im.width/1100;
    for(const d of measurement.dots){const x=(measurement.rect.left+d.point.px/measurement.pageWidth*measurement.rect.width)*scale,y=(measurement.rect.top+d.point.py/measurement.pageHeight*measurement.rect.height)*scale,r=.45*(measurement.rect.width/measurement.pageWidth)*scale,xx=Math.floor(x-r),yy=Math.floor(y-r),data=cx.getImageData(xx,yy,Math.ceil(2*r)+1,Math.ceil(2*r)+1);let total=0,ink=0;for(let iy=0;iy<data.height;iy++)for(let ix=0;ix<data.width;ix++){if(Math.hypot(xx+ix-x,yy+iy-y)>r)continue;total++;const i=4*(iy*data.width+ix);if(data.data[i+3]>100&&Math.min(data.data[i],data.data[i+1],data.data[i+2])<180)ink++;}d.coverage=ink/total;}
    results.firefox.push({target,...measurement,minCoverage:Math.min(...measurement.dots.map(d=>d.coverage))});
    await ff.close();
  }
  assert.equal(results.errors.length,0,JSON.stringify(results.errors));
  fs.writeFileSync('verification/browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
}finally{server.close();}

import { chromium } from 'playwright';
const [url, out] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1200, height: 500 } }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => m.type() === 'error' && console.log('CERR', m.text()));
await p.goto(url); await p.waitForFunction(() => window.DONE, null, { timeout: 60000 }); console.log(JSON.stringify(await p.evaluate(() => window.INFO)));
await p.screenshot({ path: out }); await b.close();

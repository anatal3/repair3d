#!/usr/bin/env python3
"""shots.py WORKDIR OUTDIR NAME... -- first screen of every UI, RTL/lang facts and external resource check."""
import asyncio, json, os, signal, subprocess, sys, time
W, OUT = sys.argv[1:3]; names = sys.argv[3:]; sys.argv = ["x", "f51max", W, "/tmp", "/tmp/x"]; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import runner as r
from playwright.async_api import async_playwright
os.makedirs(OUT, exist_ok=True)
async def main():
    facts = {}
    async with async_playwright() as pw:
        b = await pw.chromium.launch()
        for i, n in enumerate(names):
            port = 4100 + i; r.ad = r.ADAPT[n](); r.LOG = f"{W}/logs/shot-{n}"; os.makedirs(r.LOG, exist_ok=True)
            env = {**r.env(), "PORT": str(port), "DATABASE_URL": f"postgresql://postgres@127.0.0.1:5544/g_{n}", "ROOZANEH_HOME": r.LOG + "/rz", "ROZANEH_DATA": r.LOG + "/data", "ROZANEH_ENGINE_PORT": "8999", "PEYDA_HOME": r.LOG + "/p", "PEYDA_ENGINE_PORT": "8998", "JOSTAR_ENGINE_PORT": "8997"}
            p = subprocess.Popen(["node", "node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", str(port)], cwd=f"{W}/run/{n}", env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
            ext = []; page = await b.new_page(viewport={"width": 1280, "height": 800}); page.on("request", lambda q: ext.append(q.url) if "127.0.0.1" not in q.url and q.url.startswith("http") else None)
            try:
                await asyncio.sleep(3)
                await page.goto(f"http://127.0.0.1:{port}/", timeout=40000); await asyncio.sleep(9)
                await page.screenshot(path=f"{OUT}/{n}.jpg", type="jpeg", quality=60)
                facts[n] = {"dir": await page.evaluate("document.documentElement.dir || getComputedStyle(document.body).direction"), "lang": await page.evaluate("document.documentElement.lang"), "font": await page.evaluate("getComputedStyle(document.body).fontFamily.slice(0,60)"), "external": ext[:5]}
                await page.set_viewport_size({"width": 390, "height": 800}); await asyncio.sleep(.5); facts[n]["mobile_overflow_px"] = await page.evaluate("document.documentElement.scrollWidth - innerWidth")
            except Exception as e: facts[n] = {"error": repr(e)[:150]}
            await page.close(); os.killpg(p.pid, signal.SIGKILL)
        page = await b.new_page(viewport={"width": 1500, "height": 1000})
        await page.set_content("<body style='margin:0;display:grid;grid-template-columns:repeat(4,1fr);gap:6px;font:16px sans-serif'>" + "".join(f"<div>{n}<img style='width:100%' src='data:image/jpeg;base64,{__import__('base64').b64encode(open(f'{OUT}/{n}.jpg','rb').read()).decode()}'></div>" for n in names if os.path.exists(f"{OUT}/{n}.jpg")) + "</body>")
        await page.screenshot(path=f"{OUT}/sheet.jpg", type="jpeg", quality=70, full_page=True); await b.close()
    json.dump(facts, open(f"{OUT}/ui.json", "w"), ensure_ascii=False, indent=1); print(json.dumps(facts, ensure_ascii=False))
asyncio.run(main())

import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
ROOT="/home/claude/smart-intake"; SP="/tmp/claude-0/s/222425493625/scratchpad"
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8770),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
from stubs import stub
async def run(p,w,hh,name):
    b=await p.chromium.launch(); c=await b.new_context(viewport={"width":w,"height":hh},locale="he-IL"); pg=await c.new_page()
    await pg.route("https://www.gstatic.com/**",stub); await pg.route("https://fonts.googleapis.com/**",lambda r:r.abort())
    await pg.goto("http://127.0.0.1:8770/index.html"); await pg.wait_for_timeout(400)
    await pg.click("#signin"); await pg.wait_for_timeout(500)
    await pg.screenshot(path=f"{SP}/{name}_1.png")
    await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(900)
    await pg.fill("#cust-name","חברת בדיקה"); await pg.fill("#cust-code","C77")
    await pg.click("#erp-btn"); await pg.wait_for_timeout(400); await pg.click('#erp-list .opt[data-id="priority"]'); await pg.wait_for_timeout(400)
    await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
    for t in ["smadar","docserver","winsert"]: await pg.click(f'.tile[data-id="{t}"] .tbtn')
    await pg.click('.tile[data-id="smadarmobile"] .tbtn'); await pg.click('.tile[data-id="smadarmobile"] .seg[data-sub="pro"]'); await pg.wait_for_timeout(400)
    await pg.screenshot(path=f"{SP}/{name}_4.png")
    await pg.click("#prod-next"); await pg.wait_for_timeout(700)
    await pg.screenshot(path=f"{SP}/{name}_5.png")
    ov=await pg.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth"); print(name,"overflow",ov)
    await b.close()
async def main():
    async with async_playwright() as p:
        await run(p,1280,800,"w"); await run(p,390,800,"m"); await run(p,320,640,"n")
asyncio.run(main())

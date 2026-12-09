import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
ROOT="/home/claude/smart-intake"
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8771),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
from stubs import stub
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":800},locale="he-IL")).new_page()
        errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.route("https://www.gstatic.com/**",stub); await pg.route("https://fonts.googleapis.com/**",lambda r:r.abort())
        await pg.goto("http://127.0.0.1:8771/index.html"); await pg.wait_for_timeout(400)
        await pg.click("#signin"); await pg.wait_for_timeout(500)
        await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(900)
        await pg.fill("#cust-name","לקוח בלי קוד")
        await pg.click("#erp-btn"); await pg.wait_for_timeout(400); await pg.click('#erp-list .opt[data-id="priority"]'); await pg.wait_for_timeout(400)
        print("next enabled without code:", not await pg.is_disabled("#cust-next"))
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        await pg.click('.tile[data-id="doccycle"] .tbtn'); await pg.click("#prod-next"); await pg.wait_for_timeout(600)
        print("cust code line:", await pg.inner_text("#cust-cd") if await pg.is_visible("#cust-cd") else "n/a")
        await pg.click("#q-products"); await pg.wait_for_timeout(600)
        print("on products step:", await pg.is_visible('.step[data-step="4"].active'))
        await pg.click('.tile[data-id="docserver"] .tbtn'); await pg.click("#prod-next"); await pg.wait_for_timeout(600)
        print("pcount:", await pg.inner_text("#pcount"))
        print("errors:", errs)
        await b.close()
asyncio.run(main())

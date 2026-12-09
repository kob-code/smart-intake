import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
ROOT="/home/claude/smart-intake"
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8773),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
from stubs import stub
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":800},locale="he-IL")).new_page()
        errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.route("https://www.gstatic.com/**",stub); await pg.route("https://fonts.googleapis.com/**",lambda r:r.abort())
        await pg.goto("http://127.0.0.1:8773/index.html"); await pg.wait_for_timeout(400)
        await pg.click("#signin"); await pg.wait_for_timeout(500)
        print("cancel hidden on step1:", not await pg.is_visible("#cancel-spec"))
        await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(900)
        await pg.fill("#cust-name","לבטל"); await pg.click("#erp-btn"); await pg.wait_for_timeout(400); await pg.click('#erp-list .opt[data-id="one"]'); await pg.wait_for_timeout(400)
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        await pg.click('.tile[data-id="smadar"] .tbtn'); await pg.wait_for_timeout(1000)
        print("saved to history:", len(await pg.evaluate("Object.keys(localStorage).filter(k=>k.startsWith('si_specs_')).map(k=>JSON.parse(localStorage[k]).length)")))
        await pg.click("#cancel-spec"); await pg.wait_for_timeout(250); await pg.screenshot(path="cx_mid.png"); await pg.wait_for_timeout(900)
        print("back to step1:", await pg.is_visible('.step[data-step="1"].active'), "undo toast:", await pg.is_visible(".toast-undo"))
        await pg.screenshot(path="cx_new.png")
        await pg.click('#nav .nv[data-nav="history"]'); await pg.wait_for_timeout(300)
        print("history rows after cancel:", await pg.locator(".hist-row").count())
        await pg.click('#nav .nv[data-nav="new"]'); await pg.wait_for_timeout(300)
        await pg.click(".toast-undo") if await pg.is_visible(".toast-undo") else print("toast already gone")
        await pg.wait_for_timeout(600)
        print("restored step:", await pg.evaluate("document.querySelector('.step.active').dataset.step"), "name:", await pg.input_value("#cust-name") if await pg.is_visible("#cust-name") else "n/a")
        await pg.click('#nav .nv[data-nav="history"]'); await pg.wait_for_timeout(300)
        print("history rows after undo:", await pg.locator(".hist-row").count())
        await pg.click(".hist-del"); await pg.wait_for_timeout(300); print("rows after history delete:", await pg.locator(".hist-row").count())
        await pg.wait_for_timeout(5400); print("toast gone after 5s:", not await pg.is_visible(".toast-undo"))
        print("errs",errs); await b.close()
asyncio.run(main())

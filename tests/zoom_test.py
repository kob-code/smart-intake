import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
ROOT="/home/claude/smart-intake"
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8772),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
from stubs import stub
async def start(p,erp,name="לק"):
    b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":800},locale="he-IL")).new_page()
    pg.errs=[]; pg.on("pageerror",lambda e:pg.errs.append(str(e)))
    await pg.route("https://www.gstatic.com/**",stub); await pg.route("https://fonts.googleapis.com/**",lambda r:r.abort())
    await pg.goto("http://127.0.0.1:8772/index.html"); await pg.wait_for_timeout(400)
    await pg.click("#signin"); await pg.wait_for_timeout(500)
    await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(900)
    await pg.fill("#cust-name",name)
    await pg.click("#erp-btn"); await pg.wait_for_timeout(400); await pg.click(f'#erp-list .opt[data-id="{erp}"]'); await pg.wait_for_timeout(400)
    return b,pg
async def main():
    async with async_playwright() as p:
        b,pg=await start(p,"sap")
        print("SAP blocked until db:", await pg.is_disabled("#cust-next"))
        await pg.click('#erp-db .seg:has-text("HANA")'); print("SAP enabled after HANA:", not await pg.is_disabled("#cust-next"))
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        print("erp line:", await pg.inner_text("#cust-erp")); await b.close()
        b,pg=await start(p,"other")
        print("other blocked w/o name:", await pg.is_disabled("#cust-next"))
        await pg.fill("#erp-other-in","מערכת X"); print("other enabled:", not await pg.is_disabled("#cust-next"))
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        print("erp line:", await pg.inner_text("#cust-erp")); await b.close()
        b,pg=await start(p,"priorityzoom")
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        print("zoom tiles supported docrelay:", "dis" not in (await pg.get_attribute('.tile[data-id="docrelay"]',"class")))
        await pg.click('.tile[data-id="doccycle"] .tbtn')
        await pg.click('.tile[data-id="doccycle"] .seg[data-sub="qr"]'); await pg.click('.tile[data-id="doccycle"] .seg[data-sub="cycle"]')
        print("both on:", await pg.eval_on_selector_all('.tile[data-id="doccycle"] .seg.on',"e=>e.length"))
        await pg.click('.tile[data-id="smadar"] .tbtn'); await pg.click('.tile[data-id="docserver"] .tbtn')
        await pg.click("#prod-next"); await pg.wait_for_timeout(700)
        for i in range(3):
            t=await pg.eval_on_selector_all("#qbox .q-t","e=>e.map(x=>x.textContent)"); print("Q:",await pg.inner_text("#ptitle"),t)
            if await pg.is_disabled("#q-next"): 
                break
            await pg.click("#q-next"); await pg.wait_for_timeout(400)
        print("questions:", await pg.eval_on_selector_all("#qbox .q-t","e=>e.map(x=>x.textContent)"))
        await pg.screenshot(path="dc_both.png"); print("errs",pg.errs); await b.close()
asyncio.run(main())

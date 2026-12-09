import asyncio, sys
sys.argv=["x"]
exec(open("new_test.py").read().split("async def main")[0])
async def main():
    async with async_playwright() as p:
        b,pg=await start(p,"priority")
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        await pg.click('.tile[data-id="doccycle"] .tbtn')
        await pg.click('.tile[data-id="doccycle"] .seg[data-sub="qr"]')
        await pg.click("#prod-next"); await pg.wait_for_timeout(700)
        print("manual input:", await pg.locator("#qbox .manual-add input").count())
        await pg.fill("#qbox .manual-add input","תעודת גרירה"); await pg.click("#qbox .manual-btn"); await pg.wait_for_timeout(300)
        print("chips:", await pg.eval_on_selector_all("#qbox .ch.on","e=>e.map(x=>x.textContent)"))
        await pg.fill("#qbox .manual-add input","תעודת גרירה"); await pg.press("#qbox .manual-add input","Enter"); await pg.wait_for_timeout(200)
        print("no dup:", await pg.eval_on_selector_all("#qbox .ch.on","e=>e.length"))
        await pg.click("#qbox .ch.on:has-text('גרירה')"); await pg.wait_for_timeout(200)
        print("removed:", await pg.eval_on_selector_all("#qbox .ch.on","e=>e.length"))
        await pg.fill("#qbox .manual-add input","תעודת גרירה"); await pg.click("#qbox .manual-btn")
        await pg.click('.nv[data-nav="settings"]'); await pg.wait_for_timeout(200)
        await pg.click('.nv[data-nav="new"]'); await pg.wait_for_timeout(900)
        print("home -> step1 visible:", await pg.is_visible('.choice[data-type="new"]'), "name field empty/new:", await pg.is_visible("#cust-name"))
        print("errs",pg.errs); await b.close()
asyncio.run(main())

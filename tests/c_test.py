import asyncio, sys
src=open("new_test.py").read().split("async def main")[0]
INIT = "localStorage.setItem('si_contacts',JSON.stringify([{name:'דני',email:'dani@x.co',role:'api'},{name:'רותי',email:'ruti@x.co',role:'impl'},{name:'יוסי',email:'yosi@x.co',role:'none'}]))"
src=src.replace(".new_page()\n", ".new_page()\n    await pg.add_init_script(INIT)\n", 1)
exec(src)
async def main():
    async with async_playwright() as p:
        b,pg=await start(p,"priority")
        # אנשי קשר מראש (כאילו הגיעו מהענן)
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(800)
        await pg.click('.tile[data-id="smadar"] .tbtn')
        await pg.click("#prod-next"); await pg.wait_for_timeout(700)
        print("notes q:", await pg.eval_on_selector_all("#qbox .q-t","e=>e.map(x=>x.textContent)"))
        await pg.fill('#qbox [data-q="proc_notes"] textarea','מדפסת במחסן נפרד')
        await pg.click("#qbox .q[data-q='stations'] .sb[aria-label='הוסף']")
        await pg.click("#qbox .q[data-q='barcode'] .ch:has-text('לא')")
        await pg.click("#qbox .q[data-q='smartcard'] .ch:has-text('לא')")
        await pg.click("#qbox .q[data-q='conn'] .ch:has-text('ה-API שלנו')")
        await pg.wait_for_timeout(300)
        for i in range(5):
            if await pg.is_visible("#finish"): break
            for sel in ["#q-next","#sum-next","#sh-next"]:
                if await pg.is_visible(sel) and not await pg.is_disabled(sel): await pg.click(sel); await pg.wait_for_timeout(700); break
            else:
                ch=pg.locator("#sh-box .ch:not(.dk)").first
                if await ch.count(): await ch.click(); await pg.wait_for_timeout(300)
        print("summary has notes:", "מדפסת במחסן נפרד" in await pg.inner_text("body"))
        if await pg.is_disabled("#finish"): await pg.locator("#sh-box .ch:not(.dk)").first.click(); await pg.wait_for_timeout(300)
        await pg.click("#finish"); await pg.wait_for_timeout(800)
        print("buttons:", [ (await pg.inner_text(s), await pg.is_disabled(s), await pg.is_visible(s)) for s in ["#d-mail-api","#d-mail-impl","#d-mail"]])
        print("contacts chips:", await pg.eval_on_selector_all("#d-contacts .dc b","e=>e.map(x=>x.textContent)"))
        await pg.click("#d-prevbox summary")
        print("to all:", await pg.inner_text("#d-prev .mp-h"))
        await pg.click("#d-contacts .dc:has-text('יוסי')"); await pg.wait_for_timeout(200)
        await pg.click("#d-prevbox summary") if not await pg.is_visible("#d-prev") else None
        print("to after yosi:", (await pg.inner_text("#d-prev .mp-h")).split("\n")[0])
        await pg.click('.nv[data-nav="settings"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path="settings_modal.png")
        await pg.click("#set-close"); print("closed:", not await pg.is_visible("#view-settings"))
        print("errs",pg.errs); await b.close()
asyncio.run(main())

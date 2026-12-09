import asyncio
exec(open("new_test.py").read().split("async def main")[0])
async def main():
    async with async_playwright() as p:
        b,pg=await start(p,"priority")
        await pg.click("#cust-next"); await pg.wait_for_timeout(400); await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(700)
        await pg.click('.tile[data-id="smadar"] .tbtn'); await pg.click('.tile[data-id="docrelay"] .tbtn'); await pg.click("#prod-next")
        # מדידת מיקום החלון לאורך המעבר: לא אמור לזוז
        await pg.wait_for_timeout(300)
        pos=[]
        await pg.fill('#qwin .num','2'); await pg.press('#qwin .num','Tab')
        await pg.click("#qwin .qw-next")
        for i in range(8):
            pos.append(await pg.evaluate("(()=>{const r=document.getElementById('qwin').getBoundingClientRect();return [Math.round(r.left),Math.round(r.top)]})()")); await pg.wait_for_timeout(30)
        print("window pos during q switch:", sorted(set(map(tuple,pos))))
        t0=await pg.evaluate("performance.now()")
        await pg.locator("#qwin .ch",has_text="לא").first.click()
        await pg.wait_for_function("document.querySelector('#qwin .qw-count').textContent.includes('3 מתוך')")
        print("auto-advance ms:", round(await pg.evaluate("performance.now()")-t0))
        await pg.locator("#qwin .ch",has_text="לא").first.click(); await pg.wait_for_timeout(400)
        await pg.locator("#qwin .ch",has_text="ה-API שלנו").first.click(); await pg.wait_for_timeout(400)
        print("at:", await pg.inner_text("#qwin .qw-tt"))
        await pg.click("#qwin .qw-next"); 
        pos=[]
        for i in range(8):
            pos.append(await pg.evaluate("(()=>{const r=document.getElementById('qwin').getBoundingClientRect();return [Math.round(r.left),Math.round(r.top), document.getElementById('qwin').classList.contains('hidden')]})()")); await pg.wait_for_timeout(30)
        print("product switch:", await pg.inner_text("#qwin .qw-tt"), sorted(set(map(tuple,pos))))
        await pg.screenshot(path="tr.png")
        print("errs",pg.errs); await b.close()
asyncio.run(main())

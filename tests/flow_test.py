import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright

ROOT = "/home/claude/smart-intake"; SP = "/tmp/claude-0/s/222425493625/scratchpad"
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8767), h); threading.Thread(target=srv.serve_forever, daemon=True).start()

from stubs import stub

active = "document.querySelector('.step.active')?.dataset.step"
def ok(label, cond): print(("PASS " if cond else "FAIL ") + label)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={"width":390,"height":780}, device_scale_factor=2, locale="he-IL")
        pg = await ctx.new_page(); errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        await pg.route("https://www.gstatic.com/**", stub)
        await pg.goto("http://127.0.0.1:8767/index.html"); await pg.wait_for_timeout(400)

        await pg.click("#signin"); await pg.wait_for_timeout(600)
        ok("after login: app visible, step 1", await pg.evaluate(active) == "1" and await pg.is_visible("#app-view"))
        ok("back hidden on step 1", await pg.evaluate("document.getElementById('back').classList.contains('off')"))
        await pg.screenshot(path=f"{SP}/f1_type.png")

        # בחירת סוג -> מעבר אוטומטי לשלב 2
        await pg.click('.choice[data-type="existing"]'); await pg.wait_for_timeout(150)
        await pg.screenshot(path=f"{SP}/f1b_selected.png")
        await pg.wait_for_timeout(900)
        ok("tap on type goes to step 2", await pg.evaluate(active) == "2")
        ok("chip shows type", (await pg.inner_text("#chip-type-text")) == "לקוח קיים")
        ok("continue disabled when empty", await pg.is_disabled("#cust-next"))
        await pg.fill("#cust-name", "לקוח לדוגמה")
        ok("continue still disabled with name only", await pg.is_disabled("#cust-next"))
        await pg.fill("#cust-code", "  1234  ")
        ok("continue still disabled without ERP", await pg.is_disabled("#cust-next"))
        await pg.click("#erp-btn"); await pg.wait_for_timeout(600)
        ok("sheet open with 10 options in order", await pg.locator("#erp-list .opt").count() == 10 and
           (await pg.locator("#erp-list .nm").all_inner_texts()) == ["ONE","Priority","Priority Zoom","SAP","חשבשבת","פיננסית (אלמוג)","נשר","קו מערכות","קוד בינה","אחר"])
        ok("each option has badge", await pg.locator("#erp-list .opt .badge").count() == 10)
        await pg.screenshot(path=f"{SP}/f2_erp_open.png")
        await pg.keyboard.press("Escape"); await pg.wait_for_timeout(500)
        ok("Escape closes sheet, nothing chosen", not await pg.is_visible("#erp-sheet") and await pg.is_disabled("#cust-next"))
        await pg.click("#erp-btn"); await pg.wait_for_timeout(500)
        await pg.click('#erp-list .opt[data-id="sap"]'); await pg.wait_for_timeout(600)
        ok("pick closes sheet and shows value", not await pg.is_visible("#erp-sheet") and "SAP" in await pg.inner_text("#erp-val"))
        await pg.click("#erp-db .seg >> nth=0")
        ok("continue enabled with all three", not await pg.is_disabled("#cust-next"))
        ok("body scroll restored", await pg.evaluate("document.body.style.overflow") == "")
        await pg.screenshot(path=f"{SP}/f2_details.png")

        # חזרה אחורה ושמירת נתונים
        await pg.click("#back"); await pg.wait_for_timeout(800)
        ok("back returns to step 1", await pg.evaluate(active) == "1")
        await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(1100)
        ok("values kept after back/forward", (await pg.input_value("#cust-name")) == "לקוח לדוגמה")
        ok("ERP kept after back/forward", "SAP" in await pg.inner_text("#erp-val"))
        ok("type switched to new", (await pg.inner_text("#chip-type-text")) == "לקוח חדש")

        # Enter בשדה הקוד מעביר למעבר
        await pg.press("#cust-code", "Enter"); await pg.wait_for_timeout(700)
        ok("Enter on code starts transition (step 3)", await pg.evaluate(active) == "3")
        ok("transition shows name", (await pg.inner_text("#t3b")) == "לקוח לדוגמה")
        ok("back hidden on transition", await pg.evaluate("document.getElementById('back').classList.contains('off')"))
        await pg.wait_for_timeout(450)
        await pg.screenshot(path=f"{SP}/f3_transition.png")
        await pg.wait_for_timeout(2200)
        ok("transition auto-advances to products (step 4)", await pg.evaluate(active) == "4")
        ok("customer card trimmed code", (await pg.inner_text("#cust-cd")).strip().endswith("1234"))
        ok("ERP shown on customer card", "SAP" in await pg.inner_text("#cust-erp"))
        ok("8 product tiles in order", (await pg.locator(".tile .nm").all_inner_texts()) == ["SMADAR","Send To ERP","DocServer","Smadar Mobile","DocCycle","WInsert","DocRelay","מותאם אישית"])
        ok("sub-choices hidden before selection", not await pg.locator('.tile[data-id="doccycle"] .subs').is_visible())
        await pg.click('.tile[data-id="doccycle"] .tbtn'); await pg.wait_for_timeout(350)
        ok("DocCycle shows QR / סבב חתימות after selection", (await pg.locator('.tile[data-id="doccycle"] .seg').all_inner_texts()) == ["QR","סבב חתימות"])
        await pg.click('.tile[data-id="doccycle"] .seg[data-sub="qr"]')
        await pg.click('.tile[data-id="doccycle"] .seg[data-sub="cycle"]')
        ok("DocCycle allows both QR and cycle", await pg.locator('.tile[data-id="doccycle"] .seg.on').count() == 2)
        ok("sub-choice click keeps tile selected", await pg.locator('.tile[data-id="doccycle"].sel').count() == 1)
        await pg.click('.tile[data-id="smadarmobile"] .tbtn'); await pg.click('.tile[data-id="smadarmobile"] .seg[data-sub="pro"]')
        await pg.click('.tile[data-id="docserver"] .tbtn'); await pg.click('.tile[data-id="custom"] .tbtn')
        await pg.click('.tile[data-id="custom"] .tbtn')
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"{SP}/f4_products.png")

        # רענון: חוזרים ישר למוצרים עם הבחירות
        await ctx.add_init_script("window.__stay=true"); await pg.reload(); await pg.wait_for_timeout(900)
        ok("reload resumes at step 4", await pg.evaluate(active) == "4")
        ok("selected products restored", await pg.locator(".tile.sel").count() == 3)
        ok("sub-choices restored", await pg.locator('.tile[data-id="doccycle"] .seg.on').all_inner_texts() == ["QR","סבב חתימות"] and await pg.locator('.tile[data-id="smadarmobile"] .seg.on').inner_text() == "Pro")
        await pg.click('.tile[data-id="doccycle"] .tbtn'); await pg.click('.tile[data-id="doccycle"] .tbtn')
        ok("deselect clears sub-choice", await pg.locator('.tile[data-id="doccycle"] .seg.on').count() == 0)
        await pg.click('.tile[data-id="doccycle"] .tbtn'); await pg.click('.tile[data-id="doccycle"] .tbtn'); await pg.click('.tile[data-id="doccycle"] .seg[data-sub="cycle"]')

        # עריכה וחזרה
        await pg.click("#cust-edit"); await pg.wait_for_timeout(800)
        ok("edit goes to step 2", await pg.evaluate(active) == "2")
        # יציאה מנקה
        await pg.click('.nv[data-nav="settings"]'); await pg.click("#signout"); await pg.wait_for_timeout(300)
        ok("sign out shows login and clears storage", await pg.is_visible("#login-view") and await pg.evaluate("sessionStorage.getItem('si_flow')") is None)

        # דלג על המעבר בלחיצה
        await pg.click("#signin"); await pg.wait_for_timeout(500)
        await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(1100)
        await pg.fill("#cust-name", "א"); await pg.fill("#cust-code", "1"); await pg.click("#erp-btn"); await pg.wait_for_timeout(500); await pg.click('#erp-list .opt[data-id="one"]'); await pg.wait_for_timeout(500); await pg.click("#cust-next"); await pg.wait_for_timeout(900)
        await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(900)
        ok("tap skips transition", await pg.evaluate(active) == "4")

        # תנועה מופחתת
        ctx2 = await b.new_context(viewport={"width":390,"height":780}, reduced_motion="reduce")
        p2 = await ctx2.new_page(); await p2.route("https://www.gstatic.com/**", stub)
        await p2.goto("http://127.0.0.1:8767/index.html"); await p2.wait_for_timeout(300)
        await p2.click("#signin"); await p2.wait_for_timeout(400)
        await p2.click('.choice[data-type="new"]'); await p2.wait_for_timeout(500)
        await p2.fill("#cust-name", "ב"); await p2.fill("#cust-code", "2"); await p2.click("#erp-btn"); await p2.wait_for_timeout(200); await p2.click('#erp-list .opt[data-id="nesher"]'); await p2.wait_for_timeout(300); await p2.click("#cust-next")
        await p2.wait_for_timeout(1500)
        ok("reduced motion: full flow still reaches products", await p2.evaluate(active) == "4")

        # מסכים שונים
        for w, hh, name in [(320,568,"narrow"),(1280,800,"desktop")]:
            c3 = await b.new_context(viewport={"width":w,"height":hh}); p3 = await c3.new_page()
            await p3.route("https://www.gstatic.com/**", stub)
            await p3.goto("http://127.0.0.1:8767/index.html"); await p3.wait_for_timeout(300)
            await p3.click("#signin"); await p3.wait_for_timeout(400)
            await p3.click('.choice[data-type="new"]'); await p3.wait_for_timeout(900)
            await p3.fill("#cust-name", "לקוח עם שם ארוך מאוד מאוד מאוד מאוד מאוד"); await p3.fill("#cust-code", "A-99999")
            ov2 = await p3.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
            ok(f"{name} {w}px: no overflow on details", not ov2)
            await p3.click("#erp-btn"); await p3.wait_for_timeout(500)
            await p3.screenshot(path=f"{SP}/f_{name}_sheet.png")
            ov3 = await p3.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
            ok(f"{name} {w}px: no overflow with sheet", not ov3)
            await p3.click('#erp-list .opt[data-id="hashavshevet"]'); await p3.wait_for_timeout(500); await p3.click("#cust-next")
            await p3.wait_for_timeout(3600)
            ov = await p3.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
            ok(f"{name} {w}px: no horizontal overflow on products", not ov)
            await p3.screenshot(path=f"{SP}/f_{name}.png")
        print("errors:", errors)
        await b.close()
asyncio.run(main())

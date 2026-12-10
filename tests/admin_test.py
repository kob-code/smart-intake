import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
from stubs import stub

ROOT = "/home/claude/smart-intake"; SP = "/tmp/claude-0/s/222425493625/scratchpad"
h = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT); h.log_message = lambda *a, **k: None
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 8768), h); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = "http://127.0.0.1:8768/index.html"
def ok(label, cond): print(("PASS " if cond else "FAIL ") + label)
active = "document.querySelector('.step.active')?.dataset.step"

async def agent_flow(pg):
    await pg.click("#signin"); await pg.wait_for_timeout(500)
    await pg.click('.choice[data-type="new"]'); await pg.wait_for_timeout(1000)
    await pg.click("#back"); await pg.wait_for_timeout(700)                       # היסוס: חזרה
    await pg.click('.choice[data-type="existing"]'); await pg.wait_for_timeout(1000)  # היסוס: שינוי סוג
    await pg.fill("#cust-name", "לקוח בדיקה"); await pg.fill("#cust-code", "77")
    await pg.click("#erp-btn"); await pg.wait_for_timeout(450)
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(450)                # היסוס: סגר בלי לבחור
    await pg.click("#erp-btn"); await pg.wait_for_timeout(450)
    await pg.click('#erp-list .opt[data-id="sap"]'); await pg.wait_for_timeout(500)
    await pg.click("#erp-btn"); await pg.wait_for_timeout(450)
    await pg.click('#erp-list .opt[data-id="priority"]'); await pg.wait_for_timeout(500)  # היסוס: שינוי ERP
    await pg.click("#cust-next"); await pg.wait_for_timeout(2600)
    await pg.click('.tile[data-id="smadarmobile"] .tbtn')
    await pg.click('.tile[data-id="smadarmobile"] .seg[data-sub="pro"]')
    await pg.click('.tile[data-id="smadarmobile"] .seg[data-sub="regular"]')
    await pg.click('.tile[data-id="docrelay"] .tbtn'); await pg.click('.tile[data-id="docrelay"] .tbtn')  # היסוס: ביטול
    await pg.wait_for_timeout(300)

async def bsd3(pg):
    for _ in range(3): await pg.click(".sitebar .bsd")
    await pg.wait_for_timeout(500)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()

        # ---- סוכן רגיל: רואה כלום, והאירועים נרשמים בשקט ----
        ctx = await b.new_context(service_workers="block", viewport={"width":390,"height":800}, device_scale_factor=2, locale="he-IL")
        pg = await ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        await pg.route("https://www.gstatic.com/**", stub)
        await pg.goto(URL); await pg.wait_for_timeout(300)
        await agent_flow(pg)
        ok("agent: flow reached products", await pg.evaluate(active) == "4")
        ok("agent: admin button hidden", not await pg.is_visible("#admin-open"))
        txt = await pg.evaluate("document.body.innerText")
        ok("agent: no trace of log/admin text on screen", "יומן" not in txt and "נקודה חשובה" not in txt and "מזכירה" not in txt)
        evs = await pg.evaluate("window.__events.map(e=>e.data)")
        types = [e["type"] for e in evs]
        for t in ["session_start","flow_start","type_selected","type_changed","back","erp_opened","erp_dismissed","erp_selected","erp_changed","customer_done","product_selected","product_deselected","sub_selected","sub_changed","step_view"]:
            ok(f"logged: {t}", t in types)
        hes = {e["type"] for e in evs if e["hesitation"]}
        ok("hesitation flags: back/type change/erp change/dismiss/deselect/sub change",
           {"back","type_changed","erp_changed","erp_dismissed","product_deselected","sub_changed"} <= hes)
        ok("non-hesitation events not flagged", not any(e["hesitation"] for e in evs if e["type"] in ("session_start","type_selected","erp_selected","product_selected","customer_done")))
        last = evs[-1]
        ok("events carry customer context", last["customer"]["name"] == "לקוח בדיקה" and last["customer"]["erp"] == "priority")
        ok("one session id across the visit", len({e["sessionId"] for e in evs}) == 1)
        ok("agent identity recorded", evs[0]["agent"] == "קובי" and evs[0]["uid"] == "u1")
        # אין שום ממשק למנהל שאפשר להגיע אליו
        await pg.evaluate("document.getElementById('admin-open').click()"); await pg.wait_for_timeout(300)
        ok("agent: forcing the button does nothing", not await pg.is_visible("#admin-view"))
        for _ in range(3): await pg.click(".sitebar .bsd")
        await pg.wait_for_timeout(300)
        ok("agent: triple tap on bsd does nothing", not await pg.is_visible("#admin-view"))

        # ---- כשל בכתיבה לא עוצר את הסוכן ----
        c2 = await b.new_context(service_workers="block", viewport={"width":390,"height":800}); p2 = await c2.new_page()
        await p2.add_init_script("window.__denyWrites=true")
        await p2.route("https://www.gstatic.com/**", stub); await p2.goto(URL); await p2.wait_for_timeout(300)
        await agent_flow(p2)
        ok("write failures never block the agent", await p2.evaluate(active) == "4")

        # ---- מנהל ----
        c3 = await b.new_context(service_workers="block", viewport={"width":390,"height":844}, device_scale_factor=2, locale="he-IL")
        a = await c3.new_page(); aerr = []
        a.on("pageerror", lambda e: aerr.append(str(e)))
        await a.add_init_script("window.__email='kobi6855@gmail.com'")
        await a.route("https://www.gstatic.com/**", stub); await a.goto(URL); await a.wait_for_timeout(300)
        await agent_flow(a)
        ok("admin: no visible admin tab", not await a.is_visible("#admin-open"))
        await a.click(".sitebar .bsd"); await a.click(".sitebar .bsd"); await a.wait_for_timeout(300)
        ok("admin: two taps do not open", not await a.is_visible("#admin-view"))
        await a.wait_for_timeout(1300)
        for _ in range(3): await a.click(".sitebar .bsd")
        await a.wait_for_timeout(500)
        ok("admin: triple tap on bsd opens admin", await a.is_visible("#admin-view"))
        ok("admin view opens, app hides", await a.is_visible("#admin-view") and not await a.is_visible("#app-view"))
        ok("stats: 1 session", (await a.inner_text("#st-sessions")).strip() == "1")
        n_hes = int((await a.inner_text("#st-hes")).strip())
        ok("stats: hesitations counted (6)", n_hes == 6)
        ok("points tab is default and grouped by customer", await a.is_visible(".pt-card") and "לקוח בדיקה" in await a.inner_text(".pt-card"))
        await a.click('.atab[data-tab="sessions"]'); await a.wait_for_timeout(300)
        ok("session card shows agent and customer", "קובי" in await a.inner_text(".sess-head") and "לקוח בדיקה" in await a.inner_text(".sess-head"))
        await a.click(".sess-head"); await a.wait_for_timeout(300)
        tl = (await a.inner_text(".timeline")).replace("\u2068","").replace("\u2069","")
        for phrase in ["התחיל אפיון חדש","שינה סוג לקוח","שינה ERP: מ-SAP ל-Priority","סגר את רשימת ה-ERP בלי לבחור","ביטל סימון מוצר: DocRelay","Smadar Mobile: שינה מ-Pro ל-רגיל","נקודה חשובה"]:
            ok(f"timeline has: {phrase}", phrase in tl)
        await a.screenshot(path=f"{SP}/a_sessions.png", full_page=True)
        await a.click('.achip[data-f="hes"]'); await a.wait_for_timeout(250)
        ok("filter hesitations: session kept, 6 hesitation rows highlighted in full timeline", await a.locator(".sess").count() == 1 and await a.locator(".timeline .ev.hes").count() == 6)
        await a.click('.atab[data-tab="feed"]'); await a.wait_for_timeout(250)
        ok("feed: only hesitation events", await a.locator("#admin-list .ev").count() == 6)
        await a.screenshot(path=f"{SP}/a_feed.png", full_page=True)
        await a.click('.achip[data-f="err"]'); await a.wait_for_timeout(250)
        ok("errors filter: empty state", "אין אירועים" in await a.inner_text("#admin-list"))
        # אירוע חי חדש מופיע
        await a.click('.achip[data-f="all"]')
        before = await a.locator("#admin-list .ev").count()
        await a.evaluate("window.__events.push({id:'x',data:{type:'error',data:{message:'boom'},hesitation:false,clientTs:Date.now(),sessionId:'zz',customer:{},uid:'u9',agent:'דנה',ts:{toMillis:()=>Date.now()}}}); window.__notify()")
        await a.evaluate("document.querySelector('.achip[data-f=\"err\"]').click()"); await a.wait_for_timeout(250)
        ok("error event shows with message", "boom" in await a.inner_text("#admin-list"))
        await a.screenshot(path=f"{SP}/a_errors.png", full_page=True)
        # סינון לפי סוכן
        await a.click('.achip[data-f="all"]'); await a.wait_for_timeout(200)
        opts = await a.locator("#admin-agent option").all_inner_texts()
        ok("agent dropdown lists agents", "קובי" in opts and "דנה" in opts)
        await a.select_option("#admin-agent", index=opts.index("דנה")); await a.wait_for_timeout(200)
        ok("agent filter applies", await a.locator("#admin-list .ev").count() == 1)
        await a.click("#admin-back"); await a.wait_for_timeout(300)
        ok("back returns to app on products", await a.is_visible("#app-view") and await a.evaluate(active) == "4")
        ov = await a.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
        ok("no horizontal overflow (app)", not ov)
        # הרשאות: Firestore חוסם קריאה
        c4 = await b.new_context(service_workers="block", viewport={"width":390,"height":800}); d = await c4.new_page()
        await d.add_init_script("window.__email='kobi6855@gmail.com'; window.__denyRead=true")
        await d.route("https://www.gstatic.com/**", stub); await d.goto(URL); await d.wait_for_timeout(300)
        await d.click("#signin"); await d.wait_for_timeout(500)
        await bsd3(d); await d.wait_for_timeout(500)
        ok("permission denied shows a clear message", "אין הרשאה" in await d.inner_text("#admin-list"))
        # תבניות שליחה
        await bsd3(a); await a.wait_for_timeout(400)
        await a.click('.atab[data-tab="templates"]'); await a.wait_for_timeout(400)
        ok("templates tab shows preview", "אפיון התקנה" in await a.inner_text("#admin-list .preview"))
        await a.click('.preset:has-text("תמציתי")'); await a.wait_for_timeout(200)
        pv = await a.inner_text("#admin-list .preview")
        ok("short preset hides full spec", "האפיון המלא" not in pv and ("מנהל ה-API" in pv or "מנהל המיישמים" in pv))
        await a.fill('#admin-list input[type=text] >> nth=0', "boss@example.com"); await a.wait_for_timeout(200)
        ok("recipient shown in preview", "boss@example.com" in await a.inner_text("#admin-list .preview"))
        await a.click('#admin-list .cta'); await a.wait_for_timeout(400)
        ok("template saved to config", (await a.evaluate("window.__tpl||null")) is not None and (await a.evaluate("window.__tpl.to")) == "boss@example.com")
        await a.screenshot(path=f"{SP}/a_tpl.png", full_page=True)
        # יציאה מנקה
        await a.click("#admin-back"); await a.wait_for_timeout(300)
        await a.click('#nav .nv[data-nav="settings"], .nv[data-nav="settings"]'); await a.wait_for_timeout(300)
        await a.click("#signout"); await a.wait_for_timeout(300)
        ok("sign out hides admin view", not await a.is_visible("#admin-open") and not await a.is_visible("#admin-view"))
        # מסך צר
        c5 = await b.new_context(service_workers="block", viewport={"width":320,"height":568}); n = await c5.new_page()
        await n.add_init_script("window.__email='kobi6855@gmail.com'")
        await n.route("https://www.gstatic.com/**", stub); await n.goto(URL); await n.wait_for_timeout(300)
        await agent_flow(n); await bsd3(n); await n.wait_for_timeout(400)
        ok("320px: no horizontal overflow in admin", not await n.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth"))
        await n.screenshot(path=f"{SP}/a_narrow.png", full_page=True)
        print("errors:", errs, aerr)
        await b.close()
asyncio.run(main())

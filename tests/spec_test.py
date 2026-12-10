import asyncio, http.server, threading, functools, sys, json
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
ROOT="/home/claude/smart-intake"; SP="/tmp/claude-0/s/222425493625/scratchpad"
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8769),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
from stubs import stub
active="document.querySelector('.step.active')?.dataset.step"
res=[]
def ok(l,c): print(("PASS " if c else "FAIL ")+l); res.append(c)

async def start(pg, typ, erp):
    await pg.click(f'.choice[data-type="{typ}"]'); await pg.wait_for_timeout(1000)
    await pg.fill("#cust-name","חברת בדיקה"); await pg.fill("#cust-code","C77")
    await pg.click("#erp-btn"); await pg.wait_for_timeout(450); await pg.click(f'#erp-list .opt[data-id="{erp}"]'); await pg.wait_for_timeout(450)
    if erp=="sap": await pg.click('#erp-db .seg >> nth=0')
    await pg.click("#cust-next"); await pg.wait_for_timeout(500)
    await pg.click('.step[data-step="3"]'); await pg.wait_for_timeout(900)

async def qs(pg): return await pg.eval_on_selector_all("#qwin .qw-dots i","e=>e.map(x=>x.title)")
async def qhas(pg,q): return await pg.locator(f'#qwin .qw-dots i[data-q="{q}"]').count()
async def goto_q(pg,q):
    if await pg.locator(f'#sh-box .q[data-q="{q}"]').count(): return "#sh-box"
    for d in [1]*10+[-1]*10:
        if await pg.locator(f'#qwin .q[data-q="{q}"]').count(): return "#qwin"
        if d==1:
            if await pg.is_disabled("#qwin .qw-next"): continue
            cur=await pg.inner_text("#pcount")
            # לא עוברים מוצר בחיפוש
            if (await pg.inner_text("#qwin .qw-next"))!="הבא": continue
            await pg.click("#qwin .qw-next"); await pg.wait_for_timeout(350)
        else:
            if (await pg.inner_text("#qwin .qw-count")).startswith("שאלה 1 "): break
            await pg.click("#qwin .qw-prev"); await pg.wait_for_timeout(350)
    return "#qwin"
async def chip(pg, q, label):
    root=await goto_q(pg,q)
    await pg.locator(f'{root} .q[data-q="{q}"] .ch', has_text=label).first.click(); await pg.wait_for_timeout(500)
async def num(pg, q, n):
    await goto_q(pg,q)
    await pg.fill(f'#qwin .q[data-q="{q}"] .num', str(n)); await pg.press(f'#qwin .q[data-q="{q}"] .num',"Tab"); await pg.wait_for_timeout(150)
async def qnext(pg):
    start=(await pg.inner_text("#pcount"), await pg.evaluate("document.querySelector('.step.active, .step.on')?.dataset.step"))
    for _ in range(15):
        if not await pg.is_visible("#qwin"): break
        if (await pg.inner_text("#pcount"), await pg.evaluate("document.querySelector('.step.active, .step.on')?.dataset.step"))!=start: break
        if await pg.is_disabled("#qwin .qw-next"): return False
        await pg.click("#qwin .qw-next"); await pg.wait_for_timeout(450)
    await pg.wait_for_timeout(500); return True
async def blocked(pg):
    """המוצר לא גמור: מנסים להתקדם עד הסוף בלי לעבור מוצר"""
    for _ in range(12):
        if await pg.is_disabled("#qwin .qw-next"): return True
        if (await pg.inner_text("#qwin .qw-next"))!="הבא": return False
        await pg.click("#qwin .qw-next"); await pg.wait_for_timeout(350)
    return False

async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(service_workers="block", viewport={"width":390,"height":800},device_scale_factor=2,locale="he-IL")
        pg=await ctx.new_page(); errors=[]
        pg.on("pageerror",lambda e:errors.append(str(e)))
        pg.on("console",lambda m:errors.append(m.text) if m.type=="error" else None)
        pg.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
        await pg.route("https://www.gstatic.com/**",stub)
        await pg.goto("http://127.0.0.1:8769/index.html"); await pg.wait_for_timeout(400)
        await pg.click("#signin"); await pg.wait_for_timeout(600)

        # --- Priority לקוח חדש: SMADAR + Send To ERP + Smadar Mobile Pro + DocRelay
        await start(pg,"new","priority")
        ok("step 4", await pg.evaluate(active)=="4")
        ok("continue disabled with none", await pg.is_disabled("#prod-next"))
        for t in ["smadar","send2erp","docrelay"]: await pg.click(f'.tile[data-id="{t}"] .tbtn')
        await pg.click('.tile[data-id="smadarmobile"] .tbtn'); await pg.click('.tile[data-id="smadarmobile"] .seg[data-sub="pro"]')
        ok("continue enabled", not await pg.is_disabled("#prod-next"))
        await pg.screenshot(path=f"{SP}/n4_products.png")
        await pg.click("#prod-next"); await pg.wait_for_timeout(800)
        ok("step 5 SMADAR first", await pg.evaluate(active)=="5" and (await pg.inner_text("#ptitle"))=="SMADAR")
        ok("count 1/4", "1 מתוך 4" in await pg.inner_text("#pcount"))
        q=await qs(pg); print(q)
        ok("SMADAR priority qs: stations, barcode, conn, smartcard", q[0].startswith("כמה תחנות") and any("ברקוד" in x for x in q) and any("Priority" in x for x in q) and any("חתימות" in x for x in q))
        ok("next disabled", await blocked(pg))
        await num(pg,"stations",3); await chip(pg,"barcode","כן")
        ok("docs question appears after barcode yes", "באילו מסמכים?" in "".join(await qs(pg)))
        await chip(pg,"barcode_docs","חשבונית מס"); await chip(pg,"barcode_docs","תעודת משלוח")
        await chip(pg,"smartcard","כן"); await chip(pg,"conn","ה-API שלנו")
        ok("smartcard holders optional text", await qhas(pg,"smartcard_holders")==1)
        await pg.screenshot(path=f"{SP}/n5_smadar.png", full_page=True)
        ok("next enabled", not await blocked(pg))
        await qnext(pg)
        ok("Send To ERP: stations only, conn documented in SMADAR", (await pg.inner_text("#ptitle"))=="Send To ERP" and "כפי שתועד ב-SMADAR" in await pg.inner_text(".autos"))
        ok("no second conn question", await qhas(pg,"conn")==0)
        await num(pg,"stations",2); await qnext(pg)
        ok("Smadar Mobile", (await pg.inner_text("#ptitle"))=="Smadar Mobile")
        await goto_q(pg,"mode"); ok("mode preset Pro", await pg.locator('#qwin .q[data-q="mode"] .ch.on').inner_text()=="Pro")
        auto=await pg.inner_text(".autos"); ok("auto: Android + AI", "אנדרואיד" in auto and "AI" in auto)
        await num(pg,"drivers",5); await num(pg,"dispatchers",2); await chip(pg,"address_source","מכרטיס")
        await chip(pg,"docs","הזמנות")
        await goto_q(pg,"receive"); ok("receive preset scan", await pg.locator('#qwin .q[data-q="receive"] .ch.on').inner_text()=="הנהג סורק ברקוד")
        await chip(pg,"loading","כן")
        await goto_q(pg,"barcode_verify"); ok("verify question has no dk", await pg.locator('#qwin .q[data-q="barcode_verify"] .ch.dk').count()==0)
        ok("blocked until verification chosen", await blocked(pg))
        await chip(pg,"barcode_verify","הקרטון")
        await chip(pg,"trigger","מדפסת")
        ok("conn not asked for Mobile with printer", await qhas(pg,"conn")==0)
        await chip(pg,"trigger","כפתור הפעלה")
        await blocked(pg); ok("button trigger -> documented conn note", "כפי שתועד" in await pg.inner_text(".autos"))
        ok("next enabled mobile", not await blocked(pg))
        await qnext(pg)
        ok("DocRelay", (await pg.inner_text("#ptitle"))=="DocRelay" and "4 מתוך 4" in await pg.inner_text("#pcount"))
        await num(pg,"printers",4); await qnext(pg)
        ok("summary step 6", await pg.evaluate(active)=="6" and await pg.locator(".sum").count()==4)
        ok("finish blocked until SH", await pg.is_disabled("#finish"))
        await chip(pg,"sh","יש לשלוח")
        await pg.screenshot(path=f"{SP}/n6_summary.png", full_page=True)
        ok("finish enabled", not await pg.is_disabled("#finish"))
        await pg.click("#finish"); await pg.wait_for_timeout(800)
        ok("done step 7, status unsent", await pg.evaluate(active)=="7" and "עדיין לא נשלח" in await pg.inner_text("#done-status"))
        await pg.screenshot(path=f"{SP}/n7_done.png")
        specs=await pg.evaluate("Object.values(window.__specs)")
        ok("spec saved to cloud with status completed", len(specs)==1 and specs[0]["status"]=="completed" and specs[0]["uid"]=="u1")
        ok("badge shows 1", (await pg.inner_text("#nav-badge"))=="1")
        # mail text
        mail=await pg.evaluate("""()=>{const m=document.createElement('a');return null}""")
        # נבדוק את בניית הטקסט דרך הפונקציה
        txt=await pg.evaluate("""async()=>{const m=await import('./specs.js');const s=Object.values(window.__specs)[0];return m.buildSummary(s)}""")
        mb=txt["mailBody"]; print(mb)
        ok("manager: API open", "לפתוח ללקוח API" in mb)
        ok("manager: mobile workspace with 5/2", "נהגים 5" in mb and "סדרנים 2" in mb)
        ok("manager: DocRelay printers 4", "מדפסות: 4" in mb)
        ok("manager: SH to send", "קבצי ה-SH" in mb)
        ok("mail has full spec and link", "לקוח: חברת בדיקה" in mb and "תחנות: 3" in mb and "copy.html#" in mb)
        ok("no DocCycle line", "DocCycle" not in mb)
        await pg.click("#d-sent"); await pg.wait_for_timeout(400)
        ok("marked sent", "נשלח" == (await pg.inner_text("#done-status")).strip() and await pg.locator("#nav-badge.hidden").count()==1)

        # היסטוריה
        await pg.click('.nv[data-nav="history"]'); await pg.wait_for_timeout(300)
        ok("history lists spec as sent", await pg.locator(".hist").count()==1 and "נשלח" in await pg.inner_text(".hist .pill"))
        await pg.screenshot(path=f"{SP}/n8_history.png")
        await pg.click(".hist"); await pg.wait_for_timeout(500)
        ok("opening history opens done view", await pg.evaluate(active)=="7")
        # אפיון חדש -> לקוח קיים SAP
        await pg.click("#d-new"); await pg.wait_for_timeout(500)
        ok("new spec resets to step1", await pg.evaluate(active)=="1")
        await start(pg,"existing","sap")
        await pg.click('.tile[data-id="smadar"] .tbtn'); ok("DocRelay disabled on SAP", await pg.locator('.tile[data-id="docrelay"].off').count()==1 and await pg.locator('.tile[data-id="docrelay"] .tbtn').is_disabled())
        ok("SendToERP enabled on SAP", await pg.locator('.tile[data-id="send2erp"].off').count()==0)
        await pg.click('.tile[data-id="docserver"] .tbtn')
        await pg.click("#prod-next"); await pg.wait_for_timeout(800)
        q=await qs(pg); print(q)
        ok("existing: no server question for SMADAR", not any("השרת" in x for x in q))
        await num(pg,"stations",1); await chip(pg,"barcode","לא"); await chip(pg,"smartcard","לא")
        await blocked(pg); ok("existing: conn note", "לקוח קיים" in await pg.inner_text(".autos"))
        await qnext(pg)
        q=await qs(pg); print(q)
        ok("docserver: channels, attachments, docs, copy, source, signature", len(q)==7 and "לא סטנדרטי" in q[-1])
        await goto_q(pg,"channels"); ok("channels no dk", await pg.locator('#qwin .q[data-q="channels"] .ch.dk').count()==0)
        await chip(pg,"channels","WhatsApp"); await chip(pg,"attachments","כן"); await chip(pg,"docs","חשבונית מס"); await chip(pg,"copy_true","לא")
        await chip(pg,"contact_source","לא שדה סטנדרט")
        ok("nonstandard shows notes", await qhas(pg,"contact_notes")==1)
        await chip(pg,"signature_cloud","לא")
        ok("virtual printer auto for SAP", "מדפסת וירטואלית" in await pg.inner_text(".autos"))
        await qnext(pg)
        ok("existing SAP: summary has no SH", await pg.evaluate(active)=="6" and await pg.locator("#sh-box .q").count()==0 and not await pg.is_disabled("#finish"))
        # dk hesitation
        await pg.click("#back"); await pg.wait_for_timeout(700)
        await chip(pg,"signature_cloud","לא יודע")
        ok("dk accepted", not await blocked(pg))
        evs=await pg.evaluate("window.__events.map(e=>e.data)")
        ok("hesitation logged for dk", any(e["type"]=="answer_dk" and e["hesitation"] for e in evs))
        await qnext(pg)
        await pg.click("#finish"); await pg.wait_for_timeout(600)

        # לא נשלח: באנר ותזכורת
        await pg.click('.nv[data-nav="history"]'); await pg.click('[data-hf="completed"]'); await pg.wait_for_timeout(200)
        ok("history filter unsent shows 1", await pg.locator(".hist").count()==1)
        await pg.click(".hist"); await pg.wait_for_timeout(500)
        ok("opened spec shows step 7 without banner", await pg.locator("#banner.hidden").count()==1)
        await pg.click("#d-new"); await pg.wait_for_timeout(500)
        ok("banner on home about unsent", await pg.locator("#banner:not(.hidden)").count()==1 and "לא נשלח" in await pg.inner_text("#banner"))
        await pg.screenshot(path=f"{SP}/n9_banner.png")
        # settings
        await pg.click('.nv[data-nav="settings"]'); await pg.wait_for_timeout(300)
        ok("settings shows account", "agent@example.com" in await pg.inner_text("#set-email"))
        await pg.uncheck("#set-remind"); await pg.click('.nv[data-nav="history"]'); await pg.wait_for_timeout(200)
        ok("settings page closes on nav", not await pg.is_visible("#view-settings"))
        await pg.click('.nv[data-nav="contacts"]'); await pg.wait_for_timeout(200)
        ok("contacts page for agent", await pg.is_visible("#my-contacts .cl-items"))
        ok("banner hidden after reminders off", await pg.locator("#banner.hidden").count()==1)
        await pg.click('.nv[data-nav="settings"]'); await pg.screenshot(path=f"{SP}/n10_settings.png")
        # תזכורת אחרי שמגדירים עדכון ישן
        await pg.check("#set-remind")
        await pg.evaluate("""()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('si_specs_'));const l=JSON.parse(localStorage.getItem(k));l.forEach(s=>{if(s.status==='completed')s.updatedMs=Date.now()-3600000});localStorage.setItem(k,JSON.stringify(l));sessionStorage.removeItem('si_reminded');}""")
        await ctx.add_init_script("window.__stay=true"); await pg.reload(); await pg.wait_for_timeout(3000)
        ok("reminder toast for unsent", await pg.locator("#toast:not(.hidden)").count()==1 and "לא נשלח" in await pg.inner_text("#toast"))

        # כשל כתיבה לענן: האפיון נשאר מקומית
        await pg.evaluate("window.__denySpecWrites=true")
        await pg.click('.nv[data-nav="history"]'); await pg.wait_for_timeout(200)
        ok("history survives (local)", await pg.locator(".hist").count()>=2)
        ok("no JS errors", not [e for e in errors if "Failed to load resource" not in e]); print(errors)
        # רספונסיבי
        for w,hh,n in [(320,568,"s320"),(1280,800,"d1280")]:
            c2=await b.new_context(service_workers="block", viewport={"width":w,"height":hh},locale="he-IL"); p2=await c2.new_page()
            await p2.route("https://www.gstatic.com/**",stub); await p2.goto("http://127.0.0.1:8769/index.html"); await p2.wait_for_timeout(300)
            await p2.click("#signin"); await p2.wait_for_timeout(500)
            await start(p2,"new","priority")
            for t in ["smadar","docserver","doccycle"]: await p2.click(f'.tile[data-id="{t}"] .tbtn')
            await p2.screenshot(path=f"{SP}/r_{n}_prod.png")
            ov=await p2.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
            ok(f"{n} no overflow products", not ov)
            await p2.click('.tile[data-id="doccycle"] .seg[data-sub="cycle"]'); await p2.click("#prod-next"); await p2.wait_for_timeout(800)
            await p2.screenshot(path=f"{SP}/r_{n}_q.png")
            ov=await p2.evaluate("document.documentElement.scrollWidth>document.documentElement.clientWidth")
            ok(f"{n} no overflow questions", not ov)
        print("ALL PASS" if all(res) else "SOME FAIL")
        await b.close()
asyncio.run(main())

import asyncio, http.server, threading, functools, sys, json
sys.path.insert(0, "/home/claude/work")
from playwright.async_api import async_playwright
from stubs import stub
ROOT="/home/claude/smart-intake"
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory=ROOT); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8775),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
SPEC={"id":"t1","status":"completed","agent":"דנה","customer":{"type":"new","name":"לקוח","code":"","erp":"priority"},"products":["smadarmobile","docrelay","docserver"],"subs":{"smadarmobile":"pro"},"answers":{"smadarmobile":{"drivers":5,"dispatchers":1},"docrelay":{"printers":2},"docserver":{"channels":["sms"]},"__shared":{"conn":"api_ours","sh":"tosend"}}}
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":1280,"height":900},locale="he-IL")).new_page()
        errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.route("https://www.gstatic.com/**",stub); await pg.route("https://fonts.googleapis.com/**",lambda r:r.abort())
        await pg.goto("http://127.0.0.1:8775/index.html"); await pg.wait_for_timeout(400)
        await pg.click("#signin"); await pg.wait_for_timeout(500)
        r=await pg.evaluate("""async (spec)=>{const m=await import('./specs.js'); const s=m.buildSummary(spec); return {api:s.groups.api, impl:s.groups.impl, mails:s.mails}}""",SPEC)
        print("API lines:",r["api"]); print("IMPL lines:",r["impl"])
        print("API subject:",r["mails"]["api"]["subject"]); print("API body:\n"+r["mails"]["api"]["body"])
        print("IMPL body has no API line:", "API" not in r["mails"]["impl"]["body"].replace("DocRelay",""))
        print("ALL has both:", all(x in r["mails"]["all"]["body"] for x in r["api"]+r["impl"]))
        # done screen via history open
        await pg.evaluate("""async (spec)=>{const m=await import('./specs.js'); m.saveSpec({...spec,createdMs:Date.now(),updatedMs:Date.now(),step:7})}""",SPEC)
        await pg.click('#nav .nv[data-nav="history"]'); await pg.wait_for_timeout(400)
        await pg.click(".hist-row .hist"); await pg.wait_for_timeout(900)
        print("buttons visible api/impl/all:", await pg.is_visible("#d-mail-api"), await pg.is_visible("#d-mail-impl"), await pg.is_visible("#d-mail"), await pg.inner_text("#d-mail"))
        await pg.click("#d-prevbox summary"); await pg.click("#d-ptabs button >> nth=1"); await pg.wait_for_timeout(200)
        print("preview api tab:", (await pg.inner_text("#d-prev"))[:120].replace("\n"," | "))
        await pg.screenshot(path="split_done.png",full_page=True); print("errs",errs); await b.close()
asyncio.run(main())

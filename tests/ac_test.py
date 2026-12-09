import asyncio, http.server, threading, functools, sys
sys.path.insert(0, "/tmp/claude-0/s/222425493625/scratchpad")
from playwright.async_api import async_playwright
from stubs import stub
h=functools.partial(http.server.SimpleHTTPRequestHandler,directory="/home/claude/smart-intake"); h.log_message=lambda *a,**k:None
srv=http.server.ThreadingHTTPServer(("127.0.0.1",8781),h); threading.Thread(target=srv.serve_forever,daemon=True).start()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(service_workers="block", viewport={"width":1280,"height":800},locale="he-IL"); a=await c.new_page()
        errs=[]; a.on("pageerror",lambda e:errs.append(str(e)))
        await a.add_init_script("window.__email='kobi6855@gmail.com'")
        await a.route("https://www.gstatic.com/**",stub); await a.route("https://fonts.googleapis.com/**",lambda r:r.abort())
        await a.goto("http://127.0.0.1:8781/index.html"); await a.wait_for_timeout(400); await a.click("#signin"); await a.wait_for_timeout(600)
        await a.click("#admin-open"); await a.wait_for_timeout(400)
        await a.click('.atab[data-tab="contacts"]'); await a.wait_for_timeout(300)
        await a.set_input_files('.contacts input[type=file]', "/tmp/contacts.csv"); await a.wait_for_timeout(500)
        print("msg:", await a.inner_text(".contacts .save-msg"))
        print("rows:", await a.locator(".c-item").count(), await a.eval_on_selector_all(".c-item select","e=>e.map(x=>x.value)"))
        await a.click(".contacts .save-row .cta"); await a.wait_for_timeout(400)
        print("saved:", await a.inner_text(".contacts .save-msg"), await a.evaluate("JSON.stringify(window.__tpl)"))
        await a.screenshot(path="admin_contacts.png")
        print("errs",errs); await b.close()
asyncio.run(main())

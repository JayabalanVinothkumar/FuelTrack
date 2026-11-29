# Flow: log with the on-device companion, check cards/images, open editor, go to grid and back.
import json, sys
from playwright.sync_api import sync_playwright
URL = "http://localhost:8790/index.html?nosw"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width":393,"height":852}, device_scale_factor=3, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.click("text=2 idli & sambar"); pg.wait_for_timeout(2500)
    pg.screenshot(path="/tmp/s2_logged.png")
    pg.fill("textarea", "a filter coffee and 2 medu vada"); pg.keyboard.press("Enter"); pg.wait_for_timeout(3000)
    pg.screenshot(path="/tmp/s3_more.png")
    print("entries:", pg.evaluate("__ft.store.entries(__ft.threads.date).map(e=>e.name+' '+Math.round(e.amount)+e.unit+' '+Math.round(e.kcal))"))
    print("images:", pg.evaluate("Promise.all(__ft.store.entries(__ft.threads.date).map(e=>__ft.store.getImage(e.dish).then(r=>e.dish+':'+(r&&r.source))))"))
    print("errors:", errs)
    b.close()

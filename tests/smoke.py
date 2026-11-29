# Smoke test: load the app in an iPhone-sized Chromium, report errors, take screenshots.
import sys, json
from playwright.sync_api import sync_playwright
URL = "http://localhost:8790/index.html?nosw"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width":393,"height":852}, device_scale_factor=3, is_mobile=True, has_touch=True, user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: m.type in ("error","warning") and errs.append(m.type + ": " + m.text))
    pg.goto(URL); pg.wait_for_timeout(2500)
    pg.screenshot(path="/tmp/s1_empty.png")
    print("errors:", json.dumps(errs, indent=1)[:3000])
    b.close()

# Flow: log food, zoom out to the grid (frames mid-flight), tap a tile back, open editor.
from playwright.sync_api import sync_playwright
URL = "http://localhost:8790/index.html?nosw"
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width":393,"height":852}, device_scale_factor=3, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.goto(URL); pg.wait_for_timeout(1200)
    pg.screenshot(path="/tmp/g0_hello.png")
    # seed a few past days through the local companion
    for d, txt in [(-2,"2 dosa, sambar and filter coffee"),(-1,"chicken biryani, raita and a buttermilk"),(0,"2 idli and sambar"),(0,"filter coffee and 2 medu vada")]:
        pg.evaluate(f"""async()=>{{ const d=new Date(); d.setDate(d.getDate()+({d})); const ds=d.toISOString().slice(0,10); await __ft.agent.send(ds,{{text:"{txt}"}}); }}""")
        pg.wait_for_timeout(300)
    pg.wait_for_timeout(1500)
    pg.screenshot(path="/tmp/g1_thread.png")
    pg.evaluate("window.__p = __ft.toGrid({x:34,y:40}); 0")
    for i,t in enumerate([90,180,300,520]):
        pg.wait_for_timeout(t if i==0 else t-[90,180,300,520][i-1]); pg.screenshot(path=f"/tmp/g2_fly{i}.png")
    pg.wait_for_timeout(1200); pg.screenshot(path="/tmp/g3_grid.png"); print("after:", pg.evaluate("[document.getElementById('threadLayer').style.visibility, document.getElementById('grid').className]"))
    # tap a tile from yesterday -> back to that day's thread
    tiles = pg.locator("#grid .gtiles .tile"); print("grid tiles:", tiles.count())
    tiles.nth(2).click(); pg.wait_for_timeout(220); pg.screenshot(path="/tmp/g4_back_mid.png")
    pg.wait_for_timeout(1300); pg.screenshot(path="/tmp/g5_back.png")
    print("thread date:", pg.evaluate("__ft.threads.date"))
    # open editor from a card
    pg.locator(".page:not([style*='hidden']) .fcard").first.click(); pg.wait_for_timeout(260); pg.screenshot(path="/tmp/g6_sheet_mid.png")
    pg.wait_for_timeout(900); pg.screenshot(path="/tmp/g7_sheet.png")
    print("errors:", errs)
    b.close()

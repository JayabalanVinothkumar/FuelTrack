# Gestures with synthetic multi-touch pointer events: day swipe, pinch thread->grid (scrub + release), pinch grid->thread.
from playwright.sync_api import sync_playwright
JS = """() => {
window.__touch = (el, pts) => { // pts: [{id,x,y,type}]
  for (const p of pts) el.dispatchEvent(new PointerEvent(p.type, {pointerId:p.id, clientX:p.x, clientY:p.y, pointerType:'touch', bubbles:true, isPrimary:p.id===1}));
}; }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    pg = b.new_context(viewport={"width":393,"height":852}, device_scale_factor=3, is_mobile=True, has_touch=True).new_page()
    errs=[]; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto("http://localhost:8790/index.html?nosw"); pg.wait_for_timeout(800); pg.evaluate(JS)
    for d, txt in [(-1,"chicken biryani and raita"),(0,"2 idli and sambar"),(0,"filter coffee")]:
        pg.evaluate(f"""async()=>{{ const d=new Date(); d.setDate(d.getDate()+({d})); await __ft.agent.send(d.toISOString().slice(0,10),{{text:"{txt}"}}); }}"""); pg.wait_for_timeout(200)
    pg.wait_for_timeout(800)
    # --- swipe right -> yesterday
    pg.evaluate("""async()=>{ const el=document.getElementById('pager'); __touch(el,[{id:1,x:60,y:500,type:'pointerdown'}]);
       for(let i=1;i<=10;i++){ await new Promise(r=>setTimeout(r,16)); __touch(el,[{id:1,x:60+i*24,y:502,type:'pointermove'}]); } __touch(el,[{id:1,x:300,y:502,type:'pointerup'}]); }""")
    pg.wait_for_timeout(120); pg.screenshot(path="/tmp/k0_swipe_mid.png"); pg.wait_for_timeout(900)
    print("after swipe right:", pg.evaluate("__ft.threads.date"), pg.inner_text(".datepill .t"))
    pg.screenshot(path="/tmp/k1_yesterday.png")
    # --- swipe left past today -> rubber band, stays
    pg.evaluate("""async()=>{ const el=document.getElementById('pager'); __touch(el,[{id:1,x:330,y:500,type:'pointerdown'}]);
       for(let i=1;i<=10;i++){ await new Promise(r=>setTimeout(r,16)); __touch(el,[{id:1,x:330-i*26,y:500,type:'pointermove'}]); } __touch(el,[{id:1,x:70,y:500,type:'pointerup'}]); }""")
    pg.wait_for_timeout(900)
    pg.evaluate("""async()=>{ const el=document.getElementById('pager'); __touch(el,[{id:1,x:330,y:500,type:'pointerdown'}]);
       for(let i=1;i<=10;i++){ await new Promise(r=>setTimeout(r,16)); __touch(el,[{id:1,x:330-i*26,y:500,type:'pointermove'}]); } window.__rb = document.querySelector('#pager .track').style.transform; __touch(el,[{id:1,x:70,y:500,type:'pointerup'}]); }""")
    pg.wait_for_timeout(900)
    print("back to today, then rubber band at future:", pg.evaluate("__ft.threads.date"), pg.evaluate("window.__rb"))
    # --- pinch in on thread: scrub halfway, screenshot, then release
    pg.evaluate("""async()=>{ const el=document.getElementById('pager'); __touch(el,[{id:1,x:110,y:420,type:'pointerdown'},{id:2,x:290,y:520,type:'pointerdown'}]);
       for(let i=1;i<=8;i++){ await new Promise(r=>setTimeout(r,16)); __touch(el,[{id:1,x:110+i*7,y:420+i*4,type:'pointermove'},{id:2,x:290-i*7,y:520-i*4,type:'pointermove'}]); } }""")
    pg.wait_for_timeout(60); pg.screenshot(path="/tmp/k2_pinch_scrub.png")
    print("scrub progress:", pg.evaluate("document.getElementById('gridLayer').style.opacity"))
    pg.evaluate("""()=>{ const el=document.getElementById('pager'); __touch(el,[{id:2,x:234,y:488,type:'pointerup'}]); __touch(el,[{id:1,x:166,y:452,type:'pointerup'}]); }""")
    pg.wait_for_timeout(1500); pg.screenshot(path="/tmp/k3_grid.png")
    print("view after release:", pg.evaluate("document.getElementById('threadLayer').style.visibility"), pg.evaluate("document.getElementById('grid').className"))
    # --- pinch out on grid -> back to thread
    pg.evaluate("""async()=>{ const el=document.querySelector('#grid .gscroll'); __touch(el,[{id:1,x:170,y:450,type:'pointerdown'},{id:2,x:230,y:490,type:'pointerdown'}]);
       for(let i=1;i<=8;i++){ await new Promise(r=>setTimeout(r,16)); __touch(el,[{id:1,x:170-i*12,y:450-i*8,type:'pointermove'},{id:2,x:230+i*12,y:490+i*8,type:'pointermove'}]); }
       await new Promise(r=>setTimeout(r,16)); __touch(el,[{id:1,x:74,y:386,type:'pointerup'},{id:2,x:326,y:554,type:'pointerup'}]); }""")
    pg.wait_for_timeout(160); pg.screenshot(path="/tmp/k4_back_mid.png"); pg.wait_for_timeout(1300)
    print("after pinch out:", pg.evaluate("document.getElementById('threadLayer').style.visibility || 'visible'"), pg.evaluate("document.getElementById('gridLayer').style.visibility"))
    pg.screenshot(path="/tmp/k5_thread.png")
    print("errors:", errs); b.close()

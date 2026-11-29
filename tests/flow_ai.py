# Flow: the AI companion with simulated Gemini streaming + tool calls, and image generation
# (OpenAI transparent PNG + Cloudflare white-background JPEG that the app cuts out).
import json, base64, io
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFilter

def food_png(transparent):
    W = 1024
    im = Image.new("RGBA", (W, W), (0,0,0,0) if transparent else (255,255,255,255))
    d = ImageDraw.Draw(im)
    if not transparent:  # soft grey cast shadow the matte must remove
        sh = Image.new("RGBA", (W, W), (0,0,0,0)); ImageDraw.Draw(sh).ellipse([260,640,780,760], fill=(120,120,120,120)); im = Image.alpha_composite(im, sh.filter(ImageFilter.GaussianBlur(25))); d = ImageDraw.Draw(im)
    d.ellipse([230,380,800,700], fill=(40,38,36,255))            # dark bowl
    d.ellipse([260,360,770,560], fill=(214,120,48,255))           # curry surface
    for x,y in [(380,430),(520,400),(600,470),(450,500)]: d.ellipse([x,y,x+60,y+40], fill=(250,220,170,255))
    buf = io.BytesIO(); im.convert("RGBA" if transparent else "RGB").save(buf, "PNG" if transparent else "JPEG"); return base64.b64encode(buf.getvalue()).decode()

PNG_T, JPG_W = food_png(True), food_png(False)

def sse(events): return "".join("data: " + json.dumps(e) + "\n\n" for e in events)
calls = {"n": 0}
def gemini(route):
    body = json.loads(route.request.post_data)
    last = body["contents"][-1]["parts"]
    calls["n"] += 1
    if any("functionResponse" in p for p in last):
        names = [p["functionResponse"]["name"] for p in last]
        if "search_foods" in names:   # second round: log using ids from search
            ev = [{"candidates":[{"content":{"parts":[{"functionCall":{"name":"log_food","args":{"meal":"Lunch","items":[{"name":"Chettinad chicken","food_id":"f-chettinad-chicken","amount":200},{"name":"Parotta","food_id":"f-parotta","amount":180}]}}}]}}]}]
        else:
            words = "Lovely! Logged Chettinad chicken with 2 parottas — about 950 kcal. You still have 408 kcal left today, so a light dinner would round it off nicely.".split(" ")
            ev = [{"candidates":[{"content":{"parts":[{"text": w + " "}]}}]} for w in words]
    else:
        ev = [{"candidates":[{"content":{"parts":[{"text":"Ooh, Chettinad! "}]}}]},
              {"candidates":[{"content":{"parts":[{"functionCall":{"name":"search_foods","args":{"query":"chettinad chicken"}}},{"functionCall":{"name":"search_foods","args":{"query":"parotta"}}}]}}]}]
    route.fulfill(status=200, headers={"content-type":"text/event-stream","access-control-allow-origin":"*"}, body=sse(ev))
def openai(route):
    route.fulfill(status=200, headers={"content-type":"application/json","access-control-allow-origin":"*"}, body=json.dumps({"data":[{"b64_json":PNG_T}]}))
def relay(route):
    route.fulfill(status=200, headers={"content-type":"application/json","access-control-allow-origin":"*"}, body=json.dumps({"image":JPG_W}))

with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=swiftshader","--enable-webgl","--ignore-gpu-blocklist"])
    ctx = b.new_context(viewport={"width":393,"height":852}, device_scale_factor=3, is_mobile=True, has_touch=True)
    pg = ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
    pg.route("https://generativelanguage.googleapis.com/**", gemini)
    pg.route("https://api.openai.com/**", lambda r: (pg.wait_for_timeout(1400), openai(r)))
    pg.route("https://relay.test/**", lambda r: (pg.wait_for_timeout(1400), relay(r)))
    pg.goto("http://localhost:8790/index.html?nosw"); pg.wait_for_timeout(800)
    pg.evaluate("__ft.store.setSettings({geminiKey:'AIzaTEST', openaiKey:'sk-test', name:'VJ'})")
    pg.fill("textarea", "chettinad chicken with 2 parotta for lunch"); pg.keyboard.press("Enter")
    for i, t in enumerate([350, 900, 1700, 2600, 4200]):
        pg.wait_for_timeout(t - ([0,350,900,1700,2600][i])); pg.screenshot(path=f"/tmp/a{i}.png")
    print("gemini calls:", calls["n"])
    print("entries:", pg.evaluate("__ft.store.entries(__ft.threads.date).map(e=>e.name+' '+e.amount+e.unit+' '+Math.round(e.kcal))"))
    print("images:", pg.evaluate("Promise.all(__ft.store.entries(__ft.threads.date).map(e=>__ft.store.getImage(e.dish).then(r=>e.dish+':'+(r&&r.source))))"))
    # Cloudflare path (no OpenAI key) -> matte
    pg.evaluate("__ft.store.setSettings({openaiKey:'', relayUrl:'https://relay.test', relayKey:'pw'})")
    pg.evaluate("import('./src/ai/images.js').then(m=>m.regenerate('parotta','Parotta'))"); pg.wait_for_timeout(2600)
    print("parotta after relay:", pg.evaluate("__ft.store.getImage('parotta').then(r=>r.source)"))
    alpha = pg.evaluate("""__ft.store.getImage('parotta').then(r=>new Promise(res=>{const i=new Image(); i.onload=()=>{const c=document.createElement('canvas'); c.width=i.width; c.height=i.height; const g=c.getContext('2d'); g.drawImage(i,0,0); const d=g.getImageData(0,0,c.width,c.height).data; let t=0,o=0; for(let k=3;k<d.length;k+=4){ if(d[k]<10)t++; else if(d[k]>245)o++; } res({w:c.width, transparentPct:Math.round(t*100/(d.length/4)), opaquePct:Math.round(o*100/(d.length/4))}); }; i.src=r.url; }))""")
    print("matte result:", alpha)
    pg.screenshot(path="/tmp/a5.png")
    print("errors:", errs)
    b.close()

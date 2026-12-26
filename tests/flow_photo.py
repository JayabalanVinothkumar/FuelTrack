# Flow: Plate's camera button with a simulated Gemini. Serve the repository root on port 8791 first (PORT overrides it).
# All three phone sizes by default; pass one to run it alone: python3 tests/flow_photo.py 393x852
import json, os, sys
from io import BytesIO
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

URL = f"http://localhost:{os.environ.get('PORT', 8791)}/plate.html?nosw&demo=reset"
im = Image.new("RGB", (1600, 1200), (52, 110, 60)); d = ImageDraw.Draw(im)
d.ellipse([350, 150, 1250, 1050], fill=(225, 228, 226)); d.ellipse([520, 330, 860, 640], fill=(250, 246, 232)); d.ellipse([800, 560, 1080, 830], fill=(205, 120, 40))
buf = BytesIO(); im.save(buf, "JPEG"); SHOT = {"name": "meal.jpg", "mimeType": "image/jpeg", "buffer": buf.getvalue()}
mode = {"v": "ok"}; seen = {"image": 0}; held = []
CORS = {"access-control-allow-origin": "*"}

def gemini(route):
    if mode["v"] == "hold": held.append(route); return
    if mode["v"] == "busy": return route.fulfill(status=503, headers=CORS, body="{}")
    if mode["v"] == "rejected": return route.fulfill(status=403, headers=CORS, body="{}")
    last = json.loads(route.request.post_data)["contents"][-1]["parts"]
    seen["image"] += any("inline_data" in p for p in last)
    if mode["v"] == "nofood": parts = [{"text": "That looks like a desk, not a meal. Try again with your plate in the picture."}]
    elif any("functionResponse" in p for p in last): parts = [{"text": "Logged 2 idli, sambar and lemon rice. I wasn't sure how big the rice portion was."}]
    else: parts = [{"functionCall": {"name": "log_food", "args": {"items": [
        {"name": "Idli", "food_id": "f-idli", "amount": 80}, {"name": "Sambar", "food_id": "f-sambar", "amount": 200},
        {"name": "Lemon rice", "amount": 180, "unit": "g", "kcal": 310, "protein": 6, "carbs": 52, "fat": 9}]}}}]
    route.fulfill(status=200, headers={**CORS, "content-type": "text/event-stream"}, body="data: " + json.dumps({"candidates": [{"content": {"parts": parts}}]}) + "\n\n")

def check(name, ok):
    print("ok  " if ok else "FAIL", name)
    if not ok: fails.append(name)

fails = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for w, hgt in [tuple(map(int, a.split("x"))) for a in sys.argv[1:] or ["393x852", "375x667", "320x568"]]:
        print(f"--- {w}x{hgt}"); held.clear(); seen["image"] = 0
        pg = b.new_context(viewport={"width": w, "height": hgt}, device_scale_factor=2, is_mobile=True, has_touch=True).new_page()
        errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.route("https://generativelanguage.googleapis.com/**", gemini)
        pg.goto(URL); pg.wait_for_timeout(900)
        shot = lambda n: (pg.wait_for_timeout(700), pg.screenshot(path=f"/tmp/photo-{w}-{n}.png"))
        count = lambda: pg.evaluate("__plate.store.entries(__plate.S.date).length")
        msgs = lambda: pg.evaluate("__plate.store.messages(__plate.S.date).length")
        title = lambda: pg.inner_text(".phtitle")
        def snap():
            with pg.expect_file_chooser() as fc: pg.click(".cam")
            fc.value.set_files(SHOT)
        shot("0-day"); n0 = count()
        boxes = [pg.locator(s).bounding_box() for s in (".field", ".cam", ".water", ".exer")]
        check("buttons don't overlap", all(a["x"] + a["width"] <= c["x"] for a, c in zip(boxes, boxes[1:])))
        pg.click(".cam"); shot("1-setup"); check("asks for a key first", "AI key" in title())
        pg.click(".pphoto .close")
        pg.evaluate("__plate.store.setSettings({geminiKey:'AIzaTEST'})")

        mode["v"] = "ok"; snap(); pg.wait_for_selector(".pphoto[data-state=done]"); shot("2-done")
        check("photo reached the AI", seen["image"] == 1); check("three foods added", count() == n0 + 3 and title() == "Added 3 foods")
        pg.click(".phbtns .grey"); shot("3-undo"); check("remove", count() == n0)
        f, u, c = [pg.locator(s).bounding_box() for s in (".field", ".undo", ".cam")]
        check("undo fits", f["x"] + f["width"] <= u["x"] and u["x"] + u["width"] <= c["x"])
        pg.click(".undo"); check("undo of remove", count() == n0 + 3)

        mode["v"] = "ok"; snap(); pg.wait_for_selector(".pphoto[data-state=done]"); pg.locator(".phrows .row").nth(2).click(); pg.wait_for_timeout(600)
        check("tap a food to change it", pg.evaluate("__plate.S.sheet") == "edit" and pg.inner_text(".fname") == "Lemon rice"); pg.click(".brem"); pg.wait_for_timeout(600)
        check("changed food removed", count() == n0 + 5)

        n1 = count(); mode["v"] = "hold"; snap(); shot("4-working"); pg.click(".pphoto .close"); shot("5-busy")
        check("spinner on the button", pg.locator(".cam.busy").count() == 1)
        mode["v"] = "ok"; [gemini(r) for r in held]; pg.wait_for_selector(".has-undo"); pg.wait_for_timeout(300)
        check("lands after closing", count() == n1 + 3 and pg.evaluate("__plate.S.sheet") is None)
        pg.click(".undo"); check("undo of a photo", count() == n1)

        m1 = msgs(); mode["v"] = "busy"; snap(); pg.wait_for_selector(".pphoto[data-state=failed]"); shot("6-failed"); check("says it failed", "Couldn't" in title() and count() == n1)
        mode["v"] = "ok"; pg.click(".phbtns .main"); pg.wait_for_selector(".pphoto[data-state=done]"); check("try again keeps the photo, one chat pair", count() == n1 + 3 and msgs() == m1 + 2)
        pg.click(".phbtns .main")
        mode["v"] = "nofood"; snap(); pg.wait_for_selector(".pphoto[data-state=failed]"); shot("7-nofood"); check("no food in the picture", title() == "No food added")
        pg.click(".pphoto .close"); mode["v"] = "rejected"; snap(); pg.wait_for_selector(".pphoto[data-state=failed]"); check("rejected key", "rejected" in pg.inner_text(".phsub"))
        pg.click(".pphoto .close"); pg.evaluate("__plate.store.kv.set('settings',{geminiKey:'x'})")
        with pg.expect_file_chooser() as fc: pg.click(".cam")
        fc.value.set_files({"name": "x.jpg", "mimeType": "image/jpeg", "buffer": b"nope"}); pg.wait_for_selector(".pphoto[data-state=failed]"); check("broken picture", "opened" in title())
        pg.click(".pphoto .close"); pg.wait_for_timeout(600)
        check("closed cleanly", pg.evaluate("__plate.S.photo") is None); check("no page errors " + str(errs), not errs)
    b.close()
raise SystemExit(1 if fails else 0)

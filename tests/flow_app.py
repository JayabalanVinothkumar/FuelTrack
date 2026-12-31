# Flow: the main app (index.html). Serve the repository root on port 8791 first (PORT overrides it).
# Parts: home, add, scan, barcode, progress, activity, setup. All parts on all sizes by default: python3 tests/flow_app.py scan 393x852 reduced
# The AI and Open Food Facts are stand-ins, and the camera is Chromium's fake one showing a drawn barcode.
import json, os, sys, tempfile
from io import BytesIO
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

BASE = f"http://localhost:{os.environ.get('PORT', 8791)}/index.html?nosw"
DEMO = "&demo=reset&now=2026-12-26T12:30"
ARGS = sys.argv[1:]
SIZES = [tuple(map(int, a.split("x"))) for a in ARGS if "x" in a and a[0].isdigit()] or [(393, 852), (320, 568)]
fails = []
CODE = "4006381333931"
def ean(code):
    L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"]; G = [x[::-1].translate(str.maketrans("01", "10")) for x in L]; R = [x.translate(str.maketrans("01", "10")) for x in L]
    par = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"][int(code[0])]
    bits = "101" + "".join((L if p == "L" else G)[int(d)] for d, p in zip(code[1:7], par)) + "01010" + "".join(R[int(d)] for d in code[7:]) + "101"
    im = Image.new("RGB", (640, 480), "white"); d = ImageDraw.Draw(im)
    for i, b in enumerate(bits):
        if b == "1": d.rectangle([130 + i * 4, 150, 133 + i * 4, 330], fill="black")
    return im
def jpg(im): b = BytesIO(); im.save(b, "JPEG", quality=92); return b.getvalue()
FILM = os.path.join(tempfile.mkdtemp(), "cam.mjpeg"); open(FILM, "wb").write(jpg(ean(CODE)) * 5)
SHOT = {"name": "meal.jpg", "mimeType": "image/jpeg", "buffer": jpg(Image.new("RGB", (1200, 900), (90, 120, 70)))}

mode = {"v": "ok"}; held = []; CORS = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}
MEAL = {"title": "idli plate", "sure": 88, "items": [
    {"name": "Idli", "amount": 80, "unit": "g", "portion": "2 pieces", "kcal": 999, "protein": 1, "carbs": 1, "fat": 1, "x": 30, "y": 40},
    {"name": "Tomato relish", "amount": 50, "unit": "g", "kcal": 60, "protein": 1, "carbs": 8, "fat": 3, "x": 31, "y": 41, "check": True}]}
def gemini(route):
    m = mode["v"]
    if m == "hold": held.append(route); return
    if m == "busy": return route.fulfill(status=503, headers=CORS, body="{}")
    tool = json.loads(route.request.post_data)["tools"][0]["functionDeclarations"][0]["name"]
    args = {"found": True, "name": "Hafer", "unit": "g", "kcal": 370, "protein": 13, "carbs": 59, "fat": 7, "serving": 50} if tool == "report_label" else {"title": "x", "sure": 0, "items": []} if m == "none" else MEAL
    part = {"text": "Here you go: " + json.dumps(args)} if m == "text" else {"functionCall": {"name": tool, "args": args}}
    route.fulfill(status=200, headers={**CORS, "content-type": "text/event-stream"}, body="data: " + json.dumps({"candidates": [{"content": {"parts": [part]}}]}) + "\n\n")
def off(route):
    if CODE in route.request.url: return route.fulfill(status=200, headers=CORS, json={"product": {"product_name": "Oat bar", "brands": "Acme", "nutriments": {"energy-kcal_100g": 400, "proteins_100g": 10, "carbohydrates_100g": 60, "fat_100g": 12}, "serving_quantity": 40, "serving_size": "40 g"}})
    route.fulfill(status=404, headers=CORS, json={})

class Page:
    def __init__(s, b, w, h, query, camera=True):
        s.c = b.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, reduced_motion="reduce" if "reduced" in ARGS else "no-preference", permissions=["camera"] if camera else [])
        if not camera: s.c.add_init_script("navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('no', 'NotAllowedError') }")
        s.p = s.c.new_page(); s.p.set_default_timeout(6000); s.errs = []; s.t = f"{w}x{h} "
        s.p.on("pageerror", lambda e: s.errs.append(str(e))); s.p.route("https://generativelanguage.googleapis.com/**", gemini); s.p.route("https://world.openfoodfacts.org/**", off); s.p.goto(BASE + query); s.wait(1000)
    def wait(s, ms=600): s.p.wait_for_timeout(ms)
    def check(s, name, ok):
        print("ok  " if ok else "FAIL", s.t + name)
        if not ok: fails.append(s.t + name)
    def btn(s, n): return s.p.get_by_role("button", name=n, exact=True)
    def tab(s, n): s.p.locator(".tabs").get_by_role("button", name=n, exact=True).tap(); s.wait()
    def js(s, code): return s.p.evaluate("async () => { const store = await import('/studio/src/core/store.js'), life = await import('/studio/src/core/life.js'); return (" + code + ") }")
    def eaten(s): return int(s.p.locator("#view-today .bigline .roll").get_attribute("aria-label").replace(",", ""))
    def plus(s): s.btn("Add food or exercise").tap(); s.wait()
    def fits(s, sel): return s.p.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth}", sel)
    def end(s):
        s.check("nothing sticks out sideways", s.p.evaluate("[...document.querySelectorAll('.view,.sheet,.layer .paper')].every(v=>v.scrollWidth<=v.clientWidth+1)"))
        s.check("page has not moved", s.p.evaluate("document.querySelector('#app').scrollTop===0 && document.scrollingElement.scrollTop===0"))
        s.check("no errors " + "; ".join(s.errs), not s.errs); s.c.close()

def home(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.check("eaten so far", s.eaten() == 428)
    s.btn("Left").tap(); s.wait(300); s.check("left", s.eaten() == 1672); s.btn("Eaten").tap()
    s.btn("View breakdown").tap(); s.wait(); s.check("breakdown", p.get_by_text("% of your calories").count() == 3); s.btn("Close").tap(); s.wait()
    s.check("four foods, newest first", p.locator(".ate").count() == 4 and "Milk tea" in p.locator(".ate").first.inner_text())
    p.locator(".ate").nth(2).tap(); s.wait(); s.btn("More").tap(); s.btn("Save").tap(); s.wait(); s.check("change an amount", s.eaten() == 455)
    s.btn("Undo").tap(); s.wait(); s.check("undo", s.eaten() == 428)
    p.locator(".ate").first.tap(); s.wait(); s.btn("Remove").tap(); s.wait(); s.check("remove", p.locator(".ate").count() == 3); s.btn("Undo").tap(); s.wait()
    p.locator(".days [data-d='2026-12-24']").tap(); s.wait(); n = s.js("store.entries('2026-12-24').length"); s.check("another day", p.locator(".ate").count() == n and n > 4)
    s.btn("One glass more").tap(); s.wait(300); s.check("water on that day", s.js("[life.dayInfo('2026-12-24').water, life.dayInfo('2026-12-26').water]") == [1, 0])
    s.plus(); s.check("the sheet names the day", "24 Dec" in p.locator(".sheet").inner_text()); s.btn("Log exercise").last.tap(); s.wait(); s.btn("Add 30 min").tap(); s.wait(); s.check("exercise on that day", s.js("[life.burned('2026-12-24') > 0, life.burned('2026-12-26')]") == [True, 0])
    s.check("tomorrow is closed", p.locator(".days [data-d='2026-12-27']").is_disabled()); s.tab("Home"); s.check("Home goes back to today", s.eaten() == 428); s.end()

def add(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.plus(); s.check("sheet fits", s.fits(".sheet .ways3")); s.btn("Saved foods").tap(); s.wait(); s.btn("Add Chicken 65").tap(); s.wait(1300); s.check("saved foods", s.eaten() == 818)
    s.plus(); p.locator(".sheet").get_by_role("button", name="Search foods").tap(); s.wait(); p.locator("#find").fill("lemon rice"); s.wait(200); s.btn("Add Lemon rice").tap(); s.wait(1300); s.check("search and add", s.eaten() == 1148)
    s.btn("Clear search").tap(); s.btn("Just calories").tap(); s.wait(); s.btn("Add 250 kcal to lunch").tap(); s.wait(); s.check("just calories", s.eaten() == 1398)
    s.btn("Fill a leaf").tap(); s.wait(); s.check("leaf page fits", s.fits(".sheet .go-btn"))
    for f in ("Idli, 53 kcal", "Sambar, 156 kcal", "Idli, 53 kcal"): s.btn(f).tap()
    s.wait(); s.btn("Add 262 kcal to lunch").tap(); s.wait(2600); s.check("a leaf of two dishes", s.eaten() == 1660 and p.locator("#view-today.on").count() == 1)
    s.btn("Search foods").first.tap(); s.wait(); s.btn("Idli, 53 kcal. Choose the amount").tap(); s.wait(); g = p.locator(".grab").bounding_box(); p.mouse.move(w / 2, g["y"] + 10); p.mouse.down(); p.mouse.move(w / 2, g["y"] + 160, steps=4); p.mouse.move(w / 2, g["y"] + 330, steps=4); p.mouse.up(); s.wait()
    s.check("pulling the sheet down closes it", p.locator(".sheet.on").count() == 0); s.end()

def scan(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; mode["v"] = "ok"; n = lambda: s.js("store.entries('2026-12-26').length"); start = n(); shoot = p.locator(".shoot"); meal = p.locator(".layer.meal.on")
    def cam(): s.plus(); p.locator(".scancard").tap(); s.wait(900)
    cam(); s.check("asks for a key first", p.get_by_text("needs an AI key").count() == 1); p.keyboard.press("Escape"); s.wait(); s.js("store.setSettings({ geminiKey: 'AIzaTEST' })")
    cam(); s.check("camera picture", p.evaluate("document.querySelector('.lens video').videoWidth") > 0); s.check("controls fit", s.fits(".shoot") and s.fits(".keys")); shoot.tap(); p.locator(".chip2").first.wait_for(); s.wait(500)
    s.check("name tags apart", p.evaluate("(()=>{const [a,b]=[...document.querySelectorAll('.chip2')].map(x=>x.getBoundingClientRect());return !b||Math.abs(a.top-b.top)>=20||a.right<b.left||b.right<a.left})()"))
    meal.wait_for(); s.wait(); s.check("nothing logged yet", n() == start); s.check("the app's own numbers for a dish it knows", "106 kcal" in p.locator(".ingr").first.inner_text()); s.check("flags what to check", p.locator(".check").count() == 1); s.check("buttons fit", s.fits(".meal .go-btn"))
    p.locator(".ingr").nth(1).tap(); s.wait(); s.btn("Remove").tap(); s.wait(); s.btn("Add an ingredient").tap(); s.wait(); p.locator(".sheet input").fill("sambar"); s.wait(200); p.locator(".tallhits .line").first.tap(); s.wait(); s.check("remove one, add one", p.locator(".ingr").count() == 2)
    s.btn("More servings").tap(); s.btn("More servings").tap(); k = s.p.locator(".framed .roll").get_attribute("aria-label"); s.btn("Fewer servings").tap(); s.btn("Fewer servings").tap()
    one = int(p.locator(".framed .roll").get_attribute("aria-label")); s.check(f"two servings {one} {k}", abs(int(k) - 2 * one) <= 1); p.locator(".meal .go-btn").tap(); s.wait(1600)
    e = s.js("(({name, kcal, items, photo, meal}) => [name, Math.round(kcal), items.length, photo.slice(0, 10), meal])(store.entries('2026-12-26').at(-1))"); s.check(f"one entry {e}", n() == start + 1 and e == ["Idli plate", one, 2, "data:image", "Lunch"] and s.eaten() == 428 + one)
    s.check("on Home, scan closed", p.locator(".layer.on").count() == 0 and p.evaluate("!document.querySelector('.tabs').inert"))
    p.locator(".ate").first.tap(); meal.wait_for(); s.wait(); p.locator(".title").fill("My plate"); s.btn("More servings").tap(); p.locator(".meal .go-btn").tap(); s.wait(); s.check("opens again to change", n() == start + 1 and s.js("[store.entries('2026-12-26').at(-1).name, store.entries('2026-12-26').at(-1).qty]") == ["My plate", 1.5])
    p.locator(".ate").first.tap(); meal.wait_for(); s.wait(); s.btn("Remove this meal").tap(); s.wait(); s.check("remove", n() == start)
    for m, t in (("none", "I can't see any food"), ("busy", "didn't answer")): mode["v"] = m; cam(); shoot.tap(); p.get_by_text(t).wait_for(); s.check(t, True); p.keyboard.press("Escape"); s.wait()
    cam(); mode["v"] = "busy"; shoot.tap(); p.get_by_text("didn't answer").wait_for(); mode["v"] = "text"; s.btn("Try again").tap(); meal.wait_for(); s.wait(); s.check("try again, with an answer in plain text", p.locator(".ingr").count() == 2); s.btn("Back").last.tap(); s.wait(700)
    mode["v"] = "hold"; shoot.tap(); s.wait(300); s.btn("Close").last.tap(); s.wait(); mode["v"] = "ok"; [gemini(r) for r in held]; held.clear(); s.wait(900); s.check("closing stops it", p.locator(".layer").count() == 0 and n() == start)
    cam(); s.btn("Label").tap(); s.wait(300); shoot.tap(); s.btn("Save and choose the amount").wait_for(); s.wait(); s.check("label read", p.get_by_label("Calories", exact=True).input_value() == "370"); s.btn("Save and choose the amount").tap(); s.wait(700); s.check("then the amount", p.locator(".sheet h2").inner_text() == "Hafer" and s.btn("Add 185 kcal to lunch").count() == 1); s.end()
    s = Page(b, w, h, DEMO, camera=False); p = s.p; s.js("store.setSettings({ geminiKey: 'AIzaTEST' })"); s.plus(); p.locator(".scancard").tap(); p.get_by_text("not allowed").wait_for()
    with p.expect_file_chooser() as fc: s.btn("Take a picture").tap()
    fc.value.set_files(SHOT); p.locator(".layer.meal.on").wait_for(); s.wait(); s.check("without the camera", p.locator(".ingr").count() == 2); s.end()

def barcode(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.plus(); p.locator(".scancard").tap(); s.wait(); s.btn("Barcode").tap(); s.btn("Add 160 kcal to lunch").wait_for(timeout=15000); s.wait(); s.check("read from the camera, looked up", p.locator(".sheet h2").inner_text() == "Oat bar (Acme)" and p.locator(".layer").count() == 0); s.btn("Add 160 kcal to lunch").tap(); s.wait(1400); s.check("logged", s.eaten() == 588)
    s.btn("Search foods").first.tap(); s.wait(); p.locator("#find").fill("oat bar"); s.wait(200); s.check("found in search later", s.btn("Add Oat bar (Acme)").count() == 1); s.end()
    s = Page(b, w, h, DEMO, camera=False); p = s.p; s.plus(); p.locator(".scancard").tap(); s.wait(); s.btn("Barcode").tap(); s.wait(300); s.btn("Type it in").tap(); s.wait(); p.locator(".sheet .title").fill("12345670"); s.btn("Look it up").tap(); p.get_by_text("isn't in Open Food Facts").wait_for(); p.locator(".note").get_by_role("button", name="Type it in").tap(); s.wait()
    p.get_by_label("Name", exact=True).last.fill("Test drink"); p.get_by_label("Calories", exact=True).fill("42"); s.btn("Save and choose the amount").tap(); s.wait(); s.check("unknown product typed in", s.js("life.myFoods().map(f => [f.barcode, f.kcal])") == [["12345670", 42]]); s.end()

def progress(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.tab("Progress"); s.wait(); num = lambda: int(p.locator("#view-progress .bigline .roll").first.get_attribute("aria-label").replace(",", ""))
    days = s.js("['21','22','23','24','25'].map(d => store.totals('2026-12-' + d).kcal)"); s.check("average of finished days", abs(num() - sum(days) / 5) <= 1)
    s.btn("Month").tap(); s.wait(); s.check("month", p.locator(".bars button").count() == 31); s.btn("Week").tap(); s.wait(); s.btn("The week before").tap(); s.wait(300); s.check("the week before", "14 to 20 Dec" in p.locator("#view-progress .stl").inner_text()); s.btn("The week after").tap(); s.wait(300)
    s.btn("Log weight").tap(); s.wait(); s.btn("Save 70.0 kg").tap(); s.wait(); s.check("weight", s.js("life.weights()") == [{"d": "2026-12-26", "kg": 70}]); s.btn("Log weight").tap(); s.wait(); p.get_by_label("Goal weight in kilograms").fill("66"); p.keyboard.press("Tab"); p.keyboard.press("Escape"); s.wait(); s.check("goal weight", "To goal: 4 kg" in p.locator("#view-progress .paper").inner_text())
    p.locator(".streakcard").scroll_into_view_if_needed(); p.locator(".streakcard").tap(); s.wait(900); s.check("streak", "7 days" in p.locator(".arc").inner_text() and "7 more for your 14 day badge" in p.locator(".arc").inner_text() and p.locator(".badge.got").count() == 2 and p.locator(".cal .yes").count() == 7)
    p.locator(".cal .yes").nth(1).tap(); s.wait(); s.check("a day in the calendar opens it", p.locator("#view-today.on").count() == 1 and p.locator(".days [aria-pressed=true]").get_attribute("data-d") == "2026-12-21")
    s.tab("Progress"); p.locator(".bars button").nth(2).tap(); s.wait(); s.check("a bar opens its day", p.locator(".days [aria-pressed=true]").get_attribute("data-d") == "2026-12-23"); s.tab("Progress"); p.locator(".reviewcard").scroll_into_view_if_needed(); p.locator(".reviewcard").tap(); s.wait(900)
    for i in range(5): s.btn("Next").tap(); s.wait(800)
    s.check("week in review to the end", p.locator(".story[data-page='6']").count() == 1 and s.fits(".p6 .go-btn")); s.btn("Done").tap(); s.wait(); s.end()

def activity(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.tab("Activity"); box = p.locator(".hillbox"); box.focus(); p.keyboard.press("PageUp"); p.keyboard.press("PageUp"); s.wait(300); s.check("walks 2 km", box.get_attribute("aria-valuenow") == "2")
    p.locator("#view-activity .go-btn").first.tap(); s.wait(); s.check("saved", s.js("life.dayInfo('2026-12-26').ex.map(e => e.min)") == [24]); s.btn("Undo").tap(); s.wait(); s.check("undo", s.js("life.dayInfo('2026-12-26').ex.length") == 0)
    s.btn("Add something else").tap(); s.wait(); s.btn("Yoga").tap(); s.btn("Add 30 min").tap(); s.wait(); s.check("another activity", s.js("life.dayInfo('2026-12-26').ex[0].name") == "Yoga"); s.end()

def setup(b, w, h):
    s = Page(b, w, h, ""); p = s.p; nxt = lambda n="Next": (s.btn(n).tap(), s.wait(700))
    s.check("a new person gets the questions", p.locator("#setup-name").count() == 1); p.locator("#setup-name").fill("Asha"); nxt(); s.check("must pick one", s.btn("Next").is_disabled()); s.btn("Female").tap(); nxt()
    def pull(v): p.evaluate("v=>{document.querySelector('.panel .ruler .side').scrollLeft=v}", v); s.wait(300)
    pull((40 - 18) * 10); nxt(); pull((160 - 130) * 10); nxt(); pull((60 - 35) * 20); nxt(); s.check("panel fits", s.fits(".panel .go-btn"))
    p.locator(".choices button").nth(1).tap(); nxt(); p.locator(".choices button").nth(2).tap(); nxt(); want = round((10 * 60 + 6.25 * 160 - 5 * 40 - 161) * 1.375 / 10) * 10; nxt("Use this goal")
    s.check(f"goal {want}", s.js("[store.goals().kcal, life.currentWeight(), store.settings().name]") == [want, 60, "Asha"]); s.check("on Home", "Hello, Asha" in p.locator("#view-today").inner_text() and "Nothing logged" in p.locator(".list").inner_text())
    p.goto(BASE); s.wait(1000); s.check("asked once", p.locator("#setup-name").count() == 0); s.tab("Profile"); s.btn("More glasses").tap(); s.check("water goal", s.js("store.goals().water") == 9); s.btn("Change my goal").tap(); s.wait(); s.btn("Cancel").tap(); s.wait(); s.check("cancel changes nothing", s.js("store.goals().kcal") == want); s.end()

PARTS = {"home": home, "add": add, "scan": scan, "barcode": barcode, "progress": progress, "activity": activity, "setup": setup}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None, args=["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", f"--use-file-for-fake-video-capture={FILM}"])
    for w, h in SIZES:
        for name in [a for a in ARGS if a in PARTS] or PARTS:
            print(f"--- {name}")
            try: PARTS[name](b, w, h)
            except Exception as e: print("FAIL", name, "stopped:", str(e)[:600]); fails.append(name)
    b.close()
print(f"{len(fails)} failed" if fails else "all passed"); sys.exit(bool(fails))

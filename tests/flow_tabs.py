# Flow: the tiffin design's Progress, Activity, setup questions and photo. Serve the repository root on port 8791 first (PORT overrides it).
# Parts: progress, activity, setup, photo. All parts on all sizes by default: python3 tests/flow_tabs.py photo 393x852 reduced
import json, os, sys
from io import BytesIO
from PIL import Image
from playwright.sync_api import sync_playwright

BASE = f"http://localhost:{os.environ.get('PORT', 8791)}/index.html?nosw"
ARGS = sys.argv[1:]
SIZES = [tuple(map(int, a.split("x"))) for a in ARGS if "x" in a and a[0].isdigit()] or [(393, 852), (320, 568)]
fails = []
buf = BytesIO(); Image.new("RGB", (1200, 900), (90, 120, 70)).save(buf, "JPEG"); SHOT = {"name": "meal.jpg", "mimeType": "image/jpeg", "buffer": buf.getvalue()}
mode = {"v": "ok"}; held = []; CORS = {"access-control-allow-origin": "*"}
def gemini(route):
    if mode["v"] == "hold": held.append(route); return
    if mode["v"] == "busy": return route.fulfill(status=503, headers=CORS, body="{}")
    last = json.loads(route.request.post_data)["contents"][-1]["parts"]
    if any("functionResponse" in p for p in last): parts = [{"text": "Logged idli and lemon rice."}]
    else: parts = [{"functionCall": {"name": "log_food", "args": {"items": [{"name": "Idli", "food_id": "f-idli", "amount": 80}, {"name": "Lemon rice", "amount": 180, "unit": "g", "kcal": 310, "protein": 6, "carbs": 52, "fat": 9}]}}}]
    route.fulfill(status=200, headers={**CORS, "content-type": "text/event-stream"}, body="data: " + json.dumps({"candidates": [{"content": {"parts": parts}}]}) + "\n\n")

class Page:
    def __init__(s, b, w, h, query):
        s.c = b.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, reduced_motion="reduce" if "reduced" in ARGS else "no-preference")
        s.p = s.c.new_page(); s.p.set_default_timeout(5000); s.errs = []; s.t = f"{w}x{h} "; s.w, s.h = w, h
        s.p.on("pageerror", lambda e: s.errs.append(str(e))); s.p.route("https://generativelanguage.googleapis.com/**", gemini); s.p.goto(BASE + query); s.wait(900)
    def wait(s, ms=600): s.p.wait_for_timeout(ms)
    def check(s, name, ok):
        print("ok  " if ok else "FAIL", s.t + name)
        if not ok: fails.append(s.t + name)
    def btn(s, n): return s.p.get_by_role("button", name=n, exact=True)
    def tab(s, n): s.p.get_by_role("tab", name=n).tap(); s.wait()
    def js(s, code): return s.p.evaluate("async () => { const store = await import('/studio/src/core/store.js'), life = await import('/studio/src/core/life.js'); return (" + code + ") }")
    def num(s, sel): return float(s.p.locator(sel).first.get_attribute("aria-label").replace(",", ""))
    def end(s):
        s.check("nothing sticks out sideways", s.p.evaluate("[...document.querySelectorAll('.view,.sheet')].every(v=>v.scrollWidth<=v.clientWidth+1)"))
        s.check("page has not moved", s.p.evaluate("document.querySelector('#app').scrollTop===0 && document.scrollingElement.scrollTop===0"))
        s.check("no errors " + "; ".join(s.errs), not s.errs); s.c.close()
DEMO = "&demo=reset&now=2026-12-26T12:30"

def progress(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.tab("Progress"); s.wait()
    days = [round(x) for x in s.js("['20','21','22','23','24','25'].map(d => store.totals('2026-12-' + d).kcal)")]
    s.check("average of finished days", abs(s.num("#view-progress .huge2 .roll") - sum(days) / 6) <= 1)
    p.locator(".weekbars button").nth(2).tap(); s.wait(300); s.check("pick a day", p.locator("#view-progress h2").first.inner_text() == "Tuesday, 22 Dec" or "Tuesday" in p.locator("#view-progress h2").first.inner_text())
    s.btn("Add food to this day").tap(); s.wait(); s.check("says which day", "Tue" in p.locator(".daybar").inner_text())
    p.locator("#find").fill("lemon rice"); s.wait(200); s.btn("Add Lemon rice").tap(); s.wait(1500)
    e = s.js("store.entries('2026-12-22').filter(e => e.name === 'Lemon rice').map(e => [e.meal, new Date(e.ts).getDate(), new Date(e.ts).getHours()])"); s.check(f"lands on that day {e}", e == [["Lunch", 22, 13]])
    s.btn("Clear search").tap(); s.btn("Idli, 53 kcal. Choose the amount").tap(); s.wait(); p.locator(".sheet .go-btn").tap(); s.wait(1700)
    s.check("with an amount too", s.js("store.entries('2026-12-22').filter(e => e.foodId === 'f-idli' && new Date(e.ts).getDate() === 22).length") >= 2 and s.js("store.entries('2026-12-26').length") == 4)
    s.tab("Progress"); s.tab("Add"); s.check("Add goes back to today", p.locator(".daybar").is_hidden()); s.tab("Progress")
    p.locator(".weekbars button").nth(4).tap(); s.wait(300); n = s.js("store.entries('2026-12-24').length"); p.locator("#view-progress .hit .round").first.tap(); s.wait(300); s.check("remove on a past day", s.js("store.entries('2026-12-24').length") == n - 1)
    s.btn("Undo").tap(); s.wait(300); s.check("undo", s.js("store.entries('2026-12-24').length") == n)
    s.btn("One glass more on this day").tap(); s.wait(300); s.check("water on a past day", s.js("life.dayInfo('2026-12-24').water") == 1)
    s.btn("Add activity to this day").tap(); s.wait(); s.btn("Add 30 min").tap(); s.wait(); s.check("activity on a past day", s.js("[life.burned('2026-12-24') > 0, life.burned('2026-12-26')]") == [True, 0])
    p.locator(".tile.wt").tap(); s.wait(); s.btn("Save 70.0 kg").tap(); s.wait(); s.check("weight", s.js("life.weights()") == [{"d": "2026-12-26", "kg": 70}])
    s.btn("The week before").tap(); s.wait(300); s.check("the week before", "13 to 19 Dec" in p.locator(".weeknav").inner_text() and "Nothing logged" in p.locator("#view-progress .tag").inner_text())
    p.locator("#pick-day").fill("2026-12-21"); s.wait(300); s.check("go to a date", "Monday" in p.locator("#view-progress h2").first.inner_text())
    p.locator(".reviewcard").tap(); s.wait(900)
    for i in range(5): s.btn("Next").tap(); s.wait(800)
    s.check("week in review to the end", p.locator(".story[data-page='6']").count() == 1)
    r = p.evaluate("(()=>{const r=document.querySelector('.p6 .go-btn').getBoundingClientRect();return r.top>0&&r.bottom<=innerHeight})()"); s.check("its last page fits", r)
    s.btn("Done").tap(); s.wait(); s.end()

def activity(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; s.tab("Activity"); p.locator(".hillbox").scroll_into_view_if_needed(); s.wait(200)
    def pull(dx):
        r = p.locator(".hillbox").bounding_box(); x, y = r["x"] + r["width"] / 2 + dx / 2, r["y"] + r["height"] * .55
        p.mouse.move(x, y); p.mouse.down()
        for i in range(1, 9): p.mouse.move(x - dx * i / 8, y); s.wait(16)
        p.mouse.up(); s.wait(1700)
    pull(200); km = float(p.locator(".hillbox").get_attribute("aria-valuenow")); s.check(f"pulling walks {km} km", km > 0.3)
    pull(-60); back = float(p.locator(".hillbox").get_attribute("aria-valuenow")); s.check(f"pulling back takes off {back} km", back < km)
    p.locator(".hillbox").focus(); p.keyboard.press("PageUp"); p.keyboard.press("PageUp"); s.wait(300); v = float(p.locator(".hillbox").get_attribute("aria-valuenow")); s.check("keys walk too", abs(v - back - 2) < 0.11)
    p.locator("#view-activity .go-btn").first.tap(); s.wait(); ex = s.js("life.dayInfo('2026-12-26').ex"); s.check(f"saved as a walk of {ex[0]['min']} min", len(ex) == 1 and ex[0]["min"] == round(v * 12) and s.num("#view-activity .huge2 .roll") == ex[0]["kcal"])
    s.btn("Undo").tap(); s.wait(); s.check("undo", s.js("life.dayInfo('2026-12-26').ex.length") == 0)
    s.btn("Add something else").tap(); s.wait(); s.btn("Yoga").tap(); s.btn("Add 30 min").tap(); s.wait(); s.btn("Remove Yoga").scroll_into_view_if_needed(); s.check("another activity", s.js("life.dayInfo('2026-12-26').ex[0].name") == "Yoga"); s.wait(5000)
    s.btn("Remove Yoga").tap(); s.wait(300); s.check("remove it", s.js("life.dayInfo('2026-12-26').ex.length") == 0); s.end()

def setup(b, w, h):
    s = Page(b, w, h, ""); p = s.p; nxt = lambda n="Next": (s.btn(n).tap(), s.wait(700))
    s.check("a new person gets the questions", p.locator("#setup-name").count() == 1); p.locator("#setup-name").fill("Asha"); nxt()
    s.check("must pick one", s.btn("Next").is_disabled()); s.btn("Female").tap(); nxt()
    def pull(v): p.evaluate("v=>{document.querySelector('.panel .ruler .side').scrollLeft=v}", v); s.wait(300)
    pull((40 - 18) * 10); nxt(); pull((160 - 130) * 10); nxt(); pull((60 - 35) * 20); nxt()
    s.check("panel fits", p.evaluate("(()=>{const r=document.querySelector('.panel .go-btn').getBoundingClientRect(),w=document.querySelector('.who').getBoundingClientRect();return r.bottom<=innerHeight&&w.height>60})()"))
    p.locator(".choices button").nth(1).tap(); nxt(); p.locator(".choices button").nth(2).tap(); nxt()
    want = round((10 * 60 + 6.25 * 160 - 5 * 40 - 161) * 1.375 / 10) * 10; nxt("Use this goal")
    s.check(f"goal {want}", s.js("[store.goals().kcal, life.profile().sex, life.profile().age, life.profile().height, life.currentWeight(), store.settings().name]") == [want, "f", 40, 160, 60, "Asha"])
    s.check("on Today", "Hi, Asha" in p.locator("#view-today").inner_text() and s.num(".huge") == want)
    p.goto(BASE); s.wait(900); s.check("asked once", p.locator("#setup-name").count() == 0)
    s.btn("Settings and more").tap(); s.wait(); s.btn("More glasses").tap(); s.check("water goal", s.js("store.goals().water") == 9); p.locator(".goalcard").tap(); s.wait(); s.btn("Cancel").tap(); s.wait(); s.check("cancel changes nothing", s.js("store.goals().kcal") == want); s.end()

def photo(b, w, h):
    s = Page(b, w, h, DEMO); p = s.p; mode["v"] = "ok"; s.tab("Add"); n = lambda: s.js("store.entries('2026-12-26').length"); start = n(); cam = lambda: (s.btn("Photograph your meal").tap(), s.wait())
    def snap():
        cam()
        with p.expect_file_chooser() as fc: s.btn("Open the camera").tap()
        fc.value.set_files(SHOT)
    title = lambda t: p.get_by_role("heading", name=t).wait_for()
    cam(); s.check("asks for a key first", p.get_by_text("Photos need an AI key").count() == 1); p.keyboard.press("Escape"); s.wait(); s.js("store.setSettings({ geminiKey: 'AIzaTEST' })")
    snap(); title("Added 2 foods"); s.check("two foods", n() == start + 2); p.locator(".sheet .hit .round").first.tap(); title("Added 1 food"); s.check("remove one", n() == start + 1)
    s.btn("Remove all").tap(); s.wait(); s.btn("Undo").tap(); s.wait(); s.check("remove all and undo", n() == start + 1)
    snap(); title("Added 2 foods"); p.locator(".sheet .hit .open").nth(1).tap(); s.wait(); s.check("tap one to change it", p.locator(".sheet h2").inner_text() == "Lemon rice"); s.btn("Remove").tap(); s.wait(); k = n()
    mode["v"] = "hold"; snap(); s.wait(300); p.keyboard.press("Escape"); s.wait(300); mode["v"] = "ok"; [gemini(r) for r in held]; held.clear(); p.get_by_text("2 foods from your photo").wait_for(); s.check("lands after closing", n() == k + 2)
    mode["v"] = "busy"; snap(); title("Couldn't read the photo"); s.check("a failure adds nothing", n() == k + 2); mode["v"] = "ok"; s.btn("Try again").tap(); title("Added 2 foods"); s.check("try again", n() == k + 4); s.btn("Done").tap(); s.wait(); s.end()

PARTS = {"progress": progress, "activity": activity, "setup": setup, "photo": photo}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None)
    for w, h in SIZES:
        for name in [a for a in ARGS if a in PARTS] or PARTS: print(f"--- {name}"); PARTS[name](b, w, h)
    b.close()
print(f"{len(fails)} failed" if fails else "all passed"); sys.exit(bool(fails))

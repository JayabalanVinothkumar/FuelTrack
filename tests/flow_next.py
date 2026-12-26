# Flow: the tiffin design (index.html), Today and Add. Serve the repository root on port 8791 first (PORT overrides it).
# All phone sizes by default; pass one to run it alone: python3 tests/flow_next.py 393x852
import os, sys
from playwright.sync_api import sync_playwright

URL = f"http://localhost:{os.environ.get('PORT', 8791)}/index.html?nosw&demo=reset&now=2026-12-26T12:30"
REDUCED = "reduced" in sys.argv  # add "reduced" for Reduce Motion
SIZES = [tuple(map(int, a.split("x"))) for a in sys.argv[1:] if "x" in a] or [(393, 852), (320, 568), (430, 932)]
fails = []
def check(name, ok):
    print("ok  " if ok else "FAIL", name)
    if not ok: fails.append(name)
# count the tones, since a test cannot hear them
SPY = "window.tones=[];const C=window.AudioContext,o=C.prototype.createOscillator;C.prototype.createOscillator=function(){const n=o.call(this),s=n.start;n.start=function(t){window.tones.push(Math.round(n.frequency.value));return s.call(this,t)};return n}"

def run(b, w, h, reduced):
    c = b.new_context(viewport={"width": w, "height": h}, has_touch=True, is_mobile=True, reduced_motion="reduce" if reduced else "no-preference")
    c.add_init_script(SPY); p = c.new_page(); p.set_default_timeout(5000); errs = []
    p.on("pageerror", lambda e: errs.append(str(e)))
    t = f"{w}x{h}{' reduced' if reduced else ''}: "
    left = lambda: int(p.locator(".huge").get_attribute("aria-label").replace(",", ""))
    btn = lambda n, exact=True: p.get_by_role("button", name=n, exact=exact)
    wait = lambda ms=1300: p.wait_for_timeout(ms)
    p.goto(URL); wait(800)
    start = left(); check(t + "calories left", start == 1672)
    add = p.locator("#view-today .food .add").first
    for _ in range(3): add.tap()
    wait(1600); three = left(); check(t + "three quick taps add three", start - three == 1170)
    n = p.evaluate("tones.length"); check(t + "a tone for each", n >= 9)
    btn("Undo").tap(); wait(400); check(t + "undo takes the last one back", left() - three == 390)
    p.locator(".meal .t").nth(1).tap(); wait(500)
    btn("Change Chicken 65").first.tap(); wait(600); btn("More").tap(); btn("More").tap(); btn("Save").tap(); wait(600)
    check(t + "changing the amount", left() == start - 1170)
    btn("Remove Chicken 65").first.tap(); wait(400); check(t + "removing", left() == start - 390)
    btn("One glass more").tap(); wait(300); check(t + "water", p.locator(".tile.w .roll").get_attribute("aria-label") == "1")
    btn("Add activity").tap(); wait(600); check(t + "minutes start at 30", btn("Add 30 min").count() == 1)
    p.evaluate("document.querySelector('.ruler .side').scrollLeft = 120"); wait(500); btn("Add 60 min").tap(); wait(500)
    burned = int(p.locator(".tile.m .roll").get_attribute("aria-label")); check(t + "activity adds to the day", burned > 0 and left() == start - 390 + burned)
    p.get_by_role("tab", name="Add").tap(); wait(900); before = left()
    p.locator("#find").fill("lemon rice"); wait(200); btn("Add Lemon rice").tap(); wait(); check(t + "search and add", before - left() == 330)
    btn("Clear search").tap(); btn("Just calories").tap(); wait(600)
    check(t + "calories start at 250", btn("Add 250 kcal to lunch").count() == 1); btn("Add 250 kcal to lunch").tap(); wait(600); check(t + "just calories", before - left() == 580)
    btn("Fill a leaf").tap(); wait(600); a = left()
    fits = p.evaluate("(()=>{const r=document.querySelector('.sheet .go-btn').getBoundingClientRect(),s=document.querySelector('#leaf-t').getBoundingClientRect();return r.bottom<=innerHeight&&s.height>70})()"); check(t + "the leaf page fits", fits)
    for f in ("Idli, 53 kcal", "Sambar, 156 kcal", "Idli, 53 kcal"): btn(f).tap()
    wait(600); btn("Add 262 kcal to lunch").tap(); wait(2600)
    check(t + "a leaf of two dishes", a - left() == 262 and p.locator("#view-today.on").count() == 1)
    p.get_by_role("tab", name="Add").tap(); wait(700); btn("Idli, 53 kcal. Choose the amount").tap(); wait(600)
    g = p.locator(".grab").bounding_box(); p.mouse.move(w / 2, g["y"] + 10); p.mouse.down(); p.mouse.move(w / 2, g["y"] + 160, steps=4); p.mouse.move(w / 2, g["y"] + 330, steps=4); p.mouse.up(); wait(600)
    check(t + "pulling the sheet down closes it", p.locator(".sheet.on").count() == 0)
    check(t + "nothing sticks out sideways", p.evaluate("[...document.querySelectorAll('.view')].every(v=>v.scrollWidth<=v.clientWidth)"))
    p.get_by_role("tab", name="Today").tap(); wait(400); btn("Settings and more").tap(); wait(500); p.get_by_role("switch", name="Sounds").tap(); p.keyboard.press("Escape"); wait(500)
    n = p.evaluate("tones.length"); p.get_by_role("tab", name="Add").tap(); wait(300); check(t + "sounds off is silent", p.evaluate("tones.length") == n)
    l = left(); p.goto(URL.replace("=reset", "")); wait(700); check(t + "kept after a reload", left() == l)
    check(t + "no errors " + "; ".join(errs), not errs); c.close()

with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None)
    for w, h in SIZES: run(b, w, h, REDUCED)
    b.close()
print(f"{len(fails)} failed" if fails else "all passed"); sys.exit(bool(fails))

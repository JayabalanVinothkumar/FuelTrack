# FuelTrack

**The main app**: the first screen. A dial shows the calories of the day around your latest meal, and the + scans a meal, a barcode or a nutrition label. Progress, streaks, weight and any past day are one tap away (`next/`). The older screen, below, is at `/plate.html`.

**v4 "Plate"**: one clean screen that answers *how much can I still eat today?* Rings for protein, carbs and fat
around a plate with studio pictures of what you ate, a quick row of your five usual dishes, search across 280+ foods,
and a week view. See `docs/PLATE.md`.

Everything from v3 Studio (AI companion, photo and barcode logging, water, exercise, weight, progress, keys file)
is at `/studio/`, opened from the search sheet. Same diary.

# FuelTrack Studio

A conversational calorie tracker for iPhone (home-screen web app, works offline).

- **One conversation per day.** Swipe between days. Tell the companion what you ate ("2 idli, sambar and a filter coffee"), snap your plate, or scan a barcode.
- **Beautiful food.** Every dish becomes a consistent studio-style cut-out image, generated once and kept on your phone.
- **Zoom out.** Pinch in (or tap the grid button) and your meals fly into a calm, image-led catalogue. Tap a dish, or pinch out, to fly back.

## Install
Open https://jayabalanvinothkumar.github.io/FuelTrack/ in Safari → Share → Add to Home Screen. The first launch imports your FuelTrack classic diary and keys automatically. The classic app stays available at `/FuelTrack/classic/`.

## AI services (all optional)
- **Companion:** Gemini (free key), plus Groq/Mistral via the relay, OpenRouter, and Claude. They're tried in order. Without any of them, the on-device companion still logs simple sentences.
- **Dish photos:**
  - OpenAI `gpt-image-2.6-flare`: transparent cut-outs, about 2 cents per dish, each dish generated once.
  - Cloudflare FLUX via the relay: free daily allowance, cut out on the phone.
  - Without either, the dish is shown as a large emoji.
- **Setup:** add your keys in Settings or with `fueltrack-keys.txt` (never upload that file anywhere public). For the relay, see `RELAY-SETUP.md`.

## Code
See `docs/ARCHITECTURE.md` and `docs/DESIGN.md`. No build step: plain ES modules. Tests are in `tests/` (Playwright, Python).

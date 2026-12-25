# Progress log

## Done (v3.0 "Studio")
- [x] Core: IndexedDB store with memory mirror and event bus; spring physics; pointer gesture recogniser (pan, pinch, long-press; ctrl+wheel pinch on desktop)
- [x] Food DB carried over from v2 (281 foods, ~120 South Indian), word-start search with a South Indian tie-break
- [x] Shell: liquid-glass top bar (grid, split-flap date pill, kcal gauge with macro panel), glass composer above the keyboard
- [x] Ambient WebGL backdrop: drifting mesh gradient with paper grain, warms as the day fills, ripples during transitions
- [x] Thread: horizontal day pager (spring and rubber-band), message rendering, token streaming with a blur-in and colour sheen, tool chips, food cards
- [x] Agent: streaming tool calls for Gemini, Claude and OpenAI-compatible APIs (OpenRouter direct; Groq/Mistral via relay), fail-over chain with cooldowns
- [x] Tools: search_foods, log_food, update_entry, delete_entry, get_day, get_history
- [x] On-device companion: parses "2 idli and sambar", undo, "how am I doing", "same as yesterday" (offline, no keys)
- [x] Dish images: OpenAI gpt-image-2.6-flare (was 1-mini, retired 1 Dec 2026) with a transparent background → Cloudflare FLUX (relay) / Gemini image with on-device matte cut-out → emoji fallback. Normalised framing, cached per dish
- [x] Shaders: developing caustic shimmer, polaroid reveal dissolve with a chromatic rim, companion orb, liquid-glass lens shockwave
- [x] Grid catalog: uniform image-first grid by day, sticky headers, long-press peek
- [x] Flock transition: shared-element tiles on arcs with staggered springs, scrubbable by pinch, both directions; tap a tile to fly back into its day
- [x] Sheets: entry editor (hero tile flies in, amount stepper, meal, swap food, new photo, delete), settings (name, goals, provider order and keys, image generators, relay, keys file, backup)
- [x] Barcode scanner (ZXing bundled) → Open Food Facts → My Foods
- [x] Migration from FuelTrack classic (diary, goals, keys, custom foods); classic app kept at /classic/
- [x] Relay: /image (FLUX) endpoint added
- [x] Tests (Playwright, Chromium with iPhone viewport): smoke, local flow, AI flow with simulated streaming and tools, images and matte, grid transitions, gestures, dark mode

## Ideas / next
- Water and weight as conversational intents ("drank 2 glasses", "weighed 74.2")
- Weekly recap card in the thread on Sundays
- Haptics: none possible on iOS web; revisit if wrapped natively

## Notes
- WebKit isn't installable in this sandbox, so verification used Chromium (SwiftShader WebGL) with iPhone emulation.
- Native Swift/Metal wasn't possible: there's no Mac or Xcode available (Linux build machine, Windows PC).

## v3.4: restore a backup
- [x] Settings → Data → Restore backup: checks the file, adds what is missing on this phone (foods, chats, water, exercise, weights, goals, my foods, saved meals), and changes nothing already here. AI keys and dish photos are not in the backup.

## v3.1 — classic features back, in the Studio style
- Day sheet (tap the calorie ring): goal − food + exercise = left, macros + split, water drops, exercise/weight/streak tiles, meals with ⋯ menus, exercise list, notes, Goals/Progress/Settings.
- ＋ menu in the composer: search food (categories + recents) → portion picker, photo, barcode, quick calories, saved meals, copy yesterday, water, exercise, weight.
- Goal wizard (Mifflin–St Jeor BMR → maintenance → target; macro %; water goal). Progress sheet (7/14/30 days, calories bars, weight curve, avg macros, burn, streak, 5-week projection).
- Meal menu: copy from yesterday, add saved meal, save as meal, clear. My foods (labels + scans; unknown barcodes → "enter from label").
- Editor: Edit numbers, Log again / Copy to today, your photo → Save to Photos. Tap a sent photo in the thread to view/save it.
- Companion tools: log_water, log_exercise, log_weight (AI + offline parser). Exercise adds to the day's budget everywhere.
- Classic import second pass: water, exercise, notes, weights, profile, saved meals. Reset all data in Settings.
- Modules: core/life.js, ui/{today,addmenu,food,meals,body,progress,charts,log,photo}.js, styles/panels.css.

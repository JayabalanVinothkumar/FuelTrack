# Plate (FuelTrack v4 main screen)

Built from the "Plate" spec (10 screens, 402 × 874 pt design). It answers one question: how much can I still eat today?

## Where things live
- `/` → the main app (`index.html`, `next/`), in the black and white design since plate-2.0.0. See "The main app" below.
  `/next.html` only forwards here.
- `/plate.html` → Plate, the older main screen (`plate/`). Day, add/change sheet, "Eaten today", search, week, in-app camera.
  Opened from Profile ("Plate, the older design").
- `/studio/` → FuelTrack Studio v3 (AI chat with Fuel, photo, barcode, water, exercise, weight, goals, progress, settings, keys file).
  Reached from Plate's search: the "Fuel" row at the top, or "Ask Fuel instead" when nothing matches.
- `/classic/` → the original v2 app.
All three share the same diary on the phone (IndexedDB `fueltrack-studio`), so food logged anywhere shows everywhere.

## The main app
A black top with the numbers, a white sheet over it, and coral, orange and violet for protein, carbs and fat. The same by day and night. Everything is drawn and written for FuelTrack; the font is Urbanist (SIL Open Font License, `next/font/`).
- `next/app.js`: the shared parts, "Add to today" (+), saved foods, search, the food, exercise and leaf sheets, Profile, the tabs. Full pages over the tabs are "layers" (`openLayer`).
- `next/home.js`: one day. The dial shows calories eaten or left around the latest meal; the black strip changes the day, and Add always writes to the day on screen. The Home tab goes back to today.
- `next/scan.js`: the live camera. Food and Label need an AI key; Barcode does not. Without camera access it opens the phone's own camera instead.
- `next/see.js`: asks the AI for foods, amounts and places in the picture. It logs nothing. For a dish that is in FuelTrack's list, the list's nutrition wins over the AI's. "AI match" is the AI's own estimate of how sure it is.
- `next/meal.js`: a scanned meal before it is logged: name, meal, ingredients, servings. Saved as one entry with `items`, `photo` (a small JPEG, so it is in the backup) and `sure`. If Studio changes the calories, the ingredients no longer add up and the plain food sheet opens instead (`intact`).
- `next/progress.js`: a calendar week or month against the goal (over = coral), weight to goal, the week in review. Averages leave today out, because it is still going. A tap on a bar opens that day on Home.
- `next/streak.js`: days in a row, a month calendar, badges.
- `next/activity.js`: pull the hill to walk. Nothing is tracked: the distance is entered by hand and saved as `Walking (moderate)` at 12 minutes per km.
- `next/setup.js`: eight questions that set the calorie goal with Studio's formula. Opens by itself once, only on an empty phone; later from Profile. `?setup` forces it.
- The tiffin box (`tiffin.js`) stays in the setup questions, Activity and "Fill a leaf".
- `next/sample.js`: only for a shared preview (`window.FUELTRACK_PREVIEW`), which has no camera and no AI.
- Reading barcodes is in `studio/src/core/barcode.js`, shared with Studio.
- Still in Studio: Ask Fuel, AI keys, backup, setting protein, carbs and fat by hand.
- Test: `tests/flow_app.py` (parts home, add, scan, barcode, progress, activity, setup; add `reduced` for reduced motion).

## Food theme
A steel thali on a banana leaf, to match the South Indian food pictures.
- `plate/leaf.svg` is the background; its colour is `--page` in `plate.css`. Text on the leaf uses the `--on*` colours, sheets use `--ink`/`--grey`.
- Macros: protein chilli `--protein`, carbs turmeric `--carbs`, fat brinjal `--fat`. The same three are in `studio/styles/tokens.css`. Water stays blue, so it no longer shares a colour with fat.
- Follows the phone's light or dark setting.
- Short screens (iPhone SE, a Safari tab) get a smaller plate, so protein, carbs and fat stay visible; the week chart and the card above an open sheet shrink too. Wide screens show a centred phone-width column.

## Water and exercise
Two of the round buttons next to "Add a food" (blue drop, red runner) open the same kind of sheet as a food:
- Water: 1–9 glasses (250 ml each), Add, Undo. The card shows "2 of 8 glasses of water".
- Exercise: pick an activity, set the minutes (steps of 5, then 10 above an hour); burn is worked out from your weight.
  Burned calories add to the day: "kcal left of 2,333" on a 2,100 goal after 233 burned.
Stored by Studio's `life.js`, so Studio's day sheet, progress and AI see the same numbers.

## Photo of a meal
The camera button next to "Add a food" opens the iPhone camera at once. Studio's companion (`ai/agent.js`) then reads the
picture inside Plate and logs the foods to the day on screen; the sheet lists them, with Remove, and a tap changes one.
- It needs an AI key and internet, and says so before the camera opens.
- The sheet can be closed while it reads: the button shows a spinner, the foods land on the plate, and Undo appears.
- If it fails, the photo is kept for "Try again".
- The photo and the reply also stand in Studio's chat for that day. For a picture from the library use ⋯ → Photo of a meal.
- Test: `tests/flow_photo.py`.

## Food pictures
17 dishes from two ChatGPT sheets (`food-sheet-1/2`), cut out with rembg (isnet), pale bowl rims masked from a
higher-contrast copy, each saved square at full size with the food filling 98.5 %. `food/*.png` = source, `*.webp` = served.
Sambar rice and prawn thokku were generated with Z-Image-Turbo (open model) and cut out the same way.
Other foods show a generated FuelTrack photo. If a logged food has none and an image service is set up in Studio
(OpenAI, Gemini or the relay), Plate asks for one and swaps it in when it arrives; until then the food shows its name. More sheets can be added the same way
(`plate/foods.js` → `ART`).

## Launch settings for testing
- `?now=2026-12-22T09:41` sets the app's clock.
- `?demo` uses a separate test diary (never the real one); `?demo=reset` puts it back to the starting data.
- `?nosw` skips the service worker.

## Differences from the spec (web app, not SwiftUI)
- The home line, haptics (iOS Safari has no vibration API) and the system time wheel's exact look are up to iOS.
- Foods are South Indian; goals and history are the user's own.

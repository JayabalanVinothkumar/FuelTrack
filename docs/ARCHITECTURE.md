# Architecture

No build step: native ES modules, served as static files (GitHub Pages) and cached by a service worker for offline use.

```
index.html              app shell
sw.js                   offline cache
styles/                 tokens.css, base.css, glass.css, thread.css, grid.css, sheet.css
src/main.js             boot, view state machine (thread | grid), wiring
src/core/
  store.js              IndexedDB: entries, messages, images, kv (+ event bus)
  migrate.js            imports FuelTrack classic data (same origin DB "fueltrack")
  spring.js             spring physics + animate helpers
  gestures.js           pan / pinch / long-press recogniser (pointer events)
  bus.js                tiny pub/sub
  util.js               dates, ids, formatting
src/data/
  foods.js              built-in nutrition DB (per 100 g/ml) + search + emoji/palette per dish
src/ai/
  providers.js          streaming chat with tools: Gemini, Claude, OpenAI-compatible (OpenRouter direct; Groq/Mistral via relay); fail-over chain
  tools.js              tool schemas + executors (search_foods, log_food, update_entry, delete_entry, get_day, get_history)
  agent.js              agent loop: system prompt, history, tool round-trips, streaming events
  local.js              offline companion: rule-based parser over the local DB, same tool executors
  images.js             dish image pipeline: cache → OpenAI (transparent) / Gemini / Cloudflare FLUX (relay) → cut-out matte → IndexedDB
  matte.js              background removal for non-transparent generators (edge flood-fill + colour-distance alpha + despill)
src/gl/
  gl.js                 shared WebGL helpers
  backdrop.js           ambient mesh gradient (full screen)
  fx.js                 shared offscreen renderer: tile "developing" shimmer + reveal dissolve, ripple overlay
  orb.js                companion orb
src/ui/
  dom.js                h() helper
  header.js             date pill + fuel gauge
  thread.js             day pager + message list + streaming text
  cards.js              food card + tile element (shared between views)
  composer.js           glass composer: text, camera, barcode
  grid.js               catalog view
  transition.js         thread⇄grid flock transition (FLIP + springs) + ripple
  sheet.js              bottom sheet (edit entry, settings, peek)
  settings.js           keys, providers, goals
  scanner.js            barcode (ZXing) → Open Food Facts
relay/worker.js         Cloudflare Worker: chat pass-through, Workers AI vision + FLUX images, Open Food Facts
```

## Key flows
1. **Text:** the user sends a message → `agent.run(day)` streams text events. Tool calls run locally (`tools.js`) and mutate the store, which emits events. Thread cards appear and image jobs are queued.
2. **Photo:** the image is attached to the user message (768 px JPEG). The agent gets it as vision input and calls `log_food`.
3. **Images:** `images.ensure(dishKey, name)` → cached? Done. Otherwise a tile shows the shimmer, the provider chain generates, `matte` cuts out if needed, the result is stored, and an event fires so tiles play the reveal.
4. **Offline / no keys:** `local.js` answers with the same tool executors, and its replies stream through the same pipeline.

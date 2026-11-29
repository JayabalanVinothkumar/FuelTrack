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
- [x] Dish images: OpenAI gpt-image-1-mini with a transparent background → Cloudflare FLUX (relay) / Gemini image with on-device matte cut-out → emoji fallback. Normalised framing, cached per dish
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

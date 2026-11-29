# FuelTrack Studio: Design

## Idea
One unified conversation. Each day is a thread with a friendly nutrition companion. You talk ("2 idli, sambar and filter coffee"), snap a plate, or scan a barcode. The companion logs the food with tools and answers back. Every logged dish becomes a beautiful, consistent cut-out "studio" image. Pinch out and the day's tiles fly into a calm, image-led catalog of everything you've eaten.

## Platform
- A home-screen web app (PWA) on iPhone. It's installed from GitHub Pages and works offline.
- WebGL shaders play the role Metal would in a native app.
- A native Swift app isn't possible because the build machine is Linux and the user's PC is Windows (no Xcode).

## Visual language
- **Canvas:** warm off-white "paper" (#F4F1EC) in light mode, deep ink (#0E0F12) in dark mode. An ambient WebGL mesh gradient drifts very slowly behind everything, and its hue reflects how full the day is (cool and empty → warm and complete).
- **Type:** SF Pro Display/Text through `-apple-system`. Large, airy numerals for calories (font-feature tabular-nums). A small, quiet uppercase label style for metadata.
- **Liquid glass:** floating controls (date pill, composer, mode switch) are glass capsules:
  - backdrop blur + saturation
  - a 1px specular inner border
  - a top-left highlight gradient
  - a subtle caustic sheen that follows the pointer or tilt
  - squash-and-stretch springs on press
- **Food imagery:** every dish is a transparent cut-out on the same studio stage. The stage is a soft radial floor glow plus a contact shadow, drawn by the app, so images from different models still look like one shoot.
  - Prompt template: 45° hero angle, soft key light from top-left, no props, no text.
- **Colour accents:** protein #6E8BFF, carbs #F2B544, fat #E7739A, calories ink. Used sparingly, mostly in rings and thin progress arcs.
- **No clutter:** the thread shows conversation and food cards. Totals sit in a single glass "fuel gauge" pill that expands on tap. Settings live behind one icon.

## Motion
- Every motion runs on spring physics (`src/core/spring.js`). Nothing uses CSS easing for interactive motion.
  - Default: stiffness 260, damping 26.
  - Bouncy: 380 / 20.
  - Gentle: 140 / 22.
- **Day paging:** horizontal pan with rubber-banding at the edges. It snaps with a spring, and the date pill flips like a split-flap display.
- **Thread ⇄ Grid ("zoom out"):**
  - Pinch in on the thread (or tap the grid glyph) to zoom out.
  - Every food tile on screen flies from its card slot to its grid cell. This is a custom FLIP with per-tile springs and staggered damping, so tiles land like a flock.
  - Other content dissolves through a WebGL refraction ripple centred on the pinch point.
  - Reverse: pinch out on a day in the grid, or tap a tile to return to that day's thread.
- **Image generation:**
  - While generating, the tile shows a "developing" caustic shimmer shader in the dish's palette.
  - When the image arrives, it's revealed with a noise-threshold dissolve and a brief chromatic rim, like a polaroid developing.
- **Token streaming:** tokens fade up from a blur with a soft sheen sweeping across the newest words. Tool activity ("Logging idli…") shows as a tiny glass chip that morphs into the food card.
- **Companion orb:** a small WebGL blob that breathes when idle, ripples while thinking, and flashes when it logs something.

## Information
- **Thread:** messages and food cards (image, name, portion, kcal). Tap a card to edit the amount, swap the food or delete it.
- **Fuel gauge pill:** kcal left as a ring. Tap to expand protein/carbs/fat, water and streak.
- **Grid:** one uniform square grid, image-first. A sticky day header shows the date and kcal total. Long-press a tile to peek at its nutrition.

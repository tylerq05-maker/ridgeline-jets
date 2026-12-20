# Smooth preset, frame-rate target and performance overlay

The complaint: on a laptop, Low looks bad and Medium drops frames.

The cause, confirmed in the code: since the clarity pass, Medium and up render at the screen's real pixel ratio (up to
2x, `RJ.pixelCap` in `js/main.js`). On a Retina/HiDPI laptop that is 2880×1800 for a 1440×900 window, four times the
pixels of 1x. Low rendered at 1x with no post-processing at all: no anti-aliasing, no sharpening and no colour grade.

## What changed

**Smooth preset** (new default on laptops and desktops). It uses Medium's content: same terrain, trees, city, clouds,
shadows and draw distances. The changes:
- Pixel ratio capped at **1.35x** (1.25x on integrated GPUs). On a 2x screen that is 46% of Medium's pixels.
- Sharpening +0.15 on top of the Sharpness setting whenever the game renders below the screen's density.
- Integrated GPUs (Intel, AMD "Radeon Graphics" APUs, Apple, read from `WEBGL_debug_renderer_info`) also start with
  far detail and lighter clouds shed; both come back if there is headroom.
- Existing players on Low or Medium moved to Smooth once, with a one-time toast. Their later choices stick.
  Phones and tablets are unchanged.

**Low** now runs a light post pipeline: colour grade, FXAA and sharpening. Bloom, AO and sun shafts stay off.
It still renders at 1x CSS pixels and still uses the simple terrain shading, which is most of why it looks plain.

**Frame-rate target** (Settings ▸ Graphics): 30 (battery saver), 60 (default) or Unlimited. The old 120/144 options
became Unlimited. The cap skips display refreshes by rAF timestamp, and the display interval is learned from every
refresh, so 60 holds on 120/144 Hz screens too.

**One adaptive controller** (Adaptive performance; Auto is the same controller plus the start-of-flight benchmark).
When frames run under 90% of the target for 1.5 s, it sheds one step:
1. far detail: water reflections, fewer ships and birds, grass range 1.6 → 1 km
2. lighter clouds (new `lite` cloud tier)
3. half-size shadow map
4. ambient occlusion (High/Ultra only; skipped where it does nothing)
5. bloom and fewer particles
6. then resolution in 5% steps down to 85% of the preset's ratio, never lower (Smooth: 1.35x → 1.15x)

Steps come back one at a time after 3 s at the target. Hysteresis: if a restored step has to be shed again within
10 s, the wait before it next comes back doubles (3 → 6 → 12 → 24 → 40 s). The waits halve again after a quiet minute.

**Performance overlay** (Settings ▸ Graphics ▸ Performance overlay, or **F3**, which was already the overlay key):
FPS, a frame-time graph with target and 2× target lines, render size and pixel ratio against the screen's, what the
controller has shed, the GPU name, and per-pass GPU timings where the browser exposes timer queries.
![overlay](overlay.jpg)

## Measurements

Headless Chromium, SwiftShader (software rendering on the CPU), 1440×900 window at deviceScaleFactor 2. Each number is
the median time for one frozen frame (no simulation) of the same view, forced to finish with `readPixels`.
Software rendering is thousands of times slower than a GPU, so only the ratios mean anything. It is also fill-bound,
so it overstates resolution relative to CPU-side costs such as draw calls. Run-to-run noise is about ±0.6 s.

### Before / after (Medium at 2x vs Smooth)

| View | Medium, 2x (ms) | Smooth, 1.35x (ms) | Change |
|---|---|---|---|
| Mountains, chase | 15 655 | 8 337 | **−47%** |
| New York, chase | 22 143 | 11 820 | **−47%** |
| Beast fight (Ironback) | 33 414 | 17 292 | **−48%** |
| Giant castle (Tidewatch) | 14 777 | 7 504 | **−49%** |

### Cost of each feature (mountains, Medium content at 2x unless noted)

| Feature | Frame (ms) | Cost |
|---|---|---|
| Baseline, 2.0x | 16 300 – 17 300 | – |
| Resolution 1.5x | 10 297 | −40% |
| Resolution 1.35x | 8 898 | −48% |
| Resolution 1.25x | 7 840 | −55% |
| Resolution 1.0x | 5 535 | −68% |
| Sun shadows off | 16 580 | within noise |
| Shadow map 2048 → 1024 | 16 923 | within noise |
| Volumetric clouds off (at 2x) | 16 125 | within noise (the cloud pass is capped at 620 px wide) |
| Volumetric clouds off (at 1.35x; mountains / castle) | 7 131 / 6 825 | −14% / −9% (New York: noise) |
| Bloom off | 15 975 | within noise |
| AO on (not used on Medium/Smooth) | 16 789 | about +5% |
| FXAA instead of SMAA | 15 575 | −3% (about noise) |
| Sharpening off | 16 652 | none measurable |
| Cloud shadows off | 16 354 | none measurable |
| Whole post chain off | 13 333 | −18% |
| Low preset, 1x, before (no post) | 571 | – |
| Low preset, 1x, after (FXAA + sharpening + grade) | 694 | +21% |

The hot spot is pixel count times per-pixel world shading. Low's content at 1x costs 571 ms against 5 535 ms for
Medium's content at the same 1x. Shadows, clouds and bloom each measured small, so most of that gap is likely the
Medium+ terrain material (inferred, not measured on its own).
So Smooth keeps every effect and lowers the pixel count, and the controller trims effects only when a scene still
runs slow. Water reflections, terrain/vegetation/city draw distance and light counts were not measured on their own:
changing them rebuilds the world, which a frozen frame can't do, and their cost is mostly CPU work that software
rendering doesn't represent well.

## Screenshots

- `mountains-full.jpg`, `nyc-full.jpg`: Medium 2x and Smooth 1.35x side by side, shot in the same frame.
- `mountains-crop.jpg`, `nyc-crop.jpg`: 1:1 screen-pixel crops of the same.
- `mountains-cap-compare.jpg`, `nyc-cap-compare.jpg`: 2.0x, 1.5x, 1.35x and 1.25x, used to pick the cap.
- `beast-full.jpg`, `castle-full.jpg`: whole frames, shot a few seconds apart, so the jet's pose differs. The castle
  model was still loading.
- `low-before-after.jpg`: Low before and after.

Honest verdict: at normal viewing on a 2x screen, Smooth and Medium look alike. Zoomed to 1:1 screen pixels Smooth is
slightly softer, the jet's fin edges are a little more stepped, and very thin lines (bridge cables) can break into
dots. Edge energy in the lower two thirds of the frame is about 40–45% lower than native 2x. 1.5x looked almost the
same as 1.35x; 1.25x was visibly more stepped. 1.35x was picked as the point where the difference is hard to see.

## Controller and cap checks (simulated frame times, `PERF.tick` / `PERF.pace`)

- Sustained 20 fps against a 60 target: 3 steps shed after 4 s; after 24 s everything is shed and the resolution is at
  85% (1.147x).
- Back to 60 fps: fully restored after 21 s.
- A borderline scene where the full preset runs at 50 fps: the controller tries the step again after 3, 6, 12, 24 and
  then every 40 s. That is 13 changes in 3 minutes, not constant flicker.
- Cap 30: 30.0 fps on a 60 Hz display and 29.9 on 144 Hz. Cap 60: 60.0 / 59.9 / 60.0 on 60 / 120 / 144 Hz.
  Unlimited on 144 Hz: 144.
- Migration from a saved Medium profile: Smooth, target 60, one-time toast shown, then cleared. No console errors.

Not verified: real frame rates on a real laptop GPU. The headless machine has no GPU and no timer-query extension.

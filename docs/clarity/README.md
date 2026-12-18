# Clarity pass: before / after

Same build before and after this change (`429ce47` → this commit). Each pair was captured headless at
1280×720, Free Flight, F-22, noon, scattered clouds, quality High, HUD hidden, adaptive performance off.
Resized to 960×540 for the repo.

| View | Before | After | Sharpness (edge strength, lower 2/3 of frame) |
|---|---|---|---|
| Low over terrain, chase | `low-terrain-before.jpg` | `low-terrain-after.jpg` | 9.8 → 28.8 (+193%) |
| Over a city (New York), chase | `city-before.jpg` | `city-after.jpg` | 12.7 → 39.1 (+209%) |
| Over the sea, chase | `sea-before.jpg` | `sea-after.jpg` | 9.7 → 25.9 (+168%) * |
| Cockpit | `cockpit-before.jpg` | `cockpit-after.jpg` | 18.5 → 22.7 (+23%) |
| Chase view of the jet (narrow FOV) | `jet-chase-before.jpg` | `jet-chase-after.jpg` | 11.6 → 30.0 (+159%) |

\* The ocean start point is picked at random, so the sea pair is the same region and altitude but not the same
heading. The other four pairs are the same spot.

Caveat: headless Chromium renders in software at a few seconds per frame, so every frame covers 50 ms of flight.
Frame blending (temporal smoothing) and motion blur smear more at that step than at 60 fps, so the size of the
gain is exaggerated here. The direction isn't: those two effects are what softened the in-flight view.

What changed for clarity:
- Temporal smoothing (TAA) and motion blur (radial + roll) off by default; existing players migrated once.
- Medium and up render at the screen's real resolution (up to 2×); adaptive performance cuts effects before resolution, floor 85% (75% on phones).
- Contrast-adaptive sharpening as the last pass (Settings ▸ Graphics ▸ Sharpness, default 0.45).
- Aerial perspective: the first ~1.4 km stays clear, distant terrain still fades (real fog weather unchanged).
- Bloom threshold 0.82 → 0.90 and 20% less strength in the world; film grain halved.
- Anisotropic filtering: GPU max on terrain detail, runway and aircraft textures; 8× (was 4×) on city satellite imagery.
- Depth of field: unchanged, still only the cinematic / replay / kill cameras, never normal flight.

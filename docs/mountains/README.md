# Mountains pass: before / after

Same camera positions before (`320208d`) and after this change. Captured headless (software WebGL) at 1280×720 on Medium,
Free Flight, mountains region, noon, clear, HUD hidden; resized to 960×540.

| View | Before | After |
|---|---|---|
| High pass over a range | `high-before.jpg` | `high-after.jpg` |
| Low pass along a valley | `valley-before.jpg` | `valley-after.jpg` |
| Close-up of a cliff | `cliff-before.jpg` | `cliff-after.jpg` |

What changed (generic mountain ranges only; the Himalaya, the realms, cities, coasts and water are untouched):
- Shape: ranges stand on an uplifted massif that the river network cuts into broad valleys; ridges are warped and
  broader (no lone needles on a plain); slope-aligned gullies in two octaves branch down every face.
- The new shape is off while landmarks are planned and fades back to the planned ground round every terrain site,
  the dam, bridge and summit, every airport and the home runway, so nothing moves or gets buried.
- Colour: muted alpine turf, conifer forest up to a ragged tree line, bare rock on spurs, scree on mid slopes, snow
  lower on north faces and in gullies, higher on sunny faces; no snow on sheer walls.
- Shader (mountain areas only, via a per-vertex mask): detail grain without the photos' false tint, rock bedding,
  softer far rock tiling (the extra 1.3 km layer only on High / Ultra). Boulders no longer sit on sheer faces.

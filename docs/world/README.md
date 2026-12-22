# The world overhaul

Ground, trees, sky, clouds, water and light were rebuilt. The map itself was not: same terrain heights, landmarks,
airports, gameplay and settings.

## What changed

- **Ground** (`js/ground.js`, `js/terrain-gen.js`): one surface shader for near and far terrain. Woods, fields with
  hedges, meadow, desert, scrub, rock, snow, beaches and river lines come from per-vertex cover amounts that the shader
  sharpens with tiling noise. All textures are generated while loading; there are no new image files.
- **Trees** (`js/trees.js`): eight kinds with branches and leaf cards, wind, and light through the leaves. Further out
  they become pre-rendered cards, then the woodland painted on the ground, which reaches the horizon. Trees stand where
  the ground shader paints woodland. The higher you fly, the sooner single trees hand over to the painted canopy.
- **Meadow plants** (`js/nearfield.js`): grass, seed heads, flowers and herbs tinted by the ground under them.
- **Sky** (`js/world.js`): a physical atmosphere in a small lookup table. Haze takes its colour from the same sky in
  every direction, so there is no band at the horizon.
- **Clouds** (`js/clouds.js`): flat-based cumulus with billowing tops, decks and towers, high cirrus, matching ground
  shadows. Storm cells have a trunk and an anvil; above the deck the sky is blue again. Low uses a drawn cloud atlas.
- **Water, light, finish** (`js/world.js`, `js/post.js`): sea reflects the new sky, one tone curve, sky and ground
  bounce light, anti-aliasing and sharpening in one pass.

## Cost

Frame time in milliseconds, 640×360, **software rendering** (no graphics card was available). Only the old/new ratio
means anything; these are not frame rates. Old = commit 47311df. Old and new were run alternately, one at a time.
Each cell: median (lowest–highest). Medium and Smooth 3 pairs, Low 5 to 6 pairs.

| View | Medium old | Medium new | Smooth old | Smooth new | Low old | Low new |
|---|---|---|---|---|---|---|
| Ground | 1115 (1046–1221) | 540 (526–579) | 1180 (1063–1328) | 552 (491–598) | 139 (133–152) | 116 (111–144) |
| 300 m | 1184 (950–1192) | 394 (341–395) | 1190 (1070–1263) | 403 (398–482) | 137 (125–161) | 119 (118–142) |
| 3 km | 992 (859–1003) | 402 (363–432) | 997 (878–1003) | 418 (373–424) | 144 (136–169) | 144 (131–172) |
| 12 km | 251 (212–254) | 221 (218–241) | 231 (212–258) | 191 (190–208) | 139 (136–154) | 116 (106–128) |
| Coast | 1483 (1286–1488) | 421 (396–481) | 1363 (1206–1486) | 419 (414–423) | 152 (147–164) | 143 (136–151) |
| In cloud | 745 (715–853) | 371 (368–392) | 807 (803–809) | 403 (358–442) | 152 (146–171) | 153 (149–154) |
| Cloud sea | 499 (448–534) | 286 (285–342) | 506 (500–535) | 323 (285–382) | 144 (137–159) | 137 (132–155) |

- No view is slower than before beyond the noise. On Low, 3 km and in cloud are level, not faster.
- At 12 km most of the time went into texture filtering on the far ground, which now has its own compact surface.
- Storm weather, Medium (4 pairs, mean): from the ground 1334 → 875; from 12 km 282 → 309, about 9% slower.
- High was measured before this last round (ground 1310 → 957, 3 km 2105 → 667, 12 km 419 → 367) and not again.
- The village's dragon is hidden beyond 8 km in **both** builds for these numbers. It was drawn from any distance and
  swamped the comparison (the village's own code now hides it beyond 16 km).
- Medium at 300 m: draw calls 350 → 365, triangles 2.48 M → 1.27 M, scene textures about 497 → 519 MB (estimated from
  image sizes, without compression).
- Loading in the same software renderer, page open to flight: 53.7 and 56.1 s → 53.5 and 60.4 s (two runs each).

## Checks

- **Same ground**: `tools/world/heights.js` compares 130,321 terrain heights over 180 × 180 km. The old world code with
  today's village files against the current build: 0 differ. (Against the original commit 1,003 differ, all from the
  ninja village's own new coast.) `tools/world/samepos.js` compares landmark positions: all the same.
- **Long flight**: 28 stops over two laps. Textures level off at 199 and shaders at 244 in lap one; geometries went
  969 → 1,037 from the end of lap one to the end of lap two.
- three r170 (website) and r128 (Claude app) both render. The final r128 check used the app's own page and files: nine
  views at Medium and Low, the ninja village and three airport runways, no console errors.
- **Broken pixels**: `tools/world/nan.js` looks for NaN, infinite and negative pixels in the sky (11 sun heights, 4
  altitudes, 2 weathers, 8 directions) and in finished frames, and for see-through materials that make three.js draw the
  scene twice. None found on r170 or r128, after guards were added where a graphics card may misbehave.
- **Beast arenas**: all nine looked at on Medium with their beast. **Reflections** on High and Ultra: shore, coast and
  low over the sea, by day and at sunset. Nothing wrong found in either.
- **Distant-landmark shaders** are all built while loading, on r128 too (counted: none added after looking round from six
  places).

## Known limits

- Not tested on a real graphics card, so real frame rates are unknown.
- A few aircraft and waterfall shaders, which are not part of this work, are still built on first sight on r128.
- Storms seen from above are heavy with cloud; the smallest folds look a little busy near the horizon.
- On Low, storm towers are stacks of soft drawn clouds, simpler than on the other presets.

## Tools

`node tools/world/shoot.js <url> <folder> <views|all> [quality]` takes the pictures, `cost.js <url> <quality> <views>`
measures, `heights.js` and `samepos.js <old url> <new url>` compare two builds.

## Before and after

Medium unless named otherwise. Same camera, time and weather.

### 300 m up
| Before | After |
|---|---|
| ![](low300-before.jpg) | ![](low300-after.jpg) |

### 3 km up
| Before | After |
|---|---|
| ![](mid3k-before.jpg) | ![](mid3k-after.jpg) |

### 12 km up
| Before | After |
|---|---|
| ![](high12k-before.jpg) | ![](high12k-after.jpg) |

### Coast
| Before | After |
|---|---|
| ![](coast-before.jpg) | ![](coast-after.jpg) |

### Shoreline from the ground
| Before | After |
|---|---|
| ![](beach-before.jpg) | ![](beach-after.jpg) |

### Desert edge
| Before | After |
|---|---|
| ![](desertedge-before.jpg) | ![](desertedge-after.jpg) |

### Canyon from the ground
| Before | After |
|---|---|
| ![](desert0-before.jpg) | ![](desert0-after.jpg) |

### Forest from above
| Before | After |
|---|---|
| ![](forestabove-before.jpg) | ![](forestabove-after.jpg) |

### Farmland
| Before | After |
|---|---|
| ![](farmland-before.jpg) | ![](farmland-after.jpg) |

### Mountains
| Before | After |
|---|---|
| ![](mountains-before.jpg) | ![](mountains-after.jpg) |

### Rock face
| Before | After |
|---|---|
| ![](cliff-before.jpg) | ![](cliff-after.jpg) |

### River valley
| Before | After |
|---|---|
| ![](river-before.jpg) | ![](river-after.jpg) |

### Meadow in shade, ground level
| Before | After |
|---|---|
| ![](meadow0-before.jpg) | ![](meadow0-after.jpg) |

### Open ground (was a wood; trees moved with the new woodland map)
| Before | After |
|---|---|
| ![](forest0-before.jpg) | ![](forest0-after.jpg) |

### Cloud field from below
| Before | After |
|---|---|
| ![](cbelow-before.jpg) | ![](cbelow-after.jpg) |

### Among the clouds
| Before | After |
|---|---|
| ![](camong-before.jpg) | ![](camong-after.jpg) |

### Flying through cloud
| Before | After |
|---|---|
| ![](cloudin-before.jpg) | ![](cloudin-after.jpg) |

### Above the cloud sea
| Before | After |
|---|---|
| ![](csea-before.jpg) | ![](csea-after.jpg) |

### Sunrise
| Before | After |
|---|---|
| ![](sunrise-before.jpg) | ![](sunrise-after.jpg) |

### Noon
| Before | After |
|---|---|
| ![](noon-before.jpg) | ![](noon-after.jpg) |

### Sunset
| Before | After |
|---|---|
| ![](sunset-before.jpg) | ![](sunset-after.jpg) |

### Dusk
| Before | After |
|---|---|
| ![](dusk-before.jpg) | ![](dusk-after.jpg) |

### Night
| Before | After |
|---|---|
| ![](night-before.jpg) | ![](night-after.jpg) |

### Overcast
| Before | After |
|---|---|
| ![](overcast-before.jpg) | ![](overcast-after.jpg) |

### Storm
| Before | After |
|---|---|
| ![](storm-before.jpg) | ![](storm-after.jpg) |

### Storm cells from 9 km
| Before | After |
|---|---|
| ![](stormabove-before.jpg) | ![](stormabove-after.jpg) |

### Low preset
| Before | After |
|---|---|
| ![](preset-low-before.jpg) | ![](preset-low-after.jpg) |

### Smooth preset
| Before | After |
|---|---|
| ![](preset-smooth-before.jpg) | ![](preset-smooth-after.jpg) |

### High preset
| Before | After |
|---|---|
| ![](preset-high-before.jpg) | ![](preset-high-after.jpg) |


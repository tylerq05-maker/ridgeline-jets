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
  shadows. Low uses a drawn cloud atlas.
- **Water, light, finish** (`js/world.js`, `js/post.js`): sea reflects the new sky, one tone curve, sky and ground
  bounce light, anti-aliasing and sharpening in one pass.

## Cost

Frame time in milliseconds, 640×360, **software rendering** (no graphics card was available). Only the old/new ratio
means anything; these are not frame rates. Old = commit 47311df. Old and new were run alternately; best run shown.
Medium, Smooth and High: 2 or more runs each. Low: 3.

| View | Medium old → new | Smooth old → new | High old → new | Low old → new |
|---|---|---|---|---|
| Ground | 970 → 512 | 953 → 540 | 1310 → 957 | 131 → 121 |
| 300 m | 975 → 382 | 1009 → 388 | 1465 → 637 | 131 → 119 |
| 3 km | 813 → 401 | 855 → 429 | 2105 → 667 | 134 → 142 |
| 12 km | 203 → 256 | 212 → 269 | 419 → 367 | 136 → 123 |
| Coast | 1206 → 435 | 1253 → 443 | 2000 → 625 | 146 → 162 |
| In cloud | 700 → 403 | 694 → 426 | 1569 → 776 | 160 → 162 |
| Cloud sea | 441 → 333 | 450 → 400 | 1176 → 612 | 148 → 178 |

- Slower than before: 12 km on Medium and Smooth (about 26%, still the cheapest view on those presets), and on Low the
  cloud sea (about 20%) and coast (about 11%). Low differences under about 10% are within the noise.
- The village's dragon is hidden beyond 8 km in **both** builds for these numbers. It was drawn from any distance and
  swamped the comparison (the village's own code now hides it beyond 16 km).
- Medium at 300 m: draw calls 350 → 365, triangles 2.48 M → 1.27 M, scene textures about 497 → 519 MB (estimated from
  image sizes, without compression).
- Loading in the same software renderer: menu 14.8 s → 15.5–16.7 s, into flight 31–36 s → 33–34 s.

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
- Not looked at in the new light: the beast arenas, and reflections on High and Ultra.

## Known limits

- Not tested on a real graphics card, so real frame rates are unknown.
- Cloud tops look rather flat and a little grainy from 12 km.
- About ten small shaders for distant landmarks are still built in the first seconds of flight, in the background where
  the browser supports it.
- On Low, clouds have slightly hard outlines.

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


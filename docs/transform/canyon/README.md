# Talcarra, the canyon city

A city carved into both walls of the canyon at 3850 / -10600, six terraces high (6 to 354 m). It is an original place. Fly in from the sea through the gate, up the water street, under or over the bridges, and round the citadel. The middle of the canyon stays open.

![Gate and basin by day (website) and by night (Claude app's three.js)](day-night.jpg)

| File | What |
|---|---|
| `js/canyon-kit.js` | the plan: middle line, walls, terrace heights, `CC.at(wall, d, out)` |
| `js/canyon-models.js` | twelve carved house fronts, houses on the rim, windmill, stalls, moored boats |
| `js/canyon-city.js` | rock walls, terraces, all houses in blocks (`CC.put`), trees |
| `js/canyon-street.js` | sea gate with homes, bridges, water curtain, wild rock (`CC.crag`, `CC.tube`) |
| `js/canyon-heart.js` | hall of the sun, citadel, great fall, pavilion islands |
| `js/canyon-life.js` | lifts, windmills, cable cars, people, boats, balloons, sounds, map entry |
| `js/canyon-wonders.js` | falcons at the sea, sky clock, leaping water, rim towers and gardens, pennants, night show |

## The wonders

![Lagoon by day, falcons at sunset, both by night](wonders.jpg)

- Two stone falcons, about 535 m high, stand in the sea before the gate; their raised wings meet over the channel. Free to fly under up to 340 m.
- The sky clock: three nested rings of 158 m radius and less turn over the citadel round a golden globe, 706 m up. Free between the ribs and rings, not through the globe.
- Eight arcs of water leap from the rim into the lagoon; twenty fountains dance round the citadel.
- Turquoise lagoon: uniform `lagoon` in the water material (js/world.js), tied to the sunlight.
- The rim: spires, domes, hanging gardens, a water channel between flower beds, and a belt of trees and grass (terrain works in `js/canyon-kit.js`).
- When a jet flies in at more than 60 m/s: fireworks, tall fountains and a bell, then a pause of 45 s. Sky lanterns rise at night.

## Checked
- Three r128 and r170, Medium and Low; day, sunset and night pictures.
- Straight test lines: free along the middle of the street at 25 to 95, 205, 265 and 430 m, round the citadel, and out over the fall under and over the crown bridge. Bridge piers, the bridge town and the gate arch stop a jet.
- People stand on the ground; all eight places build, unload and build again the same way.
- Sound near the gate -19 dB and at the basin -15 dB; 4 km away -52 and -39 dB.
- Windows behind walls: `hall`, `winds`, `rose`, `market`, `columns` and the gate homes had their doors hidden by the wall; fixed.

- The wonders: test lines between the falcons, through the sky clock and round the citadel; all twelve places build, unload and build again the same way on Medium and Low; boats stay 18 m or more from the fountains; the greeting and night show ran in both three.js versions with a simulated jet. Longest page block while the whole city builds: 85 ms (software renderer).

## Cost
Before and after the wonders, r128, 640 x 360, software renderer (relative only):

| View | Quality | Draws before | after | Time before | after |
|---|---|---|---|---|---|
| Over the west rim | Medium | 539 | 538 | 444 ms | 474 ms |
| Over the basin | Medium | 439 | 447 | 434 ms | 451 ms |
| In the street | Medium | 662 | 647 | 636 ms | 621 ms |
| Over the west rim | Low | 489 | 478 | 210 ms | 194 ms |
| Over the basin | Low | 345 | 343 | 183 ms | 191 ms |

The savings come from one draw for all far trees (`W.plant(…, one)`), one mesh for all small falls (`X.sheet` with a list of strips) and larger squares for thin strips on Low (`site.cellsLow`).

The first version of the city against the empty canyon:

Medium, r128, 640 x 360, software renderer (compare only with each other; not real frame rates).

| View | Draw calls before | after | Triangles before | after | Time |
|---|---|---|---|---|---|
| From high in the south | 360 | 531 | 1134k | 1447k | +4 to +20 % |
| Over the west rim | 319 | 631 | 1207k | 1647k | +24 to +28 % |

Beyond its loading distance (9.5 km) it is neither built nor drawn. The whole city holds about 90 MB while the player is near and gives it back when far away.

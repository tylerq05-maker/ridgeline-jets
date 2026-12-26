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

## Checked
- Three r128 and r170, Medium and Low; day, sunset and night pictures.
- Straight test lines: free along the middle of the street at 25 to 95, 205, 265 and 430 m, round the citadel, and out over the fall under and over the crown bridge. Bridge piers, the bridge town and the gate arch stop a jet.
- People stand on the ground; all eight places build, unload and build again the same way.
- Sound near the gate -19 dB and at the basin -15 dB; 4 km away -52 and -39 dB.
- Windows behind walls: `hall`, `winds`, `rose`, `market`, `columns` and the gate homes had their doors hidden by the wall; fixed.

## Cost
Medium, r128, 640 x 360, software renderer (compare only with each other; not real frame rates).

| View | Draw calls before | after | Triangles before | after | Time |
|---|---|---|---|---|---|
| From high in the south | 360 | 531 | 1134k | 1447k | +4 to +20 % |
| Over the west rim | 319 | 631 | 1207k | 1647k | +24 to +28 % |

Beyond its loading distance (9.5 km) it is neither built nor drawn. The whole city holds about 90 MB while the player is near and gives it back when far away.

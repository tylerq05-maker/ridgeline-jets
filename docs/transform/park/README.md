# Starwick, the amusement park

"Where the star came down": a star fell on an empty island, and lamplighters built a park round it. 5.5 km across, 48.5 km west of home (bearing 280 degrees). Free Flight has it as a start: *Starwick (theme park)*.

Code: `js/park.js` (site, materials, light), `-land` (ground, planting, gate, hotel), `-town` (buildings), `-tracks` and `-coasters`, `-rides`, `-life`, `-show`, `-music`, `-secrets`. People, cars, boats, events and ambient sound come from the life kit.

## Lands
Lantern Quay (entrance, hotel The Long Evening, stage), Comet Row, Emberdeep, Skyrook Heights, Nightgrove with the Lullwater water park, Tidehollow, Cogwillow. In the middle of the lagoon stands the Great Wick, about 1 km high, with the star in its lantern.

## Coasters
| Name | Type | Length | Top | Speed | Lap | Trains |
|---|---|---|---|---|---|---|
| Quickmatch | launched, looping | 7,311 m | 331 m | 317 km/h | 288 s | 3 × 10 cars |
| Anvilfall | vertical drop | 6,262 m | 473 m | 332 km/h | 350 s | 3 × 12 |
| Rookwing | flying, under the rail | 5,146 m | 279 m | 246 km/h | 280 s | 3 × 9 |
| Undertow | through a mountain and under a lake | 5,280 m | 238 m, down to -21 m | 250 km/h | 303 s | 3 × 10 |
| Old Grumbler | wooden | 5,919 m | 167 m | 192 km/h | 366 s | 3 × 10 |

## Other rides
The Old Moon (wheel, 554 m, 48 cabins), The Quench (drop tower), The Long Argument (pendulum), The Weathervane (turning observation tower), Featherfall (swings), The Butterchurns, The Cinder Wheel, Pim's Moth Flight, The Tide Round (carousel), Knockabout (bumper cars), Timberfall (log flume), The Bother (rapids), Thistledown Manor, The Dawdle (lazy river), The Big Ladle, the Lullwater wave pool and slides, The Lamplighter Line (monorail), boats on the lagoon.

## Shows
- By day, on their own schedule: parade of seven floats, stage, fountains, balloons, stunt riders.
- **Starwake**, the night show, 123 s: near the park press `'` or the LIGHT THE WICK button in the event panel. It can be repeated. `\` watches it.
- The Lamplighter's Round: nine lantern hoops, 13.5 km, begins by flying low through the main gate.
- Two secrets: one in the sky at any hour, one in the water at night.

## Visitors
Walking crowd plus detailed people: Low 10,000 + 2,900, Medium 32,500 + 4,700, High 48,600 + 5,500, Ultra 64,100 + 6,800.

## Measured (headless, software renderer)
Processor work per frame at 640 × 360, better of two samples, park and ninja village taken in turn. Compare the columns with each other; they are not frame times on a real graphics card.

| View | Medium: park day / night / finale | Medium: village day / night | Low: park day / night / finale | Low: village day / night |
|---|---|---|---|---|
| 2,500 m | 478 / 400 / 497 | 443 / 462 | 214 / 168 / 209 | 226 / 224 |
| 1,000 m | 514 / 423 / 668 | 510 / 586 | 194 / 209 / 215 | 200 / 199 |
| 300 m | 423 / 500 / 582 | 485 / 463 | 191 / 189 / 217 | 195 / 215 |
| close | 446 / 479 / 496 | 504 / 452 | 183 / 198 / 221 | 192 / 213 |

- All five coasters over full laps: car centres 0.0 cm off the track, wheels within 33 cm of the drawn rail, direction within 1.3 degrees, bank within 2.5 degrees, at least 273 m between trains, no drift after 50 laps.
- Wheel cabins sway at most 1.7 degrees. 30 simulated minutes: no error, no memory growth. Finale five times in a row: 123.1 s each, clean reset.
- The world outside a 3.2 km circle and every other landmark are unchanged.
- Level at the master output: 8 km -27 dB, promenade -20 dB, Anvilfall valley -24 dB, finale -19 dB (peak 0.53), muted silent.

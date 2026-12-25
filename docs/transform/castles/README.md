# The nine giant castles

Files: `js/castles-giant.js` and `js/castle.js` (the castles), `js/castle-kit.js` (their materials and solid shapes), `js/loc-castles.js` (people, guards, events), `js/loc-castlelands.js` (everything below). Pictures: `before-after.jpg` (left before, right after), `powder-volley.jpg`.

## What was weak, and what was done
| Weak | Done |
|---|---|
| The castles stood on bare green discs | Fields with hedges and orchards in two rings, a village with a green, market and road, wagons, walkers, sheep and cows. Tidewatch: a harbour village on piles with a hoist up the cliff |
| No way up to gates that stand high | Ramp (Emberspire, Sunring), viaduct over the lava (Hearthfire), hairpin road (Crane Peak), moat bridge (Ironmoat). They are solid |
| Courtyards were large and empty | Formal gardens (koi ponds at Crane Peak), tents, stalls, trees, banners, more people |
| Fires looked like brown balls by day | Fire bowls with a flame |
| Hardly any light at dusk | Windows and fires start to glow while the sun goes down |
| Silverfall's falls were flat white strips | Falling streaks |
| Highkeep had no event | The powder volley: two great slings throw coloured powder over the valley |
| Older faults found on the way | Square, few-sided and rocky bases were solid as circles, at Crane Peak up to 290 m in front of the visible wall. The solid shape now follows the sides. People floated 1 m (Crane Peak, Sunring, Hearthfire, Tidewatch), Sunring's gate guards stood in the air |

## Speed, old → new
Software renderer, best of 7, relative only: these are not frame rates.

| View | Low | Medium |
|---|---|---|
| Emberspire 2,000 m / 500 m | +3 % / -1 % | +3 % / 0 % |
| Ironmoat 2,000 m / 500 m | +3 % / not measured | 0 to +6 % / +3 % |
| Crane Peak 500 m | +2 % | +5 % |
| Hearthfire | -5 % (500 m) | +5 % (2,000 m) |
| Tidewatch 500 m | +7 % | +1 % |
| Highkeep 500 m / courtyard | +2 % / +4 % | +2 % / not measured |
| Silverfall 500 m | +3 % | not measured |
| Sunring 500 m | -6 % | not measured |
| Stormspire 2,000 m | -11 % (noise) | not measured |

Draw calls rise by 4 to 60 per view. Fly-ins at Emberspire and Ironmoat on Low: no new kind of freeze; the longest building step seen in the castle lands is 13 ms.

## Tests
- `tools/transform/castles.js`: pictures, timings and events from castle-local views. All nine looked at on r170 (Medium) and r128 (Low).
- All nine events run through to the end on r170 and r128, no errors.
- Terrain heights (4,000 points), every landmark and every life-kit site are where they were.
- People checked against the solid floors. The harbour piers and some courtyard floors are not solid, so the tool reports those people wrongly.
- Sound measured at all nine by day, at 4 km and during the event: heard, left and right differ, quieter far away. Nobody has listened to it.

Later: houses and harbour made solid, and the outer half of three ramps, which had no effect at first (docs/transform/country/README.md).

Not tested: a real graphics card, a phone, crashing into the new ramps in play. Tents are not solid.

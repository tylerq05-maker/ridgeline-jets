# Dogfight effects: before and after

In every picture the top row is before and the bottom row after (Medium, noon, website build), at the same moments.
`three-kills` · `gun-kill` · `gun-hits` (cropped close-up) · `damage` · `crash` · `water-crash`

## Cost of the same scripted moments
`node tools/world/fight.js <url> <low|medium> cost`, old and new running side by side at 480x270.
Milliseconds come from a **software renderer**: compare old with new only, they are not frame rates.
Each cell is the worst sampled frame of the moment, before → after.

| Moment | Whole frame ms | Effects only ms | Draw calls | Peak particles |
|---|---|---|---|---|
| Gun burst, Low | 102 → 102 | 4.9 → 4.2 | 235 → 236 | 1233 → 297 |
| Gun burst, Medium | 402 → 410–429 (*) | 7.0 → 7.2 | 390 → 392 | 1200 → 401 |
| Missile kill, Low | 118 → 110 | 18 → 10 | 353 → 342 | 1152 → 330 |
| Missile kill, Medium | 366 → 357 | 19 → 13 | 471 → 426 | 1902 → 665 |
| Three kills close by, Low | 193 → 123 | 98 → 22 | 384 → 333 | 3054 → 537 |
| Three kills close by, Medium | 452 → 369 | 112 → 26 | 736 → 567 | 5279 → 998 |
| Wreck hits the ground, Low | 106 → 85 | 37 → 11 | 248 → 248 | 480 → 198 |
| Wreck hits the ground, Medium | 298 → 256 | 63 → 16 | 552 → 552 | 820 → 319 |

(*) Level within noise: two earlier pairs on Medium gave 372 → 372 and 382 → 383. The 1 or 2 extra draw calls are the
scraps of panel. App build (r128): three kills on Low 192 → 117 ms, effects only 102 → 18 ms.

First kill of a flight on Low: the old code built 2 new shaders in the middle of the fight (3 in the app build), the new
code builds none; worst frame 127 → 97 ms on the website build (one pair of runs; Medium showed no clear difference).

## How it works
- `FX.burn`: one particle is both flame and smoke. It burns, cools and goes on as sunlit smoke, so a blast needs far fewer.
- `FX.laid`: puffs in a trail are drawn out along the path, so a trail is a band and not a string of beads.
- `FX.STREAK`: sparks are streaks along their motion. `FX.flash` allows three big flashes a second.
- Particle buffers draw only the stretch that is alive. Debris is instanced; ribbons, fireballs and rings are pooled.

## Tests
`tools/world/fight.js` (scripted moments: cost, first use, pictures) and `tools/world/fightplay.js` (real game loop).

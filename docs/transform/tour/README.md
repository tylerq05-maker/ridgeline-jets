# Final tour, 25 December

One view of every location, the version before the cities, airfields, castles and wild places were rebuilt (c0acf95) against today's. Both versions run side by side and take turns (tools/transform/duel.js), 28 frames each on Low, 16 on Medium. **Software renderer: only the ratio counts, these are not frame rates.** Single views vary by about 5 points. Rows with * were repeated with more frames, because the first run was over +10 %.

| Place | Low | Medium | Note |
|---|---|---|---|
| Emberspire* | +2 % | +1 % | view faces a wall; 500 m and 2 km in castles/README.md: -1 to +3 % |
| Silverspire | -1 % | +7 % | view faces a wall; 500 m in castles/README.md: Low +3 % |
| Stormspire* | +6 % | +1 % |  |
| Ironmoat | -1 % | -4 % |  |
| Hearthvale | -41 % | -33 % |  |
| Tidewatch | +4 % | +3 % |  |
| Sunring | +4 % | -1 % |  |
| Cranepeak* | +3 % | +4 % |  |
| Highkeep | +4 % | +3 % |  |
| Carrier* | +4 % | +3 % |  |
| Sandstone | +1 % | +1 % |  |
| Ironwood | +3 % | -5 % |  |
| Hidden base | -1 % | -1 % |  |
| Dubai airport | +8 % | -8 % |  |
| Lukla | +2 % | -12 % |  |
| Gull cay | 0 % | +1 % |  |
| Wreck | -3 % | -5 % |  |
| Everest camp | +6 % | +2 % |  |
| Everest summit | +9 % | -1 % |  |
| Summit | 0 % | -1 % |  |
| Observatory | +4 % | +7 % |  |
| Arch | +8 % | -2 % |  |
| Redwoods | -9 % | -24 % |  |
| Sky bridge | -3 % | -46 % |  |
| Sky fortress | -7 % | -7 % |  |
| Ice fortress | +1 % | +1 % |  |
| Sky monastery | +1 % | +6 % |  |
| Cliffside | -1 % | -40 % |  |
| Lantern quay | -4 % | -10 % |  |
| Cape halcyon | -4 % | +4 % |  |
| Glassworks | +2 % | +1 % |  |
| Ashmantle | - | - | not comparable here (the old camera is inside a cloud); see WILD.md: Medium -50 to +11 %, Low -5 to +10 % |
| Huefold | -40 % | -59 % |  |
| Millrace | -6 % | -6 % |  |
| Kelpwick | - | - | not comparable here (the place has moved since); see WILD.md: Medium -8 %, Low -19 % |
| Ye court | 0 % | -3 % |  |
| Starwick* | -1 % | -7 % | already there in the old version |

Cities, 500 m on Low: San Francisco +5 and +6 %, Chicago +1 and -1 %, Hong Kong -17 %. Other city views: ../CITIES.md. Dam, lighthouse, lake: ../SPEED.md (at most about +10 %). Countryside: ../country. Cape Halcyon and Lantern Quay close up: ../edges.

## Open
**Canyon Bridge on Low, close up: +13 to +20 %** (Medium is met). Measured again by hiding one part at a time: no part costs more than the measuring noise by itself. Larger joined squares did not help, shadows cost nothing extra, and the plainest possible material would win 6 points. Only fewer railings, people and vehicles would bring it under +10 %, so it stays.

## Hong Kong's long step
On the approach on Medium, one run each: the extra time of the longest drawn frame fell from 6.6 s to 1.0 s; at 38 km, where the forest shadows used to cost 1.7 s, no step is left among the five longest.

## Long flight
`node tools/transform/laps.js URL low 3 cities`: three laps past 58 stops (every location and the eight cities), new renderer, no errors.

| After | Models | Textures | Shaders | Script memory | Data buffers |
|---|---|---|---|---|---|
| start | 834 | 97 | 207 | 74 MB | 230 MB |
| lap 1 | 5969 | 275 | 284 | 323 MB | 1048 MB |
| lap 2 | 6046 | 284 | 286 | 325 MB | 1052 MB |
| lap 3 | 6044 | 284 | 286 | 325 MB | 1052 MB |

Nothing leaks, but in that version a location stayed in memory once visited.

**Since then places far behind you are unloaded** (js/lifekit.js, `LK.unload`; rules in LIFEKIT.md), and cities and the park give back their copy on the graphics card beyond the horizon. The same 58 stops, Low, new renderer:

| After | Models | Places loaded | Script memory | Data buffers | Graphics card (from the start of the tour) |
|---|---|---|---|---|---|
| lap 1, unloading off (`HOLD=1e9`) | 5653 | 95 | 324 MB | 1049 MB | 430 MB |
| lap 1 | 2911 | 37 | 286 MB | 799 MB | 202 MB |
| lap 2 | 3054 | 35 | 290 MB | 801 MB | 277 MB |

On Medium with the old renderer (the Claude app), lap 1 ends with 105 MB of places (limit 110), 1103 MB of data buffers and 300 MB on the graphics card (starting from 317 MB of buffers); no comparison without unloading was made there.

What is left is mostly the basic models of the eight cities, Starwick and the village (about 565 MB), which stay built.

## Low pass over water and desert
The table above was measured before the new wakes (js/lowpass.js, 20d3433). This is 853869a against 20d3433, a pass at 250 m/s, 14 m up, on the new renderer (tools/transform/lowpass.js); pictures in `low-pass.jpg`.

| | Low | Medium |
|---|---|---|
| Water | +3 % | +1 % |
| Desert | +4 % | 0 % |

On the old renderer, Low: water +6 %, desert -1 %, no errors.

The longest step of the script grew from 4 to 15 ms over water on Medium, and stayed under 14 ms elsewhere (one pass each). The forest wave was not measured.

## Pictures
`before-after.jpg`: left before, right today, in pairs. Closer pictures are in each location's own folder; Starwick is new and has no "before".

Not tested: a real graphics card, a phone. Sound was measured, nobody has listened to it.

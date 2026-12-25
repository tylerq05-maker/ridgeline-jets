# The cities: how they are built and measured

| File | What it does |
|---|---|
| js/facade.js | One facade shader for every real building: bases with shopfronts, recessed windows, mullions, cornices, pilasters, balconies, crowns; night windows; wet look. Also builds in small steps, prepares shaders before the first sight (`F.warm`, `F.join`) |
| js/osmcity.js | The real street map (footprints, heights): far skyline, middle tiles, close-up cells within 225 to 450 m |
| js/citydetail.js | Close-up geometry: shopfronts, awnings, fire escapes, balconies, roof gardens, water tanks, plant, helipads, cranes |
| js/streets.js | Lanes, crossings, kerbs, sidewalks, trees, lamps, signals, parking, parks and squares |
| js/cityedge.js | The town around the real map of Tokyo, Dubai, Hong Kong, Rio, Chicago and Tampa, laid out as map tiles so it shares facades, streets, cars and people; the traced harbour, bays, lake and rivers; the bridge islands |
| js/sf-homes.js | San Francisco's housing districts beyond the street map: painted streets, yards, parked and moving cars, bay-window fronts close up |
| js/citylife.js | Cars, buses, taxis with working signals, and people, in a bubble round the camera on the real streets |
| js/meteor.js | The meteor over New York (`]`, or the second row of the event panel; only the player starts it, `]` again turns time back). Everything is a function of `RJ.meteor.T`; each building's fate is an attribute (`aHit`) written while the sirens sound, drawn by a second facade material that is used only while there is damage. Hooks: `C.onMesh`, `C.after`, `C.still` in js/osmcity.js and js/citylife.js, `NYC.after`, and `wide`, `key`, `firm`, `E.hush` in js/lifekit-events.js. |
| js/cityevents.js, js/cityfire.js, js/cityshows.js | The shows: `CE.harbor` fireworks, `CE.parade`, `CE.fire`, `CE.concert`, `CE.race`, `CE.fountains`, `CE.droneShow`, `CE.stadium` … |

Start a show: fly near it and press `'` (or the button on the panel), `\` to watch. Test: `RJ.lifekit.events.trigger("nyc-harbor", true)`.

Tools: `node tools/world/city.js shots|cost|cross …` (pictures, frame cost, longest frames), `node tools/world/citytest.js <url> <cities>` (gates, roofs, events, Defend New York). `R128=<three.min.js>` runs either on the older renderer.

## What each city has
| City | Character | Big shows (test id) |
|---|---|---|
| New York | Manhattan's real plan, shop bases, fire escapes, water tanks, Times Square screens with invented brands | harbor fireworks with fireboats `nyc-harbor`, ticker-tape parade `nyc-parade` |
| San Francisco | bay-window houses on the hills, cable cars | sailing regatta `sf-regatta` |
| Tokyo | vertical shop signs, dense low blocks round tall centres | river fireworks `tokyo-river`, lantern boats `tokyo-lanterns` |
| Dubai | glass towers over sand and wide roads, palms | dancing fountains `dubai-fountain`, drones `dubai-drones`, dhows `dubai-dhows`; beach |
| Hong Kong | harbour on both sides, towers climbing the Peak, Kowloon with streets instead of loose boxes | harbour lights and junks `hk-harbor`; tram |
| Rio de Janeiro | balconies, seafront, Corcovado as a real hill, terraced hillside quarters, bay | carnival `rio-carnival`, bay fireworks `rio-bay`, football in a full stadium `rio-stadium`; beach |
| Chicago | brick and stone round the river, elevated railway, lake front | eights on the river `chicago-eights`, lake fireworks `chicago-lake`; elevated train |
| Tampa | palms, low suburbs with gardens, river and bay | treasure fleet `tampa-boats`, powerboats `tampa-powerboats`; tram |

All eight also have a fire with engines and ladders (`fire-<city>`) and an open-air concert (`concert-<city>`).

## Speed
Software renderer (no graphics card), so only the ratio before : after counts; these are not frame rates. The old and the new game stand open side by side and draw the same view in turn; milliseconds per frame, median of 3 to 8 rounds.

| Medium, before → after | 10 km | 2,000 m | 500 m | street | street at night |
|---|---|---|---|---|---|
| New York | night 1146 → **926** | | 1429 → **1157** | 1280 → **1103** | 1546 → **1220** |
| San Francisco | | 1100 → **957** | 994 → 1020 | 1005 → 1034 | 993 → **966** |
| Tokyo | 1170 → **799** | 1303 → **899** | 1360 → **972** | 1476 → **1069** | 1499 → **1083** |
| Dubai | 1192 → **940** | 1139 → **948** | 1009 → **817** | 815 → **739** | 855 → **785** |
| Hong Kong | 1186 → **978** | 1081 → **784** | 1055 → **897** | 1100 → **931** | 1061 → **911** |
| Rio de Janeiro | 1036 → **881** | 1156 → **887** | 1160 → **941** | 1369 → **1052** | 1404 → **1030** |
| Chicago | 1102 → **864** | 1170 → **931** | 1225 → **1123** | 1446 → **1217** | 1428 → **1276** |
| Tampa | 1164 → **906** | 1183 → **827** | 1233 → **900** | 1045 → **949** | 1051 → **878** |

| Low, before → after | 2,000 m | 500 m | street |
|---|---|---|---|
| New York | | | 559 → **550**, night 512 → **491** |
| San Francisco | 718 → **576** | 453 → 521 | 534 → **445** |
| Tokyo | 649 → **556** | 597 → **531** | 580 → **458** |
| Dubai | 660 → **520** | 541 → **501** | 441 → **389** |
| Hong Kong | 579 → **474** | 561 → **526** | 434 → **417** |
| Rio de Janeiro | 593 → **483** | 521 → **461** | 502 → **472** |
| Chicago | 706 → **623** | 594 → 608 | 600 → **535** |
| Tampa | 650 → **533** | 599 → **532** | 499 → **409** |

The two open views, measured again on 25 December with both versions taking turns in one run (tools/transform/duel.js; steadier than two separate runs, which differed by up to 25 points): 500 m on Low, San Francisco +5 and +6 %, Chicago +1 and -1 %, Hong Kong -17 %. Met.

San Francisco's street on Medium was 16 to 18 % slower until the trees were redone: overlapping leaf pictures cost more than all buildings together. Now the leaves are small in the picture itself, the crowns are a sixth smaller, and leaves take one shadow sample instead of the wide soft filter: 3 % slower than the old, empty street, and faster than it at night. Other streets after the same change, Medium: Chicago 1403 → **1047**, Tokyo 1436 → **1246**, Rio 1534 → **1050**.

Longest single step of the game's own work, flying in from 12 km and across at 250 m/s on Medium, in milliseconds. The first step after the test's own jump to 12 km counts in the "across" column unless noted:

| | on the way in, before → after | across, before → after |
|---|---|---|
| New York | 9,800 → **110** | 60 |
| San Francisco | built in one go before the measured stretch → 150 | 20 |
| Tokyo | 7,882 → **190** | 211 → 352 (at the jump; then 105 → **35**) |
| Dubai | 66 → 66 | 6,045 → **140** |
| Hong Kong | 135 → 208 | 45 → 70 (at the jump; then 41 → **26**) |
| Rio de Janeiro | 46 → **35** | 359 → **264** |
| Chicago | 45 → 70 | 322 → 325 (at the jump; then 39 → **33**) |
| Tampa | 3,475 → **187** | 64 → **34** |

These were measured before three later repairs against freezes; the first two were found by playing all eight cities one after the other:
- The sky's reflection made three.js throw away and rebuild a small shader every half minute, everywhere in the game. In that test it stopped the game for 0.5 to 2.0 s; now the same stretch stays under 0.05 s. (js/facade.js `steadyEnv`)
- A city more than 32 km away gives back its geometry and decoded map (js/osmcity.js `C.sleep`) and is laid out again on the way back; New York's old building list became flat arrays. JavaScript memory after a tour of all eight: 560 MB before, 343 MB now.
- The kit prepared its shaders for the screen instead of the buffer the world is drawn into (js/lifekit.js `warm`).

Measured again after these repairs, in one tour of New York, San Francisco, Dubai and Tampa with all their shows: longest step 184 ms. The single steps of 0.6 to 2.2 s seen once at the end of a tour of all eight do not come back when nothing else runs on the test computer: tour of the seven others, longest step 223 ms; four cities on r128, 131 ms. (Two of these tests at the same time give steps of up to 45 s: that is the test computer.)

Crossing New York at 250 m/s: planning the outskirts of a neighbouring city took up to 115 ms in one step, now under 15. Left: 200 to 350 ms once at 12 km, where an airport paints its runway pictures in one go (js/world.js `runwayEndTex`, the same before). In 6 of 12 runs of the new version one more step of 90 to 170 ms appeared at a changing place, in none of 5 runs of the version before the trees and lots, and in none of 10 with the profiler on; the city's own work was 3 ms of it in the one that was taken apart, and its cause is not known.

Drawing, traced draw by draw on a flight over all eight cities (Medium, software renderer; the tracing itself makes frames slower):
- Hong Kong's step of 1.2 s at 38 km is not the city: the flight passes over a forest there, and 1.0 s of it is the sun shadow of about 390 trees (js/trees.js, shadow map 2048 x 2048). The same trees cause steps of 0.5 to 1.6 s on the way to Chicago and San Francisco. Fixed since (cb554b7): measured again on 25 December, no step left there (tour/README.md).
- Hong Kong at 7.5 km (1.1 s) and Chicago at 8.6 km (1.2 s) were shaders built a second time. The volcano's lamp (js/realms.js) left the scene with its mountain, and three.js builds every lit shader again when the number of lamps changes. The volcano now borrows the explosions' lamp, which is always there: the number stays the same on all eight flights, and near the volcano there is one lamp less to compute. Those rebuilds are gone; the step at Chicago is now 0.8 s, for other reasons.
- The atomic blast (js/nuke.js) still adds a lamp of its own and has the same effect while it burns.
- The game's own work never took more than 0.4 s in a step (at 12 km, where the airport is built).

## Sound
`node tools/transform/sound.js <url> city-<id>=street <show>=<show>` on the kit's own channel, in dB (-20 is clearly audible, -100 is silence). It proves which sounds play and how loud; nobody has listened to it.

| City | On the pavement (left / right) | 100 m up | 500 m up | 30 km away |
|---|---|---|---|---|
| New York | -26 / -28 | -27 | -30 | silent |
| San Francisco | -23 / -30 | -27 | -30 | silent |
| Tokyo | -28 / -21 | -28 | -31 | silent |
| Dubai | -24 / -29 | -29 | -31 | silent |
| Hong Kong | -22 / -25 | -30 | -30 | silent |
| Rio de Janeiro | -34 / -30 | -29 | -30 | silent |
| Chicago | -22 / -19 | -24 | -26 | silent |
| Tampa | -26 / -28 | -29 | -31 | silent |

Always there: traffic from the cars that really drive near the ear, voices where people walk, the roar of the town from above, wind between towers; now and then a car horn or a passing siren (js/citylife.js `listen`). Until this version ordinary streets were silent, also in New York and San Francisco, although their sound had been ticked. During the shows: Tokyo fireworks -20, Dubai fountains -15, Hong Kong harbour -19, Rio carnival -17, Rio stadium -15, Chicago race -24. The other shows were not measured for sound.

## Tests
`citytest.js`: all gates free in all eight cities, points under roofs solid and above them free, every show runs to its end, Defend New York starts and plays, no errors, on three r170 and r128. Some straight lines between two gates cut a building corner, as they did before (longest: Rio, gate 2 to 3, 224 m, unchanged).

## Judged against the visual scorecard (0 to 3)
Art direction 2 · landmarks 2 · gates and bridges 2 · shows as interaction 3 · world 3 · materials 2 · lighting 2 · effects 3 · on-screen display 2 (unchanged) · speed evidence 3. Average 2.4. Open ground beside streets now has parking lots, planters and benches on Medium and up; larger areas further from a street are still plain. Weak points seen in the pictures: repeated office slabs in Tokyo's centre, Dubai's palm island is unlit at night, blurred open country between the towns of Rio.

Forest shadows and airports, fixed afterwards (software renderer, Medium, only the ratio counts). Near trees cast their shadow from one card each, square to the sun, cut from the impostor atlas and sorted nearest to the sun first (js/trees.js): flying low over a wood at 250 m/s, median drawn frame 1042 to 414 ms, worst 1594 to 657. The paving grain is painted once and tiled (js/world.js `pave`), and only one airfield is built per frame (js/airports.js): longest step 377 to 55 ms.

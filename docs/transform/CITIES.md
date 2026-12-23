# The cities: how they are built and measured

| File | What it does |
|---|---|
| js/facade.js | One facade shader for every real building: bases with shopfronts, recessed windows, mullions, cornices, pilasters, balconies, crowns; night windows; wet look. Also builds in small steps, prepares shaders before the first sight (`F.warm`, `F.join`) |
| js/osmcity.js | The real street map (footprints, heights): far skyline, middle tiles, close-up cells within 225 to 450 m |
| js/citydetail.js | Close-up geometry: shopfronts, awnings, fire escapes, balconies, roof gardens, water tanks, plant, helipads, cranes |
| js/streets.js | Lanes, crossings, kerbs, sidewalks, trees, lamps, signals, parking, parks and squares |
| js/citylife.js | Cars, buses, taxis with working signals, and people, in a bubble round the camera on the real streets |
| js/cityevents.js, js/cityfire.js, js/cityshows.js | The shows: `CE.harbor` fireworks, `CE.parade`, `CE.fire`, `CE.concert`, `CE.race`, `CE.fountains`, `CE.droneShow`, `CE.stadium` … |

Start a show: fly near it and press `'` (or the button on the panel), `\` to watch. Test: `RJ.lifekit.events.trigger("nyc-harbor", true)`.

Tools: `node tools/world/city.js shots|cost|cross …` (pictures, frame cost, longest frames), `node tools/world/citytest.js <url> <cities>` (gates, roofs, events, Defend New York). `R128=<three.min.js>` runs either on the older renderer.

## Speed
Software renderer (no graphics card), so only the ratio before : after counts; repeated runs differ by up to 20%. Milliseconds per frame, average of two alternating rounds.

| New York | 500 m | 150 m | street | 500 m night | street night |
|---|---|---|---|---|---|
| Medium before | 1150 | 985 | 733 | 1020 | 1041 |
| Medium after | 824 | 883 | 767 | 955 | 862 |
| Low before | 385 | 320 | 312 | | 330 |
| Low after | 349 | 309 | 360 | | 360 |

Longest freeze of the game's own work while crossing New York at 250 m/s on Medium: before 9.8 s (one frame: the neighbour cities were built in it), after 0.32 s (the first frame of the test), then under 0.05 s.

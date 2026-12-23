# The cities: how they are built and measured

| File | What it does |
|---|---|
| js/facade.js | One facade shader for every real building: bases with shopfronts, recessed windows, mullions, cornices, pilasters, balconies, crowns; night windows; wet look. Also builds in small steps, prepares shaders before the first sight (`F.warm`, `F.join`) |
| js/osmcity.js | The real street map (footprints, heights): far skyline, middle tiles, close-up cells within 225 to 450 m |
| js/citydetail.js | Close-up geometry: shopfronts, awnings, fire escapes, balconies, roof gardens, water tanks, plant, helipads, cranes |
| js/streets.js | Lanes, crossings, kerbs, sidewalks, trees, lamps, signals, parking, parks and squares |
| js/sf-homes.js | San Francisco's housing districts beyond the street map: painted streets, yards, parked and moving cars, bay-window fronts close up |
| js/citylife.js | Cars, buses, taxis with working signals, and people, in a bubble round the camera on the real streets |
| js/cityevents.js, js/cityfire.js, js/cityshows.js | The shows: `CE.harbor` fireworks, `CE.parade`, `CE.fire`, `CE.concert`, `CE.race`, `CE.fountains`, `CE.droneShow`, `CE.stadium` … |

Start a show: fly near it and press `'` (or the button on the panel), `\` to watch. Test: `RJ.lifekit.events.trigger("nyc-harbor", true)`.

Tools: `node tools/world/city.js shots|cost|cross …` (pictures, frame cost, longest frames), `node tools/world/citytest.js <url> <cities>` (gates, roofs, events, Defend New York). `R128=<three.min.js>` runs either on the older renderer.

## Speed
Software renderer (no graphics card), so only the ratio before : after counts. The old and the new game stand open side by side and draw the same view in turn; milliseconds per frame, median of 5 to 8 rounds.

| Medium | 500 m | 150 m | street | street at night | 2,000 m |
|---|---|---|---|---|---|
| New York before | 1490 | 1451 | 1531 | 1546 | |
| New York after | **1229** | **1307** | **1220** | **1220** | |
| San Francisco before | 1062 | 941 | 1068 | 1037 | 1191 |
| San Francisco after | **1014** | **927** | 1280 | 1222 | **1036** |

| Low | 500 m | street | street at night | 2,000 m |
|---|---|---|---|---|
| New York before | | 559 | 560 | |
| New York after | | **550** | **525** | |
| San Francisco before | 516 | 500 | | 721 |
| San Francisco after | 559 | 549 | | **593** |

Missed: San Francisco at street level on Medium is 18 to 20 % slower than before (the old street was empty: no trees, people, parked cars or pavements), and 8 to 10 % slower on Low at 500 m and in the street, within the spread of the runs.

Longest single step of the game's own work on the way in and across (250 m/s, Medium). The first frame after the test's jump to 12 km is left out:

| | before | after |
|---|---|---|
| New York | 9.8 s in one frame | 0.11 s on the way in, 0.06 s across |
| San Francisco | built in one go before the measured stretch | 0.02 to 0.06 s for the city itself, 0.15 s at worst with everything else on the way in; 0.02 s across |

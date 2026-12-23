# Airfields and military places

Shared parts: js/airfield-kit.js (jets, freighters, trucks, hangars, tower, shelters, paving, paint, lights, `AF.batch`). It is built on the life kit; nothing is loaded from outside, every shape is made in code.
Checks for every airfield: `tools/transform/runways.js` (take-off and landing on every runway), `takeoff.js` (freezes during a real take-off), `play.js`, `feet.js` and `sound.js` (use `START=runway` for the home base: it only exists for flights that start on its runway).

## Home airbase (Ridgeline Field)

Code: js/loc-airbase.js. Pictures: [before and after](home-before-after.jpg), [close-ups](home-details.jpg).

**What is there now**
- Flight line with a long sun roof and parked jets, four hangars with open doors and work going on inside, control tower with turning radar, fire station, wash rack, engine test corner with blast wall.
- Alert hangars and last-check pads with six armed jets right beside the start of the runway: the first thing you see from the cockpit.
- Hardened shelters, fuel farm, headquarters with barracks and parade ground, freight ramp with transports and helicopters, passenger terminal, ammunition bunkers, crash rescue post, grandstand, radar domes, fences, signs, floodlights.
- About 250 people and well over 100 moving or parked vehicles and aircraft. Two jets taxi round the ramp and never use the runway or its taxiway while you are near.
- The runway, its position, length, height and the start position are unchanged.

**Event: Alert scramble** (about 6 minutes with the landing). Press `'` near the base, `\` to watch. Klaxon, crews run, two jets start up, take off from the parallel strip, fly past low, land and taxi into the shelters. They wait whenever you are in the way.

**Also fixed on the way**: a sheet of river water hung over the hillside left of the runway; wild grass grew through new paving because the grass remembered the old ground (js/nearfield.js); the runway lamps could be drawn in full daylight.

**Second pass**
- Six armed jets with crews now stand on both sides of the runway start, close enough to see from the cockpit.
- The ramps are filled where the player looks: a second row of jets, strapped cargo, loaders, trucks, ladders, tool chests, tyre tracks.
- Grass could still grow through paving after flying past certain places: grass and boulders shared one memory of the ground with the same keys (js/nearfield.js, an old fault).
- The pale blurry puffs over the runway and slopes are the world's own valley mist (`W.mist` in js/world.js, `updateMist`): 98 camera-facing sprites placed at random 1.2 to 7.2 km from the camera, 70 to 240 m above the ground. They have a hard edge where they cut the ground or a building, and they are in the old version too. Not changed here, because every place in the world uses them.

**Speed** (software renderer on a test machine: only the comparison counts, these are not real frame rates). Old and new base were switched on and off in turn inside one running game; best and middle reading.

| Milliseconds per frame, old base → new base | Medium | Low |
|---|---|---|
| Cockpit at the start of the runway | 1084 → 1091, 1093 → 1109 | not measured this way |
| Standing on the flight line (an empty field before) | 906 → 1089, 1025 → 1091 (before the last saving) | 299 → 334, 336 → 366 |

Level from the cockpit on Medium. In the middle of the flight line the new base costs about 10 % on Low (a third before this pass) and between 6 and 20 % on Medium.
A complete take-off, 200 s, every frame timed: typical frame 314, slowest 5 % 447, longest 648, frames over twice the typical time 1 (the old base: 330, 478, 931 and 7). No shader had to be prepared during the flight.

**Third pass: paving and take-off freezes**
- The wide plain concrete here and at the other bases is broken up by repaired slabs, oil stains and tyre tracks (`aged` in js/airfield-kit.js): only colours in the existing meshes, no new objects, pictures or draw calls.
- The one long frame about 5 s into every take-off was the reflection map: with the clock running it was redone every 5 s, whether or not the light had changed (js/world.js, an old fault). It is now made on the loading screen for the start height, and after that only when the sun, weather or height has clearly changed.
- The Claude app also lacked the shader preparation on the loading screen that the website has, so it prepared shaders during the take-off.
- Complete take-offs of 60 s in turn on the three r128 build of the app, Medium (relative only), frames over twice the typical time: app before this wave 2, 2, 4, 2, app with the new home base 3, 2, 1, 3 (so the base did not add any); a later series: before 2, 2, 3, 2, with both repairs 1, 1, 2, 1 and no long frame at 5 s in any run. The loading screen of the app took about 6 s longer on this slow test machine. Website: old version 0, 1, 1, new version 1, 1, 0.
- What is left is one frame at a changing moment, often when the model of another jet has just been downloaded (js/models.js). It is in the old version too.

**Scorecard** (own judgement from the pictures, 0 to 3, method in .claude/skills/threejs-aaa-graphics-builder)

| | Old | New | Why |
|---|---|---|---|
| Art direction | 1 | 2 | one colour family per area, working air force base instead of plain sheds |
| Hero (own jet, cockpit) | 2 | 2 | not part of this work |
| Obstacles (buildings, parked aircraft) | 1 | 2 | hangars, tower and jets with their own shapes and markings |
| Interactables (runway, event) | 1 | 2 | alert scramble with button, camera and sound; lit runway unchanged |
| World | 1 | 2 | layered, but the widest concrete is still plain in the foreground |
| Materials | 1 | 2 | slabs, tyre tracks, painted steel; trucks and containers are simple close up |
| Lighting | 2 | 2 | day good; night floodlights make the concrete rather even |
| Effects and motion | 1 | 2 | burners, dust, start smoke, moving crews; valley mist looks blurry |
| Interface | 2 | 2 | not part of this work |
| Speed evidence | 1 | 3 | same views before and after, full take-off timed |
| **Average** | **1.3** | **2.1** | below the 2.3 that the method calls premium |

**Tested**: take-off and landing in both directions with a simple test pilot: grades HARD and BUTTER, the same as in the old version (its steep approach from one end costs a quarter of the health in both), the whole scramble (9 phases), sound in quiet times and during the event, everybody standing on solid ground, no errors on three r170 and r128.

## The Coastal Carrier

Code: js/loc-carrier.js (the plain ship of js/carrier.js stays as the far version). Pictures: [before and after](carrier-before-after.jpg).

- Detailed hull with open hangar bays, boats, catwalks, painted deck, island with bridge windows, radars and mast, an escort frigate, parked jets with folded wings, about 80 people in coloured deck jerseys, boats, gulls and dolphins.
- **Event: Flight operations**. Two jets are led to the starboard catapult, launched, fly a circuit and land on the wires. The port catapult and the landing lane stay free for you.
- Tested: your own catapult start (75 m/s after 3.4 s) and landings on wires 2 and 3 with return to the catapult, as before; whole event; sound; r170 and r128.
- Speed, ms per frame before → after (relative only). Medium: catapult 850 → 822, deck 1040 → 1011, final approach 772 → 775. Low: catapult 403 → 333, deck 391 → 330.

## Sandstone, Ironwood and the Hidden Airbase

Code: js/loc-fields.js. Pictures: [before and after](bases-before-after.jpg).

- **Sandstone**: mud-brick fort with market court, sun roofs over the flight line, aircraft graveyard, palms, water tower, tents, horses. Event **Desert supply drop**: a transport drops nine loads on parachutes, crews collect them.
- **Ironwood**: timber hangars, log lodge with camp fire, fire watch tower, sawmill, water bombers, deer. Event **Forest fire**: fire engines roll out, two bombers drop red retardant, a helicopter empties its bucket.
- **Hidden Airbase**: three halls under rock with thick doors, camouflage nets, radar domes, guards. Event **Prototype flight**: a round pad opens, the lift brings up a flying wing, it floats, circles the valley and is gone.
- Runways, taxiways, their lights and the start positions are unchanged. Wild grass no longer grows through the Hidden Airbase's runway and ramp.
- Tested: take-off and landing from both ends of each runway; people on solid ground; all three events to the end; r170 and r128. **Known, not new:** an 81 m high billboard base stands 400 to 1100 m before Ironwood runway 18, so a flat approach from that side hits it. It did so before this work as well.

| ms per frame before → after (relative only) | Medium | Low |
|---|---|---|
| Sandstone runway / ramp | 1008 → 973 / 886 → 846 | 447 → 447 / 318 → 273 |
| Ironwood runway / ramp | 923 → 895 / 722 → 740 | 424 → 420 / 307 → 258 |
| Hidden runway / ramp | 1226 → 1102 / 1053 → 865 | 494 → 496 / 372 → 301 |

## The city airports

Code: js/loc-airports.js; ground, lawns and stands of the living-world ones in js/living.js. Pictures: [before and after](airports-before-after.jpg).

- Dubai, Chicago, Hong Kong and Rio, and in the living world Tokyo, Tampa, New York and San Francisco: terminal with piers and jet bridges, control tower, liners at the gates with steps, bag trains, tugs, fuel trucks and buses, car park, cargo, fire station, tyre marks, lit stands and roads at night, about 90 people at each.
- **Event: Water salute**. Fire engines line up, a liner lands and taxis under two arches of water to its gate, the crowd cheers. It keeps clear of your runway.
- **Old fault repaired**: a normal landing at the living San Francisco airport counted as a ditching in the sea. It now counts as a landing.
- Tested: take-off and landing from both ends at all eight airports (San Francisco: both runways); the event starts, can be watched and can be left at all eight, and was followed through every step at Dubai, Hong Kong and Rio; sound at Dubai and Tokyo; r170 everywhere, r128 at Dubai, Chicago, Rio and Tokyo.

| ms per frame before → after (relative only, best of 2 or 3) | Medium | Low |
|---|---|---|
| Dubai stands / Chicago stands | 1039 → 987 / 1168 → 812 | 308 → 291 / 277 → 263 |
| Hong Kong / Rio stands | 1059 → 961 / 1056 → 845 | 307 → 286 / 337 → 317 |
| Tokyo stands | 1002 → 805 | 319 → 336 (middle 327 → 376) |
| New York stands | 788 → 843 (middle 898 → 952) | 302 → 330 (middle 318 → 364) |

So level or faster, except New York (about 6 %) and, on Low, Tokyo and New York (5 to 15 % slower).
**Weak point:** the four living-world airports are much larger than the others; away from the gates their aprons are still wide open concrete.

## Lukla Mountain Strip and Gull Cay

Code: js/loc-strips.js. Pictures: [before and after](strips-before-after.jpg).

- **Lukla**: stone terminal, tower, hangar, 22 lodges, stupa, prayer wheels and flags, market, camp, yaks, trekkers. Event **Mountain rescue**: a helicopter fetches two climbers from a ledge with its winch.
- **Gull Cay**: palm-roof terminal, striped beacon tower, stilt huts and boardwalks, beach bar, float-plane dock, boats, swimmers, dolphins. Event **Float plane race** round marker buoys.
- The New York satellite picture used to lie over Gull Cay and made its sand grey; it now leaves the island out.
- Tested: take-off and landing from both ends of both strips; both events to the end on r170 and r128; sound.

| ms per frame before → after (relative only, best of 2 or 3) | Medium | Low |
|---|---|---|
| Lukla from the air / from the ramp | 1315 → 1143 / 1143 → 1214 (middle 1392 → 1220) | 384 → 380 / 387 → 386 (middle 392 → 462) |
| Gull Cay from the air / from the ramp | 925 → 888 (middle 939 → 1026) / 747 → 763 | 350 → 356 / 259 → 258 |

## The Crashed Bomber

Code: js/loc-wreck.js. Pictures: [before and after](wreck-before-after.jpg).

- **Old fault repaired**: the detailed bomber model arrived after the wreck had been cut, so two whole, shiny bombers stood in each other. The wreck is now really broken in two, sunk into its furrow and painted with faded camouflage and rust.
- Around it: torn frames, scaffold, floodlights, a recovery camp, parts laid out on canvas, saved engines, a memorial, a visitors' path, engineers, hikers, deer.
- **Event: The heavy lift**. A big helicopter hooks on engine number five, carries it over the wreck and sets it on the trailer; the crew cheers.
- Tested: people on solid ground, event to the end, sound, no errors; r170 and r128. The discovery and its XP are unchanged.
- Speed, ms per frame before → after (relative only, best of 3): from the air Medium 1041 → 1001, Low 315 → 311; close by (best of 2) Medium 1537 → 1489, Low 397 → 408.

## Scorecard for the last six (own judgement from the pictures, 0 to 3, old → new)

| | City airports | Living-world airports | Lukla | Gull Cay | Crashed Bomber |
|---|---|---|---|---|---|
| Models and shapes | 0.5 → 2 | 1 → 1.5 | 0.5 → 2 | 0.5 → 2 | 1 → 2 |
| Surfaces | 1 → 2 | 0.5 → 1.5 | 1 → 2 | 0.5 → 2 | 1 → 2 |
| Life and event | 0 → 2.5 | 1 → 2 | 0 → 2.5 | 0 → 2.5 | 0 → 2.5 |
| Light and night | 1 → 2 | 1 → 2 | 1 → 2 | 0.5 → 2 | 1 → 2 |

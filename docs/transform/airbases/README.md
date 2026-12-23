# Airfields and military places

Shared parts: js/airfield-kit.js (jets, freighters, trucks, hangars, tower, shelters, paving, paint, lights, `AF.batch`). It is built on the life kit; nothing is loaded from outside, every shape is made in code.
Checks for every airfield: `tools/transform/runways.js` (take-off and landing on every runway), `takeoff.js` (freezes during a real take-off), `play.js`, `feet.js` and `sound.js` (use `START=runway` for the home base: it only exists for flights that start on its runway).

## Home airbase (Ridgeline Field)

Code: js/loc-airbase.js. Pictures: [before and after](home-before-after.jpg), [close-ups](home-details.jpg).

**What is there now**
- Flight line with a long sun roof and parked jets, four hangars with open doors and work going on inside, control tower with turning radar, fire station, wash rack, engine test corner with blast wall.
- Alert hangars and a last-check pad with four armed jets right beside the start of the runway: the first thing you see from the cockpit.
- Hardened shelters, fuel farm, headquarters with barracks and parade ground, freight ramp with transports and helicopters, passenger terminal, ammunition bunkers, crash rescue post, grandstand, radar domes, fences, signs, floodlights.
- About 220 people and 98 moving or parked vehicles and aircraft. Two jets taxi round the ramp and never use the runway or its taxiway while you are near.
- The runway, its position, length, height and the start position are unchanged.

**Event: Alert scramble** (about 6 minutes with the landing). Press `'` near the base, `\` to watch. Klaxon, crews run, two jets start up, take off from the parallel strip, fly past low, land and taxi into the shelters. They wait whenever you are in the way.

**Also fixed on the way**: a sheet of river water hung over the hillside left of the runway; wild grass grew through new paving because the grass remembered the old ground (js/nearfield.js); the runway lamps could be drawn in full daylight.

**Speed** (software renderer on a test machine: only the comparison counts, these are not real frame rates)

| Milliseconds per frame, before → after | Medium | Low |
|---|---|---|
| Cockpit at the start of the runway | 1240 → 1247 | 550 → 508 |
| Start of the runway, looking left | 1264 → 1303 | |
| Over the apron | 1153 → 1185 | |
| From the air | 1073 → 957 | |
| Standing on the flight line (an empty field before) | | 256 → 343 |

Medium is equal within the noise of the measurement. On Low, standing right in the middle of the parked jets costs a third more than the empty field did.
A complete take-off, 200 s, every frame timed: typical frame 330 → 318, slowest 5 % 478 → 461, longest frame 931 → 742, frames over twice the typical time 7 → 2. No shader had to be prepared during the flight.

**Tested**: take-off and landing in both directions (landing grades GOOD and BUTTER, no damage), the whole scramble (9 phases), sound in quiet times and during the event, everybody standing on solid ground, no errors on three r170 and r128.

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

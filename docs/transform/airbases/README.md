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

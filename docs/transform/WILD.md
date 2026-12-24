# Wave 5: far realms and wild places

Each place has its own folder here with before (left) and after (right) pictures from the same spot.

| Place (id) | What it is now | Event | Files |
|---|---|---|---|
| Mount Everest (everest) | base camp in rows, icefall with ladders, rope teams, summit crew | The icefall breaks; Summit day | loc-peaks.js |
| The Mountain Summit (summit) | rock tower with a gap to fly through, mountain station, sky walk, launch ramp | The big launch | loc-peaks.js |
| The Mountain Observatory (observatory) | radio dish on legs over a round hall, small domes, campers | The big listen | loc-wonders.js |
| The Stone Arch (arch) | red rock arch in a stone garden, climbers, balloon field | Balloons through the eye | loc-wonders.js |
| The Giant Redwoods (redwoods) | giant grove, canopy walk, ranger station, camp | The canopy zip race | loc-redwoods.js |
| The Sky Bridge (skybridge) | natural limestone bridge with a lift, divers and ropes | The ribbon descent | loc-skies.js |
| The Sky Fortress (skyfortress) | star fort held up by balloons | Salute of the star battery | loc-skies.js |
| The Ice Fortress (icefortress) | ice-block town with an elevated ice run and a rink | The great ice run | loc-skies.js |
| Mount Ashmantle (firemount) | broad breached volcano, rim watch, bathing terraces, steam plant | Curtain of fire | loc-forge.js |
| Cindermere Glassworks (darktower) | glass flower, bottle kilns, garden of globes | The great pour | loc-forge.js |
| Huefold, the Dyers' City (citadel) | crescent of terraces, houses sorted by colour, dye vats, great loom to fly through | The long cloth | loc-valley.js |
| Millrace Gorge (elfvale) | water mills, flumes, a water organ, rafts | The gorge plays | loc-valley.js |
| Kelpwick Deep (bikini) | research and farming domes on the sea bed, spar platform above | The whale road | loc-deep.js |
| The Ye Monument (ye) | forecourt, two halls, gardens, plaza tram; statue, base and album monuments unchanged | The turning picture | loc-court.js |

Shared helpers for these places: js/loc-wild.js. The old models were removed from js/realms.js; ids, positions, discovery and XP stayed.

## Speed (old to new, same view, software renderer: relative only, never frame rates)
Two views per place and quality were measured, not all four distances. The rows marked * were measured again after the closing pass.

| Place | Medium | Low |
|---|---|---|
| Everest * | camp +6 %, from 3 km 0 % | camp +5 %, from 3 km +2 % |
| Summit | close +8 %, 300 m +6 % | close +4 %, far 0 % |
| Observatory | 300 m +3 %, far 0 % | close +11 %, far +8 % |
| Arch * | 300 m -1 %, 1 km +1 % | 300 m +9 %, 1 km 0 % |
| Redwoods | 300 m -21 %, far -22 % | 300 m -14 %, 1 km -28 % |
| Sky Bridge | 300 m -2 %, far -14 % | 0 to +1 % |
| Sky Fortress * | close -5 %, 1.5 km -2 % | close -7 %, 1.5 km -3 % |
| Ice Fortress | close +5 %, 300 m +1 % | close +6 %, far +1 % |
| Mount Ashmantle | terraces -50 %, far +11 % | -5 %, far +10 % |
| Cindermere | near +4 %, far +4 % | near +6 %, far +3 % |
| Huefold | near -67 %, far -18 % | near -24 %, far -25 % |
| Millrace * | near -74 %, 1 km -6 % | near 0 %, 1 km 0 % |
| Kelpwick * | near -8 % | near -19 % |
| Ye court * | near -60 %, 1.2 km 0 % | near +9 % (median of nine looks, +10 % by best value), 1.2 km +5 % |
| Far from everything | +5 % | not measured |

Large savings partly come from trees that used to stand right in front of the camera.

Fly-ins at 250 m/s (Medium): no new kind of freeze at Huefold, Kelpwick, Cindermere, Sky Fortress and the Ye Monument; the longest script step stayed at or below the old one or within the noise. Other places were not flown old against new.

After the closing pass the arch, Everest and Millrace were flown old against new on Low (scripts and drawing). The arch has one slower frame about 400 m before the place, as in the version before the pass.

## Closing pass
- Arch: 1.4 times larger (collision and the "through the eye" gate grow with it), lighter rock, lit at dusk; the sand ends in patches, drifts and scrub instead of a disc.
- Sky Fortress: ramparts with a grass bank, piers and gun ports, gardens in the arms, courts at the barracks, crag and cloud under the rim.
- Millrace: gravel banks and shallows over the square water edge, flowing surface, foam at stones and mill races.
- Ye forecourt: lawns, a green bank and groves round the edge; panels, fountains and stalls draw in fewer pieces.
- Kelpwick: three new coral forms with cheaper light.
- Everest: the Long Line, two cairn towers with flags across the icefall.
- Kit: see-through effects draw once instead of twice on r170 (forceSinglePass), a fountain is one emitter for all its jets.

## Checked
- All events run to the end without errors on r170 or r128, nearly all on both; cancelling half way was tested for five of the new-name places.
- Nobody floats or sinks (feet.js) apart from single frames on edges.
- Sound measured with sound.js at every place (left, right, distance, event); nobody has listened to it.
- All challenge routes and the wingsuit line: no new obstacle. All runways: same results as before.
- r128 crash fixed in the kit: every scattered copy now carries a colour.

## Known and older
- Ironwood runway 18: the test autopilot crashes on approach; same before this work.
- Upside-down trees above Kelpwick: solved. The Ninja Village stands 5.9 km from Kelpwick and its hills (up to 2.5 km high) reach over the undersea town, so they were seen from below. The village is now hidden while the camera is under its land or under water. The overlap itself is still there: seen from higher up, village hills stand where Kelpwick's sea should be. One of the two places would have to move to end that.

## Afterwards
- Kelpwick Deep moved to open sea at (47500, 15000), 32 km from the ninja village, whose hills used to reach over it. The village's
  own spot is now fixed in js/village.js: its search only succeeded because Kelpwick had deepened that sea. No other place moved.
- The nuclear blast borrows the explosions' lamp (FX.light, held with FX.lightHeld) instead of adding one: 1 new shader instead of 30.
- Replays work in Beast Hunt: js/beasts.js records the beast's bones with each sample (BH.snap / BH.pose). Not during a cutscene.

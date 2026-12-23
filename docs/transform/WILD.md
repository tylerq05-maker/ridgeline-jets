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
Two views per place and quality were measured, not all four distances.

| Place | Medium | Low |
|---|---|---|
| Everest | camp +3 to +5 %, far +7 % | not measured |
| Summit | close +8 %, 300 m +6 % | close +4 %, far 0 % |
| Observatory | 300 m +3 %, far 0 % | close +11 %, far +8 % |
| Arch | 300 m -5 %, far -2 % | close +10 %, 1 km +8 % |
| Redwoods | 300 m -21 %, far -22 % | 300 m -14 %, 1 km -28 % |
| Sky Bridge | 300 m -2 %, far -14 % | 0 to +1 % |
| Sky Fortress | close -7 %, far 0 % | close -16 %, 300 m -5 % |
| Ice Fortress | close +5 %, 300 m +1 % | close +6 %, far +1 % |
| Mount Ashmantle | terraces -50 %, far +11 % | -5 %, far +10 % |
| Cindermere | near +4 %, far +4 % | near +6 %, far +3 % |
| Huefold | near -67 %, far -18 % | near -24 %, far -25 % |
| Millrace | near -71 %, far -24 % | near -8 %, far -3 % |
| Kelpwick | near +10 %, far -4 % | near **+13 %**, far -6 % |
| Ye court | near -57 %, far +2 % | near **+15 %**, 1.2 km 0 % |
| Far from everything | +5 % | not measured |

Large savings partly come from trees that used to stand right in front of the camera.

Fly-ins at 250 m/s (Medium): no new kind of freeze at Huefold, Kelpwick, Cindermere, Sky Fortress and the Ye Monument; the longest script step stayed at or below the old one or within the noise. Other places were not flown old against new.

## Checked
- All events run to the end without errors on r170 or r128, nearly all on both; cancelling half way was tested for five of the new-name places.
- Nobody floats or sinks (feet.js) apart from single frames on edges.
- Sound measured with sound.js at every place (left, right, distance, event); nobody has listened to it.
- All challenge routes and the wingsuit line: no new obstacle. All runways: same results as before.
- r128 crash fixed in the kit: every scattered copy now carries a colour.

## Known and older
- Ironwood runway 18: the test autopilot crashes on approach; same before this work.
- From the surface above Kelpwick upside-down trees and mountains can show in the sky; same before this work, cause unknown.

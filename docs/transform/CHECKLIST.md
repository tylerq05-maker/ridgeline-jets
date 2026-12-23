# World transformation: master checklist

Goal: every location reaches the standard of the ninja village (js/village*.js) and Cape Halcyon (js/spaceport*.js) or better.

A box is ticked only after the work is built, tested on three r170 and r128, looked at in screenshots, and published.
Columns: **Look** (models, ground, light) · **Life** (people, vehicles, animals) · **Event** (a signature experience) · **Sound** · **Speed** (measured, no slower than before at the same views unless stated).

## Rules for every location
- New work is original: own names, shapes, colors, signs and characters. Real cities and real buildings are fine. Places that read as someone else's fictional world are rebuilt as original places, with new names; ids, positions, XP and discovery progress stay.
- Position, runways, collisions, navigation, missions and challenges that use the place keep working.
- Everything is generated in code. The Claude app build is near its size limit, so no new large binaries.
- People and vehicles come from the shared kit (js/lifekit.js), never a second system.

## Wave 0: foundation
| Item | Built | Tested | Published |
|---|---|---|---|
| Shared life kit: people, crowds, vehicles, boats, animals, event scheduler, ambient sound (js/lifekit*.js; docs/transform/LIFEKIT.md) | [x] | [x] | [x] |
| World graphics (ground, sky, clouds, trees, light), last pass (9258193, app v169; docs/world) | [x] | [x] | [x] |

## Wave 1
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| NEW: Starwick, the amusement park (js/park*.js; docs/transform/park; app v173) | [x] | [x] | [x] | [x] | [x] |
| The Great Dam (docs/transform/dam) | [x] | [x] | [x] | [x] | [x] |
| Sea Cliff Lighthouse (docs/transform/lighthouse) | [x] | [x] | [x] | [x] | [x] |
| Alpine Lake (docs/transform/lake) | [x] | [x] | [x] | [x] | [x] |
| The Canyon Bridge (docs/transform/bridge) | [x] | [x] | [x] | [x] | [ ] Medium met, Low +13 to +19% near the bridge |

Notes on the four locations:
- **Speed**: met at the dam, the lighthouse and the lake on Low and Medium (at most about 10% over before). Open at the bridge: met on Medium, on Low 13 to 19% over at 300 m and on the bridge (docs/transform/SPEED.md). Not measured on a real graphics card or a phone.
- **Sound**: measured with tools/transform/sound.js (which sounds play, loudness, left and right, quieter far away; docs/transform/SOUND.md); nobody has listened to it yet.

## Wave 2: cities
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| New York (docs/transform/nyc) | [x] | [x] | [x] | [x] | [x] |
| San Francisco Bay (docs/transform/sf) | [x] | [x] | [x] | [x] | [ ] 500 m on Low 13 to 15 % slower |
| Tokyo (docs/transform/tokyo) | [x] | [x] | [x] | [x] | [x] |
| Dubai (docs/transform/dubai) | [x] | [x] | [x] | [x] | [x] |
| Rio de Janeiro (docs/transform/rio) | [x] | [x] | [x] | [x] | [x] |
| Hong Kong (docs/transform/hk) | [x] | [x] | [x] | [x] | [ ] faster in every view; one drawing step of 1.2 s on the way in, tree shadows (js/trees.js) (software renderer) |
| Chicago (docs/transform/chicago) | [x] | [x] | [x] | [x] | [ ] faster except 500 m on Low, 8 to 11 % slower |
| Tampa (docs/transform/tampa) | [x] | [x] | [x] | [x] | [x] |

## Wave 3: airfields and military
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| Home airbase (js/loc-airbase.js, js/airfield-kit.js; docs/transform/airbases) | [x] | [x] | [x] | [x] | [x] |
| The Hidden Airbase (js/loc-fields.js) | [x] | [x] | [x] | [x] | [x] |
| Sandstone Air Base (js/loc-fields.js) | [x] | [x] | [x] | [x] | [x] |
| Ironwood Air Base (js/loc-fields.js) | [x] | [x] | [x] | [x] | [x] |
| The Coastal Carrier (js/loc-carrier.js) | [x] | [x] | [x] | [x] | [x] |
| City airports (Dubai, Chicago, Hong Kong, Rio and the living-world ones; js/loc-airports.js) | [x] | [x] | [x] | [x] | [x] |
| Lukla Mountain Strip (js/loc-strips.js) | [x] | [x] | [x] | [x] | [x] |
| Gull Cay Reef Strip (js/loc-strips.js) | [x] | [x] | [x] | [x] | [x] |
| The Crashed Bomber (js/loc-wreck.js) | [x] | [x] | [x] | [x] | [x] |

## Wave 4: castles and monasteries
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| Highkeep Castle | [ ] | [ ] | [ ] | [ ] | [ ] |
| Crane Peak Castle | [ ] | [ ] | [ ] | [ ] | [ ] |
| Emberspire Citadel | [ ] | [ ] | [ ] | [ ] | [ ] |
| Hearthvale Hold | [ ] | [ ] | [ ] | [ ] | [ ] |
| Ironmoat Bastion | [ ] | [ ] | [ ] | [ ] | [ ] |
| Silverspire Keep | [ ] | [ ] | [ ] | [ ] | [ ] |
| Stormspire Pinnacle | [ ] | [ ] | [ ] | [ ] | [ ] |
| Sunring Fortress | [ ] | [ ] | [ ] | [ ] | [ ] |
| Tidewatch Sea Keep | [ ] | [ ] | [ ] | [ ] | [ ] |
| Sky Monastery | [ ] | [ ] | [ ] | [ ] | [ ] |
| Cliffside Monastery | [ ] | [ ] | [ ] | [ ] | [ ] |

## Wave 5: far realms and wild places
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| Mount Everest | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Mountain Summit | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Mountain Observatory | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Giant Redwoods | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Stone Arch | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Sky Bridge | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Sky Fortress | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Ice Fortress | [ ] | [ ] | [ ] | [ ] | [ ] |
| Fire Mountain (original redesign) | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Dark Tower (original redesign, new name) | [ ] | [ ] | [ ] | [ ] | [ ] |
| The White Citadel (original redesign, new name) | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Hidden Valley (original redesign) | [ ] | [ ] | [ ] | [ ] | [ ] |
| Undersea town, id `bikini` (original redesign, new name) | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Ye Monument (surroundings and visitors only; statue unchanged) | [ ] | [ ] | [ ] | [ ] | [ ] |

## Wave 6: final sweep
| Item | Done |
|---|---|
| Ninja village and Cape Halcyon: small additions only, kept as they are | [ ] |
| Roads, railways, sea lanes and countryside between locations | [ ] |
| Full tour of every location, before/after pictures, speed table, long-session memory check | [ ] |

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
| Shared life kit: people, crowds, vehicles, boats, animals, event scheduler, ambient sound | [ ] | [ ] | [ ] |
| World graphics (ground, sky, clouds, trees, light), last pass (9258193, app v169; docs/world) | [x] | [x] | [x] |

## Wave 1
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| NEW: mega amusement park | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Great Dam | [ ] | [ ] | [ ] | [ ] | [ ] |
| Sea Cliff Lighthouse | [ ] | [ ] | [ ] | [ ] | [ ] |
| Alpine Lake | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Canyon Bridge | [ ] | [ ] | [ ] | [ ] | [ ] |

## Wave 2: cities
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| New York (docs/transform/nyc) | [x] | [x] | [x] | [x] | [x] |
| San Francisco Bay | [ ] | [ ] | [ ] | [ ] | [ ] |
| Tokyo | [ ] | [ ] | [ ] | [ ] | [ ] |
| Dubai | [ ] | [ ] | [ ] | [ ] | [ ] |
| Rio de Janeiro | [ ] | [ ] | [ ] | [ ] | [ ] |
| Hong Kong | [ ] | [ ] | [ ] | [ ] | [ ] |
| Chicago | [ ] | [ ] | [ ] | [ ] | [ ] |
| Tampa | [ ] | [ ] | [ ] | [ ] | [ ] |

## Wave 3: airfields and military
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| Home airbase | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Hidden Airbase | [ ] | [ ] | [ ] | [ ] | [ ] |
| Sandstone Air Base | [ ] | [ ] | [ ] | [ ] | [ ] |
| Ironwood Air Base | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Coastal Carrier | [ ] | [ ] | [ ] | [ ] | [ ] |
| City airports (Dubai, Chicago, Hong Kong, Rio and the living-world ones) | [ ] | [ ] | [ ] | [ ] | [ ] |
| Lukla Mountain Strip | [ ] | [ ] | [ ] | [ ] | [ ] |
| Gull Cay Reef Strip | [ ] | [ ] | [ ] | [ ] | [ ] |
| The Crashed Bomber | [ ] | [ ] | [ ] | [ ] | [ ] |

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

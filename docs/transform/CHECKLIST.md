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
| The Canyon Bridge (docs/transform/bridge) | [x] | [x] | [x] | [x] | [ ] Medium met, Low +13 to +20% near the bridge (docs/transform/tour) |

Notes on the four locations:
- **Speed**: met at the dam, the lighthouse and the lake on Low and Medium (at most about 10% over before). Open at the bridge: met on Medium, on Low 13 to 19% over at 300 m and on the bridge (docs/transform/SPEED.md). Not measured on a real graphics card or a phone.
- **Sound**: measured with tools/transform/sound.js (which sounds play, loudness, left and right, quieter far away; docs/transform/SOUND.md); nobody has listened to it yet.

## Wave 2: cities
| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| New York (docs/transform/nyc) | [x] | [x] | [x] | [x] | [x] |
| San Francisco Bay (docs/transform/sf) | [x] | [x] | [x] | [x] | [x] |
| Tokyo (docs/transform/tokyo) | [x] | [x] | [x] | [x] | [x] |
| Dubai (docs/transform/dubai) | [x] | [x] | [x] | [x] | [x] |
| Rio de Janeiro (docs/transform/rio) | [x] | [x] | [x] | [x] | [x] |
| Hong Kong (docs/transform/hk) | [x] | [x] | [x] | [x] | [x] |
| Chicago (docs/transform/chicago) | [x] | [x] | [x] | [x] | [x] |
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
| Highkeep Castle (js/loc-castlelands.js, js/loc-castles.js; docs/transform/castles) | [x] | [x] | [x] | [x] | [x] |
| Crane Peak Castle | [x] | [x] | [x] | [x] | [x] |
| Emberspire Citadel | [x] | [x] | [x] | [x] | [x] |
| Hearthvale Hold | [x] | [x] | [x] | [x] | [x] |
| Ironmoat Bastion | [x] | [x] | [x] | [x] | [x] |
| Silverspire Keep | [x] | [x] | [x] | [x] | [x] |
| Stormspire Pinnacle | [x] | [x] | [x] | [x] | [x] |
| Sunring Fortress | [x] | [x] | [x] | [x] | [x] |
| Tidewatch Sea Keep | [x] | [x] | [x] | [x] | [x] |
| Sky Monastery (js/monastery.js, js/loc-monasteries.js; docs/transform/monasteries) | [x] | [x] | [x] | [x] | [x] |
| Cliffside Monastery (js/loc-monasteries.js; docs/transform/monasteries) | [x] | [x] | [x] | [x] | [x] |

## Wave 5: far realms and wild places
Details, timings and open points: docs/transform/WILD.md

| Location | Look | Life | Event | Sound | Speed |
|---|---|---|---|---|---|
| Mount Everest | [x] | [x] | [x] | [x] | [x] |
| The Mountain Summit | [x] | [x] | [x] | [x] | [x] |
| The Mountain Observatory | [x] | [x] | [x] | [x] | [x] |
| The Giant Redwoods | [x] | [x] | [x] | [x] | [x] |
| The Stone Arch | [x] | [x] | [x] | [x] | [x] |
| The Sky Bridge | [x] | [x] | [x] | [x] | [x] |
| The Sky Fortress | [x] | [x] | [x] | [x] | [x] |
| The Ice Fortress | [x] | [x] | [x] | [x] | [x] |
| Mount Ashmantle, id `firemount` (was Fire Mountain) | [x] | [x] | [x] | [x] | [x] |
| Cindermere Glassworks, id `darktower` (was the Dark Tower) | [x] | [x] | [x] | [x] | [x] |
| Huefold, the Dyers' City, id `citadel` (was the White Citadel) | [x] | [x] | [x] | [x] | [x] |
| Millrace Gorge, id `elfvale` (was the Hidden Valley) | [x] | [x] | [x] | [x] | [x] |
| Kelpwick Deep, id `bikini` (was the undersea town) | [x] | [x] | [x] | [x] | [x] |
| The Ye Monument (surroundings and visitors only; statue unchanged) | [x] | [x] | [x] | [x] | [x] |

## Wave 6: final sweep
| Item | Done |
|---|---|
| Ninja village and Cape Halcyon: small additions only, kept as they are (js/loc-edges.js; docs/transform/edges) | [x] |
| Roads, railways, sea lanes and countryside between locations (js/loc-country.js; docs/transform/country) | [x] |
| Full tour of every location, before/after pictures, speed table, long-session memory check (docs/transform/tour) | [x] |

## Filling the open land
| Item | Done |
|---|---|
| Wave 1: four gigantic mansions near the start (js/est-*.js, js/estate-kit.js; docs/transform/estates) | [x] |
| Wave 2: 155 towns, farms, vineyards, ranches, lakes, camps, 439 single homes, joined by roads (js/homes*.js; docs/transform/homes) | [x] |
| Wave 3: Talcarra, a city carved into the canyon walls: sea gate, five bridges, citadel on an island, great fall (js/canyon-*.js; docs/transform/canyon) | [x] |
| Talcarra's wonders: falcons, sky clock, leaping water, turquoise lagoon, green rim, night show (js/canyon-wonders.js) | [x] |
| Goalhaven, the soccer city: giant stadium with a live match, two colossi, trophy loop, split-ball museum, goal-shaped hotel, fan village (js/goal-*.js; docs/transform/soccer) | [x] |
| Velarra Grand Prix, the racing city: eight kilometre circuit with a live race of twenty cars, nine arches, two bridges over the gorge, spiral, tunnel of giant tyres, lagoon with a chrome car, wheel hotel, Great Flag, kart track, camp, glass town (js/race-*.js) | [x] |
| Finding your way: exact map clicks, corrected arrow, steadier autopilot, all places open, search with keywords (js/places.js, js/nav.js) | [x] |
| Glimmerhorn, the ski resort: snowbound mountain with three runs, ski jump, half-pipe, bob run on an ice serpent, crystal palace with a halo to fly through, 370 m ice stag, frozen waterfall, village round a 130 m fir of lights, viaduct railway over a frozen lake, snow globe, snowman, three lifts, avalanche (js/ski-*.js) | [x] |
| Zambara, the safari park: golden plain with a herd of a thousand zebras and gnus that flees from a low jet, a 24-floor elephant hotel to fly under, a lion whose mouth is a tunnel, giraffe gate, lodge in five giant baobabs, flamingo lake, hippo pool, jeeps, camp, balloons (js/safari-*.js) | [x] |
| Orrakai, the lost city in the rainforest: 216 m split pyramid to fly through with a giant tree on top, golden ring between two stone giants, four fire bearers, 2.5 km stone serpent with coils to fly through, sleeping stone face that opens its eyes, open hand, sinkhole with waterfalls, ten towers, aqueduct, canopy walk, camp; signs, fires and drums wake when a jet comes low (js/temple-*.js) | [x] |
| Caelora, the floating isles: 36 isles in the sky over the eastern sea; town on terraces round a lake, six isles in a spiral with waterfalls from one to the next, 600 m fall to the sea, three golden rings turning round a crystal, crystal tunnel and arch with water curtains to fly through, Skylark Strip (a runway you can land on), flower terraces with windmills, blossom isle with hot pools, villa, harbour for sky ships; people on it stand on the other half, so check with WITH=caelora-isles (js/isles-*.js) | [x] |

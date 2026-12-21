# Real cities from OpenStreetMap

Jet City's city cores are now built from real OpenStreetMap (OSM) data: every building's real footprint and
height, the setback tiers OSM maps as `building:part`, roof shapes, facade materials and colours, plus the real
streets, parks, squares and ponds. No Google key or account is involved.

Map data © OpenStreetMap contributors, available under the Open Database License (ODbL 1.0):
<https://www.openstreetmap.org/copyright>. The credit is in the main menu's CREDITS box and on each city's Atlas card.

## What is covered

| City | Area downloaded | Buildings | Streets | Parks / water / squares | Data (raw / gzip) |
|---|---|---|---|---|---|
| New York | Manhattan below ~65th St, Downtown Brooklyn + DUMBO + Brooklyn Heights, Jersey City / Hoboken waterfront (57 km²) | 48 937 (13 408 setback parts) | 10 711 | 4 177 | 2.26 MB |
| San Francisco | FiDi, SoMa, Nob Hill, Chinatown, North Beach, Russian Hill to the Embarcadero (15.6 km²) | 13 076 | 4 888 | 584 | 0.76 MB |
| Tokyo | Shinjuku to Shiodome: Minato, Roppongi, Akasaka, Tokyo Tower (33.9 km²) | 47 619 | 9 728 | 1 994 | 1.94 MB |
| Dubai | Downtown, Sheikh Zayed Road, DIFC (29.1 km²) | 12 683 | 6 953 | 321 | 0.64 MB |
| Rio de Janeiro | Centro, Flamengo, Botafogo, Copacabana (33.8 km²) | 32 973 | 5 450 | 1 056 | 1.52 MB |
| Hong Kong | Central, Admiralty, Wan Chai, Tsim Sha Tsui (15.8 km²) | 5 768 | 5 398 | 726 | 0.42 MB |
| Chicago | The Loop, River North, Streeterville (9.7 km²) | 3 185 | 3 616 | 1 156 | 0.25 MB |
| Tampa | Downtown and the Channel District (6.5 km²) | 1 468 | 2 739 | 808 | 0.15 MB |
| **Total** | **~202 km² downloaded** | **165 709** | | | **7.9 MB raw (gzip-friendly: NYC 2.26 → 1.47 MB)** |

These are the packed counts. At runtime the procedural-site cities keep only what lands on the site's dry, flat
core (Rio, for example, keeps about half: Centro and the hillsides fall on the game's own water and mountains).

New York and San Francisco sit at their true positions (the game already places their real coastlines 1:1).
Tokyo, Dubai, Rio, Hong Kong, Chicago and Tampa stand on generated coast, so their real core is turned so its
waterfront faces the site's sea and anchored on a landmark the game already places (Tokyo Tower in Tokyo, Burj
Khalifa in Dubai; the site centre elsewhere). Only the part of the real core that lands on the site's flat,
dry ground is built; the procedural outskirts carry on around it.

## Pipeline

1. `python3 tools/osm_fetch.py [city …]` downloads each city's bounding boxes (`tools/osm_cities.py`) from the
   Overpass API in cells of 0.03°, one request per cell, with a generic User-Agent and a pause between requests.
   Raw responses are cached in `tools/osm-cache/` (git-ignored); re-running only fetches missing cells.
   The main overpass-api.de instance was unreachable from the build machine, so the script tries
   overpass.openstreetmap.fr first.
2. `python3 tools/osm_pack.py [city …]` turns the cache into `assets/osm/<city>.bin` + `assets/osm/<city>.json`:
   * buildings: outer rings (multipolygon outers joined), Douglas–Peucker simplified to 0.4 m, under 18 m²
     dropped; unbuilt ones (`building=construction/proposed/…`) left out; slivers from badly joined rings and
     roof heights over a third of the volume rejected; negative min levels (basements) clamped to 0; where `building:part` volumes cover
     most of an outline the parts replace it (that is where real setbacks, podiums and crowns come from);
   * heights: `height` (metres or feet), else `building:levels` × 3.2 m plus roof, else a default by building
     type (house 7.5 m, apartments 15 m, office 14 m, church 16 m, garage 3.5 m …) or the city's default, with a
     deterministic ±25 % wobble; `min_height` / `building:min_level` for parts;
   * `roof:shape` / `roof:height` / `roof:colour`, `building:material`, `building:colour`, levels, type;
   * streets (`highway`, bridges and tunnels left out) with widths from `width` / `lanes` / class; parks, grass,
     woods, ponds, squares, pitches, beaches, cemeteries as polygons;
   * everything projected to metres around the city origin (for NYC and SF exactly the game's own projection)
     and stored per 500 m tile as Int16 decimetres from the tile centre.
   `<city>.json` records the OSM data timestamp, the pack date, the projection and the tile index.

To refresh the data: delete `tools/osm-cache/<city>_*.json`, run both scripts, commit `assets/osm/`.

## Runtime (`js/osmcity.js`)

* Data loads with `fetch` when the player comes within ~70 km of a city (New York and San Francisco when they
  are built). If it fails, the old procedural blocks are generated for that area instead (the fallback).
* Buildings use New York's facade shader (`nyc.js`): window grids on the building's real floor height (from
  `building:levels` where mapped), storefronts, glass curtain walls with sky (and, on High/Ultra in New York,
  city) reflections, brick, stone, cast iron, concrete grids, lit windows at night from the game clock, plus the
  real wall colour where OSM has one and a per-city palette elsewhere. Pitched, hipped, pyramidal and dome roofs
  are modelled; flat roofs get parapets, bulkheads, HVAC plant, New York's wooden water tanks and, on the
  tallest towers, antennas with red beacons. Tall towers that OSM maps as one volume get rule-based setbacks.
* Geometry is merged per 1 km block (2 × 2 data tiles), one draw call per block and level, in three levels:
  near (full detail), mid (simplified footprints, roofs, setbacks) and far (towers over 18 m only, a few corners
  each); the ground (streets, sidewalks, parks) is one more mesh per near/mid block. Medium ranges: near
  < 0.8 km, mid < 2.4 km, far < 9 km (measured from the block edge, altitude counted in). Every block builds as
  a generator that yields every 16 buildings, so building runs in slices inside a 3 ms per-frame budget (2 ms on
  Low, 4 ms on High/Ultra); a block keeps its current level on screen until the next one is ready; far-away
  blocks are disposed.
* Every building over 40 m also joins a long-range skyline mesh on the far-horizon layer.
* Collision: decoded buildings sit in a 32 m cell hash; `heightAt(x, z)` tests the real footprint polygons and
  feeds the game's crash detection, route gates and AI. Tiles decode on demand around any query.

## New York's street grid now matches the real one

Real footprints exposed an old error: the game's Manhattan grid had Fifth Avenue & 34th Street on the Empire State
Building's centre point, so the procedural grid (and every landmark placed by street address) sat ~80 m west and
~50 m south of the real streets, and avenue spacings were estimates (Lexington Avenue was 90 m off). The grid origin
is now the real corner of Fifth Ave & 34th St and the avenue lines are measured from OSM (within a metre from 14th
to 57th St). Positions written in the old avenue spacing (landmark addresses, Broadway, Central Park and its ponds)
are carried over by a piecewise-linear remap, so the address-placed landmarks moved with the grid onto their real
sites. Sixth Avenue's centreline is now clear of buildings from 52nd to 30th Street, which the Skyline Run needs.

## Gameplay checks

* Landmark models stay where they are; OSM buildings inside each landmark's reserved circle are left out
  (New York's landmark reservations and bridge approaches, San Francisco's modelled skyline, the cities' keep
  zones, hills and viaducts).
* Race gates are re-checked against the real buildings (`clearPoints` for the New York Skyline Run, the city
  kit's `clearRoute` for the other city runs).
* New York's street furniture (lights, signals, trees, parked cars) is skipped where it would stand inside a
  real building.

## Measurements (headless Chromium, SwiftShader software GL, 1280×720, Medium)

Software rendering takes 1–5 s per frame, so whole-frame timings say little; draw calls, triangles and OSM's own
CPU time per frame are the useful numbers. Whole frame = every pass, shadows included.

| View (New York) | Original: calls / triangles | OSM: calls / triangles | OSM layer alone |
|---|---|---|---|
| Street level, Sixth Ave, 55 m | 1 524 / 6.70 M | 1 538 / 5.57 M | 96 calls / 0.66 M tris |
| Overview, 2.2 km up | 1 650 / 5.66 M | 1 580 / 4.13 M | 67 / 0.17 M |
| Downtown, 180 m | 1 483 / 5.78 M | 1 433 / 5.31 M | 92 / 0.31 M |

Tokyo (original procedural city vs OSM): 10.4 M vs 8.2 M triangles from 1 km out, 10.7 M vs 8.4 M at street level.

OSM streaming cost per frame while flying low up Manhattan from a cold start: 3.4 ms on average, 4.3 ms worst
(budget 3 ms plus hand-over). In forced full builds (screenshots) single steps of 20–30 ms still occurred on this
heavily loaded machine; these are likely large-array growth / garbage collection and are not measured on a real GPU.

Race gates checked against the real buildings (none inside, none within 15 m): Tokyo 19, Dubai 18, Rio 17,
SF Bay Run 9, Chicago 19, Tampa 18; the New York Skyline Run gates go through `clearPoints`.

Before/after sheets: `nyc.jpg`, `sf.jpg`, `tokyo.jpg`, `dubai.jpg`, `rio.jpg`, `hk.jpg`, `chicago.jpg`, `tampa.jpg`.

## Claude app (artifact) build

Same code and data. The artifact host does not serve `.bin`, so it carries `<city>.bin.b64.txt` copies (10.6 MB in
all) and `osmcity.js` falls back to them. Checked locally on three.js r128 (no shader or script errors, New York
built).

## Limitations

* Heights: New York has a real height on 94 % of buildings; Tokyo (85 %) and Dubai (86 %) rely mostly on
  estimates, so their skylines are right in plan but approximate in height.
* Only outer rings are used (courtyards inside a single outline are filled).
* Bridges, elevated highways and tunnels from OSM are not drawn (the game's own bridges remain).
* The procedural cities' coastlines are generated, so the real waterfront only approximately meets the game's
  sea; buildings that would stand in the game's water or on its hills are dropped.
* Chicago and Tampa cover only their downtowns (9.7 and 6.5 km²); the procedural towers still fill the rest.
* Where OSM buildings are dropped (water, hills, landmark sites) the paved core can look empty.
* The game's own street-grid traffic and the cities' elevated rail lines avoid the OSM cores, so those cores have
  less street traffic than before.

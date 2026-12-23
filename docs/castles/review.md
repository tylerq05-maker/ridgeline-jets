# Castle review and rebuild

The giant castles were downloaded Sketchfab models blown up to 650 m – 1.1 km. They were reviewed from an
approaching jet in headless Chromium (SwiftShader, three.js r170, afternoon light): about 3 km out, a fly-by, and up
close. All of them were then rebuilt or upgraded in code. Contact sheets:
[before](before.jpg) · [after](after.jpg) · [after, at night](after-night.jpg).

## Verdicts on the old castles

| Castle | Verdict |
| --- | --- |
| Highkeep (js/castle.js) | The best of the old set: a proper walled castle with gates, towers and flags. But it is small (~200 m) and plain next to the giants: same grey everywhere, one slate roof colour, a short great tower. |
| Emberspire Citadel | A single boxy block with corner turrets. Up close the stretched textures smear into streaks, the windows are flat decals and it sits on bare grass with nothing round its base. Not 900 m of anything. |
| Silverspire Keep | Clean white towers, the most "castle-like" of the downloads, but low-poly and toy-like at this scale; nothing ties it to the ground. |
| Stormspire Pinnacle | A thin, unfinished ("WIP") model. From 3 km it is a sliver; up close, half-built walls and dangling parts. |
| Ironmoat Bastion | A low square wall round a keep, dark and flat. No moat to be seen. From 3 km it barely rises out of the field. |
| Hearthvale Hold | The castle is a few pixels on top of a lumpy green blob of the model's own landscape: the hill dominates, the castle is invisible. |
| Tidewatch Sea Keep | Broken alpha-tested foliage and cloud cards cover it; what shows is a beige block on a dark rock. |
| Sunring Fortress | A photoscan of Bellver: a low round castle and some bushes. Historically nice, but 650 m of it still reads as a small white ruin in a field. |
| Crane Peak Castle | The most characterful download: a pretty pagoda with good roofs. But it is a lone tower with no stone base, walls or grounds, so it never reads as a castle. |

## The new castles

All eight (Rocca Altavetta was removed earlier and replaced by the Sky Monastery) are written in code with one shared builder (js/castle-kit.js) and nine designs (js/castles-giant.js),
at their old map locations. Heights are the tallest point above the castle's own ground.

| Castle (id) | Theme | Height | Across |
| --- | --- | --- | --- |
| Emberspire Cathedral (emberspire) | Brick-red Gothic cathedral-fortress with dark slate roofs: nave, aisles, transept, apse, 30 flying buttresses with pinnacles, a twin-towered west front with a rose window, a crossing tower and a verdigris spire, inside an eight-sided curtain with two great gates | 1.7 km | 2.5 km |
| Silverfall Citadel (silverspire) | Grey granite citadel with lead roofs on an 800 m crag; five waterfalls pour down the cliffs into a moat; a 700 m-high viaduct of three arches (fly under them) to the gate | 1.8 km | 2.5 km |
| Stormspire Aerie (stormspire) | Castle on a rock island floating 600 m above the plain, chained to four ground pylons, with stalactites, satellite rocks and a stream falling off the edge | 2.0 km | 2.7 km |
| Ironmoat Ringcity (ironmoat) | Walled city: three concentric curtain walls with dozens of towers, four aligned gates per ring (fly the line through all of them), streets of houses on paving, a moat, a citadel on its mound | 1.3 km | 4.4 km |
| Hearthfire Hold (hearthvale) | Black basalt keep on a volcanic mound: lava moat, seven lava channels and three lava falls, obsidian spikes, a spiked hexagonal keep | 1.6 km | 2.7 km |
| Tidewatch Sea Fortress (tidewatch) | Six sea stacks with forts, joined by arched bridges you can fly under; a red-and-white lighthouse whose beam sweeps at night | 1.7 km | 3.0 km |
| Sunring Kasbah (sunring) | Sandstone kasbah on three battered terraces with stairways, square towers, a golden dome on a tall drum, four turquoise domes and four minarets | 1.5 km | 2.9 km |
| Crane Peak Castle (cranepeak) | Japanese castle: battered stone platforms, white walls with tiled caps and corner yagura, a five-storey tenshu with flared roofs and gables, two smaller keeps, cherry trees | 1.9 km | 2.6 km |
| Highkeep (castle) | Upgraded in place: great tower 196 → 300 m with a copper spire, keep 120 → 150 m, roofs in slate, blue, red tile and copper, beacon fires and birds. Gates, courtyard and walls are unchanged so the Castle Gate Run, Courtyard Landing and Defend Highkeep still fit | ~0.41 km | 0.6 km |

The old giant castles were 650 m – 1.1 km tall; the new ones are 1.3 – 2 km (1.5–2x) and their footprints are
1.5–2x wider. The designs are original: real-world styles (brick Gothic, a Japanese castle, a kasbah, a ringed medieval
town) rather than any castle from a film, game, book or park.

### What every castle has

- Curtain walls with crenellations (instanced merlons), string courses, arrow slits, machicolated tower tops,
  conical / spire / onion / dome / pagoda roofs with gilded finials, gatehouses with arched gates, banners.
- Procedural masonry: one 512 px canvas texture shared by all castles (bevelled ashlar blocks, roof tiles, grime),
  sampled tri-planar in castle space at two scales, plus rain streaks, base soot / moss and per-part colour jitter.
  Rock has its own strata shader; ice gets a height gradient and a fresnel sheen.
- Windows that glow warm at dusk and night (about half of them lit), torches and braziers that flicker on after
  sunset, flags and banners that wave (vertex shader), flocks of birds circling the towers, animated water
  (waterfalls, moats), lava that glows day and night, a sweeping lighthouse beam.
- Fly-through gates: every gate's opening is clear in the collision; the lintel above is solid. Flying through one
  flashes the gate's name. Highkeep keeps its four aligned 36 m gates used by the Castle Gate Run.

### Performance design

- Lazy build: within ~32 km the castle is built a few milliseconds per frame (3 ms budget while flying); a jet that
  appears right at the walls (a "fly there" start) gets it built at once.
- Three levels of detail: a silhouette model (lod 2: few sides, nothing under 30 m, baked shading, one draw call
  per material) on the far-horizon layer out to 160 km; the full structure inside the camera range; the small detail
  (merlons, flags, birds, extras) only within ~4.5 km of the walls; lit windows out to 20 km at night.
- Geometry merged per material and per 800 m cell (so frustum and shadow culling still work); merlons, windows,
  fires and birds are InstancedMeshes; materials and the texture are shared by all castles; shader programs are
  compiled while the flight loads (a hidden sample of every material).
- No downloads: the 18 castle GLB files (27.7 MB) are gone.

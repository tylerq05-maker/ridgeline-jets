# Life kit: how to fill a location with life

One shared kit for every location. Files: `js/lifekit.js` (core), `-people`, `-moves`, `-fx`, `-events`, `-parts`. Estates and mansions add `js/estate-kit.js` (docs/transform/estates). Global: `RJ.lifekit`.
Do not start a second system: if something is missing, add it here. All distances are metres; y is up; **yaw 0 looks along +z**, positive turns towards +x.
Runs on three r170 (website) and r128 (Claude app). Everything is generated in code.

## 1. A location

Put it in its own file `js/loc-<name>.js`, loaded after `js/lifekit-parts.js` in index.html.

```js
RJ.lifekit.start((plan, atlas) => {            // runs once the world's landmarks are placed
  const LK = RJ.lifekit, L = LK.L;
  LK.site({
    id: "pier", name: "THE PIER",              // name = heading of the event panel
    x: 1200, y: 14, z: -300, rot: 0,           // centre and turn; everything inside is in the location's own metres
    r: 600, load: 7000,                        // size; built when you come within `load` of its edge, drawn only near
    async build(S) { … await LK.breathe(); … },// runs once, spread out; the loading screen waits for places round the start
    update(S, dt, cam, dist) {},               // every frame while shown: keep it tiny, allocate nothing
    show(S, on) {}
  });
});
```
`S.group` (add your own meshes), `S.world(x,y,z[,vec])`, `S.local(X,Z)`, `S.ground(x,z)` (bare terrain, local metres), `S.ticks.push(fn(dt,now))`.
Everything made in `build` is compiled and uploaded before it is first shown. Call `await LK.moves.ready(["sedan", "bus"])` for the vehicles you use.
Presets: `LK.q()` 0 to 3 (Low to Ultra), `LK.amount()` 0.5 to 1.25. People, traffic and particles already scale with it.

**Places are unloaded.** When the built places together hold more than 60 / 110 / 180 / 260 MB (Low to Ultra), one that has been out of sight for 45 s and is 6 km beyond its loading distance is taken apart, big and far ones first (`LK.unload`), and built again on the way back. So `build(S)` must be able to run twice:
- Everything it makes goes into `S.group`, or is made through the kit (people, movers, sounds, events). Whatever it adds to `S` itself is removed for you.
- Do not keep things from a build in variables outside `build`, and do not add to them (`list.push`) a second time.
- A texture made for one place goes into `S.trash`. Models given as an array to `LK.lod`/`LK.scatter` count as shared and stay.
- `keep: true` on `LK.site` leaves a place loaded for good (city street life, Starwick).
- For a big building use `await LK.lodBig(S, fn, o)`: one level of detail per step; if `fn` is a generator, it also rests at every `yield`.
- A place far from its own origin (several places sharing one origin) gives `mx, mz` in `LK.site`: distances are measured from there. `EK.react` takes `mid: [x, z]` and `R` for the same reason.
- A level-of-detail entry may have `kids: true` (one baked mesh for a whole quarter, shown only while the quarter is far) and `par` (hidden while that quarter mesh is shown): see `CC.put` in `js/canyon-city.js`.
- Check: `tools/transform/redo.js` builds every place, takes it apart and builds it again.

## 2. Buildings and props

```js
LK.lod(S, (b, level) => {                      // called three times: b.lod 0 near, 1 middle, 2 far. Leave detail out as it rises
  b.house(0, 0, 0, Math.PI / 2, { floors: 2, c: 0xf0e4cc, roof: 0xa8553a, shut: 0x3a6a8a, porch: true, dormers: 2 });
  b.push(20, 0, 0, 0.3); b.block(0, 0, 18, 12, 0, { floors: 4, l: L.brick, c: 0xb87860 }); b.flat(0, 0, 18, 12, 11.6); b.pop();
}, { r: 60, dist: [160, 600, 5000] });
LK.scatter(S, (b) => b.bench2(0, 0, 0, 0), [{ x, y, z, ry, s, c }, …], { dist: [60, 0, 260] });   // many copies, culled in cells
LK.signs(S, [{ text: "TICKETS", x, y, z, ry, w: 2, h: 0.5, bg: 0xa83028, glow: 1 }]);              // real lettering, one picture per location
```
**`cells: 200` on `LK.site`** (used by the first four locations): when the place is built, all its fixed `lod` buildings that have three levels and cast shadows are joined and cut into squares of that many metres. Squares out of view cost nothing, full detail shows only in the squares round you, and from far away the whole place is one mesh. Leave it out for small places, or if you move or swap a building later (its own mesh no longer exists; give that one `shadow: false` or keep it out of `lod`). Choose 150 to 260: smaller squares mean more draw calls.
Texture layers `LK.L`: see the list at the top of `js/lifekit.js` (plaster, brick, ashlar, rubble, concrete, timber, tiles, slate, sheet, plate, glass, window, curtain, asphalt, paving, gravel, fabric, net, rock, bark, plain …). An option object is `{ l: layer, c: 0xrrggbb or [r,g,b], skip: "b", rep: [w, h], w: window id, t: tint }`. Numbers for colours work in the `parts` tools; for the basic tools (`box`, `quad`, `tri`, `beam`, `lathe`, `lump`) convert with `LK.rgb(0x…)`.
Window id 1 to 250: lamp behind it at night (some lit, some not); 255 lit after dark; 254 always bright. Tint 0.3 = cloth that waves.
**Use only the basic tools and the ones below.** The village's own `wall`, `room`, `roof`, `rail`, `fence`, `deck`, `bench`, `table`, `awning` use the village's picture numbers and look wrong here.

| Tools on `b` | |
|---|---|
| Buildings | `house(x,y,z,ry,o)`, `block(x,z,w,d,y,o)` → height, `face(x0,z0,x1,z1,y,h,ops,o)` wall with openings `[along,width,sill,height,type]` (win, shut, door, shop, gate), `gable`, `hip`, `flat`, `stack` (chimney) |
| Structure | `pipe(pts,r,o)`, `truss(a,b,w,h,n,o)`, `rails(pts,h,{mesh,bars})`, `steps`, `cable(a,b,sag,r)`, `pylon` → wire points, `crane(x,y,z,h,reach,{part})`, `scaffold` |
| Ground | `road(pts,w,{walk})`, `track(pts)`, `pier(pts,w,{deep})`, `band(pts,u0,u1,y,o)`, `edge` |
| Props `(x,y,z,ry,o)` | bench2, lampA, bin, parasol, stall, crate2, barrel2, cone, flag, container, bollard, ring, board, picnic, tent2, fire, planter, nets, pots, buoy, boulder, basin, `bunting(a,b,sag)` |

## 3. People: `LK.people`

```js
const P = LK.people;
P.add(S, { kit: "worker", x, y, z, yaw, act: "hammer" });                 // one person
P.crowd(S, { x, z, w: 30, d: 12 }, 60, { kit: "tourist", look: [x, z], avoid: [{ x, z, w, d }], stroll: 0.3 });   // or { x, z, r }; y = ground unless given
P.seated(S, [[x, y, z, yaw], …], { kit: "city", fill: 0.8 });             // y = seat height minus 0.5
P.queue(S, [[x, y, z], …], 14, { every: 6, exit: [x, y, z] });
const net = P.net(S, [[[x, y, z], …], …]);  P.walkers(S, net, 40, { kit: "city" });   // paths join where their points meet; draw them round buildings
const g = P.group();  P.crowd(S, area, 80, { group: g });  LK.excite(g, 1, 8);        // cheer, wave, jump for about 8 s
p.go(x, y, z, speed, "run");  p.do("wave");  p.face(x, z);  p.pos();  p.show(false);
```
Outfits: `Object.keys(P.SETS)`: city, tourist, worker, ground, soldier, sailor, hiker, climber, monk, medieval, knight, farmer, swimmer, diver, fisher, rescue, rafter, wingsuit, guide, chef, band, formal. An array picks among several.
Actions: `P.actions`. Walking only through `go`, `net` or `crowd`, so feet never slide. Soccer: outfit `soccer`, moves `ready, kick, head, diveL, diveR, slide, wings`; `p.once("kick", 0.6)` makes a move once and goes back. `P.add` options `bot` (colour of trousers or shorts) and `lit: true` (stands in floodlight after dark). No two neighbours look or move alike. Beyond a few hundred metres people become simple figures, then coloured dots.

## 4. Vehicles, boats, trains, animals: `LK.moves`

```js
const M = LK.moves, road = [[x, y, z], …];
M.traffic(S, M.loop(S, road, { lane: 1.8 }), ["sedan", "van", "bus", "taxi"], 12, { speed: 12 });  // both lanes, keeps distance, brakes, lights at night
const p = M.path(S, pts, { loop: true });  const m = M.add(S, "yacht", { color: 0xffffff });  M.follow(m, p, { speed: 4, d: 0, stops: [{ d: 80, wait: 6 }] });
const T = M.train(S, M.path(S, track), ["loco", "tender", "carriage", "carriage"], { speed: 14 });  T.to = 0;   // brakes gently
M.board(m, 0, { kit: "sailor", act: "sit" });
M.graze(S, "cow", { x, z, r: 30 }, 8);  M.flock(S, { kind: "gull", n: 20, x, y, z, r: 40, h: 15 });  M.leapers(S, p, { kind: "dolphin", n: 5 });
```
Types: `Object.keys(M.types)`: sedan hatch suv sport camper taxi police van minibus ambulance bus coach doubledecker truck dumper pickup fire tractor trailer bike scooter cart forklift · loco tender carriage wagon tram gondola · rowboat canoe kayak raft dinghy yacht speedboat trawler lifeboat tourboat pedalo tallship · heli balloon paraglider · deer stag horse cow goat sheep dog duck swan dolphin whale trout. Own type: `M.define(id, …)`.
Mover: `m.sig` (1 brake, 2 siren, 4 lights), `m.tick = (m, dt, now) => {}` to steer it yourself, `m.hide`, `m.still`.

## 5. Effects and sound: `LK.fx`, `LK.sound`

`emitter(S, {x,y,z,n,vel,spread,life,size:[from,to],grav,drag,col,alpha,cell,light,wind,area})` → `.set(0..1)`; `burst` (falls with gravity −9.8 unless you give `grav`; smoke needs `grav: 0`), `confetti`, `firework(S,x,y,z,{up,size,style,delay})`, `splash`, `flare`, `fountain`, `sheet(S, rows)` falling water with `.level` and `.front`, `rainbow` (`.level`), `beam`, `lights(S, [[x,y,z,r,g,b,size]])`.
`LK.sound.add(S, { kind, x, y, z, r, vol, level: () => 0..1 })` goes on: murmur kids cheer clap traffic waves river fall wind leaves hum machine engine outboard heli steam rail crickets birds gulls music dance. `LK.sound.play(S, kind, x, y, z, vol)` once: bell chime horn toot whistle siren alarm splash bang whizz crackle burner dog cow bleat hammer whoop. All made in code, few voices at once, follow volume and mute.

## 6. Events: `LK.events`

```js
LK.events.register({
  id: "regatta", S, name: "Lantern regatta", button: "START THE REGATTA",
  near: 2500,                     // starts by itself when someone stays this close (first: [12, 35] s, then every: [150, 320] s)
  phases: [
    { name: "Boats gather", secs: 20, start(e) {}, update(e, dt, k) {} },   // k runs 0 → 1
    { name: "Fireworks", secs: [15, 25], start(e) {} }
  ],
  cooldown: 40, end(e) {}, stop(e) {},                       // stop: put everything back at once
  cam(e, t, pos, look) { pos[0] = …; look[0] = …; return 50; } // optional, location metres; used only when the player asks
});
```
Only one big event runs at a time (`small: true` ones may run beside it). Player: `'` starts it, `\` watches it; both are also buttons on the panel. Test: `LK.events.trigger("regatta", true)`.

## 7. Shaping the ground, cliffs and rocks

The game's ground is a coarse mesh (about 25 m between points), so big shapes come from the ground and sharp shapes are built.

```js
RJ.lifekit.plan((gen, plan, sites) => {        // runs while the ground is planned, before any location is built
  const s = plan.pier; if (!s) return;
  sites.push({ type: "works", kind: "pier", x: s.x, z: s.z, r: 700, fall: 1, noClear: true, ops: [
    { op: "cut", x0: -80, z0: 0, e0: 4, x1: 90, z1: 20, e1: 4, r: 20, fall: 16 }
  ], trees: [[30, -40, 1, 14]] });             // planted trees: [dx, dz, kind, height in metres]
});
```
Each op is a rounded strip from (x0,z0) to (x1,z1), in world directions relative to the site's centre, with absolute heights e0 → e1, half width `r` and slope width `fall`. Later ops win. `open`: no trees. `mown`: no wild grass, the ground keeps its colour (lawns, steps, squares). With `soft: true` only the boulders stay away, with `lush: true` dry country turns green (golf, oasis). `pave`: bare built ground. The grass is decided on a 48 m grid, so make `mown` and `pave` about 35 m wider than the thing they protect.
- `cut` only lowers, `fill` only raises, `set` does both. `gx`, `gz` tilt the height by that much per metre: a sloping, perfectly even plane. `water` sets a water surface (make `r` generous, or the surface climbs at its edge), `dry` removes it.
- `pave` bare built ground (cover it: it shows grey rock), `sand` sandy ground, `open` keeps the giant wild trees away.
- `fill` with `wet: true` keeps the water round it (islands). `sea: true` on the site lets cliffs drop straight into the sea.
- Tree kinds: 0 spruce, 1 pine, 2 fir, 3 oak, 4 birch, 5 dead, 6 palm, 7 shrub. Wild trees are 60 to 80 m tall, so open the ground round buildings and plant your own.

Built rock, in any builder:
- `b.cliff(line, y0, y1, { c, seed, rough, slope, big, step })`: a rock face along a line of `[x, z]`; the outside is to the right-hand normal `(-dz, dx)`. Cut the ground to `y0` about 20 to 30 m in front of the line. Colours above 1 are allowed and often needed. `band: [r, g, b]` adds layers of a second colour, `stain: 0.4` dark water streaks; both keep a large face from looking flat.
- `b.crag(x, y, z, r, h, { c, top, taper, seed, sx })`: sea stacks, pinnacles, buttresses. A few broad ones at a cliff's foot hide corners of the ground mesh.
- `LK.cliffAt(line, y0, y1, d, y, sameOptions)` → `[x, y, z, yaw]` on that face, for climbers and ropes.
- `S.solid(x, z, w, d, top, turn, bottom)`: something an aircraft can hit or land on.

More: `X.pools` lamplight on ground and walls, `X.sheet` rushing water (`fade` below 0: soft start; a list of strips becomes one mesh), `X.glints` reflections of lights on calm water, `X.curtain` a falling sheet of sparks. Window id `w`: 1 to 250 some lit at night, 251 (fields, roads) and 252 (walls, roofs) no light but properly dark at night, 253 soft glow, 254 always bright, 255 lit after dark. `person.show(on)`, `P.ride(person, x, y, z, yaw)` for people you move yourself. `W.plant(…, shadow, true)`: all far trees in one draw. `site.cellsLow`: size of the joined squares on Low (long thin strips: large).

## Homes, farms and small towns (js/homes.js)
Many medium-sized places share one engine, `RJ.homes`. `js/homes-data.js` says where they stand and how the roads run; a **kind** lays one out:

```js
HM.kind("dairy", { title: "DAIRY FARM", names… }, (H) => {
  H.through(9, {});                                  // the road through the place, from gate to gate
  H.put("barn", 74, -60, 0.2, { r: 27, c: [1, 0.9, 0.8] });   // a shared model; r: room it needs, c: tint
  H.field(-200, 100, 6, 5, 0, "wheat", GOLD);        // 24 m squares of a crop
  H.pond(…); H.pool(…); H.floor(…); H.street(…); H.line(…); H.tree(…); H.wood(…); H.light(…); H.spin("sails", …);
  H.draw((b, lod, y) => { … });                      // anything only this place has
  H.live({ crowds, graze, park, traffic, walk, sound, smoke });
});
```
The function runs twice (planning the ground, building), so it must give the same result each time: use `hsh`, never `Math.random`. New shared buildings go into `HM.model(id, [width, depth, height], (b) => …, { tint })` with three stages; everything that repeats is instanced, and beyond 620 to 2100 m (Low to Ultra) the whole place is one mesh. `tools/transform/homes.js` builds every place once and lists faults.

A place is built in two steps: the far version first (one mesh), then `S.close()` makes everything else when the jet is near. In `H.life`, add things to `S.group`; `S.near` exists only afterwards. **Single homes** (`s-…`, js/homes-small.js) are laid out within 84 m and made 1.6 times larger afterwards, drawings included; in their `H.life` multiply positions by `h.K` (`H.live` does it itself).

## 8. Good manners

- **Make it findable.** Every place is on the map and in the Places search from the start. Add the words people would type for a new place to `WORDS` (by atlas id) in js/places.js, or to `KINDS` for a kind of home: what it is, what is there, other names (Goalhaven: stadium, soccer, football, arena).
- Prefer `scatter` and one `lod` per quarter of a location to many small meshes; check `RJ.renderer.info`.
- Never create geometry, materials or arrays in `update`.
- No transmissive materials. In your own GLSL avoid `r1`-style names (r128 macros) and use `LK.patch`, which supplies haze, cloud shadow and light.
- Old landmark meshes stay as the far version and for collisions; hide them in `show(S, on)`.
- Test on both three.js versions: `tools/world/lib.js` boots the game headless and takes pictures from any place. `tools/transform/play.js` tests an event in real play: panel, keys, watch camera. `tools/transform/feet.js` finds people who float, stand on water or are buried: run it for every new location, it found dozens of faults no picture showed. `tools/transform/sound.js` measures whether a location and its event really make sound, left and right.
- For close pictures, move the camera first, then call `RJ.lifekit.update(0.25, RJ.camera)`: the kit picks the level of detail only every 0.2 seconds.

What people and vehicles cost (Medium, camera in the middle of a crowd, software renderer at 640x360, no graphics card):

| | How many | Draw calls | Triangles | Processor time per frame |
|---|---|---|---|---|
| People, lighthouse harbour | 372 | 7 | 209,000 | about 0.1 ms |
| People, bridge skywalk | 453 | 7 | 225,000 | about 0.1 ms |
| Vehicles, boats, animals | 96 / 85 | 25 / 17 | 39,000 | 0.1 to 0.3 ms |

At the harbour the crowd took about 10% and the traffic about 4% of the frame. 300 to 450 people and 80 to 150 movers per location are fine. Buildings cost more: give big ones `dist: [200 to 260, 1300, 1e5]`, so their full version is only drawn near by. On Low the kit swaps to the lighter versions at 55% of these distances by itself. Before you believe a timing, wait until the ground has loaded (`await V.set(...)`), and measure old and new in turns.

First version: tested in a test yard on r170 and r128 with all outfits, actions, vehicles and animals. Sound was not yet listened to by a person. The API may grow; existing calls stay.

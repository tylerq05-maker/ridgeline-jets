# Life kit: how to fill a location with life

One shared kit for every location. Files: `js/lifekit.js` (core), `-people`, `-moves`, `-fx`, `-events`, `-parts`. Global: `RJ.lifekit`.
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

## 2. Buildings and props

```js
LK.lod(S, (b, level) => {                      // called three times: b.lod 0 near, 1 middle, 2 far. Leave detail out as it rises
  b.house(0, 0, 0, Math.PI / 2, { floors: 2, c: 0xf0e4cc, roof: 0xa8553a, shut: 0x3a6a8a, porch: true, dormers: 2 });
  b.push(20, 0, 0, 0.3); b.block(0, 0, 18, 12, 0, { floors: 4, l: L.brick, c: 0xb87860 }); b.flat(0, 0, 18, 12, 11.6); b.pop();
}, { r: 60, dist: [160, 600, 5000] });
LK.scatter(S, (b) => b.bench2(0, 0, 0, 0), [{ x, y, z, ry, s, c }, …], { dist: [60, 0, 260] });   // many copies, culled in cells
LK.signs(S, [{ text: "TICKETS", x, y, z, ry, w: 2, h: 0.5, bg: 0xa83028, glow: 1 }]);              // real lettering, one picture per location
```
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
Actions: `P.actions`. Walking only through `go`, `net` or `crowd`, so feet never slide. No two neighbours look or move alike. Beyond a few hundred metres people become simple figures, then coloured dots.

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

## 7. Good manners
- Prefer `scatter` and one `lod` per quarter of a location to many small meshes; check `RJ.renderer.info`.
- Never create geometry, materials or arrays in `update`.
- No transmissive materials. In your own GLSL avoid `r1`-style names (r128 macros) and use `LK.patch`, which supplies haze, cloud shadow and light.
- Old landmark meshes stay as the far version and for collisions; hide them in `show(S, on)`.
- Test on both three.js versions: `tools/world/lib.js` boots the game headless and takes pictures from any place.

First version: tested in a test yard on r170 and r128 with all outfits, actions, vehicles and animals. Sound was not yet listened to by a person. The API may grow; existing calls stay.

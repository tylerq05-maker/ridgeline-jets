/* Ridgeline Jets — life at the castles (life kit, docs/transform/LIFEKIT.md): people in the courtyards, guards at the
 * gates, animals or boats where they fit, ambient sound, and one signature event per castle. The castles themselves
 * (js/castles-giant.js, js/castle.js) are scenery and collision; everything here is the kit's and is built only when you
 * come near. The castles are built on a giant scale (gates 100–160 m wide), so crowds stay modest: they are for the
 * close fly-by, not the view from 5 km.
 * Positions are castle-local metres (the castle's own x, z and turn: +z faces home), y above the castle's ground. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit; if (!LK) return;
  const TAU = Math.PI * 2;
  const MED = ["medieval", "medieval", "monk", "farmer"], GUARD = ["knight", "soldier"];

  /* yard: where the crowd stands · gate: where guards stand · y: their floor · extra(S, lm): animals, boats, sound ·
   * event: the signature event (built from the helpers below) */
  const SPOTS = {
    castle: { yard: [0, 150, 70], y: 0, gate: [0, 300], kit: MED, snd: [["murmur", 0, 150, 160, 0.5], ["birds", -75, -150, 260, 0.4]] },
    emberspire: { yard: [0, 800, 160], y: 34, gate: [0, 1150], kit: ["medieval", "monk", "monk", "formal"], snd: [["murmur", 0, 800, 300, 0.7], ["wind", 0, -250, 600, 0.3]], event: "bells" },
    silverspire: { yard: [250, 450, 70], y: 721, gate: [0, 700], kit: MED, snd: [["fall", 0, 1000, 700, 0.9], ["murmur", 250, 450, 200, 0.5]], event: "rainbow" },
    stormspire: { yard: [0, 300, 70], y: 1151, gate: null, kit: ["medieval", "knight", "monk"], snd: [["wind", 0, 0, 900, 0.8], ["murmur", 0, 300, 160, 0.4]], event: "storm" },
    ironmoat: { yard: [0, 1100, 55], y: 2, gate: [0, 2030], kit: ["medieval", "farmer", "medieval", "knight"], snd: [["murmur", 0, 1100, 400, 0.8], ["hammer", 600, 1200, 200, 0.3], ["river", 0, 2130, 500, 0.4]], event: "tourney", graze: ["horse", 0, 1650, 40, 8] },
    hearthvale: { yard: [0, 480, 60], y: 361, gate: [0, 640], kit: ["medieval", "worker", "knight"], snd: [["hum", 0, 0, 900, 0.6], ["steam", 0, 1300, 600, 0.5]], event: "eruption" },
    tidewatch: { yard: [0, 230, 60], y: 331, gate: [0, 380], kit: ["sailor", "fisher", "medieval"], snd: [["waves", 0, 600, 900, 0.9], ["gulls", 0, -1130, 500, 0.6]], event: "fleet", boats: true },
    sunring: { yard: [400, 840, 70], y: 111, gate: [0, 1330], kit: ["medieval", "formal", "farmer"], snd: [["murmur", 400, 840, 300, 0.6], ["music", 400, 840, 200, 0.3]], event: "lanterns", graze: ["goat", 600, 1150, 50, 10] },
    cranepeak: { yard: [0, 480, 60], y: 271, gate: [0, 667], kit: ["formal", "monk", "farmer"], snd: [["leaves", 0, 500, 400, 0.6], ["birds", 0, -120, 500, 0.4]], event: "blossom" }
  };

  /* ---- signature events ---- */
  const EV = {
    // Emberspire: the cathedral bells peal, the close fills and fireworks burst round the spire
    bells: (S, g) => ({ name: "The bells of Emberspire", button: "RING THE BELLS", phases: [
      { name: "The bells ring", secs: 14, start(e) { e.data.n = 0; LK.excite(g, 0.6, 14); }, update(e, dt) { if ((e.data.n -= dt) <= 0) { e.data.n = 1.1; LK.sound.play(S, "bell", 0, 1100, -250, 1, { r: 900, rate: 0.6 + Math.random() * 0.15 }); } } },
      { name: "Fireworks over the spire", secs: 22, start() { for (let i = 0; i < 16; i++) LK.fx.firework(S, (Math.random() - 0.5) * 500, 900, -250 + (Math.random() - 0.5) * 500, { up: 500 + Math.random() * 400, size: 3, delay: i * 1.2 }); LK.excite(g, 1, 20); } }] }),
    // Silverfall: the sun comes through the spray of the falls and a rainbow stands over the moat
    rainbow: (S, g, x) => { const bow = LK.fx.rainbow(S, 0, 380, 1000, 700); x.bow = bow; return { name: "Rainbow over the falls", button: "WAIT FOR THE RAINBOW", phases: [
      { name: "Spray rises", secs: 6, start() { LK.fx.burst(S, { x: 0, y: 30, z: 1050, n: 80, vel: [0, 14, 0], spread: 20, area: [300, 20, 120], life: 7, size: [12, 50], grav: -0.5, col: [[0.95, 0.97, 1]], alpha: 0.35 }); }, update(e, dt, k) { bow.level = k; } },
      { name: "The rainbow", secs: 24, start() { LK.excite(g, 0.5, 8); }, update(e, dt, k) { bow.level = 1 - Math.max(0, k - 0.8) * 5; } }], stop() { bow.level = 0; }, end() { bow.level = 0; } }; },
    // Stormspire: lightning strikes the spire of the floating castle again and again
    storm: (S) => ({ name: "Lightning on the spire", button: "CALL THE STORM", phases: [
      { name: "The storm gathers", secs: 6, start() { LK.sound.play(S, "bang", 0, 1900, -40, 0.5, { r: 1500, rate: 0.5 }); } },
      { name: "Lightning", secs: 20, start(e) { e.data.n = 0; }, update(e, dt) { if ((e.data.n -= dt) <= 0) { e.data.n = 0.8 + Math.random() * 2; const y = 1700 + Math.random() * 300;
        LK.fx.burst(S, { x: 0, y, z: -40, n: 1, life: 0.25, size: [260, 420], grav: 0, light: true, cell: 2, col: [[0.75, 0.82, 1]], alpha: 0.9 }); LK.fx.burst(S, { x: 0, y, z: -40, n: 40, ball: 60, life: 0.8, size: [6, 1], light: true, cell: 2, col: [[0.8, 0.9, 1], [0.5, 0.6, 1]] }); LK.sound.play(S, "bang", 0, y, -40, 1, { r: 1800, rate: 0.45 + Math.random() * 0.2, delay: 0.3 }); } } }] }),
    // Ironmoat: a tournament — knights gather in the gate avenue, the crowd cheers, horns, banners of fire at the end
    tourney: (S, g) => ({ name: "Tournament of Ironmoat", button: "OPEN THE TOURNAMENT", phases: [
      { name: "Heralds sound the horns", secs: 6, start() { for (let i = 0; i < 3; i++) LK.sound.play(S, "horn", 0, 20, 1100, 1, { r: 600, delay: i * 1.6, rate: 0.8 }); } },
      { name: "The joust", secs: 18, start() { LK.excite(g, 1, 18); for (let i = 0; i < 6; i++) LK.sound.play(S, "cheer", 0, 5, 1100, 1, { r: 500, delay: i * 3 }); } },
      { name: "Victory fires", secs: 16, start() { for (let i = 0; i < 10; i++) LK.fx.firework(S, (Math.random() - 0.5) * 300, 300, 1100 + (Math.random() - 0.5) * 300, { up: 300 + Math.random() * 250, size: 2.2, delay: i * 1.3 }); } }] }),
    // Hearthfire: the mound erupts: lava bursts from the keep's crown, ash rolls down, the ground rumbles
    eruption: (S) => ({ name: "The mountain wakes", button: "WAKE THE MOUNTAIN", phases: [
      { name: "Rumbling", secs: 5, start() { for (let i = 0; i < 4; i++) LK.sound.play(S, "bang", 0, 400, 0, 0.8, { r: 1500, rate: 0.3, delay: i * 1.2 }); } },
      { name: "Eruption", secs: 18, start(e) { e.data.n = 0; }, update(e, dt) { if ((e.data.n -= dt) <= 0) { e.data.n = 0.6;
        LK.fx.burst(S, { x: 0, y: 1250, z: -40, n: 60, vel: [0, 120, 0], spread: 110, life: 6, size: [14, 6], grav: -9.8, light: true, cell: 2, col: [[1, 0.6, 0.15], [0.8, 0.15, 0.03]] });
        LK.fx.burst(S, { x: 0, y: 1300, z: -40, n: 6, vel: [0, 40, 0], spread: 40, life: 14, size: [80, 320], grav: 0.3, col: [[0.25, 0.22, 0.21]], alpha: 0.45 }); LK.sound.play(S, "bang", 0, 1250, -40, 0.7, { r: 1500, rate: 0.35 }); } } }] }),
    // Tidewatch: the fleet comes home past the lighthouse and the forts fire a salute
    fleet: (S, g, x) => ({ name: "The fleet comes home", button: "SIGNAL THE FLEET", phases: [
      { name: "Sails on the horizon", secs: 10, start() { LK.sound.play(S, "horn", 0, 400, -1130, 1, { r: 1500, rate: 0.7 }); if (x.ships) for (const m of x.ships) m.speed = 9; } },
      { name: "Gun salute", secs: 16, start() { for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, X = Math.sin(a) * 300, Z = Math.cos(a) * 300; LK.fx.burst(S, { x: X, y: 420, z: Z, n: 8, vel: [Math.sin(a) * 30, 6, Math.cos(a) * 30], spread: 12, life: 6, size: [20, 70], grav: 0.2, col: [[0.85, 0.85, 0.85]], alpha: 0.6, delay: i * 1.1 }); LK.sound.play(S, "bang", X, 420, Z, 1, { r: 900, rate: 0.6, delay: i * 1.1 }); } LK.excite(g, 1, 14); } }],
      end() { if (x.ships) for (const m of x.ships) m.speed = 4; } }),
    // Sunring: a lantern festival: lights rise over the kasbah and fireworks break over the golden dome
    lanterns: (S, g) => ({ name: "Festival of lanterns", button: "LIGHT THE LANTERNS", phases: [
      { name: "Lanterns rise", secs: 16, start() { LK.fx.burst(S, { x: 0, y: 430, z: -80, n: 160, vel: [0, 9, 0], spread: 6, area: [1400, 20, 1400], life: 40, size: [6, 6], grav: 0.12, drag: 0.1, light: true, cell: 2, col: [[1, 0.7, 0.3]], flicker: true }); LK.excite(g, 0.7, 14); } },
      { name: "Fireworks over the dome", secs: 20, start() { for (let i = 0; i < 14; i++) LK.fx.firework(S, (Math.random() - 0.5) * 600, 900, -80 + (Math.random() - 0.5) * 600, { up: 400 + Math.random() * 300, size: 2.6, delay: i * 1.3 }); } }] }),
    // Crane Peak: a blossom storm: petals swirl round the keep, drums from the courtyard
    blossom: (S, g) => ({ name: "Blossom storm", button: "SHAKE THE BLOSSOM", phases: [
      { name: "Petals fly", secs: 24, start(e) { e.data.n = 0; LK.excite(g, 0.5, 10); }, update(e, dt) { if ((e.data.n -= dt) <= 0) { e.data.n = 1.5;
        LK.fx.burst(S, { x: 0, y: 400, z: -120, n: 120, vel: [30, 8, 10], spread: 30, area: [1000, 300, 1000], life: 12, size: [3, 3], grav: -0.6, drag: 0.3, cell: 3, flutter: true, colours: [0xf3b8cc, 0xf8d0dc, 0xe9a3bd, 0xffffff] }); LK.sound.play(S, "bang", 0, 280, 480, 0.25, { r: 400, rate: 0.35 }); } } }] })
  };

  LK.start(() => {
    const G = RJ.gcastles, list = (G ? G.list.map((lm) => ({ id: lm.def0.id, name: lm.def0.name, s: lm.s, R: lm.def0.R })) : []);
    const hk = RJ.atlas.plan && RJ.atlas.plan.castle; if (hk) list.push({ id: "castle", name: "Highkeep", s: hk, R: 330 });
    for (const c of list) {
      const P = SPOTS[c.id]; if (!P) continue;
      const S = LK.site({ id: "castle-" + c.id, name: c.name.toUpperCase(), x: c.s.x, y: c.s.elev, z: c.s.z, rot: c.s.rot, r: c.R, load: 3500,
        async build(S) {
          const Pe = LK.people, M = LK.moves, x = (S.x9 = {}), g = (S.g9 = Pe.group()), [yx, yz, yr] = P.yard;
          Pe.crowd(S, { x: yx, z: yz, r: yr, y: P.y }, 46, { kit: P.kit, stroll: 0.35, group: g });
          if (P.gate) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) Pe.add(S, { kit: GUARD, x: P.gate[0] + s * (14 + i * 5), y: P.y, z: P.gate[1] - 30, yaw: 0, act: i ? "guard" : "salute", group: g });
          await LK.breathe();
          if (P.graze) await M.ready([P.graze[0]]).then(() => M.graze(S, P.graze[0], { x: P.graze[1], z: P.graze[2], r: P.graze[3] }, P.graze[4]));
          if (P.boats) { await M.ready(["tallship", "yacht"]); x.ships = []; const ring = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * TAU; ring.push([Math.sin(a) * 1500, 0, Math.cos(a) * 1450]); }
            const path = M.path(S, ring, { loop: true }); for (let i = 0; i < 3; i++) { const m = M.add(S, i ? "yacht" : "tallship", {}); M.follow(m, path, { speed: 4, d: i * 1500 }); x.ships.push(m); } }
          for (const [kind, sx, sz, r, vol] of P.snd) LK.sound.add(S, { kind, x: sx, y: P.y + 10, z: sz, r, vol });
          if (P.event && EV[P.event]) LK.events.register(Object.assign({ id: "castle-" + c.id, S, near: c.R + 2500 }, EV[P.event](S, g, x)));
        },
        update() {}
      });
      void S;
    }
  });
})(window.RJ);

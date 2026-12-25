/* Jet City — small additions at two places that were already finished (life kit, docs/transform/LIFEKIT.md). Nothing there is changed:
 *   Lantern Quay   a fishing harbour where the village road meets the sea, in the village's own large scale
 *   Launch day     spectators in the empty stand on Cape Halcyon's visitors' headland, stalls, campers, a shuttle bus, boats at anchor
 * All designs and names are original. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild; if (!LK || !W) return;
  const L = LK.L, M = LK.moves, P = LK.people, X = LK.fx, { O, mix, hsh } = W, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;

  /* ======================= Lantern Quay ======================= */
  const K = 5.3, WOOD = [0.5, 0.36, 0.25], DARK = [0.27, 0.19, 0.14], Y = 8; // K: the village's people are 9.6 m tall
  const DECKS = [[0, 130, 64, 300], [0, 300, 560, 70], [-215, 415, 34, 170], [215, 415, 34, 170]]; // x, z, width, depth
  function sampan() {
    W.type("sampan", { boat: 1, len: 9, wb: 5, far: 260, gone: 2600, colors: 0, paint: [0xc8a878, 0xa8583c, 0x4a7a78, 0xd8c8a0].map((c) => LK.rgb(c)), make: (s, l) => {
      const n = l ? 6 : 10, ring = (z, w, y0, y1) => Array.from({ length: n }, (_, k) => { const a = PI * (k / (n - 1)); return [cos(a) * w, y1 - Math.sin(a) * (y1 - y0), z]; });
      s.at(1, 0, 0, 0).c([1, 1, 1]); s.loft([ring(-4.4, 0.7, 0.5, 1.5), ring(-2.6, 1.15, -0.2, 0.95), ring(0.6, 1.25, -0.35, 0.8), ring(3, 0.85, -0.1, 1.05), ring(4.6, 0.16, 0.9, 1.8)]); s.at(0).c(DARK); s.box(0, 0.66, -0.3, 2, 0.08, 5.6);
      const arc = (z) => Array.from({ length: 7 }, (_, k) => { const a = PI * (k / 6); return [cos(a) * 1.1, 0.7 + sin(a) * 1.35, z]; }), A = arc(-2.7), B = arc(-0.1); s.c([0.62, 0.52, 0.33]); for (let k = 0; k < 6; k++) s.panel(A[k], A[k + 1], B[k + 1], B[k]);
      s.c(WOOD); s.bar([0, 0.6, 1], [0, 6.6, 0.7], 0.08, 5); const q = (i, e) => [e ? 0.12 : 0, 1.7 + i * 1.12, e ? -1.9 + i * 0.16 : 1.7 - i * 0.12]; for (let i = 0; i < 4; i++) { s.at(1).c([1.25, 1.15, 0.95]); s.panel(q(i, 0), q(i, 1), q(i + 1, 1), q(i + 1, 0)); s.at(0).c(WOOD); if (!l) s.bar(q(i, 0), q(i, 1), 0.04, 4); }
    } });
  }
  const shed = (k) => (b) => { const w = [11, 8, 14][k], d = [8, 8, 9][k]; b.house(0, 0, 0, 0, { w, d, floors: k === 1 ? 2 : 1, c: [0xe8dcc4, 0x9a7450, 0xd8c8a8][k], roof: [0x4a6a6e, 0x6a4a3c, 0x54606a][k], l: k === 1 ? L.timber : L.plaster, hip: true, rise: 4.2, chimney: false, trim: 0x4a3226, deep: 0.4 }); b.box(0, 2.75, d / 2 + 1.1, w * 0.94, 0.14, 2.4, O(L.tiles, LK.rgb(0x5a4a44))); };
  const lantern = (b) => { b.box(0, 0, 0, 0.22, 4, 0.22, O(L.timber, DARK)); b.box(0.45, 3.8, 0, 1.2, 0.14, 0.14, O(L.timber, DARK)); b.lathe(0.9, 0, [[0.12, 2.5], [0.42, 2.75], [0.46, 3.2], [0.12, 3.6]], b.lod ? 5 : 9, O(L.fabric, [1.3, 0.62, 0.3])); };
  const cargo = (b) => { b.crate2(0, 0, 0, 0.2); b.crate2(1.4, 0, 0.2, 0.5); b.crate2(0.6, 1, 0.1, 0.1); b.barrel2(-1.3, 0, 0.6, 0); b.barrel2(-1.1, 0, -0.5, 0); };
  const racks = (b) => { const w = O(L.timber, WOOD); for (const x of [-2.6, 2.6]) for (const s of [1, -1]) b.beam([x, 0, s * 0.9], [x, 2.5, 0], 0.12, 0.12, w); b.beam([-3, 2.45, 0], [3, 2.45, 0], 0.12, 0.12, w); if (b.lod < 2) for (let i = 0; i < 9; i++) b.box(-2.4 + i * 0.6, 1.5, 0, 0.26, 0.9, 0.06, O(L.plain, [0.7, 0.66, 0.6])); };

  async function quay(S) {
    const G = RJ.vland, low = LK.q() < 1, land = (x, z) => G.landPV(x, 8290 + z), wood = O(L.timber, [0.62, 0.49, 0.36], { rep: [9, 9] }), pile = O(L.timber, DARK, { rep: [6, 6] }), lamps = [], list = [[], [], []], posts = [];
    LK.lod(S, (b) => { for (const [x, z, w, d] of DECKS) { b.box(x, Y - 2.4, z, w, 2.4, d, wood); const st = b.lod > 1 ? 80 : 34; for (let u = -w / 2 + 3; u <= w / 2 - 2; u += Math.max(st, 1) > w - 6 ? w - 6 : (w - 6) / Math.max(1, Math.round((w - 6) / st))) for (let v = -d / 2 + 3; v <= d / 2; v += st) b.box(x + u, -34, z + v, 3.6, 34 + Y + (abs(u) > w / 2 - 4 && b.lod < 2 ? 4 : -1), 3.6, pile); }
      const p = []; for (let z = -120; z <= -10; z += 18) p.push([0, Math.max(land(0, z) + 1.2, Y), z]); p.push([0, Y, 0]); b.band(p, -26, 26, 0, wood); for (const s of [1, -1]) b.edge(p, s * 26, 0, -7, s > 0, pile); }, { r: 420, cz: 200, dist: [900, 2600, 12000] }); await LK.breathe();
    for (const [x, z, w, d] of DECKS) S.solid(x, z, w, d, Y, 0);
    for (let i = 0; i < 11; i++) { const x = -250 + i * 50; if (abs(x) < 40) continue; const k = (i * 2) % 3, z = 292; list[k].push({ x, y: Y, z, ry: 0, s: k === 2 ? 3.4 : 3.8, c: [1, 1, 1].map((v) => v * (0.88 + hsh(i, 3) * 0.2)) }); S.solid(x, z, 42, 32, Y + 24, 0); }
    for (let k = 0; k < 3; k++) { LK.scatter(S, shed(k), list[k], { dist: [700, 2200, 12000], cell: Infinity, tint: true }); await LK.breathe(); }
    const put = (x, z, ry) => { posts.push({ x, y: Y, z, ry, s: K }); lamps.push([x + cos(ry) * 4.8, Y + 16.5, z - sin(ry) * 4.8, 1, 0.55, 0.24, 9]); }; for (let z = 10; z < 260; z += 48) for (const s of [1, -1]) put(s * 28, z, s > 0 ? PI : 0); for (const x of [-215, 215]) for (let z = 350; z < 500; z += 48) put(x - 13, z, 0); LK.scatter(S, lantern, posts, { dist: [500, 1500, 4000], cell: Infinity });
    LK.scatter(S, cargo, [[-190, 324], [-70, 322], [60, 325], [180, 320], [-215, 480], [208, 470], [16, 200]].map(([x, z], i) => ({ x, y: Y, z, ry: i, s: K })), { dist: [450, 1200, 3000], cell: Infinity }); LK.scatter(S, racks, [[-120, 322], [120, 323], [-20, 120], [212, 420]].map(([x, z], i) => ({ x, y: Y, z, ry: i === 3 ? PI / 2 : 0, s: K * 0.9 })), { dist: [450, 1200, 3000], cell: Infinity }); await LK.breathe();
    sampan(); await M.ready(["sampan"]); const boat = (x, z, yaw) => M.add(S, "sampan", { x, y: 0, z, yaw, scale: K }); for (const x of [-215, 215]) for (const s of [1, -1]) for (let k = 0; k < 3; k++) if (hsh(k + x, s + 4) > 0.12) boat(x + s * 28, 372 + k * 56, hsh(k, x) * 0.16); for (const x of [-120, -60, 70, 130]) boat(x, 352, PI / 2 + hsh(x, 1) * 0.1);
    const ring = (r0, r1, z0) => M.path(S, Array.from({ length: 20 }, (_, k) => [sin((k / 20) * TAU) * r0, 0, z0 + cos((k / 20) * TAU) * r1]), { loop: true }); const a = ring(640, 260, 860), n = low ? 3 : 5; for (let k = 0; k < n; k++) M.follow(M.add(S, "sampan", { scale: K }), a, { speed: 7, d: k * 520, gap: 0 }); await LK.breathe();
    const kit = ["fisher", "farmer", "fisher"], o = { scale: K, speed: 5.5, kit, y: Y, stroll: 1 }; P.crowd(S, { x: 0, z: 326, w: 500, d: 14, y: Y }, low ? 14 : 26, o); P.crowd(S, { x: 0, z: 120, w: 44, d: 220, y: Y }, low ? 8 : 14, o); for (const x of [-215, 215]) P.crowd(S, { x, z: 420, w: 6, d: 120, y: Y }, 5, o);
    X.lights(S, lamps); LK.sound.add(S, { kind: "gulls", x: 0, y: 40, z: 420, r: 500, vol: 0.5 }); LK.sound.add(S, { kind: "murmur", x: 0, y: 14, z: 300, r: 320, vol: 0.45 });
  }

  /* ======================= launch day on the visitors' headland ======================= */
  let fans = 0;
  async function headland(S) {
    const SP = RJ.spaceport, low = LK.q() < 1, F = 0.62, g = (x, z) => S.ground(x, z), seats = []; fans = P.group ? P.group() : 0;
    // the stand is there already: seven blocks of ten benches (js/spaceport-site.js)
    for (let q = -3; q <= 3; q++) { const c = cos(-q * 0.07), n = sin(-q * 0.07); for (let i = 0; i < 10; i++) for (let k = 0; k < (low ? 5 : 10); k++) { if (hsh(q * 100 + i * 10 + k, 5) < 0.3) continue; const u = -14 + (k + 0.5) * (28 / (low ? 5 : 10)) + hsh(k + i * 9, q + 8) * 1.4, v = -i * 2.6 - 0.35; seats.push([q * 34 + u * c + v * n, 2 + i * 1.5 - 0.62, abs(q) * 4 - 10 - u * n + v * c, -q * 0.07]); } }
    P.seated(S, seats, { kit: "tourist", fill: 0.9, scale: 1.25, group: fans }); await LK.breathe();
    P.crowd(S, { x: 0, z: 34, w: 220, d: 28, y: F }, low ? 26 : 50, { kit: ["tourist", "city", "tourist"], look: [0, 900], stroll: 0.25, group: fans, scale: 1.15 }); await LK.breathe();
    const st = [], lamps = []; for (let i = 0; i < 9; i++) { const x = -96 + i * 24; st.push({ x, y: F, z: -58, ry: PI, s: 1.5, c: 0xffffff }); lamps.push([x, 5, -61, 1, 0.8, 0.5, 1.8]); } LK.scatter(S, (b) => b.stall(0, 0, 0, 0, { c: 0xe07a2c, c2: 0x2a8f90 }), st, { dist: [110, 320, 1200], cell: Infinity }); P.crowd(S, { x: 0, z: -68, w: 210, d: 9, y: F }, low ? 12 : 22, { kit: ["tourist", "city"], stroll: 0.4, scale: 1.15 }); await LK.breathe();
    // behind the stand: parked cars and campers on the grass, picnics towards the beach
    const cars = ["sedan", "camper", "van", "pickup", "camper"]; await M.ready(["sedan", "camper", "van", "pickup", "bus", "yacht", "speedboat", "tourboat"]); const rug = [];
    for (let r = 0; r < 3; r++) for (let i = 0; i < (low ? 9 : 14); i++) { const x = -78 + i * (low ? 18 : 11.6), z = -112 - r * 22, y = g(x, z); if (y < -6 || y > 8 || hsh(i, r + 2) < 0.15) continue; M.add(S, cars[Math.floor(hsh(i + r * 20, 3) * 5)], { x, y: y + 0.05, z, yaw: (r % 2 ? PI : 0) + (hsh(i, 9) - 0.5) * 0.1 }); }
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 40 + i * 5, x = 210 + sin(a) * r * 0.7, z = 10 + cos(a) * r, y = g(x, z); if (y < -14 || y > 4 || x < 158) continue; rug.push({ x, y, z, ry: a, s: 1.2, c: 0xffffff }); P.crowd(S, { x, z, r: 4, y }, 3, { kit: "tourist", look: [0, 900], group: fans }); } if (rug.length) LK.scatter(S, (b) => { b.box(0, 0.02, 0, 3, 0.05, 2.4, O(L.fabric, [0.8, 0.3, 0.24])); b.parasol(0, 0, 0, 0); }, rug, { dist: [120, 320, 1100], cell: Infinity }); await LK.breathe();
    // shuttle bus over the causeway
    const at = (x, z, dy) => { const w = SP.toWorld(x, 0, z), l = S.local(w[0], w[2]); return [l[0], dy, l[1]]; }, line = [at(1900, 80, 3.25), at(1960, 100, 3.25), at(2010, 118, 3.25), at(2195, 224, 3.25), at(2380, 330, 3.25), at(2440, 356.6, 1.2), at(2520, 392, 0.7), at(2570, 408, 0.66)], off = (s) => line.map((q, i) => { const a = line[Math.max(0, i - 1)], c = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[2] - a[2]); return [q[0] - ((c[2] - a[2]) / l) * s, q[1], q[2] + ((c[0] - a[0]) / l) * s]; });
    const loop = M.path(S, off(3.2).concat([at(2583, 411, 0.66)], off(-3.2).reverse(), [at(1888, 76, 3.25)]), { loop: true }); for (let k = 0; k < 2; k++) M.follow(M.add(S, "bus", {}), loop, { speed: 9, d: k * loop.len * 0.5, gap: 4 });
    // boats at anchor in the lagoon, bows to the pad, and one on a round trip
    const B = ["yacht", "yacht", "speedboat", "yacht", "tourboat"]; for (let i = 0; i < (low ? 9 : 16); i++) { const x = 330 + hsh(i, 41) * 330, z = -20 + hsh(i, 42) * 480; if (g(x, z) + S.y > -5) continue; M.add(S, B[i % 5], { x, y: -S.y, z, yaw: (hsh(i, 43) - 0.5) * 0.5, scale: 1.25 }); }
    const T = Array.from({ length: 18 }, (_, k) => [570 + sin((k / 18) * TAU) * 130, -S.y, 230 + cos((k / 18) * TAU) * 250]); if (T.every((q) => g(q[0], q[2]) + S.y < -4)) M.follow(M.add(S, "tourboat", { scale: 1.25 }), M.path(S, T, { loop: true }), { speed: 6, gap: 0 });
    LK.signs(S, [-1, 1].map((s) => ({ text: s < 0 ? "LAUNCH DAY" : "HEADLAND VIEW", x: s * 120, y: 19, z: 38.1, ry: PI, w: 28, h: 7, bg: 0x14384a, glow: 1 }))); X.lights(S, lamps); LK.sound.add(S, { kind: "murmur", x: 0, y: 6, z: 10, r: 220, vol: 0.7 }); LK.sound.add(S, { kind: "gulls", x: 160, y: 20, z: 160, r: 320, vol: 0.4 });
  }
  /** The crowd follows the mission clock: on its feet for the last seconds and the climb. */
  let was = 0; const watch = () => { const Q = RJ.spaceport.launch, up = Q && (Q.phase === "count" && Q.T > -10 || Q.phase === "launch" || Q.phase === "flight") && Q.T < 60 ? 1 : 0; if (up && LK.now - was > 6) { was = LK.now; LK.excite(fans, Q.T > 0 ? 1 : 0.6, 8); } if (was > LK.now) was = 0; };

  const HEAD = () => { const SP = RJ.spaceport, p = SP.toWorld(2640, -3, 420); return { x: p[0], y: p[1], z: p[2], rot: SP.DEF && RJ.spaceport.lm && RJ.spaceport.lm.s ? RJ.spaceport.lm.s.rot + Math.atan2(-2640, -420) : 0.873 + Math.atan2(-2640, -420) }; };
  LK.start(() => {
    if (RJ.vland && RJ.village && RJ.village.siteFor && RJ.village.siteFor()) { const G = RJ.vland, v = RJ.village.siteFor(), p = [v.x + 8290 * G.FX, v.z + 8290 * G.FZ]; /* the village's own plan is made later */ LK.site({ id: "lantern-quay", name: "LANTERN QUAY", x: p[0], y: 0, z: p[1], rot: Math.atan2(G.FX, G.FZ), r: 700, load: 7000, build: quay }); }
    if (RJ.spaceport && RJ.spaceport.toWorld) LK.site(Object.assign(HEAD(), { id: "halcyon-headland", name: "HALCYON HEADLAND", r: 700, load: 4500, build: headland, update: watch }));
  });
})(window.RJ);

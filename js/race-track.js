/* Jet City — Velarra: the circuit itself (plan and tools: js/race-kit.js). The road in one long ribbon with its walls, fences and banners,
 * the great stand and the pits on the main straight, nine arches in the colours of the teams that make a tunnel for jets over the race,
 * the bridge called The Leap, the bridge of the Two Masts, the climbing spiral and the three tyres the track runs through. */
(function (RJ) {
  "use strict";
  const RK = RJ.race; if (!RK) return;
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, GK = RJ.goal, L = LK.L, X = LK.fx, P = LK.people, { O, mix, hsh, ppl } = W, { SITE, T, at, dir, flat, span, TEAMS } = RK, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, hyp = Math.hypot, clamp = LK.clamp;
  const WHITE = [1.1, 1.1, 1.08], WH = O(L.plain, WHITE), INK = [0.05, 0.055, 0.07], DARK = O(L.plain, INK), STEEL = O(L.sheet, [0.55, 0.58, 0.63], { rep: [7, 7] }), CONC = O(L.concrete, [0.82, 0.83, 0.86], { rep: [9, 9] }), GLASS = { l: L.curtain, c: [0.7, 0.84, 1], w: 254, rep: [5, 4.4] }, lit = (c) => O(L.plain, c, { w: 255 }), seg = (b, a) => a[Math.min(2, b.lod)], RED = [0.95, 0.07, 0.05];
  const LAP = T.len, END = RK.near(822, -950, 5600, 6900); // where the hill begins to belong to the main straight's part

  /* ======================= strips along the road ======================= */
  /** Faces along the road through the points Q = [[metres left, height above the road] …]; the side each face shows is to the right of the way through Q (o.flip: the other). */
  const along = (b, s0, s1, st, Q, m, o) => { o = o || {}; const l = span(s0, s1, st), mat = typeof m === "function" ? m : () => m; for (let i = 0; i < l.length - 1; i++) { const u = l[i], v = l[i + 1], h = dir((u + v) / 2); if (o.only && !o.only(u, v)) continue; for (let j = 0; j < Q.length - 1; j++) { const [d0, y0] = Q[j], [d1, y1] = Q[j + 1], e = o.flip ? -1 : 1, nl = (y1 - y0) * e, nu = -(d1 - d0) * e, k = mat(i, j); if (!k) continue; b.q4(at(u, d0, y0), at(v, d0, y0), at(v, d1, y1), at(u, d1, y1), [h[1] * nl, nu, -h[0] * nl], k); } } }; RK.along = along;
  // banners on the walls: eight sponsors, all made up
  const ADS = [["OMBRIX TYRES", "#101318", "#ffd21c"], ["LUMAFOX", "#ff6a14", "#ffffff"], ["KORVANE OILS", "#0b2a5c", "#ffffff"], ["VELARRA", "#ffffff", "#e01c10"], ["PIPKIN FIZZ", "#e8f7d8", "#0a8a46"], ["DUNMARROW STEEL", "#3a4250", "#f2f4f8"], ["WICKERBY WATCHES", "#1a0f3a", "#e8c46a"], ["HALCYRA AIR", "#19a6d8", "#ffffff"]]; let adT = null;
  const adTex = () => { if (adT) return adT; const c = document.createElement("canvas"); c.width = 1024; c.height = 512; const g = c.getContext("2d"); g.textAlign = "center"; g.textBaseline = "middle"; ADS.forEach(([t, bg, fg], i) => { g.fillStyle = bg; g.fillRect(0, i * 64, 1024, 64); g.fillStyle = fg; for (let k = 0; k < 2; k++) { g.font = "900 italic 44px 'Arial Black',Arial,sans-serif"; g.fillText(t, 256 + k * 512, i * 64 + 34, 420); g.beginPath(); const x = k * 512 + 8, y = i * 64; g.moveTo(x, y + 52); g.lineTo(x + 12, y + 12); g.lineTo(x + 24, y + 12); g.lineTo(x + 12, y + 52); g.fill(); } }); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return (adT = t); };
  let adM = null; const adMat = () => adM || (adM = LK.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x222222, shininess: 20, name: "raceAds" }), { key: "raceAds", lite: 1, sky: true, uniforms: { rkA: { value: adTex() } }, vsHead: "varying vec2 vTu;\n", vsBody: "vTu = uv;\n", fsHead: "varying vec2 vTu; uniform sampler2D rkA;\n", fsMap: "vec3 tS = texture2D(rkA, vTu).rgb; diffuseColor.rgb = tS * sqrt(tS);\n", fsNormal: "", fsEmis: "totalEmissiveRadiance += diffuseColor.rgb * vNight * 0.8;\n" }));
  /** l: [s0, s1, d, foot, height]: banners standing d metres left of the road, facing it */
  const banners = (S, l, dist) => { const g = new GK.Sheet({ uv: 2 }); for (const [s0, s1, d, y, h] of l) { let was = null, k = -1; const len = h * 16; for (const s of span(s0, s1, len / 4)) { const i = Math.floor(s / (len * 2) + 0.001), e = dir(s), sd = -Math.sign(d), n = [e[1] * sd, 0, -e[0] * sd], put = (r) => { const v = 1 - ((((r % 8) + 8) % 8) + 0.02) / 8, u = (s / len) * (d > 0 ? 0.5 : -0.5); return [g.v(at(s, d, y), n, { uv: [u, v - 0.12] }), g.v(at(s, d, y + h), n, { uv: [u, v] })]; }; const now = put(was ? k : i); if (was) d < 0 ? g.q(now[0], was[0], was[1], now[1]) : g.q(was[0], now[0], now[1], was[1]); if (i !== k) { k = i; was = put(i); } else was = now; } } if (g.size) GK.hang(S, [g.geo()], adMat(), { dist: dist || [2600, 2600, 2600] }); };

  /* ======================= road, walls and fences ======================= */
  const PIT = (RK.PIT = { s0: -330, s1: 330, in0: -560, out1: 520 }), GAPL = [[LAP + PIT.in0, LAP + PIT.out1]]; // on the pit side the wall stands elsewhere
  const parts = (S, s0, s1) => { const D = [900, 2600, 1e5], one = RK.ribbon(s0, s1, 40, RK.WALL), n = Math.max(1, Math.round((s1 - s0) / 560)); let par = null;
    if (n > 1) { GK.hang(S, [null, null, one], RK.road(), { dist: [D[0], D[1] + one.boundingSphere.radius * 0.4, D[2]] }); par = S.lods[S.lods.length - 1]; par.kids = true; } // from afar the whole stretch is one mesh
    for (let i = 0; i < n; i++) { const a = mix(s0, s1, i / n), b = mix(s0, s1, (i + 1) / n); GK.hang(S, [RK.ribbon(a, b, 10, RK.WALL), RK.ribbon(a, b, 20, RK.WALL), RK.ribbon(a, b, 40, RK.WALL)], RK.road(), { dist: D, catch: true }); S.lods[S.lods.length - 1].par = par; } };
  /** What stands along the road between s0 and s1. */
  function* edges(b, s0, s1, G) {
    const st = seg(b, [12, 24, 60]), H = 4.6, wl = RK.WALL, far = b.lod > 1, on = (l) => (u, v) => !RK.within((u + v) / 2, l);
    for (const sd of [1, -1]) { const gap = sd > 0 ? GAPL.concat(G || []) : G || [], w = wl * sd, z = (wl + 1.3) * sd, o = { flip: sd < 0, only: on(gap) };
      along(b, s0, s1, st, far ? [[w, -0.4], [w, H], [z, H], [z, -9]] : [[w, -0.4], [w, 0.6], [w, H], [z, H], [z, -3], [z + 12 * sd, -11]], (i, j) => (j === 0 && !far ? lit(i % 2 ? RED : WHITE) : j < 3 ? WH : O(L.concrete, [0.7, 0.71, 0.72], { rep: [9, 9] })), o); yield;
      if (!far) { along(b, s0, s1, st, [[w + 0.6 * sd, H], [w + 0.6 * sd, H + 8.5], [w - 2 * sd, H + 11]], O(L.net, [1.1, 1.1, 1.15], { rep: [3.4, 3.4], open: true, skip: "" }), { flip: sd < 0, only: on(gap) }); for (const s of span(s0, s1, seg(b, [24, 48]))) { if (RK.within(s, gap)) continue; b.beam(at(s, w + 0.8 * sd, H), at(s, w + 0.8 * sd, H + 8.7), 0.42, 0.42, STEEL); b.beam(at(s, w + 0.8 * sd, H + 8.7), at(s, w - 1.9 * sd, H + 11.2), 0.36, 0.36, STEEL); } yield; } }
    // light masts that lean over the road
    for (const s of span(s0, s1, 190).slice(1)) for (const sd of [1, -1]) { if (RK.within(s, (G || []).concat([[LAP - 700, LAP + 620]])) || (hsh(Math.round(s), 5) < 0.5) === sd > 0) continue; const f = at(s, sd * 50, -4), t = flat(s, sd * 47, 62), h = dir(s), a = flat(s, sd * 38, 66); b.beam(f, t, 1.8, 1.8, WH); b.beam(t, a, 1.5, 1.5, WH); b.push(a[0], a[1], a[2], Math.atan2(h[0], h[1]), 0, 0); b.box(0, -1, 0, 3, 3, 15, DARK); if (!far) b.box(-sd * -1.6, -0.7, 0, 0.4, 2.4, 14, O(L.plain, [1, 0.97, 0.9], { w: 255 })); b.pop(); }
    yield;
  }
  const road = async (S, s0, s1, G) => { parts(S, s0, s1); await LK.breathe(); const n = Math.max(1, Math.round((s1 - s0) / 900)); for (let i = 0; i < n; i++) { const a = mix(s0, s1, i / n), e = mix(s0, s1, (i + 1) / n), m = at((a + e) / 2); await LK.lodBig(S, function* (b) { yield* edges(b, a, e, G); }, { r: 480, cx: m[0], cy: 10, cz: m[2], dist: [420, 1700, 1e5] }); } };
  RK.road1 = road; RK.banners = banners;

  /* ======================= the great stand ======================= */
  const T3 = [{ d0: 52, y0: 4, d1: 92, y1: 24, n: 17, gl: 9 }, { d0: 88, y0: 38, d1: 132, y1: 66, n: 19, gl: 9 }, { d0: 126, y0: 80, d1: 176, y1: 122, n: 22, gl: 10 }], T2 = T3.slice(0, 2), T1 = T3.slice(0, 1);
  RK.STANDS = { main: { s0: -486, s1: 486, side: -1, T: T3, ref: 0, edge: RED }, turn: { s0: 700, s1: 1120, side: -1, T: T2, ref: 0, edge: [1, 0.6, 0.05] }, grid: { s0: -860, s1: -560, side: -1, T: T2, ref: 3, edge: [0.05, 0.5, 0.95] } };
  const stand = async (S, o, body) => { GK.hang(S, [RK.standFans(0, o), RK.standFans(1, o), RK.standFans(2, o)], RK.fanMat(), { dist: [360, 950, 1e5] }); const m = flat((o.s0 + o.s1) / 2, o.side * 100, 40, o.ref); await LK.lodBig(S, function* (b) { RK.standBody(b, o); yield; if (body) yield* body(b); }, { r: (o.s1 - o.s0) / 2 + 60, cx: m[0], cy: m[1], cz: m[2], dist: [420, 1700, 1e5] }); if (!o.soft) RK.standSolid(S, o); };
  RK.stand = stand;
  /** The roof: a wave that runs with the cars, on ribs that end in fins. */
  const roofY = (z, k) => mix(152, 164, k) + 13 * sin((z / 972) * TAU * 2 + 0.6) * (1 - k * 0.55) + 16 * sin(k * PI) * 0.8;
  function* roof(b) {
    const Z = span(-500, 500, seg(b, [12, 24, 60])), n = seg(b, [8, 5, 3]), X0 = (k) => mix(-60, -196, k), ST = [[1.12, 1.12, 1.12], [0.9, 0.05, 0.04], [1.12, 1.12, 1.12], [0.06, 0.07, 0.1]];
    for (let i = 0; i < Z.length - 1; i++) { const u = Z[i], v = Z[i + 1], c = ST[Math.floor(((u + 500) / 1000) * 32) % 4]; for (let j = 0; j < n; j++) { const a = j / n, e = (j + 1) / n, q = (z, k, d) => [X0(k), roofY(z, k) - d, z]; b.q4(q(u, a, 0), q(v, a, 0), q(v, e, 0), q(u, e, 0), [0, 1, 0], O(L.sheet, c, { rep: [9, 9] })); b.q4(q(u, a, 4), q(v, a, 4), q(v, e, 4), q(u, e, 4), [0, -1, 0], O(L.plain, [0.95, 0.96, 1])); } b.q4([X0(0), roofY(u, 0) - 4, u], [X0(0), roofY(v, 0) - 4, v], [X0(0), roofY(v, 0) + 0.6, v], [X0(0), roofY(u, 0) + 0.6, u], [1, 0, 0], lit([1, 0.95, 0.85])); b.q4([X0(1), roofY(u, 1) - 4, u], [X0(1), roofY(v, 1) - 4, v], [X0(1), roofY(v, 1), v], [X0(1), roofY(u, 1), u], [-1, 0, 0], WH); if (i % 40 === 39) yield; }
    for (const z of [-500, 500]) for (let j = 0; j < n; j++) { const a = j / n, e = (j + 1) / n; b.q4([X0(a), roofY(z, a) - 4, z], [X0(e), roofY(z, e) - 4, z], [X0(e), roofY(z, e), z], [X0(a), roofY(z, a), z], [0, 0, z], WH); }
    // masts behind the stand, each a leaning blade, with stays to the front edge
    for (let i = 0; i <= 12; i++) { const z = -486 + i * 81, f = roofY(z, 0), g = roofY(z, 0.55); GK.limb(b, [[-205, -6, z, 7, 3.4], [-200, 90, z, 6, 3], [-204, 170, z, 4.6, 2.2], [-222, 238, z, 1.2, 0.9]], { m: WH, n: 8, step: 3, dir: [1, 0, 0] }); for (const [x, y] of [[-66, f], [-128, g]]) b.beam([-218, 228, z], [x, y, z], seg(b, [0.7, 0.8, 1.4]), 0.7, STEEL); if (b.lod < 2) { b.beam([-214, 150, z], [-206, 40, z], 0.8, 0.8, lit(TEAMS[i % 10].A.map((v) => v * 1.2 + 0.05))); for (let k = 1; k < 7; k++) { const e = k / 7; b.beam([X0(e), roofY(z, e) - 4.5, z], [X0(e + 1 / 7), roofY(z, Math.min(1, e + 1 / 7)) - 4.5, z], 1.2, 3, WH); } } }
    yield;
  }

  /* ======================= the pits ======================= */
  const HW = 58; RK.garage = (i) => PIT.s0 + 30 + i * 60; // middle of a garage along the straight
  function* pits(b) {
    const lod = b.lod, y1 = 15, y2 = 33, x0 = HW, x1 = 118; // lane, boxes
    for (let i = 0; i < 11; i++) {
      const z = RK.garage(i), t = TEAMS[i < 5 ? i : i - 1], me = i !== 5, A = me ? O(L.plain, t.A) : WH, B2 = me ? O(L.plain, t.B) : DARK;
      if (me) { // an open box with everything a team needs
        b.box(x0 + 22, 0, z, 44, 0.3, 58, O(L.plain, [0.62, 0.64, 0.68], { skip: "b" })); b.q4([x0 + 44, 0, z - 29], [x0 + 44, 0, z + 29], [x0 + 44, y1, z + 29], [x0 + 44, y1, z - 29], [-1, 0, 0], O(L.plain, [0.9, 0.92, 0.96], { w: 255 })); for (const s of [-1, 1]) b.box(x0 + 22, 0, z + s * 29.4, 44, y1, 1.2, WH);
        if (lod < 2) { b.q4([x0 + 43.7, 3, z - 24], [x0 + 43.7, 3, z + 24], [x0 + 43.7, 12, z + 24], [x0 + 43.7, 12, z - 24], [-1, 0, 0], O(L.plain, t.A.map((v) => v * 0.9 + 0.03), { w: 255 })); for (const s of [-1, 1]) { b.box(x0 + 40, 0.3, z + s * 14, 5, 3.4, 20, B2); b.box(x0 + 37.4, 3.8, z + s * 14, 0.5, 3.4, 16, { l: L.window, c: [0.6, 0.9, 1], w: 254, rep: [4, 3.4] }); for (let k = 0; k < 3; k++) for (let e = 0; e < 3; e++) b.lathe(x0 + 8 + k * 2.6, z + s * 25, [[0, 0.3 + e * 1.3], [1.15, 0.3 + e * 1.3], [1.15, 1.5 + e * 1.3], [0, 1.5 + e * 1.3]], 10, DARK); } b.box(x0 + 20, y1 - 1.4, z, 30, 0.6, 2, lit([1, 0.98, 0.92])); }
      } else { b.box(x0 + 24, 0, z, 48, y1, 60, WH); b.box(x0 - 0.2, 0, z, 1, 11, 26, GLASS); }
      b.box(x0 + 1.5, y1 - 3.2, z, 4, 3.4, 60, A); b.box(x0 - 0.8, y1 - 3.6, z, 0.7, 1.1, 60, me ? lit(t.A.map((v) => v * 1.1 + 0.04)) : lit(WHITE));
      if (lod < 2 && me) for (const s of [-1, 1]) b.box(x0 + 1, 0, z + s * 28, 3, y1, 3, B2);
      if (i % 4 === 3) yield;
    }
    // over the boxes: the long glass lounge, its terrace, and a roof like a wing
    b.box(x0 + 26, y1, 0, 56, 1.4, 664, WH); b.box(x0 + 32, y1 + 1.4, 0, 44, y2 - y1 - 1.4, 656, GLASS); for (let k = 1; k < 3; k++) b.box(x0 + 32, y1 + k * 6, 0, 45, 0.8, 658, WH); b.box(x0 + 32, y2, 0, 50, 1.2, 664, WH); if (lod < 2) { b.balust([[x0 + 1, y1 + 1.4, -330], [x0 + 1, y1 + 1.4, 330]], 3, { c: WHITE }); b.balust([[x0 + 9, y2 + 1.2, -330], [x0 + 9, y2 + 1.2, 330]], 3, { c: WHITE }); } yield;
    const Z = span(-352, 352, seg(b, [11, 22, 60])), wy = (z, k) => 48 + 5 * cos((z / 704) * TAU * 1.5) + k * k * 12; for (let i = 0; i < Z.length - 1; i++) for (let j = 0; j < 4; j++) { const u = Z[i], v = Z[i + 1], a = j / 4, e = (j + 1) / 4, q = (z, k, d) => [mix(x0 + 66, x0 - 8, k), wy(z, k) - d, z]; b.q4(q(u, a, 0), q(v, a, 0), q(v, e, 0), q(u, e, 0), [0, 1, 0], j === 3 ? lit([1, 0.95, 0.88]) : O(L.sheet, j === 2 ? [0.9, 0.05, 0.04] : WHITE, { rep: [9, 9] })); b.q4(q(u, a, 1.6), q(v, a, 1.6), q(v, e, 1.6), q(u, e, 1.6), [0, -1, 0], O(L.timber, [0.95, 0.72, 0.46], { rep: [6, 6] })); if (j === 3) b.q4(q(u, e, 1.6), q(v, e, 1.6), q(v, e, 0), q(u, e, 0), [-1, 0, 0], lit(RED)); } yield;
    for (let i = 0; i <= 11; i++) { const z = -330 + i * 60; b.beam([x0 + 40, y2, z], [x0 + 18, wy(z, 0.64) - 1, z - 8], 1.3, 1.3, WH); b.beam([x0 + 40, y2, z], [x0 + 52, wy(z, 0.2) - 1, z + 8], 1.3, 1.3, WH); }
    // race control: a tower of rings with a glass crown
    { const x = 92, z = 372, m = seg(b, [28, 16, 9]); b.lathe(x, z, [[15, -2], [11, 20], [9, 60], [11, 84]], m, WH); for (let k = 0; k < 7; k++) b.lathe(x, z, [[12.2 - abs(k - 3) * 0.3, 18 + k * 9], [12.2 - abs(k - 3) * 0.3, 19.6 + k * 9]], m, lit(TEAMS[k].A.map((v) => v + 0.05))); b.lathe(x, z, [[11, 84], [24, 92], [26, 94]], m, WH); b.lathe(x, z, [[25, 94], [28, 108]], m, GLASS); b.lathe(x, z, [[28, 108], [30, 109], [26, 112], [6, 116], [1, 150], [0.2, 156]], m, WH); b.lathe(x, z, [[30.2, 108.4], [30.2, 109.6]], m, lit(RED)); }
    // the wall between lane and road, with the stands of the crews; then the podium
    { const w = 28.5; for (let i = 0; i < 24; i++) { const z = -345 + i * 30; b.box(w, 0, z, 1.6, 3.4, 30, i % 2 ? WH : O(L.plain, RED)); } if (lod < 2) for (let i = 0; i < 11; i++) { if (i === 5) continue; const z = RK.garage(i), t = TEAMS[i < 5 ? i : i - 1]; b.box(w + 4, 3.2, z, 5, 0.6, 20, WH); b.box(w + 4, 8.6, z, 7, 0.6, 22, O(L.plain, t.A)); for (const s of [-10, 10]) b.beam([w + 6, 0, z + s], [w + 6, 8.6, z + s], 0.5, 0.5, STEEL); b.box(w + 2.4, 4, z, 0.4, 2.6, 18, { l: L.window, c: [0.5, 0.9, 1], w: 254, rep: [3, 2.6] }); } }
    { const z = RK.garage(5), g = [[0, 8.5], [-9, 6], [9, 4.4]]; b.box(x0 - 7, y1 + 1.4, z, 16, 1, 46, WH); for (const [d, h] of g) { b.box(x0 - 6, y1 + 2.4, z + d, 7, h, 8.6, O(L.plain, d ? [0.9, 0.92, 0.95] : [1.2, 0.85, 0.25])); } b.box(x0 + 6, y1 + 2.4, z, 1.4, 26, 50, DARK); for (const s of [-1, 1]) b.beam([x0 - 13, y1 + 2, z + s * 24], [x0 - 13, 48, z + s * 20], 1.2, 1.2, lit([1, 0.8, 0.3])); }
    yield;
  }
  /** The pit lane: its own ground, a hand above the lawn. */
  const lane = (S) => { const g = new GK.Sheet({ aR: 4, aQ: 4 }), Q = [0, 0, 1, 1], put = (x, z, d) => g.v([x, 0.14, z], [0, 1, 0], { aR: [2000 + z, d, 0, 0], aQ: Q }), Z = span(PIT.in0, PIT.out1, 40), k = (z) => LK.sstep(PIT.in0, -360, z) * (1 - LK.sstep(350, PIT.out1, z)); let w = null; for (const z of Z) { const x1 = mix(26.4, HW + 1, k(z)), n = [put(26.2, z, 13), put(x1, z, -13)]; if (w) { g.q(w[0], n[0], n[1], w[1]); } w = n; } GK.hang(S, [g.geo()], RK.road(), { dist: [1e5, 1e5, 1e5], catch: true }); };

  /* ======================= nine arches ======================= */
  RK.ARCH = Array.from({ length: 9 }, (_, i) => -480 + i * 120);
  function* arches(b) {
    RK.ARCH.forEach((z, i) => { const t = TEAMS[i], a0 = 214, A = (u) => { const g = PI * u; return [-37 - cos(g) * 178, -4 + sin(g) * 244, z]; }, n = seg(b, [28, 18, 10]), Q = Array.from({ length: n + 1 }, (_, k) => { const u = k / n, p = A(u), w = 1 - sin(PI * u) * 0.52; return [...p, 5.6 * w, 8.2 * w]; }); void a0; GK.limb(b, Q, { m: WH, n: 8, step: 1, dir: [0, 0, 1], col: (u, g) => (abs(cos(g)) > 0.75 ? t.A : t.B), cap: false });
      if (b.lod < 2) { const m = seg(b, [30, 16]); for (let k = 0; k < m; k++) { const p = A(0.03 + (k / m) * 0.94), q = A(0.03 + ((k + 0.86) / m) * 0.94), r = (v) => { const dx = v[0] + 37, dy = v[1] + 4, l = hyp(dx, dy), w = 1 - (dy / 244) * 0.52; return [v[0] - (dx / l) * 8.6 * w, v[1] - (dy / l) * 8.6 * w, v[2]]; }; b.beam(r(p), r(q), 2.2, 0.8, lit([1.2, 1.15, 1.05])); } } });
    yield;
  }
  /** The start: a bridge of light over the line with five pairs of red lamps, their size set by the race. */
  function* gantry(b) {
    const y = 38; for (const x of [-50, 27.5]) { b.box(x, -1, 0, 5, y + 14, 7, DARK); b.box(x, 0, 3.7, 3, y + 10, 0.5, lit(RED)); b.box(x, 0, -3.7, 3, y + 10, 0.5, lit(RED)); } b.box(-11, y + 2, 0, 82, 11, 6, DARK); b.box(-11, y + 13, 0, 84, 1, 7, lit([1, 1, 0.95])); b.box(-11, y + 1.2, 0, 84, 0.9, 7, lit(RED)); if (b.lod < 2) for (let k = 0; k < 5; k++) b.box(-31 + k * 10, y - 5, -2, 7, 6, 3, DARK); yield;
  }

  /* ======================= bridges ======================= */
  const deck = (b, s0, s1, st, h) => { along(b, s0, s1, st, [[-49, -0.6], [-49, 1.4]], WH, { flip: true }); along(b, s0, s1, st, [[49, -0.6], [49, 1.4]], WH); for (const d of [1, -1]) { along(b, s0, s1, st, [[49 * d, -0.6], [44 * d, -h], [0, -h - 1.4]], CONC, { flip: d < 0 }); along(b, s0, s1, st, [[49.3 * d, 0], [49.3 * d, 0.9]], lit([1, 0.42, 0.06]), { flip: d < 0 }); along(b, s0, s1, st, [[45 * d, 1.4], [49 * d, 1.4]], WH, { flip: d > 0 }); } };
  /** The Leap: one bow over the gorge on each side of the road. */
  function* leap(b) {
    const [s0, s1] = RK.B1, st = seg(b, [12, 24, 60]); deck(b, s0 - 24, s1 + 24, st, 7); yield;
    const C = O(L.plain, [0.95, 0.1, 0.05]), A = (u, d) => { const s = mix(s0 - 46, s1 + 46, u), p = flat(s, 0, 0), q = flat(s, d * mix(58, 34, sin(PI * u))), y = mix(at(s0)[1], at(s1)[1], u) - 34 + sin(PI * u) * 172; void p; return [q[0], y, q[2]]; };
    for (const d of [1, -1]) { const n = seg(b, [26, 16, 9]); GK.limb(b, Array.from({ length: n + 1 }, (_, k) => { const u = k / n, w = 1 - sin(PI * u) * 0.45; return [...A(u, d), 4.6 * w, 8.6 * w]; }), { m: C, n: 8, step: 1, dir: [dir(s0)[1], 0, -dir(s0)[0]], col: (u, a) => (abs(cos(a)) > 0.8 ? [1.1, 1.1, 1.08] : C.c), cap: false }); const m = seg(b, [16, 16, 8]); for (let k = 1; k < m; k++) { const u = k / m, t = A(u, d), s = mix(s0 - 46, s1 + 46, u), f = at(s, d * 47, 0); if (t[1] < f[1] + 10) continue; b.beam(t, f, seg(b, [0.7, 0.8, 1.3]), 0.7, WH); } if (b.lod < 2) for (let k = 0; k < 24; k++) { const o = (v) => [v[0], v[1] + 9.4 * (1 - sin(PI * ((k + 0.5) / 24)) * 0.45), v[2]]; b.beam(o(A(k / 24, d)), o(A((k + 0.8) / 24, d)), 1.6, 0.8, lit([1, 0.5, 0.12])); } yield; }
    for (const u of [0.3, 0.4, 0.5, 0.6, 0.7]) b.beam(A(u, 1), A(u, -1), 3, 3, WH);
    for (const [s, sd] of [[s0 - 30, 1], [s1 + 30, -1]]) for (const d of [1, -1]) { const p = flat(s, d * 50); b.box(p[0], p[1] - 60, p[2], 22, 58, 22, CONC); void sd; }
    yield;
  }
  /** The Two Masts: two pairs of needles that lean away from each other, a harp of cables, and the road coming down between them. */
  const MAST = [RK.B2[0] + 128, RK.B2[1] - 62]; RK.MAST = MAST;
  function* masts(b) {
    const [s0, s1] = RK.B2, st = seg(b, [12, 24, 60]); deck(b, s0 - 10, s1 + 24, st, 7); yield;
    MAST.forEach((s, i) => { const h = dir(s), lean = i ? 60 : -60, top = 250 - i * 40; for (const d of [1, -1]) { const f = flat(s, d * 60), t = flat(s, d * 44), g = i ? -30 : -150, P = [[f[0], f[1] + g, f[2], 7, 9], [f[0], f[1] + 20, f[2], 6, 7], [mix(f[0], t[0], 0.6) + h[0] * lean * 0.4, f[1] + top * 0.55, mix(f[2], t[2], 0.6) + h[1] * lean * 0.4, 4.6, 5.4], [t[0] + h[0] * lean, f[1] + top, t[2] + h[1] * lean, 0.9, 0.9]]; GK.limb(b, P, { m: WH, n: 8, step: 4, dir: [h[1], 0, -h[0]], col: (u, a) => (sin(a * 2) > 0.7 && u > 0.5 ? [1, 0.5, 0.05] : WHITE) }); const m = seg(b, [11, 11, 5]); for (let k = 0; k < m; k++) { const e = (k + 1) / m; for (const w of [1, -1]) { const u = s + w * e * (w * lean > 0 ? 108 : 150); if (u < s0 - 6 || u > s1 + 20) continue; const y = mix(0.55, 0.97, e), q = [mix(f[0], t[0], 0.6) + h[0] * lean * mix(0.4, 1, (y - 0.55) / 0.45), f[1] + top * y, mix(f[2], t[2], 0.6) + h[1] * lean * mix(0.4, 1, (y - 0.55) / 0.45)]; b.beam(q, at(u, d * 47, 0.8), seg(b, [0.5, 0.6, 1.1]), 0.5, O(L.plain, [1, 0.62, 0.2])); } } } const a = flat(s, 58, -10), e = flat(s, -58, -10); b.beam(a, e, 8, 8, WH); });
    yield;
  }

  /* ======================= the spiral ======================= */
  const C0 = RK.SPIRAL.c, GR = -10.5; // its ground
  function* spiral(b) {
    const s0 = RK.HX0 - 30, s1 = RK.B2[0] + 10, st = seg(b, [12, 24, 48]); deck(b, s0, s1, st, 6); yield;
    for (const s of span(s0 + 60, s1 - 40, 74)) { const p = at(s); if (p[1] < 6) continue; for (const d of [1, -1]) { const t = at(s, d * 50, -2), q = at(s, d * 62), n = seg(b, [8, 6, 4]); GK.limb(b, [[q[0], GR - 4, q[2], 4.6, 4.6], [mix(q[0], t[0], 0.4), mix(GR, t[1], 0.5), mix(q[2], t[2], 0.4), 2.8, 2.8], [t[0], t[1], t[2], 4.4, 4.4]], { m: WH, n, step: 3, col: (u, a) => (u > 0.86 ? [1, 0.5, 0.05] : WHITE) }); } } yield;
    // the tower in its eye: a dial turned to the main straight, on a stem of three twisted strands
    const m = seg(b, [40, 24, 12]), [cx, cz] = C0; for (let k = 0; k < 3; k++) GK.limb(b, Array.from({ length: 9 }, (_, i) => { const u = i / 8, a = (k / 3) * TAU + u * 3.4, r = mix(34, 7, Math.pow(u, 0.7)); return [cx + cos(a) * r, GR - 4 + u * 214, cz + sin(a) * r, mix(7, 3.4, u), mix(7, 3.4, u)]; }), { m: WH, n: 9, step: 3, col: () => [[1.1, 1.1, 1.08], [0.95, 0.08, 0.05], [0.08, 0.09, 0.12]][k] }); for (let k = 1; k < 8; k++) { const u = k / 8, r = mix(34, 7, Math.pow(u, 0.7)) + 5; b.lathe(cx, cz, [[r - 2, GR + u * 210], [r, GR + u * 210 + 1], [r - 2, GR + u * 210 + 2]], m, lit([1, 0.5, 0.1])); }
    yield;
  }
  RK.DIAL = { x: C0[0], y: 236, z: C0[1], r: 62, ry: Math.atan2(-60 - C0[0], -700 - C0[1]) };
  /** Box, ring and marks of the dial; the face itself is lit. Drawn facing +z round 0. */
  function* dial(b) {
    const n = seg(b, [48, 28, 14]), R = RK.DIAL.r, ring = (r0, r1, z, m) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = ((i + 1) / n) * TAU, q = (r, t) => [sin(t) * r, cos(t) * r, z]; b.q4(q(r0, a), q(r0, e), q(r1, e), q(r1, a), [0, 0, Math.sign(z) || 1], m); } }, rim = (r, z0, z1, m) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = ((i + 1) / n) * TAU, q = (t, z) => [sin(t) * r, cos(t) * r, z]; b.q4(q(a, z0), q(e, z0), q(e, z1), q(a, z1), [sin((a + e) / 2), cos((a + e) / 2), 0], m); } };
    for (const s of [1, -1]) { ring(0, R - 5, s * 9, O(L.plain, [0.02, 0.022, 0.035], { w: 0 })); ring(R - 5, R - 3, s * 9.3, lit([1, 0.45, 0.08])); ring(R - 3, R + 4, s * 11, O(L.plain, WHITE)); } rim(R + 4, -11, 11, O(L.sheet, [0.8, 0.82, 0.86], { rep: [8, 8] })); rim(R - 3, 9, 11, WH);
    for (const s of [1, -1]) for (let k = 0; k <= 40; k++) { if (b.lod > 1 && k % 5) continue; const a = (-0.375 + (k / 40) * 0.75) * TAU, big = k % 5 === 0, r0 = R - (big ? 17 : 12), c = k > 30 ? [1.2, 0.08, 0.04] : [1.1, 1.1, 1.05]; b.beam([s * sin(a) * r0, cos(a) * r0, s * 9.6], [s * sin(a) * (R - 7), cos(a) * (R - 7), s * 9.6], big ? 2 : 0.9, 0.5, lit(c)); }
    yield;
  }

  /* ======================= three tyres ======================= */
  RK.TY = [-86, 0, 86].map((d) => RK.TYRE + d); const TIN = 64, TOUT = 112, TCY = 38;
  function* tyre(b) { // round 0, its axle along z; the band of colour is painted by the caller
    const n = seg(b, [72, 40, 20]), Q = [[TIN, -22], [TIN + 3, -30], [TIN + 14, -33], [TIN + 30, -34], [TOUT - 7, -30], [TOUT - 1, -24], [TOUT, -12], [TOUT, 0]], F = Q.concat(Q.slice(0, -1).reverse().map(([r, z]) => [r, -z])), c = b.tone, RUB = O(L.plain, [0.115, 0.118, 0.13]), q = (t, [r, z]) => [sin(t) * r, cos(t) * r, z];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = ((i + 1) / n) * TAU, m = (a + e) / 2; for (let j = 0; j < F.length - 1; j++) { const [r0, z0] = F[j], [r1, z1] = F[j + 1], nr = z1 - z0, nz = -(r1 - r0); b.q4(q(a, F[j]), q(e, F[j]), q(e, F[j + 1]), q(a, F[j + 1]), [sin(m) * nr, cos(m) * nr, nz], j === 2 || j === 11 ? O(L.plain, c, { w: 255 }) : RUB); } b.q4(q(a, [TIN, -22]), q(e, [TIN, -22]), q(e, [TIN, 22]), q(a, [TIN, 22]), [-sin(m), -cos(m), 0], O(L.sheet, [0.5, 0.52, 0.56], { rep: [8, 8] }));
      // tread
      if (b.lod < 2) for (const z of [-17, 0, 17]) { const g = z ? 0.32 : 0, w = (TAU / n) * 0.66, k = [sin(a + g * (TAU / n)), cos(a + g * (TAU / n))]; void k; const A = a + (z ? (TAU / n) * 0.4 : 0), E = A + w; b.q4(q(A, [TOUT + 3.4, z - 6]), q(E, [TOUT + 3.4, z - 6]), q(E, [TOUT + 3.4, z + 6]), q(A, [TOUT + 3.4, z + 6]), [sin(A), cos(A), 0], O(L.plain, [0.2, 0.205, 0.22])); if (!b.lod) { for (const s of [-1, 1]) b.q4(q(A, [TOUT - 1, z + s * 6]), q(E, [TOUT - 1, z + s * 6]), q(E, [TOUT + 3.4, z + s * 6]), q(A, [TOUT + 3.4, z + s * 6]), [0, 0, s], RUB); for (const [t, s] of [[A, -1], [E, 1]]) b.q4(q(t, [TOUT - 1, z - 6]), q(t, [TOUT - 1, z + 6]), q(t, [TOUT + 3.4, z + 6]), q(t, [TOUT + 3.4, z - 6]), [cos(t) * s, -sin(t) * s, 0], RUB); } }
      if (i % 20 === 19) yield; }
    for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU + 0.05, e = a + 0.17; b.beam([sin(a) * (TIN - 0.7), cos(a) * (TIN - 0.7), 0], [sin(e) * (TIN - 0.7), cos(e) * (TIN - 0.7), 0], 3, 0.8, O(L.plain, c.map((v) => v * 1.2 + 0.05), { w: 255 })); }
    yield;
  }

  /* ======================= the places ======================= */
  LK.start(() => {
    const D = { x: SITE.x, y: SITE.y, z: SITE.z, rot: SITE.rot, cells: 260, load: 7200 }, F = (x, z) => { const c = cos(SITE.rot), n = sin(SITE.rot); return { mx: SITE.x + x * c + z * n, mz: SITE.z - x * n + z * c }; }, Lr = [];
    // 1: the main straight
    const S1 = LK.site(Object.assign({}, D, F(-20, 0), { id: "velarra", name: "Velarra Grand Prix", r: 1150, async build(S) {
      const st = RK.STANDS, z0 = END - LAP;
      await road(S, z0, 1200, [[-486, 486], [700, 1120], [-860, -560]].map(([a, e]) => [LAP + a, LAP + e])); lane(S); await LK.breathe();
      await stand(S, st.main, roof); await stand(S, st.turn); await stand(S, st.grid);
      // stands have a wall of their own in front, which the fence misses there
      const w = []; for (const o of [st.main, st.turn, st.grid]) w.push([o.s0, o.s1]); await LK.lodBig(S, function* (b) { for (const [a, e] of w) { along(b, a, e, seg(b, [12, 24, 60]), [[-45, -0.4], [-45, 4.6], [-46.3, 4.6], [-46.3, -1]], WH, { flip: true }); if (b.lod < 2) { along(b, a, e, seg(b, [12, 24]), [[-45.6, 4.6], [-45.6, 13], [-43, 15.6]], O(L.net, [1.1, 1.1, 1.15], { rep: [3.4, 3.4], open: true, skip: "" }), { flip: true }); for (const s of span(a, e, 36)) b.beam(at(s, -45.8, 4.6), at(s, -45.8, 13.2), 0.42, 0.42, STEEL); } yield; } }, { r: 900, cx: -45, cy: 6, cz: 60, dist: [420, 1700, 1e5] });
      await LK.lodBig(S, pits, { r: 360, cx: 88, cy: 24, cz: 10, dist: [420, 1700, 1e5] }); await LK.lodBig(S, arches, { r: 560, cx: -37, cy: 110, cz: 0, dist: [560, 2200, 1e5] }); await LK.lodBig(S, gantry, { r: 60, cx: -11, cy: 24, cz: 0, dist: [420, 1700, 1e5] });
      banners(S, [[z0, -870, 44.7, 0.9, 3.4], [z0, -870, -44.7, 0.9, 3.4], [-540, 540, -44.7, 0.9, 3.4], [540, 1190, 44.7, 0.9, 3.4], [700, 1190, -44.7, 0.9, 3.4], [-345, 345, 27.6, 0.5, 2.7]]);
      // solid: pits, tower, feet of the arches and masts of the stand
      S.solid(88, 0, 62, 664, 34); S.solid(92, 372, 26, 26, 112); for (const z of RK.ARCH) { S.solid(137, z, 14, 18, 60); S.solid(-211, z, 14, 18, 60); } S.solid(-50, 0, 6, 8, 52); S.solid(27.5, 0, 6, 8, 52); S.solid(-11, 0, 84, 8, 52, 0, 39); for (let z = -450; z < 500; z += 100) S.solid(-128, z, 136, 100, 172, 0, 146);
      for (const z of RK.ARCH) for (const [x, y, w] of [[-190, 88, 26], [116, 88, 26], [-160, 160, 34], [86, 160, 34], [-110, 212, 60], [36, 212, 60], [-37, 232, 90]]) S.solid(x, z, w, 12, y + 22, 0, y - 24);
      const l = []; for (const z of RK.ARCH) for (let k = 1; k < 8; k++) { const g = (PI * k) / 8, t = TEAMS[RK.ARCH.indexOf(z)].A; l.push([-37 - cos(g) * 178, 6 + sin(g) * 244, z, t[0] + 0.1, t[1] + 0.1, t[2] + 0.1, 3.4]); } for (let i = 0; i <= 12; i++) l.push([-222, 240, -486 + i * 81, 1, 0.06, 0.03, 3]); X.lights(S, l); X.lights(S, [[92, 157, 372, 1, 0.08, 0.04, 4]], { twinkle: true });
      LK.signs(S, [...[-1, 1].map((d) => ({ text: "VELARRA", x: -11, y: 45.5, z: d * 3.2, ry: d > 0 ? 0 : PI, w: 60, h: 8.6, bg: 0x0a0c12, fg: 0xffffff, border: false, glow: 1 })), { text: "VELARRA GRAND PRIX", x: 65.2, y: 34, z: RK.garage(5), ry: -PI / 2, w: 44, h: 8, bg: 0x0a0c12, fg: 0xffd21c, border: false, glow: 1 }, ...TEAMS.map((t, i) => ({ text: t.name, x: HW - 0.8, y: 13.4, z: RK.garage(i < 5 ? i : i + 1), ry: -PI / 2, w: 26, h: 2.9, bg: t.a, fg: t.b, border: false, glow: 1 }))]);
      if (RK.town) await RK.town(S);
      if (RK.live) await RK.live(S);
    } }));
    // 2: far bank: The Leap, the spiral, the Two Masts
    LK.site(Object.assign({}, D, F(...RK.far(330, 560)), { id: "velarra-bank", name: "Velarra Spiral", r: 1050, async build(S) {
      await road(S, 1200, RK.B2[1] + 60, []); banners(S, [[1210, RK.B1[0], 44.7, 0.9, 3.4], [1210, RK.B1[0], -44.7, 0.9, 3.4], [RK.B1[1], RK.HX0, 44.7, 0.9, 3.4], [RK.B1[1], RK.HX0, -44.7, 0.9, 3.4], [RK.HX0, RK.B2[0], 44.7, 0.9, 3.4]]);
      const m1 = at((RK.B1[0] + RK.B1[1]) / 2), m2 = at((RK.B2[0] + RK.B2[1]) / 2); await LK.lodBig(S, leap, { r: 240, cx: m1[0], cy: 40, cz: m1[2], dist: [480, 2000, 1e5] }); await LK.lodBig(S, masts, { r: 260, cx: m2[0], cy: 90, cz: m2[2], dist: [480, 2000, 1e5] }); await LK.lodBig(S, spiral, { r: 290, cx: C0[0], cy: 90, cz: C0[1], dist: [480, 2000, 1e5] });
      await LK.lodBig(S, dial, { r: 70, cx: 0, cy: 0, cz: 0, x: RK.DIAL.x, y: RK.DIAL.y, z: RK.DIAL.z, ry: RK.DIAL.ry, dist: [480, 2000, 1e5] });
      // people in the eye of the spiral, turned to the road round them, and along the back straight
      const HX = RK.HX0 + 150, len = TAU * RK.SPIRAL.r, side = Math.sign(RK.bend(HX + 300)) || 1; await stand(S, { s0: HX, s1: HX + len * 0.94, side, T: [{ d0: 53, y0: 9, d1: 92, y1: 29, n: 16, gl: 7 }], ref: GR, edge: [1, 0.5, 0.05], soft: true }); await stand(S, { s0: 2440, s1: 2820, side: -1, T: T2, ref: at(2630)[1], edge: [0.55, 0.2, 0.95] });
      for (let s = RK.B1[0]; s < RK.B1[1]; s += 50) { const p = at(s + 25), h = dir(s + 25); S.solid(p[0], p[2], 98, 52, p[1] + 5, Math.atan2(h[0], h[1]), p[1] - 8); } for (let s = RK.HX0 + 60; s < RK.B2[1]; s += 40) { const p = at(s + 20), h = dir(s + 20); S.solid(p[0], p[2], 98, 44, p[1] + 5, Math.atan2(h[0], h[1]), p[1] - 7); } S.solid(C0[0], C0[1], 40, 40, 175); S.solid(C0[0], C0[1], 130, 24, 298, RK.DIAL.ry, 172);
      const l = []; for (let k = 1; k < 20; k++) for (const d of [1, -1]) { const u = k / 20, s = mix(RK.B1[0] - 46, RK.B1[1] + 46, u), q = flat(s, d * mix(58, 34, sin(PI * u))); l.push([q[0], mix(at(RK.B1[0])[1], at(RK.B1[1])[1], u) - 24 + sin(PI * u) * 172, q[2], 1, 0.45, 0.12, 3]); } X.lights(S, l); X.lights(S, MAST.flatMap((s, i) => [1, -1].map((d) => { const h = dir(s), t = flat(s, d * 44), e = i ? 60 : -60; return [t[0] + h[0] * e, t[1] + 252 - i * 40, t[2] + h[1] * e, 1, 0.08, 0.04, 4]; })), { twinkle: true });
      if (RK.liveBank) await RK.liveBank(S);
    } }));
    // 3: back over the gorge, through the tyres and over the hill, with everything inside the lap
    LK.site(Object.assign({}, D, F(560, -140), { id: "velarra-park", name: "Velarra Park", r: 1000, async build(S) {
      await road(S, RK.B2[1] + 60, END, []); banners(S, [[RK.B2[1] + 60, RK.TY[0] - 70, 44.7, 0.9, 3.4], [RK.B2[1] + 60, RK.TY[0] - 70, -44.7, 0.9, 3.4], [RK.TY[2] + 70, END, 44.7, 0.9, 3.4], [RK.TY[2] + 70, END, -44.7, 0.9, 3.4]]);
      for (const [i, s] of RK.TY.entries()) { const p = at(s), h = dir(s), col = [[1, 0.78, 0.04], [1, 0.05, 0.03], [1.05, 1.05, 1.02]][i], ry = Math.atan2(h[0], h[1]); await LK.lodBig(S, function* (b) { b.tone = col; yield* tyre(b); }, { r: 125, cx: 0, cy: 0, cz: 0, x: p[0], y: p[1] + TCY, z: p[2], ry, dist: [480, 2000, 1e5] }); const side = (a, w, y0, y1) => { const c = cos(ry), n = sin(ry); S.solid(p[0] + a * c, p[2] - a * n, w, 62, p[1] + y1, ry, y0 == null ? undefined : p[1] + y0); }; side(86, 44); side(-86, 44); for (const [a, y] of [[62, 92], [-62, 92], [30, 126], [-30, 126]]) side(a, 40, y - 16, y + 18);
        const l = []; for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, r = TIN + 21, c = cos(ry), n = sin(ry); for (const z of [-35, 35]) l.push([p[0] + sin(a) * r * c + z * n, p[1] + TCY + cos(a) * r, p[2] - sin(a) * r * n + z * c, col[0], col[1], col[2], 3.4]); } X.lights(S, l); }
      await stand(S, { s0: RK.B2[1] + 90, s1: RK.B2[1] + 330, side: Math.sign(RK.bend(4960)) * -1 || 1, T: T2, ref: at(RK.B2[1] + 210)[1] - 2, edge: [0.1, 0.75, 0.3] });
      if (RK.city) await RK.city(S);
    } }));
    void S1; void Lr; void ppl; void P; void clamp;
    EK.mark({ id: "velarra", name: "Velarra Grand Prix", x: SITE.x, y: SITE.y, z: SITE.z }, "The racing city: a live race on an eight kilometre track, two bridges over the gorge and a tunnel of giant tyres", { icon: "flag", up: 330, r: 2200 });
  });
})(window.RJ);

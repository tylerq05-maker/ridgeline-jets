/* Jet City — single homes and small farms that fill the land between the towns (js/homes.js builds them, js/homes-data.js says where).
 * Each is laid out on a level piece of ground of 84 m, front towards +z, where its drive leaves for the nearest road; homes.js then makes
 * the whole place 1.6 times larger (HM.grown), so it is easy to see from a jet.
 * One of a kind houses are original designs made in code: a disc on a stem, a stack of turned boxes, a glass pyramid, a timber hull,
 * a star watcher's dome and a house carried by two towers with room for a jet below it. */
(function (RJ) {
  "use strict";
  const HM = RJ.homes, LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate; if (!HM || !HM.tools) return;
  const L = LK.L, X = LK.fx, { O, mix, hsh } = W, C = EK.C, PI = Math.PI, TAU = PI * 2, R90 = PI / 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, model = HM.model, kind = HM.kind;
  const { BLOOM, fence, box4, rect, ring, PAVE, GOLD, GREEN, SOIL } = HM.tools, seg = (b, a) => a[Math.min(2, b.lod)];
  const WH = [1.1, 1.08, 1.03], WOOD = [0.62, 0.42, 0.26], STONE = [0.66, 0.63, 0.57], GRAVEL = [0.96, 0.86, 0.7], TURF = [0.33, 0.43, 0.15];
  const GLASS = (h, w) => ({ l: L.curtain, c: [1, 0.88, 0.68], rep: [w || 4, h], lit: () => 255, w: 255 });

  /* ======================= six houses like no other ======================= */
  /** A disc on a stem: living rooms all round, a garden on the roof. */
  model("roundhouse", [40, 40, 17], (b) => {
    const n = seg(b, [40, 24, 14]), w = O(L.plain, WH), R = (r) => EK.round(0, 0, r * 2, r * 2, n, 2);
    b.lathe(0, 0, [[12, -6], [12, 0.4], [7.4, 0.5], [7, 5.6]], n, O(L.ashlar, [0.84, 0.8, 0.72])); b.deck(R(20.5), 6.2, 0.9, w); b.skirt(R(17.6), 6.2, 10.6, GLASS(4.4)); b.deck(R(21.6), 11.5, 0.9, Object.assign({}, w, { top: O(L.concrete, [0.8, 0.78, 0.74]) }));
    b.plate2(R(18.4), 11.62, O(L.plaster, TURF)); b.skirt(R(5.6), 11.5, 15, GLASS(3.5, 3)); b.deck(R(6.8), 15.6, 0.6, w);
    const k = b.lod > 1 ? 6 : 12; for (let i = 0; i < k; i++) { const a = (i / k) * TAU; b.beam([sin(a) * 9.6, -1, cos(a) * 9.6], [sin(a) * 18.6, 5.6, cos(a) * 18.6], 0.7, 0.7, w); }
    if (b.lod < 2) { const r = []; for (let i = 0; i <= 30; i++) r.push([sin((i / 30) * TAU) * 20, 6.2, cos((i / 30) * TAU) * 20]); b.rails(r, 1.1, { bars: 2 }); for (let i = 0; i < 11; i++) { const a = i * 0.571 + 0.3, q = 12 + (i % 3) * 2; b.lump(sin(a) * q, 11.5, cos(a) * q, 1.7, 1.3 + (i % 2) * 0.7, 1.7, O(L.gravel, [0.3, 0.44, 0.16])); } }
    for (let i = 0; i < (b.lod ? 6 : 18); i++) { const s = b.lod ? 3 : 1, a = 0.5 - i * 0.055 * s; b.box(sin(a) * 23.4, i * 0.34 * s - 0.2, cos(a) * 23.4, 4.6, 0.4 * s, 1.5 * s + 0.5, O(L.plain, WH)); }
  });
  /** Four long glass boxes, each turned a little further than the one below. */
  model("stacked", [31, 31, 30], (b) => {
    const w = O(L.plain, WH), t = O(L.timber, [0.66, 0.44, 0.27]); b.box(0, -6, 0, 24, 6.4, 24, O(L.concrete, [0.78, 0.76, 0.72], { skip: "b" }));
    for (let i = 0; i < 4; i++) { const y = 0.4 + i * 6.3; b.push(0, 0, 0, i * 0.52 + 0.1); b.box(0, y, 0, 30, 0.7, 17, w); b.box(0, y + 5.6, 0, 30, 0.7, 17, w); b.skirt(rect(0, 0, 27.4, 14.4), y + 0.7, y + 5.6, GLASS(4.9)); for (const s of [1, -1]) { b.box(s * 14.6, y + 0.7, 0, 0.6, 4.9, 17, t); if (b.lod < 2) b.rails([[-14, y + 0.7, s * 8.3], [14, y + 0.7, s * 8.3]], 1.05, { bars: 2 }); } if (!b.lod) for (let k = -3; k <= 3; k++) b.box(k * 4, y + 0.7, 7.5, 0.35, 4.9, 0.35, t); b.pop(); }
    b.push(0, 0, 0, 3 * 0.52 + 0.1); b.box(0, 26.2, 0, 27, 0.35, 14, O(L.plaster, TURF)); b.box(-8, 26.2, 0, 6, 3, 7, O(L.concrete, [0.88, 0.86, 0.82])); b.pop();
  });
  /** A pyramid of glass and light timber with a golden tip. */
  model("pyramid", [38, 38, 32], (b) => {
    const s0 = 18, h = 27, g = O(L.plain, [1.5, 0.84, 0.2]), f = O(L.timber, [0.86, 0.66, 0.44]), N = b.lod > 1 ? 3 : 6, at = (t) => s0 * (1 - t);
    b.box(0, -6, 0, 42, 6.6, 42, O(L.ashlar, [0.9, 0.84, 0.72], { skip: "b" })); for (let a = 0; a < 4; a++) { b.push(0, 0.6, 0, a * R90); const T = 0.86; for (let i = 0; i < N; i++) { const p = (i / N) * T, q = ((i + 1) / N) * T, u = at(p), v = at(q), y0 = p * h, y1 = q * h; b.q4([-u, y0, u], [u, y0, u], [v, y1, v], [-v, y1, v], [0, 0.55, 1], { l: L.curtain, c: [1, 0.9, 0.7], rep: [4, 4.6], w: 255 }); if (b.lod < 2) b.beam([-v, y1, v + 0.1], [v, y1, v + 0.1], 0.4, 0.4, f); }
      b.beam([-at(0) - 0.1, 0, at(0) + 0.1], [-at(T), T * h, at(T)], 0.9, 0.9, f); const u = at(T); b.tri([-u - 0.5, T * h, u + 0.5], [u + 0.5, T * h, u + 0.5], [0, h + 1.4, 0], g); if (b.lod < 2) for (const k of [-0.5, 0, 0.5]) b.beam([k * s0, 0, s0 + 0.1], [k * at(T), T * h, at(T) + 0.1], 0.3, 0.3, f); b.pop(); }
    b.box(0, 0.6, 18, 9, 5.6, 8, O(L.ashlar, [0.92, 0.86, 0.74])); b.quad([-3, 0.7, 22.05], [3, 0.7, 22.05], [3, 5.2, 22.05], [-3, 5.2, 22.05], { l: L.window, c: [1, 1, 1], w: 255, uv: [[0, 0], [3, 0], [3, 2], [0, 2]] }); if (b.lod < 2) b.steps(0, 0, 24.4, 9, 2.4, 0.6, O(L.ashlar, [0.92, 0.86, 0.74]));
  });
  /** A hall like a boat turned over: curved ribs, shingles and a tall glass bow. */
  model("ark", [21, 44, 21], (b) => {
    const nz = seg(b, [14, 8, 4]), np = seg(b, [10, 6, 3]), D = 21, wd = (z) => 9.6 * (1 - Math.pow(abs(z) / D, 3) * 0.34), ht = (z) => 18 + Math.pow(z / D, 2) * 2.4, prof = (t, z, g) => { const a = abs(t), k = wd(z) + (g || 0); return [Math.sign(t) * k * Math.pow(sin(a * R90), 0.62), (ht(z) + (g || 0)) * Math.pow(cos(a * R90), 0.86), z]; };
    b.box(0, -6, 0, 21, 6.3, 43, O(L.rubble, STONE, { skip: "b" })); const sh = O(L.slate, [0.62, 0.42, 0.28]), ti = O(L.timber, [0.8, 0.56, 0.34]);
    for (let i = 0; i < nz; i++) { const z0 = mix(-D, D, i / nz), z1 = mix(-D, D, (i + 1) / nz); for (let j = -np; j < np; j++) { const A = prof(j / np, z1), B = prof((j + 1) / np, z1), E = prof((j + 1) / np, z0), F = prof(j / np, z0), m = (j + 0.5) / np; b.q4(A, B, E, F, [m, 0.7 - abs(m) * 0.5, 0], sh); } }
    if (b.lod < 2) for (let i = 0; i <= nz; i += b.lod ? 2 : 1) { const z = mix(-D, D, i / nz); let p = prof(-1, z, 0.35); for (let j = -np + 1; j <= np; j++) { const q = prof(j / np, z, 0.35); b.beam(p, q, 0.55, 0.5, ti); p = q; } }
    for (const e of [1, -1]) for (let j = -np; j < np; j++) { const p = prof(j / np, e * D), q = prof((j + 1) / np, e * D), z = e * (D - 0.5), o = e > 0 ? { l: L.curtain, c: [1, 0.88, 0.68], rep: [3.4, 5], w: 255 } : O(L.timber, [0.7, 0.5, 0.32]); b.q4([p[0], 0.2, z], [q[0], 0.2, z], [q[0], q[1], z], [p[0], p[1], z], [0, 0, e], o); }
    b.box(0, -0.3, 24.6, 18, 0.7, 8, O(L.timber, WOOD)); if (b.lod < 2) for (const s of [1, -1]) for (const z of [-10, 0, 10]) { b.push(s * 8.2, 4.2, z, s * R90); b.box(0, 0, 0, 3.4, 3.4, 3, ti); b.quad([-1.3, 0.4, 1.56], [1.3, 0.4, 1.56], [1.3, 3, 1.56], [-1.3, 3, 1.56], { l: L.window, c: [1, 1, 1], w: 60 + (z + 10) * 5 + s * 9, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); b.pop(); }
  });
  /** A star watcher's tower: white dome with an open slit and a telescope looking out. */
  model("stardome", [19, 19, 27], (b) => {
    const n = seg(b, [32, 18, 10]), w = O(L.plain, WH), d = O(L.plate, [1.02, 1.04, 1.08]), P = []; b.lathe(0, 0, [[9.6, -6], [9, 0.4], [8.6, 13.4], [9.8, 13.8], [9.8, 14.6]], n, O(L.ashlar, [0.92, 0.88, 0.8])); for (let j = 0; j <= 8; j++) { const a = (j / 8) * R90 * 0.985; P.push([cos(a) * 9.1, 14.6 + sin(a) * 9.4]); } b.lathe(0, 0, P, n, d);
    const e = O(L.plain, [0.08, 0.09, 0.12]), at = (a, x, r) => [x, 14.6 + sin(a) * (9.4 + r), cos(a) * (9.1 + r)]; for (let i = 0; i < 7; i++) { const a = 0.16 + i * 0.2, c = a + 0.2; b.q4(at(a, -1.7, 0.16), at(a, 1.7, 0.16), at(c, 1.7, 0.16), at(c, -1.7, 0.16), [0, sin(a), cos(a)], e); if (b.lod < 2) for (const s of [1, -1]) b.beam(at(a, s * 1.9, 0.3), at(c, s * 1.9, 0.3), 0.5, 0.5, w); }
    b.beam([0, 18, 3], [0, 25.6, 12.4], 2, 2, w); b.beam([0, 25, 11.7], [0, 26, 12.9], 2.5, 2.5, O(L.plain, [0.2, 0.22, 0.26])); for (let k = 0; k < (b.lod ? 4 : 8); k++) { const s = b.lod ? 4 : 8, a = (k / s) * TAU + 0.39; for (const y of [2, 8]) { b.push(sin(a) * 8.98, y, cos(a) * 8.98, a); b.quad([-0.9, 0, 0.14], [0.9, 0, 0.14], [0.9, 3, 0.14], [-0.9, 3, 0.14], { l: L.window, c: [1, 1, 1], w: 30 + k * 23 + y, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); b.pop(); } }
    if (b.lod < 2) { const r = []; for (let i = 0; i <= 20; i++) r.push([sin((i / 20) * TAU) * 9.6, 14.6, cos((i / 20) * TAU) * 9.6]); b.rails(r, 1.1, { bars: 2 }); }
  });
  /** Two round towers with a long glass house between them, 25 m up: fly through below it. */
  model("skygate", null, (b) => {
    const n = seg(b, [28, 16, 10]), w = O(L.plain, WH), wd = O(L.timber, [0.7, 0.47, 0.29]); for (const s of [1, -1]) { b.lathe(s * 36, 0, [[8.4, -8], [7.4, 0], [6.6, 24]], n, O(L.concrete, [0.86, 0.84, 0.8])); const R = (r) => EK.round(s * 36, 0, r * 2, r * 2, n, 2); for (const y of [24, 29.4, 34.8]) { b.deck(R(9.4), y + 0.7, 0.7, w); b.skirt(R(8.2), y + 0.7, y + 5.4, GLASS(4.7)); } b.deck(R(9.8), 41, 0.8, w); b.lathe(s * 36, 0, [[5, 41], [3, 44], [0.2, 45.4]], n, O(L.plate, [0.5, 0.62, 0.66])); b.box(s * 36, 0, 7, 4, 4.6, 2, wd); }
    b.box(0, 25, 0, 60, 1.4, 15, w); b.skirt(rect(0, 0, 58, 12), 26.4, 31.2, GLASS(4.8)); b.box(0, 31.2, 0, 60, 0.9, 15, w); b.box(0, 32.1, 0, 58, 0.25, 13, O(L.plaster, TURF)); if (b.lod < 2) { for (const s of [1, -1]) b.rails([[-29, 32.1, s * 7.2], [29, 32.1, s * 7.2]], 1.1, { bars: 2 }); for (const s of [1, -1]) for (let i = -3; i <= 3; i++) b.lump(i * 8, 32.2, s * 4.6, 1.6, 1.4, 1.6, O(L.gravel, [0.3, 0.44, 0.16])); for (let i = -5; i <= 5; i++) b.box(i * 5.2, 24.7, 0, 0.5, 0.5, 15.2, wd); }
    for (const s of [1, -1]) b.beam([s * 30.4, 13, 0], [s * 18, 25, 0], 2, 6, w);
  });
  for (const id of ["roundhouse", "stacked", "pyramid", "ark", "stardome", "skygate"]) HM.models[id].dist = [230, 700, 1e5];

  /* ======================= what they all share ======================= */
  const small = (id, o, fn) => kind(id, Object.assign({ open: 92 }, o), fn);
  /** The drive: from the house out to the nearest road (p.lane metres past the level ground); with no road near, a short one to a parking circle. */
  const drive = (H, z0, o) => { const c = H.dry ? [1.16, 0.96, 0.7] : GRAVEL, q = Object.assign({ l: L.gravel, c, lines: false, up: 0.34 }, o); if (!H.p.lane) { const z = Math.min(64, z0 + 30); H.street([[0, z0], [0, z]], 5, q); H.floor(ring(0, z, 12, 24), { l: q.l, c: q.c, up: 0.3 }); H.keep(0, z, 13); H.parking = [0, z, 14]; return; } const e = 84 + H.p.lane / HM.grown; H.street([[0, z0], [0, 84], [0, e]].filter((p, i, a) => !i || p[1] > a[i - 1][1] + 1), 5, q); };
  /** A mown lawn: the ground itself, so it runs into the meadow without an edge. */
  const lawn = (H, r) => { H.ops.push({ op: "mown", x0: 0, z0: 0, x1: 0, z1: 0, r: (r || 62) - 14, fall: 20, lush: true }); };
  const yard = (H, x, z, w, d, l) => H.floor(EK.round(x, z, w, d, 20, 4), { l: l || L.gravel, c: H.dry ? [1.12, 0.92, 0.68] : GRAVEL, up: 0.26 });
  const trees = (H, n, kinds, h0, h1, r0) => { for (let i = 0; i < n; i++) { const a = (i / n) * TAU + H.r() * 0.3, r = mix(r0 || 62, 78, H.r()), x = sin(a) * r, z = cos(a) * r; if (abs(x) > 9 || z < 0) if (H.free(x, z, 3)) H.tree(x, z, kinds[i % kinds.length], mix(h0, h1, H.r())); } };
  const beds = (H, l) => { for (const [x, z, h, c] of l) H.plant("bloom", x, z, h || 7, 0.9, c || H.pick([BLOOM([0.95, 0.6, 0.66]), BLOOM([0.94, 0.9, 0.84]), BLOOM([0.8, 0.62, 0.92])])); };
  /** A small formal garden: four beds of flowers with low hedges, a diamond in each, a clipped tree in the middle. */
  const BED = [[0.86, 0.24, 0.3], [0.95, 0.78, 0.24], [0.6, 0.4, 0.8], [0.95, 0.94, 0.9], [0.92, 0.5, 0.66]];
  const knot = (H, x, z, w, d) => H.draw((b, l, y) => { const k = H.no + Math.round(x + 40), P = (u, v, h) => [x + u, y(x + u, z + v) + h, z + v], a = w / 4 - 0.5, c = d / 4 - 0.5; b.q4(P(-w / 2, d / 2, 0.22), P(w / 2, d / 2, 0.22), P(w / 2, -d / 2, 0.22), P(-w / 2, -d / 2, 0.22), [0, 1, 0], O(L.gravel, [1.02, 0.92, 0.76]));
    for (const s of [1, -1]) for (const t of [1, -1]) { const u = (s * w) / 4, v = (t * d) / 4, f = O(L.gravel, BED[(k + (s * t > 0 ? 0 : 1)) % 5], { rep: [2, 2] }), g = O(L.gravel, BED[(k + 2) % 5], { rep: [2, 2] }), e = a - 1.2, r = c - 1.2; b.q4(P(u - e, v + r, 0.6), P(u + e, v + r, 0.6), P(u + e, v - r, 0.6), P(u - e, v - r, 0.6), [0, 1, 0], f); b.q4(P(u - e * 0.7, v, 0.78), P(u, v + r * 0.7, 0.78), P(u + e * 0.7, v, 0.78), P(u, v - r * 0.7, 0.78), [0, 1, 0], g);
      if (l < 2) b.hedge([[x + u - e, z + v + r], [x + u + e, z + v + r], [x + u + e, z + v - r], [x + u - e, z + v - r]], 0.9, 1.1, y, { c: [0.25, 0.41, 0.15], closed: true }); }
    if (l < 2) b.topiary(x, y(x, z) + 0.2, z, 5.4, "cone"); });
  const loungers = (H, x, z, n, s) => H.draw((b, l, y) => { if (l) return; for (let i = 0; i < n; i++) { const u = x + (i - (n - 1) / 2) * 3.4; b.box(u, y(u, z) + 0.7, z, 1.1, 0.24, 2.6, O(L.fabric, i % 2 ? [1.04, 1.02, 0.98] : s || [0.24, 0.6, 0.74])); if (i % 2 === 0) b.parasol(u + 1.7, y(u, z) + 0.4, z, i, {}); } });
  const CARS = ["sport", "suv", "sedan", "pickup"], car = (H, x, z, ry, k) => [CARS[(H.no + (k || 0)) % 4], x, z, ry || 0];

  /* ======================= green country ======================= */
  small("s-farm", { title: "FARM" }, (H) => {
    const v = H.no % 3, s = v % 2 ? 1 : -1; drive(H, 6); yard(H, 0, 2, 46, 44); H.put(v === 1 ? "cottage" : "farmhouse", -26 * s, -6, s * R90, { r: 17, c: HM.tone(H.no) }); H.put(v === 2 ? "barn" : "barnS", 27 * s, 0, 0, { r: 18, c: H.pick([[1, 1, 1], [0.74, 1.3, 1.1], [1.3, 1.1, 0.9]]), s: v === 2 ? 0.8 : 1.25 }); H.put("silo", 30 * s, -32, 0, { r: 8, s: 0.8 }); if (v) H.put("silo", 19 * s, -35, 0, { r: 7, s: 0.66 });
    H.field(-20 * s, -56, 3, 1, 0.05, H.pick(["wheat", "corn", "rows"]), GOLD); H.field(54 * s, 20, 1, 3, 0, "rows", GREEN); const p = box4(-46 * s, 40, 40, 34); fence(H, p); H.keep(-46 * s, 40, 24); for (let i = 0; i < 5; i++) H.put("bale", (10 + i * 3.4) * s, 24 + (i % 2) * 3, i, { r: 2, free: true }); trees(H, 9, [3, 3, 4], 13, 21);
    H.light(-10 * s, 5, 0, null, 4); H.live({ crowds: [[0, 0, [22, 22], 5, "farmer", 0.6]], graze: [[H.pick(["cow", "sheep", "horse"]), -46 * s, 40, 15, 6]], park: [["tractor", 8 * s, 12, 0.7], ["pickup", -8 * s, 14, 0]], smoke: [[-26 * s, -6, 15]], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-cottages", { title: "HAMLET" }, (H) => {
    const n = 5; drive(H, -4); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.63, x = sin(a) * 40, z = cos(a) * 40, ry = a + PI; H.put(["cottage", "farmhouse", "cottage", "cottage", "aframe"][(i + H.no) % 5], x, z, ry, { r: 15, c: HM.tone(H.no * 3 + i) }); H.light(sin(a) * 28, 4, cos(a) * 28, null, 2.6); beds(H, [[sin(a + 0.42) * 46, cos(a + 0.42) * 46]]); }
    H.floor(ring(0, 0, 20, 26), { l: L.paving, c: PAVE, up: 0.36 }); H.put("fountain", 0, 0, 0, { r: 6, y: 0.3 }); trees(H, 8, [3, 4], 13, 20, 66); H.live({ crowds: [[0, 0, 15, 12, ["city", "tourist"], 0.5]], park: [car(H, 11, 24, 0.2), car(H, -12, 22, -0.3, 1)], smoke: [[sin(0.63) * 40, cos(0.63) * 40, 13]], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-modern", { title: "POOL VILLA" }, (H) => {
    lawn(H, 72); drive(H, 24); const v = H.no % 2, s = H.no % 4 < 2 ? 1 : -1; H.put(v ? "modern" : "modernB", 0, v ? -6 : 0, PI, { r: 30, c: null }); yard(H, 0, 34, 40, 18, L.paving); H.pool(v ? rect(0, -48, 40, 12) : EK.round(0, -50, 44, 18, 28, 2.4), { c: [0.1, 0.58, 0.7] }); H.keep(0, -48, 22); H.floor(EK.round(0, -48, 58, 28, 28, 5), { l: L.paving, c: [1.04, 1, 0.94], up: 0.28 }); loungers(H, 0, -64, 8);
    H.draw((b, l, y) => { if (l < 2) b.hedge([[-9, 66], [-60, 38], [-68, -20], [-46, -62]].map(([x, z]) => [x * s, z]), 1.6, 2.6, y, { c: [0.24, 0.4, 0.15] }); }); for (let i = 0; i < 6; i++) H.plant("cypress", (50 - i * 1.5) * s, 30 - i * 14, 13, 0.9, [0.44, 0.66, 0.34]); beds(H, [[-40 * s, 34], [-54 * s, 4], [38 * s, 44]]); trees(H, 6, [3, 4], 13, 19, 70);
    H.light(-14, 5, -30, null, 6); H.light(14, 5, -30, null, 6); H.live({ crowds: [[0, -60, [40, 8], 14, ["swimmer"], 0.3], [0, 36, 8, 3, ["formal", "city"], 0.2]], park: [car(H, 12, 34, R90), car(H, -12, 36, R90, 1), ["sport", 4, 32, 1.2, 0xe8b020]], sound: [["murmur", 0, -56, 80, 0.35]] });
  });
  small("s-round", { title: "DISC HOUSE" }, (H) => {
    lawn(H, 66); drive(H, 27); H.put("roundhouse", 0, 0, 0, { r: 25 }); H.pool(EK.round(-44, -14, 20, 34, 26, 2), { c: [0.1, 0.56, 0.68] }); H.keep(-44, -14, 20); loungers(H, -44, 10, 4, [0.9, 0.5, 0.3]); H.draw((b, l, y) => { for (let k = 0; k < 3; k++) { if (l > 1 && k) return; const r = 34 + k * 8, P = []; for (let i = 0; i <= 16; i++) { const a = 0.6 + (i / 16) * 1.9; P.push([sin(a) * r, cos(a) * r]); } if (l < 2) b.hedge(P, 1.8, 1.4, y, { c: k === 1 ? [0.52, 0.3, 0.44] : [0.26, 0.42, 0.15] }); } }); H.keep(44, -8, 22); beds(H, [[-24, 44], [24, 46], [-30, -46]]); trees(H, 10, [3, 1, 4], 13, 20);
    H.light(0, 5, 24, null, 5); H.live({ crowds: [[-44, 8, 8, 7, ["swimmer"], 0.3], [14, 32, 7, 4, ["city", "formal"], 0.4]], park: [car(H, 9, 42, 0), car(H, 13.5, 43, 0, 1)], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-stacked", { title: "TURNED HOUSE" }, (H) => {
    lawn(H, 64); drive(H, 22); H.floor(EK.round(0, 0, 50, 50, 28, 4), { l: L.paving, c: PAVE, up: 0.24 }); H.put("stacked", 0, 0, H.r() * 3, { r: 22 }); H.pool(rect(38, -8, 12, 38), { c: [0.08, 0.52, 0.66] }); H.keep(38, -8, 20); H.draw((b, l, y) => { if (l > 1) return; for (let i = 0; i < 7; i++) { const x = -38 + (i % 2) * 6, z = -34 + i * 11; b.topiary(x, y(x, z), z, 4.6 + (i % 3), i % 2 ? "ball" : "cone"); } }); H.keep(-36, 0, 20); trees(H, 10, [4, 3, 4], 13, 19); H.light(0, 6, 20, null, 6);
    H.live({ crowds: [[38, 14, 7, 6, ["swimmer"], 0.3], [-20, 22, 7, 4, "city", 0.4]], park: [car(H, 9, 34, 0), car(H, -9, 36, 0, 2)], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-gate", { title: "SKY GATE", open: 92 }, (H) => {
    lawn(H, 70); drive(H, 24); const y = H.y(0, 0); H.items.push({ id: "skygate", x: 0, z: 0, y, ry: 0, s: 1 }); (H.solids = H.solids || []).push([36, 0, 15, 15, y + 41, 0], [-36, 0, 15, 15, y + 41, 0], [0, 0, 60, 15, y + 33, 0, y + 24.4]); H.used.push([0, 0, 24], [36, 0, 12], [-36, 0, 12], [0, -50, 26], [0, 50, 20]);
    H.pool(EK.round(0, -44, 56, 14, 30, 2.6), { c: [0.08, 0.5, 0.66], glow: 1.2 }); H.floor(EK.round(0, -44, 68, 26, 30, 3.4), { l: L.paving, c: PAVE, up: 0.26 }); for (const s of [1, -1]) for (let i = 0; i < 5; i++) H.plant("cypress", s * 12, 30 + i * 10, 11, 0.9, [0.44, 0.66, 0.34]); trees(H, 8, [3, 4], 11, 15, 72); for (const s of [1, -1]) H.light(s * 30, 22, 0, [1, 0.8, 0.5], 9);
    H.live({ crowds: [[0, -58, [44, 6], 9, ["swimmer"], 0.3], [18, 26, 7, 5, ["formal", "city"], 0.4]], park: [car(H, -18, 28, R90), car(H, -26, 28, R90, 1)], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-manor", { title: "COUNTRY SEAT" }, (H) => {
    lawn(H, 78); drive(H, 30); H.floor(ring(0, 24, 17, 26), { l: L.gravel, c: GRAVEL, up: 0.3 }); const v = H.no % 2; H.put(v ? "chateau" : "manor", 0, -18, 0, { r: 36, s: v ? 0.92 : 1 }); H.put("fountain", 0, 24, 0, { r: 6, y: 0.3 });
    knot(H, 34, 28, 30, 30); knot(H, -34, 28, 30, 30); knot(H, -16, -56, 28, 26); knot(H, 16, -56, 28, 26); H.used.push([34, 28, 18], [-34, 28, 18], [0, -56, 30]); for (const s of [1, -1]) for (let i = 0; i < 6; i++) H.tree(s * 9, 48 + i * 12, 3, 15); trees(H, 8, [3], 16, 22, 74); H.light(-12, 6, 4, null, 6); H.light(12, 6, 4, null, 6);
    H.live({ crowds: [[0, 24, 15, 9, ["formal", "tourist"], 0.4], [0, -46, [50, 8], 6, ["formal"], 0.6]], park: [["sedan", 13, 30, 0.6, 0x15161a], ["sport", -13, 30, -0.6, 0x9a1f22]], sound: [["birds", 0, 0, 220, 0.35]] }); H.life(async (S, h) => { X.fountain(S, 0, h.y(0, 24 * h.K) + 3.2, 24 * h.K, { h: 9, jets: 8, r: 1.6 }); });
  });
  small("s-mill", { title: "WINDMILL" }, (H) => {
    drive(H, 22); H.put("mill", 0, 0, 0, { r: 12 }); H.spin("sails", 0, 7.4, 24, 0, 0.6); H.put("cottage", -34, 12, 0.6, { r: 15, c: HM.tone(H.no) }); yard(H, 0, 14, 26, 22); const T = [[0.92, 0.2, 0.2], [0.98, 0.8, 0.2], [0.9, 0.45, 0.66], [0.62, 0.36, 0.76], [1, 0.98, 0.94]]; H.field(6, -48, 5, 2, 0, "flower", T.map((c, i) => T[(i + H.no) % 5])); H.field(50, 6, 1, 4, 0, "flower", [T[(H.no + 1) % 5], T[(H.no + 3) % 5]]); trees(H, 7, [3, 4], 11, 15, 70);
    H.live({ crowds: [[4, 20, 9, 7, ["tourist", "farmer"], 0.4]], park: [car(H, 9, 30, 0, 3)], smoke: [[-34, 12, 13]], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-chapel", { title: "CHAPEL" }, (H) => {
    lawn(H, 60); drive(H, 32, { l: L.paving, c: PAVE }); H.put("church", 0, -8, 0, { r: 25, s: 1 }); H.draw((b, l, y) => { if (l > 1) return; const P = ring(0, -4, 48, 26).filter(([x, z]) => abs(x) > 7 || z < 0); let run = []; const wall = (q) => { for (let i = 0; i < q.length - 1; i++) { const [a, e] = [q[i], q[i + 1]]; if (Math.hypot(e[0] - a[0], e[1] - a[1]) < 14) b.beam([a[0], y(...a) + 0.4, a[1]], [e[0], y(...e) + 0.4, e[1]], 0.9, 2, O(L.rubble, STONE)); } }; for (const p of P) run.push(p); wall(run); }); for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU + 0.22; H.plant("cypress", sin(a) * 43, -4 + cos(a) * 43, 12 + (i % 3) * 2, 0.9, [0.4, 0.6, 0.3]); } trees(H, 6, [3], 16, 21, 66);
    H.light(-8, 3, 16, null, 4); H.light(8, 3, 16, null, 4); H.live({ crowds: [[0, 26, [14, 14], H.no % 2 ? 22 : 7, ["formal", "tourist"], 0.25]], park: [car(H, 10, 48, 0), car(H, -10, 50, 0, 1), ["sedan", 10, 56, 0, 0xf2f0ea]], sound: [["birds", 0, 0, 200, 0.35]] });
  });
  small("s-stones", { title: "STANDING STONES", open: 80 }, (H) => {
    lawn(H, 58); drive(H, 46, { w: 3 }); const st = (b, x, z, w, h, d, ry, y, k) => { const o = O(L.rock, [0.7 + (k % 3) * 0.05, 0.7 + (k % 3) * 0.04, 0.66]); b.push(x, y(x, z) - 1, z, ry); if (b.lod > 1) b.box(0, 0, 0, w, h + 1, d, o); else b.lathe(0, 0, [[w * 0.6, 0], [w * 0.62, h * 0.4], [w * 0.52, h * 0.85], [w * 0.3, h + 1]], 5 + (k % 2), o); b.pop(); };
    H.draw((b, l, y) => { const n = 13; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; if (abs(a) < 0.1) continue; st(b, sin(a) * 34, cos(a) * 34, 4.4, 11 + hsh(i, H.no) * 5, 3, a, y, i); } for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.6, x = sin(a) * 16, z = cos(a) * 16, Y = y(x, z); b.push(x, Y, z, a); for (const s of [1, -1]) b.box(s * 3.6, -1, 0, 2.6, 14, 2.6, O(L.rock, [0.72, 0.71, 0.67])); b.box(0, 13, 0, 11, 2.4, 3.2, O(L.rock, [0.76, 0.74, 0.7])); b.pop(); } b.box(0, y(0, 0), 0, 6, 1.6, 3.4, O(L.rock, [0.6, 0.6, 0.58])); });
    H.used.push([0, 0, 42]); trees(H, 6, [3, 5, 3], 13, 19, 68); for (let i = 0; i < 6; i++) H.light(sin(i * 1.05) * 26, 1.4, cos(i * 1.05) * 26, [0.5, 0.8, 1], 3); H.live({ crowds: [[0, 26, 10, 9, ["tourist", "hiker"], 0.6]], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-circles", { title: "FIELD PATTERN", open: 92 }, (H) => {
    const no = H.no, wheat = [0.94, 0.76, 0.38], flat = [0.62, 0.45, 0.19], n = 5 + (no % 4); H.floor(ring(0, 0, 81, 40), { l: L.gravel, c: wheat, up: 0.3, rep: [7, 7] }); H.used.push([0, 0, 84]); H.ops.push({ op: "mown", x0: 0, z0: 0, x1: 0, z1: 0, r: 83, fall: 6 });
    H.draw((b, l, y) => { const disc = (x, z, r, c, k) => { const m = l > 1 ? 12 : 26, o = O(L.gravel, c, { rep: [5, 5] }); let p = null; for (let i = 0; i <= m; i++) { const a = (i / m) * TAU, q = [x + sin(a) * r, 0, z + cos(a) * r]; q[1] = y(q[0], q[2]) + k; if (p) b.tri(p, q, [x, y(x, z) + k, z], o); p = q; } }; disc(0, 0, 26, flat, 0.5); disc(0, 0, 18, wheat, 0.62); disc(0, 0, 9, flat, 0.74); for (let i = 0; i < n; i++) { const a = (i / n) * TAU; for (let k = 0; k < 4; k++) { const t = a + k * 0.27, r = 38 + k * 9.5, q = 8.4 - k * 1.8; disc(sin(t) * r, cos(t) * r, q, flat, 0.5); if (k < 2) disc(sin(t) * r, cos(t) * r, q * 0.55, wheat, 0.62); } } }); H.live({ crowds: [[0, 0, 7, 6, ["tourist", "farmer"], 0.4]], park: [["pickup", 0, 70, 0.4]] });
  });
  small("s-garden", { title: "NURSERY" }, (H) => {
    drive(H, 0); yard(H, 0, 8, 30, 50); for (const s of [1, -1]) H.put("glasshouse", s * 42, -14, R90, { r: 20, s: 0.86, free: false }); H.put("cottage", 0, -34, 0, { r: 15, c: HM.tone(H.no) }); H.field(-42, 44, 2, 1, 0, "flower", [[0.92, 0.3, 0.36]]); H.field(42, 44, 2, 1, 0, "rows", GREEN); H.field(0, -62, 4, 1, 0, "flower", [[0.98, 0.82, 0.24], [0.76, 0.46, 0.84]]); trees(H, 6, [3, 4], 11, 16, 72); H.light(-42, 4, -14, [1, 0.72, 0.9], 7); H.light(42, 4, -14, [1, 0.72, 0.9], 7);
    H.live({ crowds: [[0, 10, [18, 30], 10, ["farmer", "city"], 0.6]], park: [["van", 8, 28, 0], ["pickup", -8, 30, 0]], smoke: [[0, -34, 13]] });
  });
  small("s-vine", { title: "VINEYARD" }, (H) => {
    drive(H, 14); H.put("villa", 0, -4, 0, { r: 28, s: 0.92 }); yard(H, 0, 26, 40, 20); HM.tools.vines(H, -46, -30, 2, 4, 0); HM.tools.vines(H, 46, -30, 2, 4, 0); HM.tools.vines(H, 0, -56, 2, 2, 0); H.pool(rect(-34, 28, 12, 22), {}); H.keep(-34, 28, 13); for (const s of [1, -1]) for (let i = 0; i < 5; i++) H.plant("cypress", s * 7, 40 + i * 10, 12, 0.9, [0.46, 0.66, 0.34]); trees(H, 5, [3], 12, 17, 74); H.light(0, 5, 20, null, 7);
    H.live({ crowds: [[0, 26, [24, 10], 9, ["tourist", "farmer"], 0.4]], park: [["tractor", 18, 28, 0.5], car(H, -14, 32, R90)], sound: [["birds", 0, 0, 200, 0.3]] });
  });
  small("s-star", { title: "STAR WATCH" }, (H) => {
    lawn(H, 60); drive(H, 14); H.put("stardome", 0, -10, H.r() * 1.4 - 0.7, { r: 13 }); H.put("lakehouse", -30, 8, 0.7, { r: 15 }); H.put("stardome", 30, -4, H.r() * 2, { r: 9, s: 0.6 }); yard(H, 0, 10, 26, 22); trees(H, 12, [1, 0, 3], 12, 18, 60); H.light(0, 3, 8, [1, 0.5, 0.35], 4);
    H.live({ crowds: [[2, 14, 8, 6, ["hiker", "city"], 0.4]], park: [car(H, 9, 34, 0, 1)], sound: [["crickets", 0, 0, 200, 0.25]] });
  });
  small("s-cabin", { title: "FOREST CABIN" }, (H) => {
    const v = H.no % 3; drive(H, 22); yard(H, 0, 16, 34, 24); H.put(["cabin", "aframe", "lodge"][v], 0, -8, 0, { r: v === 2 ? 28 : 16, s: v === 2 ? 0.95 : 1.4 }); H.put(["aframe", "cabin", "cabin"][v], 38, 4, -0.7, { r: 14, s: 1.1 }); H.put("yard", -26, 22, 0.4, { r: 9, s: 1.4 }); trees(H, 22, [0, 1, 3, 2], 16, 27, 48); H.light(0, 4, 8, null, 5); H.live({ crowds: [[-20, 20, 8, 6, ["hiker"], 0.3]], park: [car(H, 11, 26, 0.4, 3)], smoke: [[0, -8, 14]], sound: [["birds", 0, 0, 220, 0.35]] });
  });
  small("s-ark", { title: "HULL HOUSE" }, (H) => {
    lawn(H, 52); drive(H, 32); H.put("ark", 0, -4, 0, { r: 26 }); H.pool(EK.round(32, -6, 22, 40, 26, 2), { c: [0.08, 0.4, 0.44], rim: [0.62, 0.58, 0.5], glow: 0.7 }); H.keep(32, -6, 21); H.put("gazebo", -32, 8, 0, { r: 8 }); trees(H, 18, [3, 0, 4, 1], 15, 25, 52); H.light(0, 6, 24, null, 6); H.live({ crowds: [[0, 30, 8, 6, ["hiker", "city"], 0.4]], park: [car(H, -10, 40, 0.3)], sound: [["birds", 0, 0, 220, 0.35]] });
  });
  /* ======================= dry country ======================= */
  const palms = (H, n) => { for (let i = 0; i < n; i++) { const a = H.r() * TAU, r = mix(26, 72, H.r()), x = sin(a) * r, z = cos(a) * r; if (H.free(x, z, 3)) H.plant(i % 4 ? "palm" : "cypress", x, z, 11 + H.r() * 6, 0.9, [0.6, 0.76, 0.34]); } };
  small("s-adobe", { title: "ADOBE HOUSE", dry: true }, (H) => {
    drive(H, 8); yard(H, 0, 4, 54, 50); const s = H.no % 2 ? 1 : -1; H.put("adobe1", -26 * s, -8, s * R90, { r: 13, s: 1.3, c: HM.tone(H.no) }); H.put("adobe2", 24 * s, -14, -s * R90, { r: 12, s: 1.25 }); H.put("adobe1", 0, -34, 0, { r: 13, s: 1.2 }); H.put("windpump", 34 * s, 22, 0, { r: 4 }); H.spin("vane", 34 * s, 23.2, 15, 0, 1.8); H.pool(EK.round(0, -4, 12, 16, 18, 2), { c: [0.1, 0.5, 0.52] }); H.keep(0, -4, 10); palms(H, 14); H.light(0, 4, 8, null, 5);
    H.live({ crowds: [[6, 10, [24, 12], 8, ["farmer", "tourist"], 0.5]], park: [["pickup", 10 * s, 26, 0.3], ["jeep", -10 * s, 28, 0]], sound: [["crickets", 0, 0, 200, 0.2]] });
  });
  small("s-desert", { title: "DESERT VILLA", dry: true }, (H) => {
    drive(H, 24); const v = H.no % 3; H.floor(EK.round(0, -6, 92, 88, 30, 4), { l: L.paving, c: [1.06, 0.94, 0.76], up: 0.2 }); if (v === 0) H.put("modern", 0, 0, PI, { r: 30, c: [1.04, 0.94, 0.8] }); else if (v === 1) H.put("villa", 0, 0, 0, { r: 28 }); else H.put("roundhouse", 0, 0, 0, { r: 25, c: [1, 0.95, 0.88] }); H.pool(EK.round(0, -42, 46, 18, 28, 2.6), { c: [0.06, 0.56, 0.68] }); H.keep(0, -42, 24); loungers(H, 0, -56, 8, [0.95, 0.55, 0.28]); palms(H, 22); H.light(-12, 5, -28, null, 6); H.light(12, 5, -28, null, 6);
    H.live({ crowds: [[0, -54, [36, 5], 11, ["swimmer"], 0.3]], park: [["sport", 11, 34, 0.3, 0xe05a1c], car(H, -12, 36, 0, 1)], sound: [["murmur", 0, -50, 70, 0.3]] });
  });
  small("s-pyramid", { title: "GLASS PYRAMID" }, (H) => {
    if (!H.dry) lawn(H, 66); drive(H, 32, { l: L.paving, c: PAVE }); H.floor(ring(0, 0, 40, 32), { l: L.paving, c: PAVE, up: 0.2 }); H.put("pyramid", 0, 0, 0, { r: 28 }); for (const s of [1, -1]) { H.pool(rect(s * 34, 0, 9, 46), { c: [0.06, 0.46, 0.62], glow: 1.3 }); H.keep(s * 34, 0, 22); } for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + 0.2; if (abs(sin(a)) > 0.18 || cos(a) < 0) H.plant(H.dry ? "palm" : "cypress", sin(a) * 52, cos(a) * 52, 12, 0.9, H.dry ? [0.6, 0.76, 0.34] : [0.42, 0.62, 0.32]); } if (!H.dry) trees(H, 7, [3], 13, 18, 70); H.light(0, 3, 25, null, 6);
    H.live({ crowds: [[0, 32, [20, 10], 10, ["tourist", "formal"], 0.4]], park: [car(H, 10, 50, 0), car(H, -10, 52, 0, 1)] });
  });
  small("s-ranch", { title: "CATTLE RANCH", dry: true }, (H) => {
    drive(H, 6); yard(H, 0, 4, 44, 44); H.put("farmhouse", -28, -4, R90, { r: 17, c: [1.02, 0.86, 0.68] }); H.put("stable", 20, -36, 0, { r: 30, s: 0.86, c: [1, 0.8, 0.62] }); H.put("windpump", 14, 14, 0, { r: 4 }); H.spin("vane", 14, 15.2, 15, 0, 2.1); H.put("tank", 30, 2, 0, { r: 7, s: 0.6 }); const p = box4(48, 36, 44, 40); fence(H, p, [0.86, 0.6, 0.4]); H.keep(48, 36, 28); const q = box4(-46, 44, 40, 34); fence(H, q, [0.86, 0.6, 0.4]); H.keep(-46, 44, 25); palms(H, 8); H.light(-12, 5, 0, null, 4);
    H.live({ crowds: [[0, 6, [20, 20], 6, "farmer", 0.6]], graze: [["cow", 48, 36, 17, 7], ["horse", -46, 44, 15, 5]], park: [["pickup", 8, 22, 0.4], ["trailer", 8, 30, 0.4]] });
  });
  small("s-camp", { title: "DESERT CAMP", dry: true }, (H) => {
    drive(H, 34); H.put("bigtent", 0, -16, 0, { r: 19, free: false }); for (let i = 0; i < 10; i++) { const a = 0.55 + (i / 9) * (TAU - 1.1), x = sin(a) * 46, z = cos(a) * 46; H.put("desertent", x, z, a + PI, { r: 9, s: 1.3 }); } H.floor(ring(0, 14, 15, 22), { l: L.fabric, c: [0.7, 0.24, 0.18], up: 0.16 }); palms(H, 12); for (let i = 0; i < 8; i++) H.light(sin(i * 0.785) * 30, 2.4, 6 + cos(i * 0.785) * 28, [1, 0.66, 0.34], 3);
    H.live({ crowds: [[0, 14, 13, 14, ["tourist", "farmer"], 0.3]], graze: [["horse", 52, 52, 12, 5]], park: [["jeep", 10, 44, 0.3], ["jeep", 14.5, 45, 0.3]], sound: [["murmur", 0, 12, 90, 0.3]] });
  });
})(window.RJ);

/* Jet City — the village's ground plan and land.
 * The carved faces look along F. In plan coordinates v runs out from the rock along F and u runs sideways, so the
 * monument and its cliffs are a flat back edge near v = 600 and the town is the half circle in front (v > 600).
 *   · G.plan()   districts, ring streets, radial avenues, the grand axis, lots for every building, special places
 *   · G.landH    ground height anywhere: town, foothills, cliffs, mountains behind the monument, coast
 *   · G.build()  the land mesh, its painted ground (streets, yards, fields, contact shade), moat, river, canals,
 *                ponds and waterfalls
 * Everything comes from fixed seeds: the village is the same for every player. */
(function (RJ) {
  "use strict";
  const K = RJ.vkit, L = K.L, TAU = Math.PI * 2, D2R = Math.PI / 180, ss = K.sstep, S = K.S;
  const G = (RJ.vland = {});
  // F: the way the faces look (measured on the mesh, see docs/leaf/AUDIT.md); U: sideways
  const FA = 2.411, FX = Math.cos(FA), FZ = Math.sin(FA), UX = FZ, UZ = -FX;
  const GY = 258, WL = 161, RW = 6760, R0 = 3420; // ground level, moat level, great wall, first ring street
  Object.assign(G, { FA, FX, FZ, UX, UZ, GY, WL, RW, R0 });
  let sx = 0, sz = 0;
  G.toW = (u, v) => [sx + v * FX + u * UX, sz + v * FZ + u * UZ];
  G.toP = (x, z) => { const a = x - sx, b = z - sz; return [a * UX + b * UZ, a * FX + b * FZ]; };
  /** Yaw that turns a model's front (+z) toward plan direction (du, dv). */
  G.yaw = (du, dv) => Math.atan2(dv * FX + du * UX, dv * FZ + du * UZ);
  const pol = (a, r) => [Math.sin(a) * r, Math.cos(a) * r]; G.pol = pol;

  /* ---- the edge of the imported model, read from its own height map ---- */
  const NE = 360, EDGE = new Float32Array(NE), CITY = new Float32Array(NE); // radius of its shore; 1 where its forecourt wall is the edge
  let HM = null;
  const hmAt = (u, v) => { const x = v * FX + u * UX, z = v * FZ + u * UZ, i = Math.floor((x + HM.half) / HM.cs), j = Math.floor((z + HM.half) / HM.cs); return i < 0 || j < 0 || i >= HM.N || j >= HM.N ? -999 : HM.H[j * HM.N + i]; };
  /** Height of the imported model at a world point (its highest surface), or -999. */
  G.modelH = (x, z) => { if (!HM) return -999; const i = Math.floor((x - sx + HM.half) / HM.cs), j = Math.floor((z - sz + HM.half) / HM.cs); return i < 0 || j < 0 || i >= HM.N || j >= HM.N ? -999 : HM.H[j * HM.N + i]; };
  /** Top-down height map of a placed model (its highest surface in 20 m cells), for the plan and for collisions. */
  G.heightMap = async function (group, site, N, half) {
    const cs = (half * 2) / N, H = new Float32Array(N * N).fill(-999), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], ms = []; group.traverse((o) => { if (o.isMesh) ms.push(o); });
    for (const o of ms) { const Q = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : Q.count; for (let i = 0; i < n; i += 3) { for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(Q, I ? I.getX(i + k) : i + k).applyMatrix4(o.matrixWorld); v[k].x -= site.x; v[k].z -= site.z; } const [a, b, c] = v, d = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z); if (Math.abs(d) < 1e-6) continue;
      const f = (q) => Math.floor((q + half) / cs), x0 = Math.max(0, f(Math.min(a.x, b.x, c.x))), x1 = Math.min(N - 1, f(Math.max(a.x, b.x, c.x)) + 1), z0 = Math.max(0, f(Math.min(a.z, b.z, c.z))), z1 = Math.min(N - 1, f(Math.max(a.z, b.z, c.z)) + 1);
      for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) { const x = -half + (gx + 0.5) * cs, z = -half + (gz + 0.5) * cs, u = ((x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z)) / d, w = ((b.x - a.x) * (z - a.z) - (x - a.x) * (b.z - a.z)) / d; if (u < 0 || w < 0 || u + w > 1) continue; const y = a.y + u * (b.y - a.y) + w * (c.y - a.y), q = gz * N + gx; if (y > H[q]) H[q] = y; } if (i % 1536 === 0) await K.breathe(); } }
    return { N, half, cs, H };
  };
  const edgeOf = (arr, a) => { let t = (a / TAU) * NE; t = ((t % NE) + NE) % NE; const i = Math.floor(t), f = t - i; return arr[i] * (1 - f) + arr[(i + 1) % NE] * f; };
  G.edge = (a) => edgeOf(EDGE, a);
  G.init = function (site, hm) {
    sx = site.x; sz = site.z; HM = hm; const raw = new Float32Array(NE), hi = new Float32Array(NE);
    for (let i = 0; i < NE; i++) { const a = (i / NE) * TAU, s = Math.sin(a), c = Math.cos(a); let r = 3500; for (; r > 1200; r -= 10) if (hmAt(s * r, c * r) > 118) break; raw[i] = r; hi[i] = hmAt(s * (r - 25), c * (r - 25)) > 215 || hmAt(s * (r - 60), c * (r - 60)) > 235 ? 1 : 0; }
    for (let i = 0; i < NE; i++) { let m = 0, q = 0, n = 0; for (let k = -3; k <= 3; k++) { const w = 4 - Math.abs(k); q += raw[(i + k + NE) % NE] * w; n += w; m = Math.max(m, raw[(i + k + NE) % NE]); } EDGE[i] = Math.max(q / n, m - 60); const d = i > 180 ? i - 360 : i; CITY[i] = Math.abs(d) < 45 ? (hi[(i + 359) % NE] + hi[i] + hi[(i + 1) % NE]) / 3 : 0; }
    G.R = { raw, hi };
  };

  /* ---- the river: from the moat through the west of the town to the sea ---- */
  const AR = -52 * D2R; G.AR = AR;
  G.riverA = (r) => AR + (Math.sin((r - 2600) / 760) * 70 + Math.sin((r - 2600) / 330) * 22) * ss(2700, 3500, r) / Math.max(2000, r);
  const RHW = 74; G.RHW = RHW;
  G.riverL = (r) => (r < 6960 ? WL : Math.max(-3, WL * (1 - ss(6960, 8250, r))));
  G.riverD = (u, v) => { const r = Math.hypot(u, v); if (v < 0 || r < 2300 || r > 9200) return 1e4; return Math.abs(K.angDiff(Math.atan2(u, v), G.riverA(r))) * r - RHW; };

  /* ---- the ground ---- */
  G.backV = (u) => { const a = Math.abs(u); return 610 + (K.vnoise(u / 420 + 5, 3.3) - 0.5) * 210 + (K.vnoise(u / 140 + 9, 7.1) - 0.5) * 70 + 560 * ss(4300, 7600, a); };
  const FOOT = 380; G.FOOT = FOOT;
  G.landPV = function (u, v) {
    const r = Math.hypot(u, v), a = Math.atan2(u, v), re = G.edge(a); let h = GY;
    const d = G.backV(u) - v; // how far behind the back edge
    const n2 = d > -FOOT * 2 ? K.fbm(u / 900 + 11, v / 900, 4) : 0;
    if (d > -FOOT) {
      const away = ss(re + 190, re + 900, r), foot = ss(-FOOT, 0, d); let up = 128 * foot * (0.5 + 0.5 * foot);
      if (d > 0) { const n1 = K.ridged(u / 2700 + 3.1, v / 2700 + 1.7, 5), cl = ss(0, 250, d + (n2 - 0.5) * 160), far = ss(200, 2600, d);
        up += cl * (330 + 260 * n2) + far * (240 + 2150 * Math.pow(n1, 1.3)) + far * (K.ridged(u / 760 + 1, v / 760 + 6, 3) - 0.4) * 330 * (0.4 + n1) + cl * (K.ridged(u / 330 + 2, v / 520, 2) - 0.45) * 120; h += up * away; } else h += up * away;
    }
    if (d > -FOOT * 2) { const wing = ss(88 * D2R, 128 * D2R, Math.abs(a)); h = -45 + (h + 45) * (1 - ss(K.lerp(7000, 7300, wing), K.lerp(8480, 9900, wing), r + (n2 - 0.5) * 1000)); } // down to the sea
    if (v > -200 && r > RW + 120) { // outside the wall: farmland and woods rolling down to the coast
      const k = ss(-FOOT * 2, -FOOT * 0.6, d), n = K.fbm(u / 1100 + 4, v / 1100 + 8, 3), o = ss(RW + 120, 7500, r), coast = 1 - ss(7350, 8480, r + (n - 0.5) * 1100);
      h = h * k + ((GY + (n - 0.42) * 190 * o) * coast - 34 * (1 - coast)) * (1 - k); }
    return h;
  };
  G.landH = (x, z) => { const p = G.toP(x, z); return G.landPV(p[0], p[1]); };
  /** How wooded the ground is, 0..1. */
  G.forest = function (u, v) {
    const r = Math.hypot(u, v), d = G.backV(u) - v, n = K.fbm(u / 620 + 31, v / 620 + 12, 3), a = Math.atan2(u, v); if (r < G.edge(a) + 95) return 0; if (G.riverD(u, v) < 25) return 0;
    if (d > -60) return K.clamp((n - 0.24) * 3.2, 0, 1) * (1 - ss(7900, 9400, r));
    if (r > RW + 150) { const road = Math.abs(u) < 330 ? 0 : 1; let f = K.clamp((n - 0.47) * 6, 0, 1) * road; for (const p of G.places) if (p.clear) f *= ss(p.r * 0.95, p.r * 1.25, Math.hypot(u - p.u, v - p.v)); return f * (1 - ss(7900, 8350, r)); }
    return 0;
  };

  /* ---- special places (plan metres) ---- */
  const at = (deg, r) => pol(deg * D2R, r);
  const P = (id, name, u, v, r, o) => Object.assign({ id, name, u, v, r }, o || {});
  G.places = [
    P("hall", "The Heronwing", 790, 2960, 330), P("pagoda", "Hour Pagoda", -640, 3010, 170),
    P("baths", "Kettle Moon Baths", ...at(-38.5, 4590), 215), P("lake", "Mirror Lake", ...at(30, 5250), 520, { clear: true }),
    P("arena", "Five Winds Ground", ...at(53, 5080), 455, { clear: true }), P("ring", "Hollow Ring training ground", ...at(-24, 5570), 330, { clear: true }),
    P("storm", "Stormstone Field", ...at(-9.5, 4910), 250, { clear: true }), P("bamboo", "Whispering Bamboo", ...at(-67, 5080), 330, { clear: true }),
    P("gatefield", "Gate Field", ...at(8.5, 7440), 400, { clear: true }), P("yard", "Reed School yard", ...at(16.5, 4070), 175),
  ];
  const place = (G.place = (id) => G.places.find((p) => p.id === id));
  { const R = K.rng(77); for (const [d, r] of [[-15, 4240], [-31, 3920], [22, 3920], [39, 4240], [63, 3920], [-70, 4240], [13, 5900], [-14, 6230], [41, 6230], [-36, 5900], [68, 5900], [-76, 5900], [3, 5560], [57, 6230]]) { const q = at(d + (R() - 0.5) * 3, r); G.places.push(P("park", "garden square", q[0], q[1], 118 + R() * 40)); } }
  for (const [u, v] of [[-3300, -1900], [3700, -1500], [4900, -300], [-5200, -500], [-2300, 7050], [3300, 6900], [5700, 5150]]) G.places.push(P("shrine", "woodland shrine", u, v, 95, { wood: true }));

  /* ---- streets ---- */
  const RINGS = (G.RINGS = [R0, 3756, 4080, 4416, 4740, 5076, 5400, 5736, 6060, 6396, 6660]), RWID = (G.RWID = RINGS.map((r, i) => (i === 0 ? 92 : i === 10 ? 60 : i % 2 ? 44 : 66)));
  const AMAX = 79 * D2R; G.AMAX = AMAX; G.AXW = 132;
  const RADS = (G.RADS = []); for (let d = -75; d <= 75; d += 15) if (d) RADS.push({ a: d * D2R, w: 58, k0: 0, k1: 10 }); for (let d = -67.5; d <= 67.5; d += 15) RADS.push({ a: d * D2R, w: 34, k0: 4, k1: 10 });
  const openAt = (u, v, m) => { for (const p of G.places) if (p.id !== "park" && !p.wood && Math.hypot(u - p.u, v - p.v) < p.r + m) return p; return null; };
  G.openAt = openAt;
  const flat = (u, v) => Math.abs(G.landPV(u, v) - GY) < 1.5; G.flat = flat;

  /* ---- districts: which houses stand where ---- */
  const W8 = (o) => { const e = Object.entries(o); let t = 0; for (const q of e) t += q[1]; return (r) => { let k = r * t; for (const [id, w] of e) { if ((k -= w) <= 0) return id; } return e[0][0]; }; };
  G.DISTRICTS = {
    market: { name: "Lantern Market", pick: W8({ merchant: 6, noodle: 2.4, twingallery: 1.6 }), big: 0.03, bigs: W8({ seveneaves: 1 }), gap: 5, tree: 0.15 },
    gate: { name: "Gate Ward", pick: W8({ noodle: 2, twingallery: 4, merchant: 2, hearthwing: 2 }), big: 0.34, bigs: W8({ manyhearths: 3, fourwinds: 1 }), gap: 9, tree: 0.35 },
    noble: { name: "Noble Hill", pick: W8({ twingallery: 2, hearthwing: 1.5, crescent: 1 }), big: 0.62, bigs: W8({ stonecrane: 5, seveneaves: 4, fourwinds: 3 }), gap: 26, tree: 0.8 },
    ninja: { name: "Old Reed Quarter", pick: W8({ crescent: 7, hearthwing: 2.4, twingallery: 1 }), big: 0.2, bigs: W8({ fourwinds: 4, seveneaves: 1 }), gap: 18, tree: 0.7 },
    river: { name: "Riverside Craftrow", pick: W8({ merchant: 3, twingallery: 3, hearthwing: 3, noodle: 1 }), big: 0.1, bigs: W8({ manyhearths: 1, fourwinds: 1 }), gap: 11, tree: 0.45 },
    cedar: { name: "Cedar Rows", pick: W8({ hearthwing: 6, twingallery: 2.5, crescent: 2.5, merchant: 0.7 }), big: 0.22, bigs: W8({ fourwinds: 5, stonecrane: 1, manyhearths: 0.7 }), gap: 20, tree: 0.75 },
    terrace: { name: "Heron Terraces", pick: W8({ heronstilt: 1 }), big: 0, gap: 26, tree: 0.9 },
  };
  G.district = (a, r) => { const d = a / D2R; if (Math.abs(d) < 7.4 && r < 6050) return "market"; if (Math.abs(d) < 23 && r > 5700) return "gate"; if (d > 14 && d < 45 && r < 5100) return "noble"; if (d < -14 && d > -44 && r < 5400) return "ninja"; if (d > -66 && d < -38) return "river"; if (Math.abs(d) < 14) return "market"; return "cedar"; };

  /** Lots for every building, streets as a graph, props. Pure data; the same for everyone. */
  G.plan = function () {
    const R = K.rng(90417), lots = [], D = RJ.vhouses, def = {}; for (const h of D.list) def[h.id] = h; const mk = (h, u, v, du, dv, o) => { const [x, z] = G.toW(u, v); const q = Object.assign({ id: h.id, u, v, x, z, y: GY, ry: G.yaw(du, dv), w: h.lot[0] * S, d: h.lot[1] * S, sh: 0.86 + R() * 0.26, wm: (R() - 0.5) * 0.1 }, o || {}); lots.push(q); return q; };
    const okAt = (u, v, w, d) => { const m = Math.hypot(w, d) * 0.5; if (G.riverD(u, v) < m * 0.8 + 34) return false; for (const p of G.places) if (!p.wood && Math.hypot(u - p.u, v - p.v) < p.r + m * 0.82) return false; return flat(u - w * 0.5, v) && flat(u + w * 0.5, v) && flat(u, v - d * 0.6); };
    // the axis: shops on both sides, facing the avenue
    let ax = G.AXW / 2; for (const k of [-1, 1]) { let v = R0 + 60; while (v < 6590) { const h = def[R() < 0.68 ? "merchant" : R() < 0.6 ? "noodle" : "twingallery"], w = h.lot[0] * S, d = h.lot[1] * S, c = v + w / 2; const crossing = RINGS.some((r, i) => i > 0 && Math.abs(r - c) < w / 2 + RWID[i] / 2 + 6); if (crossing) { v += 12; continue; } if (okAt(k * (ax + 10 + d / 2), c, w, d)) mk(h, k * (ax + 8 + d / 2), c, -k, 0, { dis: "market", axis: true }); v += w + 5 + R() * 10; } }
    // ring blocks between streets
    const cuts = RADS.map((q) => ({ a: q.a, w: q.w, k0: q.k0, k1: q.k1 }));
    for (let k = 0; k < RINGS.length - 1; k++) { const ra = RINGS[k] + RWID[k] / 2, rb = RINGS[k + 1] - RWID[k + 1] / 2, rm = (ra + rb) / 2; if (rb - ra < 200) { // the last, shallow strip under the wall: one row
        continue; }
      const cs = cuts.filter((c) => k >= c.k0 && k < c.k1).map((c) => [c.a - (c.w / 2 + 5) / rm, c.a + (c.w / 2 + 5) / rm]).concat([[-Math.asin((ax + 152) / ra), Math.asin((ax + 152) / ra)], [-9, -AMAX], [AMAX, 9]]).sort((p, q) => p[0] - q[0]);
      for (let i = 0; i < cs.length - 1; i++) { const a0 = cs[i][1], a1 = cs[i + 1][0]; if ((a1 - a0) * rm < 130) continue; const occ = [], dk = G.district((a0 + a1) / 2, rm), DD = G.DISTRICTS[dk];
        const free = (p, q) => occ.every((o) => q < o[0] || p > o[1]);
        // the big households take the whole depth of the block
        const nb = Math.floor(((a1 - a0) * rm) / 330 * DD.big + R()); for (let t = 0; t < nb; t++) for (let tr = 0; tr < 6; tr++) { const h = def[DD.bigs(R())], w = h.lot[0] * S, d = h.lot[1] * S, ha = (w / 2 + 16) / ra; if (a1 - a0 < ha * 2) continue; const a = a0 + ha + R() * (a1 - a0 - ha * 2); if (!free(a - ha, a + ha)) continue; const [u, v] = pol(a, rm), face = R() < 0.5 ? -1 : 1; if (d > rb - ra + 2 || !okAt(u, v, w, d)) continue; mk(h, u, v, Math.sin(a) * face, Math.cos(a) * face, { dis: dk }); occ.push([a - ha, a + ha]); break; }
        for (const row of [0, 1]) { let a = a0; while (a < a1) { const h = def[DD.pick(R())], w = h.lot[0] * S, d = Math.min(h.lot[1] * S, (rb - ra) / 2 - 2), rf = row ? rb - d / 2 - 2 : ra + d / 2 + 2, rin = rf - d / 2, ha = w / 2 / rin; const c = a + ha; if (c + ha > a1) break; if (!free(c - ha, c + ha)) { a += 14 / rin; continue; } const [u, v] = pol(c, rf); if (R() < 0.045 || !okAt(u, v, w, d)) { a += (R() < 0.5 ? 40 : 70) / rin; continue; } mk(h, u, v, Math.sin(c) * (row ? 1 : -1), Math.cos(c) * (row ? 1 : -1), { dis: dk }); a = c + ha + (DD.gap + R() * DD.gap * 1.5) / rin; } } } }
    // one more row on the moat side of the first ring street, facing the promenade
    { const rb = R0 - RWID[0] / 2; for (const k of [-1, 1]) { let a = 24 * D2R; while (a < 78 * D2R) { const dk = G.district(k * a, R0 + 50), h = def[G.DISTRICTS[dk].pick(R())], w = h.lot[0] * S, d = h.lot[1] * S, rf = rb - d / 2 - 3, ha = w / 2 / (rf - d / 2), c = a + ha, [u, v] = pol(k * c, rf); if (R() < 0.22 || RADS.some((q) => q.k0 === 0 && Math.abs(q.a - k * c) < ha + 40 / rf) || rf - d / 2 < G.edge(k * c) + 125 || !okAt(u, v, w, d)) { a += 45 / rf; continue; } mk(h, u, v, Math.sin(k * c), Math.cos(k * c), { dis: dk }); a = c + ha + (14 + R() * 60) / rf; } } }
    // the terraces: stilt houses on the foothill slope under the cliffs
    for (const k of [-1, 1]) for (const dd of [105, 262]) { let u = 3240 + R() * 60; while (u < 6300) { const uu = k * u, v = G.backV(uu) + dd, h = def.heronstilt, zb = -3.6 * S; if (openAt(uu, v, 90) || Math.hypot(uu, v) < G.edge(Math.atan2(uu, v)) + 520 || (dd > 200 && flat(uu, v + 40))) { u += 60; continue; } const y = G.landPV(uu, v + zb); mk(h, uu, v, 0, 1, { dis: "terrace", y: y - 6, hill: true }); u += h.lot[0] * S + 16 + R() * 60; } }
    // the landmarks
    const marks = [], mm = (id, u, v, du, dv, o) => { const [x, z] = G.toW(u, v); const q = Object.assign({ id, u, v, x, z, y: o && o.y != null ? o.y : GY, ry: G.yaw(du, dv), sc: 1 }, o || {}); marks.push(q); return q; };
    let p = place("hall"); mm("heronwing", p.u, p.v, -0.12, 1); p = place("pagoda"); mm("pagoda", p.u, p.v, 0.3, 1); p = place("baths"); mm("baths", p.u, p.v, -Math.sin(-38.5 * D2R), -Math.cos(-38.5 * D2R));
    mm("gate", 0, RW, 0, 1); p = place("yard"); mm("dojo", p.u, p.v - 10, -0.3, -1); p = place("ring"); mm("dojo", p.u + Math.sin(-24 * D2R) * 235, p.v + Math.cos(-24 * D2R) * 235, -Math.sin(-24 * D2R), -Math.cos(-24 * D2R)); p = place("arena"); mm("dojo", p.u + Math.sin(53 * D2R) * 345, p.v + Math.cos(53 * D2R) * 345, -Math.sin(53 * D2R), -Math.cos(53 * D2R));
    // the great wall: bays along the arc, towers every sixth joint, open at the gate and the river
    const step = (24 * S) / RW, wet = G.riverA(RW); G.wallEnds = [];
    for (const k of [-1, 1]) { let a = k * (24.5 * S) / RW, n = 0; for (let i = 0; i < 80; i++) { const c = a + k * step / 2, [u, v] = pol(c, RW), e = pol(a + k * step, RW); const y = Math.max(G.landPV(u, v), GY); if (y > GY + 118 || Math.abs(c) > 88 * D2R) break; const riv = Math.abs(K.angDiff(c, wet)) * RW < RHW + 100; if (!riv) mm("wallbay", u, v, Math.sin(c), Math.cos(c), { y: y > GY + 2 ? y - 14 : GY, wall: true }); if (++n % 7 === 0 || riv) { const [tu, tv] = pol(a + k * step, RW - 52); if (G.riverD(tu, tv) > 45) mm("watch", tu, tv, -Math.sin(a), -Math.cos(a), { y: Math.max(GY, G.landPV(tu, tv)) }); } a += k * step; G.wallEnds[k < 0 ? 0 : 1] = a; } }
    for (const [u, v] of [[-4300, -900], [4350, -700], [-6300, 250], [6500, 350], [-3900, 7000], [4600, 6350]]) mm("watch", u, v, 0, 1, { y: G.landPV(u, v) - 6 });
    for (const q of G.places) if (q.wood) { const dn = G.landPV(q.u, q.v + 60) < G.landPV(q.u, q.v - 60) ? 1 : -1; const y = Math.min(G.landPV(q.u - 40, q.v), G.landPV(q.u + 40, q.v), G.landPV(q.u, q.v - 40), G.landPV(q.u, q.v + 40)); q.y = y + 4; q.dn = dn; mm("shrine", q.u, q.v, 0, dn, { y: y + 4, base: true }); for (let i = 0; i < 6; i++) { const v = q.v + dn * (95 + i * 42), u = q.u + Math.sin(i * 0.8) * 14; mm("torii", u, v, Math.cos(i) * 0.2, dn, { y: G.landPV(u, v) - 3, sc: 0.8 + (i % 2) * 0.08 }); } }
    for (const v of [3330, 6860, 6980, 7100, 7220]) mm("torii", 0, v, 0, 1, { sc: v < 4000 ? 2.5 : 1.7, y: G.landPV(0, v) - 2 }); p = place("lake"); mm("torii", p.u - Math.sin(30 * D2R) * 330, p.v - Math.cos(30 * D2R) * 330, Math.sin(30 * D2R), Math.cos(30 * D2R), { sc: 1.8, y: GY - 6 });
    // bridges: ring streets over the river, and one arched bridge on the lake
    const bridges = (G.bridges = []); for (let k = 0; k < RINGS.length; k++) { if (k && k % 2 && k !== 3) continue; const r = RINGS[k], a = G.riverA(r), [u, v] = pol(a, r), len = (RHW + 26) * 2; mm("bridge", u, v, Math.sin(a), Math.cos(a), { sl: len / (24 * S), y: GY - 3, bridge: true, sc: 1 }); bridges.push({ k, a, r, ha: (RHW + 30) / r }); }
    // stalls along the axis and round the plaza, lamps on every street
    const props = []; const prop = (id, u, v, du, dv, o) => { const [x, z] = G.toW(u, v); props.push(Object.assign({ id, u, v, x, z, y: GY, ry: G.yaw(du, dv), sc: 1 }, o || {})); };
    for (const k of [-1, 1]) for (let v = R0 + 100; v < 6480; v += 58 + R() * 46) { if (RINGS.some((r) => Math.abs(r - v) < 62)) continue; prop("stall" + Math.floor(R() * 4), k * (ax - 26), v, -k, 0); }
    for (let i = 0; i < 22; i++) { const a = -0.3 + (i / 21) * 0.6; if (Math.abs(a) < 0.045) continue; const [u, v] = pol(a, R0 - 78); if (!openAt(u, v, 20)) prop("stall" + (i % 4), u, v, -Math.sin(a), -Math.cos(a)); }
    for (const k of [-1, 1]) for (let v = 2860; v < RW - 60; v += 96) if (!RINGS.some((r) => Math.abs(r - v) < 40)) prop("lamp", k * (ax - 6), v, 0, k);
    for (let k = 0; k < RINGS.length; k++) for (let a = -AMAX; a < AMAX; a += 150 / RINGS[k]) { const r = RINGS[k] - RWID[k] / 2 + 4, [u, v] = pol(a, r); if (Math.abs(u) < ax + 30 || G.riverD(u, v) < 30 || !flat(u, v) || openAt(u, v, 6)) continue; prop("lamp", u, v, -Math.cos(a), Math.sin(a)); }
    // street graph for the people
    const N = (G.nodes = []), id = {}; const node = (key, u, v) => { if (id[key] != null) return id[key]; const [x, z] = G.toW(u, v); N.push({ u, v, x, z, adj: [] }); return (id[key] = N.length - 1); }, link = (a, b) => { if (a !== b && a != null && b != null) { N[a].adj.push(b); N[b].adj.push(a); } };
    const angs = [{ a: 0, k0: 0, k1: 10 }].concat(RADS).sort((p, q) => p.a - q.a); for (let k = 0; k < RINGS.length; k++) { let last = null, la = 0; for (const c of angs) { if (k < c.k0 || k > c.k1) continue; const [u, v] = pol(c.a, RINGS[k]); if (!flat(u, v) || G.riverD(u, v) < 20 || openAt(u, v, -20)) { last = null; continue; } const n = node(k + "|" + c.a.toFixed(4), u, v); N[n].k = k; N[n].a = c.a; if (last != null) { const ra = G.riverA(RINGS[k]), cross = la < ra && c.a > ra; let mid = null; const am = (la + c.a) / 2, m = pol(am, RINGS[k]); if (openAt(m[0], m[1], 0)) { } else if (!cross || bridges.some((b) => b.k === k)) { const steps = Math.max(1, Math.round(((c.a - la) * RINGS[k]) / 420)); let pr = last; for (let s = 1; s < steps; s++) { const q = pol(la + ((c.a - la) * s) / steps, RINGS[k]); mid = node(k + "|" + (la + ((c.a - la) * s) / steps).toFixed(4), q[0], q[1]); link(pr, mid); pr = mid; } link(pr, n); } } last = n; la = c.a; } }
    for (const c of angs) for (let k = c.k0; k < c.k1; k++) { const a = id[k + "|" + c.a.toFixed(4)], b = id[k + 1 + "|" + c.a.toFixed(4)], m = pol(c.a, (RINGS[k] + RINGS[k + 1]) / 2); if (a != null && b != null && !openAt(m[0], m[1], 0) && G.riverD(m[0], m[1]) > 10) link(a, b); }
    { const c = node("plaza", 0, 3060), a = id["0|0.0000"]; link(c, a); for (const [i, q] of [[1, [330, 3080]], [2, [-330, 3080]], [3, [430, 3260]], [4, [-440, 3260]], [5, [0, 3230]]]) { const n = node("pl" + i, q[0], q[1]); link(n, c); link(n, a); } }
    G.lots = lots; G.marks = marks; G.props = props; return G;
  };

  /* ---- the painted ground: streets, yards, fields and contact shade in one map over the front half ---- */
  const MU = 8300, MV0 = -500, MV = 8900; Object.assign(G, { MU, MV0, MV });
  G.paint = async function () {
    const q = RJ.settings.quality, W = q === "low" ? 1536 : q === "medium" ? 2048 : 3072, H = Math.round((W * MV) / (MU * 2)), sc = W / (MU * 2); const mkc = () => { const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d", { willReadFrequently: true }); x.fillStyle = "#000"; x.fillRect(0, 0, W, H); return x; };
    const x = mkc(), y = mkc(), X = (u) => (u + MU) * sc, Y = (v) => (v - MV0) * sc; x.globalCompositeOperation = "lighter"; const R = K.rng(4407);
    const arc = (c, r, a0, a1, w, col) => { c.strokeStyle = col; c.lineWidth = w * sc; c.beginPath(); c.arc(X(0), Y(0), r * sc, Math.PI / 2 - a1, Math.PI / 2 - a0); c.stroke(); }, line = (c, p0, p1, w, col) => { c.strokeStyle = col; c.lineWidth = w * sc; c.beginPath(); c.moveTo(X(p0[0]), Y(p0[1])); c.lineTo(X(p1[0]), Y(p1[1])); c.stroke(); };
    // soft yard and shade stamps
    const stamp = document.createElement("canvas"); stamp.width = stamp.height = 64; { const s = stamp.getContext("2d"), im = s.createImageData(64, 64); for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const e = Math.min(i + 0.5, 63.5 - i, j + 0.5, 63.5 - j) / 32, a = ss(0, 0.42, e); const k = (j * 64 + i) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a * 255; } s.putImageData(im, 0, 0); }
    const tint = (col) => { const c = document.createElement("canvas"); c.width = c.height = 64; const s = c.getContext("2d"); s.drawImage(stamp, 0, 0); s.globalCompositeOperation = "source-in"; s.fillStyle = col; s.fillRect(0, 0, 64, 64); return c; }, yard = tint("#00a800"), dark = tint("#fff");
    const put = (c, im, o, w, d, al) => { c.save(); c.translate(X(o.u), Y(o.v)); const du = o.ry; void du; c.rotate(o.pa); c.globalAlpha = al; c.drawImage(im, (-w / 2) * sc, (-d / 2) * sc, w * sc, d * sc); c.restore(); };
    const paOf = (o) => { const dx = Math.sin(o.ry), dz = Math.cos(o.ry), du = dx * UX + dz * UZ, dv = dx * FX + dz * FZ; return Math.atan2(dv, du) - Math.PI / 2; };
    for (const o of G.lots) { o.pa = paOf(o); if (!o.hill) put(x, yard, o, o.w * 1.24, o.d * 1.3, 0.55 + R() * 0.45); put(y, dark, o, o.w * 1.12, o.d * 1.16, 0.62); } await K.breathe();
    for (const o of G.marks) { o.pa = paOf(o); const m = RJ.vhouses.marks[o.id]; if (o.bridge || !m) continue; const w = m.size[0] * S * (o.sc || 1), d = m.size[1] * S * (o.sc || 1); put(y, dark, o, w * 1.12, d * 1.2, o.id === "torii" ? 0.2 : 0.55); }
    // fields outside the wall: strips of crops with grass balks, thinned by the woods
    for (let a = -76; a < 77; a += 4.2) for (let r = RW + 260; r < 7900; r += 210) { const c = (a + (R() - 0.5) * 1.4) * D2R, [u, v] = pol(c, r + R() * 40); if (Math.abs(u) < 260 || G.forest(u, v) > 0.15 || G.riverD(u, v) < 190 || openAt(u, v, 150) || R() < 0.2 || G.landPV(u, v) < 60) continue; x.save(); x.translate(X(u), Y(v)); x.rotate(-c + (R() - 0.5) * 0.3); const w = 330 + R() * 130, d = 165 + R() * 20; for (let i = 0; i < 3; i++) { x.fillStyle = R() < 0.72 ? "#0000" + (R() < 0.5 ? "ff" : "c0") : "#009000"; x.fillRect((-w / 2 + (i * w) / 3 + 5) * sc, (-d / 2) * sc, (w / 3 - 10) * sc, d * sc); } x.restore(); }
    await K.breathe();
    // clearings
    for (const p of G.places) { const pu = X(p.u), pv = Y(p.v), rr = p.r * sc, disc = (col, k, soft) => { const g = x.createRadialGradient(pu, pv, rr * k * (1 - soft), pu, pv, rr * k); g.addColorStop(0, col); g.addColorStop(1, "#000"); x.fillStyle = g; x.beginPath(); x.arc(pu, pv, rr * k, 0, TAU); x.fill(); }; if (p.id === "arena" || p.id === "ring" || p.id === "storm") disc("#00d000", 0.86, 0.12); else if (p.id === "yard") disc("#00a000", 0.95, 0.2); else if (p.id === "gatefield") disc("#009000", 0.8, 0.5); else if (p.id === "park") { x.strokeStyle = "#008000"; x.lineWidth = 16 * sc; x.beginPath(); x.arc(pu, pv, rr * 0.62, 0, TAU); x.stroke(); for (let k = 0; k < 4; k++) { const a = Math.atan2(p.u, p.v) + (k * TAU) / 4; line(x, [p.u + Math.sin(a) * p.r * 0.6, p.v + Math.cos(a) * p.r * 0.6], [p.u + Math.sin(a) * p.r * 1.35, p.v + Math.cos(a) * p.r * 1.35], 15, "#008000"); } } else if (p.id === "lake") { x.strokeStyle = "#00a000"; x.lineWidth = 26 * sc; x.beginPath(); x.arc(pu, pv, rr * 0.9, 0, TAU); x.stroke(); } else if (p.id === "baths") disc("#900000", 1.05, 0.2); }
    // streets last: stone on the wide ones, beaten earth on the lanes; cleared to black first so they do not mix with yards
    const clr = (f) => { x.globalCompositeOperation = "source-over"; f("#000", 5); x.globalCompositeOperation = "lighter"; };
    for (let k = 0; k < RINGS.length; k++) { const wide = k % 2 === 0, col = wide ? "#d80000" : "#00d000"; for (let a = -AMAX; a < AMAX; a += D2R) { const [u, v] = pol(a + D2R / 2, RINGS[k]); if (!flat(u, v) || (k && openAt(u, v, 2)) || (G.riverD(u, v) < -4)) continue; clr((c, e) => arc(x, RINGS[k], a - 0.002, a + D2R + 0.002, RWID[k] + e, c)); } for (let a = -AMAX; a < AMAX; a += D2R) { const [u, v] = pol(a + D2R / 2, RINGS[k]); if (!flat(u, v) || (k && openAt(u, v, 2)) || (G.riverD(u, v) < -4)) continue; arc(x, RINGS[k], a, a + D2R, RWID[k], col); } }
    for (const c of RADS) for (let r = RINGS[c.k0] + RWID[c.k0] / 2; r < RINGS[c.k1]; r += 40) { const m = pol(c.a, r + 20); if (!flat(m[0], m[1]) || openAt(m[0], m[1], 2) || G.riverD(m[0], m[1]) < 8 || RINGS.some((q, i) => Math.abs(q - r - 20) < RWID[i] / 2 + 14)) continue; const p0 = pol(c.a, r), p1 = pol(c.a, r + 40); clr((o, e) => line(x, p0, p1, c.w + e, o)); line(x, p0, p1, c.w, c.w > 40 ? "#c00000" : "#00c800"); }
    // the plaza, the grand axis and the road on to the coast
    x.globalCompositeOperation = "source-over"; x.fillStyle = "#e00000"; x.beginPath(); x.moveTo(X(-1180), Y(R0 - 330)); for (let a = -20; a <= 20; a++) { const p = pol(a * D2R, R0 + 20); x.lineTo(X(p[0]), Y(p[1])); } x.lineTo(X(1180), Y(2760)); x.lineTo(X(560), Y(2560)); x.lineTo(X(-520), Y(2600)); x.closePath(); x.fill();
    line(x, [0, 2600], [0, RW + 40], G.AXW, "#f00000"); line(x, [0, RW + 40], [0, 8450], 92, "#00d800"); x.strokeStyle = "#600000"; x.lineWidth = 7 * sc; for (const k of [-1, 1]) line(x, [k * 40, 2700], [k * 40, RW], 7, "#700000");
    for (const r of [150, 250]) { x.strokeStyle = "#700000"; x.lineWidth = 12 * sc; x.beginPath(); x.arc(X(0), Y(3080), r * sc, 0, TAU); x.stroke(); }
    // footpaths to the shrines outside the wall
    x.globalCompositeOperation = "lighter"; for (const p of G.places) if (p.wood && p.v > 0) { const a = Math.atan2(p.u, p.v), e = pol(a, RW + 60); x.strokeStyle = "#009000"; x.lineWidth = 18 * sc; x.beginPath(); x.moveTo(X(p.u), Y(p.v)); x.quadraticCurveTo(X((p.u + e[0]) / 2 + 160), Y((p.v + e[1]) / 2), X(p.u * 0.35), Y(7050 - Math.abs(p.u) * 0.02)); x.stroke(); }
    await K.breathe(); const A = x.getImageData(0, 0, W, H).data; await K.breathe(true); const B = y.getImageData(0, 0, W, H).data; await K.breathe(true); for (let i = 0; i < A.length; i += 4) { A[i + 3] = 255 - B[i]; if ((i & 1048575) === 0) await K.breathe(); }
    const t = new THREE.DataTexture(new Uint8Array(A.buffer), W, H, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  };

  /* ---- the land's material. Its colours (seven surfaces, blended by the painted map and height, with their large-scale
   * variation) are mixed once into one picture of the whole island; the ground then needs that picture and one close-up
   * surface per pixel, two where surfaces meet, and rock projected from the side on slopes. ---- */
  const HALF = 10700;
  G.UL = { vCtl: { value: null }, vGnd: { value: null }, vSite: { value: new THREE.Vector4(0, 0, 0.5 / HALF, 0) }, vF: { value: new THREE.Vector4(UX, UZ, FX, FZ) }, vDet: { value: new THREE.Vector2(4200, 420) } };
  const RR = (l) => (1 / (K.REP[l][0] * S)).toFixed(6), avg = (l) => "vec3(" + K.AVG[l].slice(0, 3).map((x) => Math.max(0.01, x).toFixed(4)).join(", ") + ")";
  let gnd = null;
  /** Mix the island's ground picture (again after a lost graphics context). Colours are stored as square roots; alpha says what lies there: 0 paving, 0.5 earth or sand, 1 green. */
  G.bakeGround = function (r) {
    const q = RJ.settings.quality, N = q === "low" ? 1536 : q === "medium" ? 2560 : 3072;
    if (!gnd) {
      const rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); rt.texture.anisotropy = 2;
      const m = new THREE.ShaderMaterial({ uniforms: { vAlb: K.U.vAlb, vCtl: G.UL.vCtl, vSite: G.UL.vSite, vF: G.UL.vF }, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
        vertexShader: "attribute vec4 aG; varying vec3 vWp; varying vec4 vG4; uniform vec4 vSite; void main(){ vWp = position; vG4 = aG; gl_Position = vec4((position.xz - vSite.xy) * vSite.z * 2.0, 0.0, 1.0); }",
        fragmentShader: ["precision highp sampler2DArray; uniform sampler2DArray vAlb; uniform sampler2D vCtl; uniform vec4 vSite; uniform vec4 vF; varying vec3 vWp; varying vec4 vG4;", "void main(){ vec2 lp = vWp.xz - vSite.xy; vec2 pv = vec2(dot(lp, vF.xy), dot(lp, vF.zw)); vec2 cu = vec2((pv.x + " + MU.toFixed(1) + ") / " + (MU * 2).toFixed(1) + ", (pv.y + " + (-MV0).toFixed(1) + ") / " + MV.toFixed(1) + ");",
          "vec4 gC = (cu.x > 0.0 && cu.x < 1.0 && cu.y > 0.0 && cu.y < 1.0) ? texture2D(vCtl, cu) : vec4(0.0, 0.0, 0.0, 1.0);",
          "float big = textureLod(vAlb, vec3(vWp.xz * 0.00061, " + L.sand + ".0), 1.0).r; float mid = textureLod(vAlb, vec3(vWp.zx * 0.0031, " + L.plaster + ".0), 3.0).r; float sand = smoothstep(26.0, 6.0, vWp.y + (mid - 0.85) * 60.0); float fw = vG4.r;",
          "float wp_ = gC.r, wd = gC.g * (1.0 - sand), wc = gC.b; float open_ = max(0.0, 1.0 - wp_ - gC.g - wc); float dry = smoothstep(0.80, 0.92, big); vec3 gt = mix(vec3(0.68, 0.55, 0.76), vec3(0.9, 0.77, 0.64), dry * 0.75) * (0.62 + 0.42 * mid);",
          "float wg = open_ * (1.0 - fw) * (1.0 - sand), wf = open_ * fw * (1.0 - sand), ws = open_ * sand; vec3 c = gt * " + avg(L.grass) + " * wg + vec3(0.82, 0.84, 0.74) * " + avg(L.forest) + " * wf + vec3(0.72, 0.69, 0.63) * (0.86 + 0.18 * mid) * " + avg(L.paving) + " * wp_ + vec3(0.80, 0.68, 0.53) * (0.8 + 0.28 * mid) * " + avg(L.dirt) + " * wd + mix(vec3(0.72, 0.8, 0.6), vec3(1.0, 0.86, 0.5), step(0.86, wc)) * " + avg(L.crops) + " * wc + vec3(0.92, 0.86, 0.74) * " + avg(L.sand) + " * ws;",
          "float sum = max(1e-3, wg + wf + wp_ + wd + wc + ws); c = c / sum * mix(0.54, 1.0, gC.a) * mix(vec3(0.05, 0.14, 0.17), vec3(1.0), smoothstep(-20.0, 1.5, vWp.y)); gl_FragColor = vec4(sqrt(c), (wg + wf + wc + 0.5 * (wd + ws)) / sum); }"].join("\n") });
      const s = new THREE.Scene(); for (const l of G.landMeshes) { const e = new THREE.Mesh(l.geometry, m); e.frustumCulled = false; s.add(e); } gnd = { rt, s, c: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1) }; G.UL.vGnd.value = rt.texture;
    }
    const old = r.getRenderTarget(), cc = new THREE.Color(), ca = r.getClearAlpha(), ac = r.autoClear, sa = r.shadowMap.autoUpdate; r.getClearColor(cc); r.shadowMap.autoUpdate = false; r.setRenderTarget(gnd.rt); r.setClearColor(0x50401f, 1); r.autoClear = false; r.clear(); r.render(gnd.s, gnd.c); r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sa;
  };
  /** How far the ground keeps its close-up surface, and how far that surface keeps its relief. */
  G.setStep = (s) => G.UL.vDet.value.set(...({ low: [900, 160], smooth: [1500, 190], medium: [4200, 300] }[s] || [6000, 700]));
  function landMaterial() {
    const q = RJ.settings.quality; G.setStep(K.step()); const RK = L.rock + ".0", SK = (1 / (K.REP[L.ashlar][0] * S * 1.6)).toFixed(6);
    return K.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x000000, shininess: 1, name: "villageLand" }), { key: "land" + (q === "low" ? "L" : ""), sky: true, lite: 1, uniforms: G.UL,
      vsHead: "attribute vec4 aG; varying vec4 vG4; varying vec3 vLn;\n", vsBody: "vG4 = aG; vLn = normal;\n",
      fsHead: ["uniform sampler2D vGnd; uniform vec4 vSite; uniform vec2 vDet; varying vec4 vG4; varying vec3 vLn; float gAO; vec2 gM; float gL;",
        // one close-up surface: its picture over its own average, so it only adds detail to the baked colour
        "void gDet(float a, float w, float d, inout vec3 k){ float l, s; vec3 m; if (a > 0.7) { if (vG4.r > 0.5) { l = " + L.forest + ".0; s = " + RR(L.forest) + "; m = 1.0 / " + avg(L.forest) + "; } else { l = " + L.grass + ".0; s = " + RR(L.grass) + "; m = 1.0 / " + avg(L.grass) + "; } } else if (a > 0.24) { l = " + L.dirt + ".0; s = " + RR(L.dirt) + "; m = 1.0 / " + avg(L.dirt) + "; } else { l = " + L.paving + ".0; s = " + RR(L.paving) + "; m = 1.0 / " + avg(L.paving) + "; }",
        " vec3 q = vec3(vWp.xz * s, l); float o = max(0.0, gL + log2(s)); k += textureLod(vAlb, q, o).rgb * m * w; if (d < vDet.y) { vec4 n = textureLod(vNrm, q, o); float f = w * (1.0 - smoothstep(vDet.y * 0.6, vDet.y, d)); gM += (n.rg * 2.0 - 1.0) * f; gAO += (n.b - 0.9) * f; } }"].join("\n"),
      fsMap: ["if (vWp.y < -3.0) discard; float gD = length(vViewPosition); gL = log2(max(length(dFdx(vWp)), length(dFdy(vWp))) * vTexN) - 0.7; vec4 g0 = texture2D(vGnd, (vWp.xz - vSite.xy) * vSite.z + 0.5); vec3 c = g0.rgb * g0.rgb; gM = vec2(0.0); gAO = 0.9;",
        "vec3 wn = normalize(vLn); float slope = 1.0 - wn.y, stone = vG4.g, rk = smoothstep(0.22, 0.42, slope + (g0.g - 0.36) * 0.25) * (1.0 - stone);",
        "if (gD < vDet.x && rk + stone < 0.97) { vec3 k = vec3(0.0); float a = g0.a, e = abs(a - 0.7) < abs(a - 0.24) ? 0.7 : 0.24, h = (a - e) / 0.2; if (gD < 700.0 && abs(h) < 0.5) { gDet(e + 0.01, 0.5 + h, gD, k); gDet(e - 0.01, 0.5 - h, gD, k); } else gDet(a, 1.0, gD, k); c *= mix(k, vec3(1.0), smoothstep(vDet.x * 0.6, vDet.x, gD)); }",
        // cliffs and embankments: projected from the side
        "if (rk + stone > 0.012) { vec3 aw = abs(wn); vec2 sd = vec2(aw.x > aw.z ? vWp.z : vWp.x, vWp.y);",
        " if (rk > 0.012) { float s = " + RR(L.rock) + "; vec2 b2 = s * vec2(0.19, 0.23), b3 = s * vec2(0.037, 0.05); float l2 = max(0.0, gL + log2(b2.y)), l3 = max(0.0, gL + log2(b3.y)); vec3 a2 = textureLod(vAlb, vec3(sd * b2 + 0.37, " + RK + "), l2).rgb, a3 = textureLod(vAlb, vec3(sd * b3 + 0.7, " + RK + "), l3).rgb; vec2 n2 = textureLod(vNrm, vec3(sd * b2 + 0.37, " + RK + "), l2).rg * 2.0 - 1.0; vec3 fk = vec3(0.94); vec2 fn = vec2(0.0); float fo = 0.86;",
        "  if (gD < 620.0) { float l1 = max(0.0, gL + log2(s)); vec4 n = textureLod(vNrm, vec3(sd * s, " + RK + "), l1); fk = 0.62 + textureLod(vAlb, vec3(sd * s, " + RK + "), l1).rgb * 0.72; fn = n.rg * 2.0 - 1.0; fo = n.b; }",
        "  float bed = sin(vWp.y * 0.021 + a3.r * 7.0) * 0.5 + 0.5; vec3 r = fk * (0.42 + a2 * 0.85) * (0.3 + a3 * 1.05) * (0.52 + 0.75 * vG4.b) * 0.86 * mix(vec3(0.95, 0.9, 0.86), vec3(1.08, 0.96, 0.84), bed) * mix(vec3(0.98, 0.82, 0.69), vec3(0.6, 0.64, 0.5), smoothstep(0.5, 0.27, slope)); float w = rk * 1.35 / (rk * 1.35 + (1.0 - rk) * 0.95); c = mix(c, r, w); gM = mix(gM, fn + n2 * 1.75, w); gAO = mix(gAO, fo, w); }",
        " if (stone > 0.012) { float o = max(0.0, gL + log2(" + SK + ")); vec3 q = vec3(sd * " + SK + ", " + L.ashlar + ".0); float wetk = smoothstep(" + (WL + 26).toFixed(1) + ", " + (WL + 4).toFixed(1) + ", vWp.y); c = mix(c, textureLod(vAlb, q, o).rgb * mix(vec3(0.68, 0.67, 0.62), vec3(0.34, 0.4, 0.32), wetk), stone); if (gD < 900.0) { vec4 n = textureLod(vNrm, q, o); gM = mix(gM, n.rg * 2.0 - 1.0, stone); gAO = mix(gAO, n.b, stone); } } }",
        "diffuseColor.rgb = c;"].join("\n"),
      fsNormal: "if (vG4.g > 0.5) normal = normalize(cross(dFdx(-vViewPosition), dFdy(-vViewPosition)));\nif (dot(gM, gM) > 0.0004) { vec3 wq = normalize(vLn); vec3 t = normalize(vec3(1.0, 0.0, 0.0) - wq * wq.x), b = normalize(cross(wq, t)); vec3 pn = (viewMatrix * vec4(t * gM.x - b * gM.y, 0.0)).xyz; normal = normalize(normal + pn * 0.9); }\n",
      fsShade: "vec2 sh = vShade(vWp); float sK = 1.0 - sh.r * (1.0 - smoothstep(" + (GY + 180).toFixed(1) + ", " + (GY + 420).toFixed(1) + ", vWp.y)); reflectedLight.directDiffuse *= sK;\n",
      fsAO: "reflectedLight.indirectDiffuse *= gAO * (1.0 - vG4.r * 0.35);\n",
    });
  }

  /* ---- water: two layers of moving ripples, sky colour at grazing angles, foam where it falls ---- */
  G.waterMaterial = function () {
    return K.patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0, name: "villageWater" }), { key: "water",
      vsHead: "attribute vec4 aW; varying vec4 vW4;\n", vsBody: "vW4 = aW;\n", fsHead: "varying vec4 vW4; float wF; vec3 wNn;\n", // aW: flow direction x, z; foam; kind
      fsMap: ["vec2 fl = vW4.xy * vTime; vec2 q = vWp.xz * 0.011; vec4 nmA = texture(vNrm, vec3(q - fl * 0.09 + vec2(0.0, vTime * 0.006), " + L.ripple + ".0)), nmB = texture(vNrm, vec3(q.yx * 0.43 + vec2(vTime * 0.008, 0.0) - fl.yx * 0.03, " + L.ripple + ".0));",
        "wNn = normalize(vec3((nmA.rg + nmB.rg - 1.0) * 0.55, 1.0).xzy); float f1 = texture(vAlb, vec3(vec2(vWp.x + vWp.z, vWp.y * 1.4 + vWp.z * 0.3) * 0.012 - vec2(0.0, -vTime * 0.42), " + L.foam + ".0)).r; float f2 = texture(vNrm, vec3(vWp.xz * 0.02 - fl * 0.2, " + L.foam + ".0)).a;",
        "wF = clamp(vW4.z * (0.35 + 1.1 * f1) + smoothstep(0.35, 0.9, vW4.z) * 0.3 + vW4.w * f2 * 0.55, 0.0, 1.0); vec3 deep = mix(vec3(0.045, 0.15, 0.155), vec3(0.09, 0.25, 0.22), clamp(nmB.r * 1.4 - 0.4, 0.0, 1.0)); diffuseColor.rgb = mix(deep, vec3(0.86, 0.93, 0.95), wF);"].join("\n"),
      fsRough: "float roughnessFactor = mix(0.16, 0.9, wF);\n", fsNormal: "normal = normalize(mix(normalize((viewMatrix * vec4(wNn, 0.0)).xyz), normal, wF));\n",
      fsEmis: "{ vec3 V = normalize(cameraPosition - vWp); float fr = pow(1.0 - max(0.0, dot(V, wNn)), 4.0); totalEmissiveRadiance += vSky * (0.08 + 0.62 * fr) * (1.0 - wF); }\n",
      fsShade: "float sW = vShade(vWp).r; reflectedLight.directDiffuse *= 1.0 - sW * 0.6; reflectedLight.directSpecular *= 1.0 - sW;\n" });
  };

  /** Falling water: ropes and veils of white that tear at the edges and let the rock show through. */
  G.fallMaterial = function () {
    return K.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x222222, shininess: 20, transparent: true, depthWrite: false, side: THREE.DoubleSide, name: "villageFalls" }), { key: "falls", lite: 1,
      vsHead: "attribute vec4 aW; varying vec4 vW4;\n", vsBody: "vW4 = aW;\n", fsHead: "varying vec4 vW4;\n",
      fsMap: ["float ac = vW4.x * vW4.w, dn = vW4.y, sp = vTime * (26.0 + 46.0 * vW4.z); float n1 = texture(vNrm, vec3(ac * 0.021, (dn - sp) * 0.0042, " + L.foam + ".0)).a, n2 = texture(vNrm, vec3(ac * 0.058 + 0.3, (dn - sp * 1.45) * 0.0093, " + L.foam + ".0)).a, n3 = texture(vAlb, vec3(ac * 0.009 + 0.7, (dn - sp * 0.8) * 0.0021, " + L.foam + ".0)).r;",
        "float body = n1 * 0.55 + n2 * 0.4 + n3 * 0.35; float edge = 1.0 - smoothstep(0.35, 1.0, abs(vW4.x) + (0.5 - body) * 0.55); float al = clamp(edge * (0.28 + 1.15 * body), 0.0, 1.0) * mix(0.55, 1.0, vW4.z); diffuseColor.rgb = mix(vec3(0.6, 0.73, 0.77), vec3(1.25), smoothstep(0.18, 0.62, body)); diffuseColor.a = min(1.0, al * 1.35);"].join("\n"),
      fsNormal: "normal = normalize(vNormal);\n", fsShade: "float sF = vShade(vWp).g; reflectedLight.directDiffuse *= 1.0 - sF * 0.7;\n" });
  };

  /* ---- meshes ---- */
  const geo = (P, N, A, name, I) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); if (N) g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute(name, new THREE.BufferAttribute(A instanceof Float32Array ? A : new Float32Array(A), 4)); g.setIndex(I); if (!N) g.computeVertexNormals(); g.computeBoundingSphere(); return g; };
  G.falls = [];
  G.build = async function (group) {
    const q = RJ.settings.quality, fine = q === "low" ? 0.6 : q === "medium" ? 0.8 : 1;
    // columns: even angles, plus the river's own banks; near the river the columns follow it
    const A = [], nF = Math.round(220 * fine), nB = Math.round(250 * fine), off = [-150, -RHW - 3, -RHW + 10, -30, 30, RHW - 10, RHW + 3, 150]; for (let i = 0; i < nF; i++) { const a = -98 * D2R + (i / nF) * 196 * D2R; if (Math.abs(a - AR) > 4.2 * D2R) A.push({ a }); } for (let i = 0; i < nB; i++) A.push({ a: 98 * D2R + (i / nB) * 164 * D2R }); for (const o of off) A.push({ a: AR, o }); A.sort((p, r) => p.a - r.a || (p.o || 0) - (r.o || 0)); const nA = A.length;
    // rows: the moat's banks follow the model's shore, then circles
    const rows = [-320, 34, 48, 62, 78, 190, 330, 520, 720]; const rr = []; for (const o of rows) rr.push({ o }); for (let r = 3450; r <= 6750; r += 110 / fine) rr.push({ r }); for (let r = 6840; r <= 10400; r += (r < 8700 ? 95 : 170) / fine) rr.push({ r }); const nR = rr.length;
    const P = new Float32Array(nA * nR * 3), GA = new Float32Array(nA * nR * 4);
    for (let j = 0; j < nR; j++) { const row = rr[j]; for (let i = 0; i < nA; i++) { const c = A[i]; let a = c.a, re = G.edge(a), r = row.r != null ? row.r : re + row.o; if (row.r == null && row.o > 100) r = Math.min(r, 3300 - (720 - row.o) * 0.35); const near = 1 - ss(5 * D2R, 13 * D2R, Math.abs(K.angDiff(a, AR))); const ra = G.riverA(r); a += (ra - AR) * near; if (c.o != null) a = ra + c.o / r;
          const u = Math.sin(a) * r, v = Math.cos(a) * r; let y, st = 0; const back = ss(84 * D2R, 100 * D2R, Math.abs(c.a > Math.PI ? c.a - TAU : c.a)), city = edgeOf(CITY, a); const land = G.landPV(u, v);
          if (row.o != null && row.o < 100) { const by = row.o < 0 ? 96 : row.o < 40 ? WL - 34 : row.o < 55 ? WL - 6 : row.o < 70 ? GY - 5 : GY; const nat = row.o < 0 ? 96 : row.o < 40 ? WL - 34 : row.o < 55 ? WL - 12 : row.o < 70 ? WL + 2 : WL + 16; y = by + (nat - by) * back; if (city > 0.3) y = GY - 3; else st = row.o > 0 && row.o < 70 ? 1 - ss(0.2, 0.5, back) : row.o < 0 ? 0 : (1 - back) * 0.0; } else { y = land; if (row.o != null && back > 0) y = K.lerp(land, K.lerp(WL + 40, land, ss(78, 520, row.o)), back); }
          if (c.o != null && row.r != null || (c.o != null && row.o > 40)) { const wl = G.riverL(r), inn = Math.abs(c.o) < RHW - 5; if (inn) { y = Math.min(y, wl - (r > 8300 ? 6 : 24)); st = 1; } else if (Math.abs(c.o) < RHW + 5 && r < 8250) { y = Math.max(y, wl + 5); st = r < 7600 ? 0.6 : 0; } }
          const k = j * nA + i, [x, z] = G.toW(u, v); P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = z; GA[k * 4] = G.forest(u, v); GA[k * 4 + 1] = st; GA[k * 4 + 2] = 0; } if ((j & 3) === 3) await K.breathe(); }
    // smooth normals over the whole grid, then cut into sectors for culling
    const N = new Float32Array(P.length), tri = (a, b, c) => { const ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2], nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; for (const k of [a, b, c]) { N[k * 3] += nx; N[k * 3 + 1] += ny; N[k * 3 + 2] += nz; } };
    const quad = (i, j) => { const i1 = (i + 1) % nA, a = j * nA + i, b = j * nA + i1, c = (j + 1) * nA + i1, d = (j + 1) * nA + i; return [a, b, c, a, c, d]; };
    { const t = quad(0, 12), a = t[0], b = t[1], c = t[2]; const ny = (P[b * 3 + 2] - P[a * 3 + 2]) * (P[c * 3] - P[a * 3]) - (P[b * 3] - P[a * 3]) * (P[c * 3 + 2] - P[a * 3 + 2]); G._flip = ny < 0; } const wind = (t) => (G._flip ? [t[0], t[2], t[1], t[3], t[5], t[4]] : t);
    for (let j = 0; j < nR - 1; j++) for (let i = 0; i < nA; i++) { const t = wind(quad(i, j)); tri(t[0], t[1], t[2]); tri(t[3], t[4], t[5]); }
    for (let j = 1; j < nR - 1; j++) for (let i = 0; i < nA; i++) { const k = j * nA + i, h = P[k * 3 + 1]; let m = 0, w = 0; for (const [di, dj] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]]) { const jj = Math.max(0, Math.min(nR - 1, j + dj)), q = jj * nA + ((i + di + nA) % nA), d = Math.hypot(P[q * 3] - P[k * 3], P[q * 3 + 2] - P[k * 3 + 2]) || 1; m += (P[q * 3 + 1] - h) / d; w++; } GA[k * 4 + 2] = K.clamp(0.56 - (m / w) * 0.95, 0, 1); }
    for (let k = 0; k < N.length; k += 3) { const l = Math.hypot(N[k], N[k + 1], N[k + 2]) || 1; N[k] /= l; N[k + 1] /= l; N[k + 2] /= l; } await K.breathe();
    G.UL.vSite.value.set(sx, sz, 0.5 / HALF, 0); G.UL.vCtl.value = await G.paint(); const mat = (G.landMat = landMaterial()); G.landMeshes = []; const nS = 10, jm = rr.findIndex((r) => r.r >= 5000);
    for (let s = 0; s < nS; s++) for (const [j0, j1] of [[0, jm], [jm, nR - 1]]) { const i0 = Math.round((s * nA) / nS), i1 = Math.round(((s + 1) * nA) / nS), w = i1 - i0 + 1, p = [], n = [], g4 = [], I = []; for (let j = j0; j <= j1; j++) for (let i = 0; i < w; i++) { const k = j * nA + ((i0 + i) % nA); p.push(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]); n.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]); g4.push(GA[k * 4], GA[k * 4 + 1], GA[k * 4 + 2], 0); }
      for (let j = 0; j < j1 - j0; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, d = a + w, c = d + 1; const lo = Math.max(p[a * 3 + 1], p[b * 3 + 1], p[c * 3 + 1], p[d * 3 + 1]); if (lo < -30) continue; if (G._flip) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); } if (!I.length) continue; const m = new THREE.Mesh(geo(p, n, g4, "aG", I), mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = "villageLand"; m.renderOrder = 0.9; group.add(m); G.landMeshes.push(m); await K.breathe(); }
    { // the ground as drawn: triangles binned on a 70 m grid, so trees, rocks and stilts stand on the mesh itself
      const CS = 70, NN = 312, X0 = sx - 10920, Z0 = sz - 10920, first = new Int32Array(NN * NN).fill(-1), nx = [], id = [], tr = []; const f = (q) => Math.max(0, Math.min(NN - 1, Math.floor(q / CS))); for (let j = 0; j < nR - 1; j++) { for (let i = 0; i < nA; i++) { const t = quad(i, j); for (const o of [0, 3]) { const a = t[o] * 3, b = t[o + 1] * 3, c = t[o + 2] * 3, n = tr.length / 3; tr.push(a, b, c); const x0 = f(Math.min(P[a], P[b], P[c]) - X0), x1 = f(Math.max(P[a], P[b], P[c]) - X0), z0 = f(Math.min(P[a + 2], P[b + 2], P[c + 2]) - Z0), z1 = f(Math.max(P[a + 2], P[b + 2], P[c + 2]) - Z0); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) { const k = z * NN + x; nx.push(first[k]); id.push(n); first[k] = nx.length - 1; } } } if ((j & 7) === 7) await K.breathe(); }
      const NX_ = Int32Array.from(nx), ID = Int32Array.from(id), TR = Int32Array.from(tr); G.meshH = function (x, z) { const gx = Math.floor((x - X0) / CS), gz = Math.floor((z - Z0) / CS); if (gx < 0 || gz < 0 || gx >= NN || gz >= NN) return -1e4; let best = -1e4; for (let k = first[gz * NN + gx]; k >= 0; k = NX_[k]) { const o = ID[k] * 3, a = TR[o], b = TR[o + 1], c = TR[o + 2], ux = P[b] - P[a], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vz = P[c + 2] - P[a + 2], d = ux * vz - vx * uz; if (Math.abs(d) < 1e-6) continue; const qx = x - P[a], qz = z - P[a + 2], s = (qx * vz - vx * qz) / d, t = (ux * qz - qx * uz) / d; if (s < -1e-3 || t < -1e-3 || s + t > 1.001) continue; const y = P[a + 1] + s * (P[b + 1] - P[a + 1]) + t * (P[c + 1] - P[a + 1]); if (y > best) best = y; } return best; }; }

    /* water: moat ring, river, lake, ponds and canals in one mesh, the falls in another */
    const wp = [], wn = [], wa = [], wi = [], wv = (u, v, y, fu, fv, fo, kd) => { const [x, z] = G.toW(u, v); wp.push(x, y, z); wn.push(0, 1, 0); wa.push(fv * FX + fu * UX, fv * FZ + fu * UZ, fo || 0, kd || 0); return wp.length / 3 - 1; }, wq = (a, b, c, d) => { const ax = wp[b * 3] - wp[a * 3], az = wp[b * 3 + 2] - wp[a * 3 + 2], bx = wp[c * 3] - wp[a * 3], bz = wp[c * 3 + 2] - wp[a * 3 + 2]; if (az * bx - ax * bz < 0) wi.push(a, c, b, a, d, c); else wi.push(a, b, c, a, c, d); };
    { let pr = null; const n = 150; for (let i = 0; i <= n; i++) { const a = (i / n) * TAU, re = G.edge(a), s = Math.sin(a), c = Math.cos(a), fl = K.angDiff(AR, a) > 0 ? 1 : -1, cur = [wv(s * 1350, c * 1350, WL, 0, 0), wv(s * (re - 120), c * (re - 120), WL, c * fl * 0.5, -s * fl * 0.5, 0, 0.25), wv(s * (re + 60), c * (re + 60), WL, c * fl * 0.5, -s * fl * 0.5, 0, 0.5)]; if (pr) { wq(pr[0], cur[0], cur[1], pr[1]); wq(pr[1], cur[1], cur[2], pr[2]); } pr = cur; } }
    { let pr = null; for (let r = G.edge(AR) - 60; r < 8900 && G.riverL(r) > 0.8; r += r > 6900 && r < 8300 ? 50 : 95) { const a = G.riverA(r), y = G.riverL(r), dn = (G.riverL(r) - G.riverL(r + 50)) / 50, fo = K.clamp(dn * 5, 0, 0.95), o = RHW - 2, cur = [-o, 0, o].map((e) => wv(Math.sin(a + e / r) * r, Math.cos(a + e / r) * r, y, Math.sin(a) * (0.9 + fo), Math.cos(a) * (0.9 + fo), fo, 0.4)); if (pr) { wq(pr[0], cur[0], cur[1], pr[1]); wq(pr[1], cur[1], cur[2], pr[2]); } pr = cur; } }
    // ponds: a sheet of water inside a ring of stones; canals: water between stone kerbs
    const B = new K.Builder(1), stone = { l: L.fieldstone, c: [0.62, 0.62, 0.58], rough: 0.55, rep: [6, 6] }; G.ponds = []; const pond = (u, v, r, y, sd) => { { const [px, pz] = G.toW(u, v); G.ponds.push([px, pz, r * 1.24]); } const n = 26, R = K.rng(sd), c = wv(u, v, y, 0.1, 0, 0, 0), ring = [], w = []; for (let i = 0; i < n; i++) { const a = (i / n) * TAU; w.push(1 + (K.vnoise(Math.sin(a) * 1.6 + sd, Math.cos(a) * 1.6 + sd * 1.7) - 0.5) * 0.42); } for (let i = 0; i < n; i++) { const a = (i / n) * TAU, q2 = r * w[i]; ring.push(wv(u + Math.sin(a) * q2, v + Math.cos(a) * q2, y, 0.1, 0, 0, 0.2)); } for (let i = 0; i < n; i++) { const b = ring[i], d = ring[(i + 1) % n]; const ax = wp[b * 3] - wp[c * 3], az = wp[b * 3 + 2] - wp[c * 3 + 2], bx = wp[d * 3] - wp[c * 3], bz = wp[d * 3 + 2] - wp[c * 3 + 2]; if (az * bx - ax * bz > 0) wi.push(c, b, d); else wi.push(c, d, b); } const m = Math.round((TAU * r) / 24); for (let i = 0; i < m; i++) { const a = ((i + R() * 0.5) / m) * TAU, t = (a / TAU) * n, k = Math.floor(t) % n, q2 = r * (w[k] + (w[(k + 1) % n] - w[k]) * (t - Math.floor(t))) + 5, [x, z] = G.toW(u + Math.sin(a) * q2, v + Math.cos(a) * q2), s = 1.1 + R() * 1.2; B.lump((x - sx) / S, (y - 10) / S, (z - sz) / S, s * 1.35, s * 0.85 + 0.7, s * 1.2, stone); } };
    const lk = place("lake"); pond(lk.u, lk.v, 385, GY + 2.5, 5); { let i = 0; for (const p of G.places) if (p.id === "park" && i++ % 2 === 0) pond(p.u, p.v, p.r * 0.42, GY + 2.5, 20 + i); } pond(-250, 7560, 120, G.landPV(-250, 7560) + 4, 61);
    G.canals = []; const canal = (pts, w) => { const c = []; for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; for (let k = 0; k < 7; k++) { const t = k / 7, f = (a, b, d, e) => 0.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t * t * t); c.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); } } c.push(pts[pts.length - 1]); let pr = null; G.canals.push({ pts: c, w }); for (let i = 0; i < c.length; i++) { const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, du = (b[0] - a[0]) / l, dv = (b[1] - a[1]) / l, y = G.landPV(c[i][0], c[i][1]) + 3, cur = [-1, 1].map((k) => wv(c[i][0] - dv * k * w, c[i][1] + du * k * w, y, du, dv, y > GY + 12 ? 0.55 : 0.03, 0.5)); const e = [-1, 1].map((k) => [c[i][0] - dv * k * (w + 5), c[i][1] + du * k * (w + 5), y]); if (pr) { wq(pr[0][0], cur[0], cur[1], pr[0][1]); for (const k of [0, 1]) { const T = (q3) => { const [x, z] = G.toW(q3[0], q3[1]); return [(x - sx) / S, (q3[2] + 0.5) / S, (z - sz) / S]; }; B.beam(T(pr[1][k]), T(e[k]), 1.15, 1.3, { l: L.ashlar, c: [0.62, 0.62, 0.59], open: true }); } } pr = [cur, e]; } };
    G.canalPts = [[[5130, G.backV(5130) + 30], [5060, 1160], [4700, 1620], [4180, 1760], [3560, 1610], [3010, 1370]], [[-5650, G.backV(-5650) + 30], [-5560, 1500], [-5250, 1900], [-4920, 2180], [-4540, 2740]]]; for (const c of G.canalPts) canal(c, 22);
    // waterfalls: down the cliffs into the canals, off the mountain behind the rock into the moat
    const fp = [], fn = [], fa = [], fi = [], NX = 6, fall = (u0, v0, du, dv, w, len) => { let y0 = 1e9, dist = 0; const n = 46, ends = [], sd = u0 * 0.01, H = []; for (let i = 0; i <= n; i++) { const t = (i / n) * len, wob = Math.sin(t / 130 + sd) * 14 + Math.sin(t / 47) * 5, u = u0 + du * t - dv * wob, v = v0 + dv * t + du * wob; let h = 0; for (const e of [-0.7, 0, 0.7]) { const [x, z] = G.toW(u - dv * e * w, v + du * e * w); h = Math.max(h, G.meshH(x, z)); } h = Math.min(y0, Math.max(h, WL - 6)); H.push([u, v, h]); y0 = h; }
      for (let i = 0; i <= n; i++) { const [u, v, h] = H[i], q = H[Math.max(0, i - 1)], st = i ? Math.hypot(len / n, q[2] - h) : 0, sl = K.clamp((q[2] - h) / (len / n) * 0.8, 0, 1), wd = w * (0.75 + 0.75 * (i / n) + 0.16 * Math.sin(i * 0.7 + sd)); dist += st; for (let k = 0; k <= NX; k++) { const e = (k / NX) * 2 - 1, pu = u - dv * e * wd, pv = v + du * e * wd, [x, z] = G.toW(pu, pv), g = Math.max(G.meshH(x, z), WL - 6), y = Math.max(h, Math.min(g, h + 30)) + 3 + (1 - e * e) * (4 + 5 * sl); fp.push(x + (dv * FX + du * UX) * 5 * sl, y, z + (dv * FZ + du * UZ) * 5 * sl); fn.push((dv * FX + du * UX) * sl, 1.1 - sl * 0.7, (dv * FZ + du * UZ) * sl); fa.push(e, dist, sl, wd); if (i && k) { const a = fp.length / 3 - 1, b = a - 1, c = a - NX - 1, d = c - 1; fi.push(a, b, d, a, d, c); } } if (i === 0 || i === n) ends.push([u, v, h]); if (i && sl > 0.75 && i % 9 === 0 && h > WL + 60) { const [x, z] = G.toW(u, v); G.falls.push({ x, z, y: h, top: q[2], w: wd, mid: 1 }); } } const [x, z] = G.toW(ends[1][0], ends[1][1]); G.falls.push({ x, z, y: ends[1][2], top: ends[0][2], w: w * 1.5 }); };
    fall(5150, G.backV(5150) - 420, 0, 1, 62, 440); fall(-5670, G.backV(-5670) - 430, 0, 1, 66, 450); for (const [deg, w] of [[128, 74], [-140, 86], [172, 60]]) { const a = deg * D2R, re = G.edge(a), r1 = re + 1250; fall(Math.sin(a) * r1, Math.cos(a) * r1, -Math.sin(a), -Math.cos(a), w, 1190); }
    const wg = geo(wp, wn, wa, "aW", wi); G.waterMat = G.waterMaterial(); const wm = (G.water = new THREE.Mesh(wg, G.waterMat)); wm.receiveShadow = true; wm.matrixAutoUpdate = false; wm.name = "villageWater"; group.add(wm);
    { const m = (G.fallMesh = new THREE.Mesh(geo(fp, fn, fa, "aW", fi), G.fallMaterial())); m.matrixAutoUpdate = false; m.renderOrder = 3; m.name = "villageFalls"; group.add(m); }
    const sg = K.geometry(B, S), sm = new THREE.Mesh(sg, K.material(true)); sm.position.set(sx, 0, sz); sm.receiveShadow = true; sm.updateMatrix(); sm.matrixAutoUpdate = false; sm.name = "villageStones"; group.add(sm); G.stones = sm; return G;
  };
  /** Height that stops an aircraft: ground, or the water where it stands higher. */
  G.solidH = function (x, z) { const [u, v] = G.toP(x, z), r = Math.hypot(u, v); if (r > 10600) return -1e9; const a = Math.atan2(u, v), re = G.edge(a); if (r < re + 60) return r > 1300 ? WL : -1e9; if (G.riverD(u, v) < -8) return Math.max(0, G.riverL(r)); return G.landPV(u, v); };
})(window.RJ);

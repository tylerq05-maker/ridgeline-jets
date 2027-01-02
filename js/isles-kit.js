/* Jet City: Caelora, the floating isles over the sea east of the home valley: plan, shape of the isles, rock, crystals, what is solid.
 * You come round the mountain and it hangs there: a green isle 1.2 km wide with a town round a lake, whose river drops 640 m into the sea. Above it
 * six isles climb in a spiral, each pouring its pond into the next one below, round an open well you can dive down, from the golden rings at the top
 * to the lake. Around them: a runway in the sky, a hollow rock full of crystals and a rock arch behind waterfalls, both to fly through, terraces of
 * flowers with windmills, a harbour for sky ships, hot pools under blossom trees, a glass villa.
 *   js/isles-kit.js    plan, rock, crystals, solids           js/isles-land.js   crystal rock, arch, water, bridges, trees
 *   js/isles-town.js   houses, hall, rings, harbour, villa    js/isles-live.js   people, sky ships, sky rays, light, sound
 * The isles, their buildings, ships, creatures and names are designs of our own.
 * Local frame: +z points towards the home runway, x to the right of someone looking there, 0 the shore of the lake. Three times life size. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, TK = RJ.temple; if (!LK || !W || !EK || !TK || !TK.vn) return;
  const IK = (RJ.isles = {}), L = LK.L, O = W.O, { mix, hsh } = W, vn = TK.vn, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, hyp = Math.hypot, clamp = LK.clamp, pow = Math.pow, seg = (b, l) => l[b.lod];
  const SITE = (IK.SITE = { x: 8200, z: -1500, y: 640, rot: -1.403 }), ss = (IK.ss = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); });
  IK.SEA = -SITE.y; IK.seg = seg;

  /* ======================= the plan =======================
   * x, z, y: middle and height of the meadow; rx, rz: half size; d: depth of the rock; k: 2 round … 4 boxy; wob: how ragged; roll: hills */
  const I = (IK.I = {}), add = (id, x, z, y, rx, rz, d, o) => (I[id] = Object.assign({ id, x, z, y, rx, rz, d, k: 2, wob: 1, roll: 6, seed: Object.keys(I).length * 7.3 + 1 }, o));
  const LAKE = (IK.LAKE = { r: 168, y: -2 });
  /** Streets of the town lie on terraces round the lake: distance from its middle, height. */
  IK.TERR = [[205, 4], [268, 13], [334, 25], [402, 38]];
  const town = (x, z) => { const r = hyp(x, z), T = IK.TERR; let y = 1.5; if (r > 186) { y = T[0][1]; for (let i = 1; i < T.length; i++) y += (T[i][1] - T[i - 1][1]) * ss(T[i][0] - 33, T[i][0] - 21, r); } return y; };
  add("main", 0, 0, 0, 640, 580, 370, { roll: 10, fine: 0.2, h: (x, z, q) => {
    const r = hyp(x, z), a = abs(Math.atan2(x, z)), back = ss(1.75, 2.3, a), riv = z > 100 ? ss(30, 17, abs(x)) : 0; let y = mix(town(x, z), 4 + 62 * ss(300, 470, r) * (0.55 + 0.45 * sin(a * 7 + 1)) + 20 * ss(220, 320, r), back) * ss(1, 0.9, q);
    y = mix(y, -11, ss(LAKE.r + 9, LAKE.r - 12, r)); return mix(y, -8, riv); }, flat: (x, z) => Math.max(ss(1.95, 1.7, abs(Math.atan2(x, z))), ss(330, 290, hyp(x, z))) });
  // the spiral, from the lowest to the highest; pond in the middle, a stream to the edge
  IK.ST = [0, 1, 2, 3, 4, 5].map((i) => { const a = (280 - 40 * i) * (PI / 180), R = 290; return add("s" + i, sin(a) * R, cos(a) * R, 196 + i * 124, 150, 150, 96, { roll: 3, wob: 0.55, h: (x, z) => mix(0, -7, ss(66, 52, hyp(x, z))) }); });
  IK.ST.forEach((s, i) => { const t = i ? IK.ST[i - 1] : { x: 0, z: 0 }; s.out = Math.atan2(t.x - s.x, t.z - s.z); const h0 = s.h, c = cos(s.out), n = sin(s.out); s.h = (x, z) => { const u = x * n + z * c, v = x * c - z * n; return u > 30 ? Math.min(h0(x, z), mix(0, -5, ss(15, 8, abs(v)))) : h0(x, z); }; });
  IK.RINGS = { y: 985, r: [176, 152, 130] };
  add("strip", -1260, 60, 64, 210, 905, 170, { k: 5, wob: 0.34, roll: 9, h: () => 0, flat: (x) => ss(150, 110, abs(x + 20)) }); IK.RW = { x: -55, len: 1560, wid: 46 };
  add("farm", -800, -1020, -70, 350, 320, 190, { roll: 2, h: (x, z, q) => { const v = (1 - q) * 9 + 1.1 * sin(Math.atan2(x, z) * 3), n = Math.floor(v), f = v - n; return 11 * (Math.max(0, n) + ss(0.86, 1, f) * (v > 0 ? 1 : 0)); } });
  add("blossom", 640, -1240, 90, 300, 270, 180, { roll: 9, h: (x, z, q) => 34 * ss(0.95, 0.4, q) });
  add("harbour", 640, 1080, -55, 250, 215, 150, { roll: 2, h: () => 0, flat: () => 1 });
  add("villa", 1230, -640, 165, 190, 165, 130, { roll: 2, h: () => 0, flat: () => 1, wob: 0.6 });
  /** Two rocks with a hole along z: half length, edge of the mouth, half width, height of the meadow over the axis, depth under it, radius of the hole. */
  IK.GEO = { id: "geode", x: 1180, z: 330, y: -80, L: 300, lip: 104, W: 290, T: 176, D: 330, ri: 92, belly: 26, seed: 11, pw: 2.6 };
  IK.VEIL = { id: "veil", x: -560, z: 1290, y: -70, L: 78, lip: 132, W: 262, T: 176, D: 270, ri: 112, belly: 4, seed: 23, pw: 5 };
  // small isles in between: rocks with a tree, a hut, a garden
  IK.STRAY = []; { const R = LK.rng(77), far = (x, z, y, r) => { for (const k in I) { const q = I[k]; if (hyp(x - q.x, z - q.z) < Math.max(q.rx, q.rz) * 0.9 + r + 46 && abs(y - q.y) < 420) return false; } for (const g of [IK.GEO, IK.VEIL]) if (abs(x - g.x) < g.W + r + 60 && abs(z - g.z) < 1100) return false; return !(abs(x + 1315) < 150 + r) && !(hyp(x, z) < 480) && !(abs(x) < 90 + r && z > 0) && !IK.STRAY.some((q) => hyp(x - q.x, z - q.z) < q.rx + r + 70); };
    for (let g = 0; IK.STRAY.length < 22 && g < 4000; g++) { const a = R() * TAU, q = 640 + R() * 1250, x = sin(a) * q, z = cos(a) * q, r = 26 + R() * R() * 62, y = -190 + R() * 560; if (!far(x, z, y, r)) continue; IK.STRAY.push(add("i" + IK.STRAY.length, x, z, y, r * (0.85 + R() * 0.3), r, r * (1.3 + R() * 0.9), { roll: r * 0.14, stray: true, h: () => 0, kind: Math.floor(R() * 5) })); } }

  /* ======================= shape ======================= */
  const edge = (s, a) => 1 + s.wob * (0.085 * sin(2 * a + s.seed) + 0.06 * sin(3 * a + s.seed * 2.1) + 0.045 * sin(5 * a + s.seed * 3.3) + 0.028 * sin(9 * a + s.seed) + 0.016 * sin(17 * a + s.seed * 4));
  /** Distance from the middle to the rim in direction a. */
  const rim = (IK.rim = (s, a) => edge(s, a) / pow(pow(abs(sin(a)) / s.rx, s.k) + pow(abs(cos(a)) / s.rz, s.k), 1 / s.k));
  /** 0 in the middle … 1 at the rim (x, z from the middle of the isle). */
  IK.q = (s, x, z) => hyp(x, z) / rim(s, Math.atan2(x, z));
  /** Height of the meadow over the isle's own y. */
  const top = (IK.top = (s, x, z, q) => { q = q == null ? IK.q(s, x, z) : q; const f = s.flat ? s.flat(x, z) : 0; return s.h(x, z, q) + s.roll * (1 - f) * (vn(x / 74 + s.seed, 0.5, z / 74) * 2 - 0.7) * ss(1, 0.82, q) - 3.4 * ss(0.965, 1, q); });
  /** The rock below: share of the radius and depth, u = 0 at the rim … 1 under the middle. */
  const under = (s, a, u) => { const v = u < 0.36 ? u / 0.36 : 1, w = u < 0.36 ? 0 : (u - 0.36) / 0.64, led = 0.028 * sin(v * 15 + 2.4 * sin(a * 3 + s.seed)) * v, q = (1 + 0.012 * ss(0, 0.05, u) - 0.17 * pow(v, 1.5) + led) * (1 - w) * (u > 0 && u < 0.36 ? 1 + 0.05 * (vn(a * 9, v * 3, s.seed) - 0.5) : 1), r = rim(s, a), x = sin(a) * r * q, z = cos(a) * r * q; let d = s.d * (0.33 * v + 0.67 * (1 - pow(1 - w, 1.7)));
    if (w > 0 && w < 1) { const e = vn(x / (s.rx * 0.24) + 5, s.seed, z / (s.rz * 0.24)), g = 1 - abs(2 * vn(x / (s.rx * 0.13), s.seed + 4, z / (s.rz * 0.13)) - 1); d += s.d * (0.36 * (e - 0.5) + 0.5 * (g * g * g - 0.2)) * sin(w * PI); } return [x, -d, z, q]; };
  IK.under = under;
  const BAND = [[1.12, 1.02, 0.84], [1.0, 0.82, 0.66], [1.16, 1.08, 0.94], [0.92, 0.72, 0.68], [1.02, 0.9, 0.86], [0.7, 0.6, 0.72], [0.82, 0.78, 0.92], [0.46, 0.45, 0.66]];
  /** Layered rock: colour by depth below the meadow (D: full depth), wavy, darker in the cracks. */
  const strata = (IK.strata = (x, y, z, dep, D) => { const t = clamp(dep / D + 0.06 * (vn(x / 60, 1, z / 60) - 0.5), 0, 0.999) * 7.2 + 0.35 * sin(dep / 7 + x / 90), i = clamp(Math.floor(t), 0, 7), c = BAND[i], e = BAND[Math.min(7, i + 1)], f = ss(0.72, 1, t - i), k = 0.66 + 0.5 * vn(x / 17, y / 9, z / 17), m = ss(0.58, 0.8, vn(x / 26 + 9, y / 60, z / 26)) * ss(D * 0.5, 0, dep) * 0.75; return [0, 1, 2].map((n) => mix(mix(c[n], e[n], f) * k, [0.34, 0.46, 0.17][n] * (0.7 + k * 0.4), m)); });
  const GRASS = [[0.62, 0.8, 0.34], [0.46, 0.68, 0.28], [0.84, 0.9, 0.46]];
  const meadow = (IK.meadow = (x, z, s) => { const a = vn(x / 52 + s.seed, 2, z / 52), c = vn(x / 13, 7, z / 13), t = s.tint || [1, 1, 1]; return [0, 1, 2].map((n) => mix(mix(GRASS[1][n], GRASS[0][n], ss(0.25, 0.75, a)), GRASS[2][n], ss(0.6, 0.9, c) * 0.7) * (0.82 + 0.3 * c) * t[n]); });
  const TOPM = O(L.gravel, [1, 1, 1], { rep: [11, 11] }), ROCK = O(L.rock, [1, 1, 1], { rep: [34, 30] });
  /** One isle: meadow and rock. o.col(x, z, q, y) may paint the meadow itself. */
  IK.isle = (s) => function* (b) {
    const big = s.stray ? 0.34 : s.rz > 800 ? 1.25 : s.rx > 500 ? 1.15 : s.rx < 200 ? 0.6 : 0.85, n = Math.max(12, Math.round(seg(b, [132, 64, 26]) * big)), m = Math.max(3, Math.round(seg(b, [44, 20, 7]) * big * (s.fine ? 1.5 : 1))), m2 = Math.max(7, Math.round(seg(b, [34, 18, 9]) * Math.min(1, big))), F = s.fine, ang = (i) => { const u = i / n; if (!F) return u * TAU; /* the gorge of the river wants a finer net */ const k = 0.14; return u < k ? (u / k) * F : u > 1 - k ? TAU - ((1 - u) / k) * F : F + ((u - k) / (1 - 2 * k)) * (TAU - 2 * F); }; b.push(s.x, s.y, s.z, 0);
    W.skin(b, n, m, (i, j) => { const t = 1 - j / m, a = ang(i), q = pow(t, 0.86), r = rim(s, a) * q, x = sin(a) * r, z = cos(a) * r, y = top(s, x, z, q); let c = s.col && s.col(x, z, q, y); if (!c) c = meadow(x, z, s); if (q > 0.97) c = [0.3, 0.42, 0.14]; return [x, y, z, c[0], c[1], c[2]]; }, TOPM, { loop: true, col: (p) => [p[3], p[4], p[5]] }); yield;
    W.skin(b, n, m2, (i, j) => { const u = pow(1 - j / m2, 1.25), a = ang(i), p = under(s, a, u), dep = -p[1]; p[1] = u === 0 ? top(s, p[0], p[2], 1) : p[1]; const c = dep < 1 ? [0.34, 0.46, 0.15] : dep < s.d * 0.035 ? [0.36, 0.26, 0.17] : strata(p[0], p[1], p[2], dep, s.d); return [p[0], p[1], p[2], c[0], c[1], c[2]]; }, ROCK, { loop: true, col: (p) => [p[3], p[4], p[5]], uv: (p, i, j) => [((i / n) * TAU * s.rx * 0.8) / 34, p[1] / 30 + (1 - j / m2) * s.rx * 0.012] }); yield;
    // the stone that carries the isle: clusters of crystals round the keel
    if (!s.bare) { const R = LK.rng(Math.round(s.seed * 31)), k = s.stray ? 5 : s.rx > 500 ? 26 : 13, c = IK.CRY[Math.floor(s.seed) % IK.CRY.length]; for (let i = 0; i < k; i++) { const a = R() * TAU, u = 0.62 + R() * 0.36, p = under(s, a, u), g = s.d * (0.13 + R() * 0.17) * (s.rx > 500 ? 0.62 : 1), v = R(); if (b.lod > 1 && i % 2) continue; IK.druse(b, [p[0], p[1] + g * 0.34, p[2]], [sin(a) * (1 - u), -1, cos(a) * (1 - u)], g * (1 + v * 0.5), v < 0.3 ? IK.CRY[(Math.floor(s.seed) + 1) % 5] : c, i + s.seed); } } b.pop(); yield;
  };

  /* ======================= crystals ======================= */
  IK.CRY = [[0.34, 0.92, 0.95], [0.98, 0.5, 0.78], [0.72, 0.52, 1.0], [1.0, 0.76, 0.34], [0.5, 1.0, 0.72]];
  /** A six-sided crystal from p along d (any length), radius r, height h; it glows by itself after dark. */
  IK.gem = (b, p, d, r, h, c, o) => {
    const l = hyp(...d), D = d.map((v) => v / l), u = abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; let s = [D[1] * u[2] - D[2] * u[1], D[2] * u[0] - D[0] * u[2], D[0] * u[1] - D[1] * u[0]]; const q = hyp(...s); s = s.map((v) => v / q); const t = [D[1] * s[2] - D[2] * s[1], D[2] * s[0] - D[0] * s[2], D[0] * s[1] - D[1] * s[0]], n = b.lod > 1 ? 4 : 6;
    const P = (k, y, e) => { const a = (k / n) * TAU, x = cos(a) * r * e, z = sin(a) * r * e; return [0, 1, 2].map((i) => p[i] + D[i] * y * h + s[i] * x + t[i] * z); }, tip = [0, 1, 2].map((i) => p[i] + D[i] * h + s[i] * r * 0.25);
    for (let k = 0; k < n; k++) { const f = 0.62 + 0.42 * hsh(k + Math.round(h * 7), 3), m = O(L.plain, c.map((v) => v * f), Object.assign({ w: 253, skip: "" }, o)), m2 = O(L.plain, c.map((v) => Math.min(1, v * f * 1.25 + 0.1)), Object.assign({ w: 253, skip: "" }, o)); const a = P(k, 0, 0.8), e = P(k + 1, 0, 0.8), g = P(k + 1, 0.7, 1), i = P(k, 0.7, 1), mid = [0, 1, 2].map((v) => a[v] + e[v] - 2 * p[v]); b.q4(a, e, g, i, mid, m); b.q4(i, g, tip, tip, mid.map((v, w) => v + D[w] * r), m2); }
  };

  /** A bunch: one long crystal and shorter ones leaning away from it. */
  IK.druse = (b, p, d, h, c, seed) => { const n = b.lod > 1 ? 1 : b.lod ? 3 : 6; for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, t = i ? 0.3 + 0.25 * hsh(i, Math.round(seed * 9)) : 0, k = i ? 0.72 - i * 0.07 : 1, u = [p[0] + sin(a) * t * h * 0.5, p[1], p[2] + cos(a) * t * h * 0.5]; IK.gem(b, u, [d[0] + sin(a) * t * 1.5, d[1], d[2] + cos(a) * t * 1.5], h * (b.lod > 1 ? 0.2 : 0.13) * (0.6 + k * 0.4), h * k, c); } };

  /* ======================= what is solid =======================
   * LK's boxes do not fit round rocks: an isle answers itself. body: { x, z, y, R, top(x, z) → height or −1e9, hit(x, y, z) } */
  const bodyOf = (s) => ({ x: s.x, z: s.z, y: s.y, R: Math.max(s.rx, s.rz) * 1.24, top: (x, z) => { const q = IK.q(s, x, z); return q < 1 ? top(s, x, z, q) : -1e9; }, hit: (x, y, z) => { if (y < -s.d * 1.1) return false; const q = IK.q(s, x, z); if (q >= 1) return false; if (y > top(s, x, z, q)) return false; const d = q > 0.84 ? s.d * 0.33 * clamp((1 - q) / 0.16, 0, 1) : s.d * (0.33 + 0.67 * (1 - pow(q / 0.84, 1.7))); return y > -d * 0.94; } });
  /** The rocks with a hole: outer and inner surface at angle f round the axis (0 up) and s = −1 … 1 along it. */
  IK.out = (g, f, s) => { const c = cos(f), n = sin(f), R = 1 / hyp(n / g.W, c / (c > 0 ? g.W * 0.94 : g.D)), dome = g.lip + (R * (1 + 0.07 * sin(f * 3 + g.seed) + 0.05 * sin(f * 5 + s * 3 + g.seed) + 0.16 * (vn(n * 2.4 + g.seed, c * 2.4, s * 2.4) - 0.5) + 0.13 * (1 - abs(2 * vn(n * 6 + g.seed, c * 6, s * 5) - 1) - 0.5)) - g.lip) * pow(Math.max(0, 1 - pow(abs(s), g.pw)), 0.56); return c > 0.05 ? Math.min(dome, g.T / c) : dome; };
  IK.inn = (g, f, s) => mix(g.ri + g.belly * (1 - s * s) + 7 * (vn(sin(f) * 2 + 3, cos(f) * 2, s * 5) - 0.5), g.lip, pow(abs(s), 9));
  const ringBody = (g) => ({ x: g.x, z: g.z, y: g.y, R: Math.max(g.W, g.L) * 1.25, top: (x, z) => { const s = z / g.L; if (abs(s) >= 0.97) return -1e9; const f = Math.atan2(x, g.T), r = IK.out(g, f, s); return r * cos(f) > g.T - 2 ? g.T : -1e9; }, hit: (x, y, z) => { const s = z / g.L; if (abs(s) >= 1) return false; const r = hyp(x, y), f = Math.atan2(x, y); return r < IK.out(g, f, s) - 2 && r > IK.inn(g, f, s) + 1; } });
  IK.BODY = [...Object.values(I).map(bodyOf), ringBody(IK.GEO), ringBody(IK.VEIL)];
  /** Where the middle of the runway lies in the world. */
  IK.world = (x, z) => { const c = cos(SITE.rot), n = sin(SITE.rot); return [SITE.x + x * c + z * n, SITE.z - x * n + z * c]; };
  if (RJ.airports && RJ.airports.add) { const s = I.strip, p = IK.world(s.x + IK.RW.x, s.z); RJ.airports.add({ id: "skylark", name: "Skylark Strip", short: "Skylark", kind: "estate", x: p[0], z: p[1], yaw: SITE.rot, len: IK.RW.len, wid: IK.RW.wid, elev: SITE.y + s.y + 0.4, R: 1400, hard: "A runway on a floating isle: both ends stop in mid-air", paved: [[95, 0, 60, 330], [30, 0, 10, 640], [0, 700, 30, 16], [0, -700, 30, 16]] }); }
})(window.RJ);

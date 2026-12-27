/* Jet City — Velarra, the racing city: plan of the circuit, its ground, its materials and the tools it is built with.
 * A Grand Prix circuit of nearly eight kilometres with a live race on it. The track leaps over the river gorge on two bridges (the way
 * through the gorge stays free below them), climbs a spiral on the far bank, runs through three colossal tyres and comes back over a hill.
 *   js/race-kit.js   plan, ground, materials, car, tools      js/race-track.js  road, stands, pits, bridges, spiral
 *   js/race-city.js  infield, hill and town                   js/race-live.js   the race, screens, crowd, sound
 * The city, its ten teams, their colours and names, the cars and the monuments are designs of our own.
 * Local frame: +z is the way the cars run on the main straight, the finish line is at 0, the infield lies towards +x. One metre of racing is K here. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, GK = RJ.goal; if (!LK || !W || !EK || !GK) return;
  const { mix, hsh } = W, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, hyp = Math.hypot, clamp = LK.clamp;
  const RK = (RJ.race = {}), K = (RK.K = 3), SITE = (RK.SITE = { x: 525, z: -5260, y: 186, rot: 2.6116 });
  RK.HW = 21; RK.KERB = 26; RK.WALL = 45; // half the road, outer edge of the kerbs, the walls (metres from the middle)
  // homes that made way (numbers of js/homes.js)
  LK.noHome = LK.noHome || new Set(); for (const n of [5, 194, 201, 216, 224]) LK.noHome.add(n);

  /* ======================= the circuit ======================= */
  // on the far bank everything is measured from M: a metres away from the gorge, b metres along it
  const M = (RK.M = [704, 1381]), E1 = [0.834, 0.551], E2 = [0.551, -0.834]; RK.far = (a, b) => [M[0] + E1[0] * a + E2[0] * b, M[1] + E1[1] * a + E2[1] * b];
  const f = RK.far, SP = (RK.SPIRAL = { c: f(350, 809), r: 170 });
  /** Corners: [x, z], radius, height there, steepness of the bank (1 normal). */
  const V = [[[0, 916], 330, 0, 1.5], [f(520, 0), 205, -9, 1], [f(520, 979), 170, 2, 1.1], [f(180, 979), 170, 14, 1.1], [f(180, 639), 170, 26, 1.1], [f(520, 639), 170, 37, 1.1], [f(520, 979), 170, 49, 1.1],
    [[940, 365], 230, 3, 1], [[940, -250], 170, -4, 0.7], [[838, -420], 170, 9, 0.7], [[905, -640], 170, 28, 0.7], [[822, -950], 175, 44, 1], [[520, -1010], 260, 47, 0.8], [[290, -870], 260, 42, 0.8], [[0, -940], 165, 22, 1.3]];
  const T = (RK.T = (function () {
    // lines and arcs, then evened out so that the bend grows and fades as it does on a real road
    const n = V.length, P = [], put = (x, z, y, k) => P.push([x, z, y, k]); const cut = V.map(([p, r], i) => { const a = V[(i + n - 1) % n][0], c = V[(i + 1) % n][0], u = [a[0] - p[0], a[1] - p[1]], v = [c[0] - p[0], c[1] - p[1]], lu = hyp(...u), lv = hyp(...v), co = (u[0] * v[0] + u[1] * v[1]) / lu / lv, h = Math.acos(clamp(co, -1, 1)) / 2, t = r / Math.tan(h); return { u: [u[0] / lu, u[1] / lu], v: [v[0] / lv, v[1] / lv], h, t }; });
    for (let i = 0; i < n; i++) { const [p, r, y, k] = V[i], q = cut[i], j = (i + 1) % n, a = [p[0] + q.u[0] * q.t, p[1] + q.u[1] * q.t], b = [p[0] + q.v[0] * q.t, p[1] + q.v[1] * q.t], w = [q.u[0] + q.v[0], q.u[1] + q.v[1]], lw = hyp(...w), d = r / sin(q.h), c = [p[0] + (w[0] / lw) * d, p[1] + (w[1] / lw) * d]; let a0 = Math.atan2(a[0] - c[0], a[1] - c[1]), a1 = Math.atan2(b[0] - c[0], b[1] - c[1]); while (a1 - a0 > PI) a1 -= TAU; while (a1 - a0 < -PI) a1 += TAU; const m = Math.max(2, Math.round(abs(a1 - a0) * r / 5)), sp = i >= 2 && i <= 6 ? 6 : 0; for (let e = 0; e <= m; e++) { const t = e / m, g = mix(a0, a1, t); put(c[0] + sin(g) * r, c[1] + cos(g) * r, y + sp * (t * 2 - 1), k); }
      const o = V[j], e = cut[j], z = [o[0][0] + e.u[0] * e.t, o[0][1] + e.u[1] * e.t], l = hyp(z[0] - b[0], z[1] - b[1]), s = Math.floor(l / 5), y1 = y + sp, y2 = o[2] - (j >= 2 && j <= 6 ? 6 : 0); for (let g = 1; g < s; g++) put(mix(b[0], z[0], g / s), mix(b[1], z[1], g / s), mix(y1, y2, (g / s) * (g / s) * (3 - 2 * g / s)), mix(k, o[3], g / s)); }
    const even = (Q, st) => { const D = [0]; for (let i = 1; i <= Q.length; i++) { const a = Q[i - 1], b = Q[i % Q.length]; D.push(D[i - 1] + hyp(b[0] - a[0], b[1] - a[1])); } const len = D[Q.length], m = Math.round(len / st), R = []; let j = 0; for (let i = 0; i < m; i++) { const d = (i * len) / m; while (D[j + 1] < d) j++; const t = (d - D[j]) / (D[j + 1] - D[j] || 1), a = Q[j], b = Q[(j + 1) % Q.length]; R.push(a.map((v, k) => mix(v, b[k], t))); } return R; };
    const soft = (Q, w, c, times) => { const m = Q.length; for (let z = 0; z < times; z++) for (const k of c) { const v = Q.map((q) => q[k]); let s = 0; for (let i = -w; i <= w; i++) s += v[(i + m) % m]; for (let i = 0; i < m; i++) { Q[i][k] = s / (w * 2 + 1); s += v[(i + w + 1) % m] - v[(i - w + m) % m]; } } };
    let Q = even(P, 5); for (const q of Q) if (abs(q[0]) < 4 && q[1] < 780) q[2] = q[1] > -470 ? 0 : 18 * Math.pow(clamp((-470 - q[1]) / 300, 0, 1), 1.3); // the main straight is level
    soft(Q, 6, [0, 1], 3); soft(Q, 14, [2, 3], 3); Q = even(Q, 10); const m = Q.length;
    // start counting at the finish line
    let at = 0, best = 1e9; Q.forEach((q, i) => { const d = hyp(q[0], q[1]); if (d < best) { best = d; at = i; } }); Q = Q.slice(at).concat(Q.slice(0, at)); const sh = Q[0][1]; void sh;
    const D = [0]; for (let i = 1; i <= m; i++) { const a = Q[i - 1], b = Q[i % m]; D.push(D[i - 1] + hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2])); }
    const H = Q.map((_, i) => { const a = Q[(i + m - 1) % m], b = Q[(i + 1) % m], l = hyp(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; }), C = H.map((_, i) => { const a = H[(i + m - 1) % m], b = H[(i + 1) % m]; return Math.asin(clamp(a[1] * b[0] - a[0] * b[1], -1, 1)) / (D[1] * 2); }); // bend: + to the left (towards +x on the straight)
    for (let z = 0; z < 3; z++) { const v = C.slice(); for (let i = 0; i < m; i++) C[i] = (v[(i + m - 1) % m] + v[i] * 2 + v[(i + 1) % m]) / 4; }
    const B = C.map((c, i) => clamp(c * 46 * Q[i][3], -0.3, 0.3)); for (let z = 0; z < 6; z++) { const v = B.slice(); for (let i = 0; i < m; i++) B[i] = (v[(i + m - 1) % m] + v[i] * 2 + v[(i + 1) % m]) / 4; }
    // a banked bend keeps its inner edge down and lifts the outer one
    { const l = B.map((b) => [Math.tan(abs(b)) * 38]); soft(l, 6, [0], 3); Q.forEach((q, i) => (q[2] += l[i][0])); } for (let i = 1; i <= m; i++) { const a = Q[i - 1], b = Q[i % m]; D[i] = D[i - 1] + hyp(b[0] - a[0], b[1] - a[1], b[2] - a[2]); } H.forEach((h, i) => { const a = Q[(i + m - 1) % m], b = Q[(i + 1) % m]; h[2] = (b[2] - a[2]) / hyp(b[0] - a[0], b[1] - a[1]); });
    return { n: m, len: D[m], D, Q, H, C, B, step: D[m] / m };
  })());
  /** The place of a point s metres round the lap, d metres to the left of the middle and h above the road: [x, y, z]. Left is +x on the straight. */
  RK.at = function (s, d, h, out) { const n = T.n; let u = (s / T.len) % 1; if (u < 0) u += 1; u *= n; const i = Math.floor(u) % n, j = (i + 1) % n, t = u - Math.floor(u), a = T.Q[i], b = T.Q[j], g = T.H[i], e = T.H[j], hx = mix(g[0], e[0], t), hz = mix(g[1], e[1], t), k = mix(T.B[i], T.B[j], t); d = d || 0; const p = out || [0, 0, 0]; p[0] = mix(a[0], b[0], t) + hz * d; p[2] = mix(a[1], b[1], t) - hx * d; p[1] = mix(a[2], b[2], t) - d * Math.tan(k) + (h || 0); return p; };
  /** Way the road runs there: [x, z, climb], and its bank and bend. */
  RK.dir = (s) => { let u = (s / T.len) % 1; if (u < 0) u += 1; return T.H[Math.floor(u * T.n) % T.n]; };
  const pick = (A) => (s) => { let u = (s / T.len) % 1; if (u < 0) u += 1; u *= T.n; const i = Math.floor(u) % T.n; return mix(A[i], A[(i + 1) % T.n], u - Math.floor(u)); }; RK.bank = pick(T.B); RK.bend = pick(T.C);
  /** Metres round the lap closest to a point (only looked for between s0 and s1). */
  RK.near = (x, z, s0, s1) => { let b = 0, d = 1e9; for (let s = s0 || 0; s < (s1 || T.len); s += 5) { const p = RK.at(s), e = hyp(p[0] - x, p[2] - z); if (e < d) { d = e; b = s; } } return b; };
  // landmarks along the lap
  const g1 = RK.near(...M, 600, 2600), m2 = f(83, 979), g2 = RK.near(...m2, 3600, 5600); RK.B1 = [g1 - 185, g1 + 165]; RK.B2 = [g2 - 250, g2 + 185]; // the two bridges
  RK.HX0 = RK.near(...f(520, 700), 1700, 3000); RK.HX1 = RK.B2[0]; // the spiral: from here on the road leaves the ground
  RK.TYRE = RK.near(940, 60, 4400, 6500);
  // places inside the lap that stay clear of trees: [x, z, radius]
  RK.PLAY = [[480, 190, 275], [655, -262, 100], [455, -655, 150], [178, 44, 60], [310, -230, 110], [560, 560, 170], [262, 610, 150], [530, 439, 80], [178, 0, 80], [178, 250, 80], [178, -250, 80], [262, 300, 40], [262, 430, 40], [380, 470, 44], [392, 392, 60], [420, -120, 40], [735, 0, 34], [738, 160, 34], [735, -120, 34], [500, -400, 40]];
  /** Does the road stand on the ground there? */
  RK.onGround = (s) => { s = ((s % T.len) + T.len) % T.len; return !((s > RK.B1[0] && s < RK.B1[1]) || (s > RK.HX0 && s < RK.B2[1])); };

  /* ======================= the ground ======================= */
  LK.plan((gen, plan, sites) => {
    const ops = [], set = (op, a, b, e0, e1, r, fall, o) => ops.push(Object.assign({ op, x0: a[0], z0: a[1], x1: b[0], z1: b[1], e0, e1: e1 == null ? e0 : e1, r, fall, wob: 0 }, o));
    set("set", [470, -40], [470, 640], -1.6, null, 380, 150); set("set", [-70, -620], [-70, 700], -1.6, null, 260, 150); set("set", [-340, -330], [-340, 420], -1.6, null, 210, 170); // infield, stands, town
    set("set", [440, -650], [560, -650], 41, null, 150, 170); // the hill with the wheel
    set("set", f(400, 60), f(400, 860), -10.5, null, 215, 60); // the far bank
    set("set", [385, 190], [595, 190], -11, null, 112, 34, { bowl: 6 }); // the lagoon inside the lap
    // under the road: strips that lean with it. Each begins exactly where the one before it ends (half) and leans across (gx, gz)
    const st = 45, cr = cos(SITE.rot), sr = sin(SITE.rot), rt = (x, z) => [x * cr + z * sr, -x * sr + z * cr];
    for (const s of [RK.B1[1], RK.B2[1]]) { const a = RK.at(s - (s === RK.B1[1] ? 90 : 0)), b = RK.at(s + 30); set("cut", [a[0], a[2]], [b[0], b[2]], a[1] - 2.2, b[1] - 2.2, 50, 40); }
    for (const [s0, s1] of [[RK.B2[1], T.len + RK.B1[0]], [RK.B1[1], RK.HX0]]) { const m = Math.ceil((s1 - s0) / st); for (let i = 0; i < m; i++) { const u = mix(s0, s1, i / m), v = mix(s0, s1, (i + 1) / m), a = RK.at(u), b = RK.at(v), l = hyp(b[0] - a[0], b[2] - a[2]), d = rt((b[0] - a[0]) / l, (b[2] - a[2]) / l), A = rt(a[0], a[2]), k = Math.tan(RK.bank((u + v) / 2)), N = [d[1] * -k, -d[0] * -k], o = N[0] * A[0] + N[1] * A[1];
      let q = 9; for (let e = 0; e <= 6; e++) for (const g of [-46, -23, 0, 23, 46]) q = Math.min(q, RK.at(mix(u, v, e / 6), g)[1] - (mix(a[1], b[1], e / 6) - g * k)); q -= 1.7 + o;
      set("set", [a[0], a[2]], [b[0], b[2]], a[1] + q, b[1] + q, 58, i && i < m - 1 ? 74 : 34, { gx: N[0], gz: N[1], half: [-d[0], -d[1], -(d[0] * A[0] + d[1] * A[1])] }); } }
    for (const [a, b, r] of [[[470, -40], [470, 640], 390], [[-70, -620], [-70, 700], 270], [[-340, -330], [-340, 420], 230], [[440, -650], [560, -650], 190], [f(400, 60), f(400, 860), 230]]) { set("dry", a, b, 0, null, r, 0); set("open", a, b, 0, null, r, 30, { wob: 9 }); set("mown", a, b, 0, null, r + 20, 50, { lush: true, park: true }); }
    for (let s = 0; s < T.len; s += st * 2) { const a = RK.at(s), b = RK.at(s + st * 2); if (!RK.onGround(s) && !RK.onGround(s + st * 2)) continue; set("open", [a[0], a[2]], [b[0], b[2]], 0, null, 82, 26, { wob: 8 }); set("mown", [a[0], a[2]], [b[0], b[2]], 0, null, 86, 40, { lush: true, park: true }); }
    const R = LK.rng(17), tr = [], keep = (x, z, m) => { for (let s = 0; s < T.len; s += 20) { const p = RK.at(s); if (hyp(p[0] - x, p[2] - z) < m) return false; } return !(RK.PLAY || []).some(([a, b, r]) => hyp(a - x, b - z) < r); };
    for (const [x, z, r, n] of [[420, 470, 60, 9], [700, 470, 80, 12], [790, 40, 60, 9], [800, -150, 60, 9], [560, -60, 60, 8], [430, -20, 50, 6], [330, -430, 90, 14], [640, -470, 90, 12], [720, -720, 80, 10], [270, -640, 70, 10], [150, 480, 50, 6], [120, 740, 60, 8], [400, 730, 70, 10], [-560, 120, 60, 10], [-560, -200, 60, 10], [-200, -700, 80, 12], [f(440, 420)[0], f(440, 420)[1], 90, 14], [f(200, 300)[0], f(200, 300)[1], 80, 12]]) for (let i = 0; i < n; i++) { const a = R() * TAU, e = Math.sqrt(R()) * r, u = x + cos(a) * e, v = z + sin(a) * e; if (keep(u, v, 74)) tr.push([u, v, [3, 4, 3, 2, 1][Math.floor(R() * 5)], 26 + R() * 20]); }
    EK.works(sites, "velarra", SITE, 2350, ops, tr);
  });

  /* ======================= teams and state ======================= */
  /** Ten teams of our own: name, short form, main colour, second colour. */
  RK.TEAMS = [["COMET", "COM", 0xf4c41c, 0x15171c], ["GLACIER", "GLA", 0xeaf3f8, 0x159fdc], ["EMBERLINE", "EMB", 0xe2300c, 0xf6f2ea], ["MANTIS", "MAN", 0x1fa848, 0xd8f03a], ["THUNDERHOOF", "THU", 0x2450d0, 0xf2b52a], ["VIOLET NINE", "VIO", 0x7428cc, 0xff7ad0], ["SUNDIAL", "SUN", 0xff7414, 0x14224a], ["NIGHTJAR", "NIG", 0x181b22, 0xee2438], ["TIDEWAY", "TID", 0x0d9690, 0xf4f4ee], ["ROSE ARROW", "ROS", 0xe6347f, 0x1c1c4a]].map(([name, tag, a, b]) => ({ name, tag, a, b, A: LK.rgb(a), B: LK.rgb(b) }));
  const hx = (h) => "#" + h.toString(16).padStart(6, "0"); RK.hex = hx;
  /** What the place shares: gkC: x noise of the crowd, z place of the wave; gkG colour and strength of the light show; gkS picture on the screens. */
  const U = (RK.U = { gkC: { value: new THREE.Vector4(0.4, 0, -9, 0) }, gkG: { value: new THREE.Vector4(1, 0.8, 0.4, 0) }, gkS: { value: null }, gkT: { value: null } }), mats = {}, one = (k, f) => () => mats[k] || (mats[k] = f()), L = LK.L, X = LK.fx, { O } = W;
  const v3 = (c) => "vec3(" + c.map((v) => v.toFixed(3)).join(",") + ")";
  RK.WAVE = 1728; // metres of stand to one round of the wave (an aisle every 36 m)
  /** Spectators: the same people as in the stadium, in blocks in the colours of the teams. */
  RK.fanMat = one("fans", () => { const dk = (h) => LK.rgb(h).map((v) => v * 0.86 + 0.012); return GK.fansOf("raceFans", U, { head: "vec3 rkT(float i){ i = floor(i * 9.99); " + RK.TEAMS.map((t, i) => (i < 9 ? "if (i < " + (i + 0.5).toFixed(1) + ") " : "") + "return " + v3(dk(t.a)) + ";").join(" ") + " }\nvec3 rkB(float i){ i = floor(i * 9.99); " + RK.TEAMS.map((t, i) => (i < 9 ? "if (i < " + (i + 0.5).toFixed(1) + ") " : "") + "return " + v3(dk(t.b)) + ";").join(" ") + " }\n", em: "mix(rkT(vF.w), rkB(vF.w), step(0.7, h2))", ti: "vec3(0.5)", mean: "mix(rkT(vF.w), rkB(vF.w), 0.25)" }); });
  RK.screenMat = one("screen", () => GK.screenOf(U));

  /* ======================= the road: everything on it is drawn by the graphics card from two measures ======================= */
  /** aR: metres round the lap, metres to the left, racing line, metres of fading for joints; aQ: kerb left, kerb right, gravel left, gravel right */
  RK.road = one("road", () => LK.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x1a1c20, shininess: 22, side: THREE.DoubleSide, name: "raceRoad" }), { key: "raceRoad", lite: 1, sky: true, fill: 1.6, vsHead: "attribute vec4 aR; attribute vec4 aQ; varying vec4 vR; varying vec4 vQ;\n", vsBody: "vR = aR; vQ = aQ;\n",
    fsHead: "varying vec4 vR; varying vec4 vQ;\nfloat rl(float d, float w, float a){ return (1.0 - smoothstep(w * 0.5, w * 0.5 + a, abs(d))) * min(1.0, w / a * 1.5 + 0.1); }\n",
    fsMap: "float s = vR.x, d = vR.y, a = abs(d), wd = max(fwidth(d), 0.02), ws = max(fwidth(s), 0.02), wm = max(wd, ws), near = 1.0 - smoothstep(0.35, 1.6, wm); float sd = step(0.0, d); vec2 g0 = floor(vec2(s, d) * 2.2); float n1 = mix(0.5, vHash(g0), near), n2 = mix(0.5, vHash(floor(vec2(s * 0.16, d * 0.33))), 1.0 - smoothstep(2.0, 8.0, wm));\n" +
      // asphalt: three lanes of paving, rubber on the racing line, tyre marks where the cars brake
      "float lane = floor((d + 21.0) / 14.0); vec3 c = vec3(0.118, 0.121, 0.132) * (0.86 + 0.2 * n1 + 0.12 * n2 + 0.05 * vHash(vec2(lane, floor(s / 260.0)))); c *= 1.0 - 0.25 * rl(fract((d + 21.0) / 14.0) * 14.0 - 7.0 - 6.9, 0.2, wd) * near; float q = (d - vR.z) / 4.6; float rub = exp(-q * q); c *= 1.0 - 0.46 * rub; float tr = exp(-pow((abs(d - vR.z) - 2.6) / 0.55, 2.0)); c *= 1.0 - 0.3 * tr; c = mix(c, vec3(0.15, 0.152, 0.16), 0.3 * smoothstep(9.0, 20.0, a));\n" +
      // the finish line and the places on the grid
      "float fl = step(abs(s), 4.5) * step(a, 21.0); float ck = mod(floor((s + 60.0) / 3.0) + floor((d + 60.0) / 3.0), 2.0); c = mix(c, mix(vec3(0.03), vec3(0.86), mix(ck, 0.5, smoothstep(1.5, 5.0, wm))), fl); { float g = -s - 14.0; float i = floor(g / 22.0); if (g > 0.0 && i < 20.0) { float w = fract(g / 22.0) * 22.0, x = d - (mod(i, 2.0) < 0.5 ? 9.0 : -9.0); float b = max(rl(w - 1.0, 0.7, ws) * step(abs(x), 5.2), rl(abs(x) - 5.0, 0.6, wd) * step(0.7, w) * step(w, 9.0)); c = mix(c, vec3(0.86), b); } }\n" +
      // white line, kerb, run-off
      "c = mix(c, vec3(0.84), rl(a - 21.0, 1.1, wd)); float kb = mix(vQ.y, vQ.x, sd), gv = mix(vQ.w, vQ.z, sd); float st = step(0.5, fract(s / 12.0)), far = smoothstep(3.0, 9.0, ws); vec3 kc = mix(vec3(0.74, 0.03, 0.03), vec3(0.88), mix(st, 0.5, far)); float inK = smoothstep(21.6 - wd, 21.6 + wd, a) * (1.0 - smoothstep(26.0 - wd, 26.0 + wd, a)); float out2 = smoothstep(26.0 - wd, 26.0 + wd, a);\n" +
      "float mow = step(0.5, fract(s / 30.0)); vec3 gr = mix(vec3(0.115, 0.275, 0.058), vec3(0.165, 0.345, 0.085), mow) * (0.8 + 0.4 * n1 * near + 0.2 * n2); float di = fract((s + a * 1.1) / 26.0); vec3 pa = mix(vec3(0.03, 0.2, 0.42), vec3(0.72, 0.74, 0.76), mix(step(0.62, di), 0.38, far)) * (0.85 + 0.2 * n1); pa = mix(pa, vec3(0.7, 0.08, 0.04), step(36.0, a) * (1.0 - far * 0.4)); vec3 ro = mix(gr, pa, step(0.5, gv)); vec3 ks = mix(ro, kc, step(0.5, kb)); c = mix(c, ks, inK); c = mix(c, ro, out2); diffuseColor.rgb = c;\n" +
      "float gloss = (1.0 - out2) * (0.35 + 0.65 * rub);\n",
    fsNormal: "", fsEmis: "totalEmissiveRadiance += diffuseColor.rgb * vNight * vec3(1.0, 0.98, 0.92) * (0.62 + 0.1 * cos(vR.x * 0.0785));\n",
    fsShade: "{ vec3 vd = normalize(vViewPosition), rw = inverseTransformDirection(reflect(-vd, normal), viewMatrix); float fr = pow(1.0 - max(dot(normal, vd), 0.0), 5.0); reflectedLight.indirectSpecular += vSky * fr * 0.28 * gloss; reflectedLight.directSpecular *= gloss; }\n" }));

  /** Polished metal and lacquer with the sky in it, for the great monuments and the cars' big brothers. Colour in the corners; aB.w: how much of it is lacquer (0 mirror … 1 paint), aB.x: light of its own after dark */
  RK.chrome = one("chrome", () => LK.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, vertexColors: true, specular: 0xffffff, shininess: 90, side: THREE.DoubleSide, name: "raceChrome" }), { key: "raceChrome", lite: 1, sky: true, vsHead: "attribute vec4 aB; varying vec4 vB;\n", vsBody: "vB = aB;\n", fsHead: "varying vec4 vB;\n", fsMap: "vec3 own = diffuseColor.rgb; diffuseColor.rgb *= mix(0.16, 0.85, vB.w);\n", fsNormal: "if (!gl_FrontFacing) normal = -normal;\n",
    fsEmis: "totalEmissiveRadiance += own * vB.x * (0.12 + vNight * 2.2);\n",
    fsShade: "{ vec3 vd = normalize(vViewPosition), rw = inverseTransformDirection(reflect(-vd, normal), viewMatrix); float fr = pow(1.0 - abs(dot(normal, vd)), 5.0), h = rw.y; vec3 sk = mix(vSky * 1.25 + vSunC * 0.1, vSky * 0.62, smoothstep(0.0, 0.85, h)); vec3 gd = mix(vEnv * vec3(0.5, 0.52, 0.42), vEnv * vec3(0.2, 0.22, 0.2), smoothstep(0.0, -0.7, h)); vec3 e = mix(gd, sk, smoothstep(-0.05, 0.03, h)); e *= 1.0 - 0.35 * exp(-pow((h + 0.03) / 0.05, 2.0)); e += vNight * vec3(0.5, 0.36, 0.2) * exp(-pow((h + 0.02) / 0.09, 2.0)); float sp = pow(max(dot(rw, normalize(vSunD)), 0.0), 260.0); vec3 tint = mix(own * 1.1, vec3(1.0), max(fr, vB.w * 0.6)); reflectedLight.indirectSpecular += e * tint * mix(0.92, 0.08 + 0.75 * fr, vB.w) + vSunC * sp * 1.6; reflectedLight.directSpecular *= 0.6; }\n" }));

  /* ======================= the car ======================= */
  const CARB = [0.035, 0.037, 0.042], sec = (z, wl, wh, y0, y1, r) => { r = Math.min(r == null ? 0.08 : r, wl * 0.8, (y1 - y0) * 0.45); const a = r * 0.3; return [[-wl + r, y0, z], [wl - r, y0, z], [wl - a, y0 + a, z], [wl, y0 + r, z], [wh, y1 - r, z], [wh - a, y1 - a, z], [wh - r, y1, z], [-wh + r, y1, z], [-wh + a, y1 - a, z], [-wh, y1 - r, z], [-wl, y0 + r, z], [-wl + a, y0 + a, z]]; };
  /** An open-wheeled racing car of our own shape in real metres, nose towards +z, wheels on y = 0. s: LK.Shape, l: detail 0 or 1, B: second colour.
   *  Slots: 1 paint (the team's main colour comes with the copy), 0 plain, 4 rear light. o.mono: colours for a monument: { paint, second, dark, rim, tyre }, o.wheels: false leaves them out */
  RK.car = function (s, l, B, o) {
    o = o || {}; const m = o.mono, dark = m ? m.dark : CARB, P = () => s.at(m ? 0 : 1, 0, 0, m ? 0 : 0).c(m ? m.paint : [1, 1, 1]), S2 = () => s.at(0, 0, 0, 0).c(m ? m.second : B), DK = () => s.at(0, 0, 0, 0).c(dark);
    DK(); s.box(0, 0.05, -0.32, 1.52, 0.05, 3.3, 0.96, 1); // floor
    // nose and tub, then the engine cover with its fin
    P(); s.loft([sec(2.62, 0.09, 0.07, 0.17, 0.26, 0.03), sec(2.3, 0.14, 0.11, 0.17, 0.34, 0.05), sec(1.6, 0.21, 0.17, 0.16, 0.5, 0.07), sec(0.95, 0.3, 0.25, 0.12, 0.62, 0.09), sec(0.42, 0.36, 0.31, 0.1, 0.66, 0.1), sec(0.2, 0.37, 0.33, 0.1, 0.62, 0.1)], { pick: (j, i) => { if (j === 0 || (i === 6 && j < 4)) S2(); else P(); } });
    P(); s.loft([sec(-0.42, 0.38, 0.33, 0.1, 0.62, 0.1), sec(-0.52, 0.38, 0.2, 0.1, 0.98, 0.1), sec(-0.95, 0.38, 0.17, 0.1, 0.93, 0.09), sec(-1.6, 0.3, 0.11, 0.12, 0.7, 0.07), sec(-2.2, 0.16, 0.06, 0.16, 0.46, 0.05)]); s.loft([sec(0.2, 0.37, 0.33, 0.1, 0.6, 0.1), sec(-0.42, 0.38, 0.33, 0.1, 0.6, 0.1)]);
    S2(); s.panel([0, 0.9, -0.95], [0, 0.42, -2.25], [0, 0.86, -2.2], [0, 1.0, -1.1]); DK(); s.box(0, 0.78, -0.415, 0.2, 0.17, 0.03); // airbox mouth
    // side pods with their mouths
    for (const d of [1, -1]) { P(); s.loft([sec(0.34, 0.25, 0.23, 0.14, 0.5, 0.07), sec(0.05, 0.3, 0.27, 0.12, 0.54, 0.09), sec(-0.8, 0.28, 0.22, 0.1, 0.46, 0.09), sec(-1.75, 0.12, 0.08, 0.1, 0.24, 0.04)].map((r, i) => r.map((p) => [p[0] + d * [0.6, 0.59, 0.55, 0.36][i], p[1], p[2]])), { pick: (j, i) => { if (j < 0 && i === 0) DK(); else if (j === 1 && i > 7) S2(); else P(); } }); DK(); s.box(d * 0.62, 0.2, 0.352, 0.4, 0.24, 0.02); s.box(d * 0.77, 0.05, -0.6, 0.03, 0.12, 1.7); if (!l) { s.bar([d * 0.36, 0.62, 0.36], [d * 0.56, 0.68, 0.32], 0.014, 4); S2(); s.box(d * 0.62, 0.63, 0.3, 0.2, 0.1, 0.05); } }
    // front wing: three blades and end plates
    for (let k = 0; k < (l ? 1 : 3); k++) { k === 1 ? S2() : DK(); const z = 2.62 - k * 0.17, y = 0.09 + k * 0.05; for (const d of [1, -1]) s.panel([d * 0.05, y + 0.02, z], [d * 0.96, y, z - 0.16], [d * 0.96, y + 0.05, z - (l ? 0.66 : 0.32)], [d * 0.05, y + 0.06, z - (l ? 0.52 : 0.2)]); } P(); for (const d of [1, -1]) s.loft([[[d * 0.95, 0.06, 2.5], [d * 0.98, 0.06, 2.5], [d * 0.98, 0.2, 2.44], [d * 0.95, 0.2, 2.44]], [[d * 0.95, 0.06, 1.96], [d * 0.98, 0.06, 1.96], [d * 0.98, 0.32, 1.96], [d * 0.95, 0.32, 1.96]]]);
    // rear wing
    S2(); s.loft([[[-0.5, 0.86, -2.36], [0.5, 0.86, -2.36], [0.5, 0.89, -2.36], [-0.5, 0.89, -2.36]], [[-0.5, 0.9, -2.66], [0.5, 0.9, -2.66], [0.5, 0.94, -2.66], [-0.5, 0.94, -2.66]]]); P(); s.loft([[[-0.5, 0.95, -2.62], [0.5, 0.95, -2.62], [0.5, 0.97, -2.62], [-0.5, 0.97, -2.62]], [[-0.5, 1.06, -2.76], [0.5, 1.06, -2.76], [0.5, 1.09, -2.76], [-0.5, 1.09, -2.76]]]); for (const d of [1, -1]) { P(); s.box(d * 0.515, 0.42, -2.52, 0.03, 0.68, 0.56, 1); if (!l) { S2(); s.box(d * 0.533, 0.86, -2.52, 0.008, 0.16, 0.5); } } DK(); s.box(0, 0.4, -2.44, 0.05, 0.48, 0.18); s.box(0, 0.14, -2.3, 0.9, 0.22, 0.34, 0.9);
    s.at(m ? 1 : 4, 0, 0, 0).c([0.6, 0.02, 0.02]); s.box(0, 0.36, -2.5, 0.16, 0.16, 0.05);
    // cockpit: helmet, halo, wheel
    DK(); s.box(0, 0.6, -0.1, 0.5, 0.025, 0.62); S2(); if (!l) s.ball(0, 0.75, -0.16, 0.15, 0.16, 0.17, 10, 6); else s.box(0, 0.6, -0.16, 0.26, 0.28, 0.3, 0.7); s.at(m ? 0 : 2, 0, 0, 0).c([0.03, 0.035, 0.045]); s.box(0, 0.71, -0.03, 0.24, 0.07, 0.08); DK(); if (!l) { const h = [[0, 0.68, 0.52], [0, 0.9, 0.3]]; s.bar(h[0], h[1], 0.022, 5); for (const d of [1, -1]) { let p = h[1]; for (let k = 1; k <= 5; k++) { const a = (k / 5) * PI * 0.5, q = [d * sin(a) * 0.3, 0.9 - k * 0.012, 0.3 - (1 - cos(a)) * 0.35 - k * 0.075]; s.bar(p, q, 0.024, 5); p = q; } s.bar(p, [d * 0.29, 0.66, -0.5], 0.024, 5); } s.bar([0.05, 1.0, -0.5], [0.05, 1.12, -0.52], 0.02, 4); }
    // wheels and their arms
    if (o.wheels !== false) for (const [x, z, r, w] of [[0.79, 1.72, 0.35, 0.36], [0.76, -1.78, 0.36, 0.45]]) for (const d of [1, -1]) { s.at(0, r, z, m ? 0 : 1).c(m ? m.tyre : [0.028, 0.028, 0.03]); s.drum(d * x, r, z, r, w, l ? 10 : 20); s.c(m ? m.rim : B); const X = d * (x + w * 0.44), n = l ? 5 : 10; for (let k = 0; k < n; k++) { const a = (k / n) * TAU, e = a + (TAU / n) * 0.62, R = r * 0.7; s.panel([X, r, z], [X, r + cos(a) * R, z + sin(a) * R], [X, r + cos(e) * R, z + sin(e) * R]); } if (!l) { s.at(0, r, z, m ? 0 : 1).c(m ? m.rim : [0.9, 0.75, 0.1]); for (let k = 0; k < 20; k++) { if (k % 10 > 3) continue; const a = (k / 20) * TAU, e = ((k + 1) / 20) * TAU; s.panel([X + d * 0.012, r + cos(a) * r * 0.8, z + sin(a) * r * 0.8], [X + d * 0.012, r + cos(e) * r * 0.8, z + sin(e) * r * 0.8], [X + d * 0.012, r + cos(e) * r * 0.87, z + sin(e) * r * 0.87], [X + d * 0.012, r + cos(a) * r * 0.87, z + sin(a) * r * 0.87]); } DK(); for (const [y, zz] of [[0.2, 0.14], [0.2, -0.16], [0.42, 0.1], [0.42, -0.12]]) s.bar([d * 0.16, y + 0.03, z + zz * 1.8], [d * (x - w * 0.4), y, z + zz * 0.3], 0.013, 4); } }
  };

  /* ======================= tools ======================= */
  /** A point beside the road that does not lean with it: y counts from the middle of the road (or from ref). */
  RK.flat = (s, d, y, ref) => { const p = RK.at(s, d); p[1] = (ref == null ? RK.at(s)[1] : ref) + (y || 0); return p; };
  /** Numbers from s0 to s1, about `step` apart. */
  RK.span = (s0, s1, step) => { const n = Math.max(1, Math.round((s1 - s0) / step)); return Array.from({ length: n + 1 }, (_, i) => s0 + ((s1 - s0) * i) / n); };
  /** Is s inside one of the pieces [[a, b] …] (metres round the lap, may run past the end)? */
  RK.within = (s, l) => l.some(([a, b]) => { let v = s; while (v < a) v += T.len; while (v - T.len >= a) v -= T.len; return v <= b; });
  /** The road as geometry between s0 and s1. step: metres, half: how far it reaches to each side, kerb and paint: functions of s giving [left, right] */
  RK.ribbon = function (s0, s1, step, half) {
    const g = new GK.Sheet({ aR: 4, aQ: 4 }), D = [-half, -26, -21.3, -9, 0, 9, 21.3, 26, half].filter((d) => abs(d) <= half); let was = null;
    for (const s of RK.span(s0, s1, step)) { const kc = RK.bend(s), a = RK.at(s - 1), e = RK.at(s + 1), t = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], k = RK.kerbs ? RK.kerbs(s) : [0, 0, 0, 0], ln = RK.line ? RK.line(s) : -kc * 1500; void t; const row = D.map((d) => { const p = RK.at(s, d, abs(d) > 21.4 && abs(d) < 26.5 ? 0.12 : 0), l = RK.at(s, d + 1), n = [t[1] * (l[2] - p[2]) - t[2] * (l[1] - p[1]), t[2] * (l[0] - p[0]) - t[0] * (l[2] - p[2]), t[0] * (l[1] - p[1]) - t[1] * (l[0] - p[0])], q = Math.sign(n[1]) / (Math.hypot(...n) || 1); let m = s; if (m > T.len / 2 + 400) m -= T.len; return g.v(p, [n[0] * q, n[1] * q, n[2] * q], { aR: [s > 7200 ? s - T.len : s, d, ln, 0], aQ: k }); }); if (was) for (let i = 0; i < D.length - 1; i++) g.q(was[i], was[i + 1], row[i + 1], row[i]); was = row; }
    return g.geo();
  };
  /** Kerbs and painted run-off: on the inside of a bend and on its way out. → [kerb left, kerb right, paint left, paint right] */
  RK.kerbs = (s) => { const c = RK.bend(s), b = RK.bend(s - 130), e = RK.bend(s + 60), l = c > 0.0011 || b < -0.0016 || e > 0.0016, r = c < -0.0011 || b > 0.0016 || e < -0.0016; return [l ? 1 : 0, r ? 1 : 0, c < -0.0014 || b < -0.0018 ? 1 : 0, c > 0.0014 || b > 0.0018 ? 1 : 0]; };
  /** The line the cars take: wide, to the inside, wide again. */
  const LN = (function () { const n = T.n, w = 15.5, X0 = T.Q.map((_, i) => clamp(T.C[i] * 2600, -w, w)); const A = X0.slice(), px = (i) => [T.Q[i][0] + T.H[i][1] * A[i], T.Q[i][1] - T.H[i][0] * A[i]]; for (let z = 0; z < 420; z++) for (let i = 0; i < n; i++) { const a = px((i + n - 1) % n), b = px((i + 1) % n), mx = (a[0] + b[0]) / 2 - T.Q[i][0], mz = (a[1] + b[1]) / 2 - T.Q[i][1]; A[i] = clamp(A[i] + (mx * T.H[i][1] - mz * T.H[i][0] - A[i]) * 0.9, -w, w); } return A; })();
  RK.line = pick(LN); RK.LN = LN;

  /** Rows of a stand beside the road. o: { s0, s1, side (1 left, −1 right), T: [{ d0, y0, d1, y1, n }], ref (height it stands on) } */
  RK.standFans = function (lod, o) {
    const g = new GK.Sheet({ aF: 4, aG: 4 }), PW = 2.2, PH = 5.1, step = [18, 30, 60][lod], S0 = RK.span(o.s0, o.s1, step); let r0 = Math.round(o.s0) % 97;
    for (const T of o.T) { const tm = (s) => (hsh(Math.floor(s / 72), T.n + Math.round(o.s0)) * 0.98 + 0.01), P = (s, d, y) => RK.flat(s, o.side * d, y, o.ref), put = (s, k0) => { const e = RK.dir(s); return [-e[1] * o.side, 0.5, e[0] * o.side].map((v) => v * k0); };
      const rows = lod < 2 ? Array.from({ length: Math.ceil(T.n / (lod + 1)) }, (_, i) => i * (lod + 1)) : [-1]; for (const r of rows) { let was = null, len = 0, pp = null; for (const s of S0) { const k = (r + 0.4) / T.n, d = mix(T.d0, T.d1, k) + 0.8, y = mix(T.y0, T.y1, k) + 0.1, n = put(s, 1), w = tm(s); if (r >= 0) { const p = P(s, d, y), q = P(s, d + 0.5, y + PH * (lod ? 1.25 : 1)); if (pp) len += hyp(p[0] - pp[0], p[2] - pp[2]); pp = p; const f = [len / PW, r0 + r, s / RK.WAVE, w], a = g.v(p, n, { aF: f, aG: [0, 0, 0, 0] }), c = g.v(q, n, { aF: f, aG: [0, 0, 1, 0] }); if (was) g.q(was[0], a, c, was[1]); was = [a, c]; } else { const p = P(s, T.d0, T.y0 + 2), q = P(s, T.d1, T.y1 + 2); if (pp) len += hyp(p[0] - pp[0], p[2] - pp[2]); pp = p; const v = [[p, 0], [q, T.n]].map(([e, j]) => g.v(e, n, { aF: [len / PW, r0 + j, s / RK.WAVE, w], aG: [0, 0, 0, 1] })); if (was) g.q(was[0], v[0], v[1], was[1]); was = v; } } }
      r0 += T.n; }
    return g.geo();
  };
  const WH = O(L.plain, [1.1, 1.1, 1.08]), CONC = O(L.concrete, [0.84, 0.85, 0.88], { rep: [9, 9] }), GLS = { l: L.curtain, c: [0.7, 0.84, 1], w: 254, rep: [5, 4.4] };
  /** Its concrete: slopes, fronts, back wall, floors behind glass, ends. edge: colour of the front bands */
  RK.standBody = function (b, o) {
    const S0 = RK.span(o.s0, o.s1, [18, 36, 90][b.lod]), sd = o.side, P = (s, d, y) => RK.flat(s, sd * d, y, o.ref), edge = O(L.plain, o.edge || [0.05, 0.5, 0.9], { w: 255 });
    for (let i = 0; i < S0.length - 1; i++) { const u = S0[i], v = S0[i + 1], e = RK.dir((u + v) / 2), inw = [-e[1] * sd, 0, e[0] * sd], out = inw.map((q) => -q), fc = (d0, y0, d1, y1, n, m) => b.q4(P(u, d0, y0), P(v, d0, y0), P(v, d1, y1), P(u, d1, y1), n, m);
      o.T.forEach((T, k) => { const sm = (u + v) / 2, tc = RK.TEAMS[Math.floor((hsh(Math.floor(sm / 72), T.n + Math.round(o.s0)) * 0.98 + 0.01) * 9.99)]; fc(T.d0, T.y0, T.d1, T.y1, [0, 1, 0], O(L.concrete, tc.A.map((c, i) => c * 0.62 + tc.B[i] * 0.2 + 0.07), { rep: [9, 9] })); /* seats in the colours of those who sit there */ fc(T.d0, T.y0 - (k ? 5 : 3.4), T.d0, T.y0 + 1.7, inw, WH); fc(T.d0 - 0.25, T.y0 - 0.6, T.d0 - 0.25, T.y0 + 0.5, inw, edge); fc(T.d1, T.y1, T.d1, T.y1 + (T.gl || 8), inw, GLS); fc(T.d1, T.y1 + (T.gl || 8), T.d1 + 6, T.y1 + (T.gl || 8), [0, 1, 0], CONC); if (k) { fc(T.d0, T.y0 - 5, T.d1 + 4, T.y1 - 6, [0, -1, 0], CONC); } });
      const Z = o.T[o.T.length - 1], bk = Z.d1 + 6, top = Z.y1 + (Z.gl || 8), n = b.lod > 1 ? 1 : Math.max(1, Math.round(top / 15)); for (let k = 0; k < n; k++) { const y0 = -6 + ((top + 6) * k) / n, y1 = -6 + ((top + 6) * (k + 1)) / n; fc(bk, y0, bk, y1 - (b.lod > 1 ? 0 : 1.6), out, Object.assign({}, GLS, { w: 1 + ((k * 37 + i * 11) % 230) })); if (b.lod < 2) { fc(bk + 1.4, y1 - 1.6, bk + 1.4, y1, out, k % 2 ? edge : WH); fc(bk, y1 - 1.6, bk + 1.4, y1 - 1.6, [0, -1, 0], WH); fc(bk, y1, bk + 1.4, y1, [0, 1, 0], WH); } }
      if (b.lod < 2 && i % 2 === 0) { const p = P(u, bk + 3, -4), q = P(u, bk + 0.6, top + 3); b.beam(p, q, 2.2, 3.4, WH); } }
    for (const [s, w] of [[o.s0, -1], [o.s1, 1]]) { const e = RK.dir(s), n = [e[0] * w, 0, e[1] * w], Z = o.T[o.T.length - 1], bk = Z.d1 + 6, top = Z.y1 + (Z.gl || 8); o.T.forEach((T, k) => { b.q4(P(s, T.d0, k ? T.y0 - 5 : -4), P(s, T.d1, k ? T.y1 - 6 : -4), P(s, T.d1, T.y1 + 1.5), P(s, T.d0, T.y0 + 1.5), n, WH); }); b.q4(P(s, bk - 12, -5), P(s, bk, -5), P(s, bk, top), P(s, bk - 12, top), n, WH); }
  };
  /** Boxes to fly into along a stand. */
  RK.standSolid = function (S, o, roof) { for (let s = o.s0; s < o.s1; s += 60) { const e = Math.min(o.s1, s + 60), a = RK.flat(s, 0, 0, o.ref), c = RK.dir((s + e) / 2), ry = Math.atan2(c[0], c[1]), add = (d0, d1, y1, y0) => { const p = RK.flat((s + e) / 2, (o.side * (d0 + d1)) / 2, 0, o.ref); S.solid(p[0], p[2], d1 - d0, (e - s) * 1.04, y1, ry, y0); }; void a; o.T.forEach((T, k) => { const m = (T.d0 + T.d1) / 2, y = o.ref == null ? RK.at(s)[1] : o.ref; add(T.d0, m, y + (T.y0 + T.y1) / 2, k ? y + T.y0 - 6 : undefined); add(m, T.d1 + 6, y + T.y1 + 8, k ? y + (T.y0 + T.y1) / 2 - 6 : undefined); }); if (roof) add(roof[0], roof[1], roof[3], roof[2]); } };
})(window.RJ);

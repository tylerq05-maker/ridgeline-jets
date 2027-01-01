/* Jet City: Orrakai, the lost city in the rainforest north-west of the home valley: plan, ground, stone, glowing signs.
 * You come in from home over the treetops: through a golden ring held by two stone giants, up an avenue of guardians, through the cleft of a
 * split pyramid with a colossal tree on top, and out over a round sinkhole full of waterfalls. West of it a stone serpent winds through the
 * jungle in coils you fly through like a corkscrew; east of it a sleeping stone giant, whose eyes open when a jet comes low.
 *   js/temple-kit.js     plan, ground, stone, signs        js/temple-giants.js  pyramid, gate, guardians, serpent, sleeper, hand
 *   js/temple-wild.js    sinkhole, towers, trees, vines     js/temple-live.js    people, animals, fire, light, sound, the awakening
 * The city, its builders, figures, signs and music are designs of our own.
 * Local frame: +z points towards the home runway, x to the right of someone looking there, 0 the height of the plaza. Three times life size. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, ZK = RJ.safari; if (!LK || !W || !EK || !ZK || !ZK.SITE) return;
  const TK = (RJ.temple = {}), L = LK.L, O = W.O, { mix, hsh } = W, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, hyp = Math.hypot, clamp = LK.clamp;
  const SITE = (TK.SITE = { x: -10780, z: -5900, y: 182, rot: 0.932 });

  /* homes that made way for the jungle (the numbers of the others stay) */
  LK.noHome = LK.noHome || new Set(); for (const n of [14, 207, 222, 228, 245]) LK.noHome.add(n); LK.noRoad = LK.noRoad || new Set(); LK.noRoad.add(56);

  /* ======================= where things stand ======================= */
  /** The split pyramid: half width of the foot, height and setback of a step, number of steps, half width of the cleft at each step. */
  const PY = (TK.PY = { h: 215, t: 24, s: 17, n: 9, w: [42, 42, 42, 42, 36, 29, 21, 12, 0] }); PY.top = PY.t * PY.n; PY.at = (i) => PY.h - PY.s * i;
  TK.GATE = { z: 850, y: 118, R: 57, r: 8 }; TK.AV = { z0: 300, z1: 800, w: 72 }; const SINK = (TK.SINK = { x: 0, z: -680, r: 205, y: -100 });
  TK.GUARDS = [[-112, 660], [112, 660], [-112, 440], [112, 440]];
  const DR = (TK.DR = { x: 620, z: 30, a: 74, b: 108, h: 62 }); TK.HAND = { x: 600, z: 320 }; TK.CAMP = [330, 700];
  /** Smaller pyramids and towers in the forest: x, z, half width, steps, step height, turn, crown of the roof. */
  TK.TOW = [[-360, -330, 60, 6, 17, 0.3, 1], [370, -380, 66, 7, 17, -0.25, 1], [350, 480, 52, 5, 16, 0.2, 1], [-340, 250, 46, 7, 19, -0.15, 2], [800, -360, 44, 8, 21, 0.5, 2], [330, -980, 52, 6, 17, 0.1, 1], [-300, -960, 58, 5, 16, -0.35, 1], [-980, 120, 42, 8, 21, 0.25, 2], [960, 420, 46, 6, 18, -0.4, 2], [-880, 820, 44, 6, 18, 0.5, 1]];
  TK.DUCT = { a: [900, -800], b: [172, -716], y: 50 };
  /** Giant trees that stand above the forest; the first ones carry the canopy walk. x, z, height */
  TK.BIG = [[-150, 520, 128], [-235, 590, 136], [-330, 560, 122], [-410, 480, 138], [-440, 370, 124], [-200, 380, 118]];

  /* ======================= the serpent ======================= */
  const AX = ZK.smoothLine([[-575, 690], [-640, 480], [-690, 210], [-690, -80], [-640, -330], [-540, -540]], 10), AL = [0]; for (let i = 1; i < AX.length; i++) AL.push(AL[i - 1] + hyp(AX[i][0] - AX[i - 1][0], AX[i][1] - AX[i - 1][1]));
  const axis = (s) => { s = clamp(s, 0, AL[AL.length - 1]); let i = 0; while (i < AL.length - 2 && AL[i + 1] < s) i++; const t = (s - AL[i]) / (AL[i + 1] - AL[i]), a = AX[i], b = AX[i + 1], l = hyp(b[0] - a[0], b[1] - a[1]); return [mix(a[0], b[0], t), mix(a[1], b[1], t), (b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  /** The coils lie round this line like a corkscrew: len metres, one turn every p metres, radius R0 in front, R1 at the tail, middle y metres above the ground. */
  const SN = (TK.SN = { len: AL[AL.length - 1], p: 128, R0: 92, R1: 64, y: 40, r0: 17.5, r1: 4.5 }); TK.axis = axis;
  /** Middle of the body, s metres along the line. */
  TK.coil = (s) => { const q = axis(s), u = clamp(s / SN.len, 0, 1), R = mix(SN.R0, SN.R1, u), a = (s / SN.p) * TAU + PI / 2, c = -cos(a) * R; return [q[0] - q[3] * c, SN.y * mix(1, 0.72, u) + sin(a) * R, q[1] + q[2] * c]; };

  /* ======================= the ground ======================= */
  LK.plan((gen, plan, sites) => {
    const ops = [], set = (op, a, b, e0, r, fall, o) => ops.push(Object.assign({ op, x0: a[0], z0: a[1], x1: b[0], z1: b[1], e0, e1: e0, r, fall, wob: 0 }, o)), dot = (op, p, e0, r, fall, o) => set(op, p, p, e0, r, fall, o);
    set("set", [0, -120], [0, 60], 0, 860, 460, { wob: 50 }); set("jungle", [0, -160], [0, 160], 0, 1260, 420, { wob: 130 }); set("jungle", [0, -260], [0, 520], 0, 760, 420, { wob: 60, low: 0.5 }); dot("jungle", [0, 1250], 0, 300, 260, { wob: 60, low: 0.5 });
    for (const [x, z, h, r, f] of [[-960, -500, 46, 60, 300], [900, 60, 30, 70, 260], [-900, 480, 26, 50, 240], [700, 820, 34, 70, 300], [520, -760, 20, 50, 200], [-420, 900, 18, 50, 220]]) dot("fill", [x, z], h, r, f, { wob: 20 }); dot("set", [TK.CAMP[0] + 30, TK.CAMP[1] - 16], 0, 120, 90);
    dot("set", [SINK.x, SINK.z], 0, 350, 40); dot("set", [SINK.x, SINK.z], SINK.y - 7, SINK.r + 26, 46); dot("dry", [SINK.x, SINK.z], 0, 420, 0); dot("open", [SINK.x, SINK.z], 0, 268, 24, { wob: 6 }); dot("mown", [SINK.x, SINK.z], 0, 300, 20);
    for (const z of [-150, 0, 150]) set("open", [-170, z], [170, z], 0, 104, 22); set("open", [0, 220], [0, 920], 0, 66, 16, { wob: 4 }); set("mown", [0, -200], [0, 920], 0, 240, 30, { soft: true }); dot("open", [0, 850], 0, 190, 30); set("open", [0, 950], [0, 1180], 0, 46, 60, { wob: 20 });
    for (let s = 0; s < SN.len; s += 50) { const a = axis(s), b = axis(s + 50); set("open", a, b, 0, 84, 16, { wob: 3 }); } dot("open", [-575, 760], 0, 120, 20);
    set("open", [DR.x, DR.z - 50], [DR.x, DR.z + 50], 0, DR.a + 16, 18, { wob: 6 }); dot("open", [TK.HAND.x, TK.HAND.z], 0, 62, 16); dot("open", TK.CAMP, 0, 96, 24, { wob: 10 }); dot("mown", TK.CAMP, 0, 90, 24);
    for (const [x, z, h] of TK.TOW) dot("open", [x, z], 0, h * 1.25, 16); for (const [x, z] of TK.BIG) dot("open", [x, z], 0, 16, 10); set("open", TK.DUCT.a, TK.DUCT.b, 0, 16, 12);
    TK.TRACK.forEach((p, i) => { if (i && i % 2 === 0) set("open", TK.TRACK[i - 2], p, 0, 13, 8); });
    EK.works(sites, "orrakai", SITE, 1900, ops, []);
  });
  /** The dirt track of the explorers: from the south-east edge to the camp, on to the avenue. */
  TK.TRACK = ZK.smoothLine([[1237, 1145], [1130, 1172], [1020, 1180], [860, 1040], [700, 960], [520, 860], [420, 780], [330, 740], [240, 690], [150, 640], [60, 600]], 22);
  const GC = new Map();
  /** Height of the bare ground at a point of the city, in its own metres. */
  TK.G = (x, z) => { const k = Math.round(x * 2) * 100003 + Math.round(z * 2); let v = GC.get(k); if (v == null) { const c = cos(SITE.rot), n = sin(SITE.rot); v = RJ.world.gen.height(SITE.x + x * c + z * n, SITE.z - x * n + z * c) - SITE.y; if (GC.size > 60000) GC.clear(); GC.set(k, v); } return v; };
  /** Height of the pyramid's steps at a point (0 beside it). */
  TK.step = (x, z) => { const m = Math.max(abs(x), abs(z)); if (m > PY.h) return 0; const i = Math.min(PY.n - 1, Math.floor((PY.h - m) / PY.s)); return abs(x) < PY.w[i] ? 0 : PY.t * (i + 1); };
  TK.free = (x, z, m) => { // far enough from everything built?
    m = m || 0; if (Math.max(abs(x), abs(z)) < PY.h + 46 + m || abs(x) < 66 + m && z > 200 && z < 960 || hyp(x - SINK.x, z - SINK.z) < 262 + m || hyp((x - DR.x) / (DR.a + 14 + m), (z - DR.z) / (DR.b + 14 + m)) < 1 || hyp(x - TK.HAND.x, z - TK.HAND.z) < 56 + m || hyp(x - TK.CAMP[0], z - TK.CAMP[1]) < 90 + m || hyp(x, z - 850) < 180 + m) return false;
    for (const t of TK.TOW) if (hyp(x - t[0], z - t[1]) < t[2] * 1.25 + m) return false; for (let s = 0; s < SN.len; s += 40) { const a = axis(s); if (hyp(x - a[0], z - a[1]) < 84 + m) return false; } for (const p of TK.TRACK) if (hyp(x - p[0], z - p[1]) < 14 + m) return false; return true;
  };

  /* ======================= stone ======================= */
  TK.ST = [[1.0, 0.93, 0.78], [0.92, 0.86, 0.74], [1.06, 0.97, 0.8]];
  /** Giant blocks; k: shade 0…2, o: as in O(). */
  TK.stone = (k, o) => O(L.ashlar, TK.ST[k || 0], Object.assign({ rep: [9.6, 7.4] }, o)); 
  /** Worked stone without joints (columns, figures): natural, weathered. */
  TK.carved = (c, o) => O(L.rock, (c || [0.98, 0.9, 0.74]).map((v) => v * 1.34), Object.assign({ rep: [21, 21] }, o)); TK.fig = (k, o) => O(L.plaster, TK.ST[k || 0].map((v) => v * 0.9), Object.assign({ rep: [19, 19] }, o));
  const vn = (x, y, z) => { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - i), v = f(y - j), w = f(z - k), h = (a, b, c) => hsh(a + b * 57.3, c * 7.1 + b); return mix(mix(mix(h(i, j, k), h(i + 1, j, k), u), mix(h(i, j + 1, k), h(i + 1, j + 1, k), u), v), mix(mix(h(i, j, k + 1), h(i + 1, j, k + 1), u), mix(h(i, j + 1, k + 1), h(i + 1, j + 1, k + 1), u), v), w); };
  TK.vn = vn; const ss = (a, b, t) => { t = clamp((t - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  /** A thousand years of rain on everything the builder made since `from` (b.p.length before it): moss on ledges and at the foot, dark and green streaks down the walls. o: { moss 0…1, foot: metres of green above y0, y0 } */
  TK.age = (b, from, o) => {
    o = o || {}; const P = b.p, N = b.n, C = b.c, M = b.m, mo = o.moss == null ? 0.7 : o.moss, y0 = o.y0 || 0, ft = o.foot || 20;
    for (let i = from / 3; i < P.length / 3; i++) { const l = M[i * 4]; if (l === L.sheet || l === L.plain || l === L.curtain || l === L.window) continue; const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], up = N[i * 3 + 1], a = vn(x / 34, y / 26, z / 34), c = vn(x / 9 + 5, y / 60, z / 9), d = vn(x / 90, y / 70 + 3, z / 90);
      const g = clamp(ss(0.35, 0.95, up) * (0.55 + a * 0.75) + ss(0.55, 0.85, c) * 0.5 * (up > -0.3 ? 1 : 0) + ss(ft, 0, y - y0) * (0.35 + a * 0.5) + (d - 0.5) * 0.5, 0, 1) * mo, fg = l === L.plaster ? 0.52 + 0.3 * vn(x / 7, y / 7, z / 7 + 9) + 0.4 * vn(x / 2.9 + 3, y / 11, z / 2.9) : 1, k = mix(1, 0.5 + c * 0.5, 0.75) * (0.84 + a * 0.3) * fg, m = (0.75 + a * 0.5) * fg;
      for (let e = 0; e < 3; e++) C[i * 3 + e] = mix(C[i * 3 + e] * k, [0.34, 0.5, 0.15][e] * m, g); }
  };
  /** A tapered block: foot w0 × d0, top w1 × d1. */
  TK.block = (b, x, y, z, w0, d0, w1, d1, h, o, sx, sz) => { sx = sx || 0; sz = sz || 0; const a = [[-w0 / 2, d0 / 2], [w0 / 2, d0 / 2], [w0 / 2, -d0 / 2], [-w0 / 2, -d0 / 2]].map((p) => [x + p[0], y, z + p[1]]), t = [[-w1 / 2, d1 / 2], [w1 / 2, d1 / 2], [w1 / 2, -d1 / 2], [-w1 / 2, -d1 / 2]].map((p) => [x + sx + p[0], y + h, z + sz + p[1]]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(a[i], a[j], t[j], t[i], o); } b.quad(t[0], t[1], t[2], t[3], o); if (o.skip === "") b.quad(a[3], a[2], a[1], a[0], o); };

  /* ======================= glowing signs ======================= */
  /** How awake the city is: x brightness by day, y 0…1 awake, z the place of the running wave (metres along the way in), w time of the wave. */
  const gl = (TK.gl = { value: new THREE.Vector4(0, 0, 0, 0) }); let gm = null;
  const signMat = () => gm || (gm = LK.patch(RJ.vfx.flatMaterial({ name: "templeSigns", forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide, fog: false }), { key: "tkSigns", cloud: false, uniforms: { tkGl: gl },
    vsHead: "attribute vec4 aU; attribute vec3 aK; varying vec4 vU; varying vec3 vK;\n", vsBody: "vU = aU; vK = aK;\n", fsHead: "varying vec4 vU; varying vec3 vK; uniform vec4 tkGl;\nfloat tkH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }\n", fsMap: "",
    fsEnd: "{ float id = floor(vU.x), fw = fwidth(vU.x); vec2 p = vec2((abs(fract(vU.x) - 0.5) * 2.0) * 1.16, (vU.y - 0.5) * 2.5); float px = max(fw * 2.4, 0.001), h1 = tkH(vec2(id, vU.w * 7.0)), h2 = tkH(vec2(id + 31.0, vU.w * 5.0)), h3 = tkH(vec2(id + 77.0, vU.w * 3.0));\n" + // every sign: a frame, a heart and some strokes, mirrored about its middle
      " float d = h1 < 0.34 ? abs(length(p) - 0.66) : h1 < 0.6 ? abs(max(p.x, abs(p.y)) - 0.64) : h1 < 0.82 ? abs(p.x + abs(p.y) - 0.86) * 0.72 : max(abs(length(p - vec2(0.0, 0.1)) - 0.62), -p.y - 0.2); d -= 0.085; if (h3 > 0.62) d = max(d, 0.17 - abs(p.y + 0.02)); else if (h3 < 0.25) d = max(d, 0.2 - p.x);\n" +
      " float e = h2 < 0.25 ? length(p) - 0.25 : h2 < 0.45 ? max(p.x - 0.4, abs(abs(p.y) - 0.17) - 0.075) : h2 < 0.68 ? abs(length(p) - 0.27) - 0.075 : h2 < 0.85 ? max(abs(p.y + p.x * 0.8 - 0.14) - 0.085, p.x - 0.4) : max(p.x - 0.08, abs(p.y) - 0.36); d = min(d, e); if (h3 > 0.45) d = min(d, max(abs(p.x - 0.5) - 0.07, abs(abs(p.y) - 0.84) - 0.11)); if (h2 > 0.55) d = min(d, max(p.x - 0.07, abs(p.y - 0.86) - 0.13));\n" +
      " float on = 1.0 - smoothstep(-px * 0.5, px * 0.5, d), ln = step(0.965, vU.y) + step(vU.y, 0.035); float m = mix(0.36, min(1.0, on + ln), smoothstep(0.5, 0.16, fw));\n" +
      " float w = exp(-abs(mod(vU.z - tkGl.z, 700.0) - 350.0) * 0.018), g = vNight * (0.5 + 0.22 * sin(vTime * 0.8 + id * 1.7)) + tkGl.y * (0.55 + 1.5 * w); gl_FragColor = vec4(vK * g * m, m * 0.42 * (1.0 - min(g, 1.0))); }" }));
  /** Bands of signs. list: { p: points [x, y, z] along the middle, h: height, n: [x, y, z] (or a function of the point) where it faces, c: colour, up } */
  TK.signs = function (S, list) {
    const P = [], U = [], K = [], I = []; list.forEach((s, no) => { let d = 0; const up = s.up || [0, 1, 0], h = s.h; for (let i = 0; i < s.p.length; i++) { const a = s.p[i]; if (i) d += hyp(a[0] - s.p[i - 1][0], a[1] - s.p[i - 1][1], a[2] - s.p[i - 1][2]); const n = typeof s.n === "function" ? s.n(a, i) : s.n, u = typeof up === "function" ? up(a, i) : up, k = P.length / 3; for (const e of [0, 1]) { const f = (e - 0.5) * h; P.push(a[0] + n[0] * 0.3 + u[0] * f, a[1] + n[1] * 0.3 + u[1] * f, a[2] + n[2] * 0.3 + u[2] * f); U.push(d / h, e, a[2], no % 17); K.push(...(s.c || [0.16, 1.0, 0.82])); } if (i) I.push(k - 2, k, k - 1, k, k + 1, k - 1); } });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aU", new THREE.Float32BufferAttribute(U, 4)); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeBoundingSphere(); const m = new THREE.Mesh(g, signMat()); m.renderOrder = 2; m.name = "templeSigns"; S.group.add(m); return m;
  };
  TK.JADE = [0.16, 1.0, 0.82]; TK.AMBER = [1.3, 0.62, 0.14];
})(window.RJ);

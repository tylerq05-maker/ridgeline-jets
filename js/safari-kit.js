/* Jet City: Zambara, the giant safari park south of the home valley: plan, ground, water and the great migration.
 * A golden plain with a lake that an elephant as tall as a tower fills from its trunk; the elephant is the hotel. A lion of red rock whose
 * mouth is a tunnel, two giraffes that make the gate, a lodge in colossal baobabs, and a herd of more than a thousand animals on its way.
 *   js/safari-beasts.js  the animals            js/safari-giants.js  elephant, lion, giraffes, baobabs
 *   js/safari-kit.js     plan, ground, herd     js/safari-live.js    trees, rocks, camp, people, animals, sound, light
 * The park, its names, buildings and figures are designs of our own.
 * Local frame: x east, z south, 0 the height of the plain. Animals and people are three times life size, like everywhere in these places. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, ZK = RJ.safari; if (!LK || !W || !EK || !ZK) return;
  const { mix, hsh } = W, M = LK.moves, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, hyp = Math.hypot, clamp = LK.clamp;
  const SITE = (ZK.SITE = { x: -6000, z: 15700, y: 240, rot: 0 }), WY = (ZK.WY = -4); // the water lies four metres below the plain

  /* homes, farm and roads that made way for the park (the numbers of the others stay) */
  LK.noHome = LK.noHome || new Set(); for (const n of [37, 39, 40, 55, 272, 283, 317, 319, 324, 328, 341, 344, 350, 356]) LK.noHome.add(n);
  LK.noRoad = LK.noRoad || new Set(); for (const n of [17, 45, 46, 54, 90, 111, 206]) LK.noRoad.add(n); LK.noCountry = LK.noCountry || new Set(); LK.noCountry.add(16);

  /* ======================= lines ======================= */
  const LAKE = (ZK.LAKE = { x: 10, z: 80, a: 270, b: 235 }), PINK = (ZK.PINK = { x: -1330, z: 830, a: 270, b: 200 }), PAN = (ZK.PAN = { x: 1560, z: 1250, a: 190, b: 140 });
  /** The river in two arms: from the lake to the flamingo lake in the west, and to the hippo pool in the south-east. */
  const RIV = (ZK.RIV = [[[-220, 90], [-420, -20], [-640, 40], [-790, 220], [-930, 420], [-1060, 600], [-1190, 740]], [[210, 200], [400, 330], [500, 540], [540, 760], [660, 990], [900, 1150], [1180, 1210], [1440, 1240]]]);
  /** The way of the herd round the park: under the hotel, past the baobabs, through two fords, past the lion's mouth. */
  const LOOP = [[-150, -477], [150, -477], [520, -580], [980, -440], [1390, -140], [1490, 330], [1270, 720], [930, 930], [600, 930], [170, 800], [-290, 850], [-620, 690], [-830, 330], [-960, -60], [-800, -390], [-440, -490]];
  /** Dust roads: the avenue from the gate, the round to the lodge, to the lion and to the camp. */
  const ROADS = (ZK.ROADS = [
    { w: 22, p: [[0, 1640], [0, 1440], [0, 1220], [-60, 1060], [-150, 900], [-190, 690], [-230, 480], [-330, 300], [-370, 60], [-330, -170], [-190, -330], [-120, -400]] },
    { w: 15, p: [[-60, 1060], [160, 1040], [380, 1100], [600, 1200], [860, 1290], [1130, 1010], [1210, 700], [1110, 560], [900, 380], [700, 250], [560, 40], [440, -170], [260, -330], [120, -400]] },
    { w: 15, p: [[-330, -170], [-620, -230], [-880, -200], [-1080, -232], [-1200, -247], [-1310, -260], [-1440, -276], [-1620, -240], [-1760, 40], [-1690, 420], [-1560, 560]] },
    { w: 14, p: [[0, 1640], [260, 1730], [760, 1745], [1240, 1700], [1640, 1610], [2010, 1370], [2319, 1004]] }, { w: 14, p: [[1240, 1700], [1640, 1800], [2000, 2010], [2345, 2229]] } // out to the country roads
  ]);
  const smoothLine = (V, st) => { const Q = [], n = V.length; for (let i = 0; i < n - 1; i++) { const a = V[Math.max(0, i - 1)], b = V[i], c = V[i + 1], d = V[Math.min(n - 1, i + 2)], m = Math.max(2, Math.round(hyp(c[0] - b[0], c[1] - b[1]) / st)); for (let k = 0; k < m; k++) { const t = k / m, t2 = t * t, t3 = t2 * t; Q.push([0, 1].map((e) => 0.5 * (2 * b[e] + (c[e] - a[e]) * t + (2 * a[e] - 5 * b[e] + 4 * c[e] - d[e]) * t2 + (3 * b[e] - a[e] - 3 * c[e] + d[e]) * t3))); } } Q.push(V[n - 1].slice()); return Q; };
  ZK.smoothLine = smoothLine; const RL = (ZK.RL = RIV.map((r) => smoothLine(r, 45))); ZK.RD = ROADS.map((r) => ({ w: r.w, p: smoothLine(r.p, 14) }));
  const segD = (p, x, z) => { let d = 1e9; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], ux = b[0] - a[0], uz = b[1] - a[1], t = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz || 1), 0, 1); d = Math.min(d, hyp(x - a[0] - ux * t, z - a[1] - uz * t)); } return d; };
  const oval = (o, x, z) => (hyp((x - o.x) / o.a, (z - o.z) / o.b) - 1) * Math.min(o.a, o.b);
  /** Metres from the nearest water (negative: in it), from the nearest road, from the way of the herd. */
  ZK.wet = (x, z) => Math.min(oval(LAKE, x, z), oval(PINK, x, z), oval(PAN, x, z), ...RL.map((r) => segD(r, x, z) - 24)); const LQ = smoothLine([...LOOP, LOOP[0]], 60);
  ZK.offRoad = (x, z) => Math.min(...ZK.ROADS.map((r) => segD(r.p, x, z) - r.w / 2)); ZK.offHerd = (x, z) => segD(LQ, x, z);

  /* ======================= the ground ======================= */
  /** Low hills on the plain: [x, z, height, radius on top, foot]; the rocks of the lions stand on some of them. */
  const HILLS = (ZK.HILLS = [[-640, -760, 26, 60, 260], [620, -1020, 30, 80, 320], [1420, -780, 22, 60, 260], [-1180, 330, 14, 40, 170], [-560, 1240, 20, 60, 260], [1700, 520, 18, 60, 240], [420, 620, 12, 40, 130], [-1700, -760, 24, 90, 320], [1050, 1480, 18, 60, 240], [-1500, 1420, 22, 80, 300], [-90, -1080, 14, 60, 260]]);
  LK.plan((gen, plan, sites) => {
    const ops = [], set = (op, a, b, e0, e1, r, fall, o) => ops.push(Object.assign({ op, x0: a[0], z0: a[1], x1: b[0], z1: b[1], e0, e1: e1 == null ? e0 : e1, r, fall, wob: 0 }, o));
    set("set", [-900, 60], [860, 60], 0, null, 1180, 760, { wob: 60 });
    for (const [x, z, h, r, f] of HILLS) set("set", [x, z], [x, z], h, null, r, f, { wob: 14 });
    for (const o of [LAKE, PINK, PAN]) { const l = Math.max(0, o.a - o.b), d = o === PINK ? 3 : 15; set("set", [o.x - l, o.z], [o.x + l, o.z], 0, null, o.b + 40, 90); set("set", [o.x - l, o.z], [o.x + l, o.z], WY - d, null, o.b - 46, 62, { wob: 6 }); }
    RL.forEach((q, k) => { for (let i = 0; i < q.length - 1; i++) { const a = q[i], b = q[i + 1], f = segD(LQ, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) < 72, end = i < 2 || i > q.length - 4; set("set", a, b, WY - (f ? 1.5 : end ? 9 : 7), null, f ? 26 : 13, f ? 34 : 24, { wob: 3 }); } void k; });
    set("set", [0, -430], [0, -520], 0, null, 150, 60); set("set", [-1200, -260], [-1420, -274], 0, null, 120, 90); set("set", [0, 1330], [0, 1480], 0, null, 190, 160); set("set", [960, 250], [1080, 320], 4, null, 210, 110); // level ground under the giants
    for (const [a, b, r] of [[[-1300, -500], [1300, -500], 1050], [[-1350, 500], [1350, 500], 1250]]) { set("veld", a, b, 0, null, r, 420, { wob: 90 }); set("open", a, b, 0, null, r + 60, 160, { wob: 60 }); }
    for (const o of [LAKE, PINK, PAN]) { set("dry", [o.x, o.z], [o.x, o.z], 0, null, o.a + 120, 0); set("sand", [o.x - (o.a - o.b), o.z], [o.x + (o.a - o.b), o.z], 0, null, o.b - 6, 22); }
    for (const q of RL) for (let i = 0; i < q.length - 1; i += 2) { const b = q[Math.min(q.length - 1, i + 2)]; set("dry", q[i], b, 0, null, 60, 0); }
    set("mown", [0, -430], [0, -520], 0, null, 130, 40); set("mown", [960, 250], [1080, 320], 0, null, 190, 60, { soft: true });
    EK.works(sites, "zambara", SITE, 3300, ops, []);
  });
  /** Height of the plain at a point of the park, in its own metres. */
  const GC = new Map(); ZK.G = (x, z) => { const k = Math.round(x * 2) * 100003 + Math.round(z * 2); let v = GC.get(k); if (v == null) { v = RJ.world.gen.height(SITE.x + x, SITE.z + z) - SITE.y; if (GC.size > 60000) GC.clear(); GC.set(k, v); } return v; };

  /** Water: the lake, the pink lake of the flamingos, the hippo pool and both arms of the river. */
  ZK.water = function (S) {
    const strip = (q, w) => { const L = [], R = []; q.forEach((p, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], l = hyp(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; L.push([p[0] + nx * w, p[1] + nz * w]); R.push([p[0] - nx * w, p[1] - nz * w]); }); return [L, R]; };
    const list = [{ P: EK.round(LAKE.x, LAKE.z, LAKE.a * 2 + 20, LAKE.b * 2 + 20, 56, 2), y: WY, deep: 9, glow: 0.35, rough: 0.3, c: [0.1, 0.5, 0.5] }, { P: EK.round(PINK.x, PINK.z, PINK.a * 2 + 20, PINK.b * 2 + 20, 48, 2), y: WY, deep: 3, glow: 0.3, rough: 0.2, c: [0.95, 0.42, 0.5] }, { P: EK.round(PAN.x, PAN.z, PAN.a * 2 + 20, PAN.b * 2 + 20, 40, 2), y: WY, deep: 6, glow: 0.2, rough: 0.3, c: [0.24, 0.46, 0.34] }];
    RL.forEach((q, e) => { const [L, R] = strip(q, 40), n = q.length - 1, a = list[0].c, z = list[e ? 2 : 1].c; for (let i = 0; i < n; i++) { const m = [(q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2]; if ([LAKE, PINK, PAN].some((o) => oval(o, m[0], m[1]) < -14)) continue; /* the colour runs from one water into the next */
      const t = i / n, w = [0, 1, 2].map((v) => { const r = [0.18, 0.48, 0.4][v]; return t < 0.3 ? mix(a[v], r, t / 0.3) : t > 0.7 ? mix(r, z[v], (t - 0.7) / 0.3) : r; }); list.push({ P: [L[i], L[i + 1], R[i + 1], R[i]], y: WY + 0.02, mid: m, deep: 4, glow: 0.2, rough: 0.35, c: w }); } }); EK.water(S, list);
  };

  /* ======================= the great migration ======================= */
  /** One closed way; its points and those beside it, with their heights and the direction, lie in a small picture that the vertex shader reads. */
  const HW = 1025, HH = 9, WIDE = 58; let way = null, pic = null, mat = null; const U = { hdP: { value: null }, hdU: { value: new THREE.Vector4(0, 0, 1, 0) } };
  ZK.wide = (d, L) => { const a = Math.min(d, L - d), m = (k, r) => clamp(abs(d - k) / r, 0, 1); void m; let w = a < 230 ? mix(40, WIDE, clamp((a - 120) / 110, 0, 1)) : WIDE; for (const f of ZK.FORDS || []) w = Math.min(w, mix(24, WIDE, clamp((abs(d - f) - 50) / 160, 0, 1))); return w; };
  ZK.way = function (S) {
    if (way) return way; way = M.path(S, LOOP.map(([x, z]) => [x, 0, z]), { loop: true, step: 6, y: (x, z) => ZK.G(x, z) }); const p = [0, 0, 0]; ZK.FORDS = []; let was = 1e9; for (let d = 0; d < way.len; d += 6) { way.at(d, p); const q = Math.min(...RL.map((r) => segD(r, p[0], p[2]))); if (q < 12 && d - was > 200) { ZK.FORDS.push(d); was = d; } else if (was === 1e9 && q < 12) { ZK.FORDS.push(d); was = d; } } return way;
  };
  async function picture(S) {
    if (pic) return; const w = ZK.way(S), A = new Float32Array(HW * HH * 4), a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0]; let yaw = 0;
    for (let i = 0; i < HW; i++) { const d = (i / (HW - 1)) * w.len; w.at(d - 8, a); w.at(d + 8, b); w.at(d, c); let y = Math.atan2(b[0] - a[0], b[2] - a[2]); if (i) { while (y - yaw > PI) y -= TAU; while (y - yaw < -PI) y += TAU; } yaw = y; const wd = ZK.wide(d, w.len); for (let j = 0; j < HH; j++) { const v = (j / (HH - 1)) * 2 - 1, x = c[0] + cos(y) * v * wd, z = c[2] - sin(y) * v * wd; A.set([x, ZK.G(x, z), z, y], (j * HW + i) * 4); } if (i % 60 === 0) await LK.breathe(); }
    pic = new THREE.DataTexture(A, HW, HH, THREE.RGBAFormat, THREE.FloatType); pic.minFilter = pic.magFilter = THREE.NearestFilter; pic.generateMipmaps = false; pic.needsUpdate = true; U.hdP.value = pic; U.hdU.value.z = w.len;
    mat = M.material(0, { key: "herd", uniforms: U, tint: "h1.xyz",
      head: "attribute vec4 h0; attribute vec4 h1; uniform highp sampler2D hdP; uniform highp vec4 hdU;\nvec4 hdT(float i, float j){ return texture2D(hdP, vec2((i + 0.5) / " + HW + ".0, (j + 0.5) / " + HH + ".0)); }\nvec4 hdAt(float s, float v){ float x = fract(s / hdU.z) * " + (HW - 1) + ".0, y = clamp(v * 0.5 + 0.5, 0.0, 1.0) * " + (HH - 1) + ".0, i = min(floor(x), " + (HW - 2) + ".0), j = min(floor(y), " + (HH - 2) + ".0), f = x - i, g = y - j; return mix(mix(hdT(i, j), hdT(i + 1.0, j), f), mix(hdT(i, j + 1.0), hdT(i + 1.0, j + 1.0), f), g); }\n",
      // h0: place in the column, across (-1..1), size, own number · h1: colour, length of a step · hdU: way gone, how fast (0 walk, 1 flight), length of the way
      pre: "float hS = h0.x + hdU.x + sin(vTime * 0.11 + h0.w * 41.0) * 5.0; vec4 hP = hdAt(hS, h0.y + 0.10 * sin(hS * 0.012 + h0.w * 23.0)); aD = vec4(hS * 6.2832 / (h1.w * mix(1.0, 2.1, hdU.y)) + h0.w * 6.2832, mix(0.85, 1.5, hdU.y), 0.0, h0.w);\n",
      post: "{ float hy = sin(aD.x), c = cos(hP.w), s = sin(hP.w), t = hy * 0.085 * hdU.y; mP.yz = rm(mP.yz, t); objectNormal.yz = rm(objectNormal.yz, t); mP.y += abs(cos(aD.x)) * 0.75 * hdU.y; mP *= h0.z; mP = vec3(mP.x * c + mP.z * s, mP.y, -mP.x * s + mP.z * c) + hP.xyz; objectNormal = vec3(objectNormal.x * c + objectNormal.z * s, objectNormal.y, -objectNormal.x * s + objectNormal.z * c); }\n" });
  }
  /** The far stage: a body, a head and two pairs of legs are all one sees from a kilometre away. */
  const far = (id) => (s) => { const z = id === "zzeb", c = z ? [0.52, 0.5, 0.48] : [1, 1, 1], q = z ? 0 : 1; s.at(q, 0, 0, 0).c(c); s.loft([[-3, 3.4, 0.5, 0.6], [-1.6, 3.6, 0.95, 1.15], [1.4, 3.8, 0.95, 1.3], [2.6, 4.4, 0.5, 0.8]].map(([Z, y, rx, ry]) => ZK.ring(4, Z, y, rx, ry))); s.box(0, 4.1, 3.3, 0.7, 1.2, 1.9); for (const [x, Zz, k] of [[1, 1.6, 4], [-1, 1.6, 5], [1, -1.9, 5], [-1, -1.9, 4]]) { s.at(q, 3, Zz, k).c(c.map((v) => v * 0.7)); s.box(x * 0.55, 0, Zz, 0.34, 3, 0.42); } };
  /** More than a thousand animals in one long column. Sorted into stretches: each shows the stage its distance asks for; far away the whole herd is one draw for each kind. */
  ZK.herd = async function (S) {
    await picture(S); const w = way, R = LK.rng(404), H = (ZK.H = { S, way: w, s: ZK.H ? ZK.H.s : 300, v: 5, run: 0, to: 0, hold: 0, C: [], F: [] }), k = clamp(LK.amount(), 0.35, 1.15);
    // the column from front to back: [kind, animals, from, to (metres along the way)]
    const COL = [["zzeb", 120, 1500, 1850], ["zgnu", 420, 480, 1480], ["zzeb", 150, 60, 520], ["zgnu", 400, -900, 40], ["zzeb", 110, -1180, -900]], geo = {}, base = (id, l) => { const s = new LK.Shape(); (l < 2 ? ZK.make[id].make : far(id))(s, l, 0); return s.build(0.62); };
    for (const id of ["zzeb", "zgnu"]) { geo[id] = [0, 1, 2].map((l) => base(id, l)); await LK.breathe(true); }
    const all = { zzeb: [[], []], zgnu: [[], []] }, sheet = (l, a, b, r) => { const g = new THREE.InstancedBufferGeometry(); for (const q in l.attributes) g.setAttribute(q, l.attributes[q]); g.setIndex(l.index); g.setAttribute("h0", a); g.setAttribute("h1", b); g.instanceCount = a.count; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r); const m = new THREE.Mesh(g, mat); m.name = "herd"; m.userData.moves = true; m.visible = false; m.receiveShadow = false; S.group.add(m); return m; };
    for (const [id, n0, a, b] of COL) { const n = Math.round(n0 * k), L = []; for (let i = 0; i < n; i++) L.push([mix(a, b, (i + R()) / n), clamp((R() + R() + R()) / 1.5 - 1, -0.94, 0.94) , 0.82 + R() * 0.3 - (R() < 0.14 ? 0.3 : 0), R()]); L.sort((p, q) => p[0] - q[0]);
      const P = ZK.make[id].paint || [[1, 1, 1]], st = ZK.make[id].stride; for (let i = 0; i < n; i += 46) { const l = L.slice(i, i + 46), h0 = new Float32Array(l.length * 4), h1 = new Float32Array(l.length * 4); l.forEach((q, j) => { h0.set(q, j * 4); h1.set([...P[Math.floor(q[3] * P.length)], st * q[2]], j * 4); }); all[id][0].push(...h0); all[id][1].push(...h1); const A = new THREE.InstancedBufferAttribute(h0, 4), B = new THREE.InstancedBufferAttribute(h1, 4), s = (l[0][0] + l[l.length - 1][0]) / 2; H.C.push({ s, id, r: (l[l.length - 1][0] - l[0][0]) / 2 + 80, p: [0, 0, 0], M: geo[id].map((g) => sheet(g, A, B, (l[l.length - 1][0] - l[0][0]) / 2 + 80)) }); } await LK.breathe(true); }
    for (const id of ["zzeb", "zgnu"]) H.F.push(sheet(geo[id][2], new THREE.InstancedBufferAttribute(new Float32Array(all[id][0]), 4), new THREE.InstancedBufferAttribute(new Float32Array(all[id][1]), 4), 2600));
    H.n = H.C.reduce((q, c) => q + c.M[0].geometry.instanceCount, 0); const D = [[230, 900], [340, 1300], [430, 1700], [520, 2100]][LK.q()], cam = new THREE.Vector3(); let tick = 0;
    S.ticks.push((dt) => {
      if (H.hold > 0 && (H.hold -= dt) <= 0) H.to = 0; H.run += clamp(H.to - H.run, -dt * 0.14, dt * 1.3); H.s += dt * mix(H.v, 27, H.run); U.hdU.value.x = H.s % w.len; U.hdU.value.y = H.run;
      if ((tick -= dt) > 0 && H.run < 0.3) return; tick = 0.2; const e = RJ.camera.position, q = S.local(e.x, e.z); cam.set(q[0], e.y - S.y, q[1]); let near = 1e9; for (const c of H.C) { w.at(c.s + H.s, c.p); c.d = Math.max(0, hyp(c.p[0] - cam.x, c.p[1] - cam.y, c.p[2] - cam.z) - c.r * 0.7); near = Math.min(near, c.d); }
      const whole = near > D[1]; H.F.forEach((m) => (m.visible = whole && near < 9000)); for (const c of H.C) { const l = whole ? -1 : c.d < D[0] ? 0 : c.d < D[1] ? 1 : 2; c.M.forEach((m, i) => { m.visible = i === l; if (i === l) m.geometry.boundingSphere.center.set(c.p[0], c.p[1], c.p[2]); }); }
    });
    return H;
  };
  /** The herd takes flight. */
  ZK.flight = (secs) => { const H = ZK.H; if (!H) return; const was = H.to; H.to = 1; H.hold = Math.max(H.hold, secs || 14); return was < 0.5; };
  /** Metres from a point of the park to the nearest part of the herd. */
  ZK.herdAt = (x, y, z) => { const H = ZK.H; let d = 1e9, b = null; if (H) for (const c of H.C) { const q = hyp(c.p[0] - x, c.p[1] - y, c.p[2] - z); if (q < d) { d = q; b = c; } } return [d, b]; };

  /** Height of a road: on the ground, but level over the rivers, where it becomes a bridge. */
  ZK.RY = (x, z) => { const T = ZK.LI; let y = Math.max(ZK.G(x, z), -0.6); if (T) { const c = cos(T.ry), s = sin(T.ry), dx = x - T.x, dz = z - T.z, u = dx * c - dz * s, v = dx * s + dz * c; if (abs(u) < 34 && abs(v) < 205) y = Math.max(y, ZK.lionY(v)); } return y; };
  /** Height of the way through the lion, v metres along its axis: up the tongue, through the head, down behind. */
  ZK.lionY = (v) => 26.1 * (v > 0 ? 1 - LK.clamp((v - 80) / 116, 0, 1) : 1 - LK.clamp((-v - 92) / 104, 0, 1));
  /** Dust roads on the plain, laid on the ground. */
  ZK.roads = function* (b) {
    const D = W.O(LK.L.plaster, [1.02, 0.7, 0.42], { rep: [13, 13] }), E = W.O(LK.L.plaster, [0.8, 0.56, 0.31], { rep: [9, 9] }); for (const r of ZK.RD) { const st = b.lod > 1 ? 3 : 1, p = r.p.filter((_, i) => i % st === 0 || i === r.p.length - 1).map(([x, z]) => [x, ZK.RY(x, z) + 0.35 + b.lod * 0.7, z]), h = r.w / 2; b.band(p, -h, h, 0, D); if (b.lod < 2) for (const s of [1, -1]) b.band(p, s > 0 ? h : -h - 3, s > 0 ? h + 3 : -h, -0.12, E);
      if (b.lod < 2) for (let i = 0; i < r.p.length - 1; i++) { const a = r.p[i], c = r.p[i + 1], g = ZK.G((a[0] + c[0]) / 2, (a[1] + c[1]) / 2); if (g > -1.4) continue; const l = hyp(c[0] - a[0], c[1] - a[1]), T = W.O(LK.L.timber, [0.62, 0.42, 0.26]); b.push((a[0] + c[0]) / 2, 0, (a[1] + c[1]) / 2, Math.atan2(c[0] - a[0], c[1] - a[1])); b.box(0, -1.9, 0, r.w + 2, 1.5, l + 1, T); for (const s of [1, -1]) { b.box(s * h, -0.5, 0, 0.6, 0.6, l, T); b.box(s * h, 2.6, 0, 0.7, 0.7, l, T); for (const e of [-0.5, 0]) b.box(s * h, g - 3, e * l, 1.3, 7.2 - g, 1.3, T); } b.pop(); } yield; }
  };
})(window.RJ);

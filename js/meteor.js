/* Jet City — the meteor over New York. The player calls it down (key "]" or the button on the event panel): a burning
 * rock crosses the sky, hits Midtown, and the shock front takes the city apart building by building. The ruins stay until
 * the player turns time back, or leaves.
 *
 * Everything that moves is a function of one clock, M.T (seconds since the impact, negative before it), worked out on the
 * graphics card. So nothing is simulated or sent per frame, and running the clock backwards rebuilds the city.
 *   Buildings  Each has a fate, worked out here from its real place and height: sink floor by floor, topple away from the
 *              blast, lose its upper floors, stand burnt, or vanish in the crater. The fate is written into one small
 *              attribute (aHit) of the city's own meshes while the meteor is still far off, and those meshes get a second
 *              facade material (same uniforms, own program) for as long as there is damage. The normal city pays nothing.
 *   Ruins      heaps of slabs and beams that grow as their building falls, an ash field, the crater.
 *   Air        one instanced mesh for all smoke and fire, one for flying rock, a rolling wall of dust, a pressure dome.
 * Free Flight only, local to this player. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, CE = RJ.cityEvents, CL = RJ.cityLife; if (!LK || !CE || !CL || !RJ.facade) return;
  const M = (RJ.meteor = { T: -99, live: false, ready: false, stats: {} }), X = LK.fx, E = LK.events, Z = LK.sound, TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t;
  const PLACE = [40.7549, -73.9840], RC = 300, RIM = 235, SHOCK = 230, REACH = 2500, FROM = -11, REST = 95, G = 4; // crater, rim (m), speed of the front (m/s)
  const h1 = (a, b) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); }, RND = RJ.vkit.rng(4711), rr = (a, b) => a + RND() * (b - a);
  // where it comes from: out of the north-west, falling to the south-east (unit vector of its flight, metres per second)
  const DIR = new THREE.Vector3(0.62, -0.56, 0.55).normalize(), SPEED = 2100, HOLE = [0, 0]; let C = null, S = null, F = null;
  // pieces that break off and strike on their own: east, south (m), when, radius
  const HITS = [[-1080, 620, 3.4, 150], [760, -1240, 4.6, 130], [980, 930, 5.7, 140], [-560, 1650, 6.9, 120], [-1250, -980, 8.2, 125]];
  const U = { uMT: { value: -99 }, uMR: { value: 0 }, uMC: { value: new THREE.Vector4(0, 0, G, 0) } }; // clock, front radius, centre + ground

  /* ======================= what happens to a building ======================= */
  const NONE = 0, SINK = 1, TOPPLE = 2, BROKEN = 3, BURNT = 4, GONE = 5;
  /** [mode, when (s), number: height that sinks, height of the cut, or how burnt (0..100), heap height] */
  function fate(x, z, h, area, k) {
    const d = Math.hypot(x - HOLE[0], z - HOLE[1]); if (d < RC) return [GONE, 0.05, 0, 0];
    const a = h1(k, 1.3), b = h1(k, 2.7), c = h1(k, 5.1), ta = d / SHOCK, heap = clamp(2.5 + h * 0.1 + Math.sqrt(area) * 0.08, 3, 24); let when = 1e9, mode = NONE, n = 0;
    const p = 1 - smooth(800, 1750, d), q = p + (1 - p) * 0.72 * (1 - smooth(1350, 2150, d));
    if (a < p) { when = ta + c * c * 5 + (h > 90 ? 1 + b * 7 : 0); mode = h > 60 && h1(k, 8.8) < 0.42 ? TOPPLE : SINK; n = h; }
    else if (a < q) { when = ta + c * 2.5; mode = h < 16 ? SINK : BROKEN; n = h < 16 ? h : h * (0.28 + 0.5 * b); }
    else if (d < REACH) { when = ta; mode = BURNT; n = 100 * (1 - smooth(1300, REACH, d)) * (0.55 + 0.45 * c); }
    if (mode !== SINK && mode !== TOPPLE) for (const f of HITS) { const e = Math.hypot(x - HOLE[0] - f[0], z - HOLE[1] - f[1]); if (e < f[3]) { mode = SINK; n = h; when = Math.min(when, f[2] + e / 160 + c); } }
    return [mode, when, Math.round(n), heap];
  }
  M.fate = fate;
  const area = (b) => (b.x1 - b.x0) * (b.z1 - b.z0);
  /** All buildings in reach, a slice at a time: parts of one tower share the fate of its footprint. */
  function* plan() {
    const t0 = performance.now(), T = C.data.meta.tile, l = C.opts.toLocal(HOLE[0], HOLE[1]), n = Math.ceil(REACH / T) + 1, L = [], cell = new Map(), ck = (x, z) => Math.floor(x / 40) * 100003 + Math.floor(z / 40);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const key = (Math.floor(l[0] / T) + i) + "," + (Math.floor(l[1] / T) + j); if (!C.data.meta.tiles[key]) continue; if (!C.tiles.has(key)) yield* C.decodeGen(key); for (const b of C.tiles.get(key).B) if (Math.hypot(b.cx - HOLE[0], b.cz - HOLE[1]) < REACH) L.push(b); yield; }
    let k = 0; for (const b of L) { b.up = null; for (let x = Math.floor(b.x0 / 40); x <= Math.floor(b.x1 / 40); x++) for (let z = Math.floor(b.z0 / 40); z <= Math.floor(b.z1 / 40); z++) { const q = x * 100003 + z; let a = cell.get(q); if (!a) cell.set(q, (a = [])); a.push(b); } if (!(++k & 255)) yield; }
    const inP = RJ.osm.geo.inPoly; // the largest outline a part stands in is its building
    for (const b of L) { let r = b; for (const q of cell.get(ck(b.cx, b.cz)) || []) if (q !== b && q.area > r.area * 1.05 && b.cx >= q.x0 && b.cx <= q.x1 && b.cz >= q.z0 && b.cz <= q.z1 && inP(q.P, b.cx, b.cz)) r = q; b.up = r; if (!(++k & 127)) yield; }
    const seeds = new Map(), roots = [];
    for (const b of L) { let r = b.up, i = 0; while (r.up !== r && i++ < 6) r = r.up; b.up = r; if (!r.fam) { r.fam = { H: 0, b: r, f: null }; roots.push(r.fam); } r.fam.H = Math.max(r.fam.H, b.h); let a = seeds.get(b.seed); if (!a) seeds.set(b.seed, (a = [])); a.push(b); if (!(++k & 511)) yield; }
    for (const r of roots) { r.f = fate(r.b.cx, r.b.cz, r.H, r.b.area, Math.round(r.b.cx * 3) + Math.round(r.b.cz * 5) * 0.37); if (!(++k & 255)) yield; }
    M.seeds = seeds; M.roots = roots; M.all = L; M.stats.buildings = roots.length; M.stats.planMs = Math.round(performance.now() - t0);
  }
  /** Write the fates into one of the city's meshes: centre (m from the mesh), when (1/100 s), mode and number. */
  function* mark(m, lm) {
    const g = m.geometry, B = g.attributes.aB && g.attributes.aB.array, P = g.attributes.position.array, n = g.attributes.position.count; if (!B || g.attributes.aHit || g.userData.metNone) return;
    const A = new Int16Array(n * 4), ox = m.position.x, oz = m.position.z; let s = -1, cur = null, sx = 0, sz = 0, any = false;
    for (let i = 0; i < n; i++) {
      const sd = B[i * 2], x = P[i * 3] + ox, z = P[i * 3 + 2] + oz; // (signs and lamps carry their own number: they belong to the building before them)
      if (lm) cur = lm; else if (sd !== s || Math.abs(x - sx) + Math.abs(z - sz) > 160) { const l = M.seeds.get(sd); let q = null, d = 150; if (l) for (const b of l) { const e = Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1, 0); if (e < d) { d = e; q = b; } } if (q && d < 45) { cur = q.up.fam; s = sd; sx = x; sz = z; } else if (sd !== s && cur && Math.hypot(x - cur.b.cx, z - cur.b.cz) > 90) cur = null; }
      if (!cur && !lm && P[i * 3 + 1] < 45) { const d = Math.hypot(x - HOLE[0], z - HOLE[1]); if (d < 1500) { const o = i * 4; A[o] = Math.round(P[i * 3]); A[o + 1] = Math.round(P[i * 3 + 2]); A[o + 2] = Math.round(Math.max(0.05, Math.round(d / 40) * 40 / SHOCK) * 100); A[o + 3] = SINK * 4096 + 40; } }
      if (cur && cur.f[0]) { any = true; const o = i * 4, f = cur.f; A[o] = Math.round(cur.b.cx - ox); A[o + 1] = Math.round(cur.b.cz - oz); A[o + 2] = Math.min(32000, Math.round(f[1] * 100)); A[o + 3] = f[0] * 4096 + Math.min(4095, f[2]); }
      if ((i & 8191) === 8191) yield;
    }
    if (!any) { g.userData.metNone = true; return; } // untouched: it keeps the normal material
    g.setAttribute("aHit", new THREE.BufferAttribute(A, 4)); M.stats.verts = (M.stats.verts || 0) + n;
  }

  /* ======================= the facades of a city under fire ======================= */
  const VS = "attribute vec4 aHit; uniform float uMT; uniform vec4 uMC; varying vec4 vHit;\n",
    // x height in the building, y height of the cut, z how burnt, w how fresh the break is
    VB = "vHit = vec4(transformed.y - uMC.z, 5000.0, 0.0, 0.0);\n{ float md = floor(aHit.w / 4096.0 + 0.0001), num = aHit.w - md * 4096.0, ag = uMT - aHit.z * 0.01;\n" +
      "if (md > 0.5 && ag > 0.0) { vHit.z = smoothstep(0.0, 1.6, ag) * (md > 3.5 ? num * 0.01 : 0.92); vHit.w = exp(-ag * 0.05);\n" +
      " if (md > 4.5) { transformed.y = uMC.z - 60.0; }\n" +
      // straight down into its own dust, leaning a little and shaking
      " else if (md < 1.5) { float dr = min(num + 6.0, 3.1 * ag * ag), ln = min(0.22, ag * 0.03), tw = aHit.z * 0.173; transformed.xz += vec2(cos(tw), sin(tw)) * vHit.x * ln * 0.55 + sin(vec2(ag * 23.0, ag * 19.0 + 1.0)) * 0.35 * step(dr, num + 5.0); transformed.y -= dr; }\n" +
      // over it goes, away from the impact, and lies half buried
      " else if (md < 2.5) { vec2 c = aHit.xy, dw = normalize(c + modelMatrix[3].xz - uMC.xy + vec2(0.001)); float tw = (fract(aHit.z * 0.0731) - 0.5) * 1.5, cs = cos(tw), sn = sin(tw); dw = vec2(dw.x * cs - dw.y * sn, dw.x * sn + dw.y * cs);\n" +
      "   float th = min(1.5, 0.012 * ag + 0.034 * ag * ag), ct = cos(th), st = sin(th), r = dot(transformed.xz - c, dw), y = vHit.x; transformed.xz += dw * (r * ct + y * st - r); transformed.y = uMC.z + y * ct - r * st - smoothstep(3.5, 9.0, ag) * (9.0 + num * 0.05);\n" +
      "   RJN }\n" +
      " else if (md < 3.5) vHit.y = max(num, num * 2.4 - ag * ag * 9.0);\n} }\n",
    TURN = "vec3 on = objectNormal; float nr = dot(on.xz, dw); on.xz += dw * (nr * ct + on.y * st - nr); on.y = objectNormal.y * ct - nr * st; objectNormal = on; vNormal = normalize(normalMatrix * on);",
    CUT = "vec2 hq = floor(vec2(vWP.x + vWP.z * 0.55, vWP.z - vWP.x * 0.55) / 4.4); float hj = fh2(hq) * 9.0 + fh2(floor(hq / 4.0) + 3.7) * 26.0, hb = step(vHit.y, 4999.0), hc = vHit.y + hj;\n" +
      "if (vHit.x > hc) discard; float hw = fh2(hq + floor(vHit.x / 4.0) * 7.13); if (hb > 0.5 && hw < 0.05 + 0.4 * smoothstep(hc - 34.0, hc, vHit.x)) discard;\n";
  let mat = null, depth = null;
  function materials() {
    if (mat) return mat; const base = RJ.nyc.massMat, swap = (s, a, b) => { if (!s.includes(a)) console.warn("Meteor: facade text not found", a.slice(0, 40)); return s.replace(a, b); };
    mat = RJ.facade.material(); mat.userData.u = base.userData.u; mat.side = THREE.DoubleSide; mat.shadowSide = THREE.BackSide; mat.name = "facadeHit"; mat.envMapIntensity = base.envMapIntensity; mat.customProgramCacheKey = () => "rjFacadeHit1"; const f0 = mat.onBeforeCompile;
    mat.onBeforeCompile = (sh) => {
      f0(sh); Object.assign(sh.uniforms, U); let v = sh.vertexShader, f = sh.fragmentShader;
      v = swap(v, "#include <common>", "#include <common>\n" + VS); v = swap(v, "#include <project_vertex>", VB.replace("RJN", TURN) + "#include <project_vertex>");
      f = swap(f, "#include <common>", "#include <common>\nvarying vec4 vHit; uniform float uMT; vec3 hitE = vec3(0.0);\n");
      f = swap(f, "vBurn * 0.9);", "vBurn * 0.9);\nif (vHit.z > 0.002) { " + CUT +
        "float so = vHit.z * (0.5 + 0.5 * smoothstep(0.25, 0.7, fvn(vec2(vWP.x + vWP.z, vHit.x * 0.6) * 0.07) * 0.6 + fvn(vec2(vWP.x - vWP.z, vHit.x) * 0.31) * 0.4)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.046, 0.042) + diffuseColor.rgb * 0.12, so);\n" +
        "fGlass *= 1.0 - vHit.z; fEmis *= 1.0 - smoothstep(0.0, 0.25, vHit.z); fRough = mix(fRough, 0.95, vHit.z); fMetal *= 1.0 - vHit.z;\n" +
        // inside a broken shell: floors, dark rooms between them
        "float fl = fract(vHit.x / 4.0), ins = gl_FrontFacing ? 0.0 : 1.0; if (ins > 0.5) { diffuseColor.rgb = mix(vec3(0.055, 0.05, 0.046), vec3(0.34, 0.32, 0.29), step(fl, 0.17)) * (0.7 + 0.5 * hw); fGlass = 0.0; fEmis = vec3(0.0); fRough = 1.0; }\n" +
        "float fk = 0.65 + 0.35 * sin(uTime * (7.0 + hw * 9.0) + hw * 40.0), hu = vWP.x + vWP.z * 0.8, wn = smoothstep(0.6, 0.74, fvn(vec2(hu, vHit.x * 1.2 + vWP.x * 0.4) * 0.035 + 11.0)) * smoothstep(0.42, 0.8, fvn(vec2(hu * 0.42, vHit.x * 0.3 - uTime * 1.9)) * 0.65 + fvn(vec2(hu * 1.3, vHit.x * 0.9 - uTime * 3.7)) * 0.35) * step(0.12, fl) * (1.0 - 0.75 * smoothstep(0.6, 4.0, fwidth(vHit.x) + fwidth(hu))); hitE = vec3(1.0, 0.36, 0.08) * (wn * smoothstep(0.3, 0.8, vHit.z) * (1.2 + 3.0 * vHit.w) * fk + hb * smoothstep(5.0, 0.0, hc - vHit.x) * vHit.w * 1.6); }");
      f = swap(f, "totalEmissiveRadiance += fEmis", "totalEmissiveRadiance += hitE + fEmis"); sh.vertexShader = v; sh.fragmentShader = f;
    };
    depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.customProgramCacheKey = () => "rjHitDepth1";
    depth.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP;\n" + VS).replace("#include <project_vertex>", VB.replace("RJN", "") + "vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#include <project_vertex>");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec4 vHit; float fh2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }\n").replace("#include <map_fragment>", CUT + "#include <map_fragment>"); };
    return mat;
  }

  /* ======================= shared shader pieces ======================= */
  const NOI = "float mh(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }\n" +
    "float mn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(mh(i), mh(i + vec3(1.0, 0.0, 0.0)), f.x), mix(mh(i + vec3(0.0, 1.0, 0.0)), mh(i + vec3(1.0, 1.0, 0.0)), f.x), f.y), mix(mix(mh(i + vec3(0.0, 0.0, 1.0)), mh(i + vec3(1.0, 0.0, 1.0)), f.x), mix(mh(i + vec3(0.0, 1.0, 1.0)), mh(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z); }\n" +
    // glowing cracks: thin lines where a noise crosses its middle
    "float mcr(vec3 p){ float a = abs(mn(p) - 0.5), b = abs(mn(p * 2.3 + 7.0) - 0.5); return smoothstep(0.07, 0.0, a) + 0.5 * smoothstep(0.06, 0.0, b); }\nvec3 hot(float k){ return vec3(1.0, 0.14, 0.02) * smoothstep(0.0, 0.34, k) + vec3(0.0, 0.72, 0.0) * smoothstep(0.16, 0.9, k) + vec3(0.0, 0.0, 0.8) * smoothstep(0.65, 1.3, k); }\n";
  const flat = (n, o) => RJ.vfx.flatMaterial(Object.assign({ name: "meteor" + n, forceSinglePass: true }, o)), TX = () => ({ uMT: U.uMT, uMC: U.uMC, uMR: U.uMR, lkNo: X.T.lkNo });
  const solid = (key, o, m) => LK.patch(new THREE.MeshStandardMaterial(Object.assign({ color: 0xffffff, roughness: 1, metalness: 0, flatShading: true, name: "meteor" + key }, m)), Object.assign({ key: "met" + key, sky: true, uniforms: TX() }, o));
  const mesh = (g, m, order) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order || 0; o.visible = false; S.group.add(o); return o; };

  const late = (g, m, order) => { const o = mesh(g, m, order); if (RJ.LATE != null) o.layers.set(RJ.LATE); return o; }; // drawn over the clouds, which know no depth
  /* ======================= the rock ======================= */
  function rock() {
    const g = new THREE.IcosahedronGeometry(1, 9), p = g.attributes.position, v = new THREE.Vector3(), f = RJ.vkit.fbm;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const k = 0.74 + 0.42 * f(v.x * 1.7 + 5, v.y * 1.7 + v.z * 1.3 + 9, 4) - 0.16 * smooth(0.55, 0.75, f(v.z * 2.6 + 3, v.x * 2.6 - v.y * 2 + 14, 3)); p.setXYZ(i, v.x * k * 1.12, v.y * k, v.z * k * 0.94); } g.computeVertexNormals();
    const o = mesh(g, solid("Rock", { fsHead: NOI + "varying vec3 vRk;\n", vsHead: "varying vec3 vRk;\n", vsBody: "vRk = position;\n", fsColor: "diffuseColor.rgb = vec3(0.09, 0.075, 0.065) * (0.6 + 0.8 * mn(vRk * 9.0));\n",
      fsEmis: "{ vec3 rn = normalize(vWp - rjAt); float fr = smoothstep(-0.25, 0.95, dot(rn, vec3(" + DIR.toArray().map((q) => q.toFixed(4)).join(",") + "))); float cr = mcr(vRk * 3.1); totalEmissiveRadiance += hot(cr * 0.75 + fr * 1.15 + mn(vRk * 6.0 + uMT * 2.0) * 0.35 - 0.12) * (1.2 + 5.0 * fr); }\n" }));
    const u = { value: new THREE.Vector3() }, c0 = o.material.onBeforeCompile; o.material.onBeforeCompile = (sh) => { c0(sh); sh.uniforms.rjAt = u; sh.fragmentShader = "uniform vec3 rjAt; uniform float uMT;\n" + sh.fragmentShader; }; o.material.customProgramCacheKey = () => "rjMetRock1"; o.at = u.value; o.scale.setScalar(78); return o;
  }
  /** The burning air round it and the streak behind: two shells of flame along the way it came. */
  function tail(R0, L0, k, order) {
    const n = 28, m = 46, P = [], UV = [], I = []; for (let j = 0; j <= m; j++) { const t = j / m, y = t < 0.12 ? -Math.cos(t / 0.12 * Math.PI / 2) * R0 * 1.15 : (t - 0.12) / 0.88 * L0, r = t < 0.12 ? Math.sin(t / 0.12 * Math.PI / 2) * R0 * 1.25 : R0 * (1.25 * Math.pow(1 - (t - 0.12) / 0.88, 0.7) + 0.02); for (let i = 0; i <= n; i++) { const a = i / n * TAU; P.push(Math.cos(a) * r, y, Math.sin(a) * r); UV.push(i / n, t); if (j && i) { const q = j * (n + 1) + i; I.push(q, q - 1, q - n - 2, q, q - n - 2, q - n - 1); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I); g.computeVertexNormals();
    const o = mesh(g, LK.patch(flat("Tail", { side: THREE.FrontSide, fog: false }), { key: "metTail", cloud: false, uniforms: TX(), vsHead: "attribute vec2 aQ; varying vec2 vq; varying float vRm; uniform float uMT;\n", vsBody: "vq = aQ; transformed.xz *= 1.0 + 0.22 * sin(aQ.y * 40.0 - uMT * 46.0 + aQ.x * 12.566) * smoothstep(0.1, 0.5, aQ.y);\n",
      vsEnd: "{ vec3 nn = normalize((modelViewMatrix * vec4(normal, 0.0)).xyz); vRm = abs(dot(nn, normalize(mvPosition.xyz))); }\n", fsHead: NOI + "varying vec2 vq; varying float vRm; uniform float uMT;\n",
      fsMap: "vec3 tp = vec3(cos(vq.x * 6.2832) * 1.6, sin(vq.x * 6.2832) * 1.6, vq.y * 15.0 - uMT * 9.0); float tn = mn(tp) * 0.6 + mn(tp * 2.7) * 0.4, tk = pow(max(1.0 - vq.y, 0.0), 1.5), tb = clamp(tn * 1.9 - 0.45 + tk * 0.75, 0.0, 1.0) * smoothstep(0.0, 0.55, vRm); float ta = tb * smoothstep(1.0, 0.72, vq.y); diffuseColor = vec4(hot(tb * (0.25 + 1.2 * tk)) * (1.2 + 5.0 * tk) * " + k.toFixed(2) + ", ta * 0.9); if (ta < 0.01) discard;\n", fsEnd: "gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= 0.12;\n" }), order);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), DIR.clone().negate()); return o;
  }

  /* ======================= smoke and fire: one mesh ======================= */
  // p0 place, birth · p1 speed, life · p2 size from, to, drag, lift · p3 kind (0 smoke, 1 fire that turns to smoke, 2 smoke and 3 fire that go on), brightness, strength, own number
  const FL = 16; function* puffs() {
    const k = [0.42, 0.72, 1, 1.25][LK.q()], L = []; const put = (x, y, z, t, vx, vy, vz, life, s0, s1, dr, lift, kind, br, al) => L.push([x, y, z, t, vx, vy, vz, life, s0, s1, dr, lift, kind, br, al, RND()]), N = (n) => Math.round(n * k);
    // the trail across the sky
    for (let i = 0, n = N(170); i < n; i++) { const u = 1 - (i + RND() * 0.6) / n, t = -0.08 - 9.5 * Math.pow(u, 1.5), d = t * SPEED, w = 1 + 0.9 * u; put(DIR.x * d + rr(-25, 25), DIR.y * d + rr(-25, 25), DIR.z * d + rr(-25, 25), t + 0.1, rr(-6, 6), rr(-3, 6), rr(-6, 6), rr(40, 70), rr(110, 150) * w, rr(280, 430) * w, 0.3, 1, 0, 0.5, 0.75); }
    for (let i = 0, n = N(120); i < n; i++) { const t = lerp(-6, -0.02, i / n), d = t * SPEED; put(DIR.x * d + rr(-40, 40), DIR.y * d + rr(-40, 40), DIR.z * d + rr(-40, 40), t + 0.04, DIR.x * 160, DIR.y * 160, DIR.z * 160, rr(1.4, 2.6), rr(110, 170), rr(150, 240), 1.2, 0, 1, 1.3, 0.8); }
    yield;
    // the fireball, and the column that climbs out of it
    for (let i = 0, n = N(64); i < n; i++) { const a = RND() * TAU, u = Math.pow(RND(), 0.7), v = rr(110, 330); put(Math.cos(a) * 40, 30, Math.sin(a) * 40, rr(0, 0.5), Math.cos(a) * v * (1 - u * 0.6), v * u * 1.25 + 25, Math.sin(a) * v * (1 - u * 0.6), rr(5, 11), rr(60, 120), rr(260, 430), 0.75, 16, 1, 1.5, 0.95); }
    for (let i = 0, n = N(95); i < n; i++) { const t = 0.8 + 20 * Math.pow(i / n, 1.4), a = RND() * TAU, r = rr(0, 130); put(Math.cos(a) * r, 40, Math.sin(a) * r, t, Math.cos(a) * rr(4, 26), rr(90, 190) * (1 - i / n * 0.45), Math.sin(a) * rr(4, 26), rr(50, 95), rr(90, 170), rr(380, 640), 0.16, 9, i < n * 0.4 ? 1 : 0, 0.36 + RND() * 0.16, 0.9); }
    // dust driven out along the streets behind the front
    for (let i = 0, n = N(150); i < n; i++) { const a = (i + RND()) / n * TAU, r = rr(260, 1900) * (0.55 + 0.45 * RND()), t = r / SHOCK; put(Math.cos(a) * r, rr(12, 60), Math.sin(a) * r, t, Math.cos(a) * rr(22, 60), rr(3, 14), Math.sin(a) * rr(22, 60), rr(16, 34), rr(50, 90), rr(170, 300), 0.3, 1.5, 0, rr(0.75, 1), 0.7); }
    yield; // second strikes
    for (const f of HITS) { for (let i = 0, n = N(13); i < n; i++) { const a = RND() * TAU, v = rr(20, 90); put(f[0], 14, f[1], f[2] + rr(0, 0.3), Math.cos(a) * v, rr(30, 130), Math.sin(a) * v, rr(3, 6), rr(28, 50), rr(110, 180), 0.9, 10, 1, 1.35, 0.95); } for (let i = 0, n = N(9); i < n; i++) put(f[0] + rr(-40, 40), 20, f[1] + rr(-40, 40), f[2] + rr(0.6, 6), rr(-6, 6), rr(24, 60), rr(-6, 6), rr(25, 45), rr(45, 80), rr(150, 260), 0.2, 5, 0, 0.4, 0.85); }
    for (const f of HITS) for (let i = 0, n = N(17); i < n; i++) { const d = f[2] - 0.15, t = (i + 0.5) / n * d; put(f[0] * t / d, 26 * d / 2 * t - 13 * t * t + 10, f[1] * t / d, t + 0.15, rr(-3, 3), rr(0, 4), rr(-3, 3), rr(7, 13), rr(16, 24), rr(55, 90), 0.4, 1, i % 3 ? 0 : 1, i % 3 ? 0.36 : 1.1, 0.8); }
    yield; // every big building goes down in its own cloud
    const big = M.roots.filter((r) => r.f[0] >= SINK && r.f[0] <= BROKEN && r.H > 26).sort((a, b) => b.H * b.b.area - a.H * a.b.area).slice(0, N(330));
    for (const r of big) { const w = clamp(Math.sqrt(r.b.area) * 0.9 + r.H * 0.12, 26, 110), x = r.b.cx - HOLE[0], z = r.b.cz - HOLE[1], t = r.f[1], a = Math.atan2(z, x); put(x, 10, z, t + 0.5, Math.cos(a) * 9, 7, Math.sin(a) * 9, rr(14, 26), w * 0.7, w * 2.6, 0.25, 1.4, 0, rr(0.7, 0.95), 0.82); if (r.H > 70) put(x + rr(-10, 10), r.f[0] === BROKEN ? r.f[2] : r.H * 0.4, z + rr(-10, 10), t + 0.9, Math.cos(a) * 14, 4, Math.sin(a) * 14, rr(9, 16), w * 0.5, w * 2, 0.4, 0, 0, rr(0.6, 0.85), 0.7); }
    yield; // fires that go on, with their smoke; the breath of the crater
    const lit = M.roots.filter((r) => (r.f[0] === BROKEN || r.f[0] === SINK && r.H > 20) && h1(r.b.cx, 3.3) < 0.5).sort((a, b) => h1(a.b.cz, 9.1) - h1(b.b.cz, 9.1)).slice(0, N(50));
    for (const r of lit) { const x = r.b.cx - HOLE[0], z = r.b.cz - HOLE[1], y = r.f[0] === BROKEN ? Math.max(8, r.f[2] - 4) : r.f[3] * 0.6, w = clamp(Math.sqrt(r.b.area) * 0.4, 8, 24), t = r.f[1] + rr(4, 10); for (let i = 0; i < 2; i++) put(x + rr(-w, w) * 0.4, y, z + rr(-w, w) * 0.4, t, 0, w * 0.55, 0, rr(1, 1.7), w * 0.75, w * 0.3, 0.1, 0, 3, 1, 0.9); const L4 = rr(17, 24), vy = rr(7, 10); for (let i = 0; i < 5; i++) { put(x, y + w * 0.5, z, t + 1, 1.5, vy, 0.5, L4, w * 1.2, w * 3.6, 0.02, 0.1, 2, 0.26, 0.6); L[L.length - 1][15] = (i + 0.2 + RND() * 0.5) / 5 * L4 / 91.7; } }
    for (let i = 0, n = N(22); i < n; i++) { const a = RND() * TAU, r = rr(20, 170); put(Math.cos(a) * r, 8, Math.sin(a) * r, rr(16, 26), rr(2, 8), rr(22, 38), rr(0, 6), rr(26, 44), rr(45, 80), rr(240, 380), 0.02, 0.2, 2, 0.3, 0.5); }
    yield; const a = new Float32Array(L.length * FL); L.forEach((l, i) => a.set(l, i * FL)); M.stats.puffs = L.length; return late(puffGeo(a), F.puffMat, 9);
  }
  function puffGeo(a) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const b = new THREE.InstancedInterleavedBuffer(a, FL, 1); for (let i = 0; i < 4; i++) g.setAttribute("p" + i, new THREE.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = a.length / FL; return g;
  }
  function puffMaterial() {
    return LK.patch(flat("Puffs"), { key: "metPuff", cloud: false, uniforms: TX(), vsHead: "attribute vec4 p0; attribute vec4 p1; attribute vec4 p2; attribute vec4 p3; varying vec2 vq; varying vec4 vK; varying vec4 vS; uniform float uMT; float pz;\n",
      vsBody: "float lp = step(1.5, p3.x), ag = lp > 0.5 ? mod(vTime + p3.w * 91.7, p1.w) : uMT - p0.w, pu = ag / p1.w, gate = lp > 0.5 ? smoothstep(p0.w, p0.w + 5.0, uMT) : 1.0; vq = position.xy; vS = vec4(0.0); vK = vec4(0.0); transformed = p0.xyz; pz = 0.0;\n" +
        "if (ag > 0.0 && pu < 1.0 && gate > 0.0) { float dg = p2.z, e = (1.0 - exp(-dg * ag)) / dg; transformed += p1.xyz * e + vec3(0.0, p2.w * ag * 0.5, 0.0) + vec3(vWind.x, 0.0, vWind.y) * ag * (lp > 0.5 ? 2.6 : 1.1); pz = mix(p2.x, p2.y, 1.0 - exp(-2.6 * pu));\n" +
        "  bool fi = p3.x == 1.0 || p3.x == 3.0; float al = smoothstep(0.0, fi ? 0.05 : lp > 0.5 ? 0.3 : 0.1, pu) * (1.0 - smoothstep(0.5, 1.0, pu)) * p3.z * gate; vK = vec4(fi ? (p3.x > 2.0 ? 1.0 - pu * 0.7 : pow(1.0 - pu, 1.7) * exp(-ag * 0.13)) : 0.0, p3.y, al, p3.w); }\n",
      // smoke right in front of the glass thins out: it would cover the whole screen again and again
      vsProject: "vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); { float dn = -mvPosition.z; vK.z *= smoothstep(0.25, 1.15, dn / max(pz, 1.0)); if (vK.z < 0.012) pz = 0.0; float an = p3.w * 6.28 + (p3.x > 2.5 ? 0.0 : uMT * (p3.w - 0.5) * 0.07); vec2 q = position.xy * pz; if (p3.x < 2.5) q = vec2(q.x * cos(an) - q.y * sin(an), q.x * sin(an) + q.y * cos(an)); else q.y *= 1.7; mvPosition.xy += q; vS = vec4((viewMatrix * vec4(vSunD, 0.0)).xyz, an); } gl_Position = projectionMatrix * mvPosition;\n",
      fsHead: "varying vec2 vq; varying vec4 vK; varying vec4 vS; uniform float uMT; uniform sampler2D lkNo;\n" + X.LIT + NOI,
      fsMap: "float pr = dot(vq, vq); if (pr > 1.0) discard; vec2 nu = vq * 0.31 + vK.w * vec2(17.3, 9.1); float fw = vK.x > 0.0 ? vTime * 0.35 : 0.0; vec2 na = texture2D(lkNo, nu + vec2(0.0, -fw * 0.4)).rg, nb = texture2D(lkNo, nu * 2.7 + vec2(vK.w, -fw)).rg; float dn = na.r * 0.62 + nb.g * 0.38, den = smoothstep(0.04, 0.72, (1.0 - pr) * 1.05 + (dn - 0.62) * 1.5);\n" +
        "float al = den * vK.z; if (al < 0.006) discard; vec3 pn = vec3(vq, sqrt(max(0.0, 1.0 - pr))); pn.xy += (vec2(na.r, nb.r) - 0.5) * 1.5; pn = normalize(pn); float cs = cos(-vS.w), sn = sin(-vS.w); vec3 sv = vec3(vS.x * cs - vS.y * sn, vS.x * sn + vS.y * cs, vS.z); float li = 0.5 + 0.5 * dot(pn, sv);\n" +
        "vec3 pc = vec3(1.0, 0.93, 0.84) * vK.y * ((vSky * 0.62 + vEnv * 0.45) + vSunC * 0.42 * li * li) * mix(1.0, 0.4, vNight) * (0.55 + 0.6 * dn);\n" +
        "float he = vK.x * (0.35 + 1.35 * dn) * (0.55 + 0.6 * den); vec3 fc = hot(he * 1.1) * (0.5 + 1.9 * he * he); diffuseColor = vec4(mix(pc, fc + pc * 0.25, smoothstep(0.02, 0.3, vK.x)), al);\n", fsEnd: "gl_FragColor.rgb *= gl_FragColor.a; gl_FragColor.a *= 1.0 - 0.55 * smoothstep(0.35, 0.9, vK.x);\n" });
  }

  /* ======================= the front: a wall of dust, a dome of pressed air ======================= */
  function wall() {
    const n = 150, m = 9, P = [], Q = [], I = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * TAU; P.push(Math.cos(a), j / m, Math.sin(a)); Q.push(i / n, j / m); if (i && j) { const q = j * (n + 1) + i; I.push(q, q - n - 1, q - n - 2, q, q - n - 2, q - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aQ", new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I); g.setAttribute("normal", new THREE.Float32BufferAttribute(P, 3));
    return mesh(g, LK.patch(flat("Wall"), { key: "metWall", cloud: false, uniforms: TX(), vsHead: "attribute vec2 aQ; varying vec3 vq; varying vec3 vNn; uniform float uMR; uniform float uMT;\n" + NOI,
      vsBody: "{ float hh = 70.0 + min(uMR, 900.0) * 0.16, y = aQ.y, bl = sin(y * 3.0) * 0.5 + 0.35 * (1.0 - y), n1 = mn(vec3(position.xz * uMR * 0.006, y * 2.2 - uMT * 0.5)), n2 = mn(vec3(position.xz * uMR * 0.021, y * 5.0 - uMT * 0.9)); float rd = uMR + hh * (bl - 0.6) + (n1 - 0.5) * hh * 1.1 + (n2 - 0.5) * hh * 0.4; transformed = vec3(position.x * rd, y * hh * (0.6 + 0.9 * n1), position.z * rd); vq = vec3(aQ.x * 6.2832 * uMR, transformed.y, y); vNn = normalize(vec3(position.x, (y - 0.35) * 1.6 + (n2 - 0.5), position.z)); }\n",
      fsHead: "varying vec3 vq; varying vec3 vNn; uniform float uMR; uniform float uMT;\n" + X.LIT + NOI,
      fsMap: "vec3 wp3 = vec3(vWp.x, vWp.y - uMT * 14.0, vWp.z) * 0.021; float wn = mn(wp3) * 0.5 + mn(wp3 * 2.6) * 0.3 + mn(wp3 * 6.1) * 0.2; float wf = smoothstep(200.0, 420.0, uMR) * (1.0 - smoothstep(1500.0, 2450.0, uMR)); float wa = clamp((wn - 0.16) * 3.2 * smoothstep(1.0, 0.45, vq.z + (wn - 0.5) * 0.7), 0.0, 1.0) * wf; if (wa < 0.01) discard;\n" +
        "float li = 0.5 + 0.5 * dot(normalize(vNn + (wn - 0.5) * 0.9), vSunD); vec3 wc = vec3(0.86, 0.77, 0.66) * ((vSky * 0.6 + vEnv * 0.42) + vSunC * 0.42 * li) * (0.45 + 0.95 * wn) * mix(1.0, 0.4, vNight); wc += vec3(1.0, 0.36, 0.09) * (1.0 - smoothstep(300.0, 1000.0, uMR)) * (1.0 - vq.z) * wn * 1.6; diffuseColor = vec4(wc, wa * 0.93);\n", fsEnd: "gl_FragColor.rgb *= gl_FragColor.a;\n" }), 8);
  }
  function dome() {
    return mesh(new THREE.SphereGeometry(1, 48, 16, 0, TAU, 0, Math.PI / 2), LK.patch(flat("Dome", { side: THREE.FrontSide }), { key: "metDome", cloud: false, uniforms: TX(), vsHead: "varying float vRm;\n", vsEnd: "{ vec3 nn = normalize((modelViewMatrix * vec4(normal, 0.0)).xyz); vRm = 1.0 - abs(dot(nn, normalize(mvPosition.xyz))); }\n", fsHead: "varying float vRm; uniform float uMR; uniform float uMT;\n" + X.LIT,
      fsMap: "float da = pow(max(vRm, 0.0001), 5.0) * 0.55 * (1.0 - smoothstep(500.0, 2600.0, uMR)); if (da < 0.004) discard; diffuseColor = vec4((vSky + vSunC * 0.4) * 0.95 + 0.05, da);\n", fsEnd: "gl_FragColor.rgb *= gl_FragColor.a;\n" }), 10);
  }

  /* ======================= ground: crater, ash, heaps, flying rock ======================= */
  // (streets and ash are pushed towards the eye so they never flicker; what lies on them has to be pushed as much)
  const OFF = { polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -10 };
  const lump = (x, z, k) => RJ.vkit.fbm(x * k + 31, z * k + 17, 4);
  /** Height of the crater above the street. */
  const bowl = (x, z) => { const r = Math.hypot(x, z), n = lump(x, z, 0.018), a = Math.atan2(z, x), R = RIM * (0.92 + 0.16 * lump(Math.cos(a) * 60, Math.sin(a) * 60, 0.05)), H = 30 + 38 * n; if (r < R) return 9 + n * 6 * smooth(40, 120, r) + (H - 8) * Math.pow(smooth(R * 0.38, R, r), 1.7); return H * Math.pow(1 - smooth(R, R * 2, r), 2.2) * (0.75 + 0.5 * n); };
  function crater() {
    const n = [60, 84, 108, 132][LK.q()], m = [20, 28, 34, 40][LK.q()], P = [], I = []; for (let j = 0; j <= m; j++) { const r = RIM * 2.05 * Math.pow(j / m, 0.9); for (let i = 0; i < n; i++) { const a = (i + (j & 1) * 0.5) / n * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; P.push(x, bowl(x, z) - (j === m ? 3 : 0), z); if (j) { const q = (j - 1) * n, k = (i + 1) % n, e = q + i, f = q + k, g = e + n, h = f + n; if (j & 1) I.push(e, f, g, f, h, g); else I.push(e, h, g, e, f, h); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const o = mesh(g, solid("Crater", { vsHead: "varying vec3 vCr; uniform float uMT;\n", vsBody: "vCr = position; { float gr = smoothstep(0.0, 2.6, uMT); transformed.y = position.y * gr * (1.0 + 0.35 * sin(gr * 3.14159)) - 4.0 * (1.0 - gr); transformed.xz *= 0.35 + 0.65 * smoothstep(0.0, 1.1, uMT); }\n", fsHead: NOI + "varying vec3 vCr; uniform float uMT;\n",
      fsColor: "{ float cn = mn(vCr * 0.09) * 0.6 + mn(vCr * 0.41) * 0.4; diffuseColor.rgb = mix(vec3(0.075, 0.062, 0.055), vec3(0.3, 0.25, 0.2), cn * smoothstep(120.0, 300.0, length(vCr.xz)) * (1.0 - smoothstep(300.0, 450.0, length(vCr.xz) + cn * 60.0))); float cg = mix(0.5, mn(vCr * 0.32) * 0.6 + mn(vCr * 1.1) * 0.4, 1.0 - 0.8 * smoothstep(0.4, 2.5, fwidth(vCr.x) + fwidth(vCr.z))); diffuseColor.rgb *= 0.6 + 0.8 * cg; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.22, 0.195), 0.55 * smoothstep(0.62, 0.74, cg) * smoothstep(240.0, 330.0, length(vCr.xz))); }\n",
      fsEmis: "{ float cr = length(vCr.xz), co = 0.42 + 0.9 * exp(-max(uMT, 0.0) * 0.045), in1 = 1.0 - smoothstep(60.0, 215.0, cr); vec3 fl = vec3(vCr.xz * 0.03 + vec2(sin(vTime * 0.05), cos(vTime * 0.043)) * 0.5, vTime * 0.04); float pool = (1.0 - smoothstep(34.0, 92.0, cr + (mn(vCr * 0.05) - 0.5) * 60.0)) * (0.62 + 0.75 * mn(fl * 1.7)); float ck = mcr(vec3(vCr.xz * 0.034, vCr.y * 0.05)) * in1; totalEmissiveRadiance += hot((pool * 1.15 + ck * 0.8) * co) * (0.8 + 3.4 * pool * co + ck); }\n" }, Object.assign({ flatShading: false }, OFF)));
    o.receiveShadow = true; return o;
  }
  function ash() {
    const n = 72, m = 14, R = 1750, P = [], I = []; for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { const a = i / n * TAU, r = 150 + (R - 150) * j / m; P.push(Math.cos(a) * r, 0.5, Math.sin(a) * r); if (i && j) { const q = j * (n + 1) + i; I.push(q, q - n - 2, q - 1, q, q - n - 1, q - n - 2); } } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.setAttribute("normal", new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    return mesh(g, LK.patch(flat("Ash", { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { key: "metAsh", cloud: false, uniforms: TX(), vsHead: "varying vec2 vq;\n", vsBody: "vq = position.xz;\n", fsHead: "varying vec2 vq; uniform float uMR; uniform float uMT; uniform sampler2D lkNo;\n" + X.LIT + NOI,
      fsMap: "float ar = length(vq), an = texture2D(lkNo, vq * 0.0021).r * 0.6 + texture2D(lkNo, vq * 0.013).g * 0.4, aa = smoothstep(uMR, uMR - 160.0, ar) * smoothstep(0.0, 0.5, 1.0 - smoothstep(500.0, 1700.0, ar + (an - 0.5) * 900.0)); if (aa < 0.01) discard; float ab = texture2D(lkNo, vq * 0.041).r * 0.6 + texture2D(lkNo, vq * 0.17).g * 0.4; vec3 ac = mix(vec3(0.075, 0.066, 0.058), vec3(0.42, 0.385, 0.335), clamp(0.1 + 0.75 * smoothstep(0.3, 0.72, ab) + 0.5 * (an - 0.5) - 0.3 * (1.0 - smoothstep(300.0, 800.0, ar)), 0.0, 1.0)) * (vSky * 0.55 + vEnv * 0.45 + vSunC * 0.3 * max(vSunD.y, 0.0)) * mix(1.0, 0.45, vNight); diffuseColor = vec4(ac, aa * 0.9);\n", fsEnd: "gl_FragColor.rgb *= gl_FragColor.a;\n" }), 1);
  }
  /** One heap: a rough mound with slabs, beams and pieces of wall sticking out of it. Unit size: 1 wide each way, 1 high. */
  function heapGeo(full) {
    const R = RJ.vkit.rng(full ? 77 : 78), P = [], A = [], I = [], n = full ? 9 : 5; const box = (x, y, z, w, h, d, ry, rx, c) => { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rx * 0.6, "YXZ")).setPosition(x, y, z), v = new THREE.Vector3(), o = P.length / 3; for (let i = 0; i < 8; i++) { v.set((i & 1 ? 0.5 : -0.5) * w, (i & 2 ? 0.5 : -0.5) * h, (i & 4 ? 0.5 : -0.5) * d).applyMatrix4(m); P.push(v.x, v.y, v.z); A.push(c); } for (const q of [[0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6], [0, 4, 6, 2], [1, 3, 7, 5]]) I.push(o + q[0], o + q[1], o + q[2], o + q[0], o + q[2], o + q[3]); };
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = i / n * 2 - 1, z = j / n * 2 - 1, r = Math.max(Math.abs(x), Math.abs(z)) * 0.65 + Math.hypot(x, z) * 0.35, e = 1 - smooth(0.25, 1.08, r); P.push(x * (1 + (R() - 0.5) * 0.16), e * (0.5 + 0.62 * R()) - 0.05, z * (1 + (R() - 0.5) * 0.16)); A.push(R() * 0.5); if (i && j) { const q = j * (n + 1) + i; I.push(q, q - 1 - n, q - 2 - n, q, q - n - 2, q - 1); } }
    for (let i = 0, k = full ? 30 : 5; i < k; i++) { const a = R() * TAU, r = Math.sqrt(R()) * 0.82, y = (1 - r) * 0.66 + 0.04, t = R(); if (t < 0.5) box(Math.cos(a) * r, y, Math.sin(a) * r, 0.2 + R() * 0.34, 0.035, 0.16 + R() * 0.26, R() * TAU, (R() - 0.5) * 1.5, 0.55 + R() * 0.25); else if (t < 0.8) box(Math.cos(a) * r, y + 0.08, Math.sin(a) * r, 0.022, 0.5 + R() * 0.5, 0.022, R() * TAU, (R() - 0.5) * 1.9, 0.95); else box(Math.cos(a) * r * 0.9, y + 0.16, Math.sin(a) * r * 0.9, 0.24 + R() * 0.2, 0.42 + R() * 0.45, 0.03, R() * TAU, (R() - 0.5) * 0.55, 0.8); }
    return { P: new THREE.Float32BufferAttribute(P, 3), A: new THREE.Float32BufferAttribute(A, 1), I: new THREE.Uint16BufferAttribute(I, 1) };
  }
  const heapMaterial = () => solid("Heap", { vsHead: "attribute vec4 i0; attribute vec4 i1; attribute float aC; varying vec3 vHp; varying vec3 vHs; uniform float uMT;\n", vsBody: "{ float gr = smoothstep(0.4, 5.0, uMT - i1.x), cy = cos(i1.z), sy = sin(i1.z); vec2 q = position.xz * i0.zw * (0.55 + 0.45 * gr); transformed = vec3(i0.x + q.x * cy + q.y * sy, i1.w + position.y * i1.y * gr - 1.5 * (1.0 - gr), i0.y - q.x * sy + q.y * cy); if (gr <= 0.0) transformed = vec3(0.0, -90.0, 0.0); vHp = transformed; vHs = vec3(aC, fract(i0.x * 0.137 + i0.y * 0.071), position.y); }\n", fsHead: NOI + "varying vec3 vHp; varying vec3 vHs; uniform float uMT;\n",
      fsColor: "{ float hn = mn(vHp * 0.45) * 0.55 + mn(vHp * 1.9) * 0.45; vec3 hc = vHs.y < 0.35 ? vec3(0.2, 0.125, 0.098) : vHs.y < 0.7 ? vec3(0.185, 0.172, 0.155) : vec3(0.135, 0.122, 0.108); hc = mix(hc, vec3(0.25, 0.235, 0.215), step(0.52, vHs.x)); hc = mix(hc, vec3(0.11, 0.055, 0.035), step(0.9, vHs.x)); hc = mix(hc, vec3(0.05, 0.045, 0.04), 0.75 * smoothstep(0.45, 0.7, mn(vHp * 0.11 + 5.0))); diffuseColor.rgb = hc * (0.35 + 0.95 * hn) * (0.55 + 0.45 * smoothstep(0.0, 0.5, vHs.z)); }\n",
      fsEmis: "{ float em = smoothstep(0.7, 0.86, mn(vHp * 0.16)) * smoothstep(0.55, 0.75, mn(vHp * 0.9 + vec3(0.0, -vTime * 0.25, 0.0))); totalEmissiveRadiance += vec3(1.0, 0.3, 0.05) * em * (0.7 + 2.6 * exp(-max(uMT, 0.0) * 0.03)); }\n" }, Object.assign({ side: THREE.DoubleSide }, OFF));
  const CEL = 520, cells = [];
  function* heaps() {
    const cap = [1300, 2300, 3300, 4200][LK.q()], L = M.roots.filter((r) => { const f = r.f[0]; return (f === SINK || f === TOPPLE || f === BROKEN) && r.b.area > 60; }).sort((a, b) => b.b.area * (b.H + 20) - a.b.area * (a.H + 20)).slice(0, cap), by = new Map(); yield; const near = heapGeo(true), far = heapGeo(false); M.stats.heaps = L.length; yield;
    for (const r of L) { const x = r.b.cx - HOLE[0], z = r.b.cz - HOLE[1], k = Math.floor(x / CEL) + "," + Math.floor(z / CEL); let a = by.get(k); if (!a) by.set(k, (a = [])); const s = Math.sqrt(r.b.area) * 0.5, br = r.f[0] === BROKEN; a.push(x, z, s * (br ? 0.86 : 1.5 + h1(x, 2.2) * 0.45), s * (br ? 0.86 : 1.25 + h1(z, 4.4) * 0.45), r.f[1], br ? Math.min(12, r.f[2] * 0.3) : r.f[3], -29 * Math.PI / 180 + Math.floor(h1(x, z) * 4) * Math.PI / 2 + (br ? 0 : (h1(z, x) - 0.5) * 0.3), br ? Math.max(1, r.f[2] - 7) : 0); }
    const mt = F.heapMat;
    for (const a of by.values()) { yield; const n = a.length / 8, b = new THREE.InstancedInterleavedBuffer(new Float32Array(a), 8, 1), c = new THREE.Vector3(), s = new THREE.Sphere(); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < n; i++) { x0 = Math.min(x0, a[i * 8]); x1 = Math.max(x1, a[i * 8]); z0 = Math.min(z0, a[i * 8 + 1]); z1 = Math.max(z1, a[i * 8 + 1]); } c.set((x0 + x1) / 2, 40, (z0 + z1) / 2); s.set(c, Math.hypot(x1 - x0, z1 - z0) / 2 + 170);
      const o = { c, near: null, far: null }; for (const [k, q] of [["near", near], ["far", far]]) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.P); g.setAttribute("aC", q.A); g.setIndex(q.I); g.setAttribute("i0", new THREE.InterleavedBufferAttribute(b, 4, 0)); g.setAttribute("i1", new THREE.InterleavedBufferAttribute(b, 4, 4)); g.instanceCount = n; g.boundingSphere = s; o[k] = mesh(g, mt); o[k].frustumCulled = true; o[k].receiveShadow = true; } cells.push(o); }
  }
  function flying() {
    const n = [90, 160, 240, 320][LK.q()], a = new Float32Array(n * 12), gv = 26; for (let i = 0; i < n; i++) { const an = RND() * TAU, t1 = rr(3.5, 13), big = i < HITS.length ? HITS[i] : null; let vx, vz, vy, T1, s, t0; if (big) { T1 = big[2]; t0 = 0.15; const d = T1 - t0; vx = big[0] / d; vz = big[1] / d; vy = gv * d / 2; s = 26; } else { t0 = rr(0.05, 0.5); T1 = t0 + t1; const v = rr(40, 210); vx = Math.cos(an) * v; vz = Math.sin(an) * v; vy = gv * t1 / 2; s = Math.pow(RND(), 2.5) * 15 + 2.5; } a.set([vx, vy, vz, t0, T1, s, RND(), rr(-4, 4), rr(0.6, 1.3), rr(0.6, 1.3), rr(0.6, 1.3), 0], i * 12); }
    const q = new THREE.IcosahedronGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", q.attributes.position); g.setAttribute("normal", q.attributes.normal); const b = new THREE.InstancedInterleavedBuffer(a, 12, 1); for (let i = 0; i < 3; i++) g.setAttribute("r" + "ab" .charAt(i % 2) + i, new THREE.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = n;
    return mesh(g, solid("Fly", { vsHead: "attribute vec4 ra0; attribute vec4 rb1; attribute vec4 ra2; varying vec3 vFl; varying float vHt; uniform float uMT;\n" + NOI, vsBody: "{ float ag = clamp(uMT - ra0.w, 0.0, rb1.x - ra0.w), on = step(ra0.w, uMT), an = ag * rb1.w; vec3 q = position * ra2.xyz * (0.72 + 0.56 * mn(position * 1.6 + rb1.z * 30.0)) * rb1.y; q.xz = vec2(q.x * cos(an) - q.z * sin(an), q.x * sin(an) + q.z * cos(an)); q.xy = vec2(q.x * cos(an * 0.7) - q.y * sin(an * 0.7), q.x * sin(an * 0.7) + q.y * cos(an * 0.7)); transformed = q + vec3(ra0.x * ag, ra0.y * ag - 13.0 * ag * ag, ra0.z * ag); if (on < 0.5) transformed = vec3(0.0, -90.0, 0.0); vFl = position * 2.0 + rb1.z * 9.0; vHt = exp(-ag * 0.16) * exp(-max(0.0, uMT - rb1.x) * 0.12); }\n", fsHead: NOI + "varying vec3 vFl; varying float vHt;\n", fsColor: "diffuseColor.rgb = vec3(0.13, 0.11, 0.095) * (0.6 + 0.8 * mn(vFl * 2.0));\n", fsEmis: "totalEmissiveRadiance += hot((0.12 + mcr(vFl) * 0.85) * vHt) * (0.4 + 2.2 * vHt);\n" }), 2);
  }
  /** Glow round the rock: a round patch of light that always faces you. */
  function halo() {
    return mesh(new THREE.PlaneGeometry(2, 2), LK.patch(flat("Halo", { fog: false }), { key: "metHalo", cloud: false, uniforms: Object.assign(TX(), { uHk: (M.halo = { value: new THREE.Vector4(1, 0.6, 0.25, 0) }) }), vsHead: "varying vec2 vq;\n", vsBody: "vq = position.xy;\n", vsProject: "vec4 mvPosition = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); mvPosition.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * mvPosition;\n", fsHead: "varying vec2 vq; uniform vec4 uHk;\n", fsMap: "float hd = max(0.0, 1.0 - length(vq)); float hk = hd * hd * hd * 0.8 + pow(hd, 9.0) * 3.0; diffuseColor = vec4(uHk.rgb * hk * uHk.w, 0.0); if (hk < 0.002) discard;\n", fsEnd: "gl_FragColor.a = 0.0;\n" }), 11);
  }

  /* ======================= setting it up ======================= */
  /** What costs nothing until it is called: only the shaders are built, long before they are needed. */
  async function shaders() {
    F = {}; F.rock = rock(); await LK.breathe(); F.tail = tail(110, 3900, 1, 9); F.tail2 = tail(62, 1200, 1.6, 10); await LK.breathe(); F.wall = wall(); F.dome = dome(); F.halo = halo(); F.crater = crater(); await LK.breathe(); F.ash = ash(); F.fly = flying(); await LK.breathe();
    const g = new THREE.BoxGeometry(1, 1, 1), n = g.attributes.position.count, A = (k, w) => g.setAttribute(k, new THREE.Float32BufferAttribute(new Float32Array(n * w), w)); A("aB", 2); A("aF", 4); A("aC", 4); A("aHit", 4); const m = materials(); F.probe = mesh(g, m); F.probe.castShadow = F.probe.receiveShadow = true; F.probe2 = mesh(g, depth);
    F.puffMat = puffMaterial(); F.heapMat = heapMaterial(); const p3 = late(puffGeo(new Float32Array(FL)), F.puffMat), hg = new THREE.InstancedBufferGeometry(), hq = heapGeo(false), hb = new THREE.InstancedInterleavedBuffer(new Float32Array(8), 8, 1); hg.setAttribute("position", hq.P); hg.setAttribute("aC", hq.A); hg.setIndex(hq.I); hg.setAttribute("i0", new THREE.InterleavedBufferAttribute(hb, 4, 0)); hg.setAttribute("i1", new THREE.InterleavedBufferAttribute(hb, 4, 4)); hg.instanceCount = 1; const p4 = mesh(hg, F.heapMat); p4.receiveShadow = true;
    F.puffs = null; await LK.warm(S.group); S.group.remove(F.probe, F.probe2, p3, p4); // (every shader of the strike exists before anyone can call it)
  }
  /** The city learns its fate: runs a few milliseconds a frame while the sirens sound. */
  function* prepare() {
    if (!M.roots) yield* plan(); if (!F.puffs) { F.puffs = yield* puffs(); yield; yield* heaps(); yield; towers(); yield; F.warm = 1; LK.warm(F.puffs).then(() => LK.warm(cells[0] ? cells[0].near : F.puffs)).then(() => { F.warm = 2; }); }
    for (const m of C.group.children.slice()) if (near(m)) { yield* mark(m, null); yield; }
    for (const t of F.towers) for (const m of t.mass) yield* mark(m, t); while (F.warm !== 2) yield 1; M.ready = true;
  }
  const near = (m) => m.isMesh && m.material === RJ.nyc.massMat && m.userData.osm && Math.hypot(m.position.x - HOLE[0], m.position.z - HOLE[1]) < REACH + 900;
  /** The landmarks: own models, each a mesh of walls and groups with crowns, spires, signs. They fall as one. */
  function towers() {
    const L = [], N = RJ.nyc; F.towers = L; F.gone = []; const d2 = (o) => Math.hypot(o.position.x - HOLE[0], o.position.z - HOLE[1]);
    for (const m of N.group.children) if (m.isMesh && m.material === N.massMat && !m.userData.osm && d2(m) < 1700 && m.geometry.attributes.position.count < 600 && m.layers.mask & 1 && !m.isInstancedMesh) { m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, x = m.position.x + (b.min.x + b.max.x) / 2, z = m.position.z + (b.min.z + b.max.z) / 2, h = b.max.y - G, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z); if (h < 15 || w > 420) continue; let t = L.find((q) => Math.hypot(q.b.cx - x, q.b.cz - z) < 45); if (!t) L.push((t = { b: { cx: x, cz: z, area: w * w * 0.5 }, H: 0, mass: [], grp: [] })); t.mass.push(m); t.H = Math.max(t.H, h); t.w = Math.max(t.w || 0, w); }
    for (const t of L) { const d = Math.hypot(t.b.cx - HOLE[0], t.b.cz - HOLE[1]), k = Math.round(t.b.cx); t.f = d < RC ? [GONE, 0.05, 0, 0] : [t.H > 300 && d > 600 || t.H > 130 && h1(k, 3) < 0.5 ? TOPPLE : SINK, d / SHOCK + 1.2 + h1(k, 7) * 5, Math.round(t.H), 14]; }
    for (const o of N.group.children) { if (o.isMesh && o.material !== N.massMat && d2(o) < 900 && o.material.isShaderMaterial) F.gone.push(o); }
    for (const o of C.group.children) if (o.isMesh && o.material.isShaderMaterial && d2(o) < 1300) F.gone.push(o); // the big screens
    M.stats.landmarks = L.length; parts();
  }
  /** The models that belong to a tower (some are loaded only when you are near). */
  function parts() {
    F.parts = RJ.nyc.group.children.length; for (const o of RJ.nyc.group.children) { if (!o.isGroup || o.userData.metHit) continue; const x = o.position.x, z = o.position.z; if (Math.hypot(x - HOLE[0], z - HOLE[1]) > 1700) continue; const t = F.towers.find((q) => Math.hypot(q.b.cx - x, q.b.cz - z) < Math.max(60, q.w)); if (!t) continue;
      o.userData.metHit = 1; const g = { o, p: o.position.clone(), q: o.quaternion.clone(), a: o.matrixAutoUpdate, m: null }; if (/^lmodel/.test(o.name)) { const s = new Set(); o.traverse((m) => { if (m.isMesh) for (const k of [].concat(m.material)) if (k.color) s.add(k); }); g.m = [...s].map((k) => [k, k.color.clone()]); } t.grp.push(g); }
  }
  const _q = new THREE.Quaternion(), _a = new THREE.Vector3(), _v = new THREE.Vector3();
  function pose(t, T) { // the same motion as in the shader, for the parts that are models of their own
    const f = t.f, ag = T - Math.round(f[1] * 100) / 100, on = ag > 0; if (!on && !t.moved) return; t.moved = on; let th = 0, dr = 0, dx = 0, dz = 0;
    if (on) { if (f[0] === GONE) dr = 900; else if (f[0] === SINK) dr = Math.min(f[2] + 6, 3.1 * ag * ag) + (ag > 9 ? 60 : 0); else { th = Math.min(1.5, 0.012 * ag + 0.034 * ag * ag); dr = smooth(3.5, 9, ag) * (9 + f[2] * 0.05); } }
    if (th) { const x = t.b.cx - HOLE[0], z = t.b.cz - HOLE[1], l = Math.hypot(x, z), z100 = Math.round(f[1] * 100) * 0.0731, tw = (z100 - Math.floor(z100) - 0.5) * 1.5, c = Math.cos(tw), s = Math.sin(tw); dx = (x * c - z * s) / l; dz = (x * s + z * c) / l; _q.setFromAxisAngle(_a.set(dz, 0, -dx), th); }
    const dk = 1 - 0.68 * smooth(0, 3, ag); for (const g of t.grp) { if (g.m) for (const k of g.m) k[0].color.copy(k[1]).multiplyScalar(dk); _v.set(g.p.x - t.b.cx, g.p.y - G, g.p.z - t.b.cz); if (th) _v.applyQuaternion(_q); g.o.position.set(t.b.cx + _v.x, G + _v.y - dr, t.b.cz + _v.z); if (th) g.o.quaternion.copy(_q).multiply(g.q); else g.o.quaternion.copy(g.q); if (!g.a) { g.o.updateMatrix(); g.o.matrixWorldNeedsUpdate = true; } }
  }
  /** Give the damaged meshes the second material, or the normal one back. */
  function dress(on) {
    if (M.dressed === on) return; M.dressed = on; const N = RJ.nyc, a = on ? N.massMat : mat, b = on ? mat : N.massMat; if (on) mat.envMapIntensity = N.massMat.envMapIntensity;
    for (const g of [C.group, N.group]) for (const m of g.children) if (m.material === a && m.geometry && m.geometry.attributes.aHit) { m.material = b; m.customDepthMaterial = on ? depth : undefined; }
  }
  /** Roofs are as high as what is left of them (for collisions), trees and traffic are gone. */
  function roofs(down) {
    if (M.down === down || !M.all) return; M.down = down;
    for (const b of M.all) { const f = b.up.fam.f; if (b.top0 == null) b.top0 = b.top; b.top = !down || !f[0] || f[0] === BURNT ? b.top0 : f[0] === BROKEN ? Math.min(b.top0, b.base + f[2]) : f[0] === GONE ? b.base : Math.min(b.top0, b.base + f[3]); }
    skyline(down);
  }
  /** The city as seen from far away (its own mesh on the horizon layer): what fell is flat there too. */
  function skyline(down) {
    for (const o of [C.far, C.farPt]) { if (!o) continue; const p = o.geometry.attributes.position, a = p.array; if (down) { o.keepY = []; for (let i = 0; i < p.count; i++) { const x = a[i * 3] - HOLE[0], z = a[i * 3 + 2] - HOLE[1], d = Math.hypot(x, z), y = a[i * 3 + 1]; if (d < 1750 && y > G + 14) { const k = o === C.farPt ? -50 : G + 8 + (d > 1000 ? 30 * smooth(1000, 1750, d) : 0); if (y > k) { o.keepY.push(i, y); a[i * 3 + 1] = k; } } } } else if (o.keepY) { for (let i = 0; i < o.keepY.length; i += 2) a[o.keepY[i] * 3 + 1] = o.keepY[i + 1]; o.keepY = null; } p.needsUpdate = true; }
  }

  /* ======================= every frame ======================= */
  const TREES = 1450, still = (x, z) => Math.hypot(x - HOLE[0], z - HOLE[1]) < 1900;
  let job = null, lent = false, flashEl = null, heard = {}, light = 0; const hitJets = new Set();
  const calm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function flash() { // one soft white-out, never a flicker
    if (!flashEl) { flashEl = document.createElement("div"); flashEl.style.cssText = "position:fixed;inset:0;background:#fff4e2;pointer-events:none;z-index:15;opacity:0"; document.body.appendChild(flashEl); }
    flashEl.style.transition = "opacity .12s linear"; flashEl.style.opacity = calm ? "0.25" : "0.82"; setTimeout(() => { flashEl.style.transition = "opacity 2.2s cubic-bezier(.2,.6,.3,1)"; flashEl.style.opacity = "0"; }, 150);
  }
  function lamp(T) { // the explosions' lamp, borrowed: a lamp of its own would make every shader build again (see nuke.js)
    const FX = RJ.fx, L = FX && FX.light; if (!L) return; let k = 0; if (T > -8 && T < 0) k = 0.4 + 4.6 * smooth(-7, 0, T); else if (T >= 0 && T < 26) k = 34 * Math.exp(-T * 1.7) + 4.5 * Math.exp(-T * 0.16);
    if (k < 0.12) { if (lent) { lent = false; FX.lightHeld = false; L.distance = 700; L.decay = 2; if (!(FX.lightLevel > 0)) L.intensity = 0; } return; }
    lent = FX.lightHeld = true; FX.lightLevel = 0; L.distance = 60000; L.decay = 1.2; L.intensity = k; L.color.setRGB(1, 0.72, 0.42); if (T < 0) L.position.set(HOLE[0] + DIR.x * T * SPEED, Math.max(G + 300, G + DIR.y * T * SPEED), HOLE[1] + DIR.z * T * SPEED); else L.position.set(HOLE[0], G + 260 + T * 30, HOLE[1]);
  }
  /** Everything as it is at second T. */
  function show(T) {
    U.uMT.value = T; const R = (U.uMR.value = Math.max(0, T) * SHOCK), up = T < 0 && T > FROM; F.rock.visible = F.tail.visible = F.tail2.visible = up; F.halo.visible = T > FROM && T < 3;
    if (up) { const d = T * SPEED; F.rock.position.copy(DIR).multiplyScalar(d); F.rock.rotation.set(T * 0.9, T * 0.6, 0); F.rock.at.set(HOLE[0] + F.rock.position.x, G + F.rock.position.y, HOLE[1] + F.rock.position.z); F.tail.position.copy(F.rock.position); F.tail2.position.copy(F.rock.position); F.halo.position.copy(F.rock.position); F.halo.scale.setScalar(1100); M.halo.value.set(1, 0.55, 0.22, 0.9 * smooth(FROM, FROM + 3, T)); }
    else if (T >= 0) { F.halo.position.set(0, 120, 0); F.halo.scale.setScalar(1500 + T * 900); M.halo.value.set(1, 0.72, 0.42, 2.0 * Math.exp(-T * 2.1)); }
    if (F.puffs) F.puffs.visible = T > FROM; F.wall.visible = R > 200 && R < 2450; F.dome.visible = R > 60 && R < 2600; if (F.dome.visible) F.dome.scale.set(R * 1.12, R * 0.85, R * 1.12); F.crater.visible = T > 0; F.ash.visible = R > 150; F.fly.visible = T > 0.05;
    const cp = RJ.camera.position; for (const c of cells) { const on = T > 0.5, d = Math.hypot(cp.x - HOLE[0] - c.c.x, cp.z - HOLE[1] - c.c.z) - 300, n = d < [260, 520, 900, 1300][LK.q()] && cp.y < 1500; c.near.visible = on && n; c.far.visible = on && !n; }
    if (F.towers) { if (F.parts !== RJ.nyc.group.children.length) parts(); for (const t of F.towers) pose(t, T); } for (const o of F.gone || []) if (T > 0.3) o.visible = false;
    lamp(T); dress(T > -0.6); roofs(T > 9);
    C.still = T > 0.1 ? still : null; if (!F.fine) F.fine = RJ.nyc.group.children.find((o) => o.name === "nyc-detail"); if (F.fine && T > 0.1) for (const o of F.fine.children) if (Math.hypot(o.position.x - HOLE[0], o.position.z - HOLE[1]) < Math.min(TREES, R)) o.visible = false; for (const s of LK.sites) if (s !== S && Math.hypot(s.x - HOLE[0], s.z - HOLE[1]) < 1000 && s.r < 1200 && !s.city) { if (T > 0.2) { if (!s.put) { s.put = s.load; s.load = -1e6; if (s.state === 2) LK.unload(s); } } else if (s.put) { s.load = s.put; s.put = 0; } }
  }
  /** After the city has decided what to draw: no trees where the front has passed. */
  function clear() { if (!M.live || M.T < 0.2) return; const R = Math.min(TREES, U.uMR.value); for (const B of C.blocks.values()) if (B.lod === 1 && Math.hypot(B.x - HOLE[0], B.z - HOLE[1]) < TREES + 800) for (const q of B.mid) if (q && q.trees && q.trees.visible && Math.hypot(q.trees.position.x - HOLE[0], q.trees.position.z - HOLE[1]) < R) q.trees.visible = false; }
  function boom(T0, T) {
    const cam = RJ.camera, AU = RJ.audio, dist = (x, y, z) => cam.position.distanceTo(_v.set(HOLE[0] + x, G + y, HOLE[1] + z)), once = (k, at, f) => { if (T0 < at && T >= at && !heard[k]) { heard[k] = 1; f(); } };
    once("flash", 0, () => { if (dist(0, 0, 0) < 40000) flash(); if (RJ.camKick) RJ.camKick(0.5); });
    const d = dist(0, 0, 0); once("front", d / 340, () => { AU.explosion(Math.min(700, d * 0.12), 5); if (RJ.camKick) RJ.camKick(clamp(3.4 - d / 2200, 0.35, 2.6)); }); once("roll", d / 340 + 1.6, () => AU.explosion(900, 6)); once("roll2", d / 340 + 4, () => AU.explosion(1500, 6));
    once("sonic", -1.5, () => { AU.explosion(1200, 3); if (RJ.camKick) RJ.camKick(0.4); }); HITS.forEach((f, i) => { const e = dist(f[0], 0, f[1]); once("h" + i, f[2] + e / 340, () => { AU.explosion(e * 0.35, 3); if (RJ.camKick) RJ.camKick(clamp(1.4 - e / 1800, 0, 1.2)); }); });
    // jets in the way of the front are thrown about; only right under the rock is it the end
    if (RJ.combat && T > 0 && T < 14) { const R = T * SHOCK * 1.12; for (const ac of RJ.combat.aircraft) { if (!ac.alive || hitJets.has(ac)) continue; const q = _v.set(ac.pos.x - HOLE[0], ac.pos.y - G, ac.pos.z - HOLE[1]), l = q.length(); if (l > R) continue; hitJets.add(ac); if (l < 420) { ac.damage(9999, null, "blast"); continue; } if (l < 5000) { q.multiplyScalar(1 / l); q.y = Math.abs(q.y) + 0.25; ac.vel.addScaledVector(q, 95 * (1 - l / 5000)); } } }
  }
  M.show = show;
  function tick(dt) {
    if (!M.live || !(dt > 0)) return; const T0 = M.T;
    if (job) { const t = performance.now(), lim = [2, 2.6, 3.2, 4][LK.q()]; do { const r = job.next(); if (r.done) { job = null; break; } if (r.value === 1) break; } while (performance.now() - t < lim); M.stats.slice = Math.max(M.stats.slice || 0, performance.now() - t); }
    if (M.back) { M.T -= dt * (M.T > 14 ? 9 : M.T > 0 ? 2.6 : 3); if (M.T <= FROM) return reset(); } else if (M.falling) { M.T = Math.min(REST, M.T + dt); boom(T0, M.T); }
    show(M.T);
  }
  /** The city as it was. */
  function reset() {
    if (!M.live) return; job = null; M.falling = M.back = false; M.T = FROM - 1; show(M.T); M.live = false; M.ready = false; heard = {}; hitJets.clear(); C.still = null; for (const o of S.group.children) o.visible = false;
    for (const o of F.gone || []) o.visible = true; if (M.ev && !M.ev.on) offer(M.ev, false);
  }
  /** What the button does next (never changed while the event runs: it would lose its place). */
  const offer = (e, undo) => { e.phases = undo ? e.undo : e.strike; e.firm = undo; e.button = undo ? "TURN TIME BACK" : "CALL THE METEOR"; };
  M.reset = () => { if (M.ev && M.ev.on) E.stop(M.ev); reset(); };

  /* ======================= the event ======================= */
  const city = () => { C = RJ.nyc.osmCity && RJ.nyc.osmCity(); return C && !C.asleep; };
  if (RJ.DEFAULT_KEYS && !RJ.DEFAULT_KEYS.meteor) RJ.DEFAULT_KEYS.meteor = "]"; if (RJ.ACTION_NAMES) RJ.ACTION_NAMES.meteor = RJ.ACTION_NAMES.meteor || "New York: call down the meteor, or turn time back"; if (RJ.settings && RJ.settings.keys && !RJ.settings.keys.meteor) RJ.settings.keys.meteor = "]";
  CL.place("nyc", (C0) => {
    C = C0; const p = CE.geo(C, PLACE[0], PLACE[1]); HOLE[0] = p[0]; HOLE[1] = p[1]; U.uMC.value.set(p[0], p[1], G, 0);
    const N = RJ.nyc; // landmarks that have fallen are no longer in the way, the crater is
    N.after = function (x, z, h) { if (M.live && M.down) { const dx = x - HOLE[0], dz = z - HOLE[1]; if (dx * dx + dz * dz < 1800 * 1800) { for (const t of F.towers) if (Math.hypot(x - t.b.cx, z - t.b.cz) < t.w * 0.75) { h = Math.max(C.heightAt(x, z), G + 14); break; } if (dx * dx + dz * dz < 230000) h = Math.max(h, G + bowl(dx, dz)); } } return h; };
    E.hush = (e) => M.live && e !== M.ev && e.S !== S && Math.hypot(e.S.x - HOLE[0], e.S.z - HOLE[1]) < 14000; // no parade through the ruins
    C.after = clear; C.onMesh = function* (m) { if (M.live && M.seeds && near(m)) { yield* mark(m, null); if (M.dressed && m.geometry.attributes.aHit) { m.material = mat; m.customDepthMaterial = depth; } } };
    S = LK.site({ id: "nyc-meteor", name: "New York City", x: p[0], y: G, z: p[1], r: REACH, load: 15000, keep: true, async build(s) {
      S = s; await shaders(); let a = 0; Z.add(s, { kind: "fall", x: 0, y: 60, z: 0, r: 2600, vol: 1, rate: 0.42, level: () => a }); Z.add(s, { kind: "fall", x: 0, y: 900, z: 0, r: 5000, vol: 0.9, rate: 0.7, level: () => (M.live && M.falling && M.T < 0 ? smooth(FROM, 0, M.T) : 0) }); M.roar = () => { a = M.live && M.T > 0 ? 0.25 * (1 - smooth(12, 40, M.T)) + 0.9 * (1 - smooth(1, 15, M.T)) : 0; };
      const siren = (k) => { for (const [x, z] of [[-900, 1500], [700, 1900], [1100, -700], [-1200, -400]]) Z.play(s, "siren", x, 40, z, 0.9, { delay: k + RND() * 1.5, r: 900 }); }, say = (a, b, t) => { if (RJ.ui) RJ.ui.flash(a, b, t || 3); };
      const strike = [
        { name: "Sirens: something is coming", secs: 8, start() { reset(); if (!city()) return; M.live = true; M.T = FROM - 1; M.falling = M.back = false; heard = {}; hitJets.clear(); job = prepare(); siren(0); say("METEOR INCOMING", "Impact in Midtown Manhattan. Get clear of the centre.", 4); }, update(e) { if (!M.ready && e.t > e.len - 0.6) e.t = e.len - 0.6; } },
        { name: "It enters the atmosphere", secs: -FROM, start() { M.T = FROM; M.falling = true; siren(1); } },
        { name: "Impact", secs: 13 }, { name: "The city falls", secs: 22 }],
        back = [{ name: "Time runs backwards", secs: 26, start() { M.back = true; M.falling = false; say("TIME REVERSED", "New York rebuilds itself", 3); }, update(e) { if (!M.live) e.t = e.len; } }];
      const e = (M.ev = E.register({ id: "nyc-meteor", S: s, wide: true, auto: false, name: "Meteor strike", button: "CALL THE METEOR", near: 0, show: 12000, key: "meteor", cooldown: 0.1, phases: strike, can: () => city() && s.state === 2, end(q) { offer(q, M.live && !M.back); }, stop() { reset(); }, cam: view }));
      e.strike = strike; e.undo = back;
    }, update(s, dt) { tick(dt); M.roar(); }, show(s, on) { if (!on) { reset(); M.all = M.seeds = M.roots = null; } } });
  });
  /** The watching camera: the rock coming down over the skyline, the impact, then a slow circle over the ruins. */
  function view(e, t, p, l) {
    const T = M.T, w = smooth(9, 20, T), a = 0.25 + Math.max(0, T - 9) * 0.03, r = lerp(2700, 1250, smooth(10, 45, T)); const bx = 520, by = 330 + clamp(T, 0, 12) * 26, bz = 2450 + clamp(T, 0, 12) * 45;
    p[0] = lerp(bx, Math.sin(a) * r, w); p[1] = lerp(by, lerp(900, 480, smooth(15, 50, T)), w); p[2] = lerp(bz, Math.cos(a) * r, w); const c = smooth(-9, -0.4, T), d = Math.max(FROM, Math.min(0, T)) * SPEED, k = T < 0 ? 0.42 : 0; l[0] = lerp(DIR.x * d * k, 0, c); l[1] = lerp(200 + DIR.y * d * k, 170, c) - 110 * w; l[2] = lerp(DIR.z * d * k, 0, c); return lerp(66, 56, w);
  }
  RJ.on && RJ.on("nuke", () => { if (M.live) reset(); });
})(window.RJ);

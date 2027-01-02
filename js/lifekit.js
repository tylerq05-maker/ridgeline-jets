/* Jet City — the shared life kit: people, vehicles, animals, events, sound and building blocks for every location.
 * Guide: docs/transform/LIFEKIT.md. It grows out of the ninja village's own systems: the same patched materials
 * (village-kit.js K.patch, so sun, sky, haze and cloud shadows match), the same modelling tools (K.Builder) and the
 * same skeleton (village-body.js), generalised so any location can use them.
 *   lifekit.js         core: clock and light, the mesh builder, textures, materials, locations loading by distance
 *   lifekit-people.js  people: outfits, actions, paths, crowds       lifekit-moves.js  vehicles, boats, trains, animals
 *   lifekit-fx.js      particles, water, lights, sound               lifekit-events.js the event director and its button
 *   lifekit-parts.js   houses, props, roads, walls, cranes …
 * Anything that moves does so in the vertex shader wherever possible: script only acts when something changes. */
(function (RJ) {
  "use strict";
  const K = RJ.vkit; if (!K || !window.THREE) return;
  const LK = (RJ.lifekit = { sites: [], now: 0, ready: true, stats: {} }), TAU = Math.PI * 2;
  LK.TAU = TAU; LK.rng = K.rng; LK.clamp = K.clamp; LK.lerp = K.lerp; LK.sstep = K.sstep; LK.R128 = parseInt(THREE.REVISION, 10) < 152;
  /** 0 low · 1 medium (and smooth) · 2 high · 3 ultra */
  LK.q = () => ({ low: 0, medium: 1, high: 2, ultra: 3 }[RJ.settings && RJ.settings.quality] || 0);
  /** How much life there is on this preset. */
  LK.amount = () => [0.5, 0.85, 1, 1.25][LK.q()];
  LK.pack = (r, g, b) => Math.round(K.clamp(r, 0, 1) * 255) + Math.round(K.clamp(g, 0, 1) * 255) * 256 + Math.round(K.clamp(b, 0, 1) * 255) * 65536;
  /** "#rrggbb" number to [r, g, b] in the scale the kit's materials work in. */
  LK.rgb = (h) => { const c = [16, 8, 0].map((s) => Math.pow(((h >> s) & 255) / 255, 1.5)), g = c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15; return c.map((v) => v * 0.86 + g * 0.14); };
  LK.hex = (h) => LK.pack(...LK.rgb(h));
  LK.breathe = K.breathe;

  /* ======================= shared uniforms ======================= */
  const NG = K.NGLOW, V4 = (x, y, z, w) => new THREE.Vector4(x, y, z, w);
  const U = (LK.U = { vAlb: { value: null }, vNrm: { value: null }, vTime: { value: 0 }, vNight: { value: 0 }, vWind: { value: V4(1, 0.4, 1, 0) }, vTexN: { value: 256 },
    vGlowP: { value: Array.from({ length: NG }, () => V4(0, -1e6, 0, 1)) }, vGlowC: { value: Array.from({ length: NG }, () => new THREE.Vector3()) },
    vShXf: { value: V4(0, 0, 1, 0) }, vLmXf: { value: new THREE.Vector3() }, vAvg: { value: Array.from({ length: 26 }, () => new THREE.Vector2(1, 0)) },
    vEnv: { value: new THREE.Vector3(0.3, 0.33, 0.36) }, vSky: { value: new THREE.Color(0.5, 0.65, 0.85) }, vSunC: { value: new THREE.Color(1, 1, 1) }, vSunD: { value: new THREE.Vector3(0, 1, 0) },
    lkEx: { value: new Float32Array(16) } });
  /** A patched built-in material that listens to the kit's own clock and light. Options as in K.patch. */
  LK.patch = function (m, o) { // the vertex stage gets the shared uniforms it asks for
    const v = [o.vsNormal, o.vsBody, o.vsProject, o.vsEnd].join(" "); let h = o.vsHead || ""; const own = K.GLSL_VS + h; for (const [n, t] of [["vNight", "float"], ["vSunD", "vec3"], ["vSunC", "vec3"], ["vSky", "vec3"], ["vEnv", "vec3"], ["vWind", "vec4"], ["vTime", "float"]]) if (new RegExp("\\b" + n + "\\b").test(v + h) && !new RegExp("uniform\\s+\\w+\\s+(?:\\w+\\s*,\\s*)*" + n + "\\b").test(own)) h = "uniform " + t + " " + n + ";\n" + h; if (h) o = Object.assign({}, o, { vsHead: h });
    { const f = [o.fsMap, o.fsColor, o.fsNormal, o.fsEmis, o.fsShade, o.fsAO, o.fsEnd, o.fsOut, o.fsLight].join(" "); let fh = o.fsHead || ""; for (const [n, t] of [["vSunD", "vec3"], ["vSunC", "vec3"], ["vSky", "vec3"], ["vEnv", "vec3"], ["vWind", "vec4"]]) if (new RegExp("\\b" + n + "\\b").test(f + fh) && !new RegExp("uniform\\s+\\w+\\s+(?:\\w+\\s*,\\s*)*" + n + "\\b").test(K.GLSL_FS + fh)) fh = "uniform " + t + " " + n + ";\n" + fh; if (fh) o = Object.assign({}, o, { fsHead: fh }); }
    // cameraPosition stays empty for basic materials on the older renderer; the view matrix always has it
    if (m.isMeshBasicMaterial) { const f = (q) => q && q.replace(/\bcameraPosition\b/g, "lkCam()"); if (/cameraPosition/.test([o.fsMap, o.fsEnd].join(" "))) o = Object.assign({}, o, { fsMap: f(o.fsMap), fsEnd: f(o.fsEnd), fsHead: "vec3 lkCam(){ return -(viewMatrix[3].xyz * mat3(viewMatrix)); }\n" + (o.fsHead || "") }); }
    return K.patch(m, Object.assign({}, o, { key: "lk|" + o.key, uniforms: Object.assign({}, U, o.uniforms || {}) })); };
  function light() {
    const W = RJ.world, el = W.sunElev != null ? W.sunElev : 30; U.vNight.value = K.clamp((5 - el) / 9, 0, 1); if (!W.sun || !W.hemi) return;
    const e = W.hemi.intensity * K.ENV * (W.night && K.ENV > 0.7 ? 2.6 : 1);
    U.vSky.value.copy(W.hemi.color).multiplyScalar(W.hemi.intensity * 1.5); U.vEnv.value.set(W.hemi.color.r * e, W.hemi.color.g * e, W.hemi.color.b * e); U.vSunC.value.copy(W.sun.color).multiplyScalar(W.sun.intensity || W.sunIntensity || 0);
    if (W.sunDir) U.vSunD.value.copy(W.sunDir);
    U.vWind.value.w = (RJ.weather && RJ.weather.storm) || 0;
  }
  LK.night = () => U.vNight.value;

  /* ======================= the mesh builder for figures, vehicles and small things =======================
   * Collects faces, then works out normals itself: faces meeting at less than the crease angle are smoothed.
   * Each vertex carries a colour and four numbers (aB) whose meaning belongs to the material that draws it. */
  class Shape {
    constructor() { this.f = []; this.col = [1, 1, 1]; this.a = [0, 0, 0, 0]; this.m = null; this.st = []; }
    c(h) { this.col = typeof h === "number" ? LK.rgb(h) : h; return this; }
    /** Set the four attributes (undefined keeps). */
    at(a, b, c, d) { const o = this.a; this.a = [a == null ? o[0] : a, b == null ? o[1] : b, c == null ? o[2] : c, d == null ? o[3] : d]; return this; }
    /** Move the drawing frame: translate, turn about y, tilt about x, roll about z. */
    push(x, y, z, ry, rx, rz) { const q = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx || 0, ry || 0, rz || 0, "YXZ")).setPosition(x || 0, y || 0, z || 0); this.st.push(this.m); this.m = this.m ? this.m.clone().multiply(q) : q; return this; }
    pop() { this.m = this.st.pop(); return this; }
    P(p) { if (!this.m) return p; const e = this.m.elements, [x, y, z] = p; return [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]; }
    tri(a, b, c) { this.f.push({ v: [this.P(a), this.P(b), this.P(c)], c: this.col, a: this.a }); return this; }
    quad(a, b, c, d) { this.f.push({ v: [this.P(a), this.P(b), this.P(c), this.P(d)], c: this.col, a: this.a }); return this; }
    /** A flat panel seen from both sides. */
    panel(...q) { if (q.length === 3) { this.tri(...q); this.tri(q[2], q[1], q[0]); } else { this.quad(...q); this.quad(q[3], q[2], q[1], q[0]); } return this; }
    /** Box from its centre bottom. tx, tz: top size factors (tapering). */
    box(x, y, z, w, h, d, tx, tz) {
      const a = w / 2, b = d / 2, A = a * (tx == null ? 1 : tx), B = b * (tz == null ? (tx == null ? 1 : tx) : tz), Y = y + h, p = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b]], q = [[x - A, Y, z + B], [x + A, Y, z + B], [x + A, Y, z - B], [x - A, Y, z - B]];
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(p[i], p[j], q[j], q[i]); } this.quad(q[0], q[1], q[2], q[3]); this.quad(p[3], p[2], p[1], p[0]); return this;
    }
    /** Skin over closed rings of points (all the same length). Faces turn outwards by themselves. */
    loft(rings, o) {
      o = o || {}; const n = rings[0].length, mid = (r) => { const m = [0, 0, 0]; for (const p of r) for (let k = 0; k < 3; k++) m[k] += p[k] / n; return m; }, M = rings.map(mid);
      const face = (q, c) => { const u = [q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]], l = q[q.length - 1], v = [l[0] - q[0][0], l[1] - q[0][1], l[2] - q[0][2]], N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const m = mid2(q); if (N[0] * (m[0] - c[0]) + N[1] * (m[1] - c[1]) + N[2] * (m[2] - c[2]) < 0 !== !!o.flip) q.reverse(); if (q.length === 3) this.tri(...q); else this.quad(...q); };
      const mid2 = (q) => { const m = [0, 0, 0]; for (const p of q) for (let k = 0; k < 3; k++) m[k] += p[k] / q.length; return m; }, all = mid2(M);
      const pick = o.pick; // pick(ring, side) may change colour or attributes per face, or return false to leave it out
      for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n - (o.open ? 1 : 0); i++) { if (pick && pick(j, i) === false) continue; const k = (i + 1) % n, c = [(M[j][0] + M[j + 1][0]) / 2, (M[j][1] + M[j + 1][1]) / 2, (M[j][2] + M[j + 1][2]) / 2]; face([rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i]], c); }
      if (o.caps !== false) for (const e of [0, rings.length - 1]) { if (pick && pick(-1, e) === false) continue; const r = rings[e], m = M[e]; if (this.lean && (!e || Math.hypot(r[0][0] - m[0], r[0][1] - m[1], r[0][2] - m[2]) < 0.08)) continue; // lean: ends nobody can see from afar are left open
        for (let i = 0; i < n; i++) face([m, r[i], r[(i + 1) % n]], all); }
      return this;
    }
    /** Round limb: rings [x, y, z, rx, rz] stacked along y. */
    limb(rings, n) { n = n || this.seg || 8; return this.loft(rings.map((r) => Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * TAU; return [r[0] + Math.sin(a) * r[3], r[1], r[2] + Math.cos(a) * (r[4] == null ? r[3] : r[4])]; }))); }
    /** Round bar between two points, radius r to r2. */
    bar(a, b, r, n, r2) { n = n || 6; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, D = d.map((q) => q / l), u = Math.abs(D[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = [D[1] * u[2] - D[2] * u[1], D[2] * u[0] - D[0] * u[2], D[0] * u[1] - D[1] * u[0]], sl = Math.hypot(...s), S = s.map((q) => q / sl), T = [S[1] * D[2] - S[2] * D[1], S[2] * D[0] - S[0] * D[2], S[0] * D[1] - S[1] * D[0]];
      const ring = (e, q) => Array.from({ length: n }, (_, k) => { const t = ((k + 0.5) / n) * TAU, c = Math.cos(t) * q, w = Math.sin(t) * q; return [e[0] + S[0] * c + T[0] * w, e[1] + S[1] * c + T[1] * w, e[2] + S[2] * c + T[2] * w]; }); return this.loft([ring(a, r), ring(b, r2 == null ? r : r2)]); }
    /** Drum lying across x (wheels): centre, radius, width. */
    drum(x, y, z, r, w, n) { n = n || 12; const ring = (X, q) => Array.from({ length: n }, (_, k) => { const t = (k / n) * TAU; return [X, y + Math.cos(t) * q, z + Math.sin(t) * q]; }); return this.loft([ring(x - w / 2, r * 0.9), ring(x - w / 2 + w * 0.12, r), ring(x + w / 2 - w * 0.12, r), ring(x + w / 2, r * 0.9)]); }
    ball(x, y, z, rx, ry, rz, n, m) { n = n || 8; m = m || 5; ry = ry == null ? rx : ry; rz = rz == null ? rx : rz; const g = []; for (let j = 0; j <= m; j++) { const e = -Math.PI / 2 + (j / m) * Math.PI, c = Math.max(0.02, Math.cos(e)); g.push([x, y + Math.sin(e) * ry, z, rx * c, rz * c]); } return this.limb(g, n); }
    /** crease: cosine above which neighbouring faces are smoothed together. */
    build(crease, inst) {
      const cr = crease == null ? 0.72 : crease, F = this.f, at = new Map(), key = (p) => Math.round(p[0] * 2e3) + "," + Math.round(p[1] * 2e3) + "," + Math.round(p[2] * 2e3); const NN = [];
      F.forEach((f, i) => { const v = f.v, a = v[0], b = v[1], c = v[2], d = v[3] || c; let u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], w = v[3] ? [d[0] - b[0], d[1] - b[1], d[2] - b[2]] : [c[0] - b[0], c[1] - b[1], c[2] - b[2]]; if (!v[3]) u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
        const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1e-9; NN.push([n[0] / l, n[1] / l, n[2] / l, l]); for (const p of v) { const k = key(p); let q = at.get(k); if (!q) at.set(k, (q = [])); q.push(i); } });
      const P = [], N = [], C = [], A = [], ix = [], seen = new Map();
      F.forEach((f, i) => { const n = NN[i]; if (n[3] < 1e-8) return; const id = f.v.map((p) => { let x = 0, y = 0, z = 0; const k = key(p); for (const j of at.get(k)) { const m = NN[j]; if (m[0] * n[0] + m[1] * n[1] + m[2] * n[2] >= cr) { x += m[0] * m[3]; y += m[1] * m[3]; z += m[2] * m[3]; } } const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
          const h = k + "|" + Math.round(x * 50) + "," + Math.round(y * 50) + "," + Math.round(z * 50) + "|" + f.a + "|" + f.c; let e = seen.get(h); if (e == null) { e = P.length / 3; seen.set(h, e); P.push(p[0], p[1], p[2]); N.push(x, y, z); C.push(f.c[0], f.c[1], f.c[2]); A.push(...f.a); } return e; });
        ix.push(id[0], id[1], id[2]); if (id.length === 4) ix.push(id[0], id[2], id[3]); });
      const g = inst ? new THREE.InstancedBufferGeometry() : new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("aB", new THREE.Float32BufferAttribute(A, 4)); g.setIndex(ix); g.computeBoundingSphere(); return g;
    }
  }
  LK.Shape = Shape;

  /* ======================= the texture set (one texture array, made in code) ======================= */
  const LAY = [["plain", 2, 2], ["concrete", 6, 6], ["stain", 9, 9], ["brick", 1.6, 1.6], ["ashlar", 3.2, 2.4], ["rubble", 3, 3], ["timber", 2.4, 2.4], ["logs", 2.4, 2.4], ["sheet", 2, 2], ["plate", 4, 4], ["tiles", 2.4, 2.4], ["slate", 2.4, 2.4], ["plaster", 4, 4], ["asphalt", 6, 6], ["paving", 3, 3], ["fabric", 2, 2], ["window", 1.5, 1.5], ["curtain", 3, 3.6], ["louvre", 1.5, 1.5], ["gravel", 4, 4], ["bark", 2, 4], ["rock", 12, 12], ["net", 1.2, 1.2], ["rust", 3, 3]];
  const L = (LK.L = {}), REP = (LK.REP = []); LAY.forEach((l, i) => { L[l[0]] = i; REP.push([l[1], l[2]]); });
  const h2 = (a, b) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); }, sm = K.sstep;
  function noise(N, pu, pv, oct, seed) { const o = new Float32Array(N * N); let amp = 1, tot = 0; for (let k = 0; k < oct && pu <= N && pv <= N; k++) { const r = K.rng(seed + k * 101), g = Float32Array.from({ length: pu * pv }, r); for (let y = 0; y < N; y++) { const fy = (y / N) * pv, y0 = Math.floor(fy), ty = fy - y0, wy = ty * ty * (3 - 2 * ty), a = (y0 % pv) * pu, b = ((y0 + 1) % pv) * pu; for (let x = 0; x < N; x++) { const fx = (x / N) * pu, x0 = Math.floor(fx), tx = fx - x0, wx = tx * tx * (3 - 2 * tx), i = x0 % pu, j = (x0 + 1) % pu, p = g[a + i] + (g[a + j] - g[a + i]) * wx, q = g[b + i] + (g[b + j] - g[b + i]) * wx; o[y * N + x] += (p + (q - p) * wy) * amp; } } tot += amp; amp *= 0.55; pu *= 2; pv *= 2; } for (let i = 0; i < o.length; i++) o[i] /= tot; return o; }
  function cellMap(N, c, seed) { const r = K.rng(seed), X = [], Y = [], D = []; for (let i = 0; i < c * c; i++) { X.push(0.15 + r() * 0.7); Y.push(0.15 + r() * 0.7); D.push(r()); } const E = new Float32Array(N * N), I = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const fx = (x / N) * c, fy = (y / N) * c, cx = Math.floor(fx), cy = Math.floor(fy); let d1 = 9, d2 = 9, b = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const k = ((cy + j + c) % c) * c + ((cx + i + c) % c), d = Math.hypot(cx + i + X[k] - fx, cy + j + Y[k] - fy); if (d < d1) { d2 = d1; d1 = d; b = k; } else if (d < d2) d2 = d; } E[y * N + x] = d2 - d1; I[y * N + x] = D[b]; } return { E, I }; }
  let texP = null;
  LK.textures = () => texP || (texP = makeTextures());
  async function makeTextures() {
    const N = LK.q() ? 256 : 128, n = LAY.length, A = new Uint8Array(N * N * 4 * n), B = new Uint8Array(N * N * 4 * n), H = new Float32Array(N * N), o = [0, 0, 0, 0, 0, 1, 0];
    const a = noise(N, 3, 3, 6, 11); await K.breathe(); const b = noise(N, 12, 12, 4, 23), c = noise(N, 64, 64, 2, 37); await K.breathe(); const gu = noise(N, 3, 64, 2, 43), gv = noise(N, 64, 3, 2, 41); await K.breathe(); const W1 = cellMap(N, 6, 71); await K.breathe(); const W2 = cellMap(N, 26, 73); await K.breathe();
    // r g b, roughness, height, occlusion, glow behind glass
    const S = (r, g, l, ro, h, ao, em) => { o[0] = r; o[1] = g; o[2] = l; o[3] = ro; o[4] = h; o[5] = ao == null ? 1 : ao; o[6] = em || 0; }, edge = (t) => Math.min(t, 1 - t);
    const rows = (u, v, nx, ny, sh) => { const y = v * ny, ky = Math.floor(y), x = u * nx + (ky % 2) * sh, kx = Math.floor(x); return [x - kx, y - ky, ((kx % nx) + nx) % nx, ky]; };
    const F = {
      plain(u, v, i) { const s = 0.95 + (a[i] - 0.5) * 0.08 + (c[i] - 0.5) * 0.05; S(s, s, s, 0.55, c[i] * 0.1); },
      concrete(u, v, i) { const [x, y] = rows(u, v, 2, 2, 0), j = sm(0.012, 0.004, Math.min(edge(x), edge(y))), ho = sm(0.022, 0.014, Math.hypot(Math.abs(x - 0.5) - 0.3, Math.abs(y - 0.5) - 0.3)), s = 0.8 + (a[i] - 0.5) * 0.26 + (b[i] - 0.5) * 0.1 + (c[i] - 0.5) * 0.06 - j * 0.24 - ho * 0.3; S(s, s * 0.985, s * 0.955, 0.88, 1 - j - ho * 0.8 + c[i] * 0.12, 1 - j * 0.4 - ho * 0.4); },
      stain(u, v, i) { const r = sm(0.48, 0.8, gv[i]) * sm(0.35, 0.7, a[i]), [x, y] = rows(u, v, 1, 4, 0), j = sm(0.012, 0.0, edge(y)), s = 0.8 + (a[i] - 0.5) * 0.3 + (b[i] - 0.5) * 0.1 + (c[i] - 0.5) * 0.06 - r * 0.24 - j * 0.14; S(s, s * (0.985 + r * 0.01), s * (0.95 - r * 0.03), 0.92, 1 - j + c[i] * 0.14, 1 - j * 0.3); },
      brick(u, v, i) { const [x, y, kx, ky] = rows(u, v, 7, 20, 0.5), e = Math.min(edge(x) * 3, edge(y)), m = sm(0.12, 0.05, e), id = h2(kx, ky), s = 0.74 + id * 0.3 + (c[i] - 0.5) * 0.2; if (m > 0.5) { const q = 0.72 + (c[i] - 0.5) * 0.2; S(q, q * 0.97, q * 0.92, 0.95, 0, 0.75); } else S(s, s * (0.9 + id * 0.08), s * (0.86 + id * 0.08), 0.9, 1 + c[i] * 0.3, 1); },
      ashlar(u, v, i) { const [x, y, kx, ky] = rows(u, v, 4, 5, 0.5), e = Math.min(edge(x) * 1.4, edge(y)), j = sm(0.07, 0.02, e + (c[i] - 0.5) * 0.04), s = (0.74 + h2(kx, ky + 31) * 0.22) * (0.84 + b[i] * 0.3) * (1 - j * 0.45); S(s, s * 0.98, s * 0.94, 0.93, 1 - j + c[i] * 0.3, 1 - j * 0.6); },
      rubble(u, v, i) { const e = W1.E[i], j = sm(0.12, 0.03, e), s = (0.62 + W1.I[i] * 0.34) * (0.82 + b[i] * 0.36) * (1 - j * 0.55); S(s, s * 0.98, s * 0.93, 0.95, Math.min(1, e * 3) * 1.4 + c[i] * 0.3, 1 - j * 0.65); },
      timber(u, v, i) { const [x, y, kx, ky] = rows(u, v, 1, 12, 0), g = gu[i], j = sm(0.09, 0.02, edge(y)), s = (0.72 + h2(ky, 9) * 0.22) * (0.76 + g * 0.42) * (1 - j * 0.6); S(s, s * 0.98, s * 0.95, 0.86, (1 - j) + g * 0.3, 1 - j * 0.6); },
      logs(u, v, i) { const [x, y, kx, ky] = rows(u, v, 1, 8, 0), r = Math.sqrt(Math.max(0, 1 - Math.pow((y - 0.5) * 2, 2))), g = gu[i], s = (0.66 + h2(ky, 4) * 0.2) * (0.72 + g * 0.45) * (0.5 + 0.5 * r); S(s, s * 0.97, s * 0.92, 0.88, r * 2.6 + g * 0.3, 0.45 + 0.55 * r); },
      sheet(u, v, i) { const w = Math.sin(u * TAU * 14), s = 0.9 + w * 0.05 + (a[i] - 0.5) * 0.14 - sm(0.62, 0.8, gv[i]) * 0.1; S(s, s, s, 0.42, w * 0.6, 0.9 + w * 0.1); },
      plate(u, v, i) { const [x, y] = rows(u, v, 2, 3, 0), e = Math.min(edge(x) * 1.5, edge(y)), j = sm(0.015, 0.005, e), rv = sm(0.3, 0.18, Math.hypot(((u * 40) % 1) - 0.5, ((v * 40) % 1) - 0.5)) * (e < 0.06 && e > 0.025 ? 1 : 0), s = 0.86 + (a[i] - 0.5) * 0.18 - j * 0.35 + rv * 0.08 - sm(0.66, 0.85, gv[i]) * 0.08; S(s, s, s, 0.4, 1 - j + rv * 0.9, 1 - j * 0.5); },
      tiles(u, v, i) { const [x, y, kx, ky] = rows(u, v, 9, 9, 0), r = Math.sqrt(Math.max(0, 1 - Math.pow((x - 0.5) * 2, 2))), l = sm(0, 0.12, y), s = (0.7 + h2(kx, ky) * 0.32) * (0.55 + 0.45 * l) * (0.66 + 0.34 * r) * (0.88 + c[i] * 0.24); S(s, s * 0.98, s * 0.95, 0.7, r * 1.6 + (1 - y) * 0.5, (0.6 + 0.4 * r) * (0.7 + 0.3 * l)); },
      slate(u, v, i) { const [x, y, kx, ky] = rows(u, v, 8, 12, 0.5), l = sm(0, 0.14, y), j = sm(0.05, 0.01, edge(x)), s = (0.68 + h2(kx, ky) * 0.3) * (0.6 + 0.4 * l) * (1 - j * 0.4) * (0.86 + b[i] * 0.28); S(s, s, s * 1.01, 0.62, (1 - y) * 1.0 + h2(kx + 5, ky) * 0.25 - j, 0.66 + 0.34 * l); },
      plaster(u, v, i) { const s = 0.94 + (a[i] - 0.5) * 0.14 + (c[i] - 0.5) * 0.06 - sm(0.55, 0.8, gv[i]) * 0.06; S(s, s * 0.992, s * 0.975, 0.92, a[i] * 0.4 + c[i] * 0.3); },
      asphalt(u, v, i) { const p = W2.I[i] * sm(0.05, 0.3, W2.E[i]), s = 0.5 + (a[i] - 0.5) * 0.16 + (c[i] - 0.5) * 0.24 + p * 0.1; S(s, s, s * 1.01, 0.93, c[i] * 0.5 + p * 0.4, 0.9); },
      paving(u, v, i) { const [x, y, kx, ky] = rows(u, v, 4, 6, 0.5), e = Math.min(edge(x) * 1.5, edge(y)), j = sm(0.05, 0.015, e), s = (0.8 + h2(kx, ky + 7) * 0.14) * (0.9 + (b[i] - 0.5) * 0.24) * (1 - j * 0.24); S(s, s * 0.985, s * 0.95, 0.9, (1 - j) * 0.6 + c[i] * 0.12, 1 - j * 0.3); },
      fabric(u, v, i) { const w = Math.sin(u * TAU * 60) * Math.sin(v * TAU * 60), f = Math.sin(u * TAU * 2 + a[i] * 3) * 0.5 + 0.5, s = 0.9 + w * 0.05 - (1 - f) * 0.1; S(s, s, s, 0.96, f * 1.2 + w * 0.1, 0.86 + 0.14 * f); },
      window(u, v, i) { const e = Math.min(edge(u), edge(v)), fr = e < 0.07 || Math.abs(u - 0.5) < 0.028 || Math.abs(v - 0.62) < 0.022; if (fr) S(0.9, 0.89, 0.86, 0.5, 1.2, 0.95); else { const q = 0.1 + v * 0.06 + sm(0.3, 0.7, a[i]) * 0.03, cu = u < 0.2 || u > 0.8 ? 0.2 : 0; S(q + cu, q * 1.12 + cu, q * 1.3 + cu * 0.9, 0.12, 0, 0.9, 0.9 - cu); } },
      curtain(u, v, i) { const [x, y, kx, ky] = rows(u, v, 2, 1, 0), fr = edge(x) < 0.035 || y < 0.05 || y > 0.97, sp = y < 0.2; if (fr) S(0.55, 0.57, 0.6, 0.4, 1.2, 0.95); else if (sp) S(0.24, 0.28, 0.32, 0.3, 0.3, 0.9); else { const q = 0.13 + y * 0.07 + h2(kx, 3) * 0.03; S(q, q * 1.18, q * 1.38, 0.1, 0, 1, 0.8); } },
      louvre(u, v, i) { const t = (v * 14) % 1, fr = edge(u) < 0.04 || edge(v) < 0.04, s = fr ? 0.8 : 0.42 + t * 0.44; S(s, s, s, 0.5, fr ? 1.3 : t, fr ? 1 : 0.5 + t * 0.5); },
      gravel(u, v, i) { const e = W2.E[i], s = (0.62 + W2.I[i] * 0.34) * (0.7 + 0.3 * sm(0.03, 0.2, e)) * (0.9 + (a[i] - 0.5) * 0.3); S(s, s * 0.97, s * 0.92, 0.96, sm(0, 0.4, e) * 1.2, 0.6 + 0.4 * sm(0, 0.2, e)); },
      bark(u, v, i) { const r = Math.abs(gv[i] * 2 - 1), s = 0.44 + r * 0.5 + (b[i] - 0.5) * 0.2; S(s, s * 0.93, s * 0.84, 0.96, r * 2 + b[i] * 0.5, 0.55 + r * 0.45); },
      rock(u, v, i) { const q = 1 - Math.abs(a[i] * 2 - 1), cr = Math.pow(q, 18), f = sm(0.3, 0.7, b[i]), s = 0.62 + (a[i] - 0.5) * 0.4 + (b[i] - 0.5) * 0.28 + (c[i] - 0.5) * 0.12 - cr * 0.2; S(s, s * 0.96, s * 0.9, 0.95, a[i] * 3 + f + c[i] * 0.3 - cr, 1 - cr * 0.4); },
      net(u, v, i) { const x = Math.abs((((u + v) * 8) % 1) - 0.5), y = Math.abs(((((u - v) * 8) % 1) + 1) % 1 - 0.5), g = Math.max(sm(0.36, 0.46, x), sm(0.36, 0.46, y)), s = 0.3 + g * 0.6; S(s, s, s * 0.95, 0.95, g, 0.4 + g * 0.6); },
      rust(u, v, i) { const r = sm(0.42, 0.7, a[i] * 0.7 + gv[i] * 0.3), s = 0.8 + (b[i] - 0.5) * 0.24; S(s * (1 - r * 0.25), s * (1 - r * 0.52), s * (1 - r * 0.7), 0.55 + r * 0.4, r * 0.8 + c[i] * 0.2, 1); },
    };
    const STR = { concrete: 1.6, stain: 1.6, brick: 2, plate: 1.4, sheet: 2, rock: 4, rubble: 3, logs: 2.4, tiles: 2.4, fabric: 1.4 };
    for (let l = 0; l < n; l++) { const f = F[LAY[l][0]], off = l * N * N * 4; let av = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, j = off + i * 4; f((x + 0.5) / N, (y + 0.5) / N, i); A[j] = K.clamp(o[0], 0, 1) * 255; A[j + 1] = K.clamp(o[1], 0, 1) * 255; A[j + 2] = K.clamp(o[2], 0, 1) * 255; A[j + 3] = K.clamp(o[3], 0.04, 1) * 255; H[i] = o[4]; B[j + 2] = K.clamp(o[5], 0, 1) * 255; B[j + 3] = K.clamp(o[6], 0, 1) * 255; av += B[j + 2]; }
      const s = (STR[LAY[l][0]] || 1.8) * (N / 256); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const dx = (H[y * N + (x + N - 1) % N] - H[y * N + (x + 1) % N]) * s, dy = (H[((y + N - 1) % N) * N + x] - H[((y + 1) % N) * N + x]) * s, q = 1 / Math.sqrt(dx * dx + dy * dy + 1), j = off + (y * N + x) * 4; B[j] = (dx * q * 0.5 + 0.5) * 255; B[j + 1] = (dy * q * 0.5 + 0.5) * 255; }
      U.vAvg.value[l].set(av / N / N / 255, 0); await K.breathe(); }
    const Arr = THREE.DataArrayTexture || THREE.DataTexture2DArray, mk = (d) => { const t = new Arr(d, N, N, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = Math.min(RJ.aniso ? RJ.aniso() : 4, LK.q() > 1 ? 8 : 4); t.unpackAlignment = 4; t.needsUpdate = true; return t; };
    U.vAlb.value = mk(A); U.vNrm.value = mk(B); U.vTexN.value = N;
  }

  /* ======================= materials ======================= */
  const VC = "vColor.xyz = color.xyz;\n#ifdef USE_COLOR_ALPHA\n vColor.w = 1.0;\n#endif\n#ifdef USE_INSTANCING_COLOR\n vColor.xyz *= mix(vec3(1.0), instanceColor.xyz, step(0.5, aM.w));\n#endif\n";
  const VB = "vM = aM; vTuv = uv; vSeed = 0.0;\n#ifdef USE_INSTANCING\n vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.0137, 0.0291)));\n#endif\n";
  // window id: 0 none · 1-250 one lamp each after dark · 251 ground and 252 walls that go properly dark at night (js/homes.js) · 254 always bright (lamps, screens) · 255 lit after dark
  const EM = "if (vM.y > 0.001) { float id = vM.y * 255.0; if (id > 250.5 && id < 252.5) diffuseColor.rgb *= 1.0 - vNight * (id < 251.5 ? 0.66 : 0.5); else if (id > 252.5) totalEmissiveRadiance += diffuseColor.rgb * (id > 254.5 ? vNight * 2.4 : id > 253.5 ? 0.9 + vNight * 1.6 : vNight * 0.55); else { float on = step(vHash(vec2(id * 0.137, vSeed * 91.7 + floor(vTuv.x) * 0.31 + floor(vTuv.y) * 0.77)), 0.58); totalEmissiveRadiance += mix(vec3(1.0, 0.62, 0.3), vec3(1.0, 0.86, 0.62), vHash(vec2(vSeed, id))) * tN.a * on * vNight * 0.95; } }\n";
  let mNear = null, mFar = null;
  /** The material of everything made with LK.Builder. far: lit per corner, for the middle and far levels. */
  LK.material = function (far) {
    const VH = "attribute vec4 aM; varying vec4 vM; varying vec2 vTuv; varying float vSeed;\n", FH = "varying vec4 vM; varying vec2 vTuv; varying float vSeed; vec4 tN;\n";
    if (far) return mFar || (mFar = LK.patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0, shininess: 1, name: "lifeFar" }), { key: "far", lite: 2, vsColor: VC, vsBody: VB, vsHead: VH + "varying vec3 vLs; varying vec3 vLa;\n" + K.LIGHT_VS,
      vsEnd: "{ vec3 nV = normalize(transformedNormal + vec3(0.0, 1e-5, 0.0)), nW = normalize((vec4(nV, 0.0) * viewMatrix).xyz); vLs = vSunAt(nV) * mix(1.0, aM.z, 0.4); vLa = (vSkyAt(nV) + vEnv * (0.62 + 0.38 * nW.y)) * 1.45 + vGlow(vWp, nW); vLa *= aM.z * vAvg[int(aM.x * 255.0 + 0.5)].x; }\n",
      fsHead: FH + "varying vec3 vLs; varying vec3 vLa;\n", fsMap: "float vLay = floor(vM.x * 255.0 + 0.5); diffuseColor.rgb *= texture(vAlb, vec3(vTuv, vLay)).rgb;\n", fsNormal: "", fsEmis: "tN = vec4(0.5); if (vM.y > 0.001 && vM.y < 0.982) tN = texture(vNrm, vec3(vTuv, vLay));\n" + EM, fsLight: "reflectedLight.directDiffuse = diffuseColor.rgb * vLs * vHzA.w; reflectedLight.indirectDiffuse = diffuseColor.rgb * vLa;\n" }));
    if (!LK.q()) return mNear || (mNear = LK.patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x1c1b19, shininess: 10, name: "lifeBuild" }), { key: "nearLow", lite: 1, vsHead: VH, vsColor: VC, // Low: no relief, no reflections
      vsBody: VB + "if (aM.w > 0.2 && aM.w < 0.4) { float ph = vTime * 3.1 + position.x * 0.9 + position.z * 0.7 + vSeed * 40.0; transformed += normal * (sin(ph) * 0.12 + sin(ph * 2.3) * 0.05) * uv.y; }",
      fsHead: FH, fsMap: "float vLay = floor(vM.x * 255.0 + 0.5); diffuseColor.rgb *= texture(vAlb, vec3(vTuv, vLay)).rgb;\n", fsNormal: "", fsEmis: "tN = vec4(0.5); if (vM.y > 0.001 && vM.y < 0.982) tN = texture(vNrm, vec3(vTuv, vLay));\n" + EM, fsAO: "reflectedLight.indirectDiffuse *= vM.z;\n" }));
    return mNear || (mNear = LK.patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x3a3936, shininess: 16, name: "lifeBuild" }), { key: "near", sky: true, lite: 1, vsHead: VH, vsColor: VC,
      // tint 0.3: cloth that moves in the wind (flags, awnings, sails), looser towards v = 1
      vsBody: VB + "if (aM.w > 0.2 && aM.w < 0.4) { float ph = vTime * 3.1 + position.x * 0.9 + position.z * 0.7 + vSeed * 40.0; transformed += normal * (sin(ph) * 0.12 + sin(ph * 2.3) * 0.05) * uv.y; }",
      fsHead: FH, fsMap: "float vLay = floor(vM.x * 255.0 + 0.5); vec4 tA = texture(vAlb, vec3(vTuv, vLay)); tN = texture(vNrm, vec3(vTuv, vLay)); diffuseColor.rgb *= tA.rgb;\n", fsNormal: "normal = vBump(normal, -vViewPosition, vTuv, tN.rg * 2.0 - 1.0);\n", fsEmis: EM,
      fsShade: "{ vec3 vd = normalize(vViewPosition); float gl = 1.0 - tA.a, fr = pow(1.0 - max(dot(normal, vd), 0.0), 4.0); vec3 rw = inverseTransformDirection(reflect(-vd, normal), viewMatrix); vec3 rf = mix(vEnv * 0.5, vSky, smoothstep(-0.25, 0.5, rw.y)); reflectedLight.indirectSpecular += rf * (gl * gl) * (gl > 0.7 ? 0.22 + 0.7 * fr : 0.05 + 0.3 * fr);\n#if NUM_DIR_LIGHTS > 0\nvec3 hV = normalize(directionalLights[0].direction + vd); float hs = max(dot(normal, hV), 0.0); hs *= hs; hs *= hs; hs *= hs; hs *= hs; if (gl > 0.7) { hs *= hs; hs *= hs; hs *= 5.0; } reflectedLight.directSpecular = vSunL * (hs * 0.9 * gl * cS);\n#endif\n}\nreflectedLight.directDiffuse *= mix(1.0, vM.z, 0.4);\n",
      fsAO: "reflectedLight.indirectDiffuse *= vM.z * tN.b;\n" }));
  };
  /** LK.Builder: the village's modelling tools (box, beam, lathe, lump, quad, push/pop …) set up for this texture set. More tools in lifekit-parts.js. */
  class Builder extends K.Builder {
    quad(a, b, c, d, o) { super.quad(a, b, c, d, o.rep ? o : Object.assign({}, o, { rep: REP[o.l || 0] })); }
    tri(a, b, c, o) { super.tri(a, b, c, o.rep ? o : Object.assign({}, o, { rep: REP[o.l || 0] })); }
    lathe(x, z, r, s, o) { super.lathe(x, z, r, s, o.rep ? o : Object.assign({}, o, { rep: REP[o.l || 0] })); }
    lump(x, y, z, a, b, c, o) { super.lump(x, y, z, a, b, c, o.rep ? o : Object.assign({}, o, { rep: REP[o.l || 0] })); }
    beam(a, b, w, h, o) { super.beam(a, b, w, h, o.l == null ? Object.assign({ l: L.plate }, o) : o); }
  }
  LK.Builder = Builder;
  /** Build something once per level of detail: fn(builder) draws it; returns [near, middle, far] geometries. */
  LK.levels = (fn, n) => Array.from({ length: n || 3 }, (_, l) => { const b = new Builder(l); fn(b, l); return b.p.length ? K.geometry(b, 1) : null; });
  /** After a location is built: join its fixed buildings and cut them into squares of site.cells metres. Fine detail shows only
   *  round you, hidden squares cost nothing, and from far away the whole place is one mesh. */
  async function join(S) {
    const src = S.lods.filter((e) => e.join); if (!S.cells || src.length < 2) return; const mix = !LK.q(), cs = mix ? S.cellsLow || Math.min(150, S.cells) : S.cells, LV = mix ? [0, 1, 2] : [0, 1], // Low also shows single squares in the far version
      C = new Map(), cross = [], far = [], g = new THREE.Group(); let cnt = 0;
    for (const e of src) { const c = Math.cos(e.g.rotation.y), n = Math.sin(e.g.rotation.y), o = e.g.position;
      for (let l = 0; l < 3; l++) { const q = e.M[l].geometry, P = q.attributes.position.array, N = q.attributes.normal.array, I = q.index.array;
        for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2]; P[i] = x * c + z * n + o.x; P[i + 1] += o.y; P[i + 2] = z * c - x * n + o.z; } if (n) for (let i = 0; i < N.length; i += 4) { const x = N[i], z = N[i + 2]; N[i] = Math.round(x * c + z * n); N[i + 2] = Math.round(z * c - x * n); }
        if (l === 2) { far.push([q, I]); if (!mix) continue; } const own = new Map(), add = (k, i) => { let t = own.get(k); if (!t) own.set(k, (t = [])); t.push(I[i], I[i + 1], I[i + 2]); };
        for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, X = P[a] + P[b] + P[d], Z = P[a + 2] + P[b + 2] + P[d + 2], F = (v) => Math.floor(v / cs), u0 = Math.min(P[a], P[b], P[d]), u1 = Math.max(P[a], P[b], P[d]), w0 = Math.min(P[a + 2], P[b + 2], P[d + 2]), w1 = Math.max(P[a + 2], P[b + 2], P[d + 2]);
          // big triangles that differ between near and middle belong to every square they reach, or neighbours at another level would leave holes
          if ((u1 - u0 > 3 || w1 - w0 > 3) && (F(u0) !== F(u1) || F(w0) !== F(w1))) { const h = Math.round(X * 8) * 73856093 ^ Math.round((P[a + 1] + P[b + 1] + P[d + 1]) * 8) * 19349663 ^ Math.round(Z * 8) * 83492791; (cross[l] || (cross[l] = [])).push([h, q, i, F(X / 3) * 4096 + F(Z / 3), F(u0), F(u1), F(w0), F(w1)]); continue; }
          add(F(X / 3) * 4096 + F(Z / 3), i); }
        for (const [k, t] of own) { if (!C.has(k)) C.set(k, LV.map(() => [])); C.get(k)[l].push([q, t]); } if ((cnt += I.length) > 3e5) { cnt = 0; await K.breathe(true); } } }
    const same = LV.map((l) => new Set((cross[l] || []).map((c) => c[0])));
    for (const l of LV) for (const [h, q, i, k0, x0, x1, z0, z1] of cross[l] || []) { const I = q.index.array, put = (k) => { if (!C.has(k)) C.set(k, LV.map(() => [])); const L = C.get(k)[l]; let t = L.find((c) => c[0] === q); if (!t) L.push((t = [q, []])); t[1].push(I[i], I[i + 1], I[i + 2]); }; if (same.every((m) => m.has(h))) put(k0); else for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) put(x * 4096 + z); }
    const make = (list, l) => { if (!list.length) return null; const A = { position: [3, Float32Array], normal: [4, Int8Array, true], uv: [2, Float32Array], aM: [4, Uint8Array, true], color: [4, Uint8Array, true] }, maps = []; let nv = 0, ni = 0;
      for (const [q, I] of list) { const m = new Int32Array(q.attributes.position.count).fill(-1), from = []; for (const v of I) if (m[v] < 0) { m[v] = nv + from.length; from.push(v); } maps.push([m, from, nv]); nv += from.length; ni += I.length; }
      const G = new THREE.BufferGeometry(), ix = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); for (const k in A) { const [z, T, nm] = A[k], a = new T(nv * z); list.forEach(([q], w) => { const s = q.attributes[k].array, [, from, at] = maps[w]; for (let i = 0; i < from.length; i++) for (let j = 0; j < z; j++) a[(at + i) * z + j] = s[from[i] * z + j]; }); G.setAttribute(k, new THREE.BufferAttribute(a, z, !!nm)); }
      let at = 0; list.forEach(([, I], w) => { const m = maps[w][0]; for (const v of I) ix[at++] = m[v]; }); G.setIndex(new THREE.BufferAttribute(ix, 1)); G.computeBoundingSphere(); const m = new THREE.Mesh(G, LK.material(l > 0)); m.castShadow = m.receiveShadow = l === 0; m.visible = false; g.add(m); cnt += ni; return m; };
    const e = { g, C: [], M: [null, null, make(far, 2)], w: cs / 2, D: [[12, 105, 200, 220][LK.q()], LK.q() ? 1200 : 900, 1e5], x: 0, y: 0, z: 0, r: 0, cur: -2 };
    for (const [k, q] of C) { const M = q.map(make), kx = Math.round(k / 4096), kz = k - kx * 4096; let y0 = 1e9, y1 = -1e9; for (const m of M) if (m) { m.geometry.computeBoundingBox(); y0 = Math.min(y0, m.geometry.boundingBox.min.y); y1 = Math.max(y1, m.geometry.boundingBox.max.y); } e.C.push({ M, x: (kx + 0.5) * cs, y: (y0 + y1) / 2, z: (kz + 0.5) * cs, h: (y1 - y0) / 2, d: 0, cur: -2 }); if (cnt > 3e5) { cnt = 0; await K.breathe(true); } }
    for (const q of src) { S.group.remove(q.g); q.M.forEach((m) => m.geometry.dispose()); } S.lods = S.lods.filter((q) => !q.join); S.lods.push(e); S.group.add(g);
  }
  const share = (l) => { for (const g of l) if (g) g.userData.shared = true; return l; };
  /** A mesh that swaps level by distance: dist = [near→middle, middle→far, far→gone]. Added to the group, handled by the location. */
  LK.lod = function (site, fn, o) {
    o = o || {}; const g = new THREE.Group(), G = o.own ? fn : Array.isArray(fn) ? share(fn) : LK.levels(fn, o.levels), D = o.dist || [350, 1600, 9000]; g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.y = o.ry || 0;
    const M = G.map((q, l) => { if (!q) return null; const m = new THREE.Mesh(q, LK.material(l > 0)); m.castShadow = l === 0 && o.shadow !== false; m.receiveShadow = l === 0; m.visible = false; g.add(m); return m; });
    g.updateMatrix(); g.matrixAutoUpdate = false; site.group.add(g); const e = { g, M, D, x: g.position.x + (o.cx || 0), y: g.position.y + (o.cy || 0), z: g.position.z + (o.cz || 0), r: o.r || (G[0] || G[1]).boundingSphere.radius, cur: -2, join: M.length === 3 && M[0] && M[1] && M[2] && o.shadow !== false && D[1] > 900 }; site.lods.push(e); return e;
  };
  /** The same for big things: one level at a time with the game going on in between (await it). */
  LK.lodBig = async function (site, fn, o) {
    const G = []; for (let l = 0; l < ((o && o.levels) || 3); l++) { await K.breathe(true); const b = new Builder(l), r = fn(b, l); /* a generator rests at every yield */ if (r && r.next) while (!r.next().done) await K.breathe(); await K.breathe(true); G.push(b.p.length ? K.geometry(b, 1) : null); } await K.breathe(true); return LK.lod(site, G, Object.assign({}, o, { own: true }));
  };
  /** Many copies of a built thing: list of { x, y, z, ry, s, c } in the location's own metres; sorted into cells so far or hidden parts are skipped. */
  LK.scatter = function (site, fn, list, o) {
    o = o || {}; const G = Array.isArray(fn) ? share(fn) /* models shared between locations */ : fn.isBufferGeometry ? share([fn]) : LK.levels(fn, o.levels), D = o.dist || [160, 700, 3000], cs = o.cell || 240, C = new Map(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color();
    for (const i of list) { const k = Math.floor(i.x / cs) + "," + Math.floor(i.z / cs); if (!C.has(k)) C.set(k, []); C.get(k).push(i); }
    for (const L_ of C.values()) { let x = 0, y = 0, z = 0; for (const i of L_) { x += i.x / L_.length; y += (i.y || 0) / L_.length; z += i.z / L_.length; } let r = 0; for (const i of L_) r = Math.max(r, Math.hypot(i.x - x, i.z - z)); const g = new THREE.Group(); g.position.set(x, y, z);
      const M = G.map((q0, l) => { if (!q0) return null; const im = new THREE.InstancedMesh(q0, o.material || LK.material(l > 0), L_.length); L_.forEach((i, n) => { m4.compose(p.set(i.x - x, (i.y || 0) - y, i.z - z), q.setFromEuler(e.set(i.rx || 0, i.ry || 0, i.rz || 0, "YXZ")), s.set((i.s || 1) * (i.sx || 1), (i.s || 1) * (i.sy || 1), (i.s || 1) * (i.sz || 1))); im.setMatrixAt(n, m4); im.setColorAt(n, col.setRGB(...((o.tint && i.c) || [1, 1, 1]))); /* always a colour: r128 crashes when one material is shared by copies with and without */ }); im.frustumCulled = false; im.castShadow = l === 0 && !!o.shadow; im.receiveShadow = l === 0; im.visible = false; g.add(im); return im; });
      g.updateMatrix(); g.matrixAutoUpdate = false; site.group.add(g); site.lods.push({ g, M, D, x, y, z, r: r + (G[0] || G[1]).boundingSphere.radius * 1.2, cur: -2 }); }
  };

  /* ======================= locations: built when you come near, asleep when you leave =======================
   * LK.site({ id, x, y, z, rot, r, load, build: async (S) => {}, update(S, dt, cam, d), show(S, on) })
   * S.group carries everything (its origin is x, y, z turned by rot); S.world(x, y, z) and S.local(X, Z) convert. */
  LK.site = function (d) {
    const S = Object.assign({ r: 1200, load: 7000, y: 0, rot: 0, state: 0, lods: [], people: [], movers: [], sounds: [], ticks: [], on: false }, d), c = Math.cos(S.rot), s = Math.sin(S.rot);
    if (S.mx == null) { S.mx = S.x; S.mz = S.z; } // where the distance is measured from (parts of one big place share an origin: js/canyon-*.js)
    S.group = new THREE.Group(); S.group.name = "life:" + S.id; S.group.position.set(S.x, S.y, S.z); S.group.rotation.y = S.rot; S.group.visible = false; S.group.updateMatrixWorld(true);
    S.world = (x, y, z, o) => { const X = S.x + x * c + z * s, Z = S.z - x * s + z * c; return o ? o.set(X, y + S.y, Z) : [X, y + S.y, Z]; };
    S.local = (X, Z) => { const dx = X - S.x, dz = Z - S.z; return [dx * c - dz * s, dx * s + dz * c]; };
    /** Height of the bare ground at a local point, in local metres. */
    S.ground = (x, z) => { const p = S.world(x, 0, z); return RJ.world.gen.height(p[0], p[2]) - S.y; };
    /** Something solid to fly into: a box from the ground to y (local metres), turned by ry. y0: free below it (bridges, roofs). */
    S.solids = []; S.sr = S.r; S.solid = (x, z, w, d, y, ry, y0) => { S.sr = Math.max(S.sr, Math.hypot(x, z) + (w + d) / 2); S.solids.push({ x, z, w: w / 2, d: d / 2, y, y0, c: Math.cos(ry || 0), s: Math.sin(ry || 0) }); };
    LK.sites.push(S); return S;
  };
  /** Compile, upload and draw once out of sight, so nothing stutters when it appears. */
  async function warm(o) {
    const r = RJ.view && RJ.view.renderer || RJ.renderer, off = []; o.traverse((m) => { if (!m.visible) { off.push(m); m.visible = true; } }); // (for the buffer the world is drawn into: a shader built for the screen is a different one, and the right one would be built in the middle of a frame)
    if (RJ.warmUp) { const P = RJ.post, t = r && r.getRenderTarget(); if (r && P && P.enabled && P.ok && P.rtScene) r.setRenderTarget(P.rtScene); const q = RJ.warmUp(o); if (r) r.setRenderTarget(t); await q; }
    if (r && RJ.camera) { const LY = 30, W = RJ.world.scene, cam = RJ.camera.clone(), rt = new THREE.WebGLRenderTarget(8, 8), list = [], lights = []; cam.layers.set(LY); W.traverse((l) => { if (l.isLight) lights.push(l); }); o.traverse((m) => { if (m.isMesh || m.isPoints || m.isLine) list.push(m); });
      const sv = o.visible, up = []; for (let a = o.parent; a && a !== W; a = a.parent) if (!a.visible) up.push(a); /* a part of a place that is out of sight just now */ if (!o.parent) W.add(o); o.updateMatrixWorld(true); let i = 0; while (i < list.length) { const b = []; let w = 0; while (i < list.length && w < 60000) { const m = list[i++], g = m.geometry; b.push(m); w += g.attributes.position ? g.attributes.position.count + 2500 : 1000; }
        const st = b.map((m) => m.frustumCulled), au = r.shadowMap.autoUpdate, old = r.getRenderTarget(); for (const m of b) { m.frustumCulled = false; m.layers.enable(LY); } for (const l of lights) l.layers.enable(LY); o.visible = true; for (const a of up) a.visible = true; r.shadowMap.autoUpdate = false; try { r.setRenderTarget(rt); r.render(W, cam); } catch (e) { /* drawn on first sight instead */ }
        r.setRenderTarget(old); r.shadowMap.autoUpdate = au; o.visible = false; for (const a of up) a.visible = false; for (const l of lights) l.layers.disable(LY); b.forEach((m, k) => { m.frustumCulled = st[k]; m.layers.disable(LY); }); await K.nextFrame(); }
      o.visible = sv; rt.dispose(); }
    for (const m of off) m.visible = false;
  }
  LK.warm = warm;
  /* ----- places left far behind give their memory back; they are built again, step by step, on the way back ----- */
  const each = (o, f) => o.traverse((m) => { const g = m.geometry; if (g) { for (const k in g.attributes) { const a = g.attributes[k]; f(a.isInterleavedBufferAttribute ? a.data : a); } if (g.index) f(g.index); } if (m.instanceMatrix) f(m.instanceMatrix); if (m.instanceColor) f(m.instanceColor); });
  const weigh = (o) => { const had = new Set(); let n = 0; each(o, (a) => { if (a.array && !had.has(a)) { had.add(a); n += a.array.byteLength; } }); return n; };
  /** Before a build: note what the place is without it, or (built before) put it back to that. */
  function fresh(S) {
    if (!S.bare) { const v = {}; for (const k of Object.keys(S)) v[k] = Array.isArray(S[k]) ? S[k].slice() : S[k]; Object.defineProperty(S, "bare", { value: { v, kids: S.group.children.slice() } }); return; }
    const v = S.bare.v, keep = { state: S.state, on: S.on, d: S.d, p: S.p, group: S.group }; for (const k of Object.keys(S)) if (!(k in v)) delete S[k]; for (const k in v) S[k] = Array.isArray(v[k]) ? v[k].slice() : v[k]; Object.assign(S, keep);
  }
  const bin = [];
  /** Take a built place apart. Its solid boxes stay (they weigh nothing) until it is built again. */
  LK.unload = function (S) {
    if (S.state !== 2 || S.on || !S.bare || S.keep) return false; const kids = new Set(S.bare.kids), ev = new Set(S.bare.v.events || []);
    if (LK.events) LK.events.drop(S, ev); if (LK.people) LK.people.drop(S);
    for (const o of S.group.children.slice()) if (!kids.has(o)) { S.group.remove(o); o.traverse((m) => { if (m.geometry || m.dispose) bin.push(m); }); } RJ.world.scene.remove(S.group); if (S.trash) bin.push(...S.trash);
    const solids = S.solids, sr = S.sr; fresh(S); S.solids = solids; S.sr = sr; S.state = 0; S.bytes = 0; S.p = null; LK.stats.unloaded = (LK.stats.unloaded || 0) + 1; return true;
  };
  /** A few buffers a frame, so that the clean-up itself is never felt. */
  function empty(n) { while (bin.length && n-- > 0) { const m = bin.pop(); if (m.isTexture) { m.dispose(); continue; } const g = m.geometry; if (g && !g.userData.shared) g.dispose(); if (m.isInstancedMesh && m.dispose) m.dispose(); } }
  /** Cities, the park and the like stay built, but far beyond the horizon their copy on the graphics card is given back.
   *  It returns by itself, piece by piece, as each piece is drawn again. One branch of the scene per call. */
  let at = 0; const _w = new THREE.Vector3();
  function park(cam) {
    const l = RJ.world.scene.children, lim = Math.max(26000, (cam.far || 0) * 1.6); let o = null; for (let i = 0; i < l.length && !o; i++) { const q = l[at++ % l.length]; if (q.children.length > 8 && !/^life/.test(q.name)) o = q; } if (!o) return;
    o.traverse((m) => { const g = m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && m.geometry; if (!g || g.userData.shared || !g.boundingSphere || !g.attributes.position || g.attributes.position.count < 600) return; const far = _w.copy(g.boundingSphere.center).applyMatrix4(m.matrixWorld).distanceTo(cam.position) - g.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis() > lim; if (far && !m.userData.lkPark) bin.push(m); if (far !== !!m.userData.lkPark) m.userData.lkPark = far; });
  }
  let ct = 0;
  function tidy(dt, cam) {
    empty(bin.length > 200 ? 14 : 7); if ((ct -= dt) > 0) return; ct = 1.5; let sum = 0, far = null, fd = 0;
    for (const S of LK.sites) { if (S.state !== 2) continue; sum += S.bytes || 0; if (S.on) { S.left = 0; continue; } S.left = (S.left || 0) + 1.5; if (S.keep || S.left < 45) continue; const k = S.d - S.load * 1.15, w = Math.min(k, 40000) * ((S.bytes || 0) + 3e5); if (k > 6000 && w > fd) { fd = w; far = S; } }
    LK.stats.held = sum; if (bin.length > 60) return; if (far && sum > (LK.hold || [60, 110, 180, 260][LK.q()]) * 1e6) LK.unload(far); else park(cam);
  }
  let queue = Promise.resolve(); LK.enqueue = (f) => (queue = queue.then(f)); LK.weigh = weigh; // one thing at a time, also for places that build a second part later (S.close, js/homes.js)
  LK.load = function (S) {
    if (S.state) return S.p; S.state = 1; fresh(S);
    return (S.p = queue = queue.then(async () => { const t = performance.now(); try { await LK.textures(); if (LK.prepare) await LK.prepare(); await S.build(S); await join(S); S.group.updateMatrixWorld(true); await warm(S.group); S.group.traverse((o) => { if (o !== S.group && !o.userData.moves) o.matrixAutoUpdate = false; }); RJ.world.scene.add(S.group); S.bytes = weigh(S.group); S.left = 0; S.state = 2; S.ms = Math.round(performance.now() - t); } catch (e) { S.state = -1; console.warn("Location failed: " + S.id, e && e.stack || e); } }));
  };
  const _l = new THREE.Vector3(), _f = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere();
  function levels(S, cam) {
    const lq = LK.q(), Q = [0.6, 0.85, 1, 1.35][lq], N = lq ? 1 : 0.45, T = Math.tan((cam.fov || 60) * 0.00873) / 0.577, C = _l.copy(cam.position), l = S.local(C.x, C.z), y = C.y - S.y; // zoomed-in cameras see further detail
    for (const e of S.lods) {
      if (e.C) { let m = 1e9; for (const c of e.C) m = Math.min(m, (c.d = (Math.hypot(Math.max(0, Math.abs(l[0] - c.x) - e.w), Math.max(0, Math.abs(y - c.y) - c.h), Math.max(0, Math.abs(l[1] - c.z) - e.w)) * T) / Q)); const far = m >= e.D[1] * N; e.M[2].visible = far;
        for (const c of e.C) { const k = far ? -1 : c.d < e.D[0] ? 0 : c.d < e.D[1] * N ? 1 : c.M.length - 1; if (k !== c.cur) { c.cur = k; c.M.forEach((q, i) => { if (q) q.visible = i === k; }); } } continue; }
      const d = (Math.max(0, Math.hypot(l[0] - e.x, y - e.y, l[1] - e.z) - e.r * 0.6)) * T / Q; let k = d < e.D[0] * N ? 0 : d < e.D[1] * N ? 1 : d < e.D[2] ? 2 : -1; if ((e.kids && k < 2) || (e.par && e.par.cur === 2)) k = -1; /* blocks of copies share one far mesh: js/canyon-city.js */ if (k >= 0) { while (k < e.M.length && !e.M[k]) k++; if (k >= e.M.length) k = d < e.D[2] ? e.M.length - 1 : -1; }
      if (k !== e.cur) { e.M.forEach((m, i) => { if (m) m.visible = i === k; }); e.cur = k; }
      if (k >= 0 && !(e.M[0] || e.M[2])?.frustumCulled) { S.world(e.x, e.y, e.z, _s.center); _s.radius = e.r; e.g.visible = _f.intersectsSphere(_s); } }
  }
  let lt = 0;
  LK.update = function (dt, cam) {
    if (!cam || !RJ.world || !RJ.world.gen) return; dt = Math.min(dt, 0.1); LK.now += dt; if (LK.now > 7200) { LK.now -= 7200; if (LK.wrap) LK.wrap(7200); } U.vTime.value = LK.now; light();
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); LK.frustum = _f; lt -= dt; const re = lt <= 0; if (re) lt = 0.2; let near = null, nd = 1e9;
    for (const S of LK.sites) { const p = cam.position, d = (S.d = Math.max(0, Math.hypot(p.x - S.mx, p.z - S.mz, (p.y - S.y) * 0.7) - S.r)); if (d < S.load && !S.state) LK.load(S); if (S.state !== 2) continue; const on = d < S.load * 1.15;
      if (on !== S.on) { S.on = on; S.group.visible = on; if (S.show) S.show(S, on); } if (!on) continue; if (d < nd) { nd = d; near = S; } if (re || S.far !== (d > 4000)) { levels(S, cam); S.far = d > 4000; } if (S.update) { try { S.update(S, dt, cam, d); } catch (e) { if (!S.err) console.warn("Location " + S.id, e.stack || e); S.err = e; } } }
    tidy(dt, cam); LK.near = near; if (LK.people) LK.people.update(dt, cam, near); if (LK.moves) LK.moves.update(dt, cam); if (LK.fx) LK.fx.update(dt, cam, near); if (LK.events) LK.events.update(dt, cam); if (LK.sound) LK.sound.update(dt, cam);
  };
  /** Load the locations round a point now (the loading screen waits for this). */
  LK.preload = (x, z) => { const l = LK.sites.filter((S) => Math.hypot(S.mx - x, S.mz - z) - S.r < S.load); if (l.length) K.urgent = true; return Promise.all(l.map(LK.load)).then(() => Promise.all(l.map((S) => S.close && Math.hypot(S.mx - x, S.mz - z) - S.r < 2200 && S.close()))).then(() => { if (l.length) K.urgent = false; }); };
  // wiring: runs with the landmarks, and loads with the village behind the loading screen
  const A = RJ.atlas, up = A.update; A.update = function (dt, cam) { up.call(A, dt, cam); LK.update(dt, cam); };
  const en = A.ensure; A.ensure = function () { const had = A.built; en.apply(A, arguments); if (!had && A.built) for (const f of LK.starters) try { f(A.plan, A); } catch (e) { console.warn("Life kit starter", e); } };
  /** LK.start(fn(plan, atlas)): runs once when the world's landmarks have been placed. Register locations here. */
  /** LK.plan(fn(gen, plan, sites)): runs while the ground is planned; push { type: "works", ops } sites here (terrain-gen.js applyWorks). */
  LK.planners = []; LK.plan = (f) => LK.planners.push(f); LK.planSites = (g, P, s) => { for (const f of LK.planners) f(g, P, s); };
  LK.starters = []; LK.start = (f) => { LK.starters.push(f); if (A.built) f(A.plan, A); };
  /* every jet asks for the ground below itself, not below the player (things that float: LK.afloat) */
  LK.start(() => { const C = RJ.Aircraft; if (!C || C.eyed) return; C.eyed = true; const u0 = C.prototype.update; C.prototype.update = function (dt) { LK.eye = this.pos ? this.pos.y : null; try { return u0.apply(this, arguments); } finally { LK.eye = null; } }; });
  /* solid things of the locations join the landmarks' own */
  const inside = (b, x, z) => { const dx = x - b.x, dz = z - b.z; return Math.abs(dx * b.c - dz * b.s) < b.w && Math.abs(dx * b.s + dz * b.c) < b.d; };
  /* things that float (js/isles-kit.js): S.bodies = [{ x, z, y, R, top(x, z), hit(x, y, z) }]. They are ground only for a jet above them, so you can fly underneath. */
  LK.afloat = function (x, z) { let h = -1e9; const G = RJ.game && RJ.game.mode, pl = G && G.player, py = LK.eye != null ? LK.eye : pl && pl.pos ? pl.pos.y : 1e9; for (const S of LK.sites) { const l = S.bodies; if (!l || Math.abs(x - S.x) > S.br || Math.abs(z - S.z) > S.br) continue; const q = S.local(x, z); for (const b of l) { const dx = q[0] - b.x, dz = q[1] - b.z; if (Math.abs(dx) > b.R || Math.abs(dz) > b.R) continue; const t = b.top(dx, dz) + b.y + S.y; if (t > h && py > t - 9) h = t; } } return h; };
  const bump = (p) => { for (const S of LK.sites) { const l = S.bodies; if (!l || Math.abs(p.x - S.x) > S.br || Math.abs(p.z - S.z) > S.br) continue; const q = S.local(p.x, p.z), y = p.y - S.y; for (const b of l) { const dx = q[0] - b.x, dz = q[1] - b.z; if (Math.abs(dx) < b.R && Math.abs(dz) < b.R && b.hit(dx, y - b.y, dz)) return true; } } return false; };
  if (A.heightAt) { const h0 = A.heightAt, s0 = A.solidAt; A.heightAt = function (x, z) { let h = Math.max(h0(x, z), LK.afloat(x, z)); for (const S of LK.sites) { if (!S.solids.length || Math.abs(x - S.x) > S.sr || Math.abs(z - S.z) > S.sr) continue; const q = S.local(x, z); for (const b of S.solids) if (b.y0 == null && b.y + S.y > h && inside(b, q[0], q[1])) h = b.y + S.y; } return h; };
    A.solidAt = function (p) { if (s0(p) || bump(p)) return true; for (const S of LK.sites) { if (!S.solids.length || Math.abs(p.x - S.x) > S.sr || Math.abs(p.z - S.z) > S.sr) continue; const q = S.local(p.x, p.z), y = p.y - S.y; for (const b of S.solids) if (b.y0 != null && y < b.y && y > b.y0 && inside(b, q[0], q[1])) return true; } return false; }; }
  if (RJ.village) { const p0 = RJ.village.preload; RJ.village.preload = function (x, z) { return Promise.all([p0 && p0.apply(this, arguments), LK.preload(x, z)]); }; }
})(window.RJ);

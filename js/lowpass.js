/* Jet City — what a fast, low jet does to the world under it.
 *   Water:  a torn, foaming track with a wall of spray thrown up on either side that hangs, leans out and rains back.
 *   Desert: two long walls of sand that billow up behind the jet, drift and slowly thin out.
 *   Forest: the trees bend away in a wave that follows the jet (the bend itself is in trees.js: RJ.trees.U.gust), and
 *           leaves are torn from the crowns that are really there.
 * Every jet flying low near the camera makes its own, so a formation raises one big front together.
 * All wakes of all jets are one instanced mesh (one instance per stretch of track, in a ring buffer: a new stretch
 * writes 20 numbers) and all leaves are another; both are animated in the shader and hidden when nothing is alive.
 * No lights, no extra pass. Low draws the walls without the loose spray and dust. */
(function (RJ) {
  "use strict";
  const LP = (RJ.lowpass = { time: 0 });
  const CAP = 640, STRIDE = 20, LEAVES = 1100, AHEAD = 42, LIFE = [6.2, 9.5]; // seconds a stretch lives: water, sand
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), R = (a) => (Math.random() - 0.5) * 2 * a;
  let mesh = null, buf = null, at = 0, aliveTill = 1, leaf = null, lbuf = null, lat = 0, leafTill = 1, U = null, gust = 0;
  // both are drawn empty for the first second of the first flight, so their shaders exist before the first low pass
  const _d = new THREE.Vector3();

  /** Soft tiling noise (value noise, four octaves): r coarse, g fine. */
  function noiseTex() {
    const N = 128, d = new Uint8Array(N * N * 4), h = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
    const val = (x, y, p, s) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), q = (i, j) => h((X + i) % p, (Y + j) % p, s); return (q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let r = 0, g = 0, w = 0.5; for (let o = 0; o < 4; o++) { const p = 4 << o; r += val(x / N * p, y / N * p, p, o) * w; g += val(x / N * p * 2, y / N * p * 2, p * 2, o + 9) * w; w *= 0.5; }
      const i = (y * N + x) * 4; d[i] = r * 255; d[i + 1] = g * 255; d[i + 3] = 255;
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
  }
  /** One stretch: four standing sheets (two each side, one behind the other for depth) and the track on the ground.
   *  position = (0..1 along, 0..1 up the sheet or -1..1 across the track, sheet number; 0 is the track). */
  function stretchGeo() {
    const pos = [], ix = [];
    const strip = (rows, id) => { const o = pos.length / 3; for (let r = 0; r <= rows; r++) for (let a = 0; a < 2; a++) pos.push(a, id ? r / rows : r / rows * 2 - 1, id); for (let r = 0; r < rows; r++) { const i = o + r * 2; ix.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); } };
    strip(6, 0); for (let i = 1; i <= 4; i++) strip(5, i);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return g;
  }
  function common() {
    const W = RJ.world, F = W.farMat.uniforms;
    return Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), W.atmoUniforms(), { rjT: { value: 0 }, sunDir: F.sunDir, sunCol: F.sunCol, skyAmb: F.skyAmb });
  }
  function build() {
    const W = RJ.world, g = stretchGeo();
    buf = new THREE.InstancedInterleavedBuffer(new Float32Array(CAP * STRIDE), STRIDE, 1); buf.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < CAP; i++) buf.array[i * STRIDE + 3] = -1000;
    ["sA", "sB", "sC", "sD", "sE"].forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(buf, 4, i * 4)));
    g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    U = common(); U.nz = { value: noiseTex() }; U.wind = { value: new THREE.Vector2(3, 2) }; U.lite = { value: 0 }; // lite (Low): one sheet a side
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, uniforms: U,
      vertexShader: [
        // sA, sB: the two ends (x, y, z, time laid) · sC, sD: their right-hand direction (x, z), strength, distance flown · sE.x: 0 water, 1 sand · sE.y: 1 = one sheet a side (wingmen)
        "attribute vec4 sA; attribute vec4 sB; attribute vec4 sC; attribute vec4 sD; attribute vec4 sE; uniform float rjT; uniform vec2 wind; uniform sampler2D nz;",
        "uniform float lite; varying vec4 vS; varying vec3 vW; varying vec4 vK; varying float vB;", W.GLSL_CURVE, "#include <fog_pars_vertex>",
        "void main(){",
        "  vec4 e = mix(sA, sB, position.x), f = mix(sC, sD, position.x); float age = rjT - e.w, sand = sE.x, life = mix(6.2, 9.5, sand), t = age / life, s = f.z, id = position.z;",
        "  if (t < 0.0 || t > 1.0 || (lite > 0.5 || sE.y > 0.5) && id > 0.5 && mod(id, 2.0) > 0.5 || s < 0.004 && sC.z + sD.z < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }",
        "  vec2 rt = normalize(f.xy + vec2(1e-5, 0.0)); vec3 p = e.xyz; float q = position.y, rough = texture2D(nz, vec2(f.w * 0.0043 + id * 0.37, id * 0.21)).r, open = 1.0 - exp(-age * 2.6), H = 0.0;",
        "  if (id < 0.5) {", // the track: banks pushed up at its edges, flattening out
        "    float w = mix(6.0 + 30.0 * open, 6.0 + 26.0 * open, sand) * (0.55 + 0.45 * s) * (0.85 + 0.3 * rough); p.xz += rt * q * w;",
        "    p.y += 0.35 + (1.0 - sand) * s * 5.5 * exp(-age * 0.9) * smoothstep(0.25, 0.8, abs(q)) * smoothstep(1.0, 0.8, abs(q));",
        "  } else {",
        "    float sd = id < 2.5 ? 1.0 : -1.0, back = mod(id, 2.0); rt *= sd;", // back = 1: the outer, lower sheet
        "    float up = mix(max(0.0, 78.0 * age - 16.5 * age * age), 74.0 * (1.0 - exp(-age * 1.5)), sand);",
        "    H = up * s * (0.55 + 0.9 * rough) * (1.0 - 0.38 * back);",
        "    float foot = mix(5.0 + 25.0 * open, 5.0 + 27.0 * open, sand) * (0.55 + 0.45 * s) + back * (3.0 + 9.0 * open);",
        "    p.xz += rt * (foot + H * q * q * mix(0.42, 0.55, sand) + sand * sin(f.w * 0.05 + q * 3.0 + age) * q * 2.5); p.y += q * H - mix(0.3, 2.5, sand);",
        "    p.xz += wind * q * age * mix(0.35, 0.8, sand);",
        "  }",
        "  vB = rough; vS = vec4(q, age, s, f.w); vK = vec4(id, sand, t, H); vW = p;",
        "  vec4 mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xyz = rjCurve(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;",
        "#include <fog_vertex>", "}"].join("\n"),
      fragmentShader: [
        "uniform sampler2D nz; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyAmb; varying vec4 vS; varying vec3 vW; varying vec4 vK; varying float vB;", "#include <fog_pars_fragment>",
        "void main(){",
        "  float q = vS.x, age = vS.y, s = vS.z, d = vS.w, sand = vK.y, t = vK.z, a, br = 1.0; vec3 V = vW - cameraPosition; float L = length(V); if (L < 13.0 || q > 0.96 || t > 0.98) discard; V /= max(L, 0.01);",
        "  vec3 alb = mix(vec3(0.93, 0.97, 1.0), vec3(0.80, 0.60, 0.41), sand);",
        "  if (vK.x < 0.5) {",
        "    float e = abs(q), n2 = texture2D(nz, vec2(d * 0.007 + 0.3, q * 0.22 - age * 0.02)).r; vec2 f1 = texture2D(nz, vec2(d * 0.038 + n2 * 0.3, q * 1.0 + d * 0.004)).rg; float n = f1.r, n3 = f1.g;",
        "    float lace = smoothstep(0.40 + t * 0.30, 0.60 + t * 0.30, n * 0.42 + n2 * 0.30 + n3 * 0.28 + 0.09 * smoothstep(0.35, 0.8, e)); br = 0.72 + 0.4 * n3;",
        "    float gut = (1.0 - sand) * (1.0 - smoothstep(0.0, 0.5, e)) * exp(-age * 1.1);", // the hollow under the jet: dark, torn water
        "    a = max(lace * mix(0.92, 0.35, sand), gut * 0.7) * (1.0 - smoothstep(0.6, 1.0, e + (n - 0.5) * 0.25)) * (1.0 - t) * smoothstep(0.0, 0.05, age) * s; alb = mix(alb, vec3(0.05, 0.16, 0.22), gut * (1.0 - lace * 0.6));",
        "  } else {",
        "    float h = q * vK.w, fall = mix(age * 0.16, -age * 0.05, sand);", // spray streams up, then down; sand boils slowly
        "    float big = vB, n = texture2D(nz, vec2(d * 0.0087 + big * 0.35 + vK.x * 0.31, h * mix(0.013, 0.010, sand) + fall)).r, n2, n3; vec2 f2 = texture2D(nz, vec2(d * 0.047 - vK.x * 0.17 + big * 0.9 + n * 0.25, h * mix(0.062, 0.046, sand) + fall * 1.7)).rg; n2 = f2.r; n3 = f2.g;",
        "    float body = n * 0.45 + n2 * 0.27 + n3 * 0.13 + big * 0.15, cut = mix(0.10 + 0.40 * q * q, 0.08 + 0.42 * q * q, sand) + smoothstep(0.3, 1.0, t) * 0.5;",
        "    a = smoothstep(cut, cut + mix(0.22, 0.30, sand), body) * smoothstep(1.0, 0.72, q) * smoothstep(0.0, 0.16, q + (n2 - 0.5) * 0.12) * mix(0.90, 0.84, sand) * (1.0 - smoothstep(0.55, 1.0, t)) * smoothstep(0.0, 0.12, age) * smoothstep(0.0, 0.25, s);",
        "    br = 0.50 + 0.85 * smoothstep(0.32, 0.68, n2 * 0.55 + n3 * 0.45) * (0.6 + 0.4 * q); alb = mix(alb, mix(vec3(0.55, 0.72, 0.82), vec3(0.66, 0.44, 0.27), sand), (1.0 - q) * 0.45 * smoothstep(0.62, 0.4, n));",
        "  }",
        "  a *= smoothstep(12.0, 38.0, L); if (a < 0.008) discard;", // never a curtain across the pilot's view
        "  float th = pow(max(dot(V, sunDir), 0.0), 5.0);", // sunlight through it
        "  vec3 col = alb * br * (sunCol * (0.30 + 0.14 * max(sunDir.y, 0.0) + th * mix(0.75, 0.35, sand)) + skyAmb * 0.85);",
        "  gl_FragColor = vec4(col, a);", "#include <fog_fragment>", "}"].join("\n")
    });
    mesh = new THREE.Mesh(g, m); mesh.name = "lowpass-wakes"; mesh.frustumCulled = false; mesh.renderOrder = 6; mesh.layers.set(RJ.LATE); W.scene.add(mesh);

    // leaves: folded cards that fly out of the crowns, tumble and sail down
    const lg = new THREE.InstancedBufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute([-0.5, -1, 0, 0.5, -1, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); lg.setIndex([0, 1, 2, 0, 2, 3]);
    lbuf = new THREE.InstancedInterleavedBuffer(new Float32Array(LEAVES * 8), 8, 1); lbuf.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < LEAVES; i++) lbuf.array[i * 8 + 3] = -1000;
    lg.setAttribute("a0", new THREE.InterleavedBufferAttribute(lbuf, 4, 0)); lg.setAttribute("a1", new THREE.InterleavedBufferAttribute(lbuf, 4, 4)); lg.instanceCount = 1;
    const LU = common(); LU.rjT = U.rjT;
    leaf = new THREE.Mesh(lg, new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: LU,
      vertexShader: ["attribute vec4 a0; attribute vec4 a1; uniform float rjT; varying vec2 vQ; varying float vR; varying float vN;", W.GLSL_CURVE, "#include <fog_pars_vertex>",
        "void main(){ float age = rjT - a0.w, r = a1.w, t = age / (4.5 + 2.5 * r); vQ = position.xy; vR = r; if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }",
        "  vec3 p = a0.xyz + a1.xyz * (1.0 - exp(-1.3 * age)) / 1.3; p.y -= 5.5 * max(0.0, age - 0.7); p.xz += vec2(sin(age * (1.5 + r) + r * 40.0), cos(age * (1.2 + r) + r * 70.0)) * 2.4 * min(age, 1.5);",
        "  float a = age * (5.0 + 5.0 * r) + r * 60.0, b = age * (3.0 + 4.0 * r) + r * 25.0, sz = (1.1 + 1.7 * fract(r * 17.0)) * smoothstep(1.0, 0.8, t);",
        "  vec3 X = vec3(cos(a), sin(a) * sin(b), sin(a) * cos(b)), Y = vec3(0.0, cos(b), -sin(b)); vN = abs(X.z * Y.x - X.x * Y.z); p += (X * position.x + Y * position.y) * sz;",
        "  vec4 mvPosition = viewMatrix * vec4(p, 1.0); mvPosition.xyz = rjCurve(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;", "#include <fog_vertex>", "}"].join("\n"),
      fragmentShader: ["uniform vec3 sunCol; uniform vec3 skyAmb; varying vec2 vQ; varying float vR; varying float vN;", "#include <fog_pars_fragment>",
        "void main(){ if (abs(vQ.x) * 2.0 > 1.0 - vQ.y * vQ.y) discard; vec3 c = vR < 0.6 ? mix(vec3(0.34, 0.50, 0.12), vec3(0.62, 0.72, 0.24), vR / 0.6) : mix(vec3(0.95, 0.74, 0.18), vec3(0.85, 0.36, 0.10), (vR - 0.6) / 0.4);",
        "  c *= abs(vQ.x) < 0.05 ? 1.25 : 1.0; gl_FragColor = vec4(c * (sunCol * (0.35 + 0.65 * vN) + skyAmb), 1.0);", "#include <fog_fragment>", "}"].join("\n") }));
    leaf.name = "lowpass-leaves"; leaf.frustumCulled = false; W.scene.add(leaf);
  }
  function wrote(b, i, n) { if (b.addUpdateRange) { b.addUpdateRange(i * n, n); } else { b.updateRange.offset = 0; b.updateRange.count = -1; } b.needsUpdate = true; }
  /** One more stretch of track between two points {x, y, z, t, rx, rz, s, d}. */
  function lay(a, b, sand, one) {
    const A = buf.array; if (LP.time >= aliveTill) { at = 0; mesh.geometry.instanceCount = 1; } else if (at && LP.time > A[7] + LIFE[A[16]]) at = 0;
    const o = at * STRIDE; mesh.geometry.instanceCount = Math.max(mesh.geometry.instanceCount, at + 1);
    A[o] = a.x; A[o + 1] = a.y; A[o + 2] = a.z; A[o + 3] = a.t; A[o + 4] = b.x; A[o + 5] = b.y; A[o + 6] = b.z; A[o + 7] = b.t;
    A[o + 8] = a.rx; A[o + 9] = a.rz; A[o + 10] = a.s; A[o + 11] = a.d; A[o + 12] = b.rx; A[o + 13] = b.rz; A[o + 14] = b.s; A[o + 15] = b.d; A[o + 16] = sand; A[o + 17] = one;
    wrote(buf, at, STRIDE); at = (at + 1) % CAP; aliveTill = LP.time + LIFE[sand];
  }
  function throwLeaf(x, y, z, vx, vy, vz) {
    const A = lbuf.array; if (LP.time >= leafTill) { lat = 0; leaf.geometry.instanceCount = 1; } else if (lat && LP.time > A[3] + 7) lat = 0;
    const o = lat * 8; leaf.geometry.instanceCount = Math.max(leaf.geometry.instanceCount, lat + 1); A[o] = x; A[o + 1] = y; A[o + 2] = z; A[o + 3] = LP.time; A[o + 4] = vx; A[o + 5] = vy; A[o + 6] = vz; A[o + 7] = Math.random();
    wrote(lbuf, lat, 8); lat = (lat + 1) % LEAVES; leafTill = LP.time + 7;
  }
  /** What lies under a point: 0 water, 1 sand, 2 anything else. */
  function under(x, z) {
    const W = RJ.world; if (W.isWaterAt(x, z)) return 0;
    const t = RJ.nearfield.tile(x, z, 90); return t.dry > 0.6 && t.snow < 0.3 && t.urban < 0.2 && t.ab < 0.4 && !t.ash ? 1 : 2;
  }
  LP.under = under;
  const near = [], wood = [];
  function track(ac, dt, main, loose) {
    const W = RJ.world, L = ac._lp || (ac._lp = { last: null, kind: 2, d: Math.random() * 1000, acc: 0, lf: 0, wt: 0, trees: [] }), sp = ac.speed, h = ac.pos.y - W.ground(ac.pos.x, ac.pos.z);
    const fast = clamp((sp - 75) / 150, 0, 1), low = ac.alive && !ac.onGround && h < 170 && fast > 0;
    if (!low) { L.last = null; return 0; }
    _d.copy(ac.vel).setY(0); const hs = _d.length(); if (hs < 40) { L.last = null; return 0; } _d.multiplyScalar(1 / hs);
    // forest: the crowns around the jet, looked up four times a second
    let g = 0;
    if ((L.wt -= dt) <= 0) { L.wt = 0.25; L.trees = RJ.trees && RJ.trees.around ? RJ.trees.around(ac.pos.x + _d.x * hs * 0.3, ac.pos.z + _d.z * hs * 0.3, 90, 60, L.trees) : []; }
    if (L.trees.length) {
      g = clamp((165 - h) / 85, 0, 1) * fast;
      if (g > 0.05) { L.lf += dt * g * (loose ? 200 : 70) * Math.min(1, L.trees.length / 25); while (L.lf > 1) { L.lf--; const T = L.trees[(Math.random() * L.trees.length) | 0], sd = (T.x - ac.pos.x) * -_d.z + (T.z - ac.pos.z) * _d.x > 0 ? 1 : -1, v = 8 + Math.random() * 22 * g;
        throwLeaf(T.x + R(T.r), T.y + T.h * (0.55 + Math.random() * 0.45), T.z + R(T.r), -_d.z * sd * v + _d.x * hs * 0.12 * Math.random(), 10 + Math.random() * 30 * g, _d.x * sd * v + _d.z * hs * 0.12 * Math.random()); } }
    }
    // water and sand: a new stretch of track every few metres
    const p = ac.pos, prev = L.last, step = (7 + hs * 0.03) * (U.lite.value ? 1.9 : 1);
    if (prev) { const m = Math.hypot(p.x + _d.x * AHEAD - prev.x, p.z + _d.z * AHEAD - prev.z); if (m < step) { spray(ac, L, h, dt, loose, prev.s); return g; } if (m > 400) L.last = null; else L.d += m; }
    const kind = under(p.x, p.z), top = kind === 0 ? 50 : 65, s = kind < 2 ? clamp((top - h) / (top - 12), 0, 1) * fast : 0;
    const q = { x: p.x + _d.x * AHEAD, y: W.ground(p.x + _d.x * AHEAD, p.z + _d.z * AHEAD), z: p.z + _d.z * AHEAD, // the air it pushes ahead reaches the ground in front of the nose, so the walls already stand beside the jet
      t: LP.time, rx: -_d.z, rz: _d.x, s, d: L.d };
    if (L.last && (s > 0 || L.last.s > 0)) { const k0 = L.kind; if (kind !== k0) q.s = 0; if (k0 < 2) lay(L.last, q, k0, main ? 0 : 1); if (kind !== k0) q.s = 0; }
    L.kind = kind; L.last = q; spray(ac, L, h, dt, loose, s);
    return g;
  }
  /** Loose spray and dust that give the walls body (no more of it than the old rooster tail used). */
  function spray(ac, L, h, dt, loose, s) {
    const P = RJ.fx && RJ.fx.smokeP; if (!P || !loose || s < 0.06 || L.kind > 1) return;
    const sand = L.kind === 1, hs = Math.max(1, Math.hypot(ac.vel.x, ac.vel.z)), dx = ac.vel.x / hs, dz = ac.vel.z / hs, y = RJ.world.ground(ac.pos.x, ac.pos.z);
    L.acc += dt * s * (sand ? 24 : 110) * loose; let n = Math.min(16, Math.floor(L.acc)); L.acc -= n;
    while (n-- > 0) {
      const sd = Math.random() < 0.5 ? 1 : -1, back = Math.random() * 34, w = sd * (4 + Math.random() * 9), out = sd * (12 + Math.random() * 26), x = ac.pos.x - dx * back - dz * w, z = ac.pos.z - dz * back + dx * w;
      if (sand) P.spawn(x, y + 1, z, ac.vel.x * 0.12 - dz * out, 5 + Math.random() * 12 * s, ac.vel.z * 0.12 + dx * out, 2.6 + Math.random() * 2.4, 3, 15 + s * 12, 0.78, 0.60, 0.42, 0.26 + 0.2 * s, 0.4, 0.8);
      else P.spawn(x, y + 0.6, z, ac.vel.x * 0.28 - dz * out, 12 + Math.random() * 34 * s, ac.vel.z * 0.28 + dx * out, 1 + Math.random() * 1.2, 1 + s, 5 + s * 5, 1, 1, 1, 0.22 + 0.2 * s, -14, 0.8);
    }
  }
  /** Per frame, from world.update (dt is 0 while paused). */
  LP.update = function (dt, cam) {
    const S = RJ.settings, W = RJ.world; if (!W.farMat || !W.farMat.uniforms.sunDir || !RJ.nearfield) return;
    if (!mesh) build();
    if (mesh.parent !== W.scene) { W.scene.add(mesh); W.scene.add(leaf); }
    LP.time += dt; U.rjT.value = LP.time; U.lite.value = S.quality === "low" ? 1 : 0;
    const low = S.quality === "low", C = RJ.combat, on = S.nearDetail !== false && !W.underwater && C && dt > 0;
    let g = 0, lead = null;
    if (on) {
      near.length = 0;
      for (const ac of C.aircraft) if (ac.alive && !ac.beastPart && ac.pos && ac.vel) { const d = ac.pos.distanceToSquared(cam.position); if (d < 1600 * 1600 || ac.isPlayer) { ac._lpD = ac.isPlayer ? -1 : d; near.push(ac); } }
      near.sort((a, b) => a._lpD - b._lpD);
      const n = Math.min(near.length, low ? 2 : 5), share = low ? 0 : Math.min(1, 2 / Math.max(1, n));
      for (let i = 0; i < n; i++) { const k = track(near[i], dt, i === 0, share); if (k > g) { g = k; lead = near[i]; } }
      const wx = (W.WEATHER && W.env && W.WEATHER[W.env.weather]) || {}; U.wind.value.set(0.8, 0.6).multiplyScalar((wx.wind || 6) * 0.6);
    }
    // the wave through the trees follows the jet that presses hardest
    const G = RJ.trees && RJ.trees.U && RJ.trees.U.gust;
    if (G && dt > 0) { gust += (g - gust) * Math.min(1, dt * (g > gust ? 6 : 1.1)); if (gust < 0.01) gust = 0; if (lead) { const h = Math.max(1, Math.hypot(lead.vel.x, lead.vel.z)); G.a.value.set(lead.pos.x, lead.pos.z, lead.vel.x / h, lead.vel.z / h); } G.k.value = gust; }
    mesh.visible = LP.time < aliveTill; leaf.visible = LP.time < leafTill;
  };
  /** True while a wake or the crowns rushing by hide the ground near the camera (nearfield.js then draws less grass). */
  LP.busy = () => LP.time < aliveTill - 4 && LP.time > 1 || gust > 0.3;
  LP.stats = () => ({ live: LP.time < aliveTill, leaves: LP.time < leafTill, gust });
})(window.RJ);

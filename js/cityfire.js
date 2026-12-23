/* Jet City — big fireworks. Up to 18,000 sparks that fly on the graphics card by formula (one upload per shell, one draw):
 * peonies, golden willows, rings, palms, crackling stars, mines from the barges and rising comets, each spark with a trail.
 * Drawn over the clouds.   const F = RJ.cityFire(); F.shell(x, y, z, up, k, kind, delay) → [seconds, colours]; then F.open(…); F.tick(dt) */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit; if (!LK) return;
  const R = RJ.vkit.rng(90210), TAU = Math.PI * 2, FL = 16, rr = (a, b) => a + R() * (b - a), pick = (a) => a[Math.floor(R() * a.length)];
  const HUE = [[1, 0.16, 0.08], [1, 0.62, 0.12], [0.2, 1, 0.3], [0.2, 0.45, 1], [1, 0.22, 0.65], [0.85, 0.92, 1], [0.55, 0.22, 1], [0.12, 0.9, 0.85]], GOLD = [1, 0.62, 0.2], SILVER = [0.9, 0.95, 1];
  const VS = "attribute vec4 a0; attribute vec4 a1; attribute vec4 a2; attribute vec4 a3; uniform float uT; uniform float uH; uniform float uDim; varying vec3 vCo;\n" +
    "float h1(float q){ return fract(sin(q * 78.233) * 43758.5453); }\n" +
    "void main(){ float age = uT - a0.w - a3.w; float u = age / a1.w; gl_PointSize = 0.0; vCo = vec3(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0); if (age <= 0.0 || u >= 1.0) return;\n" +
    "  float e = (1.0 - exp(-a3.y * age)) / a3.y; vec3 p = a0.xyz + a1.xyz * e - vec3(0.0, a3.x * (age - e) / a3.y, 0.0); p.xz += vec2(2.2, 1.0) * age;\n" +
    "  vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; float sz = abs(a2.w) * (a2.w < 0.0 ? 1.0 : 1.2), px = sz * uH / max(1.0, -mv.z);\n" +
    "  float fade = a2.w < 0.0 ? (1.0 - u) * (1.0 - u) : pow(1.0 - u, 0.8) * smoothstep(0.0, 0.03, u); float fl = a3.z > 0.0 ? mix(1.0, step(0.55, h1(floor(uT * 15.0) + p.x * 0.01 + a0.w * 7.0 + a1.x)) * 2.2, a3.z * smoothstep(0.25, 0.6, u)) : 1.0;\n" +
    "  float tail = 1.0 - clamp(a3.w * 1.9, 0.0, 0.85); vec3 hot = a2.w < 0.0 ? a2.rgb : mix(vec3(1.0, 0.96, 0.88), a2.rgb, smoothstep(0.0, 0.16, u));\n" +
    "  vCo = hot * fade * fl * tail * uDim * min(1.0, px / 1.7) * (a2.w < 0.0 ? 0.5 : 2.7); gl_PointSize = clamp(px * (0.6 + 0.4 * tail), 1.7, 420.0); }";
  const FS = "varying vec3 vCo; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; float g = 1.0 - d; gl_FragColor = vec4(vCo * (g * g * 0.9 + smoothstep(0.55, 0.1, d) * 0.9), 1.0); }";
  let F = null;
  RJ.cityFire = function () {
    if (F) return F;
    const N = [3600, 8600, 13000, 18000][LK.q()], thin = [0.5, 0.8, 1, 1.25][LK.q()], A = new Float32Array(N * FL).fill(-1e4), ib = new THREE.InterleavedBuffer(A, FL), g = new THREE.BufferGeometry(); ib.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < N; i++) { A[i * FL + 7] = 0.01; A[i * FL + 13] = 1; } g.setAttribute("position", new THREE.InterleavedBufferAttribute(ib, 3, 0)); for (let k = 0; k < 4; k++) g.setAttribute("a" + k, new THREE.InterleavedBufferAttribute(ib, 4, k * 4)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const uT = { value: 0 }, uH = { value: 600 }, mat = (dim) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT, uH, uDim: { value: dim } } });
    const m = new THREE.Points(g, mat(1)); m.frustumCulled = false; m.renderOrder = 10; m.visible = false; m.matrixAutoUpdate = false; m.name = "cityFire"; m.layers.set(RJ.LATE != null ? RJ.LATE : 0); RJ.world.scene.add(m); if (RJ.facade) RJ.facade.warm(m);
    let ring = 0, T = 0, end = 0, last = -1, lo = 1e9, hi = -1; const day = () => RJ.clamp((RJ.world.sunElev + 2) / 8, 0, 1);
    const mark = (a, b) => { if (ib.addUpdateRange) ib.addUpdateRange(a * FL, (b - a + 1) * FL); else { const r = ib.updateRange; if (r.count === -1) { r.offset = a * FL; r.count = (b - a + 1) * FL; } else { const e = Math.max(r.offset + r.count, (b + 1) * FL); r.offset = Math.min(r.offset, a * FL); r.count = e - r.offset; } } ib.needsUpdate = true; };
    /** One spark with `tr` trailing copies `gap` seconds behind it. */
    const put = (x, y, z, at, vx, vy, vz, life, c, size, grav, drag, flick, tr, gap) => { for (let j = 0; j <= (tr || 0); j++) { const i = ring * FL; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = at; A[i + 4] = vx; A[i + 5] = vy; A[i + 6] = vz; A[i + 7] = life; A[i + 8] = c[0]; A[i + 9] = c[1]; A[i + 10] = c[2]; A[i + 11] = size; A[i + 12] = grav; A[i + 13] = drag; A[i + 14] = flick || 0; A[i + 15] = j * (gap || 0.05); if (ring < lo) lo = ring; if (ring > hi) hi = ring; ring++; if (ring === N) { mark(lo, hi); lo = 0; hi = -1; lo = 1e9; ring = 0; } } if (at + life > end) end = at + life; };
    const flush = () => { if (hi >= 0) mark(lo, hi); lo = 1e9; hi = -1; };
    const ball = (n, f) => { n = Math.round(n * thin); const o = R() * TAU; for (let i = 0; i < n; i++) { const y = 1 - (i + 0.5) / n * 2, q = Math.sqrt(1 - y * y), a = i * 2.39996 + o; f(Math.cos(a) * q, y, Math.sin(a) * q, i / n); } };
    const jit = (k) => 1 + (R() - 0.5) * k;
    function open(x, y, z, at, k, kind, c, d) {
      put(x, y, z, at, 0, 0, 0, 0.5, c.map((q) => q * 0.8 + 0.2), -300 * k, 0, 1); put(x, y, z, at, 0, 0, 0, 0.22, [1, 0.95, 0.85], -120 * k, 0, 1);
      if (kind === 1) ball(105, (a, b, e) => { const v = 78 * k * jit(0.16); put(x, y, z, at, a * v, b * v + 6, e * v, rr(4.4, 6), GOLD, 3.6 * k, 9.5, 0.85, 0.5, 5, 0.13); });
      else if (kind === 2) { const t = rr(0, TAU), l = rr(0.2, 1.1), ct = Math.cos(t), st = Math.sin(t), cl = Math.cos(l), sl = Math.sin(l), n = Math.round(64 * thin); for (let i = 0; i < n; i++) { const a = i / n * TAU, u = Math.cos(a) * 108 * k, w2 = Math.sin(a) * 108 * k; put(x, y, z, at, u * ct - w2 * st * cl, w2 * sl, u * st + w2 * ct * cl, 2.7, c, 6 * k, 5, 1.05, 0, 2, 0.06); } ball(70, (a, b, e) => { const v = 46 * k * jit(0.2); put(x, y, z, at, a * v, b * v, e * v, 2.4, d, 5 * k, 5, 1.05, 0, 1, 0.06); }); }
      else if (kind === 3) { ball(120, (a, b, e) => { const v = 92 * k * jit(0.12); put(x, y, z, at, a * v, b * v, e * v, rr(2.6, 3.4), c, 5 * k, 7, 1.0, 0, 1, 0.06); }); ball(110, (a, b, e) => { const v = rr(40, 95) * k; put(x, y, z, at + 0.9, a * v, b * v, e * v, rr(2, 3.2), SILVER, 3.4 * k, 6, 1.0, 1, 0); }); }
      else if (kind === 4) { const n = Math.round(18 * Math.min(1, thin + 0.2)); for (let i = 0; i < n; i++) { const a = i / n * TAU + rr(-0.1, 0.1), up = i % 3 === 0 ? rr(0.7, 1) : rr(0.1, 0.55), q = Math.sqrt(1 - up * up), v = 98 * k * jit(0.1); put(x, y, z, at, Math.cos(a) * q * v, up * v, Math.sin(a) * q * v, 3.8, i % 2 ? c : GOLD, 9 * k, 11, 0.85, 0, 11, 0.055); } ball(40, (a, b, e) => { const v = 34 * k * jit(0.3); put(x, y, z, at, a * v, b * v, e * v, 2.4, d, 4.5 * k, 6, 1, 0.6, 0); }); }
      else if (kind === 5) ball(170, (a, b, e) => { const v = 100 * k * jit(0.08); put(x, y, z, at, a * v, b * v, e * v, rr(2.8, 3.3), b > 0 ? c : d, 5.6 * k, 6, 1.02, 0, 2, 0.06); });
      else { ball(165, (a, b, e) => { const v = 100 * k * jit(0.07); put(x, y, z, at, a * v, b * v, e * v, rr(2.7, 3.3), c, 5.6 * k, 6, 1.02, 0, 2, 0.06); }); ball(60, (a, b, e) => { const v = 48 * k * jit(0.15); put(x, y, z, at, a * v, b * v, e * v, 2.4, d, 5 * k, 5, 1.05, 0.4, 1, 0.06); }); }
    }
    F = { m, ib, N, HUE, GOLD,
      /** A shell from the ground: rises with a golden tail and opens `up` metres higher. Returns [seconds until it opens, height]. */
      shell(x, y, z, up, k, kind, delay, c, d) { const at = T + 0.02 + (delay || 0), fl = Math.sqrt(2 * up / 9.8) * 0.5, dr = 0.35, vy = up * dr / (1 - Math.exp(-dr * fl)) * 1.02; c = c || pick(HUE); d = d || pick(HUE); put(x, y, z, at, rr(-3, 3), vy, rr(-3, 3), fl, GOLD, 5, 0, dr, 0.3, 9, 0.045); put(x, y + 6, z, at, 0, 0, 0, 0.3, [1, 0.7, 0.4], -90, 0, 1); flush(); return [fl + (delay || 0), c, d]; },
      /** It opens now. */
      open(x, y, z, k, kind, c, d) { open(x, y, z, T, k, kind, c, d); flush(); },
      /** A fan of sparks straight from a barge. */
      mine(x, y, z, k, c, delay) { const at = T + 0.02 + (delay || 0), n = Math.round(46 * thin); for (let i = 0; i < n; i++) { const a = R() * TAU, s = rr(0, 24) * k; put(x, y, z, at, Math.cos(a) * s, rr(60, 120) * k, Math.sin(a) * s, rr(2, 3), i % 3 ? c : GOLD, 4.6 * k, 16, 0.6, 0.4, 3, 0.055); } put(x, y + 8, z, at, 0, 0, 0, 0.35, c, -130 * k, 0, 1); flush(); },
      /** Comets that cross over the water, one after another. */
      comet(x, y, z, vx, vy, vz, k, c, delay) { put(x, y, z, T + 0.02 + (delay || 0), vx, vy, vz, 3, c, 7 * k, 14, 0.4, 0, 14, 0.05); flush(); },
      tick(dt) { if (LK.now === last) return; last = LK.now; T += dt; uT.value = T; const on = T < end + 0.2; if (m.visible !== on) m.visible = on; if (!on) return; m.material.uniforms.uDim.value = 1 - 0.55 * day(); const c = RJ.renderer.domElement; uH.value = c.height * 0.5 / Math.tan((RJ.camera.fov || 60) * 0.00873); if (T > 6000) { for (let i = 0; i < N; i++) A[i * FL + 3] -= T; end -= T; T = 0; uT.value = 0; mark(0, N - 1); } },
      clear() { end = T; } };
    return F;
  };
})(window.RJ);

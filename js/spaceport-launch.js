/* Jet City — Cape Halcyon, part 3: the launch. Countdown, ignition, ascent, staging, booster return and the roll-out of
 * the next rocket, with everything seen, heard and felt along the way. Free Flight only; purely local (nothing is sent
 * to other players). Key "," or the button on the mission clock starts it, ";" switches the watch camera.
 *
 * Drawing: two pools of lit smoke billboards (pad cloud, trail) simulated on the CPU and drawn as one instanced mesh
 * each, one instanced mesh for every flame, one for every glow, one vapour cone. Pools never grow, nothing is allocated
 * per frame, and all shaders are compiled with the spaceport itself (SP.launchWarm), never at ignition. Beyond the main
 * camera's range the effects move to the far-horizon layer, so a launch is visible from 100 km and more.
 * Sound: synthesised layers through the game's effects bus; delayed by distance (the changing delay also gives the
 * Doppler shift), dulled by distance and panned to the rocket. */
(function (RJ) {
  "use strict";
  const SP = RJ.spaceport; if (!SP || !SP._ || !window.THREE) return;
  const Q = SP._, { hash, lerp, clamp, smooth, canvas } = Q, { X0, Z0, ROT, E, DECK, BASE, RH, TW, VAB } = SP.K, R = SP.R, U = SP.U, NM = SP.near;
  const TAU = Math.PI * 2, V3 = RJ.V3, UP = V3(0, 1, 0), rnd = Math.random;
  const L = (SP.launch = { phase: "ready", T: -999, count: 0, hold: false, watch: false, ui: null, launches: 0, dirty: true });
  const START = -26, SEP = 76, STAGE = 106, GONE = 196, LAND = 236, END = 262; // mission clock marks, seconds
  if (RJ.DEFAULT_KEYS) { if (!RJ.DEFAULT_KEYS.launch) RJ.DEFAULT_KEYS.launch = ","; if (!RJ.DEFAULT_KEYS.watchcam) RJ.DEFAULT_KEYS.watchcam = ";"; }
  if (RJ.ACTION_NAMES) { RJ.ACTION_NAMES.launch = RJ.ACTION_NAMES.launch || "Spaceport: start or cancel the rocket launch"; RJ.ACTION_NAMES.watchcam = RJ.ACTION_NAMES.watchcam || "Spaceport: watch the rocket (camera)"; }
  if (RJ.settings && RJ.settings.keys) { if (!RJ.settings.keys.launch) RJ.settings.keys.launch = ","; if (!RJ.settings.keys.watchcam) RJ.settings.keys.watchcam = ";"; }

  /* ======================= trajectory: height, downrange, speed and tilt by the clock ======================= */
  const DT = 0.25, NT = 1 + GONE / DT, tb = new Float32Array(NT * 4); // height, downrange, speed, angle from vertical
  (function () {
    let y = 0, x = 0, v = 0;
    for (let i = 0; i < NT; i++) {
      const t = i * DT, a = t < 16 ? lerp(2.4, 6.5, t / 16) : t < 44 ? lerp(6.5, 13, (t - 16) / 28) : t < SEP ? lerp(12, 21, (t - 44) / (SEP - 44)) : t < STAGE - 3 ? lerp(15, 26, (t - SEP) / 27) : t < STAGE + 3 ? 1 : lerp(17, 38, (t - STAGE - 3) / 90);
      const g = 1.22 * Math.pow(smooth(17, 190, t), 0.82); // gravity turn, starts once the tower is clear
      tb[i * 4] = y; tb[i * 4 + 1] = x; tb[i * 4 + 2] = v; tb[i * 4 + 3] = g; v += a * DT; y += v * Math.cos(g) * DT; x += v * Math.sin(g) * DT;
    }
  })();
  const S = { y: 0, x: 0, v: 0, g: 0 };
  function traj(t) { const f = clamp(t / DT, 0, NT - 1.001), i = f | 0, k = f - i, o = i * 4; S.y = lerp(tb[o], tb[o + 4], k); S.x = lerp(tb[o + 1], tb[o + 5], k); S.v = lerp(tb[o + 2], tb[o + 6], k); S.g = lerp(tb[o + 3], tb[o + 7], k); return S; }
  SP.traj = traj;
  // downrange heads out to sea over the pad's left shoulder, clear of the assembly building
  const DR = -2.45, DX = Math.sin(ROT + DR), DZ = Math.cos(ROT + DR), AXT = V3(DZ, 0, -DX);
  const RP = V3(), RQ = new THREE.Quaternion(), RD = V3(0, 1, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V3(), _v2 = V3(), _v3 = V3(), _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _s1 = V3(1, 1, 1);
  const wl = (x, y, z, o) => SP.toWorld(x, y, z, o);

  /* ======================= shaders ======================= */
  const HAZE = "uniform vec4 fogParams; uniform vec3 fogCol; vec3 lHaze(vec3 w){ vec3 d = w - cameraPosition; float l = length(d), Hs = max(fogParams.y, 1.0), e0 = exp(-max(cameraPosition.y, 0.0) / Hs), e1 = exp(-max(w.y, 0.0) / Hs), k = abs(d.y) > 1.0 ? (e0 - e1) * Hs / d.y : e0; float q = smoothstep(14000.0, 90000.0, length(d.xz)) * 0.5 * exp(-max(w.y, 0.0) / 7000.0); return clamp(max(1.0 - exp(-fogParams.x * l * l / (l + fogParams.w + 1.0) * max(k, 0.0) * vec3(0.8, 0.96, 1.3)), vec3(q)), 0.0, 0.94) * (1.0 - 0.55 * smoothstep(3000.0, 14000.0, w.y)); }";
  const CLAMPZ = "gl_Position.z = min(gl_Position.z, gl_Position.w * 0.99999);";
  const NOISE = "float nh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float nv(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(nh(i), nh(i + vec2(1, 0)), f.x), mix(nh(i + vec2(0, 1)), nh(i + vec2(1, 1)), f.x), f.y); }";
  const LU = { fogParams: null, fogCol: { value: new THREE.Color() }, uSunV: { value: V3() }, uUpV: { value: V3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uSunE: { value: 30 }, uFireV: { value: V3() }, uFireI: { value: 0 }, uFireC: U.uFireC, uFlood: U.uFlood, uT: { value: 0 }, uTex: { value: null }, uFwd: { value: 0 } };
  const quadGeo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
  function inst(n, defs) { const g = quadGeo(); for (const k in defs) { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * defs[k]), defs[k]); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(V3(), 1e9); return g; }
  function fxMesh(g, m, name, order) { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.name = "launch:" + name; o.renderOrder = order; o.layers.set(RJ.LATE); o.visible = false; return o; }

  /** Billow atlas: 2 × 2 cauliflower puffs. RG = normal, B = crevice shade, A = density. */
  async function billows() {
    const n = 256, [c, g] = canvas(n * 2); let seed = 77; const Rn = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let p = 0; p < 4; p++) {
      const H = new Float32Array(n * n), im = g.createImageData(n, n), d = im.data, S = [];
      for (let i = 0; i < 74; i++) { const big = i < 9, a = Rn() * TAU, r = Math.sqrt(Rn()) * (big ? 0.3 : 0.62), s = big ? 0.24 + Rn() * 0.14 : 0.07 + Rn() * 0.13; if (r + s > 0.9) continue; S.push([Math.cos(a) * r, Math.sin(a) * r, s, Math.sqrt(Math.max(0, 0.5 - r * r)) * 0.55 + Rn() * 0.1]); }
      for (const [sx, sy, r, z] of S) { const x0 = Math.max(0, ((sx - r + 1) / 2 * n) | 0), x1 = Math.min(n - 1, ((sx + r + 1) / 2 * n) | 0), y0 = Math.max(0, ((sy - r + 1) / 2 * n) | 0), y1 = Math.min(n - 1, ((sy + r + 1) / 2 * n) | 0); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const u = (x + 0.5) / n * 2 - 1 - sx, v = (y + 0.5) / n * 2 - 1 - sy, q = r * r - u * u - v * v; if (q > 0) { const h = z + Math.sqrt(q); if (h > H[y * n + x]) H[y * n + x] = h; } } }
      const nz = (x, y, f) => { const X = x * f, Y = y * f, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v), h = (a, b) => hash(a, b, p * 7 + 3); return lerp(lerp(h(i, j), h(i + 1, j), su), lerp(h(i, j + 1), h(i + 1, j + 1), su), sv); };
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] += (nz(x, y, 0.07) - 0.5) * 0.05 + (nz(x, y, 0.17) - 0.5) * 0.026;
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const i = y * n + x, X = Math.min(n - 1, x + 2), Xm = Math.max(0, x - 2), Y = Math.min(n - 1, y + 2), Ym = Math.max(0, y - 2), dx = (H[y * n + X] - H[y * n + Xm]) * n / 8, dy = (H[Y * n + x] - H[Ym * n + x]) * n / 8, k = 1 / Math.hypot(dx, dy, 1), u = (x + 0.5) / n * 2 - 1, v = (y + 0.5) / n * 2 - 1, rr = Math.hypot(u, v);
        const sph = Math.sqrt(Math.max(0.02, 1 - rr * rr)), nx = -dx * k * 0.72 + u * 0.5, ny = -dy * k * 0.72 + v * 0.5; let av = 0; for (const [ox, oy] of [[-7, 0], [7, 0], [0, -7], [0, 7]]) av += H[clamp(y + oy, 0, n - 1) * n + clamp(x + ox, 0, n - 1)]; const cav = clamp(0.62 + (H[i] - av / 4) * 5, 0, 1);
        const o = ((n - 1 - y) * n + x) * 4, a = smooth(0.03, 0.62, H[i]) * smooth(0.97, 0.55, rr + (nz(x, y, 0.045) - 0.5) * 0.34); void sph; d[o] = 127.5 + clamp(nx, -1, 1) * 127; d[o + 1] = 127.5 + clamp(ny, -1, 1) * 127; d[o + 2] = cav * 255; d[o + 3] = clamp(a, 0, 1) * 255;
      }
      const t = new Uint8Array(d.length); t.set(d); ATLAS.push(t); await Q.pause();
    }
    void c; const D = new Uint8Array(n * 2 * n * 2 * 4); for (let p = 0; p < 4; p++) for (let y = 0; y < n; y++) D.set(ATLAS[p].subarray(y * n * 4, (y + 1) * n * 4), (((p >> 1) * n + y) * n * 2 + (p & 1) * n) * 4); ATLAS.length = 0;
    const t = new THREE.DataTexture(D, n * 2, n * 2, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; // straight data: canvas alpha would premultiply the normals
  }
  const ATLAS = [];

  function smokeMaterial() {
    return new THREE.ShaderMaterial({ uniforms: LU, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      vertexShader: ["attribute vec3 iP; attribute vec4 iA; attribute vec4 iB; varying vec2 vUv; varying vec4 vA; varying vec4 vB; varying vec2 vRot; varying vec3 vLf; varying vec3 vHz; varying vec3 vSun; varying float vGy; varying vec2 vK2; varying float vFl; uniform float uFlood;",
        "uniform vec3 uUpV; uniform vec3 uFireV; uniform float uFireI; uniform float uSunE; uniform vec3 uSunC;", RJ.world.GLSL_CURVE, HAZE,
        "void main(){ vec4 mv = modelViewMatrix * vec4(iP, 1.0); vec3 w = (modelMatrix * vec4(iP, 1.0)).xyz; float s = iA.x, dist = length(mv.xyz); vLf = uFireV - mv.xyz; float d2 = dot(vLf, vLf); vLf = vLf * inversesqrt(d2 + 1.0) ; vB = iB; vB.y = iB.y; float fi = uFireI / (d2 * 0.55 + s * s * 0.35 + 24000.0); vLf *= min(fi, 3.4); vFl = uFlood * 0.3 * (1.0 - smoothstep(250.0, 1100.0, length(iP)));",
        "  float c = cos(iA.y), n = sin(iA.y); vRot = vec2(c, n); vec2 k = position.xy; vec3 off = vec3(mat2(c, n, -n, c) * k * s, 0.0); vGy = (iP.y + dot(off, uUpV)) / s; mv.xyz = rjCurve(mv.xyz) + off; gl_Position = projectionMatrix * mv; " + CLAMPZ,
        "  float t = floor(iA.w * 4.0); vUv = (k * 0.5 + 0.5) * 0.496 + 0.002 + vec2(mod(t, 2.0), floor(t * 0.5)) * 0.5; vA = iA; vK2 = k; vA.z *= smoothstep(0.25, 1.1, dist / s); vHz = lHaze(w);",
        // the sun reaches high smoke after it has set below: that is what lights a trail at dusk
        "  float e = uSunE + 57.3 * sqrt(max(w.y, 0.0) * 3.14e-7); float lo = smoothstep(9.0, 0.0, e); vSun = uSunC * smoothstep(-1.2, 2.2, e) * mix(vec3(1.0), vec3(1.0, 0.56, 0.3), lo);",
        "  if (vA.z < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }"].join("\n"),
      fragmentShader: ["varying vec2 vUv; varying vec4 vA; varying vec4 vB; varying vec2 vRot; varying vec3 vLf; varying vec3 vHz; varying vec3 vSun; varying float vGy; varying vec2 vK2; varying float vFl; uniform sampler2D uTex; uniform vec3 uSunV; uniform vec3 uUpV; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uFireC; uniform vec3 fogCol; uniform float uFwd;",
        "void main(){ vec4 t = texture2D(uTex, vUv); vec2 q2 = vK2 * 0.17 + 0.25 + 0.5 * vec2(step(0.5, fract(vA.w * 7.0)), step(0.5, fract(vA.w * 13.0))) + (vA.w - 0.5) * 0.12; vec4 t2 = texture2D(uTex, q2); float a = smoothstep(0.08, 0.95, t.a * (0.5 + 0.75 * t2.b)) * vA.z; a *= smoothstep(-0.12, 0.34, vGy + (t.b - 0.5) * 0.25); if (a < 0.004) discard; t.b = mix(t.b, t2.b, 0.4); vec2 n2 = (t.rg * 2.0 - 1.0) * 0.66 + (t2.rg * 2.0 - 1.0) * 0.36; n2 = vec2(vRot.x * n2.x - vRot.y * n2.y, vRot.y * n2.x + vRot.x * n2.y); vec3 N = normalize(vec3(n2, sqrt(max(0.05, 1.0 - dot(n2, n2)))));",
        "  float dn = dot(N, uSunV), dif = smoothstep(-0.95, 1.0, dn); float crev = 0.66 + 0.34 * t.b; vec3 alb = mix(vec3(0.93, 0.93, 0.94), vec3(0.6, 0.57, 0.54), vB.z);",
        "  float edge = 1.0 - smoothstep(0.1, 0.85, t.a); vec3 c = alb * (vSun * ((dif * 0.98 + 0.06) * (1.0 - 0.5 * vB.y) + edge * uFwd * 0.9 + 0.3 * uFwd) + mix(uGnd, uSky, 0.5 + 0.5 * dot(N, uUpV)) * 1.35 * (1.0 - 0.25 * vB.y)) * crev;",
        "  c += alb * vec3(0.8, 0.88, 1.0) * vFl * (0.45 + 0.55 * N.y) * crev; float li = length(vLf); if (li > 0.001) { float fd = dot(N, vLf / li); c += alb * uFireC * li * (0.28 + 0.72 * smoothstep(-0.6, 0.9, fd)) * crev; }",
        "  float h = vB.x; vec3 em = vec3(0.0); if (h > 0.003) { float q = clamp(h * (0.55 + 0.9 * t.b), 0.0, 1.3); em = vec3(5.0, 1.05, 0.1) * q * q + vec3(3.4, 2.2, 0.8) * q * q * q * q; }",
        "  c = mix(c, fogCol, vHz); gl_FragColor = vec4((c + em * (1.0 - vHz.y)) * a, a * (1.0 - 0.55 * min(h, 1.0))); }"].join("\n") });
  }
  function flameMaterial() {
    return new THREE.ShaderMaterial({ uniforms: LU, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: ["attribute vec3 iP; attribute vec4 iD; attribute vec4 iQ; varying vec3 vK; varying vec4 vQ; varying vec2 vS; varying vec3 vHz;", RJ.world.GLSL_CURVE, HAZE, // iD: direction, length · iQ: radius, strength, expansion, seed
        "void main(){ float y = position.y * 0.5 + 0.5, r = iQ.x, W = r * (1.75 + iQ.z * 7.0) + 0.6; vec4 a = modelViewMatrix * vec4(iP, 1.0); vec3 d = (modelViewMatrix * vec4(iD.xyz, 0.0)).xyz; vec3 p = a.xyz + d * (y * (iD.w + r * 1.2) - r * 1.2 * 0.5); vec3 s = cross(d, normalize(a.xyz)); float sl = length(s); s = sl > 0.05 ? s / sl : vec3(1.0, 0.0, 0.0);",
        "  vS = vec2(sl, iD.w / r); p += s * position.x * W; vK = vec3(position.x * W / r, y * (iD.w + r * 1.2) / r - 0.6, y); vQ = iQ; vHz = lHaze((modelMatrix * vec4(iP, 1.0)).xyz); gl_Position = projectionMatrix * vec4(rjCurve(p), 1.0); " + CLAMPZ + " }"].join("\n"),
      fragmentShader: ["varying vec3 vK; varying vec4 vQ; varying vec2 vS; varying vec3 vHz; uniform float uT;", NOISE,
        "void main(){ float e = vQ.z, v = vK.y, y = clamp(v / vS.y, 0.0, 1.0), u = abs(vK.x), sp = 26.0 / (1.0 + vQ.x * 0.06); if (v < -0.5) discard;",
        "  float n = nv(vec2(vK.x * 2.1 + vQ.w * 9.0, v * 0.8 - uT * sp)) * 0.6 + nv(vec2(vK.x * 5.0 - vQ.w * 5.0, v * 1.9 - uT * sp * 1.7)) * 0.4; float R = 0.86 + 0.5 * y + e * 6.2 * pow(y, 0.55); float q = u / (R * (0.78 + 0.46 * n * (0.35 + y)));",
        "  float body = exp(-q * q * 2.4), core = exp(-u * u / (R * R) * 7.5), fall = pow(1.0 - y, 1.25 + e) * smoothstep(-0.5, 0.05, v), X = v / 3.1, dm = pow(0.5 + 0.5 * cos(6.2832 * (X - 0.55)), 7.0) * exp(-v * 0.075) * exp(-u * u * 5.5) * (1.0 - smoothstep(0.02, 0.35, e));",
        "  vec3 hot = vec3(8.5, 5.0, 2.1), mid = vec3(5.6, 1.45, 0.2), cold = vec3(0.55, 0.62, 1.0); vec3 c = mix(mid, cold * 1.4, smoothstep(0.12, 0.7, e)) * body * (0.55 + 0.75 * n) + hot * core * exp(-y * (2.2 + e * 5.0)) * (0.75 + 0.4 * n) + vec3(9.0, 8.0, 7.0) * dm;",
        "  float side = smoothstep(0.03, 0.4, vS.x); gl_FragColor = vec4(c * fall * vQ.y * (0.25 + 0.75 * side) * (1.0 - vHz), 1.0); }"].join("\n") });
  }
  function glowMaterial() {
    return new THREE.ShaderMaterial({ uniforms: Object.assign({ uPx: { value: 0.001 } }, LU), transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: ["attribute vec3 iP; attribute vec4 iC; attribute vec2 iM; varying vec2 vU; varying vec3 vC; varying float vM; uniform float uPx;", RJ.world.GLSL_CURVE, HAZE, // iC: colour, size · iM: smallest size in pixels, kind (0 glow, 1 flat pool of light)
        "void main(){ vU = position.xy; vM = iM.y; vec4 mv = modelViewMatrix * vec4(iP, 1.0); float d = length(mv.xyz), s = max(iC.w, d * uPx * iM.x); vC = iC.rgb * (1.0 - 0.8 * lHaze((modelMatrix * vec4(iP, 1.0)).xyz)); if (iM.y > 0.5) { mv = modelViewMatrix * vec4(iP + vec3(position.x, 0.0, position.y) * iC.w, 1.0); mv.xyz = rjCurve(mv.xyz); } else { mv.xyz = rjCurve(mv.xyz); mv.xyz *= 1.0 - min(0.4, 60.0 / d); mv.xy += position.xy * s; } gl_Position = projectionMatrix * mv; " + CLAMPZ + " }"].join("\n"),
      fragmentShader: "varying vec2 vU; varying vec3 vC; varying float vM; void main(){ float r = length(vU); if (r > 1.0) discard; float a = vM > 0.5 ? pow(1.0 - r, 2.2) : exp(-r * r * 8.0) * 0.3 + exp(-r * r * 110.0) * 0.8 + 0.05 * exp(-abs(vU.y) * 42.0) * (1.0 - abs(vU.x)); gl_FragColor = vec4(vC * a * (1.0 - r), 1.0); }" });
  }
  function coneMaterial() { // vapour round the shoulders at transonic speed
    return new THREE.ShaderMaterial({ uniforms: Object.assign({ uK: { value: 0 } }, LU), transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: "varying vec3 vN; varying vec3 vP; varying vec2 vU; " + RJ.world.GLSL_CURVE + " void main(){ vU = uv; vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.0); vP = mv.xyz; mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; " + CLAMPZ + " }",
      fragmentShader: "varying vec3 vN; varying vec3 vP; varying vec2 vU; uniform float uK; uniform float uT; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uSunV; " + NOISE + " void main(){ float n = nv(vec2(vU.x * 40.0, vU.y * 3.0 - uT * 5.0)) * 0.6 + nv(vec2(vU.x * 110.0, vU.y * 9.0 - uT * 11.0)) * 0.4; float f = 1.0 - abs(dot(normalize(vN), normalize(vP))); float a = uK * smoothstep(0.0, 0.18, vU.y) * pow(1.0 - vU.y, 1.3) * (0.25 + 0.75 * n) * (0.4 + 0.8 * f); gl_FragColor = vec4((uSunC * (0.6 + 0.4 * abs(dot(normalize(vN), uSunV))) + uSky) * 0.85, clamp(a, 0.0, 0.85)); }" });
  }

  /* ======================= pools ======================= */
  class Puffs { // positions are relative to the pad in world axes; y above the island
    constructor(n, name, mat) { this.n = n; this.name = name; this.d = new Float32Array(n * 16); this.head = 0; this.live = 0; this.key = new Float64Array(n); this.g = inst(n, { iP: 3, iA: 4, iB: 4 }); this.mesh = fxMesh(this.g, mat, name, 4); this.skip = 0; }
    // slots: 0-2 position, 3-5 velocity, 6 size, 7 growth, 8 rotation, 9 age, 10 life, 11 heat, 12 opacity, 13 seed, 14 spin/kind, 15 depth in the cloud
    add(x, y, z, vx, vy, vz, size, grow, life, heat, op, kind, occ) { const d = this.d, o = this.head * 16; this.head = (this.head + 1) % this.n; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = vx; d[o + 4] = vy; d[o + 5] = vz; d[o + 6] = size; d[o + 7] = grow; d[o + 8] = rnd() * TAU; d[o + 9] = 0; d[o + 10] = life; d[o + 11] = heat; d[o + 12] = op; d[o + 13] = rnd() * 0.999; d[o + 14] = kind; d[o + 15] = occ; }
    clear() { this.d.fill(0); this.live = 0; this.mesh.visible = false; this.g.instanceCount = 0; }
    step(dt, wind) {
      const d = this.d; let live = 0;
      for (let i = 0; i < this.n; i++) {
        const o = i * 16; if (d[o + 10] <= 0) continue; const age = (d[o + 9] += dt); if (age >= d[o + 10]) { d[o + 10] = 0; continue; } live++; const k = d[o + 14];
        if (k === 2) { d[o + 4] -= 9.8 * dt; d[o] += d[o + 3] * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += d[o + 5] * dt; if (d[o + 1] < 1) d[o + 10] = 0; continue; } // sparks fall
        const dr = Math.exp(-dt * (k === 1 ? 1.1 : k === 3 ? 0.9 : 0.24)), y = d[o + 1]; d[o + 3] *= dr; d[o + 5] *= dr; d[o + 4] = d[o + 4] * dr;
        const a = y / 1000, sh = 0.35 + Math.min(a, 14) * 0.75, tw = a * 0.33, c = Math.cos(tw), s = Math.sin(tw), wx = (wind.x * c - wind.z * s) * sh, wz = (wind.x * s + wind.z * c) * sh, f = smooth(1, 9, age); // the wind turns and strengthens with height
        d[o] += (d[o + 3] + wx * f) * dt; d[o + 1] += d[o + 4] * dt; d[o + 2] += (d[o + 5] + wz * f) * dt; if (k === 0) { d[o + 4] += (y < 900 ? 1.5 : 0) * dt * smooth(2, 12, age); if (d[o + 1] < d[o + 6] * 0.3) { d[o + 1] += (d[o + 6] * 0.3 - d[o + 1]) * Math.min(1, dt * 2.5); } }
        d[o + 6] += d[o + 7] * dt; d[o + 7] *= Math.exp(-dt * (k === 1 || k === 3 ? 0.35 : 0.075)); d[o + 8] += (d[o + 13] - 0.5) * 0.12 * dt * (1 + 5 * Math.exp(-age)); if (d[o + 11] > 0) d[o + 11] *= Math.exp(-dt * (k === 1 ? 5 : 1.55)); if (d[o + 11] < 0.004) d[o + 11] = 0;
      }
      this.live = live; return live;
    }
    /** Sort back to front and write the instance buffers. */
    draw(cam, scale) {
      const m = this.mesh; if (!this.live) { m.visible = false; this.g.instanceCount = 0; return; } const d = this.d, K = this.key, cx = cam.position.x - X0, cy = cam.position.y - E, cz = cam.position.z - Z0; let n = 0;
      for (let i = 0; i < this.n; i++) { const o = i * 16; if (d[o + 10] <= 0 || (scale < 1 && d[o + 13] * 7.31 % 1 > scale)) continue; const D = Math.hypot(d[o] - cx, d[o + 1] - cy, d[o + 2] - cz); K[n++] = -Math.round(D * 4) * 4096 - i; }
      const V = n === K.length ? K : (this.subs || (this.subs = [])), A = V === K ? K : (V[n] || (V[n] = K.subarray(0, n))); A.sort(); const P = this.g.attributes.iP.array, a = this.g.attributes.iA.array, b = this.g.attributes.iB.array, op = scale < 1 ? Math.min(1.35, 1 / Math.sqrt(scale)) : 1;
      for (let j = 0; j < n; j++) { const k = -A[j], i = k % 4096, o = i * 16, t = d[o + 9] / d[o + 10], kd = d[o + 14], fin = kd === 2 ? 1 : smooth(0, kd === 1 ? 0.7 : 0.35, d[o + 9]); P[j * 3] = d[o]; P[j * 3 + 1] = d[o + 1]; P[j * 3 + 2] = d[o + 2]; a[j * 4] = d[o + 6]; a[j * 4 + 1] = d[o + 8]; a[j * 4 + 2] = Math.min(1, d[o + 12] * op) * fin * (1 - smooth(kd === 1 ? 0.25 : 0.45, 1, t)); a[j * 4 + 3] = d[o + 13]; b[j * 4] = d[o + 11]; b[j * 4 + 1] = d[o + 15]; b[j * 4 + 2] = kd === 4 ? 0.75 : kd === 0 ? 0.22 : 0; b[j * 4 + 3] = kd; }
      this.g.instanceCount = n; for (const q of ["iP", "iA", "iB"]) { const at = this.g.attributes[q]; if (at.clearUpdateRanges) { at.clearUpdateRanges(); at.addUpdateRange(0, n * at.itemSize); } else at.updateRange.count = n * at.itemSize; at.needsUpdate = true; } m.visible = n > 0;
    }
  }
  const NF = 96, NG = 14; let F = null; // F: the effect meshes
  let nf = 0, ng = 0, ns = 0;
  function flame(x, y, z, dx, dy, dz, len, r, k, e, seed) { if (nf >= NF || k <= 0.003) return; const g = F.fl.geometry.attributes, i = nf++; g.iP.array[i * 3] = x; g.iP.array[i * 3 + 1] = y; g.iP.array[i * 3 + 2] = z; const d = g.iD.array, q = g.iQ.array; d[i * 4] = dx; d[i * 4 + 1] = dy; d[i * 4 + 2] = dz; d[i * 4 + 3] = len; q[i * 4] = r; q[i * 4 + 1] = k; q[i * 4 + 2] = e; q[i * 4 + 3] = seed; }
  function sea(x, y, z, r, g, b, size) { ns = 1; const a = F.sea.geometry.attributes; const p = a.iP.array, c = a.iC.array; p[0] = x; p[1] = y; p[2] = z; c[0] = r; c[1] = g; c[2] = b; c[3] = size; a.iM.array[1] = 1; } // light on the water: drawn before the smoke, so the smoke covers it
  function glow(x, y, z, r, g, b, size, px, kind) { if (ng >= NG) return; const a = F.gl.geometry.attributes, i = ng++; a.iP.array[i * 3] = x; a.iP.array[i * 3 + 1] = y; a.iP.array[i * 3 + 2] = z; const c = a.iC.array; c[i * 4] = r; c[i * 4 + 1] = g; c[i * 4 + 2] = b; c[i * 4 + 3] = size; a.iM.array[i * 2] = px; a.iM.array[i * 2 + 1] = kind || 0; }
  async function makeFx() {
    if (F) return F; LU.fogParams = { value: RJ.world.atmo.params }; LU.uTex.value = await billows(); const q = RJ.settings.quality, big = q === "high" || q === "ultra", small = q === "low", f = {}, sm = smokeMaterial();
    f.pad = new Puffs(small ? 420 : big ? 1100 : 720, "pad-smoke", sm); f.trail = new Puffs(small ? 260 : big ? 560 : 420, "trail", sm);
    f.fl = fxMesh(inst(NF, { iP: 3, iD: 4, iQ: 4 }), flameMaterial(), "flames", 5); f.gl = fxMesh(inst(NG, { iP: 3, iC: 4, iM: 2 }), glowMaterial(), "glows", 6); f.sea = fxMesh(inst(1, { iP: 3, iC: 4, iM: 2 }), f.gl.material, "sea-light", 3);
    const b = new THREE.CylinderGeometry(1, 1, 1, 48, 6, true), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const t = 0.5 - p.getY(i), r = lerp(22, 74, Math.pow(t, 0.7)); p.setXYZ(i, p.getX(i) * r, -t * 120, p.getZ(i) * r); } { const u = b.attributes.uv; for (let i = 0; i < u.count; i++) u.setY(i, 1 - u.getY(i)); } b.computeVertexNormals(); f.cone = fxMesh(b, coneMaterial(), "vapour-cone", 5);
    f.all = [f.sea, f.pad.mesh, f.trail.mesh, f.fl, f.gl, f.cone]; for (const m of f.all) { if (m !== f.cone) m.position.set(X0, E, Z0); m.updateMatrixWorld(true); RJ.world.scene.add(m); }
    // the returned boosters: their own instances of the light booster model, with landing legs
    const NMb = NM.lod[1].boost, grp = new THREE.Group(); grp.name = "launch:returned"; for (const c of NMb.children) { const m = new THREE.InstancedMesh(c.geometry, c.material, c === NM.lod[1].be ? 28 : 4); m.frustumCulled = false; m.userData.eng = c === NM.lod[1].be; grp.add(m); }
    Q.begin(); for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * TAU + 0.4, s = Math.sin(a), c = Math.cos(a), P = (r, y, o) => [s * r + c * o, y, c * r - s * o]; for (const o of [-1, 1]) Q.beam("steel", P(15, 26, o * 4), P(33, -9, 0), 1.7, [0.16, 0.17, 0.19]); Q.beam("steel", P(15, 58, 0), P(33, -9, 0), 1.9, [0.2, 0.21, 0.23]); Q.at(s * 33, -10.5, c * 33, 0, () => Q.cyl("steel", 0, 0, 0, 5, 1.6, 12, [0.2, 0.2, 0.21])); }
    const lg = new THREE.InstancedMesh(Q.G.steel.geo(), SP.mats().steel, 4); lg.frustumCulled = false; grp.add(lg); grp.visible = false; RJ.world.scene.add(grp); f.ret = grp;
    F = f; L.fx = f; return f;
  }
  SP.launchWarm = async function () { await makeFx(); const A = [...F.all, F.ret]; for (const m of A) await SP.warm(m); L.prime = 3; };
  /** The first frames with the spaceport loaded draw every effect once with nothing in it, so no shader is left for ignition. */
  function prime() { L.prime--; for (const m of F.all) { m.visible = true; if (m.geometry.isInstancedBufferGeometry && !(m.geometry.instanceCount >= 1)) m.geometry.instanceCount = 1; } }

  /* ======================= sound ======================= */
  const AU = () => RJ.audio; let SN = null;
  function sound() {
    const A = AU(), c = A && A.ctx; if (!c || !A.sfxBus || !A.white || !A.brown) return null; if (SN && SN.c === c) return SN;
    const G = (v) => { const g = c.createGain(); g.gain.value = v; return g; }, FL = (t, f, q) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; if (q) b.Q.value = q; return b; }, src = (b, r) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = r || 1; s.start(0, rnd() * Math.min(1, b.duration * 0.5)); return s; };
    const out = c.createDynamicsCompressor(); out.threshold.value = -9; out.knee.value = 8; out.ratio.value = 6; out.attack.value = 0.004; out.release.value = 0.22; const vol = G(1); out.connect(vol).connect(A.sfxBus);
    const chain = () => { const inp = G(1), dl = c.createDelay(3), lp = FL("lowpass", 16000), lp2 = FL("lowpass", 16000), g = G(0), p = c.createStereoPanner ? c.createStereoPanner() : null; inp.connect(dl).connect(lp).connect(lp2).connect(g); if (p) g.connect(p).connect(out); else g.connect(out); return { inp, dl, lp, lp2, g, p }; };
    const rk = chain(), pad = chain(), N = { c, out, vol, rk, pad };
    // roar: sub-bass, body, tearing mid with slow random swell, crackle (sharp-fronted pulses in clusters)
    const b1 = src(A.brown, 0.5), b2 = src(A.brown, 1), w1 = src(A.white, 0.8), w2 = src(A.white, 1); N.sub = G(0); N.body = G(0); N.mid = G(0); N.crk = G(0); b1.connect(FL("lowpass", 62, 0.9)).connect(N.sub).connect(rk.inp); b2.connect(FL("lowpass", 240, 0.5)).connect(N.body).connect(rk.inp);
    const am = G(0.6), amd = G(1.5); w1.connect(FL("bandpass", 520, 0.45)).connect(am).connect(N.mid).connect(rk.inp); src(A.brown, 0.06).connect(FL("lowpass", 9)).connect(amd).connect(am.gain);
    const n = c.sampleRate * 5, buf = c.createBuffer(1, n, c.sampleRate), D = buf.getChannelData(0); for (let i = 0, t = 0; t < n; i++) { t += (0.0015 + Math.pow(rnd(), 3) * 0.05) * c.sampleRate | 0; const a = (0.15 + Math.pow(rnd(), 3)) * (rnd() < 0.85 ? 1 : 1.6), len = (0.0012 + rnd() * 0.005) * c.sampleRate | 0; for (let k = 0; k < len && t + k < n; k++) D[t + k] += a * (1 - 2.1 * k / len) * Math.exp(-k / len * 1.4); } let mx = 0; for (let i = 0; i < n; i++) mx = Math.max(mx, Math.abs(D[i])); for (let i = 0; i < n; i++) D[i] /= mx; src(buf, 1).connect(FL("highpass", 180)).connect(N.crk).connect(rk.inp);
    // pad: venting hiss, warning siren through a horn, pump whine
    N.hiss = G(0); w2.connect(FL("highpass", 2600)).connect(FL("lowpass", 9000)).connect(N.hiss).connect(pad.inp); N.sir = G(0); const o = c.createOscillator(), o2 = c.createOscillator(), lf = c.createOscillator(), lg = G(170), hn = FL("bandpass", 900, 0.8); o.type = "sawtooth"; o2.type = "square"; o.frequency.value = 520; o2.frequency.value = 523; lf.frequency.value = 0.32; lf.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); o.connect(hn); o2.connect(hn); hn.connect(N.sir).connect(pad.inp); o.start(); o2.start(); lf.start();
    N.whine = G(0); const wo = c.createOscillator(); wo.type = "triangle"; wo.frequency.value = 200; wo.connect(N.whine).connect(pad.inp); wo.start(); N.wo = wo; SN = L.snd = N; return N;
  }
  const setP = (p, v, tc) => { if (Number.isFinite(v)) p.setTargetAtTime(v, SN.c.currentTime, tc || 0.08); };
  /** Short sounds: kind boom (crack and thump), clank, tone. at: "rk" or "pad" chain (delay, distance and direction come with it). */
  function shot(kind, k, at) {
    if (!SN || L.quiet) return; const c = SN.c, t = c.currentTime + 0.01, inp = SN[at || "rk"].inp, env = (g, a, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(a, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); };
    if (kind === "tone") { const o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.value = k; o.connect(g).connect(inp); env(g, 0.5, 0.32); o.start(t); o.stop(t + 0.4); return; }
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = AU().white; f.type = "lowpass"; f.frequency.setValueAtTime(kind === "clank" ? 3800 : 5200, t); f.frequency.exponentialRampToValueAtTime(kind === "clank" ? 500 : 70, t + (kind === "clank" ? 0.4 : 1.6)); s.connect(f).connect(g).connect(inp); env(g, k * 2.2, kind === "clank" ? 0.6 : 2.2); s.start(t, rnd()); s.stop(t + 2.6);
    const o = c.createOscillator(), h = c.createGain(); o.frequency.setValueAtTime(kind === "clank" ? 180 : 95, t); o.frequency.exponentialRampToValueAtTime(kind === "clank" ? 70 : 24, t + 0.7); o.connect(h).connect(inp); env(h, k * 1.6, kind === "clank" ? 0.4 : 1.5); o.start(t); o.stop(t + 1.8);
  }
  const _r = V3();
  function place(ch, x, y, z, cam, ref) { // distance, delay, dullness and direction of one chain
    const dx = x - cam.position.x, dy = y - cam.position.y, dz = z - cam.position.z, d = Math.hypot(dx, dy, dz), pit = AU()._inPit ? 0.72 : 1; _r.set(1, 0, 0).applyQuaternion(cam.quaternion); const pan = clamp((dx * _r.x + dy * _r.y + dz * _r.z) / Math.max(d, 1), -1, 1) * smooth(20, 400, d) * 0.88;
    const g = ref / (1 + d / 1700), f = clamp(17000 / (1 + Math.pow(d / 900, 1.15)), 120, 17000) * (AU()._inPit ? 0.4 : 1); setP(ch.g.gain, g * pit, 0.12); setP(ch.lp.frequency, f, 0.15); setP(ch.lp2.frequency, Math.min(20000, f * 1.7), 0.15); setP(ch.dl.delayTime, Math.min(2.6, d / 340), 0.25); if (ch.p) setP(ch.p.pan, pan, 0.08); return d;
  }
  function mix(cam) {
    const on = L.phase !== "ready" || L.dist < 6000, s = on ? sound() : SN; if (!s) return; if (!on || L.quiet) { if (s.on) { for (const k of ["sub", "body", "mid", "crk", "hiss", "sir", "whine"]) setP(s[k].gain, 0, 0.3); s.on = false; } return; } s.on = true;
    const T = L.T, count = L.phase === "count", P = L.sndP || RP; L.sndD = place(s.rk, P.x, P.y, P.z, cam, 1.5); wl(0, DECK + 20, 0, _v); place(s.pad, _v.x, _v.y, _v.z, cam, 1.1);
    const k = L.power, thin = Math.exp(-Math.max(0, P.y - 9000) / 14000); // thinner air carries less
    setP(s.sub.gain, k * 5.2 * thin, 0.12); setP(s.body.gain, k * 2.6 * thin, 0.1); setP(s.mid.gain, k * 0.85 * thin, 0.08); setP(s.crk.gain, k * 1.25 * smooth(-1, 3, T) * thin, 0.2); setP(s.hiss.gain, L.vent * 0.13 + (count && T > -12 ? 0.22 : 0) * smooth(-12, -9, T), 0.3); setP(s.sir.gain, count && !L.hold && T < -11.5 ? 0.3 : 0, 0.25); setP(s.whine.gain, count ? 0.12 * smooth(-7, -3.2, T) : 0, 0.2); if (count) setP(s.wo.frequency, 160 + 900 * smooth(-7, -2.6, T), 0.1);
  }
  function say(text, pri, o) { if (L.quiet || L.dist > 40000) return; if (RJ.companion && RJ.companion.say) RJ.companion.say(text, pri == null ? 2 : pri, Object.assign({ speaker: "Launch Control", male: true }, o)); }
  const WORDS = ["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
  function number(n) { // the last ten seconds: spoken one by one when the browser can speak, always with a tone at the pad
    shot("tone", n ? 880 : 1320, "pad"); if (L.quiet || L.dist > 25000) return; const s = RJ.settings; if (s.muted || s.voiceVol === 0 || s.master === 0) return; try { const ss = window.speechSynthesis; if (!ss || typeof SpeechSynthesisUtterance !== "function" || ss.speaking) return; const u = new SpeechSynthesisUtterance(WORDS[n]); u.rate = 1.25; u.pitch = 0.85; u.volume = clamp((s.voiceVol == null ? 1 : s.voiceVol) * (s.master == null ? 1 : s.master) * (1 - L.dist / 40000), 0.1, 1); u.lang = "en-US"; ss.speak(u); } catch (e) { /* tones and the clock carry the count */ }
  }

  /* ======================= clock panel ======================= */
  function panel() {
    if (L.ui) return L.ui; const st = document.createElement("style"); st.textContent = "#sp-ui{position:fixed;left:14px;top:86px;z-index:24;width:196px;font:600 12px/1.35 var(--mono,ui-monospace,monospace);color:#eaf2f6;background:rgba(9,18,26,.72);border-left:3px solid #e2571e;border-radius:4px;padding:8px 10px;display:none;pointer-events:auto;user-select:none;-webkit-user-select:none}#sp-ui.on{display:block}#sp-ui .h{display:flex;justify-content:space-between;align-items:center;letter-spacing:.06em;color:#9fb6c2}#sp-ui .x{all:unset;cursor:pointer;padding:2px 8px;margin:-4px -6px 0 0;font-size:15px;color:#9fb6c2}#sp-ui .t{font-size:27px;line-height:1.15;font-variant-numeric:tabular-nums;color:#fff}#sp-ui .p{min-height:1.35em}#sp-ui .d{display:flex;justify-content:space-between;color:#9fb6c2;font-variant-numeric:tabular-nums}#sp-ui .b{display:flex;gap:6px;margin-top:7px}#sp-ui .b button{all:unset;box-sizing:border-box;flex:1;text-align:center;cursor:pointer;padding:9px 4px;border-radius:3px;background:rgba(255,255,255,.12);color:#fff}#sp-ui .b button.go{background:#d24d17}#sp-ui button:focus-visible{outline:2px solid #fff}@media (max-height:480px){#sp-ui{top:52px}}"; document.head.appendChild(st);
    const el = document.createElement("div"); el.id = "sp-ui"; el.innerHTML = '<div class="h"><span>HALCYON</span><button class="x" aria-label="Hide the mission clock">×</button></div><div class="t"></div><div class="p"></div><div class="d"><span class="a"></span><span class="s"></span></div><div class="b"><button class="go"></button><button class="w"></button></div>'; document.body.appendChild(el);
    const $ = (s) => el.querySelector(s), tap = (b, f) => b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); f(); }); tap($(".x"), () => { L.hidden = true; }); tap($(".go"), () => SP.press()); tap($(".w"), () => SP.watch(!L.watch)); return (L.ui = { el, t: $(".t"), p: $(".p"), a: $(".a"), s: $(".s"), go: $(".go"), w: $(".w"), k: {} });
  }
  const put = (u, k, v, e) => { if (u.k[k] !== v) { u.k[k] = v; e.textContent = v; } };
  const keyL = (a) => (RJ.keyLabel && RJ.settings.keys[a] ? RJ.keyLabel(RJ.settings.keys[a]) : a === "launch" ? "," : ";");
  function phaseText() { const T = L.T; if (L.phase === "ready") return "Ready on the pad"; if (L.phase === "roll") return L.rt < 9 ? "Bay doors opening" : L.rt < 84 ? "Next rocket rolling out" : L.rt < 97 ? "Lowering onto the mount" : "Connecting the arms"; if (L.phase === "cool") return "Pad cooling down"; if (L.hold) return "Hold"; return T < -22 ? "Launch sequence start" : T < -14 ? "Crew arm away" : T < -8 ? "Arms and deluge" : T < -3.2 ? "Engine chill" : T < 0 ? "Ignition" : T < 15 ? "Lift-off" : T < 38 ? "Tower clear, rolling" : T < 52 ? "Maximum pressure" : T < SEP ? "Climbing" : T < SEP + 8 ? "Boosters away" : T < STAGE - 3 ? "Core stage" : T < STAGE + 4 ? "Stage separation" : T < GONE ? "Upper stage" : T < LAND + 8 ? "Boosters returning" : "Boosters down"; }
  function ui(active) {
    const near = L.dist < 15000 && L.phase === "ready", busy = L.phase !== "ready" && (L.dist < 60000 || L.watch), show = active && !L.hidden && (near || busy); if (!show && !L.ui) return; const u = panel(); if (u.on !== show) { u.on = show; u.el.classList.toggle("on", show); } if (!show) return; const T = L.T, m = Math.floor(Math.abs(T) / 60), s = Math.abs(T) % 60;
    put(u, "t", L.phase === "ready" ? "T−00:26" : L.phase === "roll" ? "ROLL-OUT" : (T < 0 ? "T−" : "T+") + String(m).padStart(2, "0") + ":" + String(Math.floor(T < 0 ? Math.ceil(s) % 60 : s)).padStart(2, "0"), u.t); put(u, "p", phaseText(), u.p); const fly = L.phase === "flight" && T > 0 && T < GONE; put(u, "a", fly ? (S.y < 10000 ? Math.round(S.y / 10) * 10 + " m" : (S.y / 1000).toFixed(1) + " km") : near ? (L.dist / 1000).toFixed(1) + " km away" : "", u.a); put(u, "s", fly ? Math.round(S.v * 3.6 / 10) * 10 + " km/h" : "", u.s);
    const can = L.phase === "ready" || (L.phase === "count" && T < -3.4) || L.phase === "cool"; put(u, "go", (L.phase === "ready" ? "LAUNCH" : L.phase === "count" ? "CANCEL" : L.phase === "cool" ? "ROLL OUT" : "") + (can ? " [" + keyL("launch") + "]" : ""), u.go); u.go.style.display = can ? "" : "none"; put(u, "w", (L.watch ? "MY JET" : "WATCH") + " [" + keyL("watchcam") + "]", u.w);
  }

  /* ======================= sequence ======================= */
  SP.armK = [0, 0, 0, 0, 0]; const armT = [0, 0, 0, 0, 0], ARM_AT = [-15, -12.5, -10, -7, -22];
  SP.press = function () { if (!usable()) return false; if (L.phase === "ready") return SP.start(); if (L.phase === "count" && L.T < -3.4) return SP.cancel(); if (L.phase === "cool") { rollOut(); return true; } return false; };
  const usable = () => { const m = RJ.game && RJ.game.mode; return !!(m && RJ.state.mode === "playing" && m.constructor && !m.spectator && free(m)); };
  const free = (m) => m.kind === "free" || (RJ.modes && RJ.modes.FreeFlight && m instanceof RJ.modes.FreeFlight);
  SP.start = function () { if (L.phase !== "ready" || !SP.lm || SP.lm.state !== 2) return false; L.phase = "count"; L.T = START; L.hold = false; L.hidden = false; L.evt = 0; L.num = 11; L.launches++; if (F.ret.visible) { F.ret.visible = false; L.landed = 0; } sound(); say("Attention, all stations. Halcyon launch sequence has started. Clear the pad.", 3); return true; };
  SP.cancel = function () { if (L.phase !== "count") return false; L.phase = "ready"; L.T = -999; armT.fill(0); say("Launch is cancelled. Halcyon is safe on the pad.", 3); return true; };
  function rollOut() { L.phase = "roll"; L.rt = 0; L.power = 0; say("The next Halcyon is leaving the assembly building."); }
  /** Back to a fresh rocket on the pad (new game, or for tests). */
  SP.resetLaunch = function () { L.phase = "ready"; L.T = -999; L.power = 0; L.landed = 0; L.sndP = null; armT.fill(0); SP.armK.fill(0); L.rt = 0; U.uHot.value = 0; U.uFire.value.w = 0; if (F) { F.pad.clear(); F.trail.clear(); F.ret.visible = false; for (const m of F.all) m.visible = false; } if (L.watch) SP.watch(false); lightOff(); L.dirty = true; };
  const EVT = [ // things that happen once at a mark
    [-22, () => shot("clank", 0.5, "pad")], [-19.5, () => say("T minus twenty. Crew access arm is away.")], [-15, () => shot("clank", 0.5, "pad")], [-12, () => { shot("clank", 0.6, "pad"); }], [-7, () => shot("clank", 0.4, "pad")],
    [-3.2, () => { shot("boom", 0.7); L.flash = 0.35; }], [-2.2, () => shot("boom", 0.8)], [-1.5, () => { shot("boom", 1); L.flash = 0.6; }], [0, () => { shot("clank", 1, "pad"); shot("boom", 0.9); RJ.emit && 0; }], [3, () => say("Lift-off! Lift-off of Halcyon.", 3)], [17, () => say("Tower clear. Roll programme.")], [44, () => say("Maximum dynamic pressure.")],
    [SEP, () => { shot("boom", 0.8); L.sepFx = 1; say("Boosters away, all four."); }], [STAGE - 2.6, () => { shot("boom", 0.5); }], [STAGE, () => { shot("boom", 0.6); L.flash2 = 1; }], [STAGE + 4, () => say("Stage separation. Upper stage is burning.")], [GONE - 6, () => say("Halcyon is on its way to orbit. Boosters are coming home.")], [LAND - 28, () => { shot("boom", 1.1); }], [LAND - 27.4, () => shot("boom", 1)], [LAND + 10, () => say("All boosters are down. Beautiful work, everyone.")]];
  function power(T) { return T < -3.2 ? 0 : T < 0 ? 0.32 * smooth(-3.2, -2.2, T) + 0.68 * smooth(-1.6, -0.4, T) : T < SEP - 2 ? 1 : T < SEP ? lerp(1, 0.55, (T - SEP + 2) / 2) : T < STAGE - 3 ? 0.5 : T < STAGE + 2.4 ? 0.5 * smooth(STAGE - 2.4, STAGE - 3.2, T) : T < GONE ? 0.26 * smooth(STAGE + 2.4, STAGE + 3.4, T) * (1 - smooth(GONE - 14, GONE, T)) : 0; }
  function lightOff() { if (!L.lit) return; const l = RJ.fx && RJ.fx.light; if (l) { l.distance = 700; l.intensity = 0; } L.lit = false; }
  const ease = (t) => t * t * t * (t * (6 * t - 15) + 10), W0 = { x: 4, z: 2 };

  /** One slice of simulation: the clock, moving parts, emission. */
  function sim(dt, cam) {
    if (L.phase === "count" && !L.hold) L.T += dt; else if (L.phase === "flight" || L.phase === "cool") L.T += dt; const T = L.T;
    if (L.phase === "count") { for (let i = 0; i < 5; i++) if (T > ARM_AT[i]) armT[i] = 1; const n = Math.ceil(-T); if (T > -10.02 && n < L.num && n >= 0) { L.num = n; number(n); } if (T >= 0) L.phase = "flight"; }
    if (L.phase === "count" || L.phase === "flight" || L.phase === "cool") while (L.evt < EVT.length && T >= EVT[L.evt][0]) EVT[L.evt++][1]();
    if (L.phase === "flight" && T > GONE + 2) L.phase = "cool"; if (L.phase === "cool" && T > END + 40) rollOut();
    for (let i = 0; i < 5; i++) { const s = dt / (i === 4 ? 9 : 5), d = armT[i] - SP.armK[i]; SP.armK[i] += clamp(d, -s * 0.6, s); }
    L.power = L.phase === "count" || L.phase === "flight" ? power(T) : 0;
    if (L.phase === "roll") { L.rt += dt; if (L.rt > 97) armT.fill(0); if (L.rt > 118) { L.phase = "ready"; L.T = -999; say("Halcyon is on the pad and ready to launch."); } }
    U.uHot.value = L.power > 0.3 && T < 9 ? Math.min(1, U.uHot.value + dt * 0.5) : U.uHot.value * Math.exp(-dt / 26); if (U.uHot.value < 0.003) U.uHot.value = 0; L.flash = Math.max(0, (L.flash || 0) - dt * 1.3); L.flash2 = Math.max(0, (L.flash2 || 0) - dt * 0.9); L.sepFx = Math.max(0, (L.sepFx || 0) - dt * 1.2);
    emit(dt, cam);
  }
  /** Where the rocket is: RP = engine plane (world), RQ = attitude, RD = nose direction. */
  function pose() {
    L.show = true; _q.setFromAxisAngle(UP, ROT); if (L.phase === "flight" || L.phase === "cool") { const T = L.T, s = traj(Math.max(0, T)), sh = 0; RP.set(X0 + DX * s.x + sh, E + BASE + s.y, Z0 + DZ * s.x); _q2.setFromAxisAngle(AXT, s.g); RQ.copy(_q2).multiply(_q); _q2.setFromAxisAngle(UP, -0.785 * smooth(15, 31, T)); RQ.multiply(_q2); L.show = T < GONE; }
    else if (L.phase === "roll") { const c = crawl(); wl(0, c.y + 16, c.z + 8 + c.f, RP); RQ.copy(_q); L.show = L.rt > 0.5; } else { wl(0, BASE, 0, RP); RQ.copy(_q); } RD.set(0, 1, 0).applyQuaternion(RQ);
  }
  const CR = { z: 0, y: 0, f: 0, back: 0, door: 0 };
  function crawl() { // carrier along the crawlerway: out of the bay, up the ramp, rocket slid onto the mount, home again
    const t = L.phase === "roll" ? L.rt : -1, a = VAB.z - 40, b = -130, go = t < 0 ? 0 : ease(clamp((t - 9) / 75, 0, 1)) , slide = ease(clamp((t - 85) / 11, 0, 1)), ret = t < 0 ? 0 : ease(clamp((t - 101) / 60, 0, 1)); CR.door = t < 0 ? 0 : smooth(0, 9, t) * (1 - smooth(112, 118, t)); CR.z = lerp(a, b, go); if (t > 101) CR.z = lerp(b, b - 620, clamp((t - 101) / 17, 0, 1) ** 2); void ret; const y = clamp((CR.z + 560) / 345, 0, 1); CR.y = DECK * (y * y * (3 - 2 * y) * 0.12 + y * 0.88); CR.f = 122 * slide; return CR;
  }
  // smoke amounts per second are spread over frames, so any frame rate gives the same cloud
  let accP = 0, accR = 0, accV = 0, accT = 0, lastY = 0; const cR = Math.cos(ROT), sR = Math.sin(ROT);
  const lx = (x, z) => x * cR + z * sR, lz = (x, z) => -x * sR + z * cR; // local direction → world axes
  function emit(dt, cam) {
    if (!F) return; const T = L.T, k = L.power, near = L.dist < 70000, P = F.pad, r2 = () => rnd() + rnd() - 1; if (!near && !L.watch && L.phase !== "flight") return; const full = P.n / 720;
    // venting: wisps from the tank vents by day and night, more during the count, plus the arms letting go
    const standing = L.phase === "ready" || (L.phase === "count" && T < -1) ? 1 : L.phase === "roll" && L.rt > 97 ? 0.5 : 0; L.vent = standing * (L.phase === "count" ? 1 + 2.5 * smooth(-18, -6, T) : 0.8);
    if (standing && L.dist < 9000) { accV += dt * 5 * L.vent; while (accV > 1) { accV--; const i = (rnd() * 6) | 0, h = [128, 226, 152, 343, 392, 262][i], a = [0.6, 2.2, 3.9, 5.4, 1.1, 4.6][i], r = i > 2 && i < 5 ? 23 : 25, sx = Math.sin(a), cz = Math.cos(a); P.add(lx(sx * r, cz * r), BASE + h, lz(sx * r, cz * r), lx(sx, cz) * (7 + rnd() * 5), -1.5 - rnd() * 3, lz(sx, cz) * (7 + rnd() * 5), 3 + rnd() * 3, 5, 5 + rnd() * 4, 0, 0.5, 1, 0); } }
    if (L.phase === "count" && L.dist < 30000) {
      if (T > -8.5 && T < -2.4) { accR += dt * 16; while (accR > 1) { accR--; const a = rnd() * TAU, r = 18 + rnd() * 40; P.add(lx(Math.sin(a) * r, Math.cos(a) * r), BASE - 2, lz(Math.sin(a) * r, Math.cos(a) * r), lx(Math.sin(a), Math.cos(a)) * 14, -9, lz(Math.sin(a), Math.cos(a)) * 14, 7 + rnd() * 6, 9, 7, 0, 0.42, 3, 0.1); } } // chilled engines pour cold vapour
      if (T > -12) { accT += dt * 26 * smooth(-12, -9, T); while (accT > 1) { accT--; const s = rnd() < 0.5 ? -1 : 1, z = -60 + rnd() * 130; P.add(lx(s * 98, z), DECK + 19, lz(s * 98, z), lx(-s * 26, 0) + r2() * 4, 5 - rnd() * 4, lz(-s * 26, 0) + r2() * 4, 5, 8, 3.2, 0, 0.3, 3, 0); } } // deluge
      if (T > -6.4 && T < -2.6) for (let i = 0; i < 2 && rnd() < dt * 70; i++) { const s = rnd() < 0.5 ? -1 : 1, z = r2() * 40; P.add(lx(s * 60, z), BASE + 2, lz(s * 60, z), lx(-s * (30 + rnd() * 26), r2() * 12), 8 + rnd() * 8, lz(-s * (30 + rnd() * 26), r2() * 12), 0.9 + rnd() * 1.1, 0, 1.1, 1.25, 1, 2, 0); } // igniter sparks
    }
    const h = L.phase === "flight" ? RP.y - E - BASE : 0;
    if (k > 0.02 && T < SEP) {
      const pad = k * (1 - smooth(500, 1500, h)); // the jet still strikes the pad: out through the trench, and over the rim
      if (pad > 0.01) { accP += dt * 52 * pad * full; while (accP > 1) { accP--; const tr = rnd() < lerp(0.74, 0.3, smooth(60, 420, h)), v = (tr ? 44 + 330 * Math.pow(rnd(), 0.8) : 30 + 200 * Math.pow(rnd(), 0.85)) * (0.45 + 0.55 * k); if (tr) { const f = r2() * 0.42, sx = Math.sin(f), cz = Math.cos(f); P.add(lx(r2() * 46, 120), 14 + rnd() * 16, lz(r2() * 46, 120), lx(sx, cz) * v, 6 + rnd() * 26, lz(sx, cz) * v, 20 + rnd() * 20, 10 + v * 0.034 + rnd() * 8, 62 + rnd() * 50, 0.85 + rnd() * 0.3, 0.8, 0, rnd() * 0.65); } else { const a = rnd() * TAU, sx = Math.sin(a), cz = Math.cos(a), r = 74 + rnd() * 30; P.add(lx(sx * r, cz * r), DECK + 10 + rnd() * 14, lz(sx * r, cz * r), lx(sx, cz) * v, 8 + rnd() * 24, lz(sx, cz) * v, 20 + rnd() * 20, 10 + v * 0.036 + rnd() * 8, 58 + rnd() * 50, 0.5 + rnd() * 0.3, 0.78, 0, rnd() * 0.6); } } }
      if (pad > 0.3 && T < 6) for (let i = 0; i < 2 && rnd() < dt * 50; i++) { const f = r2() * 0.5; P.add(lx(r2() * 40, 130), 20, lz(r2() * 40, 130), lx(Math.sin(f), Math.cos(f)) * (120 + rnd() * 160), 30 + rnd() * 70, lz(Math.sin(f), Math.cos(f)) * (120 + rnd() * 160), 1.6 + rnd() * 2, 0, 4.5, 1.2, 1, 2, 0); }
      // dust ring racing out over the ground
      if (pad > 0.6 && T > -1 && T < 2.2 && rnd() < dt * 40) { const a = rnd() * TAU, sx = Math.sin(a), cz = Math.cos(a); P.add(lx(sx, cz) * 300, 8, lz(sx, cz) * 300, lx(sx, cz) * 260, 1, lz(sx, cz) * 260, 34, 24, 17 + rnd() * 9, 0, 0.42, 4, 0.2); }
    }
    // trail, laid by distance flown so it never breaks up at speed
    if (L.phase === "flight" && T > 0.4 && T < STAGE - 3) {
      const y = RP.y - E, D = traj(T); let gap = (34 + y * 0.0085) * 420 / F.trail.n; if (lastY > D.y) lastY = 0; const flown = D.y + D.x; if (L.flown == null || L.flown > flown) L.flown = flown; let m = 0;
      while (flown - L.flown > gap && m++ < 12) { L.flown += gap; const b = flown - L.flown, r = 30 + y * 0.0052, thin = 1 - smooth(30000, 62000, y), off = Math.min(300, 40 + (RP.y - E - BASE) * 0.5) + b; if (y - off * RD.y < 20) continue; const a = rnd() * TAU, q = rnd() * r * 0.5; F.trail.add(RP.x - X0 - RD.x * off + Math.cos(a) * q, y - RD.y * off, RP.z - Z0 - RD.z * off + Math.sin(a) * q, Math.cos(a) * r * 0.1, -14 * thin, Math.sin(a) * r * 0.1, r * (1.35 + rnd() * 0.5), 4.6 + r * 0.075, 175 + rnd() * 70, 0.95 * (1 - smooth(4000, 16000, y)), 0.9 * thin * (0.75 + rnd() * 0.25), 5, rnd() * 0.5); }
    } else if (L.phase !== "flight") L.flown = null;
    if (L.sepFx > 0.6 && T < SEP + 0.5) for (let i = 0; i < 2; i++) F.trail.add(RP.x - X0 + RD.x * 230 + r2() * 60, RP.y - E + RD.y * 230 + r2() * 40, RP.z - Z0 + RD.z * 230 + r2() * 60, RD.x * S.v * 0.8, RD.y * S.v * 0.8, RD.z * S.v * 0.8, 30, 60, 3.5, 0.5, 0.35, 3, 0);
    // boosters: braking burn dust on the landing field
    for (let i = 0; i < 4; i++) { const t = LAND + i * 2.6 - T; if ((L.phase === "flight" || L.phase === "cool") && t > -0.5 && t < 5.5 && rnd() < dt * 15) { const a = rnd() * TAU, z = SP.LZ[i], v = 40 + rnd() * 60; P.add(lx(z[0], z[1]), 8, lz(z[0], z[1]), Math.cos(a) * v, 3, Math.sin(a) * v, 14, 14, 16 + rnd() * 10, 0.12, 0.6, 0, 0.3); } }
    // the pad steams for minutes afterwards
    if ((L.phase === "cool" || (L.phase === "flight" && T > 30)) && L.dist < 9000) { accR += dt * 5 * (1 - smooth(60, 300, T)); while (accR > 1) { accR--; P.add(lx(r2() * 60, 40 + r2() * 90), 20 + rnd() * 26, lz(r2() * 60, 40 + r2() * 90), r2() * 3, 6 + rnd() * 5, r2() * 3, 9 + rnd() * 8, 5, 12 + rnd() * 6, 0, 0.3, 0, 0); } }
  }

  /** Returning boosters: height above the landing pad and burn strength, by seconds to touchdown. */
  function descent(t, o) { const B = 15, a = 17; if (t <= 0) { o.h = 0; o.k = 0; o.x = 0; o.v = 0; return o; } o.v = a * Math.min(t, B); o.h = t < B ? 0.5 * a * t * t : 0.5 * a * B * B + a * B * (t - B) + 1.6 * (t - B) * (t - B); o.k = t < B ? smooth(B, B - 0.7, t) * smooth(0, 0.35, t) : 0; o.x = 1600 * Math.pow(smooth(4, 42, t), 1.6); return o; }
  const BO = { h: 0, k: 0, x: 0, v: 0 };
  function boosters(cam) {
    const T = L.T, air = (L.phase === "flight" || L.phase === "cool") && T > LAND - 40, G = F.ret; G.visible = (air || L.landed > 0) && L.dist < 11000; L.sndP = null; if (!air && !L.landed) return; let best = 1e9;
    for (let i = 0; i < 4; i++) { const t = air ? LAND + i * 2.6 - T : 0, o = descent(t, BO), z = SP.LZ[i], dir = 2.2 + i * 0.5; if (t <= 0 && air) L.landed = Math.max(L.landed, i + 1); const y = o.h + 14, tilt = 0.16 * smooth(5, 16, t); wl(z[0] + Math.sin(dir) * o.x, y, z[1] + Math.cos(dir) * o.x, _v); _q.setFromEuler(E3.set(Math.cos(dir) * tilt, i * 1.3 + ROT, -Math.sin(dir) * tilt)); _m.compose(_v, _q, _s1); for (const m of G.children) { if (m.userData.eng) { for (let e = 0; e < 7; e++) { const q = SP.ENG_BOOST[e]; _m2.makeRotationY(e * 1.7).setPosition(q[0], 0, q[1]).premultiply(_m); m.setMatrixAt(i * 7 + e, _m2); } } else m.setMatrixAt(i, _m); m.instanceMatrix.needsUpdate = true; }
      if (air && t < 40 && t > 0) { const X = _v.x - X0, Y = _v.y - E, Z = _v.z - Z0; if (o.k > 0) { const len = Math.min(120, Math.max(16, Y + 6)); flame(X, Y, Z, 0, -1, 0, len, 9, o.k * 0.9, 0.02, i * 0.23); glow(X, Y - 10, Z, 5 * o.k, 2.6 * o.k, 0.9 * o.k, 120, 3); if (t < best) { best = t; L.sndP = (L.sP = L.sP || V3()).copy(_v); L.power = Math.max(L.power, 0.16 * o.k); fire(_v.x, _v.y - 20, _v.z, 0.12 * o.k); } } } }
  }
  const E3 = new THREE.Euler(0, 0, 0, "YXZ");
  function fire(x, y, z, k) { const f = U.uFire.value; if (f.w > k * 1e5) return; f.set(x, y, z, k * 1.9e5); }

  /** Everything drawn this frame. */
  function visuals(dt, cam, lm) {
    const W = RJ.world, T = L.T, k = L.power, near = lm.nearVis, night = U.uFlood.value; nf = ng = ns = 0; U.uFire.value.w = 0; const fl = 0.88 + 0.12 * Math.sin(T * 37) * Math.sin(T * 23.1) + 0.05 * Math.sin(T * 71);
    const px = RP.x - X0, py = RP.y - E, pz = RP.z - Z0, rd = cam.position.distanceTo(RP), camFar = W.camera ? W.camera.far : 11000; L.rd = rd;
    // moving parts of the pad
    if (NM.arms && near) for (let i = 0; i < 5; i++) { const g = NM.arms[i]; g.rotation.y = Q.TR + SP.ARMS[i].sw * ease(SP.armK[i]) * (L.power > 0.5 && L.T < 14 ? 1 + 0.004 * Math.sin(T * 40 + i) : 1); }
    if (NM.doors && near) { crawl(); for (let i = 0; i < NM.doors.length; i++) NM.doors[i].position.y = lerp(i * 62, 640 + (i % 2) * 3, CR.door > 0 ? smooth(0, 1, clamp(CR.door * 1.25 - (9 - i) * 0.025, 0, 1)) : 0); const mv = L.phase === "roll"; NM.crawler.visible = mv; NM.fork.visible = mv && L.rt < 118; if (mv) { NM.crawler.position.set(0, CR.y, CR.z); const back = L.rt > 97 ? smooth(97, 101, L.rt) : 0; NM.fork.position.set(0, CR.y + 16, CR.z + 8 + CR.f * (1 - back)); } for (const o of NM.doors) o.visible = true; }
    // the rocket: detailed, light or far model by distance; parts by phase
    const flyFar = rd > camFar * 0.8, R3 = NM.rocket, sep = L.phase === "flight" && T > SEP, st = L.phase === "flight" && T > STAGE;
    if (R3) { const vis = L.show && !flyFar && lm.state === 2; R3.visible = vis; if (vis) { R3.position.copy(RP); R3.quaternion.copy(RQ); if (L.phase === "count" && k > 0.1) R3.position.y += Math.sin(T * 60) * 0.05; const hi = rd < 2300; for (let q = 0; q < 2; q++) { const D = NM.lod[q], on = (q === 0) === hi; D.core.visible = on; D.boost.visible = on && !(sep && T > SEP + 16); D.up.visible = on; D.core.position.y = st ? -coreBack(T) : 0; D.core.rotation.x = st ? (T - STAGE) * 0.03 : 0; D.vac.visible = st || T > STAGE - 1; } if (sep || L.dirty) { SP.setBoosters(sep ? sepPose : null); L.dirty = sep; } } }
    const fr = lm.farRocket; if (fr) { const on = L.show && ((flyFar && (L.phase === "flight" || rd < 160000)) || lm.state !== 2) && rd < 260000; fr.visible = on; if (on) { fr.position.copy(RP); fr.quaternion.copy(RQ); lm.farParts[0].visible = !sep; lm.farParts[1].visible = sep && T < STAGE + 14; lm.farParts[1].position.y = st ? -coreBack(T) : 0; lm.farParts[2].visible = false; lm.farParts[3].visible = sep; const lay = flyFar ? W.BACK : 0; for (const m of lm.farParts) if (m.layers.mask !== 1 << lay) m.layers.set(lay); } }
    // flames
    const alt = py - BASE, ex = clamp(Math.pow(Math.max(0, alt - 2500) / 62000, 0.75), 0, 1);
    if (k > 0.004 && L.show) {
      const dn = _v.copy(RD).multiplyScalar(-1), upper = T > STAGE, A = (o) => _v2.set(o[0], 0, o[1]).applyQuaternion(RQ);
      if (!upper) {
        const kc = T < 0 ? smooth(-3.2, -2.3, T) : 1, kb = T < 0 ? smooth(-1.7, -0.8, T) : sep ? 0 : 1, full = Math.min(1, k * 1.4), toPad = alt < 900 && T < 40 ? (alt + BASE - 14) : 1e9, len = Math.min((T < 0 ? 70 : 330 + alt * 0.03) * (0.6 + 0.4 * full) * fl, toPad + 10);
        flame(px, py - 3, pz, dn.x, dn.y, dn.z, len * 1.1, 22, kc * 0.4 * fl, ex, 0.1); if (kb > 0) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; A([Math.sin(a) * R.BD, Math.cos(a) * R.BD]); flame(px + _v2.x, py + _v2.y - 3, pz + _v2.z, dn.x, dn.y, dn.z, len, 14, kb * 0.4 * fl, ex, 0.2 + i * 0.17); }
        if (rd < 5200) { for (let i = 0; i < 19; i++) { const kk = T < 0 ? smooth(-3.2 + i * 0.045, -2.7 + i * 0.045, T) : 1; if (kk <= 0) continue; const e = SP.ENG_CORE[i]; A(e); flame(px + _v2.x, py + _v2.y + 1.5, pz + _v2.z, dn.x, dn.y, dn.z, Math.min(62, len), 3.9, kk * 0.5, ex * 0.7, i * 0.37); } if (kb > 0) for (let b = 0; b < 4; b++) { const a = b / 4 * TAU, c = Math.cos(a), s = Math.sin(a); for (let i = 0; i < 7; i++) { const e = SP.ENG_BOOST[i]; A([s * R.BD + e[0] * c + e[1] * s, c * R.BD - e[0] * s + e[1] * c]); flame(px + _v2.x, py + _v2.y + 1.5, pz + _v2.z, dn.x, dn.y, dn.z, Math.min(62, len), 3.9, kb * 0.5, ex * 0.7, i * 0.31 + b); } } }
        // turned out to sea by the deflector: a river of fire along the trench
        const tr = k * (1 - smooth(140, 620, alt)); if (tr > 0.02) { const zx = lx(0, 1), zz = lz(0, 1); for (let i = -1; i <= 1; i++) { const f = i * 0.16; flame(lx(i * 30, 30), 13 + Math.abs(i) * 3, lz(i * 30, 30), lx(Math.sin(f), Math.cos(f)), 0.05, lz(Math.sin(f), Math.cos(f)), (520 - Math.abs(i) * 90) * fl * tr, 28, tr * 0.34, 0.06, 0.5 + i * 0.3); } void zx; void zz; glow(lx(0, 170), 40, lz(0, 170), (1.3 + 1.6 * night) * tr, (0.6 + 0.7 * night) * tr, 0.2 * tr, 560, 0); }
      } else { A([0, 0]); const o = R.INTER - 34; flame(px + RD.x * o, py + RD.y * o, pz + RD.z * o, dn.x, dn.y, dn.z, 900 * fl, 11.5, k * 2.4, Math.max(0.5, ex), 0.3); }
      const gb = k * fl, ox = upper ? R.INTER - 40 : -30, star = 1 - 0.6 * smooth(120, GONE, T), Gk = upper ? 1.8 : 1; const gz = lerp(0.22 + 0.3 * night, 1, smooth(2500, 16000, rd)) * gb * Gk * star; glow(px + RD.x * ox, py + RD.y * ox, pz + RD.z * ox, 7.0 * gz, 3.6 * gz, 1.3 * gz, (upper ? 260 : 460) * (0.6 + 0.4 * k) * (1 + ex), upper ? 9 * star : 7 + 9 * night); if (ex > 0.1 && T < GONE) glow(px - RD.x * 500, py - RD.y * 500, pz - RD.z * 500, 0.16 * ex * k, 0.2 * ex * k, 0.36 * ex * k * (1 + night), 2600 + 7000 * ex, 0); // the plume opening like a jellyfish in thin air
      const low = 1 - smooth(300, 5200, alt); if (low > 0.01) sea(px, 4 - E + 2, pz, 0.2 * k * low * (0.1 + night), 0.075 * k * low * (0.1 + night), 0.018 * k * low * (0.1 + night), 4200); fire(RP.x - RD.x * 45, RP.y - RD.y * 45, RP.z - RD.z * 45, k * fl * (upper ? 0.4 : 1));
    }
    if (L.flash2 > 0) glow(px + RD.x * (R.INTER - 10), py + RD.y * (R.INTER - 10), pz + RD.z * (R.INTER - 10), 14 * L.flash2, 12 * L.flash2, 10 * L.flash2, 700, 26 * L.flash2); if (L.sepFx > 0) glow(px + RD.x * 60, py + RD.y * 60, pz + RD.z * 60, 6 * L.sepFx, 5 * L.sepFx, 3.6 * L.sepFx, 420, 18 * L.sepFx);
    boosters(cam);
    // vapour cone, strongest just before maximum pressure
    const vk = L.phase === "flight" ? smooth(31, 37, T) * (1 - smooth(45, 52, T)) * (0.75 + 0.25 * Math.sin(T * 9)) : 0; F.cone.visible = vk > 0.01; if (F.cone.visible) { F.cone.material.uniforms.uK.value = vk * 1.1; F.cone.position.copy(RP).addScaledVector(RD, 306 + 5 * Math.sin(T * 5)); F.cone.quaternion.copy(RQ); }
    // light on everything else: terrain and jets through the game's own effects light, sky and sea through the ambient
    const f = U.uFire.value, l = RJ.fx && RJ.fx.light; if (f.w > 0 && l) { L.lit = true; RJ.fx.lightLevel = 0; l.position.set(f.x, Math.max(f.y, E + 90), f.z); l.distance = 6500; l.color.setRGB(1, 0.6, 0.3); l.intensity = 1.5 * (f.w / 1.9e5) * (0.35 + 0.65 * night); } else lightOff();
    if (f.w > 0 && W.hemi) W.hemi.intensity += 0.3 * night * (f.w / 1.9e5) * Math.exp(-rd / 9000);
    draw(dt, cam, rd, camFar);
  }
  const coreBack = (T) => { const t = T - STAGE; return 9 * t + 6 * t * t; };
  const sepPose = (i, m) => { const t = L.T - SEP, a = i / 4 * TAU, o = 7 * t + 2.2 * t * t, b = 5 * t * t; _m2.makeRotationFromEuler(E3.set(0.055 * t * t * 0.5 * Math.cos(0) + 0.05 * t, a, 0)); m.copy(_m2).setPosition(Math.sin(a) * (R.BD + o), -b, Math.cos(a) * (R.BD + o)); };
  function draw(dt, cam, rd, camFar) {
    const W = RJ.world, u = LU, S0 = W.atmo; u.uT.value = (u.uT.value + dt) % 600; u.fogCol.value.copy(W.scene.fog ? W.scene.fog.color : W.farMat.uniforms.fogCol.value); u.uUpV.value.set(0, 1, 0).transformDirection(cam.matrixWorldInverse); u.uSunV.value.set(S0.sunDir.x, S0.sunDir.y, S0.sunDir.z).transformDirection(cam.matrixWorldInverse); u.uSunE.value = W.sunElev; const day = smooth(-9, 9, W.sunElev), hi = smooth(2, 24, W.sunElev); u.uSunC.value.setRGB(1.02, lerp(0.86, 0.98, hi), lerp(0.7, 0.92, hi)).multiplyScalar(0.98); u.uSky.value.setRGB(0.34, 0.41, 0.54).multiplyScalar(0.035 + 0.965 * day).lerp(_c.copy(u.fogCol.value).multiplyScalar(0.55), 0.4); u.uGnd.value.setRGB(0.2, 0.22, 0.23).multiplyScalar(0.03 + 0.97 * day);
    _v.set(0, 0, -1).applyQuaternion(cam.quaternion); u.uFwd.value = Math.pow(Math.max(0, _v.x * S0.sunDir.x + _v.y * S0.sunDir.y + _v.z * S0.sunDir.z), 3) * 1.6; const f = U.uFire.value; u.uFireV.value.set(f.x, f.y, f.z).applyMatrix4(cam.matrixWorldInverse); u.uFireI.value = f.w * (0.7 + 2.3 * U.uFlood.value);
    F.gl.material.uniforms.uPx.value = 2 * Math.tan((cam.fov || 60) * Math.PI / 360) / Math.max(1, innerHeight) ;
    const thin = RJ.fx && RJ.fx.thin ? clamp(1 - RJ.fx.thin * 0.5, 0.45, 1) : 1, inside = L.dist < 900 ? 0.7 : 1; F.pad.draw(cam, thin * inside); F.trail.draw(cam, thin);
    for (const [m, n, ks] of FG()) { m.geometry.instanceCount = n; m.visible = n > 0; if (n) for (const q of ks) { const a = m.geometry.attributes[q]; if (a.clearUpdateRanges) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); } else a.updateRange.count = n * a.itemSize; a.needsUpdate = true; } }
    // past the main camera's range, draw behind the scene with the far terrain (keeps hills in front of it)
    const padFar = L.dist > camFar * 0.8, rFar = rd > camFar * 0.8; lay(F.pad.mesh, padFar); lay(F.trail.mesh, padFar && rFar); lay(F.fl, rFar && (padFar || L.T > 20)); lay(F.gl, rFar && (padFar || L.T > 20)); lay(F.cone, rFar); lay(F.sea, padFar);
  }
  let _fg = null; const FG = () => { if (!_fg) _fg = [[F.fl, 0, ["iP", "iD", "iQ"]], [F.gl, 0, ["iP", "iC", "iM"]], [F.sea, 0, ["iP", "iC", "iM"]]]; _fg[0][1] = nf; _fg[1][1] = ng; _fg[2][1] = ns; return _fg; }, _c = new THREE.Color(), lay = (m, far) => { const l = far ? RJ.world.BACK : RJ.LATE; if (m.layers.mask !== 1 << l) m.layers.set(l); };

  /* ======================= contact with the player ======================= */
  const PL = V3();
  SP.rocketSolid = function (p) {
    if (!L.show && L.phase !== "ready") return false; if (Math.abs(p.x - RP.x) > 620 || Math.abs(p.z - RP.z) > 620 || Math.abs(p.y - RP.y) > 640) return landedSolid(p); PL.set(p.x - RP.x, p.y - RP.y, p.z - RP.z).applyQuaternion(_q2.copy(RQ).invert()); const y = PL.y, r = Math.hypot(PL.x, PL.z), sep = L.phase === "flight" && L.T > SEP;
    if (y > (sep && L.T > STAGE ? R.INTER - 34 : 0) && y < RH && r < (y < R.INTER ? R.CR + 1.5 : y < R.SM_H + 40 ? 23 : y < R.SM_H + 76 ? 14 : 3)) return true; if (!sep && y > 0 && y < 285) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; if (Math.hypot(PL.x - Math.sin(a) * R.BD, PL.z - Math.cos(a) * R.BD) < R.BR + 1) return true; } return landedSolid(p);
  };
  function landedSolid(p) { if (!L.landed) return false; const q = SP.toLocal(p.x, p.z); if (p.y - E > 306) return false; for (let i = 0; i < L.landed; i++) if (Math.hypot(q[0] - SP.LZ[i][0], q[1] - SP.LZ[i][1]) < R.BR + 1) return true; return false; }
  const shake = (to) => { const c = RJ.view && RJ.view.cam; if (c && RJ.camKick && to > 0.02 && c.shake < to) RJ.camKick(to - c.shake); }; // holds a level, never piles up
  function effects(dt, cam) { // heat, blast and buffet
    const m = RJ.game.mode, pl = m && m.player, k = L.power; if (k < 0.03) return; const d = cam.position.distanceTo(RP), sh = k * clamp(1.15 / (1 + d / 900), 0, 1) * (L.T < 60 ? 1 : 0.5); if (!L.watch) shake(sh * 1.05); if (!pl || !pl.alive || L.T > GONE) return;
    PL.copy(pl.pos).sub(RP); const al = -PL.dot(RD), rr = Math.sqrt(Math.max(0, PL.lengthSq() - al * al)), w = 56 + Math.max(0, al) * 0.12; let heat = 0, buf = 0; if (al > -10 && al < 420 && rr < w) heat = 1.4 * (1 - al / 520); else if (al > 0 && al < 1500 && rr < w * 2.2) buf = 1 - al / 1500;
    const h = RP.y - E - BASE; if (h < 500) { const q = SP.toLocal(pl.pos.x, pl.pos.z), y = pl.pos.y - E; if (q[1] > 0 && q[1] < 520 && Math.abs(q[0]) < 50 + q[1] * 0.22 && y < 75) heat = Math.max(heat, 1.3); const D = Math.hypot(q[0], q[1]); if (D < 330 && y < 330) buf = Math.max(buf, 1.2 - D / 330); if (D < 1300 && y < 260) buf = Math.max(buf, 0.35); }
    if (heat > 0) { L.hurt = (L.hurt || 0) + dt * heat; if (L.hurt > 0.12) { const n = L.hurt * 150; L.hurt = 0; pl.damage ? pl.damage(n, null, "Rocket exhaust") : 0; } buf = Math.max(buf, 1.6); }
    if (buf > 0 && pl.state === "flying" && !L.watch) { const j = buf * dt * 60; pl.vel.x += (rnd() - 0.5) * j; pl.vel.y += (rnd() - 0.45) * j; pl.vel.z += (rnd() - 0.5) * j; shake(Math.min(1.3, buf * 0.8)); }
  }

  /* ======================= watch camera ======================= */
  const CP = V3(), CL = V3(), CV = V3(); let cs = 0;
  function clearAhead() { // the jet will be on its own: not with ground close below or a hillside just ahead
    const pl = RJ.game.mode.player; if (!pl || pl.state !== "flying") return true; for (let t = 0; t <= 9; t += 1) { const x = pl.pos.x + pl.vel.x * t, z = pl.pos.z + pl.vel.z * t, y = pl.pos.y + Math.min(0, pl.vel.y) * Math.min(t, 3); if (y < Math.max(RJ.world.ground(x, z), RJ.atlas.heightAt ? RJ.atlas.heightAt(x, z) || 0 : 0) + (t ? 90 : 60)) return false; } return true;
  }
  SP.watch = function (on) {
    if (on === L.watch) return; if (on && (!usable() || !SP.lm || SP.lm.state !== 2 || L.phase === "roll" && L.rt < 2)) return; if (on && !clearAhead()) { RJ.ui.flash("TOO LOW", "Climb clear of the ground, then watch", 1.6); return; } L.watch = !!on; L.alt = 0; L.ringOn = false; if (!on) { L.camOn = false; if (RJ.scriptCam) RJ.scriptCam(null); return; } cs = 0; L.camOn = true; RJ.ui.flash("WATCHING HALCYON", "Your jet circles on autopilot · " + keyL("watchcam") + " to return", 2);
    RJ.scriptCam((dt, op, oq) => watchCam(dt, op, oq), 1e9);
  };
  function watchCam(dt, op, oq) { // four shots: beach, tower side, long lens, chase
    const T = L.phase === "flight" || L.phase === "count" || L.phase === "cool" ? L.T : -99, land = T > LAND - 34 && T < END; let fov = 50, shot = land ? 5 : T < -4 ? 1 : T < 9 ? 2 : T < 34 ? 3 : 4; if (T >= GONE - 1 && !land) shot = 6; const cut = shot !== cs; cs = shot; const t = U.uTime.value;
    if (L.phase === "roll") { cs = shot = 7; wl(-420, 150, clamp(CR.z + 520, -1200, 260), CP); CL.copy(RP); CL.y += 190; fov = 62; }
    else if (shot === 1) { const a = 0.5 + t * 0.012; wl(Math.sin(a) * 760, 150 + 60 * Math.sin(t * 0.05), Math.cos(a) * 760, CP); wl(0, 300, 0, CL); fov = 54; }
    else if (shot === 2) { wl(430, 58, 520, CP); wl(0, 210, 0, CL); CL.y = Math.max(CL.y, RP.y + 150); fov = 58; }
    else if (shot === 3) { wl(1050, 60, 1250, CP); CL.copy(RP).addScaledVector(RD, 140); fov = clamp(2 * Math.atan(560 / CP.distanceTo(CL)) * 57.3, 9, 50); }
    else if (shot === 4) { const a = 0.6 + (T - 34) * 0.012, D = 1250 - 350 * smooth(34, 60, T) + 500 * smooth(SEP - 4, SEP + 4, T) - 700 * smooth(STAGE + 6, STAGE + 14, T) + 5200 * smooth(STAGE + 26, GONE, T); CP.copy(RP).addScaledVector(RD, 220); CP.x += Math.sin(a) * D; CP.z += Math.cos(a) * D; CP.y += -D * 0.16; CL.copy(RP).addScaledVector(RD, 190 + 160 * smooth(STAGE - 6, STAGE + 2, T)); fov = 46; }
    else if (shot === 5) { wl(1470, 34, 520, CP); const z = L.sndP; if (z && T < LAND) CL.lerp(_v.set(z.x, z.y + 120, z.z), cut ? 1 : Math.min(1, dt * 2.5)); else { wl(1470, 130, 0, _v); if (cut) CL.copy(_v); else CL.lerp(_v, Math.min(1, dt * 1.6)); } fov = 58; }
    else { wl(1300, 240, 1500, CP); wl(0, 260, 0, CL); fov = 50; }
    if (CP.y < RJ.world.ground(CP.x, CP.z) + 4) CP.y = RJ.world.ground(CP.x, CP.z) + 4; const j = L.power * 1.1 / (1 + CP.distanceTo(RP) / 700) * (shot === 4 ? 0.3 : 1); op.copy(CP); op.x += Math.sin(t * 61) * j; op.y += Math.sin(t * 53 + 1) * j; op.z += Math.sin(t * 47 + 2) * j; _m.lookAt(op, CL, UP); oq.setFromRotationMatrix(_m); void CV; return fov;
  }
  /** While the camera is away the jet looks after itself: level turn at a safe height; a firm stick movement takes it back. */
  const RING = new Float32Array(36); let ri = 0;
  function ringTop(p) { // highest ground within 7 km, four samples a frame
    const W = RJ.world, n = L.ringOn ? 4 : 36; L.ringOn = true; let m = -1e9; for (let k = 0; k < n; k++) { ri = (ri + 1) % 36; const a = (ri % 12) * 0.5236 + (ri / 12 | 0) * 0.2, r = [1200, 3400, 7000][ri / 12 | 0], x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; RING[ri] = Math.max(W.ground(x, z), RJ.atlas.heightAt ? RJ.atlas.heightAt(x, z) || 0 : 0); } for (let k = 0; k < 36; k++) m = Math.max(m, RING[k]); return m;
  }
  function mind(pl) {
    if (!L.watch || !pl || !pl.alive || pl.state !== "flying") return; const I = pl.input, W = RJ.world; if (Math.abs(I.pitch) > 0.4 || Math.abs(I.roll) > 0.4) { SP.watch(false); return; } if (RJ.nav && RJ.nav.auto) return; const F0 = pl.spec.flight, v = Math.max(pl.speed, 20); let g = 0; for (const t of [0, 1, 3, 6, 10, 16]) { const q = Math.min(v * t, 9000); g = Math.max(g, W.ground(pl.pos.x + pl.fwd.x * q, pl.pos.z + pl.fwd.z * q)); if (RJ.atlas.heightAt) g = Math.max(g, RJ.atlas.heightAt(pl.pos.x + pl.fwd.x * q, pl.pos.z + pl.fwd.z * q) || 0); } const dP = Math.hypot(pl.pos.x - X0, pl.pos.z - Z0), alt = Math.max(g + 700, ringTop(pl.pos) + 450, dP < 6000 ? E + 1300 : 0, L.alt || (L.alt = pl.pos.y)), low = pl.pos.y < g + 420;
    if (F0.model === "heli") { I.roll = 0; I.yaw = 0; I.pitch = 0; I.thrAbs = clamp(0.5 + (alt - pl.pos.y) * 0.012 - pl.vel.y * 0.05, 0.15, 1); return; } let away = Math.atan2(pl.pos.x - X0, -(pl.pos.z - Z0)) - Math.atan2(pl.fwd.x, -pl.fwd.z); away = Math.atan2(Math.sin(away), Math.cos(away)); const bank = low ? 0 : dP < 3500 ? clamp(away * 2, -0.9, 0.9) : dP > 11000 ? clamp((away > 0 ? away - Math.PI : away + Math.PI) * 2, -1.05, 1.05) : 0.7;
    I.roll = clamp((bank - pl.bank) * 2.2, -1, 1); const vs = clamp((alt - pl.pos.y) * 0.14, -0.12 * v, (pl.pos.y < g + 250 ? 0.6 : 0.34) * v * clamp((v - 90) / 60, 0.15, 1)); I.pitch = clamp((vs - pl.vel.y) / Math.max(25, v * 0.15) + Math.abs(pl.bank) * 0.25, -0.6, pl.pos.y < g + 250 ? 1 : 0.8); I.yaw = 0; I.brake = false; I.thrAbs = pl.pos.y < alt - 200 || v < 190 ? 1 : v > 240 ? 0.45 : 0.75; I.guns = false;
  }
  if (RJ.nav && RJ.nav.control) { const c0 = RJ.nav.control; RJ.nav.control = function (pl, dt) { c0.apply(this, arguments); mind(pl); }; }

  /* ======================= per frame ======================= */
  let lastMode = null;
  SP.trackDir = null; const dish = (p) => { const q = SP.toLocal(RP.x, RP.z), dx = q[0] - p[0], dz = q[1] - p[1]; _td[0] = Math.atan2(dx, dz); _td[1] = clamp(Math.atan2(RP.y - E - 29, Math.hypot(dx, dz)), 0.12, 1.45); return _td; }, _td = [0, 0];
  SP.launchUpdate = function (dt, cam, lm, d) {
    L.dist = d; const mode = RJ.game && RJ.game.mode, live = RJ.state.mode === "playing", act = usable(); if (mode !== lastMode) { lastMode = mode; if (F) SP.resetLaunch(); L.hidden = false; L.alt = 0; } if (!F) { pose(); farOnly(lm, cam); return; }
    if (d > 16000 && L.phase === "ready") L.hidden = false; if (act) { const I = RJ.input; if (d < 15000 || L.phase !== "ready") { if (I.action("launch")) { L.hidden = false; SP.press(); } if (I.action("watchcam")) SP.watch(!L.watch); } }
    if (L.watch && (!act || (L.phase === "ready" && L.dist > 40000) || (L.camOn && RJ.view && !(RJ.view.cam.temp && RJ.view.cam.temp.kind === "script")))) { L.watch = false; L.camOn = false; if (RJ.view && RJ.view.cam.temp && RJ.view.cam.temp.kind === "script") RJ.scriptCam(null); } if (!L.watch) L.alt = 0;
    const step = live ? Math.min(dt, 0.25) : 0, busy = L.phase !== "ready" || F.pad.live || F.trail.live; if (d > 200000 && L.phase === "ready") { for (const m of F.all) m.visible = false; NM.rocket.visible = false; lm.farRocket.visible = false; ui(false); mix(cam); return; }
    const W = RJ.world, w = RJ.fx && RJ.fx.wind; W0.x = w ? clamp(w.x, -9, 9) * 0.8 + 1.5 : 4; W0.z = w ? clamp(w.z, -9, 9) * 0.8 + 1 : 2; void W; if (step) { sim(step, cam); if (busy || L.dist < 9000) { F.pad.step(step, W0); F.trail.step(step, W0); } }
    U.uWarn.value = L.phase === "count" || (L.phase === "flight" && L.T < 20) || L.phase === "roll" ? 1 : 0; U.uFrost.value = L.phase === "roll" ? smooth(97, 118, L.rt) * 0.6 : 1 - 0.85 * (L.phase === "flight" ? smooth(-1, 26, L.T) : 0); SP.trackDir = L.phase === "flight" && L.T < GONE ? dish : null; pose(); visuals(step, cam, lm); if (live && act) effects(step, cam); mix(cam); ui(live && act); if (L.prime > 0) prime();
  };
  function farOnly(lm, cam) { const f = lm.farRocket; if (!f) return; const rd = cam.position.distanceTo(RP); f.visible = rd < 160000; f.position.copy(RP); f.quaternion.copy(RQ); const far = rd > (RJ.world.camera ? RJ.world.camera.far : 11000) * 0.8, l = far ? RJ.world.BACK : 0; for (const m of lm.farParts) if (m.layers.mask !== 1 << l) m.layers.set(l); }
  // heat shimmer and the ignition flash go through the post-process pass
  if (RJ.post && RJ.post.render) { const r0 = RJ.post.render, _p = V3(); RJ.post.render = function (scene, cam) { const P = RJ.post.fx; if (P && L.power > 0.05 && L.show && L.rd < 9000 && RJ.state.mode === "playing") { _p.copy(RP).addScaledVector(RD, -60).project(cam); if (_p.z < 1 && Math.abs(_p.x) < 1.5 && Math.abs(_p.y) < 1.5) { if (P.heat.length >= 6) P.heat.length = 5; P.heat.push([(_p.x + 1) / 2, (_p.y + 1) / 2, clamp(150 / L.rd, 0.02, 0.5), 0.8 * L.power * clamp(3000 / L.rd, 0, 1)]); } if (L.flash > 0) { P.flash = Math.max(P.flash || 0, L.flash * clamp(1.2 - L.rd / 5000, 0, 1) * 0.6); } } return r0.apply(this, arguments); }; }
  /** Tests: run the sequence quickly to a mission time without drawing. */
  SP.jump = function (T, dt = 0.05) { const cam = RJ.world.camera; L.quiet = true; if (L.phase === "ready") SP.start(); let n = 0; while (L.T < T && n++ < 20000 && (L.phase === "count" || L.phase === "flight" || L.phase === "cool")) { sim(dt, cam); pose(); F.pad.step(dt, W0); F.trail.step(dt, W0); } L.quiet = false; return [L.phase, L.T, F.pad.live, F.trail.live]; };
})(window.RJ);

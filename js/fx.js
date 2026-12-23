/* Ridgeline Jets — GPU particle effects: explosions, smoke, contrails, vapor, sparks, flares, sonic boom
 * vapor, sea spray, dust, waterfall mist and cloud streaks. Smoke-type particles are lit by the sun with
 * forward scattering (bright when backlit), so vapor glows at sunset. */
(function (RJ) {
  "use strict";
  const FX = { time: 0, wind: new THREE.Vector3(4.8, 0, 3.6) };
  RJ.fx = FX;

  /** One billowing puff, built from overlapping spheres like a cauliflower: rg = which way the surface faces (so the sun
   * lights one side and leaves the other in shade), b = how deep in the folds, a = density with a ragged edge. */
  function puffTexture() {
    const N = 128, rnd = RJ.world.gen.mulberry32(5), H = new Float32Array(N * N), S = [], d = new Uint8Array(N * N * 4);
    for (let i = 0; i < 46; i++) { const a = rnd() * 6.283, r = Math.sqrt(rnd()) * 0.27, w = 0.075 + rnd() * 0.1 + (0.27 - r) * 0.22; S.push([0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r, (0.3 - r) * 0.55, w]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = 0;
      for (const q of S) { const dx = (x + 0.5) / N - q[0], dy = (y + 0.5) / N - q[1], e = q[3] * q[3] - dx * dx - dy * dy; if (e > 0) h = Math.max(h, q[2] + Math.sqrt(e)); }
      H[y * N + x] = h;
    }
    const at = (x, y) => H[Math.min(N - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let h = 0, w = 0, gx = 0, gy = 0;
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const v = at(x + i, y + j), k = 1 / (1 + i * i + j * j); h += v * k; w += k; gx += v * i; gy += v * j; }
      h /= w; gx *= N / 196; gy *= N / 196;
      const L = Math.sqrt(1 + gx * gx * 0.6 + gy * gy * 0.6), r = Math.hypot(x + 0.5 - N / 2, y + 0.5 - N / 2) / (N / 2), k = (y * N + x) * 4;
      d[k] = 127.5 - (gx * 0.77 / L) * 127; d[k + 1] = 127.5 - (gy * 0.77 / L) * 127;
      d[k + 2] = 255 * Math.min(1, Math.max(0, h * 2.7 + (at(x, y) - h) * 9));
      d[k + 3] = 255 * Math.pow(RJ.smooth(0.0, 0.27, h), 1.25) * (1 - RJ.smooth(0.72, 0.97, r)) * 0.8;
    }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return t;
  }

  /* How a particle is drawn travels in its opacity, so every effect shares the same two draw calls:
   *   smoke layer: 0..1 plain lit smoke · FX.burn(opacity, h) = fire that cools into its own smoke: h (1..30) is how
   *     much of the life it burns, in thirtieths; one puff does the work of a flame and a smoke puff · negative = blue fire
   *   fire layer: 0..1 a round glow · FX.STREAK + opacity = a spark, drawn as a streak along its path as the camera sees it */
  FX.STREAK = 2;
  /* A puff laid along a path (damage smoke, debris tails): its first size carries how far to draw it out along its own
   * motion, so quick trails are unbroken bands instead of strings of beads without laying more puffs. */
  FX.laid = (s0, len) => -(100 * Math.round(len) + s0);
  FX.burn = (alpha, h) => 2 * Math.max(1, Math.round(h)) + Math.min(0.99, alpha);

  class Particles {
    constructor(scene, max, additive, tex) {
      this.max = max; this.i = 0; this.tail = 0; this.round = false; this.dirtyFrom = -1; this.dirtyCount = 0; this.wrapped = false;
      const g = new THREE.BufferGeometry();
      this.p = new Float32Array(max * 3); this.v = new Float32Array(max * 3);
      this.a = new Float32Array(max * 4); this.c = new Float32Array(max * 4); this.e = new Float32Array(max * 2);
      for (let k = 0; k < max; k++) this.a[k * 4] = -1000;
      this.attrs = [
        new THREE.BufferAttribute(this.p, 3), new THREE.BufferAttribute(this.v, 3), new THREE.BufferAttribute(this.a, 4),
        new THREE.BufferAttribute(this.c, 4), new THREE.BufferAttribute(this.e, 2)
      ];
      this.attrs.forEach((at) => at.setUsage(THREE.DynamicDrawUsage));
      g.setAttribute("position", this.attrs[0]); g.setAttribute("velocity", this.attrs[1]);
      g.setAttribute("params", this.attrs[2]); g.setAttribute("tint", this.attrs[3]); g.setAttribute("extra", this.attrs[4]);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
      this.mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, fog: true,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
          time: { value: 0 }, pixelScale: { value: 500 }, map: { value: null }, additive: { value: additive ? 1 : 0 },
          sunDir: { value: new THREE.Vector3(0, 1, 0) }, camVel: { value: new THREE.Vector3() }, lightCol: { value: new THREE.Color(1, 1, 1) }, ambCol: { value: new THREE.Color(0.6, 0.65, 0.75) }
        }]),
        vertexShader: [
          "attribute vec3 velocity; attribute vec4 params; attribute vec4 tint; attribute vec2 extra;",
          "uniform float time; uniform float pixelScale; uniform vec3 sunDir; uniform vec3 camVel; uniform float additive;",
          "varying float vAlpha; varying vec3 vCol; varying float vT; varying float vDepth; varying float vFwd; varying float vNear; varying vec4 vAx; varying float vHeat; varying vec3 vSun;",
          "void main(){",
          "  float age = time - params.x; float t = age / params.y;",
          "  if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }",
          "  float d = extra.y;",
          "  vec3 disp = d > 0.0 ? velocity * (1.0 - exp(-d * age)) / d : velocity * age;",
          "  vec3 p = position + disp + vec3(0.0, 0.5 * extra.x * age * age, 0.0);",
          "  vec4 mv = viewMatrix * vec4(p, 1.0);",
          "  gl_Position = projectionMatrix * mv;",
          "  float s0 = abs(params.z), lay = floor(s0 * 0.01) * step(params.z, 0.0); s0 -= lay * 100.0;",
          "  float size = mix(s0, params.w, sqrt(t));",
          "  float px = size * pixelScale / max(-mv.z, 0.5), al = abs(tint.a), mode = floor(al * 0.5); al -= mode * 2.0;",
          "  vHeat = 0.0; vAx = vec4(1.0, 0.0, 0.0, 0.0); vSun = vec3(0.0);",
          "  if (additive > 0.5) {",
          "    if (mode > 0.5) {",                                             // spark: as long as it moves in a 30th of a second, never thinner than about a pixel
          "      vec3 sv = velocity * exp(-d * age) + vec3(0.0, extra.x * age, 0.0) - camVel;",
          "      vec3 vv = (viewMatrix * vec4(sv, 0.0)).xyz; vec2 s2 = vv.xy - mv.xy * vv.z / min(mv.z, -0.5); float sl = length(s2) + 1e-4, w = max(px, 1.8);",
          "      px = min(w + min(sl * 0.034, 9.0) * pixelScale / max(-mv.z, 0.5), 220.0);",
          "      vAx = vec4(s2.x / sl, -s2.y / sl, clamp(w / px, 0.0, 1.0), 1.0);",
          "    }",
          "  } else {",                                                         // smoke: every puff turned its own way, slowly rolling
          "    float an = fract(sin(params.x * 91.7 + velocity.x * 12.99 + velocity.z * 7.23) * 437.58) * 6.283; an += (fract(an * 7.3) - 0.5) * t * 1.6;",
          "    vAx = vec4(cos(an), sin(an), 1.0, 0.0);",
          "    if (lay > 0.0) { vec3 vv = (viewMatrix * vec4(velocity, 0.0)).xyz; vec2 s2 = vv.xy - mv.xy * vv.z / min(mv.z, -0.5); float sl = length(s2) + 1e-4, w = px; px = w + lay * min(1.5, sl / (length(velocity) + 1e-4)) * pixelScale / max(-mv.z, 0.5); vAx = vec4(s2 / sl * (fract(an * 3.1) < 0.5 ? -1.0 : 1.0), w / px, 0.0); }",
          "    vSun = (viewMatrix * vec4(sunDir, 0.0)).xyz;",
          "    if (mode > 0.5) vHeat = (1.0 - smoothstep(0.0, mode / 30.0, t)) * (tint.a < 0.0 ? -1.0 : 1.0);",
          "  }",
          "  gl_PointSize = clamp(px, 0.0, 1024.0);",
          "  vAlpha = al * (1.0 - t) * smoothstep(0.0, 0.06, t + 0.01);",
          "  if (mode > 0.5 && additive < 0.5) vAlpha = al * (1.0 - t * t) * smoothstep(-0.01, 0.02, t);", // fire is solid from the start
          "  vNear = smoothstep(0.35, 1.6, -mv.z / max(size, 0.1));",          // a puff about to engulf the camera fades out instead of becoming a flat disc
          "  vCol = tint.rgb; vT = t; vDepth = -mv.z;",
          "  vFwd = pow(max(dot(normalize(p - cameraPosition), normalize(sunDir)), 0.0), 8.0);",
          "}"
        ].join("\n"),
        fragmentShader: [
          "uniform sampler2D map; uniform float additive; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;",
          "uniform vec3 lightCol; uniform vec3 ambCol;",
          "varying float vAlpha; varying vec3 vCol; varying float vT; varying float vDepth; varying float vFwd; varying float vNear; varying vec4 vAx; varying float vHeat; varying vec3 vSun;",
          "void main(){",
          "  float a; vec3 col = vCol; vec2 q = gl_PointCoord - 0.5;",
          "  if (additive > 0.5) {",
          "    if (vAx.w > 0.5) {",
          "      float al = dot(q, vAx.xy) * 2.0, ac = abs(dot(q, vec2(-vAx.y, vAx.x))) * 2.0;",
          "      a = (1.0 - smoothstep(vAx.z * 0.35, vAx.z, ac)) * smoothstep(-1.0, 0.85, al) * (1.0 - smoothstep(0.9, 1.0, al));", // bright at the head, fading down the tail
          "      if (a < 0.01) discard;",
          "      col *= mix(vec3(2.6, 2.3, 1.7), vec3(1.7, 0.62, 0.18), vT);",
          "    } else { float r = length(q); a = 1.0 - smoothstep(0.05, 0.5, r); col *= mix(vec3(1.6, 1.4, 1.1), vec3(1.0, 0.45, 0.18), vT); }",
          "  } else {",
          "    vec2 uv = vec2(vAx.x * q.x - vAx.y * q.y, (vAx.y * q.x + vAx.x * q.y) / max(vAx.z, 0.02)); if (abs(uv.y) > 0.5) discard;",
          "    vec4 tx = texture2D(map, uv + 0.5);",
          "    a = tx.a * 1.6; if (a * vAlpha * vNear < 0.004) discard;",
          "    vec2 nr = tx.rg * 2.0 - 1.0; vec3 nn = vec3(vAx.x * nr.x + vAx.y * nr.y, vAx.y * nr.x - vAx.x * nr.y, 0.0); nn.z = sqrt(max(0.0, 1.0 - dot(nn.xy, nn.xy)));", // back to screen space (point coordinates run downwards)
          "    float lum = max(max(col.r, col.g), col.b), sh = 0.5 + 0.5 * dot(nn, vSun);",
          "    col = col * mix(ambCol, lightCol, 0.3 + 0.75 * sh) * (0.72 + 0.4 * tx.b) + lightCol * vFwd * 0.9 * lum;",
          "    float h = abs(vHeat);",
          "    if (h > 0.001) {",                                               // burning: white-hot in the folds, orange, dull red, then its own smoke
          "      float k = clamp(h * 1.35 + (tx.b - 0.62) * 0.95 - 0.12, 0.0, 1.25);",
          "      vec3 f = k < 0.45 ? mix(vec3(0.42, 0.05, 0.01), vec3(1.25, 0.36, 0.05), k / 0.45) : mix(vec3(1.25, 0.36, 0.05), vec3(1.75, 1.2, 0.55), (k - 0.45) / 0.8);",
          "      if (vHeat < 0.0) f = f.bgr;",
          "      col = mix(col, f, smoothstep(0.04, 0.3, k)); a = min(1.0, a * (1.0 + 0.5 * h));",
          "    }",
          "  }",
          "  a *= vAlpha; if (additive < 0.5) a *= vNear; if (a < 0.004) discard;",
          "  float f = smoothstep(fogNear, fogFar, vDepth);",
          "  if (additive > 0.5) { a *= (1.0 - f); } else { col = mix(col, fogColor, f); }",
          "  gl_FragColor = vec4(col, a);",
          "}"
        ].join("\n")
      });
      this.mat.uniforms.map.value = tex; // merge() clones textures; keep the original
      this.pts = new THREE.Points(g, this.mat);
      this.pts.frustumCulled = false;
      this.pts.renderOrder = additive ? 8 : 7;
      this.pts.layers.set(RJ.LATE);
      scene.add(this.pts);
    }
    spawn(x, y, z, vx, vy, vz, life, s0, s1, r, g, b, alpha, accel = 0, drag = 0, delay = 0) {
      if (FX.thin > 0 && Math.random() < FX.thin) return; // adaptive performance: fewer smoke / spark / debris particles
      const k = this.i;
      this.i = (this.i + 1) % this.max;
      if (this.i === 0) { this.wrapped = true; this.round = true; }
      if (this.dirtyFrom < 0) this.dirtyFrom = k;
      this.dirtyCount++;
      this.p[k * 3] = x; this.p[k * 3 + 1] = y; this.p[k * 3 + 2] = z;
      this.v[k * 3] = vx; this.v[k * 3 + 1] = vy; this.v[k * 3 + 2] = vz;
      this.a[k * 4] = FX.time + delay; this.a[k * 4 + 1] = life; this.a[k * 4 + 2] = s0; this.a[k * 4 + 3] = s1; // delay > 0: born later (the shader hides it until then)
      this.c[k * 4] = r; this.c[k * 4 + 1] = g; this.c[k * 4 + 2] = b; this.c[k * 4 + 3] = alpha;
      this.e[k * 2] = accel; this.e[k * 2 + 1] = drag;
    }
    /** Only the stretch of the buffer that can hold live particles is drawn, not all 26 000 points every frame. */
    trim() {
      const a = this.a, g = this.pts.geometry, now = FX.time;
      while ((this.round || this.tail < this.i) && !(now - a[this.tail * 4] < a[this.tail * 4 + 1])) if (++this.tail >= this.max) { this.tail = 0; this.round = false; }
      if (!this.round && this.tail >= this.i && this.dirtyCount === 0) { this.i = this.tail = 0; g.setDrawRange(0, 1); } // all gone: start again at the front
      else if (this.round) g.setDrawRange(0, this.max); else g.setDrawRange(this.tail, Math.max(1, this.i - this.tail));
    }
    flush() {
      if (this.dirtyCount === 0) return;
      const full = this.wrapped || this.dirtyCount >= this.max;
      for (let n = 0; n < 5; n++) {
        const at = this.attrs[n], z = at.itemSize;
        if (at.addUpdateRange) { at.clearUpdateRanges(); if (!full) at.addUpdateRange(this.dirtyFrom * z, this.dirtyCount * z); } // three r159+
        else { at.updateRange.offset = full ? 0 : this.dirtyFrom * z; at.updateRange.count = full ? -1 : this.dirtyCount * z; }
        at.needsUpdate = true;
      }
      this.dirtyFrom = -1; this.dirtyCount = 0; this.wrapped = false;
    }
    clear() { this.i = this.tail = 0; this.round = this.wrapped = false; this.dirtyFrom = -1; this.dirtyCount = 0; for (let k = 0; k < this.max; k++) this.a[k * 4] = -1000; if (this.attrs[2].clearUpdateRanges) this.attrs[2].clearUpdateRanges(); else { this.attrs[2].updateRange.offset = 0; this.attrs[2].updateRange.count = -1; } this.attrs[2].needsUpdate = true; }
  }

  const _cv = new THREE.Vector3(), _cl = new THREE.Vector3();
  FX.camVel = new THREE.Vector3();
  FX.init = function (scene) {
    FX.scene = scene;
    const tex = puffTexture();
    const big = RJ.settings.quality === "low" ? 0.6 : 1;
    FX.smokeP = new Particles(scene, Math.round(26000 * big), false, tex);
    FX.fireP = new Particles(scene, Math.round(8000 * big), true, tex);
    FX.light = new THREE.PointLight(0xffaa55, 0, 700, 2);
    scene.add(FX.light);
    // afterburner glow on the airframe, runway and cloud bases (always present so shaders never recompile)
    FX.abLight = new THREE.PointLight(0xff9a4a, 0, 160, 2);
    scene.add(FX.abLight);
    FX.lightLevel = 0;
  };

  FX.update = function (dt, camera, renderer) {
    FX.time += dt; FX.frame = (FX.frame || 0) + 1;
    const ps = renderer.domElement.height / (2 * Math.tan((camera.fov * RJ.DEG) / 2));
    const W = RJ.world;
    // how fast the camera moves (sparks streak by how they move past it); a cut to another view is not a movement
    if (dt > 0) { const v = _cv.copy(camera.position).sub(_cl).divideScalar(dt); if (v.lengthSq() < 4e6) FX.camVel.lerp(v, Math.min(1, dt * 12)); else FX.camVel.set(0, 0, 0); _cl.copy(camera.position); }
    for (let i = 0; i < 2; i++) {
      const P = i ? FX.fireP : FX.smokeP, U = P.mat.uniforms;
      U.camVel.value.copy(FX.camVel);
      U.time.value = FX.time;
      U.pixelScale.value = ps;
      if (W.sunDir) {
        U.sunDir.value.copy(W.sunDir);
        U.lightCol.value.copy(W.sun.color).multiplyScalar(Math.min(1.3, (W.sunIntensity || 1) + 0.1));
        U.ambCol.value.copy(W.hemi.color).multiplyScalar(0.75);
      }
      P.trim(); P.flush();
    }
    // wind for drifting smoke (same direction as missile trails and contrails)
    const wx = (W.WEATHER && W.env && W.WEATHER[W.env.weather]) || {};
    FX.wind.set(0.8, 0, 0.6).multiplyScalar((wx.wind || 6) * 0.6);
    tickGround(dt, camera);
    tickDamage(dt, camera);
    if (FX.lightLevel > 0) { FX.lightLevel = Math.max(0, FX.lightLevel - dt * 3); FX.light.intensity = FX.lightLevel * 6; }
    // dusk/night factor shared by every jet exhaust shader (aircraft.js): flames and diamonds burn brighter in the dark
    if (RJ.FLAME_NIGHT && W.sunElev != null) RJ.FLAME_NIGHT.value = 1 - RJ.smooth(-6, 10, W.sunElev);
  };
  FX.clear = () => {
    FX.smokeP.clear(); FX.fireP.clear();
    FIRES.length = 0; for (const m of SCORCHES) m.visible = false;
  };

  const R = (a) => (Math.random() - 0.5) * 2 * a;

  /** Big bright flashes are held to three a second anywhere near the camera: a fourth is drawn small and dim. */
  const _ft = [-9, -9, -9]; let _fi = 0;
  FX.flash = function (p, s, vx, vy, vz, blue) {
    const cam = RJ.camera, big = !cam || cam.position.distanceTo(p) < 220 * s; let k = 1;
    if (big) { if (FX.time - _ft[_fi] < 1 && FX.time >= _ft[_fi]) k = 0.4; else { _ft[_fi] = FX.time; _fi = (_fi + 1) % 3; } }
    FX.fireP.spawn(p.x, p.y, p.z, vx, vy, vz, 0.085, 14 * s * k, 46 * s * k, blue ? 0.7 : 1, 0.95, blue ? 1.2 : 0.82, k, 0, 0);
    FX.fireP.spawn(p.x, p.y, p.z, vx, vy, vz, 0.17, 8 * s * k, 27 * s * k, blue ? 0.6 : 1, 0.85, blue ? 1.2 : 0.6, 0.8 * k, 0, 0);
    return k;
  };
  /** n sparks flung from p: vel is carried along; dir (unit) and cone aim them (cone 1+ = all round); sp their speed. */
  FX.sparks = function (p, n, vx, vy, vz, sp, dir, cone, life = 0.7, size = 0.5) {
    for (let i = 0; i < n; i++) {
      const v = _sv.set(R(1), R(1), R(1)); if (dir) v.multiplyScalar(cone).add(dir); v.normalize().multiplyScalar(sp * (0.35 + Math.random() * 0.65));
      FX.fireP.spawn(p.x, p.y, p.z, vx + v.x, vy + v.y, vz + v.z, life * (0.5 + Math.random() * 0.7), size, size * 0.4, 1, 0.8, 0.5, FX.STREAK + 1, -14, 0.8);
    }
  };
  const _sv = new THREE.Vector3(), LOBES = [0, 1, 2, 3, 4].map(() => new THREE.Vector3());
  /** One blast, s scales it (1 = fighter): a short white flash, a fireball of a few uneven lobes that boils outward and
   * cools from yellow through orange and dull red into dark, sunlit smoke (the same puffs, FX.burn), fast sparks, then a
   * cloud that lingers and leans with the wind. No two alike: it rolls upward, bursts wide or is torn out along the
   * flight path. Near the ground it also throws up earth or water (FX.groundBlast). Particle counts are capped for
   * any s. o: { ion: blue-white energy blast, smoke: 0..1 how much lingers, fire: 0..1 } */
  FX.blast = function (p, s = 1, vel, o) {
    const vx = vel ? vel.x * 0.35 : 0, vy = vel ? vel.y * 0.35 : 0, vz = vel ? vel.z * 0.35 : 0, w = FX.wind;
    const q = RJ.settings.quality === "low" ? 0.6 : 1, k = Math.sqrt(s), ion = !!(o && o.ion), fire = o && o.fire != null ? o.fire : 1, smk = o && o.smoke != null ? o.smoke : 1;
    const W = RJ.world, g = W && W.ground ? W.ground(p.x, p.z) : NaN, low = isFinite(g) && p.y - g < 10 + 8 * s, wet = low && g < 1 && W.isWaterAt && W.isWaterAt(p.x, p.z);
    const style = Math.floor(Math.random() * 3), along = _sv.set(vx, vy, vz), va = along.length(); if (va > 1) along.divideScalar(va); else along.set(0, 1, 0);
    // the lobes: where the fuel happens to burst out
    const nl = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < nl; i++) { const L = LOBES[i].set(R(1), R(1) + (style === 0 ? 0.5 : 0.1), R(1)).normalize(); if (style === 2) L.addScaledVector(along, i % 2 ? 1.1 : -0.8); if (low && L.y < 0) L.y = -L.y; L.multiplyScalar(0.6 + Math.random() * 0.7); }
    // late smoke first (drawn underneath): born as the fire dies, out where the lobes reached
    const ns = Math.round(Math.min(13, 6.5 * k) * q * smk), nb = Math.round(Math.min(26, 12 * k) * q * fire * (wet ? 0.6 : 1));
    for (let i = 0; i < ns; i++) {
      const L = LOBES[i % nl], r = (5 + Math.random() * 8) * s, d = wet ? 0.55 + Math.random() * 0.2 : 0.13 + Math.random() * 0.15;
      FX.smokeP.spawn(p.x + L.x * r + R(2 * s), p.y + L.y * r + R(2 * s), p.z + L.z * r + R(2 * s), vx * 0.5 + L.x * 4 * k + w.x, vy * 0.4 + L.y * 4 * k + 2 + Math.random() * 3, vz * 0.5 + L.z * 4 * k + w.z,
        5 + Math.random() * 5, 9 * s, (26 + Math.random() * 18) * s, d * 1.06, d, d * 0.96, 0.5, 0.8, 0.5, 0.25 + Math.random() * 0.55);
    }
    // the fireball: every puff burns, cools and becomes smoke by itself
    if (low) FX.groundBlast(_ep.set(p.x, g, p.z), s, p.y - g); // earth first: the fire boils up in front of it
    const fs = s * (wet ? 1.25 : low ? 1.55 : 1.5), out = (style === 1 ? 26 : 17) * fs;
    for (let i = 0; i < nb; i++) {
      const L = LOBES[i % nl], f = 0.25 + 0.75 * Math.random(), d = 0.11 + Math.random() * 0.12, hot = i / nb; // the last ones, drawn on top, burn longest
      FX.smokeP.spawn(p.x + R(1.5 * s), p.y + R(1.5 * s), p.z + R(1.5 * s), vx + (L.x * f + R(0.3)) * out, vy + (L.y * f + R(0.3)) * out + 3, vz + (L.z * f + R(0.3)) * out,
        1.7 + Math.random() * 1.6, 5 * fs, (13 + Math.random() * 10) * fs, d * 1.1, d, d * 0.94, (ion ? -1 : 1) * FX.burn(0.92, 9 + hot * 8 + Math.random() * 4), 2.5, 2.1);
    }
    FX.flash(p, s, vx, vy, vz, ion);
    FX.sparks(p, Math.round(Math.min(56, 30 * k) * q), vx, vy + 6, vz, (style === 1 ? 170 : 115) * k, null, 0, 1.1, 0.6 * k);
    FX.light.position.copy(p); FX.light.color.setHex(ion ? 0x8fdcff : 0xffaa55); FX.lightLevel = Math.max(FX.lightLevel, Math.min(2.2, 1.1 * s));
  };
  FX.explosion = function (p, s = 1, vel) { FX.blast(p, s, vel); };
  const _ep = new THREE.Vector3();

  /* ---------------- ground impacts: dirt fountain, scorch mark, a fire that burns on ----------------
   * Pooled: at most SCORCH_N scorch decals and FIRE_N ground fires exist; the oldest is reused. */
  const SCORCH_N = 14, FIRE_N = 6, SCORCHES = [], FIRES = [], FIRE_FREE = [];
  let scorchTex = null, scorchGeo = null;
  function scorchTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const x = c.getContext("2d"), rnd = RJ.world.gen.mulberry32(17);
    const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(8,6,5,0.95)"); g.addColorStop(0.45, "rgba(14,11,9,0.8)"); g.addColorStop(0.8, "rgba(30,24,18,0.3)"); g.addColorStop(1, "rgba(40,32,24,0)");
    x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    // ragged blast rays and soot blotches so it never reads as a perfect disc
    for (let i = 0; i < 26; i++) {
      const a = rnd() * Math.PI * 2, L = 34 + rnd() * 30, wd = 3 + rnd() * 6;
      x.save(); x.translate(64, 64); x.rotate(a);
      const lg = x.createLinearGradient(0, 0, L, 0); lg.addColorStop(0, "rgba(10,8,6,0.55)"); lg.addColorStop(1, "rgba(10,8,6,0)");
      x.fillStyle = lg; x.beginPath(); x.moveTo(0, -wd); x.lineTo(L, 0); x.lineTo(0, wd); x.fill(); x.restore();
    }
    return new THREE.CanvasTexture(c);
  }
  /** Dirt and debris thrown up by a blast at or near ground level (p on the ground, h = blast height above it). */
  FX.groundBlast = function (p, s = 1, h = 0) {
    const W = RJ.world, low = RJ.settings.quality === "low", k = Math.sqrt(s), near = 1 - RJ.clamp(h / (10 + 8 * s), 0, 1);
    const water = p.y < 1 && W.isWaterAt && W.isWaterAt(p.x, p.z);
    if (water) { // white water: a tall ragged plume, a skirt of spray thrown outward, and mist that hangs over the spot
      const nw = Math.min(34, Math.round(17 * k * (low ? 0.6 : 1) * (0.4 + near)));
      for (let i = 0; i < nw; i++) {
        const up = i % 3 !== 0, a = Math.random() * 6.283, sp = (up ? 5 : 22 + Math.random() * 16) * k;
        FX.smokeP.spawn(p.x + R(3 * s), 0.8, p.z + R(3 * s), Math.cos(a) * sp, (up ? 30 + Math.random() * 56 : 12 + Math.random() * 14) * k, Math.sin(a) * sp, 2.4 + Math.random() * 1.8, 3.6 * s, (up ? 16 : 18) * s, 0.9, 0.95, 1, 0.8, -17, 0.3);
      }
      for (let i = 0; i < nw * 0.3; i++) FX.smokeP.spawn(p.x + R(10 * s), 2, p.z + R(10 * s), R(5) + FX.wind.x, 1 + Math.random() * 2, R(5) + FX.wind.z, 4 + Math.random() * 3, 7 * s, 24 * s, 0.9, 0.94, 0.98, 0.32, 0, 0.4, 0.5 + Math.random() * 0.6);
      return;
    }
    const nd = Math.min(44, Math.round(24 * k * (low ? 0.6 : 1) * (0.4 + near)));
    // 1 the fountain: fingers of dark earth flung up at a few angles, arcing back down under gravity
    const nf = 5 + Math.floor(Math.random() * 3), a0 = Math.random() * 6.283;
    for (let i = 0; i < nd; i++) {
      const j = i % nf, a = a0 + (j / nf) * 6.283 + R(0.16), e = 0.4 + 0.6 * Math.random(), sp = (5 + ((j * 7) % 5) * 3.6) * k * e, up = (26 + ((j * 5) % 4) * 11) * k * e;
      const d = 0.17 + Math.random() * 0.12;
      FX.smokeP.spawn(p.x + R(2 * s), p.y + 1, p.z + R(2 * s), Math.cos(a) * sp, up, Math.sin(a) * sp, 2 + Math.random() * 1.8, 2.2 * s, (7 + Math.random() * 7) * s, d * 1.25, d * 1.02, d * 0.74, 0.85, -16, 0.35);
    }
    // 2 clods: small, solid, fast, falling hard
    for (let i = 0; i < nd * 0.5; i++) {
      const a = Math.random() * 6.283, sp = (10 + Math.random() * 30) * k;
      FX.smokeP.spawn(p.x, p.y + 1, p.z, Math.cos(a) * sp, (25 + Math.random() * 50) * k, Math.sin(a) * sp, 1.6 + Math.random() * 1.6, 0.8 * k, 0.6 * k, 0.12, 0.1, 0.08, 1, -30, 0.15);
    }
    // 3 the base surge: a low skirt of dust rolling outward
    const nr = Math.min(28, Math.round(15 * k * (low ? 0.6 : 1)));
    for (let i = 0; i < nr; i++) {
      const a = (i / nr) * Math.PI * 2 + R(0.3), sp = (12 + Math.random() * 22) * k;
      FX.smokeP.spawn(p.x + Math.cos(a) * 3 * s, p.y + 1.5, p.z + Math.sin(a) * 3 * s, Math.cos(a) * sp, 2 + Math.random() * 4, Math.sin(a) * sp, 3 + Math.random() * 3, 4.5 * s, (17 + Math.random() * 9) * s, 0.56, 0.48, 0.38, 0.5, 0.4, 0.7);
    }
    if (near > 0.3) { FX.scorch(p, (5 + 6 * k) * (0.6 + 0.4 * near)); if (s >= 0.9) { FX.groundFire(p, s); if (s >= 1.2) FX.smokeColumn(p, s); } }
  };
  function scorchPool() {
    if (SCORCHES.length || !FX.scene) return;
    scorchTex = scorchTexture(); scorchGeo = new THREE.CircleGeometry(1, 20); scorchGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < SCORCH_N; i++) {
      const m = new THREE.Mesh(scorchGeo, new THREE.MeshBasicMaterial({ map: scorchTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
      m.renderOrder = 2; m.visible = false; m.userData.t = 99; FX.scene.add(m); SCORCHES.push(m);
    }
  }
  /** For the loading screen: something wearing the scorch material, so its shader and picture are ready beforehand. */
  FX.warmMesh = function () { scorchPool(); return new THREE.Mesh(scorchGeo, SCORCHES[0].material); };
  /** A blackened blast mark on the ground that fades away after a minute. */
  FX.scorch = function (p, r) {
    if (!FX.scene) return;
    scorchPool();
    const m = SCORCHES.shift(); SCORCHES.push(m);
    // sit on the terrain under the centre; lift a little on slopes so the disc doesn't vanish into the hillside
    const W = RJ.world, g0 = W.ground(p.x, p.z), gx = W.ground(p.x + r * 0.7, p.z), gz = W.ground(p.x, p.z + r * 0.7);
    const slope = Math.min(6, Math.max(Math.abs(gx - g0), Math.abs(gz - g0)));
    m.position.set(p.x, g0 + 0.25 + slope * 0.6, p.z); m.rotation.y = Math.random() * 6.3;
    m.scale.set(r * (0.9 + Math.random() * 0.25), 1, r * (0.9 + Math.random() * 0.25));
    m.material.opacity = 0.92; m.visible = true; m.userData.t = 0;
  };
  /** Wreckage and fuel burning on the ground: licking flames and a thick black smoke plume that leans downwind. */
  FX.groundFire = function (p, s = 1) {
    const f = FIRES.length < FIRE_N ? FIRE_FREE.pop() || {} : FIRES.shift();
    f.x = p.x; f.y = p.y; f.z = p.z; f.s = Math.min(3, s); f.t = 0; f.life = 14 + Math.random() * 10 + Math.min(3, s) * 4; f.e = 0; f.e2 = 0;
    FIRES.push(f);
  };
  function tickGround(dt, cam) {
    for (const m of SCORCHES) {
      if (!m.visible) continue;
      const t = (m.userData.t += dt);
      if (t > 50) { m.material.opacity = 0.92 * Math.max(0, 1 - (t - 50) / 25); if (t > 75) m.visible = false; }
    }
    const low = RJ.settings.quality === "low", w = FX.wind;
    for (let i = FIRES.length - 1; i >= 0; i--) {
      const f = FIRES[i]; f.t += dt;
      if (f.t > f.life) { FIRE_FREE.push(f); FIRES.splice(i, 1); continue; }
      const dist = cam ? Math.hypot(cam.position.x - f.x, cam.position.y - f.y, cam.position.z - f.z) : 0;
      if (dist > 12000) continue;
      const k = 1 - RJ.smooth(f.life * 0.55, f.life, f.t), s = f.s; // dies down over the last half of its life
      f.e += dt * (low ? 9 : 15) * k; f.e2 += dt * (low ? 2.5 : 4.5) * (0.4 + 0.6 * k);
      while (f.e >= 1) { // flames licking up from the wreckage, each curling over into a wisp of its own smoke
        f.e -= 1;
        FX.smokeP.spawn(f.x + R(3.5 * s), f.y + 0.6 + Math.random() * 1.2, f.z + R(3.5 * s), w.x * 0.3 + R(1.5), 6 + Math.random() * 6, w.z * 0.3 + R(1.5), 1.1 + Math.random() * 0.7, (2.2 + Math.random() * 1.6) * s, (4.5 + Math.random() * 3) * s, 0.1, 0.095, 0.09, FX.burn(0.8 * k, 20), 2, 0.8);
      }
      while (f.e2 >= 1) { // the plume: oily black, rising, spreading and leaning with the wind
        f.e2 -= 1;
        const d = 0.1 + Math.random() * 0.09;
        FX.smokeP.spawn(f.x + R(2.5 * s), f.y + 4 + Math.random() * 3, f.z + R(2.5 * s), w.x * 0.8 + R(1.5), 9 + Math.random() * 7, w.z * 0.8 + R(1.5), 8 + Math.random() * 5, 4.5 * s, (22 + Math.random() * 16) * s, d, d * 0.96, d * 0.92, 0.55 * (0.5 + 0.5 * k), 0.3, 0.12);
      }
      // the fire flickers on the ground and anything nearby, when nothing brighter owns the light
      if (dist < 1800 && FX.lightLevel < 0.4 * k) { FX.light.position.set(f.x, f.y + 6, f.z); FX.light.color.setHex(0xff8a3a); FX.lightLevel = (0.25 + Math.random() * 0.15) * k; }
    }
  }

  /* ---------------- battle damage on live jets, and the burning fall of a dead one ----------------
   * Every hit leaves a wound on the airframe (a point in the mesh's own space). A damaged jet vents fuel vapour
   * from it, then grey smoke, then black smoke and fire, with sparks spitting out as it gets worse. A wreck
   * leaves a continuous tail of fire and thick black smoke. Emission is interpolated along the path flown so the
   * trails are unbroken at 300 m/s, and bounded per jet per frame. */
  const _dw = new THREE.Vector3(), _dl = new THREE.Vector3();
  RJ.on("damage", (e) => { if (e.ac) addWound(e.ac); });
  function addWound(ac) {
    if ( !ac.alive || !ac.mesh) return;
    const pts = ac._wounds || (ac._wounds = []);
    if (pts.length >= 3) return;
    const vis = ac.vis, tip = vis && vis.tips && vis.tips[0], noz = vis && vis.nozzles && vis.nozzles[0];
    const span = tip ? Math.abs(tip.x) : (ac.radius || 6) * 0.45, tail = noz ? noz.z : (ac.radius || 6) * 0.4;
    // first wound in a wing root / fuel tank (vapour), later ones anywhere on the airframe
    const side = Math.random() < 0.5 ? -1 : 1, wing = pts.length === 0 || Math.random() < 0.5;
    const lp = wing ? new THREE.Vector3(side * span * (0.25 + Math.random() * 0.4), (tip ? tip.y : 0) + 0.1, (tip ? tip.z : 0) + R(0.6))
      : new THREE.Vector3(R(span * 0.15), R(0.3) + 0.3, tail * (Math.random() * 0.9 - 0.3));
    pts.push({ p: lp, wing, prev: null });
  }
  function tickDamage(dt, cam) {
    const A = RJ.combat && RJ.combat.aircraft;
    if (!A || !cam || dt <= 0) return;
    const low = RJ.settings.quality === "low";
    let budget = low ? 6 : 12; // jets per frame that get the full treatment
    for (const ac of A) {
      if (!ac.mesh || ac.lodFar || ac.mesh.visible === false) continue;
      const falling = ac.state === "falling";
      if (!falling && ac.alive && !ac._wounds && ac.hp < (ac.maxHp || 100) * 0.8) addWound(ac); // hurt before we saw it (replays, other players)
      if (!falling && (!ac.alive || !ac._wounds || !(ac.hp >= 0))) continue;
      const dist = cam.position.distanceTo(ac.pos);
      if (dist > (falling ? 9000 : 5000) || budget <= 0) { if (ac._wounds) for (const w of ac._wounds) w.prev = null; ac._wreckPrev = null; continue; }
      budget--;
      if (falling) { tickWreck(ac, dt, dist, low); continue; }
      const dmg = RJ.clamp(1 - ac.hp / (ac.maxHp || 100), 0, 1);
      if (dmg < 0.04) continue;
      const v = ac.vel, far = dist > 2000;
      ac._dmgFx = FX.time; // flight.js leaves the smoke to us while we are at it
      for (let wi = 0; wi < ac._wounds.length; wi++) {
        const wd = ac._wounds[wi], wp = ac.mesh.localToWorld(_dw.copy(wd.p));
        const pp = wd.prev, seg = pp ? pp.distanceTo(wp) : 0;
        // the first wound smokes; the others leak and spark, so a jet shot full of holes costs no more to draw than one
        const main = wi === 0, step = main ? (low || far ? 6 : 4) : 4.5;
        if (main || (dmg < 0.7 && !far && !low)) {
          wd.acc = (wd.acc || 0) + (seg < 120 ? seg : 0);
          let n = Math.min(6, Math.floor(wd.acc / step)); wd.acc -= n * step; if (wd.acc > step) wd.acc = 0;
          for (; n > 0; n--) {
            const p = pp ? _dl.copy(pp).lerp(wp, Math.max(0, 1 - (wd.acc + (n - 1) * step) / Math.max(seg, 0.01))) : wp;
            if (dmg < 0.3 || !main) { // leaking fuel: a thin white stream that spreads and evaporates behind the wing
              FX.smokeP.spawn(p.x, p.y, p.z, v.x * 0.03 + R(0.3), v.y * 0.03 + R(0.3), v.z * 0.03 + R(0.3), 0.7 + dmg * 1.2, FX.laid(1.3, step * 1.8), 3.4 + dmg * 5, 0.95, 0.97, 1, 0.3 + dmg * 0.25, 0, 1.2);
            } else { // smoke: grey when lightly hit, darker and thicker as the jet is shot up, alight at the root in the end
              const d = RJ.lerp(0.5, 0.13, RJ.clamp((dmg - 0.3) / 0.45, 0, 1)) * (0.85 + Math.random() * 0.3), al = 0.42 + dmg * 0.3;
              FX.smokeP.spawn(p.x + R(0.3), p.y + R(0.3), p.z + R(0.3), v.x * 0.04 + R(1), v.y * 0.04 + R(1) + 1, v.z * 0.04 + R(1), 1.3 + dmg * 2.2, FX.laid(1.4 + dmg * 1.2, step * 1.8), 5 + dmg * 9, d, d, d * 1.03, dmg > 0.62 ? FX.burn(al, 1) : al, 0.6, 0.6);
            }
          }
        }
        if (wd.prev) wd.prev.copy(wp); else wd.prev = wp.clone();
        // fire hugging the airframe at the wound once it is badly hit
        if (main && dmg > 0.6 && !far && Math.random() < dt * 40 * dmg) FX.fireP.spawn(wp.x, wp.y, wp.z, v.x * 0.92 + R(3), v.y * 0.92 + R(3), v.z * 0.92 + R(3), 0.1 + Math.random() * 0.12, 1 + dmg, 2.4 + dmg * 1.6, 1, 0.5, 0.16, 0.75, 0, 2);
        // sparks and arcing from torn wiring and metal, more often the worse it gets
        if (!far && Math.random() < dt * (0.5 + dmg * 3)) FX.sparks(wp, 4, v.x * 0.9, v.y * 0.9, v.z * 0.9, 22, null, 0, 0.35, 0.16);
      }
    }
  }
  function tickWreck(ac, dt, dist, low) {
    // fire torn back off the tumbling wreck, going over into thick dark smoke: one chain of burning puffs laid along the path
    const p = ac.pos, v = ac.vel, r = Math.min(20, ac.radius || 8), pp = ac._wreckPrev, seg = pp ? pp.distanceTo(p) : 0;
    const far = dist > 3000, burn = 1 - RJ.smooth(6, 12, ac.fallT || 0), step = (low || far ? 13 : 8) + r * 0.15;
    ac._dmgFx = FX.time;
    ac._wreckAcc = (ac._wreckAcc || 0) + (seg < 150 ? seg : 0);
    let n = Math.min(5, Math.floor(ac._wreckAcc / step)); ac._wreckAcc -= n * step; if (ac._wreckAcc > step) ac._wreckAcc = 0;
    for (; n > 0; n--) {
      const q = pp ? _dl.copy(pp).lerp(p, Math.max(0, 1 - (ac._wreckAcc + (n - 1) * step) / Math.max(seg, 0.01))) : p, d = 0.1 + Math.random() * 0.08, h = burn > 0.3 ? 1 : 0;
      FX.smokeP.spawn(q.x + R(0.8), q.y + R(0.8), q.z + R(0.8), v.x * 0.1 + FX.wind.x * 0.4 + R(2), v.y * 0.1 + 1.5 + R(2), v.z * 0.1 + FX.wind.z * 0.4 + R(2), 4 + Math.random() * 2.5, FX.laid(3 + r * 0.25, step * 2), (9 + r * 0.8) * (0.8 + Math.random() * 0.5), d, d, d * 1.02, h ? FX.burn(0.62, h) : 0.62, 0.5, 0.4);
    }
    if (ac._wreckPrev) ac._wreckPrev.copy(p); else ac._wreckPrev = p.clone();
    // the seat of the fire rides on the wreck
    if (burn > 0.05 && !far && Math.random() < dt * 45) FX.fireP.spawn(p.x + R(1.5), p.y + R(1), p.z + R(1.5), v.x * 0.96 + R(3), v.y * 0.96 + R(3), v.z * 0.96 + R(3), 0.1 + Math.random() * 0.12, (1.6 + r * 0.14) * burn, (3.5 + r * 0.25) * burn, 1, 0.5, 0.15, 0.7, 0, 1);
    // bits keep tearing off: bursts of sparks
    if (!far && Math.random() < dt * 2.2) FX.sparks(p, 7, v.x * 0.8, v.y * 0.8, v.z * 0.8, 42, null, 0, 0.8, 0.28);
  }

  /** A slow, dark column of smoke that keeps rising from a big blast (crash sites, kills) long after the fire. */
  FX.smokeColumn = function (p, s = 1) {
    const n = Math.round((RJ.settings.quality === "low" ? 4 : 8) * Math.min(1.6, Math.sqrt(s)));
    for (let i = 0; i < n; i++) {
      const d = 0.13 + Math.random() * 0.1, up = 3 + (i / n) * 14 + Math.random() * 3;
      FX.smokeP.spawn(p.x + R(4 * s), p.y + 2 + R(2 * s), p.z + R(4 * s), R(2) + FX.wind.x * 0.5, up, R(2) + FX.wind.z * 0.5, 8 + Math.random() * 6, 8 * s, (32 + Math.random() * 20) * s, d * 1.05, d, d * 0.95, 0.5, 0.4, 0.12, 0.4 + Math.random() * 0.8);
    }
  };
  /** Scraps too small to be pieces of their own: dark flecks and embers that arc out and fall (the solid pieces are missilefx.js). */
  FX.debris = function (p, vel, s = 1) {
    const q = RJ.settings.quality === "low" ? 0.6 : 1;
    for (let i = 0, n = Math.min(40, 9 * s * q); i < n; i++) {
      const sp = 45 * s;
      FX.smokeP.spawn(p.x, p.y, p.z, vel.x * 0.5 + R(sp), vel.y * 0.5 + R(sp) + 10, vel.z * 0.5 + R(sp), 2 + Math.random() * 2, 0.45 + 0.2 * s, 0.4 + 0.2 * s, 0.14, 0.13, 0.12, 1, -30, 0.3);
    }
    FX.sparks(p, Math.round(Math.min(46, 10 * s * q)), vel.x * 0.45, vel.y * 0.45 + 12, vel.z * 0.45, 65 * s, null, 0, 1.8, 0.3 + 0.1 * s);
  };
  FX.smoke = (p, v, size, dark, life = 3, alpha = 0.55) =>
    FX.smokeP.spawn(p.x + R(0.5), p.y + R(0.5), p.z + R(0.5), v.x + R(2), v.y + R(2) + 2, v.z + R(2), life, size, size * 4, dark, dark, dark * 1.04, alpha, 1.5, 0.6);
  FX.fire = (p, v, size) => FX.fireP.spawn(p.x, p.y, p.z, v.x + R(3), v.y + R(3), v.z + R(3), 0.35 + Math.random() * 0.3, size, size * 2.2, 1, 0.6, 0.25, 0.9, 4, 1.5);
  FX.contrail = (p, v, size, alpha = 0.5, life = 22) => FX.smokeP.spawn(p.x, p.y, p.z, v.x * 0.02, v.y * 0.02, v.z * 0.02, life, size, size * 9, 0.97, 0.98, 1.0, alpha, 0, 0);
  FX.vapor = (p, v, size, alpha = 0.35) => FX.smokeP.spawn(p.x, p.y, p.z, v.x * 0.1 + R(1), v.y * 0.1 + R(1), v.z * 0.1 + R(1), 0.45 + Math.random() * 0.4, size, size * 2.5, 1, 1, 1, alpha, 0, 1);
  /** High-G condensation for any aircraft (player or AI): continuous wingtip vortex trails (interpolated between
   * emits so they read as unbroken lines at 300 m/s) plus sunlit vapor sheets flowing off the upper wing in hard
   * pulls. Called from Aircraft.updateVisual's trail block (~33 Hz). Bounded: <= ~20 particles per call. */
  const _wv = new THREE.Vector3(), _wp = new THREE.Vector3();
  FX.wingVapor = function (ac) {
    const vis = ac.vis, F = ac.spec.flight, m = ac.mesh, tips = vis && vis.tips;
    if (!tips || !tips.length || !m) return;
    const g = Math.abs(ac.g), gT = F.gmax > 5 ? 3.8 : 1.8, alt = ac.pos.y;
    const cam = RJ.camera, dist = cam ? cam.position.distanceTo(ac.pos) : 0;
    if (g <= gT || ac.speed <= 110 || alt >= 12500 || dist > 7000 || ac.state !== "flying") { ac._vtp = null; return; }
    const low = RJ.settings.quality === "low";
    const hum = RJ.sonic ? RJ.sonic.humidity(ac) : 0.5;
    const altK = 1 - RJ.smooth(5000, 12500, alt) * 0.65;
    const k = RJ.clamp((g - gT) / 4, 0, 1);
    const a = Math.min(0.8, (0.18 + k * 0.62) * (0.45 + hum * 0.75) * altK);
    if (a < 0.02) { ac._vtp = null; return; }
    const v = ac.vel, far = dist > 2500;
    // 1 wingtip vortices: thin, dense cores that swell as they trail
    const prev = ac._vtp || (ac._vtp = []);
    const had = prev.length === tips.length;
    for (let i = 0; i < tips.length; i++) {
      const wp = m.localToWorld(_wp.copy(tips[i]));
      const pp = had ? prev[i] : null;
      const seg = pp ? pp.distanceTo(wp) : 0;
      const n = pp && seg < 60 ? Math.min(low || far ? 2 : 6, Math.max(1, Math.ceil(seg / 4))) : 1;
      for (let j = 1; j <= n; j++) {
        const p = pp && n > 1 ? _wv.copy(pp).lerp(wp, j / n) : wp;
        FX.smokeP.spawn(p.x + R(0.12), p.y + R(0.12), p.z + R(0.12), v.x * 0.03 + R(0.6), v.y * 0.03 + R(0.6), v.z * 0.03 + R(0.6),
          (0.6 + Math.random() * 0.5) * (0.7 + k * 0.8), 0.35 + k * 0.3 + (far ? 1.2 : 0), 1.4 + k * 1.8 + (far ? 3 : 0), 1, 1, 1, a * (far ? 0.7 : 1), 0, 1.4);
      }
      if (!prev[i]) prev[i] = new THREE.Vector3();
      prev[i].copy(wp);
    }
    prev.length = tips.length;
    // 2 vapor sheets: condensation flashing over the upper wing and streaming off the trailing edge
    if (g > gT + 0.9 && F.gmax > 5 && !far) {
      const tp = tips[0], span = Math.abs(tp.x) || 4;
      const sheets = Math.round((low ? 3 : 10) * (0.4 + k * 0.6) * (0.5 + hum * 0.6));
      const sk = RJ.clamp((g - gT - 1.2) / 3, 0.25, 1);
      for (let s = 0; s < sheets; s++) {
        const x = RJ.rand(-0.88, 0.88) * span, lp = _wp.set(x, 0.35 + Math.random() * 0.45 + Math.abs(x) * 0.03, tp.z - 3.2 + RJ.rand(-1.6, 2.2));
        const p = m.localToWorld(lp);
        const keep = 0.8 + Math.random() * 0.12; // rides with the wing, then peels away aft
        FX.smokeP.spawn(p.x, p.y, p.z, v.x * keep + R(1.5), v.y * keep + R(1.5), v.z * keep + R(1.5), 0.22 + Math.random() * 0.3,
          1.4 + Math.random() * 1.2, 3.4 + Math.random() * 2.6, 0.98, 0.99, 1, a * 0.55 * sk, 0, 0);
      }
      // streamers: condensation peeling off the trailing edge and hanging in the air behind the jet for a moment
      if (!low) for (let s = 0; s < 4; s++) {
        const x = (s < 2 ? -1 : 1) * RJ.rand(0.25, 0.8) * span, lp = _wp.set(x, 0.3, tp.z - 4.5 - Math.random() * 1.5);
        const p = m.localToWorld(lp);
        FX.smokeP.spawn(p.x, p.y, p.z, v.x * 0.08 + R(1), v.y * 0.08 + R(1), v.z * 0.08 + R(1), 0.5 + Math.random() * 0.5,
          1.0 + Math.random() * 0.6, 4.5 + Math.random() * 3, 0.97, 0.98, 1, a * 0.32 * sk, 0, 0.8);
      }
    }
  };
  FX.spark = (p, v) => FX.fireP.spawn(p.x, p.y, p.z, v.x + R(30), v.y + R(30), v.z + R(30), 0.25 + Math.random() * 0.25, 0.4, 0.2, 1, 0.85, 0.5, FX.STREAK + 1, -10, 1);
  FX.muzzle = (p, v, size) => FX.fireP.spawn(p.x, p.y, p.z, v.x, v.y, v.z, 0.05, size, size * 1.6, 1, 0.85, 0.5, 0.9, 0, 0);
  FX.flareGlow = (p, v) => {
    FX.fireP.spawn(p.x, p.y, p.z, v.x, v.y, v.z, 0.12, 9, 6, 1.2, 1.1, 0.85, 1, 0, 0);
    FX.smokeP.spawn(p.x, p.y, p.z, v.x * 0.1, v.y * 0.1, v.z * 0.1, 2.5, 2, 9, 0.92, 0.92, 0.94, 0.45, 2, 0.3);
  };
  FX.splash = (p, s = 1) => {
    for (let i = 0; i < 40 * s; i++) FX.smokeP.spawn(p.x + R(6 * s), 1, p.z + R(6 * s), R(8 * s), 20 * s + Math.random() * 30 * s, R(8 * s), 1.5 + Math.random(), 5 * s, 18 * s, 0.95, 0.97, 1, 0.75, -20, 0.4);
  };
  FX.dust = (p, s = 1) => {
    for (let i = 0; i < 30 * s; i++) FX.smokeP.spawn(p.x + R(8 * s), p.y + 2, p.z + R(8 * s), R(15 * s), 8 + Math.random() * 15 * s, R(15 * s), 3 + Math.random() * 3, 8 * s, 40 * s, 0.55, 0.48, 0.4, 0.7, 1, 0.6);
  };
  FX.mist = (p, width) => {
    for (let i = 0; i < 2; i++) FX.smokeP.spawn(p.x + R(width * 0.5), p.y + Math.random() * 4, p.z + R(width * 0.5), R(3), 3 + Math.random() * 4, R(3), 3 + Math.random() * 2, 6, 26, 0.95, 0.97, 1, 0.22, 0.5, 0.4);
  };
  /** Streaks of cloud rushing past the camera when flying through or along cloud. */
  FX.cloudStreak = (camPos, fwd, vel, amount) => {
    const n = Math.round(1 + amount * 3);
    for (let i = 0; i < n; i++) {
      const d = 60 + Math.random() * 220;
      const x = camPos.x + fwd.x * d + R(70), y = camPos.y + fwd.y * d + R(45), z = camPos.z + fwd.z * d + R(70);
      FX.smokeP.spawn(x, y, z, -vel.x * 0.02, -vel.y * 0.02, -vel.z * 0.02, 1.2 + Math.random(), 18, 45, 0.97, 0.98, 1, 0.16 * amount, 0, 0);
    }
  };

  /** Thin moisture streaks whipping past the camera at very high speed down low. */
  FX.speedStreak = (camPos, fwd, vel, amount) => {
    const n = Math.round(1 + amount * 2);
    for (let i = 0; i < n; i++) {
      const d = 30 + Math.random() * 140;
      const x = camPos.x + fwd.x * d + R(55), y = camPos.y + fwd.y * d + R(35), z = camPos.z + fwd.z * d + R(55);
      FX.smokeP.spawn(x, y, z, -vel.x * 0.05, -vel.y * 0.05, -vel.z * 0.05, 0.5 + Math.random() * 0.4, 6, 14, 0.97, 0.98, 1, 0.09 * amount, 0, 0);
    }
  };

  /** The sonic boom's vapor: a dense sunlit shell around the airframe plus slow wisps that linger. */
  FX.boomBurst = (c, fwd, up, right, vel, R0, L0, vis, sunDir) => {
    const n = Math.round(70 * Math.min(1.6, vis + 0.2));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rx = right.x * ca + up.x * sa, ry = right.y * ca + up.y * sa, rz = right.z * ca + up.z * sa;
      // droplets condense on the cone surface (wider aft, heavier over the top) and are left behind in the air
      const along = (Math.random() - 0.3) * L0 * 0.8, r = R0 * (0.55 + 0.45 * RJ.clamp(0.5 - along / L0, 0, 1)) * (0.9 + Math.random() * 0.2) * (sa > 0 ? 1 : 0.85);
      const px = c.x + rx * r - fwd.x * along, py = c.y + ry * r - fwd.y * along, pz = c.z + rz * r - fwd.z * along;
      const out = 0.4 + Math.random() * 1.2;
      const lit = 0.78 + 0.22 * Math.max(0, rx * sunDir.x + ry * sunDir.y + rz * sunDir.z);
      FX.smokeP.spawn(px, py, pz, rx * out * 1.4 + vel.x * 0.05, ry * out * 1.4 + vel.y * 0.05, rz * out * 1.4 + vel.z * 0.05, 0.35 + Math.random() * 0.5, 1.2 + R0 * 0.15, 4 + R0 * 0.5, lit, lit, lit * 1.02, 0.34 * vis, 0, 2.2);
    }
    for (let i = 0; i < Math.round(40 * vis); i++) {
      const a = Math.random() * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const rx = right.x * ca + up.x * sa, ry = right.y * ca + up.y * sa, rz = right.z * ca + up.z * sa;
      const r = R0 * (0.8 + Math.random() * 1.6);
      const along = (Math.random() - 0.2) * L0 * 2.5;
      FX.smokeP.spawn(c.x + rx * r - fwd.x * along, c.y + ry * r - fwd.y * along, c.z + rz * r - fwd.z * along,
        rx * 6 + vel.x * 0.03, ry * 6 + vel.y * 0.03 + 1, rz * 6 + vel.z * 0.03, 1.2 + Math.random() * 1.2, 4, 10 + R0 * 0.8, 0.95, 0.96, 1, 0.12 * vis, 0.2, 0.5);
    }
  };
  FX.sprayRing = (p, k, vel) => {
    const n = Math.round(160 * k + 40);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 25 + Math.random() * 45;
      FX.smokeP.spawn(p.x + Math.cos(a) * 6, p.y, p.z + Math.sin(a) * 6, Math.cos(a) * sp + vel.x * 0.1, 6 + Math.random() * 16 * k, Math.sin(a) * sp + vel.z * 0.1, 1.6 + Math.random() * 1.4, 4, 20, 0.94, 0.97, 1, 0.6 * k + 0.15, -9, 0.7);
    }
  };
  FX.dustRing = (p, k, vel) => {
    const n = Math.round(110 * k + 30);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 18 + Math.random() * 30;
      FX.smokeP.spawn(p.x + Math.cos(a) * 6, p.y, p.z + Math.sin(a) * 6, Math.cos(a) * sp + vel.x * 0.08, 3 + Math.random() * 8 * k, Math.sin(a) * sp + vel.z * 0.08, 2.5 + Math.random() * 2, 6, 30, 0.62, 0.55, 0.46, 0.5 * k + 0.1, 0.5, 0.6);
    }
  };
})(window.RJ);

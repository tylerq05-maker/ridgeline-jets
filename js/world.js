/* Ridgeline Jets — world: streamed terrain (Web Workers), atmosphere, sky, water, clouds, weather, airbase. */
(function (RJ) {
  "use strict";
  const W = {};
  RJ.world = W;
  W.CH = 2000; // chunk size (m)
  const gen = RJ.makeTerrainGen();
  W.gen = gen;
  // real Everest elevation (js/dem-everest.js): decoded once, shared with the terrain workers
  W.dem = (() => {
    const D = RJ.DEM_EVEREST; if (!D) return null;
    try {
      return D.grids.map((g) => { const b = atob(g.b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return { n: g.n, half: g.half, cell: g.cell, data: new Uint16Array(u.buffer) }; });
    } catch (e) { console.warn("Everest elevation data unreadable; using the procedural range.", e); return null; }
  })();
  // San Francisco Bay (js/dem-sf.js): same encoding plus each grid's offset from the zone centre
  W.demSF = (() => {
    const D = RJ.DEM_SF; if (!D) return null;
    try {
      return D.grids.map((g) => { const b = atob(g.b64), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return { n: g.n, half: g.half, cell: g.cell, ox: g.ox, oz: g.oz, off: g.off, data: new Uint16Array(u.buffer) }; });
    } catch (e) { console.warn("San Francisco elevation data unreadable.", e); return null; }
  })();
  if (W.demSF) W.sfGeo = { lat: RJ.DEM_SF.lat, lon: RJ.DEM_SF.lon, mN: RJ.DEM_SF.mN, mE: RJ.DEM_SF.mE };
  RJ.DEM_SF = null;
  if (W.dem || W.demSF) { gen.setDEM(W.dem, W.demSF); RJ.DEM_EVEREST = null; }
  W.everest = gen.everest;
  W.fields = (x, z) => gen.fields(x, z);
  W.heightFn = (x, z) => gen.height(x, z);

  /* ======================= GLSL HELPERS ======================= */
  const GLSL_NOISE = [
    "float rjH(vec2 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }",
    "float rjVN(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);",
    "  float a = rjH(i), b = rjH(i + vec2(1.0, 0.0)), c = rjH(i + vec2(0.0, 1.0)), d = rjH(i + vec2(1.0, 1.0));",
    "  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }",
    "float rjFbm(vec2 p){ float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * rjVN(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s; }"
  ].join("\n");
  W.GLSL_NOISE = GLSL_NOISE;

  /* ======================= ATMOSPHERE: shared uniforms + global height fog ======================= */
  // Plain {x,y,z} objects (not THREE vectors) so material cloning keeps them shared by reference.
  const ATMO = { sunDir: { x: 0.3, y: 0.6, z: -0.7 }, sunCol: { x: 1, y: 0.9, z: 0.8 }, params: { x: 9e-5, y: 2200, z: 0.5, w: 0 },
    // haze colour by direction: fogColor + fogB·m + fogC·m², m = cosine of the azimuth from the sun (fitted to the sky)
    fogB: { x: 0, y: 0, z: 0 }, fogC: { x: 0, y: 0, z: 0 } };
  W.atmo = ATMO;
  W.GLSL_CURVE = "vec3 rjCurve(vec3 mv){ vec3 upV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float h = dot(mv, upV); return mv - upV * (dot(mv, mv) - h * h) * 7.848e-8; }";
  // the same height fog as the global chunk below, as a function for the backdrop materials
  W.GLSL_FOGFAR = [
    "uniform vec3 fogB; uniform vec3 fogC;",
    "vec3 rjFogMix(vec3 col, vec3 D, float L, vec3 fc) { vec3 N = D / L; float Hs = max(fogParams.y, 1.0);",
    "  float e0 = exp(-max(cameraPosition.y, 0.0) / Hs), e1 = exp(-max(cameraPosition.y + D.y, 0.0) / Hs), K = abs(D.y) > 1.0 ? (e0 - e1) * Hs / D.y : e0;",
    "  float Le = L * L / (L + fogParams.w + 0.001);",
    "  vec3 f = 1.0 - exp(-fogParams.x * Le * max(K, 0.0) * vec3(0.8, 0.96, 1.3));",
    // beyond the detailed world, extra aerial perspective so distant ranges recede
    "  f = max(f, vec3(0.92, 0.96, 1.0) * smoothstep(30000.0, 330000.0, L)); f = mix(f, vec3(1.0), smoothstep(260000.0, 370000.0, L));",
    "  float sg = max(dot(N, fogSunDir), 0.0); sg *= sg; sg *= sg; sg *= sg * fogParams.z;",
    "  float m = dot(N.xz, fogSunDir.xz) / max(length(N.xz) * length(fogSunDir.xz), 0.001);",
    "  return mix(col, fc + (fogB + fogC * m) * m + fogSunCol * sg, clamp(f, 0.0, 1.0)); }"
  ].join("\n");
  W.atmoUniforms = () => ({ fogSunDir: { value: ATMO.sunDir }, fogSunCol: { value: ATMO.sunCol }, fogParams: { value: ATMO.params }, fogB: { value: ATMO.fogB }, fogC: { value: ATMO.fogC } });
  (function patchFog() {
    const SC = THREE.ShaderChunk;
    SC.fog_pars_vertex = ["#ifdef USE_FOG", "varying float vFogDist;", "varying vec3 vFogWDir;", "#endif"].join("\n");
    SC.fog_vertex = ["#ifdef USE_FOG", "vFogDist = -mvPosition.z;", "vFogWDir = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;", "#endif"].join("\n");
    SC.fog_pars_fragment = [
      "#ifdef USE_FOG",
      "uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;",
      "uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams; uniform vec3 fogB; uniform vec3 fogC;",
      "varying float vFogDist; varying vec3 vFogWDir;",
      "#define RJ_AP vec3(0.8, 0.96, 1.3)",
      "#endif"
    ].join("\n");
    SC.fog_fragment = [
      "#ifdef USE_FOG",
      "{",
      "  vec3 rjD = vFogWDir; float rjL = length(rjD); vec3 rjN = rjD / max(rjL, 0.001);",
      "  float rjHs = max(fogParams.y, 1.0);",
      "  float rjHc = max(cameraPosition.y, 0.0);",
      "  float rjE0 = exp(-rjHc / rjHs), rjE1 = exp(-max(cameraPosition.y + rjD.y, 0.0) / rjHs);",
      "  float rjK = abs(rjD.y) > 1.0 ? (rjE0 - rjE1) * rjHs / rjD.y : rjE0;",
      // aerial perspective: Rayleigh scattering is wavelength dependent, so blue hazes in first and distant
      // terrain and skylines recede through blue-grey to the horizon colour
      // the first kilometre or so stays crisp (fogParams.w: clear radius, 0 in real fog), far terrain still recedes
      "  float rjLe = rjL * rjL / (rjL + fogParams.w + 0.001);",
      "  vec3 rjF = 1.0 - exp(-fogParams.x * rjLe * max(rjK, 0.0) * RJ_AP);",
      "  rjF = max(rjF, vec3(smoothstep(fogNear, fogFar, vFogDist)));",
      "  float rjS = max(dot(rjN, fogSunDir), 0.0); rjS *= rjS; rjS *= rjS; rjS *= rjS * fogParams.z;",
      "  float rjM = dot(rjN.xz, fogSunDir.xz) / max(length(rjN.xz) * length(fogSunDir.xz), 0.001);",
      "  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor + (fogB + fogC * rjM) * rjM + fogSunCol * rjS, clamp(rjF, 0.0, 1.0));",
      "}",
      "#endif"
    ].join("\n");
    for (const k in THREE.ShaderLib) { const u = THREE.ShaderLib[k].uniforms; if (u && u.fogColor) Object.assign(u, W.atmoUniforms()); }
    // Earth curvature (R = 6,371 km): every vertex drops by d²/2R below the camera's horizontal plane, applied in
    // view space so close objects keep full precision. Shadow depth passes stay flat (their camera is the sun).
    SC.project_vertex = [
      "vec4 mvPosition = vec4( transformed, 1.0 );",
      "#ifdef USE_INSTANCING", "mvPosition = instanceMatrix * mvPosition;", "#endif",
      "mvPosition = modelViewMatrix * mvPosition;",
      "#ifndef DEPTH_PACKING", "mvPosition.xyz = rjCurve(mvPosition.xyz);", "#endif",
      "gl_Position = projectionMatrix * mvPosition;"
    ].join("\n");
    SC.common = SC.common + "\n" + W.GLSL_CURVE;
  })();

  // Cloud shadow + sky light uniforms shared by terrain and aircraft materials
  // The cloud weather map (clouds.js) is projected along the sun onto everything below the layer.
  // rjCloudXf: wind drift xz, 1/tile, strength · rjCloudSun: sun shift per metre xz, layer mid height, on · rjCloudP: coverage bias, storm
  W.cloudShadowU = {
    rjCloudTex: { value: null }, rjCloudXf: { value: new THREE.Vector4(0, 0, 1 / 32000, 0) }, rjCloudSun: { value: new THREE.Vector4(0, 0, 2800, 0) },
    rjCloudP: { value: new THREE.Vector4(0, 0, 0, 0) }
  };
  W.GLSL_CLOUDSHADOW = [
    "uniform sampler2D rjCloudTex; uniform vec4 rjCloudXf; uniform vec4 rjCloudSun; uniform vec4 rjCloudP;",
    "float rjCloudShadow(vec3 wp){",
    "  if (rjCloudSun.w < 0.5 || wp.y > rjCloudSun.z) return 1.0;",
    "  vec2 q = wp.xz + rjCloudSun.xy * (rjCloudSun.z - wp.y) - rjCloudXf.xy;",
    "  vec4 w = texture2D(rjCloudTex, q * rjCloudXf.z);",
    "  float c = (w.r + (texture2D(rjCloudTex, q * rjCloudXf.z * 0.23 + 0.31).g - 0.5) * 0.55 - 0.5 + 1.1 * rjCloudP.x) * 1.7 + smoothstep(0.575, 1.0, w.b) * rjCloudP.y * 0.9;",
    "  return 1.0 - smoothstep(0.12, 0.5, c) * rjCloudXf.w;",
    "}"
  ].join("\n");
  /** Inject cloud shadows into a MeshStandardMaterial's direct light (used by terrain and aircraft). */
  W.addCloudShadows = function (shader, worldPosVar) {
    Object.assign(shader.uniforms, W.cloudShadowU);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\n" + W.GLSL_CLOUDSHADOW)
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n{ float rjCs = rjCloudShadow(" + worldPosVar + "); reflectedLight.directDiffuse *= rjCs; reflectedLight.directSpecular *= rjCs; }");
  };

  /* ======================= QUALITY ======================= */
  W.QUALITY = {
    low: { radius: 3, lods: [40, 24, 16], bake: 10, treeR: 2, treeNear: 0, treeSpacing: 40, shadow: 0, clouds: 0.55, mist: 0, pixel: 1, post: true, std: false, reflect: false, cloudShadow: false, farN: 120, farSpacing: 420, farBN: 120 },
    medium: { radius: 4, lods: [64, 32, 20], bake: 14, treeR: 3, treeNear: 340, treeSpacing: 31, shadow: 2048, clouds: 1, mist: 140, pixel: 1.25, post: true, std: true, reflect: false, cloudShadow: true, farN: 170, farSpacing: 320, farBN: 140 },
    high: { radius: 6, lods: [96, 48, 24], bake: 16, treeR: 4, treeNear: 480, treeSpacing: 28, shadow: 2048, clouds: 1.3, mist: 220, pixel: 1.5, post: true, std: true, reflect: true, cloudShadow: true, farN: 210, farSpacing: 280, farBN: 150 },
    ultra: { radius: 7, lods: [128, 64, 32], bake: 20, treeR: 5, treeNear: 620, treeSpacing: 26, shadow: 4096, clouds: 1.5, mist: 300, pixel: 2, post: true, std: true, reflect: true, cloudShadow: true, farN: 250, farSpacing: 250, farBN: 160 }
  };

  /* ======================= INIT ======================= */
  W.init = function (renderer, scene) {
    W.renderer = renderer; W.scene = scene;
    W.sunDir = RJ.V3(0.3, 0.6, -0.7).normalize();
    W.hemi = new THREE.HemisphereLight(0xcfe6ff, 0x4b5a3a, 0.6);
    W.sun = new THREE.DirectionalLight(0xffffff, 1.0);
    W.sun.shadow.bias = -0.0004;
    W.sun.shadow.normalBias = 0.4;
    scene.add(W.hemi, W.sun, W.sun.target);
    W.sun.shadow.camera.layers.enable(5); // near-only city detail still casts shadows
    scene.fog = new THREE.Fog(0xbcd9ee, 6000, 9000);
    initTerrainMaterials();
    initVegetation();
    initSky(); initWater(); initFar(); initClouds(); initRain(); initWaterfallMat();
    if (RJ.trees) RJ.trees.init(renderer);
    if (RJ.lighting && RJ.lighting.envMap) W.setWaterEnv(RJ.lighting.envMap);
    initWorkers();
    W.setQuality(RJ.settings.quality);
    W.setEnvironment({ time: "golden", weather: "scattered" });
  };

  W.setQuality = function (q) {
    W.Q = W.QUALITY[q] || W.QUALITY.medium;
    W.radius = RJ.clamp(Math.round(W.Q.radius * RJ.settings.viewDist), 2, 9);
    W.viewRange = (W.radius + 0.5) * W.CH;
    const useShadow = RJ.settings.shadows && W.Q.shadow > 0;
    W.renderer.shadowMap.enabled = useShadow;
    W.sun.castShadow = useShadow;
    if (useShadow) {
      W.sun.shadow.mapSize.set(W.Q.shadow, W.Q.shadow);
      const sc = W.sun.shadow.camera;
      sc.left = sc.bottom = -200; sc.right = sc.top = 200; sc.near = 10; sc.far = 5000;
      if (W.sun.shadow.map) { W.sun.shadow.map.dispose(); W.sun.shadow.map = null; }
      sc.updateProjectionMatrix();
    }
    W.terrainMat = W.Q.std ? W.terrainStd : W.terrainLam || (W.terrainLam = RJ.ground.nearMaterial(W, { low: true })); RJ.ground.setLite(!W.Q.std, q === "high" || q === "ultra");
    W.terrainMat.needsUpdate = true;
    if (RJ.tex && RJ.tex.hq) RJ.tex.hq.value = q === "high" || q === "ultra" ? 1 : 0;
    resetChunks(); W.far.center = W.farB.center = null;
    if (W.skyMesh) W.skyMesh.scale.setScalar(W.viewRange * 0.92);
    if (W.camera) { W.camera.far = W.viewRange * 1.05 + 2000; W.camera.updateProjectionMatrix(); }
    setupReflection();
    setupCloudShadow();
    if (RJ.clouds) RJ.clouds.setQuality(q);
    W.shadowShedOn = false;
    W.clusters = null;
    if (W.env) W.setEnvironment(W.env);
  };

  /** Adaptive performance: halve the sun's shadow map under load (it's a single map fitted tightly round the jet). */
  W.setShadowShed = function (on) {
    if (!!on === !!W.shadowShedOn || !W.sun.castShadow || !W.Q.shadow) return;
    W.shadowShedOn = !!on;
    const n = on ? Math.max(1024, W.Q.shadow >> 1) : W.Q.shadow;
    W.sun.shadow.mapSize.set(n, n);
    if (W.sun.shadow.map) { W.sun.shadow.map.dispose(); W.sun.shadow.map = null; }
  };

  /* ======================= GIANT SHADOW CASTERS ======================= */
  // Structures far larger than the sun's shadow map (the Ye Monument) cast onto the terrain through a few capsules
  // ray-tested per pixel toward the sun, with a penumbra that widens with distance (the sun's 0.53° disc).
  W.giant = { a: { value: [] }, b: { value: [] }, n: { value: 0 }, on: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) } };
  for (let i = 0; i < 6; i++) { W.giant.a.value.push(new THREE.Vector4()); W.giant.b.value.push(new THREE.Vector4()); }
  const GIANT_SHADOW = [
    "if (rjGOn > 0.5) { float gsh = 1.0; vec3 ro = vWP, rd = normalize(rjGSun);",
    "  for (int i = 0; i < 6; i++) { if (float(i) >= rjGN) break;",
    "    vec3 pa = rjGA[i].xyz, ba = rjGB[i].xyz - pa, w0 = ro - pa; float r = rjGA[i].w;",
    "    float b = dot(rd, ba), c = dot(ba, ba), d = dot(rd, w0), e = dot(ba, w0), den = max(c - b * b, 1e-3);",
    "    float sg = clamp((e - b * d) / den, 0.0, 1.0); vec3 q = pa + ba * sg; float t = dot(q - ro, rd);",
    "    if (t > 0.0) { float dist = length(ro + rd * t - q); float pen = 0.0047 * t + 4.0; gsh = min(gsh, smoothstep(r - pen, r + pen, dist)); } }",
    "  gsh = mix(1.0, gsh, smoothstep(-0.02, 0.06, rjGSun.y));",
    "  reflectedLight.directDiffuse *= gsh; reflectedLight.directSpecular *= gsh; }"
  ].join("\n");

  /* ======================= TERRAIN MATERIALS ======================= */
  function initTerrainMaterials() {
    // js/ground.js: one surface shader for the chunks and the far terrain. Standard quality, and a lighter Low variant
    RJ.ground.init();
    W.terrainStd = RJ.ground.nearMaterial(W, { giant: GIANT_SHADOW, clouds: true });
  }

  function mergeGeos(parts) {
    // parts: [{geo, color:[r,g,b]}] -> one non-indexed geometry with vertex colors
    let total = 0;
    const flat = parts.map((p) => { const g = p.geo.index ? p.geo.toNonIndexed() : p.geo; total += g.attributes.position.count; return { g, c: p.color }; });
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let o = 0;
    for (const { g, c } of flat) {
      g.computeVertexNormals();
      const P = g.attributes.position, N = g.attributes.normal;
      for (let i = 0; i < P.count; i++, o++) {
        pos[o * 3] = P.getX(i); pos[o * 3 + 1] = P.getY(i); pos[o * 3 + 2] = P.getZ(i);
        nor[o * 3] = N.getX(i); nor[o * 3 + 1] = N.getY(i); nor[o * 3 + 2] = N.getZ(i);
        col[o * 3] = c[0]; col[o * 3 + 1] = c[1]; col[o * 3 + 2] = c[2];
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.computeBoundingSphere();
    return geo;
  }
  /* Foliage shading baked into the tree meshes: leaf vertices get rounded "canopy" normals (pointing out from the
   * crown's core, so a tree lights like a soft volume instead of a faceted cone), self-occlusion darkening toward the
   * inside and the bottom of each tier, a lighter sunlit crown, and per-vertex jitter so the facets break up. */
  function foliage(geo, cores) {
    const P = geo.attributes.position, N = geo.attributes.normal, Cc = geo.attributes.color;
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < P.count; i++) {
      if (Cc.getX(i) < 0.99) continue; // trunk
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      let best = cores[0], bd = Infinity;
      for (const c of cores) { const d = (x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2; if (d < bd) { bd = d; best = c; } }
      let nx = x - best[0], ny = (y - best[1]) * 0.7 + best[3] * 0.35, nz = z - best[2];
      const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      const fx = N.getX(i), fy = N.getY(i), fz = N.getZ(i);
      let mx = nx * 0.75 + fx * 0.25, my = ny * 0.75 + fy * 0.25, mz = nz * 0.75 + fz * 0.25; const ml = Math.hypot(mx, my, mz) || 1;
      N.setXYZ(i, mx / ml, my / ml, mz / ml);
      const rad = Math.min(1, Math.sqrt(bd) / best[3]);
      const ao = (0.5 + 0.5 * rad) * (0.78 + 0.22 * Math.min(1, Math.max(0, (y - best[1]) / best[3] + 0.6))) * (0.9 + rnd() * 0.2);
      const top = 1 + 0.12 * Math.max(0, ny);
      Cc.setXYZ(i, ao * top, ao * top * (1.0 + (rnd() - 0.5) * 0.06), ao * (0.96 + rnd() * 0.06));
    }
  }
  function jag(geo, amt, seed) {
    // ragged foliage: push vertices in/out with a deterministic hash so silhouettes aren't perfect cones and spheres
    const P = geo.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453, r = (h - Math.floor(h)) - 0.5;
      const k = 1 + r * amt; P.setXYZ(i, x * k, y + r * amt * 1.2, z * k);
    }
    return geo;
  }
  function initVegetation() {
    const trunk = [0.32, 0.22, 0.14], leaf = [1, 1, 1];
    // conifer: six ragged tiers narrowing to a spire
    const con = [], coresC = [];
    const t1 = new THREE.CylinderGeometry(0.35, 0.65, 6, 6); t1.translate(0, 3, 0); con.push({ geo: t1, color: trunk });
    const tiers = [[5.0, 5.2, 5.0], [4.3, 4.8, 7.6], [3.6, 4.4, 10.0], [2.9, 4.0, 12.3], [2.1, 3.6, 14.4], [1.2, 3.4, 16.4]];
    tiers.forEach(([r, h, y], k) => { const c = jag(new THREE.ConeGeometry(r, h, 9, 2), 0.22, k * 3.1); c.translate(0, y, 0); con.push({ geo: c, color: leaf }); coresC.push([0, y - h * 0.15, 0, r]); });
    W.TREE_SCALE = 4;
    W.conifer = mergeGeos(con); foliage(W.conifer, coresC);
    // broadleaf: a crown of overlapping lumpy blobs on a forked trunk
    const brd = [], coresB = [];
    const t2 = new THREE.CylinderGeometry(0.4, 0.75, 7, 6); t2.translate(0, 3.5, 0); brd.push({ geo: t2, color: trunk });
    const blobs = [[0, 10, 0, 4.4], [2.6, 9, 1.2, 3.2], [-2.4, 9.4, -1.0, 3.3], [0.8, 12.6, -1.6, 3.0], [-1.0, 12.2, 1.8, 2.8], [1.6, 7.6, -2.2, 2.6]];
    blobs.forEach(([x, y, z, r], k) => { const b = jag(new THREE.IcosahedronGeometry(r, 1), 0.28, k * 5.7); b.scale(1, 0.85, 1); b.translate(x, y, z); brd.push({ geo: b, color: leaf }); coresB.push([0, 10, 0, 6.2]); });
    W.broadleaf = mergeGeos(brd); foliage(W.broadleaf, coresB);
    const r1 = new THREE.DodecahedronGeometry(1, 0); r1.scale(1.3, 0.7, 1);
    W.rockGeo = RJ.nearfield ? RJ.nearfield.rockGeo() : mergeGeos([{ geo: r1, color: [1, 1, 1] }]);
    W.treeMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    // backlit leaves glow a little (light through the canopy edge), and distant forest keeps some texture
    W.treeMat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n#if NUM_DIR_LIGHTS > 0\n{ vec3 rjV = -normalize(vViewPosition); float rjBl = pow(max(dot(rjV, directionalLights[0].direction), 0.0), 4.0); reflectedLight.indirectDiffuse += directionalLights[0].color * diffuseColor.rgb * rjBl * 0.35; }\n#endif");
    };
    W.rockMat = RJ.nearfield ? RJ.nearfield.rockMat() : new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  }

  /* ======================= CHUNK STREAMING (Web Workers) ======================= */
  W.chunks = new Map();
  W.pending = new Map();
  W.ready = [];
  W.falls = [];
  let reqSeq = 0;
  const key = (cx, cz) => cx + "," + cz;

  function initWorkers() {
    W.workers = [];
    try {
      const src = [
        "var makeTerrainGen = " + RJ.makeTerrainGen.toString() + ";",
        "var gen = makeTerrainGen();",
        "self.onmessage = function (e) {",
        "  var r = e.data; if (r.type === 'dem') { gen.setDEM(r.grids, r.sf); return; }",
        "  if (r.type === 'sites') { gen.setSites(r.sites || []); return; }", // sent once per plan, not with every request
        "  gen.setAirbase(r.ab);",
        "  if (r.type === 'far') { var fo = gen.buildFar(r); self.postMessage(fo, [fo.pos.buffer, fo.nor.buffer, fo.col.buffer, fo.cov0.buffer, fo.cov1.buffer, fo.aux.buffer, fo.vis.buffer, fo.index.buffer]); return; }",
        "  var o = gen.buildChunk(r); o.reqId = r.reqId;",
        "  var tr = [o.pos.buffer, o.nor.buffer, o.col.buffer, o.shade.buffer, o.cov0.buffer, o.cov1.buffer, o.aux.buffer, o.index.buffer, o.heights.buffer, o.treeData.buffer, o.rockData.buffer, o.falls.buffer];",
        "  if (o.wpos) { tr.push(o.wpos.buffer); tr.push(o.winfo.buffer); }",
        "  self.postMessage(o, tr);",
        "};"
      ].join("\n");
      const url = URL.createObjectURL(new Blob([src], { type: "application/javascript" }));
      const n = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 4) - 1));
      for (let i = 0; i < n; i++) {
        const slot = { w: new Worker(url), busy: 0 };
        if (W.dem || W.demSF) slot.w.postMessage({ type: "dem", grids: W.dem, sf: W.demSF });
        slot.w.onmessage = (e) => { slot.busy = Math.max(0, slot.busy - 1); if (e.data.far) applyFar(e.data); else onChunkData(e.data); };
        slot.w.onerror = (e) => { console.warn("Terrain worker failed; building on the main thread instead.", e.message || e); workersFailed(); };
        W.workers.push(slot);
      }
    } catch (e) { console.warn("Web Workers unavailable; building terrain on the main thread.", e); W.workers = []; }
  }
  function workersFailed() {
    W.workers.forEach((s) => { try { s.w.terminate(); } catch (e) { /* already gone */ } });
    W.workers = [];
    W.pending.clear();
  }
  function onChunkData(d) {
    const k = key(d.cx, d.cz), p = W.pending.get(k);
    if (!p || p.reqId !== d.reqId) return; // superseded
    W.pending.delete(k);
    W.ready.push(d);
  }
  function makeReq(it) {
    return {
      cx: it.cx, cz: it.cz, lod: it.lod, n: W.Q.lods[it.lod], size: W.CH, bakeN: it.lod === 0 ? W.Q.bake : it.lod === 1 ? 12 : 8,
      sun: [W.lightDir.x, W.lightDir.y, W.lightDir.z], sunKey: W.sunKey, trees: it.trees, near: it.lod === 0, treeSpacing: W.Q.treeSpacing,
      ab: W.airbase || null, reqId: ++reqSeq
    };
  }
  /** A request to a worker; the planned places go ahead of it whenever they have changed. */
  function post(slot, req) {
    if (slot.sites !== W.sites) { slot.sites = W.sites; slot.w.postMessage({ type: "sites", sites: W.sites }); }
    slot.w.postMessage(req);
  }
  function request(it) {
    const req = makeReq(it);
    if (W.workers.length) {
      let best = W.workers[0];
      for (const s of W.workers) if (s.busy < best.busy) best = s;
      best.busy++;
      W.pending.set(key(it.cx, it.cz), req);
      post(best, req);
    } else {
      gen.setAirbase(W.airbase || null); gen.setSites(W.sites);
      createChunk(gen.buildChunk(req));
    }
  }

  function resetChunks() {
    for (const ch of W.chunks.values()) disposeChunk(ch);
    W.chunks.clear(); W.pending.clear(); W.ready.length = 0;
    W.falls.length = 0;
  }
  function disposeChunk(ch) {
    W.scene.remove(ch.mesh); ch.mesh.geometry.dispose();
    if (ch.water) { W.scene.remove(ch.water); ch.water.geometry.dispose(); }
    for (const m of ch.extras) { W.scene.remove(m); if (m.isInstancedMesh && m.dispose) m.dispose(); else if (m.userData.rjTree) { m.geometry.index = null; m.geometry.deleteAttribute("position"); m.geometry.dispose(); } else if (m.geometry && m.geometry !== W.conifer && m.geometry !== W.broadleaf && m.geometry !== W.rockGeo) m.geometry.dispose(); }
    for (const f of ch.falls) { const i = W.falls.indexOf(f); if (i >= 0) W.falls.splice(i, 1); }
  }

  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();
  function createChunk(d) {
    const k = key(d.cx, d.cz), old = W.chunks.get(k);
    if (old) disposeChunk(old);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(d.pos, 3));
    geo.setAttribute("normal", new THREE.BufferAttribute(d.nor, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(d.col, 3));
    geo.setAttribute("cov0", new THREE.BufferAttribute(d.cov0, 4, true)); geo.setAttribute("cov1", new THREE.BufferAttribute(d.cov1, 4, true)); geo.setAttribute("aux", new THREE.BufferAttribute(d.aux, 2)); // ground cover (js/ground.js)
    geo.setAttribute("shade", new THREE.BufferAttribute(d.shade, 3)); // sun visibility, AO, eroded-mountain mask
    geo.setIndex(new THREE.BufferAttribute(d.index, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, W.terrainMat);
    mesh.position.set(d.cx * W.CH, 0, d.cz * W.CH);
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false; mesh.updateMatrix();
    W.scene.add(mesh);
    const ch = { cx: d.cx, cz: d.cz, lod: d.lod, n: d.n, step: d.step, x0: d.x0, z0: d.z0, heights: d.heights, mesh, water: null, extras: [], falls: [], sunKey: d.sunKey, trees: d.trees, sea: false };
    if (d.wpos) {
      const wg = new THREE.BufferGeometry();
      wg.setAttribute("position", new THREE.BufferAttribute(d.wpos, 3));
      wg.setAttribute("winfo", new THREE.BufferAttribute(d.winfo, 2));
      wg.setIndex(new THREE.BufferAttribute(d.index.subarray(0, d.n * d.n * 6), 1));
      wg.computeBoundingSphere();
      const wm = new THREE.Mesh(wg, W.waterMat);
      wm.position.copy(mesh.position);
      wm.layers.set(1);
      wm.renderOrder = 2;
      wm.matrixAutoUpdate = false; wm.updateMatrix();
      W.scene.add(wm);
      ch.water = wm;
      for (let i = 1; i < d.winfo.length; i += 2) if (d.winfo[i] > 0.5 && d.winfo[i - 1] > 0) { ch.sea = true; break; }
    }
    const addInstanced = (geoI, mat, list, stride, fill) => {
      const count = list.length / stride;
      if (!count) return;
      const im = new THREE.InstancedMesh(geoI, mat, count);
      for (let i = 0; i < count; i++) fill(im, i, list, i * stride);
      im.position.copy(mesh.position);
      im.receiveShadow = true;
      im.matrixAutoUpdate = false; im.updateMatrix();
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      W.scene.add(im); ch.extras.push(im);
    };
    if (d.treeData && d.treeData.length && RJ.trees && RJ.trees.ready) { ch.treeData = d.treeData; RJ.trees.chunk(d, mesh, ch.extras); if (d.lod === 0) RJ.trees.dirty = true; }
    if (d.rockData && d.rockData.length) {
      addInstanced(W.rockGeo, W.rockMat, Array.from(d.rockData), 5, (im, i, L, o) => {
        const s = L[o + 3];
        _e.set(L[o + 4] * 3, L[o + 4] * 6, L[o + 4] * 2);
        _q.setFromEuler(_e);
        _m4.compose(_p.set(L[o] - d.cx * W.CH, L[o + 1], L[o + 2] - d.cz * W.CH), _q, _s.set(s, s * 0.8, s));
        im.setMatrixAt(i, _m4);
        const g = 0.38 + L[o + 4] * 0.12;
        im.setColorAt(i, _c.setRGB(g, g * 0.97, g * 0.94));
      });
    }
    if (d.falls && d.falls.length) for (let i = 0; i < d.falls.length; i += 6) {
      const f = buildWaterfall(d.falls.subarray(i, i + 6));
      if (f) { W.scene.add(f.mesh); ch.extras.push(f.mesh); ch.falls.push(f); W.falls.push(f); }
    }
    W.chunks.set(k, ch);
  }

  function sampleChunk(ch, x, z) {
    const fx = (x - ch.x0) / ch.step, fz = (z - ch.z0) / ch.step;
    const N1 = ch.n + 1;
    const i = RJ.clamp(Math.floor(fx), 0, ch.n - 1), j = RJ.clamp(Math.floor(fz), 0, ch.n - 1);
    const u = RJ.clamp(fx - i, 0, 1), v = RJ.clamp(fz - j, 0, 1);
    const H = ch.heights, a = H[j * N1 + i], b = H[j * N1 + i + 1], c = H[(j + 1) * N1 + i], d = H[(j + 1) * N1 + i + 1];
    if (Math.abs(a - d) < Math.abs(b - c)) return u > v ? a + (b - a) * u + (d - b) * v : a + (d - c) * u + (c - a) * v; // the mesh's split (terrain-gen.js)
    if (u + v <= 1) return a + (b - a) * u + (c - a) * v;
    return d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  /** Terrain height matching the rendered mesh where loaded. */
  W.terrainHeight = function (x, z) {
    const ch = W.chunks.get(key(Math.round(x / W.CH), Math.round(z / W.CH)));
    return ch ? sampleChunk(ch, x, z) : gen.height(x, z);
  };
  /** Surface height for collisions: terrain, rivers and lakes, or the sea. */
  W.ground = (x, z) => {
    // the sea is a floor everywhere except the dive zone, where you can fly down to the seabed
    let g = W.terrainHeight(x, z);
    if (!(RJ.realms && RJ.realms.diveAt(x, z))) g = Math.max(g, 0);
    if (W.castle) g = Math.max(g, RJ.castle.heightAt(x, z));
    if (RJ.atlas && RJ.atlas.built) g = Math.max(g, RJ.atlas.heightAt(x, z));
    return g;
  };
  W.isWaterAt = function (x, z) {
    if (RJ.carrier && RJ.carrier.site && RJ.carrier.onDeck(x, z)) return false;
    if (RJ.realms && RJ.realms.diveAt(x, z)) return false;
    if (RJ.lifekit && RJ.lifekit.afloat && RJ.lifekit.afloat(x, z) > -1e8) return false; // on a floating isle
    if (RJ.atlas && RJ.atlas.built && RJ.atlas.waterAt(x, z)) return true;
    const f = gen.fields(x, z);
    return f.h < 0.5 || (f.wl > -1e8 && f.wl > f.h);
  };

  W.updateChunks = function (pos, budgetMs) {
    const cx0 = Math.round(pos.x / W.CH), cz0 = Math.round(pos.z / W.CH);
    const R = W.radius;
    for (const [k, ch] of W.chunks) {
      if (Math.max(Math.abs(ch.cx - cx0), Math.abs(ch.cz - cz0)) > R + 1) { disposeChunk(ch); W.chunks.delete(k); }
    }
    // finished chunks are turned into meshes under a time budget (spread over frames to avoid hitches); the ring
    // around the jet is never held back, and at least one chunk is made each frame
    let made = 0;
    const tb = performance.now(), bud = budgetMs >= 20 ? 1e9 : 3.5;
    while (W.ready.length && made < 6) {
      const near = W.ready.findIndex((q) => Math.max(Math.abs(q.cx - cx0), Math.abs(q.cz - cz0)) <= 1);
      if (made > 0 && near < 0 && performance.now() - tb > bud) break;
      const d = near >= 0 ? W.ready.splice(near, 1)[0] : W.ready.shift();
      if (Math.max(Math.abs(d.cx - cx0), Math.abs(d.cz - cz0)) <= R + 1) createChunk(d);
      made++;
    }
    const need = [];
    let sea = false;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      const d = Math.max(Math.abs(dx), Math.abs(dz));
      const lod = d <= 1 ? 0 : d <= 3 ? 1 : 2;
      const trees = W.Q.treeR > 0 && d <= W.Q.treeR;
      const cx = cx0 + dx, cz = cz0 + dz, k = key(cx, cz);
      const ch = W.chunks.get(k), pend = W.pending.get(k);
      if (ch && ch.sea && d <= 2) sea = true;
      if (pend && pend.lod === lod && pend.trees === trees && pend.sunKey === W.sunKey) continue;
      if (!ch || ch.lod !== lod || ch.trees !== trees) need.push({ cx, cz, lod, trees, d });
      else if (ch.sunKey !== W.sunKey) need.push({ cx, cz, lod, trees, d: d + 20 });
    }
    W.seaNear = sea;
    // nearest ring with a missing chunk: the far terrain fills in there so fast flight never shows a hole
    let miss = R + 1;
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (!W.chunks.has(key(cx0 + dx, cz0 + dz))) miss = Math.min(miss, Math.max(Math.abs(dx), Math.abs(dz)));
    W.loadedR = miss > R ? null : Math.max(0, (miss - 0.5) * W.CH - Math.max(Math.abs(pos.x - cx0 * W.CH), Math.abs(pos.z - cz0 * W.CH)));
    need.sort((a, b) => a.d - b.d);
    if (W.workers.length) {
      const cap = W.workers.length * 2;
      for (const it of need) {
        if (W.pending.size >= cap + (it.d <= 1 ? 3 : 0)) break;
        request(it);
      }
    } else {
      const t0 = performance.now();
      for (const it of need) { request(it); if (performance.now() - t0 > budgetMs) break; }
    }
    return need.length + W.pending.size + W.ready.length;
  };

  /** Build every chunk around a point, yielding so a progress bar can paint. */
  W.prepare = async function (pos, onProgress) {
    let total = 0, left = Infinity, guard = 0;
    while (left > 0 && guard++ < 6000) {
      left = W.updateChunks(pos, 40);
      total = Math.max(total, left);
      if (onProgress) onProgress(total ? 1 - left / total : 1);
      if (left > 0) await new Promise((r) => setTimeout(r, W.workers.length ? 16 : 0));
    }
    for (let i = 0; i < 60; i++) hazeStandIns(9); // light the landmarks' far stand-ins now, so their shaders are built while loading
    hazeDraw();
  };

  /* ======================= WATERFALLS ======================= */
  function initWaterfallMat() {
    W.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, light: { value: 1 } }]), W.atmoUniforms()),
      vertexShader: ["varying vec2 vUv;", "#include <fog_pars_vertex>", "void main(){ vUv = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;", "#include <fog_vertex>", "}"].join("\n"),
      fragmentShader: [
        "uniform float time; uniform float light; varying vec2 vUv;",
        GLSL_NOISE,
        "#include <fog_pars_fragment>",
        "void main(){",
        "  float s = vUv.x, t = vUv.y;",
        "  float flow = rjVN(vec2(s * 7.0, t * 9.0 - time * 2.2)) * 0.6 + rjVN(vec2(s * 17.0, t * 26.0 - time * 3.6)) * 0.4;",
        "  float edge = smoothstep(0.0, 0.22, s) * (1.0 - smoothstep(0.78, 1.0, s));",
        "  float a = edge * (0.45 + 0.55 * flow) * 0.9 * smoothstep(0.0, 0.05, t);",
        "  vec3 col = mix(vec3(0.66, 0.76, 0.82), vec3(1.0), flow) * light;",
        "  gl_FragColor = vec4(col, a);",
        "#include <fog_fragment>",
        "}"
      ].join("\n")
    });
  }
  function buildWaterfall(f) {
    const tx = f[0], ty = f[1], tz = f[2], bx = f[3], by = f[4], bz = f[5];
    const len = Math.hypot(bx - tx, bz - tz);
    if (len < 10) return null;
    const dx = (bx - tx) / len, dz = (bz - tz) / len, px = -dz, pz = dx;
    const width = 12 + Math.abs(Math.sin(tx * 0.13)) * 10;
    const K = 14, pos = [], uv = [], idx = [];
    for (let k = 0; k <= K; k++) {
      const t = k / K;
      const x = tx + (bx - tx) * t, z = tz + (bz - tz) * t;
      const y = Math.max(gen.height(x, z) + 2.5, by + 0.5, ty + (by - ty) * t);
      for (const s of [-0.5, 0.5]) { pos.push(x + px * width * s, y, z + pz * width * s); uv.push(s + 0.5, t); }
      if (k < K) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, W.fallMat);
    mesh.renderOrder = 3;
    return { mesh, base: RJ.V3(bx, by + 2, bz), top: RJ.V3(tx, ty, tz), width, t: Math.random() };
  }

  /* ======================= REGIONS & AIRBASE ======================= */
  const regionCache = {};
  const REGION_TEST = {
    mountains: (f) => f.mtn > 0.7 && f.land > 0.95 && f.canyon > 0.5 && f.wl < -1e8,
    canyon: (f) => f.dry > 0.55 && f.canyon > 0.92 && f.land > 0.97,
    desert: (f) => f.dry > 0.75 && f.land > 0.97 && f.canyon < 0.2,
    ocean: (f) => f.land < 0.03,
    forest: (f) => f.dry < 0.05 && f.mtn < 0.35 && f.land > 0.97 && f.h > 120 && f.h < 700,
    clouds: (f) => f.mtn > 0.6 && f.land > 0.95
  };
  W.findRegion = function (type) {
    if (type === "nyc" && RJ.nyc) { const s = RJ.nyc.spawn(); return { x: s.x, z: s.z, yaw: s.yaw, alt: s.alt }; }
    if (type === "sf" && RJ.sf) return RJ.sf.spawn();
    if (type === "ye" && RJ.ye && RJ.ye.spawn()) return RJ.ye.spawn();
    if (type === "leaf" && RJ.village && RJ.village.spawn()) return RJ.village.spawn();
    if (RJ.cities && RJ.cities.SPEC[type]) { const s = RJ.cities.spawn(type); if (s) { RJ.cities.ensure(type); return s; } }
    if (regionCache[type]) return regionCache[type];
    const test = REGION_TEST[type] || REGION_TEST.mountains;
    const step = type === "canyon" ? 600 : 1500;
    let best = null;
    let x = 0, z = 0, dx = 1, dz = 0, segLen = 1, segPassed = 0, turns = 0;
    for (let k = 0; k < 60000 && !best; k++) {
      const f = gen.fields(x * step, z * step);
      if (test(f)) best = { x: x * step, z: z * step, f };
      x += dx; z += dz; segPassed++;
      if (segPassed === segLen) { segPassed = 0; const t = dx; dx = -dz; dz = t; turns++; if (turns % 2 === 0) segLen++; }
    }
    if (!best) best = { x: 0, z: 0, f: gen.fields(0, 0) };
    let yaw = 0;
    if (type === "canyon" || type === "mountains") {
      const e = 60, cvAt = (a, b) => gen.fields(a, b).cv;
      const gx = cvAt(best.x + e, best.z) - cvAt(best.x - e, best.z), gz = cvAt(best.x, best.z + e) - cvAt(best.x, best.z - e);
      const dir = RJ.V3(-gz, 0, gx).normalize();
      yaw = Math.atan2(-dir.x, -dir.z);
    } else yaw = Math.random() * Math.PI * 2;
    regionCache[type] = { x: best.x, z: best.z, yaw };
    return regionCache[type];
  };

  /** Plan an airbase pad: runway along the valley heading at the valley floor elevation. */
  W.planAirbase = function (x, z, yaw) {
    const dx = -Math.sin(yaw), dz = -Math.cos(yaw), len = 5000; // long enough for heavy jets to get airborne
    const hs = [];
    gen.setAirbase(null);
    for (let i = -9; i <= 9; i++) for (const off of [-60, 0, 60, 200]) hs.push(gen.height(x + dx * i * 280 - dz * off, z + dz * i * 280 + dx * off));
    hs.sort((a, b) => a - b);
    const elev = Math.max(8, hs[Math.floor(hs.length * 0.35)]);
    return { x, z, dx, dz, yaw, len, halfW: 330, side: 140, elev };
  };
  /** Castle site {x, z, r, fall, elev, rot}: flattens a summit and builds the fortress on it. */
  W.sites = [];
  /** Replace the landmark terrain sites (plateaus, pads, lakes) and rebuild the terrain. */
  W.setSites = function (list) {
    W.sites = (list || []).concat(W.castle ? [Object.assign({ type: "plateau", kind: "castle" }, W.castle)] : []);
    gen.setSites(W.sites);
    resetChunks(); W.far.center = W.farB.center = null;
  };
  W.setCastle = function (c) {
    W.castle = c || null;
    W.sites = W.sites.filter((x) => x.kind !== "castle").concat(c ? [Object.assign({ type: "plateau", kind: "castle" }, c)] : []);
    gen.setSites(W.sites); W.far.center = W.farB.center = null;
    if (W.castleGroup) { W.scene.remove(W.castleGroup); RJ.castle.dispose(W.castleGroup); W.castleGroup = null; }
    resetChunks();
    if (c) { W.castleGroup = RJ.castle.build(c); W.scene.add(W.castleGroup); }
  };
  W.setAirbase = function (ab) {
    W.airbase = ab || null;
    gen.setAirbase(W.airbase);
    if (W.airbaseGroup) { W.scene.remove(W.airbaseGroup); W.airbaseGroup = null; }
    resetChunks();
    if (ab) { W.airbaseGroup = buildAirbase(ab); W.scene.add(W.airbaseGroup); W.airbaseLights = W.airbaseGroup.userData.lights; if (W.duskLights === false) W.airbaseLights.visible = false; } else W.airbaseLights = null;
  };


  /* ---- runway textures (canvas, drawn once per airbase) ---- */
  // The grain of the paving is painted once and laid down as a repeating tile: speck by speck, one airport took some
  // 68,000 fills and stopped the game for 0.2 s and more when it came into range.
  let grain = null;
  function paveGrain() {
    if (grain) return grain;
    const N = 384, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d");
    for (let i = 0; i < N * N / 40; i++) { const v = 52 + Math.random() * 36; g.fillStyle = `rgba(${v},${v},${v + 3},0.45)`; g.fillRect(Math.random() * N, Math.random() * N, 1.5, 1.5); }
    return (grain = c);
  }
  function pave(g, w, h, base, slabs) {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const ox = Math.random() * 384 | 0, oy = Math.random() * 384 | 0;
    g.save(); g.translate(-ox, -oy); g.fillStyle = g.createPattern(paveGrain(), "repeat"); g.fillRect(ox, oy, w, h); g.restore();
    if (slabs) {
      // concrete slabs ~7.6 m wide with sealed joints; each slab a slightly different shade
      const sw = w / 6, sl = slabs;
      for (let y = 0; y < h; y += sl) for (let x = 0; x < w; x += sw) { g.fillStyle = `rgba(${Math.random() < 0.5 ? "255,255,255" : "0,0,0"},${0.025 + Math.random() * 0.04})`; g.fillRect(x, y, sw, sl); }
      g.fillStyle = "rgba(18,18,18,0.55)";
      for (let x = sw; x < w; x += sw) g.fillRect(x - 0.6, 0, 1.2, h);
      for (let y = sl; y <= h; y += sl) g.fillRect(0, y - 0.6, w, 1.2);
    }
  }
  const PAINT = "#e8e6dc", YEL = "#e0b326";
  // middle section: 46 m × 120 m per tile (256 × 1024 px), centreline 36 m dash / 24 m gap
  function runwayMidTex() {
    const W2 = 256, H2 = 1024, mx = W2 / 46, my = H2 / 120;
    const c = document.createElement("canvas"); c.width = W2; c.height = H2; const g = c.getContext("2d");
    pave(g, W2, H2, "#45474a", 7.5 * my);
    for (let i = 0; i < 14; i++) { g.fillStyle = "rgba(20,20,20,0.18)"; g.fillRect(W2 / 2 + (Math.random() - 0.5) * 60, Math.random() * H2, 3 + Math.random() * 6, 30 + Math.random() * 120); }
    g.fillStyle = PAINT;
    g.fillRect(1 * mx, 0, 0.9 * mx, H2); g.fillRect(W2 - 1.9 * mx, 0, 0.9 * mx, H2);
    for (const y0 of [0, 60]) g.fillRect(W2 / 2 - 0.45 * mx, y0 * my, 0.9 * mx, 36 * my);
    const t = new THREE.CanvasTexture(c); t.anisotropy = RJ.aniso(); return t;
  }
  // threshold / touchdown section: threshold at the canvas bottom, junction with the middle at the top
  function runwayEndTex(num, len) {
    const W2 = 512, H2 = 2048, mx = W2 / 46, my = H2 / len;
    const c = document.createElement("canvas"); c.width = W2; c.height = H2; const g = c.getContext("2d");
    pave(g, W2, H2, "#45474a", 7.5 * my);
    const Y = (d) => H2 - d * my; // d = metres from the threshold
    // tyre rubber in the touchdown zone
    for (let i = 0; i < 260; i++) { const d = 180 + Math.random() * 520, x = W2 / 2 + (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 7) * mx; g.fillStyle = `rgba(12,12,12,${0.08 + Math.random() * 0.12})`; g.fillRect(x, Y(d), 0.6 * mx + Math.random() * mx, -(8 + Math.random() * 40) * my); }
    g.fillStyle = PAINT;
    g.fillRect(1 * mx, 0, 0.9 * mx, H2); g.fillRect(W2 - 1.9 * mx, 0, 0.9 * mx, H2); // edge stripes
    // threshold "piano keys": 8 each side, 1.8 m wide, 30 m long
    for (let k = 0; k < 8; k++) for (const sd of [-1, 1]) { const x = W2 / 2 + sd * (3 + k * 2.4 + 0.9) * mx; g.fillRect(x - 0.9 * mx, Y(36), 1.8 * mx, 30 * my); }
    // runway designator, 9 m tall glyphs drawn tall to survive the along-runway squash
    g.save(); g.translate(W2 / 2, Y(60)); g.scale(1, (18 * my) / 120); g.font = "bold 140px sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(num, 0, 0); g.restore();
    // touchdown zone bars (3-3-2-2-1-1 pairs) and the big aiming point blocks at 300 m
    const tdz = [[150, 3], [450, 2], [600, 2], [750, 1], [900, 1]];
    for (const [d, n] of tdz) if (d < len - 10) for (const sd of [-1, 1]) for (let k = 0; k < n; k++) { const x = W2 / 2 + sd * (6 + k * 2.6) * mx; g.fillRect(x - 0.9 * mx, Y(d + 22.5), 1.8 * mx, 22.5 * my); }
    for (const sd of [-1, 1]) g.fillRect(W2 / 2 + sd * 9.5 * mx - 5 * mx, Y(400), 10 * mx, 50 * my);
    // centreline: dashes phased from the junction so they continue into the middle tiles
    for (let s = 0; s < len; s += 60) { const top = s, bot = Math.min(s + 36, len - 90); if (bot > top) g.fillRect(W2 / 2 - 0.45 * mx, top * my, 0.9 * mx, (bot - top) * my); }
    const t = new THREE.CanvasTexture(c); t.anisotropy = RJ.aniso(); return t;
  }
  function shoulderTex() {
    const c = document.createElement("canvas"); c.width = 64; c.height = 512; const g = c.getContext("2d");
    pave(g, 64, 512, "#3b3d3e", 0);
    g.fillStyle = YEL; for (let y = 0; y < 512; y += 64) { g.save(); g.translate(32, y + 32); g.rotate(0.9); g.fillRect(-30, -2, 60, 4); g.restore(); }
    const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 40); return t;
  }
  function blastPadTex() {
    const c = document.createElement("canvas"); c.width = 256; c.height = 512; const g = c.getContext("2d");
    pave(g, 256, 512, "#3a3c3d", 0);
    g.strokeStyle = YEL; g.lineWidth = 14;
    for (let y = 40; y < 512; y += 90) { g.beginPath(); g.moveTo(8, y + 70); g.lineTo(128, y); g.lineTo(248, y + 70); g.stroke(); }
    return new THREE.CanvasTexture(c);
  }
  function taxiwayTex() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 256; const g = c.getContext("2d");
    pave(g, 128, 256, "#3e4042", 0);
    g.fillStyle = YEL; g.fillRect(62, 0, 4, 256); g.fillRect(4, 0, 3, 256); g.fillRect(10, 0, 3, 256); g.fillRect(115, 0, 3, 256); g.fillRect(121, 0, 3, 256);
    return new THREE.CanvasTexture(c);
  }
  function holdShortTex() {
    const c = document.createElement("canvas"); c.width = 256; c.height = 32; const g = c.getContext("2d");
    g.fillStyle = YEL; g.fillRect(0, 2, 256, 5); g.fillRect(0, 10, 256, 5);
    for (let x = 0; x < 256; x += 24) { g.fillRect(x, 18, 14, 5); g.fillRect(x, 26, 14, 5); }
    return new THREE.CanvasTexture(c);
  }
  function sockTex() {
    const c = document.createElement("canvas"); c.width = 128; c.height = 8; const g = c.getContext("2d");
    for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? "#f2f2f2" : "#ff6a1a"; g.fillRect(i * 25.6, 0, 25.6, 8); }
    return new THREE.CanvasTexture(c);
  }
  /** Night-only animation: rabbit flashers sweep in to each threshold twice a second; PAPI shows the camera's glide path. */
  W.updateRunway = function (dt, cam) {
    const g = W.airbaseGroup, r = g && g.userData.rwy; if (!r || !W.airbaseLights || !W.airbaseLights.visible) return;
    r.t = (r.t + dt * 2) % 1;
    r.poles.forEach(([[z0, y0], [z1, y1]], e) => { const k = r.t; _m4.makeTranslation(0, y0 + (y1 - y0) * k, z0 + (z1 - z0) * k); r.rab.setMatrixAt(e, _m4); });
    r.rab.instanceMatrix.needsUpdate = true;
    if (!cam) return;
    _p.copy(cam.position); g.worldToLocal(_p);
    r.papiPos.forEach(([x, z, sg], i) => {
      const d = Math.max(1, (z - _p.z) * sg), ang = Math.atan2(_p.y - 0.9, d) * 57.3;
      const red = ang < 2.5 + (3 - (i % 4)) * 0.33; // the inner units turn red first as you sink below 3°
      r.papi.setColorAt(i, red ? _c.setRGB(2.4, 0.25, 0.2) : _c.setRGB(2.4, 2.4, 2.3));
    });
    r.papi.instanceColor.needsUpdate = true;
  };

  /** Runway designator for a landing heading (degrees): 01–36. */
  W.rwyNum = (hdg) => String(Math.round((((hdg % 360) + 360) % 360) / 10) % 36 || 36).padStart(2, "0");
  /**
   * The airbase scene for a runway pad. `ab.opt` (all optional) scales it into other airfields:
   * rw runway width · S lateral/apron scale · hangars · terminal · tanks · als (approach light system) · parked (aircraft ids)
   * · vehicles · lite (no parked aircraft, fewer lights). Without it this is the classic 5 km mountain airbase.
   */
  function buildAirbase(ab) {
    const grp = new THREE.Group();
    grp.position.set(ab.x, ab.elev, ab.z);
    grp.rotation.y = ab.yaw;
    const old = (grp.userData.old = new THREE.Group()); grp.add(old); // simple buildings: far version of a detailed airfield (js/loc-airbase.js), or all there is
    const L = ab.len, O = ab.opt || {}, S = O.S || 1, own = (grp.userData.tex = []);
    const T = (t) => (own.push(t), t); // textures this airfield owns (freed when it unloads)
    const mat = (c, r = 0.9, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });
    const tx = (m, k, s) => (RJ.tex ? RJ.tex.detail(m, k, { scale: s, albedo: 0.55, normal: 0.6 }) : m); // real concrete / asphalt grain
    // Every paved surface is cut into ~40 m sections. The world bends down with distance (earth curvature, done
    // per vertex), so one long two-triangle sheet sagged below the flattened terrain mid-way and grass showed through.
    const flatS = (w, l, x, z, y, m, rot) => {
      const g = new THREE.PlaneGeometry(w, l, Math.max(1, Math.round(w / 60)), Math.max(1, Math.ceil(l / 40)));
      const p = new THREE.Mesh(g, m); p.rotation.x = -Math.PI / 2; if (rot) p.rotation.z = rot; p.position.set(x, y, z); p.receiveShadow = true; grp.add(p); return p;
    };
    const RW = O.rw || 46, END = Math.min(900, L * 0.42);
    const mid = Math.max(120, Math.floor((L - 2 * END) / 120) * 120), endL = (L - mid) / 2;
    // graded strip + paved shoulders, overruns with blast-pad chevrons beyond both ends
    flatS(RW + 64, L + 420, 0, 0, 0.1, tx(mat(0x4f5348, 1), "concrete", 6));
    const sh = tx(new THREE.MeshStandardMaterial({ map: T(shoulderTex()), roughness: 0.95 }), "asphalt", 8);
    for (const sx of [-(RW / 2 + 5), RW / 2 + 5]) flatS(10, L + 300, sx, 0, 0.22, sh);
    const bp = new THREE.MeshStandardMaterial({ map: T(blastPadTex()), roughness: 0.95 });
    flatS(RW, 150, 0, L / 2 + 75, 0.3, bp);
    flatS(RW, 150, 0, -L / 2 - 75, 0.3, bp, Math.PI);
    // runway: two detailed threshold/touchdown sections and a tiled middle whose centreline dashes line up with them
    const midTex = T(runwayMidTex()); midTex.wrapT = THREE.RepeatWrapping; midTex.repeat.set(1, mid / 120);
    flatS(RW, mid, 0, 0, 0.35, tx(new THREE.MeshStandardMaterial({ map: midTex, roughness: 0.82 }), "concrete", 7));
    // designators: the +z end is landed on flying toward -z (the pad's dx, dz), the -z end the other way
    const hdA = (Math.atan2(ab.dx, -ab.dz) / RJ.DEG + 360) % 360;
    const e1 = T(runwayEndTex(W.rwyNum(hdA), endL)), e2 = T(runwayEndTex(W.rwyNum(hdA + 180), endL));
    flatS(RW, endL, 0, mid / 2 + endL / 2, 0.35, tx(new THREE.MeshStandardMaterial({ map: e1, roughness: 0.82 }), "concrete", 7));
    flatS(RW, endL, 0, -mid / 2 - endL / 2, 0.35, tx(new THREE.MeshStandardMaterial({ map: e2, roughness: 0.82 }), "concrete", 7), Math.PI);
    // parallel taxiway with yellow centreline, connectors and hold-short bars
    const taxiTex = T(taxiwayTex()); taxiTex.wrapT = THREE.RepeatWrapping; taxiTex.repeat.set(1, (L * 0.8) / 40);
    const tarmac = tx(new THREE.MeshStandardMaterial({ map: taxiTex, roughness: 0.9 }), "asphalt", 9);
    const TX = 160 * S, AX = 330 * S, AW = 220 * S, AL = Math.min(520 * S, L * 0.6), HX = 445 * S, ts = Math.min(1, S * 1.4); // taxiway, apron, hangar lines
    flatS(24, L * 0.8, TX, 0, 0.3, tarmac);
    const conL = TX - RW / 2 - 4, conTex = T(taxiwayTex()); conTex.wrapT = THREE.RepeatWrapping; conTex.repeat.set(1, conL / 40);
    const conMat = tx(new THREE.MeshStandardMaterial({ map: conTex, roughness: 0.9 }), "asphalt", 9);
    const hold = new THREE.MeshStandardMaterial({ map: T(holdShortTex()), roughness: 0.9, transparent: true, depthWrite: false });
    for (const z of [-L * 0.38, 0, L * 0.38]) { flatS(22, conL, RW / 2 + 4 + conL / 2, z, 0.29, conMat, Math.PI / 2); flatS(22, 4, RW / 2 + 4 + conL * 0.4, z, 0.33, hold, Math.PI / 2); }
    old.add(flatS(AW, AL, AX, 0, 0.26, tx(mat(0x55585a, 0.9), "concrete", 6)));
    // arched hangars
    const hangarMat = mat(0x6e756d, 0.7, 0.35), doorMat = mat(0x3a3d3f, 0.6, 0.4), nH = O.hangars != null ? O.hangars : 4;
    for (let i = 0; i < nH; i++) {
      // half cylinder lying along local X, open end facing the apron
      const h = new THREE.Mesh(new THREE.CylinderGeometry(22 * ts, 22 * ts, 60 * ts, 24, 1, false, 0, Math.PI), hangarMat);
      h.rotation.z = Math.PI / 2;
      h.position.set(HX, 0, (-200 + i * 130) * S); h.castShadow = h.receiveShadow = true; old.add(h);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(40 * ts, 18 * ts), doorMat); door.position.set(HX - 30.2 * ts, 9 * ts, (-200 + i * 130) * S); door.rotation.y = -Math.PI / 2; old.add(door);
    }
    // passenger terminal: a long glass hall along the apron with jet bridges (airports only)
    if (O.terminal) {
      const tl = AL * 0.48, glass = new THREE.MeshStandardMaterial({ color: 0x5a7d94, roughness: 0.08, metalness: 0.85, emissive: 0x1a2630 });
      const hall = new THREE.Mesh(new THREE.BoxGeometry(34, 16, tl), glass); hall.position.set(HX + 20, 8, tl / 2 + 10); hall.castShadow = true; old.add(hall);
      const rf = new THREE.Mesh(new THREE.BoxGeometry(40, 2, tl + 8), mat(0xd8d8d2, 0.6)); rf.position.set(HX + 20, 17, tl / 2 + 10); old.add(rf);
      for (let k = 0; k < 4; k++) { const jb = new THREE.Mesh(new THREE.BoxGeometry(34, 3.2, 3.2), mat(0xb8bcc0, 0.5, 0.4)); jb.position.set(HX - 14, 5, 40 + k * tl / 4.2); old.add(jb); }
    }
    // control tower
    const tH = O.tower || 32, tw = (v) => v * Math.min(1, 0.5 + S * 0.5);
    const tower = new THREE.Mesh(new THREE.BoxGeometry(tw(9), tH, tw(9)), mat(0xb9b6ad, 0.8)); tower.position.set(300 * S, tH / 2, 300 * S); tower.castShadow = true; old.add(tower);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(tw(14), 6, tw(14)), new THREE.MeshStandardMaterial({ color: 0x2b4a5c, roughness: 0.05, metalness: 0.9, emissive: 0x0c1c24 }));
    cab.position.set(300 * S, tH + 3, 300 * S); old.add(cab);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(tw(16), 1.2, tw(16)), mat(0x444444)); roof.position.set(300 * S, tH + 6.6, 300 * S); old.add(roof);
    for (let i = 0; i < (O.tanks != null ? O.tanks : 3); i++) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(9 * ts, 9 * ts, 12 * ts, 20), mat(0xd8d8d0, 0.6, 0.3)); tk.position.set((420 + i * 24) * S, 6 * ts, 420 * S); tk.castShadow = true; old.add(tk); }
    // apron vehicles: fuel bowsers, tugs, a fire tender
    for (let i = 0; i < (O.vehicles || 0); i++) {
      const c = [0xf2c21b, 0xe8e8e8, 0xd03020, 0x2a5fa8][i % 4], big = i % 4 === 2;
      const v = new THREE.Mesh(new THREE.BoxGeometry(2.6, big ? 3.2 : 2.3, big ? 9 : 5.5), mat(c, 0.5, 0.2));
      v.position.set(AX - AW * 0.42 + (i % 3) * 6, big ? 1.6 : 1.15, -AL * 0.4 + i * 17); v.castShadow = true; old.add(v);
    }
    // ---- lighting: edge (amber in the last 600 m), centreline (red/white then red at the far end), touchdown zone,
    // threshold green / runway-end red, and an approach light system with crossbar and red side rows at each end ----
    const lightsP = [], lightsC = [], poles = [];
    const put = (x, y, z, r, g, b) => { lightsP.push(x, y, z); lightsC.push(r, g, b); };
    const groundAt = (lx, lz) => { // local runway coords → terrain height above the pad
      const c = Math.cos(ab.yaw), s2 = Math.sin(ab.yaw), wx = ab.x + lx * c + lz * s2, wz = ab.z - lx * s2 + lz * c;
      return gen.height(wx, wz) - ab.elev;
    };
    for (let z = -L / 2; z <= L / 2 + 0.1; z += 60) for (const x of [-RW / 2 - 1, RW / 2 + 1]) {
      const toEnd = L / 2 - Math.abs(z), amber = toEnd < 600; // each direction sees amber over its last 600 m; we light both halves
      if (amber) put(x, 0.8, z, 1, 0.72, 0.25); else put(x, 0.8, z, 1, 0.95, 0.8);
    }
    for (let z = -L / 2 + 15; z < L / 2; z += 15) {
      const toEnd = L / 2 - Math.abs(z);
      if (toEnd < 300) put(0, 0.45, z, 1, 0.15, 0.1);
      else if (toEnd < 900 && Math.round(z / 15) % 2) put(0, 0.45, z, 1, 0.15, 0.1);
      else put(0, 0.45, z, 0.95, 0.95, 1);
    }
    const ALS = O.als !== false;
    for (const sg of [1, -1]) {
      const th = sg * L / 2;
      for (let x = -RW / 2; x <= RW / 2; x += 3) { put(x, 0.8, th + sg * 1.5, 0.3, 1, 0.4); put(x, 0.8, th - sg * 1.5, 1, 0.2, 0.15); }
      if (!ALS) continue;
      for (let d = 60; d <= Math.min(900, L * 0.42); d += 30) for (const bx of [-11, 11]) for (const k of [-1.5, 0, 1.5]) put(bx + k, 0.45, th - sg * d, 1, 1, 0.95);
      for (let d = 30; d <= 900; d += 30) {
        const z = th + sg * (d + 150), gy = Math.max(0, groundAt(0, z)) + 1.4;
        if (gy > 3) poles.push(0, z, gy);
        for (let k = -2; k <= 2; k++) put(k * 1.05, gy, z, 1, 0.97, 0.88);
        if (d === 300) for (let k = -7; k <= 7; k++) if (Math.abs(k) > 2) put(k * 1.5, gy, z, 1, 0.97, 0.88);
        if (d <= 270) for (const sx of [-6, 6]) for (let k = -1; k <= 1; k++) put(sx + k * 1.2, gy, z, 1, 0.2, 0.15);
      }
    }
    for (let z = -L * 0.4; z <= L * 0.4; z += 60) for (const x of [TX - 13, TX + 13]) put(x, 0.6, z, 0.25, 0.4, 1); // taxiway edge (blue)
    const lg = new THREE.SphereGeometry(0.5, 8, 6);
    const lm = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true });
    const li = new THREE.InstancedMesh(lg, lm, lightsP.length / 3);
    for (let i = 0; i < lightsP.length / 3; i++) {
      _m4.makeTranslation(lightsP[i * 3], lightsP[i * 3 + 1], lightsP[i * 3 + 2]); li.setMatrixAt(i, _m4);
      li.setColorAt(i, _c.setRGB(lightsC[i * 3] * 2.2, lightsC[i * 3 + 1] * 2.2, lightsC[i * 3 + 2] * 2.2));
    }
    grp.add(li);
    if (poles.length) {
      const pm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.2, 1, 6), mat(0x8a8a80, 0.7, 0.5), poles.length / 3);
      for (let i = 0; i < poles.length / 3; i++) { const h = poles[i * 3 + 2]; _m4.makeScale(1, h, 1).setPosition(poles[i * 3], h / 2, poles[i * 3 + 1]); pm.setMatrixAt(i, _m4); }
      grp.add(pm);
    }
    // sequenced flashers ("the rabbit") racing toward each threshold, and PAPI glide-slope lights left of each touchdown zone
    const rab = new THREE.InstancedMesh(new THREE.SphereGeometry(0.9, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true }), 2);
    rab.frustumCulled = false; grp.add(rab);
    const papiG = new THREE.BoxGeometry(2.2, 1.1, 0.6), papi = new THREE.InstancedMesh(papiG, new THREE.MeshBasicMaterial({ color: 0xffffff, fog: true }), 8);
    const papiPos = [];
    const papiD = Math.min(300, L * 0.3);
    [1, -1].forEach((sg, e) => { for (let k = 0; k < 4; k++) { const x = -(RW / 2 + 15 + k * 9), z = sg * (L / 2 - papiD); papiPos.push([x, z, sg]); _m4.makeTranslation(x, 0.9, z); papi.setMatrixAt(e * 4 + k, _m4); papi.setColorAt(e * 4 + k, _c.setRGB(2, 2, 2)); } });
    grp.add(papi);
    const lights = new THREE.Group(); grp.remove(li); grp.remove(rab); grp.remove(papi); lights.add(li, rab, papi); grp.add(lights);
    grp.userData.lights = lights;
    grp.userData.rwy = { rab, papi, papiPos, L, t: 0, poles: [1, -1].map((sg) => [ALS ? 900 : 60, ALS ? 30 : 30].map((d) => { const z = sg * (L / 2 + d + 150); return [z, Math.max(0, groundAt(0, z)) + 1.4]; })) };
    if (!ALS) rab.visible = false;
    // windsock by each touchdown zone, and the ILS localizer antenna array beyond each far end
    const poleM = mat(0x9a9a94, 0.6, 0.5), sockM = new THREE.MeshStandardMaterial({ map: T(sockTex()), roughness: 0.8, side: THREE.DoubleSide });
    for (const sg of [1, -1]) {
      const wsx = RW / 2 + 40, wsz = sg * (L / 2 - Math.min(250, L * 0.25));
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 7, 6), poleM); pole.position.set(wsx, 3.5, wsz); grp.add(pole);
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.8, 4, 12, 1, true), sockM);
      sock.geometry.rotateZ(Math.PI / 2); sock.geometry.translate(2.1, 0, 0);
      sock.position.set(wsx, 6.8, wsz); sock.rotation.z = -0.25; sock.rotation.y = 0.6 + sg; grp.add(sock);
      const loc = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 3, 0.25), poleM, 14);
      for (let k = 0; k < 14; k++) { _m4.makeTranslation((k - 6.5) * 2.4, 1.5, -sg * (L / 2 + 330)); loc.setMatrixAt(k, _m4); }
      grp.add(loc);
    }
    // parked aircraft on the apron
    if (RJ.buildAircraft && !O.lite && !(RJ.airfieldSite && RJ.airfieldSite(ab))) {
      const ids = O.parked || ["f15c", "f16", "fa18e"], gap = O.parkGap || 55;
      ids.forEach((id, i) => {
        try {
          if (!RJ.AIRCRAFT[id]) return;
          const m = RJ.buildAircraft(id);
          const d = m.userData.dims;
          m.position.set(AX - AW * 0.05, d.gearH || 2.2, -AL * 0.23 + (i - (ids.length - 1) / 2) * gap);
          m.userData.shared = true; // model geometry may be shared with other jets: never disposed with the airfield
          m.rotation.y = Math.PI / 2;
          m.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
          m.userData.flames.forEach((f) => { f.flame.visible = false; f.glow.visible = false; });
          old.add(m);
        } catch (e) { console.warn(e); }
      });
    }
    grp.updateMatrixWorld(true);
    return grp;
  }

  /* ======================= FAR HORIZON ======================= */
  // A coarse terrain ring out to ~50 km, rendered first with its own long-range camera (with the sky),
  // then the depth buffer is cleared and the detailed world drawn on top. Distant ranges fade into
  // the same height fog as the near terrain, so the world reads as enormous instead of ending in a wall.
  W.BACK = 2; // render layer: sky dome + far terrain
  W.far = { mesh: null, center: null, pending: false, reqId: 0 };
  function initFar() {
    W.farMat = new THREE.ShaderMaterial({
      uniforms: Object.assign({
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) },
        skyAmb: { value: new THREE.Color(0.4, 0.5, 0.6) }, gndAmb: { value: new THREE.Color(0.2, 0.2, 0.2) },
        fogCol: { value: new THREE.Color(0.7, 0.8, 0.9) }, hole: { value: 10000 }
      }, W.atmoUniforms(), RJ.sat ? RJ.sat.attach({}) : {}),
      vertexShader: "varying vec3 vC; varying vec3 vN; varying vec3 vW; " + W.GLSL_CURVE + " void main(){ vC = color; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: [
        "uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyAmb; uniform vec3 gndAmb; uniform vec3 fogCol; uniform float hole;",
        "uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams;",
        "varying vec3 vC; varying vec3 vN; varying vec3 vW;",
        RJ.sat ? RJ.sat.GLSL : "vec3 rjSat(vec3 b, vec2 p) { return b; }",
        "void main(){",
        "  if (length(vW.xz - cameraPosition.xz) < hole) discard;",
        "  vec3 n = normalize(vN);",
        "  vec3 col = rjSat(vC, vW.xz) * (sunCol * max(dot(n, sunDir), 0.0) * 0.9 + mix(gndAmb, skyAmb, n.y * 0.5 + 0.5));",
        "  vec3 D = vW - cameraPosition; float L = length(D); vec3 N = D / L;",
        "  float Hs = max(fogParams.y, 1.0); float e0 = exp(-max(cameraPosition.y, 0.0) / Hs), e1 = exp(-max(vW.y, 0.0) / Hs);",
        "  float K = abs(D.y) > 1.0 ? (e0 - e1) * Hs / D.y : e0;",
        // distant ranges always keep some aerial haze, even their high summits
        "  vec3 f = 1.0 - exp(-fogParams.x * L * max(K, 0.0) * vec3(0.8, 0.96, 1.3));",
        // beyond the detailed world, extra aerial perspective so distant ranges recede
        "  f = max(f, vec3(smoothstep(14000.0, 70000.0, L) * 0.75));",
        "  float sg = max(dot(N, fogSunDir), 0.0); sg *= sg; sg *= sg; sg *= sg * fogParams.z;",
        "  gl_FragColor = vec4(mix(col, fogCol + fogSunCol * sg, clamp(f, 0.0, 1.0)), 1.0);",
        "}"
      ].join("\n"),
      vertexColors: true
    });
    W.farCam = new THREE.PerspectiveCamera(60, 1, 200, 900000);
    // the ultra-far ring shares every uniform with the far ring except its own hole
    W.far2Mat = W.farMat.clone(); W.far2Mat.uniforms = Object.assign({}, W.farMat.uniforms, { hole: { value: 40000 } });
    W.farCam.layers.set(W.BACK);
    if (RJ.sat) { RJ.sat.attach(W.far2Mat.uniforms); }
  }
  /* Three nested rings of terrain beyond the chunks: a fine one that carries the forests, fields and ridges (≈ 300 m
   * cells), a middle one to ≈ 63 km and an ultra-far one (5.2 km cells, ≈ 390 km radius) for the view from altitude.
   * Each is discarded inside its inner neighbour, so nothing is drawn twice. */
  W.far2 = { mesh: null, center: null, pending: false, reqId: 0 };
  W.farB = { mesh: null, center: null, pending: false, reqId: 0 };
  const RINGS = [
    { r: W.far, ring: 1, order: -7, move: 3600, key: true, n: () => W.Q.farN, sp: () => W.Q.farSpacing },
    { r: W.farB, ring: 3, order: -6, move: 9000, key: true, n: () => W.Q.farBN, sp: () => 900 },
    { r: W.far2, ring: 2, order: -5, move: 60000, n: () => 150, sp: () => 5200 }
  ];
  function applyFar(d) {
    const S = RINGS.find((q) => q.ring === d.ring), F = S.r;
    if (d.reqId !== F.reqId) return;
    F.pending = false;
    const geo = new THREE.BufferGeometry(), A = (n, a, k, norm) => geo.setAttribute(n, new THREE.BufferAttribute(a, k, !!norm));
    A("position", d.pos, 3); A("normal", d.nor, 3); A("color", d.col, 3); A("cov0", d.cov0, 4, true); A("cov1", d.cov1, 4, true); A("aux", d.aux, 2); A("vis", d.vis, 1, true);
    geo.setIndex(new THREE.BufferAttribute(d.index, 1));
    if (F.mesh) { W.scene.remove(F.mesh); F.mesh.geometry.dispose(); }
    if (!F.mats) F.mats = {};
    const lk = W.Q.std ? "std" : "low", mat = F.mats[lk] || (F.mats[lk] = RJ.ground.farMaterial(W, { low: !W.Q.std }));
    const m = new THREE.Mesh(geo, mat);
    m.position.set(d.cx, 0, d.cz); m.frustumCulled = false; m.renderOrder = S.order; m.layers.set(W.BACK);
    m.matrixAutoUpdate = false; m.updateMatrix();
    F.half = -d.pos[0];
    W.scene.add(m); F.mesh = m;
  }
  function updateFar(cam) {
    if (!W.workers.length) return;
    const p = cam.position;
    for (const S of RINGS) {
      const F = S.r, c = F.center, sp = S.sp(), snap = Math.max(sp, 900);
      if (F.pending) return; // one at a time, nearest first
      if (c && Math.hypot(p.x - c.x, p.z - c.z) <= S.move && (!S.key || c.sunKey === W.sunKey) && c.q === W.Q) continue;
      const cx = Math.round(p.x / snap) * snap, cz = Math.round(p.z / snap) * snap;
      F.center = { x: cx, z: cz, sunKey: W.sunKey, q: W.Q }; F.pending = true;
      let best = W.workers[0]; for (const s of W.workers) if (s.busy < best.busy) best = s;
      best.busy++;
      post(best, { type: "far", ring: S.ring, n: S.n(), spacing: sp, cx, cz, sun: [W.lightDir.x, W.lightDir.y, W.lightDir.z], ab: W.airbase || null, reqId: ++F.reqId });
      return;
    }
  }
  /** Where each ring starts and ends for this camera: just inside the ring's own mesh, from the camera outwards. */
  function placeRings(cam) {
    let inner = W.farMat.uniforms.hole.value;
    for (const S of RINGS) {
      const F = S.r, m = F.mesh; if (!m) continue;
      const u = m.material.uniforms, off = Math.max(Math.abs(cam.position.x - m.position.x), Math.abs(cam.position.z - m.position.z));
      const rim = Math.max(0, F.half - off);
      u.hole.value = inner; u.rim.value = S.ring === 2 ? 1e9 : rim;
      m.visible = rim > inner;
      if (m.visible) inner = Math.max(inner, rim - S.sp() * 0.5);
    }
  }
  /** Sky + distant terrain with a long-range camera; leaves color, clears depth. */
  W.renderBackdrop = function (renderer, camera) {
    const fc = W.farCam;
    fc.position.copy(camera.position); fc.quaternion.copy(camera.quaternion);
    fc.fov = camera.fov; fc.aspect = camera.aspect; fc.near = Math.max(40, Math.min(W.viewRange * 0.5, W.loadedR != null ? W.loadedR * 0.6 : 1e9));
    if (camera.view && camera.view.enabled) fc.setViewOffset(camera.view.fullWidth, camera.view.fullHeight, camera.view.offsetX, camera.view.offsetY, camera.view.width, camera.view.height); else fc.clearViewOffset();
    fc.updateProjectionMatrix(); fc.updateMatrixWorld();
    W.farMat.uniforms.hole.value = Math.min(W.viewRange * 0.78, W.loadedR != null ? W.loadedR : 1e9);
    // physically based sky (js/atmo-sky.js, three r170+ only): loaded once, drawn in place of the dome by day and
    // through twilight; the fog takes its true horizon colour so terrain and sky meet without a seam
    if (!W._atmoTried && RJ.settings.realSky !== false && THREE.REVISION_NUM >= 170) {
      W._atmoTried = true;
      import("./atmo-sky.js").then((m) => { W.atmoSky = m.createSky(renderer); }).catch((e) => console.warn("Realistic sky module unavailable", e));
    }
    renderSkyLut(renderer, camera.position.y);
    const Ask = W.atmoSky, nowT = performance.now(), adt = W._atmoT ? Math.min(0.2, (nowT - W._atmoT) / 1000) : 0.016; W._atmoT = nowT;
    const useSky = !!(Ask && Ask.ready && RJ.settings.realSky !== false && !W.underwater && W.sunDir && (W.sunElev == null || W.sunElev > -6));
    const fogC = W.scene.fog.color;
    let skyDrawn = false;
    if (useSky) {
      // the game's lighting model sets the fog every frame; remember its choice before we tint it
      if (!W._fogOut || !fogC.equals(W._fogOut)) W._gameFog = (W._gameFog || new THREE.Color()).copy(fogC);
      if (!W._skyCmp) { W._skyCmp = new THREE.Scene(); }
      const drawGameSky = (c) => { const par = W.skyMesh.parent, vis = W.skyMesh.visible; W._skyCmp.add(W.skyMesh); W.skyMesh.visible = true; c.layers.enableAll(); renderer.render(W._skyCmp, c); par.add(W.skyMesh); W.skyMesh.visible = vis; };
      skyDrawn = W.skyMesh ? Ask.render(renderer, fc, drawGameSky, W.sunDir, adt) : false;
      if (skyDrawn && Ask.hasFog) { fogC.copy(W._gameFog).lerp(Ask.fog, 0.8); W._fogOut = (W._fogOut || new THREE.Color()).copy(fogC); }
    }
    if (!skyDrawn && W._fogOut && W._gameFog && fogC.equals(W._fogOut)) { fogC.copy(W._gameFog); W._fogOut = null; }
    if (W.skyMesh) W.skyMesh.visible = !skyDrawn;
    W.farMat.uniforms.fogCol.value.copy(W.scene.fog.color);
    placeRings(fc);
    const acB = renderer.autoClear;
    if (skyDrawn) renderer.autoClear = false; // keep the sky just drawn
    renderer.render(W.scene, fc);
    renderer.autoClear = acB;
    renderer.clearDepth();
  };

  W.buildAirbaseGroup = (ab) => buildAirbase(ab);

  /* ======================= PHYSICAL ATMOSPHERE =======================
   * Single-scattering Rayleigh + Mie + ozone absorption through a spherical atmosphere (Earth radius, 8 km /
   * 1.2 km scale heights). The sky shader evaluates it per pixel; the same model in JS sets the fog, ambient
   * and sunlight colours so terrain, water and clouds always match the sky above them. */
  const ATM_GLSL = [
    "const float A_R0 = 6360e3; const float A_RA = 6460e3; const vec3 A_BR = vec3(5.8e-6, 13.5e-6, 33.1e-6); const vec3 A_BO = vec3(0.65e-6, 1.881e-6, 0.085e-6);",
    "vec2 aRsi(vec3 o, vec3 d, float r){ float b = dot(o, d), c = dot(o, o) - r * r, D = b * b - c; if (D < 0.0) return vec2(1e9, -1e9); D = sqrt(D); return vec2(-b - D, -b + D); }",
    "float aOzo(float h){ return max(0.0, 1.0 - abs(h - 25000.0) / 15000.0); }",
    // psi: mean sky radiance (light already scattered once), re-scattered evenly along the ray; it fills the shaded
    // side of the sky and the horizon the way multiple scattering does
    "vec3 atmos(float alt, vec3 d, vec3 s, float bm, vec3 psi, vec3 gnd){",
    "  vec3 o = vec3(0.0, A_R0 + max(alt, 1.0), 0.0);",
    "  vec2 a = aRsi(o, d, A_RA); float tmax = a.y; vec2 g = aRsi(o, d, A_R0); bool hit = g.x > 0.0 && g.x < 1e8; if (hit) tmax = min(tmax, g.x);",
    "  float tmin = max(a.x, 0.0); if (tmax <= tmin) return vec3(0.0);",
    "  vec3 sR = vec3(0.0), sM = vec3(0.0), mR = vec3(0.0); float oR = 0.0, oM = 0.0, oO = 0.0;",
    "  float mu = dot(d, s); float pR = 0.0597 * (1.0 + mu * mu); float gg = 0.76;",
    "  float pM = 0.1194 * ((1.0 - gg * gg) * (1.0 + mu * mu)) / ((2.0 + gg * gg) * pow(1.0 + gg * gg - 2.0 * gg * mu, 1.5));",
    "  float tp = tmin; vec3 Tv = vec3(1.0);",
    "  for (int i = 0; i < 26; i++) {",
    "    float f1 = float(i + 1) / 26.0; float t1 = tmin + (tmax - tmin) * f1 * f1; float ds = t1 - tp; float t = 0.5 * (tp + t1); tp = t1;",
    "    vec3 p = o + d * t; float h = length(p) - A_R0; float hr = exp(-h / 8000.0) * ds, hm = exp(-h / 1200.0) * ds;",
    "    oR += hr; oM += hm; oO += aOzo(h) * ds;",
    "    vec2 l = aRsi(p, s, A_RA); float dl = max(l.y, 0.0) / 6.0; float lR = 0.0, lM = 0.0, lO = 0.0; float ok = 1.0;",
    // the Earth's shadow has a soft edge (the sun is a disc and the air bends light round it)
    "    float b = dot(p, s); if (b < 0.0) ok = smoothstep(-9000.0, 9000.0, length(p - s * b) - A_R0);",
    "    if (ok > 0.0) for (int j = 0; j < 6; j++) { vec3 q = p + s * (dl * (float(j) + 0.5)); float hl = max(length(q) - A_R0, 0.0); lR += exp(-hl / 8000.0) * dl; lM += exp(-hl / 1200.0) * dl; lO += aOzo(hl) * dl; }",
    "    Tv = exp(-(A_BR * oR + bm * 1.1 * oM + A_BO * oO));",
    "    vec3 T = Tv * exp(-(A_BR * lR + bm * 1.1 * lM + A_BO * lO)) * ok; sR += T * hr; sM += T * hm;",
    "    mR += Tv * (A_BR * hr + vec3(bm * hm));",
    "  }",
    "  return 20.0 * (sR * A_BR * pR + sM * bm * pM) + mR * psi + (hit ? Tv * gnd : vec3(0.0));",
    "}"
  ].join("\n");
  W.ATM_GLSL = ATM_GLSL;
  const A_R0 = 6360e3, A_RA = 6460e3, A_BR = [5.8e-6, 13.5e-6, 33.1e-6], A_BO = [0.65e-6, 1.881e-6, 0.085e-6];
  function aRsi(o, d, r) { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - r * r, D = b * b - c; if (D < 0) return [1e9, -1e9]; const q = Math.sqrt(D); return [-b - q, -b + q]; }
  const aOzo = (h) => Math.max(0, 1 - Math.abs(h - 25000) / 15000);
  /** JS twin of the sky shader's atmos(): radiance [r,g,b] seen from altitude alt looking along d with the sun along s. */
  W.atmos = function (alt, d, s, bm, psi, gnd) {
    const o = [0, A_R0 + Math.max(alt, 1), 0], a = aRsi(o, d, A_RA), g = aRsi(o, d, A_R0), hit = g[0] > 0 && g[0] < 1e8;
    let tmax = a[1]; if (hit) tmax = Math.min(tmax, g[0]);
    const tmin = Math.max(a[0], 0), sR = [0, 0, 0], sM = [0, 0, 0], mR = [0, 0, 0], Tv = [1, 1, 1], N = 20;
    if (tmax <= tmin) return sR;
    let oR = 0, oM = 0, oO = 0, tp = tmin;
    const mu = d[0] * s[0] + d[1] * s[1] + d[2] * s[2], pR = 0.0597 * (1 + mu * mu), gg = 0.76;
    const pM = 0.1194 * ((1 - gg * gg) * (1 + mu * mu)) / ((2 + gg * gg) * Math.pow(1 + gg * gg - 2 * gg * mu, 1.5));
    for (let i = 0; i < N; i++) {
      const f1 = (i + 1) / N, t1 = tmin + (tmax - tmin) * f1 * f1, ds = t1 - tp, t = 0.5 * (tp + t1); tp = t1;
      const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], h = Math.hypot(p[0], p[1], p[2]) - A_R0;
      const hr = Math.exp(-h / 8000) * ds, hm = Math.exp(-h / 1200) * ds;
      oR += hr; oM += hm; oO += aOzo(h) * ds;
      const l = aRsi(p, s, A_RA), dl = l[1] / 6, b = p[0] * s[0] + p[1] * s[1] + p[2] * s[2];
      let lR = 0, lM = 0, lO = 0, ok = 1;
      if (b < 0) ok = RJ.smooth(-9000, 9000, Math.hypot(p[0] - s[0] * b, p[1] - s[1] * b, p[2] - s[2] * b) - A_R0);
      if (ok > 0) for (let j = 0; j < 6; j++) { const tt = dl * (j + 0.5), hl = Math.max(0, Math.hypot(p[0] + s[0] * tt, p[1] + s[1] * tt, p[2] + s[2] * tt) - A_R0); lR += Math.exp(-hl / 8000) * dl; lM += Math.exp(-hl / 1200) * dl; lO += aOzo(hl) * dl; }
      for (let k = 0; k < 3; k++) { Tv[k] = Math.exp(-(A_BR[k] * oR + bm * 1.1 * oM + A_BO[k] * oO)); const T = Tv[k] * Math.exp(-(A_BR[k] * lR + bm * 1.1 * lM + A_BO[k] * lO)) * ok; sR[k] += T * hr; sM[k] += T * hm; mR[k] += Tv[k] * (A_BR[k] * hr + bm * hm); }
    }
    return [0, 1, 2].map((k) => 20 * (sR[k] * A_BR[k] * pR + sM[k] * bm * pM) + (psi ? mR[k] * psi[k] : 0) + (hit && gnd ? Tv[k] * gnd[k] : 0));
  };
  /** The sky model for a sun direction and haze: light scattered more than once (psi), sunlit ground and exposure. */
  const SKY = { S: [0, 1, 0], mie: 4e-6, psi: [0, 0, 0], gnd: [0, 0, 0], X: 1, gray: 0, dark: 0, w: 1 };
  W.skyModel = function (S, mie, elev) {
    const avg = [0, 0, 0], N = 30;
    for (let i = 0; i < N; i++) { const y = 1 - (i + 0.5) / N, q = Math.sqrt(1 - y * y), a = i * 2.39996, c = W.atmos(0, [Math.cos(a) * q, y, Math.sin(a) * q], S, mie); for (let k = 0; k < 3; k++) avg[k] += c[k] / N; }
    const sunT = S[1] > 0 ? W.sunTransmit(S, mie, 10, true) : [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const down = (20 * sunT[k] * Math.max(S[1], 0) + avg[k] * Math.PI) / Math.PI; // ground radiance per albedo
      SKY.gnd[k] = down * [0.10, 0.115, 0.10][k]; SKY.psi[k] = (avg[k] * 0.5 + SKY.gnd[k] * 0.5) / (1 - [0.30, 0.42, 0.55][k]);
    }
    SKY.S = S; SKY.mie = mie;
    // the eye settles on the mean of the sky: bright by day, dimmer through twilight
    let m = 0; for (let i = 0; i < 16; i++) { const y = 0.03 + 0.9 * Math.pow((i + 0.5) / 16, 1.5), q = Math.sqrt(1 - y * y), a = i * 2.39996, c = W.atmos(0, [Math.cos(a) * q, y, Math.sin(a) * q], S, mie, SKY.psi, SKY.gnd); m += Math.log(1e-6 + c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) / 16; }
    const target = RJ.lerp(RJ.lerp(0.022, 0.17, RJ.smooth(-10, 1, elev)), 0.31, RJ.smooth(1, 24, elev));
    SKY.X = target / Math.exp(m);
    return SKY;
  };
  /** Radiance → the display-referred values the scene is lit in; a knee keeps colour in the glare round the sun. */
  const skyEnc = (c) => { const l = (c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) * SKY.X, k = SKY.X / (1 + 0.42 * Math.max(l - 0.45, 0)); return c.map((v) => Math.pow(Math.max(v * k, 0), 1 / 2.2)); };
  W.skyColor = (alt, d) => { const c = skyEnc(W.atmos(alt, d, SKY.S, SKY.mie, SKY.psi, SKY.gnd)), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return c.map((v) => RJ.lerp(v, l, SKY.gray) * (1 - SKY.dark * (0.45 + 0.42 * SKY.dark))); };
  /** Colour of sunlight after the trip down through the atmosphere (normalised so the brightest channel is 1). */
  W.sunTransmit = function (s, bm, alt = 10, raw = false) {
    const o = [0, A_R0 + alt, 0], l = aRsi(o, s, A_RA);
    { const g = aRsi(o, s, A_R0)[0]; if (g > 0 && g < 1e8) return [0, 0, 0]; }
    const dl = l[1] / 16; let lR = 0, lM = 0, lO = 0;
    for (let j = 0; j < 16; j++) { const tt = dl * (j + 0.5), q = [s[0] * tt, A_R0 + alt + s[1] * tt, s[2] * tt], hl = Math.hypot(q[0], q[1], q[2]) - A_R0; lR += Math.exp(-hl / 8000) * dl; lM += Math.exp(-hl / 1200) * dl; lO += aOzo(hl) * dl; }
    const T = [0, 1, 2].map((k) => Math.exp(-(A_BR[k] * lR + bm * 1.1 * lM + A_BO[k] * lO)));
    if (raw) return T;
    const m = Math.max(T[0], T[1], T[2], 1e-6);
    return T.map((v) => v / m);
  };

  /* ======================= SKY ======================= */
  // The atmosphere is integrated once into a small table (azimuth from the sun × height above the true horizon) whenever
  // the sun, the weather or the altitude has moved; the dome, the environment map and the reflections only look it up.
  const SKY_LOOK = [
    "uniform sampler2D skyLut; uniform float skyDip;",
    "vec3 skyLook(vec3 d, vec3 sd){ float el = asin(clamp(d.y, -1.0, 1.0)) - skyDip; float v = 0.5 + 0.5 * sign(el) * sqrt(min(abs(el) / 1.5708, 1.0));",
    "  float az = acos(clamp(dot(normalize(d.xz + vec2(1e-6)), normalize(sd.xz + vec2(1e-6))), -1.0, 1.0)) / 3.14159265;",
    "  return texture2D(skyLut, vec2(mix(0.5 / 128.0, 127.5 / 128.0, az), mix(0.5 / 128.0, 127.5 / 128.0, v))).rgb; }"
  ].join("\n");
  function initSkyLut() {
    const rt = new THREE.WebGLRenderTarget(128, 128, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.HalfFloatType, depthBuffer: false, stencilBuffer: false });
    rt.texture.generateMipmaps = false;
    const m = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false,
      uniforms: { alt: { value: 0 }, dip: { value: 0 }, sy: { value: 0 }, mieB: { value: 4e-6 }, psi: { value: new THREE.Vector3() }, gnd: { value: new THREE.Vector3() }, X: { value: 1 } },
      vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform float alt; uniform float dip; uniform float sy; uniform float mieB; uniform vec3 psi; uniform vec3 gnd; uniform float X; varying vec2 vU;\n" + ATM_GLSL + [
        "", "void main(){ vec2 u = clamp((vU * 128.0 - 0.5) / 127.0, 0.0, 1.0); float az = u.x * 3.14159265, w = u.y * 2.0 - 1.0, el = clamp(sign(w) * w * w * 1.5708 + dip, -1.5707, 1.5707);",
        "  vec3 d = vec3(cos(az) * cos(el), sin(el), sin(az) * cos(el)), s = vec3(sqrt(max(1.0 - sy * sy, 0.0)), sy, 0.0);",
        "  vec3 c = atmos(alt, d, s, mieB, psi, gnd); float l = dot(c, vec3(0.3, 0.59, 0.11)) * X; c *= X / (1.0 + 0.42 * max(l - 0.45, 0.0));",
        "  if (!(c.r + c.g + c.b < 6.0e4)) c = vec3(0.0);", // the table is read smoothly: one bad texel would show as a patch
        "  gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0); }"].join("\n")
    });
    const sc = new THREE.Scene(), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
    W.skyLut = { rt, m, sc, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), key: "", alt: -1e9 };
  }
  function renderSkyLut(renderer, alt, force) {
    const L = W.skyLut, a = Math.max(alt, 1), key = SKY.S[1].toFixed(4) + "|" + SKY.mie.toExponential(2) + "|" + SKY.X.toFixed(3);
    if (!force && L.key === key && Math.abs(a - L.alt) < 40 + L.alt * 0.02) return;
    L.key = key; L.alt = a;
    const U = L.m.uniforms, dip = -Math.acos(A_R0 / (A_R0 + a));
    U.alt.value = a; U.dip.value = dip; U.sy.value = SKY.S[1]; U.mieB.value = SKY.mie; U.psi.value.set(...SKY.psi); U.gnd.value.set(...SKY.gnd); U.X.value = SKY.X;
    W.skyMat.uniforms.skyDip.value = dip;
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear, sm = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.autoClear = true;
    renderer.setRenderTarget(L.rt); renderer.render(L.sc, L.cam); renderer.setRenderTarget(prev); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm;
  }
  /** The far stand-ins of landmarks are flat, unfogged materials; on the backdrop layer they stood out as black cut-outs.
   *  Give each the sun, the sky's light and the same haze as the terrain behind it (once per material). */
  let hzT = 0;
  function hazeStandIns(dt) {
    if ((hzT -= dt) > 0) return; hzT = 0.8;
    for (const c of W.scene.children) {
      if (c.userData.rjHz) continue;
      const deep = /:far$/.test(c.name), L = [];
      if (deep) c.traverse((o) => L.push(o)); else if (c.children.length <= 14) L.push(c, ...c.children, ...[].concat(...c.children.map((k) => k.children)));
      for (const o of L) {
        const m = o.isMesh && o.material;
        if (!m || o.layers.mask !== 1 << W.BACK || !m.isMeshBasicMaterial || m.fog || (m.transparent && !deep) || Object.prototype.hasOwnProperty.call(m, "onBeforeCompile")) continue;
        c.userData.rjHz = true;
        m.onBeforeCompile = (sh) => {
          for (const k of ["sunDir", "sunCol", "skyAmb", "gndAmb", "fogCol", "fogSunDir", "fogSunCol", "fogParams", "fogB", "fogC"]) sh.uniforms[k] = W.farMat.uniforms[k];
          sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRjW;").replace("#include <project_vertex>", "#include <project_vertex>\nvRjW = (modelMatrix * vec4(transformed, 1.0)).xyz;");
          sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRjW; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyAmb; uniform vec3 gndAmb; uniform vec3 fogCol; uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams;\n" + W.GLSL_FOGFAR)
            .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n{ vec3 D = vRjW - cameraPosition, n = normalize(cross(dFdx(vRjW), dFdy(vRjW))); if (dot(n, D) > 0.0) n = -n; gl_FragColor.rgb = rjFogMix(gl_FragColor.rgb * (sunCol * max(dot(n, sunDir), 0.0) + mix(gndAmb, skyAmb, n.y * 0.5 + 0.5)), D, length(D), fogCol); }");
        };
        m.customProgramCacheKey = () => "rjHazeFlat"; m.extensions = Object.assign(m.extensions || {}, { derivatives: true }); m.needsUpdate = true;
      }
      if (c.userData.rjHz) { if (RJ.warmUp) RJ.warmUp(c); if (deep) break; }
    }
  }
  W.hazeStandIns = hazeStandIns;
  /** three r128 builds a shader only when it first draws it: draw every stand-in once, during loading, into a tiny hidden target. */
  function hazeDraw() {
    const R = W.renderer; if (!R || R.compileAsync) return;
    const LY = 29, cam = new THREE.PerspectiveCamera(60, 1, 1, 9e5), rt = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType }), ms = [], up = new Map(), old = R.getRenderTarget(), sm = R.shadowMap.autoUpdate; cam.layers.set(LY);
    for (const c of W.scene.children) if (c.userData.rjHz) c.traverse((o) => { if (!o.isMesh || !o.material.customProgramCacheKey || o.material.customProgramCacheKey() !== "rjHazeFlat") return; ms.push([o, o.frustumCulled]); for (let q = o; q && q !== W.scene; q = q.parent) if (!up.has(q)) up.set(q, q.visible); });
    for (const [q] of up) q.visible = true; for (const [o] of ms) { o.frustumCulled = false; o.layers.enable(LY); } R.shadowMap.autoUpdate = false;
    try { R.setRenderTarget(rt); R.render(W.scene, cam); } catch (e) { /* built on first sight instead */ }
    R.setRenderTarget(old); R.shadowMap.autoUpdate = sm; for (const [q, v] of up) q.visible = v; for (const [o, f] of ms) { o.frustumCulled = f; o.layers.disable(LY); } rt.dispose(); W.hazeDrawn = ms.length;
  }
  function initSky() {
    initSkyLut();
    W.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
        sunCol: { value: new THREE.Color() }, alt: { value: 0 }, haze: { value: 0 }, flash: { value: 0 }, time: { value: 0 },
        night: { value: 0 }, cirrus: { value: 0.5 }, envPass: { value: 0 }, moonDir: { value: new THREE.Vector3(0, 1, 0) }, ground: { value: new THREE.Color(0.18, 0.2, 0.18) },
        physW: { value: 1 }, gray: { value: 0 }, dark: { value: 0 }, alto: { value: 0 },
        skyLut: { value: W.skyLut.rt.texture }, skyDip: { value: 0 }, gNoise: RJ.ground.U.gNoise, wind: { value: new THREE.Vector2() }
      },
      vertexShader: "varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }",
      fragmentShader: [
        "uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 ground;",
        "uniform float alt; uniform float haze; uniform float flash; uniform float time; uniform float night; uniform float cirrus; uniform float envPass; uniform vec3 moonDir;",
        "uniform float physW; uniform float gray; uniform float dark; uniform float alto; uniform sampler2D gNoise; uniform vec2 wind;",
        "varying vec3 vDir;",
        GLSL_NOISE, SKY_LOOK,
        "vec3 rjH3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }",
        "void main(){",
        "  vec3 d = normalize(vDir); float h = d.y; vec3 sd = normalize(sunDir);",
        "  float space = clamp((alt - 12000.0) / 28000.0, 0.0, 1.0), alive = smoothstep(-0.12, 0.02, sd.y), hh = max(h - skyDip, 0.0);",
        // deep night: a dark gradient; everything else comes from the table
        "  vec3 c = mix(horizon, top * (1.0 - space * 0.8), pow(hh, 0.42)) * (1.0 - physW);",
        "  if (physW > 0.001) { vec3 ph = skyLook(d, sd); ph = mix(ph, vec3(dot(ph, vec3(0.3, 0.59, 0.11))), gray) * (1.0 - dark * (0.45 + 0.42 * dark)); c += ph * physW; }",
        "  c = mix(c, horizon * 0.9, gray * smoothstep(0.35, 0.02, h));", // under a deck there is no bright gap below its far edge
        "  float s = max(dot(d, sd), 0.0), low = 1.0 - smoothstep(0.0, 0.4, sd.y);",
        // the sun's disc with limb darkening, and the bright aureole close round it
        "  float sr = acos(clamp(dot(d, sd), -1.0, 1.0)); float q = sr / 0.0052, limb = 1.0 - 0.6 * (1.0 - sqrt(max(1.0 - q * q, 0.0))), up = smoothstep(skyDip - 0.006, skyDip + 0.004, h);",
        "  c += sunCol * alive * (1.0 - envPass) * up * (1.0 - haze * 0.85) * ((1.0 - smoothstep(0.85, 1.0, q)) * limb * 8.0 + 0.55 * exp(-sr * 34.0) + 0.16 * exp(-sr * 9.0));",
        // stars: at night, and in daylight too once the air above you thins out (from ~15 km)
        "  float starVis = max(night, smoothstep(0.1, 0.7, space) * (1.0 - envPass) * (1.0 - smoothstep(0.96, 0.995, s)));",
        "  starVis *= 1.0 - smoothstep(0.16, 0.42, dot(c, vec3(0.3, 0.59, 0.11)));", // no stars through a bright twilight
        "  if (starVis > 0.01 && h > skyDip) {",
        "    vec3 sp = d * 96.0, ip = floor(sp), r = rjH3(ip); vec3 off = sp - ip - (0.3 + 0.4 * r); float mag = pow(r.x * r.y * 1.6, 5.0) * 1.6 + 0.10 * step(0.72, r.z);",
        "    vec3 stc = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.68), smoothstep(0.55, 0.95, r.y));",
        "    vec3 st = stc * mag * smoothstep(0.115, 0.03, length(off)) * 2.2;",
        // the Milky Way: a mottled band with a dark rift, tilted across the sky
        "    vec3 gp = vec3(0.42, 0.55, 0.72); float gl = dot(d, gp); vec3 gx = normalize(cross(gp, vec3(0.0, 1.0, 0.0))), gy = cross(gp, gx); vec2 mu = vec2(atan(dot(d, gx), dot(d, gy) + 1e-5) * 0.55, gl * 0.9);",
        "    vec4 m1 = texture2D(gNoise, mu * vec2(0.5, 1.0) + 0.2), m2 = texture2D(gNoise, mu * vec2(1.6, 3.0) + 0.6); float band = exp(-gl * gl * 26.0);",
        "    float rift = smoothstep(0.35, 0.75, m1.r * 0.6 + m2.g * 0.4) * exp(-pow(gl + 0.03 - (m1.g - 0.5) * 0.12, 2.0) * 240.0);",
        "    st += mix(vec3(0.20, 0.24, 0.36), vec3(0.36, 0.30, 0.28), m1.b) * band * (0.25 + 0.75 * m1.r * m2.r * 1.6) * (1.0 - rift * 0.85) * 0.55;",
        "    c += st * starVis * smoothstep(0.0, 0.22, h - skyDip + space * 0.2) * (1.0 - gray); }",
        // moon: a disc with maria, lit limb and a soft halo
        "  if (night > 0.01) { vec3 md = normalize(moonDir); float mc = dot(d, md), ma = acos(clamp(mc, -1.0, 1.0)) / 0.0125;",
        "    if (ma < 1.0) { vec3 mx = normalize(cross(md, vec3(0.0, 1.0, 0.0)) + vec3(1e-5, 0.0, 0.0)); vec2 mp = vec2(dot(d, mx), dot(d, cross(mx, md))) / 0.0125; float mr = texture2D(gNoise, mp * 0.13 + 0.4).r; c = mix(c, vec3(0.98, 0.97, 0.92) * (0.62 + 0.5 * smoothstep(0.25, 0.7, mr)) * (1.0 - 0.25 * ma * ma) * 1.35, smoothstep(1.0, 0.9, ma) * night * (1.0 - envPass * 0.7)); }",
        "    c += (vec3(0.26, 0.31, 0.44) * exp(-max(ma - 1.0, 0.0) * 0.28) * 0.7 + vec3(0.05, 0.07, 0.12) * pow(max(mc, 0.0), 6.0)) * night * (1.0 - gray * 0.7); }",
        // high clouds, lit by the same sky: cirrus streaks combed by the wind, and altocumulus fields with real gaps
        "  if (h > 0.0 && alt < 9500.0) {",
        "    float lit = 0.16 + 0.84 * alive, rim = pow(s, 7.0); vec3 hc = mix(horizon, vec3(dot(horizon, vec3(0.3, 0.59, 0.11))), 0.35), glow = sunCol * vec3(1.0, 0.62, 0.40) * low * alive;",
        "    if (cirrus > 0.01) {",
        "      vec2 uv = d.xz / (h + 0.09) * 0.115 + wind; vec4 a = texture2D(gNoise, uv * 0.55); vec2 k = vec2(uv.x * 0.94 + uv.y * 0.34, uv.y * 0.94 - uv.x * 0.34) + (a.gb - 0.5) * 0.05;",
        "      float b1 = texture2D(gNoise, k * vec2(0.55, 3.4)).b, b2 = texture2D(gNoise, k * vec2(1.7, 12.0) + 0.37).a, n = b1 * 0.62 + b2 * 0.38;",
        "      float w = smoothstep(0.42, 0.86, n) * smoothstep(0.38, 0.80, a.r) * cirrus * smoothstep(0.0, 0.16, h);",
        "      c = mix(c, (hc * 0.55 + vec3(0.62)) * lit + glow * 0.8 + sunCol * rim * 0.5, w * 0.72 * smoothstep(9500.0, 8000.0, alt)); }",
        "    if (alto > 0.01 && alt < 6500.0) {",
        "      vec2 au = d.xz / (h + 0.10) * 0.21 + wind * 1.7; vec4 big = texture2D(gNoise, au * 0.33 + 0.71); vec2 k = au + (big.gb - 0.5) * 0.04;",
        "      float c1 = texture2D(gNoise, k * vec2(2.1, 2.9)).a, c2 = texture2D(gNoise, k * vec2(5.7, 7.3) + 0.21).a, cl = c1 * 0.6 + c2 * 0.4, cv = smoothstep(0.52, 0.80, big.r);",
        "      float ac = smoothstep(0.56, 0.80, cl * 0.55 + cv * 0.45) * cv * alto * smoothstep(0.02, 0.18, h) * smoothstep(6500.0, 5200.0, alt);",
        "      vec2 sl = normalize(sd.xz + 1e-5) * 0.012; float sh = clamp((cl - texture2D(gNoise, (k + sl) * vec2(2.1, 2.9)).a * 0.6 - c2 * 0.4) * 2.6 + 0.6, 0.0, 1.0);",
        "      c = mix(c, mix(hc * 0.80, hc * 0.45 + vec3(0.60), sh) * lit + glow * (0.35 + 0.8 * sh) + sunCol * rim * 0.35, ac * 0.85); } }",
        "  c = mix(c, vec3(0.85, 0.88, 1.0), flash);",
        "  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;",
        // the dither can take black below zero, and a bad pixel here would travel on into the reflections and the light
        "  if (!(c.r + c.g + c.b < 6.0e4)) c = vec3(0.0);",
        "  gl_FragColor = linearToOutputTexel(vec4(max(c, 0.0), 1.0));",
        "}"
      ].join("\n")
    });
    W.skyGeo = new THREE.SphereGeometry(1, 48, 24);
    W.skyMesh = new THREE.Mesh(W.skyGeo, W.skyMat);
    W.skyMesh.frustumCulled = false; W.skyMesh.renderOrder = 900; /* after everything solid: only visible sky is shaded */ W.skyMesh.layers.set(W.BACK);
    W.scene.add(W.skyMesh);
    // environment-map scene: the same sky, captured with PMREM for image-based lighting/reflections
    W.envScene = new THREE.Scene();
    const envSky = new THREE.Mesh(W.skyGeo, W.skyMat); envSky.scale.setScalar(10); envSky.frustumCulled = false;
    W.envScene.add(envSky);
  }
  /** Has the sky changed enough since the last reflection probe: sun by 1.5 degrees (4 close to the ground: no hitch in a take-off or landing), day/night, weather, or a clearly different height? */
  const envAt = { dir: new THREE.Vector3(), y: 0, night: false, wx: null, wxAt: "" };
  function envStale(cam) { const y = cam ? cam.position.y : 500, low = cam && y - W.ground(cam.position.x, cam.position.z) < 400; return envAt.dir.dot(W.sunDir) < (low ? 0.99756 : 0.99966) || envAt.night !== W.night || !!W.wxMix || !!envAt.wx || envAt.wxAt !== (W.env && W.env.weather) || Math.abs(y - envAt.y) > Math.max(500, envAt.y * 0.35); }
  W.updateEnv = function (y0) {
    const y = y0 != null ? y0 : W.camera ? W.camera.position.y : 500; envAt.dir.copy(W.sunDir || envAt.dir); envAt.y = y; envAt.night = W.night; envAt.wx = W.wxMix || null; envAt.wxAt = W.env && W.env.weather;
    try {
      if (!W.pmrem) W.pmrem = new THREE.PMREMGenerator(W.renderer);
      renderSkyLut(W.renderer, y);
      W.skyMat.uniforms.envPass.value = 1;
      const rt = W.pmrem.fromScene(W.envScene, 0.02, 0.1, 100);
      W.skyMat.uniforms.envPass.value = 0;
      if (W.envRT) W.envRT.dispose();
      W.envRT = rt;
      W.scene.environment = rt.texture;
    } catch (e) { W.skyMat.uniforms.envPass.value = 0; console.warn("Environment map unavailable", e); }
  };

  /* Time-of-day keyframes by sun elevation (deg) */
  const TOD = [
    { e: -16, top: [0.008, 0.014, 0.04], hor: [0.05, 0.065, 0.12], sun: [0.62, 0.7, 0.95], si: 0.34, hs: [0.24, 0.30, 0.48], hg: [0.06, 0.065, 0.08], hi: 0.62 },
    { e: -10, top: [0.010, 0.016, 0.045], hor: [0.06, 0.07, 0.13], sun: [0.6, 0.66, 0.9], si: 0.2, hs: [0.18, 0.21, 0.36], hg: [0.045, 0.045, 0.06], hi: 0.5 },
    { e: -4, top: [0.04, 0.06, 0.15], hor: [0.32, 0.22, 0.32], sun: [1.0, 0.42, 0.25], si: 0.12, hs: [0.42, 0.42, 0.60], hg: [0.16, 0.14, 0.16], hi: 0.55 },
    { e: 1, top: [0.17, 0.22, 0.46], hor: [1.0, 0.50, 0.28], sun: [1.0, 0.50, 0.26], si: 0.7, hs: [0.62, 0.50, 0.56], hg: [0.25, 0.2, 0.2], hi: 0.5 },
    { e: 8, top: [0.21, 0.37, 0.72], hor: [0.98, 0.72, 0.52], sun: [1.0, 0.77, 0.55], si: 0.98, hs: [0.72, 0.72, 0.82], hg: [0.32, 0.3, 0.24], hi: 0.55 },
    { e: 25, top: [0.19, 0.43, 0.84], hor: [0.72, 0.83, 0.93], sun: [1.0, 0.95, 0.87], si: 1.02, hs: [0.80, 0.88, 1.0], hg: [0.32, 0.34, 0.26], hi: 0.6 },
    { e: 70, top: [0.14, 0.39, 0.85], hor: [0.68, 0.82, 0.95], sun: [1.0, 1.0, 0.97], si: 0.90, hs: [0.82, 0.9, 1.0], hg: [0.28, 0.30, 0.23], hi: 0.46 }
  ];
  W.TIMES = {
    dawn: { label: "Sunrise", e: 3.5, az: 95, haze: 1.6, hour: 5.35 },
    morning: { label: "Morning", e: 24, az: 120, haze: 1.2, hour: 8 },
    noon: { label: "Noon", e: 62, az: 175, haze: 1.0, hour: 12.2 },
    afternoon: { label: "Afternoon", e: 40, az: 245, haze: 1.1, hour: 15.5 },
    golden: { label: "Golden hour", e: 10, az: 245, haze: 1.15, hour: 18.1 },
    sunset: { label: "Sunset", e: 1.8, az: 262, haze: 1.35, hour: 18.95 },
    night: { label: "Night", e: -16, az: 230, haze: 1.05, hour: 22 },
    dynamic: { label: "Dynamic", e: 6, az: 90, dynamic: true, haze: 1.2, hour: 5.35 }
  };
  /* ---------------- the clock: a continuous day/night cycle (Free Flight) ----------------
   * Solar geometry for a mid-latitude summer day (38° N, day 200: sunrise ~04:55, sunset ~19:15 solar time).
   * rate = game seconds per real second; the default 26× turns 30 minutes of flying into 13 hours of day. */
  W.clock = { h: 12, rate: 26, run: true, lat: 38, day: 200 };
  W.solar = function (h, out) {
    const C = W.clock, D = RJ.DEG, phi = C.lat * D, dec = 23.44 * D * Math.sin((2 * Math.PI * (284 + C.day)) / 365);
    const H = (h - 12) * 15 * D;
    const se = Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H), e = Math.asin(RJ.clamp(se, -1, 1));
    // azimuth from north, clockwise (east = 90°): north is -z and east +x in this world
    const az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(phi) - Math.sin(phi) * Math.cos(H));
    out = out || {}; out.e = e / D; out.az = ((az / D) % 360 + 360) % 360; return out;
  };
  W.clockText = () => { const h = ((W.clock.h % 24) + 24) % 24, m = Math.floor((h % 1) * 60); return String(Math.floor(h)).padStart(2, "0") + ":" + String(m).padStart(2, "0"); };
  const _sol = {}, _moon = {};
  function clockSun() {
    W.solar(W.clock.h, _sol); W.sunElev = _sol.e; W.sunAz = _sol.az;
    // a nearly full moon, opposite the sun and a little behind it; kept above 15° as the night key light
    W.solar(W.clock.h + 10.4, _moon); W._moonE = Math.max(15, _moon.e); W._moonAz = _moon.az;
    // daily temperature swing (coolest at dawn, warmest mid-afternoon): nudges the speed of sound
    RJ.tempOffset = (W._tempBase || 0) + 6 * Math.sin(((W.clock.h - 9) / 24) * 2 * Math.PI) - 1;
  }
  W.WEATHER = {
    clear: { label: "Clear", alto: 0.25,  clusters: 40, alt: [5200, 6400], thick: 0.35, dark: 0, fog: 1, sun: 1, haze: 0, density: 6e-5, cirrus: 0.75, mist: 0.25, humid: 0.3, wind: 4 },
    scattered: { label: "Scattered clouds", alto: 0.55,  clusters: 170, alt: [2300, 3300], thick: 1, dark: 0.04, fog: 1, sun: 1, haze: 0.05, density: 9e-5, cirrus: 0.5, mist: 0.7, humid: 0.55, wind: 7 },
    overcast: { label: "Overcast", clusters: 380, alt: [2400, 3500], thick: 1.5, dark: 0.32, fog: 0.85, sun: 0.5, haze: 0.6, gray: 0.55, density: 1.8e-4, cirrus: 0.1, mist: 1, humid: 0.8, stratus: 0.8, wind: 10 },
    storm: { label: "Storm", clusters: 440, alt: [1500, 3600], thick: 1.8, dark: 0.6, fog: 0.7, sun: 0.28, haze: 0.9, gray: 0.75, rain: true, lightning: true, density: 2.3e-4, cirrus: 0, mist: 1, humid: 1, towers: 9, stratus: 1, wind: 16 },
    cloudsea: { label: "Cloud sea", alto: 0.35,  clusters: 520, alt: [1700, 2500], thick: 1.6, dark: 0.06, fog: 1, sun: 1, haze: 0.05, sea: true, density: 7e-5, cirrus: 0.65, mist: 0.6, humid: 0.7, stratus: 0.6, wind: 6 }
  };
  // extended presets: built on the base ones. rain = intensity 0..1, bolts = [min, max] s between strikes,
  // gust = gust strength (m/s), turb = extra convective turbulence, temp = air temperature offset
  {
    const B = W.WEATHER, X = (base, o) => Object.assign({}, B[base], o);
    B.storm.rain = 0.75; B.storm.bolts = [5, 14]; B.storm.gust = 7; B.storm.turb = 0.5; B.storm.temp = -6;
    B.overcast.temp = -3; B.cloudsea.temp = -2;
    B.lightrain = X("overcast", { label: "Light rain", rain: 0.3, dark: 0.38, haze: 0.7, density: 2.2e-4, gust: 3, temp: -4 });
    B.heavyrain = X("overcast", { label: "Heavy rain", rain: 0.85, dark: 0.5, sun: 0.35, haze: 0.85, gray: 0.7, density: 2.6e-4, gust: 6, turb: 0.25, wind: 12, temp: -5, bolts: [25, 60] });
    B.thunder = X("storm", { label: "Thunderstorm", rain: 0.9, bolts: [3, 9], gust: 10, turb: 0.8, wind: 14 });
    B.supercell = X("storm", { label: "Extreme supercell", rain: 1, dark: 0.5, sun: 0.45, haze: 0.45, density: 1.5e-4, gray: 0.5, clusters: 300, bolts: [1.2, 4], gust: 16, turb: 1.3, wind: 18, temp: -8 });
    B.squall = X("storm", { label: "Squall line", rain: 0.95, dark: 0.55, bolts: [2, 6], gust: 14, turb: 1, wind: 20, squall: true });
    B.windstorm = X("scattered", { label: "Windstorm", wind: 32, gust: 18, turb: 0.9, haze: 0.35, density: 1.4e-4, dark: 0.1, mist: 0.4 });
    B.fog = X("overcast", { label: "Fog", alt: [120, 650], density: 1.6e-3, haze: 1, dark: 0.2, sun: 0.55, gray: 0.6, wind: 2, temp: -2, fogDeck: true });
  }
  /** Weather order shown in menus; "dynamic" is handled by RJ.weather (it changes the weather over time). */
  W.WEATHER_MENU = ["clear", "scattered", "overcast", "lightrain", "heavyrain", "thunder", "supercell", "squall", "windstorm", "fog"];
  /** The weather used for lighting and physics this frame: a blend while a transition is running. */
  W.wx = () => W.wxMix || W.WEATHER[W.env && W.env.weather] || W.WEATHER.scattered;

  function todAt(e) {
    let a = TOD[0], b = TOD[TOD.length - 1];
    for (let i = 0; i < TOD.length - 1; i++) if (e >= TOD[i].e && e <= TOD[i + 1].e) { a = TOD[i]; b = TOD[i + 1]; break; }
    if (e < TOD[0].e) b = a; if (e > b.e) a = b;
    const t = a === b ? 0 : (e - a.e) / (b.e - a.e);
    const L = (p, q) => p.map((v, i) => v + (q[i] - v) * t);
    return { top: L(a.top, b.top), hor: L(a.hor, b.hor), sun: L(a.sun, b.sun), si: a.si + (b.si - a.si) * t, hs: L(a.hs, b.hs), hg: L(a.hg, b.hg), hi: a.hi + (b.hi - a.hi) * t };
  }

  W.setEnvironment = function (env) {
    const prevW = W.env && W.env.weather;
    W.env = Object.assign({ time: "golden", weather: "scattered" }, env);
    // "dynamic" weather: RJ.weather picks a starting sky and changes it over time
    W.wxMix = null;
    if (RJ.weather) W.env.weather = RJ.weather.onEnvironment(W.env.weather);
    if (RJ.ships) RJ.ships.clear();
    if (RJ.life) RJ.life.clear();
    if (!W.WEATHER[W.env.weather]) W.env.weather = "scattered";
    const T = W.TIMES[W.env.time] || W.TIMES.golden;
    W.sunElev = env.sunElev != null ? env.sunElev : T.e; W.sunAz = env.sunAz != null ? env.sunAz : T.az; W.dynamic = false;
    // a running clock: Free Flight passes { hour, rate }; the old "Dynamic" preset is a cycle from sunrise at 26×
    const cyc = env.sunElev == null ? (env.cycle || (T.dynamic ? { hour: T.hour, rate: 26 } : null)) : null;
    W.cycle = !!cyc;
    if (cyc && cyc !== W.clock) { W.clock.h = cyc.hour != null ? cyc.hour : T.hour; W.clock.rate = cyc.rate || 26; W.clock.run = true; }
    if (cyc) W.env.cycle = W.clock;
    if (RJ.clouds) RJ.clouds.setWeather(W.env.weather);
    // air temperature shifts the speed of sound (cold nights and storms make Mach 1 come a little sooner)
    RJ.tempOffset = ({ night: -9, dawn: -6, morning: -2, noon: 5, afternoon: 4, golden: 1, sunset: -2, dynamic: 0 }[W.env.time] || 0) + ((W.WEATHER[W.env.weather] || {}).temp || 0);
    W._tempBase = (W.WEATHER[W.env.weather] || {}).temp || 0;
    if (W.cycle) clockSun();
    if (W.cloudGeo && (prevW !== W.env.weather || !W.clusters)) buildClouds();
    W.syncCloudLayer();
    applyLighting(true);
  };

  /** A grey sky belongs to the air under the deck: climb out of the top and it turns blue again, and the cloud tops stand in the full sun. */
  function clearAbove(y) {
    const wx = W.wx(), k = W.aboveDeck = RJ.smooth(wx.alt[1] + 1200, wx.alt[1] + 5500, y), f = 1 - 0.92 * k, U = W.skyMat.uniforms;
    SKY.gray = (wx.gray || 0) * f; SKY.dark = (wx.dark || 0) * f; U.gray.value = SKY.gray; U.dark.value = SKY.dark; U.haze.value = wx.haze * (1 - 0.75 * k);
  }
  /** Haze colour from the sky just above the true horizon at the camera's altitude, toward, across and away from the sun. */
  const HAZE = { alt: 0 };
  function fitHaze(alt) {
    HAZE.alt = alt;
    const hc = W.horizonColor, B = ATMO.fogB, C = ATMO.fogC;
    if (SKY.w <= 0) { W.baseFog.color.copy(hc); W.baseFogB = [0, 0, 0]; W.baseFogC = [0, 0, 0]; }
    else {
      const S = SKY.S, a0 = Math.atan2(S[2], S[0]), el = -Math.acos(A_R0 / (A_R0 + Math.max(alt, 1))) + 0.012, at = (a) => W.skyColor(alt, [Math.cos(a0 + a) * Math.cos(el), Math.sin(el), Math.sin(a0 + a) * Math.cos(el)]).map((v, k, c) => RJ.lerp(v, c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, 0.42 * RJ.smooth(9, -3, W.sunElev)));
      const f = at(0.35), m = at(Math.PI / 2), b = at(Math.PI), w = SKY.w, mean = [0, 1, 2].map((k) => m[k]), n = [hc.r, hc.g, hc.b];
      // fit c(x) = A + Bx + Cx² through the three directions
      W.baseFog.color.setRGB(...mean.map((v, k) => RJ.lerp(n[k], v, w)));
      W.baseFogB = [0, 1, 2].map((k) => (f[k] - b[k]) / 2 * w); W.baseFogC = [0, 1, 2].map((k) => ((f[k] + b[k]) / 2 - m[k]) * w);
    }
    [B.x, B.y, B.z] = W.baseFogB; [C.x, C.y, C.z] = W.baseFogC;
  }

  function applyLighting(full) {
    const wx = W.wx();
    const T = W.TIMES[W.env.time] || W.TIMES.golden;
    const e = W.sunElev * RJ.DEG, az = W.sunAz * RJ.DEG;
    W.sunDir.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)).normalize();
    // after dusk the key light is the moon, high in the opposite sky
    const me = (W.cycle ? W._moonE : 38) * RJ.DEG, ma = W.cycle ? W._moonAz * RJ.DEG : az + 2.8;
    W.moonDir = (W.moonDir || RJ.V3()).set(Math.sin(ma) * Math.cos(me), Math.sin(me), -Math.cos(ma) * Math.cos(me)).normalize();
    W.night = W.sunElev < -4;
    W.lightDir = (W.lightDir || RJ.V3()).copy(W.night ? W.moonDir : W.sunDir);
    // terrain sun-visibility is baked per chunk: with the clock running, re-bake only once the light has moved 4°
    if (!W.cycle || !W._bakeDir || W._bakeNight !== W.night || W._bakeDir.angleTo(W.lightDir) > 0.07) {
      W.sunKey = (W.night ? "m" : "") + Math.round(W.sunElev / 2) + ":" + Math.round(W.sunAz / 4) + (W.cycle ? ":" + Math.round(W.clock.h * 60) : "");
      W._bakeDir = (W._bakeDir || RJ.V3()).copy(W.lightDir); W._bakeNight = W.night;
    }
    const t = todAt(W.sunElev);
    // daylight and twilight colours come from the physical atmosphere; the keyframes only cover deep night
    const physW = RJ.smooth(-13, -7, W.sunElev), mieB = 4.2e-6 * (1 + wx.haze * 4) * (T.haze || 1);
    W.physSky = { w: physW, mie: mieB, k: 1 };
    SKY.gray = wx.gray || 0; SKY.dark = wx.dark || 0; SKY.w = physW; SKY.skySun = null;
    if (physW <= 0) W.cloudSun = null;
    if (physW > 0) {
      const S = [W.sunDir.x, W.sunDir.y, W.sunDir.z];
      W.skyModel(S, mieB, W.sunElev);
      SKY.gray = SKY.dark = 0; // the weather's grey is applied to all of these together below
      const up = W.skyColor(0, [0, 1, 0]), hz = [0, 0, 0];
      for (let i = 0; i < 6; i++) { const a = Math.atan2(S[2], S[0]) + (i + 0.5) / 6 * Math.PI * 2, c = W.skyColor(0, [Math.cos(a) * 0.9995, 0.03, Math.sin(a) * 0.9995]); for (let k = 0; k < 3; k++) hz[k] += c[k] / 6; }
      SKY.gray = wx.gray || 0; SKY.dark = wx.dark || 0;
      const tr = W.sunTransmit(S, mieB);
      const cl = RJ.clouds ? RJ.clouds.layer() : null;
      W.cloudSun = W.sunTransmit(S, mieB, cl ? cl.base + (cl.top - cl.base) * 0.4 : 3000, true);
      const mixIn = (arr, ph, w) => arr.map((v, k) => RJ.lerp(v, ph[k], w));
      t.top = mixIn(t.top, up, physW); t.hor = mixIn(t.hor, hz, physW);
      // sunlight tint: the atmosphere's transmittance in the same display space as the sky, kept a little warm-neutral
      if (W.sunElev > -1) t.sun = mixIn(t.sun, tr.map((v) => Math.pow(v, 0.62)), physW * 0.85);
      t.hs = mixIn(t.hs, up.map((v, k) => v * 0.62 + hz[k] * 0.5), physW * 0.65);
    }
    const gray = wx.gray || 0;
    const g = (arr, k) => { const l = arr[0] * 0.3 + arr[1] * 0.59 + arr[2] * 0.11; return arr.map((v) => RJ.lerp(v, l, k) * (1 - wx.dark * (0.45 + 0.42 * wx.dark))); };
    const top = g(t.top, gray), hor = g(t.hor, gray);
    const U = W.skyMat.uniforms;
    U.physW.value = physW; U.gray.value = gray; U.dark.value = wx.dark;
    U.top.value.setRGB(...top); U.horizon.value.setRGB(...hor);
    U.sunDir.value.copy(W.sunDir); U.sunCol.value.setRGB(...t.sun); U.moonDir.value.copy(W.moonDir);
    U.haze.value = wx.haze; U.cirrus.value = wx.cirrus; U.alto.value = wx.alto || 0;
    U.night.value = RJ.smooth(2, -8, W.sunElev);
    U.ground.value.setRGB(...t.hg).multiplyScalar(1.6);
    W.horizonColor = new THREE.Color().setRGB(...hor);
    W.baseFog = { color: W.horizonColor.clone(), near: W.workers && W.workers.length ? 1e6 : W.viewRange * 0.62, far: W.workers && W.workers.length ? 2e6 : W.viewRange * 0.98 };
    clearAbove(W.camera ? W.camera.position.y : 0); fitHaze(W.camera ? W.camera.position.y : 0);
    W.scene.fog.color.copy(W.baseFog.color); W.scene.fog.near = W.baseFog.near; W.scene.fog.far = W.baseFog.far;
    W.renderer.setClearColor(W.horizonColor);
    // atmosphere shared uniforms
    ATMO.sunDir.x = W.lightDir.x; ATMO.sunDir.y = W.lightDir.y; ATMO.sunDir.z = W.lightDir.z;
    const glow = 0.4 * (0.35 + 0.65 * RJ.smooth(40, 3, W.sunElev)) * (1 - wx.haze * 0.7) * RJ.smooth(-6, 2, W.sunElev);
    ATMO.sunCol.x = t.sun[0] * 0.55; ATMO.sunCol.y = t.sun[1] * 0.5; ATMO.sunCol.z = t.sun[2] * 0.42;
    ATMO.params.x = wx.density * (T.haze || 1) * RJ.lerp(0.62, 1, RJ.smooth(1.5e-4, 4e-4, wx.density)); ATMO.params.y = 2300; ATMO.params.z = glow; W.baseGlow = glow;
    ATMO.params.w = RJ.lerp(1400, 0, RJ.smooth(2.5e-4, 8e-4, ATMO.params.x));
    W.baseDensity = ATMO.params.x;
    // lights
    W.sun.color.setRGB(...t.sun);
    W.sunIntensity = t.si * wx.sun * 1.05;
    W.sun.intensity = W.sunIntensity;
    W.hemi.color.setRGB(...g(t.hs, gray)); W.hemi.groundColor.setRGB(...t.hg.map((v) => v * 1.6)); // sunlight bounced off the ground
    W.hemiIntensity = t.hi * (1 - wx.dark * 0.35) * (W.Q && W.Q.std ? 0.8 : 1);
    W.hemi.intensity = W.hemiIntensity;
    W.sunVisible = W.sunElev > -2;
    // grading: warm at golden hours, cool and flat in storms
    const warm = RJ.smooth(30, 2, W.sunElev) * RJ.smooth(-6, 0, W.sunElev);
    W.grade = {
      tint: [1 + warm * 0.05 - wx.dark * 0.03, 1 - warm * 0.01, 1 - warm * 0.06 + wx.dark * 0.02],
      sat: 1.04 + warm * 0.02 - wx.dark * 0.25, contrast: 1.05 + warm * 0.03 - wx.dark * 0.05,
      // eyes adapt in the blue hour: lift exposure through twilight, settling back to the night level
      exposure: 1.0 + RJ.smooth(0, -8, W.sunElev) * 0.4, bloom: 0.55 + warm * 0.25
    };
    if (W.waterMat) {
      const WU = W.waterMat.uniforms;
      WU.sunDir.value.copy(W.lightDir);
      WU.sunCol.value.setRGB(...t.sun).multiplyScalar(wx.sun * RJ.smooth(-4, 3, W.sunElev));
      WU.skyTop.value.setRGB(...top); WU.skyHor.value.copy(W.horizonColor);
      WU.deep.value.setRGB(0.02, 0.10, 0.16).lerp(new THREE.Color(0.05, 0.07, 0.09), wx.dark);
      WU.shallow.value.setRGB(0.10, 0.38, 0.40).lerp(new THREE.Color(0.12, 0.16, 0.16), wx.dark);
    }
    if (W.cloudMat) {
      const lit = new THREE.Color().setRGB(...t.sun).lerp(new THREE.Color(1, 1, 1), 0.45).multiplyScalar(1.12 * (1 - wx.dark * 0.62) * (0.25 + 0.75 * RJ.smooth(-6, 4, W.sunElev)));
      const shade = new THREE.Color().setRGB(...hor).lerp(new THREE.Color(0.42, 0.46, 0.55), 0.6).multiplyScalar(0.72 * (1 - wx.dark * 0.55));
      for (const m of [W.cloudMat, W.mistMat]) {
        m.uniforms.lit.value.copy(lit); m.uniforms.shade.value.copy(shade);
        m.uniforms.sunDir.value.copy(W.lightDir); m.uniforms.ambTop.value.setRGB(...top);
      }
      W.cloudLit = lit;
    }
    if (W.fallMat) W.fallMat.uniforms.light.value = 0.35 + 0.65 * t.si * wx.sun;
    if (W.farMat) {
      const FU = W.farMat.uniforms;
      FU.sunDir.value.copy(W.lightDir); FU.sunCol.value.copy(W.sun.color).multiplyScalar(W.sunIntensity);
      FU.skyAmb.value.copy(W.hemi.color).multiplyScalar(W.hemiIntensity * 2.3); FU.gndAmb.value.copy(W.hemi.groundColor).multiplyScalar(W.hemiIntensity * 2.3);
    }
    W.duskLights = W.sunElev < 12 || wx.dark > 0.3; if (W.airbaseLights) W.airbaseLights.visible = W.duskLights;
    // cloud shadow projection along the sun
    const CS = W.cloudShadowU;
    const LD = W.lightDir, sy = Math.max(LD.y, 0.12);
    const layer = RJ.clouds ? RJ.clouds.layer() : { mid: (wx.alt[0] + wx.alt[1]) / 2 };
    CS.rjCloudSun.value.set(LD.x / sy, LD.z / sy, layer.mid, W.cs && W.cs.enabled && LD.y > 0.08 ? 1 : 0);
    CS.rjCloudXf.value.w = 0.62 * (1 - wx.dark * 0.35);
    if (RJ.clouds) CS.rjCloudP.value.set(RJ.clouds.p.cov, RJ.clouds.p.storm, 0, 0);
    if (full) W.updateEnv();
  }

  /* ======================= WATER ======================= */
  /** Tileable wave slopes: two sets of many small wave trains running roughly downwind (rg and ba). Mip levels flatten
   *  them with distance, so the sea never aliases into stripes. */
  function waveTex() {
    const N = 256, d = new Uint8Array(N * N * 4), rnd = gen.mulberry32(909), sets = [];
    for (let k = 0; k < 2; k++) {
      const w = []; let e = 0;
      for (let i = 0; i < 26; i++) { const f = 3 * Math.pow(k ? 9 : 6, i / 25), a = 0.62 + (rnd() - 0.5) * (1.2 + i * 0.05), fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f), m = Math.hypot(fx, fy) || 1, amp = Math.pow(m, -0.35); w.push([fx, fy, rnd() * 6.283, amp * fx / m, amp * fy / m]); e += amp * amp; }
      sets.push([w, 1 / Math.sqrt(e / 2)]);
    }
    const T = new Float32Array(1024); for (let i = 0; i < 1024; i++) T[i] = Math.sin(i / 1024 * Math.PI * 2);
    for (let k = 0; k < 2; k++) { const [w, n] = sets[k]; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let gx = 0, gy = 0; for (const q of w) { const c = T[((q[0] * x + q[1] * y) * 4 + q[2] * 163) & 1023]; gx += q[3] * c; gy += q[4] * c; }
      const o = (y * N + x) * 4 + k * 2; d[o] = RJ.clamp(127.5 + gx * n * 42, 0, 255); d[o + 1] = RJ.clamp(127.5 + gy * n * 42, 0, 255); } }
    const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  // One sea for the water surfaces near the camera and for the water painted on the far terrain: wave slopes, the sky from
  // the atmosphere table, and a sun path that spreads as unresolved waves turn into roughness.
  function initSeaGLSL() {
    const u = W.skyMat.uniforms;
    W.waterU = { gWave: { value: waveTex() }, skyLut: u.skyLut, skyDip: u.skyDip, rjPhys: u.physW, rjGray: u.gray, rjDark: u.dark, rjSkyTop: u.top, rjSkyHor: u.horizon, rjTime: { value: 0 } };
    W.GLSL_SEA = "uniform sampler2D gWave; uniform float rjPhys; uniform float rjGray; uniform float rjDark; uniform vec3 rjSkyTop; uniform vec3 rjSkyHor; uniform float rjTime;\n" + SKY_LOOK + [
      "", "vec3 rjSkyR(vec3 d, vec3 sd){ vec3 c = mix(rjSkyHor, rjSkyTop, pow(max(d.y, 0.0), 0.5)); if (rjPhys > 0.001) { vec3 ph = skyLook(d, sd); ph = mix(ph, vec3(dot(ph, vec3(0.3, 0.59, 0.11))), rjGray) * (1.0 - rjDark * 0.45); c = mix(c, ph, rjPhys); } return c; }",
      "vec2 rjWaves(vec2 p, float ss, float dist){ float t = rjTime, kc = 1.0 - smoothstep(4500.0, 7000.0, dist), ke = 1.0 - smoothstep(1400.0, 2600.0, dist);",
      "  vec2 a = texture2D(gWave, p / 1270.0 - vec2(0.8, 0.58) * t * 0.0075).rg - 0.5, b = texture2D(gWave, vec2(p.x * 0.88 - p.y * 0.47, p.y * 0.88 + p.x * 0.47) / 283.0 - vec2(t * 0.020, t * 0.011)).ba - 0.5;",
      "  vec2 c = vec2(0.0), e = vec2(0.0); if (kc > 0.0) c = texture2D(gWave, vec2(p.x * 0.82 + p.y * 0.57, p.y * 0.82 - p.x * 0.57) / 67.0 - vec2(t * 0.036, t * 0.05)).rg - 0.5; if (ke > 0.0) e = texture2D(gWave, p.yx / 19.0 - vec2(t * 0.07, -t * 0.06)).ba - 0.5;",
      "  return (a * 0.16 + b * 0.24) * ss + c * 0.34 * kc * mix(1.0, ss, 0.5) + e * 0.34 * ke; }",
      // the two short trains average out beyond a few km
      "vec2 rjWavesFar(vec2 p, float lw){ float t = rjTime; vec2 a = texture2DLodEXT(gWave, p / 1270.0 - vec2(0.8, 0.58) * t * 0.0075, lw - 2.31).rg - 0.5, b = texture2DLodEXT(gWave, vec2(p.x * 0.88 - p.y * 0.47, p.y * 0.88 + p.x * 0.47) / 283.0 - vec2(t * 0.020, t * 0.011), lw - 0.15).ba - 0.5; return a * 0.16 + b * 0.24; }",
      // P point, V toward the eye, body water colour, sunL sunlight; N normal out
      "vec3 rjSea(vec3 P, vec3 V, float dist, vec2 g, float calm, vec3 body, vec3 sunL, vec3 sd, out vec3 N, out vec3 R, out float fres){",
      "  float fp = dist * 0.0013 / max(0.05, abs(V.y)), rough = clamp(log2(1.0 + fp * 1.6) * 0.17, 0.0, 1.0) * calm;",
      "  N = normalize(vec3(-g.x * calm, 1.0, -g.y * calm)); float c = max(dot(V, N), 0.0); fres = 0.02 + 0.98 * pow(1.0 - c, 5.0) * mix(1.0, 0.62, rough);",
      "  R = reflect(-V, N); R.y = abs(R.y) + rough * 0.16; R = normalize(R); vec3 sk = rjSkyR(R, sd);",
      "  float ds = max(dot(R, sd), 0.0), lo = 1.0 - smoothstep(0.05, 0.6, sd.y); vec3 Rf = reflect(-V, vec3(0.0, 1.0, 0.0)); float az = max(dot(normalize(Rf.xz + 1e-5), normalize(sd.xz + 1e-5)), 0.0);",
      "  float sp = pow(ds, mix(700.0, 90.0, rough)) * mix(5.0, 0.9, rough) + pow(max(dot(Rf, sd), 0.0), 18.0) * 0.16 + pow(az, 90.0) * lo * 0.22 * (0.4 + 0.6 * clamp(g.x * 9.0 + 0.5, 0.0, 1.0));",
      "  return mix(body, sk, fres) + sunL * sp; }"].join("\n");
  }
  function initWater() {
    initSeaGLSL();
    W.waterMat = new THREE.ShaderMaterial({
      transparent: true, fog: true, depthWrite: true,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        time: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) },
        skyTop: { value: new THREE.Color(0.3, 0.5, 0.9) }, skyHor: { value: new THREE.Color(0.7, 0.8, 0.9) },
        deep: { value: new THREE.Color(0.02, 0.1, 0.16) }, shallow: { value: new THREE.Color(0.1, 0.38, 0.4) },
        reflTex: { value: null }, texMatrix: { value: new THREE.Matrix4() }, useRefl: { value: 0 }, reflY: { value: 0 }, rain: { value: 0 }, sea: { value: 1 }, lagoon: { value: new THREE.Vector4(1e7, 1e7, 0, 1) } /* x, z, clear turquoise up to z metres, fading out until w */
      }]), W.atmoUniforms(), { rjEnv: { value: null } }, W.waterU),
      vertexShader: [
        "attribute vec2 winfo; varying vec3 vW; varying vec2 vInfo; varying vec4 vRefl; varying float vY0; varying float vLag; uniform vec4 lagoon;", W.GLSL_CURVE,
        "uniform mat4 texMatrix; uniform float time; uniform float sea;",
        "#include <fog_pars_vertex>",
        "void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY0 = w.y;",
        // rolling swell on the open sea: the two longest wave trains really lift the surface (same phases as the
        // fragment shader's normals, so light and shape agree); none in the shallows or on lakes and rivers
        "  float rjSw = winfo.y * smoothstep(1.5, 14.0, winfo.x) * (sea * winfo.y + (1.0 - winfo.y));",
        "  w.y += (sin(dot(w.xz, vec2(0.80, 0.60)) * 0.018 + time * 0.85) * 2.4 + sin(dot(w.xz, vec2(-0.55, 0.83)) * 0.031 + time * 1.1) * 1.2) * 0.55 * rjSw;",
        "  vW = w.xyz; vInfo = winfo; vRefl = texMatrix * w; vLag = 1.0 - smoothstep(lagoon.z, lagoon.w, distance(w.xz, lagoon.xy));",
        "  vec4 mvPosition = viewMatrix * w; mvPosition.xyz = rjCurve(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;",
        "#include <fog_vertex>",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float time; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyTop; uniform vec3 skyHor; uniform vec3 deep; uniform vec3 shallow;",
        "uniform sampler2D reflTex; uniform float useRefl; uniform float reflY; uniform float rain; uniform float sea;",
        "varying vec3 vW; varying vec2 vInfo; varying vec4 vRefl; varying float vY0; varying float vLag;",
        "#include <fog_pars_fragment>",
        "float rjH1(vec2 q){ return fract(sin(dot(q, vec2(12.9898, 78.233))) * 43758.5453); }",
        "float rjVn(vec2 q){ vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f); return mix(mix(rjH1(i), rjH1(i + vec2(1.0, 0.0)), f.x), mix(rjH1(i + vec2(0.0, 1.0)), rjH1(i + 1.0), f.x), f.y); }",
        // optional HDRI from lighting.js (agent A): its cloud structure, re-lit by the live sky colour
        "#ifdef RJ_ENV_UV",
        "uniform sampler2D rjEnv;",
        "vec4 envMapTexelToLinear(vec4 v) {",
        "#ifdef RJ_ENV_RGBE",
        "  return vec4(v.rgb * exp2(v.a * 255.0 - 128.0), 1.0);",
        "#else",
        "  return v;",
        "#endif",
        "}",
        "#include <cube_uv_reflection_fragment>",
        "#endif",
        W.GLSL_SEA,
        "void main(){",
        "  vec3 V = cameraPosition - vW; float dist = length(V); V /= dist;",
        "  float att = 1.0 / (1.0 + dist / 2200.0);",
        "  float rjFp = dist * 0.0013 / max(0.08, abs(V.y));", // metres per pixel, stretched at grazing angles
        "  vec2 p = vW.xz;",
        // swell scales with the sea state (wind); a storm sea is long, steep and streaked with foam
        "  float ss = sea * vInfo.y + (1.0 - vInfo.y);",
        "  vec2 g = rjWaves(p, ss, dist);",
        // rain: expanding rings in a grid of random cells, close to the camera only
        "  if (rain > 0.02 && dist < 600.0) {",
        "    vec2 c = floor(p * 0.6), f = fract(p * 0.6) - 0.5; float hs = fract(sin(dot(c, vec2(12.9898, 78.233))) * 43758.5);",
        "    float r = fract(time * 1.3 + hs), d = length(f);",
        "    g += f / max(d, 1e-3) * sin((d - r * 0.5) * 40.0) * exp(-abs(d - r * 0.5) * 18.0) * (1.0 - r) * rain * 0.35 * (1.0 - dist / 600.0) * step(hs, rain);",
        "  }",
        "  float calm = mix(1.0, 0.35, 1.0 - vInfo.y);",
        "  float depth = vInfo.x; vec3 body = mix(mix(shallow, vec3(0.03, 0.47, 0.5) * dot(shallow, vec3(1.1)) * mix(vec3(1.0), sunCol / max(max(sunCol.r, sunCol.g), max(sunCol.b, 0.01)), 0.65), vLag * 0.8 * clamp(length(sunCol) * 0.9, 0.3, 1.0)), deep, (1.0 - exp(-max(depth, 0.0) * 0.14)) * (1.0 - 0.72 * vLag)) * (0.35 + 0.65 * clamp(length(sunCol) * 0.7, 0.0, 1.0)), N, R; float fres, up = smoothstep(-0.02, 0.1, sunDir.y);",
        "  vec3 col = rjSea(vW, V, dist, g, calm, body, sunCol * up, normalize(sunDir), N, R, fres), refl = col;",
        "#ifdef RJ_ENV_UV",
        "  { float dl = smoothstep(0.04, 0.3, sunDir.y); if (dl > 0.0 && dist < 9000.0) {",
        "    vec3 e1 = textureCubeUV(rjEnv, R, 0.08).rgb, e2 = textureCubeUV(rjEnv, R, 0.9).rgb; float k = clamp(dot(e1, vec3(0.333)) / max(dot(e2, vec3(0.333)), 1e-3), 0.6, 1.45);",
        "    col *= 1.0 + (k - 1.0) * fres * dl * (1.0 - smoothstep(4000.0, 9000.0, dist)); } }",
        "#endif",
        "  if (useRefl > 0.5 && abs(vY0 - reflY) < 1.6) { vec2 uv = vRefl.xy / vRefl.w + N.xz * 0.05 * att * mix(0.5, 1.0, vInfo.y); col = mix(col, mix(body, texture2D(reflTex, uv).rgb, fres), 0.85); }",
        "  float spec = 0.0;",
        // sun glitter: individual wave facets flashing in a wide path toward the sun (cells sized to the pixel footprint)
        "  if (dist < 9000.0) { vec2 rjGc = floor(p / max(0.7, rjFp * 1.6)); float rjGh = rjH1(rjGc + floor(time * 7.0 + rjH1(rjGc) * 7.0) * 0.731);",
        "  spec += step(0.975, rjGh) * pow(max(dot(reflect(-V, vec3(0.0, 1.0, 0.0)), normalize(sunDir)), 0.0), 22.0) * 3.0 * (1.0 - smoothstep(1500.0, 9000.0, dist)); }",
        "  col += sunCol * spec * up;",
        // shore foam: a churned band at the waterline plus breaking lines running in toward the beach, torn up by noise
        "  float foam = 0.0; if (depth < 8.0 && dist < 8000.0) { float rjN1 = rjVn(p * 0.07 + time * 0.04), rjN2 = rjVn(p * 0.33 - vec2(time * 0.09, time * 0.05)), rjN3 = rjVn(p * 1.3 + time * 0.2);",
        "  float rjSh = 1.0 - smoothstep(0.0, 1.8 + rjN1 * 1.6, depth);",
        "  float rjBr = smoothstep(0.62, 0.95, sin(depth * 1.9 - time * 1.5 + rjN1 * 5.0) * 0.5 + 0.5) * (1.0 - smoothstep(0.6, 5.5, depth)) * smoothstep(0.0, 0.35, depth);",
        "  foam = max(rjSh * (0.5 + 0.5 * rjN2), rjBr * (0.35 + 0.65 * rjN2)) * (0.75 + 0.25 * rjN3) * mix(0.45, 1.0, vInfo.y) * (1.0 - smoothstep(2500.0, 8000.0, dist)); }",
        "  foam += smoothstep(0.62, 0.9, length(g) * 4.0) * vInfo.y * att * 0.35 * smoothstep(1.0, 1.8, sea);",
        "  if (sea > 1.3) { float st = sin(dot(p, vec2(0.6, 0.8)) * 0.08 + sin(dot(p, vec2(-0.8, 0.6)) * 0.013) * 3.0); foam += smoothstep(0.75, 1.0, st) * smoothstep(1.3, 2.4, sea) * vInfo.y * 0.25 * smoothstep(0.08, 0.2, length(g)); }",
        "  col = mix(col, vec3(0.93, 0.95, 0.97) * (0.55 + 0.45 * length(sunCol)), clamp(foam, 0.0, 1.0) * 0.65);",
        "  float a = mix(clamp(depth * 0.3, 0.0, 1.0), 1.0, fres * 0.6);",
        "  a *= smoothstep(-0.3, 0.6, depth);",
        "  gl_FragColor = vec4(col, a);",
        "#include <fog_fragment>",
        "}"
      ].join("\n")
    });
  }

  /** Use lighting.js's pre-filtered HDRI (PMREM, CubeUV) for cloud detail in water reflections, when it exists. */
  W.setWaterEnv = function (env) {
    const m = W.waterMat; if (!m) return;
    const ok = !!(env && env.mapping === THREE.CubeUVReflectionMapping);
    m.uniforms.rjEnv.value = ok ? env : null;
    const d = m.defines || (m.defines = {}), had = !!d.RJ_ENV_UV;
    if (ok && env.image && env.image.height) {
      // three r137+ sizes its CubeUV lookups from defines that it only sets for built-in materials
      const h = env.image.height, mm = Math.log2(h) - 2;
      d.CUBEUV_MAX_MIP = mm.toFixed(1); d.CUBEUV_TEXEL_HEIGHT = (1 / h).toFixed(10); d.CUBEUV_TEXEL_WIDTH = (1 / (3 * Math.max(Math.pow(2, mm), 7 * 16))).toFixed(10);
    }
    if (ok) { d.RJ_ENV_UV = ""; d.ENVMAP_TYPE_CUBE_UV = ""; if (THREE.RGBEEncoding !== undefined && env.encoding === THREE.RGBEEncoding) d.RJ_ENV_RGBE = ""; else delete d.RJ_ENV_RGBE; }
    else { delete d.RJ_ENV_UV; delete d.ENVMAP_TYPE_CUBE_UV; delete d.RJ_ENV_RGBE; }
    if (had !== ok || ok) m.needsUpdate = true;
  };
  if (RJ.on) { RJ.on("envready", (e) => W.setWaterEnv(e)); RJ.on("envchange", (e) => W.setWaterEnv(e)); }

  /* ---------- planar reflection for sea-level water (High/Ultra) ---------- */
  function setupReflection() {
    const want = W.Q.reflect && RJ.settings.waterReflect !== false;
    if (W.refl) { W.refl.rt.dispose(); W.refl = null; }
    W.waterMat.uniforms.useRefl.value = 0;
    if (!want) return;
    const rt = new THREE.WebGLRenderTarget(512, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
    rt.texture.generateMipmaps = false;
    W.refl = { rt, cam: new THREE.PerspectiveCamera(), plane: new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.3), frame: 0, bias: new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1) };
    W.refl.cam.layers.enable(W.BACK);
    W.waterMat.uniforms.reflTex.value = rt.texture;
  }
  W.renderReflection = function (renderer, camera) {
    const R = W.refl;
    if (!R) return;
    if (W.reflShed) { W.waterMat.uniforms.useRefl.value = 0; return; } // adaptive performance: sky/environment reflection only
    const lvl = W.reflLevel;
    const on = lvl != null && camera.position.y - lvl < 9000 && camera.position.y > lvl + 1;
    W.waterMat.uniforms.useRefl.value = on ? 1 : 0;
    if (!on) return;
    R.frame++;
    if (RJ.settings.quality !== "ultra" && R.frame % 2) return;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const sc = RJ.settings.quality === "ultra" ? 0.5 : 0.35;
    const w = Math.max(256, Math.round(size.x * sc)), h = Math.max(256, Math.round(size.y * sc));
    if (R.rt.width !== w || R.rt.height !== h) R.rt.setSize(w, h);
    const cam = R.cam;
    cam.fov = camera.fov; cam.aspect = camera.aspect; cam.near = camera.near; cam.far = camera.far;
    cam.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const p = camera.position;
    const fwd = RJ.V3(0, 0, -1).applyQuaternion(camera.quaternion), up = RJ.V3(0, 1, 0).applyQuaternion(camera.quaternion);
    // mirror the camera about the chosen water level (sea, lake or river under the view)
    cam.position.set(p.x, 2 * lvl - p.y, p.z);
    cam.up.set(up.x, -up.y, up.z);
    cam.lookAt(p.x + fwd.x * 100, 2 * lvl - (p.y + fwd.y * 100), p.z + fwd.z * 100);
    R.plane.constant = -(lvl + 0.3);
    W.waterMat.uniforms.reflY.value = lvl;
    cam.updateMatrixWorld();
    W.waterMat.uniforms.texMatrix.value.copy(R.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    const prevAuto = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    renderer.clippingPlanes = [R.plane];
    renderer.setRenderTarget(R.rt);
    renderer.clear();
    renderer.render(W.scene, cam);
    renderer.setRenderTarget(null);
    renderer.clippingPlanes = [];
    renderer.shadowMap.autoUpdate = prevAuto;
  };

  /** Pick the water surface the reflection should mirror: sea below, or the lake/river most in view. */
  let reflT = 0;
  function pickReflectionLevel(cam, dt) {
    reflT -= dt;
    if (reflT > 0) return;
    reflT = 0.25;
    const p = cam.position;
    const fwd = RJ.V3(0, 0, -1).applyQuaternion(cam.quaternion); fwd.y = 0;
    if (fwd.lengthSq() < 1e-4) fwd.set(0, 0, -1); fwd.normalize();
    const reach = RJ.clamp(p.y * 4, 600, 9000);
    let best = null;
    for (const k of [0, 0.04, 0.1, 0.18, 0.3, 0.45, 0.65, 0.9]) {
      const x = p.x + fwd.x * reach * k, z = p.z + fwd.z * reach * k;
      const f = gen.fields(x, z);
      if (f.wl > -1e8 && f.wl > f.h + 0.3) { best = f.wl; break; }
      if (f.h < 0.3) { best = 0; break; }
    }
    if (best == null && W.seaNear) best = 0;
    W.reflLevel = best;
  }

  /* ======================= CLOUDS ======================= */
  W.FIELD = 60000;
  function cloudTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d");
    const rnd = gen.mulberry32(77);
    for (let i = 0; i < 34; i++) {
      const x = 64 + (rnd() - 0.5) * 66, y = 64 + (rnd() - 0.5) * 56, r = 14 + rnd() * 30;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255,0.5)"); gr.addColorStop(0.55, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    }
    // fine billow detail
    for (let i = 0; i < 160; i++) {
      const x = 64 + (rnd() - 0.5) * 90, y = 64 + (rnd() - 0.5) * 80, r = 3 + rnd() * 7;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, "rgba(255,255,255,0.18)"); gr.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    const mask = g.createRadialGradient(64, 64, 26, 64, 64, 64);
    mask.addColorStop(0, "rgba(0,0,0,1)"); mask.addColorStop(1, "rgba(0,0,0,0)");
    g.globalCompositeOperation = "destination-in"; g.fillStyle = mask; g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }
  function makeCloudMaterial(tex, wrap) {
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      defines: wrap ? { WRAP: "" } : {},
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        map: { value: null }, camPos: { value: new THREE.Vector3() }, field: { value: W.FIELD }, wind: { value: new THREE.Vector2() },
        lit: { value: new THREE.Color(1, 1, 1) }, shade: { value: new THREE.Color(0.6, 0.65, 0.72) }, ambTop: { value: new THREE.Color(0.4, 0.6, 0.9) }, atlas: { value: null }, split: { value: 1e9 },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, shadowPass: { value: 0 },
        holes: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }
      }]), W.atmoUniforms()),
      vertexShader: [
        "attribute vec3 offset; attribute vec4 info; attribute vec3 local;",
        "uniform vec3 camPos; uniform float field; uniform vec2 wind; uniform vec3 sunDir; uniform vec4 holes[2];",
        "varying vec2 vUv; varying float vShade; varying float vAlpha; varying vec3 vSunQ; varying float vSide;",
        "#ifdef MIST",
        "varying float vClear;",
        "#endif",
        "#include <fog_pars_vertex>",
        "#ifdef ATLAS",
        "varying vec4 vCell; varying float vTop; varying vec3 vL; varying vec3 vFa; varying vec3 vFb; uniform float split; uniform vec3 fogColor; uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams;",
        W.GLSL_FOGFAR,
        "#endif",
        "void main(){",
        "  vec3 c = offset; c.xz += wind;",
        "#ifdef WRAP",
        "  c.xz = camPos.xz + mod(c.xz - camPos.xz + field * 0.5, field) - field * 0.5;",
        "#endif",
        // whole cumulus from the atlas: info = width, shape + mirror, brightness, opacity; local.x = height / width
        "#ifdef ATLAS",
        "  { vec3 V = normalize(camPos - c), R = normalize(cross(vec3(0.0, 1.0, 0.0), V) + vec3(1e-4, 0.0, 0.0)), U = cross(V, R); float w = info.x, id = floor(info.y * 0.5), fl = mod(info.y, 2.0) > 0.5 ? -1.0 : 1.0, ay = abs(V.y);",
        "    vec3 wp = c + R * position.x * w + U * position.y * w * mix(local.x, 1.0, ay); vec4 mvPosition = viewMatrix * vec4(wp, 1.0), cc = projectionMatrix * vec4(0.0, 0.0, min((viewMatrix * vec4(c, 1.0)).z, -w * 0.05), 1.0); gl_Position = projectionMatrix * mvPosition;",
        // one depth for the whole sprite, the same one the sprites are sorted by: two neighbours overlap cleanly instead of cutting through each other
        "    gl_Position.z = min(cc.z / cc.w, 0.99999) * gl_Position.w;",
        "    vec2 q = vec2(position.x * fl + 0.5, position.y + 0.5) * 0.98 + 0.01; vCell = vec4((q.x + id) * 0.25, q.y * 0.5, (q.x + id) * 0.25, q.y * 0.5 + 0.5); vTop = smoothstep(0.50, 0.62, ay);",
        "    vL = vec3(dot(sunDir, R) * fl, dot(sunDir, U), dot(sunDir, V)); vUv = uv; vShade = info.z; vSunQ = vL; vSide = V.y;",
        "    float d = distance(c, camPos), a = info.w * smoothstep(w * 0.12, w * 0.45, d) * (1.0 - smoothstep(field * 0.40, field * 0.49, length(c.xz - camPos.xz)));",
        "    for (int i = 0; i < 2; i++) { vec4 hh = holes[i]; if (hh.w > 1.0) a *= smoothstep(hh.w * 0.5, hh.w, distance(c, hh.xyz)); }",
        "    vAlpha = a;",
        // the main camera ends at the edge of the detailed world: clouds beyond it are drawn with the backdrop
        "    float beyond = step(split - w * 0.5, -(viewMatrix * vec4(c, 1.0)).z);",
        "#ifdef FARPART",
        "    beyond = 1.0 - beyond;",
        "#endif",
        // a sprite whose every pixel would be thrown away (faded out close by, or too thin for the solid cores) is not drawn at all
        "#ifdef CORE",
        "    if (a < 0.89) beyond = 1.0;",
        "#endif",
        "    if (beyond > 0.5 || a < 0.03) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);",
        // haze is linear in the colour, so its two terms are worked out at the corners instead of in every pixel
        "    { vec3 D = wp - camPos; float L = length(D); vFa = rjFogMix(vec3(0.0), D, L, fogColor); vFb = rjFogMix(vec3(1.0), D, L, fogColor) - vFa; }",
        "#include <fog_vertex>",
        "    return; }",
        "#endif",
        "  vec4 mvPosition = viewMatrix * vec4(c, 1.0);",
        "  float s = info.x; float r = info.y; float cs = cos(r), sn = sin(r);",
        "  vec2 q = vec2(position.x * cs - position.y * sn, position.x * sn + position.y * cs);",
        "#ifdef MIST",
        "  q *= vec2(2.6, 0.5);", // a lone round puff reads as a ball: mist lies in flat banks
        "#endif",
        "  mvPosition.xy += q * s;",
        "  gl_Position = projectionMatrix * mvPosition;",
        "  vUv = uv;",
        "  vec3 sv = normalize((viewMatrix * vec4(sunDir, 0.0)).xyz);",
        "  vSunQ = vec3(sv.x * cs + sv.y * sn, -sv.x * sn + sv.y * cs, sv.z);",
        // mist: local.x = height of its middle above the ground; it thins out towards the ground instead of being cut off by it
        "#ifdef MIST",
        "  vClear = local.x + q.y * s; vSide = normalize(sunDir).y * 0.5 + 0.5;",
        "#else",
        "  vSide = dot(normalize(local + vec3(0.0, 0.001, 0.0)), normalize(sunDir)) * 0.5 + 0.5;",
        "#endif",
        "  vShade = info.z;",
        "  float d = -mvPosition.z;",
        "  float a = info.w * smoothstep(s * 0.08, s * 0.75, d);",
        "  for (int i = 0; i < 2; i++) { vec4 hh = holes[i]; if (hh.w > 1.0) { a *= smoothstep(hh.w * 0.5, hh.w, distance(c, hh.xyz)); } }",
        "  vAlpha = a;",
        "#include <fog_vertex>",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform sampler2D map; uniform vec3 lit; uniform vec3 shade; uniform vec3 ambTop; uniform float shadowPass;",
        "varying vec2 vUv; varying float vShade; varying float vAlpha; varying vec3 vSunQ; varying float vSide;",
        "#ifdef MIST",
        "varying float vClear;",
        "#endif",
        "#include <fog_pars_fragment>",
        "#ifdef ATLAS",
        "varying vec4 vCell; varying float vTop; varying vec3 vL; varying vec3 vFa; varying vec3 vFb; uniform sampler2D atlas;",
        "#endif",
        "void main(){",
        "#ifdef ATLAS",
        "  { vec4 t = vTop <= 0.0 ? texture2D(atlas, vCell.xy) : vTop >= 1.0 ? texture2D(atlas, vCell.zw) : mix(texture2D(atlas, vCell.xy), texture2D(atlas, vCell.zw), vTop); float a = t.a * vAlpha; if (a < 0.03) discard;",
        "#ifdef CORE",
        "    if (a < 0.89) discard; a = 1.0;",
        "#endif",
        "    vec3 l = abs(vL); float k = (l.x * (vL.x > 0.0 ? t.r : t.g) + l.y * (vL.y > 0.0 ? t.b : 0.55 - 0.4 * t.b) + l.z * (vL.z > 0.0 ? 0.45 + 0.55 * t.b : 0.12 + 0.30 * (1.0 - t.a))) / (l.x + l.y + l.z);",
        "    float ao = mix(0.55 + 0.45 * t.b, 1.0, vTop * 0.6) * (vSide < 0.0 ? 1.0 - 0.35 * vTop : 1.0);",
        "    gl_FragColor = vec4(((shade * 0.86 + ambTop * 0.10) * ao + lit * k * 0.72 * vShade) * vFb + vFa, a);",
        "    return; }",
        "#endif",
        "  vec2 q = vUv * 2.0 - 1.0; float r2 = dot(q, q);",
        "  vec4 t = texture2D(map, vUv);",
        "  float a = t.a * vAlpha;",
        "#ifdef MIST",
        "  a *= smoothstep(5.0, 110.0, vClear);",
        "#endif",
        "  if (a < 0.006) discard;",
        "  vec3 n = normalize(vec3(q, sqrt(max(1.0 - r2, 0.0)) * 1.1 + 0.15));",
        "  float diff = clamp(dot(n, vSunQ) * 0.6 + 0.4, 0.0, 1.0);",
        "  float k = clamp(vShade * 0.62 + vSide * 0.25 + diff * 0.45 - 0.14, 0.0, 1.0);",
        "  vec3 col = mix(shade, lit, k);",
        "  float back = pow(max(-vSunQ.z, 0.0), 3.0);",
        "  col += lit * back * (1.0 - t.a) * 1.1 * smoothstep(0.25, 1.0, r2);",
        "  col = mix(col, ambTop, (1.0 - vShade) * 0.06);",
        "  gl_FragColor = vec4(col, a);",
        "#include <fog_fragment>",
        "  if (shadowPass > 0.5) gl_FragColor = vec4(1.0, 1.0, 1.0, a);",
        "}"
      ].join("\n")
    });
    m.uniforms.map.value = tex; // merge() clones textures; keep the original
    return m;
  }
  function quadInstGeo() {
    const g = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    g.setIndex(quad.index);
    g.setAttribute("position", quad.getAttribute("position"));
    g.setAttribute("uv", quad.getAttribute("uv"));
    return g;
  }
  function initClouds() {
    const tex = cloudTexture();
    W.cloudMat = makeCloudMaterial(tex, true);
    W.cloudGeo = quadInstGeo();
    W.clouds = new THREE.Mesh(W.cloudGeo, W.cloudMat);
    W.clouds.frustumCulled = false; W.clouds.renderOrder = 5;
    W.scene.add(W.clouds);
    W.cloudsFar = new THREE.Mesh(W.cloudGeo, makeCloudMaterial(tex, true)); W.cloudsFar.material.uniforms = W.cloudMat.uniforms; W.cloudsFar.material.defines.FARPART = ""; W.cloudsFar.material.defines.ATLAS = "";
    W.cloudsFar.frustumCulled = false; W.cloudsFar.renderOrder = 5; W.cloudsFar.layers.set(W.BACK); W.cloudsFar.visible = false; W.scene.add(W.cloudsFar);
    // Low: the solid cores of the sprites go first, nearest first and with depth, so neither the land nor the clouds behind them are ever worked out
    W.cloudCoreGeo = quadInstGeo(); W.cloudCoreGeo.instanceCount = 0;
    for (const host of [W.clouds, W.cloudsFar]) {
      const m = makeCloudMaterial(tex, true); m.uniforms = W.cloudMat.uniforms; m.defines.ATLAS = m.defines.CORE = ""; if (host === W.cloudsFar) m.defines.FARPART = "";
      m.depthWrite = true; m.transparent = false; m.blending = THREE.NoBlending; m.polygonOffset = true; m.polygonOffsetFactor = 0; m.polygonOffsetUnits = -4;
      const c = new THREE.Mesh(W.cloudCoreGeo, m); c.frustumCulled = false; c.renderOrder = -8; c.layers.mask = host.layers.mask; c.name = "cloud-cores"; host.add(c);
    }
    // valley mist: low clouds placed in real valleys around the camera
    W.mistMat = makeCloudMaterial(tex, false); W.mistMat.defines.MIST = "";
    W.mistGeo = quadInstGeo();
    W.mist = new THREE.Mesh(W.mistGeo, W.mistMat);
    W.mist.frustumCulled = false; W.mist.renderOrder = 4;
    W.scene.add(W.mist);
    W.windOff = new THREE.Vector2();
    W.holes = [{ t: 99, pos: new THREE.Vector3(), power: 0 }, { t: 99, pos: new THREE.Vector3(), power: 0 }];
    W.holeIdx = 0;
  }

  function buildClouds() {
    const wx = W.WEATHER[W.env.weather] || W.WEATHER.scattered;
    const rnd = gen.mulberry32(1234 + W.env.weather.length * 17);
    const scale = W.Q.clouds * RJ.settings.clouds;
    const offs = [], info = [], local = [];
    W.clusters = [];
    const addPuff = (x, y, z, lx, ly, lz, s, shadeV, alpha) => {
      offs.push(x, y, z); local.push(lx, ly, lz); info.push(s, rnd() * 6.28, shadeV, alpha);
    };
    const vol = RJ.clouds && RJ.clouds.active(), atlas = !vol && W.renderer && RJ.clouds && RJ.clouds.puffAtlas ? RJ.clouds.puffAtlas(W.renderer) : null;
    if (!!W.cloudMat.defines.ATLAS !== !!atlas) { if (atlas) W.cloudMat.defines.ATLAS = ""; else delete W.cloudMat.defines.ATLAS; W.cloudMat.needsUpdate = true; }
    W.cloudMat.uniforms.atlas.value = atlas;
    const whole = (x, y, z, w, asp, b, al) => { offs.push(x, y, z); local.push(asp, 0, 0); info.push(w, Math.floor(rnd() * 4) * 2 + (rnd() < 0.5 ? 1 : 0), b, al); };
    if (atlas) {
      // whole cumulus, gathered into groups with clear sky between them; a few large ones, many small
      const n = Math.round(wx.clusters * scale * (wx.sea ? 2.6 : 3.4)), groups = []; for (let i = 0; i < 40; i++) groups.push([(rnd() - 0.5) * W.FIELD, (rnd() - 0.5) * W.FIELD]);
      for (let k = 0; k < n; k++) {
        const g = groups[k % 40], loose = wx.clusters > 300 || rnd() < 0.3, x = loose ? (rnd() - 0.5) * W.FIELD : g[0] + (rnd() + rnd() - 1) * 7000, z = loose ? (rnd() - 0.5) * W.FIELD : g[1] + (rnd() + rnd() - 1) * 7000;
        const R = (320 + 1700 * Math.pow(rnd(), 1.8)) * (wx.sea ? 1.35 : 1) * Math.min(1.25, 0.6 + wx.thick * 0.4), asp = RJ.lerp(0.62, 1.0, rnd()) * (wx.clusters > 300 ? 0.62 : 1), w = R * 2.9, base = wx.alt[0] + rnd() * 120;
        whole(x, base + w * asp * 0.20, z, w, asp, 1, 0.98);
        W.clusters.push({ x, y: base + w * asp * 0.17, z, rx: R * 0.95, ry: w * asp * 0.24 + 60, rz: R * 0.95 });
      }
    }
    // cumulus: flat bases, billowing domed tops
    const count = atlas ? 0 : Math.round(wx.clusters * scale);
    for (let k = 0; k < count; k++) {
      const cx = (rnd() - 0.5) * W.FIELD, cz = (rnd() - 0.5) * W.FIELD;
      const base = wx.alt[0] + rnd() * (wx.alt[1] - wx.alt[0]);
      const R = (380 + rnd() * 720) * (wx.sea ? 1.5 : 1);
      const ry = R * (0.35 + rnd() * 0.25) * wx.thick;
      const puffs = Math.round(8 + rnd() * 9 * Math.min(1.6, wx.thick));
      W.clusters.push({ x: cx, y: base + ry * 0.45, z: cz, rx: R * 1.05, ry: ry * 0.75 + 80, rz: R * 1.05 });
      for (let p = 0; p < puffs; p++) {
        const a = rnd() * Math.PI * 2, rr = Math.sqrt(rnd());
        const hgt = Math.pow(rnd(), 0.8) * (1 - rr * 0.55);
        const lx = Math.cos(a) * rr * R, lz = Math.sin(a) * rr * R * 0.85, ly = hgt * ry;
        const s = (R * 0.75 + rnd() * R * 0.6) * (1 - rr * 0.3);
        addPuff(cx + lx, base + ly + s * 0.12, cz + lz, lx / R, ly / Math.max(ry, 1) - 0.3, lz / R, s, RJ.clamp(0.25 + hgt * 0.85, 0, 1), wx.clusters > 300 ? 0.95 : 0.88);
      }
    }
    // cumulonimbus towers with anvil tops
    const towers = Math.round((wx.towers || 0) * Math.min(1.3, scale));
    for (let k = 0; k < towers; k++) {
      const cx = (rnd() - 0.5) * W.FIELD * 0.8, cz = (rnd() - 0.5) * W.FIELD * 0.8;
      const base = 1300 + rnd() * 400, topY = 8000 + rnd() * 3000, R = 1300 + rnd() * 700;
      if (atlas) {
        // rounded heads piled up into a trunk, each large enough to melt into its neighbours, under a broad anvil
        const H = topY - base; for (let p = 0; p < 13; p++) { const f = p / 12, a = p * 2.4 + rnd(), r = R * (0.62 - f * 0.22), w = R * (3.7 - f * 0.5 + rnd() * 0.7); whole(cx + Math.cos(a) * r, base + R * 0.4 + f * (H - R * 0.75), cz + Math.sin(a) * r, w, 0.95, 0.86 + f * 0.14, 0.98); }
        for (let p = 0; p < 7; p++) { const a = p * 0.9 + rnd() * 0.5, r = p ? R * 1.35 : 0; whole(cx + Math.cos(a) * r, topY - R * 0.4 + rnd() * 260, cz + Math.sin(a) * r, R * (p ? 3.3 : 4.6), p ? 0.42 : 0.5, 1, 0.97); }
      }
      for (let y = base; y < topY; y += 520) {
        const f = (y - base) / (topY - base);
        const rad = R * (1 - f * 0.35) + (f > 0.82 ? (f - 0.82) * 9000 : 0);
        const n = 6 + Math.round(rad / 300);
        W.clusters.push({ x: cx, y, z: cz, rx: rad * 1.05, ry: 380, rz: rad * 1.05 });
        if (atlas) continue;
        for (let p = 0; p < n; p++) {
          const a = rnd() * 6.28, rr = Math.sqrt(rnd()) * rad;
          addPuff(cx + Math.cos(a) * rr, y + rnd() * 300, cz + Math.sin(a) * rr, Math.cos(a), f * 2 - 1, Math.sin(a), 650 + rnd() * 700, RJ.clamp(0.15 + f * 0.9, 0, 1), 0.95);
        }
      }
    }
    // stratus deck
    const strat = wx.stratus || 0;
    if (strat > 0) {
      const n = Math.round((atlas ? 370 : 700) * strat * scale);
      const y0 = wx.sea ? wx.alt[0] : wx.alt[0] - 200;
      for (let k = 0; k < n; k++) {
        const x = (rnd() - 0.5) * W.FIELD, z = (rnd() - 0.5) * W.FIELD, y = y0 + rnd() * 220;
        if (atlas) { whole(x, y, z, 3700 + rnd() * 2700, 0.30, 0.85, 0.96); }
        else addPuff(x, y, z, 0, rnd() * 0.6 - 0.3, 0, 900 + rnd() * 900, 0.35 + rnd() * 0.3, 0.55 + strat * 0.3);
        if (k % 3 === 0) W.clusters.push({ x, y: y + 100, z, rx: 900, ry: 260, rz: 900 });
      }
    }
    W.cloudGeo.setAttribute("offset", new THREE.InstancedBufferAttribute(new Float32Array(offs), 3));
    W.cloudGeo.setAttribute("info", new THREE.InstancedBufferAttribute(new Float32Array(info), 4));
    W.cloudGeo.setAttribute("local", new THREE.InstancedBufferAttribute(new Float32Array(local), 3));
    W.cloudGeo.instanceCount = offs.length / 3; csT = 0; delete W.cloudGeo._maxInstanceCount; // a fresh field is sorted at once; three keeps the first count it saw
    W.cloudBase = Math.min(wx.alt[0], strat ? wx.alt[0] - 200 : 1e9, towers ? 1300 : 1e9);
    W.cloudTop = towers ? 11000 : wx.alt[1] + 500;
    W.cloudMid = (wx.alt[0] + wx.alt[1]) / 2;
    // mist buffers
    const M = Math.round((W.Q.mist || 0) * (wx.mist || 0) * (W.env.time === "dawn" || W.env.time === "morning" ? 1.4 : 1));
    W.mistN = M;
    W.mistBase = new Float32Array(Math.max(M, 1) * 3);
    W.mistLive = new Uint8Array(Math.max(M, 1));
    const mo = new Float32Array(Math.max(M, 1) * 3), mi = new Float32Array(Math.max(M, 1) * 4), ml = new Float32Array(Math.max(M, 1) * 3);
    for (let i = 0; i < M; i++) { mo[i * 3 + 1] = -99999; mi[i * 4] = 300 + rnd() * 260; mi[i * 4 + 1] = rnd() * 6.28; mi[i * 4 + 2] = 0.6 + rnd() * 0.3; mi[i * 4 + 3] = 0.42 + rnd() * 0.18; ml[i * 3 + 1] = 1; }
    W.mistGeo.setAttribute("offset", new THREE.InstancedBufferAttribute(mo, 3).setUsage(THREE.DynamicDrawUsage));
    W.mistGeo.setAttribute("info", new THREE.InstancedBufferAttribute(mi, 4));
    W.mistGeo.setAttribute("local", new THREE.InstancedBufferAttribute(ml, 3));
    W.mistGeo.instanceCount = M;
    W.mist.visible = M > 0 && !W.noMist;
  }

  /** Billboard clouds are blended back to front along the view; the order is renewed about once a second, sooner in a turn. */
  let csT = 0; const csF = new THREE.Vector3(), csV = new THREE.Vector3();
  function sortClouds(dt, cam) {
    if (!W.clouds || !W.clouds.visible || W.cloudMat.defines.ATLAS === undefined || ((csT -= dt) > 0 && (csT > 0.6 || cam.getWorldDirection(csV).dot(csF) > 0.997))) return; csT = 0.8; cam.getWorldDirection(csF); W.cloudMat.uniforms.split.value = cam.far * 0.94;
    const G = W.cloudGeo, A = ["offset", "info", "local"].map((k) => G.getAttribute(k)), n = G.instanceCount; if (!n) return;
    const o = A[0].array, d = new Float32Array(n), ix = new Uint32Array(n);
    for (let i = 0; i < n; i++) { const x = wrapD(o[i * 3] + W.windOff.x - cam.position.x), y = o[i * 3 + 1] - cam.position.y, z = wrapD(o[i * 3 + 2] + W.windOff.y - cam.position.z); d[i] = x * csF.x + y * csF.y + z * csF.z; ix[i] = i; }
    ix.sort((a, b) => d[b] - d[a]);
    for (const at of A) { const c = at.itemSize, src = at.array.slice(); for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) at.array[i * c + k] = src[ix[i] * c + k]; at.needsUpdate = true; }
    const R = W.cloudCoreGeo, nm = ["offset", "info", "local"]; let fresh = false;
    for (let q = 0; q < 3; q++) { const at = A[q], c = at.itemSize; let to = R.getAttribute(nm[q]); if (!to || to.array.length !== at.array.length) { to = new THREE.InstancedBufferAttribute(new Float32Array(at.array.length), c); R.setAttribute(nm[q], to); fresh = true; } for (let i = 0; i < n; i++) for (let k = 0; k < c; k++) to.array[i * c + k] = at.array[(n - 1 - i) * c + k]; to.needsUpdate = true; }
    R.instanceCount = n; if (fresh) delete R._maxInstanceCount;
  }
  function updateMist(cam) {
    const M = W.mistN;
    if (!M) return;
    const attr = W.mistGeo.getAttribute("offset"), a = attr.array, loc = W.mistGeo.getAttribute("local"), fields = RJ.airports ? RJ.airports.all() : [];
    // no mist over an airfield or its approaches: the cards would hang in front of the runway
    const nearField = (x, z) => { for (const f of fields) { const r = (f.R || 0) + 2600; if ((x - f.x) * (x - f.x) + (z - f.z) * (z - f.z) < r * r) return true; } return false; };
    let changed = 0;
    for (let i = 0; i < M && changed < 6; i++) {
      const dx = a[i * 3] + W.windOff.x - cam.position.x, dz = a[i * 3 + 2] + W.windOff.y - cam.position.z;
      if (W.mistLive[i] && dx * dx + dz * dz < 7500 * 7500 && !nearField(a[i * 3] + W.windOff.x, a[i * 3 + 2] + W.windOff.y)) continue;
      // respawn into a valley near the camera
      W.mistLive[i] = 0;
      for (let tries = 0; tries < 6; tries++) {
        const ang = Math.random() * 6.28, r = 1200 + Math.random() * 6000;
        const x = cam.position.x + Math.cos(ang) * r, z = cam.position.z + Math.sin(ang) * r;
        const f = gen.fields(x, z);
        if (f.land < 0.9 || f.canyon < 0.45 || (f.mtn < 0.25 && f.forest < 0.35) || nearField(x, z)) continue;
        const up = 70 + Math.random() * 170;
        a[i * 3] = x - W.windOff.x; a[i * 3 + 1] = Math.max(f.h, 0) + up; loc.array[i * 3] = up; a[i * 3 + 2] = z - W.windOff.y;
        W.mistLive[i] = 1; break;
      }
      if (!W.mistLive[i]) a[i * 3 + 1] = -99999;
      changed++;
    }
    if (changed) attr.needsUpdate = loc.needsUpdate = true;
  }

  const wrapD = (d) => ((d % W.FIELD) + W.FIELD * 1.5) % W.FIELD - W.FIELD * 0.5;
  /** 0..1 how deep inside a cloud the point is. `pad` > 1 also counts nearby air. */
  W.cloudDensityAt = function (p, pad = 1) {
    if (RJ.clouds && RJ.clouds.active()) return RJ.clouds.densityAt(p, pad);
    if (!W.clusters || p.y < W.cloudBase - 800 || p.y > W.cloudTop + 900) return 0;
    let best = 0;
    for (const c of W.clusters) {
      const dx = wrapD(c.x + W.windOff.x - p.x) / (c.rx * pad); if (dx > 1 || dx < -1) continue;
      const dz = wrapD(c.z + W.windOff.y - p.z) / (c.rz * pad); if (dz > 1 || dz < -1) continue;
      const dy = (c.y - p.y) / (c.ry * pad);
      const d = dx * dx + dy * dy + dz * dz;
      if (d < 1) best = Math.max(best, 1 - d);
    }
    return best;
  };
  /** Shockwaves punch expanding holes in the cloud deck. */
  W.punchHole = function (pos, power) {
    const h = W.holes[W.holeIdx]; W.holeIdx = (W.holeIdx + 1) % 2;
    h.pos.copy(pos).sub(RJ.V3(W.windOff.x, 0, W.windOff.y)); h.t = 0; h.power = power;
  };

  /* ---------- cloud shadow map (top-down coverage render) ---------- */
  function setupCloudShadow() {
    const want = W.Q.cloudShadow && RJ.settings.cloudShadows !== false && RJ.clouds && RJ.clouds.weatherTex;
    W.cs = { enabled: !!want };
    W.cloudShadowU.rjCloudTex.value = RJ.clouds && RJ.clouds.weatherTex;
    if (!want) W.cloudShadowU.rjCloudSun.value.w = 0;
  }
  /** Kept for callers; shadows now come straight from the weather map, so there is no extra pass. */
  W.renderCloudShadow = function () { };
  /** Billboards are the fallback; with volumetric clouds the layer heights come from the weather preset. */
  /** Weather transitions: rebuild the billboard fallback and re-light with the blended weather. */
  W.rebuildClouds = () => { if (W.cloudGeo) buildClouds(); W.syncCloudLayer(); };
  W.relight = (full) => applyLighting(!!full);
  W.syncCloudLayer = function () {
    const vol = RJ.clouds && RJ.clouds.active();
    if (W.clouds) { W.clouds.visible = !vol; W.cloudsFar.visible = !vol && W.cloudMat.defines.ATLAS !== undefined; W.clouds.children[0].visible = W.cloudsFar.visible; }
    if (!vol && W.cloudGeo && W.cloudMat.defines.ATLAS === undefined && RJ.clouds && RJ.clouds.shapeTex && W.renderer) { buildClouds(); W.clouds.children[0].visible = W.cloudsFar.visible = W.cloudMat.defines.ATLAS !== undefined; }
    if (vol) { const L = RJ.clouds.layer(); W.cloudBase = L.base; W.cloudTop = Math.max(L.top, L.stormTop); W.cloudMid = L.mid; }
  };

  /* ======================= RAIN ======================= */
  function initRain() {
    const N = 3600;
    const pos = new Float32Array(N * 6);
    W.rainSeed = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) W.rainSeed[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    W.rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xaab4c4, transparent: true, opacity: 0.4, fog: false }));
    W.rain.frustumCulled = false; W.rain.visible = false; W.rain.layers.set(RJ.LATE || 3);
    W.scene.add(W.rain);
    W.flash = 0; W.nextBolt = 6;
  }
  function updateRain(dt, cam, vel) {
    // intensity comes from RJ.weather (local storm cells and squall bands), else from the preset
    const wx = W.wx(), amt = RJ.weather ? RJ.weather.rain : +wx.rain || 0;
    const on = amt > 0.02 && cam.position.y < Math.max(W.cloudMid, W.cloudBase + 400);
    W.rain.visible = !!on;
    if (!on) return;
    const S = W.rainSeed, N = Math.ceil(S.length / 3 * RJ.clamp(amt, 0.15, 1)), box = 90, t = performance.now() / 1000;
    const a = W.rain.geometry.attributes.position.array;
    W.rain.geometry.setDrawRange(0, N * 2);
    W.rain.material.opacity = 0.22 + amt * 0.3;
    const vx = vel ? -vel.x * 0.012 : 0, vy = vel ? -vel.y * 0.012 : 0, vz = vel ? -vel.z * 0.012 : 0;
    for (let i = 0; i < N; i++) {
      const x = cam.position.x + (S[i * 3] - 0.5) * box, z = cam.position.z + (S[i * 3 + 2] - 0.5) * box;
      const y = cam.position.y + box * 0.5 - (((S[i * 3 + 1] * box) + t * 60) % box);
      a[i * 6] = x; a[i * 6 + 1] = y; a[i * 6 + 2] = z;
      a[i * 6 + 3] = x + vx; a[i * 6 + 4] = y - 2.4 + vy; a[i * 6 + 5] = z + vz;
    }
    W.rain.geometry.attributes.position.needsUpdate = true;
  }

  /* ======================= PER-FRAME ======================= */
  let envT = 0, mistT = 0, fallFxT = 0;
  const _ahead = new THREE.Vector3();
  W.update = function (dt, cam, focus, focusVel, focusAgl) {
    if (RJ.village) RJ.village.update(cam);
    W.camera = cam;
    if (RJ.trees) RJ.trees.update(dt, cam);
    // very fast flight: stream terrain around a point ~3 s ahead so the world is ready before you arrive
    if (focusVel && focusVel.lengthSq() > 350 * 350) { _ahead.copy(focusVel).multiplyScalar(Math.min(4, 3500 / focusVel.length())).add(focus); W.updateChunks(_ahead, 6); }
    else W.updateChunks(focus, 6);
    updateFar(cam);
    if (W.updateRunway) W.updateRunway(dt, cam);
    if (RJ.nearfield) RJ.nearfield.update(dt, cam, focus, focusVel); // grass and boulders around the camera
    if (RJ.lowpass) RJ.lowpass.update(dt, cam); // wakes on water and sand, the wave through the trees
    pickReflectionLevel(cam, dt);
    W.skyMesh.position.copy(cam.position);
    W.skyMat.uniforms.alt.value = cam.position.y; clearAbove(cam.position.y);
    W.skyMat.uniforms.time.value += dt; W.skyMat.uniforms.wind.value.set(W.windOff.x * 1.6e-6 % 1, W.windOff.y * 1.6e-6 % 1);
    hazeStandIns(Math.max(dt, 0.01)); sortClouds(Math.max(dt, 0.01), cam); W.waterMat.uniforms.time.value += dt; W.waterU.rjTime.value = (W.waterU.rjTime.value + dt) % 36000;
    W.fallMat.uniforms.time.value += dt;
    if (RJ.sat) RJ.sat.update(dt, focus);
    const wx = W.wx();
    W.windOff.x += wx.wind * dt; W.windOff.y += wx.wind * 0.45 * dt;
    for (const m of [W.cloudMat, W.mistMat]) { m.uniforms.camPos.value.copy(cam.position); m.uniforms.wind.value.copy(W.windOff); }
    W.cloudShadowU.rjCloudXf.value.x = W.windOff.x; W.cloudShadowU.rjCloudXf.value.y = W.windOff.y;
    // shockwave holes in clouds open fast, then slowly fill back in
    W.holes.forEach((h, i) => {
      h.t += dt;
      const r = h.t < 8 ? 750 * h.power * (1 - Math.exp(-h.t * 2.2)) : 750 * h.power * Math.max(0, 1 - (h.t - 8) / 10);
      const u = W.cloudMat.uniforms.holes.value[i];
      u.set(h.pos.x, h.pos.y, h.pos.z, r);
      W.mistMat.uniforms.holes.value[i].copy(u);
    });
    mistT += dt;
    if (mistT > 0.1) { mistT = 0; updateMist(cam); }

    if (W.cycle && W.clock.run && dt > 0) {
      // time-based (not frame-based): the same day passes at any frame rate; sky, fog, sun, moon and shadow
      // direction update every frame, the reflection/ambient environment probe every few seconds
      W.clock.h = (W.clock.h + (dt * W.clock.rate) / 3600) % 24;
      clockSun();
      // the probe is the dearest single step of the clock (it froze the take-off run after 5 s): only redo it when the light has really changed
      envT += dt; const full = envT > 5 && envStale(cam); if (envT > 5) envT = 0;
      applyLighting(full);
    }

    // dynamic shadow frustum: tight when low for crisp aircraft shadows, wider when high
    if (W.sun.castShadow) {
      const agl = focusAgl != null ? focusAgl : 200;
      // over New York the frustum widens so skyscrapers throw shadows across whole blocks
      const city = RJ.nyc && RJ.nyc.ready && RJ.nyc.within(focus.x, focus.z, -6000);
      const half = city ? RJ.clamp(300 + agl * 0.5, 300, 950) : RJ.clamp(90 + agl * 0.35, 90, 700);
      const sc = W.sun.shadow.camera;
      if (Math.abs(sc.right - half) > 5) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
      W.sun.target.position.copy(focus);
      W.sun.position.copy(focus).addScaledVector(W.lightDir, 2200);
    } else W.sun.position.copy(W.lightDir).multiplyScalar(1000);

    // in-cloud whiteout
    const dens = W.cloudDensityAt(cam.position);
    W.cloudNear = W.cloudDensityAt(cam.position, 1.6);
    W.inCloud = RJ.damp(W.inCloud || 0, dens > 0 ? 0.35 + dens * 0.65 : 0, 6, dt);
    const fog = W.scene.fog, bf = W.baseFog;
    if (W.inCloud > 0.01) {
      // with volumetric clouds the raymarch already whites out the view; the fog only softens the terrain
      const vol = RJ.clouds && RJ.clouds.active();
      fog.near = RJ.lerp(bf.near, vol ? 80 : 2, W.inCloud);
      fog.far = RJ.lerp(bf.far, vol ? 1800 : 140, Math.pow(W.inCloud, 0.6));
      fog.color.copy(bf.color).lerp(W.cloudLit || bf.color, W.inCloud);
    } else { fog.near = bf.near; fog.far = bf.far; fog.color.copy(bf.color); }
    if (Math.abs(cam.position.y - HAZE.alt) > 150 + HAZE.alt * 0.06) { fitHaze(cam.position.y); if (W.inCloud <= 0.01) fog.color.copy(bf.color); }
    { const k = W.underwater ? 0 : 1 - W.inCloud, B = W.baseFogB || [0, 0, 0], C = W.baseFogC || [0, 0, 0]; ATMO.fogB.x = B[0] * k; ATMO.fogB.y = B[1] * k; ATMO.fogB.z = B[2] * k; ATMO.fogC.x = C[0] * k; ATMO.fogC.y = C[1] * k; ATMO.fogC.z = C[2] * k; }
    // under the sea in the dive zone: short, green-blue visibility
    W.underwater = cam.position.y < -0.5 && !!(RJ.realms && RJ.realms.diveAt(cam.position.x, cam.position.z));
    if (W.underwater) { fog.near = 4; fog.far = 520; fog.color.setRGB(0.06, 0.3, 0.36).multiplyScalar(0.4 + 0.6 * RJ.smooth(-12, 15, W.sunElev)); }
    if (W.baseGlow != null) ATMO.params.z = W.underwater ? 0 : W.baseGlow;
    // under a thick deck the light dims
    const under = cam.position.y < W.cloudBase && wx.clusters > 300 ? 0.75 : 1;
    if (W.flash <= 0) W.sun.intensity = W.sunIntensity * under;

    // lightning strikes, gusts and weather changes live in RJ.weather; W.flash (0..1, scaled by distance) lights the sky
    if (RJ.weather) RJ.weather.update(dt, cam);
    // sea state follows the wind (bigger swell, more whitecaps); rain dimples the surface
    W.seaState = RJ.damp(W.seaState || 1, RJ.clamp(wx.wind / 9, 0.5, 2.6), 0.2, dt);
    W.waterMat.uniforms.sea.value = W.seaState;
    W.waterMat.uniforms.rain.value = RJ.weather ? RJ.weather.rain : 0;
    if (RJ.ships) RJ.ships.update(dt, cam);
    if (RJ.life) RJ.life.update(dt, cam);
    if (RJ.lmodels) RJ.lmodels.update(cam);   // downloaded landmark models load as the camera nears them
    if (W.flash > 0) {
      W.flashPeak = W.flashPeak || 1;
      W.flash = Math.max(0, W.flash - dt * (W.flash > 0.5 * W.flashPeak ? 6 : 2.5));
      const r = W.flash / W.flashPeak, f = (r > 0.85 || (r > 0.4 && r < 0.55) ? W.flash : W.flash * 0.3);
      W.hemi.intensity = W.hemiIntensity + f * 1.6; { const q = (W.hemiIntensity + f * 1.6) * 2.3, FU = W.farMat.uniforms; FU.skyAmb.value.copy(W.hemi.color).multiplyScalar(q); FU.gndAmb.value.copy(W.hemi.groundColor).multiplyScalar(q); }
      W.skyMat.uniforms.flash.value = f * 0.6;
    } else { if (W.hemi.intensity > W.hemiIntensity + 1e-3) { const FU = W.farMat.uniforms, q = W.hemiIntensity * 2.3; FU.skyAmb.value.copy(W.hemi.color).multiplyScalar(q); FU.gndAmb.value.copy(W.hemi.groundColor).multiplyScalar(q); } W.hemi.intensity = W.hemiIntensity; W.skyMat.uniforms.flash.value = 0; }
    if (W.castleGroup) RJ.castle.update(dt, W.castleGroup);
    if (RJ.atlas && RJ.atlas.built) RJ.atlas.update(dt, cam);
    if (RJ.living && RJ.living.planned) RJ.living.update(dt, cam);
    updateRain(dt, cam, focusVel);
    // waterfall mist near the camera
    fallFxT += dt;
    if (fallFxT > 0.08 && RJ.fx && RJ.fx.smokeP) {
      fallFxT = 0;
      for (const f of W.falls) {
        if (f.base.distanceToSquared(cam.position) > 3500 * 3500) continue;
        RJ.fx.mist(f.base, f.width);
      }
    }
  };
})(window.RJ);

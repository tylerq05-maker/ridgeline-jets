/* Jet City — near-field detail around the camera: wind-blown grass when you fly low over meadows, scree boulders
 * on the slopes around you, and rooster-tail spray off the sea on low, fast passes.
 * Each layer is one InstancedMesh on a grid that wraps around the camera: an instance only moves (and only samples the
 * terrain again) when its grid cell slides from one side of the ring to the other, so the cost per frame is a loop over
 * the instances plus a few terrain samples for the cells that changed. Biome checks come from the terrain generator's
 * fields, cached per tile. Off on the Low graphics setting. */
(function (RJ) {
  "use strict";
  const NF = (RJ.nearfield = {});
  const U = { time: { value: 0 }, jet: { value: new THREE.Vector4(0, -1e6, 0, 0) }, rad: { value: 108 } };
  const hash = (a, b) => { const h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return h - Math.floor(h); };

  // terrain generator fields, cached per tile (they are the slow part)
  const tiles = new Map();
  function tile(x, z, T) {
    const tx = Math.floor(x / T), tz = Math.floor(z / T), k = (tx * 100003 + tz) * 2 + (T > 60 ? 1 : 0); // grass and boulders use different tile sizes: never each other's answers
    let t = tiles.get(k);
    if (!t) {
      if (tiles.size > 6000) tiles.clear();
      const W = RJ.world, cx = (tx + 0.5) * T, cz = (tz + 0.5) * T, f = W.fields(cx, cz);
      const ab = W.gen.airbaseMask ? W.gen.airbaseMask(cx, cz) : 0;
      t = { dry: f.dry || 0, h: f.h, urban: (f.urban || 0) + (f.nyc || 0), snow: f.snowZ || 0, glac: f.glac || 0, ash: f.ash || 0, mtn: f.mtn || 0, canyon: f.canyon || 0, ab,
        water: f.h < 1.5 || (f.wl > -1e8 && f.wl > f.h - 0.5) };
      tiles.set(k, t);
    }
    return t;
  }

  /* ---------- ground cover: tufts on crossed cards ----------
   * One drawn strip of four plants: meadow grass, tall grass gone to seed, wild flowers, broad-leaved herbs. Greens are
   * drawn in grey and take the ground's own colour; the flowers keep theirs. */
  function tuftTex() {
    const c = document.createElement("canvas"), N = 256; c.width = N * 4; c.height = 128; const g = c.getContext("2d"); let k = 0; const R = () => hash(++k, 77.7);
    const blade = (x, h, w, lean, v) => { const y = 128; g.fillStyle = `rgb(${v},${v},${v * 0.96 | 0})`; g.beginPath(); g.moveTo(x - w, y); g.quadraticCurveTo(x - w * 0.6 + lean * 0.25, y - h * 0.6, x + lean, y - h); g.quadraticCurveTo(x + w * 0.9 + lean * 0.35, y - h * 0.55, x + w, y); g.fill(); };
    for (let q = 0; q < 4; q++) {
      const x0 = q * N; g.save(); g.beginPath(); g.rect(x0 + 2, 0, N - 4, 128); g.clip();
      const n = [120, 90, 95, 60][q];
      for (let i = 0; i < n; i++) { const u = R(), x = x0 + 16 + u * (N - 32), env = Math.sqrt(Math.max(0, 1 - Math.pow(u * 2 - 1, 4))), h = (q === 1 ? 62 + R() * 60 : 38 + R() * 66) * (0.45 + 0.55 * env); blade(x, h, q === 1 ? 1.7 + R() * 1.2 : 2.2 + R() * 2.2, (R() - 0.5) * 44, 120 + (i / n) * 100 + R() * 30 | 0); if (q === 1 && R() < 0.4) { g.fillStyle = "rgb(236,232,216)"; g.save(); g.translate(x + (R() - 0.5) * 24, 128 - h); g.rotate((R() - 0.5) * 0.7); g.beginPath(); g.ellipse(0, 0, 2.6, 9, 0, 0, 7); g.fill(); g.restore(); } }
      if (q === 2) for (let i = 0; i < 26; i++) { const x = x0 + 22 + R() * (N - 44), y = 20 + R() * 62, c0 = ["#f4f2ea", "#f2cf3a", "#8f6fd0", "#f4f2ea", "#e06a7a"][i % 5], s = 4 + R() * 3.4; g.strokeStyle = "rgb(150,150,145)"; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 14, 128); g.stroke(); g.fillStyle = c0; for (let p = 0; p < 6; p++) { const a = p * 1.047; g.beginPath(); g.ellipse(x + Math.cos(a) * s * 0.7, y + Math.sin(a) * s * 0.45, s * 0.62, s * 0.42, a, 0, 7); g.fill(); } g.fillStyle = "#d9a520"; g.beginPath(); g.arc(x, y, s * 0.36, 0, 7); g.fill(); }
      if (q === 3) for (let i = 0; i < 70; i++) { const x = x0 + 26 + R() * (N - 52), y = 128 - R() * R() * 84 - 6, s = 9 + R() * 11, v = 135 + R() * 110 | 0; g.save(); g.translate(x, y); g.rotate((R() - 0.5) * 2.4); g.fillStyle = `rgb(${v},${v},${v * 0.94 | 0})`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * 0.75, s, 0); g.quadraticCurveTo(0, s * 0.75, -s, 0); g.fill(); g.strokeStyle = "rgba(90,90,85,0.6)"; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore(); }
      g.restore();
    }
    // spread the plants' colour into the transparent surround so mip levels have no dark fringe
    const im = g.getImageData(0, 0, c.width, 128), d = im.data, out = new Uint8Array(d.length); for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; const row = (i >> 2) / c.width | 0; out[(127 - row) * c.width * 4 + (i % (c.width * 4))] = a > 8 ? d[i] : 185; const o = (127 - row) * c.width * 4 + (i % (c.width * 4)); out[o + 1] = a > 8 ? d[i + 1] : 185; out[o + 2] = a > 8 ? d[i + 2] : 178; out[o + 3] = a; }
    const t = new THREE.DataTexture(out, c.width, 128, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
  }
  function grassGeo() {
    const pos = [], col = [], nor = [], uv = [], ix = [];
    for (let b = 0; b < 3; b++) {
      const a = b * 1.047 + 0.3, cx = Math.cos(a) * 1.28, cz = Math.sin(a) * 1.28, ox = -Math.sin(a) * 0.32 * (b - 1), oz = Math.cos(a) * 0.32 * (b - 1), lx = -Math.sin(a) * 0.16, lz = Math.cos(a) * 0.16, o = pos.length / 3;
      pos.push(ox - cx, 0, oz - cz, ox + cx, 0, oz + cz, ox + cx + lx, 1.12, oz + cz + lz, ox - cx + lx, 1.12, oz - cz + lz); uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      for (let i = 0; i < 4; i++) { nor.push(0, 1, 0); const v = i < 2 ? 0.72 : 1.22; col.push(v, v, v * (i < 2 ? 1 : 0.94)); }
      ix.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
    g.computeBoundingSphere();
    return g;
  }
  function grassMat() {
    const m = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x000000, shininess: 1 }), tuft = { value: tuftTex() };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { rjTime: U.time, rjJet: U.jet, rjRad: U.rad, gNoise: RJ.ground.U.gNoise, rjTuft: tuft });
      RJ.world.addCloudShadows(sh, "vGW");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vGW; varying vec2 vTu; uniform sampler2D rjTuft; varying vec2 vSl;").replace("#include <color_fragment>", "{ vec4 t = texture2D(rjTuft, vTu); if (t.a < 0.36) discard; float sat = max(t.r, max(t.g, t.b)) - min(t.r, min(t.g, t.b)); diffuseColor.rgb = mix(vColor.rgb * t.rgb * 1.22, t.rgb * 0.68, smoothstep(0.14, 0.24, sat)); }").replace("#include <normal_fragment_maps>", "normal = normalize(vNormal);").replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vSl.x; reflectedLight.indirectDiffuse *= 2.3 * vSl.y;");
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float rjTime; uniform vec4 rjJet; uniform float rjRad; uniform sampler2D gNoise; varying vec3 vGW; varying vec2 vTu; attribute vec4 aSl; varying vec2 vSl;").replace("#include <beginnormal_vertex>", "vSl = vec2(aSl.z, abs(aSl.w)); vec3 objectNormal = normalize(vec3(-aSl.x, 1.0, -aSl.y));\n#ifdef USE_INSTANCING\nobjectNormal.xz *= sign(vec2(instanceMatrix[0][0], instanceMatrix[2][2]));\n#endif")
        // the ground shader's own green under each clump (js/ground.js), so the blades grow out of the same colour
        .replace("#include <color_vertex>", ["#include <color_vertex>", "#ifdef USE_INSTANCING", "{ vec2 p = instanceMatrix[3].xz; vec4 nA = texture2D(gNoise, p / 7300.0), nB = texture2D(gNoise, vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / 1310.0); float dry = instanceColor.r, wet = instanceColor.g;",
          "  vec3 c = mix(vec3(0.265, 0.345, 0.150), vec3(0.385, 0.430, 0.215), nB.r); c = mix(c, vec3(0.200, 0.310, 0.135), smoothstep(0.45, 0.95, wet + (nA.b - 0.5) * 0.5) * 0.7);",
          "  float dr = dry * 1.5 + (nA.g - 0.5) * 0.55 + (nB.g - 0.5) * 0.45 - wet * 0.35 + 0.12 + smoothstep(500.0, 1900.0, instanceMatrix[3].y) * 0.35; c = mix(c, vec3(0.475, 0.430, 0.255), smoothstep(0.1, 0.85, dr) * 0.8);",
          "  vColor.rgb = color.rgb * c * (0.9 + 0.35 * instanceColor.b); vGW = instanceMatrix[3].xyz; float rk = fract(instanceColor.b * 7.31 + dry), cl = dry > 0.34 ? (rk < 0.75 ? 1.0 : 0.0) : aSl.w < 0.0 ? (rk < 0.35 ? 0.0 : 3.0) : rk < 0.66 ? 0.0 : rk < 0.78 ? 1.0 : rk < 0.90 ? 2.0 : 3.0; vTu = vec2((uv.x * 0.98 + 0.01 + cl) * 0.25, uv.y * 0.98); }", "#else", "vGW = vec3(0.0); vTu = vec2(0.0);", "#endif"].join("\n"))
        .replace("#include <begin_vertex>", [
          "#include <begin_vertex>",
          "#ifdef USE_INSTANCING",
          "{ vec3 rjIP = instanceMatrix[3].xyz; float rjH = max(position.y, 0.0); transformed.y -= max(abs(aSl.x), abs(aSl.y)) * 0.9 * (1.0 - step(0.5, position.y));",
          // shrink toward the edge of the ring so it never ends in a hard line
          "  float rjD = distance(rjIP.xz, cameraPosition.xz); transformed *= 1.0 - smoothstep(rjRad * 0.5, rjRad, rjD);",
          // gusts roll across the meadow (world space), plus a quick flutter
          "  float rjG = sin(rjTime * 1.1 + rjIP.x * 0.045 + rjIP.z * 0.03) * 0.5 + 0.5;",
          "  vec2 rjW = vec2(0.8, 0.6) * (0.12 + 0.3 * rjG) * rjH + vec2(sin(rjTime * 4.7 + rjIP.x * 0.9), cos(rjTime * 4.1 + rjIP.z * 0.8)) * 0.05 * rjH;",
          // jet downwash: flattened outward and buffeted when a jet passes low overhead
          "  vec2 rjDj = rjIP.xz - rjJet.xz; float rjDl = length(rjDj); float rjJk = rjJet.w * (1.0 - smoothstep(6.0, 55.0, rjDl));",
          "  rjW += rjDj / max(rjDl, 1.0) * rjJk * rjH * (0.9 + 0.3 * sin(rjTime * 23.0 + rjDl * 0.7));",
          "  transformed.y -= rjJk * rjH * 0.35;",
          // undo the instance's mirroring so the wind blows the same way for every clump
          "  transformed.x += rjW.x * sign(instanceMatrix[0][0]) / max(abs(instanceMatrix[0][0]), 0.2); transformed.z += rjW.y * sign(instanceMatrix[2][2]) / max(abs(instanceMatrix[2][2]), 0.2); }",
          "#endif"
        ].join("\n"));
    };
    m.customProgramCacheKey = () => "rjGrass";
    return m;
  }

  /* ---------- boulders ---------- */
  function rockGeo() {
    const g = new THREE.IcosahedronGeometry(1, 1);
    const P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      const n = 0.78 + 0.32 * hash(Math.round(x * 50) + Math.round(z * 31), Math.round(y * 70)) + 0.12 * Math.sin(x * 3.1 + z * 2.3);
      P.setXYZ(i, x * n * 1.25, y * n * (y < 0 ? 0.5 : 0.78), z * n);
    }
    // r170 icosahedra are non-indexed already; normals per face keep the faceted, fractured look
    g.computeVertexNormals();
    return g;
  }
  NF.rockGeo = rockGeo;
  NF.rockMat = function () {
    // boulders get no baked terrain occlusion, so full sky light made them glow pale blue against shaded slopes
    const m = new THREE.MeshStandardMaterial({ color: 0x8d8a83, roughness: 0.95, metalness: 0, flatShading: true, envMapIntensity: 0.25 });
    if (RJ.tex) RJ.tex.detail(m, "cliff", { space: "object", scale: 0.9, albedo: 0.85, normal: 0.9 });
    return m;
  };

  /* ---------- wrapping grid ---------- */
  function Layer(o) {
    this.o = o; this.N = Math.ceil((o.R * 2) / o.S); const n = this.N * this.N;
    this.mesh = new THREE.InstancedMesh(o.geo, o.mat, n);
    this.mesh.frustumCulled = false; this.mesh.visible = false;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.cell = new Int32Array(n * 2).fill(-2147483648);
    this._c = new THREE.Color(); this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = new THREE.Vector3(); this._s = new THREE.Vector3(); this._e = new THREE.Euler();
    const Z = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let i = 0; i < n; i++) { this.mesh.setMatrixAt(i, Z); this.mesh.setColorAt(i, this._c.setRGB(1, 1, 1)); }
  }
  Layer.prototype.update = function (cx, cz, budget) {
    const N = this.N, S = this.o.S, half = N >> 1, ccx = Math.round(cx / S), ccz = Math.round(cz / S), cell = this.cell;
    let dirty = 0;
    for (let iz = 0; iz < N; iz++) {
      let dz = (((iz - ccz) % N) + N) % N; if (dz >= half) dz -= N; const wz = ccz + dz;
      for (let ix = 0; ix < N; ix++) {
        let dx = (((ix - ccx) % N) + N) % N; if (dx >= half) dx -= N; const wx = ccx + dx;
        const i = iz * N + ix;
        if (cell[i * 2] === wx && cell[i * 2 + 1] === wz) continue;
        if (dirty >= budget) continue; // finish next frame
        cell[i * 2] = wx; cell[i * 2 + 1] = wz; dirty++;
        this.place(i, wx, wz);
      }
    }
    if (dirty) { this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
    return dirty;
  };
  Layer.prototype.hide = function (i) { this.mesh.setMatrixAt(i, this._m.makeScale(0, 0, 0)); };
  Layer.prototype.reset = function () { this.cell.fill(-2147483648); };

  /* grass: meadows, dry grassland, alpine pasture; not on rock, snow, sand, water, towns or runways */
  function placeGrass(i, wx, wz) {
    const S = this.o.S, W = RJ.world;
    const x = (wx + hash(wx, wz) * 0.9) * S, z = (wz + hash(wz, wx + 7) * 0.9) * S;
    const t = tile(x, z, 48);
    if (t.water || t.urban > 0.08 || t.snow > 0.3 || t.glac > 0.2 || t.ash > 0.3 || t.ab > 0.25 || t.dry > 0.62 || t.h > 2100) return this.hide(i);
    const h = W.terrainHeight(x, z), hx = W.terrainHeight(x + 2, z), hz = W.terrainHeight(x, z + 2);
    const sl = Math.max(Math.abs(hx - h), Math.abs(hz - h)) / 2;
    if (h < 2.5 || sl > 0.42 || hash(wx * 3, wz) < 0.08 + t.dry * 0.45) return this.hide(i);
    // sun and sky reaching this spot, and how wooded it is, from the ground the tuft stands on
    let vis = 1, ao = 1, wood = 0, farm = 0; const ch = W.chunks.get(Math.round(x / W.CH) + "," + Math.round(z / W.CH)), sa = ch && ch.mesh && ch.mesh.geometry.attributes.shade;
    if (sa && ch.heights) { const n = Math.round(Math.sqrt(ch.heights.length)), st = W.CH / (n - 1), gx = RJ.clamp(Math.round((x - ch.cx * W.CH) / st + (n - 1) / 2), 0, n - 1), gz = RJ.clamp(Math.round((z - ch.cz * W.CH) / st + (n - 1) / 2), 0, n - 1), q = gz * n + gx; vis = sa.getX(q); ao = sa.getY(q); const ca = ch.mesh.geometry.attributes.cov0; if (ca) { wood = ca.array[q * 4] / 255; farm = ca.array[q * 4 + 1] / 255; } }
    if (farm > 0.4 && hash(wx * 2, wz * 7) < 0.985) return this.hide(i); // crops are drawn by the ground itself; a few weeds stay
    if (wood > 0.5 && hash(wx * 5, wz * 2) < 0.6) return this.hide(i);
    this.sl.setXYZW(i, (hx - h) / 2, (hz - h) / 2, vis, wood > 0.5 ? -ao : ao); this.sl.needsUpdate = true;
    const s = (0.7 + hash(wx + 3, wz) * 0.9) * (1 - sl * 0.8) * (1 - t.dry * 0.4) * (t.h > 1400 ? 0.7 : 1);
    this._s.set(s * (hash(wx, wz + 1) < 0.5 ? -1 : 1), s * (0.8 + hash(wx + 1, wz) * 0.5), s * (hash(wx + 2, wz) < 0.5 ? -1 : 1));
    this._m.compose(this._p.set(x, h - 0.05, z), this._q.identity(), this._s);
    this.mesh.setMatrixAt(i, this._m);
    
    this._c.setRGB(t.dry, 0.35 + (1 - t.dry) * (t.canyon * 0.4) - RJ.smooth(700, 1700, t.h) * 0.3, hash(wx * 1.3, wz * 0.7)); // dryness, wetness, random: coloured in the shader
    this.mesh.setColorAt(i, this._c);
  }
  /* boulders: scree on slopes and in the mountains, the odd glacial erratic on open ground */
  function placeRock(i, wx, wz) {
    const S = this.o.S, W = RJ.world;
    const x = (wx + hash(wx, wz) * 0.9) * S, z = (wz + hash(wz + 5, wx) * 0.9) * S;
    const t = tile(x, z, 96);
    if (t.water || t.urban > 0.05 || t.ab > 0.1) return this.hide(i);
    const h = W.terrainHeight(x, z), hx = W.terrainHeight(x + 6, z), hz = W.terrainHeight(x, z + 6);
    const sl = Math.max(Math.abs(hx - h), Math.abs(hz - h)) / 6;
    // scree lies on slopes and at the foot of cliffs, not stuck to the sheer faces themselves
    const want = (RJ.smooth(0.18, 0.5, sl) * (0.35 + 0.65 * t.mtn) * 0.85 + 0.04 + t.dry * 0.06) * (1 - RJ.smooth(0.85, 1.25, sl));
    if (h < 1 || hash(wx * 1.7, wz * 2.3) > want) return this.hide(i);
    const big = hash(wx, wz * 3) < 0.12, s = (big ? 5 + hash(wx, wz + 9) * 7 : 1.2 + hash(wx + 9, wz) * 3.4) * (1 + sl * 0.6);
    this._e.set((hash(wx, wz + 2) - 0.5) * 0.6, hash(wx + 4, wz) * 6.28, (hash(wx + 5, wz) - 0.5) * 0.6);
    this._q.setFromEuler(this._e);
    this._m.compose(this._p.set(x, Math.min(h, hx, hz) - s * 0.25, z), this._q, this._s.set(s, s * (0.75 + hash(wx, wz + 4) * 0.5), s));
    this.mesh.setMatrixAt(i, this._m);
    // grey granite, warmer sandstone in dry country, dark basalt on ash fields
    const v = 0.36 + hash(wx + 6, wz) * 0.16;
    if (t.ash > 0.3) this._c.setRGB(v * 0.55, v * 0.53, v * 0.52);
    else if (t.dry > 0.4) this._c.setRGB(v * 1.35, v * 1.0, v * 0.78);
    else this._c.setRGB(v, v * 0.98, v * 0.94);
    this.mesh.setColorAt(i, this._c);
  }

  let grass = null, rocks = null, scene = null, sprayAcc = 0;
  function build() {
    scene = RJ.world.scene;
    grass = new Layer({ R: 110, S: 2.1, geo: grassGeo(), mat: grassMat() }); grass.place = placeGrass; grass.mesh.receiveShadow = true;
    grass.sl = new THREE.InstancedBufferAttribute(new Float32Array(grass.N * grass.N * 4), 4); grass.sl.setUsage(THREE.DynamicDrawUsage); grass.mesh.geometry.setAttribute("aSl", grass.sl);
    rocks = new Layer({ R: 1300, S: 34, geo: rockGeo(), mat: NF.rockMat() }); rocks.place = placeRock;
    scene.add(grass.mesh); scene.add(rocks.mesh);
  }

  const _v = new THREE.Vector3();
  /** Per frame, from world.update. focus = the jet (or whatever the camera follows). */
  let plan = null, planAb = null;
  NF.update = function (dt, cam, focus, vel) {
    const S = RJ.settings, W = RJ.world;
    const on = S.quality && S.quality !== "low" && S.nearDetail !== false && W.Q && W.Q.std;
    if (!on || W.underwater) { if (grass) { grass.mesh.visible = rocks.mesh.visible = false; } return; }
    if (!grass) build();
    if (grass.mesh.parent !== W.scene) { W.scene.add(grass.mesh); W.scene.add(rocks.mesh); grass.reset(); rocks.reset(); tiles.clear(); }
    if (plan !== W.sites || planAb !== W.airbase) { plan = W.sites; planAb = W.airbase; grass.reset(); rocks.reset(); tiles.clear(); } // the ground was planned anew: what was remembered is out of date
    U.time.value += dt;
    const p = cam.position, agl = p.y - W.ground(p.x, p.z);
    // grass only matters within a couple of hundred metres of the ground; boulders out to a kilometre and a half
    grass.mesh.visible = agl < 260;
    rocks.mesh.visible = agl < 1600;
    if (grass.mesh.visible) grass.update(p.x, p.z, S.quality === "ultra" ? 3000 : RJ.perf && RJ.perf.farShed ? 1200 : 2000);
    if (rocks.mesh.visible) rocks.update(p.x, p.z, 400);
    // downwash from the followed jet
    if (focus) { const fg = focus.y - W.ground(focus.x, focus.z); U.jet.value.set(focus.x, focus.y, focus.z, RJ.clamp(1 - (fg - 8) / 45, 0, 1)); }
    // rooster tail: spray thrown up off the sea on very low, fast passes
    if (focus && vel && RJ.fx && RJ.fx.smokeP) {
      const sp = vel.length(), hw = focus.y; // sea level is 0
      if (hw < 30 && hw > -1 && sp > 90 && W.isWaterAt(focus.x, focus.z)) {
        const k = RJ.clamp((30 - hw) / 26, 0, 1) * RJ.clamp((sp - 90) / 160, 0, 1);
        sprayAcc += dt * k * (S.quality === "ultra" ? 160 : 100);
        const n = Math.min(24, Math.floor(sprayAcc)); sprayAcc -= n;
        for (let i = 0; i < n; i++) {
          const back = 6 + Math.random() * 30, lat = (Math.random() - 0.5) * (6 + hw * 0.6);
          _v.copy(vel).setY(0).normalize();
          const x = focus.x - _v.x * back + _v.z * lat, z = focus.z - _v.z * back - _v.x * lat;
          RJ.fx.smokeP.spawn(x, 0.6, z, vel.x * 0.35 + (Math.random() - 0.5) * 8, 8 + Math.random() * 22 * k, vel.z * 0.35 + (Math.random() - 0.5) * 8,
            0.9 + Math.random() * 1.1, 1.5 + k * 2, 7 + k * 10, 0.93, 0.96, 1, 0.3 + 0.35 * k, -14, 0.8);
        }
      }
    }
  };
})(window.RJ);

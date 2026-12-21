/* Jet City — the Hidden Leaf Village, a giant landmark island, with a greater walled town built round it in code.
 * Model: "Naruto hiddenly village" by kyrox (Sketchfab, CC BY 4.0; fan art of the Naruto setting). It stands on
 * its own in open ocean, scaled up to about 6 km across, so no procedural terrain cuts through it. It loads when
 * you come within ~45 km (or pick it as a Free Flight region) and is solid: a coarse height grid built from the
 * mesh at load time stops aircraft flying through the cliffs and buildings. */
(function (RJ) {
  "use strict";
  const V = (RJ.village = { ready: false });
  const URL = "assets/landmarks/leaf.glb", SIZE = 6000, GRID = 128, LOAD_R = 45000;
  let site = null, loading = null, grid = null, lowWait = false;

  /** An open-ocean spot: deep water for 5 km all round, clear of the cities and the NYC / SF zones. */
  function findSite() {
    if (site) return site;
    const W = RJ.world, gen = W.gen, avoid = [];
    if (gen.nyc) avoid.push([gen.nyc.cx, gen.nyc.cz, 40000]);
    if (gen.sfZone) avoid.push([gen.sfZone.x, gen.sfZone.z, 35000]);
    if (RJ.cities) for (const k in RJ.cities.sites) { const s = RJ.cities.sites[k]; avoid.push([s.x, s.z, 30000]); }
    if (RJ.gcastles) for (const k in RJ.gcastles.sites) { const s = RJ.gcastles.sites[k]; avoid.push([s.x, s.z, 14000]); }
    // search outward from the game's own open-ocean region (the island archipelago sea)
    const o = W.findRegion ? W.findRegion("ocean") : null, ox = o ? o.x : 0, oz = o ? o.z : 0;
    for (let r = 0; r <= 120000 && !site; r += 3000) for (let k = 0; k < (r ? 48 : 1) && !site; k++) {
      const a = (k / 48) * Math.PI * 2 + r * 1e-5, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r;
      if (avoid.some(([ax, az, ar]) => Math.hypot(ax - x, az - z) < ar)) continue;
      let ok = true;
      for (let j = 0; j < 16 && ok; j++) { const b = (j / 16) * Math.PI * 2; for (const d of [0, 2000, 4200]) if (gen.height(x + Math.cos(b) * d, z + Math.sin(b) * d) > -8) { ok = false; break; } }
      if (ok) site = { x, z };
    }
    return site;
  }

  function load(urgent) { // urgent: the loading screen is waiting, so skip the models' low-priority hold-back
    if ((loading && !(urgent && lowWait)) || !findSite() || !RJ.models || !RJ.models.load) return loading;
    lowWait = !urgent; // an urgent call overtakes a load still parked behind the low-priority hold-back
    loading = RJ.models.load(URL, { low: !urgent }).then(async (scene) => {
      lowWait = false;
      if (V.group) return; // the other (urgent or parked) load got there first
      const m = scene.clone(true);
      m.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
      const s = SIZE / Math.max(size.x, size.z), c = box.getCenter(new THREE.Vector3());
      const g = new THREE.Group(); g.name = "leafVillage";
      m.position.set(-c.x, -box.min.y, -c.z); g.add(m);
      g.scale.setScalar(s); g.position.set(site.x, -6, site.z); // its base just under the waves
      g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = true; if (RJ.models.litMesh) RJ.models.litMesh(o); } }); // the file is unlit
      if (RJ.warmUp) await RJ.warmUp(g); // shaders and textures ready before it appears: no hitch mid-flight
      if (V.group) return;
      RJ.world.scene.add(g);
      g.updateMatrixWorld(true);
      // coarse height grid (world metres) for collisions
      const half = SIZE * 0.55, cs = (half * 2) / GRID, H = new Float32Array(GRID * GRID).fill(-1e9), v = new THREE.Vector3();
      g.traverse((o) => {
        if (!o.isMesh) return;
        const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
          const gx = Math.floor((v.x - site.x + half) / cs), gz = Math.floor((v.z - site.z + half) / cs);
          if (gx >= 0 && gz >= 0 && gx < GRID && gz < GRID) { const k = gz * GRID + gx; if (v.y > H[k]) H[k] = v.y; }
        }
      });
      grid = { H, half, cs };
      let town = null;
      try { town = buildTown(); } catch (e) { console.warn("Leaf Village town unavailable", e && e.message ? e.message : e); }
      if (town) { if (RJ.warmUp) await RJ.warmUp(town); RJ.world.scene.add(town); }
      V.group = g; V.ready = true; V.top = box.max.y * s - 6;
      V.dragonP = perchDragon(urgent);
    }).catch((e) => console.warn("Hidden Leaf Village unavailable", e && e.message ? e.message : e));
    return loading;
  }

  /* The black dragon ("Black Dragon with Idle Animation" by 3DHaupt, CC BY-NC 4.0): perched huge on the highest
     point of the village's cliff, playing its own idle animation. */
  let mixer = null, last = 0;
  function perchDragon(urgent) {
    let k = 0; for (let i = 1; i < grid.H.length; i++) if (grid.H[i] > grid.H[k]) k = i;
    const x = site.x - grid.half + ((k % GRID) + 0.5) * grid.cs, z = site.z - grid.half + (Math.floor(k / GRID) + 0.5) * grid.cs, y = grid.H[k];
    return RJ.models.load("assets/landmarks/dragon.glb", { low: !urgent }).then(async (scene) => {
      const d = scene; // used once: the skinned mesh keeps its own skeleton
      d.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(d), sz = b.getSize(new THREE.Vector3()), s = 220 / Math.max(sz.x, sz.z);
      const g = new THREE.Group(); g.add(d); d.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      g.scale.setScalar(s); g.position.set(x, y - 4, z); g.rotation.y = Math.atan2(x - site.x, z - site.z) + Math.PI; // facing out to sea
      d.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.castShadow = true; } });
      if (V.dragon) return;
      if (RJ.warmUp) await RJ.warmUp(g);
      if (V.dragon) return;
      RJ.world.scene.add(g); V.dragon = g;
      if (scene.animations && scene.animations.length) { mixer = new THREE.AnimationMixer(d); mixer.clipAction(scene.animations[0]).play(); }
    }).catch((e) => console.warn("Dragon unavailable", e && e.message ? e.message : e));
  }

  /* ======================= THE GREATER VILLAGE (procedural, built around the model) =======================
   * The model is a round island ~3 km across whose town stands ~260 m above the sea. Around it this builds, in code
   * (no downloads): a plateau out to ~8.5 km with sea cliffs; a walled town of a few thousand houses and shops on
   * ring and radial streets; a great round outer wall with towers and a main gate facing the approach; a market
   * avenue with stalls and lanterns to a tall round tower; training grounds; a carved cliff of stone faces on the
   * far side; a river that falls from that cliff, winds through town under red bridges and drops off the plateau
   * into the sea; forest; chimney smoke, birds, flags, and windows and lanterns that light up at night.
   * Cost: everything static is merged into a handful of vertex-coloured meshes split into angular sectors (so the
   * frustum culls most of it), small details and windows are drawn only near the camera, trees are instanced.
   * Layout is fixed to the model (its rock lies toward ROCK_A), so it is the same for every player. */
  const ROCK_A = -0.731, GY = 258, RIN = 3060, RW = 6950, SHORE = 8350, MC = 7380;
  const A_M = ROCK_A + Math.PI, A_G = ROCK_A + Math.PI / 2; // carved cliff opposite the rock; gate between, toward the sea approach
  const T = (V.town = { built: false });
  const TAU = Math.PI * 2;
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
    const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; }

  /* ---- the land: plateau, sea cliffs and the carved mountain (all relative to the site centre) ---- */
  const cliffR = (da) => MC + 150 * Math.sin(da * 9 + 1) + 70 * Math.sin(da * 23 + 0.3);
  function mountH(dx, dz) { // absolute height of the mountain, or -1e9 outside it
    const a = Math.atan2(dz, dx), da = angDiff(a, A_M), ad = Math.abs(da);
    if (ad > 0.95) return -1e9;
    const r = Math.hypot(dx, dz), u = r - cliffR(da);
    if (u < 0) return -1e9;
    const taper = sstep(0.95, 0.55, ad);
    const fall = sstep(1500, 3300, u);
    let h = (620 * sstep(0, 200, u) + 560 * sstep(150, 1300, u)) * (1 - fall) - (GY + 60) * fall;
    h += (vnoise(a * 30, u * 0.004) - 0.5) * 150 * sstep(150, 600, u) + 90 * Math.sin(da * 13 + u * 0.002) * sstep(200, 800, u);
    const base = plainH(dx, dz);
    return base + (GY + h - base) * taper;
  }
  function plainH(dx, dz) {
    const r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    const rs = SHORE + 230 * Math.sin(a * 3 + 1.3) + 140 * Math.sin(a * 7 + 0.4) + 70 * Math.sin(a * 13 + 2);
    if (r <= rs) return GY;
    const t = sstep(0, 560, r - rs);
    return GY - (GY + 48) * t + 18 * Math.sin(r * 0.02) * t * (1 - t);
  }
  const landH = (dx, dz) => Math.max(plainH(dx, dz), mountH(dx, dz));

  /* ---- the river: a polyline (angle from the cliff, radius), sampled densely ---- */
  const RIVER_W = 80;
  let riverPts = null;
  function makeRiver() {
    const key = [[0.4, 7900], [0.44, 7330], [0.5, 7000], [0.62, 6350], [0.86, 5850], [1.15, 5650], [1.45, 5780], [1.7, 6300], [1.86, 7100], [1.95, 8000], [2.0, 9300]];
    const P = key.map(([da, r]) => [Math.cos(A_M + da) * r, Math.sin(A_M + da) * r]), out = [];
    for (let i = 0; i < P.length - 1; i++) { // Catmull-Rom through the key points
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      const n = Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 40);
      for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t;
        const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
        out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]); }
    }
    out.push(P[P.length - 1]);
    return out;
  }
  function riverDist(x, z) {
    let best = 1e9;
    for (let i = 0; i < riverPts.length - 1; i += 1) {
      const a = riverPts[i], b = riverPts[i + 1], vx = b[0] - a[0], vz = b[1] - a[1], L = vx * vx + vz * vz;
      let t = ((x - a[0]) * vx + (z - a[1]) * vz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - a[0] - vx * t, z - a[1] - vz * t); if (d < best) best = d;
    }
    return best;
  }

  /* ---- geometry builder: unit templates appended through a transform into big vertex-coloured buffers ---- */
  function tpl(geo, dropBottom) {
    const g = geo.index ? geo.toNonIndexed() : geo; g.computeVertexNormals();
    let p = g.attributes.position.array, n = g.attributes.normal.array;
    if (dropBottom) { const kp = [], kn = []; for (let i = 0; i < p.length; i += 9) { if (n[i + 1] < -0.9 && n[i + 4] < -0.9 && n[i + 7] < -0.9) continue; for (let j = 0; j < 9; j++) { kp.push(p[i + j]); kn.push(n[i + j]); } } p = new Float32Array(kp); n = new Float32Array(kn); }
    return { p, n };
  }
  function gableGeo() { // ridge along x; base 1 x 1 at y 0, ridge at y 1
    const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, 0, -0.5, 0, -0.5, 0.5, 1, 0, -0.5, 1, 0, // back slope
      -0.5, 0, 0.5, -0.5, 1, 0, 0.5, 1, 0, -0.5, 0, 0.5, 0.5, 1, 0, 0.5, 0, 0.5, // front slope
      -0.5, 0, -0.5, -0.5, 1, 0, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 1, 0]; // gable ends
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); return g;
  }
  function hipGeo() { // ridge from x -0.22..0.22 at y 1
    const r = 0.22, v = [-0.5, 0, -0.5, 0.5, 0, -0.5, r, 1, 0, -0.5, 0, -0.5, r, 1, 0, -r, 1, 0,
      -0.5, 0, 0.5, -r, 1, 0, r, 1, 0, -0.5, 0, 0.5, r, 1, 0, 0.5, 0, 0.5,
      -0.5, 0, -0.5, -r, 1, 0, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0, 0.5, r, 1, 0];
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); return g;
  }
  function quadGeo() { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); return g; } // faces +z
  let TPL = null;
  function templates() {
    if (TPL) return TPL;
    const up = (g) => { g.translate(0, 0.5, 0); return g; };
    TPL = {
      box: tpl(up(new THREE.BoxGeometry(1, 1, 1)), true),
      boxAll: tpl(up(new THREE.BoxGeometry(1, 1, 1))),
      gable: tpl(gableGeo()), hip: tpl(hipGeo()),
      pyr: tpl(up(new THREE.ConeGeometry(0.7071, 1, 4, 1, true).rotateY(Math.PI / 4))),
      cyl: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false)), true),
      cyl6: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true))),
      cone: tpl(up(new THREE.ConeGeometry(0.5, 1, 12, 1, true))),
      eave: tpl(up(new THREE.CylinderGeometry(0.32, 0.5, 1, 12, 1, true))),
      sph: tpl(new THREE.SphereGeometry(0.5, 12, 8)),
      quad: tpl(quadGeo()),
      blob: tpl(new THREE.IcosahedronGeometry(0.5, 0)), cone7: tpl(up(new THREE.ConeGeometry(0.5, 1, 7, 1, true))), cyl4: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true))),
    };
    return TPL;
  }
  function Buf() { this.p = []; this.n = []; this.c = []; }
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _t = new THREE.Vector3(), _nm = new THREE.Matrix3();
  /** Append template t scaled (sx,sy,sz), rotated (rx, ry, rz) and moved to (x,y,z), in colour col. */
  Buf.prototype.add = function (t, x, y, z, sx, sy, sz, ry, col, rx, rz) {
    _e.set(rx || 0, ry || 0, rz || 0, "YXZ"); _q.setFromEuler(_e); _m.compose(_t.set(x, y, z), _q, _s.set(sx, sy, sz)); _nm.getNormalMatrix(_m);
    const e = _m.elements, ne = _nm.elements, P = t.p, N = t.n, op = this.p, on = this.n, oc = this.c;
    for (let i = 0; i < P.length; i += 3) {
      const px = P[i], py = P[i + 1], pz = P[i + 2];
      op.push(e[0] * px + e[4] * py + e[8] * pz + e[12], e[1] * px + e[5] * py + e[9] * pz + e[13], e[2] * px + e[6] * py + e[10] * pz + e[14]);
      const nx = N[i], ny = N[i + 1], nz = N[i + 2];
      let ax = ne[0] * nx + ne[3] * ny + ne[6] * nz, ay = ne[1] * nx + ne[4] * ny + ne[7] * nz, az = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      const l = Math.hypot(ax, ay, az) || 1; on.push(ax / l, ay / l, az / l);
      oc.push(col[0], col[1], col[2]);
    }
  };
  /** A flat quad lying on the ground from (x1,z1) to (x2,z2), width w, at height y. */
  Buf.prototype.strip = function (x1, z1, x2, z2, w, y1, y2, col) {
    const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz) || 1, ox = (-dz / L) * w * 0.5, oz = (dx / L) * w * 0.5;
    const v = [x1 + ox, y1, z1 + oz, x2 + ox, y2, z2 + oz, x2 - ox, y2, z2 - oz, x1 + ox, y1, z1 + oz, x2 - ox, y2, z2 - oz, x1 - ox, y1, z1 - oz];
    for (let i = 0; i < 18; i++) this.p.push(v[i]); // this winding faces up
    for (let i = 0; i < 6; i++) { this.n.push(0, 1, 0); this.c.push(col[0], col[1], col[2]); }
  };
  Buf.prototype.mesh = function (mat, name) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = name || "town"; m.castShadow = false; m.receiveShadow = false; m.matrixAutoUpdate = false;
    this.p = this.n = this.c = null;
    return m;
  };

  const PAL = {
    wall: [[0.86, 0.79, 0.64], [0.84, 0.82, 0.74], [0.8, 0.68, 0.5], [0.8, 0.6, 0.48], [0.7, 0.7, 0.68], [0.85, 0.74, 0.56], [0.72, 0.76, 0.78], [0.78, 0.72, 0.6], [0.66, 0.52, 0.4]],
    roof: [[0.7, 0.2, 0.14], [0.16, 0.5, 0.52], [0.2, 0.34, 0.66], [0.28, 0.5, 0.28], [0.5, 0.3, 0.18], [0.82, 0.44, 0.14], [0.78, 0.26, 0.18], [0.62, 0.18, 0.16], [0.86, 0.56, 0.2]],
    sign: [[0.85, 0.15, 0.12], [0.95, 0.8, 0.2], [0.15, 0.35, 0.75], [0.95, 0.95, 0.92], [0.2, 0.6, 0.3], [0.9, 0.45, 0.12], [0.6, 0.2, 0.55]],
    awn: [[0.85, 0.2, 0.15], [0.2, 0.45, 0.8], [0.95, 0.75, 0.2], [0.25, 0.65, 0.35], [0.92, 0.92, 0.88], [0.85, 0.4, 0.6]],
    lamp: [[1, 0.35, 0.18], [1, 0.62, 0.25], [1, 0.82, 0.45]],
    win: [[1, 0.78, 0.45], [1, 0.86, 0.6], [0.95, 0.7, 0.4], [0.85, 0.9, 1]],
  };
  const SECT = 16, RINGS = [0, 3800, 4500, 5250, 6000, RW - 160];
  const sectorOf = (x, z) => ((Math.floor(((Math.atan2(z, x) + TAU) % TAU) / TAU * SECT)) % SECT);

  function buildTown() {
    if (T.built) return T.group;
    const t0 = performance.now(), R = rng(7123), tp = templates(), sx = site.x, sz = site.z;
    riverPts = makeRiver();
    const gen = RJ.world.gen;
    const bld = [], det = [], win = [];
    for (let i = 0; i < SECT; i++) { bld.push(new Buf()); det.push(new Buf()); win.push(new Buf()); }
    const lampPts = [], smokeSrc = [], flagPts = [];
    // collision grid for everything standing on the land (the land itself is analytic)
    const CG = 40, CH = 10800, CN = Math.ceil((CH * 2) / CG), CGH = new Float32Array(CN * CN).fill(-1e9);
    const stamp = (x, z, rad, top) => { const r = Math.ceil(rad / CG); const gx0 = Math.floor((x + CH) / CG), gz0 = Math.floor((z + CH) / CG);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const gx = gx0 + i, gz = gz0 + j; if (gx < 0 || gz < 0 || gx >= CN || gz >= CN) continue; const k = gz * CN + gx; if (top > CGH[k]) CGH[k] = top; } };
    const isle = (x, z) => gen.height(sx + x, sz + z) > GY - 25; // natural islands poking up through the plateau
    const inMount = (x, z, m) => mountH(x, z) > GY + (m || 2) || Math.hypot(x, z) > cliffR(angDiff(Math.atan2(z, x), A_M)) - 60 && Math.abs(angDiff(Math.atan2(z, x), A_M)) < 0.9;
    const polar = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];

    /* -- reserved areas -- */
    // the model's own island: how far its town reaches along each bearing (from the collision grid), so the new
    // streets start right at its edge
    const NF = 96, foot = new Float32Array(NF);
    for (let i = 0; i < NF; i++) { const a = (i / NF) * TAU; let last = 1800;
      for (let r = 1800; r < 3600; r += 25) { const gx = Math.floor((Math.cos(a) * r + grid.half) / grid.cs), gz = Math.floor((Math.sin(a) * r + grid.half) / grid.cs);
        if (gx >= 0 && gz >= 0 && gx < GRID && gz < GRID && grid.H[gz * GRID + gx] > 200) last = r; }
      foot[i] = last; }
    const foot2 = foot.map((v, i) => Math.max(v, foot[(i + 1) % NF], foot[(i + NF - 1) % NF]));
    const rin = (a) => { const f = (((a % TAU) + TAU) % TAU) / TAU * NF, i = Math.floor(f) % NF, t = f - Math.floor(f); return foot2[i] * (1 - t) + foot2[(i + 1) % NF] * t + 70; };
    const ringR = (k, a) => (k === 0 ? rin(a) : RINGS[k] + 45 * Math.sin(3 * a + k * 1.7) + 25 * Math.sin(7 * a + k * 0.9));
    const gateDir = [Math.cos(A_G), Math.sin(A_G)];
    const towerR = rin(A_G) + 520, tower = polar(A_G, towerR);
    const fields = [[A_G + 0.78, 5450, 420, 300], [A_G - 0.62, 5600, 380, 280], [A_G + 1.35, 4600, 360, 260]].map(([a, r, w, d]) => ({ x: Math.cos(a) * r, z: Math.sin(a) * r, a, w, d }));
    const inField = (x, z, m) => fields.some((f) => { const tx = -Math.sin(f.a), tz = Math.cos(f.a), u = (x - f.x) * tx + (z - f.z) * tz, v = (x - f.x) * Math.cos(f.a) + (z - f.z) * Math.sin(f.a); return Math.abs(u) < f.w / 2 + m && Math.abs(v) < f.d / 2 + m; });
    const avenue = (x, z) => { const along = x * gateDir[0] + z * gateDir[1], across = Math.abs(-x * gateDir[1] + z * gateDir[0]); return along > RIN - 200 && along < RW + 900 && across < 75; };
    const blocked = (x, z, m) => { const r = Math.hypot(x, z); return r < rin(Math.atan2(z, x)) + 20 || r > RW - 70 || isle(x, z) || inMount(x, z) || riverDist(x, z) < RIVER_W / 2 + 30 + m || inField(x, z, 30 + m) || Math.hypot(x - tower[0], z - tower[1]) < 330 + m || avenue(x, z); };

    /* -- streets -- */
    const ROAD = [0.66, 0.62, 0.53], ROAD2 = [0.72, 0.68, 0.58], RY = GY + 0.7;
    function lampPost(x, z, c) { const s = sectorOf(x, z); det[s].add(tp.cyl6, x, GY, z, 2.4, 22, 2.4, 0, [0.3, 0.2, 0.14]); win[s].add(tp.boxAll, x, GY + 17, z, 5.5, 7, 5.5, 0, PAL.lamp[c]); lampPts.push(x, GY + 20, z); }
    const roadsBuf = new Buf(), crossings = [];
    const roadOK = (x, z) => { const r = Math.hypot(x, z); return r > rin(Math.atan2(z, x)) - 30 && !isle(x, z) && !inMount(x, z, 1) && !inField(x, z, 0) && Math.hypot(x - tower[0], z - tower[1]) > 250; };
    const roadSeg = (x1, z1, x2, z2, w, col) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 40));
      for (let i = 0; i < n; i++) { const ax = x1 + (x2 - x1) * i / n, az = z1 + (z2 - z1) * i / n, bx = x1 + (x2 - x1) * (i + 1) / n, bz = z1 + (z2 - z1) * (i + 1) / n, mx = (ax + bx) / 2, mz = (az + bz) / 2;
        if (!roadOK(mx, mz)) continue;
        if (riverDist(mx, mz) < RIVER_W / 2 + 8) { crossings.push([mx, mz, Math.atan2(bz - az, bx - ax), w]); continue; }
        roadsBuf.strip(ax, az, bx, bz, w, RY, RY, col); }
    };
    for (let k = 0; k < RINGS.length; k++) { const n = Math.ceil((TAU * RINGS[k]) / 60), w = k === 0 || k === 3 ? 34 : 24;
      for (let i = 0; i < n; i++) { const a1 = (i / n) * TAU, a2 = ((i + 1) / n) * TAU, r1 = k === RINGS.length - 1 ? RINGS[k] : ringR(k, a1), r2 = k === RINGS.length - 1 ? RINGS[k] : ringR(k, a2);
        roadSeg(Math.cos(a1) * r1, Math.sin(a1) * r1, Math.cos(a2) * r2, Math.sin(a2) * r2, w, k === 3 ? ROAD2 : ROAD); } }
    const bandRad = [];
    for (let k = 0; k < RINGS.length - 1; k++) { const n = Math.max(24, Math.round((TAU * (RINGS[k] + RINGS[k + 1]) * 0.5) / 430)), off = R() * TAU;
      const angs = []; for (let i = 0; i < n; i++) angs.push(off + (i / n) * TAU + (R() - 0.5) * 0.4 / n * TAU); bandRad.push(angs);
      for (const a of angs) { const r1 = ringR(k, a), r2 = k + 1 === RINGS.length - 1 ? RINGS[k + 1] : ringR(k + 1, a); roadSeg(Math.cos(a) * r1, Math.sin(a) * r1, Math.cos(a) * r2, Math.sin(a) * r2, 20, ROAD);
        if (k > 0) { const x = Math.cos(a) * (r1 + 20) - Math.sin(a) * 18, z = Math.sin(a) * (r1 + 20) + Math.cos(a) * 18; if (roadOK(x, z) && riverDist(x, z) > 60) lampPost(x, z, 1); } } }
    // the main avenue: gate to the inner ring, split round the tower plaza
    roadsBuf.strip(gateDir[0] * (RIN - 60), gateDir[1] * (RIN - 60), gateDir[0] * (towerR - 330), gateDir[1] * (towerR - 330), 80, RY + 0.2, RY + 0.2, [0.8, 0.76, 0.66]);
    roadsBuf.strip(gateDir[0] * (towerR + 330), gateDir[1] * (towerR + 330), gateDir[0] * (RW + 1500), gateDir[1] * (RW + 1500), 80, RY + 0.2, RY + 0.2, [0.8, 0.76, 0.66]);
    { const n = 48; for (let i = 0; i < n; i++) { const a1 = (i / n) * TAU, a2 = ((i + 1) / n) * TAU; roadsBuf.strip(tower[0] + Math.cos(a1) * 300, tower[1] + Math.sin(a1) * 300, tower[0] + Math.cos(a2) * 300, tower[1] + Math.sin(a2) * 300, 70, RY + 0.25, RY + 0.25, [0.8, 0.76, 0.66]); }
      // the plaza paving
      for (let i = 0; i < n; i++) { const a1 = (i / n) * TAU, a2 = ((i + 1) / n) * TAU; roadsBuf.p.push(tower[0], RY + 0.15, tower[1], tower[0] + Math.cos(a2) * 280, RY + 0.15, tower[1] + Math.sin(a2) * 280, tower[0] + Math.cos(a1) * 280, RY + 0.15, tower[1] + Math.sin(a1) * 280); for (let j = 0; j < 3; j++) { roadsBuf.n.push(0, 1, 0); roadsBuf.c.push(0.74, 0.7, 0.62); } } }
    // training fields: packed earth, a log fence, posts and a little pavilion
    for (const f of fields) {
      const tx = -Math.sin(f.a), tz = Math.cos(f.a), nx = Math.cos(f.a), nz = Math.sin(f.a);
      roadsBuf.strip(f.x - tx * f.w / 2, f.z - tz * f.w / 2, f.x + tx * f.w / 2, f.z + tz * f.w / 2, f.d, RY - 0.1, RY - 0.1, [0.6, 0.48, 0.32]);
      const s = sectorOf(f.x, f.z), D = det[s], B = bld[s];
      for (let i = -1; i <= 1; i += 2) for (let k = -10; k <= 10; k++) { // fence posts along the long sides
        D.add(tp.cyl6, f.x + tx * (k * f.w / 21) + nx * i * f.d / 2, GY, f.z + tz * (k * f.w / 21) + nz * i * f.d / 2, 3, 9, 3, 0, [0.45, 0.32, 0.2]); }
      for (let i = -1; i <= 1; i += 2) D.add(tp.boxAll, f.x + nx * i * f.d / 2, GY + 6, f.z + nz * i * f.d / 2, f.w, 1.6, 1.6, Math.atan2(-tz, tx) * 0 - f.a + Math.PI / 2, [0.5, 0.36, 0.22]);
      for (let k = 0; k < 3; k++) { const u = (k - 1) * 70; B.add(tp.cyl, f.x + tx * u - nx * 60, GY, f.z + tz * u - nz * 60, 6, 26, 6, 0, [0.5, 0.36, 0.22]); }
      const px = f.x + tx * (f.w / 2 - 50) + nx * 40, pz = f.z + tz * (f.w / 2 - 50) + nz * 40;
      for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) B.add(tp.box, px + tx * i * 18 + nx * j * 14, GY, pz + tz * i * 18 + nz * j * 14, 3, 16, 3, -f.a, [0.55, 0.2, 0.15]);
      B.add(tp.hip, px, GY + 16, pz, 50, 12, 40, -f.a + Math.PI / 2, [0.24, 0.45, 0.32]);
      stamp(px, pz, 30, GY + 28);
    }

    /* -- houses -- */
    let nHouse = 0;
    function house(x, z, ry, w, d, fl, rr) {
      const s = sectorOf(x, z), B = bld[s], D = det[s], Wn = win[s];
      const FH = 16, h = fl * FH + 4, wc = PAL.wall[Math.floor(rr() * PAL.wall.length)], k = 0.92 + rr() * 0.12, col = [wc[0] * k, wc[1] * k, wc[2] * k];
      const roofC = PAL.roof[Math.floor(rr() * PAL.roof.length)], style = rr();
      const c = Math.cos(ry), sn = Math.sin(ry); // local x = (c, -sn), local z = (sn, c) in world (three's rotation.y)
      const L = (lx, lz) => [x + c * lx + sn * lz, z - sn * lx + c * lz];
      let top = GY + h;
      if (style < 0.05) { // round house with a red band (like the old town's)
        const r = Math.min(w, d) * 0.62;
        B.add(tp.cyl, x, GY - 4, z, r * 2, h + 4, r * 2, 0, col);
        B.add(tp.eave, x, GY + h * 0.55, z, r * 2.08, 7, r * 2.08, 0, [0.72, 0.18, 0.14]);
        B.add(tp.cone, x, GY + h, z, r * 2.3, r * 0.5, r * 2.3, 0, roofC);
        for (let f = 0; f < fl; f++) for (let q = 0; q < 6; q++) { const a = q / 6 * TAU + ry; Wn.add(tp.quad, x + Math.sin(a) * (r + 0.4), GY + f * FH + 6, z + Math.cos(a) * (r + 0.4), r * 0.55, 5, 1, a, PAL.win[Math.floor(rr() * 4)].map((v) => (rr() < 0.3 ? v * 0.15 : v))); }
        top += r * 0.5;
      } else {
        B.add(tp.box, x, GY - 4, z, w, h + 4, d, ry, col);
        if (style < 0.27) { // flat roof with parapet, often a water tank
          B.add(tp.box, x, GY + h, z, w * 1.02, 2.5, d * 1.02, ry, [col[0] * 0.82, col[1] * 0.82, col[2] * 0.82]);
          if (rr() < 0.55) { const p = L((rr() - 0.5) * w * 0.4, (rr() - 0.5) * d * 0.4), tr = 6 + rr() * 4; D.add(tp.cyl6, p[0], GY + h, p[1], tr * 1.6, 4, tr * 1.6, 0, [0.4, 0.4, 0.42]); D.add(tp.cyl, p[0], GY + h + 4, p[1], tr * 2, 11, tr * 2, 0, rr() < 0.5 ? [0.85, 0.85, 0.82] : [0.62, 0.72, 0.78]); top += 15; }
        } else if (style < 0.64) { // gable roof
          const rh = Math.min(w, d) * (0.38 + rr() * 0.18);
          B.add(tp.gable, x, GY + h, z, w * 1.08, rh, d * 1.12, ry, roofC); top += rh;
          if (rr() < 0.16) { const p = L(w * 0.25, d * 0.12); B.add(tp.box, p[0], GY + h, p[1], 5, rh + 6, 5, ry, [0.5, 0.45, 0.42]); smokeSrc.push([p[0], GY + h + rh + 6, p[1]]); }
        } else { // hip roof, sometimes a second tier (pagoda style)
          const rh = Math.min(w, d) * 0.36;
          B.add(tp.hip, x, GY + h, z, w * 1.16, rh, d * 1.16, ry, roofC); top += rh;
          if (fl >= 2 && rr() < 0.4) { B.add(tp.box, x, GY + h + rh * 0.5, z, w * 0.5, FH * 0.8, d * 0.5, ry, col); B.add(tp.hip, x, GY + h + rh * 0.5 + FH * 0.8, z, w * 0.66, rh * 0.8, d * 0.66, ry, roofC); top += FH * 0.8 + rh * 0.3; }
          if (rr() < 0.1) { const p = L(-w * 0.28, 0); B.add(tp.box, p[0], GY + h, p[1], 5, rh + 7, 5, ry, [0.5, 0.45, 0.42]); smokeSrc.push([p[0], GY + h + rh + 7, p[1]]); }
        }
        // windows: one band per floor on the front and back, sometimes the sides
        for (let f = 0; f < fl; f++) for (const side of [1]) {
          const wc2 = PAL.win[Math.floor(rr() * 4)], on = rr() < 0.72, wcol = on ? wc2 : [wc2[0] * 0.12, wc2[1] * 0.12, wc2[2] * 0.14];
          const p = L(0, side * (d / 2 + 0.4)); Wn.add(tp.quad, p[0], GY + f * FH + 5, p[1], w * 0.72, 5.5, 1, ry + (side < 0 ? Math.PI : 0), wcol);
          if (rr() < 0.45) { const q = L(side * (w / 2 + 0.4), 0); Wn.add(tp.quad, q[0], GY + f * FH + 5, q[1], d * 0.6, 5.5, 1, ry + side * Math.PI / 2, on ? wc2 : wcol); }
        }
        // shops: a sign board and a striped awning over the front
        if (rr() < 0.12) { const q = L(w * 0.36, d / 2 + 3); Wn.add(tp.boxAll, q[0], GY + 9, q[1], 4, 6, 4, ry, PAL.lamp[Math.floor(rr() * 3)]); lampPts.push(q[0], GY + 12, q[1]); }
        if (rr() < 0.2) {
          const sc = PAL.sign[Math.floor(rr() * PAL.sign.length)], ac = PAL.awn[Math.floor(rr() * PAL.awn.length)];
          const p = L(w * 0.3, d / 2 + 1.2); D.add(tp.quad, p[0], GY + Math.min(h - 10, 18), p[1], 9, 22, 1, ry, sc);
          const a = L(0, d / 2 + 6); D.add(tp.boxAll, a[0], GY + 11, a[1], w * 0.8, 1.2, 12, ry, ac, -0.35);
          if (rr() < 0.5) { const q = L(-w * 0.32, d / 2 + 3); Wn.add(tp.boxAll, q[0], GY + 13, q[1], 4, 6, 4, ry, PAL.lamp[0]); lampPts.push(q[0], GY + 16, q[1]); }
        }
      }
      stamp(x, z, Math.max(w, d) * 0.6, top);
      nHouse++;
    }
    // walk each band: rows of houses along both ring roads and a back-to-back pair in the middle of deep blocks
    for (let k = 0; k < RINGS.length - 1; k++) {
      const angs = bandRad[k], rows = [];
      const dep = () => 46 + R() * 30, last = k + 1 === RINGS.length - 1;
      for (let off = 30; off < 1400; off += 104) rows.push([off, 1]);
      rows.push([-30, -1]); // the row facing the outer ring road
      for (let i = 0; i < angs.length; i++) {
        const a1 = angs[i], a2 = angs[(i + 1) % angs.length] + (i === angs.length - 1 ? TAU : 0);
        const cellR = rng(k * 1000 + i * 7 + 1), park = cellR() < 0.09;
        for (const [off, dir] of rows) {
          const amid = (a1 + a2) / 2, rr0 = dir > 0 ? ringR(k, amid) + off : (last ? RINGS[k + 1] : ringR(k + 1, amid)) + off;
          let a = a1 + 24 / rr0;
          while (a < a2 - 24 / rr0) {
            const w = 50 + cellR() * 52, d = dep(), da = (w + 9 + cellR() * 16) / rr0, ac = a + (w / 2) / rr0;
            if (ac + (w / 2) / rr0 > a2 - 20 / rr0) break;
            a += da;
            const r1 = ringR(k, ac), r2 = last ? RINGS[k + 1] : ringR(k + 1, ac);
            const r = dir > 0 ? r1 + off + d / 2 : r2 + off - d / 2;
            if (dir > 0 && r + d / 2 > r2 - 40 - 76) continue; // leave room for the outer row
            if (dir < 0 && r - d / 2 < r1 + 30) continue;
            if (park || cellR() < 0.08) continue; // gardens
            const jr = r + (cellR() - 0.5) * 8, x = Math.cos(ac) * jr, z = Math.sin(ac) * jr;
            if (blocked(x, z, Math.max(w, d) * 0.5)) continue;
            const fl = 1 + Math.floor(Math.pow(cellR(), 1.6) * (k < 2 ? 5 : k < 4 ? 4 : 3));
            house(x, z, Math.PI / 2 - ac + (dir > 0 ? Math.PI : 0) + (cellR() - 0.5) * 0.08, w, d, fl, cellR);
          }
        }
      }
    }

    /* -- the market avenue: stalls under bright awnings, lantern posts all the way to the gate -- */
    for (let along = rin(A_G) + 60; along < RW - 80; along += 34) {
      if (Math.abs(along - towerR) < 360) continue;
      for (const side of [-1, 1]) {
        const ox = -gateDir[1] * side, oz = gateDir[0] * side, x = gateDir[0] * along + ox * 58, z = gateDir[1] * along + oz * 58, s = sectorOf(x, z), ry = Math.atan2(gateDir[0], gateDir[1]);
        if (riverDist(x, z) < 60) continue;
        if ((along / 34 | 0) % 3) { const ac = PAL.awn[Math.floor(R() * PAL.awn.length)];
          bld[s].add(tp.box, x, GY, z, 26, 9, 18, ry, [0.55, 0.4, 0.26]);
          det[s].add(tp.boxAll, x - ox * 2, GY + 12, z - oz * 2, 30, 1.5, 24, ry, ac, side * 0.25);
          stamp(x, z, 16, GY + 14);
        } else {
          det[s].add(tp.cyl6, x - ox * 16, GY, z - oz * 16, 2.4, 24, 2.4, 0, [0.3, 0.2, 0.14]);
          win[s].add(tp.boxAll, x - ox * 16, GY + 18, z - oz * 16, 6, 8, 6, 0, PAL.lamp[0]);
          lampPts.push(x - ox * 16, GY + 22, z - oz * 16);
        }
      }
    }
    // lantern posts round the middle ring road
    { const r = RINGS[3], n = Math.round((TAU * r) / 170); for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * (r + 22), z = Math.sin(a) * (r + 22); if (!roadOK(x, z) || riverDist(x, z) < 50) continue; const s = sectorOf(x, z);
      det[s].add(tp.cyl6, x, GY, z, 2.4, 22, 2.4, 0, [0.3, 0.2, 0.14]); win[s].add(tp.boxAll, x, GY + 17, z, 5.5, 7, 5.5, 0, PAL.lamp[1]); lampPts.push(x, GY + 20, z); } }

    /* -- the tower: a great round hall in tiers, red and white, at the head of the avenue -- */
    { const [x, z] = tower, s = sectorOf(x, z), B = bld[s], Wn = win[s], D = det[s];
      const tiers = [[120, 70, [0.88, 0.85, 0.78]], [96, 64, [0.86, 0.36, 0.26]], [72, 58, [0.9, 0.88, 0.82]], [50, 46, [0.84, 0.32, 0.24]]];
      let y = GY;
      for (const [r, h, col] of tiers) {
        B.add(tp.cyl, x, y - (y === GY ? 6 : 0), z, r * 2, h + (y === GY ? 6 : 0), r * 2, 0, col);
        B.add(tp.eave, x, y + h, z, r * 2.5, 12, r * 2.5, 0, [0.74, 0.2, 0.15]);
        for (let q = 0; q < 16; q++) { const a = (q / 16) * TAU; for (let f = 0; f < Math.floor(h / 18); f++) Wn.add(tp.quad, x + Math.sin(a) * (r + 0.6), y + 8 + f * 18, z + Math.cos(a) * (r + 0.6), r * 0.24, 7, 1, a, PAL.win[q % 3]); }
        y += h + 12;
      }
      B.add(tp.cone, x, y - 4, z, 120, 70, 120, 0, [0.72, 0.18, 0.13]);
      B.add(tp.cyl, x, y + 60, z, 5, 50, 5, 0, [0.3, 0.3, 0.3]);
      flagPts.push([x, y + 96, z, 0.85, 0.15, 0.12, 1.6]);
      // a ring of lanterns round the plaza
      for (let q = 0; q < 24; q++) { const a = (q / 24) * TAU, px = x + Math.cos(a) * 250, pz = z + Math.sin(a) * 250; D.add(tp.cyl6, px, GY, pz, 2.6, 26, 2.6, 0, [0.3, 0.2, 0.14]); Wn.add(tp.boxAll, px, GY + 20, pz, 7, 9, 7, 0, PAL.lamp[0]); lampPts.push(px, GY + 24, pz); }
      stamp(x, z, 130, y + 110);
    }

    /* -- the great wall: a ring of tall pale walls with round towers, broken only by the gate, the river and the cliff -- */
    const wallC = [0.86, 0.8, 0.66], capC = [0.62, 0.55, 0.45], WH = 92, WT = 34;
    { const n = Math.ceil((TAU * RW) / 118);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU, x = Math.cos(a) * RW, z = Math.sin(a) * RW, s = sectorOf(x, z), ry = -a; // local x radial, z along the wall
        if (Math.abs(angDiff(a, A_G)) < 0.026) continue; // the gateway
        if (mountH(x, z) > GY + WH * 0.6 || isle(x, z)) continue;
        const rd = riverDist(x, z);
        if (rd < RIVER_W / 2 + 12) { bld[s].add(tp.boxAll, x, GY + WH - 26, z, WT + 6, 26, 128, ry, wallC); continue; } // water gate: the wall bridges the river
        bld[s].add(tp.box, x, GY - 6, z, WT, WH + 6, 126, ry, wallC);
        bld[s].add(tp.box, x, GY + WH, z, WT + 8, 5, 128, ry, capC);
        stamp(x, z, 70, GY + WH + 5);
        if (i % 8 === 0) {
          bld[s].add(tp.cyl, x, GY - 6, z, 70, WH + 40, 70, 0, [0.82, 0.76, 0.62]);
          bld[s].add(tp.cone, x, GY + WH + 34, z, 92, 40, 92, 0, PAL.roof[0]);
          stamp(x, z, 50, GY + WH + 80);
          flagPts.push([x, GY + WH + 92, z, 0.95, 0.5, 0.12, 1]);
          det[s].add(tp.cyl6, x, GY + WH + 70, z, 2.2, 30, 2.2, 0, [0.3, 0.3, 0.3]);
        }
        if (i % 4 === 2) { win[s].add(tp.boxAll, x - Math.cos(a) * 22, GY + WH - 18, z - Math.sin(a) * 22, 6, 8, 6, 0, PAL.lamp[1]); lampPts.push(x - Math.cos(a) * 22, GY + WH - 14, z - Math.sin(a) * 22); }
      }
    }
    /* -- the main gate -- */
    { const gx = gateDir[0] * RW, gz = gateDir[1] * RW, s = sectorOf(gx, gz), B = bld[s], D = det[s], ry = Math.atan2(gateDir[0], gateDir[1]);
      const tx = -gateDir[1], tz = gateDir[0];
      for (const side of [-1, 1]) {
        const px = gx + tx * side * 150, pz = gz + tz * side * 150;
        B.add(tp.box, px, GY - 6, pz, 72, 196, 84, ry, [0.84, 0.78, 0.64]);
        B.add(tp.box, px, GY + 190, pz, 82, 8, 92, ry, [0.6, 0.53, 0.43]);
        // the doors, swung open inward
        const hx = gx + tx * side * 112, hz = gz + tz * side * 112;
        B.add(tp.boxAll, hx - gateDir[0] * 52 - tx * side * 4, GY, hz - gateDir[1] * 52 - tz * side * 4, 8, 160, 104, ry + side * 0.12, [0.2, 0.42, 0.3]);
        flagPts.push([px + gateDir[0] * 46, GY + 150, pz + gateDir[1] * 46, 0.85, 0.15, 0.12, 1.4]);
        for (const k of [-1, 1]) { const lx = px + gateDir[0] * 48 + tx * k * 24, lz = pz + gateDir[1] * 48 + tz * k * 24; win[s].add(tp.boxAll, lx, GY + 60, lz, 10, 14, 10, 0, PAL.lamp[0]); lampPts.push(lx, GY + 67, lz); }
        stamp(px, pz, 60, GY + 200);
      }
      B.add(tp.boxAll, gx, GY + 172, gz, 300, 26, 64, ry, [0.84, 0.78, 0.64]);
      B.add(tp.hip, gx, GY + 198, gz, 380, 46, 104, ry, [0.2, 0.45, 0.36]);
      // the sign board over the gateway: pale plate, red border, a red mark
      const fx = gx + gateDir[0] * 33, fz = gz + gateDir[1] * 33;
      D.add(tp.boxAll, fx, GY + 160, fz, 140, 40, 3, ry, [0.7, 0.16, 0.12]);
      D.add(tp.quad, fx + gateDir[0] * 1.8, GY + 163, fz + gateDir[1] * 1.8, 132, 34, 1, ry, [0.93, 0.9, 0.82]);
      D.add(tp.cyl, fx + gateDir[0] * 2.2, GY + 180, fz + gateDir[1] * 2.2, 26, 1.5, 26, ry, [0.78, 0.14, 0.1], Math.PI / 2, 0);
      stamp(gx, gz, 170, GY + 250);
    }

    /* -- the river: water ribbon following the land, white where it falls; red bridges where streets cross -- */
    const riverBuf = new Buf();
    for (let i = 0; i < riverPts.length - 1; i++) {
      const a = riverPts[i], b = riverPts[i + 1], ya = landH(a[0], a[1]), yb = landH(b[0], b[1]);
      const steep = Math.abs(yb - ya) / Math.hypot(b[0] - a[0], b[1] - a[1]), wcol = steep > 0.5 ? [0.85, 0.9, 0.95] : steep > 0.15 ? [0.5, 0.68, 0.78] : [0.24, 0.45, 0.56];
      const w = RIVER_W * (steep > 0.5 ? 0.7 : 1);
      riverBuf.strip(a[0], a[1], b[0], b[1], w + 26, ya + 0.9, yb + 0.9, [0.42, 0.37, 0.27]); // banks
      riverBuf.strip(a[0], a[1], b[0], b[1], w, ya + 1.6, yb + 1.6, wcol);
    }
    const bridged = [];
    for (const [x, z, ang, w] of crossings) {
      if (bridged.some(([bx, bz]) => Math.hypot(bx - x, bz - z) < 120)) continue;
      bridged.push([x, z]);
      const s = sectorOf(x, z), B = bld[s], D = det[s], ry = -ang, ca = Math.cos(ang), sa = Math.sin(ang), span = RIVER_W + 60;
      for (let q = 0; q < 8; q++) { // a low arch in 8 planks
        const u0 = -span / 2 + (q / 8) * span, u1 = u0 + span / 8, y0 = GY + 2 + 12 * Math.sin(Math.PI * (q / 8)), y1 = GY + 2 + 12 * Math.sin(Math.PI * ((q + 1) / 8));
        B.add(tp.boxAll, x + ca * (u0 + u1) / 2, (y0 + y1) / 2, z + sa * (u0 + u1) / 2, span / 8 + 1, 3, w + 6, ry, [0.72, 0.22, 0.16], 0, Math.atan2(y1 - y0, span / 8));
        for (const k of [-1, 1]) D.add(tp.boxAll, x + ca * (u0 + u1) / 2 - sa * k * (w / 2 + 2), (y0 + y1) / 2 + 3, z + sa * (u0 + u1) / 2 + ca * k * (w / 2 + 2), span / 8, 6, 1.5, ry, [0.8, 0.25, 0.18], 0, Math.atan2(y1 - y0, span / 8));
      }
      stamp(x, z, span / 2, GY + 18);
    }

    /* -- farmland between the wall and the sea cliffs: patchwork plots of crops -- */
    function farm(x, z) { const r = Math.hypot(x, z); return r > RW + 160 && r < SHORE - 120 && vnoise(x * 0.0011 + 40, z * 0.0011) > 0.56 && !inMount(x, z, 1) && !isle(x, z) && riverDist(x, z) > RIVER_W + 40 && Math.abs(angDiff(Math.atan2(z, x), A_G)) > 0.05; }
    { const CROPS = [[0.42, 0.55, 0.22], [0.62, 0.6, 0.3], [0.33, 0.5, 0.3], [0.7, 0.64, 0.36], [0.3, 0.42, 0.18], [0.36, 0.55, 0.45]], FR = rng(555);
      for (let r = RW + 260; r < SHORE - 160; r += 150) { const n = Math.round((TAU * r) / 170);
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!farm(x, z)) continue;
          const c = CROPS[Math.floor(FR() * CROPS.length)], tx = -Math.sin(a), tz = Math.cos(a), L = 70 + FR() * 10;
          roadsBuf.strip(x - tx * L, z - tz * L, x + tx * L, z + tz * L, 132, RY - 0.3, RY - 0.3, c); } } }

    /* -- the carved cliff: five great stone faces looking over the town -- */
    { const B = new Buf(), stone = [0.66, 0.6, 0.52], dark = [0.24, 0.21, 0.19];
      const das = [-0.16, -0.08, 0, 0.08, 0.16];
      das.forEach((da, i) => {
        const a = A_M + da, rc = cliffR(da);
        const S = 1.75;
        let u = 0; while (u < 220 && mountH(Math.cos(a) * (rc + u), Math.sin(a) * (rc + u)) < GY + 340) u += 4;
        const r = rc + u - 34 * S, x = Math.cos(a) * r, z = Math.sin(a) * r, fy = GY + 340, ry = Math.atan2(-x, -z); // faces look at the village centre
        const fwd = [-Math.cos(a), -Math.sin(a)], rt = [Math.sin(a), -Math.cos(a)];
        const P = (f, s, y) => [x + fwd[0] * f * S + rt[0] * s * S, fy + y * S, z + fwd[1] * f * S + rt[1] * s * S];
        const add = (t, f, s, y, w, h, d, col, rx, rz) => { const p = P(f, s, y); B.add(t, p[0], p[1], p[2], w * S, h * S, d * S, ry, col, rx, rz); };
        add(tp.sph, 0, 0, 0, 170, 230, 110, stone); // head
        add(tp.sph, 6, 0, -70, 120, 80, 90, stone); // jaw
        add(tp.boxAll, 40, 0, 32, 150, 20, 34, [0.6, 0.55, 0.47], 0.1); // brow
        for (const k of [-1, 1]) { add(tp.sph, 44, k * 34, 14, 34, 18, 16, dark); add(tp.sph, 46, k * 64, -26, 34, 40, 24, stone); } // eyes, cheeks
        add(tp.boxAll, 54, 0, -22, 24, 54, 26, [0.63, 0.57, 0.49], -0.25); // nose
        add(tp.boxAll, 46, 0, -72, 56, 6, 10, dark); // mouth
        const hair = i % 5;
        if (hair === 0) for (let k = -2; k <= 2; k++) add(tp.cone, -10, k * 30, 96, 52, 90 - Math.abs(k) * 12, 52, stone, -0.3, k * 0.35);
        else if (hair === 1) add(tp.sph, -14, 0, 70, 190, 120, 140, [0.6, 0.55, 0.48]);
        else if (hair === 2) { add(tp.cyl, -20, 0, 100, 70, 70, 70, stone); add(tp.boxAll, 30, 0, 70, 176, 24, 30, [0.55, 0.52, 0.48]); }
        else if (hair === 3) for (let k = -1; k <= 1; k++) add(tp.boxAll, -6, k * 46, 104, 50, 60, 90, stone, -0.4, k * 0.5);
        else { add(tp.sph, -18, 0, 80, 180, 90, 130, [0.62, 0.57, 0.5]); for (const k of [-1, 1]) add(tp.sph, -30, k * 96, 0, 40, 160, 60, [0.62, 0.57, 0.5]); }
        stamp(x, z, 150, fy + 270);
      });
      T.faces = B;
    }

    /* -- the land mesh: one polar grid, plateau + sea cliffs + the mountain -- */
    const land = (() => {
      const rs = [2300]; for (let r = 2700; r < 6900; r += 350) rs.push(r);
      for (let r = 6900; r < 9300; r += 70) rs.push(r); for (let r = 9300; r <= 11300; r += 250) rs.push(r);
      const NA = 480, P = [], Cc = [], I = [];
      for (let j = 0; j < rs.length; j++) for (let i = 0; i <= NA; i++) {
        const a = (i / NA) * TAU, x = Math.cos(a) * rs[j], z = Math.sin(a) * rs[j], y = landH(x, z), m = mountH(x, z);
        P.push(x, y, z);
        const n = vnoise(x * 0.004, z * 0.004), n2 = vnoise(x * 0.02 + 7, z * 0.02);
        let c;
        if (y < -8) c = [0.18, 0.28, 0.3];
        else if (y < GY - 40 && m < GY) c = y < 14 ? [0.8, 0.74, 0.56] : [0.5 + 0.1 * n2, 0.44 + 0.08 * n2, 0.36]; // sand, then sea-cliff rock
        else if (m > GY + 12) { const hi = (m - GY) / 900, steep = Math.min(1, Math.abs(mountH(x * 1.003, z * 1.003) - m) / 25); c = steep > 0.5 ? [0.62 + 0.08 * n2, 0.55 + 0.07 * n2, 0.46 + 0.05 * n2] : [0.32 + 0.2 * hi + 0.06 * n, 0.44 + 0.08 * hi, 0.25 + 0.18 * hi]; }
        else c = [0.25 + 0.08 * n + 0.04 * n2, 0.38 + 0.07 * n, 0.19 + 0.05 * n2];
        Cc.push(c[0], c[1], c[2]);
      }
      const row = NA + 1;
      for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < NA; i++) {
        const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
        if (P[a * 3 + 1] < -30 && P[b * 3 + 1] < -30 && P[c * 3 + 1] < -30 && P[d * 3 + 1] < -30) continue; // under the sea
        I.push(a, b, c, b, d, c);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); g.computeVertexNormals(); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.name = "leafLand"; m.matrixAutoUpdate = false; return m;
    })();

    /* -- assemble: group at the site, one mesh per sector per layer -- */
    const G = new THREE.Group(); G.name = "leafTown"; G.position.set(sx, 0, sz);
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const winMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0.16, 0.18, 0.22) });
    const roadMat = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const waterMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: new THREE.Color(0.35, 0.4, 0.45), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    G.add(land);
    const rm = roadsBuf.mesh(roadMat, "leafRoads"); if (rm) G.add(rm);
    const wm = riverBuf.mesh(waterMat, "leafRiver"); if (wm) G.add(wm);
    const fm = T.faces.mesh(mat, "leafFaces"); if (fm) G.add(fm);
    T.sectors = [];
    for (let i = 0; i < SECT; i++) {
      const a = ((i + 0.5) / SECT) * TAU, cx = Math.cos(a) * 5200, cz = Math.sin(a) * 5200;
      const b = bld[i].mesh(mat, "leafHouses" + i), d = det[i].mesh(mat, "leafDetail" + i), w = win[i].mesh(winMat, "leafWindows" + i);
      [b, d, w].forEach((m) => m && G.add(m));
      T.sectors.push({ x: sx + cx, z: sz + cz, b, d, w });
    }
    /* -- trees: instanced conifers and broadleaf (some in blossom) -- */
    const treeGeo = (kind) => {
      const B = new Buf();
      if (kind === 0) { B.add(tp.cyl4, 0, 0, 0, 0.09, 0.3, 0.09, 0, [0.4, 0.28, 0.18]); B.add(tp.cone7, 0, 0.18, 0, 0.62, 0.5, 0.62, 0, [1, 1, 1]); B.add(tp.cone7, 0, 0.48, 0, 0.44, 0.52, 0.44, 0.4, [1, 1, 1]); }
      else { B.add(tp.cyl4, 0, 0, 0, 0.1, 0.45, 0.1, 0, [0.4, 0.28, 0.18]); B.add(tp.blob, 0, 0.66, 0, 0.95, 0.72, 0.95, 0, [1, 1, 1]); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(B.c, 3)); return g;
    };
    const trees = [[], []], TR = rng(99);
    const plant = (x, z, kind, y, big) => { const h = (kind === 0 ? 50 + TR() * 30 : 34 + TR() * 22) * (big || 1); trees[kind].push([x, y, z, h, TR() * TAU, TR()]); };
    for (let n = 0; n < 26000 && trees[0].length + trees[1].length < 3600; n++) { // forest outside the wall and on the mountain's flanks
      const a = TR() * TAU, r = RW + 90 + TR() * (SHORE - RW + 200), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (vnoise(x * 0.0016, z * 0.0016) < 0.5 || farm(x, z)) continue;
      const along = x * gateDir[0] + z * gateDir[1], across = Math.abs(-x * gateDir[1] + z * gateDir[0]); if (along > 0 && across < 90) continue;
      const y = landH(x, z); if (y < GY - 2 || y > GY + 700 || isle(x, z) || riverDist(x, z) < RIVER_W) continue;
      if (y > GY + 5 && Math.abs(mountH(x * 1.004, z * 1.004) - y) > 18) continue; // too steep
      plant(x, z, TR() < 0.7 ? 0 : 1, y - 2, 1.5);
    }
    for (let n = 0; n < 20000 && trees[0].length + trees[1].length < 5200; n++) { // gardens and parks in town, blossom on the avenue
      const a = TR() * TAU, r = RIN + 60 + TR() * (RW - RIN - 140), x = Math.cos(a) * r, z = Math.sin(a) * r, gx = Math.floor((x + CH) / CG), gz = Math.floor((z + CH) / CG);
      if (CGH[gz * CN + gx] > -1e8 || blocked(x, z, 6) && !avenue(x, z)) continue;
      if (avenue(x, z)) { const across = Math.abs(-x * gateDir[1] + z * gateDir[0]); if (across < 30) continue; }
      if (Math.abs(r - RINGS.reduce((b, q) => (Math.abs(q - r) < Math.abs(b - r) ? q : b), 0)) < 24) continue;
      plant(x, z, TR() < 0.35 ? 0 : 1, GY - 1);
    }
    const tmat = new THREE.MeshLambertMaterial({ vertexColors: true });
    T.trees = [];
    const TCH = 8, dummy = new THREE.Object3D(), tc = new THREE.Color();
    for (let kind = 0; kind < 2; kind++) {
      const geo = treeGeo(kind), chunks = []; for (let i = 0; i < TCH; i++) chunks.push([]);
      for (const t of trees[kind]) chunks[Math.floor(((Math.atan2(t[2], t[0]) + TAU) % TAU) / TAU * TCH) % TCH].push(t);
      chunks.forEach((list, ci) => {
        if (!list.length) return;
        const im = new THREE.InstancedMesh(geo, tmat, list.length); im.frustumCulled = false; im.castShadow = false; im.name = "leafTrees";
        list.forEach(([x, y, z, h, rot, v], i) => {
          dummy.position.set(x, y, z); dummy.rotation.set(0, rot, 0); dummy.scale.set(h * (0.85 + v * 0.3), h, h * (0.85 + v * 0.3)); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix);
          if (kind === 1 && v > 0.86 && Math.hypot(x, z) < RW) tc.setRGB(0.95, 0.62, 0.72); // blossom
          else if (kind === 1 && v > 0.8) tc.setRGB(0.78, 0.55, 0.22);
          else tc.setRGB(kind === 0 ? 0.16 + v * 0.06 : 0.26 + v * 0.1, kind === 0 ? 0.33 + v * 0.08 : 0.46 + v * 0.1, kind === 0 ? 0.18 + v * 0.04 : 0.18);
          im.setColorAt(i, tc);
        });
        const a = ((ci + 0.5) / TCH) * TAU; G.add(im); T.trees.push({ m: im, x: sx + Math.cos(a) * 7000, z: sz + Math.sin(a) * 7000 });
      });
    }

    /* -- night glow: soft sprites on every lantern -- */
    const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.25, "rgba(255,220,170,0.55)"); gr.addColorStop(1, "rgba(255,160,80,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); return t; })();
    { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(lampPts, 3));
      const pm = new THREE.PointsMaterial({ size: 110, map: glowTex, color: new THREE.Color(1, 0.62, 0.32), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
      T.glow = new THREE.Points(g, pm); T.glow.frustumCulled = false; T.glow.visible = false; T.glow.name = "leafGlow"; G.add(T.glow); }
    /* -- chimney smoke: rising, drifting puffs -- */
    { const src = smokeSrc.filter((_, i) => i % Math.max(1, Math.ceil(smokeSrc.length / 90)) === 0), PUFF = 7;
      const pos = new Float32Array(src.length * PUFF * 3), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const smTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(0.6, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
      T.smoke = new THREE.Points(g, new THREE.PointsMaterial({ size: 34, map: smTex, color: new THREE.Color(0.78, 0.78, 0.76), transparent: true, opacity: 0.55, depthWrite: false }));
      T.smoke.frustumCulled = false; T.smoke.name = "leafSmoke"; T.smokeSrc = src; T.puffs = PUFF; G.add(T.smoke); }
    /* -- flags: instanced cloth panels that flutter -- */
    { const geo = new THREE.PlaneGeometry(1, 1, 4, 1); geo.translate(0.5, -0.5, 0);
      const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), flagPts.length); im.frustumCulled = false; im.name = "leafFlags";
      flagPts.forEach((f, i) => im.setColorAt(i, tc.setRGB(f[3], f[4], f[5])));
      T.flags = im; T.flagPts = flagPts; G.add(im); }
    /* -- birds: a few flocks wheeling over the town -- */
    { const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.3, -1, 0.15, -0.2, 0, 0, -0.3, 0, 0, 0.3, 0, 0, -0.3, 1, 0.15, -0.2], 3)); geo.computeVertexNormals();
      const n = 60, im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: 0x2a2622, side: THREE.DoubleSide }), n); im.frustumCulled = false; im.name = "leafBirds";
      T.birds = im; T.flocks = [0, 1, 2, 3, 4].map((k) => ({ a: k * 1.3, r: 2600 + k * 900, y: GY + 160 + k * 50, sp: 0.025 + k * 0.004 })); G.add(im); }

    G.updateMatrixWorld(true);
    T.group = G; T.winMat = winMat; T.CGH = CGH; T.CG = CG; T.CH = CH; T.CN = CN; T.built = true;
    T.stats = { houses: nHouse, trees: trees[0].length + trees[1].length, lamps: lampPts.length / 3, bridges: bridged.length, smoke: T.smokeSrc.length, ms: Math.round(performance.now() - t0) };
    return G;
  }

  /** Per frame: day/night lighting, near-only detail, smoke, flags, birds. */
  let tt = 0;
  function townUpdate(cam, dt) {
    if (!T.built || !cam) return;
    const p = cam.position, cx = site.x, cz = site.z, D = Math.hypot(p.x - cx, p.z - cz);
    T.group.visible = D < 60000;
    if (!T.group.visible) return;
    tt += dt;
    const W = RJ.world, night = Math.min(1, Math.max(0, (3 - (W.sunElev != null ? W.sunElev : 30)) / 9));
    if (T._night !== night) {
      T._night = night;
      T.winMat.color.setRGB(0.16 + 1.15 * night, 0.18 + 0.97 * night, 0.22 + 0.73 * night);
      T.glow.visible = night > 0.15; T.glow.material.opacity = Math.min(1, night * 1.1);
    }
    const alt = Math.max(0, p.y - GY), near = 6500 + alt * 1.5, far = night > 0.15 ? 26000 : 11000 + alt * 2;
    for (const s of T.sectors) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (s.d) s.d.visible = d < near;
      if (s.w) s.w.visible = d < far;
    }
    for (const t of T.trees) t.m.visible = Math.hypot(p.x - t.x, p.z - t.z) < 22000;
    const live = D < 16000 + alt * 2;
    T.smoke.visible = live && night < 0.9; T.flags.visible = D < 14000; T.birds.visible = D < 12000;
    if (T.smoke.visible) {
      const P = T.smoke.geometry.attributes.position, a = P.array, src = T.smokeSrc, n = T.puffs;
      for (let i = 0; i < src.length; i++) for (let k = 0; k < n; k++) {
        const ph = (tt * 0.045 + k / n + i * 0.137) % 1, o = (i * n + k) * 3;
        a[o] = src[i][0] + ph * 70 + Math.sin(ph * 6 + i) * 6; a[o + 1] = src[i][1] + ph * 150; a[o + 2] = src[i][2] + ph * 30;
      }
      P.needsUpdate = true;
    }
    const dm = _m, q = _q, sc = _s, ps = _t;
    if (T.flags.visible) {
      T.flagPts.forEach((f, i) => { const s = 26 * f[6]; _e.set(0, 0.6 + Math.sin(tt * 2.2 + i) * 0.35, 0); q.setFromEuler(_e); dm.compose(ps.set(f[0], f[1], f[2]), q, sc.set(s * (0.9 + Math.sin(tt * 5 + i * 2) * 0.1), s * 0.6, s)); T.flags.setMatrixAt(i, dm); });
      T.flags.instanceMatrix.needsUpdate = true;
    }
    if (T.birds.visible) {
      let i = 0;
      for (const f of T.flocks) for (let k = 0; k < 12; k++, i++) {
        const a = f.a + tt * f.sp * (k % 2 ? 1 : 1.02) + k * 0.018, r = f.r + Math.sin(k * 1.7) * 60, y = f.y + Math.sin(tt * 0.6 + k) * 14 + (k % 3) * 8;
        _e.set(0, -a, Math.sin(tt * 9 + k) * 0.5); q.setFromEuler(_e); const s = 9 + (k % 4);
        dm.compose(ps.set(Math.cos(a) * r, y, Math.sin(a) * r), q, sc.set(s, s * (0.6 + 0.4 * Math.abs(Math.sin(tt * 9 + k))), s)); T.birds.setMatrixAt(i, dm);
      }
      T.birds.instanceMatrix.needsUpdate = true;
    }
  }
  /** Solid for aircraft: the land and everything built on it. */
  function townSolid(p) {
    if (!T.built) return false;
    const dx = p.x - site.x, dz = p.z - site.z;
    if (dx * dx + dz * dz > 11500 * 11500) return false;
    if (p.y < landH(dx, dz) + 3) return true;
    const gx = Math.floor((dx + T.CH) / T.CG), gz = Math.floor((dz + T.CH) / T.CG);
    if (gx < 0 || gz < 0 || gx >= T.CN || gz >= T.CN) return false;
    return p.y < T.CGH[gz * T.CN + gx] + 3;
  }
  V.landH = (x, z) => (site ? landH(x - site.x, z - site.z) : 0);

  /** Per frame (world.js): load when the camera gets near; animate the dragon and the town. */
  V.update = function (cam) {
    const now = performance.now(), dt = Math.min(0.1, (now - (last || now)) / 1000); if (mixer) mixer.update(dt); last = now;
    if (T.built) townUpdate(cam, dt);
    if (V.ready || loading || !cam || !RJ.world.gen) return;
    const s = findSite();
    if (s && Math.hypot(cam.position.x - s.x, cam.position.z - s.z) < LOAD_R) load();
  };
  /** Loading screen: a flight that starts within reach of the village loads it (and the dragon) before take-off,
   *  so neither streams in mid-flight. Resolves when both are in the scene (or straight away when out of range). */
  V.preload = function (x, z) {
    const s = findSite(); if (!s || Math.hypot(x - s.x, z - s.z) > LOAD_R) return Promise.resolve();
    const p = load(true); if (!p) return Promise.resolve();
    return p.then(() => V.dragonP);
  };
  /** Solid ground for aircraft (flight.js). */
  V.solidAt = function (p) {
    if (townSolid(p)) return true;
    if (!grid) return false;
    const gx = Math.floor((p.x - site.x + grid.half) / grid.cs), gz = Math.floor((p.z - site.z + grid.half) / grid.cs);
    if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return false;
    return p.y < grid.H[gz * GRID + gx] + 3;
  };
  /** Free Flight region "leaf": 15 km out over the sea, lined up on the main gate. */
  V.spawn = function () {
    const s = findSite(); if (!s) return null;
    load();
    const a = A_G, x = s.x + Math.cos(a) * 15000, z = s.z + Math.sin(a) * 15000;
    return { x, z, yaw: Math.atan2(-(s.x - x), -(s.z - z)), alt: 1500 };
  };
})(window.RJ);

/* Jet City — the Hidden Leaf Village, a giant landmark island, with a greater walled town built round it in code,
 * crowds of ninja villagers and running battles.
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
      if (ok) site = V.site = { x, z };
    }
    return site;
  }

  V.siteFor = () => { try { return findSite(); } catch (e) { return null; } };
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
      try { town = buildTown(); } catch (e) { console.warn("Leaf Village town unavailable", e && e.stack ? e.stack : e); }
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
   * (no downloads): a plateau out to ~8.5 km with sea cliffs and wooded hills behind; a walled town of ~8,400 houses
   * on ring and radial streets, in districts (a dense stucco centre of round and boxy houses with water tanks, pipes,
   * AC units, balconies, awnings, paper lanterns and sign boards in invented characters; an old timber quarter; walled
   * clan compounds; outskirts); a round red administration tower with a big roof sign, an academy, a hospital, a food
   * street and a market avenue; a great wall with towers and a main gate; training grounds; a river under red bridges;
   * forest and farmland; chimney smoke, birds, flags, and windows and lanterns that light up at night. The only
   * carved stone faces are the model's own, on its great rock. Villagers and battles: see buildLife below.
   * Cost: everything static is merged into a handful of vertex-coloured meshes split into angular sectors (so the
   * frustum culls most of it), small details, signs and windows are drawn only near the camera, trees are instanced.
   * Layout is fixed to the model (its rock lies toward ROCK_A), so it is the same for every player. */
  const ROCK_A = -0.731, GY = 258, RIN = 3060, RW = 6950, SHORE = 8350, MC = 7380;
  const A_M = ROCK_A + Math.PI, A_G = ROCK_A + Math.PI / 2; // wooded hills opposite the rock; gate between, toward the sea approach
  const T = (V.town = { built: false });
  const TAU = Math.PI * 2;
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  const sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash2(x, z) { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); }
  function vnoise(x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
    const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; }

  /* ---- the land: plateau, sea cliffs and the wooded hills behind the town (all relative to the site centre).
     The hills rise gently from just outside the wall, with a few bare rocky knolls; the only carved faces
     in the village are the model's own, on its great rock. ---- */
  const cliffR = (da) => MC + 150 * Math.sin(da * 9 + 1) + 70 * Math.sin(da * 23 + 0.3);
  function mountH(dx, dz) { // absolute height of the hills, or -1e9 outside them
    const a = Math.atan2(dz, dx), da = angDiff(a, A_M), ad = Math.abs(da);
    if (ad > 1.05) return -1e9;
    const r = Math.hypot(dx, dz), u = r - cliffR(da) + 250;
    if (u < 0) return -1e9;
    const taper = sstep(1.05, 0.6, ad);
    const fall = sstep(1700, 3400, u);
    let h = (150 * sstep(0, 700, u) + 230 * sstep(400, 1500, u)) * (1 - fall) - (GY + 60) * fall;
    // rolling ridges and knolls
    h += ((vnoise(a * 22, u * 0.003) - 0.5) * 170 + 70 * Math.sin(da * 11 + u * 0.0025)) * sstep(100, 900, u) * (1 - fall);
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
  /** Reverse each triangle's winding (the gable and hip vertex lists above are listed inside-out). */
  function flipGeo(g) { const a = g.attributes.position.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; } return g; }
  function quadGeo() { const g = new THREE.PlaneGeometry(1, 1); g.translate(0, 0.5, 0); return g; } // faces +z
  let TPL = null;
  function templates() {
    if (TPL) return TPL;
    const up = (g) => { g.translate(0, 0.5, 0); return g; };
    TPL = {
      box: tpl(up(new THREE.BoxGeometry(1, 1, 1)), true),
      boxAll: tpl(up(new THREE.BoxGeometry(1, 1, 1))),
      gable: tpl(flipGeo(gableGeo())), hip: tpl(flipGeo(hipGeo())),
      pyr: tpl(up(new THREE.ConeGeometry(0.7071, 1, 4, 1, true).rotateY(Math.PI / 4))),
      cyl: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 12, 1, false)), true),
      cyl6: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true))),
      cone: tpl(up(new THREE.ConeGeometry(0.5, 1, 12, 1, true))),
      eave: tpl(up(new THREE.CylinderGeometry(0.32, 0.5, 1, 12, 1, true))),
      sph: tpl(new THREE.SphereGeometry(0.5, 12, 8)),
      quad: tpl(quadGeo()),
      blob: tpl(new THREE.IcosahedronGeometry(0.5, 0)), cone7: tpl(up(new THREE.ConeGeometry(0.5, 1, 7, 1, true))), cyl4: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true))),
      // a gently curved (barrel) roof: half a cylinder lying along x, base 1 x 1 at y 0, crown at y 0.5
      barrel: tpl(new THREE.CylinderGeometry(0.5, 0.5, 1, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2)),
      tank: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1, false))), // closed: rooftop water tanks
      dome: tpl(new THREE.SphereGeometry(0.5, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)),
      ring: tpl(up(new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, true))),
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

  /* ---- shop signs: a canvas atlas of invented brush-stroke characters (no real words, no real logos) ----
     Row 0: 8 tall boards (64 x 128) with two stacked characters; row 1: the village's own invented emblem (a
     round seal with three peaks over a wave), and three big single characters for roof signs. White ground,
     dark strokes: the vertex colour tints the board. */
  function signAtlas() {
    const c = document.createElement("canvas"); c.width = 512; c.height = 256;
    const x = c.getContext("2d"), R = rng(4242);
    x.fillStyle = "#fff"; x.fillRect(0, 0, 512, 256);
    x.lineCap = "round"; x.lineJoin = "round"; x.strokeStyle = "#1c1410";
    const glyph = (cx, cy, s) => { // a few strokes on a 3x3 grid: frame, bars, hooks and dots
      x.lineWidth = s * 0.13;
      const P = (u, v) => [cx + (u - 0.5) * s * 0.8, cy + (v - 0.5) * s * 0.8];
      const n = 3 + Math.floor(R() * 4);
      for (let k = 0; k < n; k++) {
        const t = R(); x.beginPath();
        if (t < 0.3) { const v = Math.floor(R() * 4) / 3, u0 = R() * 0.3, u1 = 0.7 + R() * 0.3; x.moveTo(...P(u0, v)); x.lineTo(...P(u1, v + (R() - 0.5) * 0.08)); }
        else if (t < 0.55) { const u = Math.floor(R() * 4) / 3, v0 = R() * 0.3, v1 = 0.7 + R() * 0.3; x.moveTo(...P(u, v0)); x.lineTo(...P(u, v1)); if (R() < 0.4) x.lineTo(...P(u - 0.12, v1 - 0.1)); }
        else if (t < 0.75) { const u = R(), v = R() * 0.4; x.moveTo(...P(u, v)); x.quadraticCurveTo(...P(u + (R() - 0.5) * 0.4, v + 0.4), ...P(R() < 0.5 ? 0 : 1, 0.95)); }
        else if (t < 0.88) { const u = 0.2 + R() * 0.3, v = 0.2 + R() * 0.3, w = 0.3 + R() * 0.3; x.rect(...P(u, v), w * s * 0.8, w * s * 0.8); }
        else { const [px, py] = P(R(), R()); x.moveTo(px, py); x.lineTo(px + s * 0.08, py + s * 0.1); }
        x.stroke();
      }
    };
    for (let i = 0; i < 8; i++) { glyph(i * 64 + 32, 34, 52); glyph(i * 64 + 32, 94, 52); }
    // the emblem: a ring, three peaks and a wave under them
    { const cx = 64, cy = 192; x.lineWidth = 9; x.beginPath(); x.arc(cx, cy, 52, 0, Math.PI * 2); x.stroke();
      x.lineWidth = 7; x.beginPath(); x.moveTo(cx - 36, cy + 8); x.lineTo(cx - 16, cy - 26); x.lineTo(cx, cy - 4); x.lineTo(cx + 14, cy - 34); x.lineTo(cx + 38, cy + 8); x.stroke();
      x.beginPath(); x.moveTo(cx - 34, cy + 24); x.bezierCurveTo(cx - 18, cy + 10, cx - 8, cy + 38, cx + 6, cy + 24); x.bezierCurveTo(cx + 18, cy + 12, cx + 28, cy + 34, cx + 36, cy + 22); x.stroke(); }
    for (let i = 1; i < 4; i++) glyph(i * 128 + 64, 192, 110);
    const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
  }
  // cell k: 0..7 tall boards, 8 the emblem, 9..11 big characters
  const cellUV = (k) => (k < 8 ? [k / 8, 0.5, (k + 1) / 8, 1] : [(k - 8) / 4, 0, (k - 7) / 4, 0.5]);
  function SignBuf() { this.p = []; this.n = []; this.u = []; this.c = []; }
  /** A sign quad centred on (x, z), bottom at y, w x h, facing ry (+z rotated), showing cell k tinted col. */
  SignBuf.prototype.add = function (x, y, z, w, h, ry, k, col) {
    const c = Math.cos(ry), s = Math.sin(ry), ux = c * w / 2, uz = -s * w / 2, [u0, v0, u1, v1] = cellUV(k);
    const P = [[x - ux, y, z - uz, u0, 1 - v1], [x + ux, y, z + uz, u1, 1 - v1], [x + ux, y + h, z + uz, u1, 1 - v0], [x - ux, y + h, z - uz, u0, 1 - v0]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const q = P[i]; this.p.push(q[0], q[1], q[2]); this.n.push(s, 0, c); this.u.push(q[3], q[4]); this.c.push(col[0], col[1], col[2]); }
  };
  SignBuf.prototype.mesh = function (mat) {
    if (!this.p.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = "leafSigns"; m.matrixAutoUpdate = false; return m;
  };

  const PAL = {
    wall: [[0.86, 0.79, 0.64], [0.84, 0.82, 0.74], [0.8, 0.68, 0.5], [0.8, 0.6, 0.48], [0.7, 0.7, 0.68], [0.85, 0.74, 0.56], [0.72, 0.76, 0.78], [0.78, 0.72, 0.6], [0.66, 0.52, 0.4]],
    roof: [[0.7, 0.2, 0.14], [0.16, 0.5, 0.52], [0.2, 0.34, 0.66], [0.28, 0.5, 0.28], [0.5, 0.3, 0.18], [0.82, 0.44, 0.14], [0.78, 0.26, 0.18], [0.62, 0.18, 0.16], [0.86, 0.56, 0.2]],
    sign: [[0.85, 0.15, 0.12], [0.95, 0.8, 0.2], [0.15, 0.35, 0.75], [0.95, 0.95, 0.92], [0.2, 0.6, 0.3], [0.9, 0.45, 0.12], [0.6, 0.2, 0.55]],
    awn: [[0.85, 0.2, 0.15], [0.2, 0.45, 0.8], [0.95, 0.75, 0.2], [0.25, 0.65, 0.35], [0.92, 0.92, 0.88], [0.85, 0.4, 0.6]],
    lamp: [[1, 0.35, 0.18], [1, 0.62, 0.25], [1, 0.82, 0.45]],
    win: [[1, 0.78, 0.45], [1, 0.86, 0.6], [0.95, 0.7, 0.4], [0.85, 0.9, 1]],
  };
  // district palettes: cream / ochre / pale pink / beige stucco with red-orange and teal roofs in the centre;
  // dark timber and grey tile in the old quarter; white plaster in the clan compounds; earthy farmhouses outside
  const DPAL = {
    stucco: [[0.94, 0.88, 0.72], [0.9, 0.76, 0.5], [0.93, 0.78, 0.74], [0.88, 0.81, 0.68], [0.96, 0.84, 0.64], [0.92, 0.91, 0.86], [0.95, 0.9, 0.62], [0.84, 0.66, 0.5], [0.8, 0.86, 0.82]],
    roof: [[0.82, 0.3, 0.15], [0.88, 0.44, 0.17], [0.16, 0.54, 0.54], [0.26, 0.56, 0.36], [0.74, 0.22, 0.16], [0.2, 0.44, 0.56], [0.9, 0.55, 0.2], [0.35, 0.62, 0.55]],
    stripe: [[0.8, 0.24, 0.14], [0.88, 0.48, 0.16], [0.18, 0.5, 0.5], [0.92, 0.92, 0.88], [0.3, 0.5, 0.3]],
    tank: [[0.86, 0.86, 0.82], [0.62, 0.72, 0.76], [0.74, 0.6, 0.44], [0.55, 0.62, 0.5], [0.8, 0.5, 0.3]],
    timber: [[0.46, 0.33, 0.22], [0.54, 0.4, 0.27], [0.4, 0.29, 0.2], [0.86, 0.82, 0.72], [0.6, 0.46, 0.32]],
    plaster: [[0.93, 0.92, 0.88], [0.88, 0.86, 0.8], [0.9, 0.85, 0.75], [0.86, 0.78, 0.64], [0.62, 0.48, 0.34], [0.78, 0.7, 0.58], [0.82, 0.74, 0.7]],
    tile: [[0.2, 0.21, 0.25], [0.26, 0.25, 0.25], [0.18, 0.2, 0.24], [0.32, 0.21, 0.15], [0.17, 0.25, 0.24], [0.4, 0.18, 0.14]],
    earth: [[0.78, 0.68, 0.52], [0.7, 0.6, 0.46], [0.82, 0.74, 0.6], [0.66, 0.56, 0.42]],
    farmRoof: [[0.55, 0.45, 0.3], [0.62, 0.5, 0.32], [0.45, 0.36, 0.26], [0.7, 0.3, 0.18]],
  };
  /** 0 dense stucco centre, 1 old wooden quarter, 2 clan compounds, 3 outskirts, 4 residential stucco. */
  function districtOf(x, z) {
    const r = Math.hypot(x, z), dg = angDiff(Math.atan2(z, x), A_G);
    if (r < 4500) return 0;
    if (dg > 1.75 && dg < 2.75) return 1;
    if (dg < -0.95 && dg > -2.05) return 2;
    return r > 6000 ? 3 : 4;
  }
  const SECT = 16, RINGS = [0, 3800, 4500, 5250, 6000, RW - 160];
  const sectorOf = (x, z) => ((Math.floor(((Math.atan2(z, x) + TAU) % TAU) / TAU * SECT)) % SECT);

  function buildTown() {
    if (T.built) return T.group;
    const t0 = performance.now(), R = rng(7123), tp = templates(), sx = site.x, sz = site.z;
    riverPts = makeRiver();
    const gen = RJ.world.gen;
    const bld = [], det = [], win = [], sgn = [], roofs = [];
    for (let i = 0; i < SECT; i++) { bld.push(new Buf()); det.push(new Buf()); win.push(new Buf()); sgn.push(new SignBuf()); }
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
    // landmark lots: the academy, the hospital, the clan compounds and the food street (oriented rectangles)
    const lots = [];
    const lot = (kind, a, r, w, d, extra) => { const [x, z] = polar(a, r), o = Object.assign({ kind, a, x, z, w, d, ry: Math.PI / 2 - a }, extra || {}); lots.push(o); return o; };
    lot("academy", A_G + 0.2, 4150, 360, 260);
    lot("hospital", A_G - 0.21, 4120, 340, 240);
    const CLAN = [[0.8, 0.2, 0.15], [0.2, 0.35, 0.7], [0.85, 0.6, 0.15], [0.25, 0.55, 0.3], [0.55, 0.25, 0.6], [0.15, 0.15, 0.18], [0.9, 0.9, 0.85]];
    [[-1.17, 5000], [-1.47, 4920], [-1.8, 5040], [-1.27, 5800], [-1.62, 5760], [-1.93, 5880], [-1.42, 6460]].forEach(([da, r], i) => lot("clan", A_G + da, r, 250 + (i % 3) * 20, 230 + (i % 2) * 30, { clan: CLAN[i], seed: 900 + i }));
    { const along = 4850, x = gateDir[0] * along - gateDir[1] * 400, z = gateDir[1] * along + gateDir[0] * 400; // the food street runs off the avenue
      lots.push({ kind: "food", x, z, w: 130, d: 640, ry: Math.atan2(gateDir[0], gateDir[1]) + Math.PI / 2, a: Math.atan2(z, x) }); }
    const inLot = (x, z, m, kind) => lots.some((L) => { if (kind && L.kind !== kind) return false; const c = Math.cos(L.ry), s = Math.sin(L.ry), dx = x - L.x, dz = z - L.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) < L.w / 2 + m && Math.abs(v) < L.d / 2 + m; });
    const blocked = (x, z, m) => { const r = Math.hypot(x, z); return r < rin(Math.atan2(z, x)) + 20 || r > RW - 70 || isle(x, z) || inMount(x, z) || riverDist(x, z) < RIVER_W / 2 + 30 + m || inField(x, z, 30 + m) || Math.hypot(x - tower[0], z - tower[1]) < 330 + m || avenue(x, z) || inLot(x, z, 20 + m); };

    /* -- streets -- */
    const ROAD = [0.66, 0.62, 0.53], ROAD2 = [0.72, 0.68, 0.58], RY = GY + 0.7;
    function lampPost(x, z, c) { const s = sectorOf(x, z); det[s].add(tp.cyl6, x, GY, z, 2.4, 22, 2.4, 0, [0.3, 0.2, 0.14]); win[s].add(tp.boxAll, x, GY + 17, z, 5.5, 7, 5.5, 0, PAL.lamp[c]); lampPts.push(x, GY + 20, z); }
    const roadsBuf = new Buf(), crossings = [];
    const roadOK = (x, z) => { const r = Math.hypot(x, z); return r > rin(Math.atan2(z, x)) - 30 && !isle(x, z) && !inMount(x, z, 1) && !inField(x, z, 0) && Math.hypot(x - tower[0], z - tower[1]) > 250 && (!inLot(x, z, -4) || inLot(x, z, -4, "food")); };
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
      const s = sectorOf(x, z), B = bld[s], D = det[s], Wn = win[s], Sg = sgn[s], dist = districtOf(x, z);
      const pick = (a) => a[Math.floor(rr() * a.length)], tint = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
      const c = Math.cos(ry), sn = Math.sin(ry); // local x = (c, -sn), local z = (sn, c) in world (three's rotation.y)
      const L = (lx, lz) => [x + c * lx + sn * lz, z - sn * lx + c * lz];
      const old = dist === 1, clanH = dist === 2, outer = dist === 3, centre = dist === 0;
      const FH = old || clanH ? 15 : 16;
      if (old || clanH) fl = Math.min(fl, 2); else if (outer) fl = Math.min(fl, 2); else if (centre) fl = Math.max(2, fl + (rr() < 0.4 ? 1 : 0));
      const h = fl * FH + 4, col = tint(pick(old ? DPAL.timber : clanH ? DPAL.plaster : outer ? DPAL.earth : DPAL.stucco), 0.93 + rr() * 0.1);
      const roofC = pick(old || clanH ? DPAL.tile : outer ? DPAL.farmRoof : DPAL.roof);
      let top = GY + h, walk = GY + h + 2.5, flat = true;
      const band = (yy, r2) => B.add(tp.eave, x, yy, z, r2 * 2.06, 3.5, r2 * 2.06, 0, pick(DPAL.stripe));
      const tank = (px, pz, base) => { const tr = 5 + rr() * 4, tc = pick(DPAL.tank);
        D.add(tp.cyl6, px, base, pz, tr * 1.5, 4, tr * 1.5, 0, [0.36, 0.34, 0.33]);
        D.add(tp.tank, px, base + 4, pz, tr * 2, 8 + rr() * 6, tr * 2, 0, tc);
        D.add(tp.dome, px, base + 4 + 8 + 3, pz, tr * 2, tr * 0.8, tr * 2, 0, tint(tc, 0.9));
        if (rr() < 0.6) D.add(tp.cyl6, px + tr, base + 2, pz, 1.6, 1.6, tr * 2.5, rr() * TAU, [0.42, 0.4, 0.38], Math.PI / 2); // feed pipe
        return 18; };
      const ac = (px, pz, yy) => { D.add(tp.boxAll, px, yy, pz, 6, 4, 4.5, ry, [0.78, 0.78, 0.76]); D.add(tp.quad, px, yy + 0.6, pz + 0.1, 3, 2.6, 1, ry, [0.3, 0.3, 0.32]); };
      if (!old && !clanH && rr() < (centre ? 0.34 : outer ? 0.04 : 0.16)) { // ---- round stucco house ----
        const r = Math.min(w, d) * (0.5 + rr() * 0.14);
        B.add(tp.cyl, x, GY - 4, z, r * 2, h + 4, r * 2, 0, col);
        for (let f = 1; f <= fl; f++) if (f === fl || rr() < 0.35) band(GY + f * FH - 2, r);
        const rs = rr();
        if (rs < 0.55) { // flat roof with a lip: the rooftop is a running track
          B.add(tp.ring, x, GY + h, z, r * 2.08, 2.5, r * 2.08, 0, tint(col, 0.8)); B.add(tp.cyl, x, GY + h - 0.2, z, r * 2, 0.5, r * 2, 0, tint(col, 0.75));
          if (rr() < 0.75) top += tank(x + (rr() - 0.5) * r * 0.6, z + (rr() - 0.5) * r * 0.6, GY + h);
          if (rr() < 0.5) ac(x - r * 0.4, z + r * 0.2, GY + h);
        } else if (rs < 0.85) { // shallow cone roof
          B.add(tp.cone, x, GY + h, z, r * 2.3, r * 0.42, r * 2.3, 0, roofC); top += r * 0.42; walk = GY + h + r * 0.2; flat = false;
        } else { // dome
          B.add(tp.dome, x, GY + h, z, r * 2.05, r * 0.8, r * 2.05, 0, roofC); top += r * 0.4; walk = GY + h + r * 0.4; flat = false;
        }
        for (let f = 0; f < fl; f++) for (let q = 0; q < 6; q++) { const a = q / 6 * TAU + ry; Wn.add(tp.quad, x + Math.sin(a) * (r + 0.4), GY + f * FH + 6, z + Math.cos(a) * (r + 0.4), r * 0.42, 5, 1, a, rr() < 0.3 ? [0.1, 0.09, 0.08] : pick(PAL.win)); }
        if (rr() < 0.3) { const a = rr() * TAU; Sg.add(x + Math.sin(a) * (r + 1.2), GY + h - 26, z + Math.cos(a) * (r + 1.2), 8, 22, a, Math.floor(rr() * 8), pick(PAL.sign)); }
        if (centre && fl >= 3 && rr() < 0.5) { const a = rr() * TAU; B.add(tp.box, x + Math.sin(a) * (r + 5), GY + FH * 2, z + Math.cos(a) * (r + 5), r * 0.9, 1.5, 10, a + Math.PI / 2, tint(col, 0.85)); D.add(tp.boxAll, x + Math.sin(a) * (r + 9.5), GY + FH * 2 + 1.5, z + Math.cos(a) * (r + 9.5), r * 0.9, 4, 0.8, a + Math.PI / 2, [0.5, 0.48, 0.45]); }
      } else {
        B.add(tp.box, x, GY - 4, z, w, h + 4, d, ry, col);
        if (old || clanH) { // timber frame: a dark plinth and pale upper plaster
          B.add(tp.box, x, GY + 0.2, z, w * 1.01, 5, d * 1.01, ry, old ? [0.24, 0.18, 0.13] : [0.36, 0.3, 0.26]);
          if (fl > 1) B.add(tp.box, x, GY + FH, z, w * 1.02, 2, d * 1.02, ry, [0.3, 0.22, 0.15]);
        } else if (rr() < 0.45) B.add(tp.box, x, GY + h - 5, z, w * 1.01, 3, d * 1.01, ry, pick(DPAL.stripe)); // a painted band under the roof
        const style = rr();
        if (old || clanH) { // deep tiled roofs with wide eaves, sometimes a second tier
          const rh = Math.min(w, d) * (0.34 + rr() * 0.12), gab = rr() < 0.45;
          B.add(gab ? tp.gable : tp.hip, x, GY + h, z, w * 1.22, rh, d * 1.24, ry, roofC); top += rh; walk = GY + h + rh; flat = false;
          if (fl >= 2 && rr() < 0.35) { B.add(tp.box, x, GY + h + rh * 0.45, z, w * 0.46, FH * 0.7, d * 0.46, ry, col); B.add(tp.hip, x, GY + h + rh * 0.45 + FH * 0.7, z, w * 0.64, rh * 0.75, d * 0.64, ry, roofC); top += FH * 0.7 + rh * 0.3; walk = top; }
          if (rr() < 0.4) { const p = L(w * 0.3, d / 2 + 1.5); Wn.add(tp.sph, p[0], GY + 10, p[1], 4, 5.5, 4, 0, [1, 0.25, 0.12]); lampPts.push(p[0], GY + 11, p[1]); } // a red lantern by the door
          if (rr() < 0.12) { const p = L(-w * 0.25, 0); B.add(tp.box, p[0], GY + h, p[1], 5, rh + 7, 5, ry, [0.4, 0.36, 0.33]); smokeSrc.push([p[0], GY + h + rh + 7, p[1]]); }
        } else if (style < (centre ? 0.55 : outer ? 0.1 : 0.35)) { // flat roof with parapet: tanks, pipes, AC units, stair huts
          B.add(tp.box, x, GY + h, z, w * 1.02, 2.5, d * 1.02, ry, tint(col, 0.82));
          B.add(tp.box, x, GY + h, z, w * 0.94, 0.6, d * 0.94, ry, [0.5, 0.48, 0.45]);
          const nt = centre ? (rr() < 0.8 ? 1 + (rr() < 0.35 ? 1 : 0) : 0) : (rr() < 0.5 ? 1 : 0);
          for (let k = 0; k < nt; k++) { const p = L((rr() - 0.5) * w * 0.5, (rr() - 0.5) * d * 0.5); top = Math.max(top, GY + h + tank(p[0], p[1], GY + h)); }
          if (rr() < 0.6) { const p = L((rr() - 0.5) * w * 0.6, (rr() - 0.5) * d * 0.6); ac(p[0], p[1], GY + h); }
          if (rr() < 0.4) { const p = L(-w * 0.3, -d * 0.25); B.add(tp.box, p[0], GY + h, p[1], 12, 10, 10, ry, tint(col, 0.9)); B.add(tp.box, p[0], GY + h + 10, p[1], 13, 1.2, 11, ry, roofC); }
          if (rr() < 0.45) { const p = L(w / 2 + 1, (rr() - 0.5) * d * 0.6); D.add(tp.cyl6, p[0], GY, p[1], 1.6, h + 2, 1.6, 0, [0.45, 0.43, 0.4]); } // a drain pipe down the wall
          if (rr() < 0.3) { const p = L(0, (rr() - 0.5) * d * 0.7); D.add(tp.cyl6, p[0], GY + h + 2.5, p[1], 1.4, w * 0.8, 1.4, ry + Math.PI / 2, [0.5, 0.48, 0.44], Math.PI / 2); } // pipe across the roof
        } else if (style < (centre ? 0.8 : 0.5)) { // gently curved barrel roof
          const rh = Math.min(w, d) * (0.12 + rr() * 0.1);
          B.add(tp.barrel, x, GY + h, z, w * 1.06, rh * 2, d * 1.08, ry, roofC); top += rh; walk = GY + h + rh; flat = false;
          if (rr() < 0.3) { const p = L(w * 0.3, 0); top = Math.max(top, GY + h + tank(p[0], p[1], GY + h + rh * 0.7)); }
        } else if (style < 0.8 || outer) { // gable
          const rh = Math.min(w, d) * (0.3 + rr() * 0.16);
          B.add(tp.gable, x, GY + h, z, w * 1.08, rh, d * 1.12, ry, roofC); top += rh; walk = GY + h + rh; flat = false;
          if (rr() < 0.14) { const p = L(w * 0.25, d * 0.12); B.add(tp.box, p[0], GY + h, p[1], 5, rh + 6, 5, ry, [0.5, 0.45, 0.42]); smokeSrc.push([p[0], GY + h + rh + 6, p[1]]); }
        } else { // shallow hip
          const rh = Math.min(w, d) * 0.24;
          B.add(tp.hip, x, GY + h, z, w * 1.12, rh, d * 1.12, ry, roofC); top += rh; walk = GY + h + rh; flat = false;
        }
        // windows: one band per floor on the front, sometimes the sides
        for (let f = 0; f < fl; f++) {
          const wc2 = pick(PAL.win), on = rr() < 0.72, wcol = on ? wc2 : [wc2[0] * 0.12, wc2[1] * 0.12, wc2[2] * 0.14];
          const p = L(0, d / 2 + 0.4); Wn.add(tp.quad, p[0], GY + f * FH + 5, p[1], w * (old ? 0.5 : 0.72), 5.5, 1, ry, wcol);
          if (rr() < 0.45) { const q = L(w / 2 + 0.4, 0); Wn.add(tp.quad, q[0], GY + f * FH + 5, q[1], d * 0.6, 5.5, 1, ry + Math.PI / 2, wcol); }
        }
        // balconies on upper floors (stucco districts)
        if (!old && !clanH && fl >= 2 && rr() < (centre ? 0.5 : 0.25)) { const f = 1 + Math.floor(rr() * (fl - 1)), p = L((rr() - 0.5) * w * 0.3, d / 2 + 4), bw = w * (0.3 + rr() * 0.3);
          B.add(tp.boxAll, p[0], GY + f * FH, p[1], bw, 1.5, 8, ry, tint(col, 0.8)); const q = L(0, 4); D.add(tp.boxAll, p[0] + q[0] - x, GY + f * FH + 1.5, p[1] + q[1] - z, bw, 4, 0.7, ry, [0.4, 0.38, 0.36]);
          if (rr() < 0.4) D.add(tp.quad, p[0], GY + f * FH + 2, p[1], bw * 0.5, 4.5, 1, ry, pick(PAL.awn)); } // laundry
        if (!old && !clanH && rr() < (centre ? 0.45 : 0.12)) { const p = L(w / 2 + 2.5, (rr() - 0.5) * d * 0.5); ac(p[0], p[1], GY + FH * (1 + Math.floor(rr() * fl)) - 8); } // AC on the wall
        // shops: vertical sign boards with invented characters, striped awnings, paper lanterns
        const shop = rr() < (centre ? 0.42 : old ? 0.22 : outer ? 0.03 : 0.14);
        if (shop) {
          const sc = pick(PAL.sign), aw = pick(PAL.awn);
          const p = L(w * (rr() < 0.5 ? 0.38 : -0.38), d / 2 + 1.4); Sg.add(p[0], GY + Math.max(8, h - 30), p[1], 8, Math.min(26, h - 6), ry, Math.floor(rr() * 8), sc);
          if (rr() < 0.5) { const q = L(0, d / 2 + 0.8); Sg.add(q[0], GY + 15, q[1], w * 0.5, 6.5, ry, 8 + Math.floor(rr() * 4), pick(PAL.sign)); } // a wide board over the door
          const a = L(0, d / 2 + 6); D.add(tp.boxAll, a[0], GY + 11, a[1], w * 0.8, 1.2, 12, ry, aw, -0.35);
          for (const k of [-0.3, 0.3]) if (rr() < 0.7) { const q = L(w * k, d / 2 + 9); Wn.add(tp.sph, q[0], GY + 8, q[1], 3.6, 5, 3.6, 0, rr() < 0.7 ? [1, 0.28, 0.14] : [1, 0.85, 0.5]); lampPts.push(q[0], GY + 9, q[1]); }
        }
      }
      stamp(x, z, Math.max(w, d) * 0.6, top);
      roofs.push(x, walk, z, flat ? 1 : 0);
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

    /* -- the administration tower: a great round red hall with white window bands, annexes, a roof terrace and a
       big round sign bearing an invented character, at the head of the avenue facing the gate -- */
    { const [x, z] = tower, s = sectorOf(x, z), B = bld[s], Wn = win[s], D = det[s], Sg = sgn[s];
      const red = [0.8, 0.27, 0.17], white = [0.93, 0.9, 0.84], ry = Math.atan2(gateDir[0], gateDir[1]);
      // annexes behind: two smaller round blocks, cream with red bands, and a link block
      for (const k of [-1, 1]) { const a = A_G + Math.PI + k * 0.9, ax = x + Math.cos(a) * 150, az = z + Math.sin(a) * 150;
        B.add(tp.cyl, ax, GY - 4, az, 120, 86, 120, 0, [0.92, 0.86, 0.72]); B.add(tp.eave, ax, GY + 40, az, 124, 4, 124, 0, red); B.add(tp.eave, ax, GY + 78, az, 124, 4, 124, 0, red);
        B.add(tp.ring, ax, GY + 82, az, 124, 3, 124, 0, [0.7, 0.62, 0.52]); B.add(tp.cyl, ax, GY + 81.5, az, 120, 0.5, 120, 0, [0.6, 0.56, 0.5]);
        D.add(tp.tank, ax, GY + 82, az, 24, 16, 24, 0, [0.85, 0.85, 0.82]); D.add(tp.dome, ax, GY + 98, az, 24, 9, 24, 0, [0.8, 0.8, 0.76]);
        for (let q = 0; q < 12; q++) { const b = (q / 12) * TAU; for (let f = 0; f < 4; f++) Wn.add(tp.quad, ax + Math.sin(b) * 60.5, GY + 8 + f * 18, az + Math.cos(b) * 60.5, 20, 7, 1, b, PAL.win[(q + f) % 3]); }
        roofs.push(ax, GY + 84.5, az, 1); stamp(ax, az, 66, GY + 115); }
      // the main drum
      const R0 = 125, H0 = 128;
      B.add(tp.cyl, x, GY - 6, z, R0 * 2, H0 + 6, R0 * 2, 0, red);
      for (let f = 0; f < 5; f++) {
        B.add(tp.eave, x, GY + 14 + f * 23, z, R0 * 2.03, 9, R0 * 2.03, 0, white); // white window band
        for (let q = 0; q < 28; q++) { const b = (q / 28) * TAU; Wn.add(tp.quad, x + Math.sin(b) * (R0 + 1.6), GY + 15.5 + f * 23, z + Math.cos(b) * (R0 + 1.6), 21, 6, 1, b, PAL.win[(q * 7 + f) % 3]); }
      }
      B.add(tp.eave, x, GY + 60, z, R0 * 2.28, 5, R0 * 2.28, 0, [0.6, 0.2, 0.14]); // a balcony ring
      D.add(tp.ring, x, GY + 65, z, R0 * 2.28, 5, R0 * 2.28, 0, [0.5, 0.46, 0.42]);
      // the roof: a shallow red cone with a flat terrace, rail and tanks
      B.add(tp.eave, x, GY + H0, z, R0 * 2.32, 10, R0 * 2.32, 0, [0.68, 0.18, 0.12]);
      B.add(tp.cone, x, GY + H0 + 10, z, R0 * 2.3, 30, R0 * 2.3, 0, [0.74, 0.2, 0.13]);
      B.add(tp.cyl, x, GY + H0 + 10, z, 110, 18, 110, 0, white);
      D.add(tp.ring, x, GY + H0 + 28, z, 112, 4, 112, 0, [0.4, 0.36, 0.32]);
      D.add(tp.tank, x - 22, GY + H0 + 28, z + 18, 18, 14, 18, 0, [0.85, 0.85, 0.82]); D.add(tp.dome, x - 22, GY + H0 + 42, z + 18, 18, 7, 18, 0, [0.8, 0.8, 0.76]);
      roofs.push(x, GY + H0 + 28, z, 1);
      // the big round roof sign facing the avenue: white disc, red rim, a red invented character
      const fx = x + gateDir[0] * (R0 - 6), fz = z + gateDir[1] * (R0 - 6), sy = GY + H0 + 22;
      B.add(tp.cyl, fx, sy + 46, fz, 104, 6, 104, ry, [0.72, 0.16, 0.1], Math.PI / 2);
      B.add(tp.cyl, fx + gateDir[0] * 3.2, sy + 46, fz + gateDir[1] * 3.2, 92, 1, 92, ry, white, Math.PI / 2);
      Sg.add(fx + gateDir[0] * 4.2, sy + 46 - 40, fz + gateDir[1] * 4.2, 80, 80, ry, 9, [0.85, 0.15, 0.1]);
      // the entrance: a porch with a hip roof and lanterns
      { const ex = x + gateDir[0] * (R0 + 18), ez = z + gateDir[1] * (R0 + 18);
        B.add(tp.box, ex, GY, ez, 70, 30, 30, ry, white); B.add(tp.hip, ex, GY + 30, ez, 86, 14, 40, ry, [0.7, 0.2, 0.14]);
        for (const k of [-1, 1]) { const lx = ex - gateDir[1] * k * 26 + gateDir[0] * 18, lz = ez + gateDir[0] * k * 26 + gateDir[1] * 18; Wn.add(tp.sph, lx, GY + 18, lz, 6, 8, 6, 0, [1, 0.3, 0.14]); lampPts.push(lx, GY + 20, lz); } }
      B.add(tp.cyl, x, GY + H0 + 28, z, 5, 70, 5, 0, [0.3, 0.3, 0.3]);
      flagPts.push([x, GY + H0 + 96, z, 0.85, 0.15, 0.12, 1.6]);
      // a ring of lanterns round the plaza
      for (let q = 0; q < 24; q++) { const a = (q / 24) * TAU, px = x + Math.cos(a) * 262, pz = z + Math.sin(a) * 262; D.add(tp.cyl6, px, GY, pz, 2.6, 26, 2.6, 0, [0.3, 0.2, 0.14]); Wn.add(tp.boxAll, px, GY + 20, pz, 7, 9, 7, 0, PAL.lamp[0]); lampPts.push(px, GY + 24, pz); }
      stamp(x, z, 135, GY + H0 + 75);
    }

    /* -- landmark lots -- */
    const gardenTrees = [], pondBuf = [], pick3 = (a, r) => a[Math.floor(r() * a.length)];
    for (const Lt of lots) {
      const s = sectorOf(Lt.x, Lt.z), B = bld[s], D = det[s], Wn = win[s], Sg = sgn[s], c = Math.cos(Lt.ry), sn = Math.sin(Lt.ry);
      const L = (u, v) => [Lt.x + c * u + sn * v, Lt.z - sn * u + c * v], ry = Lt.ry; // u across (w), v along local z (d)
      const box = (u, v, w, d, h, col, y0, t) => { const p = L(u, v); B.add(t || tp.box, p[0], (y0 || GY) - (y0 ? 0 : 4), p[1], w, h + (y0 ? 0 : 4), d, ry, col); };
      const winBand = (u, v, len, y, face, col) => { const p = L(u, v); Wn.add(tp.quad, p[0], y, p[1], len, 6, 1, ry + face, col || PAL.win[Math.floor(R() * 3)]); };
      if (Lt.kind === "academy") { // a U-shaped three-storey school round a yard, a big swing tree in front
        const cream = [0.94, 0.88, 0.72], roof = [0.82, 0.32, 0.16], v0 = -60;
        const M = L(0, v0); box(0, v0, 300, 64, 52, cream); B.add(tp.barrel, M[0], GY + 52, M[1], 306, 22, 70, ry, roof); roofs.push(M[0], GY + 63, M[1], 0);
        for (const k of [-1, 1]) { box(k * 125, 40, 56, 150, 44, cream); const p = L(k * 125, 40); B.add(tp.barrel, p[0], GY + 44, p[1], 62, 18, 156, ry, roof); roofs.push(p[0], GY + 53, p[1], 0); }
        for (let f = 0; f < 3; f++) { winBand(0, v0 + 32.5, 270, GY + 8 + f * 16, 0); winBand(0, v0 - 32.5, 270, GY + 8 + f * 16, Math.PI); }
        box(0, v0 + 34, 40, 10, 26, [0.7, 0.24, 0.16]); // entrance
        { const p = L(0, v0 + 33); Sg.add(p[0], GY + 30, p[1], 64, 18, ry, 8, [0.95, 0.92, 0.85]); }
        { const p = L(-60, 90); gardenTrees.push([p[0], p[1], 1, 2.4]); const q = L(-30, 96); D.add(tp.boxAll, q[0], GY + 16, q[1], 18, 1.5, 1.5, ry, [0.4, 0.3, 0.2]); D.add(tp.boxAll, q[0], GY + 6, q[1], 8, 1, 4, ry, [0.5, 0.36, 0.22]); }
        stamp(Lt.x, Lt.z, 150, GY + 75); Lt.yard = L(0, 60);
      } else if (Lt.kind === "hospital") { // a big pale hospital: a six-storey slab between two wings, flat roofs with tanks
        const pale = [0.95, 0.95, 0.92], trim = [0.3, 0.6, 0.55];
        box(0, 0, 180, 80, 100, pale); box(0, 0, 184, 84, 4, trim, GY + 100);
        for (const k of [-1, 1]) { box(k * 135, 20, 90, 120, 66, pale); box(k * 135, 20, 94, 124, 3, trim, GY + 66); }
        for (let f = 0; f < 6; f++) { winBand(0, 40.6, 160, GY + 8 + f * 16, 0, [0.7, 0.85, 0.95]); winBand(0, -40.6, 160, GY + 8 + f * 16, Math.PI, [0.7, 0.85, 0.95]); }
        for (const k of [-1, 1]) for (let f = 0; f < 4; f++) winBand(k * 135, 80.6, 76, GY + 8 + f * 16, 0, [0.7, 0.85, 0.95]);
        for (const [u, v] of [[-50, 0], [40, -10]]) { const p = L(u, v); D.add(tp.tank, p[0], GY + 104, p[1], 22, 16, 22, 0, [0.86, 0.86, 0.82]); D.add(tp.dome, p[0], GY + 120, p[1], 22, 8, 22, 0, [0.8, 0.8, 0.78]); }
        { const p = L(0, 41.5); Sg.add(p[0], GY + 76, p[1], 30, 30, ry, 8, [0.2, 0.62, 0.45]); }
        for (const [u, v, y] of [[0, 0, 104], [-135, 20, 69], [135, 20, 69]]) { const p = L(u, v); roofs.push(p[0], GY + y, p[1], 1); }
        stamp(Lt.x, Lt.z, 140, GY + 125);
      } else if (Lt.kind === "clan") { // a walled clan compound: hall, houses, a courtyard and a pond; crest on the gate
        const rr = rng(Lt.seed), wallH = 16, hw = Lt.w / 2, hd = Lt.d / 2, plaster = [0.92, 0.9, 0.84], tile = DPAL.tile[Lt.seed % DPAL.tile.length];
        roadsBuf.strip(...L(0, -hd + 10), ...L(0, hd - 10), Lt.w - 20, RY - 0.05, RY - 0.05, [0.78, 0.74, 0.64]); // gravel courtyard
        for (const [u, v, w2, d2] of [[0, -hd, Lt.w, 6], [0, hd, Lt.w, 6], [-hw, 0, 6, Lt.d], [hw, 0, 6, Lt.d]]) {
          if (v === -hd) { for (const k of [-1, 1]) { box(k * (hw + 20) / 2, v, (hw - 20), 6, wallH, plaster); const p = L(k * (hw + 20) / 2, v); B.add(tp.box, p[0], GY + wallH, p[1], hw - 17, 3, 9, ry, tile); } continue; } // gate gap facing the town centre
          box(u, v, w2, d2, wallH, plaster); const p = L(u, v); B.add(tp.box, p[0], GY + wallH, p[1], w2 + 3, 3, d2 + 3, ry, tile);
        }
        { const p = L(0, -hd - 1); B.add(tp.hip, p[0], GY + 28, p[1], 60, 12, 18, ry, tile); for (const k of [-1, 1]) { const q = L(k * 20, -hd - 1); B.add(tp.box, q[0], GY, q[1], 4, 28, 4, ry, [0.3, 0.22, 0.15]); Wn.add(tp.sph, q[0] + 0, GY + 18, q[1], 5, 7, 5, 0, [1, 0.3, 0.14]); lampPts.push(q[0], GY + 19, q[1]); }
          const e = L(0, -hd - 4); Sg.add(e[0], GY + 30, e[1], 22, 22, ry + Math.PI, 8, Lt.clan); }
        // the main hall at the back, two tiers
        box(0, hd * 0.45, Lt.w * 0.5, Lt.d * 0.3, 30, plaster); { const p = L(0, hd * 0.45); B.add(tp.box, p[0], GY - 4, p[1], Lt.w * 0.5 + 1, 9, Lt.d * 0.3 + 1, ry, [0.3, 0.22, 0.15]); B.add(tp.hip, p[0], GY + 30, p[1], Lt.w * 0.62, 22, Lt.d * 0.42, ry, tile); B.add(tp.box, p[0], GY + 40, p[1], Lt.w * 0.24, 14, Lt.d * 0.14, ry, plaster); B.add(tp.hip, p[0], GY + 54, p[1], Lt.w * 0.34, 14, Lt.d * 0.24, ry, tile); roofs.push(p[0], GY + 68, p[1], 0); }
        for (const k of [-1, 1]) for (let j = 0; j < 2; j++) { const v = -hd * 0.25 + j * hd * 0.5 - hd * 0.1, w2 = 50 + rr() * 16, d2 = 40 + rr() * 14; box(k * (hw - 40), v, w2, d2, 26, plaster); const p = L(k * (hw - 40), v); B.add(tp.gable, p[0], GY + 26, p[1], w2 * 1.2, 14, d2 * 1.2, ry, tile); roofs.push(p[0], GY + 40, p[1], 0); stamp(p[0], p[1], 30, GY + 42); }
        // a pond and garden trees
        { const p = L(-hw * 0.25, -hd * 0.3); pondBuf.push([p[0], p[1], 22 + rr() * 10]); for (let k = 0; k < 4; k++) { const q = L((rr() - 0.5) * Lt.w * 0.6, -hd * 0.55 + rr() * hd * 0.5); gardenTrees.push([q[0], q[1], rr() < 0.5 ? 0 : 1, 1.1]); } }
        { const p = L(hw - 10, -hd + 10); flagPts.push([p[0], GY + 50, p[1], Lt.clan[0], Lt.clan[1], Lt.clan[2], 0.8]); D.add(tp.cyl6, p[0], GY, p[1], 1.6, 52, 1.6, 0, [0.3, 0.3, 0.3]); }
        stamp(Lt.x, Lt.z, Math.max(hw, hd) * 0.6, GY + 50);
        Lt.court = L(0, -hd * 0.25);
      } else if (Lt.kind === "food") { // the food street: noodle stalls with short cloth curtains, red lanterns on strings, steam
        const n = 20, half = Lt.d / 2 - 20;
        roadsBuf.strip(...L(0, -half - 20), ...L(0, half + 20), 26, RY + 0.1, RY + 0.1, [0.62, 0.55, 0.45]);
        for (let i = 0; i < n; i++) { const v = -half + (i + 0.5) * (2 * half / n);
          for (const k of [-1, 1]) { const u = k * 36, col = pick3(DPAL.timber, R), nr = R() < 0.5 ? [0.16, 0.2, 0.42] : [0.85, 0.2, 0.15];
            box(u, v, 40, 26, 16, col); const p = L(u, v); B.add(tp.gable, p[0], GY + 16, p[1], 30, 8, 44, ry + Math.PI / 2, R() < 0.5 ? [0.7, 0.22, 0.15] : DPAL.tile[0]);
            const f = L(u - k * 21, v); D.add(tp.boxAll, f[0], GY + 12, f[1], 1, 4, 24, ry, nr); // the curtain over the counter
            D.add(tp.boxAll, f[0] - 0, GY, f[1], 3, 6, 22, ry, [0.5, 0.36, 0.22]);
            { const q = L(u - k * 21.5, v + 8); Sg.add(q[0], GY + 17, q[1], 6, 12, ry - k * Math.PI / 2, Math.floor(R() * 8), pick3(PAL.sign, R)); }
            if (R() < 0.5) smokeSrc.push([p[0], GY + 26, p[1]]);
            roofs.push(p[0], GY + 24, p[1], 0); stamp(p[0], p[1], 24, GY + 26); }
          for (let q = 0; q < 3; q++) { const lp = L(-10 + q * 10, v); Wn.add(tp.sph, lp[0], GY + 23 - (q === 1 ? 3 : 0), lp[1], 3.4, 4.6, 3.4, 0, [1, 0.25, 0.12]); lampPts.push(lp[0], GY + 23, lp[1]); }
        }
        Lt.ends = [L(0, -half - 20), L(0, half + 20)];
      }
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
      sgn[s].add(fx + gateDir[0] * 2.4, GY + 164, fz + gateDir[1] * 2.4, 32, 32, ry, 8, [0.78, 0.14, 0.1]); // the village's own emblem
      for (const k of [-1, 1]) sgn[s].add(fx + gateDir[0] * 2.4 - gateDir[1] * k * 40, GY + 164, fz + gateDir[1] * 2.4 + gateDir[0] * k * 40, 32, 32, ry, k < 0 ? 10 : 11, [0.2, 0.2, 0.22]);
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
      bridged.push([x, z, ang, w]);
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

    /* -- paths for the villagers: a street graph and a rooftop graph (so nobody walks through a house or a wall),
       climbing trees and target posts at the training grounds, and the open places where crowds gather and fights
       break out -- */
    const LIFE = { GY, RY };
    {
      const span = RIVER_W + 60;
      const bridgeY = (x, z) => { for (const [bx, bz, ang, w] of bridged) { const ca = Math.cos(ang), sa = Math.sin(ang), dx = x - bx, dz = z - bz, u = dx * ca + dz * sa, v = -dx * sa + dz * ca; if (Math.abs(u) < span / 2 + 4 && Math.abs(v) < w / 2 + 8) return GY + 3.5 + 12 * Math.sin(Math.PI * Math.min(1, Math.max(0, u / span + 0.5))); } return RY + 0.2; };
      const walkOK = (x, z) => roadOK(x, z) && Math.hypot(x, z) < RW + 450 && (riverDist(x, z) > RIVER_W / 2 + 14 || bridgeY(x, z) > RY + 1);
      const SN = [], SA = [], SH = new Map(), sk = (x, z) => (Math.floor(x / 100) + 2048) * 8192 + Math.floor(z / 100) + 2048;
      const node = (x, z) => { if (!walkOK(x, z)) return -1; const id = SA.length; SN.push(x, bridgeY(x, z), z); SA.push([]); const k = sk(x, z); let l = SH.get(k); if (!l) SH.set(k, (l = [])); l.push(id); return id; };
      const link = (a, b) => { if (!(a >= 0) || !(b >= 0) || a === b || !SA[a] || !SA[b] || SA[a].indexOf(b) >= 0) return; const mx = (SN[a * 3] + SN[b * 3]) / 2, mz = (SN[a * 3 + 2] + SN[b * 3 + 2]) / 2; if (!walkOK(mx, mz)) return; SA[a].push(b); SA[b].push(a); };
      const nearest = (x, z, maxD, skip) => { let best = -1, bd = maxD; const cx = Math.floor(x / 100), cz = Math.floor(z / 100);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const l = SH.get((cx + i + 2048) * 8192 + cz + j + 2048); if (!l) continue; for (const id of l) { if (skip && skip(id)) continue; const d = Math.hypot(SN[id * 3] - x, SN[id * 3 + 2] - z); if (d < bd) { bd = d; best = id; } } } return best; };
      const ringNodes = [];
      for (let k = 0; k < RINGS.length; k++) { const n = Math.ceil((TAU * RINGS[k]) / 45), ids = [];
        for (let i = 0; i < n; i++) { const a = (i / n) * TAU, r = k === RINGS.length - 1 ? RINGS[k] : ringR(k, a); ids.push(node(Math.cos(a) * r, Math.sin(a) * r)); }
        for (let i = 0; i < n; i++) link(ids[i], ids[(i + 1) % n]); ringNodes.push(ids); }
      const ringAt = (k, a) => { const ids = ringNodes[k], n = ids.length; return ids[Math.round(((((a % TAU) + TAU) % TAU) / TAU) * n) % n]; };
      for (let k = 0; k < RINGS.length - 1; k++) for (const a of bandRad[k]) {
        const r1 = ringR(k, a), r2 = k + 1 === RINGS.length - 1 ? RINGS[k + 1] : ringR(k + 1, a), m = Math.max(1, Math.round((r2 - r1) / 45)); let prev = ringAt(k, a);
        for (let j = 1; j < m; j++) { const r = r1 + ((r2 - r1) * j) / m, id = node(Math.cos(a) * r, Math.sin(a) * r); link(prev, id); prev = id; }
        link(prev, ringAt(k + 1, a)); }
      const extraStart = SA.length;
      const chain = (pts) => { let prev = -1; const ids = []; for (const [x, z] of pts) { const id = node(x, z); link(prev, id); prev = id; ids.push(id); } return ids; };
      // the avenue's two pavements, the tower plaza ring, the food street
      for (const side of [-1, 1]) { const pts = []; for (let al = RIN - 40; al < RW + 400; al += 45) { if (Math.abs(al - towerR) < 310) continue; pts.push([gateDir[0] * al - gateDir[1] * side * 32, gateDir[1] * al + gateDir[0] * side * 32]); } chain(pts); }
      { const pts = []; for (let i = 0; i <= 42; i++) { const a = (i / 42) * TAU; pts.push([tower[0] + Math.cos(a) * 300, tower[1] + Math.sin(a) * 300]); } chain(pts); }
      for (const Lt of lots) if (Lt.kind === "food") { const [a, b] = Lt.ends, pts = []; for (let i = 0; i <= 16; i++) pts.push([a[0] + ((b[0] - a[0]) * i) / 16, a[1] + ((b[1] - a[1]) * i) / 16]); chain(pts); }
      // stitch the extras and any dead ends into the network
      for (let id = 0; id < SA.length; id++) if (id >= extraStart || SA[id].length < 2) { const x = SN[id * 3], z = SN[id * 3 + 2], o = nearest(x, z, 75, (j) => j === id || SA[id].indexOf(j) >= 0 || (id >= extraStart) === (j >= extraStart) && Math.abs(j - id) < 3); if (o >= 0) link(id, o); }
      LIFE.SN = new Float32Array(SN); LIFE.SA = SA; LIFE.nearestStreet = nearest;
      // roofs: neighbours a leap away whose arc clears every roof in between
      const RN = roofs.length / 4, RH = new Map(), HC = 180, hk = (cx, cz) => (cx + 2048) * 8192 + cz + 2048;
      for (let i = 0; i < RN; i++) { const k = hk(Math.floor(roofs[i * 4] / HC), Math.floor(roofs[i * 4 + 2] / HC)); let l = RH.get(k); if (!l) RH.set(k, (l = [])); l.push(i); }
      const topAt = (x, z) => { const gx = Math.floor((x + CH) / CG), gz = Math.floor((z + CH) / CG); return gx < 0 || gz < 0 || gx >= CN || gz >= CN ? -1e9 : CGH[gz * CN + gx]; };
      const arcH = (d, ay, by) => 10 + d * 0.2 + Math.abs(ay - by) * 0.35;
      const clearArc = (ax, ay, az, bx, by, bz) => { const d = Math.hypot(bx - ax, bz - az), h = arcH(d, ay, by);
        for (let t = 0.25; t < 0.8; t += 0.125) { const y = ay + (by - ay) * t + h * 4 * t * (1 - t); if (y < topAt(ax + (bx - ax) * t, az + (bz - az) * t) + 3) return false; } return true; };
      const roofNear = (x, z, r0, r1, out, max) => { out.length = 0; const c0x = Math.floor((x - r1) / HC), c1x = Math.floor((x + r1) / HC), c0z = Math.floor((z - r1) / HC), c1z = Math.floor((z + r1) / HC);
        for (let cx = c0x; cx <= c1x; cx++) for (let cz = c0z; cz <= c1z; cz++) { const l = RH.get(hk(cx, cz)); if (!l) continue; for (const j of l) { const d = Math.hypot(roofs[j * 4] - x, roofs[j * 4 + 2] - z); if (d >= r0 && d <= r1) { out.push(j); if (out.length >= (max || 64)) return out; } } } return out; };
      const RA = new Array(RN), tmp = [];
      for (let i = 0; i < RN; i++) {
        const x = roofs[i * 4], y = roofs[i * 4 + 1], z = roofs[i * 4 + 2];
        roofNear(x, z, 20, 175, tmp, 40);
        tmp.sort((a, b) => Math.hypot(roofs[a * 4] - x, roofs[a * 4 + 2] - z) - Math.hypot(roofs[b * 4] - x, roofs[b * 4 + 2] - z));
        const nb = []; for (const j of tmp) { if (nb.length >= 7) break; if (clearArc(x, y, z, roofs[j * 4], roofs[j * 4 + 1], roofs[j * 4 + 2])) nb.push(j); }
        RA[i] = nb;
      }
      LIFE.roofs = new Float32Array(roofs); LIFE.RA = RA; LIFE.roofNear = roofNear; LIFE.clearArc = clearArc; LIFE.arcH = arcH; LIFE.topAt = topAt;
      LIFE.district = districtOf;
      // training grounds: target posts and three tall climbing trees each
      LIFE.fields = fields.map((f) => { const tx = -Math.sin(f.a), tz = Math.cos(f.a), nx = Math.cos(f.a), nz = Math.sin(f.a), s = sectorOf(f.x, f.z);
        const posts = [-70, 0, 70].map((u) => [f.x + tx * u - nx * 60, GY + 18, f.z + tz * u - nz * 60]);
        const trees = [-130, -70, -10].map((u) => { const x = f.x + tx * u + nx * (f.d / 2 - 30), z = f.z + tz * u + nz * (f.d / 2 - 30);
          bld[s].add(tp.cyl, x, GY - 2, z, 9, 96, 9, 0, [0.42, 0.3, 0.2]); bld[s].add(tp.blob, x, GY + 98, z, 64, 46, 64, 0, [0.22, 0.42, 0.2]); bld[s].add(tp.blob, x + 12, GY + 84, z - 8, 44, 30, 44, 1, [0.26, 0.46, 0.22]); stamp(x, z, 30, GY + 120);
          return [x, z, GY + 84]; });
        return { x: f.x, z: f.z, tx, tz, nx, nz, w: f.w, d: f.d, posts, trees }; });
      LIFE.tower = tower; LIFE.gateDir = gateDir; LIFE.towerR = towerR; LIFE.RW = RW;
      LIFE.lots = lots;
      // open squares: patches with nothing built for ~100 m round
      const parks = [], PR = rng(31);
      for (let n = 0; n < 3000 && parks.length < 14; n++) { const a = PR() * TAU, r = RIN + 300 + PR() * (RW - RIN - 600), x = Math.cos(a) * r, z = Math.sin(a) * r;
        let ok = !blocked(x, z, 60) && riverDist(x, z) > 200 && parks.every((p) => Math.hypot(p[0] - x, p[1] - z) > 900);
        for (let i = -3; ok && i <= 3; i++) for (let j = -3; ok && j <= 3; j++) if (topAt(x + i * 30, z + j * 30) > -1e8) ok = false;
        if (ok) parks.push([x, z]); }
      LIFE.parks = parks;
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
    const signMat = new THREE.MeshLambertMaterial({ vertexColors: true, map: signAtlas(), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const waterMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70, specular: new THREE.Color(0.35, 0.4, 0.45), polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    G.add(land);
    const rm = roadsBuf.mesh(roadMat, "leafRoads"); if (rm) G.add(rm);
    for (const [px, pz, pr] of pondBuf) for (let k = 0; k < 16; k++) { const a1 = (k / 16) * TAU, a2 = ((k + 1) / 16) * TAU; riverBuf.p.push(px, RY + 0.4, pz, px + Math.cos(a2) * pr, RY + 0.4, pz + Math.sin(a2) * pr, px + Math.cos(a1) * pr, RY + 0.4, pz + Math.sin(a1) * pr); for (let j = 0; j < 3; j++) { riverBuf.n.push(0, 1, 0); riverBuf.c.push(0.22, 0.42, 0.5); } }
    const wm = riverBuf.mesh(waterMat, "leafRiver"); if (wm) G.add(wm);
    T.sectors = [];
    for (let i = 0; i < SECT; i++) {
      const a = ((i + 0.5) / SECT) * TAU, cx = Math.cos(a) * 5200, cz = Math.sin(a) * 5200;
      const b = bld[i].mesh(mat, "leafHouses" + i), d = det[i].mesh(mat, "leafDetail" + i), w = win[i].mesh(winMat, "leafWindows" + i);
      const sg = sgn[i].mesh(signMat); if (sg) sg.name = "leafSigns" + i;
      [b, d, w, sg].forEach((m) => m && G.add(m));
      T.sectors.push({ x: sx + cx, z: sz + cz, b, d, w, sg });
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
    for (const [x, z, kind, big] of gardenTrees) plant(x, z, kind, GY - 1, big);
    for (let n = 0; n < 40000 && trees[0].length + trees[1].length < 5600; n++) { // forest outside the wall, thickest over the hills
      const a = TR() * TAU, hill = Math.abs(angDiff(a, A_M)) < 1.0, r = RW + 90 + TR() * (SHORE - RW + (hill ? 1500 : 200)), x = Math.cos(a) * r, z = Math.sin(a) * r;
      if ((!hill || mountH(x, z) < GY + 8) && vnoise(x * 0.0016, z * 0.0016) < 0.5 || farm(x, z)) continue;
      const along = x * gateDir[0] + z * gateDir[1], across = Math.abs(-x * gateDir[1] + z * gateDir[0]); if (along > 0 && across < 90) continue;
      const y = landH(x, z); if (y < GY - 2 || y > GY + 700 || isle(x, z) || riverDist(x, z) < RIVER_W) continue;
      if (y > GY + 5 && Math.abs(mountH(x * 1.004, z * 1.004) - y) > 22 && vnoise(x * 0.01, z * 0.01) < 0.6) continue; // bare rock on the steepest knolls
      plant(x, z, TR() < 0.7 ? 0 : 1, y - 2, 1.5);
    }
    for (let n = 0; n < 20000 && trees[0].length + trees[1].length < 7200; n++) { // gardens and parks in town, blossom on the avenue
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

    try { T.life = buildLife(G, LIFE); } catch (e) { console.warn("Leaf Village villagers unavailable", e && e.message ? e.message : e); }
    G.updateMatrixWorld(true);
    T.group = G; T.winMat = winMat; T.CGH = CGH; T.CG = CG; T.CH = CH; T.CN = CN; T.built = true;
    T.stats = { houses: nHouse, trees: trees[0].length + trees[1].length, lamps: lampPts.length / 3, bridges: bridged.length, smoke: T.smokeSrc.length, ms: Math.round(performance.now() - t0) };
    return G;
  }

  /* ======================= THE VILLAGERS: ninja crowds, training, and running battles =======================
   * About 750 low-poly figures (life size x6, to match the town's scale) driven by cheap, graph-based behaviours:
   * rooftop runners leaping roof to roof (squads follow a leader), rooftop patrols, street walkers, groups chatting in
   * the squares, training at the three grounds (sparring, throwing at posts, running up trees), and 4-7 battles at a
   * time that move between rooftops, training grounds and open squares, with big elemental arts.
   * Motion is a chain of legs (walk, leap, dash, climb, wait), each an exact function of time: decisions run at ~7 Hz,
   * staggered, and the frame only evaluates positions. LOD by distance from the camera: under 600 m each figure is
   * six instanced parts with a posed rig; to 3 km one instanced silhouette (a little enlarged); to 8 km a dot; beyond
   * that nothing is updated at all. Effects are pooled (additive glow and smoke particles, camera-facing ribbons for
   * lightning, water and wind, shockwave rings, rising earth walls and spikes, logs, shuriken) with hard caps, and use
   * no scene lights, so nothing compiles mid-flight: every material is in the town group when it is warmed up. */
  const FIG = 6; // figure scale: the town is built at about six times life size
  const OUTFITS = [ // [top, legs, sleeves]: generic shinobi wear (no real characters' outfits)
    [[0.34, 0.42, 0.26], [0.16, 0.18, 0.26], [0.16, 0.18, 0.26]], // green flak vest, navy under-suit
    [[0.34, 0.42, 0.26], [0.16, 0.18, 0.26], [0.16, 0.18, 0.26]],
    [[0.15, 0.19, 0.34], [0.12, 0.14, 0.24], [0.15, 0.19, 0.34]], // dark blue
    [[0.46, 0.47, 0.5], [0.2, 0.2, 0.22], [0.46, 0.47, 0.5]], // grey
    [[0.9, 0.5, 0.16], [0.24, 0.24, 0.27], [0.2, 0.2, 0.24]], // orange jacket
    [[0.93, 0.91, 0.86], [0.93, 0.91, 0.86], [0.93, 0.91, 0.86]], // white robes
    [[0.12, 0.12, 0.14], [0.12, 0.12, 0.14], [0.12, 0.12, 0.14]], // black
    [[0.52, 0.17, 0.18], [0.2, 0.16, 0.16], [0.52, 0.17, 0.18]], // maroon
    [[0.3, 0.46, 0.5], [0.18, 0.2, 0.22], [0.3, 0.46, 0.5]], // teal
    [[0.62, 0.54, 0.4], [0.3, 0.26, 0.22], [0.62, 0.54, 0.4]], // sand
  ];
  const SKIN = [[0.93, 0.78, 0.64], [0.86, 0.67, 0.5], [0.72, 0.52, 0.38], [0.96, 0.84, 0.72], [0.62, 0.44, 0.32]];
  const HAIR = [[0.08, 0.07, 0.07], [0.22, 0.14, 0.09], [0.38, 0.24, 0.14], [0.55, 0.55, 0.56], [0.36, 0.1, 0.08], [0.1, 0.12, 0.22], [0.62, 0.48, 0.3], [0.88, 0.88, 0.86]];
  const MASK = [0.9, 0.9, 0.86];
  const ROLE = { RUN: 0, WALK: 1, PATROL: 2, TRAIN: 3, CHAT: 4, FIGHT: 5, CLONE: 6 };
  const ROLE_NAMES = ["runner", "walker", "patrol", "training", "chatting", "fighter", "clone"];
  // leg kinds
  const K_WAIT = 0, K_WALK = 1, K_LEAP = 2, K_DASH = 3, K_CLIMB = 4;
  // poses
  const P_STAND = 0, P_WALK = 1, P_RUN = 2, P_LEAP = 3, P_GUARD = 4, P_STRIKE = 5, P_SIGN = 6, P_THROW = 7, P_HIT = 8, P_DOWN = 9, P_CLIMB = 10, P_CHAT = 11, P_CHARGE = 12, P_CROUCH = 13;
  const TECHS = ["fireball", "firestream", "water", "bolt", "chidori", "wind", "earthwall", "spikes", "clones", "logswap", "orb", "shuriken"];

  function buildLife(G, D) {
    const L = { npcs: [], battles: [], frame: 0, t: 0, techCount: {}, stats: {}, watchdog: 0, maxStuck: 0, below: 0 };
    for (const k of TECHS) L.techCount[k] = 0;
    L.cx = L.cy = L.cz = 0;
    L.qAt = (x, z, y) => { const d = Math.hypot(x - L.cx, z - L.cz, (y || 0) - L.cy); return d < 1500 ? 1 : d < 3000 ? 0.5 : d < 8000 ? 0 : -1; };
    L.q = (n) => L.qAt(n.x, n.z, n.y);
    const R = rng(2024), GY0 = D.GY; // seeded: the same village for everyone
    const pick = (a) => a[Math.floor(R() * a.length)];
    /* ---- figures ---- */
    const box = (w, h, d, ty) => { const g = new THREE.BoxGeometry(w * FIG, h * FIG, d * FIG); g.translate(0, ty * FIG, 0); return g; };
    const parts = { // pivot at the joint: legs and arms hang down from it, torso and head stand up from it
      leg: box(0.2, 0.92, 0.22, -0.46), torso: box(0.46, 0.62, 0.28, 0.31), head: box(0.27, 0.3, 0.28, 0.15), hair: box(0.3, 0.13, 0.31, 0.065), arm: box(0.13, 0.64, 0.14, -0.32),
    };
    const CAP_NEAR = 240, NPCMAX = 820;
    const lm = () => new THREE.MeshLambertMaterial({ color: 0xffffff });
    const mk = (geo, n, name) => { const m = new THREE.InstancedMesh(geo, lm(), n); m.name = name; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      const c = new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) m.setColorAt(i, c); m.instanceColor.setUsage(THREE.DynamicDrawUsage); G.add(m); return m; };
    const IM = { leg: mk(parts.leg, CAP_NEAR * 2, "leafNpcLegs"), torso: mk(parts.torso, CAP_NEAR, "leafNpcTorso"), head: mk(parts.head, CAP_NEAR, "leafNpcHead"), hair: mk(parts.hair, CAP_NEAR, "leafNpcHair"), arm: mk(parts.arm, CAP_NEAR * 2, "leafNpcArms") };
    // the medium tier: one silhouette in a neutral pose, tinted per figure
    const sil = (() => { const B = new Buf(), t = templates();
      B.add(t.boxAll, -0.11 * FIG, 0, 0, 0.2 * FIG, 0.92 * FIG, 0.22 * FIG, 0, [0.5, 0.5, 0.55]); B.add(t.boxAll, 0.11 * FIG, 0, 0, 0.2 * FIG, 0.92 * FIG, 0.22 * FIG, 0, [0.5, 0.5, 0.55]);
      B.add(t.boxAll, 0, 0.92 * FIG, 0, 0.46 * FIG, 0.62 * FIG, 0.28 * FIG, 0, [1, 1, 1]);
      B.add(t.boxAll, -0.3 * FIG, 0.86 * FIG, 0, 0.13 * FIG, 0.64 * FIG, 0.14 * FIG, 0, [0.9, 0.9, 0.9]); B.add(t.boxAll, 0.3 * FIG, 0.86 * FIG, 0, 0.13 * FIG, 0.64 * FIG, 0.14 * FIG, 0, [0.9, 0.9, 0.9]);
      B.add(t.boxAll, 0, 1.55 * FIG, 0, 0.27 * FIG, 0.3 * FIG, 0.28 * FIG, 0, [1.3, 1.15, 1]);
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(B.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(B.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(B.c, 3)); return g; })();
    const MID = new THREE.InstancedMesh(sil, new THREE.MeshLambertMaterial({ vertexColors: true }), NPCMAX); MID.name = "leafNpcMid"; MID.frustumCulled = false; MID.count = 0;
    MID.instanceMatrix.setUsage(THREE.DynamicDrawUsage); { const c = new THREE.Color(1, 1, 1); for (let i = 0; i < NPCMAX; i++) MID.setColorAt(i, c); } MID.instanceColor.setUsage(THREE.DynamicDrawUsage); G.add(MID);
    // the far tier: one dot each
    const farPos = new Float32Array(NPCMAX * 3), farCol = new Float32Array(NPCMAX * 3), farGeo = new THREE.BufferGeometry();
    farGeo.setAttribute("position", new THREE.BufferAttribute(farPos, 3).setUsage(THREE.DynamicDrawUsage)); farGeo.setAttribute("color", new THREE.BufferAttribute(farCol, 3).setUsage(THREE.DynamicDrawUsage)); farGeo.setDrawRange(0, 0);
    const FAR = new THREE.Points(farGeo, new THREE.PointsMaterial({ size: 42, vertexColors: true, sizeAttenuation: true })); FAR.name = "leafNpcFar"; FAR.frustumCulled = false; G.add(FAR);
    L.IM = IM; L.MID = MID; L.FAR = FAR;

    /* ---- effects ---- */
    const FX = L.fx = makeFx(G);

    /* ---- the villagers ---- */
    const roofs = D.roofs, RA = D.RA, SN = D.SN, SA = D.SA, NR = roofs.length / 4, NS = SA.length;
    const goodRoofs = []; for (let i = 0; i < NR; i++) if (RA[i].length >= 2) goodRoofs.push(i);
    const goodStreets = []; for (let i = 0; i < NS; i++) if (SA[i].length >= 1) goodStreets.push(i);
    const centreRoofs = goodRoofs.filter((i) => D.district(roofs[i * 4], roofs[i * 4 + 2]) === 0);
    function npc(role) {
      const o = OUTFITS[Math.floor(R() * OUTFITS.length)], masked = R() < 0.08;
      const n = { id: L.npcs.length, role, on: true, x: 0, y: GY0, z: 0, yaw: R() * TAU, lean: 0,
        k: K_WAIT, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, t0: 0, dur: 1, arc: 0, pose: P_STAND, ph: R() * 10, act: 0, actT: 0,
        node: -1, prev: -1, ox: 0, oz: 0, lastMove: 0, top: o[0], legs: o[1], arms: o[2], head: masked ? MASK : pick(SKIN), hair: masked ? o[0] : pick(HAIR),
        tier: 3, face: null, leader: null, followers: null, delay: 0, home: -1, spot: null, team: 0, battle: null, hp: 100, busy: 0, target: null, tech: null, tcd: 0, cloneOf: null, life: 0, swapCd: 0, wallCd: 0, aff: Math.floor(R() * 5) };
      L.npcs.push(n); return n;
    }
    const setLeg = (n, k, bx, by, bz, dur, arc) => { n.ax = n.x; n.ay = n.y; n.az = n.z; n.bx = bx; n.by = by; n.bz = bz; n.k = k; n.t0 = L.t; n.dur = Math.max(0.05, dur); n.arc = arc || 0; n.lastMove = L.t; if (k !== K_WAIT && (bx !== n.x || bz !== n.z)) n.yaw = Math.atan2(bx - n.x, bz - n.z); };
    const wait = (n, dur, pose) => { setLeg(n, K_WAIT, n.x, n.y, n.z, dur); n.pose = pose == null ? P_STAND : pose; };
    const leapTo = (n, x, y, z, big) => { const d = Math.hypot(x - n.x, z - n.z); setLeg(n, K_LEAP, x, y, z, 0.5 + d / (big ? 190 : 140), D.arcH(d, n.y, y) * (big ? 1.5 : 1)); n.pose = P_LEAP; };
    const place = (n, x, y, z) => { n.x = n.ax = n.bx = x; n.y = n.ay = n.by = y; n.z = n.az = n.bz = z; };
    const roofXYZ = (i, n, jit) => { const j = jit || 0; place(n, roofs[i * 4] + (R() - 0.5) * j, roofs[i * 4 + 1], roofs[i * 4 + 2] + (R() - 0.5) * j); n.node = i; };

    // rooftop runners: squads of 1-4 following a leader
    const runners = [];
    for (let s = 0; runners.length < 270; s++) {
      const home = goodRoofs.length ? (R() < 0.55 && centreRoofs.length ? pick(centreRoofs) : pick(goodRoofs)) : -1; if (home < 0) break;
      const lead = npc(ROLE.RUN); roofXYZ(home, lead); lead.lastMove = -R() * 3; runners.push(lead);
      const nf = R() < 0.35 ? 1 + Math.floor(R() * 3) : 0; lead.followers = [];
      for (let k = 0; k < nf; k++) { const f = npc(ROLE.RUN); f.leader = lead; f.delay = 0.18 * (k + 1); f.ox = (R() - 0.5) * 22; f.oz = (R() - 0.5) * 22; f.top = lead.top; f.legs = lead.legs; f.arms = lead.arms; roofXYZ(home, f, 10); lead.followers.push(f); runners.push(f); }
    }
    // rooftop patrols: a home roof and its neighbours, pauses on watch
    for (let k = 0; k < 50 && goodRoofs.length; k++) { const n = npc(ROLE.PATROL), h = pick(goodRoofs); n.home = h; roofXYZ(h, n); }
    // street walkers
    for (let k = 0; k < 250 && goodStreets.length; k++) { const n = npc(ROLE.WALK), s = pick(goodStreets); n.node = s; n.ox = (R() - 0.5) * 12; n.oz = (R() - 0.5) * 12; place(n, SN[s * 3] + n.ox, SN[s * 3 + 1], SN[s * 3 + 2] + n.oz); n.lastMove = -R() * 4; }
    // gatherings: the tower plaza, the food street, the academy yard, clan courtyards, the open squares, inside the gate
    const spots = [];
    const T0 = D.tower, gd = D.gateDir;
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.3; spots.push([T0[0] + Math.cos(a) * 205, T0[1] + Math.sin(a) * 205]); }
    for (const Lt of D.lots) { if (Lt.kind === "food") { const [a, b] = Lt.ends; for (let i = 1; i < 5; i++) spots.push([a[0] + (b[0] - a[0]) * i / 5, a[1] + (b[1] - a[1]) * i / 5]); }
      else if (Lt.kind === "academy" && Lt.yard) { spots.push(Lt.yard); spots.push([Lt.yard[0] + 40, Lt.yard[1] - 20]); } else if (Lt.kind === "clan" && Lt.court) spots.push(Lt.court); }
    for (const p of D.parks.slice(0, 6)) spots.push(p);
    for (const al of [D.RW - 260, D.RW - 900, D.RW - 1700]) spots.push([gd[0] * al, gd[1] * al]);
    for (const [cx, cz] of spots) { const m = 3 + Math.floor(R() * 4);
      for (let k = 0; k < m; k++) { const n = npc(ROLE.CHAT), a = (k / m) * TAU + R() * 0.4, r = 10 + R() * 6; place(n, cx + Math.cos(a) * r, D.RY, cz + Math.sin(a) * r); n.yaw = Math.atan2(cx - n.x, cz - n.z); n.spot = [cx, cz]; n.pose = P_CHAT; wait(n, 2 + R() * 6, R() < 0.5 ? P_CHAT : P_STAND); } }
    // training: per ground two sparring pairs, four throwers, three climbers, a teacher
    for (const f of D.fields) {
      const at = (u, v) => [f.x + f.tx * u + f.nx * v, f.z + f.tz * u + f.nz * v];
      for (let p = 0; p < 2; p++) { const c = at(p ? 110 : 40, 70), a = npc(ROLE.TRAIN), b = npc(ROLE.TRAIN); a.act = 1; b.act = 1; a.spot = c; b.spot = c; a.target = b; b.target = a;
        place(a, c[0] - 16, D.RY, c[1]); place(b, c[0] + 16, D.RY, c[1]); }
      for (let p = 0; p < 4; p++) { const post = f.posts[p % 3], s = at(-90 + p * 50, 30), n = npc(ROLE.TRAIN); n.act = 2; n.spot = post; place(n, s[0], D.RY, s[1]); n.yaw = Math.atan2(post[0] - n.x, post[2] - n.z); }
      for (let p = 0; p < 3; p++) { const tr = f.trees[p], n = npc(ROLE.TRAIN); n.act = 3; n.spot = tr; n.field = f; place(n, tr[0] - f.nx * 60, D.RY, tr[1] - f.nz * 60); n.lastMove = -R() * 6; }
      { const s = at(-150, -20), n = npc(ROLE.TRAIN); n.act = 4; place(n, s[0], D.RY, s[1]); n.yaw = Math.atan2(f.x - n.x, f.z - n.z); n.top = OUTFITS[0][0]; }
    }
    // the fighters and the clones they can summon: a pool, used by the battles
    const fighters = [], clones = [];
    for (let k = 0; k < 44; k++) { const n = npc(ROLE.FIGHT); n.on = false; fighters.push(n); }
    for (let k = 0; k < 28; k++) { const n = npc(ROLE.CLONE); n.on = false; clones.push(n); }
    L.fighters = fighters; L.clones = clones;
    // battle arenas: the three training grounds, the tower forecourt, open squares, the academy yard, rooftop clusters
    const arenas = [];
    for (const f of D.fields) arenas.push({ kind: "ground", x: f.x, z: f.z, y: D.RY - 0.1, r: Math.min(f.w, f.d) / 2 - 30, name: "training ground" });
    arenas.push({ kind: "ground", x: T0[0] + gd[0] * 200, z: T0[1] + gd[1] * 200, y: D.RY + 0.25, r: 60, name: "tower square" });
    for (const p of D.parks) arenas.push({ kind: "ground", x: p[0], z: p[1], y: D.RY, r: 80, name: "square" });
    { const tmp = [], used = [];
      for (let n = 0; n < 400 && used.length < 9; n++) { const i = pick(centreRoofs.length ? centreRoofs : goodRoofs); if (i == null) break; const x = roofs[i * 4], z = roofs[i * 4 + 2];
        if (used.some((u) => Math.hypot(u[0] - x, u[1] - z) < 700)) continue;
        D.roofNear(x, z, 0, 200, tmp, 40); const nodes = tmp.filter((j) => RA[j].length >= 2);
        if (nodes.length < 7) continue; used.push([x, z]); arenas.push({ kind: "roof", x, z, y: roofs[i * 4 + 1], r: 200, nodes: nodes.slice(), name: "rooftops" }); } }
    L.arenas = arenas;
    L.ctx = { D, R, pick, setLeg, wait, leapTo, place, roofXYZ, goodRoofs, goodStreets, FX, fighters, clones, arenas };
    L.stats = { total: L.npcs.length, runners: runners.length, walkers: L.npcs.filter((n) => n.role === ROLE.WALK).length, patrols: 50, chatting: L.npcs.filter((n) => n.role === ROLE.CHAT).length, training: L.npcs.filter((n) => n.role === ROLE.TRAIN).length, fighterPool: fighters.length, clonePool: clones.length, arenas: arenas.length, roofNodes: goodRoofs.length, streetNodes: goodStreets.length };
    return L;
  }

  /* ---- effects: pooled particles, ribbons, rings and solids ---- */
  function makeFx(G) {
    const FX = { live: 0 };
    // particles: additive glow and alpha-blended smoke, one draw each, size in metres
    const pvs = "attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol; void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(aSize * uScale / max(1.0, -mv.z), 1.5, 900.0); gl_Position = projectionMatrix * mv; }";
    const pfsGlow = "varying vec4 vCol; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard; float a = pow(1.0 - d, 1.6); vec3 c = vCol.rgb + vec3(pow(max(0.0, 1.0 - d * 1.8), 3.0)) * 0.8; gl_FragColor = vec4(c * a * vCol.a, 1.0); }";
    const pfsSmoke = "varying vec4 vCol; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard; float a = smoothstep(1.0, 0.2, d); gl_FragColor = vec4(vCol.rgb, a * vCol.a); }";
    function psys(cap, add, name) {
      const g = new THREE.BufferGeometry(), P = new Float32Array(cap * 3), C = new Float32Array(cap * 4), S = new Float32Array(cap);
      g.setAttribute("position", new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aCol", new THREE.BufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage)); g.setAttribute("aSize", new THREE.BufferAttribute(S, 1).setUsage(THREE.DynamicDrawUsage));
      g.setDrawRange(0, 0);
      const m = new THREE.ShaderMaterial({ vertexShader: pvs, fragmentShader: add ? pfsGlow : pfsSmoke, uniforms: { uScale: { value: 600 } }, transparent: true, depthWrite: false, blending: add ? THREE.CustomBlending : THREE.NormalBlending, fog: false });
      if (add) { m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; m.blendEquation = THREE.AddEquation; }
      const pts = new THREE.Points(g, m); pts.name = name; pts.frustumCulled = false; pts.renderOrder = add ? 3 : 2; G.add(pts);
      const s = { cap, n: 0, pts, P, C, S, px: new Float32Array(cap), py: new Float32Array(cap), pz: new Float32Array(cap), vx: new Float32Array(cap), vy: new Float32Array(cap), vz: new Float32Array(cap),
        r: new Float32Array(cap), gg: new Float32Array(cap), b: new Float32Array(cap), s0: new Float32Array(cap), s1: new Float32Array(cap), age: new Float32Array(cap), life: new Float32Array(cap), drag: new Float32Array(cap), grav: new Float32Array(cap), a0: new Float32Array(cap) };
      return s;
    }
    FX.glow = psys(2400, true, "leafFxGlow"); FX.smoke = psys(1400, false, "leafFxSmoke");
    /** Emit one particle: position, velocity, colour, size from s0 to s1, life, drag, gravity, opacity. */
    FX.emit = function (sys, x, y, z, vx, vy, vz, r, g, b, s0, s1, life, drag, grav, a) {
      if (sys.n >= sys.cap) return; const i = sys.n++;
      sys.px[i] = x; sys.py[i] = y; sys.pz[i] = z; sys.vx[i] = vx; sys.vy[i] = vy; sys.vz[i] = vz; sys.r[i] = r; sys.gg[i] = g; sys.b[i] = b;
      sys.s0[i] = s0; sys.s1[i] = s1; sys.age[i] = 0; sys.life[i] = life; sys.drag[i] = drag || 0; sys.grav[i] = grav || 0; sys.a0[i] = a == null ? 1 : a;
    };
    const KEYS = ["px", "py", "pz", "vx", "vy", "vz", "r", "gg", "b", "s0", "s1", "age", "life", "drag", "grav", "a0"];
    function stepSys(s, dt, fadeIn) {
      let i = 0;
      while (i < s.n) {
        s.age[i] += dt;
        if (s.age[i] >= s.life[i]) { const j = --s.n; if (i !== j) for (let q = 0; q < KEYS.length; q++) { const a = s[KEYS[q]]; a[i] = a[j]; } continue; }
        const dr = Math.max(0, 1 - s.drag[i] * dt); s.vx[i] *= dr; s.vy[i] = s.vy[i] * dr - s.grav[i] * dt; s.vz[i] *= dr;
        s.px[i] += s.vx[i] * dt; s.py[i] += s.vy[i] * dt; s.pz[i] += s.vz[i] * dt;
        const u = s.age[i] / s.life[i], a = s.a0[i] * (fadeIn ? Math.min(1, u * 6) : 1) * (1 - u) * (fadeIn ? 1 : 1 - u * 0.3);
        s.P[i * 3] = s.px[i]; s.P[i * 3 + 1] = s.py[i]; s.P[i * 3 + 2] = s.pz[i];
        s.C[i * 4] = s.r[i]; s.C[i * 4 + 1] = s.gg[i]; s.C[i * 4 + 2] = s.b[i]; s.C[i * 4 + 3] = a;
        s.S[i] = s.s0[i] + (s.s1[i] - s.s0[i]) * u;
        i++;
      }
      const g = s.pts.geometry; g.setDrawRange(0, s.n);
      if (s.n) { g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true; g.attributes.aSize.needsUpdate = true; }
    }
    // ribbons: camera-facing strips (lightning, water dragons, wind blades, trails), rebuilt every frame
    const RQ = 1800, rP = new Float32Array(RQ * 4 * 3), rC = new Float32Array(RQ * 4 * 3), rI = [];
    for (let q = 0; q < RQ; q++) { const v = q * 4; rI.push(v, v + 1, v + 2, v, v + 2, v + 3); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rP, 3).setUsage(THREE.DynamicDrawUsage)); rg.setAttribute("color", new THREE.BufferAttribute(rC, 3).setUsage(THREE.DynamicDrawUsage)); rg.setIndex(rI); rg.setDrawRange(0, 0);
    const rMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const RIB = new THREE.Mesh(rg, rMat); RIB.name = "leafFxRibbons"; RIB.frustumCulled = false; RIB.renderOrder = 3; G.add(RIB);
    FX.ribbons = []; // { pts: Float32Array(3*32), n, w, r, g, b, a, age, life, kind, jag, owner }
    const RPOOL = []; for (let i = 0; i < 160; i++) RPOOL.push({ pts: new Float32Array(32 * 3), n: 0, w: 10, r: 1, g: 1, b: 1, a: 1, age: 0, life: 1, on: false, glowW: 0 });
    FX.ribbon = function (w, r, g, b, life, glowW) { for (const o of RPOOL) if (!o.on) { o.on = true; o.n = 0; o.w = w; o.r = r; o.g = g; o.b = b; o.a = 1; o.age = 0; o.life = life; o.glowW = glowW || 0; FX.ribbons.push(o); return o; } return null; };
    FX.rpush = (o, x, y, z) => { if (!o) return; if (o.n >= 32) { o.pts.copyWithin(0, 3); o.n = 31; } o.pts[o.n * 3] = x; o.pts[o.n * 3 + 1] = y; o.pts[o.n * 3 + 2] = z; o.n++; };
    /** A jagged bolt from a to b in k segments. */
    FX.jag = (o, ax, ay, az, bx, by, bz, k, amp) => { if (!o) return; o.n = 0; for (let i = 0; i <= k; i++) { const t = i / k, e = i === 0 || i === k ? 0 : amp; FX.rpush(o, ax + (bx - ax) * t + (Math.random() - 0.5) * e, ay + (by - ay) * t + (Math.random() - 0.5) * e, az + (bz - az) * t + (Math.random() - 0.5) * e); } };
    let rq = 0;
    const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
    function quadStrip(o, w, cr, cg, cb, cam) {
      for (let i = 0; i < o.n - 1 && rq < RQ; i++) {
        _a.fromArray(o.pts, i * 3); _b.fromArray(o.pts, i * 3 + 3);
        _s.subVectors(_b, _a); _v.subVectors(cam, _a); _s.cross(_v); const l = _s.length(); if (l < 1e-6) continue; _s.multiplyScalar((w * 0.5) / l);
        const taper0 = o.n > 2 ? 0.35 + 0.65 * (i / (o.n - 1)) : 1, taper1 = o.n > 2 ? 0.35 + 0.65 * ((i + 1) / (o.n - 1)) : 1, v = rq * 12;
        rP[v] = _a.x - _s.x * taper0; rP[v + 1] = _a.y - _s.y * taper0; rP[v + 2] = _a.z - _s.z * taper0;
        rP[v + 3] = _b.x - _s.x * taper1; rP[v + 4] = _b.y - _s.y * taper1; rP[v + 5] = _b.z - _s.z * taper1;
        rP[v + 6] = _b.x + _s.x * taper1; rP[v + 7] = _b.y + _s.y * taper1; rP[v + 8] = _b.z + _s.z * taper1;
        rP[v + 9] = _a.x + _s.x * taper0; rP[v + 10] = _a.y + _s.y * taper0; rP[v + 11] = _a.z + _s.z * taper0;
        for (let k = 0; k < 4; k++) { rC[v + k * 3] = cr; rC[v + k * 3 + 1] = cg; rC[v + k * 3 + 2] = cb; }
        rq++;
      }
    }
    // shockwave rings and glowing ground pools: instanced flat discs, additive, faded by darkening
    const flat = (geo) => { geo.rotateX(-Math.PI / 2); return geo; };
    const addMat = () => new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
    const RINGS_N = 48, POOLS_N = 32;
    const RING = new THREE.InstancedMesh(flat(new THREE.RingGeometry(0.78, 1, 40)), addMat(), RINGS_N), POOL = new THREE.InstancedMesh(flat(new THREE.CircleGeometry(1, 24)), addMat(), POOLS_N);
    for (const [m, n, nm] of [[RING, RINGS_N, "leafFxRings"], [POOL, POOLS_N, "leafFxPools"]]) { m.name = nm; m.frustumCulled = false; m.count = 0; m.renderOrder = 3; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const c = new THREE.Color(1, 1, 1); for (let i = 0; i < n; i++) m.setColorAt(i, c); G.add(m); }
    FX.rings = []; FX.pools = [];
    FX.ring = (x, y, z, r0, r1, life, r, g, b, tilt) => { if (FX.rings.length < RINGS_N) FX.rings.push({ x, y, z, r0, r1, life, age: 0, r, g, b, tilt: tilt || 0 }); };
    FX.pool = (x, y, z, rad, life, r, g, b) => { if (FX.pools.length < POOLS_N) FX.pools.push({ x, y, z, rad, life, age: 0, r, g, b }); };
    // solids: earth walls, spikes, swapped logs, shuriken
    const solid = (geo, mat, n, name) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.frustumCulled = false; m.count = 0; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); G.add(m); return m; };
    const up = (g) => { g.translate(0, 0.5, 0); return g; };
    const WALL = solid(up(new THREE.BoxGeometry(1, 1, 1)), new THREE.MeshLambertMaterial({ color: 0x7a6248 }), 24, "leafFxWalls");
    const SPIKE = solid(up(new THREE.ConeGeometry(0.5, 1, 5)), new THREE.MeshLambertMaterial({ color: 0x6f5a44 }), 120, "leafFxSpikes");
    const LOG = solid(new THREE.CylinderGeometry(0.5, 0.5, 1, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8a6440 }), 16, "leafFxLogs");
    const starGeo = (() => { const v = []; for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU, b = a + Math.PI / 4, c = a - Math.PI / 4; v.push(Math.cos(a), 0, Math.sin(a), Math.cos(b) * 0.25, 0, Math.sin(b) * 0.25, Math.cos(c) * 0.25, 0, Math.sin(c) * 0.25); } const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; })();
    const STAR = solid(starGeo, new THREE.MeshBasicMaterial({ color: 0x2a2c30, side: THREE.DoubleSide }), 200, "leafFxShuriken");
    FX.walls = []; FX.spikes = []; FX.logs = []; FX.stars = [];
    FX.wall = (x, z, y, yaw, w, h) => { if (FX.walls.length < 24) { const o = { x, z, y, yaw, w, h, age: 0, life: 3.4 }; FX.walls.push(o); return o; } return null; };
    FX.spike = (x, z, y, h, delay) => { if (FX.spikes.length < 120) FX.spikes.push({ x, z, y, h, age: -delay, life: 1.8 }); };
    FX.log = (x, y, z, yaw) => { if (FX.logs.length < 16) FX.logs.push({ x, y, z, yaw, age: 0, life: 3.5, vy: 30 }); };
    FX.star = (o) => { if (FX.stars.length < 200) { FX.stars.push(o); return true; } return false; };
    const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _sc = new THREE.Vector3(), _c = new THREE.Color();
    /** Per frame: age everything and fill the buffers. */
    FX.update = function (dt, cam, camPos) {
      stepSys(FX.glow, dt, false); stepSys(FX.smoke, dt, true);
      // ribbons
      rq = 0;
      for (let i = FX.ribbons.length - 1; i >= 0; i--) { const o = FX.ribbons[i]; o.age += dt; if (o.age >= o.life) { o.on = false; FX.ribbons.splice(i, 1); continue; }
        const f = (1 - o.age / o.life) * o.a; if (o.glowW) quadStrip(o, o.glowW, o.r * 0.35 * f, o.g * 0.35 * f, o.b * 0.35 * f, camPos); quadStrip(o, o.w, o.r * f, o.g * f, o.b * f, camPos); }
      rg.setDrawRange(0, rq * 6); if (rq) { rg.attributes.position.needsUpdate = true; rg.attributes.color.needsUpdate = true; }
      // rings and pools
      let n = 0;
      for (let i = FX.rings.length - 1; i >= 0; i--) { const o = FX.rings[i]; o.age += dt; if (o.age >= o.life) { FX.rings.splice(i, 1); continue; } }
      for (const o of FX.rings) { const u = o.age / o.life, r = o.r0 + (o.r1 - o.r0) * (1 - (1 - u) * (1 - u)), f = 1 - u; _e.set(o.tilt, 0, 0); _q.setFromEuler(_e); _m.compose(_p.set(o.x, o.y, o.z), _q, _sc.set(r, r, r)); RING.setMatrixAt(n, _m); RING.setColorAt(n, _c.setRGB(o.r * f, o.g * f, o.b * f)); n++; }
      RING.count = n; if (n) { RING.instanceMatrix.needsUpdate = true; RING.instanceColor.needsUpdate = true; }
      n = 0;
      for (let i = FX.pools.length - 1; i >= 0; i--) { const o = FX.pools[i]; o.age += dt; if (o.age >= o.life) FX.pools.splice(i, 1); }
      for (const o of FX.pools) { const u = o.age / o.life, f = (1 - u) * (1 - u) * 0.8; _q.identity(); _m.compose(_p.set(o.x, o.y, o.z), _q, _sc.set(o.rad, 1, o.rad)); POOL.setMatrixAt(n, _m); POOL.setColorAt(n, _c.setRGB(o.r * f, o.g * f, o.b * f)); n++; }
      POOL.count = n; if (n) { POOL.instanceMatrix.needsUpdate = true; POOL.instanceColor.needsUpdate = true; }
      // walls rise, hold, sink
      n = 0;
      for (let i = FX.walls.length - 1; i >= 0; i--) { const o = FX.walls[i]; o.age += dt; if (o.age >= o.life) FX.walls.splice(i, 1); }
      for (const o of FX.walls) { const u = o.age, k = u < 0.35 ? u / 0.35 : u > o.life - 0.6 ? (o.life - u) / 0.6 : 1; _e.set(0, o.yaw, 0); _q.setFromEuler(_e); _m.compose(_p.set(o.x, o.y - 4, o.z), _q, _sc.set(o.w, Math.max(0.01, o.h * k), 14)); WALL.setMatrixAt(n++, _m); }
      WALL.count = n; if (n) WALL.instanceMatrix.needsUpdate = true;
      n = 0;
      for (let i = FX.spikes.length - 1; i >= 0; i--) { const o = FX.spikes[i]; o.age += dt; if (o.age >= o.life) FX.spikes.splice(i, 1); }
      for (const o of FX.spikes) { if (o.age < 0) continue; const u = o.age, k = u < 0.15 ? u / 0.15 : u > o.life - 0.5 ? (o.life - u) / 0.5 : 1; _e.set(0.15 * Math.sin(o.x), 0, 0.15 * Math.cos(o.z)); _q.setFromEuler(_e); _m.compose(_p.set(o.x, o.y - 3, o.z), _q, _sc.set(o.h * 0.32, Math.max(0.01, o.h * k), o.h * 0.32)); SPIKE.setMatrixAt(n++, _m); }
      SPIKE.count = n; if (n) SPIKE.instanceMatrix.needsUpdate = true;
      n = 0;
      for (let i = FX.logs.length - 1; i >= 0; i--) { const o = FX.logs[i]; o.age += dt; if (o.age >= o.life) FX.logs.splice(i, 1); }
      for (const o of FX.logs) { o.vy -= 120 * dt; o.y = Math.max(o.y + o.vy * dt, o.floor || o.y); _e.set(0, o.yaw, o.age < 0.5 ? o.age * 2 : 1); _q.setFromEuler(_e); _m.compose(_p.set(o.x, o.y + 3, o.z), _q, _sc.set(12, 4.5, 4.5)); LOG.setMatrixAt(n++, _m); }
      LOG.count = n; if (n) LOG.instanceMatrix.needsUpdate = true;
      n = 0;
      for (let i = FX.stars.length - 1; i >= 0; i--) { const o = FX.stars[i]; if (o.done) FX.stars.splice(i, 1); }
      for (const o of FX.stars) { _e.set(0.3, o.spin, 0); _q.setFromEuler(_e); _m.compose(_p.set(o.x, o.y, o.z), _q, _sc.set(3.2, 3.2, 3.2)); STAR.setMatrixAt(n++, _m); }
      STAR.count = n; if (n) STAR.instanceMatrix.needsUpdate = true;
      FX.live = FX.glow.n + FX.smoke.n + FX.ribbons.length + FX.rings.length + FX.walls.length + FX.spikes.length;
    };
    FX.setScale = (h, fov) => { const s = h / (2 * Math.tan((fov * Math.PI) / 360)); FX.glow.pts.material.uniforms.uScale.value = s; FX.smoke.pts.material.uniforms.uScale.value = s; };
    return FX;
  }

  /* ---- behaviours ---- */
  const _tmpA = [];
  function lifeThink(L, n) {
    const C = L.ctx, D = C.D, R = C.R, t = L.t, done = t >= n.t0 + n.dur;
    // watchdog: anyone meant to keep moving who has had no new leg for 10 s, or who has fallen through the world, is re-planned
    if (n.role !== ROLE.CHAT && n.role !== ROLE.TRAIN && !(n.hp <= 0) && (t - n.lastMove > 10 || !(n.y > D.GY - 20))) { L.watchdog++; rescue(L, n); return; }
    switch (n.role) {
      case ROLE.RUN: {
        if (n.leader) { if (!n.leader.on) n.leader = null; return; } // followers copy their leader's legs
        if (!done) return;
        const RA = D.RA, roofs = D.roofs;
        if (R() < 0.08) { wait(L, n, 0.4 + R() * 1.6, R() < 0.5 ? P_CROUCH : P_STAND); copyToFollowers(L, n); return; }
        let nx = -1;
        if (R() < 0.07) { D.roofNear(n.x, n.z, 220, 400, _tmpA, 30); for (let k = 0; k < 6 && _tmpA.length; k++) { const j = _tmpA[Math.floor(R() * _tmpA.length)]; if (D.RA[j].length && D.clearArc(n.x, n.y, n.z, roofs[j * 4], roofs[j * 4 + 1], roofs[j * 4 + 2])) { nx = j; break; } } }
        const big = nx >= 0;
        if (!big) { const nb = n.node >= 0 ? RA[n.node] : null; if (!nb || !nb.length) { rescue(L, n); return; }
          let best = -1, bs = -1e9; const hx = Math.sin(n.yaw), hz = Math.cos(n.yaw);
          for (const j of nb) { if (j === n.prev && nb.length > 1) continue; const dx = roofs[j * 4] - n.x, dz = roofs[j * 4 + 2] - n.z, l = Math.hypot(dx, dz) || 1, sc = (dx * hx + dz * hz) / l + R() * 1.2; if (sc > bs) { bs = sc; best = j; } }
          nx = best; }
        if (nx < 0) { rescue(L, n); return; }
        n.prev = n.node; n.node = nx;
        leapTo(L, n, roofs[nx * 4], roofs[nx * 4 + 1], roofs[nx * 4 + 2], big);
        copyToFollowers(L, n);
        return;
      }
      case ROLE.PATROL: {
        if (!done) return;
        const roofs = D.roofs, nb = D.RA[n.home] || [];
        if (R() < 0.55 || !nb.length) { wait(L, n, 1.5 + R() * 4, P_STAND); n.yaw += (R() - 0.5) * 2.5; return; }
        const j = n.node === n.home ? nb[Math.floor(R() * nb.length)] : n.home; n.prev = n.node; n.node = j;
        leapTo(L, n, roofs[j * 4] + (R() - 0.5) * 10, roofs[j * 4 + 1], roofs[j * 4 + 2] + (R() - 0.5) * 10, false); return;
      }
      case ROLE.WALK: {
        if (!done) return;
        const SN = D.SN, nb = D.SA[n.node];
        if (!nb || !nb.length) { rescue(L, n); return; }
        if (R() < 0.05) { wait(L, n, 1 + R() * 3, R() < 0.5 ? P_CHAT : P_STAND); return; }
        let j = nb[Math.floor(R() * nb.length)]; if (j === n.prev && nb.length > 1) j = nb[(nb.indexOf(j) + 1) % nb.length];
        n.prev = n.node; n.node = j;
        const x = SN[j * 3] + n.ox, y = SN[j * 3 + 1], z = SN[j * 3 + 2] + n.oz, d = Math.hypot(x - n.x, z - n.z), run = n.id % 9 === 0;
        setLeg(L, n, K_WALK, x, y, z, d / (run ? 24 : 7 + (n.id % 5) * 0.8)); n.pose = run ? P_RUN : P_WALK; return;
      }
      case ROLE.CHAT: {
        if (!done) return;
        n.yaw = Math.atan2(n.spot[0] - n.x, n.spot[1] - n.z) + (R() - 0.5) * 0.6;
        wait(L, n, 1.5 + R() * 4, R() < 0.55 ? P_CHAT : P_STAND); return;
      }
      case ROLE.TRAIN: return trainThink(L, n, done);
      case ROLE.FIGHT: case ROLE.CLONE: return fightThink(L, n, done);
    }
  }
  function setLeg(L, n, k, bx, by, bz, dur, arc) { n.ax = n.x; n.ay = n.y; n.az = n.z; n.bx = bx; n.by = by; n.bz = bz; n.k = k; n.t0 = L.t; n.dur = Math.max(0.05, dur); n.arc = arc || 0; n.lastMove = L.t; n.flip = k === K_LEAP && (arc || 0) > 55 && (n.id + Math.floor(L.t)) % 3 === 0; if (k !== K_WAIT && (Math.abs(bx - n.x) + Math.abs(bz - n.z)) > 0.5) n.yaw = Math.atan2(bx - n.x, bz - n.z); }
  function wait(L, n, dur, pose) { setLeg(L, n, K_WAIT, n.x, n.y, n.z, dur); n.pose = pose == null ? P_STAND : pose; }
  function leapTo(L, n, x, y, z, big) { const d = Math.hypot(x - n.x, z - n.z); setLeg(L, n, K_LEAP, x, y, z, 0.5 + d / (big ? 190 : 140), L.ctx.D.arcH(d, n.y, y) * (big ? 1.5 : 1)); n.pose = P_LEAP; }
  function dashTo(L, n, x, y, z, speed, pose) { const d = Math.hypot(x - n.x, z - n.z); setLeg(L, n, K_DASH, x, y, z, d / speed); n.pose = pose == null ? P_RUN : pose; }
  function copyToFollowers(L, n) {
    if (!n.followers) return;
    for (const f of n.followers) { if (!f.on) continue;
      f.ax = f.x; f.ay = f.y; f.az = f.z; f.bx = n.bx + f.ox; f.by = n.by; f.bz = n.bz + f.oz; f.k = n.k; f.t0 = n.t0 + f.delay; f.dur = n.dur; f.arc = n.arc; f.pose = n.pose; f.flip = n.flip; f.lastMove = L.t; f.node = n.node;
      if (n.k !== K_WAIT) f.yaw = Math.atan2(f.bx - f.x, f.bz - f.z); else f.yaw = n.yaw; }
  }
  /** Back onto the graph: a fresh roof or street node, with a puff of smoke so it reads as a ninja vanishing. */
  function rescue(L, n) {
    const C = L.ctx, D = C.D, R = C.R;
    if (n.role === ROLE.FIGHT || n.role === ROLE.CLONE) { puff(L, n.x, n.y, n.z, 1); n.on = false; if (n.battle) n.hp = 0; return; }
    if (n.role === ROLE.WALK) { const s = C.goodStreets[Math.floor(R() * C.goodStreets.length)]; n.node = s; n.prev = -1; C.place(n, D.SN[s * 3] + n.ox, D.SN[s * 3 + 1], D.SN[s * 3 + 2] + n.oz); }
    else { const h = n.role === ROLE.PATROL ? n.home : C.goodRoofs[Math.floor(R() * C.goodRoofs.length)]; n.prev = -1; C.roofXYZ(h, n); if (n.followers) for (const f of n.followers) C.place(f, n.x + f.ox, n.y, n.z + f.oz); }
    wait(L, n, 0.3, P_STAND);
  }
  function trainThink(L, n, done) {
    const R = L.ctx.R, t = L.t, D = L.ctx.D;
    if (!done) return;
    if (n.act === 1) { // sparring: rush in and strike, or circle; the partner guards or hops back
      const p = n.target, c = n.spot;
      if (R() < 0.4 && Math.hypot(p.x - n.x, p.z - n.z) > 20) { const a = Math.atan2(n.x - p.x, n.z - p.z); dashTo(L, n, p.x + Math.sin(a) * 13, D.RY, p.z + Math.cos(a) * 13, 70, P_RUN); n.strikeAt = t + n.dur; }
      else if (n.strikeAt && t - n.strikeAt < 0.2) { wait(L, n, 0.6, P_STRIKE); n.yaw = Math.atan2(p.x - n.x, p.z - n.z); if (p.t0 + p.dur <= t) { if (R() < 0.5) { const a = Math.atan2(p.x - n.x, p.z - n.z); leapTo(L, p, p.x + Math.sin(a) * 26, D.RY, p.z + Math.cos(a) * 26, false); } else { wait(L, p, 0.6, P_GUARD); p.yaw = Math.atan2(n.x - p.x, n.z - p.z); } } n.strikeAt = 0; }
      else { const a = R() * TAU, r = 16 + R() * 12; dashTo(L, n, c[0] + Math.cos(a) * r, D.RY, c[1] + Math.sin(a) * r, 40, P_GUARD); n.yaw = Math.atan2(p.x - n.x, p.z - n.z); }
      return;
    }
    if (n.act === 2) { // throwing at the posts
      const post = n.spot; n.yaw = Math.atan2(post[0] - n.x, post[2] - n.z);
      if (n.pose !== P_THROW) { wait(L, n, 0.5, P_THROW); n.actT = t; launch(L, "kunai", n, null, post[0] + (R() - 0.5) * 4, post[1] + (R() - 0.5) * 10, post[2] + (R() - 0.5) * 4, 0.35, 0); }
      else wait(L, n, 0.8 + R() * 1.4, P_STAND);
      return;
    }
    if (n.act === 3) { // running up a tree, then a leap back down
      const tr = n.spot, f = n.field, s = n.cst || 0, bx = tr[0] - f.nx * 7, bz = tr[1] - f.nz * 7;
      if (s === 0) { const d = Math.hypot(bx - n.x, bz - n.z); if (d > 2) { setLeg(L, n, K_WALK, bx, D.RY, bz, d / 22); n.pose = P_RUN; } n.cst = 1; }
      else if (s === 1) { setLeg(L, n, K_CLIMB, bx, tr[2], bz, 2.2 + R()); n.pose = P_CLIMB; n.yaw = Math.atan2(tr[0] - bx, tr[1] - bz); n.cst = 2; }
      else if (s === 2) { wait(L, n, 0.5 + R(), P_CROUCH); n.cst = 3; }
      else if (s === 3) { const a = R() * TAU, r = 50 + R() * 40; leapTo(L, n, bx - f.nx * r + Math.cos(a) * 15, D.RY, bz - f.nz * r + Math.sin(a) * 15, false); n.cst = 4; }
      else { wait(L, n, 1 + R() * 2, P_STAND); n.cst = 0; }
      return;
    }
    wait(L, n, 2 + R() * 3, R() < 0.3 ? P_CHAT : P_STAND); // the teacher
  }

  /* ---- battles ---- */
  const SIZES = [[1, 1], [1, 1], [2, 1], [2, 2], [3, 2], [2, 2], [3, 3], [2, 1]];
  const TEAM_WEAR = [[0, 1, 2, 8], [6, 7, 3, 9]];
  function startBattle(L, camLx, camLz) {
    const C = L.ctx, R = C.R, free = C.fighters.filter((f) => !f.on);
    if (free.length < 2) return null;
    const busy = new Set(L.battles.filter((b) => b.on).map((b) => b.arena));
    let cand = C.arenas.filter((a) => !busy.has(a));
    if (!cand.length) return null;
    const near = cand.filter((a) => Math.hypot(a.x - camLx, a.z - camLz) < 4500);
    if (near.length && R() < 0.6) cand = near;
    const arena = cand[Math.floor(R() * cand.length)];
    let [na, nb] = SIZES[Math.floor(R() * SIZES.length)]; while (na + nb > free.length) { if (na > nb) na--; else nb--; }
    const b = { on: true, arena, t0: L.t, teams: [[], []], ending: 0, id: L.battleSeq = (L.battleSeq || 0) + 1 };
    for (let k = 0; k < na + nb; k++) {
      const f = free[k], team = k < na ? 0 : 1, wear = OUTFITS[TEAM_WEAR[team][Math.floor(R() * 4)]];
      f.on = true; f.battle = b; f.team = team; f.hp = 100; f.busy = 0; f.tech = null; f.charge = null; f.stream = null; f.downT = 0; f.exiting = false; f.target = null; f.pending = null;
      f.top = wear[0]; f.legs = wear[1]; f.arms = wear[2]; f.head = R() < 0.15 ? MASK : SKIN[Math.floor(R() * SKIN.length)]; f.hair = HAIR[Math.floor(R() * HAIR.length)]; f.aff = Math.floor(R() * 5); f.swapCd = 0; f.wallCd = 0;
      b.teams[team].push(f);
      // arrive with a big leap from a nearby roof
      const a = R() * TAU, r = 260 + R() * 160; let sx = arena.x + Math.cos(a) * r, sz = arena.z + Math.sin(a) * r, sy = C.D.GY + 30;
      C.D.roofNear(sx, sz, 0, 200, _tmpA, 8); if (_tmpA.length) { const j = _tmpA[0]; sx = C.D.roofs[j * 4]; sy = C.D.roofs[j * 4 + 1]; sz = C.D.roofs[j * 4 + 2]; }
      C.place(f, sx, sy, sz); puff(L, sx, sy, sz, 0.7);
      const p = arenaPoint(L, arena, R() * TAU, arena.r * (0.3 + R() * 0.5));
      leapTo(L, f, p[0], p[1], p[2], true); f.busy = L.t + f.dur; f.node = p[3];
    }
    L.battles.push(b);
    return b;
  }
  const _ap = [0, 0, 0, -1];
  /** A standing point in an arena: on the ground, or the roof node nearest that bearing and range. */
  function arenaPoint(L, A, ang, r) {
    if (A.kind === "ground") { _ap[0] = A.x + Math.cos(ang) * r; _ap[1] = A.y; _ap[2] = A.z + Math.sin(ang) * r; _ap[3] = -1; return _ap; }
    const roofs = L.ctx.D.roofs, x = A.x + Math.cos(ang) * r, z = A.z + Math.sin(ang) * r; let best = A.nodes[0], bd = 1e9;
    for (const j of A.nodes) { const d = Math.hypot(roofs[j * 4] - x, roofs[j * 4 + 2] - z); if (d < bd) { bd = d; best = j; } }
    _ap[0] = roofs[best * 4]; _ap[1] = roofs[best * 4 + 1]; _ap[2] = roofs[best * 4 + 2]; _ap[3] = best; return _ap;
  }
  /** Move to a point at range rng from (tx, tz) on bearing ang (from the target), clamped to the arena. */
  function moveNear(L, n, tx, tz, ang, rng, leap) {
    const A = n.battle.arena; let x = tx + Math.cos(ang) * rng, z = tz + Math.sin(ang) * rng;
    const dx = x - A.x, dz = z - A.z, d = Math.hypot(dx, dz), lim = A.kind === "ground" ? A.r - 8 : A.r; if (d > lim) { x = A.x + (dx / d) * lim; z = A.z + (dz / d) * lim; }
    const p = A.kind === "ground" ? [x, A.y, z] : arenaPoint(L, A, Math.atan2(z - A.z, x - A.x), Math.hypot(x - A.x, z - A.z));
    if (leap || A.kind === "roof") leapTo(L, n, p[0], p[1], p[2], false); else dashTo(L, n, p[0], p[1], p[2], 120, P_RUN);
  }
  function enemyOf(L, n) {
    const b = n.battle; if (!b) return null; const foes = b.teams[1 - n.team];
    if (n.target && n.target.on && n.target.hp > 0 && n.target.battle === b && L.ctx.R() < 0.75) return n.target;
    // team up: often join an ally's fight
    if (L.ctx.R() < 0.4) for (const a of b.teams[n.team]) if (a !== n && a.on && a.target && a.target.on && a.target.hp > 0) return a.target;
    let best = null, bd = 1e9; for (const f of foes) if (f.on && f.hp > 0) { const d = Math.hypot(f.x - n.x, f.z - n.z); if (d < bd) { bd = d; best = f; } }
    return best;
  }
  function fightThink(L, n, done) {
    const C = L.ctx, R = C.R, t = L.t, b = n.battle;
    if (n.role === ROLE.CLONE) return cloneThink(L, n, done);
    if (!b) { n.on = false; return; }
    if (n.exiting) { if (t >= n.t0 + n.dur) { puff(L, n.x, n.y, n.z, 0.8); n.on = false; } return; }
    if (n.hp <= 0) return;
    if (n.pending && t >= n.pending.t) { const p = n.pending; n.pending = null; if (p.kind === "melee") hit(L, p.target, n, 9 + R() * 6, "melee"); }
    if (!done || t < n.busy) return;
    if (n.charge) { const k = n.charge; n.charge = null; release(L, n, k); return; }
    if (n.tech) { const k = n.tech; n.tech = null; cast(L, n, k); return; }
    if (b.ending) return;
    const e = enemyOf(L, n); n.target = e;
    if (!e) return;
    const dx = e.x - n.x, dz = e.z - n.z, d = Math.hypot(dx, dz), back = Math.atan2(n.z - e.z, n.x - e.x);
    n.yaw = Math.atan2(dx, dz);
    const r = R();
    if (n.hp < 35 && r < 0.2) { moveNear(L, n, e.x, e.z, back + (R() - 0.5), 150 + R() * 60, true); return; } // fall back
    if (d > 170) { if (r < 0.45) moveNear(L, n, e.x, e.z, back + (R() - 0.5) * 1.2, 80 + R() * 40, R() < 0.5); else if (r < 0.68) volley(L, n, e); else sign(L, n); return; }
    if (d < 45) { if (r < 0.45) melee(L, n, e); else if (r < 0.62) moveNear(L, n, e.x, e.z, back + (R() - 0.5) * 1.5, 90 + R() * 40, true); else if (r < 0.88) sign(L, n); else volley(L, n, e); return; }
    if (r < 0.32) sign(L, n); else if (r < 0.52) volley(L, n, e); else if (r < 0.78) melee(L, n, e); else moveNear(L, n, e.x, e.z, back + (R() < 0.5 ? 0.9 : -0.9), d, R() < 0.5);
  }
  function melee(L, n, e) {
    const a = Math.atan2(n.x - e.x, n.z - e.z), A = n.battle.arena;
    if (A.kind === "roof" && Math.hypot(e.x - n.x, e.z - n.z) > 40) { leapTo(L, n, e.x + Math.sin(a) * 12, e.y, e.z + Math.cos(a) * 12, false); }
    else dashTo(L, n, e.x + Math.sin(a) * 12, e.y, e.z + Math.cos(a) * 12, 160, P_RUN);
    n.busy = n.t0 + n.dur + 0.55; n.pending = { t: n.t0 + n.dur + 0.15, kind: "melee", target: e }; n.strikeFrom = n.t0 + n.dur;
  }
  function sign(L, n) { // the hand-sign pause before an art
    const R = L.ctx.R, aff = [["fireball", "firestream"], ["water"], ["bolt", "chidori"], ["wind"], ["spikes", "earthwall"]][n.aff];
    let k = R() < 0.24 ? (R() < 0.55 ? "clones" : "orb") : aff[Math.floor(R() * aff.length)];
    if (k === "earthwall" && n.wallCd > L.t) k = "spikes";
    wait(L, n, 0.55 + R() * 0.45, P_SIGN); n.busy = n.t0 + n.dur; n.tech = k;
    if (L.q(n) > 0.4) for (let i = 0; i < 4; i++) L.ctx.FX.emit(L.ctx.FX.glow, n.x + (R() - 0.5) * 8, n.y + FIG * 1.3, n.z + (R() - 0.5) * 8, 0, 18, 0, 0.5, 0.7, 1, 8, 20, 0.5, 1, 0, 0.6);
  }
  function volley(L, n, e) {
    const R = L.ctx.R; wait(L, n, 0.55, P_THROW); n.busy = n.t0 + n.dur; n.actT = L.t; L.techCount.shuriken++;
    const m = 3 + Math.floor(R() * 4); for (let i = 0; i < m; i++) launch(L, "star", n, e, e.x + (R() - 0.5) * 14, e.y + FIG * (0.6 + R() * 0.8), e.z + (R() - 0.5) * 14, 0.25 + Math.hypot(e.x - n.x, e.z - n.z) / 260 + i * 0.06, 4);
  }
  const hand = (n) => [n.x + Math.sin(n.yaw) * FIG * 0.6, n.y + FIG * 1.2, n.z + Math.cos(n.yaw) * FIG * 0.6];
  function cast(L, n, k) {
    const C = L.ctx, R = C.R, FX = C.FX, e = n.target && n.target.on && n.target.hp > 0 ? n.target : enemyOf(L, n); if (k !== "earthwall") L.techCount[k]++;
    if (!e) return;
    n.yaw = Math.atan2(e.x - n.x, e.z - n.z);
    const h = hand(n), d = Math.hypot(e.x - n.x, e.z - n.z), q = L.q(n);
    if (k === "fireball") { launch(L, "fire", n, e, e.x, e.y + FIG, e.z, 0.3 + d / 150, 22); wait(L, n, 0.5, P_STRIKE); }
    else if (k === "firestream") { n.stream = { until: L.t + 1.4, target: e, hitAt: L.t + 1.4 }; wait(L, n, 1.5, P_STRIKE); }
    else if (k === "water") { launch(L, "water", n, e, e.x, e.y + FIG, e.z, 0.5 + d / 120, 20); wait(L, n, 0.7, P_STRIKE); }
    else if (k === "bolt") { // a bolt called down on the target, flickering
      const bx = e.x + (R() - 0.5) * 60, bz = e.z + (R() - 0.5) * 60;
      for (let j = 0; j < 2; j++) { const o = FX.ribbon(j ? 5 : 11, 0.75, 0.85, 1, 0.45, j ? 0 : 70); if (o) { o.flick = { ax: bx, ay: e.y + 650, az: bz, bx: e.x, by: e.y + 4, bz: e.z, k: 14, amp: 70 }; FX.jag(o, bx, e.y + 650, bz, e.x, e.y + 4, e.z, 14, 70); } }
      flash(L, e.x, e.y + 40, e.z, 520, 0.8, 0.9, 1); FX.ring(e.x, e.y + 2, e.z, 10, 170, 0.6, 0.6, 0.75, 1);
      later(L, 0.08, "hit", e, n, 24, "bolt"); wait(L, n, 0.6, P_SIGN);
    }
    else if (k === "chidori" || k === "orb") { n.charge = k; wait(L, n, k === "orb" ? 1.0 : 1.1, P_CHARGE); n.busy = n.t0 + n.dur; }
    else if (k === "wind") { // a gust ring and three blades
      FX.ring(n.x, n.y + FIG, n.z, 10, 210, 0.7, 0.55, 0.75, 0.8); FX.ring(n.x, n.y + FIG * 0.8, n.z, 6, 140, 0.55, 0.45, 0.6, 0.65, 0.25);
      for (let j = -1; j <= 1; j++) launch(L, "wind", n, j ? null : e, e.x + j * 30, e.y + FIG, e.z + j * 30, 0.35 + d / 240, j ? 0 : 18);
      wait(L, n, 0.6, P_STRIKE);
    }
    else if (k === "earthwall") { raiseWall(L, n, e); }
    else if (k === "spikes") { // a line of stone spikes bursting up toward the target
      const m = 9; for (let j = 1; j <= m; j++) { const u = j / m, x = n.x + (e.x - n.x) * u, z = n.z + (e.z - n.z) * u; FX.spike(x + (R() - 0.5) * 12, z + (R() - 0.5) * 12, n.battle.arena.kind === "ground" ? n.battle.arena.y : n.y + (e.y - n.y) * u, 28 + R() * 30 + u * 20, j * 0.06); if (q > 0.4 && j % 2) dust(L, x, n.y + (e.y - n.y) * u, z, 0.6 * q); }
      later(L, m * 0.06 + 0.1, "hit", e, n, 20, "spikes"); wait(L, n, 0.8, P_STRIKE);
    }
    else if (k === "clones") { // two to four copies that rush the target and vanish
      const m = 2 + Math.floor(R() * 3); let made = 0;
      for (const c of C.clones) { if (made >= m) break; if (c.on) continue; made++;
        c.on = true; c.cloneOf = n; c.target = e; c.battle = n.battle; c.team = n.team; c.hp = 1; c.top = n.top; c.legs = n.legs; c.arms = n.arms; c.head = n.head; c.hair = n.hair; c.life = L.t + 4 + R() * 2; c.busy = 0; c.pending = null;
        const a = R() * TAU; C.place(c, n.x + Math.cos(a) * 18, n.y, n.z + Math.sin(a) * 18); c.lastMove = L.t; c.nextThink = L.t + 0.1; puff(L, c.x, c.y, c.z, 0.6); wait(L, c, 0.2, P_GUARD); }
      puff(L, n.x, n.y, n.z, 0.5); wait(L, n, 0.5, P_GUARD);
    }
  }
  function release(L, n, k) { // a charged art: dash through the target
    const e = n.target && n.target.on && n.target.hp > 0 ? n.target : enemyOf(L, n); if (!e) return;
    const a = Math.atan2(n.x - e.x, n.z - e.z);
    dashTo(L, n, e.x + Math.sin(a) * 8, e.y, e.z + Math.cos(a) * 8, 280, P_CHARGE); n.busy = n.t0 + n.dur + 0.5;
    n.trail = L.ctx.FX.ribbon(k === "orb" ? 10 : 8, k === "orb" ? 0.4 : 0.7, k === "orb" ? 0.7 : 0.85, 1, n.dur + 0.4, 34); n.trailKind = k;
    later(L, n.dur, "hit", e, n, k === "orb" ? 30 : 32, k);
  }
  function raiseWall(L, n, e) {
    const C = L.ctx, R = C.R, a = Math.atan2(e.x - n.x, e.z - n.z), x = n.x + Math.sin(a) * 34, z = n.z + Math.cos(a) * 34, y = n.battle && n.battle.arena.kind === "ground" ? n.battle.arena.y : n.y;
    const w = C.FX.wall(x, z, y, a + Math.PI / 2, 80, 52); if (w) { w.owner = n; L.techCount.earthwall++; }
    n.wallCd = L.t + 6; dust(L, x, y, z, L.q(n)); wait(L, n, 0.5, P_SIGN);
  }
  function cloneThink(L, c, done) {
    const R = L.ctx.R, t = L.t, e = c.target;
    if (t > c.life || !e || !e.on || e.hp <= 0 || c.hp <= 0) { puff(L, c.x, c.y, c.z, 0.6); c.on = false; return; }
    if (c.pending && t >= c.pending.t) { const p = c.pending; c.pending = null; hit(L, p.target, c, 5, "melee"); }
    if (!done || t < c.busy) return;
    const d = Math.hypot(e.x - c.x, e.z - c.z);
    if (d > 30) { const a = Math.atan2(c.x - e.x, c.z - e.z) + (R() - 0.5) * 1.2; if (R() < 0.4) leapTo(L, c, e.x + Math.sin(a) * 12, e.y, e.z + Math.cos(a) * 12, false); else dashTo(L, c, e.x + Math.sin(a) * 12, e.y, e.z + Math.cos(a) * 12, 150, P_RUN); c.pending = { t: c.t0 + c.dur + 0.1, target: e }; c.busy = c.t0 + c.dur + 0.4; c.strikeFrom = c.t0 + c.dur; }
    else { wait(L, c, 0.5, P_STRIKE); c.yaw = Math.atan2(e.x - c.x, e.z - c.z); c.pending = { t: t + 0.15, target: e }; }
  }
  /** Resolve a blow: the target may swap with a log, dodge, raise a wall, or take it (knockback, maybe down). */
  function hit(L, e, from, dmg, kind) {
    const C = L.ctx, R = C.R, FX = C.FX;
    if (!e || !e.on || e.hp <= 0) return false;
    if (e.role === ROLE.CLONE) { puff(L, e.x, e.y, e.z, 0.6); e.on = false; return true; }
    if (e.role !== ROLE.FIGHT) return false;
    if (from && Math.hypot(from.x - e.x, from.z - e.z) > 60 && kind === "melee") return false; // it moved away
    const r = R();
    if (e.swapCd < L.t && r < 0.16) { // the log swap: smoke, a log where they stood, and they appear behind the attacker
      L.techCount.logswap++; e.swapCd = L.t + 8;
      puff(L, e.x, e.y, e.z, 1); FX.log(e.x, e.y + FIG * 0.9, e.z, e.yaw); FX.logs[FX.logs.length - 1] && (FX.logs[FX.logs.length - 1].floor = e.y);
      const a = from ? Math.atan2(from.x - e.x, from.z - e.z) : R() * TAU, A = e.battle.arena;
      let x = from ? from.x + Math.sin(a) * 30 : e.x, z = from ? from.z + Math.cos(a) * 30 : e.z, y = from ? from.y : e.y;
      if (A.kind === "roof") { const p = arenaPoint(L, A, Math.atan2(z - A.z, x - A.x), Math.hypot(x - A.x, z - A.z)); x = p[0]; y = p[1]; z = p[2]; }
      C.place(e, x, y, z); puff(L, x, y, z, 0.8); wait(L, e, 0.4, P_GUARD); e.busy = L.t + 0.4; e.pending = null; e.charge = null; e.tech = null; return false;
    }
    if (kind !== "melee" && e.wallCd < L.t && r < 0.24 && e.t0 + e.dur <= L.t && from) { raiseWall(L, e, from); return false; }
    if (r < 0.32 && e.t0 + e.dur <= L.t) { const a = (from ? Math.atan2(e.x - from.x, e.z - from.z) : 0) + (R() < 0.5 ? 1.3 : -1.3); moveNear(L, e, e.x, e.z, Math.PI / 2 - a, 40, true); return false; } // dodged
    e.hp -= dmg; e.charge = null; e.tech = null; e.stream = null;
    if (e.hp <= 0) { e.hp = 0; e.pose = P_DOWN; setLeg(L, e, K_WAIT, e.x, e.y, e.z, 30); e.downT = L.t; e.pending = null; dust(L, e.x, e.y, e.z, L.q(e)); return true; }
    const a = from ? Math.atan2(e.x - from.x, e.z - from.z) : e.yaw + Math.PI, kb = kind === "melee" ? 18 : 34, A = e.battle.arena;
    if (A.kind === "ground") { let x = e.x + Math.sin(a) * kb, z = e.z + Math.cos(a) * kb; const dx = x - A.x, dz = z - A.z, dd = Math.hypot(dx, dz); if (dd > A.r - 8) { x = A.x + dx / dd * (A.r - 8); z = A.z + dz / dd * (A.r - 8); } dashTo(L, e, x, e.y, z, 110, P_HIT); }
    else wait(L, e, 0.45, P_HIT);
    e.yaw = a + Math.PI; e.busy = L.t + 0.55;
    return true;
  }
  function later(L, dt, type, a, b, dmg, kind) { (L.events || (L.events = [])).push({ t: L.t + dt, type, a, b, dmg, kind }); }

  /* ---- projectiles ---- */
  function launch(L, kind, from, target, tx, ty, tz, dur, dmg) {
    const P = L.proj || (L.proj = []);
    let p = null; for (const o of P) if (!o.on) { p = o; break; }
    if (!p) { if (P.length >= 140) return null; p = {}; P.push(p); }
    const h = hand(from);
    p.on = true; p.kind = kind; p.sx = h[0]; p.sy = h[1]; p.sz = h[2]; p.tx = tx; p.ty = ty; p.tz = tz; p.t0 = L.t; p.dur = dur; p.from = from; p.target = target; p.dmg = dmg; p.x = h[0]; p.y = h[1]; p.z = h[2]; p.side = Math.random() < 0.5 ? -1 : 1;
    p.rib = null; p.star = null; p.emitT = 0;
    const FX = L.ctx.FX;
    if (kind === "water") { p.rib = FX.ribbon(26, 0.25, 0.6, 1, dur + 0.6, 70); if (p.rib) p.rib.a = 1; }
    if (kind === "star" || kind === "kunai") { p.star = { x: p.x, y: p.y, z: p.z, spin: 0, done: false }; if (!FX.star(p.star)) p.star = null; }
    return p;
  }
  function updateProjectiles(L, dt, render) {
    const P = L.proj; if (!P) return;
    const FX = L.ctx.FX, R = L.ctx.R;
    for (const p of P) {
      if (!p.on) continue;
      const u = Math.min(1, (L.t - p.t0) / p.dur);
      if (p.target && p.target.on && p.target.hp > 0) { const k = Math.min(1, dt * 2.5); p.tx += (p.target.x - p.tx) * k; p.tz += (p.target.z - p.tz) * k; p.ty += (p.target.y + FIG - p.ty) * k; }
      const arc = p.kind === "star" || p.kind === "kunai" ? 6 : p.kind === "water" ? 40 : 14;
      let x = p.sx + (p.tx - p.sx) * u, y = p.sy + (p.ty - p.sy) * u + arc * 4 * u * (1 - u), z = p.sz + (p.tz - p.sz) * u;
      if (p.kind === "water" || p.kind === "wind") { const dx = p.tx - p.sx, dz = p.tz - p.sz, l = Math.hypot(dx, dz) || 1, w = Math.sin(u * Math.PI * (p.kind === "water" ? 3 : 1)) * (p.kind === "water" ? 34 : 22) * p.side * (1 - u * 0.6); x += (-dz / l) * w; z += (dx / l) * w; }
      const vx = (x - p.x) / Math.max(dt, 1e-3), vz = (z - p.z) / Math.max(dt, 1e-3);
      p.x = x; p.y = y; p.z = z;
      // earth walls stop what flies into them
      let blocked = false;
      for (const w of FX.walls) { if (w.owner === p.from || w.age > w.life - 0.5) continue; const c = Math.cos(w.yaw), s = Math.sin(w.yaw), dx = x - w.x, dz = z - w.z, along = dx * s + dz * c, across = dx * c - dz * s; if (Math.abs(along) < 9 && Math.abs(across) < w.w / 2 && y < w.y + w.h) { blocked = true; break; } }
      const q = render ? L.qAt(x, z, y) : 0;
      if (render) {
        if (p.star) { p.star.x = x; p.star.y = y; p.star.z = z; p.star.spin += dt * 30; }
        if (p.kind === "fire") { if (q > 0) { FX.emit(FX.glow, x, y, z, 0, 0, 0, 1, 0.55, 0.15, 60, 30, 0.08, 0, 0, 1); for (let i = 0; i < 3 * q; i++) FX.emit(FX.glow, x + (R() - 0.5) * 10, y + (R() - 0.5) * 10, z + (R() - 0.5) * 10, -vx * 0.1, 10, -vz * 0.1, 1, 0.4 + R() * 0.3, 0.1, 34, 12, 0.35, 1, -20, 0.9); } else if (q === 0) FX.emit(FX.glow, x, y, z, 0, 0, 0, 1, 0.5, 0.15, 140, 140, 0.06, 0, 0, 1); }
        else if (p.kind === "water") { FX.rpush(p.rib, x, y, z); if (q > 0) { FX.emit(FX.glow, x, y, z, 0, 0, 0, 0.4, 0.75, 1, 46, 30, 0.08, 0, 0, 1); if (R() < q) FX.emit(FX.smoke, x, y, z, (R() - 0.5) * 30, -10, (R() - 0.5) * 30, 0.85, 0.93, 1, 10, 26, 0.6, 1, 40, 0.7); } }
        else if (p.kind === "wind") { if (q > 0) { const dx = p.tx - p.sx, dz = p.tz - p.sz, l = Math.hypot(dx, dz) || 1, o = FX.ribbon(9, 0.6, 0.85, 0.9, 0.06, 26); if (o) for (let i = -3; i <= 3; i++) { const b = i / 3; FX.rpush(o, x + (-dz / l) * b * 26 - (dx / l) * b * b * 12, y + b * 4, z + (dx / l) * b * 26 - (dz / l) * b * b * 12); } } }
        else if (p.kind === "star" && q > 0.4) { if (R() < 0.5) { const o = FX.ribbon(2.2, 0.55, 0.55, 0.6, 0.05); if (o) { FX.rpush(o, x - vx * 0.03, y, z - vz * 0.03); FX.rpush(o, x, y, z); } } }
      }
      if (blocked || u >= 1) {
        p.on = false; if (p.star) p.star.done = true;
        if (p.rib) p.rib.life = Math.min(p.rib.life, p.rib.age + 0.4);
        impact(L, p.kind, x, y, z, q, render);
        if (!blocked && p.target && p.dmg) { const e = p.target; if (Math.hypot(e.x - x, e.z - z) < 34 && Math.abs(e.y + FIG - y) < 40) hit(L, e, p.from, p.dmg, p.kind); }
      }
    }
  }
  function flash(L, x, y, z, size, r, g, b) { const FX = L.ctx.FX; FX.emit(FX.glow, x, y, z, 0, 0, 0, r, g, b, size, size * 1.3, 0.3, 0, 0, 1); }
  function puff(L, x, y, z, s) { const FX = L.ctx.FX, R = L.ctx.R, q = L.qAt(x, z, y); if (q <= 0) return; const m = Math.ceil(9 * q * s); for (let i = 0; i < m; i++) FX.emit(FX.smoke, x + (R() - 0.5) * 14 * s, y + FIG * (0.4 + R()), z + (R() - 0.5) * 14 * s, (R() - 0.5) * 40 * s, 10 + R() * 20, (R() - 0.5) * 40 * s, 0.92, 0.92, 0.9, 16 * s, 46 * s, 0.9 + R() * 0.5, 2, 0, 0.85); }
  function dust(L, x, y, z, q) { const FX = L.ctx.FX, R = L.ctx.R; for (let i = 0; i < 6 * q; i++) FX.emit(FX.smoke, x + (R() - 0.5) * 30, y + 3, z + (R() - 0.5) * 30, (R() - 0.5) * 50, 14 + R() * 20, (R() - 0.5) * 50, 0.6, 0.5, 0.38, 22, 70, 1.6 + R(), 1.2, 0, 0.75); }
  function impact(L, kind, x, y, z, q, render) {
    if (!render) return;
    const FX = L.ctx.FX, R = L.ctx.R;
    if (q < 0) return;
    if (kind === "fire") { // a fireball: a burst, a flash, a shockwave, a glow on the ground, smoke
      flash(L, x, y, z, 380, 1, 0.6, 0.2); FX.ring(x, y - FIG + 2, z, 12, 170, 0.75, 1, 0.55, 0.2); FX.pool(x, y - FIG + 1, z, 150, 1.2, 1, 0.5, 0.15);
      for (let i = 0; i < 26 * q; i++) { const a = R() * TAU, e = R() * 1.2, s = 70 + R() * 120; FX.emit(FX.glow, x, y, z, Math.cos(a) * Math.cos(e) * s, Math.sin(e) * s, Math.sin(a) * Math.cos(e) * s, 1, 0.35 + R() * 0.4, 0.08, 50 + R() * 40, 20, 0.6 + R() * 0.4, 2, 20, 1); }
      for (let i = 0; i < 9 * q; i++) FX.emit(FX.smoke, x + (R() - 0.5) * 40, y + R() * 30, z + (R() - 0.5) * 40, (R() - 0.5) * 20, 20 + R() * 25, (R() - 0.5) * 20, 0.28, 0.26, 0.25, 40, 120, 2.4 + R(), 0.6, 0, 0.8);
    } else if (kind === "water") {
      flash(L, x, y, z, 300, 0.4, 0.7, 1); FX.ring(x, y - FIG + 2, z, 12, 150, 0.8, 0.4, 0.75, 1);
      for (let i = 0; i < 26 * q; i++) { const a = R() * TAU, s = 40 + R() * 90; FX.emit(FX.smoke, x, y, z, Math.cos(a) * s, 60 + R() * 90, Math.sin(a) * s, 0.8, 0.9, 1, 12, 36, 1 + R() * 0.6, 0.5, 120, 0.85); }
    } else if (kind === "wind") { FX.ring(x, y - FIG + 3, z, 8, 90, 0.5, 0.5, 0.7, 0.7); if (q > 0) dust(L, x, y - FIG, z, q); }
    else if (kind === "star" || kind === "kunai") { if (q > 0.4) FX.emit(FX.glow, x, y, z, 0, 0, 0, 1, 0.9, 0.6, 6, 14, 0.12, 0, 0, 1); }
  }

  /* ---- per frame ---- */
  const _fr = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere(new THREE.Vector3(), 14);
  const _mr = new THREE.Matrix4(), _mh = new THREE.Matrix4(), _ml = new THREE.Matrix4(), _mo = new THREE.Matrix4(), _mq = new THREE.Matrix4();
  const _q2 = new THREE.Quaternion(), _e2 = new THREE.Euler(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
  const LOD_NEAR = 600, LOD_MID = 3000, LOD_FAR = 8000;
  function lifeUpdate(L, cam, dt, render) {
    const C = L.ctx, FX = C.FX, ox = site.x, oz = site.z, cp = cam.position, cx = cp.x - ox, cz = cp.z - oz, cy = cp.y;
    L.t += dt; L.frame++; L.cx = cx; L.cy = cy; L.cz = cz;
    const camFar = Math.hypot(cx, cz) > 7400 + LOD_FAR;
    if (camFar) { // beyond 8 km of the town's edge nothing ticks and nothing is drawn
      if (!L.parked) { L.parked = true; for (const k in L.IM) L.IM[k].count = 0; L.MID.count = 0; L.FAR.geometry.setDrawRange(0, 0); }
      if (FX.live) FX.update(dt, cam, _v1.set(cx, cy, cz));
      return;
    }
    L.parked = false;
    // battles: keep 4-7 going, retire finished ones
    if (L.t >= (L.nextB || 0)) {
      L.nextB = L.t + 0.5;
      let on = 0;
      for (const b of L.battles) { if (!b.on) continue;
        const alive = [b.teams[0].some((f) => f.on && f.hp > 0 && f.battle === b), b.teams[1].some((f) => f.on && f.hp > 0 && f.battle === b)];
        if (!b.ending && (!alive[0] || !alive[1] || L.t - b.t0 > 75)) { b.ending = L.t; }
        if (b.ending) {
          for (const f of b.teams[0].concat(b.teams[1])) { if (!f.on || f.battle !== b || f.exiting) continue;
            if (f.hp <= 0) { if (L.t - b.ending > 2.5) { puff(L, f.x, f.y, f.z, 0.8); f.on = false; } }
            else if (L.t - b.ending > 1.2 && f.t0 + f.dur <= L.t) { f.exiting = true; const a = C.R() * TAU; C.D.roofNear(f.x + Math.cos(a) * 300, f.z + Math.sin(a) * 300, 0, 200, _tmpA, 6); const j = _tmpA.length ? _tmpA[0] : -1; if (j >= 0) leapTo(L, f, C.D.roofs[j * 4], C.D.roofs[j * 4 + 1], C.D.roofs[j * 4 + 2], true); else wait(L, f, 0.3, P_STAND); } }
          if (!b.teams[0].concat(b.teams[1]).some((f) => f.on && f.battle === b)) b.on = false;
        }
        if (b.on && !b.ending) on++;
      }
      if (L.battles.length > 40) L.battles = L.battles.filter((b) => b.on);
      for (let k = 0; k < 2 && on < 7 && (on < 5 || L.t >= (L.nextStart || 0)); k++) { if (!startBattle(L, cx, cz)) break; on++; L.nextStart = L.t + 2 + C.R() * 4; }
      L.active = on; if (L.t > 6) L.minActive = Math.min(L.minActive == null ? 99 : L.minActive, on);
    }
    // timed events
    if (L.events) for (let i = L.events.length - 1; i >= 0; i--) { const ev = L.events[i]; if (L.t < ev.t) continue; L.events.splice(i, 1);
      if (ev.type === "hit") { const e = ev.a, x = e.x, y = e.y + FIG, z = e.z, done = hit(L, e, ev.b, ev.dmg, ev.kind), q = L.qAt(x, z, y);
        if (render && q >= 0) { if (ev.kind === "bolt" || ev.kind === "chidori") { flash(L, x, y, z, 460, 0.75, 0.85, 1); C.FX.ring(x, y - FIG + 2, z, 10, 160, 0.6, 0.6, 0.75, 1); for (let k = 0; k < 14 * q; k++) { const a = C.R() * TAU, s = 60 + C.R() * 140; FX.emit(FX.glow, x, y, z, Math.cos(a) * s, (C.R() - 0.2) * s, Math.sin(a) * s, 0.7, 0.85, 1, 10, 4, 0.4, 2, 60, 1); } }
          else if (ev.kind === "orb") { flash(L, x, y, z, 420, 0.4, 0.7, 1); C.FX.ring(x, y - FIG + 2, z, 14, 200, 0.8, 0.35, 0.6, 1); C.FX.pool(x, y - FIG + 1, z, 130, 1.0, 0.3, 0.55, 1); for (let k = 0; k < 22 * q; k++) { const a = C.R() * TAU, s = 30 + C.R() * 60; FX.emit(FX.glow, x + Math.cos(a) * 10, y, z + Math.sin(a) * 10, Math.cos(a) * s, (C.R() - 0.3) * s, Math.sin(a) * s, 0.35, 0.65, 1, 70, 140, 0.7, 2, 0, 0.9); } dust(L, x, y - FIG, z, q); }
          else if (ev.kind === "spikes" || ev.kind === "firestream") { if (ev.kind === "firestream") { flash(L, x, y, z, 300, 1, 0.5, 0.15); C.FX.pool(x, y - FIG + 1, z, 120, 1, 1, 0.45, 0.12); } else dust(L, x, y - FIG, z, Math.max(0.3, q)); } }
        if (!done && ev.b && ev.b.trail) ev.b.trail = null; } }
    // projectiles
    updateProjectiles(L, dt, render);
    // the villagers
    if (render) { _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_pm); FX.setScale(RJ.renderer ? RJ.renderer.domElement.height : 720, cam.fov || 60); }
    let nNear = 0, nMid = 0, nFar = 0, maxStuck = 0;
    const IM = L.IM, farP = L.FAR.geometry.attributes.position.array, farC = L.FAR.geometry.attributes.color.array, counts = L.tierCount || (L.tierCount = [0, 0, 0, 0]);
    counts[0] = counts[1] = counts[2] = counts[3] = 0;
    for (const n of L.npcs) {
      if (!n.on) continue;
      const d0 = Math.hypot(n.x - cx, n.z - cz, n.y - cy);
      if (d0 > LOD_FAR) { n.tier = 3; counts[3]++; continue; } // beyond 8 km: frozen, not drawn
      if (L.t >= (n.nextThink || 0)) { n.nextThink = L.t + 0.12 + (n.id % 7) * 0.006; lifeThink(L, n); if (!n.on) continue; }
      // position along the current leg
      const u0 = (L.t - n.t0) / n.dur, u = u0 < 0 ? 0 : u0 > 1 ? 1 : u0;
      n.x = n.ax + (n.bx - n.ax) * u; n.z = n.az + (n.bz - n.az) * u; n.y = n.ay + (n.by - n.ay) * u + (n.k === K_LEAP ? n.arc * 4 * u * (1 - u) : 0); n.u = u;
      // stuck: a mover whose leg ended without a new one (intentional waits count as legs)
      if (u0 > 1 && n.role !== ROLE.CHAT && n.role !== ROLE.TRAIN && !(n.hp <= 0) && !n.exiting) { const s = L.t - n.t0 - n.dur; if (s > maxStuck) { maxStuck = s; L.stuckWho = n; } }
      if (n.y < C.D.GY - 30 && n.hp > 0) L.below++;
      // charged arts and streams (per frame)
      if (render && n.role === ROLE.FIGHT) fighterFx(L, n, dt);
      if (!render) continue;
      const d = d0, tier = d < LOD_NEAR ? 0 : d < LOD_MID ? 1 : 2;
      n.tier = tier; counts[tier]++;
      const boost = tier === 0 ? 1 : Math.min(2.4, Math.max(1, d / 850));
      _sph.center.set(n.x + ox, n.y + FIG * boost, n.z + oz); _sph.radius = FIG * 1.6 * boost + 4;
      if (!_fr.intersectsSphere(_sph)) continue;
      n.ph += dt * (n.pose === P_RUN || n.pose === P_CHARGE ? 13 : n.pose === P_WALK ? 7 : n.pose === P_CLIMB ? 9 : 2);
      if (tier === 0 && nNear < IM.torso.instanceMatrix.count) { rig(L, n, nNear); nNear++; }
      else if (tier <= 1) { silhouette(L, n, nMid, boost); nMid++; }
      else { const k = nFar * 3; farP[k] = n.x; farP[k + 1] = n.y + FIG; farP[k + 2] = n.z; farC[k] = Math.min(1, n.top[0] * 1.3 + 0.1); farC[k + 1] = Math.min(1, n.top[1] * 1.3 + 0.1); farC[k + 2] = Math.min(1, n.top[2] * 1.3 + 0.1); nFar++; }
    }
    L.maxStuck = Math.max(L.maxStuck, maxStuck); L.curStuck = maxStuck;
    if (render) {
      for (const k in IM) { const m = IM[k], c = k === "leg" || k === "arm" ? nNear * 2 : nNear; m.count = c; if (c) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
      L.MID.count = nMid; if (nMid) { L.MID.instanceMatrix.needsUpdate = true; L.MID.instanceColor.needsUpdate = true; }
      L.FAR.geometry.setDrawRange(0, nFar); if (nFar) { L.FAR.geometry.attributes.position.needsUpdate = true; L.FAR.geometry.attributes.color.needsUpdate = true; }
      FX.update(dt, cam, _v1.set(cx, cy, cz));
      // flickering bolts re-jag every frame
      for (const o of FX.ribbons) if (o.flick) { const f = o.flick; if (C.R() < 0.5) FX.jag(o, f.ax, f.ay, f.az, f.bx, f.by, f.bz, f.k, f.amp); }
    } else FX.update(dt, cam, _v1.set(cx, cy, cz)); // logic-only steps still age the effects
  }
  const AURA = [[1, 0.45, 0.12], [0.3, 0.6, 1], [0.75, 0.85, 1], [0.45, 0.95, 0.6], [0.9, 0.7, 0.3]];
  function fighterFx(L, n, dt) {
    const FX = L.ctx.FX, R = L.ctx.R, q = L.q(n);
    // a coloured chakra aura on every fighter still standing: battles read from altitude as knots of moving light
    if (n.hp > 0 && q >= 0 && !n.exiting) { const c = AURA[n.aff]; FX.emit(FX.glow, n.x, n.y + FIG, n.z, 0, 0, 0, c[0], c[1], c[2], q > 0.4 ? 26 : q > 0 ? 60 : 110, q > 0.4 ? 20 : 50, 0.05, 0, 0, q > 0 ? 0.55 : 0.8);
      if (n.k === K_DASH && n.u < 1 && q > 0 && R() < 0.5) FX.emit(FX.smoke, n.x, n.y + 2, n.z, (R() - 0.5) * 20, 8 + R() * 10, (R() - 0.5) * 20, 0.62, 0.54, 0.42, 12, 40, 1 + R() * 0.6, 1.5, 0, 0.6); }
    if (n.pose === P_CHARGE && L.t < n.busy && q >= 0) {
      const h = hand(n), k = n.charge || n.trailKind;
      if (k === "orb" || n.trailKind === "orb") { // a spinning sphere of force in the hand
        FX.emit(FX.glow, h[0], h[1], h[2], 0, 0, 0, 0.35, 0.65, 1, 30, 26, 0.06, 0, 0, 1);
        if (q > 0) for (let i = 0; i < 3; i++) { const a = L.t * 14 + i * 2.1; FX.emit(FX.glow, h[0] + Math.cos(a) * 9, h[1] + Math.sin(a * 1.3) * 6, h[2] + Math.sin(a) * 9, 0, 0, 0, 0.6, 0.85, 1, 8, 4, 0.12, 0, 0, 1); }
      } else { // crackling lightning round the hand
        FX.emit(FX.glow, h[0], h[1], h[2], 0, 0, 0, 0.7, 0.85, 1, 34, 24, 0.06, 0, 0, 1);
        if (q > 0 && R() < 0.8) { const o = FX.ribbon(2.5, 0.75, 0.9, 1, 0.07, 9); if (o) FX.jag(o, h[0], h[1], h[2], h[0] + (R() - 0.5) * 50, h[1] + (R() - 0.5) * 30, h[2] + (R() - 0.5) * 50, 5, 9); }
      }
      if (n.trail) FX.rpush(n.trail, h[0], h[1], h[2]);
    } else if (n.trail && L.t > n.t0 + n.dur) n.trail = null;
    if (n.stream) {
      const s = n.stream, e = s.target;
      if (L.t >= s.until || !e.on) { if (e.on) later(L, 0, "hit", e, n, 26, "firestream"); n.stream = null; return; }
      if (q < 0) return;
      const h = hand(n), dx = e.x - h[0], dy = e.y + FIG - h[1], dz = e.z - h[2], l = Math.hypot(dx, dy, dz) || 1, sp = 240, life = l / sp;
      const m = q > 0 ? 6 * q : 1;
      for (let i = 0; i < m; i++) FX.emit(FX.glow, h[0], h[1], h[2], (dx / l) * sp + (R() - 0.5) * 40, (dy / l) * sp + (R() - 0.5) * 30, (dz / l) * sp + (R() - 0.5) * 40, 1, 0.45 + R() * 0.35, 0.1, 16, q > 0 ? 80 : 160, life, 0, -10, 0.9);
    }
  }
  /** The near tier: six instanced parts posed by a tiny rig. */
  function rig(L, n, i) {
    const IM = L.IM, t = L.t, s = Math.sin(n.ph), c2 = Math.cos(n.ph);
    let lean = 0, lL = 0, lR = 0, aL = 0.05, aR = 0.05, sL = 0.1, sR = -0.1, yo = 0, pitch = 0, head = 0;
    switch (n.k === K_LEAP && n.u < 1 ? P_LEAP : n.pose) {
      case P_WALK: lL = 0.5 * s; lR = -0.5 * s; aL = -0.4 * s; aR = 0.4 * s; lean = 0.05; break;
      case P_RUN: lean = 0.55; lL = 0.95 * s; lR = -0.95 * s; aL = 1.25; aR = 1.25; sL = 0.2; sR = -0.2; break;
      case P_LEAP: lean = 0.35; lL = -1.1; lR = 0.45; aL = 1.0; aR = 1.15; sL = 0.35; sR = -0.35; if (n.flip) pitch = n.u * TAU; break;
      case P_GUARD: lean = 0.22; lL = -0.4; lR = 0.35; aL = -0.9; aR = -0.5; sL = -0.2; sR = 0.2; break;
      case P_STRIKE: { const k = Math.floor(t * 8) % 2; lean = 0.35; lL = -0.55; lR = 0.5; aL = k ? -1.6 : 0.3; aR = k ? 0.3 : -1.6; break; }
      case P_SIGN: lean = 0.05; aL = -1.25 + 0.15 * Math.sin(t * 30); aR = -1.25 + 0.15 * Math.cos(t * 30); sL = -0.5; sR = 0.5; lL = -0.15; lR = 0.15; break;
      case P_THROW: { const u = Math.min(1, (t - (n.actT || 0)) / 0.35); lean = 0.2; lL = -0.35; lR = 0.35; aR = 2.6 - 3.8 * u; aL = -0.6; break; }
      case P_HIT: lean = -0.45; aL = -0.5; aR = -0.3; sL = 0.6; sR = -0.6; lL = -0.3; lR = 0.2; break;
      case P_DOWN: lean = -1.5; yo = -0.86 * FIG; lL = -1.5; lR = -1.4; aL = 2.6; aR = 2.8; break;
      case P_CLIMB: lean = -0.1; aL = -2.7 + 0.4 * s; aR = -2.7 - 0.4 * s; lL = -0.8 + 0.5 * s; lR = -0.8 - 0.5 * s; break;
      case P_CHAT: aR = -0.7 + 0.35 * Math.sin(n.ph * 3); aL = 0.05; sR = -0.35; head = 0.2 * Math.sin(n.ph * 0.7); break;
      case P_CHARGE: lean = 0.4; lL = -0.6; lR = 0.55; aR = -1.45; aL = -1.15; sL = -0.35; sR = 0.1; break;
      case P_CROUCH: lean = 0.6; lL = -0.75; lR = -0.75; yo = -0.28 * FIG; aL = 0.5; aR = 0.5; break;
      default: aL = 0.06 + 0.03 * Math.sin(n.ph); aR = 0.06 - 0.03 * Math.sin(n.ph);
    }
    // root: feet, facing yaw; flips spin round the waist
    _e2.set(pitch, n.yaw, 0, "YXZ"); _q2.setFromEuler(_e2);
    _v1.set(n.x, n.y + yo, n.z);
    if (pitch) { const cH = 0.9 * FIG; _v2.set(0, cH, 0).applyQuaternion(_q2); _v1.y += cH - _v2.y; _v1.x -= _v2.x; _v1.z -= _v2.z; }
    _mr.compose(_v1, _q2, _v2.set(1, 1, 1));
    // hip
    _ml.makeRotationX(lean); _ml.setPosition(0, 0.92 * FIG, 0); _mh.multiplyMatrices(_mr, _ml);
    IM.torso.setMatrixAt(i, _mh); IM.torso.setColorAt(i, _c3(n.top));
    _ml.makeRotationY(head); _ml.setPosition(0, 0.63 * FIG, 0); _mo.multiplyMatrices(_mh, _ml); IM.head.setMatrixAt(i, _mo); IM.head.setColorAt(i, _c3(n.head));
    _ml.makeTranslation(0, 0.29 * FIG, -0.01 * FIG); _mq.multiplyMatrices(_mo, _ml); IM.hair.setMatrixAt(i, _mq); IM.hair.setColorAt(i, _c3(n.hair));
    for (let k = 0; k < 2; k++) {
      const sd = k ? 1 : -1;
      _ml.makeRotationX(k ? lR : lL); _ml.setPosition(sd * 0.11 * FIG, 0.92 * FIG, 0); _mo.multiplyMatrices(_mr, _ml); IM.leg.setMatrixAt(i * 2 + k, _mo); IM.leg.setColorAt(i * 2 + k, _c3(n.legs));
      _e2.set(k ? aR : aL, 0, k ? sR : sL, "ZYX"); _ml.makeRotationFromEuler(_e2); _ml.setPosition(sd * 0.3 * FIG, 0.56 * FIG, 0); _mo.multiplyMatrices(_mh, _ml); IM.arm.setMatrixAt(i * 2 + k, _mo); IM.arm.setColorAt(i * 2 + k, _c3(n.arms));
    }
  }
  const _cc = new THREE.Color(); const _c3 = (a) => _cc.setRGB(a[0], a[1], a[2]);
  /** The medium tier: one silhouette, leaning into runs and leaps, lying down when beaten. */
  function silhouette(L, n, i, boost) {
    const leap = n.k === K_LEAP && n.u < 1, down = n.pose === P_DOWN;
    const pitch = down ? -1.45 : leap ? (n.flip ? n.u * TAU : 0.4) : n.pose === P_RUN || n.pose === P_CHARGE ? 0.5 : n.pose === P_HIT ? -0.4 : 0;
    _e2.set(pitch, n.yaw, 0, "YXZ"); _q2.setFromEuler(_e2);
    const sc = FIG / FIG * boost; _mr.compose(_v1.set(n.x, n.y + (down ? 0.3 * FIG : 0), n.z), _q2, _v2.set(sc, leap ? sc * 0.85 : sc, sc));
    L.MID.setMatrixAt(i, _mr); L.MID.setColorAt(i, _c3(n.top));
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
    const alt = Math.max(0, p.y - GY), near = 4200 + alt * 1.5, far = night > 0.15 ? 26000 : 11000 + alt * 2;
    for (const s of T.sectors) {
      const d = Math.hypot(p.x - s.x, p.z - s.z);
      if (s.d) s.d.visible = d < near;
      if (s.sg) s.sg.visible = d < near * 0.8;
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
    if (T.life) lifeUpdate(T.life, cam, dt, true);
  }
  /** Test hook: run the villagers' logic for a while without drawing (steps of dt seconds), seen from cam. */
  V.lifeSim = function (sec, step, cam) { if (!T.life) return null; const st = step || 0.1; for (let t = 0; t < sec; t += st) lifeUpdate(T.life, cam || RJ.camera, st, false); return V.lifeReport(); };
  /** Test hook: make a standing fighter with a live opponent use a given art now; returns where it happens. */
  V.lifeCast = function (kind, who) {
    const L = T.life; if (!L) return null;
    const ok = (f) => f && f.on && f.role === ROLE.FIGHT && f.hp > 0 && !f.exiting && f.battle && !f.battle.ending && f.battle.teams[1 - f.team].some((e) => e.on && e.hp > 0);
    const n = ok(who) ? who : L.npcs.find(ok);
    if (!n) return null;
    const e = n.battle.teams[1 - n.team].find((f) => f.on && f.hp > 0); n.target = e; n.busy = 0; n.pending = null;
    if (kind === "logswap") { e.swapCd = 0; const r = L.ctx.R; L.ctx.R = () => 0.01; hit(L, e, n, 1, "melee"); L.ctx.R = r; }
    else if (kind === "shuriken") volley(L, n, e);
    else cast(L, n, kind);
    return { x: n.x + site.x, y: n.y, z: n.z + site.z, tx: e.x + site.x, ty: e.y, tz: e.z + site.z };
  };
  V.lifeReport = function () {
    const L = T.life; if (!L) return null;
    const by = {}; for (const n of L.npcs) if (n.on) { const k = ROLE_NAMES[n.role]; by[k] = (by[k] || 0) + 1; }
    return { roles: by, battles: L.battles.filter((b) => b.on && !b.ending).length, minBattles: L.minActive, battlesTotal: L.battleSeq || 0, techs: L.techCount, watchdog: L.watchdog, maxStuck: +L.maxStuck.toFixed(2), stuckWho: L.stuckWho ? ROLE_NAMES[L.stuckWho.role] + "/" + L.stuckWho.pose : null, curStuck: +(L.curStuck || 0).toFixed(2), below: L.below, tiers: L.tierCount, fx: { glow: L.fx.glow.n, smoke: L.fx.smoke.n, ribbons: L.fx.ribbons.length, rings: L.fx.rings.length }, stats: L.stats, t: +L.t.toFixed(1) };
  };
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

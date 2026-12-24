/* Ridgeline Jets — the far realms: Everest base camp and summit, and the fantasy destinations.
 * Terrain for each realm is shaped in terrain-gen.js (fixed zones, so every machine builds the same
 * world); this file builds the structures on it at full scale and registers them with the atlas
 * (discovery, radar markers, collision). Each realm culls itself by distance and, where it is big
 * enough to see from far away, leaves a simple silhouette on the far-horizon layer. */
(function (RJ) {
  "use strict";
  const R = (RJ.realms = {});
  const V3 = RJ.V3, TAU = Math.PI * 2;
  const W = () => RJ.world;
  const U = () => RJ.castle.util;
  const G = (x, z) => RJ.world.gen.height(x, z);
  const std = (color, rough = 0.85, metal = 0, extra) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough, metalness: metal }, extra || {}));
  const nightK = () => RJ.clamp(1 - RJ.smooth(-3, 10, RJ.world.sunElev), 0, 1);
  const rng = (seed) => RJ.world.gen.mulberry32(seed >>> 0);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V3(), _p = V3(), _e = new THREE.Euler();

  R.DEFS = [
    { id: "everest", name: "Mount Everest", sub: "8,848.86 m: the roof of the world", icon: "peak", r: 22000, xp: 500 },
    { id: "citadel", name: "Huefold, the Dyers' City", sub: "A crescent of coloured terraces, round vats and a loom to fly through", icon: "castle", r: 7000, xp: 400 },
    { id: "darktower", name: "Cindermere Glassworks", sub: "Bottle-shaped kilns round a flower of coloured glass", icon: "tower", r: 8000, xp: 400 },
    { id: "firemount", name: "Mount Ashmantle", sub: "A lake of lava in a wide crater, with hot springs at its foot", icon: "volcano", r: 11000, xp: 400 },
    { id: "elfvale", name: "Millrace Gorge", sub: "Giant waterwheels and a water organ between thousand-metre waterfalls", icon: "tree", r: 5000, xp: 400 },
    { id: "skybridge", name: "The Sky Bridge", sub: "A mountain hamlet on the back of a thousand-metre stone arch", icon: "arch", r: 7000, xp: 400 },
    { id: "monastery", name: "Cliffside Monastery", sub: "Temples clinging to a sheer stone pillar", icon: "pagoda", r: 4500, xp: 400 },
    { id: "skyfortress", name: "The Sky Fortress", sub: "A star-shaped fort hung from eight lift cells above the clouds", icon: "island", r: 9000, xp: 500 },
    { id: "observatory", name: "The Mountain Observatory", sub: "A giant radio telescope above the clouds", icon: "dish", r: 6000, xp: 400 },
    { id: "redwoods", name: "The Giant Redwoods", sub: "Trees 180 metres tall, with a walk through their crowns", icon: "tree", r: 7000, xp: 400 },
    { id: "icefortress", name: "The Ice Fortress", sub: "A ring fort sawn from lake ice, with the longest slide in the world", icon: "ice", r: 7000, xp: 400 },
    { id: "bikini", name: "Kelpwick Deep", sub: "Domes, tunnels and sea farms on the sea floor. Dive in!", icon: "fish", r: 5000, xp: 500 }
  ];

  /* ======================= helpers ======================= */
  function addMerged(grp, list, mat, cast = true) {
    if (!list.length) return null;
    const m = new THREE.Mesh(U().merge(list), mat);
    m.castShadow = cast; m.receiveShadow = true; grp.add(m); return m;
  }
  const put = (list, geo, x, y, z, ry) => U().put(list, geo, x, y, z, ry);
  /** Lamp points (glow at night, bloom) */
  function lamps(grp, pts, size, col) {
    const mat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const n = pts.length / 3, im = new THREE.InstancedMesh(new THREE.SphereGeometry(size, 6, 4), mat, Math.max(1, n));
    for (let i = 0; i < n; i++) { _m4.makeTranslation(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2]); im.setMatrixAt(i, _m4); }
    im.frustumCulled = false; grp.add(im);
    return { mesh: im, set: (k) => mat.color.setRGB(col[0], col[1], col[2]).multiplyScalar(k) };
  }
  /** A vertical/hanging ribbon of falling water using the world's waterfall material. */
  function fallRibbon(grp, top, bottom, width, dir, bulge) {
    bulge = bulge == null ? width * 0.6 : bulge;
    const K = 18, pos = [], uv = [], idx = [];
    const px = -dir.z, pz = dir.x;
    for (let k = 0; k <= K; k++) {
      const t = k / K;
      const x = top.x + (bottom.x - top.x) * t + dir.x * Math.sin(t * Math.PI) * bulge, z = top.z + (bottom.z - top.z) * t + dir.z * Math.sin(t * Math.PI) * bulge;
      const y = top.y + (bottom.y - top.y) * t;
      const w = width * (1 + t * 0.6);
      for (const s of [-0.5, 0.5]) { pos.push(x + px * w * s, y, z + pz * w * s); uv.push(s + 0.5, t * (top.y - bottom.y) / 60); }
      if (k < K) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, RJ.world.fallMat); m.renderOrder = 3; grp.add(m);
    return m;
  }
  /** Noise-displaced rock: a lathe/cylinder with jittered radius; vertex colours from rock to grass on top. */
  function rockColumn(rad, h, seed, opt) {
    opt = opt || {};
    const r = rng(seed), seg = opt.seg || 14, rows = opt.rows || 10;
    const g = new THREE.CylinderGeometry(rad * (opt.top || 0.82), rad, h, seg, rows, false);
    g.translate(0, h / 2, 0);
    const p = g.attributes.position, col = [];
    const ph = r() * 10;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y / h;
      const k = 1 + 0.16 * Math.sin(a * 3 + ph + t * 4) + 0.1 * Math.sin(a * 7 + ph * 2 - t * 9) + (r() - 0.5) * 0.06;
      p.setX(i, x * k); p.setZ(i, z * k);
      const top = t > 0.985 ? 1 : RJ.smooth(0.93, 1.0, t) * 0.6;
      const band = 0.5 + 0.5 * Math.sin(y * 0.06 + ph);
      const c = [0.47 + band * 0.08, 0.44 + band * 0.06, 0.38 + band * 0.04];
      const gcol = opt.green === false ? c : [0.2, 0.36, 0.14];
      const moss = (opt.green === false ? 0 : 0.25) * RJ.smooth(0.2, 0.9, Math.sin(a * 5 + y * 0.03) * 0.5 + 0.5);
      for (let j = 0; j < 3; j++) col.push(c[j] + (gcol[j] - c[j]) * Math.max(top, moss));
    }
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
  }
  const rockMat = () => std(0xffffff, 0.92, 0, { vertexColors: true });
  /** Distant silhouette on the far-horizon layer, shown only beyond normal draw range. */
  function farSil(lm, geo, color, pos) {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, fog: false }));
    m.position.copy(pos); m.layers.set(RJ.world.BACK); m.frustumCulled = false; m.matrixAutoUpdate = false; m.updateMatrix();
    RJ.world.scene.add(m);
    lm.far = m; lm.farBase = new THREE.Color(color);
    return m;
  }
  /** Distance culling for a realm, plus its far silhouette hazed toward the horizon colour. */
  function cull(lm, cam, near) {
    const d = Math.hypot(cam.position.x - lm.cx, cam.position.z - lm.cz);
    lm.dist = d;
    if (lm.group) lm.group.visible = d < (near || 24000);
    if (lm.far) {
      lm.far.visible = d > 15000;
      if (lm.far.visible) lm.far.material.color.copy(lm.farBase).lerp(RJ.world.scene.fog.color, RJ.clamp((d - 15000) / 90000, 0, 0.8));
    }
    return d;
  }
  function lavaMaterial() {
    const m = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 } },
      vertexShader: "varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: [RJ.world.GLSL_NOISE, "uniform float time; varying vec2 vUv; varying vec3 vW;",
        "void main(){ float n = rjFbm(vec2(vUv.x * 3.0, vUv.y * 0.6 - time * 0.12)) ; float n2 = rjVN(vW.xz * 0.05 + time * 0.05);",
        "float hot = smoothstep(0.35, 0.75, n * 0.8 + n2 * 0.4);",
        "vec3 c = mix(vec3(0.25, 0.02, 0.0), vec3(4.2, 1.35, 0.18), hot);",
        "c *= 0.75 + 0.25 * sin(time * 2.0 + vW.x * 0.02);",
        "gl_FragColor = vec4(c, 1.0); }"].join("\n"),
      fog: false, side: THREE.DoubleSide
    });
    return m;
  }
  /** Ribbon draped over the terrain from a list of points. */
  function groundRibbon(grp, pts, width, mat, lift) {
    const pos = [], uv = [], idx = [];
    let along = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, px = -dz / L, pz = dx / L;
      if (i) along += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
      const w = width * (0.6 + 0.4 * Math.sin(i * 0.7));
      for (const s of [-0.5, 0.5]) {
        const x = pts[i].x + px * w * s, z = pts[i].z + pz * w * s;
        pos.push(x, G(x, z) + (lift || 1.5), z); uv.push(s + 0.5, along / 200);
      }
      if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals(); g.computeBoundingSphere();
    mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(g, mat); grp.add(m); return m;
  }
  /** Steepest-descent path down a mountainside. */
  function downhill(x, z, steps, step) {
    const pts = [V3(x, 0, z)];
    for (let i = 0; i < steps; i++) {
      let best = null, bh = G(x, z);
      for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU, nx = x + Math.cos(a) * step, nz = z + Math.sin(a) * step, h = G(nx, nz); if (h < bh) { bh = h; best = [nx, nz]; } }
      if (!best) break;
      x = best[0]; z = best[1]; pts.push(V3(x, 0, z));
    }
    return pts;
  }
  /** Find the flattest spot in a ring/box whose ground lies in [hMin, hMax]. */
  function flatSpot(cx, cz, rMin, rMax, hMin, hMax, prefer) {
    let best = null;
    for (let r = rMin; r <= rMax; r += 400) for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU + r * 0.001, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, h = G(x, z);
      if (h < hMin || h > hMax) continue;
      let sl = 0; for (const [dx, dz] of [[60, 0], [-60, 0], [0, 60], [0, -60], [250, 0], [0, 250], [-250, 0], [0, -250]]) sl = Math.max(sl, Math.abs(G(x + dx, z + dz) - h) / Math.hypot(dx, dz));
      const sc = sl + (prefer ? prefer(x, z, h) : 0);
      if (!best || sc < best.sc) best = { x, z, h, sc };
    }
    return best;
  }

  /* ======================= PLAN (sites that shape terrain) ======================= */
  R.plan = function (gen, P, home, sites) {
    const Z = gen.zones, E = gen.everest;
    const S = (R.S = {});
    // observatory: a foothill plateau ~25 km from Everest toward home, above the usual cloud deck
    let dx = home.x - E.x, dz = home.z - E.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
    const ob = flatSpot(E.x + dx * 26000, E.z + dz * 26000, 0, 6000, 3000, 4100);
    if (ob) { S.observatory = ob; sites.push({ type: "plateau", kind: "observatory", x: ob.x, z: ob.z, r: 650, fall: 600, elev: ob.h }); }
    // ice fortress on a high bench in the White Mountains; a ring of standing stones lower down
    const wz = Z.white;
    const ice = flatSpot(wz.x, wz.z, 0, 9000, 1500, 2400);
    if (ice) { S.ice = ice; sites.push({ type: "plateau", kind: "ice", x: ice.x, z: ice.z, r: 520, fall: 500, elev: ice.h }); }
    const stones = flatSpot(wz.x + 6000, wz.z + 5000, 0, 5000, 700, 1300);
    if (stones) { S.stones = stones; sites.push({ type: "flat", kind: "stones", x: stones.x, z: stones.z, r: 90, fall: 160, elev: stones.h }); }
    // plateau of the glassworks; centre of Huefold
    S.dark = { x: Z.ashland.x, z: Z.ashland.z, h: gen.height(Z.ashland.x, Z.ashland.z) };
    sites.push({ type: "flat", kind: "dark", x: S.dark.x, z: S.dark.z, r: 640, fall: 600, elev: S.dark.h });
    S.city = { x: Z.city.x, z: Z.city.z };
    // Kelpwick Deep: open sea about 50 km east of home, 130 m deep, more than 20 km from every other place. If the map ever
    // changes there: the nearest open water 25–60 km out, away from the carrier, deep enough to dive into
    let bb = { x: 47500, z: 15000 };
    if (gen.height(bb.x, bb.z) > -60) bb = null;
    for (let j = 0; j < 16 && bb; j++) { const b = (j / 16) * TAU; if (gen.height(bb.x + Math.cos(b) * 4500, bb.z + Math.sin(b) * 4500) > -10) bb = null; }
    for (let r = 26000; r <= 62000 && !bb; r += 3000) for (let k = 0; k < 32 && !bb; k++) {
      const a = (k / 32) * TAU, x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
      if (P.carrier && Math.hypot(x - P.carrier.x, z - P.carrier.z) < 12000) continue;
      let ok = gen.height(x, z) < -60;
      for (let j = 0; j < 12 && ok; j++) { const b = (j / 12) * TAU; if (gen.height(x + Math.cos(b) * 5500, z + Math.sin(b) * 5500) > -15) ok = false; }
      if (ok) bb = { x, z };
    }
    if (bb) { S.bikini = bb; sites.push({ type: "seabed", kind: "bikini", x: bb.x, z: bb.z, r: 3200, fall: 1500, depth: 85, elev: -85 }); }
    // sky fortress hangs over the lowlands south-east of home
    S.sky = { x: home.x + 17000, z: home.z + 30000, y: 3300 };
    return S;
  };

  /* ======================= BUILDERS ======================= */
  const B = {};

  /* ---- Everest: base camp on the glacier, summit prayer flags, the snow plume ---- */
  B.everest = function () {
    const E = W().everest, grp = new THREE.Group();
    // base camp ~5,360 m on gentle ground south-west of the summit
    // real South Base Camp (28.0043 N, 86.8571 E, Khumbu Glacier) when the real elevation data is loaded
    const real = W().dem && E.mE, bx = real ? E.x + (86.8571 - E.lon) * E.mE : 0, bz = real ? E.z - (28.0043 - E.lat) * E.mN + 40 : 0;
    const bc = (real && (flatSpot(bx, bz, 0, 700, 5000, 5700) || { x: bx, z: bz, h: G(bx, bz) })) ||
      flatSpot(E.x, E.z, 8000, 13000, 5000, 5700, (x, z) => Math.abs(Math.atan2(z - E.z, x - E.x) - 2.3) * 0.02) || { x: E.x - 9000, z: E.z + 6000, h: G(E.x - 9000, E.z + 6000) };
    const tents = [], cols = [0xe8581c, 0xf2c230, 0x2d6fd6, 0xd8402f, 0x3f9b4a];
    const r = rng(8848);
    const tentG = new THREE.ConeGeometry(2.4, 2.3, 4); tentG.rotateY(Math.PI / 4); tentG.translate(0, 1.15, 0);
    const im = new THREE.InstancedMesh(tentG, std(0xffffff, 0.7), 140), c = new THREE.Color();
    for (let i = 0; i < 140; i++) {
      const a = r() * TAU, d = 30 + r() * 260;
      const x = bc.x + Math.cos(a) * d, z = bc.z + Math.sin(a) * d * 0.6;
      _m4.compose(_p.set(x - bc.x, G(x, z) - bc.h, z - bc.z), _q.setFromEuler(_e.set(0, r() * TAU, 0)), _s.setScalar(0.8 + r() * 0.6));
      im.setMatrixAt(i, _m4); im.setColorAt(i, c.setHex(cols[i % cols.length]));
      tents.push([x, z]);
    }
    im.position.set(bc.x, bc.h, bc.z); im.castShadow = true; grp.add(im);
    // prayer flag lines between poles
    const flagCols = [0x2d6fd6, 0xf4f4f0, 0xd8402f, 0x3f9b4a, 0xf2c230], fl = [], poles = [];
    for (let k = 0; k < 10; k++) {
      const a = r() * TAU, x0 = bc.x + Math.cos(a) * 60, z0 = bc.z + Math.sin(a) * 40, x1 = x0 + Math.cos(a + 1.2) * 70, z1 = z0 + Math.sin(a + 1.2) * 70;
      const y0 = G(x0, z0) + 7, y1 = G(x1, z1) + 7;
      poles.push([x0, y0, z0], [x1, y1, z1]);
      for (let j = 1; j < 24; j++) { const t = j / 24; fl.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 3, z0 + (z1 - z0) * t, flagCols[j % 5]]); }
    }
    const flagIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 1.1), std(0xffffff, 0.8, 0, { side: THREE.DoubleSide }), fl.length);
    fl.forEach((f, i) => { _m4.makeTranslation(f[0], f[1] - 0.6, f[2]); flagIM.setMatrixAt(i, _m4); flagIM.setColorAt(i, c.setHex(f[3])); });
    grp.add(flagIM);
    const pl = []; for (const p of poles) put(pl, new THREE.CylinderGeometry(0.12, 0.15, 7.5, 5), p[0], p[1] - 3.7, p[2]);
    // a stone chorten (shrine) at the camp
    put(pl, new THREE.BoxGeometry(8, 3, 8), bc.x, G(bc.x, bc.z) + 1.4, bc.z);
    put(pl, new THREE.SphereGeometry(3.4, 10, 6, 0, TAU, 0, Math.PI / 2), bc.x, G(bc.x, bc.z) + 2.9, bc.z);
    put(pl, new THREE.ConeGeometry(1.2, 6, 8), bc.x, G(bc.x, bc.z) + 9, bc.z);
    addMerged(grp, pl, std(0xd9d2c4, 0.9));
    // summit: prayer flags and a survey pole at exactly 8,848.86 m
    const sf = [];
    for (let j = 0; j < 30; j++) { const a = (j / 30) * TAU; sf.push([E.x + Math.cos(a) * (6 + j * 0.3), E.h + 1.2 - j * 0.12, E.z + Math.sin(a) * (6 + j * 0.3), flagCols[j % 5]]); }
    const sIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1.2), std(0xffffff, 0.8, 0, { side: THREE.DoubleSide }), sf.length);
    sf.forEach((f, i) => { _m4.makeTranslation(f[0], f[1], f[2]); sIM.setMatrixAt(i, _m4); sIM.setColorAt(i, c.setHex(f[3])); });
    grp.add(sIM);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 5), std(0xc0c0c0, 0.4, 0.8)); pole.position.set(E.x, E.h + 1.2, E.z); grp.add(pole);
    const lm = { group: grp, cx: E.x, cz: E.z, t: 0, s: { x: E.x, z: E.z }, marker: V3(E.x, E.h + 400, E.z), camp: bc };
    lm.update = (dt, cam) => {
      const d = cull(lm, cam, 40000);
      // the summit plume: wind-blown snow streaming off the top (spawned only when someone can see it)
      lm.t += dt;
      if (d < 45000 && lm.t > 0.35) {
        lm.t = 0;
        const wind = V3(14, 0, 5);
        RJ.fx.smoke(V3(E.x + RJ.rand(-30, 30), E.h - RJ.rand(0, 140), E.z + RJ.rand(-30, 30)), wind, 60 + Math.random() * 50, 0.98, 16, 0.32);
      }
    };
    return lm;
  };

  /* ---- Huefold, the dyers' city (id citadel): a crescent of terraces, built in js/loc-valley.js; here only position, heights and the far shape ---- */
  B.citadel = function () {
    const Z = W().gen.zones.city, cx = Z.x, cz = Z.z + 420, SP = 1.22, grp = new THREE.Group();
    const lm = { group: grp, cx, cz: Z.z, s: { x: cx, z: Z.z }, marker: V3(cx, 1010, Z.z) };
    // from far away: the crescent in its nine colours
    const pos = [], col = [], c = new THREE.Color(), pal = [0x9a2a34, 0xc8462e, 0xe0862a, 0xe8b83a, 0x9aa83a, 0x3a9a6a, 0x2a8f9a, 0x2f5fa8, 0x5a4aa0];
    for (let i = 0; i < 27; i++) { const a = -SP + (2 * SP * i) / 27, b = a + (2 * SP) / 27, p = (q, t, y) => [Math.sin(t) * q, y, -Math.cos(t) * q]; c.setHex(pal[Math.floor(i / 3)]).lerp(new THREE.Color(0xd8ccb8), 0.35); for (const v of [p(250, a, 0), p(250, b, 0), p(1050, b, 262), p(250, a, 0), p(1050, b, 262), p(1050, a, 262)]) { pos.push(...v); col.push(c.r, c.g, c.b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.computeBoundingSphere();
    farSil(lm, g, 0xffffff, V3(cx, 462, cz)); lm.far.material.vertexColors = true; lm.far.material.side = THREE.DoubleSide;
    lm.heightAt = (x, z) => {
      const dx = x - cx, dz = z - cz, q = Math.hypot(dx, dz), a = Math.abs(Math.atan2(dx, -dz));
      if (Math.abs(dx) < 16 && dz < -82 && dz > -892) return 462 + 3 + ((-dz - 82) / 810) * 251;
      if (q < 250 || q > 1050 || a > SP) return -Infinity;
      const k = Math.floor((q - 250) / 160), o = q - 250 - k * 160;
      return 462 + 50 * (k + 1) + 3 + (o > 105 ? 20 : 2);
    };
    lm.update = (dt, cam) => { cull(lm, cam); };
    return lm;
  };

  /* ---- The Glassworks at Cindermere (id darktower): everything to see is built in js/loc-forge.js ---- */
  B.darktower = function () {
    const S0 = R.S.dark, grp = new THREE.Group(), y0 = S0.h, extra = [];
    // lava fissures across the plain
    const lava = lavaMaterial();
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + 0.3, pts = [];
      for (let i = 0; i < 14; i++) { const d = 780 + i * 140, x = S0.x + Math.cos(a + Math.sin(i * 0.8) * 0.12) * d, z = S0.z + Math.sin(a + Math.sin(i * 0.8) * 0.12) * d; pts.push(V3(x, 0, z)); }
      const m = groundRibbon(W().scene, pts, 14, lava, 1.2); m.userData.realm = "darktower"; extra.push(m);
    }
    const lm = { group: grp, cx: S0.x, cz: S0.z, s: S0, marker: V3(S0.x, y0 + 340, S0.z), lava };
    // from far away: the open glass flower
    farSil(lm, (() => { const l = []; for (let k = 0; k < 9; k++) { const g = new THREE.ConeGeometry(48, 230, 4); g.rotateX(Math.PI + 0.42); g.translate(0, 112, 92); g.rotateY((k / 9) * TAU); l.push(g); } return U().merge(l); })(), 0x3f8f98, V3(S0.x, y0, S0.z));
    lm.update = (dt, cam) => { cull(lm, cam); for (const m of extra) m.visible = grp.visible; lava.uniforms.time.value += dt; };
    return lm;
  };

  /* ---- Mount Ashmantle (id firemount): lava lake in a wide caldera, lava rivers, ash column; the station and the springs are in js/loc-forge.js ---- */
  B.firemount = function () {
    const Z = W().gen.zones.volcano, grp = new THREE.Group(), lava = lavaMaterial();
    const top = G(Z.x, Z.z);
    // crater lake
    const lake = new THREE.Mesh(new THREE.CircleGeometry(Z.r * 0.062, 48), lava); lake.rotation.x = -Math.PI / 2; lake.position.set(Z.x, top + 12, Z.z); grp.add(lake);
    // rivers of lava down the flanks (steepest descent from points on the rim)
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + 0.4, rr = Z.r * 0.12;
      const pts = downhill(Z.x + Math.cos(a) * rr, Z.z + Math.sin(a) * rr, 70, 90);
      groundRibbon(grp, pts, 26 + k * 4, lava, 2);
    }
    // the red light over the crater: no lamp of its own, because a lamp that comes and goes with the distance makes every lit
    // shader in the game build again. It borrows the explosions' lamp (fx.js, always in the scene) while nothing explodes.
    const FX = RJ.fx; let lent = false;
    const glow = (d) => { const L = FX.light; if (!L) return; const on = d < 40000 && !(FX.lightLevel > 0) && !FX.lightHeld;
      if (on) { L.position.set(Z.x, top + 300, Z.z); L.color.setHex(0xff5a1a); L.distance = 6000; L.decay = 1.6; L.intensity = 3 + Math.sin(performance.now() * 0.002) * 0.8; }
      else if (lent && !FX.lightHeld) { L.distance = 700; L.decay = 2; if (!(FX.lightLevel > 0)) L.intensity = 0; } lent = on; };
    const lm = { group: grp, cx: Z.x, cz: Z.z, s: Z, marker: V3(Z.x, top + 500, Z.z), t: 0 };
    lm.update = (dt, cam) => {
      const d = cull(lm, cam, 40000);
      lava.uniforms.time.value += dt;
      lm.t += dt;
      if (d < 40000 && lm.t > 0.25) { lm.t = 0; RJ.fx.smoke(V3(Z.x + RJ.rand(-200, 200), top + 30, Z.z + RJ.rand(-200, 200)), V3(4, 28 + Math.random() * 10, 2), 90 + Math.random() * 60, 0.18, 24, 0.5); }
      glow(d);
    };
    return lm;
  };

  /* ---- Millrace Gorge (id elfvale): the river gorge and its waterfalls; mills, flumes and the water organ are in js/loc-valley.js ---- */
  B.elfvale = function () {
    const Z = W().gen.zones.valley, grp = new THREE.Group(), r = rng(1234);
    // waterfalls pouring from the rims down the valley walls
    for (let k = 0; k < 9; k++) {
      const lz = -2800 + k * 650, side = k % 2 ? 1 : -1, lx0 = side * 900 - Math.sin(lz / 900) * 250, lx1 = side * 300 - Math.sin(lz / 900) * 250;
      const top = V3(Z.x + lx0, G(Z.x + lx0, Z.z + lz) + 2, Z.z + lz), bot = V3(Z.x + lx1, G(Z.x + lx1, Z.z + lz) + 4, Z.z + lz);
      fallRibbon(grp, top, bot, 30 + r() * 24, V3(-side, 0, 0), 190); // arcs clear of the cliff face
    }
    const lm = { group: grp, cx: Z.x, cz: Z.z, s: Z, marker: V3(Z.x, 1800, Z.z) };
    lm.update = (dt, cam) => { cull(lm, cam); };
    return lm;
  };

  /* ---- Limestone country: stone towers, the Sky Bridge and the monastery ---- */
  B.jade = function () {
    const Z = W().gen.zones.jade, grp = new THREE.Group(), r = rng(4242);
    const pillars = [], field = new THREE.Group(), span = new THREE.Group(); grp.add(field, span); // both are replaced by js/loc-skies.js from close by
    const arch = { x: Z.x + 1500, z: Z.z - 800, span: 760, rise: 980, a: 0.6 };
    const mon = { x: Z.x - 3600, z: Z.z + 2600 };
    const variants = [0, 1, 2, 3].map((v) => rockColumn(1, 1, 900 + v, { seg: 16, rows: 14 }));
    const counts = [0, 0, 0, 0], mats = [];
    const tmp = [];
    for (let gx = -6; gx <= 6; gx++) for (let gz = -6; gz <= 6; gz++) {
      const x = Z.x + gx * 1900 + (r() - 0.5) * 1400, z = Z.z + gz * 1900 + (r() - 0.5) * 1400;
      const d = Math.hypot(x - Z.x, z - Z.z);
      if (d > Z.r * 0.85 || r() < 0.15) continue;
      if (Math.hypot(x - arch.x, z - arch.z) < 900 || Math.hypot(x - mon.x, z - mon.z) < 600) continue;
      const rad = 90 + r() * 200, h = 280 + r() * 640 * (1 - d / Z.r * 0.5);
      const v = Math.floor(r() * 4);
      tmp.push({ x, z, rad, h, v, y: G(x, z) - 30 });
    }
    // the two arch abutments and the monastery's pillar
    const ax = Math.cos(arch.a), az = Math.sin(arch.a);
    tmp.push({ x: arch.x - ax * arch.span / 2, z: arch.z - az * arch.span / 2, rad: 260, h: 1050, v: 1, bridge: 1, y: G(arch.x - ax * arch.span / 2, arch.z - az * arch.span / 2) - 40 });
    tmp.push({ x: arch.x + ax * arch.span / 2, z: arch.z + az * arch.span / 2, rad: 240, h: 980, v: 2, bridge: 2, y: G(arch.x + ax * arch.span / 2, arch.z + az * arch.span / 2) - 40 });
    tmp.push({ x: mon.x, z: mon.z, rad: 230, h: 1150, v: 3, y: G(mon.x, mon.z) - 40, mon: true });
    for (const p of tmp) if (!p.bridge) counts[p.v]++;
    const ims = variants.map((g, v) => { const m = new THREE.InstancedMesh(g, rockMat(), counts[v]); m.castShadow = true; m.receiveShadow = true; field.add(m); mats.push(m); return m; });
    const used = [0, 0, 0, 0];
    for (const p of tmp) {
      _m4.compose(_p.set(p.x, p.y, p.z), _q.setFromEuler(_e.set(0, r() * TAU, 0)), _s.set(p.rad, p.h + 40, p.rad));
      if (p.bridge) { const m = new THREE.Mesh(variants[p.v], rockMat()); m.applyMatrix4(_m4); m.castShadow = true; span.add(m); } else ims[p.v].setMatrixAt(used[p.v]++, _m4);
      pillars.push(p);
    }
    // the Sky Bridge: an arch of noise-displaced rock between the two giants, 600 m clear underneath
    const archPts = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, s = t - 0.5;
      archPts.push(V3(arch.x + ax * s * arch.span, G(arch.x, arch.z) + arch.rise * (1 - 4 * s * s) + 160 * Math.sin(t * Math.PI), arch.z + az * s * arch.span));
    }
    const curve = new THREE.CatmullRomCurve3(archPts);
    const tube = new THREE.TubeGeometry(curve, 60, 70, 14, false);
    { const p = tube.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const n = Math.sin(x * 0.03 + z * 0.02) * 0.5 + Math.sin(y * 0.05) * 0.5; p.setY(k, y + n * 12); } tube.computeVertexNormals(); }
    const archMesh = new THREE.Mesh(tube, std(0x7a7062, 0.95)); archMesh.castShadow = true; archMesh.receiveShadow = true; span.add(archMesh);
    // the monastery: halls, balconies and stairs stepping up the pillar's cliff, walkways to its neighbours
    const monP = pillars.find((p) => p.mon), S = [], Rf = [], wood = [], lampPts = [];
    for (let k = 0; k < 12; k++) {
      const yy = monP.y + 300 + k * 65, a = 3.6 + k * 0.3, rad = monP.rad * (1 - (yy - monP.y) / (monP.h + 40) * 0.18) + 6;
      const x = monP.x + Math.cos(a) * rad, z = monP.z + Math.sin(a) * rad;
      const w = 44 + (k % 3) * 12;
      put(S, new THREE.BoxGeometry(w, 6, 18), x, yy - 3, z, -a + Math.PI / 2); // stone foundation ledge
      put(wood, new THREE.BoxGeometry(w - 4, 16, 18), x, yy + 8, z, -a + Math.PI / 2);
      for (let f = 0; f < 2; f++) { const rf = U().prism(16 - f * 4, 5, w + 6 - f * 6); rf.rotateY(Math.PI / 2); put(Rf, rf, x, yy + 12 + f * 7, z, -a + Math.PI / 2); if (f === 0) put(wood, new THREE.BoxGeometry(w - 8, 6, 9), x, yy + 15, z, -a + Math.PI / 2); }
      put(wood, new THREE.BoxGeometry(w, 1, 4), x + Math.cos(a) * 9, yy + 1, z + Math.sin(a) * 9, -a + Math.PI / 2); // balcony
      lampPts.push(x + Math.cos(a) * 10, yy + 4, z + Math.sin(a) * 10);
      if (k) { const pa = 3.6 + (k - 1) * 0.3; for (let s2 = 0; s2 < 8; s2++) { const t = s2 / 8, aa = pa + (a - pa) * t; put(S, new THREE.BoxGeometry(5, 2, 3), monP.x + Math.cos(aa) * (rad + 3), yy - 65 + t * 65, monP.z + Math.sin(aa) * (rad + 3), -aa); } }
    }
    // a pagoda tower on the summit and a rope walkway to the nearest pillar
    const topY = monP.y + monP.h + 40;
    for (let f = 0; f < 5; f++) { put(wood, new THREE.BoxGeometry(20 - f * 3, 9, 20 - f * 3), monP.x, topY + 4.5 + f * 13, monP.z); put(Rf, new THREE.ConeGeometry(17 - f * 3, 5, 4, 1), monP.x, topY + 11 + f * 13, monP.z, Math.PI / 4); }
    const nb = pillars.filter((p) => !p.mon).sort((a, b) => Math.hypot(a.x - monP.x, a.z - monP.z) - Math.hypot(b.x - monP.x, b.z - monP.z))[0];
    if (nb) {
      const y1 = monP.y + 700, y2 = Math.min(nb.y + nb.h + 30, y1 + 50), n = 30;
      for (let i = 0; i <= n; i++) { const t = i / n, x = monP.x + (nb.x - monP.x) * t, z = monP.z + (nb.z - monP.z) * t, y = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * 40; put(wood, new THREE.BoxGeometry(6, 0.8, 4), x, y, z, Math.atan2(nb.x - monP.x, nb.z - monP.z)); }
    }
    addMerged(grp, S, U().stoneMat(0x8a8273, false, 0.9)); addMerged(grp, Rf, std(0x2a2b2e, 0.6, 0.2)); addMerged(grp, wood, std(0x7a3a22, 0.75));
    fallRibbon(grp, V3(monP.x + monP.rad * 1.02, monP.y + 900, monP.z), V3(monP.x + monP.rad * 1.3, monP.y + 60, monP.z + 40), 16, V3(1, 0, 0.2));
    const L = lamps(grp, lampPts, 1.3, [3.4, 1.8, 0.7]);
    const lmJ = { group: grp, cx: Z.x, cz: Z.z, pillars, field, span, arch, mon: monP, curve, t: 0 };
    lmJ.solidAt = (p) => {
      if (Math.abs(p.x - Z.x) > Z.r + 400 || Math.abs(p.z - Z.z) > Z.r + 400) return false;
      for (const q of pillars) { const dx = p.x - q.x, dz = p.z - q.z; if (dx * dx + dz * dz < q.rad * q.rad * 1.25 && p.y < q.y + q.h + 40) return true; }
      // the arch body: distance to its centreline
      const lx = (p.x - arch.x) * ax + (p.z - arch.z) * az, lz = -(p.x - arch.x) * az + (p.z - arch.z) * ax;
      if (Math.abs(lx) < arch.span / 2 + 60 && Math.abs(lz) < 80) { const s = RJ.clamp(lx / arch.span, -0.5, 0.5), cy = G(arch.x, arch.z) + arch.rise * (1 - 4 * s * s) + 160 * Math.sin((s + 0.5) * Math.PI); if (Math.abs(p.y - cy) < 72) return true; }
      return false;
    };
    lmJ.update = (dt, cam) => { cull(lmJ, cam); L.set(0.04 + nightK() * 1.1); };
    return lmJ;
  };

  /* ---- The Sky Fortress: a floating island of ruins, towers, a great tree and slow machinery ---- */
  B.skyfortress = function () { // to see: js/loc-skies.js. Here: where it is, what is solid, and its outline on the horizon
    const S0 = R.S.sky, grp = new THREE.Group(), F = RJ.wild && RJ.wild.sky; if (!F) return null;
    const lm = { group: grp, cx: S0.x, cz: S0.z, s: S0, marker: V3(S0.x, S0.y + 700, S0.z) };
    farSil(lm, (() => { const g = new THREE.CylinderGeometry(660, 600, 90, 16), k = new THREE.ConeGeometry(420, 240, 12), t = new THREE.CylinderGeometry(18, 30, 210, 8), l = [g, k, t]; g.translate(0, -40, 0); k.rotateX(Math.PI); k.translate(0, -200, 0); t.translate(0, 105, 0); for (const c of F.cells) { const b = new THREE.SphereGeometry(c.r, 8, 6); b.scale(1, 1.35, 1); b.translate(c.x, c.y, c.z); l.push(b); } return U().merge(l); })(), 0xa08a80, V3(S0.x, S0.y, S0.z));
    lm.solidAt = (p) => {
      const dx = p.x - S0.x, dz = p.z - S0.z, d = Math.hypot(dx, dz), ly = p.y - S0.y; if (d > 830 || ly > 390 || ly < -350) return false;
      const e = F.edge(dx, dz); if (ly < 7 && (ly > -74 ? d < e * (1 + Math.min(0, ly + 8) * 0.001) && (ly < 1 || d > e * 0.978) : d < e * 0.93 * (1 + (ly + 74) / 190))) return true; // hull and parapet
      if (ly < 24 && d > 172 && d < 214) return Math.min(Math.abs(dx), Math.abs(dz)) > 4 || ly > 10; if (d < 30 && ly < 128 || d < 17 && ly < 170) return true; // citadel, signal tower
      if (ly < 75 && ly > 0 && d > 170 && d < 220) for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (Math.hypot(dx - x * 137, dz - z * 137) < 24) return true;
      for (const c of F.cells) { const x = dx - c.x, z = dz - c.z, y = (ly - c.y) / c.h; if (x * x + z * z < c.r * c.r * (1 - y * y) || ly < c.y && x * x + z * z < 200) return true; }
      return false;
    };
    lm.heightAt = (x, z) => { const dx = x - S0.x, dz = z - S0.z, d = Math.hypot(dx, dz); return d < 800 && d < F.edge(dx, dz) * 0.97 ? S0.y : -Infinity; };
    lm.update = (dt, cam) => { cull(lm, cam, 30000); };
    return lm;
  };

  /* ---- The Mountain Observatory: a 300 m dish on an alt-az mount, a small array, buildings and roads ---- */
  B.observatory = function () {
    const S0 = R.S.observatory, grp = new THREE.Group(), S = [], Wh = [], r = rng(1997);
    if (!S0) return null;
    grp.position.set(S0.x, S0.h, S0.z);
    const dishR = 150;
    // mount: rotating azimuth base and yoke
    const az = new THREE.Group(); grp.add(az);
    const mount = [];
    put(mount, new THREE.CylinderGeometry(42, 48, 26, 24), 0, 13, 0);
    for (const sx of [-1, 1]) { put(mount, new THREE.BoxGeometry(10, 120, 24), sx * 60, 80, 0); }
    az.add(new THREE.Mesh(U().merge(mount), std(0xd8d8d4, 0.5, 0.4)));
    const elev = new THREE.Group(); elev.position.y = 140; az.add(elev);
    // the paraboloid dish (lathe), a lattice of ribs behind, the feed on a tripod
    const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16, rr = t * dishR; prof.push(new THREE.Vector2(rr, rr * rr / (4 * 130))); }
    const dish = new THREE.Mesh(new THREE.LatheGeometry(prof, 64), std(0xf2f2f0, 0.35, 0.55, { side: THREE.DoubleSide }));
    dish.rotation.x = -Math.PI / 2; elev.add(dish);
    const ribs = [];
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; const g = new THREE.BoxGeometry(2, 2, dishR); g.translate(0, 0, dishR / 2); g.rotateX(-0.42); g.rotateY(a); ribs.push(g); }
    for (const sx of [-1, 1]) { const g = new THREE.CylinderGeometry(1.4, 1.4, 150, 6); g.rotateX(Math.PI / 2 + sx * 0.0); g.rotateZ(sx * 0.55); g.translate(sx * 42, 0, 70); ribs.push(g); }
    const tri = new THREE.CylinderGeometry(1.2, 1.2, 140, 6); tri.translate(0, 0, 0); tri.rotateX(Math.PI / 2); tri.translate(0, 0, 70); ribs.push(tri);
    const feed = new THREE.BoxGeometry(14, 14, 18); feed.translate(0, 0, 135); ribs.push(feed);
    const rib = new THREE.Mesh(U().merge(ribs), std(0xbfc1c4, 0.4, 0.6)); rib.rotation.x = -Math.PI / 2; elev.add(rib);
    // a Y-shaped array of smaller dishes along service roads
    const small = [];
    const sProf = []; for (let i = 0; i <= 8; i++) { const t = i / 8, rr = t * 13; sProf.push(new THREE.Vector2(rr, rr * rr / 40)); }
    const sd = new THREE.LatheGeometry(sProf, 20);
    for (let arm = 0; arm < 3; arm++) for (let k = 1; k <= 5; k++) {
      const a = (arm / 3) * TAU + 0.3, d = 200 + k * 85, x = Math.cos(a) * d, z = Math.sin(a) * d;
      const g = sd.clone(); g.rotateX(-1.0); g.translate(x, 30, z); small.push(g);
      put(S, new THREE.CylinderGeometry(2.5, 3.5, 24, 8), x, 12, z);
    }
    grp.add(new THREE.Mesh(U().merge(small), std(0xf0f0ee, 0.4, 0.4, { side: THREE.DoubleSide })));
    // control centre, labs, maintenance hangars, antennas, parking with cars
    put(S, new THREE.BoxGeometry(70, 16, 34), -180, 8, 160); put(S, new THREE.BoxGeometry(40, 10, 24), -240, 5, 110);
    put(S, new THREE.BoxGeometry(50, 18, 40), 200, 9, 190);
    for (let i = 0; i < 4; i++) { put(S, new THREE.CylinderGeometry(0.6, 1.2, 60 + i * 15, 6), -290 + i * 22, 30 + i * 7, 230); }
    const lampP = [];
    for (let i = 0; i < 4; i++) lampP.push(-290 + i * 22, 62 + i * 15, 230);
    for (let i = 0; i < 22; i++) { const x = -150 + (i % 11) * 6, z = 220 + Math.floor(i / 11) * 9; put(Wh, new THREE.BoxGeometry(2, 1.5, 4.4), x, 0.9, z); }
    addMerged(grp, S, std(0xe9e7e2, 0.6, 0.1));
    addMerged(grp, Wh, std(0x445566, 0.4, 0.6));
    const road = new THREE.Mesh(new THREE.RingGeometry(170, 182, 48), std(0x3a3b3d, 0.95)); road.rotation.x = -Math.PI / 2; road.position.y = 0.4; grp.add(road);
    // the access road winding down the mountain
    const rpts = downhill(S0.x + 300, S0.z + 300, 60, 60);
    groundRibbon(W().scene, rpts, 8, std(0x3a3b3d, 0.95), 0.6).visible = true;
    const L = lamps(grp, lampP, 0.9, [4, 0.3, 0.2]);
    const lm = { group: grp, cx: S0.x, cz: S0.z, s: S0, marker: V3(S0.x, S0.h + 400, S0.z), t: 0 };
    lm.solidAt = (p) => { const dx = p.x - S0.x, dz = p.z - S0.z, ly = p.y - S0.h; return dx * dx + dz * dz < 170 * 170 && ly < 300 && ly > -5 && (Math.hypot(dx, dz) < 60 || Math.abs(ly - 140) < 120); };
    lm.update = (dt, cam) => {
      cull(lm, cam);
      lm.t += dt;
      az.rotation.y += dt * 0.02;                       // slow sidereal tracking
      elev.rotation.x = -0.7 + Math.sin(lm.t * 0.03) * 0.25;
      L.set((Math.floor(lm.t * 1.2) % 2 ? 0.1 : 1) * (0.4 + nightK()));
    };
    return lm;
  };

  /* ---- The Giant Redwoods: thousands of 60–140 m trees with buttress roots ---- */
  B.redwoods = function () {
    const Z = W().gen.zones.redwood, grp = new THREE.Group();
    const trees = RJ.wild && RJ.wild.redwoods ? RJ.wild.redwoods(Z, G) : []; // the trees themselves, the grove and its life: js/loc-redwoods.js
    // grid for collision lookups
    const cell = 200, grid = new Map();
    trees.forEach((t) => { const k = Math.floor(t.x / cell) + ":" + Math.floor(t.z / cell); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); });
    // waterfalls where the valley drops off ridges
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * TAU + 0.7, x = Z.x + Math.cos(a) * Z.r * 0.75, z = Z.z + Math.sin(a) * Z.r * 0.75;
      const pts = downhill(x, z, 6, 60);
      const top = V3(pts[0].x, G(pts[0].x, pts[0].z) + 1, pts[0].z), bot = V3(pts[pts.length - 1].x, G(pts[pts.length - 1].x, pts[pts.length - 1].z) + 2, pts[pts.length - 1].z);
      if (top.y - bot.y > 40) fallRibbon(grp, top, bot, 24, V3(bot.x - top.x, 0, bot.z - top.z).normalize());
    }
    const lm = { group: grp, cx: Z.x, cz: Z.z, s: Z, marker: V3(Z.x, 700, Z.z), trees, t: 0 };
    lm.solidAt = (p) => {
      const ci = Math.floor(p.x / cell), cj = Math.floor(p.z / cell);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const L2 = grid.get((ci + a) + ":" + (cj + b)); if (!L2) continue;
        for (const t of L2) {
          const ly = p.y - t.y; if (ly > t.h || ly < -5) continue;
          const rr = ly < t.h * 0.45 ? t.rad * 1.3 : t.h * 0.1 * 1.2 * (1 - (ly - t.h * 0.45) / (t.h * 0.55)) + t.rad;
          if ((p.x - t.x) ** 2 + (p.z - t.z) ** 2 < rr * rr) return true;
        }
      }
      return false;
    };
    lm.update = (dt, cam) => { cull(lm, cam, 22000); };
    return lm;
  };

  /* ---- The Ice Fortress and the standing stones of the White Mountains ---- */
  B.icefortress = function () { // to see: js/loc-skies.js
    const S0 = R.S.ice, grp = new THREE.Group(); if (!S0) return null;
    const lm = { group: grp, cx: S0.x, cz: S0.z, s: S0, marker: V3(S0.x, S0.h + 500, S0.z), t: 0 };
    farSil(lm, (() => { const g = new THREE.SphereGeometry(88, 12, 6, 0, TAU, 0, Math.PI / 2), w = new THREE.CylinderGeometry(400, 405, 30, 20, 1, true); w.translate(0, 14, 0); return U().merge([g, w]); })(), 0xcfe7f7, V3(S0.x, S0.h, S0.z));
    lm.solidAt = (p) => { const dx = p.x - S0.x, dz = p.z - S0.z, d = Math.hypot(dx, dz), ly = p.y - S0.h; if (d > 430 || ly > 130) return false; if (d < 92 && ly < 94 * Math.sqrt(1 - d * d / 8500)) return true; const a = Math.abs(Math.atan2(dx, dz)), g = Math.min(a, Math.PI - a) * 400; return Math.abs(d - 400) < 8 && ly < 27 && (g > 18 || ly > 15) || Math.abs(d - 400) < 20 && ly < 80 && (Math.abs(g - 36) < 18 || g > 60 && Math.abs(((g / 209.4) % 1) - (g > 105 ? Math.round((g / 209.4) % 1) : 1)) * 209.4 < 18); };
    lm.update = (dt, cam) => {
      const d = cull(lm, cam); lm.t += dt; // a snow squall in the high range
      if (d < 12000 && lm.t > 0.08) { lm.t = 0; const c = cam.position; RJ.fx.smoke(V3(c.x + RJ.rand(-250, 250), c.y + RJ.rand(-80, 120), c.z + RJ.rand(-250, 250)), V3(18, -4, 6), 1.2, 1, 4, 0.8); }
    };
    return lm;
  };

  /* ---- Kelpwick Deep (id bikini): the dive zone with kelp, coral and fish; the settlement is in js/loc-deep.js ---- */
  B.bikini = function () {
    const S0 = R.S.bikini, grp = new THREE.Group(), r = rng(1999);
    if (!S0) return null;
    S0.r = 3200;
    const floor = (x, z) => G(x, z), DM = [[0, 0, 72], [128, 44, 48], [-122, 62, 52], [66, -128, 44], [-84, -112, 46], [-226, -30, 36], [214, -46, 38], [64, 22, 16], [-61, 31, 16], [33, -64, 16], [-42, -56, 16], [-174, 16, 14], [-155, -71, 16], [171, 0, 14], [140, -87, 18], [0, 176, 40], [-330, 130, 70]], built = (x, z) => DM.some((q) => Math.hypot(x - q[0], z - q[1]) < q[2]) || (x > 300 && x < 510 && z > -180 && z < 170);
    grp.position.set(S0.x, 0, S0.z);
    // coral, kelp, colourful rocks
    const forms = [(() => { // staghorn: forking, tapering branches with pale tips
      const P = [], C = [], tube = (a, d, l, r0, r1, dep) => { const m = [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l], u = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], x = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], k = Math.hypot(...x), X = x.map((v) => v / k), Y = [d[1] * X[2] - d[2] * X[1], d[2] * X[0] - d[0] * X[2], d[0] * X[1] - d[1] * X[0]], q = (o, r, i) => { const t = (i / 4) * TAU; return o.map((v, j) => v + (X[j] * Math.cos(t) + Y[j] * Math.sin(t)) * r); }; for (let i = 0; i < 4; i++) { const A = q(a, r0, i), B = q(a, r0, i + 1), c = q(m, r1, i + 1), e = q(m, r1, i); P.push(...A, ...B, ...c, ...A, ...c, ...e); const lo = 0.62 + (2 - dep) * 0.12, hi = dep ? 0.86 : 1.35; for (const v of [lo, lo, hi, lo, hi, hi]) C.push(v, v, v); }
        if (dep) for (let i = 0; i < 2; i++) { const t = i * Math.PI + dep * 1.3 + a[0], e = [d[0] + Math.cos(t) * 0.62, d[1] + 0.12, d[2] + Math.sin(t) * 0.62], n = Math.hypot(...e); tube(m, e.map((v) => v / n), l * 0.78, r1, r1 * 0.55, dep - 1); } };
      for (let i = 0; i < 3; i++) { const t = i * 2.1; tube([Math.cos(t) * 0.12, -0.3, Math.sin(t) * 0.12], [Math.cos(t) * 0.42, 0.88, Math.sin(t) * 0.42], 1.15, 0.24, 0.16, i ? 1 : 2); } return [P, C]; })(), (() => { // table coral: stacked wavy plates on a stalk
      const P = [], C = [], R = (y, r, k, i) => { const t = (i / 11) * TAU, q = r * (1 + 0.16 * Math.sin(t * 3 + k)); return [Math.cos(t) * q + k * 0.22, y + 0.12 * Math.sin(t * 4 + k), Math.sin(t) * q - k * 0.12]; }; for (let k = 0; k < 3; k++) { const y = 0.5 + k * 0.62, r = 1.35 - k * 0.3; for (let i = 0; i < 11; i++) { const c = [k * 0.22, y - 0.24, -k * 0.12]; P.push(...c, ...R(y, r, k, i + 1), ...R(y, r, k, i), ...c, ...R(y, r, k, i), ...R(y, r, k, i + 1)); for (const v of [0.8, 1.3, 1.3, 0.35, 0.6, 0.6]) C.push(v, v, v); } } return [P, C]; })(), (() => { // brain coral: a low furrowed dome
      const P = [], C = [], V = (i, j) => { const t = (i / 12) * TAU, f = (j / 5) * 1.62, r = 1.15 * (1 + 0.07 * Math.sin(t * 6 + j * 2.2)); return [Math.cos(t) * Math.sin(f) * r, Math.cos(f) * r * 0.72, Math.sin(t) * Math.sin(f) * r]; }; for (let j = 0; j < 5; j++) for (let i = 0; i < 12; i++) { P.push(...V(i, j), ...V(i + 1, j + 1), ...V(i, j + 1), ...V(i, j), ...V(i + 1, j), ...V(i + 1, j + 1)); const a = (i + j) % 2 ? 1.12 : 0.74; for (let q = 0; q < 6; q++) C.push(a, a, a); } return [P, C]; })()].map(([P, C]) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); return g; });
    const nC = 900, coralM = new THREE.MeshLambertMaterial({ color: new THREE.Color(1.7, 1.6, 1.6), vertexColors: true, side: THREE.DoubleSide }), corals = forms.map((g) => new THREE.InstancedMesh(g, coralM, nC / 3)), cc = new THREE.Color();
    const pal = [0xb8505c, 0xc07a3c, 0x7a5a8c, 0x4c8c7c, 0xb0924a, 0x9a4a3c];
    for (let i = 0; i < nC; i++) { const a = r() * TAU, d = i % 3 ? Math.sqrt(r()) * 420 : Math.sqrt(r()) * S0.r * 0.9, x = Math.cos(a) * d, z = Math.sin(a) * d, k = Math.floor(i / 3), m = corals[(i + k) % 3]; _m4.compose(_p.set(x, floor(S0.x + x, S0.z + z) - (built(x, z) ? 60 : 0), z), _q.setFromEuler(_e.set(0, r() * TAU, 0)), _s.setScalar(2 + r() * 4)); m.setMatrixAt(k, _m4); m.setColorAt(k, cc.setHex(pal[(i * 5 + k) % pal.length])); }
    for (const m of corals) { m.frustumCulled = false; grp.add(m); }
    const kelpM = new THREE.MeshLambertMaterial({ color: 0x4c7a2c, side: THREE.DoubleSide });
    kelpM.onBeforeCompile = (sh) => { sh.uniforms.kt = RJ.realms.timeU; sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float kt;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat sw = position.y / 30.0; transformed.x += sin(kt * 1.3 + position.y * 0.15 + instanceMatrix[3].x * 0.05) * sw * 3.5; transformed.z += cos(kt * 1.1 + instanceMatrix[3].z * 0.05) * sw * 2.0;"); };
    kelpM.customProgramCacheKey = () => "rj-kelp";
    const kelpG = new THREE.PlaneGeometry(0.9, 30, 1, 10); kelpG.translate(0, 15, 0);
    const nK = 1400, kelp = new THREE.InstancedMesh(kelpG, kelpM, nK);
    for (let i = 0; i < nK; i++) { const cxk = Math.cos(i * 0.37) * (i % 3 ? 1600 : 420) * ((i % 7) / 7), czk = Math.sin(i * 0.53) * (i % 3 ? 1600 : 420) * ((i % 5) / 5); const x = cxk + (r() - 0.5) * 260, z = czk + (r() - 0.5) * 260; _m4.compose(_p.set(x, floor(S0.x + x, S0.z + z) - (built(x, z) ? 90 : 1), z), _q.setFromEuler(_e.set(0, r() * TAU, 0)), _s.set(1, 0.6 + r() * 1.6, 1)); kelp.setMatrixAt(i, _m4); }
    grp.add(kelp);
    // schools of fish
    const fishG = new THREE.ConeGeometry(0.5, 2.2, 5); fishG.rotateX(Math.PI / 2);
    const nF = 360, fish = new THREE.InstancedMesh(fishG, std(0xffc94d, 0.5, 0.2), nF);
    const fd = []; for (let i = 0; i < nF; i++) fd.push([Math.floor(i / 60), r() * TAU, 20 + r() * 30, (r() - 0.5) * 16]);
    for (let i = 0; i < nF; i++) fish.setColorAt(i, cc.setHex([0xffc94d, 0x74c0fc, 0xff8787, 0x69db7c, 0xffffff, 0xe599f7][fd[i][0] % 6]));
    grp.add(fish);
    // the surface from below, and a ring of marker buoys above showing where to dive
    const under = new THREE.Mesh(new THREE.CircleGeometry(S0.r * 1.05, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.35, 0.75, 0.8), side: THREE.BackSide, transparent: true, opacity: 0.85, fog: true }));
    under.rotation.x = -Math.PI / 2; under.position.y = -0.4; grp.add(under);
    const buoys = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; put(buoys, new THREE.CylinderGeometry(2, 2.6, 5, 10), Math.cos(a) * S0.r * 0.95, 1.5, Math.sin(a) * S0.r * 0.95); }
    addMerged(grp, buoys, std(0xff5a2a, 0.5));
    const bp = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; bp.push(Math.cos(a) * S0.r * 0.95, 5, Math.sin(a) * S0.r * 0.95); }
    const BL = lamps(grp, bp, 1.2, [4, 1.2, 0.3]);
    const lm = { group: grp, cx: S0.x, cz: S0.z, s: S0, marker: V3(S0.x, 300, S0.z), t: 0, dive: S0 };
    lm.update = (dt, cam) => {
      const d = cull(lm, cam, 9000);
      BL.set(0.6 + nightK());
      if (!grp.visible) return;
      const t = (lm.t += dt);
      for (let i = 0; i < nF; i++) {
        const f = fd[i], sc = f[0], cxs = Math.cos(sc * 1.9) * 700, czs = Math.sin(sc * 1.9) * 700, ang = f[1] + t * (0.25 + sc * 0.03), rad = 40 + f[2];
        const x = cxs + Math.cos(ang) * rad, z = czs + Math.sin(ang) * rad, y = -45 + f[3] + Math.sin(t + i) * 1.5;
        _m4.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(0, -ang, 0)), _s.setScalar(1.6)); fish.setMatrixAt(i, _m4);
      }
      fish.instanceMatrix.needsUpdate = true;
      // bubbles rising from the seabed near the camera when underwater
      if (W().underwater && Math.random() < dt * 12) { const c = cam.position; RJ.fx.smoke(V3(c.x + RJ.rand(-60, 60), c.y - RJ.rand(5, 40), c.z + RJ.rand(-60, 60)), V3(0, 6, 0), 0.6, 1, 5, 0.6); }
    };
    return lm;
  };

  R.timeU = { value: 0 };
  let puff = null;
  R.puffTex = function () {
    if (puff) return puff;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"), gr = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (puff = new THREE.CanvasTexture(c));
  };

  /** Build everything and hand each realm to the atlas. */
  R.build = function (add) {
    const tryB = (id, fn) => { try { const lm = fn(); if (lm) add(id, lm); } catch (e) { console.warn("Realm failed: " + id, e); } };
    tryB("everest", B.everest);
    tryB("citadel", B.citadel);
    tryB("darktower", B.darktower);
    tryB("firemount", B.firemount);
    tryB("elfvale", B.elfvale);
    // the jade realm hosts two discoveries: the Sky Bridge and the monastery
    try {
      const J = B.jade();
      add("skybridge", Object.assign(J, { marker: V3(J.arch.x, G(J.arch.x, J.arch.z) + J.arch.rise + 300, J.arch.z) }));
      add("monastery", { group: null, cx: J.mon.x, cz: J.mon.z, marker: V3(J.mon.x, J.mon.y + J.mon.h + 200, J.mon.z) });
    } catch (e) { console.warn("Realm failed: jade", e); }
    tryB("skyfortress", B.skyfortress);
    tryB("observatory", B.observatory);
    tryB("redwoods", B.redwoods);
    tryB("icefortress", B.icefortress);
    tryB("bikini", B.bikini);
  };
  /** Is (x, z) inside a dive zone (where the sea can be entered)? */
  R.diveAt = function (x, z) { const b = R.S && R.S.bikini; return !!b && (x - b.x) ** 2 + (z - b.z) ** 2 < 3150 * 3150; };
  // the realms join the atlas: discovery, radar markers, the Atlas screen
  if (RJ.atlas && RJ.atlas.DEFS) for (const d of R.DEFS) if (!RJ.atlas.DEFS.some((x) => x.id === d.id)) RJ.atlas.DEFS.push(d);
})(window.RJ);

/* Ridgeline Jets — world destinations: Tokyo, Dubai and Rio de Janeiro.
 * The terrain is procedural, so each city is placed on a stretch of real coast in the generated world that suits
 * it (Dubai on dry flat coast, Rio where mountains meet the sea, Tokyo on low green coast) rather than at its true
 * geography. Each gets a flattened city site, a few thousand instanced buildings in its own character (window
 * grids that light up at night) and its signature landmarks at true height:
 *   Tokyo: Tokyo Skytree (634 m), Tokyo Tower (333 m), Mount Fuji (3,776 m) on the horizon.
 *   Dubai: Burj Khalifa (828 m), Burj Al Arab (321 m) on its island, Palm Jumeirah, the Sheikh Zayed Road towers.
 *   Rio:   Sugarloaf (396 m) and Morro da Urca, Corcovado (710 m) with Christ the Redeemer, beachfront and favelas. */
(function (RJ) {
  "use strict";
  /* downloaded models over two code-built landmarks (js/landmark-models.js; credits in assets/CREDITS-A.md) */
  const LMODELS = { tokyotower: "Tokyo Tower/Japanese Radio Tower by zebadiahsantos", burjkhalifa: "Burj Khalifa by NanoRay" };
  function landmarkModel(key, parent, pos, rotY, fit, hide, at, extra) {
    if (!RJ.lmodels) return;
    RJ.lmodels.add(Object.assign({ key, url: "assets/landmarks/" + key + ".glb", credit: LMODELS[key], parent, pos, rotY, fit, hide: hide.filter(Boolean), at, near: 9000 }, extra || {}));
  }
  const CI = (RJ.cities = { sites: {}, built: {} });
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
  const SPEC = {
    tokyo: { name: "Tokyo", sub: "Skytree, Tokyo Tower and Mount Fuji", R: 3000, grid: 52, icon: "city", xp: 400 },
    dubai: { name: "Dubai", sub: "Burj Khalifa, Burj Al Arab and the Palm", R: 3000, grid: 80, icon: "city", xp: 400 },
    rio: { name: "Rio de Janeiro", sub: "Sugarloaf, Corcovado and Christ the Redeemer", R: 2600, grid: 58, icon: "city", xp: 400 },
    hk: { name: "Hong Kong", sub: "Victoria Harbour, the Peak and a forest of towers", R: 2600, grid: 58, icon: "city", xp: 400 },
    chicago: { name: "Chicago", sub: "Willis Tower, the river and the lakefront", R: 3000, grid: 100, icon: "city", xp: 400 },
    tampa: { name: "Tampa", sub: "Downtown on the Hillsborough River, Bayshore Boulevard and the Sunshine Skyway", R: 2600, grid: 90, icon: "city", xp: 400 }
  };
  CI.SPEC = SPEC;
  /* OpenStreetMap cores (osmcity.js): the real city around `origin` (the Python packer's projection origin), turned so
   * its real waterfront bearing `sea` faces the site's sea, anchored on a landmark the game already places there. */
  const OSMP = {
    tokyo: { origin: [35.6586, 139.7454], sea: 125, anchor: [450, -1100], extra: 2600 }, // Tokyo Tower
    dubai: { origin: [25.1972, 55.2744], sea: 315, anchor: [-800, 0], extra: 1200 },   // Burj Khalifa
    rio: { origin: [-22.948, -43.182], sea: 150, extra: 1500, crop: [-1845, -2950, 1743, 2250] }, // the game's own mountains stand north and south of it
    hk: { origin: [22.283, 114.159], sea: 0, extra: 600 },
    chicago: { origin: [41.8789, -87.6359], sea: 90, extra: 300, river: [[1480, 1060], [150, 960]] },
    tampa: { origin: [27.9506, -82.4572], sea: 180, extra: 300, river: [[-239, -535], [-700, -100]] }
  };
  CI.osmZone = function (id, S, c, T) {
    const D = OSMP[id], O = RJ.osm;
    if (!D || !O || !O.enabled() || O.status[id] === "failed") return null;
    const [ax, az] = D.anchor ? c(D.anchor[0], D.anchor[1]) : [S.x, S.z];
    const b = D.sea * Math.PI / 180, rot = Math.atan2(S.sz, S.sx) - Math.atan2(-Math.cos(b), Math.sin(b));
    const pl = O.placement(0, 0, ax, az, rot), lat0 = D.origin[0], lon0 = D.origin[1], mE = 111320 * Math.cos(lat0 * Math.PI / 180), mN = 110950;
    const R = Math.min(SPEC[id].R + D.extra, (T && T.outer ? T.outer * 0.85 : 1e9));
    const bb = O.DEF[id].bboxes[0], box = [(bb[1] - lon0) * mE, (bb[0] - lat0) * mN, (bb[3] - lon0) * mE, (bb[2] - lat0) * mN]; if (D.crop && RJ.cityEdge) for (let k = 0; k < 4; k++) box[k] = k < 2 ? Math.max(box[k], D.crop[k]) : Math.min(box[k], D.crop[k]);
    const free = !!RJ.cityEdge; // the outskirts are map tiles as well (js/cityedge.js): the real map keeps its whole rectangle
    const inside = (x, z) => { if (!free && (x - S.x) ** 2 + (z - S.z) ** 2 > R * R) return false; const [e, n] = pl.toLocal(x, z); return e > box[0] && e < box[2] && n > box[1] && n < box[3]; };
    return { id, ax, az, rot, R: free ? 1e5 : R, box, pl, crop: !!(D.crop && free), river: D.river, in: inside };
  };
  if (RJ.atlas && RJ.atlas.DEFS) for (const id in SPEC) if (!RJ.atlas.DEFS.some((d) => d.id === id)) RJ.atlas.DEFS.push({ id, name: SPEC[id].name, sub: SPEC[id].sub, icon: SPEC[id].icon, r: 6000, xp: SPEC[id].xp });

  /* ======================= placement ======================= */
  CI.plan = function (gen, home, sites) {
    const zones = Object.values(gen.zones || {});
    const taken = sites.map((s) => [s.x, s.z, (s.r || s.len || 0) + 9000]);
    for (const id of ["dubai", "rio", "tokyo", "hk", "chicago", "tampa"]) {
      let best = null;
      const mtn = id === "rio" || id === "hk";
      for (let r = 34000; r <= (id === "dubai" || id === "hk" || id === "chicago" || id === "tampa" ? 150000 : 96000) && !(best && best.sc < 0.2); r += 2500) for (let k = 0; k < 40; k++) {
        const a = (k / 40) * TAU + r * 1e-5, x = home.x + Math.cos(a) * r, z = home.z + Math.sin(a) * r;
        const f = gen.fields(x, z);
        if (f.land < 0.97 || f.h < 2 || f.h > 90 || f.him > 0 || f.nyc > 0 || f.sf > 0 || f.snowZ > 0 || f.ash > 0) continue;
        if ((id === "tokyo" || id === "chicago" || id === "tampa") && f.dry > 0.5) continue;
        if (zones.some((zn) => Math.hypot(zn.x - x, zn.z - z) < zn.r + 6000) || taken.some(([sx, sz, sr]) => Math.hypot(sx - x, sz - z) < sr)) continue;
        // the sea must be 3–6.5 km away in some direction (the city sits on the coast, flattened core stays dry)
        let sea = null;
        for (let j = 0; j < 16 && !sea; j++) {
          const b = (j / 16) * TAU, dx = Math.cos(b), dz = Math.sin(b);
          for (let d = 2600; d <= 6500; d += 650) if (gen.height(x + dx * d, z + dz * d) < -4) { if (d >= SPEC[id].R + 500) sea = { dx, dz, d }; break; }
        }
        if (!sea) continue;
        // Dubai: low desert all round (no mountain backdrop)
        if (id === "dubai") { let bad = false; for (let j = 0; j < 8 && !bad; j++) { const b = (j / 8) * TAU; for (const d of [2500, 5000]) if (gen.height(x + Math.cos(b) * d, z + Math.sin(b) * d) > 300) { bad = true; break; } } if (bad || f.h > 60) continue; }
        let hi = 0;
        if (mtn) for (let j = 0; j < 12; j++) { const b = (j / 12) * TAU; for (const d of [3500, 5000]) hi = Math.max(hi, gen.height(x - sea.dx * d + Math.cos(b) * 900, z - sea.dz * d + Math.sin(b) * 900)); }
        const sc = (mtn ? Math.abs(hi - 500) / 600 : 0) + f.h / 300 + Math.abs(sea.d - 4000) / 8000 + (id === "dubai" ? 1 - f.dry : 0);
        if (!best || sc < best.sc) best = { id, x, z, h: f.h, sc, sx: sea.dx, sz: sea.dz, coast: sea.d };
      }
      if (!best) continue;
      best.elev = Math.max(4, best.h);
      best.px = -best.sz; best.pz = best.sx; // along the coast
      CI.sites[id] = best;
      taken.push([best.x, best.z, 30000]);
      sites.push(best.siteRef = { type: "flat", kind: id, x: best.x, z: best.z, r: SPEC[id].R, fall: 700, elev: best.elev, urban: (STYLE[id] && STYLE[id].metro) || 0, plain: { chicago: 17000, tokyo: 15000, dubai: 16000, tampa: 17000 }[id] || 0, plainK: { chicago: 0.12, tokyo: 0.3, dubai: 0.22, tampa: 0.08 }[id] });
    }
    CI.bounds(gen);
  };
  /** Megacity bounds: each metro ring stops short of its neighbours (half way to another city, 2 km off the NYC / SF zones). */
  CI.bounds = function (gen) {
    const zones = Object.values(gen.zones || {}), ids = Object.keys(CI.sites);
    for (const id of ids) {
      const S = CI.sites[id], T = STYLE[id], others = [];
      for (const j of ids) if (j !== id) others.push({ x: CI.sites[j].x, z: CI.sites[j].z, city: true });
      for (const zn of zones) others.push({ x: zn.x, z: zn.z, r: zn.r });
      S.others = others;
      let cap = (T && T.metro) || 7000;
      for (const o of others) { const D = Math.hypot(o.x - S.x, o.z - S.z); cap = Math.min(cap, o.city ? D / 2 - 500 : D - o.r - 2000); }
      S.metroCap = Math.max(SPEC[id].R + 1500, cap);
      if (S.siteRef) { S.siteRef.urban = Math.min(S.siteRef.urban, S.metroCap); if (S.siteRef.plain) S.siteRef.plain = Math.min(S.siteRef.plain, S.metroCap); }
    }
  };
  CI.spawn = function (id) {
    const S = CI.sites[id]; if (!S) return null;
    const x = S.x + S.sx * 9000 + S.px * 2500, z = S.z + S.sz * 9000 + S.pz * 2500;
    return { x, z, yaw: Math.atan2(-(S.x - x), -(S.z - z)), alt: 650 };
  };

  /** Where a city's start region is, without building the city (world.findRegion builds it, for a flight that starts there). */
  CI.where = (id) => (id === "nyc" ? RJ.nyc && RJ.nyc.spawn(true) : id === "sf" ? RJ.sf && RJ.sf.spawn(true) : CI.spawn(id));

  /* ======================= geometry helpers ======================= */
  function colorize(g, c) {
    const n = g.attributes.position.count, a = new Float32Array(n * 3), col = new THREE.Color(c);
    for (let i = 0; i < n; i++) { a[i * 3] = col.r; a[i * 3 + 1] = col.g; a[i * 3 + 2] = col.b; }
    g.setAttribute("color", new THREE.BufferAttribute(a, 3)); return g;
  }
  function merge(list) {
    list = list.map((g) => (g.index ? g.toNonIndexed() : g));
    let nv = 0; for (const g of list) nv += g.attributes.position.count;
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    let o = 0;
    for (const g of list) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3)); out.setAttribute("color", new THREE.BufferAttribute(col, 3));
    out.computeBoundingSphere(); return out;
  }
  const P = [];
  function box(w, h, d, x, y, z, c, ry = 0) { const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); if (ry) g.rotateY(ry); g.translate(x, y, z); P.push(colorize(g, c)); }
  function cyl(rt, rb, h, x, y, z, c, seg = 16) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y + h / 2, z); P.push(colorize(g, c)); }
  /** Mountain from a radial profile hp(r) (0..1 of H), roughened, coloured by height and slope. */
  function mountain(R, H, hp, cols, rough = 0.06, sx = 1, sz = 1) {
    const pts = []; for (let i = 0; i <= 40; i++) { const r = (i / 40) * R; pts.push(new THREE.Vector2(Math.max(r, 0.01), hp(r / R) * H)); }
    const g = new THREE.LatheGeometry(pts.reverse(), 64);
    const p = g.attributes.position, c = new Float32Array(p.count * 3), tmp = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x);
      const n = 1 + rough * (Math.sin(a * 7 + y * 0.004) + 0.6 * Math.sin(a * 17 + y * 0.011) + 0.35 * Math.sin(a * 31 - y * 0.02));
      p.setXYZ(i, x * n * sx, y, z * n * sz);
      cols(y / H, tmp, a); c[i * 3] = tmp.r; c[i * 3 + 1] = tmp.g; c[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3)); g.computeVertexNormals();
    return g;
  }

  let hillMat = null;
  /** Wooded slopes with rock where they are steep: vertex colours, with the tree crowns and the grain of the rock added in the shader. */
  const hillMaterial = () => { if (hillMat) return hillMat; hillMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    hillMat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vHW;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvHW = (modelMatrix * vec4(position, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vHW;\nfloat hh2(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat hn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hh2(i), hh2(i + vec2(1.0, 0.0)), f.x), mix(hh2(i + vec2(0.0, 1.0)), hh2(i + vec2(1.0, 1.0)), f.x), f.y); }")
        .replace("#include <color_fragment>", "#include <color_fragment>\n{ float hd = length(vHW - cameraPosition), wood = smoothstep(0.02, 0.09, diffuseColor.g - diffuseColor.r), n1 = hn2(vHW.xz * 0.012), n2 = hn2(vHW.xz * 0.05), n3 = mix(hn2(vHW.xz * 0.16), 0.5, smoothstep(1500.0, 5000.0, hd)); float rk = 0.6 * hn2(vec2(vHW.x + vHW.z, vHW.y * 0.5) * 0.03) + 0.4 * n3; diffuseColor.rgb *= mix(0.72 + 0.5 * rk, (0.62 + 0.45 * n1 + 0.3 * n2) * (0.55 + 0.9 * n3), wood); }"); };
    hillMat.customProgramCacheKey = () => "rjHill1"; return hillMat; };
  /** A hill standing on the real ground: a grid that starts level with the ground at its foot, with spurs and gullies.
   *  o: { x, z, R, top (height of the summit), hp(u) → 1…0, ground(x, z), rough, rock (from which share of the height it is bare) }
   *  → { mesh, at(x, z) } where at() is the drawn surface itself, so streets and houses can climb it. */
  function* hill(grp, o) {
    const n = 2 * Math.ceil(o.R / 46) + 1, d = 2 * o.R / (n - 1), x0 = o.x - o.R, z0 = o.z - o.R, Y = new Float32Array(n * n), g0 = o.ground(o.x, o.z), H = o.top - g0, rough = o.rough == null ? 0.16 : o.rough, sm = RJ.smooth, ph = o.x % 7;
    for (let j = 0; j < n; j++) { if ((j & 3) === 0) yield; for (let i = 0; i < n; i++) { const x = x0 + i * d, z = z0 + j * d, dx = x - o.x, dz = z - o.z, u = Math.hypot(dx, dz) / o.R, g = o.ground(x, z); if (u >= 1) { Y[j * n + i] = g - 6; continue; }
      const a = Math.atan2(dz, dx), w = Math.sin(a * 3 + ph) * 0.8 + Math.sin(a * 7 + u * 3 + ph * 2) * 0.7 + Math.sin(a * 13 - u * 5) * 0.45 + Math.sin(a * 23 + u * 9) * 0.22, v = u * (1 + rough * w * sm(0.04, 0.35, u) * (1 - sm(0.8, 1, u)));
      Y[j * n + i] = g + H * o.hp(Math.min(1, Math.max(0, v))) - 5 * sm(0.95, 1, u); } }
    const at = (x, z) => { const u = (x - x0) / d, v = (z - z0) / d; if (u < 0 || v < 0 || u >= n - 1 || v >= n - 1 || (x - o.x) ** 2 + (z - o.z) ** 2 > o.R * o.R) return -Infinity; const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * n + i; return a + b < 1 ? Y[k] + (Y[k + 1] - Y[k]) * a + (Y[k + n] - Y[k]) * b : Y[k + n + 1] + (Y[k + n] - Y[k + n + 1]) * (1 - a) + (Y[k + 1] - Y[k + n + 1]) * (1 - b); };
    const P = new Float32Array(n * n * 3), N = new Float32Array(n * n * 3), Co = new Float32Array(n * n * 3), I = [];
    for (let j = 0; j < n; j++) { if ((j & 7) === 0) yield; for (let i = 0; i < n; i++) { const k = j * n + i, y = Y[k], hx = (Y[j * n + Math.min(n - 1, i + 1)] - Y[j * n + Math.max(0, i - 1)]) / (2 * d), hz = (Y[Math.min(n - 1, j + 1) * n + i] - Y[Math.max(0, j - 1) * n + i]) / (2 * d), l = 1 / Math.hypot(hx, 1, hz), t = (y - g0) / H, bare = Math.max(sm(0.95, 1.5, Math.hypot(hx, hz)), sm(o.rock || 0.95, (o.rock || 0.95) + 0.12, t));
      P[k * 3] = i * d - o.R; P[k * 3 + 1] = y; P[k * 3 + 2] = j * d - o.R; N[k * 3] = -hx * l; N[k * 3 + 1] = l; N[k * 3 + 2] = -hz * l; Co[k * 3] = 0.075 + bare * 0.24; Co[k * 3 + 1] = 0.15 + bare * 0.15; Co[k * 3 + 2] = 0.045 + bare * 0.23;
      if (i < n - 1 && j < n - 1) { const ii = i + 0.5 - (n - 1) / 2, jj = j + 0.5 - (n - 1) / 2; if (Math.hypot(ii, jj) * d < o.R + d) I.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } } }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(P, 3)); G.setAttribute("normal", new THREE.BufferAttribute(N, 3)); G.setAttribute("color", new THREE.BufferAttribute(Co, 3)); G.setIndex(I); G.computeBoundingSphere();
    const mesh = new THREE.Mesh(G, hillMaterial()); mesh.name = "city-hill"; mesh.position.set(o.x, 0, o.z); mesh.receiveShadow = true; grp.add(mesh); return { mesh, at };
  }

  /* ======================= city designs ======================= */
  // Every city: palette (stone / glass / window warm / cool / crown light), block size and street width, flat core
  // radius, height field (base by distance + district bumps), the skyscraper canyon, a slalom row, hero towers,
  // neon districts, elevated roads and a bridge. Heights are exaggerated past reality on purpose.
  const STYLE = {
    tokyo: {
      P: { stone: [0x9ea3a8, 0xbcb8ae, 0x7f878f, 0xd2cdc2, 0x6a727b, 0xa79e91], glass: [0x7e94a8, 0x9fb0be, 0x5d7186, 0x8aa0a0], warm: 0xfff1d6, cool: 0xd8ecff, crown: 0xff3b6b, styles: [4, 4, 0, 1, 3, 5], gstyles: [2, 2, 1, 6, 2], forms: ["setback", "podium", "cyl", "notch", "twist", "taper", "oct", "stepped", "deck", "ellipse"], crownP: 0.6, metal: 0xd6dde4, roof: 0x4a4f57, roof2: 0x6b4a3a },
      trees: { kind: "tree", cols: [0x3f6e33, 0x4f7d38, 0x5c8a3e] }, parks: [{ s: -2500, p: -2500, rs: 300, rp: 380, name: "Yoyogi Park" }, { s: -600, p: -250, rs: 140, rp: 190, name: "Hibiya Park" }],
     
      block: 64, street: 12, aveEvery: 4, outer: 6800, base: (d) => RJ.lerp(46, 10, RJ.smooth(600, 6500, d)),
      metro: 16000, rail: { A: -2600, B: 1300 },
      districts: [{ s: -7600, p: -6200, r: 1500, kind: "cbd", h: [130, 300] }, { s: -6800, p: 7200, r: 1300, kind: "cbd", h: [110, 250] }, { s: 1200, p: -11000, r: 2600, kind: "industrial" }, { s: -4500, p: 3000, r: 2200, kind: "residential" }, { s: -11500, p: 500, r: 3500, kind: "suburb" }],
      metroStyle: { house: [8, 11], houseH: [6, 9], perBlock: 6, res: [10, 32], resForms: ["box", "slab", "box"], green: 0.62 },
      bumps: [{ s: -1800, p: -1300, r: 900, h: 330 }, { s: -300, p: 300, r: 700, h: 240 }, { s: 300, p: -2200, r: 600, h: 180 }, { s: -900, p: 1700, r: 600, h: 160 }],
      canyon: { s: -1100, half: 1900, width: 175, h: [180, 360] }, slalom: { n: 7, gap: 360, off: 0.27, h: [300, 460], w: 34 },
      neon: [{ s: -600, p: -1800, r: 650 }, { s: -1500, p: -650, r: 500 }, { s: 250, p: 700, r: 420 }],
      highway: [[-1900, -3000, -1900, 3000], [-3000, 900, 2200, 900]],
      heroes: [
        { s: -2000, p: -1500, w: 46, h: 243, form: "setback", glass: false, st: 0, crown: 1, name: "Tokyo Metropolitan Government Building" },
        { s: -2000, p: -1400, w: 46, h: 243, form: "setback", glass: false, st: 0 },
        { s: -1500, p: -1200, w: 48, h: 300, form: "cyl", glass: true, spire: 40, name: "Mode Gakuen Cocoon" },
        { s: -1700, p: -900, w: 60, h: 480, form: "setback", glass: true, spire: 70 },
        { s: -350, p: 350, w: 62, h: 420, form: "podium", glass: true, name: "Roppongi Hills" }
      ],
      bridge: { p: 1500, span: 1000, deck: 52, towerH: 126, color: 0xf2f2ee, island: 600, name: "Rainbow Bridge" }
    },
    dubai: {
      P: { stone: [0xd8cbb0, 0xe6ddc8, 0xcbb98f, 0xf0ebe0], glass: [0x8fb0c8, 0xb8c8d6, 0x6f8fae, 0xc9d2da, 0x5f86a8], warm: 0xffe7c0, cool: 0xcfe6ff, crown: 0xffc24a, styles: [2, 1, 3, 0, 5], gstyles: [2, 6, 7, 2, 1], forms: ["taper", "twist", "cyl", "tri", "setback", "deck", "ellipse", "skygarden", "notch"], crownP: 0.7, metal: 0xe0d0a0, roof: 0xd9c9a8, roof2: 0xc8b48c },
      trees: { kind: "palm", cols: [0x5d7a32, 0x6e8a3a] }, parks: [{ s: -300, p: -1750, rs: 240, rp: 260, name: "Safa Park" }],
      highway: [[-2200, -4200, -2200, 4200]],
      block: 110, street: 22, aveEvery: 3, outer: 6500, base: (d) => RJ.lerp(22, 8, RJ.smooth(800, 6000, d)), sparse: 0.35,
      metro: 16000, rail: { A: -3000, B: 1700 },
      districts: [{ s: -6200, p: -8200, r: 1800, kind: "cbd", h: [200, 430] }, { s: -9000, p: 5200, r: 1400, kind: "cbd", h: [120, 300] }, { s: -3000, p: 11500, r: 3000, kind: "industrial" }, { s: -10000, p: -3000, r: 3500, kind: "suburb" }],
      metroStyle: { house: [12, 16], houseH: [6, 9], perBlock: 4, flat: true, pool: 0.4, res: [15, 45], resForms: ["box", "podium", "slab"], green: 0.48 },
      bumps: [{ s: -900, p: 0, r: 1300, h: 280 }, { s: -1500, p: -2600, r: 900, h: 380 }],
      canyon: { s: -700, half: 2600, width: 170, h: [260, 420] }, slalom: { n: 6, gap: 420, off: 0.28, h: [360, 520], w: 40 },
      neon: [],
      heroes: [
        { s: -1500, p: -2500, w: 52, h: 520, form: "twist", glass: true, name: "Cayan Tower" },
        { s: -1600, p: -2850, w: 56, h: 470, form: "setback", glass: true, spire: 60, name: "Princess Tower" },
        { s: -1100, p: 900, w: 55, h: 355, form: "tri", glass: true, spire: 40, name: "Emirates Tower One" },
        { s: -1250, p: 1050, w: 50, h: 309, form: "tri", glass: true, spire: 30 }
      ]
    },
    rio: {
      P: { stone: [0xf2efe8, 0xe8dfcc, 0xd6d2c9, 0xf0e2c2, 0xc9d6dc, 0xe2d4b8], glass: [0x9fb6c4, 0x7f9aac, 0xb7c6cc], warm: 0xffd9a8, cool: 0xe8f2ff, crown: 0x7cff9a, styles: [5, 5, 1, 0, 3, 5, 0], gstyles: [2, 1, 2], forms: ["podium", "setback", "box", "cyl", "notch", "slab", "ellipse"], crownP: 0.35, metal: 0xd0d0d0, roof: 0xa8553a, roof2: 0xb86a45 },
      trees: { kind: "mix", cols: [0x3f7a2e, 0x4f8a36, 0x5d9a3e] }, parks: [{ s: -450, p: -1650, rs: 230, rp: 380, name: "Aterro do Flamengo" }],
      highway: [[-650, -4200, -650, 300]],
      block: 72, street: 14, aveEvery: 4, outer: 6000, base: (d) => RJ.lerp(30, 9, RJ.smooth(600, 5500, d)),
      metro: 13000, rail: { A: -2600, B: -900 },
      districts: [{ s: -6500, p: 4800, r: 1300, kind: "cbd", h: [90, 220] }, { s: -4000, p: -6500, r: 2200, kind: "residential" }, { s: -1000, p: -10000, r: 2200, kind: "industrial" }, { s: -9000, p: -1500, r: 3000, kind: "suburb" }],
      metroStyle: { house: [7, 10], houseH: [5, 8], perBlock: 6, res: [20, 60], resForms: ["slab", "box", "slab"], green: 0.6 },
      bumps: [{ s: -1200, p: 1500, r: 700, h: 260 }, { s: 0, p: -600, r: 600, h: 120 }],
      beach: { h: [70, 150], depth: 450 },
      canyon: { s: -1300, half: 1500, width: 140, h: [150, 280] }, slalom: { n: 6, gap: 380, off: 0.26, h: [220, 340], w: 30 },
      neon: [],
      heroes: [{ s: -1250, p: 1600, w: 50, h: 320, form: "setback", glass: true, crown: 1, name: "Centro tower" }],
      bridge: { p: -2600, span: 1600, deck: 60, towerH: 140, color: 0xc8ccd0, island: 700, name: "Rio–Niterói Bridge" },
      stadium: { s: -1850, p: 1330, name: "Maracanã" }
    },
    hk: {
      P: { stone: [0xc9c6bf, 0xb2b6ba, 0xe0dcd3, 0x9aa1a8, 0xd4c9b6], glass: [0x6f8aa0, 0x5a7690, 0x8ea6b8, 0x47627a], warm: 0xfff0d2, cool: 0xd6eaff, crown: 0x3bd1ff, styles: [4, 4, 4, 5, 1, 0, 3], gstyles: [2, 2, 6, 1], forms: ["setback", "oct", "notch", "podium", "taper", "cyl", "tri", "slab", "skygarden", "deck"], crownP: 0.65, metal: 0xc8ccd0, roof: 0x55595e, roof2: 0x7a6a5a },
      trees: { kind: "tree", cols: [0x2f6a2c, 0x3d7a33] }, parks: [{ s: -700, p: 1000, rs: 170, rp: 210, name: "Hong Kong Park" }],
      highway: [[450, -3600, 450, 3600]],
      fade: 0.75, block: 58, street: 11, aveEvery: 4, outer: 5600, base: (d) => RJ.lerp(170, 55, RJ.smooth(400, 4500, d)), spikes: 0.14, spikeMax: 480,
      metro: 12500, rail: { A: -600, B: 1300 },
      districts: [{ s: -7200, p: -5200, r: 1500, kind: "newtown" }, { s: -6200, p: 6600, r: 1500, kind: "newtown" }, { s: -9800, p: 300, r: 1800, kind: "newtown" }, { s: 1500, p: -8800, r: 2000, kind: "industrial" }],
      metroStyle: { house: [8, 11], houseH: [6, 9], perBlock: 4, res: [40, 110], resForms: ["slab", "box", "oct"], green: 0.55 },
      bumps: [{ s: 400, p: 0, r: 1000, h: 360 }, { s: -400, p: -1400, r: 900, h: 280 }, { s: -300, p: 1500, r: 900, h: 260 }],
      canyon: { s: -200, half: 2000, width: 130, h: [220, 380] }, slalom: { n: 7, gap: 320, off: 0.27, h: [280, 420], w: 30 },
      neon: [{ s: 0, p: -900, r: 700 }, { s: 300, p: 900, r: 600 }],
      peak: { s: -3400, p: 0, R: 2600, H: 552, name: "Victoria Peak" },
      island: { R: 1500, gap: 1300, name: "Kowloon" },
      heroes: [
        { s: 700, p: 200, w: 62, h: 412, form: "setback", glass: true, spire: 30, crown: 1, name: "Two IFC" },
        { s: 300, p: -500, w: 58, h: 367, form: "tri", glass: true, spire: 60, name: "Bank of China Tower" },
        { s: 200, p: 700, w: 56, h: 374, form: "tri", glass: true, spire: 50, crown: 1, name: "Central Plaza" }
      ],
      bridge: { p: 0, span: 1200, deck: 62, towerH: 206, color: 0xd8dade, toIsland: true, name: "Tsing Ma Bridge" }
    },
    chicago: {
      P: { stone: [0xb9b2a6, 0x8e8a84, 0xcfc7b8, 0x6f6a64, 0xd9d3c6], glass: [0x3f4a55, 0x55626e, 0x2f3740, 0x6a7a88], warm: 0xffe4b8, cool: 0xdce8f2, crown: 0xffffff, styles: [0, 3, 1, 0, 5, 3], gstyles: [2, 1, 2, 6], forms: ["setback", "box", "podium", "notch", "stepped", "stepped", "taper", "ellipse"], crownP: 0.4, metal: 0xb0b4b8, roof: 0x4a4c50, roof2: 0x6a4a3a, tank: 0x6a5a48 },
      trees: { kind: "tree", cols: [0x4f7a34, 0x5f8a3a, 0x8a7a30] }, parks: [{ s: "coast", p: -1000, rs: 230, rp: 620, name: "Grant Park" }],
      highway: [[-2500, -4200, -2500, 4200]],
      fade: 0.28, block: 100, street: 20, aveEvery: 2, outer: 6400, base: (d) => RJ.lerp(60, 10, RJ.smooth(500, 6000, d)),
      metro: 16000, rail: { A: -2400, B: 1500 },
      districts: [{ s: -7200, p: -7200, r: 1200, kind: "cbd", h: [100, 210] }, { s: 800, p: -11200, r: 3200, kind: "industrial" }, { s: -5000, p: 5000, r: 2400, kind: "residential" }, { s: -11000, p: 0, r: 4500, kind: "suburb" }],
      metroStyle: { house: [9, 12], houseH: [7, 10], perBlock: 6, res: [12, 30], resForms: ["box", "box", "slab"], green: 0.6 },
      bumps: [{ s: -600, p: 0, r: 1100, h: 300 }, { s: -300, p: 1400, r: 600, h: 200 }],
      canyon: { s: -1000, half: 2200, width: 160, h: [200, 340] }, slalom: { n: 6, gap: 380, off: 0.27, h: [230, 330], w: 34 },
      neon: [],
      river: { p: 300, from: 0, to: -3600, width: 75 },
      heroes: [
        { s: -800, p: -600, w: 68, h: 442, form: "bundle", glass: true, mast: 90, name: "Willis Tower" },
        { s: -300, p: 1200, w: 58, h: 344, form: "taper", glass: true, mast: 100, st: 3, name: "John Hancock Center" },
        { s: -350, p: 380, w: 50, h: 423, form: "setback", glass: true, spire: 0, crown: 1, name: "Trump Tower" },
        { s: -50, p: -50, w: 56, h: 346, form: "box", glass: false, st: 3, name: "Aon Center" },
        { s: -520, p: 160, w: 34, h: 179, form: "cyl", glass: false, st: 1, name: "Marina City" },
        { s: -520, p: 230, w: 34, h: 179, form: "cyl", glass: false, st: 1 }
      ],
      pier: { p: 900, len: 1000, name: "Navy Pier" }
    },
    // Tampa: a compact, mid-height glass-and-stucco downtown on the Hillsborough River, Bayshore Boulevard's palm
    // promenade along the bay, Port Tampa Bay to the east, the Westshore business district inland and a vast flat
    // sprawl of low Florida houses; the Sunshine Skyway's yellow cable fans span the bay
    tampa: {
      P: { stone: [0xe8dcc4, 0xd9c8a8, 0xf0e6d6, 0xc9b79a, 0xe6d2b5, 0xf3efe6], glass: [0x3a5a6e, 0x4f7487, 0x2e4756, 0x6d93a6, 0x5d7f73], warm: 0xffe2b0, cool: 0xd8eef4, crown: 0xffffff, styles: [0, 3, 0, 1, 3, 0], gstyles: [2, 1, 6, 2], forms: ["box", "setback", "podium", "notch", "taper", "box", "ellipse"], crownP: 0.35, metal: 0xc4c8cc, roof: 0x8a8478, roof2: 0xb5653e, tank: 0x8a7a68 },
      trees: { kind: "mix", cols: [0x3f7a2e, 0x4f8a36, 0x6a9a40] },
      parks: [{ s: "coast", p: -1700, rs: 110, rp: 1100, name: "Bayshore Boulevard" }, { s: "coast", p: -250, rs: 150, rp: 220, name: "Curtis Hixon Waterfront Park" }],
      highway: [[-2400, -4200, -2400, 4200]],
      fade: 0.45, block: 90, street: 20, aveEvery: 2, outer: 6000, base: (d) => RJ.lerp(42, 8, RJ.smooth(400, 4500, d)),
      metro: 16000, rail: { A: -1600, B: 1400 },
      districts: [{ s: -4200, p: -6200, r: 1300, kind: "cbd", h: [50, 120] }, { s: 300, p: 4600, r: 2600, kind: "industrial" }, { s: -1500, p: 2400, r: 1300, kind: "residential" }, { s: -9000, p: 0, r: 5200, kind: "suburb" }, { s: -6000, p: 6500, r: 3000, kind: "suburb" }],
      metroStyle: { house: [10, 14], houseH: [5, 8], perBlock: 6, res: [10, 24], resForms: ["box", "box", "slab"], green: 0.7 },
      bumps: [{ s: -500, p: -250, r: 650, h: 120 }],
      canyon: { s: -700, half: 1300, width: 140, h: [110, 170] }, slalom: { n: 5, gap: 340, off: 0.27, h: [120, 175], w: 30 },
      neon: [],
      river: { p: -600, from: 0, to: -4200, width: 110 },
      heroes: [
        { s: -520, p: -300, w: 52, h: 177, form: "notch", glass: false, crown: 1, name: "Bank of America Plaza" },
        { s: -380, p: -60, w: 50, h: 176, form: "setback", glass: true, crown: 1, name: "100 North Tampa" },
        { s: -620, p: 120, w: 48, h: 163, form: "box", glass: true, name: "One Tampa City Center" },
        { s: -300, p: 240, w: 46, h: 161, form: "taper", glass: true, crown: 1, name: "SunTrust Financial Centre" },
        { s: -760, p: -470, w: 42, h: 138, form: "cyl", glass: false, st: 1, name: "Rivergate Tower" },
        { s: -200, p: 520, w: 34, h: 140, form: "box", glass: true, name: "Element" }
      ],
      bridge: { p: 2700, span: 1100, deck: 59, towerH: 131, color: 0xf2c230, island: 650, name: "Sunshine Skyway Bridge" }
    }
  };
  CI.STYLE = STYLE;

  function* buildCity(id, S, X) {
    const K = RJ.cityKit, T = STYLE[id], W = RJ.world, B = new K.Batch(), Pal = T.P;
    // the OpenStreetMap core: whatever the generator would put inside it goes to B2 (kept only as the fallback)
    const OZ = CI.osmZone(id, S, X.c, T), B2 = OZ ? new K.Batch() : null;
    if (B2) {
      const add0 = B.add.bind(B), foot0 = B.foot2.bind(B);
      B.add = function (shape, glass, x, y, z, ...rest) { if (OZ.in(x, z)) { B2.seed = B.seed; B2.base = B.base; return B2.add(shape, glass, x, y, z, ...rest); } return add0(shape, glass, x, y, z, ...rest); };
      B.foot2 = function (x, z, rr, top) { if (OZ.in(x, z)) return B2.foot2(x, z, rr, top); return foot0(x, z, rr, top); };
    }
    const pick = (a, r) => a[Math.floor(r() * a.length)];
    const yaw0 = Math.atan2(S.px, S.pz), at = (x, z, ox, oz) => [x + Math.cos(yaw0) * ox + Math.sin(yaw0) * oz, z - Math.sin(yaw0) * ox + Math.cos(yaw0) * oz];
    const treeKind = (r) => T.trees.kind === "mix" ? (r() < 0.4 ? "palm" : "tree") : T.trees.kind;
    const r = W.gen.mulberry32(id.split("").reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7) >>> 0);
    const { grp, c, groundAt, keep, peakH } = X;
    // real land use under the satellite imagery (satellite.js): no buildings on imagery water; woods thin out the outskirts
    const LU = RJ.sat && RJ.sat.landUseFn ? RJ.sat.landUseFn(id) : null, luStats = { water: 0, veg: 0 };
    const luSkip = (x, z, outer) => { if (!LU) return false; const k = LU(x, z); if (k === 2 && (outer || bdOf(x, z) > coreR * 0.5)) { luStats.water++; return true; } if (k === 1 && outer && ((x * 7.13 + z * 3.71) % 1 + 1) % 1 < 0.8) { luStats.veg++; return true; } return false; };
    const bdOf = (x, z) => Math.hypot(x - S.x, z - S.z);
    const yaw = Math.atan2(S.px, S.pz), g = T.block, coreR = SPEC[id].R;
    const cs = Math.round(T.canyon.s / g) * g, cw = T.canyon.width, canyonEnd = T.canyon.half;
    const heights = (s, p, d) => { let h = T.base(d) * RJ.lerp(0.4, 1.3, r()); for (const b of T.bumps) { const q = ((s - b.s) ** 2 + (p - b.p) ** 2) / (b.r * b.r); if (q < 6) h += b.h * Math.exp(-q) * RJ.lerp(0.45, 1.15, Math.pow(r(), 0.7)); } return h; };
    const inNeon = (s, p) => T.neon.some((n) => (s - n.s) ** 2 + (p - n.p) ** 2 < n.r * n.r);
    const neon = [], NEONC = [0xff2a6d, 0x05d9e8, 0xfff35c, 0xff8a00, 0x9d4edd, 0x3cff6b, 0xff4dd8];
    const lots = [];
    // ---------- waterfront survey: the last dry ground along the coast every 40 m ----------
    const edge = new Map();
    const P0 = Math.floor(T.outer / 40) * 40;
    for (let p = -P0; p <= P0; p += 40) { yield;
      let prev = null;
      for (let s = Math.max(-T.outer, S.coast - 1600); s < S.coast + 1600; s += 15) { yield;
        const [x, z] = c(s, p), gy = groundAt(x, z);
        if (gy < 0.6) { if (prev != null) edge.set(p, prev); break; }
        prev = gy > 1.2 ? s : prev;
      }
    }
    const edgeAt = (p) => edge.get(Math.round(p / 40) * 40);
    // the port takes the longest straight stretch of shore away from the centre and the landmarks; a marina the next
    {
      const runs = []; let cur = null;
      for (let p = -P0; p <= P0; p += 40) { yield;
        const e = edge.get(p), pe = edge.get(p - 40), [ex, ez] = e != null ? c(e, p) : [0, 0];
        const free = e != null && Math.abs(p) > 900 && Math.abs(p) < T.outer * 0.85 && !(T.bridge && Math.abs(p - T.bridge.p) < 500) && !(T.pier && Math.abs(p - T.pier.p) < 400) && !(T.river && Math.abs(p - T.river.p) < 250) &&
          !(id === "dubai" && (Math.abs(p + 1600) < 500 || Math.abs(p - 1800) < 400)) && !(id === "rio" && p > 900 && p < 2700) && !keep.some(([kx, kz, kr]) => Math.hypot(kx - ex, kz - ez) < kr + 200);
        if (free && cur && pe != null && Math.abs(e - pe) < 90) cur.b = p; else if (free) runs.push(cur = { a: p, b: p }); else cur = null;
      }
      runs.sort((u, v) => (v.b - v.a) - (u.b - u.a));
      const pr = runs[0];
      const r40 = (v) => Math.round(v / 40) * 40;
      T.port = pr && pr.b - pr.a >= 600 ? [r40(Math.max(pr.a, (pr.a + pr.b) / 2 - 700)), r40(Math.min(pr.b, (pr.a + pr.b) / 2 + 700))] : null;
      const mr = runs.find((u) => u !== pr && u.b - u.a >= 160) || (pr && pr.b - pr.a > 1900 ? { a: pr.b - 300, b: pr.b } : null);
      T.marina = mr ? Math.round((mr.a + mr.b) / 80) * 40 : null;
    }
    const inPort = (s, p) => T.port && p > T.port[0] - 40 && p < T.port[1] + 40 && edgeAt(p) != null && s > edgeAt(p) - 470;
    const parks = (T.parks || []).map((k) => Object.assign({}, k, { s: k.s === "coast" ? (edgeAt(k.p) != null ? edgeAt(k.p) - k.rs - 40 : S.coast - 400) : k.s }));
    const inPark = (s, p) => parks.find((k) => Math.abs(s - k.s) < k.rs && Math.abs(p - k.p) < k.rp);
    const hwL = (T.highway || []).map(([s0, p0, s1, p1]) => [Math.round(s0 / g) * g, Math.round(p0 / g) * g, Math.round(s1 / g) * g, Math.round(p1 / g) * g]);
    // ---------- the metro road and rail network (in s/p): a ring road round the core, radial expressways out to the
    // suburbs, two elevated rail lines on street lines; dry runs only (short water gaps are bridged) ----------
    const MR = T.metro || T.outer, foreign = (x, z) => S.others && S.others.some((o) => o.city ? Math.hypot(o.x - x, o.z - z) < Math.hypot(S.x - x, S.z - z) : Math.hypot(o.x - x, o.z - z) < o.r + 2000);
    const dryAt = (ss, pp) => { const [x, z] = c(ss, pp), y = groundAt(x, z); return y > 1.2 && y < S.elev + 70 && y > S.elev - 60 && !(OZ && RJ.cityEdge && RJ.cityEdge.wet(id, OZ, x, z)) && peakH(x, z) < groundAt(x, z) + 30 && !foreign(x, z) && !(OZ && OZ.in(x, z)); };
    const runsOf = (poly, minLen) => { // split a polyline into dry runs, bridging water gaps under 500 m
      const pts = []; for (let i = 0; i < poly.length - 1; i++) { const [s0, p0] = poly[i], [s1, p1] = poly[i + 1], L = Math.hypot(s1 - s0, p1 - p0); for (let t = 0; t < L; t += 60) pts.push([s0 + (s1 - s0) * t / L, p0 + (p1 - p0) * t / L]); } pts.push(poly[poly.length - 1]);
      const ok = pts.map(([a, b]) => dryAt(a, b)), n = pts.length;
      for (let i = 0; i < n;) { if (ok[i]) { i++; continue; } let j = i; while (j < n && !ok[j]) j++; if (i > 0 && j < n && (j - i) * 60 <= 500) for (let k = i; k < j; k++) ok[k] = true; i = j; }
      const out = []; let cur = null; for (let i = 0; i < n; i++) { if (ok[i]) { if (!cur) out.push(cur = []); cur.push(pts[i]); } else cur = null; }
      return out.filter((r) => r.length * 60 >= minLen);
    };
    const ringR = T.outer * 0.93, ring = []; for (let k = 0; k <= 48; k++) { yield; const a = (k / 48) * TAU; ring.push([Math.cos(a) * ringR, Math.sin(a) * ringR]); }
    const radials = [Math.PI, Math.PI * 0.72, Math.PI * 1.28, Math.PI * 0.5, Math.PI * 1.5].map((a) => [[Math.cos(a) * (coreR + 400), Math.sin(a) * (coreR + 400)], [Math.cos(a) * MR * 0.97, Math.sin(a) * MR * 0.97]]);
    const roadRuns = [...runsOf(ring, 1500), ...radials.flatMap((pl) => runsOf(pl, 1500))];
    const sn = (v) => Math.round(v / g) * g;
    const railRuns = T.rail ? [...runsOf([[sn(T.rail.A), -MR * 0.9], [sn(T.rail.A), MR * 0.9]], 2000), ...runsOf([[-MR * 0.9, sn(T.rail.B)], [Math.min(S.coast - 350, MR), sn(T.rail.B)]], 2000)] : [];
    // spatial hash of every corridor segment (s/p) for clearing lots
    const SEG = new Map(), SH = 250, segKey = (a, b) => a * 9973 + b;
    const addSeg = (s0, p0, s1, p1, m) => { for (let a = Math.floor((Math.min(s0, s1) - m) / SH); a <= Math.floor((Math.max(s0, s1) + m) / SH); a++) for (let b = Math.floor((Math.min(p0, p1) - m) / SH); b <= Math.floor((Math.max(p0, p1) + m) / SH); b++) { const k = segKey(a, b); if (!SEG.has(k)) SEG.set(k, []); SEG.get(k).push([s0, p0, s1, p1, m]); } };
    for (const [s0, p0, s1, p1] of hwL) addSeg(s0, p0, s1, p1, 12);
    for (const R of roadRuns) for (let i = 0; i < R.length - 1; i++) addSeg(R[i][0], R[i][1], R[i + 1][0], R[i + 1][1], 14);
    for (const R of railRuns) for (let i = 0; i < R.length - 1; i++) addSeg(R[i][0], R[i][1], R[i + 1][0], R[i + 1][1], 8);
    const nearHw = (s, p, m) => { const L = SEG.get(segKey(Math.floor(s / SH), Math.floor(p / SH))); if (!L) return false; return L.some(([s0, p0, s1, p1, mm]) => { const dx = s1 - s0, dp = p1 - p0, t = RJ.clamp(((s - s0) * dx + (p - p0) * dp) / (dx * dx + dp * dp || 1), 0, 1); return Math.hypot(s - s0 - dx * t, p - p0 - dp * t) < m - 12 + mm; }); };
    X.lm.network = { roadRuns, railRuns, c };
    if (T.stadium) { const [mx, mz] = c(T.stadium.s, T.stadium.p); keep.push([mx, mz, 200]); }
    const climb = []; // buildings on the slopes, set once the outskirts are laid out
    // Victoria Peak behind Hong Kong
    if (T.peak) {
      const [px, pz] = c(T.peak.s, T.peak.p), py = Math.max(groundAt(px, pz), S.elev);
      const hp = (u) => Math.pow(1 - u, 1.5), hl = yield* hill(grp, { x: px, z: pz, R: T.peak.R, top: py - 5 + T.peak.H, hp, ground: groundAt, rock: 1.2 });
      X.peaks.push({ x: px, z: pz, R: T.peak.R, H: T.peak.H, hp, base: py - 5, sx: 1, sz: 1, at: hl.at });
      // towers climbing the Peak's lower slopes, in clusters along the roads that wind up it
      for (let q = 0; q < 34; q++) { const a = r() * TAU, rr = RJ.lerp(0.5, 0.86, r()) * T.peak.R, h0 = RJ.lerp(60, 150, r()); for (let i = 0; i < 6; i++) { yield;
        const t = a + (i - 2.5) * 46 / rr, x = px + Math.cos(t) * rr, z = pz + Math.sin(t) * rr; if (Math.cos(t) * S.sx + Math.sin(t) * S.sz < 0.05) continue;
        const h = h0 * RJ.lerp(0.85, 1.1, r()), w = RJ.lerp(20, 26, r()); if (RJ.cityEdge && OZ) climb.push([x, z, w, w * RJ.lerp(0.9, 1.2, r()), h, r() < 0.5 ? 4 : 7]);
        else K.tower(B, { x, z, y: hl.at(x, z) - 4, w, d: w, h, ry: yaw, glassP: 0.2, P: Pal, form: "box" }, r); } }
    }
    const special = []; // park / plaza / parking blocks, filled after the towers
    // the town around the real map: map tiles too (js/cityedge.js), so it has the same facades, streets, traffic and people
    const toSP = (x, z) => { const dx = x - S.x, dz = z - S.z; return [dx * S.sx + dz * S.sz, dx * S.px + dz * S.pz]; };
    const nearKeep = (x, z, m) => keep.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr + m), others = (x, z, d) => S.others && S.others.some((o) => o.city ? Math.hypot(o.x - x, o.z - z) < d : Math.hypot(o.x - x, o.z - z) < o.r + 2000);
    // the hills are ground to the town: streets and houses climb them as far as they are not too steep
    const hillAt = (x, z) => { let h = -Infinity; for (const p of X.peaks) if (p.at) h = Math.max(h, p.at(x, z)); return h; }, gHill = (x, z) => Math.max(groundAt(x, z), hillAt(x, z));
    // the island at the end of the bridge (Kowloon's far side, Odaiba …) is ground to the town as well: a quay, then streets
    let isle = null;
    if ((T.island || T.bridge) && OZ && RJ.cityEdge && T.metro) {
      const p = T.bridge ? T.bridge.p : 0; let land = S.coast - 600; for (let s = S.coast - 900; s < S.coast + 800; s += 25) { const [x, z] = c(s, p); if (groundAt(x, z) < -2) { land = s - 30; break; } }
      const R = T.island ? T.island.R : T.bridge.island || 600, s = land + (T.bridge ? T.bridge.span : 1200) + R * 0.85, [x, z] = c(s, p);
      isle = { s, p, x, z, R, land, top: 3.2 }; X.peaks.push({ x, z, R, H: 3.2, base: 0, sx: 1, sz: 1, hp: () => 1, at: (ax, az) => Math.hypot(ax - x, az - z) < R ? 3.2 : -Infinity });
    }
    const onIsle = (x, z, m) => !!isle && Math.hypot(x - isle.x, z - isle.z) < isle.R - (m || 0);
    const isleKind = (s, p) => { const u = Math.hypot(s - isle.s, p - isle.p) / isle.R; if (u > 0.93) return null; const v = Math.abs(Math.sin(s * 0.0131 + p * 0.0373) * 43758.5) % 1; if (T.island && u > 0.3 && u < 0.8) { if (v < 0.07) return { kind: "park", q: 0 }; if (v < 0.38) return { kind: "residential", q: 0.3 }; }
      return T.island ? (u < 0.34 ? { kind: "cbd", q: u * 1.6, D: { h: [70, 250] } } : u < 0.8 ? { kind: "newtown", q: u * 0.7 } : { kind: "park", q: 0 }) : u < 0.5 && id !== "tampa" ? { kind: "newtown", q: 1 } : u < 0.86 ? { kind: "residential", q: 0.5 } : { kind: "park", q: 0 }; };
    const EDGE = OZ && RJ.cityEdge && T.metro ? (X.lm.edge = RJ.cityEdge(id, { c, toSP, OZ, g, street: T.street, aveEvery: T.aveEvery, coreR, MR, M: T.metroStyle, canyon: { s: cs, w: cw }, ground: gHill, kindAt: (s, p, d) => (onIsle(...c(s, p)) ? isleKind(s, p) : edgeKind(s, p, d)),
      free: (s, p, x, z, rad) => {
        const gy = gHill(x, z); if (gy < 1.5 || riverAt(s, p) || inPort(s, p) || nearKeep(x, z, rad)) return false; const hp = peakH(x, z, true); if (hp > gy - 3 && hp > -1e9) return false;
        if (!rad) { let lo = gy, hi = gy; for (const [a, b] of [[-40, -40], [40, -40], [40, 40], [-40, 40]]) { const y = gHill(...c(s + a, p + b)); lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo < 15 && (onIsle(x, z) || !others(x, z, Math.hypot(s, p)) && !luSkip(x, z, true)); }
        return !nearHw(s, p, rad + 3) && !(Math.abs(s - cs) < cw / 2 + rad * 0.8 && Math.hypot(s, p) < T.outer && !T.slalomAt(s, p));
      },
      open: (s, p, x, z) => !riverAt(s, p) && !inPort(s, p) && !nearKeep(x, z, -10) && !(peakH(x, z, true) > groundAt(x, z) + 0.5) })) : null;
    if (EDGE && isle && T.island) isle.tower = EDGE.lot(isle.s, isle.p, 62, 62, 484, 2);
    if (EDGE) for (const [x, z, w, d, h, form] of climb) { const [s, p] = toSP(x, z); EDGE.lot(s, p, w, d, h, form); }
    if (X.lm.favela && EDGE) for (const [x, z, k] of X.lm.favela) { const q = toSP(x, z), k2 = (k * 7.3) % 1, C5 = [[0.72, 0.42, 0.24], [0.86, 0.66, 0.3], [0.32, 0.56, 0.62], [0.78, 0.74, 0.66], [0.58, 0.3, 0.24], [0.44, 0.6, 0.4], [0.84, 0.5, 0.46], [0.66, 0.4, 0.28]]; EDGE.lot(q[0], q[1], RJ.lerp(7, 9, k), RJ.lerp(7.5, 9.6, k2), RJ.lerp(5.5, 12, (k * 3.7) % 1), 0, { col: C5[Math.floor(k2 * 8)], kind: 1 }); }
    T.slalomAt = (s, p) => p > canyonEnd && p < canyonEnd + 250 + T.slalom.n * T.slalom.gap && Math.abs(Math.abs(s - cs) - cw * T.slalom.off) < 1 && Math.abs((p - canyonEnd - 250) / T.slalom.gap % 1) < 0.01;
    const RV = EDGE ? null : T.river; // with the real map its own river is there
    if (RV) RV.from = S.coast + 30; // the river runs out into the lake
    // the bridge / island / river lanes are kept open
    const riverAt = (s, p) => RV && s < RV.from + 50 && s > RV.to && Math.abs(p - RV.p) < RV.width / 2 + 25;
    for (let i = -Math.ceil(T.outer / g); i <= T.outer / g; i++) for (let j = -Math.ceil(T.outer / g); j <= T.outer / g; j++) { yield;
      const bs = (i + 0.5) * g, bp = (j + 0.5) * g, bd = Math.hypot(bs, bp);
      if (bd > T.outer) continue;
      const outer = bd > coreR - g; if (EDGE && outer && !OZ.in(...c(bs, bp))) continue;
      // outer districts thin out with distance; Dubai is sparse between its clusters
      if (outer && r() < RJ.smooth(coreR, T.outer, bd) * 0.75) continue;
      if (T.sparse && !outer && r() < T.sparse * RJ.smooth(800, 2600, bd)) continue;
      {
        const [x, z] = c(bs, bp), gy = groundAt(x, z), pk = !outer && gy > 1.5 && Math.abs(bs - cs) > cw / 2 + g * 0.6 ? inPark(bs, bp) : null;
        const roll = r();
        if (pk || (!outer && gy > 1.5 && Math.abs(bs - cs) > cw / 2 + g && !riverAt(bs, bp) && !inPort(bs, bp) && roll < 0.075)) {
          if (EDGE && EDGE.area(bs, bp, !pk && roll < 0.06 ? 4 : 1)) continue;
          special.push({ s: bs, p: bp, x, z, y: outer ? gy : S.elev, kind: pk ? "park" : roll < 0.035 ? "plaza" : roll < 0.06 ? "parking" : "park", big: !!pk });
          continue;
        }
      }
      const k = outer || bd > coreR * 0.65 ? 1 : 2, lw = g / k;
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        const s = i * g + (a + 0.5) * lw, p = j * g + (b + 0.5) * lw;
        if (Math.abs(s - cs) < cw / 2 + lw * 0.3) continue; // the canyon avenue (open across the whole city)
        if (riverAt(s, p) || inPort(s, p)) continue;
        if (nearHw(s, p, (lw - T.street) * 0.5 + 12)) continue;
        const [x, z] = c(s, p), gy = groundAt(x, z);
        if (gy < 1.5 || keep.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr)) continue;
        if (luSkip(x, z, outer)) continue;
        const hp = peakH(x, z); if (hp > gy - 3 && hp > -1e9) continue;
        const half = (lw - T.street) * 0.5;
        if (outer) { // on the natural ground: skip steep plots
          let lo = gy, hi = gy; for (const [ox, oz] of [[-half, -half], [half, -half], [half, half], [-half, half]]) { const yy = groundAt(x + ox, z + oz); lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
          if (hi - lo > 9 || lo < 1) continue;
        }
        let h = heights(s, p, bd);
        const nearCanyon = Math.abs(s - cs) < cw / 2 + lw * 1.6 && Math.abs(p) < canyonEnd;
        if (nearCanyon) h = Math.max(h, RJ.lerp(T.canyon.h[0], T.canyon.h[1], r()));
        if (T.beach && s > S.coast - T.beach.depth - 250 && s < S.coast - 200) h = Math.max(h, RJ.lerp(T.beach.h[0], T.beach.h[1], r()));
        if (outer) h = Math.min(h, 40);
        // supertall spikes in the business districts: a skyline silhouette you can read from 40 km
        else if (T.bumps.some((b) => (s - b.s) ** 2 + (p - b.p) ** 2 < b.r * b.r * 1.4) && r() < (T.spikes || 0.07)) h = RJ.lerp(300, T.spikeMax || 560, Math.pow(r(), 0.8));
        const w = half * 2 * RJ.lerp(0.7, 0.95, r()), dd = half * 2 * RJ.lerp(0.7, 0.95, r());
        const tall = h > 160;
        if (EDGE && !OZ.in(x, z)) { if (h > 60) { const [e, n] = OZ.pl.toLocal(x, z), b = OZ.box, away = Math.hypot(Math.max(0, b[0] - e, e - b[2]), Math.max(0, b[1] - n, n - b[3])); h = 60 + (h - 60) * RJ.lerp(Math.min(0.9, (T.fade || 0.6) + 0.35), T.fade || 0.6, RJ.smooth(0, 1500, away)); } if (k > 1 || h > 55) EDGE.lot(s, p, tall ? Math.min(w, dd) * 0.95 : w, tall ? Math.min(w, dd) * 0.95 : dd, h); continue; }
        const base = (outer ? Math.min(gy, groundAt(x + half, z + half), groundAt(x - half, z - half)) : S.elev) - 1;
        lots.push({ s, p, x, z, y: base, w: tall ? Math.min(w, dd) * 0.95 : w, d: tall ? Math.min(w, dd) * 0.95 : dd, h, outer, gy, half });
      }
    }
    const opts = (L) => ({ x: L.x, z: L.z, y: L.y, w: L.w, d: L.d, h: L.h, ry: yaw, glassP: RJ.lerp(0.1, 0.85, RJ.smooth(40, 220, L.h)), P: Pal });
    // ---------- the metro ring: miles of districts beyond the core, each with its own character ----------
    // secondary downtowns (cbd), high-rise new towns (Hong Kong), apartment belts (residential), suburbs of houses,
    // industry (warehouses, tank farms, chimneys), and green belts of open ground and woods between them
    const M = T.metroStyle || {}, metroCount = { blocks: 0 };
    const vn = (a, b) => { const i = Math.floor(a), j = Math.floor(b), fa = a - i, fb = b - j, H = (u, v) => { const q = Math.sin(u * 127.1 + v * 311.7 + id.length * 17.3) * 43758.5453; return q - Math.floor(q); }, sm = (t) => t * t * (3 - 2 * t); return RJ.lerp(RJ.lerp(H(i, j), H(i + 1, j), sm(fa)), RJ.lerp(H(i, j + 1), H(i + 1, j + 1), sm(fa)), sm(fb)); };
    const districtAt = (s, p, d) => {
      for (const D of T.districts || []) { const q = Math.hypot(s - D.s, p - D.p) / D.r; if (q < 1) return { D, q }; }
      return { D: { kind: d < T.outer + 3500 ? "residential" : "suburb" }, q: 1 };
    };
    /** What a block of the outskirts is: quarters by district, green belts along a slow field, thinning out to the edge. */
    const edgeKind = (s, p, d) => {
      const { D, q } = districtAt(s, p, d), green = vn(s / 1700, p / 1700) * 0.65 + vn(s / 600, p / 600) * 0.35, lim = (M.green || 0.6) - RJ.smooth(T.outer, MR, d) * 0.26 + RJ.smooth(T.outer, coreR, d) * 0.12; let kind = D.kind;
      if (Math.abs(s - cs) < cw / 2 + 25 && d < T.outer) return { kind: "park", q: 1, D: null };
      if (!D.r) kind = vn(s / 900 + 40, p / 900 - 7) > 0.12 + 0.62 * RJ.smooth(coreR * 0.9, T.outer + 1800, d) ? "residential" : "suburb";
      if (kind !== "cbd" && kind !== "newtown") { if (green > lim + 0.03) return null; if (green > lim) kind = "park"; }
      return { kind, q, D };
    };
    if (EDGE) { yield* EDGE.plan(); metroCount.blocks = EDGE.count; }
    if (T.metro && !EDGE) {
      const G2 = Math.max(96, g * 1.5), ST2 = 16, half2 = (G2 - ST2) / 2;
      for (let i = -Math.ceil(MR / G2); i <= MR / G2; i++) for (let j = -Math.ceil(MR / G2); j <= MR / G2; j++) { yield;
        const bs = (i + 0.5) * G2, bp = (j + 0.5) * G2, bd = Math.hypot(bs, bp);
        if (bd > MR || bd < T.outer - G2 * 0.25) continue;
        const { D, q } = districtAt(bs, bp, bd), kind = D.kind;
        // density: fades toward the edge; green belts follow a low-frequency field (not salt and pepper)
        const green = vn(bs / 1700, bp / 1700) * 0.65 + vn(bs / 600, bp / 600) * 0.35;
        if (kind !== "cbd" && kind !== "newtown" && green > (M.green || 0.6) - RJ.smooth(T.outer, MR, bd) * 0.12) {
          if (green > (M.green || 0.6) + 0.06 && r() < 0.5) { const [x, z] = c(bs, bp), gy = groundAt(x, z); if (gy > 2) for (let t = 0; t < 6; t++) { const [tx, tz] = at(x, z, (r() - 0.5) * G2, (r() - 0.5) * G2), ty = groundAt(tx, tz); if (ty > 1.5) { B.seed = r() * 97; B.base = ty; B.treeAt(tx, ty - 0.3, tz, RJ.lerp(9, 17, r()), pick(T.trees.cols, r), T.trees.kind === "palm" ? "tree" : treeKind(r)); } } B.seed = null; B.base = null; }
          continue;
        }
        if (r() < RJ.smooth(T.outer + 2000, MR, bd) * 0.5) continue;
        if (nearHw(bs, bp, half2 + 14) || riverAt(bs, bp) || inPort(bs, bp)) continue;
        const [x, z] = c(bs, bp), gy = groundAt(x, z);
        if (S.others && S.others.some((o) => o.city ? Math.hypot(o.x - x, o.z - z) < bd : Math.hypot(o.x - x, o.z - z) < o.r + 2000)) continue; // a neighbour's ground
        if (gy < 1.6 || keep.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr + 60)) continue;
        if (luSkip(x, z, true)) continue;
        if (peakH(x, z) > gy - 3 && peakH(x, z) > -1e9) continue;
        let lo = gy, hi = gy; for (const [ox, oz] of [[-half2, -half2], [half2, -half2], [half2, half2], [-half2, half2]]) { const yy = groundAt(...at(x, z, ox, oz)); lo = Math.min(lo, yy); hi = Math.max(hi, yy); }
        if (lo < 1 || hi - lo > (kind === "suburb" ? 18 : 12)) continue;
        metroCount.blocks++;
        const base = lo - 1;
        const pad = (col, st) => { B.seed = r() * 97; B.base = base; B.add("box", false, x, base, z, G2 - ST2 + 4, gy - base + 0.3, G2 - ST2 + 4, yaw, col, st, 0, 0); B.seed = null; B.base = null; };
        if (kind === "cbd") {
          pad(0x8c8a84, 11);
          const hmax = RJ.lerp(D.h[1], D.h[0], q) * RJ.lerp(0.45, 1.05, Math.pow(r(), 0.6));
          const n = r() < 0.4 ? 2 : 1;
          for (let k2 = 0; k2 < n; k2++) {
            const [tx, tz] = n === 2 ? at(x, z, (k2 ? 1 : -1) * half2 * 0.5, 0) : [x, z], w = n === 2 ? half2 * 0.85 : half2 * RJ.lerp(1.1, 1.6, r());
            K.tower(B, { x: tx, z: tz, y: base, w, d: n === 2 ? half2 * 1.6 : w, h: Math.max(40, hmax * (k2 ? 0.7 : 1)), ry: yaw, glassP: 0.85, P: Pal }, r);
          }
        } else if (kind === "newtown") {
          pad(0x9a978f, 11);
          const h = RJ.lerp(110, 190, r()) * RJ.lerp(1, 0.7, q);
          for (const sd of [-1, 1]) { const [tx, tz] = at(x, z, sd * half2 * 0.48, 0); K.tower(B, { x: tx, z: tz, y: base, w: half2 * 0.8, d: half2 * 1.5, h: h * RJ.lerp(0.85, 1.1, r()), ry: yaw, glass: false, st: pick([4, 4, 5], r), form: pick(["box", "notch", "slab"], r), P: Pal, crown: 0, spire: 0 }, r); }
        } else if (kind === "industrial") {
          pad(0x77756f, 11);
          const roll = r();
          if (roll < 0.62) K.tower(B, { x, z, y: base, w: half2 * 1.8, d: half2 * RJ.lerp(0.9, 1.6, r()), h: RJ.lerp(9, 17, r()), ry: yaw, glass: false, st: 3, form: "box", P: { stone: [0x9aa0a6, 0xb8b4ac, 0x7d8a96, 0x8a7d6a, 0xa8aeb4] }, lit: 0.12 }, r);
          else if (roll < 0.85) { B.seed = r() * 97; B.base = gy; for (let t = 0; t < 4; t++) { const [tx, tz] = at(x, z, (t % 2 ? 1 : -1) * half2 * 0.5, (t < 2 ? 1 : -1) * half2 * 0.5), dd = RJ.lerp(14, 26, r()), th = RJ.lerp(10, 18, r()); B.add("cyl", false, tx, gy, tz, dd, th, dd, 0, pick([0xe4e4e0, 0xd8d4c8, 0xc0c4c8], r), 9, 0, 0); B.foot2(tx, tz, dd / 2, gy + th); } B.seed = null; B.base = null; }
          else { // power plant / factory with chimneys
            K.tower(B, { x, z, y: base, w: half2 * 1.4, d: half2 * 1.2, h: RJ.lerp(18, 30, r()), ry: yaw, glass: false, st: 3, form: "box", P: { stone: [0x8a8f94, 0x9a8f80] }, lit: 0.2 }, r);
            B.seed = r() * 97; B.base = gy;
            for (const sd of [-1, 1]) { const [cx, cz] = at(x, z, sd * half2 * 0.75, half2 * 0.7), chH = RJ.lerp(55, 110, r()); B.add("cyl", false, cx, gy, cz, 5.5, chH, 5.5, 0, 0xb8b0a4, 9, 0, 0); B.add("cyl", false, cx, gy + chH - 6, cz, 5.8, 3, 5.8, 0, 0xb22b20, 9, 0, 0); B.lights.push(cx, gy + chH + 1, cz); B.foot2(cx, cz, 4, gy + chH); }
            B.seed = null; B.base = null;
          }
        } else if (kind === "residential") {
          pad(0x8c8a84, 11);
          const [h0, h1] = M.res || [12, 40], n = r() < 0.5 ? 2 : 1;
          for (let k2 = 0; k2 < n; k2++) {
            const [tx, tz] = n === 2 ? at(x, z, (k2 ? 1 : -1) * half2 * 0.5, 0) : [x, z];
            K.tower(B, { x: tx, z: tz, y: base, w: n === 2 ? half2 * 0.8 : half2 * 1.6, d: half2 * RJ.lerp(0.7, 1.5, r()), h: RJ.lerp(h0, h1, Math.pow(r(), 1.3)) * RJ.lerp(1, 0.75, RJ.smooth(T.outer, MR, bd)), ry: yaw, glass: r() < 0.15, P: Pal, form: pick(M.resForms || ["box"], r), crown: 0, spire: 0 }, r);
          }
          if (r() < 0.6) { const [tx, tz] = at(x, z, half2 * 0.9, half2 * 0.9); B.seed = r() * 97; B.treeAt(tx, gy, tz, RJ.lerp(6, 11, r()), pick(T.trees.cols, r), treeKind(r)); B.seed = null; }
        } else { // suburb: a street block of houses with gardens
          pad(0x5d7e45, 12);
          const nb = M.perBlock || 6, cols = nb >= 9 ? 3 : 2, rows = Math.ceil(nb / cols), [hw0, hw1] = M.house || [9, 12], [hh0, hh1] = M.houseH || [6, 9];
          for (let a2 = 0; a2 < cols; a2++) for (let b2 = 0; b2 < rows; b2++) {
            if (r() < 0.12) continue;
            const ox = ((a2 + 0.5) / cols - 0.5) * (G2 - ST2) * 0.95, oz = ((b2 + 0.5) / rows - 0.5) * (G2 - ST2) * 0.95;
            const [hx, hz] = at(x, z, ox, oz), hy = groundAt(hx, hz), hw = RJ.lerp(hw0, hw1, r()), hh2 = RJ.lerp(hh0, hh1, r());
            B.seed = r() * 97; B.base = hy;
            if (M.flat) { B.add("box", false, hx, hy - 0.5, hz, hw, hh2 * 0.8, hw * 0.85, yaw, pick([0xf2ebe0, 0xe8dcc8, 0xf6f2ea, 0xd9c9a8], r), 0, 0.5, 0); if (r() < (M.pool || 0)) { const [px2, pz2] = at(hx, hz, hw * 0.75, 0); B.add("box", false, px2, hy - 0.2, pz2, 4, 0.5, 7, yaw, 0x2f9ad0, 9, 0, 0); } }
            else B.add("gable", false, hx, hy - 0.4, hz, hw, hh2, hw * RJ.lerp(0.8, 1.2, r()), yaw + (r() < 0.5 ? 0 : Math.PI / 2), pick(Pal.stone, r), 0, RJ.lerp(0.3, 0.6, r()), 0);
            if (r() < 0.7) B.treeAt(...at(hx, hz, hw * 0.75, hw * 0.6).flatMap((v, ii) => ii ? [hy, v] : [v]), RJ.lerp(5, 10, r()), pick(T.trees.cols, r), treeKind(r));
            B.seed = null; B.base = null;
            B.foot2(hx, hz, hw * 0.55, hy + hh2);
          }
        }
      }
    }
    X.lm.metroBlocks = metroCount.blocks; X.lm.landUseSkipped = luStats;
    const roofCols = [Pal.roof || 0x8a4a32, Pal.roof2 || 0x5a5c60];
    for (const L of lots) { yield;
      if (L.outer) {
        // the edge of town: a paved lot under every building; houses with pitched roofs, low blocks, warehouses
        B.seed = r() * 97; B.base = L.y;
        B.add("box", false, L.x, L.y, L.z, L.half * 2 + 4, L.gy - L.y + 0.35, L.half * 2 + 4, yaw, 0x8c8a84, 11, 0, 0);
        B.seed = null; B.base = null;
        const kind = r();
        if (L.h < 26 && kind < 0.55 && L.half > 9) {
          const n = L.half > 20 ? 4 : 2, q = L.half / 2;
          for (let a = 0; a < n; a++) { yield;
            const ox = n === 4 ? (a % 2 ? q : -q) : (a ? q : -q), oz = n === 4 ? (a < 2 ? q : -q) : 0;
            const hx = L.x + Math.cos(yaw) * ox + Math.sin(yaw) * oz, hz = L.z - Math.sin(yaw) * ox + Math.cos(yaw) * oz, hh = RJ.lerp(6, 10, r()), hw = q * RJ.lerp(1.2, 1.6, r());
            B.seed = r() * 97; B.base = L.gy;
            B.add("gable", false, hx, L.gy, hz, hw, hh, hw * RJ.lerp(0.9, 1.3, r()), yaw + (r() < 0.5 ? 0 : Math.PI / 2), pick(Pal.stone, r), 0, RJ.lerp(0.3, 0.6, r()), 0);
            if (r() < 0.5) B.treeAt(hx + q * 0.7, L.gy, hz + q * 0.7, RJ.lerp(5, 9, r()), pick(T.trees.cols, r), treeKind(r));
            B.seed = null; B.base = null;
            B.foot2(hx, hz, hw * 0.5, L.gy + hh);
          }
          continue;
        }
        if (kind > 0.9 && L.half > 14) { K.tower(B, Object.assign(opts(L), { h: RJ.lerp(9, 14, r()), glass: false, st: 3, form: "box", w: L.half * 1.9, d: L.half * 1.6 }), r); continue; }
      }
      K.tower(B, opts(L), r);
      if (!EDGE && inNeon(L.s, L.p) && L.h > 18 && L.h < 160 && r() < 0.6) for (let n = 0; n < 1 + Math.floor(r() * 2); n++) { yield;
        const f = Math.floor(r() * 4), nx = [1, -1, 0, 0][f], np = [0, 0, 1, -1][f];
        const ox = S.sx * nx + S.px * np, oz = S.sz * nx + S.pz * np, off = (nx ? L.w : L.d) / 2 + 0.7;
        const hh = RJ.lerp(8, 26, r()), y = L.y + RJ.lerp(8, Math.max(10, Math.min(L.h - hh - 2, 60)), r());
        neon.push({ x: L.x + ox * off, y: y + hh / 2, z: L.z + oz * off, w: (nx ? L.d : L.w) * RJ.lerp(0.3, 0.7, r()), h: hh, ry: Math.atan2(ox, oz), col: NEONC[Math.floor(r() * NEONC.length)] });
      }
    }
    // ---------- parks, plazas and parking: the breathing spaces between the towers ----------
    const blockIn = g - T.street - 6;
    for (const sp of special) { yield;
      B.seed = r() * 97; B.base = sp.y;
      if (sp.kind === "park") {
        B.add("box", false, sp.x, sp.y - 0.4, sp.z, blockIn, 0.85, blockIn, yaw, 0x4e7a38, 12, 0, 0);
        if (r() < (sp.big ? 0.12 : 0.3)) { const [px, pz] = at(sp.x, sp.z, (r() - 0.5) * blockIn * 0.3, (r() - 0.5) * blockIn * 0.3); B.add("cyl", false, px, sp.y + 0.05, pz, blockIn * 0.35, 0.45, blockIn * 0.28, yaw, 0x2c4a58, 9, 0, 0); } // pond
        const n = Math.round(blockIn * blockIn / (sp.big ? 140 : 180));
        for (let i = 0; i < n; i++) { yield;
          const [tx, tz] = at(sp.x, sp.z, (r() - 0.5) * blockIn * 0.92, (r() - 0.5) * blockIn * 0.92);
          B.treeAt(tx, sp.y + 0.4, tz, RJ.lerp(7, 15, r()), pick(T.trees.cols, r), treeKind(r));
        }
      } else if (sp.kind === "plaza") {
        B.add("box", false, sp.x, sp.y - 0.4, sp.z, blockIn, 0.75, blockIn, yaw, 0xb4ada2, 11, 0, 0);
        B.add("cyl", false, sp.x, sp.y + 0.3, sp.z, 14, 0.8, 14, 0, 0xd4dadf, 11, 0, 0); B.add("cyl", false, sp.x, sp.y + 0.3, sp.z, 12, 0.6, 12, 0, 0x3a6a80, 9, 0, 0); // fountain
        B.add("cyl", false, sp.x, sp.y + 0.3, sp.z, 1.4, 5, 1.4, 0, 0xd4dadf, 9, 0, 0);
        for (let i = 0; i < 8; i++) { yield; const a = (i / 8) * TAU, [tx, tz] = at(sp.x, sp.z, Math.cos(a) * blockIn * 0.36, Math.sin(a) * blockIn * 0.36); B.add("box", false, tx, sp.y + 0.3, tz, 3, 0.8, 3, yaw, 0x8a8478, 11, 0, 0); B.treeAt(tx, sp.y + 1.1, tz, RJ.lerp(6, 9, r()), pick(T.trees.cols, r), treeKind(r)); }
        const [kx, kz] = at(sp.x, sp.z, blockIn * 0.3, -blockIn * 0.3); B.add("box", true, kx, sp.y + 0.3, kz, 9, 4, 6, yaw, 0x8aa0b0, 2, 0.6, 0);  // pavilion
      } else {
        B.add("box", false, sp.x, sp.y - 0.4, sp.z, blockIn, 0.75, blockIn, yaw, 0x3a3c40, 11, 0, 0);
        const CARS = [0xe8e8e8, 0x202224, 0x8a8f96, 0x9a1c1c, 0x1c3a7a, 0xc8c2b4, 0x4a4e52];
        for (let row = -2; row <= 2; row++) for (let cI = -Math.floor(blockIn / 6); cI <= blockIn / 6; cI++) {
          if (r() < 0.3) continue;
          const [cx, cz] = at(sp.x, sp.z, cI * 2.9, row * blockIn * 0.19);
          B.add("box", false, cx, sp.y + 0.35, cz, 1.9, 1.45, 4.5, yaw, pick(CARS, r), 9, 0, 0);
        }
      }
      B.seed = null; B.base = null;
      if (RJ.living && (sp.kind === "plaza" || sp.big)) RJ.living.addZone({ x: sp.x, z: sp.z, y: sp.y + 0.45, r: blockIn * 0.42, n: sp.kind === "plaza" ? 90 : 60 });
    }
    // ---------- waterfront: seawall and promenade, a container port with gantry cranes, a marina ----------
    const coastal = [...edge.keys()].sort((a, b) => a - b);
    for (const p of coastal) { yield;
      const e = edge.get(p); if (Math.abs(p) > T.outer * 0.92) continue;
      const [x, z] = c(e + 6, p), gy = Math.max(1.2, groundAt(...c(e, p)));
      if (T.bridge && Math.abs(p - T.bridge.p) < 60) continue;
      if (T.pier && Math.abs(p - T.pier.p) < 60) continue;
      if (id === "dubai" && Math.abs(p + 1600) < 120) continue;
      const port = T.port && p >= T.port[0] && p <= T.port[1];
      B.seed = r() * 97; B.base = -6;
      if (!T.beach || port) B.add("box", false, x, -6, z, 41, gy + 6.6, 8, yaw + Math.PI / 2, 0x9a978f, 11, 0, 0); // seawall / quay
      B.seed = null; B.base = null;
      if (!port && p % 80 === 0 && r() < 0.8) { const [tx, tz] = c(e - 10, p); B.treeAt(tx, gy, tz, RJ.lerp(7, 12, r()), pick(T.trees.cols, r), T.beach || id === "dubai" ? "palm" : treeKind(r)); }
    }
    if (T.port) {
      // container yard paving, stacks, cranes on the quay, warehouses and tanks behind
      const CR = [0xc23b22, 0x2f5fa8, 0xe8e4da, 0xd88a1a];
      const crc = pick(CR, r);
      for (let p = T.port[0]; p <= T.port[1]; p += 40) { yield;
        const e = edgeAt(p); if (e == null) continue;
        const [x, z] = c(e - 230, p), gy = Math.max(1.2, groundAt(...c(e - 20, p)));
        B.seed = r() * 97; B.base = gy - 1.5;
        B.add("box", false, x, gy - 1.5, z, 460, 1.9, 41, yaw, 0x8f8d88, 11, 0, 0);
        for (let ss = 50; ss < 260; ss += 17) { yield;
          if (r() < 0.2) continue;
          const [bx, bz] = c(e - ss, p), n = 1 + Math.floor(r() * 4);
          B.seed = r() * 97; B.base = gy + 0.4;
          B.add("box", false, bx, gy + 0.4, bz, 36.6, 2.59 * n, 12.5, yaw + Math.PI / 2, 0x777777, 13, 0, 0);
          B.foot2(bx, bz, 8, gy + 0.4 + 2.59 * n);
        }
        if (p % 120 === 0) { // gantry crane: four legs, portal, boom out over the water and back
          const e0 = e - 8;
          B.seed = r() * 97; B.base = gy;
          for (const ls of [-1, 1]) for (const lp of [-1, 1]) { const [lx, lz] = c(e0 + ls * 12, p + lp * 9); B.add("box", false, lx, gy, lz, 1.6, 46, 1.6, yaw, crc, 9, 0, 0); }
          const [mx, mz] = c(e0 + 18, p), [hx, hz] = c(e0 - 4, p);
          B.add("box", false, mx, gy + 44, mz, 92, 3.2, 21, yaw, crc, 9, 0, 0);
          B.add("box", false, hx, gy + 46.5, hz, 10, 6, 12, yaw, 0xdedede, 9, 0, 0);
          for (const lp of [-1, 1]) { yield; const [ax, az] = c(e0, p + lp * 9); B.add("box", false, ax, gy + 47, az, 1.2, 14, 1.2, yaw, crc, 9, 0, 0); }
          B.lights.push(...c(e0 + 62, p).flatMap((v, i) => i ? [gy + 48, v] : [v]), ...c(e0, p).flatMap((v, i) => i ? [gy + 62, v] : [v]));
          B.foot2(...c(e0 + 18, p), 34, gy + 62);
        }
        if (p % 160 === 0) { const [wx, wz] = c(e - 380, p); K.tower(B, { x: wx, z: wz, y: gy - 1, w: 70, d: 34, h: RJ.lerp(10, 16, r()), ry: yaw, glass: false, st: 3, form: "box", P: { stone: [0x9aa0a6, 0xb8b4ac, 0x7d8a96] }, lit: 0.15 }, r); }
        else if (p % 160 === 80 && r() < 0.6) { const [tx, tz] = c(e - 380, p); B.seed = r() * 97; B.base = gy; B.add("cyl", false, tx, gy, tz, 28, RJ.lerp(12, 18, r()), 28, 0, 0xe4e4e0, 9, 0, 0); B.foot2(tx, tz, 15, gy + 18); }
      }
      B.seed = null; B.base = null;
    }
    if (T.marina != null && edgeAt(T.marina) != null) {
      const e = edgeAt(T.marina), BOATS = [0xf4f4f2, 0xe8eef2, 0x2a3c5a, 0xf0ece0];
      B.seed = r() * 97; B.base = -5;
      const [bwx, bwz] = c(e + 190, T.marina); B.add("box", false, bwx, -5, bwz, 260, 7.5, 12, yaw + Math.PI / 2, 0x8d8a83, 11, 0, 0); // breakwater
      for (let k = -2; k <= 2; k++) { yield;
        const [px, pz] = c(e + 80, T.marina + k * 34);
        B.add("box", false, px, -0.6, pz, 150, 1.4, 2.6, yaw, 0xb8ae9c, 11, 0, 0);
        for (let j = 0; j < 14; j++) for (const sd of [-1, 1]) {
          if (r() < 0.25) continue;
          const [bx, bz] = c(e + 18 + j * 9.5, T.marina + k * 34 + sd * 6), L = RJ.lerp(7, 14, r());
          B.add("box", false, bx, -0.4, bz, L * 0.32, 1.8, L, yaw, pick(BOATS, r), 9, 0, 0);
          if (r() < 0.45) B.add("cyl", false, bx, 1.4, bz, 0.22, L * 1.3, 0.22, 0, 0xdedede, 9, 0, 0);
        }
      }
      B.seed = null; B.base = null;
    }
    // ---------- street trees along the avenues of the core ----------
    if (RJ.settings.quality !== "low" && !EDGE) {
      const hTmp = K.grid(B), avR = Math.min(coreR, S.coast - 300) * 0.9, ae = T.aveEvery || 4;
      for (let i = -Math.floor(avR / g); i <= avR / g; i++) { yield;
        if (i % ae) continue;
        const off = T.street * 0.9 + 2.2;
        for (let t = -avR; t < avR; t += 20) { yield;
          if (Math.abs(((t % g) + g) % g - g / 2) > g / 2 - T.street - 4) continue; // not in the crossings
          for (const sd of [-1, 1]) for (const axis of [0, 1]) {
            const ss = axis ? i * g + sd * off : t, pp = axis ? t : i * g + sd * off;
            if (Math.hypot(ss, pp) > avR || Math.abs(ss - cs) < cw / 2 + 4 && axis === 0) continue;
            const [x, z] = c(ss, pp), gy = groundAt(x, z);
            if (gy < 1.5 || hTmp(x, z) > -1e9 || riverAt(ss, pp)) continue;
            if (r() < 0.15) continue;
            B.seed = r() * 97; B.treeAt(x, S.elev, z, RJ.lerp(6, 10, r()), pick(T.trees.cols, r), treeKind(r)); B.seed = null;
          }
        }
      }
    }
    // the slalom: slender towers alternating across the avenue after the canyon
    const slalom = [];
    for (let i = 0; i < T.slalom.n; i++) { yield;
      const p = canyonEnd + 250 + i * T.slalom.gap, side = i % 2 ? 1 : -1, s = cs + side * cw * T.slalom.off;
      const [x, z] = c(s, p), gy = groundAt(x, z); if (gy < 1.5) continue;
      const h = RJ.lerp(T.slalom.h[0], T.slalom.h[1], r());
      if (!EDGE || !EDGE.lot(s, p, T.slalom.w, T.slalom.w, h, i % 3 === 0 ? 3 : i % 3 === 1 ? 2 : 4)) K.tower(B, { x, z, y: gy - 1, w: T.slalom.w, d: T.slalom.w, h, ry: yaw, glassP: 1, P: Pal, form: i % 3 === 0 ? "cyl" : i % 3 === 1 ? "taper" : "setback", crown: 1 }, r);
      slalom.push({ s, p, side, x, z, h, y: gy });
    }
    // hero towers
    let hero = null;
    for (const Hh of T.heroes) { yield;
      const [x, z] = c(Hh.s, Hh.p), gy = groundAt(x, z);
      const top = K.tower(B, Object.assign({ x, z, y: gy - 1, w: Hh.w, d: Hh.w, ry: yaw, P: Pal, glassP: 1, lit: 0.5, crown: Hh.crown }, Hh), r);
      if (Hh.mast) for (const sgn of [-1, 1]) B.add("cyl", true, x + S.px * sgn * Hh.w * 0.22, gy + Hh.h, z + S.pz * sgn * Hh.w * 0.22, 2.4, Hh.mast, 2.4, 0, 0xd8dade, 9, 0, 0);
      if (!hero || Hh.h > hero.h) hero = { x, z, h: Hh.h, y: gy, w: Hh.w, top };
    }
    // elevated expressways along street lines, with ramps down to the street at both ends
    const solids = X.solids, paths = [], hws = [];
    for (const [s0, p0, s1, p1] of T.highway || []) { yield;
      const sn = (v) => Math.round(v / g) * g, a0 = [sn(s0), sn(p0)], a1 = [sn(s1), sn(p1)], pts = [];
      const L = Math.hypot(a1[0] - a0[0], a1[1] - a0[1]), n = Math.round(L / g), at = (k) => [a0[0] + (a1[0] - a0[0]) * k / n, a0[1] + (a1[1] - a0[1]) * k / n];
      // clip to the dry core: stop short of the coast, the core edge and the hills
      const ok = (k) => { const [ss, pp] = at(k), [x, z] = c(ss, pp); return !(OZ && OZ.in(x, z)) && groundAt(x, z) > 1.5 && Math.hypot(ss, pp) < coreR + 600 && (edgeAt(pp) == null || edgeAt(pp) > ss + 80) && peakH(x, z) < S.elev; };
      let ka = 0, kb = n; while (ka < kb && !ok(ka)) ka++; while (kb > ka && !ok(kb)) kb--;
      for (let k = ka + 1; k < kb; k++) if (!ok(k)) { kb = k - 1; break; }
      if ((kb - ka) * g < 900) continue;
      for (const k of [ka, kb]) { yield; const [x, z] = c(...at(k)); pts.push({ x, z }); }
      const hw = yield* K.highwaySteps(grp, pts, { Y: S.elev + 22, ground: S.elev + 0.4, width: 22, lamp: id === "dubai" ? 0xffc870 : 0xffd9a0 });
      solids.push(...hw.solids); paths.push(...hw.paths); hws.push(hw);
    }
    // the metro network: ring road and radial expressways on viaducts following the ground, elevated rail lines with stations
    const gAll = (x, z) => Math.max(groundAt(x, z), peakH(x, z));
    const toW = (R) => R.map(([a, b]) => { const [x, z] = c(a, b); return { x, z }; });
    for (const R of roadRuns) { yield;
      const hw = yield* K.highwaySteps(grp, toW(R), { groundAt: gAll, clear: 11, width: 24, ramp: 380, lamp: id === "dubai" ? 0xffc870 : 0xffd9a0 });
      solids.push(...hw.solids); paths.push(...hw.paths); hws.push(hw);
    }
    const rails = [], trains = [];
    for (const R of railRuns) { yield;
      const rl = yield* K.railSteps(grp, toW(R), { groundAt: gAll, clear: 13, ramp: 420, stationEvery: 1400 });
      solids.push(...rl.solids); rails.push(rl);
      trains.push(K.trains(grp, rl, { speed: 24, cars: 6, headway: 240, livery: T.trainLivery || (id === "tokyo" ? 0xd8e0d0 : id === "hk" ? 0xc8102e : id === "chicago" ? 0xb8bcc0 : id === "dubai" ? 0xd6d0c4 : 0xe0e4e8) }));
    }
    X.lm.rails = rails;
    if (RJ.living) for (const rl of rails) for (const d of rl.stations) { yield; const o = {}; rl.track.sample(d, 7.2, o); RJ.living.addZone({ x: o.x, z: o.z, y: o.y + 1.1, r: 45, n: 40 }); }
    // street-level traffic along the avenues of the core
    const stR = Math.min(coreR, S.coast - 250);
    for (let i = -Math.floor(stR / g); i <= stR / g; i++) { yield;
      if (EDGE || i % (T.aveEvery || 4)) continue;
      const v = i * g, L = Math.sqrt(Math.max(0, stR * stR - v * v)) * 0.95; if (L < 400) continue;
      for (const axis of [0, 1]) { yield;
        const [ax, az] = axis ? c(v, -L) : c(-L, v), [bx, bz] = axis ? c(v, L) : c(L, v);
        const pth = K.path(ax, az, bx, bz, S.elev + 0.4);
        if (OZ) { let n = 0; for (let t = 0; t <= 10; t++) if (OZ.in(ax + (bx - ax) * t / 10, az + (bz - az) * t / 10)) n++; if (n > 2) continue; } // streets of the real core carry no procedural traffic
        paths.push(pth);
      }
    }
    // a bridge to an island (or across the harbour to Kowloon), and the island itself
    let bridge = null, island = null;
    if (T.island || T.bridge) {
      const bp = T.bridge ? T.bridge.p : 0;
      let land = S.coast - 600; for (let s = S.coast - 900; s < S.coast + 800; s += 25) { yield; const [x, z] = c(s, bp); if (groundAt(x, z) < -2) { land = s - 30; break; } }
      const span = T.bridge ? T.bridge.span : 1200, isR = T.island ? T.island.R : (T.bridge.island || 600);
      const icS = land + span + isR * 0.85;
      const [ix, iz] = c(icS, bp);
      island = { s: icS, p: bp, x: ix, z: iz, R: isR };
      const ig = new THREE.CylinderGeometry(isR, isR * 1.12, 14, 64); ig.translate(ix, -6, iz);
      if (isle) ig.translate(0, isle.top - 1.05, 0); const im = new THREE.Mesh(ig, new THREE.MeshStandardMaterial({ color: isle ? 0x34322d : 0x8a9a6a, roughness: 0.95 })); im.receiveShadow = true; grp.add(im);
      if (!isle) X.rects.push({ x: ix, z: iz, hw: isR * 0.98, hl: isR * 0.98, ux: S.sx, uz: S.sz, top: 1, round: true });
      // island districts: Odaiba / Niterói waterfront / Kowloon (dense, with the tallest tower)
      const n = isle ? 0 : T.island ? 900 : 160;
      for (let i = 0; i < n; i++) { yield;
        const a = r() * TAU, rr = Math.sqrt(r()) * isR * 0.85, x = ix + Math.cos(a) * rr, z = iz + Math.sin(a) * rr;
        const h = T.island ? RJ.lerp(40, 160, Math.pow(r(), 1.6)) + 140 * Math.exp(-(rr * rr) / (isR * isR * 0.12)) * r() : RJ.lerp(12, 70, Math.pow(r(), 2));
        const w = T.island ? RJ.lerp(24, 40, r()) : RJ.lerp(20, 50, r());
        if (rr < 120 && T.island) continue;
        K.tower(B, { x, z, y: 0, w, d: w, h, ry: yaw, glassP: 0.5, P: Pal }, r);
      }
      if (T.island) { // ICC on Kowloon
        const top = isle && isle.tower ? isle.top + 484 : K.tower(B, { x: ix, z: iz, y: 0, w: 66, d: 66, h: 484, ry: yaw, glassP: 1, P: Pal, form: "taper", crown: 1, spire: 0 }, r);
        if (!hero || 484 > hero.h) hero = { x: ix, z: iz, h: 484, y: 0, w: 66, top };
      }
      if (T.bridge) {
        const [ax, az] = c(land, bp), [bx2, bz2] = c(icS - isR * 0.9, bp);
        bridge = K.bridge(grp, { x: ax, z: az }, { x: bx2, z: bz2 }, { deck: T.bridge.deck, towerH: T.bridge.towerH, color: T.bridge.color, width: 30 });
        solids.push(...bridge.solids);
        paths.push(K.path(ax, az, bx2, bz2, T.bridge.deck + 0.4));
      }
    }
    // Chicago River with its low bridges (raised so you can fly the river), Navy Pier and its Ferris wheel
    if (EDGE && OZ.river) { const [a, b] = OZ.river.map((q) => OZ.pl.toWorld(q[0], q[1])); X.river = { a: V3(a[0], groundAt(a[0], a[1]) + 24, a[1]), b: V3(b[0], groundAt(b[0], b[1]) + 24, b[1]) }; }
    if (RV) {
      const [ax, az] = c(T.river.from, T.river.p), [bx, bz] = c(T.river.to, T.river.p), L = Math.hypot(bx - ax, bz - az);
      const rg = new THREE.PlaneGeometry(T.river.width, L); rg.rotateX(-Math.PI / 2);
      const rv = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0x2f6e6a, roughness: 0.15, metalness: 0.4, polygonOffset: true, polygonOffsetFactor: -4 }));
      rv.position.set((ax + bx) / 2, S.elev + 0.5, (az + bz) / 2); rv.rotation.y = Math.atan2(bx - ax, bz - az); grp.add(rv);
      for (let s = T.river.from - g; s > T.river.to; s -= g * 2) { yield;
        const [x, z] = c(s, T.river.p);
        B.add("box", false, x, S.elev + 16, z, T.river.width + 30, 2, 22, yaw + Math.PI / 2, 0x6a5a4a, 9, 0, 0);
        solids.push({ x, z, ux: S.px, uz: S.pz, hl: (T.river.width + 30) / 2, hw: 11, y0: S.elev + 15, y1: S.elev + 18.5 });
      }
      X.river = { a: V3(ax, S.elev + 8, az), b: V3(bx, S.elev + 8, bz) };
    }
    if (T.pier) {
      let land = S.coast - 400; for (let s = S.coast - 900; s < S.coast + 800; s += 25) { yield; const [x, z] = c(s, T.pier.p); if (groundAt(x, z) < -2) { land = s - 30; break; } }
      const [ax, az] = c(land + T.pier.len / 2, T.pier.p);
      B.add("box", false, ax, -2, az, 90, 8, T.pier.len, yaw + 0, 0xb8a888, 0, 0.3, 0);
      X.rects.push({ x: ax, z: az, hw: 45, hl: T.pier.len / 2, ux: S.sx, uz: S.sz, top: 6 });
      const [wx, wz] = c(land + T.pier.len * 0.35, T.pier.p);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(45, 1.6, 8, 48), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff4060, emissiveIntensity: 0 }));
      wheel.position.set(wx, 52, wz); wheel.rotation.y = yaw; grp.add(wheel); X.lm.wheel = wheel;
      for (const sgn of [-1, 1]) B.add("box", false, wx + S.sx * sgn * 18, 6, wz + S.sz * sgn * 18, 3, 48, 3, yaw, 0xdddddd, 9, 0, 0);
    }
    // Maracanã: elliptical bowl with its roof ring and the pitch
    if (T.stadium) {
      const [mx, mz] = c(T.stadium.s, T.stadium.p), my = groundAt(mx, mz);
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(160, 175, 32, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0xe9e6dc, side: THREE.DoubleSide, roughness: 0.7 }));
      bowl.scale.set(1, 1, 0.8); bowl.position.set(mx, my + 16, mz); bowl.rotation.y = yaw; bowl.castShadow = true; grp.add(bowl);
      const roof = new THREE.Mesh(new THREE.RingGeometry(110, 172, 48), new THREE.MeshStandardMaterial({ color: 0xf6f6f2, side: THREE.DoubleSide }));
      roof.rotation.x = -Math.PI / 2; roof.scale.set(1, 0.8, 1); roof.position.set(mx, my + 32, mz); grp.add(roof);
      const pitch = new THREE.Mesh(new THREE.CircleGeometry(100, 40), new THREE.MeshStandardMaterial({ color: 0x2f8a3a })); pitch.rotation.x = -Math.PI / 2; pitch.scale.set(1, 0.8, 1); pitch.position.set(mx, my + 0.6, mz); grp.add(pitch); X.lm.arena = { x: mx, y: my, z: mz, yaw, far: [bowl, roof, pitch] }; // the full stadium near by: js/cityshows.js
      X.rects.push({ x: mx, z: mz, hw: 170, hl: 140, ux: S.sx, uz: S.sz, top: my + 32 });
    }
    // Dubai's Palm villas and Rio's favelas (planned with the landmarks)
    if (X.lm.favela && !EDGE) for (const [x, z] of X.lm.favela) { yield; const y = peakH(x, z); if (y > 0) K.tower(B, { x, z, y: y - 1.5, w: RJ.lerp(5, 9, r()), d: RJ.lerp(5, 9, r()), h: RJ.lerp(4, 9, r()), ry: r() * TAU, glassP: 0, P: { stone: [0xe8b04a, 0xd9563a, 0x4f9ad8, 0x6fbf73, 0xe9e0cf, 0xc74a8e], glass: [0x888888] }, form: "box", st: 0, lit: 0.5 }, r); }
    if (id === "dubai") for (const rc of X.rects) if (rc.top === 2 && rc.hw < 40) for (let k = -rc.hl + 20; k < rc.hl - 10; k += 34) for (const sg2 of [-1, 1]) K.tower(B, { x: rc.x + rc.ux * k - rc.uz * sg2 * 16, z: rc.z + rc.uz * k + rc.ux * sg2 * 16, y: 2, w: 12, d: 12, h: RJ.lerp(6, 10, r()), ry: Math.atan2(rc.ux, rc.uz), glassP: 0, P: { stone: [0xf2ebe0, 0xe8dcc8], glass: [0x9fb6c4] }, form: "box", st: 0 }, r);

    X.lm.stats = { special: special.length, port: !!T.port, marina: T.marina != null, hw: hws.length, rails: rails.length, metroBlocks: X.lm.metroBlocks, inst: Object.values(B.L).reduce((a, L) => a + L.length / 13, 0) };
    // the zone's own procedural pieces: tall ones out of the far skyline / beacons, and their meshes only as the fallback
    if (B2) {
      const tl = B.tall; B.tall = []; for (let i = 0; i < tl.length; i += 6) (OZ.in(tl[i], tl[i + 1]) ? B2.tall : B.tall).push(...tl.slice(i, i + 6));
      const li = B.lights; B.lights = []; for (let i = 0; i < li.length; i += 3) if (!OZ.in(li[i], li[i + 2])) B.lights.push(li[i], li[i + 1], li[i + 2]);
    }
    const meshes = yield* K.meshesSteps(B, grp, Pal);
    const heightAt0 = K.grid(B);
    const zoneFb = { meshes: [], grid: null };
    const heightAt = (x, z) => zoneFb.grid ? Math.max(heightAt0(x, z), zoneFb.grid(x, z)) : heightAt0(x, z);
    if (B2 && !RJ.osm.ready(id)) { zoneFb.meshes = yield* K.meshesSteps(B2, grp, Pal); zoneFb.grid = K.grid(B2); meshes.push(...zoneFb.meshes); }
    X.lm.osmZone = OZ; X.lm.zoneFb = zoneFb; X.lm.cityMeshes = meshes;
    const far = yield* K.farSkylineSteps(B, W.scene, W.BACK);
    const streets = EDGE ? { visible: false } : K.streets(grp, S, { osm: OZ, R: stR, block: g, aveEvery: T.aveEvery || 4, street: T.street, lamp: id === "dubai" ? 0xffc870 : id === "tokyo" || id === "hk" ? 0xfff0e0 : 0xffb066 });
    for (const hw of hws) for (const hp of hw.paths) { yield; hp.lanes = [2.6, 6.2, 9.4]; hp.speed = [22, 30]; }
    const traffic = K.traffic(grp, paths, { cars: 1100, leftHand: id === "tokyo" || id === "hk", density: (P, d) => P.prof ? 0.8 : 0.55 + 0.3 * Math.random() * 0 });
    const nn = K.neon(grp, neon);
    const netMeshes = [...hws.flatMap((h) => h.meshes), ...rails.flatMap((h) => h.meshes)];
    const av = K.avLights(B, grp);

    /* ---------- the race route: sea approach, under the bridge, down the canyon, the slalom, up the hero ---------- */
    const route = [], Y0 = S.elev;
    const gate = (s, p, y, keepIt) => { const [x, z] = c(s, p); const v = V3(x, Math.max(y, groundAt(x, z) + 70), z); v.keep = !!keepIt; route.push(v); };
    if (bridge) {
      const bm = bridge.mid, sp = bridge.dir;
      route.push(Object.assign(bm.clone().addScaledVector(V3(S.px, 0, S.pz), 900).setY(90), { keep: false }));
      route.push(Object.assign(bm.clone().setY(Math.max(bridge.deck - 26, 14)), { keep: true, tight: true }));
      route.push(Object.assign(bm.clone().addScaledVector(V3(-S.px, 0, -S.pz), 900).addScaledVector(sp, -200).setY(120), { keep: false }));
    } else gate(S.coast + 1200, -canyonEnd - 800, 140, false);
    if (X.river) { route.push(Object.assign(X.river.a.clone(), { keep: true })); const mid = X.river.a.clone().lerp(X.river.b, 0.5); route.push(Object.assign(mid, { keep: true })); }
    gate(cs, -canyonEnd - 500, Y0 + 140, false);
    for (let p = -canyonEnd; p <= canyonEnd; p += 650) gate(cs, p, Y0 + RJ.lerp(70, 110, r()), true);
    for (const sl of slalom) gate(cs - sl.side * cw * T.slalom.off * 0.9, sl.p, Y0 + 85, true);
    if (hero) {
      const toward = V3(c(cs, canyonEnd)[0] - hero.x, 0, c(cs, canyonEnd)[1] - hero.z).normalize();
      route.push(Object.assign(V3(hero.x + toward.x * (hero.w + 70), hero.y + hero.h * 0.5, hero.z + toward.z * (hero.w + 70)), { keep: true }));
      route.push(Object.assign(V3(hero.x - toward.x * 40, hero.top + 140, hero.z - toward.z * 40), { keep: true }));
    }
    const hAll = (x, z) => Math.max(heightAt(x, z), peakH(x, z), groundAt(x, z));
    K.clearRoute(route, hAll, 45);
    X.lm.route = route;
    return {
      meshes, far, count: B.foot.length / 4,
      heightAt: (x, z) => heightAt(x, z),
      update(dt, cam, d) {
        traffic.update(dt, cam, d < (MR + 3000));
        for (const tn of trains) tn.update(dt, cam, d < MR + 6000);
        if (nn) nn.update();
        if (av) av.update(performance.now() / 1000);
        for (const hw of hws) { hw.update(); }
        for (const m of netMeshes) { const bs = m.geometry.boundingSphere; m.visible = bs.center.distanceTo(cam.position) - bs.radius < 14000; }
        streets.visible = d < 16000;
        if (X.lm.wheel) { X.lm.wheel.rotation.z += dt * 0.05; X.lm.wheel.material.emissiveIntensity = K.NIGHT.value * 1.5; }
      }
    };
  }
  CI.route = (id) => (CI.ensure(id), CI.built[id] && CI.built[id].liftRoute && (CI.built[id].liftRoute(), CI.built[id].liftRoute = null), CI.built[id] && CI.built[id].route ? CI.built[id].route.map((v) => v.clone()) : null);

  /* ======================= build ======================= */
  /** Cities build lazily: a light stand-in until the camera comes within 50 km (or a flight or route needs it). */
  CI.lazy = function (id) {
    const S = CI.sites[id]; if (!S) return null;
    const lm = { group: null, cx: S.x, cz: S.z, s: S, marker: V3(S.x, S.elev + 500, S.z), far: [], lazy: true,
      heightAt: () => -Infinity, solidAt: () => false,
      update: (dt, cam) => { const d = Math.hypot(cam.position.x - S.x, cam.position.z - S.z); if (d < 70000 && RJ.osm && OSMP[id] && RJ.osm.enabled() && !RJ.osm.status[id]) RJ.osm.load(id).catch(() => {}); if (d < 52000) CI.step(id, 3.5); } };
    CI.stub[id] = lm;
    return lm;
  };
  CI.stub = {};
  // one city is under construction at a time; ensure() finishes it at once (behind a loading screen), step() a few milliseconds per frame
  let work = null;
  const done = (now) => { const lm = CI.built[work.id], w = work; work = null; if (lm && lm.group && !lm.group.parent) RJ.facade.join(lm.group, now); console.log("City built: " + w.id + " over " + w.n + " frames"); };
  const fail = (e) => { console.warn("City " + work.id + " failed", e && e.stack || e); CI.failed[work.id] = true; work = null; };
  CI.failed = {};
  CI.ensure = function (id) {
    if (CI.built[id] || !CI.sites[id] || (work && work.busy)) return CI.built[id] || null;
    if (work && work.id !== id) { try { RJ.facade.run(work.gen); done(true); } catch (e) { fail(e); } }
    if (!work) work = { id, gen: CI.build(id, CI.stub[id]), n: 0 };
    work.n++; work.busy = true; try { RJ.facade.run(work.gen); done(true); } catch (e) { fail(e); }
    return CI.built[id] || null;
  };
  CI.step = function (id, ms) {
    if (CI.built[id] || CI.failed[id] || (work && (work.id !== id || work.busy))) return;
    if (!work) work = { id, gen: CI.build(id, CI.stub[id]), n: 0 };
    work.n++; work.busy = true; let end = false; try { end = RJ.facade.slice(work.gen, ms); work.busy = false; if (end) done(); } catch (e) { fail(e); }
  };
  CI.build = function* (id, target) {
    const S = CI.sites[id]; if (!S) return null;
    const W = RJ.world;
    const grp = new THREE.Group(); // joins the scene when it is finished (done)
    const c = (s, p) => [S.x + S.sx * s + S.px * p, S.z + S.sz * s + S.pz * p]; // sea-axis / coast-axis coords
    // only the landmarks that stand somewhere near are asked for their height: asking all of them took most of the build
    const NB = [], LG = RJ.living && RJ.living.airports.length ? RJ.living : null; for (const q of RJ.atlas ? RJ.atlas.list : []) { if (!q.heightAt || q.id === id || CI.sites[q.id] || q.id === "nyc" || q.id === "castle") continue; let near = q.cx != null && Math.hypot(q.cx - S.x, q.cz - S.z) < 9000; for (let i = 0; i < 841 && !near; i++) near = q.heightAt(S.x + ((i % 29) - 14) * 1400, S.z + (Math.floor(i / 29) - 14) * 1400) > -1e8; if (near) NB.push(q); yield; }
    const groundAt = (x, z) => { if (LG && LG.blocked && LG.blocked(x, z)) return -5; let h = W.terrainHeight(x, z); if (!(RJ.realms && RJ.realms.diveAt(x, z))) h = Math.max(h, 0); for (const q of NB) { const v = q.heightAt(x, z); if (v > h) h = v; } if (LG) { const v = LG.heightAt(x, z); if (v > h) h = v; } return h; }; // airports keep their platforms clear
    const rects = [], peaks = [], keep = [];
    const lm = Object.assign(target || {}, { group: grp, cx: S.x, cz: S.z, marker: V3(S.x, S.elev + 500, S.z), s: S, far: [] }, { lazy: false });
    P.length = 0;
    const solid = (mesh) => { mesh.castShadow = true; mesh.receiveShadow = true; grp.add(mesh); return mesh; };
    const vmat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.05 });
    const flush = (mat) => { if (!P.length) return null; const m = solid(new THREE.Mesh(merge(P.splice(0)), mat || vmat)); return m; };
    const peak = (x, z, R, H, hp, base, sx = 1, sz = 1) => peaks.push({ x, z, R, H, hp, base, sx, sz });
    const farTwin = (geo, x, y, z, col) => {
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: col, fog: false }));
      m.position.set(x, y, z); m.layers.set(W.BACK); m.frustumCulled = false; W.scene.add(m); lm.far.push(m); return m;
    };

    /* ---------- landmarks ---------- */
    if (id === "tokyo") {
      // Tokyo Skytree: tapering white lattice tower, two observation decks, antenna
      const [kx, kz] = c(-500, 900), ky = groundAt(kx, kz); keep.push([kx, kz, 160]);
      cyl(13, 34, 350, kx, ky, kz, 0xdfe7ee, 12); cyl(19, 19, 18, kx, ky + 340, kz, 0x2c3a48, 24); cyl(20, 18, 6, kx, ky + 358, kz, 0xe8eef2, 24);
      cyl(10, 13, 80, kx, ky + 364, kz, 0xdfe7ee, 12); cyl(14, 14, 10, kx, ky + 444, kz, 0x2c3a48, 24); cyl(9, 11, 6, kx, ky + 454, kz, 0xe8eef2, 16);
      cyl(2, 7, 100, kx, ky + 460, kz, 0xdfe7ee, 10); cyl(0.6, 2, 74, kx, ky + 560, kz, 0xc8ccd0, 6);
      rects.push({ x: kx, z: kz, hw: 30, hl: 30, ux: 1, uz: 0, top: ky + 634 });
      flush();   // the Skytree on its own, so Tokyo Tower's mesh can be swapped for the downloaded model
      // Tokyo Tower: four splayed legs, two decks, orange-and-white bands
      const [tx, tz] = c(450, -1100), ty = groundAt(tx, tz); keep.push([tx, tz, 120]);
      const band = (y) => (Math.floor(y / 30) % 2 ? 0xf0f0ec : 0xe5531a);
      for (let i = 0; i < 4; i++) { yield; const a = i * Math.PI / 2 + Math.PI / 4, lx = Math.cos(a) * 30, lz = Math.sin(a) * 30; for (let y = 0; y < 150; y += 15) { yield; const k = 1 - y / 190; box(6 * k + 2, 15, 6 * k + 2, tx + lx * k, ty + y, tz + lz * k, band(y)); } }
      for (let y = 150; y < 250; y += 10) { yield; const w = 17 - (y - 150) * 0.09; box(w, 10, w, tx, ty + y, tz, band(y)); }
      box(26, 10, 26, tx, ty + 145, tz, 0xd8d8d0); box(14, 6, 14, tx, ty + 248, tz, 0xd8d8d0);
      for (let y = 254; y < 333; y += 8) { yield; const w = 6 - (y - 254) * 0.065; box(w, 8, w, tx, ty + y, tz, band(y)); }
      rects.push({ x: tx, z: tz, hw: 32, hl: 32, ux: 1, uz: 0, top: ty + 333 });
      landmarkModel("tokyotower", grp, [tx, ty - 0.5, tz], 0, { h: 333.5 }, [flush()], [tx, tz]);
      // Mount Fuji on the inland horizon: concave cone, crater, snow cap with streaks
      const [fx, fz] = c(-40000, 9000), fy = Math.min(groundAt(fx, fz), 300);
      const hp = (u) => Math.min(Math.pow(1 - u, 1.9) * 1.04, 1) * (u < 0.03 ? 0.97 : 1);
      const fg = mountain(15000, 3776 - fy, hp, (t, o, a) => {
        const snow = t > 0.66 + 0.06 * Math.sin(a * 23) ? 1 : 0;
        o.setRGB(0.32, 0.31, 0.3).lerp(new THREE.Color(0.27, 0.36, 0.22), RJ.smooth(0.25, 0.05, t)).lerp(new THREE.Color(0.94, 0.95, 0.98), snow);
      }, 0.015);
      const fm = solid(new THREE.Mesh(fg, vmat)); fm.position.set(fx, fy, fz);
      peak(fx, fz, 15000, 3776 - fy, hp, fy);
      lm.fuji = farTwin(fg, fx, fy, fz, 0x7c8796);
    } else if (id === "dubai") {
      // Burj Khalifa: Y-plan, three wings stepping back at different heights around a core, then the spire
      const [bx, bz] = c(-800, 0), by = groundAt(bx, bz); keep.push([bx, bz, 220]);
      const glass = 0xaab8c8, tops = [585, 515, 445];
      for (let k = 0; k < 3; k++) { yield;
        const a = k * TAU / 3 + 0.3;
        for (let y = 0; y < tops[k]; y += 26) { yield; const L = 64 * (1 - (y / tops[k]) * 0.75); box(24 - y * 0.015, 26, L, bx + Math.sin(a) * L / 2, by + y, bz + Math.cos(a) * L / 2, glass, a); }
      }
      cyl(10, 17, 600, bx, by, bz, 0xb8c6d4, 12); cyl(2.5, 8, 160, bx, by + 600, bz, 0xc8d2dc, 8); cyl(0.4, 2.5, 68, bx, by + 760, bz, 0xd0d6dc, 6);
      rects.push({ x: bx, z: bz, hw: 62, hl: 62, ux: 1, uz: 0, top: by + 220 }, { x: bx, z: bz, hw: 40, hl: 40, ux: 1, uz: 0, top: by + 585 }, { x: bx, z: bz, hw: 12, hl: 12, ux: 1, uz: 0, top: by + 828 });
      landmarkModel("burjkhalifa", grp, [bx, by - 0.5, bz], 0.3, { h: 828.5 }, [flush(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.25, metalness: 0.7 }))], [bx, bz], { near: 14000 });
      // Burj Al Arab: a white sail on its own island just offshore
      const [ax, az] = c(S.coast + 280, 1800);
      const isl = new THREE.CylinderGeometry(150, 170, 8, 32); isl.translate(ax, -4, az); P.push(colorize(isl, 0xd9c49a));
      rects.push({ x: ax, z: az, hw: 150, hl: 150, ux: 1, uz: 0, top: 4 });
      flush();
      const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.lineTo(0, 300); sh.bezierCurveTo(40, 280, 150, 170, 175, 0); sh.lineTo(0, 0);
      const sg = new THREE.ExtrudeGeometry(sh, { depth: 46, bevelEnabled: false, curveSegments: 16 }); sg.translate(-60, 0, -23);
      const ang = Math.atan2(S.sx, S.sz) + Math.PI / 2;
      sg.rotateY(ang); sg.translate(ax, 4, az); P.push(colorize(sg, 0xf6f6f2));
      cyl(1.5, 4, 60, ax, 296, az, 0xe0e0e0, 8);
      rects.push({ x: ax, z: az, hw: 70, hl: 70, ux: 1, uz: 0, top: 321 });
      flush(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.1 }));
      // Palm Jumeirah: trunk, 16 fronds and the crescent breakwater, out over the sea
      const pc = S.coast + 1400, pw = -1600, sand = 0xdcc79c;
      const seg = (s0, p0, s1, p1, w) => {
        const [x0, z0] = c(s0, p0), [x1, z1] = c(s1, p1), L = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / L, uz = (z1 - z0) / L;
        const g = new THREE.BoxGeometry(w, 6, L); g.translate(0, -1, 0); g.rotateY(Math.atan2(ux, uz)); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); P.push(colorize(g, sand));
        rects.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hw: w / 2, hl: L / 2, ux, uz, top: 2 });
        return { x0, z0, ux, uz, L };
      };
      seg(S.coast - 250, pw, pc + 1500, pw, 180);
      for (let i = 0; i < 8; i++) for (const sgn of [-1, 1]) { yield;
        const s0 = pc + i * 190 - 200, len = 650 - Math.abs(i - 3.5) * 40, a = (0.35 + i * 0.06) * sgn;
        seg(s0, pw + sgn * 80, s0 + Math.cos(Math.abs(a)) * len * 0.35, pw + sgn * (80 + Math.sin(Math.PI / 2 - Math.abs(a) * 0.4) * len), 55);
      }
      for (let i = 0; i < 14; i++) { yield; const a0 = -1.3 + i * 0.2, a1 = a0 + 0.2, rr = 1450; seg(pc + 700 + Math.cos(a0) * rr * 0.75, pw + Math.sin(a0) * rr, pc + 700 + Math.cos(a1) * rr * 0.75, pw + Math.sin(a1) * rr, 70); }
      flush();
    } else if (id === "rio") {
      // Sugarloaf and Morro da Urca: steep granite domes rising straight out of the bay at the headland
      const dome = (u) => Math.pow(Math.max(0, 1 - u * u), 0.55);
      const rock = (t, o) => o.setRGB(0.34, 0.33, 0.31).lerp(new THREE.Color(0.2, 0.33, 0.16), RJ.smooth(0.35, 0.05, t));
      const [sx0, sz0] = c(S.coast + 350, 2200), [ux0, uz0] = c(S.coast + 50, 1500);
      const sg = mountain(330, 396, dome, rock, 0.02, 1, 0.75); const sm = solid(new THREE.Mesh(sg, vmat)); sm.position.set(sx0, -8, sz0);
      const ug = mountain(420, 220, dome, rock, 0.025, 1, 0.8); const um = solid(new THREE.Mesh(ug, vmat)); um.position.set(ux0, -8, uz0);
      peak(sx0, sz0, 330, 396, dome, -8); peak(ux0, uz0, 420, 220, dome, -8);
      lm.cable = [V3(sx0, 388, sz0), V3(ux0, 215, uz0)];
      const cg = new THREE.BufferGeometry().setFromPoints(lm.cable); grp.add(new THREE.Line(cg, new THREE.LineBasicMaterial({ color: 0x222222 })));
      // Corcovado: forested needle inland with bare rock near the top
      const [cx0, cz0] = c(-3300, -400), cy0 = Math.max(groundAt(cx0, cz0), S.elev);
      const needle = (u) => 0.72 * Math.pow(1 - u, 3) + 0.28 * Math.pow(1 - u * u, 2);
      const cor = yield* hill(grp, { x: cx0, z: cz0, R: 1700, top: cy0 + 700, hp: needle, ground: groundAt, rock: 0.8, rough: 0.2 });
      peaks.push({ x: cx0, z: cz0, R: 1700, H: 710, hp: needle, base: cy0 - 10, sx: 1, sz: 1, at: cor.at });
      // Christ the Redeemer on the summit, arms outstretched toward the bay
      const top = cy0 - 10 + 708, face = Math.atan2(S.sx, S.sz);
      box(9, 8, 9, cx0, top, cz0, 0xcfc8ba);
      const body = new THREE.CylinderGeometry(2.4, 4.2, 22, 12); body.translate(cx0, top + 19, cz0); P.push(colorize(body, 0xece6d8));
      const ar = new THREE.BoxGeometry(28, 2.6, 2.6); ar.rotateY(face); ar.translate(cx0, top + 28.5, cz0); P.push(colorize(ar, 0xece6d8));
      const head = new THREE.SphereGeometry(1.8, 12, 8); head.translate(cx0, top + 32, cz0); P.push(colorize(head, 0xece6d8));
      lm.christ = V3(cx0, top + 30, cz0);
      rects.push({ x: cx0, z: cz0, hw: 14, hl: 14, ux: 1, uz: 0, top: top + 34 });
      lm.christMesh = flush(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: 0xffffff, emissiveIntensity: 0 }));
      // favelas: dense small houses in bright colours climbing Corcovado's lower slopes
      lm.favela = [];
      // packed on terraces, in five quarters on the side of the bay
      const fr = (a, b) => { const q = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return q - Math.floor(q); }, ca = Math.atan2(S.sz, S.sx);
      for (let q = 0; q < 5; q++) { const a = ca + (q - 2) * 0.55, rr = 980 + (q % 2) * 170, mx = cx0 + Math.cos(a) * rr, mz = cz0 + Math.sin(a) * rr; for (let i = -11; i <= 11; i++) { yield; for (let j = -8; j <= 8; j++) { if ((i / 11.5) ** 2 + (j / 8.5) ** 2 > 0.8 + 0.3 * fr(i + q * 40, j) || fr(i, j + q * 31) < 0.12) continue; const t = i * 9.4 + (j & 1) * 3, v = j * 10.4 + Math.sin(i * 0.6) * 5; lm.favela.push([mx - Math.sin(a) * t + Math.cos(a) * v, mz + Math.cos(a) * t + Math.sin(a) * v, fr(i * 3 + q, j * 7)]); } } }
      CI._peaks = peaks;
    }

    /* ---------- the city itself: districts, canyon, slalom, heroes, streets, traffic, neon (citykit.js) ---------- */
    const peakH = (x, z, bare) => { let h = -Infinity; for (const p of peaks) { if (p.at) { if (!bare) h = Math.max(h, p.at(x, z)); continue; } const dx = (x - p.x) / p.sx, dz = (z - p.z) / p.sz, r = Math.hypot(dx, dz); if (r < p.R) h = Math.max(h, p.base + p.hp(r / p.R) * p.H); } return h; };
    const city = yield* buildCity(id, S, { grp, c, groundAt, keep, rects, peaks, peakH, lm, solids: lm.solids = lm.solids || [] });
    lm.count = city.count;
    /* ---------- the real city core from OpenStreetMap (osmcity.js), over the procedural outskirts ---------- */
    const OZ = lm.osmZone;
    if (OZ) {
      const inRect = (x, z) => rects.some((q) => { const dx = x - q.x, dz = z - q.z, u = dx * q.ux + dz * q.uz, v = -dx * q.uz + dz * q.ux; return Math.abs(u) < q.hl + 8 && Math.abs(v) < q.hw + 8 && q.top > 3; });
      // terrain only: W.ground also asks every landmark (this city included) for its height, which would recurse
      const HL = lm.edge ? peaks.filter((p) => p.at) : [], tg = (x, z) => { if (RJ.living && RJ.living.blocked && RJ.living.blocked(x, z)) return -5; let h = W.gen.height(x, z); for (const p of HL) h = Math.max(h, p.at(x, z)); return h; };
      const attach = (data, bare) => {
        if (lm.osm || (CI.built[id] && CI.built[id] !== lm)) return;
        lm.osm = RJ.osm.city(id, data, {
          toWorld: OZ.pl.toWorld, toLocal: OZ.pl.toLocal, ground: tg, water: (x, z) => tg(x, z) < 0.6, group: grp, look: id, nearLayer: 5, steep: 22, arena: lm.arena, extra: lm.edge || null, dropRoad: OZ.crop ? (P) => !OZ.in(P[0], P[1]) || !OZ.in(P[P.length - 2], P[P.length - 1]) : null, clip: lm.edge ? [OZ.box[0] - 4, OZ.box[1] - 4, OZ.box[2] + 4, OZ.box[3] + 4] : null, dropExtra: (b) => inRect(b.cx, b.cz) || (lm.solids.length > 0 && RJ.cityKit.inSolids(lm.solids, { x: b.cx, y: b.base + 6, z: b.cz })),
          // the real buildings stay off the game's water, its hills, the landmarks (their own models) and the viaducts
          drop: (b) => !OZ.in(b.cx, b.cz) || tg(b.cx, b.cz) < 1.2 || keep.some(([kx, kz, kr]) => Math.hypot(kx - b.cx, kz - b.cz) < kr + 15) || inRect(b.cx, b.cz) ||
            (peaks.length > 0 && peakH(b.cx, b.cz, true) > b.base + 2) || (lm.solids.length > 0 && RJ.cityKit.inSolids(lm.solids, { x: b.cx, y: b.base + 6, z: b.cz }))
        });
        lm.osm.farSkyline(W.BACK, W.farMat, null);
        const zf = lm.zoneFb; if (bare) return; // retire the procedural stand-in
        for (const m of zf.meshes) { grp.remove(m); m.geometry.dispose(); const i = lm.cityMeshes.indexOf(m); if (i >= 0) lm.cityMeshes.splice(i, 1); }
        zf.meshes = []; zf.grid = null;
        // the race gates are lifted clear of the real buildings when a race first asks for them (CI.route)
        if (lm.route) lm.liftRoute = () => RJ.cityKit.clearRoute(lm.route, (x, z) => Math.max(city.heightAt(x, z), lm.osm.heightAt(x, z, true), peaks.length ? peakH(x, z) : -Infinity, groundAt(x, z)), 45);
      };
      if (RJ.osm.ready(id)) attach(RJ.osm.files[id]); else RJ.osm.load(id).then((d) => attach(d), () => { if (lm.edge) attach({ meta: { tile: 500, tiles: {} }, U: new Uint16Array(0), I: new Int16Array(0) }, true); });
    }
    lm.heightAt = (x, z) => {
      if (Math.abs(x - S.x) > 45000 || Math.abs(z - S.z) > 45000) return -Infinity;
      let h = city.heightAt(x, z);
      if (lm.osm) h = Math.max(h, lm.osm.heightAt(x, z));
      for (const r of rects) { const dx = x - r.x, dz = z - r.z, u = dx * r.ux + dz * r.uz, v = -dx * r.uz + dz * r.ux; if (Math.abs(u) < r.hl && Math.abs(v) < r.hw) h = Math.max(h, r.top); }
      if (peaks.length) h = Math.max(h, peakH(x, z));
      return h;
    };
    lm.solidAt = (p) => Math.abs(p.x - S.x) < 12000 && Math.abs(p.z - S.z) < 12000 && (lm.solids.length > 0 && RJ.cityKit.inSolids(lm.solids, p) || !!lm.osm && lm.osm.solidAt(p.x, p.y, p.z));
    lm.update = (dt, cam) => {
      const d = Math.hypot(cam.position.x - S.x, cam.position.z - S.z);
      grp.visible = d < 60000;
      for (const m of city.meshes) { const t = m.userData.tile; m.visible = Math.hypot(cam.position.x - t.x, cam.position.z - t.z) - t.TI * 0.7 < t.far * (RJ.settings.quality === "low" ? 0.7 : 1); } // beyond: the far skyline twin
      RJ.cityKit.NIGHT.value = RJ.clamp(1 - RJ.smooth(-4, 8, W.sunElev), 0, 1);
      // wet streets and facades follow the local rain, drying slowly after it stops
      RJ.cityKit.wetTick(dt);
      city.update(dt, cam, d);
      if (lm.osm) { try { lm.osm.update(cam); } catch (e) { console.warn("OSM " + id, e); } }
      if (lm.christMesh) lm.christMesh.material.emissiveIntensity = RJ.cityKit.NIGHT.value * 0.6; // floodlit at night
      for (const f of lm.far) { const fd = Math.hypot(cam.position.x - f.position.x, cam.position.z - f.position.z); f.visible = fd > 18000; f.material.color.set(0x7c8796).lerp(W.scene.fog.color, RJ.clamp((fd - 15000) / 120000, 0, 0.75)); }
      if (city.far) { city.far.visible = d > 3000; const N = RJ.cityKit.NIGHT.value; city.far.material.color.setRGB(0.42, 0.46, 0.52).multiplyScalar(1 - N * 0.75).lerp(W.scene.fog.color, RJ.clamp((d - 12000) / 90000, 0, 0.7)); if (N > 0.3) city.far.material.color.lerp(new THREE.Color(0.55, 0.45, 0.3), N * 0.3); }
    };
    CI.built[id] = lm;
    return lm;
  };
})(window.RJ);

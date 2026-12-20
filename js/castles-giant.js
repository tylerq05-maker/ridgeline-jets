/* Ridgeline Jets — the giant castles: nine downloaded castles (Sketchfab, CC BY 4.0; credits in assets/CREDITS-A.md
 * and on the main menu) blown up to landmark scale, 500 m to 1.1 km tall, and scattered round the map as places of
 * their own. Highkeep (js/castle.js) is untouched.
 *
 * Planning (atlas.ensure, after the cities and airports): each castle gets a spot of its kind (sea, summit, Tokyo
 * hills or open hills) in its own compass sector, clear of every landmark, city plain, airport and realm, and a
 * terrain site that levels the ground under it (none at sea). The atlas then gives it discovery, the radar and map
 * marker, and race / "take me to" destinations by name.
 * Loading is by distance: a ~6k-triangle far model (assets/castles/<key>_far.glb, ~0.1–0.6 MB) within 150 km, drawn
 * on the far-horizon layer and hazed toward the horizon colour; the full model (~100k triangles, 1.4–5 MB) within
 * 30 km. When the full model arrives, a height field is rasterised from its triangles: it joins RJ.world.ground, so
 * jets crash into walls and towers and can touch down on its courtyards. Flying near shows the castle's name. */
(function (RJ) {
  "use strict";
  const GC = (RJ.gcastles = { list: [], sites: {} });
  const TAU = Math.PI * 2, V3 = RJ.V3, DIR = "assets/castles/";
  const SF_LINK = "https://sketchfab.com/3d-models/";

  /* lift: albedo multiplier for files painted much darker than the game's terrain (measured: mean linear albedo to ~0.2);
   * box: model-unit bounds [minX, minY, minZ, maxX, maxY, maxZ]; g: the model height that sits on the ground;
   * H: world height (m) of the tallest point above the ground; kind: where it belongs; bear: preferred bearing from home */
  GC.DEFS = [
    { id: "emberspire", lift: 3.0, name: "Emberspire Citadel", sub: "A slate-roofed cathedral fortress 900 m tall", kind: "hill", bear: 20,
      box: [-19.1, -0.01, -13.87, 19.1, 27.37, 13.87], g: 0.15, H: 900,
      credit: { title: "Fantasy Castle", author: "Hawtor Studio", url: SF_LINK + "fantasy-castle-1b3756460dde44399fd7b9bb3b78127c" } },
    { id: "silverspire", name: "Silverspire Keep", sub: "White towers on a crag, a kilometre high", kind: "hill", bear: 60,
      box: [-0.567, -0.027, -0.126, 0.422, 0.766, 0.771], g: 0.01, H: 1000,
      credit: { title: "Fantastic castle", author: "lepkarepka", url: SF_LINK + "fantastic-castle-08a018e4e7b3486dbec7b0341be3aeb4" } },
    { id: "stormspire", lift: 1.5, name: "Stormspire Pinnacle", sub: "A walled spire rising 1.1 km from the plain", kind: "hill", bear: 100,
      box: [-1292, -1498, -1767, 1609, 4216, 1013], g: -900, H: 1100,
      credit: { title: "WIP Fantasy Castle", author: "Thomas Andris", url: SF_LINK + "wip-fantasy-castle-367debf3eef749d985109125c8c3da34" } },
    { id: "ironmoat", apron: 0x6e5a45, lift: 3.2, name: "Ironmoat Bastion", sub: "A moated stronghold 2 km across", kind: "hill", bear: 140,
      box: [-81.52, -8.12, -107.28, 81.45, 52.23, 33.59], g: 0.5, H: 700,
      credit: { title: "Medieval Castle", author: "Uğur Yakışık", url: SF_LINK + "medieval-castle-2964776c3847493ba908fd192e071ca3" } },
    { id: "hearthvale", apron: 0x4a5a34, name: "Hearthvale Hold", sub: "A castle and its village on their own mountain", kind: "hill", bear: 180,
      box: [-163.54, -59.22, -129.29, 137.37, 47.53, 116.83], g: -5, H: 850,
      credit: { title: "Medieval castle with village", author: "Iso Game Lab", url: SF_LINK + "medieval-castle-with-village-5109b5e46e064790badecedf8f6d2ef6" } },
    { id: "tidewatch", lift: 1.6, name: "Tidewatch Sea Keep", sub: "A cliff fortress rising a kilometre out of the sea", kind: "sea", bear: 220,
      box: [-443.2, -93.4, -450.2, 439.7, 377.4, 465.9], g: -11, H: 1000,
      credit: { title: "Fantasy Sea Keep", author: "JesseL", url: SF_LINK + "fantasy-sea-keep-daa54937ce844ed390101fa9318843ba" } },
    { id: "altavetta", apron: 0x7a7064, name: "Rocca Altavetta", sub: "A ruined hilltop rocca crowning a mountain", kind: "summit", bear: 260,
      box: [-1.663, -0.315, -1.619, 2.378, 1.224, 1.577], g: 0.35, H: 850,
      credit: { title: "Castle of Rocca Calascio", author: "333DDD", url: SF_LINK + "castle-of-rocca-calascio-a2c736d016994ca7b90561516ded119a" } },
    { id: "sunring", apron: 0x5b6040, name: "Sunring Fortress", sub: "A round Gothic castle on a forested hill", kind: "hill", bear: 300,
      box: [-23.85, 11.37, -26.65, 25.31, 28.55, 26.01], g: 18.9, H: 650,
      credit: { title: "Bellver castle", author: "333DDD", url: SF_LINK + "bellver-castle-70ef075a31ef44ac97bc1459baee7a18" } },
    { id: "cranepeak", lift: 1.6, name: "Crane Peak Castle", sub: "A five-tiered tenshu taller than any skyscraper", kind: "hill", bear: 340,
      box: [-1045.2, -200, -1044.2, 2019.5, 3110, 1045.8], g: 122, H: 1000,
      credit: { title: "Japanese Castle", author: "Zorodroger", url: SF_LINK + "japanese-castle-a37d9de4c8dc4f2da25698bb2028b10a" } }
  ];
  for (const d of GC.DEFS) {
    const b = d.box;
    d.k = d.H / (b[4] - d.g); // metres per model unit
    d.R = 0.5 * Math.hypot(b[3] - b[0], b[5] - b[2]) * d.k; // footprint radius (m)
    d.icon = "castle"; d.r = Math.max(6000, d.R + 4500); d.xp = 450;
    d.creditText = `"${d.credit.title}" by ${d.credit.author} (CC BY 4.0)`;
  }
  // the castles join the atlas: discovery, radar markers, the map, the Atlas screen, race destinations
  if (RJ.atlas && RJ.atlas.DEFS) for (const d of GC.DEFS) if (!RJ.atlas.DEFS.some((x) => x.id === d.id)) RJ.atlas.DEFS.push({ id: d.id, name: d.name, sub: d.sub, icon: d.icon, r: d.r, xp: d.xp });

  /* ======================= placement ======================= */
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d); };
  GC.plan = function (gen, home, sites) {
    const zones = Object.values(gen.zones || {}), nyc = gen.nyc, sfz = gen.sfZone, ev = gen.everest;
    const tokyo = RJ.cities && RJ.cities.sites && RJ.cities.sites.tokyo;
    const placed = [];
    // fixed ring-and-bearing search: identical on every machine
    const order = ["tidewatch", "altavetta", "cranepeak", "hearthvale", "stormspire", "emberspire", "silverspire", "ironmoat", "sunring"];
    for (const id of order) {
      const d = GC.DEFS.find((q) => q.id === id), R = d.R;
      const want = d.bear * Math.PI / 180;
      let best = null;
      for (let r = 17000; r <= 105000; r += 3500) for (let j = 0; j < 30; j++) {
        const a = want + ((j - 15) / 15) * (d.kind === "sea" ? Math.PI : 1.15) + (r % 7000 ? 0.04 : 0), x = home.x + Math.sin(a) * r, z = home.z - Math.cos(a) * r;
        if (tokyo && id === "cranepeak" && Math.hypot(tokyo.x - x, tokyo.z - z) > 85000) continue;
        if (Math.hypot(x, z) < 15000) continue; // keep the region spawns near the origin open
        if (nyc && Math.hypot(nyc.cx - x, nyc.cz - z) < nyc.R + R + 6000) continue;
        if (sfz && Math.hypot(sfz.x - x, sfz.z - z) < sfz.R + R + 6000) continue;
        if (ev && Math.hypot(ev.x - x, ev.z - z) < ev.r + R + 3000) continue;
        if (zones.some((zn) => Math.hypot(zn.x - x, zn.z - z) < zn.r + R + 3000)) continue;
        if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < Math.max((s.r || s.len || 0) + (s.fall || 0), s.plain || 0) + R + (s.kind === "apt" ? 4000 : 8000))) continue;
        if (RJ.cities && Object.values(RJ.cities.sites).some((c) => Math.hypot(c.x - x, c.z - z) < 30000 + R)) continue; // metro suburbs
        if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 24000)) continue;
        const f = gen.fields(x, z);
        if (f.him > 0 || f.nyc > 0 || f.sf > 0 || f.snowZ > 0 || f.ash > 0) continue;
        let sc = angDiff(a, want) * 0.6 + Math.abs(r - 45000) / 120000;
        if (d.kind === "sea") {
          if (f.h > -18 || f.h < -150) continue;
          let wet = true, land = false;
          for (let k = 0; k < 12 && wet; k++) { const b = (k / 12) * TAU, c = Math.cos(b), s = Math.sin(b);
            if (gen.height(x + c * R * 0.65, z + s * R * 0.65) > -6) wet = false;
            for (const q of [R * 1.6, R * 2.4, 6000]) if (gen.height(x + c * q, z + s * q) > 8) land = true; }
          if (!wet || !land) continue;
          sc += Math.abs(f.h + 45) / 200;
          if (!best || sc < best.sc) best = { x, z, sc, elev: 0, a };
        } else {
          if (f.land < 0.97 || f.wl > -1e8 && f.h < f.wl + 3) continue;
          const lo = d.kind === "summit" ? 650 : 30, hi = d.kind === "summit" ? 2600 : 950;
          if (f.h < lo || f.h > hi) continue;
          const hs = [];
          for (let k = 0; k < 10; k++) { const b = (k / 10) * TAU; for (const q of [R * 0.5, R * 0.95]) hs.push(gen.height(x + Math.cos(b) * q, z + Math.sin(b) * q)); }
          if (Math.min(...hs) < 4) continue;
          hs.sort((p, q) => p - q);
          const med = hs[hs.length >> 1], spread = hs[hs.length - 1] - hs[0];
          if (d.kind === "summit") {
            // a prominent top: higher than its surroundings 2–3 km out, not a knife edge
            let ring = 0; for (let k = 0; k < 8; k++) { const b = (k / 8) * TAU; ring += gen.height(x + Math.cos(b) * (R + 1800), z + Math.sin(b) * (R + 1800)); }
            const prom = f.h - ring / 8;
            if (prom < 120 || spread > 900) continue;
            sc += -prom / 900 + spread / 3000;
            if (!best || sc < best.sc) best = { x, z, sc, elev: Math.round(Math.max(med, f.h - 120)), a };
          } else {
            if (spread > 420) continue;
            sc += spread / 700;
            if (d.kind === "tokyo" && tokyo) sc += Math.abs(Math.hypot(tokyo.x - x, tokyo.z - z) - 34000) / 30000;
            if (!best || sc < best.sc) best = { x, z, sc, elev: Math.round(med), a };
          }
        }
      }
      if (!best) { console.warn("Giant castle: no site for " + id); continue; }
      // the gate (+z of most files) faces back toward home
      best.rot = Math.atan2(home.x - best.x, home.z - best.z) + (d.yaw || 0);
      best.id = id; placed.push(best); GC.sites[id] = best;
      if (d.kind === "summit") sites.push({ type: "plateau", kind: "gc", id, x: best.x, z: best.z, r: R, fall: 1500, elev: best.elev });
      else if (d.kind !== "sea") sites.push({ type: "flat", kind: "gc", id, x: best.x, z: best.z, r: R, fall: 1100, elev: best.elev });
    }
  };

  /* ======================= runtime ======================= */
  const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
  const OLD = +THREE.REVISION < 150; // r128 reads normalized (quantized) attributes raw
  function readAttr(attr, i, out) {
    out.fromBufferAttribute(attr, i);
    if (OLD && attr.normalized) {
      const arr = attr.array || (attr.data && attr.data.array), s = arr instanceof Int16Array ? 32767 : arr instanceof Uint16Array ? 65535 : arr instanceof Int8Array ? 127 : arr instanceof Uint8Array ? 255 : 1;
      out.divideScalar(s); if (s === 32767 || s === 127) out.max(_v.set(-1, -1, -1));
    }
    return out;
  }
  /** The castle's root transform: model units → world, base on the ground, gate toward home. */
  function frame(d, s) {
    const g = new THREE.Group(), inner = new THREE.Group();
    g.position.set(s.x, s.elev - 4, s.z); g.rotation.y = s.rot; // sunk 4 m so no edge floats
    const b = d.box;
    inner.scale.setScalar(d.k);
    inner.position.set(-(b[0] + b[3]) / 2 * d.k, -d.g * d.k, -(b[2] + b[5]) / 2 * d.k);
    g.add(inner); g.userData.inner = inner;
    return g;
  }
  /** Max height of the model on a world grid: walls, towers and roofs become ground (crash into them, land on them).
   * Files cut from a landscape (apron: true) also get a rock / earth apron: from every edge cell of the footprint the
   * ground falls away outward at ~37° to the terrain, hiding the cut sides; it is drawn as a mesh and joins the field. */
  function heightField(lm, obj) {
    obj.updateMatrixWorld(true);
    const d = lm.def0, box = new THREE.Box3().setFromObject(obj), M = d.apron ? 900 : 0;
    const N = 160, x0 = box.min.x - M, z0 = box.min.z - M, cell = (Math.max(box.max.x - box.min.x, box.max.z - box.min.z) + 2 * M) / N + 0.01;
    const hf = new Float32Array(N * N).fill(-Infinity);
    const put = (p) => { const i = ((p.x - x0) / cell) | 0, j = ((p.z - z0) / cell) | 0; if (i >= 0 && j >= 0 && i < N && j < N) { const o = j * N + i; if (p.y > hf[o]) hf[o] = p.y; } };
    obj.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const P = m.geometry.attributes.position, I = m.geometry.index, n = I ? I.count : P.count, mw = m.matrixWorld;
      for (let t = 0; t < n; t += 3) {
        readAttr(P, I ? I.getX(t) : t, _a).applyMatrix4(mw); readAttr(P, I ? I.getX(t + 1) : t + 1, _b).applyMatrix4(mw); readAttr(P, I ? I.getX(t + 2) : t + 2, _c).applyMatrix4(mw);
        const e = Math.max(Math.hypot(_b.x - _a.x, _b.z - _a.z), Math.hypot(_c.x - _a.x, _c.z - _a.z), Math.hypot(_c.x - _b.x, _c.z - _b.z));
        const k = Math.min(200, Math.ceil(e / (cell * 0.7)) || 1);
        for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) {
          const u = i / k, w = j / k;
          _v.set(_a.x + (_b.x - _a.x) * u + (_c.x - _a.x) * w, _a.y + (_b.y - _a.y) * u + (_c.y - _a.y) * w, _a.z + (_b.z - _a.z) * u + (_c.z - _a.z) * w);
          put(_v);
        }
      }
    });
    lm.hf = { hf, N, x0, z0, cell, top: box.max.y };
    if (d.apron) try { apron(lm); } catch (e) { console.warn("Giant castle apron failed: " + d.id, e); }
  }
  function apron(lm) {
    const { hf, N, x0, z0, cell } = lm.hf, gen = RJ.world.gen, SL = 0.75;
    const occ = (i, j) => i >= 0 && j >= 0 && i < N && j < N && hf[j * N + i] > -Infinity;
    const gr = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) gr[j * N + i] = gen.height(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell);
    // apron height outside the footprint: the highest edge cell minus distance x slope
    const ap = new Float32Array(N * N).fill(-Infinity);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      if (!occ(i, j) || (occ(i - 1, j) && occ(i + 1, j) && occ(i, j - 1) && occ(i, j + 1))) continue;
      const h = hf[j * N + i], rr = Math.min(40, Math.ceil((h - gr[j * N + i] + 20) / SL / cell));
      if (rr <= 0) continue;
      for (let b = -rr; b <= rr; b++) for (let a = -rr; a <= rr; a++) {
        const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= N || jj >= N || occ(ii, jj)) continue;
        const v = h - Math.hypot(a, b) * cell * SL, o = jj * N + ii; if (v > ap[o]) ap[o] = v;
      }
    }
    // mesh on cell centres: apron outside, tucked 25 m under the model inside, terrain level elsewhere
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), vis = new Uint8Array(N * N), base = new THREE.Color(lm.def0.apron), c = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const o = j * N + i, g = gr[o], inside = occ(i, j);
      const y = inside ? Math.max(g - 3, hf[o] - 25) : Math.max(g - 3, ap[o]);
      if (inside) vis[o] = 2; else if (ap[o] > g + 0.5) { vis[o] = 1; hf[o] = ap[o]; }
      pos[o * 3] = x0 + (i + 0.5) * cell; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z0 + (j + 0.5) * cell;
      const n = Math.sin(i * 1.7 + j * 0.9) * 0.5 + Math.sin(i * 0.37 - j * 0.61) * 0.5;
      c.copy(base).multiplyScalar(0.85 + 0.15 * n); col[o * 3] = c.r; col[o * 3 + 1] = c.g; col[o * 3 + 2] = c.b;
    }
    const idx = [];
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, cc = a + N, dd = cc + 1;
      if (!(vis[a] === 1 || vis[b] === 1 || vis[cc] === 1 || vis[dd] === 1)) continue;
      idx.push(a, cc, b, b, cc, dd);
    }
    if (!idx.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }));
    mesh.castShadow = mesh.receiveShadow = true; mesh.name = "gcastle-apron:" + lm.def0.id;
    lm.group.add(mesh); mesh.matrixAutoUpdate = false; mesh.matrix.copy(lm.group.matrixWorld).invert(); mesh.matrixWorldNeedsUpdate = true;
    // and a flat-shaded copy for the far-horizon pass
    if (lm.far) {
      const fm = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }); fm.userData.base = new THREE.Color(0.82, 0.82, 0.82); fm.color.copy(fm.userData.base);
      const f = new THREE.Mesh(geo, fm); f.layers.set(RJ.world.BACK); f.matrixAutoUpdate = false; f.matrix.copy(mesh.matrix);
      lm.far.add(f); lm.farMats.push(fm);
    }
  }
  function heightAt(lm, x, z) {
    const H = lm.hf; if (!H) return -Infinity;
    const i = ((x - H.x0) / H.cell) | 0, j = ((z - H.z0) / H.cell) | 0;
    if (i < 0 || j < 0 || i >= H.N || j >= H.N || x < H.x0 || z < H.z0) return -Infinity;
    return H.hf[j * H.N + i];
  }
  /** Far model: unlit copies of the file's colours on the far-horizon layer (no lights reach that pass). */
  function farify(obj, lm) {
    lm.farMats = [];
    obj.traverse((m) => {
      if (!m.isMesh) return;
      const src = Array.isArray(m.material) ? m.material[0] : m.material;
      const mat = new THREE.MeshBasicMaterial({ map: src && src.map || null, color: (src && src.color ? src.color.clone() : new THREE.Color(0xbbbbbb)).multiplyScalar(0.82 * (lm.def0.lift || 1)), fog: false,
        transparent: !!(src && src.transparent), alphaTest: src && src.alphaTest || 0, side: src ? src.side : THREE.FrontSide });
      mat.userData.base = mat.color.clone();
      m.material = mat; lm.farMats.push(mat);
      m.layers.set(RJ.world.BACK); m.castShadow = m.receiveShadow = false;
    });
  }
  function prepFull(obj, lift) {
    obj.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true; m.receiveShadow = true;
      // unlit exports (Sunring, Altavetta) ignored the sun and glowed at night: give them real shading
      if (RJ.models.litMesh) RJ.models.litMesh(m);
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      for (const mt of ms) { if (!mt || mt.userData.gcLift) continue; mt.userData.gcLift = 1; if (mt.color) mt.color.multiplyScalar(lift); if (mt.metalness > 0.3 && !mt.metalnessMap) mt.metalness = 0.1; if (mt.roughness < 0.5 && !mt.roughnessMap) mt.roughness = 0.75; if (mt.map) mt.map.anisotropy = 4; }
    });
  }
  function load(lm, far) {
    const key = far ? "farState" : "state", url = DIR + lm.def0.id + ".glb";
    lm[key] = 1;
    if (!RJ.models || !RJ.models.load) { lm[key] = 3; return; }
    // hosts without the far files (the Claude app ships one lighter file per castle) draw a copy of the main file far away
    const low = { low: true }, get = far ? RJ.models.load(DIR + lm.def0.id + "_far.glb", low).catch(() => RJ.models.load(url, low).then((sc) => sc.clone())) : RJ.models.load(url, low);
    get.then((scene) => {
      const root = frame(lm.def0, lm.s);
      root.userData.inner.add(scene);
      root.name = "gcastle:" + lm.def0.id + (far ? ":far" : "");
      if (far) { farify(root, lm); lm.far = root; root.visible = false; }
      else { prepFull(root, lm.def0.lift || 1); lm.group = root; root.visible = false; root.updateMatrixWorld(true); heightField(lm, root); }
      RJ.world.scene.add(root);
      lm[key] = 2;
    }).catch((e) => { lm[key] = 3; console.warn("Giant castle " + lm.def0.id + (far ? " (far)" : "") + " unavailable", e && e.message || e); });
  }
  function update(lm, dt, cam) {
    if (!cam) return;
    const W = RJ.world, d = Math.hypot(cam.position.x - lm.s.x, cam.position.z - lm.s.z), R = lm.def0.R;
    lm.dist = d;
    if (!lm.farState && d < 150000) load(lm, true);
    if (!lm.state && d < Math.max(30000, W.viewRange * 1.8)) load(lm, false);
    const nearOK = lm.state === 2, mainFar = (W.camera ? W.camera.far : W.viewRange) + R;
    if (lm.group) lm.group.visible = d < mainFar;
    if (lm.far) {
      // the far pass starts at half the view range; nearer, the full model covers it
      lm.far.visible = d < 150000 && (d + R > W.viewRange * 0.5 || !nearOK);
      if (lm.far.visible) {
        const k = RJ.clamp((d - 12000) / 110000, 0, 0.72), fc = W.scene.fog ? W.scene.fog.color : null;
        for (const m of lm.farMats) { m.color.copy(m.userData.base); if (fc) m.color.lerp(fc, k); }
      }
    }
    // the location banner: every time you arrive (leave and come back to see it again)
    const inR = R + 3500;
    if (d < inR && !lm.shown && RJ.game && RJ.game.mode && RJ.ui && RJ.ui.flash) { lm.shown = true; RJ.ui.flash(lm.def0.name.toUpperCase(), lm.def0.sub + " · 3D model: " + lm.def0.creditText, 4); }
    else if (d > inR * 1.6) lm.shown = false;
  }

  /** Hand every placed castle to the atlas. */
  GC.build = function (add) {
    for (const d of GC.DEFS) {
      const s = GC.sites[d.id]; if (!s) continue;
      const lm = { group: null, s, def0: d, cx: s.x, cz: s.z, state: 0, farState: 0 };
      lm.marker = V3(s.x, s.elev + d.H + 150, s.z);
      lm.heightAt = (x, z) => heightAt(lm, x, z);
      lm.update = (dt, cam) => update(lm, dt, cam);
      GC.list.push(lm);
      add(d.id, lm);
    }
  };
  /** World position of a castle's top and a viewpoint (tests and the companion's "take me to"). */
  GC.info = (id) => { const lm = GC.list.find((l) => l.def0.id === id); return lm && { x: lm.s.x, z: lm.s.z, elev: lm.s.elev, H: lm.def0.H, R: lm.def0.R, loaded: lm.state === 2, far: lm.farState === 2, top: lm.hf ? lm.hf.top : null }; };
})(window.RJ);

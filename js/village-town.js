/* Jet City — the village town at run time: places the ten house designs, landmarks, market stalls and street lamps
 * from the ground plan, draws each at the right level of detail (one instanced draw call per design and level, only
 * what the camera sees), casts one baked sun-shadow map over the whole valley, and answers "is this solid?". */
(function (RJ) {
  "use strict";
  const K = RJ.vkit, G = RJ.vland, H = RJ.vhouses, S = K.S;
  const T = (RJ.vtown = { built: false, items: [], stats: { near: 0, mid: 0, far: 0 } });
  const sets = []; // { id, items, inst: [lod0, lod1, lod2], caps }
  const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0);
  const DIST = { low: [180, 560, 0.55], smooth: [220, 640, 0.65], medium: [300, 1150, 0.75], high: [680, 2300, 1], ultra: [1000, 3400, 1.2] };

  T.build = async function (group) {
    const by = {}; T.group = group;
    for (const l of G.lots) (by[l.id] = by[l.id] || []).push(l); for (const l of G.marks) (by[l.id] = by[l.id] || []).push(l); for (const l of G.props) (by[l.id] = by[l.id] || []).push(l);
    T.models = {};
    for (const id in by) {
      const v = /^stall(\d)$/.exec(id), def = H.list.find((h) => h.id === id) || H.marks[v ? "stall" : id]; if (!def) { console.warn("village: no design", id); continue; }
      const mdl = (T.models[id] = await H.make(def, v ? +v[1] : 0)), items = by[id], small = !!v || id === "lamp"; mdl.small = small;
      for (const it of items) { const sc = it.sc || 1; if (it.hill || (id !== "wallbay" && id !== "bridge" && !G.flat(it.u, it.v))) { const y = G.meshH(it.x, it.z); if (y > 0) it.y = Math.min(it.y, y + (id === "heronstilt" ? 1 : 0)); } _m.compose(_p.set(it.x, it.y, it.z), _q.setFromAxisAngle(UP, it.ry), _s.set(sc * (it.sl || 1), sc, sc)); it.m = new Float32Array(_m.elements); const sh = it.sh || 1, wm = it.wm || 0; it.c = [sh * (1 + wm), sh, sh * (1 - wm)]; it.r = mdl.r * 1.15 * sc * (it.sl || 1) + 8; it.top = it.y + mdl.top * sc; it.cy = it.y + mdl.top * sc * 0.5; it.mdl = mdl; it.def = def; }
      const inst = mdl.lods.map((g, i) => { const m = new THREE.InstancedMesh(g, K.material(i > 0), i === 0 ? Math.min(items.length, small ? 260 : 90) : items.length); m.setColorAt(0, _c.setRGB(1, 1, 1)); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.matrixAutoUpdate = false; m.count = 0; m.receiveShadow = i === 0; m.castShadow = i === 0 && !small; m.renderOrder = 0.1 + i * 0.2; m.name = "village:" + id + ":" + i; group.add(m); return m; });
      sets.push({ id, items, inst, small, n: [0, 0, 0] }); T.items.push(...items); await K.breathe();
    }
    await buildSolid(); lampMap(); T.built = true; return T;
  };

  /** Where lamps, lanterns and lit shop fronts throw their light at night: one soft map over the whole town. */
  function lampMap() {
    const N = RJ.settings.quality === "low" ? 768 : 1280, W = 14600, [cx, cz] = G.toW(0, 3400), A = new Float32Array(N * N), dab = (x, z, r, p) => { const u = ((x - cx) / W + 0.5) * N, v = ((z - cz) / W + 0.5) * N, q = (r / W) * N; for (let j = Math.max(0, Math.floor(v - q)); j <= Math.min(N - 1, v + q); j++) for (let i = Math.max(0, Math.floor(u - q)); i <= Math.min(N - 1, u + q); i++) { const d = Math.hypot(i + 0.5 - u, j + 0.5 - v) / q; if (d < 1) { const k = 1 - d * d; A[j * N + i] += k * k * p; } } };
    const POW = { noodle: [150, 0.75], merchant: [120, 0.6], manyhearths: [230, 0.5], seveneaves: [120, 0.35], stonecrane: [150, 0.35], heronwing: [420, 0.55], baths: [260, 0.6], pagoda: [150, 0.4], gate: [330, 0.7], shrine: [110, 0.45], dojo: [130, 0.4], torii: [70, 0.3], watch: [80, 0.3], wallbay: [70, 0.35] };
    for (const it of T.items) { const f = Math.sin(it.ry), g = Math.cos(it.ry); if (it.id === "lamp") dab(it.x, it.z, 88, 0.85); else if (it.id.startsWith("stall")) dab(it.x, it.z, 62, 0.6); else { const p = POW[it.id] || [70, 0.2], d = (it.d || 100) * 0.42; dab(it.x + f * d, it.z + g * d, p[0], p[1]); } }
    const D = new Uint8Array(N * N * 4); for (let i = 0; i < A.length; i++) { const v = 255 * (1 - Math.exp(-A[i] * 1.1)); D[i * 4] = D[i * 4 + 1] = D[i * 4 + 2] = v; D[i * 4 + 3] = 255; } const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; K.U.vLmTex.value = t; K.U.vLmXf.value.set(cx, cz, 1 / W);
  }

  /* ---- what is drawn ---- */
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), last = { p: new THREE.Vector3(1e9, 0, 0), q: new THREE.Quaternion(), fov: 0 };
  T.dirty = true;
  T.update = function (cam) {
    if (!T.built) return; const p = cam.position; if (!T.dirty && last.p.distanceToSquared(p) < 36 && Math.abs(last.q.dot(cam.quaternion)) > 0.99994 && last.fov === cam.fov) return;
    T.dirty = false; last.p.copy(p); last.q.copy(cam.quaternion); last.fov = cam.fov; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm);
    const D = DIST[K.step()] || DIST.medium, z = K.clamp(60 / cam.fov, 0.8, 3), d0 = D[0] * z, d1 = D[1] * z, P = fr.planes, st = T.stats; st.near = st.mid = st.far = 0;
    for (const s of sets) {
      const n = s.n, L = s.ord || (s.ord = s.items.slice()); let nr = 1e9; n[0] = n[1] = n[2] = 0;
      // nearest first, so walls hide what stands behind them before it is painted (the order barely changes between frames)
      if (!s.small) { for (const it of L) it.d = (it.x - p.x) * (it.x - p.x) + (it.z - p.z) * (it.z - p.z); for (let i = 1; i < L.length; i++) { const it = L[i]; let k = i - 1; if (L[k].d <= it.d) continue; while (k >= 0 && L[k].d > it.d) { L[k + 1] = L[k]; k--; } L[k + 1] = it; } }
      const A = s.inst, ds = Math.max(d1 * 0.6, 600 * z), far = s.small ? (s.id === "lamp" ? 2600 : 3200) * D[2] * z : 1e9;
      for (let i = 0; i < L.length; i++) {
        const it = L[i], dx = it.x - p.x, dy = it.cy - p.y, dz = it.z - p.z, R = it.r + 30; let ok = true;
        for (let k = 0; k < 5; k++) { const pl = P[k]; if (pl.normal.x * it.x + pl.normal.y * it.cy + pl.normal.z * it.z + pl.constant < -R) { ok = false; break; } } if (!ok) continue;
        const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - it.r; if (d > far) continue; if (d < nr) nr = d; let l = s.small ? (d < d0 * 0.8 ? 0 : d < ds ? 1 : 2) : d < d0 + it.r * 0.4 ? 0 : d < d1 + it.r * 0.8 ? 1 : 2; if (l === 0 && n[0] >= A[0].instanceMatrix.count) l = 1;
        const m = A[l], o = n[l]++; m.instanceMatrix.array.set(it.m, o * 16); const c = m.instanceColor.array; c[o * 3] = it.c[0]; c[o * 3 + 1] = it.c[1]; c[o * 3 + 2] = it.c[2];
      }
      for (let l = 0; l < 3; l++) { const m = A[l], k = n[l]; m.renderOrder = -0.3 + l * 0.1 + Math.min(0.09, nr * 1e-5); m.count = k; m.visible = k > 0; if (k) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; if (m.instanceMatrix.updateRange) { m.instanceMatrix.updateRange.count = k * 16; m.instanceColor.updateRange.count = k * 3; } else if (m.instanceMatrix.clearUpdateRanges) { m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, k * 16); m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, k * 3); } } }
      st.near += n[0]; st.mid += n[1]; st.far += n[2];
    }
  };

  /* ---- solidity and roof heights: every design carries its own small height map ---- */
  const CG = 90; let grid = null, GX = 0, GZ = 0, GNn = 0;
  async function buildSolid() {
    for (const id in T.models) { const m = T.models[id], g = m.lods[1], P = g.attributes.position.array, I = g.index.array, half = m.r + 6, cs = Math.max(4.5, half / 60), N = Math.ceil((half * 2) / cs), A = new Float32Array(N * N).fill(-1e4); const f = (q) => Math.floor((q + half) / cs); for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3, ax = P[a], az = P[a + 2], bx = P[b], bz = P[b + 2], cx = P[c], cz = P[c + 2], d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); const x0 = Math.max(0, f(Math.min(ax, bx, cx))), x1 = Math.min(N - 1, f(Math.max(ax, bx, cx))), z0 = Math.max(0, f(Math.min(az, bz, cz))), z1 = Math.min(N - 1, f(Math.max(az, bz, cz))); if (Math.abs(d) < 1e-3) continue; for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) { const x = -half + (gx + 0.5) * cs, z = -half + (gz + 0.5) * cs, u = ((x - ax) * (cz - az) - (cx - ax) * (z - az)) / d, w = ((bx - ax) * (z - az) - (x - ax) * (bz - az)) / d; if (u < 0 || w < 0 || u + w > 1) continue; const y = P[a + 1] + u * (P[b + 1] - P[a + 1]) + w * (P[c + 1] - P[a + 1]), q = gz * N + gx; if (y > A[q]) A[q] = y; } } m.hm = { A, N, half, cs }; await K.breathe(); }
    const [sx, sz] = G.toW(0, 0); GX = sx - 10800; GZ = sz - 10800; GNn = Math.ceil(21600 / CG); grid = new Array(GNn * GNn); T.items.forEach((it) => { if (it.id === "lamp") return; const r = it.r, x0 = Math.floor((it.x - r - GX) / CG), x1 = Math.floor((it.x + r - GX) / CG), z0 = Math.floor((it.z - r - GZ) / CG), z1 = Math.floor((it.z + r - GZ) / CG); for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (x >= 0 && z >= 0 && x < GNn && z < GNn) (grid[z * GNn + x] = grid[z * GNn + x] || []).push(it); });
  }
  const OPEN = { gate: [6.2, 11.6], torii: [3, 4.3] }; // gateways an aircraft can thread: half width (between the open doors), height
  /** Height of the highest building surface over a world point, or -1e4; with a height py, gateways and bridges let things pass under. */
  T.topAt = function (x, z, py) {
    if (!grid) return -1e4; const gx = Math.floor((x - GX) / CG), gz = Math.floor((z - GZ) / CG); if (gx < 0 || gz < 0 || gx >= GNn || gz >= GNn) return -1e4; const l = grid[gz * GNn + gx]; if (!l) return -1e4; let best = -1e4;
    for (let i = 0; i < l.length; i++) { const it = l[i], dx = x - it.x, dz = z - it.z, c = Math.cos(it.ry), s = Math.sin(it.ry), sc = it.sc || 1, lx = (dx * c - dz * s) / (sc * (it.sl || 1)), lz = (dx * s + dz * c) / sc, h = it.mdl.hm, a = Math.floor((lx + h.half) / h.cs), b = Math.floor((lz + h.half) / h.cs); if (a < 0 || b < 0 || a >= h.N || b >= h.N) continue; const y = h.A[b * h.N + a]; if (y > -9e3 && it.y + y * sc > best) { if (py != null) { const o = OPEN[it.id]; if (o && Math.abs(lx) < o[0] * S && (py - it.y) / sc < o[1] * S) continue; if (it.id === "bridge" && py < it.y + y * sc - 16) continue; } best = it.y + y * sc; } }
    return best;
  };
  /** Would an aircraft at p hit something of the town, the ground or a tree? */
  T.solid = function (p) {
    const [cx, cz] = G.toW(0, 0); if (Math.abs(p.x - cx) > 10700 || Math.abs(p.z - cz) > 10700 || p.y > 3300) return false;
    if (p.y < G.solidH(p.x, p.z) + 3) return true; if (T.built && p.y < T.topAt(p.x, p.z, p.y) + 3) return true; return !!(RJ.vwoods && RJ.vwoods.solid && RJ.vwoods.solid(p));
  };

  /* ---- one baked sun-shadow map: buildings, trees, the rock and the mountains, projected along the sunlight ---- */
  const SZ = 15600; let rt = null, scn = null, mats = null, bakedDir = null, bakedS = -1; const SH = { sC: { value: new THREE.Vector4() }, sD: { value: new THREE.Vector4() } };
  function shadowScene(model) {
    scn = new THREE.Scene(); const VS = (head, pos) => "uniform vec4 sC; uniform vec4 sD; varying float vY;\n" + head + "void main(){ vec3 p; " + pos + " vY = p.y; vec2 q = (p.xz - sD.xy * (p.y - sD.z) - sC.xy) * sC.z * 2.0; gl_Position = vec4(q, 0.0, 1.0); }", mk = (head, pos, col, min) => new THREE.ShaderMaterial({ uniforms: SH, vertexShader: VS(head, pos), fragmentShader: "varying float vY; void main(){ if (vY < " + min.toFixed(1) + ") discard; gl_FragColor = " + col + "; }", side: THREE.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
    mats = [mk("", "p = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;", "vec4(1.0, 0.0, 0.0, 1.0)", G.GY + 4), mk("", "p = (modelMatrix * vec4(position, 1.0)).xyz;", "vec4(1.0, 1.0, 0.0, 1.0)", G.GY + 190), mk("attribute vec4 aP; attribute vec2 aK;\n", "float w = aK.x < 0.5 ? 0.15 : aK.x > 3.5 && aK.x < 4.5 ? 0.2 : aK.x > 6.5 ? 0.6 : 0.34; p = aP.xyz + vec3(position.x * w, 0.3 + position.y * 0.68, position.z * w) * aP.w;", "vec4(0.82, 0.0, 0.0, 1.0)", -50)];
    for (const s of sets) { if (s.small && s.id === "lamp") continue; const m = new THREE.InstancedMesh(s.inst[2].geometry, mats[0], s.items.length); s.items.forEach((it, i) => { m.instanceMatrix.array.set(it.m, i * 16); }); m.frustumCulled = false; scn.add(m); }
    for (const l of G.landMeshes) { const m = new THREE.Mesh(l.geometry, mats[1]); m.frustumCulled = false; scn.add(m); }
    if (model) model.traverse((o) => { if (o.isMesh) { const m = new THREE.Mesh(o.geometry, mats[1]); m.matrixAutoUpdate = false; m.matrix.copy(o.matrixWorld); m.frustumCulled = false; scn.add(m); } });
    if (RJ.vwoods && RJ.vwoods.far) { const cone = new THREE.ConeGeometry(1, 1.6, 6).toNonIndexed(), P = cone.attributes.position; for (let i = 0; i < P.count; i++) P.setY(i, P.getY(i) * 0.6 + 0.4); for (const f of RJ.vwoods.far) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", P); g.setAttribute("aP", f.geometry.attributes.aP); g.setAttribute("aK", f.geometry.attributes.aK); g.instanceCount = f.geometry.instanceCount; const m = new THREE.Mesh(g, mats[2]); m.frustumCulled = false; scn.add(m); } }
  }
  T.model = null; T.forceShadow = () => { bakedDir = null; };
  T.shadow = function (renderer, dir, strength) {
    K.U.vShXf.value.w = strength; if (!T.built) return; if (bakedDir && bakedDir.angleTo(dir) < 0.035) return; if (!scn) shadowScene(T.model);
    const q = RJ.settings.quality, N = q === "low" ? 1024 : q === "medium" ? 2048 : 3072; if (!rt || rt.width !== N) { if (rt) rt.dispose(); rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false }); K.U.vShTex.value = rt.texture; }
    bakedDir = (bakedDir || new THREE.Vector3()).copy(dir); const y = Math.max(dir.y, 0.17), kx = dir.x / y, kz = dir.z / y, [cx, cz] = G.toW(0, 1700); SH.sC.value.set(cx, cz, 1 / SZ, 0); SH.sD.value.set(kx, kz, G.GY, 0); K.U.vShXf.value.set(cx, cz, 1 / SZ, strength); K.U.vShSh.value.set(kx, kz, G.GY);
    const old = renderer.getRenderTarget(), cc = new THREE.Color(), ca = renderer.getClearAlpha(), ac = renderer.autoClear, sa = renderer.shadowMap.autoUpdate; renderer.getClearColor(cc); renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 1); renderer.autoClear = false; renderer.clear(); renderer.render(scn, SC); renderer.setRenderTarget(old); renderer.autoClear = ac; renderer.setClearColor(cc, ca); renderer.shadowMap.autoUpdate = sa; T.bakes = (T.bakes || 0) + 1;
  };
  const SC = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
})(window.RJ);

/* Jet City — optional glTF airframes (agent A).
 *
 * RJ.models.register(id, { url, rotY, credit }) swaps an aircraft's procedural airframe skin for a .glb once it has
 * loaded. The procedural build stays the source of truth: its dims, cockpit/tip/flame/nozzle hooks, gear,
 * lights and pilot are kept, and the glTF is fitted to the procedural bounding box (nose -Z, up +Y). Loading is
 * asynchronous; until it finishes, or if it fails, the procedural model is shown. GLTFLoader (vendored r128,
 * js/vendor/GLTFLoader.js) is only fetched when a model is actually registered.
 *
 * No airframe is registered by default: no CC0 / public-domain / CC-BY model of the game's jets was found in
 * reachable sources (see assets/CREDITS-A.md). To add one: put the .glb in assets/aircraft/, credit it in
 * assets/CREDITS-A.md, and call RJ.models.register("f22", { url: "assets/aircraft/f22.glb", rotY: 0 }). */
(function (RJ) {
  "use strict";
  const REG = {}, cache = {};
  let loaderP = null;
  const Mo = { REG };
  RJ.models = Mo;

  Mo.register = function (id, o) { REG[id] = Object.assign({ rotY: 0 }, o); };
  Mo.has = (id, livery) => !!(REG[id + ":" + livery] || REG[id]);
  Mo.load = (url, o) => (o && o.low && !cache[url] ? settled().then(() => fetchModel(url)) : fetchModel(url)); // shared .glb loading (weapons.js), with the base64 text fallback
  // background downloads (far landmarks, giant castles): held back while a flight is loading, then until it has been
  // flying for 3 s (or the lobby has sat idle for 15 s), so their download and set-up don't compete with the start
  let calm = { mode: null, since: 0 };
  const settled = () => new Promise((res) => {
    const t = () => {
      const m = RJ.state && RJ.state.mode, now = performance.now();
      if (m !== calm.mode) calm = { mode: m, since: now };
      const need = !m || m === "loading" || m === "intro" ? Infinity : m === "menu" ? 15000 : 3000;
      if (now - calm.since >= need) res(); else setTimeout(t, 250);
    };
    t();
  });
  /** Start downloading an aircraft's model now (the Start button), so it is in flight while the world is generated. */
  /** A lit copy of an unlit (MeshBasic) export, so sun, shadow and night reach it like everything around it. */
  Mo.lit = (src, o) => new THREE.MeshStandardMaterial(Object.assign({ name: src.name, color: src.color, map: src.map, alphaMap: src.alphaMap, transparent: src.transparent, opacity: src.opacity,
    alphaTest: src.alphaTest, side: src.side, vertexColors: src.vertexColors, roughness: 0.9, metalness: 0 }, o || {}));
  /** Swap a mesh's unlit materials for lit copies; unlit exports often carry no normals, so make them. */
  Mo.litMesh = function (m) {
    let n = 0;
    const swap = (x) => (x && x.isMeshBasicMaterial ? (n++, Mo.lit(x)) : x);
    m.material = Array.isArray(m.material) ? m.material.map(swap) : swap(m.material);
    if (n && m.geometry && !m.geometry.attributes.normal) m.geometry.computeVertexNormals();
  };
  Mo.prefetch = function (id, livery) { const o = REG[id + ":" + livery] || REG[id]; if (o) fetchModel(o.url).catch(() => {}); };

  let skelP = null;
  const skel = () => THREE.SkeletonUtils ? Promise.resolve() : (skelP = skelP || new Promise((res, rej) => { const s = document.createElement("script"); s.src = "js/vendor/SkeletonUtils.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); }));
  const isRigged = (o) => { let r = false; o.traverse((q) => { if (q.isSkinnedMesh) r = true; }); return r; };
  const _v = new THREE.Vector3();
  /** World-space sample points of a model, posed by its skeleton where it has one (rigged files' raw vertices are not to scale). */
  function points(o, max = 6000) {
    o.updateMatrixWorld(true); const out = [];
    o.traverse((m) => {
      if (!m.isMesh) return;
      const P = m.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 1500));
      for (let i = 0; i < P.count && out.length < max; i += step) { _v.fromBufferAttribute(P, i); if (m.isSkinnedMesh) m.boneTransform(i, _v); out.push(_v.clone().applyMatrix4(m.matrixWorld)); }
    });
    return out;
  }
  /** Yaw that turns the nose to -Z: the longest horizontal axis is the fuselage, and the nose is its narrower end. */
  function autoYaw(pts) {
    let mx = 0, mz = 0; for (const p of pts) { mx += p.x; mz += p.z; } mx /= pts.length; mz /= pts.length;
    let a = 0, b = 0, c = 0; for (const p of pts) { const x = p.x - mx, z = p.z - mz; a += x * x; b += x * z; c += z * z; }
    const th = 0.5 * Math.atan2(2 * b, a - c), dx = Math.cos(th), dz = Math.sin(th);
    let lo = Infinity, hi = -Infinity; for (const p of pts) { const t = (p.x - mx) * dx + (p.z - mz) * dz; lo = Math.min(lo, t); hi = Math.max(hi, t); }
    const span = (sel) => { let m = 0; for (const p of pts) { const t = ((p.x - mx) * dx + (p.z - mz) * dz - lo) / (hi - lo); if (sel(t)) m = Math.max(m, Math.abs(-(p.x - mx) * dz + (p.z - mz) * dx)); } return m; };
    const s = span((t) => t < 0.15) < span((t) => t > 0.85) ? -1 : 1;
    const nx = dx * s, nz = dz * s; // three.js yaw θ maps (x, z) to (x cosθ + z sinθ, -x sinθ + z cosθ); want (0, -1)
    return Math.atan2(nx, -nz);
  }
  function loader() {
    if (THREE.GLTFLoader) return Promise.resolve(new THREE.GLTFLoader());
    if (!loaderP) loaderP = new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = "js/vendor/GLTFLoader.js";
      s.onload = () => (THREE.GLTFLoader ? res() : rej(new Error("GLTFLoader missing")));
      s.onerror = () => rej(new Error("GLTFLoader script failed to load"));
      document.head.appendChild(s);
    });
    return loaderP.then(() => new THREE.GLTFLoader());
  }
  function fetchModel(url) {
    // hosts that can't serve .glb (the claude.ai artifact) get the same bytes as base64 text: url + ".b64.txt"
    // big models come in numbered parts (url + ".b64.0.txt", ".b64.1.txt", …) to stay under the host's per-file limit
    const get = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
    const parts = (i, acc) => get(url + ".b64." + i + ".txt").then((t) => parts(i + 1, acc + t.trim()), (e) => { if (!i) throw e; return acc; });
    const viaText = (ld) => get(url + ".b64.txt").catch(() => parts(0, "")).then((t) => {
      const bin = atob(t.trim()), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Promise((res, rej) => ld.parse(u8.buffer, url.replace(/[^/]*$/, ""), (gl) => { gl.scene.animations = gl.animations || []; res(gl.scene); }, rej));
    });
    // anisotropic filtering on the model's textures: panel lines and markings stay sharp at glancing angles
    const aniso = (sc) => {
      const n = RJ.aniso();
      sc.traverse((m) => { if (!m.isMesh) return; for (const mt of Array.isArray(m.material) ? m.material : [m.material]) if (mt) for (const k of ["map", "normalMap", "roughnessMap", "metalnessMap", "emissiveMap", "aoMap"]) if (mt[k]) mt[k].anisotropy = n; });
      return sc;
    };
    if (!cache[url]) cache[url] = loader().then((ld) => new Promise((res, rej) => ld.load(url, (gl) => { gl.scene.animations = gl.animations || []; res(gl.scene); }, undefined, rej)).catch(() => viaText(ld))).then(aniso);
    return cache[url];
  }

  /* ---------- PBR clean-up of the downloaded materials ----------
   * The Sketchfab exports are inconsistent: glTF's default metallicFactor is 1 (so untextured paint renders as a
   * dark mirror), some are unlit (KHR_materials_unlit: no shading at all), roughness ranges from mirror to chalk
   * and canopies are flat alpha planes. Each source material is fixed once (cached), shared by every clone. */
  const pbrCache = new Map();
  const GLASS = /glass|canopy|window|windshield|visor|lens/i, METAL = /metal|chrome|engine|nozzle|exhaust|steel|titan|burner|dvig/i;
  function glassMat(src, ac) {
    const c = src.color ? src.color.clone() : new THREE.Color(0x9fb3c4);
    // stealth canopies carry a gold (ITO) coating; others are a faint smoky blue-grey
    const gold = ac.stealth > 1.5;
    if (c.r + c.g + c.b > 2.4 || c.r + c.g + c.b < 0.15) c.set(gold ? 0x8a7a4a : 0x6d7f8f);
    const m = new THREE.MeshPhysicalMaterial({
      name: src.name, color: c, map: src.map && src.map.image ? src.map : null, roughness: 0.035, metalness: gold ? 0.5 : 0.12,
      // files with an opaque canopy may have nothing modelled underneath: keep those mostly opaque, glossy glass
      clearcoat: 1, clearcoatRoughness: 0.015, transparent: true, opacity: src.transparent ? RJ.clamp(src.opacity, gold ? 0.5 : 0.32, 0.6) : 0.84,
      depthWrite: false, side: src.side, envMapIntensity: 1.85
    });
    if (RJ.acGlassify) RJ.acGlassify(m); // Fresnel: clear head-on, mirror-like at grazing angles (aircraft.js)
    m.userData.rjGlass = true;
    return m;
  }
  /** Painted skin: panels that differ a little in tone and sheen, faint streaks along the airflow, and the sky's light
   * on edges turned away from you, which lifts the jet off the ground behind it. Panel seams: fine dark lines on a staggered grid of ~1.3 x 0.9 m panels in the part's own frame (scaled to
   * metres), anti-aliased with screen derivatives and faded out before they get thinner than a pixel, so they show
   * up close and never shimmer at range. Only on painted skin; glass, metal and nozzles are left alone. */
  function panelLines(m) {
    if (m.userData.rjPanels) return; m.userData.rjPanels = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
    m.customProgramCacheKey = () => (prevKey ? prevKey.call(m) : "") + "|rjPanels3";
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRjPP; varying vec3 vRjPN;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRjPP = transformed * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)); vRjPN = objectNormal;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vRjPP; varying vec3 vRjPN;")
        .replace("#include <color_fragment>", [
          "#include <color_fragment>",
          "float rjTone = 0.0; { vec3 rjA = abs(normalize(vRjPN)); vec2 rjU = (rjA.x > max(rjA.y, rjA.z) ? vRjPP.zy : rjA.y > rjA.z ? vRjPP.xz : vRjPP.xy) / vec2(1.3, 0.9);",
          "  rjU.x += floor(rjU.y) * 0.43;",
          "  vec2 rjFw = fwidth(rjU), rjD = 0.5 - abs(fract(rjU) - 0.5);",
          "  vec2 rjL = 1.0 - smoothstep(vec2(0.008), vec2(0.008) + rjFw * 1.3, rjD);",
          "  float rjLn = max(rjL.x, rjL.y) * (1.0 - smoothstep(0.02, 0.07, max(rjFw.x, rjFw.y)));",
          "  vec2 rjC = floor(rjU); float rjH = fract(sin(dot(rjC, vec2(17.3, 41.9))) * 4375.85), rjFar = 1.0 - smoothstep(0.15, 0.6, max(rjFw.x, rjFw.y));",
          "  float rjS = sin(rjU.y * 23.0 + sin(rjU.x * 1.7 + rjH * 6.0) * 1.3) * sin(rjU.y * 9.1 + 1.7);",
          "  rjTone = ((rjH - 0.5) * 0.9 + rjS * 0.35) * rjFar;",
          "  diffuseColor.rgb *= (1.0 - rjLn * 0.42) * (1.0 + rjTone * 0.13); }"
        ].join("\n"))
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + rjTone * 0.16, 0.05, 1.0);")
        .replace("#include <lights_fragment_end>", [
          "#include <lights_fragment_end>",
          "#if NUM_HEMI_LIGHTS > 0",
          "{ float rjE = 1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0); rjE *= rjE; vec3 rjSk = hemisphereLights[0].skyColor; reflectedLight.indirectSpecular += mix(vec3(dot(rjSk, vec3(0.3, 0.59, 0.11))), rjSk, 0.35) * rjE * rjE * 0.45; }",
          "#endif"
        ].join("\n"));
    };
    m.needsUpdate = true;
  }
  function pbr(src, ac) {
    if (!src || src.userData.rjPBR) return src;
    if (pbrCache.has(src)) return pbrCache.get(src);
    let m = src;
    const name = src.name || "";
    const isGlass = GLASS.test(name) || (src.transmission > 0) || (src.transparent && src.opacity < 0.75 && !src.alphaMap && !/plume|flame/i.test(name));
    if (src.isMeshStandardMaterial && src.type !== "MeshStandardMaterial" && src.type !== "MeshPhysicalMaterial") m = src; // spec-gloss extension material: leave its own model
    else if (isGlass && (src.isMeshStandardMaterial || src.isMeshBasicMaterial)) m = glassMat(src, ac);
    else if (src.isMeshBasicMaterial) {
      // unlit export: give it real shading
      m = new THREE.MeshStandardMaterial({ name, color: src.color, map: src.map, alphaMap: src.alphaMap, transparent: src.transparent, opacity: src.opacity, alphaTest: src.alphaTest, side: src.side, vertexColors: src.vertexColors, roughness: 0.5, metalness: 0.15 });
    } else if (src.isMeshStandardMaterial) {
      const stealth = ac.stealth > 1.5, metal = METAL.test(name);
      // painted skin is a dielectric: several exports set metallicFactor 1 (some over a metal/rough map), which renders paint as a dark mirror
      if (!metal && src.metalness > 0.35) src.metalness = stealth ? 0.08 : src.metalnessMap ? 0.15 : 0.2;
      if (metal) { src.metalness = Math.max(src.metalness, 0.75); src.roughness = RJ.clamp(src.roughness, 0.22, 0.6); }
      else if (!src.roughnessMap) src.roughness = RJ.clamp(src.roughness, stealth ? 0.5 : 0.32, stealth ? 0.8 : 0.72);
      if (src.isMeshPhysicalMaterial) { src.clearcoat = Math.min(src.clearcoat || 0, stealth ? 0.15 : 0.5); src.clearcoatRoughness = Math.max(src.clearcoatRoughness || 0, 0.08); src.transmission = 0; }
      if (src.envMapIntensity === 1) src.envMapIntensity = stealth ? 0.7 : metal ? 1.15 : 0.95;
      if (!metal && !src.transparent && RJ.settings.quality !== "low") panelLines(src);
    }
    m.userData.rjPBR = true;
    pbrCache.set(src, m);
    return m;
  }

  /* ---------- control surfaces ----------
   * Models whose ailerons, flaps, elevators and rudders are separate named nodes get them hinged (pivot at the
   * leading edge; all-moving tails at ~35 % chord) and handed to the flight code's existing surface lists, which
   * drive them from the stick, rudder and speed brake. Files without separable nodes keep a static skin. */
  const SURF = [
    [/elev|stabilat|h[-_ ]?stab/i, "stabs", 0.35],
    [/aileron|flaperon/i, "ailerons", 0],
    [/flap/i, "flaps", 0],
    [/rudder/i, "rudders", 0]
  ];
  const comp = (A, i, k) => (k === 0 ? A.getX(i) : k === 1 ? A.getY(i) : k === 2 ? A.getZ(i) : A.getW(i)); // r128 has no getComponent
  /** World box of the vertices a bone carries (rigged files hinge their surfaces with bones). */
  function boneBox(root, bone) {
    const wb = new THREE.Box3(), v = new THREE.Vector3();
    root.traverse((m) => {
      if (!m.isSkinnedMesh || !m.skeleton) return;
      const bi = m.skeleton.bones.indexOf(bone);
      if (bi < 0) return;
      const SI = m.geometry.attributes.skinIndex, SW = m.geometry.attributes.skinWeight, P = m.geometry.attributes.position;
      if (!SI || !SW) return;
      for (let i = 0; i < P.count; i++) {
        let w = 0;
        for (let k = 0; k < 4; k++) if (comp(SI, i, k) === bi) w += comp(SW, i, k);
        if (w < 0.5) continue;
        v.fromBufferAttribute(P, i); m.boneTransform(i, v); wb.expandByPoint(v.applyMatrix4(m.matrixWorld));
      }
    });
    return wb;
  }
  function localBox(g, o, root) {
    const wb = o.isBone ? boneBox(root, o) : new THREE.Box3().setFromObject(o);
    if (wb.isEmpty()) return null;
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), lb = new THREE.Box3(), p = new THREE.Vector3();
    for (let i = 0; i < 8; i++) lb.expandByPoint(p.set(i & 1 ? wb.max.x : wb.min.x, i & 2 ? wb.max.y : wb.min.y, i & 4 ? wb.max.z : wb.min.z).applyMatrix4(inv));
    return lb;
  }
  function rigSurfaces(g, skin) {
    if (RJ.noRig) return 0;
    const U = g.userData, found = [];
    skin.traverse((q) => {
      if (q === skin || !q.name) return;
      for (const [re, list, at] of SURF) if (re.test(q.name)) { found.push({ q, list, at }); break; }
    });
    // keep only the outermost match (a named group and its own named mesh child would rotate twice)
    const set = new Set(found.map((f) => f.q));
    const top = found.filter((f) => { for (let p = f.q.parent; p; p = p.parent) if (set.has(p)) return false; return true; });
    if (!top.length) return 0;
    g.updateMatrixWorld(true);
    const span = U.dims ? U.dims.span : 10, rigged = { stabs: [], ailerons: [], flaps: [], rudders: [] };
    for (const { q, list, at } of top) {
      const b = localBox(g, q, skin);
      if (RJ.debugSurf) console.log("surf", q.name, q.isBone, b && b.getSize(new THREE.Vector3()).toArray().map((v) => v.toFixed(2)).join(","));
      if (!b) continue;
      const c = b.getCenter(new THREE.Vector3()), sz = b.getSize(new THREE.Vector3());
      if (sz.z < 0.05 || sz.z > U.dims.len * 0.5) continue; // not a surface (or a whole-airframe node)
      const piv = new THREE.Group();
      piv.position.set(c.x, c.y, b.min.z + sz.z * at);
      g.add(piv); piv.updateMatrixWorld(true);
      piv.attach(q);
      const s = Math.abs(c.x) < span * 0.03 ? 0 : Math.sign(c.x);
      rigged[list].push(list === "stabs" ? { grp: piv, s: s || 1, canard: false } : { grp: piv, s: list === "rudders" ? s : s || 1, kind: list });
    }
    // the glTF surfaces replace the (now hidden) procedural ones of the same kind
    let n = 0;
    for (const k in rigged) if (rigged[k].length) { U[k] = rigged[k]; n += rigged[k].length; }
    U.gltfSurfaces = n; U.gltfKinds = Object.keys(rigged).filter((k) => rigged[k].length);
    return n;
  }

  /* ---------- control surfaces cut out of single-piece meshes ----------
   * Most downloaded airframes have their rudders, ailerons and tails baked into one mesh. The airframe is measured
   * from its own triangles (in the jet's frame: nose -Z, up +Y): the outboard wing's trailing edge, the fin(s) above
   * the rear fuselage and the horizontal tail. Each surface is then cut out along its hinge line (triangles are
   * clipped by the hinge plane, so low-poly wings split cleanly too) and moved into a pivot group whose axes follow
   * the hinge, in the form the flight code already drives: ailerons/flaps turn about local X, all-moving tails about
   * local X at ~35 % chord, rudders about local Y. The cut is computed once per model and shared by every copy.
   * Per-model tweaks: register(..., { surf: { ail: false, flap: false, rud: false, stab: false, elev: true,
   * canard: true, ailIn: 0.64, ailOut: 0.93, ailChord: 0.24, rudChord: 0.3 } }). RJ.debugSurf tints the parts.
   * sweep: { x: 0.36, rad: 0.84 } cuts the outer wings off at that share of the half span and hinges them at the root's
   * leading edge (F-14, B-1B, Tu-160), carrying their own ailerons and flaps; prop: { z: 0.06, r: 0.1 } cuts the
   * propeller blades and the spinner off the nose (P-51) so they turn. */
  const autoCache = new Map();
  function triSoup(g, meshes) {
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4();
    let n = 0; for (const m of meshes) { const G = m.geometry; n += (G.index ? G.index.count : G.attributes.position.count) / 3; }
    const P = new Float32Array(n * 9), C = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
    let t = 0;
    for (const m of meshes) {
      M.multiplyMatrices(inv, m.matrixWorld);
      const G = m.geometry, I = G.index, Pa = G.attributes.position, cnt = (I ? I.count : Pa.count) / 3;
      for (let k = 0; k < cnt; k++, t++) {
        const i0 = I ? I.getX(k * 3) : k * 3, i1 = I ? I.getX(k * 3 + 1) : k * 3 + 1, i2 = I ? I.getX(k * 3 + 2) : k * 3 + 2;
        a.fromBufferAttribute(Pa, i0).applyMatrix4(M); b.fromBufferAttribute(Pa, i1).applyMatrix4(M); c.fromBufferAttribute(Pa, i2).applyMatrix4(M);
        a.toArray(P, t * 9); b.toArray(P, t * 9 + 3); c.toArray(P, t * 9 + 6);
        C[t * 3] = (a.x + b.x + c.x) / 3; C[t * 3 + 1] = (a.y + b.y + c.y) / 3; C[t * 3 + 2] = (a.z + b.z + c.z) / 3;
        e1.subVectors(b, a); e2.subVectors(c, a); e1.cross(e2); const ar = e1.length();
        A[t] = ar / 2; if (ar > 0) e1.divideScalar(ar); N[t * 3] = e1.x; N[t * 3 + 1] = e1.y; N[t * 3 + 2] = e1.z;
      }
    }
    return { n, P, C, N, A };
  }
  function lineFit(xs, ys, ws) { // weighted least squares y = a + b x
    let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (let i = 0; i < xs.length; i++) { const w = ws ? ws[i] : 1; sw += w; sx += w * xs[i]; sy += w * ys[i]; sxx += w * xs[i] * xs[i]; sxy += w * xs[i] * ys[i]; }
    const den = sw * sxx - sx * sx, b = Math.abs(den) < 1e-9 ? 0 : (sw * sxy - sx * sy) / den;
    return { a: (sy - b * sx) / sw, b };
  }
  const pct = (arr, p) => { if (!arr.length) return 0; const s = Float32Array.from(arr).sort(); return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]; };
  /** pivot frame: X along `h` (or Y along `h` for rudders), Z as close to aft (+Z) as allows */
  function frame(origin, h, yAxis) {
    const ax = h.clone().normalize(), aft = new THREE.Vector3(0, 0, 1), up = new THREE.Vector3(0, 1, 0);
    const m = new THREE.Matrix4();
    if (yAxis) { // rudder: Y = hinge (up), Z = aft, X = Y × Z
      if (ax.y < 0) ax.negate();
      const Z = aft.clone().addScaledVector(ax, -aft.dot(ax)).normalize(), X = new THREE.Vector3().crossVectors(ax, Z);
      m.makeBasis(X, ax, Z);
    } else { // aileron / flap / tail: X = hinge (outboard +x), Y = up, Z = X × Y (aft)
      if (ax.x < 0) ax.negate();
      const Y = up.clone().addScaledVector(ax, -up.dot(ax)).normalize(), Z = new THREE.Vector3().crossVectors(ax, Y);
      m.makeBasis(ax, Y, Z);
    }
    m.setPosition(origin);
    return m;
  }
  const plane = (n, p) => ({ n: n.clone().normalize(), d: -n.clone().normalize().dot(p) }); // keep n·x + d >= 0
  /** Measures the airframe and returns the moving regions: { list, s, piv (Matrix4 in g), planes, box, kind } */
  function planSurfaces(T, cfg, cat) {
    const { n, C, N, A, P } = T, regs = [];
    if (n < 40) return regs;
    const BB = new Float32Array(n * 6), vx = [], vy = [], vz = [], cy = [];
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 3; a++) { const p = P[i * 9 + a], q = P[i * 9 + 3 + a], r = P[i * 9 + 6 + a]; BB[i * 6 + a] = Math.min(p, q, r); BB[i * 6 + 3 + a] = Math.max(p, q, r); }
      if (A[i] > 0) { cy.push(C[i * 3 + 1]); for (let k = 0; k < 3; k++) { vx.push(Math.abs(P[i * 9 + k * 3])); vy.push(P[i * 9 + k * 3 + 1]); vz.push(P[i * 9 + k * 3 + 2]); } }
    }
    const W = pct(vx, 0.9995), Zmin = pct(vz, 0.0005), Zmax = pct(vz, 0.9995), Ymin = pct(vy, 0.0005), Ymax = pct(vy, 0.9999), L = Zmax - Zmin, yC = pct(cy, 0.5);
    if (W <= 0 || L <= 0) return regs;
    const dbg = RJ.debugSurf ? (...a) => console.log("surf", ...a.map((v) => (typeof v === "number" ? +v.toFixed(2) : JSON.stringify(v, (k, x) => (typeof x === "number" ? +x.toFixed(2) : x))))) : () => {};
    dbg("W", W, "L", L, "Y", Ymin, yC, Ymax, "Z", Zmin, Zmax);
    const up = new THREE.Vector3(0, 1, 0), lin = (f, x) => f.a + f.b * x, nx = (i) => Math.abs(N[i * 3]), ny = (i) => Math.abs(N[i * 3 + 1]), cz = (i) => C[i * 3 + 2];
    /** cross-section of the triangles passing `pred` with the plane coordinate[a] = c: segments {i, p, q, m (mid), len} */
    function slice(a, c, pred) {
      const out = [];
      for (let i = 0; i < n; i++) {
        if (BB[i * 6 + a] > c || BB[i * 6 + 3 + a] < c || !pred(i)) continue;
        const o = i * 9, pts = [];
        for (let k = 0; k < 3 && pts.length < 2; k++) {
          const j = (k + 1) % 3, da = P[o + k * 3 + a] - c, db = P[o + j * 3 + a] - c;
          if ((da <= 0) === (db <= 0)) continue;
          const t = da / (da - db); pts.push([0, 1, 2].map((e) => P[o + k * 3 + e] + (P[o + j * 3 + e] - P[o + k * 3 + e]) * t));
        }
        if (pts.length < 2) continue;
        const [p, q] = pts, len = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
        if (len > 0) out.push({ i, p, q, m: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], len });
      }
      return out;
    }
    function mode(segs, e, lo, hi, bins) {
      if (!segs.length) return null;
      const H = new Float64Array(bins);
      for (const s of segs) { const v = s.m[e]; if (v >= lo && v < hi) H[Math.floor((v - lo) / (hi - lo) * bins)] += s.len; }
      let bi = -1, bv = 0; for (let k = 0; k < bins; k++) { const s = H[k] + 0.6 * ((H[k - 1] || 0) + (H[k + 1] || 0)); if (s > bv) { bv = s; bi = k; } }
      return bi < 0 ? null : lo + (bi + 0.5) * (hi - lo) / bins;
    }
    function clusterZ(segs, gap) {
      const iv = segs.map((s) => ({ z0: Math.min(s.p[2], s.q[2]), z1: Math.max(s.p[2], s.q[2]), s })).sort((a, b) => a.z0 - b.z0), cl = [];
      for (const v of iv) { const c = cl[cl.length - 1]; if (c && v.z0 <= c.z1 + gap) { c.z1 = Math.max(c.z1, v.z1); c.len += v.s.len; c.segs.push(v.s); } else cl.push({ z0: v.z0, z1: v.z1, len: v.s.len, segs: [v.s] }); }
      return cl;
    }
    const both = (a, c, pred) => slice(a, c, pred).concat(slice(a, -c, pred).map((s) => ({ i: s.i, p: [-s.p[0], s.p[1], s.p[2]], q: [-s.q[0], s.q[1], s.q[2]], m: [-s.m[0], s.m[1], s.m[2]], len: s.len })));
    /** the flat lifting surface crossing the plane x = xc: { y, zl, zt } (pick chooses among clusters along z) */
    function chordAt(xc, zlo, zhi, pick, gap) {
      const segs = both(0, xc, (i) => ny(i) > 0.45 && BB[i * 6 + 5] > zlo && BB[i * 6 + 2] < zhi).filter((s) => s.m[2] > zlo && s.m[2] < zhi);
      const y = mode(segs, 1, Ymin, Ymax, 200); if (y == null) return null;
      const tol = Math.max(0.012 * L, 0.03 * W);
      const cl = clusterZ(segs.filter((s) => Math.abs(s.m[1] - y) < tol), (gap || 0.03) * L).filter((c) => c.z1 - c.z0 > 0.025 * L);
      if (!cl.length) return null;
      const c = pick ? pick(cl) : cl.reduce((a, b) => (b.len > a.len ? b : a));
      if (!c) return null;
      let ys = 0, ws = 0; for (const s of c.segs) { ys += s.m[1] * s.len; ws += s.len; }
      return { x: xc, y: ys / ws, zl: c.z0, zt: c.z1 };
    }
    /** share of the cross-section near (y, z0..z1) at x = xc that faces up or down: ~1 on a clean wing, low at a fuselage or nacelle */
    function flatShare(xc, y, z0, z1, tw) {
      let tot = 0, flat = 0;
      for (const s of both(0, xc, () => true)) { if (Math.abs(s.m[1] - y) > tw || s.m[2] < z0 || s.m[2] > z1) continue; tot += s.len; if (ny(s.i) > 0.7) flat += s.len; }
      return tot ? flat / tot : 0;
    }
    const fitOf = (pts, key, by = "x") => lineFit(pts.map((p) => p[by]), pts.map((p) => p[key]));
    /** a moving strip of a lifting surface from x0 to x1 behind (or around) a hinge at fraction k of the chord */
    function strip(S, x0, x1, k, list, kind, o = {}) {
      const ch = (x) => lin(S.ft, x) - lin(S.fl, x);
      for (const s of [1, -1]) {
        const hp = (x, kk) => new THREE.Vector3(s * x, lin(S.fy, x), lin(S.fl, x) + kk * ch(x));
        const p0 = hp(x0, k), p1 = hp(x1, k), h = p1.clone().sub(p0).normalize();
        const nH = new THREE.Vector3().crossVectors(h, up).normalize(); if (nH.z < 0) nH.negate();
        const nU = new THREE.Vector3().crossVectors(nH, h).normalize(); if (nU.y < 0) nU.negate();
        const cm = (ch(x0) + ch(x1)) / 2, tw = RJ.clamp(0.08 * cm, 0.005 * L, 0.016 * L), ex = new THREE.Vector3(s, 0, 0);
        const planes = [plane(ex, new THREE.Vector3(s * x0, 0, 0)), plane(nU, p0.clone().addScaledVector(nU, -tw)), plane(nU.clone().negate(), p0.clone().addScaledVector(nU, tw))];
        if (o.allMoving) planes.push(plane(nH, hp(x0, 0).addScaledVector(nH, -0.03 * cm)));
        else planes.push(plane(nH, p0), plane(nH.clone().negate(), hp(x0, 1).addScaledVector(nH, 0.06 * cm)));
        if (!o.toTip) planes.push(plane(ex.clone().negate(), new THREE.Vector3(s * x1, 0, 0)));
        const box = new THREE.Box3().setFromPoints([hp(x0, -0.2), hp(x1, -0.2), hp(x0, 1.3), hp(x1, 1.3), hp(o.toTip ? x1 + 0.2 * W : x1, 1.3)]); box.expandByScalar(tw * 2);
        regs.push({ list, kind, s, canard: !!o.canard, piv: frame(p0.clone().lerp(p1, 0.5), h, false), planes, box });
      }
    }
    /* ---- main wing: chord lines measured on outboard sections ---- */
    const kIn = cfg.ailIn != null ? cfg.ailIn : 0.62, kOut = cfg.ailOut != null ? cfg.ailOut : 0.94;
    const wp = [];
    for (let b = 0; b <= 7; b++) { const c = chordAt(W * (kIn + (kOut - kIn) * b / 7), -Infinity, Infinity); if (c) wp.push(c); }
    dbg("wing", wp);
    let wing = null;
    if (wp.length >= 4) {
      // drop sections that disagree with the rest (a missile or tank picked up instead of the wing)
      let fit = { fy: fitOf(wp, "y"), ft: fitOf(wp, "zt"), fl: fitOf(wp, "zl") };
      const good = wp.filter((p) => Math.abs(p.zt - lin(fit.ft, p.x)) < 0.04 * L && Math.abs(p.zl - lin(fit.fl, p.x)) < 0.06 * L);
      if (good.length >= 3) wing = { fy: fitOf(good, "y"), ft: fitOf(good, "zt"), fl: fitOf(good, "zl"), x0: good[0].x, x1: good[good.length - 1].x };
    }
    if (wing) { // the measured wing, for the condensation over it and the vortices off its tips (sonic.js)
      const xt = Math.min(W, wing.x1 + W * 0.1); regs.wing = { W, fy: wing.fy, fl: wing.fl, ft: wing.ft, tip: [xt, lin(wing.fy, xt), lin(wing.ft, xt)] };
    }
    if (wing && cfg.ail !== false) strip(wing, wing.x0, Math.min(W * 0.985, wing.x1 + W * 0.04), cfg.ailChord ? 1 - cfg.ailChord : 0.76, "ailerons", "aileron");
    if (wing && cfg.flap !== false) {
      // walk inboard while the trailing edge stays a clean, thin wing
      const fp = [], step = W * 0.04, kf = cfg.flapChord ? 1 - cfg.flapChord : 0.74;
      for (let x = wing.x0 - step * 0.6; x > W * 0.1; x -= step) {
        const pz = lin(wing.ft, x), ch0 = pz - lin(wing.fl, x);
        const c = chordAt(x, -Infinity, Infinity, (cl) => cl.filter((q) => q.z1 > pz - 0.25 * ch0 && q.z1 < pz + 0.3 * ch0 + 0.02 * L).sort((a, b) => b.len - a.len)[0]);
        if (!c || Math.abs(c.y - lin(wing.fy, x)) > 0.03 * L) break;
        const ch = c.zt - c.zl, tw = RJ.clamp(0.08 * ch, 0.005 * L, 0.016 * L);
        if (flatShare(x, c.y, c.zl + kf * ch, c.zt, tw) < 0.8) break;
        if (cfg.sweep && x < W * cfg.sweep.x + step * 0.4) break; // flaps belong to the moving part of a swing wing
        fp.push(c);
      }
      dbg("flaps", fp);
      if (fp.length >= 2) {
        const F = { fy: fitOf(fp, "y"), ft: fitOf(fp, "zt"), fl: fitOf(fp, "zl") }, xa = fp[fp.length - 1].x, xb = Math.min(fp[0].x + step * 0.3, wing.x0 - W * 0.015);
        if (xb - xa > W * 0.08) strip(F, xa, xb, kf, "flaps", "flap");
      }
    }
    /* ---- fins: side-facing sections above the rear fuselage ---- */
    const fins = [], rear = Zmin + 0.45 * L;
    if (cfg.rud !== false) {
      const yHi = Ymax - 0.2 * (Ymax - yC);
      const top = slice(1, yHi, (i) => nx(i) > 0.35 && cz(i) > rear);
      const cls = [];
      for (const s of top.sort((a, b) => a.m[0] - b.m[0])) { const c = cls[cls.length - 1]; if (c && s.m[0] - c.x1 < 0.04 * W) { c.x1 = s.m[0]; c.len += s.len; c.sx += s.m[0] * s.len; } else cls.push({ x0: s.m[0], x1: s.m[0], len: s.len, sx: s.m[0] * s.len }); }
      // a fin's section is thin; engine nacelles and a canopy are wide
      const fc = cls.filter((c) => c.len > 0.04 * L && c.x1 - c.x0 < Math.max(0.05 * W, 0.02 * L)).map((c) => c.sx / c.len);
      dbg("fin centres", fc);
      for (const x0 of fc.length > 2 ? [] : fc) {
        const lv = []; let xf = x0, prevCh = 0;
        const dy = (Ymax - yC) / 18;
        for (let y = Ymax - dy * 0.5; y > yC - dy * 2; y -= dy) {
          const segs = slice(1, y, (i) => cz(i) > rear).filter((s) => Math.abs(s.m[0] - xf) < 0.05 * W + 0.01 * L);
          if (!segs.length) { if (!lv.length) continue; break; }
          let tot = 0, side = 0; for (const s of segs) { tot += s.len; if (nx(s.i) > 0.5) side += s.len; }
          const cl = clusterZ(segs.filter((s) => nx(s.i) > 0.35), 0.03 * L).filter((c) => c.z1 - c.z0 > 0.02 * L).sort((a, b) => b.len - a.len)[0];
          if (!cl && !lv.length) continue; // fin tip cap or antenna above the fin proper
          if (!cl || side / tot < 0.6) dbg("fin stop", y, side / tot, !!cl, segs.length);
          if (!cl || side / tot < 0.6 || (lv.length >= 3 && cl.z1 - cl.z0 > prevCh * 1.8)) break;
          let sx = 0, sw = 0; for (const s of cl.segs) { sx += s.m[0] * s.len; sw += s.len; }
          xf = sx / sw; prevCh = cl.z1 - cl.z0;
          lv.push({ y, x: xf, zl: cl.z0, zt: cl.z1 });
        }
        dbg("fin", x0, lv);
        if (lv.length < 3 || lv[0].y - lv[lv.length - 1].y < 0.05 * L) continue;
        fins.push({ xc: x0, cant: fitOf(lv, "x", "y"), ft: fitOf(lv, "zt", "y"), fl: fitOf(lv, "zl", "y"), yb: lv[lv.length - 1].y, yt: lv[0].y + dy * 0.5 });
      }
      const rc = cfg.rudChord || 0.3;
      for (const F of fins) {
        const ch = (y) => lin(F.ft, y) - lin(F.fl, y), hgt = F.yt - F.yb;
        const hp = (y) => new THREE.Vector3(lin(F.cant, y), y, lin(F.ft, y) - rc * ch(y));
        const ya = F.yb + hgt * (cfg.rudLo != null ? cfg.rudLo : 0.06), yz = F.yb + hgt * (cfg.rudHi != null ? cfg.rudHi : 0.86);
        const p0 = hp(ya), p1 = hp(yz), h = p1.clone().sub(p0).normalize();
        const nF = new THREE.Vector3(1, -F.cant.b, 0).normalize();
        const nH = new THREE.Vector3().crossVectors(h, nF).normalize(); if (nH.z < 0) nH.negate();
        const cm = (ch(ya) + ch(yz)) / 2, tw = RJ.clamp(0.1 * cm, 0.005 * L, 0.014 * L);
        const planes = [plane(h, p0), plane(h.clone().negate(), p1), plane(nH, p0), plane(nF, p0.clone().addScaledVector(nF, -tw)), plane(nF.clone().negate(), p0.clone().addScaledVector(nF, tw))];
        const box = new THREE.Box3().setFromPoints([p0, p1]); box.expandByScalar(tw * 2); box.max.z += cm * (rc + 0.15);
        regs.push({ list: "rudders", kind: "rudder", s: fins.length > 1 ? Math.sign(F.xc) : 0, piv: frame(p0.clone().lerp(p1, 0.5), h, true), planes, box });
      }
    }
    /* ---- horizontal tail (behind the wing) and canards (ahead of it) ---- */
    const allMoving = cfg.elev ? false : !/^(bomber|airliner|civil)$/.test(cat || "");
    function tailplane(front) {
      const pts = [], step = W * 0.05;
      const zlo = front ? Zmin + 0.04 * L : Zmin + 0.55 * L, zhi = front ? Zmin + 0.5 * L : Infinity;
      for (let x = W * 0.08; x < W * 0.9; x += step) {
        const wz = wing ? (front ? lin(wing.fl, x) : lin(wing.ft, x)) : null;
        const c = chordAt(x, wz == null || front ? zlo : Math.max(zlo, wz + 0.004 * L), wz == null || !front ? zhi : Math.min(zhi, wz - 0.004 * L), (cl) => {
          if (RJ.debugSurf > 1) dbg("tailx", x, wz, cl.map((q) => [q.z0, q.z1, q.len]));
          const ok = cl.filter((q) => (wz == null || (front ? q.z1 < wz - 0.01 * L : q.z0 > wz + 0.005 * L)) && q.len > 0.03 * L);
          return front ? ok[0] : ok[ok.length - 1];
        }, 0.008);
        if (c) pts.push(c);
      }
      // keep the longest run of neighbouring sections that line up
      let best = [], cur = [];
      for (const p of pts) { const q = cur[cur.length - 1]; if (q && (p.x - q.x > step * 1.6 || Math.abs(p.y - q.y) > 0.04 * L || p.zl > q.zt || p.zt < q.zl)) cur = []; cur.push(p); if (cur.length > best.length) best = cur.slice(); }
      dbg(front ? "canard" : "tail", best);
      if (best.length < 2) return null;
      // root: drop inboard sections that are not a clean flat surface (fuselage, booms, nacelles)
      while (best.length > 2) { const p = best[0], ch = p.zt - p.zl; if (flatShare(p.x, p.y, p.zl, p.zt, RJ.clamp(0.08 * ch, 0.005 * L, 0.014 * L)) >= 0.78) break; best.shift(); }
      const S = { fy: fitOf(best, "y"), ft: fitOf(best, "zt"), fl: fitOf(best, "zl") };
      return { S, xr: best[0].x - step * 0.3, xt: best[best.length - 1].x };
    }
    if (cfg.stab !== false) { const t = tailplane(false); if (t) strip(t.S, t.xr, t.xt, allMoving ? 0.38 : 0.7, "stabs", "stab", { allMoving, toTip: true }); }
    if (cfg.canard) { const t = tailplane(true); if (t) strip(t.S, t.xr, t.xt, 0.4, "stabs", "canard", { allMoving: true, toTip: true, canard: true }); }
    /* ---- swing wings: everything outboard of the glove, down to a line just behind the trailing edge ---- */
    if (cfg.sweep && wing) {
      const x0 = W * cfg.sweep.x, band = 0.05 * L;
      for (const s of [1, -1]) {
        const at = (x, f, dz) => new THREE.Vector3(s * x, lin(wing.fy, x), lin(f, x) + dz);
        const te = at(W, wing.ft, 0).sub(at(x0, wing.ft, 0)).normalize(), nT = new THREE.Vector3().crossVectors(te, up).normalize(); if (nT.z > 0) nT.negate();
        const le = at(W, wing.fl, 0).sub(at(x0, wing.fl, 0)).normalize(), nL = new THREE.Vector3().crossVectors(le, up).normalize(); if (nL.z < 0) nL.negate();
        const dih = new THREE.Vector3(s, wing.fy.b, 0).normalize(), nU = new THREE.Vector3(-dih.y, dih.x, 0); if (nU.y < 0) nU.negate();
        const mid = at(x0, wing.fl, 0);
        const planes = [plane(new THREE.Vector3(s, 0, 0), mid), plane(nT, at(x0, wing.ft, 0.012 * L)), plane(nL, at(x0, wing.fl, -0.03 * L)), plane(nU, mid.clone().addScaledVector(nU, -band)), plane(nU.clone().negate(), mid.clone().addScaledVector(nU, band))];
        const box = new THREE.Box3().setFromPoints([at(x0, wing.fl, -0.04 * L), at(W * 1.02, wing.fl, -0.04 * L), at(x0, wing.ft, 0.03 * L), at(W * 1.02, wing.ft, 0.03 * L)]); box.expandByVector(new THREE.Vector3(0, band * 1.2, 0));
        regs.push({ list: "sweep", kind: "sweep", s, x0, piv: new THREE.Matrix4().makeTranslation(mid.x, mid.y, mid.z + (cfg.sweep.dz || 0) * L), planes, box });
      }
    }
    /* ---- propeller: the spinner (a square prism round the axis) and the blades (the rest of the nose slice) ---- */
    if (cfg.prop) {
      const zb = Zmin + cfg.prop.z * L, rs = cfg.prop.r * L; let sy = 0, sn = 0;
      for (let i = 0; i < n; i++) if (cz(i) < zb && Math.abs(C[i * 3]) < rs) { sy += C[i * 3 + 1] * A[i]; sn += A[i]; }
      const c = new THREE.Vector3(0, cfg.prop.y != null ? cfg.prop.y : sn ? sy / sn : yC, zb), X = new THREE.Vector3(1, 0, 0), Zf = new THREE.Vector3(0, 0, -1);
      const sides = [[X, -rs], [X.clone().negate(), -rs], [up, -rs], [up.clone().negate(), -rs]].map(([nn, d]) => plane(nn, c.clone().addScaledVector(nn, d)));
      const box = new THREE.Box3(new THREE.Vector3(-W, Ymin - L, Zmin - L * 0.1), new THREE.Vector3(W, Ymax + L, zb)), piv = new THREE.Matrix4().makeTranslation(c.x, c.y, c.z);
      regs.push({ list: "props", kind: "spinner", s: 0, piv, planes: [plane(Zf, c), ...sides], box }, { list: "props", kind: "blades", s: 0, piv, planes: [plane(Zf, c)], box });
      dbg("prop", c.toArray(), rs);
    }
    return regs;
  }
  /** Clips every triangle against the regions: inside parts go to the region, the rest stays. Works on
   * non-indexed copies of the attributes, interpolating every attribute of the cut edges. */
  function cutMesh(m, g, regs) {
    const G = m.geometry, I = G.index, names = Object.keys(G.attributes).filter((k) => !/^skin/.test(k));
    const Mg = new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().copy(g.matrixWorld).invert(), m.matrixWorld);
    const Pa = G.attributes.position, cnt = (I ? I.count : Pa.count) / 3;
    const groups = G.groups && G.groups.length ? G.groups : [{ start: 0, count: I ? I.count : Pa.count, materialIndex: 0 }];
    const out = [{ tris: [] }].concat(regs.map(() => ({ tris: [] }))); // each tri: [w(3x3 barycentric), idx(3), mat]
    const wp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], tb = new THREE.Box3();
    const r128 = !(THREE.REVISION_NUM >= 150), NMAX = (a) => a instanceof Uint8Array ? 255 : a instanceof Uint16Array ? 65535 : a instanceof Int8Array ? 127 : a instanceof Int16Array ? 32767 : 1;
    let touched = false;
    const matOf = (k) => { for (const gr of groups) if (k * 3 >= gr.start && k * 3 < gr.start + gr.count) return gr.materialIndex || 0; return -1; };
    for (let k = 0; k < cnt; k++) {
      const mi = matOf(k); if (mi < 0) continue;
      const ids = [0, 1, 2].map((j) => (I ? I.getX(k * 3 + j) : k * 3 + j));
      for (let j = 0; j < 3; j++) wp[j].fromBufferAttribute(Pa, ids[j]).applyMatrix4(Mg);
      tb.setFromPoints(wp);
      if (!regs.some((r) => r.box.intersectsBox(tb))) { out[0].tris.push({ w: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], ids, m: mi }); continue; }
      let pend = [[{ p: wp[0].clone(), w: [1, 0, 0] }, { p: wp[1].clone(), w: [0, 1, 0] }, { p: wp[2].clone(), w: [0, 0, 1] }]];
      for (let r = 0; r < regs.length && pend.length; r++) {
        const next = [];
        for (const poly of pend) {
          tb.makeEmpty(); for (const v of poly) tb.expandByPoint(v.p);
          if (!regs[r].box.intersectsBox(tb)) { next.push(poly); continue; }
          let inside = poly;
          for (const pl of regs[r].planes) {
            const [ins, outs] = clipPoly(inside, pl);
            if (outs.length >= 3) next.push(outs);
            inside = ins; if (inside.length < 3) break;
          }
          if (inside.length >= 3) { out[r + 1].tris.push(...fan(inside, ids, mi)); touched = true; }
        }
        pend = next;
      }
      for (const poly of pend) out[0].tris.push(...fan(poly, ids, mi));
    }
    if (!touched) return null;
    const build = (tris, xf) => {
      tris.sort((a, b) => a.m - b.m);
      const geo = new THREE.BufferGeometry(), nv = tris.length * 3, flip = xf && xf.determinant() < 0;
      for (const nm of names) {
        const src = G.attributes[nm], isz = src.itemSize, arr = new Float32Array(nv * isz);
        const sc = src.normalized && r128 ? 1 / NMAX(src.isInterleavedBufferAttribute ? src.data.array : src.array) : 1;
        let o = 0;
        for (const t of tris) for (let vv = 0; vv < 3; vv++) {
          const v = flip && vv ? 3 - vv : vv, w = t.w[v];
          for (let c = 0; c < isz; c++) arr[o++] = sc * (w[0] * comp(src, t.ids[0], c) + w[1] * comp(src, t.ids[1], c) + w[2] * comp(src, t.ids[2], c));
        }
        const at = new THREE.BufferAttribute(arr, isz, false);
        geo.setAttribute(nm, at);
      }
      if (xf) { geo.applyMatrix4(xf); }
      if (geo.attributes.normal) geo.attributes.normal.needsUpdate = true;
      let st = 0;
      for (let i = 0; i < tris.length;) { let j = i; while (j < tris.length && tris[j].m === tris[i].m) j++; geo.addGroup(st, (j - i) * 3, tris[i].m); st += (j - i) * 3; i = j; }
      geo.computeBoundingSphere(); geo.computeBoundingBox();
      return geo;
    };
    const res = { base: build(out[0].tris, null), parts: [] };
    for (let r = 0; r < regs.length; r++) if (out[r + 1].tris.length) res.parts.push({ r, geo: build(out[r + 1].tris, new THREE.Matrix4().copy(regs[r].piv).invert().multiply(Mg)) });
    return res;
  }
  function clipPoly(poly, pl) {
    const ins = [], outs = [], d = poly.map((v) => pl.n.dot(v.p) + pl.d);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length], da = d[i], db = d[(i + 1) % poly.length];
      if (da >= 0) ins.push(a); else outs.push(a);
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db), v = { p: a.p.clone().lerp(b.p, t), w: [a.w[0] + (b.w[0] - a.w[0]) * t, a.w[1] + (b.w[1] - a.w[1]) * t, a.w[2] + (b.w[2] - a.w[2]) * t] };
        ins.push(v); outs.push(v);
      }
    }
    return [ins, outs];
  }
  function fan(poly, ids, m) { const r = []; for (let i = 1; i < poly.length - 1; i++) r.push({ w: [poly[0].w, poly[i].w, poly[i + 1].w], ids, m }); return r; }
  const d_ = (U) => (U.dims ? U.dims.len : 10);
  function autoSurfaces(g, skin, o, id) {
    if (RJ.noRig || o.surf === false) return;
    const U = g.userData, have = new Set(U.gltfKinds || []);
    const meshes = [];
    skin.traverse((m) => {
      if (!m.isMesh || m.isSkinnedMesh || !m.visible || m.morphTargetInfluences) return;
      let p = m; while (p && p !== skin) { if (!p.visible) return; p = p.parent; }
      const ms = Array.isArray(m.material) ? m.material : [m.material];
      if (ms.every((mt) => mt && mt.userData.rjGlass)) return;
      meshes.push(m);
    });
    if (!meshes.length) return;
    g.updateMatrixWorld(true);
    const key = o.url + "|" + id;
    let plan = autoCache.get(key);
    if (!plan) {
      const t0 = performance.now();
      const cat = RJ.AIRCRAFT && RJ.AIRCRAFT[id] ? RJ.AIRCRAFT[id].cat : "";
      const all = planSurfaces(triSoup(g, meshes), o.surf || {}, cat), regs = all.filter((r) => !have.has(r.list)); regs.wing = all.wing;
      const cuts = meshes.map((m) => (regs.length ? cutMesh(m, g, regs) : null));
      plan = { regs, cuts };
      autoCache.set(key, plan);
      if (RJ.debugSurf || RJ.logSurf) console.log("autoSurfaces", id, regs.map((r) => r.kind + (r.s > 0 ? "R" : r.s < 0 ? "L" : "C")).join(" "), (performance.now() - t0).toFixed(0) + " ms");
    }
    const WG = plan.regs.wing;
    if (WG) { U.wing = WG; if (U.tips && U.tips.length === 2) for (const t of U.tips) t.set((t.x < 0 ? -1 : 1) * WG.tip[0], WG.tip[1], WG.tip[2]); }
    if (!plan.regs.length) return;
    const lists = {}, pivs = plan.regs.map((r) => {
      // the flight code sets rotation.x / .y on the hinged group: nest it so its rest frame is the hinge frame
      const hinge = new THREE.Group(), scl = new THREE.Vector3(); r.piv.decompose(hinge.position, hinge.quaternion, scl);
      const mov = new THREE.Group(); hinge.add(mov); g.add(hinge);
      if (r.kind === "sweep") { (lists.sweep = lists.sweep || []).push({ grp: mov, s: r.s, min: 0, max: o.surf.sweep.rad, mach: (U.sweep[0] || {}).mach || [0.6, 1.1], hinge, x0: r.x0 }); return mov; }
      if (r.list === "props") { const P = (lists.props = lists.props || [])[0] || (lists.props[0] = { hub: hinge, disc: null, blades: [] }); if (r.kind === "blades") P.blades.push(mov); P.hub.add(mov); return mov; }
      (lists[r.list] = lists[r.list] || []).push(r.list === "stabs" ? { grp: mov, s: r.s || 1, canard: !!r.canard } : { grp: mov, s: r.list === "rudders" ? r.s : r.s || 1, kind: r.kind });
      return mov;
    });
    const dbgCol = { aileron: 0xff2a2a, flap: 0xffc000, rudder: 0x2a7bff, stab: 0x22dd44, canard: 0xff40ff, sweep: 0x30e0e0, spinner: 0xffffff, blades: 0xff8800 };
    meshes.forEach((m, i) => {
      const c = plan.cuts[i]; if (!c) return;
      m.geometry = c.base;
      for (const p of c.parts) {
        let mat = m.material;
        if (RJ.debugSurf) mat = new THREE.MeshStandardMaterial({ color: dbgCol[plan.regs[p.r].kind], roughness: 0.6 });
        const pm = new THREE.Mesh(p.geo, mat); pm.castShadow = true; pm.receiveShadow = true;
        pivs[p.r].add(pm);
      }
    });
    if (lists.sweep) {
      // the outboard ailerons and flaps, and the wingtip points the vortices and lamps use, ride on the moving wing
      g.updateMatrixWorld(true);
      for (const sw of lists.sweep) for (const k of ["ailerons", "flaps"]) for (const a of lists[k] || []) if (a.s === sw.s) sw.grp.attach(a.grp.parent);
    }
    if (lists.props) {
      // the stand-in's blurred disc moves onto the real propeller, scaled to the real blades
      const P = lists.props[0], old = (U.props || [])[0]; let R = 0;
      for (const b of P.blades) b.traverse((q) => { if (q.isMesh) { const A = q.geometry.attributes.position; for (let i = 0; i < A.count; i++) R = Math.max(R, Math.hypot(A.getX(i), A.getY(i))); } });
      if (old && old.disc) { const r0 = old.disc.geometry.parameters.radius || 1; P.disc = old.disc; P.hub.add(old.disc); old.disc.position.set(0, 0, -d_(U) * 0.012); if (R > 0) old.disc.scale.setScalar(R / r0); g.remove(old.hub); }
    }
    let nn = 0;
    for (const k in lists) { U[k] = lists[k]; nn += lists[k].length; }
    U.autoSurfaces = nn;
  }

  /* ---------- baked-in landing gear ----------
   * Many files are posed with the gear down in one welded mesh, which would show under the jet in flight while the
   * game's own animated gear is up. With `dropGear` registered, pieces that hang below the belly and are about as
   * tall as they are long (wheels, legs, doors) are removed; stores (long in z) and ventral fins (short) stay. */
  const gearCache = new Map();
  function dropGear(skin, url, o) {
    let plan = gearCache.get(url);
    const meshes = []; skin.traverse((m) => { if (m.isMesh && !m.isSkinnedMesh && m.geometry && m.geometry.attributes.position) meshes.push(m); });
    skin.updateMatrixWorld(true);
    if (!plan) {
      // airframe reference levels from every vertex (in the oriented skin frame)
      const ys = [], v = new THREE.Vector3();
      let zMin = Infinity, zMax = -Infinity;
      for (const m of meshes) { const P = m.geometry.attributes.position, st = Math.max(1, Math.floor(P.count / 2000)); for (let i = 0; i < P.count; i += st) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); ys.push(v.y); zMin = Math.min(zMin, v.z); zMax = Math.max(zMax, v.z); } }
      const L = zMax - zMin, yMid = pct(ys, 0.5), yHi = pct(ys, 0.995), cut = yMid - (o.gearDepth || 0.03) * L - 0.12 * (yHi - yMid);
      plan = meshes.map((m) => {
        const G = m.geometry, P = G.attributes.position, I = G.index, nt = (I ? I.count : P.count) / 3;
        // components by welded position
        const q = L / 4000, key = new Map(), par = new Int32Array(P.count).map((_, i) => i);
        const find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
        const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
        const W = [];
        for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); W.push(v.clone()); const k = Math.round(v.x / q) + "," + Math.round(v.y / q) + "," + Math.round(v.z / q); const j = key.get(k); if (j != null) uni(i, j); else key.set(k, i); }
        const idx = (t, k) => (I ? I.getX(t * 3 + k) : t * 3 + k);
        for (let t = 0; t < nt; t++) { uni(idx(t, 0), idx(t, 1)); uni(idx(t, 0), idx(t, 2)); }
        const box = new Map();
        for (let i = 0; i < P.count; i++) { const r = find(i); let b = box.get(r); if (!b) box.set(r, (b = new THREE.Box3())); b.expandByPoint(W[i]); }
        const drop = new Set();
        for (const [r, b] of box) { const s = b.getSize(v); if (b.max.y < yMid && b.min.y < cut && s.y > 0.55 * s.z && s.z < 0.3 * L && s.x < 0.25 * L) drop.add(r); }
        if (!drop.size) return null;
        const keep = []; const groups = G.groups && G.groups.length ? G.groups : [{ start: 0, count: nt * 3, materialIndex: 0 }], ng = [];
        for (const gr of groups) { const st = keep.length; for (let t = gr.start / 3; t < (gr.start + gr.count) / 3; t++) if (!drop.has(find(idx(t, 0)))) keep.push(idx(t, 0), idx(t, 1), idx(t, 2)); ng.push({ start: st, count: keep.length - st, materialIndex: gr.materialIndex || 0 }); }
        if (keep.length === nt * 3) return null;
        const geo = new THREE.BufferGeometry();
        for (const k in G.attributes) geo.setAttribute(k, G.attributes[k]);
        geo.setIndex(keep); if (G.groups && G.groups.length) for (const gr of ng) geo.addGroup(gr.start, gr.count, gr.materialIndex);
        geo.computeBoundingBox(); geo.computeBoundingSphere();
        return geo;
      });
      gearCache.set(url, plan);
    }
    meshes.forEach((m, i) => { if (plan[i]) m.geometry = plan[i]; });
  }

  /* Some files' "paint" is unusable: the F-22's skin texture is a photo of a jet against the sky, which samples as
   * near-black, and several parts are 0x040404-0x1e1e1e. Files registered with repaint get the game's own livery
   * paint (colour, roughness, metalness of the procedural body) on their textured and near-black surfaces. */
  const paintCache = new WeakMap();
  function repaint(mt, o, M) {
    if (!o.repaint || !M || !M.body || !mt || mt.userData.rjGlass || !mt.isMeshStandardMaterial) return mt;
    const lum = mt.color ? mt.color.r * 0.3 + mt.color.g * 0.59 + mt.color.b * 0.11 : 1;
    const glow = mt.emissive && (mt.emissive.r + mt.emissive.g + mt.emissive.b) > 0.05;
    if (glow || !(mt.map || lum < 0.13)) return mt;
    let per = paintCache.get(M.body); if (!per) paintCache.set(M.body, (per = new Map()));
    const key = mt.map ? "skin" : "dark";
    if (!per.has(key)) {
      const b = M.body, c = b.color.clone();
      if (key === "dark") c.multiplyScalar(0.72); // intakes, bays and trim read a shade darker than the skin
      const p = new THREE.MeshStandardMaterial({ name: "rjPaint-" + key, color: c, roughness: b.roughness, metalness: b.metalness, side: THREE.DoubleSide, envMapIntensity: b.envMapIntensity });
      if (RJ.settings.quality !== "low") panelLines(p);
      if (b.userData.rjPat) p.userData.rjPat = b.userData.rjPat;
      p.userData.rjPBR = true;
      per.set(key, p);
    }
    return per.get(key);
  }

  /* The procedural airframe's engine nozzles, lip rings and lamp bulbs sit where ITS engines and wingtips are, which
   * rarely match the file's: left alone they show as a second set of nozzles poking out of the model and bulbs
   * floating off the wingtips. They are hidden (the file has its own nozzles; ac-lights.js re-places the glowing
   * lamps on the file's real wingtips), and each exhaust plume is moved onto the file's own nozzle exit, found by
   * casting rays forward from behind the jet around the procedural engine's position. */
  /** Seen from behind, a jet pipe is a flat dark floor with a raised rim round it: find that floor near the drawn engine
   * and return [centre x, centre y, exit z, radius], or null when there is no such hole. */
  function cavity(hits, fp, r, cell) {
    let best = null; const N = hits.length, tag = new Int32Array(N); let id = 0;
    for (let s = 0; s < N; s++) {
      if (tag[s]) continue;
      // grow the patch of surface at the same depth from this hit
      const st = [s], z0 = hits[s].z, pts = []; tag[s] = ++id;
      while (st.length) {
        const h = hits[st.pop()]; pts.push(h);
        for (let k = 0; k < N; k++) if (!tag[k] && Math.abs(hits[k].z - z0) < 0.07 && Math.hypot(hits[k].x - h.x, hits[k].y - h.y) < cell * 1.5) { tag[k] = id; st.push(k); }
      }
      if (pts.length < 6) continue;
      let cx = 0, cy = 0, m = 0; for (const h of pts) { cx += h.x; cy += h.y; } cx /= pts.length; cy /= pts.length;
      for (const h of pts) m += (h.x - cx) * (h.x - cx) + (h.y - cy) * (h.y - cy);
      const rho = Math.sqrt((pts.length * cell * cell) / Math.PI), round = (rho * rho) / 2 / (m / pts.length); // 1 for a filled disc
      if (round < 0.6 || rho < r * 0.35 || rho > r * 1.7) continue;
      // a rim standing out behind it, all the way round
      const sec = new Float32Array(12).fill(-1e9);
      for (const h of hits) { const dx = h.x - cx, dy = h.y - cy, q = Math.hypot(dx, dy); if (q > rho * 0.9 && q < rho + Math.max(cell * 2.5, rho * 0.6) && h.z > z0 + 0.12) { const a = Math.min(11, Math.floor((Math.atan2(dy, dx) / Math.PI + 1) * 6)); if (h.z > sec[a]) sec[a] = h.z; } }
      const rim = Array.from(sec).filter((z) => z > -1e8).sort((a, b) => a - b);
      if (rim.length < 8) continue;
      const score = pts.length * (rim.length / 12) * round / (1 + Math.hypot(cx - fp.x, cy - fp.y) / r);
      if (!best || score > best.score) best = { score, v: [cx, cy, rim[Math.floor(rim.length / 2)] - 0.05, rho + cell * 0.4] };
    }
    return best && best.v;
  }
  const FLAT = /\|(f22|f117|b2|b21|yf23)$/; // rectangular exhausts: no round pipe to look for
  /** The depth map of a tail seen from straight behind: for each engine window {x, y, R} a (2 NR + 1)² grid of the
   * rearmost surface. One pass over the triangles, however many engines there are. */
  function tailMap(g, meshes, wins, NR, zMin) {
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), W = 2 * NR + 1;
    for (const w of wins) w.z = new Float32Array(W * W).fill(-1e9);
    for (const m of meshes) {
      const G = m.geometry, I = G.index, Pa = G.attributes.position, mt = Array.isArray(m.material) ? m.material[0] : m.material;
      M.multiplyMatrices(inv, m.matrixWorld);
      const face = mt && mt.side === THREE.DoubleSide ? 0 : (M.determinant() < 0 ? -1 : 1) * (mt && mt.side === THREE.BackSide ? -1 : 1), n = Pa.count, P = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(Pa, i).applyMatrix4(M); P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; }
      const cnt = (I ? I.count : n) / 3;
      for (let t = 0; t < cnt; t++) {
        const a = (I ? I.getX(t * 3) : t * 3) * 3, b = (I ? I.getX(t * 3 + 1) : t * 3 + 1) * 3, c = (I ? I.getX(t * 3 + 2) : t * 3 + 2) * 3;
        const az = P[a + 2], bz = P[b + 2], cz = P[c + 2]; if (az < zMin && bz < zMin && cz < zMin) continue;
        const ax = P[a], ay = P[a + 1], bx = P[b], by = P[b + 1], cx = P[c], cy = P[c + 1], den = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
        if (Math.abs(den) < 1e-10 || den * face < 0) continue;
        const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
        for (const w of wins) {
          const k = NR / w.R, i0 = Math.max(-NR, Math.ceil((x0 - w.x) * k)), i1 = Math.min(NR, Math.floor((x1 - w.x) * k)), j0 = Math.max(-NR, Math.ceil((y0 - w.y) * k)), j1 = Math.min(NR, Math.floor((y1 - w.y) * k));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const x = w.x + i / k, y = w.y + j / k, u = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / den, q = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / den;
            if (u < -1e-4 || q < -1e-4 || u + q > 1.0001) continue;
            const z = az + u * (bz - az) + q * (cz - az), o = (j + NR) * W + i + NR; if (z > w.z[o]) w.z[o] = z;
          }
        }
      }
    }
  }
  const SEATS = new Map(); // measured nozzle positions by aircraft: every further copy of the same jet reuses them
  function seatEngines(g, holder, wide, key, jets) {
    const U = g.userData, d = U.dims; wide = wide || 1; // wide: search further out, for files whose engines sit well off the procedural ones
    for (const f of U.flames || []) { if (f.nozzle) f.nozzle.visible = false; if (f.lip) f.lip.visible = false; }
    if (U.nav && U.nav.meshes) for (const m of U.nav.meshes) if (m.isMesh && m.geometry && m.geometry.type === "SphereGeometry") m.visible = false;
    const meshes = [];
    holder.traverse((m) => { if (m.isMesh && m.visible) { const mt = Array.isArray(m.material) ? m.material[0] : m.material; if (!mt || !mt.userData.rjGlass) meshes.push(m); } });
    if (!meshes.length) return;
    g.updateMatrixWorld(true);
    const fls = U.flames || [], memo = jets ? fls.map((f) => { // jets: measured by hand [|x|, y, z, radius], for pipes that can't be found from behind
      const side = fls.filter((q) => !q.small && q.flame.position.x * f.flame.position.x > 0).sort((a, b) => Math.abs(a.flame.position.x) - Math.abs(b.flame.position.x)), j = jets[side.indexOf(f)];
      return j ? [Math.sign(f.flame.position.x) * j[0], j[1], j[2], j[3]] : null;
    }) : SEATS.get(key), NR = 10, wins = fls.map((f) => ({ x: f.flame.position.x, y: f.flame.position.y, R: f.r * Math.max(1.6 * wide, 2.6) }));
    if (!memo) tailMap(g, meshes, wins, NR, d.maxZ - d.len * 0.45);
    const found = memo ? memo.map((p) => p && p.slice()) : fls.map((f, fi) => {
      if (f.small) return null;
      const fp = f.flame.position, r = f.r, R = wins[fi].R, hits = [];
      for (let iy = -NR; iy <= NR; iy++) for (let ix = -NR; ix <= NR; ix++) {
        const x = fp.x + (ix / NR) * R, y = fp.y + (iy / NR) * R, z = wins[fi].z[(iy + NR) * (2 * NR + 1) + ix + NR];
        if (Math.hypot(x - fp.x, y - fp.y) <= R && z > d.maxZ - d.len * 0.45) hits.push({ x, y, z });
      }
      if (hits.length < 6) return null; // nothing that looks like an engine there: keep the procedural position
      if (RJ.logHits) console.log("HITS " + JSON.stringify({ k: key, wide, x: fp.x, y: fp.y, z: fp.z, r, len: d.len, maxZ: d.maxZ, hits: hits.map((h) => [+h.x.toFixed(3), +h.y.toFixed(3), +h.z.toFixed(3)]) }));
      const own = Math.abs(fp.x) > 0.05 ? hits.filter((h) => h.x * fp.x > 0) : hits; // each engine on its own side
      const cav = FLAT.test(key) ? null : cavity(own, fp, r, R / NR);
      if (RJ.logSurf) console.log("nozzle", key, cav ? cav.map((v) => v.toFixed(2)).join(" ") : "no cavity", "drawn", [fp.x, fp.y, fp.z, r].map((v) => v.toFixed(2)).join(" "));
      if (cav) return cav;
      for (let i = hits.length - 1; i >= 0; i--) if (Math.hypot(hits[i].x - fp.x, hits[i].y - fp.y) > r * 1.6 * wide || hits[i].z < d.maxZ - d.len * 0.3) hits.splice(i, 1);
      if (hits.length < 6) return null;
      // no open nozzle to be seen (a solid cone, a plug): the exit is the rearmost surface around the engine axis, and
      // enough of it: a stabilator corner, a hook or a petal tip sticking out behind must not drag the flame off the nozzle
      const zs = hits.filter((h) => Math.hypot(h.x - fp.x, h.y - fp.y) < r * 1.25).map((h) => h.z).sort((a, b) => b - a), zMax = zs.length > 8 ? zs[Math.floor(zs.length * 0.12)] : Math.max(...hits.map((h) => h.z));
      const rim = hits.filter((h) => h.z > zMax - r * 0.9 && h.z < zMax + r * 0.4);
      let cx = 0, cy = 0; for (const h of rim) { cx += h.x; cy += h.y; } cx /= rim.length; cy /= rim.length;
      // only trust a centre near the procedural one (a tail fin or stabilator edge can be the rearmost thing in view)
      if (Math.hypot(cx - fp.x, cy - fp.y) > r * 1.2 * wide) { cx = fp.x; cy = fp.y; }
      return [cx, cy, zMax - r * 0.15];
    });
    if (!memo) SEATS.set(key, found.map((p) => p && p.slice()));
    // twin engines stay mirror images: average a left/right pair, or mirror the side that was found onto the other
    fls.forEach((f, i) => {
      const p = f.flame.position;
      const j = fls.findIndex((g2, k) => k !== i && Math.abs(g2.flame.position.x + p.x) < 0.05 && Math.abs(g2.flame.position.y - p.y) < 0.05 && Math.abs(g2.flame.position.z - p.z) < 0.05 && Math.abs(p.x) > 0.05);
      if (j < 0 || i > j) return;
      const A = found[i], B = found[j];
      if (!A && !B) return;
      const ax = A ? Math.abs(A[0]) : Math.abs(B[0]), bx = B ? Math.abs(B[0]) : ax, x = (ax + bx) / 2;
      const rho = (A || B)[3] || (B || A)[3];
      const y = ((A || B)[1] + (B || A)[1]) / 2, z = ((A || B)[2] + (B || A)[2]) / 2;
      found[i] = [Math.sign(p.x) * x, y, z, rho]; found[j] = [-Math.sign(p.x) * x, y, z, rho];
    });
    fls.forEach((f, i) => {
      const P = found[i]; if (!P) return;
      if (P[3]) { const k = RJ.clamp((P[3] * 1.08) / f.r, 0.6, 1.25); f.r *= k; f.glow.scale.setScalar(k); } // as wide as the real jet pipe
      f.flame.position.set(P[0], P[1], P[2]); f.glow.position.set(P[0], P[1], P[2] - f.r * 0.3);
      if (U.nozzles && U.nozzles[i]) U.nozzles[i].set(P[0], P[1], P[2] + f.r * 0.3);
    });
  }

  /** Called by RJ.buildAircraft after the procedural build. Never throws; the procedural model stays on failure. */
  Mo.apply = function (g, id, livery) {
    const o = REG[id + ":" + livery] || REG[id]; // a paint-specific model (e.g. "fa18e:blueangels") wins
    if (!o) return;
    fetchModel(o.url).then((src) => (isRigged(src) ? skel().then(() => src) : src)).then((src) => {
      if (g.userData.disposed) return;
      const M = g.userData.materials || {}, d = g.userData.dims;
      const skin = isRigged(src) ? THREE.SkeletonUtils.clone(src) : src.clone(true);
      // parts the file carries in alternative states (gear down, spare weapon rails) are left out
      if (o.hide) { const re = o.hide, drop = []; skin.traverse((q) => { if (q !== skin && re.test(q.name || "")) drop.push(q); }); for (const q of drop) if (q.parent) q.parent.remove(q); }
      // the files' own exhaust plumes would double the game's afterburner flames
      if (o.hideMat) { const drop = []; skin.traverse((q) => { if (q.isMesh) { const ms = Array.isArray(q.material) ? q.material : [q.material]; if (ms.some((mt) => o.hideMat.test(mt.name || ""))) drop.push(q); } }); for (const q of drop) q.parent.remove(q); } // removed, so they don't stretch the fitted length
      if (o.quat) skin.quaternion.fromArray(o.quat); else skin.rotation.y = o.auto ? autoYaw(points(skin)) : o.rotY || 0; // quat: files posed off-axis
      skin.updateMatrixWorld(true);
      if (o.dropGear) try { dropGear(skin, o.url, o); } catch (e) { console.warn("gear of " + id + " left in place", e && e.message); }
      // fit to the procedural airframe: same length, centred on its bounding box
      const bb = isRigged(skin) ? new THREE.Box3().setFromPoints(points(skin)) : new THREE.Box3().setFromObject(skin), sz = bb.getSize(new THREE.Vector3());
      const s = d.len / Math.max(1e-3, sz.z);
      const holder = new THREE.Group();
      holder.add(skin);
      holder.scale.setScalar(s);
      const c = bb.getCenter(new THREE.Vector3()).multiplyScalar(s); if (o.dx) c.x -= o.dx; // dx: files whose bounding box is lopsided (metres)
      holder.position.set(-c.x, d.minY + d.height * 0.5 - c.y, (d.minZ + d.maxZ) * 0.5 - c.z);
      const ac = (RJ.AIRCRAFT && RJ.AIRCRAFT[id]) || {};
      skin.traverse((m) => {
        if (!m.isMesh) return;
        m.castShadow = true; m.receiveShadow = true;
        if (Array.isArray(m.material)) m.material = m.material.map((mt) => repaint(pbr(mt, ac), o, M));
        else m.material = repaint(pbr(m.material, ac), o, M);
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        if (mats.some((mt) => mt.userData.rjGlass)) m.castShadow = false;
        if (RJ.lighting && RJ.lighting.track) RJ.lighting.track(mats);
      });
      // hide the procedural skin, keeping gear, flames, nozzles, lights, pilot and anything animated
      const skinMats = new Set([M.body, M.trim, M.facet, M.glass, M.accent, M.white, M.dark].filter(Boolean)); // white/dark: the stand-in's stores and intakes
      if (o.hideProc) for (const k of o.hideProc) if (M[k]) skinMats.add(M[k]);
      g.traverse((q) => { if (q.userData && q.userData.rjPitot) q.visible = false; }); // the stand-in's nose probe floats off the real nose // extra stand-in parts the real model already has (e.g. the SR-71's inlet spikes)
      const keep = new Set();
      g.traverse((q) => { if (q.userData && q.userData.rjGear) q.traverse((r) => keep.add(r)); });
      g.traverse((m) => { if (m.isMesh && skinMats.has(m.material) && !keep.has(m)) m.visible = false; });
      g.add(holder);
      g.userData.gltf = holder;
      // a few files model their own landing gear (always down, sometimes rigged to bones): the game's animated gear
      // legs stay in charge, so collapse the file's copy (bones are scaled to nothing, plain meshes hidden)
      skin.traverse((q) => {
        if (!/gear/i.test(q.name || "") || (q.parent && /gear/i.test(q.parent.name || ""))) return;
        if (q.isBone) q.scale.setScalar(1e-4); else q.visible = false;
      });
      try { seatEngines(g, holder, o.engineSearch, o.url + "|" + id, o.jets); } catch (e) { console.warn("engine exhausts of " + id + " left in place", e && e.message); }
      try { rigSurfaces(g, skin); } catch (e) { console.warn("control surfaces of " + id + " left static", e && e.message); }
      try { autoSurfaces(g, skin, o, id + (REG[id + ":" + livery] ? ":" + livery : "")); } catch (e) { console.warn("auto control surfaces of " + id + " skipped", e && e.message); }
      if (RJ.paint && !REG[id + ":" + livery]) try { RJ.paint.gltf(g, holder, id, livery); } catch (e) { console.warn("paint of " + id + " skipped", e && e.message); } // the chosen paint job (paint.js)
      if (g.userData.rjCustom && RJ.custom) try { RJ.custom.gltf(g, holder, id); } catch (e) { console.warn("custom art of " + id + " skipped", e && e.message); } // your nose / tail art (custom.js)
      if (RJ.acLights) RJ.acLights.refit(g, ac, holder); // lamps onto the real model's wingtips, spine and tail
    }).catch((e) => console.warn("Aircraft model " + id + " unavailable; using the procedural airframe", e && e.message ? e.message : e));
  };

  /* Airframes from Sketchfab, all CC BY 4.0 (credits in assets/CREDITS-A.md and on the main menu). Textures were
     downscaled to <= 2048 px. rotY turns each file's nose onto -Z (measured from the meshes). */
  const SF = "assets/aircraft/";
  Mo.register("f22", { url: SF + "f22.glb", rotY: -Math.PI / 2, hideProc: ["metal"], hideMat: /plume/i, repaint: true, credit: "Lockheed Martin F-22 Raptor by andertan (CC BY 4.0)" });
  Mo.register("su57", { url: SF + "su57.glb", rotY: -Math.PI / 2, hideProc: ["metal"], credit: "Sukhoi Su-57 Felon by andertan (CC BY 4.0)" });
  Mo.register("sr71", { url: SF + "sr71.glb", rotY: -0.9146, hideProc: ["metal"], credit: "SR-71 by manilov.ap (CC BY 4.0)" });
  Mo.register("b2", { url: SF + "b2s.glb", rotY: Math.PI, credit: "B2 Spirit by dannzjs (CC BY 4.0)" });
  Mo.register("f117", { url: SF + "f117.glb", rotY: Math.PI, credit: "F-117 Nighthawk with GBU-12 by Jeyhun1985 (CC BY 4.0)" });
  Mo.register("fa18e:blueangels", { url: SF + "fa18e_ba.glb", rotY: -Math.PI / 2, credit: "Blue Angels FA/18 by Aidan McTaggart (CC BY 4.0)" });
  Mo.register("yf23", { url: SF + "yf23.glb", surf: { stab: false }, quat: [-0.4967, 0.1579, -0.0924, 0.8484], credit: "YF-23 Black Jet Fighter by Mymeria (CC BY 4.0)" });
  Mo.register("xb70", { url: SF + "xb70.glb", rotY: 0, jets: [[0.7, 0.56, 25.3, 0.4], [2.2, 0.56, 25.3, 0.4], [3.6, 0.6, 25.2, 0.4]], credit: "North American XB-70 Valkyrie by Muhamad Mirza Arrafi (CC BY 4.0)" });
  Mo.register("b52", { url: SF + "b52.glb", rotY: Math.PI, credit: "Boeing B-52 Stratofortress by hruschak30 (CC BY 4.0)" });
  Mo.register("x15", { url: SF + "x15.glb", rotY: -Math.PI / 2, credit: "North American X-15 Plane by cmoreau (CC BY 4.0)" });
  // the intro opens on the Blue Angels: start fetching their model with the page, not when the jets are built
  setTimeout(() => fetchModel(REG["fa18e:blueangels"].url).catch(() => {}), 0);
  Mo.register("f16", { url: SF + "f16.glb", rotY: 0, surf: { flap: false }, credit: "F16-C Falcon by Carlos.Maciel (CC BY 4.0)" });
  Mo.register("a10", { url: SF + "a10.glb", rotY: Math.PI, hideProc: ["metal"], surf: { elev: true }, credit: "A10 Thunderbolt II by blarg (CC BY 4.0)" });
  Mo.register("f14", { url: SF + "f14.glb", rotY: Math.PI, engineSearch: 1.7, surf: { ail: false, sweep: { x: 0.37, rad: 0.82 } }, credit: "F-14 TOMCAT by Ryan.Qin (CC BY 4.0)" });
  Mo.register("a380", { url: SF + "a380.glb", rotY: Math.PI, hideProc: ["metal"], credit: "Airbus A380 model by Nobilis 2 (CC BY 4.0), repainted for Jet City Air" });
  Mo.register("f35a", { url: SF + "f35a.glb", rotY: Math.PI / 2, hide: /landingOn|spw\d|refuel/i, credit: "F-35 Lightning II by CloudHub (CC BY 4.0)" });
})(window.RJ);

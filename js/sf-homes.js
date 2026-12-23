/* Jet City — San Francisco's neighbourhoods around the real street-map core: what stands between and on the row houses that
 * sf.js places (one instanced box per terrace, painted lot by lot).
 *   ground   every block with its half of the streets around it: asphalt, kerbs, pavements, crossings, parked and moving cars,
 *            gardens with fences behind the houses, lamp light at night — one mesh per 2 km tile, all painted in the shader
 *   trees    gardens and pavements, near tiles only
 *   fronts   angled bay windows, cornices, gables, parapets and front steps on the houses near the camera (one small instanced
 *            mesh per street side, refilled as you fly)
 * Colours, lots and heights come from the same hashes as the painted houses, so nothing changes place when detail appears. */
(function (RJ) {
  "use strict";
  const H = (RJ.sfHomes = { LOT: 7.6, ROAD: 4.9, WALK: 8, DEPTH: 16 }), LOT = H.LOT, V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const Q = () => ({ low: 0, medium: 1, high: 2, ultra: 3 })[RJ.settings.quality] ?? 1;
  const HASH = "float fcH(vec2 p){ p = mod(p, 619.0); return fract(sin(dot(p, vec2(41.7, 289.3))) * 23758.5453); }";
  H.PAL = [
    "vec3 rjPal(float h) {",
    "  if (h < 0.10) return vec3(0.80, 0.74, 0.60); if (h < 0.19) return vec3(0.84, 0.68, 0.36); if (h < 0.28) return vec3(0.36, 0.54, 0.68);",
    "  if (h < 0.36) return vec3(0.42, 0.60, 0.45); if (h < 0.44) return vec3(0.80, 0.48, 0.48); if (h < 0.51) return vec3(0.55, 0.47, 0.68);",
    "  if (h < 0.59) return vec3(0.84, 0.54, 0.34); if (h < 0.66) return vec3(0.44, 0.50, 0.33); if (h < 0.79) return vec3(0.82, 0.81, 0.77);",
    "  if (h < 0.86) return vec3(0.24, 0.33, 0.46); if (h < 0.92) return vec3(0.62, 0.30, 0.22); return vec3(0.52, 0.52, 0.50); }"].join("\n").replace(/return vec3\(([^)]*)\)/g, (_, c) => { const v = c.split(",").map(Number), g = (v[0] + v[1] + v[2]) / 3; return "return vec3(" + v.map((x) => ((x * 0.76 + g * 0.24) * 0.93).toFixed(3)).join(", ") + ")"; });
  /** Districts differ in tone: pale stucco, warm tile and tar, cool grey, here and there almost white. Needs gn(). */
  H.GN = "float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(fcH(i), fcH(i + vec2(1.0, 0.0)), f.x), mix(fcH(i + vec2(0.0, 1.0)), fcH(i + vec2(1.0, 1.0)), f.x), f.y); }";
  H.DIST = "vec3 rjDist(vec2 p){ float a = gn(p * 0.00115 + 3.0), b = gn(p * 0.0021 + 17.0), k = gn(p * 0.0052 + 41.0); vec3 t = mix(vec3(0.90, 0.93, 0.97), vec3(1.26, 1.19, 1.08), smoothstep(0.25, 0.75, a)); t = mix(t, vec3(1.17, 1.02, 0.90), smoothstep(0.56, 0.8, b) * 0.6); t = mix(t, vec3(0.94, 1.0, 0.87), smoothstep(0.6, 0.84, 1.0 - b) * 0.45); return max(vec3(0.5), 1.0 + (t * (0.92 + 0.2 * k) - 1.0) * 1.7); }";
  /** Which blocks are parks (the same every time; block numbers as in sf.js). */
  H.isPark = (i, j, east) => { const h = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7 + (east ? 57 : 0)) * 43758.5453; return v - Math.floor(v); }; return h(i, j) < 0.022 || h(i >> 1, (j >> 1) + 90) < 0.03; };
  const SEED = "* 0.013 + "; // the seed of a terrace: x * 0.013 + z * 0.007 (see VSH in sf.js)

  /* ======================= the ground of the blocks ======================= */
  let gMat = {};
  function groundMat(hw, hd) {
    const k = hw + "_" + hd; if (gMat[k]) return gMat[k];
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4, name: "sfBlocks" });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rjNight = RJ.sf.night; sh.uniforms.rjTime = RJ.sf.time; sh.uniforms.rjWet = RJ.cityKit ? RJ.cityKit.WET : { value: 0 }; sh.uniforms.rjHalf = { value: new THREE.Vector2(hw, hd) };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aU; attribute vec3 aB; varying vec2 vU; varying vec2 vWp; varying vec3 vDt; flat varying vec3 vB;\n" + HASH + "\n" + H.GN + "\n" + H.DIST)
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nvU = aU * 0.1; vB = aB; { vec3 wp = (modelMatrix * vec4(transformed, 1.0)).xyz; vWp = wp.xz; vDt = rjDist(wp.xz); transformed.y += clamp((length(cameraPosition - wp) - 1200.0) * 0.0012, 0.0, 4.0); }");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float rjNight; uniform float rjTime; uniform float rjWet; uniform vec2 rjHalf; varying vec2 vU; varying vec2 vWp; varying vec3 vDt; flat varying vec3 vB; vec3 gEm; float gWet;\n" + HASH +
        "\n" + H.GN +
        "\nfloat bx(float v, float a, float b, float w){ return smoothstep(a - w, a + w, v) * (1.0 - smoothstep(b - w, b + w, v)); }")
        .replace("#include <color_fragment>", [
          "#include <color_fragment>", "{",
          "  vec2 e = rjHalf - abs(vU); float alongX = step(e.y, e.x), d = min(e.x, e.y), o = max(e.x, e.y);", // d: metres from the middle of the nearest street, o: from the middle of the crossing one
          "  float w = max(fwidth(vU.x), fwidth(vU.y)), aa = 0.6 * w + 0.03, fine = 1.0 - smoothstep(0.35, 1.4, w), mid = 1.0 - smoothstep(1.2, 4.0, w);",
          "  float al = alongX > 0.5 ? vWp.x : vWp.y, side = alongX > 0.5 ? sign(vU.y) : sign(vU.x), loc = alongX > 0.5 ? vU.x : vU.y;",
          "  vec2 st = alongX > 0.5 ? vec2(3.0, vB.y + step(0.0, vU.y)) : vec2(5.0, vB.x + step(0.0, vU.x));",
          "  float big = step(0.62, fcH(st * 1.7)), nz = gn(vWp * 0.35), n2 = gn(vWp * 2.3) * fine + 0.5 * (1.0 - fine);",
          "  vec3 asph = vec3(0.066, 0.068, 0.074) * (0.82 + 0.3 * nz + 0.12 * n2), walk = vec3(0.27, 0.262, 0.245) * (0.88 + 0.16 * nz);",
          "  walk *= 1.0 - 0.22 * fine * max(1.0 - smoothstep(0.02, 0.06, abs(fract(loc / 1.6) - 0.5) * 1.6), 0.0);",
          // gardens: one strip per lot with its own planting, fences between them
          "  float li = floor(vU.x / 7.6), lh = fcH(vec2(li + vB.x * 23.0, vB.y * 7.0 + step(0.0, vU.y))); vec3 yard = lh < 0.55 ? mix(vec3(0.085, 0.13, 0.04), vec3(0.17, 0.195, 0.075), clamp(nz * 0.7 + lh * 0.6, 0.0, 1.0)) : lh < 0.76 ? vec3(0.21, 0.165, 0.11) : vec3(0.29, 0.265, 0.23);",
          "  yard = mix(yard, vec3(0.055, 0.095, 0.03), smoothstep(0.58, 0.72, gn(vWp * 0.21 + 9.0))); yard *= (0.75 + 0.45 * n2) * mix(1.35, 1.0, mid);",
          "  float fnc = max(1.0 - smoothstep(0.05, 0.12 + aa, abs(fract(vU.x / 7.6) - 0.5 + 0.5 * sign(0.5 - fract(vU.x / 7.6))) * 7.6), 1.0 - smoothstep(0.08, 0.14 + aa, abs(vU.y))) * mid; yard = mix(yard, vec3(0.17, 0.12, 0.08), fnc * 0.8);",
          "  vec3 c = mix(walk, yard, smoothstep(7.9, 8.1 + aa, d));",
          "  { float inr = step(8.0, e.x) * bx(e.y, 8.0, 24.0, aa); if (inr > 0.0) { float rh = fcH(vec2(floor(vU.x / 7.6) + vB.x * 19.0, vB.y * 5.0 + step(0.0, vU.y))); vec3 rc = rh < 0.86 ? mix(vec3(0.13, 0.13, 0.135), vec3(0.46, 0.45, 0.42), rh * rh * 1.35) : rh < 0.94 ? vec3(0.30, 0.13, 0.09) : vec3(0.17, 0.21, 0.19); c = mix(c, rc, inr * (1.0 - vB.z)); } }",
          // a neighbourhood park fills its block: lawn, groups of trees, two crossing paths
          "  if (vB.z > 0.5) { float g1 = gn(vWp * 0.045), tr = smoothstep(0.5, 0.6, gn(vWp * 0.09 + 4.0) * 0.7 + gn(vWp * 0.31) * 0.3); vec3 pk = mix(vec3(0.10, 0.17, 0.045), vec3(0.17, 0.23, 0.075), g1) * (0.85 + 0.3 * n2); pk = mix(pk, vec3(0.045, 0.085, 0.025) * (0.8 + 0.5 * nz), tr * 0.9); float pa = min(abs(vU.x * rjHalf.y - vU.y * rjHalf.x), abs(vU.x * rjHalf.y + vU.y * rjHalf.x)) / length(rjHalf); pk = mix(pk, walk * 1.05, 1.0 - smoothstep(1.3, 1.5 + aa, min(pa, abs(length(vU) - 15.0)))); c = mix(walk, pk, smoothstep(7.9, 8.1 + aa, d)); }",
          "  float ave = step(0.86, fcH(st * 2.9 + 1.0)), farK = smoothstep(1.0, 4.0, w), rw = 4.9 + ave * farK * 4.2; float road = 1.0 - smoothstep(rw - aa, rw + aa, d); c = mix(c, asph, road); c *= 1.0 - 0.35 * bx(d, 4.86, 5.02, 0.02 + aa) * mid;",
          "  gWet = (1.0 - smoothstep(7.9, 8.1, d)); gEm = vec3(0.0);",
          "  float open = step(12.0, o), mf = 0.0, mon = 0.0; if (mid > 0.0 || rjNight > 0.01) {", // away from the crossing
          "  float ln = big > 0.5 ? bx(d, 0.10, 0.22, aa) : bx(d, -1.0, 0.08, aa) * step(0.45, fract(loc / 9.0)); c = mix(c, vec3(0.62, 0.47, 0.10), ln * open * road * mid * 0.9);",
          "  float zeb = bx(o, 5.6, 8.4, aa) * step(0.5, fract(d / 1.1)) * road; c = mix(c, vec3(0.55), zeb * mid * 0.8);",
          // parked cars at both kerbs, moving ones in the lanes: rows of cells along the street
          "  float ci = floor(al / 6.2), cf = (fract(al / 6.2) - 0.5) * 6.2, h1 = fcH(vec2(ci, st.x * 31.0 + st.y * 3.0 + side)); float car = step(h1, 0.7) * open * bx(abs(cf), -1.0, 2.15, aa) * bx(d, 2.95, 4.72, aa); float shade = 1.0;",
          "  float ccx = cf, ccy = (d - 3.83);",
          "  float v = 9.0 + 3.0 * big, mv = al - side * (alongX > 0.5 ? 1.0 : -1.0) * rjTime * v, mc = floor(mv / 46.0), h2 = fcH(vec2(mc * 1.3, st.x * 17.0 + st.y + side * 3.0)); mf = (fract(mv / 46.0) - 0.5) * 46.0 + (fcH(vec2(mc, st.y)) - 0.5) * 22.0; mon = step(h2, 0.16 + 0.34 * big); float mcar = mon * bx(abs(mf), -1.0, 2.2, aa) * bx(d, 0.55, 2.35, aa);",
          "  if (mcar > car) { car = mcar; ccx = mf; ccy = d - 1.45; h1 = h2 * 2.3; }",
          "  float hc = fract(h1 * 13.7); vec3 paint = hc < 0.3 ? vec3(0.62) : hc < 0.5 ? vec3(0.045) : hc < 0.66 ? vec3(0.24, 0.25, 0.27) : hc < 0.78 ? vec3(0.07, 0.13, 0.30) : hc < 0.9 ? vec3(0.38, 0.045, 0.035) : vec3(0.42, 0.36, 0.24);",
          "  float glass = (bx(ccx, -1.5, -0.9, aa) + bx(ccx, 0.35, 1.05, aa)) * bx(abs(ccy), -1.0, 0.72, aa); paint = mix(paint, vec3(0.02, 0.025, 0.03), min(1.0, glass) * fine); paint *= 0.85 + 0.3 * bx(abs(ccy), -1.0, 0.6, aa);",
          "  c = mix(c, paint, car * mid); } c = mix(c, c * 0.72, (1.0 - mid) * road * 0.4);",
          // night: a lamp every 32 m, warm pools that melt into glowing lines from the air, headlights and tail lights
          "  if (rjNight > 0.01) { float lf = (fract(loc / 32.0 + 0.25 * side) - 0.5) * 32.0, l2 = lf * lf + (d - 5.6) * (d - 5.6) * 1.6; float pool = mix(0.30, 0.10 + 1.25 * exp(-l2 / 95.0), mid) * (1.0 - smoothstep(7.0, 13.0, d));",
          "    vec3 lc = vec3(1.0, 0.62, 0.28); gEm += (c * 2.4 + vec3(0.030, 0.026, 0.020)) * lc * pool * (0.75 + 0.5 * big);",
          "    float dr = mf * side * (alongX > 0.5 ? 1.0 : -1.0); float wide = 0.75 + w; gEm += mon * open * (vec3(1.0, 0.92, 0.75) * (exp(-pow((dr - 5.0) / 3.4, 2.0)) * 0.35 * step(2.0, dr) + 2.6 * exp(-pow((dr - 2.3) / wide, 2.0))) + vec3(1.0, 0.05, 0.02) * 1.6 * exp(-pow((dr + 2.3) / wide, 2.0))) * bx(d, 0.4, 2.6, 0.3) * (1.0 - smoothstep(4.0, 9.0, w));",
          "    gEm += vec3(1.0, 0.7, 0.4) * 0.02 * bx(d, 7.0, 9.0, 1.0); gEm *= rjNight; }",
          "  { vec3 fr = mix(c, vec3(dot(c, vec3(0.34))), 0.25) * 1.12 + vec3(0.034, 0.032, 0.028); fr = mix(fr * vDt, c * vec3(0.8, 0.82, 0.88) + 0.012, road * ave); if (vB.z > 0.5) fr = c * 1.05; c = mix(c * vec3(1.02, 1.0, 0.97), fr, smoothstep(1.4, 5.0, w)); } diffuseColor.rgb = c * (1.0 - 0.4 * rjWet * gWet);", , "}"].join("\n")) // (from afar the pale fronts and roofs count in)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.22, rjWet * gWet * 0.85);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += gEm;");
    };
    m.customProgramCacheKey = () => "sfBlocks5"; return (gMat[k] = m);
  }
  /** blocks: { x, z, bw, bd, i, j } with houses on them. G: ground height. */
  H.ground = function* (grp, blocks, G) {
    const T = new Map(), nx = 4, nz = 2, out = []; // every block: 4 × 2 squares near, 2 × 1 far (the second half of the index)
    for (const b of blocks) { const k = Math.floor(b.x / 2000) + "," + Math.floor(b.z / 2000) + "," + b.bw; let t = T.get(k); if (!t) T.set(k, (t = { x: (Math.floor(b.x / 2000) + 0.5) * 2000, z: (Math.floor(b.z / 2000) + 0.5) * 2000, bw: b.bw, bd: b.bd, L: [] })); t.L.push(b); }
    for (const t of T.values()) {
      const n = t.L.length, nv = (nx + 1) * (nz + 1), P = new Float32Array(n * nv * 3), N = new Float32Array(n * nv * 3), U = new Int16Array(n * nv * 2), B = new Uint8Array(n * nv * 4), I = new (n * nv > 65535 ? Uint32Array : Uint16Array)(n * nx * nz * 6 + n * nx * nz * 1.5), hy = new Float32Array(nv);
      let v = 0, q = 0, lo = 1e9, hi = -1e9;
      for (const b of t.L) { yield; const v0 = v, sx = b.bw / nx, sz = b.bd / nz;
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) hy[j * (nx + 1) + i] = G(b.x - b.bw / 2 + i * sx, b.z - b.bd / 2 + j * sz);
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++, v++) { const at = (a, c) => hy[c * (nx + 1) + a], i0 = Math.max(0, i - 1), i1 = Math.min(nx, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nz, j + 1);
          const gx = (at(i1, j) - at(i0, j)) / ((i1 - i0) * sx), gz = (at(i, j1) - at(i, j0)) / ((j1 - j0) * sz), l = Math.hypot(gx, gz, 1), y = at(i, j) + 0.9; lo = Math.min(lo, y); hi = Math.max(hi, y);
          P[v * 3] = b.x - b.bw / 2 + i * sx - t.x; P[v * 3 + 1] = y; P[v * 3 + 2] = b.z - b.bd / 2 + j * sz - t.z; N[v * 3] = -gx / l; N[v * 3 + 1] = 1 / l; N[v * 3 + 2] = -gz / l; U[v * 2] = Math.round((i / nx - 0.5) * b.bw * 10); U[v * 2 + 1] = Math.round((j / nz - 0.5) * b.bd * 10); B[v * 4] = b.i & 255; B[v * 4 + 1] = b.j & 255; B[v * 4 + 2] = b.park ? 1 : 0; }
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = v0 + j * (nx + 1) + i, c = a + nx + 1; I[q++] = a; I[q++] = c; I[q++] = a + 1; I[q++] = a + 1; I[q++] = c; I[q++] = c + 1; } }
      const fine = q; for (let b = 0; b < n; b++) for (let i = 0; i < 2; i++) { const a = b * nv + i * 2, c = a + 2 * (nx + 1); I[q++] = a; I[q++] = c; I[q++] = a + 2; I[q++] = a + 2; I[q++] = c; I[q++] = c + 2; }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 3)); g.setAttribute("aU", new THREE.BufferAttribute(U, 2)); g.setAttribute("aB", new THREE.BufferAttribute(B, 4)); g.setIndex(new THREE.BufferAttribute(I, 1));
      g.boundingSphere = new THREE.Sphere(V3(0, (lo + hi) / 2, 0), 1540 + (hi - lo) / 2);
      const m = new THREE.Mesh(g, groundMat(t.bw / 2, t.bd / 2)); m.position.set(t.x, 0, t.z); m.receiveShadow = true; m.layers.set(5); m.userData.tile = t; t.L = null; t.near = [0, fine]; t.far = [fine, q - fine]; m.name = "sfBlocks"; grp.add(m); out.push(m);
    }
    H.grounds = out; return out;
  };

  /* ======================= trees ======================= */
  H.trees = function* (grp, blocks, G) {
    const A = new THREE.IcosahedronGeometry(1, 0), n = A.attributes.position.count, P = [], C = [], N = [], put = (g, sx, sy, sz, y, ox, oz, c) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), yy = p.getY(i), z = p.getZ(i); P.push(x * sx + ox, yy * sy + y, z * sz + oz); const l = Math.hypot(x, yy + 0.25, z) || 1; N.push(x / l, (yy + 0.25) / l, z / l); C.push(...c); } };
    put(A, 0.42, 0.34, 0.42, 0.68, 0, 0, [1, 1, 1]); if (Q() > 1) put(A, 0.3, 0.24, 0.3, 0.86, 0.16, 0.1, [1.12, 1.12, 1.05]); const tk = new THREE.CylinderGeometry(0.035, 0.05, 0.5, 4, 1, true).toNonIndexed(); put(tk, 1, 1, 1, 0.25, 0, 0, [0.55, 0.4, 0.3]);
    const base = new THREE.BufferGeometry(); base.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); base.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); base.setAttribute("color", new THREE.Float32BufferAttribute(C, 3)); void n;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, name: "sfTrees" });
    mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vTp;").replace("#include <begin_vertex>", "#include <begin_vertex>\n#ifdef USE_INSTANCING\nvTp = (instanceMatrix * vec4(position, 1.0)).xyz;\n#else\nvTp = position;\n#endif");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTp;\n" + HASH).replace("#include <color_fragment>", "#include <color_fragment>\n{ vec3 q = floor(vTp * 2.6); float f = 1.0 - smoothstep(0.3, 1.2, length(fwidth(vTp)) * 2.6); diffuseColor.rgb *= mix(0.95, 0.6 + 0.8 * fcH(q.xz + q.y * 7.0), f); }"); };
    mat.customProgramCacheKey = () => "sfTrees";
    const T = new Map(), R = RJ.vkit.rng(1849), per = [4, 11, 13, 16][Q()], out = [], m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), Y = V3(0, 1, 0), p = V3(0, 0, 0), s = V3(1, 1, 1), c = new THREE.Color(), PAL = [0x2f4720, 0x3b5526, 0x263d1e, 0x4a5c2c, 0x34502a, 0x55592e];
    for (const b of blocks) { const k = Math.floor(b.x / 1200) + "," + Math.floor(b.z / 1200); let t = T.get(k); if (!t) T.set(k, (t = { x: (Math.floor(b.x / 1200) + 0.5) * 1200, z: (Math.floor(b.z / 1200) + 0.5) * 1200, L: [] }));
      for (let i = 0; i < (b.park ? per * 3 : per); i++) { const yard = b.park ? i < per * 2.7 : i < per * 0.7, x = b.x + (R() - 0.5) * (b.bw - 26), z = yard ? b.z + (R() - 0.5) * (b.bd - (b.park ? 24 : 54)) : b.z + (R() < 0.5 ? -1 : 1) * (b.bd / 2 - 6.4); t.L.push([x, z, yard ? 4 + R() * R() * 9 : 4.2 + R() * 3]); } }
    for (const t of T.values()) { yield; const g = base.clone(), im = new THREE.InstancedMesh(g, mat, t.L.length); let lo = 1e9, hi = -1e9;
      t.L.forEach(([x, z, h], i) => { const y = G(x, z) + 0.4; lo = Math.min(lo, y); hi = Math.max(hi, y + h); m4.compose(p.set(x - t.x, y, z - t.z), q4.setFromAxisAngle(Y, R() * 6.28), s.set(h * 0.95, h, h * 0.95)); im.setMatrixAt(i, m4); im.setColorAt(i, c.setHex(PAL[Math.floor(R() * PAL.length)])); });
      im.position.set(t.x, 0, t.z); g.boundingSphere = new THREE.Sphere(V3(0, (lo + hi) / 2, 0), 880 + (hi - lo) / 2); im.boundingSphere = g.boundingSphere.clone(); im.layers.set(5); im.receiveShadow = true; im.castShadow = Q() > 1; im.userData.tile = t; im.visible = false; im.name = "sfTrees"; grp.add(im); out.push(im); }
    H.treeTiles = out; return out;
  };

  /* ======================= the fronts of the houses near by ======================= */
  // parts: 0 bay wall, 1 trim, 2 gable wall, 3 roof, 4 steps; t: 1 = measured from the eaves
  function frontGeo(dir) {
    const P = [], N = [], T = [], K = [], F = [], tri = (a, b, c, k, fa) => { const u = [b[0] - a[0], b[1] + b[3] * 10 - a[1] - a[3] * 10, b[2] - a[2]], v = [c[0] - a[0], c[1] + c[3] * 10 - a[1] - a[3] * 10, c[2] - a[2]], m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...m) || 1, q = dir > 0 ? [a, b, c] : [a, c, b], f = fa ? (dir > 0 ? fa : [fa[0], fa[2], fa[1]]) : [0, 0, 0];
      q.forEach((p, i) => { P.push(p[0], p[1], p[2] * dir); N.push(m[0] / l, m[1] / l, m[2] / l * dir); T.push(p[3]); K.push(k); F.push(f[i]); }); };
    const quad = (a, b, c, d, k, face) => { tri(a, b, c, k, face ? [0, 1, 1] : 0); tri(a, c, d, k, face ? [0, 1, 0] : 0); };
    const wall = (x0, z0, x1, z1, y0, t0, y1, t1, k, f) => quad([x0, y0, z0, t0], [x1, y0, z1, t0], [x1, y1, z1, t1], [x0, y1, z0, t1], k, f);
    const box = (x0, x1, y0, t0, y1, t1, z0, z1, k) => { wall(x0, z1, x1, z1, y0, t0, y1, t1, k); wall(x1, z1, x1, z0, y0, t0, y1, t1, k); wall(x0, z0, x0, z1, y0, t0, y1, t1, k); quad([x0, y1, z1, t1], [x1, y1, z1, t1], [x1, y1, z0, t1], [x0, y1, z0, t1], k); };
    const a = -3.27, b = 0.76, d = 0.95, e = 0.9; // the bay stands exactly on the painted one
    wall(a, 0, a + e, d, 3.05, 0, -1.7, 1, 0, 1); wall(a + e, d, b - e, d, 3.05, 0, -1.7, 1, 0, 1); wall(b - e, d, b, 0, 3.05, 0, -1.7, 1, 0, 1);
    quad([a, -1.7, 0, 1], [a + e, -1.7, d, 1], [b - e, -1.7, d, 1], [b, -1.7, 0, 1], 1); quad([a, 3.05, 0, 0], [b, 3.05, 0, 0], [b - e, 3.05, d, 0], [a + e, 3.05, d, 0], 1);
    box(-3.78, 3.78, -1.25, 1, -0.75, 1, 0, 0.5, 1); box(-3.78, 3.78, -0.75, 1, -0.45, 1, 0, 0.8, 1); // the cornice
    box(-3.8, 3.8, -0.45, 1, 0, 2, -0.5, 0.1, 5); // the parapet: its height is the house's own (t 2)
    tri([-3.8, -0.5, 0.12, 1], [3.8, -0.5, 0.12, 1], [0, 2.9, 0.12, 1], 2, [0, 1, 0.5]); quad([-4.05, -0.7, 0.5, 1], [0, 3.05, 0.5, 1], [0, 3.05, -9, 1], [-4.05, -0.7, -9, 1], 3); quad([0, 3.05, 0.5, 1], [4.05, -0.7, 0.5, 1], [4.05, -0.7, -9, 1], [0, 3.05, -9, 1], 3); tri([3.8, -0.5, -8.9, 1], [-3.8, -0.5, -8.9, 1], [0, 2.9, -8.9, 1], 2);
    const x = 2.2; quad([x - 0.75, 0.1, 2.3, 0], [x + 0.75, 0.1, 2.3, 0], [x + 0.75, 1.5, 0, 0], [x - 0.75, 1.5, 0, 0], 4); tri([x + 0.75, 0.1, 2.3, 0], [x + 0.75, 0.1, 0, 0], [x + 0.75, 1.5, 0, 0], 4); tri([x - 0.75, 0.1, 0, 0], [x - 0.75, 0.1, 2.3, 0], [x - 0.75, 1.5, 0, 0], 4);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("aT", new THREE.Float32BufferAttribute(T, 1)); g.setAttribute("aK", new THREE.Float32BufferAttribute(K, 1)); g.setAttribute("aF", new THREE.Float32BufferAttribute(F, 1)); return g;
  }
  const NEAR = [[260, 500], [480, 1100], [700, 2200], [900, 3400]];
  H.fronts = function (grp) {
    const [R, N] = NEAR[Q()], M = [];
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, name: "sfFronts" });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.rjNight = RJ.sf.night; sh.uniforms.rjR = { value: R };
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute float aT; attribute float aK; attribute float aF; attribute vec4 iA; attribute vec4 iB; uniform float rjR; varying vec3 vQ; varying float vFu; flat varying float vK; flat varying vec3 vC; flat varying vec3 vTr; flat varying float vS; flat varying float vHh;\n" + HASH + "\n" + H.PAL)
        .replace("#include <begin_vertex>", ["float hs = iB.z " + SEED + "iB.w * 0.007, hi = iB.x, hh = fcH(vec2(hi, 3.0 + hs)), ty = fcH(vec2(hi, 13.0 + hs));",
          "vec3 transformed = position; transformed.y += min(aT, 1.0) * iB.y + (aT > 1.5 ? 0.15 + 1.5 * fract(ty * 7.0) : 0.0); bool gab = ty < 0.38; if (aK > 1.5 && aK < 3.5 && !gab) transformed = vec3(0.0); if (aK > 4.5 && gab) transformed = vec3(0.0); if (aK > 3.5 && aK < 4.5 && fract(ty * 31.0) < 0.35) transformed = vec3(0.0);",
          "float dc = distance(cameraPosition, iA.xyz), sc = 1.0 - smoothstep(rjR * 0.8, rjR, dc); transformed.z *= sc; if (aT > 0.5) transformed.y = mix(min(transformed.y, iB.y - 0.1), transformed.y, sc);",
          "vQ = transformed; vFu = aF; vK = aK; vS = hi * 5.0 + hs * 17.0; vHh = iB.y; vC = mix(rjPal(hh), vec3(1.0), 0.0); vTr = fcH(vec2(hi, 9.0)) < 0.3 ? vC * 0.55 : vec3(0.82, 0.80, 0.75); transformed += iA.xyz;"].join("\n"));
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float rjNight; varying vec3 vQ; varying float vFu; flat varying float vK; flat varying vec3 vC; flat varying vec3 vTr; flat varying float vS; flat varying float vHh; vec3 hEm;\n" + HASH)
        .replace("#include <color_fragment>", ["#include <color_fragment>", "{ vec3 c = vC; hEm = vec3(0.0); float fl = floor(vQ.y / 3.3), fy = fract(vQ.y / 3.3);",
          "if (vK < 0.5) { float wn = step(abs(vFu - 0.5), 0.33) * step(abs(fy - 0.52), 0.28) * step(vQ.y, vHh - 1.9), fr = step(abs(vFu - 0.5), 0.41) * step(abs(fy - 0.52), 0.33) * (1.0 - wn), sash = step(abs(fy - 0.52), 0.015); c = mix(c, vTr, max(fr, step(fy, 0.05)) * 0.85); vec3 gl = fcH(vec2(vS, fl)) < 0.3 ? vec3(0.32, 0.28, 0.22) : vec3(0.05, 0.06, 0.075); c = mix(c, mix(gl, vTr, sash), wn); hEm = vec3(1.0, 0.72, 0.4) * wn * step(0.5, fcH(vec2(vS + 3.0, fl + 2.0))) * rjNight * 0.9; }",
          "else if (vK < 1.5) c = vTr;", "else if (vK < 2.5) { c = mix(vC, vC * 0.8, step(0.86, fract(vQ.y * 2.6))); float wn = step(abs(vQ.x), 0.55) * step(abs(vQ.y - vHh - 0.8), 0.75); c = mix(c, vTr, step(abs(vQ.x), 0.75) * step(abs(vQ.y - vHh - 0.8), 0.95)); c = mix(c, vec3(0.05, 0.06, 0.075), wn); }",
          "else if (vK < 3.5) c = vec3(0.10, 0.095, 0.095) * (0.8 + 0.4 * fract(vS * 0.37)) * (0.85 + 0.15 * step(0.3, fract(vQ.y * 2.2)));", "else if (vK < 4.5) c = vec3(0.36, 0.34, 0.31) * (0.72 + 0.28 * step(0.35, fract(vQ.y * 5.4)));", "else c = mix(vC * 0.92, vTr, step(vHh, vQ.y) * 0.4);", "diffuseColor.rgb = c; }"].join("\n"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += hEm;");
    };
    mat.customProgramCacheKey = () => "sfFronts";
    for (const dir of [1, -1]) { const g = frontGeo(dir), A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute("iA", A); g.setAttribute("iB", B); g.instanceCount = 0;
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.layers.set(5); m.visible = false; m.name = "sfFronts"; grp.add(m); M.push({ m, g, A, B, dir, n: 0 }); }
    H.F = { M, R, N, x: 1e9, z: 1e9 };
  };
  /** How far a tile of houses (kind 0), flats (1) or towers is drawn. */
  H.far = (kind, y) => (kind ? (kind < 2 ? [5200, 7000, 9000, 12000] : [9000, 10000, 12000, 14000]) : [3600, 4600, 7000, 11000])[Q()] + y * (kind ? 1 : 0.3);
  const CELL = 200, cells = new Map();
  /** A terrace of k lots: remembered so that its fronts can be built when you come close. */
  H.terrace = (x, base, z, h, k, dir) => { const c = Math.floor(x / CELL) * 8192 + Math.floor(z / CELL); let L = cells.get(c); if (!L) cells.set(c, (L = [])); L.push(x, base, z, h, k, dir); };
  H.update = function (cam, G) {
    const P = cam.position; if (H.treeTiles) { const R = [1100, 1900, 3000, 4200][Q()], up = P.y < 1400; for (const m of H.treeTiles) { const t = m.userData.tile; m.visible = up && Math.max(Math.abs(P.x - t.x), Math.abs(P.z - t.z)) < R; } }
    if (H.grounds) for (const m of H.grounds) { const t = m.userData.tile; const d = Math.hypot(P.x - t.x, P.z - t.z), far = d > 2600 + P.y; m.visible = d < 11000 + P.y * 1.5; if (t.lf !== far) { t.lf = far; const r = far ? t.far : t.near; m.geometry.setDrawRange(r[0], r[1]); } }
    const F = H.F; if (!F) return; const on = P.y - G(P.x, P.z) < F.R; if (!on) { if (F.on) { F.on = false; F.x = 1e9; for (const q of F.M) q.m.visible = false; } return; }
    if (Math.hypot(P.x - F.x, P.z - F.z) < 45) return; F.on = true; F.x = P.x; F.z = P.z; for (const q of F.M) q.n = 0;
    const ci = Math.floor(P.x / CELL), cj = Math.floor(P.z / CELL), r = Math.ceil(F.R / CELL), O = H.order || (H.order = []); if (!O.length) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) O.push([i, j]); O.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]); }
    for (const [i, j] of O) { const L = cells.get((ci + i) * 8192 + cj + j); if (!L) continue;
      for (let o = 0; o < L.length; o += 6) { const x = L[o], z = L[o + 2]; if (Math.hypot(x - P.x, z - P.z) > F.R + 20) continue; const q = F.M[L[o + 5] > 0 ? 0 : 1], k = L[o + 4];
        for (let l = 0; l < k && q.n < F.N; l++) { const v = q.n++ * 4; q.A.array[v] = x + (l - (k - 1) / 2) * LOT; q.A.array[v + 1] = L[o + 1]; q.A.array[v + 2] = z + L[o + 5] * H.DEPTH / 2; q.A.array[v + 3] = L[o + 5]; q.B.array[v] = l; q.B.array[v + 1] = L[o + 3]; q.B.array[v + 2] = x; q.B.array[v + 3] = z; } } }
    for (const q of F.M) { q.g.instanceCount = q.n; q.m.visible = q.n > 0; q.A.needsUpdate = q.B.needsUpdate = true; }
  };
})(window.RJ);

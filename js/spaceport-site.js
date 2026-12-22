/* Jet City — Cape Halcyon, part 2: materials, the launch complex and the rest of the facility, far model, level of
 * detail, collision, idle life (dishes, trucks, blinking lights) and registration with the atlas.
 * See js/spaceport.js for the layout, textures, geometry kit, rocket and tower. */
(function (RJ) {
  "use strict";
  const SP = RJ.spaceport; if (!SP || !window.THREE) return;
  const Q = SP._, { hash, lerp, clamp, smooth, pause, at, box, beam, lathe, cyl, tube, torus, sphere, quad, decalFlat, rail, lamp, LAMPS } = Q;
  const { WHITE, GRAPH, ORANGE, TEAL, STEEL, DSTEEL, TRED, YEL, CONC, BRICK, RED, WARM, COOL, AMB } = Q.C, { X0, Z0, ROT, E, DECK, BASE, RH, TW, VAB } = SP.K, R = SP.R, DC = SP.DC;
  const TAU = Math.PI * 2, V3 = RJ.V3, cR = Math.cos(ROT), sR = Math.sin(ROT);

  /* ======================= shared light uniforms ======================= */
  const U = (SP.U = { uFlood: { value: 0 }, uFire: { value: new THREE.Vector4(X0, E + 60, Z0, 0) }, uFireC: { value: new THREE.Color(1, 0.62, 0.3) }, uHot: { value: 0 }, uFrost: { value: 1 }, uPad: { value: new THREE.Vector4(X0, Z0, cR, sR) }, uTime: { value: 0 }, uWarn: { value: 0 } });
  // four floodlight banks round the pad (local x, y, z), used analytically by every material
  const FL = [[-330, 95, 235], [330, 95, 235], [-350, 95, -260], [350, 95, -330]];
  SP.GLSL_LIGHT = [
    "uniform float uFlood; uniform vec4 uFire; uniform vec3 uFireC; uniform float uHot; uniform vec4 uPad;",
    "vec3 spL(vec3 w){ vec2 d = w.xz - uPad.xy; return vec3(d.x * uPad.z - d.y * uPad.w, w.y - " + E.toFixed(1) + ", d.x * uPad.w + d.y * uPad.z); }",
    "vec3 spN(vec3 n){ return vec3(n.x * uPad.z - n.z * uPad.w, n.y, n.x * uPad.w + n.z * uPad.z); }",
    "vec3 spLight(vec3 w, vec3 nW){",
    "  vec3 p = spL(w), n = spN(nW), c = vec3(0.0);",
    "  if (uFlood > 0.01) {",
    "    float pr = 1.0 - smoothstep(520.0, 900.0, length(p.xz));",
    ...FL.map((f, i) => `    { vec3 l = vec3(${f.map((v) => v.toFixed(1)).join(",")}) - p; float d2 = dot(l, l); l *= inversesqrt(d2); c += ${i % 2 ? "vec3(1.0,0.93,0.82)" : "vec3(0.86,0.94,1.0)"} * pow(max(dot(n, l) * 0.9 + 0.1, 0.0), 1.4) * pr * 0.56 / (1.0 + d2 * 5.0e-6); }`),
    "    c += vec3(1.0, 0.8, 0.55) * (0.1 + 0.42 * exp(-max(p.y, 0.0) / 60.0) * (0.55 + 0.45 * abs(n.x + n.z * 0.3))) * (0.35 + 0.65 * (1.0 - pr)) * (1.0 - smoothstep(1900.0, 3200.0, length(p.xz + vec2(0.0, 1000.0))));",
    "    c *= uFlood;",
    "  }",
    "  if (uFire.w > 0.0) { vec3 l = uFire.xyz - w; float d2 = dot(l, l); c += uFireC * uFire.w * max(dot(nW, l * inversesqrt(d2)) * 0.8 + 0.2, 0.0) / (d2 + 9000.0); }",
    "  return c;",
    "}"].join("\n");
  function patch(m, key, extra) {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpW; varying vec3 vSpO;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvSpO = transformed; { vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvSpW = (modelMatrix * q).xyz; }");
      let f = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpW; varying vec3 vSpO; uniform float uFrost;\n" + SP.GLSL_LIGHT + "\nfloat spH(vec2 p){ return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }\nfloat spV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(spH(i), spH(i + vec2(1, 0)), f.x), mix(spH(i + vec2(0, 1)), spH(i + vec2(1, 1)), f.x), f.y); }")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * spLight(vSpW, inverseTransformDirection(normal, viewMatrix));\n" + ((extra && extra.glow) || ""));
      if (extra && extra.color) f = f.replace("#include <color_fragment>", "#include <color_fragment>\n" + extra.color);
      if (extra && extra.rough) f = f.replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n" + extra.rough);
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => "spaceport-" + key;
    return m;
  }
  let MT = null;
  SP.mats = () => MT;
  function materials(T) {
    if (MT) return MT;
    const S = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true }, o)), n = (v) => new THREE.Vector2(v, v);
    // frost on the cryogenic tanks, thin toward the raceways, with bare patches; soot and heat tint at the tail
    const hull = "float ang = atan(vSpO.x, vSpO.z) * 14.0; float fy = vSpO.y; float fn = spV(vec2(ang, fy * 0.16)) * 0.55 + spV(vec2(ang * 3.1, fy * 0.6)) * 0.3 + spV(vec2(ang * 9.0, fy * 2.1)) * 0.15;\nfloat ft = smoothstep(29.0, 34.0, fy) * (1.0 - smoothstep(108.0, 126.0, fy)) + smoothstep(302.0, 308.0, fy) * (1.0 - smoothstep(338.0, 343.0, fy)) + 0.55 * smoothstep(154.0, 160.0, fy) * (1.0 - smoothstep(225.0, 250.0, fy));\nfloat frost = uFrost * ft * smoothstep(0.34, 0.66, fn);\nfrost *= smoothstep(0.3, 0.55, diffuseColor.g);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.965, 1.0) * (0.9 + 0.1 * spV(vec2(ang * 20.0, fy * 5.0))), frost * 0.8);\nfloat soot = (1.0 - smoothstep(12.0, 46.0 + 30.0 * spV(vec2(ang * 1.7, 3.0)), fy)) * (0.35 + 0.5 * spV(vec2(ang * 4.0, fy * 0.05)));\ndiffuseColor.rgb *= 1.0 - 0.55 * soot;";
    const col = (v) => new THREE.Color(v, v, v * 0.99);
    MT = {
      hull: patch(S({ color: col(0.66), map: T.hull, normalMap: T.hullN, normalScale: n(0.55), roughnessMap: T.hullR, metalnessMap: T.hullR, roughness: 1, metalness: 1, envMapIntensity: 0.9 }), "hull", { color: hull, rough: "roughnessFactor = mix(roughnessFactor, 0.92, frost * 0.8);" }),
      metal: patch(S({ map: T.metal, normalMap: T.metalN, normalScale: n(0.6), roughnessMap: T.metalR, metalnessMap: T.metalR, roughness: 1, metalness: 0.82, envMapIntensity: 1.1 }), "metal"),
      steel: patch(S({ color: col(0.78), map: T.steel, normalMap: T.steelN, normalScale: n(0.5), roughness: 0.62, metalness: 0.25 }), "steel"),
      conc: patch(S({ color: col(0.72), map: T.conc, normalMap: T.concN, normalScale: n(0.6), roughness: 0.93, metalness: 0 }), "conc", {
        color: "vec3 pc = spL(vSpW); float sc = (1.0 - smoothstep(40.0, 230.0, length(vec2(pc.x * 1.2, pc.z - 60.0)))) * (0.6 + 0.4 * spV(pc.xz * 0.05)); diffuseColor.rgb *= 1.0 - 0.5 * sc; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.72, 0.66, 0.6), smoothstep(0.55, 0.9, spV(pc.xz * 0.013 + pc.y * 0.02)) * 0.6);",
        glow: "if (uHot > 0.003) { vec3 q = spL(vSpW); float h = uHot * (1.0 - smoothstep(20.0, 76.0, abs(q.x))) * smoothstep(-90.0, -40.0, q.z) * (1.0 - smoothstep(60.0, 330.0, q.z)) * (0.35 + 0.9 * spV(q.xz * 0.11 + q.y * 0.09)); totalEmissiveRadiance += vec3(2.6, 0.55 * h, 0.1 * h * h) * h * h; }" }),
      ground: null,
      clad: patch(S({ color: col(0.64), map: T.clad, normalMap: T.cladN, normalScale: n(0.7), roughness: 0.6, metalness: 0.2 }), "clad"),
      win: patch(S({ map: T.win, emissiveMap: T.winE, emissive: 0xffffff, emissiveIntensity: 0, roughnessMap: T.winR, roughness: 1, metalness: 0.15, envMapIntensity: 1.3 }), "win"),
      glass: patch(S({ color: new THREE.Color(4.2, 4.0, 3.8), roughness: 0.07, metalness: 0.92, envMapIntensity: 1.2 }), "glass"),
      road: patch(S({ map: T.road, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -14 }), "road"),
      decal: patch(S({ map: T.decal, transparent: true, alphaTest: 0.08, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }), "decal"),
      frond: patch(S({ map: T.frond, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8 }), "frond")
    };
    MT.ground = patch(S({ color: col(0.66), map: T.conc, normalMap: T.concN, normalScale: n(0.5), roughness: 0.94, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -7 }), "ground", { color: "diffuseColor.rgb *= 0.82 + 0.36 * spV(vSpW.xz * 0.006);" });
    return MT;
  }

  /* ======================= the facility ======================= */
  const GRAV = [0.74, 0.68, 0.58], TILE = [0.86, 0.87, 0.88];
  function slab(x, z, sx, sz, y, col, k = "ground") { quad(k, [x - sx / 2, y, z + sz / 2], [x + sx / 2, y, z + sz / 2], [x + sx / 2, y, z - sz / 2], [x - sx / 2, y, z - sz / 2], col); }
  const ROADS = [ // centre lines; the moving trucks follow these too
    [[620, -1395], [300, -1395], [300, -470], [300, -372]], [[300, -900], [980, -900], [1180, -300], [1260, -170]], [[620, -1395], [980, -1395], [980, -900]], [[-300, -1395], [-300, -470], [-300, -372]],
    [[-300, -1395], [-840, -1395], [-840, -760], [-300, -760]], [[-840, -1080], [-1560, -1080]], [[1840, 60], [2010, 118], [2380, 330], [2520, 392]], [[-300, -470], [300, -470]], [[-300, -760], [300, -760]], [[1260, -170], [1500, -330], [1840, 60]]];
  SP.ROADS = ROADS;
  function road(pts) {
    for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, w = 8, e = i ? 0 : 0, n = Math.max(1, Math.ceil(L / 60)); const bridge = (z, x) => (x > 2000 && x < 2400 ? 7 : 0);
      for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, P = (t, s) => { const x = lerp(ax - ux * e, bx, t), z = lerp(az, bz, t); return [x - uz * w * s, 0.7 + bridge(z, x) * 0, z + ux * w * s]; }; quad("road", P(a, 1), P(b, 1), P(b, -1), P(a, -1), WHITE, [[1, a * L / 28], [1, b * L / 28], [0, b * L / 28], [0, a * L / 28]]); }
      if (i) cylFlat("road", ax, az, 8, 0.66); }
  }
  function cylFlat(k, x, z, r, y, col = WHITE, seg = 24) { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU; quad(k, [x, y, z], [x + Math.sin(a) * r, y, z + Math.cos(a) * r], [x + Math.sin(b) * r, y, z + Math.cos(b) * r], [x, y, z], col, k === "road" ? [[0.3, 0], [0.32, 0], [0.32, 0.01], [0.3, 0]] : null); } }
  function lattice(x, z, y0, y1, w0, w1, n, t, cols) { // slender square mast
    const w = (y) => lerp(w0, w1, (y - y0) / (y1 - y0)), cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    for (let i = 0; i < n; i++) { const a = lerp(y0, y1, i / n), b = lerp(y0, y1, (i + 1) / n), p = w(a), q = w(b), c = cols[Math.floor(i / 3) % cols.length]; for (let k = 0; k < 4; k++) { const A = cs[k], C = cs[(k + 1) % 4]; beam("steel", [x + A[0] * p, a, z + A[1] * p], [x + A[0] * q, b, z + A[1] * q], t, c); beam("steel", [x + A[0] * p, a, z + A[1] * p], [x + C[0] * q, b, z + C[1] * q], t * 0.55, c); beam("steel", [x + A[0] * q, b, z + A[1] * q], [x + C[0] * q, b, z + C[1] * q], t * 0.5, c); } }
  }
  const MASTS = [[-205, -190], [-205, 150], [215, 150]], MAST_H = 668; SP.MASTS = MASTS; SP.MAST_H = MAST_H;

  function launchPad(hi) {
    const D = DECK, t = 62, bx = 330, tx = 215, bz0 = -330, tz0 = -215, bz1 = 320, tz1 = 205;
    if (!hi) {
      // raised hardstand with battered sides, the flame trench cut through its seaward half
      const top = (x0, x1, z0, z1) => quad("conc", [x0, D, z1], [x1, D, z1], [x1, D, z0], [x0, D, z0], CONC);
      top(-tx, -t, tz0, tz1); top(t, tx, tz0, tz1); top(-t, t, tz0, -66);
      const G0 = [0.72, 0.7, 0.65];
      for (const s of [-1, 1]) { const a = [s * bx, 0, bz1], b = [s * bx, 0, bz0], c = [s * tx, D, tz0], d = [s * tx, D, tz1]; s > 0 ? quad("conc", a, b, c, d, G0) : quad("conc", b, a, d, c, G0);
        const p = [s * t, 0, bz1], q = [s * t, D, tz1]; s > 0 ? quad("conc", p, a, d, q, G0) : quad("conc", a, p, q, d, G0); }
      for (const [x0, x1, X0_, X1_] of [[-bx, -68, -tx, -68], [68, bx, 68, tx]]) quad("conc", [x1, 0, bz0], [x0, 0, bz0], [X0_, D, tz0], [X1_, D, tz0], G0);
      // crawler ramp behind
      quad("conc", [-68, 0, -560], [68, 0, -560], [68, D, tz0], [-68, D, tz0].map((v) => v), GRAV); for (const s of [-1, 1]) { const a = [s * 68, 0, -560], b = [s * 68, 0, tz0], c = [s * 68, D, tz0]; s > 0 ? quad("conc", b, a, a, c, G0) : quad("conc", a, b, c, a, G0); }
      quad("conc", [-68, D, tz0], [68, D, tz0], [68, 0, -560], [-68, 0, -560], GRAV);
      // trench: fire-brick walls, floor, and the curved steel-faced deflector that turns the flame out to sea
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const z0 = lerp(-66, bz1, i / 12), z1 = lerp(-66, bz1, (i + 1) / 12), y = (z) => z <= tz1 ? D : D * (1 - (z - tz1) / (bz1 - tz1)), c = BRICK.map((v) => v * (0.8 + hash(i, s) * 0.35)); s > 0 ? quad("conc", [t, 0, z0], [t, 0, z1], [t, y(z1), z1], [t, y(z0), z0], c) : quad("conc", [-t, 0, z1], [-t, 0, z0], [-t, y(z0), z0], [-t, y(z1), z1], c); }
      quad("conc", [-t, 0.9, bz1 + 60], [t, 0.9, bz1 + 60], [t, 1.4, 30], [-t, 1.4, 30], [0.5, 0.47, 0.43]);
      const P = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI / 2; P.push([lerp(-66, 74, 1 - Math.cos(a) * 0.999) , D - 2 - Math.sin(a) * (D - 3.4)]); } P.reverse();
      for (let i = 0; i < 12; i++) { const A = P[i + 1], C = P[i]; quad("metal", [-t, C[1], C[0]], [t, C[1], C[0]], [t, A[1], A[0]], [-t, A[1], A[0]], [0.34, 0.3, 0.27]); }
      for (let x = -t + 8; x < t; x += 9.4) for (let i = 1; i < 11; i++) { const A = P[i + 1], C = P[i]; beam("metal", [x, C[1] + 0.4, C[0]], [x, A[1] + 0.4, A[0]], 0.9, [0.26, 0.24, 0.23]); }
      // launch mount: two side piers, a front bridge, the open back lets the carrier slide the rocket in
      for (const s of [-1, 1]) { box("conc", s * 83, D, 4, 34, BASE - 5, 142, [0.8, 0.78, 0.74], { t: 0.94, tz: 0.98, ao: 0.35 }); box("steel", s * 82, BASE - 5, 4, 36, BASE - 2, 144, [0.5, 0.51, 0.53]); for (let i = 0; i < 7; i++) box("steel", s * 100, D, -58 + i * 21, 3, BASE - 5, 4, DSTEEL, { t: 0.7 });
        beam("steel", [s * 66, BASE - 6, 74], [s * 66, D - 16, 74], 6, DSTEEL); }
      box("steel", 0, BASE - 13, 79, 140, BASE - 3, 15, [0.46, 0.47, 0.5]); for (let i = -5; i <= 5; i++) box("steel", i * 12.4, BASE - 13.5, 86.8, 2, BASE - 3, 1, YEL);
      for (let i = 0; i < 4; i++) for (const o of [-1, 1]) { const a = i / 4 * TAU, sx = Math.sin(a), cz = Math.cos(a), px = sx * (R.BD + 14.2) + cz * o * 8, pz = cz * (R.BD + 14.2) - sx * o * 8; // hold-down posts
        const fx = i === 2 ? o * 68 : i === 0 ? px : Math.sign(px) * 70, fz = i === 2 ? -52 : i === 0 ? 76 : pz; holdDown([fx, BASE - 3, fz], [px, BASE + 9.5, pz]); }
      for (const s of [-1, 1]) { for (let i = 0; i < 9; i++) { const z = -62 + i * 16.2; box("steel", s * 65.2, BASE - 18, z, 1.6, BASE - 2, 3.4, YEL); beam("steel", [s * 64.8, BASE - 18, z], [s * 64.8, BASE - 5, z + 16.2 * (i < 8 ? 1 : 0)], 1.1, DSTEEL); } box("steel", s * 65, BASE - 19, 4, 2.2, BASE - 17, 136, DSTEEL); for (let i = 0; i < 5; i++) { box("metal", s * 84, BASE - 2, -50 + i * 27, 15, BASE + 2.5 + (i & 1) * 2, 9, [0.5, 0.51, 0.53]); tube("metal", [[s * 74, BASE - 0.6, -50 + i * 27], [s * 66, BASE - 0.6, -50 + i * 27], [s * 62, BASE + 3, -50 + i * 27]], 0.8, 8, TILE); } slats(s * 84, BASE - 1.7, 4, 30, 136); }
      // deluge ring: rainbird nozzles round the mount, fat headers from the water tower
      for (const s of [-1, 1]) { tube("metal", [[s * 106, D + 3, -70], [s * 106, D + 3, 76], [s * 72, D + 3, 98], [s * 40, BASE - 8, 98]], 2.3, 10, TILE); for (let i = 0; i < 6; i++) { const z = -60 + i * 25; tube("metal", [[s * 106, D + 3, z], [s * 106, D + 16, z], [s * 101, D + 19, z]], 1.3, 8, [0.8, 0.45, 0.2]); } }
      tube("metal", [[-106, D + 3, -70], [-140, D + 3, -120], [-205, D + 3, -120], [-300, 5, -120], [-395, 5, -170]], 2.8, 10, TILE);
      // propellant lines on racks from both farms up to the tower
      for (let i = 0; i < 4; i++) { const o = i * 4.2; tube("metal", [[620, 6, -560 + o], [340 + o, 6, -560 + o], [340 + o, 6, -130], [212, D + 4, -130 + o * 0.4], [TW.x + 20, D + 4, TW.z - 34 + o]], [1.7, 1.4, 1.1, 0.8][i], 8, [WHITE, TILE, [0.4, 0.55, 0.75], [0.8, 0.6, 0.2]][i]); }
      for (let i = 0; i < 9; i++) box("steel", 347, 0, -150 - i * 48, 22, 4.4, 1, DSTEEL);
      // pad perimeter: buildings, shelters, blast walls
      for (const [x, z, sx, sz, h, k] of [[-165, -150, 34, 50, 14, "clad"], [170, -178, 40, 28, 12, "clad"], [-170, 60, 26, 60, 10, "conc"], [180, 40, 22, 70, 9, "conc"]]) { box(k, x, D, z, sx, D + h, sz, [0.84, 0.85, 0.86], { ao: 0.3 }); box("steel", x, D + h, z, sx + 1, D + h + 0.8, sz + 1, DSTEEL); }
      for (const [x, z] of MASTS) { box("conc", x, D - 6, z, 26, D + 4, 26, CONC, { t: 0.8, ao: 0.3 }); lattice(x, z, D + 4, MAST_H - 60, 6.4, 1.6, 48, 0.85, [WHITE, WHITE, WHITE, TRED]); cyl("hull", x, MAST_H - 60, z, 1.7, MAST_H - 8, 10, WHITE, { r1: 0.9 }); beam("metal", [x, MAST_H - 8, z], [x, MAST_H, z], 0.5, STEEL); for (const y of [180, 330, 480]) lamp(x, y, z, RED, 7, 1); lamp(x, MAST_H, z, WHITE, 16, 2); }
      const cat = (a, b) => { let p = null; for (let i = 0; i <= 16; i++) { const u = i / 16, q = [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - Math.sin(u * Math.PI) * 26, lerp(a[2], b[2], u)]; if (p) beam("steel", p, q, 0.36, [0.1, 0.1, 0.1]); p = q; } }, tip = (i) => [MASTS[i][0], MAST_H - 9, MASTS[i][1]], tt = [TW.x + 8, TW.top + 70, TW.z + 12]; cat(tip(0), tip(1)); cat(tip(1), tip(2)); cat(tip(2), tt); cat(tip(0), tt);
      for (const f of FL) floodTower(f[0], f[2], 95);
      for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { const z = -180 + i * 90; lamp(s * 208, D + 7, z, AMB, 9, 3); beam("steel", [s * 208, D, z], [s * 208, D + 7, z], 0.5, YEL); }
    } else {
      rail("steel", [[-tx, D, tz1], [-tx, D, tz0], [-70, D, tz0]], 1.3, YEL, 4); rail("steel", [[tx, D, tz1], [tx, D, tz0], [70, D, tz0]], 1.3, YEL, 4); for (const s of [-1, 1]) { rail("steel", [[s * tx, D, tz1], [s * t, D, tz1], [s * t, D, 84]], 1.3, YEL, 4); rail("steel", [[s * 100, BASE - 2, -66], [s * 100, BASE - 2, 74]], 1.2, YEL, 3); }
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { box("steel", s * 99.9, D + 1 + hash(i, s) * 2, -60 + i * 11, 1.2, D + 4 + hash(i, 2) * 3, 5, i % 3 ? STEEL : [0.3, 0.45, 0.6]); decalFlat([s * 101.2, D + 9, -40 + i * 22 * (i < 5 ? 1 : 0)], [0, 0, -s * 5], [0, 1.2, 0], DC.haz); }
      for (let i = 0; i < 26; i++) { const x = (i & 1 ? 1 : -1) * (118 + hash(i, 1) * 78), z = -190 + hash(i, 2) * 370; if (Math.abs(x - TW.x) < 40 && Math.abs(z - TW.z) < 44) continue; const y = i % 3; if (y === 0) box("hull", x, D, z, 2.6, D + 2.8, 6.4, [0.8, 0.4, 0.15]); else if (y === 1) { cyl("metal", x, D, z, 1.2, D + 4, 10, WHITE); cyl("metal", x + 3, D, z, 1.2, D + 4, 10, WHITE); } else { box("clad", x, D, z, 6, D + 3, 3, TILE); box("steel", x, D, z + 1.6, 1, D + 2.1, 0.15, TEAL); } }
      for (let k = 0; k < 3; k++) at(k * 28 - 150, DECK, 120 + k * 9, k * 1.3, () => truck(k + 1)); decalFlat([-140, D + 0.25, -60], [22, 0, 0], [0, 0, -11], DC.num);
      for (const s of [-1, 1]) for (let i = 0; i < 14; i++) beam("steel", [s * 330, 0, -560 + i * 0], [s * 330, 0.1, -560], 0.1, STEEL);
    }
  }
  function slats(x, y, z, sx, sz) { for (let i = 0; i < sz / 6; i++) box("steel", x, y - 0.2, z - sz / 2 + i * 6 + 3, sx, y + 0.15, 0.7, [0.36, 0.37, 0.39]); }
  /** Hold-down arm: a trussed pedestal, a heavy jaw on the hull and its hydraulic ram. */
  function holdDown(p, q) {
    const dx = q[0] - p[0], dz = q[2] - p[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L, ux = dx / L, uz = dz / L;
    for (const s of [-1, 1]) { const o = 2.3 * s, A = [p[0] + nx * o, p[1], p[2] + nz * o], T = [q[0] + nx * o - ux * 1, q[1], q[2] + nz * o - uz * 1], K = [p[0] + nx * o, p[1] + 10, p[2] + nz * o]; beam("steel", A, T, 1.2, DSTEEL, 2.2); beam("steel", A, K, 1.4, [0.5, 0.51, 0.53]); beam("steel", K, T, 1.1, [0.5, 0.51, 0.53], 1.8); for (let i = 1; i < 4; i++) { const t = i / 4; beam("steel", [lerp(A[0], T[0], t), lerp(A[1], T[1], t), lerp(A[2], T[2], t)], [lerp(K[0], T[0], t - 0.12), lerp(K[1], T[1], t - 0.12), lerp(K[2], T[2], t - 0.12)], 0.6, STEEL); } }
    beam("metal", [p[0], p[1] + 3, p[2]], [lerp(p[0], q[0], 0.8), lerp(p[1], q[1], 0.75), lerp(p[2], q[2], 0.8)], 1.5, [0.85, 0.86, 0.88]); beam("steel", [q[0] - nx * 3.4, q[1], q[2] - nz * 3.4], [q[0] + nx * 3.4, q[1], q[2] + nz * 3.4], 3.2, YEL, 4.6); at(p[0], p[1] - 1, p[2], Math.atan2(ux, uz), () => box("steel", 0, 0, 0, 8, 2, 8, DSTEEL));
  }
  function floodTower(x, z, h) {
    lattice(x, z, 0, h, 4.4, 2, 12, 0.75, [STEEL]); const a = Math.atan2(-x, -z); at(x, h, z, a, () => { box("steel", 0, 0, 0, 16, 12, 1.2, DSTEEL); for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { cyl2(-6.6 + i * 2.64, 1.6 + j * 2.9, 0.8, 1.05); } for (let j = 0; j < 4; j++) for (const i of [-5, 0, 5]) lamp(i, 1.6 + j * 2.9, 2, COOL, 16, 0); lamp(0, 14, 0, RED, 6, 1); });
  }
  const cyl2 = (x, y, z, r) => { for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = (i + 1) / 8 * TAU; quad("glass", [x, y, z + 0.5], [x + Math.cos(a) * r, y + Math.sin(a) * r, z], [x + Math.cos(b) * r, y + Math.sin(b) * r, z], [x, y, z + 0.5], [0.9, 0.93, 0.96]); } };
  function truck(kind) { // about life-size service vehicles
    const c = [[0.93, 0.93, 0.92], [0.85, 0.32, 0.1], [0.12, 0.33, 0.42], YEL][kind % 4]; for (const s of [-1, 1]) for (const z of [-3.6, -2.2, 3.1]) at(s * 1.15, 0.55, z, 0, () => cyl("steel", 0, -0.2, 0, 0.55, 0.2, 10, [0.06, 0.06, 0.065]), 0, Math.PI / 2);
    box("steel", 0, 0.7, 0, 2.3, 1.05, 9.4, [0.12, 0.12, 0.13]); box("hull", 0, 1.05, 3.6, 2.4, 3.1, 2.2, c, { tz: 0.82 }); box("glass", 0, 2.0, 4.55, 2.2, 2.85, 0.3, [0.05, 0.07, 0.09]);
    if (kind % 3 === 0) at(0, 2.25, -1.3, 0, () => cyl("hull", 0, -3.2, 0, 1.2, 3.2, 14, WHITE), Math.PI / 2); else box("clad", 0, 1.1, -1.4, 2.45, 3.7, 6.2, WHITE); box("steel", 0, 3.1, 3.4, 1.4, 3.35, 0.4, AMB);
  }
  function assembly(hi) {
    const { x, z, w, d, h } = VAB, F = z + d / 2, dw = 150, dh = 622;
    if (!hi) {
      slab(x, z, w + 260, d + 260, 0.55, CONC);
      const c = [0.9, 0.91, 0.92], g = [0.42, 0.46, 0.5];
      // front wall split round the door, sides, back, roof; corner towers and buttress ribs break up the mass
      for (const s of [-1, 1]) box("clad", x + s * (dw / 2 + (w - dw) / 4), 0, F - 20, (w - dw) / 2, h, 40, c, { no: "b" }); box("clad", x, dh, F - 20, dw, h, 40, c, { no: "b" });
      for (const s of [-1, 1]) box("clad", x + s * (w / 2 - 10), 0, z - 20, 20, h, d - 40, c, { no: s > 0 ? "l" : "r" }); box("clad", x, 0, z - d / 2 + 10, w, h, 20, c); box("clad", x, h - 6, z, w, h, d, [0.6, 0.61, 0.62]);
      for (const s of [-1, 1]) { box("clad", x + s * (w / 2 + 45), 0, z - 30, 90, h * 0.52, d * 0.8, [0.8, 0.82, 0.84]); box("win", x + s * (w / 2 + 45), h * 0.52, z - 30, 84, h * 0.52 + 16, d * 0.74, WHITE); box("steel", x + s * (w / 2 + 45), h * 0.52 + 16, z - 30, 92, h * 0.52 + 19, d * 0.8, DSTEEL);
        for (const q of [-1, 1]) box("clad", x + s * (w / 2 - 14), 0, z + q * (d / 2 - 14), 44, h + 18, 44, g); box("clad", x + s * (dw / 2 + 11), 0, F + 3, 22, dh + 24, 14, ORANGE); }
      box("clad", x, dh, F + 3, dw + 44, dh + 24, 14, ORANGE); box("clad", x, h, z - 40, w * 0.5, h + 26, d * 0.42, g); box("clad", x, h + 26, z - 40, w * 0.36, h + 36, d * 0.3, TILE);
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) box("clad", x + s * (w / 2 + 2), h * 0.55, z - d / 2 + 60 + i * 40, 6, h, 7, g); for (const y of [0.25, 0.5, 0.75]) { box("steel", x, h * y, z, w + 2.6, h * y + 5, d + 2.6, [0.22, 0.26, 0.3], { no: "tu" }); }
      for (const s of [-1, 1]) for (let i = 0; i < 2; i++) box("clad", x + s * (150 + i * 78), 20, F + 0.8, 5, h - 40, 3, [0.7, 0.72, 0.74]);
      // bay interior: dark walls, work-platform stacks, strip lights
      quad("clad", [x - dw / 2 - 20, 0, F - 300], [x + dw / 2 + 20, 0, F - 300], [x + dw / 2 + 20, h - 8, F - 300], [x - dw / 2 - 20, h - 8, F - 300], [0.3, 0.32, 0.35]); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { box("steel", x + s * (dw / 2 - 2), 50 + i * 62, F - 150, 26, 54 + i * 62, 180, YEL); lamp(x + s * (dw / 2 - 16), 50 + i * 62, F - 80, COOL, 11, 0); lamp(x + s * (dw / 2 - 16), 50 + i * 62, F - 200, COOL, 11, 0); }
      decalFlat([x - 205, h * 0.66, F + 3.2], [58, 0, 0], [0, 58, 0], DC.emblem); decalFlat([x + 207, h * 0.66, F + 3.2], [66, 0, 0], [0, 17, 0], DC.cape); decalFlat([x + w / 2 + 4.5, h * 0.8, z], [0, 0, -170], [0, 42, 0], DC.cape);
      decalFlat([x + 207, h * 0.42, F + 3.2], [40, 0, 0], [0, 44, 0], DC.bignum);
      for (const s of [-1, 1]) for (const q of [-1, 1]) { lamp(x + s * (w / 2 - 14), h + 20, z + q * (d / 2 - 14), RED, 13, 1); lamp(x + s * w / 2, h * 0.5, z + q * d / 2, RED, 9, 1); } for (let i = 0; i < 12; i++) lamp(x - 250 + i * 45, 9, F + 6, WARM, 9, 0);
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { box("clad", x - 220 + i * 88, h, z - 160 + j * 150 + (j === 1 ? 60 : 0), 16, h + 9, 16, STEEL); }
      // crawlerway: two river-rock lanes with a concrete strip between
      for (const s of [-1, 1]) slab(s * 36, (F - 560) / 2 - 0, 40, F - -560 < 0 ? -(F + 560) : 0, 0.8, GRAV); slab(0, (F - 560) / 2, 30, -(F + 560), 0.7, [0.66, 0.68, 0.6]); for (const s of [-1, 1]) slab(s * 60, (F - 560) / 2, 6, -(F + 560), 0.75, CONC);
    } else {
      for (const s of [-1, 1]) { for (let i = 0; i < 30; i++) { const y = i * 21; for (const q of [0, 1]) beam("steel", [x + s * (w / 2 - 40) + q * 8 - 4, y, F + 0.6], [x + s * (w / 2 - 40) + (1 - q) * 8 - 4, y + 21, F + 0.6], 0.5, STEEL); box("steel", x + s * (w / 2 - 40), y + 20.5, F + 1.6, 11, y + 21, 3, STEEL); } }
      for (let i = 0; i < 18; i++) { box("steel", x - 255 + i * 30, 0, F + 9, 5, 4.4, 0.4, i % 4 ? TEAL : ORANGE); box("steel", x - 255 + i * 30, 4.4, F + 9.6, 6.4, 4.8, 1.6, DSTEEL); }
      for (let k = 0; k < 9; k++) at(x - 320 + k * 7 + (k > 4 ? 560 : 0), 0.6, F + 70 + (k % 2) * 14, hash(k, 4) * 0.2, () => truck(k)); rail("steel", [[x - w / 2, h, F], [x + w / 2, h, F]], 1.6, YEL, 8);
    }
  }
  function controlCentre(hi) { // launch control: stepped glass decks leaning out toward the pad
    at(760, 0, -1560, 0.0, () => {
      if (!hi) {
        slab(0, 0, 330, 250, 0.6, CONC); box("clad", 0, 0, -10, 210, 14, 110, [0.82, 0.83, 0.85], { ao: 0.3 }); box("win", 0, 14, -14, 196, 34, 96, WHITE); box("conc", 0, 34, -14, 204, 37, 104, WHITE);
        // firing room: a raking wall of glass under a deep visor
        for (let i = 0; i < 12; i++) { const x0 = -84 + i * 14, x1 = x0 + 13.2; quad("glass", [x0, 37, 32], [x1, 37, 32], [x1, 57, 44], [x0, 57, 44], [0.05, 0.1, 0.13]); beam("steel", [x1 + 0.4, 37, 32.4], [x1 + 0.4, 57, 44.4], 0.9, TILE); lamp(x0 + 6, 46, 37, COOL, 6, 0); }
        box("clad", 0, 37, -10, 172, 57, 82, TILE, { no: "f" }); box("conc", 0, 57, -4, 184, 61, 108, WHITE); box("steel", 0, 58, 51, 184, 60, 2, ORANGE); box("win", -30, 61, -24, 60, 77, 40, WHITE); box("conc", -30, 77, -24, 64, 79, 44, WHITE);
        lattice(62, -30, 61, 150, 5, 1.2, 14, 0.8, [TRED, WHITE]); lamp(62, 151, -30, RED, 9, 1); for (const [x, y, z, r] of [[20, 61, -20, 9], [38, 61, 12, 6], [-70, 61, 0, 7]]) { cyl("clad", x, y, z, r * 0.7, y + 5, 14, TILE); sphere("clad", x, y + 5 + r * 0.7, z, r, 18, WHITE); }
        decalFlat([0, 25, 34.7], [48, 0, 0], [0, 7, 0], DC.cape); decalFlat([78, 9, 45.4], [7, 0, 0], [0, 5, 0], DC.arrow); for (let i = 0; i < 9; i++) lamp(-100 + i * 25, 5, 47, WARM, 7, 0);
        box("win", 190, 0, 10, 60, 24, 130, WHITE); box("conc", 190, 24, 10, 63, 26, 133, WHITE); box("win", -190, 0, 20, 54, 32, 90, WHITE); box("conc", -190, 32, 20, 57, 34, 93, WHITE); slab(0, 170, 300, 110, 0.6, [0.3, 0.31, 0.32]);
      } else { for (let i = 0; i < 58; i++) { const r = i % 3; box("hull", -140 + (i % 20) * 14.5, 0.75, 135 + r * 30, 1.9, 2.1, 4.4, [[0.8, 0.8, 0.8], [0.1, 0.12, 0.15], [0.55, 0.1, 0.08], [0.12, 0.25, 0.45], [0.9, 0.9, 0.88]][i % 5], { t: 0.86 }); } rail("steel", [[-92, 61, 50], [92, 61, 50], [92, 61, -57]], 1.3, STEEL, 4); }
    });
  }
  function yards(hi) {
    if (!hi) {
      // liquid oxygen and methane farms: insulated spheres on legs, horizontal tanks, bund walls
      for (const s of [-1, 1]) at(s * 690, 0, -560, 0, () => {
        slab(0, 0, 330, 250, 0.55, CONC); for (const [x, z, sx, sz] of [[0, 125, 330, 3], [0, -125, 330, 3], [165, 0, 3, 250], [-165, 0, 3, 250]]) box("conc", x, 0, z, sx, 5, sz, CONC);
        for (let i = 0; i < 4; i++) { const x = -110 + (i % 2) * 88, z = -54 + (i >> 1) * 92, r = 33; sphere("hull", x, r + 9, z, r, 40, s < 0 ? WHITE : [0.95, 0.94, 0.9], { u: 8 }); for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; beam("steel", [x + Math.sin(a) * r * 0.98, 0, z + Math.cos(a) * r * 0.98], [x + Math.sin(a) * r * 0.98, r + 9, z + Math.cos(a) * r * 0.98], 1.6, TILE); beam("steel", [x + Math.sin(a) * r, 2, z + Math.cos(a) * r], [x + Math.sin(a + TAU / 12) * r, r, z + Math.cos(a + TAU / 12) * r], 0.45, STEEL); }
          torus("steel", x, r + 9, z, r + 0.5, 0.8, 40, 5, s < 0 ? TEAL : ORANGE); cyl("steel", x, 2 * r + 8, z, 5, 2 * r + 10.5, 16, STEEL); lamp(x, 2 * r + 14, z, RED, 6, 1); decalFlat([x, r + 9, z + r + 0.4], [14, 0, 0], [0, 5, 0], s < 0 ? DC.num : DC.bars); }
        for (let i = 0; i < 6; i++) at(92, 9, -100 + i * 32, 0, () => { lathe("hull", 0, 0, [[0, -48], [6, -46.5], [9.6, -42], [9.6, 42], [6, 46.5], [0, 48]], 22, WHITE); for (const y of [-30, 0, 30]) torus("steel", 0, y, 0, 9.7, 0.4, 22, 5, STEEL); }, 0, Math.PI / 2);
        for (let i = 0; i < 6; i++) for (const x of [60, 92, 124]) box("conc", x, 0, -100 + i * 32, 3, 3, 14, CONC); tube("metal", [[-150, 6, 0], [150, 6, 0]], 1.6, 8, TILE); tube("metal", [[-150, 9.4, 3], [150, 9.4, 3]], 1.1, 8, [0.3, 0.5, 0.75]); for (let i = 0; i < 9; i++) lamp(-160 + i * 40, 9, 124, WARM, 6, 0);
      });
      // vaporiser and flare stack, deluge tower with its great bulb
      lattice(900, -700, 0, 120, 6, 1.6, 18, 0.8, [STEEL]); lamp(900, 122, -700, RED, 7, 1);
      at(-430, 0, -190, 0, () => { slab(0, 0, 90, 90, 0.6, CONC); for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * TAU, s = Math.sin(a), c = Math.cos(a); for (let q = 0; q < 4; q++) { const y0 = q * 32, y1 = y0 + 32, r0 = lerp(36, 25, q / 4), r1 = lerp(36, 25, (q + 1) / 4), b = a + TAU / 8; beam("steel", [s * r0, y0, c * r0], [s * r1, y1, c * r1], 2.4, TILE); beam("steel", [s * r1, y1, c * r1], [Math.sin(b) * r1, y1, Math.cos(b) * r1], 1.2, TILE); beam("steel", [s * r0, y0, c * r0], [Math.sin(b) * r1, y1, Math.cos(b) * r1], 0.5, STEEL); } }
        sphere("hull", 0, 146, 0, 34, 40, WHITE, { sy: 0.74, u: 9 }); torus("steel", 0, 146, 0, 34.6, 1.1, 40, 6, TEAL); cyl("hull", 0, 0, 0, 5, 124, 18, WHITE); cyl("steel", 0, 170, 0, 6, 174, 14, STEEL); lamp(0, 178, 0, RED, 10, 1); decalFlat([0, 146, 34.8], [20, 0, 0], [0, 20, 0], DC.emblem); });
      // hangars with arched roofs, workshops, warehouses
      for (let i = 0; i < 3; i++) at(-930 - i * 190, 0, -1760, 0, () => { slab(0, 40, 176, 300, 0.55, CONC); const n = 14, A = (j) => { const a = Math.PI * j / n; return [Math.cos(a) * 76, 14 + Math.sin(a) * 46]; }; for (let j = 0; j < n; j++) { const [x0, y0] = A(j), [x1, y1] = A(j + 1); quad("clad", [x0, y0, 80], [x0, y0, -80], [x1, y1, -80], [x1, y1, 80], [0.72, 0.75, 0.78]); quad("clad", [x0, y0, -80], [0, 14, -80], [0, 14, -80], [x1, y1, -80], TILE); quad("clad", [0, 14, 77], [x0, y0, 77], [x1, y1, 77], [0, 14, 77], [0.3, 0.42, 0.5]); if (j % 2) beam("steel", [x0, y0 + 0.6, 80], [x0, y0 + 0.6, -80], 1, STEEL); } for (const s of [-1, 1]) box("clad", s * 75, 0, 0, 3, 14, 160, TILE); box("clad", 0, 0, 77, 150, 14, 1, [0.3, 0.42, 0.5]); box("clad", 0, 0, -80, 150, 14, 1, TILE); for (let j = -4; j <= 4; j++) box("steel", j * 16.5, 0, 77.8, 1, 46 - Math.abs(j) * 4, 0.8, TILE); decalFlat([0, 50, 77.8], [16, 0, 0], [0, 8, 0], DC.num); for (const s of [-1, 0, 1]) lamp(s * 50, 40, 80, WARM, 9, 0); });
      for (const [x, z, sx, sz, h, k] of [[480, -1780, 120, 90, 30, "clad"], [470, -1150, 150, 80, 24, "clad"], [640, -1150, 110, 80, 36, "win"], [-560, -1160, 180, 110, 34, "clad"], [-560, -1560, 120, 70, 28, "win"], [-660, -950, 90, 60, 20, "clad"], [1120, -1240, 90, 60, 44, "win"], [480, -1000, 90, 50, 18, "clad"], [-470, -1760, 90, 120, 40, "clad"]]) { slab(x, z, sx + 40, sz + 40, 0.52, CONC); box(k, x, 0, z, sx, h, sz, k === "win" ? WHITE : [0.83, 0.85, 0.87], { ao: 0.25 }); box("conc", x, h, z, sx + 2.4, h + 2, sz + 2.4, TILE); for (let i = 0; i < 5; i++) box("steel", x + (hash(i, x) - 0.5) * sx * 0.8, h + 2, z + (hash(i, z) - 0.5) * sz * 0.7, 6, h + 6, 5, STEEL); for (let i = 0; i < 5; i++) lamp(x - sx / 2 + sx * (i + 0.5) / 5, 6, z + sz / 2 + 1, WARM, 6, 0); }
      slab(0, -455, 560, 170, 0.5, CONC); slab(-930, -1500, 700, 150, 0.5, CONC); slab(545, -205, 190, 150, 0.5, CONC); slab(0, 40, 780, 640, 0.42, [0.8, 0.79, 0.74]); slab(1460, 0, 520, 420, 0.42, [0.8, 0.79, 0.74]); slab(-1050, -690, 330, 620, 0.42, [0.8, 0.79, 0.74]); slab(500, -1370, 720, 130, 0.45, CONC);
      for (const r of ROADS) road(r);
      // helipads and the landing field for the returning boosters
      for (const [x, z] of [[520, -230], [600, -160]]) { cylFlat("ground", x, z, 26, 0.75, [0.4, 0.42, 0.44], 32); decalFlat([x, 1.1, z], [9, 0, 0], [0, 0, -9], DC.h); for (let i = 0; i < 12; i++) lamp(x + Math.sin(i / 12 * TAU) * 27, 1.4, z + Math.cos(i / 12 * TAU) * 27, [0.2, 1, 0.4], 3.5, 0); }
      for (const [x, z] of SP.LZ) { cyl("conc", x, 0, z, 74, 3, 48, [0.56, 0.55, 0.53], { r1: 72 }); decalFlat([x, 3.5, z], [30, 0, 0], [0, 0, -30], DC.emblem); for (let i = 0; i < 40; i++) { const a = i / 40 * TAU, b = (i + 0.6) / 40 * TAU; quad("road", [x + Math.sin(a) * 62, 3.4, z + Math.cos(a) * 62], [x + Math.sin(b) * 62, 3.4, z + Math.cos(b) * 62], [x + Math.sin(b) * 57, 3.4, z + Math.cos(b) * 57], [x + Math.sin(a) * 57, 3.4, z + Math.cos(a) * 57], WHITE, [[0.04, 0], [0.045, 0], [0.045, 0.01], [0.04, 0.01]]); } for (let i = 0; i < 16; i++) lamp(x + Math.sin(i / 16 * TAU) * 71, 4, z + Math.cos(i / 16 * TAU) * 71, COOL, 5, 0); }
      // causeway bridge to the visitors' islet
      { const a = [2010, 118], b = [2380, 330], n = 9; for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n); box("conc", x, -22, z, 7, -1.4, 7, CONC); } beam("conc", [a[0], -1, a[1]], [b[0], -1, b[1]], 20, CONC, 2.2); for (const s of [-1, 1]) { const nx = -(b[1] - a[1]), nz = b[0] - a[0], L = Math.hypot(nx, nz), o = [nx / L * 9.4 * s, nz / L * 9.4 * s]; beam("conc", [a[0] + o[0], 0.8, a[1] + o[1]], [b[0] + o[0], 0.8, b[1] + o[1]], 0.8, WHITE, 1.6); for (let i = 0; i <= 10; i++) { const x = lerp(a[0], b[0], i / 10) + o[0], z = lerp(a[1], b[1], i / 10) + o[1]; beam("steel", [x, 0, z], [x, 9, z], 0.4, STEEL); lamp(x, 9.2, z, WARM, 6, 0); } } }
      // visitors: a curved grandstand looking across the lagoon, screen, kiosks, flags
      at(2640, -3, 420, Math.atan2(-2640, -420), () => { slab(0, 0, 300, 150, 0.6, CONC); for (let q = -3; q <= 3; q++) at(q * 34, 0, -Math.abs(q) * -4 - 10, -q * 0.07, () => { for (let i = 0; i < 10; i++) { box("conc", 0, 0, -i * 2.6, 32, 1.4 + i * 1.5, 2.6, TILE); box("steel", 0, 1.4 + i * 1.5, -i * 2.6 - 0.4, 31, 2.0 + i * 1.5, 0.7, i % 3 ? TEAL : ORANGE); } for (const s of [-1, 1]) beam("steel", [s * 15, 0, -26], [s * 15, 29, -26], 1.1, WHITE); quad("clad", [-17, 30, -28], [17, 30, -28], [17, 25, 6], [-17, 25, 6], WHITE); quad("clad", [-17, 25, 6], [17, 25, 6], [17, 30, -28], [-17, 30, -28], WHITE); });
        for (const s of [-1, 1]) { box("steel", s * 120, 0, 40, 2, 9, 2, DSTEEL); box("steel", s * 120, 9, 40, 34, 28, 2, DSTEEL); box("glass", s * 120, 10, 39, 31, 27, 1, [0.04, 0.1, 0.16]); } for (let i = 0; i < 9; i++) { beam("steel", [-72 + i * 18, 0, 52], [-72 + i * 18, 17, 52], 0.3, WHITE); box("hull", -72 + i * 18 + 2.6, 13, 52, 5, 16.4, 0.12, [ORANGE, TEAL, WHITE][i % 3]); } for (let i = 0; i < 10; i++) lamp(-135 + i * 30, 5, 58, WARM, 6, 0); });
      // security fence with a gatehouse on each road
      const FN = [[-470, 400], [-470, -372], [470, -372], [470, 400]]; for (let i = 0; i < 3; i++) { const p = FN[i], q = FN[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.round(L / 12); for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, x0 = lerp(p[0], q[0], a), z0 = lerp(p[1], q[1], a), x1 = lerp(p[0], q[0], b), z1 = lerp(p[1], q[1], b); if (i === 1 && (Math.abs(Math.abs(x0 + 6) - 300) < 14 || Math.abs(x0 + 6) < 78)) continue; beam("steel", [x0, 0, z0], [x0, 3.6, z0], 0.22, STEEL); for (const y of [0.5, 1.8, 3.3]) beam("steel", [x0, y, z0], [x1, y, z1], 0.1, STEEL); } }
      for (const s of [-1, 1]) { box("clad", s * 322, 0, -372, 9, 4.4, 12, TILE); box("steel", s * 322, 4.4, -372, 11, 5, 14, ORANGE); beam("steel", [s * 312, 1.3, -372], [s * 288, 1.3, -372], 0.4, [0.9, 0.2, 0.1]); lamp(s * 316, 5.5, -366, WARM, 5, 0); }
      for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) { const [ax, az] = r[i], [bx, bz] = r[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 70); for (let k = 1; k < n; k++) { const x = lerp(ax, bx, k / n) + (bz - az) / L * 12, z = lerp(az, bz, k / n) - (bx - ax) / L * 12; beam("steel", [x, 0, z], [x, 10, z], 0.32, STEEL); lamp(x, 10.2, z, WARM, 6, 0); } }
      // sea wall and rock armour round the pad front
      for (let i = 0; i < 130; i++) { const a = -0.95 + i / 129 * 1.9, r = 1915 + hash(i, 1) * 26, x = Math.sin(a) * r, z = -1150 + Math.cos(a) * r, s = 5 + hash(i, 2) * 9; if (Math.abs(x - 1500) < 520 && z > -600) continue; at(x, -3 + hash(i, 3) * 3, z, hash(i, 4) * 6, () => box("conc", 0, -4, 0, s, s * 0.7, s * 0.8, [0.5, 0.48, 0.45], { t: 0.6 }), hash(i, 5) * 0.5, hash(i, 6) * 0.5); }
    } else {
      for (let k = 0; k < 22; k++) { const P = [[520, -1720], [430, -1090], [-560, -1090], [-930, -1640], [-1120, -1650], [700, -1090], [-690, -420], [690, -420]][k % 8]; at(P[0] + (hash(k, 7) - 0.5) * 70, 0.7, P[1] + (hash(k, 8) - 0.5) * 16, hash(k, 9) * 6, () => truck(k)); }
      for (const s of [-1, 1]) rail("steel", [[s * 690 - 160, 5, -436], [s * 690 + 160, 5, -436]], 1.1, YEL, 6);
    }
  }
  SP.LZ = [[1330, 70], [1530, 120], [1400, -120], [1610, -80]];

  function dish(hi) { Q.begin(); // big steerable dish: origin at the elevation axis, looking along +z
    const P = [], I = []; for (let i = 0; i <= 8; i++) { const r = i / 8 * 21; P.push([r, r * r / 46 - 0.35]); I.push([r, r * r / 46]); } at(0, 0, 4, 0, () => { lathe("clad", 0, 0, I, 32, WHITE, { flip: true }); lathe("steel", 0, 0, P, 32, TILE); torus("steel", 0, 21 * 21 / 46, 0, 21, 0.45, 32, 5, WHITE); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; beam("steel", [Math.sin(a) * 15, 5, Math.cos(a) * 15], [Math.sin(a) * 1.2, 19, Math.cos(a) * 1.2], 0.5, WHITE); } cyl("hull", 0, 18, 0, 2, 21, 14, WHITE); cyl("hull", 0, 0.3, 0, 2.6, 4, 14, WHITE, { r1: 1 }); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; beam("steel", [Math.sin(a) * 3, -3.4, Math.cos(a) * 3], [Math.sin(a) * 19, 7, Math.cos(a) * 19], 0.5, STEEL); } box("steel", 0, -8, 0, 9, -1, 9, TILE); }, Math.PI / 2); box("conc", 0, -5, -12, 14, 5, 7, TILE); return Q.G; }
  function dishBase() { Q.begin(); cyl("conc", 0, 0, 0, 11, 9, 24, TILE, { r1: 8.5 }); cyl("clad", 0, 9, 0, 7.6, 16, 20, WHITE); box("steel", 0, 16, 0, 20, 18, 12, TILE); for (const s of [-1, 1]) box("steel", s * 9, 18, 0, 2.4, 29, 8, WHITE, { t: 0.6 }); return Q.G; }
  function crawler() { Q.begin(); // carrier: origin on the ground under its centre, deck at 14 m
    box("steel", 0, 8, 0, 128, 14, 112, [0.6, 0.61, 0.62]); for (let i = -5; i <= 5; i++) { box("steel", i * 12, 6.4, 0, 2, 8, 112, DSTEEL); } for (const s of [-1, 1]) { box("steel", s * 64.4, 9, 0, 0.8, 13, 100, ORANGE); for (const q of [-1, 1]) { box("clad", s * 50, 14, q * 47, 16, 21, 14, TILE); box("win", s * 50, 16.5, q * 54.2, 12, 19.8, 0.3, WHITE); lamp(s * 60, 15, q * 55, AMB, 8, 4); rail("steel", [[s * 64, 14, -56], [s * 64, 14, 56]], 1.2, YEL, 4);
      at(s * 36, 0, q * 34, 0, () => { box("steel", 0, 3, 0, 20, 7.6, 14, DSTEEL); for (const o of [-1, 1]) at(o * 11, 0, 0, 0, () => { const N = 22, L = 13, r = 3.6; for (let i = 0; i < N; i++) { const t = i / N * (4 * L + TAU * r), f = (t) => { if (t < 2 * L) return [-L + t, 2 * r, 0]; t -= 2 * L; if (t < Math.PI * r) { const a = t / r; return [L + Math.sin(a) * r, r + Math.cos(a) * r, a]; } t -= Math.PI * r; if (t < 2 * L) return [L - t, 0, Math.PI]; t -= 2 * L; const a = Math.PI + t / r; return [-L + Math.sin(a) * r, r + Math.cos(a) * r, a]; }, p = f(t); at(0, p[1] + 0.6, p[0], 0, () => box("steel", 0, -0.45, 0, 8.4, 0.45, 3.1, [0.3, 0.27, 0.24]), p[2]); } box("steel", 0, 2, 0, 5, 6.6, 24, [0.45, 0.46, 0.48]); }); }); } } return Q.G; }
  function fork() { Q.begin(); // the carrier's transfer frame: origin under the rocket, prongs either side
    for (const s of [-1, 1]) { box("steel", s * 58.6, 2, -18, 4.6, 9, 150, YEL); for (let i = 0; i < 9; i++) box("steel", s * 58.6, 1.6, -85 + i * 17, 5.4, 9.4, 1.4, DSTEEL); box("steel", s * 55.4, 9, 0, 4, 13, 16, DSTEEL); } box("steel", 0, 2, -88, 122, 11, 12, YEL); for (const s of [-1, 1]) beam("steel", [s * 56, 6, -20], [s * 6, 6, -62], 3, DSTEEL); return Q.G; }
  function palm() { Q.begin(); const P = []; for (let i = 0; i <= 6; i++) { const t = i / 6; P.push([t * t * 2.6, t * 13, 0]); } for (let i = 0; i < 6; i++) tube("steel", [P[i], P[i + 1]], 0.42 - i * 0.03, 6, [0.5 + (i & 1) * 0.06, 0.42, 0.32]); const c = [2.6, 13, 0]; for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + hash(i, 2) * 0.3, s = Math.sin(a), k = Math.cos(a), L = 6.4 + hash(i, 3) * 1.6, up = 0.9 + hash(i, 4) * 1.6; let p = c; for (let q = 0; q < 4; q++) { const t = (q + 1) / 4, n = [c[0] + s * L * t, c[1] + up * Math.sin(t * 2.2) - t * t * 4.6 * (0.6 + hash(i, 6) * 0.6), c[2] + k * L * t], w = 1.35; quad("frond", [p[0] + k * w, p[1] - 0.25, p[2] - s * w], [n[0] + k * w, n[1] - 0.25, n[2] - s * w], [n[0] - k * w, n[1] - 0.25, n[2] + s * w], [p[0] - k * w, p[1] - 0.25, p[2] + s * w], [0.6, 0.64, 0.5], [[q / 4, 0], [t, 0], [t, 1], [q / 4, 1]]); p = n; } } return Q.G; }
  function door() { Q.begin(); box("clad", 0, 0, 0, 149, 62, 4, [0.3, 0.4, 0.47]); for (let i = -4; i <= 4; i++) box("steel", i * 16, 0, 2.4, 1.6, 62, 1.6, [0.62, 0.65, 0.68]); box("steel", 0, 60, 2.2, 149, 62, 2.4, [0.62, 0.65, 0.68]); return Q.G; }

  /* ======================= far model ======================= */
  const FAR_FRAG = "varying vec3 vC; varying vec3 vN; varying vec3 vW; uniform vec3 uSun; uniform vec3 uSunC; uniform vec3 uAmb; uniform vec3 hzK; uniform vec3 hzC;\n" + SP.GLSL_LIGHT + "\nvoid main(){ vec3 n = normalize(vN); vec3 c = vC * (uAmb * (0.75 + 0.25 * n.y) + uSunC * max(dot(n, uSun), 0.0) + spLight(vW, n)); gl_FragColor = vec4(mix(c, hzC, hzK), 1.0); }";
  let farM = null;
  function farMaterial() {
    return farM || (farM = new THREE.ShaderMaterial({ uniforms: Object.assign({ uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uAmb: { value: new THREE.Color() }, hzK: { value: new THREE.Vector3() }, hzC: { value: new THREE.Color() } }, U), vertexShader: "attribute vec4 aCol; varying vec3 vC; varying vec3 vN; varying vec3 vW; " + RJ.world.GLSL_CURVE + " void main(){ vC = aCol.rgb; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; }", fragmentShader: FAR_FRAG }));
  }
  function mergeFar(G) { const g = Object.values(G); let n = 0; for (const b of g) n += b.n; const P = new Float32Array(n * 3), N = new Int8Array(n * 4), C = new Uint8Array(n * 4); let o = 0; const A = { hull: 0.93, metal: 0.55, steel: 0.88, conc: 0.7, ground: 0.68, clad: 0.88, win: 0.42, glass: 0.4 }; for (const b of g) { P.set(b.p.subarray(0, b.n * 3), o * 3); N.set(b.q.subarray(0, b.n * 4), o * 4); const k = A[b.k] || 0.8; for (let i = 0; i < b.n * 4; i++) C[o * 4 + i] = b.c[i] * k; o += b.n; } const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.BufferAttribute(P, 3)); q.setAttribute("normal", new THREE.BufferAttribute(N, 4, true)); q.setAttribute("aCol", new THREE.BufferAttribute(C, 4, true)); q.computeBoundingSphere(); return q; }
  function farGeo() {
    Q.begin(); const { x, z, w, d, h } = VAB, D = DECK, keep = LAMPS.length;
    box("conc", -138, 0, -60, 384 - 120, D, 640 - 250, CONC, { t: 0.7 }); box("conc", 138, 0, -60, 264, D, 390, CONC, { t: 0.7 }); for (const s of [-1, 1]) box("conc", s * 83, D, 4, 34, BASE - 3, 142, CONC);
    at(TW.x, 0, TW.z, Q.TR, () => { const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], n = 12, y0 = TW.y0, H = TW.top - 26 - y0; for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = cs[k], b = cs[(k + 1) % 4], q = TW.h, ya = y0 + i / n * H, yb = y0 + (i + 1) / n * H, c = i % 2 ? [0.74, 0.75, 0.76] : TRED; beam("steel", [a[0] * q, ya, a[1] * q], [a[0] * q, yb, a[1] * q], 4.6, c); beam("steel", [a[0] * q, ya, a[1] * q], [b[0] * q, yb, b[1] * q], 2.4, c); beam("steel", [a[0] * q, yb, a[1] * q], [b[0] * q, yb, b[1] * q], 3, c); } box("steel", 0, y0, -4, 16, TW.top - 22, 9, [0.5, 0.46, 0.4]); box("clad", 0, TW.top - 26, -6, 26, TW.top - 14, 20, TILE); at(0, TW.top - 2, -6, 0.5, () => { beam("steel", [0, 4, -34], [0, 4, 66], 6, YEL); beam("steel", [0, 0, 0], [0, 22, 0], 2.4, YEL); }); });
    for (const m of MASTS) { beam("steel", [m[0], D, m[1]], [m[0], MAST_H - 60, m[1]], 6, [0.8, 0.5, 0.45]); beam("steel", [m[0], MAST_H - 60, m[1]], [m[0], MAST_H, m[1]], 2.4, WHITE); }
    box("clad", x, 0, z, w, h, d, [0.9, 0.91, 0.92]); box("clad", x, 0, z + d / 2, 150, 622, 6, [0.3, 0.4, 0.47]); for (const s of [-1, 1]) { box("clad", x + s * (w / 2 + 45), 0, z - 30, 90, h * 0.52 + 16, d * 0.8, [0.78, 0.8, 0.83]); box("clad", x + s * 86, 0, z + d / 2 + 3, 22, 646, 14, ORANGE); for (const q of [-1, 1]) box("clad", x + s * (w / 2 - 14), 0, z + q * (d / 2 - 14), 44, h + 18, 44, [0.42, 0.46, 0.5]); } box("clad", x, h, z - 40, w * 0.5, h + 30, d * 0.42, [0.42, 0.46, 0.5]);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) sphere("hull", s * 690 - 110 + (i % 2) * 88, 42, -560 - 54 + (i >> 1) * 92, 33, 12, WHITE); sphere("hull", -430, 146, -190, 34, 14, WHITE, { sy: 0.74 }); cyl("hull", -430, 0, -190, 12, 124, 8, TILE);
    box("win", 760, 0, -1570, 200, 58, 100, WHITE); box("conc", 760, 58, -1570, 210, 62, 112, WHITE); for (let i = 0; i < 3; i++) cyl("clad", -930 - i * 190, 0, -1760, 76, 56, 12, [0.7, 0.73, 0.76], { r1: 40 });
    for (const [bx, bz, sx, sz, bh] of [[480, -1780, 120, 90, 30], [560, -1150, 260, 80, 30], [-560, -1160, 180, 110, 34], [-560, -1560, 120, 70, 28], [1120, -1240, 90, 60, 44]]) box("clad", bx, 0, bz, sx, bh, sz, TILE);
    for (const s of [-1, 1]) slab(s * 36, -1120, 40, 1120, 2, GRAV); LAMPS.length = keep;
    return mergeFar(Q.G);
  }
  function farRocketGeo(part) { // 0 whole stack on the pad, 1 core, 2 booster, 3 upper
    Q.begin(); const seg = 16, b = () => { lathe("hull", 0, 0, [[R.BR, 10.5], [R.BR, 240], [R.BR * 0.8, 262], [R.BR * 0.45, 277], [0, 285]], 12, WHITE); lathe("hull", 0, 0, [[R.BR + 0.4, 237], [R.BR + 0.4, 242]], 12, GRAPH); cyl("metal", 0, 0, 0, 13.6, 10.5, 10, [0.45, 0.4, 0.36]); for (const a of [-0.95, 0, 0.95]) beam("hull", [Math.sin(a) * (R.BR + 6), 8, Math.cos(a) * (R.BR + 6)], [Math.sin(a) * R.BR, 58, Math.cos(a) * R.BR], 1.4, GRAPH, 9); };
    const c = () => { cyl("metal", 0, 0, 0, 21.5, 11, seg, [0.45, 0.4, 0.36]); lathe("hull", 0, 0, [[R.CR, 10.5], [R.CR, R.CORE_H - 9]], seg, WHITE); lathe("hull", 0, 0, [[R.CR, R.CORE_H - 9], [R.CR, R.CORE_H - 2.5]], seg, ORANGE); lathe("hull", 0, 0, [[R.CR, R.CORE_H - 2.5], [R.CR, R.INTER]], seg, GRAPH); }, u = () => { lathe("hull", 0, 0, [[0, R.INTER], [R.CR - 0.7, R.INTER], [R.CR - 0.7, R.S2_H - 12], [20.2, R.S2_H], [20.2, R.SM_H], [21.6, R.SM_H + 2], [20.4, R.SM_H + 24], [16.5, R.SM_H + 47], [10, R.SM_H + 65], [2, R.SM_H + 77], [1.4, R.SM_H + 88], [0, RH]], seg, WHITE); };
    if (part === 1) c(); else if (part === 2) b(); else if (part === 3) u(); else { c(); u(); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; at(Math.sin(a) * R.BD, 0, Math.cos(a) * R.BD, a, b); } }
    return mergeFar(Q.G);
  }

  /* ======================= collision ======================= */
  const HC = 7, HN = 760, HX = -1300, HZ = -2160; // local-frame raster of roof heights
  let hf = null;
  function raster(G, top = 1e9) { // parts above "top" (cables, mast tips) are left to solidAt
    if (!hf) hf = new Float32Array(HN * HN).fill(-1e9);
    for (const k in G) { if (k === "decal" || k === "road" || k === "ground" || k === "frond") continue; const P = G[k].p, n = G[k].n; for (let t = 0; t < n; t += 3) {
      const o = t * 3, ax = P[o], ay = P[o + 1], az = P[o + 2], bx = P[o + 3], by = P[o + 4], bz = P[o + 5], cx = P[o + 6], cy = P[o + 7], cz = P[o + 8], my = Math.max(ay, by, cy); if (my < 3 || my > top) continue;
      const e = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz)), m = Math.min(140, Math.ceil(e / (HC * 0.8)) || 1);
      for (let i = 0; i <= m; i++) for (let j = 0; j <= m - i; j++) { const u = i / m, v = j / m, x = ax + (bx - ax) * u + (cx - ax) * v, z = az + (bz - az) * u + (cz - az) * v, X = ((x - HX) / HC) | 0, Z = ((z - HZ) / HC) | 0; if (x < HX || z < HZ || X >= HN || Z >= HN) continue; const y = ay + (by - ay) * u + (cy - ay) * v, q = Z * HN + X; if (y > hf[q]) hf[q] = y; } } }
  }
  function heightAt(X, Z) { if (!hf) return -Infinity; const p = SP.toLocal(X, Z), i = ((p[0] - HX) / HC) | 0, j = ((p[1] - HZ) / HC) | 0; if (p[0] < HX || p[1] < HZ || i >= HN || j >= HN) return -Infinity; const h = hf[j * HN + i]; return h < 0 ? -Infinity : h + E; }
  const Tc = Math.cos(Q.TR), Ts = Math.sin(Q.TR);
  /** Tower, masts, arms and rocket (which may be flying): true when the world point is inside one of them. */
  function solidAt(p) {
    const L = SP.toLocal(p.x, p.z), x = L[0], z = L[1], y = p.y - E;
    if (SP.rocketSolid && SP.rocketSolid(p)) return true;
    if (Math.abs(x) > 420 || Math.abs(z) > 420 || y > MAST_H + 80 || y < DECK) return false;
    const dx = x - TW.x, dz = z - TW.z, a = dx * Tc - dz * Ts, b = dx * Ts + dz * Tc;
    if (Math.abs(a) < TW.h + 1.5 && Math.abs(b) < TW.h + 1.5 && y < TW.top) return true;
    if (Math.abs(a) < 4 && Math.abs(b + 15) < 4 && y < TW.top + 70) return true;
    if (b > 0 && b < Q.ARM_L - 20 && Math.abs(a) < 5) for (let i = 0; i < SP.ARMS.length; i++) { const A = SP.ARMS[i]; if ((SP.armK ? SP.armK[i] : 0) < 0.15 && y > A.y - 1 && y < A.y + 7) return true; }
    for (const m of MASTS) if (Math.abs(x - m[0]) < 6 && Math.abs(z - m[1]) < 6 && y < MAST_H) return true;
    return false;
  }

  /* ======================= building the near model (in slices, so the game keeps running) ======================= */
  const NM = (SP.near = {}); let tris = 0;
  function meshes(G, name, parent, o = {}) { for (const k in G) { const b = G[k]; if (!b.n) continue; const m = o.n ? new THREE.InstancedMesh(b.geo(), MT[k], o.n) : new THREE.Mesh(b.geo(), MT[k]); m.name = "spaceport:" + name + ":" + k; m.castShadow = !!o.shadow && k !== "decal" && k !== "road" && k !== "ground"; m.receiveShadow = k !== "decal"; if (o.n) m.frustumCulled = false; if (k === "decal") m.renderOrder = 1; parent.add(m); tris += b.n / 3 * (o.n || 1); } return parent; }
  const grp = (n, p) => { const g = new THREE.Group(); g.name = "spaceport:" + n; if (p) p.add(g); return g; };
  async function buildNear(lm) {
    const t0 = performance.now(), T = await Q.textures(); materials(T); let busy = 0; const step = async (f) => { const a = performance.now(); f(); busy = Math.max(busy, performance.now() - a); await pause(); };
    const root = grp("near"); root.position.set(X0, E, Z0); root.rotation.y = ROT; NM.root = root; tris = 0; LAMPS.length = 0;
    NM.st = grp("static", root); NM.dt = grp("detail", root); const S = Q;
    await step(() => { S.begin(); launchPad(false); raster(S.G, 130); meshes(S.G, "pad", NM.st, { shadow: true }); }); await step(() => { S.begin(); S.tower(false); meshes(S.G, "tower", NM.st, { shadow: true }); });
    await step(() => { S.begin(); assembly(false); controlCentre(false); raster(S.G); meshes(S.G, "vab", NM.st, { shadow: true }); }); await step(() => { S.begin(); yards(false); raster(S.G); meshes(S.G, "yards", NM.st, { shadow: true }); });
    await step(() => { S.begin(); S.tower(true); meshes(S.G, "tower-detail", NM.dt); }); await step(() => { S.begin(); launchPad(true); assembly(true); controlCentre(true); yards(true); meshes(S.G, "detail", NM.dt); });
    // swing arms on the tower's rocket-side corners
    NM.arms = []; for (const A of SP.ARMS) await step(() => { const g = grp("arm", root), side = A.sw > 0 ? 1 : -1; const keep = LAMPS.length; meshes(S.arm(A), "arm", g, { shadow: true }); LAMPS.length = keep; const px = 0, pz = TW.h + 1.2; g.position.set(TW.x + px * Tc + pz * Ts, A.y, TW.z - px * Ts + pz * Tc); g.rotation.y = S.TR; g.userData.side = side; NM.arms.push(g); });
    // the rocket: two levels of detail
    NM.rocket = grp("rocket"); NM.rocket.rotation.order = "YXZ";
    const eng = async (hi) => { let g; await step(() => { S.begin(); S.engine(R.BELL, hi, hi ? 26 : 10); g = S.G.metal.geo(); }); return g; };
    NM.lod = []; for (const hi of [true, false]) { const L = { core: grp("core" + +hi, NM.rocket), boost: grp("boost" + +hi, NM.rocket), up: grp("upper" + +hi, NM.rocket) }; await step(() => meshes(S.buildCore(hi), "core", L.core, { shadow: true })); await step(() => meshes(S.buildBooster(hi), "booster", L.boost, { n: 4, shadow: true })); await step(() => meshes(S.buildUpper(hi), "upper", L.up, { shadow: true }));
      const eg = await eng(hi), ce = new THREE.InstancedMesh(eg, MT.metal, 19), be = new THREE.InstancedMesh(eg, MT.metal, 28), M = new THREE.Matrix4(); ce.frustumCulled = be.frustumCulled = false; SP.ENG_CORE.forEach(([x, z], i) => ce.setMatrixAt(i, M.makeRotationY(i * 2.4).setPosition(x, 0, z))); L.core.add(ce); L.boost.add(be); L.be = be; tris += eg.attributes.position.count / 3 * 47;
      await step(() => { S.begin(); S.engine(12.5, hi, hi ? 40 : 18); const m = new THREE.Mesh(S.G.metal.geo(), MT.metal); m.position.y = R.INTER - 32; L.up.add(m); L.vac = m; }); NM.lod.push(L); }
    // carrier, fork, bay door leaves, dishes, trucks, palms
    await step(() => { NM.crawler = meshes(crawler(), "crawler", grp("crawler", root), { shadow: true }); NM.fork = meshes(fork(), "fork", grp("fork", root), { shadow: true }); LAMPS.length -= 4; NM.doors = []; const dg = door(); for (let i = 0; i < 10; i++) { const g = grp("door", root); if (!i) meshes(dg, "door", g); else for (const c of NM.doors[0].children) g.add(new THREE.Mesh(c.geometry, c.material)); g.position.set(VAB.x, i * 62, VAB.z + VAB.d / 2 - 8 - (i % 2) * 5); NM.doors.push(g); } });
    await step(() => { NM.dishes = []; const DP = [[-1010, -560], [-1120, -720], [-980, -830], [-1180, -900], [-1090, -410]], b = grp("dish-bases", root), M = new THREE.Matrix4(); meshes(dishBase(), "dish-base", b, { n: DP.length }); DP.forEach((p, i) => b.children.forEach((m) => m.setMatrixAt(i, M.makeTranslation(p[0], 0, p[1])))); const g = grp("dish", root); meshes(dish(), "dish", g, { n: DP.length }); NM.dish = g; NM.dishP = DP; const DB = Q.begin(); for (const p of DP) at(p[0], 0, p[1], 0, () => cyl("steel", 0, 0, 0, 14, 44, 8, WHITE)); raster(DB); });
    await step(() => { const g = grp("trucks", root); Q.begin(); truck(1); meshes(Q.G, "truck", g, { n: 14 }); NM.trucks = g; });
    await step(() => { const L = [], W = RJ.world; for (let i = 0; i < 900 && L.length < 330; i++) { const v = i % 3 === 0, a = hash(i, 1) * TAU, r = v ? 150 + hash(i, 2) * 260 : 1560 + hash(i, 2) * 330, x = v ? 2640 + Math.sin(a) * r : Math.sin(a) * r, z = v ? 420 + Math.cos(a) * r : -1150 + Math.cos(a) * r; if (!v && (x < -1150 || (Math.abs(x) < 480 && z > -500))) continue; const p = SP.toWorld(x, 0, z), h = W.gen.height(p[0], p[2]); if (h < 2.5 || h > 30 || (hf && heightAt(p[0], p[2]) > -1e6)) continue; if (ROADS.some((q) => q.some((c, k) => k && segD(x, z, q[k - 1], c) < 18))) continue; L.push([x, h - E - 0.4, z, 0.75 + hash(i, 5) * 0.75, hash(i, 6) * TAU]); } const g = grp("palms", root), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(); meshes(palm(), "palm", g, { n: L.length, shadow: true }); L.forEach((p, i) => { M.compose(V3(p[0], p[1], p[2]), q.setFromEuler(e.set(0, p[4], 0)), V3(p[3], p[3], p[3])); g.children.forEach((m) => m.setMatrixAt(i, M)); }); NM.palms = g; });
    root.add(lampPoints(root)); root.updateMatrixWorld(true); lm.buildMs = Math.round(performance.now() - t0); lm.busyMs = Math.round(busy); lm.tris = Math.round(tris); lm.draws = 0; root.traverse((o) => { if (o.isMesh || o.isPoints) lm.draws++; });
    return root;
  }
  const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); };
  let lampM = null;
  function lampPoints() {
    const n = LAMPS.length, P = new Float32Array(n * 3), C = new Float32Array(n * 3), K = new Float32Array(n * 3); LAMPS.forEach((l, i) => { P.set(l.slice(0, 3), i * 3); C.set(l.slice(3, 6), i * 3); K.set([l[6], l[7], hash(i, 9)], i * 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(C, 3)); g.setAttribute("aK", new THREE.BufferAttribute(K, 3)); g.computeBoundingSphere();
    lampM = lampM || new THREE.ShaderMaterial({ uniforms: Object.assign({ uPx: { value: 900 }, uHz: { value: 0 } }, U), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: "attribute vec3 aCol; attribute vec3 aK; varying vec3 vC; uniform float uFlood; uniform float uTime; uniform float uWarn; uniform float uPx; uniform float uHz; " + RJ.world.GLSL_CURVE + " void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; float k = aK.y < 0.5 ? uFlood : aK.y < 1.5 ? (0.25 + 0.75 * uFlood) * smoothstep(0.1, 0.6, sin(uTime * 2.6 + floor(aK.z * 2.0) * 3.14)) : aK.y < 2.5 ? step(0.93, fract(uTime * 0.7 + aK.z)) * 1.6 : aK.y < 3.5 ? uWarn * pow(max(0.0, sin(uTime * 7.0 + aK.z * 6.28)), 2.0) * 1.7 : 0.8; float s = aK.x * uPx / max(-mv.z, 1.0); float m = clamp(s, 1.6, 90.0); vC = aCol * k * min(1.0, 0.35 + s / m) * (1.0 - uHz) * 1.5; gl_PointSize = k < 0.004 ? 0.0 : m; if (k < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }",
      fragmentShader: "varying vec3 vC; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float a = exp(-r * 5.0) * 0.55 + exp(-r * 42.0) * 1.6; a *= 1.0 - r; gl_FragColor = vec4(vC * a, 1.0); }" });
    const p = new THREE.Points(g, lampM); p.name = "spaceport:lamps"; NM.lamps = p; return p;
  }

  /* ======================= runtime ======================= */
  const nightK = () => { const W = RJ.world; let k = 1 - RJ.smooth(-3, 10, W.sunElev); const wx = W.WEATHER && W.env && W.WEATHER[W.env.weather]; if (wx && wx.dark) k = Math.max(k, wx.dark * 0.6); return clamp(k, 0, 1); };
  SP.nightK = nightK;
  /** Haze between the camera and a point: the formula of the world's distant-terrain shader. */
  SP.haze = function (cam, d, y1, K, C) { const W = RJ.world, u = W.farMat && W.farMat.uniforms; if (!u) return 0; const P = u.fogParams.value, Hs = Math.max(P.y, 1), y0 = Math.max(cam.position.y, 0), dy = y1 - y0, e0 = Math.exp(-y0 / Hs), e1 = Math.exp(-y1 / Hs), k = Math.abs(dy) < 1 ? e0 : (e0 - e1) * Hs / dy, L = Math.hypot(d, dy), x = P.x * L * L / (L + (P.w || 0) + 1) * Math.max(k, 0); const q = smooth(14000, 90000, d) * 0.6 * Math.exp(-Math.max(0, y1) / 9000); if (K) K.set(Math.max(1 - Math.exp(-x * 0.8), q), Math.max(1 - Math.exp(-x * 0.96), q), Math.max(1 - Math.exp(-x * 1.3), q)); if (C) C.copy(u.fogCol.value); return Math.max(q, 1 - Math.exp(-x)); };
  /** RJ.warmUp for the buffer the world is really drawn into: a shader built for the screen is a different one. */
  SP.warm = function (obj) { const r = RJ.renderer, P = RJ.post; if (!RJ.warmUp) return null; if (!r || !P || !P.enabled || !P.ok || !P.rtScene) return RJ.warmUp(obj); const t = r.getRenderTarget(); r.setRenderTarget(P.rtScene); const p = RJ.warmUp(obj); r.setRenderTarget(t); return p; };
  async function loadNear(lm) { lm.state = 1; try { await pause(); const g = await buildNear(lm); g.visible = NM.rocket.visible = false; await SP.warm(g); await SP.warm(NM.rocket); if (SP.launchWarm) await SP.launchWarm(); RJ.world.scene.add(g); RJ.world.scene.add(NM.rocket); lm.group = g; lm.state = 2; } catch (e) { lm.state = 3; console.warn("Spaceport failed to build", e); } }
  const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = V3(1, 1, 1), _p = V3();
  /** Default booster places (rocket frame), written to both levels of detail. */
  SP.setBoosters = function (fn) { if (!NM.lod) return; for (const L of NM.lod) { for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; _m.makeRotationY(a).setPosition(Math.sin(a) * R.BD, 0, Math.cos(a) * R.BD); if (fn) fn(i, _m); for (const c of L.boost.children) if (c !== L.be) { c.setMatrixAt(i, _m); c.instanceMatrix.needsUpdate = true; } for (let k = 0; k < 7; k++) { const e = SP.ENG_BOOST[k]; _m2.makeRotationY(k * 1.7).setPosition(e[0], 0, e[1]).premultiply(_m); L.be.setMatrixAt(i * 7 + k, _m2); } } L.be.instanceMatrix.needsUpdate = true; } };
  const AL = ROADS.filter((r) => r[0][0] < 1900 || true).map((r) => { let L = 0; const d = [0]; for (let i = 1; i < r.length; i++) d.push((L += Math.hypot(r[i][0] - r[i - 1][0], r[i][1] - r[i - 1][1]))); return { r, d, L }; });
  function idle(lm, d) {
    const t = U.uTime.value;
    if (NM.dish && d < 7000) { const track = SP.trackDir; for (let i = 0; i < NM.dishP.length; i++) { const p = NM.dishP[i]; let az = Math.sin(t * 0.045 + i * 1.9) * 2.4 + i, el = 0.55 + 0.4 * Math.sin(t * 0.06 + i * 2.3); if (track) { const q = track(p); az = q[0]; el = q[1]; const s = (NM.dishS = NM.dishS || []); s[i] = s[i] || [az, el]; let da = az - s[i][0]; da = Math.atan2(Math.sin(da), Math.cos(da)); az = s[i][0] += da * 0.05; el = s[i][1] += (el - s[i][1]) * 0.05; } _m.compose(_p.set(p[0], 29, p[1]), _q.setFromEuler(_e.set(-el, az, 0, "YXZ")), _s); for (const c of NM.dish.children) { c.setMatrixAt(i, _m); c.instanceMatrix.needsUpdate = true; } } }
    if (NM.trucks) { NM.trucks.visible = d < 4500; if (NM.trucks.visible) for (let i = 0; i < 14; i++) { const A = AL[i % AL.length], v = 13 + hash(i, 3) * 6, u = (t * v + hash(i, 4) * 4000) % (A.L * 2), back = u > A.L, w = back ? 2 * A.L - u : u; let k = 1; while (k < A.d.length - 1 && A.d[k] < w) k++; const a = A.r[k - 1], b = A.r[k], f = (w - A.d[k - 1]) / (A.d[k] - A.d[k - 1]), dx = (b[0] - a[0]) / (A.d[k] - A.d[k - 1]), dz = (b[1] - a[1]) / (A.d[k] - A.d[k - 1]), s = back ? -1 : 1; _m.compose(_p.set(lerp(a[0], b[0], f) - dz * 3.6 * s, 0.75, lerp(a[1], b[1], f) + dx * 3.6 * s), _q.setFromEuler(_e.set(0, Math.atan2(dx * s, dz * s), 0)), _s); for (const c of NM.trucks.children) { c.setMatrixAt(i, _m); c.instanceMatrix.needsUpdate = true; } } }
  }
  function update(lm, dt, cam) {
    if (!cam) return; const W = RJ.world, d = Math.hypot(cam.position.x - X0, cam.position.z - Z0), night = nightK(); lm.dist = d; U.uTime.value = (U.uTime.value + dt) % 7200;
    if (!lm.far && d < 160000) { try { const g = grp("far"); g.position.set(X0, E, Z0); g.rotation.y = ROT; lm.farMesh = new THREE.Mesh(farGeo(), farMaterial()); g.add(lm.farMesh); lm.farRocket = new THREE.Group(); lm.farRocket.rotation.order = "YXZ"; lm.farParts = [0, 1, 2, 3].map((k) => { const m = new THREE.Mesh(farRocketGeo(k), farMaterial()); m.visible = k === 0; lm.farRocket.add(m); return m; }); lm.farRocket.visible = false; g.visible = false; SP.warm(g); W.scene.add(g, lm.farRocket); lm.far = g; } catch (e) { console.warn("Spaceport far model failed", e); lm.far = { visible: false }; } }
    if (!lm.state && d < Math.max(26000, W.viewRange * 1.6)) loadNear(lm);
    const camFar = W.camera ? W.camera.far : W.viewRange, near = lm.state === 2 && d < Math.min(Q.NEAR_D, camFar * 0.86);
    lm.nearVis = near; U.uFlood.value = night; if (lm.group) lm.group.visible = near;
    if (near) { MT.win.emissiveIntensity = night * 1.5; NM.dt.visible = d < Q.DETAIL_D; NM.palms.visible = d < 6500; lampM.uniforms.uPx.value = innerHeight * 0.9; idle(lm, d); }
    if (lm.farMesh) { lm.far.visible = !near && d < 160000; const F = farM.uniforms, S = W.atmo; F.uSun.value.set(S.sunDir.x, S.sunDir.y, S.sunDir.z); const k = smooth(-4, 12, W.sunElev); F.uSunC.value.setRGB(1.0, lerp(0.62, 0.95, k), lerp(0.36, 0.86, k)).multiplyScalar(smooth(-5, 8, W.sunElev) * 0.95); F.uAmb.value.setRGB(0.36, 0.42, 0.5).multiplyScalar(0.06 + 0.94 * smooth(-9, 10, W.sunElev)); SP.haze(cam, d, 300, F.hzK.value, F.hzC.value); F.hzK.value.multiplyScalar(lerp(1, 0.7, smooth(9000, 45000, d))); // a beacon you can steer for, like the other landmarks
      const L = d - 1200 > camFar * 0.9 ? W.BACK : 0; if (lm.farMesh.layers.mask !== 1 << L) lm.farMesh.layers.set(L); }
    if (SP.launchUpdate) SP.launchUpdate(dt, cam, lm, d); else if (NM.rocket) { NM.rocket.visible = near; }
    if (d < 7000 && !lm.shown && RJ.game && RJ.game.mode && RJ.ui && RJ.ui.flash) { lm.shown = true; RJ.ui.flash(SP.DEF.name.toUpperCase(), SP.DEF.sub, 4); } else if (d > 14000) lm.shown = false;
  }
  SP.make = function () { const lm = { group: null, s: SP.site, cx: X0, cz: Z0, state: 0 }; lm.marker = V3(X0, E + 760, Z0); lm.heightAt = heightAt; lm.solidAt = solidAt; lm.update = (dt, cam) => update(lm, dt, cam); SP.lm = lm; return lm; };
  SP.info = () => SP.lm && { state: SP.lm.state, tris: SP.lm.tris, draws: SP.lm.draws, buildMs: SP.lm.buildMs, busyMs: SP.lm.busyMs, lamps: LAMPS.length };

  const GC = RJ.gcastles;
  if (GC) { const plan0 = GC.plan, build0 = GC.build; GC.plan = function (gen, home, sites) { plan0.apply(this, arguments); try { SP.plan(gen, home, sites); } catch (e) { console.warn("Spaceport placement failed", e); } }; GC.build = function (add) { build0.apply(this, arguments); try { if (SP.site) add(SP.DEF.id, SP.make()); } catch (e) { console.warn("Spaceport failed", e); } }; }
})(window.RJ);

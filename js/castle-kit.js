/* Ridgeline Jets — castle kit: the shared procedural builder behind the giant castles (js/castles-giant.js).
 *
 * A design is a generator function (k) => { ... yield ... } that calls the kit's primitives in castle-local metres
 * (y = 0 is the levelled ground, +z faces the gate side). The kit collects:
 *  - merged geometry per material and per 800 m cell (so frustum and shadow culling still work on a 4 km castle),
 *  - instanced parts: merlons, windows / arrow slits, fires, flags, birds,
 *  - collision: a height field stamped from the primitives' footprints, solid gate lintels (the openings stay flyable)
 *    and, for floating masses, a second field with a top and a bottom.
 * The same design runs at two levels of detail: lod 0 (everything) and lod 2 (the silhouette: few sides, nothing small,
 * unlit vertex colours with baked shading, drawn on the far-horizon layer).
 * Building is a generator too: the caller runs it a few milliseconds per frame, so nothing freezes.
 * Materials and the canvas stone / roof-tile texture are shared by every castle. */
(function (RJ) {
  "use strict";
  const K = (RJ.ckit = {});
  const TAU = Math.PI * 2;
  K.timeU = { value: 0 };
  K.nightU = { value: 0 };

  /* ======================= shared canvas texture ======================= */
  // R: ashlar blocks with bevelled edges and mortar · G: roof tiles · B: grime / wear noise. Tiles seamlessly.
  function makeTexture() {
    const S = 512, cv = document.createElement("canvas"); cv.width = cv.height = S;
    const ctx = cv.getContext("2d"), img = ctx.createImageData(S, S), D = img.data;
    const rnd = RJ.world && RJ.world.gen ? RJ.world.gen.mulberry32(91731) : Math.random;
    // tileable value noise
    const grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); return g; };
    const octs = [[grid(8), 8, 0.5], [grid(32), 32, 0.3], [grid(128), 128, 0.2]];
    const noise = (x, y) => {
      let s = 0;
      for (const [g, n, a] of octs) {
        const fx = (x / S) * n, fy = (y / S) * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const at = (i, j) => g[((j % n + n) % n) * n + ((i % n + n) % n)];
        const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
        s += a * ((at(ix, iy) * (1 - ux) + at(ix + 1, iy) * ux) * (1 - uy) + (at(ix, iy + 1) * (1 - ux) + at(ix + 1, iy + 1) * ux) * uy);
      }
      return s;
    };
    // ashlar: 16 courses, blocks 40–96 px, each with its own tone
    const RH = 32, rows = [];
    for (let r = 0; r < S / RH; r++) { const cuts = [0]; let x = Math.floor(rnd() * 60); cuts[0] = x; while (x < cuts[0] + S - 40) { x += 40 + Math.floor(rnd() * 56); cuts.push(x); } cuts[cuts.length - 1] = cuts[0] + S; rows.push({ cuts, tone: cuts.map(() => 0.72 + rnd() * 0.28) }); }
    // roof tiles: 22 rows of 23 px, tiles 20 px, staggered
    const TH = S / 22, TW = S / 26;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4, nz = noise(x, y);
      // stone
      const row = rows[Math.floor(y / RH)], ry = y % RH;
      let bi = 0; const cuts = row.cuts; let xx = x; if (xx < cuts[0]) xx += S;
      while (bi < cuts.length - 2 && xx >= cuts[bi + 1]) bi++;
      const bx = xx - cuts[bi], bw = cuts[bi + 1] - cuts[bi];
      const ex = Math.min(bx, bw - bx), ey = Math.min(ry, RH - ry);
      let st = row.tone[bi] * (0.82 + 0.3 * nz);
      if (ex < 2 || ey < 2) st = 0.38 + 0.1 * nz; // mortar
      else if (ry < 4 || bx < 4) st *= 1.1; // bevel catching the light
      else if (RH - ry < 5 || bw - bx < 5) st *= 0.8; // bevel in shade
      // roof tiles
      const tr = Math.floor(y / TH), ty = (y % TH) / TH, tx = ((x + (tr % 2) * TW * 0.5) % TW) / TW;
      let rf = (0.55 + 0.45 * ty) * (0.85 + 0.3 * rnd() * 0.3 + 0.25 * nz);
      if (tx < 0.07 || tx > 0.93) rf *= 0.55;
      if (ty > 0.9) rf *= 0.6;
      D[o] = Math.min(255, st * 255); D[o + 1] = Math.min(255, rf * 255); D[o + 2] = Math.min(255, nz * 255); D[o + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(cv);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    return t;
  }

  /* ======================= shared materials ======================= */
  const VERT_HEAD = "#include <common>\nvarying vec3 vCkP; varying vec3 vCkN; varying vec3 vCkW;";
  const VERT_BODY = [
    "#include <project_vertex>",
    "vec4 ckp = vec4(transformed, 1.0); vec3 ckn = objectNormal;",
    "#ifdef USE_INSTANCING",
    "ckp = instanceMatrix * ckp; ckn = mat3(instanceMatrix) * ckn;",
    "#endif",
    "vCkP = ckp.xyz; vCkN = ckn; vCkW = (modelMatrix * ckp).xyz;"
  ].join("\n");
  const FRAG_HEAD = (defs) => "#include <common>\n" + defs + "uniform sampler2D ckTex; uniform float ckTime; uniform float ckNight; varying vec3 vCkP; varying vec3 vCkN; varying vec3 vCkW;\n" + RJ.world.GLSL_NOISE + "\n" +
    "vec4 ckTri(vec3 p, vec3 w){ return texture2D(ckTex, p.zy) * w.x + texture2D(ckTex, p.xz) * w.y + texture2D(ckTex, p.xy) * w.z; }\n";
  const SURFACE = [
    "#include <color_fragment>",
    "{",
    "  vec3 cn = normalize(vCkN); vec3 cw = pow(abs(cn), vec3(4.0)); cw /= (cw.x + cw.y + cw.z + 1e-4);",
    "#if defined(CK_ROOF)",
    "  vec4 t1 = ckTri(vCkP / 40.0, cw); vec4 t2 = ckTri(vCkP / 310.0 + 0.37, cw);",
    "  diffuseColor.rgb *= (0.42 + 0.78 * t1.g) * (0.78 + 0.44 * t2.b);",
    "#elif defined(CK_STONE)",
    "  vec4 t1 = ckTri(vCkP / 46.0, cw); vec4 t2 = ckTri(vCkP / 330.0 + 0.37, cw);",
    "  diffuseColor.rgb *= (0.5 + 0.62 * t1.r) * (0.74 + 0.4 * t2.r);",
    "  float side = 1.0 - cw.y;",
    "  float streak = rjVN(vec2((vCkP.x + vCkP.z) * 0.12, vCkP.y * 0.006));",
    "  diffuseColor.rgb *= 1.0 - side * streak * 0.3 * smoothstep(0.35, 0.75, t2.b);",
    "  diffuseColor.rgb *= 0.72 + 0.28 * smoothstep(-30.0, 70.0, vCkP.y);",
    "  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.78, 0.86, 0.66), smoothstep(0.55, 0.8, t2.b) * cw.y);",
    "#elif defined(CK_ROCK)",
    "  vec4 t1 = ckTri(vCkP / 95.0, cw); vec4 t2 = ckTri(vCkP / 470.0 + 0.21, cw); vec4 t3 = ckTri(vCkP / 23.0 + 0.6, cw);",
    "  float strata = 0.5 + 0.5 * sin(vCkP.y * 0.085 + t2.b * 7.0);",
    "  diffuseColor.rgb *= (0.5 + 0.62 * t1.b) * (0.72 + 0.4 * t2.b) * (0.84 + 0.22 * strata) * (0.85 + 0.3 * t3.b);",
    "  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.8, 0.9, 0.7), smoothstep(0.6, 0.85, cw.y) * 0.6);",
    "#elif defined(CK_ICE)",
    "  float fr = 1.0 - abs(dot(cn, normalize(cameraPosition - vCkW)));",
    "  vec4 t2 = ckTri(vCkP / 260.0 + 0.13, cw);",
    "  diffuseColor.rgb *= mix(vec3(0.5, 0.7, 0.95), vec3(1.12, 1.15, 1.18), smoothstep(0.0, 1300.0, vCkP.y)) * (0.82 + 0.36 * t2.b);",
    "  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.97, 1.0), fr * 0.55);",
    "#endif",
    "}"
  ].join("\n");
  const EMIT = [
    "#include <emissivemap_fragment>",
    "#if defined(CK_LAVA)",
    "  { float n = rjFbm(vec2(vCkP.x * 0.012 + vCkP.y * 0.008, vCkP.z * 0.012 - vCkP.y * 0.008) + vec2(0.0, -ckTime * 0.08));",
    "    float hot = smoothstep(0.35, 0.75, n);",
    "    diffuseColor.rgb = mix(vec3(0.05, 0.03, 0.025), diffuseColor.rgb, 0.2);",
    "    totalEmissiveRadiance = vec3(2.4, 0.62, 0.1) * (0.25 + 1.3 * hot); }",
    "#elif defined(CK_WATER)",
    "  { float fall = 1.0 - abs(normalize(vCkN).y);",
    "    float across = dot(vCkP.xz, normalize(vec2(-vCkN.z, vCkN.x) + 1e-5)); // metres across a falling sheet",
    "    vec2 fp = fall > 0.5 ? vec2(across * 0.17, vCkP.y * 0.009 + ckTime * 1.5) : vCkP.xz * 0.035 + vec2(ckTime * 0.05, ckTime * 0.03);",
    "    vec2 fq = fall > 0.5 ? vec2(across * 0.055, vCkP.y * 0.022 + ckTime * 1.9) : vCkP.zx * 0.011 - vec2(ckTime * 0.02, 0.0);",
    "    float foam = smoothstep(0.45, 0.9, rjVN(fp) * 0.6 + rjVN(fq) * 0.5) * (0.25 + 0.75 * fall);",
    "    if (fall > 0.5) { foam = smoothstep(0.3, 0.85, rjVN(fp) * 0.65 + rjVN(fq) * 0.4); diffuseColor.rgb *= vec3(0.3, 0.42, 0.5); }",
    "    diffuseColor.rgb = mix(diffuseColor.rgb, fall > 0.5 ? vec3(0.62, 0.68, 0.72) : vec3(0.9, 0.95, 1.0), foam);",
    "    totalEmissiveRadiance += vec3(0.08) * foam * (1.0 - ckNight); }",
    "#elif defined(CK_ICE)",
    "  totalEmissiveRadiance += vec3(0.25, 0.65, 1.0) * ckNight * 0.35 * (0.6 + 0.4 * sin(vCkP.y * 0.02 + ckTime * 0.7));",
    "#elif defined(CK_WIN)",
    "#ifdef USE_COLOR",
    "  totalEmissiveRadiance *= vColor.g;",
    "#endif",
    "#endif"
  ].join("\n");
  function surf(kind, params) {
    const m = new THREE.MeshStandardMaterial(Object.assign({ vertexColors: kind !== "win", roughness: 0.9, metalness: 0 }, params));
    const defs = "#define CK_" + kind.toUpperCase() + "\n";
    m.onBeforeCompile = (sh) => {
      sh.uniforms.ckTex = { value: K.tex }; sh.uniforms.ckTime = K.timeU; sh.uniforms.ckNight = K.nightU;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", VERT_HEAD).replace("#include <project_vertex>", VERT_BODY);
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", FRAG_HEAD(defs)).replace("#include <color_fragment>", SURFACE).replace("#include <emissivemap_fragment>", EMIT);
      if (RJ.world.addCloudShadows && kind !== "win") RJ.world.addCloudShadows(sh, "vCkW");
    };
    m.customProgramCacheKey = () => "rj-ck-" + kind;
    return m;
  }
  function flagMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.ckTime = K.timeU;
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\nuniform float ckTime; attribute vec3 ckF; attribute vec3 ckFN;")
        .replace("#include <begin_vertex>", [
          "#include <begin_vertex>",
          "float cku = ckF.x; float ckw = sin(cku * 7.0 - ckTime * 3.4 + ckF.y) * 0.7 + sin(cku * 13.0 - ckTime * 5.3 + ckF.y * 1.7) * 0.3;",
          "transformed += ckFN * ckw * cku * ckF.z;",
          "transformed.y -= cku * cku * ckF.z * 0.35;"
        ].join("\n"));
    };
    m.customProgramCacheKey = () => "rj-ck-flag";
    return m;
  }
  K.mats = null;
  K.materials = function () {
    if (K.mats) return K.mats;
    K.tex = makeTexture();
    const M = (K.mats = {
      stone: surf("stone", { roughness: 0.92 }),
      rock: surf("rock", { roughness: 0.95 }),
      roof: surf("roof", { roughness: 0.6, metalness: 0.05 }),
      trim: surf("trim", { roughness: 0.38, metalness: 0.65 }),
      plain: surf("plain", { roughness: 0.85 }),
      ice: surf("ice", { roughness: 0.18, metalness: 0.25, flatShading: true }),
      water: surf("water", { roughness: 0.12, metalness: 0.1, side: THREE.DoubleSide }),
      lava: surf("lava", { roughness: 1, side: THREE.DoubleSide }),
      win: surf("win", { color: 0x1a1510, roughness: 0.5, emissive: 0xffa24c, emissiveIntensity: 0.05 }),
      flag: flagMaterial(),
      fire: new THREE.MeshBasicMaterial({ color: 0x000000, vertexColors: true }),
      bird: new THREE.MeshBasicMaterial({ color: 0x1c1b1d, side: THREE.DoubleSide }),
      beam: new THREE.MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })
    });
    return M;
  };
  /** Far-horizon material (one per castle: own fog blend and brightness). Baked shading lives in the vertex colours. */
  K.farMaterial = function (glow) {
    const U = { ckFogCol: { value: new THREE.Color() }, ckFogK: { value: 0 }, ckBright: { value: 1 } };
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 ckFogCol; uniform float ckFogK; uniform float ckBright;")
        .replace("#include <dithering_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb * ckBright, ckFogCol, ckFogK);\n#include <dithering_fragment>");
    };
    m.customProgramCacheKey = () => "rj-ck-far";
    m.userData.U = U; m.userData.glow = !!glow;
    return m;
  };

  /* ======================= the builder ======================= */
  const CELL = 800;
  const _c = new THREE.Color();
  function col(hex, jit, rnd) {
    _c.setHex(hex).multiplyScalar(0.72); // the game's lit world sits around 0.2–0.35 mean albedo: keep masonry in that range
    if (jit) { const j = 1 + (rnd() - 0.5) * 2 * jit; _c.r *= j; _c.g *= j * (1 + (rnd() - 0.5) * jit * 0.3); _c.b *= j; }
    return [_c.r, _c.g, _c.b];
  }

  /* geometry buffers: growable typed arrays (far less garbage than plain arrays, so no collector pauses later) */
  function newBuf(mat) { return { mat, p: new Float32Array(3072), n: new Float32Array(3072), c: new Float32Array(3072), nv: 0, i: new Uint32Array(3072), ni: 0, f: null, fn: null }; }
  function vtx(b, x, y, z, nx, ny, nz, c) {
    if (b.nv * 3 + 3 > b.p.length) for (const key of ["p", "n", "c", "f", "fn"]) if (b[key]) { const a = new Float32Array(b[key].length * 2); a.set(b[key]); b[key] = a; }
    const o = b.nv * 3;
    b.p[o] = x; b.p[o + 1] = y; b.p[o + 2] = z; b.n[o] = nx; b.n[o + 1] = ny; b.n[o + 2] = nz; b.c[o] = c[0]; b.c[o + 1] = c[1]; b.c[o + 2] = c[2];
    return b.nv++;
  }
  function tri(b, a, c, d) {
    if (b.ni + 3 > b.i.length) { const x = new Uint32Array(b.i.length * 2); x.set(b.i); b.i = x; }
    b.i[b.ni++] = a; b.i[b.ni++] = c; b.i[b.ni++] = d;
  }
  K.create = function (opts) {
    const lod = opts.lod || 0, far = lod >= 2;
    const rnd = RJ.world.gen.mulberry32(opts.seed >>> 0); // the design's own stream: identical at every level of detail
    const drnd = RJ.world.gen.mulberry32((opts.seed ^ 0x5bd1e995) >>> 0); // colour jitter and detail choices
    const buckets = new Map();
    const k = {
      lod, far, rnd, R: opts.R,
      merlons: [], wins: [], fires: [], birds: [], extras: [],
      prims: [], lintels: [], gates: [],
      color: 0x999999, jit: 0.06, mat: "stone", float: false, solid: true
    };
    const bucket = (mat, x, z) => {
      const key = far ? mat : mat + "|" + Math.floor(x / CELL) + "," + Math.floor(z / CELL);
      let b = buckets.get(key);
      if (!b) { b = newBuf(mat); buckets.set(key, b); }
      return b;
    };
    k.rand = (a, b) => a + (b - a) * rnd();
    k.pick = (arr) => arr[Math.floor(rnd() * arr.length) % arr.length];
    /** Set the current material and colour (hex) for the next primitives. */
    k.use = (mat, color, jit) => { k.mat = mat; if (color != null) k.color = color; k.jit = jit != null ? jit : 0.06; return k; };
    k.small = (size) => far && size < 30;

    /* ---- low-level emitters ---- */
    // flat polygon (convex, CCW seen from the front), own normal
    function face(b, pts, c) {
      const a = pts[0], b1 = pts[1], c1 = pts[2];
      let nx = (b1[1] - a[1]) * (c1[2] - a[2]) - (b1[2] - a[2]) * (c1[1] - a[1]);
      let ny = (b1[2] - a[2]) * (c1[0] - a[0]) - (b1[0] - a[0]) * (c1[2] - a[2]);
      let nz = (b1[0] - a[0]) * (c1[1] - a[1]) - (b1[1] - a[1]) * (c1[0] - a[0]);
      const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
      const v0 = b.nv;
      for (const p of pts) vtx(b, p[0], p[1], p[2], nx, ny, nz, c);
      for (let i = 1; i < pts.length - 1; i++) tri(b, v0, v0 + i, v0 + i + 1);
    }
    k.face = (pts, mat) => { const b = bucket(mat || k.mat, pts[0][0], pts[0][2]); face(b, pts, col(k.color, k.jit, drnd)); };
    const rotP = (cx, cz, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (u, v) => [cx + u * c + v * s, cz - u * s + v * c]; };

    /**
     * Lathe: revolve a profile [[r, y], ...] (bottom to top, y relative to y0) round (cx, cz).
     * o: sides, rot, sx / sz (ellipse / rectangle stretch), smooth, cap (top), base (bottom), col (collision: true / false / "cone")
     */
    k.lathe = function (cx, cz, y0, prof, o = {}) {
      let sides = o.sides || 16;
      const maxR = Math.max(...prof.map((q) => q[0])) * Math.max(o.sx || 1, o.sz || 1), hgt = prof[prof.length - 1][1] - prof[0][1];
      if (k.small(Math.max(maxR * 2, hgt))) return;
      if (far) sides = Math.min(sides, sides > 8 ? 8 : sides);
      const rot = o.rot || 0, sx = o.sx || 1, sz = o.sz || 1, smooth = o.smooth != null ? o.smooth : sides > 8;
      const b = bucket(o.mat || k.mat, cx, cz), c = col(o.color != null ? o.color : k.color, k.jit, drnd);
      const P = (r, a, y) => [cx + Math.cos(a) * r * sx, y0 + y, cz + Math.sin(a) * r * sz];
      for (let j = 0; j < prof.length - 1; j++) {
        const [r0, y1a] = prof[j], [r1, y1b] = prof[j + 1];
        if (r0 <= 0 && r1 <= 0) continue;
        if (smooth) {
          const dr = r1 - r0, dy = y1b - y1a, L = Math.hypot(dr, dy) || 1, nr = dy / L, ny = -dr / L;
          const v0 = b.nv;
          for (let kk = 0; kk <= sides; kk++) {
            const a = rot + (kk / sides) * TAU, ca = Math.cos(a), sa = Math.sin(a);
            let nx = ca * nr / sx, nz = sa * nr / sz; const nl = Math.hypot(nx, ny, nz) || 1;
            for (const [r, y] of [[r0, y1a], [r1, y1b]]) { const p = P(r, a, y); vtx(b, p[0], p[1], p[2], nx / nl, ny / nl, nz / nl, c); }
          }
          for (let kk = 0; kk < sides; kk++) { const a0 = v0 + kk * 2, a1 = a0 + 2; tri(b, a0, a0 + 1, a1 + 1); tri(b, a0, a1 + 1, a1); }
        } else {
          for (let kk = 0; kk < sides; kk++) {
            const a0 = rot + (kk / sides) * TAU, a1 = rot + ((kk + 1) / sides) * TAU;
            const p00 = P(r0, a0, y1a), p10 = P(r0, a1, y1a), p01 = P(r1, a0, y1b), p11 = P(r1, a1, y1b);
            if (r1 <= 0) face(b, [p00, p01, p10], c); else if (r0 <= 0) face(b, [p00, p01, p11], c); else face(b, [p00, p01, p11, p10], c);
          }
        }
      }
      const top = prof[prof.length - 1], bot = prof[0];
      if (o.cap !== false && top[0] > 0) { const pts = []; for (let kk = sides; kk > 0; kk--) pts.push(P(top[0], rot + (kk / sides) * TAU, top[1])); face(b, pts, c); }
      if (o.base && bot[0] > 0) { const pts = []; for (let kk = 0; kk < sides; kk++) pts.push(P(bot[0], rot + (kk / sides) * TAU, bot[1])); face(b, pts, c); }
      if (o.col !== false && k.solid) k.prims.push({ t: "lathe", x: cx, z: cz, s: Math.max(sx, sz), sides: !k.float && sides <= 8 ? sides : 0, rot, sx, sz, y0, prof, float: k.float, bot: y0 + bot[1] });
    };
    /** Straight prism / frustum on an n-gon: tower drums, plinths, spires. */
    k.prism = (cx, cz, y0, y1, r0, r1, o = {}) => k.lathe(cx, cz, y0, [[r0, 0], [r1 == null ? r0 : r1, y1 - y0]], o);
    /** Extrude a convex polygon (local u, v round (cx, cz), turned by rot) from y0 to y1; top scaled by taper. */
    k.extrude = function (cx, cz, rot, poly, y0, y1, o = {}) {
      const ext = Math.max(...poly.map((p) => Math.hypot(p[0], p[1]))) * 2;
      if (k.small(Math.max(ext, Math.abs(y1 - y0)))) return;
      const tp = o.taper != null ? o.taper : 1, T = rotP(cx, cz, rot), b = bucket(o.mat || k.mat, cx, cz), c = col(o.color != null ? o.color : k.color, k.jit, drnd);
      const lo = poly.map(([u, v]) => { const [x, z] = T(u, v); return [x, y0, z]; });
      const hi = poly.map(([u, v]) => { const [x, z] = T(u * tp, v * tp); return [x, y1, z]; });
      const n = poly.length;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(b, [lo[i], hi[i], hi[j], lo[j]], c); }
      if (o.cap !== false) face(b, hi.slice().reverse(), c);
      if (o.base) face(b, lo, c);
      if (o.col !== false && k.solid) k.prims.push({ t: "poly", pts: hi.map((p) => [p[0], p[2]]), top: y1, float: k.float, bot: y0 });
    };
    /** Box w (local x) by d (local z); bevel chamfers the vertical edges. */
    k.box = function (cx, cz, y0, y1, w, d, rot = 0, o = {}) {
      const hw = w / 2, hd = d / 2, bv = Math.min(o.bevel || 0, hw * 0.4, hd * 0.4);
      const poly = bv > 0 && !far ? [[hw - bv, -hd], [hw, -hd + bv], [hw, hd - bv], [hw - bv, hd], [-hw + bv, hd], [-hw, hd - bv], [-hw, -hd + bv], [-hw + bv, -hd]] : [[hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]];
      k.extrude(cx, cz, rot, poly, y0, y1, o);
    };
    /** Gable roof along the local z axis: width w, length L, rise h, from y. */
    k.gable = function (cx, cz, y, w, L, h, rot = 0, o = {}) {
      if (k.small(Math.max(w, L))) return;
      const T = rotP(cx, cz, rot), b = bucket(o.mat || "roof", cx, cz), c = col(o.color != null ? o.color : k.color, k.jit, drnd);
      const a = -w / 2, e = w / 2, z0 = -L / 2, z1 = L / 2;
      const P = (u, yy, v) => { const [x, z] = T(u, v); return [x, y + yy, z]; };
      face(b, [P(a, 0, z1), P(e, 0, z1), P(0, h, z1)], c);
      face(b, [P(e, 0, z0), P(a, 0, z0), P(0, h, z0)], c);
      face(b, [P(e, 0, z1), P(e, 0, z0), P(0, h, z0), P(0, h, z1)], c);
      face(b, [P(a, 0, z0), P(a, 0, z1), P(0, h, z1), P(0, h, z0)], c);
      if (k.solid && o.col !== false) k.prims.push({ t: "gable", x: cx, z: cz, rot, hw: w / 2, hl: L / 2, y, h, float: k.float, bot: y });
    };
    /** Any three.js geometry, transformed by a Matrix4 (tilted crystals, flying buttress arms, chain links…). */
    k.geo = function (g, m4, o = {}) {
      const size = g.boundingSphere ? g.boundingSphere.radius * 2 : (g.computeBoundingSphere(), g.boundingSphere.radius * 2);
      if (k.small(size * (o.scale || 1))) { g.dispose(); return; }
      if (g.index) g = g.toNonIndexed();
      g.applyMatrix4(m4); if (o.flat !== false) g.computeVertexNormals();
      const P = g.attributes.position.array, N = g.attributes.normal.array, e = new THREE.Vector3().setFromMatrixPosition(m4);
      const b = bucket(o.mat || k.mat, e.x, e.z), c = col(o.color != null ? o.color : k.color, k.jit, drnd), v0 = b.nv;
      for (let i = 0; i < P.length; i += 3) vtx(b, P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2], c);
      for (let i = 0; i < P.length / 3; i += 3) tri(b, v0 + i, v0 + i + 1, v0 + i + 2);
      g.dispose();
    };
    /** Courtyard / terrace floor: a flat disc or polygon at y (collision included). */
    k.floor = (cx, cz, y, r, o = {}) => k.lathe(cx, cz, y - (o.th || 4), [[r, 0], [r, o.th || 4]], Object.assign({ sides: o.sides || 24, smooth: false }, o));

    /* ---- instanced detail ---- */
    k.merlon = (x, y, z, rot, w, h, d, color) => { if (!far) k.merlons.push(x, y, z, rot, w, h, d, ...col(color != null ? color : k.color, 0.05, drnd)); };
    /** Window on a wall face (x, y = sill, z just outside the face, rot = the face's outward yaw); lit: chance of glowing at night. */
    k.win = (x, y, z, rot, w, h, lit = 0.7) => { if (!far || (drnd() < 0.3 && lit > 0)) k.wins.push(x, y, z, rot, w * (far ? 1.6 : 1), h * (far ? 1.3 : 1), lit > 0 && drnd() < lit ? 0.6 + drnd() * 0.6 : 0); };
    k.fire = (x, y, z, s) => { if (!far) k.fires.push(x, y, z, s); };
    k.birdFlock = (x, y, z, r, n) => { if (!far) k.birds.push({ x, y, z, r, n }); };
    /** Flag on a pole: pole height ph from y, cloth w x h, facing yaw rot. */
    k.flag = function (x, y, z, ph, w, h, rot, color) {
      if (far) return;
      k.lathe(x, z, y, [[ph * 0.012, 0], [ph * 0.008, ph]], { sides: 6, mat: "trim", color: 0x8a7a55, col: false });
      cloth(x, y + ph - h * 0.05, z, w, h, rot, color, 1, h * 0.22);
    };
    /** Hanging banner on a wall: top at y, outward yaw rot. */
    k.banner = (x, y, z, w, h, rot, color) => { if (!far) cloth(x, y, z, w, h, rot, color, 0, w * 0.05); };
    function cloth(x, y, z, w, h, rot, color, isFlag, amp) {
      const b = bucket("flag", x, z); if (!b.f) { b.f = new Float32Array(b.p.length); b.fn = new Float32Array(b.p.length); }
      const c = col(color, 0.05, drnd), NU = 8, NV = 3, ca = Math.cos(rot), sa = Math.sin(rot), ph = drnd() * 6;
      // flag: cloth runs along the rotated x axis from the pole; banner: hangs down from y, facing the rotated +z
      const nx = sa, nz = ca;
      const v0 = b.nv;
      for (let j = 0; j <= NV; j++) for (let i = 0; i <= NU; i++) {
        const u = i / NU, v = j / NV;
        let px, py, pz, fu;
        if (isFlag) { px = x + ca * u * w; pz = z - sa * u * w; py = y - v * h; fu = u; }
        else { px = x + ca * (u - 0.5) * w; pz = z - sa * (u - 0.5) * w; py = y - v * h; fu = v; }
        const vi = vtx(b, px, py, pz, nx, 0, nz, c);
        b.f[vi * 3] = fu; b.f[vi * 3 + 1] = ph + u * 0.5; b.f[vi * 3 + 2] = amp; b.fn[vi * 3] = nx; b.fn[vi * 3 + 2] = nz;
      }
      for (let j = 0; j < NV; j++) for (let i = 0; i < NU; i++) { const a = v0 + j * (NU + 1) + i; tri(b, a, a + NU + 1, a + 1); tri(b, a + 1, a + NU + 1, a + NU + 2); }
    }

    /* ---- composite parts ---- */
    /** Merlons along a line from a to b on top of a wall at y; off: offsets across the wall (both edges). */
    k.crenels = function (ax, az, bx, bz, y, off, mw, color) {
      if (far) return;
      const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, rot = Math.atan2(ux, uz);
      const step = mw * 2, n = Math.floor((L - mw) / step);
      const start = (L - n * step) / 2;
      for (let i = 0; i <= n; i++) { const t = start + i * step; for (const s of off) k.merlon(ax + ux * t + uz * s, y, az + uz * t - ux * s, rot, mw * 0.45, mw * 1.1, mw, color); }
    };
    /**
     * Curtain wall from a to b: height h from y0, thickness th. o: merlons (size), batter (base thickening), slits, walk
     * (torches along the walk), band (string course), color
     */
    k.wall = function (ax, az, bx, bz, y0, h, th, o = {}) {
      const L = Math.hypot(bx - ax, bz - az); if (L < 1) return;
      const cx = (ax + bx) / 2, cz = (az + bz) / 2, rot = Math.atan2(bx - ax, bz - az), y1 = y0 + h;
      const ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz, nz = -ux; // the wall's right-hand normal
      if (o.batter) k.box(cx, cz, y0 - 40, y0 + h * 0.3, th * (1 + o.batter), L + th * o.batter, rot, { taper: 1, col: false });
      k.box(cx, cz, y0 - 40, y1, th, L, rot, { col: false });
      if (k.solid) k.prims.push({ t: "seg", ax, az, bx, bz, ht: th / 2 + 1, top: y1 + (o.merlons ? o.merlons * 1.1 : 0), float: k.float, bot: y0 - 40 });
      if (far) return;
      const mw = o.merlons || Math.max(3, th * 0.28);
      // string course: a thin projecting band under the parapet
      if (o.band !== false) k.box(cx, cz, y1 - mw * 0.9, y1 - mw * 0.3, th + mw * 0.6, L, rot, { col: false });
      if (o.merlons !== 0) k.crenels(ax, az, bx, bz, y1, [th / 2 - mw * 0.25, -(th / 2 - mw * 0.25)], mw, o.mcolor);
      if (o.slits !== false) {
        const sp = Math.max(18, h * 0.35), rows = Math.max(1, Math.floor(h / (sp * 1.6)));
        for (let t = sp; t < L - sp * 0.5; t += sp) for (let r = 0; r < rows; r++) {
          const y = y0 + h * (0.3 + 0.45 * (r / Math.max(1, rows))) , px = ax + ux * t, pz = az + uz * t;
          for (const s of [1, -1]) k.win(px + nx * s * (th / 2 + 0.6), y, pz + nz * s * (th / 2 + 0.6), Math.atan2(nx * s, nz * s), mw * 0.35, mw * 1.6, o.lit || 0.12);
        }
      }
      if (o.walk !== false) { const step = o.torchStep || 140; for (let t = step / 2; t < L; t += step) k.fire(ax + ux * t, y1 + mw * 0.9, az + uz * t, mw * 0.55); }
    };
    /** A closed ring of walls through points (with towers at the corners via tower()). */
    k.ringPts = (cx, cz, r, n, rot = 0, jitter = 0) => { const p = []; for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU, rr = r * (1 + (rnd() - 0.5) * jitter); p.push([cx + Math.sin(a) * rr, cz + Math.cos(a) * rr]); } return p; };
    /**
     * Tower: round (sides >= 10) or polygonal drum, radius r, from y0 up h. o: roof ("cone", "spire", "onion", "dome",
     * "pagoda", "flat", "none"), roofH, roofColor, color, batter, corbel, merlons, windows (rows), flag (colour), taper, sides, rot
     */
    k.tower = function (x, z, y0, r, h, o = {}) {
      const sides = o.sides || 16, rot = o.rot || 0, y1 = y0 + h, tp = o.taper || 1;
      if (o.batter) k.lathe(x, z, y0 - 40, [[r * (1 + o.batter), 0], [r * (1 + o.batter * 0.25), 40 + h * 0.22], [r, 40 + h * 0.3]], { sides, rot, cap: false, col: false });
      k.lathe(x, z, y0 - 40, [[r, 0], [r * tp, h + 40]], { sides, rot, cap: o.roof === "flat" || o.roof === "none" || !o.roof });
      const rt = r * tp;
      let top = y1;
      if (o.corbel !== false) {
        // machicolated gallery: a wider band near the top with merlons on it
        const cr = rt * 1.16, ch = Math.max(6, rt * 0.22);
        k.lathe(x, z, y1 - ch * 1.6, [[rt, 0], [cr, ch * 0.7], [cr, ch * 1.6]], { sides, rot, cap: true, col: false });
        if (!far && o.merlons !== 0) { const mw = Math.max(3, rt * 0.16), n = Math.max(6, Math.floor((TAU * cr) / (mw * 2))); for (let i = 0; i < n; i++) { const a = rot + (i / n) * TAU; k.merlon(x + Math.cos(a) * (cr - mw * 0.3), y1, z + Math.sin(a) * (cr - mw * 0.3), -a, mw * 0.5, mw * 1.1, mw); } }
      }
      const roofR = rt * (o.roofOver || 1.12), rh = o.roofH || rt * 2.6, rc = o.roofColor != null ? o.roofColor : 0x3c4a5c, rm = o.roofMat || "roof";
      if (o.roof === "cone" || o.roof === "spire") {
        const prof = o.roof === "spire" ? [[roofR, 0], [roofR * 0.55, rh * 0.22], [roofR * 0.22, rh * 0.7], [0, rh]] : [[roofR, 0], [roofR * 0.78, rh * 0.12], [0, rh]];
        k.lathe(x, z, y1, prof, { sides, rot, mat: rm, color: rc, smooth: sides > 8 });
        top = y1 + rh;
      } else if (o.roof === "onion") {
        const R0 = rt * 0.95;
        k.lathe(x, z, y1, [[R0 * 0.8, 0], [R0 * 1.12, rh * 0.18], [R0 * 1.18, rh * 0.32], [R0 * 0.95, rh * 0.5], [R0 * 0.45, rh * 0.68], [R0 * 0.12, rh * 0.84], [0.01, rh]], { sides: Math.max(sides, 12), rot, mat: rm, color: rc, smooth: true });
        top = y1 + rh;
      } else if (o.roof === "dome") {
        const prof = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; prof.push([rt * 1.02 * Math.cos(a) + 0.01, rh * Math.sin(a)]); }
        k.lathe(x, z, y1, prof, { sides: Math.max(sides, 12), rot, mat: rm, color: rc, smooth: true });
        top = y1 + rh;
      } else if (o.roof === "pagoda") {
        k.lathe(x, z, y1, [[rt * 1.55, 0], [rt * 1.25, rh * 0.18], [rt * 0.8, rh * 0.5], [rt * 0.3, rh * 0.85], [0.01, rh]], { sides: 4, rot: rot + Math.PI / 4, mat: rm, color: rc, smooth: false });
        top = y1 + rh;
      }
      if (o.finial !== false && (o.roof === "cone" || o.roof === "spire" || o.roof === "onion" || o.roof === "dome")) {
        const fh = Math.max(8, rh * 0.12);
        k.lathe(x, z, top - 2, [[fh * 0.12, 0], [fh * 0.05, fh]], { sides: 6, mat: "trim", color: 0xd8b04a, col: false });
        if (!far) k.lathe(x, z, top + fh * 0.6, [[0.01, 0], [fh * 0.14, fh * 0.12], [0.01, fh * 0.24]], { sides: 6, mat: "trim", color: 0xd8b04a, col: false });
        top += fh;
      }
      // windows spiralling up the drum
      const rows = o.windows != null ? o.windows : Math.max(1, Math.floor(h / Math.max(40, r * 1.6)) - 1);
      const wn = Math.max(3, Math.min(10, Math.round(TAU * r / 34)));
      for (let rr = 1; rr <= rows; rr++) {
        const y = y0 + (h * rr) / (rows + 1);
        const rad = r + (rt - r) * ((y - y0) / h) + 0.6;
        for (let i = 0; i < wn; i++) { const a = rot + ((i + rr * 0.5) / wn) * TAU; k.win(x + Math.cos(a) * rad, y, z + Math.sin(a) * rad, Math.atan2(Math.cos(a), Math.sin(a)), Math.max(3, r * 0.12), Math.max(6, r * 0.3), o.lit != null ? o.lit : 0.55); }
      }
      if (o.flag != null) k.flag(x, top, z, Math.max(24, rt * 1.1), Math.max(18, rt * 1.0), Math.max(11, rt * 0.6), o.flagRot || 0.6, o.flag);
      if (o.fire) k.fire(x, y1 + 6, z, Math.max(3, rt * 0.2));
      // collision: the drum's top and its roof as a cone
      if (k.solid && o.roof && o.roof !== "flat" && o.roof !== "none") k.prims.push({ t: "lathe", x, z, s: 1, y0: y1, prof: [[roofR * (o.roof === "pagoda" ? 1.55 : 1), 0], [0, top - y1]], float: k.float, bot: y1 });
      return top;
    };
    /**
     * Gate: an arched opening (w wide, spring height hs, arch on top) through a wall of thickness th whose top is at
     * y0 + hw, centred on (cx, cz), facing yaw rot (the passage runs along the rotated z axis). Collision: the piers are
     * solid, the arch and everything above it is a solid lintel, the opening stays clear for jets.
     */
    k.gate = function (cx, cz, y0, rot, w, hs, th, hTop, o = {}) {
      const T = rotP(cx, cz, rot), hw = w / 2, ar = hw, pier = o.pier || w * 0.35, yTop = y0 + hTop, mat = o.mat || k.mat;
      const c = col(k.color, k.jit, drnd);
      // piers
      for (const s of [-1, 1]) { const [px, pz] = T(s * (hw + pier / 2), 0); k.box(px, pz, y0 - 40, yTop, pier, th, rot, { col: false }); if (k.solid) k.prims.push({ t: "poly", pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => T(s * (hw + pier / 2) + u * pier / 2, v * th / 2)), top: yTop, float: k.float, bot: y0 }); }
      // the arch and spandrel wall above the opening: columns from the arch curve up to the top, both faces + soffit
      const N = far ? 4 : 14, b = bucket(mat, cx, cz);
      const P = (u, y, v) => { const [x, z] = T(u, v); return [x, y, z]; };
      const ys = y0 + hs;
      for (let i = 0; i < N; i++) {
        const a0 = Math.PI - (i / N) * Math.PI, a1 = Math.PI - ((i + 1) / N) * Math.PI;
        const u0 = Math.cos(a0) * ar, u1 = Math.cos(a1) * ar, y0a = ys + Math.sin(a0) * ar * (o.pointed ? 1.35 : 1), y1a = ys + Math.sin(a1) * ar * (o.pointed ? 1.35 : 1);
        face(b, [P(u0, y0a, th / 2), P(u1, y1a, th / 2), P(u1, yTop, th / 2), P(u0, yTop, th / 2)], c);
        face(b, [P(u1, y1a, -th / 2), P(u0, y0a, -th / 2), P(u0, yTop, -th / 2), P(u1, yTop, -th / 2)], c);
        face(b, [P(u0, y0a, -th / 2), P(u1, y1a, -th / 2), P(u1, y1a, th / 2), P(u0, y0a, th / 2)], c);
      }
      face(b, [P(-hw, yTop, th / 2), P(hw, yTop, th / 2), P(hw, yTop, -th / 2), P(-hw, yTop, -th / 2)], c);
      // a voussoir band framing the arch on the outer face
      if (!far) {
        const vb = bucket("trim", cx, cz), vc = col(o.trim != null ? o.trim : 0x6f6556, 0.04, drnd), t2 = Math.max(4, w * 0.08);
        for (let i = 0; i < N; i++) {
          const a0 = Math.PI - (i / N) * Math.PI, a1 = Math.PI - ((i + 1) / N) * Math.PI, k1 = o.pointed ? 1.35 : 1;
          const q = (a, r) => [Math.cos(a) * r, ys + Math.sin(a) * r * k1];
          const [ua, ya] = q(a0, ar), [ub, yb] = q(a1, ar), [uc, yc] = q(a1, ar + t2), [ud, yd] = q(a0, ar + t2);
          face(vb, [P(ua, ya, th / 2 + 1.5), P(ub, yb, th / 2 + 1.5), P(uc, yc, th / 2 + 1.5), P(ud, yd, th / 2 + 1.5)], vc);
        }
      }
      const low = ys + (o.pointed ? 0.35 : 0.25) * ar; // above this the opening narrows: count it as solid
      k.lintels.push({ x: cx, z: cz, c: Math.cos(rot), s: Math.sin(rot), hw: hw + pier, hd: th / 2 + 2, y0: low, y1: yTop + 8 });
      k.gates.push({ x: cx, z: cz, rot, hw: hw * 0.9, y0, y1: low, name: o.name || null });
      if (o.merlons !== false && !far) { const [ax, az] = T(-hw - pier, 0), [bx, bz] = T(hw + pier, 0); k.crenels(ax, az, bx, bz, yTop, [th / 2 - 2, -(th / 2 - 2)], o.merlons || Math.max(4, th * 0.25)); }
      if (o.torches !== false) for (const s of [-1, 1]) for (const v of [1, -1]) { const [fx, fz] = T(s * (hw + 4), v * (th / 2 + 6)); k.fire(fx, y0 + hs * 0.55, fz, Math.max(3, w * 0.035)); }
      return low;
    };
    /** Rock mass: an irregular lathe (crag, sea stack, mesa, island underside). prof [[r, y]...]; jag: radius noise. */
    k.rock = function (cx, cz, y0, prof, o = {}) {
      const rr = RJ.world.gen.mulberry32((rnd() * 4294967296) >>> 0), sides = far ? 9 : o.sides || 18, jag = o.jag != null ? o.jag : 0.12, rot = rr() * TAU;
      const b = bucket(o.mat || "rock", cx, cz), base = o.color != null ? o.color : 0x6c6560;
      const ring = [], ph = [];
      for (let kk = 0; kk < sides; kk++) ph.push(1 + (rr() - 0.5) * 2 * jag);
      for (let j = 0; j < prof.length; j++) {
        const [r, y] = prof[j], row = [];
        for (let kk = 0; kk < sides; kk++) {
          const a = rot + (kk / sides) * TAU, w = ph[kk] * (1 + (rr() - 0.5) * jag * 0.8), sx = o.sx || 1, sz = o.sz || 1;
          row.push([cx + Math.cos(a) * r * w * sx, y0 + y + (j > 0 && j < prof.length - 1 ? (rr() - 0.5) * jag * 60 : 0), cz + Math.sin(a) * r * w * sz]);
        }
        ring.push(row);
      }
      for (let j = 0; j < prof.length - 1; j++) for (let kk = 0; kk < sides; kk++) {
        const k2 = (kk + 1) % sides, c = col(base, 0.1, drnd);
        const p00 = ring[j][kk], p10 = ring[j][k2], p01 = ring[j + 1][kk], p11 = ring[j + 1][k2];
        face(b, [p00, p01, p11], c); face(b, [p00, p11, p10], c);
      }
      const top = ring[ring.length - 1], tc = col(o.topColor != null ? o.topColor : base, 0.06, drnd), last = prof[prof.length - 1];
      if (o.cap !== false && last[0] > 0) face(b, top.slice().reverse(), tc);
      const first = prof[0];
      if (o.base && first[0] > 0) face(b, ring[0].slice(), col(base, 0.06, drnd));
      if (o.col !== false && k.solid) k.prims.push({ t: "lathe", x: cx, z: cz, s: Math.max(o.sx || 1, o.sz || 1) * (1 + jag * (k.float ? 0.5 : 1)), edge: k.float ? null : ph, rot, sx: o.sx || 1, sz: o.sz || 1, y0, prof, float: k.float, bot: y0 + Math.min(...prof.map((q) => q[1])) });
    };
    /** Water or lava sheet: a strip of quads through points [[x, y, z], ...] (each pair = left/right edge). */
    k.strip = function (mat, rows, color) {
      const b = bucket(mat, rows[0][0][0], rows[0][0][2]), c = col(color, 0.02, drnd);
      for (let i = 0; i < rows.length - 1; i++) face(b, [rows[i][0], rows[i + 1][0], rows[i + 1][1], rows[i][1]], c);
    };
    /** Flat annulus (moat, lava ring) at y between r0 and r1. */
    k.annulus = function (mat, cx, cz, y, r0, r1, color, n = 48) {
      const b = bucket(mat, cx, cz), c = col(color, 0.02, drnd); if (far) n = 16;
      for (let i = 0; i < n; i++) {
        const a0 = (i / n) * TAU, a1 = ((i + 1) / n) * TAU;
        const P = (r, a) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
        face(b, [P(r0, a0), P(r0, a1), P(r1, a1), P(r1, a0)], c);
      }
    };
    /** Stairway from (x0, z0, y0) up to (x1, z1, y1), width w: steps as boxes. */
    k.stairs = function (x0, z0, y0, x1, z1, y1, w, n) {
      if (far) return;
      const L = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(x1 - x0, z1 - z0);
      n = n || Math.max(4, Math.min(40, Math.round((y1 - y0) / 12)));
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; k.box(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, y0 - 10, y0 + (y1 - y0) * ((i + 1) / n), w, L / n + 0.5, rot, { col: false }); }
    };
    /** Arched bridge / viaduct deck from a to b at deck height y over ground gy: arches between piers are flyable gates. */
    k.bridge = function (ax, az, bx, bz, gy, y, w, spans, o = {}) {
      const L = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
      const sp = L / spans, pierW = Math.min(sp * 0.22, 60), deck = Math.max(10, w * 0.25);
      // the deck rides on a spandrel wall pierced by one arch per span
      for (let i = 0; i < spans; i++) {
        const t = (i + 0.5) / spans, cx = ax + (bx - ax) * t, cz = az + (bz - az) * t;
        const clear = y - deck - gy, ow = sp - pierW, hs = Math.max(20, clear - ow * 0.5);
        k.gate(cx, cz, gy, rot + Math.PI / 2, ow, hs, w, y - gy, { pier: pierW / 2, merlons: false, torches: false, name: o.name });
      }
      // parapets and the walkway top
      if (!far) for (const s of [-1, 1]) k.crenels(ax + uz * s * w * 0.45, az - ux * s * w * 0.45, bx + uz * s * w * 0.45, bz - ux * s * w * 0.45, y, [0], Math.max(3, w * 0.12));
      if (o.lamps !== false) for (let t = 0.05; t < 1; t += 0.1) for (const s of [-1, 1]) k.fire(ax + (bx - ax) * t + uz * s * w * 0.45, y + 8, az + (bz - az) * t - ux * s * w * 0.45, Math.max(2.5, w * 0.06));
    };
    /** A custom animated object, added to the detail group with its own per-frame update(dt, t, night). */
    k.extra = (obj, update, keepFar) => { if (!far || keepFar) k.extras.push({ obj, update }); };

    /* ======================= finishing ======================= */
    /** Generator: turns the collected buckets into meshes. Yields between heavy steps. */
    k.finish = function* (into) {
      const M = K.materials(), out = { meshes: [], detail: [], farMats: [] };
      const farBase = far ? K.farMaterial(false) : null, farGlow = far ? K.farMaterial(true) : null;
      if (far) out.farMats.push(farBase, farGlow);
      const L = new THREE.Vector3(0.45, 0.8, 0.38).normalize();
      for (const b of buckets.values()) {
        if (!b.ni) continue;
        const nv = b.nv, g = new THREE.BufferGeometry();
        const pos = b.p.slice(0, nv * 3), nor = b.n.slice(0, nv * 3), cl = b.c.slice(0, nv * 3);
        if (far) {
          const glow = b.mat === "lava" || b.mat === "water";
          for (let i = 0; i < nv; i++) {
            const sh = glow ? (b.mat === "lava" ? 2.2 : 1) : 0.42 + 0.58 * Math.max(0, nor[i * 3] * L.x + nor[i * 3 + 1] * L.y + nor[i * 3 + 2] * L.z) + 0.08 * nor[i * 3 + 1];
            cl[i * 3] *= sh; cl[i * 3 + 1] *= sh * (b.mat === "lava" ? 0.55 : 1); cl[i * 3 + 2] *= sh * (b.mat === "lava" ? 0.3 : 1);
          }
        }
        g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
        g.setAttribute("color", new THREE.BufferAttribute(cl, 3));
        if (b.f) { g.setAttribute("ckF", new THREE.BufferAttribute(b.f.slice(0, nv * 3), 3)); g.setAttribute("ckFN", new THREE.BufferAttribute(b.fn.slice(0, nv * 3), 3)); }
        g.setIndex(new THREE.BufferAttribute(nv > 65535 ? b.i.slice(0, b.ni) : Uint16Array.from(b.i.subarray(0, b.ni)), 1));
        g.computeBoundingSphere();
        const mat = far ? (b.mat === "lava" ? farGlow : farBase) : M[b.mat] || M.stone;
        const mesh = new THREE.Mesh(g, mat);
        mesh.matrixAutoUpdate = false;
        if (!far) { mesh.castShadow = b.mat !== "flag" && b.mat !== "water" && b.mat !== "lava"; mesh.receiveShadow = true; }
        (b.mat === "flag" ? out.detail : out.meshes).push(mesh);
        b.p = b.n = b.c = b.i = b.f = b.fn = null;
        yield;
      }
      buckets.clear();
      // windows (lod 0: arched panes; far: glowing quads in their own unlit mesh)
      if (k.wins.length) {
        const n = k.wins.length / 7;
        if (far) {
          const b = newBuf("win");
          for (let i = 0; i < n; i++) {
            const o = i * 7, lit = k.wins[o + 6]; if (!lit) continue;
            const x = k.wins[o], y = k.wins[o + 1], z = k.wins[o + 2], r = k.wins[o + 3], w = k.wins[o + 4] / 2, h = k.wins[o + 5], ca = Math.cos(r), sa = Math.sin(r);
            face(b, [[x - ca * w, y, z + sa * w], [x + ca * w, y, z - sa * w], [x + ca * w, y + h, z - sa * w], [x - ca * w, y + h, z + sa * w]], [1, 0.62, 0.28]);
          }
          if (b.ni) {
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.BufferAttribute(b.p.slice(0, b.nv * 3), 3)); g.setIndex(new THREE.BufferAttribute(b.i.slice(0, b.ni), 1)); g.computeBoundingSphere();
            const wm = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, side: THREE.DoubleSide });
            const mesh = new THREE.Mesh(g, wm); mesh.matrixAutoUpdate = false; out.meshes.push(mesh); out.farWin = wm;
          }
        } else {
          const im = new THREE.InstancedMesh(K.winGeo(), M.win, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
          const ic = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) {
            const o = i * 7; q.setFromAxisAngle(Y, k.wins[o + 3]); p.set(k.wins[o], k.wins[o + 1], k.wins[o + 2]); s.set(k.wins[o + 4], k.wins[o + 5], 1);
            m4.compose(p, q, s); im.setMatrixAt(i, m4);
            const lit = k.wins[o + 6]; ic[i * 3] = ic[i * 3 + 2] = 1; ic[i * 3 + 1] = lit;
          }
          im.instanceColor = new THREE.InstancedBufferAttribute(ic, 3);
          im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere && im.computeBoundingSphere();
          im.frustumCulled = !!im.boundingSphere; im.userData.win = true;
          out.wins = im;
        }
      }
      yield;
      if (!far && k.merlons.length) {
        const n = k.merlons.length / 10, im = new THREE.InstancedMesh(K.boxGeo(), M.stone, n), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
        const ic = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const o = i * 10; q.setFromAxisAngle(Y, k.merlons[o + 3]); p.set(k.merlons[o], k.merlons[o + 1], k.merlons[o + 2]); s.set(k.merlons[o + 4], k.merlons[o + 5], k.merlons[o + 6]);
          m4.compose(p, q, s); im.setMatrixAt(i, m4); ic[i * 3] = k.merlons[o + 7]; ic[i * 3 + 1] = k.merlons[o + 8]; ic[i * 3 + 2] = k.merlons[o + 9];
        }
        im.instanceColor = new THREE.InstancedBufferAttribute(ic, 3);
        im.instanceMatrix.needsUpdate = true; if (im.computeBoundingSphere) im.computeBoundingSphere(); im.frustumCulled = !!im.boundingSphere;
        im.castShadow = true; im.receiveShadow = true;
        out.detail.push(im);
      }
      yield;
      if (!far && k.fires.length) {
        const n = k.fires.length / 4, im = new THREE.InstancedMesh(K.fireGeo(), M.fire, n), m4 = new THREE.Matrix4();
        for (let i = 0; i < n; i++) { const o = i * 4, s = k.fires[o + 3]; m4.makeScale(s, s * 1.5, s).setPosition(k.fires[o], k.fires[o + 1] + s * 0.6, k.fires[o + 2]); im.setMatrixAt(i, m4); }
        im.instanceMatrix.needsUpdate = true; if (im.computeBoundingSphere) im.computeBoundingSphere(); im.frustumCulled = !!im.boundingSphere;
        out.fires = im;
      }
      if (!far && k.birds.length) {
        let n = 0; for (const f of k.birds) n += f.n;
        const im = new THREE.InstancedMesh(K.birdGeo(), M.bird, n); im.frustumCulled = false;
        const list = []; for (const f of k.birds) for (let i = 0; i < f.n; i++) list.push({ x: f.x, y: f.y + (drnd() - 0.5) * f.r * 0.3, z: f.z, r: f.r * (0.5 + drnd() * 0.6), a: drnd() * TAU, w: (0.05 + drnd() * 0.05) * (drnd() < 0.5 ? 1 : -1), ph: drnd() * 6, s: 3 + drnd() * 2 });
        im.userData.birds = list; out.birds = im;
      }
      out.extras = k.extras;
      yield;
      return out;
    };

    /* ======================= collision ======================= */
    /** Generator: rasterise the collected primitives into height fields on a grid covering the castle. */
    k.collide = function* (E, cellSize) {
      const cell = cellSize || Math.max(8, (E * 2) / 400), N = Math.ceil((E * 2) / cell), x0 = -E, z0 = -E;
      const hf = new Float32Array(N * N).fill(-Infinity);
      let ff = null, fb = null;
      let t0 = performance.now();
      for (const p of k.prims) {
        let bx0, bx1, bz0, bz1;
        if (p.t === "poly") { bx0 = Math.min(...p.pts.map((q) => q[0])); bx1 = Math.max(...p.pts.map((q) => q[0])); bz0 = Math.min(...p.pts.map((q) => q[1])); bz1 = Math.max(...p.pts.map((q) => q[1])); }
        else if (p.t === "lathe") { const r = Math.max(...p.prof.map((q) => q[0])) * p.s; bx0 = p.x - r; bx1 = p.x + r; bz0 = p.z - r; bz1 = p.z + r; }
        else if (p.t === "gable") { const r = Math.hypot(p.hw, p.hl); bx0 = p.x - r; bx1 = p.x + r; bz0 = p.z - r; bz1 = p.z + r; }
        else { bx0 = Math.min(p.ax, p.bx) - p.ht; bx1 = Math.max(p.ax, p.bx) + p.ht; bz0 = Math.min(p.az, p.bz) - p.ht; bz1 = Math.max(p.az, p.bz) + p.ht; }
        const i0 = Math.max(0, Math.floor((bx0 - x0) / cell)), i1 = Math.min(N - 1, Math.floor((bx1 - x0) / cell));
        const j0 = Math.max(0, Math.floor((bz0 - z0) / cell)), j1 = Math.min(N - 1, Math.floor((bz1 - z0) / cell));
        if (p.float && !ff) { ff = new Float32Array(N * N).fill(-Infinity); fb = new Float32Array(N * N).fill(Infinity); }
        const T = p.float ? ff : hf;
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
          const h = primHeight(p, x, z, cell * 0.5);
          if (h === -Infinity) continue;
          const o = j * N + i;
          if (h > T[o]) T[o] = h;
          if (p.float) { const lo = p.t === "lathe" ? primBottom(p, x, z) : p.bot; if (lo < fb[o]) fb[o] = lo; }
        }
        if (performance.now() - t0 > 3) { yield; t0 = performance.now(); }
      }
      // a gateway whose floor is buried (an arch over rock or a slope) is no gate: keep only the open ones
      k.gates = k.gates.filter((G) => { const i = Math.floor((G.x - x0) / cell), j = Math.floor((G.z - z0) / cell); return i < 0 || j < 0 || i >= N || j >= N || !(hf[j * N + i] > G.y0 + 8); });
      return { hf, ff, fb, N, x0, z0, cell };
    };
    return k;
  };

  /** Underside of a lathe (floating rock) at (x, z): the lowest height whose radius still reaches out this far. */
  function primBottom(p, x, z) {
    const d = Math.hypot(x - p.x, z - p.z) / p.s, P = p.prof;
    let lo = Infinity;
    for (let i = 0; i < P.length - 1; i++) {
      const [ra, ya] = P[i], [rb, yb] = P[i + 1];
      if (ra >= d && rb >= d) lo = Math.min(lo, ya, yb);
      else if ((ra >= d) !== (rb >= d)) lo = Math.min(lo, ya + (yb - ya) * ((d - ra) / (rb - ra)));
    }
    return lo === Infinity ? p.bot : p.y0 + lo;
  }
  function primHeight(p, x, z, pad) {
    if (p.t === "poly") {
      // convex polygon test (either winding)
      const P = p.pts, n = P.length; let pos = 0, neg = 0;
      for (let i = 0; i < n; i++) {
        const a = P[i], b = P[(i + 1) % n], cr = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]);
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = cr / L;
        if (d > -pad) pos++; if (d < pad) neg++;
      }
      return pos === n || neg === n ? p.top : -Infinity;
    }
    if (p.t === "lathe") {
      let d = Math.max(0, Math.hypot(x - p.x, z - p.z) - pad) / p.s; const P = p.prof;
      if (p.sides) { // few sides: measure to the flat faces that are seen, not to a circle through the corners
        const u = (x - p.x) / p.sx, v = (z - p.z) / p.sz, w = TAU / p.sides, m = ((((Math.atan2(v, u) - p.rot) % w) + w) % w) - w / 2;
        d = Math.max(0, Math.hypot(u, v) * Math.cos(m) - pad / p.s) / Math.cos(w / 2);
      }
      if (p.edge) { // rock: its own uneven outline
        const u = (x - p.x) / p.sx, v = (z - p.z) / p.sz, n = p.edge.length, q = ((((Math.atan2(v, u) - p.rot) / TAU) * n) % n + n) % n, i = Math.floor(q) % n, t = q - Math.floor(q);
        d = Math.max(0, Math.hypot(u, v) - pad) / (p.edge[i] + (p.edge[(i + 1) % n] - p.edge[i]) * t) * 0.99;
      }
      let h = -Infinity;
      for (let i = 0; i < P.length - 1; i++) {
        const [ra, ya] = P[i], [rb, yb] = P[i + 1];
        if (ra >= d && rb >= d) h = Math.max(h, ya, yb);
        else if ((ra >= d) !== (rb >= d)) h = Math.max(h, ya + (yb - ya) * ((d - ra) / (rb - ra)));
      }
      return h === -Infinity ? h : p.y0 + h;
    }
    if (p.t === "gable") {
      const dx = x - p.x, dz = z - p.z, c = Math.cos(p.rot), s = Math.sin(p.rot);
      const u = dx * c - dz * s, v = dx * s + dz * c;
      if (Math.abs(u) > p.hw + pad || Math.abs(v) > p.hl + pad) return -Infinity;
      return p.y + p.h * Math.max(0, 1 - Math.abs(u) / p.hw);
    }
    const ex = p.bx - p.ax, ez = p.bz - p.az, L2 = ex * ex + ez * ez || 1;
    const t = Math.max(0, Math.min(1, ((x - p.ax) * ex + (z - p.az) * ez) / L2));
    const qx = p.ax + ex * t - x, qz = p.az + ez * t - z, r = p.ht + pad;
    return qx * qx + qz * qz < r * r ? p.top : -Infinity;
  }

  /* ======================= shared small geometries ======================= */
  let _box = null, _win = null, _fire = null, _bird = null;
  K.boxGeo = () => { if (!_box) { _box = new THREE.BoxGeometry(1, 1, 1); _box.translate(0, 0.5, 0); _box.setAttribute("color", new THREE.Float32BufferAttribute(new Array(_box.attributes.position.count * 3).fill(1), 3)); } return _box; };
  /** Arched window pane, 1 wide, 1 high, bottom at 0, facing +z. */
  K.winGeo = () => {
    if (_win) return _win;
    const p = [-0.5, 0, 0, 0.5, 0, 0, 0.5, 0.62, 0, -0.5, 0.62, 0], idx = [0, 1, 2, 0, 2, 3], N = 6;
    p.push(0, 0.62, 0); const c = 4;
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI; p.push(Math.cos(a) * 0.5, 0.62 + Math.sin(a) * 0.38, 0); }
    for (let i = 0; i < N; i++) idx.push(c, c + 1 + i, c + 2 + i);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(p.length / 3).fill(0).flatMap(() => [0, 0, 1]), 3));
    g.setIndex(idx); g.computeBoundingSphere();
    return (_win = g);
  };
  /** Fire bowl on a short foot with a pointed flame: the bowl stays dark (its vertex colours are near black), the flame takes the shared flickering colour. */
  K.fireGeo = () => {
    if (_fire) return _fire;
    const p = [], c = [], N = 7, ring = (r0, y0, r1, y1, c0, c1, tw) => { for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, b = ((i + 1) / N) * Math.PI * 2, t = tw || 0, A = [Math.sin(a) * r0, y0, Math.cos(a) * r0], B = [Math.sin(b) * r0, y0, Math.cos(b) * r0], C = [Math.sin(b + t) * r1, y1, Math.cos(b + t) * r1], D = [Math.sin(a + t) * r1, y1, Math.cos(a + t) * r1]; p.push(...A, ...B, ...C, ...A, ...C, ...D); c.push(...c0, ...c0, ...c1, ...c0, ...c1, ...c1); } };
    const I = [0.035, 0.045, 0.09], G = [0.06, 0.07, 0.12];
    ring(0.5, -1.0, 0.16, -0.75, I, I); ring(0.16, -0.75, 0.2, -0.3, I, I); ring(0.2, -0.3, 0.78, 0.05, I, G); ring(0.78, 0.05, 0.5, 0.0, G, G);
    ring(0.52, 0.0, 0.6, 0.28, [1, 0.8, 0.5], [1, 0.85, 0.6], 0.2); ring(0.6, 0.28, 0.3, 0.72, [1, 0.85, 0.6], [0.85, 0.5, 0.3], 0.4); ring(0.3, 0.72, 0.01, 1.25, [0.85, 0.5, 0.3], [0.5, 0.2, 0.1], 0.6);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); g.computeVertexNormals(); g.computeBoundingSphere();
    return (_fire = g);
  };
  K.birdGeo = () => {
    if (_bird) return _bird;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, -0.6, -1.6, 0.5, 0.2, 0, 0, 0.4, 0, 0, -0.6, 0, 0, 0.4, 1.6, 0.5, 0.2], 3));
    g.computeVertexNormals();
    return (_bird = g);
  };

  /** Per-frame shared state: time, night factor, torch flicker. */
  K.tick = function (dt) {
    const M = K.mats; if (!M) return;
    K.timeU.value += dt;
    const W = RJ.world, night = 1 - RJ.smooth(-4, 15, W.sunElev); // lamps are lit while the sun is still going down
    K.nightU.value = night;
    M.win.emissiveIntensity = 0.04 + night * 2.6;
    const t = K.timeU.value, fl = 0.85 + 0.15 * Math.sin(t * 13.1) * Math.sin(t * 7.3);
    M.fire.color.setRGB(3.2, 1.45, 0.4).multiplyScalar((0.42 + night * 0.85) * fl);
    M.beam.opacity = 0.32 * RJ.smooth(0.2, 0.7, night);
    return night;
  };
  /** Birds circling: update the flock's instance matrices. */
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  K.flyBirds = function (im, t) {
    const L = im.userData.birds;
    for (let i = 0; i < L.length; i++) {
      const b = L[i], a = b.a + t * b.w;
      _p.set(b.x + Math.cos(a) * b.r, b.y + Math.sin(t * 0.3 + b.ph) * 12, b.z + Math.sin(a) * b.r);
      _e.set(0, -a + (b.w > 0 ? 0 : Math.PI), (b.w > 0 ? -0.35 : 0.35)); _q.setFromEuler(_e);
      const fl = Math.sin(t * 7 + b.ph); _s.set(b.s, b.s * (0.3 + fl * 0.9), b.s);
      _m4.compose(_p, _q, _s); im.setMatrixAt(i, _m4);
    }
    im.instanceMatrix.needsUpdate = true;
  };
})(window.RJ);

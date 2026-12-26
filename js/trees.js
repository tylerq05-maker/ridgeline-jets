/* Jet City — trees. Eight kinds built in code (spruce, pine, fir, oak, birch, dead snag, palm, shrub): a trunk plus
 * clustered foliage cards painted on a canvas at load. Three stages, so forests run to the horizon at little cost:
 *   1. full models within a few hundred metres (sway, sun shadows), one instanced draw per kind;
 *   2. impostors out to several kilometres: camera-facing quads showing the same models photographed from four
 *      elevations into one atlas while the game loads, one instanced draw per terrain chunk straight from the worker's
 *      buffer;
 *   3. beyond that the canopy layer of the ground shader (js/ground.js), painted from the same woodland mask that the
 *      worker plants the trees from, so stage 2 thins out into it without an edge. */
(function (RJ) {
  "use strict";
  const T = (RJ.trees = {});
  const mul = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // kind: height and crown radius of the model (metres at scale 1; drawn W.TREE_SCALE times larger)
  T.KINDS = [["spruce", 19.5, 4.9], ["pine", 18, 4.9], ["fir", 17.5, 4.0], ["oak", 14, 7.0], ["birch", 15.5, 4.6], ["dead", 13, 3.4], ["palm", 12.5, 5.4], ["shrub", 3.6, 3.6]].map(([name, H, R]) => ({ name, H, R }));
  const NK = T.KINDS.length;

  /* ---------- foliage atlas: 4 × 2 cells of 256 px ---------- */
  function atlas() {
    // trees stand several times life size (W.TREE_SCALE): twice the pixels and leaves half as big keep the foliage fine
    const K = 2, S = 256 * K, c = document.createElement("canvas"); c.width = S * 4; c.height = S * 2; const g = c.getContext("2d"), rnd = mul(2024);
    const cell = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * S, Math.floor(i / 4) * S, S, S); g.clip(); g.translate((i % 4) * S, Math.floor(i / 4) * S); g.scale(K, K); fn(); g.restore(); };
    const col = (r, gg, b, v) => `rgb(${(r * v) | 0},${(gg * v) | 0},${(b * v) | 0})`;
    const line = (x0, y0, x1, y1, w, st) => { g.strokeStyle = st; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    g.lineCap = "round";
    // 0 spruce bough: a stem along x with side twigs and hanging needles
    cell(0, () => {
      line(0, 128, 246, 132, 5, "rgb(74,56,40)");
      for (let k = 0; k < 74; k++) { const t = k / 74, x = 4 + t * 240, sd = k % 2 ? 1 : -1, L = (1 - t * 0.93) * 108 * (0.72 + rnd() * 0.36), a = sd * (0.75 + rnd() * 0.35), ex = x + Math.cos(a) * L * 0.75, ey = 129 + Math.sin(a) * L;
        line(x, 129, ex, ey, 2, "rgb(70,60,40)");
        for (let q = 0; q < 54; q++) { const u = 0.08 + (q / 54) * 0.95, px = x + (ex - x) * u, py = 129 + (ey - 129) * u, v = 0.62 + rnd() * 0.55, n = 6 + rnd() * 6, b = a + (rnd() - 0.5) * 2.2; line(px, py, px + Math.cos(b) * n, py + Math.sin(b) * n, 1.7, col(98, 128, 82, v)); } }
    });
    // 1 pine tuft
    cell(1, () => { for (let k = 0; k < 78; k++) { const a0 = rnd() * 6.28, r0 = Math.sqrt(rnd()) * 88, cx = 128 + Math.cos(a0) * r0, cy = 128 + Math.sin(a0) * r0 * 0.8, lit = 0.7 + 0.4 * (1 - cy / 256);
      for (let q = 0; q < 46; q++) { const a = rnd() * 6.28, L = 10 + rnd() * 14, v = lit * (0.62 + rnd() * 0.55); line(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L * 0.9, 1.4, col(112, 134, 78, v)); } } });
    // 2 oak leaves, 3 birch leaves, 5 shrub
    const leaves = (n, r, sz, C) => () => { for (let k = 0; k < 9; k++) { const a = rnd() * 6.28, L = 60 + rnd() * 40; line(128, 150, 128 + Math.cos(a) * L, 128 + Math.sin(a) * L, 3, "rgb(78,62,46)"); }
      for (let k = 0; k < n; k++) { const a = rnd() * 6.28, q = Math.pow(rnd(), 0.6) * r * (0.82 + 0.2 * Math.sin(a * 5 + 1) + 0.1 * Math.sin(a * 9)), x = 128 + Math.cos(a) * q, y = 128 + Math.sin(a) * q * 0.92, v = (0.6 + rnd() * 0.5) * (1.12 - y / 640) * (0.72 + 0.28 * k / n); g.fillStyle = col(C[0] + rnd() * 16, C[1], C[2], v); g.beginPath(); g.ellipse(x, y, sz * (0.7 + rnd() * 0.6), sz * 0.55, rnd() * 3.14, 0, 7); g.fill(); } };
    cell(2, leaves(1900, 114, 6.2, [120, 130, 66])); cell(3, leaves(1350, 114, 4.9, [142, 148, 76])); cell(5, leaves(1600, 115, 5.2, [120, 124, 76]));
    // 4 palm frond
    cell(4, () => { const y = (x) => 128 - Math.sin(x / 256 * 3) * 16; for (let x = 2; x < 250; x += 3) { const L = Math.sin(Math.min(1, x / 90) * 1.57) * (1 - Math.pow(x / 256, 3)) * 100; for (const s of [-1, 1]) line(x, y(x), x + 34, y(x) + s * L * (0.85 + rnd() * 0.3), 4, col(126, 140, 70, 0.65 + rnd() * 0.5)); } for (let x = 0; x < 250; x += 6) line(x, y(x), x + 7, y(x + 7), 5, "rgb(150,140,84)"); });
    // 6 bark, 7 birch bark (opaque)
    cell(6, () => { g.fillStyle = "rgb(98,80,62)"; g.fillRect(0, 0, 256, 256); for (let k = 0; k < 420; k++) { const x = rnd() * 256, y = rnd() * 256; line(x, y, x + (rnd() - 0.5) * 10, y + 14 + rnd() * 34, 1.5 + rnd() * 4, col(98, 80, 62, 0.5 + rnd() * 0.85)); } });
    cell(7, () => { g.fillStyle = "rgb(214,210,200)"; g.fillRect(0, 0, 256, 256); for (let k = 0; k < 90; k++) { const x = rnd() * 256, y = rnd() * 256; line(x, y, x + 8 + rnd() * 46, y + (rnd() - 0.5) * 4, 1.5 + rnd() * 5, col(70, 64, 58, 0.7 + rnd() * 0.5)); } });
    // colour under transparent texels: spread the average so mipmaps never pull in black or white fringes
    const im = g.getImageData(0, 0, S * 4, S * 2), d = im.data;
    for (let i = 0; i < 8; i++) { const x0 = (i % 4) * S, y0 = Math.floor(i / 4) * S; let r = 0, gg = 0, b = 0, w = 0;
      for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const o = (y * S * 4 + x) * 4, a = d[o + 3]; r += d[o] * a; gg += d[o + 1] * a; b += d[o + 2] * a; w += a; }
      for (let y = y0; y < y0 + S; y++) for (let x = x0; x < x0 + S; x++) { const o = (y * S * 4 + x) * 4, a = d[o + 3] / 255; d[o] = d[o] * a + (r / w) * (1 - a); d[o + 1] = d[o + 1] * a + (gg / w) * (1 - a); d[o + 2] = d[o + 2] * a + (b / w) * (1 - a); } }
    const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), S * 4, S * 2, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  }

  /* ---------- models ---------- */
  function builder() {
    const pos = [], nor = [], uv = [], col = [];
    const UV = (cell, u, v) => [((cell % 4) + 0.004 + u * 0.992) / 4, (Math.floor(cell / 4) + 0.004 + v * 0.992) / 2];
    const B = {
      // a card: corner a, edges e1 (u) and e2 (v), crown normal n, shade s0 at u = 0 … s1 at u = 1
      quad(a, e1, e2, cell, n, s0, s1) {
        const P = (u, v) => [a[0] + e1[0] * u + e2[0] * v, a[1] + e1[1] * u + e2[1] * v, a[2] + e1[2] * u + e2[2] * v];
        for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { pos.push(...P(u, v)); nor.push(...n); uv.push(...UV(cell, u, v)); const s = s0 + (s1 - s0) * u; col.push(s, s, s); }
      },
      tube(p, q, r0, r1, cell, k) {
        const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), ax = Math.abs(d[1] / l) > 0.9 ? [1, 0, 0] : [0, 1, 0];
        let s = [d[1] * ax[2] - d[2] * ax[1], d[2] * ax[0] - d[0] * ax[2], d[0] * ax[1] - d[1] * ax[0]]; const sl = Math.hypot(...s); s = s.map((v) => v / sl);
        const t = [(d[1] * s[2] - d[2] * s[1]) / l, (d[2] * s[0] - d[0] * s[2]) / l, (d[0] * s[1] - d[1] * s[0]) / l];
        for (let i = 0; i < k; i++) { const A = (j) => { const a = (j / k) * 6.2832; return [0, 1, 2].map((m) => s[m] * Math.cos(a) + t[m] * Math.sin(a)); }, a = A(i), b = A(i + 1);
          const V = (n, e, r, u, v) => { pos.push(e[0] + n[0] * r, e[1] + n[1] * r, e[2] + n[2] * r); nor.push(...n); uv.push(...UV(cell, u, v)); const sh = 0.72; col.push(sh, sh, sh); };
          V(a, p, r0, i / k, 0); V(b, p, r0, (i + 1) / k, 0); V(b, q, r1, (i + 1) / k, 1); V(a, p, r0, i / k, 0); V(b, q, r1, (i + 1) / k, 1); V(a, q, r1, i / k, 1); }
      },
      done() { const g = new THREE.BufferGeometry(); const A = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); A("position", pos, 3); A("normal", nor, 3); A("uv", uv, 2); A("color", col, 3); g.computeBoundingSphere(); return g; }
    };
    return B;
  }
  const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  function conifer(seed, H, R, first, whorls, per, droop, taper) {
    const B = builder(), rnd = mul(seed);
    B.tube([0, -1, 0], [0, H * 0.97, 0], 0.42, 0.04, 6, 5);
    for (let w = 0; w < whorls; w++) {
      const t = w / (whorls - 1), y = H * (first + (0.985 - first) * Math.pow(t, 0.92)), L = R * (Math.pow(1 - t, taper) * 0.95 + 0.07), n = Math.max(3, Math.round(per * (1 - t * 0.45))), a0 = rnd() * 6.28;
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + (rnd() - 0.5) * 0.5) / n * 6.283, c = Math.cos(a), s = Math.sin(a), l = L * (0.82 + rnd() * 0.32), dr = droop * (0.7 + rnd() * 0.6) * (1 - t * 0.9) - t * 0.25, wd = Math.max(0.5, l * 0.86), up = norm([c, 0.55 + t * 0.6, s]);
        const e1 = [c * l, -dr * l, s * l], roll = (rnd() - 0.5) * 0.7, side = [-s * wd, roll * wd, c * wd];
        B.quad([-side[0] / 2, y - side[1] / 2, -side[2] / 2], e1, side, 0, up, 0.42 + t * 0.25, 1.02);
      }
    }
    // crossed upright cards give the crown body from the side
    for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.3, c = Math.cos(a), s = Math.sin(a), y0 = H * first, h = H * 1.02 - y0, w = R * 1.75; B.quad([-c * w / 2, y0, -s * w / 2], [0, h, 0], [c * w, 0, s * w], 0, norm([-s * 0.4, 0.8, c * 0.4]), 0.4, 0.95); }
    return B.done();
  }
  // foliage clumps: each a pair of crossed cards facing outward from its lobe of the crown
  function clumps(B, rnd, lobes, n, size, cell, core) {
    for (let k = 0; k < n; k++) {
      const [lx, ly, lz, lr] = lobes[k % lobes.length], u = rnd() * 2 - 1, a = rnd() * 6.283, q = Math.sqrt(1 - u * u), d = [q * Math.cos(a), u * 0.8 + 0.12, q * Math.sin(a)], r = lr * (0.62 + rnd() * 0.36);
      const c = [lx + d[0] * r, ly + d[1] * r, lz + d[2] * r], n0 = norm([c[0] - core[0], (c[1] - core[1]) * 1.05 + 0.25 * core[3], c[2] - core[2]]), s = size * (0.75 + rnd() * 0.5);
      const rad = Math.min(1, Math.hypot(c[0] - core[0], c[1] - core[1], c[2] - core[2]) / core[3]), ao = 0.34 + 0.42 * rad + 0.26 * Math.max(0, Math.min(1, (c[1] - core[1]) / core[3] + 0.45));
      let t1 = norm([d[2] + 0.01, (rnd() - 0.5) * 0.8, -d[0]]), t2 = norm([d[1] * t1[2] - d[2] * t1[1], d[2] * t1[0] - d[0] * t1[2], d[0] * t1[1] - d[1] * t1[0]]);
      B.quad([0, 1, 2].map((m) => c[m] - (t1[m] + t2[m]) * s / 2), t1.map((v) => v * s), t2.map((v) => v * s), cell, n0, ao, ao * 1.04);
      if (k % 2 === 0) { const o = norm([d[0] * 0.8, d[1] * 0.8 + 0.35, d[2] * 0.8]); B.quad([0, 1, 2].map((m) => c[m] - (t1[m] + o[m]) * s / 2), t1.map((v) => v * s), o.map((v) => v * s), cell, n0, ao * 0.92, ao); }
    }
  }
  function models() {
    const M = [];
    M.push(conifer(11, 19.5, 4.9, 0.10, 13, 7, 0.42, 0.9));
    { const B = builder(), rnd = mul(12); B.tube([0, -1, 0], [0.3, 9, 0.1], 0.5, 0.34, 6, 5); B.tube([0.3, 9, 0.1], [0, 16.6, 0], 0.34, 0.1, 6, 4); // pine: bare trunk, layered tufts
      const L = []; for (let k = 0; k < 9; k++) { const a = k * 2.4, y = 7.6 + k * 1.12, r = 3.1 * (1 - k / 13); L.push([Math.cos(a) * r * 0.75, y, Math.sin(a) * r * 0.75, 1.85 - k * 0.05]); if (k < 7) B.tube([0.2, y - 1.2, 0], [Math.cos(a) * r * 0.8, y, Math.sin(a) * r * 0.8], 0.14, 0.05, 6, 3); }
      clumps(B, rnd, L, 58, 3.3, 1, [0, 11.5, 0, 6]); M.push(B.done()); }
    M.push(conifer(13, 17.5, 4.0, 0.05, 14, 6, 0.12, 0.72));
    { const B = builder(), rnd = mul(14); B.tube([0, -1, 0], [0, 4.2, 0], 0.75, 0.5, 6, 6); // oak
      const L = [[0, 10.2, 0, 3.4], [3.4, 8.2, 1.2, 2.9], [-3.2, 8.5, -1.4, 3.0], [1.0, 8.0, -3.5, 2.8], [-1.2, 7.8, 3.4, 2.8], [1.8, 10.8, 1.4, 2.6], [-1.6, 11.0, -1.0, 2.6]];
      for (const l of L.slice(1, 6)) B.tube([0, 4, 0], [l[0] * 0.8, l[1] - 0.8, l[2] * 0.8], 0.34, 0.1, 6, 4); clumps(B, rnd, L, 74, 3.7, 2, [0, 8.6, 0, 5.6]); M.push(B.done()); }
    { const B = builder(), rnd = mul(15); B.tube([0, -1, 0], [0.2, 8, 0.1], 0.36, 0.24, 7, 5); B.tube([0.2, 8, 0.1], [0, 14.4, 0], 0.24, 0.05, 7, 4); // birch
      const L = [[0, 13.2, 0, 1.7], [1.2, 11.2, 0.6, 2.0], [-1.3, 10.4, -0.6, 2.1], [0.5, 8.8, -1.6, 2.2], [-0.6, 7.6, 1.6, 2.2], [1.7, 6.6, 0.8, 1.9], [-1.6, 6.0, -0.9, 1.9]];
      clumps(B, rnd, L, 58, 2.8, 3, [0, 9.4, 0, 5]); M.push(B.done()); }
    { const B = builder(), rnd = mul(16); B.tube([0, -1, 0], [0.4, 12.6, 0.2], 0.42, 0.06, 6, 5); for (let k = 0; k < 13; k++) { const a = k * 2.4 + rnd(), y = 3.5 + k * 0.66, l = 3.2 * (1 - k / 18); B.tube([0.2, y, 0.1], [Math.cos(a) * l, y + 0.6 + rnd() * 0.8, Math.sin(a) * l], 0.12, 0.03, 6, 3); } M.push(B.done()); }
    { const B = builder(), rnd = mul(17), tp = [1.1, 10.4, 0.4]; B.tube([0, -1, 0], [0.3, 5, 0.1], 0.34, 0.27, 6, 6); B.tube([0.3, 5, 0.1], tp, 0.27, 0.22, 6, 6); // palm
      for (let k = 0; k < 15; k++) { const a = k * 2.39996, el = 0.75 - (k / 15) * 1.15, c = Math.cos(a), s = Math.sin(a), l = 2.55, w = 1.5, mid = [tp[0] + c * l * Math.cos(el), tp[1] + l * Math.sin(el), tp[2] + s * l * Math.cos(el)], sd = [-s * w, 0, c * w], n = norm([c * 0.4, 0.9, s * 0.4]);
        // two half-cards bend the frond over
        const half = (a0, e1, u0) => { const g0 = [a0[0] - sd[0] / 2, a0[1], a0[2] - sd[2] / 2]; B.quad(g0, e1, sd, u0 ? 4 : 4, n, 0.6 + u0 * 0.3, 0.95); };
        half(tp, [mid[0] - tp[0], mid[1] - tp[1], mid[2] - tp[2]], 0); const e2 = el - 0.75; half(mid, [c * l * 0.95 * Math.cos(e2), l * 0.95 * Math.sin(e2), s * l * 0.95 * Math.cos(e2)], 1); }
      M.push(B.done()); }
    { const B = builder(), rnd = mul(18); clumps(B, rnd, [[0, 1.4, 0, 1.6], [1.4, 1.1, 0.4, 1.3], [-1.2, 1.1, -0.7, 1.3], [0.2, 1.0, 1.4, 1.1]], 26, 1.9, 5, [0, 0.6, 0, 2.6]); M.push(B.done()); }
    return M;
  }

  /* ---------- impostor atlas: columns = kinds, rows = camera elevation 0 / 28 / 56 / 84 degrees ---------- */
  const EL = [0, 28, 56, 84], CW = 128, CH = 192;
  function bakeImpostors(renderer) {
    const rt = new THREE.WebGLRenderTarget(CW * NK, CH * EL.length, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, generateMipmaps: true });
    rt.texture.generateMipmaps = true; rt.texture.anisotropy = 4;
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: T.tex } }, side: THREE.DoubleSide, vertexColors: true,
      vertexShader: "varying vec2 vU; varying vec3 vC; varying vec3 vN; void main(){ vU = uv; vC = color; vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      // brightness follows the crown's own light: upper, outer foliage stands out against the shaded interior
      fragmentShader: "uniform sampler2D map; varying vec2 vU; varying vec3 vC; varying vec3 vN; void main(){ vec4 t = texture2D(map, vU); if (t.a < 0.42) discard; gl_FragColor = vec4(t.rgb * vC * (0.86 + 0.2 * normalize(vN).y), 1.0); }"
    });
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200), mesh = new THREE.Mesh(T.models[0], mat); mesh.frustumCulled = false; sc.add(mesh);
    const prev = renderer.getRenderTarget(), pc = new THREE.Color(), pa = renderer.getClearAlpha(), ac = renderer.autoClear, sm = renderer.shadowMap.autoUpdate; renderer.getClearColor(pc);
    renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.setClearColor(new THREE.Color(0.2, 0.24, 0.13), 0); renderer.clear(); renderer.autoClear = false;
    for (let k = 0; k < NK; k++) for (let e = 0; e < EL.length; e++) {
      const { H, R } = T.KINDS[k], el = EL[e] * Math.PI / 180, V = H * Math.cos(el) + 2 * R * Math.sin(el);
      mesh.geometry = T.models[k]; cam.left = -R * 1.02; cam.right = R * 1.02; cam.top = V / 2; cam.bottom = -V / 2; cam.updateProjectionMatrix();
      cam.position.set(0, H / 2 + Math.sin(el) * 80, Math.cos(el) * 80); cam.up.set(0, 1, 0); cam.lookAt(0, H / 2, 0);
      rt.viewport.set(k * CW + 1, e * CH + 1, CW - 2, CH - 2); renderer.setRenderTarget(rt); renderer.render(sc, cam);
    }
    renderer.setRenderTarget(prev); renderer.setClearColor(pc, pa); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sm; mat.dispose();
    return rt;
  }

  /* ---------- materials ---------- */
  T.U = { time: { value: 0 }, near: { value: new THREE.Vector2(380, 430) }, far: { value: new THREE.Vector2(4500, 6000) }, map: { value: null },
    // a low, fast jet (lowpass.js): a = its place and heading (x, z, dx, dz), k = how hard it presses
    gust: { a: { value: new THREE.Vector4(0, 0, 0, -1) }, k: { value: 0 } } };
  /** World-space lean (x, z; 1 = blown hard over) of a tree at c: thrown outwards and along, then swinging back in waves behind the jet. */
  const GUST = ["uniform vec4 rjGa; uniform float rjGk;",
    "vec2 rjGust(vec2 c){ vec2 r = c - rjGa.xy; float b = -dot(r, rjGa.zw), l = dot(r, vec2(-rjGa.w, rjGa.z)); if (b < -40.0 || b > 1400.0 || abs(l) > 260.0) return vec2(0.0);",
    "  float a = smoothstep(-40.0, 25.0, b) * exp(-max(b, 0.0) / 420.0) * exp(-l * l / 11000.0) * (0.3 + 0.7 * cos(max(b, 0.0) * 0.019 + abs(l) * 0.012));",
    "  return (vec2(-rjGa.w, rjGa.z) * (l < 0.0 ? -0.85 : 0.85) + rjGa.zw * 0.5) * a * rjGk; }"].join("\n");
  const TINT = [ // per kind: darker and lighter end of the leaf tint (multiplies the painted foliage)
    [[0.74, 0.84, 0.72], [1.04, 1.06, 0.82]], [[0.80, 0.88, 0.78], [1.12, 1.12, 0.90]], [[0.66, 0.80, 0.74], [0.90, 0.98, 0.84]], [[0.66, 0.80, 0.66], [1.08, 1.08, 0.86]],
    [[0.72, 0.86, 0.68], [1.10, 1.12, 0.78]], [[1.3, 1.28, 1.24], [1.75, 1.7, 1.6]], [[1.0, 1.1, 0.9], [1.3, 1.25, 1.0]], [[1.0, 1.02, 0.92], [1.6, 1.42, 1.05]]
  ];
  const tint = (k, r) => { const q = (r * 23.1) % 1, [a, b] = TINT[k], o = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * q); if ((k === 3 || k === 4) && (r * 71.3) % 1 > 0.965) { o[0] *= 1.45; o[1] *= 1.02; o[2] *= 0.6; } return o; };
  const DITHER = "float rjDith(vec2 p){ return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }";
  function nearMat() {
    const m = new THREE.MeshPhongMaterial({ map: T.tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, specular: 0x000000, shininess: 1 });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { rjTime: T.U.time, rjNr: T.U.near, rjGa: T.U.gust.a, rjGk: T.U.gust.k }); RJ.world.addCloudShadows(sh, "vTW");
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float rjTime; varying vec3 vTW; varying float vTD;\n" + GUST)
        .replace("#include <begin_vertex>", ["#include <begin_vertex>", "vTW = vec3(0.0); vTD = 0.0;", "#ifdef USE_INSTANCING",
          "{ vec3 o = instanceMatrix[3].xyz; float h = max(position.y, 0.0); float g = sin(rjTime * 0.7 + o.x * 0.011 + o.z * 0.008) * 0.5 + 0.5;",
          "  transformed.xz += (vec2(0.8, 0.6) * g * 0.0011 * h * h + vec2(sin(rjTime * 2.1 + o.x + position.y), cos(rjTime * 1.8 + o.z + position.x)) * 0.035 * smoothstep(1.0, 8.0, h));",
          "  if (rjGk > 0.01) { vec2 w = rjGust(o.xz) * 0.024 * h * h; float sc = length(instanceMatrix[0].xyz); transformed.xz += vec2(dot(instanceMatrix[0].xz, w), dot(instanceMatrix[2].xz, w)) / max(sc, 0.001); transformed.y -= min(length(w) * 0.3, h * 0.3); }",
          "  vTW = (instanceMatrix * vec4(transformed, 1.0)).xyz; vTD = distance(o.xz, cameraPosition.xz); }", "#endif"].join("\n"));
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTW; varying float vTD; uniform vec2 rjNr; " + DITHER)
        .replace("#include <map_fragment>", "if (rjDith(gl_FragCoord.xy) < smoothstep(rjNr.x, rjNr.y, vTD)) discard;\n#include <map_fragment>\n{ float rjLv = sin(vTW.x * 0.83 + sin(vTW.y * 0.61) * 1.7) * sin(vTW.z * 0.91 + sin(vTW.y * 0.47 + 2.0) * 1.9); diffuseColor.rgb *= 0.90 + 0.17 * rjLv; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.86); }")
        .replace("#include <normal_fragment_maps>", "normal = normalize(vNormal);") // crown normals, the same on both sides of a card
        .replace("#include <lights_fragment_end>", ["#include <lights_fragment_end>", "reflectedLight.indirectDiffuse *= 3.1;", "#if NUM_DIR_LIGHTS > 0",
          // light through the leaves: wrapped sunlight, strongest when looking toward the sun
          "{ vec3 rjV = -normalize(vViewPosition); float rjBl = pow(max(dot(rjV, directionalLights[0].direction), 0.0), 3.0); reflectedLight.directDiffuse = reflectedLight.directDiffuse * 0.85 + directionalLights[0].color * diffuseColor.rgb * (0.13 + rjBl * 0.4) * rjCloudShadow(vTW); }", "#endif"].join("\n"));
    };
    m.customProgramCacheKey = () => "rjTreeNear2";
    return m;
  }
  function depthMat() { return new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: T.tex, alphaTest: 0.42, side: THREE.DoubleSide }); }
  /** Shadows of the near trees: one card per tree, turned to the light and cut to the tree's outline from the impostor
   * atlas. The leaf cards themselves cost far more here than in the picture: dozens lie behind one another and the
   * alpha test keeps the depth buffer from rejecting any of them early. The cards lie square to the light and are sorted
   * nearest to it first (shadeCount), so most of what is hidden is skipped before the picture is even looked up. */
  function shadeMats() {
    const none = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: "void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }", fragmentShader: "void main(){ discard; }" });
    const depth = new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: { map: { value: T.imp.texture } },
      vertexShader: ["attribute vec4 a0; attribute vec4 a1; varying vec2 vU;",
        // the third row of the shadow camera's view matrix points to the light
        "void main(){ vec3 v = normalize(vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2])); float H = a1.x, R = a1.y;",
        "  float el = clamp(asin(clamp(v.y, 0.0, 1.0)), 0.0, 1.466); vec2 fh = normalize(v.xz + vec2(1e-5, 0.0)); vec3 f = vec3(fh.x * cos(el), sin(el), fh.y * cos(el));",
        "  vec3 rt = vec3(fh.y, 0.0, -fh.x), up = cross(f, rt); float V = H * cos(el) + 2.0 * R * sin(el); vec2 q = position.xy;",
        "  vec3 w = a0.xyz + vec3(0.0, H * 0.5, 0.0) + rt * q.x * R * 1.02 + up * q.y * V * 0.5;",
        "  float row = floor(el / 0.48869 + 0.5); vU = vec2((a0.w + clamp(q.x * a1.z * 0.5 + 0.5, 0.012, 0.988)) / " + NK + ".0, (row + clamp(q.y * 0.5 + 0.5, 0.012, 0.988)) / 4.0); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }"].join("\n"),
      fragmentShader: "#include <common>\n#include <packing>\nuniform sampler2D map; varying vec2 vU; void main(){ if (texture2D(map, vU).a < 0.42) discard; gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }"
    });
    return { none, depth };
  }
  const KU = () => T.KINDS.map((k) => new THREE.Vector2(k.H, k.R));
  function impMat(W) {
    const F = W.farMat.uniforms;
    return new THREE.ShaderMaterial({
      fog: true, side: THREE.DoubleSide,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog]), W.atmoUniforms(), W.cloudShadowU, { map: { value: T.imp.texture }, kd: { value: KU() }, tA: { value: TINT.map((t) => new THREE.Vector3(...t[0])) }, tB: { value: TINT.map((t) => new THREE.Vector3(...t[1])) },
        rjGa: T.U.gust.a, rjGk: T.U.gust.k, nr: T.U.near, fr: T.U.far, sunDir: F.sunDir, sunCol: F.sunCol, skyAmb: F.skyAmb, gndAmb: F.gndAmb, tsc: { value: W.TREE_SCALE } }),
      vertexShader: [
        "attribute vec4 a0; attribute vec4 a1; uniform vec2 kd[8]; uniform vec3 tA[8]; uniform vec3 tB[8]; uniform vec2 nr; uniform vec2 fr; uniform float tsc;",
        "varying vec3 vU; varying float vRow; varying vec3 vT; varying vec3 vR; varying vec3 vUp; varying vec3 vV; varying vec2 vQ; varying float vVis; varying vec3 vW; varying float vNear;", GUST, W.GLSL_CURVE, "#include <fog_pars_vertex>",
        "void main(){",
        "  float kf = floor(a1.x + 1e-4), rnd = fract(a1.x); int k = int(kf); vec2 hr = kd[k]; float s = a0.w * tsc, r7 = fract(rnd * 7.13), r13 = fract(rnd * 13.7);",
        "  vec3 P = (modelMatrix * vec4(a0.xyz, 1.0)).xyz; float D = distance(P.xz, cameraPosition.xz);",
        // the far edge thins tree by tree instead of ending in a line
        "  float keep = smoothstep(0.0, 0.15, smoothstep(fr.y, fr.x, D) * 1.15 - fract(rnd * 57.3)); s *= keep;",
        "  float H = hr.x * s * (0.8 + r13 * 0.5), R = hr.y * s * (0.8 + r7 * 0.45);",
        "  vec3 C = P + vec3(0.0, H * 0.5, 0.0), v = cameraPosition - C; float L = length(v); v /= L;",
        "  float el = clamp(asin(clamp(v.y, 0.0, 1.0)), 0.0, 1.466); vec2 fh = normalize(v.xz + vec2(1e-5, 0.0)); vec3 f = vec3(fh.x * cos(el), sin(el), fh.y * cos(el));",
        "  vec3 rt = vec3(fh.y, 0.0, -fh.x), up = cross(f, rt); float V = H * cos(el) + 2.0 * R * sin(el); vec2 q = position.xy;",
        "  vec3 w = C + rt * q.x * R * 1.02 + up * q.y * V * 0.5 + f * R * 0.45; if (rjGk > 0.01) { float up = q.y * 0.5 + 0.5; w.xz += rjGust(P.xz) * 0.36 * H * up * up; } if (s < 0.02 || D < nr.x) w = vec3(0.0, -1e5, 0.0);",
        "  vNear = smoothstep(nr.x, nr.y, D); vRow = el / 0.48869; vU = vec3((rnd > 0.5 ? q.x : -q.x) * 0.5 + 0.5, q.y * 0.5 + 0.5, kf);",
        "  vT = mix(tA[k], tB[k], fract(rnd * 23.1)); if ((k == 3 || k == 4) && fract(rnd * 71.3) > 0.965) vT *= vec3(1.45, 1.02, 0.6);",
        "  vR = rt; vUp = up; vV = f; vQ = q; vVis = abs(a1.y); vW = w;",
        "  vec4 mvPosition = viewMatrix * vec4(w, 1.0); mvPosition.xyz = rjCurve(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition;",
        "#include <fog_vertex>", "}"].join("\n"),
      fragmentShader: [
        "uniform sampler2D map; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyAmb; uniform vec3 gndAmb;",
        "varying vec3 vU; varying float vRow; varying vec3 vT; varying vec3 vR; varying vec3 vUp; varying vec3 vV; varying vec2 vQ; varying float vVis; varying vec3 vW; varying float vNear;", W.GLSL_CLOUDSHADOW, DITHER, "#include <fog_pars_fragment>",
        "void main(){",
        "  if (rjDith(gl_FragCoord.xy) >= vNear) discard;",
        "  float r0 = floor(vRow), r1 = min(r0 + 1.0, 3.0), k = smoothstep(0.25, 0.75, vRow - r0); vec2 u = clamp(vU.xy, 0.012, 0.988);",
        "  vec4 a = texture2D(map, vec2((vU.z + u.x) / " + NK + ".0, (r0 + u.y) / 4.0)), b = texture2D(map, vec2((vU.z + u.x) / " + NK + ".0, (r1 + u.y) / 4.0)), t = mix(a, b, k);",
        // the cut follows the mip level, so distant crowns keep their size
        "  float D = length(vW - cameraPosition); if (t.a < mix(0.42, 0.26, smoothstep(700.0, 4000.0, D))) discard;",
        "  vec3 alb = t.rgb / max(t.a, 0.3) * vT; vec3 n = normalize(vR * vQ.x * 0.9 + vUp * vQ.y * 0.8 + vV * 0.55 + vec3(0.0, 0.35, 0.0));",
        "  float sl = max(dot(n, sunDir), 0.0) * 0.85 + 0.13 + pow(max(dot(-vV, sunDir), 0.0), 3.0) * 0.4;",
        "  vec3 c = alb * (sunCol * vVis * sl * rjCloudShadow(vW) + mix(gndAmb, skyAmb, n.y * 0.5 + 0.5) * (0.74 + 0.26 * vU.y));",
        "  gl_FragColor = vec4(c, 1.0);", "#include <fog_fragment>", "}"].join("\n")
    });
  }
  function shadowMat(W) { // soft shade under and beside solitary trees, laid along the ground away from the light
    const F = W.farMat.uniforms;
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      uniforms: { kd: { value: KU() }, nr: T.U.near, sunDir: F.sunDir, tsc: { value: W.TREE_SCALE } },
      vertexShader: ["attribute vec4 a0; attribute vec4 a1; uniform vec2 kd[8]; uniform vec2 nr; uniform vec3 sunDir; uniform float tsc; varying vec2 vQ; varying float vA;", W.GLSL_CURVE,
        "void main(){ float kf = floor(a1.x + 1e-4), rnd = fract(a1.x); int k = int(kf); float s = a0.w * tsc, H = kd[k].x * s * (0.8 + fract(rnd * 13.7) * 0.5), R = kd[k].y * s * (0.8 + fract(rnd * 7.13) * 0.45);",
        "  vec3 P = (modelMatrix * vec4(a0.xyz, 1.0)).xyz; float D = distance(P, cameraPosition); vec2 d = -normalize(sunDir.xz + vec2(1e-5)); float len = min(H * 0.8 * length(sunDir.xz) / max(sunDir.y, 0.12), H * 1.5);",
        "  vec2 q = position.xy; vec2 o = d * (q.y * (R + len * 0.5) + len * 0.5) + vec2(-d.y, d.x) * q.x * R; vec3 w = P + vec3(o.x, 0.9 + o.x * a1.z + o.y * a1.w, o.y);",
        "  vQ = q; vA = (1.0 - smoothstep(2600.0, 4200.0, D)) * smoothstep(nr.x * 0.8, nr.y, D) * abs(a1.y) * smoothstep(0.02, 0.15, sunDir.y); if (a1.y > 0.0 || vA < 0.01) w = vec3(0.0, -1e5, 0.0);",
        "  vec4 mv = viewMatrix * vec4(w, 1.0); mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; }"].join("\n"),
      fragmentShader: "varying vec2 vQ; varying float vA; void main(){ float a = 1.0 - smoothstep(0.35, 1.0, length(vQ)); gl_FragColor = vec4(0.03, 0.045, 0.05, a * 0.5 * vA); }"
    });
  }

  /* ---------- runtime ---------- */
  T.init = function (renderer) {
    if (T.ready) return;
    const W = RJ.world;
    T.tex = atlas(); T.models = models(); T.imp = bakeImpostors(renderer);
    T.matNear = nearMat(); T.matDepth = depthMat(); T.matImp = impMat(W); T.matShade = shadowMat(W);
    const q = new THREE.BufferGeometry(); q.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); T.quad = q;
    T.CAP = 420; T.near = T.models.map((g, k) => { const m = new THREE.InstancedMesh(g, T.matNear, T.CAP); m.name = "tree-" + T.KINDS[k].name; m.setColorAt(0, new THREE.Color(1, 1, 1)); m.count = 0; m.visible = false; m.frustumCulled = false; m.receiveShadow = true; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); W.scene.add(m); return m; });
    { const g = new THREE.InstancedBufferGeometry(), sm = shadeMats(); g.index = q.index; g.setAttribute("position", q.attributes.position);
      T.shadeBuf = new THREE.InstancedInterleavedBuffer(new Float32Array(T.CAP * NK * 8), 8, 1); T.shadeBuf.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute("a0", new THREE.InterleavedBufferAttribute(T.shadeBuf, 4, 0)); g.setAttribute("a1", new THREE.InterleavedBufferAttribute(T.shadeBuf, 4, 4));
      g.instanceCount = 1; T.shadeBuf.array[1] = -1e5; // one card far below the world: the shader is built with the first picture, not over the first wood
      const m = T.shade = new THREE.Mesh(g, sm.none); m.name = "tree-shade"; m.customDepthMaterial = sm.depth; m.castShadow = true; m.frustumCulled = false; W.scene.add(m); }
    T.ready = true;
  };
  /** Impostors of one chunk, drawn straight from the worker's buffer. */
  T.chunk = function (d, mesh, out) {
    const n = d.treeData.length / 8; if (!n) return;
    const g = new THREE.InstancedBufferGeometry(); g.index = T.quad.index; g.setAttribute("position", T.quad.attributes.position);
    const ib = new THREE.InstancedInterleavedBuffer(d.treeData, 8, 1); g.setAttribute("a0", new THREE.InterleavedBufferAttribute(ib, 4, 0)); g.setAttribute("a1", new THREE.InterleavedBufferAttribute(ib, 4, 4));
    g.instanceCount = n;
    let lo = 1e9, hi = -1e9, lone = 0; for (let i = 0; i < n; i++) { const y = d.treeData[i * 8 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; if (d.treeData[i * 8 + 5] < 0) lone++; }
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (lo + hi) / 2, 0), Math.hypot(1480, (hi - lo) / 2 + 110));
    const add = (mat, order) => { const m = new THREE.Mesh(g, mat); m.position.copy(mesh.position); m.matrixAutoUpdate = false; m.updateMatrix(); m.renderOrder = order; m.userData.rjTree = true; RJ.world.scene.add(m); out.push(m); return m; };
    add(T.matImp, 0); if (lone && RJ.world.Q.std) add(T.matShade, 1);
  };
  /** Up to `max` trees within r metres of a point, from the chunk's own list: [{x, y, z, h, r}] (reuses `out`). */
  T.around = function (x, z, r, max, out) {
    const W = RJ.world, S = W.TREE_SCALE, cx = Math.round(x / W.CH), cz = Math.round(z / W.CH), ch = W.chunks.get(cx + "," + cz), D = ch && ch.treeData; let n = 0;
    if (D) { const lx = x - cx * W.CH, lz = z - cz * W.CH, r2 = r * r;
      for (let i = 0; i < D.length && n < max; i += 8) { const dx = D[i] - lx, dz = D[i + 2] - lz; if (dx * dx + dz * dz > r2) continue; const k = T.KINDS[Math.floor(D[i + 4] + 1e-4)], o = out[n] || (out[n] = {}); n++; o.x = D[i] + cx * W.CH; o.y = D[i + 1]; o.z = D[i + 2] + cz * W.CH; o.h = k.H * D[i + 3] * S; o.r = k.R * D[i + 3] * S; } }
    out.length = n; return out;
  };
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(0, 1, 0), _c = new THREE.Color(), last = new THREE.Vector3(1e9, 0, 0);
  T.dirty = true;
  const shades = [], order = [];
  function shadeCount(n) {
    const a = T.shadeBuf.array, g = T.shade.geometry, L = RJ.world.lightDir;
    if (!n) { if (order.length === 0) return; order.length = 0; a[1] = -1e5; g.instanceCount = 1; T.shadeBuf.needsUpdate = true; return; }
    order.length = n; for (let i = 0; i < n; i++) { const o = (order[i] = shades[i]); o.d = L ? o.x * L.x + (o.y + o.h / 2) * L.y + o.z * L.z : 0; }
    order.sort((p, q) => q.d - p.d);
    for (let i = 0, j = 0; i < n; i++, j += 8) { const o = order[i]; a[j] = o.x; a[j + 1] = o.y; a[j + 2] = o.z; a[j + 3] = o.k; a[j + 4] = o.h; a[j + 5] = o.r; a[j + 6] = o.m; }
    g.instanceCount = n; T.shadeBuf.needsUpdate = true;
  }
  T.update = function (dt, cam) {
    if (!T.ready) return;
    const W = RJ.world, Q = W.Q, p = cam.position;
    T.U.time.value = (T.U.time.value + dt) % 6283;
    // height above the ground counts towards the distance: from high up the painted canopy carries the woods alone
    const shed = RJ.perf && RJ.perf.farShed ? 0.72 : 1, R0 = Q.treeR * W.CH * shed, agl = Math.max(0, p.y - Math.max(0, W.terrainHeight(p.x, p.z)));
    const up = Math.min(1, agl / (R0 * 1.15)), Rf = R0 * Math.sqrt(1 - up * up), Rn = agl > 2200 ? 0 : (Q.treeNear || 0) * shed;
    T.U.near.value.set(Rn ? Rn * 0.94 : -2, Rn || -1); T.U.far.value.set(Rf * 0.68, Rf + 0.01);
    for (const ch of W.chunks.values()) if (ch.treeData) {
      const d = Math.hypot(Math.max(0, Math.abs(ch.cx * W.CH - p.x) - W.CH / 2), Math.max(0, Math.abs(ch.cz * W.CH - p.z) - W.CH / 2));
      for (const m of ch.extras) if (m.userData.rjTree) m.visible = d < (m.material === T.matShade ? Math.min(Rf, agl > 4200 ? 0 : 4200) : Rf);
    }
    if (!Rn) { for (const m of T.near) m.visible = false; shadeCount(0); T.dirty = true; return; }
    if (!T.dirty && last.distanceToSquared(p) < 22 * 22) return;
    last.copy(p); T.dirty = false;
    let ns = 0; const cnt = new Array(NK).fill(0), R2 = (Rn + 26) * (Rn + 26), S = W.TREE_SCALE, c0x = Math.round((p.x - Rn) / W.CH), c1x = Math.round((p.x + Rn) / W.CH), c0z = Math.round((p.z - Rn) / W.CH), c1z = Math.round((p.z + Rn) / W.CH);
    for (let cz = c0z; cz <= c1z; cz++) for (let cx = c0x; cx <= c1x; cx++) {
      const ch = W.chunks.get(cx + "," + cz), D = ch && ch.treeData; if (!D) continue;
      const ox = cx * W.CH, oz = cz * W.CH, lx = p.x - ox, lz = p.z - oz;
      for (let i = 0; i < D.length; i += 8) {
        const dx = D[i] - lx, dz = D[i + 2] - lz; if (dx * dx + dz * dz > R2) continue;
        const k = Math.floor(D[i + 4] + 1e-4), r = D[i + 4] - k, m = T.near[k]; if (cnt[k] >= T.CAP) continue;
        const s = D[i + 3] * S, w = s * (0.8 + ((r * 7.13) % 1) * 0.45);
        _m.compose(_p.set(D[i] + ox, D[i + 1], D[i + 2] + oz), _q.setFromAxisAngle(_u, r * 40), _s.set(w, s * (0.8 + ((r * 13.7) % 1) * 0.5), w));
        const o = shades[ns] || (shades[ns] = {}); ns++; o.x = _p.x; o.y = _p.y; o.z = _p.z; o.k = k; o.h = T.KINDS[k].H * _s.y; o.r = T.KINDS[k].R * w; o.m = r > 0.5 ? 1 : -1;
        const t = tint(k, r), v = 0.82 + 0.18 * Math.abs(D[i + 5]);
        m.setMatrixAt(cnt[k], _m); m.setColorAt(cnt[k]++, _c.setRGB(t[0] * v, t[1] * v, t[2] * v));
      }
    }
    shadeCount(ns);
    for (let k = 0; k < NK; k++) { const m = T.near[k]; m.count = cnt[k]; m.visible = cnt[k] > 0; if (cnt[k]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
  };
})(window.RJ);

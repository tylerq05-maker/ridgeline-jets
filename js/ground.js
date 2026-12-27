/* Jet City — the ground: one surface shader shared by the streamed terrain chunks and the far terrain, so the land
 * looks the same from a metre away to the horizon and no ring shows where one mesh hands over to the other.
 *
 * The terrain workers write per-vertex cover amounts (terrain-gen.js coverFor: woodland, farmland, dryness, wetness,
 * rock, snow, sand, special). The shader sharpens them per pixel against tileable noise, which keeps wood edges, snow
 * lines and desert margins crisp however coarse the mesh is. Structure comes from a few textures generated here in
 * code while the game loads: noise, a woodland canopy seen from above, a farmland pattern and an erosion relief; plus
 * the photo-scanned grass / rock / sand / snow detail (assets/tex), packed so that one fetch gives relief and tone. */
(function (RJ) {
  "use strict";
  const G = (RJ.ground = {});
  const mul = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  function dataTex(d, n, aniso) {
    const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
    t.anisotropy = aniso || 1; t.needsUpdate = true; return t;
  }

  /* ---------- woodland canopy from above: overlapping crowns. rg normal, b light and shade, a tone per crown ---------- */
  function canopyTex(n) {
    const H = new Float32Array(n * n), id = new Float32Array(n * n), rnd = mul(4711), C = 460; // ~21 crowns across the tile
    const cell = Math.floor(Math.sqrt(C)), cs = n / cell;
    for (let j = 0; j < cell; j++) for (let i = 0; i < cell; i++) for (let q = 0; q < 2; q++) {
      const cx = (i + rnd()) * cs, cy = (j + rnd()) * cs, r = cs * (q ? 0.42 + rnd() * 0.25 : 0.62 + rnd() * 0.32), top = 0.55 + rnd() * 0.45, k = rnd(), pointy = rnd() < 0.45 ? 1 : 0;
      const lob = 4 + Math.floor(rnd() * 4), ph = rnd() * 6.28, R = Math.ceil(r * 1.2);
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
        const px = Math.floor(cx) + x, py = Math.floor(cy) + y, dx = px - cx, dy = py - cy, a = Math.atan2(dy, dx), d = Math.hypot(dx, dy) / (r * (1 + 0.13 * Math.sin(a * lob + ph) + 0.06 * Math.sin(a * lob * 2.7 + ph * 3)));
        if (d >= 1) continue;
        const h = top * (pointy ? 1 - d * 0.85 : Math.sqrt(1 - d * d) * 0.8 + 0.2) - 0.05, o = ((py % n + n) % n) * n + ((px % n + n) % n);
        if (h > H[o]) { H[o] = h; id[o] = k; }
      }
    }
    // leaf-scale roughness, then normals and a wide-kernel occlusion
    for (let i = 0; i < n * n; i++) H[i] = Math.max(0.02, H[i] * (0.9 + rnd() * 0.2));
    const out = new Uint8Array(n * n * 4), at = (x, y) => H[((y % n + n) % n) * n + ((x % n + n) % n)];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const h = at(x, y), dx = (at(x + 1, y) - at(x - 1, y) + (at(x + 2, y) - at(x - 2, y)) * 0.5) * 2.6, dy = (at(x, y + 1) - at(x, y - 1) + (at(x, y + 2) - at(x, y - 2)) * 0.5) * 2.6, l = 1 / Math.sqrt(1 + dx * dx + dy * dy);
      let oc = 0; for (const s of [3, 7]) oc += Math.max(0, at(x + s, y) - h) + Math.max(0, at(x - s, y) - h) + Math.max(0, at(x, y + s) - h) + Math.max(0, at(x, y - s) - h);
      const b = Math.max(0, Math.min(1, (0.34 + h * 0.72) * (1 - oc * 0.13))), o = (y * n + x) * 4;
      out[o] = 128 - dx * l * 127; out[o + 1] = 128 - dy * l * 127; out[o + 2] = b * 255; out[o + 3] = (h > 0.1 ? id[y * n + x] : 0.5) * 255;
    }
    return out;
  }

  /* ---------- farmland: strips and blocks with hedges, lanes, plough lines. rgb colour, a hedge / copse ---------- */
  function fieldsTex(n) {
    const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"), rnd = mul(90210);
    const PAL = [[104, 116, 62], [122, 128, 70], [90, 106, 56], [138, 134, 80], [168, 150, 92], [186, 166, 106], [150, 128, 84], [118, 96, 68], [132, 108, 78], [98, 112, 66], [112, 122, 74], [174, 160, 104], [84, 98, 54]];
    g.fillStyle = "rgb(112,118,70)"; g.fillRect(0, 0, n, n);
    const hedge = [];
    // wrap-around drawing: each polygon is painted at all tile offsets it can touch
    const wrap = (fn) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g.save(); g.translate(ox, oy); fn(); g.restore(); } };
    const field = (P, ang) => {
      const [r, gg, b] = PAL[Math.floor(rnd() * PAL.length)], j = 0.93 + rnd() * 0.14, base = [r * j, gg * j, b * j], lines = rnd() < 0.75, sp = 2 + Math.floor(rnd() * 3), dk = 0.05 + rnd() * 0.1, tilt = ang + (rnd() < 0.3 ? Math.PI / 2 : 0);
      const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.hypot(x1 - x0, y1 - y0) / 2 + 2;
      if (R > n * 0.45) return;
      wrap(() => {
        g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.fillStyle = `rgb(${base.map((v) => v | 0).join()})`; g.fill();
        if (lines) { g.save(); g.clip(); g.translate(cx, cy); g.rotate(tilt); g.fillStyle = `rgba(40,34,20,${dk})`; for (let y = -R; y < R; y += sp * 2) g.fillRect(-R, y, 2 * R, sp); g.restore(); }
      });
      hedge.push(P);
    };
    // recursive splitting of slightly skewed quads
    const lerpP = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const split = (Q, d) => {
      const w = Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]), h = Math.hypot(Q[3][0] - Q[0][0], Q[3][1] - Q[0][1]);
      if (d <= 0 || Math.max(w, h) < n * 0.05 || (d < 3 && rnd() < 0.22)) return field(Q, Math.atan2(Q[1][1] - Q[0][1], Q[1][0] - Q[0][0]));
      const t = 0.32 + rnd() * 0.36, u = Math.max(0.2, Math.min(0.8, t + (rnd() - 0.5) * 0.12));
      if (w > h) { const a = lerpP(Q[0], Q[1], t), b = lerpP(Q[3], Q[2], u); split([Q[0], a, b, Q[3]], d - 1); split([a, Q[1], Q[2], b], d - 1); }
      else { const a = lerpP(Q[0], Q[3], t), b = lerpP(Q[1], Q[2], u); split([Q[0], Q[1], b, a], d - 1); split([a, b, Q[2], Q[3]], d - 1); }
    };
    // districts: a jittered 4 × 4 lattice that wraps
    const K = 4, J = []; for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) J.push([(i + (rnd() - 0.5) * 0.5) * n / K, (j + (rnd() - 0.5) * 0.5) * n / K]);
    const jp = (i, j) => { const p = J[(j % K) * K + (i % K)]; return [p[0] + (i >= K ? n : 0), p[1] + (j >= K ? n : 0)]; };
    for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) split([jp(i, j), jp(i + 1, j), jp(i + 1, j + 1), jp(i, j + 1)], 5);
    // hedges, tree lines and lanes on the field borders
    const c2 = document.createElement("canvas"); c2.width = c2.height = n; const g2 = c2.getContext("2d");
    g2.fillStyle = "#000"; g2.fillRect(0, 0, n, n);
    const seg = (a, b, w, st, gx) => { for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { gx.strokeStyle = st; gx.lineWidth = w; gx.beginPath(); gx.moveTo(a[0] + ox, a[1] + oy); gx.lineTo(b[0] + ox, b[1] + oy); gx.stroke(); } };
    for (const P of hedge) for (let i = 0; i < 4; i++) {
      const a = P[i], b = P[(i + 1) % 4], q = rnd();
      if (q < 0.5) seg(a, b, 1.3 + rnd() * 1.4, "#fff", g2); else if (q < 0.62) seg(a, b, 1.6, "rgb(176,164,132)", g);
    }
    for (let i = 0; i < 46; i++) { const x = rnd() * n, y = rnd() * n, r = 2 + rnd() * rnd() * 13; for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { g2.fillStyle = "#fff"; g2.beginPath(); g2.ellipse(x + ox, y + oy, r, r * (0.5 + rnd() * 0.02 + 0.4), i, 0, 7); g2.fill(); } }
    const A = g.getImageData(0, 0, n, n).data, B = g2.getImageData(0, 0, n, n).data, out = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { const v = 0.95 + rnd() * 0.1; out[i * 4] = Math.min(255, A[i * 4] * v); out[i * 4 + 1] = Math.min(255, A[i * 4 + 1] * v); out[i * 4 + 2] = Math.min(255, A[i * 4 + 2] * v); out[i * 4 + 3] = B[i * 4]; }
    return out;
  }

  /* ---------- erosion relief: branching gullies and spurs. rg normal, b height, a fine cracks ---------- */
  function reliefTex(n) {
    const rnd = mul(31337), H = new Float32Array(n * n), F = new Float32Array(n * n);
    const noise = (per) => {
      const gx = [], gy = []; for (let i = 0; i < per * per; i++) { const a = rnd() * 6.2831853; gx.push(Math.cos(a)); gy.push(Math.sin(a)); }
      return (u, v) => { const x = u * per, y = v * per, xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi, X0 = ((xi % per) + per) % per, X1 = (X0 + 1) % per, Y0 = (((yi % per) + per) % per) * per, Y1 = ((((yi + 1) % per) + per) % per) * per;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), a = gx[Y0 + X0] * tx + gy[Y0 + X0] * ty, b = gx[Y0 + X1] * (tx - 1) + gy[Y0 + X1] * ty, c = gx[Y1 + X0] * tx + gy[Y1 + X0] * (ty - 1), d = gx[Y1 + X1] * (tx - 1) + gy[Y1 + X1] * (ty - 1);
        return (a + (b - a) * sx) * (1 - sy) + (c + (d - c) * sx) * sy; };
    };
    const N = [4, 8, 16, 32, 64, 128].map(noise);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n, wx = N[1](u, v) * 0.05, wy = N[1](v + 0.31, u) * 0.05;
      let s = 0, a = 1, w = 1;
      for (let o = 0; o < 6; o++) { let r = 1 - Math.abs(N[o](u + wx, v + wy)) * 2.1; r = r * r * w; s += r * a; w = Math.min(1, Math.max(0, r * 1.6)); a *= 0.52; }
      H[y * n + x] = s; F[y * n + x] = 1 - Math.min(1, Math.abs(N[3](u + wx, v)) * 5) * 0.6 - Math.min(1, Math.abs(N[4](u, v + wy)) * 4) * 0.4;
    }
    let lo = 1e9, hi = -1e9; for (const v of H) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const out = new Uint8Array(n * n * 4), at = (x, y) => (H[((y + n) % n) * n + ((x + n) % n)] - lo) / (hi - lo);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * 11, dy = (at(x, y + 1) - at(x, y - 1)) * 11, l = 1 / Math.sqrt(1 + dx * dx + dy * dy), o = (y * n + x) * 4;
      out[o] = 128 - dx * l * 127; out[o + 1] = 128 - dy * l * 127; out[o + 2] = at(x, y) * 255; out[o + 3] = F[y * n + x] * 255;
    }
    return out;
  }

  /* ---------- crags: a rock face seen from the front (u along it, v up). Every size of block is the outer hull of many tilted
   * planes, so they meet in creases and edges as broken stone does; ledges run across.
   * rg normal, b light and shade around 0.5, a creases ---------- */
  function cliffTex(n) {
    const rnd = mul(60613), H = new Float32Array(n * n), T = new Float32Array(n * n), K = new Float32Array(n * n), TAU = 6.2831853;
    const noise = (px, py) => { const G0 = []; for (let i = 0; i < px * py; i++) G0.push(rnd() * 2 - 1); return (u, v) => { const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), tx = x - xi, ty = y - yi, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), X0 = ((xi % px) + px) % px, X1 = (X0 + 1) % px, Y0 = (((yi % py) + py) % py) * px, Y1 = ((((yi + 1) % py) + py) % py) * px, a = G0[Y0 + X0], c = G0[Y1 + X0]; return (a + (G0[Y0 + X1] - a) * sx) * (1 - sy) + (c + (G0[Y1 + X1] - c) * sx) * sy; }; };
    const w1 = noise(5, 5), w2 = noise(11, 11), w3 = noise(27, 27), w4 = noise(5, 6), w5 = noise(64, 64), WX = new Float32Array(n * n), WY = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, o = y * n + x; WX[o] = u + w1(u, v) * 0.024 + w2(u, v) * 0.007 + w3(u, v) * 0.0025; WY[o] = v + w1(v + 0.37, u) * 0.018 + w2(v + 0.71, u) * 0.007 + w3(v + 0.2, u) * 0.0025; }
    // rock splits along a few directions it has in common: two sets of steep joints, faces leaning back, ledges
    const SET = [[1.35, 0.2], [-1.15, 0.3], [0.2, 0.85], [-0.1, -1.55]];
    // [cells along, cells up, relief, share of ledges, 1 = blocks (creases between them), -1 = scars (sharp ridges between them)]
    for (const [nx, ny, hb, led, sg] of [[5, 3, 1, 0.2, 1], [12, 7, 0.60, 0.3, -1], [27, 17, 0.27, 0.3, 1], [61, 43, 0.12, 0.25, -1]]) {
      const C = []; for (let i = 0; i < nx * ny; i++) { const g = SET[rnd() < led ? 3 : Math.floor(rnd() * 3)]; C.push([rnd(), rnd(), rnd() * 0.5, (g[0] + (rnd() - 0.5) * 0.5) * sg, (g[1] + (rnd() - 0.5) * 0.4) * sg, rnd() - 0.5]); }
      for (let o = 0; o < n * n; o++) { const u = (WX[o] + 1) * nx, v = (WY[o] + 1) * ny, xi = Math.floor(u), yi = Math.floor(v), fx = u - xi, fy = v - yi; let a = -9, b = -9, t = 0;
        for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const c = C[((yi + j) % ny) * nx + ((xi + i) % nx)], dx = fx - i - c[0], dy = fy - j - c[1], dd = dx * dx + dy * dy, h = c[2] + c[3] * dx + c[4] * dy - dd * 0.12 - (dd > 0.4 ? (dd - 0.4) * (dd - 0.4) * 4 : 0); if (h > a) { b = a; a = h; t = c[5]; } else if (h > b) b = h; }
        const e = Math.max(0, 1 - (a - b) / 0.10); H[o] += a * hb * sg; T[o] += t * hb; if (sg > 0) K[o] += e * e * hb * 0.7; }
    }
    // ledges: broad beds of uneven thickness, each a little further back than the one below; then grain
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, o = y * n + x, q = (WY[o] + w4(u, v) * 0.035) * 6 + Math.sin(WY[o] * TAU * 2) * 0.35, f = q - Math.floor(q), m = Math.max(0, w4(v + 0.5, u) + 0.45);
      H[o] += (f < 0.8 ? f / 0.8 : (1 - f) / 0.2) * 0.36 * m + w5(u, v) * 0.030 + (rnd() - 0.5) * 0.022; }
    // how far a point stands in front of its surroundings, at three widths: open edges are light, corners and undersides dark
    const box = (A, w) => { const B = new Float32Array(n * n), D = new Float32Array(n * n), m = 1 / (2 * w + 1); for (let y = 0; y < n; y++) { let q = 0; for (let x = -w; x <= w; x++) q += A[y * n + ((x + n) % n)]; for (let x = 0; x < n; x++) { B[y * n + x] = q * m; q += A[y * n + ((x + w + 1) % n)] - A[y * n + ((x - w + n) % n)]; } }
      for (let x = 0; x < n; x++) { let q = 0; for (let y = -w; y <= w; y++) q += B[((y + n) % n) * n + x]; for (let y = 0; y < n; y++) { D[y * n + x] = q * m; q += B[((y + w + 1) % n) * n + x] - B[((y - w + n) % n) * n + x]; } } return D; };
    const b1 = box(H, 2), b2 = box(H, 8), b3 = box(H, 26), L = new Float32Array(n * n), out = new Uint8Array(n * n * 4), at = (x, y) => H[((y + n) % n) * n + ((x + n) % n)]; let m = 0;
    const soft = (v, k) => v / (1 + Math.abs(v) / k);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x, up = at(x, y - 2) - at(x, y + 2); L[o] = soft((H[o] - b1[o]) * 0.5 + (H[o] - b2[o]) * 0.42 + (H[o] - b3[o]) * 0.40 + T[o] * 0.16 + soft(up * 0.7, 0.14), 0.42); m += L[o]; }
    m /= n * n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const dx = (at(x + 1, y) - at(x - 1, y)) * 12, dy = (at(x, y + 1) - at(x, y - 1)) * 12, l = 1 / Math.sqrt(1 + dx * dx + dy * dy), o = y * n + x, q = o * 4;
      out[q] = 128 - dx * l * 127; out[q + 1] = 128 - dy * l * 127; out[q + 2] = Math.max(0, Math.min(255, (0.5 + L[o] - m) * 255)); out[q + 3] = Math.max(0, Math.min(1, K[o] - (H[o] - b2[o]) * 1.2)) * 255; }
    return out;
  }

  /* ---------- uniforms ---------- */
  const flat = (r, g, b, a) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };
  G.U = {
    // 0 by day … 1 at night: pale sand must not glow under the moon's lifted light
    gNight: { get value() { const e = RJ.world.sunElev; return e == null ? 0 : 1 - RJ.smooth(-7, 5, e); }, set value(v) { /* follows the sun */ } },
    gNoise: { value: null }, gCanopy: { value: null }, gFields: { value: null }, gRelief: { value: null }, gCliff: { value: null },
    gTGrass: { value: null }, gTRock: { value: null }, gTSand: { value: null }, gTSnow: { value: null }
  };
  G.init = function () {
    if (G.ready) return; G.ready = true;
    const gen = RJ.world.gen, an = Math.min(4, RJ.aniso ? RJ.aniso() : 4);
    G.U.gNoise.value = dataTex(gen.noiseTile(), 256, 1);
    G.U.gCanopy.value = dataTex(canopyTex(512), 512, an);
    G.U.gFields.value = dataTex(fieldsTex(1024), 1024, an);
    G.U.gRelief.value = dataTex(reliefTex(512), 512, an);
    G.U.gCliff.value = dataTex(cliffTex(512), 512, an);
    for (const k of ["gTGrass", "gTRock", "gTSand", "gTSnow"]) G.U[k].value = flat(128, 128, 128, 255);
    pack();
  };
  /** Photo detail, packed: rg = normal, b = brightness around its own mean, so no colour of the photo reaches the land. */
  function pack() {
    const DIR = "assets/tex/", n = 512, L = new THREE.TextureLoader();
    const one = (key, name) => {
      let left = 2, A, N; const go = () => { if (--left || !A || !N) return;
        const px = (img) => { const c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(img, 0, 0, n, n); return g.getImageData(0, 0, n, n).data; };
        const a = px(A.image), b = px(N.image), out = new Uint8Array(n * n * 4); let m = 0;
        for (let i = 0; i < a.length; i += 4) m += a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
        m /= n * n;
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, o = ((n - 1 - y) * n + x) * 4; out[o] = b[i]; out[o + 1] = b[i + 1]; out[o + 2] = Math.max(0, Math.min(255, (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / m * 128)); out[o + 3] = 255; }
        G.U[key].value = dataTex(out, n, RJ.aniso ? RJ.aniso() : 4);
        A.dispose(); N.dispose();
      };
      L.load(DIR + name + "_albedo.jpg", (t) => { A = t; go(); }, undefined, go); L.load(DIR + name + "_normal.jpg", (t) => { N = t; go(); }, undefined, go);
    };
    // spread over a few tasks so no single one blocks for long
    [["gTGrass", "grass"], ["gTRock", "cliff"], ["gTSand", "sand"], ["gTSnow", "snow"]].forEach(([k, v], i) => setTimeout(() => one(k, v), i * 40));
  }
  G.attach = (u) => Object.assign(u, G.U);

  /* ---------- shader ---------- */
  G.VPARS = "attribute vec4 cov0; attribute vec4 cov1; attribute vec2 aux; varying vec4 vCov0; varying vec4 vCov1; varying vec2 vAux;";
  G.VMAIN = "vCov0 = cov0; vCov1 = cov1; vAux = aux;";
  /* The same land from more than ~10 km away: the terms that are smaller than a pixel there are left at their mean, the
   * rest is the full surface's own colours and thresholds, so the two meet without a seam. The detail level is
   * picked by hand (lw = log2 of the metres a pixel covers): anisotropic filtering was most of the cost from high up. */
  G.FARGLSL = [
    "vec3 rjGroundFar(vec3 P, vec3 N, float lw, vec3 vc, out vec3 dN) {",
    "  vec2 p = P.xz; float forest = vCov0.x, farm = vCov0.y, dry = vCov0.z, wet = vCov0.w, rockV = vCov1.x, snowV = vCov1.y, spec = vCov1.w; dN = vec3(0.0);",
    "  vec4 nA = texture2DLodEXT(gNoise, p / 7300.0, lw - 4.83), nB = texture2DLodEXT(gNoise, vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / 1310.0, lw - 2.36), rl = vec4(0.5, 0.5, 0.374, 0.374);",
    "  if (lw < 7.4) rl = mix(texture2DLodEXT(gRelief, vec2(p.x * 0.94 + p.y * 0.34, p.y * 0.94 - p.x * 0.34) / 2350.0, lw - 2.20), rl, clamp(lw * 1.25 - 8.25, 0.0, 1.0));", // finer than a pixel beyond this
    "  float slope = 1.0 - clamp(N.y, 0.0, 1.0), rk = smoothstep(0.015, 0.16, slope) * (1.0 - spec) * 0.72 * (1.0 - vCov1.z);",
    "  vec2 rn = rl.rg * 2.0 - 1.0; rn = vec2(rn.x * 0.94 - rn.y * 0.34, rn.x * 0.34 + rn.y * 0.94); dN.xz = rn * rk;",
    "  float slP = slope + rk * (dot(rn, N.xz) * inversesqrt(dot(N.xz, N.xz) + 1e-6) * 0.22 + (0.5 - rl.b) * 0.1), hi = P.y > 500.0 ? smoothstep(500.0, 1900.0, P.y) : 0.0;",
    "  vec3 c = mix(vec3(0.265, 0.345, 0.150), vec3(0.385, 0.430, 0.215), nB.r);",
    "  c = mix(c, vec3(0.200, 0.310, 0.135), clamp((wet + (nA.b - 0.5) * 0.5 - 0.5) * 2.5, 0.0, 1.0) * 0.7);",
    "  float dr = dry * 1.5 + (nA.g - 0.5) * 0.55 + (nB.g - 0.5) * 0.45 - wet * 0.35 + 0.12 + hi * 0.35;",
    "  c = mix(c, vec3(0.475, 0.430, 0.255), clamp((dr - 0.17) * 1.64, 0.0, 1.0) * 0.8);",
    "  c = mix(c, vec3(0.400, 0.330, 0.235), clamp((nB.b + dry * 0.25 - 0.76) * 5.4, 0.0, 1.0) * 0.55) * (0.90 + 0.20 * nB.a);",
    "  if (vAux.x > 9.5) { vec3 g = mix(vec3(0.640, 0.490, 0.225), vec3(0.520, 0.420, 0.200), nB.r); g = mix(g, vec3(0.395, 0.405, 0.180), smoothstep(0.50, 0.74, nA.b * 0.45 + nB.g * 0.55) * 0.75); g = mix(g, vec3(0.585, 0.365, 0.215), smoothstep(0.60, 0.72, nB.b) * 0.7);", // golden grassland (Zambara): straw, green hollows, red earth
    "    c = mix(c, g * (0.90 + 0.20 * nB.a), smoothstep(0.28, 0.62, (vAux.x - 9.0) * 0.05 + (nB.a - 0.5) * 0.5)); }",
    "  float ds = smoothstep(0.40, 0.54, dry + (nB.b - 0.5) * 0.34 + (nA.r - 0.5) * 0.24);",
    "  if (ds > 0.0) { vec3 s = mix(vec3(0.735, 0.605, 0.430), vec3(0.620, 0.425, 0.285), smoothstep(0.25, 0.85, nA.b * 0.65 + nB.g * 0.35));",
    "    s = mix(s, vec3(0.545, 0.470, 0.375), smoothstep(0.55, 0.8, nB.r) * 0.6) * (0.88 + 0.24 * mix(rl.b, 0.5, 0.45));",
    "    c = mix(c, mix(s, vec3(0.330, 0.325, 0.205), smoothstep(0.80, 0.92, rl.a) * 0.4), ds); }",
    "  float hedge = 0.0;",
    "  if (farm > 0.02) { float fm = smoothstep(0.0, 0.05, farm * 1.1 - 0.05 - (nA.b * 0.6 + nB.a * 0.4) * 0.9);",
    "    if (fm > 0.0) { vec4 f = texture2DLodEXT(gFields, p / 5200.0, lw - 2.34); hedge = f.a * fm; c = mix(c, mix(f.rgb * mix(vec3(0.92, 1.0, 0.9), vec3(1.08, 1.0, 0.95), nA.g), c, 0.18), fm); } }",
    "  float wo = hedge;",
    "  if (forest > 0.01) { float e = forest * 1.12 - 0.06 - (nA.r * 0.5 + nB.g * 0.5); wo = max(wo, smoothstep(-0.02, 0.03, e)); c *= 1.0 - 0.38 * smoothstep(-0.07, 0.0, e); }",
    "  if (wo > 0.0) { vec4 k = vec4(0.5, 0.5, 0.715, 0.5); if (lw < 6.6) k = texture2DLodEXT(gCanopy, p / 640.0 + nA.zw * 0.5, lw - 0.32); float cold = clamp(smoothstep(250.0, 900.0, P.y) + (nB.b - 0.5) * 0.9, 0.0, 1.0);",
    "    vec3 t = mix(mix(vec3(0.195, 0.265, 0.115), vec3(0.290, 0.330, 0.140), k.a), mix(vec3(0.115, 0.180, 0.115), vec3(0.175, 0.225, 0.130), k.a), cold) * ((0.42 + 0.95 * k.b) * (0.86 + 0.28 * nB.r));",
    "    c = mix(c, t, wo); dN.xz = mix(dN.xz, dN.xz * 0.5 + (k.rg * 2.0 - 1.0) * 0.75, wo); }",
    "  float rt = slP + rockV * 0.13 * (1.0 - farm) + (rl.b - 0.5) * 0.10 - wo * 0.05;",
    "  if (rt > 0.15) { float rock = smoothstep(0.225, 0.300, rt) * (1.0 - spec * 0.7), scree = smoothstep(0.150, 0.215, rt) * (1.0 - rock) * smoothstep(0.05, 0.35, rockV + ds * 0.5 + smoothstep(900.0, 1700.0, P.y));",
    "    float st = texture2DLodEXT(gNoise, vec2((P.y + (nB.r - 0.5) * 90.0) / 610.0, 0.37), max(lw - 1.25, 0.0) * 0.5).g, fl = smoothstep(0.45, 0.85, N.y);",
    "    c = mix(c, mix(vec3(0.455, 0.430, 0.390), vec3(0.560, 0.450, 0.340), ds), scree * 0.85);",
    "    float red = smoothstep(0.28, 0.5, dry); vec3 q = mix(mix(vec3(0.365, 0.358, 0.346), vec3(0.520, 0.494, 0.452), mix(0.5, st, 0.55)) * mix(vec3(0.97, 0.99, 1.02), vec3(1.07, 1.0, 0.91), smoothstep(0.45, 0.85, nB.g)), mix(vec3(0.480, 0.310, 0.220), vec3(0.635, 0.500, 0.370), smoothstep(0.25, 0.8, mix(0.5, st, 0.6))), red);",
    "    c = mix(c, q * ((0.70 + 0.60 * mix(0.5, rl.b, fl)) * (0.88 + 0.24 * mix(0.5, rl.a, fl))), rock); dN *= 1.0 + 0.15 * rock; }",
    "  if (vCov1.z > 0.1) { float sb = smoothstep(0.32, 0.55, vCov1.z + (nB.a - 0.5) * 0.25) * (1.0 - smoothstep(0.225, 0.300, rt)); c = mix(c, mix(vec3(0.760, 0.690, 0.535), vec3(0.690, 0.600, 0.445), nB.r), sb); }",
    "  if (snowV > 0.01) { float sn = smoothstep(0.10, 0.34, snowV * 1.5 - 0.25 + (nB.r - 0.5) * 0.34 + (0.5 - rl.b) * 0.40) * (1.0 - smoothstep(0.30, 0.42, slP + (rl.b - 0.5) * 0.16 - snowV * 0.05)) * (1.0 - wo * 0.55);",
    "    c = mix(c, mix(vec3(0.800, 0.850, 0.925), vec3(0.930, 0.945, 0.965), 0.35 + 0.65 * rl.b), sn); dN *= 1.0 - 0.45 * sn; spec *= 1.0 - sn; }",
    "  if (spec > 0.004) { float w = smoothstep(0.05, 0.75, spec); c = mix(c, vc * (0.84 + 0.32 * mix(0.5, rl.b, 0.5)), w); dN *= 1.0 - w * 0.4; }",
    "  return c; }"
  ].join("\n");
  G.GLSL = [
    "uniform float gNight; vec3 rjNite(vec3 a) { float l = max(dot(a, vec3(0.30, 0.59, 0.11)), 0.001), t = l < 0.24 ? l : 0.24 + (l - 0.24) * 0.22; return a * mix(1.0, t / l, gNight); }",
    "uniform sampler2D gNoise; uniform sampler2D gCanopy; uniform sampler2D gFields; uniform sampler2D gRelief; uniform sampler2D gCliff;",
    "#ifdef RJ_GLOW", "#define RJ_CR(uv, s, l) texture2DLodEXT(gCliff, uv, lc - l)", "#define RJ_NK 300.0", "#define RJ_NC 5500.0", "#else", "#define RJ_CR(uv, s, l) texture2DGradEXT(gCliff, uv, gx / s, gy / s)", "#define RJ_NK 1500.0", "#define RJ_NC 13000.0", "#endif",
    "#ifndef RJ_GLOW", "uniform sampler2D gTGrass; uniform sampler2D gTRock; uniform sampler2D gTSand; uniform sampler2D gTSnow;", "#endif",
    "#ifdef RJ_FAR", "#define RJ_KN -1.0", "#else", "#define RJ_KN 160.0", "#endif",
    "varying vec4 vCov0; varying vec4 vCov1; varying vec2 vAux;",
    // P world position, N mesh normal, D distance, vc regional colour. Out: dN normal offset (world), gl gloss, wat water
    "vec3 rjGround(vec3 P, vec3 N, float D, vec3 vc, out vec3 dN, out float gl, out float wat) {",
    "  vec2 p = P.xz; vec3 dPx = dFdx(P), dPy = dFdy(P); dN = vec3(0.0); gl = 0.0; wat = 0.0;",
    "  float near = 1.0 - smoothstep(60.0, 620.0, D), mid = 1.0 - smoothstep(900.0, 4200.0, D), farK = smoothstep(1200.0, 6500.0, D);",
    "  float forest = vCov0.x, farm = vCov0.y, dry = vCov0.z, wet = vCov0.w, rockV = vCov1.x, snowV = vCov1.y, sandV = vCov1.z, spec = vCov1.w;",
    "  vec4 nA = texture2D(gNoise, p / 7300.0), nB = texture2D(gNoise, vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6) / 1310.0), nC = vec4(0.5);",
    "  if (D < RJ_NC) nC = mix(texture2D(gNoise, vec2(p.x * 0.28 - p.y * 0.96, p.x * 0.96 + p.y * 0.28) / 233.0), nC, smoothstep(RJ_NC * 0.69, RJ_NC, D));",
    "  vec4 rl = texture2D(gRelief, vec2(p.x * 0.94 + p.y * 0.34, p.y * 0.94 - p.x * 0.34) / 2350.0);",
    "  float nk = 1.0 - smoothstep(RJ_NK * 0.4, RJ_NK, D); vec4 nF = vec4(0.5); if (nk > 0.0) { nF = mix(nF, texture2D(gNoise, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) / 37.0), nk); nC += (nF.gbar - 0.5) * vec4(0.20, 0.30, 0.26, 0.55); }",
    "  float slope = 1.0 - clamp(N.y, 0.0, 1.0);",
    // erosion relief stands in for the slopes a coarse mesh can't carry; it fades in with distance on hilly ground
    "  float hill = smoothstep(0.015, 0.16, slope) * (1.0 - spec);",
    "  vec2 rn = rl.rg * 2.0 - 1.0; rn = vec2(rn.x * 0.94 - rn.y * 0.34, rn.x * 0.34 + rn.y * 0.94);",
    "  float rk = hill * (0.22 + 0.5 * farK) * (1.0 - sandV);",
    "  dN.xz += rn * rk; float slP = slope + rk * (dot(rn, normalize(N.xz + 1e-4)) * 0.22 + (0.5 - rl.b) * 0.1);",
    // open ground: several greens, drying to straw, bare soil in patches
    "  float a1 = nA.g, a2 = nB.r, a3 = nC.b, a4 = nC.a;",
    "  vec3 c = mix(vec3(0.265, 0.345, 0.150), vec3(0.385, 0.430, 0.215), a2);",
    "  c = mix(c, vec3(0.200, 0.310, 0.135), smoothstep(0.45, 0.95, wet + (nA.b - 0.5) * 0.5) * 0.7);",
    "  float dr = dry * 1.5 + (a1 - 0.5) * 0.55 + (nB.g - 0.5) * 0.45 - wet * 0.35 + 0.12 + smoothstep(500.0, 1900.0, P.y) * 0.35;",
    "  c = mix(c, vec3(0.475, 0.430, 0.255), smoothstep(0.1, 0.85, dr) * 0.8);",
    "  c = mix(c, vec3(0.400, 0.330, 0.235), smoothstep(0.78, 0.90, nB.b + (a4 - 0.5) * 0.7 + dry * 0.25) * 0.62);",
    // tufts: straw and deep green side by side, more of the one or the other from place to place
    "  { float tf = (nF.r - 0.5) * 1.3 + (nF.a - 0.5) * 0.9; c *= vec3(1.0 + tf * 0.46, 1.0 + tf * 0.36, 1.0 + tf * 0.24); }",
    "  c *= (0.80 + 0.40 * a3) * (0.90 + 0.20 * nB.a);",
    // desert: pale sand to red earth, gravel flats, scrub in the washes
    "  if (vAux.x > 9.5) { vec3 g = mix(vec3(0.640, 0.490, 0.225), vec3(0.520, 0.420, 0.200), nB.r); g = mix(g, vec3(0.395, 0.405, 0.180), smoothstep(0.50, 0.74, nA.b * 0.45 + nB.g * 0.55) * 0.75); g = mix(g, vec3(0.585, 0.365, 0.215), smoothstep(0.60, 0.72, nB.b) * 0.7);", // golden grassland (Zambara): straw, green hollows, red earth
    "    c = mix(c, g * (0.80 + 0.40 * a3) * (0.90 + 0.20 * nB.a) * (1.0 + (nF.r - 0.5) * 0.5), smoothstep(0.28, 0.62, (vAux.x - 9.0) * 0.05 + (nB.a - 0.5) * 0.5)); }",
    "  float ds = smoothstep(0.40, 0.54, dry + (nB.b - 0.5) * 0.34 + (nA.r - 0.5) * 0.24);",
    "  if (ds > 0.0) {",
    "    vec3 s = mix(vec3(0.735, 0.605, 0.430), vec3(0.620, 0.425, 0.285), smoothstep(0.25, 0.85, nA.b * 0.65 + nB.g * 0.35));",
    "    s = mix(s, vec3(0.545, 0.470, 0.375), smoothstep(0.55, 0.8, nB.r + (a3 - 0.5) * 0.3) * 0.6);",
    "    s *= 0.88 + 0.24 * mix(rl.b, a4, 0.45);",
    "    float scr = smoothstep(0.62, 0.70, a4 * 0.62 + a3 * 0.2 + rl.a * 0.18) * (1.0 - smoothstep(0.6, 0.98, dry + (nA.g - 0.5) * 0.4)) + smoothstep(0.80, 0.92, rl.a + (a4 - 0.5) * 0.3) * 0.55;",
    "    s = mix(s, vec3(0.330, 0.325, 0.205), clamp(scr, 0.0, 1.0) * 0.72);",
    "    c = mix(c, s, ds); }",
    // farmland
    "  float hedge = 0.0;",
    "  if (farm > 0.02) {",
    "    float fm = smoothstep(0.0, 0.05, farm * 1.1 - 0.05 - (nA.b * 0.6 + nB.a * 0.4) * 0.9);",
    "    if (fm > 0.0) { vec4 f = texture2D(gFields, p / 5200.0); vec3 fc = f.rgb * mix(vec3(0.92, 1.0, 0.9), vec3(1.08, 1.0, 0.95), a1); fc = mix(fc, c, 0.18); hedge = f.a * fm; c = mix(c, fc * (0.92 + 0.16 * a4), fm); } }",
    // woodland: the canopy from above, with a shaded fringe on the ground around it
    "  float e = forest * 1.12 - 0.06 - (nA.r * 0.5 + nB.g * 0.5) + (a3 - 0.5) * 0.07;",
    "  float riv = 1.0 - smoothstep(1.6, 3.4, abs(vAux.x) + (nC.g - 0.5) * 1.8); riv *= step(6.0, vAux.y) * (1.0 - smoothstep(0.3, 0.6, dry)) * (1.0 - spec) * (1.0 - smoothstep(700.0, 1400.0, P.y));",
    "  float wo = max(max(smoothstep(-0.02, 0.03, e) * step(0.01, forest), hedge), riv * smoothstep(0.35, 0.6, nC.r + nB.b * 0.4));",
    "  c *= 1.0 - 0.38 * smoothstep(100.0, 500.0, D) * smoothstep(-0.07, 0.0, e) * step(0.01, forest);",
    "  if (wo > 0.0) {",
    "    vec3 t = vec3(0.0); vec2 kn = vec2(0.0);",
    // close to, only the forest floor shows: the crowns are not even looked up
    "    if (D > RJ_KN || hedge > 0.0) { vec4 k = texture2D(gCanopy, p / 640.0 + nA.zw * 0.5); kn = k.rg * 2.0 - 1.0;",
    "    float cold = clamp(smoothstep(250.0, 900.0, P.y) + (nB.b - 0.5) * 0.9, 0.0, 1.0);",
    "    t = mix(mix(vec3(0.195, 0.265, 0.115), vec3(0.290, 0.330, 0.140), k.a), mix(vec3(0.115, 0.180, 0.115), vec3(0.175, 0.225, 0.130), k.a), cold);",
    "    t = mix(t, vec3(0.375, 0.330, 0.140), smoothstep(0.86, 0.97, k.a) * (1.0 - cold) * 0.6);",
    "    t *= (0.42 + 0.95 * k.b) * (0.86 + 0.28 * nB.r); }",
    // among the trees themselves: leaf litter and moss, not the crowns seen from the air
    "#ifndef RJ_FAR",
    "    float fl = 1.0 - smoothstep(160.0, 620.0, D); if (fl > 0.0) { vec3 lf = mix(vec3(0.395, 0.320, 0.215), vec3(0.275, 0.345, 0.150), smoothstep(0.43, 0.60, a3 * 0.6 + a4 * 0.4)) * (0.62 + 0.42 * a4 + 0.32 * nF.b); t = mix(t, lf, fl * (1.0 - hedge * 0.6)); kn *= 1.0 - fl; }",
    "#endif",
    "    c = mix(c, t, wo); dN.xz = mix(dN.xz, dN.xz * 0.5 + kn * mix(0.95, 0.75, farK), wo); }",
    // rock: slope, spurs and height, broken along the crags' own ledges and joints
    "  float rt = slP + rockV * 0.13 * (1.0 - farm) + (rl.b - 0.5) * 0.10 + (a3 - 0.5) * 0.07 - wo * 0.05;",
    // the face is drawn from the side it looks to; the border between two sides runs ragged, like a break in the rock
    "  bool upF = false, xF = false; vec2 u0 = p, gx = vec2(0.0), gy = vec2(0.0); vec4 r1 = vec4(0.5, 0.5, 0.5, 0.0); float k1 = 0.0, lc = 0.0;",
    "  if (rt > 0.155) { upF = N.y + (nC.r - 0.5) * 0.16 > 0.68; xF = abs(N.x) + (nC.g - 0.5) * 0.30 * (1.0 - N.y) > abs(N.z); u0 = upF ? p : xF ? P.zy : P.xy;",
    "#ifdef RJ_GLOW",
    "    lc = 0.5 * log2(dot(dPx, dPx) + 1e-9) + 9.2;",
    "#else",
    // explicit gradients: the projection switches between neighbouring pixels, which would confuse mip selection
    "    gx = upF ? dPx.xz : xF ? dPx.zy : dPx.xy; gy = upF ? dPy.xz : xF ? dPy.zy : dPy.xy;",
    "#endif",
    "    if (D < 10500.0) { k1 = 1.0 - smoothstep(6000.0, 10500.0, D); r1 = RJ_CR((u0 + (nB.rg - 0.5) * 16.0) / 290.0, 290.0, 8.18); rt += ((r1.b - 0.5) * 0.17 - r1.a * 0.03) * k1; } }",
    "  float rock = smoothstep(0.225, 0.275, rt) * (1.0 - spec * 0.7), scree = smoothstep(0.150, 0.215, rt) * (1.0 - rock) * smoothstep(0.05, 0.35, rockV + ds * 0.5 + smoothstep(900.0, 1700.0, P.y));",
    "  c = mix(c, mix(vec3(0.455, 0.430, 0.390), vec3(0.560, 0.450, 0.340), ds) * (0.72 + 0.56 * a4), scree * 0.85);",
    "  vec3 rn3 = vec3(0.0);",
    "  if (rock > 0.0) {",
    // beds dip gently across the country; in dry land they show as coloured layers, elsewhere only faintly
    "    float red = smoothstep(0.28, 0.5, dry), hx = P.y + dot(p, vec2(0.10, 0.06)) * (1.0 - red * 0.7) + (nB.r - 0.5) * 34.0 + (r1.b - 0.5) * 9.0, st = 0.5 + (nA.b + nB.a - 1.0) * 0.45, st2 = 0.5, cr = 0.5 + (r1.b - 0.5) * 1.25 * k1, ck = r1.a * k1;",
    "    vec2 n2 = (r1.rg * 2.0 - 1.0) * 1.05 * k1;",
    "    if (red > 0.0) { st = mix(st, texture2D(gNoise, vec2(hx / 610.0, 0.37)).g, 0.85 * red); if (mid > 0.0) st2 = mix(0.5, texture2D(gNoise, vec2(hx / 118.0, 0.11)).b, mid * red); }",
    // small blocks close by, buttresses and gullies from further off: never both
    "#ifdef RJ_GLOW",
    "    float m2 = 1.0 - smoothstep(160.0, 420.0, D);", // Low: the small blocks right in front only
    "#else",
    "    float m2 = 1.0 - smoothstep(500.0, 1100.0, D), bg = smoothstep(1100.0, 2400.0, D) * k1;",
    "#endif",
    "    if (m2 > 0.0) { vec4 r2 = RJ_CR(vec2(0.31 - u0.x / 53.0, u0.y / 53.0 + 0.31), 53.0, 5.73); cr += (r2.b - 0.5) * 0.85 * m2; n2 += vec2(1.0 - r2.r * 2.0, r2.g * 2.0 - 1.0) * 0.8 * m2; ck = max(ck, r2.a * m2 * 0.8); }",
    "#ifndef RJ_GLOW",
    "    if (bg > 0.0) { vec4 r0 = RJ_CR(u0 / 1330.0 + 0.57, 1330.0, 10.38); cr += (r0.b - 0.5) * 0.95 * bg; n2 += (r0.rg * 2.0 - 1.0) * 0.7 * bg; }",
    // the grain of the stone itself: photo rock at two scales, close up
    "    if (near > 0.0) { vec4 r3 = texture2DGradEXT(gTRock, u0 / 7.3, gx / 7.3, gy / 7.3); cr += (r3.b - 0.5) * 0.7 * near; n2 += (r3.rg * 2.0 - 1.0) * 0.8 * near;",
    "      float cl = 1.0 - smoothstep(40.0, 220.0, D); if (cl > 0.0) { vec4 r4 = texture2DGradEXT(gTRock, u0.yx / 1.7, gx.yx / 1.7, gy.yx / 1.7); cr += (r4.b - 0.5) * 0.6 * cl; n2 += (r4.gr * 2.0 - 1.0) * 0.5 * cl; } }",
    "#endif",
    "    rn3 = upF ? vec3(n2.x, 0.0, n2.y) : xF ? vec3(0.0, n2.y, n2.x) : vec3(n2.x, n2.y, 0.0);",
    "    vec3 q = mix(vec3(0.365, 0.358, 0.346), vec3(0.520, 0.494, 0.452), st) * mix(vec3(0.97, 0.99, 1.02), vec3(1.07, 1.0, 0.91), smoothstep(0.45, 0.85, nB.g));",
    "    q = mix(q, mix(vec3(0.480, 0.310, 0.220), vec3(0.635, 0.500, 0.370), smoothstep(0.25, 0.8, st * 0.55 + st2 * 0.45)), red);",
    "    q *= 0.90 + 0.20 * st2;",
    // rain has run down the steep faces for ages; soil and moss sit in the joints where it is not too dry or too high
    "    float sf = 1.0 - smoothstep(0.30, 0.65, N.y); q *= 1.0 - 0.24 * sf * smoothstep(0.54, 0.70, nC.r) * (0.4 + 1.2 * r1.b);",
    "    q = mix(q, vec3(0.215, 0.235, 0.130), ck * ck * 0.75 * (1.0 - red) * (1.0 - smoothstep(900.0, 1900.0, P.y)));",
    "    float flat_ = 1.0 - sf; q *= clamp(0.30 + 1.40 * cr, 0.22, 1.7) * (0.70 + 0.60 * mix(0.5, rl.b, flat_)) * (0.88 + 0.24 * mix(0.5, rl.a, flat_));",
    "    c = mix(c, q, rock); dN = mix(dN, dN * mix(0.35, 1.1, flat_) + rn3 * 0.85, rock); wat = rock; }",
    // beach sand, wet at the waterline
    "  float sb = smoothstep(0.32, 0.55, sandV + (nC.g - 0.5) * 0.35 + (nB.a - 0.5) * 0.25) * (1.0 - rock);",
    "  vec3 snd = mix(vec3(0.760, 0.690, 0.535), vec3(0.690, 0.600, 0.445), a2) * (0.93 + 0.14 * a4); c = mix(c, snd, sb);",
    "#ifndef RJ_FAR",
    "  float wt = smoothstep(2.4, 0.4, P.y + (nC.b - 0.5) * 1.6) * (1.0 - rock * 0.5); c *= 1.0 - 0.42 * wt; gl = wt * 0.35;",
    "  if (P.y < -1.0) c = mix(c, vec3(0.42, 0.42, 0.33), smoothstep(-1.0, -20.0, P.y) * 0.8);",
    "#endif",
    // snow: settles on gentle ground above a ragged line, stays off steep rock and lies deeper in the gullies
    "  if (snowV > 0.01) {",
    "    float sc = snowV * 1.5 - 0.25 + (nB.r - 0.5) * 0.34 + (a3 - 0.5) * 0.22 + (0.5 - rl.b) * 0.40; float sn = smoothstep(0.10, 0.34, sc) * (1.0 - smoothstep(0.30, 0.42, slP + (a4 - 0.5) * 0.10 + (rl.b - 0.5) * 0.16 - snowV * 0.05 - rn3.y * 0.20 * (1.0 - smoothstep(0.55, 0.85, slope))));",
    "    vec3 sw = mix(vec3(0.800, 0.850, 0.925), vec3(0.930, 0.945, 0.965), 0.35 + 0.65 * rl.b) * (0.96 + 0.06 * a4);",
    "    sn *= 1.0 - wo * 0.55; c = mix(c, sw, sn); dN = mix(dN, dN * 0.55, sn); gl = max(gl, sn * 0.12); spec *= 1.0 - sn; }",
    // towns, ash, glacier ice, landmark ground: the regional colour, given the same grain as everything else
    "  if (spec > 0.004) { float w = smoothstep(0.05, 0.75, spec + (a3 - 0.5) * 0.3 * (1.0 - spec)); c = mix(c, vc * (0.84 + 0.32 * mix(a4, rl.b, 0.5)), w); dN *= 1.0 - w * 0.4; }",
    // close-up grain
    "#ifndef RJ_GLOW",
    "  if (mid > 0.0) { float open = (1.0 - rock); vec2 g2 = vec2(p.x * 0.6 - p.y * 0.8, p.x * 0.8 + p.y * 0.6);",
    "    vec4 t1 = sb > 0.5 || ds > 0.6 ? texture2D(gTSand, g2 / 31.0) : snowV > 0.6 ? texture2D(gTSnow, g2 / 31.0) : texture2D(gTGrass, g2 / 31.0);",
    "    float dt = (t1.b - 0.5) * 0.75 * mid; vec2 dn = (t1.rg * 2.0 - 1.0) * 0.5 * mid;",
    "    if (near > 0.0) { vec4 t2 = sb > 0.5 || ds > 0.6 ? texture2D(gTSand, p / 5.3) : snowV > 0.6 ? texture2D(gTSnow, p / 5.3) : texture2D(gTGrass, p / 5.3); dt += (t2.b - 0.5) * 0.9 * near; dn += (t2.rg * 2.0 - 1.0) * 0.7 * near; }",
    "    c *= 1.0 + dt * open * 1.3; dN.xz += vec2(dn.x, -dn.y) * open * (1.0 - wo * 0.6); }",
    "#endif",
    "  return c;",
    "}"
  ].join("\n");

  /** Near terrain on Low: the far shader's own light with the baked sun and sky visibility; no light loops, no photo detail. */
  function liteMaterial(W) {
    const F = W.farMat.uniforms, u = Object.assign({ sunDir: F.sunDir, sunCol: F.sunCol, skyAmb: F.skyAmb, gndAmb: F.gndAmb, fogCol: F.fogCol }, W.atmoUniforms(), W.waterU);
    G.attach(u); if (RJ.sat) RJ.sat.attach(u);
    return new THREE.ShaderMaterial({ uniforms: u, vertexColors: true, side: THREE.DoubleSide, defines: { RJ_GLOW: "" }, extensions: { derivatives: true, shaderTextureLOD: true },
      vertexShader: G.VPARS + " attribute vec3 shade; varying vec2 vShade; varying vec3 vC; varying vec3 vN; varying vec3 vW; " + W.GLSL_CURVE +
        " void main(){ " + G.VMAIN + " vShade = shade.xy; vC = color; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: ["uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyAmb; uniform vec3 gndAmb; uniform vec3 fogCol; uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams;",
        "varying vec2 vShade; varying vec3 vC; varying vec3 vN; varying vec3 vW;", RJ.sat ? RJ.sat.GLSL : "vec3 rjSat(vec3 b, vec2 p) { return b; }", G.GLSL, W.GLSL_FOGFAR || "",
        "void main(){ vec3 D = vW - cameraPosition; float L = length(D); vec3 n0 = normalize(vN), dN; float gl, wat;",
        "  vec3 alb = rjNite(rjSat(rjGround(vW, n0, L, vC, dN, gl, wat), vW.xz)), n = normalize(n0 + dN);",
        "  vec3 col = alb * (sunCol * vShade.x * max(dot(n, sunDir), 0.0) + mix(gndAmb, skyAmb, n.y * 0.5 + 0.5) * vShade.y * (1.0 + 0.3 * wat));",
        "  gl_FragColor = vec4(rjFogMix(col, D, L, fogCol), 1.0); }"].join("\n") });
  }
  /** Near terrain: per-fragment diffuse lighting with the baked sun visibility and occlusion, sun shadow map, giant and
   * cloud shadows. Phong instead of the old Standard material: same look on matte ground, no environment-map fetches. */
  G.nearMaterial = function (W, o) {
    if (o.low) return liteMaterial(W);
    const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 18, specular: 0x8f969c, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      G.attach(sh.uniforms);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\n" + G.VPARS + "\nattribute vec3 shade; varying vec2 vShade; varying vec3 vWP; varying vec3 vWN; varying float vVD;")
        .replace("#include <project_vertex>", "#include <project_vertex>\n" + G.VMAIN + "\nvShade = shade.xy; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = mat3(modelMatrix) * normal; vVD = -mvPosition.z;");
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vShade; varying vec3 vWP; varying vec3 vWN; varying float vVD;\n" + (RJ.sat ? RJ.sat.GLSL + "\n" : "") + G.GLSL + (o.giant ? "\nuniform vec4 rjGA[6]; uniform vec4 rjGB[6]; uniform float rjGN; uniform float rjGOn; uniform vec3 rjGSun;" : ""))
        .replace("#include <color_fragment>", "vec3 rjN0 = normalize(vWN), rjDN; float rjGl, rjWat; diffuseColor.rgb = rjGround(vWP, rjN0, vVD, vColor.rgb, rjDN, rjGl, rjWat);" + (RJ.sat ? "\ndiffuseColor.rgb = rjSat(diffuseColor.rgb, vWP.xz);" : "") + "\ndiffuseColor.rgb = rjNite(diffuseColor.rgb);")
        .replace("#include <specularmap_fragment>", "float specularStrength = rjGl;")
        .replace("#include <normal_fragment_maps>", "normal = normalize((viewMatrix * vec4(rjN0 + rjDN, 0.0)).xyz);")
        .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vShade.x; reflectedLight.directSpecular *= vShade.x; reflectedLight.indirectDiffuse *= (0.16 + 0.84 * vShade.y) * (2.3 + 0.9 * rjWat);\n" + (o.giant || ""));
      if (o.giant) Object.assign(sh.uniforms, { rjGA: W.giant.a, rjGB: W.giant.b, rjGN: W.giant.n, rjGOn: W.giant.on, rjGSun: W.giant.sun });
      if (RJ.sat) RJ.sat.attach(sh.uniforms);
      if (o.clouds) W.addCloudShadows(sh, "vWP");
    };
    m.customProgramCacheKey = () => "rjGround3" + (o.clouds ? "C" : "");
    return m;
  };
  /** Far terrain: the same surface and light as the near chunks (uniforms shared with W.farMat), drawn by the backdrop camera. */
  G.farMaterial = function (W, o) {
    const u = Object.assign({}, W.farMat.uniforms, { hole: { value: 0 }, rim: { value: 1e9 }, deepC: W.waterMat ? W.waterMat.uniforms.deep : { value: new THREE.Color(0.03, 0.11, 0.16) }, skyC: W.skyMat ? W.skyMat.uniforms.top : { value: new THREE.Color(0.3, 0.5, 0.8) } }, W.cloudShadowU, W.waterU);
    G.attach(u); if (RJ.sat) RJ.sat.attach(u);
    return new THREE.ShaderMaterial({
      uniforms: u, vertexColors: true, defines: Object.assign({ RJ_FAR: "" }, o.low ? { RJ_GLOW: "" } : {}), extensions: { derivatives: true, shaderTextureLOD: true },
      vertexShader: G.VPARS + " attribute float vis; varying float vVis; varying vec3 vC; varying vec3 vN; varying vec3 vW; " + W.GLSL_CURVE +
        " void main(){ " + G.VMAIN + " vVis = vis; vC = color; vN = normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; }",
      fragmentShader: [
        "uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 skyAmb; uniform vec3 gndAmb; uniform vec3 fogCol; uniform float hole; uniform float rim; uniform vec3 deepC; uniform vec3 skyC;",
        "uniform vec3 fogSunDir; uniform vec3 fogSunCol; uniform vec4 fogParams;",
        "varying float vVis; varying vec3 vC; varying vec3 vN; varying vec3 vW;",
        RJ.sat ? RJ.sat.GLSL : "vec3 rjSat(vec3 b, vec2 p) { return b; }",
        W.GLSL_CLOUDSHADOW, G.GLSL, G.FARGLSL, W.GLSL_SEA,
        "void main(){",
        "  float hd = length(vW.xz - cameraPosition.xz); if (hd < hole || hd > rim) discard;",
        "  vec3 D = vW - cameraPosition; float L = length(D); vec3 V = D / L, n0 = normalize(vN), dN = vec3(0.0), col = vec3(0.0); float gl, w0;",
        // far water: rivers follow the signed distance to the river line, the coast follows the true height; open water needs no land
        "  float rvE = fwidth(vAux.x), wat = max((1.0 - smoothstep(0.75 - rvE * 0.5, 1.25 + rvE * 0.5, abs(vAux.x))) * min(1.0, 0.8 / max(rvE, 0.001)), 1.0 - smoothstep(-3.0, 1.5, vAux.y));",
        "  vec3 sunL = sunCol * vVis * rjCloudShadow(vW);",
        "  vec2 gX = dFdx(vW.xz), gY = dFdy(vW.xz); float lw = 0.25 * log2(max(dot(gX, gX) * dot(gY, gY), 1e-6)) - 0.2;",
        "  if (wat < 0.996) { float nr = 1.0 - smoothstep(8500.0, 11000.0, L); vec3 alb = vec3(0.0), d2;",
        "    if (nr < 1.0) alb = rjGroundFar(vW, n0, lw, vC, dN);",
        "    if (nr > 0.0) { vec3 a2 = rjGround(vW, n0, L, vC, d2, gl, w0); alb = mix(alb, a2, nr); dN = mix(dN, d2, nr); }",
        "    alb = rjNite(rjSat(alb, vW.xz)); vec3 n = normalize(n0 + dN); col = alb * (sunL * max(dot(n, sunDir), 0.0) + mix(gndAmb, skyAmb, n.y * 0.5 + 0.5)); }",
        "  if (wat > 0.0) { vec3 N, R; float fr; vec3 wc = rjSea(vW, -V, L, L > 7000.0 ? rjWavesFar(vW.xz, lw) : rjWaves(vW.xz, 1.0, L), 1.0, deepC * (0.35 + 0.65 * clamp(length(sunCol) * 0.7, 0.0, 1.0)), sunL, sunDir, N, R, fr); col = mix(col, wc, wat); }",
        "  gl_FragColor = vec4(rjFogMix(col, D, L, fogCol), 1.0);",
        "}"
      ].join("\n").replace("void main(){", (W.GLSL_FOGFAR || "") + "\nvoid main(){")
    });
  };
  /** Low samples the generated maps bilinearly from the nearest mip, without anisotropic filtering: half the texture work or less. */
  G.setLite = function (on, fine) { const an = on ? 1 : RJ.aniso ? RJ.aniso() : 4, mf0 = on ? THREE.LinearMipmapNearestFilter : THREE.LinearMipmapLinearFilter;
    const wv = RJ.world.waterU && RJ.world.waterU.gWave.value; if (wv && wv.minFilter !== mf0) { wv.anisotropy = on ? 1 : 4; wv.minFilter = mf0; wv.needsUpdate = true; }
    for (const k of ["gNoise", "gCanopy", "gFields", "gRelief", "gCliff"]) { const t = G.U[k].value, a = k === "gNoise" ? 1 : an, mf = k === "gNoise" && !fine ? THREE.LinearMipmapNearestFilter : mf0; if (t && (t.anisotropy !== a || t.minFilter !== mf)) { t.anisotropy = a; t.minFilter = mf; t.needsUpdate = true; } } };
  G.tex = { canopyTex, fieldsTex, reliefTex, cliffTex, dataTex };
})(window.RJ);

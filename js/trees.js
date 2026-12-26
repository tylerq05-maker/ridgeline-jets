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

  /* ---------- foliage atlas: 4 × 2 cells, drawn on a 256 grid at K times the pixels ---------- */
  function atlas() {
    // trees stand several times life size (W.TREE_SCALE): twice the pixels and leaves half as big keep the foliage fine
    const K = 2, S = 256 * K, c = document.createElement("canvas"); c.width = S * 4; c.height = S * 2; const g = c.getContext("2d"), rnd = mul(2024);
    const cell = (i, fn) => { g.save(); g.beginPath(); g.rect((i % 4) * S, Math.floor(i / 4) * S, S, S); g.clip(); g.translate((i % 4) * S, Math.floor(i / 4) * S); g.scale(K, K); fn(); g.restore(); };
    const col = (r, gg, b, v) => `rgb(${(r * v) | 0},${(gg * v) | 0},${(b * v) | 0})`;
    const line = (x0, y0, x1, y1, w, st) => { g.strokeStyle = st; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
    g.lineCap = "round";
    // 0 spruce bough: a stem along x, side twigs swept towards the tip, needles in rows; darker underneath, fresh green tips
    cell(0, () => {
      for (let L0 = 0; L0 < 3; L0++) { const v0 = [0.5, 0.76, 1][L0], N = [30, 34, 36][L0];
        if (L0 === 1) line(0, 128, 236, 128, 4, "rgb(74,56,40)");
        for (let k = 0; k < N; k++) { const t = (k + rnd() * 0.6) / N, x = 2 + t * 232, sd = k % 2 ? 1 : -1, L = (Math.pow(1 - t, 0.8) * 104 + 9) * (0.62 + rnd() * 0.42), a = sd * (0.62 + rnd() * 0.34 - t * 0.2), ex = x + Math.cos(a) * L * 0.8, ey = 128 + Math.sin(a) * L;
          line(x, 128, ex, ey, 1.6, col(74, 60, 42, v0));
          const n = Math.max(5, Math.round(L / 2.3)); for (let q = 0; q < n; q++) { const u = (q + 0.5) / n, px = x + (ex - x) * u, py = 128 + (ey - 128) * u, tip = 0.8 + 0.34 * u, ln = (10.5 - 5 * u) * (0.8 + rnd() * 0.4);
            for (const w of [-1, 1]) { const b = a + w * (0.62 + rnd() * 0.3), v = v0 * tip * (0.8 + rnd() * 0.34); line(px, py, px + Math.cos(b) * ln, py + Math.sin(b) * ln, 1.75, col(94 + 20 * u, 126 + 12 * u, 80, v)); } } } }
    });
    // 1 pine: needle brushes on forked twigs, with air between them
    cell(1, () => { for (let k = 0; k < 9; k++) { const a = k * 0.698 + rnd() * 0.4, L = 60 + rnd() * 36; line(128, 132, 128 + Math.cos(a) * L, 132 + Math.sin(a) * L * 0.9, 3, "rgb(84,64,46)"); }
      for (let L0 = 0; L0 < 3; L0++) for (let k = 0; k < 24; k++) { const a0 = rnd() * 6.28, r0 = Math.sqrt(rnd()) * 97, cx = 128 + Math.cos(a0) * r0, cy = 128 + Math.sin(a0) * r0 * 0.9, v0 = [0.5, 0.78, 1.04][L0] * (1.12 - cy / 700);
        for (let q = 0; q < 46; q++) { const a = a0 + (rnd() - 0.5) * 4.4, L = 12 + rnd() * 13, v = v0 * (0.78 + rnd() * 0.42); line(cx, cy, cx + Math.cos(a) * L, cy + Math.sin(a) * L, 1.35, col(98, 122, 72, v)); } } });
    /* 2 oak, 3 birch, 5 shrub: twigs in three layers, the back one in the crown's own shade; every leaf has a point, a lit and
     * a darker half. Gaps between the twigs let the sky through and leave a ragged outline. */
    const leaf = (x, y, a, L, w, C, v) => { const c = Math.cos(a), s = Math.sin(a), tx = x + c * L, ty = y + s * L, mx = x + c * L * 0.42, my = y + s * L * 0.42;
      for (const h of [1, -1]) { g.fillStyle = col(C[0], C[1], C[2], v * (h > 0 ? 1.06 : 0.84)); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(mx - s * w * h, my + c * w * h, tx, ty); g.closePath(); g.fill(); } };
    const leaves = (N, step, sz, wd, C) => () => { for (let L0 = 0; L0 < 3; L0++) { const v0 = [0.46, 0.74, 1][L0];
      for (let k = 0; k < N[L0]; k++) { const a0 = (k + rnd() * 0.8) / N[L0] * 6.283 * 2.618, r0 = rnd() * 42, r1 = r0 + 46 + rnd() * (72 - r0 * 0.45), bend = (rnd() - 0.5) * 0.9; let x = 128 + Math.cos(a0) * r0, y = 128 + Math.sin(a0) * r0, px = x, py = y, i = 0;
        for (let q = r0; q < r1; q += step) { const u = (q - r0) / (r1 - r0), a = a0 + bend * u; x += Math.cos(a) * step; y += Math.sin(a) * step; if (Math.hypot(x - 128, y - 128) > 113) break; line(px, py, x, y, 1.6, col(86, 70, 50, v0)); px = x; py = y; i++;
          for (const sd of [1, -1]) { const b = a + sd * (0.75 + rnd() * 0.55), hue = rnd(), v = v0 * (0.82 + rnd() * 0.3) * (1.1 - y / 1100); leaf(x, y, b, sz * (0.75 + rnd() * 0.5), sz * wd, [C[0] + hue * 18, C[1] + hue * 6, C[2] - hue * 6], v); } }
        leaf(x, y, a0 + bend, sz * 1.1, sz * wd, C, v0 * 1.08); } } };
    cell(2, leaves([34, 32, 30], 6.4, 15, 0.52, [98, 122, 66])); cell(3, leaves([30, 28, 26], 6, 11.5, 0.6, [126, 138, 74])); cell(5, leaves([32, 30, 28], 5.6, 12, 0.5, [112, 120, 74]));
    // 4 palm frond
    cell(4, () => { const y = () => 128; for (let x = 2; x < 250; x += 3) { const L = Math.sin(Math.min(1, x / 90) * 1.57) * (1 - Math.pow(x / 256, 3)) * 100; for (const s of [-1, 1]) line(x, y(x), x + 34, y(x) + s * L * (0.85 + rnd() * 0.3), 4, col(126, 140, 70, 0.65 + rnd() * 0.5)); } for (let x = 0; x < 250; x += 6) line(x, y(x), x + 7, y(x + 7), 5, "rgb(150,140,84)"); });
    // 6 bark, 7 birch bark (opaque)
    // 6: upright plates between dark cracks that wander, split and meet; it repeats up the trunk, so every crack ends where it began
    cell(6, () => { g.fillStyle = "rgb(92,75,58)"; g.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 900; k++) { const x = rnd() * 256, y = rnd() * 256; line(x, y, x + (rnd() - 0.5) * 3, y + 5 + rnd() * 16, 0.8 + rnd() * 1.8, col(100, 83, 65, 0.72 + rnd() * 0.5)); }
      for (let k = 0; k < 34; k++) { const x0 = k * 7.55 + rnd() * 4, h = rnd() * 6.28, h2 = rnd() * 6.28, X = (y) => x0 + Math.sin(y / 256 * 6.2832 + h) * 1.4 + Math.sin(y / 256 * 6.2832 * 7 + h2) * 0.9, wd = 0.9 + rnd() * 1.7;
        for (let y = 0; y < 256; y += 4) { const v = Math.sin(y / 256 * 6.2832 * 3 + h2) + Math.sin(y / 256 * 6.2832 * 5 + h) * 0.7; if (v < -0.55) continue; const o = Math.min(1, 0.45 + v * 0.4); line(X(y) + wd, y, X(y + 4) + wd, y + 4, 1.2, col(120, 101, 80, 0.86 + 0.1 * o)); line(X(y), y, X(y + 4), y + 4, wd * o + 0.4, col(62, 49, 38, 1.12 - 0.2 * o)); } } });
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
      /** A leaf card with its own light: corners in order (u0,v0) (u1,v0) (u1,v1) (u0,v1); N(P) and shade(P, u) are asked at every corner,
       *  so the light runs over the crown instead of stopping at the edges of the cards. */
      card(P, cell, uvr, N, shade) {
        const U = [[uvr[0], uvr[2]], [uvr[1], uvr[2]], [uvr[1], uvr[3]], [uvr[0], uvr[3]]];
        for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...P[i]); nor.push(...N(P[i])); uv.push(...UV(cell, ...U[i])); col.push(...shade(P[i], U[i][0])); }
      },
      /** A trunk through points [x, y, z, radius]: the bark repeats along it, and it widens into its roots. */
      trunk(L, cell, k, every) { for (let i = 0; i + 1 < L.length; i++) { const a = L[i], b = L[i + 1], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / every)), at = (t) => [0, 1, 2, 3].map((m) => a[m] + (b[m] - a[m]) * t); for (let j = 0; j < n; j++) { const p = at(j / n), q = at((j + 1) / n); B.tube(p, q, p[3], q[3], cell, k); } } },
      tube(p, q, r0, r1, cell, k) {
        const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(...d), ax = Math.abs(d[1] / l) > 0.8 ? [1, 0, 0] : [0, 1, 0];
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
  const hue = (v, o) => [v * (1 + 0.07 * o), v * (1 + 0.02 * o), v * (1 - 0.10 * o)]; // outer foliage is a little warmer, the inside cooler
  /** Spruce and fir: rings of boughs, each two half cards folded along the stem like a roof, so it has body from the side and from above. */
  function conifer(seed, H, R, first, whorls, per, droop, taper) {
    const B = builder(), rnd = mul(seed), top = H * 0.985, y0 = H * first;
    B.trunk([[0, -1, 0, 0.72], [0, 1.1, 0, 0.44], [0, H * 0.5, 0, 0.2], [0, H * 0.93, 0, 0.02]], 6, 5, 3.2);
    const reach = (y) => R * (Math.pow(Math.max(0, 1 - (y - y0) / (top - y0)), taper) * 0.94 + 0.075), N = (P) => norm([P[0], 0.42 * Math.hypot(P[0], P[2]) + 0.35, P[2]]);
    const shade = (P) => { const q = Math.min(1.1, Math.hypot(P[0], P[2]) / Math.max(0.4, reach(P[1]))), h = Math.max(0, Math.min(1, (P[1] - y0) / (top - y0))), v = (0.36 + 0.68 * Math.pow(q, 1.2)) * (0.88 + 0.24 * h); return hue(v, q * 1.2 - 0.6); };
    for (let w = 0; w < whorls; w++) {
      const t = w / (whorls - 1), y = y0 + (top - y0) * (0.03 + 0.93 * (1 - Math.pow(1 - t, 1.3))), L = reach(y), n = Math.max(3, Math.round(per * (1 - t * 0.5))), a0 = w * 2.4 + rnd();
      for (let i = 0; i < n; i++) {
        const a = a0 + (i + (rnd() - 0.5) * 0.55) / n * 6.283, c = Math.cos(a), s = Math.sin(a), l = L * (0.74 + rnd() * 0.42), dr = droop * (0.6 + rnd() * 0.8) * (1 - t * 0.7) - t * t * 0.7, wd = Math.max(0.7, l * 0.86), fold = wd * (0.34 + rnd() * 0.16), y1 = y + (rnd() - 0.5) * H * 0.035;
        const A = [c * 0.1, y1, s * 0.1], E = [c * l, Math.min(top, y1 - dr * l), s * l];
        for (const h of [1, -1]) { const o = [-s * wd / 2 * h, -fold, c * wd / 2 * h], P = [A, E, E.map((v, m) => v + o[m]), A.map((v, m) => v + o[m])]; B.card(P, 0, [0, 1, 0.5, 0.5 + 0.5 * h], N, shade); }
      }
    }
    // the dark body behind the boughs, drawn to a point
    for (let i = 0; i < 3; i++) { const a = i * 1.047 + 0.3, c = Math.cos(a), s = Math.sin(a), w = R * 0.5; B.card([[-c * w, y0, -s * w], [-c * 0.2, top, -s * 0.2], [c * 0.2, top, s * 0.2], [c * w, y0, s * w]], 0, [0.05, 0.5, 0.08, 0.92], (P) => norm([P[0] - s * 0.3, 0.8, P[2] + c * 0.3]), (P) => hue(0.34 + 0.34 * Math.max(0, (P[1] - y0) / (top - y0)), -0.5)); }
    return B.done();
  }
  /** Foliage of broad crowns: cards on the skin of every lobe, turned at random in their own plane. The light follows the lobe and
   *  the whole crown together; the shade lies between the lobes and underneath. */
  function clumps(B, rnd, lobes, n, size, cell, core) {
    let sum = 0; for (const l of lobes) sum += l[3] * l[3];
    for (const [lx, ly, lz, lr] of lobes) {
      const m = Math.max(3, Math.round(n * lr * lr / sum)), a0 = rnd() * 6.28;
      const N = (P) => { const a = norm([P[0] - lx, P[1] - ly, P[2] - lz]), b = norm([P[0] - core[0], P[1] - core[1], P[2] - core[2]]); return norm([a[0] * 0.75 + b[0] * 0.5, a[1] * 0.75 + b[1] * 0.5 + 0.22, a[2] * 0.75 + b[2] * 0.5]); };
      const shade = (P) => { const q = Math.min(1.15, Math.hypot(P[0] - core[0], (P[1] - core[1]) * 1.1, P[2] - core[2]) / core[3]), up = Math.max(-1, Math.min(1, (P[1] - ly) / lr)), all = Math.max(0, Math.min(1, (P[1] - core[1]) / core[3] * 0.5 + 0.5)), v = (0.30 + 0.42 * q * q + 0.17 * up) * (0.80 + 0.42 * all); return hue(Math.max(0.16, Math.min(1.12, v * 1.12)), up * 0.6 + q - 0.8); };
      for (let k = 0; k < m; k++) {
        const u = 1 - (k + 0.5) / m * 1.78, a = a0 + k * 2.39996, q = Math.sqrt(Math.max(0, 1 - u * u)), d = [q * Math.cos(a), u, q * Math.sin(a)], r = lr * (0.62 + rnd() * 0.32), c = [lx + d[0] * r, ly + d[1] * r, lz + d[2] * r], z = size * (0.72 + rnd() * 0.5) / 2;
        // lean the card a little off the skin, so the outline is made of leaves and not of flat faces
        const f = norm([d[0] + (rnd() - 0.5) * 1.3, d[1] + (rnd() - 0.5) * 1.3, d[2] + (rnd() - 0.5) * 1.3]); let t1 = norm([f[2] + 0.01, 0.02, -f[0]]), t2 = norm([f[1] * t1[2] - f[2] * t1[1], f[2] * t1[0] - f[0] * t1[2], f[0] * t1[1] - f[1] * t1[0]]);
        const g = rnd() * 6.28, cg = Math.cos(g) * z, sg = Math.sin(g) * z, e1 = [0, 1, 2].map((i) => t1[i] * cg + t2[i] * sg), e2 = [0, 1, 2].map((i) => t2[i] * cg - t1[i] * sg), P = (x, y) => [0, 1, 2].map((i) => c[i] + e1[i] * x + e2[i] * y);
        B.card([P(-1, -1), P(1, -1), P(1, 1), P(-1, 1)], cell, [0, 1, 0, 1], N, shade);
      }
    }
  }
  function models() {
    const M = [];
    M.push(conifer(11, 19.5, 4.9, 0.09, 15, 7, 0.40, 0.92));
    { const B = builder(), rnd = mul(12), L = []; B.trunk([[0, -1, 0, 0.78], [0.1, 1.3, 0, 0.5], [0.3, 9, 0.1, 0.34], [0, 16.4, 0, 0.09]], 6, 6, 3.2); // pine: bare trunk, layered tufts
      for (let k = 0; k < 11; k++) { const t = k / 10, a = k * 2.4 + 0.4, y = 7.8 + t * 8.2, r = 3.0 * Math.pow(1 - t, 0.75) * (0.8 + rnd() * 0.35), l = [Math.cos(a) * r, y, Math.sin(a) * r, 1.75 - t * 0.35]; L.push(l); if (r > 0.6) B.tube([0.2, y - 1.3, 0.05], [l[0] * 0.95, y - 0.2, l[2] * 0.95], 0.15, 0.05, 6, 3); }
      clumps(B, rnd, L, 104, 2.55, 1, [0, 11.2, 0, 5.4]); M.push(B.done()); }
    M.push(conifer(13, 17.5, 4.0, 0.05, 16, 6, 0.16, 0.78));
    { const B = builder(), rnd = mul(14); B.trunk([[0, -1, 0, 1.15], [0, 0.9, 0, 0.72], [0, 4.4, 0, 0.5]], 6, 7, 2.6); // oak: a wide crown of many lobes on heavy limbs
      const L = [[0.2, 11.0, 0.2, 2.6], [3.0, 9.7, 1.0, 2.4], [-2.8, 9.9, -1.2, 2.5], [0.9, 9.6, -3.1, 2.3], [-1.0, 9.4, 3.1, 2.3], [4.6, 7.5, -0.9, 1.9], [-4.5, 7.4, 0.9, 2.0], [2.4, 7.2, 3.9, 1.9], [-2.6, 7.3, -3.8, 1.9], [2.9, 7.0, -3.5, 1.8], [-3.0, 6.8, 3.6, 1.8]];
      for (const l of L.slice(1)) { const e = [l[0] * 0.42, 5.6 + l[1] * 0.12, l[2] * 0.42]; B.tube([0, 3.9, 0], e, 0.36, 0.2, 6, 4); B.tube(e, [l[0] * 0.92, l[1] - 0.4, l[2] * 0.92], 0.2, 0.06, 6, 3); }
      clumps(B, rnd, L, 150, 2.75, 2, [0, 8.3, 0, 5.7]); M.push(B.done()); }
    { const B = builder(), rnd = mul(15), L = []; B.trunk([[0, -1, 0, 0.5], [0.05, 1, 0, 0.34], [0.2, 8, 0.1, 0.23], [0, 14.4, 0, 0.05]], 7, 5, 2.4); // birch: slim, airy, hanging outwards
      for (let k = 0; k < 12; k++) { const t = k / 11, a = k * 2.4, y = 5.0 + t * 8.8, r = 2.5 * Math.sin(Math.min(1, 0.45 + (1 - t) * 0.9) * 1.57) * (t > 0.95 ? 0.1 : 1) * (0.75 + rnd() * 0.35) * (1.05 - t * 0.6), l = [Math.cos(a) * r, y, Math.sin(a) * r, 1.62 - t * 0.35]; L.push(l); if (t < 0.9) B.tube([0.12, y - 0.9, 0.05], [l[0], y + 0.1, l[2]], 0.09, 0.03, 7, 3); }
      clumps(B, rnd, L, 100, 2.2, 3, [0, 9.4, 0, 4.9]); M.push(B.done()); }
    { const B = builder(), rnd = mul(16); B.trunk([[0, -1, 0, 0.72], [0, 1.1, 0, 0.42], [0.4, 12.6, 0.2, 0.06]], 6, 5, 3); for (let k = 0; k < 14; k++) { const a = k * 2.4 + rnd(), y = 3.5 + k * 0.62, l = 3.2 * (1 - k / 18), e = [Math.cos(a) * l, y + 0.6 + rnd() * 0.8, Math.sin(a) * l], m = e.map((v, i) => [0.2, y, 0.1][i] * 0.45 + v * 0.55); B.tube([0.2, y, 0.1], e, 0.12, 0.03, 6, 3); const b = a + (k % 2 ? 0.8 : -0.8); B.tube(m, [m[0] + Math.cos(b) * l * 0.4, m[1] + 0.7, m[2] + Math.sin(b) * l * 0.4], 0.05, 0.015, 6, 3); } M.push(B.done()); }
    { const B = builder(), tp = [1.1, 10.4, 0.4], rnd = mul(17); B.trunk([[0, -1, 0, 0.55], [0.03, 0.8, 0, 0.36], [0.35, 5, 0.12, 0.27], [...tp, 0.21]], 6, 6, 1.3); // palm: arching fronds, folded along the middle, the old ones hanging
      for (let k = 0; k < 20; k++) { const a = k * 2.39996, el = 0.95 - (k / 20) * 1.55 + (rnd() - 0.5) * 0.15, c = Math.cos(a), s = Math.sin(a), len = 5.0 * (0.88 + rnd() * 0.2), w = 1.5; let P = tp.slice(), e = el; const R0 = []; for (let j = 0; j <= 3; j++) { R0.push(P.slice()); const d = len / 3 * (j ? 1 : 0.95); P = [P[0] + c * Math.cos(e) * d, P[1] + Math.sin(e) * d, P[2] + s * Math.cos(e) * d]; e -= 0.42 + k * 0.012; }
        const N = (Q) => norm([(Q[0] - tp[0]) * 0.4, 1.5 + (Q[1] - tp[1]) * 0.25, (Q[2] - tp[2]) * 0.4]), sh = (Q, u) => hue(0.5 + 0.5 * u - (k > 15 ? 0.16 : 0), k > 15 ? 1.6 : u - 0.4);
        for (let j = 0; j < 3; j++) for (const h of [1, -1]) { const A = R0[j], E = R0[j + 1], o = [-s * w / 2 * h, -0.34, c * w / 2 * h]; B.card([A, E, E.map((v, m) => v + o[m]), A.map((v, m) => v + o[m])], 4, [j / 3, (j + 1) / 3, 0.5, 0.5 + 0.5 * h], N, sh); } }
      M.push(B.done()); }
    { const B = builder(), rnd = mul(18); clumps(B, rnd, [[0, 1.5, 0, 1.35], [1.5, 1.1, 0.5, 1.1], [-1.3, 1.15, -0.8, 1.15], [0.2, 1.0, 1.5, 1.0], [0.5, 0.95, -1.5, 0.95]], 44, 1.5, 5, [0, 0.6, 0, 2.6]); M.push(B.done()); }
    return M;
  }

  /* ---------- impostor atlas: columns = kinds, rows = camera elevation 0 / 28 / 56 / 84 degrees ---------- */
  const EL = [0, 28, 56, 84], CW = 192, CH = 288;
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
    [[0.74, 0.84, 0.72], [1.04, 1.06, 0.82]], [[0.80, 0.88, 0.78], [1.12, 1.12, 0.90]], [[0.66, 0.80, 0.74], [0.90, 0.98, 0.84]], [[0.66, 0.80, 0.66], [1.00, 1.05, 0.86]],
    [[0.72, 0.86, 0.68], [1.02, 1.08, 0.80]], [[1.3, 1.28, 1.24], [1.75, 1.7, 1.6]], [[1.0, 1.1, 0.9], [1.3, 1.25, 1.0]], [[1.0, 1.02, 0.92], [1.6, 1.42, 1.05]]
  ];
  const tint = (k, r) => { const q = (r * 23.1) % 1, [a, b] = TINT[k], o = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * q); if ((k === 3 || k === 4) && (r * 71.3) % 1 > 0.965) { o[0] *= 1.45; o[1] *= 1.02; o[2] *= 0.6; } return o; };
  const DITHER = "float rjDith(vec2 p){ return fract(52.9829189 * fract(dot(floor(p), vec2(0.06711056, 0.00583715)))); }";
  function nearMat() {
    const m = new THREE.MeshPhongMaterial({ map: T.tex, vertexColors: true, alphaTest: 0.42, side: THREE.DoubleSide, specular: 0x000000, shininess: 1 }); m.extensions = { derivatives: true };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { rjTime: T.U.time, rjNr: T.U.near, rjGa: T.U.gust.a, rjGk: T.U.gust.k }); RJ.world.addCloudShadows(sh, "vTW");
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float rjTime; varying vec3 vTW; varying float vTD; varying float vTB;\n" + GUST)
        .replace("#include <begin_vertex>", ["#include <begin_vertex>", "vTW = vec3(0.0); vTD = 0.0; vTB = step(0.5, uv.x) * step(0.5, uv.y);", "#ifdef USE_INSTANCING",
          "{ vec3 o = instanceMatrix[3].xyz; float h = max(position.y, 0.0); float g = sin(rjTime * 0.7 + o.x * 0.011 + o.z * 0.008) * 0.5 + 0.5;",
          "  transformed.xz += (vec2(0.8, 0.6) * g * 0.0011 * h * h + vec2(sin(rjTime * 2.1 + o.x + position.y), cos(rjTime * 1.8 + o.z + position.x)) * 0.035 * smoothstep(1.0, 8.0, h));",
          "  if (rjGk > 0.01) { vec2 w = rjGust(o.xz) * 0.024 * h * h; float sc = length(instanceMatrix[0].xyz); transformed.xz += vec2(dot(instanceMatrix[0].xz, w), dot(instanceMatrix[2].xz, w)) / max(sc, 0.001); transformed.y -= min(length(w) * 0.3, h * 0.3); }",
          "  vTW = (instanceMatrix * vec4(transformed, 1.0)).xyz; vTD = distance(o.xz, cameraPosition.xz); }", "#endif"].join("\n"));
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vTW; varying float vTD; varying float vTB; uniform vec2 rjNr; " + DITHER)
        .replace("#include <map_fragment>", "if (rjDith(gl_FragCoord.xy) < smoothstep(rjNr.x, rjNr.y, vTD)) discard;\n#include <map_fragment>\n" +
          // a leaf card seen from its edge would be a long streak: its leaves shrink away before that (bark, vTB = 1, stays)
          "{ vec3 rjFn = cross(dFdx(vViewPosition), dFdy(vViewPosition)); diffuseColor.a *= max(vTB, smoothstep(0.05, 0.30, abs(dot(rjFn, vViewPosition)) / max(length(rjFn) * length(vViewPosition), 1e-9))); }\n" +
          "{ float rjLv = sin(vTW.x * 0.83 + sin(vTW.y * 0.61) * 1.7) * sin(vTW.z * 0.91 + sin(vTW.y * 0.47 + 2.0) * 1.9); diffuseColor.rgb *= 0.90 + 0.17 * rjLv; diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.86); }")
        .replace("#include <normal_fragment_maps>", "normal = normalize(vNormal);") // crown normals, the same on both sides of a card
        .replace("#include <lights_fragment_end>", ["#include <lights_fragment_end>", "reflectedLight.indirectDiffuse *= 3.1;", "#if NUM_DIR_LIGHTS > 0",
          // light through the leaves: wrapped sunlight, strongest when looking toward the sun
          "{ vec3 rjV = -normalize(vViewPosition); float rjBl = pow(max(dot(rjV, directionalLights[0].direction), 0.0), 3.0); reflectedLight.directDiffuse = reflectedLight.directDiffuse * 0.85 + directionalLights[0].color * diffuseColor.rgb * (0.13 + rjBl * 0.4) * rjCloudShadow(vTW); }", "#endif"].join("\n"));
    };
    m.customProgramCacheKey = () => "rjTreeNear4";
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

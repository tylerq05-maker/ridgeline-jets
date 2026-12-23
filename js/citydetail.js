/* Jet City — what a building carries when you come close (the 160 m cells round the camera of js/osmcity.js).
 * Cornices, string courses, pilasters, cast-iron columns, awnings, blade signs, canopies, stoops, fire escapes, balconies,
 * sun-breakers, fins, parapets, and on the roofs ducts, fans, gardens, pools, helipads, solar panels and wind towers.
 * Everything here belongs to facade family 8: each corner knows its way back into the wall (aF.xyz), so the shader lets it
 * slide out as you approach. Finishes (aF.w): 0 matte · 1 metal · 2 glass · 3 lamp after dark · 4 sign · 5 leaves · 6 water. */
(function (RJ) {
  "use strict";
  const D = (RJ.cityDetail = {}), TAU = Math.PI * 2; let C8 = 80000;
  let B = null, seed = 0; // the buffer being filled
  const hash = (a, b) => RJ.osm.geo.hash(a, b);
  const quad = (a, b, c, d, nx, ny, nz, ox, oy, oz, fin, col) => {
    if (fin === 4 && Math.abs(ny) < 0.5) { const w = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); if (w > 0.34 && h > 0.34) { card(a, b, c, d, nx, ny, nz, ox, oy, oz, 4, col, (Math.abs(Math.round(seed)) * 7) % 24 + 32 * Math.max(1, Math.min(2000, Math.round(w / h * 16)))); return; } }
    const sd = fin === 4 ? 0 : seed, v = B.vert(a[0], a[1], a[2], nx, ny, nz, ox, oy, oz, fin, sd, C8, col, 1); B.vert(b[0], b[1], b[2], nx, ny, nz, ox, oy, oz, fin, sd, C8, col, 1);
    B.vert(c[0], c[1], c[2], nx, ny, nz, ox, oy, oz, fin, sd, C8, col, 1); B.vert(d[0], d[1], d[2], nx, ny, nz, ox, oy, oz, fin, sd, C8, col, 1); B.tri3(v, v + 1, v + 2); B.tri3(v, v + 2, v + 3);
  };
  /** A quad that knows its corners (code + 20 … 23): lettering and leaf pictures lie on it. m: middle of a crown, for round shading. */
  function card(a, b, c, d, nx, ny, nz, ox, oy, oz, fin, col, sd, m) {
    const v = B.v; let k = 20; for (const p of [a, b, c, d]) { if (m) { nx = p[0] - m[0]; ny = p[1] - m[1] + m[3]; nz = p[2] - m[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; } B.vert(p[0], p[1], p[2], nx, ny, nz, ox, oy, oz, fin, sd, C8 + k++, col, 1); } B.tri3(v, v + 1, v + 2); B.tri3(v, v + 2, v + 3);
  }
  D.card = (buf, ...a) => { B = buf; card(...a); };
  /** A round flat disc standing upright (wheels): centre, radius, its axis. */
  D.disc = (buf, sd, x, y, z, r, n, ax, az, fin, col, oy) => { B = buf; const v = B.v, nx = -az, nz = ax; for (let k = 0; k < n; k++) { const a = k / n * TAU, c = Math.cos(a) * r, s = Math.sin(a) * r; B.vert(x + ax * c, y + s, z + az * c, nx, 0, nz, 0, oy, 0, fin, sd, C8, col, 1); } for (let k = 2; k < n; k++) B.tri3(v, v + k - 1, v + k); };
  D.quad = (buf, sd, ...a) => { B = buf; seed = sd; quad(...a); };
  /** A box standing against a wall edge e: along u0..u1, up y0..y1, out d0..d1. sides: 1 front 2 top 4 bottom 8 ends. */
  function onWall(e, u0, u1, y0, y1, d0, d1, fin, col, sides, deep) {
    const P = (u, y, d) => [e.x + e.dx * u + e.nx * d, y, e.z + e.dz * u + e.nz * d], k = -(d1 + (deep || 0.06)), ox = e.nx * k, oz = e.nz * k; sides = sides || 15;
    if (sides & 1) quad(P(u0, y0, d1), P(u1, y0, d1), P(u1, y1, d1), P(u0, y1, d1), e.nx, 0, e.nz, ox, 0, oz, fin, col);
    if (sides & 2) quad(P(u0, y1, d1), P(u1, y1, d1), P(u1, y1, d0), P(u0, y1, d0), 0, 1, 0, ox, 0, oz, fin, col);
    if (sides & 4) quad(P(u0, y0, d0), P(u1, y0, d0), P(u1, y0, d1), P(u0, y0, d1), 0, -1, 0, ox, 0, oz, fin, col);
    if (sides & 8) { quad(P(u0, y0, d0), P(u0, y0, d1), P(u0, y1, d1), P(u0, y1, d0), -e.dx, 0, -e.dz, ox, 0, oz, fin, col); quad(P(u1, y0, d1), P(u1, y0, d0), P(u1, y1, d0), P(u1, y1, d1), e.dx, 0, e.dz, ox, 0, oz, fin, col); }
  }
  /** A free box on a roof or on the ground: centre, half sizes along (ax, az) and across; sinks away with distance. */
  function box(x, y, z, hw, h, hd, ax, az, fin, col, off) {
    const P = (a, b, yy) => [x + ax * a - az * b, yy, z + az * a + ax * b], oy = off == null ? -(h + 0.2) : off, y1 = y + h;
    quad(P(-hw, hd, y), P(hw, hd, y), P(hw, hd, y1), P(-hw, hd, y1), -az, 0, ax, 0, oy, 0, fin, col); quad(P(hw, -hd, y), P(-hw, -hd, y), P(-hw, -hd, y1), P(hw, -hd, y1), az, 0, -ax, 0, oy, 0, fin, col);
    quad(P(hw, hd, y), P(hw, -hd, y), P(hw, -hd, y1), P(hw, hd, y1), ax, 0, az, 0, oy, 0, fin, col); quad(P(-hw, -hd, y), P(-hw, hd, y), P(-hw, hd, y1), P(-hw, -hd, y1), -ax, 0, -az, 0, oy, 0, fin, col);
    quad(P(-hw, hd, y1), P(hw, hd, y1), P(hw, -hd, y1), P(-hw, -hd, y1), 0, 1, 0, 0, oy, 0, fin, col);
  }
  D.box = (buf, sd, ...a) => { B = buf; seed = sd; box(...a); };
  function drum(x, y, z, r, h, n, fin, col, top, r2) {
    const v = B.v, oy = -(h + 0.3); r2 = r2 == null ? r : r2;
    for (let k = 0; k <= n; k++) { const a = k / n * TAU, c = Math.cos(a), s = Math.sin(a); B.vert(x + c * r, y, z + s * r, c, 0, s, 0, oy, 0, fin, seed, C8, col, 1); B.vert(x + c * r2, y + h, z + s * r2, c, 0, s, 0, oy, 0, fin, seed, C8, col, 1); }
    for (let k = 0; k < n; k++) { const i = v + k * 2; B.tri3(i, i + 1, i + 3); B.tri3(i, i + 3, i + 2); }
    const w = B.v; B.vert(x, y + h, z, 0, 1, 0, 0, oy, 0, fin, seed, C8, top || col, 1); for (let k = 0; k <= n; k++) { const a = k / n * TAU; B.vert(x + Math.cos(a) * r2, y + h, z + Math.sin(a) * r2, 0, 1, 0, 0, oy, 0, fin, seed, C8, top || col, 1); } for (let k = 1; k <= n; k++) B.tri3(w, w + k + 1, w + k);
  }
  D.drum = (buf, sd, ...a) => { B = buf; seed = sd; drum(...a); };
  /** A leafy lump: smooth normals, the shader gives it leaves. */
  function leaf(x, y, z, r, ry, col, n, off) {
    n = n || 6; const v = B.v, oy = off == null ? -(ry * 2 + 0.4) : off, j = hash(Math.round(x * 10), Math.round(z * 10)) * TAU; B.vert(x, y + ry, z, 0, 1, 0, 0, oy, 0, 5, seed, C8, col, 1);
    for (let q = 0; q < 2; q++) for (let k = 0; k < n; k++) { const a = j + (k + q * 0.5) / n * TAU, c = Math.cos(a), s = Math.sin(a), h = q ? -0.35 : 0.42, w = (q ? 0.92 : 0.86) * r * (0.86 + 0.28 * hash(k + q * 7, Math.round(x * 7 + z * 3))); B.vert(x + c * w, y + ry * h, z + s * w, c * 0.85, h * 1.1, s * 0.85, 0, oy, 0, 5, seed, C8, col, 1); }
    B.vert(x, y - ry * 0.75, z, 0, -1, 0, 0, oy, 0, 5, seed, C8, [col[0] * 0.5, col[1] * 0.5, col[2] * 0.5], 1); const e = v + 1 + n * 2;
    for (let k = 0; k < n; k++) { const l = (k + 1) % n, a = v + 1 + k, b = v + 1 + l, c = v + 1 + n + k, d = v + 1 + n + l; B.tri3(v, b, a); B.tri3(a, b, c); B.tri3(b, d, c); B.tri3(c, d, e); }
  }
  /** Things made from here on stand in the street light (or not). */
  D.lit = (on) => { C8 = on ? 80900 : 80000; };
  D.leaf = (buf, sd, ...a) => { B = buf; seed = sd; leaf(...a); };
  const GREENS = (D.GREENS = [[0.125, 0.2, 0.06], [0.17, 0.24, 0.075], [0.1, 0.175, 0.065], [0.2, 0.245, 0.095]]);
  const AWN = [[0.45, 0.07, 0.06], [0.06, 0.2, 0.13], [0.07, 0.12, 0.3], [0.62, 0.5, 0.34], [0.72, 0.68, 0.6], [0.1, 0.1, 0.11], [0.6, 0.28, 0.08]];
  const NEON = [[0.9, 0.12, 0.12], [0.1, 0.42, 0.85], [0.92, 0.72, 0.12], [0.12, 0.6, 0.4], [0.9, 0.9, 0.86], [0.85, 0.2, 0.55]];
  const BLACK = [0.07, 0.07, 0.075], STEEL = [0.55, 0.56, 0.58], DARK = [0.24, 0.24, 0.25], WARM = [1, 0.78, 0.5];
  const pick = (A, r) => A[Math.min(A.length - 1, Math.floor(r * A.length))];
  // the same wall colours as js/facade.js, for the stonework that stands out from them
  const WALL = { 1: [[0.62, 0.55, 0.45], [0.6, 0.55, 0.47], [0.62, 0.57, 0.5], [0.58, 0.56, 0.52], [0.7, 0.64, 0.55]], 2: [[0.36, 0.24, 0.18], [0.5, 0.4, 0.32]], 4: [[0.68, 0.63, 0.54], [0.58, 0.5, 0.4], [0.72, 0.68, 0.6]], 5: [[0.84, 0.82, 0.76], [0.7, 0.72, 0.68], [0.6, 0.64, 0.58], [0.78, 0.74, 0.64], [0.52, 0.55, 0.58]], 6: [[0.36, 0.3, 0.24], [0.24, 0.3, 0.27], [0.5, 0.44, 0.36], [0.3, 0.2, 0.17]], 13: [[0.8, 0.69, 0.52], [0.88, 0.8, 0.66], [0.72, 0.58, 0.42], [0.9, 0.87, 0.8], [0.78, 0.72, 0.62]], 14: [[0.92, 0.91, 0.87]], 16: [[0.74, 0.7, 0.61], [0.8, 0.77, 0.7], [0.68, 0.64, 0.57], [0.77, 0.71, 0.6], [0.72, 0.71, 0.68]], 17: [[0.74, 0.68, 0.56], [0.6, 0.5, 0.42], [0.8, 0.78, 0.72], [0.62, 0.52, 0.44], [0.66, 0.62, 0.54]], 18: [[0.55, 0.52, 0.47], [0.48, 0.47, 0.45], [0.62, 0.58, 0.51], [0.45, 0.43, 0.4], [0.58, 0.56, 0.53]], 19: [[0.9, 0.87, 0.8]] };
  // cornice depth and height per family
  const CORN = { 1: [0.75, 0.9], 2: [0.6, 0.8], 4: [0.25, 0.5], 5: [1.0, 1.2], 6: [0.65, 0.9], 13: [0.4, 0.5], 14: [0.8, 0.7], 15: [0.12, 0.3], 16: [1.15, 1.3], 17: [0.8, 0.9], 19: [0.55, 0.35], 11: [0.25, 0.3], 7: [0.2, 0.4], 18: [0.3, 0.6] };

  function walls(C, b, opts) {
    const P = C.ring(b, 0.35), tiers = C.tiersOf(b, P), para = C.parapetOf(b), st = b.style, r = (k) => hash(b.seed, 200 + k), fl = Math.floor((b.code % 10000) / 100) / 10, bay = (b.code % 100) / 10, MAS = RJ.osm.MASON;
    const glassy = st === 0 || st === 12 || st === 20, gH = [0, 4.6, 0, 4.6, 4.6, 4.6, 4.6, 5.2, 0, 0, 0, 4.6, 6.4, 4.6, 0, 3.6, 5.6, 5.2, 4.6, 4.2, 7, 0][st], tone = b.tc && MAS[st] ? [b.tc[0] * 0.95, b.tc[1] * 0.95, b.tc[2] * 0.95] : pick(WALL[st] || [[0.6, 0.6, 0.58]], r(1)), pale = [tone[0] * 1.08 + 0.02, tone[1] * 1.08 + 0.02, tone[2] * 1.08 + 0.02], y0 = b.base;
    let front = null;
    for (let t = 0; t < tiers.length; t++) {
      const [Q, ya, yb] = tiers[t], last = t === tiers.length - 1, top = yb + (last ? para : 0);
      C.fronts(Q, (i, j, u0, L) => {
        const ax = Q[i * 2], az = Q[i * 2 + 1], bx = Q[j * 2], bz = Q[j * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.6) return;
        const e = { x: ax, z: az, dx: (bx - ax) / l, dz: (bz - az) / l, nx: -(bz - az) / l, nz: (bx - ax) / l, l }, mx = (ax + bx) / 2, mz = (az + bz) / 2, whole = l > L * 0.95;
        // inside of the parapet and its coping
        if (last && para) { B.wall(bx, bz, ax, az, yb, top, yb, 0, para, b.seed, 90000, [0.46, 0.45, 0.43], 1); onWall(e, -0.05, l + 0.05, top - 0.02, top + 0.1, -0.32, 0.08, 0, MAS[st] ? pale : [0.6, 0.6, 0.6], 7); }
        const nb = b.mh ? -1e9 : C.against(b, mx + e.nx * 0.8, mz + e.nz * 0.8), hid = Math.max(ya, nb), open = nb < y0 + 2; if (hid > top - 0.5) return;
        const street = !t && open && !b.mh && l > 3 && C.against(b, mx + e.nx * 5, mz + e.nz * 5) < y0 + 2; if (street && (!front || l > front.e.l)) front = { e };
        const cn = CORN[st];
        if (cn && last && (open || nb < top - 4) && !(b.roof && st !== 2 && st !== 19)) { const [d, h] = cn, yy = top - h; onWall(e, -d * 0.5, l + d * 0.5, yy + h * 0.45, top + 0.04, 0, d, 0, st === 6 || st === 2 ? tone : pale, 15); onWall(e, -d * 0.2, l + d * 0.2, yy, yy + h * 0.45, 0, d * 0.45, 0, tone, 13);
          if (street && whole && (st === 5 || st === 16 || st === 6) && l < 45) for (let u = 0.5; u < l - 0.3; u += 1.6) onWall(e, u, u + 0.28, yy - 0.5, yy + h * 0.45, 0, d * 0.75, 0, tone, 13); }
        else if (cn && !last) onWall(e, 0, l, top - 0.5, top + 0.05, 0, 0.3, 0, pale, 7);
        if (!t && open && gH && !glassy && st !== 11) onWall(e, -0.1, l + 0.1, y0 + gH - 0.14, y0 + gH + 0.22, 0, st === 16 ? 0.4 : 0.22, 0, pale, 7);
        if (!t && open && (st === 1 || st === 16) && b.h > 22) { onWall(e, 0, l, y0 + gH + fl * 2 - 0.15, y0 + gH + fl * 2 + 0.25, 0, 0.32, 0, pale, 7); if (top - y0 > 34) onWall(e, 0, l, top - fl - 1.3, top - fl - 0.95, 0, 0.28, 0, pale, 7); }
        const nbay = Math.max(1, Math.round(L / bay)), bw = L / nbay;
        if (whole && open && nbay <= 40) { // vertical orders at the bay lines
          const post = (d, w, c, from, to, fin, every) => { for (let k = 0; k <= nbay; k += every || 1) { const u = Math.min(l - w / 2, Math.max(w / 2, k * bw)); onWall(e, u - w / 2, u + w / 2, from, to, 0, d, fin, c, 9); } };
          const g = Math.max(ya, y0 + gH);
          if (st === 4) post(0.38, bw * 0.34, tone, g, top + (last ? 0.9 : 0.4), 0); else if (st === 12) post(0.5, 0.16, b.tc || [0.55, 0.56, 0.58], g, top, 1); else if (st === 16 && !t) post(0.3, bw * 0.3, pale, y0 + gH + 0.2, y0 + gH + fl * 2 - 0.1, 0);
          else if (st === 17) post(0.26, 0.7, tone, g, top - 1, 0); else if (st === 5) { post(0.34, 0.42, pale, g, top - 1.2, 0); for (let y = y0 + gH + fl; y < top - 2; y += fl) onWall(e, 0, l, y - 0.12, y + 0.2, 0, 0.3, 0, pale, 7); } else if (st === 7 && nbay < 26) post(0.3, 0.42, tone, g, top - 1, 0);
        }
        if (whole && open && (st === 18 || st === 11) && l > 6) { // sun-breakers and balconies, floor by floor
          const f0 = Math.max(ya, y0 + gH), nf = Math.min(48, Math.floor((top - f0 - 1) / fl)), solid = r(5) < 0.45, rc = solid ? tone : [0.42, 0.5, 0.52], a = st === 11 ? 0.5 : 0, z = st === 11 ? l - 0.5 : l, d = st === 11 ? 1.25 : 0.55;
          for (let k = 0; k < nf; k++) { const y = f0 + k * fl; onWall(e, a, z, y - 0.1, y + 0.1, 0, d, 0, st === 11 ? [0.72, 0.71, 0.68] : tone, 7 + 8 * (k === 0)); if (st === 11 && (nf < 24 || l > 9)) onWall(e, a, z, y + 0.1, y + 1.05, d - 0.05, d, solid ? 0 : 2, rc, 1); }
        }
        if (st === 19 && whole && open && b.h > 6) for (let k = 0; k < Math.min(6, Math.floor((top - y0 - gH) / fl)); k++) for (let c = 0; c < nbay; c++) if (hash(b.seed + c, k + 90) < 0.35) { const u = c * bw + bw * 0.16, y = y0 + gH + k * fl; onWall(e, u, u + bw * 0.68, y - 0.12, y + 0.02, 0, 0.8, 0, pale, 15); onWall(e, u, u + bw * 0.68, y + 0.02, y + 0.9, 0.76, 0.8, 1, BLACK, 2); for (let q = 0; q <= 5; q++) onWall(e, u + q * bw * 0.68 / 5 - 0.02, u + q * bw * 0.68 / 5 + 0.02, y, y + 0.9, 0.76, 0.8, 1, BLACK, 1); }
        if (!street) return;
        // shops: awnings, blade signs, lamps over the door
        if (gH && !glassy && st !== 7 && st !== 18 && whole) {
          const sb = Math.max(1, Math.floor(l / 5.6 + 0.5)), sw = l / sb;
          for (let s = 0; s < Math.min(sb, 24); s++) { const h = hash(b.seed + s * 13, 300), u = s * sw, sg = y0 + gH - 1.15;
            if (h < 0.46) { const c = pick(AWN, hash(b.seed + s * 13, 301)), d = 1.35, k0 = u + 0.3, k1 = u + sw - 0.3, P = (q, y, o) => [e.x + e.dx * q + e.nx * o, y, e.z + e.dz * q + e.nz * o], ox = -e.nx * 1.45, oz = -e.nz * 1.45, c2 = [c[0] * 0.55, c[1] * 0.55, c[2] * 0.55];
              quad(P(k0, sg - 0.75, d), P(k1, sg - 0.75, d), P(k1, sg + 0.02, 0.02), P(k0, sg + 0.02, 0.02), e.nx * 0.5, 0.86, e.nz * 0.5, ox, 0, oz, 0, c); quad(P(k0, sg, 0), P(k1, sg, 0), P(k1, sg - 0.78, d), P(k0, sg - 0.78, d), 0, -1, 0, ox, 0, oz, 0, c2); quad(P(k0, sg - 1.05, d), P(k1, sg - 1.05, d), P(k1, sg - 0.75, d), P(k0, sg - 0.75, d), e.nx, 0, e.nz, ox, 0, oz, 0, h < 0.2 ? [0.85, 0.83, 0.78] : c); }
            if (h > 0.6 && h < 0.84) { const c = pick(NEON, hash(b.seed + s * 13, 302)), o = st === 15 ? 1.1 : 0.8, hh = st === 15 ? 1.6 + h * 3 : 0.9; onWall(e, u + 0.3, u + 0.46, y0 + gH + 0.2, y0 + gH + 0.2 + hh, 0.15, 0.15 + o, 4, c, 15); }
            if (h > 0.4 && h < 0.7) onWall(e, u + sw / 2 - 0.12, u + sw / 2 + 0.12, sg + 0.98, sg + 1.12, 0, 0.42, 3, WARM, 15); }
        }
        // iron fire escapes on the walk-ups
        if ((st === 6 || st === 5 || (st === 1 && b.h < 32 && r(9) < 0.4)) && !b.roof && RJ.cityDetail.escapes(C) && whole && l > 5 && l < 40 && b.h > 11) {
          const n = l > 16 ? 2 : 1; for (let q = 0; q < n; q++) { const w = 3.6, u = (q + 0.5) * l / n - w / 2, nf = Math.min(9, Math.floor((top - y0 - gH - 1.2) / fl)); if (u < 0.2) break;
            for (let k = 0; k < nf; k++) { const y = y0 + gH + k * fl + 0.45; onWall(e, u, u + w, y - 0.06, y, 0.1, 1.05, 1, BLACK, 7); onWall(e, u, u + w, y + 0.92, y + 0.98, 1.0, 1.05, 1, BLACK, 7); onWall(e, u, u + w, y + 0.48, y + 0.51, 1.01, 1.05, 1, BLACK, 1); for (let p = 0; p <= 4; p++) onWall(e, u + p * w / 4 - 0.025, u + p * w / 4 + 0.025, y, y + 0.95, 1.0, 1.05, 1, BLACK, 1);
              if (k < nf - 1) { const a = k & 1 ? u + 0.4 : u + w - 0.4, c = k & 1 ? u + w - 0.4 : u + 0.4, P = (v2, yy, o) => [e.x + e.dx * v2 + e.nx * o, yy, e.z + e.dz * v2 + e.nz * o], o = -1.15; for (const [o0, o1] of [[0.45, 0.85]]) { const A1 = P(a, y, o0), B1 = P(a, y, o1), C1 = P(c, y + fl, o1), D1 = P(c, y + fl, o0); quad(A1, B1, C1, D1, 0, 1, 0, e.nx * o, 0, e.nz * o, 1, BLACK); quad(D1, C1, B1, A1, 0, -1, 0, e.nx * o, 0, e.nz * o, 1, BLACK); } } } }
        }
        // brownstone stoops
        if (st === 2 && whole) for (let k = 0; k * 3 + 1 < nbay; k++) { const u = (k * 3 + 0.5) * bw - 0.8, c = [tone[0] * 0.95, tone[1] * 0.95, tone[2] * 0.95]; if (u < 0 || u + 1.6 > l) continue; for (let s = 0; s < 5; s++) onWall(e, u, u + 1.6, y0, y0 + 1.2 - s * 0.24, s * 0.36, (s + 1) * 0.36, 0, c, 11, 0.4); for (const o of [-0.16, 1.6]) onWall(e, u + o, u + o + 0.16, y0, y0 + 1.75, 0, 0.5, 0, c, 11, 0.4); }
      });
    }
    // the main door: a canopy on posts on the residential fronts, a glass marquee on the towers
    if (front && gH && front.e.l > 6) { const e = front.e, u = e.l * (0.42 + r(12) * 0.16);
      if (st === 1 || st === 16 || st === 4) { const c = pick(AWN, r(13)); onWall(e, u - 1.3, u + 1.3, y0 + 2.75, y0 + 3.15, 0, 3.4, 0, c, 15); for (const s of [-1.15, 1.15]) onWall(e, u + s - 0.05, u + s + 0.05, y0, y0 + 2.8, 3.2, 3.3, 1, [0.7, 0.55, 0.25], 9); for (const s of [-1.8, 1.8]) onWall(e, u + s - 0.14, u + s + 0.14, y0 + 2.4, y0 + 3, 0, 0.3, 3, WARM, 15); }
      else if (glassy || st === 3 || st === 7 || st === 18 || st === 11) { onWall(e, u - 4, u + 4, y0 + 3.6, y0 + 3.85, 0, 2.6, 1, STEEL, 15); onWall(e, u - 3.6, u + 3.6, y0 + 3.52, y0 + 3.6, 0.3, 2.3, 3, [1, 0.92, 0.8], 4); onWall(e, u - 2, u + 2, y0, y0 + 2.7, 0, 0.25, 2, [0.2, 0.24, 0.27], 9); } }
    roof(C, b, tiers, r, opts);
  }
  D.escapes = (C) => C.id === "nyc" || C.id === "chicago" || C.id === "sf";

  function roof(C, b, tiers, r, opts) {
    if (b.roof || b.area < 70 || b.h < 5) return;
    const inP = RJ.osm.geo.inPoly, [Q, , y] = tiers[tiers.length - 1], n = Q.length / 2, R = Math.sqrt(b.area) * 0.42, a0 = Math.atan2(Q[3] - Q[1], Q[2] - Q[0]), ax = Math.cos(a0), az = Math.sin(a0), id = C.id, grey = [0.6, 0.6, 0.6];
    let ei = 0, el = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(Q[j * 2] - Q[i * 2], Q[j * 2 + 1] - Q[i * 2 + 1]); if (l > el) { el = l; ei = i; } } void ei;
    const free = (x, z, w, d) => { for (const [p, q] of [[-w, -d], [w, -d], [w, d], [-w, d]]) if (!inP(Q, x + ax * p - az * q, z + az * p + ax * q)) return false; if (b.plant) { const dx = x - b.plant[0], dz = z - b.plant[1], m = Math.hypot(b.plant[2], b.plant[3]) / 2; if (dx * dx + dz * dz < (m + Math.max(w, d)) ** 2) return false; } return true; };
    const spot = (k, w, d) => { for (let t = 0; t < 6; t++) { const a = r(k + t * 3) * TAU, q = Math.sqrt(r(k + t * 3 + 1)) * R, x = b.cx + Math.cos(a) * q, z = b.cz + Math.sin(a) * q; if (free(x, z, w, d)) return [x, z]; } return null; };
    const kind = r(20), res = b.style === 1 || b.style === 2 || b.style === 6 || b.style === 11 || b.style === 16 || b.style === 19;
    let s;
    if (b.h > 120 && b.area > 700 && kind < 0.4 && (s = spot(30, 9, 9))) { // helipad
      box(s[0], y + 1.6, s[1], 0.6, 0.1, 0.6, 1, 0, 1, STEEL); drum(s[0], y + 0.9, s[1], 9.5, 0.7, 20, 0, [0.32, 0.33, 0.34], [0.2, 0.24, 0.22]); for (const [u, v, w, d] of [[-2, 0, 0.35, 2.6], [2, 0, 0.35, 2.6], [0, 0, 1.8, 0.35]]) box(s[0] + ax * u - az * v, y + 1.6, s[1] + az * u + ax * v, w, 0.05, d, ax, az, 0, [0.88, 0.88, 0.85]); for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; box(s[0] + Math.cos(a) * 9, y + 1.6, s[1] + Math.sin(a) * 9, 0.12, 0.22, 0.12, 1, 0, 3, k & 1 ? [0.3, 1, 0.45] : [1, 0.85, 0.4]); }
    } else if (b.h > 14 && b.area > 420 && kind < (id === "rio" || id === "dubai" || id === "tampa" || id === "hk" ? 0.34 : 0.13) && res | (b.h < 90) && (s = spot(33, 8, 5))) { // pool deck
      box(s[0], y, s[1], 8, 0.35, 5, ax, az, 0, [0.6, 0.5, 0.38]); box(s[0], y + 0.33, s[1], 5.4, 0.06, 2.3, ax, az, 6, [0.08, 0.5, 0.6]); for (let k = 0; k < 7; k++) { const u = -5.4 + k * 1.8; box(s[0] + ax * u - az * 3.7, y + 0.35, s[1] + az * u + ax * 3.7, 0.34, 0.32, 0.9, ax, az, 0, [0.9, 0.9, 0.87]); if (k % 2 === 0) { drum(s[0] + ax * (u + 0.8) - az * 3.7, y + 0.35, s[1] + az * (u + 0.8) + ax * 3.7, 0.05, 2, 4, 1, STEEL); drum(s[0] + ax * (u + 0.8) - az * 3.7, y + 2.2, s[1] + az * (u + 0.8) + ax * 3.7, 1.3, 0.45, 8, 0, pick(AWN, r(34)), null, 0.05); } } for (let k = 0; k < 4; k++) leaf(s[0] + ax * (-7 + k * 4.6) + az * 4.4, y + 1, s[1] + az * (-7 + k * 4.6) - ax * 4.4, 0.8, 0.8, pick(GREENS, r(35 + k)));
    } else if (kind < 0.42 && b.area > 160 && b.h < 130) { // roof garden with a timber deck
      if ((s = spot(36, 4.4, 3.2))) { box(s[0], y, s[1], 4.4, 0.18, 3.2, ax, az, 0, [0.46, 0.34, 0.24]); for (let k = 0; k < 3; k++) box(s[0] + ax * (-2.6 + k * 2.6), y + 0.18, s[1] + az * (-2.6 + k * 2.6), 0.5, 0.72, 0.5, ax, az, 0, [0.7, 0.68, 0.62]); for (const q of [-1, 1]) { box(s[0] - az * q * 2.9, y + 0.18, s[1] + ax * q * 2.9, 4.2, 0.5, 0.3, ax, az, 0, [0.4, 0.38, 0.35]); for (let k = 0; k < 5; k++) leaf(s[0] + ax * (-3.4 + k * 1.7) - az * q * 2.9, y + 1.05, s[1] + az * (-3.4 + k * 1.7) + ax * q * 2.9, 0.75, 0.6, pick(GREENS, r(37 + k))); } for (let k = 0; k < 6; k++) box(s[0] + ax * (-4 + k * 1.6), y + 2.6, s[1] + az * (-4 + k * 1.6), 0.05, 0.1, 3.1, ax, az, 0, [0.4, 0.3, 0.2]); box(s[0], y + 2.45, s[1], 4, 0.08, 0.06, ax, az, 3, WARM); }
      for (let k = 0; k < 5; k++) { s = spot(50 + k * 5, 1.4, 1.4); if (s) { box(s[0], y, s[1], 1.1, 0.5, 1.1, ax, az, 0, [0.42, 0.4, 0.36]); leaf(s[0], y + 1.6, s[1], 1.4, 1.2, pick(GREENS, r(51 + k))); } }
    } else if (kind > 0.8 && b.area > 260) { // solar panels in rows
      for (let k = 0; k < Math.min(9, b.area / 90); k++) { s = spot(60 + k * 4, 3.2, 1.1); if (!s) continue; const P = (u, v, h) => [s[0] + ax * u - az * v, y + h, s[1] + az * u + ax * v]; quad(P(-3, 0.9, 0.35), P(3, 0.9, 0.35), P(3, -0.8, 1.2), P(-3, -0.8, 1.2), -az * 0.4, 0.9, ax * 0.4, 0, -1.6, 0, 2, [0.05, 0.08, 0.16]); quad(P(3, -0.8, 0), P(-3, -0.8, 0), P(-3, -0.8, 1.2), P(3, -0.8, 1.2), az, 0, -ax, 0, -1.6, 0, 1, STEEL); }
    }
    // ducts, fans, vents, hatches: the working roof
    const m = Math.min(14, Math.floor(b.area / 75) + 1);
    for (let k = 0; k < m; k++) { const q = r(80 + k * 5), w = q < 0.3 ? 2.6 : 0.8; s = spot(81 + k * 5, w, 0.8); if (!s) continue;
      if (q < 0.18) { box(s[0], y + 0.35, s[1], 2.6 + q * 8, 0.6, 0.4, ax, az, 1, [0.62, 0.63, 0.64]); box(s[0] + ax * 2.4, y, s[1] + az * 2.4, 0.45, 1, 0.45, ax, az, 1, [0.62, 0.63, 0.64]); }
      else if (q < 0.42) { box(s[0], y, s[1], 1.1, 1.05, 1.1, ax, az, 0, grey); drum(s[0], y + 1.05, s[1], 0.85, 0.22, 10, 1, [0.5, 0.5, 0.5], [0.06, 0.06, 0.06]); }
      else if (q < 0.6) { drum(s[0], y, s[1], 0.22, 1.1, 6, 1, STEEL); drum(s[0], y + 1.1, s[1], 0.4, 0.25, 6, 1, STEEL, null, 0.1); }
      else if (q < 0.75) { box(s[0], y, s[1], 0.9, 0.35, 0.7, ax, az, 0, DARK); box(s[0], y + 0.3, s[1], 0.75, 0.12, 0.55, ax, az, 2, [0.3, 0.36, 0.4]); }
      else if (q < 0.86) { drum(s[0], y, s[1], 0.06, 1.2, 4, 1, STEEL); drum(s[0], y + 1.1, s[1], 0.15, 0.3, 8, 0, [0.85, 0.85, 0.85], null, 0.75); }
      else box(s[0], y, s[1], 0.5, 0.9, 0.35, ax, az, 0, grey); }
    if ((id === "dubai" || b.style === 13) && b.h < 22 && r(24) < 0.4 && (s = spot(25, 2, 2))) { const c = [0.8, 0.7, 0.54]; box(s[0], y, s[1], 1.7, 5.5, 1.7, ax, az, 0, c); for (const k of [-0.8, 0, 0.8]) for (const q of [-1, 1]) { box(s[0] + ax * k - az * q * 1.68, y + 2.6, s[1] + az * k + ax * q * 1.68, 0.22, 2.3, 0.06, ax, az, 0, [0.16, 0.12, 0.08]); box(s[0] + ax * q * 1.68 - az * k, y + 2.6, s[1] + az * q * 1.68 + ax * k, 0.06, 2.3, 0.22, ax, az, 0, [0.16, 0.12, 0.08]); } }
    // the plant room's fans
    if (b.plant) { const p = b.plant, t = y + p[4], k = Math.min(5, Math.floor(p[2] / 4)); for (let i = 0; i < k; i++) { const u = (i + 0.5) / k * p[2] - p[2] / 2; drum(p[0] + ax * u, t, p[1] + az * u, 1.35, 0.7, 12, 1, [0.5, 0.51, 0.52], [0.05, 0.05, 0.05]); } }
    if (tiers.length > 1) for (let t = 0; t < tiers.length - 1; t++) { const [P, , ty] = tiers[t], m2 = P.length / 2; for (let i = 0; i < m2; i++) { const j = (i + 1) % m2, l = Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1]); if (l < 8 || r(26 + i) > 0.6) continue; for (let q = 2.5; q < l - 2 && q < 60; q += 4) { const k = q / l, x = P[i * 2] + (P[j * 2] - P[i * 2]) * k, z = P[i * 2 + 1] + (P[j * 2 + 1] - P[i * 2 + 1]) * k, dx = b.cx - x, dz = b.cz - z, d = Math.hypot(dx, dz) || 1; leaf(x + dx / d * 1.6, ty + 0.9, z + dz / d * 1.6, 1.1, 0.9, pick(GREENS, r(27 + i))); } } }
  }
  /** Fill one cell: its buildings, then the street furniture in it. */
  D.cell = function* (buf, C, cell, opts) {
    let k = 0;
    for (const b of cell.B) { B = buf; seed = b.seed; try { walls(C, b, opts); } catch (e) { if (!D.warned) { D.warned = 1; console.error("City detail", e); } } if ((++k & 1) === 0) yield; }
    if (RJ.streets && RJ.streets.furnish) { try { yield* RJ.streets.furnish(buf, C, cell, opts); } finally { D.lit(0); } }
  };
})(window.RJ);

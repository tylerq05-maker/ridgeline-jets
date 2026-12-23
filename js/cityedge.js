/* Jet City — the districts around the real map of a city.
 * The OpenStreetMap core (js/osmcity.js) covers a few square kilometres; around it the game lays out the rest of the town on
 * a street grid turned to the coast: more city blocks, apartment quarters, streets of houses with gardens, new towns,
 * second centres, works and warehouses, parks. Nothing is drawn here: every 500 m tile is written in the same form as a tile
 * of the real map, when it is first needed, so facades, streets, trees, lamps, parked cars, traffic, people, streaming by
 * distance and collisions are the ones the real map has.
 *
 *   const E = RJ.cityEdge(id, o); yield* E.plan(); E.lot(…) / E.area(…); RJ.osm.city(id, data, { …, extra: E })
 *   o: { c(s, p) → [x, z], OZ, g, street, aveEvery, coreR, MR, M, coast, kindAt(s, p, d) → { kind, q, D } | null,
 *        ground(x, z), free(s, p, x, z, rad) → may something stand here, open(s, p, x, z) → may a street run here } */
(function (RJ) {
  "use strict";
  const lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
  /** Pitch of the outer streets, in core blocks. */
  const PITCH = { tokyo: 1.5, rio: 1.5, hk: 2, dubai: 1, chicago: 1, tampa: 1 };
  const WALK = (id) => RJ.streets.CITY[id].walk;
  RJ.cityEdge = function (id, o) {
    const O = RJ.osm.geo, H = O.hash, { c, OZ, g } = o, M = o.M || {}, TILE = 500, k = PITCH[id] || 1.5, G = g * k, sub = k === 1.5 ? g / 2 : g, ck = id.charCodeAt(0) * 31 + id.charCodeAt(1);
    // the inner square keeps the blocks of the old centre; its edge is a street of both grids
    const step = k === 1.5 ? 3 : k, NC = Math.max(1, Math.round(o.coreR / g / step)) * step, Q = NC * g, NO = Math.ceil(o.MR / G), core = new Uint8Array(4 * NC * NC), outer = new Uint8Array(4 * NO * NO);
    const E = { id, tiles: new Map(), G, Q, count: 0 }, ci = (i, j) => (i + NC) * 2 * NC + j + NC, oi = (i, j) => (i + NO) * 2 * NO + j + NO;
    const KINDS = ["", "suburb", "residential", "cbd", "newtown", "industrial", "park", "lots", "open"], [w0, w1] = WALK(id);
    const h2 = (i, j, n) => H(i * 3.7 + n * 17.3 + ck, j * 5.1 - n * 7.7);
    /* ---------- streets: how wide a line of the grid is, and how far the blocks keep from it ---------- */
    const line = (v, inner) => {
      if (Math.abs(Math.abs(v) - Q) < 1) return { cls: 3, w: 13, off: 6.5 + w0 + 0.6 };
      if (!inner) { const n = Math.round(v / G); return n % 4 === 0 ? { cls: 3, w: 13, off: 6.5 + w0 + 0.6 } : n % 2 === 0 ? { cls: 4, w: 9.6, off: 4.8 + w1 + 0.5 } : { cls: 5, w: 7.6, off: 3.8 + w1 + 0.5 }; }
      const ave = Math.round(v / g) % (o.aveEvery || 4) === 0, half = o.street / 2; if (ave && half - w0 > 4.4) return { cls: 3, w: Math.min(16, (half - w0 - 0.2) * 2), off: half };
      return { cls: ave ? 4 : 5, w: Math.min(ave ? 10 : 8.4, (half - w1 - 0.2) * 2), off: half };
    };
    const inner = (s, p) => Math.abs(s) < Q && Math.abs(p) < Q;
    const state = (s, p) => inner(s, p) ? core[ci(Math.floor(s / g), Math.floor(p / g))] : Math.abs(s) < NO * G && Math.abs(p) < NO * G ? outer[oi(Math.floor(s / G), Math.floor(p / G))] : 0;
    const keyOf = (x, z) => { const [e, n] = OZ.pl.toLocal(x, z); return Math.floor(e / TILE) + "," + Math.floor(n / TILE); };
    const tile = (x, z) => { const key = keyOf(x, z); let T = E.tiles.get(key); if (!T) E.tiles.set(key, (T = { cells: [], lots: [], A: [], R: [], h: 0 })); return T; };
    /** Is a point on the ground of the real map (or within m metres of it)? */
    const inBox = (x, z, m) => { const [e, n] = OZ.pl.toLocal(x, z), b = OZ.box; return e > b[0] - m && e < b[2] + m && n > b[1] - m && n < b[3] + m; };
    E.inBox = inBox; E.paved = (x, z) => { const q = o.toSP(x, z); if (state(q[0], q[1])) return true; for (let k = 0; k < 4; k++) if (state(q[0] + (k & 1 ? 14 : -14), q[1] + (k & 2 ? 14 : -14))) return true; return false; };

    /* ---------- the plan: what each block is ---------- */
    E.plan = function* () {
      let n = 0;
      for (let i = -NC; i < NC; i++) for (let j = -NC; j < NC; j++) { // blocks of the centre without a plot of their own
        if (core[ci(i, j)]) continue; if ((++n & 63) === 0) yield;
        const s = (i + 0.5) * g, p = (j + 0.5) * g, [x, z] = c(s, p); if (inBox(x, z, 0) || !o.free(s, p, x, z, 0)) continue;
        const d = Math.hypot(s, p), K = o.canyon && Math.abs(s - o.canyon.s) < o.canyon.w / 2 ? 6 : d < o.coreR * 0.75 ? 2 : h2(i, j, 1) < 0.06 ? 6 : h2(i, j, 1) < 0.5 ? 2 : o.kindAt(s, p, d) ? 1 : 0;
        if (K) add(true, i, j, K, s, p, x, z, 1, null);
      }
      for (let i = -NO; i < NO; i++) for (let j = -NO; j < NO; j++) {
        const s = (i + 0.5) * G, p = (j + 0.5) * G, d = Math.hypot(s, p); if (d > o.MR || inner(s, p)) continue; if ((++n & 31) === 0) yield;
        const K = o.kindAt(s, p, d); if (!K) continue; const [x, z] = c(s, p); if (inBox(x, z, 0) || !o.free(s, p, x, z, 0)) continue;
        add(false, i, j, KINDS.indexOf(K.kind), s, p, x, z, K.q, K.D);
      }
      yield* rim();
    };
    function add(inr, i, j, K, s, p, x, z, q, D) {
      (inr ? core : outer)[inr ? ci(i, j) : oi(i, j)] = K; const T = tile(x, z), cell = [inr ? 1 : 0, i, j, K, q, D]; T.cells.push(cell); E.count++;
      T.h = Math.max(T.h, K === 3 ? cbdH(cell) : K === 4 ? newH(cell) : K === 2 ? resH(cell, s, p) * 1.15 : K === 5 ? 40 : K === 6 ? 0 : 10);
    }
    /** One plot of the centre with its own size and height (metres along the coast's normal and along the coast). */
    E.lot = function (s, p, w, d, h, form) {
      const [x, z] = c(s, p); if (inBox(x, z, 12 + Math.max(w, d) / 2)) return false; const T = tile(x, z), i = Math.floor(s / g), j = Math.floor(p / g);
      if (inner(s, p) && !core[ci(i, j)]) { core[ci(i, j)] = 7; const [cx, cz] = c((i + 0.5) * g, (j + 0.5) * g); tile(cx, cz).cells.push([1, i, j, 7, 1, null]); E.count++; }
      T.lots.push([s, p, w, d, h, form || 0]); T.h = Math.max(T.h, h); return true;
    };
    /** A block of the centre given to a park (1), a square (4) or a sports ground (5). */
    E.area = function (s, p, ty) { const i = Math.floor(s / g), j = Math.floor(p / g), [x, z] = c(s, p); if (!inner(s, p) || inBox(x, z, 10)) return false; core[ci(i, j)] = 8; tile(x, z).cells.push([1, i, j, 8, ty, null]); E.count++; return true; };

    /** The street around the edge of the real map, where the two street plans meet. */
    function* rim() {
      const b = OZ.box, m = 8, P = [[b[0] - m, b[1] - m], [b[2] + m, b[1] - m], [b[2] + m, b[3] + m], [b[0] - m, b[3] + m]];
      for (let k = 0; k < 4; k++) {
        const A = P[k], B = P[(k + 1) & 3], L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.round(L / 90), ox = (B[1] - A[1]) / L * 45, on = -(B[0] - A[0]) / L * 45;
        for (let q = 0; q < n; q++) { yield; const e0 = lerp(A[0], B[0], q / n), n0 = lerp(A[1], B[1], q / n), e1 = lerp(A[0], B[0], (q + 1) / n), n1 = lerp(A[1], B[1], (q + 1) / n), [mx, mz] = OZ.pl.toWorld((e0 + e1) / 2 + ox, (n0 + n1) / 2 + on), sp = o.toSP(mx, mz); if (!state(sp[0], sp[1])) continue; const a = OZ.pl.toWorld(e0, n0), z = OZ.pl.toWorld(e1, n1); if (runs(a, z)) tile((a[0] + z[0]) / 2, (a[1] + z[1]) / 2).R.push({ P: [a[0], a[1], z[0], z[1]], cls: 3, w: 12 }); }
      }
    }
    /** May a street run from a to b? Dry, not too steep, off the landmarks. */
    function runs(a, b) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 6) return false; let y0 = 0;
      for (let k = 0; k <= 2; k++) { const x = lerp(a[0], b[0], k / 2), z = lerp(a[1], b[1], k / 2), y = o.ground(x, z); if (y < 1 || k && Math.abs(y - y0) > L * 0.13) return false; y0 = y; const [s, p] = o.toSP(x, z); if (!o.open(s, p, x, z)) return false; } return true;
    }
    function street(T, s0, p0, s1, p1, ln) {
      let a = c(s0, p0), b = c(s1, p1); const ia = inBox(a[0], a[1], 8), ib = inBox(b[0], b[1], 8); if (ia && ib) return;
      if (ia || ib) { let u = ia ? b : a, v = ia ? a : b; for (let k = 0; k < 10; k++) { const m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; if (inBox(m[0], m[1], 8)) v = m; else u = m; } if (ia) a = u; else b = u; }
      if (runs(a, b)) T.R.push({ P: [a[0], a[1], b[0], b[1]], cls: ln.cls, w: ln.w });
    }
    /** The four sides of a block; a side between two blocks belongs to one of them. */
    function sides(T, cell) {
      const [inr, i, j] = cell, q = inr ? g : G, N = inr ? core : outer, ix = inr ? ci : oi, lim = inr ? NC : NO, has = (a, b) => a >= -lim && a < lim && b >= -lim && b < lim && N[ix(a, b)] > 0;
      for (let k = 0; k < 4; k++) {
        const alongP = k < 2, hi = k & 1, v = (alongP ? i + hi : j + hi) * q, t0 = (alongP ? j : i) * q, t1 = t0 + q, mid = (t0 + t1) / 2, ln = line(v, inr);
        if (Math.abs(Math.abs(v) - Q) < 1 && Math.abs(mid) < Q) { // the edge of the centre: short pieces, so that the streets of both sides meet it in a corner
          for (let t = t0; t < t1 - 1; t += sub) { const m = t + sub / 2, out = v + Math.sign(v) * 5; if (inr && (alongP ? state(out, m) : state(m, out))) continue; if (alongP) street(T, v, t, v, t + sub, ln); else street(T, t, v, t + sub, v, ln); } continue; }
        const ni = alongP ? i + (hi ? 1 : -1) : i, nj = alongP ? j : j + (hi ? 1 : -1); if (!hi && has(ni, nj)) continue;
        if (alongP) street(T, v, t0, v, t1, ln); else street(T, t0, v, t1, v, ln);
      }
    }

    /* ---------- what stands in a block ---------- */
    const resR = M.res || [12, 40];
    function resH(cell, s, p) { const [inr, i, j] = cell, d = Math.hypot(s, p); return lerp(resR[0], resR[1], Math.pow(h2(i, j, 20 + inr), 1.4)) * lerp(1, 0.7, RJ.smooth(o.coreR * 1.5, o.MR, d)); }
    function cbdH(cell) { const D = cell[5], r = h2(cell[1], cell[2], 21); return Math.max(40, lerp(D.h[1], D.h[0], cell[4]) * lerp(0.45, 1.05, Math.pow(r, 0.6))); }
    function newH(cell) { return lerp(110, 190, h2(cell[1], cell[2], 22)) * lerp(1, 0.7, cell[4]); }
    /** Rings in block coordinates (centre, half sizes) by shape. */
    const SHAPE = [
      (w, d) => [-w, -d, w, -d, w, d, -w, d],
      (w, d, r) => { const a = w * (0.1 + r * 0.3), b = d * (0.05 + r * 0.25); return [-w, -d, w, -d, w, b, a, b, a, d, -w, d]; }, // L
      (w, d) => { const a = w * 0.7, b = d * 0.7; return [-a, -d, a, -d, w, -b, w, b, a, d, -a, d, -w, b, -w, -b]; }, // cut corners
      (w, d) => { const P = []; for (let k = 0; k < 16; k++) P.push(Math.cos(k / 16 * TAU) * w, Math.sin(k / 16 * TAU) * d); return P; }, // round
      (w, d) => { const a = w * 0.42, b = d * 0.42; return [-a, -d, a, -d, a, -b, w, -b, w, b, a, b, a, d, -a, d, -a, b, -w, b, -w, -b, -a, -b]; }, // cross
      (w, d) => { const a = w * 0.45, b = -d * 0.3; return [-w, -d, w, -d, w, d, a, d, a, b, -a, b, -a, d, -w, d]; }, // U round a court
      (w, d) => [-w, -d, w, -d * 0.2, w * 0.1, d], // three corners
      (w, d) => { const a = w * 0.25; return [-w, -d, w, -d, w, -d * 0.35, a, -d * 0.35, a, d * 0.35, w, d * 0.35, w, d, -w, d, -w, d * 0.35, -a, d * 0.35, -a, -d * 0.35, -w, -d * 0.35]; } // H
    ];
    /** Everything of one tile, a few buildings at a time. done(b) checks the ground, chooses the facade and keeps the building. */
    E.fill = function* (key, T, done) {
      const t = E.tiles.get(key); if (!t) return; let n = 0, sd = 0; const [ti, tj] = key.split(",").map(Number);
      const put = (s, p, w, d, h, u) => {
        u = u || {}; const [cx, cz] = c(s, p), rad = Math.max(w, d) / 2; if (inBox(cx, cz, 14 + rad) || !o.free(s, p, cx, cz, rad)) return null;
        const R = SHAPE[u.form || 0](w / 2, d / 2, u.r || 0), P = new Array(R.length); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let k = 0; k < R.length; k += 2) { const [x, z] = c(s + R[k] * (u.fs || 1), p + R[k + 1] * (u.fp || 1)); P[k] = x; P[k + 1] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        const b = { P, cx, cz, x0, x1, z0, z1, h, mh: u.mh || 0, roof: u.roof || 0, mat: 0, kind: u.kind || 0, part: !!u.part, est: true, lv: 0, rh: u.rh || 0, col: u.col || null, rcol: u.rcol || null, area: Math.abs(O.area2(P)), seed: Math.floor(H(ti * 911 + ++sd, tj * 1741 + 5) * 9973), fs: u.style, edge: true };
        return done(b) ? b : null;
      };
      const plot = (a0, a1, b0, b1, ty, m, dir, lots) => { const P = []; for (const [s, p] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]) { const [x, z] = c(s, p); if (inBox(x, z, m == null ? 6 : m) || o.ground(x, z) < 0.9) return false; P.push(x, z); } T.A.push({ P, ty, dir, m: lots }); return true; };
      const DS = [c(1, 0)[0] - c(0, 0)[0], c(1, 0)[1] - c(0, 0)[1]], DP = [c(0, 1)[0] - c(0, 0)[0], c(0, 1)[1] - c(0, 0)[1]];
      for (const r of t.R) T.R.push(r);
      for (const L of t.lots) { if ((++n & 7) === 0) yield; const [s, p, w, d, h, form] = L, r = H(s * 1.3 + ck, p * 1.7), f = form || (h > 70 ? (r < 0.12 ? 2 : r < 0.2 ? 3 : r < 0.27 ? 4 : r < 0.33 ? 7 : 0) : w > 24 ? (r < 0.22 ? 1 : r < 0.34 ? 5 : r < 0.42 ? 7 : 0) : 0);
        if (h > 55 && w > 26 && r > 0.42 && r < 0.72 && !form) { const ph = 11 + r * 9; put(s, p, w, d, ph); put(s + (r - 0.57) * w * 0.5, p + (r - 0.5) * d * 0.4, w * 0.62, d * 0.62, h, { mh: ph, form: r > 0.65 ? 2 : 0 }); } else put(s, p, w, d, h, { form: f, r }); }
      for (const cell of t.cells) {
        yield; const [inr, i, j, K, q] = cell, q2 = inr ? g : G, s0 = i * q2, p0 = j * q2, L = [line(s0, inr), line(s0 + q2, inr), line(p0, inr), line(p0 + q2, inr)], a0 = s0 + L[0].off, a1 = s0 + q2 - L[1].off, b0 = p0 + L[2].off, b1 = p0 + q2 - L[3].off, cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, r = (k) => h2(i, j, k + 30 + inr * 50);
        sides(T, cell); yield;
        if (K === 1) yield* houses(a0, a1, b0, b1, r); else if (K === 2) yield* flats(cell, a0, a1, b0, b1, r, resH(cell, cs, cp)); else if (K === 3) centre(cell, a0, a1, b0, b1, r); else if (K === 4) newtown(cell, a0, a1, b0, b1, r); else if (K === 5) works(a0, a1, b0, b1, r);
        else if (K === 6) plot(a0, a1, b0, b1, r(1) < 0.12 && !inr ? 5 : 1); else if (K === 8) plot(a0, a1, b0, b1, q);
      }
      /** Two rows of houses back to back, gardens in front and between them. */
      function* houses(a0, a1, b0, b1, r) {
        const roll = r(1), turn = r(2) < 0.5, U0 = turn ? b0 : a0, U1 = turn ? b1 : a1, T0 = turn ? a0 : b0, T1 = turn ? a1 : b1, hw = M.house || [9, 12], hh = M.houseH || [6, 9], at = (u, v) => turn ? [v, u] : [u, v];
        if (roll < 0.035) { plot(a0, a1, b0, b1, 5); return; } if (roll < 0.075) { plot(a0, a1, b0, b1, 1); return; }
        if (roll < 0.11) { // a school or a hall with its yard
          put(lerp(a0, a1, 0.3), (b0 + b1) / 2, (a1 - a0) * 0.36, (b1 - b0) * 0.8, 9 + r(3) * 5, { form: r(4) < 0.5 ? 1 : 5, r: r(5) }); plot(lerp(a0, a1, 0.56), a1, b0, b1, r(6) < 0.6 ? 5 : 4); return; }
        const lot = hw[1] + (M.gap || 4.5), m = Math.max(1, Math.floor((T1 - T0) / lot)), deep = U1 - U0; plot(a0, a1, b0, b1, 8, null, turn ? DP : DS, m);
        for (let sd2 = -1; sd2 <= 1; sd2 += 2) for (let q = 0; q < m; q++) {
          if ((++n & 3) === 0) yield; const z = (k) => r(100 + q * 13 + k + (sd2 > 0 ? 400 : 0)); if (z(0) < 0.05) continue;
          const w = lerp(hw[0], hw[1], z(1)), d = Math.min(deep * 0.36, w * lerp(0.85, 1.3, z(2))), front = lerp(2, 6, z(3)) * (M.yard || 1), h = lerp(hh[0], hh[1], z(4)), u = sd2 > 0 ? U1 - front - d / 2 : U0 + front + d / 2, v = lerp(T0, T1, (q + 0.5) / m) + (z(5) - 0.5) * 2, [s, p] = at(u, v), col = M.roofs ? M.roofs[Math.floor(z(6) * M.roofs.length)] : null;
          const shape = z(7) < 0.25 && w > 9 ? 1 : 0, b = put(s, p, turn ? w : d, turn ? d : w, h, { roof: M.flat || shape ? 0 : z(8) < 0.55 ? 1 : 2, rcol: col, kind: 1, form: shape, r: z(9) }); if (!b) continue;
          if (z(10) < 0.34) { const [gs, gp] = at(u + sd2 * (d / 2 - 2.6), v + (w / 2 + 1.75) * (z(11) < 0.5 ? 1 : -1)); put(gs, gp, turn ? 3.4 : 5.4, turn ? 5.4 : 3.4, 2.9, { kind: 1 }); } // garage
          if (M.pool && z(12) < M.pool) { const [ps, pp] = at(u - sd2 * (d / 2 + 5), v); plot(ps - (turn ? 3.6 : 1.9), ps + (turn ? 3.6 : 1.9), pp - (turn ? 1.9 : 3.6), pp + (turn ? 1.9 : 3.6), 9); }
        }
      }
      /** Apartment blocks: round a court, in rows on a lawn, as towers in a park, or shops with a square. */
      function* flats(cell, a0, a1, b0, b1, r, h) {
        const A = a1 - a0, B = b1 - b0, roll = r(1), cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, low = Math.min(h, 26), dp = Math.min(14, A * 0.3, B * 0.3);
        if (roll < 0.52) { // street walls of houses side by side round a garden
          plot(a0 + dp, a1 - dp, b0 + dp, b1 - dp, 8);
          for (let sd2 = 0; sd2 < 2; sd2++) { const m = Math.max(2, Math.round(B / lerp(13, 21, r(4 + sd2)))); for (let q = 0; q < m; q++) { if ((++n & 3) === 0) yield; const z = r(200 + q * 7 + sd2 * 90); if (z < 0.05) continue; const w = B / m, hh = Math.max(9, Math.round(low * lerp(0.62, 1.12, r(300 + q * 7 + sd2 * 90)) / 3.1) * 3.1); put(sd2 ? a1 - dp / 2 : a0 + dp / 2, b0 + (q + 0.5) * w, dp, w - 0.05, hh); } }
          for (let sd2 = 0; sd2 < 2; sd2++) { const S0 = a0 + dp + 3, S1 = a1 - dp - 3, m = Math.max(1, Math.round((S1 - S0) / 19)); if (S1 - S0 < 12) continue; for (let q = 0; q < m; q++) { const z = r(400 + q * 7 + sd2 * 90); if (z < 0.22) continue; const w = (S1 - S0) / m, hh = Math.max(9, Math.round(low * lerp(0.6, 1.1, r(500 + q * 7 + sd2 * 90)) / 3.1) * 3.1); put(S0 + (q + 0.5) * w, sd2 ? b1 - dp / 2 : b0 + dp / 2, w - 0.05, dp, hh); } }
        } else if (roll < 0.74) { plot(a0, a1, b0, b1, 1); const m = A > 62 ? 3 : 2; for (let q = 0; q < m; q++) put(lerp(a0, a1, (q + 0.5) / m), cp, 12.5, B * lerp(0.72, 0.94, r(5 + q)), h * lerp(0.85, 1.05, r(9 + q)), { form: 0 }); }
        else if (roll < 0.9) { plot(a0, a1, b0, b1, 1); const m = r(5) < 0.5 ? 2 : 3, f = [0, 2, 4, 7][Math.floor(r(6) * 4)], w = Math.min(24, A * 0.36); for (let q = 0; q < m; q++) put(cs + (q === 2 ? 0 : q ? 1 : -1) * A * 0.27, cp + (q === 2 ? 0.3 : q ? -0.24 : -0.2) * B, w, w, h * lerp(1, 1.15, r(7 + q)), { form: f }); }
        else { plot(lerp(a0, a1, 0.62), a1, b0, b1, 4); put(lerp(a0, a1, 0.31), cp, A * 0.6, B * 0.94, 9 + r(5) * 5, { form: r(6) < 0.4 ? 1 : 0, r: r(7) }); if (h > 24) put(lerp(a0, a1, 0.28), cp + (r(8) - 0.5) * B * 0.4, A * 0.36, B * 0.34, h, { mh: 8 }); }
      }
      function centre(cell, a0, a1, b0, b1, r) {
        const A = a1 - a0, B = b1 - b0, h = cbdH(cell), cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, ph = 11 + r(1) * 10; if (r(9) < 0.08) { plot(a0, a1, b0, b1, r(8) < 0.5 ? 4 : 1); return; }
        put(cs, cp, A * 0.98, B * 0.98, ph, { form: r(2) < 0.3 ? 1 : 0, r: r(3) }); const two = r(4) < 0.42 && A > 60;
        for (let q = 0; q < (two ? 2 : 1); q++) { const w = two ? A * 0.36 : Math.min(48, A * lerp(0.46, 0.62, r(5))); put(cs + (two ? (q ? 1 : -1) * A * 0.25 : (r(6) - 0.5) * A * 0.2), cp + (r(7 + q) - 0.5) * B * 0.3, w, w * lerp(0.9, 1.25, r(11 + q)), h * (q ? 0.74 : 1), { mh: ph - 0.5, form: [0, 0, 2, 3, 4, 7][Math.floor(r(13 + q) * 6)] }); }
      }
      function newtown(cell, a0, a1, b0, b1, r) {
        const A = a1 - a0, B = b1 - b0, h = newH(cell); put((a0 + a1) / 2, (b0 + b1) / 2, A * 0.98, B * 0.98, 9.5, { form: r(1) < 0.4 ? 1 : 0, r: 0.8 });
        const w = Math.min(28, A * 0.34); for (let q = 0; q < 4; q++) if (r(3 + q) > 0.1) put(lerp(a0, a1, q & 1 ? 0.75 : 0.25), lerp(b0, b1, q & 2 ? 0.76 : 0.24), w, w, h * lerp(0.88, 1.06, r(8 + q)), { mh: 9, form: r(2) < 0.6 ? 4 : 7, style: r(12) < 0.75 ? 11 : 7 });
      }
      /** Sheds, tank farms, a works with chimneys. */
      function works(a0, a1, b0, b1, r) {
        const A = a1 - a0, B = b1 - b0, roll = r(1), cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, TONE = [[0.56, 0.6, 0.63], [0.68, 0.66, 0.6], [0.42, 0.5, 0.56], [0.55, 0.42, 0.34], [0.62, 0.64, 0.66]], col = TONE[Math.floor(r(2) * 5)];
        if (roll < 0.66) { const m = r(3) < 0.55 ? 2 : 1; for (let q = 0; q < m; q++) put(cs, m === 2 ? lerp(b0, b1, q ? 0.76 : 0.24) : cp, A * 0.92, B * (m === 2 ? 0.42 : lerp(0.6, 0.86, r(5))), lerp(8.5, 14, r(6 + q)), { style: 22, col, roof: r(8) < 0.6 ? 1 : 0, rh: 2.6, rcol: [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8] }); }
        else if (roll < 0.84) { for (let q = 0; q < 4; q++) { const w = lerp(15, 25, r(10 + q)), v = 0.86 - r(14 + q) * 0.16; put(lerp(a0, a1, q & 1 ? 0.76 : 0.24), lerp(b0, b1, q & 2 ? 0.76 : 0.24), w, w, lerp(10, 18, r(18 + q)), { form: 3, style: 9, col: [v, v, v * 0.96], roof: 3, rh: 1.6, rcol: [v * 0.9, v * 0.9, v * 0.87] }); } }
        else { put(cs, cp, A * 0.74, B * 0.6, lerp(18, 30, r(3)), { style: 22, col, form: 1, r: r(4) }); for (let q = 0; q < 2; q++) { const ch = lerp(55, 105, r(5 + q)), s = lerp(a0, a1, q ? 0.88 : 0.12); put(s, b1 - 6, 5.6, 5.6, ch - 6, { form: 3, style: 9, col: [0.66, 0.62, 0.57] }); put(s, b1 - 6, 5.9, 5.9, ch, { form: 3, style: 9, mh: ch - 6, col: [0.6, 0.14, 0.1] }); } }
      }
    };
    return E;
  };
})(window.RJ);

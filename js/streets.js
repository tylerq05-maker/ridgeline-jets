/* Jet City — the streets of the real-map cities, from the OpenStreetMap centre lines (js/osmcity.js decodes them).
 * graph()    streets become segments between junctions; at every junction the kerbs of neighbouring arms are cut where
 *            they really meet, so carriageway, corner and pavement fit together without overlaps
 * tile()     carriageways, junctions, raised pavements with kerbs, squares, parks and sports grounds of a 500 m tile
 * far()      the same streets as single ribbons for the view from kilometres away
 * trees()    street and park trees · furnish() lamps, signals, parked cars, benches, shelters … of a close-up cell
 * The material paints lanes, crossings, stop lines, parking, slabs, wear, puddles, lamp light, and beyond ~250 m the
 * moving traffic; closer in the same lanes carry the life kit's real vehicles (js/citylife.js). */
(function (RJ) {
  "use strict";
  const S = (RJ.streets = { mats: {} }), TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), hash = (a, b) => RJ.osm.geo.hash(a, b);
  S.UP = 0.3; S.KERB = 0.15; S.PARK = 2.3; S.SLOT = 6.2; S.LAMP = 30; S.CYCLE = 40;
  // hand: 1 traffic keeps right, -1 left · centre line colour · lamp colour · tree share · pavement widths (main, side)
  const CITY = (S.CITY = {
    nyc: { hand: 1, line: [0.75, 0.52, 0.08], lamp: [1, 0.72, 0.42], tree: 0.62, walk: [4.8, 3.6], oneway: 17, tone: [0.4, 0.39, 0.365] },
    sf: { hand: 1, line: [0.75, 0.52, 0.08], lamp: [1, 0.76, 0.48], tree: 0.5, walk: [3.8, 3], tone: [0.55, 0.53, 0.49] },
    tokyo: { hand: -1, line: [0.8, 0.8, 0.76], lamp: [0.95, 0.95, 0.9], tree: 0.5, walk: [3.2, 1.2], tone: [0.47, 0.47, 0.46] },
    dubai: { hand: 1, line: [0.8, 0.8, 0.76], lamp: [1, 0.8, 0.52], tree: 0.55, walk: [3.4, 2.6], palm: 0.85, tone: [0.62, 0.55, 0.45] },
    rio: { hand: 1, line: [0.75, 0.52, 0.08], lamp: [1, 0.7, 0.4], tree: 0.7, walk: [3.4, 2.6], palm: 0.3, tone: [0.55, 0.53, 0.5] },
    hk: { hand: -1, line: [0.8, 0.8, 0.76], lamp: [0.98, 0.9, 0.75], tree: 0.3, walk: [3, 2.2], tone: [0.45, 0.44, 0.42] },
    chicago: { hand: 1, line: [0.75, 0.52, 0.08], lamp: [1, 0.7, 0.4], tree: 0.6, walk: [4.4, 3.2], tone: [0.5, 0.49, 0.46] },
    tampa: { hand: 1, line: [0.75, 0.52, 0.08], lamp: [1, 0.78, 0.5], tree: 0.65, walk: [3, 2.2], palm: 0.6, tone: [0.58, 0.55, 0.5] }
  });

  /* ======================= the street graph ======================= */
  /** Point at distance s along a segment, x metres to its right → out [x, z, dirx, dirz]. */
  S.at = function (g, s, x, out) {
    const P = g.P, D = g.D; let i = g.hint || 0; if (i >= D.length - 1 || D[i] > s) i = 0; while (i < D.length - 2 && D[i + 1] < s) i++; g.hint = i;
    const l = D[i + 1] - D[i] || 1, t = (s - D[i]) / l, dx = (P[i * 2 + 2] - P[i * 2]) / l, dz = (P[i * 2 + 3] - P[i * 2 + 1]) / l;
    out[0] = P[i * 2] + (P[i * 2 + 2] - P[i * 2]) * t - dz * x; out[1] = P[i * 2 + 1] + (P[i * 2 + 3] - P[i * 2 + 1]) * t + dx * x; out[2] = dx; out[3] = dz; return out;
  };
  const RC = 24, rk = (i, j) => i * 73856093 ^ j * 19349663, nk = (i, j) => i + "," + j;
  /** Which other carriageway covers (x, z)? */
  S.roadAt = function (C, x, z, not, pad) {
    const L = C.rhash.get(rk(Math.floor(x / RC), Math.floor(z / RC))); if (!L) return null;
    for (const e of L) { if (e.g === not) continue; const dx = e.bx - e.ax, dz = e.bz - e.az, t = clamp(((x - e.ax) * dx + (z - e.az) * dz) / (dx * dx + dz * dz), 0, 1), h = e.g.hw - (pad || 0); if (h > 0 && (x - e.ax - dx * t) ** 2 + (z - e.az - dz * t) ** 2 < h * h) return e.g; } return null;
  };
  S.graph = function (C, T) {
    if (T.G) return T.G; const Y = CITY[C.id] || CITY.nyc; C.rhash = C.rhash || new Map(); C.nodes = C.nodes || new Map(); C.segCells = C.segCells || new Map();
    const N = new Map(), G = (T.G = { segs: [], nodes: N }), key = (x, z) => x.toFixed(1) + "," + z.toFixed(1), use = new Map();
    for (const r of T.R) { if (r.cls > 5) continue; const P = r.P, n = P.length / 2; for (let i = 0; i < n; i++) { const k = key(P[i * 2], P[i * 2 + 1]); use.set(k, (use.get(k) || 0) + (i === 0 || i === n - 1 ? 1 : 2)); } }
    let no = 0;
    const put = (r, a, b) => { // points a..b of a street become one segment
      const P = [], D = [0]; let L = 0; for (let i = a; i <= b; i++) { const x = r.P[i * 2], z = r.P[i * 2 + 1], n = P.length; if (n) { const l = Math.hypot(x - P[n - 2], z - P[n - 1]); if (l < 0.3 && i < b) continue; L += l; D.push(L); } P.push(x, z); } if (L < 0.5) return;
      const hw = Math.max(r.w, r.cls === 7 ? 3 : r.cls === 6 ? 2.6 : 5) / 2, g = { P, D, L, cls: r.cls, hw, seed: Math.floor(hash(Math.round(P[0] * 3) + no, Math.round(P[1] * 3)) * 251), ww: r.cls === 1 || r.cls > 5 ? 0 : r.cls <= 3 ? Y.walk[0] : Y.walk[1], arm: [null, null], T, id: C.id + T.key + "." + no++ }; if (g.ww && hw < 3.2 && r.cls === 5) g.ww = Math.min(g.ww, 1.8);
      const w = hw * 2; g.one = Y.oneway && r.cls >= 2 && w < Y.oneway ? 1 : 0; g.pk = r.cls < 2 || r.cls > 5 ? 0 : w >= 10.4 && r.cls >= 3 ? 3 : w >= 7.4 && r.cls >= 4 ? 2 : 0; if (r.cls === 2 && w < 16) g.pk = 0;
      G.segs.push(g); return g;
    };
    for (const r of T.R) { const n = r.P.length / 2; if (r.cls > 5) { put(r, 0, n - 1); continue; } let a = 0; for (let i = 1; i < n; i++) if (i === n - 1 || use.get(key(r.P[i * 2], r.P[i * 2 + 1])) > 2) { put(r, a, i); a = i; } }
    for (const g of G.segs) {
      const P = g.P, n = P.length / 2;
      if (g.cls < 6) for (let i = 0; i + 1 < n; i++) { const e = { ax: P[i * 2], az: P[i * 2 + 1], bx: P[i * 2 + 2], bz: P[i * 2 + 3], g }; const p = g.hw + 1; for (let u = Math.floor((Math.min(e.ax, e.bx) - p) / RC); u <= Math.floor((Math.max(e.ax, e.bx) + p) / RC); u++) for (let v = Math.floor((Math.min(e.az, e.bz) - p) / RC); v <= Math.floor((Math.max(e.az, e.bz) + p) / RC); v++) { const k = rk(u, v); let A = C.rhash.get(k); if (!A) C.rhash.set(k, (A = [])); A.push(e); } }
      const q = [0, 0, 0, 0], CS = C.CELL, seen = new Set(); for (let s = 0; s <= g.L; s += 20) { S.at(g, s, 0, q); for (const o of [-1, 1]) { const k = Math.floor((q[0] - q[3] * o * g.hw) / CS) + "," + Math.floor((q[1] + q[2] * o * g.hw) / CS); if (!seen.has(k)) { seen.add(k); let A = C.segCells.get(k); if (!A) C.segCells.set(k, (A = [])); A.push(g); } } }
      if (g.cls > 5) continue;
      for (let e = 0; e < 2; e++) {
        const i = e ? n - 1 : 0, j = e ? n - 2 : 1, x = P[i * 2], z = P[i * 2 + 1], l = Math.hypot(P[j * 2] - x, P[j * 2 + 1] - z) || 1, k = key(x, z);
        let nd = N.get(k); if (!nd) { const a = Math.round(x), b = Math.round(z); N.set(k, (nd = { x, z, arms: [] })); let same = null; for (let u = -1; u <= 1 && !same; u++) for (let v = -1; v <= 1; v++) { const w = C.nodes.get(nk(a + u, b + v)); if (w && w.T !== T) { same = w; break; } } if (same) { nd.twin = same; same.twin = nd; } nd.T = T; C.nodes.set(nk(a, b), nd); }
        const arm = { g, e, dx: (P[j * 2] - x) / l, dz: (P[j * 2 + 1] - z) / l, len: g.L, first: g.D[e ? n - 1 : 1] - g.D[e ? n - 2 : 0], c: 0, r: null, l: null, nd }; g.arm[e] = arm; nd.arms.push(arm);
      }
    }
    for (const nd of N.values()) {
      const A = nd.arms; for (const a of A) a.ang = Math.atan2(a.dz, a.dx); A.sort((p, q) => p.ang - q.ang); nd.deg = A.length; nd.top = Math.min(...A.map((a) => a.g.cls)); nd.off = Math.floor(hash(Math.round(nd.x), Math.round(nd.z)) * S.CYCLE);
      nd.ctrl = nd.deg > 2 && nd.top > 1 && nd.top < 5 || nd.deg > 3 && nd.top === 5 && nd.arms.every((a) => a.g.hw > 3.6); const a0 = A[0].ang; for (const a of A) a.axis = Math.abs(Math.sin(a.ang - a0)) > 0.7 ? 1 : 0;
      // angles grow from +x to +z: the next arm lies on the right-hand side (right of travel away from the node = (-dz, dx))
      const cut = (a, b, ha, hb) => { let f = b.ang - a.ang; if (f <= 0) f += TAU; const s = Math.sin(f), c = Math.cos(f); if (A.length < 2 || Math.abs(s) < 0.2 && f > 1) return [0, 0]; const m = Math.min(28, a.len * 0.46), k = Math.min(28, b.len * 0.46), d = Math.max(0.05, Math.abs(s)) * Math.sign(s || 1); return [clamp((hb + ha * c) / d, -ha * 1.4, m), clamp((ha + hb * c) / d, -hb * 1.4, k)]; };
      for (let i = 0; i < A.length; i++) { const a = A[i], b = A[(i + 1) % A.length], q = cut(a, b, a.g.hw, b.g.hw), o = cut(a, b, a.g.hw + a.g.ww, b.g.hw + b.g.ww); a.r = [q[0], Math.max(q[0], o[0])]; b.l = [q[1], Math.max(q[1], o[1])]; if (o[0] < 0) a.r[1] = o[0]; if (o[1] < 0) b.l[1] = o[1]; }
      for (const a of A) a.c = Math.max(0, a.r[0], a.l[0]);
    }
    return G;
  };
  /** Lanes of a segment: list of { x, dir } (x metres right of the centre line, dir 1 along the points). */
  S.lanes = function (g, Y) {
    if (g.lanes) return g.lanes; const L = [], l = g.pk & 1 ? S.PARK : 0.4, r = g.pk & 2 ? S.PARK : 0.4, w = g.hw * 2 - l - r, h = Y.hand; g.x0 = -g.hw + l;
    let n = Math.max(1, Math.floor(w / 3)); if (!g.one) n = Math.max(2, n - (n & 1)); g.nl = n; g.lw = w / n; if (g.cls > 5) n = 0;
    for (let k = 0; k < n; k++) { const x = g.x0 + (k + 0.5) * g.lw; L.push({ x, k, dir: g.one ? 1 : (k >= n / 2 ? 1 : -1) * h }); } return (g.lanes = L);
  };
  /** Is the signal green for an arm of a junction? 0 red · 1 amber · 2 green (the shader's lamps run on the same clock). */
  S.light = (nd, axis) => { const t = (RJ.facade.U.uTime.value + nd.off + axis * 20) % S.CYCLE; return t < 15 ? 2 : t < 18 ? 1 : 0; };

  /* ======================= geometry ======================= */
  class SBuf {
    constructor() { this.m = 8192; this.p = new Float32Array(this.m * 3); this.s = new Float32Array(this.m * 4); this.n = new Int8Array(this.m * 4); this.t = new Uint8Array(this.m * 4); this.i = new Uint32Array(this.m * 2); this.v = this.k = 0; }
    vert(x, y, z, nx, ny, nz, a, b, c, d, k, l, f, sd) {
      const v = this.v++; if (v >= this.m) { this.m *= 2; const g = (A, w, o) => { const q = new A(this.m * w); q.set(o); return q; }; this.p = g(Float32Array, 3, this.p); this.s = g(Float32Array, 4, this.s); this.n = g(Int8Array, 4, this.n); this.t = g(Uint8Array, 4, this.t); }
      let o = v * 3; this.p[o] = x; this.p[o + 1] = y; this.p[o + 2] = z; o = v * 4; this.n[o] = nx * 127; this.n[o + 1] = ny * 127; this.n[o + 2] = nz * 127; this.s[o] = a; this.s[o + 1] = b; this.s[o + 2] = c; this.s[o + 3] = d; this.t[o] = k; this.t[o + 1] = l; this.t[o + 2] = f; this.t[o + 3] = sd; return v;
    }
    tri(a, b, c) { if (this.k + 3 > this.i.length) { const j = new Uint32Array(this.i.length * 2); j.set(this.i); this.i = j; } this.i[this.k++] = a; this.i[this.k++] = b; this.i[this.k++] = c; }
    /** a, b, c, d: left-start, right-start, right-end, left-end seen from above along the street */
    quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
    *geometry() {
      if (!this.v) return null; const g = new THREE.BufferGeometry(), n = this.v, A = (nm, a, w, z) => g.setAttribute(nm, new THREE.BufferAttribute(a.slice(0, n * w), w, !!z)); A("position", this.p, 3); A("normal", this.n, 4, 1); yield; A("aS", this.s, 4); A("aK", this.t, 4); yield;
      const I = this.i.subarray(0, this.k); g.setIndex(new THREE.BufferAttribute(n > 65535 ? I.slice() : new Uint16Array(I), 1)); g.computeBoundingSphere(); return g;
    }
  }
  let SB = null; const take = () => { const b = SB || new SBuf(); SB = null; b.v = b.k = 0; return b; }, give = (b) => { SB = b; };
  const Q = [0, 0, 0, 0], W1 = [0, 0, 0, 0], ST = [];
  /** Stations along s0..s1: the corners of the line, and in between so the street follows the ground. */
  function stations(g, s0, s1, step) { ST.length = 0; ST.push(s0); for (let i = 1; i < g.D.length - 1; i++) if (g.D[i] > s0 + 0.4 && g.D[i] < s1 - 0.4) ST.push(g.D[i]); ST.push(s1); if (step) for (let i = 0; i + 1 < ST.length; i++) { const l = ST[i + 1] - ST[i]; if (l > step * 1.3) { const n = Math.ceil(l / step), a = ST[i], add = []; for (let k = 1; k < n; k++) add.push(a + l * k / n); ST.splice(i + 1, 0, ...add); i += n - 1; } } return ST; }
  /** Like at(), but on a corner of the line the offset is mitred so left and right edges stay closed. */
  function edge(g, s, x, out) { S.at(g, s, x, out); const i = g.hint, D = g.D; let k = -1; if (Math.abs(D[i] - s) < 0.01 && i > 0) k = i; else if (Math.abs(D[i + 1] - s) < 0.01 && i + 2 < D.length) k = i + 1; if (k < 0) return out;
    const P = g.P, ax = P[k * 2] - P[k * 2 - 2], az = P[k * 2 + 1] - P[k * 2 - 1], bx = P[k * 2 + 2] - P[k * 2], bz = P[k * 2 + 3] - P[k * 2 + 1], la = Math.hypot(ax, az) || 1, lb = Math.hypot(bx, bz) || 1; let mx = ax / la + bx / lb, mz = az / la + bz / lb; const m = Math.hypot(mx, mz) || 1; mx /= m; mz /= m; const c = Math.max(0.5, (mx * ax + mz * az) / la); out[0] = P[k * 2] - mz * x / c; out[1] = P[k * 2 + 1] + mx * x / c; return out; }
  const flags = (g) => (g.arm[0] && g.arm[0].nd.ctrl ? 1 : 0) | (g.arm[1] && g.arm[1].nd.ctrl ? 2 : 0) | (g.arm[0] && g.arm[0].nd.deg > 2 ? 4 : 0) | (g.arm[1] && g.arm[1].nd.deg > 2 ? 8 : 0) | (g.cls << 4), lanesOf = (g, Y) => { S.lanes(g, Y); return Math.min(15, g.nl) | (g.one ? 16 : 0) | ((g.pk & 3) << 5); };

  S.tile = function* (C, T, tl, opts) {
    const Y = CITY[C.id] || CITY.nyc, G = S.graph(C, T); yield; const B = take(), ox = tl.x, oz = tl.z, gy = (x, z) => opts.ground(x, z) + S.UP, step = opts.flat ? 0 : 14; let n = 0;
    for (const a of T.A) { area(B, C, a, ox, oz, gy); yield; }
    for (const g of G.segs) {
      if ((++n & 7) === 0) yield; const lo = g.cls > 5 ? 0 : g.arm[0].c, hi = g.L - (g.cls > 5 ? 0 : g.arm[1].c), ln = lanesOf(g, Y), fl = flags(g), kd = g.cls === 7 ? 11 : g.cls === 6 ? 12 : 0, dy = g.cls === 7 ? -0.03 : g.cls === 6 ? -0.06 : 0;
      if (hi - lo > 0.4) { let v = -1; for (const s of stations(g, lo, hi, step)) { edge(g, s, -g.hw, Q); edge(g, s, g.hw, W1); const a = B.vert(Q[0] - ox, gy(Q[0], Q[1]) + dy, Q[1] - oz, 0, 1, 0, -g.hw, s - lo, hi - s, g.hw, kd, ln, fl, g.seed); B.vert(W1[0] - ox, gy(W1[0], W1[1]) + dy, W1[1] - oz, 0, 1, 0, g.hw, s - lo, hi - s, g.hw, kd, ln, fl, g.seed); if (v >= 0) B.quad(v, v + 1, a + 1, a); v = a; } }
      if (g.ww) for (const sd of [-1, 1]) walk(B, C, g, sd, ox, oz, gy);
    }
    yield;
    for (const nd of G.nodes.values()) { // the paved middle of a junction: fan over arm mouths and kerb corners
      const A = nd.arms; if (A.length < 2) continue; if ((++n & 15) === 0) yield; const y = gy(nd.x, nd.z), c = B.vert(nd.x - ox, y, nd.z - oz, 0, 1, 0, 0, 0, 0, 12, 1, 0, nd.ctrl ? 1 : 0, nd.off); let f = -1, l = -1; const pt = (x, z) => { const v = B.vert(x - ox, gy(x, z), z - oz, 0, 1, 0, x - nd.x, z - nd.z, 1, 12, 1, 0, nd.ctrl ? 1 : 0, nd.off); if (l >= 0) B.tri(c, l, v); else f = v; l = v; };
      for (const a of A) { const h = a.g.hw; pt(nd.x + a.dx * a.c + a.dz * h, nd.z + a.dz * a.c - a.dx * h); pt(nd.x + a.dx * a.c - a.dz * h, nd.z + a.dz * a.c + a.dx * h); pt(nd.x + a.dx * a.r[0] - a.dz * h, nd.z + a.dz * a.r[0] + a.dx * h); }
      B.tri(c, l, f);
    }
    const g = yield* B.geometry(); give(B); return g;
  };
  /** One pavement: raised, with its kerb face, broken where another street runs through it. */
  function walk(B, C, g, sd, ox, oz, gy) {
    const a0 = g.arm[0], a1 = g.arm[1], k0 = sd > 0 ? a0.r : a0.l, k1 = sd > 0 ? a1.l : a1.r, i0 = k0[0], i1 = g.L - k1[0], o0 = Math.min(k0[1], g.L * 0.48), o1 = g.L - Math.min(k1[1], g.L * 0.48), hw = g.hw, w = g.ww; if (i1 - i0 < 0.6) return;
    const L = stations(g, Math.max(i0, o0, 0), Math.min(i1, o1, g.L), 13).slice(); L[0] = i0; L[L.length - 1] = i1; const K = S.KERB, fl = flags(g); let p = -1, m = 0;
    for (let i = 0; i < L.length; i++) {
      const s = L[i], so = i === 0 ? o0 : i === L.length - 1 ? o1 : s; at2(g, s, sd * hw, Q); at2(g, so, sd * (hw + w), W1); const bad = i && S.roadAt(C, (Q[0] + W1[0]) / 2 - Q[2] * (s - L[i - 1]) / 2, (Q[1] + W1[1]) / 2 - Q[3] * (s - L[i - 1]) / 2, g, 0.4), y0 = gy(Q[0], Q[1]), y = y0 + K, yo = gy(W1[0], W1[1]) + K;
      const v = B.vert(Q[0] - ox, y, Q[1] - oz, 0, 1, 0, 0, s - i0, i1 - s, w, 2, g.cls, fl, g.seed); B.vert(W1[0] - ox, yo, W1[1] - oz, 0, 1, 0, w, so - i0, i1 - so, w, 2, g.cls, fl, g.seed); const nx = Q[3] * sd, nz = -Q[2] * sd; B.vert(Q[0] - ox, y, Q[1] - oz, nx, 0, nz, 0, s - i0, i1 - s, w, 3, g.cls, fl, g.seed); B.vert(Q[0] - ox, y0 - 0.05, Q[1] - oz, nx, 0, nz, K, s - i0, i1 - s, w, 3, g.cls, fl, g.seed);
      if (i && !bad) { if (sd > 0) { B.quad(p, p + 1, v + 1, v); B.quad(p + 3, p + 2, v + 2, v + 3); } else { B.quad(p + 1, p, v, v + 1); B.quad(p + 2, p + 3, v + 3, v + 2); } m++; } p = v;
    }
    (g.wk = g.wk || [null, null])[sd > 0 ? 1 : 0] = m ? [i0, i1] : null;
  }
  function at2(g, s, x, o) { if (s >= 0 && s <= g.L) return edge(g, s, x, o); const e = s < 0 ? 0 : g.L; S.at(g, e, x, o); o[0] += o[2] * (s - e); o[1] += o[3] * (s - e); return o; }
  const KIND = [0, 4, 5, 6, 7, 8, 9, 10];
  /** Parks, squares, pitches: painted in the frame of their longest side. */
  function area(B, C, a, ox, oz, gy) {
    const O = RJ.osm.geo, P = a.P, n = P.length / 2; let bl = -1, ux = 1, uz = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n, dx = P[j * 2] - P[i * 2], dz = P[j * 2 + 1] - P[i * 2 + 1], l = Math.hypot(dx, dz); if (l > bl) { bl = l; ux = dx / l; uz = dz / l; } }
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (let i = 0; i < n; i++) { const u = P[i * 2] * ux + P[i * 2 + 1] * uz, v = -P[i * 2] * uz + P[i * 2 + 1] * ux; a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v); } const cu = (a0 + a1) / 2, cv = (b0 + b1) / 2, hu = (a1 - a0) / 2, hv = (b1 - b0) / 2;
    a.fr = { ux, uz, x: ux * cu - uz * cv, z: uz * cu + ux * cv, hu, hv }; const T = O.earcut(P), up = O.area2(P) < 0, v0 = B.v, k = KIND[a.ty] || 4, lift = a.ty === 4 ? -0.1 : a.ty === 5 ? 0 : -0.13, sd = Math.floor(hash(Math.round(P[0]), Math.round(P[1])) * 251);
    for (let i = 0; i < n; i++) { const x = P[i * 2], z = P[i * 2 + 1]; B.vert(x - ox, gy(x, z) + lift, z - oz, 0, 1, 0, x * ux + z * uz - cu, -x * uz + z * ux - cv, hu, hv, k, 0, 0, sd); }
    for (let t = 0; t < T.length; t += 3) if (up) B.tri(v0 + T[t], v0 + T[t + 1], v0 + T[t + 2]); else B.tri(v0 + T[t], v0 + T[t + 2], v0 + T[t + 1]);
  }
  S.far = function* (C, Ts, Bk, opts) {
    const Y = CITY[C.id] || CITY.nyc, B = take(), ox = Bk.x, oz = Bk.z, gy = (x, z) => opts.ground(x, z) + S.UP; let n = 0;
    for (const T of Ts) { const G = S.graph(C, T); yield; for (const a of T.A) if (Math.abs(RJ.osm.geo.area2(a.P)) > 2500) { area(B, C, a.P.length > 40 ? Object.assign({}, a, { P: RJ.osm.geo.simplify(a.P, 4) }) : a, ox, oz, gy); } yield;
      for (const g of G.segs) { if (g.cls > 5) continue; if ((++n & 31) === 0) yield; const ln = lanesOf(g, Y), fl = flags(g), w = g.hw + g.ww; let v = -1; for (const s of stations(g, 0, g.L, opts.flat ? 0 : 40)) { edge(g, s, -w, Q); edge(g, s, w, W1); const a = B.vert(Q[0] - ox, gy(Q[0], Q[1]), Q[1] - oz, 0, 1, 0, -w, s, g.L - s, g.hw, 20, ln, fl, g.seed); B.vert(W1[0] - ox, gy(W1[0], W1[1]), W1[1] - oz, 0, 1, 0, w, s, g.L - s, g.hw, 20, ln, fl, g.seed); if (v >= 0) B.quad(v, v + 1, a + 1, a); v = a; } } }
    const g = yield* B.geometry(); give(B); return g;
  };

  /* ======================= trees and street furniture ======================= */
  const CC = (S.CARC = [[0.72, 0.73, 0.74], [0.06, 0.06, 0.07], [0.35, 0.36, 0.38], [0.82, 0.82, 0.8], [0.38, 0.05, 0.05], [0.07, 0.13, 0.28], [0.12, 0.2, 0.16], [0.5, 0.45, 0.36]]);
  const BARK = [0.2, 0.16, 0.12], IRON = [0.09, 0.1, 0.1], POLE = [0.3, 0.32, 0.32];
  // the shader's hash, so parked cars drawn by the shader far off and the real ones close by are the same cars
  const fr = (x) => x - Math.floor(x); S.h2 = (x, y) => { let a = fr(x * 0.1031), b = fr(y * 0.1031), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); };
  function tree(buf, sd, x, y, z, h, palm, still) {
    const D = RJ.cityDetail, r = hash(sd, 3), c = D.GREENS[Math.floor(hash(sd, 4) * 4)], o = still ? 0 : null;
    if (palm) { D.drum(buf, sd, x, y, z, 0.24, h, 5, 0, [0.42, 0.34, 0.25], null, 0.16); const v = buf.v; void v; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + r * 6, cx = Math.cos(a), cz = Math.sin(a), l = 2.6 + r * 0.8, w = 0.55, p0 = [x - cz * 0.1, y + h, z + cx * 0.1], p1 = [x + cz * 0.1, y + h, z - cx * 0.1], m0 = [x + cx * l * 0.55 - cz * w, y + h + 0.7, z + cz * l * 0.55 + cx * w], m1 = [x + cx * l * 0.55 + cz * w, y + h + 0.7, z + cz * l * 0.55 - cx * w], e0 = [x + cx * l, y + h - 0.9, z + cz * l]; for (const f of [1, -1]) { const q = (A, B2, C2, E) => D.quad(buf, sd, A, B2, C2, E, 0, f, 0, 0, 0, 0, 5, c); if (f > 0) { q(p0, p1, m1, m0); q(m0, m1, e0, e0); } else { q(m0, m1, p1, p0); q(e0, e0, m1, m0); } } } return; }
    D.drum(buf, sd, x, y, z, 0.2, h * 0.5, 4, 0, BARK, null, 0.12); if (still && buf.v) for (let k = buf.v - 16; k < buf.v; k++) if (k >= 0) buf.f[k * 4 + 1] = 0;
    const R = h * (0.27 + r * 0.08); for (let k = 0; k < 4; k++) { const a = r * 9 + k * 2.25, d = k ? R * 0.62 : R * 0.1, q = (k ? 0.66 : 0.8) * (0.85 + 0.3 * hash(sd + k, 5)); D.leaf(buf, sd + k, x + Math.cos(a) * d, y + h * (k ? 0.56 + 0.07 * k : 0.78), z + Math.sin(a) * d, R * q, h * 0.21 * (k ? 1 : 1.15), [c[0] * (0.88 + k * 0.1), c[1] * (0.9 + k * 0.07), c[2]], 5, o); }
  }
  S.tree = tree;
  S.trees = function* (buf, C, T, opts) {
    const Y = CITY[C.id] || CITY.nyc, G = S.graph(C, T), gy = (x, z) => opts.ground(x, z) + S.UP + S.KERB, am = RJ.settings.quality === "low" ? 0.55 : 1; let n = 0; const L = [];
    for (const g of G.segs) { if (!g.ww || g.ww < 1.6 || hash(g.seed, 7) > Y.tree || g.L < 24) continue; if ((++n & 7) === 0) yield; const palm = Y.palm && hash(g.seed, 8) < Y.palm, gap = palm ? 15 : 10.5;
      for (const sd of [-1, 1]) { const K = g.wk && g.wk[sd > 0 ? 1 : 0]; if (g.wk && !K) continue; const a = Math.max(8, g.arm[0].c + 6), e = g.L - Math.max(8, g.arm[1].c + 6); let k = 0; for (let s = a; s < e; s += gap) { const h = hash(g.seed * 7 + ++k, sd + 11); if (h > 0.8 * am) continue; S.at(g, s + h * 2, sd * (g.hw + 1.05), Q); if (C.inside(Q[0], Q[1]) || S.roadAt(C, Q[0], Q[1], g, -0.3)) continue; L.push([Math.floor(h * 9e3) + k, Q[0], gy(Q[0], Q[1]), Q[1], palm ? 7 + h * 5 : 6 + h * 5.5, palm]); } } }
    for (const a of T.A) { if (a.ty !== 1 && a.ty !== 2 && a.ty !== 7 && a.ty !== 4) continue; const P = a.P; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); z0 = Math.min(z0, P[i + 1]); z1 = Math.max(z1, P[i + 1]); }
      const A = Math.abs(RJ.osm.geo.area2(P)); if (A < 150) continue; const st = Math.max(a.ty === 2 ? 9 : a.ty === 4 ? 15 : 12.5, Math.sqrt(A / 420)); let q = 0;
      for (let i = Math.ceil(x0 / st); i * st < x1; i++) for (let j = Math.ceil(z0 / st); j * st < z1; j++) { if ((++q & 63) === 0) yield; const h = hash(i, j), x = (i + (hash(i + 9, j) - 0.5) * 0.8) * st, z = (j + (hash(i, j + 9) - 0.5) * 0.8) * st; if (h > (a.ty === 2 ? 0.95 : a.ty === 4 ? 0.22 : 0.62) * am || !RJ.osm.geo.inPoly(P, x, z) || C.inside(x, z) || S.roadAt(C, x, z, null, -2)) continue; const pl = Y.palm && hash(i, j + 5) < Y.palm * 0.6; L.push([Math.floor(h * 9e3), x, gy(x, z) - 0.2, z, pl ? 9 + h * 6 : 7 + hash(j, i) * 7, pl]); } }
    // twice in one mesh, one part of which is drawn: a single lump for the distance (up to buf.mark), then the real crowns
    for (const t of L) { if ((++n & 31) === 0) yield; const [sd, x, y, z, h, pm] = t, D = RJ.cityDetail; if (pm) { D.leaf(buf, sd, x, y + h - 0.5, z, 2.5, 0.75, D.GREENS[Math.floor(hash(sd, 4) * 4)], 5, 0); continue; } const r = hash(sd, 3), c = D.GREENS[Math.floor(hash(sd, 4) * 4)], R = h * (0.27 + r * 0.08); D.leaf(buf, sd, x, y + h * 0.7, z, R * 1.28, h * 0.32, c, 5, 0); }
    buf.mark = buf.k; for (const t of L) { if ((++n & 15) === 0) yield; tree(buf, ...t, true); }
  };
  function car(buf, sd, x, y, z, ax, az, col, t) { // a parked car: low body, glazed cabin, dark sills
    const D = RJ.cityDetail, L = t > 0.85 ? 2.55 : 2.2, H = t > 0.85 ? 1.15 : 0.62, q = (a, b, c, d, nx, ny, nz, f, cl) => D.quad(buf, sd, a, b, c, d, nx, ny, nz, 0, -2, 0, f, cl), P = (u, v, h) => [x + ax * u - az * v, y + h, z + az * u + ax * v];
    D.box(buf, sd, x, y + 0.32, z, L, H, 0.88, ax, az, 0, col, -2); D.box(buf, sd, x, y + 0.02, z, L * 0.9, 0.34, 0.84, ax, az, 0, [0.03, 0.03, 0.03], -2); const b = 0.32 + H, h = t > 0.85 ? 0.75 : 0.52, r0 = t > 0.85 ? -L * 0.95 : -L * 0.72, r1 = L * 0.42, g = [0.1, 0.12, 0.14], s = 0.8, u = 0.68;
    q(P(r0, s, b), P(r1, s, b), P(r1 - 0.55, u, b + h), P(r0 + 0.35, u, b + h), -az, 0.2, ax, 2, g); q(P(r1, -s, b), P(r0, -s, b), P(r0 + 0.35, -u, b + h), P(r1 - 0.55, -u, b + h), az, 0.2, -ax, 2, g); q(P(r1, s, b), P(r1, -s, b), P(r1 - 0.55, -u, b + h), P(r1 - 0.55, u, b + h), ax, 0.5, az, 2, g); q(P(r0, -s, b), P(r0, s, b), P(r0 + 0.35, u, b + h), P(r0 + 0.35, -u, b + h), -ax, 0.5, -az, 2, g); q(P(r0 + 0.35, u, b + h), P(r1 - 0.55, u, b + h), P(r1 - 0.55, -u, b + h), P(r0 + 0.35, -u, b + h), 0, 1, 0, 0, col);
  }
  const SIT = ["sit", "sittalk", "sit"], EAT = ["siteat", "sittalk", "siteat"];
  S.furnish = function* (buf, C, cell, opts) {
    const Y = CITY[C.id] || CITY.nyc, D = RJ.cityDetail, CS = C.CELL, x0 = cell.i * CS, z0 = cell.j * CS, inC = (x, z) => x >= x0 && x < x0 + CS && z >= z0 && z < z0 + CS, gy = (x, z) => opts.ground(x, z) + S.UP, L = C.segCells && C.segCells.get(cell.i + "," + cell.j); let n = 0; const seat = (x, y, z, yaw, acts, swim) => { (cell.spots = cell.spots || []).push({ x, y, z, yaw, acts, swim, on: true, p: null }); }; if (!L) return; D.lit(1);
    for (const g of L) {
      if (g.cls > 5) continue; yield; const a0 = g.arm[0], a1 = g.arm[1], lo = a0.c, hi = g.L - a1.c; S.lanes(g, Y);
      for (const sd of [-1, 1]) {
        const K = g.wk && g.wk[sd > 0 ? 1 : 0], put = (s, off) => { S.at(g, s, sd * (g.hw + off), Q); return inC(Q[0], Q[1]) && !C.inside(Q[0], Q[1]) && !S.roadAt(C, Q[0], Q[1], g, -0.2); };
        // lamps, both sides in turn, where the shader puts their pools of light
        if (K) for (let k = 0, s = lo + S.LAMP * (sd > 0 ? 0.5 : 1); s < hi - 2; s += S.LAMP, k++) if (put(s, 0.55)) { const x = Q[0], z = Q[1], ix = Q[3] * sd, iz = -Q[2] * sd, y = gy(x, z) + S.KERB, h = g.cls <= 3 ? 8.6 : 6.6, a = g.cls <= 3 ? 2 : 1.1; D.drum(buf, 1, x, y, z, 0.13, h, 5, 1, POLE, null, 0.07); D.box(buf, 1, x + ix * a / 2, y + h - 0.1, z + iz * a / 2, a / 2, 0.09, 0.05, ix, iz, 1, POLE, -h); D.box(buf, 1, x + ix * a, y + h - 0.2, z + iz * a, 0.42, 0.14, 0.17, ix, iz, 1, POLE, -h); D.box(buf, 1, x + ix * a, y + h - 0.26, z + iz * a, 0.36, 0.07, 0.14, ix, iz, 3, Y.lamp, -h); }
        // parked cars
        if (g.pk & (sd > 0 ? 2 : 1)) { const id0 = sd > 0 ? 40 : 0; for (let k = 1; (k + 1) * S.SLOT < hi - lo - 5; k++) { if (k * S.SLOT < 7) continue; const h = S.h2(k + id0, g.seed); if (h > 0.74) continue; S.at(g, lo + (k + 0.5) * S.SLOT, sd * (g.hw - 1.12), Q); if (!inC(Q[0], Q[1])) continue; const f = g.one || sd * Y.hand > 0 ? 1 : -1; car(buf, k, Q[0], gy(Q[0], Q[1]), Q[1], Q[2] * f, Q[3] * f, CC[Math.floor(fr(h * 37) * 8)], fr(h * 91)); if ((++n & 15) === 0) yield; } }
        if (!K || g.ww < 1.8) continue;
        // everything else that stands on a pavement, one thing per 12 m
        for (let k = 1; k * 12 < hi - lo - 12; k++) { const h = hash(g.seed * 31 + k, sd * 5 + 77), t = hash(g.seed * 17 + k, sd * 3 + 5), s = lo + k * 12 + t * 4; if (h > 0.62 || !put(s, 0.8)) continue; const x = Q[0], z = Q[1], dx = Q[2], dz = Q[3], ix = dz * sd, iz = -dx * sd, y = gy(x, z) + S.KERB;
          if (h < 0.07) { D.drum(buf, k, x, y, z, 0.17, 0.62, 6, 0, C.id === "nyc" ? [0.12, 0.12, 0.13] : [0.55, 0.09, 0.05], C.id === "nyc" ? [0.6, 0.6, 0.58] : null, 0.13); D.box(buf, k, x, y + 0.36, z, 0.26, 0.13, 0.08, dx, dz, 0, [0.5, 0.5, 0.48], -1); }
          else if (h < 0.17) D.drum(buf, k, x, y, z, 0.29, 0.92, 8, 1, C.id === "nyc" ? [0.1, 0.2, 0.13] : [0.2, 0.21, 0.22], [0.05, 0.05, 0.05], 0.33);
          else if (h < 0.29) { D.box(buf, k, x, y + 0.42, z, 0.85, 0.07, 0.24, dx, dz, 0, [0.42, 0.28, 0.16], -1); D.box(buf, k, x + ix * -0.0, y + 0.5, z, 0.85, 0.4, 0.03, dx, dz, 0, [0.42, 0.28, 0.16], -1.2); for (const q of [-0.7, 0.7]) D.box(buf, k, x + dx * q, y, z + dz * q, 0.04, 0.44, 0.24, dx, dz, 1, IRON, -1); if (t < 0.6) seat(x + dx * (t - 0.3), y, z + dz * (t - 0.3), Math.atan2(ix, iz), SIT); }
          else if (h < 0.36 && g.cls <= 4) { const w = 2.1; for (const q of [-w, 0, w]) D.box(buf, k, x + dx * q - ix * 0.5, y, z + dz * q - iz * 0.5, 0.04, 2.5, 0.04, dx, dz, 1, POLE, -3); D.box(buf, k, x - ix * 0.5, y + 0.4, z - iz * 0.5, w, 1.9, 0.02, dx, dz, 2, [0.3, 0.36, 0.4], -3); D.box(buf, k, x, y + 2.5, z, w + 0.2, 0.1, 0.8, dx, dz, 1, POLE, -3); D.box(buf, k, x, y + 2.44, z, w * 0.8, 0.06, 0.1, dx, dz, 3, [1, 0.96, 0.88], -3); D.box(buf, k, x - ix * 0.25, y + 0.45, z - iz * 0.25, 1.4, 0.06, 0.2, dx, dz, 0, [0.4, 0.3, 0.2], -3); D.box(buf, 1, x + dx * (w + 0.1), y + 0.35, z + dz * (w + 0.1), 0.06, 1.8, 0.6, dx, dz, 1, POLE, -3); D.box(buf, 1, x + dx * (w + 0.1), y + 0.45, z + dz * (w + 0.1), 0.08, 1.6, 0.52, dx, dz, 3, [[0.62, 0.42, 0.28], [0.3, 0.45, 0.55], [0.58, 0.32, 0.36], [0.62, 0.6, 0.5]][k & 3], -3); }
          else if (h < 0.41 && g.ww > 3) { D.box(buf, k, x - ix, y, z - iz, 1.5, 2.3, 0.95, dx, dz, 0, [0.12, 0.24, 0.18], -3); D.box(buf, k, x - ix * 0.02, y + 1, z - iz * 0.02, 1.3, 1, 0.02, dx, dz, 4, [0.5, 0.42, 0.3], -3); D.box(buf, k, x - ix, y + 2.3, z - iz, 1.75, 0.16, 1.25, dx, dz, 0, [0.08, 0.16, 0.12], -3); }
          else if (h < 0.52 && g.ww > 2.8) { for (const q of [-1.3, 1.3]) { const px = x + dx * q - ix * 1.4, pz = z + dz * q - iz * 1.4; if (C.inside(px, pz)) continue; D.drum(buf, k, px, y + 0.7, pz, 0.42, 0.04, 8, 0, [0.8, 0.79, 0.75]); D.drum(buf, k, px, y, pz, 0.04, 0.72, 4, 1, IRON); for (const c of [-0.72, 0.72]) { D.box(buf, k, px + dx * c, y + 0.42, pz + dz * c, 0.2, 0.05, 0.2, dx, dz, 0, [0.4, 0.26, 0.16], -1); D.box(buf, k, px + dx * c * 1.25, y + 0.42, pz + dz * c * 1.25, 0.03, 0.46, 0.2, dx, dz, 0, [0.4, 0.26, 0.16], -1); if (hash(k + c, g.seed + q) < 0.75) seat(px + dx * c, y, pz + dz * c, Math.atan2(-dx * c, -dz * c), EAT); } if (t < 0.6) { D.drum(buf, k, px, y + 0.7, pz, 0.03, 1.6, 4, 1, POLE); D.drum(buf, k, px, y + 2.2, pz, 1.25, 0.4, 8, 0, t < 0.2 ? [0.6, 0.12, 0.08] : t < 0.4 ? [0.8, 0.77, 0.68] : [0.1, 0.3, 0.2], null, 0.05); } } }
          else if (h < 0.58) { D.box(buf, k, x, y, z, 0.9, 0.55, 0.4, dx, dz, 0, [0.5, 0.49, 0.46], -1); for (const q of [-0.5, 0, 0.5]) D.leaf(buf, k, x + dx * q, y + 0.8, z + dz * q, 0.42, 0.38, D.GREENS[k & 3], 5, -1.5); }
          else D.box(buf, k, x, y, z, 0.32, 1.25, 0.24, dx, dz, 1, [0.08, 0.16, 0.3], -2); }
      }
      // signals: a mast at the near corner, an arm over the lanes that have to stop
      for (const a of [a0, a1]) { const nd = a.nd; if (!nd.ctrl || g.L < 14) continue; const out = -Y.hand, x = nd.x + a.dx * (a.c + 1.2) - a.dz * (g.hw + 0.7) * out, z = nd.z + a.dz * (a.c + 1.2) + a.dx * (g.hw + 0.7) * out; if (!inC(x, z) || C.inside(x, z) || S.roadAt(C, x, z, g, 0)) continue; if (g.one && a.e === 0) continue; // nobody comes out of the start of a one-way street
        const y = gy(x, z) + S.KERB, ix = a.dz * out, iz = -a.dx * out, arm = Math.min(g.hw + (g.one ? 0 : 0), 6.5), sd = nd.off + a.axis * 100; D.drum(buf, 1, x, y, z, 0.12, 6.1, 6, 1, POLE, null, 0.09); D.box(buf, 1, x + ix * arm / 2, y + 5.9, z + iz * arm / 2, arm / 2, 0.12, 0.06, ix, iz, 1, POLE, -6.5);
        const head = (px, py, pz) => { D.box(buf, 1, px, py, pz, 0.17, 1.02, 0.15, -a.dz, a.dx, 0, C.id === "nyc" || C.id === "chicago" ? [0.62, 0.45, 0.06] : [0.05, 0.05, 0.05], -6.5); for (let k = 0; k < 3; k++) D.box(buf, sd, px + a.dx * 0.155, py + 0.72 - k * 0.31, pz + a.dz * 0.155, 0.11, 0.22, 0.02, -a.dz, a.dx, 7 + k, [[1, 0.1, 0.05], [1, 0.6, 0.05], [0.1, 1, 0.45]][k], -6.5); }; head(x + ix * arm, y + 4.8, z + iz * arm); if (arm > 5) head(x + ix * arm * 0.45, y + 4.8, z + iz * arm * 0.45); head(x + ix * 0.05, y + 2.6, z + iz * 0.05); }
    }
    // benches and lamps in the parks, stalls on some squares
    for (const [ti, tj] of [[0, 0]]) { void ti; void tj; const [e, nn] = opts.toLocal(x0 + CS / 2, z0 + CS / 2), M = C.data.meta.tile, T = C.tiles.get(Math.floor(e / M) + "," + Math.floor(nn / M)); if (!T) break; for (const a of T.A) { if ((a.ty !== 1 && a.ty !== 4) || !a.fr) continue; const F = a.fr, sq = a.ty === 4; if (F.hu * F.hv < 200) continue;
      for (let u = -F.hu + 6; u < F.hu - 5; u += sq ? 9 : 17) for (let v = -F.hv + 6; v < F.hv - 5; v += sq ? 9 : 17) { const h = hash(Math.round(u) + a.P.length, Math.round(v) * 3), x = F.x + F.ux * u - F.uz * v, z = F.z + F.uz * u + F.ux * v; if (h > 0.4 || !inC(x, z) || !RJ.osm.geo.inPoly(a.P, x, z) || C.inside(x, z) || S.roadAt(C, x, z, null, -2)) continue; const y = gy(x, z) - (sq ? 0.1 : 0.13);
        if (h < 0.12) { D.drum(buf, 1, x, y, z, 0.09, 3.6, 5, 1, IRON, null, 0.06); D.drum(buf, 1, x, y + 3.6, z, 0.2, 0.42, 6, 3, Y.lamp, IRON, 0.26); } else if (h < 0.26 || !sq) { D.box(buf, 1, x, y + 0.42, z, 0.9, 0.07, 0.25, F.ux, F.uz, 0, [0.4, 0.27, 0.16], -1); D.box(buf, 1, x - F.uz * 0.24, y + 0.5, z + F.ux * 0.24, 0.9, 0.42, 0.03, F.ux, F.uz, 0, [0.4, 0.27, 0.16], -1); for (const q of [-0.7, 0.7]) D.box(buf, 1, x + F.ux * q, y, z + F.uz * q, 0.04, 0.44, 0.24, F.ux, F.uz, 1, IRON, -1); if (h > 0.18) seat(x + F.ux * 0.35, y, z + F.uz * 0.35, Math.atan2(F.uz, -F.ux), SIT); if (h > 0.3) seat(x - F.ux * 0.35, y, z - F.uz * 0.35, Math.atan2(F.uz, -F.ux), SIT); }
        else { const c = [[0.6, 0.12, 0.08], [0.85, 0.82, 0.74], [0.1, 0.32, 0.22], [0.75, 0.5, 0.12]][Math.floor(h * 97) & 3]; for (const p of [-1.4, 1.4]) for (const q of [-1, 1]) D.box(buf, 1, x + F.ux * p - F.uz * q, y, z + F.uz * p + F.ux * q, 0.04, 2.3, 0.04, 1, 0, 1, POLE, -3); D.box(buf, 1, x, y, z, 1.3, 0.85, 0.5, F.ux, F.uz, 0, [0.5, 0.36, 0.22], -3); D.box(buf, 1, x, y + 0.86, z, 1.25, 0.16, 0.45, F.ux, F.uz, 5, [0.55, 0.3, 0.1], -3); D.box(buf, 1, x, y + 2.3, z, 1.7, 0.1, 1.3, F.ux, F.uz, 0, c, -3); } } yield; } }
  };

  /* ======================= the material ======================= */
  const GLSL = [
    "uniform float uNight; uniform float uTime; uniform float uWet; uniform float uHand; uniform vec3 uLine; uniform vec3 uLampC; uniform vec3 uTone; uniform vec2 uReal; varying vec4 vS; flat varying vec4 vK; varying vec3 vWP; vec3 sCol; float sRough; vec3 sEmis;",
    "float qh(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }",
    "float qn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(qh(i), qh(i + vec2(1.0, 0.0)), f.x), mix(qh(i + vec2(0.0, 1.0)), qh(i + vec2(1.0)), f.x), f.y); }",
    "float bar(float x, float a, float b, float w){ return clamp((x - a) / w + 0.5, 0.0, 1.0) * clamp((b - x) / w + 0.5, 0.0, 1.0); }",
    "vec3 carC(float h){ h = floor(fract(h) * 8.0); return h < 1.0 ? vec3(0.72, 0.73, 0.74) : h < 2.0 ? vec3(0.06, 0.06, 0.07) : h < 3.0 ? vec3(0.35, 0.36, 0.38) : h < 4.0 ? vec3(0.82, 0.82, 0.8) : h < 5.0 ? vec3(0.38, 0.05, 0.05) : h < 6.0 ? vec3(0.07, 0.13, 0.28) : h < 7.0 ? vec3(0.12, 0.2, 0.16) : vec3(0.5, 0.45, 0.36); }",
    // lamps stand every 30 m, left and right in turn: how much of their light falls here
    "float pools(float x, float s, float hw){ vec2 a = vec2(x - hw + 1.0, (fract(s / 30.0) - 0.5) * 30.0), b = vec2(x + hw - 1.0, (fract(s / 30.0 + 0.5) - 0.5) * 30.0); return exp(-dot(a, a) / 62.0) + exp(-dot(b, b) / 62.0); }",
    "void rjRoad(){ float kd = vK.x, x = vS.x, s = vS.y, e = vS.z, hw = vS.w, sd = vK.w, px = max(length(fwidth(vWP.xz)), 0.002), dist = length(vWP - cameraPosition), cls = floor(vK.z / 16.0), wx = fwidth(x) + 0.004, ws = fwidth(s) + 0.004; vec2 W = vWP.xz;",
    "  float n0 = mix(qn(W * 0.9), 0.5, smoothstep(0.4, 1.4, px)), n1 = mix(qn(W * 0.11), 0.5, smoothstep(3.0, 12.0, px)), n2 = px < 0.12 ? mix(qn(W * 9.0), 0.5, smoothstep(0.03, 0.12, px)) : 0.5; sRough = 0.9; sEmis = vec3(0.0); float dirt = 0.82 + 0.16 * n0 + 0.14 * n1 + 0.1 * (n2 - 0.5);",
    "  vec3 asph = vec3(0.2, 0.202, 0.208) * dirt, slab = uTone * dirt, paint = vec3(0.72, 0.72, 0.69) * (0.8 + 0.25 * n0); float fine = 1.0 - smoothstep(0.35, 0.9, px); bool road = kd < 0.5 || (kd > 19.5 && abs(x) < hw), pave = (kd > 1.5 && kd < 3.5) || (kd > 19.5 && abs(x) >= hw);",
    "  if (kd > 0.5 && kd < 1.5) { vec2 g = W; float pt = smoothstep(0.62, 0.66, qn(W * 0.23 + 7.0)) * fine; sCol = asph * (1.0 - 0.16 * pt); vec2 mh = fract(W / 9.0) - 0.5; sCol *= 1.0 - 0.45 * (1.0 - smoothstep(0.36, 0.4, length(mh) * 9.0)) * step(0.6, qh(floor(W / 9.0))) * fine; sEmis = uLampC * (0.35 + 0.65 * exp(-dot(vS.xy, vS.xy) / 200.0)) * uNight * 0.17; }",
    "  else if (road) { float nl = mod(vK.y, 16.0), one = mod(floor(vK.y / 16.0), 2.0), pL = mod(floor(vK.y / 32.0), 2.0), pR = mod(floor(vK.y / 64.0), 2.0), x0 = -hw + (pL > 0.5 ? 2.3 : 0.4), wM = hw * 2.0 - (pL > 0.5 ? 2.3 : 0.4) - (pR > 0.5 ? 2.3 : 0.4), lw = wM / nl, lx = (x - x0) / lw, li = floor(lx), lf = fract(lx), c0 = mod(vK.z, 2.0), c1 = mod(floor(vK.z / 2.0), 2.0), d0 = mod(floor(vK.z / 4.0), 2.0), d1 = mod(floor(vK.z / 8.0), 2.0); bool lane = li >= 0.0 && li < nl;",
    "    sCol = asph; float tyre = lane ? exp(-pow((abs(lf - 0.5) - 0.27) * 7.0, 2.0)) : 0.0; sCol *= 1.0 - 0.13 * tyre * fine; float pt = step(0.8, qh(floor(vec2(s / 7.0, lx * 2.0)) + sd)) * fine; sCol *= 1.0 - 0.17 * pt; float cr = abs(qn(W * 0.5) - 0.5); sCol *= 1.0 - 0.2 * (1.0 - smoothstep(0.003, 0.009 + px * 0.2, cr)) * fine * step(0.55, qn(W * 0.07 + 3.0));",
    "    float near0 = d0 > 0.5 ? s : 99.0, near1 = d1 > 0.5 ? e : 99.0, body = step(6.0, near0) * step(6.0, near1), dash = bar(fract(s / 9.0) * 9.0, 0.0, 3.0, ws), p = 0.0; vec3 pc = paint;",
    "    if (nl > 1.0) { float k = floor(lx + 0.5), dl = abs(lx - k) * lw; bool mid = one < 0.5 && abs(k - nl * 0.5) < 0.1; if (k > 0.5 && k < nl - 0.5) { if (mid) { float m = nl > 2.0 || cls < 4.0 ? bar(dl, 0.07, 0.19, wx) : bar(dl, 0.0, 0.07, wx) * dash; p = m * body; pc = uLine; } else p = bar(dl, 0.0, 0.065, wx) * dash * body; } }",
    "    if (pL > 0.5) p = max(p, bar(x, -hw + 2.24, -hw + 2.34, wx) * body); if (pR > 0.5) p = max(p, bar(x, hw - 2.34, hw - 2.24, wx) * body); if (cls < 3.5 && pL < 0.5) p = max(p, bar(abs(x), hw - 0.42, hw - 0.32, wx) * body);",
    "    if (cls > 1.5) { float z = max(d0 > 0.5 && (c0 > 0.5 || cls > 3.5) ? bar(s, 0.7, 3.9, ws) : 0.0, d1 > 0.5 && (c1 > 0.5 || cls > 3.5) ? bar(e, 0.7, 3.9, ws) : 0.0); float lad = mix(bar(fract(x / 1.15), 0.22, 0.74, wx / 1.15), 0.52, smoothstep(0.4, 1.2, wx)); if (z * lad > p) { p = z * lad * step(abs(x), hw - 0.3); pc = paint; }",
    "      float in1 = one > 0.5 ? 1.0 : step(0.0, x * uHand), in0 = one > 0.5 ? 0.0 : step(0.0, -x * uHand); p = max(p, max(d1 > 0.5 ? bar(e, 4.8, 5.25, ws) * in1 : 0.0, d0 > 0.5 ? bar(s, 4.8, 5.25, ws) * in0 : 0.0) * step(abs(x), hw - 0.3)); }",
    "    p *= 0.72 + 0.28 * smoothstep(0.3, 0.55, n0); p *= 1.0 - smoothstep(1.0, 5.0, px); sCol = mix(sCol, pc, p * 0.9);",
    "    float gut = smoothstep(hw - 0.45, hw - 0.3, abs(x)); sCol = mix(sCol, slab * 0.62, gut * 0.7 * step(abs(x), hw)); if (cls > 1.5) { vec2 mh = vec2(lf - 0.5, fract(s / 23.0 + sd * 0.1) - 0.5) * vec2(lw, 23.0); sCol *= 1.0 - 0.5 * (1.0 - smoothstep(0.32, 0.36 + px, length(mh))) * step(0.5, qh(vec2(li, floor(s / 23.0 + sd * 0.1)))) * fine; }",
    "    float dirv = one > 0.5 ? 1.0 : (li >= nl * 0.5 ? 1.0 : -1.0) * uHand, glow = pools(x, s, hw);",
    // traffic, beyond the reach of the real vehicles
    "    float mv = smoothstep(uReal.x, uReal.y, dist), dens = cls < 2.5 ? 0.62 : cls < 3.5 ? 0.52 : cls < 4.5 ? 0.38 : 0.2; dens *= 1.0 - 0.35 * uNight; if (mv > 0.0 && lane) { float cl = 13.0, q = (s - dirv * (8.0 + 4.0 * qh(vec2(li, sd))) * uTime) / cl, id = floor(q), h = qh(vec2(id, li * 7.0 + sd)), f = (fract(q) - 0.5) * cl, lg = h < dens * 0.12 ? 5.2 : 2.25, inc = step(h, dens); float edge = smoothstep(2.0, 5.0, min(d0 > 0.5 ? s : 9.0, d1 > 0.5 ? e : 9.0)); inc *= mv * edge;",
    "      float cx = (lf - 0.5) * lw, body2 = bar(f, -lg, lg, ws) * bar(cx, -0.92, 0.92, wx), far = smoothstep(1.2, 4.0, px); vec3 cc = lg > 3.0 ? vec3(0.75, 0.74, 0.7) : carC(h * 71.0); cc = mix(cc, vec3(0.05, 0.06, 0.07), bar(f, -lg * 0.62, lg * 0.45, ws) * bar(cx, -0.7, 0.7, wx) * step(lg, 3.0) * 0.5 * (1.0 - far)); if (h < dens * 0.3 && lg < 3.0) cc = uLine.r > uLine.b + 0.3 ? vec3(0.8, 0.52, 0.05) : cc;",
    "      sCol = mix(sCol, cc, body2 * inc); sCol *= 1.0 - 0.35 * inc * (1.0 - body2) * bar(cx, -1.3, 1.3, 0.5) * bar(f, -lg - 0.5, lg + 0.5, 0.5);",
    "      if (uNight > 0.01) { float fw = f * dirv, hd = exp(-pow(max(0.0, fw - lg) / 5.5, 2.0)) * step(lg, fw + 0.3) * bar(abs(cx), 0.0, 1.25, 0.6), tl = bar(fw, -lg - 0.5, -lg + 0.6, ws + 0.4) * bar(abs(cx), 0.3, 1.0, wx + 0.3), hb = bar(fw, lg - 0.6, lg + 0.7, ws + 0.4) * bar(abs(cx), 0.3, 1.0, wx + 0.3); vec3 toC = normalize(cameraPosition - vWP); vec2 ds = vec2(dFdx(s), dFdy(s)); vec2 gx = vec2(dFdx(vWP.x), dFdy(vWP.x)), gz = vec2(dFdx(vWP.z), dFdy(vWP.z)); float dt2 = gx.x * gz.y - gx.y * gz.x; vec2 dw = abs(dt2) > 1e-9 ? vec2(ds.x * gz.y - ds.y * gz.x, ds.y * gx.x - ds.x * gx.y) / dt2 : vec2(0.0); float to = smoothstep(-0.25, 0.25, dot(dw, toC.xz) * dirv);",
    "        vec3 lit = vec3(1.0, 0.92, 0.75) * (hb * 5.0 * (0.25 + to) + hd * 0.5) + vec3(1.0, 0.07, 0.03) * tl * 3.0 * (1.25 - to); vec3 mean = mix(vec3(1.0, 0.09, 0.04), vec3(1.0, 0.85, 0.6), to) * dens * 0.55; sEmis += mix(lit * inc, mean * mv, smoothstep(2.0, 7.0, px)) * uNight; } }",
    "    float pkd = smoothstep(330.0, 400.0, dist); if (pkd > 0.0 && ((x < -hw + 2.3 && pL > 0.5) || (x > hw - 2.3 && pR > 0.5))) { float id = floor(s / 6.2), h = qh(vec2(id + (x > 0.0 ? 40.0 : 0.0), sd)), f = (fract(s / 6.2) - 0.5) * 6.2, ok = step(h, 0.74) * step(7.0, id * 6.2) * step(5.0 + 6.2, e + s - id * 6.2); sCol = mix(sCol, carC(h * 37.0), ok * pkd * bar(f, -2.2, 2.2, ws) * bar(hw - abs(x), 0.25, 2.0, wx)); }",
    "    sEmis += uLampC * (glow * 0.3 + 0.05) * uNight * (0.45 + sCol * 2.0) * (cls < 3.5 ? 1.25 : 0.85); }",
    "  else if (pave) { float a = kd > 19.5 ? abs(x) - hw : x; sCol = slab; if (kd < 2.5) { vec2 g = vec2(a, s) / 1.5, jn = (0.5 - abs(fract(g) - 0.5)) * 1.5; float j = 1.0 - smoothstep(0.008, 0.02 + px * 0.8, min(jn.x, jn.y)); sCol *= 1.0 - 0.28 * j * (1.0 - smoothstep(0.1, 0.5, px)); sCol *= 0.93 + 0.12 * qh(floor(g) + sd) * (1.0 - smoothstep(0.6, 2.0, px)); sCol = mix(sCol, slab * 1.18, bar(a, 0.0, 0.28, wx)); float gum = step(0.985, qh(floor(W * 9.0))) * fine; sCol *= 1.0 - 0.3 * gum;",
    "      vec2 pit = vec2(a - 1.05, (fract((s - 1.0) / 10.5) - 0.5) * 10.5); } if (kd > 2.5 && kd < 3.5) sCol = slab * 0.8;",
    "    sEmis = uLampC * (pools(kd > 19.5 ? x : (a + 9.0), s, kd > 19.5 ? hw : 9.0) * 0.26 + 0.1) * uNight * (0.35 + sCol * 0.9); if (kd < 2.5) sEmis += vec3(1.0, 0.78, 0.5) * smoothstep(0.35 * hw, hw, a) * 0.16 * uNight * (0.5 + 0.8 * qn(vec2(s * 0.18, sd))); }",
    "  else if (kd < 4.5 || (kd > 9.5 && kd < 10.5)) { vec3 gr = mix(vec3(0.13, 0.2, 0.07), vec3(0.23, 0.29, 0.1), n1) * (0.75 + 0.5 * n0); vec2 q = W * 0.021 + vec2(qn(W * 0.013), qn(W * 0.013 + 9.0)) * 1.5; vec2 f = abs(fract(q) - 0.5) / 0.021; float wd = 1.6 + px * 0.5, path = 1.0 - smoothstep(wd, wd + 0.25 + px, min(f.x, f.y)), rim = 1.0 - smoothstep(1.4, 1.7 + px, min(vS.z - abs(vS.x), vS.w - abs(vS.y))); path = mix(path, 0.12, smoothstep(0.8, 3.0, px)); path = max(path, rim * (1.0 - smoothstep(2.0, 6.0, px))); float fw = smoothstep(0.35, 1.1, px), wood = smoothstep(0.46, 0.56, qn(W * 0.0085 + 3.0) * 0.7 + qn(W * 0.031) * 0.3); vec2 tq = W / 13.0; vec2 tc = fract(tq) - 0.5; float th = qh(floor(tq)), tree = step(th, mix(0.22, 0.9, wood)) * (1.0 - smoothstep(0.3, 0.42 + px * 0.04, length(tc + (vec2(fract(th * 37.0), fract(th * 91.0)) - 0.5) * 0.3))); tree = mix(tree, mix(0.1, 0.55, wood), smoothstep(5.0, 14.0, px)); if (kd < 4.5) gr = mix(gr * mix(1.12, 0.86, wood), vec3(0.07, 0.115, 0.04) * (0.7 + 0.7 * th), tree * fw); sCol = mix(gr, vec3(0.5, 0.45, 0.36) * dirt, path * (1.0 - tree * fw)); if (kd > 9.5) { vec2 g = fract(vec2(vS.x / 1.6, vS.y / 3.2)) - 0.5; sCol = mix(sCol, vec3(0.6, 0.6, 0.57), step(abs(g.x), 0.22) * step(abs(g.y), 0.05) * (1.0 - path) * fine); } sEmis = uLampC * path * uNight * 0.1 * (0.5 + n1); }",
    "  else if (kd < 5.5) sCol = mix(vec3(0.11, 0.15, 0.05), vec3(0.17, 0.2, 0.08), n1) * (0.7 + 0.5 * n0); else if (kd < 6.5) { sCol = vec3(0.04, 0.12, 0.14) * (0.8 + 0.3 * qn(W * 0.5 + uTime * 0.25)); sRough = 0.08; sEmis = vec3(0.02, 0.04, 0.06) * uNight; }",
    "  else if (kd < 7.5) { vec2 g = abs(fract(vS.xy / 6.0) - 0.5) * 6.0, t = fract(vS.xy / 0.75) - 0.5; float b = step(2.55, max(g.x, g.y)), j = smoothstep(0.46, 0.49, max(abs(t.x), abs(t.y))) * fine; sCol = mix(slab * 1.08, slab * 0.68, b) * (1.0 - 0.2 * j); vec2 m = min(vS.zw, vec2(14.0)) * 0.5; float r = length(vS.xy); if (min(vS.z, vS.w) > 12.0) sCol = mix(sCol, slab * (fract(r / 2.4) < 0.5 ? 1.2 : 0.6), step(r, m.x)); sEmis = uLampC * 0.1 * uNight * (0.5 + sCol); }",
    "  else if (kd < 8.5) { float big = max(vS.z, vS.w), sm = min(vS.z, vS.w); vec2 p = vS.z >= vS.w ? vS.xy : vS.yx, h = vec2(big, sm) - 1.6; vec3 c; float l = 0.0, w = max(0.07, px * 0.6); vec2 q = abs(p);",
    "    if (sm < 14.0) { c = sd < 90.0 ? vec3(0.07, 0.2, 0.36) : sd < 170.0 ? vec3(0.1, 0.3, 0.18) : vec3(0.42, 0.16, 0.1); l = max(l, bar(abs(q.x - h.x), 0.0, w, w)); l = max(l, bar(abs(q.y - h.y), 0.0, w, w)); l = max(l, bar(q.x, 0.0, w, w)); l = max(l, bar(abs(length(vec2(q.x - h.x + 1.0, p.y)) - min(6.5, sm * 0.75)), 0.0, w, w) * step(q.x, h.x)); l = max(l, bar(abs(length(p) - 1.8), 0.0, w, w)); }",
    "    else if (sd < 80.0) { c = mix(vec3(0.2, 0.33, 0.1), vec3(0.25, 0.39, 0.13), step(0.5, fract((p.x + p.y) / 12.0))); vec2 b = p + h - 6.0; float a = max(b.x, b.y); float ds = length(b); if (ds < 40.0 && min(b.x, b.y) > -4.0) { vec2 dm = abs(b - 13.0); c = max(dm.x, dm.y) < 9.5 ? c : ds < 34.0 ? vec3(0.45, 0.3, 0.19) : c; } l = max(bar(abs(b.x), 0.0, w, w) * step(0.0, b.y), bar(abs(b.y), 0.0, w, w) * step(0.0, b.x)); }",
    "    else { c = mix(vec3(0.16, 0.31, 0.09), vec3(0.22, 0.39, 0.12), step(0.5, fract(p.x / 11.0))); l = max(l, bar(abs(q.x - h.x), 0.0, w, w) * step(q.y, h.y)); l = max(l, bar(abs(q.y - h.y), 0.0, w, w) * step(q.x, h.x)); l = max(l, bar(q.x, 0.0, w, w)); l = max(l, bar(abs(length(p) - 9.0), 0.0, w, w)); vec2 g = vec2(h.x - q.x, q.y); l = max(l, max(bar(abs(g.x - 16.0), 0.0, w, w) * step(g.y, 20.0), bar(abs(g.y - 20.0), 0.0, w, w) * step(g.x, 16.0))); l = max(l, max(bar(abs(g.x - 5.5), 0.0, w, w) * step(g.y, 9.0), bar(abs(g.y - 9.0), 0.0, w, w) * step(g.x, 5.5))); }",
    "    if (q.x > h.x + 0.1 || q.y > h.y + 0.1) l = 0.0; sCol = mix(c * dirt, vec3(0.85), l * 0.85); sEmis = sCol * uNight * step(120.0, sd) * 0.55; }",
    "  else if (kd < 9.5) sCol = vec3(0.7, 0.6, 0.43) * (0.85 + 0.25 * n0); else if (kd < 11.5) { vec2 g = vec2(x, s) / vec2(0.9, 0.45); g.x += floor(g.y) * 0.5; vec2 f = abs(fract(g) - 0.5); sCol = slab * 1.05 * (0.9 + 0.18 * qh(floor(g) + sd) * fine) * (1.0 - 0.2 * max(step(0.47, f.x), step(0.44, f.y)) * fine); sCol = mix(sCol, slab * 0.6, bar(abs(abs(x) - hw * 0.55), 0.0, 0.2, wx)); sEmis = uLampC * (pools(x, s, hw) * 0.3 + 0.12) * uNight * (0.4 + sCol); }",
    "  else { sCol = asph * 1.25; sEmis = uLampC * 0.05 * uNight * (0.4 + sCol); }",
    "  if (uWet > 0.0 && kd != 6.0) { float pud = smoothstep(0.55, 0.68, qn(W * 0.16)) * (kd < 4.5 || kd > 10.5 ? 1.0 : 0.3); sCol *= 1.0 - 0.38 * uWet; sRough = mix(sRough, mix(0.32, 0.05, pud), uWet); sEmis *= 1.0 + 1.1 * uWet * pud; } }"
  ].join("\n");
  S.material = function (id) {
    if (S.mats[id]) return S.mats[id]; const Y = CITY[id] || CITY.nyc, F = RJ.facade.U, v3 = (a) => ({ value: new THREE.Vector3(a[0], a[1], a[2]) });
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, name: "streets" }); m.extensions = { derivatives: true };
    m.userData.u = { uNight: F.uNight, uTime: F.uTime, uWet: RJ.cityKit ? RJ.cityKit.WET : { value: 0 }, uHand: { value: Y.hand }, uLine: v3(Y.line), uLampC: v3(Y.lamp), uTone: v3(Y.tone), uReal: S.real }; m.customProgramCacheKey = () => "rjStreets1";
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, m.userData.u);
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aS; attribute vec4 aK; varying vec4 vS; flat varying vec4 vK; varying vec3 vWP;").replace("#include <project_vertex>", "#include <project_vertex>\nvS = aS; vK = aK; vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + GLSL).replace("#include <color_fragment>", "#include <color_fragment>\nrjRoad(); diffuseColor.rgb = sCol;").replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = sRough;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += sEmis;");
      if (RJ.world.addCloudShadows) RJ.world.addCloudShadows(sh, "vWP"); };
    return (S.mats[id] = m);
  };
  /** Between these distances (m) the painted traffic takes over from the real vehicles. */
  S.real = { value: new THREE.Vector2(0.01, 0.02) };
})(window.RJ);

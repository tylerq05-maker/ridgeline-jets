/* Jet City — Starwick, the island where a star fell: an amusement park five and a half kilometres across. All of it is made in code.
 *
 * Story: one night a star fell into the bay and broke into six pieces. Each piece lit a shore of its own, and the lampwright Orla
 * Fennimore built the Great Wick, a tower to hold the seventh, the heart, so the star could always find its way home. The six lands
 * are the six pieces; the Quay is where the fishing boats that saw it land.
 *
 * Place: open water about 46 km west of home, beside a rocky cape. Local frame: the Great Wick is the origin, +z points at the cape
 * and the access bridge (roughly toward home), y = 0 is the park's ground, metres everywhere. Land i lies along the angle TH[i];
 * inside a land u runs to the right and v outward from the middle.
 * Files: park-tracks.js   coaster engineering (pure maths)        park.js         site, geometry kit, materials, light, collision, loading
 *        park-coasters.js tracks, supports, trains                park-rides.js   every other ride
 *        park-land.js     ground plan, buildings, planting        park-life.js    visitors, staff, parade, stage shows
 *        park-show.js     lights, finale, sound, button, stunts
 * Drawing: everything solid shares one material (procedural detail, no light loop) and is merged by 700 m cells; fine detail is a
 * second layer shown close by; beyond 9 km a light far model. Night light comes from a baked light map and shader-animated points. */
(function (RJ) {
  "use strict";
  if (!window.THREE) return;
  const PK = (RJ.park = { site: null, lm: null, parts: [] });
  const TAU = Math.PI * 2, V3 = RJ.V3;
  PK.DEF = { id: "starwick", name: "Starwick", sub: "The island where a star fell: the greatest amusement park in the world", icon: "tower", r: 6500, xp: 500 };
  if (RJ.atlas && RJ.atlas.DEFS && !RJ.atlas.DEFS.some((d) => d.id === PK.DEF.id)) RJ.atlas.DEFS.push(PK.DEF);
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };
  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /* ======================= site and layout ======================= */
  const X0 = -47800, Z0 = -8000, ROT = 1.222, E = 9, R0 = 2760, LAG = 600, WI = 175, cR = Math.cos(ROT), sR = Math.sin(ROT);
  const LANDS = [
    { id: "quay", name: "LANTERN QUAY", c: 0xffc75a, pave: [214, 196, 160] }, { id: "comet", name: "COMET ROW", c: 0xff3fa4, pave: [150, 146, 172] },
    { id: "ember", name: "EMBERDEEP", c: 0xff6a24, pave: [168, 128, 106] }, { id: "rook", name: "SKYROOK HEIGHTS", c: 0x9fd4ff, pave: [206, 212, 218] },
    { id: "night", name: "NIGHTGROVE", c: 0x8a5cff, pave: [126, 132, 128] }, { id: "tide", name: "TIDEHOLLOW", c: 0x2fe0d0, pave: [196, 204, 190] }, { id: "cog", name: "COGWILLOW", c: 0xffa040, pave: [200, 172, 128] }];
  const TH = LANDS.map((_, i) => i / 7 * TAU);
  PK.K = { X0, Z0, ROT, E, R0, LAG, WI, LANDS, TH };
  PK.toWorld = (x, y, z, out) => { const X = X0 + x * cR + z * sR, Z = Z0 - x * sR + z * cR; return out.set(X, y + E, Z); };
  PK.toLocal = (X, Z, o) => { const dx = X - X0, dz = Z - Z0; o = o || [0, 0]; o[0] = dx * cR - dz * sR; o[1] = dx * sR + dz * cR; return o; };
  /** Field coordinates of land i → park. */
  PK.map = (i) => { const c = Math.cos(TH[i]), s = Math.sin(TH[i]); return (u, y, v) => [u * c + v * s, y, -u * s + v * c]; };
  PK.plan = function (gen, home, sites) {
    PK.site = null;
    if (sites.some((s) => Math.hypot(s.x - X0, s.z - Z0) < (s.r || s.len || 0) + (s.fall || 0) + R0 + 6000) || gen.height(X0, Z0) > 60) { console.warn("Starwick: the site is taken"); return; }
    sites.push({ type: "flat", kind: "starwick", id: "starwick", x: X0, z: Z0, r: R0 + 70, fall: 330, elev: -16 });
    PK.site = { x: X0, z: Z0, elev: E, rot: ROT, r: R0 }; if (RJ.gcastles) RJ.gcastles.sites.starwick = PK.site; // villages and towns keep their distance
  };

  /* ======================= geometry kit ======================= */
  /** Surface kinds of the shared material (attribute aK.x). */
  const S = (PK.S = { PAINT: 0, WOOD: 1, BRICK: 2, TILE: 3, WINDOWS: 4, METAL: 5, BULBS: 6, CLOTH: 7, LEAF: 8, ROCK: 9, SIGN: 10, GLASS: 11, NEON: 12, PAVE: 13, SKIN: 14, FLOW: 15, BLOOM: 16, SCREEN: 17, STONE: 18 });
  class Buf {
    constructor() { this.n = 0; this.m = 0; this.P = new Float32Array(3072); this.N = new Int8Array(4096); this.U = new Float32Array(2048); this.C = new Uint8Array(4096); this.K = new Uint8Array(4096); this.I = new Uint32Array(6144); }
    room(v, i) {
      const g = (a, n) => { if (n <= a.length) return a; let L = a.length; while (L < n) L *= 2; const b = new a.constructor(L); b.set(a); return b; };
      const q = this.n + v; if (q * 3 > this.P.length) { this.P = g(this.P, q * 3); this.N = g(this.N, q * 4); this.U = g(this.U, q * 2); this.C = g(this.C, q * 4); this.K = g(this.K, q * 4); } this.I = g(this.I, this.m + i);
    }
    geo() {
      const g = new THREE.BufferGeometry(), n = this.n, B = (a, k, norm) => new THREE.BufferAttribute(a, k, norm);
      g.setAttribute("position", B(this.P.slice(0, n * 3), 3)); g.setAttribute("normal", B(this.N.slice(0, n * 4), 4, true)); g.setAttribute("uv", B(this.U.slice(0, n * 2), 2)); g.setAttribute("aC", B(this.C.slice(0, n * 4), 4, true)); g.setAttribute("aK", B(this.K.slice(0, n * 4), 4));
      g.setIndex(B(n < 65536 ? Uint16Array.from(this.I.subarray(0, this.m)) : this.I.slice(0, this.m), 1)); g.computeBoundingSphere(); return g;
    }
  }
  PK.Buf = Buf;
  let B = new Buf(), M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0], glow = 0, phase = 0, aux = 0, ao = 255; // M: 3×4 row-major
  const CELLS = (PK.cells = new Map()), CS = 700;
  const mul = (a, b) => [a[0] * b[0] + a[1] * b[4] + a[2] * b[8], a[0] * b[1] + a[1] * b[5] + a[2] * b[9], a[0] * b[2] + a[1] * b[6] + a[2] * b[10], a[0] * b[3] + a[1] * b[7] + a[2] * b[11] + a[3], a[4] * b[0] + a[5] * b[4] + a[6] * b[8], a[4] * b[1] + a[5] * b[5] + a[6] * b[9], a[4] * b[2] + a[5] * b[6] + a[6] * b[10], a[4] * b[3] + a[5] * b[7] + a[6] * b[11] + a[7], a[8] * b[0] + a[9] * b[4] + a[10] * b[8], a[8] * b[1] + a[9] * b[5] + a[10] * b[9], a[8] * b[2] + a[9] * b[6] + a[10] * b[10], a[8] * b[3] + a[9] * b[7] + a[10] * b[11] + a[11]];
  const G = (PK.g = {});
  /** Run fn with the frame moved to (x,y,z), turned by yaw (then pitch about x, roll about z) and scaled by k. */
  G.at = (x, y, z, yaw, fn, k, pitch, roll) => { const c = Math.cos(yaw || 0), s = Math.sin(yaw || 0), o = M; k = k || 1; let m = [c, 0, s, x, 0, 1, 0, y, -s, 0, c, z]; if (pitch) { const a = Math.cos(pitch), b = Math.sin(pitch); m = mul(m, [1, 0, 0, 0, 0, a, -b, 0, 0, b, a, 0]); } if (roll) { const a = Math.cos(roll), b = Math.sin(roll); m = mul(m, [a, -b, 0, 0, b, a, 0, 0, 0, 0, 1, 0]); } if (k !== 1) m = mul(m, [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0]); M = mul(o, m); try { fn(); } finally { M = o; } };
  G.into = (b, fn) => { const o = B, m = M; B = b; M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]; try { fn(); } finally { B = o; M = m; } return b; };
  G.into2 = (b, fn) => { const o = B; B = b; try { fn(); } finally { B = o; } return b; }; // same frame, other buffer
  /** Send what fn draws to the cell of the current spot (or of a point) in layer 0 (always) or 1 (close by only). */
  G.cell = (layer, fn, x, z) => { const o = B; let X = M[3], Z = M[11]; if (x != null) { const p = G.pt(x, 0, z); X = p[0]; Z = p[2]; } const i = Math.floor(X / CS + 0.5), j = Math.floor(Z / CS + 0.5), k = i + "," + j; let c = CELLS.get(k); if (!c) CELLS.set(k, (c = { i, j, x: i * CS, z: j * CS, b: [new Buf(), new Buf()] })); B = c.b[layer]; try { fn(); } finally { B = o; } };
  G.pt = (x, y, z) => [M[0] * x + M[1] * y + M[2] * z + M[3], M[4] * x + M[5] * y + M[6] * z + M[7], M[8] * x + M[9] * y + M[10] * z + M[11]];
  /** Glow (0–255), phase and spare value for what follows; returns the old state for G.fx(...old). */
  G.fx = (g, p, a, o) => { const s = [glow, phase, aux, ao]; glow = g || 0; phase = p || 0; aux = a || 0; ao = o == null ? 255 : o; return s; };
  G.with = (g, p, a, fn, o) => { const s = G.fx(g, p, a, o); try { fn(); } finally { G.fx(...s); } };
  function vert(x, y, z, nx, ny, nz, u, v, c, k) {
    const b = B, i = b.n++, i3 = i * 3, i4 = i * 4; b.P[i3] = M[0] * x + M[1] * y + M[2] * z + M[3]; b.P[i3 + 1] = M[4] * x + M[5] * y + M[6] * z + M[7]; b.P[i3 + 2] = M[8] * x + M[9] * y + M[10] * z + M[11];
    const a = M[0] * nx + M[1] * ny + M[2] * nz, d = M[4] * nx + M[5] * ny + M[6] * nz, e = M[8] * nx + M[9] * ny + M[10] * nz, l = 127 / (Math.hypot(a, d, e) || 1); b.N[i4] = a * l; b.N[i4 + 1] = d * l; b.N[i4 + 2] = e * l;
    b.U[i * 2] = u; b.U[i * 2 + 1] = v; b.C[i4] = c >> 16; b.C[i4 + 1] = (c >> 8) & 255; b.C[i4 + 2] = c & 255; b.C[i4 + 3] = ao; b.K[i4] = k; b.K[i4 + 1] = glow; b.K[i4 + 2] = phase; b.K[i4 + 3] = aux; return i;
  }
  const tri = (a, b, c) => { const I = B.I; I[B.m++] = a; I[B.m++] = b; I[B.m++] = c; };
  G.vert = vert; G.tri = tri; G.room = (v, i) => B.room(v, i);
  /** Quad a b c d, anticlockwise seen from outside. uv in metres unless given as [u0,v0,u1,v1]. two: both sides. */
  G.quad = (c, k, a, b, d, e, uv, two) => {
    B.room(8, 12); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (!nx && !ny && !nz) { const wx = d[0] - a[0], wy = d[1] - a[1], wz = d[2] - a[2]; nx = uy * wz - uz * wy; ny = uz * wx - ux * wz; nz = ux * wy - uy * wx; } const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const q = uv || [0, 0, Math.hypot(ux, uy, uz), Math.hypot(vx, vy, vz)]; for (const s of two ? [1, -1] : [1]) { const i = vert(a[0], a[1], a[2], nx * s, ny * s, nz * s, q[0], q[1], c, k); vert(b[0], b[1], b[2], nx * s, ny * s, nz * s, q[2], q[1], c, k); vert(d[0], d[1], d[2], nx * s, ny * s, nz * s, q[2], q[3], c, k); vert(e[0], e[1], e[2], nx * s, ny * s, nz * s, q[0], q[3], c, k); if (s > 0) { tri(i, i + 1, i + 2); tri(i, i + 2, i + 3); } else { tri(i, i + 2, i + 1); tri(i, i + 3, i + 2); } }
  };
  G.tria = (c, k, a, b, d, two) => G.quad(c, k, a, b, d, d, null, two);
  /** Box standing on y, centred in x and z. o: { nb: no bottom, nt: no top, top: [colour, kind] } */
  G.box = (c, k, x, y, z, w, h, d, o) => {
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, f = z + d / 2, t = y + h, Q = G.quad;
    Q(c, k, [a, y, f], [b, y, f], [b, t, f], [a, t, f]); Q(c, k, [b, y, e], [a, y, e], [a, t, e], [b, t, e]); Q(c, k, [b, y, f], [b, y, e], [b, t, e], [b, t, f]); Q(c, k, [a, y, e], [a, y, f], [a, t, f], [a, t, e]);
    if (!o || !o.nt) { const q = (o && o.top) || [c, k === S.WINDOWS ? S.STONE : k]; Q(q[0], q[1], [a, t, f], [b, t, f], [b, t, e], [a, t, e]); } if (o && o.bt) Q(c, k, [a, y, e], [b, y, e], [b, y, f], [a, y, f]);
  };
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }; G.sub = sub; G.crs = crs; G.nrm = nrm;
  /** Square beam from a to b, w wide (across) and h deep (along up). Ends open. */
  G.beam = (c, k, a, b, w, h, up) => {
    const t = nrm(sub(b, a)), u0 = up || (Math.abs(t[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]), s = nrm(crs(u0, t)), n = crs(t, s); w /= 2; h = (h || w * 2) / 2; const p = (q, i, j) => [q[0] + s[0] * w * i + n[0] * h * j, q[1] + s[1] * w * i + n[1] * h * j, q[2] + s[2] * w * i + n[2] * h * j];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); for (const [i, j, e, f] of [[1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1]]) G.quad(c, k, p(a, i, j), p(a, e, f), p(b, e, f), p(b, i, j), [0, 0, Math.hypot((i - e) * w, (j - f) * h), L]);
  };
  /** Round tube through points. o: { closed, r1 end radius, caps } */
  G.tube = (c, k, P, r, seg, o) => {
    o = o || {}; const n = P.length; B.room((n + (o.caps ? 2 : 0)) * (seg + 1), n * seg * 6 + seg * 6); let up = [0, 1, 0], base = -1, L = 0;
    for (let i = 0; i < n; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)], t = nrm(o.closed && (i === 0 || i === n - 1) ? sub(P[1], P[n - 2]) : sub(b, a)); if (!i && Math.abs(t[1]) > 0.9) up = [1, 0, 0]; const s = nrm(crs(up, t)); up = crs(t, s); const R = o.r1 != null ? lerp(r, o.r1, i / (n - 1)) : r; if (i) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); const i0 = B.n;
      for (let j = 0; j <= seg; j++) { const w = j / seg * TAU, x = Math.cos(w), y = Math.sin(w), nx = s[0] * x + up[0] * y, ny = s[1] * x + up[1] * y, nz = s[2] * x + up[2] * y; vert(P[i][0] + nx * R, P[i][1] + ny * R, P[i][2] + nz * R, nx, ny, nz, L, w * R, c, k); }
      if (i) for (let j = 0; j < seg; j++) { const a0 = base + j, b0 = i0 + j; tri(a0, a0 + 1, b0 + 1); tri(a0, b0 + 1, b0); } base = i0; }
  };
  /** Turned shape: profile [[radius, y], …] going up, round (x, z). o: { a0, a1, flat } */
  G.lathe = (c, k, x, y, z, pf, seg, o) => {
    o = o || {}; const a0 = o.a0 || 0, a1 = o.a1 == null ? TAU : o.a1, n = pf.length; let L = 0;
    for (let i = 0; i < n - 1; i++) { const [r0, y0] = pf[i], [r1, y1] = pf[i + 1], dl = Math.hypot(r1 - r0, y1 - y0); if (dl < 1e-6) continue; let n0 = [(y1 - y0) / dl, (r0 - r1) / dl], n1 = n0; if (!o.flat) { const q = (j) => { const [a, b] = pf[j], [e, f] = pf[j + 1], l = Math.hypot(e - a, f - b) || 1; return [(f - b) / l, (a - e) / l]; }; const mx = (a, b) => { if (a[0] * b[0] + a[1] * b[1] < 0.55) return null; const l = Math.hypot(a[0] + b[0], a[1] + b[1]); return [(a[0] + b[0]) / l, (a[1] + b[1]) / l]; }; if (i > 0) n0 = mx(q(i - 1), n0) || n0; if (i < n - 2) n1 = mx(q(i + 1), n1) || n1; }
      B.room((seg + 1) * 2, seg * 6); const b0 = B.n; for (let j = 0; j <= seg; j++) { const w = lerp(a0, a1, j / seg), s = Math.sin(w), e = Math.cos(w), rm = Math.max(r0, r1); vert(x + s * r0, y + y0, z + e * r0, s * n0[0], n0[1], e * n0[0], w * rm, L, c, k); vert(x + s * r1, y + y1, z + e * r1, s * n1[0], n1[1], e * n1[0], w * rm, L + dl, c, k); } for (let j = 0; j < seg; j++) { const a = b0 + j * 2; if (r0 > 1e-4) tri(a, a + 2, a + 3); if (r1 > 1e-4) tri(a, a + 3, a + 1); } L += dl; }
  };
  G.cyl = (c, k, x, y, z, r, h, seg, o) => { o = o || {}; const r1 = o.r1 == null ? r : o.r1; G.lathe(c, k, x, y, z, o.nt ? [[r, 0], [r1, h]] : [[r, 0], [r1, h], [0, h]], seg, o); };
  G.ball = (c, k, x, y, z, r, seg, o) => { o = o || {}; const n = Math.max(3, Math.round(seg / 2)), p = [], a = o.half ? 0 : -Math.PI / 2, sy = o.sy || 1; for (let i = 0; i <= n; i++) { const w = lerp(a, Math.PI / 2, i / n); p.push([Math.max(0, Math.cos(w) * r), Math.sin(w) * r * sy]); } G.lathe(c, k, x, y, z, p, seg); };
  /** Flat ring or disc facing up. */
  G.disc = (c, k, x, y, z, r0, r1, seg, o) => { o = o || {}; const a0 = o.a0 || 0, a1 = o.a1 == null ? TAU : o.a1; B.room((seg + 1) * 2, seg * 6); const b = B.n; for (let j = 0; j <= seg; j++) { const w = lerp(a0, a1, j / seg), s = Math.sin(w), e = Math.cos(w); vert(x + s * r0, y, z + e * r0, 0, 1, 0, x + s * r0, z + e * r0, c, k); vert(x + s * r1, y, z + e * r1, 0, 1, 0, x + s * r1, z + e * r1, c, k); } for (let j = 0; j < seg; j++) { const a = b + j * 2; tri(a, a + 1, a + 3); if (r0 > 0) tri(a, a + 3, a + 2); } };
  /** Gable roof: w across the ridge, d along it, overhang o. */
  G.gable = (c, k, x, y, z, w, h, d, o, wall) => { o = o == null ? 0.8 : o; const a = w / 2 + o, e = d / 2 + o, dy = -o * h / (w / 2); G.quad(c, k, [x - a, y + dy, z - e], [x - a, y + dy, z + e], [x, y + h, z + e], [x, y + h, z - e]); G.quad(c, k, [x + a, y + dy, z + e], [x + a, y + dy, z - e], [x, y + h, z - e], [x, y + h, z + e]); if (wall) for (const s of [1, -1]) { const zz = z + s * d / 2; s > 0 ? G.tria(wall[0], wall[1], [x - w / 2, y, zz], [x + w / 2, y, zz], [x, y + h, zz]) : G.tria(wall[0], wall[1], [x + w / 2, y, zz], [x - w / 2, y, zz], [x, y + h, zz]); } };
  G.hip = (c, k, x, y, z, w, h, d, o, flat) => { o = o == null ? 0.8 : o; const a = w / 2 + o, e = d / 2 + o, q = flat || 0, r = Math.max(0, (d - w) / 2) + q, s = Math.max(0, (w - d) / 2) + q, p = [[-a, 0, e], [a, 0, e], [a, 0, -e], [-a, 0, -e]].map((v) => [v[0] + x, y, v[2] + z]), t = [[-s, r], [s, r], [s, -r], [-s, -r]].map((v) => [v[0] + x, y + h, v[1] + z]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; G.quad(c, k, p[i], p[j], t[j], t[i]); } if (q) G.quad(c, k, t[0], t[1], t[2], t[3]); };
  /** Railing along points: posts and two bars. */
  G.rail = (c, P, h, step) => { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.round(L / (step || 3))); for (const y of [h, h * 0.5]) G.beam(c, S.METAL, [a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.09); for (let j = 0; j < n; j++) { const t = j / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t); G.beam(c, S.METAL, [x, y, z], [x, y + h, z], 0.09); } } };
  /** Strip of bulbs from a to b (n = facing). chase speed code p, colour c. */
  G.bulbs = (c, a, b, w, n, g, p, ax) => { const t = nrm(sub(b, a)), s = nrm(crs(n || [0, 1, 0], t)), h = w / 2, L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); G.with(g == null ? 200 : g, p || 0, ax || 0, () => G.quad(c, S.BULBS, [a[0] + s[0] * h, a[1] + s[1] * h, a[2] + s[2] * h], [a[0] - s[0] * h, a[1] - s[1] * h, a[2] - s[2] * h], [b[0] - s[0] * h, b[1] - s[1] * h, b[2] - s[2] * h], [b[0] + s[0] * h, b[1] + s[1] * h, b[2] + s[2] * h], [0, 0, w, L], true)); };

  /* ---- lights: points of light and the glow they throw on the ground ---- */
  const LP = (PK.lamps = []), SPL = (PK.splats = []);
  /** mode 0 steady, 1 blink, 2 chase (phase), 3 twinkle, 4 always on, 5 finale only; size in metres; splat: radius of the light pool (0 none). */
  G.lamp = (x, y, z, c, size, mode, ph, splat, str) => { const p = G.pt(x, y, z); LP.push(p[0], p[1], p[2], (c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, size || 1.5, mode || 0, ph || 0); if (splat) SPL.push(p[0], p[2], splat, (c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, str || 1); };
  G.pool = (x, z, r, c, str) => { const p = G.pt(x, 0, z); SPL.push(p[0], p[2], r, (c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, str || 1); };

  /* ---- solids: boxes, cylinders and capsules in a grid ---- */
  const HC = 50, HN = 124, HO = -HC * HN / 2, HG = new Map(), SOL = (PK.solids = []);
  const putS = (o, x0, z0, x1, z1) => { const id = SOL.length; SOL.push(o); for (let i = Math.floor((x0 - HO) / HC); i <= Math.floor((x1 - HO) / HC); i++) for (let j = Math.floor((z0 - HO) / HC); j <= Math.floor((z1 - HO) / HC); j++) { const k = j * 1024 + i; let l = HG.get(k); if (!l) HG.set(k, (l = [])); l.push(id); } };
  G.solidBox = (x, y, z, w, h, d) => { const p = G.pt(x, y, z), kx = Math.hypot(M[0], M[8]), c = M[0] / kx, s = -M[8] / kx, W = w * kx / 2, D = d * kx / 2, H = h * kx, r = Math.abs(W * c) + Math.abs(D * s), q = Math.abs(W * s) + Math.abs(D * c); putS([0, p[0], p[1], p[2], W, H, D, c, s], p[0] - r, p[2] - q, p[0] + r, p[2] + q); };
  G.solidCyl = (x, y, z, r, h) => { const p = G.pt(x, y, z), k = Math.hypot(M[0], M[8]); r *= k; putS([1, p[0], p[1], p[2], r, h * k], p[0] - r, p[2] - r, p[0] + r, p[2] + r); };
  G.solidCap = (a, b, r) => { const p = G.pt(...a), q = G.pt(...b); putS([2, p[0], p[1], p[2], q[0], q[1], q[2], r], Math.min(p[0], q[0]) - r, Math.min(p[2], q[2]) - r, Math.max(p[0], q[0]) + r, Math.max(p[2], q[2]) + r); };
  PK.dyn = []; // moving solids: fn(x, y, z, pad) in park coordinates
  /** Park-frame point inside something solid? pad widens everything (tests). */
  PK.solidLocal = (x, y, z, pad) => {
    pad = pad || 0; for (let n = 0; n < PK.dyn.length; n++) if (PK.dyn[n](x, y, z, pad)) return PK.dyn[n]; const l = HG.get(Math.floor((z - HO) / HC) * 1024 + Math.floor((x - HO) / HC)); if (!l) return null;
    for (let n = 0; n < l.length; n++) { const o = SOL[l[n]];
      if (o[0] === 0) { if (y < o[2] - pad || y > o[2] + o[5] + pad) continue; const dx = x - o[1], dz = z - o[3]; if (Math.abs(dx * o[7] - dz * o[8]) < o[4] + pad && Math.abs(dx * o[8] + dz * o[7]) < o[6] + pad) return o; }
      else if (o[0] === 1) { if (y > o[2] - pad && y < o[2] + o[5] + pad && (x - o[1]) * (x - o[1]) + (z - o[3]) * (z - o[3]) < (o[4] + pad) * (o[4] + pad)) return o; }
      else { const ax = o[4] - o[1], ay = o[5] - o[2], az = o[6] - o[3], px = x - o[1], py = y - o[2], pz = z - o[3], t = clamp((px * ax + py * ay + pz * az) / (ax * ax + ay * ay + az * az || 1), 0, 1), dx = px - ax * t, dy = py - ay * t, dz = pz - az * t, r = o[7] + pad; if (dx * dx + dy * dy + dz * dz < r * r) return o; } }
    return null;
  };

  /* ======================= signs: one shared picture ======================= */
  const AT = { n: 0, rows: [] }; let atC = null, atG = null, atX = 0, atY = 0, atH = 0; const AW = 2048, AH = 2048, FONT = "'Arial Black', Impact, 'Helvetica Neue', Arial, sans-serif";
  function atlas() { if (!atC) { atC = document.createElement("canvas"); atC.width = AW; atC.height = AH; atG = atC.getContext("2d"); atG.fillStyle = "#101018"; atG.fillRect(0, 0, AW, AH); } return atG; }
  /** Reserve w×h pixels and paint them with fn(ctx, w, h); returns [u0,v0,u1,v1] for G.quad. */
  G.paint = (w, h, fn) => { const g = atlas(); if (atX + w > AW) { atX = 0; atY += atH + 2; atH = 0; } if (atY + h > AH) { console.warn("Starwick: sign picture full"); return [0, 0, 0.01, 0.01]; } g.save(); g.beginPath(); g.rect(atX, atY, w, h); g.clip(); g.translate(atX, atY); fn(g, w, h); g.restore(); const r = [(atX + 1) / AW, 1 - (atY + h - 1) / AH, (atX + w - 1) / AW, 1 - (atY + 1) / AH]; atX += w + 2; atH = Math.max(atH, h); AT.n++; return r; };
  const css = (c) => "#" + (c | 0).toString(16).padStart(6, "0"); G.css = css;
  const memo = new Map();
  /** A lettered sign board: o: { bg, fg, sub, edge, w, h } */
  G.words = (t, o) => { o = o || {}; const key = t + JSON.stringify(o); if (memo.has(key)) return memo.get(key); const w = o.w || 512, h = o.h || 96; const r = G.paint(w, h, (g) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, css(o.bg == null ? 0x1a2340 : o.bg)); gr.addColorStop(1, css(o.bg2 == null ? (o.bg == null ? 0x0c1022 : o.bg) : o.bg2)); g.fillStyle = gr; g.fillRect(0, 0, w, h); if (o.edge != null) { g.strokeStyle = css(o.edge); g.lineWidth = h * 0.07; g.strokeRect(h * 0.05, h * 0.05, w - h * 0.1, h * 0.9); } g.textAlign = "center"; g.textBaseline = "middle"; const y = o.sub ? h * 0.4 : h * 0.53; let s = h * (o.sub ? 0.5 : 0.66); g.font = "900 " + s + "px " + FONT; const m = g.measureText(t).width, mx = w - h * 0.35; if (m > mx) { s *= mx / m; g.font = "900 " + s + "px " + FONT; } g.fillStyle = "rgba(0,0,0,.55)"; g.fillText(t, w / 2 + s * 0.05, y + s * 0.06); g.fillStyle = css(o.fg == null ? 0xffffff : o.fg); g.fillText(t, w / 2, y); if (o.sub) { g.font = "700 " + h * 0.2 + "px " + FONT; g.fillStyle = css(o.fg2 == null ? (o.fg == null ? 0xffffff : o.fg) : o.fg2); g.fillText(o.sub, w / 2, h * 0.8); } }); memo.set(key, r); return r; };
  /** Board with lettering, centre (x,y,z), facing yaw. Two-sided unless one. */
  G.sign = (x, y, z, yaw, w, h, uv, o) => { o = o || {}; G.at(x, y, z, yaw, () => { const d = o.d == null ? 0.5 : o.d; if (d) G.box(o.c || 0x20242e, S.METAL, 0, -h / 2 - 0.3, -d / 2, w + 0.6, h + 0.6, d); G.with(o.glow == null ? 190 : o.glow, o.phase || 0, o.aux || 0, () => { G.quad(0xffffff, S.SIGN, [-w / 2, -h / 2, 0.06], [w / 2, -h / 2, 0.06], [w / 2, h / 2, 0.06], [-w / 2, h / 2, 0.06], uv); if (!o.one) G.quad(0xffffff, S.SIGN, [w / 2, -h / 2, -d - 0.06], [-w / 2, -h / 2, -d - 0.06], [-w / 2, h / 2, -d - 0.06], [w / 2, h / 2, -d - 0.06], uv); }); }); };

  /* ======================= material ======================= */
  const U = (PK.U = {
    uTime: { value: 0 }, uNight: { value: 0 }, uSunD: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.4, 0.45, 0.5) }, uGnd: { value: new THREE.Color(0.2, 0.2, 0.15) }, uEnv: { value: new THREE.Color(0.5, 0.6, 0.75) },
    uShT: { value: null }, uShM: { value: new THREE.Matrix4() }, uShK: { value: 0 }, uShN: { value: 2048 }, uLm: { value: null }, uAt: { value: null }, uInv: { value: new THREE.Matrix4() }, uRot: { value: new THREE.Vector2(cR, sR) },
    uBeat: { value: 0 }, uShow: { value: 0 }, uShowC: { value: new THREE.Color(1, 1, 1) }, uFlash: { value: new THREE.Color(0, 0, 0) }, uCheer: { value: new THREE.Vector4(0, -1e5, 0, 0) }, uDim: { value: 1 }, uSide: { value: 5800 } });
  PK.GLSL = {
    common: [
      "uniform float uTime; uniform float uNight; uniform vec3 uSunD; uniform vec3 uSunC; uniform vec3 uSky; uniform vec3 uGnd; uniform vec3 uEnv; uniform sampler2D uShT; uniform mat4 uShM; uniform float uShK; uniform float uShN; uniform sampler2D uLm; uniform sampler2D uAt; uniform float uBeat; uniform float uShow; uniform vec3 uShowC; uniform vec3 uFlash; uniform float uDim; uniform float uSide;",
      "float pH(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }",
      "float pV(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pH(i), pH(i + vec2(1.0, 0.0)), f.x), mix(pH(i + vec2(0.0, 1.0)), pH(i + 1.0), f.x), f.y); }",
      "float pD(vec2 u){ return dot(texture2D(uShT, u).rg, vec2(1.0, 1.0 / 255.0)); }",
      "float pShade(vec3 p, float b){ if (uShK < 0.01) return 1.0; vec3 q = (uShM * vec4(p, 1.0)).xyz; if (q.x < 0.001 || q.y < 0.001 || q.x > 0.999 || q.y > 0.999) return 1.0; float z = q.z - b; vec2 t = q.xy * uShN - 0.5, f = fract(t), e = (floor(t) + 0.5) / uShN; float s = 1.0 / uShN; vec4 h = step(vec4(z), vec4(pD(e), pD(e + vec2(s, 0.0)), pD(e + vec2(0.0, s)), pD(e + s))); float l = mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y); return 1.0 - (1.0 - l) * uShK; }",
      "uniform vec4 uWave; uniform vec2 uSolo; uniform vec4 uProj; vec3 pHue(float h){ return 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + h)); }",
      "vec3 pProj(vec3 p, vec3 n){ float an = atan(p.x, p.z), y = p.y, m = uProj.x, f; vec3 c = uShowC; if (m < 0.5) { f = smoothstep(0.25, 0.95, 0.5 + 0.5 * sin(y * 0.045 - uTime * 2.6)) + 0.12; } else if (m < 1.5) { float s = an * 1.11408 + y * 0.0062 - uTime * 0.35; f = smoothstep(0.5, 0.3, abs(fract(s) - 0.5)) + 0.06; c = pHue(floor(s) / 7.0); } else if (m < 2.5) { vec2 g = vec2(an * 22.0, y / 15.0), q = floor(g); float h = pH(q); f = (1.0 - smoothstep(0.12, 0.34, length(fract(g) - 0.5))) * step(0.45, h) * (0.5 + 0.5 * sin(uTime * 3.0 + h * 50.0)) * 1.7 + 0.13; } else if (m < 3.5) { float v = pV(vec2(an * 6.0, y * 0.018 - uTime * 1.5)) * 0.75 + pV(vec2(an * 15.0, y * 0.05 - uTime * 3.2)) * 0.45; f = smoothstep(0.3, 0.95, v) * 1.4 + 0.1; c = mix(vec3(1.0, 0.34, 0.08), vec3(1.0, 0.84, 0.5), f * f * 0.5); } else { float q = floor(an * 4.4563), h = (0.2 + 0.8 * pH(vec2(q, floor(uTime * 3.7333)))) * (0.45 + 0.55 * uBeat) * 980.0; f = step(y, h) * step(0.28, fract(y / 20.0)) + 0.05; c = pHue(y * 0.0009 + 0.55); } return c * c * f * 0.9 * (0.45 + 0.55 * max(dot(n, normalize(vec3(p.x, 60.0, p.z))), 0.0)); }",
      "vec3 pLamp(vec3 p, vec3 n){ if (uNight < 0.01) return vec3(0.0); vec3 c = texture2D(uLm, p.xz / uSide + 0.5).rgb; c *= c * 2.2; c /= 1.0 + 0.55 * max(c.r, max(c.g, c.b)); float h = max(p.y, 0.0); return (c * (exp(-h / 14.0) * (0.75 + 0.25 * n.y) + 0.30 * exp(-h / 70.0) * (0.6 - 0.4 * n.y)) * uDim) * uNight; }",
      "float pChase(float m, float s, float ph){ float v = m < 32.0 ? 1.0 : m < 64.0 ? 0.25 + 0.75 * smoothstep(0.2, 0.9, 0.5 + 0.5 * sin(s * 0.12 - uTime * 5.0 + ph)) : m < 96.0 ? 0.12 + 0.88 * pow(0.5 + 0.5 * sin(s * 0.05 - uTime * 7.0 + ph), 6.0) : m < 128.0 ? 0.3 + 0.7 * step(0.0, sin(uTime * 3.0 + ph)) : m < 160.0 ? 0.45 + 0.55 * sin(uTime * 1.2 + ph) : 0.2 + 0.8 * uBeat; return max(v, 0.0); }"].join("\n"),
    vs: [
      "attribute vec4 aC; attribute vec4 aK; varying vec4 vC; varying vec2 vU; varying vec3 vN; varying vec3 vP; varying vec4 vK; varying float vCl;",
      "uniform float uTime; uniform float uNight; uniform vec4 uCheer; uniform mat4 uInv; ", "#include <common>", "#include <fog_pars_vertex>", "#include <clipping_planes_pars_vertex>", "CLOUD"].join("\n")
  };
  const VS_MAIN = [
    "void main(){ vC = aC; vU = uv; vK = aK; vec3 transformed = position; vec3 nn = normal; float kd = aK.x;",
    "HOOK",
    "vec4 mvPosition = vec4(transformed, 1.0);", "#ifdef USE_INSTANCING", "mvPosition = instanceMatrix * mvPosition; nn = mat3(instanceMatrix) * nn;", "#endif",
    "vec4 wq = modelMatrix * mvPosition; nn = mat3(modelMatrix) * nn;", "vP = (uInv * wq).xyz; vN = (uInv * vec4(nn, 0.0)).xyz;",
    "if (kd > 7.5 && kd < 8.5) { float w = sin(uTime * 1.3 + wq.x * 0.09 + wq.z * 0.07) * 0.12 * min(position.y * 0.12, 1.0); wq.x += w; wq.z += w * 0.6; }",
    "if (kd < 5.5 && aK.w > 250.0) { float ds = length((viewMatrix * wq).xyz); wq.xyz += nn * clamp(ds * 0.00095 - 0.9, 0.0, 5.0) * (1.0 - 0.35 * uNight); }", // coaster tracks stay a solid line from far away
    "if (kd > 6.5 && kd < 7.5 && aK.w > 0.5) { float a = aK.w / 255.0; wq.xyz += nn * sin(uTime * 4.0 + uv.x * 1.1 + wq.x * 0.2) * uv.y * 0.3 * a; }",
    "mvPosition = viewMatrix * wq; mvPosition.xyz = rjCurve(mvPosition.xyz); gl_Position = projectionMatrix * mvPosition; vCl = 1.0;", "#ifdef PK_CLOUD", "vCl = rjCloudShadow(wq.xyz);", "#endif",
    "#include <clipping_planes_vertex>", "#include <fog_vertex>", "}"].join("\n");
  const FS_MAIN = [
    "void main(){", "#include <clipping_planes_fragment>",
    "int k = int(vK.x + 0.5); vec3 n = normalize(vN), a = vC.rgb, em = vec3(0.0); vec3 cam = (uInv * vec4(cameraPosition, 1.0)).xyz, V = cam - vP; float ds = length(V); V /= ds; float gl = vK.y / 255.0, ph = vK.z / 255.0 * 6.2832, sp = 0.05, gs = 12.0, wrap = 0.0, near = 1.0 - smoothstep(500.0, 1500.0, ds), mir = 0.0;",
    "if (k == 0) { a *= 0.96 + 0.08 * pV(vU * 0.7) * near; sp = 0.12; gs = 24.0; }",
    "else if (k == 1) { float r = floor(vU.y / 0.34), c = floor(vU.x / 5.0 + pH(vec2(r, 3.0)) * 4.0); a *= 0.8 + 0.34 * pH(vec2(r, c)); float e = fract(vU.y / 0.34); a *= 1.0 - 0.45 * near * (1.0 - smoothstep(0.0, 0.12, min(e, 1.0 - e))); a *= 0.92 + 0.16 * pV(vec2(vU.x * 0.8, vU.y * 7.0)); }",
    "else if (k == 2) { float r = floor(vU.y / 0.5), x = vU.x / 1.1 + mod(r, 2.0) * 0.5; vec2 f = vec2(fract(x), fract(vU.y / 0.5)); a *= 0.78 + 0.36 * pH(vec2(floor(x), r)); float m = min(min(f.x, 1.0 - f.x) * 2.2, min(f.y, 1.0 - f.y)); a = mix(a, vec3(0.62, 0.59, 0.54) * dot(a, vec3(0.5)) * 1.6 + 0.06, (1.0 - smoothstep(0.04, 0.12, m)) * near * 0.7); }",
    "else if (k == 3) { float r = floor(vU.y / 0.62), x = vU.x / 0.62 + mod(r, 2.0) * 0.5; vec2 f = vec2(fract(x) - 0.5, fract(vU.y / 0.62)); a *= 0.8 + 0.32 * pH(vec2(floor(x), r)); a *= 1.0 - near * 0.5 * smoothstep(0.25, 0.0, f.y - dot(f.x, f.x) * 0.9); sp = 0.1; }",
    "else if (k == 4) { vec2 g = vU / vec2(3.4, 3.9), c = floor(g), f = fract(g); float w = step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.82), id = pH(c + floor(ph * 40.0) + 7.0), far = smoothstep(0.25, 0.9, max(fwidth(g.x), fwidth(g.y))); w = mix(w, 0.36, far); a *= 0.95 + 0.08 * pV(vU * 0.5); float cross = near * (1.0 - step(0.035, abs(f.x - 0.5))) * w; vec3 g0 = mix(vec3(0.05, 0.07, 0.1), uEnv * 0.55, 0.35 + 0.4 * pow(1.0 - abs(dot(n, V)), 2.0)); a = mix(a, g0, w * (1.0 - cross)); mir = w * 0.3; float on = mix(step(0.38, id), 0.62, far); em += mix(vec3(1.0, 0.62, 0.26), vec3(1.0, 0.86, 0.62), pH(c + 3.1)) * w * (1.0 - cross) * on * uNight * (0.5 + 0.9 * id) * (0.75 + 0.6 * gl); }",
    "else if (k == 5) { sp = 0.5; gs = 46.0; mir = 0.16; a *= 0.94 + 0.1 * pV(vU * vec2(0.4, 2.0)) * near; }",
    "else if (k == 6) { float s = vU.y, f = abs(fract(s / 1.3) - 0.5), far = smoothstep(0.2, 0.7, fwidth(s / 1.3)), d = mix(1.0 - smoothstep(0.12, 0.3, f), 0.45, far), q = pChase(vK.w, s, ph); em += a * (d * (0.12 + uNight * 2.6 * gl * q) + 0.12 * uNight * q); a = mix(vec3(0.3), a, 0.5) * (0.5 + 0.5 * d); }",
    "else if (k == 7) { float s = step(0.5, fract(vU.x / 2.4)); a = mix(a, vec3(0.93, 0.9, 0.84), s * step(0.5, ph)); wrap = 0.45; em += a * uNight * gl * 0.8; }",
    "else if (k == 8) { float q = pV(vP.xz * 0.9 + vP.y * 0.7), r = pV(vP.xz * 0.21 + vP.y * 0.33); a *= a * 0.9 + 0.1; a *= 0.55 + 0.6 * q + 0.25 * r; n = normalize(n + (vec3(q, pV(vP.zy * 1.1), r) - 0.5) * 1.1); wrap = 0.35; sp = 0.03; if (gl > 0.01) { vec3 g = vP * 0.55; float c = pH(floor(g.xz) + floor(g.y) * 17.0), far = smoothstep(200.0, 1500.0, ds), pt = 1.0 - smoothstep(0.1, 0.22, length(fract(g) - 0.5)); em += mix(vec3(1.0, 0.72, 0.36), vC.rgb * 1.6, step(0.5, ph)) * uNight * gl * mix(pt * step(0.45, c) * (0.6 + 0.4 * sin(uTime * 3.0 + c * 40.0)) * 3.2, 0.36, far); } }",
    "else if (k == 9) { vec3 w = abs(n); w *= w; w *= w; w /= w.x + w.y + w.z; vec3 p9 = vP + (pV(vP.xz * 0.02 + vP.y * 0.013) - 0.5) * 14.0; float q = pV(p9.xz * 0.045 + p9.y * 0.02), t = pV(p9.zy * 0.33) * w.x + pV(p9.xz * 0.33) * w.y + pV(p9.xy * 0.33) * w.z; vec3 r9 = vec3(vP.x * 0.8 + vP.y * 0.45 + vP.z * 0.3, vP.y * 0.75 - vP.z * 0.5 + vP.x * 0.2, vP.z * 0.8 - vP.x * 0.55 + vP.y * 0.25); float f9 = mix(0.5, 0.5 * (pV(r9.zy * 0.47) * w.x + pV(r9.xz * 0.47) * w.y + pV(r9.xy * 0.47) * w.z) + 0.3 * (pV(r9.yx * 1.05 + 5.0) * w.x + pV(r9.zx * 1.05 + 5.0) * w.y + pV(r9.yz * 1.05 + 5.0) * w.z) + 0.2 * pV((r9.xy + r9.zz * 0.6) * 2.3), 1.0 - smoothstep(180.0, 650.0, ds)), s = pV(vec2(p9.y * 0.19 + q * 2.0, q * 3.0)), cr = 1.0 - smoothstep(0.0, 0.09, abs(t - 0.5));",
    "a *= 0.5 + 0.42 * s + 0.3 * t + 0.22 * (f9 - 0.5) * near * 2.0; a *= 1.0 - 0.2 * cr * near * smoothstep(0.35, 0.7, q); n = normalize(n + vec3(t - 0.5, (s - 0.5) * 0.8, f9 - 0.5) * vec3(1.3, 1.3, 0.9 * near)); float gr = smoothstep(0.42, 0.66, normalize(vN).y + (f9 - 0.5) * 0.25 + (q - 0.5) * 0.5) * (1.0 - ph / 6.3); a = mix(a, vec3(0.2, 0.3, 0.1) * (0.6 + 0.8 * f9) * (0.7 + 0.6 * q), gr); em += vec3(1.0, 0.25, 0.04) * gl * smoothstep(0.62, 0.74, pV(vP.xz * 0.06 + vP.y * 0.045)) * (0.25 + 1.3 * uNight) * (0.7 + 0.3 * sin(uTime + vP.x * 0.05)); }",
    "else if (k == 10) { vec3 t = texture2D(uAt, vU).rgb; a = t; em += t * t * (0.06 + 1.7 * uNight * gl * pChase(vK.w, vP.x + vP.y, ph)); }",
    "else if (k == 11) { a = mix(vC.rgb * 0.25, uEnv * 0.5, 0.25); mir = 0.35 + 0.5 * pow(1.0 - abs(dot(n, V)), 3.0); sp = 0.9; gs = 90.0; em += vC.rgb * gl * (uNight * 0.9 + (vK.w > 128.0 ? 0.42 - 0.2 * uNight : 0.0)); }",
    "else if (k == 12) { em += a * (0.12 + (0.08 + uNight * 2.3 * gl) * pChase(vK.w, vU.x + vU.y * 0.0, ph)); a *= 0.7; }",
    "else if (k == 13) { vec2 g = vU / 2.2, f = abs(fract(g) - 0.5); a *= 0.86 + 0.2 * pH(floor(g)); a *= 1.0 - 0.28 * near * smoothstep(0.46, 0.49, max(f.x, f.y)); }",
    "else if (k == 14) { wrap = 0.25; a += a * uShow * uShowC * 0.3; }",
    "else if (k == 15) { float f = pV(vec2(vU.x * 1.6, vU.y * 0.35 - uTime * 3.0)) * 0.6 + pV(vec2(vU.x * 4.0, vU.y * 0.9 - uTime * 6.5)) * 0.5; a = mix(vC.rgb, vec3(0.9, 0.96, 1.0), smoothstep(0.45, 0.85, f)); sp = 0.6; gs = 60.0; mir = 0.2; em += a * uNight * gl * (0.3 + 0.5 * f) * mix(vec3(1.0), vC.rgb * 1.6, 0.6); }",
    "else if (k == 16) { vec2 g = vP.xz * 1.1, c = floor(g); float h = pH(c), far = smoothstep(120.0, 700.0, ds); vec3 f = h < 0.3 ? vC.rgb : h < 0.55 ? vC.brg : h < 0.75 ? vec3(0.95, 0.92, 0.86) : vec3(0.2, 0.36, 0.12); a = mix(mix(vec3(0.16, 0.3, 0.1), f, 1.0 - smoothstep(0.25, 0.45, length(fract(g) - 0.5))), vC.rgb * 0.6 + vec3(0.1, 0.14, 0.05), far) * (0.75 + 0.4 * pV(vP.xz * 0.3)); em += a * gl * uNight * 0.5; wrap = 0.3; }",
    "else if (k == 17) { vec2 c = floor(vU / 1.6); float w = sin(c.x * 0.31 + uTime * 1.7 + ph) + sin(c.y * 0.43 - uTime * 2.3) + sin((c.x + c.y) * 0.2 + uTime); vec3 h = 0.5 + 0.5 * cos(6.2832 * (vec3(0.0, 0.33, 0.67) + w * 0.16 + ph * 0.16)); em += mix(vC.rgb, h, 0.55) * (0.35 + 0.65 * pH(c + floor(uTime * 2.0))) * (0.25 + 1.5 * uNight * gl) * (0.6 + 0.6 * uBeat); a = vec3(0.03); }",
    "else if (k == 18) { float q = pV(vU * 0.35), r = pV(vU * 2.1); a *= 0.84 + 0.2 * q + 0.1 * r * near; }",
    "float nl = dot(n, uSunD), lit = max(nl * (1.0 - wrap) + wrap, 0.0), sh = nl > -0.2 || wrap > 0.0 ? pShade(vP + n * 1.6, 0.0011) : 0.0; vec3 sun = uSunC * vCl * sh;",
    "vec3 amb = mix(uGnd, uSky, 0.5 + 0.5 * n.y) * (0.45 + 0.55 * vC.a); vec3 col = a * (sun * lit + amb + pLamp(vP, n) + uFlash * (0.35 + 0.65 * max(n.y, 0.0)));",
    "vec3 H = normalize(uSunD + V); col += sun * sp * pow(max(dot(n, H), 0.0), gs) * step(0.0, nl);",
    "if (mir > 0.0) { vec3 r = reflect(-V, n); col = mix(col, uEnv * (0.55 + 0.45 * smoothstep(-0.3, 0.6, r.y)) * (0.7 + 0.5 * smoothstep(0.0, 0.05, r.y)) + a * 0.25, mir); }",
    "if (uNight > 0.01) { em *= mix(1.0, uDim, uNight * 0.94); if (uProj.y > 0.01 || uShow > 0.01) { float pr = length(vP.xz); if (pr < 176.0 && vP.y > 2.0) em += pProj(vP, n) * uProj.y * uNight; else { float ld = abs(mod(atan(vP.x, vP.z) / 0.8975979 - uSolo.x + 10.5, 7.0) - 3.5); em *= 1.0 + uSolo.y * (ld < 0.5 && pr > 640.0 ? 1.8 : -0.3); em *= 1.0 + 0.7 * uWave.y * exp(-pow((pr - uWave.x) / 150.0, 2.0)); em += a * uShowC * uShow * (0.05 + 0.1 * uBeat) * uNight; } } }",
    "if (vK.w > 250.0 && vK.x < 5.5 && uNight > 0.01) { vec3 c = vC.rgb / max(vC.r, max(vC.g, vC.b)); em += c * c * uNight * smoothstep(300.0, 1500.0, ds) * (0.45 + 1.9 * pow(0.5 + 0.5 * sin(vU.x * 0.0105 - uTime * 2.4), 4.0)) * uDim; }", // from afar the whole track glows, with pulses running along it
    "gl_FragColor = vec4(col + em, 1.0);", "HAZE", "}"].join("\n");
  // crowns close by: single leaves in three layers, gaps between them and a broken outline (a material of its own, because it discards)
  const LEAFY = "else if (k == 8 && ds < 420.0) { vec3 m = abs(n); vec2 p = m.y > 0.62 ? vP.xz : m.x > m.z ? vP.zy : vP.xy; float fa = 1.0 - smoothstep(180.0, 420.0, ds); vec3 l1 = pLeaf(p * 2.5), l2 = pLeaf(mat2(0.8, 0.6, -0.6, 0.8) * p * 2.9 + 5.3), l3 = pLeaf(mat2(0.28, 0.96, -0.96, 0.28) * p * 2.1 + 9.1); float rim = 1.0 - abs(dot(n, V)), cov = max(l1.x, max(l2.x, l3.x)); if (cov < 0.5 && rim > mix(1.1, 0.4, fa)) discard; if (l1.x < 0.5 && l2.x < 0.5 && rim > mix(1.2, 0.66, fa)) discard; vec3 l = l1.x > 0.5 ? l1 : l2.x > 0.5 ? l2 + vec3(0.0, -0.18, 0.0) : l3.x > 0.5 ? l3 + vec3(0.0, -0.36, 0.0) : vec3(0.0, -0.55, 0.0); float r = pV(vP.xz * 0.21 + vP.y * 0.33), q = pV(vP.xz * 0.9 + vP.y * 0.7); a *= a * 0.9 + 0.1; a *= mix(0.55 + 0.6 * q + 0.25 * r, (0.72 + 0.62 * l.y) * (0.72 + 0.4 * q + 0.25 * r), fa); a = mix(a, a.grb * vec3(0.9, 1.05, 0.9), 0.12 * step(0.8, l.y) * fa); n = normalize(n + (vec3(q, pV(vP.zy * 1.1), r) - 0.5) * 0.9 + (vec3(fract(l.y * 7.3), fract(l.y * 3.7), fract(l.y * 11.9)) - 0.5) * 0.9 * fa); wrap = 0.4; sp = 0.07 * fa; gs = 18.0; if (gl > 0.01) { vec3 g = vP * 0.55; float c = pH(floor(g.xz) + floor(g.y) * 17.0), pt = 1.0 - smoothstep(0.05, 0.15, length(fract(g) - 0.5)); em += mix(vec3(1.0, 0.72, 0.36), vC.rgb * 1.6, step(0.5, ph)) * uNight * gl * (pt * step(0.45, c) * (0.6 + 0.4 * sin(uTime * 3.0 + c * 40.0)) * 3.2 + a * 0.35); } }\n else if (k == 8) {";
  /** The shared material. o: { hook: vertex code, key, far: haze given as one value per object, side } */
  PK.material = function (o) {
    o = o || {}; const W = RJ.world, cs = W.GLSL_CLOUDSHADOW && !o.far, un = Object.assign({}, U, W.atmoUniforms(), cs ? W.cloudShadowU : {}, { fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 }, fogDensity: { value: 0 } }, o.uniforms || {});
    const m = new THREE.ShaderMaterial({ uniforms: un, fog: !o.far, clipping: true, side: o.side || THREE.FrontSide, defines: cs ? { PK_CLOUD: 1 } : {},
      vertexShader: PK.GLSL.vs.replace("CLOUD", cs ? W.GLSL_CLOUDSHADOW : "") + "\n" + (o.head || "") + "\n" + VS_MAIN.replace("HOOK", o.hook || ""),
      fragmentShader: "varying vec4 vC; varying vec2 vU; varying vec3 vN; varying vec3 vP; varying vec4 vK; varying float vCl; uniform mat4 uInv;\n#include <common>\n#include <fog_pars_fragment>\n#include <clipping_planes_pars_fragment>\n" + PK.GLSL.common + "\n" + (o.far ? "uniform vec3 hzK; uniform vec3 hzC;\n" : "") + (o.leaf ? "vec3 pLeaf(vec2 p){ vec2 c = floor(p), f = fract(p) - 0.5; float i = pH(c), s = sin(i * 6.28), k = cos(i * 6.28); f -= (vec2(pH(c + 3.1), pH(c + 7.7)) - 0.5) * 0.36; f = vec2(f.x * k + f.y * s, f.y * k - f.x * s) * vec2(1.75, 2.9); float r = length(f); return vec3(1.0 - smoothstep(0.8, 1.0, r), i, f.x); }\n" : "") + (o.leaf ? FS_MAIN.replace("else if (k == 8) {", LEAFY) : o.fsMain || FS_MAIN).replace("HAZE", o.far ? "gl_FragColor.rgb = mix(gl_FragColor.rgb, hzC, hzK);" : "#include <fog_fragment>") });
    m.name = "starwick" + (o.key || ""); if (o.offset) { m.polygonOffset = true; m.polygonOffsetFactor = o.offset[0]; m.polygonOffsetUnits = o.offset[1]; } return m;
  };
  let MAT = null; PK.mat = () => MAT || (MAT = PK.material());

  /* ======================= light points ======================= */
  const PT_V = (far) => "attribute vec4 aCol; attribute vec3 aM; varying vec3 vC; uniform float uTime; uniform float uNight; uniform float uPx; uniform float uBeat; uniform float uShow; uniform float uDim; uniform vec4 uWave; uniform vec2 uSolo;" + (far ? " uniform vec3 hzK;" : "") + RJ.world.GLSL_CURVE + [
    " void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.xyz = rjCurve(mv.xyz); gl_Position = projectionMatrix * mv; float m = aM.y, p = aM.z, k = uNight * uDim;",
    "if (m < 0.5) k *= 1.0; else if (m < 1.5) k *= smoothstep(0.1, 0.5, sin(uTime * 2.4 + p)); else if (m < 2.5) k *= 0.16 + 1.5 * pow(0.5 + 0.5 * sin(p - uTime * 5.5), 8.0); else if (m < 3.5) k *= 0.55 + 0.45 * sin(uTime * 2.3 + p * 7.0); else if (m < 4.5) k = 0.25 + 0.75 * uNight; else if (m < 5.5) k *= uShow * (0.3 + 0.9 * uBeat); else k *= 0.3 + 0.7 * step(0.5, fract(uTime * 0.6 + p * 0.159));",
    "float rr = length(position.xz), wv = uWave.y * exp(-pow((rr - uWave.x) / 150.0, 2.0)), ld = abs(mod(atan(position.x, position.z) / 0.8975979 - uSolo.x + 10.5, 7.0) - 3.5); k *= (1.0 + wv) * (1.0 + uSolo.y * (ld < 0.5 && rr > 640.0 ? 1.4 : -0.4));",
    "float d = max(-mv.z, 1.0), s = aM.x * (1.0 + min(wv, 1.0) * 0.35) * uPx / d, q = clamp(s, 1.5, 70.0); vC = aCol.rgb * k * min(1.0, 0.24 + s / q) * 1.7" + (far ? " * (1.0 - hzK * 0.8)" : " * exp(-d * 0.00003)") + "; gl_PointSize = q; if (k < 0.01) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }"].join("\n");
  const PT_F = "varying vec3 vC; void main(){ vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float a = exp(-r * 4.5) * 0.5 + exp(-r * 30.0) * 1.7; gl_FragColor = vec4(vC * a * (1.0 - r), 1.0); }";
  PK.pointMat = (far) => new THREE.ShaderMaterial({ uniforms: Object.assign({ uPx: { value: 900 } }, U, far || {}), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: PT_V(far), fragmentShader: PT_F });
  /** Points from a flat list of nine numbers each (G.lamp's format). keep: share of them to draw. */
  PK.points = function (L, mat, keep, grow) {
    const n = L.length / 9, idx = []; for (let i = 0; i < n; i++) if (keep == null || keep >= 1 || hash(i, 77) < keep || L[i * 9 + 6] > 9) idx.push(i); const P = new Float32Array(idx.length * 3), C = new Uint8Array(idx.length * 4), K = new Float32Array(idx.length * 3); idx.forEach((q, i) => { const o = q * 9; for (let j = 0; j < 3; j++) { P[i * 3 + j] = L[o + j]; C[i * 4 + j] = L[o + 3 + j] * 255; } K[i * 3] = L[o + 6] * (grow || 1); K[i * 3 + 1] = L[o + 7]; K[i * 3 + 2] = L[o + 8]; });
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(C, 4, true)); g.setAttribute("aM", new THREE.BufferAttribute(K, 3)); g.computeBoundingSphere(); const o = new THREE.Points(g, mat); o.renderOrder = 6; return o;
  };
  function lightMap() { // the glow on the ground, 5.7 m a pixel
    const N = 1024, F = new Float32Array(N * N * 3), k = N / U.uSide.value; for (let i = 0; i < SPL.length; i += 7) { const x = (SPL[i] * k) + N / 2, z = SPL[i + 1] * k + N / 2, r = Math.max(1.2, SPL[i + 2] * k), s = SPL[i + 6]; for (let b = Math.max(0, Math.floor(z - r)); b <= Math.min(N - 1, z + r); b++) for (let a = Math.max(0, Math.floor(x - r)); a <= Math.min(N - 1, x + r); a++) { const d = Math.hypot(a + 0.5 - x, b + 0.5 - z) / r; if (d >= 1) continue; const w = (1 - d) * (1 - d) * s, q = (b * N + a) * 3; F[q] += SPL[i + 3] * w; F[q + 1] += SPL[i + 4] * w; F[q + 2] += SPL[i + 5] * w; } }
    const D = new Uint8Array(N * N * 4); for (let i = 0; i < N * N; i++) { const r = F[i * 3], g = F[i * 3 + 1], b = F[i * 3 + 2], m = Math.max(r, g, b, 1e-6), c = 1.35 * (1 - Math.exp(-m * 0.75)) / m; D[i * 4] = Math.sqrt(Math.min(1, r * c / 1.35)) * 255; D[i * 4 + 1] = Math.sqrt(Math.min(1, g * c / 1.35)) * 255; D[i * 4 + 2] = Math.sqrt(Math.min(1, b * c / 1.35)) * 255; D[i * 4 + 3] = 255; }
    const t = new THREE.DataTexture(D, N, N, THREE.RGBAFormat); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; U.uLm.value = t;
  }

  /* ======================= sun shadows, baked for the whole park when the sun has moved ======================= */
  let shRT = null, shCam = null, shMat = null, shDir = null; const _v = V3(), _w = V3(), _m = new THREE.Matrix4();
  PK.shadow = function (force) {
    const W = RJ.world, r = RJ.renderer; if (!root || !r || !W.lightDir) return; const d = W.lightDir, night = W.night, on = !night && d.y > 0.03; U.uShK.value = on ? 0.88 * smooth(0.03, 0.12, d.y) : 0; if (!on) return; if (!force && shDir && shDir.angleTo(d) < 0.03) return;
    const N = RJ.settings.quality === "low" ? 1536 : RJ.settings.quality === "medium" ? 2048 : 3072; if (!shRT || shRT.width !== N) { if (shRT) shRT.dispose(); shRT = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false }); U.uShT.value = shRT.texture; U.uShN.value = N; }
    if (!shCam) { shCam = new THREE.OrthographicCamera(-2850, 2850, 2850, -2850, 10, 9000); const main = "vec4 wq = vec4(position, 1.0);\n#ifdef USE_INSTANCING\nwq = instanceMatrix * wq;\n#endif\nvec4 p = projectionMatrix * viewMatrix * modelMatrix * wq; vZ = p.z * 0.5 + 0.5; gl_Position = p; }"; shMat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: "varying float vZ; void main(){ " + main, fragmentShader: "varying float vZ; void main(){ float z = clamp(vZ, 0.0, 0.9999) * 255.0; gl_FragColor = vec4(floor(z) / 255.0, fract(z), 0.0, 1.0); }" }); }
    shDir = (shDir || V3()).copy(d); _w.copy(d); if (_w.y < 0.08) { _w.y = 0.08; _w.normalize(); } PK.toWorld(0, 0, 0, _v); shCam.position.copy(_v).addScaledVector(_w, 4500); shCam.up.set(0, 1, 0); shCam.lookAt(_v); shCam.updateMatrixWorld(true); shCam.updateProjectionMatrix(); if (!shCam.matrixWorldInverse.elements) return; _m.copy(shCam.matrixWorld); shCam.matrixWorldInverse.copy(_m.invert ? _m.invert() : _m.getInverse(shCam.matrixWorld));
    const list = []; for (const c of cells) { if (c.mesh) list.push(c.mesh); } for (const o of PK.casters) list.push(o); shadowScene(r, list, shMat, shCam, shRT); // depth of every solid part, seen from the sun
    U.uShM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(shCam.projectionMatrix).multiply(shCam.matrixWorldInverse).multiply(root.matrixWorld); PK.bakes = (PK.bakes || 0) + 1;
  };
  let shScn = null; PK.casters = [];
  function shadowScene(r, list, mat, cam, rt) {
    if (!shScn) { shScn = new THREE.Scene(); shScn.autoUpdate = false; if ("matrixWorldAutoUpdate" in shScn) shScn.matrixWorldAutoUpdate = false; } const kids = []; for (const m of list) { let q = m.userData.sh; if (!q) { q = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, mat, 1) : new THREE.Mesh(m.geometry, mat); if (m.isInstancedMesh) { q.instanceMatrix = m.instanceMatrix; } q.frustumCulled = false; q.matrixAutoUpdate = false; m.userData.sh = q; } if (m.isInstancedMesh) q.count = m.userData.full || m.count; if (q.geometry !== m.geometry) q.geometry = m.geometry; m.updateWorldMatrix(true, false); q.matrixWorld.copy(m.matrixWorld); kids.push(q); }
    shScn.children = kids; const old = r.getRenderTarget(), cc = new THREE.Color(), ca = r.getClearAlpha(), ac = r.autoClear, sa = r.shadowMap.autoUpdate, cp = r.clippingPlanes; r.getClearColor(cc); r.clippingPlanes = []; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt); r.setClearColor(0xffffff, 1); r.autoClear = true; try { r.render(shScn, cam); } finally { r.setRenderTarget(old); r.autoClear = ac; r.setClearColor(cc, ca); r.shadowMap.autoUpdate = sa; r.clippingPlanes = cp; shScn.children = []; }
  }

  /* ======================= building, a slice at a time ======================= */
  let root = null; const cells = (PK.cellList = []);
  const nextFrame = () => new Promise((r) => { let done = false; const f = () => { if (!done) { done = true; r(); } }; if (PK.urgent) setTimeout(f, 0); else { requestAnimationFrame(f); setTimeout(f, 60); } });
  let sliceT = 0; /** Give the frame back when this slice has run long enough. */
  PK.breathe = async () => { if (performance.now() - sliceT > (PK.urgent ? 60 : 6)) { PK.busy = Math.max(PK.busy || 0, performance.now() - sliceT); await nextFrame(); sliceT = performance.now(); } };
  /** Wide triangles first, slivers thinner than a hand's breadth on the screen of a distant viewer last: far cells draw only the first part. Returns its length. */
  function bigFirst(g) {
    const p = g.attributes.position.array, I = g.index.array, n = I.length, a = [], b = []; for (let i = 0; i < n; i += 3) { const A = I[i] * 3, B2 = I[i + 1] * 3, C = I[i + 2] * 3, ux = p[B2] - p[A], uy = p[B2 + 1] - p[A + 1], uz = p[B2 + 2] - p[A + 2], vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2], wx = vx - ux, wy = vy - uy, wz = vz - uz, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, m = Math.max(ux * ux + uy * uy + uz * uz, vx * vx + vy * vy + vz * vz, wx * wx + wy * wy + wz * wz); (x * x + y * y + z * z > 0.4 * m ? a : b).push(I[i], I[i + 1], I[i + 2]); }
    I.set(a, 0); I.set(b, a.length); g.index.needsUpdate = true; return a.length;
  }
  PK.root = () => root; PK.far = () => farG; PK.meshOf = (b, name, o) => { o = o || {}; const g = b.isBufferGeometry ? b : b.geo(), m = o.n ? new THREE.InstancedMesh(g, o.mat || PK.mat(), o.n) : new THREE.Mesh(g, o.mat || PK.mat()); m.name = "starwick:" + name; m.castShadow = m.receiveShadow = false; if (o.n) { m.frustumCulled = false; m.userData.full = o.n; } if (o.layer) m.layers.set(o.layer); return m; };
  const step = () => (RJ.gfxPreset ? RJ.gfxPreset() : RJ.settings.quality); PK.step = step;
  /** Density by graphics preset. */
  PK.Q = () => ({ low: { people: 0.3, trees: 0.45, lamps: 0.55, near: 700, crowd: 900 }, smooth: { people: 0.62, trees: 0.7, lamps: 0.8, near: 950, crowd: 1300 }, medium: { people: 1, trees: 1, lamps: 1, near: 1200, crowd: 1700 }, high: { people: 1.5, trees: 1.25, lamps: 1, near: 1700, crowd: 2300 }, ultra: { people: 2, trees: 1.5, lamps: 1, near: 2400, crowd: 3200 } }[step()] || { people: 1, trees: 1, lamps: 1, near: 1200, crowd: 1700 });
  async function build(lm) {
    const t0 = performance.now(); sliceT = t0; root = new THREE.Group(); root.name = "starwick"; root.position.set(X0, E, Z0); root.rotation.y = ROT; root.updateMatrixWorld(true); U.uInv.value.copy(root.matrixWorld); { const q = U.uInv.value; q.invert ? q.invert() : q.getInverse(root.matrixWorld); }
    CELLS.clear(); LP.length = SPL.length = SOL.length = PK.dyn.length = 0; HG.clear(); PK.tm = {};
    let trs = 0; PK.partTris = {}; for (const p of PK.parts) if (p.build) { const a = performance.now(); await p.build(root); PK.tm[p.name] = Math.round(performance.now() - a); let q = 0; for (const c of CELLS.values()) q += c.b[0].m / 3; PK.partTris[p.name] = Math.round(q - trs); trs = q; await PK.breathe(); }
    if (PK.plantPart) { const a = performance.now(); await PK.plantPart.build(root); PK.tm.planting = Math.round(performance.now() - a); }
    for (const c of CELLS.values()) { for (const l of [0, 1]) if (c.b[l].m) { const g = c.b[l].geo(), m = PK.meshOf(g, (l ? "near " : "cell ") + c.i + "," + c.j, { layer: l ? 5 : 0 }); root.add(m); if (l) c.near = m; else { c.mesh = m; c.big = bigFirst(g); } c.r = Math.max(c.r || 0, g.boundingSphere.radius); await PK.breathe(); } c.b = null; cells.push(c); }
    lightMap(); await PK.breathe(); const t = new THREE.CanvasTexture(atlas().canvas); t.anisotropy = RJ.aniso ? Math.min(4, RJ.aniso()) : 4; U.uAt.value = t; PK.ptMat = PK.pointMat(); PK.lampObj = PK.points(LP, PK.ptMat, PK.Q().lamps); PK.lampObj.name = "starwick:lamps"; PK.lampObj.frustumCulled = false; root.add(PK.lampObj);
    for (const p of PK.parts) if (p.after) { await p.after(root); await PK.breathe(); }
    root.updateMatrixWorld(true); root.traverse((o) => { o.matrixAutoUpdate = !!o.userData.moves; }); lm.buildMs = Math.round(performance.now() - t0); let tr = 0, dr = 0; root.traverse((o) => { if (o.isMesh) { dr++; tr += o.geometry.index.count / 3 * (o.isInstancedMesh ? o.count : 1); } }); lm.tris = Math.round(tr); lm.draws = dr;
  }
  /** Shaders, textures and geometry reach the graphics card before anything is shown: batches of parts drawn into a tiny hidden picture. */
  async function warm(o) {
    const r = RJ.renderer, P = RJ.post, W = RJ.world.scene; if (!r) return; for (const u of [U.uAt, U.uLm]) if (r.initTexture && u.value) { r.initTexture(u.value); await nextFrame(); } o.traverse((m) => { if (m.material && m.material.uniforms) for (const k in m.material.uniforms) { const t = m.material.uniforms[k].value; if (t && t.isTexture && !t.isRenderTargetTexture && r.initTexture && t !== U.uShT.value && t.image) r.initTexture(t); } });
    if (RJ.warmUp) { const t = r.getRenderTarget(); if (P && P.rtScene && P.ok) r.setRenderTarget(P.rtScene); const q = RJ.warmUp(o); r.setRenderTarget(t); await q; }
    const cam = RJ.camera.clone(), rt = new THREE.WebGLRenderTarget(8, 8), list = []; o.traverse((m) => { if (m.isMesh || m.isPoints) list.push(m); }); cam.layers.set(30); W.add(o); const lights = []; W.traverse((l) => { if (l.isLight) lights.push(l); }); /* the same lights as in the real picture: otherwise every shader is built twice */ const vis = o.visible; const par = []; let w = 0, bt = []; const go = () => { const st = bt.map((m) => [m, m.visible, m.frustumCulled, m.layers.mask]); for (const m of bt) { m.visible = true; m.frustumCulled = false; m.layers.enable(30); for (let q = m.parent; q && q !== W; q = q.parent) if (!q.visible) { par.push(q); q.visible = true; } } const a = r.shadowMap.autoUpdate, old = r.getRenderTarget(); r.shadowMap.autoUpdate = false; const lm = lights.map((l) => l.layers.mask); for (const l of lights) l.layers.enable(30); try { r.setRenderTarget(rt); r.render(W, cam); } catch (e) { /* drawn on first sight instead */ } lights.forEach((l, i) => { l.layers.mask = lm[i]; }); r.setRenderTarget(old); r.shadowMap.autoUpdate = a; for (const q of par) q.visible = false; par.length = 0; for (const [m, v, f, k] of st) { m.visible = v; m.frustumCulled = f; m.layers.mask = k; } bt = []; w = 0; }; o.visible = true; for (const m of list) { bt.push(m); w += m.geometry.attributes.position.count; if (w > 70000) { o.visible = true; go(); o.visible = false; await nextFrame(); o.visible = true; } } if (bt.length) go(); o.visible = vis; rt.dispose();
  }
  async function load(lm, urgent) { lm.state = 1; PK.urgent = !!urgent; try { await nextFrame(); await build(lm); root.visible = false; await warm(root); PK.shadow(true); lm.group = root; lm.state = 2; } catch (e) { lm.state = 3; console.warn("Starwick failed to build", e && e.stack ? e.stack : e); } }

  /* ======================= per frame ======================= */
  const nightK = (PK.nightK = () => { const W = RJ.world; let k = 1 - smooth(-3, 9, W.sunElev); const wx = W.WEATHER && W.env && W.WEATHER[W.env.weather]; if (wx && wx.dark) k = Math.max(k, wx.dark * 0.6); return clamp(k, 0, 1); });
  let farG = null; const farU = { hzK: { value: V3() }, hzC: { value: new THREE.Color() } }; PK.farU = farU;
  function light() {
    const W = RJ.world; U.uNight.value = nightK(); U.uSunD.value.set(W.lightDir.x, W.lightDir.y, W.lightDir.z).transformDirection(U.uInv.value); U.uSunC.value.copy(W.sun.color).multiplyScalar(W.sunIntensity != null ? W.sunIntensity : W.sun.intensity); const h = W.hemi, k = 1.55 * h.intensity, n = W.night ? 0.8 : 1; U.uSky.value.copy(h.color).multiplyScalar(k * 1.35 * n); U.uGnd.value.copy(h.groundColor).multiplyScalar(k * 1.15 * n); const s = W.scene.fog && W.scene.fog.color; if (s) U.uEnv.value.copy(s).lerp(h.color, 0.35);
  }
  const loc = [0, 0], cl = V3(); PK.cam = cl;
  function update(lm, dt, cam) {
    if (!cam) return; const W = RJ.world, d = Math.hypot(cam.position.x - X0, cam.position.z - Z0); lm.dist = d; if (d > 170000) { if (farG) farG.visible = false; if (root) root.visible = false; return; }
    if (RJ.state && RJ.state.paused) dt = 0; PK.t = (PK.t || 0) + dt; U.uTime.value = PK.t % 7200;
    if (!farG) { try { farG = PK.buildFar ? PK.buildFar() : new THREE.Group(); farG.visible = false; farG.position.set(X0, E, Z0); farG.rotation.y = ROT; W.scene.add(farG); farG.updateMatrixWorld(true); if (!root) { U.uInv.value.copy(farG.matrixWorld); const q = U.uInv.value; q.invert ? q.invert() : q.getInverse(farG.matrixWorld); } if (RJ.warmUp) RJ.warmUp(farG); } catch (e) { console.warn("Starwick far model failed", e); farG = new THREE.Group(); } }
    if (!lm.state && d < Math.max(24000, W.viewRange * 1.7)) load(lm);
    const camFar = W.camera ? W.camera.far : W.viewRange, near = lm.state === 2 && d < Math.min(9500, camFar * 0.84 - 700) + (lm.nearVis ? 200 : 0); lm.nearVis = near; light(); if (root) root.visible = near;
    PK.toLocal(cam.position.x, cam.position.z, loc); cl.set(loc[0], cam.position.y - E, loc[1]);
    farG.visible = !near && d < 165000; if (farG.visible) { const L = d + R0 > camFar * 0.9 ? W.BACK : 0; if (farG.userData.L !== L) { farG.userData.L = L; farG.traverse((o) => o.layers.set(L)); } haze(cam, d); }
    if (near) { const q = PK.Q(), z = clamp(62 / (cam.fov || 62), 0.8, 3); PK.nearD = q.near * z; for (const c of cells) { const dx = cl.x - c.x, dz = cl.z - c.z, dd = Math.hypot(dx, dz, cl.y); c.d = dd; if (c.near) c.near.visible = dd - c.r * 0.6 < PK.nearD; if (c.mesh) { const n = dd - c.r > PK.nearD * 1.05 ? c.big : Infinity; if (n !== c.rg) { c.rg = n; c.mesh.geometry.setDrawRange(0, n); } } } PK.shadow(); PK.ptMat.uniforms.uPx.value = innerHeight * 0.85 * z; }
    for (const p of PK.parts) if (p.update) p.update(dt, cam, near, d);
    if (d < 7000 && !lm.shown && RJ.game && RJ.game.mode && RJ.ui && RJ.ui.flash) { lm.shown = true; RJ.ui.flash("STARWICK", "The island where a star fell", 4); } else if (d > 14000) lm.shown = false;
  }
  function haze(cam, d) { // the world's own distance haze, once for the whole park
    const W = RJ.world, u = W.farMat && W.farMat.uniforms; if (!u) return; const P = u.fogParams.value, Hs = Math.max(P.y, 1), y0 = Math.max(cam.position.y, 0), y1 = 350, dy = y1 - y0, e0 = Math.exp(-y0 / Hs), e1 = Math.exp(-y1 / Hs), k = Math.abs(dy) < 1 ? e0 : (e0 - e1) * Hs / dy, L = Math.hypot(d, dy), x = P.x * L * L / (L + (P.w || 0) + 1) * Math.max(k, 0), q = smooth(16000, 110000, d) * 0.6, s = lerp(1, 0.72, smooth(9000, 40000, d)); farU.hzK.value.set(Math.max(1 - Math.exp(-x * 0.8), q) * s, Math.max(1 - Math.exp(-x * 0.96), q) * s, Math.max(1 - Math.exp(-x * 1.3), q) * s); farU.hzC.value.copy(u.fogCol.value);
  }
  PK.lakes = []; // [land, u, v, ru, rv]: ellipses of open water inside the park
  PK.onWater = (x, z) => { const r = Math.hypot(x, z); if (r < LAG && r > WI) return true; for (const l of PK.lakes) { const c = Math.cos(TH[l[0]]), s = Math.sin(TH[l[0]]), u = x * c - z * s, v = x * s + z * c; if (((u - l[1]) / l[3]) ** 2 + ((v - l[2]) / l[4]) ** 2 < 1) return true; } return false; };
  const q2 = [0, 0];
  PK.make = function () {
    const lm = { group: null, s: PK.site, cx: X0, cz: Z0, state: 0 }; lm.marker = V3(X0, E + 1040, Z0); lm.update = (dt, cam) => update(lm, dt, cam);
    lm.heightAt = (X, Z) => { const dx = X - X0, dz = Z - Z0; if (dx * dx + dz * dz > R0 * R0) return -Infinity; PK.toLocal(X, Z, q2); return PK.onWater(q2[0], q2[1]) ? E - 1.2 : E; }; lm.waterAt = (X, Z) => { const dx = X - X0, dz = Z - Z0; if (dx * dx + dz * dz > R0 * R0) return false; PK.toLocal(X, Z, q2); return PK.onWater(q2[0], q2[1]); };
    lm.solidAt = (p) => { const dx = p.x - X0, dz = p.z - Z0; if (dx * dx + dz * dz > 3100 * 3100 || p.y > 1200 || !SOL.length) return false; PK.toLocal(p.x, p.z, q2); return !!PK.solidLocal(q2[0], p.y - E, q2[1]); }; PK.lm = lm; return lm;
  };
  /** Loading screen: a flight that starts close by has the park ready before take-off. */
  PK.preload = async (x, z) => { const lm = PK.lm; if (!lm || Math.hypot(x - X0, z - Z0) > 16000) return; if (!lm.state) load(lm, true); while (lm.state === 1) await new Promise((r) => setTimeout(r, 50)); };
  PK.spawn = () => { if (!PK.site) return null; const p = PK.toWorld(-1500, 0, 6800, V3()); const x = p.x, z = p.z; return { x, z, yaw: Math.atan2(-(X0 - x), -(Z0 - z)), alt: 900 }; };
  PK.info = () => PK.lm && { state: PK.lm.state, tris: PK.lm.tris, draws: PK.lm.draws, buildMs: PK.lm.buildMs, busy: Math.round(PK.busy || 0), tm: PK.tm, lamps: LP.length / 9, solids: SOL.length, cells: cells.length, bakes: PK.bakes };
  PK.util = { lerp, clamp, smooth, hash, TAU, nextFrame };
  const GC = RJ.gcastles;
  if (GC) { const plan0 = GC.plan, build0 = GC.build; GC.plan = function (gen, home, sites) { plan0.apply(this, arguments); try { PK.plan(gen, home, sites); } catch (e) { console.warn("Starwick placement failed", e); } }; GC.build = function (add) { build0.apply(this, arguments); try { if (PK.site) add(PK.DEF.id, PK.make()); } catch (e) { console.warn("Starwick failed", e); } }; }
})(window.RJ);

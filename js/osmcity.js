/* Jet City — real cities from OpenStreetMap.
 * Real building footprints, heights, setback tiers (building:part), roof shapes, materials and colours, plus the
 * streets, parks, squares and ponds, for the cores of New York, San Francisco, Tokyo, Dubai, Rio, Hong Kong,
 * Chicago and Tampa. The data is baked offline by tools/osm_fetch.py + tools/osm_pack.py into assets/osm/<city>.bin
 * (Int16 records per 500 m tile) and assets/osm/<city>.json (tile index); see docs/osmcities/README.md.
 * Map data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
 *
 * Buildings are drawn with the shared facade shader (js/facade.js) in three layers:
 *   massing (500 m tiles, shown per 1 km block): real footprints, setbacks, roofs, bays, tanks, plant, cranes; streets on the ground,
 *   detail  (160 m cells round the camera, js/citydetail.js): cornices, fire escapes, awnings, balconies, roof gardens …
 *            added on top of the massing and sliding out of the walls, so nothing is swapped and nothing pops,
 *   far     (1 km blocks, a handful of corners per building).
 * One piece at a time is built in slices of a few milliseconds and handed to the graphics card in its own frame.
 * Collision: every decoded building sits in a 32 m cell hash; heightAt(x, z) tests the real footprints.
 *
 * Binary records (Uint16 words, coordinates Int16 decimetres from the tile centre, east / north):
 *   building: n, height dm, min_height dm, meta, colour565, levels | roofH << 8, roofColour565, then n × (e, n)
 *             meta = roofShape (3 bits) | material << 3 | kind << 6 | part << 10 | hasLevels << 11 | estimated << 12
 *   street:   n, cls | widthHalfMetres << 4, then n × (e, n)
 *   area:     n, type (1 park, 2 wood, 3 water, 4 square, 5 pitch, 6 sand, 7 cemetery), then n × (e, n) */
(function (RJ) {
  "use strict";
  const OSM = (RJ.osm = { cities: {}, files: {}, status: {}, ATTRIB: "Map data © OpenStreetMap contributors, ODbL" });
  const TAU = Math.PI * 2;
  // the downloaded cores (same as tools/osm_cities.py): [south, west, north, east]
  OSM.DEF = {
    nyc: { bboxes: [[40.698, -74.022, 40.768, -73.955], [40.680, -74.000, 40.698, -73.975], [40.698, -74.048, 40.735, -74.022]] },
    sf: { bboxes: [[37.772, -122.427, 37.811, -122.386]] },
    tokyo: { bboxes: [[35.652, 139.690, 35.697, 139.765]] },
    dubai: { bboxes: [[25.180, 55.250, 25.232, 55.300]] },
    rio: { bboxes: [[-22.985, -43.200, -22.900, -43.165]] },
    hk: { bboxes: [[22.272, 114.148, 22.305, 114.190]] },
    chicago: { bboxes: [[41.868, -87.645, 41.900, -87.612]] },
    tampa: { bboxes: [[27.936, -82.470, 27.962, -82.447]] }
  };
  OSM.covers = (id, lat, lon) => { const D = OSM.DEF[id]; return !!D && D.bboxes.some((b) => lat > b[0] && lat < b[2] && lon > b[1] && lon < b[3]); };
  OSM.enabled = () => !(RJ.settings && RJ.settings.osm === false) && !/[?&]osm=0/.test(location.search);

  /* ======================= loading ======================= */
  OSM.base = "assets/osm/";
  OSM.load = function (id) {
    if (OSM.files[id]) return Promise.resolve(OSM.files[id]);
    OSM.status[id] = "loading";
    const t0 = performance.now();
    const p = Promise.all([fetch(OSM.base + id + ".json").then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }),
      // hosts that won't serve .bin (the Claude app) get a base64 text copy: <city>.bin.b64.txt
      fetch(OSM.base + id + ".bin").then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); })
        .catch(() => fetch(OSM.base + id + ".bin.b64.txt").then((r) => { if (!r.ok) throw new Error(r.status); return r.text(); })
          .then((t) => { const b = atob(t.trim()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; }))])
      .then(([meta, buf]) => { OSM.status[id] = "ready"; const d = { meta, U: new Uint16Array(buf), I: new Int16Array(buf), bytes: buf.byteLength, ms: Math.round(performance.now() - t0) }; OSM.files[id] = d; return d; })
      .catch((e) => { OSM.status[id] = "failed"; console.warn("OSM data for " + id + " failed to load; keeping the procedural city", e); throw e; });
    OSM.files[id] = p;
    return p;
  };
  OSM.ready = (id) => OSM.status[id] === "ready";

  /* ======================= small geometry helpers ======================= */
  function hash(a, b) { let h = (a * 374761393 + b * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function rgb565(c) { return [((c >> 11) & 31) / 31, ((c >> 5) & 63) / 63, (c & 31) / 31]; }
  function area2(P) { let s = 0; for (let i = 0, n = P.length / 2; i < n; i++) { const j = (i + 1) % n; s += P[i * 2] * P[j * 2 + 1] - P[j * 2] * P[i * 2 + 1]; } return s / 2; }
  function inPoly(P, x, z) { let c = false; const n = P.length / 2; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = P[i * 2], zi = P[i * 2 + 1], xj = P[j * 2], zj = P[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
  /** Douglas–Peucker on a closed ring (flat [x, z, ...]); returns a new flat array (≥ 3 points or the input). */
  function simplify(P, tol) {
    const n = P.length / 2; if (n <= 4 || tol <= 0) return P;
    let far = 0, fd = -1; for (let i = 1; i < n; i++) { const d = (P[i * 2] - P[0]) ** 2 + (P[i * 2 + 1] - P[1]) ** 2; if (d > fd) { fd = d; far = i; } }
    const keep = new Uint8Array(n); keep[0] = keep[far] = 1;
    const st = [[0, far], [far, n]];
    while (st.length) {
      const [a, b] = st.pop(), ax = P[a * 2], az = P[a * 2 + 1], bi = b % n, bx = P[bi * 2], bz = P[bi * 2 + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1e-9;
      let best = -1, k = -1;
      for (let i = a + 1; i < b; i++) { const d = Math.abs((P[i * 2] - ax) * dz - (P[i * 2 + 1] - az) * dx) / L; if (d > best) { best = d; k = i; } }
      if (best > tol) { keep[k] = 1; st.push([a, k], [k, b]); }
    }
    const out = []; for (let i = 0; i < n; i++) if (keep[i]) out.push(P[i * 2], P[i * 2 + 1]);
    return out.length >= 6 ? out : P;
  }
  /** Ear clipping for a simple ring (flat [x, z, ...]); returns triangle index triples. Falls back to a fan. */
  function earcut(P) {
    const n = P.length / 2, out = [];
    if (n < 3) return out;
    if (n === 3) return [0, 1, 2];
    if (n === 4) return [0, 1, 2, 0, 2, 3];
    const V = []; for (let i = 0; i < n; i++) V.push(i);
    const ccw = area2(P) > 0;
    const cross = (a, b, c) => (P[b * 2] - P[a * 2]) * (P[c * 2 + 1] - P[a * 2 + 1]) - (P[b * 2 + 1] - P[a * 2 + 1]) * (P[c * 2] - P[a * 2]);
    const inTri = (a, b, c, p) => { const s = ccw ? 1 : -1; return cross(a, b, p) * s >= 0 && cross(b, c, p) * s >= 0 && cross(c, a, p) * s >= 0; };
    let guard = 0;
    while (V.length > 3 && guard++ < n * n) {
      let cut = false;
      for (let k = 0; k < V.length; k++) {
        const a = V[(k + V.length - 1) % V.length], b = V[k], c = V[(k + 1) % V.length];
        const cr = cross(a, b, c);
        if (ccw ? cr <= 0 : cr >= 0) continue;
        let ok = true;
        for (const p of V) { if (p === a || p === b || p === c) continue; if (inTri(a, b, c, p)) { ok = false; break; } }
        if (!ok) continue;
        out.push(a, b, c); V.splice(k, 1); cut = true; break;
      }
      if (!cut) break;
    }
    if (V.length === 3) out.push(V[0], V[1], V[2]);
    else for (let k = 1; k + 1 < V.length; k++) out.push(V[0], V[k], V[k + 1]);
    return out;
  }
  /** Ring scaled toward its centroid so its edges move in by about `inset` metres. */
  function shrink(P, cx, cz, inset) {
    const r = Math.sqrt(Math.abs(area2(P))) / 2, k = Math.max(0.35, 1 - inset / Math.max(r, 1));
    const out = new Array(P.length); for (let i = 0; i < P.length; i += 2) { out[i] = cx + (P[i] - cx) * k; out[i + 1] = cz + (P[i + 1] - cz) * k; } return out;
  }

  /* ======================= geometry buffer (facade-shader layout) ======================= */
  // growing typed arrays, kept and used again for the next piece: no garbage while flying over a city
  const POOL = [];
  class Buf {
    constructor() { this.cap_(16384); this.v = this.k = 0; this.ox = this.oz = 0; }
    cap_(n) {
      const g = (A, w, old) => { const a = new A(n * w); if (old) a.set(old); return a; };
      this.p = g(Float32Array, 3, this.p); this.n = g(Int8Array, 4, this.n); this.f = g(Float32Array, 4, this.f); this.b = g(Float32Array, 2, this.b); this.c = g(Uint8Array, 4, this.c); this.m = n;
      if (!this.i) this.i = new Uint32Array(n * 2);
    }
    static take(ox, oz) { const B = POOL.pop() || new Buf(); B.v = B.k = 0; B.ox = ox; B.oz = oz; return B; }
    free() { if (POOL.length < 3) POOL.push(this); }
    vert(x, y, z, nx, ny, nz, f0, f1, f2, f3, seed, code, col, k) {
      const v = this.v++; if (v >= this.m) this.cap_(this.m * 2);
      let o = v * 3; this.p[o] = x - this.ox; this.p[o + 1] = y; this.p[o + 2] = z - this.oz; o = v * 4;
      this.n[o] = nx * 127; this.n[o + 1] = ny * 127; this.n[o + 2] = nz * 127; this.f[o] = f0; this.f[o + 1] = f1; this.f[o + 2] = f2; this.f[o + 3] = f3;
      if (col) { this.c[o] = Math.min(255, col[0] * 255); this.c[o + 1] = Math.min(255, col[1] * 255); this.c[o + 2] = Math.min(255, col[2] * 255); this.c[o + 3] = (1 - k) * 255; } else { this.c[o] = this.c[o + 1] = this.c[o + 2] = 0; this.c[o + 3] = 255; }
      this.b[v * 2] = seed; this.b[v * 2 + 1] = code; return v;
    }
    tri3(a, b, c) { if (this.k + 3 > this.i.length) { const j = new Uint32Array(this.i.length * 2); j.set(this.i); this.i = j; } this.i[this.k++] = a; this.i[this.k++] = b; this.i[this.k++] = c; }
    /** A wall from (x0, z0) to (x1, z1), y0 → y1; v measured from vb (street), u from u0 along a front of length fw. */
    wall(x0, z0, x1, z1, y0, y1, vb, u0, top, seed, code, col, k, fw) {
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.05 || y1 - y0 < 0.02) return;
      const nx = -dz / L, nz = dx / L, a = y0 - vb, b = y1 - vb; fw = Math.max(fw || L, 1);
      const v0 = this.vert(x0, y0, z0, nx, 0, nz, u0, a, fw, top, seed, code, col, k);
      this.vert(x1, y0, z1, nx, 0, nz, u0 + L, a, fw, top, seed, code, col, k);
      this.vert(x1, y1, z1, nx, 0, nz, u0 + L, b, fw, top, seed, code, col, k);
      this.vert(x0, y1, z0, nx, 0, nz, u0, b, fw, top, seed, code, col, k);
      this.tri3(v0, v0 + 1, v0 + 2); this.tri3(v0, v0 + 2, v0 + 3);
    }
    /** Flat polygon at height y facing up (ring flat [x, z], any winding). */
    cap(P, y, seed, code, col, k, ox, oz, tri) {
      const T = tri || earcut(P), v0 = this.v, n = P.length / 2;
      for (let i = 0; i < n; i++) this.vert(P[i * 2], y, P[i * 2 + 1], 0, 1, 0, P[i * 2] - (ox || 0), P[i * 2 + 1] - (oz || 0), -1, 4, seed, code, col, k);
      const up = area2(P) < 0; // in x/z a clockwise ring (seen from +y) is counter-clockwise for three's front faces
      for (let t = 0; t < T.length; t += 3) { if (up) this.tri3(v0 + T[t], v0 + T[t + 1], v0 + T[t + 2]); else this.tri3(v0 + T[t], v0 + T[t + 2], v0 + T[t + 1]); }
    }
    tri(a, b, c, seed, code, col) { // a sloped triangle (roof planes), flat normal
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
      let A = a, B = b, C = c; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; B = c; C = b; }
      const v0 = this.v;
      for (const q of [A, B, C]) this.vert(q[0], q[1], q[2], nx, ny, nz, q[0], q[2], 4, 4, seed, code, col, 1);
      this.tri3(v0, v0 + 1, v0 + 2);
    }
    box(x, y, z, w, h, d, ry, seed, code, col, k) { // a rotated box (rooftop plant), walls + lid
      const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2, P = this.q8 || (this.q8 = new Array(8)); let o = 0; if (k == null) k = 1;
      for (let i = 0; i < 4; i++) { const a = i === 0 || i === 3 ? -hw : hw, b = i < 2 ? -hd : hd; P[o++] = x + a * c + b * s; P[o++] = z - a * s + b * c; }
      for (let i = 0; i < 4; i++) { const j = (i + 1) & 3; this.wall(P[j * 2], P[j * 2 + 1], P[i * 2], P[i * 2 + 1], y, y + h, y, 0, h, seed, code, col, k); }
      this.cap(P, y + h, seed, code > 80000 ? code : 90000, code > 80000 ? col : [0.4, 0.4, 0.4], 1);
    }
    cyl(x, y, z, r, h, seg, seed, code, col, cone) {
      let u = 0;
      for (let k = 0; k < seg; k++) {
        const a0 = (k / seg) * TAU, a1 = ((k + 1) / seg) * TAU;
        const x0 = x + Math.cos(a0) * r, z0 = z + Math.sin(a0) * r, x1 = x + Math.cos(a1) * r, z1 = z + Math.sin(a1) * r;
        this.wall(x1, z1, x0, z0, y, y + h, y, u, h, seed, code, col, 1); u += r * TAU / seg;
        if (cone) this.tri([x0, y + h, z0], [x1, y + h, z1], [x, y + h + cone, z], seed, code, col);
      }
    }
    /** The finished geometry, one attribute per slice. */
    *geometryGen() {
      if (!this.v) return null;
      const g = new THREE.BufferGeometry(), n = this.v, A = (nm, a, w, nz) => g.setAttribute(nm, new THREE.BufferAttribute(a.slice(0, n * w), w, !!nz));
      A("position", this.p, 3); yield; A("normal", this.n, 4, 1); A("aB", this.b, 2); yield; A("aF", this.f, 4); yield; A("aC", this.c, 4, 1);
      const I = this.i.subarray(0, this.k); g.setIndex(new THREE.BufferAttribute(n > 65535 ? I.slice() : new Uint16Array(I), 1)); yield;
      g.computeBoundingSphere(); return g;
    }
  }
  /** A flat ring cut to a rectangle [x0, y0, x1, y1]. */
  function clip(P, b) {
    for (let k = 0; k < 4 && P.length; k++) { const ax = k & 1, lim = b[k], sg = k < 2 ? 1 : -1, Q = [], n = P.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = (P[i * 2 + ax] - lim) * sg, c = (P[j * 2 + ax] - lim) * sg; if (a >= 0) Q.push(P[i * 2], P[i * 2 + 1]); if (a < 0 !== c < 0) { const t = a / (a - c); Q.push(P[i * 2] + (P[j * 2] - P[i * 2]) * t, P[i * 2 + 1] + (P[j * 2 + 1] - P[i * 2 + 1]) * t); } } P = Q; } return P;
  }
  OSM.Buf = Buf; OSM.geo = { hash, area2, inPoly, simplify, earcut, shrink, clip };

  /* ======================= looks: facade families per city, district and height ======================= */
  const FLOOR = RJ.facade.FLOOR, BAY = RJ.facade.BAY;
  // family list, see js/facade.js. mix(r, family, weight, family, weight …)
  const mix = (r, ...a) => { let t = 0; for (let i = 1; i < a.length; i += 2) t += a[i]; r *= t; for (let i = 0; i < a.length; i += 2) { r -= a[i + 1]; if (r <= 0) return a[i]; } return a[0]; };
  const LOOK = {
    nyc: { pitched: 0, roofC: [0.32, 0.31, 0.3], pick(b, r, z) {
      const row = b.kind === 1 || (b.area < 260 && b.h < 18), mid = z === "midtown" || z === "eastmid";
      if (b.h >= 150) return mid ? mix(r, 0, 28, 12, 16, 3, 18, 20, 7, 4, 22, 18, 9) : z === "fidi" ? mix(r, 4, 26, 16, 12, 0, 28, 3, 20, 20, 8, 12, 6) : mix(r, 0, 46, 12, 28, 11, 18, 3, 8);
      if (b.h >= 60) return mid ? mix(r, 1, 24, 16, 16, 3, 18, 0, 14, 4, 12, 18, 9, 12, 7) : z === "fidi" ? mix(r, 16, 30, 4, 24, 1, 12, 3, 20, 0, 14) : z === "ues" || z === "uws" ? mix(r, 1, 58, 11, 24, 16, 18) : mix(r, 1, 40, 11, 22, 0, 16, 3, 14, 17, 8);
      if (b.h >= 24) return z === "soho" ? mix(r, 5, 72, 1, 14, 16, 14) : z === "midlow" ? mix(r, 1, 30, 5, 26, 16, 18, 17, 8, 6, 10, 3, 8) : z === "les" || z === "village" ? mix(r, 6, 58, 1, 26, 5, 8, 0, 8) : mix(r, 1, 40, 6, 24, 16, 14, 3, 10, 11, 12);
      if (z === "soho") return mix(r, 5, 60, 6, 40);
      return row ? mix(r, 2, 66, 6, 34) : mix(r, 6, 48, 1, 26, 5, 14, 3, 6, 15, 6); } },
    sf: { pitched: 0.1, roofC: [0.45, 0.42, 0.4], tint: [[0.95, 0.93, 0.88], [0.92, 0.86, 0.78], [0.84, 0.88, 0.9], [0.95, 0.9, 0.82], [0.88, 0.8, 0.86], [0.8, 0.86, 0.8]], tintK: 0.3, pick(b, r) {
      if (b.h >= 100) return mix(r, 0, 32, 3, 18, 7, 12, 20, 6, 12, 16, 18, 8, 11, 8);
      if (b.h >= 30) return mix(r, 1, 24, 16, 22, 3, 18, 7, 12, 11, 10, 0, 10, 17, 6);
      return b.area > 900 ? mix(r, 1, 30, 16, 20, 6, 20, 7, 20, 14, 10) : mix(r, 14, 68, 1, 12, 16, 8, 6, 12); } },
    tokyo: { pitched: 0.35, roofC: [0.36, 0.38, 0.42], tint: [[0.9, 0.9, 0.88], [0.78, 0.78, 0.76], [0.86, 0.84, 0.8], [0.7, 0.72, 0.74], [0.94, 0.94, 0.92]], tintK: 0.3, fl: 3.3, pick(b, r) {
      if (b.h >= 100) return mix(r, 0, 34, 3, 20, 11, 18, 12, 18, 18, 10);
      if (b.h >= 25) return mix(r, 15, 40, 3, 18, 7, 14, 11, 18, 0, 10);
      return b.area < 180 ? mix(r, 15, 52, 11, 20, 7, 28) : mix(r, 15, 46, 7, 20, 11, 14, 3, 20); } },
    dubai: { pitched: 0, roofC: [0.75, 0.7, 0.62], tint: [[0.92, 0.86, 0.74], [0.96, 0.94, 0.9], [0.86, 0.78, 0.64], [0.9, 0.9, 0.88]], tintK: 0.35, pick(b, r) {
      if (b.h >= 100) return mix(r, 0, 34, 12, 26, 11, 22, 13, 12, 20, 6);
      if (b.h >= 20) return mix(r, 11, 34, 13, 26, 0, 18, 7, 14, 12, 8);
      return mix(r, 13, 58, 7, 18, 19, 24); } },
    rio: { pitched: 0.4, roofC: [0.62, 0.34, 0.24], tint: [[0.96, 0.95, 0.92], [0.92, 0.88, 0.78], [0.86, 0.9, 0.92], [0.95, 0.88, 0.8], [0.8, 0.82, 0.8]], tintK: 0.3, pick(b, r) {
      if (b.h >= 60) return mix(r, 11, 34, 0, 22, 18, 24, 3, 20);
      if (b.h >= 20) return mix(r, 11, 40, 19, 24, 7, 16, 18, 14, 16, 6);
      return mix(r, 19, 76, 16, 10, 7, 14); } },
    hk: { pitched: 0.1, roofC: [0.5, 0.5, 0.5], tint: [[0.9, 0.9, 0.88], [0.82, 0.84, 0.86], [0.92, 0.88, 0.82], [0.76, 0.8, 0.8]], tintK: 0.3, pick(b, r) {
      if (b.h >= 120) return mix(r, 0, 34, 11, 34, 12, 16, 3, 10, 20, 6);
      if (b.h >= 30) return mix(r, 11, 52, 7, 18, 15, 20, 3, 10);
      return mix(r, 15, 60, 7, 16, 16, 10, 19, 14); } },
    chicago: { pitched: 0.2, roofC: [0.34, 0.33, 0.32], pick(b, r) {
      if (b.h >= 150) return mix(r, 0, 30, 3, 20, 4, 18, 20, 14, 12, 10, 18, 8);
      if (b.h >= 50) return mix(r, 17, 30, 16, 16, 1, 18, 3, 14, 4, 10, 0, 12);
      if (b.kind === 1) return mix(r, 2, 40, 6, 60);
      return mix(r, 17, 32, 6, 30, 1, 20, 16, 10, 5, 8); } },
    tampa: { pitched: 0.5, roofC: [0.45, 0.42, 0.38], tint: [[0.95, 0.93, 0.88], [0.9, 0.84, 0.74], [0.86, 0.88, 0.86]], tintK: 0.3, pick(b, r) {
      if (b.h >= 60) return mix(r, 0, 38, 3, 18, 12, 18, 11, 16, 18, 10);
      if (b.h >= 20) return mix(r, 3, 18, 7, 18, 11, 30, 0, 18, 18, 16);
      return mix(r, 19, 44, 1, 18, 6, 14, 7, 14, 3, 10); } }
  };
  const MATSTYLE = (m, b, r) => m === 1 ? mix(r, 0, 60, 12, 26, 20, b.h > 120 ? 14 : 0) : m === 2 ? (b.h < 22 ? (r < 0.5 ? 2 : 6) : 1) : m === 3 ? (b.h > 100 ? 4 : r < 0.5 ? 16 : 1) : m === 4 ? mix(r, 7, 40, 18, 35, 3, 25) : m === 5 ? 3 : -1;
  const MASON = [0, 1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 1, 0, 0, 0]; OSM.MASON = MASON;
  const WOOD = [[0.42, 0.31, 0.21], [0.5, 0.44, 0.37], [0.36, 0.27, 0.19], [0.55, 0.5, 0.45]];

  /** Now and then one city is asked whether it is far enough away to sleep (its own update may already have stopped). */
  let dz = 0; function doze(cam) { if ((dz & 7) === 0) { const N = RJ.facade.U && RJ.facade.U.uNight ? RJ.facade.U.uNight.value : RJ.cityKit ? RJ.cityKit.NIGHT.value : 0; if (OSM.farLights) OSM.farLights.opacity = 0.85 * N; for (const id in OSM.cities) { const C = OSM.cities[id]; if (C.farPt) C.farPt.visible = N > 0.04; } } for (const id in OSM.cities) { const C = OSM.cities[id]; if (C.skyJob && C.reach && C.reach(cam) > 32000) { C.skyJob(); break; } } if ((++dz & 63) !== 0) return; const L = Object.values(OSM.cities), C = L[(dz >> 6) % L.length]; if (C && !C.asleep && C.reach && C.reach(cam) > 32000) C.sleep(); }

  /* ======================= a city ======================= */
  /**
   * opts: { toWorld(e, n) → [x, z], toLocal(x, z) → [e, n], ground(x, z) → y, drop(b) → true to leave a building out
   *         (b: {cx, cz, x0, x1, z0, z1, h, P}), group, look, steep (metres of slope allowed across a footprint),
   *         nearLayer }
   */
  OSM.city = function (id, data, opts) {
    const C = { id, data, opts, blocks: new Map(), tiles: new Map(), hash: new Map(), cells: new Map(), decks: [], look: null, job: null, ready: true, stats: { decoded: 0, buildings: 0, dropped: 0, built: 0, maxSliceMs: 0, tris: 0 } };
    // opts.extra: tiles laid out by the game around the real map (js/cityedge.js), written in the same form
    const X = opts.extra || null, M = X ? Object.assign({}, data.meta, { tiles: Object.assign({}, data.meta.tiles) }) : data.meta, TILE = M.tile, U = data.U, I = data.I;
    if (X) { for (const [key, t] of X.tiles) { const e = M.tiles[key]; M.tiles[key] = e ? [e[0], e[1], e[2], e[3], e[4], e[5], Math.max(e[6], t.h)] : [0, 0, 0, 0, 0, 0, t.h]; } C.data = Object.assign({}, data, { meta: M }); }
    const look = LOOK[opts.look || id] || LOOK.nyc;
    const CELL = 32, hk = (i, j) => i * 73856093 ^ j * 19349663;
    const mat = (C.mat = opts.mat || OSM.facadeMat());
    C.look = look; C.CELL = 160;
    const grp = (C.group = new THREE.Group()); grp.name = "osm-" + id;
    (opts.group || RJ.world.scene).add(grp);
    OSM.cities[id] = C;

    /* ---------- decoding (lazy, per 500 m tile) ---------- */
    /** Decode one tile at once (collision queries). */
    function decode(key) {
      const T = C.tiles.get(key); if (T) return T;
      const g = decodeGen(key); let r = g.next(); while (!r.done) r = g.next();
      return r.value;
    }
    C.decode = decode; C.decodeGen = decodeGen; // (C.onMesh, C.after: hooks of the meteor, js/meteor.js)
    /** Decode one tile a slice at a time (the block builder yields every few dozen buildings). */
    function* decodeGen(key) {
      let T = C.tiles.get(key);
      if (T) return T;
      const ent = M.tiles[key];
      T = { key, B: [], R: [], A: [] };
      if (!ent) { C.tiles.set(key, T); return T; }
      const [ti, tj] = key.split(",").map(Number), oe = (ti + 0.5) * TILE, on = (tj + 0.5) * TILE;
      let o = ent[0];
      for (let k = 0; k < ent[1]; k++) {
        const n = U[o], h = U[o + 1] / 10, mh0 = U[o + 2] / 10, mh = mh0 < h ? mh0 : 0, meta = U[o + 3], col = U[o + 4], lvrh = U[o + 5], rcol = U[o + 6];
        o += 7;
        const P = new Array(n * 2);
        let cx = 0, cz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let v = 0; v < n; v++) {
          const [x, z] = opts.toWorld(oe + I[o + v * 2] / 10, on + I[o + v * 2 + 1] / 10);
          P[v * 2] = x; P[v * 2 + 1] = z; cx += x; cz += z;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
        }
        o += n * 2;
        cx /= n; cz /= n;
        const b = { P, cx, cz, x0, x1, z0, z1, h, mh, roof: meta & 7, mat: (meta >> 3) & 7, kind: (meta >> 6) & 15, part: !!(meta & 1024), est: !!(meta & 4096),
          lv: lvrh & 255, rh: lvrh >> 8, col: col ? rgb565(col) : null, rcol: rcol ? rgb565(rcol) : null, area: Math.abs(area2(P)), seed: Math.floor(hash(ti * 7919 + k, tj * 104729 + 17) * 9973) };
        if (stand(b, opts.drop)) T.B.push(b);
        if ((k & 47) === 47) yield;
      }
      o = ent[2];
      for (let k = 0; k < ent[3]; k++) {
        const n = U[o], cw = U[o + 1]; o += 2;
        const P = new Array(n * 2);
        for (let v = 0; v < n; v++) { const [x, z] = opts.toWorld(oe + I[o + v * 2] / 10, on + I[o + v * 2 + 1] / 10); P[v * 2] = x; P[v * 2 + 1] = z; }
        o += n * 2;
        if (opts.dropRoad && opts.dropRoad(P)) continue;
        T.R.push({ P, cls: cw & 15, w: (cw >> 4) / 2 });
      }
      o = ent[4];
      for (let k = 0; k < ent[5]; k++) {
        const n = U[o], ty = U[o + 1]; o += 2;
        let P = new Array(n * 2);
        if (opts.clip) { for (let v = 0; v < n; v++) { P[v * 2] = oe + I[o + v * 2] / 10; P[v * 2 + 1] = on + I[o + v * 2 + 1] / 10; } P = clip(P, opts.clip); } // bays and rivers end where the real map ends
        if (P.length > 5) for (let v = 0; v < P.length / 2; v++) { const [x, z] = opts.clip ? opts.toWorld(P[v * 2], P[v * 2 + 1]) : opts.toWorld(oe + I[o + v * 2] / 10, on + I[o + v * 2 + 1] / 10); P[v * 2] = x; P[v * 2 + 1] = z; }
        o += n * 2; if (P.length < 6) continue;
        let Q = P; for (let tol = 2; Q.length > 160 && tol < 64; tol *= 2) Q = simplify(P, tol); // keeps ear clipping cheap
        // parks and squares that run out over the game's water (piers, river parks) stay off it
        if (opts.water) { let wet = 0; const nq = Q.length / 2; for (let v = 0; v < nq; v++) if (opts.water(Q[v * 2], Q[v * 2 + 1])) wet++; if (wet > nq * 0.15) continue; }
        if (opts.skipArea) { let ax = 0, az = 0; for (let v = 0; v < Q.length; v += 2) { ax += Q[v]; az += Q[v + 1]; } if (opts.skipArea(ax * 2 / Q.length, az * 2 / Q.length)) continue; }
        T.A.push({ P: Q, ty });
      }
      if (X) yield* X.fill(key, T, (b) => { if (!stand(b, opts.dropExtra)) return false; T.B.push(b); return true; });
      if (C.tiles.has(key)) return C.tiles.get(key); // decoded meanwhile by a collision query
      C.tiles.set(key, T);
      // collision hash, and the 160 m cells of the close-up layer
      for (const b of T.B) {
        const ck = Math.floor(b.cx / C.CELL) + "," + Math.floor(b.cz / C.CELL); let ce = C.cells.get(ck); if (!ce) C.cells.set(ck, (ce = { i: Math.floor(b.cx / C.CELL), j: Math.floor(b.cz / C.CELL), B: [], mesh: null, n: 0 })); ce.B.push(b);
        for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
          const kk = hk(i, j); let a = C.hash.get(kk); if (!a) C.hash.set(kk, (a = [])); a.push(b);
        }
      }
      C.stats.decoded++; C.stats.buildings += T.B.length;
      return T;
    }
    /** Put a building on the ground: on its lowest corner (buildings step into slopes); too steep or under water → left out. */
    function stand(b, drop) {
      const P = b.P, n = P.length / 2; let g0 = opts.ground(b.cx, b.cz), g1 = g0;
      for (let v = 0; v < n; v += Math.max(1, Math.floor(n / 6))) { const y = opts.ground(P[v * 2], P[v * 2 + 1]); if (y < g0) g0 = y; if (y > g1) g1 = y; }
      b.base = g0; if (!(g0 > -1e8) || g1 - g0 > (opts.steep || 30) || (drop && drop(b))) { C.stats.dropped++; return false; }
      b.top = g0 + b.h; styleOf(b); return true;
    }
    function styleOf(b) {
      const r = hash(b.seed, 77), r2 = hash(b.seed, 91);
      let s = b.fs != null ? b.fs : MATSTYLE(b.mat, b, r);
      if (s < 0) s = look.pick(b, r, opts.zone ? opts.zone(b) : "");
      b.style = s;
      let fl = b.lv > 0 ? (b.h - b.rh - (s === 0 ? 0 : 4.6)) / Math.max(1, b.lv - (s === 0 ? 0 : 1)) : FLOOR[s];
      fl = Math.min(5.5, Math.max(2.7, fl || FLOOR[s]));
      const bay = Math.min(9.9, Math.max(1.2, BAY[s] * (0.85 + r2 * 0.35)));
      b.code = s * 10000 + Math.round(fl * 10) * 100 + Math.round(bay * 10);
      if (b.col) { b.tc = b.col; b.tk = 0.75; }
      else if (look.tint && s !== 0 && s !== 12 && s !== 20 && s !== 14) { b.tc = look.tint[Math.floor(r2 * look.tint.length)]; b.tk = look.tintK; }
      if (!b.roof && look.pitched && !b.part && b.h < 16 && b.area < 400 && b.P.length <= 12 && hash(b.seed, 5) < look.pitched) { b.roof = b.P.length === 8 ? 2 : 3; b.rh = Math.min(4, 0.3 * Math.sqrt(b.area)); }
      if (b.roof && b.rh <= 0) b.rh = Math.min(5, 0.3 * Math.sqrt(b.area));
      if (b.rh > b.h - b.mh - 2) b.rh = Math.max(0, (b.h - b.mh) * 0.4);
    }
    /* ---------- collision ---------- */
    // force: decode missing tiles now (route checks). Otherwise only what streaming has decoded counts: everything
    // within the far range of the player is, so far-away queries (AI traffic) never stall a frame decoding tiles.
    C.heightAt = function (x, z, force) {
      const [e, n] = opts.toLocal(x, z), ti = Math.floor(e / TILE), tj = Math.floor(n / TILE);
      if (force && !C.tiles.has(ti + "," + tj)) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) if (M.tiles[(ti + a) + "," + (tj + c)]) decode((ti + a) + "," + (tj + c));
      const L = C.hash.get(hk(Math.floor(x / CELL), Math.floor(z / CELL)));
      let h = -Infinity;
      if (L) for (const b of L) if (b.top > h && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1 && inPoly(b.P, x, z)) h = b.top;
      return h;
    };
    /** Is (x, z) inside (or within pad metres of) a building? (decoded tiles only) */
    C.inside = function (x, z, pad) {
      const L = C.hash.get(hk(Math.floor(x / CELL), Math.floor(z / CELL)));
      if (!L) return false;
      pad = pad || 0;
      for (const b of L) if (x >= b.x0 - pad && x <= b.x1 + pad && z >= b.z0 - pad && z <= b.z1 + pad && (pad ? true : inPoly(b.P, x, z))) return true;
      return false;
    };
    /** Lift route gates out of buildings: each point gets ≥ clear metres over whatever stands within r of it. */
    C.clearPoints = function (pts, r, clear) {
      let moved = 0;
      for (const p of pts) {
        let top = -Infinity;
        for (let a = 0; a < 9; a++) { const ang = a / 8 * TAU, rr = a === 8 ? 0 : r; top = Math.max(top, C.heightAt(p.x + Math.cos(ang) * rr, p.z + Math.sin(ang) * rr, true)); }
        if (top > p.y - clear) { p.y = top + clear; moved++; }
      }
      return moved;
    };

    /* ---------- blocks (1 km = 2 × 2 tiles) ---------- */
    for (const key in M.tiles) {
      const [ti, tj] = key.split(",").map(Number), bi = Math.floor(ti / 2), bj = Math.floor(tj / 2), bk = bi + "," + bj;
      let B = C.blocks.get(bk);
      if (!B) {
        const [x, z] = opts.toWorld((bi + 0.5) * TILE * 2, (bj + 0.5) * TILE * 2);
        // mid: per tile { low, tall, road }; far: one mesh; rf: the roads seen from far away
        C.blocks.set(bk, (B = { key: bk, x, z, tiles: [], hmax: 0, lod: -1, want: 3, de: 1e9, mid: [], far: null, rf: null }));
      }
      const [tx, tz] = opts.toWorld((ti + 0.5) * TILE, (tj + 0.5) * TILE);
      B.tiles.push({ key, x: tx, z: tz }); B.mid.push(null); B.hmax = Math.max(B.hmax, M.tiles[key][6]);
    }

    /* ---------- massing ---------- */
    /** How high the neighbour stands against a wall at (x, z): the wall below that is never seen. */
    function against(b, x, z) {
      const L = C.hash.get(hk(Math.floor(x / CELL), Math.floor(z / CELL))); let h = -1e9;
      if (L) for (const q of L) if (q !== b && q.top > h && q.mh < 4 && x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1 && inPoly(q.P, x, z)) h = q.top - (q.roof ? q.rh : 0);
      return h;
    }
    C.against = against;
    /** The clockwise ring of a building (walls face out), corners closer than tol dropped. */
    function ring(b, tol) {
      let P = simplify(b.P, tol);
      if (area2(P) > 0) { const Q = []; for (let i = P.length - 2; i >= 0; i -= 2) Q.push(P[i], P[i + 1]); P = Q; }
      return P;
    }
    C.ring = ring;
    /** The stacked volumes of a building: [ring, from, to] each; towers mapped as one block get rule-based setbacks. */
    C.tiersOf = function (b, P) {
      const y0 = b.base + b.mh - (b.mh > 0 ? 0 : 1.5), yTop = b.base + b.h - (b.roof && b.rh > 0.5 ? b.rh : 0);
      if (!b.part && !(b.roof && b.rh > 0.5) && b.h > 90 && b.area > 500 && hash(b.seed, 13) < (b.style === 4 ? 0.95 : b.style === 11 ? 0.2 : 0.55)) {
        const s1 = 0.62 + hash(b.seed, 3) * 0.15, s2 = 0.86 + hash(b.seed, 4) * 0.07, r = Math.sqrt(b.area);
        return [[P, y0, b.base + b.h * s1], [shrink(P, b.cx, b.cz, Math.min(6, r * 0.09)), b.base + b.h * s1 - 0.02, b.base + b.h * s2], [shrink(P, b.cx, b.cz, Math.min(11, r * 0.18)), b.base + b.h * s2 - 0.02, yTop]];
      }
      return [[P, y0, yTop]];
    };
    C.parapetOf = (b) => (b.roof && b.rh > 0.5) || b.h < 6 ? 0 : b.h > 40 ? 1.2 : 0.9;
    /** Split a ring into fronts: a curved wall counts as one, so its windows run on. Calls fn(i, j, u0, length of the front). */
    const RUN = [];
    function fronts(Q, fn) {
      const n = Q.length / 2; RUN.length = 0; let s0 = 0;
      const dir = (i) => { const j = (i + 1) % n; return Math.atan2(Q[j * 2 + 1] - Q[i * 2 + 1], Q[j * 2] - Q[i * 2]); }, turn = (i) => { let d = Math.abs(dir(i) - dir((i + n - 1) % n)); if (d > Math.PI) d = TAU - d; return d > 0.42; };
      while (s0 < n && !turn(s0)) s0++; if (s0 === n) s0 = 0;
      for (let k = 0; k < n;) {
        let e = k + 1, L = 0; while (e < n && !turn((s0 + e) % n)) e++;
        for (let q = k; q < e; q++) { const i = (s0 + q) % n, j = (i + 1) % n; L += Math.hypot(Q[j * 2] - Q[i * 2], Q[j * 2 + 1] - Q[i * 2 + 1]); }
        let u = 0; for (let q = k; q < e; q++) { const i = (s0 + q) % n, j = (i + 1) % n; fn(i, j, u, L); u += Math.hypot(Q[j * 2] - Q[i * 2], Q[j * 2 + 1] - Q[i * 2 + 1]); }
        k = e;
      }
    }
    C.fronts = fronts;
    const PCODE = (b) => 210000 + Math.round((b.code % 10000));
    function addBuilding(fb, b, far) {
      let P = ring(b, far ? 4 : 0.35); if (far && P.length > 16) P = simplify(P, 10);
      const vb = b.base, roofed = b.roof && b.rh > 0.5, tk = b.tc ? b.tk : 0, tc = b.tc, tiers = C.tiersOf(b, P), parapet = far ? 0 : C.parapetOf(b), yTop = tiers[tiers.length - 1][2], mason = MASON[b.style] && b.h < 90;
      for (let t = 0; t < tiers.length; t++) {
        const [Q, ya, yb] = tiers[t], last = t === tiers.length - 1, y1 = yb + (last ? parapet : 0), top = y1 - vb;
        fronts(Q, (i, j, u, L) => {
          const ax = Q[i * 2], az = Q[i * 2 + 1], bx = Q[j * 2], bz = Q[j * 2 + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) return;
          let y = ya, code = b.code;
          if (!t && !b.mh) { // hidden behind the neighbour? above it, old buildings show a bare party wall
            const nx = -(bz - az) / l * 0.8, nz = (bx - ax) / l * 0.8, mx = (ax + bx) / 2 + nx, mz = (az + bz) / 2 + nz; let h = against(b, mx, mz);
            if (h > b.base + 2) { if (l > 5) h = Math.min(h, against(b, ax + (bx - ax) * 0.12 + nx, az + (bz - az) * 0.12 + nz), against(b, ax + (bx - ax) * 0.88 + nx, az + (bz - az) * 0.88 + nz)); if (h > y1 - 0.3) return; if (h > b.base + 2) { y = h - 0.6; if (mason && b.h < 42 && y1 - y < 12) code = PCODE(b); } }
          }
          fb.wall(ax, az, bx, bz, y, y1, vb, u, top, b.seed, code, tc, tk, L);
          // San Francisco's bay windows: a projecting box on every house front
          if (!far && b.style === 14 && code === b.code && L > 4.5 && b.h > 7 && l > L * 0.9) {
            const nb = Math.max(1, Math.round(L / ((b.code % 100) / 10))), bw = L / nb, dx = (bx - ax) / l, dz = (bz - az) / l, d = 0.95, g = 3.6;
            for (let k = 0; k + 2 < nb + 1; k += 3) { const w = bw * 1.7, c0 = (k + 1.5) * bw - w / 2 + (nb < 3 ? -bw * 0.5 : 0); if (c0 < 0.2 || c0 + w > L - 0.2) continue; const px = ax + dx * c0, pz = az + dz * c0, qx = px + dx * w, qz = pz + dz * w, ox = -dz * d, oz = dx * d, e = 0.5, yy = vb + g, y2 = y1 - 0.75;
              const p1x = px + dx * e + ox, p1z = pz + dz * e + oz, q1x = qx - dx * e + ox, q1z = qz - dz * e + oz;
              fb.wall(px, pz, p1x, p1z, yy, y2, vb, 0.1, top, b.seed, b.code, tc, tk, 1.3); fb.wall(p1x, p1z, q1x, q1z, yy, y2, vb, 0, top, b.seed, b.code, tc, tk); fb.wall(q1x, q1z, qx, qz, yy, y2, vb, 0.1, top, b.seed, b.code, tc, tk, 1.3);
              fb.cap([px, pz, p1x, p1z, q1x, q1z, qx, qz], y2, b.seed, 90000, [0.5, 0.5, 0.48], 1); }
          }
        });
        if (!roofed || !last) fb.cap(Q, yb, b.seed, b.code, null, 0, 0, 0);
      }
      if (roofed) addRoof(fb, P, b, yTop); else rooftop(fb, tiers[tiers.length - 1][0], b, yTop, far);
      if (!far && b.h > 80 && !b.part && hash(b.seed, 61) < 0.12) skybridge(fb, b);
      C.stats.built++;
    }
    /** A glazed bridge to the next tower, now and then; you can fly under it. */
    function skybridge(fb, b) {
      if (b.bridge != null) { if (!b.bridge) return; } else {
        b.bridge = 0;
        for (let i = -2; i <= 2 && !b.bridge; i++) for (let j = -2; j <= 2 && !b.bridge; j++) { const L = C.hash.get(hk(Math.floor(b.cx / CELL) + i, Math.floor(b.cz / CELL) + j)); if (L) for (const q of L) if (q !== b && !q.bridge && q.h > 80 && !q.part) { const d = Math.hypot(q.cx - b.cx, q.cz - b.cz), gap = d - (Math.sqrt(q.area) + Math.sqrt(b.area)) * 0.5; if (gap > 8 && gap < 34) { b.bridge = { q, y: b.base + Math.min(b.h, q.h) * (0.3 + 0.25 * hash(b.seed, 62)) }; break; } } }
        if (!b.bridge) return; const q = b.bridge.q; C.decks.push({ x: (q.cx + b.cx) / 2, z: (q.cz + b.cz) / 2, dx: q.cx - b.cx, dz: q.cz - b.cz, y0: b.bridge.y, y1: b.bridge.y + 4.6 });
      }
      const q = b.bridge.q, dx = q.cx - b.cx, dz = q.cz - b.cz, L = Math.hypot(dx, dz), nx = -dz / L * 2.4, nz = dx / L * 2.4, y = b.bridge.y, code = 3215;
      fb.wall(b.cx + nx, b.cz + nz, q.cx + nx, q.cz + nz, y, y + 4.6, y - 0.6, 0, 6, b.seed, code, null, 0); fb.wall(q.cx - nx, q.cz - nz, b.cx - nx, b.cz - nz, y, y + 4.6, y - 0.6, 0, 6, b.seed, code, null, 0);
      const c = [b.cx + nx, b.cz + nz, q.cx + nx, q.cz + nz, q.cx - nx, q.cz - nz, b.cx - nx, b.cz - nz]; fb.cap(c, y + 4.6, b.seed, 90000, [0.55, 0.56, 0.58], 1);
      const v = fb.v; for (let k = 0; k < 4; k++) fb.vert(c[k * 2], y, c[k * 2 + 1], 0, -1, 0, 0, 0, 5, 5, b.seed, 90000, [0.4, 0.4, 0.42], 1); fb.tri3(v, v + 1, v + 2); fb.tri3(v, v + 2, v + 3); fb.tri3(v, v + 2, v + 1); fb.tri3(v, v + 3, v + 2);
    }
    function addRoof(fb, P, b, y) {
      const rc = b.rcol || look.roofC, n = P.length / 2, H = b.rh, seed = b.seed, code = 90000;
      if (n === 4 && (b.roof === 1 || b.roof === 2)) {
        // ridge along the long axis
        const e0 = Math.hypot(P[2] - P[0], P[3] - P[1]), e1 = Math.hypot(P[4] - P[2], P[5] - P[3]);
        const s = e0 >= e1 ? 0 : 1, A = (k) => [P[((k + s) % 4) * 2], P[((k + s) % 4) * 2 + 1]];
        const a = A(0), bb = A(1), c = A(2), d = A(3);
        const m1 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], m2 = [(bb[0] + c[0]) / 2, (bb[1] + c[1]) / 2];
        let r1 = m1, r2 = m2;
        if (b.roof === 2) { const k = Math.min(0.45, Math.hypot(a[0] - d[0], a[1] - d[1]) * 0.5 / Math.max(1, Math.hypot(m2[0] - m1[0], m2[1] - m1[1]))); r1 = [m1[0] + (m2[0] - m1[0]) * k, m1[1] + (m2[1] - m1[1]) * k]; r2 = [m2[0] + (m1[0] - m2[0]) * k, m2[1] + (m1[1] - m2[1]) * k]; }
        const Y = y + H, p3 = (q, yy) => [q[0], yy, q[1]];
        fb.tri(p3(a, y), p3(bb, y), p3(r2, Y), seed, code, rc); fb.tri(p3(a, y), p3(r2, Y), p3(r1, Y), seed, code, rc);
        fb.tri(p3(c, y), p3(d, y), p3(r1, Y), seed, code, rc); fb.tri(p3(c, y), p3(r1, Y), p3(r2, Y), seed, code, rc);
        if (b.roof === 2) { fb.tri(p3(d, y), p3(a, y), p3(r1, Y), seed, code, rc); fb.tri(p3(bb, y), p3(c, y), p3(r2, Y), seed, code, rc); }
        else { fb.tri(p3(d, y), p3(a, y), p3(m1, Y), seed, b.code, b.tc || [0.8, 0.78, 0.74]); fb.tri(p3(bb, y), p3(c, y), p3(m2, Y), seed, b.code, b.tc || [0.8, 0.78, 0.74]); }
        return;
      }
      // pyramidal / dome / anything else: toward the centroid (a dome gets a shoulder ring)
      const cx = b.cx, cz = b.cz;
      if (b.roof === 4 && n >= 6) {
        const R = shrink(P, cx, cz, Math.sqrt(b.area) * 0.18), ys = y + H * 0.62;
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; fb.tri([P[i * 2], y, P[i * 2 + 1]], [P[j * 2], y, P[j * 2 + 1]], [R[j * 2], ys, R[j * 2 + 1]], seed, code, rc); fb.tri([P[i * 2], y, P[i * 2 + 1]], [R[j * 2], ys, R[j * 2 + 1]], [R[i * 2], ys, R[i * 2 + 1]], seed, code, rc); fb.tri([R[i * 2], ys, R[i * 2 + 1]], [R[j * 2], ys, R[j * 2 + 1]], [cx, y + H, cz], seed, code, rc); }
        return;
      }
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; fb.tri([P[i * 2], y, P[i * 2 + 1]], [P[j * 2], y, P[j * 2 + 1]], [cx, y + H, cz], seed, code, rc); }
    }
    /** What stands on flat roofs and shapes the skyline: bulkheads, plant, water tanks, masts, cranes. */
    function rooftop(fb, P, b, y, far) {
      if (b.h < 10 || b.area < 120 || b.part && b.area < 260) return;
      const r = (k) => hash(b.seed, k), R = Math.sqrt(b.area) * 0.32, tk = b.tc ? b.tk : 0;
      const spot = (k, rad) => { for (let t = 0; t < 4; t++) { const a = r(k + t * 7) * TAU, d = r(k + t * 7 + 1) * R, x = b.cx + Math.cos(a) * d, z = b.cz + Math.sin(a) * d; if (inPoly(P, x, z) && inPoly(P, x + rad, z) && inPoly(P, x - rad, z) && inPoly(P, x, z + rad) && inPoly(P, x, z - rad)) return [x, z]; } return null; };
      const ry = -Math.atan2(P[3] - P[1], P[2] - P[0]);
      if (b.h > 18 && b.area > 200) {
        // the plant room: a louvred storey on offices, a masonry bulkhead on the old ones
        const s = spot(10, b.area > 900 ? 7 : 4), big = b.area > 900 && b.h > 45; if (s) { const w = big ? Math.min(26, R * (0.7 + r(11) * 0.5)) : 5 + r(11) * 5, d = big ? Math.min(20, R * (0.5 + r(13) * 0.4)) : 5 + r(13) * 4, h = (big ? 4.5 : 3.4) + r(12) * 2.5; fb.box(s[0], y, s[1], w, h, d, ry, b.seed, MASON[b.style] ? 210000 + 3260 : 90000, MASON[b.style] ? b.tc : [0.46 + r(14) * 0.2, 0.47 + r(14) * 0.2, 0.48 + r(14) * 0.2], MASON[b.style] ? tk : 1); if (big) b.plant = [s[0], s[1], w, d, h]; }
      }
      if (far) { if (b.h < 150) return; } else {
        const nh = b.area > 900 ? 3 : b.area > 300 ? 2 : 1, grey = [0.55, 0.55, 0.54];
        for (let k = 0; k < nh; k++) { const s = spot(20 + k * 5, 2.5); if (s) fb.box(s[0], y, s[1], 2 + r(21 + k) * 3, 1.4 + r(22 + k) * 1.4, 2 + r(23 + k) * 3, ry, b.seed, 90000, k ? grey : [0.62, 0.62, 0.6]); }
        // New York's wooden water tanks (a few in Chicago) on the masonry roofs
        if ((id === "nyc" || id === "chicago") && MASON[b.style] && b.style !== 2 && b.h > 18 && b.h < 140 && r(30) < (id === "nyc" ? 0.62 : 0.2)) {
          const s = spot(31, 3.5); if (s) { const R2 = 1.9 + r(32) * 1.4, wc = WOOD[Math.floor(r(33) * WOOD.length)], ht = 2.4 + r(34) * 2.5; for (let k = 0; k < 4; k++) fb.box(s[0] + (k & 1 ? 1 : -1) * R2 * 0.62, y, s[1] + (k & 2 ? 1 : -1) * R2 * 0.62, 0.26, ht, 0.26, 0, b.seed, 90000, [0.26, 0.25, 0.25]); fb.box(s[0], y + ht - 0.3, s[1], R2 * 1.7, 0.3, R2 * 1.7, 0, b.seed, 90000, [0.24, 0.22, 0.2]); fb.cyl(s[0], y + ht, s[1], R2, R2 * 1.3, 10, b.seed, 90000, wc, R2 * 0.5); }
        }
        // building sites: a tower crane on a few of the tall ones
        if (b.h > 55 && b.area > 500 && !b.part && r(50) < 0.018) {
          const s = spot(51, 3), H = 26 + r(52) * 16, a = r(53) * TAU, yel = r(54) < 0.6 ? [0.86, 0.6, 0.1] : [0.8, 0.22, 0.12]; if (s) { fb.box(s[0], y, s[1], 1.8, H, 1.8, a, b.seed, 90000, yel); const J = 38, cx = Math.cos(a), cz = -Math.sin(a); fb.box(s[0] + cx * (J / 2 - 6), y + H, s[1] + cz * (J / 2 - 6), J + 12, 1.3, 1.2, a, b.seed, 90000, yel); fb.box(s[0], y + H, s[1], 1.1, 7, 1.1, a, b.seed, 90000, yel); fb.box(s[0] - cx * 10, y + H - 2.6, s[1] - cz * 10, 3.4, 2.6, 2.2, a, b.seed, 90000, [0.5, 0.5, 0.5]); fb.box(s[0] + cx * 22, y + H - 17, s[1] + cz * 22, 0.12, 17, 0.12, 0, b.seed, 90000, [0.1, 0.1, 0.1]); fb.box(s[0] + cx * 1.8, y + H - 2.2, s[1] + cz * 1.8 + 1.4, 1.8, 2.2, 1.6, a, b.seed, 90000, [0.85, 0.87, 0.88]); fb.box(s[0], y + H + 7, s[1], 0.9, 0.9, 0.9, 0, b.seed, 100000, [0.9, 0.15, 0.1]); }
        }
      }
      // masts and spires on the tallest towers, with a red beacon
      if (b.h > 150 && !b.part && r(40) < 0.7) { const s = spot(41, 1); if (s) { const H = 12 + r(42) * (b.h > 300 ? 60 : 25); fb.box(s[0], y, s[1], 1.8, H * 0.45, 1.8, 0, b.seed, 90000, [0.62, 0.62, 0.64]); fb.box(s[0], y + H * 0.45, s[1], 0.9, H * 0.55, 0.9, 0, b.seed, 90000, [0.75, 0.75, 0.77]); fb.box(s[0], y + H, s[1], 1.2, 1.2, 1.2, 0, b.seed, 100000, [0.9, 0.15, 0.1]); } }
    }
    /* ---------- pieces, each built over several frames ---------- */
    const mesh = (geo, x, z, m, layer) => { if (!geo) return null; const o = new THREE.Mesh(geo, m); o.position.set(x, 0, z); o.matrixAutoUpdate = false; o.updateMatrix(); o.updateMatrixWorld(true); o.receiveShadow = true; if (layer != null) o.layers.set(layer); o.visible = false; grp.add(o); C.stats.tris += geo.index.count / 3; return o; };
    let lfm = null; const leafMat = () => { return lfm || (lfm = RJ.facade.leaves()); };
    const kill = (m) => { if (!m) return; grp.remove(m); C.stats.tris -= m.geometry.index.count / 3; m.geometry.dispose(); };
    function* buildMid(B, k) {
      const tl = B.tiles[k]; RJ.facade.signs(id); yield* decodeGen(tl.key); yield; const T = C.tiles.get(tl.key), lo = Buf.take(tl.x, tl.z), hi = Buf.take(tl.x, tl.z), out = { low: null, tall: null, road: null }; let n = 0;
      const gr = RJ.streets ? yield* RJ.streets.tile(C, T, tl, opts) : null; yield;
      for (const b of T.B) { addBuilding(b.h < 32 ? lo : hi, b, false); if ((++n & 7) === 0) yield; }
      const g0 = yield* lo.geometryGen(); lo.free(); const g1 = yield* hi.geometryGen(); hi.free(); let g2 = null;
      if (RJ.streets) { const tb = Buf.take(tl.x, tl.z); yield* RJ.streets.trees(tb, C, T, opts); const mk = tb.mark; g2 = yield* tb.geometryGen(); tb.free(); if (g2) g2.userData.mark = mk; }
      out.low = mesh(g0, tl.x, tl.z, mat, opts.nearLayer); out.tall = mesh(g1, tl.x, tl.z, mat); out.trees = mesh(g2, tl.x, tl.z, leafMat(), opts.nearLayer);
      for (const m of [out.low, out.tall]) if (m) { m.userData.osm = { block: B.key, lod: 1 }; if (C.onMesh) yield* C.onMesh(m); }
      yield 1; // (each big upload gets a frame of its own)
      if (gr) { out.road = mesh(gr, tl.x, tl.z, RJ.streets.material(id), opts.nearLayer != null ? opts.nearLayer : 5); if (out.road) out.road.renderOrder = -1; }
      B.mid[k] = out;
    }
    function* buildFar(B) {
      const fb = Buf.take(B.x, B.z); let n = 0;
      for (const tl of B.tiles) { yield* decodeGen(tl.key); for (const b of C.tiles.get(tl.key).B) { if ((b.h < 12 || b.area < 110) && !(b.edge && !b.kind && b.h > 8)) continue; addBuilding(fb, b, true); if ((++n & 15) === 0) yield; } }
      const g = yield* fb.geometryGen(); fb.free(); B.far = mesh(g, B.x, B.z, mat) || true; if (B.far !== true) { B.far.userData.osm = { block: B.key, lod: 2 }; if (C.onMesh) yield* C.onMesh(B.far); }
    }
    function* buildRoads(B) { const Ts = []; for (const tl of B.tiles) { yield* decodeGen(tl.key); Ts.push(C.tiles.get(tl.key)); } const g = yield* RJ.streets.far(C, Ts, B, opts); B.rf = mesh(g, B.x, B.z, RJ.streets.material(id), opts.nearLayer != null ? opts.nearLayer : 5) || true; if (B.rf !== true) B.rf.renderOrder = -1; }
    function* buildCell(c) {
      const x = (c.i + 0.5) * C.CELL, z = (c.j + 0.5) * C.CELL, fb = Buf.take(x, z); yield* RJ.cityDetail.cell(fb, C, c, opts); c.n = c.B.length;
      const g = yield* fb.geometryGen(); fb.free(); c.mesh = mesh(g, x, z, mat, opts.nearLayer != null ? opts.nearLayer : 5) || true; if (c.mesh !== true) { c.mesh.visible = true; c.mesh.castShadow = false; c.mesh.userData.osm = { lod: 0 }; if (C.onMesh) yield* C.onMesh(c.mesh); }
    }
    const dropCell = (c) => { if (c.mesh && c.mesh !== true) kill(c.mesh); c.mesh = null; if (c.spots) { for (const q of c.spots) q.on = false; c.spots = null; } };
    const dropMid = (B) => { for (let k = 0; k < B.mid.length; k++) { const q = B.mid[k]; if (q) { kill(q.low); kill(q.tall); kill(q.road); kill(q.trees); B.mid[k] = null; } } };
    const dropFar = (B) => { if (B.far && B.far !== true) kill(B.far); B.far = null; }, dropRoads = (B) => { if (B.rf && B.rf !== true) kill(B.rf); B.rf = null; };

    /* ---------- per frame: what is wanted, and a few milliseconds of building ---------- */
    // metres from the camera: massing, far massing, far roads, close-up cells
    const RANGE = { low: [1500, 6000, 5000, 0], medium: [2300, 9000, 9000, 320], high: [3200, 12000, 12000, 450], ultra: [4000, 15000, 15000, 450] };
    C.update = function (cam) {
      const tU = performance.now(); doze(cam);
      if (C.asleep) { if (reach(cam) > 26000) return; C.asleep = false; }
      try { update(cam); if (C.after) C.after(cam); } finally { const dt = performance.now() - tU; C.stats.lastMs = dt; if (dt > (C.stats.maxUpdateMs || 0)) C.stats.maxUpdateMs = dt; C.stats.updates = (C.stats.updates || 0) + 1; C.stats.sumMs = (C.stats.sumMs || 0) + dt; }
    };
    /** Metres from the camera to the edge of the street map. */
    let mid = null;
    const reach = (C.reach = (cam) => {
      if (!mid) { let a = 1e12, b = -1e12, c = 1e12, d = -1e12; for (const B of C.blocks.values()) { a = Math.min(a, B.x); b = Math.max(b, B.x); c = Math.min(c, B.z); d = Math.max(d, B.z); } mid = { x: (a + b) / 2, z: (c + d) / 2, w: (b - a) / 2 + 700, h: (d - c) / 2 + 700 }; }
      return Math.hypot(Math.max(0, Math.abs(cam.position.x - mid.x) - mid.w), Math.max(0, Math.abs(cam.position.z - mid.z) - mid.h));
    });
    /** Far away for good: give everything back, geometry and decoded tiles (up to 1.2 million small objects a city, which
     *  made the browser's own clean-up stop the game for seconds after a long flight). It is laid out again on the way back. */
    C.sleep = function () {
      if (C.asleep || C.skyJob) return false; if (C.job) { C.job.gen.return(); C.job = null; }
      for (const B of C.blocks.values()) { dropMid(B); dropFar(B); dropRoads(B); B.lod = 3; } for (const c of C.cells.values()) dropCell(c);
      if (RJ.cityLife && RJ.cityLife.rest) RJ.cityLife.rest(C);
      C.near = null; C.waiting = null; C.decks.length = 0; for (const k of ["tiles", "cells", "hash", "rhash", "nodes", "segCells"]) if (C[k]) C[k].clear();
      return (C.asleep = true);
    };
    /** Which trees of a tile to draw: one lump each from far off, whole crowns near by . */
    const crowns = (t, cp, q) => { const g = t.geometry, k = g.userData.mark || 0, dx = Math.max(0, Math.abs(t.position.x - cp.x) - 250), dz = Math.max(0, Math.abs(t.position.z - cp.z) - 250), near = !k || Math.hypot(dx, dz, cp.y - t.geometry.boundingSphere.center.y) < (q === "low" ? 160 : q === "medium" ? 260 : 700) * (g.userData.near ? 1.12 : 1); if (near !== g.userData.near) { g.userData.near = near; if (near) g.setDrawRange(k, Infinity); else g.setDrawRange(0, k); } };
    /** The world's valley mist is for open country: puffs that drift over streets or the harbour are put away. */
    const noMist = () => { const W = RJ.world, G = W.mistGeo, at = G && W.mist && W.mist.visible && G.getAttribute("offset"); if (!at) return; const a = at.array, w = W.windOff; let n = 0;
      for (let i = 0; i < a.length; i += 3) { if (a[i + 1] < -9e4) continue; const x = a[i] + w.x, z = a[i + 2] + w.y; if (C.paved(x, z) || C.paved(x + 260, z) || C.paved(x - 260, z) || C.paved(x, z + 260) || C.paved(x, z - 260)) { a[i + 1] = -99999; n++; } } if (n) at.needsUpdate = true; };
    let tick = 0; const ready = (B) => { for (const q of B.mid) if (!q) return false; return true; };
    function update(cam) {
      const q = (RJ.settings && RJ.settings.quality) || "medium", R = RANGE[q] || RANGE.medium, cp = cam.position, budget = q === "low" ? 2 : q === "medium" ? 3 : 4; let best = null, bp = 1e9;
      const ask = (p, make, own) => { if (p < bp) { bp = p; best = { make, own }; } };
      RJ.facade.update(1 / 60); if ((C.mt = (C.mt || 0) + 1) % 16 === 0) noMist();
      for (const B of C.blocks.values()) {
        const d = Math.max(0, Math.hypot(B.x - cp.x, B.z - cp.z) - 700), alt = Math.max(0, cp.y - (B.hmax + 40)), de = (B.de = Math.hypot(d, alt * 0.8)), hy = B.lod === 1 ? 1.12 : 1;
        const w = (B.want = de < R[0] * hy ? 1 : de < R[1] ? 2 : 3);
        if (w === 1) for (let k = 0; k < B.tiles.length; k++) if (!B.mid[k]) ask(de + 1 + k, () => buildMid(B, k), B);
        if (w === 2 && !B.far || w === 1 && !B.far && !ready(B)) ask(de * 0.3 + (w === 1 ? 4000 : 1500), () => buildFar(B), B);
        if (RJ.streets && de < R[2] && !B.rf && (w > 1 || !ready(B))) ask(de + 2500, () => buildRoads(B), B);
        const lod = w === 1 && ready(B) ? 1 : w < 3 && B.far ? 2 : w === 2 && ready(B) ? 1 : w < 3 ? 0 : 3;
        for (const m of B.mid) if (m) { const on = lod === 1; if (m.low) { m.low.visible = on; m.low.castShadow = de < (q === "medium" || q === "low" ? 300 : 900); } if (m.tall) { m.tall.visible = on; m.tall.castShadow = de < (q === "medium" || q === "low" ? 700 : 1800); } if (m.road) m.road.visible = on; if (m.trees) { m.trees.visible = on; if (on) crowns(m.trees, cp, q); m.trees.castShadow = m.trees.geometry.userData.near && de < (q === "medium" || q === "low" ? 300 : 900); } }
        if (B.far && B.far !== true) B.far.visible = lod === 2; if (B.rf && B.rf !== true) B.rf.visible = lod !== 1 && de < R[2] * 1.05; B.lod = lod;
        if (lod >= 2 && de > R[0] * 1.35) dropMid(B); if (de > R[1] * 1.4) dropFar(B); if (de > R[2] * 1.4) dropRoads(B);
      }
      // the close-up layer
      if (R[3] && RJ.cityDetail && (tick++ & 3) === 0 || C.nearDue) {
        C.nearDue = false; const S = C.CELL, i0 = Math.floor(cp.x / S), j0 = Math.floor(cp.z / S), n = Math.ceil(R[3] / S);
        if (C.near) for (const c of C.near) c.keep = false; const near = [];
        if (R[3]) for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const c = C.cells.get(i + "," + j); if (!c) continue; const dx = Math.max(0, Math.abs((i + 0.5) * S - cp.x) - S * 0.6), dz = Math.max(0, Math.abs((j + 0.5) * S - cp.z) - S * 0.6), dy = Math.max(0, cp.y - c.B[0].top - 60), dd = Math.hypot(dx, dz, dy); c.d = dd; if (dd < R[3] + 30) { c.keep = true; near.push(c); } }
        if (C.near) for (const c of C.near) if (!c.keep) dropCell(c); C.near = near;
      }
      if (C.near) for (const c of C.near) { if (!c.mesh || c.n !== c.B.length) ask(c.d * 1.5 + 20, () => { dropCell(c); return buildCell(c); }, c); }
      C.waiting = best;
      const t0 = performance.now();
      if (!C.job && best) C.job = { gen: best.make(), own: best.own };
      while (C.job && performance.now() - t0 < budget) { const J = C.job, r = J.gen.next(); if (r.done) { C.job = null; break; } if (r.value === 1) break; }
      if (!C.job && !best && C.skyJob) C.skyJob();
      C.stats.maxSliceMs = Math.max(C.stats.maxSliceMs, performance.now() - t0);
    }
    /** Inside a skybridge? (you can fly under them) */
    C.solidAt = (x, y, z) => { for (const d of C.decks) if (y > d.y0 - 1 && y < d.y1 + 1) { const L = d.dx * d.dx + d.dz * d.dz, t = ((x - d.x) * d.dx + (z - d.z) * d.dz) / L; if (Math.abs(t) < 0.5 && Math.abs((x - d.x) * d.dz - (z - d.z) * d.dx) / Math.sqrt(L) < 3) return true; } return false; };
    /** The skyline on the far-horizon layer: every building over 40 m as a simple prism, built a few tiles per frame. */
    C.farSkyline = function (layer, fmat, cb) {
      if (!fmat) return;
      const keys = Object.keys(M.tiles).filter((k) => M.tiles[k][6] >= 40);
      const pos = [], nor = [], col = [], idx = [];
      const COLS = [[0.34, 0.42, 0.48], [0.58, 0.52, 0.44], [0.5, 0.36, 0.3], [0.52, 0.53, 0.54], [0.62, 0.58, 0.5], [0.66, 0.64, 0.6], [0.48, 0.34, 0.28], [0.8, 0.79, 0.76]];
      const lp = [], lc = []; // night: window lights of the far towers
      let k = 0, dg = null;
      C.skyJob = function () {
        const t0 = performance.now();
        while (k < keys.length && performance.now() - t0 < 1.2) {
          // decode a slice at a time: a whole tile at once can take tens of milliseconds
          if (!C.tiles.has(keys[k])) { if (!dg) dg = decodeGen(keys[k]); if (!dg.next().done) continue; }
          dg = null; const T = C.tiles.get(keys[k++]); // (someone else may have decoded it meanwhile)
          for (const b of T.B) {
            if (b.h < 40) continue;
            let P = simplify(b.P, 6); if (P.length > 12) P = simplify(P, 14);
            const c = b.tc && b.tk > 0.5 ? b.tc : COLS[b.style] || COLS[3], n = P.length / 2, y0 = b.base + b.mh, y1 = b.top, s = area2(P) > 0 ? -1 : 1;
            for (let i = 0; i < n; i++) {
              const j = (i + 1) % n, ax = P[i * 2], az = P[i * 2 + 1], bx = P[j * 2], bz = P[j * 2 + 1], L = Math.hypot(bx - ax, bz - az) || 1, v = pos.length / 3;
              const nx = -(bz - az) / L * s, nz = (bx - ax) / L * s;
              if (s > 0) pos.push(ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az); else pos.push(bx, y0, bz, ax, y0, az, ax, y1, az, bx, y1, bz);
              for (let q = 0; q < 4; q++) { nor.push(nx, 0, nz); col.push(c[0], c[1], c[2]); }
              idx.push(v, v + 1, v + 2, v, v + 2, v + 3);
            }
            for (let q = 0, m = Math.min(16, 2 + Math.round((b.h - b.mh) / 16)); q < m; q++) {
              const i = Math.floor(hash(b.seed + q * 31, 41) * n), j = (i + 1) % n, f = 0.12 + 0.76 * hash(b.seed + q * 17, 43), w = hash(b.seed + q * 7, 47), z = 0.6 + 0.9 * hash(b.seed + q, 53);
              lp.push(P[i * 2] + (P[j * 2] - P[i * 2]) * f, y0 + (y1 - y0) * (0.12 + 0.86 * hash(b.seed + q * 5, 59)), P[i * 2 + 1] + (P[j * 2 + 1] - P[i * 2 + 1]) * f);
              if (w < 0.62) lc.push(z, z * 0.68, z * 0.34); else if (w < 0.86) lc.push(z * 0.95, z * 0.9, z * 0.75); else lc.push(z * 0.6, z * 0.8, z);
            }
            if (b.h > 170 && hash(b.seed, 61) < 0.4) { lp.push(b.cx, y1 + 4, b.cz); lc.push(0.9, 0.1, 0.07); }
            const T2 = earcut(P), v0 = pos.length / 3, up = area2(P) < 0;
            for (let i = 0; i < n; i++) { pos.push(P[i * 2], y1, P[i * 2 + 1]); nor.push(0, 1, 0); col.push(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8); }
            for (let t = 0; t < T2.length; t += 3) if (up) idx.push(v0 + T2[t], v0 + T2[t + 1], v0 + T2[t + 2]); else idx.push(v0 + T2[t], v0 + T2[t + 2], v0 + T2[t + 1]);
          }
        }
        if (k < keys.length) return false;
        C.skyJob = null;
        if (!pos.length) return true;
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
        g.setIndex(pos.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
        const m = new THREE.Mesh(g, fmat); m.layers.set(layer); m.frustumCulled = false; m.renderOrder = -4; m.name = "osm-far-" + id;
        RJ.world.scene.add(m); C.far = m;
        { const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3)); g2.setAttribute("color", new THREE.Float32BufferAttribute(lc, 3));
          const pm = (OSM.farLights = OSM.farLights || new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false })), pt = new THREE.Points(g2, pm);
          pt.layers.set(layer); pt.frustumCulled = false; pt.renderOrder = -3; pt.name = "osm-far-lights-" + id; pt.visible = false;
          pt.onBeforeRender = (r) => { pm.size = 1.7 * Math.max(1, r.getPixelRatio()); }; RJ.world.scene.add(pt); C.farPt = pt; }
        if (cb) cb(m);
        return true;
      };
    };
    /** Built-up ground (streets, houses, squares): no wild grass grows here. */
    C.paved = (x, z) => { if (opts.arena && (x - opts.arena.x) ** 2 + (z - opts.arena.z) ** 2 < 32400) return true; const [e, n] = opts.toLocal(x, z), t = data.meta.tiles[Math.floor(e / TILE) + "," + Math.floor(n / TILE)]; return !!t && t[1] + t[3] > 5 || !!X && X.paved(x, z); };
    if (!OSM.wild) { // the ground cover asks the world what grows at a place
      const f0 = (OSM.wild = RJ.world.fields); RJ.world.fields = (x, z) => { const f = f0(x, z); if (f.urban < 0.3) for (const id in OSM.cities) if (OSM.cities[id].paved(x, z)) { f.urban = 0.5; break; } return f; };
    }
    /** Build everything within range right now (route checks, screenshots, tests). */
    C.flush = function (cam, maxMs) {
      const t0 = performance.now(); let idle = 0;
      while (idle < 3 && performance.now() - t0 < (maxMs || 20000)) { C.update(cam); idle = C.job || C.waiting ? 0 : idle + 1; }
    };
    C.dispose = function () {
      for (const B of C.blocks.values()) { dropMid(B); dropFar(B); dropRoads(B); }
      for (const c of C.cells.values()) dropCell(c);
      if (grp.parent) grp.parent.remove(grp);
      delete OSM.cities[id];
    };
    C.drawStats = function () { let calls = 0, tris = 0; grp.traverse((m) => { if (m.isMesh && m.visible) { calls++; tris += m.geometry.index ? m.geometry.index.count / 3 : 0; } }); return { calls, tris }; };
    if (RJ.cityLife) RJ.cityLife.attach(C);
    // the shaders of the close-up pieces are ready long before the first one is drawn
    { const g = new THREE.Group(), b = new THREE.BoxGeometry(1, 1, 1); for (const m of [mat, leafMat(), RJ.streets && RJ.streets.material(id)]) if (m) g.add(new THREE.Mesh(b, m)); RJ.facade.warm(g); }
    return C;
  };

  /* ======================= shared materials ======================= */
  let FMAT = null;
  OSM.facadeMat = () => FMAT || (FMAT = RJ.facade.material());

  /** Turn a city's real map onto a game site: real local metres (east, north) → world, rotated about an anchor. */
  OSM.placement = function (anchorE, anchorN, ax, az, rot) {
    const c = Math.cos(rot), s = Math.sin(rot);
    // world x = east, world z = −north before rotation; rot turns clockwise seen from above
    const toWorld = (e, n) => { const de = e - anchorE, dn = n - anchorN, x = de, z = -dn; return [ax + x * c - z * s, az + x * s + z * c]; };
    const toLocal = (x, z) => { const dx = x - ax, dz = z - az, X = dx * c + dz * s, Z = -dx * s + dz * c; return [anchorE + X, anchorN - Z]; };
    return { toWorld, toLocal };
  };
})(window.RJ);

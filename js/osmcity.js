/* Jet City — real cities from OpenStreetMap.
 * Real building footprints, heights, setback tiers (building:part), roof shapes, materials and colours, plus the
 * streets, parks, squares and ponds, for the cores of New York, San Francisco, Tokyo, Dubai, Rio, Hong Kong,
 * Chicago and Tampa. The data is baked offline by tools/osm_fetch.py + tools/osm_pack.py into assets/osm/<city>.bin
 * (Int16 records per 500 m tile) and assets/osm/<city>.json (tile index); see docs/osmcities/README.md.
 * Map data © OpenStreetMap contributors, ODbL 1.0 (https://www.openstreetmap.org/copyright).
 *
 * Buildings are drawn with New York's procedural facade shader (nyc.js: windows on real floor heights, storefronts,
 * glass curtain walls that mirror the sky, lit rooms at night), merged per 1 km block in three levels of detail:
 *   near (full footprints, parapets, water tanks, HVAC plant, bulkheads, antennas with beacons),
 *   mid  (simplified footprints, flat and pitched roofs, setbacks; streets and parks on the ground),
 *   far  (tall buildings only, a handful of corners each).
 * Blocks are built a slice at a time (a few ms per frame) and only around the player; far blocks are dropped.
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
    if (OSM.files[id]) return OSM.files[id];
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
  class Buf {
    constructor() { this.p = []; this.n = []; this.f = []; this.b = []; this.c = []; this.i = []; this.v = 0; }
    vert(x, y, z, nx, ny, nz, f0, f1, f2, f3, seed, code, col, k) {
      this.p.push(x, y, z); this.n.push(nx * 127, ny * 127, nz * 127); this.f.push(f0, f1, f2, f3); this.b.push(seed, code);
      if (col) this.c.push(col[0] * 255, col[1] * 255, col[2] * 255, (1 - k) * 255); else this.c.push(0, 0, 0, 255);
      return this.v++;
    }
    /** A wall from (x0, z0) to (x1, z1), y0 → y1; v measured from vb (street), u from u0, outward normal given. */
    wall(x0, z0, x1, z1, y0, y1, vb, u0, top, seed, code, col, k) {
      const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz); if (L < 0.05) return;
      const nx = -dz / L, nz = dx / L, a = y0 - vb, b = y1 - vb, fw = Math.max(L, 1);
      const v0 = this.vert(x0, y0, z0, nx, 0, nz, u0, a, fw, top, seed, code, col, k);
      this.vert(x1, y0, z1, nx, 0, nz, u0 + L, a, fw, top, seed, code, col, k);
      this.vert(x1, y1, z1, nx, 0, nz, u0 + L, b, fw, top, seed, code, col, k);
      this.vert(x0, y1, z0, nx, 0, nz, u0, b, fw, top, seed, code, col, k);
      this.i.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
    }
    /** Flat polygon at height y facing up (ring flat [x, z], any winding). */
    cap(P, y, seed, code, col, k, ox, oz, tri) {
      const T = tri || earcut(P), v0 = this.v, n = P.length / 2;
      for (let i = 0; i < n; i++) this.vert(P[i * 2], y, P[i * 2 + 1], 0, 1, 0, P[i * 2] - (ox || 0), P[i * 2 + 1] - (oz || 0), -1, 4, seed, code, col, k);
      const up = area2(P) < 0; // in x/z a clockwise ring (seen from +y) is counter-clockwise for three's front faces
      for (let t = 0; t < T.length; t += 3) { if (up) this.i.push(v0 + T[t], v0 + T[t + 1], v0 + T[t + 2]); else this.i.push(v0 + T[t], v0 + T[t + 2], v0 + T[t + 1]); }
    }
    tri(a, b, c, seed, code, col) { // a sloped triangle (roof planes), flat normal
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L;
      let A = a, B = b, C = c; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; B = c; C = b; }
      const v0 = this.v;
      for (const q of [A, B, C]) this.vert(q[0], q[1], q[2], nx, ny, nz, q[0], q[2], 4, 4, seed, code, col, 1);
      this.i.push(v0, v0 + 1, v0 + 2);
    }
    box(x, y, z, w, h, d, ry, seed, code, col) { // a rotated box (rooftop plant), walls + lid
      const c = Math.cos(ry), s = Math.sin(ry), hw = w / 2, hd = d / 2;
      const P = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([a, b]) => [x + a * c + b * s, z - a * s + b * c]);
      for (let k = 0; k < 4; k++) { const p0 = P[k], p1 = P[(k + 1) % 4]; this.wall(p1[0], p1[1], p0[0], p0[1], y, y + h, y, 0, h, seed, code, col, 1); }
      this.cap([P[0][0], P[0][1], P[1][0], P[1][1], P[2][0], P[2][1], P[3][0], P[3][1]], y + h, seed, code, col, 1);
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
    geometry(ox, oz) { const it = this.geometryGen(ox, oz); let r = it.next(); while (!r.done) r = it.next(); return r.value; }
    /** The typed arrays one attribute per slice (a dense block holds 100k+ vertices). */
    *geometryGen(ox, oz) {
      const g = new THREE.BufferGeometry(), P = new Float32Array(this.p);
      for (let k = 0; k < P.length; k += 3) { P[k] -= ox; P[k + 2] -= oz; }
      g.setAttribute("position", new THREE.BufferAttribute(P, 3)); this.p = null; yield;
      g.setAttribute("normal", new THREE.BufferAttribute(new Int8Array(this.n), 3, true)); this.n = null; yield;
      g.setAttribute("aF", new THREE.BufferAttribute(new Float32Array(this.f), 4)); this.f = null; yield;
      g.setAttribute("aB", new THREE.BufferAttribute(new Float32Array(this.b), 2)); this.b = null; yield;
      g.setAttribute("aC", new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); this.c = null; yield;
      g.setIndex(this.v > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1)); this.i = null; yield;
      g.computeBoundingSphere();
      return g;
    }
  }
  /** Vertex-coloured ground strips (streets, sidewalks, parks). */
  class GBuf {
    constructor() { this.p = []; this.c = []; this.i = []; this.v = 0; }
    quad(a, b, c, d, col) { const v = this.v; for (const q of [a, b, c, d]) { this.p.push(q[0], q[1], q[2]); this.c.push(col[0], col[1], col[2]); } this.v += 4; this.i.push(v, v + 2, v + 1, v, v + 3, v + 2); }
    poly(P, yAt, col) {
      const T = earcut(P), v0 = this.v, n = P.length / 2, up = area2(P) < 0;
      for (let i = 0; i < n; i++) { this.p.push(P[i * 2], yAt(P[i * 2], P[i * 2 + 1]), P[i * 2 + 1]); this.c.push(col[0], col[1], col[2]); }
      this.v += n;
      for (let t = 0; t < T.length; t += 3) { if (up) this.i.push(v0 + T[t], v0 + T[t + 1], v0 + T[t + 2]); else this.i.push(v0 + T[t], v0 + T[t + 2], v0 + T[t + 1]); }
    }
    geometry(ox, oz) {
      const g = new THREE.BufferGeometry(), P = new Float32Array(this.p);
      for (let k = 0; k < P.length; k += 3) { P[k] -= ox; P[k + 2] -= oz; }
      g.setAttribute("position", new THREE.BufferAttribute(P, 3));
      const N = new Int8Array(this.v * 3); for (let k = 1; k < N.length; k += 3) N[k] = 127;
      g.setAttribute("normal", new THREE.BufferAttribute(N, 3, true));
      g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(this.c), 3));
      g.setIndex(this.v > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
      g.computeBoundingSphere();
      return g;
    }
  }

  /* ======================= looks: facade styles per city ======================= */
  // facade styles (nyc.js shader): 0 glass · 1 pre-war masonry · 2 brownstone row · 3 office ribbon · 4 art deco ·
  // 5 cast iron · 6 brick walk-up · 7 concrete grid · 9 plain colour (roofs, plant) · 10 aviation beacon
  const FLOOR = [4.0, 3.1, 3.4, 3.9, 3.6, 4.6, 3.0, 4.4], BAY = [1.5, 3.0, 2.2, 1.5, 2.6, 3.4, 2.4, 3.2];
  const LOOK = {
    nyc: { pitched: 0, roofC: [0.32, 0.31, 0.3], pick(b, r) {
      if (b.h >= 150) return r < 0.6 ? 0 : r < 0.85 ? 3 : 4;
      if (b.h >= 60) return r < 0.42 ? 1 : r < 0.62 ? 3 : r < 0.82 ? 0 : r < 0.92 ? 4 : 7;
      if (b.h >= 24) return r < 0.5 ? 1 : r < 0.72 ? 6 : r < 0.85 ? 3 : 5;
      if (b.kind === 1 || (b.area < 260 && b.h < 18)) return r < 0.7 ? 2 : 6;
      return r < 0.55 ? 6 : r < 0.8 ? 1 : 5; } },
    sf: { pitched: 0.1, roofC: [0.45, 0.42, 0.4], tint: [[0.95, 0.93, 0.88], [0.92, 0.86, 0.78], [0.84, 0.88, 0.9], [0.95, 0.9, 0.82], [0.88, 0.8, 0.86], [0.8, 0.86, 0.8]], tintK: 0.45, pick(b, r) {
      if (b.h >= 100) return r < 0.55 ? 0 : r < 0.85 ? 3 : 7;
      if (b.h >= 30) return r < 0.4 ? 1 : r < 0.7 ? 3 : r < 0.85 ? 7 : 0;
      return r < 0.55 ? 2 : r < 0.8 ? 1 : 6; } },
    tokyo: { pitched: 0.35, roofC: [0.36, 0.38, 0.42], tint: [[0.9, 0.9, 0.88], [0.78, 0.78, 0.76], [0.86, 0.84, 0.8], [0.7, 0.72, 0.74], [0.94, 0.94, 0.92]], tintK: 0.55, fl: 3.3, pick(b, r) {
      if (b.h >= 100) return r < 0.6 ? 0 : r < 0.85 ? 3 : 7;
      if (b.h >= 25) return r < 0.4 ? 3 : r < 0.75 ? 7 : r < 0.9 ? 0 : 1;
      return r < 0.45 ? 7 : r < 0.75 ? 3 : 1; } },
    dubai: { pitched: 0, roofC: [0.75, 0.7, 0.62], tint: [[0.92, 0.86, 0.74], [0.96, 0.94, 0.9], [0.86, 0.78, 0.64], [0.9, 0.9, 0.88]], tintK: 0.6, pick(b, r) {
      if (b.h >= 60) return r < 0.8 ? 0 : 3;
      if (b.h >= 20) return r < 0.45 ? 0 : r < 0.75 ? 3 : 7;
      return r < 0.6 ? 7 : 1; } },
    rio: { pitched: 0.4, roofC: [0.62, 0.34, 0.24], tint: [[0.96, 0.95, 0.92], [0.92, 0.88, 0.78], [0.86, 0.9, 0.92], [0.95, 0.88, 0.8], [0.8, 0.82, 0.8]], tintK: 0.55, pick(b, r) {
      if (b.h >= 80) return r < 0.5 ? 0 : 3;
      if (b.h >= 20) return r < 0.5 ? 7 : r < 0.8 ? 3 : 1;
      return r < 0.5 ? 1 : 7; } },
    hk: { pitched: 0.1, roofC: [0.5, 0.5, 0.5], tint: [[0.9, 0.9, 0.88], [0.82, 0.84, 0.86], [0.92, 0.88, 0.82], [0.76, 0.8, 0.8]], tintK: 0.5, pick(b, r) {
      if (b.h >= 120) return r < 0.7 ? 0 : 3;
      if (b.h >= 30) return r < 0.6 ? 7 : r < 0.85 ? 3 : 0;
      return r < 0.6 ? 7 : 1; } },
    chicago: { pitched: 0.2, roofC: [0.34, 0.33, 0.32], pick(b, r) {
      if (b.h >= 150) return r < 0.5 ? 0 : r < 0.8 ? 3 : 4;
      if (b.h >= 50) return r < 0.35 ? 1 : r < 0.6 ? 3 : r < 0.8 ? 0 : 4;
      if (b.kind === 1) return r < 0.6 ? 2 : 6;
      return r < 0.5 ? 6 : r < 0.8 ? 1 : 3; } },
    tampa: { pitched: 0.5, roofC: [0.45, 0.42, 0.38], tint: [[0.95, 0.93, 0.88], [0.9, 0.84, 0.74], [0.86, 0.88, 0.86]], tintK: 0.5, pick(b, r) {
      if (b.h >= 60) return r < 0.6 ? 0 : 3;
      if (b.h >= 20) return r < 0.5 ? 3 : 7;
      return r < 0.5 ? 1 : 7; } }
  };
  const MATSTYLE = (m, b, r) => m === 1 ? 0 : m === 2 ? (b.h < 22 ? (r < 0.5 ? 2 : 6) : 1) : m === 3 ? (b.h > 100 ? 4 : 1) : m === 4 ? (r < 0.6 ? 7 : 3) : m === 5 ? 3 : -1;
  const ROADC = [null, [0.09, 0.09, 0.1], [0.1, 0.1, 0.11], [0.11, 0.11, 0.12], [0.12, 0.12, 0.13], [0.13, 0.13, 0.14], [0.16, 0.16, 0.16], [0.36, 0.34, 0.31]];
  const AREAC = [null, [0.27, 0.38, 0.19], [0.2, 0.3, 0.15], [0.16, 0.24, 0.3], [0.55, 0.53, 0.5], [0.3, 0.45, 0.24], [0.78, 0.72, 0.58], [0.33, 0.4, 0.27]];
  const WOOD = [[0.42, 0.31, 0.21], [0.5, 0.44, 0.37], [0.36, 0.27, 0.19], [0.55, 0.5, 0.45]];

  /* ======================= a city ======================= */
  /**
   * opts: { toWorld(e, n) → [x, z], toLocal(x, z) → [e, n], ground(x, z) → y, drop(b) → true to leave a building out
   *         (b: {cx, cz, x0, x1, z0, z1, h, P}), group, look, steep (metres of slope allowed across a footprint),
   *         nearLayer }
   */
  OSM.city = function (id, data, opts) {
    const C = { id, data, opts, blocks: new Map(), tiles: new Map(), hash: new Map(), jobs: [], ready: true, stats: { decoded: 0, buildings: 0, dropped: 0, built: 0, maxSliceMs: 0, tris: 0 } };
    const M = data.meta, TILE = M.tile, U = data.U, I = data.I;
    const look = LOOK[opts.look || id] || LOOK.nyc;
    const CELL = 32, hk = (i, j) => i * 73856093 ^ j * 19349663;
    const mat = (C.mat = opts.mat || OSM.facadeMat());
    const gmat = (C.gmat = OSM.groundMat());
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
        // ground: the lowest corner (buildings step into slopes); too steep or under water → left out
        let g0 = 1e9, g1 = -1e9;
        for (let v = 0; v < n; v += Math.max(1, Math.floor(n / 6))) { const y = opts.ground(P[v * 2], P[v * 2 + 1]); if (y < g0) g0 = y; if (y > g1) g1 = y; }
        { const y = opts.ground(cx, cz); if (y < g0) g0 = y; if (y > g1) g1 = y; }
        b.base = g0;
        if (!(g0 > -1e8) || g1 - g0 > (opts.steep || 30) || (opts.drop && opts.drop(b))) { C.stats.dropped++; continue; }
        b.top = g0 + h;
        styleOf(b);
        T.B.push(b);
        if ((k & 47) === 47) yield;
      }
      o = ent[2];
      for (let k = 0; k < ent[3]; k++) {
        const n = U[o], cw = U[o + 1]; o += 2;
        const P = new Array(n * 2);
        for (let v = 0; v < n; v++) { const [x, z] = opts.toWorld(oe + I[o + v * 2] / 10, on + I[o + v * 2 + 1] / 10); P[v * 2] = x; P[v * 2 + 1] = z; }
        o += n * 2;
        T.R.push({ P, cls: cw & 15, w: (cw >> 4) / 2 });
      }
      o = ent[4];
      for (let k = 0; k < ent[5]; k++) {
        const n = U[o], ty = U[o + 1]; o += 2;
        const P = new Array(n * 2);
        for (let v = 0; v < n; v++) { const [x, z] = opts.toWorld(oe + I[o + v * 2] / 10, on + I[o + v * 2 + 1] / 10); P[v * 2] = x; P[v * 2 + 1] = z; }
        o += n * 2;
        let Q = P; for (let tol = 2; Q.length > 160 && tol < 64; tol *= 2) Q = simplify(P, tol); // keeps ear clipping cheap
        // parks and squares that run out over the game's water (piers, river parks) stay off it
        if (opts.water) { let wet = 0; const nq = Q.length / 2; for (let v = 0; v < nq; v++) if (opts.water(Q[v * 2], Q[v * 2 + 1])) wet++; if (wet > nq * 0.15) continue; }
        T.A.push({ P: Q, ty });
      }
      if (C.tiles.has(key)) return C.tiles.get(key); // decoded meanwhile by a collision query
      C.tiles.set(key, T);
      // collision hash
      for (const b of T.B) {
        for (let i = Math.floor(b.x0 / CELL); i <= Math.floor(b.x1 / CELL); i++) for (let j = Math.floor(b.z0 / CELL); j <= Math.floor(b.z1 / CELL); j++) {
          const kk = hk(i, j); let a = C.hash.get(kk); if (!a) C.hash.set(kk, (a = [])); a.push(b);
        }
      }
      C.stats.decoded++; C.stats.buildings += T.B.length;
      return T;
    }
    function styleOf(b) {
      const r = hash(b.seed, 77), r2 = hash(b.seed, 91);
      let s = MATSTYLE(b.mat, b, r);
      if (s < 0) s = look.pick(b, r);
      b.style = s;
      let fl = b.lv > 0 ? (b.h - b.rh - (s === 0 ? 0 : 4.6)) / Math.max(1, b.lv - (s === 0 ? 0 : 1)) : (look.fl && s !== 0 ? look.fl : FLOOR[s]);
      fl = Math.min(5.5, Math.max(2.7, fl || FLOOR[s]));
      const bay = Math.min(9.9, Math.max(1.2, BAY[s] * (0.85 + r2 * 0.35)));
      b.code = s * 10000 + Math.round(fl * 10) * 100 + Math.round(bay * 10);
      if (b.col) { b.tc = b.col; b.tk = 0.75; }
      else if (look.tint && s !== 0) { b.tc = look.tint[Math.floor(r2 * look.tint.length)]; b.tk = look.tintK; }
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
        C.blocks.set(bk, (B = { key: bk, x, z, tiles: [], hmax: 0, lod: -1, want: -1, mesh: [null, null, null], ground: null, job: null, rich: 0 }));
      }
      B.tiles.push(key); B.hmax = Math.max(B.hmax, M.tiles[key][6]); B.rich += M.tiles[key][1];
    }

    /* ---------- block geometry ---------- */
    // lod 0 = near, 1 = mid, 2 = far. Generators yield between buildings so a block builds over several frames.
    function* buildBlock(B, lod) {
      const fb = new Buf(), gb = lod < 2 && !B.ground ? new GBuf() : null;
      for (const key of B.tiles) { yield* decodeGen(key); yield; }
      for (const key of B.tiles) {
        const T = C.tiles.get(key);
        let k = 0;
        const every = lod === 0 ? 7 : 15;
        for (const b of T.B) { addBuilding(fb, b, lod); if ((++k & every) === 0) yield; }
        if (gb) { yield* addGround(gb, T, lod); yield; }
      }
      // typed arrays and GPU buffers in their own slices
      const geo = fb.v ? yield* fb.geometryGen(B.x, B.z) : null; yield;
      const ggeo = gb && gb.v ? gb.geometry(B.x, B.z) : null; yield;
      return [geo, ggeo];
    }
    function addBuilding(fb, b, lod) {
      if (lod === 2 && (b.h < 18 || b.area < 150)) return;
      if (lod === 1 && b.h < 3 && b.area < 40) return;
      let P = lod === 0 ? (b.P.length > 120 ? simplify(b.P, 0.8) : b.P) : simplify(b.P, lod === 1 ? 1.2 : 4);
      if (lod === 2 && P.length > 16) P = simplify(P, 10);
      if (area2(P) > 0) { const Q = []; for (let i = P.length - 2; i >= 0; i -= 2) Q.push(P[i], P[i + 1]); P = Q; } // walls want clockwise (x, z) rings
      const y0 = b.base + b.mh - (b.mh > 0 ? 0 : 1.5), vb = b.base;
      const roofed = b.roof && b.rh > 0.5 && lod < 2;
      const yTop = b.base + b.h - (roofed ? b.rh : 0);
      const tk = b.tc ? b.tk : 0, tc = b.tc;
      // rule-based setbacks on tall towers that OSM maps as a single volume
      let tiers = [[P, y0, yTop]];
      if (!b.part && !roofed && b.h > 90 && b.area > 500 && hash(b.seed, 13) < (b.style === 4 ? 0.95 : 0.6)) {
        const s1 = 0.62 + hash(b.seed, 3) * 0.15, s2 = 0.86 + hash(b.seed, 4) * 0.07, r = Math.sqrt(b.area);
        const P1 = shrink(P, b.cx, b.cz, Math.min(6, r * 0.09)), P2 = shrink(P, b.cx, b.cz, Math.min(11, r * 0.18));
        tiers = [[P, y0, b.base + b.h * s1], [P1, b.base + b.h * s1 - 0.02, b.base + b.h * s2], [P2, b.base + b.h * s2 - 0.02, yTop]];
      }
      const parapet = lod === 0 && !roofed && b.h > 6 ? (b.h > 40 ? 1.2 : 0.9) : 0;
      for (let t = 0; t < tiers.length; t++) {
        const [Q, ya, yb] = tiers[t], n = Q.length / 2, last = t === tiers.length - 1;
        const top = yb - vb + (last ? parapet : 0);
        let u = 0;
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          fb.wall(Q[i * 2], Q[i * 2 + 1], Q[j * 2], Q[j * 2 + 1], ya, yb + (last ? parapet : 0), vb, u, top, b.seed, b.code, tc, tk);
          u += Math.hypot(Q[j * 2] - Q[i * 2], Q[j * 2 + 1] - Q[i * 2 + 1]);
        }
        if (last && parapet) { // the parapet's inner face
          const pc = [0.42, 0.41, 0.4];
          for (let i = 0; i < n; i++) { const j = (i + 1) % n; fb.wall(Q[j * 2], Q[j * 2 + 1], Q[i * 2], Q[i * 2 + 1], yb, yb + parapet, yb, 0, parapet, b.seed, 90000, pc, 1); }
        }
        if (!roofed || !last) fb.cap(Q, yb, b.seed, b.code, null, 0, 0, 0);
      }
      if (roofed) addRoof(fb, P, b, yTop);
      if (lod === 0) rooftop(fb, P, b, yTop);
      C.stats.built++;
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
    /** Rooftop plant on flat roofs: bulkheads, HVAC, water tanks (New York), antennas and beacons on the tallest. */
    function rooftop(fb, P, b, y) {
      if (b.roof || b.h < 10 || b.area < 120) return;
      const r = (k) => hash(b.seed, k), R = Math.sqrt(b.area) * 0.32;
      const spot = (k, rad) => { for (let t = 0; t < 4; t++) { const a = r(k + t * 7) * TAU, d = r(k + t * 7 + 1) * R, x = b.cx + Math.cos(a) * d, z = b.cz + Math.sin(a) * d; if (inPoly(P, x, z) && inPoly(P, x + rad, z) && inPoly(P, x - rad, z) && inPoly(P, x, z + rad) && inPoly(P, x, z - rad)) return [x, z]; } return null; };
      const grey = [0.55, 0.55, 0.54], dark = [0.32, 0.32, 0.33], ry = Math.atan2(P[3] - P[1], P[2] - P[0]);
      // elevator bulkhead / stair house
      if (b.h > 18 && b.area > 200 && b.style !== 0) { const s = spot(10, 4); if (s) fb.box(s[0], y, s[1], 5 + r(11) * 5, 3.4 + r(12) * 2.5, 5 + r(13) * 4, ry, b.seed, b.code, b.tc, b.tk || 0); }
      // HVAC units and a cooling tower
      const nh = b.area > 900 ? 3 : b.area > 300 ? 2 : 1;
      for (let k = 0; k < nh; k++) { const s = spot(20 + k * 5, 2.5); if (s) fb.box(s[0], y, s[1], 2 + r(21 + k) * 3, 1.4 + r(22 + k) * 1.4, 2 + r(23 + k) * 3, ry, b.seed, 90000, k ? grey : [0.62, 0.62, 0.6]); }
      // New York's wooden water tanks on the masonry roofs
      if (id === "nyc" && (b.style === 1 || b.style === 6 || b.style === 4 || b.style === 5) && b.h > 20 && b.h < 140 && r(30) < 0.55) {
        const s = spot(31, 3.5); if (s) { const R2 = 1.9 + r(32) * 1.4, wc = WOOD[Math.floor(r(33) * WOOD.length)]; fb.box(s[0], y, s[1], R2 * 1.5, 1.6, R2 * 1.5, ry, b.seed, 90000, dark); fb.cyl(s[0], y + 1.6, s[1], R2, R2 * 1.15, 8, b.seed, 90000, wc, R2 * 0.42); }
      }
      // antennas and spires on the tallest towers, with a red beacon
      if (b.h > 150 && !b.part && r(40) < 0.7) { const s = spot(41, 1); if (s) { const H = 12 + r(42) * (b.h > 300 ? 60 : 25); fb.box(s[0], y, s[1], 1.4, H, 1.4, 0, b.seed, 90000, [0.7, 0.7, 0.72]); fb.box(s[0], y + H, s[1], 1.2, 1.2, 1.2, 0, b.seed, 100000, [0.9, 0.15, 0.1]); } }
    }
    function* addGround(gb, T, lod) {
      const yAt = (x, z) => opts.ground(x, z) + 0.05;
      for (const a of T.A) { const col = AREAC[a.ty] || AREAC[1], lift = a.ty === 4 ? 0.06 : 0.12; gb.poly(lod ? simplify(a.P, 1.5) : a.P, (x, z) => yAt(x, z) + lift, col); yield; }
      const sub = opts.flat ? 1e9 : 25;
      let nr = 0;
      for (const rd of T.R) {
        if ((++nr & 31) === 0) yield;
        const P = rd.P, w = rd.w / 2, col = ROADC[rd.cls] || ROADC[5], side = rd.cls <= 5 && opts.sidewalks !== false ? 2.2 : 0;
        for (let i = 0; i + 3 < P.length; i += 2) {
          const ax = P[i], az = P[i + 1], bx = P[i + 2], bz = P[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.2) continue;
          const nx = -(bz - az) / L, nz = (bx - ax) / L, steps = Math.max(1, Math.ceil(L / sub));
          for (let s = 0; s < steps; s++) {
            const t0 = s / steps, t1 = (s + 1) / steps, x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
            const y0 = yAt(x0, z0) + 0.4, y1 = yAt(x1, z1) + 0.4, ext = s === 0 ? 0 : 0;
            if (side) { const ww = w + side; gb.quad([x0 - nx * ww, y0 - 0.2, z0 - nz * ww], [x1 - nx * ww, y1 - 0.2, z1 - nz * ww], [x1 + nx * ww, y1 - 0.2, z1 + nz * ww], [x0 + nx * ww, y0 - 0.2, z0 + nz * ww], [0.3, 0.29, 0.28]); }
            gb.quad([x0 - nx * w, y0, z0 - nz * w], [x1 - nx * w, y1, z1 - nz * w], [x1 + nx * w, y1, z1 + nz * w], [x0 + nx * w, y0, z0 + nz * w], col);
            void ext;
          }
          // round the joint: a square patch at each vertex keeps bends closed
          if (i > 0) { const yj = yAt(ax, az) + 0.4; gb.quad([ax - w, yj, az - w], [ax + w, yj, az - w], [ax + w, yj, az + w], [ax - w, yj, az + w], col); }
        }
      }
    }
    function finish(B, lod, geo, ggeo) {
      const ox = B.x, oz = B.z, q = RJ.settings.quality;
      let m = null;
      if (geo) {
        m = new THREE.Mesh(geo, mat);
        m.position.set(ox, 0, oz); m.matrixAutoUpdate = false; m.updateMatrix();
        m.castShadow = lod === 0 || (lod === 1 && q !== "low" && q !== "medium"); m.receiveShadow = lod < 2;
        m.userData.osm = { block: B.key, lod };
        grp.add(m);
      }
      B.mesh[lod] = m;
      if (ggeo && !B.ground) {
        const g = new THREE.Mesh(ggeo, gmat);
        g.position.set(ox, 0, oz); g.matrixAutoUpdate = false; g.updateMatrix(); g.receiveShadow = true; g.renderOrder = -1;
        if (opts.nearLayer != null) g.layers.set(opts.nearLayer);
        grp.add(g); B.ground = g;
      }
      if (m) { const ix = m.geometry.index.count / 3; C.stats.tris += ix; }
    }
    function drop(B, lod) {
      const m = B.mesh[lod]; if (!m) return;
      grp.remove(m); m.geometry.dispose(); B.mesh[lod] = null;
      C.stats.tris -= m.geometry.index ? m.geometry.index.count / 3 : 0;
    }
    function dropGround(B) { if (!B.ground) return; grp.remove(B.ground); B.ground.geometry.dispose(); B.ground = null; }

    /* ---------- per-frame: pick a level per block, build within the frame budget ---------- */
    const RANGE = { low: [0, 1500, 6000], medium: [800, 2400, 9000], high: [1100, 3200, 12000], ultra: [1400, 4000, 15000] };
    C.update = function (cam) {
      const tU = performance.now();
      try { update(cam); } finally { const dt = performance.now() - tU; C.stats.lastMs = dt; if (dt > (C.stats.maxUpdateMs || 0)) C.stats.maxUpdateMs = dt; C.stats.updates = (C.stats.updates || 0) + 1; C.stats.sumMs = (C.stats.sumMs || 0) + dt; }
    };
    function update(cam) {
      const q = (RJ.settings && RJ.settings.quality) || "medium", R = RANGE[q] || RANGE.medium, cp = cam.position;
      const budget = q === "low" ? 2 : q === "medium" ? 3 : 4;
      // wanted level per block
      for (const B of C.blocks.values()) {
        const d = Math.max(0, Math.hypot(B.x - cp.x, B.z - cp.z) - 700), alt = Math.max(0, cp.y - (B.hmax + 40)), de = Math.hypot(d, alt * 0.8);
        const hy = (lv) => (B.lod === lv ? 1.12 : 1); // hysteresis: keep the current level a little longer
        let w = de < R[0] * hy(0) ? 0 : de < R[1] * hy(1) ? 1 : de < R[2] * hy(2) ? 2 : 3;
        if (w === 0 && !R[0]) w = 1;
        if (w === 2 && B.hmax < 18) w = 3;
        B.want = w;
        if (w !== B.lod && !B.job && w < 3 && !B.mesh[w]) {
          B.job = { gen: buildBlock(B, w), lod: w, pri: de, B };
          C.jobs.push(B.job);
        }
        if (B.mesh[w] || w === 3) show(B, w);
        // free memory once the wanted level shows: near / mid meshes no longer in use (mid is kept under near as
        // the fallback when flying away); far meshes are cheap and stay until well beyond the far range
        for (let k = 0; k < 2; k++) if (k !== B.lod && k !== w && !(k === 1 && (B.lod === 0 || w === 0))) drop(B, k);
        if (w >= 2 && B.lod >= 2 && de > R[1] * 1.5) dropGround(B);
        if (w === 3 && de > R[2] * 1.4) drop(B, 2);
      }
      // jobs: nearest first, within the frame budget
      if (C.jobs.length) {
        C.jobs.sort((a, b) => a.lod - b.lod || a.pri - b.pri);
        const t0 = performance.now();
        while (C.jobs.length && performance.now() - t0 < budget) {
          const J = C.jobs[0];
          if (J.B.want !== J.lod && !(J.lod === 1 && J.B.want === 0)) { C.jobs.shift(); J.B.job = null; continue; } // no longer wanted
          const r = J.gen.next();
          if (r.done) {
            C.jobs.shift(); J.B.job = null;
            finish(J.B, J.lod, r.value[0], r.value[1]);
            if (J.B.want === J.lod) show(J.B, J.lod);
          }
        }
        C.stats.maxSliceMs = Math.max(C.stats.maxSliceMs, performance.now() - t0);
      }
      if (C.skyJob && !C.jobs.length) C.skyJob();
      // night lights follow the game clock
      const W = RJ.world, U = mat.userData.u;
      if (opts.mat) return; // a borrowed material (New York's) is driven by its owner
      if (W && W.sunElev != null) { const night = RJ.clamp(1 - RJ.smooth(-4, 6, W.sunElev), 0, 1), dusk = RJ.clamp(1 - RJ.smooth(2, 14, W.sunElev), 0, 1) * 0.35; U.uNight.value = Math.max(night, dusk * 0.6); }
      U.uTime.value = (U.uTime.value + 1 / 60) % 7200;
    }
    function show(B, lod) {
      for (let k = 0; k < 3; k++) if (B.mesh[k]) B.mesh[k].visible = k === lod;
      if (lod < 3 && !B.mesh[lod]) return;
      B.lod = lod;
      if (B.ground) B.ground.visible = lod < 2;
    }
    /** The skyline on the far-horizon layer: every building over 40 m as a simple prism, built a few tiles per frame. */
    C.farSkyline = function (layer, fmat, cb) {
      if (!fmat) return;
      const keys = Object.keys(M.tiles).filter((k) => M.tiles[k][6] >= 40);
      const pos = [], nor = [], col = [], idx = [];
      const COLS = [[0.34, 0.42, 0.48], [0.58, 0.52, 0.44], [0.5, 0.36, 0.3], [0.52, 0.53, 0.54], [0.62, 0.58, 0.5], [0.66, 0.64, 0.6], [0.48, 0.34, 0.28], [0.8, 0.79, 0.76]];
      let k = 0, dg = null;
      C.skyJob = function () {
        const t0 = performance.now();
        while (k < keys.length && performance.now() - t0 < 1.2) {
          // decode a slice at a time: a whole tile at once can take tens of milliseconds
          if (!C.tiles.has(keys[k])) { if (!dg) dg = decodeGen(keys[k]); if (!dg.next().done) continue; dg = null; }
          const T = C.tiles.get(keys[k++]);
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
        if (cb) cb(m);
        return true;
      };
    };
    /** Build everything within range right now (route checks, screenshots, tests). */
    C.flush = function (cam, maxMs) {
      const t0 = performance.now();
      C.update(cam);
      while (C.jobs.length && performance.now() - t0 < (maxMs || 20000)) C.update(cam);
    };
    C.dispose = function () {
      for (const B of C.blocks.values()) { drop(B, 0); drop(B, 1); drop(B, 2); dropGround(B); }
      if (grp.parent) grp.parent.remove(grp);
      delete OSM.cities[id];
    };
    C.drawStats = function () { let calls = 0, tris = 0; grp.traverse((m) => { if (m.isMesh && m.visible) { calls++; tris += m.geometry.index ? m.geometry.index.count / 3 : 0; } }); return { calls, tris }; };
    return C;
  };

  /* ======================= shared materials ======================= */
  let FMAT = null, GMAT = null;
  OSM.facadeMat = function () {
    if (FMAT) return FMAT;
    if (RJ.nyc && RJ.nyc.facadeMaterial) FMAT = RJ.nyc.facadeMaterial();
    else FMAT = new THREE.MeshStandardMaterial({ color: 0xb8b4ac, roughness: 0.8 });
    FMAT.userData.u = FMAT.userData.u || { uNight: { value: 0 }, uTime: { value: 0 } };
    return FMAT;
  };
  OSM.groundMat = function () {
    if (GMAT) return GMAT;
    GMAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 });
    return GMAT;
  };

  /** Turn a city's real map onto a game site: real local metres (east, north) → world, rotated about an anchor. */
  OSM.placement = function (anchorE, anchorN, ax, az, rot) {
    const c = Math.cos(rot), s = Math.sin(rot);
    // world x = east, world z = −north before rotation; rot turns clockwise seen from above
    const toWorld = (e, n) => { const de = e - anchorE, dn = n - anchorN, x = de, z = -dn; return [ax + x * c - z * s, az + x * s + z * c]; };
    const toLocal = (x, z) => { const dx = x - ax, dz = z - az, X = dx * c + dz * s, Z = -dx * s + dz * c; return [anchorE + X, anchorN - Z]; };
    return { toWorld, toLocal };
  };
})(window.RJ);

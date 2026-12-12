/* Jet City — sixth-generation interpretations and Jet City originals (all fictional).
 *
 * The real sixth-generation programmes (USAF F-47 / NGAD, GCAP, FCAS, China's new tailless types) are mostly
 * unpublished; these are Jet City's own designs drawn from the public renders and descriptions, labelled as
 * fictional interpretations, not the confirmed aircraft.
 *
 * Each airframe is one smooth blended surface generated from a planform: a leading edge and a trailing edge drawn
 * as functions of span, a thin airfoil across the chord and a fuselage profile blended in with a smooth maximum.
 * The edges come out knife-sharp like a real low-observable shape, there are no stuck-on blocks, and the elevons
 * are cut out of the same surface along a real hinge line so they move with the stick. */
(function (RJ) {
  "use strict";
  const P = RJ.acParts, B = RJ.AC_BUILDERS, A = RJ.AIRCRAFT, V3 = RJ.V3;
  const { blob, moving, finPair, fin, engine, cockpit, tips, box } = P;

  /** piecewise-linear lookup in [[k, v...], ...] sorted by k; returns the interpolated row */
  function lerpRow(rows, k) {
    if (k <= rows[0][0]) return rows[0];
    for (let i = 1; i < rows.length; i++) if (k <= rows[i][0]) {
      const a = rows[i - 1], b = rows[i], t = (k - a[0]) / (b[0] - a[0] || 1);
      return a.map((v, j) => v + (b[j] - v) * t);
    }
    return rows[rows.length - 1];
  }
  const smax = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.max(a, b) + h * h * k * 0.25; };
  const airfoil = (v) => (Math.sqrt(Math.max(v, 0)) * Math.pow(Math.max(1 - v, 0), 1.08)) / 0.385 * 0.5; // 0 at both edges, 0.5 at ~33 %

  /**
   * o.le / o.te: [[x, z], ...] leading / trailing edge from the centreline (x = 0) to the tip (same last x)
   * o.t: thickness / chord; o.cap: chord used for thickness at most (the long centre chord is the fuselage's job)
   * o.body: [[z, halfWidth, top, bottom], ...]; o.dih: rise per metre of span outboard of o.dihFrom
   * o.elevons: [{ x0, x1, k (hinge at k of the chord), list: "ailerons" | "flaps" }]
   */
  function blended(g, M, o) {
    const tip = o.le[o.le.length - 1][0], cap = o.cap || 6, t = o.t || 0.045;
    const LE = (x) => lerpRow(o.le, x)[1], TE = (x) => lerpRow(o.te, x)[1];
    const yOff = (x) => (o.dih || 0) * Math.max(0, Math.abs(x) - (o.dihFrom || 0));
    // span stations: dense near the centreline, exact at elevon ends and planform kinks
    const xs = new Set();
    const nX = o.nx || 46;
    for (let i = 0; i <= nX; i++) xs.add(+(tip * Math.pow(i / nX, 1.25)).toFixed(4));
    for (const p of o.le.concat(o.te)) xs.add(p[0]);
    for (const e of o.elevons || []) { xs.add(e.x0); xs.add(e.x1); }
    const half = [...xs].filter((x) => x >= 0 && x <= tip).sort((a, b) => a - b);
    const X = half.slice(1).reverse().map((x) => -x).concat(half);
    // chord stations: cosine spacing (fine at both edges) plus the hinge lines
    const vs = new Set(); const nV = o.nv || 34;
    for (let j = 0; j <= nV; j++) vs.add(+((1 - Math.cos(Math.PI * j / nV)) / 2).toFixed(5));
    for (const e of o.elevons || []) vs.add(e.k);
    const V = [...vs].sort((a, b) => a - b);
    const nx = X.length, nv = V.length;
    const top = new Float32Array(nx * nv * 3), bot = new Float32Array(nx * nv * 3);
    for (let i = 0; i < nx; i++) {
      const x = X[i], ax = Math.abs(x), le = LE(ax), te = TE(ax), c = te - le;
      const fade = Math.sqrt(RJ.clamp((tip - ax) / (0.03 * tip), 0, 1)) * (ax >= tip - 1e-6 ? 0 : 1);
      for (let j = 0; j < nv; j++) {
        const v = V[j], z = le + v * c;
        const tw = t * Math.min(c, cap) * airfoil(v) * (ax >= tip - 1e-6 ? 0 : Math.max(fade, 0.0001));
        const [, w, ht, hb] = lerpRow(o.body, z);
        let bt = 0, bb = 0;
        if (ax < w) { const e = Math.pow(1 - (ax / w) * (ax / w), 0.6); bt = ht * e * (o.vt || 1.32); bb = hb * e * (o.vb || 1.22); }
        const y0 = yOff(x), k = o.blend || 0.35;
        const yt = y0 + smax(tw, bt, k), yb = y0 - smax(tw * 0.82, bb, k);
        const q = (i * nv + j) * 3;
        top[q] = x; top[q + 1] = yt; top[q + 2] = z;
        bot[q] = x; bot[q + 1] = Math.min(yb, yt); bot[q + 2] = z;
      }
    }
    // which cells belong to which elevon (by side); everything else is the airframe
    const cellOwner = (i, j) => {
      const xa = Math.abs((X[i] + X[i + 1]) / 2), va = (V[j] + V[j + 1]) / 2;
      const E = o.elevons || [];
      for (let e = 0; e < E.length; e++) if (xa > E[e].x0 && xa < E[e].x1 && va > E[e].k) return e * 2 + (X[i] > 0 ? 0 : 1) + 1;
      return 0;
    };
    const parts = new Map(); // owner -> { pos: [], idx: [] }
    const part = (k) => { let p = parts.get(k); if (!p) parts.set(k, (p = { pos: [] })); return p; };
    // sheet tag per vertex: top (0) and bottom (1) skins weld separately, so the knife edges between them stay crisp
    const quad = (pp, a, b, c, d, sh = 2) => { pp.pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let k = 0; k < 6; k++) (pp.sh = pp.sh || []).push(sh); };
    const P3 = (arr, i, j) => [arr[(i * nv + j) * 3], arr[(i * nv + j) * 3 + 1], arr[(i * nv + j) * 3 + 2]];
    for (let i = 0; i < nx - 1; i++) for (let j = 0; j < nv - 1; j++) {
      const ow = cellOwner(i, j), pp = part(ow);
      quad(pp, P3(top, i, j), P3(top, i, j + 1), P3(top, i + 1, j + 1), P3(top, i + 1, j), 0); // top faces up
      quad(pp, P3(bot, i, j), P3(bot, i + 1, j), P3(bot, i + 1, j + 1), P3(bot, i, j + 1), 1);
      // walls where the owner changes (hinge line and elevon ends), and at the open trailing edge
      if (j < nv - 2 && cellOwner(i, j + 1) !== ow) { // hinge: wall at chord station j+1 on both sides
        quad(part(ow), P3(top, i, j + 1), P3(bot, i, j + 1), P3(bot, i + 1, j + 1), P3(top, i + 1, j + 1));
        quad(part(cellOwner(i, j + 1)), P3(top, i + 1, j + 1), P3(bot, i + 1, j + 1), P3(bot, i, j + 1), P3(top, i, j + 1));
      }
      if (i < nx - 2 && cellOwner(i + 1, j) !== ow) {
        quad(part(ow), P3(top, i + 1, j), P3(top, i + 1, j + 1), P3(bot, i + 1, j + 1), P3(bot, i + 1, j));
        quad(part(cellOwner(i + 1, j)), P3(bot, i + 1, j), P3(bot, i + 1, j + 1), P3(top, i + 1, j + 1), P3(top, i + 1, j));
      }
      if (j === nv - 2) quad(pp, P3(top, i, nv - 1), P3(bot, i, nv - 1), P3(bot, i + 1, nv - 1), P3(top, i + 1, nv - 1));
      if (j === 0) quad(pp, P3(top, i + 1, 0), P3(bot, i + 1, 0), P3(bot, i, 0), P3(top, i, 0));
    }
    const geoOf = (pp, xf) => {
      // weld equal positions within a sheet into one indexed vertex so the skin shades smoothly
      const map = new Map(), pos = [], idx = [], src = pp.pos;
      for (let k = 0; k < src.length / 3; k++) {
        const x = src[k * 3], y = src[k * 3 + 1], z = src[k * 3 + 2], key = pp.sh[k] + ":" + Math.round(x * 2000) + "," + Math.round(y * 2000) + "," + Math.round(z * 2000);
        let id = map.get(key); if (id == null) { id = pos.length / 3; pos.push(x, y, z); map.set(key, id); } idx.push(id);
      }
      // drop triangles that collapsed to nothing (zero-thickness edges)
      const keep = []; for (let k = 0; k < idx.length; k += 3) { const a = idx[k], b = idx[k + 1], c = idx[k + 2]; if (a !== b && b !== c && a !== c) keep.push(a, b, c); }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(keep);
      if (xf) geo.applyMatrix4(xf);
      geo.computeVertexNormals();
      return geo;
    };
    // airframe: weld shared vertices so the blended surface shades smoothly; edges stay creased (top/bottom unshared)
    const main = new THREE.Mesh(geoOf(parts.get(0)), M.body); main.castShadow = true; main.receiveShadow = true;
    g.add(main);
    const U = g.userData; U._surf = U._surf || {};
    (o.elevons || []).forEach((e, ei) => {
      for (const s of [1, -1]) {
        const pp = parts.get(ei * 2 + (s > 0 ? 0 : 1) + 1); if (!pp) continue;
        const hp = (x) => { const ax = Math.abs(x), z = LE(ax) + e.k * (TE(ax) - LE(ax)); return V3(x, yOff(x), z); };
        const p0 = hp(s * e.x0), p1 = hp(s * e.x1), h = p1.clone().sub(p0).normalize(); if (h.x < 0) h.negate();
        const Y = V3(0, 1, 0).addScaledVector(h, -h.y).normalize(), Z = V3().crossVectors(h, Y);
        const basis = new THREE.Matrix4().makeBasis(h, Y, Z).setPosition(p0.clone().lerp(p1, 0.5));
        const hinge = new THREE.Group(); basis.decompose(hinge.position, hinge.quaternion, V3());
        const mov = new THREE.Group(); hinge.add(mov); g.add(hinge);
        const m = new THREE.Mesh(geoOf(pp, basis.clone().invert()), M.body); m.castShadow = true; mov.add(m);
        (U._surf[e.list] = U._surf[e.list] || []).push({ grp: mov, s, kind: e.list === "flaps" ? "flap" : "aileron" });
      }
    });
    return main;
  }
  /** flattened, shielded nozzle with its plume */
  function flatNozzle(g, M, x, y, z, w, h, o = {}) {
    engine(g, M, Math.min(w, h) * 0.55, x, y, z, Object.assign({ noNozzle: true }, o));
    const n = box(g, w * 1.15, h, w * 0.9, x, y, z - w * 0.45, M.metal);
    const lipT = box(g, w * 1.3, 0.05, w * 0.5, x, y + h * 0.55, z - w * 0.15, M.trim); // upper shield lip
    return [n, lipT];
  }
  /** a darkened intake mouth: a slim wedge set into the skin */
  function intake(g, M, x, y, z, w, h, len, tilt = 0) {
    // the inlet face only: a dark, shallow wedge half sunk into the skin, so it reads as an opening, not a block
    const m = box(g, w, h, Math.min(len, 0.35), x, y, z - len / 2, M.dark); m.rotation.z = tilt; return m;
  }

  /* ======================= the designs ======================= */
  // F-47 (NGAD) interpretation: tailless cranked kite, canards with dihedral, chined nose, shielded twin nozzles
  B.ngad = (g, M) => {
    blended(g, M, {
      le: [[0, -10.6], [0.7, -7.6], [1.5, -4.2], [2.3, -1.6], [7.2, 4.0]],
      te: [[0, 9.2], [1.5, 10.0], [3.0, 8.5], [7.2, 6.2]],
      body: [[-10.6, 0, 0, 0], [-8.8, 0.55, 0.32, 0.28], [-6.5, 0.95, 0.62, 0.48], [-4.2, 1.35, 0.95, 0.62], [-1, 1.85, 0.82, 0.7], [3, 2.0, 0.72, 0.68], [7.5, 1.75, 0.55, 0.52], [10, 1.4, 0.38, 0.36]],
      t: 0.042, cap: 6.5, dih: 0.02, dihFrom: 2,
      elevons: [{ x0: 4.3, x1: 6.9, k: 0.7, list: "ailerons" }, { x0: 1.7, x1: 2.95, k: 0.72, list: "flaps" }]
    });
    blob(g, 0.5, 0.6, 2.1, 0, 1.18, -5.0, M.glass);
    moving(g, [[0.9, -6.85], [3.2, -5.85], [3.2, -5.35], [0.9, -5.15]], 0.07, M.body, -6.3, { y: 0.3, canard: true, dihedral: 0.3 });
    for (const s of [1, -1]) intake(g, M, s * 1.55, -0.35, -2.6, 0.7, 0.5, 2.4, s * 0.35);
    flatNozzle(g, M, 0.85, 0.05, 9.75, 0.95, 0.42); flatNozzle(g, M, -0.85, 0.05, 9.75, 0.95, 0.42);
    cockpit(g, 1.15, -5.0); tips(g, 7.1, 0.12, 5.1);
  };
  // GCAP interpretation: big delta with outward-canted twin fins and a broad blended body
  B.gcap = (g, M) => {
    blended(g, M, {
      le: [[0, -10.9], [0.9, -7.4], [1.9, -3.6], [8.2, 4.6]],
      te: [[0, 9.6], [2.2, 9.9], [8.2, 6.4]],
      body: [[-10.9, 0, 0, 0], [-9, 0.6, 0.36, 0.3], [-6.6, 1.0, 0.68, 0.5], [-4, 1.45, 0.98, 0.66], [0, 2.05, 0.86, 0.72], [5, 2.05, 0.74, 0.68], [9.7, 1.5, 0.46, 0.42]],
      t: 0.04, cap: 7,
      elevons: [{ x0: 5.0, x1: 7.9, k: 0.68, list: "ailerons" }, { x0: 2.4, x1: 4.6, k: 0.7, list: "flaps" }]
    });
    blob(g, 0.52, 0.6, 2.1, 0, 1.22, -5.2, M.glass);
    finPair(g, [[5.4, 0], [7.6, 2.2], [8.7, 2.2], [9.2, 0]], M.body, 1.9, 0.72, { y: 0.55, thick: 0.12 });
    for (const s of [1, -1]) intake(g, M, s * 1.75, -0.45, -2.8, 0.75, 0.55, 2.6, s * 0.3);
    flatNozzle(g, M, 0.95, 0.0, 10.0, 1.0, 0.48); flatNozzle(g, M, -0.95, 0.0, 10.0, 1.0, 0.48);
    cockpit(g, 1.2, -5.2); tips(g, 8.1, 0, 5.5);
  };
  // FCAS NGF interpretation: slim tailless lambda wing (swept inboard, forward-swept outer trailing edge)
  B.fcas = (g, M) => {
    blended(g, M, {
      le: [[0, -9.6], [0.7, -6.6], [1.4, -3.2], [3.6, 0.6], [7.2, 2.2]],
      te: [[0, 8.6], [1.3, 9.4], [3.6, 6.8], [7.2, 3.6]],
      body: [[-9.6, 0, 0, 0], [-7.8, 0.5, 0.32, 0.27], [-5.6, 0.9, 0.62, 0.46], [-3.2, 1.25, 0.88, 0.58], [0.5, 1.7, 0.74, 0.62], [5, 1.6, 0.6, 0.55], [8.8, 1.2, 0.36, 0.34]],
      t: 0.04, cap: 6,
      elevons: [{ x0: 4.4, x1: 6.8, k: 0.66, list: "ailerons" }, { x0: 1.8, x1: 4.1, k: 0.7, list: "flaps" }]
    });
    blob(g, 0.46, 0.56, 1.9, 0, 1.08, -4.4, M.glass);
    for (const s of [1, -1]) intake(g, M, s * 1.3, 0.55, -1.8, 0.75, 0.36, 2.0, -s * 0.45); // dorsal-side intakes
    flatNozzle(g, M, 0.75, 0.0, 9.0, 0.85, 0.38); flatNozzle(g, M, -0.75, 0.0, 9.0, 0.85, 0.38);
    cockpit(g, 1.05, -4.4); tips(g, 6.9, 0, 4.1);
  };
  // J-36 interpretation: large tailless cropped diamond, tandem two-seat canopy, three engines (one dorsal intake)
  B.j36 = (g, M) => {
    blended(g, M, {
      le: [[0, -11.2], [1.0, -7.4], [2.4, -3.0], [9.6, 3.0]],
      te: [[0, 9.9], [2.6, 9.6], [9.6, 4.9]],
      body: [[-11.2, 0, 0, 0], [-9.2, 0.62, 0.38, 0.3], [-6.8, 1.1, 0.78, 0.52], [-3.5, 1.7, 1.0, 0.72], [1, 2.4, 0.98, 0.8], [6, 2.4, 0.82, 0.72], [9.9, 1.9, 0.52, 0.5]],
      t: 0.038, cap: 7.5,
      elevons: [{ x0: 6.0, x1: 9.3, k: 0.62, list: "ailerons" }, { x0: 3.0, x1: 5.6, k: 0.66, list: "flaps" }]
    });
    blob(g, 0.55, 0.6, 3.1, 0, 1.3, -5.4, M.glass);
    intake(g, M, 0, 1.3, -0.6, 1.1, 0.42, 2.6); // dorsal intake for the centre engine
    for (const s of [1, -1]) intake(g, M, s * 2.0, -0.55, -3.2, 0.8, 0.55, 2.8, s * 0.3);
    flatNozzle(g, M, 0, 0.22, 10.05, 0.95, 0.42); flatNozzle(g, M, 1.35, -0.08, 9.9, 0.95, 0.42); flatNozzle(g, M, -1.35, -0.08, 9.9, 0.95, 0.42);
    cockpit(g, 1.25, -6.0); tips(g, 9.5, 0, 5.2);
  };
  // carrier UCAV (loyal wingman): cranked-kite flying wing, no cockpit, one buried engine
  B.ucav = (g, M) => {
    blended(g, M, {
      le: [[0, -5.8], [1.4, -3.4], [2.9, -1.0], [9.4, 1.9]],
      te: [[0, 5.2], [2.4, 2.3], [9.4, 2.9]],
      body: [[-5.8, 0, 0, 0], [-4.4, 0.6, 0.38, 0.22], [-2.2, 1.1, 0.62, 0.34], [0.5, 1.3, 0.58, 0.32], [3.5, 1.0, 0.34, 0.24], [5.2, 0.6, 0.16, 0.14]],
      t: 0.05, cap: 4.5, blend: 0.25,
      elevons: [{ x0: 4.6, x1: 7.4, k: 0.62, list: "ailerons" }, { x0: 2.6, x1: 4.4, k: 0.6, list: "flaps" }]
    });
    intake(g, M, 0, 0.6, -2.8, 0.9, 0.3, 1.6);
    flatNozzle(g, M, 0, 0.2, 5.1, 0.8, 0.26);
    cockpit(g, 0.5, -3.5); tips(g, 9.3, 0, 2.4);
  };
  // SR-X Hyperion (hypersonic, rebuilt): long waverider with a sharp ogive planform, twin canted tails, combined-cycle engines
  B.hyperion = (g, M) => {
    blended(g, M, {
      le: [[0, -16], [0.6, -10.5], [1.6, -4], [3.2, 2.6], [5.8, 8.6]],
      te: [[0, 15.2], [2.0, 15.6], [5.8, 11.6]],
      body: [[-16, 0, 0, 0], [-12, 0.6, 0.38, 0.24], [-7, 1.15, 0.78, 0.46], [-1, 1.6, 0.9, 0.82], [8, 1.75, 0.75, 0.95], [15.2, 1.2, 0.4, 0.62]],
      t: 0.03, cap: 9, blend: 0.4,
      elevons: [{ x0: 3.4, x1: 5.5, k: 0.72, list: "ailerons" }]
    });
    blob(g, 0.44, 0.48, 2.4, 0, 1.32, -8.0, M.glass);
    finPair(g, [[9.6, 0], [12.6, 2.4], [13.8, 2.4], [14.6, 0]], M.body, 1.35, 0.45, { y: 0.6, thick: 0.12 });
    for (const s of [1, -1]) { intake(g, M, s * 1.05, -0.88, 1.0, 1.0, 0.46, 5.0); flatNozzle(g, M, s * 1.05, -0.5, 15.5, 1.05, 0.62, { color: 0x4cc8ff, core: 0xeefcff }); }
    cockpit(g, 1.3, -8.0); tips(g, 5.7, 0, 10.0);
  };
  // Jet City original: JC-7 Stormkite — tailless W-planform with sharply out-canted ruddervators and one big engine
  B.stormkite = (g, M) => {
    blended(g, M, {
      le: [[0, -8.2], [0.6, -5.6], [1.3, -2.6], [6.4, 2.4]],
      te: [[0, 6.6], [1.2, 7.4], [3.2, 4.6], [5.0, 5.6], [6.4, 4.4]],
      body: [[-8.2, 0, 0, 0], [-6.6, 0.48, 0.3, 0.24], [-4.6, 0.82, 0.6, 0.42], [-2, 1.05, 0.84, 0.55], [2, 1.15, 0.66, 0.55], [6.8, 0.95, 0.5, 0.45]],
      t: 0.045, cap: 5,
      elevons: [{ x0: 3.5, x1: 6.0, k: 0.66, list: "ailerons" }, { x0: 1.4, x1: 3.0, k: 0.68, list: "flaps" }]
    });
    blob(g, 0.48, 0.58, 1.7, 0, 1.08, -3.9, M.glass);
    finPair(g, [[3.4, 0], [5.4, 1.7], [6.3, 1.7], [6.6, 0]], M.trim, 0.9, 0.95, { y: 0.4, thick: 0.1 });
    intake(g, M, 0, -0.62, -2.4, 1.2, 0.36, 2.2);
    engine(g, M, 0.62, 0, 0.0, 7.4);
    cockpit(g, 1.05, -3.9); tips(g, 6.3, 0, 3.4);
  };
  // Jet City original: JC-12 Razorback — long-range interceptor, slender double delta, canards, one tall fin, twin engines
  B.razorback = (g, M) => {
    blended(g, M, {
      le: [[0, -12.4], [0.8, -8.0], [1.5, -3.0], [2.4, 1.2], [6.6, 6.6]],
      te: [[0, 10.4], [1.4, 10.6], [6.6, 8.4]],
      body: [[-12.4, 0, 0, 0], [-10, 0.48, 0.34, 0.3], [-7.2, 0.88, 0.7, 0.55], [-3.5, 1.2, 0.86, 0.66], [3, 1.45, 0.78, 0.7], [10.4, 1.25, 0.6, 0.55]],
      t: 0.032, cap: 8,
      elevons: [{ x0: 3.6, x1: 6.4, k: 0.74, list: "ailerons" }, { x0: 1.6, x1: 3.4, k: 0.74, list: "flaps" }]
    });
    blob(g, 0.45, 0.56, 2.3, 0, 1.12, -6.2, M.glass);
    moving(g, [[0.8, -8.1], [2.4, -7.3], [2.4, -6.85], [0.8, -6.65]], 0.07, M.body, -7.6, { y: 0.25, canard: true });
    fin(g, [[5.0, 0], [8.8, 3.6], [10.2, 3.6], [10.4, 0]], M.trim, { y: 0.6, thick: 0.14 });
    for (const s of [1, -1]) { intake(g, M, s * 1.25, -0.55, -3.6, 0.6, 0.62, 2.8); engine(g, M, 0.6, s * 0.72, -0.05, 11.0); }
    cockpit(g, 1.1, -6.2); tips(g, 6.5, 0, 7.6);
  };

  /* ======================= catalog ======================= */
  const CAT = RJ.CATEGORIES, fi = CAT.findIndex((c) => c[0] === "future");
  CAT.splice(fi >= 0 ? fi : CAT.length, 0, ["sixth", "Sixth-generation concepts (fictional interpretations)"]);
  const fut = (id, o, inertia) => RJ.addAircraft(id, Object.assign({ unlock: { start: true }, sound: { type: "jet", pitch: 0.95 } }, o), inertia);
  const FI = "Fictional interpretation by Jet City, not the real aircraft: ";
  fut("ngad", { name: "F-47 (NGAD) — Jet City interpretation", short: "F-47*", cat: "sixth", role: "Sixth-gen air dominance (fictional interpretation)", status: "Fictional · based on public renders", year: 2035,
    desc: FI + "the USAF's F-47 is still secret. Drawn as a tailless cranked kite with dihedral canards and shielded engines. Very stealthy, very long-legged, quick to lock.",
    colors: { body: 0x4f565d, trim: 0x3e4449, glass: 0x8f7a3a }, build: "ngad", noPilot: false,
    flight: { vmax: 640, ref: 12000, mil: 9.2, ab: 15.5, vstall: 56, gmax: 9, roll: 260, pitch: 38, yaw: 18, ind: 0.55, eng: "jet", tvc: true },
    hp: 150, stealth: 2.4, radar: 15000, gun: { name: "Internal 20 mm cannon", rate: 90, dmg: 6.5, heat: 0.009, spread: 0.002, speed: 1050 },
    msl: { n: 6, name: "Long-range missiles (fictional)", lock: 0.6, cone: 55, range: 12000 }, flares: 30 }, 1.0);
  fut("gcap", { name: "GCAP — Jet City interpretation", short: "GCAP*", cat: "sixth", role: "Sixth-gen heavy fighter (fictional interpretation)", status: "Fictional · UK-Italy-Japan programme", year: 2035,
    desc: FI + "the UK-Italy-Japan GCAP fighter is not finalised. Drawn as a big delta with out-canted twin fins: huge internal fuel, a deep weapons bay and a powerful radar.",
    colors: { body: 0x8b96a1, trim: 0x67727d, glass: 0x8f7a3a }, build: "gcap",
    flight: { vmax: 630, ref: 12000, mil: 8.8, ab: 15.0, vstall: 55, gmax: 9, roll: 240, pitch: 36, yaw: 20, ind: 0.6, eng: "jet" },
    hp: 165, stealth: 2.2, radar: 16000, gun: null, msl: { n: 8, name: "Long-range missiles (fictional)", lock: 0.65, cone: 50, range: 13000 }, flares: 30 }, 1.15);
  fut("fcas", { name: "FCAS NGF — Jet City interpretation", short: "NGF*", cat: "sixth", role: "Sixth-gen tailless fighter (fictional interpretation)", status: "Fictional · France-Germany-Spain programme", year: 2040,
    desc: FI + "the European Next Generation Fighter is a concept. Drawn as a slim tailless lambda wing: the stealthiest shape here, agile in roll, steered by split elevons.",
    colors: { body: 0x5d6b7b, trim: 0x465260, glass: 0x8f7a3a }, build: "fcas",
    flight: { vmax: 620, ref: 12000, mil: 8.6, ab: 14.6, vstall: 57, gmax: 9, roll: 280, pitch: 37, yaw: 16, ind: 0.55, eng: "jet", tvc: true },
    hp: 140, stealth: 2.6, radar: 14000, gun: null, msl: { n: 6, name: "Missiles (fictional)", lock: 0.65, cone: 50, range: 11000 }, flares: 30 }, 0.95);
  fut("j36", { name: "J-36 — Jet City interpretation", short: "J-36*", cat: "sixth", role: "Tailless three-engine heavy fighter (fictional interpretation)", status: "Fictional · based on 2024 sightings", year: 2035,
    desc: FI + "the Chinese type seen flying in 2024 has no official data. Drawn as a huge cropped-diamond flying wing with three engines (one fed by a dorsal intake) and a tandem cockpit: fast, long-ranged, not a dogfighter.",
    colors: { body: 0x3e4347, trim: 0x2f3337, glass: 0x8f7a3a }, build: "j36",
    flight: { vmax: 680, ref: 13000, mil: 8.4, ab: 15.0, vstall: 60, gmax: 7, roll: 170, pitch: 26, yaw: 12, ind: 0.85, eng: "jet" },
    hp: 210, stealth: 2.4, radar: 17000, gun: null, msl: { n: 10, name: "Very-long-range missiles (fictional)", lock: 0.75, cone: 45, range: 15000, speed: 1350 }, flares: 40, bombs: 8, sound: { type: "jet", pitch: 0.8 } }, 1.8);
  fut("ucav", { name: "MQ-X Wingman UCAV", short: "MQ-X*", cat: "sixth", role: "Uncrewed collaborative combat aircraft (fictional)", status: "Fictional · loyal-wingman concept", year: 2032,
    desc: "Fictional uncrewed combat aircraft in the spirit of today's loyal-wingman programmes: a cranked-kite flying wing with no cockpit, a buried engine and a stealthy dorsal intake. You fly it from the ground station.",
    colors: { body: 0x7b8188, trim: 0x61676e, glass: 0x1a2430 }, build: "ucav", noPilot: true,
    flight: { vmax: 300, ref: 11000, mil: 6.0, ab: 0, vstall: 52, gmax: 7, roll: 160, pitch: 24, yaw: 10, ind: 0.8, eng: "fan" },
    hp: 90, stealth: 2.6, radar: 9000, gun: null, msl: { n: 4, name: "Missiles (fictional)", lock: 0.8, cone: 40, range: 8000 }, flares: 20, bombs: 4, sound: { type: "fan", pitch: 1.15 } }, 1.1);
  fut("stormkite", { name: "JC-7 Stormkite", short: "JC-7", cat: "future", role: "Jet City original · tailless dogfighter", status: "Fictional · Jet City design", year: 2048,
    desc: "A Jet City original: W-planform flying wing with two sharply out-canted ruddervators and one big engine. Feather-light, flicks into rolls and pivots on its elevons.",
    colors: { body: 0x3b4450, trim: 0xd0532a, glass: 0x8f7a3a }, build: "stormkite",
    flight: { vmax: 560, ref: 10000, mil: 9.0, ab: 15.5, vstall: 50, gmax: 10, roll: 330, pitch: 44, yaw: 24, ind: 0.45, eng: "jet", tvc: true },
    hp: 115, stealth: 1.9, radar: 9000, gun: { name: "Rotary 20 mm cannon", rate: 100, dmg: 6, heat: 0.009, spread: 0.0022, speed: 1050 },
    msl: { n: 6, name: "Short-range missiles (fictional)", lock: 0.75, cone: 60, range: 6000 }, flares: 30, sound: { type: "jet", pitch: 1.1 } }, 0.8);
  fut("razorback", { name: "JC-12 Razorback", short: "JC-12", cat: "future", role: "Jet City original · Mach 2.6 interceptor", status: "Fictional · Jet City design", year: 2044,
    desc: "A Jet City original: slender double-delta interceptor with canards and one tall fin. Built to sprint to a contact and shoot from far away; heavy in a turning fight.",
    colors: { body: 0xc9ced3, trim: 0x2b3a55, glass: 0x5d6f80 }, build: "razorback",
    flight: { vmax: 780, ref: 15000, mil: 8.0, ab: 16.0, vstall: 70, gmax: 7.5, roll: 220, pitch: 28, yaw: 18, ind: 0.7, eng: "jet" },
    hp: 150, stealth: 1.2, radar: 16000, gun: null, msl: { n: 6, name: "Long-range missiles (fictional)", lock: 0.9, cone: 40, range: 13000, speed: 1300 }, flares: 30, sound: { type: "jet", pitch: 0.85 } }, 1.3);
  const C = { ngad: 0.05, gcap: 0.1, fcas: 0.05, j36: 0.3, ucav: 0.2, stormkite: 0.05, razorback: 0.4 };
  for (const id in C) A[id].flight.depart = C[id];
  if (A.hyperion) A.hyperion.desc = A.hyperion.desc.replace(/^Fictional design/, "Fictional Jet City design");
})(window.RJ);

/* Jet City — Talcarra, the canyon city: the walls with their terraces, the houses in them, the town on the rim (plan: js/canyon-kit.js). */
(function (RJ) {
  "use strict";
  const CC = RJ.canyon, HM = RJ.homes; if (!CC || !CC.FRONTS || !HM) return;
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, L = LK.L, X = LK.fx, { O, mix, hsh } = W, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, { Y, SET } = CC, { TRIM, FLOOR, WALL, LAMP, GOLD, TURQ, PALE } = CC.C;
  const ROCK = (CC.ROCK = [0.94, 0.58, 0.42]), BAND = (CC.BAND = [1.08, 0.82, 0.62]), COPE = (CC.COPE = O(L.ashlar, [0.94, 0.72, 0.54], { rep: [6, 6] })), PAVE = (CC.PAVE = O(L.paving, [0.92, 0.66, 0.48], { rep: [6, 6] }));
  CC.cliff = (o) => Object.assign({ c: ROCK, band: BAND, stain: 0.3, rough: 2.7, slope: 0.03, step: 7, big: 2.6, wet: 0 }, o);
  /** Part of the city as a place of its own. mid: where its distance is measured from. All parts share one origin. */
  CC.site = (id, mid, r, load, build, o) => LK.site(Object.assign({ id: "talcarra" + (id ? "-" + id : ""), name: "TALCARRA", x: CC.X0, y: 0, z: CC.Z0, rot: 0, mx: CC.X0 + mid[0], mz: CC.Z0 + mid[1], r, load, cells: 420, build }, o));
  const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), mat = (i) => new THREE.Matrix4().compose(_p.set(i.x, i.y, i.z), _q.setFromEuler(_e.set(0, i.ry || 0, 0)), _s.set(i.s || 1, (i.s || 1) * (i.sy || 1), i.s || 1));
  /** Copies of the shared models. Small blocks change their stage of detail on their own; a whole quarter (o.big metres) that is far away
   *  is one single mesh. list of { id, x, y, z, ry, s, sy, c }. */
  CC.put = async function (S, list, o) {
    o = Object.assign({ cell: 200, tall: 116, big: 400, dist: [[90, 120, 190, 240][LK.q()], [380, 460, 720, 900][LK.q()], 1e5] }, o); const sort = (l, f) => { const m = new Map(); for (const i of l) { const k = f(i); (m.get(k) || m.set(k, []).get(k)).push(i); } return [...m.values()]; }, col = new THREE.Color(), D = o.dist;
    const ball = (l) => { let x = 0, y = 0, z = 0, r = 0; for (const i of l) { x += i.x / l.length; y += i.y / l.length; z += i.z / l.length; } for (const i of l) r = Math.max(r, Math.hypot(i.x - x, i.y + 25 - y, i.z - z) + 45); return { x, y, z, r }; }, hang = (g, M, e) => { M.forEach((m) => { if (m) { m.visible = false; m.frustumCulled = false; g.add(m); } }); S.group.add(g); e = Object.assign({ g, M, cur: -2 }, e); S.lods.push(e); return e; };
    for (const L0 of sort(list, (i) => Math.floor(i.x / o.big) + "," + Math.floor(i.z / o.big))) {
      const far = []; for (const i of L0) { const G = await HM.geos(i.id); if (G[2]) far.push([G[2], mat(i), i.c]); } await LK.breathe(true); const one = HM.bake(far), q = ball(L0), par = hang(new THREE.Group(), [null, null, one ? new THREE.Mesh(one, LK.material(true)) : null], Object.assign(q, { kids: true, D: [D[0], D[1] + q.r * 0.4, D[2]] })); await LK.breathe(true);
      for (const l of sort(L0, (i) => Math.floor(i.x / o.cell) + "," + Math.floor(i.z / o.cell) + "," + Math.floor((i.y + 1) / o.tall))) { const M = [new THREE.Group(), new THREE.Group(), new THREE.Group()]; for (const a of sort(l, (i) => i.id)) { const G = await HM.geos(a[0].id); G.forEach((g, k) => { if (!g) return; g.userData.shared = true; const im = new THREE.InstancedMesh(g, LK.material(k > 0), a.length); a.forEach((i, n) => { im.setMatrixAt(n, mat(i)); im.setColorAt(n, col.setRGB(...(i.c || [1, 1, 1]))); }); im.frustumCulled = false; im.castShadow = !k && LK.q() > 1; im.receiveShadow = !k; M[k].add(im); }); } hang(new THREE.Group(), M, Object.assign(ball(l), { par, D })); } await LK.breathe(); }
  };

  /* ======================= terraces ======================= */
  const plane = (b, p, q, r, s, y, o) => { const R = o.rep || LK.REP[o.l || 0], f = (a) => [a[0] / R[0], -a[1] / R[1]], v = (a) => [a[0], y, a[1]], a = (q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]); if (a < 0) b.quad(v(p), v(q), v(r), v(s), Object.assign({}, o, { n: [0, 1, 0], uv: [f(p), f(q), f(r), f(s)] })); else b.quad(v(q), v(p), v(s), v(r), Object.assign({}, o, { n: [0, 1, 0], uv: [f(q), f(p), f(s), f(r)] })); };
  CC.plane = plane;
  /** The floor of a terrace between two lines, with a kerb wall along the front. L0, L1: lines of points in the order of b.cliff. */
  CC.terrace = function (b, L0, L1, y, o) {
    o = o || {}; let u = 0; const dn = o.deep || 2.6, h = o.wall == null ? 1.5 : o.wall; for (let i = 0; i < L0.length - 1; i++) { const p = L0[i], q = L0[i + 1], r = L1[i + 1], s = L1[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, nx = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, R = COPE.rep, e = u + l; plane(b, p, q, r, s, y, o.floor || PAVE);
      b.quad([p[0], y - dn, p[1]], [q[0], y - dn, q[1]], [q[0], y + h, q[1]], [p[0], y + h, p[1]], Object.assign({}, COPE, { n: [nx, 0, nz], uv: [[u / R[0], 0], [e / R[0], 0], [e / R[0], (dn + h) / R[1]], [u / R[0], (dn + h) / R[1]]] })); u = e;
      if (b.lod > 1) continue; const P = [p[0] - nx * 0.9, p[1] - nz * 0.9], Q = [q[0] - nx * 0.9, q[1] - nz * 0.9]; plane(b, p, q, Q, P, y + h, TRIM); b.quad([Q[0], y, Q[1]], [P[0], y, P[1]], [P[0], y + h, P[1]], [Q[0], y + h, Q[1]], Object.assign({}, COPE, { n: [-nx, 0, -nz] })); if (!b.lod && i % 2 === 0) { b.box(p[0] - nx * 0.4, y - 0.6, p[1] - nz * 0.4, 1.6, h + 1.5, 1.6, COPE); b.box(p[0] - nx * 0.4, y + h + 0.9, p[1] - nz * 0.4, 2, 0.4, 2, TRIM); } }
  };
  /** Points of a wall line between the feet d0 and d1, in b.cliff order; those in the river gap are left out when cut is set. */
  const line = (w, d0, d1, off, st, cut) => { const n = Math.max(1, Math.round((d1 - d0) / st)), r = []; for (let i = 0; i <= n; i++) { const p = CC.at(w, mix(d0, d1, i / n), off); if (cut && CC.gap(p[0], p[1])) { const q = r[r.length - 1]; if (q) for (let t = 0.1; t < 1; t += 0.1) { const e = [mix(q[0], p[0], t), mix(q[1], p[1], t)]; if (CC.gap(e[0], e[1])) break; r.push(e); } break; } r.push([p[0], p[1]]); } return w === "E" ? r.reverse() : r; };
  CC.wline = line;
  const pair = (w, d0, d1, o0, o1, st, cut) => { const n = Math.max(1, Math.round((d1 - d0) / st)), a = [], b = []; for (let i = 0; i <= n; i++) { const d = mix(d0, d1, i / n), p = CC.at(w, d, o0), q = CC.at(w, d, o1); if (cut && (CC.gap(p[0], p[1]) || CC.gap(q[0], q[1]))) break; a.push([p[0], p[1]]); b.push([q[0], q[1]]); } return w === "E" ? [a.reverse(), b.reverse()] : [a, b]; };
  CC.pair = pair;
  CC.wallpart = (w, d0, d1) => function* (b) {
    const st = [9, 18, 36][b.lod]; for (let k = 0; k < 6; k++) { const l = line(w, d0, d1, SET * (k + 1), 9, k > 0); if (l.length > 1) b.cliff(l, Y[k] - 1.5, Y[k + 1], CC.cliff({ seed: 3 + k * 5 + (w === "W" ? 2 : 0) })); yield; }
    for (let k = 0; k < 7; k++) { const [a, c] = pair(w, d0, d1, SET * k - 2, k < 6 ? SET * (k + 1) + 5 : 242, st, k > 1); if (a.length < 2) continue; CC.terrace(b, a, c, Y[k], k ? null : { deep: 16, wall: 0.6 }); if (k === 6 && b.lod < 3) for (let i = 0; i < c.length - 1; i++) b.quad([c[i + 1][0], Y[6] - 34, c[i + 1][1]], [c[i][0], Y[6] - 34, c[i][1]], [c[i][0], Y[6], c[i][1]], [c[i + 1][0], Y[6], c[i + 1][1]], O(L.rock, ROCK)); yield; }
  };

  /* ======================= who lives where ======================= */
  const TINT = (CC.TINT = [[0.96, 0.62, 0.43], [1.02, 0.75, 0.54], [1.06, 0.87, 0.66], [0.86, 0.5, 0.36], [0.96, 0.66, 0.5], [1.08, 0.94, 0.77], [0.9, 0.56, 0.45]]);
  const wsum = (l) => l.reduce((a, q) => a + q.weight, 0), pick = (l, v) => { v *= wsum(l); for (const q of l) if ((v -= q.weight) <= 0) return q; return l[l.length - 1]; };
  /** Kept free of houses: [wall, from d, to d, lowest and highest storey]. */
  CC.FREE = [];
  const taken = (w, d, k, m) => CC.FREE.some((q) => q[0] === w && d > q[1] - m && d < q[2] + m && k >= q[3] && k <= q[4]);
  /** Each quarter of the city builds in six of the twelve styles: it gets a face of its own, and fewer draw calls. */
  const QS = {}, quarter = (x, z, y) => { const a = Math.floor(x / 200), c = Math.floor(z / 200), e = Math.floor((y + 1) / 116), id = a + "," + c + "," + e; if (!QS[id]) { const l = CC.FRONTS.slice(), r = []; for (let i = 0; i < 6; i++) r.push(l.splice(Math.floor(hsh(a * 3 + i * 7, c * 5 + e * 11 + i) * l.length * 0.9999), 1)[0]); QS[id] = r; } return QS[id]; };
  CC.houses = function (w, d0, d1) {
    const out = []; for (let k = 0; k < 6; k++) { const T = CC.track(w, SET * (k + 1)); let last = null; for (let s = 24 + (k % 2) * 19, n = 0; s < T.len - 20; s += 38.6, n++) { const [x, z, ry, d] = T.at(s), r = hsh(n * 3.1 + k * 17, w === "W" ? 5 : 8); if (d < d0 || d >= d1 || d < 128 || d > CC.LEN[w] - 6 || (k && CC.gap(x, z, 42)) || (!k && CC.gap(x, z, -20)) || taken(w, d, k, 20)) { last = null; continue; } if (r < 0.2) { last = null; continue; } const Q = quarter(x, z, Y[k]); let f = pick(Q, hsh(n + 9, k * 7 + (w === "W" ? 1 : 2))); for (let j = 1; f.id === last && j < 6; j++) f = pick(Q, hsh(n + 77 * j, k + 3)); last = f.id; const g = 0.5 + 0.5 * sin(s / 190 + k * 1.1), t = TINT[Math.floor((g * 0.62 + hsh(n, k + 40) * 0.38) * 6.99)], v = 0.92 + hsh(n, k) * 0.16; out.push({ id: f.id, x, y: Y[k], z, ry, d, k, w, c: t.map((q) => q * v), sy: k === 0 ? 1 : 1 }); } }
    return out;
  };
  CC.rim = function (w, d0, d1) {
    const out = []; [[178, 41, 0], [217, 46, 20]].forEach(([off, st, a], j) => { const T = CC.track(w, off); for (let s = 30 + a, n = 0; s < T.len - 24; s += st, n++) { const [x, z, ry, d] = T.at(s); if (d < d0 || d >= d1 || d < 150 || d > CC.LEN[w] - 12 || CC.gap(x, z, 66) || taken(w, d, 6, 24) || hsh(n, j + 60 + (w === "W" ? 3 : 0)) < 0.2) continue; const f = pick(CC.ROOFS, hsh(n + 5, j * 3 + (w === "W" ? 11 : 12))); out.push({ id: f.id, x, y: Y[6], z, ry: ry + (hsh(n, 3) < 0.25 ? PI : 0), s: 0.94 + hsh(n, 4) * 0.2, c: TINT[[1, 2, 5, 2, 4][Math.floor(hsh(n, 5) * 5)]], d, w }); } });
    return out;
  };
  /** Solid for the jet: the terraces in blocks of 54 m. */
  const solids = (S, w, d0, d1) => { for (let d = d0 + 27; d < d1; d += 54) for (let k = 0; k < 6; k++) { const p = CC.at(w, d, SET * k + 14); if (k > 1 && CC.gap(p[0], p[1], 20)) continue; S.solid(p[0], p[1], 54 * (1 + (w === "W" || d > 1500 ? (SET * k) / 470 : 0)) + 4, 32, Y[k] + (k < 5 ? 3 : 1), p[2]); } };

  /** One stretch of the city: parts [wall, from d, to d]. */
  CC.stretch = async function (S, parts) {
    const lt = [], po = [], hs = []; for (const [w, d0, d1] of parts) {
      const n = Math.max(1, Math.round((d1 - d0) / 420)); for (let i = 0; i < n; i++) await LK.lodBig(S, CC.wallpart(w, mix(d0, d1, i / n), mix(d0, d1, (i + 1) / n)), { dist: [260, 1000, 1e5] }); solids(S, w, d0, d1);
      const H = CC.houses(w, d0, d1), R = CC.rim(w, d0, d1); hs.push(...H, ...R);
      for (const h of H) { const a = sin(h.ry), c = cos(h.ry); if (hsh(h.x, h.z) < 0.5) po.push([h.x + a * 12, h.y + 0.3, h.z + c * 12, 0, 1, 0, 17, 0.62, 0.36, 0.15]); if (hsh(h.z, h.x) < 0.36) po.push([h.x + a * 9.8, h.y + 20, h.z + c * 9.8, a, 0, c, 15, 0.34, 0.19, 0.08, 26]); }
      for (let k = 0; k < 7; k++) { const T = CC.track(w, SET * k + 0.4); for (let s = 8 + (k % 2) * 13; s < T.len; s += 26) { const [x, z, , d] = T.at(s); if (d < d0 || d >= d1 || d < 110 || (k > 1 && CC.gap(x, z, 10))) continue; const c = hsh(s, k) < 0.12 ? [0.3, 0.9, 0.9] : [1, 0.7, 0.36]; lt.push([x, Y[k] + 3.6, z, ...c, 1.5]); } }
      for (const r of R) lt.push([r.x + sin(r.ry) * 15, r.y + 4, r.z + cos(r.ry) * 15, 1, 0.76, 0.44, 1.6]);
    }
    // trees along the terraces: palms by the water, cypresses and broad trees higher up
    const T3 = [[], [], []]; for (const [w, d0, d1] of parts) for (let k = 0; k < 7; k++) { const T = CC.track(w, SET * k + 2.4); for (let s = 14 + (k % 3) * 4, n = 0; s < T.len - 10; s += 12.6, n++) { if (hsh(n, k + (w === "W" ? 21 : 33)) > 0.36) continue; const [x, z, , d] = T.at(s); if (d < d0 || d >= d1 || d < 110 || d > CC.LEN[w] - 8 || (k > 1 && CC.gap(x, z, 12)) || (k < 2 && CC.gap(x, z, 0)) || taken(w, d, k, 8)) continue; const r = hsh(n, k + 71), t = k < 2 ? (r < 0.72 ? 0 : 1) : r < 0.5 ? 1 : r < 0.72 ? 0 : 2, h = [10, 11, 8.4][t] * (0.8 + hsh(n, k + 5) * 0.5), v = 0.86 + hsh(n, 9) * 0.3; T3[t].push({ x, y: Y[k] - 0.1, z, sx: h * (t === 2 ? 0.52 : 1), sy: h * (t === 2 ? 0.62 : 1), ry: n * 1.9, c: [[0.62, 0.86, 0.34], [0.42, 0.66, 0.34], [0.6, 0.76, 0.3]][t].map((q) => q * v) }); } }
    [EK.palm(), EK.cypress(), W.broadleaf()].forEach((g, i) => { if (T3[i].length) W.plant(S, g, T3[i], 900, [40, 330, 3400], true); }); await LK.breathe();
    await CC.put(S, hs); X.lights(S, lt); X.pools(S, po); return hs;
  };
  LK.start(() => {
    const far = LK.q() ? 9000 : 5200;
    CC.south = CC.site("south", [780, 880], 820, far, async (S) => { await CC.stretch(S, [["W", 40, 1640], ["E", 40, 1390]]); if (CC.street) await CC.street(S); if (CC.works) await CC.works(S, true); });
    CC.north = CC.site("north", [-360, -210], 760, far, async (S) => { await CC.stretch(S, [["W", 1640, CC.LEN.W], ["E", 1390, CC.LEN.E]]); if (CC.basin) await CC.basin(S); if (CC.works) await CC.works(S, false); });
  });
})(window.RJ);

/* Jet City — Starwick, part 2: the roller coasters. Turns the engineered lines of park-tracks.js into rails, spines, ties, lights,
 * supports with footings and bracing (each one is checked against every track before it is placed), lift chains, launch and brake
 * fins, walkways and stations, and runs the trains: cars are placed by the exact track frame at their own distance along the rails,
 * and the distance is a pure function of the park clock, so nothing drifts. */
(function (RJ) {
  "use strict";
  const PK = RJ.park, T = RJ.ptrack; if (!PK || !T || !window.THREE) return;
  const G = PK.g, S = PK.S, { lerp, clamp, smooth, hash, TAU } = PK.util, { TH } = PK.K;
  const ST = (PK.STYLE = { // land, colours: rails, spine, supports, lights; heart above rails
    quick: { land: 1, rail: 0xf4f0ff, spine: 0xff2f92, sup: 0x2b2f6b, led: 0x40e8ff, led2: 0xff3fd0, hl: 2.3, body: 0x18e0ff, trim: 0xff2f92 },
    anvil: { land: 2, rail: 0xd8d4d0, spine: 0xe0521a, sup: 0x3c3a40, led: 0xff7a22, led2: 0xffc24a, hl: 2.3, body: 0x2c2a30, trim: 0xff6a1e },
    rook: { land: 3, rail: 0xe8eef4, spine: 0x2d6cc4, sup: 0xe9edf2, led: 0x9fdcff, led2: 0xffffff, hl: -2.5, body: 0x20408c, trim: 0xffc94a },
    under: { land: 5, rail: 0xe6f2ee, spine: 0x0e9c96, sup: 0xeae4d2, led: 0x36ffe0, led2: 0x3f9cff, hl: 2.2, body: 0x0b6e78, trim: 0xf2b632 },
    wood: { land: 6, rail: 0xb8b2a6, spine: 0x8a5a34, sup: 0xd9c7a2, led: 0xffc070, led2: 0xffe2a8, hl: 2.1, body: 0x8c2f22, trim: 0xe8c25a } });
  const LIST = (PK.coasters = []); const SPOFF = 2.5, GA = 1.75; // spine below the rails, half gauge
  const f9 = new Float64Array(9);
  /* ---- all track points in a grid, for clearance ---- */
  const GR = 24, grid = new Map(), gk = (x, z) => Math.floor(x / GR) * 4096 + Math.floor(z / GR);
  function enter(R, id) { for (let i = 0; i < R.N; i += 3) { const k = gk(R.X[i], R.Z[i]); let l = grid.get(k); if (!l) grid.set(k, (l = [])); l.push(R.X[i], R.Y[i] - R.uy[i] * 1.2, R.Z[i], id, i); } }
  /** Is the straight member a–b at least c metres from every rail, except those within ex metres of track place s of coaster id? */
  function clear(a, b, c, id, s, ex) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.max(1, Math.ceil(L / 4)); for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t), z = lerp(a[2], b[2], t);
      for (let p = -1; p <= 1; p++) for (let q = -1; q <= 1; q++) { const l = grid.get(gk(x + p * GR, z + q * GR)); if (!l) continue; for (let j = 0; j < l.length; j += 5) { const dx = l[j] - x, dy = l[j + 1] - y, dz = l[j + 2] - z; if (dx * dx + dy * dy + dz * dz < c * c) { if (l[j + 3] === id) { const R = LIST[id].R; let d = Math.abs(l[j + 4] * R.ds - s); d = Math.min(d, R.L - d); if (d < ex) continue; } return false; } } } }
    return true;
  }
  PK.trackClear = clear;
  const P3 = (R, i, r, u) => { const n = R.N; i = ((i % n) + n) % n; const rx = R.uy[i] * R.tz[i] - R.uz[i] * R.ty[i], ry = R.uz[i] * R.tx[i] - R.ux[i] * R.tz[i], rz = R.ux[i] * R.ty[i] - R.uy[i] * R.tx[i]; return [R.X[i] + rx * r + R.ux[i] * u, R.Y[i] + ry * r + R.uy[i] * u, R.Z[i] + rz * r + R.uz[i] * u]; };
  PK.trackPoint = P3;
  /** Sweep a round section along sample list I at offset (r, u). */
  function sweep(R, I, r, u, rad, seg, c, k, uvs) {
    const n = I.length; G.room(n * (seg + 1), n * seg * 6); let base = -1; for (let q = 0; q < n; q++) { const i = ((I[q] % R.N) + R.N) % R.N, rx = R.uy[i] * R.tz[i] - R.uz[i] * R.ty[i], ry = R.uz[i] * R.tx[i] - R.ux[i] * R.tz[i], rz = R.ux[i] * R.ty[i] - R.uy[i] * R.tx[i], x0 = R.X[i] + rx * r + R.ux[i] * u, y0 = R.Y[i] + ry * r + R.uy[i] * u, z0 = R.Z[i] + rz * r + R.uz[i] * u; let b0 = -1;
      for (let j = 0; j <= seg; j++) { const w = (j + 0.5) / seg * TAU, a = Math.cos(w), b = Math.sin(w), nx = rx * a + R.ux[i] * b, ny = ry * a + R.uy[i] * b, nz = rz * a + R.uz[i] * b, v = G.vert(x0 + nx * rad, y0 + ny * rad, z0 + nz * rad, nx, ny, nz, uvs ? j / seg : I[q] * R.ds, uvs ? I[q] * R.ds : w * rad, c, k); if (!j) b0 = v; }
      if (base >= 0) for (let j = 0; j < seg; j++) { G.tri(base + j, b0 + j + 1, base + j + 1); G.tri(base + j, b0 + j, b0 + j + 1); } base = b0; }
  }
  /** Sample indices from i0 to i1, denser where the track bends or rolls. */
  function samples(R, i0, i1, fine) { const o = [i0]; let i = i0; while (i < i1) { const j = ((i % R.N) + R.N) % R.N, k = (j + 4) % R.N, b = Math.hypot(R.tx[k] - R.tx[j], R.ty[k] - R.ty[j], R.tz[k] - R.tz[j]) + 0.8 * Math.hypot(R.ux[k] - R.ux[j], R.uy[k] - R.uy[j], R.uz[k] - R.uz[j]); i = Math.min(i1, i + Math.round(clamp((fine ? 0.2 : 0.42) / (b / 4 + 1e-4), fine ? 2 : 3, fine ? 9 : 15))); o.push(i); } return o; }

  /* ---- supports ---- */
  function legs(c, a, b, r, seg) { G.tube(c, S.METAL, [a, b], r * 1.15, seg || 6, { r1: r * 0.8 }); G.solidCap(a, b, r + 0.5); foot(a, r); }
  function foot(a, r) { G.cell(1, () => { G.box(0xb9b4aa, S.STONE, a[0], -0.2, a[2], r * 4.4, 1.3, r * 4.4); G.cyl(0x6c7076, S.METAL, a[0], 1.1, a[2], r * 1.7, 0.35, 8); for (let i = 0; i < 4; i++) G.box(0x33363a, S.METAL, a[0] + (i & 1 ? 1 : -1) * r * 1.25, 1.4, a[2] + (i & 2 ? 1 : -1) * r * 1.25, 0.3, 0.4, 0.3); }, a[0], a[2]); }
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  function frame2(c, a0, a1, b0, b1, w, step) { // ladder with crosses between two legs
    const H = Math.abs(a1[1] - a0[1]), n = Math.max(1, Math.round(H / step)); for (let i = 0; i < n; i++) { const p = mix3(a0, a1, i / n), q = mix3(b0, b1, i / n), p1 = mix3(a0, a1, (i + 1) / n), q1 = mix3(b0, b1, (i + 1) / n); if (i) G.beam(c, S.METAL, p, q, w); G.beam(c, S.METAL, p, q1, w * 0.72); G.beam(c, S.METAL, q, p1, w * 0.72); } }
  function supports(C) {
    const R = C.R, st = C.st, id = LIST.indexOf(C), sg = st.hl > 0 ? 1 : -1; let s = 12, made = 0, miss = 0; C.sup = [];
    while (s < R.L - 6) {
      let step = 26; let done = false;
      for (const ds of [0, 5, -5, 9, -9, 13]) {
        const i = Math.round((s + ds) / R.ds) % R.N; if (i < 0) continue; const y = R.Y[i], z = R.zoneAt(i * R.ds); if (z.kind === "tunnel" || z.kind === "station" || z.under || y < 3.2) { done = true; step = 14; break; }
        const sp = P3(R, i, 0, -st.hl - sg * SPOFF), oy = -R.uy[i] * sg, l = Math.hypot(R.tx[i], R.tz[i]); let rx, rz; if (l > 0.25) { rx = -R.tz[i] / l; rz = R.tx[i] / l; } else { const q = Math.hypot(R.ux[i], R.uz[i]) || 1; rx = -R.uz[i] / q; rz = R.ux[i] / q; } const fx = l > 0.25 ? R.tx[i] / l : -rz, fz = l > 0.25 ? R.tz[i] / l : rx, H = sp[1], g = (a, b) => [sp[0] + rx * a + fx * b, 0, sp[2] + rz * a + fz * b], S0 = i * R.ds, ok = (a, b, ex) => clear(a, b, 6.2, id, S0, ex) && !PK.noFoot(a[0], a[2]);
        const arm = (q) => G.beam(st.sup, S.METAL, q, P3(R, i, 0, -st.hl - sg * 1.1), 1.1, 1.1);
        if (oy < -0.3) { // spine below: stand on the ground
          const top = [sp[0], sp[1] - 0.6, sp[2]];
          if (H < 58) { const a = g(0, 0); if (!ok(a, [top[0], top[1] - 7, top[2]], 12)) continue; G.cell(0, () => { legs(st.sup, a, top, clamp(0.8 + H * 0.012, 0.9, 1.5), 7); if (Math.abs(R.uy[i]) < 0.88) { const sd = -Math.sign(rx * R.ux[i] + rz * R.uz[i]) || 1, b = g(sd * (5 + H * 0.3), 0); if (ok(b, mix3(b, top, 0.8), 20)) legs(st.sup, b, mix3(a, top, 0.86), 0.7, 6); } }, sp[0], sp[2]); step = 22; }
          else if (H < 165) { const w = 4 + H * 0.15, a = g(w, 0), b = g(-w, 0); if (!ok(a, mix3(a, top, 0.9), 16) || !ok(b, mix3(b, top, 0.9), 16)) continue; G.cell(0, () => { legs(st.sup, a, top, 1.35, 7); legs(st.sup, b, top, 1.35, 7); frame2(st.sup, a, mix3(a, top, 0.86), b, mix3(b, top, 0.86), 0.7, 26); }, sp[0], sp[2]); step = 34; }
          else { const w = 7 + H * 0.105, d = 6 + H * 0.06, q = [g(w, d), g(-w, d), g(-w, -d), g(w, -d)]; const tp = q.map((p, j) => [top[0] + (p[0] - top[0]) * 0.08, top[1] - (j < 2 ? 2 : 2), top[2] + (p[2] - top[2]) * 0.08]); if (q.some((p, j) => !ok(p, mix3(p, tp[j], 0.93), 40))) { if (ds !== 13) continue; const a = g(w, 0), b = g(-w, 0); if (!ok(a, mix3(a, top, 0.93), 30) || !ok(b, mix3(b, top, 0.93), 30)) continue; G.cell(0, () => { legs(st.sup, a, top, 1.9, 7); legs(st.sup, b, top, 1.9, 7); frame2(st.sup, a, mix3(a, top, 0.9), b, mix3(b, top, 0.9), 0.9, 30); }, sp[0], sp[2]); step = 40; }
            else { G.cell(0, () => { for (let j = 0; j < 4; j++) { legs(st.sup, q[j], tp[j], 1.7, 7); frame2(st.sup, q[j], tp[j], q[(j + 1) % 4], tp[(j + 1) % 4], 0.75, 32); } G.beam(st.sup, S.METAL, tp[0], tp[2], 1.6); G.beam(st.sup, S.METAL, tp[1], tp[3], 1.6); for (let j = 0; j < 4; j++) G.beam(st.sup, S.METAL, tp[j], tp[(j + 1) % 4], 1.3); G.beam(st.sup, S.METAL, [top[0], tp[0][1] - 0.6, top[2]], [top[0], top[1] + 0.2, top[2]], 2.4); for (let j = 0; j < 4; j++) G.beam(st.sup, S.METAL, [tp[j][0], tp[j][1] - 0.4, tp[j][2]], [top[0] + (tp[j][0] - top[0]) * 0.22, top[1] + 0.1, top[2] + (tp[j][2] - top[2]) * 0.22], 0.7); }, sp[0], sp[2]); step = 62; } }
        } else if (oy > 0.3) { // spine above: a portal over the train
          const w0 = 8.5, w = w0 + H * 0.1, t = [sp[0], sp[1] + 1.6, sp[2]], A = [t[0] + rx * w0, t[1], t[2] + rz * w0], Bp = [t[0] - rx * w0, t[1], t[2] - rz * w0], a = g(w, 0), b = g(-w, 0); if (!ok(a, A, 11) || !ok(b, Bp, 11)) continue;
          G.cell(0, () => { const r = clamp(0.8 + H * 0.005, 0.9, 1.7); legs(st.sup, a, A, r, 7); legs(st.sup, b, Bp, r, 7); G.beam(st.sup, S.METAL, A, Bp, 1.7, 2.1); G.solidCap(A, Bp, 1.3); arm(t); if (H > 60) { const n = Math.floor(H / 45); for (let j = 1; j <= n; j++) { const k = j / (n + 1), y = H * k; const free = Math.abs(y - R.Y[i]) > 16 && clear(mix3(a, A, k), mix3(b, Bp, k), 7, -1, 0, 0); if (free) G.beam(st.sup, S.METAL, mix3(a, A, k), mix3(b, Bp, k), 1); } } }, sp[0], sp[2]); step = H > 80 ? 40 : 30;
        } else { // on its side: lean in from outside
          const ox = -R.ux[i] * sg, oz = -R.uz[i] * sg, q = Math.hypot(ox, oz) || 1, w = 7 + H * 0.16, mk = (k) => [sp[0] + (ox * w + rx * k * w * 0.8) / q, 0, sp[2] + (oz * w + rz * k * w * 0.8) / q], t = [sp[0] + ox * 0.6, sp[1], sp[2] + oz * 0.6], a = mk(0.6), b = mk(-0.6); if (!ok(a, mix3(a, t, 0.9), 16) || !ok(b, mix3(b, t, 0.9), 16)) continue; G.cell(0, () => { legs(st.sup, a, t, 1.3, 7); legs(st.sup, b, t, 1.3, 7); if (H > 40) frame2(st.sup, a, mix3(a, t, 0.8), b, mix3(b, t, 0.8), 0.7, 26); }, sp[0], sp[2]); step = 34;
        }
        C.sup.push(i); done = true; made++; break;
      }
      if (!done) { miss++; step = 12; } s += step;
    }
    C.supN = made; C.supMiss = miss;
  }
  /** Bases must not stand in water, paths' middles or buildings. */
  PK.noFoot = (x, z) => { const r = Math.hypot(x, z); return r < 1272 || (PK.keepOut && PK.keepOut(x, z)); };

  /* ---- the timber giant ---- */
  function timber(C) {
    const R = C.R, st = C.st, c1 = st.sup, id = LIST.indexOf(C), step = 9, Q = (c, a, b, w) => { const t = G.nrm(G.sub(b, a)), n = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = G.nrm(G.crs(n, t)), h = w / 2, m = [s[0] * h, s[1] * h, s[2] * h]; G.quad(c, S.WOOD, [a[0] - m[0], a[1] - m[1], a[2] - m[2]], [a[0] + m[0], a[1] + m[1], a[2] + m[2]], [b[0] + m[0], b[1] + m[1], b[2] + m[2]], [b[0] - m[0], b[1] - m[1], b[2] - m[2]], [0, 0, 0.6, 6], true); };
    let prev = null; for (let s = 0; s < R.L; s += step) {
      const i = Math.round(s / R.ds) % R.N, z = R.zoneAt(i * R.ds); const l = Math.hypot(R.tx[i], R.tz[i]), rx = -R.tz[i] / l, rz = R.tx[i] / l, c = P3(R, i, 0, -st.hl - 0.6), H = c[1]; if (H < 2 || z.kind === "station") { prev = null; continue; } const w = 3.6, bat = 3.6 + H * 0.2, n = Math.max(1, Math.round(H / 10)), row = [];
      const at = (a, y) => [c[0] + rx * a, y, c[2] + rz * a], tilt = (a) => { const q = P3(R, i, a, -st.hl - 0.7); return [q[0], q[1], q[2]]; }; const okL = (a) => clear(at(a, 0), at(a > 0 ? w : -w, Math.max(1, H - 7)), 5.2, id, s, 40) && !PK.noFoot(at(a, 0)[0], at(a, 0)[2]);
      const e1 = okL(bat) ? bat : okL(w) ? w : null, e2 = okL(-bat) ? -bat : okL(-w) ? -w : null; if (e1 == null && e2 == null) { prev = null; continue; }
      G.cell(0, () => {
        const T1 = tilt(w), T2 = tilt(-w); for (const [e, t, a] of [[e1, T1, w], [e2, T2, -w]]) { if (e == null) continue; if (okL(a)) G.beam(c1, S.WOOD, at(a, 0), t, 0.75); if (e !== a && H > 14) { G.beam(c1, S.WOOD, at(e, 0), [lerp(at(a, 0)[0], t[0], 0.86), H * 0.86, lerp(at(a, 0)[2], t[2], 0.86)], 0.7); if (H > 45) G.beam(c1, S.WOOD, at((e + a) / 2, 0), at(a, H * 0.62), 0.55); } }
        const W = (y, k) => { const f = Math.min(1, y / (H * 0.86)), e = k > 0 ? e1 : e2; return at(lerp(e == null ? (k > 0 ? w : -w) : e, k > 0 ? w : -w, f), y); };
        if (e1 != null && e2 != null) for (let j = 1; j <= n; j++) { const y1 = j / n * H * 0.97, y0 = (j - 1) / n * H * 0.97, a = W(y1, 1), b = W(y1, -1); Q(c1, a, b, 0.55); if ((j + (s / step | 0)) & 1) Q(c1, W(y0, 1), b, 0.42); else Q(c1, W(y0, -1), a, 0.42); row.push([y1, a, b]); }
        if (prev && prev.row.length) { const m = Math.min(prev.row.length, row.length); for (let j = 0; j < m; j++) { const y = row[j][0], q = prev.row.reduce((p, r) => Math.abs(r[0] - y) < Math.abs(p[0] - y) ? r : p); if (Math.abs(q[0] - y) > 7) continue; for (const k of [1, 2]) { Q(c1, q[k], row[j][k], 0.5); if (((s / step | 0) + j) % 3 === 0) Q(c1, q[k], [row[j][k][0], Math.max(0, row[j][k][1] - 10), row[j][k][2]], 0.36); } } }
        G.solidCap([c[0], 0, c[2]], [c[0], Math.max(1, H - 1), c[2]], Math.min(step / 2 + 0.6, 5)); if (H > 40) for (const e of [e1, e2]) if (e != null) G.solidCap(at(e, 0), at(e > 0 ? w : -w, H * 0.86), 1);
      }, c[0], c[2]); prev = { row };
    }
  }

  /* ---- rails, ties, lights ---- */
  function rails(C) {
    const R = C.R, st = C.st, sg = st.hl > 0 ? 1 : -1, chunk = 180, nc = Math.ceil(R.N / chunk), wood = !!C.def.wood;
    for (let q = 0; q < nc; q++) {
      const i0 = Math.round(q / nc * R.N), i1 = Math.round((q + 1) / nc * R.N), I = samples(R, i0, i1), m = (i0 + i1) >> 1;
      G.cell(0, () => {
        for (const a of [-GA, GA]) sweep(R, I, a, -st.hl, 0.34, 4, st.rail, S.METAL);
        if (wood) G.with(0, 0, 255, () => { for (const a of [-GA - 0.1, GA + 0.1]) sweep(R, I, a, -st.hl - 0.75, 0.55, 4, st.spine, S.WOOD); }); else G.with(0, 0, 255, () => sweep(R, I, 0, -st.hl - sg * SPOFF, 1.15, 6, st.spine, S.METAL)); // 255: never thinner than a line on the screen (see VS_MAIN)
        // a band of small lamps along both sides: the whole line glows and runs after dark
        const chase = C.def.wood ? 100 : 70; for (const a of [-1, 1]) G.with(230, a > 0 ? 0 : 128, chase, () => { const o = a * (wood ? 3.9 : 2.5), h = -st.hl - sg * (wood ? 0.4 : 0.5); G.room(I.length * 4, I.length * 12); let b = -1; for (const i of I) { const p = P3(R, i, o, h - 0.22), r = P3(R, i, o, h + 0.22), j = i % R.N, rx = (R.uy[j] * R.tz[j] - R.uz[j] * R.ty[j]) * a, ry = (R.uz[j] * R.tx[j] - R.ux[j] * R.tz[j]) * a, rz = (R.ux[j] * R.ty[j] - R.uy[j] * R.tx[j]) * a, v = G.vert(...p, rx, ry, rz, 0, i * R.ds, a > 0 ? st.led : st.led2, S.BULBS); G.vert(...r, rx, ry, rz, 0.44, i * R.ds, a > 0 ? st.led : st.led2, S.BULBS); if (b >= 0) { G.tri(b, b + 1, v + 1); G.tri(b, v + 1, v); G.tri(b, v + 1, b + 1); G.tri(b, v, v + 1); } b = v; } });
      }, R.X[m], R.Z[m]);
      G.cell(1, () => {
        for (let i = i0; i < i1; i += wood ? 2 : 4) { if (wood) { G.beam(0x9a7448, S.WOOD, P3(R, i, -4.2, -st.hl - 0.45), P3(R, i, 4.2, -st.hl - 0.45), 0.42, 0.3); continue; } const a = P3(R, i, -GA, -st.hl - sg * 0.2), b = P3(R, i, GA, -st.hl - sg * 0.2), c = P3(R, i, 0, -st.hl - sg * (SPOFF - 0.9)); G.beam(st.spine, S.METAL, a, b, 0.36, 0.3); G.beam(st.spine, S.METAL, a, c, 0.34); G.beam(st.spine, S.METAL, b, c, 0.34); }
        if (!wood) for (let i = i0; i < i1; i += 24) { const a = P3(R, i, 0, -st.hl - sg * SPOFF), b = P3(R, i + 1, 0, -st.hl - sg * SPOFF); G.tube(st.spine, S.METAL, [a, b], 1.5, 8); } // bolted flanges
        const wk = (i, a, b) => { const p = P3(R, i, a, -st.hl - (wood ? 0.35 : 0.9)), q = P3(R, i + 4, a, -st.hl - (wood ? 0.35 : 0.9)), p2 = P3(R, i, b, -st.hl - (wood ? 0.35 : 0.9)), q2 = P3(R, i + 4, b, -st.hl - (wood ? 0.35 : 0.9)); a > b ? G.quad(0x8d9298, wood ? S.WOOD : S.METAL, p, q, q2, p2, null, true) : G.quad(0x8d9298, wood ? S.WOOD : S.METAL, p2, q2, q, p, null, true); const h = [R.ux[i % R.N] * 1.1, R.uy[i % R.N] * 1.1, R.uz[i % R.N] * 1.1], o = Math.abs(a) > Math.abs(b) ? [p, q] : [p2, q2]; G.beam(0xf2c23c, S.METAL, [o[0][0] + h[0], o[0][1] + h[1], o[0][2] + h[2]], [o[1][0] + h[0], o[1][1] + h[1], o[1][2] + h[2]], 0.12); G.beam(0xf2c23c, S.METAL, o[0], [o[0][0] + h[0], o[0][1] + h[1], o[0][2] + h[2]], 0.12); };
        for (let i = i0; i < i1; i += 4) { const z = R.zoneAt(i * R.ds).kind; if (z === "lift" || (z === "brake" && R.ty[i % R.N] < 0.5)) { wk(i, 3.1, 4.6); wk(i, -3.1, -4.6); } if (z === "lift" && i % 8 === 0) { const a = P3(R, i, 0, -st.hl + 0.05), b = P3(R, i + 7, 0, -st.hl + 0.05); G.beam(0x24262a, S.METAL, a, b, 0.5, 0.2); } if (z === "launch") { G.beam(0x2a2d34, S.METAL, P3(R, i, 0, -st.hl - 0.5), P3(R, i + 3, 0, -st.hl - 0.5), 0.5, 1.0); } if (z === "brake") { for (const a of [-0.5, 0.5]) G.beam(0xb8bcc2, S.METAL, P3(R, i, a, -st.hl + 0.1), P3(R, i + 2, a, -st.hl + 0.1), 0.12, 0.7); } }
      }, R.X[m], R.Z[m]);
    }
    for (let i = 0; i < R.N; i += 6) { const p = P3(R, i, 0, -st.hl - sg * 1.6), z = R.zoneAt(i * R.ds).kind; if (z !== "tunnel") G.solidCap(p, P3(R, i + 6, 0, -st.hl - sg * 1.6), 2.6); if (i % 24 === 0 && z !== "tunnel" && p[1] < 60) G.pool(p[0], p[2], 34 + p[1] * 0.4, (i / 24) & 1 ? st.led : st.led2, 0.5 * (1 - p[1] / 80)); }
    for (let i = 0, k = 0; i < R.N; i += 9, k++) { if (R.zoneAt(i * R.ds).kind === "tunnel") continue; const p = P3(R, i, k & 1 ? 2.7 : -2.7, -st.hl - sg * 0.4); G.lamp(p[0], p[1], p[2], k & 1 ? st.led : st.led2, wood ? 5 : 5.6, 2, i * 0.05); }
    // hoops of light round the launch, beacons on the summits
    if (C.id === "quick") for (const z of R.zones) if (z.kind === "launch") for (let s = z.s0 + 12; s < R.zend(z) + 60; s += 24) { const i = Math.round(s / R.ds), c = [R.X[i % R.N], R.Y[i % R.N], R.Z[i % R.N]], ring = []; for (let k = 0; k <= 20; k++) { const a = k / 20 * TAU; ring.push(P3(R, i, Math.cos(a) * 11, Math.sin(a) * 11 + 3)); } G.cell(0, () => { G.tube(0x2a2f55, S.METAL, ring, 0.7, 5, { closed: true }); for (let k = 0; k < 20; k++) G.bulbs(k & 1 ? 0xff3fd0 : 0x40e8ff, ring[k].map((v, j) => lerp(v, c[j] + (j === 1 ? 3 : 0), 0.07)), ring[k + 1].map((v, j) => lerp(v, c[j] + (j === 1 ? 3 : 0), 0.07)), 0.9, [R.tx[i % R.N], R.ty[i % R.N], R.tz[i % R.N]], 255, Math.round(s) * 9 % 256, 80); }, c[0], c[2]); for (let k = 0; k < 20; k++) G.solidCap(ring[k], ring[k + 1], 0.8); }
    let hi = 0; for (let i = 0; i < R.N; i++) if (R.Y[i] > R.Y[hi]) hi = i; for (const a of [-4, 4]) { const p = P3(R, hi, a, 2); G.lamp(...p, 0xff3a2a, 9, 6, a); } C.hi = hi;
  }

  /* ---- stations ---- */
  function station(C) {
    const R = C.R, st = C.st, d = C.def, len = d.train.n * d.train.len + 26, i = Math.round(R.stop / R.ds), yaw = Math.atan2(R.tx[i], R.tz[i]), dk = R.Y[i] - (st.hl > 0 ? 1.75 : 3.3), E = st.land === 6 ? { wall: 0x9a5b38, k: S.WOOD, roof: 0x4d6a4a, rk: S.TILE } : st.land === 5 ? { wall: 0xd9cdb0, k: S.STONE, roof: 0x1a7f86, rk: S.TILE } : st.land === 2 ? { wall: 0x5d4a44, k: S.BRICK, roof: 0x35302f, rk: S.METAL } : st.land === 3 ? { wall: 0xe6ebf0, k: S.STONE, roof: 0x35639c, rk: S.METAL } : { wall: 0x23264e, k: S.PAINT, roof: 0x1c1f44, rk: S.METAL };
    const land = PK.map(st.land)(0, 0, 1000), toP = (q) => { const c = Math.cos(yaw), s = Math.sin(yaw), dx = -R.X[i], dz = -R.Z[i]; return dx * c - dz * s > 0 ? 1 : -1; }; void land; const side = toP(); // the plaza side: toward the park's middle
    G.at(R.X[i], 0, R.Z[i], yaw, () => { G.cell(0, () => {
      for (const s of [-1, 1]) { G.box(E.wall, E.k, s * 8.2, 0, 0, 10.6, dk, len, { top: [0xb9a98c, S.PAVE] }); G.solidBox(s * 8.2, 0, 0, 10.6, dk, len); G.box(0xf0c83a, S.PAINT, s * 3.0, dk, 0, 0.35, 0.12, len); }
      const RH = st.hl > 0 ? 11 : 14, H = dk + RH; // roof: arched ribs and a long shell
      const prof = []; for (let k = 0; k <= 10; k++) { const a = lerp(-1, 1, k / 10); prof.push([a * 17, H + (1 - a * a) * 7]); } const gap = 0;
      for (let k = 0; k < 10; k++) { const [x0, y0] = prof[k], [x1, y1] = prof[k + 1]; G.quad(E.roof, E.rk, [x0, y0 + gap, len / 2 + 3], [x1, y1 + gap, len / 2 + 3], [x1, y1, -len / 2 - 3], [x0, y0, -len / 2 - 3]); G.quad(0xe9e2d2, S.PAINT, [x1, y1 - 0.5, len / 2 + 3], [x0, y0 - 0.5, len / 2 + 3], [x0, y0 - 0.5, -len / 2 - 3], [x1, y1 - 0.5, -len / 2 - 3]); }
      G.solidBox(0, H, 0, 34, 7, len + 6); const nr = Math.round(len / 14); for (let k = 0; k <= nr; k++) { const z = -len / 2 + k / nr * len; for (const s of [-1, 1]) { G.box(st.spine, S.METAL, s * 13.1, dk, z, 0.9, RH + 2.4, 0.9); G.beam(st.spine, S.METAL, [s * 13.1, H - 3, z], [s * 7, H + 4.6, z], 0.6); } G.with(200, 0, 0, () => G.box(0xffe2b0, S.NEON, 0, H + 4.6, z, 14, 0.3, 0.4)); }
      for (const s of [-1, 1]) { G.bulbs(st.led, [s * 17.2, H - 0.2, -len / 2 - 3], [s * 17.2, H - 0.2, len / 2 + 3], 1.0, [s, 0, 0], 255, 0, 80); for (let k = 0; k < 10; k++) { const p = prof[k], q = prof[k + 1]; G.bulbs(k & 1 ? st.led : st.led2, [p[0], p[1] + 0.3, s * (len / 2 + 3.1)], [q[0], q[1] + 0.3, s * (len / 2 + 3.1)], 1.1, [0, 0, s], 255, 0, 80); } }
      const uv = G.words(d.name, { w: 640, h: 106, bg: 0x14102a, bg2: 0x241a44, fg: st.led2, edge: st.led, sub: d.sub.toUpperCase() }); for (const s of [side, -side]) { G.sign(s * 13, H + 12.5, 0, s * Math.PI / 2, 78, 13, uv, { one: true, d: 1.4, glow: 255 }); for (let k = -3; k <= 3; k++) G.beam(0x3a3f4c, S.METAL, [s * 12, H + 2, k * 11], [s * 12.4, H + 7, k * 11], 0.6); } G.solidBox(0, H + 6, 0, 28, 13.5, 80);
      for (let k = 0; k < 8; k++) G.pool(side * (14 + (k & 1) * 10), (k / 7 - 0.5) * len, 40, st.led2, 0.8);
      // covered queue: switchbacks on the plaza side, a stair up to the platform, the exit bridge on the other
      const qx = side * 36, qw = 34, qd = Math.min(len, 92); G.box(0xd2c6ac, S.PAVE, qx, 0, 0, qw, 0.35, qd); for (let a = 0; a < 5; a++) for (let b = 0; b < 6; b++) G.box(st.spine, S.METAL, qx + (a / 4 - 0.5) * (qw - 2), 0.3, (b / 5 - 0.5) * (qd - 2), 0.5, 6.2, 0.5); for (let a = 0; a < 4; a++) { const x0 = qx + (a / 4 - 0.5) * qw, x1 = x0 + qw / 4, up = a & 1; G.quad(a & 1 ? 0xf4efe2 : st.spine, S.CLOTH, [x0, 6.5 + (up ? 2.2 : 0), qd / 2], [x1, 6.5 + (up ? 0 : 2.2), qd / 2], [x1, 6.5 + (up ? 0 : 2.2), -qd / 2], [x0, 6.5 + (up ? 2.2 : 0), -qd / 2], null, true); } G.solidBox(qx, 0, 0, qw, 8, qd);
      const n = Math.ceil(dk / 0.5); for (const s of [1, -1]) for (let k = 0; k < n; k++) G.box(0xc9bfa8, S.STONE, s * side * (13.5 + (n - k) * 0.42), k * dk / n, s * (len / 2 - 12), 0.44, dk / n + 0.02, 7);
    }); G.cell(1, () => {
      for (const s of [-1, 1]) { const x = s * 3.6; for (let k = 0; k < d.train.n * 3; k++) { const z = (k / (d.train.n * 3 - 1) - 0.5) * (len - 26); G.box(0xc8ccd2, S.METAL, x, dk, z, 0.12, 1.2, 1.5); } G.rail(0xc8ccd2, [[s * 13.4, dk, -len / 2 + 9], [s * 13.4, dk, len / 2 - 20]], 1.2, 3); }
      const qx = side * 36; for (let k = 0; k < 9; k++) { const x = qx + (k / 8 - 0.5) * 30; G.rail(0xb0b6bd, [[x, 0.35, k & 1 ? -40 : -36], [x, 0.35, k & 1 ? 36 : 40]], 1.1, 5); }
      G.box(0x2c313b, S.PAINT, side * 6, dk, len / 2 - 5, 3, 2.8, 3.4); G.with(160, 0, 0, () => G.box(0xbfe8ff, S.GLASS, side * 6, dk + 1.2, len / 2 - 5, 3.1, 1.2, 3.5)); G.sign(side * 53.5, 6.6, 0, side * Math.PI / 2, 14, 2.4, G.words("ENTRANCE", { w: 300, h: 56, bg: 0x14102a, fg: 0xffe9b0 }), { one: true });
      G.sign(side * 53.5, 2.2, 14, side * Math.PI / 2, 3, 2.4, G.paint(120, 96, (g, w, h) => { g.fillStyle = "#1a2340"; g.fillRect(0, 0, w, h); g.fillStyle = "#ffd23c"; g.font = "900 40px Arial Black"; g.textAlign = "center"; g.fillText(String(20 + Math.round(hash(i, 3) * 60)), w / 2, 48); g.font = "700 18px Arial"; g.fillStyle = "#fff"; g.fillText("MINUTES", w / 2, 78); }), { one: true });
    }); });
    C.deck = { x: R.X[i], z: R.Z[i], y: dk, yaw, len, side };
  }

  /* ---- trains ---- */
  const SHIRT = 70, ARM = 160;
  function rider(x, y, z, s, prone) { // a seated guest (or lying on the stomach for the flyer): shirt colour is chosen per car in the shader
    G.at(x, y, z, 0, () => { const c = [0xe8b48c, 0xc68a5e, 0x8d5a3a, 0xf2c9a4][s % 4], hair = [0x2a1c14, 0x5b3a20, 0xc79a4e, 0x151515, 0x7a2f1a][s % 5], old = G.fx(0, s * 37 % 256, SHIRT); G.box(0xffffff, S.SKIN, 0, -0.35, 0, 0.44, 0.6, 0.26, { nt: false }); G.fx(0, 0, 0); G.box(c, S.SKIN, 0, 0.29, 0.02, 0.2, 0.27, 0.22); G.box(hair, S.SKIN, 0, 0.44, -0.03, 0.25, 0.16, 0.26); if (!prone) G.box([0x2b3a5c, 0x3c3c40, 0x6b5b45][s % 3], S.SKIN, 0, -0.45, 0.28, 0.4, 0.16, 0.6);
      for (const k of [-1, 1]) { G.fx(0, 0, ARM); const p = [[k * 0.24, 0.16, 0], [k * 0.34, 0.86, 0.02]]; const w = 0.055; for (const [ax, az, bx, bz] of [[-w, w, w, w], [w, w, w, -w], [w, -w, -w, -w], [-w, -w, -w, w]]) { const nx = ax + bx, nz = az + bz, n = Math.hypot(nx, nz), v = G.vert(p[0][0] + ax, p[0][1], p[0][2] + az, nx / n, 0, nz / n, 0, 0, c, S.SKIN); G.vert(p[0][0] + bx, p[0][1], p[0][2] + bz, nx / n, 0, nz / n, 0, 0, c, S.SKIN); G.vert(p[1][0] + bx, p[1][1], p[1][2] + bz, nx / n, 0, nz / n, 0, 0.7, c, S.SKIN); G.vert(p[1][0] + ax, p[1][1], p[1][2] + az, nx / n, 0, nz / n, 0, 0.7, c, S.SKIN); G.tri(v, v + 1, v + 2); G.tri(v, v + 2, v + 3); } }
      G.fx(...old); }, 1, prone ? 1.25 : 0);
  }
  PK.rider = rider;
  function car(C, hi, lead) { // one car: heart line at the origin, +z forward
    const b = new PK.Buf(), st = C.st, L = C.def.train.len, w = 4.7; G.into(b, () => { G.room(3000, 6000);
      const fl = st.hl > 0 ? -1.35 : 0, body = st.body, tr = st.trim;
      if (C.def.inverted) { // flyers: a slim beam above, four across on their stomachs
        G.box(body, S.METAL, 0, 1.0, 0, 1.6, 0.8, L - 0.5); if (lead) { G.quad(body, S.METAL, [-0.8, 1, L / 2 - 0.3], [0.8, 1, L / 2 - 0.3], [0, 1.4, L / 2 + 2.6], [0, 1.4, L / 2 + 2.6]); for (const k of [-1, 1]) G.quad(tr, S.PAINT, [k * 0.6, 1.4, L / 2 - 0.6], [k * 0.6, 1.4, -L / 2], [k * 6.5, 2.2, -L / 2 - 1.5], [k * 6.5, 2.2, -L / 2 + 0.5], null, true); } G.with(230, 0, 0, () => { for (const k of [-1, 1]) G.box(st.led, S.NEON, k * 0.85, 1.3, 0, 0.12, 0.16, L - 0.7); });
        for (const z of [L * 0.22, -L * 0.24]) { G.box(tr, S.METAL, 0, 0.7, z - 0.4, w + 0.2, 0.3, 0.4); for (let k = 0; k < 4; k++) { const x = (k - 1.5) * 1.22; if (hi) { G.box(0x20242c, S.PAINT, x, 0.28, z - 0.2, 0.8, 0.22, 1.7); G.box(tr, S.PAINT, x, -0.35, z - 0.1, 0.62, 0.14, 0.5); rider(x, 0.02, z, k + (z > 0 ? 4 : 9), true); } else G.box([0xd84a3a, 0x3a78c8, 0xe0b43a, 0x55a86a][k], S.SKIN, x, -0.25, z, 0.5, 0.5, 1.6); } }
      } else {
        const y0 = fl - 0.25, z0 = -L / 2 + 0.25, z1 = L / 2 - 0.25; G.box(body, S.METAL, 0, y0 - 0.25, 0, w, 0.45, L - 0.4); // tub: floor, flared sides, nose
        for (const k of [-1, 1]) { const a = [k * w / 2, y0, z0], b1 = [k * w / 2, y0, z1], c = [k * (w / 2 + 0.25), y0 + 1.0, z1 - 0.3], d = [k * (w / 2 + 0.25), y0 + 1.15, z0]; k > 0 ? G.quad(body, S.METAL, b1, a, d, c) : G.quad(body, S.METAL, a, b1, c, d); k < 0 ? G.quad(0x1c1e24, S.PAINT, b1, a, d, c) : G.quad(0x1c1e24, S.PAINT, a, b1, c, d); G.with(235, 0, 0, () => G.beam(k > 0 ? st.led : st.led2, S.NEON, [k * (w / 2 + 0.3), y0 + 0.42, z0], [k * (w / 2 + 0.3), y0 + 0.42, z1], 0.12, 0.2)); }
        if (lead) { const n = 8; for (let j = 0; j < n; j++) { const a = lerp(-1, 1, j / n), b1 = lerp(-1, 1, (j + 1) / n), q = (t, y) => [t * w / 2 * (1 - y * 0.1), y0 - 0.2 + y * 1.35, z1 + (1 - t * t) * 1.5 * (1 - y * 0.45)]; G.quad(tr, S.METAL, q(a, 0), q(b1, 0), q(b1, 1), q(a, 1)); G.quad(body, S.METAL, q(a, 1), q(b1, 1), [b1 * w * 0.42, y0 + 1.0, z1 - 0.7], [a * w * 0.42, y0 + 1.0, z1 - 0.7]); } G.with(255, 0, 0, () => { for (const k of [-1, 1]) G.box(0xfff2cc, S.NEON, k * 1.5, y0 + 0.35, z1 + 0.85, 0.6, 0.4, 0.4); }); }
        const rows = 3; for (let r = 0; r < rows; r++) { const z = lerp(z0 + 1.1, z1 - 1.3, r / (rows - 1)); G.box(0x22252c, S.PAINT, 0, y0 + 0.2, z - 0.42, w - 0.35, 1.25, 0.26); if (hi) { G.box(tr, S.PAINT, 0, y0 + 0.2, z + 0.02, w - 0.4, 0.34, 0.6); for (let k = 0; k < 5; k++) { const x = (k - 2) * 0.86; G.box(0x14161b, S.PAINT, x, y0 + 1.42, z - 0.4, 0.5, 0.5, 0.2); G.beam(0xd9dde2, S.METAL, [x - 0.3, y0 + 0.75, z + 0.38], [x + 0.3, y0 + 0.75, z + 0.38], 0.09); rider(x, y0 + 1.0, z - 0.05, k + r * 5 + (lead ? 3 : 0)); } } else for (let k = 0; k < 5; k++) G.box([0xd84a3a, 0x3a78c8, 0xe0b43a, 0x55a86a, 0xf0ece0][(k + r * 2) % 5], S.SKIN, (k - 2) * 0.86, y0 + 0.6, z - 0.05, 0.46, 1.0, 0.4); }
      }
      if (hi) for (const z of [-L * 0.36, L * 0.36]) for (const k of [-1, 1]) { const y = -st.hl, sg = st.hl > 0 ? 1 : -1; G.box(0x3a3e46, S.METAL, k * (GA + 0.1), y + (sg > 0 ? 0.35 : -0.9), z, 0.5, 0.55, 1.5); for (const dz of [-0.5, 0.5]) G.at(k * GA, y + sg * 0.55, z + dz, 0, () => G.lathe(0x111318, S.PAINT, 0, 0, 0, [[0.001, -0.14], [0.26, -0.14], [0.26, 0.14], [0.001, 0.14]], 8), 1, 0, Math.PI / 2); }
    }); return b;
  }
  let TM = null; // trains' material: arms, empty seats while unloading, shirts per car
  const trainMat = () => TM || (TM = PK.material({ key: "Train", head: "attribute vec3 iA;", hook: "float ax = aK.w; if (kd > 13.5 && kd < 14.5) { if (ax > 150.0) { float d = 1.0 - clamp(iA.x + 0.25 * sin(aK.z + iA.z * 9.0 + position.x * 40.0), 0.0, 1.0); transformed.y -= uv.y * 1.45 * d; transformed.z += uv.y * 0.75 * d; transformed.x += sin(uTime * 9.0 + position.x * 7.0 + iA.z) * uv.y * 0.12 * iA.x; } else if (ax > 60.0) { vC.rgb = 0.32 + 0.5 * abs(cos(vec3(0.0, 1.1, 2.3) + aK.z * 0.17 + iA.z * 2.7)); } float q = step(fract(aK.z * 0.077 + 0.5), iA.y); if (iA.y < 0.999 && position.y > -5.0) transformed *= max(q, step(0.99, iA.y)) + 0.0001; }" }));
  function makeTrains(C, root) {
    const d = C.def, nT = C.R.trains, n = d.train.n, tot = nT * n, st = C.st; void st; C.cars = []; const g = [car(C, true, true), car(C, true, false), car(C, false, true), car(C, false, false)].map((b) => b.geo()); C.mesh = g.map((q, i) => { const cap = i % 2 ? tot : nT; const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); a.setUsage && a.setUsage(THREE.DynamicDrawUsage); q.setAttribute("iA", a); const m = PK.meshOf(q, "train " + C.id + i, { n: cap, mat: trainMat() }); m.count = 0; m.userData.full = 0; m.instanceMatrix.setUsage && m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); root.add(m); return m; });
    C.st8 = Array.from({ length: nT }, () => ({ s: 0, v: 0, y: 0, x: 0, z: 0, arms: 0 })); C.xf = new Float32Array(tot * 9);
  }
  const mt = new THREE.Matrix4(); let clk = 0; PK.rideTime = () => clk; PK.setRideTime = (t) => { clk = t; };
  /** Where every train is at park time t (seconds), written to C.st8 and C.xf. */
  function place(C, t) {
    const R = C.R, d = C.def.train, n = d.n; for (let k = 0; k < C.R.trains; k++) { const tt = (t + k * R.T / R.trains) % R.T, s = T.distAt(R, tt), q = C.st8[k], i = Math.floor(((R.stop + s) % R.L) / R.ds) % R.N; q.s = R.stop + s; q.v = tt < R.dwell ? 0 : R.v[i]; q.t = tt; const gv = R.gv[i], z = R.zoneAt(i * R.ds).kind; q.arms = tt < R.dwell || z === "station" ? 0 : z === "lift" ? 0.12 : clamp((gv < 1.1 ? 1 : 1.6 - gv * 0.35) + (R.ty[i] < -0.35 ? 0.6 : 0), 0.15, 1); q.occ = tt < 5 ? 1 : tt < R.dwell * 0.38 ? 1 - (tt - 5) / (R.dwell * 0.38 - 5) : tt < R.dwell - 6 ? (tt - R.dwell * 0.38) / (R.dwell * 0.62 - 6) : 1; if (q.occ < 0.04) q.occ = 0.04;
      for (let c = 0; c < n; c++) { T.frame(R, q.s + ((n - 1) / 2 - c) * d.len, f9); C.xf.set(f9, (k * n + c) * 9); } const m = (k * n + (n >> 1)) * 9; q.x = C.xf[m]; q.y = C.xf[m + 1]; q.z = C.xf[m + 2]; }
  }
  PK.placeTrains = place;
  function drawTrains(C) {
    const n = C.def.train.n, M = C.mesh, cnt = [0, 0, 0, 0], cl = PK.cam, hiD = PK.nearD * 0.6; let k = 0; for (let t = 0; t < C.R.trains; t++) { const q = C.st8[t], hi = Math.hypot(q.x - cl.x, q.y - cl.y, q.z - cl.z) < hiD + 60; for (let c = 0; c < n; c++, k++) { const o = k * 9, F = C.xf, i = (hi ? 0 : 2) + (c ? 1 : 0), m = M[i], j = cnt[i]++; let tx = F[o + 3], ty = F[o + 4], tz = F[o + 5], ux = F[o + 6], uy = F[o + 7], uz = F[o + 8]; let l = 1 / Math.sqrt(tx * tx + ty * ty + tz * tz); tx *= l; ty *= l; tz *= l; const d = ux * tx + uy * ty + uz * tz; ux -= tx * d; uy -= ty * d; uz -= tz * d; l = 1 / Math.sqrt(ux * ux + uy * uy + uz * uz); ux *= l; uy *= l; uz *= l; const A = m.instanceMatrix.array, b = j * 16; A[b] = uy * tz - uz * ty; A[b + 1] = uz * tx - ux * tz; A[b + 2] = ux * ty - uy * tx; A[b + 3] = 0; A[b + 4] = ux; A[b + 5] = uy; A[b + 6] = uz; A[b + 7] = 0; A[b + 8] = tx; A[b + 9] = ty; A[b + 10] = tz; A[b + 11] = 0; A[b + 12] = F[o]; A[b + 13] = F[o + 1]; A[b + 14] = F[o + 2]; A[b + 15] = 1; const a = m.geometry.attributes.iA.array; a[j * 3] = q.arms; a[j * 3 + 1] = q.occ; a[j * 3 + 2] = (t * 31 + c * 7) % 17; } }
    for (let i = 0; i < 4; i++) { const m = M[i]; m.count = cnt[i]; m.visible = cnt[i] > 0; if (cnt[i]) { m.instanceMatrix.needsUpdate = true; m.geometry.attributes.iA.needsUpdate = true; } } void mt;
  }
  PK.parts.push({ name: "coasters",
    async build(root) {
      LIST.length = 0; grid.clear(); for (const id of ["quick", "anvil", "rook", "under", "wood"]) { const R = T.build(id, PK.map(ST[id].land)); const C = { id, R, st: ST[id], def: T.DEFS[id] }; LIST.push(C); enter(R, LIST.length - 1); await PK.breathe(); }
      for (const C of LIST) { rails(C); await PK.breathe(); C.def.wood ? timber(C) : supports(C); await PK.breathe(); station(C); makeTrains(C, root); await PK.breathe(); }
    },
    update(dt, cam, near, d) { clk += dt; if (!near || !LIST.length || !LIST[0].mesh) return; for (const C of LIST) { place(C, clk); drawTrains(C); } void d; } });
  /** The far picture of a coaster: one thick line. */
  PK.farTrack = (C) => { const R = C.R, I = samples(R, 0, R.N).filter((v, i) => i % 2 === 0); I.push(R.N); sweep(R, I, 0, -C.st.hl, 2.6, 3, C.st.spine, S.PAINT); };
})(window.RJ);

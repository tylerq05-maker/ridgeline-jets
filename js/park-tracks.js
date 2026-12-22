/* Jet City — Starwick, part 1: the engineering of the roller coasters. Pure maths, no drawing (it also runs in Node for tests).
 *
 * A layout is a list of way points (joined by a smooth cubic spline) and elements (loops, rolls, corkscrews, helices). The whole
 * line is resampled every metre and low-passed, so curvature and its change are continuous everywhere, seams included. The line is
 * the path of the riders' hearts; the rails hang off it along the "up" of the car, so rolls turn round the riders (heartlining).
 * Banking comes from the forces: up points along gravity plus the turning force at the speed the train really has there.
 * Speed comes from the energy of the whole train (mean slope under it), rolling and air drag, chain lifts, launches and brakes.
 * One lap becomes a table time → distance; trains are that table read at different phases, so spacing never drifts. */
(function (root) {
  "use strict";
  const RJ = root, T = (RJ.ptrack = {}), G = 9.81, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

  /** Natural / clamped C2 cubic spline through pts (chord-length parameter); t0, t1: unit end tangents or null. */
  function spline(pts, t0, t1, step, out) {
    const n = pts.length; if (n < 2) return; const u = [0]; for (let i = 1; i < n; i++) u.push(u[i - 1] + Math.max(1e-3, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2])));
    const M = [0, 1, 2].map((k) => { // second derivatives by the tridiagonal system
      const a = new Float64Array(n), b = new Float64Array(n), c = new Float64Array(n), d = new Float64Array(n), P = (i) => pts[i][k];
      for (let i = 1; i < n - 1; i++) { const h0 = u[i] - u[i - 1], h1 = u[i + 1] - u[i]; a[i] = h0; b[i] = 2 * (h0 + h1); c[i] = h1; d[i] = 6 * ((P(i + 1) - P(i)) / h1 - (P(i) - P(i - 1)) / h0); }
      if (t0) { const h = u[1]; b[0] = 2 * h; c[0] = h; d[0] = 6 * ((P(1) - P(0)) / h - t0[k]); } else b[0] = 1;
      if (t1) { const h = u[n - 1] - u[n - 2]; b[n - 1] = 2 * h; a[n - 1] = h; d[n - 1] = 6 * (t1[k] - (P(n - 1) - P(n - 2)) / h); } else b[n - 1] = 1;
      for (let i = 1; i < n; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; d[i] -= w * d[i - 1]; }
      const m = new Float64Array(n); m[n - 1] = d[n - 1] / b[n - 1]; for (let i = n - 2; i >= 0; i--) m[i] = (d[i] - c[i] * m[i + 1]) / b[i]; return m;
    });
    for (let i = 0; i < n - 1; i++) { const h = u[i + 1] - u[i], q = Math.max(1, Math.ceil(h / step)); for (let j = i ? 1 : 0; j <= q; j++) { const s = j / q, A = 1 - s, o = [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = A * pts[i][k] + s * pts[i + 1][k] + ((A * A * A - A) * M[k][i] + (s * s * s - s) * M[k][i + 1]) * h * h / 6; out.push(o); } }
  }

  /** 0 → 1 at an even rate, with soft ends (a quarter each): the peak is only a third above the mean. */
  const even = (k) => { const e = (x) => 0.25 * (x * x * x - x * x * x * x / 2); return (k < 0.25 ? e(k * 4) : k > 0.75 ? 0.75 - e((1 - k) * 4) : k - 0.125) / 0.75; };
  /** The layout pen. Coordinates: u to the right, y up (metres above the park ground), v outward; heading h: 0 = +v, π/2 = +u. */
  class Pen {
    constructor(u, y, v, h) { this.P = []; this.U = []; this.p = [u, y, v]; this.h = h; this.wait = [[u, y, v]]; this.t0 = [Math.sin(h), 0, Math.cos(h)]; this.marks = []; this.open = null; }
    /** Way points of free track. */
    go(...pts) { for (const q of pts) this.wait.push(q.slice(0, 3)); this.p = pts[pts.length - 1].slice(0, 3); return this; }
    /** End the free track here, heading h with slope 0 (or an explicit direction). */
    flush(h, dir) {
      if (h != null) this.h = h; const t1 = dir || [Math.sin(this.h), 0, Math.cos(this.h)];
      if (this.wait.length > 1) { const o = []; spline(this.wait, this.t0, t1, 1.5, o); for (const q of o) { this.P.push(q); this.U.push(null); } }
      this.wait = [this.p.slice()]; this.t0 = t1; return this;
    }
    /** Straight on for d metres, rising dy. */
    fwd(d, dy) { return this.go([this.p[0] + Math.sin(this.h) * d, this.p[1] + (dy || 0), this.p[2] + Math.cos(this.h) * d]); }
    add(p, up) { this.P.push(p); this.U.push(up); this.p = p.slice(); }
    /** Everything from here until the next call belongs to a zone: station, lift, launch, brake, tunnel, free. */
    zone(kind, o) { this.marks.push(Object.assign({ at: this.wait.length > 1 ? { wp: this.p.slice() } : { i: this.P.length }, kind }, o || {})); return this; }
    /** Vertical loop (teardrop): rb bottom radius, rt top radius, side: how far the exit is beside the entry (+ = right). */
    loop(rb, rt, side, h) {
      this.flush(h); const f = [Math.sin(this.h), Math.cos(this.h)], r = [f[1], -f[0]], p0 = this.p.slice(), N = 720; let x = 0, y = 0; const rad = (a) => { const k = 0.5 - 0.5 * Math.cos(a); return lerp(rb, rt, Math.pow(k, 0.62)); };
      const Q = []; for (let i = 0; i <= N; i++) { const a = (i / N) * TAU; Q.push([x, y, a]); const am = a + TAU / N / 2, ds = rad(am) * TAU / N; x += Math.cos(am) * ds; y += Math.sin(am) * ds; }
      const xe = Q[N][0], ye = Q[N][1]; for (let i = 0; i <= N; i += 2) { const [a, b, t] = Q[i], k = i / N, X = a - (xe - 0) * 0 , Y = b - ye * k, s = side * ss(k); const up = [-Math.sin(t) * f[0], Math.cos(t), -Math.sin(t) * f[1]]; this.add([p0[0] + f[0] * X + r[0] * s, p0[1] + Y, p0[2] + f[1] * X + r[1] * s], up); }
      this.wait = [this.p.slice()]; this.t0 = [f[0], 0, f[1]]; return this;
    }
    /** Roll of turns × 360° round the heartline over length L, on a gentle arch of height a. */
    roll(L, turns, a, h) {
      this.flush(h); const f = [Math.sin(this.h), Math.cos(this.h)], r = [f[1], -f[0]], p0 = this.p.slice(), N = Math.ceil(L / 1.5);
      for (let i = 0; i <= N; i++) { const k = i / N, w = turns * TAU * even(k); this.add([p0[0] + f[0] * L * k, p0[1] + a * Math.pow(Math.sin(Math.PI * k), 2), p0[2] + f[1] * L * k], [Math.sin(w) * r[0], Math.cos(w), Math.sin(w) * r[1]]); }
      this.wait = [this.p.slice()]; this.t0 = [f[0], 0, f[1]]; return this;
    }
    /** Corkscrew: n barrel turns of radius R while moving L forward each, exit beside the entry. dir +1 right. */
    screw(R, L, n, dir, h) {
      this.flush(h); const f = [Math.sin(this.h), Math.cos(this.h)], r = [f[1], -f[0]], p0 = this.p.slice(), N = Math.ceil((L + TAU * R) * n / 1.5), side = dir * R * 0.9;
      for (let i = 0; i <= N; i++) { const k = i / N, w = n * TAU * (k - 0.75 * Math.sin(TAU * k * 1) / TAU), a = R * (1 - Math.cos(w)), b = R * Math.sin(w) * dir, s = side * ss(k) * n, up = [-Math.sin(w) * dir * r[0], Math.cos(w), -Math.sin(w) * dir * r[1]]; this.add([p0[0] + f[0] * L * n * k + r[0] * (b + s), p0[1] + a, p0[2] + f[1] * L * n * k + r[1] * (b + s)], up); }
      this.wait = [this.p.slice()]; this.t0 = [f[0], 0, f[1]]; return this;
    }
    /** Level or sinking helix: radius R, angle a (+ = right), height change dy. */
    helix(R, a, dy, h, R1) {
      this.flush(h); const N = Math.ceil(Math.abs(a) * R / 1.5), s = Math.sign(a), f = [Math.sin(this.h), Math.cos(this.h)], r = [f[1], -f[0]]; let [x, y, z] = this.p, hd = this.h; const y0 = y; R1 = R1 || R;
      for (let i = 0; i <= N; i++) { const k = i / N; this.add([x, y0 + dy * ss(k), z], null); const Rk = lerp(R, R1, k), ds = Math.abs(a) * Rk / N; hd = this.h + a * (i + 0.5) / N; x += Math.sin(hd) * ds; z += Math.cos(hd) * ds; } void r; void s;
      this.h = this.h + a; this.p = this.P[this.P.length - 1].slice(); this.wait = [this.p.slice()]; this.t0 = [Math.sin(this.h), 0, Math.cos(this.h)]; return this;
    }
  }
  T.Pen = Pen;

  /** Turn a drawn layout into a finished track. o: { smooth (m), hl (heart above rails), inverted, train: {n, len}, trains, drag, roll, dwell, map(u,y,v) → [x,y,z] } */
  T.finish = function (pen, o) {
    pen.flush(null, pen.endDir); let P = pen.P, U = pen.U; const idx = pen.P.length;
    // close the line onto its first point
    const m = o.map || ((u, y, v) => [u, y, v]); P = P.map((p) => m(p[0], p[1], p[2])); const m0 = m(0, 0, 0); U = U.map((q) => { if (!q) return null; const a = m(q[0], q[1], q[2]); return [a[0] - m0[0], a[1] - m0[1], a[2] - m0[2]]; });
    // resample by length, every ~1 m
    const cum = [0]; for (let i = 1; i < P.length; i++) cum.push(cum[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2])); const gap = Math.hypot(P[0][0] - P[idx - 1][0], P[0][1] - P[idx - 1][1], P[0][2] - P[idx - 1][2]), L0 = cum[idx - 1] + gap;
    let N = Math.round(L0); const px = new Float64Array(N), py = new Float64Array(N), pz = new Float64Array(N), ux = new Float64Array(N), uy = new Float64Array(N), uz = new Float64Array(N), has = new Float32Array(N); let k = 0;
    for (let i = 0; i < N; i++) { const s = i / N * L0; while (k < idx - 1 && cum[k + 1] < s) k++; const j = (k + 1) % idx, l = k + 1 < idx ? cum[k + 1] - cum[k] : gap, t = l > 1e-9 ? (s - cum[k]) / l : 0; px[i] = lerp(P[k][0], P[j][0], t); py[i] = lerp(P[k][1], P[j][1], t); pz[i] = lerp(P[k][2], P[j][2], t); const q = U[k]; if (q) { const q2 = U[j] || q; ux[i] = lerp(q[0], q2[0], t); uy[i] = lerp(q[1], q2[1], t); uz[i] = lerp(q[2], q2[2], t); has[i] = 1; } }
    const zones = pen.marks.map((z) => { let s = 0; if (z.at.i != null) s = cum[Math.min(z.at.i, idx - 1)]; else { const q = m(...z.at.wp); let b = 1e18; for (let i = 0; i < idx; i++) { const d = (P[i][0] - q[0]) ** 2 + (P[i][1] - q[1]) ** 2 + (P[i][2] - q[2]) ** 2; if (d < b) { b = d; s = cum[i]; } } } return Object.assign({}, z, { s0: s / L0 }); });
    const blur = (A, sig) => { const r = Math.ceil(sig * 3), w = []; let sum = 0; for (let i = -r; i <= r; i++) { const v = Math.exp(-i * i / (2 * sig * sig)); w.push(v); sum += v; } const n = A.length, B = new Float64Array(n); for (let i = 0; i < n; i++) { let v = 0; for (let j = -r; j <= r; j++) v += A[(i + j + n * 4) % n] * w[j + r]; B[i] = v / sum; } return B; };
    const sg = o.smooth || 7; let X = blur(px, sg), Y = blur(py, sg), Z = blur(pz, sg);
    // even spacing again after smoothing
    { const c = [0]; for (let i = 1; i <= N; i++) { const a = i % N, b = i - 1; c.push(c[b] + Math.hypot(X[a] - X[b], Y[a] - Y[b], Z[a] - Z[b])); } const L = c[N], x = new Float64Array(N), y = new Float64Array(N), z = new Float64Array(N), a = new Float64Array(N), b = new Float64Array(N), d = new Float64Array(N), h = new Float32Array(N); let q = 0; const old = zones.map((v) => v.s0 * N);
      for (let i = 0; i < N; i++) { const s = i / N * L; while (c[q + 1] < s) q++; const j = (q + 1) % N, t = (s - c[q]) / (c[q + 1] - c[q]); x[i] = lerp(X[q], X[j], t); y[i] = lerp(Y[q], Y[j], t); z[i] = lerp(Z[q], Z[j], t); a[i] = lerp(ux[q], ux[j], t); b[i] = lerp(uy[q], uy[j], t); d[i] = lerp(uz[q], uz[j], t); h[i] = has[q]; }
      zones.forEach((v, i) => { v.s0 = c[Math.min(N, Math.round(old[i]))]; }); X = x; Y = y; Z = z; ux.set(a); uy.set(b); uz.set(d); has.set(h); o.L = L; }
    const L = o.L, ds = L / N, K = (A, i) => (A[(i + 1) % N] - A[(i - 1 + N) % N]) / (2 * ds);
    let tx = new Float64Array(N), ty = new Float64Array(N), tz = new Float64Array(N); for (let i = 0; i < N; i++) { const a = K(X, i), b = K(Y, i), c = K(Z, i), l = Math.hypot(a, b, c); tx[i] = a / l; ty[i] = b / l; tz[i] = c / l; }
    const kx = new Float64Array(N), ky = new Float64Array(N), kz = new Float64Array(N); for (let i = 0; i < N; i++) { kx[i] = K(tx, i); ky[i] = K(ty, i); kz[i] = K(tz, i); }
    const R = { N, L, ds, X, Y, Z, tx, ty, tz, zones, o };
    const zi = (R.zoneAt = (s) => { s = ((s % L) + L) % L; let z = zones[zones.length - 1]; for (const q of zones) if (q.s0 <= s) z = q; return z; });
    R.zend = (z) => { const i = zones.indexOf(z); return i + 1 < zones.length ? zones[i + 1].s0 : L; };
    // speed over one lap: the train's middle at s; the mean slope under the whole train drives it
    const half = Math.round(o.train.n * o.train.len / 2 / ds), v = new Float64Array(N), at = (i) => ((i % N) + N) % N, drag = o.drag || 0.00006, mu = o.roll || 0.008;
    const st = zones.find((z) => z.kind === "station"), stop = st.stop != null ? st.stop : (st.s0 + R.zend(st)) / 2; R.stop = stop; const i0 = Math.round(stop / ds); let e = 0.02, minV = 1e9, stall = null; // v²/2
    for (let n = 0; n < N; n++) {
      const i = at(i0 + n), z = zi(i * ds), sl = (Y[at(i + half)] - Y[at(i - half)]) / (2 * half * ds), ve = Math.sqrt(2 * e); v[i] = ve; let a = -G * sl - mu * G - drag * 2 * e;
      if (z.kind === "station") a = n < N / 2 ? (ve < (z.v || 5) ? 1.4 : 0) : a; // drive tyres
      if (z.kind === "lift") a = ve < z.v ? 1.6 : (ve > z.v + 0.4 ? -2.5 : 0);
      if (z.kind === "launch") { if (ve < z.v) a += z.a; }
      if (z.kind === "brake") a = ve > z.v + 0.05 ? -(z.a || 6) : (ve < z.v - 0.05 ? 1.2 : 0);
      e += a * ds; if (e < 0.5 && n > 5 && z.kind !== "station") { if (!stall) stall = [i * ds, Y[i]]; e = 2; } if (e < 0.02) e = 0.02; if (z.kind === "free" || z.kind === "tunnel") minV = Math.min(minV, ve);
    }
    // the last metres into the station: an even stop
    const Lb = Math.min(R.stopLen || o.stopLen || 90, 400), nb = Math.round(Lb / ds); for (let n = 1; n <= nb; n++) { const i = at(i0 - n), lim = Math.sqrt(2 * (v[at(i0 - nb)] ** 2 / 2) * n / nb); if (v[i] > lim) v[i] = Math.max(lim, 0.2); } v[i0 % N] = 0.2;
    R.v = v; R.stall = stall; R.minV = minV;
    // banking: gravity plus turning force, except where an element gives its own up
    const bx = new Float64Array(N), by = new Float64Array(N), bz = new Float64Array(N); let rx = new Float64Array(N), rz = new Float64Array(N); const ok = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const l = Math.hypot(tx[i], tz[i]); if (l > 0.3) { rx[i] = -tz[i] / l; rz[i] = tx[i] / l; ok[i] = 1; } } // right-hand horizontal
    for (let i = 0; i < N; i++) if (!ok[i]) { let a = i, b = i; while (!ok[at(a)]) a--; while (!ok[at(b)]) b++; const t = (i - a) / (b - a); rx[i] = lerp(rx[at(a)], rx[at(b)], t); rz[i] = lerp(rz[at(a)], rz[at(b)], t); }
    for (let i = 0; i < N; i++) {
      if (has[i]) { bx[i] = ux[i]; by[i] = uy[i]; bz[i] = uz[i]; continue; }
      const RX = rx[i], RZ = rz[i]; let nx = ty[i] * RZ * -1, ny = tx[i] * RZ - tz[i] * RX, nz = ty[i] * RX; { const a = RX, c = RZ; nx = 0 * tz[i] - c * ty[i]; ny = c * tx[i] - a * tz[i]; nz = a * ty[i] - 0 * tx[i]; } const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl; // up without bank = right × forward
      const vv = v[i] * v[i], lat = (kx[i] * RX + kz[i] * RZ) * vv, ver = (kx[i] * nx + ky[i] * ny + kz[i] * nz) * vv + G * ny; let bank = Math.atan2(lat * 0.96, Math.max(ver, o.wood ? 5.5 : 2.2)); bank = clamp(bank, -(o.maxBank || 1.95), o.maxBank || 1.95); const c = Math.cos(bank), s = Math.sin(bank); bx[i] = nx * c + RX * s; by[i] = ny * c; bz[i] = nz * c + RZ * s;
    }
    const su = o.smoothUp || 14, Bx = blur(bx, su), By = blur(by, su), Bz = blur(bz, su);
    for (let i = 0; i < N; i++) { const d = Bx[i] * tx[i] + By[i] * ty[i] + Bz[i] * tz[i]; let a = Bx[i] - tx[i] * d, b = By[i] - ty[i] * d, c = Bz[i] - tz[i] * d; const l = Math.hypot(a, b, c); if (l < 0.15) R.badUp = (R.badUp || 0) + 1; Bx[i] = a / l; By[i] = b / l; Bz[i] = c / l; }
    R.ux = Bx; R.uy = By; R.uz = Bz;
    // forces the riders feel, in g: vertical, sideways, change of vertical per second
    R.gv = new Float32Array(N); R.gl = new Float32Array(N); for (let i = 0; i < N; i++) { const vv = v[i] * v[i], ax = kx[i] * vv, ay = ky[i] * vv + G, az = kz[i] * vv; R.gv[i] = (ax * Bx[i] + ay * By[i] + az * Bz[i]) / G; const sx = ty[i] * Bz[i] - tz[i] * By[i], sy = tz[i] * Bx[i] - tx[i] * Bz[i], sz = tx[i] * By[i] - ty[i] * Bx[i]; R.gl[i] = (ax * sx + ay * sy + az * sz) / G; }
    // lap table: distance at every tenth of a second, standing time included
    const D = o.dwell || 26, DT = 0.1, S = []; let t = 0; for (let q = 0; q < D; q += DT) S.push(0); t = 0; let s = 0, next = DT; for (let n = 0; n < N; n++) { const a = v[at(i0 + n)], b = v[at(i0 + n + 1)], vm = Math.max(0.35, (a + b) / 2), d = ds / vm; while (t + d >= next) { S.push(s + (next - t) * vm); next += DT; } t += d; s += ds; }
    R.S = Float32Array.from(S); R.DT = DT; R.T = S.length * DT; R.dwell = D; R.lap = t; R.vmax = Math.max(...v); R.top = Math.max(...Y); R.trains = o.trains || 3;
    return R;
  };
  /** Distance of the middle of a train at lap time t (0 = doors open), measured from the stop in the station. */
  T.distAt = (R, t) => { t = ((t % R.T) + R.T) % R.T / R.DT; const i = Math.floor(t), S = R.S, a = S[i], b = i + 1 < S.length ? S[i + 1] : R.L; return a + (b - a) * (t - i); };
  /** Position, direction and up at a distance along the track; out: 9 numbers. */
  T.frame = (R, s, out) => { const n = R.N; let f = ((s % R.L) + R.L) % R.L / R.ds, i = Math.floor(f); f -= i; i %= n; const j = (i + 1) % n, h = 1 - f; out[0] = R.X[i] * h + R.X[j] * f; out[1] = R.Y[i] * h + R.Y[j] * f; out[2] = R.Z[i] * h + R.Z[j] * f; out[3] = R.tx[i] * h + R.tx[j] * f; out[4] = R.ty[i] * h + R.ty[j] * f; out[5] = R.tz[i] * h + R.tz[j] * f; out[6] = R.ux[i] * h + R.ux[j] * f; out[7] = R.uy[i] * h + R.uy[j] * f; out[8] = R.uz[i] * h + R.uz[j] * f; return out; };

  /* ======================= the five giants of Starwick =======================
   * Field of each land: u −620 … 620, v 1300 … 2660 (distance from the park's middle). */
  const H = { out: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };
  T.DEFS = {
    // Emberdeep: a straight-down fall of more than four hundred metres
    anvil: { name: "ANVILFALL", sub: "the longest straight drop on Earth", train: { n: 12, len: 7.2 }, trains: 3, dwell: 30, drag: 0.00003, smooth: 9, draw() {
      const p = new Pen(110, 9, 1352, H.left); p.zone("station", { v: 6 }).go([-60, 9, 1352]).zone("free").go([-250, 9, 1352]).zone("brake", { v: 7 }).go([-400, 10, 1362], [-500, 12, 1440], [-520, 14, 1520]).zone("lift", { v: 13 }).go([-520, 140, 1650], [-520, 330, 1840], [-520, 440, 1950]).zone("brake", { v: 5, a: 3 }).go([-520, 470, 2002]).zone("free");
      p.go([-520, 474, 2024], [-520, 458, 2042], [-520, 400, 2048], [-520, 320, 2050], [-520, 235, 2058], [-520, 130, 2098], [-520, 58, 2170], [-520, 20, 2270], [-505, 24, 2370], [-440, 90, 2500], [-300, 215, 2590], [-110, 290, 2600], [70, 235, 2545], [190, 120, 2430], [280, 40, 2290], [360, 14, 2140], [435, 62, 1990], [490, 152, 1855], [508, 186, 1750], [490, 148, 1640], [430, 80, 1555], [330, 40, 1512], [210, 62, 1508], [70, 112, 1555], [-30, 134, 1645], [-66, 108, 1755], [-40, 56, 1880], [40, 27, 1990], [160, 40, 2060], [270, 74, 2040], [335, 84, 1945], [320, 66, 1830]);
      p.zone("brake", { v: 9, a: 13 }).go([270, 40, 1700], [235, 28, 1580], [250, 22, 1480], [300, 17, 1410], [290, 11, 1360]).go([210, 9, 1352]).zone("station").go([112, 9, 1352]); return p; } },
    // Comet Row: thrown to motorway speed three times over, then the great ring
    quick: { name: "QUICKMATCH", sub: "0 to 310 km/h before you can scream", train: { n: 10, len: 7.4 }, trains: 3, dwell: 28, drag: 0.00004, smooth: 9, draw() {
      const p = new Pen(-190, 9, 1350, H.left); p.zone("station", { v: 6 }).go([-330, 9, 1350]).zone("brake", { v: 8 }).go([-470, 9, 1375], [-540, 9, 1460]).flush(H.out).zone("launch", { v: 88, a: 19 }).go([-540, 9, 1560], [-540, 9, 1690]).zone("free").flush(H.out);
      p.go([-540, 24, 1810], [-540, 110, 1935], [-535, 235, 2040], [-515, 318, 2120], [-470, 330, 2175], [-400, 260, 2225], [-330, 140, 2300], [-265, 50, 2390], [-180, 15, 2468], [-95, 12, 2512], [-15, 12, 2520]).flush(H.right).loop(210, 82, -70, H.right);
      p.fwd(50).go([320, 26, 2584], [440, 84, 2540]).zone("brake", { v: 44, a: 12 }).go([535, 126, 2440], [570, 130, 2330]).zone("free").go([566, 80, 2230], [553, 35, 2135], [550, 31, 2050]).flush(H.back).screw(46, 380, 1, 1, H.back);
      p.fwd(18, 1).go([470, 46, 1590], [380, 78, 1560], [250, 92, 1575], [120, 82, 1630], [0, 74, 1690], [-120, 100, 1720], [-230, 112, 1810], [-250, 80, 1930], [-190, 36, 2060], [-60, 16, 2150], [40, 14, 2165]).flush(H.right).loop(92, 34, -40, H.right).fwd(70, 2).go([270, 48, 2172], [340, 74, 2065], [330, 70, 1930], [250, 46, 1830]);
      p.zone("brake", { v: 9, a: 12 }).go([150, 36, 1770], [40, 30, 1690], [-20, 22, 1570], [-10, 14, 1450], [10, 10, 1375]).go([-40, 9, 1350], [-110, 9, 1350]).zone("station").go([-188, 9, 1350]); return p; } },
    // Skyrook Heights: riders hang face down under the rails like birds
    rook: { name: "ROOKWING", sub: "lie flat, look down, let go", inverted: true, train: { n: 9, len: 8 }, trains: 3, dwell: 32, drag: 0.00007, smooth: 9, draw() {
      const p = new Pen(180, 16, 1352, H.right); p.zone("station", { v: 6 }).go([330, 16, 1352]).zone("brake", { v: 7 }).go([460, 18, 1375], [540, 20, 1470]).zone("lift", { v: 12 }).go([545, 60, 1570], [545, 165, 1760], [545, 262, 1930]).zone("brake", { v: 7, a: 3 }).go([540, 278, 1990]).zone("free");
      p.go([500, 272, 2060], [410, 215, 2120], [300, 120, 2150], [180, 48, 2170], [40, 26, 2230], [-60, 60, 2340], [-170, 140, 2440], [-310, 176, 2460], [-430, 130, 2390], [-500, 70, 2270], [-510, 36, 2130]).flush(H.back).roll(250, 1, 14, H.back).go([-498, 62, 1800], [-440, 110, 1690], [-320, 126, 1620], [-200, 90, 1660], [-140, 44, 1780], [-130, 30, 1900]).flush(H.out).loop(100, 38, 46, H.out);
      p.fwd(60, 2).go([-50, 56, 2130], [50, 84, 2110], [115, 82, 2010], [112, 64, 1890], [80, 48, 1780], [60, 40, 1680]).flush(H.back).zone("brake", { v: 9, a: 8 }).go([50, 30, 1560], [40, 22, 1440], [70, 17, 1365], [120, 16, 1352]).zone("station").go([178, 16, 1352]); return p; } },
    // Cogwillow: the old wooden one
    wood: { name: "OLD GRUMBLER", sub: "nine thousand trees and one bad mood", wood: true, train: { n: 10, len: 6.4 }, trains: 3, dwell: 26, drag: 0.00008, roll: 0.012, smooth: 8, maxBank: 0.75, draw() {
      const p = new Pen(-120, 8, 1350, H.right); p.zone("station", { v: 5 }).go([20, 8, 1350]).zone("brake", { v: 7 }).go([160, 9, 1360], [235, 10, 1430]).zone("lift", { v: 9 }).go([245, 45, 1530], [245, 110, 1690], [245, 158, 1810]).zone("brake", { v: 6, a: 2 }).go([245, 168, 1850]).zone("free");
      p.go([245, 158, 1885], [245, 90, 1960], [245, 26, 2040], [245, 14, 2110], [245, 60, 2200], [245, 122, 2310], [240, 134, 2370], [205, 118, 2440], [110, 80, 2520], [-20, 56, 2560], [-150, 74, 2530], [-240, 98, 2440], [-265, 84, 2340], [-265, 26, 2230], [-265, 12, 2160], [-265, 50, 2070], [-265, 88, 1980], [-265, 90, 1940], [-265, 50, 1860], [-265, 14, 1780], [-265, 20, 1730], [-268, 56, 1650], [-290, 72, 1580], [-370, 60, 1510], [-470, 40, 1530], [-520, 34, 1630], [-520, 60, 1730], [-520, 68, 1780], [-520, 30, 1870], [-520, 14, 1930], [-520, 44, 2010], [-520, 56, 2060], [-520, 24, 2150], [-500, 14, 2230], [-420, 34, 2330], [-380, 44, 2390], [-398, 40, 2470], [-480, 28, 2500], [-560, 24, 2440], [-585, 28, 2330], [-585, 36, 2240], [-585, 20, 2150], [-585, 34, 2060], [-585, 18, 1970], [-585, 30, 1880], [-585, 18, 1790], [-585, 26, 1690], [-580, 20, 1590]);
      p.zone("brake", { v: 8, a: 6 }).go([-560, 16, 1470], [-500, 11, 1380], [-400, 8, 1350], [-250, 8, 1350]).zone("station").go([-122, 8, 1350]); return p; } },
    // Tidehollow and Mount Hollow: through the grotto, under the lake, out of the falls
    under: { name: "UNDERTOW", sub: "the lake has a second floor", train: { n: 10, len: 7 }, trains: 3, dwell: 28, drag: 0.00005, smooth: 8, draw() {
      const p = new Pen(-150, 9, 1350, H.right); p.zone("station", { v: 6 }).go([0, 9, 1350]).zone("brake", { v: 7 }).go([150, 10, 1350], [330, 12, 1365], [430, 14, 1430]).zone("lift", { v: 12 }).go([445, 60, 1530], [445, 150, 1690], [445, 226, 1830]).zone("brake", { v: 6, a: 3 }).go([440, 238, 1885]).zone("free");
      p.go([405, 226, 1940], [330, 150, 1985], [240, 60, 2010], [150, 4, 2025], [70, -17, 2035]).zone("tunnel").go([-20, -21, 2040], [-130, -21, 2040], [-230, -14, 2045]).zone("free").go([-320, 24, 2070], [-400, 88, 2140], [-420, 118, 2230], [-370, 100, 2320], [-270, 60, 2380], [-160, 34, 2420]).zone("tunnel").go([-40, 30, 2450], [90, 50, 2470], [220, 76, 2450]).zone("free").go([350, 90, 2400], [440, 72, 2310], [462, 42, 2200], [415, 22, 2105], [310, 24, 2080], [205, 50, 2120], [105, 78, 2180], [0, 76, 2210], [-100, 46, 2180], [-165, 16, 2095], [-190, 1.5, 1990]);
      p.zone("splash").go([-200, 0.6, 1930], [-210, 0.6, 1850]).zone("free").go([-225, 8, 1770], [-240, 30, 1690], [-290, 42, 1600], [-370, 38, 1540]).zone("brake", { v: 8, a: 6 }).go([-440, 26, 1470], [-440, 14, 1390], [-370, 9, 1350], [-280, 9, 1350]).zone("station").go([-152, 9, 1350]); return p; } }
  };
  /** Build one of the giants; map: field coordinates → park coordinates. */
  T.build = (id, map) => { const d = T.DEFS[id], pen = d.draw(); pen.endDir = pen.t00 || [Math.sin(({ anvil: H.left, quick: H.left, rook: H.right, wood: H.right, under: H.right })[id]), 0, 0]; const R = T.finish(pen, Object.assign({}, d, { map })); R.id = id; R.def = d; return R; };
  if (typeof module !== "undefined" && module.exports) module.exports = T;
})(typeof window !== "undefined" ? (window.RJ = window.RJ || {}) : global);

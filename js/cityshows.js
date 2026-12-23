/* Jet City — the shows of the other seven cities, on top of js/cityevents.js.
 * San Francisco: sailing regatta in the fog under the bridge, cable cars · Tokyo: river fireworks with lantern boats, lantern
 * festival · Dubai: dancing fountains, a drone show · Hong Kong: harbour light show with junks · Rio: carnival, a full
 * stadium, the beach · Chicago: river race of eights · Tampa: boat parade, powerboat race. All names are invented. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, CE = RJ.cityEvents, CL = RJ.cityLife; if (!LK || !CE || !CL) return;
  const M = LK.moves, P = LK.people, X = LK.fx, Z = LK.sound, E = LK.events, rgb = LK.rgb, TAU = Math.PI * 2, R = RJ.vkit.rng(7717);
  const { steer, put, ring, rr, pick, clamp, col } = CE, PLAIN = 0, PAINT = 1, WIN = 7, LAMP = 10, a3 = [0, 0, 0], b3 = [0, 0, 0];
  const day = CE.day, lerp = (a, b, t) => a + (b - a) * t;

  /* ======================= own vehicles ======================= */
  // an open wooden cable car: roof on posts, benches facing out, a cabin in the middle
  M.define("cablecar", { len: 9.4, wb: 5, far: 420, gone: 1500, paint: [rgb(0x7a1f22), rgb(0x22463a), rgb(0x24386a)],
    seats: [-3.4, -2.4, 2.4, 3.4].flatMap((z) => [[0.85, 1.0, z, 1.57], [-0.85, 1.0, z, -1.57]]).concat([[1.25, 0.72, 1.2, 0], [-1.25, 0.72, -1.2, 3.14], [0, 0.95, 4.1, 0]]),
    make: (s, l) => { col(s, PLAIN, rgb(0x3a3430)); s.box(0, 0.35, 0, 2.1, 0.4, 8.8); s.at(PAINT, 0, 0, 0).c([1, 1, 1]); s.box(0, 0.72, 0, 2.3, 0.3, 9.2); s.box(0, 1.02, 0, 2.24, 0.95, 3.6); col(s, PLAIN, rgb(0xe8dcc0)); s.box(0, 1.97, 0, 2.2, 0.1, 3.6); s.box(0, 3.02, 0, 2.3, 0.14, 9.2); s.box(0, 3.16, 0, 1.3, 0.28, 8.2, 0.9); s.at(WIN, 0, 0, 0).c([0.09, 0.08, 0.06]); for (const d of [1, -1]) s.box(d * 1.02, 2.07, 0, 0.06, 0.9, 3.4);
      col(s, PLAIN, rgb(0xb8803a)); if (!l) for (const d of [1, -1]) for (const z of [-4.3, -3, -1.9, 1.9, 3, 4.3]) s.bar([d * 1.05, 0.9, z], [d * 1.05, 3.05, z], 0.05, 4); for (const z of [-2.9, 2.9]) { s.box(0, 1.0, z, 0.5, 0.45, 2.4); } s.at(LAMP, 0, 0, 0).c([1, 0.8, 0.5]); for (const z of [-4.62, 4.62]) s.box(0, 3.1, z, 0.5, 0.22, 0.06); for (const z of [-3.2, 3.2]) s.box(0, 2.9, z, 0.3, 0.08, 1.6); } });
  // a dhow, the old trading ship of the Gulf
  M.define("dhow", { boat: 1, len: 22, wb: 12, far: 900, gone: 9000, wake: 0.5, make: (s, l) => { CE.hullB(s, 21, 5.4, 2.2, rgb(0x6a4426), rgb(0xb08a5a)); col(s, PLAIN, rgb(0x8a5a34)); s.box(0, 2.0, -6.6, 4.2, 2.0, 5, 1.05); s.at(WIN, 0, 0, 0).c([0.3, 0.2, 0.1]); for (const d of [1, -1]) s.box(d * 2.16, 2.7, -6.6, 0.08, 0.7, 3.4); col(s, PLAIN, rgb(0x5a3a22)); s.bar([0, 2, 1.2], [0, 15.5, 2.0], 0.16, 5); s.bar([0, 6, 8.8], [0, 18.5, -5.5], 0.12, 5);
      s.at(PLAIN, 0, 0, 9).c([0.94, 0.9, 0.8]); const A = [0.05, 6.1, 8.6], B = [0.05, 18.2, -5.3], C = [0.5, 3.4, -5.4], F = [0.9, 8.5, 0.5]; for (const k of [0, 1]) { const o = k ? 0.04 : 0, T = (a, b, c) => { const q = [a, b, c].map((p) => [p[0] + o, p[1], p[2]]); s.quad(q[0], q[1], q[2], q[2]); }; if (k) { T(A, F, B); T(B, F, C); T(C, F, A); } else { T(A, B, F); T(B, C, F); T(C, A, F); } } s.at(LAMP, 0, 0, 0).c([1, 0.75, 0.4]); for (const z of [-8, -4, 0, 5]) s.box(0, 4.6, z, 0.24, 0.3, 0.24); } });

  /* ======================= pieces ======================= */
  /** Traffic of the bubble keeps off a street while on() says so. */
  CE.close = function (C, S, path, on) {
    const cells = new Set(), ck = (x, z) => Math.round(x / 9) + "," + Math.round(z / 9), qs = [0, 0, 0, 0], old = C.shut, tag = {};
    for (let d = 0; d < path.len; d += 4) { path.at(d, a3); const w = S.world(a3[0], 0, a3[2]); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) cells.add(ck(w[0] + i * 6, w[2] + j * 6)); }
    C.shut = (g) => { if (old && old(g)) return true; if (!on()) return false; const m = g.sh || (g.sh = new Map()); let v = m.get(tag); if (v == null) { RJ.streets.at(g, g.L / 2, 0, qs); m.set(tag, (v = cells.has(ck(qs[0], qs[1])))); } return v; };
  };
  /** Trams or cable cars going up and down a real street all day. o: { id, a, b: ends [la, lo], type, n, speed, bell } */
  CE.tram = function (C, o) {
    const a = CE.geo(C, ...o.a), b = CE.geo(C, ...o.b), cx = (a[0] + b[0]) / 2, cz = (a[1] + b[1]) / 2, y = C.opts.ground(cx, cz), span = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const T = LK.site({ id: o.id, name: o.name || o.id, x: cx, y, z: cz, r: span / 2 + 60, load: 1300, async build(S) {
      const st = CE.street(C, a, b); if (!st) { console.warn("No street for " + o.id); return; } await M.ready([o.type]); const path = M.path(S, st.pts.map(([x, z]) => { const l = S.local(x, z); return [l[0], C.opts.ground(x, z) + RJ.streets.UP - y + 0.04, l[1]]; }), { step: 4 });
      CE.close(C, S, path, () => S.on); const n = o.n || 3, V = o.speed || 5;
      for (let i = 0; i < n; i++) { const m = steer(S, o.type, o.color ? { color: o.color } : {}); m.t.seats.forEach((q, k) => { if (R() < 0.75) M.board(m, k, { kit: pick(["tourist", "city"]), act: k > 7 ? "stand" : pick(["sit", "sittalk"]) }); }); m.d = path.len * (i + 0.5) / n; m.dir = i % 2 ? 1 : -1; m.w = 0; m.vv = 0; m.nx = rr(90, 200);
        m.tick = (q, dt) => { if (q.w > 0) { q.w -= dt; q.vv = 0; } else { q.vv = Math.min(V, q.vv + dt * 0.8); q.nx -= q.vv * dt; if (q.nx < 0) { q.nx = rr(110, 220); q.w = rr(4, 8); Z.play(S, "bell", q.x, q.y + 2, q.z, 0.8, { r: 90 }); } } q.d += q.dir * q.vv * dt; const e = q.t.len / 2 + 2; if (q.d < e || q.d > path.len - e) { q.d = clamp(q.d, e, path.len - e); q.dir = -q.dir; q.w = 7; }
          put(q, path, q.d); q.pitch = -Math.atan2(a3h(path, q.d + 2.5) - a3h(path, q.d - 2.5), 5); lane(q, path, q.d, q.dir * (o.off || 1.5) * (C.id === "tokyo" || C.id === "hk" ? 1 : -1)); if (q.dir < 0) { q.yaw += Math.PI; q.pitch = -q.pitch; } }; }
    } }); T.quiet = true; return T;
  };
  const a3h = (p, d) => { p.at(clamp(d, 0, p.len), b3); return b3[1]; };
  /** Shift a mover sideways off its path. */
  const lane = (m, p, d, k) => { p.at(p.loop ? d + 2 : Math.min(p.len, d + 2), a3); p.at(p.loop ? d - 2 : Math.max(0, d - 2), b3); const dx = a3[0] - b3[0], dz = a3[2] - b3[2], l = Math.hypot(dx, dz) || 1; m.x -= dz / l * k; m.z += dx / l * k; };
  const sail = (m, p, d, k) => { p.at(d + 3, a3); p.at(d - 3, b3); m.x = (a3[0] + b3[0]) / 2; m.z = (a3[2] + b3[2]) / 2; m.y = (a3[1] + b3[1]) / 2; const dx = a3[0] - b3[0], dz = a3[2] - b3[2], l = Math.hypot(dx, dz) || 1; m.yaw = Math.atan2(dx, dz); m.x -= dz / l * k; m.z += dx / l * k; };

  /** Boats racing round two buoys, or along a river. o: { id, name, button, at + r | line [[la, lo] …], type, n, v (m/s), laps, gap (between lanes), more } */
  CE.race = function (C, o) {
    let pts, w; if (o.line) { pts = o.line.map((q) => CE.water(C, ...CE.geo(C, q[0], q[1]), o.w || 12, 260, true)).filter(Boolean); if (pts.length < 2) { console.warn("No water for " + o.id); return null; } w = [pts.reduce((a, q) => a + q[0], 0) / pts.length, pts.reduce((a, q) => a + q[1], 0) / pts.length]; } else { w = CE.water(C, o.at[0], o.at[1], o.r || 300, 4000); if (!w) { console.warn("No water for " + o.id); return null; } }
    const r = o.r || Math.max(...pts.map((q) => Math.hypot(q[0] - w[0], q[1] - w[1]))), ax = o.axis || 0, ux = Math.sin(ax), uz = Math.cos(ax);
    return LK.site({ id: o.id, name: o.name, x: w[0], y: 0, z: w[1], r: r + 200, load: o.load || 5000, async build(S) {
      await M.ready([o.type, ...(o.guests || [])]); const n = o.n || 7, L = !!o.line, path = L ? M.path(S, pts.map((q) => { const l = S.local(q[0], q[1]); return [l[0], CE.level(C, q[0], q[1]), l[1]]; }), { step: 6 }) : M.path(S, ring(28, (a) => { const c = Math.cos(a), s = Math.sin(a), sq = Math.sign(c) * Math.pow(Math.abs(c), 0.8) * r * 0.86, w2 = s * r * 0.3; return [ux * sq + uz * w2, 0, uz * sq - ux * w2]; }), { loop: true, step: 6 }), gap = o.gap || 9, V = o.v || 7;
      const B = []; let on = 0; for (let i = 0; i < n; i++) { const m = steer(S, o.type, o.colors ? { color: o.colors[i % o.colors.length] } : {}); m.k = (i - (n - 1) / 2) * gap; m.s0 = (L ? 14 : 0) - (i % 2) * m.t.len * 0.4; m.d = m.s0; m.v = 0; m.f = 1; m.nf = 0; (m.t.seats || []).slice(0, 9).forEach((q, k) => M.board(m, k, { kit: o.kit || "sailor", act: o.act || "sit", react: false }));
        m.tick = (q, dt) => { let to = 0; if (on === 1) { if ((q.nf -= dt) < 0) { q.nf = rr(2, 5); q.f = rr(0.86, 1.14); } to = V * q.f; if (L && q.d > path.len - 40) to = 0; } else if (on === 2) { to = L ? 0 : V * 0.4; if (!L && Math.abs(((q.d - q.s0) % path.len + path.len) % path.len) < V) to = 0; } q.v += clamp(to - q.v, -dt * V * 0.25, dt * V * 0.3); q.d += q.v * dt; const sq = on === 1 && !L ? 0.45 : 1; q.kk = q.kk == null ? q.k : q.kk + (q.k * sq - q.kk) * Math.min(1, dt * 0.4); sail(q, path, L ? clamp(q.d, 4, path.len - 4) : q.d, q.kk); }; B.push(m); }
      if (!L) LK.scatter(S, (b) => { b.cone ? b.cone(0, 0, 0, 0) : 0; b.box(0, -0.4, 0, 2.4, 1.2, 2.4, { l: LK.L.plain, c: rgb(0xf06a1c) }); b.box(0, 0.8, 0, 1.2, 3.2, 1.2, { l: LK.L.plain, c: rgb(0xf06a1c) }); }, [0, 0.5].map((t) => { path.at(path.len * (t ? 0.5 : 0) + 0.01, a3); return { x: a3[0] * 0.84, y: 0, z: a3[2] * 0.84, ry: 0, s: 1 }; }), { dist: [900, 0, 4000] });
      const guests = []; (o.guests || []).forEach((t, i) => { const m = M.add(S, t), k = i / o.guests.length * TAU + 0.5, q = L ? null : [Math.cos(k) * r * 1.02, Math.sin(k) * r * 1.02]; if (!q) { m.hide = true; return; } m.x = q[0]; m.z = q[1]; m.y = 0; m.yaw = k; (m.t.seats || []).slice(0, 6).forEach((u, j) => M.board(m, j, { kit: "tourist", act: pick(["cheer", "photo", "wave"]) })); guests.push(m); });
      const X2 = o.more ? await o.more(S, C, r) : null, T = (L ? path.len - 60 : path.len * (o.laps || 1)) / V, flag = () => { path.at(L ? path.len - 40 : 0, a3); return a3; };
      Z.add(S, { kind: o.motor ? "outboard" : "waves", x: 0, y: 0, z: 0, r: r + 150, vol: o.motor ? 0.8 : 0.35, level: () => (o.motor ? (on === 1 ? 1 : 0.1) : 1) }); Z.add(S, { kind: "cheer", x: 0, y: 2, z: 0, r: r + 100, vol: 0.4, level: () => (on === 1 ? 0.5 : 0) });
      E.register({ id: o.id, S, name: o.name, button: o.button, near: o.near || 3600, show: 6500, first: [18, 45], every: [180, 360], phases: [
        { name: o.ready || "To the start", secs: 7, start() { on = 0; for (const m of B) { m.d = m.s0; m.v = 0; } if (X2) X2.start(); Z.play(S, "horn", 0, 6, 0, 0.8); } },
        { name: o.phase || "The race", secs: Math.min(o.max || 150, T), start() { on = 1; const f = flag(); Z.play(S, "horn", f[0], 6, f[2], 1); X.burst(S, { x: f[0], y: 6, z: f[2], n: 26, ball: 6, life: 3, size: [1.5, 7], drag: 1.4, col: [[1, 0.55, 0.2]], alpha: 0.7 }); }, update(e, dt, k) { if (X2) X2.update(dt, k); } },
        { name: "The finish", secs: 12, start() { on = 2; const f = flag(); for (let i = 0; i < 3; i++) Z.play(S, "horn", f[0], 6, f[2], 0.9, { delay: i * 0.8 }); for (let i = 0; i < 5; i++) X.confetti(S, f[0] + rr(-20, 20), 4, f[2] + rr(-20, 20), 60, { vel: [0, 16, 0], size: [0.35], life: 8 }); } }], cooldown: 40, end() { on = 0; if (L) for (const m of B) { m.d = m.s0; m.v = 0; } if (X2) X2.end(); }, stop() { on = 0; for (const m of B) { m.d = m.s0; m.v = 0; } if (X2) X2.end(); },
        cam(e, t, p, l) { let d = 0; for (const m of B) d = Math.max(d, m.d); d = L ? Math.min(d, path.len - 5) : d; path.at(L ? Math.max(0, d - 34) : d - 40, p); p[1] = o.camY || 13; path.at(L ? Math.min(path.len, d + 12) : d + 14, l); if (!L) { p[0] *= 1.22; p[2] *= 1.22; } l[1] = 3; return 58; } });
      S.boats = B; S.path = path;
    } });
  };

  /** A low bank of sea fog that drifts through a place; level 0..1. Few big puffs, so flying through it stays cheap. */
  CE.fogBank = function (S, x, y, z, o) { return X.emitter(S, Object.assign({ x, y, z, n: 34, area: [o.w || 700, o.h || 40, o.d || 900], vel: o.vel || [6, 0.1, 0], spread: 1.2, life: 46, size: [110, 230], grav: 0, drag: 0, col: [[0.93, 0.95, 0.98], [0.86, 0.89, 0.94]], alpha: 0.34, rate: 0.12, level: 0, reach: 14000 }, o)); };

  /** Drones that draw shapes of light in the sky. shapes: functions n → [[x, y, z, r, g, b] …] in metres round 0, 0, 0. */
  CE.drones = function (S, x, y, z, shapes, n) {
    const g = new THREE.BufferGeometry(), A = new Float32Array(n * 3), B = new Float32Array(n * 3), CA = new Float32Array(n * 3), CB = new Float32Array(n * 3), RND = new Float32Array(n); for (let i = 0; i < n; i++) RND[i] = R();
    const at = { position: A, aB: B, aCa: CA, aCb: CB }; for (const k in at) { const b = new THREE.BufferAttribute(at[k], 3); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); } g.setAttribute("aR", new THREE.BufferAttribute(RND, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 420);
    const U = { uM: { value: 0 }, uT: { value: 0 }, uL: { value: 0 }, uH: { value: 500 } }, mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: U,
      vertexShader: "attribute vec3 aB; attribute vec3 aCa; attribute vec3 aCb; attribute float aR; uniform float uM; uniform float uT; uniform float uL; uniform float uH; varying vec3 vCd; void main(){ float m = smoothstep(0.0, 1.0, clamp(uM * 1.5 - aR * 0.5, 0.0, 1.0)); vec3 p = mix(position, aB, m); float w = sin(m * 3.14159); p += w * 26.0 * vec3(sin(aR * 50.0), cos(aR * 71.0), sin(aR * 33.0)); p += 0.5 * vec3(sin(uT * 0.9 + aR * 40.0), sin(uT * 1.1 + aR * 60.0), cos(uT + aR * 20.0)); vCd = mix(aCa, aCb, m) * uL * (0.8 + 0.2 * sin(uT * 3.0 + aR * 40.0)); vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(3.4 * uH / -mv.z, 2.2, 26.0); }",
      fragmentShader: "varying vec3 vCd; void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q) * 2.0; if (d > 1.0) discard; float c = smoothstep(0.55, 0.1, d); gl_FragColor = vec4(vCd * (c * 2.2 + (1.0 - d) * (1.0 - d) * 0.8) + vec3(c * 0.35) * step(0.02, vCd.r + vCd.g + vCd.b), 1.0); }" });
    const m = new THREE.Points(g, mat); m.position.set(x, y, z); m.visible = false; m.renderOrder = 9; m.name = "drones"; S.group.add(m); const SH = shapes.map((f) => fit(f(n), n)), load = (P0, C0, l) => { for (let i = 0; i < n; i++) { const q = l[i]; P0[i * 3] = q[0]; P0[i * 3 + 1] = q[1]; P0[i * 3 + 2] = q[2]; C0[i * 3] = q[3]; C0[i * 3 + 1] = q[4]; C0[i * 3 + 2] = q[5]; } }, up = () => { for (const k in at) g.attributes[k].needsUpdate = true; };
    let i = 0, hold = 0; return { m, n: SH.length, start() { i = 0; load(A, CA, SH[0]); load(B, CB, SH[1 % SH.length]); up(); U.uM.value = 0; U.uL.value = 0; hold = 5; m.visible = true; },
      update(dt, k) { U.uT.value += dt; U.uH.value = RJ.renderer.domElement.height; const to = k > 0.95 ? 0 : 1; U.uL.value += clamp(to - U.uL.value, -dt * 0.5, dt * 0.5); if (hold > 0) { hold -= dt; return; } U.uM.value += dt / 5.5; if (U.uM.value >= 1) { i++; if (i < SH.length - 1) { load(A, CA, SH[i]); load(B, CB, SH[i + 1]); up(); U.uM.value = 0; hold = 8.5; } else { U.uM.value = 1; hold = 1e9; } } },
      end() { m.visible = false; } };
  };
  const fit = (l, n) => { const o = []; for (let i = 0; i < n; i++) o.push(l.length > n ? l[Math.floor(i * l.length / n)] : i < l.length ? l[i] : l[Math.floor(R() * l.length)].map((v, k) => (k < 3 ? v + rr(-1, 1) : v))); return o; };
  /** Points spread evenly along lines: [[points …], colour] … */
  const along = (L, n) => { const seg = []; let T = 0; for (const [p, c] of L) for (let i = 0; i + 1 < p.length; i++) { const l = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1], (p[i + 1][2] || 0) - (p[i][2] || 0)); seg.push([p[i], p[i + 1], l, c]); T += l; } const o = []; let d = 0; const st = T / n; for (const [a, b, l, c] of seg) { while (d < l) { const t = d / l; o.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2] || 0, b[2] || 0, t), c[0], c[1], c[2]]); d += st; } d -= l; } return o; };
  const curve = (n, f) => Array.from({ length: n + 1 }, (_, i) => f(i / n));
  const GOLD = [1, 0.72, 0.25], WHITE = [0.9, 0.95, 1], TEAL = [0.15, 0.9, 0.8], RED = [1, 0.2, 0.18], GREEN = [0.25, 1, 0.35], BLUE = [0.25, 0.5, 1], ROSE = [1, 0.35, 0.65];
  const SHAPES = {
    globe: (n) => along([...[-60, -30, 0, 30, 60].map((la) => { const a = la / 57.3; return [curve(36, (t) => [Math.cos(t * TAU) * Math.cos(a) * 90, Math.sin(a) * 90, Math.sin(t * TAU) * Math.cos(a) * 90]), TEAL]; }), ...[0, 1, 2, 3, 4].map((k) => [curve(40, (t) => { const a = t * TAU, b = k / 5 * Math.PI; return [Math.cos(a) * 90 * Math.cos(b), Math.sin(a) * 90, Math.cos(a) * 90 * Math.sin(b)]; }), BLUE])], n),
    falcon: (n) => { const w = (d) => [curve(18, (t) => [d * t * 135, 26 * Math.sin(t * 2.5) + 6, -18 * t]), curve(18, (t) => [d * (135 - t * 125), 26 * Math.sin((1 - t) * 2.5) + 6 - 34 * Math.sin(t * 3.14) - 8 * Math.abs(Math.sin(t * 22)), -18 * (1 - t)]), curve(10, (t) => [d * (12 + t * 105), 4 + 22 * Math.sin(t * 2.4) - 10, -14 * t])]; return along([...w(1).map((q) => [q, GOLD]), ...w(-1).map((q) => [q, GOLD]), [curve(14, (t) => [Math.sin(t * TAU) * 15, 14 + Math.cos(t * TAU) * 34 - 8, 0]), WHITE], [[[-10, -28], [-20, -66], [0, -58], [20, -66], [10, -28]], RED], [[[-4, 40], [0, 32], [5, 40]], RED]], n); },
    dhow: (n) => along([[curve(20, (t) => [-85 + t * 170, -46 - 26 * Math.sin(t * 3.14) + (t > 0.8 ? (t - 0.8) * 70 : 0) + (t < 0.15 ? (0.15 - t) * 90 : 0)]), GOLD], [[[-82, -34], [82, -32]], GOLD], [[[0, -32], [4, 82]], WHITE], [curve(16, (t) => [-50 + 118 * t, 86 - 96 * t - 10 * Math.sin(t * 3.14)]), WHITE], [curve(16, (t) => [-50 + 26 * Math.sin(t * 3.14) * -0.4 + 4 * t, 86 - 106 * t]), WHITE], [curve(12, (t) => [-46 + 112 * t, -20 + 10 * t - 8 * Math.sin(t * 3.14)]), WHITE], ...[0, 1, 2].map((k) => [curve(28, (t) => [-120 + 240 * t, -82 - k * 13 + 5 * Math.sin(t * 25 + k)]), BLUE])], n),
    palm: (n) => along([[curve(16, (t) => [-14 + 20 * t * t, -95 + 130 * t]), [1, 0.55, 0.2]], [curve(16, (t) => [-2 + 14 * t * t, -95 + 130 * t]), [1, 0.55, 0.2]], ...[-2.9, -2.3, -1.7, -1.2, -0.5, 0.1, 0.5].flatMap((a) => { const f = (t) => [6 + Math.cos(-a - 0.1) * 78 * t, 36 + Math.sin(-a) * 62 * t - 62 * t * t + 10 * t]; return [[curve(12, f), GREEN], ...[0.3, 0.45, 0.6, 0.75, 0.9].map((t) => { const p = f(t); return [[p, [p[0] + (p[0] > 6 ? 7 : -7), p[1] - 15]], GREEN]; })]; }), [curve(24, (t) => [6 + Math.cos(t * TAU) * 9, 30 + Math.sin(t * TAU) * 7]), RED], [curve(30, (t) => [-100 + 200 * t, -97 - 6 * Math.cos(t * 9)]), GOLD]], n),
    flower: (n) => { const o = []; for (let i = 0; i < n; i++) { const t = i / n * TAU * 8, k = i / n, r = 100 * Math.sqrt(k) * (0.62 + 0.38 * Math.abs(Math.cos(t * 0.5 * 2.5))); o.push([Math.cos(t) * r, Math.sin(t) * r, 30 * (1 - k) - 10, ...(k < 0.15 ? GOLD : k < 0.6 ? ROSE : [0.75, 0.3, 1])]); } return o; },
    star: (n) => along([1, 0.72, 0.44].map((s, k) => [curve(16, (t) => { const i = Math.round(t * 16), a = i / 16 * TAU + k * 0.2, r = (i % 2 ? 46 : 105) * s; return [Math.sin(a) * r, Math.cos(a) * r, k * 12]; }), [GOLD, TEAL, WHITE][k]]), n),
    field: (n) => { const w = Math.ceil(Math.sqrt(n)); return Array.from({ length: n }, (_, i) => [(i % w - w / 2) * 7, -130, (Math.floor(i / w) - w / 2) * 7, 0.2, 0.5, 0.9]); },
    rings: (n) => { const o = []; for (let i = 0; i < n; i++) { const k = i % 5, a = i / n * TAU * 7 + k; o.push([Math.cos(a) * (46 + k * 13), (k - 2) * 26, Math.sin(a) * (46 + k * 13), ...[RED, GOLD, GREEN, TEAL, BLUE][k]]); } return o; }
  };
  CE.SHAPES = SHAPES;

  /** Fountains that dance on a lake: an arc of jets, a ring, tall ones in the middle. */
  CE.fountains = function (C, o) {
    const w = CE.water(C, ...CE.geo(C, ...o.at), o.r, 700, true); if (!w) { console.warn("No lake for " + o.id); return null; } const k0 = (o.r || 40) / 60;
    return LK.site({ id: o.id, name: o.name, x: w[0], y: CE.level(C, w[0], w[1]), z: w[1], rot: o.rot || 0, r: 260, load: 4200, async build(S) {
      const J = [], add = (x, z, h, n, w2, g) => { const v = Math.sqrt(2 * 9.8 * h), e = X.emitter(S, { x, y: 0.2, z, n, vel: [0, v, 0], spread: v * 0.045, life: 2 * v / 9.8 * 0.94, size: [0.35 + h * 0.008, 1 + h * 0.055], grav: -9.8, cell: 1, col: [[0.95, 0.98, 1]], alpha: 0.6, level: 0, rate: 1.4, reach: 5200 }); e.m.rotation.order = "YXZ"; e.m.userData.moves = true; J.push({ e, x, z, h, g, w: w2 }); };
      for (let i = 0; i < 15; i++) { const a = (i / 14 - 0.5) * 2.2; add(Math.sin(a) * 86 * k0, (62 - Math.cos(a) * 86) * k0, 26, 42, 1, 0); } for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(Math.cos(a) * 24 * k0, Math.sin(a) * 24 * k0, 44, 46, 0.6, 1); } add(0, 0, 118, 190, 0, 2); add(-34 * k0, 6, 74, 90, 0.2, 3); add(34 * k0, 6, 74, 90, 0.2, 3);
      const li = []; for (const j of J) for (let q = 0; q < 3; q++) li.push([j.x + rr(-1, 1), 0.7, j.z + rr(-1, 1), 1, 0.82, 0.5, 2.6]); X.lights(S, li, {}); const B = [-1, 0, 1].map((k) => X.beam(S, k * 40 * k0, 1, 18 * k0, 260, 0.6, 9, { col: [[1, 0.75, 0.4], [0.6, 0.8, 1], [1, 0.75, 0.4]][k + 1], level: 0 }));
      let t = 0, on = 0, mu = 0; const lvl = (g, l) => { for (const j of J) if (j.g === g) j.to = l; };
      S.ticks.push((dt) => { t += dt; const n = LK.night(); for (let i = 0; i < 3; i++) { B[i].level = n * on * (0.5 + 0.3 * Math.sin(t * 1.7 + i)); B[i].m.rotation.set(-1.25 + Math.sin(t * 0.5 + i) * 0.2, (i - 1) * 0.4 + Math.sin(t * 0.33 + i * 2) * 0.6, 0); B[i].m.updateMatrixWorld(); } for (const j of J) { if (j.e.level < 0.01) continue; const s = j.w * 0.42; j.e.m.rotation.set(Math.sin(t * 1.35 + j.x * 0.045) * s, 0, Math.cos(t * 1.1 + j.x * 0.06 + j.z * 0.03) * s); j.e.m.updateMatrixWorld(); } });
      const g = P.group(), W = S.world(0, 0, 0), sp = []; for (let i = 0; i < 900 && sp.length < 90; i++) { const a = R() * TAU, d = rr(o.r * 0.8, o.r * 3.2), x = Math.cos(a) * d, z = Math.sin(a) * d, q = S.world(x, 0, z), h = C.opts.ground(q[0], q[2]); if (C.inside(q[0], q[2], 1) || C.opts.water && C.opts.water(q[0], q[2]) || RJ.osm.inWater && RJ.osm.inWater(C, q[0], q[2])) continue; if (CE.isWater(C, q[0], q[2])) continue; sp.push([x, h - S.y + RJ.streets.UP, z]); } for (const [x, y, z] of sp) { const p = P.add(S, { kit: pick(["tourist", "city", "tourist"]), kids: 0.15, x, y, z, act: pick(["stand", "photo", "point", "lookup", "talk"]), group: g }); p.face(0, 0); } void W;
      Z.add(S, { kind: "fall", x: 0, y: 4, z: 0, r: 190, vol: 0.8, level: () => on }); Z.add(S, { kind: "music", x: 0, y: 4, z: 40, r: 260, vol: 0.9, level: () => mu });
      const set = () => { for (const j of J) j.e.set(j.to || 0); }, off = () => { for (const j of J) { j.to = 0; } set(); on = 0; mu = 0; }, beat = [[1, 0, 0, 0], [0.7, 1, 0, 0], [0.4, 0.8, 0, 1], [1, 0.3, 0, 0.6], [0, 1, 0, 1], [0.8, 0.8, 0.6, 0], [1, 1, 1, 1]]; let nb = 0, bt = 0;
      lvl(0, 0); E.register({ id: o.id, S, name: o.name, button: o.button, near: o.near || 2600, show: 4800, first: [12, 35], every: [140, 260], phases: [
        { name: "The first jets", secs: 7, start() { on = 0.5; mu = 1; for (const j of J) j.to = j.g === 0 ? 0.6 : 0; set(); } },
        { name: "The water dances", secs: 58, start() { on = 1; bt = 0; nb = 0; }, update(e, dt) { if ((bt -= dt) < 0) { bt = 4.6; const q = beat[nb++ % beat.length]; for (const j of J) j.to = q[j.g]; set(); if (nb % 3 === 0) LK.excite(g, 0.7, 5); } } },
        { name: "All jets", secs: 13, start() { for (const j of J) j.to = 1; set(); LK.excite(g, 1, 12); Z.play(S, "bang", 0, 4, 0, 0.6); } }], cooldown: 30, end: off, stop: off,
        cam(e, t2, p, l) { const a = Math.sin(t2 * 0.05) * 0.7; p[0] = Math.sin(a) * 210; p[1] = 34 + Math.sin(t2 * 0.07) * 14; p[2] = Math.cos(a) * 210; l[0] = 0; l[1] = 42; l[2] = 0; return 58; } });
    } });
  };
  CE.level = (C, x, z) => { const h = C.id === "nyc" ? 0 : RJ.world.gen.height(x, z); return h < -0.6 ? 0 : C.opts.ground(x, z) + RJ.streets.UP - 0.1; };
  /** Is this spot open water (the game's sea, or a lake or river of the street map)? */
  CE.isWater = function (C, x, z) { if (C.opts.water && C.opts.water(x, z)) return true; const t = C.data.meta.tile, l = C.opts.toLocal(x, z), T = C.decode(Math.floor(l[0] / t) + "," + Math.floor(l[1] / t)); if (T) for (const a of T.A) if (a.ty === 3 && RJ.osm.geo.inPoly(a.P, x, z)) return true; return false; };

  /** A drone show over the water or a park. o: { id, name, button, at, up, shapes } */
  CE.droneShow = function (C, o) {
    const w = CE.geo(C, ...o.at), y = Math.max(0, C.opts.ground(w[0], w[1]));
    return LK.site({ id: o.id, name: o.name, x: w[0], y, z: w[1], rot: o.rot || 0, r: 300, load: 7000, async build(S) {
      const D = CE.drones(S, 0, o.up || 260, 0, o.shapes.map((k) => SHAPES[k]), Math.round(820 * LK.amount())); let mu = 0; Z.add(S, { kind: "music", x: 0, y: 40, z: 0, r: 700, vol: 0.8, level: () => mu }); if (RJ.warmUp) { D.m.visible = true; try { await RJ.warmUp(D.m); } catch (e) { /* drawn on first sight */ } D.m.visible = false; }
      E.register({ id: o.id, S, name: o.name, button: o.button, near: o.near || 3600, show: 7500, first: [20, 50], every: [200, 380], phases: [{ name: "The drones rise", secs: 12, start() { mu = 1; D.start(); }, update(e, dt) { D.update(dt, 0); } }, { name: "Shapes in the sky", secs: 14 * (o.shapes.length - 1) - 4, update(e, dt, k) { D.update(dt, k); } }], cooldown: 40, end() { mu = 0; D.end(); }, stop() { mu = 0; D.end(); },
        cam(e, t, p, l) { const a = Math.sin(t * 0.04) * 0.45; p[0] = Math.sin(a) * 430; p[1] = (o.up || 260) - 60; p[2] = Math.cos(a) * 430; l[0] = 0; l[1] = (o.up || 260) + 4; l[2] = 0; return 56; } }); S.drones = D;
    } });
  };

  /** Beams, light bands and lasers from the tallest real towers round a harbour. For CE.harbor's `more`. */
  CE.towerLights = function (o) {
    return async (S, C) => {
      const T = []; for (const t of C.tiles.values()) for (const b of t.B) if (b.h > (o.min || 130) && !b.mh) { const l = S.local(b.cx, b.cz), d = Math.hypot(l[0], l[1]); if (d < (o.reach || 2600)) T.push({ x: l[0], z: l[1], y: b.top - S.y, d, h: b.h, b }); }
      T.sort((a, b) => b.h - b.d * 0.05 - (a.h - a.d * 0.05)); const B = [], pal = [[0.3, 1, 0.55], [0.35, 0.6, 1], [1, 0.35, 0.8], [1, 0.75, 0.3], [0.5, 0.95, 1]], sel = []; for (const q of T) { if (sel.length >= (o.n || 14)) break; if (sel.some((s) => Math.hypot(s.x - q.x, s.z - q.z) < 110)) continue; sel.push(q); }
      sel.forEach((q, i) => { for (let k = 0; k < 2; k++) { const b = X.beam(S, q.x, q.y + 3, q.z, 1500, 1.4, 20, { col: pal[(i + k) % 5], level: 0 }); b.i = i; b.k = k; b.a0 = Math.atan2(-q.x, -q.z); B.push(b); } });
      const L = []; for (const q of sel) { const p = q.b.P, m = p.length; for (let v = 0; v < m; v += 2) { const s = S.local(p[v], p[v + 1]); for (let y = 12; y < q.h; y += 9) { const c = pal[Math.floor(y / 45 + q.x * 0.01 + 50) % 5]; if (L.length < 1500) L.push([s[0], q.y - q.h + y, s[1], c[0], c[1], c[2], 2.6]); } } } const li = X.lights(S, L, { twinkle: true }); if (li && li.m) li.m.visible = false; let t = 0, lv = 0;
      const off = () => { for (const b of B) b.level = 0; if (li && li.m) li.m.visible = false; lv = 0; };
      return { start() { t = 0; if (li && li.m) li.m.visible = true; }, update(dt, k) { t += dt; lv = Math.min(1, lv + dt * 0.4); const n = LK.night(), act = Math.floor(k * 5) % 5; for (const b of B) { const s = t * 0.9 + b.i * 0.5; let pi = -0.9, ya = b.a0, f = 1; if (act === 0) { pi = -0.75 + Math.sin(s) * 0.45; ya += Math.sin(s * 0.7 + b.k * 3) * 0.7; } else if (act === 1) { pi = -1.35; f = Math.max(0, Math.sin(t * 3.2 - b.i * 0.9)) ** 2; } else if (act === 2) { pi = -0.5; ya += (b.k ? 1 : -1) * (0.5 + 0.4 * Math.sin(t * 0.8)); } else if (act === 3) { pi = -1.0 + 0.4 * Math.cos(t * 1.3 + b.k * 3.1); ya = t * 0.5 + b.i * 0.45; } else { pi = -1.2 + Math.sin(t * 2 + b.i) * 0.3; f = 0.7 + 0.3 * Math.sin(t * 9 + b.i * 2); } b.m.rotation.set(pi, ya, 0); b.m.updateMatrixWorld(); b.level = n * lv * f * 0.8; } }, end: off };
    };
  };

  /** A full stadium: stands in steps, thousands of coloured dots, two teams, goals. Local metres round the pitch. */
  CE.stadium = function (o) {
    return LK.site({ id: o.id, name: o.name, x: o.x, y: o.y, z: o.z, rot: o.rot || 0, r: 190, load: 2600, show(S, on) { for (const m of o.far || []) m.visible = !on; }, async build(S) {
      const ey = o.ey || 0.8, r0 = 84, r1 = 152, h = 28, V = [], I = [], N = 56, st = 9; for (let j = 0; j <= st; j++) for (const q of [0, 1]) for (let i = 0; i <= N; i++) { const a = i / N * TAU, k = (j + (q ? 0 : 0)) / st, r = lerp(r0, r1, k), y = lerp(1, h, Math.min(1, (j + q) / (st + 1))); V.push(Math.cos(a) * r, y, Math.sin(a) * r * ey); } const W = N + 1; for (let j = 0; j < (st + 1) * 2 - 1; j++) for (let i = 0; i < N; i++) { const a = j * W + i; I.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(V, 3)); g.setIndex(I); g.computeVertexNormals(); const bowl = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.9, side: THREE.DoubleSide, flatShading: true })); S.group.add(bowl);
      const cv = document.createElement("canvas"); cv.width = 512; cv.height = 340; const c = cv.getContext("2d"); for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? "#3c8a34" : "#347a2e"; c.fillRect(i * 43, 0, 43, 340); } c.strokeStyle = "#f2f4f0"; c.lineWidth = 4; c.strokeRect(14, 14, 484, 312); c.beginPath(); c.moveTo(256, 14); c.lineTo(256, 326); c.stroke(); c.beginPath(); c.arc(256, 170, 44, 0, 7); c.stroke(); c.strokeRect(14, 80, 76, 180); c.strokeRect(422, 80, 76, 180); const tx = new THREE.CanvasTexture(cv); if ("colorSpace" in tx) tx.colorSpace = "srgb"; else tx.encoding = 3001; const field = new THREE.Mesh(new THREE.PlaneGeometry(110, 72), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.95 })); field.rotation.x = -Math.PI / 2; field.position.y = 0.9; field.receiveShadow = true; S.group.add(field);
      await LK.breathe(); const n = Math.round(3400 * LK.amount()), im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 1.05, 0.45), new THREE.MeshStandardMaterial({ roughness: 0.9 }), n), m4 = new THREE.Matrix4(), cc = new THREE.Color(), PAL = [0xf2c81e, 0xf2c81e, 0x1f7a3a, 0xf4f4f0, 0x2a5ab8, 0xd83a30, 0xf4f4f0, 0xf08a2a]; for (let i = 0; i < n; i++) { const j = Math.floor(R() * st), a = R() * TAU, r = lerp(r0, r1, (j + 0.3 + R() * 0.55) / st), y = lerp(1, h, (j + 1) / (st + 1)) + 0.5; m4.makeRotationY(-a); m4.setPosition(Math.cos(a) * r, y, Math.sin(a) * r * ey); im.setMatrixAt(i, m4); im.setColorAt(i, cc.setHex(PAL[Math.floor((a / TAU * 3 % 1 < 0.5 ? 0 : 3) + R() * 5)]).multiplyScalar(0.7 + R() * 0.5)); } im.frustumCulled = false; S.group.add(im);
      const goals = []; LK.lod(S, (b) => { for (const x of [-52.5, 52.5]) { for (const z of [-3.7, 3.7]) b.box(x, 0.9, z, 0.14, 2.5, 0.14, { l: LK.L.plain, c: [0.95, 0.95, 0.95] }); b.box(x, 3.4, 0, 0.14, 0.14, 7.5, { l: LK.L.plain, c: [0.95, 0.95, 0.95] }); } for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.box(x * 100, 1, z * 82, 1.4, 46, 1.4, { l: LK.L.plain, c: rgb(0xb8bcc0) }); b.box(x * 99, 45, z * 81, 9, 5, 1.2, { l: LK.L.plain, c: [1, 0.97, 0.9], w: 255 }); } }, { r: 120, dist: [300, 900, 4000] }); void goals;
      const team = []; for (let i = 0; i < 22; i++) { const s = i < 11 ? -1 : 1, k = i % 11, hx = k ? s * (12 + (k % 4) * 11) : s * 50, hz = k ? ((k * 7) % 11 - 5) * 5.6 : 0, p = P.add(S, { kit: "swimmer", top: i < 11 ? 0xf0f0ea : 0x7a2ac0, x: hx, y: 0.92, z: hz, act: "stand", react: false }); p.home = [hx, hz]; p.tm = s; p.nx = 0; team.push(p); }
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); S.group.add(ball); const B = { x: 0, z: 0, tx: 0, tz: 0, t: 0, y: 0 }; let mu = 0.6, game = 0; const grp = {};
      S.ticks.push((dt) => { if ((B.t -= dt) < 0) { B.sx = B.x; B.sz = B.z; if (B.goal) { B.goal = 0; B.tx = 0; B.tz = 0; B.T = B.t = 3; } else { B.tx = clamp(B.x + rr(-26, 26), -46, 46); B.tz = clamp(B.z + rr(-18, 18), -30, 30); B.T = B.t = rr(1.3, 2.6); if (B.shoot) { B.shoot = 0; B.goal = 1; B.tx = Math.sign(B.x || 1) * 53.4; B.tz = rr(-2.5, 2.5); B.T = B.t = 1.1; } } } const k = 1 - Math.max(0, B.t) / (B.T || 1); if (B.sx != null) { B.x = lerp(B.sx, B.tx, k); B.z = lerp(B.sz, B.tz, k); B.y = Math.sin(k * 3.14) * Math.hypot(B.tx - B.sx, B.tz - B.sz) * 0.12; } ball.position.set(B.x, 1.25 + B.y, B.z);
        for (const p of team) if ((p.nx -= dt) < 0) { p.nx = rr(0.9, 2); const f = Math.abs(p.home[0]) > 45 ? 0.05 : rr(0.3, 0.75), x = clamp(lerp(p.home[0], B.tx, f) + rr(-4, 4), -51, 51), z = clamp(lerp(p.home[1], B.tz, f) + rr(-4, 4), -33, 33); p.go(x, 0.92, z, rr(3, 6), "run"); } });
      Z.add(S, { kind: "cheer", x: 0, y: 10, z: 0, r: 420, vol: 0.9, level: () => mu }); void grp; void game;
      E.register({ id: o.id, S, name: o.name, button: o.button, near: 1600, show: 3000, first: [15, 40], every: [160, 300], phases: [
        { name: "Attack", secs: 5, start() { mu = 0.8; B.shoot = 1; Z.play(S, "whistle", 0, 2, 0, 1); } }, { name: "Goal! The stands explode", secs: 17, start(e) { mu = 1; e.n = 0; Z.play(S, "horn", 0, 10, 0, 1); }, update(e, dt) { if ((e.n -= dt) < 0) { e.n = 0.8; const a = R() * TAU, r = rr(92, 140); X.confetti(S, Math.cos(a) * r, 14, Math.sin(a) * r * ey, 70, { vel: [-Math.cos(a) * 9, 16, -Math.sin(a) * 9], life: 9, size: [0.45], colours: [0xf2c81e, 0x1f9a4a, 0xf4f4f0, 0x2a5ab8] }); X.burst(S, { x: Math.cos(a + 1) * r, y: 16, z: Math.sin(a + 1) * r * ey, n: 10, vel: [0, 5, 0], spread: 3, life: 7, size: [2, 13], drag: 0.5, col: [pick([[0.95, 0.8, 0.15], [0.15, 0.6, 0.3], [0.9, 0.25, 0.2]])], alpha: 0.6, wind: 1 }); } } }, { name: "Songs from the stands", secs: 10, start() { mu = 0.75; } }], cooldown: 30, end() { mu = 0.6; }, stop() { mu = 0.6; },
        cam(e, t, p, l) { const a = 0.6 + t * 0.04; p[0] = Math.cos(a) * 118; p[1] = 46; p[2] = Math.sin(a) * 100; l[0] = 0; l[1] = 4; l[2] = 0; return 62; } });
    } });
  };

  /** Sun, sand and sea: people, parasols and swimmers on the sand areas of the street map. */
  CE.beach = function (C, id, la, lo, name, n) {
    const w = CE.geo(C, la, lo), y = C.opts.ground(w[0], w[1]);
    const T0 = LK.site({ id, name: name || "THE BEACH", x: w[0], y, z: w[1], r: 420, load: 1500, async build(S) {
      const t = C.data.meta.tile, l = C.opts.toLocal(w[0], w[1]), poly = []; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const T = C.decode((Math.floor(l[0] / t) + i) + "," + (Math.floor(l[1] / t) + j)); if (T) for (const a of T.A) if (a.ty === 6) poly.push(a.P); }
      const N = Math.round((n || 150) * LK.amount()), par = [], CO = [0xd8402e, 0xf2c14e, 0x2a8ac0, 0xf4f0e4, 0x2f9a6a, 0xe86aa0]; let made = 0; for (let i = 0; i < N * 60 && made < N; i++) { const x = w[0] + rr(-430, 430), z = w[1] + rr(-430, 430); let on = false; for (const p of poly) if (RJ.osm.geo.inPoly(p, x, z)) { on = true; break; } const h = C.opts.ground(x, z); if (!on || h < 0.35 || C.inside(x, z, 2)) continue; const q = S.local(x, z), Y = h - y + 0.32; made++; if (R() < 0.35) { par.push({ x: q[0] + 0.7, y: Y, z: q[1], ry: R() * 6, s: 1.1, c: rgb(pick(CO)) }); } P.add(S, { kit: R() < 0.8 ? "swimmer" : "tourist", kids: 0.15, x: q[0], y: Y, z: q[1], yaw: R() * TAU, act: pick(["lie", "lie", "sit", "sittalk", "stand", "talk", "wave", "stroll", "dance"].slice(0, 8)) }); if (!(made % 30)) await LK.breathe(); }
      if (par.length) LK.scatter(S, (b) => b.parasol(0, 0, 0, 0), par, { dist: [140, 0, 700] }); Z.add(S, { kind: "waves", x: 0, y: 1, z: 0, r: 420, vol: 0.6, level: () => 1 }); Z.add(S, { kind: "murmur", x: 0, y: 1, z: 0, r: 200, vol: 0.4, level: () => 0.7 }); S.made = made;
    } }); T0.quiet = true; return T0;
  };

  /** An elevated railway over real streets with trains on it all day. o: { id, pts: [[la, lo] …] closed or not, loop, cars, trains, y } */
  CE.elevated = function (C, o) {
    const g = o.pts.map((q) => CE.geo(C, ...q)), cx = g.reduce((a, q) => a + q[0], 0) / g.length, cz = g.reduce((a, q) => a + q[1], 0) / g.length, y = C.opts.ground(cx, cz), r = Math.max(...g.map((q) => Math.hypot(q[0] - cx, q[1] - cz)));
    const T = LK.site({ id: o.id, name: o.name || o.id, x: cx, y, z: cz, r: r + 80, load: 2600, async build(S) {
      const way = []; for (let i = 0; i < g.length - (o.loop ? 0 : 1); i++) { const s = CE.street(C, g[i], g[(i + 1) % g.length], 120); const l = s ? s.pts : [g[i], g[(i + 1) % g.length]]; for (const q of l) { const e = way[way.length - 1]; if (!e || Math.hypot(e[0] - q[0], e[1] - q[1]) > 14) way.push(q); } } if (o.loop && Math.hypot(way[0][0] - way[way.length - 1][0], way[0][1] - way[way.length - 1][1]) < 14) way.pop();
      const H = o.y || 7.2, soft = []; way.forEach((q, i) => { const p = way[(i + way.length - 1) % way.length], n = way[(i + 1) % way.length], a = Math.hypot(p[0] - q[0], p[1] - q[1]), b = Math.hypot(n[0] - q[0], n[1] - q[1]), turn = Math.abs(Math.atan2((q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]), (q[0] - p[0]) * (n[0] - q[0]) + (q[1] - p[1]) * (n[1] - q[1]))); if (turn > 0.5 && a > 30 && b > 30) { const c = 22; soft.push([lerp(q[0], p[0], c / a), lerp(q[1], p[1], c / a)], [lerp(q[0], (p[0] + n[0]) / 2, 0.06), lerp(q[1], (p[1] + n[1]) / 2, 0.06)], [lerp(q[0], n[0], c / b), lerp(q[1], n[1], c / b)]); } else soft.push(q); });
      const path = M.path(S, soft.map(([x, z]) => { const l = S.local(x, z); return [l[0], C.opts.ground(x, z) - y + H, l[1]]; }), { loop: o.loop, step: 5 }); if (o.loop) path.len = path.len; const st = 12, list = [], stn = []; for (let d = 0; d < path.len - 1; d += st) { path.at(d, a3); path.at(d + st, b3); const k = { x: (a3[0] + b3[0]) / 2, y: (a3[1] + b3[1]) / 2, z: (a3[2] + b3[2]) / 2, ry: Math.atan2(b3[0] - a3[0], b3[2] - a3[2]), s: 1, sz: Math.hypot(b3[0] - a3[0], b3[2] - a3[2]) / st + 0.02 }; list.push(k); if (Math.floor(d / 620) !== Math.floor((d - st) / 620)) k.stop = 1; } list.forEach((k, i) => { for (let j = -3; j <= 3; j++) if ((list[(i + j + list.length) % list.length] || {}).stop && i !== 0) { stn.push(k); break; } });
      const L = LK.L, ST = { l: L.plate || L.sheet || L.plain, c: rgb(0x5a6a62) }, WD = { l: L.timber || L.plain, c: rgb(0x6a5a48) }, CO = { l: L.concrete, c: rgb(0xb0aca2) };
      LK.scatter(S, (b) => { const f = b.lod || 0; for (const d of [1, -1]) { b.box(d * 3.7, -1.35, 0, 0.34, 1.1, 12, ST); b.box(d * 1.3, -1.1, 0, 0.26, 0.85, 12, ST); b.box(d * 5.0, -H - 0.1, 0, 0.42, H - 1.2, 0.42, ST); if (!f) { b.box(d * 4.1, 0.0, 0, 0.06, 1.0, 12, ST); b.box(d * 5.0, -H - 0.1, 0, 0.8, 0.7, 0.8, CO); } } b.box(0, -1.45, 0, 10.4, 0.75, 0.5, ST); b.box(0, -0.26, 0, 8.3, 0.2, 12, WD); if (!f) { for (const x of [-2.72, -1.28, 1.28, 2.72]) b.box(x, -0.06, 0, 0.09, 0.14, 12, { l: L.plain, c: [0.55, 0.52, 0.5] }); } }, list, { dist: [180, 700, 2600], shadow: true });
      if (stn.length) LK.scatter(S, (b) => { for (const d of [1, -1]) { b.box(d * 5.6, -0.3, 0, 3.0, 1.1, 12, WD); b.box(d * 5.7, 3.7, 0, 3.4, 0.16, 12, { l: L.sheet || L.plain, c: rgb(0x3a6a5a) }); if (!b.lod) { for (const z of [-4, 4]) b.box(d * 6.4, 0.8, z, 0.14, 2.9, 0.14, ST); b.box(d * 7.0, 0.8, 0, 0.08, 1.1, 12, ST); b.box(d * 5.6, 3.55, 0, 0.3, 0.1, 9, { l: L.plain, c: [1, 0.9, 0.7], w: 255 }); } } }, stn, { dist: [180, 700, 2200] });
      await LK.breathe(); const wait = P.group(); for (const k of stn) for (const d of [1, -1]) for (let i = 0; i < 2; i++) if (R() < 0.7) { const q = rr(-5, 5), c = Math.cos(k.ry), s = Math.sin(k.ry); P.add(S, { kit: "city", x: k.x + c * d * 5.3 + s * q, y: k.y + 0.8, z: k.z - s * d * 5.3 + c * q, yaw: k.ry + (d > 0 ? -1.57 : 1.57), act: pick(["stand", "phone", "talk", "shift"]), group: wait }); }
      await M.ready([o.type || "metro"]); const nc = o.cars || 4, V = 11; for (let t = 0; t < (o.trains || 4); t++) { const dir = t % 2 ? 1 : -1, tr = { d: path.len * t / (o.trains || 4), v: V, w: 0, nx: 200 }, wag = []; for (let i = 0; i < nc; i++) { const m = steer(S, o.type || "metro", o.color ? { color: o.color } : {}); m.sig = 4; wag.push(m); }
        wag[0].tick = (q, dt) => { sd.x = q.x; sd.y = q.y; sd.z = q.z; if (tr.w > 0) { tr.w -= dt; tr.v = 0; } else { const to = Math.min(V, Math.sqrt(Math.max(0.3, tr.nx) * 1.8)); tr.v += clamp(to - tr.v, -dt * 3, dt * 0.9); tr.nx -= tr.v * dt; if (tr.nx < 0.6) { tr.nx = 620; tr.w = 7; Z.play(S, "chime", q.x, q.y + 2, q.z, 0.5, { r: 90 }); } } tr.d += dir * tr.v * dt; const span = nc * 16.2; if (!o.loop) { if (tr.d < span || tr.d > path.len - span) { tr.d = clamp(tr.d, span, path.len - span); } } wag.forEach((m, i) => { const d = tr.d - dir * i * 16.2; sail(m, path, d, 0); path.at(d + 5 * dir, a3); path.at(d - 5 * dir, b3); m.y = (a3[1] + b3[1]) / 2 - 0.02; m.yaw = Math.atan2(a3[0] - b3[0], a3[2] - b3[2]); m.pitch = -Math.atan2(a3[1] - b3[1], 10); const dx = a3[0] - b3[0], dz = a3[2] - b3[2], l = Math.hypot(dx, dz) || 1; m.x -= dz / l * 2 * -1; m.z += dx / l * 2 * -1; }); }; const sd = Z.add(S, { kind: "rail", x: 0, y: 3, z: 0, r: 130, vol: 0.7, level: () => Math.min(1, tr.v / 9) }); }
    } }); T.quiet = true; return T;
  };

  /* ======================= San Francisco ======================= */
  CL.place("sf", (C) => {
    const g = (la, lo) => CE.geo(C, la, lo), br = g(37.8199, -122.4783);
    CE.race(C, { id: "sf-regatta", name: "Golden Gate Regatta", button: "START THE REGATTA", at: g(37.8265, -122.4640), r: 430, axis: 1.35, type: "yacht", n: 8, v: 8, gap: 15, laps: 1, max: 130, colors: [0xf4f4f0, 0xd8402e, 0x2a6ab0, 0xf2c14e, 0x2f9a6a, 0xe86a2a], guests: ["tallship", "yacht", "tourboat", "yacht"], near: 5200, load: 7000, camY: 15, more: async (S) => {
      const l = S.local(br[0], br[1]), F = [CE.fogBank(S, l[0] - 260, 46, l[1], { w: 700, d: 1500, h: 46 }), CE.fogBank(S, l[0] + 340, 30, l[1] + 90, { w: 620, d: 900, h: 26, n: 22, size: [90, 180] })]; Z.add(S, { kind: "wind", x: l[0], y: 60, z: l[1], r: 700, vol: 0.5, level: () => F[0].level });
      let t = 0; return { start() { F[0].set(1); t = 8; }, update(dt, k) { if (k > 0.2) F[1].set(0.8); if ((t -= dt) < 0) { t = 22; Z.play(S, "horn", l[0], 40, l[1], 0.8, { r: 1500 }); } }, end() { F[0].set(0); F[1].set(0); } }; } });
    CE.tram(C, { id: "sf-cable-a", a: [37.7937, -122.3965], b: [37.7913, -122.4160], type: "cablecar", color: 0x7a1f22, n: 4, speed: 4.3 });
    CE.tram(C, { id: "sf-cable-b", a: [37.7866, -122.4085], b: [37.7965, -122.4104], type: "cablecar", color: 0x22463a, n: 3, speed: 4.3 });
    CE.fire(C, 37.7985, -122.4075); CE.concert(C, 37.7848, -122.4024, { text: "GARDEN SESSIONS", rot: 0.8 });
  });
  /* ======================= Tokyo ======================= */
  CL.place("tokyo", (C) => {
    const g = (la, lo) => CE.geo(C, la, lo);
    CE.harbor(C, { id: "tokyo-river", name: "Summer Night Fireworks", button: "START THE SUMMER FIREWORKS", at: g(35.6440, 139.7680), r: 330, axis: 0.4, view: 2.2, barges: 6, up: 250, size: 2.7, secs: 85, types: ["lantern", "lantern", "tourboat", "lantern", "lantern", "yacht", "lantern", "lantern", "tourboat", "lantern"], gather: "Lantern boats gather" });
    CE.parade(C, { id: "tokyo-lanterns", name: "Avenue Lantern Festival", button: "START THE LANTERN FESTIVAL", a: [35.6651, 139.7120], b: [35.6697, 139.7032], line: ["march", "fl_drum", "march", "fl_whale", "march", "fl_drum", "bl_fish", "march", "fl_bird"], march: ["band", "formal", "monk", "band"], paper: 0.6, paperC: [0xffc8d8, 0xffe0ea, 0xffffff], colours: ["#ffd8e4", "#ffc0d4", "#ffffff"] });
    CE.fire(C, 35.6628, 139.7310); CE.concert(C, 35.6698, 139.6958, { text: "PARK STAGE", rot: 1.2 });
  });
  CL.add("tokyo", async (S, V, C) => { await CE.screens(C, [[35.6595, 139.7005, 150, 40], [35.6938, 139.7034, 170, 44], [35.6640, 139.6985, 90, 10]]); });
  /* ======================= Dubai ======================= */
  CL.place("dubai", (C) => {
    CE.fountains(C, { id: "dubai-fountain", name: "The Dancing Fountains", button: "START THE FOUNTAIN SHOW", at: [25.1953, 55.2755], r: 44, rot: 0.6 });
    CE.droneShow(C, { id: "dubai-drones", name: "Drone Show", button: "START THE DRONE SHOW", at: [25.2040, 55.2640], up: 330, rot: -0.7, near: 4200, shapes: ["field", "globe", "falcon", "dhow", "palm", "flower", "star", "field"] });
    CE.race(C, { id: "dubai-dhows", name: "Dhow Race", button: "START THE DHOW RACE", at: CE.geo(C, 25.2330, 55.2500), r: 400, type: "dhow", axis: 0.8, n: 7, v: 6.5, gap: 20, max: 110, guests: ["yacht", "yacht", "speedboat"] });
    CE.fire(C, 25.1868, 55.2660); CE.concert(C, 25.1925, 55.2790, { text: "DESERT NIGHTS", rot: -0.6 }); CE.beach(C, "dubai-beach", 25.2255, 55.2560, "JUMEIRAH SHORE", 110);
  });
  /* ======================= Rio de Janeiro ======================= */
  CL.place("rio", (C) => {
    const g = (la, lo) => CE.geo(C, la, lo);
    CE.parade(C, { id: "rio-carnival", name: "Rio Carnival", button: "START THE CARNIVAL", a: [-22.9020, -43.1787], b: [-22.9125, -43.1757], line: ["march", "fl_bird", "march", "march", "fl_whale", "march", "fl_drum", "march", "fl_comet", "march", "fl_city", "march"], march: ["band", "swimmer", "formal", "tourist", "band"], paper: 1.2, paperC: [0xf2c81e, 0x1f9a4a, 0xe8453c, 0x3a8ad0, 0xe86ab0, 0xffffff], colours: ["#f2c81e", "#1f9a4a", "#e8453c", "#3a8ad0", "#e86ab0"] });
    CE.harbor(C, { id: "rio-bay", name: "New Year on the Bay", button: "START THE BEACH FIREWORKS", at: g(-22.9760, -43.1790), r: 300, axis: 0.5, view: 2.4, barges: 6, up: 260, size: 2.8, types: ["yacht", "tourboat", "yacht", "trawler", "yacht", "yacht"], gather: "Boats gather off the beach" });
    const st = C.opts.arena; if (st) CE.stadium({ id: "rio-stadium", name: "Match Day", button: "SCORE A GOAL", x: st.x, y: st.y, z: st.z, rot: st.yaw, ey: 0.8, far: st.far });
    CE.beach(C, "rio-beach", -22.9712, -43.1822, "COPACABANA", 190); CE.fire(C, -22.9068, -43.1790); CE.concert(C, -22.9195, -43.1765, { text: "BAIA AO VIVO", rot: 2.4 });
  });
  /* ======================= Hong Kong ======================= */
  CL.place("hk", (C) => {
    const g = (la, lo) => CE.geo(C, la, lo);
    CE.harbor(C, { id: "hk-harbor", name: "Harbour of Light", button: "START THE HARBOUR LIGHT SHOW", at: g(22.2895, 114.1690), r: 330, axis: 1.45, view: 3.1, barges: 4, up: 230, size: 2.4, secs: 80, types: ["junk", "tourboat", "junk", "junk", "yacht", "junk", "tourboat", "junk"], gather: "Junks sail in", phase: "Light and fire over the harbour", more: CE.towerLights({ n: 15, min: 140, reach: 3000 }) });
    CE.tram(C, { id: "hk-tram", a: [22.2816, 114.1575], b: [22.2785, 114.1735], type: "tram", color: 0x1f6a48, n: 4, speed: 7 });
    CE.fire(C, 22.2765, 114.1760); CE.concert(C, 22.2822, 114.1886, { text: "HARBOUR SOUND", rot: 0 });
  });
  CL.add("hk", async (S, V, C) => { await CE.screens(C, [[22.2800, 114.1840, 150, 34], [22.2975, 114.1722, 170, 34], [22.2815, 114.1580, 120, 16]]); });
  /* ======================= Chicago ======================= */
  CL.place("chicago", (C) => {
    const g = (la, lo) => CE.geo(C, la, lo);
    CE.elevated(C, { id: "chicago-loop", loop: true, pts: [[41.8857, -87.6339], [41.8857, -87.6262], [41.8769, -87.6260], [41.8768, -87.6337]], cars: 4, trains: 4, color: 0xc8ccd0 });
    CE.race(C, { id: "chicago-eights", name: "River Race of the Eights", button: "START THE RIVER RACE", line: [[41.8868, -87.6374], [41.8876, -87.6335], [41.8874, -87.6290], [41.8880, -87.6245], [41.8893, -87.6200], [41.8888, -87.6150]], w: 13, type: "eight", n: 4, v: 6.2, gap: 7.5, max: 260, kit: "rafter", act: "row", near: 2600 });
    CE.harbor(C, { id: "chicago-lake", name: "Lakefront Fireworks", button: "START THE LAKE FIREWORKS", at: g(41.8860, -87.6000), r: 320, axis: 0, view: 1.57, barges: 6, up: 250, size: 2.7, types: ["yacht", "tourboat", "yacht", "tallship", "yacht", "tourboat"], gather: "Boats gather on the lake" });
    CE.fire(C, 41.8962, -87.6295); CE.concert(C, 41.8816, -87.6190, { text: "LAKESIDE NIGHTS", rot: 1.5 });
  });
  /* ======================= Tampa ======================= */
  CL.place("tampa", (C) => {
    const g = (la, lo) => CE.geo(C, la, lo);
    CE.harbor(C, { id: "tampa-boats", name: "Treasure Fleet Boat Parade", button: "START THE BOAT PARADE", at: g(27.9290, -82.4560), r: 300, axis: 0.2, view: 1.2, barges: 5, up: 240, size: 2.6, types: ["tallship", "yacht", "speedboat", "yacht", "tallship", "tourboat", "yacht", "speedboat", "yacht", "tallship"], gather: "The treasure fleet sails in" });
    CE.race(C, { id: "tampa-powerboats", name: "Powerboat Grand Prix", button: "START THE POWERBOAT RACE", at: g(27.9130, -82.4450), r: 460, axis: 0.3, type: "racer", motor: true, n: 8, v: 34, gap: 11, laps: 6, max: 90, guests: ["yacht", "tourboat", "yacht", "speedboat"], camY: 20 });
    CE.tram(C, { id: "tampa-tram", a: [27.9470, -82.4580], b: [27.9425, -82.4490], type: "tram", color: 0xc8a24a, n: 2, speed: 7 });
    CE.fire(C, 27.9530, -82.4575); CE.concert(C, 27.9492, -82.4616, { text: "RIVERWALK LIVE", rot: 1.57 });
  });
})(window.RJ);

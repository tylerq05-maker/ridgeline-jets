/* Jet City — the people of the village and how they move. Everyone follows "legs": a walk, run, leap, climb or pause
 * whose position is an exact function of time, so nobody drifts, floats or slides; the body blends between poses on
 * top of that. Rooftop runners travel a network built from the houses' real ridges. Near people are drawn in full,
 * far ones with fewer shapes, and people nobody can see are only moved on. */
(function (RJ) {
  "use strict";
  const K = RJ.vkit, G = RJ.vland, B = RJ.vbody, X = RJ.vfx, T = RJ.vtown, S = K.S, TAU = Math.PI * 2, GY = G.GY;
  const L = (RJ.vlife = { ready: false, all: [], counts: {} }), FIG = (L.FIG = 9.6), C = B.C;
  const HOLD = 0, WALK = 1, RUN = 2, LEAP = 3, CLIMB = 4, DASH = 5; Object.assign(L, { HOLD, WALK, RUN, LEAP, CLIMB, DASH });
  let now = 0, R = K.rng(88123); const rnd = (a, b) => a + (b - a) * R(), pick = (l) => l[Math.floor(R() * l.length)]; L.rnd = rnd; L.pick = pick;
  const pk = X.pack, hex = (h) => pk(((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255);
  const lin = (l) => l.map((h) => { const f = (q) => Math.pow(q / 255, 1.25); return pk(f((h >> 16) & 255), f((h >> 8) & 255), f(h & 255)); });
  const SKIN = lin([0xf0c9a4, 0xe0b088, 0xc98f63, 0xa06a43, 0x7a4d31]), HAIR = lin([0x1d1a1c, 0x3b2a20, 0x6d4a2c, 0xa07a45, 0xc9c4ba, 0x7a2f22, 0x2e3a55]);
  /** The five companies: each has its own cloth. Bright sashes and scarves are what you see from the air. */
  const CLAN = (L.CLAN = [ // main, accent, outfit
    { name: "Reedwalkers", m: lin([0x2f4a52, 0x35575e, 0x27404c]), a: lin([0xf0a93a, 0xf4bd55]), k: 0 },
    { name: "Ember Lanterns", m: lin([0x7a2a22, 0x8c3527, 0x64231f]), a: lin([0xffd27a, 0xf6b64c]), k: 2 },
    { name: "Tide Bells", m: lin([0x2b5fa0, 0x3570b4, 0x244f8a]), a: lin([0xe8f3f5, 0xbfe3ea]), k: 1 },
    { name: "Quiet Moss", m: lin([0x4d6238, 0x5a7040, 0x3f5230]), a: lin([0xd9553b, 0xe4694a]), k: 0 },
    { name: "Paper Moons", m: lin([0x5c4a7a, 0x6c5890, 0x4b3c66]), a: lin([0xf3e8c8, 0xe9d49a]), k: 3 },
  ]);
  const FOLK = lin([0x9a6a4a, 0x6f8a86, 0xb0563c, 0x50658a, 0x8a7a4a, 0x7a5a72, 0xc09a5a, 0x5a7a58, 0xa8a08e, 0x44525c]), FOLKA = lin([0xe8d9b8, 0xd6b25a, 0xc4553a, 0x3d5a78, 0xe0c4c0, 0x7d9a70]);

  function person(o) {
    const s = R(), a = { x: 0, y: GY, z: 0, yaw: 0, px: 0, pz: 0, kind: 5, col: null, scale: FIG, seed: s, role: "", clip: C.idle, ct: now, k: 9, P: new Float32Array(16), Q: new Float32Array(16), fz: s * 9, spd: 0, sv: 0, weapon: 0, leg: HOLD, t0: 0, T: 0, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, h: 0, flip: 0, ty: 0, next: null, hill: false, hide: false, tier: 3, think: 0, face: 0, clan: -1, node: null, tag: 0, dress: 0, busy: null, home: null };
    Object.assign(a, o); if (!a.col) a.col = a.clan >= 0 ? [pick(CLAN[a.clan].m), pick(CLAN[a.clan].a), pick(SKIN), pick(HAIR)] : [pick(FOLK), pick(FOLKA), pick(SKIN), pick(HAIR)]; a.bx = a.ax = a.x; a.by = a.ay = a.y; a.bz = a.az = a.z; a.face = a.yaw; (a.busy ? L.cast : L.all).push(a); return a;
  }
  L.cast = []; L.person = person;
  const clan = (c, o) => person(Object.assign({ clan: c, kind: CLAN[c].k, ninja: true }, o));

  /* ---- legs ---- */
  const start = (a, k, x, y, z, T_, clip) => { a.leg = k; a.t0 = now; a.T = Math.max(0.05, T_); a.ax = a.x; a.ay = a.y; a.az = a.z; a.bx = x; a.by = y; a.bz = z; const d = Math.hypot(x - a.x, z - a.z); if (d > 1) a.face = Math.atan2(x - a.x, z - a.z); a.sv = k === HOLD ? 0 : d / a.T; pose(a, clip); };
  const pose = (a, clip) => { if (clip && a.clip !== clip) { a.clip = clip; a.ct = now; } }; L.pose = pose; L.repose = (a, clip) => { a.clip = clip; a.ct = now; };
  L.hold = (a, T_, clip) => { a.leg = HOLD; a.t0 = now; a.T = T_; a.sv = 0; a.ax = a.bx = a.x; a.ay = a.by = a.y; a.az = a.bz = a.z; pose(a, clip); };
  L.walk = (a, x, z, clip, v, y) => { v = v || 13 + a.seed * 5; start(a, WALK, x, y == null ? a.y : y, z, Math.hypot(x - a.x, z - a.z) / v, clip || C.walk); };
  L.run = (a, x, y, z, v) => { v = v || 62; start(a, RUN, x, y, z, Math.hypot(x - a.x, y - a.y, z - a.z) / v, v > 80 ? C.sprint : C.run); };
  L.leap = (a, x, y, z, o) => { o = o || {}; const d = Math.hypot(x - a.x, z - a.z), T_ = o.T || 0.42 + d / 118 + Math.max(0, y - a.y) / 200; start(a, LEAP, x, y, z, T_, C.rise); a.h = o.h == null ? 10 + d * 0.2 + Math.max(0, a.y - y) * 0.1 : o.h; a.flip = o.flip || 0; };
  L.climb = (a, x, y, z, v, wallrun) => { start(a, CLIMB, x, y, z, Math.abs(y - a.y) / (v || 26), wallrun ? C.run : C.climb); a.tag = wallrun ? 1 : 0; };
  L.dash = (a, x, y, z, T_, clip) => { const f = a.face; start(a, DASH, x, y, z, T_, clip || C.sprint); if (clip) a.face = f; };
  L.faceTo = (a, b) => { a.face = Math.atan2(b.x - a.x, b.z - a.z); };
  const move = (a) => { // position from the clock
    const u = a.T > 0 ? Math.min(1, (now - a.t0) / a.T) : 1; let e = u; if (a.leg === DASH) e = 1 - (1 - u) * (1 - u); a.x = a.ax + (a.bx - a.ax) * e; a.z = a.az + (a.bz - a.az) * e; a.y = a.ay + (a.by - a.ay) * e; if (a.leg === LEAP) a.y += a.h * 4 * u * (1 - u); return u; };

  /* ---- the street network ---- */
  let N = []; const nodeAt = (u, v) => { let b = null, d = 1e18; for (const n of N) { const q = (n.u - u) ** 2 + (n.v - v) ** 2; if (q < d) { d = q; b = n; } } return b; };
  function stroll(a) { // next piece of street; people keep to one side
    let n = a.node; if (!n) { n = a.node = nodeAt(...G.toP(a.x, a.z)); } let to = null; for (let i = 0; i < 4; i++) { to = N[pick(n.adj)] || n.adj[0]; if (to && to !== a.prev) break; } if (!to) { L.hold(a, 5, C.idle); return; } a.prev = n; a.node = to; const dx = to.x - n.x, dz = to.z - n.z, l = Math.hypot(dx, dz) || 1, o = a.side || (a.side = (a.seed - 0.5) * 34 + (a.seed > 0.5 ? 7 : -7)); L.walk(a, to.x + (-dz / l) * o + rnd(-5, 5), to.z + (dx / l) * o + rnd(-5, 5), a.carry ? C.carry : C.walk, null, G.flat(to.u, to.v) ? GY : G.landH(to.x, to.z)); a.hill = !G.flat(to.u, to.v) || !G.flat(n.u, n.v);
  }
  const wander = (a) => { if (R() < 0.22) L.hold(a, rnd(2, 7), pick([C.idle, C.talk, C.watch])); else stroll(a); };

  /* ---- the roof network: ridge ends joined by ridges (run) and by leaps between houses ---- */
  let RN = []; const roofs = [];
  async function roofGraph() {
    const cell = new Map(), key = (x, z) => Math.floor(x / 120) + "," + Math.floor(z / 120);
    for (const it of T.items) { const rd = it.mdl.ridges; if (!rd || !rd.length || it.id === "lamp" || it.id.startsWith("stall") || it.id === "bridge" || it.id === "torii") continue; const c = Math.cos(it.ry), s = Math.sin(it.ry), q = (it.sc || 1) * S, w = (p) => { const x = it.x + (p[0] * c + p[2] * s) * q, z = it.z + (-p[0] * s + p[2] * c) * q; return { x, y: it.y + p[1] * q, z, it, adj: [], leaps: [] }; };
      for (const [p, e] of rd) { const a = w(p), b = w(e); const same = Math.hypot(a.x - b.x, a.z - b.z) < 14; const add = (n) => { n.i = RN.length; RN.push(n); const k = key(n.x, n.z); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(n); }; add(a); if (!same) { add(b); a.adj.push(b); b.adj.push(a); } } }
    await K.breathe(); const clear = (a, b, h) => { for (let i = 1; i < 8; i++) { const t = i / 8, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; if (T.topAt(x, z) > a.y + (b.y - a.y) * t + h * 4 * t * (1 - t) + 3) return false; } return true; }; let n = 0;
    for (const a of RN) { const cx = Math.floor(a.x / 120), cz = Math.floor(a.z / 120), c = []; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const l = cell.get(cx + i + "," + (cz + j)); if (l) for (const b of l) { if (b.it === a.it && a.adj.length) continue; const d = Math.hypot(b.x - a.x, b.z - a.z); if (d > 34 && d < 225 && Math.abs(b.y - a.y) < 75) c.push([d, b]); } } c.sort((p, q) => p[0] - q[0]); for (const [d, b] of c) { if (a.leaps.length > 4) break; if (clear(a, b, 10 + d * 0.2)) a.leaps.push(b); } if ((++n & 63) === 0) await K.breathe(); }
    for (const a of RN) if (a.leaps.length) roofs.push(a); L.roofNodes = RN.length; L.roofLeaps = RN.reduce((s, a) => s + a.leaps.length, 0);
  }
  /** One step of a rooftop route: along the ridge, then a leap to a roof roughly ahead. */
  function roofStep(a) {
    const n = a.node; if (a.phase === "land") { a.phase = "go"; if (R() < 0.12) { a.phase = "rest"; L.hold(a, rnd(1.5, 6), pick([C.perch, C.watch, C.crouch])); return; } }
    if (a.phase === "rest") a.phase = "go";
    const h = a.face, ahead = (b) => Math.cos(Math.atan2(b.x - a.x, b.z - a.z) - h); if (a.phase !== "ran" && n.adj.length && Math.hypot(n.adj[0].x - a.x, n.adj[0].z - a.z) > 14) { const b = n.adj[0]; a.node = b; a.phase = "ran"; L.run(a, b.x, b.y, b.z, 56 + a.seed * 14); return; }
    if (a.phase === "ran" && !a.wound) { a.wound = true; L.hold(a, 0.13, C.crouch); return; } a.wound = false;
    let best = null, bs = -1e9; for (const b of n.leaps) { if (b === a.prev) continue; const s = ahead(b) + R() * 0.9 - (a.goal ? Math.hypot(b.x - a.goal.x, b.z - a.goal.z) * 0.004 : 0); if (s > bs) { bs = s; best = b; } }
    if (!best) { if (a.prev && n.leaps.includes(a.prev)) best = a.prev; else if (n.leaps.length) best = n.leaps[0]; else { a.phase = "rest"; if (n.adj.length) { a.node = n.adj[0]; L.run(a, a.node.x, a.node.y, a.node.z, 50); a.phase = "ran"; } else L.hold(a, 4, C.perch); return; } }
    if (a.drop && R() < 0.07) { dropDown(a); return; } a.prev = n; a.node = best; a.phase = "land"; const d = Math.hypot(best.x - a.x, best.z - a.z), f = R(); L.leap(a, best.x, best.y, best.z, { flip: d > 80 && f < 0.42 ? 1 : f > 0.86 ? 2 : 0 }); a.landing = true;
  }
  function dropDown(a) { // off the roof into the street, then up another wall
    const m = nodeAt(...G.toP(a.x, a.z)), l = Math.hypot(m.x - a.x, m.z - a.z); if (l > 260) { L.hold(a, 2, C.perch); return; } a.role = "street"; a.sNode = m; L.leap(a, m.x + rnd(-14, 14), G.flat(m.u, m.v) ? GY : G.landH(m.x, m.z), m.z + rnd(-14, 14), { h: 16 }); a.landing = true; a.step = 0; }
  function streetStep(a) { // sprint along the street, run up a wall, back onto the roofs
    if (a.step === 0) { a.step = 1; const m = a.sNode, to = N[pick(m.adj)] || m; const q = Math.min(1, 240 / (Math.hypot(to.x - a.x, to.z - a.z) || 1)); L.run(a, a.x + (to.x - a.x) * q, a.y, a.z + (to.z - a.z) * q, 78); return; }
    if (a.step === 1) { let b = null, d = 1e18; for (const n of roofs) { const q = (n.x - a.x) ** 2 + (n.z - a.z) ** 2; if (q < d) { d = q; b = n; } } a.tn = b; const l = Math.sqrt(d), w = Math.max(0, l - Math.min(l * 0.75, 58)); a.step = 2; L.run(a, a.x + ((b.x - a.x) / (l || 1)) * w, a.y, a.z + ((b.z - a.z) / (l || 1)) * w, 72); return; }
    const b = a.tn; if (a.step === 2) { a.step = 3; const e = Math.max(a.y + 20, Math.min(b.y - 10, a.y + 46)); if (R() < 0.6) { a.face = Math.atan2(b.x - a.x, b.z - a.z); L.climb(a, a.x + (b.x - a.x) * 0.3, e, a.z + (b.z - a.z) * 0.3, 74, true); return; } L.leap(a, b.x, b.y, b.z, { h: 34, flip: 1 }); a.step = 4; return; }
    if (a.step === 3) { a.step = 4; L.leap(a, b.x, b.y, b.z, { h: 14 }); a.landing = true; return; } a.role = "roof"; a.node = b; a.prev = null; a.phase = "land"; roofStep(a);
  }
  /* the woods: from crown to crown */
  let FT = [];
  function forestGraph() { const t = RJ.vwoods.trees, cell = new Map(), k = (x, z) => Math.floor(x / 130) + "," + Math.floor(z / 130); FT = []; for (const q of t) { if (q.k === 7 || q.k === 4 || q.h < 120 || Math.hypot(q.u, q.v) < 6900 && G.flat(q.u, q.v)) continue; const n = { x: q.x, y: q.y + q.h * (q.k === 0 ? 0.62 : 0.8), z: q.z, adj: [] }; FT.push(n); const c = k(q.x, q.z); if (!cell.has(c)) cell.set(c, []); cell.get(c).push(n); } for (const a of FT) { const cx = Math.floor(a.x / 130), cz = Math.floor(a.z / 130); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const b of cell.get(cx + i + "," + (cz + j)) || []) { const d = Math.hypot(b.x - a.x, b.z - a.z); if (b !== a && d > 45 && d < 190 && Math.abs(b.y - a.y) < 90 && a.adj.length < 6) a.adj.push(b); } } FT = FT.filter((a) => a.adj.length > 1); }
  function forestStep(a) { const n = a.node; if (R() < 0.09) { L.hold(a, rnd(1, 5), C.perch); return; } let b = null, s = -9; for (const q of n.adj) { const w = Math.cos(Math.atan2(q.x - a.x, q.z - a.z) - a.face) + R() * 0.9 - (q === a.prev ? 2 : 0); if (w > s) { s = w; b = q; } } a.prev = n; a.node = b; L.leap(a, b.x, b.y, b.z, { h: 12 + R() * 14, flip: R() < 0.18 ? 1 : 0 }); a.landing = false; }

  /* ---- fights: a pair trade blows; every attack gets an answer that fits it ---- */
  const MOVES = [ // clip, reach, hit time, length, blade, height (1 high, 0 low)
    { c: C.jabL, r: 11, h: 0.22, T: 0.55, y: 1 }, { c: C.jabR, r: 11, h: 0.22, T: 0.55, y: 1 }, { c: C.kick, r: 14, h: 0.27, T: 0.72, y: 1 }, { c: C.sweepK, r: 13, h: 0.32, T: 0.8, y: 0 }, { c: C.rising, r: 11, h: 0.27, T: 0.7, y: 1 }, { c: C.cut, r: 16, h: 0.28, T: 0.72, y: 1, b: 1 }, { c: C.cutBack, r: 16, h: 0.25, T: 0.62, y: 1, b: 2 }];
  const fights = (L.fights = []);
  /** o: a, b people; x, y, z centre; r room to move; line: yaw of a ridge to stay on; end: seconds, then onEnd. */
  L.fight = function (o) { o.t = now; o.n = 0; o.st = "square"; o.sc = [0, 0]; o.on = true; o.a.busy = o.b.busy = o; fights.push(o); return o; };
  const keep = (o, x, z) => { let dx = x - o.x, dz = z - o.z; if (o.line != null) { const c = Math.sin(o.line), s = Math.cos(o.line), q = Math.max(-o.r, Math.min(o.r, dx * c + dz * s)); return [o.x + c * q, o.z + s * q]; } const d = Math.hypot(dx, dz); if (d > o.r) { dx *= o.r / d; dz *= o.r / d; } return [o.x + dx, o.z + dz]; };
  const FX_ = (o) => o.near; // effects only where they can be seen
  function beat(o) {
    let A = o.a, D = o.b; if (now < o.t) return; if (o.end && now > o.end && o.st !== "react") { o.on = false; A.busy = D.busy = A.home || null; if (o.onEnd) o.onEnd(o); return; }
    if (o.flipd) { A = o.b; D = o.a; } const dx = D.x - A.x, dz = D.z - A.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d; A.weapon = o.blade ? 1 : 0; D.weapon = o.blade ? 1 : 0;
    if (o.st === "react") { // the answer lands exactly when the blow does
      const m = o.m, q = o.ans; o.st = "square"; o.t = now + Math.max(0.16, m.T - m.h) + (q === "hit" ? 0.35 : 0) + R() * 0.25; L.faceTo(D, A); const cx = (A.x + D.x) / 2, cz = (A.z + D.z) / 2, cy = D.y + (m.y ? 12 : 5);
      if (q === "block") { L.repose(D, o.blade ? C.parry : C.block); const p = keep(o, D.x + ux * 5, D.z + uz * 5); L.dash(D, p[0], D.y, p[1], 0.25, D.clip); if (FX_(o)) { if (o.blade) { X.sparks(cx, cy, cz, 5); X.flash(cx, cy, cz, 11, X.COL.steel, 0.14); } else X.ringOut(cx, cy, cz, 11, X.COL.white, 0.25); } }
      else if (q === "duck") L.repose(D, C.duck); else if (q === "sway") { L.repose(D, C.sway); const p = keep(o, D.x + ux * 9, D.z + uz * 9); L.dash(D, p[0], D.y, p[1], 0.3, D.clip); if (FX_(o)) X.dust(D.x, D.y, D.z, 0.7, 2); }
      else if (q === "hop") { L.leap(D, D.x, D.y, D.z, { h: 15, T: 0.5 }); }
      else if (q === "vault") { const p = keep(o, A.x - ux * 17, A.z - uz * 17); L.leap(D, p[0], D.y, p[1], { h: 21, T: 0.62, flip: 1 }); D.landing = true; o.t = now + 0.68; }
      else { o.sc[o.flipd ? 1 : 0]++; const big = m.c === C.rising || m.c === C.kick; const p = keep(o, D.x + ux * (big ? 30 : 9), D.z + uz * (big ? 30 : 9)); if (FX_(o)) { X.flash(cx, cy, cz, 16, X.COL.white, 0.16); X.burst(X.C.puff, 0, 3, cx, cy, cz, 25, 8, 0.4, 3, 9, 0, 3, X.COL.white, X.COL.dust); } if (big && Math.hypot(p[0] - D.x, p[1] - D.z) > 12) { L.leap(D, p[0], D.y, p[1], { h: 9, T: 0.5 }); L.repose(D, C.hit); D.fell = now + 0.5; o.t = now + 1.9; } else { L.repose(D, C.hit); L.dash(D, p[0], D.y, p[1], 0.3, C.hit); } o.flipd = !o.flipd; }
      if (q !== "hit" && R() < 0.62) o.flipd = !o.flipd; return;
    }
    if (o.st === "square") { // close in, circle or break apart
      L.faceTo(A, D); L.faceTo(D, A); const m = (o.m = pick(o.blade ? MOVES.slice(2) : MOVES.slice(0, 5))), want = m.r + 3, r = R();
      if (o.n > 3 && r < 0.2) { o.n = 0; const p = keep(o, A.x - ux * 34, A.z - uz * 34), q = keep(o, D.x + ux * 34, D.z + uz * 34); L.leap(A, p[0], A.y, p[1], { h: 13, T: 0.55, flip: r < 0.1 ? 1 : 0 }); L.leap(D, q[0], D.y, q[1], { h: 11, T: 0.6 }); A.face = Math.atan2(ux, uz); D.face = Math.atan2(-ux, -uz); A.landing = D.landing = true; o.t = now + rnd(0.9, 1.7); if (FX_(o) && r < 0.06) { X.bolt; } return; }
      if (o.line == null && r > 0.78 && d < 50) { const g = (r > 0.89 ? 1 : -1) * 0.75, c = Math.cos(g), s = Math.sin(g), mx = (A.x + D.x) / 2, mz = (A.z + D.z) / 2, f = (p) => { const ex = p.x - mx, ez = p.z - mz, k = keep(o, mx + ex * c - ez * s, mz + ex * s + ez * c); L.dash(p, k[0], p.y, k[1], 0.75, C.guard); }; f(A); f(D); o.t = now + 0.8; return; }
      o.n++; if (Math.abs(d - want) > 3) { const T_ = Math.max(0.14, Math.min(0.5, Math.abs(d - want) / 85)); const p = keep(o, D.x - ux * want, D.z - uz * want); L.dash(A, p[0], A.y, p[1], T_, d > 40 ? C.sprint : C.guard); L.repose(D, C.guard); o.st = "strike"; o.t = now + T_; return; } o.st = "strike"; }
    if (o.st === "strike") { const m = o.m; L.faceTo(A, D); L.repose(A, m.c); A.k = 22; const r = R(); o.ans = m.y ? (r < 0.4 ? "block" : r < 0.52 ? "duck" : r < 0.7 ? "sway" : r < 0.76 && o.line == null ? "vault" : "hit") : r < 0.45 ? "hop" : r < 0.6 ? "sway" : r < 0.8 ? "block" : "hit"; if (o.even && o.ans === "hit" && R() < 0.5) o.ans = "block"; const p = keep(o, A.x + ux * 4, A.z + uz * 4); L.dash(A, p[0], A.y, p[1], m.h, m.c); if (FX_(o) && m.b) { const w = CLAN[A.clan] ? 1 : 0.8; X.slash(A.x, A.y + 11, A.z, A.face, 17, m.b === 1 ? -1.3 : 1.4, m.b === 1 ? 1.2 : -1.2, m.b === 1 ? 0.55 : 0.1, 2.6, 0.3, 0.8 * w, 0.93 * w, 1); } o.st = "react"; o.t = now + m.h; }
  }

  /* ---- who is where ---- */
  const spot = (id) => G.place(id), W2 = (u, v) => G.toW(u, v);
  function populate() {
    const q = RJ.settings.quality, D = (L.D = q === "low" ? 0.45 : q === "medium" ? 1 : q === "ultra" ? 1.9 : 1.4), n = (k) => Math.round(k * D), all = L.all;
    const inner = N.filter((m) => m.v > 1400), core = inner.filter((m) => Math.hypot(m.u, m.v) < 4700), axis = inner.filter((m) => Math.abs(m.u) < 60);
    const put = (m, o) => ({ ...o, x: m.x + rnd(-20, 20), z: m.z + rnd(-20, 20), y: G.flat(m.u, m.v) ? GY : G.landH(m.x, m.z), node: m });
    for (let i = 0; i < n(250); i++) { const m = pick(i % 3 ? core : i % 5 ? axis.length ? axis : core : inner), kid = R() < 0.12; const a = person(put(m, { kind: kid ? 7 : pick([4, 4, 5, 6, 6]), scale: FIG * (kid ? 0.66 : rnd(0.92, 1.03)), role: "stroll" })); a.carry = !kid && R() < 0.2; }
    for (let i = 0; i < n(96); i++) { const c = i % 5, m = pick(i % 2 ? core : inner), g = clan(c, put(m, { role: "stroll", scale: FIG * rnd(0.98, 1.08) })); if (i % 3 === 0) { const f = clan(c, put(m, { role: "follow", lead: g, off: [rnd(-15, -9), rnd(-14, -6)] })); f.x = g.x + 10; f.z = g.z + 6; } }
    // stalls and shops
    for (const it of T.items) { const f = Math.sin(it.ry), g = Math.cos(it.ry), at = (u, w) => [it.x + (u * g + w * f) * S, it.z + (-u * f + w * g) * S]; if (it.id.startsWith("stall") && R() < 0.8 * Math.min(1, D)) { const [x, z] = at(rnd(-0.6, 0.6), -0.75); person({ x, z, y: GY, yaw: it.ry, kind: pick([4, 6, 5]), role: "still", clip: C.vendor }); if (R() < 0.5) { const [a, b] = at(rnd(-1, 1), 2.3); person({ x: a, z: b, y: GY, yaw: it.ry + Math.PI + rnd(-0.4, 0.4), kind: pick([4, 5, 6, 7]), scale: FIG * 0.97, role: "still", clip: C.talk }); } }
      else if (it.id === "noodle" && R() < 0.75 * D) { const ex = it.def.lot ? it.def.lot[1] / 2 : 8; for (let i = 0; i < 2; i++) { const [x, z] = at(rnd(-4, 4), ex * 0.72); person({ x, z, y: GY, yaw: R() * TAU, kind: pick([4, 5, 6]), role: "still", clip: C.eat }); } }
      else if ((it.id === "merchant" || it.id === "manyhearths") && R() < 0.35 * D) { const [x, z] = at(rnd(-3, 3), (it.def.lot ? it.def.lot[1] / 2 : 7) + 0.6); person({ x, z, y: GY, yaw: it.ry + rnd(-0.6, 0.6), kind: pick([4, 6]), role: "still", clip: pick([C.sweep, C.talk, C.idle]) }); } }
    // conversations
    for (let i = 0; i < n(34); i++) { const m = pick(core), x = m.x + rnd(-30, 30), z = m.z + rnd(-30, 30), k = 2 + Math.floor(R() * 2.4); for (let j = 0; j < k; j++) { const a = (j / k) * TAU + 0.4, o = { x: x + Math.sin(a) * 11, z: z + Math.cos(a) * 11, y: GY, yaw: a + Math.PI, role: "still", clip: C.talk }; if (G.flat(m.u, m.v)) { if (i % 3) person(Object.assign(o, { kind: pick([4, 5, 6]) })); else clan(i % 5, o); } } }
    // gate and hall guards
    for (const [u, v, w] of [[-70, 6905, 0], [70, 6905, 0], [-62, 6640, Math.PI], [62, 6640, Math.PI], [690, 3175, 0], [880, 3175, 0], [-700, 3130, 0], [-575, 3130, 0]]) { const [x, z] = W2(u, v); const [dx, dz] = [Math.sin(w), Math.cos(w)]; clan(0, { x, z, y: G.landH(x, z), yaw: G.yaw(dx, dz), role: "still", clip: C.watch, kind: 1, weapon: 1, scale: FIG * 1.06 }); }
    // rooftops: runners in ones, twos and threes, and people who just sit up there
    for (let i = 0; i < n(66); i++) { const m = pick(roofs), c = i % 5, g = clan(c, { x: m.x, y: m.y, z: m.z, node: m, role: "roof", phase: "go", drop: true, yaw: R() * TAU, scale: FIG * 1.1 }); g.t0 = now - R(); if (i % 3 === 0) for (let j = 0; j < 1 + (i % 2); j++) clan(c, { x: m.x, y: m.y, z: m.z, node: m, role: "roof", phase: "rest", T: 0.5 + j * 0.45, yaw: g.yaw, scale: FIG * 1.06, goalOf: g }); }
    for (let i = 0; i < n(54); i++) { const m = pick(roofs), st = i % 3; clan(i % 5, { x: m.x, y: m.y - (st === 0 ? 4.3 : 0), z: m.z, role: "still", yaw: R() * TAU, clip: st === 0 ? C.sit : st === 1 ? C.perch : C.watch, scale: FIG * 1.05 }); }
    if (FT.length) for (let i = 0; i < n(34); i++) { const m = pick(FT); clan(i % 5, { x: m.x, y: m.y, z: m.z, node: m, role: "wood", yaw: R() * TAU, scale: FIG * 1.12 }); }
    // the school yard drills in rows, the elders sit by the shrines
    { const p = spot("yard"); if (p) { const cols = 6, rows = Math.max(3, n(5)); for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const [x, z] = W2(p.u + (i - (cols - 1) / 2) * 27, p.v - 20 + j * 24); person({ x, z, y: GY, yaw: G.yaw(0, -1), kind: j % 2 ? 2 : 0, clan: (i + j) % 5, scale: FIG * 0.84, role: "drill", lag: rnd(0, 0.16), clip: C.form }); } const [x, z] = W2(p.u, p.v - 75); clan(4, { x, z, y: GY, yaw: G.yaw(0, 1), role: "still", clip: C.watch, scale: FIG * 1.1 }); } }
    for (const p of G.places) if (p.wood || p.id === "park") { for (let i = 0; i < 2; i++) { const a = R() * TAU, [x, z] = W2(p.u + Math.sin(a) * p.r * 0.45, p.v + Math.cos(a) * p.r * 0.45); if (p.id === "park" && i === 0 && G.UL) { person({ x, z, y: G.landH(x, z), yaw: R() * TAU, kind: 7, scale: FIG * 0.66, role: "play", home: null, cx: x, cz: z }); } else clan(4, { x, z, y: G.landH(x, z), yaw: a + Math.PI, role: "still", clip: C.kneel }); } }
    // sparring pairs: in the squares, on side streets and along the ridges
    const spar = (x, y, z, o) => { const c = Math.floor(R() * 5), a = clan(c, { x: x - 9, y, z, scale: FIG * 1.06, role: "spar" }), b = clan((c + 1 + Math.floor(R() * 4)) % 5, { x: x + 9, y, z, scale: FIG * 1.06, role: "spar" }); L.fight(Object.assign({ a, b, x, y, z, r: 34, blade: R() < 0.55, even: true }, o)); };
    { const l = [[spot("ring"), 6], [spot("arena"), 0], [spot("yard"), 1], [spot("gatefield"), 3]]; for (const [p, k] of l) if (p) for (let i = 0; i < n(k); i++) { const a = (i / Math.max(1, n(k))) * TAU, [x, z] = W2(p.u + Math.sin(a) * p.r * 0.66, p.v + Math.cos(a) * p.r * 0.66); spar(x, G.landH(x, z), z, {}); } }
    for (let i = 0; i < n(8); i++) { const m = pick(core); spar(m.x, GY, m.z, { r: 26 }); }
    const long = roofs.filter((m) => m.adj.length && Math.hypot(m.adj[0].x - m.x, m.adj[0].z - m.z) > 54); for (let i = 0; i < n(12) && long.length; i++) { const m = pick(long), e = m.adj[0], l = Math.hypot(e.x - m.x, e.z - m.z), y = Math.min(m.y, e.y); if (Math.abs(m.y - e.y) > 3) continue; const cx = (m.x + e.x) / 2, cz = (m.z + e.z) / 2, w = Math.atan2(e.x - m.x, e.z - m.z); spar(cx, y, cz, { line: w, r: l / 2 - 4, blade: R() < 0.7 }); }
    for (const a of all) { const r = a.ninja ? "ninja" : "folk"; L.counts[r] = (L.counts[r] || 0) + 1; }
  }

  function decide(a) { // a leg has ended
    const r = a.role; if (a.landing) { a.landing = false; L.hold(a, 0.16 + R() * 0.1, C.land); if (a.tier < 1) X.dust(a.x, a.y, a.z, 0.8, 3); return; } if (a.busy) { if (a.after) { const c = a.after; a.after = null; L.hold(a, 1, c); } return; }
    if (r === "stroll") wander(a); else if (r === "roof") { if (a.goalOf) { a.face += (a.goalOf.face - a.face) * 0.5; if (Math.hypot(a.goalOf.x - a.x, a.goalOf.z - a.z) > 420) a.goal = a.goalOf; else a.goal = null; } roofStep(a); } else if (r === "street") streetStep(a); else if (r === "wood") forestStep(a);
    else if (r === "follow") { const l = a.lead, s = Math.sin(l.face), c = Math.cos(l.face), x = l.x + a.off[0] * c + a.off[1] * s, z = l.z - a.off[0] * s + a.off[1] * c, d = Math.hypot(x - a.x, z - a.z); if (d < 9) { a.face = l.face; L.hold(a, 0.5, l.sv > 1 ? C.walk : l.clip === C.talk ? C.talk : C.idle); } else { const e = Math.min(d, 30); L.walk(a, a.x + ((x - a.x) / d) * e, a.z + ((z - a.z) / d) * e, C.walk, Math.min(30, 12 + d * 0.35), l.y); a.hill = l.hill; } }
    else if (r === "play") { const t = R() * TAU, d = rnd(14, 46); L.run(a, a.cx + Math.sin(t) * d, a.y, a.cz + Math.cos(t) * d, rnd(24, 34)); a.hill = true; if (R() < 0.25) L.hold(a, rnd(1, 3), C.cheer); }
    else if (r === "still") { L.hold(a, rnd(6, 20), a.clip); a.home0 = a.home0 == null ? a.face : a.home0; if (a.clip === C.talk || a.clip === C.idle || a.clip === C.watch) a.face = a.home0 + rnd(-0.35, 0.35); } else L.hold(a, 5, a.clip);
  }

  /* ---- each frame ---- */
  const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(); let D0 = 330, D1 = 950, D2 = 5000, tick = 0;
  /** How far people keep their full body, their simple body, and are drawn at all. */
  L.setStep = (s) => { [D0, D1, D2] = { low: [230, 700, 2800], smooth: [260, 760, 3600], medium: [330, 950, 5000] }[s] || [650, 2300, 8000]; };
  function show(a, cam, dt) {
    const p = cam.position, dx = a.x - p.x, dy = a.y + 9 - p.y, dz = a.z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz) * L.zoom; if (a.hide || d > D2) { a.tier = 3; return; } sph.center.set(a.x, a.y + 9, a.z); sph.radius = 26; if (!fr.intersectsSphere(sph)) { a.tier = 3; return; } const tier = d < D0 ? 0 : d < D1 ? 1 : 2, was = a.tier; a.tier = tier; if (a.hill && a.leg <= RUN) a.y = G.landH(a.x, a.z);
    // stride phase follows the ground covered, so feet do not slide
    const sv = a.leg === LEAP || a.leg === HOLD ? 0 : a.leg === CLIMB ? 40 : a.sv; a.fz += dt * (sv > 30 ? 4.5 + sv * 0.115 : (sv / a.scale) * 2.35); let dy_ = a.face - a.yaw; dy_ -= Math.round(dy_ / TAU) * TAU; a.yaw += dy_ * (1 - Math.exp(-dt * 11)); a.spd += ((a.leg === LEAP ? 0.75 : sv > 30 ? Math.min(1, sv / 85) : sv > 1 ? 0.12 : 0) - a.spd) * (1 - Math.exp(-dt * 6));
    const t = now - a.ct, Q = a.Q, P = a.P; let c = a.clip, kk = a.k; if (a.leg === LEAP) { const u = (now - a.t0) / a.T; if (c === C.rise || c === C.glide || c === C.tuck || c === C.fall) { if (a.flip && u > 0.2 && u < 0.76) c = C.tuck; else if (u > 0.74) c = C.fall; else if (u > 0.24) c = C.glide; if (c !== a.clip) { a.clip = c; a.ct = now; } } } else if (a.fell && now > a.fell) { const w = now - a.fell; if (w < 0.7) c = C.down; else if (w < 1.45) { c = C.getUp; a.ct = a.fell + 0.7; } else a.fell = 0; }
    c(Q, a.role === "drill" ? now - a.lag + 60 : c === a.clip ? t : c === C.getUp ? now - a.fell - 0.7 : now - (a.fell || now), a.fz, a.seed);
    if (c === C.walk || c === C.run || c === C.sprint || c === C.climb) kk = 20; const e = was === 3 ? 1 : 1 - Math.exp(-dt * kk); for (let i = 0; i < 16; i++) if (i !== 3) P[i] += (Q[i] - P[i]) * e;
    if (a.leg === LEAP && a.flip && !a.fell) { const u = K.sstep(0.16, 0.8, (now - a.t0) / a.T); P[3] = u >= 1 ? 0 : a.flip === 2 ? TAU * (1 - u) * (u > 0 ? 1 : 0) : TAU * u; } else if (Q[3] < 0 || P[3] < 0) { if (P[3] > 0) P[3] = 0; P[3] += (Q[3] - P[3]) * (1 - Math.exp(-dt * 9)); if (P[3] > -0.01 && Q[3] === 0) P[3] = 0; } else P[3] = 0;
    if (a.k !== 9) a.k += (9 - a.k) * Math.min(1, dt * 2.5);
    B.put(a.kind, tier, a.x, a.y, a.z, a.yaw, P, a.col, a.scale, a.spd, a.weapon, a.seed);
  }
  L.zoom = 1;
  L.update = function (cam, dt, D) {
    if (!L.ready) return; now = K.U.vTime.value; if (now < L.last) { const w = L.last - now; for (const l of [L.all, L.cast]) for (const a of l) { a.t0 -= w; a.ct -= w; if (a.fell) a.fell -= w; } for (const o of fights) { o.t -= w; if (o.end) o.end -= w; } X.wrap(); } L.last = now; L.now = now; X.begin(); X.k = K.clamp(1.25 - D / 14000, 0.4, 1);
    const lazy = D > 13000; tick++; L.zoom = cam.fov / 60; pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(pm); B.begin();
    if (!lazy || tick % 8 === 0) { let j = 0; for (const o of fights) { const d = Math.hypot(o.x - cam.position.x, o.y - cam.position.y, o.z - cam.position.z); o.near = d < 1100; if (o.on && (d < 4500 || tick % 8 === 0)) beat(o); if (o.on) fights[j++] = o; } fights.length = j; }
    for (const l of [L.all, L.cast]) for (let i = 0; i < l.length; i++) { const a = l[i]; if (lazy && (i + tick) % 16) continue; const u = move(a); if (u >= 1 && !(a.leg === HOLD && now < a.t0 + a.T)) decide(a); if (!lazy) show(a, cam, dt); }
    B.flush();
  };
  L.build = async function (group) {
    N = G.nodes;
    const q = RJ.settings.quality; L.setStep(K.step()); await X.build(group); B.build(group, q === "low" ? [14, 50, 220] : q === "medium" ? [34, 130, 330] : [80, 260, 620]); await K.breathe(); now = K.U.vTime.value; await roofGraph(); forestGraph(); await K.breathe(); populate(); L.last = now; L.ready = true; return L;
  };
  L.report = () => { const r = {}; for (const a of L.all) r[a.role] = (r[a.role] || 0) + 1; return { people: L.all.length, cast: L.cast.length, ninja: L.counts.ninja, folk: L.counts.folk, roles: r, roofNodes: L.roofNodes, leaps: L.roofLeaps, woods: FT.length, fights: fights.length, drawn: B.drawn }; };
  L.roofs = roofs; L.C = C; L.clan = clan;
})(window.RJ);

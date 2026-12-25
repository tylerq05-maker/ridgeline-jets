/* Jet City — life on the real streets of the eight cities.
 * One bubble of vehicles and people (js/lifekit*.js) travels with the camera over the street graph of js/streets.js.
 * Cars keep to their lanes, stop at the signals the lamps really show, give way to people and turn at junctions;
 * people walk the pavements, wait at the kerb, cross on their phase, sit at the café tables, benches and roof pools.
 * Beyond the bubble the street shader paints the traffic, so no street ever carries two layers of cars. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, S = RJ.streets; if (!LK || !S || !RJ.osm) return;
  const L = (RJ.cityLife = { sites: {}, stats: {} }), R = RJ.vkit.rng(60613), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), pick = (a) => a[Math.floor(R() * a.length)];
  const NEAR = 215, REAL = [205, 285]; // the shader fades its painted cars in between these distances
  /* what drives where, and who walks there */
  const MIX = {
    nyc: { cars: "taxi taxi taxi taxi sedan sedan suv suv van van truck bus hatch police ambulance minibus", c: { taxi: 0xf2b90c, bus: 0x2f6fae }, kit: ["city", "city", "city", "tourist", "formal"] },
    sf: { cars: "sedan sedan hatch hatch suv suv van taxi bus truck pickup scooter police camper", c: { taxi: 0xe8e4da, bus: 0xb4472e }, kit: ["city", "city", "tourist", "hiker"] },
    tokyo: { cars: "hatch hatch hatch sedan sedan taxi taxi van van minibus truck bus scooter scooter police", c: { taxi: 0x1f2f4a, bus: 0x3a8a5a }, kit: ["city", "formal", "formal", "city", "tourist"] },
    dubai: { cars: "suv suv suv sedan sedan sport sport taxi taxi van bus truck police", c: { taxi: 0xd8c8a0, bus: 0xa83a34 }, kit: ["city", "tourist", "formal", "tourist"] },
    rio: { cars: "hatch hatch hatch sedan taxi taxi bus bus van scooter scooter truck suv police", c: { taxi: 0xf0c020, bus: 0x2a7ab0 }, kit: ["city", "tourist", "tourist", "city"] },
    hk: { cars: "taxi taxi taxi doubledecker doubledecker sedan sedan minibus minibus van truck suv police", c: { taxi: 0xb8262a }, kit: ["city", "city", "formal", "tourist"] },
    chicago: { cars: "sedan sedan suv suv taxi van truck bus bus pickup hatch police ambulance", c: { taxi: 0x2f7a4a, bus: 0xe0e4e6 }, kit: ["city", "city", "formal", "tourist"] },
    tampa: { cars: "sedan suv suv pickup pickup sport hatch van bus truck taxi police camper", c: { taxi: 0x2aa0a8, bus: 0x2a7a8a }, kit: ["city", "tourist", "tourist"] }
  };
  L.MIX = MIX;
  const Q = [0, 0, 0, 0], q2 = [0, 0, 0, 0];

  /* ======================= streets, as a driver and a walker need them ======================= */
  function hgt(C, g, s) { // road surface along a segment (cached every 12 m or so)
    let H = g.H; if (!H) { const n = C.opts.flat ? 1 : Math.max(1, Math.ceil(g.L / 12)); H = g.H = new Float32Array(n + 1); for (let i = 0; i <= n; i++) { S.at(g, g.L * i / n, 0, q2); H[i] = C.opts.ground(q2[0], q2[1]) + S.UP; } }
    const n = H.length - 1, t = clamp(s / g.L, 0, 1) * n, i = Math.min(n - 1, Math.floor(t)); return H[i] + (H[i + 1] - H[i]) * (t - i);
  }
  /** All arms that meet at a junction, also those of the neighbouring map tile. */
  const armsOf = (nd) => { if (nd.twin && nd.twin.arms) { if (!nd.all || nd.all.length !== nd.arms.length + nd.twin.arms.length) nd.all = nd.arms.concat(nd.twin.arms); return nd.all; } return nd.arms; };
  const lanesFor = (C, g, dir) => { const Y = S.CITY[C.id] || S.CITY.nyc, l = S.lanes(g, Y), k = dir > 0 ? "lf" : "lb"; return g[k] || (g[k] = l.filter((a) => a.dir === dir)); };
  const hub = (nd) => { const h = nd.hub || (nd.twin && nd.twin.hub) || { busy: [0, 0] }; nd.hub = h; return h; };

  function site(C) {
    const id = C.id, M = MIX[id] || MIX.nyc, cp0 = [C.opts.centre ? C.opts.centre[0] : 0, C.opts.centre ? C.opts.centre[1] : 0];
    let bx0 = 1e9, bx1 = -1e9, bz0 = 1e9, bz1 = -1e9; for (const B of C.blocks.values()) { bx0 = Math.min(bx0, B.x); bx1 = Math.max(bx1, B.x); bz0 = Math.min(bz0, B.z); bz1 = Math.max(bz1, B.z); }
    if (!(bx0 < bx1)) return; cp0[0] = Math.round((bx0 + bx1) / 2); cp0[1] = Math.round((bz0 + bz1) / 2);
    const y0 = Math.round(C.opts.ground(cp0[0], cp0[1])) || 0, X = cp0[0], Z = cp0[1];
    const V = { C, cars: [], peds: [], sit: [], segs: [], on: false };
    const T = LK.site({ id: "city-" + id, name: L.NAMES[id] || id.toUpperCase(), x: X, y: y0, z: Z, rot: 0, r: Math.hypot(bx1 - bx0, bz1 - bz0) / 2 + 700, load: 5000, city: V, keep: true /* the street life is tied to the city itself */,
      async build(s) { const types = [...new Set(M.cars.split(" "))]; await LK.moves.ready(types); await fill(s, V, M); V.snd = voices(s); for (const f of L.extra[id] || []) { try { await f(s, V, C); } catch (e) { console.warn("City life " + id, e && e.stack || e); } } },
      update(s, dt, cam) { step(s, V, dt, cam); listen(s, V, dt, cam.position); for (const f of V.upd || []) f(dt, cam); } });
    T.quiet = true; T.crowdLod = 2.1; V.S = T; L.sites[id] = T; for (const f of L.places[id] || []) { try { f(C, V); } catch (e) { console.warn("City place " + id, e && e.stack || e); } } return T;
  }
  L.NAMES = { nyc: "NEW YORK", sf: "SAN FRANCISCO", tokyo: "TOKYO", dubai: "DUBAI", rio: "RIO DE JANEIRO", hk: "HONG KONG", chicago: "CHICAGO", tampa: "TAMPA" };
  /** More things for a city's location: L.add("nyc", async (S, V, C) => …). S is the kit's location, the city centre at 0, 0. */
  L.places = {}; L.place = (id, f) => { (L.places[id] = L.places[id] || []).push(f); };
  L.extra = {}; L.add = (id, f) => { (L.extra[id] = L.extra[id] || []).push(f); };

  async function fill(s, V, M) {
    const k = [0.5, 1, 1.35, 1.7][LK.q()], n = Math.round(84 * k), np = Math.round(180 * k), ns = Math.round(64 * k), names = M.cars.split(" ");
    for (let i = 0; i < n; i++) { const t = names[i % names.length], m = LK.moves.add(s, t, M.c[t] != null ? { color: M.c[t] } : {}); m.hide = true; m.still = false; m.tick = still; m.car = { g: null, loud: /bus|truck|decker/.test(t) ? 1.8 : 1, cop: t === "police" || t === "ambulance" }; if (t === "scooter") LK.moves.board(m, 0, { kit: pick(M.kit), react: null }); V.cars.push(m); }
    for (let i = 0; i < np; i++) { const p = LK.people.add(s, { kit: pick(M.kit), x: 0, z: 0, y: -900, kids: 0.08 }); p.hide = true; p.next = 1e9; p.brain = walk; p.w = { V, g: null }; V.peds.push(p); if ((i & 31) === 31) await LK.breathe(); }
    for (let i = 0; i < ns; i++) { const p = LK.people.add(s, { kit: pick(M.kit), x: 0, z: 0, y: -900 }); p.hide = true; p.next = 1e9; V.sit.push(p); }
    for (let i = 0; i < ns / 3; i++) { const p = LK.people.add(s, { kit: "swimmer", x: 0, z: 0, y: -900 }); p.hide = true; p.next = 1e9; p.swimmer = true; V.sit.push(p); }
  }
  const still = () => {};

  /* ======================= the bubble ======================= */
  let tick = 0;
  function step(s, V, dt, cam) {
    const C = V.C, cp = cam.position, low = cp.y - hereY(C, cp) < 330 && !(C.still && C.still(cp.x, cp.z)); tick++; // (nobody walks through ruins: js/meteor.js)
    if (!low) { if (V.on) { V.on = false; s.quiet = true; for (const m of V.cars) drop(m); for (const p of V.peds) { p.hide = true; p.w.g = null; p.next = 1e9; } for (const p of V.sit) { p.hide = true; p.spot = null; } LK.people.changed = true; } return; }
    if (!V.on) { V.on = true; V.fresh = 2; s.quiet = false; V.cx = 1e9; }
    dt = Math.min(dt, 0.1); const mv = Math.hypot(cp.x - V.cx, cp.z - V.cz);
    if (mv > 150) V.fresh = 2; if (mv > 45 || V.fresh && !V.segs.length || (tick & 31) === 0 && (V.walkLen < V.walkMax * 0.98 || C.segCells && C.segCells.size !== V.cells)) { V.cells = C.segCells ? C.segCells.size : 0; V.cx = cp.x; V.cz = cp.z; gather(C, V, cp); }
    if (V.segs.length) { cars(s, V, dt, cp); people(s, V, cp); if (V.fresh && V.walkLen > 0) V.fresh--; }
  }
  const hereY = (C, cp) => C.opts.ground(cp.x, cp.z) || 0;
  /** The streets within reach, weighted by length and class. */
  function gather(C, V, cp) {
    const CS = C.CELL, n = Math.ceil(NEAR / CS), i0 = Math.floor(cp.x / CS), j0 = Math.floor(cp.z / CS), out = V.segs, seen = V.mark = (V.mark || 0) + 1; out.length = 0; let sum = 0, ws = 0, wm = 0;
    if (!C.segCells) return;
    for (let i = i0 - n; i <= i0 + n; i++) for (let j = j0 - n; j <= j0 + n; j++) { const l = C.segCells.get(i + "," + j); if (l) for (const g of l) if (g.cls <= 5 && g.mk !== seen && g.L > 6) { g.mk = seen; g.w0 = sum; sum += g.L * [0, 3, 2.6, 2.1, 1.5, 0.8][g.cls]; g.w1 = sum; out.push(g); if (g.ww > 1) { wm += g.L; if (g.wk) ws += g.L; } } }
    V.sum = sum; V.walkLen = ws; V.walkMax = wm; V.density = sum;
  }
  const segAt = (V) => { const x = R() * V.sum, a = V.segs; let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m].w1 < x) lo = m + 1; else hi = m; } return a[lo]; };

  /* ======================= vehicles ======================= */
  function drop(m) { const c = m.car; if (c.g) { const o = c.g.occ, i = o ? o.indexOf(m) : -1; if (i >= 0) o.splice(i, 1); } if (c.hub) { c.hub.busy[c.hax]--; c.hub = null; } c.g = null; m.hide = true; m.sig = 0; }
  function spawn(C, V, m, cp, far) {
    for (let k = 0; k < 5; k++) {
      const g = segAt(V), dir = g.one ? 1 : R() < 0.5 ? 1 : -1, ln = lanesFor(C, g, dir); if (!ln.length || g.hw < 2.6 || C.shut && C.shut(g)) continue; if (m.t.len > 8 && (g.hw < 4.5 || g.cls > 4)) continue; const a0 = g.arm[dir > 0 ? 0 : 1], a1 = g.arm[dir > 0 ? 1 : 0], u0 = a0.c + 2, u1 = g.L - a1.c - 7; if (u1 - u0 < 4) continue;
      const u = u0 + R() * (u1 - u0), l = ln[Math.floor(R() * ln.length)]; S.at(g, dir > 0 ? u : g.L - u, l.x, Q); const d = Math.hypot(Q[0] - cp.x, Q[1] - cp.z); if (d > NEAR || far && d < NEAR * 0.62) continue;
      const occ = g.occ || (g.occ = []); let ok = true; for (const o of occ) if (o.car.l === l && Math.abs(o.car.u - u) < (o.t.len + m.t.len) / 2 + 4) { ok = false; break; } if (!ok) continue;
      const c = m.car; c.g = g; c.dir = dir; c.l = l; c.u = u; c.next = null; c.wait = 0; c.hub = null; c.x = l.x; c.top = [0, 27, 17, 14, 12, 9][g.cls] * (0.85 + R() * 0.3); m.v = c.top * 0.7; occ.push(m); m.hide = false; m.sig = m.t.id === "police" && R() < 0.12 || m.t.id === "ambulance" && R() < 0.6 ? 2 : 0; c.turn = 0; pose(C, V, m); return true;
    } return false;
  }
  /** Where next? Mostly straight on; never against a one-way street. */
  function route(C, m) {
    const c = m.car, g = c.g, a = g.arm[c.dir > 0 ? 1 : 0], A = armsOf(a.nd); let best = null, bw = 0; for (const b of A) { if (b === a || b.g.cls > 5) continue; const dir = b.e === 0 ? 1 : -1, ln = lanesFor(C, b.g, dir); if (!ln.length || b.g.hw < 2.6 || b.g.L < 3 || C.shut && C.shut(b.g)) continue; const cs = -(a.dx * b.dx + a.dz * b.dz); if (cs < -0.75) continue; let w = (cs > 0.8 ? 5 : cs > 0.3 ? 1.6 : 1) * (b.g.cls <= g.cls + 1 ? 1 : 0.35); if (g.cls === 1 && b.g.cls > 1) w *= 0.2; if (m.t.len > 8 && b.g.hw < 4.2) w *= 0.02; bw += w; if (R() * bw < w) best = b; }
    if (!best) { if (!g.one && A.length < 2 && a.nd.deg < 2) return (c.next = null); return (c.next = null); }
    const dir = best.e === 0 ? 1 : -1, ln = lanesFor(C, best.g, dir), cr = -(a.dx * best.dz - a.dz * best.dx), cs = -(a.dx * best.dx + a.dz * best.dz); // cr > 0: a turn to the right
    let l = ln[0]; const val = (q) => q.x * dir; if (cs > 0.8) { let bd = 1e9; const x = c.l.x * c.dir; for (const q of ln) { const d = Math.abs(val(q) - x); if (d < bd) { bd = d; l = q; } } } else for (const q of ln) if (cr > 0 ? val(q) > val(l) : val(q) < val(l)) l = q;
    return (c.next = { b: best, dir, l, cs, cr });
  }
  const bez = { p: [0, 0, 0, 0, 0, 0], };
  function pose(C, V, m) {
    const c = m.car, g = c.g, T = V.S; let x, z, dx, dz, y, y2;
    if (c.u >= c.u0 || !c.b) { const s = c.dir > 0 ? c.u : g.L - c.u; S.at(g, s, c.x, Q); x = Q[0]; z = Q[1]; dx = Q[2] * c.dir; dz = Q[3] * c.dir; y = hgt(C, g, s); y2 = C.opts.flat ? y : hgt(C, g, s + 4 * c.dir); if (c.b && c.u > c.u0 + 14) c.b = null; }
    else { const t = clamp((c.u - c.b[8]) / (c.u0 - c.b[8]), 0, 1), b = c.b, k = 1 - t; x = k * k * b[0] + 2 * k * t * b[2] + t * t * b[4]; z = k * k * b[1] + 2 * k * t * b[3] + t * t * b[5]; dx = 2 * k * (b[2] - b[0]) + 2 * t * (b[4] - b[2]); dz = 2 * k * (b[3] - b[1]) + 2 * t * (b[5] - b[3]); y = b[6] + (b[7] - b[6]) * t; y2 = y + (b[7] - b[6]) / Math.max(4, c.u0 - b[8]) * 4; }
    m.x = x - T.x; m.z = z - T.z; m.y = y - T.y; const l = Math.hypot(dx, dz); if (l > 1e-4) m.yaw = Math.atan2(dx, dz); m.pitch = -Math.atan2(y2 - y, 4); return x;
  }
  function cars(s, V, dt, cp) {
    const C = V.C, fill = V.fresh, want = Math.min(V.cars.length, Math.round(V.sum / 105 * LK.amount())); let live = 0, tries = fill ? 400 : 14;
    for (const m of V.cars) if (m.car.g) { live++; const x = m.x + s.x - cp.x, z = m.z + s.z - cp.z; if (x * x + z * z > (NEAR + 60) * (NEAR + 60) || m.car.dead || C.shut && C.shut(m.car.g)) { m.car.dead = 0; drop(m); live--; } }
    if (live < want) for (let i = 0, n = V.cars.length, o = tick % n; i < n && live < want && tries > 0; i++) { const m = V.cars[(i * 7 + o) % n]; if (m.car.g) continue; tries--; if (spawn(C, V, m, cp, !fill)) live++; }
    L.stats.cars = live;
    for (const m of V.cars) {
      const c = m.car; if (!c.g) continue; const g = c.g, len = m.t.len, a = g.arm[c.dir > 0 ? 1 : 0], end = g.L - a.c, siren = m.sig & 2; let to = siren ? c.top * 1.35 : c.top;
      // the car in front, here and round the corner
      let gap = 1e9; for (const o of g.occ) if (o !== m && o.car.l === c.l) { const e = o.car.u - c.u; if (e > 0 || e === 0 && o.id > m.id) gap = Math.min(gap, e - (o.t.len + len) / 2); }
      const left = end - c.u - len / 2; if (left < 45 && !c.next && !c.tried) { c.tried = 1; route(C, m); }
      if (c.next) { const nx = c.next; if (left < 40 && nx.b.g.occ) for (const o of nx.b.g.occ) if (o.car.l === nx.l) gap = Math.min(gap, left + Math.max(0, a.c + nx.b.c) * 0.8 + (o.car.u - nx.b.c) - (o.t.len + len) / 2 + len / 2); if (nx.cs < 0.8 && left < 35) to = Math.min(to, 5 + Math.max(0, left) * 0.35); }
      gap -= 2.2; if (gap < 50) to = Math.min(to, Math.max(0, gap * 0.75));
      if (left > -1 && left < 60) { // may it go in?
        const nd = a.nd, deg = armsOf(nd).length; let stop = false; if (!c.next) stop = false; else if (deg > 2) {
          const h = hub(nd), other = h.busy[a.axis ? 0 : 1] || 0; if (nd.ctrl && !siren) { const li = S.light(nd, a.axis); stop = li === 0 || li === 1 && left - 5.5 > m.v * m.v / 7; } if (!stop && left < 16 && other > 0 && c.wait < 9) stop = true;
          const px = c.next.b.g.px; if (!stop && px && px[c.next.b.e] > LK.now && left < 14 && c.wait < 12) stop = true; const mine = g.px; if (!stop && mine && mine[a.e] > LK.now && left < 22) stop = true;
        }
        if (stop && left > 1.2) { const e = left - (deg > 2 ? 5.6 : 0); to = Math.min(to, e < 0.3 ? 0 : Math.sqrt(2 * 2.6 * e)); if (m.v < 0.5) c.wait += dt; } else if (!stop && deg > 2 && !nd.ctrl) to = Math.min(to, 6 + Math.max(0, left) * 0.4);
        if (!c.next) to = Math.min(to, 3 + Math.max(0, left) * 0.4);
      }
      m.v += clamp(to - m.v, -7 * dt, 2.8 * dt); if (m.v < 0) m.v = 0; m.sig = (m.sig & ~1) | (to < m.v - 0.4 || m.v < 0.2 ? 1 : 0); c.u += m.v * dt;
      if (c.x !== c.l.x) c.x += clamp(c.l.x - c.x, -1.2 * dt, 1.2 * dt);
      if (c.hub && c.u > c.u0 + len / 2) { c.hub.busy[c.hax]--; c.hub = null; }
      if (c.u + len / 2 > end) { // into the junction: from here on it belongs to the next street, with the way across still to go
        if (!c.next) { if (c.u > end) { c.dead = 1; m.hide = true; } } else {
          const nx = c.next, b = nx.b, ng = b.g, x0 = m.x + s.x, z0 = m.z + s.z, sn = Math.sin(m.yaw), cn = Math.cos(m.yaw), u0 = Math.min(ng.L * 0.6, b.c + len * 0.3), sE = nx.dir > 0 ? u0 : ng.L - u0; S.at(ng, sE, nx.l.x, Q); const ex = Q[2] * nx.dir, ez = Q[3] * nx.dir, dx = Q[0] - x0, dz = Q[1] - z0, d = Math.hypot(dx, dz) || 0.1; let mx = x0 + dx / 2, mz = z0 + dz / 2; const det = sn * ez - cn * ex; if (Math.abs(det) > 0.25) { const t = clamp((dx * ez - dz * ex) / det, 0.1 * d, d * 1.2); mx = x0 + sn * t; mz = z0 + cn * t; }
          const o = g.occ, i = o.indexOf(m); if (i >= 0) o.splice(i, 1); if (c.hub) { c.hub.busy[c.hax]--; c.hub = null; } const nd = a.nd; if (armsOf(nd).length > 2) { const h = hub(nd); c.hub = h; c.hax = a.axis ? 1 : 0; h.busy[c.hax]++; }
          const way = (d + Math.hypot(mx - x0, mz - z0) + Math.hypot(Q[0] - mx, Q[1] - mz)) / 2; c.b = c.b && c.b.length === 9 ? c.b : new Array(9); const B = c.b; B[0] = x0; B[1] = z0; B[2] = mx; B[3] = mz; B[4] = Q[0]; B[5] = Q[1]; B[6] = m.y + s.y; B[7] = hgt(C, ng, sE); B[8] = u0 - way; c.u0 = u0; c.u = B[8] + 0.01; c.g = ng; c.dir = nx.dir; c.l = nx.l; c.x = nx.l.x; c.next = null; c.tried = 0; c.wait = 0; c.top = [0, 27, 17, 14, 12, 9][ng.cls] * (0.85 + m.seed * 0.3); (ng.occ || (ng.occ = [])).push(m);
        }
      }
      if (!m.hide) pose(C, V, m);
    }
  }

  /* ======================= people ======================= */
  const wkOf = (g, sd) => g.wk && g.wk[sd > 0 ? 1 : 0];
  /** A walker's place on a pavement → world x, z in Q. Nobody walks through a wall: where one stands in the way they keep to the kerb. */
  function spot(C, w, s) { const g = w.g; S.at(g, clamp(s, 0, g.L), w.sd * (g.hw + w.off), Q); if (C.inside(Q[0], Q[1], 0.35)) { S.at(g, clamp(s, 0, g.L), w.sd * (g.hw + 0.5), Q); if (C.inside(Q[0], Q[1], 0.2)) return false; } return true; }
  const send = (p, C, x, z, y) => { const T = p.S; p.next = LK.now + p.go(x - T.x, y - T.y, z - T.z, p.speed); };
  function walk(p, now) {
    const w = p.w, V = w.V, C = V.C, g = w.g; if (!g) { p.next = 1e9; return; }
    if (w.st === 2) { // at the kerb: is it safe?
      const a = g.arm[w.e], nd = a.nd, secs = (g.hw * 2 + 1) / p.speed; let ok; if (nd.ctrl) { const t = (RJ.facade.U.uTime.value + nd.off + a.axis * 20) % S.CYCLE; ok = t > 18.5 && t < S.CYCLE - secs + 1.5; } else { ok = true; if (g.occ) for (const m of g.occ) { const c = m.car, q = c.dir > 0 ? c.u : g.L - c.u; if (m.v > 1 && Math.abs(q - w.s) < 9 + m.v * 1.6) ok = false; } }
      if (!ok) { if (p.act === p.gait) { p.do(pick(["stand", "shift", "phone", "stand"])); S.at(g, w.s, 0, Q); p.face(Q[0] - p.S.x, Q[1] - p.S.z); } p.next = now + 0.5 + R() * 0.8; return; }
      (g.px = g.px || [0, 0])[w.e] = Math.max(g.px[w.e], now + secs); w.sd = -w.sd; w.st = 3; S.at(g, w.s, w.sd * (g.hw + 0.5), Q); send(p, C, Q[0], Q[1], hgt(C, g, w.s) + 0.1); return;
    }
    if (w.st === 3) { w.st = 0; if (!wkOf(g, w.sd)) { gone(p); return; } w.dir = R() < 0.6 && w.crossed ? w.dir : -w.dir; if (w.e === 1 && w.dir > 0 || w.e === 0 && w.dir < 0) w.dir = w.e === 1 ? -1 : 1; w.crossed = 1; }
    if (R() < 0.035) { p.do(pick(["stand", "photo", "phone", "lookup", "point", "talk"])); p.next = now + 3 + R() * 9; return; }
    const K = wkOf(g, w.sd); if (!K) { gone(p); return; } const e = w.dir > 0 ? 1 : 0, end = clamp(e ? K[1] - 0.3 : K[0] + 0.3, 0, g.L);
    if ((end - w.s) * w.dir < 0.8) { corner(p, w, C, e); return; }
    let s = w.s + w.dir * 38; for (let i = 1; i < g.D.length - 1; i++) { const d = g.D[i]; if ((d - w.s) * w.dir > 0.6 && (s - d) * w.dir > 0) s = d; } if ((s - end) * w.dir > 0) s = end;
    w.s = s; if (!spot(C, w, s)) { w.dir = -w.dir; w.stuck = (w.stuck || 0) + 1; if (w.stuck > 2) { gone(p); return; } p.next = now + 0.2; return; } w.stuck = 0; send(p, C, Q[0], Q[1], hgt(C, g, s) + S.KERB);
  }
  function corner(p, w, C, e) {
    const g = w.g, a = g.arm[e], A = a.nd.arms, right = (e === 0) === (w.sd > 0); if (A.length < 2 && !(a.nd.twin && a.nd.twin.arms.length === 1)) { w.dir = -w.dir; p.next = LK.now + 0.05; return; }
    if (A.length > 2 && R() < 0.42 && g.L > 12) { w.st = 2; w.e = e; w.s = clamp(e ? g.L - a.c - 2.2 : a.c + 2.2, 0, g.L); S.at(g, w.s, w.sd * (g.hw + 0.5), Q); send(p, C, Q[0], Q[1], hgt(C, g, w.s) + 0.12); return; }
    let b; if (A.length < 2) b = a.nd.twin.arms[0]; else { const i = A.indexOf(a), n = A.length; b = right ? A[(i + 1) % n] : A[(i + n - 1) % n]; }
    const sd = right ? (b.e === 0 ? -1 : 1) : (b.e === 0 ? 1 : -1), K = wkOf(b.g, sd); if (!K) { w.dir = -w.dir; p.next = LK.now + 0.05; return; }
    const o = { g: w.g, sd: w.sd, s: w.s, dir: w.dir, off: w.off }; w.g = b.g; w.sd = sd; w.dir = b.e === 0 ? 1 : -1; w.off = Math.min(o.off, Math.max(0.7, b.g.ww - 0.5)); w.s = clamp(b.e === 0 ? K[0] + 0.4 : K[1] - 0.4, 0, b.g.L); const T = p.S;
    if (!spot(C, w, w.s) || Math.hypot(Q[0] - T.x - p.x, Q[1] - T.z - p.z) > 60) { Object.assign(w, o); w.dir = -w.dir; p.next = LK.now + 0.05; return; } send(p, C, Q[0], Q[1], hgt(C, b.g, w.s) + S.KERB);
  }
  const gone = (p) => { p.hide = true; p.w.g = null; p.next = 1e9; };
  const PR = 165; let ct = 0;
  function people(s, V, cp) {
    const C = V.C, now = LK.now, want = Math.min(V.peds.length, Math.round(V.walkLen / 16)); let live = 0, ch = false; const pr = [0, 0, 0];
    for (const p of V.peds) if (p.w.g) { p.pos(pr); const x = pr[0] + s.x - cp.x, z = pr[2] + s.z - cp.z; if (x * x + z * z > (PR + 25) ** 2) { gone(p); ch = true; } else live++; }
    let tries = V.fresh ? 1500 : 60, at = 0; const free = V.free || (V.free = []); free.length = 0; for (const p of V.peds) if (!p.w.g) free.push(p); while (live < want && tries-- > 0 && at < free.length) { const p = free[at]; const g = pick(V.segs), sd = R() < 0.5 ? 1 : -1, K = wkOf(g, sd); if (!K || g.ww < 1) continue; const lo = Math.max(0, K[0]), hi = Math.min(g.L, K[1]); if (hi - lo < 3 || R() * 120 > hi - lo) continue; const w = p.w; w.g = g; w.sd = sd; w.dir = R() < 0.5 ? 1 : -1; w.off = clamp(1.1 + R() * (g.ww - 1.5), 0.6, g.ww - 0.3); w.s = lo + R() * (hi - lo); w.st = 0; w.stuck = 0;
      if (!spot(C, w, w.s)) { w.g = null; continue; } const d = Math.hypot(Q[0] - cp.x, Q[1] - cp.z); if (d > PR || !V.fresh && d < 45 || d > 60 && R() * d > 60) { w.g = null; continue; } p.settle(now); p.x = Q[0] - s.x; p.z = Q[1] - s.z; p.y = hgt(C, g, w.s) + S.KERB - s.y; p.hide = false; p.t0 = now; p.next = now + R() * 0.2; p.do("stand"); live++; at++; ch = true; }
    L.stats.peds = live;
    // tables, benches, pools and pitches
    if (now > ct || V.fresh) { ct = now + 0.35; let n = 0; for (const p of V.sit) if (p.spot) { const q = p.spot; if (!q.on || Math.hypot(q.x - cp.x, q.z - cp.z) > 190) { q.p = null; p.spot = null; p.hide = true; ch = true; } else n++; }
      if (C.near) for (const c of C.near) { if (!c.spots || !c.mesh) continue; for (const q of c.spots) { if (q.p || Math.hypot(q.x - cp.x, q.z - cp.z) > 165) continue; let p = null; for (const o of V.sit) if (!o.spot && !!o.swimmer === !!q.swim) { p = o; break; } if (!p) continue; q.p = p; q.on = true; p.spot = q; p.x = q.x - s.x; p.y = q.y - s.y; p.z = q.z - s.z; p.vx = p.vy = p.vz = 0; p.t0 = now; p.yaw = p.py = q.yaw; p.do(pick(q.acts)); p.hide = false; ch = true; n++; } } L.stats.sit = n; }
    if (ch) LK.people.changed = true;
  }

  /* ======================= what the streets sound like ======================= */
  /** Traffic from the cars that really drive near the ear (one source to each side), voices where people walk, the roar of
   * the town from above, wind between towers, now and then a car horn or a passing siren. */
  function voices(s) {
    const Z = LK.sound; if (!Z) return null; const mk = (kind, r, vol, rate) => { const q = Z.add(s, { kind, x: 0, y: 0, z: 0, r, vol, rate: rate || 1, lv: 0, to: 0, level: (o) => o.lv }); return q; };
    return { side: [mk("traffic", 42, 0.62, 1.12), mk("traffic", 42, 0.62, 1), mk("traffic", 42, 0.62, 0.92), mk("traffic", 42, 0.62, 1.06)], talk: mk("murmur", 24, 0.55), town: mk("traffic", 300, 0.42, 0.8), wind: mk("wind", 60, 0.5), t: 0, toot: 6, siren: 40, sum: new Float32Array(16) };
  }
  function listen(s, V, dt, cp) {
    const N = V.snd; if (!N) return; for (const q of s.sounds) if (q.to != null) q.lv += (q.to - q.lv) * Math.min(1, dt * 1.6);
    if ((N.t -= dt) > 0) return; N.t = 0.3; const Z = LK.sound, C = V.C, gy = hereY(C, cp), up = cp.y - gy, A = N.sum.fill(0), ex = cp.x - s.x, ez = cp.z - s.z, low = up < 330 && V.on;
    let one = null, cop = null, n = 0; if (low) for (const m of V.cars) { if (!m.car.g || m.hide) continue; const x = m.x - ex, z = m.z - ez, d = Math.hypot(x, z), w = (0.25 + Math.min(1, m.v / 8)) * m.car.loud / (1 + d / 40), k = (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0), o = k * 4; A[o] += w; A[o + 1] += m.x * w; A[o + 2] += m.z * w; A[o + 3] += m.y * w; n++; if (d < 130 && m.v < 1 && R() * n < 1) one = m; if (d < 200 && m.v > 3 && m.car.cop) cop = m; }
    for (let k = 0; k < 4; k++) { const q = N.side[k], w = A[k * 4]; q.to = Math.min(1, w / 2.4); if (w > 0.01) { q.x = A[k * 4 + 1] / w; q.z = A[k * 4 + 2] / w; q.y = A[k * 4 + 3] / w + 1; } }
    let w = 0, px = 0, pz = 0; if (low && up < 160) for (const p of V.peds) if (p.w.g && !p.hide) { const x = p.x - ex, z = p.z - ez, d2 = x * x + z * z; if (d2 < 6400) { const v = 1 / (1 + d2 / 300); w += v; px += p.x * v; pz += p.z * v; } } N.talk.to = Math.min(1, w / 5); if (w > 0.01) { N.talk.x = px / w; N.talk.z = pz / w; N.talk.y = gy + 1.6 - s.y; }
    // the town from above: at the nearest quarter with houses
    let b = null, bd = 1e12; for (const B of C.blocks.values()) { const d = (B.x - cp.x) ** 2 + (B.z - cp.z) ** 2; if (d < bd) { bd = d; b = B; } } N.town.to = b ? clamp((up - 40) / 160, 0.12, 1) : 0; if (b) { const d = Math.sqrt(bd), f = d > 500 ? 500 / d : 1; N.town.x = cp.x + (b.x - cp.x) * (1 - f) - s.x; N.town.z = cp.z + (b.z - cp.z) * (1 - f) - s.z; N.town.y = gy - s.y; }
    // wind in the canyons: how many walls stand higher than the ear
    let hi = 0; if (up > 25 && up < 600 && C.heightAt) for (let i = 0; i < 4; i++) if (C.heightAt(cp.x + [55, -55, 0, 0][i], cp.z + [0, 0, 55, -55][i]) > cp.y - 10) hi++; N.wind.x = ex; N.wind.z = ez; N.wind.y = cp.y - s.y + 5; N.wind.to = hi * 0.25 * clamp((up - 25) / 60, 0, 1);
    if (low && (N.toot -= 0.3) < 0 && one) { N.toot = 5 + R() * 16; Z.play(s, "toot", one.x, one.y + 1, one.z, 0.5, { r: 26, rate: 0.85 + R() * 0.4 }); if (R() < 0.3) Z.play(s, "toot", one.x, one.y + 1, one.z, 0.45, { r: 26, delay: 0.55 }); }
    if (low && (N.siren -= 0.3) < 0 && cop) { N.siren = 90 + R() * 150; for (let i = 0; i < 3; i++) Z.play(s, "siren", cop.x + Math.sin(cop.yaw) * cop.v * 4 * i, cop.y + 2, cop.z + Math.cos(cop.yaw) * cop.v * 4 * i, 0.4, { r: 45, delay: i * 3.9, rate: 1 }); }
  }

  /* ======================= wiring ======================= */
  /** The street graph of a city is given back: nobody may hold on to it. */
  L.rest = function (C) { const s = L.sites[C.id], V = s && s.city; if (!V) return; for (const m of V.cars) { drop(m); m.car.next = null; m.car.l = null; } for (const p of V.peds) { p.hide = true; p.w.g = null; p.next = 1e9; } for (const p of V.sit) { p.hide = true; p.spot = null; } V.segs.length = 0; V.walkLen = 0; V.on = false; LK.people.changed = true; };
  let started = false; const wait = [];
  L.attach = function (C) { if (L.sites[C.id]) return; if (!started) { wait.push(C); return; } site(C); };
  LK.start(() => { started = true; RJ.facade.steadyEnv(); for (const C of wait) site(C); S.real.value.set(REAL[0], REAL[1]); });
})(window.RJ);

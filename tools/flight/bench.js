/* Flight-model measurements: steps the real Aircraft.update() at 120 Hz over flat ground in still air and prints
 * the numbers that describe how each jet flies. No rendering, so it takes seconds per aircraft.
 *   node tools/flight/bench.js http://localhost:9461/ out.json f22,f16,...   */
const { boot } = require("./lib.js"), fs = require("fs");
const DEF = "f22,f16,f15c,fa18e,f35a,f14,a10,su57,p51,b52,b738,sr71,xb70,m2000";
const inPage = function (id) {
  const DT = 1 / 120, D = RJ.DEG, F = RJ.AIRCRAFT[id].flight, G = RJ.G0, r1 = (x, n = 1) => x == null || !isFinite(x) ? null : +x.toFixed(n);
  const ac = window.__ac = new RJ.Aircraft(id, { player: true, team: "blue", assist: true }); ac.isPlayer = false;
  const out = { id };
  const Z = () => Object.assign(ac.input, { pitch: 0, roll: 0, yaw: 0, thr: 0, thrAbs: 1, ab: false, brake: false, guns: false });
  const set = (y, v, o = {}) => { ac.alive = true; ac.hp = ac.maxHp; ac.state = "flying"; ac.place(RJ.V3(0, y, 0), 0, v, {}); Z(); ac.spinning = 0; ac.stallT = 0; ac.time = 0; ac.aoa = 0; ac.gS = 1; ac.wR = 0;
    if (F.mFuel) ac.fuelKg = F.mFuel * 0.5; if (F.fuel) ac.fuel = F.fuel; ac.spool = o.idle ? 0 : 1; ac.throttle = o.idle ? 0 : 1; ac.input.thrAbs = ac.throttle; ac.abLevel = o.ab ? 1 : 0; ac.abT = o.ab ? 1 : 0; ac.input.ab = !!o.ab;
    if (o.bank) { ac.q.multiply(new THREE.Quaternion().setFromAxisAngle(RJ.V3(0, 0, 1), -o.bank)); } if (o.pitch) ac.q.multiply(new THREE.Quaternion().setFromAxisAngle(RJ.V3(1, 0, 0), o.pitch)); ac.updateBasis(); ac.vel.copy(ac.fwd).multiplyScalar(v); };
  const step = () => { if (F.mFuel) ac.fuelKg = F.mFuel * 0.5; if (F.fuel) ac.fuel = F.fuel; ac.update(DT); };
  const hold = () => { ac.input.pitch = RJ.clamp(-ac.fwd.y * 6, -0.5, 0.5); };
  const AB = F.ab > 0;
  // --- acceleration, level at 3,000 m
  const a3 = RJ.soundSpeed(3000), v0 = Math.max(F.vstall * 1.7, 0.4 * a3);
  set(3000, v0, { ab: AB }); let t = 0; const T = {};
  while (t < 240) { hold(); step(); t += DT; const M = ac.speed / a3; if (T.a == null && M >= 0.9) T.a = t; if (T.b == null && M >= 0.98) T.b = t; if (T.c == null && M >= 1.1) { T.c = t; break; } }
  out.m04_09 = r1(T.a); out.m098_11 = T.c ? r1(T.c - T.b) : null;
  // --- roll at 200 m/s (or a safe speed), 1,500 m: full key, release
  const vr = Math.min(200, F.vmax * 0.8); set(1500, vr, { ab: false });
  let pk = 0; const hist = []; let q0 = ac.q.clone(); const rate = () => { const dq = q0.clone().invert().multiply(ac.q); q0.copy(ac.q); return -2 * Math.atan2(dq.z, dq.w) / DT / D; };
  ac.input.roll = 1; for (let i = 0; i < 360; i++) { step(); const w = rate(); hist.push(w); pk = Math.max(pk, w); }
  out.rollRate = r1(pk, 0); out.rollT90 = r1((hist.findIndex((w) => w > pk * 0.9) + 1) * DT, 2); out.rollT10 = r1((hist.findIndex((w) => w > pk * 0.1) + 1) * DT, 3);
  ac.input.roll = 0; let ang = 0, tS = null; for (let i = 0; i < 480; i++) { step(); const w = rate(); ang += w * DT; if (tS == null && Math.abs(w) < pk * 0.05) { tS = (i + 1) * DT; break; } }
  out.rollStop = r1(tS, 2); out.rollCoast = r1(ang, 0);
  // --- G onset and instantaneous turn at corner speed, 1,500 m, 80 degrees of bank
  const n = (v, h) => (v / F.vstall) ** 2 * RJ.rho(h);
  const vc = Math.min(F.vstall * Math.sqrt(F.gmax / RJ.rho(1500)) * 1.08, F.vmax * 0.95);
  set(1500, vc, { bank: 80 * D, ab: AB }); let pg = 0; const gh = []; ac.input.pitch = 1; for (let i = 0; i < 480; i++) { step(); gh.push(ac.g); pg = Math.max(pg, ac.g); }
  out.vCorner = r1(vc, 0); out.gPeak = r1(pg); out.gT90 = r1((gh.findIndex((g) => g > pg * 0.9) + 1) * DT, 2); out.gRate = r1(Math.max(...gh.map((g, i) => i > 5 ? (g - gh[i - 6]) / (6 * DT) : 0)), 0);
  ac.input.pitch = 0; const g1 = ac.g, gs = []; for (let i = 0; i < 480; i++) { step(); gs.push(ac.g); } const g2 = Math.min(...gs); out.gOff = r1((gs.findIndex((g) => g < g2 + (g1 - g2) * 0.1) + 1) * DT, 2);
  // --- 180 degree max-G turn: time, energy height lost
  set(3000, Math.min(vc * 1.25, F.vmax * 0.97), { bank: 78 * D, ab: AB }); const E = () => ac.pos.y + ac.speed ** 2 / (2 * G), e0 = E(); let hd = ac.heading, acc = 0; t = 0; ac.input.pitch = 1; const vs = ac.speed; let maxW = 0; const win = [];
  while (acc < 180 && t < 90) { ac.input.roll = RJ.clamp((78 * D - ac.bank) * 1.5, -1, 1) ; step(); t += DT; const h = ac.heading; let d = h - hd; if (d > 180) d -= 360; if (d < -180) d += 360; hd = h; acc += Math.abs(d); win.push(Math.abs(d)); if (win.length > 60) win.shift(); if (win.length === 60) maxW = Math.max(maxW, win.reduce((a, b) => a + b, 0) / 0.5); }
  out.turn180 = r1(t); out.dE180 = r1(e0 - E(), 0); out.dV180 = r1(vs - ac.speed, 0); out.instTurn = r1(maxW);
  // --- specific excess power by single forced steps: level turn at load n
  const dv = (h, v, g, ab) => { set(h, v, { ab, bank: g > 1 ? Math.acos(1 / g) : 0 }); ac.gS = g; ac.mach = v / RJ.soundSpeed(h); let s = 0; for (let i = 0; i < 24; i++) { const gm = F.gmax; const nt = Math.min(1 / Math.max(ac.up.y, 0.35), gm * 0.6, 2.8); ac.input.pitch = ac.ctl.pitch = RJ.clamp((g - nt) / (gm - nt), -1, 1); ac.gS = g; ac.g = g; ac.speed = v; const y = ac.fwd.y; step(); s = (ac.speed - v) / DT + G * y; } return s; };
  let best = 0, bv = 0;
  for (let v = F.vstall * 1.3; v < Math.min(F.vmax, 420); v += 8) { const top = Math.min(F.gmax, n(v, 1500)); let lo = 1, hi = top; if (dv(1500, v, 1, AB) < 0) continue; if (dv(1500, v, hi, AB) < 0) for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (dv(1500, v, m, AB) > 0) lo = m; else hi = m; } else lo = hi; const w = G * Math.sqrt(lo * lo - 1) / v / D; if (w > best) { best = w; bv = v; out.sustG = r1(lo); } }
  out.sustTurn = r1(best); out.sustV = r1(bv, 0);
  let cl = 0; for (let v = F.vstall * 1.3; v < Math.min(F.vmax, 420); v += 12) cl = Math.max(cl, v * dv(500, v, 1, AB) / G); out.climb = r1(cl, 0);
  // --- top speeds: level flight at full power
  const vtop = (h) => { let lo = F.vstall * 1.4, hi = F.vmax * 1.6; for (let v = hi; v > lo; v -= F.vmax * 0.02) if (dv(h, v, 1, AB) > 0) { lo = v; hi = v + F.vmax * 0.02; break; } for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (dv(h, m, 1, AB) > 0) lo = m; else hi = m; } return lo; };
  out.Mref = r1(vtop(F.ref) / RJ.soundSpeed(F.ref), 2); out.M3k = r1(vtop(3048) / RJ.soundSpeed(3048), 2); out.Msl = r1(vtop(100) / RJ.soundSpeed(100), 2);
  if (id === "sr71") out.M80k = r1(vtop(24384) / RJ.soundSpeed(24384), 2);
  // --- deceleration, throttle chopped + speed brake from 0.8 Mach
  set(3000, Math.min(0.8 * a3, F.vmax * 0.9), {}); ac.input.thrAbs = 0; const vd = ac.speed; for (let i = 0; i < 1200; i++) { hold(); step(); } out.decel10 = r1(vd - ac.speed, 0);
  set(3000, vd, {}); ac.input.thrAbs = 0; ac.input.brake = true; for (let i = 0; i < 1200; i++) { hold(); step(); } out.brake10 = r1(vd - ac.speed, 0);
  // --- stall: idle, full back stick for 20 s from slow flight at 5,000 m
  set(5000, F.vstall * 1.8, { idle: true }); ac.input.pitch = 1; let vmin = 1e9, aM = 0, bk = 0, sink = 0; for (let i = 0; i < 2400; i++) { step(); vmin = Math.min(vmin, ac.speed); aM = Math.max(aM, ac.aoa / D); bk = Math.max(bk, Math.abs(ac.bank / D)); sink = Math.min(sink, ac.vel.y); }
  out.stallV = r1(vmin, 0); out.stallAoA = r1(aM, 0); out.stallBank = r1(bk, 0); out.stallSink = r1(-sink, 0);
  ac.input.pitch = 0; ac.input.thrAbs = 1; ac.input.ab = AB; const yS = ac.pos.y; t = 0; while (t < 60 && !(ac.fwd.y > -0.03 && ac.speed > F.vstall * 1.3)) { ac.input.pitch = ac.speed > F.vstall * 1.6 ? RJ.clamp(-ac.fwd.y * 4, 0, 1) : 0; step(); t += DT; } out.stallRec = r1(t); out.stallRecH = r1(yS - ac.pos.y, 0);
  // --- dive recovery: 45 degrees down at Mach 0.8, 5,000 m, full pull to level
  set(5000, Math.min(0.8 * RJ.soundSpeed(5000), F.vmax * 0.9), { pitch: -45 * D }); ac.input.pitch = 1; t = 0; while (t < 60 && ac.fwd.y < 0) { step(); t += DT; } out.diveT = r1(t); out.diveH = r1(5000 - ac.pos.y, 0);
  // --- hands-off: roll to ~60 degrees with the key, let go: bank drift, height change over 10 s
  set(3000, vr, {}); ac.input.roll = 1; t = 0; while (t < 8 && ac.bank < 55 * D) { step(); t += DT; } out.bank55T = r1(t, 2); ac.input.roll = 0; for (let i = 0; i < 120; i++) step(); const b1 = ac.bank / D; const y1 = ac.pos.y; for (let i = 0; i < 1080; i++) step(); out.bankAfter = r1(b1, 0); out.offBank = r1(ac.bank / D, 0); out.offDH = r1(ac.pos.y - y1, 0);
  RJ.scene.remove(ac.mesh);
  return out;
};
(async () => {
  const url = process.argv[2] || "http://localhost:9461/", file = process.argv[3], ids = (process.argv[4] || DEF).split(",");
  const { b, p, errors } = await boot(url);
  await p.waitForFunction(() => RJ.scene && RJ.world && RJ.world.env && RJ.combat && RJ.Aircraft, null, { polling: 200 });
  await p.evaluate(() => {
    if (RJ.view) RJ.state.mode = "paused"; RJ.post.render = () => {};
    RJ.world.ground = () => 0; RJ.world.isWaterAt = () => false; if (RJ.weather) RJ.weather.forAircraft = () => null; RJ.world.wx = () => ({ wind: 0 }); if (RJ.atlas) RJ.atlas.solidAt = () => false; if (RJ.village) RJ.village.solidAt = () => false; if (RJ.castle) RJ.castle.solidAt = () => false;
  });
  const res = {};
  for (const id of ids) { try { res[id] = await p.evaluate(inPage, id); } catch (e) { res[id] = { id, err: String(e.message).slice(0, 200) }; } if (!file) console.log(JSON.stringify(res[id])); }
  if (file) fs.writeFileSync(file, JSON.stringify(res, null, 1));
  if (errors.length) console.log(errors.slice(0, 5));
  await b.close();
})();

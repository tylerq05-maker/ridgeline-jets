/* Take-off, landing, stall and hard-turn checks over flat ground, no drawing.
 *   node tools/flight/checks.js http://localhost:9461/ ids */
const { boot } = require("./lib.js");
const page = function (id) {
  const DT = 1 / 120, D = RJ.DEG, F = RJ.AIRCRAFT[id].flight, out = { id }, ac = new RJ.Aircraft(id, { player: true, team: "blue", assist: true });
  const Z = (o) => Object.assign(ac.input, { pitch: 0, roll: 0, yaw: 0, thr: 0, thrAbs: 1, ab: F.ab > 0, brake: false, guns: false }, o);
  const put = (y, v, o) => { ac.alive = true; ac.hp = ac.maxHp; ac.state = "flying"; ac.place(RJ.V3(0, y, 0), 0, v, {}); ac.spinning = 0; ac.stallT = 0; ac.time = 0; ac.spool = ac.throttle = 1; ac.abLevel = ac.abT = F.ab > 0 ? 1 : 0; Z(o); };
  const fuel = () => { if (F.mFuel) ac.fuelKg = F.mFuel * (out._f || 0.5); };
  // take-off, full fuel: rotate with the key at 1.1 vstall
  put(5, 0); out._f = 1; ac.state = "ground"; ac.onGround = true; ac.speed = 0; ac.vel.set(0, 0, 0); ac.gearT = 1; ac.gearDown = true; ac.spool = ac.throttle = 0; ac.abLevel = 0; ac.groundPitch = 0; let t = 0, lo = null, minAgl = 1e9; const z0 = ac.pos.z;
  while (t < 110 && ac.alive) { fuel(); ac.input.pitch = ac.state === "ground" ? (ac.speed > F.vstall * 1.12 ? 1 : 0) : lo && t - lo.at < 1.5 ? 0.6 : RJ.clamp((0.14 - ac.fwd.y) * 5, -0.5, 0.6); const was = ac.state; ac.update(DT); t += DT; if (was === "ground" && ac.state === "flying") lo = { d: Math.round(Math.abs(ac.pos.z - z0)), v: Math.round(ac.speed), t: +t.toFixed(1), at: t }; if (lo && t - lo.at > 0.5 && ac.alive) minAgl = Math.min(minAgl, ac.agl); if (lo && t - lo.at > 20) break; }
  out.to = lo ? [lo.d + "m", lo.v + "m/s", lo.t + "s", "dip" + minAgl.toFixed(0), "h20=" + ac.pos.y.toFixed(0), ac.alive ? "ok" : "CRASH"].join(" ") : "NO LIFTOFF v=" + ac.speed.toFixed(0);
  // landing: 3 degree approach from 150 m at 1.35 vstall, flare with simple gains
  out._f = 0.3; put(150, F.vstall * 1.35, { ab: false }); ac.gearT = 1; ac.gearDown = true; ac.gearAuto = false; ac.throttle = ac.spool = 0.4; ac.abLevel = 0; t = 0; let td = null;
  while (t < 100 && ac.alive) { fuel(); if (ac.state === "flying") { const h = ac.pos.y - 10 - ac.gearH, want = -Math.min(0.055, 0.012 + Math.max(0, h) * 0.0022); ac.input.pitch = RJ.clamp((want - ac.fwd.y) * 14 + 0.05, -0.6, 0.9); ac.input.thrAbs = h < 3 ? 0.15 : RJ.clamp(0.4 + (F.vstall * 1.32 - ac.speed) * 0.06, 0, 1); ac.input.roll = RJ.clamp(-ac.bank * 2, -1, 1); } else { if (!td) td = { v: ac.speed, x: ac.pos.z }; ac.input.pitch = 0; ac.input.thrAbs = 0; ac.input.brake = true; if (ac.speed < 1) break; } ac.update(DT); t += DT; }
  out.ld = td ? "v" + td.v.toFixed(0) + " roll" + Math.abs(ac.pos.z - td.x).toFixed(0) + (ac.alive ? " hp" + (ac.hp / ac.maxHp).toFixed(2) : " CRASH") : "no touchdown y=" + ac.pos.y.toFixed(0) + (ac.alive ? "" : " CRASH vy" + ac.vel.y.toFixed(1) + " " + ac.crashWhy);
  // full stick held for 30 s at 85 degrees of bank, 3,000 m
  out._f = 0.5; put(3000, Math.min(F.vmax * 0.8, 300)); ac.q.multiply(new THREE.Quaternion().setFromAxisAngle(RJ.V3(0, 0, 1), -75 * D)); ac.updateBasis(); ac.input.pitch = 1; let bmin = 9, bmax = -9; for (let i = 0; i < 3600; i++) { fuel(); ac.input.roll = RJ.clamp((75 * D - ac.bank) * 2, -1, 1) * 0.6; ac.update(DT); if (i > 600) { bmin = Math.min(bmin, ac.bank); bmax = Math.max(bmax, ac.bank); } }
  out.turn30 = `g${ac.g.toFixed(1)} v${ac.speed.toFixed(0)} dh${(ac.pos.y - 3000).toFixed(0)} bank${(bmin / D).toFixed(0)}..${(bmax / D).toFixed(0)}`;
  // player stall: idle, full back stick 15 s, let go, full power
  put(5000, F.vstall * 1.6, { ab: false, thrAbs: 0 }); ac.isPlayer = true; ac.input.pitch = 1; let bk = 0; for (let i = 0; i < 1800; i++) { fuel(); ac.update(DT); bk = Math.max(bk, Math.abs(ac.bank / D)); } const ys = ac.pos.y; Z(); t = 0; while (t < 60 && !(ac.speed > F.vstall * 1.3 && !ac.stalled && !ac.spinning && Math.abs(ac.bank) < 0.35)) { fuel(); ac.update(DT); t += DT; } const t1 = t; while (t < 80 && ac.fwd.y < -0.02) { ac.input.pitch = 0.6; fuel(); ac.update(DT); t += DT; } ac.isPlayer = false;
  out.stall = `bank${bk.toFixed(0)} rec${t1.toFixed(1)}s level${t.toFixed(1)}s lost${(ys - ac.pos.y).toFixed(0)}`;
  RJ.scene.remove(ac.mesh); delete out._f; return out;
};
(async () => {
  const { b, p, errors } = await boot(process.argv[2]);
  await p.waitForFunction(() => RJ.scene && RJ.world && RJ.world.env && RJ.combat && RJ.Aircraft, null, { polling: 200 });
  await p.evaluate(() => { RJ.state.mode = "paused"; RJ.post.render = () => {}; RJ.world.ground = () => 10; RJ.world.isWaterAt = () => false; RJ.Aircraft.prototype.updateVisual = () => {}; RJ.Aircraft.prototype.groundSlope = () => 0; RJ.weather && (RJ.weather.forAircraft = () => null); RJ.world.wx = () => ({ wind: 0 }); for (const k of ["atlas", "village", "castle"]) if (RJ[k]) RJ[k].solidAt = () => false; if (RJ.airports) RJ.airports.rough = () => false; });
  for (const id of process.argv[3].split(",")) { try { console.log(JSON.stringify(await p.evaluate(page, id))); } catch (e) { console.log(id, e.message.slice(0, 300)); } }
  if (errors.length) console.log(errors.slice(0, 5)); await b.close();
})();

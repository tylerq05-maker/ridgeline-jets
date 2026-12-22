/* Whole-game checks with drawing switched off: starts real flights and steps the game's own frame function.
 *   node tools/flight/game.js url test[,test]   tests: squad, runway, carrier, airfight, chal-<id>, ace, beast, sr71 */
const { boot, start } = require("./lib.js");
const NODRAW = () => { RJ.post.render = () => {}; const r = RJ.view.renderer; r.render = () => {}; r.compile = () => new Set(); RJ.world.renderCloudShadow = () => {}; RJ.world.renderReflection = () => {}; };
const helpers = () => { window.inp = { pitch: 0, roll: 0, yaw: 0, thr: 0, thrAbs: 0.8, ab: false, brake: false, guns: false }; RJ.input.axes = () => window.inp; RJ.lever.apply = () => {}; window.requestAnimationFrame = () => 0; window.run = (s, f) => { for (let t = 0; t < s; t += 1 / 30) { if (RJ.state.mode !== "playing") return t; if (f && f(t) === false) return t; RJ.sim.frame(1 / 30); } return s; }; };
const T = {
  squad: [{ aircraft: "f22", start: "air" }, "free", async () => {
    const pl = RJ.game.mode.player, D = RJ.DEG, S = RJ.squad, out = {}; pl.pos.y += 1500; if (!S.members || !(S.members() || []).length) { for (const k of ["call", "launch", "summon", "spawn"]) if (S[k]) { S[k](); out.via = k; break; } }
    const mem = () => RJ.combat.aircraft.filter((a) => a.alive && a.pilot && a.pilot.sq), v = RJ.V3(), err = () => mem().map((a) => +S.slotPos(a.pilot, v).distanceTo(a.pos).toFixed(1));
    const hold = (b, al) => (t) => { inp.roll = RJ.clamp((b * D - pl.bank) * 1.5, -1, 1); inp.pitch = RJ.clamp((al - pl.pos.y) * 0.002 - pl.fwd.y * 2, -0.4, 0.4); };
    const al = pl.pos.y; run(40, hold(0, al)); out.level = err(); let mx = 0; run(30, (t) => { hold(35, al)(t); if (t > 12) mx = Math.max(mx, ...err()); }); out.turn35 = [err(), mx]; mx = 0; run(20, (t) => { hold(0, al)(t); }); inp.ab = true; inp.thrAbs = 1; run(25, hold(0, al)); out.accel = [err(), pl.mach.toFixed(2)]; inp.ab = false; inp.thrAbs = .6; run(25, hold(0, al)); out.decel = [err(), pl.mach.toFixed(2)]; inp.pitch = 1; run(8, () => { inp.roll = RJ.clamp((70 * D - pl.bank) * 1.5, -1, 1); inp.pitch = 0.6; }); out.hard = err(); run(25, hold(0, pl.pos.y)); out.after = err(); out.n = mem().length; return out; }],
  runway: [{ aircraft: "f16", start: "runway" }, "free", async () => {
    const pl = RJ.game.mode.player, F = pl.spec.flight, z = pl.pos.clone(); let lo = null; inp.thrAbs = 1; inp.ab = true; run(40, (t) => { inp.pitch = pl.state === "ground" ? (pl.speed > F.vstall * 1.1 ? 1 : 0) : RJ.clamp((0.25 - pl.fwd.y) * 4, -0.5, 0.8); if (!lo && pl.state === "flying") lo = [Math.round(pl.pos.distanceTo(z)), +t.toFixed(1)]; }); return { lo, alive: pl.alive, y: Math.round(pl.agl), gear: pl.gearT, v: Math.round(pl.speed) }; }],
  heavy: [{ aircraft: "b52", start: "runway" }, "free", null], c172: [{ aircraft: "c172", start: "runway" }, "free", null], a380: [{ aircraft: "a380", start: "runway" }, "free", null],
  carrier: [{ aircraft: "fa18e", start: "carrier" }, "free", async () => {
    const pl = RJ.game.mode.player, y0 = pl.pos.y; inp.thrAbs = 1; inp.ab = true; let mn = 1e9, off = null; run(30, (t) => { inp.pitch = pl.state === "ground" ? (pl.speed > 40 ? 1 : 0) : RJ.clamp((0.18 - pl.fwd.y) * 4, -0.3, 0.8); if (pl.state === "flying") { if (off == null) off = +t.toFixed(1); mn = Math.min(mn, pl.pos.y); } }); return { off, sag: +(y0 - mn).toFixed(1), alive: pl.alive, y: Math.round(pl.pos.y), v: Math.round(pl.speed) }; }],
  sr71: [{ aircraft: "sr71", start: "air" }, "free", async () => {
    const pl = RJ.game.mode.player, o = {}; for (const [h, m] of [[24384, 3.1], [3048, 1.3]]) { pl.place(RJ.V3(pl.pos.x, h, pl.pos.z), 0, m * RJ.soundSpeed(h)); RJ.sim.reset(); inp.thrAbs = 1; inp.ab = true; run(60, () => { if (pl.fuelKg) pl.fuelKg = pl.spec.flight.mFuel * 0.5; inp.pitch = RJ.clamp((h - pl.pos.y) * 0.002 - pl.fwd.y * 4, -0.4, 0.4); inp.roll = RJ.clamp(-pl.bank, -1, 1); if (h < 5000) pl.pos.y = Math.max(pl.pos.y, 3000); }); o[h] = [pl.mach.toFixed(2), Math.round(pl.pos.y), pl.alive]; } return o; }]
};
T.heavy[2] = T.c172[2] = T.a380[2] = T.runway[2];
(async () => {
  for (const name of process.argv[3].split(",")) {
    const { b, p, errors } = await boot(process.argv[2]); let r;
    try { await p.evaluate(NODRAW); if (T[name]) { await start(p, T[name][0], T[name][1]); await p.evaluate(helpers); r = await p.evaluate(T[name][2]); } } catch (e) { r = e.message.slice(0, 400); }
    console.log(name, JSON.stringify(r), errors.slice(0, 3).join("\n")); await b.close();
  }
})();

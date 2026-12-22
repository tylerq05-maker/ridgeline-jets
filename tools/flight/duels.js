/* AI duels: two AI pilots over the real terrain, stepped at 120 Hz without drawing. Compares fights before / after.
 *   node tools/flight/duels.js http://localhost:9461/ out.json seedOffset count */
const { boot } = require("./lib.js"), fs = require("fs");
const PAIRS = [["f22", "su27"], ["f16", "mig29"], ["f15c", "f4"], ["fa18e", "typhoon"], ["f14", "su57"], ["a10", "p51"], ["m2000", "f35a"], ["mig21", "f104"]];
(async () => {
  const { b, p, errors } = await boot(process.argv[2] || "http://localhost:9461/");
  await p.waitForFunction(() => RJ.scene && RJ.world && RJ.world.env && RJ.combat && RJ.Aircraft, null, { polling: 200 });
  const res = await p.evaluate(async ([PAIRS, off, n]) => {
    if (RJ.state) RJ.state.mode = "paused"; RJ.post.render = () => {};
    const out = [], reg = RJ.world.findRegion("mountains"), DT = 1 / 120;
    RJ.Aircraft.prototype.updateVisual = function () { };
    RJ.game = RJ.game || {}; let dead = [];
    RJ.on("destroyed", (e) => dead.push([e.ac.id, e.cause, e.by && e.by !== e.ac ? e.by.id : null]));
    for (let k = 0; k < n; k++) {
      const [A, B] = PAIRS[(k + off) % PAIRS.length], seed = off * 1000 + k; let s = seed * 7919 + 13;
      Math.random = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      RJ.combat.aircraft.length = 0; RJ.combat.missiles.length = 0; dead = [];
      const y = RJ.world.ground(reg.x, reg.z), alt = Math.max(y, 1200) + 1800, D = k % 2 ? 6000 : 2500;
      const mk = (id, team, z, yaw) => { const ac = new RJ.Aircraft(id, { team, livery: null, callsign: id, assist: true }); ac.place(RJ.V3(reg.x + (team === "red" ? 200 : -200), alt, reg.z + z), yaw, RJ.modes.cruiseSpeed(ac.spec) * 1.25); ac.pilot = new RJ.combat.Pilot(ac, ["veteran", "ace", "pilot", "rookie"][k % 4] in (RJ.combat.SKILL || {}) ? ["veteran", "ace", "pilot", "rookie"][k % 4] : "veteran", null); RJ.combat.add(ac); return ac; };
      const a = mk(A, "blue", D / 2, 0), c = mk(B, "red", -D / 2, Math.PI); a.missiles = Math.min(2, a.missiles); c.missiles = Math.min(2, c.missiles);
      RJ.game.mode = { player: null, kind: "fight", update() {} };
      let t = 0, gmax = 0, vmin = 1e9, low = 1e9, sg = 0;
      while (t < 240 && a.alive && c.alive) { a.target = c; c.target = a; RJ.combat.update(DT); t += DT; if (!((t / DT | 0) % 60)) for (const q of [a, c]) { const P = q.pilot; (q._log = q._log || []).push([t.toFixed(1), P.mode, P.phase || '-', 'agl' + q.agl.toFixed(0), 'v' + q.speed.toFixed(0), 'g' + q.g.toFixed(1), 'fy' + q.fwd.y.toFixed(2), 'dy' + P.desired.y.toFixed(2), 'bk' + (q.bank * 57.3).toFixed(0), 'r' + q.input.roll.toFixed(1), 'p' + q.input.pitch.toFixed(1)].join(' ')); if (q._log.length > 14) q._log.shift(); } for (const q of [a, c]) { if (q.alive) { gmax = Math.max(gmax, q.g); vmin = Math.min(vmin, q.speed); low = Math.min(low, q.agl); sg += q.g * DT / 2; } } }
      const crash = dead.filter((d) => (d[1] === "terrain" || d[1] === "water") && !d[2]).length;
      out.push({ A, B, t: +t.toFixed(0), dead: dead.map((d) => d.slice(0, 2).join(":") + (d[2] ? "<" + d[2] : "")).join(" "), crash, coll: dead.filter((d) => d[1] === "collision").length, gmax: +gmax.toFixed(1), gavg: +(sg / t).toFixed(1), vmin: +vmin.toFixed(0), low: +low.toFixed(0), hits: a.stats.hits + c.stats.hits, log: crash ? (a.alive ? c : a)._log : null });
      for (const q of [a, c]) RJ.scene.remove(q.mesh);
      await new Promise((r) => setTimeout(r, 0));
    }
    return out;
  }, [PAIRS, +(process.argv[4] || 0), +(process.argv[5] || 8)]);
  if (process.argv[3]) fs.writeFileSync(process.argv[3], JSON.stringify(res, null, 1)); 
  for (const r of res) console.log(JSON.stringify(r));
  if (errors.length) console.log(errors.slice(0, 4));
  await b.close();
})();

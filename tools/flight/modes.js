/* Starts a flight in each game mode without drawing, flies it for a while and reports errors, AI state and the result.
 *   node tools/flight/modes.js url kind[:key=value...][,kind...]   e.g. beast:beast=ironback,ace:ace=viper,challenge:id=canyon,fight:match=duel
 * Every run also records a replay and plays it back, and round-trips the player's multiplayer state. */
const { boot, start } = require("./lib.js");
(async () => {
  for (const spec of process.argv[3].split(",")) {
    const [kind, ...a] = spec.split(":"), o = Object.fromEntries(a.map((x) => x.split("="))), { b, p, errors } = await boot(process.argv[2]); let r;
    try {
      await p.evaluate(() => { RJ.post.render = () => {}; const q = RJ.view.renderer; q.render = () => {}; q.compile = () => new Set(); RJ.world.renderCloudShadow = () => {}; RJ.world.renderReflection = () => {}; });
      await start(p, o, kind);
      r = await p.evaluate(async (secs) => {
        window.requestAnimationFrame = () => 0; RJ.lever.apply = () => {};
        const out = {}, m = RJ.game.mode, inp = { pitch: 0, roll: 0, yaw: 0, thr: 0, thrAbs: 0.85, ab: false, brake: false, guns: false }; RJ.input.axes = () => inp;
        const pl0 = m.player; out.id = pl0.id; out.n0 = RJ.combat.aircraft.length; const h0 = pl0.pos.y; let nan = 0, frames = 0, t0 = performance.now(), cp = 0;
        for (let t = 0; t < secs; t += 1 / 30) {
          const pl = m.player; if (!pl) break; // hold height with gentle turns, the way a careful player would
          if (pl.state === "flying") { const b = Math.sin(t * 0.25) * 0.8, up = pl.agl < 900 ? 0.25 : RJ.clamp((h0 - pl.pos.y) / 800, -0.2, 0.2); inp.roll = RJ.clamp((b - pl.bank) * 1.5, -1, 1); inp.pitch = RJ.clamp((up - pl.fwd.y) * 3 + 0.1 * Math.abs(b), -0.6, 1); } else { inp.thrAbs = 1; inp.ab = true; inp.pitch = pl.speed > pl.spec.flight.vstall * 1.1 ? 1 : 0; inp.roll = 0; }
          if (RJ.state.mode !== "playing") { out.ended = [RJ.state.mode, +t.toFixed(0)]; break; }
          RJ.sim.frame(1 / 30); frames++;
          for (const ac of RJ.combat.aircraft) if (!isFinite(ac.pos.x + ac.q.x + ac.mesh.position.y + ac.speed)) nan++;
          if (!isFinite(RJ.camera.position.x + RJ.camera.quaternion.x + RJ.camera.fov)) cp++;
        }
        const pl = m.player; out.t = +(frames / 30).toFixed(0); out.msPerFrame = +((performance.now() - t0) / frames).toFixed(1); out.nan = nan; out.camNan = cp;
        if (pl) out.player = { state: pl.state, hp: +(pl.hp / pl.maxHp).toFixed(2), v: Math.round(pl.speed), y: Math.round(pl.pos.y), why: pl.crashWhy || undefined };
        out.aircraft = RJ.combat.aircraft.length; out.alive = RJ.combat.aircraft.filter((x) => x.alive).length;
        // multiplayer: the state message a peer receives
        try { const M = RJ.mp || RJ.multiplayer; if (M && M.packState) { const s = M.packState(pl); out.mp = Array.isArray(s) ? s.length : Object.keys(s).length; } } catch (e) { out.mp = "ERR " + e.message; }
        // replay
        try { if (RJ.replay && RJ.replay.frames.length > 20) { out.rec = RJ.replay.frames.length; RJ.replay.start(); let bad = 0; for (let i = 0; i < 90; i++) { RJ.replay.frame(1 / 30); if (!isFinite(RJ.camera.position.x)) bad++; } out.replay = "played 3 s, bad " + bad; RJ.replay.exit(); } } catch (e) { out.replay = "ERR " + e.message + " " + String(e.stack).split("\n")[1]; }
        return out;
      }, +(process.argv[4] || 40));
    } catch (e) { r = e.message.slice(0, 500); }
    console.log(spec, JSON.stringify(r), [...new Set(errors)].slice(0, 4).join("\n   ")); await b.close();
  }
})();

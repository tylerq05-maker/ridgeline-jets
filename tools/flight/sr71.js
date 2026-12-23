/* Can the SR-71 really reach Mach 3.2+ and 80,000 ft the way a player flies it: full tanks, from the runway or the normal
 * air start, throttle held up (the real lever code lights the afterburner), different climb angles.
 *   node tools/flight/sr71.js <url> [aircraft] [air|runway] [profile,...]
 * AB=1 holds the afterburner key too (jets other than the SR-71 need it).
 * Exit code 1 when an SR-71 climb misses the goal. Never start this test high and fast: that hid the fault once. */
const { boot, start } = require("./lib.js");
(async () => {
  const [url, id = "sr71", st = "air", list = "climb12,climb30"] = process.argv.slice(2);
  const { b, p, errors } = await boot(url, { viewport: { width: 160, height: 90 } });
  let bad = 0;
  for (const k of list.split(",")) {
    await start(p, { aircraft: id, start: st });
    const r = await p.evaluate(([k, AB]) => {
      const pl = RJ.game.mode.player, DT = 1 / 30, D = 57.2958, F = pl.spec.flight; RJ.state.mode = "test"; // the game loop stands still, the test steps the jet
      const hold = (h, up) => pl.pos.y < h - 600 ? up : RJ.clamp((h - pl.pos.y) / 60, -4, 6);
      const prof = { climb12: () => hold(24600, 12), climb20: () => hold(24600, 20), climb30: () => hold(24600, 30), low: () => hold(3000, 12), mid: () => hold(10000, 15), steep: () => pl.speed < 140 ? 8 : hold(24600, 20) };
      const o = { k, from: [Math.round(pl.pos.y * 3.281), Math.round(pl.speed * 2.237), pl.state], maxM: 0, maxMph: 0, maxFt: 0, t55k: 0, t80k: 0, tM32: 0, log: [] };
      RJ.lever.reset(pl);
      for (let i = 0; i < 480 / DT; i++) {
        const t = i * DT, I = pl.input; Object.assign(I, { thr: 1, thrAbs: null, ab: AB, brake: false, yaw: 0, roll: RJ.clamp(-pl.bank * 2, -1, 1) });
        if (pl.state === "ground") I.pitch = pl.speed > F.vstall * 1.15 ? 0.6 : 0;
        else I.pitch = RJ.clamp((prof[k]() - Math.asin(RJ.clamp(pl.fwd.y, -1, 1)) * D) * 0.12, -0.6, 1);
        RJ.lever.apply(pl, DT); pl.update(DT);
        const ft = pl.pos.y * 3.281, mph = pl.speed * 2.237;
        if (i % (60 / DT) === 0) o.log.push(`${Math.round(t)}s ${Math.round(ft / 1000)}k M${pl.mach.toFixed(2)} ${Math.round(mph)}mph AB${pl.abLevel.toFixed(1)} fuel${F.mFuel ? Math.round(pl.fuelKg / F.mFuel * 100) : "-"}%`);
        if (!pl.alive) { o.dead = Math.round(t); break; }
        o.maxM = Math.max(o.maxM, +pl.mach.toFixed(3)); o.maxMph = Math.max(o.maxMph, Math.round(mph)); o.maxFt = Math.max(o.maxFt, Math.round(ft));
        if (!o.t55k && ft > 55000) o.t55k = Math.round(t); if (!o.t80k && ft > 79500) o.t80k = Math.round(t); if (!o.tM32 && pl.mach > 3.2) o.tM32 = Math.round(t);
      }
      return o;
    }, [k, !!process.env.AB]);
    if (id === "sr71" && k !== "low" && k !== "mid" && (r.dead || r.maxM < 3.25 || r.maxM > 3.4 || !r.t80k)) { bad = 1; r.FAIL = true; }
    console.log(id, st, JSON.stringify(Object.assign({}, r, { log: undefined })) + "\n   " + r.log.join(" | "));
  }
  if (errors.length) console.log("errors", errors.slice(0, 4));
  await b.close(); process.exit(bad);
})();

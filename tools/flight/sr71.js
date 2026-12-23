/* Can the Mach 3 jets (sr71, yf12, xb70) really reach their top speed and height the way a player flies it: full tanks, from the runway or the normal
 * air start, throttle held up (the real lever code lights the afterburner), different climb angles.
 *   node tools/flight/sr71.js <url> [aircraft] [air|runway] [profile,...]
 * From the runway use climb20: a shallower climb straight ahead meets the hill beyond the airfield.
 * AB=1 holds the afterburner key too (other jets need it).
 * Exit code 1 when a climb misses the goal. Never start this test high and fast: that hid the fault once. */
const { boot, start } = require("./lib.js");
(async () => {
  const [url, id = "sr71", st = "air", list = "climb12,climb30"] = process.argv.slice(2);
  const { b, p, errors } = await boot(url, { viewport: { width: 160, height: 90 } });
  let bad = 0;
  const GOAL = { sr71: [3.25, 3.4, 24600], yf12: [3.12, 3.26, 24600], xb70: [3.02, 3.16, 22200] }, goal = GOAL[id] || [0, 99, 24600]; // Mach from, to, height (m)
  for (const k of list.split(",")) {
    await start(p, { aircraft: id, start: st });
    const r = await p.evaluate(([k, AB, TOP, MW]) => {
      const pl = RJ.game.mode.player, DT = 1 / 30, D = 57.2958, F = pl.spec.flight; RJ.state.mode = "test"; // the game loop stands still, the test steps the jet
      const hold = (h, up) => pl.pos.y < h - 600 ? up : RJ.clamp((h - pl.pos.y) / 60, -4, 6);
      const prof = { climb12: () => hold(TOP, 12), climb20: () => hold(TOP, 20), climb30: () => hold(TOP, 30), low: () => hold(3000, 12), mid: () => hold(10000, 15) };
      const o = { k, from: [Math.round(pl.pos.y * 3.281), Math.round(pl.speed * 2.237), pl.state], maxM: 0, maxMph: 0, maxFt: 0, t55k: 0, tTop: 0, tFast: 0, log: [] };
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
        if (!o.t55k && ft > 55000) o.t55k = Math.round(t); if (!o.tTop && pl.pos.y > TOP - 370) o.tTop = Math.round(t); if (!o.tFast && pl.mach > MW) o.tFast = Math.round(t);
      }
      return o;
    }, [k, !!process.env.AB, goal[2], goal[0]]);
    if (GOAL[id] && k !== "low" && k !== "mid" && (r.dead || r.maxM < goal[0] || r.maxM > goal[1] || !r.tTop)) { bad = 1; r.FAIL = true; }
    console.log(id, st, JSON.stringify(Object.assign({}, r, { log: undefined })) + "\n   " + r.log.join(" | "));
  }
  if (errors.length) console.log("errors", errors.slice(0, 4));
  await b.close(); process.exit(bad);
})();

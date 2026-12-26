/* Pictures and timings of the estates and homes (js/est-*.js), from views in the place's own metres.
 * node tools/transform/estate.js URL OUTDIR shots|cost low|medium TIME SITE x,y,z,lookx,looky,lookz,fov[:name] …   (y above the place's zero)
 * R128=<three.min.js>: the page as the Claude app gets it. */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js"), fs = require("fs");
(async () => {
  const [url, out, mode, q, time, id, ...vs] = process.argv.slice(2), cost = mode === "cost"; fs.mkdirSync(out, { recursive: true });
  const { b, p, errors } = await boot(url, { w: cost ? 640 : 1120, h: cost ? 360 : 630, quality: q, route: r128() });
  try {
    for (const s of vs) {
      const [d, nm] = s.split(":"), r = await p.evaluate(async ([id, a, time, cost]) => {
        const LK = RJ.lifekit, cam = RJ.camera, S = LK.sites.find((q) => q.id === id); if (!S) throw new Error("no site " + id); const P = S.world(a[0], a[1], a[2]), Q = S.world(a[3], a[4], a[5]); P[1] = Math.max(P[1], RJ.world.gen.height(P[0], P[2]) + 2); const t0 = performance.now();
        await Promise.all(LK.sites.filter((T) => Math.hypot(T.x - P[0], T.z - P[2]) - T.r < Math.min(T.load, 3000)).map((T) => LK.load(T))); await Promise.all(LK.sites.filter((T) => T.close && T.state === 2 && Math.hypot(T.x - P[0], T.z - P[2]) - T.r < T.limit).map((T) => T.close())); const tl = performance.now() - t0;
        await V.set({ x: P[0], y: P[1], z: P[2], yaw: Math.atan2(Q[0] - P[0], -(Q[2] - P[2])) / RJ.DEG, pitch: Math.atan2(Q[1] - P[1], Math.hypot(Q[0] - P[0], Q[2] - P[2])) / RJ.DEG, fov: a[6] || 60, time });
        for (const e of LK.events.all) e.wait = 1e9; for (let i = 0; i < 50; i++) RJ.atlas.update(0.05, cam); LK.update(0.25, cam);
        if (!cost) return V.shot(4);
        V.frame(3); V.fin(); const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } t.sort((a, b) => a - b); const o = V.cost(1); return [Math.round(t[3]), Math.round(t[0]), o.calls, o.tris, Math.round(tl), S.state];
      }, [id, d.split(",").map(Number), time, cost]).catch((e) => "X," + e.message.slice(0, 500));
      const name = id + "-" + (nm || d.replace(/[^\d-]+/g, "_").slice(0, 24)) + "-" + time;
      if (typeof r === "string" && r.startsWith("X,")) console.log(name, "FAILED", r); else if (cost) console.log(name, q, "ms", r[0], "best", r[1], "calls", r[2], "tris", r[3], "build ms", r[4], "state", r[5]); else fs.writeFileSync(out + "/" + name + ".jpg", Buffer.from(r.split(",")[1], "base64"));
    }
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("ERRORS", e.slice(0, 6).join("\n")); await b.close(); }
})();

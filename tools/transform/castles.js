/* Pictures and timings of the giant castles, from views in castle-local metres.
 * node tools/transform/castles.js URL OUTDIR shots|cost low|medium TIME id:view …    view: far | mid | yard | x,y,z,lookx,looky,lookz,fov (y above the castle's ground)
 * R128=<three.min.js>: the page as the Claude app gets it. EV=1: also start the event and take a picture every EVT seconds (default 6), EVN times. */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js"), fs = require("fs");
(async () => {
  const [url, out, mode, q, time, ...vs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const cost = mode === "cost", { b, p, errors } = await boot(url, { w: cost ? 640 : +(process.env.W || 960), h: cost ? 360 : +(process.env.H || 540), quality: q, route: r128() });
  try {
    for (const s of vs) {
      const [id, d] = s.split(":"), r = await p.evaluate(async ([id, d, time, cost]) => {
        const LK = RJ.lifekit, S = LK.sites.find((s) => s.id === "castle-" + id), lm = RJ.atlas.byId[id], R = S.r, G = RJ.gcastles, cam = RJ.camera;
        const yd = (S.yard0 = S.yard0 || (window.YARDS || {})[id]) || [0, 0, 0];
        const V0 = { far: [R * 0.35, R * 0.45 + 260, R + 2000, 0, R * 0.4, 0, 55], mid: [(R + 500) * 0.7, R * 0.35 + 120, (R + 500) * 0.72, 0, R * 0.25, 0, 60] };
        const a = V0[d] || d.split(",").map(Number); void yd;
        const A = S.world(a[0], a[1], a[2]), B = S.world(a[3], a[4], a[5]), P = [A.x != null ? A.x : A[0], A.y != null ? A.y : A[1], A.z != null ? A.z : A[2]], Q = [B.x != null ? B.x : B[0], B.y != null ? B.y : B[1], B.z != null ? B.z : B[2]];
        const x = P[0], z = P[2], y = Math.max(P[1], Math.max(0, RJ.world.gen.height(x, z)) + 2);
        if (lm.def0) { lm.update(0.016, { position: new THREE.Vector3(S.x, 0, S.z) }); G.flush(); }
        await Promise.all(LK.sites.filter((T) => Math.hypot(T.x - x, T.z - z) - T.r < T.load).map((T) => LK.load(T)));
        const v = { x, y, z, yaw: Math.atan2(Q[0] - x, -(Q[2] - z)) / RJ.DEG, pitch: Math.atan2(Q[1] - y, Math.hypot(Q[0] - x, Q[2] - z)) / RJ.DEG, fov: a[6] || 60, time };
        await V.set(v); for (const e of LK.events.all) e.wait = 1e9;
        for (let i = 0; i < 3; i++) { RJ.atlas.update(0.016, cam); if (G.flush) G.flush(); } for (let i = 0; i < 60; i++) RJ.atlas.update(0.05, cam); LK.update(0.25, cam);
        if (!cost) return V.shot(4);
        V.frame(3); V.fin(); const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } t.sort((a, b) => a - b); const o = V.cost(1); return [Math.round(t[3]), Math.round(t[0]), o.calls, o.tris];
      }, [id, d, time, cost]).catch((e) => "X," + e.message.slice(0, 300));
      const name = id + "-" + (/,/.test(d) ? "p" + d.replace(/[^\d-]+/g, "_").slice(0, 24) : d) + "-" + time;
      if (typeof r === "string" && r.startsWith("X,")) console.log(name, "FAILED", r); else if (cost) console.log(name, q, "ms", r[0], "best", r[1], "calls", r[2], "tris", r[3]); else { fs.writeFileSync(out + "/" + name + ".jpg", Buffer.from(r.split(",")[1], "base64")); console.log(name); }
      if (process.env.EV) for (let k = 0; k < +(process.env.EVN || 4); k++) {
        const j = await p.evaluate(async ([id, k, dt]) => { const LK = RJ.lifekit; if (!k) LK.events.trigger("castle-" + id, true); for (let i = 0; i < dt * 20; i++) { RJ.atlas.update(0.05, RJ.camera); LK.update(0.05, RJ.camera); } return V.shot(1); }, [id, k, +(process.env.EVT || 6)]);
        fs.writeFileSync(`${out}/${name}-ev${k}.jpg`, Buffer.from(j.split(",")[1], "base64"));
      }
    }
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("ERRORS", e.slice(0, 6).join("\n")); await b.close(); }
})();

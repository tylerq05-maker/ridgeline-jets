/* Pictures and timings of the villages in the open country (js/loc-country.js), from village-local views.
 * node tools/transform/country.js URL OUTDIR shots|cost low|medium TIME n:view …    view: far | mid | x,y,z,lookx,looky,lookz,fov (y above the ground)
 * R128=<three.min.js>: the page as the Claude app gets it. The spots are read from the working copy, so an older build can be compared. */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js"), fs = require("fs"), path = require("path");
const SP = eval(fs.readFileSync(path.join(__dirname, "../../js/loc-country.js"), "utf8").match(/const SPOTS = (\[[\s\S]*?\]\]);/)[1]);
(async () => {
  const [url, out, mode, q, time, ...vs] = process.argv.slice(2), cost = mode === "cost"; fs.mkdirSync(out, { recursive: true });
  const { b, p, errors } = await boot(url, { w: cost ? 640 : 960, h: cost ? 360 : 540, quality: q, route: r128() });
  try {
    for (const s of vs) {
      const [n, d] = s.split(":"), r = await p.evaluate(async ([sp, d, time, cost]) => {
        const LK = RJ.lifekit, cam = RJ.camera, [X, Z, rot] = sp, gen = RJ.world.gen, y0 = gen.height(X, Z), c = Math.cos(rot), n = Math.sin(rot), w = (x, y, z) => [X + x * c + z * n, y0 + y, Z - x * n + z * c];
        const a = { far: [900, 420, -1300, 0, 0, 0, 55], mid: [330, 130, -380, 0, 10, 20, 60] }[d] || d.split(",").map(Number), P = w(a[0], a[1], a[2]), Q = w(a[3], a[4], a[5]); P[1] = Math.max(P[1], gen.height(P[0], P[2]) + 2);
        await Promise.all(LK.sites.filter((T) => Math.hypot(T.x - P[0], T.z - P[2]) - T.r < T.load).map((T) => LK.load(T)));
        await V.set({ x: P[0], y: P[1], z: P[2], yaw: Math.atan2(Q[0] - P[0], -(Q[2] - P[2])) / RJ.DEG, pitch: Math.atan2(Q[1] - P[1], Math.hypot(Q[0] - P[0], Q[2] - P[2])) / RJ.DEG, fov: a[6] || 60, time });
        for (const e of LK.events.all) e.wait = 1e9; for (let i = 0; i < 60; i++) RJ.atlas.update(0.05, cam); LK.update(0.25, cam);
        if (!cost) return V.shot(4);
        V.frame(3); V.fin(); const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } t.sort((a, b) => a - b); const o = V.cost(1); return [Math.round(t[3]), Math.round(t[0]), o.calls, o.tris];
      }, [SP[+n], d, time, cost]).catch((e) => "X," + e.message.slice(0, 400));
      const name = "v" + n + "-" + (/,/.test(d) ? "p" + d.replace(/[^\d-]+/g, "_").slice(0, 24) : d) + "-" + time;
      if (typeof r === "string" && r.startsWith("X,")) console.log(name, "FAILED", r); else if (cost) console.log(name, q, "ms", r[0], "best", r[1], "calls", r[2], "tris", r[3]); else fs.writeFileSync(out + "/" + name + ".jpg", Buffer.from(r.split(",")[1], "base64"));
    }
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("ERRORS", e.slice(0, 6).join("\n")); await b.close(); }
})();

/* Pictures and timings of the wild places (wave 5), from views given relative to a place.
 * node tools/transform/wild.js URL OUTDIR shots|cost low|medium name=lm,dx,dz,agl|y+h,yaw|@,pitch|@,fov,time …     lm: atlas id; @ looks at the marker (or at "@h": h metres above its ground)
 * R128=<three.min.js>: the page as the Claude app gets it. cost prints ms (median of 7, best), draw calls, triangles. */
const { boot } = require("../world/lib.js"), fs = require("fs");
(async () => {
  const [url, out, mode, q, ...vs] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const route = process.env.R128 ? async (p) => { await p.route(/index\.html|\/$/, async (r) => { const s = await r.fetch(); let t = await s.text();
    t = t.replace(/<script type="importmap">[\s\S]*?<\/script>/, "").replace(/<script type="module"[^>]*><\/script>/, '<script src="/__r128.js"></script><script src="js/vendor/RGBELoader.js"></script><script src="js/vendor/GLTFLoader.js"></script><script src="js/vendor/SkeletonUtils.js"></script>'); await r.fulfill({ response: s, body: t }); });
  await p.route("**/__r128.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") })); } : null;
  const cost = mode === "cost", { b, p, errors } = await boot(url, { w: cost ? 640 : +(process.env.W || 960), h: cost ? 360 : +(process.env.H || 540), quality: q, route });
  try {
    for (const s of vs) {
      const [name, d] = s.split("="), r = await p.evaluate(async ([d, cost]) => {
        const [lm, dx, dz, h, yaw, pitch, fov, time] = d.split(","), W = RJ.world, A = RJ.atlas.byId[lm === "camp" ? "everest" : lm], m = lm === "camp" ? A.camp : A.marker, X = m.x + +dx, Z = m.z + +dz, g = Math.max(0, W.gen.height(X, Z)), g0 = Math.max(0, W.gen.height(m.x, m.z));
        const y = h.startsWith("y") ? +h.slice(1) : h.startsWith("^") ? g0 + +h.slice(1) : g + +h, v = { x: X, z: Z, y, fov: +fov || 55, time: time || "morning" };
        const ty = yaw === "@" ? A.marker.y : yaw.startsWith("@") ? g0 + +yaw.slice(1) : 0; if (yaw.startsWith("@")) { v.yaw = Math.atan2(m.x - X, -(m.z - Z)) / RJ.DEG; v.pitch = Math.atan2(ty - y, Math.hypot(m.x - X, m.z - Z)) / RJ.DEG + (+pitch || 0); } else { v.yaw = +yaw; v.pitch = +pitch; }
        const LK = RJ.lifekit, near = LK.sites.filter((S) => Math.hypot(S.x - X, S.z - Z) - S.r < S.load); await Promise.all(near.map((S) => LK.load(S)));
        await V.set(v); if (LK.events) for (const e of LK.events.all) e.wait = 1e9; for (let i = 0; i < 40; i++) RJ.atlas.update(0.1, RJ.camera); if (RJ.fx && RJ.fx.update) try { for (let i = 0; i < 20; i++) RJ.fx.update(0.1, RJ.camera); } catch (e) { /* needs a flight */ }
        if (window.PRE) await window.PRE(); if (!cost) return V.shot(4); V.frame(3); V.fin(); const t = []; for (let i = 0; i < 7; i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } t.sort((a, b) => a - b); const o = V.cost(1); return [Math.round(t[3]), Math.round(t[0]), o.calls, o.tris];
      }, [d, cost]);
      if (cost) console.log(name, q, "ms", r[0], "best", r[1], "calls", r[2], "tris", r[3]); else fs.writeFileSync(out + "/" + name + ".jpg", Buffer.from(r.split(",")[1], "base64"));
    }
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("ERRORS", e.slice(0, 6).join("\n")); await b.close(); }
})();

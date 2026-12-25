/* Old against new, taking turns in one run, so that a busy machine slows both alike (software renderer: only the ratio counts).
 * node tools/transform/duel.js OLDURL NEWURL quality rounds VIEW …     VIEW: city:name (tools/world/city-views.json) | name=x,y,z,lookx,looky,lookz (world metres) */
const { boot } = require("../world/lib.js"), { PAGE } = require("../world/city.js"), fs = require("fs"), path = require("path"), CV = JSON.parse(fs.readFileSync(path.join(__dirname, "../world/city-views.json")));
(async () => {
  const [o, n, q, rounds, ...views] = process.argv.slice(2), G = await Promise.all([o, n].map((u) => boot(u, { w: 640, h: 360, quality: q })));
  try {
    await Promise.all(G.map((g) => g.p.evaluate(PAGE)));
    for (const s of views) {
      const [name, d] = s.split("="), [id, vn] = name.split(":"), v = d ? null : CV[id][vn];
      await Promise.all(G.map(({ p }) => p.evaluate(async ([id, v, d]) => {
        const cam = RJ.camera, LK = RJ.lifekit, nap = (t) => new Promise((r) => setTimeout(r, t));
        if (d) { const a = d.split(",").map(Number); a[1] = Math.max(a[1], RJ.world.gen.height(a[0], a[2]) + 30); v = { x: a[0], y: a[1], z: a[2], yaw: Math.atan2(a[3] - a[0], -(a[5] - a[2])) / RJ.DEG, pitch: Math.atan2(a[4] - a[1], Math.hypot(a[3] - a[0], a[5] - a[2])) / RJ.DEG }; }
        v = Object.assign({ fov: 60, time: "afternoon" }, v); await V.set(v); if (!d) { await CT.ensure(id); await CT.settle(id); await CT.life(2); await V.set(v); await CT.settle(id); }
        if (LK && LK.sites) await Promise.all(LK.sites.filter((S) => Math.hypot(S.x - v.x, S.z - v.z) - (S.r || 0) < S.load).map((S) => LK.load(S)));
        for (let i = 0; i < (d ? 60 : 0); i++) { RJ.atlas.update(0.05, cam); if (!d || i % 12 === 0) await nap(20); } if (d) await V.set(v); V.frame(4); V.fin();
      }, [id, v, d])));
      const T = [[], []];
      for (let r = 0; r < +rounds; r++) for (const k of r % 2 ? [1, 0] : [0, 1]) T[k].push(...await G[k].p.evaluate(() => { V.frame(1); V.fin(); const t = []; for (let i = 0; i < 4; i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } return t; }));
      const m = T.map((t) => { t.sort((a, b) => a - b); return [0.1, 0.2, 0.3].reduce((s, f) => s + t[Math.floor(t.length * f)], 0) / 3; }), md = T.map((t) => t[t.length >> 1]);
      const c = await Promise.all(G.map((g) => g.p.evaluate(() => { const k = V.cost(1); return k.calls + " calls " + Math.round(k.tris / 1000) + "k"; })));
      console.log(name, q, m.map((x) => x.toFixed(0)).join(" -> "), ((m[1] / m[0] - 1) * 100).toFixed(0) + " %", "(median " + ((md[1] / md[0] - 1) * 100).toFixed(0) + " %)", c.join(" -> "));
    }
  } finally { await Promise.all(G.map((g) => g.b.close())); }
})();

/* A low pass at 250 m/s over water and over desert, old against new, taking turns (software renderer: only the ratio counts).
 * node tools/transform/lowpass.js OLDURL NEWURL quality outdir [rounds]     R128=<three.min.js>: on the old renderer */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js"), fs = require("fs");
(async () => {
  const [o, n, q, out, rounds] = process.argv.slice(2), G = await Promise.all([o, n].map((u) => boot(u, { w: 640, h: 360, quality: q, route: r128() }))); fs.mkdirSync(out, { recursive: true });
  try {
    for (const [name, x, z, yaw] of [["water", 9000, 9000, 90], ["desert", 2337, 10237, 200]]) {
      const info = await Promise.all(G.map(({ p }) => p.evaluate(async ([x, z, yaw]) => {
        const W = RJ.world, pl = RJ.game.mode.player, cam = RJ.camera, a = yaw * RJ.DEG, dx = Math.sin(a), dz = -Math.cos(a), sp = 250, N = 240, dt = 1 / 60, gy = (X, Z) => Math.max(0, W.gen.height(X, Z));
        await V.set({ x, z, agl: 24, yaw, pitch: -6, fov: 62, time: "afternoon" }); let long = 0; pl.alive = true; pl.onGround = false;
        for (let i = 0; i <= N; i++) { const s = (i - N) * sp * dt, X = x + dx * s, Z = z + dz * s; pl.pos.set(X, gy(X, Z) + 14, Z); pl.vel.set(dx * sp, 0, dz * sp); try { pl.speed = sp; } catch (e) { /* worked out from vel */ }
          cam.position.set(X - dx * 70, Math.max(gy(X - dx * 70, Z - dz * 70), pl.pos.y - 14) + 26, Z - dz * 70); cam.updateMatrixWorld();
          const t = performance.now(); RJ.nearfield.update(dt, cam, pl.pos, pl.vel); if (RJ.lowpass) RJ.lowpass.update(dt, cam); if (RJ.fx && RJ.fx.update) RJ.fx.update(dt, cam, RJ.renderer); long = Math.max(long, performance.now() - t); if (i % 30 === 0) V.frame(1); }
        V.frame(3); V.fin(); return { step: +long.toFixed(1), wake: RJ.lowpass ? RJ.lowpass.stats().live : null, under: RJ.lowpass ? RJ.lowpass.under(x, z) : null };
      }, [x, z, yaw])));
      const T = [[], []]; for (let r = 0; r < +(rounds || 12); r++) for (const k of r % 2 ? [1, 0] : [0, 1]) T[k].push(...await G[k].p.evaluate(() => { V.frame(1); V.fin(); const t = []; for (let i = 0; i < 4; i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } return t; }));
      const m = T.map((t) => { t.sort((a, b) => a - b); return [0.1, 0.2, 0.3].reduce((s, f) => s + t[Math.floor(t.length * f)], 0) / 3; });
      for (const k of [0, 1]) fs.writeFileSync(`${out}/${name}-${q}-${k ? "new" : "old"}.jpg`, Buffer.from((await G[k].p.evaluate(() => V.shot(2))).split(",")[1], "base64"));
      console.log(name, q, m.map((v) => v.toFixed(0)).join(" -> "), ((m[1] / m[0] - 1) * 100).toFixed(0) + " %", "median", ((T[1][T[1].length >> 1] / T[0][T[0].length >> 1] - 1) * 100).toFixed(0) + " %", JSON.stringify(info));
    }
    G.forEach((g, i) => console.log(i ? "new" : "old", "errors", [...new Set(g.errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)).slice(0, 3)));
  } finally { await Promise.all(G.map((g) => g.b.close())); }
})();

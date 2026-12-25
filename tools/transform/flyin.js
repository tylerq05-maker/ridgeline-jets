/* A fast fly-in at 250 m/s: how long do the game's scripts take per frame, and does any drawn frame stand out?
 * node tools/transform/flyin.js URL quality landmark (or x:z in the world) [from km] [height above the place, m]      R128=<three.min.js> for the app's three.js
 * Every step is 0.1 s of flight. Prints: longest script times (ms), frames over 16 ms, and the drawn frames furthest above the middle value of their neighbours. */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js");
(async () => {
  const [url, q, id, km, up] = process.argv.slice(2), { b, p, errors } = await boot(url, { w: 160, h: 90, quality: q, route: r128() });
  try {
    const r = await p.evaluate(async ({ id, km, up }) => {
      const LK = RJ.lifekit, W = RJ.world, A = RJ.atlas.byId[id] || { marker: { x: +id.split(":")[0], z: +id.split(":")[1] } }, cam = RJ.camera, m = A.marker, g = Math.max(0, W.gen.height(m.x, m.z)), base = A.s && A.s.y > g + 500 ? A.s.y : g, pl = RJ.game.mode.player, vel = new THREE.Vector3(0, 0, -250), nap = (t) => new Promise((r) => setTimeout(r, t));
      const place = (d) => { cam.position.set(m.x + d * 0.2, Math.max(base + up, W.gen.height(m.x + d * 0.2, m.z + d) + 120), m.z + d); cam.rotation.order = "YXZ"; cam.rotation.set(-0.05, Math.atan2(0.2, 1), 0); cam.updateMatrixWorld(); pl.pos.copy(cam.position); };
      await V.set({ x: m.x + km * 200, y: base + up, z: m.z + km * 1000, yaw: 0, pitch: 0 }); const D = [], T = [];
      for (let i = 0; i < 30; i++) { RJ.atlas.update(0.05, cam); V.frame(i < 4 ? 1 : 0); }
      const sites0 = LK ? LK.sites.filter((s) => s.state === 2).length : 0;
      for (let d = km * 1000, n = 0; d > -1200; d -= 25, n++) {
        place(d); const I = RJ.renderer.info, p0 = I.programs.length, t = performance.now(); W.update(0.1, cam, cam.position, vel, up); const t1 = performance.now(); if (RJ.nearfield) RJ.nearfield.update(0.1, cam, cam.position, vel); if (RJ.lighting) RJ.lighting.update(0.1); const t2 = performance.now(); RJ.atlas.update(0.1, cam); const t3 = performance.now(); T.push([t3 - t, t3 - t2, Math.round(d)]);
        if (n % 3 === 0) { const a = performance.now(); V.frame(1); V.fin(); D.push([performance.now() - a, Math.round(d), I.programs.length - p0]); } await nap(n % 3 ? 12 : 0);
      }
      return { T, D, loaded: LK ? LK.sites.filter((s) => s.state === 2).map((s) => s.id).slice(-6) : [], sites0 };
    }, { id, km: +(km || 9.8), up: +(up || 260) });
    const s = (k) => r.T.slice().sort((a, b) => b[k] - a[k]).slice(0, 5).map((q) => Math.round(q[k]) + "@" + q[2]).join(" "), ex = r.D.map((q, i) => { const n = r.D.slice(Math.max(0, i - 4), i + 5).map((x) => x[0]).sort((a, b) => a - b); return [Math.round(q[0] - n[n.length >> 1]), q[1], q[2]]; }).sort((a, b) => b[0] - a[0]).slice(0, 5);
    console.log(id, q, "script worst", s(0), "| places' part", s(1), "| over 16 ms", r.T.filter((q) => q[0] > 16).length, "of", r.T.length, "| drawn median", Math.round(r.D.map((q) => q[0]).sort((a, b) => a - b)[r.D.length >> 1]), "spikes", ex.map((q) => "+" + q[0] + "@" + q[1] + (q[2] ? "(new shaders " + q[2] + ")" : "")).join(" "), "| loaded", r.loaded.join(","));
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("ERRORS", e.slice(0, 6).join("\n")); await b.close(); }
})();

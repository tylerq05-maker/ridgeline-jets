/* Plays one event of the life kit step by step (no waiting) and takes pictures from its own camera.
 * node tools/transform/event.js URL OUTDIR low|medium|high event-id time seconds,seconds,…     e.g. … shots medium icefall morning 4,11,20,34
 * Runs on to the end afterwards and says whether it finished and cleaned up. R128=<three.min.js>: the page as the Claude app gets it. SITE=<site id>: the place it belongs to. CANCEL=1: cancel it at the first picture instead. */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js"), fs = require("fs");
(async () => {
  const [url, out, q, id, time, list] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const { b, p, errors } = await boot(url, { w: 960, h: 540, quality: q, route: r128() });
  try {
    const step = (t) => p.evaluate(async ([id, time, t]) => {
      const LK = RJ.lifekit, E = LK.events, S0 = window.EV || (window.EV = {});
      if (!S0.e) { const S = LK.sites.find((s) => s.id === S0.site); await LK.load(S); await V.set({ x: S.x + 300, y: S.y + 250, z: S.z + 300, yaw: -45, pitch: -20, fov: 55, time }); const e = E.find(id); if (!e) return "no event " + id; S0.e = e; for (const o of E.all) o.wait = 1e9; for (let i = 0; i < 20; i++) RJ.atlas.update(0.1, RJ.camera); S0.n0 = S.group.children.length; if (!E.trigger(e, true)) return "did not start"; S0.t = 0; }
      const e = S0.e, S = e.S, P = new THREE.Vector3(), Q = new THREE.Vector3(), cam = RJ.camera, a = [0, 0, 0], c = [0, 0, 0];
      const aim = () => { if (!e.on || !e.cam) return; const f = e.cam(e, e.T, a, c) || 55; S.world(a[0], a[1], a[2], P); S.world(c[0], c[1], c[2], Q); P.y = Math.max(P.y, RJ.world.ground(P.x, P.z) + 2); cam.position.copy(P); cam.up.set(0, 1, 0); cam.lookAt(Q); cam.fov = f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
      while (S0.t < t) { aim(); RJ.atlas.update(0.05, cam); S0.t += 0.05; } aim(); await RJ.world.prepare(cam.position.clone()); for (let i = 0; i < 60; i++) { RJ.world.update(0.0001, cam, cam.position.clone(), new THREE.Vector3(0, 0, -1), 50); if (i % 6 === 0) await new Promise((r) => setTimeout(r, 30)); }
      return { at: +S0.t.toFixed(1), i: e.i, phase: e.phase, on: e.on, err: e.err ? String(e.err.stack || e.err).slice(0, 300) : "" };
    }, [id, time, t]);
    await p.evaluate((s) => { window.EV = { site: s }; }, process.env.SITE || id);
    for (const t of list.split(",")) { console.log(id, JSON.stringify(await step(+t))); fs.writeFileSync(out + "/" + id + "-" + t + ".jpg", Buffer.from((await p.evaluate(() => V.shot(3))).split(",")[1], "base64")); if (process.env.CANCEL) break; }
    console.log(await p.evaluate((cancel) => { const { e } = window.EV, E = RJ.lifekit.events; if (cancel) E.stop(e); let n = 0; while (e.on && n++ < 8000) RJ.atlas.update(0.05, RJ.camera); return JSON.stringify({ finished: !e.on, after: +(n * 0.05).toFixed(1), err: e.err ? String(e.err.stack).slice(0, 300) : "" }); }, !!process.env.CANCEL));
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("ERRORS", e.slice(0, 6).join("\n")); await b.close(); }
})();

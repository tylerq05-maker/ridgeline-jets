/* node tools/world/castles.js <url> <outdir> [ids|all] [views] — stills and frame cost of the giant castles and Highkeep
 * from an approaching jet: ~3 km out (far), a fly-by and up close. Works on the procedural castles and the old
 * downloaded ones (it waits for their files). R128=<three.min.js> serves the page the r128 way (see shoot.js). */
const fs = require("fs"), { boot } = require("./lib.js");
(async () => {
  const [, , url, out, list, vlist] = process.argv;
  fs.mkdirSync(out, { recursive: true });
  const route = process.env.R128 ? async (p) => {
    await p.route((u) => /\/(index\.html)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); let t = await res.text();
      t = t.replace(/<script type="importmap">[\s\S]*?<\/script>/, "").replace(/<script type="module"[^>]*><\/script>/, '<script src="/__r128.js"></script><script src="js/vendor/RGBELoader.js"></script>'); await r.fulfill({ response: res, body: t }); });
    await p.route("**/__r128.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") }));
  } : null;
  const { b, p, errors } = await boot(url, { route, w: +process.env.VW || 960, h: +process.env.VH || 540, game: { time: process.env.TOD || "afternoon" } });
  const ids = !list || list === "all" ? await p.evaluate(() => ["castle"].concat(RJ.gcastles.list.map((l) => l.def0.id))) : list.split(",");
  const views = (vlist || "far,flyby,close").split(","), costs = {};
  for (const id of ids) for (const vn of views) {
    const t0 = Date.now();
    try {
      const v = await p.evaluate(([id, vn]) => {
        const lm = RJ.atlas.byId[id]; if (RJ.gcastles && RJ.gcastles.flush && lm.def0) { lm.update(0.016, { position: new THREE.Vector3(lm.s.x, 0, lm.s.z) }); RJ.gcastles.flush(); }
        const s = lm.s, H = id === "castle" ? 410 : lm.def0.H, R = id === "castle" ? 330 : lm.def0.R, h = RJ.atlas.home;
        let dx = h.x - s.x, dz = h.z - s.z; const L = Math.hypot(dx, dz); dx /= L; dz /= L;
        let [dist, ang, up] = { far: [R + 3000, 0, H * 0.55 + 250], flyby: [R * 1.25 + 300, 1.1, H * 0.45], close: [R * 0.6 + 150, 0.45, H * 0.22 + 40] }[vn];
        const a0 = ang, c = Math.cos(ang), n = Math.sin(ang), vx = dx * c - dz * n, vz = dx * n + dz * c;
        // step out until the castle (crag, walls) is well below the camera: never inside the masonry
        while (lm.heightAt && lm.heightAt(s.x + vx * dist, s.z + vz * dist) > s.elev + up - 80 && dist < R * 2) { dist += 50; ang = -1; }
        if (ang === -1) { dist += 350; up += 250; }
        const x = s.x + vx * dist, z = s.z + vz * dist;
        const y = Math.max(s.elev + up, Math.max(0, RJ.world.gen.height(x, z)) + 60), ty = s.elev + H * 0.4, hd = Math.hypot(s.x - x, s.z - z);
        // V.set: rotation.y = -yaw (degrees); the camera looks down -z
        return { x, y, z, yaw: -Math.atan2(-(s.x - x), -(s.z - z)) / RJ.DEG, pitch: Math.atan2(ty - y, hd) / RJ.DEG, fov: 60, time: window.__tod || "afternoon" };
      }, [id, vn]);
      await p.evaluate(async (id) => {
        V.after = async () => {
          const cam = RJ.camera, G = RJ.gcastles, lm = RJ.atlas.byId[id];
          if (G && G.flush) { for (let i = 0; i < 3; i++) { RJ.atlas.update(0.016, cam); G.flush(); } for (let i = 0; i < 80; i++) RJ.atlas.update(0.016, cam); }
          else if (lm && lm.def0) { for (let i = 0; i < 300 && lm.state < 2; i++) { RJ.atlas.update(0.016, cam); await new Promise((r) => setTimeout(r, 100)); } for (let i = 0; i < 5; i++) RJ.atlas.update(0.016, cam); }
        };
      }, id);
      await p.evaluate((t) => { window.__tod = t; }, process.env.TOD || "afternoon");
      await p.evaluate((v) => V.set(Object.assign(v, { time: window.__tod })), v);
      const d = await p.evaluate(() => V.shot(4)); fs.writeFileSync(`${out}/${id}-${vn}.jpg`, Buffer.from(d.split(",")[1], "base64"));
      if (process.env.DUMP) console.log(JSON.stringify(await p.evaluate(() => { const by = {}; for (const c of RJ.scene.children) { let t = 0; c.traverseVisible((o) => { if (o.isMesh && o.geometry) { const n = (o.geometry.index ? o.geometry.index.count : (o.geometry.attributes.position || { count: 0 }).count) / 3; t += o.isInstancedMesh ? n * o.count : o.geometry.isInstancedBufferGeometry ? n * (o.geometry.instanceCount || 1) : n; } }); if (t > 20000) by[(c.name || c.type) + "#" + c.id] = Math.round(t); } const top = Object.entries(by).sort((a, b) => b[1] - a[1])[0][0], g = RJ.scene.getObjectById(+top.split("#")[1]), kids = []; g.traverseVisible((o) => { if (o.isMesh && o.geometry) { const n = (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; kids.push([o.name || o.type, o.parent && o.parent.name, o.isInstancedMesh ? o.count : 1, Math.round(n), o.material && (o.material.name || o.material.type)]); } }); kids.sort((a, b) => b[2] * b[3] - a[2] * a[3]); return [Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5), kids.slice(0, 10)]; })));
      if (process.env.COST) costs[id + "-" + vn] = await p.evaluate(() => V.cost(3));
      console.log(id, vn, Date.now() - t0, "ms", costs[id + "-" + vn] ? JSON.stringify(costs[id + "-" + vn]) : "");
    } catch (e) { console.log(id, vn, "FAILED", e.message.slice(0, 400)); }
  }
  if (process.env.COST) fs.writeFileSync(`${out}/cost.json`, JSON.stringify(costs, null, 1));
  const u = [...new Set(errors)]; if (u.length) console.log("ERRORS", u.length, u.slice(0, 6).join("\n"));
  await b.close();
})();

/* Cities: pictures, cost and longest frames from the same places before and after a change.
 *   node tools/world/city.js shots <url> <outdir> <city> [view,view|all] [quality]
 *   node tools/world/city.js cost  <url> <out.json> <city> [view,view|all] [quality] [samples]
 *   node tools/world/city.js cross <url> <out.json> <city> [quality]     build, approach and cross at 250 m/s: longest frames
 * Views are worked out once per city from the real street map and kept in tools/world/city-views.json. R128=<three.min.js> runs on the older renderer. */
const fs = require("fs"), path = require("path"), { boot } = require("./lib.js"), VF = path.join(__dirname, "city-views.json");
const route = process.env.R128 ? async (p) => {
  await p.route((u) => /\/(index\.html)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); let t = await res.text();
    t = t.replace(/<script type="importmap">[\s\S]*?<\/script>/, "").replace(/<script type="module"[^>]*><\/script>/, '<script src="/__r128.js"></script><script src="js/vendor/RGBELoader.js"></script>'); await r.fulfill({ response: res, body: t }); });
  await p.route("https://cdnjs.cloudflare.com/**/three.min.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") })); // the Claude app's page
  await p.route("**/__r128.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") })); } : null;
/** in the page: helpers shared by every mode */
const PAGE = () => {
  const C = (window.CT = {});
  C.centre = (id) => { if (id === "nyc") { const [x, z] = RJ.nyc.esbWorld(); return { x: x - 900, z: z + 2600, y: 4, sx: -0.35, sz: 0.94 }; } if (id === "sf") { const o = RJ.osm.cities.sf, p = o ? o.opts.toWorld(-300, 700) : (() => { const s = RJ.sf.spawn(); return [s.x - 2500, s.z + 5000]; })(); return { x: p[0], z: p[1], y: 4, sx: 0.5, sz: -0.87 }; } const S = RJ.cities.sites[id]; return { x: S.x, z: S.z, y: S.elev, sx: S.sx, sz: S.sz }; };
  C.ensure = async (id) => { const t = performance.now(); if (id === "nyc") RJ.nyc.ensure(); else if (id === "sf") RJ.sf.ensure(); else RJ.cities.ensure(id); const ms = performance.now() - t; if (RJ.osm) for (let i = 0; i < 200 && !RJ.osm.cities[id]; i++) await new Promise((r) => setTimeout(r, 50)); return Math.round(ms); };
  C.life = async (secs) => { const LK = RJ.lifekit; if (LK) { await LK.preload(RJ.camera.position.x, RJ.camera.position.z); } for (let i = 0; i < secs * 10; i++) C.tick(0.1); };
  C.tick = (dt) => { const W = RJ.world, cam = RJ.camera; W.update(dt, cam, cam.position.clone(), new THREE.Vector3(0, 0, -200), 100); if (RJ.living && RJ.living.update && !RJ.world._livingHooked) { /* driven by the atlas */ } };
  /** Everything the streaming still wants near the camera, done now. */
  C.settle = async (id) => { const o = RJ.osm && RJ.osm.cities[id]; if (o) o.flush(RJ.camera, 60000); if (o && o.settle) await o.settle(RJ.camera); for (let i = 0; i < 40; i++) C.tick(0.05); if (o) o.flush(RJ.camera, 60000); if (o && o.settle) await o.settle(RJ.camera); };
};
/** in the page: street and viewpoint choice from the map */
const PICK = (id) => {
  const c = CT.centre(id), o = RJ.osm.cities[id], M = o.data.meta, best = [], yawTo = (x, z, X, Z) => Math.atan2(X - x, -(Z - z)) * 180 / Math.PI;
  for (const k in M.tiles) { const [ti, tj] = k.split(",").map(Number), [x, z] = o.opts.toWorld((ti + 0.5) * M.tile, (tj + 0.5) * M.tile); o.heightAt(x, z, true); }
  // the densest place of the real core: most roof area over 40 m
  let hub = null; for (const T of o.tiles.values()) { let s = 0, x = 0, z = 0; for (const b of T.B) if (b.h > 30) { const w = Math.min(b.area, 4000) * b.h; s += w; x += b.cx * w; z += b.cz * w; } if (s && (!hub || s > hub.s)) hub = { s, x: x / s, z: z / s }; }
  for (const T of o.tiles.values()) for (const R of T.R) { if (R.cls < 2 || R.cls > 5) continue; const P = R.P; for (let i = 0; i + 3 < P.length; i += 2) { const L = Math.hypot(P[i + 2] - P[i], P[i + 3] - P[i + 1]); if (L < 60) continue; const x = (P[i] + P[i + 2]) / 2, z = (P[i + 1] + P[i + 3]) / 2, d = Math.hypot(x - hub.x, z - hub.z); best.push({ s: Math.min(L, 200) - d * 0.25 + R.w * 2, x: P[i] + (P[i + 2] - P[i]) * 0.12, z: P[i + 1] + (P[i + 3] - P[i + 1]) * 0.12, yaw: yawTo(P[i], P[i + 1], P[i + 2], P[i + 3]), cls: R.cls, w: R.w }); } }
  best.sort((a, b) => b.s - a.s); const s1 = best[0], s2 = best.find((q) => Math.hypot(q.x - s1.x, q.z - s1.z) > 350 && Math.abs(((q.yaw - s1.yaw + 540) % 360) - 180) > 40) || best[5], r = (n) => Math.round(n * 10) / 10;
  const from = (d, side) => ({ x: r(hub.x + c.sx * d - c.sz * side), z: r(hub.z + c.sz * d + c.sx * side) }), at = (q, y, pitch, o2) => Object.assign({ x: q.x, z: q.z, y, yaw: r(yawTo(q.x, q.z, hub.x, hub.z)), pitch }, o2 || {});
  const g = (q) => Math.max(0, RJ.world.gen.height(q.x, q.z)), st = (q, h, p, o2) => Object.assign({ x: r(q.x), z: r(q.z), y: r(g(q) + h), yaw: r(q.yaw), pitch: p }, o2 || {});
  const V = { sky10k: at(from(10000, 1500), 900, -2), high2k: at(from(3600, 600), 2000 + c.y, -28), low500: at(from(1300, 250), 500 + c.y, -16), roof150: at(from(420, 120), 170 + c.y, -12), street: st(s1, 7, 3), street2: st(s2, 5, 4) };
  for (const k of ["sky10k", "high2k", "low500", "street"]) V[k + "N"] = Object.assign({}, V[k], { time: "night" });
  return V;
};
if (require.main !== module) module.exports = { PAGE }; else (async () => {
  const [, , mode, url, out, id, list, a5, a6] = process.argv, cross = mode === "cross", quality = (cross ? list : a5) || "medium", small = mode !== "shots";
  const { b, p, errors } = await boot(url, { route, quality, w: cross ? 320 : small ? 640 : 1280, h: cross ? 180 : small ? 360 : 720 });
  await p.evaluate(PAGE);
  let all = {}; try { all = JSON.parse(fs.readFileSync(VF)); } catch (e) { /* first run */ }
  const save = (k, v) => { let j = {}; try { j = JSON.parse(fs.readFileSync(out)); } catch (e) { /* first */ } j[k] = v; fs.writeFileSync(out, JSON.stringify(j, null, 1)); };
  if (cross) {
    let c = all.centres && all.centres[id]; const v = all[id] && all[id].low500;
    if (!c) { c = await p.evaluate((id) => CT.centre(id), id); all.centres = Object.assign(all.centres || {}, { [id]: c }); fs.writeFileSync(VF, JSON.stringify(all, null, 1)); if (id === "sf" || id === "nyc") { console.log("centre stored (asking for it builds this city at once): run again to measure"); await b.close(); return; } }
    const res = await p.evaluate(async ({ id, c, v }) => {
      const cam = RJ.camera, W = RJ.world, hub = { x: v.x - c.sx * 1300 + c.sz * 250, z: v.z - c.sz * 1300 - c.sx * 250 }, o = {}, nap = (t) => new Promise((r) => setTimeout(r, t));
      const place = (d) => { cam.position.set(hub.x + c.sx * d, c.y + 330, hub.z + c.sz * d); cam.rotation.order = "YXZ"; cam.rotation.set(-0.08, Math.atan2(c.sx, c.sz), 0); cam.updateMatrixWorld(); RJ.game.mode.player.pos.copy(cam.position); };
      RJ.scene.traverse((m) => { if (m.isSkinnedMesh) m.layers.set(30); });
      place(60000); await V.set({ x: cam.position.x, y: 1500, z: cam.position.z, yaw: 0, pitch: 0 });
      // the first frame that decides to build the city: 60 km → 40 km out
      const T = [], G = [], step = async (d, dt) => { place(d); const I = RJ.renderer.info, m0 = [I.programs.length, I.memory.geometries, I.memory.textures], t = performance.now(); CT.tick(dt); const t1 = performance.now(); V.frame(1); V.fin(); const t2 = performance.now(); T.push([d, t1 - t, t2 - t1, [I.programs.length - m0[0], I.memory.geometries - m0[1], I.memory.textures - m0[2], Math.round(I.render.triangles / 1000)], I.programs.slice(m0[0]).map((q) => (q.name || q.type || "") + ":" + String(q.cacheKey).slice(-60)).join(" | ")]); await nap(0); };
      for (let d = 52000; d > 36000; d -= 800) await step(d, 0.1);
      // the rest of the way in, mostly without drawing: a city that is built in small steps gets its frames here
      const up = () => id === "nyc" ? RJ.nyc.ready && RJ.osm.cities.nyc : id === "sf" ? RJ.sf.ready && RJ.osm.cities.sf : RJ.osm.cities[id];
      for (let i = 0; i < 9000 && !up(); i++) { const d = Math.max(12500, 36000 - i * 4.2); place(d); const t = performance.now(); CT.tick(1 / 60); T.push([d, performance.now() - t, null]); if (i % 40 === 0) await nap(0); }
      o.build = T.length - 20; o.approach = T.slice(); T.length = 0; for (let i = 0; i < 60 && RJ.osm && !RJ.osm.cities[id]; i++) await nap(100);
      for (let d = 12000; d > -3000; d -= 75) await step(d, 0.1);
      o.cross = T; return o;
    }, { id, c, v });
    const sum = (A) => { const u = A.map((q) => q[1]).sort((x, y) => y - x), g = A.map((q) => q[2]).filter((x) => x != null), med = g.slice().sort((x, y) => x - y)[g.length >> 1], w = A.filter((q) => q[2] != null).map((q) => [q[2] - med, q[0], q[3], q[4]]).sort((x, y) => y[0] - x[0]); return { frames: A.length, longestScript: u.slice(0, 5).map(Math.round), over16: u.filter((x) => x > 16).length, meanScript: +(u.reduce((x, y) => x + y, 0) / u.length).toFixed(2), drawMedian: Math.round(med), drawSpikesOverMedian: w.slice(0, 5).map((q) => Math.round(q[0])), spikes: w.slice(0, 5).map((q) => [Math.round(q[0]), Math.round(q[1]), ...(q[2] || [])]), made: process.env.WHY ? w.slice(0, 5).map((q) => q[3]) : undefined, at: A.slice().sort((x, y) => y[1] - x[1]).slice(0, 5).map((q) => Math.round(q[0])) }; };
    const R = { approach: sum(res.approach), cross: sum(res.cross), buildFrames: res.build }; save(id + "." + quality, R); console.log(id, quality, JSON.stringify(R));
  } else {
    if (!all[id]) { const c = await p.evaluate((id) => CT.centre(id), id); await p.evaluate((c) => V.set({ x: c.x, z: c.z, y: 900 + c.y, yaw: 0, pitch: -20 }), c); await p.evaluate((id) => CT.ensure(id), id); all[id] = await p.evaluate(PICK, id); try { const j = JSON.parse(fs.readFileSync(VF)); all = Object.assign(j, { [id]: all[id] }); } catch (e) { /* first */ } try { all = Object.assign(JSON.parse(fs.readFileSync(VF)), { [id]: all[id] }); } catch (e) {} fs.writeFileSync(VF, JSON.stringify(all, null, 1)); }
    const names = !list || list === "all" ? Object.keys(all[id]) : list.split(",");
    if (!small) fs.mkdirSync(out, { recursive: true });
    for (const n of names) {
      const v = all[id][n], t = Date.now(); if (!v) { console.log("no view", n); continue; }
      try {
        await p.evaluate((v) => V.set(v), v); await p.evaluate((id) => CT.ensure(id), id); await p.evaluate(async ({ id, v, life }) => { await CT.settle(id); if (life) await CT.life(life); await V.set(v); await CT.settle(id); }, { id, v, life: v.life == null ? 2 : v.life });
        if (!small) { const d = await p.evaluate(() => V.shot(5)); fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(d.split(",")[1], "base64")); console.log(id, n, Date.now() - t, "ms"); }
        else { const k = await p.evaluate((n) => V.cost(n), +a6 || 5); save(id + "." + quality + "." + n, k); console.log(id, quality, n, JSON.stringify(k)); }
      } catch (e) { console.log(id, n, "FAILED", e.message.slice(0, 700)); }
    }
  }
  const u = [...new Set(errors)]; if (u.length) console.log("ERRORS", u.length, u.slice(0, 5).join("\n"));
  await b.close();
})();

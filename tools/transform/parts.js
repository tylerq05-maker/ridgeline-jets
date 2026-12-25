/* What does a view spend its drawing time on? Hides one group of meshes at a time and measures the rest (software renderer: relative only).
 * node tools/transform/parts.js URL quality VIEW [rounds]     VIEW: city:name (tools/world/city-views.json) | site:x,y,z,lookx,looky,lookz (life-kit site, local metres)
 * Groups: top-level group of the scene + material name or class. Only groups that are drawn in the view are listed. */
const { boot } = require("../world/lib.js"), fs = require("fs"), path = require("path"), CV = JSON.parse(fs.readFileSync(path.join(__dirname, "../world/city-views.json")));
(async () => {
  const [url, q, view, rounds] = process.argv.slice(2), [id, d] = view.split(":"), city = CV[id] && CV[id][d] ? CV[id][d] : null, { b, p } = await boot(url, { w: 640, h: 360, quality: q });
  try {
    console.log(view, q, "\n" + await p.evaluate(async ([id, d, city, rounds]) => {
      const LK = RJ.lifekit, cam = RJ.camera, nap = (t) => new Promise((r) => setTimeout(r, t)); let v = city;
      if (city) { const C = id === "nyc" ? RJ.nyc : id === "sf" ? RJ.sf : RJ.cities; id === "nyc" || id === "sf" ? C.ensure() : C.ensure(id); await V.set(Object.assign({ fov: 60, time: "afternoon" }, v)); for (let i = 0; i < 240 && !LK.sites.some((s) => s.id === "city-" + id && s.state === 2); i++) { RJ.atlas.update(0.05, cam); await nap(100); } for (let i = 0; i < 160; i++) { RJ.atlas.update(0.05, cam); await nap(12); } }
      else { const S = LK.sites.find((s) => s.id === id), a = d.split(",").map(Number); await LK.load(S); const P = S.world(a[0], a[1], a[2]), Q = S.world(a[3], a[4], a[5]); v = { x: P[0], y: P[1], z: P[2], yaw: Math.atan2(Q[0] - P[0], -(Q[2] - P[2])) / RJ.DEG, pitch: Math.atan2(Q[1] - P[1], Math.hypot(Q[0] - P[0], Q[2] - P[2])) / RJ.DEG, fov: 60, time: "afternoon" }; await V.set(v); for (let i = 0; i < 60; i++) RJ.atlas.update(0.05, cam); LK.update(0.25, cam); }
      V.frame(3); const G = new Map(); RJ.scene.traverseVisible((m) => { if (!(m.isMesh || m.isPoints || m.isLine)) return; let t = m; const up = []; while (t.parent && t.parent !== RJ.scene) { t = t.parent; if (t.name) up.push(t.name); } const mat = Array.isArray(m.material) ? m.material[0] : m.material, k = (up[up.length - 1] || t.name || "scene") + " | " + (up[0] && up.length > 1 ? up[0] + " | " : "") + (mat.name || mat.type) + (m.isInstancedMesh || m.geometry.isInstancedBufferGeometry ? " (copies)" : ""); if (!G.has(k)) G.set(k, []); G.get(k).push(m); });
      const L = [["(nothing hidden)", []], ...G.entries()], T = L.map(() => []), one = () => { V.fin(); const a = performance.now(); V.frame(1); V.fin(); return performance.now() - a; }, tri = (l) => Math.round(l.reduce((n, m) => { const g = m.geometry; return n + ((g.index ? g.index.count : g.attributes.position ? g.attributes.position.count : 0) / 3) * (m.isInstancedMesh ? m.count : 1); }, 0) / 1000);
      for (let r = 0; r < rounds; r++) for (let i = 0; i < L.length; i++) { const l = L[i][1], y = l.map((m) => m.layers.mask); l.forEach((m) => (m.layers.mask = 0)); T[i].push(one()); l.forEach((m, k) => (m.layers.mask = y[k])); }
      const med = T.map((t) => t.sort((a, b) => a - b)[Math.floor(t.length / 3)]), b0 = med[0]; return "whole frame " + b0.toFixed(0) + " ms\n" + L.map((l, i) => [b0 - med[i], l[0], l[1].length, tri(l[1])]).slice(1).sort((a, b) => b[0] - a[0]).slice(0, 22).map((r) => (r[0] / b0 * 100).toFixed(1).padStart(6) + " %  " + r[1] + "  meshes " + r[2] + "  k tris " + r[3]).join("\n");
    }, [id, d, city, +(rounds || 5)]));
  } finally { await b.close(); }
})();

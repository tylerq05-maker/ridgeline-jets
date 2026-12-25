/* Long flight: laps past every location (and the eight cities), then what is still held. Counts must stay level from the second lap on.
 * node tools/transform/laps.js URL quality laps [cities]     R128=<three.min.js>: on the old renderer */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js"), { PAGE } = require("../world/city.js");
(async () => {
  const [url, q, laps, cities] = process.argv.slice(2), { b, p, errors } = await boot(url, { w: 160, h: 90, quality: q, route: r128() });
  try {
    await p.evaluate(PAGE); const cdp = await p.context().newCDPSession(p);
    const stops = await p.evaluate((cities) => { const o = RJ.lifekit.sites.filter((s) => !/^(city|country)-/.test(s.id)).map((s) => [s.id, s.x + s.r * 0.4, (s.y || 0) + 250, s.z + s.r * 0.4, null]); if (cities) for (const c of ["nyc", "sf", "tokyo", "dubai", "hk", "rio", "chicago", "tampa"]) { const q = CT.centre(c); o.push([c, q.x, 600, q.z, c]); }
      const r = [o.shift()]; while (o.length) { const l = r[r.length - 1]; let k = 0, m = 1e18; o.forEach((s, i) => { const d = Math.hypot(s[1] - l[1], s[3] - l[3]); if (d < m) { m = d; k = i; } }); r.push(o.splice(k, 1)[0]); } return r; }, cities);
    const state = async (n) => { await cdp.send("HeapProfiler.collectGarbage"); const h = (await cdp.send("Runtime.getHeapUsage")), s = await p.evaluate(() => { const m = RJ.renderer.info.memory; return [m.geometries, m.textures, RJ.renderer.info.programs.length, RJ.lifekit.sites.filter((s) => s.state === 2).length]; }); console.log(n, "geometries", s[0], "textures", s[1], "programs", s[2], "places loaded", s[3], "script memory", Math.round(h.usedSize / 1e6), "MB + buffers", Math.round((h.backingStorageSize || 0) / 1e6), "MB"); };
    await state("start");
    for (let l = 1; l <= +laps; l++) {
      for (const s of stops) await p.evaluate(async ([id, x, y, z, city]) => { const g = Math.max(0, RJ.world.gen.height(x, z)), LK = RJ.lifekit; await V.set({ x, z, y: Math.max(y, g + 120), yaw: 45, pitch: -15, fov: 60 }); if (city) { await CT.ensure(city); await CT.settle(city); } await Promise.all(LK.sites.filter((S) => Math.hypot(S.x - x, S.z - z) - S.r < S.load).map((S) => LK.load(S))); for (let i = 0; i < 40; i++) { RJ.atlas.update(0.25, RJ.camera); if (i % 8 === 0) await new Promise((r) => setTimeout(r, 5)); } V.frame(1); }, s);
      await p.evaluate(async () => { for (let i = 0; i < 200; i++) { RJ.atlas.update(0.5, RJ.camera); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 5)); } V.frame(1); }); await state("lap " + l + " (" + stops.length + " stops)");
    }
  } finally { const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); console.log("errors", e.length, e.slice(0, 5).join("\n")); await b.close(); }
})();

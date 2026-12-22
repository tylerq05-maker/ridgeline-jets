/* node tools/world/samepos.js <urlA> <urlB> — proves two builds share one map: terrain heights and water levels on a
 * wide grid plus fine patches, the chunk collision heights, and every atlas landmark's position. */
const { boot } = require("./lib.js");
(async () => {
  const get = async (u) => { const { b, p } = await boot(u, { w: 320, h: 180, quality: "medium" }); try { return await p.evaluate(() => {
    const W = RJ.world, H = [], n = 220; let s = 12345; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const f = W.gen.fields((i - n / 2) * 1370, (j - n / 2) * 1370); H.push(f.h, f.wl > -1e8 ? f.wl : -1); }
    for (let i = 0; i < 40000; i++) H.push(W.gen.height((rnd() - 0.5) * 240000, (rnd() - 0.5) * 240000));
    for (const ch of [...W.chunks.values()].sort((a, b) => a.cx - b.cx || a.cz - b.cz)) if (Math.abs(ch.cx * W.CH - RJ.camera.position.x) < 1) H.push(...ch.heights);
    const seen = new Set(), A = [], walk = (o, path, d) => { if (!o || typeof o !== "object" || seen.has(o) || d > 5 || o.isObject3D || o.isBufferGeometry || o.isMaterial || o.isTexture || ArrayBuffer.isView(o)) return; seen.add(o); if (typeof o.x === "number" && typeof o.z === "number") A.push(path + ":" + [o.x, o.y, o.z, o.heading].map((v) => typeof v === "number" ? v.toFixed(3) : "-").join(",")); for (const k of Object.keys(o)) { try { walk(o[k], path + "." + k, d + 1); } catch (e) { /* getter */ } } };
    for (const l of RJ.atlas.list) A.push("atlas." + l.id + ":" + Object.keys(l).filter((k) => typeof l[k] === "number" && !/^(t|dist|mistT|smokeT)$/.test(k)).sort().map((k) => k + "=" + l[k].toFixed(3)).join(",") + "|" + (l.group ? l.group.position.toArray().map((v) => v.toFixed(3)).join(",") + "/" + l.group.rotation.y.toFixed(4) : "") + "|" + (l.pos ? [l.pos.x, l.pos.y, l.pos.z].map((v) => (+v).toFixed(3)).join(",") : ""));
    { let set = W.setSites, got = null; const ks = Object.keys(RJ.atlas.plan || {}); for (const k of ks) { const q = RJ.atlas.plan[k]; if (q && typeof q === "object") A.push("plan." + k + ":" + ["x", "y", "z", "heading", "hd", "r"].map((n) => typeof q[n] === "number" ? q[n].toFixed(3) : "-").join(",")); } }
    void (0);
    walk(RJ.atlas.home, "home", 0); walk(W.airbases, "airbases", 0); walk(W.gen.SITES || W.gen.sites || W.gen.airbases, "sites", 0);
    return { H, A }; }); } finally { await b.close(); } };
  const [a, b] = await Promise.all([get(process.argv[2]), get(process.argv[3])]);
  let mx = 0, bad = 0; for (let i = 0; i < Math.max(a.H.length, b.H.length); i++) { const d = Math.abs(a.H[i] - b.H[i]); if (!(d <= 1e-6)) bad++; if (d > mx) mx = d; }
  const B = new Set(b.A), AA = new Set(a.A), miss = a.A.filter((x) => !B.has(x)), add = b.A.filter((x) => !AA.has(x));
  console.log(JSON.stringify({ heights: [a.H.length, b.H.length], differing: bad, maxDiff: mx, landmarks: b.A.slice(0, 3), landmarkPoints: [a.A.length, b.A.length], onlyInA: miss.length, onlyInB: add.length, sampleA: miss.slice(0, 12), sampleB: add.slice(0, 12) }, null, 1));
})();

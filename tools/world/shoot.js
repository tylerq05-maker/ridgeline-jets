/* node tools/world/shoot.js <url> <outdir> <view,view,...|all> [quality] [cost] — stills (and frame cost) of the fixed viewpoints */
const fs = require("fs"), { boot } = require("./lib.js"), VIEWS = require("./views.js");
(async () => {
  const [, , url, out, list, quality, cost] = process.argv, only = cost === "only"; // "cost": image + timing, "only": timing alone
  fs.mkdirSync(out, { recursive: true });
  const smooth = quality === "smooth";
  // R128=<path to three r128 three.min.js>: serve the page the way browsers without import maps (and the Claude app) get it
  const route = process.env.R128 ? async (p) => {
    await p.route((u) => /\/(index\.html)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); let t = await res.text();
      t = t.replace(/<script type="importmap">[\s\S]*?<\/script>/, "").replace(/<script type="module"[^>]*><\/script>/, '<script src="/__r128.js"></script><script src="js/vendor/RGBELoader.js"></script>'); await r.fulfill({ response: res, body: t }); });
    await p.route("**/__r128.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") }));
  } : null;
  const { b, p, errors } = await boot(url, { route, quality: smooth ? "medium" : quality || "medium", smooth, w: +process.env.VW || 1280, h: +process.env.VH || 720 });
  const names = list === "all" ? Object.keys(VIEWS) : list.split(","), costs = {};
  for (const n of names) {
    const v = VIEWS[n]; if (!v) { console.log("no view", n); continue; }
    const t = Date.now();
    try {
      await p.evaluate((v) => V.set(v), v);
      if (!only) { const d = await p.evaluate(() => V.shot(6)); fs.writeFileSync(`${out}/${n}.jpg`, Buffer.from(d.split(",")[1], "base64")); }
      if (cost) costs[n] = await p.evaluate(() => V.cost(3)); // slow views: few samples
      if (cost) { const f = `${out}/cost-${quality || "medium"}.json`; let j = {}; try { j = JSON.parse(fs.readFileSync(f)); } catch (e) { /* first */ } j[n] = costs[n]; fs.writeFileSync(f, JSON.stringify(j, null, 1)); }
      console.log(n, Date.now() - t, "ms", cost ? JSON.stringify(costs[n]) : "");
    } catch (e) { console.log(n, "FAILED", e.message.slice(0, 600)); }
  }
  const u = [...new Set(errors)]; if (u.length) console.log("ERRORS", u.length, u.slice(0, 6).join("\n"));
  await b.close();
})();

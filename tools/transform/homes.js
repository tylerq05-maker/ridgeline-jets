/* Builds every home, farm, town and road of js/homes-data.js once, frees it again, and reports whatever went wrong.
 * node tools/transform/homes.js URL low|medium [from to]      R128=<three.min.js>: the page as the Claude app gets it. */
const { boot } = require("../world/lib.js"), { r128 } = require("./r128.js");
(async () => {
  const [url, q, a, z] = process.argv.slice(2), { b, p, errors } = await boot(url, { w: 160, h: 90, quality: q || "low", route: process.env.R128 ? r128() : undefined });
  try {
    const ids = (await p.evaluate(() => RJ.lifekit.sites.filter((s) => /^(home|road)-/.test(s.id)).map((s) => s.id))).slice(+a || 0, +z || 1e4); let bad = 0; const slow = [], big = [], first = [];
    await p.evaluate(() => { RJ.lifekit.breathe = async () => {}; }); // the pauses that keep the game smooth are not needed here
    for (const id of ids) {
      const r = await p.evaluate(async (id) => {
        const LK = RJ.lifekit, S = LK.sites.find((s) => s.id === id), f = S.build, w = console.warn, ce = console.error; let err = "";
        S.build = async (s) => { try { await f(s); } catch (e) { err += e.stack.slice(0, 500) + "\n"; throw e; } }; console.warn = console.error = (...x) => { err += x.map((v) => (v && v.stack) || String(v)).join(" ").slice(0, 400) + "\n"; };
        const t = performance.now(); await LK.load(S); const far = performance.now() - t; if (S.close) { await S.close(); if (!S.near) err += "no near version\n"; } const ms = performance.now() - t; let nan = 0, by = 0;
        S.group.traverse((m) => { const g = m.geometry; if (!g || !g.attributes.position) return; const P = g.attributes.position.array; for (let i = 0; i < P.length; i += 37) if (P[i] !== P[i]) nan++; for (const v of Object.values(g.attributes)) if (v.array) by += v.array.byteLength; if (m.isInstancedMesh) { const M = m.instanceMatrix.array; for (let i = 0; i < M.length; i += 5) if (M[i] !== M[i]) nan++; } });
        const state = S.state; try { LK.unload(S); } catch (e) { err += "unload: " + e.message; } S.build = f; console.warn = w; console.error = ce; return { id, state, ms, far, nan, by, err, title: S.title || "" };
      }, id);
      slow.push([Math.round(r.ms), r.id]); first.push([Math.round(r.far), r.id]); big.push([+(r.by / 1e6).toFixed(1), r.id, r.title]); if (r.state !== 2 || r.nan || r.err) { bad++; console.log("BAD", r.id, r.title, "state", r.state, "broken numbers", r.nan, r.err.slice(0, 600)); }
    }
    slow.sort((x, y) => y[0] - x[0]); first.sort((x, y) => y[0] - x[0]); big.sort((x, y) => y[0] - x[0]); console.log(q, "built", ids.length, "problems", bad, "| slowest ms", JSON.stringify(slow.slice(0, 5)), "| far version alone, middle and slowest ms", first[first.length >> 1][0], JSON.stringify(first.slice(0, 3)), "| largest MB", JSON.stringify(big.slice(0, 5)));
    const e = [...new Set(errors)].filter((x) => !/GL Driver|KHR|ERR_|404/.test(x)); if (e.length) console.log("PAGE ERRORS", e.slice(0, 6).join("\n").slice(0, 1500));
  } finally { await b.close(); }
})().catch((e) => { console.log("FAIL", e.message.slice(0, 700)); process.exit(1); });

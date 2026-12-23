/* Cities: does everything still work? For each city: builds without errors, the race gates stand in the open and can be flown
 * one after the other, roofs and bridges are solid where they are drawn, every event runs from start to end.
 *   node tools/world/citytest.js <url> <city,city…> [quality]      (R128=<three.min.js> for the older renderer: see city.js) */
const fs = require("fs"), { boot } = require("./lib.js");
const route = process.env.R128 ? async (p) => {
  await p.route((u) => /\/(index\.html)?$/.test(u.pathname), async (r) => { const res = await r.fetch(); let t = await res.text();
    t = t.replace(/<script type="importmap">[\s\S]*?<\/script>/, "").replace(/<script type="module"[^>]*><\/script>/, '<script src="/__r128.js"></script><script src="js/vendor/RGBELoader.js"></script>'); await r.fulfill({ response: res, body: t }); });
  await p.route("https://cdnjs.cloudflare.com/**/three.min.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") })); // the Claude app's page
  await p.route("**/__r128.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128, "utf8") })); } : null;
(async () => {
  const [, , url, list, quality] = process.argv; let bad = 0;
  const { b, p, errors } = await boot(url, { route, quality: quality || "medium", w: 320, h: 180 });
  for (const id of list.split(",")) {
    const r = await p.evaluate(async (id) => {
      const o = { id }, cam = RJ.camera, nap = (t) => new Promise((r) => setTimeout(r, t)), LK = RJ.lifekit, P = RJ.game.mode.player;
      const tick = (dt) => { LK.now; RJ.world.update(dt, cam, cam.position, new THREE.Vector3(0, 0, -200), 100); };
      const at = (x, y, z) => { cam.position.set(x, y, z); cam.updateMatrixWorld(); P.pos.copy(cam.position); };
      if (id === "nyc") RJ.nyc.ensure(); else if (id === "sf") RJ.sf.ensure(); else RJ.cities.ensure(id);
      for (let i = 0; i < 200 && !RJ.osm.cities[id]; i++) await nap(50);
      const C = RJ.osm.cities[id]; if (!C) return { id, error: "no street map" };
      // race gates
      const pts = RJ.modes.cityRoute(id), solid = (x, y, z) => RJ.atlas.solidAt({ x, y, z }) || y < RJ.world.ground(x, z); o.gates = pts.length; o.blockedGates = pts.map((q, i) => (solid(q.x, q.y, q.z) ? i : -1)).filter((i) => i >= 0);
      const legs = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], c = pts[i], L = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z), n = Math.ceil(L / 8); let h = 0; for (let k = 1; k < n; k++) if (solid(a.x + (c.x - a.x) * k / n, a.y + (c.y - a.y) * k / n, a.z + (c.z - a.z) * k / n)) h++; if (h) legs.push(i + ":" + h * 8 + "m"); } o.legsThroughBuildings = legs;
      // collisions follow the drawn buildings: a point under every tenth roof is solid, one just above is not
      if (!C.tiles.size) { at(pts[0].x, 300, pts[0].z); C.flush(cam, 4000); }
      let inn = 0, out = 0, N = 0; const T0 = [...C.tiles.values()]; for (const T of T0) for (let i = 0; i < T.B.length; i += 10) { const q = T.B[i]; if (q.mh || q.h < 6 || !C.inside(q.cx, q.cz)) continue; N++; if (RJ.world.ground(q.cx, q.cz) >= q.top - 2.5) inn++; if (RJ.world.ground(q.cx, q.cz) < q.top + 1.5) out++; } o.roofs = [N, inn, out];
      // events
      const c = C.block ? null : null; void c; o.events = {}; const nx = pts[0]; at(nx.x, 300, nx.z); for (let i = 0; i < 40; i++) { tick(0.05); await nap(1); }
      for (const S of LK.sites.filter((s) => s.C === C || (s.id || "").includes(id))) { if (S.id === "city-" + id) continue; at(S.x, S.y + 150, S.z + 200); await LK.preload(S.x, S.z); for (let i = 0; i < 10; i++) { tick(0.05); await nap(1); } const e = LK.events.find(S.id); if (!e) { o.events[S.id] = "MISSING (" + S.state + ")"; continue; }
        const ok = LK.events.trigger(S.id, true), ph = new Set(); let t = 0, mx = 0; for (; t < 1100 && (e.on || t < 1); t += 0.25) { const t0 = performance.now(); tick(0.25); mx = Math.max(mx, performance.now() - t0); ph.add(e.phase); } o.events[S.id] = (e.err ? "ERROR " + e.err : (e.on ? "STILL ON " : "done ") + [...ph].length + " phases " + Math.round(t) + " s, longest step " + Math.round(mx) + " ms"); }
      return o;
    }, id).catch((e) => ({ id, error: String(e).slice(0, 400) }));
    console.log(JSON.stringify(r, null, 1)); if (r.error) bad++;
  }
  if (list.includes("nyc")) {
    const d = await p.evaluate(async () => { const o = {}; try { await RJ.startGame("fight", { aircraft: "f22", match: "defendny", diff: "veteran", side: "coalition", arena: "nyc", time: "morning", weather: "scattered" }); for (let i = 0; i < 100 && RJ.state.mode !== "playing"; i++) await new Promise((r) => setTimeout(r, 200)); const m = RJ.game.mode; o.mode = m && m.constructor.name; o.state = RJ.state.mode; o.config = RJ.game.config.opts.mission; for (let i = 0; i < 300; i++) if (m.update) m.update(1 / 30); o.aircraft = Object.keys(m).filter((k) => Array.isArray(m[k]) && m[k].length).map((k) => k + ":" + m[k].length).join(" "); o.mission = m.mission && m.mission.id; o.state2 = RJ.state.mode; } catch (e) { o.error = String(e.stack).slice(0, 500); } return o; }); console.log("Defend New York", JSON.stringify(d));
  }
  console.log("errors", errors.length, errors.slice(0, 6)); await b.close(); process.exit(bad ? 1 : 0);
})();

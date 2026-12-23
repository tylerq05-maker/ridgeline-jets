/* Scripted, seeded fight moments for before / after comparisons of the combat effects (headless, software WebGL).
 * node tools/world/fight.js <url> <low|medium> cost  [moments]            cost of each moment as JSON
 * node tools/world/fight.js <url> <low|medium> first                       first shot / hit / kill against the second time
 * node tools/world/fight.js <url> <low|medium> shots <outDir> [moments] [time] [near|far] [t,t,t]   picture sequences
 * R128=<three.min.js> runs the Claude app's page on a local copy of its three.js.
 * "layers" is the screen area of all live particles divided by the screen: overdraw, the same on every machine.
 * Milliseconds are software-renderer times: compare them with each other only. */
const fs = require("fs"), { boot } = require("./lib.js");
(async () => {
  const [, , url, q, what, a1, a2, a3, a4, a5] = process.argv, shots = what === "shots";
  const route = process.env.R128 ? async (p) => { await p.route("https://cdnjs.cloudflare.com/**/three.min.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128) })); } : null;
  const { b, p, errors } = await boot(url, { route, quality: q, w: shots ? 800 : what === "first" ? 320 : 480, h: shots ? 450 : what === "first" ? 180 : 270, settings: { traffic: "off", airspace: "off", shake: true } });
  try {
    await p.evaluate(({ time, far }) => {
      RJ.airspace.on = false; const C = RJ.combat, R = RJ.renderer, cam = RJ.camera, W = RJ.world, pl = RJ.game.mode.player, V3 = (x, y, z) => new THREE.Vector3(x, y, z), real = Math.random;
      const seed = (s) => { Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
      const F = (window.F = { base: V3(0, 0, 0), far: !!far, log: [] });
      for (const ac of C.aircraft.slice()) if (ac !== pl) C.remove(ac);
      F.setup = async (site) => { const H = RJ.atlas.home.ab, ab = site ? RJ.airports.list.find((a) => a.id === site).ab : H, best = [ab.x, ab.z]; F.dx = ab.dx; F.dz = ab.dz; const gx = ab.x - ab.dz * 90, gz = ab.z + ab.dx * 90; F.gnd = V3(gx, W.ground(gx, gz), gz); // home, or the flat open ground beside a runway
        W.setEnvironment({ time: time || "noon", weather: "clear" }); RJ.scene.traverse((o) => { if (o.userData && o.userData.dims) o.visible = false; });
        cam.position.set(best[0], F.gnd.y + 1500, best[1]); cam.updateMatrixWorld(); for (let i = 0; i < 40; i++) { W.update(i < 3 ? 0.016 : 0.0001, cam, cam.position, V3(0, 0, -200), 1500); if (RJ.lighting) RJ.lighting.update(0.016); if (i > 6 && !W.pending.size && !W.ready.length) break; await new Promise((r) => setTimeout(r, 60)); } F.base.set(best[0], F.gnd.y + 1500, best[1]); };
      F.jet = (id, x, y, z, vel) => { const j = new RJ.Aircraft(id, { team: "red", livery: "aggressor", assist: true, callsign: "T" }); j.place(V3(F.base.x + x, F.base.y + y, F.base.z + z), 0, vel || 220); C.add(j); j.throttle = 0.7; return j; };
      F.clear = () => { for (const ac of C.aircraft.slice()) if (ac !== pl) C.remove(ac); C.missiles.forEach((m) => RJ.scene.remove(m.mesh)); C.missiles.length = 0; for (const b of C.bullets) b.life = 0; RJ.missileFx.clear(); RJ.fx.clear(); if (RJ.wreck) RJ.wreck.clear(); RJ.sonic.shocks.length = 0; RJ.fx.lightLevel = 0; RJ.fx.light.intensity = 0; pl.input.guns = false; pl.firing = false; };
      F.me = (x, y, z, vel) => { pl.place(V3(F.base.x + x, F.base.y + y, F.base.z + z), 0, vel || 220); pl.hp = pl.maxHp; pl.alive = true; pl.state = "flying"; pl.gunHeat = 0; pl.overheated = false; pl.missiles = 6; pl.mesh.visible = true; pl.throttle = 0.7; };
      F.look = (from, at, fov) => { cam.position.copy(from); cam.up.set(0, 1, 0); cam.lookAt(at); cam.fov = fov || 60; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); };
      F.step = (n) => { for (let i = 0; i < n; i++) { C.update(1 / 120); if (RJ.wreck) RJ.wreck.update(1 / 120); RJ.sonic.update(1 / 120, C.aircraft); } if (RJ.wreck) RJ.wreck.sync(); if (F.cam) F.cam(n / 120); cam.updateMatrixWorld(); RJ.fx.update(n / 120, cam, R); F.dirty = true; };
      F.draw = () => { // several steps can pass between drawn frames here (never in the game): send the particle buffers whole
        if (F.dirty) { F.dirty = false; for (const P of [RJ.fx.smokeP, RJ.fx.fireP]) for (const a of P.attrs) { if (a.clearUpdateRanges) a.clearUpdateRanges(); else { a.updateRange.offset = 0; a.updateRange.count = -1; } a.needsUpdate = true; } }
        RJ.post.fx.shocks = RJ.sonic.screenShocks(cam); RJ.post.render(RJ.scene, cam, null, W.grade, 0.0001, { world: true }); };
      F.parts = () => { const now = RJ.fx.time, ps = 1 / (2 * Math.tan(cam.fov * RJ.DEG / 2)), v = V3(0, 0, 0), o = { n: 0, layers: 0 }, asp = cam.aspect;
        for (const P of [RJ.fx.smokeP, RJ.fx.fireP]) for (let k = 0; k < P.max; k++) { const age = now - P.a[k * 4], life = P.a[k * 4 + 1]; if (age < 0 || age > life || P.a[k * 4] < -900) continue; o.n++;
          const d = P.e[k * 2 + 1], m = d > 0 ? (1 - Math.exp(-d * age)) / d : age; v.set(P.p[k * 3] + P.v[k * 3] * m, P.p[k * 3 + 1] + P.v[k * 3 + 1] * m + 0.5 * P.e[k * 2] * age * age, P.p[k * 3 + 2] + P.v[k * 3 + 2] * m).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.5) continue;
          const s = Math.min(((Math.abs(P.a[k * 4 + 2]) % 100) + (P.a[k * 4 + 3] - (Math.abs(P.a[k * 4 + 2]) % 100)) * Math.sqrt(age / life)) * ps / -v.z, 1024 / R.domElement.height), cx = v.x * ps / -v.z, cy = v.y * ps / -v.z, w = Math.min(cx + s / 2, asp / 2) - Math.max(cx - s / 2, -asp / 2), h = Math.min(cy + s / 2, 0.5) - Math.max(cy - s / 2, -0.5); if (w > 0 && h > 0) o.layers += w * h / asp; } return o; };
      F.cost = () => { cam.matrixWorldInverse.copy(cam.matrixWorld).invert(); const t = [], e = []; F.draw(); V.fin(); for (let i = 0; i < 3; i++) { const s = performance.now(); F.draw(); V.fin(); t.push(performance.now() - s); }
        const m = cam.layers.mask; cam.layers.set(RJ.LATE); for (let i = 0; i < 4; i++) { R.setRenderTarget(RJ.post.rtScene); const ac = R.autoClear; R.autoClear = false; const s = performance.now(); R.render(RJ.scene, cam); V.fin(); e.push(performance.now() - s); R.autoClear = ac; } cam.layers.mask = m; R.setRenderTarget(null);
        R.info.autoReset = false; R.info.reset(); F.draw(); const c = R.info.render.calls, tr = R.info.render.triangles; R.info.autoReset = true; const P = F.parts(); return { ms: Math.min(...t), fx: Math.min(...e), calls: c, tris: tr, parts: P.n, layers: +P.layers.toFixed(2) }; };
      const at = V3(0, 0, 0), K = (n, f) => F.far ? f : n;
      const follow = (o, dx, dy, dz, frac) => { F.o = o; const v = o.vel.clone().multiplyScalar(frac), c = o.pos.clone(); let live = true; F.cam = (dt) => { if (o.alive) { c.copy(o.pos); v.copy(o.vel).multiplyScalar(frac); } else c.addScaledVector(v, dt); F.look(at.copy(c).add(V3(dx, dy, dz)), c); }; };
      F.M = {
        gun: { ts: [0.35, 0.7, 1.2], go() { F.me(0, 0, 260); const j = F.jet("su57", 0, 0, 0); j.hp = j.maxHp = 900; follow(j, K(-28, -120), K(10, 30), K(34, 160), 1); pl.input.guns = true; }, hit: () => pl.stats.hits > 0 },
        gunkill: { ts: [0.1, 0.4, 1, 2.2], go() { F.me(0, 0, 260); const j = F.jet("f16", 0, 0, 0); follow(j, K(-70, -500), K(18, 60), K(90, 700), 0.35); }, fire: (j) => j.destroy(pl, "gun") },
        missile: { ts: [0.07, 0.3, 0.8, 1.8, 3.5], go() { F.me(300, 0, 900, 260); const j = F.jet("su57", 0, 0, 0); j.hp = 40; follow(j, K(-110, -900), K(25, 80), K(130, 1100), 0.35); C.launchMissile(pl, j); }, hit: (j) => !j.alive },
        near: { ts: [0.07, 0.3, 0.9], go() { F.me(300, 0, 900, 260); const j = F.jet("su57", 0, 0, 0); j.hp = j.maxHp = 400; follow(j, K(-70, -400), K(18, 60), K(80, 500), 1); }, fire(j) { const m = { pos: j.pos.clone().add(V3(14, 9, 10)), vel: V3(-300, -180, -700), type: "radar", boom: 1, mesh: null }; RJ.missileFx.impact(m, null); RJ.emit("explosion", { pos: m.pos.clone(), big: 0.6 }); j.damage(30, pl, "missile"); } },
        triple: { ts: [0.07, 0.3, 0.8, 1.8, 3.5], go() { F.me(0, 200, 900); const js = [F.jet("su57", 0, 0, 0), F.jet("f16", 55, 12, -30), F.jet("mig29" in RJ.AIRCRAFT ? "mig29" : "f15c", -60, -8, -45)]; follow(js[0], 0, 22, 150, 0.35); F.js = js; }, fire() { for (const j of F.js) { const m = { pos: j.pos.clone(), vel: V3(0, 0, -800), type: "radar", boom: 1 }; RJ.missileFx.impact(m, j); j.damage(1e4, pl, "missile"); } } },
        ground: { ts: [0.07, 0.35, 0.9, 2, 4.5], go() { F.me(0, 0, 900); const j = F.jet("su57", 0, 0, 0); j.pos.set(F.gnd.x, F.gnd.y + 2, F.gnd.z); j.vel.set(0, -90, -160); F.cam = () => F.look(V3(F.gnd.x + F.dx * K(180, 1200), F.gnd.y + K(60, 180), F.gnd.z + F.dz * K(180, 1200)), at.copy(F.gnd).add(V3(0, K(18, 50), 0))); }, fire: (j) => { j.alive = false; j.finalBlast("terrain"); } },
        water: { ts: [0.1, 0.5, 1.2, 2.5], async go() { if (!F.sea) { const r = W.findRegion("ocean"); F.sea = V3(r.x, 0, r.z); F.b0 = F.base.clone(); await V.set({ x: r.x, z: r.z, y: 300, time: time || "noon", weather: "clear" }); pl.mesh.visible = true; } F.me(0, 0, 900); const j = F.jet("su57", 0, 0, 0); j.pos.set(F.sea.x, 1, F.sea.z); F.cam = () => F.look(V3(F.sea.x + 130, 30, F.sea.z + 130), at.copy(F.sea).setY(22)); }, fire: (j) => { j.alive = false; j.finalBlast("water"); } },
        damage: { ts: [0.6, 1.4, 2.4], go() { F.me(0, 0, 1900); const j = F.jet("f16", 0, 0, 0); j.maxHp = j.hp = 100; follow(j, K(-30, -120), K(8, 30), K(-14, -40), 1); F.js = [j]; }, each(t) { const j = F.js[0]; const w = t < 0.7 ? 75 : t < 1.5 ? 45 : 14; if (j.hp > w) j.damage(j.hp - w, pl, "gun"); } },
        fall: { ts: [0.5, 1.2, 2.2, 3.5], go() { F.me(0, 0, 1900); const j = F.jet("su57", 0, 0, 0); F.cam = () => F.look(at.copy(j.pos).add(V3(-60, 25, 70)), j.pos); }, fire: (j) => j.destroy(pl, "gun") }
      };
      F.start = async (k) => { F.clear(); seed(7); const m = F.M[k]; pl.stats.hits = 0; await m.go(); F.step(1); for (let i = 0; i < 12; i++) { F.step(4); if (i % 4 === 3) F.draw(); } F.t = 0; if (m.fire) { m.fire(F.o || C.aircraft[C.aircraft.length - 1]); F.step(1); F.draw(); } else if (m.hit) for (let i = 0; i < 400 && !m.hit(F.o); i++) F.step(1); };
      F.to = (k, t) => { const m = F.M[k]; let js = 0; while (F.t < t - 1e-4) { if (m.each) m.each(F.t); const n = Math.min(4, Math.max(1, Math.round((t - F.t) * 120))), s = performance.now(); F.step(n); js = Math.max(js, performance.now() - s); F.t += n / 120; } return js; };
      F.end = () => { Math.random = real; F.o = null; };
    }, { time: shots ? a3 : null, far: shots && a4 === "far" });
        const names = (shots ? a2 : a1), list = names ? names.split(",") : ["gun", "missile", "triple", "ground"];
    await p.evaluate((s) => F.setup(s), list.join() === "ground" ? "ironwood" : "");
    if (what === "first") {
      await p.evaluate(() => { RJ.clouds.active = () => false; });
      // the very first burst, missile, hit and kill of the flight, frame by frame, then all of it again
      console.log(JSON.stringify(await p.evaluate(async () => {
        const C = RJ.combat, pl = RJ.game.mode.player, R = RJ.renderer, out = {};
        for (const o of RJ.scene.children) { let t = 0; o.traverse((m) => { if (m.isMesh && m.geometry && m.geometry.attributes.position) t += m.geometry.attributes.position.count; }); if (t > 5000 && !(o.userData && o.userData.dims)) o.visible = false; } /* only the effects are of interest: no landscape */ F.cam = null; F.clear(); F.me(0, 0, 260);
        const run = async (tag) => { const j = F.jet("su57", 0, 0, 0); j.hp = j.maxHp = 60; F.cam = () => F.look(pl.pos.clone().add(new THREE.Vector3(6, 6, 26)), j.pos); const fr = (n) => { const l = []; for (let i = 0; i < n; i++) { const a = performance.now(); F.step(4); F.draw(); V.fin(); l.push(performance.now() - a); } return l; };
          const stat = (k, l) => { const s = l.slice().sort((a, b) => a - b); out[tag + "." + k] = { worst: Math.round(s[s.length - 1]), mid: Math.round(s[s.length >> 1]), prog: R.info.programs.length, tex: R.info.memory.textures, geo: R.info.memory.geometries }; };
          stat("settle", fr(6)); j.hp = 1e4; pl.input.guns = true; stat("gun+hits", fr(8)); pl.input.guns = false; stat("launch", (C.launchMissile(pl, j), fr(9))); const kill = () => { const m = { pos: j.pos.clone().add(new THREE.Vector3(0, 2, 6)), vel: new THREE.Vector3(0, 0, -800), type: "radar", boom: 1 }; RJ.missileFx.impact(m, j); j.damage(1e5, pl, "missile"); };
          stat("kill", (kill(), fr(9))); stat("fall", fr(6)); j.pos.set(F.gnd.x, F.gnd.y + 2, F.gnd.z); F.cam = () => F.look(F.gnd.clone().add(new THREE.Vector3(120, 60, 120)), F.gnd); fr(2); stat("crash", (j.state === "falling" && j.finalBlast("terrain"), fr(7))); F.clear(); F.me(0, 0, 260); };
        await run("1"); await run("2"); return out; })));
    } else if (what === "eval") { // run a snippet file in the page after the set-up (for debugging)
      console.log(JSON.stringify(await p.evaluate(fs.readFileSync(a1, "utf8"))));
    } else if (what === "cost") {
      const o = {}; for (const k of list) { await p.evaluate((k) => F.start(k), k); const ts = await p.evaluate((k) => F.M[k].ts, k); for (const t of ts) o[k + "@" + t] = await p.evaluate(([k, t]) => { const js = F.to(k, t); return Object.assign(F.cost(), { js: +js.toFixed(1) }); }, [k, t]); await p.evaluate(() => F.end()); }
      for (const k in o) { o[k].ms = Math.round(o[k].ms); o[k].fx = +o[k].fx.toFixed(1); } console.log(JSON.stringify(o));
    } else if (shots) {
      fs.mkdirSync(a1, { recursive: true });
      for (const k of list) { await p.evaluate((k) => F.start(k), k); const ts = a5 ? a5.split(",").map(Number) : await p.evaluate((k) => F.M[k].ts, k); for (const t of ts) { const d = await p.evaluate(([k, t]) => { F.to(k, t); F.draw(); F.draw(); return document.getElementById("gl").toDataURL("image/jpeg", 0.9); }, [k, t]); fs.writeFileSync(`${a1}/${k}-${a3 || "noon"}-${a4 || "near"}-${q}-${t}.jpg`, Buffer.from(d.split(",")[1], "base64")); } await p.evaluate(() => F.end()); }
    }
    if (errors.length) console.log("errors", errors.length, [...new Set(errors)].slice(0, 4).join("\n"));
  } finally { await b.close(); }
})().catch((e) => { console.error(String(e).slice(0, 1500)); process.exit(1); });

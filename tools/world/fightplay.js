/* Real-loop play test of the combat effects: starts a mode, lets the game run, shoots jets down, then checks for errors,
 * memory growth, shake that does not settle, effects left behind after a restart, and a replay.
 * node tools/world/fightplay.js <url> <low|medium> <fight|free|squad|combatsim|beast> [rounds]   (R128=<three.min.js> as in fight.js) */
const fs = require("fs"), { chromium } = require("playwright");
(async () => {
  const [, , url, q, kind, rounds] = process.argv;
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 256, height: 144 } }), errors = [];
  p.on("pageerror", (e) => errors.push(String(e.stack || e).slice(0, 300))); p.on("console", (m) => { if (/^beast probe/.test(m.text())) console.log(m.text()); if (m.type() === "error" && !/net::|GL Driver/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  if (process.env.R128) await p.route("https://cdnjs.cloudflare.com/**/three.min.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128) }));
  await p.addInitScript((q) => { try { localStorage.setItem("rj3-settings", JSON.stringify({ gfxV: 4, keysV2: true, quality: q, smooth: false, gfxAuto: false, dynRes: false, muted: true, compOn: false, traffic: "off", shake: true })); } catch (e) { /* no storage */ } }, q);
  await p.goto(url + "?nointro", { waitUntil: "load", timeout: 100000 });
  await p.waitForFunction(() => window.RJ && RJ.state && RJ.state.mode === "menu", null, { timeout: 100000 });
  const O = { fight: ["fight", { aircraft: "f22", match: "duel", diff: "veteran", arena: "mountains", time: "golden", side: "coalition" }], free: ["free", { aircraft: "f22", activity: "roam", region: "mountains", time: "noon", weather: "clear", start: "air" }], combatsim: ["combatsim", { a: "f22", b: "f15c", colA: "blue", colB: "red", skillA: "ace", skillB: "ace", field: "mountains", dist: "close", alt: "medium", style: "mixed", time: "golden" }], beast: ["beast", { aircraft: "f22", beast: "cinderhound" }] }; O.squad = O.free;
  const go = async () => { p.evaluate(([k, o]) => { RJ.startGame(k, o); }, O[kind]).catch(() => {}); await p.waitForTimeout(500); await p.waitForFunction(() => RJ.state.mode === "playing" || RJ.state.mode === "menu", null, { timeout: 100000 }); };
  await go();
  await p.evaluate(() => {
    const live = (P) => { let n = 0; for (let k = 0; k < P.max; k++) { const a = RJ.fx.time - P.a[k * 4]; if (a < P.a[k * 4 + 1]) n++; } return n; };
    window.S = () => { const o = { smoke: live(RJ.fx.smokeP), fire: live(RJ.fx.fireP), rib: 0, deb: 0 }, I = RJ.renderer.info; RJ.scene.traverse((m) => { if (m.name === "rjRibbon" && m.visible) o.rib++; if (m.isInstancedMesh && m.visible && m.instanceColor && m.instanceMatrix.count === 44) o.deb += m.count; }); return Object.assign(o, { geo: I.memory.geometries, tex: I.memory.textures, prog: I.programs.length, ac: RJ.combat.aircraft.length, big: RJ.camera.shake || 0, frame: RJ.fx.frame }); };
    window.near = (id, z) => { const pl = RJ.game.mode.player || RJ.combat.aircraft[0], j = new RJ.Aircraft(id || "su57", { team: "zz", livery: "aggressor", assist: true, callsign: "T" }); j.place(pl.pos.clone().add(new THREE.Vector3(20, 10, z || -160)), 0, 200); RJ.combat.add(j); return j; };
    window.bang = (how) => { const pl = RJ.game.mode.player || RJ.combat.aircraft[0], j = near(), m = { pos: j.pos.clone().add(new THREE.Vector3(0, 2, how === "near" ? 25 : 6)), vel: new THREE.Vector3(0, 0, -800), type: "radar", boom: 1 }; RJ.missileFx.impact(m, j); j.damage(40, pl, "gun"); if (how !== "near") j.damage(1e5, pl, how === "gun" ? "gun" : "missile"); if (how === "crash" && j.state === "falling") j.finalBlast("terrain"); return j; };
  });
  const frames = async (n) => { const f = await p.evaluate(() => RJ.fx.frame); await p.waitForFunction((t) => RJ.fx.frame >= t || RJ.state.mode !== "playing", f + n, { timeout: 60000 }); };
  const say = async (t) => console.log(t.padEnd(10), JSON.stringify(await p.evaluate(() => Object.assign({ mode: RJ.state.mode }, S()))));
  await frames(5); if (kind === "squad") await p.evaluate(() => RJ.squad.summon(["f16", "f35"]));
  await say("start");
  for (let r = 0; r < (+rounds || 4); r++) { await p.evaluate(() => { bang("near"); bang("gun"); bang("missile"); bang("crash"); }); await frames(6); await p.evaluate(() => { for (const a of RJ.combat.aircraft.slice()) if (a.team === "zz" && a.state === "dead") RJ.combat.remove(a); }); await say("round" + (r + 1)); }
  if (kind === "beast") { // the guns against the beast itself
    await p.evaluate(() => { const pl = RJ.game.mode.player, w = RJ.combat.aircraft.find((a) => a.beastPart); if (!w) return console.error("no beast part found"); pl.place(w.pos.clone().add(new THREE.Vector3(0, w.radius + 700, 0)), 0, 150); pl.input.guns = true; window.H0 = pl.stats.hits; const W0 = JSON.stringify([w.alive, w.team, pl.team, w.radius | 0, pl.alive, pl.overheated, !!pl.spec.gun, pl.spec.gun && !!pl.spec.gun.turret, RJ.combat.bullets.length]); for (let i = 0; i < 150; i++) { pl.pos.copy(w.pos).add(new THREE.Vector3(0, w.radius + 700, 0)); pl.hp = pl.maxHp; pl.q.identity(); pl.vel.set(0, 0, -150); pl.input.guns = true; pl.overheated = false; pl.gunHeat = 0; RJ.combat.fireGun(pl, 1 / 120, new THREE.Vector3(0, -1, 0)); RJ.combat.update(1 / 120); } console.log("beast probe", pl.alive, W0, pl.gunHeat, RJ.combat.bullets.filter((b) => b.life > 0).length); });
    console.log("beast hits", await p.evaluate(() => { const pl = RJ.game.mode.player; return [pl.stats.hits - H0, pl.stats.shots, RJ.combat.aircraft.filter((a) => a.beastPart).length].join(); })); await say("beast gun"); await p.evaluate(() => { const w = RJ.combat.aircraft.find((a) => a.beastPart); RJ.missileFx.impact({ pos: w.pos.clone().add(new THREE.Vector3(0, 0, w.radius)), vel: new THREE.Vector3(0, 0, -800), type: "radar", boom: 1, target: w }, w); }); await frames(5); await say("beast msl");
  }
  if (kind !== "beast" && kind !== "combatsim") { for (let i = 0; i < 30 && !(await p.evaluate(() => RJ.replay.available())); i++) { await p.waitForTimeout(700); if (i === 8) await p.evaluate(() => bang("missile")); } const ok = await p.evaluate(() => RJ.replay.start("playing")); await p.waitForTimeout(4000); console.log("replay", ok, await p.evaluate(() => JSON.stringify([RJ.replay.active(), RJ.state.mode]))); await p.evaluate(() => RJ.replay.exit()); await p.waitForTimeout(800); }
  await go(); await say("restarted");
  await p.evaluate(() => RJ.quitToMenu()); await p.waitForTimeout(2500); await say("menu");
  console.log(kind, "errors", errors.length, JSON.stringify([...new Set(errors)].slice(0, 5))); await b.close();
})().catch((e) => { console.error("FAILED", String(e).slice(0, 600)); process.exit(1); });

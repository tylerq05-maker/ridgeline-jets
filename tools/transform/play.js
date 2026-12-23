/* Real-play test of location events: the game loop runs, the keys are pressed for real.
 * node tools/transform/play.js http://127.0.0.1:9461/index.html outDir dam=dam-release lighthouse=mayday lake=festival bridge=canyon-leap
 * For each event: put the jet near, wait for the panel, press ' (start) and \ (watch), take pictures, press \ again. */
const { chromium } = require("playwright"), fs = require("fs");
(async () => {
  const [url, out, ...ids] = process.argv.slice(2); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } }), errors = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200))); p.on("console", (m) => { if (/failed|Error/i.test(m.text()) && !/GL Driver|KHR/.test(m.text())) errors.push(m.text().slice(0, 200)); });
  await p.addInitScript(() => { try { localStorage.setItem("rj3-settings", JSON.stringify({ gfxV: 4, keysV2: true, quality: "low", smooth: false, gfxAuto: false, dynRes: false, muted: true, compOn: false })); } catch (e) { /* no storage */ } });
  await p.goto(url + "?nointro", { waitUntil: "load", timeout: 300000 });
  await p.waitForFunction(() => window.RJ && RJ.state && RJ.state.mode === "menu", null, { timeout: 300000 });
  await p.evaluate((start) => RJ.startGame("free", { aircraft: "f22", activity: "roam", region: "mountains", time: "morning", weather: "clear", start }), process.env.START || "air");
  await p.waitForFunction(() => RJ.state.mode === "playing", null, { timeout: 300000 });
  const q = (id) => p.evaluate((id) => { const L = RJ.lifekit, e = L.events.find(id); if (!e) return { site: 0 }; const u = document.getElementById("lk-ui"), pl = RJ.game.mode.player; return { site: e.S.state, i: e.i, phase: e.phase, t: +(e.T || 0).toFixed(1), panel: u && u.classList.contains("on") ? u.innerText.replace(/\s+/g, " ") : "", watching: !!L.events.watching, alive: pl.alive, state: pl.state, y: Math.round(pl.pos.y), ground: Math.round(RJ.world.ground(pl.pos.x, pl.pos.z)), dist: Math.round(Math.hypot(pl.pos.x - e.S.x, pl.pos.z - e.S.z)) }; }, id);
  for (const pair of ids) {
    const [site, id] = pair.split("="); await p.evaluate((id) => { const S = RJ.lifekit.sites.find((s) => s.id === id), pl = RJ.game.mode.player; pl.pos.set(S.x + 1500, S.y + 1300, S.z + 900); pl.vel.set(-140, 0, -60); }, site);
    let a = {}; for (let i = 0; i < 60; i++) { a = await q(id); if (a.site === 2 && a.panel && !/Loading/.test(a.panel)) break; await p.waitForTimeout(1500); } console.log(id, "ready", JSON.stringify(a)); await p.keyboard.press("'", { delay: 700 }); await p.waitForTimeout(1200); const c = await q(id); await p.keyboard.press("\\", { delay: 700 }); await p.waitForTimeout(6000); const d = await q(id); await p.screenshot({ path: `${out}/${id}.png` });
    await p.keyboard.press("\\", { delay: 700 }); await p.waitForTimeout(1200); const e = await q(id); await p.evaluate((id) => { const L = RJ.lifekit; L.events.stop(L.events.find(id)); }, id); console.log(JSON.stringify({ id, started: c, watching: d, back: e }));
  }
  console.log("errors", JSON.stringify(errors.slice(0, 6))); await b.close();
})();

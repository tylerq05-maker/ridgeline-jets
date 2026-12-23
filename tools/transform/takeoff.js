/* Freezes during a real take-off: the game loop runs, full throttle, up and away; every frame is timed.
 *   node tools/transform/takeoff.js http://127.0.0.1:9461/index.html medium 60
 * Small picture and software renderer: the numbers only compare two versions on the same computer, they are not real frame rates. */
const { chromium } = require("playwright");
(async () => {
  const [url, quality, secs] = process.argv.slice(2), b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] }), p = await b.newPage({ viewport: { width: 256, height: 144 } }), errors = [];
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript((q) => { try { localStorage.setItem("rj3-settings", JSON.stringify({ gfxV: 4, keysV2: true, quality: q, smooth: false, gfxAuto: false, dynRes: false, muted: true, compOn: false })); } catch (e) { /* none */ } }, quality || "medium");
  await p.goto(url + "?nointro", { waitUntil: "load", timeout: 300000 }); await p.waitForFunction(() => window.RJ && RJ.state && RJ.state.mode === "menu", null, { timeout: 300000 });
  const t0 = Date.now(); await p.evaluate(() => RJ.startGame("free", { aircraft: "f22", activity: "roam", region: "mountains", time: "morning", weather: "scattered", start: "runway" })); await p.waitForFunction(() => RJ.state.mode === "playing", null, { timeout: 300000 }); const load = Date.now() - t0;
  const r = await p.evaluate((S) => new Promise((ok) => {
    const F = [], pl = RJ.game.mode.player, up = pl.update.bind(pl); pl.update = function (dt) { const i = pl.input; i.thrAbs = 1; i.ab = true; i.roll = RJ.clamp(-pl.bank * 2, -1, 1); i.pitch = pl.state === "ground" ? (pl.speed > pl.spec.flight.vstall * 1.12 ? 1 : 0) : RJ.clamp((0.3 - pl.fwd.y) * 4, -0.5, 0.6); return up(dt); };
    let last = performance.now(); const t1 = last, f = () => { const n = performance.now(); F.push([n - last, Math.round(pl.speed), Math.round(pl.agl || 0), RJ.renderer.info.programs.length]); last = n; if (n - t1 < S * 1000) requestAnimationFrame(f); else ok({ F, state: pl.state, alive: pl.alive }); }; requestAnimationFrame(f); }), +secs || 60);
  const T = r.F.slice(1).map((x) => x[0]), s = [...T].sort((a, c) => a - c), med = s[s.length >> 1]; console.log(JSON.stringify({ load, frames: T.length, median: Math.round(med), p95: Math.round(s[Math.floor(s.length * 0.95)]), max: Math.round(s[s.length - 1]), over2x: T.filter((x) => x > med * 2).length, worst: r.F.map((x, i) => [i, Math.round(x[0]), ...x.slice(1)]).slice(1).sort((a, c) => c[1] - a[1]).slice(0, 6), programs: [r.F[1][3], r.F[r.F.length - 1][3]], end: r.F[r.F.length - 1].slice(1), state: r.state, alive: r.alive, errors })); await b.close();
})();

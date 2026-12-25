/* Does a location really make sound? Plays the game unmuted and measures the kit's own channel (nobody has to listen).
 * node tools/transform/sound.js http://127.0.0.1:9461/index.html dam=dam-release lighthouse=mayday lake=festival bridge=canyon-leap
 * Per location: loudness (dB, -100 = silence) with the ear at the place by day, during the event, 4 km away, and left/right with
 * the nearest strong source on the left and then on the right; plus the names of all sounds heard. */
const { chromium } = require("playwright");
(async () => {
  const [url, ...ids] = process.argv.slice(2), errors = [];
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--autoplay-policy=no-user-gesture-required"] }), p = await b.newPage({ viewport: { width: 320, height: 180 } });
  p.on("pageerror", (e) => errors.push(String(e).slice(0, 200)));
  await p.addInitScript(() => { try { localStorage.setItem("rj3-settings", JSON.stringify({ gfxV: 4, keysV2: true, quality: "low", smooth: false, gfxAuto: false, dynRes: false, muted: false, compOn: false })); } catch (e) { /* no storage */ } });
  await p.goto(url + "?nointro", { waitUntil: "load", timeout: 300000 }); await p.waitForFunction(() => window.RJ && RJ.state && RJ.state.mode === "menu", null, { timeout: 300000 });
  await p.evaluate((start) => RJ.startGame("free", { aircraft: "f22", activity: "roam", region: "mountains", time: "morning", weather: "clear", start }), process.env.START || "air"); await p.waitForFunction(() => RJ.state.mode === "playing", null, { timeout: 300000 });
  await p.evaluate(() => {
    const A = RJ.audio, Z = RJ.lifekit.sound; A.init(); const c = A.ctx, t = c.createGain(), sp = c.createChannelSplitter(2), an = [c.createAnalyser(), c.createAnalyser()]; t.channelCount = 2; t.channelCountMode = "explicit";
    t.connect(A.envBus); t.connect(sp); an.forEach((a, i) => { a.fftSize = 32768; sp.connect(a, i); }); A.envBus = t;
    const ear = { position: new THREE.Vector3(), matrixWorld: new THREE.Matrix4() }, up = Z.update, pl = Z.play, T = (window.T = { ear, S: null, heard: {}, once: {} });
    Z.update = (dt) => { up(dt, ear); for (const s of Z.list) T.heard[s.kind] = 1; }; Z.play = function (S, k) { T.once[k] = 1; return pl.apply(this, arguments); };
    setInterval(() => { if (T.S && RJ.game.mode.player) { const q = RJ.game.mode.player; q.pos.set(T.S.x + 900, T.S.y + 1100, T.S.z + 700); q.vel.set(-120, 0, 0); q.hp = 100; } }, 30);
    T.at = (x, y, z, turn) => { ear.matrixWorld.makeRotationY(turn || 0); ear.position.set(x, y, z); };
    T.db = async (secs) => { const s = [0, 0], d = new Float32Array(32768); let n = 0; for (let i = 0; i < secs / 0.7; i++) { await new Promise((r) => setTimeout(r, 700)); an.forEach((a, k) => { a.getFloatTimeDomainData(d); let e = 0; for (const v of d) e += v * v; s[k] += e / d.length; }); n++; } return s.map((e) => Math.round(10 * Math.log10(e / n + 1e-10))); };
  });
  for (const pair of ids) {
    const [site, ev] = pair.split("="), city = (/^(?:city-|fire-|concert-)?(nyc|sf|tokyo|dubai|hk|rio|chicago|tampa)(?:-|$)/.exec(site) || [])[1];
    if (city) await p.evaluate(async (id) => { const C = id === "nyc" ? RJ.nyc : id === "sf" ? RJ.sf : RJ.cities; id === "nyc" || id === "sf" ? C.ensure() : C.ensure(id); for (let i = 0; i < 240 && !RJ.lifekit.sites.some((s) => s.id === "city-" + id); i++) await new Promise((r) => setTimeout(r, 500)); }, city);
    if (ev === "street") { // the ear on the pavement of a city (view "street" of tools/world/city-views.json), 100 m and 500 m up, 4 km out
      const w = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../world/city-views.json")))[city].street;
      console.log(JSON.stringify(await p.evaluate(async ([w, city]) => {
        const Z = RJ.lifekit.sound, wait = (ms) => new Promise((r) => setTimeout(r, ms)), S = RJ.lifekit.sites.find((s) => s.id === "city-" + city), r = { city }, put = (up) => { T.S = { x: w.x - 900, y: w.y + up - 1100, z: w.z - 700 }; };
        put(70); for (let i = 0; i < 120 && !(S.on && S.state === 2 && S.city.cars.some((m) => m.car.g)); i++) await wait(1000); T.heard = {}; T.once = {}; T.at(w.x, w.y, w.z); await wait(15000);
        r.cars = S.city.cars.filter((m) => m.car.g).length; r.people = S.city.peds.filter((q) => q.w.g).length; S.city.snd.toot = 0; S.city.snd.siren = 0; r.street = await T.db(12); r.heard = Object.keys(T.heard); r.single = Object.keys(T.once); r.voices = Z.voices.filter((v) => v.s).length;
        T.heard = {}; T.at(w.x, w.y + 100, w.z); put(100); await wait(9000); r.up100 = await T.db(5); r.heard100 = Object.keys(T.heard); put(500); T.at(w.x, w.y + 500, w.z); await wait(9000); r.up500 = await T.db(5); T.S = null; put(500); T.at(w.x, w.y + 500, w.z + 30000); await wait(9000); r.far30km = await T.db(4); return r;
      }, [w, city]))); continue;
    }
    const o = await p.evaluate(async ([site, ev]) => {
      const L = RJ.lifekit, Z = L.sound, S = L.sites.find((s) => s.id === site), W = (s) => { const v = new THREE.Vector3(); S.world(s.x, s.y, s.z, v); return v; }, wait = (ms) => new Promise((r) => setTimeout(r, ms)), r = { site, state: RJ.audio.ctx.state };
      T.S = S; T.heard = {}; T.once = {}; for (let i = 0; i < 90 && !(S.on && S.state === 2); i++) await wait(1000);
      const s = S.sounds.filter((q) => !q.level && !q.m).sort((a, b) => b.vol * b.r - a.vol * a.r)[0] || S.sounds[0], v = W(s); T.at(v.x, v.y + 25, v.z + 30); await wait(9000);
      r.sources = S.sounds.length; r.day = await T.db(5); r.heard = Object.keys(T.heard);
      T.at(v.x + s.r * 0.9, v.y, v.z, 0); await wait(2500); r.left = await T.db(3); T.at(v.x + s.r * 0.9, v.y, v.z, Math.PI); await wait(2500); r.right = await T.db(3);
      T.at(v.x + 4000, v.y + 300, v.z); await wait(2500); r.far4km = await T.db(3);
      if (!L.events.find(ev)) return r; // a place without an event
      T.at(v.x, v.y + 25, v.z + 30); T.heard = {}; T.once = {}; r.started = L.events.trigger(ev, true); const e = L.events.find(ev), t0 = performance.now(); r.event = [];
      while (e.on && performance.now() - t0 < 100000) { const q = await T.db(4); r.event.push(Math.max(q[0], q[1])); } r.ran = Math.round(e.T); if (e.on) L.events.stop(e); r.inEvent = Object.keys(T.heard); r.single = Object.keys(T.once); return r;
    }, [site, ev]); console.log(JSON.stringify(o));
  }
  console.log("errors", JSON.stringify(errors.slice(0, 6))); await b.close();
})();

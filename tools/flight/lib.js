/* Headless test helpers: boots the game in Chromium (software GL) and starts a flight.
 *   python3 -m http.server 9461   (in the folder to test), then node tools/flight/<script>.js [url] */
const { chromium } = require("playwright");
exports.boot = async function (url, o = {}) {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] });
  const p = await b.newPage({ viewport: o.viewport || { width: 1280, height: 720 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push("pageerror: " + e.message + " " + String(e.stack || "").split("\n").slice(1, 3).join(" | ")));
  p.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|net::/.test(m.text())) errors.push("console: " + m.text().slice(0, 400)); });
  p.setDefaultTimeout(o.timeout || 400000);
  if (o.init) await p.addInitScript(o.init);
  await p.addInitScript((s) => { try { localStorage.setItem("rj3-settings", JSON.stringify(Object.assign(JSON.parse(localStorage.getItem("rj3-settings") || "{}"), s))); } catch (e) { /* none */ } }, Object.assign({ quality: "low", muted: true }, o.settings || {}));
  await p.goto(url || "http://localhost:9461/", { waitUntil: "load" });
  await p.waitForFunction(() => window.RJ && RJ.startGame && RJ.state && RJ.state.mode !== "boot", null, { polling: 1000 });
  return { b, p, errors };
};
exports.start = async function (p, opts, kind = "free") {
  await p.evaluate(([k, o]) => { RJ.startGame(k, o); }, [kind, Object.assign({ aircraft: "f22", activity: "roam", region: "mountains", time: "morning", weather: "scattered", start: "air" }, opts || {})]);
  await p.waitForFunction(() => RJ.state.mode === "playing" && RJ.game.mode && RJ.game.mode.player, null, { polling: 500 });
};

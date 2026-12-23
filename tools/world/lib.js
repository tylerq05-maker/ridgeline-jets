/* Fixed-viewpoint renders of the world for before / after comparisons (headless Chromium, software WebGL).
 * boot() opens the game, starts a flight and stops the game loop; view() then places the camera, streams everything
 * around it, renders one still frame and returns it with its cost. */
const { chromium } = require("playwright");
async function boot(url, o = {}) {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const p = await b.newPage({ viewport: { width: o.w || 1280, height: o.h || 720 } });
  const errors = [];
  p.on("console", (m) => { if (m.type() === "error" || (o.verbose && m.type() === "warning")) errors.push(m.text().slice(0, 1500)); });
  p.on("pageerror", (e) => errors.push("PAGEERROR " + e.message + "\n" + (e.stack || "").slice(0, 400)));
  if (o.route) await o.route(p);
  await p.addInitScript((o) => {
    const s = Object.assign({ gfxV: 4, keysV2: true, quality: o.quality || "medium", smooth: !!o.smooth, gfxAuto: false, dynRes: false, muted: true, compOn: false, showFps: false, fpsLimit: "0" }, o.settings || {});
    try { localStorage.setItem("rj3-settings", JSON.stringify(s)); } catch (e) { /* no storage */ }
  }, o);
  await p.goto(url + (url.includes("?") ? "&" : "?") + "nointro", { waitUntil: "load", timeout: 300000 });
  await p.waitForFunction(() => window.RJ && RJ.state && RJ.state.mode === "menu" && document.querySelector("#scr-main") && !document.querySelector("#scr-main").hidden, null, { timeout: 600000 });
  await p.evaluate((g) => RJ.startGame("free", g), Object.assign({ aircraft: "f22", activity: "roam", region: "mountains", time: "morning", weather: "scattered", start: "air" }, o.game || {}));
  await p.waitForFunction(() => RJ.state.mode === "playing", null, { timeout: 600000 });
  await p.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const pl = RJ.game.mode.player, W = RJ.world;
    // one frozen frame of the world from anywhere: v = {x,y|agl,z,yaw,pitch,fov,time,weather,jet}
    window.V = {
      last: "",
      async set(v) {
        const cam = RJ.camera, ek = (v.time || "morning") + "|" + (v.weather || "scattered") + "|" + (v.elev || "") + "|" + (v.az || "");
        if (V.last !== ek) { V.last = ek; W.setEnvironment({ time: v.time || "morning", weather: v.weather || "scattered", sunElev: v.elev, sunAz: v.az }); W.windOff.set(v.wx || 0, v.wz || 0); }
        const g = Math.max(0, W.gen.height(v.x, v.z)), y = v.y != null ? v.y : g + v.agl;
        cam.position.set(v.x, y, v.z); cam.rotation.order = "YXZ"; cam.rotation.set((v.pitch || 0) * RJ.DEG, -(v.yaw || 0) * RJ.DEG, 0); cam.fov = v.fov || 62; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        const f = cam.position.clone();
        pl.pos.copy(f); if (pl.vis && pl.vis.group) pl.vis.group.visible = false; if (pl.group) pl.group.visible = false; if (pl.mesh) pl.mesh.visible = false;
        RJ.scene.traverse((o) => { if (o.userData && o.userData.dims && !o.userData.cutPlane && !window.KEEP_AIR) o.visible = false; /* all aircraft but the crashed bomber */ });
        // the village's dragon (37k skinned triangles) is drawn from any distance: software vertex work that would swamp the comparison
        RJ.scene.traverse((o) => { if (o.isSkinnedMesh && /dragon|eyes/i.test(o.material.name || "")) o.layers.set(o.getWorldPosition(new THREE.Vector3()).distanceTo(cam.position) > 8000 ? 30 : 0); });
        await W.prepare(f);
        const nap = (t) => new Promise((r) => setTimeout(r, t));
        W.far.center = W.far2.center = null; if (W.farB) W.farB.center = null; W.far.pending = W.far2.pending = false; if (W.farB) W.farB.pending = false;
        for (let i = 0; i < 400; i++) { W.update(i < 3 ? 0.016 : 0.0001, cam, f, new THREE.Vector3(0, 0, -200), y - g); if (RJ.lighting) RJ.lighting.update(0.016); const left = W.pending.size + W.ready.length; if (i > 6 && !left && !W.far.pending && !W.far2.pending && !(W.farB && (W.farB.pending || !W.farB.center))) break; await nap(60); }
        if (RJ.sat) { RJ.sat.update(1, f); }
        for (let i = 0; i < 12; i++) if (RJ.nearfield) RJ.nearfield.update(0.016, cam, f, new THREE.Vector3());
        if (W.hazeStandIns) for (let i = 0; i < 30; i++) W.hazeStandIns(9);
        if (V.after) V.after(v);
      },
      frame(n) { for (let i = 0; i < (n || 1); i++) { W.renderReflection(RJ.renderer, RJ.camera); RJ.post.render(RJ.scene, RJ.camera, null, W.grade, 0.0001, { world: true }); } },
      fin() { const gl = RJ.renderer.getContext(), px = new Uint8Array(4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); },
      shot(n) { V.frame(n || 6); return document.getElementById("gl").toDataURL("image/jpeg", 0.93); },
      cost(n) { const R = RJ.renderer, t = []; V.frame(2); V.fin(); for (let i = 0; i < (n || 4); i++) { const a = performance.now(); V.frame(1); V.fin(); t.push(performance.now() - a); } t.sort((a, b) => a - b);
        R.info.autoReset = false; R.info.reset(); V.frame(1); const o = { ms: Math.round(t[t.length >> 1]), calls: R.info.render.calls, tris: R.info.render.triangles, tex: R.info.memory.textures, geo: R.info.memory.geometries, prog: R.info.programs.length }; R.info.autoReset = true; return o; }
    };
  });
  return { b, p, errors };
}
module.exports = { boot };

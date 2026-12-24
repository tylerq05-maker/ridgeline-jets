/* Jet City — the ninja village, a giant landmark island: the imported model with its carved rock, and in front of it a
 * half-circle town, woods and mountains built in code.
 * Model: "Naruto hiddenly village" by kyrox (Sketchfab, CC BY 4.0; fan art of the Naruto setting). It stands on
 * its own in open ocean, scaled up to about 6 km across, so no procedural terrain cuts through it. It loads when
 * you come within ~45 km (or pick it as a Free Flight region) and is solid: a coarse height grid built from the
 * mesh at load time stops aircraft flying through the cliffs and buildings.
 * This file finds the site, loads the model and the dragon and runs the rest, which lives in:
 *   village-kit.js     materials, textures and the modelling tools      village-houses.js  the ten houses and the landmarks
 *   village-land.js    the ground, water and the plan of the town       village-trees.js   the woods, grass and boulders
 *   village-town.js    placing and drawing the buildings, sun shadows   village-air.js     mist, smoke, petals, birds, deer, sound
 *   village-fx.js      smoke, fire, spray, lightning, thrown light      village-body.js    figures, skeleton and poses
 *   village-life.js    the people and how they move                     village-battles.js the big encounters
 * Everything they add is original work; the only carved faces are the model's own. */
(function (RJ) {
  "use strict";
  const V = (RJ.village = { ready: false });
  const URL = "assets/landmarks/leaf.glb", SIZE = 6000, GRID = 128, LOAD_R = 45000;
  let site = null, loading = null, grid = null, lowWait = false;

  /** An open-ocean spot: deep water for 5 km all round, clear of the cities and the NYC / SF zones. */
  function findSite() {
    if (site) return site;
    const W = RJ.world, gen = W.gen, avoid = [];
    // where it has always stood. Its own site (below) levels the sea floor under it; the search is only for a changed map
    if (gen.height(18912, 1158) < -8) return (site = V.site = { x: 18912.09620835717, z: 1158.3028847183423 });
    if (gen.nyc) avoid.push([gen.nyc.cx, gen.nyc.cz, 40000]);
    if (gen.sfZone) avoid.push([gen.sfZone.x, gen.sfZone.z, 35000]);
    if (RJ.cities) for (const k in RJ.cities.sites) { const s = RJ.cities.sites[k]; avoid.push([s.x, s.z, 30000]); }
    if (RJ.gcastles) for (const k in RJ.gcastles.sites) { const s = RJ.gcastles.sites[k]; avoid.push([s.x, s.z, 14000]); }
    // search outward from the game's own open-ocean region (the island archipelago sea)
    const o = W.findRegion ? W.findRegion("ocean") : null, ox = o ? o.x : 0, oz = o ? o.z : 0;
    for (let r = 0; r <= 120000 && !site; r += 3000) for (let k = 0; k < (r ? 48 : 1) && !site; k++) {
      const a = (k / 48) * Math.PI * 2 + r * 1e-5, x = ox + Math.cos(a) * r, z = oz + Math.sin(a) * r;
      if (avoid.some(([ax, az, ar]) => Math.hypot(ax - x, az - z) < ar)) continue;
      let ok = true;
      for (let j = 0; j < 16 && ok; j++) { const b = (j / 16) * Math.PI * 2; for (const d of [0, 2000, 4200]) if (gen.height(x + Math.cos(b) * d, z + Math.sin(b) * d) > -8) { ok = false; break; } }
      if (ok) site = V.site = { x, z };
    }
    return site;
  }

  /* The base map scatters rocky islets over this sea. Those under the village's own land would stick up through its streets,
   * so the moment the landmark sites are set, the footprint joins them as plain sea floor. It goes first in the list: every
   * other site still shapes its own ground on top. The spot itself is chosen before, on the untouched map. */
  { const W = RJ.world, set = W && W.setSites; if (set) W.setSites = function (list) { set.call(W, list); let s = null; try { s = list && list.length ? findSite() : null; } catch (e) { /* planned later */ } if (s) set.call(W, [{ type: "flat", kind: "village", x: s.x, z: s.z, r: 8700, fall: 700, elev: -70 }, { type: "flat", kind: "village-gate", x: s.x + RJ.vland.FX * 9500 - RJ.vland.UX * 300, z: s.z + RJ.vland.FZ * 9500 - RJ.vland.UZ * 300, r: 550, fall: 450, elev: -60 }].concat(list)); }; }

  V.siteFor = () => { try { return findSite(); } catch (e) { return null; } };
  function load(urgent) { // urgent: the loading screen is waiting, so skip the models' low-priority hold-back
    if ((loading && !(urgent && lowWait)) || !findSite() || !RJ.models || !RJ.models.load) return loading;
    lowWait = !urgent; // an urgent call overtakes a load still parked behind the low-priority hold-back
    loading = RJ.models.load(URL, { low: !urgent }).then(async (scene) => {
      lowWait = false;
      if (V.group) return; // the other (urgent or parked) load got there first
      const m = scene.clone(true);
      m.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3());
      const s = SIZE / Math.max(size.x, size.z), c = box.getCenter(new THREE.Vector3());
      const g = new THREE.Group(); g.name = "leafVillage";
      m.position.set(-c.x, -box.min.y, -c.z); g.add(m);
      g.scale.setScalar(s); g.position.set(site.x, -6, site.z); // its base just under the waves
      g.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = true; o.frustumCulled = true; if (RJ.models.litMesh) RJ.models.litMesh(o); } }); // the file is unlit
      K().urgent = !!urgent; await warm(g); // shaders and textures ready before it appears: no hitch mid-flight
      if (V.group) return;
      RJ.world.scene.add(g);
      g.updateMatrixWorld(true);
      // coarse height grid (world metres) for collisions
      const half = SIZE * 0.55, cs = (half * 2) / GRID, H = new Float32Array(GRID * GRID).fill(-1e9), v = new THREE.Vector3();
      g.traverse((o) => {
        if (!o.isMesh) return;
        const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(o.matrixWorld);
          const gx = Math.floor((v.x - site.x + half) / cs), gz = Math.floor((v.z - site.z + half) / cs);
          if (gx >= 0 && gz >= 0 && gx < GRID && gz < GRID) { const k = gz * GRID + gx; if (v.y > H[k]) H[k] = v.y; }
        }
      });
      grid = { H, half, cs };
      try { await buildTown(g, urgent); } catch (e) { console.warn("Village town unavailable", e && e.stack ? e.stack : e); }
      V.group = g; V.ready = true; V.top = box.max.y * s - 6;
      V.dragonP = perchDragon(urgent);
    }).catch((e) => console.warn("Hidden Leaf Village unavailable", e && e.message ? e.message : e));
    return loading;
  }

  /* The black dragon ("Black Dragon with Idle Animation" by 3DHaupt, CC BY-NC 4.0): perched huge on the highest
     point of the village's cliff, playing its own idle animation. */
  let mixer = null, last = 0;
  function perchDragon(urgent) {
    let k = 0; for (let i = 1; i < grid.H.length; i++) if (grid.H[i] > grid.H[k]) k = i;
    const x = site.x - grid.half + ((k % GRID) + 0.5) * grid.cs, z = site.z - grid.half + (Math.floor(k / GRID) + 0.5) * grid.cs, y = grid.H[k];
    return RJ.models.load("assets/landmarks/dragon.glb", { low: !urgent }).then(async (scene) => {
      const d = scene; // used once: the skinned mesh keeps its own skeleton
      d.updateMatrixWorld(true);
      // The model comes standing on a flat grid slab, which hung in the air over the rock. It sets the size and the floor level (the
      // app's older three.js measures the posed dragon itself wrongly), then it is taken out.
      const slab = []; d.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) slab.push(o); });
      const b = new THREE.Box3().setFromObject(slab[0] || d), sz = b.getSize(new THREE.Vector3()), s = 220 / Math.max(sz.x, sz.z);
      const g = new THREE.Group(); g.add(d); d.position.set(-(b.min.x + b.max.x) / 2, -b.min.y, -(b.min.z + b.max.z) / 2);
      g.scale.setScalar(s); g.position.set(x, y - 4, z); g.rotation.y = Math.atan2(x - site.x, z - site.z) + Math.PI; // facing out to sea
      for (const o of slab) o.parent.remove(o); // the dragon stands on the very tip of the rock instead, leaning with the stone, all four feet down
      g.position.add(_d.set(-48, -5, 12).applyQuaternion(g.quaternion)); g.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-0.247, 1, 0.036).normalize()));
      d.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; o.castShadow = true;
        // the wing skin comes marked as see-through glass, which makes three draw the whole world a second time; its plain transparency looks the same
        for (const m of [].concat(o.material)) if (m && m.transmission > 0) { m.transmission = 0; m.needsUpdate = true; } });
      if (V.dragon) return;
      await warm(g);
      if (V.dragon) return;
      RJ.world.scene.add(g); V.dragon = g;
      if (scene.animations && scene.animations.length) { mixer = new THREE.AnimationMixer(d); mixer.clipAction(scene.animations[0]).play(); }
    }).catch((e) => console.warn("Dragon unavailable", e && e.message ? e.message : e));
  }

  /* ---- the town, land and people round the model, built in short slices so loading in mid-flight does not stall a frame ---- */
  const T = (V.town = { built: false }), G = () => RJ.vland, K = () => RJ.vkit;
  const later = ["vlife", "vair", "vbattle"];
  async function buildTown(model, urgent) {
    const t0 = performance.now(), k = K(), g = G(), o = (T.group = new THREE.Group()); o.name = "villageTown"; k.urgent = !!urgent;
    await k.textures(); g.init(site, await g.heightMap(model, site, 360, 3600)); await k.breathe(); g.plan(); await k.breathe(); await g.build(o);
    if (RJ.view && RJ.view.renderer) g.bakeGround(RJ.view.renderer); await k.breathe(); await RJ.vwoods.build(o); await RJ.vtown.build(o); RJ.vtown.model = model;
    for (const n of later) if (RJ[n] && RJ[n].build) await RJ[n].build(o, site);
    light(true); const r = RJ.view && RJ.view.renderer; if (r && r.initTexture) for (const u of [k.U.vAlb, k.U.vNrm, k.U.vLmTex, g.UL.vCtl]) if (u && u.value && !(THREE.REVISION === "128" && u.value.image && u.value.image.depth)) { r.initTexture(u.value); await k.breathe(true); } // r128 takes no texture arrays here
    if (r && RJ.world.lightDir) { RJ.vtown.shadow(r, _d.copy(RJ.world.lightDir), RJ.world.night ? 0.45 : 0.86); await k.nextFrame(); }
    await warm(o); o.matrixAutoUpdate = false; RJ.world.scene.add(o); T.built = true; T.ms = Math.round(performance.now() - t0);
  }
  /** Compile every shader of the town before it is shown, the hidden parts too. */
  async function warm(o) { await preLoad(o); const off = []; o.traverse((m) => { if (!m.visible) { off.push(m); m.visible = true; } }); if (RJ.warmUp) await RJ.warmUp(o); for (const m of off) m.visible = false; await preDraw(o); }
  /** Send a landmark's pictures to the graphics card one per frame. */
  async function preLoad(o) {
    const r = RJ.view && RJ.view.renderer; if (!r || !r.initTexture) return;
    const maps = new Set(); o.traverse((m) => { if (m.isMesh) for (const q of [].concat(m.material)) for (const k in q) if (q[k] && q[k].isTexture && q[k].image) maps.add(q[k]); }); for (const t of maps) { if (!(THREE.REVISION === "128" && t.image.depth)) r.initTexture(t); await K().nextFrame(); }
  }
  /** Draw a landmark once, a few pieces at a time, into a tiny hidden picture: its shaders and geometry are then on the graphics
   *  card before it is ever seen. (The app's older three.js cannot compile ahead, so everything would otherwise arrive in one frame.) */
  async function preDraw(o) {
    const r = RJ.view && RJ.view.renderer, W = RJ.world.scene, cam0 = RJ.camera; if (!r || !cam0 || !W) return;
    const LY = 30, cam = cam0.clone(), rt = new THREE.WebGLRenderTarget(8, 8), list = [], lights = [], add = !o.parent, vis = o.visible; cam.layers.set(LY);
    W.traverse((l) => { if (l.isLight) lights.push(l); }); o.traverse((m) => { if (m.isMesh) list.push(m); }); const seen = new Set(); if (add) { o.updateMatrixWorld(true); W.add(o); o.visible = false; }
    const go = (batch) => {
      const st = batch.map((m) => [m, m.visible, m.frustumCulled]), au = r.shadowMap.autoUpdate, old = r.getRenderTarget(), a1 = W.autoUpdate, a2 = W.matrixWorldAutoUpdate; const ov = o.visible;
      for (const m of batch) { m.visible = true; m.frustumCulled = false; m.layers.enable(LY); } for (const l of lights) l.layers.enable(LY); o.visible = true; W.autoUpdate = W.matrixWorldAutoUpdate = false; r.shadowMap.autoUpdate = false;
      try { r.setRenderTarget(rt); r.render(W, cam); } catch (e) { /* drawn on first sight instead */ }
      r.setRenderTarget(old); r.shadowMap.autoUpdate = au; W.autoUpdate = a1; W.matrixWorldAutoUpdate = a2; o.visible = ov; for (const l of lights) l.layers.disable(LY); for (const [m, v, f] of st) { m.visible = v; m.frustumCulled = f; m.layers.disable(LY); }
    };
    let batch = [], w = 0; for (const m of list) { const mt = [].concat(m.material)[0], fresh = !seen.has(mt.uuid + (m.isInstancedMesh ? "i" : "") + (m.receiveShadow ? "s" : "")); seen.add(mt.uuid + (m.isInstancedMesh ? "i" : "") + (m.receiveShadow ? "s" : "")); batch.push(m); w += (fresh ? 1e6 : 0) + (m.geometry.attributes.position ? m.geometry.attributes.position.count : 0); if (w > 60000) { go(batch); batch = []; w = 0; await K().nextFrame(); } }
    if (batch.length) go(batch); rt.dispose(); if (add) { W.remove(o); o.visible = vis; }
  }
  let tt = 0; const _d = new THREE.Vector3();
  /** Hand the game's light of the moment to the village's own materials. */
  function light() {
    const W = RJ.world, U = K().U, el = W.sunElev != null ? W.sunElev : 30, n = Math.min(1, Math.max(0, (4 - el) / 9)); U.vNight.value = n; if (!W.sun || !W.hemi) return;
    U.vSky.value.copy(W.hemi.color).multiplyScalar(W.hemi.intensity * 1.5); U.vEnv.value.set(W.hemi.color.r, W.hemi.color.g, W.hemi.color.b).multiplyScalar(W.hemi.intensity * K().ENV * (W.night && K().ENV > 0.7 ? 2.6 : 1)); U.vSunC.value.copy(W.sun.color).multiplyScalar(W.sun.intensity || W.sunIntensity || 0);
  }
  function townUpdate(cam, dt) {
    const st = K().step(); if (st !== step) { step = st; G().setStep(st); RJ.vwoods.setStep(st); RJ.vlife.setStep(st); RJ.vtown.dirty = true; }
    const p = cam.position, D = Math.hypot(p.x - site.x, p.z - site.z), o = T.group; o.visible = D < 60000 && !RJ.world.underwater && !(D < 15000 && p.y < G().landH(p.x, p.z) - 12); if (!o.visible) return; // its hills reach over the undersea town: never seen from below if (RJ.state && RJ.state.paused) dt = 0;
    const W = RJ.world, k = K(), r = RJ.view && RJ.view.renderer; tt += dt; k.U.vTime.value = tt % 10800; light(); if (lost && r) { lost = false; G().bakeGround(r); }
    if (r && W.lightDir && D < 30000) { _d.copy(W.lightDir); RJ.vtown.shadow(r, _d, W.night ? 0.45 : 0.86); }
    RJ.vwoods.update(cam); RJ.vtown.update(cam); for (const n of later) if (RJ[n] && RJ[n].update) RJ[n].update(cam, dt, D);
    if (RJ.vfx && RJ.vfx.ready) { RJ.vfx.lights(cam, dt); RJ.vfx.flush(); }
  }
  let step = null, lost = false; addEventListener("webglcontextrestored", () => { lost = true; if (RJ.vtown) RJ.vtown.forceShadow(); }, true);
  /** Test hooks: run the village's people and battles without drawing. */
  V.setClock = (t) => { tt = t; };
  V.lifeSim = (sec, step, cam) => { if (!T.built) return null; const st = step || 0.05; for (let t = 0; t < sec; t += st) { tt += st; K().U.vTime.value = tt % 10800; for (const n of later) if (RJ[n] && RJ[n].update) RJ[n].update(cam || RJ.camera, st, 0); if (RJ.vfx && RJ.vfx.ready) { RJ.vfx.lights(cam || RJ.camera, st); RJ.vfx.flush(); } } return V.lifeReport(); };
  V.lifeCast = (kind, who) => (RJ.vbattle && RJ.vbattle.cast ? RJ.vbattle.cast(kind, who) : null);
  V.lifeReport = () => (RJ.vlife && RJ.vlife.report ? RJ.vlife.report() : null);
  V.landH = (x, z) => (site && T.built ? G().landH(x, z) : 0);

  /** Per frame (world.js): load when the camera gets near; animate the dragon and the town. */
  V.update = function (cam) {
    const now = performance.now(), dt = Math.min(0.1, (now - (last || now)) / 1000); last = now;
    if (V.dragon) { const g = V.dragon; g.visible = !cam || Math.hypot(cam.position.x - g.position.x, cam.position.z - g.position.z) < 16000; if (mixer && g.visible) mixer.update(dt); } // 220 m across: nothing to see from farther away
    if (T.built) townUpdate(cam, dt);
    if (V.ready || loading || !cam || !RJ.world.gen) return;
    const s = findSite();
    if (s && Math.hypot(cam.position.x - s.x, cam.position.z - s.z) < LOAD_R) load();
  };
  /** Loading screen: a flight that starts within reach of the village loads it (and the dragon) before take-off,
   *  so neither streams in mid-flight. Resolves when both are in the scene (or straight away when out of range). */
  V.preload = function (x, z) {
    const s = findSite(); if (!s || Math.hypot(x - s.x, z - s.z) > LOAD_R) return Promise.resolve();
    const p = load(true); if (!p) return Promise.resolve();
    return p.then(() => V.dragonP);
  };
  /** Solid ground for aircraft (flight.js). */
  V.solidAt = function (p) {
    if (T.built && RJ.vtown.solid(p)) return true;
    if (!grid) return false;
    const gx = Math.floor((p.x - site.x + grid.half) / grid.cs), gz = Math.floor((p.z - site.z + grid.half) / grid.cs);
    if (gx < 0 || gz < 0 || gx >= GRID || gz >= GRID) return false;
    return p.y < grid.H[gz * GRID + gx] + 3;
  };
  /** Free Flight region "leaf": 15 km out over the sea, lined up on the main gate, the grand axis and the carved rock behind it. */
  V.spawn = function () {
    const s = findSite(); if (!s) return null;
    load();
    const a = RJ.vland ? RJ.vland.FA : 2.411, x = s.x + Math.cos(a) * 15000, z = s.z + Math.sin(a) * 15000;
    return { x, z, yaw: Math.atan2(-(s.x - x), -(s.z - z)), alt: 1500 };
  };
})(window.RJ);

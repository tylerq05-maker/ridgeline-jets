/* Jet City — selectable missile and bomb models (hangar loadout).
 * The meshes come from one pack, "Missile & Bomb Collection - Fighter Jets - Free" by bohmerang (Sketchfab,
 * CC BY-NC-SA 4.0; textures downscaled, see assets/CREDITS-A.md). Each entry below names a node of the pack and an
 * effects profile: a missilefx.js type derived from the stock ir / radar / heavy ones, so every weapon has its own
 * motor, trail, ignition delay, turn limit and warhead. The player's choice (RJ.settings.weapons[aircraftId] =
 * { m, b }) is hung on the jet's existing missile stations, flies as the fired missile and falls as the dropped
 * bomb. AI jets keep their stock stores. To add a weapon: put its node in a pack and add a row to LIST. */
(function (RJ) {
  "use strict";
  const W = (RJ.weapons = { ready: false });
  // Object3D.clone() deep-copies userData through JSON: live references (the rack, the chosen weapon) are kept
  // out of that copy, or the hangar's clone of the jet would hit a circular structure
  function hideUD(g, k, v) { Object.defineProperty(g.userData, k, { value: v, writable: true, configurable: true, enumerable: false }); }
  const URL = "assets/weapons/pack.glb";
  const LIST = [
    // id, pack node, name, kind (m missile · b bomb), effects base, effect overrides
    ["aim9", "AIM-9 Sidewinder", "AIM-9 Sidewinder", "m", "ir", { len: 2.9, ign: 0.05, g: 40, flame: 0xffa040, trail: { life: 10, s0: 0.9, s1: 9 } }],
    ["aim7", "AIM-7 Sparrow", "AIM-7 Sparrow", "m", "radar", { len: 3.66, ign: 0.25, flame: 0xffc890, trail: { life: 20, s0: 2, s1: 20, gray: 1, alpha: 0.72 } }],
    ["r27", "R-27", "R-27 (Alamo)", "m", "radar", { len: 4.0, r: 0.12, ign: 0.2, flame: 0xff9030, boom: 1.15, trail: { life: 16, s0: 1.7, s1: 19, gray: 0.9 } }],
    ["r27e", "R-27 (2)", "R-27E (extended range)", "m", "radar", { len: 4.8, r: 0.13, ign: 0.24, boost: 1.7, flame: 0xff8a28, boom: 1.2, trail: { life: 24, s0: 2.6, s1: 27, gray: 0.86, alpha: 0.72 } }],
    ["r77", "R-77", "R-77 (Adder)", "m", "radar", { len: 3.6, ign: 0.15, boost: 1.9, g: 34, flame: 0xffb050, trail: { life: 7, s0: 0.9, s1: 9, gray: 0.95, alpha: 0.34 } }],
    ["pl11", "PL-11", "PL-11", "m", "radar", { len: 3.9, ign: 0.18, flame: 0xffc070, trail: { life: 13, s1: 15, alpha: 0.45 } }],
    ["pl11b", "PL-11 (2)", "PL-11B (self-guided)", "m", "radar", { len: 3.9, ign: 0.1, flame: 0xffe0a0, boom: 0.9, trail: { life: 8, s0: 1.1, s1: 10, alpha: 0.4 } }],
    ["ty90", "TY-90", "TY-90", "m", "ir", { len: 1.9, r: 0.045, ign: 0.03, g: 46, boom: 0.6, flame: 0xfff0c0, trail: { life: 5, s0: 0.45, s1: 3.5, alpha: 0.5, gray: 1 } }],
    ["agm65", "AGM-65 Maverick", "AGM-65 Maverick", "m", "heavy", { len: 2.5, r: 0.15, ign: 0.35, g: 20, boom: 1.8, flame: 0xff6a18, trail: { life: 20, s0: 2.6, s1: 28, gray: 0.8 } }],
    ["kh29", "Kh-29", "Kh-29 (Kedge)", "m", "heavy", { len: 3.9, r: 0.2, ign: 0.4, g: 18, boom: 2.1, flame: 0xff5a10, trail: { life: 18, s0: 2.8, s1: 30, gray: 0.74, alpha: 0.72 } }],
    ["hj10", "HJ-10", "HJ-10", "m", "heavy", { len: 1.8, r: 0.09, ign: 0.12, g: 30, boom: 1.2, trail: { life: 6, s0: 0.7, s1: 7, gray: 0.7, alpha: 0.36 } }],
    ["hellfire", "AGM-114 Hellfire", "AGM-114 Hellfire", "m", "ir", { len: 1.63, r: 0.09, ign: 0.1, g: 36, boom: 1.3, flame: 0xffc060, trail: { life: 8, s0: 1.0, s1: 10, gray: 0.84 } }],
    ["jdam", "JDAM", "GBU-31 JDAM", "b", null, { len: 3.9 }],
    ["jdam2", "JDAM (2)", "GBU-38 JDAM", "b", null, { len: 2.4 }],
    ["gbu12", "GBU-12 Paveway II", "GBU-12 Paveway II", "b", null, { len: 3.3 }],
    ["kab500", "KAB-500L", "KAB-500L", "b", null, { len: 3.05 }],
    // its own file: "Fat Man Bomb" by raphi14 (CC BY 4.0); airbursts as an atomic explosion (nuke.js)
    ["fatman", null, "Fat Man (atomic)", "b", null, { len: 3.25, nuke: true }, "assets/weapons/fatman.glb"]
  ];
  W.LIST = LIST.map(([id, node, name, kind, base, o, url]) => ({ id, node, name, kind, base, o, url, nuke: !!o.nuke, fx: base ? "w_" + id : null, len: o.len }));
  W.byId = (id) => W.LIST.find((w) => w.id === id) || null;

  /* ---------- how each missile really flies ----------
   * One table for the game and the hangar menu: combat.js flies, locks and scores the chosen missile with these numbers
   * and the menu draws its bars and text from them, so what a pilot reads is what the missile does.
   *   seek: ir (heat) · radar · optical (laser, camera or wire: chaff and the radar's blind spot do nothing)
   *   steer: the target must stay within this many degrees of the jet's nose until impact (absent: fire and forget)
   *   range (m) and cone (degrees off the nose): where it can lock · lock (s) · g: turn limit · dmg, splash (m): warhead
   *   reload (s) between launches · flare, chaff: how easily decoys work (1 as on the standard missiles, 0 never)
   *   loft: climbs first and dives on the target · kin: motor and drag, as combat.KIN */
  const kin = (boost, boostT, sus, burn, top, cd, life, vmin, rmin) => ({ boost, boostT, sus, burn, top, cd, life, vmin, rmin });
  const PROFILE = {
    aim9: { grp: "close", guide: "Heat seeker", seek: "ir", range: 3800, cone: 30, lock: 0.55, g: 38, dmg: 80, reload: 1.1, flare: 1, chaff: 0, kin: kin(420, 1.3, 140, 2.4, 950, 3.4e-4, 13, 260, 300),
      role: "The all-round dogfighter", how: "Get behind the enemy, wait for LOCK, fire and turn away.", good: "Turning fights inside 3 km", bad: "Flares can pull it off target" },
    ty90: { grp: "close", guide: "Heat seeker", seek: "ir", range: 2600, cone: 48, lock: 0.3, g: 50, dmg: 52, reload: 0.6, flare: 0.8, chaff: 0, kin: kin(520, 1.0, 170, 1.7, 820, 4.4e-4, 9, 250, 180),
      role: "Small, quick and very hard to dodge", how: "Point roughly at the enemy and fire two or three in a row.", good: "Close, twisting fights and fast jets", bad: "Short range and a small warhead" },
    hellfire: { grp: "close", guide: "Laser", seek: "optical", steer: 40, range: 3600, cone: 26, lock: 0.7, g: 32, dmg: 120, reload: 1.4, flare: 0, chaff: 0, kin: kin(440, 1.2, 150, 2.8, 860, 3.2e-4, 13, 250, 350),
      role: "Can't be fooled, hits hard", how: "Hold your nose on the enemy until it hits: your laser is guiding it.", good: "Enemies who keep dropping flares", bad: "Look away and it misses" },
    r77: { grp: "far", guide: "Radar", seek: "radar", range: 7200, cone: 50, lock: 0.85, g: 40, dmg: 76, reload: 1.1, flare: 0, chaff: 0.9, kin: kin(360, 1.5, 160, 4.4, 1300, 2.1e-4, 24, 280, 700),
      role: "Long range that still turns hard", how: "Lock, fire, and turn away at once: it finds the target alone.", good: "Fighting several enemies at a time", bad: "Chaff, and enemies who turn side-on" },
    pl11b: { grp: "far", guide: "Radar", seek: "radar", range: 5600, cone: 42, lock: 0.6, g: 31, dmg: 72, reload: 0.9, flare: 0, chaff: 1.15, kin: kin(400, 1.3, 150, 3.4, 1180, 2.3e-4, 19, 280, 600),
      role: "The quickest radar lock", how: "Snap it off early in the fight, then turn away.", good: "Getting the first shot in", bad: "The easiest radar missile to fool with chaff" },
    aim7: { grp: "guide", guide: "Radar, guided by your jet", seek: "radar", steer: 50, range: 7000, cone: 34, lock: 1.1, g: 26, dmg: 95, reload: 1.3, flare: 0, chaff: 0.8, kin: kin(560, 1.9, 150, 3.6, 1550, 2.0e-4, 20, 290, 900),
      role: "A sprinter: gets there first", how: "Fire at an enemy coming towards you and keep your nose on them.", good: "Head-on shots at long range", bad: "Turns wide, and you can't look away" },
    pl11: { grp: "guide", guide: "Radar, guided by your jet", seek: "radar", steer: 55, range: 6500, cone: 40, lock: 1.0, g: 30, dmg: 88, reload: 1.2, flare: 0, chaff: 0.4, kin: kin(340, 1.5, 155, 4.6, 1250, 2.0e-4, 24, 280, 800),
      role: "Steady, and hard to jam", how: "Hold the enemy in front of you until it hits.", good: "Enemies who use a lot of chaff", bad: "You have to keep facing the enemy" },
    r27: { grp: "guide", guide: "Radar, guided by your jet", seek: "radar", steer: 60, range: 7600, cone: 52, lock: 1.15, g: 34, dmg: 105, reload: 1.4, flare: 0, chaff: 0.9, kin: kin(340, 1.6, 160, 4.8, 1300, 1.9e-4, 25, 280, 850),
      role: "Big warhead with a wide view", how: "Lock from well off to the side, then keep the enemy roughly in front.", good: "Tough jets at medium range", bad: "Slower to lock and reload" },
    r27e: { grp: "guide", guide: "Radar, guided by your jet", seek: "radar", steer: 45, loft: true, range: 12000, cone: 36, lock: 1.6, g: 23, dmg: 105, reload: 2.0, flare: 0, chaff: 0.9, kin: kin(360, 2.2, 165, 7.4, 1650, 1.2e-4, 36, 300, 1600),
      role: "The sniper", how: "Fire from far away. It climbs, then dives on the target.", good: "Starting the fight before they can", bad: "Useless up close, and it turns wide" },
    hj10: { grp: "heavy", guide: "Wire and camera", seek: "optical", steer: 90, range: 4200, cone: 35, lock: 0.9, g: 36, dmg: 105, reload: 1.5, flare: 0, chaff: 0, kin: kin(300, 1.4, 130, 7.0, 640, 3.0e-4, 16, 200, 350),
      role: "Slow, but nothing throws it off", how: "Fire and stay facing the enemy's side of the sky.", good: "Slow or turning targets with flares and chaff", bad: "Fast jets can simply outrun it" },
    agm65: { grp: "heavy", guide: "Camera", seek: "optical", range: 4600, cone: 25, lock: 1.4, g: 20, dmg: 155, splash: 45, reload: 2.0, flare: 0.3, chaff: 0, kin: kin(330, 1.8, 135, 5.0, 780, 2.6e-4, 17, 230, 500),
      role: "Heavy hitter you can fire and forget", how: "Take your time over the lock, fire, then turn away.", good: "Bombers, beasts and slow jets", bad: "Fighters that turn hard can dodge it" },
    kh29: { grp: "heavy", guide: "Laser", seek: "optical", steer: 35, range: 5400, cone: 22, lock: 1.8, g: 15, dmg: 210, splash: 90, reload: 2.8, flare: 0, chaff: 0, kin: kin(320, 2.2, 140, 5.4, 820, 2.3e-4, 19, 230, 700),
      role: "The biggest bang", how: "Line up on something big and hold your nose on it.", good: "Bombers, beasts and tight groups", bad: "Slow to lock, reload and turn" }
  };
  W.GROUPS = [["close", "Close dogfights"], ["far", "Long range · fire and turn away"], ["guide", "Long range · keep your nose on the enemy"], ["heavy", "Heavy hitters"]];
  for (const w of W.LIST) if (PROFILE[w.id]) w.p = PROFILE[w.id];
  /** The profile an aircraft fires with, or null on its standard missiles. */
  W.profile = (ac) => (ac && ac._wpn && ac._wpn.p) || null;
  /** Lessons and scripted fights: back to the jet's standard missiles. */
  W.standard = function (ac) { ac._wpn = null; ac._lo = null; };

  // effects profiles: copies of the stock missile types with this weapon's own motor, trail and warhead
  const MF = RJ.missileFx;
  if (MF && MF.TYPES) for (const w of W.LIST) if (w.base) {
    const B = MF.TYPES[w.base];
    MF.TYPES[w.fx] = Object.assign({}, B, w.o, { name: w.name, trail: Object.assign({}, B.trail, w.o.trail || {}) });
  }

  /** The player's selection for an aircraft: { m: weapon|null, b: weapon|null }. */
  W.selection = (acId) => {
    const s = (RJ.settings.weapons || {})[acId] || {};
    return { m: W.byId(s.m), b: W.byId(s.b) };
  };
  W.select = (acId, kind, id) => {
    const all = Object.assign({}, RJ.settings.weapons), s = Object.assign({}, all[acId]);
    s[kind] = id || null; all[acId] = s; RJ.settings.weapons = all; RJ.saveSettings();
  };

  /* ---------- the pack: one load, split into nose -Z, unit-length templates ---------- */
  const TPL = {};
  let loading = null;
  const v = new THREE.Vector3();
  function template(node) {
    node.updateMatrixWorld(true);
    const pts = [];
    node.traverse((m) => {
      if (!m.isMesh) return;
      const P = m.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 1500));
      for (let i = 0; i < P.count; i += step) pts.push(v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld).clone());
    });
    if (!pts.length) return null;
    const box = new THREE.Box3().setFromPoints(pts), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const ax = size.x >= size.y && size.x >= size.z ? "x" : size.y >= size.z ? "y" : "z", L = size[ax];
    // the tail end carries the fins, so its cross-section is wider: the nose is the narrower end
    const spread = (lo) => { let r = 0; for (const p of pts) { const t = (p[ax] - box.min[ax]) / L; if (lo ? t < 0.15 : t > 0.85) { const q = p.clone().sub(c); q[ax] = 0; r = Math.max(r, q.length()); } } return r; };
    const nose = new THREE.Vector3(); nose[ax] = spread(true) < spread(false) ? -1 : 1;
    const inner = node.clone(true); inner.matrixAutoUpdate = false; inner.matrix.copy(node.matrixWorld);
    const mid = new THREE.Group(); mid.position.copy(c).negate(); mid.add(inner);
    const t = new THREE.Group(); t.add(mid);
    t.quaternion.setFromUnitVectors(nose, new THREE.Vector3(0, 0, -1)); t.scale.setScalar(1 / L);
    const out = new THREE.Group(); out.add(t);
    out.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    return out;
  }
  W.load = function () {
    if (!loading) loading = (RJ.models && RJ.models.load ? RJ.models.load(URL) : Promise.reject(new Error("no loader"))).then((scene) => {
      const root = scene.getObjectByName("GLTF_SceneRootNode") || scene;
      scene.updateMatrixWorld(true);
      // GLTFLoader sanitises node names (spaces become "_"), so compare letters and digits only
      const key = (n) => n.replace(/_\d+$/, "").replace(/[^a-z0-9]/gi, "").toLowerCase();
      for (const ch of root.children) { const w = W.LIST.find((x) => key(x.node) === key(ch.name)); if (w) TPL[w.id] = template(ch); }
      W.ready = true;
      return TPL;
    }).catch((e) => { console.warn("Weapon models unavailable; stock missiles stay", e && e.message ? e.message : e); return TPL; });
    return loading;
  };
  /** A weapon in a file of its own (not the pack): loaded only when it's equipped. */
  const own = {};
  W.loadOwn = (w) => own[w.id] || (own[w.id] = RJ.models.load(w.url).then((scene) => { TPL[w.id] = template(scene); W.ready = true; }).catch((e) => console.warn("Weapon model " + w.id + " unavailable", e && e.message)));
  /** A model of weapon w, `len` metres long, nose -Z. */
  W.model = (w, len) => { const t = TPL[w.id]; if (!t) return null; const m = t.clone(true); m.scale.setScalar(len || w.len); return m; };

  /* ---------- on the jet: aircraft.js builds the missile stations as groups and calls these ---------- */
  let building = null;
  /** Called by modes.js / the hangar just before building the player's jet. */
  W.next = (acId) => { building = W.selection(acId).m ? acId : null; };
  /** aircraft.js: is the airframe being built getting a selected missile (so skip the stock missile mesh)? */
  W.buildingFor = (acId) => building === acId;
  /** aircraft.js, after the build: hang the selected missile on every station. */
  W.mount = function (g, acId) {
    if (building !== acId) return;
    building = null;
    const w = W.selection(acId).m, st = g.userData.stores;
    if (w) hideUD(g, "wpn", w); // the pylons hang it (W.rack); old-style stations below if any
    if (!w || !st || !st.length) return;
    W.load().then(() => { for (const s of st) { const m = W.model(w, s.len); if (m) s.grp.add(m); } });
  };
  /** The player's aircraft: what it fires and drops. */
  W.arm = function (ac) {
    const s = W.selection(ac.spec.id);
    // the loading screen compiles what's in the scene: hang the missile, trail and flare materials there until flying
    if (RJ.missileFx && RJ.missileFx.warmGroup && !W._warm) {
      const g = W._warm = RJ.missileFx.warmGroup(); g.position.set(0, -60000, 0); RJ.scene.add(g);
      // keep it until it has really been drawn a few frames (slow machines can take a while to get there)
      let n = 0; const drop = () => { if (g.parent) g.parent.remove(g); };
      g.children[g.children.length - 1].onAfterRender = () => { if (++n === 4) setTimeout(drop, 0); };
      setTimeout(drop, 180000);
    }
    ac._wpn = s.m && ac.mesh.userData.wpn && !ac.spec.x99 ? s.m : null;
    ac._lo = null; ac._usedIr = ac._usedRd = 0; // a chosen missile fills every station (combat.loadout)
    ac._bombW = s.b && ac.bombs > 0 ? s.b : null;
    if (ac._wpn || (ac._bombW && !ac._bombW.url)) W.load();
    if (ac._bombW && ac._bombW.url) W.loadOwn(ac._bombW);
  };
  /** Empty stations as missiles leave the rails. */
  W.sync = function (ac) {
    if (ac.mesh.userData.rack) return; // the pylons (below) handle it
    const st = ac.mesh.userData.stores, n = (ac.spec.msl && ac.spec.msl.n) || 0;
    if (!st || !n) return;
    if (ac.isPlayer && RJ.game && RJ.game.mode && RJ.game.mode.infMsl) {
      // unlimited missiles: the station it left from stays empty for a moment, then is reloaded
      const k = (ac._wpnK = ((ac._wpnK || 0) + 1) % st.length), g = st[k].grp;
      g.visible = false; setTimeout(() => { g.visible = true; }, 4000);
      return;
    }
    const keep = Math.ceil(st.length * Math.max(0, ac.missiles) / n);
    st.forEach((s, i) => { s.grp.visible = i < keep; });
  };
  /** A fired missile (missilefx mesh): swap the stock hardware for the selected model, keep the motor fire. */
  W.dress = function (mesh, w) {
    const m = W.model(w, (MF.TYPES[w.fx] || {}).len || w.len);
    if (!m) return;
    const keep = new Set();
    for (const nm of ["mflame", "mglow", "mspr"]) { const o = mesh.getObjectByName(nm); if (o) o.traverse((q) => keep.add(q)); }
    mesh.traverse((o) => { if (o.isMesh && !keep.has(o)) o.visible = false; });
    mesh.add(m);
  };
  /** A dropped bomb's mesh. */
  W.bombMesh = (w) => { const g = new THREE.Group(), m = W.model(w); if (m) g.add(m); return g; };

  /* ======================= pylons: the missiles you can see on the jet =======================
   * Every armed aircraft (player, AI, parked and hangar models) carries its missiles where you can see them: one per
   * round of its loadout, under the wings on pylons (heat seekers outboard, radar missiles inboard), any that don't fit
   * there on the belly. Hardpoints are found on the model actually shown (the glTF skin once it has loaded): rays are
   * cast up through the airframe's own triangles to find each wing's chord and lower skin, so missiles hang from the
   * wing instead of floating or sinking into it; OV below nudges the main jets. Internal-bay jets (F-22, F-35, J-20,
   * Su-57, YF-23, B-2...) show theirs on underwing pylons too. Missiles are drawn instanced (one draw call per missile
   * type per jet). On launch the next missile (alternating sides) is taken off its pylon: combat.js starts the missile
   * there and lets it drop clear for a moment before the motor lights. The loaded count follows the jet's missiles
   * (per kind), so a rearm or respawn fills the pylons again; with unlimited missiles (Free Flight) a pylon reloads a
   * few seconds after it fires. The player's hangar-selected missile model hangs on the pylons instead. */
  const OV = {
    // per-aircraft tweaks: wing: max per side under the wing · maxX: outermost station (m, e.g. the F-14's fixed glove)
    // · inX / outX: fractions of the half span for the innermost / outermost wing station · drop: extra pylon length
    f14: { wing: 1, maxX: 2.9, inX: 0.2 },
    f15c: { wing: 2 }, f15ex: { wing: 3 }, f16: { outX: 0.99 }, fa18e: { outX: 0.99 }, ea18g: { wing: 1 },
    f4: { wing: 2 }, a10: { wing: 1, inX: 0.6 }, f22: { wing: 2, inX: 0.4, outX: 0.7 }, f35a: { wing: 2, inX: 0.42, outX: 0.72 },
    yf23: { wing: 2, inX: 0.45 }, b2: { wing: 2, inX: 0.25, outX: 0.5 }, b21: { wing: 2, inX: 0.25, outX: 0.5 }, b1b: { wing: 1, inX: 0.3 },
    yf12: { wing: 1, inX: 0.42 }
  };
  const PYL_H = 0.16;
  const rackMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.3, envMapIntensity: 1.1 });
  const pylMat = new THREE.MeshStandardMaterial({ color: 0x8e949a, roughness: 0.55, metalness: 0.4 });
  const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
  const LAYOUTS = {};
  /** Missile kinds on this airframe and the missilefx type each kind flies as. */
  function kinds(spec) {
    const n = (spec.msl && spec.msl.n) || 0, nm = ((spec.msl && spec.msl.name) || "").toLowerCase();
    const lo = RJ.combat && RJ.combat.loadout ? RJ.combat.loadout({ spec }) : { ir: 0, radar: n };
    const rt = /aim-54|phoenix|aim-47|r-33/.test(nm) ? "heavy" : /hypersonic|proton|concussion/.test(nm) ? "exp" : "radar";
    return { n, ir: lo.ir, radar: lo.radar, rt };
  }

  /* ---------- hardpoints from the shown model ---------- */
  /** Triangles of the visible airframe in its own space, bucketed into 0.25 m spanwise bins (right half). */
  function triBins(g) {
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), M = new THREE.Matrix4(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    const span = g.userData.dims.span, NB = Math.ceil(span / 2 / 0.25) + 4, bins = []; for (let i = 0; i < NB; i++) bins.push([]);
    const T = [];
    const skip = new Set();
    g.traverse((o) => { if ((o.userData && (o.userData.rjGear || o.userData.rjRack)) || !o.visible) o.traverse((q) => skip.add(q)); });
    g.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || skip.has(o) || !o.geometry || !o.geometry.attributes.position) return;
      const mt = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!mt || mt.blending === THREE.AdditiveBlending || (mt.transparent && mt.opacity < 0.5) || mt.isShaderMaterial) return;
      M.multiplyMatrices(inv, o.matrixWorld);
      const P = o.geometry.attributes.position, I = o.geometry.index, nt = I ? I.count / 3 : P.count / 3;
      const step = nt > 120000 ? 2 : 1;
      for (let t = 0; t < nt; t += step) {
        const i0 = I ? I.getX(t * 3) : t * 3, i1 = I ? I.getX(t * 3 + 1) : t * 3 + 1, i2 = I ? I.getX(t * 3 + 2) : t * 3 + 2;
        a.fromBufferAttribute(P, i0).applyMatrix4(M); b.fromBufferAttribute(P, i1).applyMatrix4(M); c.fromBufferAttribute(P, i2).applyMatrix4(M);
        const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x);
        if (x1 < 0) continue;
        const k = T.length / 9;
        T.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
        for (let j = Math.max(0, Math.floor(x0 / 0.25)), j1 = Math.min(NB - 1, Math.floor(x1 / 0.25)); j <= j1; j++) bins[j].push(k);
      }
    });
    return { T, bins };
  }
  /** Lowest and highest skin crossed by a vertical line at (x, z): [minY, maxY] or null. */
  function probe(S, x, z) {
    const bin = S.bins[Math.floor(x / 0.25)]; if (!bin) return null;
    const T = S.T; let lo = Infinity, hi = -Infinity;
    for (const k of bin) {
      const o = k * 9, ax = T[o], az = T[o + 2], bx = T[o + 3], bz = T[o + 5], cx = T[o + 6], cz = T[o + 8];
      const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-9) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
      if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue;
      const y = u * T[o + 1] + v * T[o + 4] + w * T[o + 7];
      if (y < lo) lo = y; if (y > hi) hi = y;
    }
    return lo === Infinity ? null : [lo, hi];
  }
  /** Chord segments along z at span station x: [{z0, z1, lo}] (lo: lowest skin over the segment). */
  function chords(S, x, d) {
    const out = []; let cur = null;
    for (let z = d.minZ; z <= d.maxZ; z += 0.2) {
      const h = probe(S, x, z);
      if (h) { if (!cur) cur = { z0: z, z1: z, lo: h[0], th: h[1] - h[0] }; else { cur.z1 = z; cur.lo = Math.min(cur.lo, h[0]); cur.th = Math.max(cur.th, h[1] - h[0]); } }
      else if (cur) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out;
  }
  const best = (cs) => cs.reduce((m, c) => (!m || c.z1 - c.z0 > m.z1 - m.z0 + 0.3 ? c : m), null);
  /** Stations for this airframe as shown: [{x, y, z, kind, len, r, pyl}] in its own space, fire order (outboard first, alternating sides). */
  function layout(g, id) {
    const spec = RJ.AIRCRAFT[id], K = kinds(spec), d = g.userData.dims, o = OV[id] || {};
    if (!K.n || !d) return [];
    const S = triBins(g), half = d.span / 2;
    // wing root: where the airframe gets thin; wing tip: the last station with a real chord
    const prof = [];
    for (let x = 0.25; x < half; x += 0.25) { const b = best(chords(S, x, d)); prof.push({ x, b }); }
    const th0 = Math.max(0.3, ...prof.filter((p) => p.x < 1.2 && p.b).map((p) => p.b.th));
    let root = (prof.find((p) => p.b && p.b.th < th0 * 0.45 && p.x > 0.5) || { x: half * 0.3 }).x;
    let tip = 0; for (const p of prof) if (p.b && p.b.z1 - p.b.z0 > 0.9) tip = p.x;
    if (!tip) tip = half * 0.9;
    if (o.maxX) tip = Math.min(tip, o.maxX);
    const lenR = K.rt === "heavy" ? 4.0 : K.rt === "exp" ? 3.2 : 3.65, rR = K.rt === "heavy" ? 0.19 : K.rt === "exp" ? 0.11 : 0.09;
    // how many per side under the wing; the rest go on the belly
    const room = Math.max(1, Math.floor((tip - root) / 0.85) + 1);
    let per = Math.min(Math.floor(K.n / 2), o.wing || 4, room);
    const x0 = o.inX != null ? half * o.inX : root + 0.5, x1 = o.outX != null ? Math.min(half * o.outX, tip) : tip - 0.1;
    const st = [];
    for (let i = 0; i < per; i++) {
      // outboard first: heat seekers take the outer stations
      let x = per === 1 ? (x0 + x1) / 2 : x1 - (x1 - x0) * i / (per - 1);
      let b = null;
      for (let tries = 0; tries < 12 && !b; tries++) { b = best(chords(S, x, d)); if (!b || b.z1 - b.z0 < 0.6) { b = null; x -= 0.25; } }
      if (!b) continue;
      st.push({ x, b, wing: true });
    }
    // positions in fire order (outboard pairs first, then the belly); heat seekers take the first K.ir of them
    const slots = [], lenOf = (k) => (k === "ir" ? 2.9 : lenR), rOf = (k) => (k === "ir" ? 0.064 : rR);
    let ki = 0;
    const kindAt = () => (ki++ < K.ir ? "ir" : "radar");
    for (const s of st) for (const sd of [-1, 1]) {
      const kind = kindAt(), len = lenOf(kind), r = rOf(kind);
      const zc = (s.b.z0 + s.b.z1) / 2 - Math.max(0, len - (s.b.z1 - s.b.z0)) * 0.3;
      let lo = Infinity; for (const dz of [-0.35, 0, 0.35]) { const h = probe(S, s.x, zc + dz * Math.min(len, s.b.z1 - s.b.z0)); if (h) lo = Math.min(lo, h[0]); }
      if (lo === Infinity) lo = s.b.lo;
      const pyl = PYL_H + (o.drop || 0) + r * 0.4;
      slots.push({ x: s.x * sd, y: lo - pyl - r, z: zc, kind, len, r, pyl, top: lo });
    }
    // belly: the remaining rounds in pairs either side of the keel, plus one on the centreline when odd
    const left = K.n - slots.length;
    if (left > 0) {
      const bx = Math.max(0.35, Math.min(root * 0.45, 0.85));
      const zm = (d.minZ + d.maxZ) / 2;
      for (let i = 0; i < left; i++) {
        const kind = kindAt(), len = lenOf(kind), r = rOf(kind);
        const pairIdx = Math.floor(i / 2), sd = left - i === 1 && left % 2 ? 0 : i % 2 ? 1 : -1;
        const z = zm - len * 0.6 + pairIdx * len * 1.08;
        const x = bx * sd;
        const h = probe(S, Math.abs(x) + 0.01, z);
        const lo = h ? h[0] : d.minY + 0.5;
        slots.push({ x, y: lo - r - 0.05, z, kind, len, r, pyl: 0, top: lo });
      }
    }
    // the loaded count per kind can't exceed the stations of that kind
    return slots.slice(0, K.n);
  }

  /* ---------- the rack on a jet ---------- */
  /** aircraft.js: give a freshly built airframe its missiles (all loaded). */
  W.rack = function (g, id) {
    const spec = RJ.AIRCRAFT[id];
    if (!spec || spec.x99 || !spec.msl || !spec.msl.n || !RJ.missileFx || !RJ.missileFx.railGeo) return null;
    const K = kinds(spec), R = new THREE.Group(); R.name = "rjRack"; R.userData.rjRack = true;
    g.add(R);
    const n = K.n, rk = { g, id, R, n, K, slots: [], meshes: {}, src: undefined, ready: false };
    // one instanced mesh per missile type: heat seekers and this jet's radar type, plus the pylons
    for (const [kind, type] of [["ir", "ir"], ["radar", K.rt]]) {
      if (!K[kind]) continue;
      const im = new THREE.InstancedMesh(RJ.missileFx.railGeo(type), rackMat, n);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.castShadow = true; im.frustumCulled = false;
      for (let i = 0; i < n; i++) im.setMatrixAt(i, ZERO);
      R.add(im); rk.meshes[kind] = im;
    }
    const pg = new THREE.BoxGeometry(1, 1, 1);
    rk.pyl = new THREE.InstancedMesh(pg, pylMat, n); rk.pyl.frustumCulled = false; rk.pyl.castShadow = true;
    for (let i = 0; i < n; i++) rk.pyl.setMatrixAt(i, ZERO);
    R.add(rk.pyl);
    // lay out on first draw, and again once the real (glTF) skin has replaced the stand-in
    rk.pyl.onBeforeRender = () => { if (rk.src !== (g.userData.gltf || null)) relayout(rk); };
    hideUD(g, "rack", rk);
    return rk;
  };
  function relayout(rk) {
    const g = rk.g, src = g.userData.gltf || null, key = rk.id + (src ? ":gltf" : ":proc") + (g.userData.livery || "");
    rk.src = src;
    const L = LAYOUTS[key] || (LAYOUTS[key] = layout(g, rk.id));
    const old = rk.slots;
    rk.slots = L.map((s, i) => Object.assign({}, s, { loaded: old[i] ? old[i].loaded : true, t: old[i] ? old[i].t : 0, idx: i }));
    // mixed loadouts whose wing stations ran out: make sure each kind has at least its own instanced mesh
    rk.ready = true;
    draw(rk);
  }
  function draw(rk) {
    const S = rk.slots;
    for (const kind in rk.meshes) {
      const im = rk.meshes[kind];
      for (let i = 0; i < rk.n; i++) {
        const s = S[i];
        if (!s || s.kind !== kind || !s.loaded || rk.custom) { im.setMatrixAt(i, ZERO); continue; }
        _m.compose(_p.set(s.x, s.y, s.z), _q.set(0, 0, 0, 1), _s.set(1, 1, 1)); im.setMatrixAt(i, _m);
      }
      im.instanceMatrix.needsUpdate = true;
    }
    for (let i = 0; i < rk.n; i++) {
      const s = S[i];
      if (!s || !s.pyl) { rk.pyl.setMatrixAt(i, ZERO); continue; }
      _m.compose(_p.set(s.x, s.y + s.r + s.pyl / 2 + 0.02, s.z), _q.set(0, 0, 0, 1), _s.set(0.07, s.pyl + 0.05, Math.min(s.len * 0.55, 1.9))); rk.pyl.setMatrixAt(i, _m);
    }
    rk.pyl.instanceMatrix.needsUpdate = true;
    // the player's selected missile model instead of the stock one
    if (rk.custom) for (const s of S) {
      if (!s.grp) { s.grp = new THREE.Group(); rk.R.add(s.grp); const m = W.model(rk.custom); if (m) s.grp.add(m); }
      s.grp.position.set(s.x, s.y - Math.max(0, (rk.custom.o.r || 0.09) - s.r), s.z); s.grp.visible = s.loaded; // its own size: a fat one hangs lower
    }
  }
  /** The loaded count per kind the jet should show now. */
  const KINDS = ["ir", "radar"];
  function want(ac) {
    const C = RJ.combat;
    return C && C.avail ? C.avail(ac) : { ir: 0, radar: ac.missiles };
  }
  const infinite = (ac) => ac.isPlayer && RJ.game && RJ.game.mode && RJ.game.mode.infMsl;
  /** combat.js, every step: pylons follow the jet's missiles (rearm, respawn) and reload in unlimited modes. */
  W.rackUpdate = function (ac, dt) {
    const rk = ac.mesh && ac.mesh.userData.rack;
    if (!rk || !rk.ready) return;
    if (ac._wpn && rk.custom !== ac._wpn) { rk.custom = ac._wpn; W.load().then(() => { for (const s of rk.slots) if (s.grp) { rk.R.remove(s.grp); s.grp = null; } draw(rk); }); }
    let dirty = false;
    if (infinite(ac)) {
      for (const s of rk.slots) if (!s.loaded && (s.t -= dt) <= 0) { s.loaded = true; dirty = true; }
    } else {
      const w = want(ac, rk), S = rk.slots;
      if (ac._wpn) { // one kind of missile on every station, whatever each was laid out for
        let have = 0; for (const q of S) if (q.loaded) have++;
        const goal = Math.min(w.ir + w.radar, S.length);
        for (let i = 0; i < S.length && have > goal; i++) if (S[i].loaded) { S[i].loaded = false; have--; dirty = true; }
        for (let i = S.length - 1; i >= 0 && have < goal; i--) if (!S[i].loaded) { S[i].loaded = true; have++; dirty = true; }
      } else for (const kind of KINDS) {
        let have = 0, all = 0;
        for (const q of S) if (q.kind === kind) { all++; if (q.loaded) have++; }
        const goal = Math.min(w[kind], all);
        // too many on the rails (spent without a launch): empty in fire order; too few (rearmed): fill from the back
        for (let i = 0; i < S.length && have > goal; i++) if (S[i].kind === kind && S[i].loaded) { S[i].loaded = false; have--; dirty = true; }
        for (let i = S.length - 1; i >= 0 && have < goal; i--) if (S[i].kind === kind && !S[i].loaded) { S[i].loaded = true; have++; dirty = true; }
      }
    }
    if (dirty) draw(rk);
  };
  /** combat.js, at launch: take the next missile of this kind off its pylon. Returns its world position, or null. */
  W.release = function (ac, kind, out) {
    const rk = ac.mesh && ac.mesh.userData.rack;
    if (!rk || !rk.ready || !rk.slots.length) return null;
    let s = rk.slots.find((q) => q.loaded && q.kind === kind) || rk.slots.find((q) => q.loaded);
    if (!s) return null;
    s.loaded = false; s.t = 3.2 + Math.random() * 0.6; // unlimited missiles: this pylon reloads a few seconds later
    draw(rk);
    ac.mesh.updateMatrixWorld(true);
    return { pos: out.set(s.x, s.y, s.z).applyMatrix4(ac.mesh.matrixWorld), len: s.len, kind: s.kind };
  };
  /** Rack loaded count (tests / HUD cross-check). */
  W.rackCount = (ac) => { const rk = ac.mesh && ac.mesh.userData.rack; return rk ? rk.slots.filter((s) => s.loaded).length : null; };
})(window.RJ);

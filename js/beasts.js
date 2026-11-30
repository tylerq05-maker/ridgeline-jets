/* Jet City — BEAST HUNT: colossal tailed beasts, one to nine tails, each more powerful than the last.
 * Each beast is a rigged, animated model scaled to kilometres, with its own way of fighting:
 *   1 Cinderhound  (desert)   a stalker: circles you on the ground, fire breath, homing cinders, leaps at low jets
 *   2 Riftmoth     (clouds)   sky artillery: crossing beams from its two tails, HUD-scrambling dust, wing gusts
 *   4 Ironback     (mountains) a juggernaut: charges the valleys, boulder flak, quake slams, four mace tails
 *   5 Voltgeist    (New York) a hunter: teleports between towers, homing ball lightning, chain lightning, storms
 *   6 Mirrorwing   (San Francisco) an aerial duellist: chases you like a fighter, reflects missiles, vortex, mirror twins
 * Weak points (tails, hearts, eyes, rods, throats) are combat targets: lock them, shoot them, break them off. Breaking a
 * tail takes away the attack it powers. Below 60 % and 30 % health a beast changes stage and fights harder.
 * Damage to the beast's body is mostly absorbed by its hide; weak points take full damage (some only while exposed).
 * The beasts plug into the normal combat systems through light "part" objects that look like aircraft to combat.js
 * (missiles, guns, lock-on, HUD and target cycling all work on them). Models (CC BY 4.0) are credited in-game. */
(function (RJ) {
  "use strict";
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), DEG = Math.PI / 180, TAU = Math.PI * 2;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const R = (a) => (Math.random() - 0.5) * 2 * a;
  const BH = (RJ.beasts = { list: [], hazards: [] });
  const tv = V3(), tv2 = V3(), tv3 = V3(), tq = new THREE.Quaternion();
  const M = RJ.modes;

  /* ======================= THE BEASTS ======================= */
  const DIR = "assets/beasts/";
  BH.DEFS = [
    { id: "cinderhound", tails: 1, name: "Cinderhound", title: "The Ember Wolf", file: "cinderhound.glb", kind: "walker",
      arena: "desert", time: "sunset", weather: "clear", size: 1400, sizeAxis: "z", speed: 70, anim: 0.55, hp: 2400, dmgK: 0.5,
      tint: { color: 0xa08070, emissive: 0xff5a14, glow: 1.1 }, head: /head/i, chest: /spine1|neck/i, tail: null,
      credit: "Hell Wolf by Fubbi / electricToy (CC BY 4.0)", style: "Stalker",
      story: "When the old desert cities burned in the Glass War, the fires never fully went out. Something crawled from the coals of the deepest one: a wolf of cooling cinder and bone, fourteen hundred metres from snout to tail, still smouldering. Nomads say it hunts by the heat of engines, that it can smell a jet's afterburner forty kilometres away, and that its single tail is the last flame of a city that refused to die. It has never lost a hunt. It has also never been hunted.",
      brief: "Cinderhound, sir. Fourteen hundred metres of burning wolf. It circles low and hunts by heat. Watch for the chest glow before it breathes fire, and stay high when it crouches: it can leap.",
      sig: "Circles you at ground level, then pounces." },
    { id: "riftmoth", tails: 2, name: "Riftmoth", title: "The Lantern of the Rift", file: "riftmoth.glb", kind: "flyer",
      arena: "clouds", time: "afternoon", weather: "cloudsea", size: 2000, sizeAxis: "x", speed: 80, anim: 0.4, hp: 3000, dmgK: 0.6, alt: 1800,
      tint: { color: 0x9feaff, emissive: 0x6fe7ff, glow: 0.75, mix: 0.0, metal: 0.35, rough: 0.25, desat: 1 }, head: /neck_end|neck/i, chest: /chest/i,
      credit: "Animated Flying Fluttering Butterfly Loop by LasquetiSpice (CC BY 4.0)", style: "Sky artillery",
      story: "High above the cloud sea there is a tear in the sky that only opens at noon, and once a century something flies out of it. Pilots who have seen the Riftmoth describe crystal wings two kilometres across, scales that hum like a radio between stations, and two long tails trailing light like comets. Its dust scrambles every instrument it touches. The last squadron sent to drive it back came home flying by compass and stopwatch, and only half of them came home.",
      brief: "The Riftmoth, sir. It keeps its distance and turns the sky into a firing range. Its two tails fire crossing beams: fly through the gap, not along them. And stay out of its dust, it blinds our sensors.",
      sig: "Keeps its distance and controls the sky." },
    { id: "ironback", tails: 4, name: "Ironback", title: "The Mountain That Walks", file: "ironback.glb", kind: "walker",
      arena: "mountains", time: "noon", weather: "scattered", size: 2200, sizeAxis: "z", speed: 150, anim: 0.7, hp: 3800, dmgK: 0.7,
      tint: { color: 0xa8b2bc, emissive: 0xff7a1a, glow: 0.22, mix: 0.0, metal: 0.45, rough: 0.5, desat: 0.65 }, head: /^Head/i, chest: /Spine2/i, tail: /^Tail/i,
      credit: "Animated 3D Grey Rhino Running Loop by LasquetiSpice (CC BY 4.0)", style: "Juggernaut",
      story: "Geologists spent forty years mapping a ridge in the high range that moved four centimetres a year. Then one spring it moved four kilometres in an afternoon. Ironback is a rhinoceros the size of a mountain, armoured in plates of raw ore, dragging four tails tipped with iron maces that it swings like flails. It does not hunt. It charges. Whatever is in front of it when it charges, valley, village or jet, simply stops being there.",
      brief: "Ironback, sir. Over two kilometres of armoured rhino. Its hide shrugs off almost everything, so break the four mace tails first. Stay above six hundred metres when it rears up: the slam sends a shockwave through the valley.",
      sig: "Charges the valleys; punishes anyone flying low." },
    { id: "voltgeist", tails: 5, name: "Voltgeist", title: "The Storm Cat", file: "voltgeist.glb", kind: "walker",
      arena: "nyc", time: "night", weather: "storm", size: 2600, sizeAxis: "z", speed: 70, anim: 0.8, hp: 4400, dmgK: 0.75,
      tint: { color: 0xc8dcff, emissive: 0x7fd0ff, glow: 0.8, mix: 0.0, desat: 0.55 }, head: /c_head/i, chest: /c_chest/i, tail: /c_tail_0[0-7]/i,
      credit: "White Tiger (Rigged Animated) by CGJAY1111 (CC BY 4.0)", style: "Hunter",
      story: "During the great blackout, every lightning rod in the city took a strike at the same second, and the power that came down never went back up. It gathered between the towers into a tiger two and a half kilometres long, its stripes made of arcs and its five tails crowned with lightning rods. Voltgeist does not walk between skyscrapers. It flashes from one to the next, faster than radar can follow, and it hunts anything that flies with a battery in it.",
      brief: "Voltgeist, sir. A tiger made of lightning, and it teleports. When you hear the crackle, it's about to vanish: be ready to hit it the moment it reappears. Chaff will throw off its ball lightning. Keep well clear of it, or it will arc straight into us.",
      sig: "Teleports between towers and strikes from where you aren't looking." },
    { id: "mirrorwing", tails: 6, name: "Mirrorwing", title: "The Glass Serpent", file: "mirrorwing.glb", kind: "flyer",
      arena: "sf", time: "golden", weather: "scattered", size: 3200, sizeAxis: "x", speed: 260, anim: 0.7, hp: 5000, dmgK: 0.8, alt: 1600, chaser: true,
      tint: { color: 0xdce8f0, emissive: 0xa8f0ff, glow: 0.25, metal: 0.85, rough: 0.18, mix: 0.0, desat: 0.75 }, head: /^head/i, chest: /spine_04|spine_03/i, tail: /tail/i,
      credit: "Animated Dragon Three Motion Loops by LasquetiSpice (CC BY 4.0)", style: "Aerial duellist",
      story: "Sailors in the bay used to say that on clear evenings you could see two suns setting, and the second one was flying. Mirrorwing is a winged serpent more than three kilometres across whose scales are polished like mirrors. It fights like a fighter pilot, and the best ones say it learned by watching them. Fire a missile at it and it may send that missile straight back. Chase it and you may find you are chasing your own reflection.",
      brief: "Mirrorwing, sir. It flies like a fighter and its scales reflect missiles while they shine: use the gun then. Its throat is only exposed head-on. Watch out for its twins: only the real one casts a shadow.",
      sig: "Dogfights you, reflects missiles, splits into mirror twins." },
    { id: "hivecrown", tails: 7, name: "Hivecrown", title: "The Mantis Queen", file: "hivecrown.glb", kind: "walker",
      arena: "nyc", time: "noon", weather: "scattered", size: 2400, sizeAxis: "y", speed: 55, anim: 0.6, hp: 5600, dmgK: 0.85,
      tint: { color: 0xb4e48a, emissive: 0xc8ff3a, glow: 0.35, mix: 0.0, rough: 0.45, metal: 0.15, desat: 0.55 }, head: /Head/i, chest: /Spine2/i, tail: /Hips/i,
      credit: "Mantis by Seyquil / Leyde (CC BY 4.0)", style: "Swarm queen",
      story: "The first hive was found in the foundations of a skyscraper that had been sinking a centimetre a day for a hundred years. The second was found in the next one. By the time the city understood, every tower in midtown was hollow, and the queen stood up. Hivecrown is a mantis two and a half kilometres tall, its seven tails heavy with living hives. Its scythes cut towers in half. Its swarms hunt anything warm, and the city has learned that the only safe sky is the one without it.",
      brief: "Hivecrown, sir. A mantis taller than any tower here, and each of its seven tails is a hive. Burst the hives to thin out the swarms, flares will pull the drones off you, and don't get in front of those scythes.",
      sig: "Fills the sky with swarms and cuts down anything in reach." },
    { id: "aurelion", tails: 9, name: "Aurelion", title: "The Ninefold, the Last Light", file: "aurelion.glb", kind: "flyer",
      arena: "clouds", time: "sunset", weather: "cloudsea", size: 4200, sizeAxis: "x", speed: 120, anim: 0.5, hp: 8000, dmgK: 0.9, alt: 2200,
      tint: { color: 0xffd28a, emissive: 0xffa02a, glow: 1.0, mix: 0.3, metal: 0.2, rough: 0.35 }, head: /b_Head/i, chest: /B_Spine/i, tail: /B_Tail_0/i,
      credit: "phoenix bird by NORBERTO-3D (CC BY 4.0)", style: "Every style at once",
      story: "Before there were beasts, there was one. When the world was young it split its fire into eight lesser creatures and sent them to the corners of the map to guard them, and kept the ninth flame for itself. Aurelion is a phoenix four kilometres from wingtip to wingtip, and each of its nine tails carries one of its children's powers: ember, light, wind, stone, storm, glass, swarm, cinder and thunder. Every beast you have brought down, it has felt. It is waiting above the clouds at the edge of sunset, and it already knows your name.",
      brief: "This is the last one, sir. Aurelion. Every tail carries the power of a beast we've already beaten. Cut the tails one by one: every tail you sever is one less trick it can use. Good luck. It has been an honour.",
      sig: "Uses the powers of every other beast, one per tail." }
  ];
  // the tails still to come (models not in yet): shown on the Beast Hunt screen with their legend
  BH.SOON = [
    { tails: 3, name: "Tidewyrm", title: "The Drowned Coil", story: "An armoured sea eel two kilometres long that rings ships in its three tails before it strikes." },
    { tails: 8, name: "Obsidian Titan", title: "The Furnace Bull", story: "A lava golem in the shape of a bull, eight volcanic chimneys on its back, standing in the bay as the water boils." }
  ];
  const byId = (id) => BH.DEFS.find((d) => d.id === id);

  /* ======================= PROGRESS ======================= */
  function P() { const p = RJ.progress.beasts || (RJ.progress.beasts = { beaten: {} }); p.beaten = p.beaten || {}; return p; }
  BH.unlocked = (i) => i === 0 || !!P().beaten[BH.DEFS[i - 1].id];
  for (const d of BH.DEFS) RJ.PAINTS["beast_" + d.id] = { name: "Beast: " + d.name, body: d.tint.color, trim: d.tint.emissive, accent: d.tint.emissive, hidden: !P().beaten[d.id] };

  /* ======================= PARTS: what combat.js sees ======================= */
  /* A weak point or the beast's body, shaped like an aircraft for the combat systems (targeting, missiles, bullets,
   * HUD). Damage goes to the beast; collisions with it only ever hurt the jet. */
  let partUid = 900000;
  class Part {
    constructor(beast, o) {
      this.beast = beast; this.uid = partUid++; this.beastPart = true;
      this.id = "beast"; this.callsign = o.name; this.name = o.name; this.team = "red"; this.isPlayer = false;
      this.weak = !!o.weak; this.core = !!o.core; this.power = o.power || null; this.mult = o.mult != null ? o.mult : 1; this.tag = o.tag || null;
      this.hp = this.maxHp = o.hp || 1; this.alive = true; this.state = "flying"; this.broken = false;
      this.radius = o.r; this.bone = o.bone || null; this.off = o.off ? V3(...o.off) : V3(); this.frac = o.frac || null;
      this.pos = V3(); this.vel = V3(); this.q = new THREE.Quaternion(); this.fwd = V3(0, 0, -1); this.up = V3(0, 1, 0); this.right = V3(1, 0, 0);
      this.speed = 0; this.agl = 1000; this.g = 1; this.aoa = 0; this.mach = 0; this.throttle = 0; this.abLevel = 0; this.time = 0;
      this.spec = { id: "beast", short: o.name.toUpperCase(), name: o.name, hp: this.maxHp, stealth: 1, radar: 0, gun: null, msl: { n: 0 }, flares: 0, flight: { model: "beast", vmax: 300, vstall: 10, gmax: 3 }, colors: { body: 0x555555 } };
      this.input = { guns: false }; this.ctl = { pitch: 0, roll: 0, yaw: 0 }; this.missiles = 0; this.bombs = 0; this.flares = 0;
      this.incoming = []; this.lockedByT = 0; this.lockT = 0; this.locked = false; this.target = null;
      this.stats = { shots: 0, hits: 0, msl: 0, mslHits: 0, kills: 0, flares: 0, dmgTaken: 0, dmgDealt: 0 };
      this.mesh = new THREE.Group(); this.mesh.visible = false;
      this.vis = { dims: { len: o.r * 2, span: o.r * 2, height: o.r }, flames: [], nozzles: [], tips: [] };
      this._wkPrep = true; this.lastHitBy = null; this.lastHitAt = -99;
    }
    update(dt) { this.time += dt; }
    updateVisual() { }
    syncMesh() { }
    updateBasis() { }
    dispose() { }
    get bank() { return 0; }
    get heading() { return 0; }
    get onGround() { return false; }
    damage(amount, attacker, kind) { if (this.alive) this.beast.hit(this, amount, attacker, kind); }
    destroy() { /* only the beast decides when a part breaks; collisions only hurt the jet */ }
  }

  /* ======================= LOADING ======================= */
  const skel = () => THREE.SkeletonUtils ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement("script"); s.src = "js/vendor/SkeletonUtils.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
  const loaded = {};
  BH.load = function (def) {
    if (!loaded[def.id]) loaded[def.id] = Promise.all([RJ.models.load(DIR + def.file), skel()]).then(([src]) => src);
    return loaded[def.id];
  };
  /** Bounding box of the model as posed by its skeleton (raw skinned vertices are often not to scale). */
  function posedBox(o) {
    o.updateMatrixWorld(true);
    const box = new THREE.Box3(), v = V3();
    o.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const P = m.geometry.attributes.position, step = Math.max(1, Math.floor(P.count / 2500));
      if (m.isSkinnedMesh && m.skeleton) m.skeleton.update();
      for (let i = 0; i < P.count; i += step) {
        v.fromBufferAttribute(P, i);
        if (m.isSkinnedMesh) { if (m.applyBoneTransform) m.applyBoneTransform(i, v); else if (m.boneTransform) m.boneTransform(i, v); }
        v.applyMatrix4(m.matrixWorld);
        box.expandByPoint(v);
      }
    });
    return box;
  }
  /** A posed, tinted, scaled instance: { root, model, mixer, bones, mats, dims } (nose toward -Z, feet at y = 0). */
  function instance(def, src) {
    const skin = THREE.SkeletonUtils.clone(src);
    const mats = [];
    skin.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
      const conv = (m) => {
        const T = def.tint;
        const n = new THREE.MeshStandardMaterial({ name: m.name, map: m.map || null, normalMap: m.normalMap || null, color: new THREE.Color(T.color), roughness: T.rough != null ? T.rough : 0.72, metalness: T.metal != null ? T.metal : 0.05,
          emissive: new THREE.Color(T.emissive), emissiveMap: m.map || null, emissiveIntensity: T.glow, transparent: !!m.transparent, alphaTest: m.alphaTest || 0, side: THREE.DoubleSide });
        if (+THREE.REVISION < 129 && o.isSkinnedMesh) n.skinning = true; // r128 (the Claude app build) needs the flag
        if (T.desat) {
          // recolour without losing detail: the texture is desaturated to its brightness, then takes the beast's colour
          n.onBeforeCompile = (sh) => {
            sh.uniforms.rjDesat = { value: T.desat };
            sh.fragmentShader = "uniform float rjDesat;\n" + sh.fragmentShader
              .replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, diffuse * dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)) * 2.4, rjDesat);")
              .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance = mix(totalEmissiveRadiance, emissive * dot(totalEmissiveRadiance, vec3(0.333)) / max(dot(emissive, vec3(0.333)), 1e-3), rjDesat);");
          };
          n.customProgramCacheKey = () => "rjBeastDesat";
        }
        if (n.map) n.color.lerp(new THREE.Color(0xffffff), T.mix != null ? T.mix : 0.35);
        mats.push(n);
        return n;
      };
      o.material = Array.isArray(o.material) ? o.material.map(conv) : conv(o.material);
    });
    if (RJ.lighting && RJ.lighting.track) RJ.lighting.track(mats);
    const bones = {};
    skin.traverse((o) => { if (o.isBone || o.type === "Bone" || /jnt|joint|bip|spine|head|tail|neck|root/i.test(o.name || "")) bones[o.name] = o; });
    const find = (re) => { if (!re) return null; for (const k in bones) if (re.test(k)) return bones[k]; return null; };
    const findAll = (re) => { const out = []; if (!re) return out; for (const k in bones) if (re.test(k)) out.push(bones[k]); return out; };
    // orient: head toward -Z
    const model = new THREE.Group(); model.add(skin);
    skin.updateMatrixWorld(true);
    const bb0 = posedBox(skin), c0 = bb0.getCenter(V3());
    const hb = find(def.head);
    let yaw = 0;
    if (hb) {
      const hp = hb.getWorldPosition(V3()).sub(c0); hp.y = 0;
      if (hp.lengthSq() > 1e-9) yaw = Math.atan2(hp.x, hp.z) + Math.PI; // rotate the head direction onto -Z
      skin.rotation.y = -yaw;
    }
    skin.updateMatrixWorld(true);
    const bb = posedBox(skin), sz = bb.getSize(V3());
    const ref = def.sizeAxis === "x" ? sz.x : def.sizeAxis === "y" ? sz.y : sz.z, s = def.size / Math.max(ref, 1e-6);
    model.scale.setScalar(s);
    const c = bb.getCenter(V3());
    skin.position.set(-c.x, def.kind === "walker" ? -bb.min.y : -c.y, -c.z);
    const root = new THREE.Group(); root.add(model);
    const mixer = new THREE.AnimationMixer(skin);
    const clip = (src.animations || [])[0];
    if (clip) { const a = mixer.clipAction(clip); a.play(); }
    return { root, model, skin, mixer, bones, find, findAll, mats, dims: { len: sz.z * s, span: sz.x * s, height: sz.y * s } };
  }

  /* ======================= EFFECT MESHES ======================= */
  const addMat = (c, o) => new THREE.MeshBasicMaterial(Object.assign({ color: c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }, o || {}));
  const GEO = {};
  function geo() {
    if (GEO.beam) return GEO;
    GEO.beam = new THREE.CylinderGeometry(1, 1, 1, 14, 1, true); GEO.beam.rotateX(Math.PI / 2); GEO.beam.translate(0, 0, -0.5); // along -Z from the origin
    GEO.cone = new THREE.CylinderGeometry(1, 0.08, 1, 18, 1, true); GEO.cone.rotateX(Math.PI / 2); GEO.cone.translate(0, 0, -0.5);
    GEO.ball = new THREE.SphereGeometry(1, 16, 12);
    GEO.ring = new THREE.TorusGeometry(1, 0.035, 8, 96); GEO.ring.rotateX(Math.PI / 2);
    GEO.seg = new THREE.CylinderGeometry(0.6, 1, 1, 10, 1); GEO.seg.rotateX(Math.PI / 2); GEO.seg.translate(0, 0, -0.5);
    GEO.spike = new THREE.ConeGeometry(1, 2.4, 8); GEO.spike.rotateX(-Math.PI / 2);
    return GEO;
  }
  function beamMesh(color, core) {
    const g = new THREE.Group();
    const outer = new THREE.Mesh(geo().beam, addMat(color, { opacity: 0.55 }));
    const inner = new THREE.Mesh(geo().beam, addMat(core || 0xffffff, { opacity: 0.95 })); inner.scale.set(0.35, 0.35, 1);
    outer.frustumCulled = inner.frustumCulled = false;
    g.add(outer, inner); g.userData.outer = outer; g.userData.inner = inner;
    RJ.scene.add(g); g.visible = false;
    return g;
  }
  /** Point a beam group from a toward direction d with length L and radius r. */
  function setBeam(g, a, d, L, r, op) {
    g.position.copy(a); tq.setFromUnitVectors(tv3.set(0, 0, -1), d); g.quaternion.copy(tq);
    g.scale.set(r, r, L); g.visible = true;
    if (op != null) { g.userData.outer.material.opacity = 0.55 * op; g.userData.inner.material.opacity = 0.95 * op; }
  }
  /** Distance from point p to the segment a + d*[0, L]. */
  function segDist(p, a, d, L) { const t = RJ.clamp(tv3.copy(p).sub(a).dot(d), 0, L); return tv3.copy(a).addScaledVector(d, t).distanceTo(p); }

  /* ======================= HAZARDS (projectiles, rings) ======================= */
  /* kind: "ball" (homing glowing projectile; decoy: flares | chaff | null), "flak" (bursts near the jet),
   * "ring" (expanding ground shockwave), "strike" (lightning from the sky at a marked spot) */
  function hazard(h) {
    h.t = 0;
    if (h.kind === "ball" || h.kind === "flak") {
      const m = new THREE.Mesh(geo().ball, addMat(h.color || 0xff8040, { opacity: 0.95 })); m.scale.setScalar(h.r * 0.6); m.frustumCulled = false;
      const glow = new THREE.Mesh(geo().ball, addMat(h.color || 0xff8040, { opacity: 0.3 })); glow.scale.setScalar(h.r * 1.6); m.add(glow);
      if (h.rock) { m.material = new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.9, emissive: 0xff6a20, emissiveIntensity: 0.4 }); glow.material.opacity = 0.12; }
      h.mesh = m; RJ.scene.add(m);
    } else if (h.kind === "ring") {
      const m = new THREE.Mesh(geo().ring, addMat(h.color || 0xffd090, { opacity: 0.8 })); m.frustumCulled = false; h.mesh = m; RJ.scene.add(m);
    } else if (h.kind === "strike") {
      const m = new THREE.Mesh(geo().ring, addMat(0xffffff, { opacity: 0.9 })); m.scale.setScalar(h.r); m.position.copy(h.pos); m.frustumCulled = false; h.mesh = m; RJ.scene.add(m);
    }
    BH.hazards.push(h);
    return h;
  }
  function killHazard(i) { const h = BH.hazards[i]; if (h.mesh) { RJ.scene.remove(h.mesh); } if (h.bolt) RJ.scene.remove(h.bolt); BH.hazards.splice(i, 1); }
  function hurt(pl, dmg, by, why) {
    if (!pl || !pl.alive || dmg <= 0) return;
    pl.damage(dmg * (by && by.def && by.def.dmgK != null ? by.def.dmgK : 1), by && by.core ? by.core : null, "beast");
    BH.lastHit = why;
  }
  function lightning(a, b, color, w) {
    // a jagged bolt as a thin additive tube made of segments, gone the next frame or two
    const pts = [], n = 10;
    for (let i = 0; i <= n; i++) { const p = V3().lerpVectors(a, b, i / n); if (i && i < n) p.add(V3(R(1), R(1), R(1)).multiplyScalar(a.distanceTo(b) * 0.035)); pts.push(p); }
    const g = new THREE.Group();
    for (let i = 0; i < n; i++) {
      const s = new THREE.Mesh(geo().beam, addMat(color || 0xbfe8ff, { opacity: 0.95 })); s.frustumCulled = false;
      const d = tv.copy(pts[i + 1]).sub(pts[i]); const L = d.length(); d.normalize();
      s.position.copy(pts[i]); s.quaternion.setFromUnitVectors(tv2.set(0, 0, -1), d); s.scale.set(w || 6, w || 6, L); g.add(s);
    }
    RJ.scene.add(g);
    BH.hazards.push({ kind: "fx", mesh: g, t: 0, life: 0.18 });
    if (RJ.fx) RJ.fx.spark(b, V3());
  }
  function updateHazards(dt, pl) {
    for (let i = BH.hazards.length - 1; i >= 0; i--) {
      const h = BH.hazards[i];
      h.t += dt;
      if (h.kind === "fx") { if (h.t > h.life) killHazard(i); continue; }
      if (h.kind === "ball" || h.kind === "flak") {
        // homing toward the jet, or toward a decoy of the right kind (flares for fire, chaff for lightning)
        let tgt = pl && pl.alive ? pl.pos : null;
        if (h.decoy && !h.decoyed) for (const f of RJ.combat.flares) {
          if (f.owner !== pl || f.life <= 0) continue;
          if ((h.decoy === "chaff") !== !!f.chaff) continue;
          if (f.p.distanceTo(h.pos) < 1300 && Math.random() < 6 * dt) { h.decoyed = f; break; }
        }
        if (h.decoyed) tgt = h.decoyed.life > 0 ? h.decoyed.p : null;
        if (tgt && h.turn) {
          const want = tv.copy(tgt).sub(h.pos).normalize(), sp = h.vel.length(), d = tv2.copy(h.vel).normalize();
          const ang = Math.acos(RJ.clamp(d.dot(want), -1, 1)), mt = h.turn * dt;
          if (ang > 1e-4) d.lerp(want, Math.min(1, mt / ang)).normalize();
          h.vel.copy(d).multiplyScalar(sp);
        }
        if (h.grav) h.vel.y -= RJ.G0 * h.grav * dt;
        h.pos.addScaledVector(h.vel, dt);
        h.mesh.position.copy(h.pos);
        if (RJ.fx && (h.fxT = (h.fxT || 0) - dt) <= 0) {
          h.fxT = 0.05;
          if (h.rock) RJ.fx.smoke(h.pos, tv.copy(h.vel).multiplyScalar(0.1), h.r * 0.9, 0.3, 2.2, 0.45);
          else if (h.decoy === "chaff") RJ.fx.spark(h.pos, tv.copy(h.vel).multiplyScalar(0.2));
          else RJ.fx.fire(h.pos, tv.copy(h.vel).multiplyScalar(0.3), h.r * 0.8);
        }
        const dp = pl && pl.alive ? h.pos.distanceTo(pl.pos) : 1e9;
        const burst = h.kind === "flak" ? dp < h.prox : dp < h.r + 10;
        const gnd = RJ.world.ground(h.pos.x, h.pos.z);
        if (burst || h.t > h.life || h.pos.y < gnd || (h.decoyed && h.decoyed.p.distanceTo(h.pos) < 40)) {
          if (RJ.fx) { RJ.fx.explosion(h.pos, h.kind === "flak" ? 1.4 : 0.9, null); if (h.rock) RJ.fx.debris(h.pos, h.vel, 0.6); }
          RJ.emit("explosion", { pos: h.pos.clone(), big: h.kind === "flak" ? 0.9 : 0.6 });
          if (pl && pl.alive) { const d = h.pos.distanceTo(pl.pos), R0 = h.kind === "flak" ? h.prox * 1.4 : h.r * 2.2; if (d < R0) { hurt(pl, h.dmg * (1 - d / R0 * 0.6), h.beast, h.name); if (h.acid) { pl.acidT = 6; RJ.ui.flash("ACID", "Corroding the airframe", 1, true); } } }
          killHazard(i);
        }
        continue;
      }
      if (h.kind === "ring") {
        const r = h.r0 + h.speed * h.t;
        h.mesh.position.set(h.pos.x, h.pos.y + 20, h.pos.z); h.mesh.scale.set(r, Math.max(30, h.h * 0.15), r);
        h.mesh.material.opacity = 0.85 * (1 - h.t / h.life);
        if (RJ.fx && (h.fxT = (h.fxT || 0) - dt) <= 0) { h.fxT = 0.12; for (let k = 0; k < 6; k++) { const a = Math.random() * TAU, x = h.pos.x + Math.cos(a) * r, z = h.pos.z + Math.sin(a) * r; RJ.fx.dust(V3(x, RJ.world.ground(x, z), z), 1.4); } }
        if (pl && pl.alive && !h.hitDone) {
          const dx = pl.pos.x - h.pos.x, dz = pl.pos.z - h.pos.z, d = Math.hypot(dx, dz);
          if (Math.abs(d - r) < 140 && pl.agl < h.h) { h.hitDone = true; hurt(pl, h.dmg, h.beast, h.name); if (RJ.camKick) RJ.camKick(1.2); pl.pos.y += 25; }
        }
        if (h.t > h.life) killHazard(i);
        continue;
      }
      if (h.kind === "strike") {
        h.mesh.material.opacity = 0.4 + 0.5 * (Math.floor(h.t * 10) % 2);
        if (h.t >= h.delay && !h.fired) {
          h.fired = true;
          lightning(V3(h.pos.x + R(200), h.pos.y + 4000, h.pos.z + R(200)), h.pos, 0xe8f4ff, 14);
          if (RJ.audio.thunder) RJ.audio.thunder(pl ? pl.pos.distanceTo(h.pos) : 3000);
          if (pl && pl.alive) { const d = tv.copy(pl.pos).sub(h.pos); d.y = 0; if (d.length() < h.r && pl.pos.y < h.pos.y + 4200) hurt(pl, h.dmg, h.beast, h.name); }
        }
        if (h.t > h.delay + 0.3) killHazard(i);
      }
    }
  }
  BH.clear = function () { for (let i = BH.hazards.length - 1; i >= 0; i--) killHazard(i); for (const b of BH.list) b.dispose(); BH.list.length = 0; };

  /* ======================= THE BEAST ======================= */
  class Beast {
    constructor(def, inst, pos, yaw) {
      this.def = def; this.I = inst; this.root = inst.root; this.mixer = inst.mixer;
      this.pos = pos.clone(); this.yaw = yaw; this.pitch = 0; this.roll = 0; this.vel = V3(); this.speed = def.speed * 0.5; this.vy = 0;
      this.hp = this.maxHp = def.hp; this.stage = 1; this.alive = true; this.dying = 0; this.t = 0;
      this.L = inst.dims.len; this.S = inst.dims.span; this.H = inst.dims.height;
      this.fwd = V3(0, 0, -1); this.right = V3(1, 0, 0);
      this.attack = null; this.cool = 4; this.glow = 0; this.tellText = ""; this.exposed = false;
      this.parts = []; this.tailFx = []; this.extras = [];
      RJ.scene.add(this.root);
      this.build();
      this.place();
    }
    /** Weak points and the body, per beast. */
    build() {
      const d = this.def, I = this.I, L = this.L, H = this.H, S = this.S;
      const part = (o) => { const p = new Part(this, o); this.parts.push(p); RJ.combat.add(p); return p; };
      // the body: a big, armoured target in the chest (damage mostly absorbed)
      this.core = part({ name: d.name, r: Math.max(L, S) * 0.12, bone: I.find(d.chest), hp: d.hp, mult: 0.5, core: true });
      const head = I.find(d.head);
      if (d.id === "cinderhound") {
        this.heart = part({ name: "Ember Heart", r: L * 0.05, bone: I.find(d.chest), off: [0, -H * 0.08, -L * 0.06], hp: 900, weak: true, mult: 0.25, tag: "heart" });
        this.tailP = part({ name: "Cinder Tail", r: L * 0.045, frac: "tail", hp: 700, weak: true, tag: "tail" });
        this.procTails(1, 0xff6a20, L * 0.42, L * 0.03);
      } else if (d.id === "riftmoth") {
        const wings = I.findAll(/wings0[45]_jnt|wings0[78]_jnt/i);
        const byName = (re) => wings.find((b) => re.test(b.name)) || null;
        this.eyes = [part({ name: "Left Wing Eye", r: S * 0.05, bone: byName(/l_frnt_wings0[78]/i) || head, hp: 650, weak: true, tag: "eye" }), part({ name: "Right Wing Eye", r: S * 0.05, bone: byName(/r_frnt_wings0[78]/i) || head, hp: 650, weak: true, tag: "eye" })];
        this.procTails(2, 0x8ff0ff, S * 0.45, S * 0.018);
        this.tailPs = [part({ name: "Left Tail", r: S * 0.04, frac: "tail0", hp: 800, weak: true, tag: "tail" }), part({ name: "Right Tail", r: S * 0.04, frac: "tail1", hp: 800, weak: true, tag: "tail" })];
      } else if (d.id === "ironback") {
        this.procTails(4, 0xffa040, L * 0.32, L * 0.025, true);
        this.maces = [0, 1, 2, 3].map((k) => part({ name: `Mace Tail ${k + 1}`, r: L * 0.04, frac: "tail" + k, hp: 650, weak: true, tag: "tail" }));
        this.hide = part({ name: "Ore Plates", r: L * 0.07, bone: I.find(/Spine1/i), off: [0, H * 0.12, 0], hp: 1600, weak: true, mult: 0.1, tag: "plates" });
      } else if (d.id === "voltgeist") {
        const sp = I.findAll(/c_spine_0[0-3]|c_tail_0[1357]/i);
        this.procRods(5, sp);
        this.rods = [0, 1, 2, 3, 4].map((k) => part({ name: `Lightning Rod ${k + 1}`, r: L * 0.03, frac: "rod" + k, hp: 520, weak: true, tag: "tail" }));
        this.heart = part({ name: "Storm Heart", r: L * 0.04, bone: I.find(d.chest), off: [0, 0, -L * 0.02], hp: 1200, weak: true, mult: 0.3, tag: "heart" });
      } else if (d.id === "mirrorwing") {
        this.throat = part({ name: "Throat", r: S * 0.03, bone: head ? head.parent : null, hp: 1500, weak: true, mult: 0.2, tag: "throat" });
        this.procTails(6, 0xbff6ff, S * 0.2, S * 0.008);
        this.tailPs = [0, 1, 2, 3, 4, 5].map((k) => part({ name: `Glass Tail ${k + 1}`, r: S * 0.02, frac: "tail" + k, hp: 420, weak: true, tag: "tail" }));
      }
      else if (d.id === "hivecrown") {
        this.procTails(7, 0xc8ff3a, L * 0.35 + H * 0.15, Math.max(L, H) * 0.012, "sac");
        this.hives = [0, 1, 2, 3, 4, 5, 6].map((k) => part({ name: `Hive ${k + 1}`, r: Math.max(L, H) * 0.03, frac: "tail" + k, hp: 520, weak: true, tag: "tail" }));
        this.heart = part({ name: "Crown", r: Math.max(L, H) * 0.035, bone: head, hp: 1500, weak: true, mult: 0.25, tag: "heart" });
        this.arms = [I.find(/LeftHand_/i), I.find(/RightHand_/i)];
      } else if (d.id === "aurelion") {
        const P9 = [["Ember", 0xff6a20, "breath"], ["Light", 0x8ff0ff, "crossbeam"], ["Wind", 0xd0f0ff, "vortex"], ["Stone", 0xc08a50, "flak"], ["Storm", 0x9fd4ff, "bolts"],
          ["Glass", 0xe8ffff, "beam"], ["the Hive", 0xc8ff3a, "swarm"], ["Cinder", 0xff3a10, "volley"], ["Thunder", 0xffffff, "storm"]];
        this.powers = P9;
        for (let k = 0; k < 9; k++) this.procTails(1, P9[k][1], S * 0.32, S * 0.008);
        this.tailFx.forEach((T, k) => (T.spread = (k - 4) * 0.55));
        this.tailPs = P9.map((p, k) => part({ name: `Tail of ${p[0]}`, r: S * 0.018, frac: "tail" + k, hp: 700, weak: true, tag: "tail", power: p[2] }));
        this.heart = part({ name: "Heart of the Sun", r: S * 0.03, bone: I.find(d.chest), hp: 3000, weak: true, mult: 0.2, tag: "heart" });
      }
      this.headB = head;
    }
    /** Procedural glowing tails: chains of segments that trail and swing behind an anchor. */
    procTails(n, color, len, rad, mace) {
      const tb = this.I.find(this.def.tail) || this.I.find(/pelvis/i) || this.I.find(/hip/i) || this.I.find(/spine/i);
      for (let k = 0; k < n; k++) {
        const segs = 9, g = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x2a2624, emissive: color, emissiveIntensity: 1.2, roughness: 0.6 });
        const ms = [];
        for (let i = 0; i < segs; i++) { const m = new THREE.Mesh(geo().seg, mat); m.frustumCulled = false; m.castShadow = true; g.add(m); ms.push(m); }
        let tip = null;
        if (mace === "sac") { tip = new THREE.Mesh(geo().ball, new THREE.MeshStandardMaterial({ color: 0x4a5a20, emissive: color, emissiveIntensity: 0.9, roughness: 0.4, transparent: true, opacity: 0.92 })); g.add(tip); }
        else if (mace) { tip = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x3b3632, metalness: 0.7, roughness: 0.4, emissive: color, emissiveIntensity: 0.4 })); tip.castShadow = true; g.add(tip);
          for (let s = 0; s < 6; s++) { const sp = new THREE.Mesh(geo().spike, tip.material); sp.position.set(...[[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][s]); sp.lookAt(sp.position.clone().multiplyScalar(2)); sp.scale.setScalar(0.45); tip.add(sp); } }
        RJ.scene.add(g);
        const pts = []; for (let i = 0; i <= segs; i++) pts.push(V3());
        this.tailFx.push({ g, ms, tip, pts, vel: pts.map(() => V3()), len, rad, anchor: tb, phase: k * 1.3, spread: (k - (n - 1) / 2), mat, alive: true, segs, init: false });
      }
    }
    procRods(n, bones) {
      for (let k = 0; k < n; k++) {
        const mat = new THREE.MeshStandardMaterial({ color: 0x223040, emissive: 0x9fe4ff, emissiveIntensity: 1.6, metalness: 0.8, roughness: 0.3 });
        const g = new THREE.Group(), rod = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.6, 1, 8), mat), orb = new THREE.Mesh(geo().ball, addMat(0xcff3ff, { opacity: 0.8 }));
        rod.position.y = 0.5; orb.position.y = 1.05; orb.scale.setScalar(0.22); g.add(rod, orb); g.scale.setScalar(this.L * 0.09); rod.castShadow = true;
        RJ.scene.add(g);
        this.tailFx.push({ rod: true, g, bone: bones[k % Math.max(1, bones.length)] || this.I.find(/root/i), alive: true, mat, k });
      }
    }
    place() {
      const d = this.def;
      if (d.kind === "walker") this.pos.y = this.groundAt(this.pos);
      this.fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.right.set(-this.fwd.z, 0, this.fwd.x);
      this.root.position.copy(this.pos);
      this.root.rotation.set(0, 0, 0); this.root.rotateY(this.yaw); this.root.rotateX(this.pitch); this.root.rotateZ(this.roll);
      this.root.updateMatrixWorld(true);
    }
    groundAt(p) {
      const L = this.L * 0.3, W = RJ.world;
      return Math.max(W.ground(p.x, p.z), (W.ground(p.x + this.fwd.x * L, p.z + this.fwd.z * L) + W.ground(p.x - this.fwd.x * L, p.z - this.fwd.z * L)) * 0.5) - this.H * 0.02;
    }
    /** Damage arriving on a part. */
    hit(part, amount, attacker, kind) {
      if (!this.alive) return;
      let k = part.mult;
      if (this.def.id === "voltgeist" && this.phaseT > 0) k *= 2; // caught mid-teleport
      if (this.def.id === "ironback" && part.core && this.maces.every((m) => m.broken)) k = 0.45; // plates hanging off
      if (this.def.id === "mirrorwing" && part.tag === "throat" && this.headOn) k = 1;
      if (part.weak && k >= 0.99) k = 1.4; // an exposed weak point: the shot that counts
      const dmg = amount * k;
      if (part.weak && !part.core) { part.hp -= amount * Math.max(k, part.tag === "heart" || part.tag === "throat" ? k : 1); if (part.hp <= 0 && !part.broken) this.breakPart(part, attacker); }
      this.hp -= dmg;
      part.lastHitBy = attacker; part.lastHitAt = this.t;
      if (attacker && attacker.isPlayer) { attacker.stats.dmgDealt += dmg; RJ.emit("hitmarker", part); }
      if (RJ.fx && amount > 20) { RJ.fx.explosion(part.pos, 0.5 + amount / 120, null); RJ.fx.smoke(part.pos, V3(), part.radius * 0.5, 0.2, 4, 0.5); }
      if (this.hp <= 0) this.kill(attacker, kind);
      else this.checkStage();
    }
    breakPart(part, by) {
      part.broken = true; part.alive = false;
      RJ.combat.remove(part);
      this.hp -= this.maxHp * 0.12;
      if (RJ.fx) { RJ.fx.explosion(part.pos, 2.4, null); RJ.fx.debris(part.pos, V3(0, 40, 0), 2); RJ.fx.smokeColumn && RJ.fx.smokeColumn(part.pos, 1.5); }
      RJ.emit("explosion", { pos: part.pos.clone(), big: 2 });
      if (RJ.audio.thunder) RJ.audio.thunder(800);
      const fr = part.frac || "", idx = fr === "tail" ? 0 : fr.startsWith("tail") ? +fr.slice(4) : fr.startsWith("rod") ? +fr.slice(3) : -1;
      const tf = idx >= 0 ? this.tailFx[idx] : null;
      if (tf && tf.alive) this.severTail(tf);
      RJ.ui.flash(part.tag === "tail" ? "TAIL SEVERED" : "WEAK POINT DESTROYED", part.name, 1.6);
      if (RJ.radio) RJ.radio.call("Lead", part.tag === "tail" ? pick(["Tail's off! It's losing power!", "Got the tail!"]) : pick(["Weak point down!", "That hurt it!"]), { voice: false });
      this.roar(0.8);
      RJ.emit("beastPart", { beast: this, part });
    }
    severTail(tf) {
      tf.alive = false;
      // the severed tail falls as a burning ribbon
      const g = tf.g; tf.fallV = V3(R(30), 20, R(30)); tf.falling = true;
      this.extras.push({ g, v: tf.fallV, t: 0, spin: V3(R(0.6), R(0.6), R(0.6)) });
    }
    checkStage() {
      const f = this.hp / this.maxHp, st = f < 0.3 ? 3 : f < 0.6 ? 2 : 1;
      if (st > this.stage) {
        this.stage = st;
        RJ.ui.flash(st === 3 ? `${this.def.name.toUpperCase()} IS ENRAGED` : `${this.def.name.toUpperCase()} · STAGE ${st}`, st === 3 ? "It's throwing everything at you" : "It's fighting harder", 2.2, true);
        this.roar(1.3);
        for (const m of this.I.mats) m.emissiveIntensity = this.def.tint.glow * (1 + st * 0.6);
        if (RJ.companion && RJ.companion.coach) RJ.companion.coach("bStage" + st, 30, 3, st === 3 ? ["It's enraged, sir. Finish it, but carefully.", "Last stage. Everything it has is coming at us."] : ["It's angry now. Expect faster attacks."], "beast stage");
      }
    }
    roar(k) {
      if (RJ.audio.thunder) RJ.audio.thunder(RJ.camera ? Math.max(200, RJ.camera.position.distanceTo(this.pos) * 0.6) : 2000);
      if (RJ.camKick) RJ.camKick(0.5 * (k || 1));
      if (RJ.bfm) RJ.bfm.rumble(0.6 * (k || 1), 0.8, 500);
    }
    kill(by, kind) {
      if (!this.alive) return;
      this.alive = false; this.dying = 0.0001; this.hp = 0; this.attack = null;
      for (const p of this.parts) { if (p.alive) { p.alive = false; RJ.combat.remove(p); } }
      this.core.alive = false; this.core.state = "falling";
      RJ.emit("destroyed", { ac: this.core, by: by && by.isPlayer ? by : (RJ.game.mode && RJ.game.mode.player), cause: kind === "gun" ? "gun" : "missile" });
      RJ.ui.flash(`${this.def.name.toUpperCase()} IS DOWN`, `${this.def.tails}-tail beast destroyed`, 3);
      this.roar(2);
    }
    dispose() {
      RJ.scene.remove(this.root);
      for (const t of this.tailFx) RJ.scene.remove(t.g);
      for (const e of this.extras) RJ.scene.remove(e.g);
      for (const p of this.parts) if (p.alive) RJ.combat.remove(p);
      for (const k in this.fx || {}) if (this.fx[k]) RJ.scene.remove(this.fx[k]);
      for (const tw of this.twins || []) RJ.scene.remove(tw.root);
    }

    /* ---------- per step ---------- */
    update(dt, pl) {
      this.t += dt;
      const d = this.def;
      if (this.dying) return this.updateDeath(dt);
      this.brain(dt, pl);
      this.mixer.timeScale = d.anim * (d.kind === "walker" ? RJ.clamp(this.speed / d.speed, 0.25, 1.4) : 1) * (1 + (this.stage - 1) * 0.15);
      this.mixer.update(dt);
      this.place();
      this.syncParts(dt);
      this.updateTails(dt);
      this.updateExtras(dt);
      // glow: tells push it up, the stage sets the floor
      const g0 = d.tint.glow * (1 + (this.stage - 1) * 0.6), want = g0 * (1 + this.glow * 3);
      for (const m of this.I.mats) m.emissiveIntensity = RJ.damp(m.emissiveIntensity, want * (0.9 + 0.1 * Math.sin(this.t * 6)), 6, dt);
      if (pl && pl.alive) this.collide(pl);
      if (pl && pl.alive && (this.footT = (this.footT || 0) - dt) <= 0 && d.kind === "walker" && this.speed > 15) {
        this.footT = RJ.clamp(60 / this.speed, 0.6, 2.2) / (1 + this.stage * 0.1);
        const dist = RJ.camera ? RJ.camera.position.distanceTo(this.pos) : 3000;
        if (dist < 9000 && RJ.camKick) RJ.camKick(0.25 * (1 - dist / 9000));
        if (RJ.fx) RJ.fx.dust(tv.copy(this.pos).addScaledVector(this.fwd, this.L * R(0.3)).addScaledVector(this.right, this.S * R(0.4)), 3);
      }
    }
    syncParts(dt) {
      for (const p of this.parts) {
        if (!p.alive) continue;
        const prev = tv2.copy(p.pos);
        if (p.frac && p.frac.startsWith("tail")) {
          const k = p.frac === "tail" ? 0 : +p.frac.slice(4), tf = this.tailFx[k];
          if (tf && tf.pts) p.pos.copy(tf.pts[tf.pts.length - 1]);
        } else if (p.frac && p.frac.startsWith("rod")) {
          const tf = this.tailFx[+p.frac.slice(3)]; if (tf) tf.g.localToWorld(p.pos.set(0, 1.05, 0));
        } else if (p.bone) { p.bone.getWorldPosition(p.pos); p.pos.addScaledVector(this.fwd, -p.off.z).addScaledVector(this.right, p.off.x); p.pos.y += p.off.y; }
        else p.pos.copy(this.pos).add(tv.set(0, this.H * 0.5, 0));
        // the body's own motion (bone jitter from the animation would throw missile lead-aim hundreds of metres off)
        p.vel.copy(this.fwd).multiplyScalar(this.speed); p.vel.y = this.vy || 0;
        // tails and rods are smooth procedural chains: their own (smoothed) swing speed lets missiles lead them
        if (p.frac && dt > 0) { if (!p._sv) p._sv = V3(); const raw = tv.copy(p.pos).sub(prev).divideScalar(dt); if (raw.length() < 1500) p._sv.lerp(raw, 1 - Math.exp(-dt * 4)); p.vel.copy(p._sv); }
        p.speed = p.vel.length();
        p.fwd.copy(this.fwd); p.right.copy(this.right); p.up.set(0, 1, 0);
        p.agl = p.pos.y - RJ.world.ground(p.pos.x, p.pos.z);
        p.hp = p.core ? this.hp : p.hp; p.maxHp = p.core ? this.maxHp : p.maxHp;
        p.time += dt;
      }
      this.exposed = false;
      const open = this.glow > 0.3 || this.recoverT > 0 || this.stage === 3;
      if (this.heart) { this.heart.mult = open ? 1 : 0.35; this.exposed = open; }
      if (this.throat) { const pl = RJ.game.mode && RJ.game.mode.player; this.headOn = !!pl && tv.copy(pl.pos).sub(this.throat.pos).normalize().dot(this.fwd) > 0.55; this.throat.mult = this.headOn ? 1 : 0.15; this.exposed = this.headOn; }
      if (this.hide) this.hide.mult = this.maces.every((m) => m.broken) ? 1 : 0.1;
    }
    updateTails(dt) {
      for (const T of this.tailFx) {
        if (!T.alive && !T.falling) continue;
        if (T.falling) continue;
        if (T.rod) {
          if (T.bone) T.bone.getWorldPosition(T.g.position);
          T.g.position.y += this.H * 0.18;
          T.g.rotation.set(R(0.03) + 0.25 * Math.sin(this.t * 1.3 + T.k), this.yaw, R(0.03));
          T.mat.emissiveIntensity = 1.2 + Math.random() * 1.4 * (1 + this.glow);
          continue;
        }
        // anchor at the tail root, then each point trails behind with a spring and a slow swing
        const a = T.pts[0];
        if (T.anchor) T.anchor.getWorldPosition(a); else a.copy(this.pos).add(tv.set(0, this.H * 0.4, 0));
        a.addScaledVector(this.fwd, this.def.kind === "flyer" ? this.L * 0.05 : 0);
        const segL = T.len / T.segs;
        const swing = Math.sin(this.t * (0.6 + this.stage * 0.25) + T.phase) * (this.whip || 0.35);
        const back = tv3.copy(this.fwd).negate().addScaledVector(this.right, T.spread * 0.35 + swing).normalize();
        back.y = this.def.kind === "flyer" ? -0.25 : 0.15 + 0.1 * Math.sin(this.t + T.phase);
        back.normalize();
        if (!T.init) { T.init = true; for (let i = 1; i < T.pts.length; i++) T.pts[i].copy(a).addScaledVector(back, segL * i); }
        for (let i = 1; i < T.pts.length; i++) {
          const want = tv.copy(T.pts[i - 1]).addScaledVector(back, segL);
          T.pts[i].lerp(want, 1 - Math.exp(-dt * (5 - i * 0.35)));
          const d = tv2.copy(T.pts[i]).sub(T.pts[i - 1]); const L = d.length(); if (L > 1e-3) T.pts[i].copy(T.pts[i - 1]).addScaledVector(d, segL / L);
        }
        for (let i = 0; i < T.segs; i++) {
          const m = T.ms[i], p0 = T.pts[i], p1 = T.pts[i + 1], dd = tv.copy(p1).sub(p0); const L = dd.length() || 1;
          m.position.copy(p0); m.quaternion.setFromUnitVectors(tv2.set(0, 0, -1), dd.divideScalar(L));
          const r = T.rad * (1 - i / T.segs * 0.75); m.scale.set(r, r, L * 1.05);
        }
        if (T.tip) { T.tip.position.copy(T.pts[T.pts.length - 1]); T.tip.scale.setScalar(T.rad * (T.tip.geometry === geo().ball ? 3.4 * (1 + 0.08 * Math.sin(this.t * 3 + T.phase)) : 2.6)); T.tip.rotation.x += dt; }
        T.mat.emissiveIntensity = 0.9 + 0.6 * Math.sin(this.t * 5 + T.phase) + this.glow * 2;
      }
    }
    updateExtras(dt) {
      for (let i = this.extras.length - 1; i >= 0; i--) {
        const e = this.extras[i]; e.t += dt;
        e.v.y -= RJ.G0 * 0.6 * dt; e.g.position.addScaledVector(e.v, dt);
        e.g.rotation.x += e.spin.x * dt; e.g.rotation.y += e.spin.y * dt;
        if (RJ.fx && Math.random() < 0.3) RJ.fx.smoke(e.g.position, V3(), 40, 0.15, 5, 0.5);
        if (e.t > 14) { RJ.scene.remove(e.g); this.extras.splice(i, 1); }
      }
    }
    /** Flying into the beast: an ellipsoid round its body. */
    collide(pl) {
      tv.copy(pl.pos).sub(this.root.position);
      const lx = tv.dot(this.right), lz = tv.dot(this.fwd), ly = tv.y - (this.def.kind === "walker" ? this.H * 0.5 : 0);
      const a = this.L * 0.38, b = this.H * (this.def.kind === "walker" ? 0.32 : 0.12), c = (this.def.kind === "walker" ? this.S : this.L) * 0.2;
      if ((lz / a) ** 2 + (ly / b) ** 2 + (lx / c) ** 2 < 1) pl.destroy(this.core, "collision");
      for (const T of this.tailFx) if (T.alive && T.tip && T.tip.position.distanceTo(pl.pos) < T.rad * 3) { hurt(pl, 60, this, "mace"); T.tip.position.y += 0.01; }
    }

    /* ---------- movement and attack choice ---------- */
    brain(dt, pl) {
      const d = this.def;
      const tgt = pl && pl.alive ? pl : null;
      this.recoverT = Math.max(0, (this.recoverT || 0) - dt);
      if (this.attack) {
        const A = this.attack; A.t += dt;
        if (!this.runAttack(A, dt, tgt)) {
          this.attack = null; this.glow = 0; this.tellText = "";
          // the opening: every attack ends with a few seconds where it's winded and its weak point is open
          this.recoverT = (d.id === "cinderhound" ? 4 : 3) - (this.stage - 1) * 0.5;
          this.cool = this.recoverT + RJ.rand(2, 3.5) / (1 + (this.stage - 1) * 0.3);
          if (this.heart || this.throat) this.tellText = "";
        }
      }
      else if (tgt && (this.cool -= dt) <= 0) this.chooseAttack(tgt);
      this.move(dt, tgt);
    }
    move(dt, pl) {
      const d = this.def, k = 1 + (this.stage - 1) * 0.25;
      if (this.attack && this.attack.hold) { this.speed = RJ.damp(this.speed, 0, 2, dt); }
      if (this.recoverT > 0) this.speed = RJ.damp(this.speed, d.speed * 0.15, 1.5, dt);
      let goal = null;
      if (pl) {
        const to = tv.copy(pl.pos).sub(this.pos); to.y = 0; const dist = to.length(); to.normalize();
        if (d.id === "cinderhound") {
          // stalks you: lopes in a wide arc about 3 km out, always facing round toward you; when you're low and
          // close it breaks into a charge straight through your ground track
          if (!this.side) this.side = Math.random() < 0.5 ? 1 : -1;
          if ((this.flipT = (this.flipT || 0) + dt) > 14) { this.flipT = 0; this.side = -this.side; }
          const side = V3(-to.z * this.side, 0, to.x * this.side);
          this.charging = pl.agl < 500 && dist < 3500 && !this.attack && this.recoverT <= 0;
          goal = this.charging ? tv2.copy(to) : tv2.copy(to).multiplyScalar(dist - 3000).addScaledVector(side, 2200);
        } else if (d.id === "ironback") {
          // charge in long straight lines through the jet's ground track, turning slowly at the end
          if (!this.chargeTo || this.pos.distanceTo(this.chargeTo) < this.L * 0.8 || (this.chargeT = (this.chargeT || 0) + dt) > 26) { this.chargeT = 0; this.chargeTo = pl.pos.clone().addScaledVector(to, 4000 + Math.random() * 3000); }
          goal = tv2.copy(this.chargeTo).sub(this.pos);
        } else if (d.id === "voltgeist") {
          goal = dist > 2500 ? tv2.copy(to).multiplyScalar(dist - 2000) : tv2.copy(to).multiplyScalar(-1);
        } else if (d.id === "riftmoth") {
          const side = V3(-to.z, 0, to.x);
          goal = tv2.copy(to).multiplyScalar(dist - 5000).addScaledVector(side, 3500);
        } else if (d.id === "hivecrown") {
          goal = dist > 3500 ? tv2.copy(to).multiplyScalar(dist - 2500) : tv2.copy(V3(-to.z, 0, to.x)).multiplyScalar(1500);
        } else if (d.id === "aurelion") {
          const side = V3(-to.z, 0, to.x);
          goal = dist > 6000 ? tv2.copy(to).multiplyScalar(dist - 3500) : tv2.copy(side).multiplyScalar(4000).addScaledVector(to, dist - 4000);
        } else if (d.id === "mirrorwing") {
          // chase like a fighter: aim for a point behind the jet
          goal = tv2.copy(pl.pos).addScaledVector(pl.fwd, -2200).sub(this.pos);
        }
      }
      if (!goal) goal = tv2.copy(this.fwd).multiplyScalar(1000).addScaledVector(this.right, 600);
      // turn toward the goal at a rate that suits a kilometre-long animal
      const want = Math.atan2(-goal.x, -goal.z);
      let dy = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI;
      const rate = (d.kind === "flyer" ? (d.chaser ? 0.32 : 0.12) : 0.16 * RJ.clamp(this.speed / Math.max(d.speed * 0.5, 1), 0.15, 1.2)) * k;
      const turn = RJ.clamp(dy, -rate * dt, rate * dt);
      this.yaw += turn;
      const tgtSpeed = this.attack && this.attack.hold ? 0 : this.recoverT > 0 ? d.speed * 0.15 : d.speed * k * (d.id === "ironback" ? 1.4 : this.charging ? 2.6 : 1);
      this.speed = RJ.damp(this.speed, tgtSpeed, 0.5, dt);
      this.pos.addScaledVector(this.fwd, this.speed * dt);
      if (d.kind === "walker") {
        const g = this.groundAt(this.pos);
        if (this.vy || this.pos.y > g + 1) { this.vy -= RJ.G0 * 0.35 * dt; this.pos.y += this.vy * dt; if (this.pos.y <= g) { this.pos.y = g; if (this.vy < -20) this.land(); this.vy = 0; } }
        else this.pos.y = g;
        this.roll = RJ.damp(this.roll, -turn / Math.max(dt, 1e-3) * 0.6, 2, dt);
        const W = RJ.world, h1 = W.ground(this.pos.x + this.fwd.x * this.L * 0.35, this.pos.z + this.fwd.z * this.L * 0.35), h0 = W.ground(this.pos.x - this.fwd.x * this.L * 0.35, this.pos.z - this.fwd.z * this.L * 0.35);
        const slope = RJ.clamp(Math.atan2(Math.max(h1, 0) - Math.max(h0, 0), this.L * 0.7), -0.35, 0.35);
        this.pitch = RJ.damp(this.pitch, (this.rear || 0) + slope, 3, dt);
        if (this.charging && RJ.fx && Math.random() < 0.5) RJ.fx.fire(tv.copy(this.pos).addScaledVector(this.fwd, -this.L * 0.3), V3(0, 30, 0), 60);
      } else {
        const floor = RJ.world.ground(this.pos.x, this.pos.z) + this.H * 0.55 + 300;
        const wantY = Math.max(floor, pl ? (d.chaser ? pl.pos.y + 200 : Math.max(pl.pos.y + 400, d.alt + RJ.world.ground(this.pos.x, this.pos.z) * 0)) : d.alt);
        const cl = Math.max(floor, (d.id === "riftmoth" ? Math.max(wantY, (RJ.world.cloudTop || 0) + 900) : wantY));
        this.pos.y = RJ.damp(this.pos.y, cl, d.chaser ? 0.6 : 0.25, dt);
        this.roll = RJ.damp(this.roll, -turn / Math.max(dt, 1e-3) * 2.2, 1.5, dt);
        this.pitch = RJ.damp(this.pitch, RJ.clamp((cl - this.pos.y) / 3000, -0.3, 0.3), 1, dt);
      }
    }
    land() {
      // a pounce landing: shockwave and dust
      hazard({ kind: "ring", pos: this.pos.clone(), r0: this.L * 0.3, speed: 900, life: 3.5, h: 700, dmg: 45, beast: this, name: "landing shockwave", color: 0xffb070 });
      if (RJ.fx) RJ.fx.groundBlast ? RJ.fx.groundBlast(this.pos, 4) : RJ.fx.dust(this.pos, 4);
      this.roar(1.5);
    }
    chooseAttack(pl) {
      const d = this.def, dist = pl.pos.distanceTo(this.pos);
      const opts = this.attackList(pl, dist).filter(Boolean);
      if (!opts.length) { this.cool = 1; return; }
      const a = pick(opts);
      this.attack = { name: a, t: 0, n: 0, hold: false };
      this.say(a);
    }
    attackList(pl, dist) {
      const d = this.def, low = pl.agl < 900;
      const alive = (arr) => arr && arr.some((p) => !p.broken);
      switch (d.id) {
        case "cinderhound": return [dist < 4500 && "breath", dist < 7000 && "volley", pl.agl < 700 && dist < 3000 && "pounce", this.stage >= 2 && dist < 4500 && "breath"];
        case "riftmoth": return [alive(this.tailPs) && dist < 9000 && "crossbeam", alive(this.eyes) && "dust", dist < 4500 && "gust", this.stage >= 2 && alive(this.tailPs) && "crossbeam"];
        case "ironback": return ["flak", dist < 8000 && "slam", this.stage >= 2 && "flak", this.stage === 3 && "slam"];
        case "voltgeist": return ["teleport", alive(this.rods) && "bolts", dist < 2200 && "chain", this.stage >= 2 && "storm", alive(this.rods) && "bolts"];
        case "mirrorwing": return ["mirror", alive(this.tailPs) && dist < 5000 && "vortex", !this.twins && this.stage >= 2 && "twins", dist < 5000 && "beam", "mirror"];
        case "hivecrown": return [alive(this.hives) && "swarm", dist < this.L * 0.9 + 1500 && "scythe", "acid", this.stage >= 2 && alive(this.hives) && "swarm", this.stage === 3 && "scythe"];
        case "aurelion": { const pw = this.tailPs.filter((p) => !p.broken).map((p) => p.power); return pw.length ? pw.concat(this.stage === 3 ? pw : []) : ["breath", "storm"]; }
      }
      return [];
    }
    say(a) {
      const T = { breath: ["EMBER BREATH", "Chest glowing — break sideways, out of the cone"], volley: ["CINDER VOLLEY", "Homing embers — flares"], pounce: ["POUNCE", "It's crouching — climb!"],
        crossbeam: ["CROSSBEAM", "Two beams converging — fly through the gap"], dust: ["RIFT DUST", "Sensor-scrambling dust — get clear"], gust: ["WING GUST", "Hold on"],
        flak: ["BOULDER FLAK", "Rocks bursting at your altitude — jink"], slam: ["QUAKE SLAM", "It's rearing — climb above 700 m"],
        teleport: ["CRACKLE", "It's about to vanish — hit it when it reappears"], bolts: ["BALL LIGHTNING", "Homing bolts — chaff"], chain: ["CHAIN LIGHTNING", "Too close — extend, drop chaff"], storm: ["STORM CALL", "Strikes marked on the ground — move"],
        mirror: ["MIRROR SCALES", "Missiles will bounce back — use the gun"], vortex: ["VORTEX", "Full power, turn away"], twins: ["MIRROR TWINS", "Only the real one casts a shadow"], beam: ["GLASS BEAM", "Sweeping beam — break across it"],
        swarm: ["SWARM", "Hive drones hunting heat — flares"], scythe: ["SCYTHE SWEEP", "Get out of its reach — climb or extend"], acid: ["ACID SPIT", "Corrosive globs — dodge them"] }[a];
      if (T) { this.tellText = T[0] + " · " + T[1]; }
      if (RJ.companion && RJ.companion.coach) {
        const L = { breath: ["Its chest is glowing, sir. Breath incoming: break sideways!"], pounce: ["It's crouching! Climb, now!"], crossbeam: ["Two beams, sir: fly through the middle as they cross."], dust: ["Dust cloud. Our sensors won't like that."],
          flak: ["Boulders coming up at us. Jink!"], slam: ["It's rearing up. Climb above seven hundred metres!"], teleport: ["That crackle means it's about to jump. Be ready."], bolts: ["Ball lightning! Chaff, sir!"], chain: ["We're too close to it. Extend!"], storm: ["It's calling the storm. Watch the markers."],
          mirror: ["Its scales are shining: missiles will bounce. Guns, sir."], vortex: ["It's pulling us in! Full power, turn away!"], twins: ["Twins. The real one has a shadow."], beam: ["Beam! Break across it!"], volley: ["Embers! Flares!"], gust: ["Brace, sir."], swarm: ["Swarm launched! Flares, sir!"], scythe: ["Scythes! Get out of reach!"], acid: ["Acid incoming. Jink."] }[a];
        if (L) RJ.companion.coach("b_" + a, 14, 2, L, "beast attack " + a);
      }
    }
    /** One attack's script. Returns false when it's over. */
    runAttack(A, dt, pl) {
      const d = this.def, t = A.t, st = this.stage;
      const headP = this.headB ? this.headB.getWorldPosition(V3()) : this.pos.clone().add(V3(0, this.H * 0.7, 0)).addScaledVector(this.fwd, this.L * 0.45);
      const fx = (this.fx = this.fx || {});
      switch (A.name) {
        /* ---- Cinderhound ---- */
        case "breath": {
          // tell: it stops, lowers its head toward you and its chest glows (heart open). Then the fire sweeps across
          // a fixed arc around where you WERE: dodge out to the side or climb over it.
          const tell = 1.6, dur = 2.2;
          A.hold = true; this.glow = t < tell ? t / tell : 1;
          if (t < tell) { if (pl) { this.aimYaw(pl, dt, 0.5); A.aim = tv.copy(pl.pos).sub(headP).normalize().clone(); } if (RJ.fx && Math.random() < 0.6) RJ.fx.fire(headP, V3(R(20), 20, R(20)), 30); return true; }
          if (!fx.cone) fx.cone = beamMesh(0xff7020, 0xffe0a0), fx.cone.children.forEach((c) => (c.geometry = geo().cone));
          const s2 = RJ.clamp((t - tell) / dur, 0, 1), sw = (A.sw = A.sw || (Math.random() < 0.5 ? 1 : -1));
          const ang = (-0.6 + 1.2 * s2) * sw;
          const dir = tv2.copy(A.aim || this.fwd).applyAxisAngle(tv3.set(0, 1, 0), ang).normalize();
          const L = 2600, r = 230;
          setBeam(fx.cone, headP, dir, L, r, RJ.clamp((dur - (t - tell)) * 3, 0, 1));
          if (RJ.fx) for (let k = 0; k < 3; k++) RJ.fx.fire(tv.copy(headP).addScaledVector(dir, Math.random() * L * 0.8), tv3.copy(dir).multiplyScalar(120), 45 + Math.random() * 50);
          if (pl && pl.alive) { const along = tv.copy(pl.pos).sub(headP).dot(dir); if (along > 0 && along < L && segDist(pl.pos, headP, dir, L) < r * (along / L) + 30) hurt(pl, (24 + st * 6) * dt, this, "ember breath"); }
          if (t > tell + dur) { fx.cone.visible = false; A.aim = null; return false; }
          return true;
        }
        case "volley": {
          this.glow = 0.4;
          // a howl, then a fountain of slow homing embers: flares pull them off, or simply outrun them
          A.hold = t < 1; if (t < 1) return true;
          const n = 4 + st * 2, every = 0.22, t2 = t - 1;
          while (A.n < n && t2 > A.n * every) { A.n++; const v = tv.copy(this.fwd).multiplyScalar(80).add(V3(R(70), 200 + Math.random() * 60, R(70))); hazard({ kind: "ball", pos: headP.clone(), vel: v.clone(), r: 22, color: 0xff7a20, turn: 0.55 + st * 0.12, life: 12, dmg: 14, decoy: "flares", beast: this, name: "cinder" }); }
          if (A.n < n || t2 < n * every + 0.5) return true;
          return false;
        }
        case "pounce": {
          A.hold = t < 1.4; this.glow = 0.5;
          if (t < 1.4) { this.rear = -0.12; if (pl) this.aimYaw(pl, dt, 0.5); return true; }
          if (!A.jumped) { A.jumped = true; this.rear = 0.18; this.vy = 200 + st * 30; this.speed = this.def.speed * 3; this.whip = 1.2; this.roar(1); }
          if (t > 5 || (A.jumped && !this.vy && t > 2)) { this.rear = 0; this.whip = 0.35; return false; }
          return true;
        }
        /* ---- Riftmoth ---- */
        case "crossbeam": {
          const tell = 1.6, dur = 2.6 + st * 0.3;
          this.glow = t < tell ? t / tell : 1;
          const live = this.tailFx.filter((T) => T.alive && T.pts);
          if (!live.length) return false;
          fx.b0 = fx.b0 || beamMesh(0x6fe7ff, 0xffffff); fx.b1 = fx.b1 || beamMesh(0x6fe7ff, 0xffffff);
          if (!A.start && pl) { A.start = true; A.side = Math.random() < 0.5 ? 1 : -1; }
          const s = RJ.clamp((t - tell) / dur, 0, 1);
          [fx.b0, fx.b1].forEach((g, k) => {
            const T = live[k % live.length], o = T.pts[T.pts.length - 1];
            if (!pl) { g.visible = false; return; }
            // each beam starts wide on its side and sweeps in to cross on the jet
            const sideV = tv2.copy(this.right).multiplyScalar((k ? 1 : -1) * A.side * (1 - s) * 2200);
            const aim = tv.copy(pl.pos).add(sideV).add(V3(0, (k ? 1 : -1) * (1 - s) * 600, 0)).sub(o).normalize();
            const L = 9000;
            if (t < tell) setBeam(g, o, aim, L, 6, 0.4 + 0.4 * Math.random());
            else { setBeam(g, o, aim, L, 45, 1); if (pl.alive && segDist(pl.pos, o, aim, L) < 70) hurt(pl, (55 + st * 10) * dt, this, "crossbeam"); }
          });
          if (t > tell + dur) { fx.b0.visible = fx.b1.visible = false; return false; }
          return true;
        }
        case "dust": {
          this.glow = 0.3;
          if (!A.cloud) { A.cloud = this.pos.clone(); this.roar(0.5); }
          const r = 2600, life = 9;
          if (RJ.fx && Math.random() < 0.9) for (let k = 0; k < 4; k++) RJ.fx.smoke(tv.copy(A.cloud).add(V3(R(r), R(r * 0.4), R(r))), V3(R(5), R(5), R(5)), 260 + Math.random() * 260, 0.95, 4, 0.18);
          if (pl && pl.alive && pl.pos.distanceTo(A.cloud) < r) { pl.jamT = 1.2; hurt(pl, 4 * dt, this, "rift dust"); }
          return t < life;
        }
        case "gust": {
          this.glow = 0.3; this.whip = 1;
          if (pl && pl.alive && t > 0.8 && t < 2.6) { const away = tv.copy(pl.pos).sub(this.pos).normalize(); const k = 1 - RJ.clamp(pl.pos.distanceTo(this.pos) / 6000, 0, 1); pl.pos.addScaledVector(away, 260 * k * dt); pl.q.multiply(tq.setFromAxisAngle(tv2.set(0, 0, 1), R(1.2) * k * dt)); pl.updateBasis(); if (RJ.camKick) RJ.camKick(0.15 * k); }
          if (t > 3) { this.whip = 0.35; return false; }
          return true;
        }
        /* ---- Ironback ---- */
        case "flak": {
          this.glow = 0.3;
          const n = 6 + st * 3, every = 0.35;
          while (A.n < n && t > A.n * every) {
            A.n++;
            if (!pl) break;
            const from = tv.copy(this.pos).addScaledVector(this.fwd, this.L * 0.3).add(V3(0, this.H * 0.2, 0));
            const aim = tv2.copy(pl.pos).addScaledVector(pl.vel, 2.5 + Math.random()).add(V3(R(250), R(150), R(250)));
            const dir = tv3.copy(aim).sub(from), T = Math.max(2.5, dir.length() / 700);
            const v = dir.divideScalar(T); v.y += 0.5 * RJ.G0 * 0.5 * T;
            hazard({ kind: "flak", pos: from.clone(), vel: v.clone(), r: 30 + Math.random() * 20, rock: true, grav: 0.5, prox: 150, life: T + 2, dmg: 26, beast: this, name: "boulder" });
          }
          return A.n < n || t < n * every + 0.5;
        }
        case "slam": {
          A.hold = true;
          const tell = 2.0;
          this.rear = t < tell ? -0.28 * Math.min(1, t / 1.2) : 0.05; this.glow = t < tell ? t / tell : 0.6;
          if (t >= tell && !A.done) { A.done = true; hazard({ kind: "ring", pos: this.pos.clone().addScaledVector(this.fwd, this.L * 0.3), r0: this.L * 0.25, speed: 1300 + st * 200, life: 4.5, h: 700, dmg: 55 + st * 10, beast: this, name: "quake slam", color: 0xffc080 }); this.roar(2); if (RJ.fx && RJ.fx.groundBlast) RJ.fx.groundBlast(this.pos, 6); }
          if (t > tell + 1.2) { this.rear = 0; return false; }
          return true;
        }
        /* ---- Voltgeist ---- */
        case "teleport": {
          A.hold = true; this.glow = Math.min(1, t / 0.9);
          if (t < 0.9) { if (Math.random() < 0.5) lightning(tv.copy(this.pos).add(V3(R(this.L * 0.4), this.H * Math.random(), R(this.L * 0.4))), tv2.copy(this.pos).add(V3(R(this.L * 0.4), this.H * Math.random(), R(this.L * 0.4))), 0xbfe8ff, 10); return true; }
          if (!A.done) {
            A.done = true;
            lightning(this.pos.clone().add(V3(0, this.H, 0)), this.pos.clone().add(V3(0, this.H + 4000, 0)), 0xffffff, 40);
            const a = Math.random() * TAU, rr = 2500 + Math.random() * 2000, c = pl ? pl.pos : this.pos;
            this.pos.set(c.x + Math.cos(a) * rr, 0, c.z + Math.sin(a) * rr);
            if (pl) this.yaw = Math.atan2(-(pl.pos.x - this.pos.x), -(pl.pos.z - this.pos.z));
            this.place(); this.pos.y = this.groundAt(this.pos);
            lightning(this.pos.clone().add(V3(0, this.H + 4000, 0)), this.pos.clone().add(V3(0, this.H, 0)), 0xffffff, 40);
            if (RJ.audio.thunder) RJ.audio.thunder(pl ? pl.pos.distanceTo(this.pos) : 2000);
            this.phaseT = 1.6; // caught mid-teleport: double damage for a moment
            RJ.ui.flash("IT REAPPEARED", "Hit it now: double damage", 1.2);
          }
          this.phaseT -= dt;
          return this.phaseT > 0;
        }
        case "bolts": {
          this.glow = 0.6;
          const rods = this.tailFx.filter((T) => T.rod && T.alive), n = rods.length + st, every = 0.25;
          while (A.n < n && t > A.n * every) {
            A.n++;
            const T = rods[A.n % Math.max(1, rods.length)], o = T ? T.g.localToWorld(V3(0, 1.1, 0)) : headP;
            hazard({ kind: "ball", pos: o.clone(), vel: V3(R(60), 380, R(60)), r: 22, color: 0x9fe4ff, turn: 1.5 + st * 0.2, life: 12, dmg: 22, decoy: "chaff", beast: this, name: "ball lightning" });
          }
          return A.n < n || t < n * every + 0.4;
        }
        case "chain": {
          this.glow = Math.min(1, t);
          if (t > 1.0 && !A.done) {
            A.done = true;
            if (pl && pl.alive && pl.pos.distanceTo(this.pos) < 2600) {
              const chaffed = RJ.combat.flares.some((f) => f.chaff && f.owner === pl && f.p.distanceTo(pl.pos) < 800);
              lightning(headP, chaffed ? pl.pos.clone().add(V3(R(300), -200, R(300))) : pl.pos, 0xe8f6ff, 12);
              if (!chaffed) hurt(pl, 30 + st * 8, this, "chain lightning");
            }
          }
          return t < 1.4;
        }
        case "storm": {
          if (!A.done && pl) {
            A.done = true;
            const n = 4 + st * 2;
            for (let k = 0; k < n; k++) {
              const p = pl.pos.clone().addScaledVector(pl.vel, 2 + k * 0.6).add(V3(R(700), 0, R(700)));
              p.y = RJ.world.ground(p.x, p.z) + 5;
              hazard({ kind: "strike", pos: p, r: 220, delay: 1.8 + k * 0.35, dmg: 35, beast: this, name: "lightning strike" });
            }
          }
          this.glow = 0.4;
          return t < 4;
        }
        /* ---- Hivecrown (and Aurelion's Tail of the Hive) ---- */
        case "swarm": {
          this.glow = 0.5;
          const hives = this.tailFx.filter((T) => T.alive && T.pts), per = this.def.id === "aurelion" ? 8 : 2 + st, n = Math.max(4, hives.length * per), every = 0.07;
          while (A.n < n && t > A.n * every) {
            A.n++;
            const T = hives[A.n % Math.max(1, hives.length)], o = T ? T.pts[T.pts.length - 1] : headP;
            hazard({ kind: "ball", pos: o.clone().add(V3(R(60), R(60), R(60))), vel: V3(R(150), 120 + Math.random() * 120, R(150)), r: 9, color: 0xd8ff50, turn: 1.8 + st * 0.2, life: 11, dmg: 7, decoy: "flares", beast: this, name: "hive drone" });
          }
          return A.n < n || t < n * every + 0.5;
        }
        case "scythe": {
          A.hold = true;
          const tell = 1.3, dur = 0.9;
          this.glow = t < tell ? t / tell : 1; this.rear = t < tell ? -0.06 : 0.1;
          fx.sc = fx.sc || beamMesh(0xe8ff9a, 0xffffff);
          if (pl && t < tell) this.aimYaw(pl, dt, 0.4);
          if (t >= tell) {
            // a scythe arc sweeping across the front, from one side to the other, at the height of its arms
            const s2 = RJ.clamp((t - tell) / dur, 0, 1), ang = (-1 + 2 * s2) * 1.1 * (A.side || (A.side = Math.random() < 0.5 ? 1 : -1));
            const arm = (this.arms && (this.arms[0] || this.arms[1])) ? this.arms[s2 < 0.5 ? 0 : 1] || this.arms[0] : null;
            const o = arm ? arm.getWorldPosition(V3()) : headP.clone();
            const dir = tv.copy(this.fwd).applyAxisAngle(tv2.set(0, 1, 0), ang).add(V3(0, -0.15, 0)).normalize(), Lr = Math.max(this.L, this.H) * 0.9;
            setBeam(fx.sc, o, dir, Lr, 50, 1 - s2 * 0.5);
            if (pl && pl.alive && segDist(pl.pos, o, dir, Lr) < 160) hurt(pl, 90 * dt * 4, this, "scythe");
          }
          if (t > tell + dur) { fx.sc.visible = false; this.rear = 0; A.side = 0; return false; }
          return true;
        }
        case "acid": {
          this.glow = 0.4; if (this.heart) this.heart.mult = 1;
          const n = 5 + st * 2, every = 0.22;
          while (A.n < n && t > A.n * every && pl) {
            A.n++;
            const aim = tv2.copy(pl.pos).addScaledVector(pl.vel, 2.2).add(V3(R(200), R(120), R(200)));
            const dir = tv3.copy(aim).sub(headP), T = Math.max(2, dir.length() / 520), v = dir.divideScalar(T); v.y += 0.5 * RJ.G0 * 0.4 * T;
            hazard({ kind: "flak", pos: headP.clone(), vel: v.clone(), r: 26, color: 0xa8ff30, grav: 0.4, prox: 110, life: T + 2, dmg: 14, beast: this, name: "acid", acid: true });
          }
          return A.n < n || t < n * every + 0.5;
        }
        /* ---- Mirrorwing ---- */
        case "mirror": {
          const on = 7 + st;
          this.mirror = t < on;
          for (const m of this.I.mats) { m.metalness = this.mirror ? 1 : (this.def.tint.metal || 0.85); m.roughness = this.mirror ? 0.04 : (this.def.tint.rough || 0.18); }
          if (this.mirror && pl) for (const m of RJ.combat.missiles) {
            if (m.owner !== pl || m._reflected || !m.target || !m.target.beastPart) continue;
            if (m.pos.distanceTo(this.core.pos) < Math.max(this.S * 0.35, 500)) {
              m._reflected = true; m.target = pl; m.owner = this.core; m.decoyed = null; m.lost = false; m.notchT = 0; m.life = Math.max(m.life, 8);
              m.vel.negate(); pl.incoming.push(m);
              RJ.ui.flash("MISSILE REFLECTED", "Mirror scales — use the gun", 1.2, true);
              if (RJ.fx) RJ.fx.spark(m.pos, V3());
            }
          }
          if (!this.mirror) { this.mirror = false; return false; }
          return true;
        }
        case "vortex": {
          this.glow = 0.7; this.whip = 2.2;
          if (pl && pl.alive && t > 0.8) {
            const to = tv.copy(this.pos).sub(pl.pos), dd = to.length();
            if (dd < 6000) { pl.pos.addScaledVector(to.normalize(), (120 + st * 30) * (1 - dd / 6000) * dt); if (RJ.camKick) RJ.camKick(0.05); }
            if (dd < this.S * 0.25) hurt(pl, 25 * dt, this, "vortex");
          }
          if (t > 5.5) { this.whip = 0.35; return false; }
          return true;
        }
        case "twins": {
          if (!A.done) { A.done = true; this.spawnTwins(); }
          return t < 1;
        }
        case "beam": {
          const tell = 1.2, dur = 2.2;
          this.glow = t < tell ? t / tell : 1;
          fx.gb = fx.gb || beamMesh(0xbff6ff, 0xffffff);
          A.dir = A.dir || this.fwd.clone();
          if (pl) A.dir.lerp(tv.copy(pl.pos).sub(headP).normalize(), 1 - Math.exp(-dt * 0.9)).normalize();
          if (t < tell) setBeam(fx.gb, headP, A.dir, 7000, 8, 0.5);
          else { setBeam(fx.gb, headP, A.dir, 7000, 60, 1); if (pl && pl.alive && segDist(pl.pos, headP, A.dir, 7000) < 80) hurt(pl, 60 * dt, this, "glass beam"); }
          if (t > tell + dur) { fx.gb.visible = false; A.dir = null; return false; }
          return true;
        }
      }
      return false;
    }
    aimYaw(pl, dt, rate) {
      const want = Math.atan2(-(pl.pos.x - this.pos.x), -(pl.pos.z - this.pos.z));
      const dy = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI;
      this.yaw += RJ.clamp(dy, -rate * dt, rate * dt);
    }
    /** Mirror twins: two copies that fly off with it; only the real one casts a shadow. Shooting a twin shatters it. */
    spawnTwins() {
      const src = this.srcModel; if (!src) return;
      this.twins = [];
      for (const s of [-1, 1]) {
        const inst = instance(this.def, src);
        inst.skin.traverse((o) => { if (o.isMesh) o.castShadow = false; });
        RJ.scene.add(inst.root);
        const tw = { inst, root: inst.root, off: s, t: 0, part: null };
        tw.part = new Part(this, { name: "Mirrorwing?", r: this.S * 0.1, hp: 1, mult: 0 });
        tw.part.twin = tw; tw.part.damage = () => this.shatterTwin(tw);
        RJ.combat.add(tw.part);
        this.twins.push(tw);
      }
      // the real one also stops casting a strong shadow for a beat, then the trick is in the shadow
      RJ.ui.flash("MIRROR TWINS", "Only the real one casts a shadow", 1.8, true);
    }
    shatterTwin(tw) {
      if (tw.dead) return; tw.dead = true;
      if (RJ.fx) { RJ.fx.explosion(tw.part.pos, 2, null); for (let k = 0; k < 30; k++) RJ.fx.spark(tw.part.pos, V3(R(200), R(200), R(200))); }
      RJ.scene.remove(tw.root); RJ.combat.remove(tw.part); tw.part.alive = false;
      RJ.ui.flash("TWIN SHATTERED", null, 1);
    }
    updateTwins(dt) {
      if (!this.twins) return;
      let any = false;
      for (const tw of this.twins) {
        if (tw.dead) continue;
        tw.t += dt; any = true;
        const p = tv.copy(this.pos).addScaledVector(this.right, tw.off * this.S * (0.9 + 0.3 * Math.sin(tw.t * 0.7))).add(V3(0, tw.off * 300 * Math.sin(tw.t * 0.5), 0));
        tw.root.position.copy(p); tw.root.quaternion.copy(this.root.quaternion); tw.inst.mixer.update(dt * this.def.anim);
        tw.part.pos.copy(p).add(V3(0, this.H * 0.2, 0)); tw.part.vel.copy(this.fwd).multiplyScalar(this.speed); tw.part.speed = this.speed; tw.part.fwd.copy(this.fwd); tw.part.right.copy(this.right);
        if (tw.t > 22) this.shatterTwin(tw);
      }
      if (!any) this.twins = null;
    }

    /* ---------- death ---------- */
    updateDeath(dt) {
      this.dying += dt;
      const d = this.def, t = this.dying;
      this.mixer.timeScale = Math.max(0, d.anim * (1 - t / 3)); this.mixer.update(dt);
      this.glow = Math.max(0, 1 - t / 5);
      for (const m of this.I.mats) m.emissiveIntensity = d.tint.glow * (0.4 + 3 * this.glow * Math.random());
      if (d.kind === "walker") { this.roll = RJ.damp(this.roll, 0.9, 0.5, dt); this.pos.y -= this.H * 0.04 * dt * Math.min(1, t / 3); }
      else { this.vy = (this.vy || 0) - RJ.G0 * 0.4 * dt; this.pos.y += this.vy * dt; this.pos.addScaledVector(this.fwd, this.speed * dt); this.roll += dt * 0.5; this.pitch = RJ.damp(this.pitch, -0.6, 0.6, dt); }
      this.place(); this.updateTails(dt); this.updateExtras(dt);
      if (RJ.fx && (this.boomT = (this.boomT || 0) - dt) <= 0) {
        this.boomT = 0.25;
        const p = tv.copy(this.pos).add(V3(R(this.L * 0.4), this.H * Math.random() * 0.8, R(this.L * 0.4)));
        RJ.fx.explosion(p, 3 + Math.random() * 3, null); RJ.fx.smoke(p, V3(0, 30, 0), 300, 0.15, 12, 0.6); RJ.fx.fire(p, V3(0, 40, 0), 120);
        RJ.emit("explosion", { pos: p.clone(), big: 2 });
      }
      const gnd = RJ.world.ground(this.pos.x, this.pos.z);
      if (d.kind === "flyer" && this.pos.y < gnd + this.H * 0.2 && !this.crashed) { this.crashed = true; if (RJ.fx) { RJ.fx.groundBlast ? RJ.fx.groundBlast(this.pos, 8) : RJ.fx.dust(this.pos, 8); } this.roar(3); this.vy = 0; this.speed = 0; }
      if (t > 9) { this.root.visible = false; for (const T of this.tailFx) T.g.visible = false; this.gone = true; }
    }
  }
  BH.Beast = Beast;

  /** Per sim step from the mode. */
  BH.update = function (dt, pl) {
    for (const b of BH.list) { if (b.gone) continue; b.update(dt, pl); b.updateTwins(dt); }
    updateHazards(dt, pl);
    if (pl && pl.jamT > 0) { pl.jamT -= dt; pl.lockT = 0; pl.locked = false; }
    // simple controls: your lock goes where it counts (the open weak point while the beast is winded or telling,
    // otherwise the nearest unbroken weak point), so nobody plinks the armoured body by accident
    const b0 = BH.list[0];
    if (pl && pl.alive && b0 && b0.alive && RJ.simple() && (BH.aimT = (BH.aimT || 0) - dt) <= 0) {
      BH.aimT = 0.5;
      const open = b0.parts.find((p) => p.alive && p.weak && (p.tag === "heart" || p.tag === "throat") && p.mult >= 0.99);
      const t = pl.target;
      if (open && t !== open) { pl.target = open; pl.lockT = Math.max(pl.lockT * 0.5, 0); pl.locked = false; RJ.ui.flash(open.name.toUpperCase() + " EXPOSED", "Locked on it: fire!", 1.1); }
      else if (!t || !t.alive || !t.beastPart || t.core || ((t.tag === "heart" || t.tag === "throat") && t.mult < 0.99)) {
        let best = null, bd = 1e9;
        for (const p of b0.parts) { if (!p.alive || !p.weak || p.tag === "heart" || p.tag === "throat") continue; const d = p.pos.distanceTo(pl.pos); if (d < bd) { bd = d; best = p; } }
        best = best || b0.core;
        if (best !== t) { pl.target = best; pl.lockT = 0; pl.locked = false; }
      }
    }
    if (pl && pl.acidT > 0 && pl.alive) { pl.acidT -= dt; hurt(pl, 3 * dt, BH.list[0], "acid"); if (RJ.fx && Math.random() < 0.3) RJ.fx.smoke(pl.pos, V3(), 4, 0.6, 1, 0.4); }
  };

  /* ======================= HUD ======================= */
  BH.hud = function (x, h) {
    const b = BH.list[0]; if (!b || !b.alive) return;
    const { W, Hh, proj, text, pl, cam } = h;
    // weak point diamonds: bright when exposed, grey when armoured
    for (const p of b.parts) {
      if (!p.alive || !p.weak) continue;
      const s = proj(p.pos, cam); if (!s.on) continue;
      const exposed = p.mult >= 0.99, r = RJ.clamp(4000 / Math.max(300, p.pos.distanceTo(pl.pos)) * 4, 8, 22);
      x.save(); x.strokeStyle = exposed ? "#ffd24a" : "rgba(200,210,220,0.6)"; x.lineWidth = exposed ? 2.4 : 1.4;
      x.beginPath(); x.moveTo(s.x, s.y - r); x.lineTo(s.x + r, s.y); x.lineTo(s.x, s.y + r); x.lineTo(s.x - r, s.y); x.closePath(); x.stroke();
      if (exposed || p === pl.target) { x.fillStyle = x.strokeStyle; text(exposed ? p.name.toUpperCase() : p.name.toUpperCase() + " · ARMOURED", s.x, s.y - r - 6, "center", 11); }
      x.restore();
    }
    // jammed sensors
    if (pl.jamT > 0) {
      x.save(); x.globalAlpha = 0.25; x.fillStyle = "#9fe";
      for (let i = 0; i < 40; i++) x.fillRect(Math.random() * W, Math.random() * Hh, 40 + Math.random() * 200, 1 + Math.random() * 2);
      x.globalAlpha = 1; x.fillStyle = "#7fe7ff"; text("SENSORS SCRAMBLED", W / 2, Hh * 0.34, "center", 16); x.restore();
    }
  };
  function bar() {
    let el = $("beastbar");
    if (!el) {
      el = document.createElement("div"); el.id = "beastbar";
      el.innerHTML = `<div class="bb-top"><b id="bb-name"></b><span id="bb-tails"></span><span id="bb-stage"></span></div><div class="bb-bar"><i id="bb-fill"></i></div><div id="bb-tell"></div>`;
      document.body.appendChild(el);
      const st = document.createElement("style");
      st.textContent = `#beastbar{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 54px);transform:translateX(-50%);width:min(620px,86vw);z-index:6;pointer-events:none;font:600 13px/1.2 "Saira",system-ui,sans-serif;color:#ffe9d2;text-shadow:0 1px 3px #000}
      #beastbar .bb-top{display:flex;gap:12px;align-items:baseline;justify-content:center;letter-spacing:.14em;text-transform:uppercase}
      #beastbar #bb-name{font-size:17px}#beastbar #bb-tails{color:#ffb24a;letter-spacing:.05em}#beastbar #bb-stage{color:#ff8a6a;font-size:11px}
      #beastbar .bb-bar{height:9px;margin-top:6px;background:rgba(0,0,0,.55);border:1px solid rgba(255,200,150,.5);border-radius:2px;overflow:hidden}
      #beastbar .bb-bar i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff4a1a,#ffb24a);transition:width .25s}
      #beastbar #bb-tell{margin-top:6px;text-align:center;color:#ffd24a;font-size:13px;letter-spacing:.06em;min-height:16px}
      #beastbar.dead{opacity:0;transition:opacity 2s}`;
      document.head.appendChild(st);
    }
    return el;
  }
  BH.frame = function () {
    const b = BH.list[0], m = RJ.game.mode;
    const el = $("beastbar");
    if (!b || !m || !m.isBeast || RJ.state.mode !== "playing") { if (el) el.hidden = true; return; }
    const E = bar(); E.hidden = false; E.classList.toggle("dead", !b.alive);
    $("bb-name").textContent = b.def.name;
    $("bb-tails").textContent = "✦".repeat(b.def.tails);
    $("bb-stage").textContent = b.alive ? (b.stage === 3 ? "ENRAGED" : "STAGE " + b.stage) : "DOWN";
    $("bb-fill").style.width = (Math.max(0, b.hp / b.maxHp) * 100).toFixed(1) + "%";
    $("bb-tell").textContent = !b.alive ? "" : b.attack ? b.tellText : b.recoverT > 0 && (b.heart || b.throat) ? "IT'S WINDED · HIT THE GLOWING WEAK POINT NOW" : b.exposed ? "WEAK POINT EXPOSED" : "";
  };

  /* ======================= THE MODE ======================= */
  class BeastHunt extends M.Dogfight {
    constructor(o) { super(o); this.isBeast = true; this.noAdapt = true; this.def = byId(o.beast) || BH.DEFS[0]; }
    async setup(progress) {
      const d = this.def, o = this.o;
      const arena = M.ARENAS.find((a) => a.id === d.arena) || M.ARENAS[0];
      RJ.world.setEnvironment({ time: d.time, weather: d.weather === "storm" ? "storm" : d.weather });
      const reg = RJ.world.findRegion(arena.region);
      this.center = V3(reg.x, 0, reg.z);
      this.axis = V3(-Math.sin(reg.yaw), 0, -Math.cos(reg.yaw));
      let alt = M.highestAround(reg.x, reg.z, 6000, 5) + 1100;
      if (arena.id === "clouds") alt = Math.max(alt, (RJ.world.cloudTop || 0) + 1200);
      if (arena.id === "ocean") alt = Math.max(alt, 1500);
      this.alt = alt;
      if (RJ.world.airbase) RJ.world.setAirbase(null);
      await RJ.world.prepare(this.center, progress);
      RJ.game.allowBombs = false;
      this.score = 0; this.kills = 0; this.deaths = 0; this.t = 0; this.wave = 0; this.ended = false; this.spectate = null; this.endT = null;
      this.match = { id: "duel", name: "Beast Hunt", blue: 1, red: 1 }; this.diff = M.DIFFS[2];
      const pPos = V3(reg.x, alt, reg.z).addScaledVector(this.axis, -9000);
      this.player = M.makePlayer(o.aircraft, pPos, Math.atan2(-this.axis.x, -this.axis.z), M.cruiseSpeed(RJ.AIRCRAFT[o.aircraft]) * 1.2);
      this.player.throttle = 0.9;
      this.infMsl = true; this.infAmmo = true;
      BH.clear();
      let src = null;
      try { src = await BH.load(d); }
      catch (e) { console.error(e); throw new Error("the " + d.name + " model could not be loaded"); }
      const inst = instance(d, src);
      const bpos = V3(reg.x, d.kind === "flyer" ? alt + 600 : 0, reg.z).addScaledVector(this.axis, 1500);
      const beast = new Beast(d, inst, bpos, Math.atan2(this.axis.x, this.axis.z));
      beast.srcModel = src;
      BH.list.push(beast);
      this.beast = beast;
      RJ.progress.stats.matches++; RJ.saveProgress();
      RJ.ui.flash(d.name.toUpperCase(), `${d.title} · ${d.tails} tail${d.tails > 1 ? "s" : ""}`, 3.5);
      setTimeout(() => {
        if (RJ.game.mode !== this || RJ.state.mode !== "playing") return;
        if (RJ.settings.compOn && RJ.companion) RJ.companion.say(d.brief, 2, { reply: true });
        else if (RJ.radio) RJ.radio.call("Control", d.brief, { pri: 2 });
      }, 2400);
    }
    update(dt) {
      if (this.ended) { this.endT += dt; if (this.endT > 4 && !this.shown) { this.shown = true; this.showResults(); } return; }
      this.t += dt;
      const pl = this.player;
      BH.update(dt, pl);
      if (!pl.alive) return this.end(false);
      if (this.beast && this.beast.gone) return this.end(true);
      if (this.beast && !this.beast.alive && this.beast.dying > 8) return this.end(true);
    }
    onDestroyed(d) {
      if (d.ac.isPlayer) RJ.ui.flash(d.cause === "collision" ? "YOU FLEW INTO IT" : d.cause === "terrain" || d.cause === "water" ? "CRASHED" : "SHOT DOWN", d.cause === "collision" ? "Keep your distance from its body" : BH.lastHit ? "by " + BH.lastHit : "", 2.5, true);
      if (d.ac.beastPart && d.by && d.by.isPlayer) this.kills++;
    }
    end(win) {
      if (this.ended) return;
      this.ended = true; this.endT = 0; this.win = win;
      if (!win) RJ.ui.flash("THE BEAST WINS", this.def.name + " is still out there", 3, true);
    }
    status() { const b = this.beast; return `<b>BEAST HUNT · ${esc(this.def.tails)}-TAIL</b>${esc(this.def.name)}${b ? " · " + Math.max(0, Math.round(b.hp / b.maxHp * 100)) + "%" : ""}`; }
    objective() {
      const pl = this.player; if (!pl || !pl.alive) return "";
      const k = RJ.settings.keys;
      if (RJ.simple()) return this.t > 30 ? "" : `Shoot the yellow weak points · ${RJ.keyLabel(k.target)} picks the next one · ${RJ.keyLabel(k.flares)} countermeasures`;
      return `Shoot the yellow weak points · ${RJ.keyLabel(k.target)} cycles them · hold ${RJ.keyLabel(k.camera)} to padlock · ${RJ.keyLabel(k.flares)} flares beat fire, ${RJ.keyLabel(k.chaff)} chaff beats lightning`;
    }
    showResults() {
      const d = this.def, p = P(), pl = this.player, st = pl.stats;
      const first = this.win && !p.beaten[d.id];
      if (this.win) { p.beaten[d.id] = Object.assign(p.beaten[d.id] || {}, { at: Date.now(), best: Math.min((p.beaten[d.id] || {}).best || 1e9, this.t) }); RJ.PAINTS["beast_" + d.id].hidden = false; }
      const xp = this.win ? 500 + 150 * d.tails : 80;
      const unlocked = RJ.addXP(xp);
      RJ.saveProgress();
      const parts = this.beast ? this.beast.parts.filter((q) => q.weak && q.broken).length : 0;
      const nextI = BH.DEFS.indexOf(d) + 1, next = BH.DEFS[nextI];
      RJ.ui.showResults({
        eyebrow: `Beast Hunt · ${d.tails}-tail beast · ${pl.spec.short}`, title: this.win ? "BEAST DOWN" : "THE BEAST WINS", win: this.win,
        sub: this.win ? `${d.name}, ${d.title}, has fallen.${first ? ` Unlocked: ${d.name} paint scheme in the hangar.` : ""}${first && next ? ` Next: ${next.name}.` : ""}` : `${d.name} survived. ${d.sig}`,
        stats: [["Time", RJ.fmtTime(this.t)], ["Weak points broken", parts], ["Beast health left", `${this.beast ? Math.max(0, Math.round(this.beast.hp / this.beast.maxHp * 100)) : 0}%`], ["Missiles hit", `${st.mslHits}/${st.msl}`], ["Damage taken", RJ.fmtInt(st.dmgTaken)]],
        xp, unlocked
      });
      if (RJ.campaign && RJ.campaign.debriefHTML) {
        const r = RJ.campaign.finish(this, this.win);
        const el = $("res-debrief"); if (el) el.innerHTML = RJ.campaign.debriefHTML(r);
        else { const u = $("res-unlocks"), e2 = document.createElement("div"); e2.id = "res-debrief"; e2.innerHTML = RJ.campaign.debriefHTML(r); u.parentNode.insertBefore(e2, u.nextSibling); }
      }
    }
    dispose() { BH.clear(); const el = $("beastbar"); if (el) el.hidden = true; }
  }
  BH.BeastHunt = BeastHunt;

  /* ======================= MENU ======================= */
  const CSS = `
  #scr-beasts .panel{max-width:1120px;width:min(1120px,94vw);max-height:92vh;overflow:auto}
  .bh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}
  .bh-card{position:relative;text-align:left;padding:14px;border:1px solid rgba(255,190,140,.22);border-radius:6px;background:linear-gradient(160deg,rgba(40,18,10,.75),rgba(8,10,16,.75));color:inherit;font:inherit;cursor:pointer;display:grid;gap:5px;overflow:hidden}
  .bh-card:hover:not([disabled]),.bh-card:focus-visible{border-color:#ffb24a;outline:none}
  .bh-card[disabled]{cursor:not-allowed;opacity:.5}
  .bh-card .tl{font:600 12px/1 system-ui;color:#ffb24a;letter-spacing:.2em}
  .bh-card .nm{font-weight:700;font-size:17px}.bh-card .ti{font-size:12px;opacity:.75;font-style:italic}
  .bh-card .sy{font-size:12px;opacity:.85}.bh-card .st{font-size:11px;letter-spacing:.12em;color:#ffb24a;margin-top:4px}
  .bh-card.done .st{color:#8dffb0}
  .bh-card .glow{position:absolute;right:-30px;top:-30px;width:110px;height:110px;border-radius:50%;background:radial-gradient(circle,var(--g) 0,transparent 70%);opacity:.45}
  .bh-story{margin-top:14px;padding:14px 16px;border-left:3px solid #ffb24a;background:rgba(0,0,0,.35);border-radius:4px;max-width:78ch;line-height:1.55;font-size:14px}
  .bh-story h3{margin:0 0 6px;letter-spacing:.1em}
  .bh-story .cr{opacity:.55;font-size:11px;margin-top:8px}
  .bh-story .go{margin-top:10px}`;
  function build() {
    if ($("scr-beasts")) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const el = document.createElement("div");
    el.className = "screen scrim-left"; el.id = "scr-beasts"; el.hidden = true;
    el.innerHTML = `<div class="panel setup">
      <div><p class="eyebrow">Mode 06 · New</p><h2 class="title">BEAST HUNT</h2><p class="ds">Nine colossal beasts, one to nine tails. Every tail is a weapon, and every beast is stronger than the last. Pick one to read its legend.</p></div>
      <section class="group"><h3>Aircraft</h3><div class="acrow"><div><div class="nm" id="bh-ac-name"></div><div class="ds" id="bh-ac-role"></div></div><span class="spacer"></span><button class="ghost small" id="bh-ac-change">Change</button></div></section>
      <section class="group"><h3>The beasts</h3><div class="bh-grid" id="bh-grid"></div><div class="bh-story" id="bh-story"></div></section>
      <div class="actions"><button class="ghost" id="bh-back">Back</button></div>
    </div>`;
    document.body.appendChild(el);
    if (RJ.ui.SCREENS && !RJ.ui.SCREENS.includes("scr-beasts")) RJ.ui.SCREENS.push("scr-beasts");
    $("bh-back").onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.ui.refreshMain && RJ.ui.refreshMain(); RJ.ui.show("scr-main"); };
    $("bh-ac-change").onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.ui.openHangar("beasts"); };
  }
  let selId = null;
  BH.render = function () {
    build();
    const sel = RJ.ui.fightSel, a = RJ.AIRCRAFT[sel.aircraft], p = P();
    $("bh-ac-name").textContent = a ? a.name : sel.aircraft; $("bh-ac-role").textContent = a ? a.role : "";
    const hex = (c) => "#" + (c >>> 0).toString(16).padStart(6, "0");
    const all = [...BH.DEFS.map((d, i) => ({ d, i })), ...BH.SOON.map((d) => ({ d, soon: true }))].sort((x, y) => x.d.tails - y.d.tails);
    if (!selId) selId = (BH.DEFS.find((d, i) => BH.unlocked(i) && !p.beaten[d.id]) || BH.DEFS[0]).id;
    $("bh-grid").innerHTML = all.map(({ d, i, soon }) => {
      const open = !soon && BH.unlocked(i), done = !soon && p.beaten[d.id];
      return `<button class="bh-card${done ? " done" : ""}" ${soon ? 'data-soon="' + d.tails + '"' : 'data-beast="' + d.id + '"'} style="--g:${soon ? "#555" : hex(d.tint.emissive)}"${soon ? "" : ""}>
        <span class="glow"></span><span class="tl">${"✦".repeat(d.tails)} ${d.tails}-TAIL</span><span class="nm">${esc(d.name)}</span><span class="ti">${esc(d.title)}</span>
        <span class="sy">${esc(soon ? "Coming in the next update." : d.style + " · " + d.sig)}</span>
        <span class="st">${soon ? "NOT YET RELEASED" : done ? "SLAIN · PAINT UNLOCKED" : open ? "READ · HUNT" : "LOCKED · SLAY THE ONE BEFORE"}</span></button>`;
    }).join("");
    const show = (key) => {
      const d = byId(key) || BH.SOON.find((s) => String(s.tails) === String(key));
      if (!d) return;
      const i = BH.DEFS.indexOf(d), open = i >= 0 && BH.unlocked(i);
      $("bh-story").innerHTML = `<h3>${esc(d.name.toUpperCase())} · ${esc(d.title)}</h3><p>${esc(d.story)}</p>` +
        (i >= 0 ? `<p class="cr">Model: ${esc(d.credit)}</p>${open ? `<button class="btn primary go" id="bh-go">HUNT ${esc(d.name.toUpperCase())}</button>` : `<p class="cr">Slay ${esc(BH.DEFS[i - 1].name)} first.</p>`}` : `<p class="cr">This beast arrives in a later update.</p>`);
      const go = $("bh-go"); if (go) go.onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.startGame("beast", { aircraft: sel.aircraft, beast: d.id }); };
    };
    for (const b of document.querySelectorAll("#bh-grid [data-beast]")) b.onclick = () => { selId = b.dataset.beast; show(selId); };
    for (const b of document.querySelectorAll("#bh-grid [data-soon]")) b.onclick = () => show(b.dataset.soon);
    show(selId);
  };
  BH.show = function () { BH.render(); RJ.ui.show("scr-beasts"); };
  function addButton() {
    const modes = document.querySelector("#scr-main .modes");
    if (!modes || $("btn-beasts")) return;
    const b = document.createElement("button");
    b.className = "mode"; b.id = "btn-beasts";
    b.innerHTML = `<span class="k">MODE 06 · NEW</span><span class="nm">BEAST HUNT</span><span class="ds">Colossal tailed beasts, kilometres tall. Every tail is a weapon. Break their weak points and bring them down.</span>`;
    b.onclick = () => { RJ.ui.click && RJ.ui.click(); BH.show(); };
    modes.appendChild(b);
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", addButton); else addButton();
  setTimeout(addButton, 0);
})(window.RJ);

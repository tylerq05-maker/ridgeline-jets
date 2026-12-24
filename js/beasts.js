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
  const tv = V3(), tv2 = V3(), tv3 = V3(), tq = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _ax1 = V3(), _ax2 = V3();
  const M = RJ.modes;

  /* ======================= THE BEASTS ======================= */
  const DIR = "assets/beasts/";
  BH.DEFS = [
    { id: "cinderhound", tails: 1, name: "Cinderhound", title: "The Ember Wolf", file: "cinderhound.glb", kind: "walker",
      arena: "desert", time: "sunset", weather: "clear", size: 1400, sizeAxis: "z", speed: 70, anim: 0.55, hp: 2200, dmgK: 0.5,
      tint: { color: 0xa08070, emissive: 0xff5a14, glow: 1.1 }, head: /head/i, chest: /spine1|neck/i, tail: null,
      credit: "Hell Wolf by Fubbi / electricToy (CC BY 4.0)", style: "Stalker", tailBone: /^Bone001/,
      story: "When the old desert cities burned in the Glass War, the fires never fully went out. Something crawled from the coals of the deepest one: a wolf of cooling cinder and bone, fourteen hundred metres from snout to tail, still smouldering. Nomads say it hunts by the heat of engines, that it can smell a jet's afterburner forty kilometres away, and that its single tail is the last flame of a city that refused to die. It has never lost a hunt. It has also never been hunted.",
      brief: "Cinderhound, sir. Fourteen hundred metres of burning wolf. Its ember heart glows when it attacks or tires: that's your shot. The marked ground shows where it will strike. Cut off its tail, and stay high when it crouches: it leaps.",
      sig: "Circles you at ground level, then pounces." },
    { id: "riftmoth", tails: 2, name: "Riftmoth", title: "The Lantern of the Rift", file: "riftmoth.glb", kind: "flyer",
      arena: "clouds", time: "afternoon", weather: "cloudsea", size: 2000, sizeAxis: "x", speed: 80, anim: 0.4, hp: 3000, dmgK: 0.6, alt: 1800,
      tint: { color: 0x9feaff, emissive: 0x6fe7ff, glow: 0.75, mix: 0.0, metal: 0.35, rough: 0.25, desat: 1 }, head: /neck_end|neck/i, chest: /chest/i,
      credit: "Animated Flying Fluttering Butterfly Loop by LasquetiSpice (CC BY 4.0)", style: "Sky artillery",
      story: "High above the cloud sea there is a tear in the sky that only opens at noon, and once a century something flies out of it. Pilots who have seen the Riftmoth describe crystal wings two kilometres across, scales that hum like a radio between stations, and two long tails trailing light like comets. Its dust scrambles every instrument it touches. The last squadron sent to drive it back came home flying by compass and stopwatch, and only half of them came home.",
      brief: "The Riftmoth, sir. It keeps its distance and turns the sky into a firing range. Its two tails fire crossing beams: fly through the gap, not along them. And stay out of its dust, it blinds our sensors.",
      sig: "Keeps its distance and controls the sky." },
    { id: "tidewyrm", tails: 3, name: "Tidewyrm", title: "The Drowned Coil", file: "tidewyrm.glb", kind: "swimmer",
      arena: "ocean", time: "afternoon", weather: "scattered", size: 2100, sizeAxis: "z", speed: 95, anim: 1, hp: 3400, dmgK: 0.65,
      tint: { color: 0x9ab4bc, emissive: 0x4ff0ff, glow: 0.35, mix: 0.55, rough: 0.4, metal: 0.25 }, head: /spine013/i, chest: /spine007|spine008/i, tail: /^Tail_02/i, jaw: /spine012/i,
      clips: { idle: /Idle_Aquatic/, swim: /Swim/, dive: /Dive/, ascend: /Ascend/, bite: /Bite/, breath: /Breath_Fire_Long/, swipe: /Tail_Swipe/ },
      credit: "Leviathan by oliverwstevens (CC BY 4.0)", style: "Ambusher", roarPitch: 0.8,
      story: "Fishermen along the cliffs have a word for the stretch of sea where the water turns flat and black for no reason: the Coil. Ships that cross it lose their engines, then their radios, then their bearings. What lives there is a drowned dragon two kilometres long, barnacled like a wreck, its three tails fanned out beneath the surface like a net. It hunts from below. The first sign of it is the sea rising into a wall, and the second is its jaws.",
      brief: "Tidewyrm, sir. It hunts from under the water: when it dives, watch for the circle on the sea where it will burst out. Its three tail fins and the glowing gills on its chest are the targets. Stay out of the marked lanes when the sea rises into a wave.",
      sig: "Dives, surfaces under you and throws walls of water." },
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
    { id: "obsidian", tails: 8, name: "Obsidian Titan", title: "The Furnace Bull", file: "obsidian.glb", kind: "walker", sea: true,
      arena: "sf", time: "sunset", weather: "scattered", size: 2700, sizeAxis: "z", speed: 60, anim: 0.55, hp: 7200, dmgK: 0.88,
      tint: { color: 0x1d1917, emissive: 0xff5410, glow: 1.5, mix: 0, rough: 0.4, metal: 0.2, lava: 1 }, head: /head_jnt/i, chest: /spine4ik|spine3ik/i, tail: /spine2ik/i,
      credit: "bull walk cycle by C44t (CC BY 4.0)", style: "Siege engine", roarPitch: 0.7,
      story: "When the old fault under the bay finally slipped, the water did not rush in. It boiled away. Out of the steam walked a bull made of cooling lava and black volcanic glass, two and a half kilometres long, with eight chimneys of basalt rising from its back like the stacks of a foundry. Each one vents the fire of the earth itself. Where the Obsidian Titan walks, the sea boils, the bridges sag and the sky turns the colour of a furnace door.",
      brief: "The Obsidian Titan, sir. Its hide is volcanic glass, so don't waste rounds on it: the eight chimneys on its back are the weak points, and every one you break is one less lava bombardment. When its chest glows, the heart is open. If it lowers its head and the ground shows a lane, get out of the lane: it charges.",
      sig: "Bombards the bay with lava and charges like a freight train." },
    { id: "aurelion", tails: 9, name: "Aurelion", title: "The Ninefold, the Last Light", file: "aurelion.glb", kind: "flyer",
      arena: "clouds", time: "sunset", weather: "cloudsea", size: 4200, sizeAxis: "x", speed: 120, anim: 0.5, hp: 8000, dmgK: 0.9, alt: 2200,
      tint: { color: 0xffd28a, emissive: 0xffa02a, glow: 1.0, mix: 0.3, metal: 0.2, rough: 0.35 }, head: /b_Head/i, chest: /B_Spine/i, tail: /B_Tail_0/i,
      credit: "phoenix bird by NORBERTO-3D (CC BY 4.0)", style: "Every style at once",
      story: "Before there were beasts, there was one. When the world was young it split its fire into eight lesser creatures and sent them to the corners of the map to guard them, and kept the ninth flame for itself. Aurelion is a phoenix four kilometres from wingtip to wingtip, and each of its nine tails carries one of its children's powers: ember, light, wind, stone, storm, glass, swarm, cinder and thunder. Every beast you have brought down, it has felt. It is waiting above the clouds at the edge of sunset, and it already knows your name.",
      brief: "This is the last one, sir. Aurelion. Every tail carries the power of a beast we've already beaten. Cut the tails one by one: every tail you sever is one less trick it can use. Good luck. It has been an honour.",
      sig: "Uses the powers of every other beast, one per tail." }
  ];
  // the tails still to come (models not in yet): shown on the Beast Hunt screen with their legend
  BH.SOON = [];
  const byId = (id) => BH.DEFS.find((d) => d.id === id);

  /* ======================= PROGRESS ======================= */
  function P() { const p = RJ.progress.beasts || (RJ.progress.beasts = { beaten: {} }); p.beaten = p.beaten || {}; return p; }
  // a beast unlocks when the one before it is slain (or if you have already slain it before new beasts joined the ladder)
  BH.unlocked = (i) => i === 0 || !!P().beaten[BH.DEFS[i - 1].id] || !!P().beaten[BH.DEFS[i].id] || (!!BH.DEFS[i + 1] && !!P().beaten[BH.DEFS[i + 1].id]);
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
        if (T.lava) {
          // an untextured model turned to obsidian: dark glassy rock with glowing lava veins from 3D noise in the
          // model's own space (so the veins ride with the animation); rjHeat pushes the veins brighter as it's hurt
          n.userData.heat = { value: 0 };
          n.onBeforeCompile = (sh) => {
            sh.uniforms.rjHeat = n.userData.heat; sh.uniforms.rjScale = { value: n.userData.lavaScale || T.lava };
            sh.vertexShader = "varying vec3 vRjP;\n" + sh.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n vRjP = position;");
            sh.fragmentShader = "uniform float rjHeat; uniform float rjScale; varying vec3 vRjP;\n" +
              "float rjH(vec3 p){ return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }\n" +
              "float rjN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(rjH(i), rjH(i + vec3(1,0,0)), f.x), mix(rjH(i + vec3(0,1,0)), rjH(i + vec3(1,1,0)), f.x), f.y), mix(mix(rjH(i + vec3(0,0,1)), rjH(i + vec3(1,0,1)), f.x), mix(rjH(i + vec3(0,1,1)), rjH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n" +
              sh.fragmentShader
                .replace("#include <map_fragment>", "#include <map_fragment>\n vec3 rq = vRjP * rjScale; float rn = rjN(rq) * 0.6 + rjN(rq * 2.3) * 0.3 + rjN(rq * 5.1) * 0.1; float vein = 1.0 - smoothstep(0.0, 0.028 + rjHeat * 0.01, abs(rn - 0.5)); float facet = rjN(rq * 3.7);\n diffuseColor.rgb *= 0.55 + 0.6 * facet;")
                .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance *= vein * (1.0 + rjHeat * 0.8) + 0.015;")
                .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\n roughnessFactor = mix(0.18, 0.75, facet);");
          };
          n.customProgramCacheKey = () => "rjBeastLava";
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
    if (def.tint.lava) {
      // vein size from the raw (unskinned) geometry the shader sees: about fourteen cells along the body
      let raw = 0; skin.traverse((o) => { if (o.isMesh && o.geometry) { o.geometry.computeBoundingBox(); const q = o.geometry.boundingBox.getSize(V3()); raw = Math.max(raw, q.x, q.y, q.z); } });
      for (const m of mats) if (m.userData.heat) m.userData.lavaScale = 14 / Math.max(raw, 1e-6);
    }
    const root = new THREE.Group(); root.add(model);
    const mixer = new THREE.AnimationMixer(skin);
    // clips: the first one loops by default; a beast with named clips (def.clips) can cross-fade between them
    const anims = src.animations || [], acts = {};
    let base = anims[0];
    if (def.clips) for (const k in def.clips) { const c = anims.find((a) => def.clips[k].test(a.name)); if (c) acts[k] = mixer.clipAction(c); }
    if (def.clips && acts.idle) base = acts.idle.getClip();
    let cur = base ? mixer.clipAction(base) : null;
    if (cur) cur.play();
    const play = (name, fade = 0.5, once = false) => {
      const a = acts[name]; if (!a || a === cur) return a ? a.getClip().duration : 0;
      a.reset(); a.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = once; a.play();
      if (cur) cur.crossFadeTo(a, fade, false);
      cur = a; return a.getClip().duration;
    };
    // surface samples (root space) so armour plates can sit on the skin, and the model's own tail (hidden when severed)
    root.updateMatrixWorld(true);
    const smp = [], v = V3();
    skin.traverse((m) => {
      if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
      const Pp = m.geometry.attributes.position, step = Math.max(1, Math.floor(Pp.count / 4000));
      if (m.isSkinnedMesh && m.skeleton) m.skeleton.update();
      for (let i = 0; i < Pp.count; i += step) {
        v.fromBufferAttribute(Pp, i);
        if (m.isSkinnedMesh) { if (m.applyBoneTransform) m.applyBoneTransform(i, v); else if (m.boneTransform) m.boneTransform(i, v); }
        v.applyMatrix4(m.matrixWorld); smp.push(v.x, v.y, v.z);
      }
    });
    let tailRoot = null;
    if (def.tailBone) skin.traverse((o) => { if (!tailRoot && def.tailBone.test(o.name || "")) tailRoot = o; });
    return { root, model, skin, mixer, bones, find, findAll, mats, play, clipNames: anims.map((a) => a.name), samples: new Float32Array(smp), tailRoot, dims: { len: sz.z * s, span: sz.x * s, height: sz.y * s } };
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
    } else if (h.kind === "tidewall") {
      // a moving wall of water: a curtain that is solid teal at the foot and breaks into white foam at the crest
      const g = new THREE.PlaneGeometry(1, 1, 1, 1); g.translate(0, 0.5, 0);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: "varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader: "uniform float t; varying vec2 vU; void main(){ float e = smoothstep(0.0, 0.12, vU.x) * smoothstep(1.0, 0.88, vU.x); float foam = smoothstep(0.6, 1.0, vU.y + 0.08 * sin(vU.x * 40.0 + t * 6.0)); vec3 c = mix(vec3(0.06, 0.3, 0.36), vec3(0.95, 0.98, 1.0), foam); gl_FragColor = vec4(c, (0.78 - 0.3 * foam) * e * smoothstep(1.0, 0.85, vU.y)); }" }));
      m.scale.set(h.w, h.h, 1); m.frustumCulled = false; h.side = V3(-h.dir.z, 0, h.dir.x); m.quaternion.setFromUnitVectors(V3(0, 0, 1), h.dir); h.mesh = m; RJ.scene.add(m);
    } else if (h.kind === "meteor") {
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), RJ.bossfx.chunkMat(0x2a2420, h.glow || 0xff6a20)); m.scale.setScalar(h.r); m.frustumCulled = false; m.position.copy(h.pos); h.mesh = m; RJ.scene.add(m);
    } else if (h.kind === "strike") {
      const m = new THREE.Mesh(geo().ring, addMat(0xffffff, { opacity: 0.9 })); m.scale.setScalar(h.r); m.position.copy(h.pos); m.frustumCulled = false; h.mesh = m; RJ.scene.add(m);
    }
    BH.hazards.push(h);
    return h;
  }
  /* Replay (js/replay.js): the beast as it really stood, 20 times a second: where it was, every bone, and the loose pieces that
   * follow it (tails, rods, torn-off parts, its double). Nothing is re-simulated; the live fight stays frozen meanwhile. */
  const loose = (b) => [...b.tailFx.map((t) => t.g), ...b.extras.map((e) => e.g), ...(b.twins || []).map((t) => t.root)].filter(Boolean);
  const boneList = (b) => b._bl || (b._bl = Object.values(b.I.bones).filter((o) => o && o.quaternion));
  function put10(o, d, i) { const p = o.position, q = o.quaternion, s = o.scale; d[i] = p.x; d[i + 1] = p.y; d[i + 2] = p.z; d[i + 3] = q.x; d[i + 4] = q.y; d[i + 5] = q.z; d[i + 6] = q.w; d[i + 7] = s.x; d[i + 8] = s.y; d[i + 9] = s.z; }
  BH.snap = function () {
    if (!BH.list.length) return null;
    return BH.list.map((b) => {
      const B = boneList(b), X = loose(b), d = new Float32Array(10 + B.length * 7), x = new Float32Array(X.length * 10);
      put10(b.root, d, 0); B.forEach((o, k) => { const i = 10 + k * 7, p = o.position, q = o.quaternion; d[i] = p.x; d[i + 1] = p.y; d[i + 2] = p.z; d[i + 3] = q.x; d[i + 4] = q.y; d[i + 5] = q.z; d[i + 6] = q.w; });
      X.forEach((o, k) => put10(o, x, k * 10));
      return { b, d, X, x, on: b.root.visible, xo: X.map((o) => o.visible) };
    });
  };
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), mix1 = (a, b, k) => a + (b - a) * k;
  function lay(o, A, B, i, k, sc) {
    o.position.set(mix1(A[i], B[i], k), mix1(A[i + 1], B[i + 1], k), mix1(A[i + 2], B[i + 2], k));
    qa.set(A[i + 3], A[i + 4], A[i + 5], A[i + 6]); qb.set(B[i + 3], B[i + 4], B[i + 5], B[i + 6]); o.quaternion.copy(qa.slerp(qb, k));
    if (sc) o.scale.set(mix1(A[i + 7], B[i + 7], k), mix1(A[i + 8], B[i + 8], k), mix1(A[i + 9], B[i + 9], k));
  }
  /** Stand every beast as it was between two snapshots (k 0..1). What was not there yet is hidden. */
  BH.pose = function (s0, s1, k) {
    for (const b of BH.list) {
      const e = (s0 || []).find((q) => q.b === b), n = (s1 || []).find((q) => q.b === b) || e;
      if (!e) { b.root.visible = false; for (const o of loose(b)) o.visible = false; continue; }
      b.root.visible = e.on; lay(b.root, e.d, n.d, 0, k, true);
      boneList(b).forEach((o, j) => lay(o, e.d, n.d, 10 + j * 7, k));
      for (const o of loose(b)) { const j = e.X.indexOf(o), m = n.X.indexOf(o); o.visible = j >= 0 && e.xo[j]; if (j >= 0) { if (m === j) lay(o, e.x, n.x, j * 10, k, true); else lay(o, e.x, e.x, j * 10, 0, true); } }
      b.root.updateMatrixWorld(true);
    }
  };
  /** Meshes of attacks in flight and glows that have no recorded place: out of sight during a replay. */
  BH.unposed = () => [...BH.hazards.flatMap((h) => [h.mesh, h.bolt]), ...BH.list.flatMap((b) => [...Object.values(b.fx || {}), b.coreGlow])].filter((o) => o && o.isObject3D);

  function killHazard(i) { const h = BH.hazards[i]; if (h.mesh) { RJ.scene.remove(h.mesh); } if (h.bolt) RJ.scene.remove(h.bolt); BH.hazards.splice(i, 1); }
  function hurt(pl, dmg, by, why) {
    if (!pl || !pl.alive || dmg <= 0 || BH.safe) return;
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
      if (h.kind === "tidewall") {
        h.pos.addScaledVector(h.dir, h.speed * dt); h.mesh.position.set(h.pos.x, -20, h.pos.z); h.mesh.material.uniforms.t.value = h.t;
        h.mesh.scale.y = h.h * Math.min(1, h.t / 0.6) * (h.t > h.life - 0.6 ? Math.max(0, (h.life - h.t) / 0.6) : 1);
        if (RJ.fx && (h.fxT = (h.fxT || 0) - dt) <= 0) { h.fxT = RJ.bossfx.lite() ? 0.08 : 0.04; for (let k = 0; k < 4; k++) { const q = tv.copy(h.pos).addScaledVector(h.side, R(h.w * 0.5)); RJ.fx.smokeP.spawn(q.x, h.mesh.scale.y * (0.8 + Math.random() * 0.25), q.z, h.dir.x * 200 + R(20), 30 + Math.random() * 40, h.dir.z * 200 + R(20), 1.6 + Math.random(), 30, 110, 0.94, 0.97, 1, 0.65, -30, 0.5); } }
        if (pl && pl.alive) {
          const rel = tv.copy(pl.pos).sub(h.pos), along = rel.dot(h.dir), across = Math.abs(rel.dot(h.side));
          if (!h.hitDone && Math.abs(along) < 110 && across < h.w * 0.5 && pl.agl < h.mesh.scale.y) { h.hitDone = true; hurt(pl, h.dmg, h.beast, h.name); pl.pos.y += 40; pl.pos.addScaledVector(h.dir, 60); if (RJ.camKick) RJ.camKick(1.3); if (RJ.fx) RJ.fx.splash(pl.pos, 3); }
          else if (!h.hitDone && !h.ccDone && Math.abs(along) < 110 && (across < h.w * 0.5 + 220 && pl.agl < h.h + 220)) { h.ccDone = true; if (h.beast && h.beast.closeCall) h.beast.closeCall(h.A, "Past the wave"); }
        }
        if (h.t > h.life) killHazard(i);
        continue;
      }
      if (h.kind === "meteor") {
        if (h.grav) h.vel.y -= RJ.G0 * h.grav * dt;
        h.pos.addScaledVector(h.vel, dt); h.mesh.position.copy(h.pos); h.mesh.rotation.x += dt * 2; h.mesh.rotation.z += dt * 1.3;
        if (RJ.fx && (h.fxT = (h.fxT || 0) - dt) <= 0) { h.fxT = RJ.bossfx.lite() ? 0.05 : 0.025; RJ.fx.fire(h.pos, tv.copy(h.vel).multiplyScalar(-0.15), h.r * 1.4); RJ.fx.smoke(h.pos, tv.copy(h.vel).multiplyScalar(-0.05), h.r * 1.2, 0.14, 4, 0.55); }
        if (pl && pl.alive && !h.hitP && h.pos.distanceTo(pl.pos) < h.r + 60) { h.hitP = true; hurt(pl, h.dmg * 0.7, h.beast, h.name); }
        const g = RJ.world.ground(h.pos.x, h.pos.z);
        if (h.pos.y <= g + h.r * 0.3 || h.t >= h.life) {
          const at = V3(h.pos.x, g, h.pos.z);
          RJ.bossfx.blast(tv.copy(at).setY(g + 40), 4, { debris: 5, size: 30, sound: Math.random() < 0.6 });
          RJ.bossfx.wave(at, h.R * 1.6, 0.9, 0xffa060, 120);
          if (RJ.fx && RJ.fx.groundBlast) RJ.fx.groundBlast(at, 3);
          if (pl && pl.alive) {
            const dh = Math.hypot(pl.pos.x - at.x, pl.pos.z - at.z), agl = pl.pos.y - g, clear = agl > 450 ? agl - 450 : dh - h.R;
            if (clear < 0) hurt(pl, h.dmg * (1 - Math.max(0, dh) / h.R * 0.5), h.beast, h.name);
            else if (clear < 260 && h.beast && h.A && !h.hitP) h.beast.closeCall(h.A, "Under the meteors");
          }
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
          else if (Math.abs(d - r) < 140 && pl.agl < h.h + 220 && !h.ccDone && h.beast && h.beast.closeCall) { h.ccDone = true; h.beast.closeCall(null, "Over the shockwave"); }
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
  BH.clear = function () { for (let i = BH.hazards.length - 1; i >= 0; i--) killHazard(i); for (const b of BH.list) b.dispose(); BH.list.length = 0; BH.safe = false; };

  /* ======================= BOSS SCRIPTS: acts, arena changes, reveals ======================= */
  /* Every fight runs in three acts. Act 1 teaches the attacks; at the first threshold the beast breaks open, changes
   * the arena and reveals a new weak point (act 2); at the second it throws everything (act 3). Below `finish` of its
   * health it collapses and waits for the finishing strike. Dying restarts the current act (a checkpoint per act). */
  const BB = () => RJ.bossfx, BS = () => RJ.beastScore;
  const ROMAN = ["", "I", "II", "III"];
  BH.BOSS = {
    default: {
      thresholds: [0.66, 0.33], finish: 0.07,
      acts: [{ name: "THE HUNT" }, { name: "FURY", sub: "It's fighting harder" }, { name: "LAST STAND", sub: "Everything it has" }],
      grades: [null, { exposure: 0.96, sat: 1.08, contrast: 1.05, tint: [1.04, 0.98, 0.95] }, { exposure: 0.9, sat: 1.16, contrast: 1.1, tint: [1.1, 0.9, 0.86] }]
    },
    cinderhound: {
      emerge: "sand", color: 0xff6a20, thresholds: [0.66, 0.33], finish: 0.07, hero: "belly",
      acts: [
        { name: "THE HUNT", sub: "Learn how it hunts" },
        { name: "WILDFIRE", sub: "The desert is burning" },
        { name: "LAST EMBER", sub: "Its heart is open. Finish it" }
      ],
      grades: [null, { exposure: 0.9, sat: 1.14, contrast: 1.1, tint: [1.16, 0.9, 0.76] }, { exposure: 0.84, sat: 1.22, contrast: 1.16, tint: [1.28, 0.82, 0.68] }],
      reveal: ["", "Molten Spine", "Burning Core"],
      lines: [
        "",
        "Its armour's gone, sir, and look at that spine: it's molten. And the desert is on fire. Stay above the flames.",
        "Its chest has cracked wide open. That's the core. Everything it has is coming now: keep moving and hit the core."
      ]
    }
  };
  const bossOf = (def) => Object.assign({}, BH.BOSS.default, BH.BOSS[def.id] || {});

  BH.BOSS.tidewyrm = {
    emerge: "sea", color: 0x3fe0ff, thresholds: [0.66, 0.33], finish: 0.07, hero: "breach",
    acts: [{ name: "THE DEEP", sub: "Learn where it surfaces" }, { name: "MAELSTROM", sub: "The sea is turning" }, { name: "TSUNAMI", sub: "Its gills are open. End it" }],
    grades: [null, { exposure: 0.86, sat: 0.92, contrast: 1.1, tint: [0.86, 0.98, 1.1] }, { exposure: 0.8, sat: 1.05, contrast: 1.16, tint: [0.8, 1.0, 1.2] }],
    breath: { steam: true, color: 0xcff6ff, core: 0xffffff, tele: 0x2fd0ff, name: "scalding steam", r: 300 },
    eruption: { water: true, color: 0xe8f8ff, tele: 0x2fd0ff, h: 1300, name: "a water spout" },
    plates: { mat: [0x5e5a50, 0x3ff0ff], list: [[/spine006/i, 0, 0.13, 0.42, 1], [/spine007/i, 0, 0.13, 0.42, 1], [/spine008/i, 0, 0.12, 0.4, 1], [/spine009/i, 0, 0.11, 0.36, 1], [/spine010/i, 0, 0.1, 0.32, 2], [/spine011/i, 0, 0.09, 0.3, 2], [/spine007/i, 1, 0.12, 0.24, 2], [/spine007/i, -1, 0.12, 0.24, 2]] },
    reveal2: { name: "Gill Slits", bone: /spine010|spine011/i, r: 0.05 },
    lines: ["", "It's whipping the sea into a whirlpool, sir. Stay high over the middle, it drags anything low into the eye. And its gills are open now.", "Its armour's gone and it's raising the whole ocean. Climb over the waves and finish it."]
  };
  BH.BOSS.obsidian = {
    emerge: "sea", color: 0xff5410, thresholds: [0.66, 0.33], finish: 0.07, hero: "belly",
    acts: [{ name: "THE FURNACE", sub: "Break its chimneys" }, { name: "BOILING BAY", sub: "The sea is boiling" }, { name: "MELTDOWN", sub: "Its heart is pure lava. Finish it" }],
    grades: [null, { exposure: 0.9, sat: 1.1, contrast: 1.1, tint: [1.14, 0.94, 0.84] }, { exposure: 0.84, sat: 1.22, contrast: 1.18, tint: [1.3, 0.84, 0.7] }],
    breath: { color: 0xff6a20, core: 0xffe8a0, tele: 0xff3a0a, name: "molten breath", r: 380, len: 3300 },
    eruption: { color: 0xff6a2a, tele: 0xff3a0a, h: 1700, name: "a lava geyser" },
    meteor: { name: "volcanic rock", glow: 0xff4a10 },
    plates: { mat: [0x1c1816, 0xff5410], list: [[/spine1ik/i, 0, 0.13, 0.3, 1], [/spine2ik/i, 0, 0.13, 0.32, 1], [/spine3ik/i, 0, 0.13, 0.32, 1], [/spine4ik/i, 1, 0.12, 0.2, 2], [/spine4ik/i, -1, 0.12, 0.2, 2], [/neck_jnt/i, 1, 0.1, 0.16, 2], [/neck_jnt/i, -1, 0.1, 0.16, 2]] },
    reveal2: { name: "Magma Spine", bone: /spine2ik/i, r: 0.05 },
    lines: ["", "The bay's boiling, sir! Stay out of the steam vents down low, and look: its spine's pure magma now.", "It's melting from the inside. The core's open: everything into the core!"]
  };

  /** Tidewyrm act 2: a whirlpool kilometres wide turns round the beast. Low over it, the spray drags you to the eye. */
  function maelstrom(b) {
    const M = { c: b.pos.clone().setY(0), R: 4200, t: 0, fxT: 0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, a: { value: 0 } },
      vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform float time; uniform float a; varying vec2 vP; void main(){ float r = length(vP); float ang = atan(vP.y, vP.x); float s = sin(ang * 5.0 + log(r + 0.02) * 9.0 + time * 1.6); float foam = smoothstep(0.55, 1.0, s) * smoothstep(1.0, 0.75, r) * smoothstep(0.03, 0.2, r); float eye = smoothstep(0.16, 0.0, r); gl_FragColor = vec4(vec3(0.85, 0.95, 1.0) * foam + vec3(0.02, 0.05, 0.08) * eye, (foam * 0.55 + eye * 0.7) * a); }",
      transparent: true, depthWrite: false, side: THREE.DoubleSide
    });
    M.mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 96), mat); M.mesh.rotation.x = -Math.PI / 2; M.mesh.scale.setScalar(M.R); M.mesh.position.set(M.c.x, 3, M.c.z); M.mesh.renderOrder = 5; M.mesh.frustumCulled = false;
    RJ.scene.add(M.mesh); b.extraMeshes = (b.extraMeshes || []).concat([M.mesh]);
    BB().wave(M.c, M.R, 2.4, 0xe8f6ff, 160);
    M.tick = (dt, pl) => {
      M.t += dt; mat.uniforms.time.value = M.t; mat.uniforms.a.value = Math.min(1, M.t / 3);
      if (RJ.fx && (M.fxT -= dt) <= 0) {
        M.fxT = BB().lite() ? 0.12 : 0.05;
        const a = Math.random() * TAU, r = M.R * (0.2 + Math.random() * 0.8), x = M.c.x + Math.cos(a) * r, z = M.c.z + Math.sin(a) * r, sp = 260 * (1 - r / M.R) + 60;
        RJ.fx.smokeP.spawn(x, 6, z, -Math.sin(a) * sp, 12 + Math.random() * 20, Math.cos(a) * sp, 3 + Math.random() * 2, 30, 110, 0.92, 0.96, 1, 0.45, 0, 0.2);
      }
      if (pl && pl.alive) {
        const dx = M.c.x - pl.pos.x, dz = M.c.z - pl.pos.z, d = Math.hypot(dx, dz);
        if (d < M.R && pl.agl < 480) {
          const k = (1 - d / M.R) * (1 - pl.agl / 480);
          pl.pos.x += dx / (d || 1) * 90 * k * dt; pl.pos.z += dz / (d || 1) * 90 * k * dt;
          if (d < 700) hurt(pl, 30 * dt, b, "the maelstrom");
          if (!M.warned) { M.warned = true; RJ.ui.flash("THE MAELSTROM HAS YOU", "Climb!", 1.2, true); }
        } else M.warned = false;
      }
    };
    return M;
  }
  /** Obsidian Titan act 2: the bay boils. Steam vents tower out of the water; low through them, the steam scalds. */
  function boilingBay(b) {
    const W = { c: b.pos.clone().setY(0), vents: [], t: 0 };
    const n = BB().lite() ? 12 : 22;
    for (let i = 0; i < n; i++) { const a = Math.random() * TAU, r = 1600 + Math.random() * 6200; W.vents.push({ p: V3(W.c.x + Math.cos(a) * r, 0, W.c.z + Math.sin(a) * r), t: Math.random(), r: 260 + Math.random() * 200 }); }
    for (const v of W.vents) v.p.y = RJ.world.ground(v.p.x, v.p.z);
    W.tick = (dt, pl) => {
      W.t += dt;
      for (const v of W.vents) {
        if ((v.t -= dt) > 0) continue;
        v.t = BB().lite() ? 0.35 : 0.18;
        if (RJ.fx) {
          RJ.fx.smokeP.spawn(v.p.x + R(v.r * 0.4), v.p.y + 5, v.p.z + R(v.r * 0.4), R(10), 70 + Math.random() * 60, R(10), 7 + Math.random() * 4, v.r * 0.6, v.r * 3.2, 0.92, 0.93, 0.95, 0.5, 0.4, 0.15);
          if (Math.random() < 0.35) RJ.fx.fireP.spawn(v.p.x + R(v.r * 0.3), v.p.y + 4, v.p.z + R(v.r * 0.3), R(5), 25 + Math.random() * 20, R(5), 0.9, v.r * 0.25, v.r * 0.6, 1.2, 0.5, 0.15, 0.8, 3, 1);
        }
      }
      if (pl && pl.alive && pl.agl < 420) for (const v of W.vents) if (Math.hypot(pl.pos.x - v.p.x, pl.pos.z - v.p.z) < v.r * 1.3) { hurt(pl, 26 * dt, b, "boiling steam"); if (!W.warned) { W.warned = true; RJ.ui.flash("SCALDING STEAM", "Stay above the vents", 1.1, true); setTimeout(() => (W.warned = false), 3000); } break; }
    };
    return W;
  }
  /* ---- the six original beasts on the three-act framework: each act 2 changes the arena its own way ---- */
  Object.assign(BH.BOSS, {
    riftmoth: { emerge: "sky", color: 0x6fe7ff, heroAtk: "spread", arena: "pillars",
      acts: [{ name: "THE LANTERN", sub: "Learn its patterns" }, { name: "RIFT STORM", sub: "The rift is open" }, { name: "SHATTERED SKY", sub: "Its core is bare" }],
      grades: [null, { exposure: 0.92, sat: 1.12, contrast: 1.08, tint: [0.92, 1.0, 1.14] }, { exposure: 0.86, sat: 1.2, contrast: 1.14, tint: [0.95, 0.92, 1.25] }],
      reveal2: { name: "Rift Core", bone: /chest/i, r: 0.04 },
      lines: ["", "The rift's open, sir! Light is coming down through it in columns: watch the circles at our height.", "Its wings are cracking. The core is bare: hit it with everything."] },
    ironback: { emerge: "sand", color: 0xffa040, heroAtk: "howl", arena: "rockfall",
      acts: [{ name: "THE MOUNTAIN", sub: "Break the maces" }, { name: "LANDSLIDE", sub: "The mountains are coming down" }, { name: "BEDROCK", sub: "Its ore heart is open" }],
      grades: [null, { exposure: 0.92, sat: 0.95, contrast: 1.1, tint: [1.08, 1.0, 0.9] }, { exposure: 0.86, sat: 1.1, contrast: 1.16, tint: [1.2, 0.92, 0.8] }],
      reveal2: { name: "Ore Heart", bone: /Spine1/i, r: 0.045 },
      lines: ["", "It's bringing the mountains down, sir! Rock is falling on the marked circles.", "Its plates are hanging off. The ore heart's showing: finish it."] },
    voltgeist: { emerge: "storm", color: 0x7fd0ff, heroAtk: "howl", arena: "blackout",
      acts: [{ name: "THE STORM CAT", sub: "Catch it reappearing" }, { name: "BLACKOUT", sub: "The city has gone dark" }, { name: "OVERLOAD", sub: "Its heart is arcing open" }],
      grades: [null, { exposure: 0.72, sat: 0.85, contrast: 1.18, tint: [0.82, 0.92, 1.2] }, { exposure: 0.7, sat: 1.05, contrast: 1.22, tint: [0.85, 0.95, 1.35] }],
      reveal2: { name: "Arc Spine", bone: /c_spine_02|c_spine_01/i, r: 0.035 },
      lines: ["", "It's drained the whole city, sir. Lightning is coming down everywhere: watch the circles.", "It's overloading. The heart is wide open: hit it now."] },
    mirrorwing: { emerge: "sky", color: 0xa8f0ff, heroAtk: "maw", arena: "mirrors",
      acts: [{ name: "THE DUEL", sub: "It flies like a fighter" }, { name: "HALL OF MIRRORS", sub: "The sky is full of glass" }, { name: "SHATTERPOINT", sub: "Its glass heart is bare" }],
      grades: [null, { exposure: 0.96, sat: 1.05, contrast: 1.08, tint: [0.98, 1.02, 1.1] }, { exposure: 0.9, sat: 1.15, contrast: 1.14, tint: [1.05, 0.98, 1.18] }],
      reveal2: { name: "Glass Heart", bone: /spine_03/i, r: 0.03 },
      lines: ["", "It's filled the sky with mirrors, sir. Don't fly into the glass.", "Its scales are shattering. The glass heart is bare: finish it."] },
    hivecrown: { emerge: "sand", color: 0xc8ff3a, heroAtk: "howl", arena: "swarms",
      acts: [{ name: "THE QUEEN", sub: "Burst the hives" }, { name: "INFESTATION", sub: "The city is crawling" }, { name: "LAST BROOD", sub: "Its crown is cracked" }],
      grades: [null, { exposure: 0.9, sat: 1.05, contrast: 1.1, tint: [0.98, 1.08, 0.9] }, { exposure: 0.84, sat: 1.15, contrast: 1.16, tint: [1.02, 1.15, 0.85] }],
      reveal2: { name: "Brood Sac", bone: /Spine1|Hips/i, r: 0.035 },
      lines: ["", "The hives have burst all over the city, sir. Steer clear of the swarm clouds.", "Its crown's cracked open. Everything into it!"] },
    aurelion: { emerge: "sky", color: 0xffa02a, heroAtk: "spread", arena: "flare",
      acts: [{ name: "THE NINEFOLD", sub: "Cut the tails" }, { name: "SOLAR FLARE", sub: "The sun is answering it" }, { name: "THE LAST LIGHT", sub: "Its heart is the sun. End it" }],
      grades: [null, { exposure: 1.02, sat: 1.15, contrast: 1.1, tint: [1.16, 1.0, 0.82] }, { exposure: 0.92, sat: 1.25, contrast: 1.18, tint: [1.28, 0.92, 0.75] }],
      reveal2: { name: "Sun Spine", bone: /B_Spine/i, r: 0.03 },
      lines: ["", "The sun itself is answering it, sir! Columns of fire at our height: watch the circles.", "Its fire is going out. The heart of the sun is open: this is it."] }
  });
  /** A barrage that never stops while the act lasts: telegraphed strikes around the jet (columns of light, falling
   * rock, lightning). cfg: { kind: "pillar"|"rock"|"bolt", every, n, r, delay, lead, spread, color, name } */
  function barrage(b, cfg) {
    const A = { next: 4, strikes: [] };
    const air = cfg.kind === "pillar";
    A.tick = (dt, pl) => {
      for (let i = A.strikes.length - 1; i >= 0; i--) {
        const s = A.strikes[i]; s.t += dt;
        if (s.t >= cfg.delay && !s.fired) {
          s.fired = true;
          if (cfg.kind === "bolt") { lightning(V3(s.p.x + R(200), s.p.y + 4500, s.p.z + R(200)), s.p, 0xe8f4ff, 16); if (RJ.audio.thunder) RJ.audio.thunder(pl ? pl.pos.distanceTo(s.p) : 3000); BB().flash(0.12, [0.85, 0.92, 1]); }
          if (cfg.kind === "pillar") { s.beam = beamMesh(cfg.color, 0xffffff); setBeam(s.beam, V3(s.p.x, s.top, s.p.z), V3(0, -1, 0), s.top - s.p.y + 50, cfg.r * 0.55, 1); BB().shell(V3(s.p.x, s.alt, s.p.z), cfg.r * 1.4, 0.5, cfg.color); }
          if (pl && pl.alive && cfg.kind !== "rock") { const dh = Math.hypot(pl.pos.x - s.p.x, pl.pos.z - s.p.z); if (dh < cfg.r) hurt(pl, cfg.dmg, b, cfg.name); else if (dh < cfg.r + 240) b.closeCall(null, cfg.near); }
        }
        if (s.beam) { s.beam.userData.outer.material.opacity = 0.55 * Math.max(0, 1 - (s.t - cfg.delay) / 0.9); s.beam.userData.inner.material.opacity = 0.95 * Math.max(0, 1 - (s.t - cfg.delay) / 0.9); }
        if (s.t > cfg.delay + 1) { if (s.beam) RJ.scene.remove(s.beam); A.strikes.splice(i, 1); }
      }
      if (!pl || !pl.alive || b.cine || b.pendingAct || b.downed || BH.safe) return;
      if ((A.next -= dt) > 0) return;
      A.next = cfg.every * (0.75 + Math.random() * 0.5);
      for (let i = 0; i < cfg.n; i++) {
        const p = pl.pos.clone().addScaledVector(pl.vel, cfg.lead + i * 0.35).add(V3(R(cfg.spread), 0, R(cfg.spread)));
        const g = RJ.world.ground(p.x, p.z); p.y = g;
        if (cfg.kind === "rock") {
          const from = p.clone().add(V3(R(1600), 3400, R(1600)));
          BB().tele({ shape: "circle", pos: p, r: cfg.r, dur: cfg.delay, hold: 0.3, color: cfg.color });
          hazard({ kind: "meteor", pos: from, vel: p.clone().sub(from).divideScalar(cfg.delay), r: 60, life: cfg.delay, dmg: cfg.dmg, beast: b, name: cfg.name, target: p, A: null, R: cfg.r, glow: 0xff7a2a });
          continue;
        }
        const alt = pl.pos.y;
        BB().tele(air ? { shape: "circle", pos: p, y: alt, r: cfg.r, dur: cfg.delay, hold: 0.4, color: cfg.color } : { shape: "circle", pos: p, r: cfg.r, dur: cfg.delay, hold: 0.3, color: cfg.color });
        A.strikes.push({ p, t: 0, alt, top: alt + 6000 });
      }
    };
    A.dispose = () => { for (const s of A.strikes) if (s.beam) RJ.scene.remove(s.beam); };
    return A;
  }
  /** Mirrorwing act 2: huge panes of glass hang in the sky, turning slowly. Flying into one hurts. */
  function mirrorHall(b) {
    const H = { panes: [], t: 0 };
    const mat = new THREE.MeshStandardMaterial({ color: 0xe8f2ff, metalness: 1, roughness: 0.06, transparent: true, opacity: 0.55, side: THREE.DoubleSide, emissive: 0x5fa8c8, emissiveIntensity: 0.15 });
    const edge = addMat(0xbff6ff, { opacity: 0.7 });
    const c = b.pos.clone();
    for (let i = 0; i < (BB().lite() ? 7 : 11); i++) {
      const a = (i / 11) * TAU + R(0.3), r = 2200 + Math.random() * 4800, w = 500 + Math.random() * 500, h = 800 + Math.random() * 700;
      const g = new THREE.Group(), pane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat), fr = new THREE.Mesh(new THREE.PlaneGeometry(1.03, 1.03), edge);
      fr.position.z = -0.5; g.add(fr, pane); g.scale.set(w, h, 1); pane.frustumCulled = fr.frustumCulled = false;
      g.position.set(c.x + Math.cos(a) * r, Math.max(RJ.world.ground(c.x + Math.cos(a) * r, c.z + Math.sin(a) * r) + h * 0.6, c.y - 400 + Math.random() * 1400), c.z + Math.sin(a) * r);
      g.rotation.y = Math.random() * TAU; RJ.scene.add(g);
      H.panes.push({ g, w, h, spin: R(0.05), cd: 0 });
      BB().shell(g.position, Math.max(w, h), 0.8, 0xbff6ff);
    }
    b.extraMeshes = (b.extraMeshes || []).concat(H.panes.map((q) => q.g));
    H.tick = (dt, pl) => {
      H.t += dt;
      for (const q of H.panes) {
        q.g.rotation.y += q.spin * dt; q.cd = Math.max(0, q.cd - dt);
        if (!pl || !pl.alive || q.cd > 0) continue;
        const loc = q.g.worldToLocal(tv.copy(pl.pos));
        if (Math.abs(loc.z * q.g.scale.z) < 40 && Math.abs(loc.x) < 0.5 && Math.abs(loc.y) < 0.5) {
          q.cd = 2; hurt(pl, 40, b, "a mirror pane");
          if (RJ.fx) for (let k = 0; k < 40; k++) RJ.fx.spark(pl.pos, V3(R(200), R(200), R(200)));
          if (BS()) BS().impact(0.8, 1.5); if (RJ.camKick) RJ.camKick(1);
        }
      }
    };
    return H;
  }
  /** Hivecrown act 2: the hives burst across the city; swarm clouds hang over the streets and drift after you. */
  function swarms(b) {
    const S = { clouds: [], t: 0 };
    for (let i = 0; i < (BB().lite() ? 5 : 8); i++) { const a = Math.random() * TAU, r = 1800 + Math.random() * 4500; S.clouds.push({ p: V3(b.pos.x + Math.cos(a) * r, 0, b.pos.z + Math.sin(a) * r), r: 380 + Math.random() * 220, fx: 0 }); }
    for (const c of S.clouds) c.p.y = RJ.world.ground(c.p.x, c.p.z) + 400 + Math.random() * 900;
    S.tick = (dt, pl) => {
      S.t += dt;
      for (const c of S.clouds) {
        if (pl && pl.alive) c.p.addScaledVector(tv.copy(pl.pos).sub(c.p).normalize(), 22 * dt); // they drift after you, slowly
        if (RJ.fx && (c.fx -= dt) <= 0) {
          c.fx = BB().lite() ? 0.12 : 0.05;
          for (let k = 0; k < 3; k++) { const q = tv.copy(c.p).add(V3(R(c.r), R(c.r * 0.6), R(c.r))); RJ.fx.smokeP.spawn(q.x, q.y, q.z, R(30), R(15), R(30), 2.5 + Math.random(), 14, 40, 0.1, 0.13, 0.05, 0.7, 0, 0.5); RJ.fx.fireP.spawn(q.x, q.y, q.z, R(80), R(80), R(80), 0.8, 3, 2, 0.7, 1.0, 0.25, 0.9, 0, 1); }
        }
        if (pl && pl.alive && pl.pos.distanceTo(c.p) < c.r) { hurt(pl, 14 * dt, b, "the swarm"); pl.jamT = Math.max(pl.jamT || 0, 0.4); }
      }
    };
    return S;
  }
  function blackout(b) {
    const A = barrage(b, { kind: "bolt", every: 4.5, n: 3, r: 260, delay: 1.7, lead: 1.4, spread: 900, color: 0x9fd4ff, dmg: 32, name: "lightning", near: "Past the lightning" });
    const t0 = A.tick;
    A.tick = (dt, pl) => { t0(dt, pl); if (Math.random() < dt * 0.4) { const p = b.pos.clone().add(V3(R(6000), 0, R(6000))); p.y = RJ.world.ground(p.x, p.z); lightning(V3(p.x, p.y + 5000, p.z), p, 0xdfefff, 10); BB().flash(0.06, [0.8, 0.9, 1]); } };
    return A;
  }
  function arenaFor(b) {
    switch (b.boss.arena) {
      case "pillars": return barrage(b, { kind: "pillar", every: 6, n: 3, r: 300, delay: 1.8, lead: 1.6, spread: 1000, color: 0x8ff0ff, dmg: 30, name: "a rift column", near: "Past the column" });
      case "flare": return barrage(b, { kind: "pillar", every: 5, n: 4, r: 320, delay: 1.7, lead: 1.5, spread: 1100, color: 0xffb040, dmg: 34, name: "a solar flare", near: "Out of the flare" });
      case "rockfall": return barrage(b, { kind: "rock", every: 6, n: 4, r: 300, delay: 2.2, lead: 1.8, spread: 1200, color: 0xff7a2a, dmg: 36, name: "a falling boulder", near: "Under the rockfall" });
      case "blackout": return blackout(b);
      case "mirrors": return mirrorHall(b);
      case "swarms": return swarms(b);
    }
    return null;
  }
  /** Cinderhound act 2: the desert catches fire. A ring of flame closes round the arena, fires burn across the
   * sand and smoke towers into a darkening sky. Flying low through the flames burns; above them it is only smoke. */
  function wildfire(b) {
    const W = { c: b.pos.clone(), R: 7600, ring: [], patches: [], t: 0 };
    const n = BB().lite() ? 40 : 76;
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = W.c.x + Math.sin(a) * W.R, z = W.c.z + Math.cos(a) * W.R; W.ring.push({ p: V3(x, RJ.world.ground(x, z), z), t: Math.random(), big: i % 4 === 0 }); }
    for (let i = 0; i < (BB().lite() ? 8 : 16); i++) { const a = Math.random() * TAU, r = 1500 + Math.random() * 5200, x = W.c.x + Math.sin(a) * r, z = W.c.z + Math.cos(a) * r; W.patches.push({ p: V3(x, RJ.world.ground(x, z), z), t: Math.random(), s: 1.5 + Math.random() * 2 }); }
    // the ring lights up from the beast outward: a shock of flame racing round the horizon
    BB().wave(W.c, W.R, 2.2, 0xff8a3a, 420);
    return W;
  }
  function tickWildfire(W, dt, pl, b) {
    W.t += dt;
    const grow = RJ.clamp(W.t / 2.2, 0, 1);
    for (const f of W.ring) {
      if ((f.t -= dt) > 0) continue;
      f.t = BB().lite() ? 0.22 : 0.12;
      if (grow < 1 && Math.random() > grow) continue;
      BB().groundFlame(f.p, 3.4);
      if (f.big && Math.random() < 0.35) BB().smokeTower(tv.copy(f.p).setY(f.p.y + 260), 1.6);
    }
    for (const f of W.patches) { if ((f.t -= dt) > 0) continue; f.t = 0.3; BB().groundFlame(f.p, f.s); if (Math.random() < 0.12) BB().smokeTower(tv.copy(f.p).setY(f.p.y + 120), 1); }
    if (pl && pl.alive) {
      const dh = Math.hypot(pl.pos.x - W.c.x, pl.pos.z - W.c.z);
      if (Math.abs(dh - W.R) < 260 && pl.agl < 620) { hurt(pl, 34 * dt, b, "the wall of fire"); if (!W.warned) { W.warned = true; RJ.ui.flash("WALL OF FIRE", "Climb over it", 1.2, true); } }
      else W.warned = false;
      // the fire is a border: past it, a pull back to the fight
      if (dh > W.R + 2500 && (W.far = (W.far || 0) + dt) > 1) { W.far = 0; RJ.ui.flash("TURN BACK", "The fight is inside the ring of fire", 1.4, true); }
    }
  }

  /* ======================= THE BEAST ======================= */
  class Beast {
    constructor(def, inst, pos, yaw) {
      this.def = def; this.I = inst; this.root = inst.root; this.mixer = inst.mixer;
      this.pos = pos.clone(); this.yaw = yaw; this.pitch = 0; this.roll = 0; this.vel = V3(); this.speed = def.speed * 0.5; this.vy = 0;
      this.hp = this.maxHp = def.hp; this.stage = 1; this.act = 1; this.alive = true; this.dying = 0; this.t = 0;
      this.boss = bossOf(def); this.thresholds = this.boss.thresholds;
      this.L = inst.dims.len; this.S = inst.dims.span; this.H = inst.dims.height;
      this.fwd = V3(0, 0, -1); this.right = V3(1, 0, 0);
      this.attack = null; this.cool = 4; this.glow = 0; this.tellText = ""; this.exposed = false;
      this.parts = []; this.tailFx = []; this.extras = []; this.plates = [];
      this.emergeY = 0; this.cine = false; this.invuln = false; this.stagger = 0; this.pendingAct = 0; this.downed = false;
      this.pose = { bones: [], lookYaw: 0, lookPitch: 0, flinch: 0, flinchV: 0, ok: false };
      this.heroN = 0;
      RJ.scene.add(this.root);
      this.build();
      this.place();
      this.setupPose();
    }
    /** Weak points and the body, per beast. */
    build() {
      const d = this.def, I = this.I, L = this.L, H = this.H, S = this.S;
      const part = (o) => { const p = new Part(this, o); this.parts.push(p); if (o.bonus != null) p.bonus = o.bonus; if (o.dormant) { p.alive = false; p.dormant = true; } else RJ.combat.add(p); return p; };
      // the body: a big, armoured target in the chest (damage mostly absorbed)
      this.core = part({ name: d.name, r: Math.max(L, S) * 0.12, bone: I.find(d.chest), hp: d.hp, mult: 0.5, core: true });
      const head = I.find(d.head);
      if (d.id === "cinderhound") {
        this.heart = part({ name: "Ember Heart", r: L * 0.05, bone: I.find(d.chest), off: [0, -H * 0.08, -L * 0.06], hp: 900, weak: true, mult: 0.25, tag: "heart" });
        this.tailP = part({ name: "Cinder Tail", r: L * 0.045, frac: "tail", hp: 700, weak: true, tag: "tail" });
        this.procTails(1, 0xff6a20, L * 0.42, L * 0.03);
        this.spine = part({ name: "Molten Spine", r: L * 0.055, bone: I.find(/Spine1/i), hp: 1200, weak: true, mult: 1, tag: "spine", dormant: true, bonus: 0.08 });
        this.headB = head;
        this.buildPlates();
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
      } else if (d.id === "tidewyrm") {
        this.procTails(3, 0x4ff0ff, L * 0.3, L * 0.018);
        this.tailPs = [0, 1, 2].map((k) => part({ name: `Tail Fin ${k + 1}`, r: L * 0.035, frac: "tail" + k, hp: 620, weak: true, tag: "tail" }));
        this.heart = part({ name: "Gill Heart", r: L * 0.05, bone: I.find(d.chest), off: [0, -H * 0.1, -L * 0.03], hp: 1500, weak: true, mult: 0.3, tag: "heart" });
        const rv = this.boss.reveal2; this.spine = part({ name: rv.name, r: L * rv.r, bone: I.find(rv.bone), hp: 1200, weak: true, mult: 1, tag: "spine", dormant: true, bonus: 0.08 });
        this.headB = head; this.buildPlatesCfg(this.boss.plates);
      } else if (d.id === "obsidian") {
        this.procChimneys(8);
        this.chims = this.tailFx.map((T, k) => part({ name: `Chimney ${k + 1}`, r: L * 0.03, frac: "rod" + k, hp: 480, weak: true, tag: "tail" }));
        this.heart = part({ name: "Furnace Heart", r: L * 0.05, bone: I.find(d.chest), off: [0, -H * 0.05, -L * 0.08], hp: 1800, weak: true, mult: 0.3, tag: "heart" });
        const rv = this.boss.reveal2; this.spine = part({ name: rv.name, r: L * rv.r, bone: I.find(rv.bone), hp: 1400, weak: true, mult: 1, tag: "spine", dormant: true, bonus: 0.08 });
        this.headB = head; this.buildPlatesCfg(this.boss.plates);
      } else if (d.id === "aurelion") {
        const P9 = [["Ember", 0xff6a20, "breath"], ["Light", 0x8ff0ff, "crossbeam"], ["Wind", 0xd0f0ff, "vortex"], ["Stone", 0xc08a50, "flak"], ["Storm", 0x9fd4ff, "bolts"],
          ["Glass", 0xe8ffff, "beam"], ["the Hive", 0xc8ff3a, "swarm"], ["Cinder", 0xff3a10, "volley"], ["Thunder", 0xffffff, "storm"]];
        this.powers = P9;
        for (let k = 0; k < 9; k++) this.procTails(1, P9[k][1], S * 0.32, S * 0.008);
        this.tailFx.forEach((T, k) => (T.spread = (k - 4) * 0.55));
        this.tailPs = P9.map((p, k) => part({ name: `Tail of ${p[0]}`, r: S * 0.018, frac: "tail" + k, hp: 700, weak: true, tag: "tail", power: p[2] }));
        this.heart = part({ name: "Heart of the Sun", r: S * 0.03, bone: I.find(d.chest), hp: 3000, weak: true, mult: 0.2, tag: "heart" });
      }
      this.headB = this.headB || head;
      const rv = this.boss.reveal2;
      if (rv && !this.spine) { const B = I.find(rv.bone) || I.find(d.chest); this.spine = part({ name: rv.name, r: Math.max(L, S) * rv.r, bone: B, hp: 1100, weak: true, mult: 1, tag: "spine", dormant: true, bonus: 0.08 }); }
      if (!this.heart) this.heart = part({ name: "Core", r: Math.max(L, S) * 0.045, bone: I.find(d.chest), hp: 2000, weak: true, mult: 0.3, tag: "heart", dormant: true });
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
      if (d.kind === "walker" && !this.leap && !this.vy && !this.dying) this.pos.y = this.groundAt(this.pos);
      this.fwd.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)); this.right.set(-this.fwd.z, 0, this.fwd.x);
      this.root.position.copy(this.pos); this.root.position.y += this.emergeY || 0;
      this.root.rotation.set(0, 0, 0); this.root.rotateY(this.yaw); this.root.rotateX(this.pitch); this.root.rotateZ(this.roll);
      this.root.updateMatrixWorld(true);
    }
    groundAt(p) {
      const L = this.L * 0.3, W = RJ.world;
      if (this.def.sea && W.isWaterAt && W.isWaterAt(p.x, p.z) && W.terrainHeight(p.x, p.z) < 0) return Math.max(W.terrainHeight(p.x, p.z) * 0.15, -this.H * 0.2); // wading in the bay
      return Math.max(W.ground(p.x, p.z), (W.ground(p.x + this.fwd.x * L, p.z + this.fwd.z * L) + W.ground(p.x - this.fwd.x * L, p.z - this.fwd.z * L)) * 0.5) - this.H * 0.02;
    }
    /** Damage arriving on a part. Body hits are mostly absorbed by the hide, open weak points take full damage
     * plus a bonus, cannon rounds do far less than missiles. Health never drops past the current act's threshold:
     * reaching it starts the act break (see the mode). */
    hit(part, amount, attacker, kind) {
      if (!this.alive || this.dying) return;
      const pl = attacker && attacker.isPlayer ? attacker : null;
      if (this.invuln || this.cine || this.pendingAct) {
        if (pl && (this._immT || 0) < this.t) { this._immT = this.t + 2; RJ.ui.flash("NO EFFECT", "It can't be hurt right now", 0.7); }
        return;
      }
      if (this.def.kind === "swimmer" && this.pos.y < -this.H * 0.55 && !this.leap) {
        if (pl && (this._immT || 0) < this.t) { this._immT = this.t + 2; RJ.ui.flash("IT'S UNDER THE WATER", "Wait for it to surface", 0.8); }
        return;
      }
      const gun = kind === "gun";
      let k = part.mult;
      if (this.def.id === "voltgeist" && this.phaseT > 0) k *= 2; // caught mid-teleport
      if (this.def.id === "ironback" && part.core && this.maces.every((m) => m.broken)) k = 0.45; // plates hanging off
      if (this.def.id === "mirrorwing" && part.tag === "throat" && this.headOn) k = 1;
      const open = part.weak && k >= 0.99;
      if (open) k = 1.4;                          // an exposed weak point: the shot that counts
      const wk = gun ? (open ? 0.3 : 0.12) : 1;   // the hide turns most cannon rounds
      let dmg = amount * k * wk;
      if (this.downed) {
        // collapsed: a missile into the core is the killing blow (or the finishing dive, see the mode)
        if (!gun && amount > 30 && (part.core || part.tag === "heart" || part.tag === "core") && pl) this.finishBy = pl;
        dmg = 0;
      }
      if (part.weak && !part.core && !this.downed) {
        part.hp -= amount * wk * (part.tag === "heart" || part.tag === "throat" || part.tag === "core" ? k : Math.max(k, 1));
        if (part.hp <= 0 && !part.broken && part.breakable !== false) { this.breakPart(part, attacker); dmg = 0; }
      }
      const dealt = this.applyDamage(dmg);
      part.lastHitBy = attacker; part.lastHitAt = this.t;
      if (pl) {
        pl.stats.dmgDealt += dealt; RJ.emit("hitmarker", part); this._hitT = 0.15; this._lagHold = 0.45;
        part._acc = (part._acc || 0) + dealt;
        if ((!gun || this.t - (part._popT || -9) > 0.4) && part._acc >= 1) { BB().pop(part.pos, part._acc, open); part._acc = 0; part._popT = this.t; }
      }
      if (!gun && RJ.fx) { RJ.fx.explosion(part.pos, 0.6 + amount / 100, null); RJ.fx.smoke(part.pos, V3(), part.radius * 0.5, 0.2, 4, 0.5); }
      if (open && !gun) {
        // it feels that: a spray of glowing ichor, a flinch, and the stagger meter fills
        BB().ichor(part.pos, this.def.tint.emissive, 28, 80); this.flinch(0.12 + amount / 700); this.stagger += amount;
        if (BS()) BS().impact(0.35, 0.8);
        BB().rumble(0.3, 0.5, 120);
      } else if (open && gun && Math.random() < 0.2) { BB().ichor(part.pos, this.def.tint.emissive, 5, 40); this.stagger += amount * 0.5; this.flinch(0.015); }
      else if (!gun && amount > 20) this.flinch(0.04);
      if (this.stagger > 260 && !this.downed && !this.pendingAct) { this.stagger = 0; this.staggerHit(); }
    }
    /** Health loss that respects the act thresholds. Returns what was actually taken. */
    applyDamage(dmg) {
      if (!(dmg > 0) || !this.alive || this.dying || this.pendingAct || this.downed) return 0;
      if (this.act < 3 && this.thresholds[this.act - 1] != null) {
        const floor = this.thresholds[this.act - 1] * this.maxHp;
        if (this.hp - dmg <= floor) { const d = Math.max(0, this.hp - floor); this.hp = floor; this.queueAct(this.act + 1); return d; }
      } else if (this.act >= 3) {
        const fl = this.boss.finish * this.maxHp;
        if (this.hp - dmg <= fl) { const d = Math.max(0, this.hp - fl); this.hp = fl; this.goDown(); return d; }
      }
      this.hp -= dmg; return dmg;
    }
    flinch(k) { this.pose.flinchV += k * 9; }
    /** A heavy blow while it's telling: the attack breaks off and it's winded for a moment. */
    staggerHit(big) {
      const A = this.attack;
      if (A && (A.t < (A.tell || 0) || big)) this.cancelAttack();
      this.recoverT = Math.max(this.recoverT || 0, big ? 3.5 : 2.6); this.cool = Math.max(this.cool, this.recoverT + 1.2);
      this.flinch(big ? 0.7 : 0.45); this.rear = 0;
      if (!big) RJ.ui.flash("STAGGERED", "It's reeling: hit the open weak points", 1.1);
      this.roar(0.7, true);
    }
    breakPart(part, by) {
      part.broken = true; part.alive = false;
      RJ.combat.remove(part);
      const dealt = this.applyDamage(this.maxHp * (part.bonus != null ? part.bonus : 0.12));
      BB().blast(part.pos, 4, { debris: 8, mat: this.plateMat || null, size: this.L * 0.012, sound: false }); // the event below plays it
      BB().ichor(part.pos, this.def.tint.emissive, 70, 140);
      BB().punch(0.7, [1.25, 0.95, 0.75]); BB().flash(0.22, [1, 0.9, 0.7]); BB().rumble(0.9, 1, 450);
      if (BS()) BS().impact(1.1, 1);
      if (by && by.isPlayer && dealt > 0) BB().pop(part.pos, dealt, true);
      RJ.emit("explosion", { pos: part.pos.clone(), big: 2 });
      const fr = part.frac || "", idx = fr === "tail" ? 0 : fr.startsWith("tail") ? +fr.slice(4) : fr.startsWith("rod") ? +fr.slice(3) : -1;
      const tf = idx >= 0 ? this.tailFx[idx] : null;
      if (tf && tf.chim && tf.alive) RJ.scene.attach(tf.g); // off the spine before it topples
      if (tf && tf.alive) this.severTail(tf);
      if (part.tag === "tail" && this.I.tailRoot && (this.def.tails === 1 || this.tailFx.every((t) => !t.alive))) this.I.tailRoot.scale.setScalar(0.001);
      RJ.ui.flash(part.tag === "tail" ? "TAIL SEVERED" : "WEAK POINT DESTROYED", part.tag === "tail" && this.def.id === "cinderhound" ? "No more cinder volleys" : part.name, 1.8);
      if (RJ.radio) RJ.radio.call("Lead", part.tag === "tail" ? pick(["Tail's off! It's losing power!", "Got the tail!"]) : pick(["Weak point down!", "That hurt it!"]), { voice: false });
      this.staggerHit(true);
      RJ.emit("beastPart", { beast: this, part });
    }
    severTail(tf) {
      tf.alive = false;
      // the severed tail falls as one burning piece, crashes into the ground and lies there smouldering
      const g = tf.g;
      if (tf.pts) {
        const c = V3(); for (const p of tf.pts) c.add(p); c.multiplyScalar(1 / tf.pts.length);
        for (const m of g.children) m.position.sub(c);
        g.position.copy(c);
      }
      tf.falling = true;
      this.extras.push({ g, v: V3(R(40), 30, R(40)).addScaledVector(this.fwd, -this.speed * 0.5), t: 0, spin: V3(R(0.5), R(0.3), R(0.5)), len: tf.len || 300, rad: tf.rad || 30, crash: true });
    }
    /** Health reached the act threshold: freeze, cancel everything; the mode plays the act break. */
    queueAct(n) {
      if (this.pendingAct || n > 3) return;
      this.pendingAct = n; this.invuln = true;
      this.cancelAttack();
    }
    /** The dramatic part of an act break (armour shatters, the new weak point shows). Called by the mode's cinematic. */
    transitionFx(n) {
      this.roar(1.8);
      BB().flash(0.5, [1, 0.8, 0.55]); BB().punch(1, [1.3, 0.9, 0.7]); BB().rumble(1, 1, 900);
      this.flinch(0.9);
      if (this.def.id === "cinderhound") {
        if (n === 2) { this.shatter(1); this.reveal(this.spine); }
        if (n === 3) { this.shatter(2); this.heart.name = "Burning Core"; this.heart.callsign = "Burning Core"; this.heart.tag = "core"; this.heart.radius *= 1.35; this.reveal(this.heart); if (this.coreGlow) this.coreGlow.visible = true; }
      }
      else {
        // every other beast: its armour cracks off (if it has any), then the hidden weak point (act 2), then the core (act 3)
        if (this.plates.length) this.shatter(n - 1);
        if (n === 2 && this.spine) this.reveal(this.spine);
        if (n === 3 && this.heart) { this.heart.name = this.heart.callsign = this.def.id === "tidewyrm" ? "Open Gills" : this.def.id === "obsidian" ? "Molten Core" : "Exposed Core"; this.heart.tag = "core"; this.heart.radius *= 1.35; this.reveal(this.heart); if (this.coreGlow) this.coreGlow.visible = true; }
      }
      const at = this.revealPart && this.revealPart.alive ? this.revealPart.pos : this.core.pos;
      BB().blast(at, 5, { debris: 14, mat: this.plateMat || null, size: this.L * 0.014 });
      BB().ichor(at, this.def.tint.emissive, 80, 160);
    }
    reveal(p) {
      if (!p) return;
      this.revealPart = p;
      if (!p.alive && !p.broken) { p.alive = true; p.dormant = false; RJ.combat.add(p); }
      if (p.glow) p.glow.visible = true;
    }
    /** The act begins for real (after the cinematic): new arena, new grade, it can be hurt again. */
    beginAct(n) {
      this.act = this.stage = n; this.pendingAct = 0; this.invuln = false;
      const g = this.boss.grades[n - 1]; if (g) BB().setGrade(g);
      this.cool = 2.5; this.recoverT = 0;
      if (this.def.id === "cinderhound") {
        if (n === 2) { this.arena = wildfire(this); this.forceNext = "howl"; this.cool = 3.5; }
        if (n === 3) this.forceNext = "meteor";
      } else if (this.def.id === "tidewyrm") {
        if (n === 2) { this.arena = maelstrom(this); this.forceNext = "breach"; this.cool = 3.5; }
        if (n === 3) this.forceNext = "tsunami";
      } else if (this.def.id === "obsidian") {
        if (n === 2) { this.arena = boilingBay(this); this.forceNext = "howl"; this.cool = 3.5; }
        if (n === 3) this.forceNext = "meteor";
      } else if (this.boss.arena && n === 2) { this.arena = arenaFor(this); this.forceNext = this.boss.heroAtk; this.cool = 3.5; }
    }
    /** Armour plates (group k) crack off and fall. */
    shatter(group) {
      for (const P of this.plates) {
        if (P.group !== group || P.gone) continue;
        P.gone = true;
        const p = P.m.getWorldPosition(V3()), s = P.m.getWorldScale(V3()), out = tv.copy(p).sub(this.pos).setY(0).normalize();
        P.m.parent.remove(P.m);
        for (let k = 0; k < 3; k++) BB().chunk({ pos: p.clone().add(V3(R(s.x * 0.3), R(s.y), R(s.z * 0.3))), vel: out.clone().multiplyScalar(60 + Math.random() * 90).add(V3(R(40), 90 + Math.random() * 120, R(40))), size: Math.max(s.x, s.z) * (0.28 + Math.random() * 0.18), mat: this.plateMat, trail: k ? "smoke" : "fire", life: 16 });
        BB().ichor(p, this.def.tint.emissive, 16, 90);
        if (RJ.fx) RJ.fx.explosion(p, 3, null);
      }
    }
    /** Act 3's floor: it collapses and waits for the finishing strike. */
    goDown() {
      if (this.downed) return;
      this.downed = true; this.downT = 0; this.cancelAttack(); this.invuln = false;
      for (const p of this.parts) if (p.tag === "heart" || p.tag === "core") p.mult = 1;
      RJ.ui.flash(`${this.def.name.toUpperCase()} IS DOWN`, "Finish it", 2.2);
      this.roar(1.4, true); this.flinch(0.8);
      BB().punch(0.8); BB().rumble(1, 1, 800);
    }
    roar(k, pained) {
      const d = RJ.camera ? RJ.camera.position.distanceTo(this.pos) : 3000;
      if (BS() && BS().roar) BS().roar(d, { gain: Math.min(1.3, 0.6 + (k || 1) * 0.35), dur: pained ? 1.6 : 2.2 + (k || 1) * 0.4, pitch: (pained ? 1.25 : 1) * (this.def.roarPitch || 1) });
      else if (RJ.audio.thunder) RJ.audio.thunder(Math.max(200, d * 0.6));
      const near = RJ.clamp(1.3 - d / 9000, 0.2, 1);
      if (RJ.camKick) RJ.camKick(0.5 * (k || 1) * near);
      BB().rumble(0.6 * (k || 1) * near, 0.8, 500);
    }
    kill(by, kind) {
      if (!this.alive) return;
      this.alive = false; this.dying = 0.0001; this.hp = 0; this.attack = null; this.downed = false;
      for (const p of this.parts) { if (p.alive) { p.alive = false; RJ.combat.remove(p); } }
      this.core.alive = false; this.core.state = "falling";
      RJ.emit("destroyed", { ac: this.core, by: by && by.isPlayer ? by : (RJ.game.mode && RJ.game.mode.player), cause: kind === "gun" ? "gun" : "missile" });
      this.roar(2.2, true);
    }
    /** Stop whatever attack is running and clear its telegraphs and effects. */
    cancelAttack() {
      const A = this.attack;
      if (A && A.decals) for (const h of A.decals) h.done();
      if (A && A.gate) BB().gateKill(A.gate);
      if (this.gate) { BB().gateKill(this.gate); this.gate = null; }
      for (const k in this.fx || {}) if (this.fx[k] && this.fx[k].isObject3D) this.fx[k].visible = false;
      this.attack = null; this.glow = 0; this.tellText = ""; this.rear = 0; this.whip = 0.35; this.lookAt = null;
      if (this.mirror) { this.mirror = false; }
      this.depthT = null; this.chargeRun = null;
    }
    dispose() {
      RJ.scene.remove(this.root);
      for (const t of this.tailFx) RJ.scene.remove(t.g);
      for (const e of this.extras) RJ.scene.remove(e.g);
      for (const p of this.parts) if (p.alive) RJ.combat.remove(p);
      for (const k in this.fx || {}) if (this.fx[k]) RJ.scene.remove(this.fx[k]);
      for (const tw of this.twins || []) RJ.scene.remove(tw.root);
      for (const m of this.extraMeshes || []) RJ.scene.remove(m);
      if (this.arena && this.arena.dispose) this.arena.dispose();
    }

    /* ---------- per step ---------- */
    update(dt, pl) {
      this.t += dt;
      const d = this.def;
      this.restorePose();
      if (this.dying) return this.updateDeath(dt);
      if (!this.cine) this.brain(dt, pl);
      else this.speed = RJ.damp(this.speed, 0, 3, dt);
      if (this.downed) this.downTick(dt);
      const moving = d.kind === "walker" ? RJ.clamp(this.speed / d.speed, this.cine || this.downed ? 0.04 : 0.25, 1.4) : 1;
      this.mixer.timeScale = d.anim * moving * (1 + (this.act - 1) * 0.15) * (this.downed ? 0.2 : 1);
      if (d.clips) { this.clipLockT = (this.clipLockT || 0) - dt; if (this.clipLockT <= 0 && !this.leap) this.clip(this.speed > 30 && !this.downed ? "swim" : "idle"); }
      this.mixer.update(dt);
      this.place();
      this.applyPose(dt, pl);
      this.syncParts(dt);
      this.updateTails(dt);
      this.updateExtras(dt);
      this.tickAct(dt, pl);
      // glow: tells push it up, the act sets the floor, wounds make it flicker
      const g0 = d.tint.glow * (1 + (this.act - 1) * 0.6), want = g0 * (1 + this.glow * 3) * (this.downed ? 1.6 + Math.sin(this.t * 9) * 0.5 : 1);
      for (const m of this.I.mats) m.emissiveIntensity = RJ.damp(m.emissiveIntensity, want * (0.9 + 0.1 * Math.sin(this.t * 6)), 6, dt);
      if (this.plateMat) {
        const th = this.thresholds, f = this.hp / this.maxHp;
        const crack = this.act === 1 ? 1 - (f - th[0]) / (1 - th[0]) : this.act === 2 ? 1 - (f - th[1]) / (th[0] - th[1]) : 1;
        this.plateMat.emissiveIntensity = RJ.damp(this.plateMat.emissiveIntensity, 0.12 + RJ.clamp(crack, 0, 1) * 2.6 + this.glow * 0.8, 3, dt);
      }
      if (pl && pl.alive && !this.cine && !BH.safe) this.collide(pl);
      if ((this.footT = (this.footT || 0) - dt) <= 0 && d.kind === "walker" && this.speed > 15 && !this.leap && !this.cine) {
        this.footT = RJ.clamp(60 / this.speed, 0.6, 2.2) / (1 + this.act * 0.1);
        const dist = RJ.camera ? RJ.camera.position.distanceTo(this.pos) : 3000;
        if (dist < 9000 && RJ.camKick) RJ.camKick(0.25 * (1 - dist / 9000));
        const fp = tv.copy(this.pos).addScaledVector(this.fwd, this.L * R(0.3)).addScaledVector(this.right, this.S * R(0.4));
        if (RJ.fx) { if (d.sea && RJ.world.isWaterAt(fp.x, fp.z)) { fp.y = 0; RJ.fx.splash(fp, 5); RJ.fx.smoke(fp, V3(0, 30, 0), 80, 0.95, 4, 0.5); } else RJ.fx.dust(fp, 3); }
      }
    }
    /* ---------- procedural motion on top of the animation clip: head tracking, flinch, breathing ---------- */
    setupPose() {
      const I = this.I, P = this.pose, head = I.find(this.def.head);
      const add = (b, role) => { if (b && !P.bones.some((x) => x.b === b)) P.bones.push({ b, role, save: b.quaternion.clone() }); };
      add(head, "head");
      const nk = I.find(/neck/i); if (nk && nk !== head) add(nk, "neck");
      const ch = I.find(this.def.chest); if (ch && ch !== nk && ch !== head) add(ch, "chest");
      P.ok = P.bones.length > 0;
    }
    restorePose() { for (const x of this.pose.bones) x.b.quaternion.copy(x.save); }
    applyPose(dt, pl) {
      const P = this.pose; if (!P.ok) return;
      P.flinchV += (-P.flinch * 70 - P.flinchV * 10) * dt; P.flinch = RJ.clamp(P.flinch + P.flinchV * dt, -0.6, 0.6);
      let yawT = 0, pitchT = 0;
      const tgt = this.lookAt || (pl && pl.alive ? pl.pos : null), head = P.bones[0];
      if (tgt && head && !this.downed) {
        head.b.getWorldPosition(tv);
        const dx = tgt.x - tv.x, dy = tgt.y - tv.y, dz = tgt.z - tv.z, h = Math.hypot(dx, dz);
        const rel = ((Math.atan2(-dx, -dz) - this.yaw + Math.PI * 3) % TAU) - Math.PI;
        if (Math.abs(rel) < 2.3) { yawT = RJ.clamp(rel, -0.95, 0.95); pitchT = RJ.clamp(Math.atan2(dy, h) - this.pitch, -0.3, 0.55); }
      }
      const k = this.def.kind === "walker" ? 1 : 0.5;
      P.lookYaw = RJ.damp(P.lookYaw, yawT * k, 2.2, dt); P.lookPitch = RJ.damp(P.lookPitch, pitchT * k, 2.2, dt);
      const breathe = Math.sin(this.t * 1.2) * 0.02 * (this.downed ? 3 : 1);
      for (const x of P.bones) {
        x.save.copy(x.b.quaternion);
        const par = x.b.parent; if (!par) continue;
        par.getWorldQuaternion(tq).invert();
        const up = _ax1.set(0, 1, 0).applyQuaternion(tq), rt = _ax2.copy(this.right).applyQuaternion(tq);
        const w = x.role === "head" ? 0.55 : x.role === "neck" ? 0.45 : 0;
        const pitch = P.lookPitch * w + P.flinch * (x.role === "chest" ? 0.5 : x.role === "neck" ? 0.4 : 0.45) + (x.role === "chest" ? breathe : 0) - (this.downed && x.role !== "chest" ? 0.25 : 0);
        x.b.quaternion.premultiply(_q1.setFromAxisAngle(up, P.lookYaw * w)).premultiply(_q2.setFromAxisAngle(rt, pitch));
      }
    }
    /** Collapsed in act 3: slumps, heaves, bleeds fire. */
    downTick(dt) {
      this.downT += dt;
      this.speed = RJ.damp(this.speed, 0, 3, dt);
      this.rear = 0.12 + Math.sin(this.downT * 1.3) * 0.03;
      this.glow = 0.6 + 0.4 * Math.sin(this.downT * 5);
      if (RJ.fx && (this.downFx = (this.downFx || 0) - dt) <= 0) {
        this.downFx = 0.12;
        const c = (this.heart || this.core).pos;
        BB().ichor(tv2.copy(c).add(V3(R(40), R(30), R(40))), this.def.tint.emissive, 3, 30);
        if (Math.random() < 0.3) RJ.fx.smoke(c, V3(0, 30, 0), 60, 0.15, 6, 0.5);
      }
    }
    /** Per-act effects that run every step (arena changes, burning body). */
    tickAct(dt, pl) {
      if (this.arena && this.def.id === "cinderhound") tickWildfire(this.arena, dt, pl, this);
      else if (this.arena && this.arena.tick) this.arena.tick(dt, pl);
      if (this.def.tint.lava) for (const m of this.I.mats) if (m.userData.heat) m.userData.heat.value = RJ.damp(m.userData.heat.value, (this.act - 1) * 0.4 + this.glow * 0.4 + (this.downed ? 0.6 : 0), 2, dt);
      if (this.def.id === "cinderhound" && RJ.fx && this.act >= 2 && (this.actFx = (this.actFx || 0) - dt) <= 0) {
        this.actFx = BB().lite() ? 0.12 : 0.06;
        // the molten spine leaks fire; in act 3 the whole body sheds embers
        const sp = this.spine && this.spine.alive ? this.spine.pos : null;
        if (sp) RJ.fx.fire(tv.copy(sp).add(V3(R(this.L * 0.05), 0, R(this.L * 0.05))), V3(R(8), 40, R(8)), 40 + Math.random() * 40);
        if (this.act >= 3) { const p = tv.copy(this.pos).add(V3(R(this.L * 0.35), this.H * (0.3 + Math.random() * 0.5), R(this.L * 0.35))); RJ.fx.fireP.spawn(p.x, p.y, p.z, R(20), 40 + Math.random() * 40, R(20), 1.5 + Math.random(), 4, 1, 1.2, 0.6, 0.2, 1, 10, 0.3); }
      }
      if (this.coreGlow) { const s = (this.heart.radius || 50) * (0.9 + 0.12 * Math.sin(this.t * 7)); this.coreGlow.scale.setScalar(s); }
      if (this.spineGlow) this.spineGlow.material.opacity = 0.55 + 0.3 * Math.sin(this.t * 4);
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
      if (this.heart) { this.heart.mult = open || this.heart.tag === "core" || this.downed ? 1 : 0.35; this.exposed = open && this.heart.alive; if (this.coreGlow && this.coreGlow.visible) this.coreGlow.position.copy(this.heart.pos); }
      if (this.throat) { const pl = RJ.game.mode && RJ.game.mode.player; this.headOn = !!pl && tv.copy(pl.pos).sub(this.throat.pos).normalize().dot(this.fwd) > 0.55; this.throat.mult = this.headOn ? 1 : 0.15; this.exposed = this.headOn; }
      if (this.hide) this.hide.mult = this.maces.every((m) => m.broken) ? 1 : 0.1;
    }
    updateTails(dt) {
      for (const T of this.tailFx) {
        if (!T.alive && !T.falling) continue;
        if (T.falling) continue;
        if (T.chim) {
          // the chimneys ride on its back (attached to the spine) and vent fire and smoke
          if (RJ.fx && (T.fxT = (T.fxT || 0) - dt) <= 0) { T.fxT = BB().lite() ? 0.2 : 0.09; const o = T.g.localToWorld(tv.set(0, 1.0, 0)); RJ.fx.fire(o, V3(R(6), 50 + this.glow * 90, R(6)), 30 + this.glow * 60); if (Math.random() < 0.5) RJ.fx.smoke(o, V3(R(6), 45, R(6)), 45, 0.1, 6, 0.55); }
          continue;
        }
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
        if (!e.down) {
          e.v.y -= RJ.G0 * 0.7 * dt; e.g.position.addScaledVector(e.v, dt);
          e.g.rotation.x += e.spin.x * dt; e.g.rotation.y += e.spin.y * dt; e.g.rotation.z += e.spin.z * dt;
          if (RJ.fx && Math.random() < 0.5) { RJ.fx.smoke(e.g.position, V3(), 50, 0.15, 5, 0.5); RJ.fx.fire(e.g.position, V3(0, 20, 0), 40); }
          const g = RJ.world.ground(e.g.position.x, e.g.position.z);
          if (e.crash && e.g.position.y < g + (e.rad || 30) * 2) {
            // it hits the ground: a column of dust (or a sea splash), a thud you feel, then it lies there burning
            e.down = true; e.g.position.y = g + (e.rad || 30);
            e.g.rotation.x = R(0.15); e.g.rotation.z = R(0.15);
            const sea = RJ.world.isWaterAt && RJ.world.isWaterAt(e.g.position.x, e.g.position.z);
            if (RJ.fx) { if (sea) RJ.fx.splash(e.g.position, 8); else { RJ.fx.groundBlast ? RJ.fx.groundBlast(e.g.position, 5) : RJ.fx.dust(e.g.position, 6); RJ.fx.dust(e.g.position, 8); } }
            BB().wave(e.g.position, (e.len || 300) * 2.2, 1.6, sea ? 0xd8f0ff : 0xffc890, 120);
            BB().chunkBurst(e.g.position, 6, 90, { size: (e.rad || 30) * 0.8 });
            const cd = RJ.camera ? RJ.camera.position.distanceTo(e.g.position) : 5000;
            if (RJ.camKick) RJ.camKick(RJ.clamp(1.4 - cd / 6000, 0, 1.2));
            if (BS()) BS().impact(RJ.clamp(1.2 - cd / 9000, 0.2, 1), 0.6);
            if (RJ.audio.explosion) RJ.audio.explosion(cd, 2);
          }
          if (e.t > 20) e.down = true;
        } else {
          if (RJ.fx && Math.random() < 0.25) { RJ.fx.fire(tv.copy(e.g.position).add(V3(R(e.len * 0.3 || 60), 0, R(e.len * 0.3 || 60))), V3(0, 25, 0), 35); if (Math.random() < 0.2) RJ.fx.smoke(e.g.position, V3(0, 20, 0), 80, 0.12, 8, 0.4); }
          if (e.t > 40) { e.g.position.y -= dt * 4; if (e.t > 52) { RJ.scene.remove(e.g); this.extras.splice(i, 1); } }
        }
      }
    }
    /** Flying into the beast: an ellipsoid round its body (not while you dive through an open gate). */
    collide(pl) {
      if ((this.noCollideT = (this.noCollideT || 0) - 1 / 120) > 0) return;
      const G = this.gate || this.finGate;
      if (G && G.on && pl.pos.distanceTo(G.pos) < G.r * 3) return;
      if (this.downed && this.heart && pl.pos.distanceTo(this.heart.pos) < this.L * 0.3) return;
      tv.copy(pl.pos).sub(this.root.position);
      const wk = this.def.kind !== "flyer";
      const lx = tv.dot(this.right), lz = tv.dot(this.fwd), ly = tv.y - (this.def.kind === "walker" ? this.H * 0.5 : 0);
      const a = this.L * 0.38, b = this.H * (wk ? 0.32 : 0.12), c = (wk ? this.S : this.L) * 0.2;
      if ((lz / a) ** 2 + (ly / b) ** 2 + (lx / c) ** 2 < 1) pl.destroy(this.core, "collision");
      for (const T of this.tailFx) if (T.alive && T.tip && T.tip.position.distanceTo(pl.pos) < T.rad * 3) { hurt(pl, 60, this, "mace"); T.tip.position.y += 0.01; }
    }
    /* ---------- movement and attack choice ---------- */
    brain(dt, pl) {
      const d = this.def;
      const tgt = pl && pl.alive && !BH.safe ? pl : null;
      this.recoverT = Math.max(0, (this.recoverT || 0) - dt);
      this.stagger = Math.max(0, this.stagger - 45 * dt);
      if (this.pendingAct || this.downed) { this.speed = RJ.damp(this.speed, 0, 2, dt); if (this.pendingAct) this.rear = RJ.damp(this.rear || 0, 0, 3, dt); return; }
      if (this.attack) {
        const A = this.attack; A.t += dt;
        if (!this.runAttack(A, dt, tgt)) {
          if (A.decals) for (const h of A.decals) h.done();
          this.attack = null; this.glow = 0; this.tellText = ""; this.lookAt = null;
          // the opening: every attack ends with a few seconds where it's winded and its weak point is open
          const a = this.act;
          this.recoverT = (d.id === "cinderhound" ? 3.2 : 3) - (a - 1) * 0.6;
          this.cool = this.recoverT + RJ.rand(1.8, 3.2) / (1 + (a - 1) * 0.35);
        }
      }
      else if (tgt && (this.cool -= dt) <= 0) this.chooseAttack(tgt);
      this.move(dt, tgt);
    }
    move(dt, pl) {
      const d = this.def, k = 1 + (this.stage - 1) * 0.25;
      if (this.leap) {
        // a pounce: a ballistic arc to the marked landing point
        const Lp = this.leap; Lp.t += dt; const q = Math.min(1, Lp.t / Lp.T);
        const px = Lp.from.x + (Lp.to.x - Lp.from.x) * q, pz = Lp.from.z + (Lp.to.z - Lp.from.z) * q;
        this.speed = Math.hypot(px - this.pos.x, pz - this.pos.z) / Math.max(dt, 1e-3);
        this.pos.x = px; this.pos.z = pz; this.pos.y = (Lp.base != null ? Lp.base : this.groundAt(this.pos)) + Lp.h * 4 * q * (1 - q);
        const want = Math.atan2(-(Lp.to.x - Lp.from.x), -(Lp.to.z - Lp.from.z)), dy = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI;
        this.yaw += RJ.clamp(dy, -1.5 * dt, 1.5 * dt);
        if (Lp.swim) {
          // a breach: the body follows its arc, water streaming off it
          this.pitch = RJ.damp(this.pitch, -(1 - 2 * q) * 0.85, 5, dt);
          if (RJ.fx && this.pos.y > 0) for (let k = 0; k < 2; k++) { const w = tv.copy(this.pos).add(V3(R(this.L * 0.3), -this.H * 0.3, R(this.L * 0.3))); RJ.fx.smokeP.spawn(w.x, w.y, w.z, R(10), -60, R(10), 2, 25, 70, 0.93, 0.97, 1, 0.6, -60, 0.1); }
        } else {
          this.pitch = RJ.damp(this.pitch, q < 0.45 ? -0.3 : 0.24, 4, dt);
          if (RJ.fx && Math.random() < 0.6) RJ.fx.fire(tv.copy(this.pos).addScaledVector(this.fwd, -this.L * 0.3).setY(this.pos.y + this.H * 0.5), V3(0, 20, 0), 70);
        }
        if (q >= 1) {
          this.leap = null; this.speed = d.speed * 0.3;
          if (Lp.swim) { this.splash(this.pos, 1.6); const h = hazard({ kind: "ring", pos: this.pos.clone().setY(0), r0: this.L * 0.3, speed: 900, life: 1.4, h: 520, dmg: 32, beast: this, name: "its splash-down", color: 0xbff4ff }); h.wave = BB().wave(this.pos.clone().setY(0), this.L * 0.3 + 900 * 1.4, 1.4, 0xd8f4ff, 200); this.clip("swim"); }
          else { this.pitch = 0; this.land(); }
        }
        return;
      }
      if (this.chargeRun) {
        // the Titan's charge: down the marked lane at full gallop, a shockwave trailing from its hooves
        const C = this.chargeRun, want = Math.atan2(-C.dir.x, -C.dir.z), dy = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI;
        this.yaw += RJ.clamp(dy, -0.8 * dt, 0.8 * dt);
        this.speed = RJ.damp(this.speed, C.sp, 2.5, dt); this.pos.addScaledVector(this.fwd, this.speed * dt); C.left -= this.speed * dt;
        this.pos.y = this.groundAt(this.pos); this.pitch = RJ.damp(this.pitch, 0.06, 3, dt);
        if ((C.trailT -= dt) <= 0) { C.trailT = 0.7; hazard({ kind: "ring", pos: this.pos.clone(), r0: this.L * 0.2, speed: 450, life: 1.1, h: 280, dmg: 18, beast: this, name: "its charge", color: 0xffa060 }); this.splash ? (RJ.world.isWaterAt(this.pos.x, this.pos.z) ? this.splash(this.pos, 0.8) : RJ.fx && RJ.fx.dust(this.pos, 8)) : 0; if (RJ.camKick && RJ.camera) RJ.camKick(RJ.clamp(1 - RJ.camera.position.distanceTo(this.pos) / 9000, 0, 0.8)); }
        if (C.left <= 0) { this.chargeRun = null; this.speed = this.def.speed * 0.3; this.roar(0.9); BB().wave(this.pos, this.L * 1.2, 1.2, 0xffc080, 160); }
        return;
      }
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
        } else if (d.id === "tidewyrm") {
          // circles you at the surface a few kilometres out, switching direction now and then
          if (!this.side) this.side = 1;
          if ((this.flipT = (this.flipT || 0) + dt) > 18) { this.flipT = 0; this.side = -this.side; }
          goal = tv2.copy(to).multiplyScalar(dist - 3400).addScaledVector(V3(-to.z * this.side, 0, to.x * this.side), 2600);
        } else if (d.id === "obsidian") {
          goal = dist > 4200 ? tv2.copy(to).multiplyScalar(dist - 3000) : tv2.copy(V3(-to.z, 0, to.x)).multiplyScalar(2000).addScaledVector(to, dist - 3200);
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
      } else if (d.kind === "swimmer") {
        // at the surface its back and head break the water; diving takes it under (and out of reach)
        const yT = this.depthT != null ? this.depthT : this.H * 0.08;
        this.pos.y = RJ.damp(this.pos.y, yT, this.depthT != null && this.depthT < 0 ? 1.1 : 0.9, dt);
        this.roll = RJ.damp(this.roll, -turn / Math.max(dt, 1e-3) * 1.2, 1.5, dt);
        this.pitch = RJ.damp(this.pitch, (this.rear || 0) + RJ.clamp((yT - this.pos.y) / (this.H * 4), -0.3, 0.3), 2, dt);
        if (RJ.fx && Math.abs(this.pos.y) < this.H * 0.6 && (this.wakeT = (this.wakeT || 0) - dt) <= 0) {
          this.wakeT = BB().lite() ? 0.2 : 0.1;
          const bow = tv.copy(this.pos).addScaledVector(this.fwd, this.L * 0.35);
          RJ.fx.smokeP.spawn(bow.x + R(40), 4, bow.z + R(40), this.right.x * 40 * (Math.random() < 0.5 ? -1 : 1), 25 + Math.random() * 30, this.right.z * 40, 2.5, 30, 120, 0.94, 0.97, 1, 0.55, -10, 0.4);
          const st = tv.copy(this.pos).addScaledVector(this.fwd, -this.L * R(0.4)).addScaledVector(this.right, R(this.S * 0.4)); RJ.fx.smokeP.spawn(st.x, 3, st.z, R(8), 6, R(8), 4, 40, 160, 0.9, 0.95, 0.98, 0.35, 0, 0.3);
        }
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
      // a pounce landing: shockwave ring (marked on the ground before it lands), dust wall, flying rock
      const h = hazard({ kind: "ring", pos: this.pos.clone(), r0: this.L * 0.3, speed: 1000, life: 1.7, h: 650, dmg: 40, beast: this, name: "landing shockwave", color: 0xffb070 });
      h.wave = BB().wave(this.pos, this.L * 0.3 + 1000 * 1.7, 1.7, 0xffc080, 260);
      BB().blast(tv.copy(this.pos).setY(this.pos.y + 30), 5, { debris: 12, size: this.L * 0.02 });
      if (RJ.fx) { RJ.fx.groundBlast ? RJ.fx.groundBlast(this.pos, 6) : RJ.fx.dust(this.pos, 6); RJ.fx.dust(this.pos, 10); }
      this.roar(1.2);
    }
    chooseAttack(pl) {
      const dist = pl.pos.distanceTo(this.pos);
      let opts = this.attackList(pl, dist).filter(Boolean);
      const hero = this.boss.heroAtk;
      if (hero && this.act >= 2 && this.t - (this.lastHowlT || -99) > 28 && !opts.includes(hero)) opts.push(hero);
      if (this.forceNext) { const f = this.forceNext; this.forceNext = null; if (f === "howl" || f === "breach" || f === "tsunami" || f === "spread" || f === "maw" || opts.includes(f)) opts = [f]; }
      if (opts.length > 1 && this.lastA) { const o2 = opts.filter((x) => x !== this.lastA); if (o2.length) opts = o2; }
      if (!opts.length) { this.cool = 1; return; }
      const a = pick(opts);
      this.lastA = a;
      this.attack = { name: a, t: 0, n: 0, hold: false, decals: [] };
      if (a === "howl" || a === "breach" || a === "spread" || a === "maw") this.lastHowlT = this.t;
      this.say(a);
    }
    attackList(pl, dist) {
      const d = this.def, low = pl.agl < 900;
      const alive = (arr) => arr && arr.some((p) => !p.broken);
      switch (d.id) {
        case "cinderhound": {
          const tail = this.tailP && !this.tailP.broken, a = this.act, low = pl.agl < 700;
          const L = [dist < 5200 && "breath", tail && dist < 8500 && "volley", low && dist < 3600 && "pounce", !tail && dist < 6000 && "breath"];
          if (a >= 2) L.push("eruption", this.t - (this.lastHowlT || -99) > 28 ? "howl" : null, dist < 5200 && "breath");
          if (a >= 3) L.push("meteor", dist < 5200 && "inferno", "eruption", low && dist < 3600 && "pounce");
          return L;
        }
        case "tidewyrm": {
          const a = this.act, low = pl.agl < 650;
          const L = [dist < 5200 && "steam", "spout", "wave", low && dist < 5500 && "lunge"];
          if (a >= 2) L.push(this.t - (this.lastHowlT || -99) > 28 ? "breach" : null, "spout", "wave");
          if (a >= 3) L.push("tsunami", dist < 5200 && "steam", "wave");
          return L;
        }
        case "obsidian": {
          const a = this.act, chims = this.tailFx.some((T) => T.chim && T.alive);
          const L = [chims && "bombs", dist < 5600 && "breath", dist > 2200 && "charge", chims && "bombs"];
          if (a >= 2) L.push("eruption", this.t - (this.lastHowlT || -99) > 28 ? "howl" : null);
          if (a >= 3) L.push("meteor", dist < 5600 && "inferno", "charge");
          return L;
        }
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
      const T = { breath: ["EMBER BREATH", "Fire sweeps the marked cone — get out of it or climb over"], volley: ["CINDER VOLLEY", "Homing embers — flares"], pounce: ["POUNCE", "It's leaping at you — climb above 650 m"],
        steam: ["SCALDING STEAM", "A jet of steam sweeps the marked cone — get out"], spout: ["WATER SPOUTS", "The marked circles burst upward — fly clear"], wave: ["TIDAL WALL", "A wall of water rolls down the marked lane — leave it or climb"],
        lunge: ["IT DIVED", "It will burst out of the marked circle — climb and clear it"], breach: ["BREACH", "Hero opening: fly under it as it leaps, through the ring"], tsunami: ["TSUNAMI", "A ring of water kilometres wide — climb above 850 m"],
        spread: ["WINGS SPREAD", "Hero opening: fly under it, through the ring"], maw: ["CHARGING ITS JAWS", "Hero opening: fly into its mouth, through the ring — or leave the lane"],
        bombs: ["LAVA BOMBS", "Each landing spot is marked — break away from the circles"], charge: ["CHARGE", "It will charge down the marked lane — get out of it"],
        eruption: ["FIRE GEYSERS", "The marked circles erupt — fly clear of them"], howl: ["REARING HOWL", "Hero opening: fly under its belly, through the ring"], meteor: ["METEOR RAIN", "Rock falls on the marked circles — break sideways"], inferno: ["INFERNO", "Fire sweeps the cone both ways — get out"],
        crossbeam: ["CROSSBEAM", "Two beams converging — fly through the gap"], dust: ["RIFT DUST", "Sensor-scrambling dust — get clear"], gust: ["WING GUST", "Hold on"],
        flak: ["BOULDER FLAK", "Rocks bursting at your altitude — jink"], slam: ["QUAKE SLAM", "It's rearing — climb above 700 m"],
        teleport: ["CRACKLE", "It's about to vanish — hit it when it reappears"], bolts: ["BALL LIGHTNING", "Homing bolts — chaff"], chain: ["CHAIN LIGHTNING", "Too close — extend, drop chaff"], storm: ["STORM CALL", "Strikes marked on the ground — move"],
        mirror: ["MIRROR SCALES", "Missiles will bounce back — use the gun"], vortex: ["VORTEX", "Full power, turn away"], twins: ["MIRROR TWINS", "Only the real one casts a shadow"], beam: ["GLASS BEAM", "Sweeping beam — break across it"],
        swarm: ["SWARM", "Hive drones hunting heat — flares"], scythe: ["SCYTHE SWEEP", "Get out of its reach — climb or extend"], acid: ["ACID SPIT", "Corrosive globs — dodge them"] }[a];
      if (T) { this.tellText = T[0] + " · " + T[1]; }
      if (RJ.companion && RJ.companion.coach) {
        const L = { breath: ["Its chest is glowing, sir. Breath incoming: get out of the marked cone!"], pounce: ["It's crouching! Climb, now!"],
          eruption: ["The ground's glowing under us! Clear those circles!"], steam: ["Steam jet, sir! Out of the cone!"], spout: ["Spouts! Clear the circles!"], wave: ["The sea's standing up! Get out of that lane!"],
          lunge: ["It's gone under. Watch for the circle, it's coming up beneath us!"], breach: ["It's going to jump! Fly under it, through the ring!"], tsunami: ["Tsunami! Climb, sir, climb!"], bombs: ["Lava bombs! Away from the circles!"], spread: ["It's hanging there, wings wide open! Under it, sir, through the ring!"], maw: ["It's charging its jaws! Fly straight into the ring, or get out of that lane!"], charge: ["It's lowering its horns! Get out of the lane!"], howl: ["It's rearing up! Its belly's open: fly under it, through the ring!"], meteor: ["Rocks falling from the sky! Break sideways, out of the circles!"], inferno: ["Fire sweeping both ways! Get out of the cone!"], crossbeam: ["Two beams, sir: fly through the middle as they cross."], dust: ["Dust cloud. Our sensors won't like that."],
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
      const r2 = this.runAttack2(A, dt, pl, headP); if (r2 !== null) return r2;
      switch (A.name) {
        /* ---- Cinderhound ---- */
        case "breath": case "inferno": case "steam": {
          // tell: it stops, lowers its head toward you, its chest glows (heart open) and the cone it will sweep is
          // marked on the ground. Then fire sweeps that cone (inferno: there and back). Leave the cone or climb over it.
          const BC = this.boss.breath || {}, inf = A.name === "inferno", tell = this.act >= 3 ? 1.35 : 1.75, dur = inf ? 3.6 : 2.3, L = BC.len || 2900, rEnd = BC.r || 330;
          A.hold = true; A.tell = tell; this.glow = t < tell ? t / tell : 1;
          if (!A.init) {
            A.init = true; if (A.name === "steam") this.clip("breath", true);
            A.aim = (pl ? tv.copy(pl.pos).sub(headP) : tv.copy(this.fwd)).normalize().clone(); A.aim.y = RJ.clamp(A.aim.y, -0.45, 0.35); A.aim.normalize();
            A.sw = Math.random() < 0.5 ? 1 : -1; A.half = inf ? 0.72 : 0.58;
            this.tele(A, { shape: "cone", pos: headP, r: L, r0: this.L * 0.12, yaw: Math.atan2(A.aim.x, A.aim.z), half: A.half + 0.1, dur: tell, hold: dur, color: BC.tele || 0xff4a14 });
            if (BS()) BS().charge(tell, 0.75, 1);
          }
          this.lookAt = tv2.copy(headP).addScaledVector(A.aim, 2000).clone();
          if (t < tell) { if (RJ.fx && Math.random() < 0.7) { if (BC.steam) RJ.fx.smoke(headP, V3(R(20), 25, R(20)), 30 + t * 30, 0.95, 2, 0.5); else RJ.fx.fire(headP, V3(R(20), 25, R(20)), 30 + t * 30); } return true; }
          if (!fx.cone) { fx.cone = beamMesh(BC.color || 0xff7020, BC.core || 0xffe0a0); fx.cone.children.forEach((c) => (c.geometry = geo().cone)); }
          const s2 = RJ.clamp((t - tell) / dur, 0, 1);
          const ang = (inf ? (s2 < 0.5 ? -A.half + 4 * A.half * s2 : 3 * A.half - 4 * A.half * s2) : -A.half + 2 * A.half * s2) * A.sw;
          const dir = tv2.copy(A.aim).applyAxisAngle(tv3.set(0, 1, 0), ang).normalize();
          setBeam(fx.cone, headP, dir, L, rEnd, RJ.clamp((dur - (t - tell)) * 3, 0, 1) * 0.28);
          this.lookAt = tv.copy(headP).addScaledVector(dir, 2000).clone();
          if (RJ.fx) for (let k = 0; k < (BB().lite() ? 4 : 10); k++) {
            // the flame: a torrent of fire that widens and boils away from the jaws, with smoke rolling off its edges
            const f = Math.pow(Math.random(), 0.7), q = tv.copy(headP).addScaledVector(dir, f * L * 0.95), w = rEnd * f;
            q.x += R(w * 0.6); q.y += R(w * 0.5); q.z += R(w * 0.6);
            if (BC.steam) RJ.fx.smoke(q, tv3.copy(dir).multiplyScalar(160), 40 + f * 160, 0.95, 2.2, 0.55);
            else { const c = new THREE.Color(BC.color || 0xff7020); RJ.fx.fireP.spawn(q.x, q.y, q.z, dir.x * 260 + R(30), dir.y * 260 + 30 + R(30), dir.z * 260 + R(30), 0.5 + Math.random() * 0.5, 30 + f * 120, 80 + f * 260, Math.min(1.4, c.r * 1.3), c.g * 0.9 + 0.1, c.b * 0.5, 0.85, 20, 1.2); if (f > 0.5 && Math.random() < 0.35) RJ.fx.smoke(q, V3(R(20), 40, R(20)), 80 + f * 120, 0.12, 4, 0.4); }
          }
          // where the fire meets the ground, the sand burns
          if (RJ.fx && !BC.steam && dir.y < -0.05 && Math.random() < 0.5) { const s = (headP.y - RJ.world.ground(headP.x, headP.z)) / -dir.y; if (s < L) BB().groundFlame(tv.copy(headP).addScaledVector(dir, s), 2); }
          if (pl && pl.alive) {
            const along = tv.copy(pl.pos).sub(headP).dot(dir);
            const clear = along > 0 && along < L ? segDist(pl.pos, headP, dir, L) - (rEnd * (along / L) + 30) : 1e9;
            if (clear < 0) hurt(pl, (26 + this.act * 6) * dt, this, BC.name || (inf ? "inferno" : "ember breath"));
            this.watchNear(A, clear, 240, "Through the fire");
          }
          if (t > tell + dur) { fx.cone.visible = false; return false; }
          return true;
        }
        case "volley": {
          // a howl and the tail flares white-hot, then a fountain of slow homing embers: flares pull them off
          const tell = 1.1; A.tell = tell; A.hold = t < tell; this.glow = 0.5;
          const tf = this.tailFx[0];
          if (!A.init) { A.init = true; this.roar(0.6); if (BS()) BS().charge(tell, 1.5, 0.6); }
          if (tf && tf.mat && t < tell + 1.5) tf.mat.emissiveIntensity = 3 + Math.sin(t * 30) * 1.5;
          if (t < tell) return true;
          const n = 4 + this.act * 2, every = 0.2, t2 = t - tell;
          const o = tf && tf.alive && tf.pts ? tf.pts[tf.pts.length - 1] : headP;
          while (A.n < n && t2 > A.n * every) { A.n++; const v = tv.copy(this.fwd).multiplyScalar(60).add(V3(R(80), 220 + Math.random() * 60, R(80))); hazard({ kind: "ball", pos: o.clone(), vel: v.clone(), r: 24, color: 0xff7a20, turn: 0.5 + this.act * 0.12, life: 11, dmg: 13, decoy: "flares", beast: this, name: "cinder" }); }
          return A.n < n || t2 < n * every + 0.5;
        }
        case "pounce": {
          // it crouches; where it will land is marked (the red circle) and how far the shockwave reaches (the ring)
          const tell = 1.5; A.hold = true; A.tell = tell; this.glow = 0.6;
          if (!A.init) {
            A.init = true;
            const to = pl ? pl.pos.clone().addScaledVector(pl.vel, 2.2) : this.pos.clone().addScaledVector(this.fwd, 2000);
            const off = tv.copy(to).sub(this.pos); off.y = 0; const dd = off.length();
            if (dd > 3300) to.copy(this.pos).addScaledVector(off.normalize(), 3300);
            to.y = RJ.world.ground(to.x, to.z); A.to = to;
            this.tele(A, { shape: "circle", pos: to, r: this.L * 0.42, dur: tell + 1.6, hold: 0.2, color: 0xff2a0a });
            this.tele(A, { shape: "ring", pos: to, r: this.L * 0.3 + 1700, r0: this.L * 0.3 + 1580, dur: tell + 1.6, hold: 1.4, color: 0xffa040 });
            if (BS()) BS().charge(tell, 0.6, 0.9);
          }
          if (t < tell) { this.rear = -0.14; if (pl) this.aimYaw(pl, dt, 0.8); return true; }
          if (!A.jumped) { A.jumped = true; this.rear = 0; this.leap = { from: this.pos.clone(), to: A.to, t: 0, T: 1.6, h: this.H * 1.4 }; this.whip = 1.2; this.roar(1); }
          if (!this.leap) { this.whip = 0.35; return t < tell + 3; }
          return true;
        }
        case "eruption": case "spout": {
          // the ground glows in circles across your path, then each one bursts into a column of fire
          A.tell = 1.6; this.glow = 0.5;
          const EC = this.boss.eruption || {}, EH = EC.h || 1500;
          if (!A.init) {
            A.init = true; A.spots = [];
            if (pl) {
              const n = 5 + this.act, v = tv2.copy(pl.vel).setY(0);
              for (let i = 0; i < n; i++) {
                const p = pl.pos.clone().addScaledVector(v, 1.4 + i * 0.42).add(V3(R(700), 0, R(700))); p.y = RJ.world.ground(p.x, p.z);
                const at = 1.7 + i * 0.36;
                A.spots.push({ p, at, r: 280, done: false });
                this.tele(A, { shape: "circle", pos: p, r: 280, dur: at, hold: 1.3, color: EC.tele || 0xff3a0a });
              }
            }
            this.roar(0.8); if (BS()) BS().rumble(4, 0.8);
          }
          for (const s of A.spots) {
            if (!s.done && t >= s.at) { s.done = true; BB().eruption(s.p, EH, 1.3, EC.color || 0xff7a2a, EC.water); }
            if (s.done && t < s.at + 1.3 && pl && pl.alive) {
              const dh = Math.hypot(pl.pos.x - s.p.x, pl.pos.z - s.p.z), top = s.p.y + EH;
              const clear = pl.pos.y > top ? pl.pos.y - top : dh - s.r;
              if (clear < 0) hurt(pl, 42 * dt, this, EC.name || "a fire geyser");
              this.watchNear(A, clear, 220, "Past the geyser");
            }
          }
          return A.spots.length ? t < A.spots[A.spots.length - 1].at + 1.5 : false;
        }
        case "howl": {
          // the hero opening: it rears up to howl, belly bared. A ring opens under it: fly through for a hero strike.
          // If nobody does, it slams down with a shockwave (the ring on the ground shows how far it reaches).
          const tell = 0.9, up = 3.6; A.hold = true; A.tell = tell + up;
          if (!A.init) { A.init = true; this.roar(1.4); if (BS()) BS().charge(tell + up, 0.55, 1); }
          const k = RJ.clamp(t / 1.1, 0, 1), down = RJ.clamp((t - (tell + up - 0.35)) / 0.35, 0, 1);
          this.rear = -0.42 * BB().ease(k) * (1 - down);
          this.glow = Math.min(1, t / 1.2); if (this.heart) this.heart.mult = 1;
          if (pl) this.lookAt = tv.copy(this.pos).add(V3(0, this.H * 6, 0)).addScaledVector(this.fwd, this.L).clone();
          if (t > tell && !A.gate) {
            const gp = this.pos.clone().addScaledVector(this.fwd, this.L * 0.04); gp.y = this.groundAt(gp) + Math.max(110, this.H * 0.3);
            A.gate = this.gate = BB().gate({ pos: gp, normal: this.right, r: Math.max(150, this.H * 0.34), life: up - 0.2, color: 0xffd24a, label: "FLY UNDER ITS BELLY" });
            this.tele(A, { shape: "ring", pos: this.pos, r: 1950, r0: 1820, dur: up, hold: 0.8, color: 0xffa040 });
            RJ.ui.flash("HERO OPENING", "Fly under its belly, through the ring", 1.8);
          }
          if (t > tell + up && !A.slam) {
            A.slam = true; this.gate = null;
            const at = this.pos.clone().addScaledVector(this.fwd, this.L * 0.3);
            const h = hazard({ kind: "ring", pos: at, r0: this.L * 0.3, speed: 1100, life: 1.6, h: 650, dmg: 42, beast: this, name: "the slam shockwave", color: 0xffb070 });
            h.wave = BB().wave(at, this.L * 0.3 + 1100 * 1.6, 1.6, 0xffc080, 260);
            BB().blast(tv.copy(at).setY(RJ.world.ground(at.x, at.z) + 30), 5, { debris: 10, size: this.L * 0.02 });
            this.roar(1.6);
          }
          return t < tell + up + 1.4;
        }
        case "meteor": {
          // it howls at the sky and burning rock rains down in a band across your path, marked circle by circle
          const tell = 1.2; A.tell = tell; A.hold = t < tell; this.glow = 0.7;
          if (!A.init) {
            A.init = true; A.spots = []; this.roar(1.3);
            if (pl) {
              const v = tv2.copy(pl.vel).setY(0); if (v.lengthSq() < 1) v.copy(pl.fwd).setY(0); v.normalize();
              const side = V3(-v.z, 0, v.x), c = pl.pos.clone().addScaledVector(v, Math.min(2600, pl.speed * 2.4));
              const n = BB().lite() ? 12 : 16, span = 5600, dirS = Math.random() < 0.5 ? 1 : -1;
              for (let i = 0; i < n; i++) {
                const p = c.clone().addScaledVector(side, (i / (n - 1) - 0.5) * span * dirS).addScaledVector(v, R(800)); p.y = RJ.world.ground(p.x, p.z);
                A.spots.push({ p, at: tell + 1.7 + i * 0.2, spawned: false });
              }
            }
          }
          if (pl) this.lookAt = tv.copy(this.pos).add(V3(0, this.H * 8, 0)).clone();
          for (const s of A.spots) {
            if (s.spawned || t < s.at - 1.7) continue;
            s.spawned = true;
            this.tele(A, { shape: "circle", pos: s.p, r: 320, dur: 1.7, hold: 0.3, color: 0xff2a0a });
            const from = s.p.clone().add(V3(R(700), 3800, R(700)));
            hazard({ kind: "meteor", pos: from, vel: s.p.clone().sub(from).divideScalar(1.7), r: 70, life: 1.7, dmg: 42, beast: this, name: (this.boss.meteor || {}).name || "a meteor", target: s.p, A, R: 320, glow: (this.boss.meteor || {}).glow });
          }
          return A.spots.length ? t < A.spots[A.spots.length - 1].at + 1 : false;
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
    /* ---------- armour from a boss config (Tidewyrm's barnacle shell, the Titan's basalt slabs) ---------- */
    buildPlatesCfg(cfg) {
      const I = this.I, L = this.L, S = this.S;
      this.root.updateMatrixWorld(true);
      this.plateMat = new THREE.MeshStandardMaterial({ color: cfg.mat[0], roughness: 0.7, metalness: 0.15, emissive: new THREE.Color(cfg.mat[1]), emissiveMap: BB().crackTex(), emissiveIntensity: 0.12, flatShading: true });
      if (RJ.lighting && RJ.lighting.track) RJ.lighting.track([this.plateMat]);
      for (const [re, side, len, wid, grp] of cfg.list) this.addPlate(I.find(re), side, L * len, S * wid, grp);
    }
    /** Eight basalt chimneys on the Titan's back: they vent fire, power its bombardments, and can be shot off. */
    procChimneys(n) {
      const I = this.I, L = this.L, S = this.S;
      const sp = I.findAll(/spine[1-4]ik/i).sort((a, b) => (a.name < b.name ? -1 : 1));
      this.root.updateMatrixWorld(true);
      this.chimMat = new THREE.MeshStandardMaterial({ color: 0x1e1a18, roughness: 0.85, metalness: 0.1, emissive: new THREE.Color(0xff5410), emissiveMap: BB().crackTex(), emissiveIntensity: 0.6, flatShading: true });
      const geoC = new THREE.CylinderGeometry(0.34, 0.6, 1, 7, 3); geoC.translate(0, 0.5, 0);
      const P = geoC.attributes.position; for (let i = 0; i < P.count; i++) P.setXYZ(i, P.getX(i) * (0.85 + Math.random() * 0.3), P.getY(i), P.getZ(i) * (0.85 + Math.random() * 0.3)); geoC.computeVertexNormals();
      for (let k = 0; k < n; k++) {
        const bone = sp.length ? sp[Math.min(sp.length - 1, Math.floor(k / n * sp.length))] : I.find(/spine/i);
        if (!bone) continue;
        const bp = bone.getWorldPosition(V3()), side = (k % 2 ? 1 : -1) * S * (0.1 + (k % 3) * 0.03), cz = bp.z + R(L * 0.02);
        let top = null; for (let rr = S * 0.05; top == null && rr < S * 0.4; rr *= 2) top = this.surfaceTop(bp.x + side, cz, rr); if (top == null) top = bp.y + this.H * 0.3;
        const h = L * (0.09 + (k % 3) * 0.025), w = L * 0.026;
        const g = new THREE.Group(), stack = new THREE.Mesh(geoC, this.chimMat), vent = new THREE.Mesh(geo().ball, addMat(0xffa040, { opacity: 0.9 }));
        stack.castShadow = true; vent.position.y = 1.0; vent.scale.set(0.36, 0.08, 0.36); g.add(stack, vent);
        g.position.set(bp.x + side, top - h * 0.12, cz); g.scale.set(w, h, w); g.rotation.set(R(0.12), 0, side > 0 ? -0.18 : 0.18);
        this.root.add(g); this.root.updateMatrixWorld(true); bone.attach(g);
        this.tailFx.push({ rod: true, chim: true, g, alive: true, mat: this.chimMat, k, len: h, rad: w });
      }
    }
    /** Clip control for beasts with several animations (Tidewyrm): attack clips lock out the idle/swim choice. */
    clip(name, once) { if (!this.I.play) return 0; const d = this.I.play(name, 0.35, once) || 0; if (once) this.clipLockT = d * 0.92; return d; }
    /* ---------- the new beasts' attacks ---------- */
    runAttack2(A, dt, pl, headP) {
      const t = A.t, fx = (this.fx = this.fx || {});
      switch (A.name) {
        case "spread": {
          // the hero opening for a flyer: it rears back in the air, wings flung wide, and hangs there. A ring opens
          // under its body: fly through it. If nobody does, it beats its wings down in a blast (marked below it).
          const tell = 0.9, up = 3.8; A.tell = tell + up; A.hold = true; this.whip = 1.6; this.glow = Math.min(1, t / 1.4);
          if (!A.init) { A.init = true; this.roar(1.3); if (BS()) BS().charge(tell + up, 0.6, 1); }
          this.rear = -0.3 * Math.min(1, t / 1.2);
          if (t > tell && !A.gate) {
            const gp = this.pos.clone(); gp.y -= this.H * 0.55 + 170;
            A.gate = this.gate = BB().gate({ pos: gp, normal: this.right.clone(), r: Math.max(180, this.H * 0.45), life: up - 0.2, color: 0xffd24a, label: "FLY UNDER IT" });
            this.tele(A, { shape: "circle", pos: gp, y: gp.y - 380, r: 1350, dur: up, hold: 0.5, color: 0xffa040 });
            RJ.ui.flash("HERO OPENING", "Fly under it, through the ring", 1.8);
          }
          if (A.gate) A.gate.pos.set(this.pos.x, this.pos.y - this.H * 0.55 - 170, this.pos.z);
          if (t > tell + up && !A.slam) {
            A.slam = true; this.gate = null; this.rear = 0;
            BB().shell(tv.copy(this.pos).setY(this.pos.y - 600), 1500, 0.7, this.def.tint.emissive); this.roar(1.5);
            if (pl && pl.alive) { const dh = Math.hypot(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z); if (dh < 1350 && pl.pos.y < this.pos.y && pl.pos.y > this.pos.y - 2200) hurt(pl, 40, this, "the downdraught"); else if (dh < 1600) this.closeCall(A, "Out of the downdraught"); }
          }
          return t < tell + up + 1.2;
        }
        case "maw": {
          // the hero opening for Mirrorwing: it hangs in the air and charges a beam in its open jaws for four seconds.
          // A ring burns just in front of its mouth: fly into it, head-on. If nobody does, the beam fires down the lane.
          const tell = 4.2; A.tell = tell; A.hold = true; this.glow = Math.min(1, t / tell);
          if (!A.init) {
            A.init = true; A.dir = (pl ? tv.copy(pl.pos).sub(headP) : tv.copy(this.fwd)).setY(0).normalize().clone();
            this.roar(1.2); if (BS()) BS().charge(tell, 0.9, 1.1);
            this.tele(A, { shape: "lane", pos: headP.clone(), to: headP.clone().addScaledVector(A.dir, 7000), y: headP.y - 60, w: 420, dur: tell, hold: 1.6, color: 0xbff6ff });
          }
          { const want = Math.atan2(-A.dir.x, -A.dir.z), dy = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI; this.yaw += RJ.clamp(dy, -0.6 * dt, 0.6 * dt); }
          this.lookAt = tv2.copy(headP).addScaledVector(A.dir, 2000).clone();
          const mouth = tv3.copy(headP).addScaledVector(A.dir, Math.max(160, this.L * 0.05));
          if (t > 0.6 && !A.gate && t < tell - 0.4) A.gate = this.gate = BB().gate({ pos: mouth.clone(), normal: A.dir.clone(), r: 150, life: tell - 0.6 - t, color: 0xffe08a, label: "INTO ITS MOUTH" });
          if (A.gate && A.gate.on) A.gate.pos.copy(mouth);
          if (RJ.fx && t < tell) for (let k = 0; k < 3; k++) { const q = tv.copy(mouth).add(V3(R(500), R(500), R(500))); RJ.fx.fireP.spawn(q.x, q.y, q.z, (mouth.x - q.x) * 1.5, (mouth.y - q.y) * 1.5, (mouth.z - q.z) * 1.5, 0.6, 6, 2, 0.75, 0.95, 1.2, 1, 0, 0); }
          if (t >= tell) {
            this.gate = null; fx.mw = fx.mw || beamMesh(0xbff6ff, 0xffffff);
            setBeam(fx.mw, headP, A.dir, 7000, 140, RJ.clamp((tell + 1.5 - t) * 2, 0, 1));
            if (pl && pl.alive) { const along = tv.copy(pl.pos).sub(headP).dot(A.dir), cl = along > 0 && along < 7000 ? segDist(pl.pos, headP, A.dir, 7000) - 160 : 1e9; if (cl < 0) hurt(pl, 70 * dt, this, "the glass beam"); this.watchNear(A, cl, 260, "Past the beam"); }
          }
          if (t > tell + 1.5) { if (fx.mw) fx.mw.visible = false; return false; }
          return true;
        }

        case "wave": {
          // the sea rises into a wall that rolls down the marked lane: leave the lane, or climb over the crest
          const tell = 2.0; A.tell = tell; A.hold = true; this.glow = 0.5;
          if (!A.init) {
            A.init = true; this.clip("swipe", true);
            const v = pl ? tv2.copy(pl.pos).sub(this.pos).setY(0).normalize() : this.fwd.clone();
            const off = V3(-v.z, 0, v.x).multiplyScalar(R(500));
            A.dir = v.clone(); A.len = 7500; A.w = 1000;
            A.from = this.pos.clone().addScaledVector(v, this.L * 0.35).add(off).setY(0); A.to = A.from.clone().addScaledVector(v, A.len);
            this.tele(A, { shape: "lane", pos: A.from, to: A.to, w: A.w, dur: tell, hold: A.len / 1400 + 0.3, color: 0x2fd0ff, lift: 5 });
            if (BS()) BS().rumble(3, 0.7);
          }
          if (t >= tell && !A.wall) { A.wall = hazard({ kind: "tidewall", pos: A.from.clone(), dir: A.dir.clone(), w: A.w, h: 470, speed: 1400, len: A.len, life: A.len / 1400, dmg: 40, beast: this, name: "a wall of water", A }); this.roar(0.8); }
          return !A.wall || t < tell + A.len / 1400 + 0.3;
        }
        case "lunge": {
          // it dives; a circle on the sea marks where it will burst out (the ring: how far the wave reaches)
          const dive = 1.6, mark = 2.3; A.tell = dive + mark; A.hold = true;
          if (!A.init) { A.init = true; this.clip("dive", true); this.depthT = -this.H * 1.5; }
          if (t > dive && !A.at && pl) {
            A.at = pl.pos.clone().addScaledVector(pl.vel, mark * 0.75).setY(0);
            this.tele(A, { shape: "circle", pos: A.at, r: this.L * 0.3, dur: mark, hold: 0.3, color: 0x2fd0ff, lift: 4 });
            this.tele(A, { shape: "ring", pos: A.at, r: 1600, r0: 1500, dur: mark, hold: 1.3, color: 0x8ff0ff, lift: 4 });
          }
          if (A.at && !A.up) { this.pos.x = RJ.damp(this.pos.x, A.at.x, 1.6, dt); this.pos.z = RJ.damp(this.pos.z, A.at.z, 1.6, dt); }
          if (A.at && t >= dive + mark && !A.up) {
            A.up = true; this.depthT = null; this.clip("ascend", true);
            this.pos.x = A.at.x; this.pos.z = A.at.z;
            const to = A.at.clone().addScaledVector(this.fwd, this.L * 0.5);
            this.leap = { from: V3(A.at.x, 0, A.at.z), to, t: 0, T: 2.4, h: this.H * 1.7, base: -this.H * 0.7, swim: true };
            this.splash(A.at, 1.2);
            const h = hazard({ kind: "ring", pos: A.at.clone(), r0: this.L * 0.25, speed: 950, life: 1.45, h: 600, dmg: 38, beast: this, name: "its breach", color: 0xbff4ff });
            h.wave = BB().wave(A.at, this.L * 0.25 + 950 * 1.45, 1.45, 0xd8f4ff, 220);
            this.roar(1.2);
          }
          return !A.up || !!this.leap || t < dive + mark + 3;
        }
        case "breach": {
          // the hero opening: it leaps clean out of the sea. A ring hangs under the top of its arc: fly through it.
          const dive = 1.4, mark = 1.8; A.tell = dive + mark + 3.4; A.hold = true;
          if (!A.init) { A.init = true; this.clip("dive", true); this.depthT = -this.H * 1.5; }
          if (t > dive && !A.from && pl) {
            const v = tv2.copy(pl.pos).sub(this.pos).setY(0).normalize(), side = V3(-v.z, 0, v.x);
            A.from = pl.pos.clone().addScaledVector(v, 2400).addScaledVector(side, -1300).setY(0);
            A.to = A.from.clone().addScaledVector(side, 2800);
            this.tele(A, { shape: "circle", pos: A.from, r: this.L * 0.22, dur: mark, hold: 0.2, color: 0x2fd0ff, lift: 4 });
            this.tele(A, { shape: "circle", pos: A.to, r: this.L * 0.22, dur: mark + 3.2, hold: 0.3, color: 0x2fd0ff, lift: 4 });
          }
          if (A.from && !A.up) { this.pos.x = RJ.damp(this.pos.x, A.from.x, 2.5, dt); this.pos.z = RJ.damp(this.pos.z, A.from.z, 2.5, dt); this.yaw = Math.atan2(-(A.to.x - A.from.x), -(A.to.z - A.from.z)); }
          if (A.from && t >= dive + mark && !A.up) {
            A.up = true; this.depthT = null; this.clip("ascend", true);
            this.pos.x = A.from.x; this.pos.z = A.from.z;
            this.leap = { from: A.from.clone(), to: A.to.clone(), t: 0, T: 3.4, h: this.H * 2.6, base: -this.H * 0.75, swim: true };
            this.splash(A.from, 1.5);
            const mid = A.from.clone().lerp(A.to, 0.5); mid.y = -this.H * 0.75 + this.H * 2.6 - this.H * 0.95;
            A.gate = this.gate = BB().gate({ pos: mid, normal: V3(-(A.to.z - A.from.z), 0, A.to.x - A.from.x).normalize(), r: Math.max(170, this.H * 0.4), life: 3.0, color: 0xffd24a, label: "FLY UNDER IT" });
            RJ.ui.flash("HERO OPENING", "Fly under it as it leaps, through the ring", 1.8);
            this.roar(1.4);
          }
          if (A.up && !this.leap) { this.gate = null; return t < dive + mark + 5; }
          return true;
        }
        case "tsunami": {
          // it rears out of the sea and crashes down: a ring of water kilometres wide. Climb over it.
          const tell = 2.2; A.tell = tell; A.hold = true; this.glow = 0.8;
          if (!A.init) { A.init = true; this.clip("ascend", true); this.depthT = this.H * 0.35; this.tele(A, { shape: "ring", pos: this.pos.clone().setY(0), r: 4200, r0: 4000, dur: tell, hold: 3.5, color: 0x8ff0ff, lift: 4 }); this.roar(1.6); if (BS()) BS().charge(tell, 0.5, 1); }
          if (t >= tell && !A.slam) {
            A.slam = true; this.depthT = null;
            const at = this.pos.clone().setY(0);
            const h = hazard({ kind: "ring", pos: at, r0: this.L * 0.3, speed: 1150, life: 3.5, h: 820, dmg: 44, beast: this, name: "the tsunami", color: 0xbff4ff });
            h.wave = BB().wave(at, this.L * 0.3 + 1150 * 3.5, 3.5, 0xd8f4ff, 520);
            this.splash(at, 3); BB().rumble(1, 1, 900); if (RJ.camKick) RJ.camKick(1);
          }
          return t < tell + 2;
        }
        case "bombs": {
          // the chimneys flare, then lob lava bombs: each landing spot is marked as it flies
          const tell = 1.2; A.tell = tell; this.glow = 0.6;
          const ch = this.tailFx.filter((T) => T.chim && T.alive);
          if (!ch.length) return false;
          if (!A.init) { A.init = true; this.roar(0.7); if (BS()) BS().charge(tell, 1.1, 0.7); A.N = Math.min(14, ch.length + 2 * this.act + 2); }
          if (t < tell) { if (RJ.fx && Math.random() < 0.6) { const T = pick(ch), o = T.g.localToWorld(V3(0, 1.05, 0)); RJ.fx.fire(o, V3(R(20), 120, R(20)), 70); } return true; }
          const every = 0.24, Tf = 2.8, gk = 0.6;
          while (A.n < A.N && t - tell > A.n * every && pl) {
            const T = ch[A.n % ch.length], o = T.g.localToWorld(V3(0, 1.05, 0));
            const to = pl.pos.clone().addScaledVector(pl.vel, 2.4).add(V3(R(800), 0, R(800))); to.y = RJ.world.ground(to.x, to.z);
            const vel = to.clone().sub(o).divideScalar(Tf); vel.y += 0.5 * RJ.G0 * gk * Tf;
            this.tele(A, { shape: "circle", pos: to, r: 280, dur: Tf, hold: 0.3, color: 0xff3a0a });
            hazard({ kind: "meteor", pos: o, vel, grav: gk, r: 55, life: Tf + 0.2, dmg: 34, beast: this, name: "a lava bomb", target: to, A, R: 290, glow: 0xff4a10 });
            if (RJ.fx) RJ.fx.explosion(o, 2.5, null);
            A.n++;
          }
          return A.n < A.N || t < tell + A.N * every + 3.2;
        }
        case "charge": {
          // it lowers its horns; the lane it will charge down is marked. Then a few thousand tonnes of glass at speed.
          const tell = 1.9; A.tell = tell; A.hold = t < tell; this.glow = 0.7;
          if (!A.init) {
            A.init = true;
            const v = pl ? tv2.copy(pl.pos).sub(this.pos).setY(0).normalize() : this.fwd.clone();
            A.dir = v.clone(); A.len = 6500; A.from = this.pos.clone(); A.to = A.from.clone().addScaledVector(v, A.len);
            this.tele(A, { shape: "lane", pos: A.from, to: A.to, w: this.S * 2, dur: tell, hold: 8, color: 0xff3a0a, lift: 6 });
            this.roar(1); if (BS()) BS().charge(tell, 0.6, 1);
          }
          if (t < tell) {
            const want = Math.atan2(-A.dir.x, -A.dir.z), dy = ((want - this.yaw + Math.PI * 3) % TAU) - Math.PI; this.yaw += RJ.clamp(dy, -1.2 * dt, 1.2 * dt);
            this.rear = 0.08; if (RJ.fx && Math.random() < 0.5) RJ.fx.smoke(tv.copy(this.pos).addScaledVector(this.fwd, this.L * 0.4), V3(R(20), 40, R(20)), 80, 0.9, 3, 0.5);
            return true;
          }
          if (!A.run) { A.run = true; this.rear = 0; this.chargeRun = { dir: A.dir.clone(), left: A.len, sp: 720, trailT: 0 }; }
          return !!this.chargeRun || t < tell + 1;
        }
      }
      return null;
    }
    /** Sea spray where something big breaks the surface. */
    splash(p, k) {
      if (!RJ.fx) return;
      for (let i = 0; i < (BB().lite() ? 3 : 7); i++) RJ.fx.splash(tv.copy(p).add(V3(R(this.L * 0.15 * k), 0, R(this.L * 0.15 * k))).setY(0), 7 * k);
      for (let i = 0; i < (BB().lite() ? 14 : 30) * k; i++) RJ.fx.smokeP.spawn(p.x + R(this.L * 0.12), 5, p.z + R(this.L * 0.12), R(60), 120 + Math.random() * 200 * k, R(60), 2.5 + Math.random() * 2, 30, 120, 0.93, 0.97, 1, 0.7, -40, 0.4);
      if (RJ.audio.splash) RJ.audio.splash(RJ.camera ? RJ.camera.position.distanceTo(p) * 0.4 : 2000);
      if (BS()) BS().impact(RJ.clamp(1.2 - (RJ.camera ? RJ.camera.position.distanceTo(p) : 3000) / 9000, 0.2, 1), 0.4);
    }
    /* ---------- telegraphs, close calls, hero strikes ---------- */
    tele(A, o) { const h = BB().tele(o); if (A && A.decals) A.decals.push(h); return h; }
    /** Track how close the jet comes to an attack's danger zone (clear < 0 = inside). Escaping it by a hair, while
     * it is live, is a close call: a moment of slow motion. */
    watchNear(A, clear, band, why) {
      if (clear <= 0) { A.wasHit = true; return; }
      if (A.wasHit || A.cc || clear > band) { if (A.nmMin != null && clear > band) A.nmMin = null; return; }
      if (A.nmMin == null || clear < A.nmMin) A.nmMin = clear;
      else if (clear > A.nmMin + band * 0.2) this.closeCall(A, why);
    }
    closeCall(A, why) {
      if (A) { if (A.cc) return; A.cc = true; }
      if (BH.safe || this.t - (BH.lastCC == null ? -99 : BH.lastCC) < 12) return;
      BH.lastCC = this.t;
      BB().slowmo(0.3, 0.55, 0.7); BB().chroma(0.008); BB().punch(0.35, [1.05, 1.05, 1.2]); BB().rumble(0.5, 0.9, 300);
      RJ.ui.flash("CLOSE CALL", why || null, 1.1);
      const m = RJ.game.mode; if (m && m.isBeast) m.closeCalls = (m.closeCalls || 0) + 1;
    }
    /** You flew through the hero gate: a huge blow to the open chest, slow motion, it crashes back down winded. */
    heroStrike(pl) {
      const why = { maw: "Straight into its jaws", breach: "Right under it as it leapt", spread: "Under its wings and out" }[this.attack && this.attack.name] || "Straight through its belly";
      const at = (this.heart || this.core).pos.clone();
      this.cancelAttack();
      const dealt = this.applyDamage(this.maxHp * 0.12);
      this.heroN++;
      BB().slowmo(0.25, 1.2, 0.9); BB().flash(0.55, [1, 0.88, 0.6]); BB().punch(1, [1.3, 0.95, 0.7]); BB().chroma(0.014); BB().rumble(1, 1, 700);
      if (BS()) BS().impact(1.4, 1.2);
      for (let k = 0; k < 5; k++) setTimeout(() => { if (this.alive) BB().blast(tv.copy(at).add(V3(R(this.L * 0.12), R(this.H * 0.1), R(this.L * 0.12))), 3 + k * 0.6, { debris: 3, size: this.L * 0.012, sound: k % 2 === 0 }); }, k * 140);
      BB().ichor(at, this.def.tint.emissive, 120, 200);
      if (dealt > 0) BB().pop(at, dealt, true);
      RJ.ui.flash("HERO STRIKE", why, 2.2); this.noCollideT = 3;
      if (RJ.companion && RJ.companion.coach) RJ.companion.coach("bHero", 30, 3, ["Right through it! Magnificent flying, sir!", "Under the belly! It never saw that coming!"], "hero strike");
      this.rear = 0; this.flinch(1); this.recoverT = 4.5; this.cool = 6.5;
      const m = RJ.game.mode; if (m && m.isBeast) m.heroN = (m.heroN || 0) + 1;
    }
    /* ---------- armour plates ---------- */
    buildPlates() {
      const I = this.I, L = this.L, S = this.S;
      this.root.updateMatrixWorld(true);
      this.plateMat = new THREE.MeshStandardMaterial({ color: 0x2c2422, roughness: 0.55, metalness: 0.3, emissive: new THREE.Color(this.def.tint.emissive), emissiveMap: BB().crackTex(), emissiveIntensity: 0.12, flatShading: true });
      if (RJ.lighting && RJ.lighting.track) RJ.lighting.track([this.plateMat]);
      const pel = I.find(/Pelvis/i), sp0 = I.find(/Spine_03|Spine$/i), sp1 = I.find(/Spine1/i), nk = I.find(/Neck/i);
      // group 1: the back (it shatters at act 2, uncovering the molten spine); group 2: shoulders and chest (act 3)
      for (const [b, side, len, wid, grp] of [[pel, 0, 0.16, 0.22, 1], [sp0, 0, 0.16, 0.24, 1], [sp1, 0, 0.15, 0.26, 1], [nk, 0, 0.11, 0.2, 1],
        [sp1, 1, 0.13, 0.16, 2], [sp1, -1, 0.13, 0.16, 2], [nk, 1, 0.09, 0.13, 2], [nk, -1, 0.09, 0.13, 2]]) this.addPlate(b, side, L * len, S * wid, grp);
      // the molten seam under the back plates (shown at act 2) and the burning core in the chest (act 3)
      const spB = sp1 || sp0;
      if (spB && this.spine) {
        const bp = spB.getWorldPosition(V3()), top = this.surfaceTop(bp.x, bp.z, S * 0.12);
        if (top != null) this.spine.off.set(0, top - bp.y + 6, 0);
        const g = new THREE.Mesh(geo().ball, addMat(0xff8a2a, { opacity: 0.75 })); g.scale.set(S * 0.07, S * 0.035, L * 0.22);
        g.position.set(bp.x, (top != null ? top : bp.y) - 4, bp.z); g.visible = false; g.frustumCulled = false;
        this.root.add(g); this.root.updateMatrixWorld(true); spB.attach(g); this.spineGlow = g; this.spine.glow = g;
      }
      if (this.heart) { const c = new THREE.Mesh(geo().ball, addMat(0xffb050, { opacity: 0.85 })); c.visible = false; c.frustumCulled = false; RJ.scene.add(c); this.coreGlow = c; this.extraMeshes = [c]; }
    }
    addPlate(bone, side, len, wid, grp) {
      if (!bone || !this.I.samples) return;
      const bp = bone.getWorldPosition(V3()), cx = bp.x + side * this.S * 0.19, cz = bp.z;
      const top = this.surfaceTop(cx, cz, Math.max(wid * 0.4, this.S * 0.05));
      if (top == null) return;
      if (!GEO.plate) { const g = new THREE.BoxGeometry(1, 1, 1, 2, 1, 3), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setXYZ(i, P.getX(i) * (1 - (y > 0 ? 0.18 : 0)) + R(0.05), y + (y > 0 ? Math.random() * 0.35 : 0), P.getZ(i) * (1 - (y > 0 ? 0.12 : 0)) + R(0.05)); } g.computeVertexNormals(); GEO.plate = g; }
      const m = new THREE.Mesh(GEO.plate, this.plateMat); m.castShadow = true; m.frustumCulled = false;
      const th = Math.max(8, wid * 0.3);
      m.scale.set(wid, th, len); m.position.set(cx, top - th * 0.35, cz); m.rotation.set(R(0.08), R(0.08), -side * 0.6);
      this.root.add(m); this.root.updateMatrixWorld(true); bone.attach(m);
      this.plates.push({ m, group: grp, bone });
    }
    surfaceTop(cx, cz, r) {
      const S = this.I.samples; let top = null;
      for (let i = 0; i < S.length; i += 3) { const dx = S[i] - cx, dz = S[i + 2] - cz; if (dx * dx + dz * dz < r * r && (top === null || S[i + 1] > top)) top = S[i + 1]; }
      return top;
    }
    /* ---------- what the boss HUD shows ---------- */
    actName() { return `ACT ${ROMAN[this.act]} · ${(this.boss.acts[this.act - 1] || {}).name || ""}`; }
    tailState() {
      const out = [];
      if (this.def.id === "cinderhound") out.push(!!(this.tailP && !this.tailP.broken));
      else for (let k = 0; k < this.def.tails; k++) { const T = this.tailFx[k]; out.push(!T || T.alive); }
      return out;
    }
    weakList() {
      const out = [];
      for (const p of this.parts) {
        if (!p.weak || p.core || p.dormant || p.twin) continue;
        out.push({ name: p.name, st: p.broken ? "br" : p.mult >= 0.99 ? "ex" : "" });
      }
      return out.slice(0, 9);
    }
    tellLine() {
      if (!this.alive) return ["", false];
      if (this.downed) return ["IT'S DOWN · DIVE ON THE BURNING CORE TO FINISH IT", false];
      if (this.pendingAct) return ["", false];
      if (this.attack) return [this.tellText, true];
      if (this.recoverT > 0 && ((this.heart && this.heart.alive) || this.throat)) return ["IT'S WINDED · HIT THE GLOWING WEAK POINT NOW", false];
      if (this.exposed) return ["WEAK POINT EXPOSED", false];
      return ["", false];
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
      this.mixer.timeScale = Math.max(0, d.anim * 0.35 * (1 - t / 2.2)); this.mixer.update(dt);
      this.glow = Math.max(0, 1 - t / 9);
      for (const m of this.I.mats) m.emissiveIntensity = d.tint.glow * (0.25 + (d.tint.lava ? 1 : 3) * this.glow * (0.5 + Math.random() * 0.5));
      if (this.plateMat) this.plateMat.emissiveIntensity = 0.2 + 3 * this.glow;
      if (d.kind === "walker") {
        // the legs give: it lurches, rolls onto its side and crashes down
        const k = RJ.clamp((t - 0.7) / 2.1, 0, 1), e = k * k;
        if (!this.deathSide) this.deathSide = Math.random() < 0.5 ? 1 : -1;
        this.roll = this.deathSide * 1.25 * e;
        this.pitch = RJ.damp(this.pitch, 0.1, 1.2, dt);
        this.pos.y = this.groundAt(this.pos) - this.H * 0.1 * e;
        if (k >= 1 && !this.crashed) { this.crashed = true; this.groundHit(); }
      } else if (d.kind === "swimmer") {
        // it rolls over and sinks, leaving a slick of glowing blood and foam
        if (!this.deathSide) this.deathSide = Math.random() < 0.5 ? 1 : -1;
        const k = RJ.clamp(t / 3, 0, 1); this.roll = this.deathSide * 2.6 * k * k; this.pitch = RJ.damp(this.pitch, 0.2, 0.8, dt);
        this.pos.y = RJ.damp(this.pos.y, -this.H * (t > 6 ? 0.9 : 0.15), 0.35, dt);
        if (t > 1.6 && !this.crashed) { this.crashed = true; this.groundHit(); }
      } else {
        this.vy = (this.vy || 0) - RJ.G0 * 0.4 * dt; this.pos.y += this.vy * dt; this.pos.addScaledVector(this.fwd, this.speed * dt); this.roll += dt * 0.5; this.pitch = RJ.damp(this.pitch, -0.6, 0.6, dt);
        const gnd = RJ.world.ground(this.pos.x, this.pos.z);
        if (this.pos.y < gnd + this.H * 0.2 && !this.crashed) { this.crashed = true; this.vy = 0; this.speed = 0; this.groundHit(); }
        if (this.crashed) this.pos.y = Math.max(this.pos.y, gnd - this.H * 0.1);
      }
      this.place(); this.updateTails(dt); this.updateExtras(dt);
      if (this.coreGlow) { this.coreGlow.visible = this.glow > 0.05 && t < 2.5; if (this.heart) this.coreGlow.position.copy(this.heart.pos); this.coreGlow.scale.setScalar((this.heart ? this.heart.radius : 60) * (1 + t * 0.8)); }
      if (RJ.fx && (this.boomT = (this.boomT || 0) - dt) <= 0) {
        this.boomT = t < 3.5 ? 0.3 : 0.8;
        const p = tv.copy(this.pos).add(V3(R(this.L * 0.4), this.H * Math.random() * (this.crashed ? 0.3 : 0.8), R(this.L * 0.4)));
        if (t < 3.5) { RJ.fx.explosion(p, 3 + Math.random() * 3, null); RJ.emit("explosion", { pos: p.clone(), big: 2 }); }
        RJ.fx.smoke(p, V3(0, 30, 0), 300, 0.12, 14, 0.6); RJ.fx.fire(p, V3(0, 40, 0), 140);
        if (this.crashed && Math.random() < 0.5) BB().smokeTower(tv.copy(this.pos).add(V3(R(this.L * 0.3), this.H * 0.2, R(this.L * 0.3))), 2);
      }
      if (t > 90) { this.root.visible = false; for (const T of this.tailFx) T.g.visible = false; this.gone = true; }
    }
    /** The body hits the ground: a ring of dust that rolls out for kilometres, flying rock, a thud. */
    groundHit() {
      const p = this.pos.clone(), sea = RJ.world.isWaterAt && RJ.world.isWaterAt(p.x, p.z);
      BB().wave(p, this.L * 2.6, 2.6, sea ? 0xe0f4ff : 0xffc890, 420);
      BB().chunkBurst(p.clone().setY(p.y + 60), 22, 170, { size: this.L * 0.02, spread: this.L * 0.3, mat: this.plateMat || null, life: 20 });
      if (RJ.fx) {
        for (let k = 0; k < 5; k++) { const q = tv.copy(p).add(V3(R(this.L * 0.45), 0, R(this.L * 0.45))); q.y = RJ.world.ground(q.x, q.z); if (sea) RJ.fx.splash(q, 8); else RJ.fx.dust(q, 6); }
        if (RJ.fx.groundBlast) RJ.fx.groundBlast(p, 9);
      }
      const cd = RJ.camera ? RJ.camera.position.distanceTo(p) : 4000;
      if (RJ.camKick) RJ.camKick(RJ.clamp(2 - cd / 6000, 0.3, 2));
      if (BS()) { BS().impact(1.3, 0.5); BS().rumble(5, 1.2); }
      if (RJ.audio.explosion) RJ.audio.explosion(cd * 0.5, 2.4);
      BB().rumble(1, 1, 1200); BB().punch(0.6);
    }
  }
  BH.Beast = Beast;

  /** Per sim step from the mode. */
  BH.update = function (dt, pl) {
    for (const b of BH.list) { if (b.gone) continue; b.update(dt, pl); b.updateTwins(dt); }
    updateHazards(dt, pl);
    BB().update(dt);
    if (pl && pl.jamT > 0) { pl.jamT -= dt; pl.lockT = 0; pl.locked = false; }
    // simple controls: your lock goes where it counts (the open weak point while the beast is winded or telling,
    // otherwise the nearest unbroken weak point), so nobody plinks the armoured body by accident
    const b0 = BH.list[0];
    if (pl && pl.alive && b0 && b0.alive && !b0.cine && RJ.simple() && (BH.aimT = (BH.aimT || 0) - dt) <= 0) {
      BH.aimT = 0.5;
      const open = b0.parts.find((p) => p.alive && p.weak && (p.tag === "heart" || p.tag === "throat" || p.tag === "core" || p.tag === "spine") && p.mult >= 0.99);
      const t = pl.target;
      if (open && t !== open && !(t && t.alive && t.weak && t.mult >= 0.99)) { pl.target = open; pl.lockT = Math.max(pl.lockT * 0.5, 0); pl.locked = false; RJ.ui.flash(open.name.toUpperCase() + " EXPOSED", "Locked on it: fire!", 1.1); }
      else if (!t || !t.alive || !t.beastPart || t.core || (t.weak && t.mult < 0.99 && (t.tag === "heart" || t.tag === "throat"))) {
        let best = null, bd = 1e9;
        for (const p of b0.parts) { if (!p.alive || !p.weak || ((p.tag === "heart" || p.tag === "throat") && p.mult < 0.99)) continue; const d = p.pos.distanceTo(pl.pos); if (d < bd) { bd = d; best = p; } }
        best = best || b0.core;
        if (best !== t) { pl.target = best; pl.lockT = 0; pl.locked = false; }
      }
    }
    if (pl && pl.acidT > 0 && pl.alive) { pl.acidT -= dt; hurt(pl, 3 * dt, BH.list[0], "acid"); if (RJ.fx && Math.random() < 0.3) RJ.fx.smoke(pl.pos, V3(), 4, 0.6, 1, 0.4); }
  };
  BH.clearHazards = function () { for (let i = BH.hazards.length - 1; i >= 0; i--) killHazard(i); };

  /* ======================= HUD ======================= */
  BH.hud = function (x, h) {
    const b = BH.list[0]; if (!b) return;
    const { W, Hh, proj, text, pl, cam } = h;
    BB().drawPops(x, h);
    if (!b.alive) return;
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
    // the hero gate and the finishing strike: a big marker you can't miss, with the distance
    for (const G of [b.gate, b.finGate]) {
      if (!G || !G.on) continue;
      const s = proj(G.pos, cam), d = G.pos.distanceTo(pl.pos);
      x.save(); x.strokeStyle = "#ffe08a"; x.fillStyle = "#ffe08a"; x.lineWidth = 2.5;
      if (s.on) {
        const r = 16 + 6 * Math.sin(performance.now() / 120);
        x.beginPath(); x.arc(s.x, s.y, r, 0, TAU); x.stroke();
        for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + performance.now() / 600; x.beginPath(); x.moveTo(s.x + Math.cos(a) * (r + 6), s.y + Math.sin(a) * (r + 6)); x.lineTo(s.x + Math.cos(a) * (r + 16), s.y + Math.sin(a) * (r + 16)); x.stroke(); }
        text(`${G.label} · ${(d / 1000).toFixed(1)} KM`, s.x, s.y - r - 12, "center", 13);
      } else if (h.edgeArrow) h.edgeArrow(G.pos, "#ffe08a");
      x.restore();
    }
    // jammed sensors
    if (pl.jamT > 0) {
      x.save(); x.globalAlpha = 0.25; x.fillStyle = "#9fe";
      for (let i = 0; i < 40; i++) x.fillRect(Math.random() * W, Math.random() * Hh, 40 + Math.random() * 200, 1 + Math.random() * 2);
      x.globalAlpha = 1; x.fillStyle = "#7fe7ff"; text("SENSORS SCRAMBLED", W / 2, Hh * 0.34, "center", 16); x.restore();
    }
  };
  BH.frame = function () {
    const b = BH.list[0], m = RJ.game.mode;
    BB().frame();
    const on = !!(b && m && m.isBeast && RJ.state.mode === "playing" && m.fighting);
    if (BS() && (BH._volT = (BH._volT || 0) + 1) % 60 === 0) BS().refresh(); // follows the mute button and the music slider
    if (!b) { const el = $("beastbar"); if (el) el.hidden = true; return; }
    BB().barUpdate(b, on);
  };

  /* ======================= THE MODE ======================= */
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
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
      BH.clear(); BB().clear();
      RJ.audio.init();
      const score = BS() ? BS().prepare(d.id) : Promise.resolve(false); // composes while the terrain builds
      await RJ.world.prepare(this.center, progress);
      RJ.game.allowBombs = false;
      this.score = 0; this.kills = 0; this.deaths = 0; this.t = 0; this.fightT = 0; this.wave = 0; this.ended = false; this.spectate = null; this.endT = null;
      this.retries = 0; this.heroN = 0; this.closeCalls = 0; this.fighting = false;
      this.match = { id: "duel", name: "Beast Hunt", blue: 1, red: 1 }; this.diff = M.DIFFS[2];
      const pPos = V3(reg.x, alt, reg.z).addScaledVector(this.axis, -9000);
      this.player = M.makePlayer(o.aircraft, pPos, Math.atan2(-this.axis.x, -this.axis.z), M.cruiseSpeed(RJ.AIRCRAFT[o.aircraft]) * 1.2);
      this.player.throttle = 0.9;
      this.infMsl = true; this.infAmmo = true;
      let src = null;
      try { src = await BH.load(d); }
      catch (e) { console.error(e); throw new Error("the " + d.name + " model could not be loaded"); }
      const inst = instance(d, src);
      let bpos = V3(reg.x, d.kind === "flyer" ? alt + 600 : 0, reg.z).addScaledVector(this.axis, 1500);
      if (d.kind === "walker" && !d.sea) bpos = this.dryLand(bpos, inst.dims.len) || bpos;
      else if (d.kind === "swimmer" || d.sea) bpos = this.dryLand(bpos, inst.dims.len, true) || bpos;
      const beast = new Beast(d, inst, bpos, Math.atan2(this.axis.x, this.axis.z));
      beast.srcModel = src;
      BH.list.push(beast);
      this.beast = beast;
      this.cp = { act: 1, hp: beast.maxHp };
      BB().setColor(beast.boss.color || d.tint.emissive); document.body.classList.add("bh-mode");
      RJ.progress.stats.matches++; RJ.saveProgress();
      await Promise.race([score, wait(8000)]);
      const pm = P(), im = pm.intro || "first";
      this.introPending = im === "always" || (im === "first" && !(pm.seen || {})[d.id]);
      if (this.introPending) { beast.cine = true; beast.invuln = true; this.setEmerge(0); }
    }
    /** A walker needs solid ground under its whole body: the nearest spot (spiralling out) with no water. */
    dryLand(p, L, sea) {
      const W = RJ.world, wet0 = (x, z) => (W.isWaterAt && W.isWaterAt(x, z)) || W.terrainHeight(x, z) < 1;
      const wet = sea ? (x, z) => !(wet0(x, z) && W.terrainHeight(x, z) < -4) : wet0; // sea beasts need open water instead
      for (let r = 0; r <= 9000; r += 700) for (let a = 0; a < TAU; a += r ? 700 / r : TAU) {
        const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        let ok = true;
        for (let k = 0; k < 9 && ok; k++) { const b = k * TAU / 8, rr = k ? L * 0.7 : 0; if (wet(x + Math.sin(b) * rr, z + Math.cos(b) * rr)) ok = false; }
        if (ok) return V3(x, 0, z);
      }
      return null;
    }
    /* ---- holding the player still during cinematics (no damage, no drift) ---- */
    holdPlayer(on) {
      const pl = this.player;
      if (on && pl && pl.alive) this.hold = { pos: pl.pos.clone(), q: pl.q.clone(), vel: pl.vel.clone(), speed: pl.speed };
      else this.hold = null;
      BH.safe = !!on;
    }
    applyHold() {
      const H = this.hold, pl = this.player; if (!H || !pl || !pl.alive) return;
      pl.pos.copy(H.pos); pl.q.copy(H.q); pl.vel.copy(H.vel); pl.speed = H.speed; if (pl.updateBasis) pl.updateBasis();
    }
    /** Emergence: 0 = still buried (or high in the clouds, or under the sea), 1 = arrived. */
    setEmerge(k) {
      const b = this.beast, e = b.boss.emerge || (b.def.kind === "flyer" ? "sky" : "sand");
      b.emergeK = k;
      b.emergeY = e === "sky" ? (1 - k) * (1 - k) * b.H * 6 : -(1 - BB().easeOut(k)) * b.H * 1.25;
    }
    /* ---- the cinematic introduction ---- */
    intro() {
      const b = this.beast, d = this.def, pl = this.player, L = b.L, H = b.H, emerge = b.boss.emerge || (d.kind === "flyer" ? "sky" : "sand");
      const side = Math.random() < 0.5 ? 1 : -1;
      this.holdPlayer(true);
      const fwd = b.fwd.clone(), right = b.right.clone(), c0 = b.pos.clone();
      const center = () => V3(b.pos.x, b.pos.y + b.emergeY + (d.kind === "walker" ? H * 0.45 : 0), b.pos.z);
      // the opening shot looks across the ground at it: pick a side and distance with a clear line of sight
      const clearFrom = (side0) => {
        for (const D of [1.6, 1.25, 2.1]) for (const sd of [side0, -side0]) {
          const f = c0.clone().addScaledVector(fwd, L * D).addScaledVector(right, sd * L * 0.8); f.y = RJ.world.ground(f.x, f.z) + H * 0.3;
          const tgt = c0.clone().setY(c0.y + H * 0.5); let ok = true;
          for (let i = 1; i < 12 && ok; i++) { const q = f.clone().lerp(tgt, i / 12); if (RJ.world.ground(q.x, q.z) > q.y - 10) ok = false; }
          if (ok) return { D, sd };
        }
        return { D: 1.6, sd: side0 };
      };
      const open = emerge === "sky" ? { D: 1.8, sd: side } : clearFrom(side);
      const headP = () => (b.headB ? b.headB.getWorldPosition(V3()) : center().clone());
      const weak = b.parts.filter((p) => p.weak && p.alive && !p.core);
      let emergeT = 0;
      const shots = [
        { dur: 4.4, start: () => { if (BS()) { BS().rumble(5, 1); } BB().rumble(0.5, 0.8, 2000); },
          focus: () => center(),
          cam: (k, dt, P, Q) => {
            emergeT += dt;
            const e = RJ.clamp((emergeT - 0.6) / 3.6, 0, 1); this.setEmerge(e);
            if (RJ.camKick) RJ.camKick(0.06 + (e > 0 && e < 1 ? 0.12 : 0));
            if (emerge === "storm" && Math.random() < dt * 3) { const q = tv3.copy(b.pos).add(V3(R(L * 0.6), 0, R(L * 0.6))); q.y = RJ.world.ground(q.x, q.z); lightning(V3(q.x, q.y + 5000, q.z), q, 0xe8f4ff, 18); BB().flash(0.1, [0.85, 0.92, 1]); }
            if (emerge !== "sky" && RJ.fx && (this._dustT = (this._dustT || 0) - dt) <= 0) {
              // the ground boils round it, then sand pours off its back as it comes up
              this._dustT = BB().lite() ? 0.3 : 0.15;
              const a = Math.random() * TAU, p = tv2.copy(b.pos).add(V3(Math.sin(a) * L * 0.5, 0, Math.cos(a) * L * 0.5)); p.y = RJ.world.ground(p.x, p.z);
              if (emerge === "sea") { p.y = 0; RJ.fx.splash(p, 4); RJ.fx.smoke(p, V3(0, 40, 0), 90, 0.95, 4, 0.5); } else RJ.fx.dust(p, 2.5);
              if (e > 0 && e < 0.9 && Math.random() < 0.5) { const q = tv3.copy(b.pos).addScaledVector(fwd, R(L * 0.45)).addScaledVector(right, (Math.random() < 0.5 ? -1 : 1) * b.S * 0.6); q.y = RJ.world.ground(q.x, q.z); if (emerge === "sea") RJ.fx.splash(q, 8); else RJ.fx.dust(q, 6); }
              if (e > 0.02 && e < 1) for (let i = 0; i < (BB().lite() ? 3 : 7); i++) {
                const q = tv2.copy(b.pos).addScaledVector(fwd, R(L * 0.4)).addScaledVector(right, R(b.S * 0.3)); q.y = b.pos.y + b.emergeY + H * (0.75 + Math.random() * 0.25);
                if (emerge === "sea") RJ.fx.smokeP.spawn(q.x, q.y, q.z, R(6), -30 - Math.random() * 20, R(6), 2 + Math.random(), 16, 60, 0.92, 0.96, 1, 0.7, -40, 0.2);
                else RJ.fx.smokeP.spawn(q.x, q.y, q.z, R(6), -20 - Math.random() * 20, R(6), 2.5 + Math.random() * 1.5, 18, 70, 0.66, 0.55, 0.42, 0.75, -25, 0.2);
              }
            }
            const D = L * open.D * (1 - 0.18 * BB().ease(k)), from = tv2.copy(c0).addScaledVector(fwd, D).addScaledVector(right, open.sd * L * 0.8);
            from.y = Math.max(RJ.world.ground(from.x, from.z) + H * 0.3, emerge === "sky" ? c0.y - H * 0.5 : 0);
            BB().look(P, Q, from, center().clone().add(V3(0, emerge === "sky" ? 0 : H * 0.15 * k, 0)));
            return 44 - 4 * k;
          } },
        { dur: 3.6, start: () => { this.setEmerge(1); if (BS()) BS().sting("intro", 1); if (emerge !== "sky" && RJ.settings.compOn && RJ.companion) RJ.companion.say("Sir... something enormous just surfaced.", 2); this.later(() => { if (!this.ended && b.cine) { b.roar(1.8); b.flinch(-0.5); BB().punch(0.6); BB().flash(0.18); if (b.def.clips) b.clip("bite", true); } }, 1300); this.later(() => this.titleCard(), 1700); },
          focus: () => headP(),
          cam: (k, dt, P, Q) => {
            const hp = headP(), from = tv2.copy(hp).addScaledVector(fwd, L * (0.36 - 0.07 * k)).addScaledVector(right, open.sd * L * 0.12);
            from.y = Math.max(RJ.world.ground(from.x, from.z) + H * 0.08, hp.y - H * 0.35);
            if (b.glow < 1 && k > 0.3) b.glow = Math.min(1, b.glow + dt * 2);
            if (RJ.fx && k > 0.36 && k < 0.8) RJ.fx.fire(hp, V3(R(30), 60, R(30)), 50 + Math.random() * 40);
            BB().look(P, Q, from, hp);
            return 50 - 8 * k;
          } },
        { dur: 4.6, start: () => {
            b.glow = 0.3;
            BB().labels(weak.map((p) => ({ pos: () => p.pos, text: p.name.toUpperCase() })));
            BB().subtitle("ARTHUR", d.brief, 4.8);
            if (RJ.settings.compOn && RJ.companion) RJ.companion.say(d.brief, 2, { reply: false });
          },
          focus: () => center(),
          cam: (k, dt, P, Q) => {
            const a = open.sd * (0.5 + 1.3 * BB().ease(k)), rr = Math.max(L, b.S) * 1.15;
            const from = tv2.copy(c0).addScaledVector(fwd, Math.cos(a) * rr).addScaledVector(right, Math.sin(a) * rr);
            from.y = (emerge === "sky" ? b.pos.y : RJ.world.ground(from.x, from.z)) + H * (0.9 + 0.3 * k);
            BB().look(P, Q, from, center());
            return 46;
          } },
        { dur: 3.2, start: () => { BB().labels(null); this.holdPlayer(false); this.startFight(false); this.later(() => this.actCard(1), 400); },
          cam: (k, dt, P, Q) => {
            const p = this.player; if (!p) return 50;
            const back = tv2.copy(p.fwd).multiplyScalar(-(70 + 40 * (1 - k))).add(tv3.copy(p.up).multiplyScalar(16 + 10 * (1 - k))).addScaledVector(p.right, 12 * side);
            const from = tv.copy(p.pos).add(back), look = V3().lerpVectors(center(), tv3.copy(p.pos).addScaledVector(p.fwd, 400), BB().ease(k));
            BB().look(P, Q, from, look);
            return 52;
          } }
      ];
      BB().cine(shots, {
        skippable: true,
        onSkip: () => { for (const id of this._timers || []) clearTimeout(id); this._timers = []; BB().labels(null); BB().titleOff(); this.setEmerge(1); this.holdPlayer(false); if (!this.fighting) { this.startFight(true); this.actCard(1); } },
        onEnd: () => { BB().labels(null); this.holdPlayer(false); }
      });
      const pm = P(); pm.seen = pm.seen || {}; pm.seen[d.id] = Date.now(); RJ.saveProgress();
    }
    later(fn, ms) { (this._timers = this._timers || []).push(setTimeout(() => { if (RJ.game.mode === this) fn(); }, ms)); }
    titleCard() {
      const d = this.def;
      BB().title(d.name, d.title, { eyebrow: `${"✦".repeat(d.tails)}  ${d.tails}-TAIL BEAST  ${"✦".repeat(d.tails)}`, line: d.style.toUpperCase(), dur: 3.4 });
    }
    actCard(n) {
      const A = this.beast.boss.acts[n - 1] || {};
      BB().title(`ACT ${ROMAN[n]}`, A.name, { eyebrow: this.def.name.toUpperCase(), line: A.sub ? A.sub.toUpperCase() : "", dur: 2.6, top: "30%", size: "clamp(36px,7vw,96px)" });
    }
    /** The fight proper begins (after the intro, or straight away when it's skipped or turned off). */
    startFight(radio) {
      const b = this.beast, d = this.def;
      if (this.fighting) return;
      this.fighting = true;
      b.cine = false; b.invuln = false; this.setEmerge(1); b.cool = 3.5;
      if (BS()) BS().play(1, 2);
      if (RJ.bfm && RJ.bfm.howTo) setTimeout(() => { if (RJ.game.mode === this && RJ.state.mode === "playing" && !BB().active()) RJ.bfm.howTo(); }, 3500);
      if (radio !== false) {
        setTimeout(() => {
          if (RJ.game.mode !== this || RJ.state.mode !== "playing") return;
          if (RJ.settings.compOn && RJ.companion) RJ.companion.say(d.brief, 2, { reply: true });
          else if (RJ.radio) RJ.radio.call("Control", d.brief, { pri: 2 });
        }, 1500);
      }
    }
    /* ---- act breaks ---- */
    transition(n) {
      const b = this.beast, d = this.def, L = b.L, H = b.H;
      if (!this.fighting) this.startFight(false);
      this.inTransition = true;
      this.holdPlayer(true);
      BH.clearHazards(); BB().clearHazards();
      if (BS()) { BS().stop(0.5); BS().sting("act", 1.1); }
      const side = Math.random() < 0.5 ? 1 : -1;
      const center = () => tv.copy(b.pos).setY(b.pos.y + (d.kind === "walker" ? H * 0.5 : 0));
      const shots = [
        { dur: 2.4, start: () => { b.rear = d.kind === "walker" ? -0.3 : 0; setTimeout(() => { if (b.alive) b.transitionFx(n); }, 450); },
          focus: () => center(),
          cam: (k, dt, P, Q) => {
            const from = tv2.copy(b.pos).addScaledVector(b.right, side * L * (1.35 - 0.2 * k)).addScaledVector(b.fwd, L * 0.45);
            from.y = (d.kind === "walker" ? RJ.world.ground(from.x, from.z) + H * 0.35 : b.pos.y + H * 0.3);
            BB().look(P, Q, from, center());
            return 48 - 6 * k;
          } },
        { dur: 2.2, start: () => {
            b.rear = 0;
            const rp = b.revealPart && b.revealPart.alive ? b.revealPart : null;
            if (rp) BB().labels([{ pos: () => rp.pos, text: rp.name.toUpperCase() + " · NEW WEAK POINT" }]);
            this.actCard(n);
          },
          focus: () => (b.revealPart ? b.revealPart.pos : center()),
          cam: (k, dt, P, Q) => {
            const tgt = b.revealPart && b.revealPart.alive ? b.revealPart.pos : center();
            const out = tv3.copy(tgt).sub(b.pos).setY(0); if (out.lengthSq() < 1) out.copy(b.right); out.normalize();
            const from = tv2.copy(tgt).addScaledVector(out, L * (0.55 + 0.15 * k)).addScaledVector(b.fwd, L * 0.25); from.y = tgt.y + H * (0.55 + 0.2 * k);
            BB().look(P, Q, from, tgt);
            return 46;
          } }
      ];
      BB().cine(shots, {
        skippable: false,
        onEnd: () => {
          BB().labels(null); this.holdPlayer(false); this.inTransition = false;
          b.beginAct(n);
          this.cp = { act: n, hp: b.hp };
          if (this.player && this.player.alive) { this.player.hp = this.player.maxHp; }
          if (BS()) BS().play(n, 0.8);
          const line = (b.boss.lines || [])[n - 1];
          if (line) { BB().subtitle("ARTHUR", line, 4.5); if (RJ.settings.compOn && RJ.companion) RJ.companion.say(line, 2); else if (RJ.radio) RJ.radio.call("Control", line, { pri: 2 }); }
        }
      });
    }
    /* ---- the finishing strike and the kill cam ---- */
    downed() {
      const b = this.beast;
      this.finReady = true;
      const at = (b.heart || b.core).pos;
      b.finGate = BB().gate({ pos: at.clone(), normal: tv.copy(this.player.pos).sub(at).normalize(), r: Math.max(110, (b.heart || b.core).radius * 1.6), life: 1e9, color: 0xffe08a, label: "FINISHING STRIKE" });
      BB().prompt("FINISHING STRIKE", "Dive through the burning core · or put a missile in it");
      if (BS()) BS().play(3, 0.5);
      if (RJ.companion && RJ.companion.coach) RJ.companion.coach("bFinish", 60, 3, ["It's down, sir! Dive on that core and finish it!"], "finisher");
    }
    finisher(by) {
      const b = this.beast, d = this.def, pl = this.player, L = b.L, H = b.H;
      if (this.finishing) return;
      this.finishing = true; this.fighting = false; this.finReady = false;
      BB().prompt(null); if (b.finGate) { BB().gateKill(b.finGate); b.finGate = null; }
      this.holdPlayer(true);
      BH.clearHazards(); BB().clearHazards();
      if (BS()) { BS().stop(0.25); BS().sting("finish", 1.1); }
      BB().slowmo(0.22, 2.7, 1.4, true);
      const core = () => (b.heart || b.core).pos;
      const start = pl ? pl.pos.clone() : core().clone().addScaledVector(b.fwd, L);
      const side = Math.random() < 0.5 ? 1 : -1;
      let boomT = 0;
      const shots = [
        { dur: 2.7, start: () => { BB().flash(0.3, [1, 0.9, 0.7]); },
          focus: () => core(),
          cam: (k, dt, P, Q) => {
            // the dive: the camera rides your line into the core as it ruptures
            // stays outside the body: the dive ends half a body-length off the core, a little above it
            const c = core(), dir = tv3.copy(start).sub(c).setY(0).normalize(); dir.y = 0.35; dir.normalize();
            const from = tv2.copy(c).addScaledVector(dir, RJ.lerp(Math.min(start.distanceTo(c), L * 2.2), L * 0.55, BB().easeOut(Math.min(1, k * 1.4))));
            boomT -= dt;
            if (k > 0.35 && boomT <= 0) { boomT = 0.16; BB().blast(tv.copy(c).add(V3(R(L * 0.06), R(H * 0.08), R(L * 0.06))), 3.5, { debris: 3, size: L * 0.012, sound: Math.random() < 0.5 }); BB().ichor(c, d.tint.emissive, 30, 160); }
            if (k > 0.55 && !this._rupt) { this._rupt = true; BB().flash(0.7, [1, 0.85, 0.6]); BB().punch(1.2); BB().shell(c, L * 0.6, 1.2, 0xffd090); if (BS()) BS().impact(1.5, 1.3); }
            BB().look(P, Q, from, c, R(0.01) * k);
            return 52 - 14 * k;
          } },
        { dur: 4.2, start: () => {
            b.kill(by || pl, "missile");
            if (BS()) setTimeout(() => BS().sting("victory", 1.2), 500);
            setTimeout(() => BB().title(`${d.name} SLAIN`, d.title, { eyebrow: `${"✦".repeat(d.tails)}  BEAST HUNT  ${"✦".repeat(d.tails)}`, dur: 4.2, size: "clamp(38px,8vw,120px)" }), 1100);
          },
          focus: () => b.pos,
          cam: (k, dt, P, Q) => {
            const from = tv2.copy(b.pos).addScaledVector(b.right, -b.deathSide * L * 2.1 || side * L * 2.1).addScaledVector(b.fwd, L * 0.8);
            from.y = Math.max(RJ.world.ground(from.x, from.z), b.pos.y) + H * (0.45 + 0.25 * k);
            BB().look(P, Q, from, tv3.copy(b.pos).setY(b.pos.y + H * 0.3));
            return 44;
          } },
        { dur: 3.2, focus: () => b.pos,
          cam: (k, dt, P, Q) => {
            const a = side * (0.6 + 0.6 * k), rr = L * (1.6 + 1.2 * k);
            const from = tv2.copy(b.pos).addScaledVector(b.fwd, Math.cos(a) * rr).addScaledVector(b.right, Math.sin(a) * rr);
            from.y = RJ.world.ground(from.x, from.z) + H * (0.6 + 2.2 * BB().ease(k));
            BB().look(P, Q, from, tv3.copy(b.pos).setY(b.pos.y + H * 0.2));
            return 46;
          } }
      ];
      BB().cine(shots, { skippable: false, onEnd: () => { this.holdPlayer(false); this.end(true); } });
    }
    /* ---- checkpoints: dying restarts the current act ---- */
    restartAct() {
      const b = this.beast, cp = this.cp, old = this.player;
      BH.clearHazards(); BB().clearHazards(); b.cancelAttack();
      b.hp = cp.hp; b._lag = b.hp / b.maxHp; b.recoverT = 0; b.cool = 5; b.stagger = 0; b.leap = null; b.rear = 0; b.vy = 0;
      const away = tv.copy(old.pos).sub(b.pos).setY(0); if (away.lengthSq() < 1) away.copy(b.fwd); away.normalize();
      const pos = b.pos.clone().addScaledVector(away, 5600);
      pos.y = Math.max(M.highestAround(pos.x, pos.z, 2500, 3) + 900, RJ.world.ground(pos.x, pos.z) + 1400, this.alt * 0.8);
      try { RJ.combat.remove(old); if (old.dispose) old.dispose(); } catch (e) { /* already gone */ }
      try { this.player = M.makePlayer(this.o.aircraft, pos, Math.atan2(away.x, away.z), M.cruiseSpeed(RJ.AIRCRAFT[this.o.aircraft]) * 1.2); }
      catch (e) { console.warn("Beast Hunt respawn failed, using the F-22", e); this.player = M.makePlayer("f22", pos, Math.atan2(away.x, away.z), M.cruiseSpeed(RJ.AIRCRAFT.f22) * 1.2); }
      this.player.throttle = 0.9;
      RJ.game.player = this.player;
      this.deadT = 0; this.fading = false; this.retries++;
      BB().fade(false); // lift the black fade first, so a later hiccup can never leave the screen black
      try { if (RJ.view) { RJ.view.resetCam(this.player); RJ.view.cam.set(RJ.view.cam.mode, true); } if (RJ.sim) RJ.sim.reset(); } catch (e) { console.warn("Beast Hunt camera reset", e); }
      const A = b.boss.acts[cp.act - 1] || {};
      BB().title("CHECKPOINT", `Act ${ROMAN[cp.act]} · ${A.name || ""}`, { eyebrow: "BACK IN THE FIGHT", dur: 2.6, top: "30%", size: "clamp(34px,6vw,84px)" });
    }
    update(dt) {
      if (this.ended) { this.endT += dt; if (this.endT > 2.5 && !this.shown) { this.shown = true; this.showResults(); } return; }
      this.t += dt;
      const b = this.beast;
      if (this.introPending) { this.introPending = false; this.intro(); }
      else if (!this.fighting && !BB().active() && !this.finishing && !this.started) { this.startFight(true); this.actCard(1); }
      this.started = true;
      if (this.fighting && !this.inTransition) this.fightT += dt;
      this.applyHold();
      const pl = this.player;
      BH.update(dt, pl);
      this.applyHold();
      if (!b) return;
      if (b.pendingAct && !this.inTransition && b.alive) this.transition(b.pendingAct);
      // fair over a long fight: the airframe patches itself up slowly once you've been out of trouble for 6 s
      if (pl.alive && this.fighting) {
        if (this._lastHp != null && pl.hp < this._lastHp - 0.01) this._calmT = 0;
        this._calmT = (this._calmT || 0) + dt;
        if (this._calmT > 6 && pl.hp < pl.maxHp) pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * 0.015 * dt);
        this._lastHp = pl.hp;
      }
      if (b.downed && !this.finReady && !this.finishing) this.downed();
      // hero gate and finisher
      if (pl.alive && b.gate && b.gate.on && BB().gateCheck(b.gate, pl)) b.heroStrike(pl);
      if (this.finReady && !this.finishing) {
        const G = b.finGate, c = (b.heart || b.core).pos;
        if (G) { G.pos.copy(c); if (pl.alive) { const far = pl.pos.distanceTo(c); if (far > G.r * 4) G.n.copy(tv.copy(pl.pos).sub(c).normalize()); } }
        if (pl.alive && (b.finishBy || pl.pos.distanceTo(c) < (G ? G.r : 120) * 1.1 || (G && BB().gateCheck(G, pl)))) this.finisher(pl);
      }
      // safety net: the black death fade never outlives a living pilot, and a respawn that fails is retried with a clear screen
      if (this.fading && pl.alive) { this.fading = false; BB().fade(false); }
      if (!pl.alive && this.deadT > 6) { this.fading = false; BB().fade(false); }
      if (!pl.alive && !this.finishing) {
        this.deadT = (this.deadT || 0) + dt;
        if (this.deadT > 2.6 && !this.fading) { this.fading = true; BB().fade(true); }
        if (this.deadT > 3.3) this.restartAct();
      }
    }
    onDestroyed(d) {
      if (d.ac.isPlayer) RJ.ui.flash(d.cause === "collision" ? "YOU FLEW INTO IT" : d.cause === "terrain" || d.cause === "water" ? "CRASHED" : "SHOT DOWN", (d.cause === "collision" ? "Keep your distance from its body" : BH.lastHit ? "by " + BH.lastHit : "") + " · restarting this act", 2.5, true);
      if (d.ac.beastPart && d.by && d.by.isPlayer) this.kills++;
    }
    end(win) {
      if (this.ended) return;
      this.ended = true; this.endT = 0; this.win = win; this.fighting = false;
      if (!win) { RJ.ui.flash("THE BEAST WINS", this.def.name + " is still out there", 3, true); if (BS()) { BS().stop(0.5); BS().sting("defeat"); } }
    }
    status() { const b = this.beast; return `<b>BEAST HUNT · ${esc(this.def.tails)}-TAIL</b>${esc(this.def.name)}${b ? " · " + Math.max(0, Math.round(b.hp / b.maxHp * 100)) + "%" : ""}`; }
    objective() {
      const pl = this.player; if (!pl || !pl.alive || !this.fighting) return "";
      const k = RJ.settings.keys;
      if (this.finReady) return "Finishing strike: fly through the burning core, or put a missile in it";
      if (RJ.simple()) return this.fightT > 30 ? "" : `Shoot the yellow weak points · ${RJ.keyLabel(k.target)} picks the next one · ${RJ.keyLabel(k.flares)} countermeasures`;
      return this.fightT > 40 ? "" : `Shoot the yellow weak points · ${RJ.keyLabel(k.target)} cycles them · hold ${RJ.keyLabel(k.camera)} to padlock · ${RJ.keyLabel(k.flares)} flares beat fire, ${RJ.keyLabel(k.chaff)} chaff beats lightning`;
    }
    showResults() {
      const d = this.def, p = P(), pl = this.player, st = pl.stats;
      const first = this.win && !p.beaten[d.id];
      if (this.win) { p.beaten[d.id] = Object.assign(p.beaten[d.id] || {}, { at: Date.now(), best: Math.min((p.beaten[d.id] || {}).best || 1e9, this.fightT) }); RJ.PAINTS["beast_" + d.id].hidden = false; }
      const xp = this.win ? 500 + 150 * d.tails : 80;
      const unlocked = RJ.addXP(xp);
      RJ.saveProgress();
      const parts = this.beast ? this.beast.parts.filter((q) => q.weak && q.broken).length : 0;
      const nextI = BH.DEFS.indexOf(d) + 1, next = BH.DEFS[nextI];
      RJ.ui.showResults({
        eyebrow: `Beast Hunt · ${d.tails}-tail beast · ${pl.spec.short}`, title: this.win ? `${d.name.toUpperCase()} SLAIN` : "THE BEAST WINS", win: this.win,
        sub: this.win ? `${d.name}, ${d.title}, has fallen.${first ? ` Unlocked: ${d.name} paint scheme in the hangar.` : ""}${first && next ? ` Next: ${next.name}.` : ""}` : `${d.name} survived. ${d.sig}`,
        stats: [["Fight time", RJ.fmtTime(this.fightT)], ["Act restarts", this.retries], ["Hero strikes", this.heroN], ["Close calls", this.closeCalls], ["Weak points broken", parts], ["Missiles hit", `${st.mslHits}/${st.msl}`]],
        xp, unlocked
      });
      if (RJ.campaign && RJ.campaign.debriefHTML) {
        const r = RJ.campaign.finish(this, this.win);
        const el = $("res-debrief"); if (el) el.innerHTML = RJ.campaign.debriefHTML(r);
        else { const u = $("res-unlocks"), e2 = document.createElement("div"); e2.id = "res-debrief"; e2.innerHTML = RJ.campaign.debriefHTML(r); u.parentNode.insertBefore(e2, u.nextSibling); }
      }
    }
    dispose() { BH.clear(); BB().clear(); if (BS()) BS().stop(0.8); BH.safe = false; const el = $("beastbar"); if (el) el.hidden = true; document.body.classList.remove("bh-cine"); document.body.classList.remove("bh-mode"); }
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
  .bh-story .go{margin-top:10px}
  .bh-iset button{margin-left:4px;padding:3px 8px;font-size:11px}.bh-iset button.on{border-color:#ffb24a;color:#ffb24a}`;
  function build() {
    if ($("scr-beasts")) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const el = document.createElement("div");
    el.className = "screen scrim-left"; el.id = "scr-beasts"; el.hidden = true;
    el.innerHTML = `<div class="panel setup">
      <div><p class="eyebrow">Mode 08 · New</p><h2 class="title">BEAST HUNT</h2><p class="ds">Nine colossal beasts, one to nine tails. Every tail is a weapon, and every beast is stronger than the last. Pick one to read its legend.</p></div>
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
        (i >= 0 ? `<p class="cr">Model: ${esc(d.credit)}</p>${open ? `<button class="btn primary go" id="bh-go">HUNT ${esc(d.name.toUpperCase())}</button>` : `<p class="cr">Slay ${esc(BH.DEFS[i - 1].name)} first.</p>`}` : `<p class="cr">This beast arrives in a later update.</p>`) +
        `<p class="cr bh-iset">Intro cinematic: ${["first", "always", "off"].map((k) => `<button class="ghost small${(P().intro || "first") === k ? " on" : ""}" data-intro="${k}">${{ first: "First time only", always: "Every time", off: "Off" }[k]}</button>`).join(" ")}</p>`;
      for (const bt of document.querySelectorAll("#bh-story [data-intro]")) bt.onclick = () => { P().intro = bt.dataset.intro; RJ.saveProgress(); show(key); };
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
    b.innerHTML = `<span class="k">MODE 08 · NEW</span><span class="nm">BEAST HUNT</span><span class="ds">Colossal tailed beasts, kilometres tall. Every tail is a weapon. Break their weak points and bring them down.</span>`;
    b.onclick = () => { RJ.ui.click && RJ.ui.click(); BH.show(); };
    modes.appendChild(b);
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", addButton); else addButton();
  setTimeout(addButton, 0);
})(window.RJ);

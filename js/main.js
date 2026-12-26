/* Ridgeline Jets — boot, game loop, cameras, post-processing inputs, cockpit overlay, boom replay,
 * hangar view, menu showcase and game lifecycle. */
(function (RJ) {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const V3 = RJ.V3;
  RJ.state = { mode: "loading" };
  RJ.game = { mode: null, config: null, allowBombs: false };
  let renderer, scene, camera, clock;
  const tv = V3(), tv2 = V3(), tq = new THREE.Quaternion();

  /* ======================= GRAPHICS ======================= */
  RJ.applyGraphics = function () {
    const Q = RJ.world.QUALITY[RJ.settings.quality] || RJ.world.QUALITY.high;
    const pr = RJ.pixelCap(RJ.settings.quality) * (RJ.perf ? RJ.perf.scale : 1);
    renderer.setPixelRatio(pr);
    RJ.post.sharpBoost = pr < (window.devicePixelRatio || 1) * 0.95 ? 0.15 : 0; // a little extra sharpening when rendering below the screen's density
    RJ.post.enabled = !!Q.post && RJ.post.ok;
    RJ.world.setQuality(RJ.settings.quality);
    camera.far = RJ.world.viewRange * 1.05 + 2000;
    camera.updateProjectionMatrix();
    resize();
    if (RJ.perf && RJ.perf.applyShed) RJ.perf.applyShed(); // re-apply any shed effects over the preset's own settings
  };
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h, false);
    const db = renderer.getDrawingBufferSize(new THREE.Vector2());
    RJ.post.setSize(db.x, db.y);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    if (HV.cam) { HV.cam.aspect = w / h; HV.cam.updateProjectionMatrix(); }
    if (CP.cam) { CP.cam.aspect = w / h; CP.cam.updateProjectionMatrix(); }
    RJ.hud.resize();
  }

  /* ======================= CAMERA ======================= */
  const CAM_MODES = ["chase", "far", "squad", "cockpit", "cinematic"];
  const CAM_NAMES = { chase: "STANDARD VIEW", far: "DISTANT VIEW", squad: "SQUADRON VIEW", cockpit: "COCKPIT VIEW", cinematic: "CINEMATIC VIEW" };
  const isChase = (m) => m === "chase" || m === "far" || m === "squad";
  RJ.isChaseCam = isChase;
  const cam = { mode: "chase", blend: 1, fromP: V3(), fromQ: new THREE.Quaternion(), offs: V3(0, 5, 30), up: V3(0, 1, 0), shake: 0, fov: 68, shotT: 0, shot: null, hidden: null, punch: 0, temp: null, base: 0 };
  RJ.cam = cam;
  /* Free look: hold and drag the mouse on the game view to turn your head in the cockpit (or swing round the jet in
   * the chase view); let go and the view settles back to straight ahead. Touch input keeps its own controls. */
  const LOOK = { yaw: 0, pitch: 0, drag: false, x: 0, y: 0 };
  RJ.look = LOOK;
  addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || !RJ.state || RJ.state.mode !== "playing" || !e.target || e.target.tagName !== "CANVAS") return;
    LOOK.drag = true; LOOK.x = e.clientX; LOOK.y = e.clientY;
  });
  addEventListener("pointermove", (e) => {
    if (!LOOK.drag) return;
    LOOK.yaw = RJ.clamp(LOOK.yaw - (e.clientX - LOOK.x) * 0.006, -2.6, 2.6);
    LOOK.pitch = RJ.clamp(LOOK.pitch - (e.clientY - LOOK.y) * 0.006, -1.2, 1.0);
    LOOK.x = e.clientX; LOOK.y = e.clientY;
  });
  addEventListener("pointerup", () => { LOOK.drag = false; });
  addEventListener("blur", () => { LOOK.drag = false; });
  cam.set = function (mode, instant) {
    cam.sqP = null;
    cam.fromP.copy(camera.position); cam.fromQ.copy(camera.quaternion);
    cam.mode = mode; cam.blend = instant ? 1 : 0; cam.shotT = 0; cam.shot = null;
  };
  // your pick sticks: it is saved, used at the start of every flight, and only ever changed by you
  cam.cycle = function () {
    cam.temp = null;
    const next = CAM_MODES[(CAM_MODES.indexOf(cam.mode) + 1) % CAM_MODES.length];
    cam.set(next);
    RJ.settings.cam = next; try { RJ.saveSettings(); } catch (e) { /* storage off */ }
    const sub = next === "squad" ? (RJ.squad && RJ.squad.alive().length ? `You and ${RJ.squad.alive().length} wingm${RJ.squad.alive().length === 1 ? "an" : "en"}` : "No wingmen yet: frames like the distant view") : null;
    RJ.ui.flash(CAM_NAMES[next] || next.toUpperCase(), sub, 1.1);
  };
  cam.reset = function (focus) {
    const d = focus.vis.dims;
    cam.offs.set(0, Math.max(2.5, d.height * 0.9 + d.len * 0.08), d.len * 1.12 + d.span * 0.28 + 4.5).applyQuaternion(focus.q);
    cam.up.copy(focus.up); if (cam.upC) cam.upC.copy(focus.up); cam.gS = 0;
  };
  cam.kick = (a) => { if (RJ.settings.shake) cam.shake = Math.min(2, cam.shake + a); };
  RJ.camKick = (a) => cam.kick(a);

  const LM = new THREE.Matrix4(), WUP = V3(0, 1, 0), EU = new THREE.Euler(); // shared scratch: the cameras allocate nothing per frame
  /** The camera's own idea of "up", turned about the flight path toward the jet's. It follows a banked turn closely but
   * trails a quick roll, so you watch the jet roll in front of you instead of the whole world spinning round it. */
  function followRoll(f, dt) {
    const u = cam.upC || (cam.upC = f.up.clone());
    u.addScaledVector(f.fwd, -u.dot(f.fwd));
    if (u.lengthSq() < 1e-4) u.copy(f.up); u.normalize();
    const c = RJ.clamp(u.dot(f.up), -1, 1), sn = tv.crossVectors(u, f.up).dot(f.fwd);
    const K = RJ.lerp(4.6, 1.3, RJ.smooth(0.6, 3.2, Math.abs(f.rollR || 0) * (f.spec.flight.roll || 180) * RJ.DEG));
    const step = K * (sn + (sn < 0 ? -0.175 : 0.175) * (1 - c)) * dt;
    u.applyAxisAngle(f.fwd, RJ.clamp(step, -0.4, 0.4));
    return u;
  }
  function chaseTarget(f, dt, outP, outQ) {
    const d = f.vis.dims;
    // your squadron in close formation: the camera eases back and up so the wingmen are in the shot
    const sqK = f.isPlayer ? cam.distK || 1 : 1; // the Distant view pulls well back
    const upO = Math.max(2.5, d.height * 0.9 + d.len * 0.08) * (1 + (sqK - 1) * 0.9), back = (d.len * 1.12 + d.span * 0.28 + 4.5) * sqK;
    // the G you see is eased, so a snatch at the stick swings the camera instead of jolting it
    cam.gS = RJ.damp(cam.gS || 0, f.state === "flying" ? RJ.clamp(f.g - 1, -2, 8) : 0, 4, dt);
    const pull = Math.max(0, cam.gS);
    // longitudinal acceleration: the camera drops back when you light the burners, closes in on the brakes
    const acc = (f.speed - (cam.lastSpeed != null ? cam.lastSpeed : f.speed)) / Math.max(dt, 1e-3);
    cam.lastSpeed = f.speed;
    cam.accel = RJ.damp(cam.accel || 0, RJ.clamp(acc, -40, 40), 2.5, dt);
    const surge = RJ.clamp(cam.accel * 0.09, -1.5, 3.2) * Math.max(1, d.len / 18);
    const u = followRoll(f, dt);
    // camera rides a little higher in hard pulls and lags more, so you see the jet carve the turn
    const h = upO + cam.gS * 0.22, b = back + pull * 0.35 + surge;
    const want = tv.copy(f.fwd).multiplyScalar(-b).addScaledVector(u, h);
    cam.offs.lerp(want, 1 - Math.exp(-dt * (6.5 - Math.min(2.5, pull * 0.35))));
    const L = cam.offs.length(), W = Math.hypot(b, h); if (L > 0.1) cam.offs.multiplyScalar(1 + (W / L - 1) * 0.6); // a swinging camera keeps its distance
    cam.up.copy(u).lerp(WUP, 0.22).normalize();
    outP.copy(f.pos).add(cam.offs);
    const look = tv2.copy(f.pos).addScaledVector(f.fwd, d.len * 2).addScaledVector(u, upO * 0.35);
    outQ.setFromRotationMatrix(LM.lookAt(outP, look, cam.up));
  }
  /* Squadron view: a smooth elevated shot from behind that frames you and every wingman in close company. Distance
   * comes from the formation's size and the lens, so it widens as jets join and closes in when they leave. */
  const _sc = V3(), _sf = V3(), _sl = V3();
  const _sr = new THREE.Vector3();
  function squadTarget(f, dt, outP, outQ, fov) {
    const w = RJ.squad ? RJ.squad.alive().filter((p) => p.ac.pos.distanceTo(f.pos) < 600) : []; // jets still flying in are left out of the frame until they join
    if (!w.length) { cam.distK = 2.2; chaseTarget(f, dt, outP, outQ); cam.sqP = null; return; }
    _sc.copy(f.pos); for (const p of w) _sc.add(p.ac.pos); _sc.multiplyScalar(1 / (w.length + 1));
    let R = f.pos.distanceTo(_sc) + f.vis.dims.span;
    for (const p of w) R = Math.max(R, p.ac.pos.distanceTo(_sc) + p.ac.vis.dims.span);
    _sf.copy(f.vel.lengthSq() > 100 ? f.vel : f.fwd).setY(0); if (_sf.lengthSq() < 1e-4) _sf.set(0, 0, -1); _sf.normalize();
    const vh = fov * RJ.DEG / 2, hh = Math.atan(Math.tan(vh) * (camera.aspect || 1.6)), half = Math.min(vh, hh);
    cam.sqR = cam.sqR && cam.sqP ? RJ.damp(cam.sqR, R, 1.2, dt) : R; // the framing eases in and out as jets join or leave
    const dist = Math.max(60, cam.sqR / Math.sin(half) * 1.08);
    _sr.set(-_sf.z, 0, _sf.x); // a high, slightly offset view: from dead astern the jets in the back rows hide behind the lead
    const want = tv.copy(_sc).addScaledVector(_sf, -dist * 0.72).addScaledVector(_sr, dist * 0.04).addScaledVector(WUP, dist * 0.7);
    if (!cam.sqP || cam.sqP.distanceTo(want) > 4000) { cam.sqP = want.clone(); cam.sqL = _sc.clone(); }
    cam.sqP.addScaledVector(f.vel, dt).lerp(want, 1 - Math.exp(-dt * 2.2));
    cam.sqL.addScaledVector(f.vel, dt).lerp(_sl.copy(_sc).addScaledVector(_sf, cam.sqR * 0.25), 1 - Math.exp(-dt * 3));
    outP.copy(cam.sqP);
    outQ.setFromRotationMatrix(LM.lookAt(outP, cam.sqL, WUP));
  }
  function cockpitTarget(f, outP, outQ) {
    outP.copy(f.vis.cockpit); f.mesh.localToWorld(outP);
    outQ.copy(f.mesh.quaternion);
    if (RJ.settings.shake && f.alive) { const g = Math.max(0, Math.abs(f.g) - 3) * 0.004; outQ.multiply(tq.setFromEuler(EU.set(RJ.rand(-g, g), RJ.rand(-g, g), 0))); }
  }
  function newShot(f) {
    const d = f.vis.dims, types = ["flyby", "orbit", "tail", "wing", "flyby"];
    if (f.agl < 600) types.push("ground", "ground");
    const type = RJ.pick(types);
    const s = { type, t: 0, dur: RJ.rand(5, 8), side: Math.random() < 0.5 ? -1 : 1, a: Math.random() * 6.28 };
    if (type === "flyby" || type === "ground") {
      // where the jet is really going to be: along its curve, not straight ahead, so a turning jet still passes the camera
      const ax = f.up.x * f.g * 9.81, ay = f.up.y * f.g * 9.81 - 9.81, az = f.up.z * f.g * 9.81, w = Math.hypot(ax, ay, az) / Math.max(f.speed, 60);
      const t = Math.min(RJ.clamp(f.speed * 3.5, 250, 1600) / Math.max(f.speed, 60), 1.1 / Math.max(w, 0.01)), k = 0.5 * t * t;
      s.pos = f.pos.clone().addScaledVector(f.fwd, f.speed * t).add(tv.set(ax * k, ay * k, az * k)).addScaledVector(f.right, s.side * RJ.rand(30, 90) * Math.max(1, d.len / 18)).addScaledVector(f.up, RJ.rand(-10, 25));
      if (type === "ground") s.pos.y = RJ.world.ground(s.pos.x, s.pos.z) + 4;
      s.pos.y = Math.max(s.pos.y, RJ.world.ground(s.pos.x, s.pos.z) + 3);
    }
    return s;
  }
  /** True when the ground rises above the straight line between a and b (sampled; cheap). */
  function terrainBlocks(a, b) {
    for (let i = 1; i < 10; i++) {
      const t = i / 10, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t;
      if (RJ.world.ground(x, z) > y + 2) return true;
    }
    return false;
  }
  function cinematicTarget(f, dt, outP, outQ) {
    const d = f.vis.dims;
    cam.shotT -= dt;
    if (!cam.shot || cam.shotT <= 0 || (cam.shot.pos && cam.shot.pos.distanceTo(f.pos) > 2500) || cam.blocked > 0.4) {
      // pick a shot whose line of sight to the jet is clear of terrain (a few tries, then take the last)
      for (let k = 0; k < 5; k++) { cam.shot = newShot(f); if (!cam.shot.pos || !terrainBlocks(cam.shot.pos, f.pos)) break; }
      cam.shotT = cam.shot.dur; cam.blend = 1; cam.blocked = 0;
    }
    const s = cam.shot; s.t += dt;
    let fov = 45, look = f.pos;
    if (s.type === "flyby" || s.type === "ground") {
      outP.copy(s.pos);
      // a real operator's pass: a small jet far off that grows, fills the frame and is gone, with the pan trailing slightly
      const D = outP.distanceTo(f.pos);
      fov = RJ.clamp((2 * Math.atan((d.len * 2.4 * (1 + D / 420)) / D)) / RJ.DEG, 10, 58);
      if (!s.lk) s.lk = f.pos.clone();
      s.lk.addScaledVector(f.vel, dt).lerp(f.pos, 1 - Math.exp(-dt * 5)); look = s.lk;
    } else if (s.type === "orbit") {
      s.a += dt * 0.35;
      const r = Math.max(d.len, d.span) * 1.9;
      outP.copy(f.pos).add(tv.set(Math.cos(s.a) * r, d.height * 1.2 + r * 0.25, Math.sin(s.a) * r));
      fov = 50;
    } else if (s.type === "tail") {
      tv.set(d.span * 0.3 * s.side, -d.height * 1.2, d.len * 5).applyQuaternion(f.q);
      if (!s.of) s.of = tv.clone(); s.of.lerp(tv, 1 - Math.exp(-dt * 3)); // a chase plane: follows the turn, a beat late
      outP.copy(f.pos).add(s.of);
      fov = 26;
    } else {
      outP.copy(f.pos).add(tv.set(d.span * 0.62 * s.side, d.height * 0.55, -d.len * 0.15).applyQuaternion(f.q));
      look = tv2.copy(f.pos).addScaledVector(f.fwd, -d.len * 0.4);
      fov = 62;
    }
    outP.y = Math.max(outP.y, RJ.world.ground(outP.x, outP.z) + 2.5);
    // a hill or mountain moved between the camera and the jet: cut to a fresh shot after a moment
    cam.blocked = terrainBlocks(outP, f.pos) ? (cam.blocked || 0) + dt : 0;
    const upv = s.type === "tail" || s.type === "wing" ? f.up : WUP;
    outQ.setFromRotationMatrix(LM.lookAt(outP, look, upv));
    return fov;
  }
  /** Boom replay shot: orbits with the jet from the front quarter round to the side, so the cone stays framed. */
  const _ob = V3();
  function orbitShot(f, k, side, outP) {
    const d = f.vis.dims, D = d.len * 2.6 + 14;
    const a = RJ.lerp(0.45, 2.0, k * k * (3 - 2 * k));
    const fh = _ob.copy(f.fwd).setY(0); if (fh.lengthSq() < 1e-4) fh.set(0, 0, -1); fh.normalize();
    outP.copy(f.pos).addScaledVector(fh, Math.cos(a) * D);
    outP.x += -fh.z * side * Math.sin(a) * D; outP.z += fh.x * side * Math.sin(a) * D;
    outP.y += D * RJ.lerp(0.12, 0.3, k);
    outP.y = Math.max(outP.y, RJ.world.ground(outP.x, outP.z) + 4);
    return outP;
  }
  function boomShot(f, outP, outQ) {
    const T = cam.temp;
    orbitShot(f, 1 - T.t / T.dur, T.side, outP);
    outQ.setFromRotationMatrix(LM.lookAt(outP, _ob.copy(f.pos).addScaledVector(f.fwd, -f.vis.dims.len * 0.6), WUP));
    return 46;
  }
  /* Kill cam: the moment your shot lands, cut to a slow-motion side view of the burning wreck tumbling away,
   * drifting round it, then hand back to your own camera. The world runs at ~30% speed for the first part. */
  const _kv = V3(), _kv2 = V3();
  RJ.killCam = function (victim, player) {
    if (RJ.settings.killCam === false || !RJ.settings.autoCam || (cam.temp && cam.temp.kind !== "msl") || !victim || !player || !player.alive) return false;
    if (player.agl < 150 || player.incoming.length || player.state !== "flying") { if (cam.temp && cam.temp.kind === "msl") { cam.temp = null; cam.set(cam.mode, true); } return false; } // never blind you when it's dangerous
    const d = Math.max(victim.vis.dims.len, victim.vis.dims.span), side = Math.random() < 0.5 ? -1 : 1;
    const v = _kv.copy(victim.vel).setY(0); if (v.lengthSq() < 1) v.copy(victim.fwd).setY(0); v.normalize();
    // the camera sits off the victim's flank, a little ahead and above, so the wreck streaks across the frame
    // try the chosen flank, then the other one, then high above: keep the wreck in clear view of the camera
    let off = null;
    for (const [sd, up] of [[side, 0], [-side, 0], [side, 1], [-side, 1]]) {
      const o = V3(-v.z * sd, 0, v.x * sd).multiplyScalar(d * 4 + 60).addScaledVector(v, d * 2 + 20);
      o.y = up ? d * 2 + 40 : d * 0.5 + 6;
      if (!terrainBlocks(_kv2.copy(victim.pos).add(o), victim.pos) && victim.pos.y + o.y > RJ.world.ground(victim.pos.x + o.x, victim.pos.z + o.z) + 4) { off = o; break; }
    }
    if (!off) return false;
    cam.temp = { kind: "kill", t: 2.7, dur: 2.7, victim, off, a: 0, side };
    cam.blend = 1;
    RJ.killSlow = 2.7;
    return true;
  };
  /* Scripted camera (beast intros, act breaks, kill cams): fn(dt, outPos, outQuat, focus, state) places the camera
   * and returns the field of view; it runs until dur runs out or RJ.scriptCam(null) hands back to your own view. */
  RJ.scriptCam = function (fn, dur) {
    if (!fn) { if (cam.temp && cam.temp.kind === "script") { cam.temp = null; cam.set(cam.mode); } return; }
    cam.temp = { kind: "script", t: dur || 1e9, dur: dur || 1e9, fn }; cam.blend = 1;
  };
  /* Missile cam: ride behind your newest missile until it hits or goes dead, slow motion in the last second. */
  const _mv = V3(), _mt = V3();
  RJ.missileCam = function (pl) {
    if (cam.temp && cam.temp.kind === "msl") { cam.temp = null; cam.set(cam.mode, true); RJ.camSlow = 1; return; }
    if (cam.temp) return;
    const ms = RJ.combat.missiles.filter((m) => m.owner === pl);
    if (!ms.length) { RJ.ui.flash("NO MISSILE IN FLIGHT", "Fire one, then press " + RJ.keyLabel(RJ.settings.keys.mslcam), 1); return; }
    const m = ms[ms.length - 1];
    cam.temp = { kind: "msl", msl: m, t: 30, dur: 30, gone: 0, last: m.pos.clone(), dir: m.vel.clone().normalize() };
    cam.blend = 1;
  };
  function missileShot(dt, outP, outQ) {
    const T = cam.temp, m = T.msl, live = RJ.combat.missiles.includes(m);
    RJ.camSlow = 1;
    if (live && !T.hooked) {
      // the motor's glow sprites are sized for watching from afar; from a few metres they fill the lens, so dim them
      // while this camera rides this missile (per draw: the materials may be shared with other missiles)
      T.hooked = true;
      m.mesh.traverse((o) => {
        if (!o.material || o.material.blending !== THREE.AdditiveBlending || !(o.isSprite || o.name === "mglow")) return;
        o.onBeforeRender = function () { if (cam.temp && cam.temp.msl === m) { this.userData.op = this.material.opacity; this.material.opacity *= 0.12; } };
        o.onAfterRender = function () { if (this.userData.op != null) { this.material.opacity = this.userData.op; this.userData.op = null; } };
      });
    }
    if (live) {
      T.last.copy(m.pos);
      if (m.vel.lengthSq() > 1) T.dir.lerp(_mv.copy(m.vel).normalize(), 1 - Math.exp(-dt * 8)).normalize();
      if (m.target && m.target.alive) {
        const d = m.pos.distanceTo(m.target.pos), cl = Math.max(50, m.vel.length() - m.target.vel.dot(T.dir));
        if (d / cl < 1.2) RJ.camSlow = 0.35;
      }
    } else if ((T.gone += dt) > 1.2) { T.t = 0; }
    // a few metres behind and above the motor, looking down the flight path toward the target
    // beside the missile and a touch behind, so the motor plume streams away from the lens instead of filling it
    outP.copy(T.last).addScaledVector(T.dir, -6).add(_mt.set(-T.dir.z * 2.1, 0.9, T.dir.x * 2.1));
    outP.y = Math.max(outP.y, RJ.world.ground(outP.x, outP.z) + 2);
    const look = _mt.copy(T.last).addScaledVector(T.dir, 10);
    if (live && m.target && m.target.alive) look.lerp(m.target.pos, 0.12);
    outQ.setFromRotationMatrix(LM.lookAt(outP, look, WUP));
    return 58;
  }
  function killShot(outP, outQ) {
    const T = cam.temp, f = T.victim, k = 1 - T.t / T.dur;
    T.a = k * 0.9 * T.side; // slow drift round the wreck
    const c = Math.cos(T.a), s = Math.sin(T.a);
    outP.set(f.pos.x + T.off.x * c - T.off.z * s, f.pos.y + T.off.y + k * 8, f.pos.z + T.off.x * s + T.off.z * c);
    outP.y = Math.max(outP.y, RJ.world.ground(outP.x, outP.z) + 4);
    outQ.setFromRotationMatrix(LM.lookAt(outP, f.pos, WUP));
    return RJ.clamp(2 * Math.atan(Math.max(f.vis.dims.len, f.vis.dims.span) * 2.2 / outP.distanceTo(f.pos)) / RJ.DEG, 20, 55);
  }
  const cp = V3(), cq = new THREE.Quaternion();
  cam.update = function (dt, f) {
    let fov = RJ.settings.fov;
    let mode = cam.mode;
    if (f.state === "falling" || f.state === "dead") mode = "death";
    if (cam.temp) { cam.temp.t -= dt; if (cam.temp.t <= 0 || (mode === "death" && cam.temp.kind !== "script")) { cam.temp = null; cam.set(cam.mode); } else mode = cam.temp.kind === "kill" ? "kill" : cam.temp.kind === "msl" ? "msl" : cam.temp.kind === "script" ? "script" : "boom"; }
    if (!LOOK.drag && !(RJ.bfm && RJ.bfm.padlock && mode === "cockpit")) { const k = Math.exp(-dt * 3.5); LOOK.yaw *= k; LOOK.pitch *= k; if (Math.abs(LOOK.yaw) + Math.abs(LOOK.pitch) < 1e-3) LOOK.yaw = LOOK.pitch = 0; }
    const pad = RJ.bfm && RJ.bfm.padlock && f.isPlayer && f.alive && f.target && f.target.alive && !cam.temp;
    if (pad && mode === "cockpit") {
      // padlock in the cockpit: your head swings round to keep the bandit in view (the HUD stays up, like a helmet sight)
      cockpitTarget(f, cp, cq);
      const hd = RJ.bfm.padHead(f, cp), k = 1 - Math.exp(-dt * 9);
      LOOK.yaw += (hd.yaw - LOOK.yaw) * k; LOOK.pitch += (hd.pitch - LOOK.pitch) * k;
    }
    cam.distK = mode === "far" ? 2.2 : 1;
    if (isChase(mode) && pad) {
      chaseTarget(f, dt, cp, cq); // keeps the chase state warm for the hand-back
      RJ.bfm.padChase(f, dt, cp, cq, cam.padIn); cam.padIn = false;
      fov += 4;
    } else if (isChase(mode)) {
      if (mode === "squad" && f.isPlayer) squadTarget(f, dt, cp, cq, fov); else chaseTarget(f, dt, cp, cq);
      if (LOOK.yaw || LOOK.pitch) {
        // swing round the jet: rotate the camera offset about the world vertical, then tilt it, and look back at the jet
        const o = tv.copy(cp).sub(f.pos), r = o.length();
        o.applyAxisAngle(WUP, LOOK.yaw);
        const h = Math.hypot(o.x, o.z), el = RJ.clamp(Math.atan2(o.y, h) - LOOK.pitch, -0.6, 1.3);
        o.set(o.x / (h || 1) * Math.cos(el) * r, Math.sin(el) * r, o.z / (h || 1) * Math.cos(el) * r);
        cp.copy(f.pos).add(o);
        cq.setFromRotationMatrix(LM.lookAt(cp, f.pos, WUP));
      }
      fov += RJ.clamp((f.mach - 0.6) * 6, 0, 10) + 5 * RJ.smooth(140, 340, f.speed) * (1 - RJ.smooth(40, 450, f.agl)) + f.abLevel * 5 + (f.isPlayer ? RJ.camFx.fov : 0);
    } else if (mode === "cockpit") {
      cockpitTarget(f, cp, cq);
      if (LOOK.yaw || LOOK.pitch) cq.multiply(tq.setFromEuler(EU.set(LOOK.pitch, LOOK.yaw, 0, "YXZ"))); // head turn
      fov += 4 + f.abLevel * 4 + (f.isPlayer ? RJ.camFx.fov * 0.6 : 0);
    } else if (mode === "cinematic") {
      fov = cinematicTarget(f, dt, cp, cq);
    } else if (mode === "boom") {
      fov = boomShot(f, cp, cq);
    } else if (mode === "kill") {
      fov = killShot(cp, cq);
    } else if (mode === "script") {
      fov = cam.temp.fn(dt, cp, cq, f, cam.temp) || 50;
    } else if (mode === "msl") {
      fov = missileShot(dt, cp, cq);
    } else {
      cam.deathA = (cam.deathA || 0) + dt * 0.3;
      const r = 70 + f.radius * 3;
      cp.copy(f.pos).add(tv.set(Math.cos(cam.deathA) * r, 30 + r * 0.3, Math.sin(cam.deathA) * r));
      cp.y = Math.max(cp.y, RJ.world.ground(cp.x, cp.z) + 10);
      cq.setFromRotationMatrix(LM.lookAt(cp, f.pos, WUP));
    }
    if (cam.blend < 1) {
      cam.blend = Math.min(1, cam.blend + dt / 0.34);
      cam.fromP.addScaledVector(f.vel, dt); // the old viewpoint keeps flying along, so the change glides instead of being left behind
      const e = cam.blend * cam.blend * (3 - 2 * cam.blend);
      camera.position.copy(cam.fromP).lerp(cp, e);
      camera.quaternion.copy(cam.fromQ).slerp(cq, e);
    } else { camera.position.copy(cp); camera.quaternion.copy(cq); }
    const gy = RJ.world.ground(camera.position.x, camera.position.z) + 1.5;
    if (camera.position.y < gy) camera.position.y = gy;
    // shake: kicks (boom, blasts, hits) + continuous (afterburner, guns, G, transonic buffet, low-level turbulence)
    if (RJ.settings.shake && f.alive) {
      let s = cam.shake + cam.base + (f.isPlayer ? RJ.camFx.shake + (f.mnvShake || 0) : 0) + (RJ.cannon ? RJ.cannon.shake * 0.6 : 0) + f.abLevel * 0.05 + (f.firing ? 0.12 : 0) + Math.max(0, Math.abs(f.g) - 5) * 0.02;
      if (mode === "cinematic" || mode === "boom") s *= 0.25;
      if (s > 0.001) {
        const k = s * (mode === "cockpit" ? 0.0045 : 0.008);
        camera.quaternion.multiply(tq.setFromEuler(EU.set(RJ.rand(-k, k), RJ.rand(-k, k), RJ.rand(-k, k) * 0.5)));
      }
    }
    cam.shake = Math.max(0, cam.shake - dt * 1.4);
    cam.punch = Math.max(0, cam.punch - dt * 9);
    cam.fov = RJ.damp(cam.fov, fov, mode === "cinematic" ? 3 : 4, dt);
    camera.fov = cam.fov + cam.punch; camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const inPit = mode === "cockpit" && cam.blend > 0.6;
    if (cam.hidden && cam.hidden !== f) { cam.hidden.mesh.visible = cam.hidden.state !== "dead"; cam.hidden = null; }
    if (inPit) { f.mesh.visible = false; cam.hidden = f; } else if (cam.hidden === f) { f.mesh.visible = f.state !== "dead"; cam.hidden = null; }
    return mode;
  };

  /* ======================= COCKPIT OVERLAY ======================= */
  const CP = { scene: null, cam: null, pit: null, owner: null, light: null };
  function initCockpit() {
    CP.scene = new THREE.Scene();
    CP.cam = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.02, 10);
    CP.amb = new THREE.HemisphereLight(0x9fb0c8, 0x202020, 0.6);
    CP.light = new THREE.DirectionalLight(0xffffff, 1);
    CP.scene.add(CP.amb, CP.light);
  }
  function cockpitOverlay(pl, dt) {
    if (CP.owner !== pl) {
      if (CP.pit) CP.scene.remove(CP.pit.group);
      CP.pit = RJ.buildCockpit(pl.id); CP.scene.add(CP.pit.group); CP.owner = pl;
    }
    CP.pit.update(pl, dt);
    CP.cam.fov = camera.fov; CP.cam.updateProjectionMatrix();
    CP.cam.quaternion.setFromEuler(new THREE.Euler(LOOK.pitch, LOOK.yaw, 0, "YXZ")); CP.cam.updateMatrixWorld(); // free look turns your head inside the cockpit too
    const W = RJ.world;
    CP.light.position.copy(W.sunDir).applyQuaternion(tq.copy(camera.quaternion).invert()).multiplyScalar(5);
    CP.light.color.copy(W.sun.color); CP.light.intensity = (W.sunIntensity || 1) * 0.9;
    CP.amb.intensity = 0.6 + (W.hemiIntensity || 0.5) * 0.5;
    return [{ scene: CP.scene, camera: CP.cam }];
  }

  /* ======================= BOOM REPLAY (picture in picture) ======================= */
  const PIP = { t: 0, dur: 3.4, side: 1, cam: new THREE.PerspectiveCamera(46, 16 / 9, 0.5, 30000), target: null };
  PIP.cam.layers.enable(1); PIP.cam.layers.enable(RJ.LATE); PIP.cam.layers.enable(2);
  function startReplay(ac, center) {
    const mode = RJ.settings.boomCam;
    if (mode === "off") return;
    const side = Math.random() < 0.5 ? -1 : 1;
    if (mode === "full" && RJ.settings.autoCam) { cam.temp = { t: 2.8, dur: 2.8, side }; cam.blend = 1; return; }
    PIP.t = PIP.dur = 3.4; PIP.side = side; PIP.target = ac;
  }
  /** A scripted inset shot (e.g. the Grand Cannon firing): fn(camera, progress 0..1) places the camera. */
  RJ.pipShot = function (fn, dur) {
    if (RJ.settings.boomCam === "off" || (PIP.t > 0.5 && PIP.target)) return false;
    PIP.t = PIP.dur = dur; PIP.shot = fn; PIP.target = null; return true;
  };
  function renderPip(dt) {
    const el = $("pip");
    if (PIP.t <= 0 || (!PIP.target && !PIP.shot)) { PIP.shot = null; if (!el.hidden) el.hidden = true; return; }
    PIP.t -= dt;
    const W = innerWidth, H = innerHeight;
    const w = Math.round(Math.min(380, W * 0.34)), h = Math.round(w * 9 / 16);
    const x = W - w - 16, top = 74;
    el.hidden = false;
    el.style.left = x + "px"; el.style.top = top + "px"; el.style.width = w + "px"; el.style.height = h + "px";
    el.style.opacity = RJ.clamp(PIP.t / 0.4, 0, 1);
    const f = PIP.target;
    if (f) {
      orbitShot(f, 1 - PIP.t / PIP.dur, PIP.side, PIP.cam.position);
      PIP.cam.lookAt(_ob.copy(f.pos).addScaledVector(f.fwd, -f.vis.dims.len * 0.6));
    } else PIP.shot(PIP.cam, 1 - PIP.t / PIP.dur);
    PIP.cam.fov = 46;
    PIP.cam.aspect = w / h; PIP.cam.far = camera.far; PIP.cam.updateProjectionMatrix();
    const hidden = f && !f.mesh.visible;
    if (hidden) f.mesh.visible = true;
    renderer.setRenderTarget(null);
    renderer.setViewport(x, H - top - h, w, h); renderer.setScissor(x, H - top - h, w, h);
    renderer.setScissorTest(true);
    renderer.render(scene, PIP.cam);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, W, H);
    if (hidden) f.mesh.visible = false;
  }

  /* ======================= POST INPUTS ======================= */
  function postInputs(pl, focus, camMode, dt) {
    const P = RJ.post.fx;
    const tanH = Math.tan((camera.fov * RJ.DEG) / 2);
    // radial speed blur, strongest flying fast and low
    const sp = RJ.clamp((focus.speed - 260) / 700, 0, 1);
    const low = 1 - RJ.smooth(30, 450, focus.agl);
    let motion = (isChase(camMode) || camMode === "cockpit") && focus.state === "flying" ? sp * (0.012 + 0.022 * low) : 0;
    if (focus.spec.x99 && focus.state === "flying") motion += RJ.smooth(400, 1100, focus.speed) * 0.01 + (focus.x99Hyper || 0) * 0.03;
    if (focus.spec.flight.model === "space" && focus.state === "flying") motion += RJ.smooth(800, 2300, focus.speed) * 0.012 + (focus.hyperK || 0) * 0.05;
    P.motion = RJ.damp(P.motion, motion, 3, dt);
    // roll blur: how far the view turned about its own axis this frame (only past a fast roll, so normal flying stays crisp)
    const pq = postInputs._q || (postInputs._q = camera.quaternion.clone());
    const dq = tq.copy(pq).invert().multiply(camera.quaternion);
    let rr = 2 * Math.atan2(dq.z, dq.w); if (dq.w < 0) rr = 2 * Math.atan2(-dq.z, -dq.w);
    pq.copy(camera.quaternion);
    const rRate = dt > 0 ? rr / dt : 0; // rad/s
    const rollK = (isChase(camMode) || camMode === "cockpit") && focus.state === "flying" ? RJ.clamp((Math.abs(rRate) - 1.2) / 3, 0, 1) : 0;
    P.roll = RJ.damp(P.roll || 0, RJ.clamp(rr * 0.7, -0.05, 0.05) * rollK, 12, dt); P.rollT = performance.now();
    const ahead = tv.copy(focus.pos).addScaledVector(focus.vel, 3).project(camera);
    P.motionCenter = [RJ.clamp((ahead.x + 1) / 2, 0.2, 0.8), RJ.clamp((ahead.y + 1) / 2, 0.2, 0.8)];
    // heat haze behind the nozzles
    P.heat = [];
    if (camMode !== "cockpit" && focus.state === "flying" && focus.mesh.visible) {
      for (const f of focus.vis.flames) {
        if (P.heat.length >= 6 || (f.small && focus.spec.flight.model !== "space")) continue;
        const wp = focus.mesh.localToWorld(tv.copy(f.flame.position).add(tv2.set(0, 0, f.r * 3.5)));
        const dist = wp.distanceTo(camera.position);
        const s = tv2.copy(wp).project(camera);
        if (s.z > 1 || Math.abs(s.x) > 1.2 || Math.abs(s.y) > 1.2) continue;
        const rad = (f.r * 3 / dist) / (2 * tanH);
        const k = ((focus.spool == null ? focus.throttle : focus.spool) * 0.45 + focus.abLevel * (1.1 + (1 - RJ.atmo(focus.pos.y).delta) * 0.4) + (focus.hyperK || 0) * 1.5) * RJ.clamp(130 / dist, 0, 1);
        if (k > 0.02) {
          P.heat.push([(s.x + 1) / 2, (s.y + 1) / 2, Math.max(rad, 0.01), k]);
          // a second, wider patch further back: the hot plume keeps shimmering for several metres behind the jet
          if (P.heat.length < 6 && !f.small) {
            const wp2 = focus.mesh.localToWorld(tv.copy(f.flame.position).add(tv2.set(0, 0, f.r * 11))), s2 = tv2.copy(wp2).project(camera);
            if (s2.z < 1 && Math.abs(s2.x) < 1.2 && Math.abs(s2.y) < 1.2) P.heat.push([(s2.x + 1) / 2, (s2.y + 1) / 2, Math.max(rad * 1.9, 0.014), k * 0.6]);
          }
        }
      }
    }
    // rocket motors close to the camera shimmer the air behind them too
    for (const m of RJ.combat.missiles) {
      if (P.heat.length >= 4 || !m.lit || m.t > m.burn) continue;
      const dist = m.pos.distanceTo(camera.position);
      if (dist > 350) continue;
      const wp = tv.copy(m.vel).normalize().multiplyScalar(-4).add(m.pos), s = tv2.copy(wp).project(camera);
      if (s.z > 1 || Math.abs(s.x) > 1.1 || Math.abs(s.y) > 1.1) continue;
      P.heat.push([(s.x + 1) / 2, (s.y + 1) / 2, Math.max((2.5 / dist) / (2 * tanH), 0.008), RJ.clamp(60 / dist, 0.1, 0.9)]);
    }
    // sun on screen for shafts and lens flare (fades near the frame edge and when the sun is low or gone)
    const W = RJ.world, sd = W.sunDir;
    P.sun = null;
    if (W.sunElev > -2 && !W.underwater && RJ.settings.quality !== "low") {
      const sp = tv.copy(camera.position).addScaledVector(sd, 10000).project(camera);
      const inFront = tv2.copy(sd).dot(tv.set(0, 0, -1).applyQuaternion(camera.quaternion)) > 0;
      if (inFront && Math.abs(sp.x) < 1.4 && Math.abs(sp.y) < 1.4) {
        const edge = 1 - RJ.smooth(0.9, 1.4, Math.max(Math.abs(sp.x), Math.abs(sp.y)));
        const c = W.sun.color, k = RJ.smooth(-2, 6, W.sunElev) * (1 - (W.inCloud || 0)) * edge;
        const wx = W.WEATHER[W.env.weather] || {};
        P.sun = [(sp.x + 1) / 2, (sp.y + 1) / 2, k, c.r, c.g, c.b, 0.55 * (1 - (wx.dark || 0)), camMode === "cockpit" ? 0.6 : 1.0];
      }
    }
    if (RJ.cannon) RJ.cannon.screenFx(P, camera);
    RJ.sonic.screenHeat(P, camera, focus);
    P.shocks = RJ.sonic.screenShocks(camera);
    P.flash = Math.max(0, P.flash - dt * 2.2);
    P.chroma = RJ.damp(P.chroma, 0, 4, dt);
    // depth of field only for the cinematic and replay cameras
    if (camMode === "cinematic" || camMode === "boom" || camMode === "kill") { const dd = camera.position.distanceTo(focus.pos); P.dof = [dd, Math.max(30, dd * 0.7), 0.85]; }
    else if (camMode === "script" && cam.temp && cam.temp.focusD) { const dd = cam.temp.focusD; P.dof = [dd, Math.max(60, dd * 0.6), 0.7]; }
    else P.dof = null;
  }

  /* ======================= HANGAR VIEW ======================= */
  /* The jet picker's 3D view. The room around the jet is one of ten scenes from hangars.js, rebuilt when you pick
   * another hangar or when a much bigger or smaller jet needs a different size of room. */
  const HV = { scene: null, cam: null, model: null, id: null, size: 20, set: null, t: 0, slide: 0, slideDir: 0 };
  RJ.hangarView = HV;
  HV.init = function () {
    HV.scene = new THREE.Scene();
    HV.scene.background = new THREE.Color(0x0b1016);
    HV.scene.fog = new THREE.Fog(0x0b1016, 160, 520);
    HV.cam = new THREE.PerspectiveCamera(32, 1, 0.5, 14000); HV.cam.layers.enable(RJ.LATE);
    HV.hemi = new THREE.HemisphereLight(0xbfd6ff, 0x1a1c20, 0.35); HV.scene.add(HV.hemi);
    HV.key = new THREE.DirectionalLight(0xffe7cf, 1.6); HV.key.position.set(40, 70, 30);
    HV.key.castShadow = true; HV.key.shadow.mapSize.set(2048, 2048); HV.key.shadow.bias = -0.0004;
    const sc = HV.key.shadow.camera; sc.left = sc.bottom = -45; sc.right = sc.top = 45; sc.near = 1; sc.far = 600;
    HV.scene.add(HV.key, HV.key.target);
    HV.rim = new THREE.DirectionalLight(0x8ab8ff, 0.9); HV.rim.position.set(-50, 30, -60); HV.scene.add(HV.rim);
  };
  /** Build (or rebuild) the room. Its own lighting, fog, grade and a reflection map rendered from the room itself. */
  HV.setHangar = function (id, keepJet) {
    const Hs = RJ.hangars; if (!Hs) return;
    id = id || RJ.settings.hangar || "airbase";
    if (HV.set) Hs.dispose(HV.set);
    const set = HV.set = Hs.build(id, HV.size);
    HV.scene.background = new THREE.Color(set.bg);
    HV.scene.fog = new THREE.Fog(set.fog[0], set.fog[1], set.fog[2]);
    HV.cam.fov = set.fov || 32; HV.hero();
    HV.hemi.color.set(set.hemi[0]); HV.hemi.groundColor.set(set.hemi[1]); if (set.studio) set.hemi[2] *= 0.75; HV.hemi.intensity = set.hemi[2]; /* the reflection studio already lights the shaded side */
    HV.key.color.set(set.key[0]); HV.key.intensity = set.key[1]; HV.key.position.set(...set.key[2]);
    HV.rim.color.set(set.rim[0]); HV.rim.intensity = set.rim[1]; HV.rim.position.set(...set.rim[2]);
    try { // reflections: a small, bounded studio built from the hangar's colours (rendering the room itself could overflow to NaN on some GPUs and black out the whole view)
      const tmp = new THREE.Scene(), bg = new THREE.Color(set.bg), sk = set.envSky ? new THREE.Color(set.envSky) : new THREE.Color(set.hemi[0]).multiplyScalar(Math.min(1.4, set.hemi[2] * 1.3)), gd = set.envGnd ? new THREE.Color(set.envGnd) : new THREE.Color(set.hemi[1]).multiplyScalar(0.6); if (set.envHor) bg.set(set.envHor);
      const geo = new THREE.SphereGeometry(50, 32, 16), pos = geo.attributes.position, cols = [], c = new THREE.Color();
      for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50; if (y > 0) c.copy(bg).lerp(sk, Math.min(1, y * 1.6)); else c.copy(bg).lerp(gd, Math.min(1, -y * 2)); cols.push(c.r, c.g, c.b); }
      geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
      tmp.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.BackSide, vertexColors: true, fog: false, toneMapped: false })));
      const panel = (col, k, p, w) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(Math.min(2.5, k)), side: THREE.DoubleSide, fog: false, toneMapped: false })); m.position.set(...p).normalize().multiplyScalar(42); m.lookAt(0, 0, 0); tmp.add(m); };
      if (set.studio) { // softboxes placed for this hangar: [colour, strength, turn, height angle, width, length]
        for (const [c2, k, az, el, w, l] of set.studio) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color: new THREE.Color(c2).multiplyScalar(Math.min(3, k)), side: THREE.DoubleSide, fog: false, toneMapped: false })); m.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(42); m.lookAt(0, 0, 0); tmp.add(m); }
        // a long light strip down each side and a pale floor line: metals get something to mirror, dark jets keep an outline all the way round
        const soft = new THREE.Color(set.key[0]).lerp(new THREE.Color(0xffffff), 0.5), strip = (az, el, w, l, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ color: soft.clone().multiplyScalar(k), side: THREE.DoubleSide, fog: false, toneMapped: false })); m.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(40); m.lookAt(0, 0, 0); tmp.add(m); }, fl = set.fill == null ? 1 : set.fill;
        if (fl) { strip(Math.PI / 2, 0.42, 72, 9, 2.6 * fl); strip(-Math.PI / 2, 0.42, 72, 9, 2.6 * fl); strip(Math.PI / 2, -0.16, 64, 5, 0.8 * fl); strip(-Math.PI / 2, -0.16, 64, 5, 0.8 * fl); strip(Math.PI, 0.3, 26, 7, 1.8 * fl); }
      } else { panel(set.key[0], set.key[1] * 1.2, set.key[2], 30); panel(set.rim[0], set.rim[1] * 1.5, set.rim[2], 18); }
      const pm = new THREE.PMREMGenerator(renderer);
      if (HV.envRT) HV.envRT.dispose(); // the target, not only its texture: otherwise every change of hangar leaves one behind
      HV.envRT = pm.fromScene(tmp, 0.04, 0.1, 100); HV.env = HV.envRT.texture; HV.scene.environment = HV.env; pm.dispose();
      tmp.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    } catch (e) { console.warn("hangar env", e); }
    HV.scene.add(set.g);
    if (!keepJet && HV.id) HV.setAircraft(HV.id, true);
  };
  HV.envBad = function (tex) {
    try {
      if (!HV.probe) { const q = new THREE.Scene(), m = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 1 })); q.add(m);
        HV.probe = { q, m, cam: new THREE.PerspectiveCamera(60, 1, 0.1, 10), rt: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }) }; HV.probe.cam.position.z = 3; }
      const P = HV.probe, prev = renderer.getRenderTarget(); P.m.material.envMap = tex; P.m.material.needsUpdate = true;
      renderer.setRenderTarget(P.rt); renderer.render(P.q, P.cam); const px = new Uint16Array(64); renderer.readRenderTargetPixels(P.rt, 0, 0, 4, 4, px); renderer.setRenderTarget(prev);
      for (let i = 0; i < 64; i++) if ((px[i] & 0x7c00) === 0x7c00) return true;   // half-float NaN / Inf
      return false;
    } catch (e) { return false; }
  };
  /** the opening shot: each hangar has its own best angle; the slow turn starts after a moment */
  HV.hero = function () { const v = (HV.set || {}).view, h = RJ.ui.hangar; if (!v || !h) return; h.yaw = v[0]; h.pitch = v[1]; h.dist = v[2] || 1; HV.hold = 4; };
  /** polished floors: the jet's mirror image under a semi-transparent floor (skipped on phones / Low) */
  HV.reflect = function () {
    if (HV.mirror) { HV.scene.remove(HV.mirror); HV.mirror = null; }
    HV.parts = 0; HV.model.traverse((o) => { if (o.isMesh && o.visible) HV.parts++; });
    if (!(HV.set || {}).mirror || RJ.hangars.lite()) return;
    HV.mirror = HV.model.clone(); HV.mirror.scale.y = -1; HV.mirror.position.y = -HV.model.position.y;
    HV.mirror.traverse((o) => { o.castShadow = false; });
    HV.scene.add(HV.mirror);
  };
  /** set the detailed model down on its wheels: some hang above the game's own legs, two bring their own wheels */
  HV.seat = function () {
    const g = HV.model, L = (g.userData.gear || {}).legs || [], d = g.userData.dims; if (!L.length || g.userData.rjSeat === HV.parts || (HV.set || {}).flying) return; g.userData.rjSeat = HV.parts;
    const own = HV.id === "sr71" || HV.id === "b52", legs = L.map((l) => l.grp), body = new THREE.Box3(), top = new THREE.Box3(), bb = new THREE.Box3(), y0 = d.gearH;
    g.position.y = 0; g.updateMatrixWorld(true);
    (function walk(o, inLeg) { if (!o.visible) return; inLeg = inLeg || legs.includes(o); if (o.isMesh && !o.isInstancedMesh && !o.material.transparent) { bb.setFromObject(o, true); if (isFinite(bb.min.y)) (inLeg ? top : body).union(bb); } for (const c of o.children) walk(c, inLeg); })(g, false);
    if (own && isFinite(body.min.y) && HV.parts !== HV.parts0) { for (const l of legs) l.visible = false; g.position.y = -body.min.y; }
    else { const gap = body.min.y - top.max.y + 0.12; if (gap > 0.12 && gap < 2) { for (const l of legs) l.position.y += gap; g.position.y = y0 - gap; } else g.position.y = y0; }
    g.updateMatrixWorld(true);
  };
  /** the detailed model arrives a moment after its stand-in: renew the mirror image and the contact shadow then */
  HV.checkParts = function () {
    let n = 0; HV.model.traverse((o) => { if (o.isMesh && o.visible) n++; }); if (n === HV.parts) return;
    HV.parts = n; HV.seat();
    if (HV.set && HV.set.flying && RJ.setGear) RJ.setGear(HV.model, 0);
    HV.reflect(); HV.model.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); const d = HV.model.userData.dims;
    if (HV.blobReal && !HV.set.flying) try { RJ.hangars.kitb.contact(HV.model, d.span * 1.35 + 3, d.len * 1.3 + 3, HV.blob); } catch (e) { console.warn("hangar contact shadow", e); }
  };
  HV.setAircraft = function (id, fromHangar) {
    if (!fromHangar && performance.now() - (HV.seen || 0) > 700) HV.hero();
    HV.endReveal();
    if (HV.model) { HV.scene.remove(HV.model); HV.model.traverse((o) => { if (o.geometry && o.geometry.type !== "ConeGeometry") o.geometry.dispose(); }); }
    if (HV.mirror) { HV.scene.remove(HV.mirror); HV.mirror = null; }
    const prevId = HV.id; HV.id = id;
    if (RJ.weapons) RJ.weapons.next(id);
    HV.model = RJ.buildAircraft(id, (RJ.settings.paint || {})[id] || null);
    if (RJ.custom) RJ.custom.apply(HV.model, id);
    if (RJ.lighting) RJ.lighting.untrack(HV.model.userData.materials); // the showroom keeps its own environment
    const d = HV.model.userData.dims;
    HV.size = Math.max(d.len, d.span);
    { const b = (HV.model.userData.materials || {}).body, c = b && b.color; HV.scene.environmentIntensity = c && c.r + c.g + c.b < 0.12 ? 1.9 : 1; } // black jets: stronger reflections, so their shape still reads
    // a jet that needs a different size of room (or the first jet): build the room around it
    if (!fromHangar && RJ.hangars && (!HV.set || RJ.hangars.roomR(HV.size) !== HV.set.R)) HV.setHangar((HV.set && HV.set.id) || RJ.settings.hangar, true);
    const set = HV.set || {};
    HV.model.position.set(0, d.gearH || d.height * 0.5 + 1.8, 0);
    HV.model.userData.flames.forEach((f) => { f.flame.visible = !!set.flying; f.glow.material.opacity = set.flying ? 0.9 : 0.25; if (f.halo) f.halo.visible = !!set.flying; if (f.core) f.core.visible = false; });
    if (set.flying) { if (RJ.setGear) RJ.setGear(HV.model, 0); HV.model.position.y = 0; }
    HV.model.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = true; } if (o.name === "rjAcLights" || o.name === "rjLandingBeam") o.visible = false; });
    const sc = HV.key.shadow.camera, half = HV.size * 0.75 + 6;
    sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix();
    const kd = HV.key.position.clone().normalize().multiplyScalar(half * 4); HV.key.position.copy(kd); HV.key.target.position.set(0, 0, 0);
    HV.scene.add(HV.model);
    HV.reflect(); HV.parts0 = HV.parts;
    // soft contact shadow under the airframe so it sits on the floor even where the shadow map is coarse
    if (!HV.blob) {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, "rgba(0,0,0,0.75)"); gr.addColorStop(0.55, "rgba(0,0,0,0.35)"); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
      HV.blob = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      HV.blob.rotation.x = -Math.PI / 2; HV.blob.position.y = 0.05; HV.blob.renderOrder = 1;
    }
    if (RJ.hangars.kitb && !set.flying) { try { RJ.hangars.kitb.contact(HV.model, d.span * 1.35 + 3, d.len * 1.3 + 3, HV.blob); HV.blobReal = true; } catch (e) { console.warn("hangar contact shadow", e); } }
    HV.scene.add(HV.blob); HV.blob.visible = !set.flying; if (set.onJet) set.onJet();
    if (!HV.blobReal) HV.blob.scale.set(d.span * 1.15, d.len * 1.1, 1); HV.blob.material.opacity = set.contact == null ? 1 : set.contact;
    if (RJ.hangars) RJ.hangars.jetInfo(id);
    HV.startReveal();
  };
  /* ---- jet reveals: every time a jet appears, it arrives in the way its hangar would do it ----
     lights (floodlight banks slam on) · elevator (rises on the carrier's deck lift) · doors (blast doors open, jet pushed in)
     holo (materialises out of a scan) · drop (falls in from above and rolls level) · taxi (rolls forward into its spot) */
  const RVDUR = { lights: 2.4, elevator: 3, doors: 3.6, holo: 2.6, drop: 2.2, taxi: 2.4 };
  const hsfx = (f, ...a) => { if (RJ.hangars && RJ.hangars.sfx) RJ.hangars.sfx[f](...a); };
  HV.startReveal = function () {
    HV.endReveal();
    const set = HV.set || {}, m = HV.model; if (!m) return;
    const kind = set.reveal || "taxi", d = m.userData.dims;
    const rv = HV.rv = { kind, k: 0, dur: RVDUR[kind] || 2.4, base: m.position.clone(), step: -1, mats: [] };
    if (HV.mirror) HV.mirror.visible = false;
    if (kind === "elevator") {
      if (!HV.lift) { HV.lift = new THREE.Mesh(new THREE.BoxGeometry(1, 0.5, 1), new THREE.MeshStandardMaterial({ color: 0x4a4e54, metalness: 0.5, roughness: 0.6 })); HV.lift.receiveShadow = true; }
      HV.lift.scale.set(d.span * 1.1 + 2, 1, d.len * 1.1 + 2); HV.scene.add(HV.lift); HV.lift.visible = true;
      if (!HV.shaft) { HV.shaft = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x050607 })); HV.shaft.rotation.x = -Math.PI / 2; HV.shaft.position.y = 0.03; }
      HV.shaft.scale.set(d.span * 1.1 + 2, d.len * 1.1 + 2, 1); HV.scene.add(HV.shaft); HV.shaft.visible = true;
      for (let i = 0; i < 3; i++) setTimeout(() => hsfx("blip", 900, 700, 0.3, 0.04, "square", 1000), i * 450);
      hsfx("swell", 140, 3, 0.25);
    } else if (kind === "doors") { hsfx("swell", 85, 3.2, 0.35); hsfx("blip", 55, 40, 3, 0.06, "sawtooth", 140); }
    else if (kind === "holo") {
      renderer.localClippingEnabled = true;
      rv.clipA = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); rv.clipB = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      m.traverse((o) => { if (o.material && !rv.mats.includes(o.material)) rv.mats.push(o.material); });
      for (const mt of rv.mats) { mt.userData.rvClip = mt.clippingPlanes; mt.clippingPlanes = [rv.clipA]; mt.needsUpdate = true; }
      const wm = new THREE.MeshBasicMaterial({ color: 0x48e8ff, wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, clippingPlanes: [rv.clipB] });
      rv.wire = m.clone(); rv.wire.traverse((o) => { if (o.isMesh) { if (o.material.transparent || o.material.type === "ShaderMaterial") o.visible = false; o.material = wm; o.castShadow = false; } else if (o.isPoints || o.isSprite) o.visible = false; });
      rv.ring = new THREE.Mesh(new THREE.TorusGeometry(HV.size * 0.62, 0.12, 6, 64), new THREE.MeshBasicMaterial({ color: 0x9ff6ff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
      rv.ring.rotation.x = Math.PI / 2; HV.scene.add(rv.wire, rv.ring);
      hsfx("blip", 300, 1800, 2.4, 0.04, "sine"); hsfx("swell", 2600, 2.4, 0.03, 3);
    } else if (kind === "drop") hsfx("swell", 420, 2.5, 0.3, 1);
    else if (kind === "taxi") { hsfx("swell", 260, 2.6, 0.18); hsfx("blip", 140, 180, 2.4, 0.02, "sawtooth", 300); }
    HV.applyReveal(0);
  };
  HV.applyReveal = function (dt) {
    const rv = HV.rv, m = HV.model, set = HV.set || {}; if (!rv || !m) return;
    rv.k = Math.min(1, rv.k + dt / rv.dur);
    const k = rv.k, e = 1 - Math.pow(1 - k, 3), b = rv.base, d = m.userData.dims;
    switch (rv.kind) {
      case "lights": {
        const st = k < 0.14 ? 0 : k < 0.36 ? 1 : k < 0.58 ? 2 : 3;
        if (st !== rv.step) { rv.step = st; if (st > 0) hsfx("blip", 75, 45, 0.35, 0.18, "square", 160); }
        HV.revealK = [0.03, 0.3, 0.62, 1][st]; break;
      }
      case "elevator": {
        const depth = (d.height || 5) * 2 + 4; m.position.y = b.y - depth * (1 - e);
        HV.lift.position.set(0, m.position.y - b.y - 0.26, 0); HV.shaft.visible = e < 0.97; break;
      }
      case "doors": {
        if (set.revealFx) set.revealFx(k);
        const zs = (set.doorZ || -1) * ((set.R || 40) * 1.25 + HV.size * 0.7), u = Math.min(1, Math.max(0, (k - 0.15) / 0.62));
        m.position.z = zs * (1 - u * u * (3 - 2 * u));
        if (k > 0.97 && !rv.slam) { rv.slam = true; hsfx("blip", 60, 35, 0.6, 0.2, "square", 120); }
        break;
      }
      case "holo": {
        const h = -0.5 + (b.y + (d.height || 5) + 2) * k * k * (3 - 2 * k);
        rv.clipA.constant = h; rv.clipB.constant = -h; rv.ring.position.y = h; rv.ring.material.opacity = 0.9 * (1 - k * k); break;
      }
      case "drop": m.position.y += HV.size * 1.5 * (1 - e) * (1 - e); m.rotation.z += (1 - e) * Math.PI * 2; break;
      case "taxi": { const dd = HV.size * 1.8 * (1 - e), ry = m.rotation.y; m.position.x = rv.base.x + Math.sin(ry) * dd; m.position.z = rv.base.z + Math.cos(ry) * dd; break; } // rolls forward along its own nose
    }
    if (k >= 1) HV.endReveal();
  };
  HV.endReveal = function () {
    const rv = HV.rv; if (!rv) return; HV.rv = null; HV.revealK = 1;
    const m = HV.model, set = HV.set || {};
    if (m && rv.kind !== "drop") m.position.copy(rv.base);
    for (const mt of rv.mats) { mt.clippingPlanes = mt.userData.rvClip || null; delete mt.userData.rvClip; mt.needsUpdate = true; }
    if (rv.wire) { HV.scene.remove(rv.wire); rv.wire.traverse((o) => { if (o.isMesh && o.material && o.material.wireframe) o.material.dispose(); }); }
    if (rv.ring) { HV.scene.remove(rv.ring); rv.ring.geometry.dispose(); rv.ring.material.dispose(); }
    if (HV.lift) HV.lift.visible = false; if (HV.shaft) HV.shaft.visible = false;
    if (rv.kind === "doors" && set.revealFx) set.revealFx(1);
    if (HV.mirror) HV.mirror.visible = true;
  };
  /** arrows / keys: next or previous jet, sliding in from that side */
  HV.step = function (dir) { HV.slideDir = dir; };
  HV.render = function (dt) {
    const h = RJ.ui.hangar, set = HV.set || {};
    HV.t += dt;
    HV.seen = performance.now(); HV.hold = Math.max(0, (HV.hold || 0) - dt); if (h.auto) h.yaw += dt * 0.16 * (1 - Math.min(1, HV.hold));
    if (set.update) set.update(dt);
    if (RJ.hangars) { RJ.hangars.ambient(set.amb || null); RJ.hangars.tickAudio(dt); }
    if (HV.model) {
      for (const p of HV.model.userData.props) p.hub.rotation.z += dt * (set.flying ? 40 : 2);
      HV.dir = null;
      if (set.flying && set.drive && !HV.rv) {   // in-flight showcase: manoeuvres + a camera director until you drag the view
        const moved = (!h.auto && h.yaw !== HV._ly) || h.pitch !== HV._lp || h.dist !== HV._ld;
        HV._ut = moved && HV._ly != null ? 6 : Math.max(0, (HV._ut || 0) - dt); HV._ly = h.yaw; HV._lp = h.pitch; HV._ld = h.dist;
        HV.dir = set.drive(dt, HV.model, HV._ut > 0);
      } else if (set.flying) { HV.model.position.y = Math.sin(HV.t * 0.6) * 0.5; HV.model.rotation.z = Math.sin(HV.t * 0.37) * 0.07; HV.model.rotation.x = Math.sin(HV.t * 0.29) * 0.02; }
      if (!HV.rv && HV.t > (HV.nextCheck || 0)) { HV.nextCheck = HV.t + 0.5; HV.checkParts(); }
      HV.applyReveal(dt);
    }
    if (set.hemi) {   // room lights: the reveal's light banks x the hangar's own events (alarms, storms, lightning)
      const lf = set.lfx || { k: 1, flash: 0, fog: 1 }, rk = HV.revealK == null ? 1 : HV.revealK;
      HV.hemi.intensity = set.hemi[2] * lf.k * rk + lf.flash * 0.6; HV.key.intensity = set.key[1] * lf.k * rk + lf.flash; HV.rim.intensity = set.rim[1] * rk;
      if (set.bakeK) set.bakeK(lf.k * rk, lf.flash * 0.5);
      if (HV.scene.fog && set.fog) { HV.scene.fog.near = set.fog[1] * lf.fog; HV.scene.fog.far = set.fog[2] * lf.fog; }
    }
    // frame the jet inside the viewer panel (the camera renders the whole screen with a view offset, so the panel
    // only sees part of the field of view): fit both the panel's height and width, then apply the user's zoom
    const vr = $("hg-view").getBoundingClientRect(), fr = HV.cam.fov * Math.PI / 360;
    const fh = Math.max(0.15, vr.height / innerHeight), fw = Math.max(0.15, vr.width / innerWidth);
    const fitV = (HV.size * 0.36) / Math.tan(fr * fh), fitH = (HV.size * 0.52) / Math.tan(Math.atan(Math.tan(fr) * HV.cam.aspect) * fw);
    let r = Math.max(fitV, fitH, HV.size * 0.9) * h.dist + 4;
    if (set.maxR) r = Math.min(r, set.maxR);
    const target = set.flying && HV.model ? HV.model.position.clone() : V3(0, (HV.model ? Math.max(1.5, HV.model.position.y * 0.8) : 3) + (set.lift || 0) * HV.size, 0);
    if (HV.model && !set.flying) HV.model.rotation.y = 0; if (HV.blob) HV.blob.rotation.z = 0;
    HV.cam.position.set(target.x + Math.sin(h.yaw) * Math.cos(h.pitch) * r, target.y + Math.sin(h.pitch) * r, target.z + Math.cos(h.yaw) * Math.cos(h.pitch) * r);
    if (set.ceil) HV.cam.position.y = Math.min(HV.cam.position.y, set.ceil * 0.88);
    if (!set.flying) HV.cam.position.y = Math.max(0.6, HV.cam.position.y);
    if (HV.dir) { HV.cam.position.copy(HV.dir.pos); r = HV.cam.position.distanceTo(HV.dir.look); HV.cam.lookAt(HV.dir.look); } else HV.cam.lookAt(target);
    const el = $("hg-view").getBoundingClientRect();
    const W = innerWidth, H = innerHeight;
    if (el.width > 10) HV.cam.setViewOffset(W, H, W / 2 - (el.left + el.width / 2), H / 2 - (el.top + el.height / 2), W, H);
    HV.cam.updateProjectionMatrix();
    const P = RJ.post.fx;
    P.motion = 0; P.heat = []; P.shocks = []; P.flash = 0; P.sun = null; P.chroma = 0; // no sun shafts or lens flare in the showroom
    P.dof = [r, Math.max(10, HV.size * (set.dofK || 1.2)), set.dofK ? 0.45 : 0.6];
    const gr = Object.assign({ exposure: 1.05, sat: 1.04, contrast: 1.06, tint: [1, 1, 1], bloom: 0.45 }, set.grade || {});
    RJ.post.render(HV.scene, HV.cam, null, gr, dt);
  };

  /* ======================= MENU SHOWCASE ======================= */
  /* Main-menu backdrop: a six-ship Delta of blue-and-gold Super Hornets (a tribute to the US Navy Blue Angels)
   * trailing white smoke. Each pass is scripted as a rigid formation; three shots alternate: crowd-line pan,
   * air-to-air from the wing, and an overhead pass straight above the camera. */
  const show = { jets: null, t: 0, pass: 0, c: V3(), yaw: 0, alt: 0, smokeT: 0 };
  const DELTA = [[0, 0, 0], [10, -0.6, 12], [-10, -0.6, 12], [0, -1.3, 24], [20, -1.2, 24], [-20, -1.2, 24]]; // x right, y up, z behind (m)
  const PASS_T = 11, SPEED = 175;
  const fq = new THREE.Quaternion(), fq2 = new THREE.Quaternion(), fv = V3(), fv2 = V3(), fv3 = V3(), fm = new THREE.Matrix4();
  RJ._show = show; // test hook
  function disposeShow() { if (show.jets) for (const j of show.jets) j.dispose(); show.jets = null; }
  function makeShowcase(pos, yaw) {
    disposeShow();
    show.jets = DELTA.map(() => {
      const j = new RJ.Aircraft("fa18e", { team: "blue", livery: "blueangels" });
      j.place(pos.clone(), yaw, SPEED); j.throttle = 0.72; j.gearDown = false;
      return j;
    });
    show.c.copy(pos); show.yaw = yaw; show.t = 0; show.pass = 0;
    newPass();
  }
  function newPass() {
    // track through the prepared area; check the terrain along it and keep 140 m above the highest point
    if (show.pass > 0) show.yaw += 2.1; // a new heading each pass
    const dir = fv.set(-Math.sin(show.yaw), 0, -Math.cos(show.yaw));
    // clear the highest ground along the track and the camera corridor beside it, so no ridge blocks the view
    let hi = 0;
    for (let d = -PASS_T * SPEED * 0.6; d <= PASS_T * SPEED * 0.6; d += 150) for (const off of [-350, 0, 350]) hi = Math.max(hi, RJ.world.ground(show.c.x + dir.x * d - dir.z * off, show.c.z + dir.z * d + dir.x * off));
    show.alt = hi + 260;
    show.prev = null;
    show.shot = (show.pass + 1) % 3; show.t = 0; // the first thing you see is the close shot from the wing
  }
  function formationAt(t, outP, outQ) {
    const turn = show.shot === 1 ? 0.035 : 0; // the air-to-air pass is a gentle banked turn
    const yaw = show.yaw + turn * (t - PASS_T / 2);
    const d = (t - PASS_T / 2) * SPEED;
    const dir = fv3.set(-Math.sin(show.yaw), 0, -Math.cos(show.yaw));
    outP.set(show.c.x + dir.x * d, show.alt + Math.sin(t * 0.6) * 3, show.c.z + dir.z * d);
    outQ.setFromAxisAngle(fv2.set(0, 1, 0), yaw).multiply(fq2.setFromAxisAngle(fv2.set(0, 0, 1), -Math.atan(SPEED * turn / RJ.G0)));
  }
  function menuFrame(dt) {
    if (!show.jets) { RJ.post.render(scene, camera, null, RJ.world.grade, dt, { world: true }); return; }
    show.t += dt;
    if (show.t > PASS_T) { show.pass++; newPass(); }
    const P = V3(), Q = new THREE.Quaternion();
    formationAt(show.t, P, Q);
    const fwd = V3(0, 0, -1).applyQuaternion(Q), right = V3(1, 0, 0).applyQuaternion(Q), up = V3(0, 1, 0).applyQuaternion(Q);
    const prev = show.prev || (show.prev = show.jets.map(() => null));
    show.jets.forEach((j, i) => {
      const o = DELTA[i], w = show.t * 1.3 + i * 1.7; // tiny station-keeping wobble
      j.pos.copy(P).addScaledVector(right, o[0] + Math.sin(w) * 0.25).addScaledVector(up, o[1] + Math.sin(w * 1.3) * 0.18).addScaledVector(fwd, -o[2] + Math.sin(w * 0.7) * 0.3);
      j.q.copy(Q); j.updateBasis();
      j.vel.copy(fwd).multiplyScalar(SPEED); j.speed = SPEED; j.state = "flying";
      j.updateVisual(dt);
      // continuous smoke: fill the gap since last frame so the trail is a ribbon, not a string of beads
      const tail = V3().copy(j.pos).addScaledVector(fwd, -9);
      if (prev[i]) {
        const gap = prev[i].distanceTo(tail), n = Math.min(40, Math.ceil(gap / 2.5));
        for (let k = 1; k <= n; k++) RJ.fx.smoke(fv.lerpVectors(prev[i], tail, k / n), fv2.copy(fwd).multiplyScalar(SPEED * 0.04), 2.6, 0.96, 7, 0.45);
      }
      prev[i] = tail;
    });
    // camera shots
    const lead = show.jets[0].pos, mid = fv3.copy(P).addScaledVector(fwd, -12);
    let fov = 38;
    if (show.shot === 0) {
      // crowd line: a fixed point 280 m off the track, panning as the Delta roars past
      const side = fv.set(-Math.sin(show.yaw), 0, -Math.cos(show.yaw)).cross(fv2.set(0, 1, 0));
      camera.position.set(show.c.x + side.x * 190, show.alt - 35, show.c.z + side.z * 190);
      const d = camera.position.distanceTo(mid);
      fov = RJ.clamp(2 * Math.atan(42 / d) / RJ.DEG, 5, 50);
      camera.lookAt(mid);
    } else if (show.shot === 1) {
      // air-to-air: camera ship flying off the right wing, slightly behind and above
      camera.position.copy(P).addScaledVector(right, 34 + Math.sin(show.t * 0.3) * 4).addScaledVector(fwd, 6 + show.t * 1.6).addScaledVector(up, 6.5);
      camera.up.copy(up);
      camera.lookAt(mid);
      camera.up.set(0, 1, 0);
      fov = 42;
    } else {
      // overhead: camera on the track, low, looking up as the formation passes straight over
      const dir = fv.set(-Math.sin(show.yaw), 0, -Math.cos(show.yaw));
      camera.position.set(show.c.x + dir.x * 120, show.alt - 70, show.c.z + dir.z * 120);
      const d = camera.position.distanceTo(mid);
      fov = RJ.clamp(2 * Math.atan(55 / d) / RJ.DEG, 14, 60);
      camera.lookAt(mid);
    }
    const gy = RJ.world.ground(camera.position.x, camera.position.z) + 3;
    if (camera.position.y < gy) { camera.position.y = gy; camera.lookAt(mid); }
    camera.fov = RJ.damp(camera.fov, fov, 6, dt); camera.updateProjectionMatrix();
    // the menu panel covers the left third: frame the formation in the open space on the right
    if (innerWidth > 700) camera.rotateY(camera.fov * RJ.DEG * camera.aspect * (show.shot === 1 ? 0.1 : 0.26));
    camera.updateMatrixWorld();
    showRender(dt, show.jets[0]);
  }
  function showRender(dt, s, motion, exposure) {
    RJ.world.update(dt, camera, s.pos, s.vel, s.pos.y - RJ.world.ground(s.pos.x, s.pos.z));
    if (RJ.lighting) RJ.lighting.update(dt);
    RJ.fx.update(dt, camera, renderer);
    postInputs(s, s, "cinematic", dt);
    if (motion != null) RJ.post.fx.motion = motion;
    RJ.post.fx.dof = null;
    RJ.world.renderCloudShadow(renderer, camera);
    RJ.world.renderReflection(renderer, camera);
    const gr = exposure ? Object.assign({}, RJ.world.grade, { exposure: RJ.world.grade.exposure * exposure }) : RJ.world.grade;
    RJ.post.render(scene, camera, null, gr, dt, { world: true });
    RJ.hud.clear();
  }

  /* ======================= GAME LIFECYCLE ======================= */
  function setLoad(p, text) { $("load-bar").style.width = Math.round(p * 100) + "%"; if (text) $("load-text").textContent = text; }
  function stopCurrent() {
    if (RJ.photo.on) RJ.photo.exit();
    if (RJ.replay.active()) RJ.replay.exit();
    RJ.replay.reset();
    if (RJ.game.mode) { RJ.game.mode.dispose(); RJ.game.mode = null; }
    RJ.combat.reset();
    if (RJ.bfm) RJ.bfm.reset();
    if (RJ.radio) RJ.radio.reset();
    if (RJ.campaign) RJ.campaign.reset();
    RJ.sonic.reset();
    RJ.audio.stopEngines();
    if (RJ.lever) RJ.lever.hideFx(); if (RJ.nav) RJ.nav.reset();
    if (RJ.companion) RJ.companion.stop();
    cam.hidden = null; cam.temp = null; RJ.killSlow = 0; RJ.camSlow = 1; PIP.t = 0; PIP.target = null; CP.owner = null;
  }
  RJ.startGame = async function (kind, opts) {
    if (RJ.intro && RJ.intro.active) RJ.intro.skip();
    RJ.audio.init();
    RJ.game.config = { kind, opts: Object.assign({}, opts) };
    stopCurrent();
    disposeShow();
    RJ.state.mode = "loading";
    RJ.ui.gameChrome(false);
    RJ.ui.show("scr-loading");
    setLoad(0, kind === "mp" ? "Joining your squad…" : kind === "beast" ? "Something enormous is waking up…" : kind === "fight" || kind === "ace" || kind === "school" ? "Briefing pilots and generating the arena…" : kind === "combatsim" ? "Fuelling both jets and clearing the airspace…" : kind === "challenge" ? "Laying out the course…" : "Generating terrain…");
    RJ.fx.clear();
    // the player's jet downloads while the world is generated, not after it
    if (opts && opts.aircraft && RJ.models && RJ.models.prefetch) RJ.models.prefetch(opts.aircraft, (RJ.settings.paint || {})[opts.aircraft]);
    const mode = kind === "beast" ? new RJ.beasts.BeastHunt(opts) : kind === "ace" ? new RJ.campaign.AceFight(opts) : kind === "school" ? new RJ.campaign.Lesson(opts) : kind === "combatsim" ? new RJ.combatsim.CombatSim(opts) : kind === "mp" ? new RJ.mp.Multi(opts) : kind === "free" ? new RJ.modes.FreeFlight(opts) : kind === "challenge" ? new RJ.challenges.Challenge(opts) : RJ.modes.isMission(opts.match) ? new RJ.modes.Mission(opts) : opts.match === "war" && RJ.modes.AirWar ? new RJ.modes.AirWar(opts) : new RJ.modes.Dogfight(opts);
    RJ.game.mode = mode;
    try { await mode.setup((p) => setLoad(p)); }
    catch (e) { console.error(e); RJ.ui.toast("Couldn't start the flight: " + e.message); RJ.quitToMenu(); return; }
    // big landmarks within reach of the start (the Hidden Leaf Village and its dragon) load now, not during the take-off roll
    if (mode.player && RJ.village && RJ.village.preload) {
      setLoad(0.97, "Loading the Hidden Leaf Village…");
      try { await Promise.race([RJ.village.preload(mode.player.pos.x, mode.player.pos.z), new Promise((r) => setTimeout(r, 25000))]); } catch (e) { /* streams in later instead */ }
      if (RJ.game.mode !== mode) return;
    }
    if (mode.player && RJ.sonic.airflow) { try { RJ.sonic.airflow(mode.player, 0); } catch (e) { /* made on the first frame instead */ } } // condensation and shock effects exist before the warm-up below
    // shader warm-up on the loading screen: the flight's materials compile here instead of stalling the first frames
    if (mode.player && RJ.world.updateEnv) RJ.world.updateEnv(mode.player.pos.y); // reflections for the start height now, not five seconds into the take-off
    if (mode.player) { try { renderer.compile(scene, camera); } catch (e) { /* compiles on first use instead */ } }
    RJ.ui.hideAll();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    RJ.ui.gameChrome(true);
    if (mode.player) { cam.set(CAM_MODES.includes(RJ.settings.cam) ? RJ.settings.cam : "chase", true); cam.reset(mode.player); RJ.lever.reset(mode.player); }
    RJ.nav.reset(); RJ.sim.reset();
    cam.fov = RJ.settings.fov;
    RJ.state.mode = "playing";
    RJ.input.keys.clear();
    clock.getDelta();
    RJ.audio.welcome(kind);
    if (RJ.companion && !mode.spectator && !mode.customFrame) RJ.companion.start(kind);
    if (RJ.bfm && RJ.bfm.howTo && (mode.kind === "fight") && !mode.spectator && !mode.isBeast) setTimeout(() => { if (RJ.game.mode === mode && RJ.state.mode === "playing") RJ.bfm.howTo(); }, 4200);
    if (RJ.lever.el && !mode.spectator && !mode.customFrame) RJ.lever.el.style.display = "";
  };
  RJ.restartGame = function () { const c = RJ.game.config; if (c) RJ.startGame(c.kind, c.opts); };
  RJ.quitToMenu = async function () {
    stopCurrent();
    RJ.ui.gameChrome(false);
    RJ.hud.clear();
    $("pip").hidden = true;
    if (RJ.audio.ctx && RJ.audio.ctx.state === "suspended") RJ.audio.ctx.resume();
    RJ.state.mode = "loading";
    RJ.ui.show("scr-loading"); setLoad(0, "Returning to base…");
    if (RJ.world.airbase) RJ.world.setAirbase(null);
    RJ.world.setEnvironment({ time: "golden", weather: "scattered" });
    const reg = RJ.world.findRegion("mountains");
    const pos = V3(reg.x, RJ.modes.highestAround(reg.x, reg.z, 2500, 4) + 450, reg.z);
    await RJ.world.prepare(pos, (p) => setLoad(p));
    makeShowcase(pos, reg.yaw);
    RJ.state.mode = "menu";
    RJ.ui.refreshMain();
    const back = RJ.ui.returnTo; RJ.ui.returnTo = null;
    if (back === "scr-chal") { RJ.ui.renderChal(); RJ.ui.show("scr-chal"); }
    else if (back === "scr-mp" || RJ.mp.inLobby()) { RJ.ui.renderMP(); RJ.ui.show("scr-mp"); }
    else if (back === "scr-csim" && RJ.combatsim) RJ.combatsim.open();
    else RJ.ui.show("scr-main");
  };
  RJ.pause = function () {
    if (RJ.state.mode !== "playing") return;
    RJ.state.mode = "paused";
    RJ.audio.setGun(false); RJ.audio.tone(null); RJ.audio.warn(null);
    if (RJ.audio.ctx) RJ.audio.ctx.suspend();
    const m = RJ.game.mode;
    $("pz-info").textContent = m ? (m.kind === "combatsim" ? "Jet Combat Simulator · " + m.A.spec.short + " vs " + m.B.spec.short : (m.isBeast ? "Beast Hunt · " + m.def.name : m.isAce ? "Ace Campaign · " + m.ace.call : m.isLesson ? "Ace Campaign · " + m.L.name : m.kind === "mp" || (RJ.game.config && RJ.game.config.kind === "mp") ? "Multiplayer" : m.kind === "free" ? "Free Flight" : m.kind === "challenge" ? m.def.name : "Dogfight") + " · " + m.player.spec.name) : "";
    RJ.ui.show("scr-pause");
  };
  RJ.resume = function () {
    if (RJ.state.mode !== "paused") return;
    RJ.ui.hideAll();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    if (RJ.audio.ctx) RJ.audio.ctx.resume();
    RJ.state.mode = "playing";
    RJ.input.keys.clear();
    clock.getDelta();
  };
  document.addEventListener("visibilitychange", () => { if (document.hidden) RJ.pause(); });

  /* ======================= PLAY FRAME ======================= */
  let gStress = 0, gloc = 0, dmgFlash = 0, lastOverlays = null;
  /* Fixed-timestep simulation: physics, AI and weapons always step at SIM_DT whatever the frame rate, so the
   * aircraft fly identically at 30, 60 or 240 fps. Rendering then shows each aircraft interpolated between its
   * last two physics states (alpha = leftover time / SIM_DT), and the true state is restored before the next step. */
  const SIM_DT = 1 / 120, SIM_MAX = 6;
  let simAcc = 0;
  function restoreSim() {
    // put back the true physics state, unless something outside the sim moved the aircraft meanwhile (respawn, reset)
    for (const a of RJ.combat.aircraft) if (a._interp) { if (a.pos.equals(a._ip) && a.q.equals(a._iq)) { a.pos.copy(a._sp); a.q.copy(a._sq); a.updateBasis(); } else a._hasPrev = false; a._interp = false; }
  }
  function snapPrev() {
    for (const a of RJ.combat.aircraft) { if (!a._pp) { a._pp = V3(); a._pq = new THREE.Quaternion(); a._sp = V3(); a._sq = new THREE.Quaternion(); a._ip = V3(); a._iq = new THREE.Quaternion(); } a._pp.copy(a.pos); a._pq.copy(a.q); a._hasPrev = true; }
  }
  function applyInterp(alpha) {
    for (const a of RJ.combat.aircraft) {
      if (!a._hasPrev || a.state === "dead" || a._pp.distanceToSquared(a.pos) > 250000) continue; // skip respawns/teleports
      a._sp.copy(a.pos); a._sq.copy(a.q);
      a.pos.lerpVectors(a._pp, a._sp, alpha); a.q.copy(a._pq).slerp(a._sq, alpha); a.updateBasis();
      a._ip.copy(a.pos); a._iq.copy(a.q); a._interp = true;
      if (a.mesh && a.state !== "dead") a.syncMesh();
    }
  }
  RJ.sim = { dt: SIM_DT, reset() { simAcc = 0; for (const a of RJ.combat.aircraft) { a._hasPrev = false; a._interp = false; } }, frame: (dt) => playFrame(dt) }; // frame(): test hook
  function playFrame(dt) {
    restoreSim();
    const mode = RJ.game.mode, pl = mode.player, I = RJ.input;
    if (I.action("pause")) { RJ.pause(); return; }
    if (mode.customFrame) { mode.frame(dt); return; }
    const spect = !!mode.spectator;
    if (spect) mode.input(I);
    if (I.action("retry") && mode.kind === "challenge") { RJ.restartGame(); return; }
    if (I.action("replay")) { if (RJ.replay.start("playing")) return; }
    if (I.action("photo")) { RJ.photo.start("playing"); return; }
    if (I.action("timeflow") && RJ.world.cycle) { const C = RJ.world.clock; C.run = !C.run; RJ.ui.flash(C.run ? "TIME FLOWING" : "TIME PAUSED", RJ.world.clockText() + (C.run ? " · " + C.rate + "×" : ""), 1.2); }
    if (I.action("ghost") && mode.kind === "challenge") RJ.ghost.toggle();
    // camera key: tap = next view, hold = padlock your target; target key: tap = next target, hold = threat lock (bfm.js)
    const fightKeys = !spect && pl.alive && (mode.kind === "fight" || mode.armed);
    if (spect || !RJ.bfm) { if (I.action("camera")) cam.cycle(); }
    else {
      const wasPad = RJ.bfm.padlock;
      if (RJ.bfm.keys(I, dt, pl, fightKeys).cycleCam) cam.cycle();
      if (wasPad !== RJ.bfm.padlock) { cam.set(cam.mode); cam.padIn = true; }
    }
    if (I.action("map")) RJ.nav.toggle();
    if (I.action("hud")) { RJ.settings.hud = !RJ.settings.hud; RJ.saveSettings(); }
    if (I.action("mute")) { RJ.settings.muted = !RJ.settings.muted; RJ.saveSettings(); RJ.ui.flash(RJ.settings.muted ? "SOUND OFF" : "SOUND ON", null, 0.8); if (RJ.ui.soundButtons) RJ.ui.soundButtons(); }
    if (pl.alive && !spect) {
      const ax = I.axes();
      Object.assign(pl.input, { pitch: ax.pitch, roll: ax.roll, yaw: ax.yaw, thr: ax.thr, thrAbs: ax.thrAbs, ab: ax.ab, brake: ax.brake, guns: ax.guns });
      RJ.lever.apply(pl, dt);
      RJ.nav.control(pl, dt);
      if (RJ.glocActive) { pl.input.pitch = 0; pl.input.roll = 0; pl.input.yaw = 0; } // unconscious: hands off
      if (pl.spec.x99 && RJ.x99) RJ.x99.update(pl, dt, I); // hyperboost, vector-dodge, weapon select, Phantom lock
      else if (I.action("hyper")) { if (pl.spec.flight.model === "space") RJ.vehicles.toggleHyper(pl); else RJ.ui.flash("HYPERSONIC: STAR WARS CRAFT ONLY", null, 0.9); }
      if (I.action("autopilot")) RJ.nav.toggleAuto(pl);
      if (RJ.mnv) RJ.mnv.player(pl, I); // Cobra, Kulbit, post-stall mode
      if (I.action("gear")) { pl.toggleGear(); if (!pl.spec.flight.model) RJ.ui.flash(pl.gearDown ? "GEAR DOWN" : "GEAR UP", null, 0.8); }
      if (mode.kind === "fight" || mode.armed) { // Free Flight with living airspace: missiles and targeting work too
        if (mode.command) for (const [k, o] of [["wingAttack", "attack"], ["wingCover", "cover"], ["wingForm", "form"], ["wingDefend", "defend"]]) if (I.action(k)) mode.command(o);
        if (!RJ.bfm && I.action("target")) RJ.combat.cycleTarget(pl);
        if (!pl.target || !pl.target.alive) { const t = RJ.simple() && RJ.bfm ? RJ.bfm.threat(pl) : null; if (t) { pl.target = t; pl.lockT = 0; pl.locked = false; } else RJ.combat.autoTarget(pl); }
        if ((!pl.target || !pl.target.alive) && mode.armed && RJ.airspace.noseTarget) { const t = RJ.airspace.noseTarget(pl); if (t) { pl.target = t; pl.lockT = 0; pl.locked = false; } }
        if (pl.spec.x99 && RJ.x99) { if (I.action("missile")) RJ.x99.fire(pl, false); }
        else if (I.action("missile")) {
          if (!pl.spec.msl.n) RJ.ui.flash("NO MISSILES ON THIS AIRCRAFT", null, 1);
          else if (pl.missiles <= 0) RJ.ui.flash("WINCHESTER", "Out of missiles", 1);
          else if (!RJ.combat.fireMissile(pl)) { RJ.audio.beep(300, 0.12); if (!pl.locked) RJ.ui.flash("NO LOCK", "Keep the target in the seeker cone", 0.9); }
        }
      } else { I.action("missile"); I.action("target"); }
      const simple = RJ.simple();
      if (I.action("flares")) { RJ.combat.dropFlares(pl); if (simple && RJ.combat.dropChaff) RJ.combat.dropChaff(pl); } // simple: one key drops flares and chaff
      if (simple) { pl.gOver = false; I.action("chaff"); I.action("glimit"); if (!pl.spec.x99) { I.action("weapon"); pl.wsel = pl.wselLesson || null; } }
      if (!simple && I.action("chaff") && RJ.combat.dropChaff) { if (!RJ.combat.dropChaff(pl) && pl.chaff === 0) RJ.ui.flash("CHAFF OUT", null, 0.8); }
      if (!simple && I.action("glimit") && pl.spec.flight.gmax > 5 && !pl.spec.flight.model) { pl.gOver = !pl.gOver; RJ.ui.flash(pl.gOver ? "G-LIMITER OFF" : "G-LIMITER ON", pl.gOver ? "More pull — watch for overstress" : "Airframe protected", 1.2, pl.gOver); RJ.audio.beep(pl.gOver ? 600 : 1000, 0.08, 0.05); }
      if (!simple && !pl.spec.x99 && I.action("weapon") && (mode.kind === "fight" || mode.armed) && pl.spec.msl.n) RJ.combat.selectWeapon(pl);
      if (I.action("mslcam")) RJ.missileCam(pl);
      if (cam.temp && cam.temp.kind === "msl" && (pl.incoming.length || pl.agl < 120)) { cam.temp = null; cam.set(cam.mode, true); RJ.camSlow = 1; RJ.ui.flash("MISSILE CAM OFF", pl.incoming.length ? "Missile inbound!" : "Low altitude", 1); }
    }
    // kill cam slow motion: 30% speed, easing back to real time over the last second
    let slow = 1;
    if (RJ.killSlow > 0) { RJ.killSlow = Math.max(0, RJ.killSlow - dt); slow = RJ.lerp(1, 0.3, RJ.clamp(RJ.killSlow / 1.0, 0, 1)); if (!cam.temp || cam.temp.kind !== "kill") RJ.killSlow = 0; }
    if (!cam.temp || cam.temp.kind !== "msl") RJ.camSlow = 1;
    simAcc += dt * (mode.timeScale || 1) * Math.min(slow, RJ.camSlow || 1);
    let steps = 0;
    while (simAcc >= SIM_DT && steps < SIM_MAX) {
      snapPrev();
      RJ.combat.update(SIM_DT);
      if (RJ.wreck) RJ.wreck.update(SIM_DT);
      if (mode !== RJ.game.mode) return;
      RJ.sonic.update(SIM_DT, RJ.combat.aircraft);
      mode.update(SIM_DT);
      RJ.replay.record(SIM_DT);
      if (RJ.state.mode !== "playing") return;
      simAcc -= SIM_DT; steps++;
    }
    if (steps === SIM_MAX) simAcc = Math.min(simAcc, SIM_DT); // too slow to keep up: drop time rather than spiral
    applyInterp(simAcc / SIM_DT);
    if (RJ.wreck) RJ.wreck.sync();
    RJ.combat.drawCrowd(camera); // distant jets as one instanced silhouette draw (all fights; nearer in big battles)
    if (RJ.airspace && RJ.airspace.on) RJ.airspace.draw(camera);
    const player = RJ.game.mode.player;
    const focus = spect ? (mode.focus && mode.focus.alive ? mode.focus : player.alive ? player : mode.B || player) : !player.alive && mode.spectate && mode.spectate.alive ? mode.spectate : player;
    // continuous shake sources: transonic buffet and low, fast turbulence
    const m = focus.mach;
    const buffet = focus.state === "flying" ? RJ.smooth(0.86, 0.98, m) * (1 - RJ.smooth(1.0, 1.06, m)) : 0;
    const turb = focus.state === "flying" ? RJ.clamp((focus.speed - 120) / 400, 0, 1) * (1 - RJ.smooth(40, 600, focus.agl)) : focus.onGround ? RJ.clamp(focus.speed / 120, 0, 1) * 0.3 : 0;
    cam.base = buffet * 0.4 + turb * 0.35 + (RJ.world.inCloud || 0) * 0.25 + (focus.buffet || 0) * 0.45 + (focus.turb || 0) * 0.12;
    RJ.audio.buffet(focus === player ? buffet * 0.8 + turb * 0.25 + (focus.buffet || 0) * 0.6 : 0);
    if (!spect) RJ.lever.frame(player, camera, dt); else if (RJ.lever.el) RJ.lever.el.style.display = "none";
    const camMode = spect ? mode.camera(camera, dt) : cam.update(dt, focus);
    RJ.nav.update(player, camera, dt);
    RJ.world.update(dt, camera, focus.pos, focus.vel, focus.agl);
    if (RJ.lighting) RJ.lighting.update(dt);
    RJ.fx.update(dt, camera, renderer);
    // clouds rushing past
    if ((RJ.world.cloudNear || 0) > 0 && focus.speed > 120) RJ.fx.cloudStreak(camera.position, tv.set(0, 0, -1).applyQuaternion(camera.quaternion), focus.vel, Math.min(1, RJ.world.cloudNear * 2 + 0.2));
    // supersonic and low: humid air streaks past the canopy
    if (focus.state === "flying" && focus.mach > 0.95 && focus.agl < 900 && camMode !== "cinematic") {
      const k = RJ.smooth(0.95, 1.4, focus.mach) * (1 - RJ.smooth(200, 900, focus.agl)) * (0.4 + RJ.sonic.humidity(focus) * 0.8);
      if (k > 0.05) RJ.fx.speedStreak(camera.position, tv.set(0, 0, -1).applyQuaternion(camera.quaternion), focus.vel, k);
    }
    // afterburner light spilling onto the airframe and the ground (dramatic at dusk and at night)
    const abL = RJ.fx.abLight;
    const abK = Math.max(focus.abLevel, focus.hyperK || 0), swc = focus.spec.flight.model === "space";
    if (focus.alive && abK > 0.02 && focus.vis.flames.length) {
      abL.position.copy(focus.pos).addScaledVector(focus.fwd, -focus.vis.dims.len * 0.75);
      abL.color.setHex(swc ? focus.spec.colors.glow || focus.spec.engineColor || 0xff9a4a : focus.vis.burner != null ? focus.vis.burner : 0xff9a4a); // custom afterburner colour (custom.js)
      abL.intensity = (abK + (focus.abKick || 0) * 0.9) * (1.2 + (RJ.world.night ? 5 : RJ.smooth(15, 0, RJ.world.sunElev) * 3)) * (0.8 + Math.random() * 0.35) * (swc ? 3 + (focus.hyperK || 0) * 4 : 1);
      abL.distance = (60 + focus.vis.dims.len * 4) * (swc ? 2.5 : 1);
    } else abL.intensity = 0;
    // audio
    RJ.audio.update(spect && mode.sel ? mode.sel : player, camera, camMode === "cockpit", RJ.combat.aircraft); // spectator: engine audio follows the selected jet
    RJ.sonic.listen(camera, RJ.audio._camV, RJ.combat.aircraft);
    RJ.audio.setGun(player.firing && player.alive);
    if (player.alive && player.target && player.target.alive && player.spec.msl.n && player.missiles > 0 && player.lockT > 0) RJ.audio.tone(player.locked ? "locked" : "locking");
    else RJ.audio.tone(null);
    const missileIn = player.alive && player.incoming.length > 0;
    const lockedOn = player.alive && player.lockedByT > 0;
    RJ.audio.warn(missileIn ? "missile" : lockedOn ? "lock" : null, missileIn && RJ.bfm ? RJ.bfm.urgency(player) : 0);
    if (RJ.bfm && !spect) RJ.bfm.frame(dt, player, camMode);
    if (RJ.radio && !spect) RJ.radio.update(dt);
    if (RJ.squad) RJ.squad.update(dt);
    if (RJ.campaign && !spect) RJ.campaign.frame(dt, player);
    if (RJ.beasts) RJ.beasts.frame();
    RJ.ui.banner(spect ? null : missileIn ? "missile" : lockedOn ? "lock" : null);
    if (RJ.companion && !spect) RJ.companion.update(dt, player, turb);
    // G-effects
    // G tolerance: sustained high G narrows the view to a tunnel, then G-LOC (the pilot blacks out for a few
    // seconds and the stick goes slack). Negative G reddens the view. Starfighters have inertial dampers.
    const fighter = player.spec.flight.gmax > 5 && player.spec.flight.model !== "space";
    if (spect) gStress = 0;
    else if (player.alive && fighter && player.g > 7) gStress += (player.g - 7) * 0.1 * dt;
    else gStress = Math.max(0, gStress - dt * (gloc > 0 ? 0.2 : 0.6));
    gStress = Math.min(gStress, 1.3);
    if (gStress >= 1.25 && gloc <= 0 && player.alive && !spect) { gloc = 3; RJ.ui.flash("G-LOC", "Ease off the pull", 2.5, true); }
    gloc = Math.max(0, gloc - dt);
    RJ.glocActive = gloc > 0.6;
    const neg = player.alive && player.g < -1.8;
    const vg = $("vignette");
    const tunnel = Math.round(RJ.clamp(62 - gStress * 46, 6, 62));
    vg.style.opacity = (gloc > 0 ? RJ.clamp(gloc, 0, 1) : RJ.clamp(gStress * 0.85 + (neg ? 0.35 : 0), 0, 0.95)).toFixed(3);
    vg.style.background = gloc > 0 ? "#000" : neg ? "radial-gradient(ellipse at center, rgba(120,0,0,0) 35%, rgba(150,0,0,.85) 100%)" : `radial-gradient(ellipse at center, rgba(0,0,0,0) ${tunnel}%, rgba(0,0,0,.97) ${Math.min(100, tunnel + 38)}%)`;
    dmgFlash = Math.max(0, dmgFlash - dt * 2.5);
    $("dmgflash").style.opacity = dmgFlash.toFixed(3);
    RJ.hud.hitFlash = Math.max(0, RJ.hud.hitFlash - dt);
    // render
    postInputs(player, focus, camMode, dt);
    RJ.world.renderCloudShadow(renderer, camera);
    RJ.world.renderReflection(renderer, camera);
    const overlays = camMode === "cockpit" && cam.blend > 0.6 && focus.alive ? cockpitOverlay(focus, dt) : null;
    lastOverlays = overlays;
    RJ.post.render(scene, camera, overlays, RJ.world.grade, dt, { world: true });
    renderPip(dt);
    // HUD
    let pullUp = false;
    if (player.alive && player.state === "flying" && player.vel.y < -5) pullUp = player.agl / -player.vel.y < 4;
    if (player.alive && player.state === "flying" && player.agl < 25 && player.speed > 60 && player.gearT < 0.9) pullUp = pullUp || player.vel.y < 0;
    const extras = mode.hudExtras();
    if (spect) { RJ.hud.clear(); mode.hud(dt); RJ.ui.status(mode.status()); RJ.ui.objective(""); return; }
    RJ.hud.draw(Object.assign({ player: focus === player ? player : focus, camera, camMode: camMode === "boom" || camMode === "kill" || camMode === "msl" || camMode === "script" || (camMode === "cockpit" && Math.abs(LOOK.yaw) + Math.abs(LOOK.pitch) > 0.3 && !(RJ.bfm && RJ.bfm.padlock)) ? "cinematic" : camMode, cockpit3d: !!overlays, others: RJ.combat.aircraft, pullUp }, focus === player ? extras : {}));
    RJ.ui.status(mode.status());
    RJ.ui.objective(camMode === "kill" || camMode === "script" ? "" : camMode === "cinematic" ? `Cinematic camera · ${RJ.keyLabel(RJ.settings.keys.camera)} to change view` : mode.objective());
    if (RJ.modes._dirty) { RJ.saveProgress(); RJ.modes._dirty = false; }
  }
  /** Hooks for the replay / photo module (js/replay.js). */
  RJ.view = {
    cam,
    get camera() { return camera; },
    get renderer() { return renderer; },
    resetCam(f) { cam.reset(f); },
    resetClock() { clock.getDelta(); RJ.input.keys.clear(); if (RJ.input.edges) RJ.input.edges.clear(); },
    renderWorld(dt) {
      RJ.world.renderCloudShadow(renderer, camera);
      RJ.world.renderReflection(renderer, camera);
      RJ.post.render(scene, camera, null, RJ.world.grade, dt, { world: true });
    }
  };
  function frozenFrame() { RJ.post.render(scene, camera, lastOverlays, RJ.world.grade, 0, { world: true }); }
  RJ.renderFrozen = frozenFrame; // benchmarks: one frame of the current view, no simulation

  /* ======================= EVENTS → AUDIO/FX/UI ======================= */
  function wireEvents() {
    RJ.on("sonicboom", (ac) => {
      if (RJ.state.mode !== "playing") return;
      if (ac.isPlayer || ac.pos.distanceTo(camera.position) < 4000) RJ.sonic.trigger(ac);
    });
    RJ.on("boomfx", (e) => {
      // the crossing itself makes no boom for an outside listener (that comes when the cone sweeps over them,
      // see RJ.sonic.listen); riding with the jet you get the structural / pressure cue and a short impulse
      const inPit = e.ac.isPlayer && cam.mode === "cockpit";
      const riding = e.ac === RJ.game.mode.player && !cam.temp && (isChase(cam.mode) || cam.mode === "cockpit");
      if (riding) {
        RJ.audio.machCue(inPit, e.vis);
        cam.kick(inPit ? 0.45 : 0.8); cam.punch = 2.5;
      }
      if (e.ac.isPlayer) {
        RJ.ui.flash("MACH 1", e.vis > 0.55 ? "Condensation cloud" : "Supersonic", 1.2);
        startReplay(e.ac, e.center);
      }
    });
    RJ.on("explosion", (e) => {
      const d = e.pos.distanceTo(camera.position);
      RJ.audio.explosion(d, e.big);
      if (d < 900) { const k = 1 - d / 900; cam.kick(k * k * 1.3 * e.big); } // falls off with distance; the shake itself always dies back to exactly nothing
    });
    RJ.on("missile", (e) => { if (e.by.isPlayer) { RJ.audio.missileLaunch(); RJ.ui.flash(RJ.bfm && RJ.bfm.missileKind(e.msl) === "ir" ? "FOX TWO" : "FOX THREE", null, 0.7); } });
    RJ.on("flares", (ac) => { if (ac.isPlayer) RJ.audio.flare(); });
    RJ.on("damage", (e) => { if (e.ac.isPlayer) { dmgFlash = Math.min(1, dmgFlash + 0.25 + e.amount / 60); RJ.audio.hit(); cam.kick(0.3 + e.amount / 80); } });
    RJ.on("hitmarker", () => { RJ.hud.hitFlash = 0.25; RJ.audio.hitMarker(); });
    RJ.on("destroyed", (d) => {
      if (RJ.game.mode && RJ.game.mode.onDestroyed) RJ.game.mode.onDestroyed(d);
      const pl = RJ.game.mode && RJ.game.mode.player;
      if (RJ.state.mode === "playing" && pl && d.by === pl && d.ac !== pl && !RJ.game.mode.spectator && RJ.killCam(d.ac, pl)) RJ.ui.flash("SPLASH", d.ac.spec ? d.ac.spec.short || d.ac.spec.name : null, 1.4);
    });
    RJ.on("bomb", () => RJ.audio.bombWhistle());
    RJ.on("splash", (e) => RJ.audio.splash(e.pos.distanceTo(camera.position)));
    RJ.on("liftoff", (ac) => { if (ac.isPlayer) RJ.ui.flash("AIRBORNE", null, 1.2); });
    RJ.on("touchdown", (ac) => {
      if (!ac.isPlayer) return;
      const j = ac.landing, br = "Hold " + RJ.keyLabel(RJ.settings.keys.airbrake) + " to brake";
      if (j && j.grade) RJ.ui.flash(j.off ? "OFF THE RUNWAY" : j.grade + " LANDING", `${j.off && j.grade !== "OFF RUNWAY" ? j.grade + " · " : ""}${Math.round(j.sink * 196.85)} ft/min${j.apt && !j.off ? " · " + j.apt.short : ""} · ${br}`, 2.2, j.grade === "HARD" || j.off);
      else RJ.ui.flash("TOUCHDOWN", br, 1.6);
      cam.kick(j && j.grade === "HARD" ? 0.9 : j && j.grade === "BUTTER" ? 0.15 : 0.4);
    });
  }

  /* ======================= LOOP ======================= */
  /* Frame pacing: requestAnimationFrame runs at the display's refresh rate; the frame-rate target (Settings ▸ Graphics:
   * 30 battery saver, 60, or Unlimited) skips frames to hold 30 or 60.
   * One controller (Adaptive performance) holds the target. When frames are slow it sheds, one step at a time:
   *   1 far detail (water reflections, ships and birds, grass range) · 2 lighter clouds · 3 smaller shadow map
   *   4 ambient occlusion · 5 bloom and fewer particles · 6+ resolution 95% → 90% → 85% (never lower on a computer)
   * Steps come back one by one after a few seconds at the target, so it recovers once a heavy scene ends. Hysteresis:
   * if a step comes back and has to go again within 10 s, the wait before it next comes back doubles (up to 40 s),
   * and the waits relax again after a minute without trouble, so it never flickers between two levels.
   * The Auto preset is the same controller plus a short benchmark at the start of the first flight that picks the
   * preset, and permission to step the preset down when the ladder runs out. */
  const PERF = { last: 0, n: 0, t0: 0, fps: 0, ms: 0, scale: 1, lowT: 0, highT: 0, vsync: 1000 / 60, el: null, tier: 0, tierT: 0, shed: 0, bench: null,
    hist: new Float32Array(150), hi: 0, wait: {}, upAt: {}, calmT: 0, gpu: "", igpu: false, shedFxOverride: null };
  RJ.perf = PERF;
  const SHED_FX = 5; // ladder steps that remove effects; steps past this lower the resolution
  const SHED_NAMES = ["far detail", "lighter clouds", "smaller shadows", "ambient occlusion", "bloom & particles"];
  const resFloor = () => (RJ.isTouch ? 0.75 : 0.85);
  const SHED_MAX = () => SHED_FX + Math.round((1 - resFloor()) / 0.05);
  /** Pixel ratio per preset. Medium and up render at the screen's real resolution (capped at 2x; 1.5x for Medium on
   * phones). Smooth caps it at 1.35x (1.25x on integrated GPUs): on a 2x laptop screen that's 46% of the pixels of
   * Medium (38% on an iGPU), and with a little extra sharpening the difference is hard to see (docs/smooth). Low renders
   * at 1x CSS pixels with sharpening rather than below it. */
  RJ.pixelCap = function (q) {
    const dpr = window.devicePixelRatio || 1;
    if (q === "medium" && RJ.settings.smooth) return Math.min(dpr, PERF.igpu ? 1.25 : 1.35);
    const cap = q === "low" ? 1 : q === "medium" ? (RJ.isTouch ? 1.5 : 2) : 2;
    return Math.min(dpr, cap);
  };
  function perfTarget() {
    const lim = +RJ.settings.fpsLimit || 0;
    return Math.min(lim || 1000, 1000 / PERF.vsync, 60);
  }
  const LIGHTER_CLOUDS = { ultra: "high", high: "medium", medium: "lite", lite: "lite" };
  function applyShed() {
    const L = PERF.shed;
    const W = RJ.world, S = RJ.settings;
    W.reflShed = L >= 1;
    PERF.farShed = L >= 1;
    if (RJ.clouds && RJ.clouds.setQuality) { const q = S.quality; RJ.clouds.setQuality(L >= 2 || PERF.tier >= 2 ? LIGHTER_CLOUDS[q] || q : q); }
    if (W.setShadowShed) W.setShadowShed(L >= 3);
    RJ.post.aoShed = L >= 4;
    RJ.post.bloomShed = L >= 5;
    if (RJ.fx) RJ.fx.thin = L >= 5 ? 0.45 : 0;
    const t = Math.max(PERF.tier, L >= 1 ? 1 : 0);
    if (RJ.ships) { RJ.ships.on = t < 3; if (t >= 3) RJ.ships.clear(); }
    if (RJ.life) RJ.life.tier = t;
    const sc = L > SHED_FX ? Math.max(resFloor(), 1 - (L - SHED_FX) * 0.05) : 1;
    if (Math.abs(sc - PERF.scale) > 0.001) { PERF.scale = sc; applyPixelRatio(); }
  }
  /** Does shed step L change anything on the current preset? (Medium and Smooth have no AO, Low has no clouds or
   * shadows...) Steps that wouldn't are skipped so the controller never waits on a no-op. */
  function stepUseful(L) {
    const S = RJ.settings, W = RJ.world;
    if (L === 2) return !!(RJ.clouds && RJ.clouds.ok) && S.volClouds !== false && RJ.post.enabled && S.quality !== "low";
    if (L === 3) return !!(W.sun && W.sun.castShadow && W.Q && W.Q.shadow);
    if (L === 4) return S.ao !== false && (S.ao === true || S.quality === "high" || S.quality === "ultra");
    if (L === 5) return true; // bloom and particle count
    return true;
  }
  PERF.shedList = () => { const a = SHED_NAMES.slice(0, Math.min(PERF.shed, SHED_FX)).filter((n, i) => stepUseful(i + 1)); if (PERF.shed > SHED_FX) a.push("resolution " + Math.round(PERF.scale * 100) + "%"); return a; };
  function setAutoTier(q) {
    if (q === RJ.gfxPreset()) return;
    RJ.setGfxPreset(q); RJ.settings.autoQ = q; RJ.saveSettings();
    RJ.applyGraphics(); applyShed();
    if (RJ.settings.perfOverlay || RJ.settings.showFps) RJ.ui.toast("Auto graphics: " + q[0].toUpperCase() + q.slice(1), 2500);
  }
  const TIERS = ["low", "smooth", "medium", "high", "ultra"];
  /** Read the GPU name and spot integrated graphics (they start on a lighter Smooth step). */
  PERF.detectGPU = function (r) {
    try {
      const gl = r.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info");
      PERF.gpu = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || "");
    } catch (e) { PERF.gpu = ""; }
    const g = PERF.gpu;
    const discrete = /NVIDIA|GeForce|Quadro|RTX|GTX|Radeon\s*(RX|Pro|R9|R7|HD\s*[5-9]\d{3})|Arc\s*A\d/i.test(g);
    PERF.igpu = !discrete && /Intel|Iris|UHD|HD Graphics|Apple|Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics|Mali|Adreno|PowerVR/i.test(g);
    if (PERF.igpu && RJ.gfxPreset() === "smooth" && !PERF.shed) PERF.shed = 2; // far detail and clouds start light; they come back if there's headroom
  };
  function perfTick(now, frameMs) {
    PERF.n++;
    PERF.hist[PERF.hi = (PERF.hi + 1) % PERF.hist.length] = frameMs;
    if (now - PERF.t0 < 500) return;
    PERF.fps = (PERF.n * 1000) / (now - PERF.t0); PERF.ms = (now - PERF.t0) / PERF.n; PERF.n = 0; PERF.t0 = now;
    const target = perfTarget(), S = RJ.settings;
    const flying = RJ.state.mode === "playing";
    // Auto: a short benchmark over the first seconds of the first flight of the session
    if (S.gfxAuto && flying && PERF.bench !== "done") {
      const B = PERF.bench || (PERF.bench = { t: 0, f: [] });
      B.t += 0.5;
      if (B.t > 2) B.f.push(PERF.fps); // skip the first 2 s (shader compiles, streaming)
      if (B.f.length >= 6) {
        const fps = B.f.slice().sort((x, y) => x - y)[B.f.length >> 1];
        const i = TIERS.indexOf(RJ.gfxPreset());
        const gpu = RJ.prof && RJ.prof.gpuTotal;
        if (fps < target * 0.7 && i > 0) { setAutoTier(TIERS[i - 1]); B.t = 0; B.f = []; }
        else if (fps < target * 0.88 && i > 0) { setAutoTier(TIERS[i - 1]); PERF.bench = "done"; }
        else {
          // only step up when a GPU timer says there's lots of headroom (a capped frame rate can't tell)
          const home = TIERS.indexOf(RJ.isTouch ? "medium" : "smooth"); // with no GPU timer, smooth frames only earn the way back to the usual preset
          if (fps >= target * 0.97 && i < 4 && ((gpu && gpu < 1000 / target * 0.4) || (!gpu && i < home))) setAutoTier(TIERS[i + 1]);
          PERF.bench = "done";
        }
      }
    }
    if (S.dynRes !== false && flying) {
      const gpu = PROF.on && PROF.gview ? PROF.gpuTotal : 0;
      const slow = PERF.fps < target * 0.9;
      const good = PERF.fps >= target * 0.97 && !(gpu && gpu > (1000 / target) * 0.8);
      if (slow) { PERF.lowT += 0.5; PERF.highT = 0; } else if (good) { PERF.highT += 0.5; PERF.lowT = 0; } else { PERF.lowT = PERF.highT = 0; }
      PERF.calmT += 0.5;
      if (PERF.calmT >= 60) { PERF.calmT = 0; for (const k in PERF.wait) PERF.wait[k] = Math.max(3, PERF.wait[k] / 2); } // relax the hysteresis
      if (PERF.lowT >= 1.5 && PERF.shed < SHED_MAX()) {
        PERF.shed++; while (PERF.shed < SHED_FX && !stepUseful(PERF.shed)) PERF.shed++;
        PERF.lowT = 0; PERF.calmT = 0;
        // this step came back less than 10 s ago and was too much: wait twice as long before trying it again
        if (now - (PERF.upAt[PERF.shed] || -1e9) < 10000) PERF.wait[PERF.shed] = Math.min(40, (PERF.wait[PERF.shed] || 3) * 2);
        applyShed();
      } else if (PERF.lowT >= 3 && S.gfxAuto && PERF.bench === "done" && TIERS.indexOf(RJ.gfxPreset()) > 0) { PERF.lowT = 0; PERF.shed = SHED_FX - 1; setAutoTier(TIERS[TIERS.indexOf(RJ.gfxPreset()) - 1]); }
      else if (PERF.shed > 0 && PERF.highT >= (PERF.wait[PERF.shed] || 3)) { PERF.upAt[PERF.shed] = now; PERF.shed--; while (PERF.shed > 0 && PERF.shed <= SHED_FX && !stepUseful(PERF.shed)) PERF.shed--; PERF.highT = 0; applyShed(); }
    } else if (PERF.shed && S.dynRes === false) { PERF.shed = 0; applyShed(); }
    if (!PERF.el) {
      PERF.el = document.createElement("div"); PERF.el.id = "fps"; document.body.appendChild(PERF.el);
      const st = document.createElement("style");
      st.textContent = "#fps.perf-ov{font:12px/1.35 ui-monospace,Menlo,Consolas,monospace;text-align:left;background:rgba(8,12,18,.82);color:#e8eef5;padding:8px 10px;border-radius:6px;pointer-events:none;max-width:calc(100vw - 32px)}#fps.perf-ov table{border-collapse:collapse;margin:4px 0}#fps.perf-ov td,#fps.perf-ov th{padding:0 6px;text-align:right;font-weight:400}#fps.perf-ov td:first-child{text-align:left;padding-left:0}#fps.perf-ov th{opacity:.6}#fps.perf-ov small{opacity:.7;display:block}#fps.perf-ov canvas{display:block;width:240px;height:48px;margin:4px 0}";
      document.head.appendChild(st);
    }
    const showO = !!S.perfOverlay;
    PERF.el.hidden = !S.showFps && !showO;
    PERF.el.classList.toggle("perf-ov", showO);
    if (showO) { PERF.el.innerHTML = RJ.prof.report(); drawGraph(PERF.el.querySelector("canvas"), target); }
    else if (S.showFps) PERF.el.textContent = `${Math.round(PERF.fps)} FPS · ${PERF.ms.toFixed(1)} ms${PERF.scale < 1 ? ` · res ${Math.round(PERF.scale * 100)}%` : ""}`;
  }
  /** Frame-time graph for the overlay: the last 150 frames, with lines at the target and at 2x the target. */
  function drawGraph(cv, target) {
    if (!cv) return;
    const w = 240, h = 48, k = 2; cv.width = w * k; cv.height = h * k;
    const g = cv.getContext("2d"); g.scale(k, k);
    const budget = 1000 / target, top = budget * 3, y = (ms) => h - Math.min(1, ms / top) * h;
    g.fillStyle = "rgba(255,255,255,.06)"; g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(120,220,140,.7)"; g.beginPath(); g.moveTo(0, y(budget)); g.lineTo(w, y(budget)); g.stroke();
    g.strokeStyle = "rgba(240,180,80,.6)"; g.beginPath(); g.moveTo(0, y(budget * 2)); g.lineTo(w, y(budget * 2)); g.stroke();
    const n = PERF.hist.length, bw = w / n;
    for (let i = 0; i < n; i++) {
      const ms = PERF.hist[(PERF.hi + 1 + i) % n]; if (!ms) continue;
      g.fillStyle = ms > budget * 2 ? "#ff6b5a" : ms > budget * 1.15 ? "#f5c04a" : "#7fd6ff";
      const yy = y(ms); g.fillRect(i * bw, yy, Math.max(1, bw - 0.3), h - yy);
    }
  }
  function applyTier() { applyShed(); }
  RJ.perf.applyTier = applyTier;
  RJ.perf.applyShed = applyShed;
  RJ.perf.applyPixelRatio = () => applyPixelRatio();
  function applyPixelRatio() {
    const cap = RJ.pixelCap(RJ.settings.quality), pr = cap * PERF.scale, dpr = window.devicePixelRatio || 1;
    renderer.setPixelRatio(pr);
    // rendering below the screen's density: a little extra sharpening hides the upscale
    RJ.post.sharpBoost = pr < dpr * 0.95 ? 0.15 : 0;
    resize();
  }

  /* ---------- performance overlay: per-pass cost, GPU timer queries where the browser has them, CPU otherwise ----------
   * Passes nest (the shadow map renders inside the world pass, jets inside both): time is charged to the innermost
   * open pass, so the numbers add up to the frame. Jets and beasts are timed draw by draw while the overlay is open. */
  const PROF = { on: false, stack: [], sum: {}, gsum: {}, frames: 0, view: null, gview: null, t0: 0, pend: [], pool: [], q: null, gpuTotal: 0 };
  RJ.prof = PROF;
  PROF.init = function (r) {
    const gl = r.getContext(); PROF.gl = gl;
    PERF.detectGPU(r);
    const gl2 = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
    try { PROF.ext = gl2 ? gl.getExtension("EXT_disjoint_timer_query_webgl2") : null; } catch (e) { PROF.ext = null; }
    const wrap = (obj, fn, name) => { if (!obj || typeof obj[fn] !== "function") return; const f = obj[fn]; obj[fn] = function () { if (!PROF.on) return f.apply(this, arguments); PROF.begin(name); try { return f.apply(this, arguments); } finally { PROF.end(); } }; };
    wrap(r.shadowMap, "render", "Shadows");
    wrap(RJ.world, "renderBackdrop", "Sky & horizon");
    wrap(RJ.world, "renderReflection", "Water reflection");
    wrap(RJ.world, "renderCloudShadow", "Cloud shadows");
    wrap(RJ.clouds, "render", "Volumetric clouds");
    wrap(RJ.fx, "update", "Particles (sim)");
  };
  function segStart(name) {
    PROF.segT = performance.now();
    if (PROF.ext) { const q = PROF.pool.pop() || PROF.gl.createQuery(); PROF.gl.beginQuery(PROF.ext.TIME_ELAPSED_EXT, q); PROF.q = q; PROF.qn = name; }
  }
  function segEnd() {
    const name = PROF.stack[PROF.stack.length - 1];
    PROF.sum[name] = (PROF.sum[name] || 0) + performance.now() - PROF.segT;
    if (PROF.q) { PROF.gl.endQuery(PROF.ext.TIME_ELAPSED_EXT); PROF.pend.push([PROF.q, name]); PROF.q = null; }
  }
  PROF.begin = function (name) { if (!PROF.on) return; if (PROF.stack.length) segEnd(); PROF.stack.push(name); segStart(name); };
  PROF.end = function () { if (!PROF.on || !PROF.stack.length) return; segEnd(); PROF.stack.pop(); if (PROF.stack.length) segStart(PROF.stack[PROF.stack.length - 1]); };
  function hookActors() {
    // time each jet / beast draw (main pass and shadow pass) while the overlay is open
    const roots = [];
    if (RJ.combat && RJ.combat.aircraft) for (const a of RJ.combat.aircraft) if (a && a.mesh) roots.push(a.mesh);
    const gm = RJ.game.mode;
    if (gm && gm.beast && gm.beast.root) roots.push(gm.beast.root);
    for (const r of roots) r.traverse((o) => {
      if (!o.isMesh || o.userData._profHook) return;
      const b = o.onBeforeRender, a = o.onAfterRender;
      o.onBeforeRender = function () { PROF.begin("Jets & beasts"); return b.apply(this, arguments); };
      o.onAfterRender = function () { const r2 = a.apply(this, arguments); if (PROF.stack[PROF.stack.length - 1] === "Jets & beasts") PROF.end(); return r2; };
      o.userData._profHook = true;
    });
  }
  PROF.frameStart = function () {
    // on for the overlay, and during Auto's benchmark (its GPU timings tell whether there's headroom for a higher preset)
    PROF.on = !!RJ.settings.perfOverlay || (RJ.settings.gfxAuto && PERF.bench !== "done" && RJ.state.mode === "playing" && !!PROF.ext);
    if (!PROF.on) { PROF.stack.length = 0; if (renderer.info.autoReset === false) renderer.info.autoReset = true; return; }
    renderer.info.autoReset = false; renderer.info.reset(); // count every draw of the frame, not just the last pass
    if (!PROF.view) PROF.t0 = performance.now();
    PROF.frames++;
    PROF.frameT = performance.now();
    PROF.begin("Game logic & HUD");
  };
  PROF.frameEnd = function () {
    if (!PROF.on) return;
    while (PROF.stack.length) PROF.end();
    // collect finished GPU timings
    const gl = PROF.gl, ext = PROF.ext;
    if (ext) {
      const disjoint = gl.getParameter(ext.GPU_DISJOINT_EXT);
      while (PROF.pend.length) {
        const [q, name] = PROF.pend[0];
        if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
        PROF.pend.shift();
        if (!disjoint) PROF.gsum[name] = (PROF.gsum[name] || 0) + gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6;
        PROF.pool.push(q);
      }
      if (PROF.pend.length > 4000) { PROF.pend.forEach(([q]) => PROF.pool.push(q)); PROF.pend.length = 0; }
    }
    const now = performance.now();
    if (now - PROF.t0 > 1000) {
      const n = Math.max(1, PROF.frames);
      PROF.view = {}; for (const k in PROF.sum) PROF.view[k] = PROF.sum[k] / n;
      PROF.gview = null;
      if (ext) { PROF.gview = {}; let t = 0; for (const k in PROF.gsum) { PROF.gview[k] = PROF.gsum[k] / n; t += PROF.gview[k]; } PROF.gpuTotal = t; }
      const info = renderer.info.render; PROF.calls = info.calls; PROF.tris = info.triangles;
      PROF.sum = {}; PROF.gsum = {}; PROF.frames = 0; PROF.t0 = now;
      hookActors();
    }
  };
  const ORDER = ["Sky & horizon", "World (terrain, city, trees)", "Shadows", "Water reflection", "Cloud shadows", "Volumetric clouds", "Effects & particles", "Particles (sim)", "Jets & beasts", "Cockpit", "Post-processing", "Game logic & HUD"];
  PROF.report = function () {
    const esc = (t) => String(t).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
    const g = PROF.gview, c = PROF.view || {};
    const keys = ORDER.filter((k) => (g && g[k] != null) || c[k] != null);
    for (const k in c) if (!keys.includes(k)) keys.push(k);
    const pre = RJ.gfxPreset(), preN = pre[0].toUpperCase() + pre.slice(1), tier = RJ.settings.gfxAuto ? `Auto · ${preN}` : preN;
    const db = renderer.getDrawingBufferSize(PROF._v2 || (PROF._v2 = new THREE.Vector2())), dpr = window.devicePixelRatio || 1;
    const tgt = +RJ.settings.fpsLimit || 0, shed = PERF.shedList();
    let h = `<b>${Math.round(PERF.fps)} FPS</b> · ${PERF.ms.toFixed(1)} ms · ${esc(tier)} · target ${tgt ? tgt : "unlimited"}`;
    h += `<canvas></canvas>`;
    h += `<small>Render ${db.x}×${db.y} · ${renderer.getPixelRatio().toFixed(2)}x of screen's ${dpr.toFixed(2)}x (${Math.round((renderer.getPixelRatio() / dpr) * 100)}%)</small>`;
    h += `<small>Shed: ${shed.length ? esc(shed.join(", ")) : "nothing"}${RJ.settings.dynRes === false ? " (adaptive off)" : ""}</small>`;
    h += `<small>GPU: ${esc(PERF.gpu || "unknown")}${PERF.igpu ? " (integrated)" : ""}</small>`;
    h += `<table><tr><th></th><th>${g ? "GPU ms" : ""}</th><th>CPU ms</th></tr>`;
    for (const k of keys) if (Math.max(g && g[k] || 0, c[k] || 0) >= 0.01) h += `<tr><td>${esc(k)}</td><td>${g && g[k] != null ? g[k].toFixed(2) : g ? "–" : ""}</td><td>${c[k] != null ? c[k].toFixed(2) : "–"}</td></tr>`;
    if (g) h += `<tr><td><b>GPU total</b></td><td><b>${PROF.gpuTotal.toFixed(2)}</b></td><td></td></tr>`;
    h += `</table><small>${g ? "GPU: timer queries" : "No GPU timer in this browser: CPU submit times shown"} · ${RJ.fmtInt(PROF.calls || 0)} draws · ${RJ.fmtInt(PROF.tris || 0)} tris · ${esc(RJ.keyLabel(RJ.settings.keys.perf || "f3"))} to close</small>`;
    return h;
  };
  /** Frame-rate cap: true when this animation frame should run. Skips display refreshes to hold 30 or 60 with an
   * even cadence (on a 144 Hz screen a 30 cap runs every 4th or 5th refresh and averages 30). */
  function pace(now) {
    const raw = now - (PERF.rafLast || 0); PERF.rafLast = now;
    if (raw > 2 && raw < PERF.vsync * 0.97) PERF.vsync = PERF.vsync * 0.9 + raw * 0.1; // learn the display interval from every refresh
    const lim = +RJ.settings.fpsLimit || 0;
    if (lim && 1000 / lim > PERF.vsync * 1.05) {
      const min = 1000 / lim;
      const el = now - PERF.last;
      if (el < min - Math.min(1.5, PERF.vsync * 0.4)) return false; // too early for the next frame at this cap
      PERF.last = el > min * 2 ? now : PERF.last + min; // keep an even cadence
    } else PERF.last = now;
    return true;
  }
  PERF.pace = pace; PERF.tick = perfTick; // test hooks
  function frame(now) {
    requestAnimationFrame(frame);
    now = now || performance.now();
    if (!pace(now)) return;
    if (RJ.glLost) { clock.getDelta(); return; } // GPU context gone: pause until the browser restores it
    const frameMs = clock.getDelta() * 1000;
    perfTick(now, frameMs);
    PROF.frameStart();
    const dt = Math.min(frameMs / 1000, 0.05);
    try { RJ.input.pollGamepad(); } catch (e) { /* ignore */ }
    const st = RJ.state.mode;
    try {
      // multiplayer keeps talking while paused, in a replay or in photo mode
      const gm = RJ.game.mode;
      if (st !== "playing" && gm && gm.netTick && (st === "paused" || st === "replay" || st === "photo")) gm.netTick(dt);
      if (st === "playing") playFrame(dt);
      else if (st === "paused") { if (RJ.ui.current === "scr-pause" && RJ.input.action("pause")) RJ.resume(); frozenFrame(); }
      else if (st === "results") { if (RJ.input.action("retry") && RJ.game.config && RJ.game.config.kind === "challenge") RJ.restartGame(); else frozenFrame(); }
      else if (st === "replay") RJ.replay.frame(dt);
      else if (st === "photo") RJ.photo.frame(dt);
      else if (st === "hangar") HV.render(dt);
      else if (st === "menu") menuFrame(dt);
      else if (st === "intro") { try { RJ.intro.frame(dt); } catch (e) { console.warn("Intro crashed; opening the lobby", e); try { RJ.intro.finish(true); } catch (e2) { RJ.state.mode = "menu"; RJ.ui.show("scr-main"); } } }
    } catch (e) { console.error(e); }
    if (st !== "hangar" && RJ.hangars) RJ.hangars.ambient(null);
    const musKey = st + (RJ.audio.ctx ? "+" : "") + (RJ.settings.muted ? "m" : "") + RJ.settings.musicVol + "|" + RJ.settings.master + "|" + (RJ.settings.musicSC || "");
    if (RJ.audio.music && musKey !== RJ._lastSt) { RJ.audio.music(st === "menu" || st === "hangar"); RJ._lastSt = musKey; }
    RJ.ui.tick(dt);
    if (RJ.input.action("perf")) { RJ.settings.perfOverlay = !RJ.settings.perfOverlay; RJ.saveSettings(); }
    PROF.frameEnd();
    RJ.input.endFrame();
  }

  addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || RJ.input.capture) return;
    const cur = RJ.ui.current;
    const back = { "scr-free": "free-back", "scr-fight": "fight-back", "scr-hangar": "hg-back", "scr-settings": "set-back", "scr-career": "car-back", "scr-chal": "chal-back", "scr-atlas": "atlas-back", "scr-mp": "mp-back", "scr-controls": "ctl-back", "scr-squad": "sq-back", "scr-csim": "cs-back", "scr-beasts": "bh-back", "scr-aces": "mu-back" }[cur];
    if (back && $(back)) { e.preventDefault(); $(back).click(); RJ.input.edges.delete("escape"); }
  });
  // start (or wake) sound on any gesture: kept registered, because a context can be suspended again later
  // (tab in the background, phone call, Bluetooth switch) and needs a fresh gesture to resume
  const wake = () => { RJ.audio.init(); if (RJ.audio.ctx && RJ.audio.ctx.state === "running" && RJ.audio._silent && !RJ.audio._silent.paused) return; RJ.audio.unlock && RJ.audio.unlock(); };
  ["pointerdown", "keydown", "touchend", "click"].forEach((ev) => addEventListener(ev, wake, { passive: true }));
  document.addEventListener("visibilitychange", () => { if (!document.hidden && RJ.audio.ctx && RJ.audio.ctx.state !== "running") RJ.audio.ctx.resume().catch(() => {}); });
  // a muted game or a zero master volume looks exactly like broken sound: say so once at start-up
  setTimeout(() => { if (RJ.settings.muted) RJ.ui.toast("Sound is muted · press " + RJ.keyLabel(RJ.settings.keys.mute) + " (or Settings ▸ Audio) to turn it on", 7000); else if (!(RJ.settings.master > 0)) RJ.ui.toast("Master volume is at 0 · raise it in Settings ▸ Audio", 7000); }, 2500);
  // multiplayer scoreboard: hold Tab in a match
  const board = (show) => {
    const el = $("mp-board"), m = RJ.game.mode;
    if (!show || !m || !m.mp || RJ.state.mode !== "playing") { el.hidden = true; return; }
    const rows = m.scoreRows ? m.scoreRows() : [];
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    el.innerHTML = `<table><tr><th>Pilot</th>${m.cfg.mode === "team" ? "<th>Team</th>" : ""}<th>K</th><th>D</th></tr>${rows.map((r) => `<tr class="${r.me ? "me" : ""}"><td>${esc(r.nm)}</td>${m.cfg.mode === "team" ? `<td>${r.team}</td>` : ""}<td>${r.k}</td><td>${r.d}</td></tr>`).join("")}</table>`;
    el.hidden = false;
  };
  addEventListener("keydown", (e) => { if (e.key === "Tab" && RJ.game.mode && RJ.game.mode.mp && RJ.state.mode === "playing") { e.preventDefault(); board(true); } });
  addEventListener("keyup", (e) => { if (e.key === "Tab") board(false); });

  /** The start-up airshow's venue: a stretch of open coast (away from the cities and landmarks) where an air
   * station can be laid along the shore, runway parallel to the sea. Returns the natural waterline point and the
   * sea / shore directions. The terrain generator's coasts are steep, so the airbase pad does the levelling. */
  function findShowCoast() {
    const g = (x, z) => RJ.world.terrainHeight(x, z), TAU = Math.PI * 2; // below 0 out at sea
    const cities = Object.values((RJ.cities && RJ.cities.sites) || {});
    const sites = (RJ.world.sites || []).filter((q) => q && q.x != null);
    for (let r = 3000; r <= 70000; r += 1000) {
      const n = Math.round((TAU * r) / 900);
      let best = null;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, h = g(x, z);
        if (h < 0.5 || h > 60) continue;
        let sea = null;
        for (let j = 0; j < 16 && !sea; j++) { const b = (j / 16) * TAU, dx = Math.cos(b), dz = Math.sin(b); if (g(x + dx * 400, z + dz * 400) < -6 && g(x + dx * 900, z + dz * 900) < -12 && g(x + dx * 2500, z + dz * 2500) < -15) sea = { dx, dz }; }
        if (!sea) continue;
        const px = -sea.dz, pz = sea.dx;
        let ok = true, hi = 0;
        for (let aa = -1900; aa <= 1900 && ok; aa += 380) {
          const qx = x + px * aa, qz = z + pz * aa;
          if (g(qx + sea.dx * 450, qz + sea.dz * 450) > -3) ok = false;           // open water all along the show line
          for (const ss of [-250, -520, -800]) hi = Math.max(hi, g(qx + sea.dx * ss, qz + sea.dz * ss));
        }
        if (!ok || hi > 260) continue;
        let near = 1e9; for (const c of cities) near = Math.min(near, Math.hypot(c.x - x, c.z - z));
        if (near < 17000) continue;
        if (sites.some((q) => Math.hypot(q.x - x, q.z - z) < (q.r || q.len || 1500) + 3500)) continue;
        const sc = hi + Math.abs(near - 22000) / 200;
        if (!best || sc < best.sc) best = { x, z, sx: sea.dx, sz: sea.dz, px, pz, sc };
      }
      if (best) return best;
    }
    return null;
  }

  /* ======================= BOOT ======================= */
  /** No 3D graphics in this browser: say so, and how to turn them on. */
  function noWebGL() {
    const el = $("load-text"), bar = document.querySelector("#scr-loading .loadbar"); if (bar) bar.hidden = true;
    el.innerHTML = "<b>This browser has 3D graphics (WebGL) turned off, so the game can't start yet. This usually fixes it:</b>" +
      ["Close the browser completely, open it again and reload this page.", "Use an up-to-date Chrome or Edge.",
        "In the browser's settings, search for <b>graphics acceleration</b>, turn it on and restart the browser.",
        "Still nothing? Update the computer (Windows Update also brings graphics drivers), then restart it."].map((t, i) => `<span style="display:block;margin-top:8px">${i + 1}. ${t}</span>`).join("") +
      '<span style="display:block;margin-top:12px">To check it, open <b>get.webgl.org</b>: a spinning cube means it works.</span>';
    el.style.cssText = "text-align:left;line-height:1.45;padding:14px 18px;border-radius:6px;background:rgba(10,8,20,.72)";
  }

  async function boot() {
    if (typeof THREE === "undefined") { $("load-text").textContent = "The 3D engine didn't load. Check your connection and reload."; return; }
    const canvas = $("gl");
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
      if (THREE.LinearSRGBColorSpace) renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // r128 output (three-boot.js keeps r128's look)
    } catch (e) { noWebGL(); return; }
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // the graphics driver can drop the WebGL context (out of GPU memory, a driver reset, sleep): keep the game alive,
    // let three.js rebuild on restore, and offer a reload if the browser never gives the context back
    let lostT = 0;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault(); lostT = Date.now(); RJ.glLost = true;
      if (RJ.ui && RJ.ui.toast) RJ.ui.toast("Graphics reset by the browser. Recovering…", 4000);
      setTimeout(() => { if (lostT && Date.now() - lostT >= 4500 && RJ.ui && RJ.ui.toast) RJ.ui.toast('The graphics card didn\'t come back. <button class="ghost small" onclick="location.reload()">Reload the game</button>', 60000); }, 5000);
    }, false);
    canvas.addEventListener("webglcontextrestored", () => { lostT = 0; RJ.glLost = false; if (RJ.ui && RJ.ui.toast) RJ.ui.toast('Graphics are back. If the view stays dark: <button class="ghost small" onclick="location.reload()">Reload the game</button>', 15000); }, false);
    scene = new THREE.Scene(); RJ.scene = scene;
    camera = new THREE.PerspectiveCamera(RJ.settings.fov, innerWidth / innerHeight, 0.5, 20000); RJ.camera = camera;
    camera.layers.enable(1); camera.layers.enable(RJ.LATE); camera.layers.enable(5); // 5: near-only city detail (skipped by the water reflection)
    RJ.renderer = renderer;
    /** Get a model ready to draw before it is added to the scene: shaders compile in the background where the browser
     *  supports it (three's compileAsync), and textures upload now, so a landmark streaming in mid-flight doesn't hitch. */
    RJ.warmUp = async function (obj) {
      try {
        obj.traverse((o) => { if (!o.isMesh) return; for (const m of [].concat(o.material)) for (const k in m) { const t = m[k]; if (t && t.isTexture && renderer.initTexture) renderer.initTexture(t); } });
        if (renderer.compileAsync) await renderer.compileAsync(obj, camera, RJ.world.scene);
      } catch (e) { /* compiles on first draw instead */ }
    };
    clock = new THREE.Clock();
    RJ.world.init(renderer, scene);
    RJ.world.camera = camera;
    RJ.post.init(renderer);
    RJ.clouds.init(renderer);
    RJ.fx.init(scene);
    RJ.prof.init(renderer);
    RJ.sonic.init(scene);
    RJ.combat.init(scene);
    RJ.hud.init($("hud"));
    HV.init();
    initCockpit();
    RJ.ui.init();
    RJ.applyGraphics();
    if (RJ.settings.gfxSmoothNote) {
      // one-time note for players moved from Low or Medium to the new Smooth preset (core.js, graphics v4)
      setTimeout(() => { RJ.ui.toast("Graphics are now on <b>Smooth</b>: Medium's look with a steadier frame rate. Change it any time in Settings ▸ Graphics.", 7000); delete RJ.settings.gfxSmoothNote; RJ.saveSettings(); }, 4000);
    }
    addEventListener("resize", resize);
    wireEvents();
    frame();
    setLoad(0.02, "Surveying terrain and landmarks…");
    await new Promise((r) => setTimeout(r, 30));
    renderer.localClippingEnabled = true;
    try { RJ.atlas.ensure(); } catch (e) { console.warn("Atlas failed", e); }
    // the start-up cinematic is an airshow over Rio's beach; without it (invite links, ?nointro) the lobby opens in the mountains
    let intro = RJ.intro && !/[#&]join=|[?&]nointro/.test(location.hash + location.search);
    let reg = null, beach = null;
    const coast = intro && findShowCoast();
    if (coast) {
      // an air station along the shore: runway 250 m inland of the old cliff line; the pad levels the coast to 6 m and slopes into the sea
      const rx = coast.x - coast.sx * 250, rz = coast.z - coast.sz * 250, yaw = Math.atan2(-coast.px, -coast.pz);
      RJ.world.setAirbase({ x: rx, z: rz, dx: -Math.sin(yaw), dz: -Math.cos(yaw), yaw, len: 5000, halfW: 280, side: 0, elev: 6 });
      let d = 0; while (d < 1500 && RJ.world.ground(rx + coast.sx * d, rz + coast.sz * d) > 0.3) d += 3;
      const x = rx + coast.sx * d, z = rz + coast.sz * d, y = 6, crowdS = 190 - d; // crowd line: 190 m seaward of the runway
      beach = { x, z, y, crowdS, alongX: coast.px, alongZ: coast.pz, seaX: coast.sx, seaZ: coast.sz };
      // the crowd: 3,000 spectators along the waterfront apron, facing the sea
      beach.zone = { type: "airshow", x: x + coast.sx * crowdS, y, z: z + coast.sz * crowdS, r: 700, n: 3000, alongX: coast.px, alongZ: coast.pz, seaX: coast.sx, seaZ: coast.sz, length: 1300, depth: 70, heading: Math.atan2(coast.sx, coast.sz) };
      if (RJ.living && RJ.living.addZone) RJ.living.addZone(beach.zone);
      reg = { x: x + coast.sx * 300, z: z + coast.sz * 300, yaw };
      RJ.world.setEnvironment({ time: "golden", weather: "scattered" });
    }
    if (!reg) { intro = false; reg = RJ.world.findRegion("mountains"); }
    const pos = V3(reg.x, RJ.modes.highestAround(reg.x, reg.z, 2500, 4) + 450, reg.z);
    setLoad(0.1, "Generating terrain…");
    await RJ.world.prepare(pos, (p) => setLoad(0.1 + p * 0.9));
    makeShowcase(pos, reg.yaw);
    let lobbyOpen = false;
    const openLobby = () => {
      if (lobbyOpen) return; lobbyOpen = true;
      if (show.jets) { show.pass = 0; newPass(); }
      RJ.state.mode = "menu";
      RJ.ui.show("scr-main");
      RJ.ui.checkInvite();
    };
    // the new cinematic first; if it can't start on this machine (or throws), the classic one; else straight to the lobby
    const api = { jets: show.jets, delta: DELTA, beach, render: showRender, done: openLobby };
    const tryIntro = (X) => { if (!X || !X.start) return false; try { return !!X.start(api); } catch (e) { console.warn("Intro failed to start", e); try { X.active = false; if (X.finish) X.finish(true); } catch (e2) { /* torn down */ } return false; } };
    let started = intro && tryIntro(RJ.intro);
    if (intro && !started && RJ.introClassic && tryIntro(RJ.introClassic)) { RJ.intro = RJ.introClassic; started = true; }
    if (!started) openLobby();
  }
  boot();
})(window.RJ);

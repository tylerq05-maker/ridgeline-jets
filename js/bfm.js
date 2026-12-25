/* Jet City — the Merge Update, part 1: situational awareness for the player's dogfights.
 *   Padlock:      hold the camera key (V) to keep your eyes on your target: the chase camera looks past your jet at
 *                 him, the cockpit view turns your head (the HUD stays up, like a helmet display). Tap V still
 *                 changes the camera.
 *   Threat lock:  hold the target key (T) to lock whoever is the biggest danger to you right now (missile in the
 *                 air, locked on, on your six, nose on you); tap T still steps through targets.
 *   RWR:          the radar warning display: every radar that's looking at you, from where, whether it has locked
 *                 you and whether it has a missile in the air. Missile approach warnings show every inbound missile.
 *   Warnings:     "MISSILE · LAUNCH · 7 O'CLOCK" the moment one is fired at you, then a running range/clock line;
 *                 the warning tone speeds up and rises as the missile closes.
 *   Off-screen:   small arrows at the screen edge for bandits you can't see (your target keeps its big one).
 *   Target data:  a panel with type, pilot, range, closure, aspect, altitude and damage of your target.
 *   Rumble:       gamepad rumble on hits, near misses, blasts and the gun.
 * Pure read-only views of game state (combat.js owns the weapons); main.js calls in for keys, camera and tone. */
(function (RJ) {
  "use strict";
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), DEG = Math.PI / 180, TAU = Math.PI * 2;
  const B = (RJ.bfm = { padlock: false, padT: 0, vDown: false, vT: 0, tDown: false, tT: 0, launches: [], lastInc: new Set(), killbars: 0 });
  const tv = V3(), tv2 = V3(), tv3 = V3();
  const RED = "#ff5a4f", AMB = "#ffc04a", WHITE = "#e8f2ff";
  const alive = (a) => !!a && a.alive && a.state !== "dead";

  /* ---------------- geometry helpers ---------------- */
  /** Clock position (1..12) of a world point relative to the jet's nose, flat in the horizontal plane. */
  B.clock = function (pl, pos) {
    const f = tv.set(pl.fwd.x, 0, pl.fwd.z); if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
    const r = tv2.set(-f.z, 0, f.x);
    const dx = pos.x - pl.pos.x, dz = pos.z - pl.pos.z;
    const a = Math.atan2(dx * r.x + dz * r.z, dx * f.x + dz * f.z); // + = right
    let h = Math.round(((a / DEG) + 360) % 360 / 30) % 12;
    return h === 0 ? 12 : h;
  };
  /** Bearing (rad, + right) and elevation of a point relative to the jet's nose. */
  B.bearing = function (pl, pos) {
    const f = tv.set(pl.fwd.x, 0, pl.fwd.z); if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize();
    const dx = pos.x - pl.pos.x, dz = pos.z - pl.pos.z;
    return Math.atan2(dx * -f.z + dz * f.x, dx * f.x + dz * f.z);
  };
  /** Aspect angle: 0° = you're dead astern of him, 180° = nose to nose. side: which of his sides you're on. */
  B.aspect = function (pl, t) {
    const los = tv.copy(pl.pos).sub(t.pos).normalize();
    const tail = tv2.copy(t.fwd).negate();
    const aa = Math.acos(RJ.clamp(los.dot(tail), -1, 1)) / DEG;
    return { aa, side: los.dot(t.right) >= 0 ? "R" : "L" };
  };
  /** Antenna train angle: how far off your nose he is (deg). */
  B.ata = function (from, to) {
    const los = tv.copy(to.pos).sub(from.pos).normalize();
    return Math.acos(RJ.clamp(los.dot(from.fwd), -1, 1)) / DEG;
  };
  B.closure = function (pl, t) { return -tv.copy(t.vel).sub(pl.vel).dot(tv2.copy(t.pos).sub(pl.pos).normalize()); };

  /** How dangerous each bandit is to pl right now. */
  B.threatScore = function (pl, e) {
    if (!alive(e) || e.neutral || e.team === pl.team) return -1;
    let s = 0;
    for (const m of pl.incoming) if (m.owner === e) s += 100;
    if (e.target === pl) s += 20 + (e.locked ? 50 : 0);
    const d = e.pos.distanceTo(pl.pos);
    s += (1 - B.ata(e, pl) / 180) * 30 + 30 * Math.max(0, 1 - d / 10000);
    const h = B.clock(pl, e.pos);
    if (h >= 5 && h <= 7 && d < 3000) s += 25;
    return s;
  };
  B.threat = function (pl) {
    let best = null, bs = -1;
    for (const e of RJ.combat.enemiesOf(pl, true)) { const s = B.threatScore(pl, e); if (s > bs) { bs = s; best = e; } }
    return best;
  };

  /* ---------------- keys: tap / hold on V and T ---------------- */
  const HOLD_V = 0.26, HOLD_T = 0.33;
  /** Called once per frame by main.js. Returns { cycleCam } when the camera key was tapped. */
  B.keys = function (I, dt, pl, fight) {
    const out = { cycleCam: false };
    const gp = I.gp;
    // V: tap = next camera, hold = padlock
    const vEdge = I.pressed("camera");
    if (!vEdge && I.action("camera")) out.cycleCam = true; // gamepad / touch: a plain press
    if (vEdge) { B.vDown = true; B.vT = 0; }
    let want = false;
    if (B.vDown) {
      if (I.held("camera")) { B.vT += dt; if (B.vT > HOLD_V) want = true; }
      else { B.vDown = false; if (B.vT <= HOLD_V) out.cycleCam = true; }
    }
    if ((gp && gp.padlock) || (I.touch && I.touch.padlock)) want = true;
    if (want && !B.padlock && pl.alive) {
      if (fight && (!pl.target || !pl.target.alive)) { const t = B.threat(pl); if (t) { pl.target = t; pl.lockT = 0; pl.locked = false; } }
      if (pl.target && pl.target.alive) { B.padlock = true; B.padT = 0; RJ.emit("padlock", true); }
      else if (!B._noPad) { B._noPad = true; RJ.ui.flash("PADLOCK", "No target to padlock", 0.8); }
    }
    if (!want) { B._noPad = false; if (B.padlock) { B.padlock = false; RJ.emit("padlock", false); } }
    if (B.padlock && (!pl.alive || !pl.target || !pl.target.alive)) { B.padlock = false; RJ.emit("padlock", false); }
    if (B.padlock) B.padT += dt;
    // T: tap = next target, hold = lock the biggest threat
    if (fight) {
      if (I.pressed("target")) { B.tDown = true; B.tT = 0; B.tDone = false; }
      else if (I.action("target")) RJ.combat.cycleTarget(pl); // gamepad / touch
      if (B.tDown) {
        if (I.held("target")) {
          B.tT += dt;
          if (B.tT > HOLD_T && !B.tDone) { B.tDone = true; B.threatLock(pl); }
        } else { B.tDown = false; if (!B.tDone) RJ.combat.cycleTarget(pl); }
      }
      if (gp && gp.threat) B.threatLock(pl);
    } else { I.action("target"); B.tDown = false; }
    return out;
  };
  B.threatLock = function (pl) {
    const t = B.threat(pl);
    if (!t) { RJ.ui.flash("THREAT LOCK", "No bandits", 0.8); return; }
    if (pl.target !== t) { pl.target = t; pl.lockT = 0; pl.locked = false; }
    const d = t.pos.distanceTo(pl.pos);
    RJ.ui.flash("THREAT LOCK", `${t.spec.short} · ${B.clock(pl, t.pos)} o'clock · ${(d / 1000).toFixed(1)} km`, 1.1);
    RJ.audio.beep(1100, 0.06, 0.05);
  };
  B.reset = function () {
    B.padlock = false; B.vDown = false; B.tDown = false; B.launches.length = 0; B.lastInc.clear(); B.killbars = 0;
    B.dmgPulse = 0; B.urg = 0;
    const lb = document.getElementById("killbars"); if (lb) lb.classList.remove("on");
  };

  /* ---------------- padlock camera ---------------- */
  const _off = V3(), _upv = V3(), _look = V3(), _m4 = new THREE.Matrix4();
  /** Chase padlock: the camera sits behind your jet on the line from the target, so both stay in frame. */
  B.padChase = function (f, dt, outP, outQ, blendIn) {
    const t = f.target, d = f.vis.dims;
    const los = tv3.copy(t.pos).sub(f.pos); const dist = los.length(); los.divideScalar(Math.max(dist, 1));
    const back = (d.len * 1.3 + d.span * 0.3 + 6) * 1.35, upO = Math.max(3, d.height * 1.1 + d.len * 0.12);
    _upv.copy(f.up).lerp(tv.set(0, 1, 0), 0.6).normalize();
    const want = tv.copy(los).multiplyScalar(-back).addScaledVector(_upv, upO * 1.8);
    if (blendIn) _off.copy(want); else _off.lerp(want, 1 - Math.exp(-dt * 7));
    outP.copy(f.pos).add(_off);
    outP.y = Math.max(outP.y, RJ.world.ground(outP.x, outP.z) + 3);
    _look.copy(f.pos).addScaledVector(los, Math.min(dist, 220));
    outQ.setFromRotationMatrix(_m4.lookAt(outP, _look, _upv));
  };
  /** Cockpit padlock: head angles (yaw, pitch) toward the target in the jet's frame, limited by the seat. */
  const _iq = new THREE.Quaternion();
  B.padHead = function (f, camPos) {
    const rel = tv.copy(f.target.pos).sub(camPos).applyQuaternion(_iq.copy(f.mesh.quaternion).invert());
    let yaw = Math.atan2(-rel.x, -rel.z), pitch = Math.atan2(rel.y, Math.hypot(rel.x, rel.z));
    const lim = Math.abs(yaw) > 2.6;
    yaw = RJ.clamp(yaw, -2.6, 2.6); pitch = RJ.clamp(pitch, -1.0, 1.25);
    return { yaw, pitch, lim };
  };

  /* ---------------- warning tone urgency ---------------- */
  /** 0 (far / no missile) .. 1 (about to hit): shortest time-to-impact of the inbound missiles. */
  B.urgency = function (pl) {
    let tgo = 99;
    for (const m of pl.incoming) {
      const d = m.pos.distanceTo(pl.pos), cl = Math.max(60, (m.speed || 300) - tv.copy(pl.vel).dot(tv2.copy(pl.pos).sub(m.pos).normalize()));
      tgo = Math.min(tgo, d / cl);
    }
    return RJ.clamp(1 - (tgo - 1) / 9, 0, 1);
  };

  /* ---------------- gamepad rumble ---------------- */
  B.rumble = function (strong, weak, ms) {
    if (RJ.settings.rumble === false) return;
    let pads = [];
    try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return; }
    for (const p of pads || []) {
      if (!p || !p.connected) continue;
      const va = p.vibrationActuator;
      try {
        if (va && va.playEffect) va.playEffect("dual-rumble", { duration: ms || 120, strongMagnitude: RJ.clamp(strong, 0, 1), weakMagnitude: RJ.clamp(weak, 0, 1) });
        else if (p.hapticActuators && p.hapticActuators[0]) p.hapticActuators[0].pulse(RJ.clamp(strong, 0, 1), ms || 120);
      } catch (e) { /* not supported */ }
      break;
    }
  };
  const player = () => RJ.game && RJ.game.mode && RJ.game.mode.player;
  RJ.on("damage", (e) => { if (e.ac.isPlayer) B.rumble(0.45 + e.amount / 60, 0.6, 140 + e.amount * 3); });
  RJ.on("explosion", (e) => {
    const pl = player(); if (!pl || !pl.alive) return;
    const d = e.pos.distanceTo(pl.pos);
    if (d < 500) B.rumble((1 - d / 500) * 0.8 * (e.big || 1), (1 - d / 500), 260);
  });
  RJ.on("missile", (e) => { if (e.by && e.by.isPlayer) B.rumble(0.25, 0.5, 120); });
  RJ.on("hitmarker", () => B.rumble(0, 0.25, 50));
  RJ.on("destroyed", (d) => { if (d.by && d.by.isPlayer && d.ac !== d.by) B.rumble(0.6, 0.8, 420); });
  /** Near miss: a missile aimed at you that burst or went dead within ~70 m. */
  RJ.on("missileDefeated", (e) => {
    if (!e.target || !e.target.isPlayer) return;
    const d = e.msl.pos.distanceTo(e.target.pos);
    if (d < 120) { RJ.emit("nearMiss", { ac: e.target, d, msl: e.msl }); }
  });
  RJ.on("nearMiss", (e) => {
    B.rumble(0.7, 1, 300);
    if (RJ.camKick) RJ.camKick(0.7);
    RJ.audio.missileFlyby && RJ.audio.missileFlyby(e.d, 0);
  });
  // gun: a light buzz while the trigger is held (called from frame)
  let gunBuzz = 0;

  /* ---------------- per frame (main.js) ---------------- */
  B.frame = function (dt, pl, camMode) {
    if (!pl) return;
    // launch warnings: new missiles in pl.incoming
    for (const m of pl.incoming) {
      if (B.lastInc.has(m)) continue;
      B.lastInc.add(m);
      const h = B.clock(pl, m.owner ? m.owner.pos : m.pos);
      B.launches.push({ m, t: 0, h, kind: missileKind(m) });
      if (B.launches.length > 4) B.launches.shift();
    }
    if (B.lastInc.size > 40) { const keep = new Set(pl.incoming); for (const m of B.lastInc) if (!keep.has(m)) B.lastInc.delete(m); }
    for (let i = B.launches.length - 1; i >= 0; i--) { const L = B.launches[i]; L.t += dt; if (L.t > 3 && !pl.incoming.includes(L.m)) B.launches.splice(i, 1); }
    if (RJ.simple()) simpleHelp(dt, pl, camMode);
    // gun buzz
    if (pl.firing && pl.alive) { gunBuzz -= dt; if (gunBuzz <= 0) { gunBuzz = 0.1; B.rumble(0.08, 0.3, 110); } } else gunBuzz = 0;
    // kill-cam letterbox
    const kill = camMode === "kill";
    if (kill !== B._kb) {
      B._kb = kill;
      let lb = document.getElementById("killbars");
      if (!lb) { lb = document.createElement("div"); lb.id = "killbars"; lb.innerHTML = `<i></i><i></i><b></b>`; document.body.appendChild(lb); }
      lb.classList.toggle("on", kill);
      if (kill && B.lastKill) lb.querySelector("b").textContent = B.lastKill;
    }
  };
  /* ---------------- simple controls: help that appears by itself ---------------- */
  const seen = (() => { try { return JSON.parse(localStorage.getItem("rj-tips") || "{}"); } catch (e) { return {}; } })();
  function tip(id, title, sub) {
    if (seen[id]) return; seen[id] = 1;
    try { localStorage.setItem("rj-tips", JSON.stringify(seen)); } catch (e) { /* private window */ }
    RJ.ui.flash(title, sub, 3.2);
  }
  let offT = 0, autoPadT = 0, autoCool = 0;
  function simpleHelp(dt, pl, camMode) {
    const m = RJ.game.mode; if (!m || !pl.alive || m.spectator || !(m.kind === "fight" || m.armed)) return;
    // name the control the player is actually using: gamepad button, on-screen touch pad, or keyboard key
    const PAD = { flares: "X", missile: "B", guns: "A" }, TAP = { flares: "FLR", missile: "MSL", guns: "GUN" };
    const K = (verb, a) => RJ.input.active === "gamepad" ? `${verb} ${PAD[a]}` : RJ.isTouch ? `${verb === "Press" ? "Tap" : verb} ${TAP[a]}` : `${verb} ${RJ.keyLabel(RJ.settings.keys[a])}`;
    if (pl.incoming.length) tip("cm", "MISSILE INBOUND", `${K("Press", "flares")} for countermeasures, then turn hard`);
    if (pl.locked) tip("lock", "LOCKED ON", `${K("Press", "missile")} to fire a missile`);
    if (pl.target && pl.target.alive && pl.target.pos.distanceTo(pl.pos) < 1100) tip("guns", "IN GUN RANGE", `${K("Hold", "guns")}: put the circle on the target`);
    // a short automatic padlock when your target has been off screen for a while (chase view only)
    autoCool = Math.max(0, autoCool - dt);
    const t = pl.target, cam = RJ.camera;
    if (t && t.alive && cam && RJ.settings.autoCam && (RJ.isChaseCam ? RJ.isChaseCam(camMode) : camMode === "chase")) {
      const v = tv.copy(t.pos).project(cam), off = v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1;
      offT = off ? offT + dt : 0;
      if (!B.padlock && offT > 2.2 && autoCool <= 0 && t.pos.distanceTo(pl.pos) < 6000) { B.padlock = true; B.autoPad = true; autoPadT = 2.2; RJ.emit("padlock", true); if (RJ.view && RJ.view.cam) { RJ.view.cam.set(RJ.view.cam.mode); RJ.view.cam.padIn = true; } }
    }
    if (B.autoPad) {
      autoPadT -= dt;
      if (autoPadT <= 0 || !t || !t.alive) { B.padlock = false; B.autoPad = false; autoCool = 9; offT = 0; RJ.emit("padlock", false); if (RJ.view && RJ.view.cam) RJ.view.cam.set(RJ.view.cam.mode); }
    }
  }
  /** First flight with simple controls: the six keys you need, on one card. */
  B.howTo = function () {
    if (!RJ.simple() || seen.card || RJ.isTouch) return;
    seen.card = 1; try { localStorage.setItem("rj-tips", JSON.stringify(seen)); } catch (e) { /* none */ }
    const K = (a) => RJ.keyLabel(RJ.settings.keys[a]);
    const el = document.createElement("div"); el.id = "howto";
    el.innerHTML = `<b>HOW TO FIGHT</b><ul>
      <li><kbd>${K("pitchUp")}</kbd><kbd>${K("rollLeft")}</kbd><kbd>${K("pitchDown")}</kbd><kbd>${K("rollRight")}</kbd> fly</li>
      <li><kbd>${K("afterburner")}</kbd> afterburner</li><li><kbd>${K("guns")}</kbd> guns</li>
      <li><kbd>${K("missile")}</kbd> missile, when LOCK shows</li><li><kbd>${K("flares")}</kbd> countermeasures</li><li><kbd>${K("target")}</kbd> next target</li></ul>
      <small>Click to close · more keys in Settings → Controls → Pro</small>`;
    const st = document.createElement("style");
    st.textContent = `#howto{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:40;background:rgba(8,12,18,.86);border:1px solid rgba(141,255,176,.5);border-radius:10px;padding:18px 22px;color:#e8f2ff;font:14px/1.5 system-ui,sans-serif;min-width:260px;cursor:pointer;box-shadow:0 10px 40px rgba(0,0,0,.5)}
      #howto b{letter-spacing:.18em;color:#8dffb0}#howto ul{list-style:none;margin:10px 0;padding:0;display:grid;gap:6px}#howto kbd{display:inline-block;min-width:22px;text-align:center;margin-right:3px;padding:2px 6px;border:1px solid rgba(255,255,255,.35);border-bottom-width:2px;border-radius:4px;font:12px ui-monospace,monospace}#howto small{opacity:.65}`;
    document.head.appendChild(st); document.body.appendChild(el);
    const close = () => { el.remove(); st.remove(); };
    el.onclick = close; setTimeout(close, 9000);
  };
  RJ.on("destroyed", (d) => {
    if (d.by && d.by.isPlayer && d.ac !== d.by) {
      B.kills = (B.kills || 0) + 1;
      const n = ["ONE", "TWO", "THREE", "FOUR", "FIVE", "SIX", "SEVEN", "EIGHT", "NINE", "TEN"][Math.min(9, (RJ.game.mode && RJ.game.mode.kills ? RJ.game.mode.kills : B.kills) - 1)] || "";
      B.lastKill = `SPLASH ${n} · ${String(d.ac.callsign || "").replace(/\s*\(.*\)\s*/, "").toUpperCase() || "BANDIT"} · ${d.ac.spec.short}`;
    }
  });
  function missileKind(m) {
    const t = m.type || "";
    if (m.seeker) return m.seeker;
    return /ir|heat/.test(t) ? "ir" : "radar";
  }
  B.missileKind = missileKind;

  /* ---------------- launch zone (DLZ) ----------------
   * Fly the missile's own motor and drag model forward along the line of sight (combat.KIN) and ask how far it can
   * reach before it is too slow to hit: Rmax if he holds his course, NEZ ("no escape") if he turns tail and runs
   * the moment you fire, Rmin where the warhead can't arm. Recomputed a few times a second. */
  B.dlz = function (ac, t, kind) {
    const K = RJ.combat.kinFor && RJ.combat.kinFor(ac, kind);
    if (!K || !t) return null;
    const rr = RJ.rho((ac.pos.y + t.pos.y) * 0.5), los = tv.copy(t.pos).sub(ac.pos).normalize();
    const vAway = t.vel.dot(los), vt = Math.max(t.speed, 1), v0 = ac.speed;
    let v = v0, M = 0, rmax = 0, rne = 0, tt = 0;
    const top = K.top + v0 * 0.3, dtS = 0.1, climb = RJ.G0 * los.y;
    for (; tt < K.life; tt += dtS) {
      const thr = tt < K.burn ? (tt < K.boostT ? K.boost : K.sus) : 0;
      v += (thr - K.cd * rr * v * v - climb) * dtS;
      if (tt < K.burn) v = Math.min(v, top);
      M += v * dtS;
      if (tt > K.burn && v < Math.max(K.vmin, vt * 1.12)) break;
      rmax = Math.max(rmax, M - vAway * tt * 0.9);
      rne = Math.max(rne, M - vt * 1.05 * tt);
    }
    const sk = RJ.combat.seekerFor(ac, kind);
    return { rmax: Math.min(rmax, sk.range * 1.0), rmaxK: rmax, rne: Math.min(rne, rmax), rmin: K.rmin, range: sk.range };
  };
  let dlzT = 0, dlzC = null;
  function dlzFor(pl) {
    const t = pl.target; if (!t || !t.alive || !pl.spec.msl.n || pl.spec.x99) return null;
    const kind = RJ.combat.kindFor(pl, t); if (!kind) return null;
    const now = performance.now();
    if (!dlzC || dlzC.t !== t || dlzC.kind !== kind || now - dlzT > 250) { dlzC = Object.assign(B.dlz(pl, t, kind) || {}, { t, kind }); dlzT = now; }
    return dlzC;
  }
  B.dlzFor = dlzFor;

  // missile outcomes: tell the pilot what beat the missile (yours or his)
  const HOW = { flares: "Decoyed by flares", chaff: "Decoyed by chaff", notched: "Notched: lost in the Doppler blind spot", energy: "Out of energy", evaded: "Out-turned the seeker", unguided: "You looked away: it lost its guidance" };
  RJ.on("missileDefeated", (e) => {
    const pl = player(); if (!pl) return;
    if (e.target === pl) RJ.ui.flash("MISSILE DEFEATED", HOW[e.how] || "", 1.3);
    else if (e.by === pl && RJ.ui.feed) RJ.ui.feed(`Your ${pl._wpn && e.msl.prof ? pl._wpn.name : e.msl.seeker === "ir" ? "SRM" : "MRM"} missed · ${HOW[e.how] || "defeated"}`, "r");
    if (e.target === pl && RJ.companion && RJ.companion.coach) {
      if (e.how === "notched") RJ.companion.coach("cNotch", 40, 1, ["Lovely notch, sir. His radar never saw you.", "Beamed it beautifully. That missile's lost."], "notched a missile");
      if (e.how === "energy") RJ.companion.coach("cDrag", 40, 1, ["We outran it, sir. Out of puff.", "It's run out of energy. Dragging it was the right call."], "outran a missile");
      if (e.how === "chaff") RJ.companion.coach("cChaff", 40, 1, ["Chaff did the job.", "He's chasing the foil now, sir."], "chaffed a missile");
    }
  });
  RJ.on("gunsEmpty", (ac) => { if (ac.isPlayer) RJ.ui.flash("WINCHESTER GUNS", "Out of ammunition", 1.2, true); });
  RJ.on("overstress", (e) => {
    if (!e.ac.isPlayer) return;
    RJ.ui.flash(e.level >= 3 ? "STRUCTURAL FAILURE" : "OVERSTRESS", e.level === 1 ? "Airframe strained · G limit reduced" : e.level === 2 ? "Wings bent · ease the pull" : "The wings have folded", 1.8, true);
    if (RJ.camKick) RJ.camKick(0.6 * e.level);
    B.rumble(0.8, 1, 400);
    if (RJ.companion && RJ.companion.coach && e.level < 3) RJ.companion.coach("cOver" + e.level, 30, 3, e.level === 1 ? ["Over-G, sir! I heard that creak. Limiter back on, I'd suggest."] : ["We've bent the airframe, sir. She won't pull like she used to."], "overstressed the jet");
  });
  RJ.on("spin", (e) => {
    if (!e.ac.isPlayer) return;
    if (e.on) { RJ.ui.flash("SPIN", "Stick neutral, opposite rudder", 2.2, true); if (RJ.companion && RJ.companion.coach) RJ.companion.coach("cSpin", 20, 3, ["We're spinning, sir! Stick neutral and opposite rudder!", "Spin! Let go of the stick, kick the opposite rudder!"], "spun the jet"); }
    else RJ.ui.flash("SPIN RECOVERED", null, 1);
  });

  /* ---------------- HUD (hud.js calls this with its drawing helpers) ---------------- */
  B.hud = function (x, h) {
    const { W, Hh, proj, text, edgeArrow, pl, cam, C, small } = h;
    if (!pl.alive) return;
    const fight = RJ.game.mode && (RJ.game.mode.kind === "fight" || RJ.game.mode.armed);
    const blink = Math.floor(performance.now() / 250) % 2;
    // 1. off-screen bandits: small arrows at the edge (the target has its own big one)
    if (fight) {
      const list = [];
      for (const e of RJ.combat.enemiesOf(pl)) {
        if (e === pl.target) continue;
        const d = e.pos.distanceTo(pl.pos); if (d > 9000) continue;
        list.push({ e, d });
      }
      list.sort((a, b) => a.d - b.d);
      let n = 0;
      for (const { e, d } of list) {
        if (n >= 6) break;
        const p = proj(e.pos, cam); if (p.on) continue;
        n++;
        smallArrow(x, p, W, Hh, "rgba(255,90,79,0.78)", `${(d / 1000).toFixed(1)}`, text);
      }
    }
    // 2. radar warning display
    if (fight || pl.incoming.length) rwr(x, h, blink);
    // 3. launch warning
    let ly = Hh * 0.255;
    for (const L of B.launches) {
      if (!pl.incoming.includes(L.m)) continue;
      const m = L.m, d = m.pos.distanceTo(pl.pos), hr = B.clock(pl, m.pos);
      x.fillStyle = RED; x.strokeStyle = RED;
      if (L.t < 2.5) {
        // several launches at once: one line ("2 MISSILES"), shown for the newest
        const fresh = B.launches.filter((q) => q.t < 2.5 && pl.incoming.includes(q.m));
        if (fresh[fresh.length - 1] !== L) continue;
        if (blink || L.t < 0.6) text(`${fresh.length > 1 ? fresh.length + " MISSILES" : "MISSILE"} · LAUNCH · ${L.h} O'CLOCK`, W / 2, ly, "center", small ? 16 : 20);
      }
      else text(RJ.simple() ? `MISSILE  ${hr} O'CLOCK  ${(d / 1000).toFixed(1)} KM  ·  ${RJ.keyLabel(RJ.settings.keys.flares)} COUNTERMEASURES` : `${L.kind === "ir" ? "HEAT" : "RADAR"} MISSILE  ${hr} O'CLK  ${(d / 1000).toFixed(1)} KM`, W / 2, ly, "center", small ? 12 : 14);
      ly += small ? 20 : 24;
    }
    // 4. target data panel + launch zone
    if (pl.target && pl.target.alive && fight && !RJ.simple()) { tdBox(x, h); dlzBar(x, h, blink); }
    // energy coaching (Arthur): too slow in a fight, or a shot taken outside the zone
    if (fight && RJ.companion && RJ.companion.coach && pl.target && pl.target.alive) coach(pl);
    // 5. padlock tag
    if (B.padlock && pl.target) {
      x.fillStyle = AMB; text("PADLOCK", W / 2, Hh * 0.12 - (small ? 0 : 6), "center", small ? 12 : 14);
      const p = proj(pl.target.pos, cam);
      if (!p.on) edgeArrow(p, AMB, "");
    }
    x.fillStyle = C; x.strokeStyle = C;
  };

  /* The launch zone bar, right of the HUD centre: Rmax at the top, the no-escape zone, Rmin, and a caret for range. */
  function dlzBar(x, h, blink) {
    const { W, Hh, text, pl, small, C } = h;
    const z = dlzFor(pl); if (!z || !z.rmax) return;
    const t = pl.target, d = t.pos.distanceTo(pl.pos);
    const scale = Math.min(Math.max(z.rmaxK, z.range, d), Math.max(z.range * 1.35, d)) * 1.08, bh = small ? 110 : 150;
    const bx = W / 2 + (small ? 120 : 175), by = Hh / 2 + bh / 2; // bottom of the bar = 0 m
    const y = (r) => by - RJ.clamp(r / scale, 0, 1) * bh;
    x.save(); x.strokeStyle = C; x.fillStyle = C; x.lineWidth = 1.6;
    x.beginPath(); x.moveTo(bx, by); x.lineTo(bx, y(scale)); x.stroke();
    const tick = (r, lab, w) => { const yy = y(r); x.beginPath(); x.moveTo(bx - w, yy); x.lineTo(bx + w, yy); x.stroke(); if (lab) text(lab, bx + 10, yy + 4, "left", 10); };
    tick(z.rmax, "RMAX", 7);
    tick(z.rmin, "", 5);
    // no-escape zone: a thick bar
    x.lineWidth = 5; x.beginPath(); x.moveTo(bx, y(z.rne)); x.lineTo(bx, y(z.rmin)); x.stroke(); x.lineWidth = 1.6;
    text("NEZ", bx - 10, y(z.rne) + 4, "right", 10);
    // range caret with closure
    const yy = y(d), inNez = d <= z.rne && d >= z.rmin, inR = d <= z.rmax && d >= z.rmin;
    x.fillStyle = inNez ? "#ffffff" : inR ? C : AMB;
    x.beginPath(); x.moveTo(bx - 5, yy); x.lineTo(bx - 14, yy - 5); x.lineTo(bx - 14, yy + 5); x.closePath(); x.fill();
    text(pl._wpn && pl._wpn.p ? pl._wpn.name.split(" ")[0] : z.kind === "ir" ? "SRM" : "MRM", bx, by + 14, "center", 10);
    if (pl.locked) { if (inNez && blink) text("SHOOT", bx, y(scale) - 6, "center", 12); else if (inR) text("IN RNG", bx, y(scale) - 6, "center", 11); else if (d > z.rmax) text("OUT RNG", bx, y(scale) - 6, "center", 11); else text("MIN RNG", bx, y(scale) - 6, "center", 11); }
    x.restore();
  }
  let coachT = 0;
  function coach(pl) {
    const now = performance.now() / 1000; if (now - coachT < 1) return; coachT = now;
    const C2 = RJ.companion, F = pl.spec.flight, t = pl.target, d = t.pos.distanceTo(pl.pos);
    const corner = (F.corner || F.vstall * Math.sqrt(F.gmax) * 1.05) * (pl.massK ? 1 / Math.sqrt(pl.massK()) : 1);
    const ias = RJ.ias(pl.speed, pl.pos.y);
    if (d < 2500 && ias < corner * 0.7 && pl.g > 3) C2.coach("cSlow", 35, 1, ["You're well below corner speed, sir. Unload, get the speed back, then pull.", "Too slow to turn with him. Ease off and let her accelerate.", "We're bleeding energy. Ease the pull a touch."], "below corner speed");
    else if (d < 3000 && ias > corner * 1.6 && pl.g > 4) C2.coach("cFast", 40, 1, ["We're fast, sir. Throttle back a little and you'll turn tighter.", "Too much speed to turn with him. Bring it back towards corner."], "above corner speed");
    const z = dlzFor(pl);
    if (z && pl.locked && d < z.rne && d > z.rmin) C2.coach("cNez", 25, 1, ["He's in the no-escape zone. Fire.", "Inside the no-escape zone, sir. He can't outrun this one."], "target in the no-escape zone");
    for (const m of pl.incoming) {
      if (m.seeker === "radar" || m.seeker === "heavy") { C2.coach("cRadarM", 25, 2, ["Radar missile, sir. Turn it to your three or nine o'clock and pop chaff: notch it.", "That one's radar guided. Beam it and use chaff, not flares."], "radar missile inbound"); break; }
      if (m.seeker === "ir" && m.pos.distanceTo(pl.pos) < 2500) { C2.coach("cIrM", 25, 2, ["Heat seeker! Flares, and break into it.", "Infrared missile, sir. Flares, now, and turn hard."], "heat seeker inbound"); break; }
    }
  }

  function smallArrow(x, s, W, Hh, color, label, text) {
    let dx = s.vx, dy = -s.vy;
    if (!s.front && Math.hypot(dx, dy) < 1e-3) dy = 1;
    const a = Math.atan2(dy, dx), rx = W / 2 - 40, ry = Hh / 2 - 46;
    const px = W / 2 + Math.cos(a) * rx, py = Hh / 2 + Math.sin(a) * ry;
    x.save(); x.translate(px, py); x.rotate(a); x.fillStyle = color;
    x.beginPath(); x.moveTo(9, 0); x.lineTo(-5, -6); x.lineTo(-2, 0); x.lineTo(-5, 6); x.closePath(); x.fill(); x.restore();
    if (label) { x.fillStyle = color; text(label, px - Math.cos(a) * 20, py - Math.sin(a) * 16 + 4, "center", 10); }
  }

  /* RWR: classic "threat clock". Outer ring = radar looking at you, inner = locked, centre = missile in the air. */
  const SYM = (e) => { const s = (e.spec.short || e.id || "").replace(/[^0-9A-Z]/gi, ""); const n = s.match(/\d+/); return n ? n[0].slice(-2) : s.slice(0, 2).toUpperCase(); };
  function rwr(x, h, blink) {
    const { W, Hh, text, pl, small } = h;
    // wide screens: its own scope above the radar; narrow screens and touch: a threat ring around the radar scope
    const Rr = small ? 52 : 74, rox = RJ.isTouch ? W - Rr - 20 : Rr + 22, roy = RJ.isTouch ? Rr + 96 : Hh - Rr - 26;
    const own = W >= 1100 && !RJ.isTouch && pl.spec.radar && !RJ.simple();
    const R = own ? 56 : Rr + 16;
    const ox = own ? rox : rox, oy = own ? roy - Rr - R - 16 : roy;
    x.save();
    x.strokeStyle = h.C; x.lineWidth = 1;
    if (own) {
      x.fillStyle = "rgba(4,10,8,0.42)"; x.beginPath(); x.arc(ox, oy, R, 0, TAU); x.fill();
      x.globalAlpha = 0.5;
      x.beginPath(); x.arc(ox, oy, R, 0, TAU); x.stroke();
      x.beginPath(); x.arc(ox, oy, R * 0.55, 0, TAU); x.stroke();
      for (let k = 0; k < 12; k++) { const a = k * TAU / 12; x.beginPath(); x.moveTo(ox + Math.sin(a) * R * 0.92, oy - Math.cos(a) * R * 0.92); x.lineTo(ox + Math.sin(a) * R, oy - Math.cos(a) * R); x.stroke(); }
      x.globalAlpha = 1;
      x.fillStyle = h.C; text("RWR", ox, oy + R + 12, "center", 10);
    } else { x.globalAlpha = 0.35; x.setLineDash([3, 5]); x.beginPath(); x.arc(ox, oy, R, 0, TAU); x.stroke(); x.setLineDash([]); x.globalAlpha = 1; }
    let spikes = 0, locks = 0;
    for (const e of RJ.combat.enemiesOf(pl)) {
      const rr = e.spec.radar || 0; if (!rr) continue;
      const d = e.pos.distanceTo(pl.pos);
      const painting = e.target === pl && d < rr * 1.4;
      const mIn = pl.incoming.some((m) => m.owner === e && missileKind(m) === "radar");
      if (!painting && !mIn) continue;
      spikes++;
      const locked = e.target === pl && (e.locked || e.lockT > 0.5);
      if (locked) locks++;
      const a = B.bearing(pl, e.pos), r = own ? (mIn ? R * 0.3 : locked ? R * 0.55 : R * 0.82) : R;
      const px = ox + Math.sin(a) * r, py = oy - Math.cos(a) * r;
      const col = mIn ? RED : locked ? AMB : "#cfe3d6";
      x.fillStyle = col; x.strokeStyle = col; x.lineWidth = 1.4;
      if (mIn ? blink : true) text(SYM(e), px, py + 4, "center", small ? 10 : 11);
      if (locked || mIn) { x.beginPath(); x.moveTo(px, py - 9); x.lineTo(px + 9, py); x.lineTo(px, py + 9); x.lineTo(px - 9, py); x.closePath(); x.stroke(); }
      if (pl.target === e) { x.beginPath(); x.arc(px, py, 11, 0, TAU); x.stroke(); }
    }
    // missile approach warning: every inbound missile (heat seekers too), as a dot on the bearing
    for (const m of pl.incoming) {
      const a = B.bearing(pl, m.pos), d = m.pos.distanceTo(pl.pos), r = own ? RJ.clamp(d / 6000, 0.12, 1) * R * 0.95 : R + 8;
      x.fillStyle = RED; x.beginPath(); x.arc(ox + Math.sin(a) * r, oy - Math.cos(a) * r, blink ? 3.4 : 2.4, 0, TAU); x.fill();
    }
    if (own) { x.fillStyle = "#dfe"; x.beginPath(); x.moveTo(ox, oy - 4); x.lineTo(ox + 3, oy + 3); x.lineTo(ox - 3, oy + 3); x.closePath(); x.fill(); }
    const ly = own ? oy - R - 6 : RJ.isTouch ? oy + R + 14 : oy - R - 8;
    if (pl.incoming.length) { x.fillStyle = RED; if (blink) text("MISSILE", ox, ly, "center", small ? 10 : 12); }
    else if (locks) { x.fillStyle = AMB; text("LOCK", ox, ly, "center", small ? 10 : 12); }
    else if (spikes) { x.fillStyle = "#cfe3d6"; text("SPIKE", ox, ly, "center", small ? 10 : 11); }
    x.restore();
  }

  /* Target data box: everything about the man you're fighting. */
  function tdBox(x, h) {
    const { W, Hh, text, pl, small } = h;
    if (small && RJ.isTouch) return; // phones: the target box itself carries range, closure and aspect
    const t = pl.target, SU = RJ.speedUnit();
    const d = t.pos.distanceTo(pl.pos), asp = B.aspect(pl, t), vc = B.closure(pl, t) * SU[1];
    const dAlt = (t.pos.y - pl.pos.y) * 3.28084;
    const pilot = t.pilot ? [t.pilot.style && t.pilot.style.name, t.pilot.persona && t.pilot.persona.name].filter(Boolean).join(" · ").toUpperCase() : "";
    const ace = t.ace ? t.ace.name.toUpperCase() : "";
    const hp = Math.round(Math.max(0, t.hp) / t.maxHp * 100);
    const rows = [
      `TGT ${t.spec.short}${ace ? " · " + ace : ""}`,
      pilot ? `PILOT ${pilot}` : null,
      `RNG ${(d / 1000).toFixed(1)} KM`,
      `Vc ${vc >= 0 ? "+" : ""}${Math.round(vc)} ${SU[0]}`,
      `ASP ${Math.round(asp.aa)}${asp.side}`,
      `ALT ${dAlt >= 0 ? "+" : ""}${RJ.fmtInt ? RJ.fmtInt(Math.round(dAlt / 10) * 10) : Math.round(dAlt)} FT`,
      `DMG ${hp >= 95 ? "NONE" : 100 - hp + "%"}`,
      t.target === pl ? (t.locked ? "HE HAS YOU LOCKED" : "HE'S TRACKING YOU") : null
    ].filter(Boolean);
    const px = 18, py = Math.max(96, Hh * 0.17);
    x.save();
    x.fillStyle = "rgba(4,10,8,0.38)"; x.fillRect(px - 8, py - 15, 160, rows.length * 15 + 10);
    rows.forEach((r, i) => { x.fillStyle = i === rows.length - 1 && t.target === pl ? (t.locked ? RED : AMB) : i === 0 ? RED : h.C; text(r, px, py + i * 15, "left", 12); });
    x.restore();
  }
})(window.RJ);

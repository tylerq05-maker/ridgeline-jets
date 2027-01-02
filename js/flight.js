/* Ridgeline Jets — Aircraft entity and flight model.
 * Energy-based model: thrust vs. parasite/induced/wave drag along the flight path; lift turns the
 * velocity vector, limited by available lift (v/vstall)²·ρ and the airframe G limit. Gravity bends
 * the path, so stalls, energy bleed in hard turns and climbs/dives emerge naturally.
 * Ground state: takeoff roll, rotation, lift-off and landing on the gear. */
(function (RJ) {
  "use strict";
  // turbojets of the 1950s–60s that trail visible smoke at military power (J79 on the F-4, J57 on the B-52)
  const SMOKY = { f4: 1, b52: 1.3, x15: 0 };
  const V3 = RJ.V3, DEG = RJ.DEG;
  const AX = V3(1, 0, 0), AY = V3(0, 1, 0), AZ = V3(0, 0, 1), UP = V3(0, 1, 0);
  const WXA = {};
  const fallE = new THREE.Euler(), tq = new THREE.Quaternion(), tq2 = new THREE.Quaternion();
  const tv = V3(), tv2 = V3(), tv3 = V3();

  let uid = 1;
  const CTL = ["pitch", "roll", "yaw"];
  class Aircraft {
    constructor(id, opts = {}) {
      this.uid = uid++;
      this.id = id;
      this.spec = RJ.AIRCRAFT[id];
      this.team = opts.team || "blue";
      this.isPlayer = !!opts.player;
      this.callsign = opts.callsign || this.spec.short;
      this.mesh = RJ.buildAircraft(id, opts.livery);
      if ((opts.player || opts.custom) && RJ.custom) RJ.custom.apply(this.mesh, id); // your nose art, tail art and afterburner colour
      this.vis = this.mesh.userData;
      const d = this.vis.dims;
      this.radius = Math.max(d.len, d.span) * 0.36;
      this.belly = Math.max(1.2, d.height * 0.35);
      this.gearH = d.gearH || this.belly + 1.5;
      RJ.scene.add(this.mesh);
      this.pos = V3(); this.q = new THREE.Quaternion(); this.vel = V3();
      this.fwd = V3(0, 0, -1); this.up = V3(0, 1, 0); this.right = V3(1, 0, 0);
      this.speed = this.spec.flight.vmax * 0.5;
      this.throttle = 0.75; this.abLevel = 0;
      this.input = { pitch: 0, roll: 0, yaw: 0, thr: 0, thrAbs: null, ab: false, brake: false, guns: false };
      this.ctl = { pitch: 0, roll: 0, yaw: 0 };
      this.assist = opts.assist != null ? opts.assist : true;
      this.g = 1; this.aoa = 0; this.mach = 0; this.prevMach = 0; this.agl = 1000;
      this.boomArmed = false;
      this.hp = this.spec.hp; this.maxHp = this.spec.hp;
      this.alive = true; this.state = "flying";
      this.gearDown = false; this.gearT = 0; this.gearAuto = true;
      this.gunHeat = 0; this.gunCd = 0; this.overheated = false; this.firing = false;
      this.missiles = this.spec.msl.n || 0; this.flares = this.spec.flares || 0; this.bombs = this.spec.bombs || 0;
      this.mslCd = 0; this.flareCd = 0; this.bombCd = 0;
      this.target = null; this.lockT = 0; this.locked = false;
      this.lockedByT = 0; this.incoming = [];
      this.fuel = this.spec.flight.fuel || null;
      // engine core speed (0..1 of the thrust range) lags the throttle; fuel is real mass where the airframe has data
      this.spool = this.throttle; this.beta = 0;
      this.fuelKg = this.spec.flight.mFuel || 0;
      this.stats = { shots: 0, hits: 0, msl: 0, mslHits: 0, kills: 0, flares: 0, dmgTaken: 0, dmgDealt: 0 };
      this.lastHitBy = null; this.lastHitAt = -99;
      this.trailT = 0; this.fxT = 0; this.spin = V3();
      this.time = 0; this.heat = 0;
      RJ.setGear(this.mesh, 0);
    }

    place(pos, yaw, speed, opts = {}) {
      this.pos.copy(pos);
      this.q.setFromAxisAngle(UP, yaw);
      this.speed = speed != null ? speed : this.spec.flight.vmax * 0.45;
      this.ctl.pitch = this.ctl.roll = this.ctl.yaw = 0; this.gS = 1; this.trap = null;
      this.gV = 0; this.rollR = 0; this.betaV = 0; this.shakeV = 0; this.turb = 0; this.ail = 0; this.elevV = 0; this.aoa = 0; this.sweepT = this.spec.flight.sweepM ? this.sweepWant() : 0;
      this.gBent = 1; this.crashWhy = null; this.ostress = 0; this.osLv = 0; this.spinning = 0; this.overG = false;
      if (opts.ground) {
        this.state = "ground"; this.speed = 0; this.throttle = 0; this.gearDown = true; this.gearT = 1;
        this.pos.y = RJ.world.ground(pos.x, pos.z) + this.gearH + 0.35;
      } else { this.state = "flying"; this.gearDown = false; this.gearT = 0; }
      this.spool = opts.ground ? 0 : 0.8; this.beta = 0;
      RJ.setGear(this.mesh, this.gearT);
      this.updateBasis();
      this.vel.copy(this.fwd).multiplyScalar(this.speed);
      if (this.spec.flight.model && RJ.vehicles) RJ.vehicles.place(this, opts);
      this.syncMesh();
    }
    updateBasis() {
      this.fwd.set(0, 0, -1).applyQuaternion(this.q);
      this.up.set(0, 1, 0).applyQuaternion(this.q);
      this.right.set(1, 0, 0).applyQuaternion(this.q);
    }
    /** Swing wings (F-14, B-1B, Tu-160): the angle the air data computer asks for, 0 = spread, 1 = fully swept. */
    sweepWant() {
      const R = this.spec.flight.sweepM;
      return this.gearT > 0.1 ? 0 : RJ.smooth(R[0], R[1], this.mach || this.speed / RJ.soundSpeed(this.pos.y));
    }
    get bank() { return Math.atan2(-this.right.y, this.up.y); }
    get pitchAngle() { return Math.asin(RJ.clamp(this.fwd.y, -1, 1)); }
    get heading() { return (Math.atan2(this.fwd.x, -this.fwd.z) / DEG + 360) % 360; }
    get onGround() { return this.state === "ground"; }

    toggleGear() {
      if (this.spec.flight.model && RJ.vehicles) return RJ.vehicles.action(this, "gear"); // S-foils, wings, drive/fly
      if (this.alive && this.state === "flying") { this.gearDown = !this.gearDown; this.gearAuto = false; }
    }

    throttleAndFuel(dt) {
      const F = this.spec.flight, inp = this.input;
      if (inp.thrAbs != null) this.throttle = RJ.clamp(inp.thrAbs, 0, 1);
      else this.throttle = RJ.clamp(this.throttle + inp.thr * 0.7 * dt, 0, 1);
      if (inp.ab) this.throttle = Math.max(this.throttle, 0.98);
      // engine spool: a turbofan winds up slowly from idle (~4 s to military power) and quicker near the top;
      // props and rockets answer almost at once, big high-bypass fans are the laziest
      const e = F.eng, up = e === "rocket" ? 20 : e === "prop" ? 2.2 : e === "fan" ? 0.35 : 0.55, dn = e === "fan" ? 0.7 : 1.4;
      const tgt = this.fuelKg <= 0 && F.mFuel ? 0 : this.throttle;
      this.spool += (tgt - this.spool) * (1 - Math.exp(-dt * (tgt > this.spool ? up * (0.4 + 1.6 * this.spool) : dn)));
      // afterburner: lights only at military power, after a short light-off delay, and stages in over ~1.5 s
      const wantAB = inp.ab && F.ab > 0 && this.spool > 0.9 && !(F.mFuel && this.fuelKg <= 0);
      this.abT = wantAB ? (this.abT || 0) + dt : 0;
      this.abLevel = wantAB && this.abT > 0.35 ? Math.min(1, this.abLevel + dt * 0.75) : RJ.damp(this.abLevel, 0, 5, dt);
      if (this.fuel != null) {
        if (this.throttle > 0.03 && this.fuel > 0) this.fuel = Math.max(0, this.fuel - dt * this.throttle);
        else if (this.throttle <= 0.03) this.fuel = Math.min(F.fuel, this.fuel + dt * F.fuel / 30);
      }
    }
    /** Current mass (kg) and the thrust/drag scale relative to the calibration mass (half fuel). */
    massK() {
      const F = this.spec.flight;
      if (!F.mFuel) return 1;
      return (F.mEmpty + F.mFuel * 0.5) / (F.mEmpty + this.fuelKg);
    }
    thrustAcc(rho, v, dt) {
      const F = this.spec.flight, M = this.mach;
      if (F.glider) { this.fuelFlow = 0; return 0; } // wingsuit, paper plane: gravity is the only engine
      let dry = this.spool * F.mil * RJ.thrustFactor(F.eng, rho, v, F, false, M), wet = 0;
      if (F.ab > 0) wet = this.abLevel * (F.ab - F.mil) * RJ.thrustFactor(F.eng, rho, v, F, true, M);
      else if (this.input.ab) dry *= 1.08;
      if (this.fuel != null && this.fuel <= 0) { dry = 0; wet = 0; }
      // fuel flow from thrust: TSFC × thrust (kgf); afterburner fuel is ~2.5× as thirsty per kilogram of thrust
      if (F.mFuel && dt) {
        const mRef = F.mEmpty + F.mFuel * 0.5, kgf = (x) => x * mRef / RJ.G0;
        this.fuelFlow = (kgf(dry) * F.tsfc + kgf(wet) * F.tsfcAB) / 3600; // kg/s
        let use = this.fuelFlow * dt * (RJ.settings.fuelBurn != null ? RJ.settings.fuelBurn : 1);
        // combat modes keep a reserve so a long dogfight never ends in a flameout
        const floor = RJ.game && RJ.game.mode && RJ.game.mode.kind === "fight" ? F.mFuel * 0.25 : 0;
        this.fuelKg = Math.max(Math.min(this.fuelKg, Math.max(floor, this.fuelKg - use)), 0);
      }
      return (dry + wet) * this.massK();
    }

    update(dt) {
      this.time += dt;
      if (this.state === "falling") return this.updateFalling(dt);
      if (this.remote) return; // network-driven: pose comes from the multiplayer layer
      if (!this.alive) return;
      // helicopters, starfighters, flying cars and the rocket bike have their own physics (vehicles.js)
      if (this.spec.flight.model && RJ.vehicles && RJ.vehicles.update(this, dt)) return;
      if (this.state === "ground") return this.updateGround(dt);
      const F = this.spec.flight, inp = this.input;
      const mnv = !!(RJ.mnv && (this.mnv || this.psm || this.mnvP || this.mnvY));
      if (mnv) RJ.mnv.pre(this, dt); // Cobra / Kulbit / post-stall mode (maneuvers.js)
      this.throttleAndFuel(dt);
      this._live = true;

      // The stick moves the control surfaces (ctl: a quick actuator lag), the surfaces build up a roll rate (rollR) and a
      // load factor (gS), and those move the jet. Each stage has its own inertia, so every maneuver starts gently,
      // builds, and has to be stopped again: light fighters in a fraction of a second, a B-52 in seconds.
      const inert = F.inertia || 1;
      const act = 14 / Math.sqrt(inert);
      this.ctl.pitch = RJ.damp(this.ctl.pitch, inp.pitch, act, dt);
      this.ctl.roll = RJ.damp(this.ctl.roll, inp.roll, act, dt);
      this.ctl.yaw = RJ.damp(this.ctl.yaw, inp.yaw, act * 0.6, dt);
      if (mnv) RJ.mnv.ctl(this);

      this.updateBasis();
      const v = Math.max(this.speed, 1), alt = this.pos.y, rho = RJ.rho(alt), rhoS = Math.sqrt(rho);
      // swing wings travel at the real machinery's pace; spread they lift better and turn cheaper, swept they cut wave drag
      let swL = 1, swI = 1;
      if (F.sweepM) {
        const w = this.sweepWant(), st = (F.sweepRate || 0.16) * dt;
        this.sweepT += RJ.clamp(w - this.sweepT, -st, st);
        swL = RJ.sweepLift(this.sweepT); swI = RJ.sweepInd(this.sweepT);
      }
      // available lift in G: dynamic pressure over wing loading (a full-fuel jet stalls faster and pulls fewer G)
      const liftG = (v / F.vstall) * (v / F.vstall) * rho * this.massK() * swL;

      // ---- load factor ----
      const uy = this.up.y, rolling = Math.min(1, Math.abs(this.rollR));
      let neutral = 1;
      if (this.assist) {
        // hands off the pitch key: hold height in a bank, fading out smoothly past the vertical; while the jet is
        // rolling fast the wing is unloaded, so an aileron roll turns about its own axis instead of lurching sideways
        const hold = Math.min(1 / Math.max(uy, 0.35), F.gmax * 0.6, 2.8), inv = Math.max(0, uy + 1) * 0.5;
        neutral = RJ.lerp(inv, hold, RJ.smooth(-0.12, 0.2, uy));
        neutral = RJ.lerp(neutral, 0.35 + 0.65 * Math.max(0, uy), RJ.smooth(0.35, 0.95, rolling) * (Math.abs(inp.roll) > 0.05 ? 1 : 0.5));
      }
      const p = this.ctl.pitch;
      // G-limiter: the player can switch it off (0 key) for ~30 % more pull, at the price of overstressing the airframe;
      // a bent airframe (gBent) is limited from then on
      const gmx = F.gmax * (this.gOver ? 1.3 : 1) * (this.gBent || 1);
      const gCmd = p >= 0 ? neutral + p * (gmx - neutral) : neutral + p * (neutral + 3);
      // thrust vectoring: the nozzles add pitch force on top of wing lift, so TVC jets out-turn others when slow
      const tvcG = F.tvc ? 0.45 * this.throttle * F.mil / RJ.G0 * (1 + this.abLevel * 0.6) : 0;
      let gLim = RJ.clamp(gCmd, -Math.min(3, liftG * 0.6), Math.min(gmx, liftG + tvcG));
      if (this.mnvG != null) gLim = Math.min(gLim, this.mnvG); // maneuver unloads the wing
      // G onset: the tail has to rotate the whole airframe to a new angle of attack first, so the load follows an S-curve
      // (a critically damped second-order lag): soft start, firm build-up, no overshoot
      if (this.gS == null) this.gS = gLim;
      const wn = (F.wnG || 7 / inert) * RJ.clamp(v / (F.vstall * 1.7), F.tvc ? 0.85 : 0.6, 1) * (Math.abs(gLim) < Math.abs(this.gS) ? 1.15 : 1);
      this.gV = (this.gV || 0) + (wn * wn * (gLim - this.gS) - 1.9 * wn * (this.gV || 0)) * dt;
      this.gS += this.gV * dt;
      const gAct = this.gS;
      this.g = gAct;
      if (this.isPlayer && F.gmax > 5) this.overstress(gAct, F, dt);

      // ---- lift + gravity bend the flight path ----
      const aL = tv.copy(this.up).multiplyScalar(gAct * RJ.G0);
      aL.addScaledVector(this.fwd, -aL.dot(this.fwd));
      // ground effect: within about one wingspan of the ground the wing makes extra lift and less induced drag,
      // so the jet floats in the flare instead of dropping onto the runway
      const span = this.vis.dims.span, agl0 = this.agl;
      this.ge = agl0 < span * 1.2 && this.up.y > 0.7 ? RJ.clamp(1 - agl0 / (span * 1.2), 0, 1) : 0;
      if (this.ge > 0) aL.addScaledVector(this.up, RJ.G0 * 0.14 * this.ge * Math.min(1, liftG));
      const capL = F.pitch * DEG * 1.25 * v * (F.tvc ? 1.12 : 1);
      const aLm = aL.length();
      if (aLm > capL) aL.multiplyScalar(capL / aLm);
      const gp = tv2.set(0, -RJ.G0, 0);
      gp.addScaledVector(this.fwd, -gp.dot(this.fwd));
      const aP = aL.add(gp);
      const apm = aP.length();
      if (apm > 1e-5) {
        const omega = Math.min(apm / Math.max(v, 20), 3);
        const axis = tv3.copy(this.fwd).cross(aP).normalize();
        this.q.premultiply(tq.setFromAxisAngle(axis, omega * dt));
      }
      // ---- roll ----
      // authority fades when slow or high; supersonic air stiffens the ailerons, and a loaded wing rolls slower
      const auth = RJ.clamp(v / (F.vstall * 1.6), F.tvc ? 0.6 : F.hiA ? 0.42 : 0.25, 1) * (0.55 + 0.45 * rhoS);
      const load = RJ.clamp(Math.abs(gAct) / Math.max(liftG, 0.5), 0, 1);
      const rollMax = F.roll * DEG * auth * (1 - 0.28 * RJ.smooth(1.0, 1.7, this.mach)) * (1 - (F.rollA != null ? F.rollA : 0.3) * load * load);
      let ail = this.ctl.roll;
      if (this.assist && Math.abs(inp.roll) < 0.05) {
        // key released: check the roll with a touch of opposite aileron, then ease the last few degrees to wings level
        ail -= this.rollR * 0.8;
        const b = this.bank, ab = Math.abs(b);
        if (ab < 0.6 && uy > 0) ail -= b * (this.stallT > 0.3 ? 2 : 1.1) / Math.max(rollMax, 0.05) * (1 - RJ.smooth(0.35, this.stallT > 0.3 ? 0.6 : 0.45, ab));
      }
      if (F.torque) ail -= F.torque * 0.05 * this.throttle * RJ.clamp(1.8 - v / (F.vstall * 1.6), 0, 1); // the propeller's torque rolls the airplane left at high power and low speed
      this.ail = RJ.clamp(ail, -1, 1);
      // air damps a roll harder the faster and lower you fly: crisp at speed, a little loose when slow or high
      const lamR = (F.lamR || (4.2 + F.roll / 58) / inert) * RJ.clamp(v * rhoS / (F.vstall * 2.6), 0.6, 1.15);
      this.rollR = (this.rollR || 0) + (ail - (this.rollR || 0)) * (1 - Math.exp(-lamR * dt));
      this.q.multiply(tq.setFromAxisAngle(AZ, -this.rollR * rollMax * dt));
      // ---- yaw ----
      // rudder: yaws the nose off the flight path (sideslip); the side force that builds then turns the path, weakly at low
      // dynamic pressure and strongly when fast. The fin swings the nose back like a weathervane, with a little overshoot on
      // big airplanes (Dutch roll). Down-going ailerons drag, so older airframes yaw away from a roll as it starts.
      const betaMax = 0.15 * Math.min(1, auth * 1.15) * (F.tvc ? 1.15 : 1);
      const betaT = this.ctl.yaw * betaMax - (F.adv || 0) * (this.ail * 0.7 + this.rollR * 0.3) * (0.35 + 0.65 * load) * 0.09;
      const wb = (F.wnB || 4.4 / Math.sqrt(inert)) * RJ.clamp(v * rhoS / (F.vstall * 2.2), 0.55, 1.2);
      this.betaV = (this.betaV || 0) + (wb * wb * (betaT - (this.beta || 0)) - 2 * (F.zB || 0.8) * wb * (this.betaV || 0)) * dt;
      this.beta = (this.beta || 0) + this.betaV * dt;
      const sideA = (this.beta / 0.15) * Math.min(liftG * 0.4, 1.3) * RJ.G0;
      this.q.multiply(tq.setFromAxisAngle(AY, -(sideA / v) * dt));
      // dihedral effect: sideslip rolls the airplane gently the same way
      this.q.multiply(tq.setFromAxisAngle(AZ, -(this.beta / 0.15) * F.roll * DEG * 0.06 * auth * dt));
      // stall departures: pulling past the lift limit drops a wing (and slices the nose) on older airframes;
      // fly-by-wire jets barely twitch. Prop torque yaws the nose left at high power and low speed.
      const stalled = p > 0.55 && liftG < gCmd * 0.92 && liftG < F.gmax;
      this.stallT = stalled ? (this.stallT || 0) + dt : Math.max(0, (this.stallT || 0) - dt * 2);
      if (F.depart && this.stallT > 0.35) {
        if (!this.dropDir) this.dropDir = Math.random() < 0.5 ? -1 : 1;
        const sev = F.depart * RJ.clamp((this.stallT - 0.35) * 2, 0, 1) * (this.assist ? 0.6 : 1);
        this.q.multiply(tq.setFromAxisAngle(AZ, this.dropDir * sev * 1.5 * dt));
        this.q.multiply(tq.setFromAxisAngle(AY, this.dropDir * sev * 0.5 * dt));
      } else if (this.stallT === 0) this.dropDir = 0;
      if (F.torque) this.q.multiply(tq.setFromAxisAngle(AY, F.torque * 0.22 * this.throttle * RJ.clamp(1.6 - v / (F.vstall * 2), 0, 1) * dt));
      // spin: holding an older airframe in the stall with rudder (or a big wing drop) autorotates it. Recovery:
      // stick neutral and opposite rudder (or, with assists on, simply let go of the stick for a couple of seconds)
      if (!this.spinning && this.isPlayer && (F.depart || 0) >= 0.3 && this.stallT > 1.3 && liftG < 2.2 && (Math.abs(this.ctl.yaw) > 0.4 || F.depart >= 0.75 && this.stallT > 2)) {
        this.spinning = this.dropDir || (this.ctl.yaw >= 0 ? 1 : -1); this.spinK = 0; this.spinRec = 0;
        RJ.emit("spin", { ac: this, on: true });
      }
      if (this.spinning) {
        const sd = this.spinning, k = (this.spinK = Math.min(1, this.spinK + dt * 0.7));
        this.q.multiply(tq.setFromAxisAngle(AY, sd * 1.9 * k * dt));
        this.q.multiply(tq.setFromAxisAngle(AZ, -sd * 1.2 * k * dt));
        const pa = Math.asin(RJ.clamp(this.fwd.y, -1, 1));
        if (pa > -0.85) this.q.multiply(tq.setFromAxisAngle(AX, -(pa + 0.85) * 1.6 * k * dt));
        const opp = inp.yaw * -sd > 0.3, calm = Math.abs(inp.pitch) < 0.25;
        this.spinRec = calm && (opp || (this.assist && Math.abs(inp.yaw) < 0.25)) ? this.spinRec + dt : 0;
        if (this.spinRec > (opp ? 0.9 : 2.4) || v > F.vstall * 2.4 / Math.sqrt(Math.max(rho, 0.05))) { this.spinning = 0; this.stallT = 0; RJ.emit("spin", { ac: this, on: false }); }
      }
      this.q.normalize();
      this.updateBasis();

      // ---- speed ----
      this.mach = v / RJ.soundSpeed(alt);
      const thrust = this.thrustAcc(rho, v, dt);
      const mk = this.massK();
      const q = F.k * rho * v * v * mk * (1 + 9 * this.beta * this.beta); // sideslip adds drag
      const gearDrag = this.gearT * 0.45;
      const parasite = q * ((inp.brake ? 2.6 : 1) + gearDrag) + (inp.brake ? 5 * Math.sqrt(rho) : 0);
      // induced drag: the square of the load over dynamic pressure, scaled so each jet holds the turn it holds in real life
      // (F.ki, aircraft.js). A maximum pull costs speed; easing off to the sustained turn keeps it
      const wingG = Math.max(0, Math.abs(gAct) - Math.max(0, Math.abs(gAct) - liftG)); // what the wing carries (not the nozzles)
      // kiHi (SR-71, YF-12, XB-70): straight flight and high altitude use the cruise figure, hard turns lower down the turning figure
      const ki = F.kiHi ? RJ.lerp(F.kiHi, F.ki, RJ.smooth(1.2, 2.2, wingG) * (1 - RJ.smooth(4000, 11000, alt))) : F.ki;
      const induced = (1 - 0.45 * (this.ge || 0)) * (F.ki != null ? ki * swI * RJ.inducedAcc(wingG, liftG)
        : F.ind / mk * Math.pow(Math.max(0, Math.abs(gAct) - 1), 1.5) * RJ.clamp(Math.pow((F.corner || 200) / v, 0.8), 0.6, 2.2));
      const wave = q * RJ.waveK(F, this.mach);
      // the X-99 has its own propulsion and drag model (x99.js): cruise, afterburner and hyperboost targets
      if (F.x99 && RJ.x99) this.speed = RJ.x99.speedStep(this, dt);
      else this.speed += (thrust - parasite - induced - wave - RJ.G0 * this.fwd.y) * dt;
      this.speed = Math.max(this.speed, 12);
      if (this.spinning) this.speed = RJ.damp(this.speed, F.vstall * 1.15 / Math.sqrt(Math.max(rho * this.massK(), 0.05)), 0.8, dt); // stalled: the wing gives no lift, the jet falls flat
      // smoothed acceleration for the HUD's speed-trend line
      this._acc = RJ.damp(this._acc || 0, (this.speed - (this._lastV != null ? this._lastV : this.speed)) / Math.max(dt, 1e-4), 3, dt); this._lastV = this.speed;
      this.vel.copy(this.fwd).multiplyScalar(this.speed);
      // the air mass moves: wind drifts the ground track (airspeed is relative to the air)
      const Wd = RJ.world, wx = (Wd.wx && Wd.env ? Wd.wx() : {}), wind = (wx.wind || 4) * RJ.clamp(0.6 + alt / 6000, 0.6, 2.2);
      const wxa = RJ.weather ? RJ.weather.forAircraft(this, WXA) : null;
      this.vel.x += Math.cos(4.4) * wind; this.vel.z += Math.sin(4.4) * wind;
      // gusts and storm downdrafts push the jet around; wind shear near the ground is felt as sudden sink
      if (wxa) { const gk = RJ.clamp(0.6 + alt / 6000, 0.6, 1.6); this.vel.x += wxa.gx * gk; this.vel.z += wxa.gz * gk; this.vel.y += wxa.down; }
      this.pos.addScaledVector(this.vel, dt);
      // turbulence: mechanical bumps low over terrain and buildings, convective in cloud and storms
      const tk = ((1 - RJ.smooth(30, 900, this.agl)) * (0.45 + (wx.wind || 4) / 18) + (wx.dark || 0) * 0.6 + (this.isPlayer ? (Wd.inCloud || 0) * 0.8 : 0) + (wxa ? wxa.turb : 0)) * RJ.clamp(v / 220, 0.35, 1.3);
      if (tk > 0.02) {
        const t = this.time + this.uid * 13.7;
        const n1 = Math.sin(t * 1.9) * Math.sin(t * 3.7 + 1.3) + 0.5 * Math.sin(t * 7.3 + 0.4), n2 = Math.sin(t * 2.3 + 2.1) * Math.sin(t * 5.1) + 0.5 * Math.sin(t * 8.9 + 3);
        this.q.multiply(tq.setFromAxisAngle(AX, n1 * tk * 0.05 * dt * 6));
        this.q.multiply(tq.setFromAxisAngle(AZ, n2 * tk * 0.07 * dt * 6));
        this.pos.y += (Math.sin(t * 2.7) + Math.sin(t * 6.1 + 1)) * tk * 1.2 * dt;
      }
      this.turb = tk;
      // aerodynamic buffet as the wing nears its lift limit (and in the stall)
      const mB = RJ.smooth(0.9, 0.97, this.mach) * (1 - RJ.smooth(1.0, 1.05, this.mach)); // shock waves dancing on the wing just below Mach 1
      this.buffet = p > 0.25 ? RJ.clamp((gAct / Math.max(liftG, 0.05) - 0.82) / 0.2, 0, 1) : 0;
      this.shakeV = RJ.damp(this.shakeV || 0, Math.max(this.buffet * (F.gmax > 5 ? 1 : 0.7), mB * 0.55), 6, dt);
      if (this.pos.y > 40000) this.pos.y = 40000;

      // post-stall: TVC jets can hold the nose far above the flight path (up to ~65°) when slow and pulling hard
      const ps = F.tvc && p > 0.6 && liftG < F.gmax ? RJ.smooth(0.6, 1, p) * RJ.clamp(1.6 - v / (F.vstall * 2.2), 0, 1) : 0;
      // the nose leads the flight path: angle of attack goes up as the pull starts, then the path follows it round
      const x = RJ.clamp((gAct + this.gV * 0.09) / Math.max(liftG, 0.05), -0.6, 1.05), aL0 = F.aLin || 0.25, xs = Math.max(0, (x - 0.7) / 0.3);
      const aoaT = Math.max(RJ.clamp(aL0 * x + Math.max(0, (F.amax || 0.26) - aL0) * xs * xs, -0.15, F.amax || 0.42), ps * 1.1);
      if (ps > 0.05) this.speed -= ps * this.aoa * 14 * dt; // high-alpha drag bleeds energy fast
      this.aoa = RJ.damp(this.aoa, aoaT, RJ.lerp(11, 4.5, RJ.smooth(0, 0.4, ps)) / Math.sqrt(inert), dt); // (a post-stall pitch-up swings the whole airframe: slower)
      if (mnv) RJ.mnv.post(this, dt);

      this.checkBoom();

      // ---- gear: auto-retract after takeoff, drag while down ----
      const gnd = RJ.world.ground(this.pos.x, this.pos.z);
      this.agl = this.pos.y - gnd;
      if (this.gearAuto && this.gearDown && this.agl > 45 && this.vel.y > 0 && this.speed > F.vstall * 1.3) this.gearDown = false;
      this.gearT = RJ.clamp(this.gearT + (this.gearDown ? 1 : -1) * dt / 3.5, 0, 1);

      // ---- touchdown or crash ----
      const contact = this.gearT > 0.95 ? this.gearH : this.belly;
      if (this.agl < contact) {
        const base = this.gearT > 0.95 && gnd > 0.5 && Math.abs(this.bank) < 0.3 && this.fwd.y > -0.12 && this.groundSlope() < 0.08 && (!RJ.world.isWaterAt(this.pos.x, this.pos.z) || !!(RJ.airports && RJ.airports.surfaceAt(this.pos.x, this.pos.z))); // a runway built over water is no water
        // the player's landings are judged (airports.js): sink rate and surface give a grade, damage or a crash
        const j = this.isPlayer && RJ.airports ? RJ.airports.judge(this, gnd, base) : { crash: !(base && this.vel.y > -7) };
        this.landing = j.crash ? null : j;
        if (!j.crash) { this.touchdown(gnd); if (j.dmg > 0) this.damage(j.dmg, null, "terrain"); }
        else { this.crashWhy = j.why ? `${j.why} · ${Math.round((j.sink || 0) * 196.85)} ft/min` : null; this.destroy(null, gnd <= 0.5 ? "water" : "terrain"); }
      }
      if (this.state === "flying" && ((RJ.atlas && RJ.atlas.built ? RJ.atlas.solidAt(this.pos) : RJ.world.castle && RJ.castle.solidAt(this.pos)) || (RJ.village && RJ.village.solidAt(this.pos)))) this.destroy(null, "terrain");
      // very fast movers sweep through more than a building's width per step: test the midpoint too
      if (this.state === "flying" && this.speed * dt > 5) {
        const mx = this.pos.x - this.vel.x * dt * 0.5, my = this.pos.y - this.vel.y * dt * 0.5, mz = this.pos.z - this.vel.z * dt * 0.5;
        if (my < RJ.world.ground(mx, mz) || (RJ.atlas && RJ.atlas.built && RJ.atlas.solidAt(tv.set(mx, my, mz)))) { this.pos.set(mx, my, mz); this.destroy(null, "terrain"); }
      }
      this.timers(dt);
    }

    groundSlope() {
      const x = this.pos.x, z = this.pos.z, W = RJ.world;
      return Math.max(Math.abs(W.ground(x + 8, z) - W.ground(x - 8, z)), Math.abs(W.ground(x, z + 8) - W.ground(x, z - 8))) / 16;
    }
    touchdown(gnd) {
      this.state = "ground";
      const yaw = Math.atan2(-this.fwd.x, -this.fwd.z);
      this.q.setFromAxisAngle(UP, yaw);
      this.pos.y = gnd + this.gearH + 0.35;
      this.speed = Math.hypot(this.vel.x, this.vel.z);
      this.groundPitch = 0;
      this.trap = null;
      // carrier deck: catch an arresting wire with the hook
      const K = RJ.carrier;
      if (K && K.site && K.onDeck(this.pos.x, this.pos.z)) { const w = K.wireAt(this.pos.x, this.pos.z); if (w > 0) this.trap = { wire: w }; }
      RJ.emit("touchdown", this);
    }

    /** Takeoff roll / landing rollout: wheels on the ground, nosewheel steering, rotation and lift-off. */
    updateGround(dt) {
      const F = this.spec.flight, inp = this.input;
      this.throttleAndFuel(dt);
      this._live = true; this.ail = inp.roll; this.gV = 0; this.betaV = 0;
      for (const k of CTL) this.ctl[k] = RJ.damp(this.ctl[k], inp[k], 9, dt); // surfaces answer the stick on the ground too
      this.gearT = 1; this.gearDown = true;
      const rho = RJ.rho(this.pos.y), v = this.speed;
      const thrust = this.thrustAcc(rho, Math.max(v, 1), dt);
      const drag = F.k * rho * v * v * 1.45 * (inp.brake ? 2 : 1) * this.massK();
      // off the pavement (player): grass and dirt drag at the wheels, and tear the gear up when fast
      const rough = this.isPlayer && RJ.airports && v > 1 && RJ.airports.rough(this);
      if (rough && v > 40) this.damage(this.maxHp * 0.035 * (v / 40) * dt, null, "terrain");
      const roll = 0.18 + (inp.brake ? 5.4 : 0) + (this.trap ? 30 : 0) + (rough ? 1.4 : 0); // wheel brakes; a carrier wire stops a jet in ~100 m
      this.speed = Math.max(0, v + (thrust - drag - (v > 0.1 ? roll : 0)) * dt);
      // steering: nosewheel at low speed, rudder at high speed
      const steer = RJ.clamp(inp.yaw + inp.roll * 0.6, -1, 1);
      const yawRate = steer * (0.45 * RJ.clamp(1 - v / 90, 0.15, 1) + F.yaw * DEG * 0.4 * RJ.clamp(v / 120, 0, 1));
      let yaw = Math.atan2(-this.fwd.x, -this.fwd.z) - yawRate * dt;
      // rotation: once there's enough lift, back pressure raises the nose
      const liftG = (v / F.vstall) * (v / F.vstall) * rho;
      this.groundPitch = this.groundPitch || 0;
      const want = liftG > 0.75 && inp.pitch > 0.05 ? inp.pitch * 0.22 : 0;
      this.groundPitch = RJ.damp(this.groundPitch, want, 2.5, dt);
      this.q.setFromAxisAngle(UP, yaw);
      this.q.multiply(tq.setFromAxisAngle(AX, this.groundPitch));
      this.updateBasis();
      const gnd = RJ.world.ground(this.pos.x, this.pos.z);
      const flatFwd = tv.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      this.pos.addScaledVector(flatFwd, this.speed * dt);
      const gNew = RJ.world.ground(this.pos.x, this.pos.z);
      // rolled off a ledge (the carrier's bow or angled deck, a castle terrace): airborne again, not "on the ground" 20 m lower
      if (gNew < gnd - 3) {
        this.state = "flying"; this.trap = null;
        this.vel.copy(flatFwd).multiplyScalar(this.speed);
        this.gearAuto = true;
        RJ.emit("liftoff", this);
        this.timers(dt);
        return;
      }
      this.pos.y = gNew + this.gearH + 0.35;
      this.vel.copy(flatFwd).multiplyScalar(this.speed);
      this.agl = this.gearH;
      this.g = 1; this.aoa = 0;
      this.mach = this.speed / RJ.soundSpeed(this.pos.y);
      // lift-off
      if (liftG * Math.cos(this.groundPitch) > 1.05 && this.groundPitch > 0.05) {
        this.state = "flying";
        // the nose is already up: part of it is flight path, the rest is angle of attack, so the climb builds from the runway
        const gp = this.groundPitch * 0.22;
        this.q.multiply(tq.setFromAxisAngle(AX, -gp)); this.updateBasis();
        this.aoa = gp; this.gS = 1; this.gV = 0; this.rollR = 0; this.betaV = 0; this.shakeV = 0; this.turb = 0;
        this.vel.copy(this.fwd).multiplyScalar(this.speed);
        this.pos.y += 0.3;
        this.gearAuto = true; this.trap = null;
        RJ.emit("liftoff", this);
      }
      // rolled off the pad into rough ground
      const K = RJ.carrier, onShip = K && K.site && K.heightAt(this.pos.x, this.pos.z) > 0, slope = this.groundSlope(); // deck edges are ledges, not rough ground
      const brink = slope > 2 && RJ.lifekit && RJ.lifekit.afloat && RJ.lifekit.afloat(this.pos.x, this.pos.z) > -1e8; // so is the rim of a floating isle
      if (slope > 0.25 && this.speed > 25 && !onShip && !brink) this.destroy(null, "terrain");
      this.timers(dt);
    }

    checkBoom() {
      // Fire once on the way through Mach 1; re-arm only after dropping back below Mach 0.97.
      if (!this.boomArmed && this.mach < 0.97) this.boomArmed = true;
      if (this.boomArmed && this.mach >= 1.0 && this.time > 0.8) { this.boomArmed = false; RJ.emit("sonicboom", this); }
      this.prevMach = this.mach;
    }

    timers(dt) {
      this.mslCd = Math.max(0, this.mslCd - dt);
      this.flareCd = Math.max(0, this.flareCd - dt); this.chaffCd = Math.max(0, (this.chaffCd || 0) - dt);
      this.bombCd = Math.max(0, this.bombCd - dt);
      this.gunCd = Math.max(0, this.gunCd - dt);
      if (!this.firing) this.gunHeat = Math.max(0, this.gunHeat - dt * 0.28);
      if (this.overheated && this.gunHeat < 0.35) this.overheated = false;
      this.lockedByT = Math.max(0, this.lockedByT - dt);
      if (RJ.vehicles && this.mach > 2.8) RJ.vehicles.heat(this, dt);
      else if (this.heatGlow) this.heatGlow.visible = false;
    }

    /** Over-G with the limiter off (or a damaged airframe): strain builds; past it the skin wrinkles, the wings bend,
     * and in the end they fold. */
    overstress(g, F, dt) {
      const lim = F.gmax * (this.gBent || 1) * 1.02;
      this.overG = g > lim;
      if (this.overG) this.ostress = (this.ostress || 0) + (g - lim) / lim * dt; // ~2 s of a full unlimited pull bends it
      else this.ostress = Math.max(0, (this.ostress || 0) - dt * 0.02);
      const lv = this.ostress > 3.4 ? 3 : this.ostress > 1.7 ? 2 : this.ostress > 0.6 ? 1 : 0;
      if (lv > (this.osLv || 0)) {
        this.osLv = lv;
        RJ.emit("overstress", { ac: this, level: lv });
        if (lv === 1) { this.gBent = 0.93; this.damage(this.maxHp * 0.06, null, "overstress"); }
        if (lv === 2) { this.gBent = 0.82; this.damage(this.maxHp * 0.18, null, "overstress"); }
        if (lv === 3) { this.destroy(null, "overstress"); if (RJ.wreck) setTimeout(() => RJ.wreck.tear(this), 0); }
      }
    }

    damage(amount, attacker, kind) {
      if (!this.alive) return;
      // a jet owned by another player's game: tell that game, it applies the damage itself
      if (this.remote) { if (attacker && !attacker.remote && RJ.mp) RJ.mp.reportHit(this, amount, attacker, kind); return; }
      this.hp -= amount;
      this.stats.dmgTaken += amount;
      if (attacker && attacker !== this) { this.lastHitBy = attacker; this.lastHitAt = this.time; attacker.stats.dmgDealt += amount; }
      RJ.emit("damage", { ac: this, amount, attacker, kind });
      // the hit itself: a shower of sparks and a puff of torn skin where the warhead struck (rounds: combat.js, at the very point)
      if (amount > 0 && kind !== "gun" && RJ.fx && RJ.fx.spark && this.mesh && this.mesh.visible && !this.lodFar) {
        const n = Math.min(8, 3 + Math.round(amount / 8)), r = this.radius * 0.5;
        for (let i = 0; i < n; i++) RJ.fx.spark(tv.set(this.pos.x + RJ.rand(-r, r), this.pos.y + RJ.rand(-r * 0.4, r * 0.4), this.pos.z + RJ.rand(-r, r)), tv2.copy(this.vel).multiplyScalar(0.8));
        RJ.fx.smoke(this.pos, tv2.copy(this.vel).multiplyScalar(0.3), 1.5 + this.radius * 0.1, 0.25, 1.2, 0.5);
      }
      if (this.hp <= 0) this.destroy(attacker, kind);
    }

    destroy(attacker, cause) {
      if (!this.alive) return;
      this.alive = false;
      this.hp = 0;
      const credited = attacker || (this.lastHitBy && this.time - this.lastHitAt < 12 ? this.lastHitBy : null);
      RJ.emit("destroyed", { ac: this, by: credited, cause });
      if (cause === "terrain" || cause === "water") { this.finalBlast(cause); return; }
      this.state = "falling";
      this.fallT = 0;
      this.spin.set(RJ.rand(-1.5, 1.5), RJ.rand(-0.6, 0.6), RJ.rand(-3, 3));
      const MF = RJ.missileFx;
      if (MF) MF.jetBlast(this);
      else RJ.fx.explosion(this.pos, 1 + this.radius / 12, this.vel);
      RJ.fx.debris(this.pos, this.vel, 1);
      RJ.emit("explosion", { pos: this.pos.clone(), big: 1 });
    }

    finalBlast(cause) {
      this.state = "dead";
      this.mesh.visible = false;
      const s = 1.4 + this.radius / 10;
      RJ.fx.explosion(this.pos, s, null);
      if (cause === "water" || this.pos.y < 3) RJ.emit("splash", { pos: this.pos.clone() }); // earth or water thrown up: fx.groundBlast, from the blast itself
      RJ.emit("explosion", { pos: this.pos.clone(), big: 1.4 });
    }

    updateFalling(dt) {
      this.fallT += dt;
      this.vel.y -= RJ.G0 * dt;
      this.vel.multiplyScalar(Math.pow(0.92, dt));
      this.pos.addScaledVector(this.vel, dt);
      this.q.multiply(tq.setFromEuler(fallE.set(this.spin.x * dt, this.spin.y * dt, this.spin.z * dt)));
      // the fire and smoke are fx.js's (tickWreck); wrecks it is not drawing (far crowds) still get a little
      this.fxT += dt;
      if (this.fxT > 0.06 && !(RJ.fx.time - this._dmgFx < 0.3)) {
        this.fxT = 0;
        RJ.fx.fire(this.pos, tv2.copy(this.vel).multiplyScalar(0.4), 3 + this.radius * 0.2);
        RJ.fx.smoke(this.pos, tv2.copy(this.vel).multiplyScalar(0.1), (4 + this.radius * 0.3) * (0.7 + Math.random() * 0.6), 0.14, 6, 0.42);
      }
      const gnd = RJ.world.ground(this.pos.x, this.pos.z);
      if (this.pos.y < gnd + 1 || this.fallT > 14) { this.pos.y = Math.max(this.pos.y, gnd); this.finalBlast(gnd <= 0.5 ? "water" : "terrain"); }
      this.syncMesh();
    }

    syncMesh() {
      if (this.lodFar) return; // drawn as an instanced silhouette (combat.drawCrowd)
      this.mesh.position.copy(this.pos);
      this.mesh.quaternion.copy(this.q);
      if (this.state === "flying" && !this.spec.flight.model) { this.mesh.quaternion.multiply(tq2.setFromAxisAngle(AX, this.aoa)); if (this.beta) this.mesh.quaternion.multiply(tq2.setFromAxisAngle(AY, -this.beta));
        if (this.shakeV > 0.02) { const t = this.time, k = this.shakeV * 0.0042; this.mesh.quaternion.multiply(tq2.setFromAxisAngle(AX, k * (Math.sin(t * 71) + 0.6 * Math.sin(t * 113)))); this.mesh.quaternion.multiply(tq2.setFromAxisAngle(AZ, k * 1.6 * (Math.sin(t * 59 + 1) + 0.6 * Math.sin(t * 97)))); } if (this.mnvP || this.mnvY) RJ.mnv.pose(this, this.mesh.quaternion); }
      // keep world matrices current so cockpit camera and trail emitters don't lag a frame behind
      this.mesh.updateMatrixWorld(true);
    }

    /** Animate surfaces, exhaust, gear and emit trails. */
    updateVisual(dt) {
      if (this._crib && this.state !== "flying") RJ.missileFx.contrail(this, null); // shot down: the trail stops here
      if (this._air && this.state !== "flying") RJ.sonic.airflow(this, dt); // ends the vortices, contrails and shock lines
      if (this.state === "dead") return;
      if (RJ.combat.crowd && !this.isPlayer) {
        // big battles: animate AI aircraft once per rendered frame (not every 120 Hz physics step), and distant
        // ones (drawn as silhouettes) only every 4th frame for their trails
        this._vdt = (this._vdt || 0) + dt;
        const fr = RJ.fx.frame || 0;
        if (this._vfr === fr) return;
        this._vfr = fr;
        if (this.lodFar && (fr + this.uid) % 4) return;
        dt = this._vdt; this._vdt = 0;
      }
      this.syncMesh();
      if (this.state === "falling") return;
      const vis = this.vis, F = this.spec.flight;
      RJ.setGear(this.mesh, this.gearT * this.gearT * (3 - 2 * this.gearT));
      const flick = 0.92 + Math.random() * 0.16;
      const machBoost = RJ.smooth(0.7, 1.4, this.mach) * 0.35;
      const burning = this.fuel == null || this.fuel > 0;
      // afterburner ignition: a quick flash and lengthening as the burner lights; the cut-off fades with abLevel
      if (this.abLevel > 0.2 && !this._abLit) {
        this._abLit = true; this.abKick = 1;
        if (vis.flames.length && RJ.camera && this.pos.distanceTo(RJ.camera.position) < 2500) {
          for (const f of vis.flames) if (!f.small) { const p = this.mesh.localToWorld(tv.copy(f.flame.position)); RJ.fx.fire(p, tv2.copy(this.vel).multiplyScalar(0.85), f.r * 2.2); }
        }
      } else if (this.abLevel < 0.08) this._abLit = false;
      const kick = (this.abKick = Math.max(0, (this.abKick || 0) - dt * 3.2));
      // distance LOD: far away the diamond core is invisible anyway, so skip drawing it
      const camD = RJ.camera ? this.pos.distanceTo(RJ.camera.position) : 0, near = camD < 2500;
      // atmosphere: thin air lets the under-expanded jet balloon — a longer, wider plume with fewer, farther-spaced
      // diamonds; dense low air mixes it out short with tight, crisp diamonds. Engine output follows the spool.
      const amb = RJ.atmo(this.pos.y).delta, thin = 1 - amb, sp = this.spool == null ? this.throttle : this.spool;
      const lenK = 1 + thin * 0.7 - RJ.smooth(0.8, 2.2, this.mach) * 0.15, widK = 1 + thin * 0.55 * this.abLevel;
      const dsp = 1.25 - thin * 0.6, dvis = 0.45 + amb * 0.55;
      for (const f of vis.flames) {
        const U = f.mat.uniforms, CU = f.coreMat ? f.coreMat.uniforms : null;
        U.time.value += dt;
        let s, ab, power = this.throttle, halo, glow;
        if (F.model === "space") {
          // starfighter drives: always lit, afterburner and hypersonic stretch them into long white-hot plumes
          const hy = this.hyperK || 0, a = Math.max(this.abLevel, hy);
          s = (0.35 + this.throttle * 0.45 + this.abLevel * 2.2 + hy * 5) * flick; ab = a; power = 0.6 + a * 0.4;
          f.flame.scale.set(f.r * (1 + a * 0.35), f.r * (1 + a * 0.35), s);
          glow = Math.min(1, 0.45 + this.throttle * 0.25 + a * 0.6);
          f.glow.scale.setScalar(1 + a * 1.2 + hy * 1.5);
          halo = 0.25 + a * 0.6;
        } else {
          if (f.rocket) { const on = this.throttle > 0.03 && burning; s = on ? (1.0 + this.throttle * 1.1) * flick : 0.01; ab = on ? 1 : 0; power = on ? 1 : 0; }
          else if (f.small) { s = (0.1 + this.throttle * 0.16) * flick; ab = 0; }
          // dry power: a short, faint plume that only shows near full throttle; afterburner: long and blazing
          else { const lit = this.abLevel * (1 - 0.3 * (1 - this.abLevel) * Math.random()); s = (0.05 + sp * sp * 0.26 + lit * (1.75 + machBoost) * lenK + kick * 0.6 * lit + (this.x99Hyper || 0) * 4.5) * flick * Math.sqrt(f.r / 0.5); ab = Math.max(this.abLevel, this.x99Hyper || 0); power = sp; }
          const wr = f.r * (1 + ab * 0.18 * widK + kick * 0.15) * (f.rocket || f.small ? 1 : widK);
          f.flame.scale.set(wr, wr, Math.max(0.01, s));
          // variable nozzle: open at idle, closed down at military power, flared wide when the burner lights
          if (f.lip) { const o = 0.94 + (1 - sp) * 0.08 + ab * 0.16; f.lip.scale.set(o, o, 1); if (f.nozzle) f.nozzle.scale.set(0.96 + o * 0.04, 0.96 + o * 0.04, 1); }
          glow = f.small ? 0.1 : 0.05 + sp * sp * 0.26 + ab * 0.55 + kick * 0.4;
          halo = f.small ? 0.03 : sp * sp * 0.05 + ab * 0.5 + kick * 0.7;
        }
        U.power.value = power; U.ab.value = ab; U.kick.value = kick; U.dsp.value = dsp; U.dvis.value = dvis; U.thin.value = thin;
        f.glow.material.opacity = Math.min(1, glow);
        if (f.halo) {
          f.halo.material.opacity = Math.min(1, halo) * (0.85 + Math.random() * 0.15);
          f.halo.scale.setScalar(f.r * (2.0 + ab * 1.8 + kick * 3.5));
        }
        if (f.core) {
          f.core.visible = near && ab > 0.03 && !f.small;
          if (f.core.visible) { CU.time.value = U.time.value; CU.ab.value = ab; CU.kick.value = kick; CU.power.value = power; CU.dsp.value = dsp; CU.dvis.value = dvis; CU.thin.value = thin; }
        }
      }
      if (F.model && RJ.vehicles) RJ.vehicles.visual(this, dt);
      // hot nozzles glow dull orange at high power
      this.heat = RJ.damp(this.heat, sp * sp * 0.3 + this.abLevel * 0.8 + (this.abKick || 0) * 0.3, 1.5, dt);
      const metal = vis.materials && vis.materials.metal;
      if (metal) metal.emissive.setRGB(0.9 * this.heat, 0.3 * this.heat, 0.08 * this.heat);
      // ---- control surfaces ----
      // They follow what the flight controls are really doing: the ailerons also move to stop a roll and to hold the wings
      // level, the tail leads a pull and eases off as the load arrives. The faster the air, the less they need to move.
      // (Replays and multiplayer jets have no flight model running: they use the recorded stick.)
      const live = this._live; this._live = false;
      const qk = RJ.clamp(F.vstall * 2.5 / (Math.max(this.speed, 1) * Math.sqrt(Math.max(RJ.rho(this.pos.y), 0.02))), 0.32, 1);
      const roll = (live ? this.ail || 0 : this.ctl.roll) * qk, fly = this.state === "flying" ? 1 : 0;
      const pitch = (this.ctl.pitch * 0.75 + (live ? RJ.clamp((this.gV || 0) / (F.gmax * 3), -0.6, 0.6) : 0)) * qk, trim = fly * this.aoa * 0.35;
      const dr0 = vis.ailerons && vis.ailerons.length ? 0.14 : 0.26; // no ailerons (F-14): the tails do the rolling
      for (const st of vis.stabs) st.grp.rotation.x = RJ.clamp((st.canard ? 0.36 : -0.36) * pitch - (st.canard ? -trim * 0.4 : trim) - (st.canard ? 0 : st.s * roll * dr0), -0.5, 0.45);
      if (F.sweepM && !live) { const st = 0.16 * dt; this.sweepT += RJ.clamp(this.sweepWant() - this.sweepT, -st, st); }
      if (vis.sweep.length) RJ.setSweep(this.mesh, F.sweepM ? this.sweepT : RJ.smooth(vis.sweep[0].mach[0], vis.sweep[0].mach[1], this.mach));
      // flaps come down with the gear or at low speed, and a little by themselves in a hard pull (manoeuvre flaps);
      // they are driven by motors, so they travel slowly
      const slowF = RJ.clamp(Math.max(this.gearT, 1 - (this.speed - F.vstall * 1.2) / (F.vstall * 0.8)), 0, 1) * (F.sweepM ? 1 - RJ.smooth(0.05, 0.3, this.sweepT) : 1);
      const manF = F.gmax > 5 ? 0.32 * RJ.smooth(0.09, 0.22, this.aoa) * (1 - RJ.smooth(0.8, 0.95, this.mach)) * fly : 0;
      const flW = Math.max(slowF, manF), flS = this.flapV == null ? flW : this.flapV, flapT = (this.flapV = flS + RJ.clamp(flW - flS, -0.45 * dt, 0.45 * dt));
      // speed brake (B in flight): fighters split their surfaces like an F-22 / F-18 — ailerons up, flaps down,
      // twin rudders toed out — so you can see the brake working
      this.brakeT = RJ.damp(this.brakeT || 0, this.input.brake && fly ? 1 : 0, 5, dt);
      const bk = this.brakeT;
      if (vis.ailerons) for (const ai of vis.ailerons) ai.grp.rotation.x = -roll * 0.42 * ai.s - pitch * 0.05 + manF * 0.3 - bk * 0.45;
      if (vis.flaps) for (const fl of vis.flaps) fl.grp.rotation.x = 0.5 * Math.max(flapT, bk * 0.8) - roll * 0.1 * fl.s;
      // rudder: trailing edge toward the turn, a touch with the ailerons to keep the turn coordinated, and the yaw damper
      const rud = (this.ctl.yaw * 0.42 + (live ? RJ.clamp(-(this.betaV || 0) * 0.5, -0.12, 0.12) : 0)) * Math.min(1, qk * 1.15) + roll * 0.09;
      if (vis.rudders) for (const ru of vis.rudders) ru.grp.rotation.y = rud + (ru.s || 0) * bk * 0.45;
      if (F.tvc && RJ.mnv && !(this.mnv || this.psm || this.mnvP)) { // thrust vectoring helps every hard pull, most when slow
        const tv = live && fly ? -RJ.clamp(this.ctl.pitch * 0.2 + RJ.clamp((this.gV || 0) / (F.gmax * 3), -0.4, 0.4) * 0.3, -0.3, 0.3) * RJ.clamp(1.5 - this.speed / (F.vstall * 3.2), 0.15, 1) : 0;
        this.tvA = RJ.damp(this.tvA || 0, tv, 9, dt); if (Math.abs(this.tvA) > 1e-3 || this._tvOn) RJ.mnv.nozzles(this);
      }
      if (vis.nav) { const t = this.time % 1.3; vis.nav.strobe.color.setScalar(t < 0.06 || (t > 0.16 && t < 0.2) ? 5 : 0); }
      // propellers: you see the blades at idle; at power they blur into a faint disc
      for (const pr of vis.props) {
        const w = 11 + sp * 125; pr.hub.rotation.z = (pr.hub.rotation.z - dt * w) % (Math.PI * 2);
        if (pr.blades) for (const bl of pr.blades) bl.visible = w < 48;
        if (pr.disc) pr.disc.material.opacity = RJ.smooth(16, 60, w) * 0.5;
      }
      for (const dr of vis.droop) dr.grp.rotation.z = -dr.s * (RJ.smooth(0.9, 1.4, this.mach) * 0.44 + RJ.smooth(1.4, 2.5, this.mach) * 0.7);
      if (this.state === "flying" && RJ.sonic && RJ.sonic.airflow) RJ.sonic.airflow(this, dt); // condensation, vortices, contrails, shock lines
      if (this.state !== "flying") return;

      // ---- trails ----
      this.trailT += dt;
      if (this.trailT < 0.03) return;
      this.trailT = 0;
      const m = this.mesh;
      const c0 = (RJ.game && RJ.game.contrailAlt) || 7800; // the Air War sets a lower contrail level (a cold, humid day)
      if (RJ.combat.crowd && !this.isPlayer && RJ.missileFx && this.pos.y > c0 && this.pos.y < 22000 && F.eng !== "rocket" && F.eng !== "prop") {
        // big battles: one ribbon contrail per jet (cheap, and readable from 10 km away); otherwise see sonic.js airflow
        RJ.missileFx.contrail(this, m.localToWorld(tv.copy(vis.nozzles[0] || tv.set(0, 0, 4))));
      } else if (this._crib) RJ.missileFx.contrail(this, null);
      // battle damage, in stages: a thin grey haze, then a fuel leak streaming off one wing, then black smoke and a
      // flickering engine fire with sparks. Which engine and wing is hit is fixed per aircraft so the trail stays put.
      const hpF = this.hp / this.maxHp;
      if (hpF < 0.8 && this.alive && !(RJ.fx.time - this._dmgFx < 0.3)) { // fx.js (tickDamage) draws it for jets near the camera
        const dmg = 1 - hpF, side = (this.uid || 0) % 2;
        const n = vis.nozzles[side % Math.max(1, vis.nozzles.length)] || V3(0, 0, 4);
        const p = m.localToWorld(tv.copy(n));
        if (Math.random() < 0.3 + dmg) RJ.fx.smoke(p, tv2.copy(this.vel).multiplyScalar(0.05), (1.4 + this.radius * 0.08) * (0.6 + dmg * 1.5), hpF < 0.35 ? 0.1 : hpF < 0.6 ? 0.32 : 0.62, 2.5 + dmg * 3, 0.22 + dmg * 0.5);
        const tips = m.userData.tips;
        if (hpF < 0.6 && tips && tips[side] && Math.random() < 0.7) {
          const w = m.localToWorld(tv.copy(tips[side]).multiplyScalar(0.55));
          RJ.fx.vapor(w, tv2.copy(this.vel).multiplyScalar(0.03), 0.5 + this.radius * 0.04, 0.22 + dmg * 0.2); // fuel venting from a holed tank
        }
        if (hpF < 0.3) {
          const flick = 0.7 + Math.random() * 0.6;
          RJ.fx.fire(p, tv2.copy(this.vel).multiplyScalar(0.3), (1.4 + dmg * 2.6 + this.radius * 0.04) * flick);
          if (Math.random() < 0.12) RJ.fx.spark(p, tv2.copy(this.vel).multiplyScalar(0.6));
        }
      }
      // old turbojets leave their famous smoke trail at military power (the afterburner burns it off)
      const smoky = SMOKY[this.id];
      if (smoky && this.alive && this.throttle > 0.55 && this.abLevel < 0.2 && !(this.mesh.userData.flames || []).some((f) => f.rocket)) {
        for (const n of vis.nozzles) if (Math.random() < 0.6) RJ.fx.smoke(m.localToWorld(tv.copy(n)), tv2.copy(this.vel).multiplyScalar(0.04), (1.6 + this.radius * 0.05) * smoky, 0.3, 4 + smoky * 3, 0.18 + 0.22 * smoky * (this.throttle - 0.5));
      }
      if (this.fuel != null && this.throttle > 0.03 && this.fuel > 0) {
        for (const n of vis.nozzles) RJ.fx.smoke(m.localToWorld(tv.copy(n)), tv2.copy(this.vel).multiplyScalar(0.05), 1.5, 0.85, 2.5, 0.25);
      }
    }

    dispose() {
      if (this._crib) RJ.missileFx.contrail(this, null);
      if (this._air) RJ.sonic.drop(this);
      RJ.scene.remove(this.mesh);
      this.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    }
  }
  RJ.Aircraft = Aircraft;
})(window.RJ);

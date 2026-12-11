/* Jet City — your squadron: up to three AI wingmen you pick, summon, command, race and fly into a fight with.
 *   Pick:     Squadron screen (main menu, pause menu): any three aircraft, duplicates allowed, a skill level each,
 *             a callsign family, a default formation and spacing.
 *   Summon:   "Bring in my squadron", "Request an F-35 and an F-16", the radio menu (9), or Arthur. Jets are spawned
 *             8-10 km out on different bearings and fly in for real: lead pursuit on afterburner, then a speed-managed
 *             close-in, then station keeping. Nothing appears beside you.
 *   Fly:      a per-frame formation controller on top of the existing AI pilot (combat.js Pilot) and the same flight
 *             physics as every other jet: the slot is computed in your flight-path frame and predicted ahead; the jet
 *             flies the slot's velocity plus a closing speed that tapers with distance (so it never overshoots),
 *             keeps clear of you and the others, and climbs away from terrain. Inside ~100 m a gentle station-keeping
 *             assist blends position and attitude so a close formation holds through turns instead of wobbling.
 *   Talk:     voice (Arthur's microphone: hold Y, or the mic button) or typed (Enter), parsed here on the page so it
 *             works on the website too; Arthur in Claude can also relay orders with [[squad ...]].
 *   Race:     gates laid out ahead over the terrain, a countdown, AI that takes racing lines, overtakes, and has a
 *             skill-dependent pace (with a small catch-up boost when it falls well behind).
 *   Escort:   "Defend me": wingmen pick off whoever threatens you, spread across bandits, call contacts, and rejoin
 *             when you're clear. "Engage": go after every hostile. "Attack my target". "Break off". */
(function (RJ) {
  "use strict";
  const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const UP = V3(0, 1, 0);
  const S = () => RJ.settings;
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const now = () => performance.now() / 1000;
  const NM = 1852;
  const SQ = (RJ.squad = { list: [], order: "form", race: null, menu: false, cool: {}, seen: new Set() });

  /* ---------------- configuration ---------------- */
  const FORMS = {
    side: { name: "Side by side", short: "LINE ABREAST", slots: [[1.6, 0, 0.15], [-1.6, 0, 0.15], [3.2, 0, 0.3]] },
    wing: { name: "Wing (finger-four)", short: "FINGER-FOUR", slots: [[-1.35, -0.1, 0.55], [1.5, -0.1, 0.7], [2.9, -0.2, 1.4]] },
    vee: { name: "V formation", short: "V", slots: [[-1.5, 0, 0.9], [1.5, 0, 0.9], [-3, 0, 1.8]] },
    trail: { name: "Trail", short: "TRAIL", slots: [[0, -0.3, 2.3], [0, -0.6, 4.6], [0, -0.9, 6.9]] },
    echelon: { name: "Echelon", short: "ECHELON", slots: [[1.35, -0.1, 0.65], [2.7, -0.2, 1.3], [4.05, -0.3, 1.95]] }
  };
  SQ.FORMS = FORMS;
  const CALLS = ["Viper", "Ghost", "Reaper", "Saber", "Hammer", "Raptor"];
  SQ.CALLS = CALLS;
  const SKILLS = { rookie: "Rookie", veteran: "Veteran", ace: "Ace" };
  SQ.SKILLS = SKILLS;
  const DEF = { slots: ["f22", "f35a", "f16"], skill: ["ace", "veteran", "rookie"], form: "wing", spacing: 1, call: "Viper", auto: false, cam: true };
  SQ.cfg = function () {
    const s = S();
    if (!s.squad || typeof s.squad !== "object") s.squad = JSON.parse(JSON.stringify(DEF));
    const c = s.squad;
    for (const k in DEF) if (c[k] == null) c[k] = JSON.parse(JSON.stringify(DEF[k]));
    c.slots = [0, 1, 2].map((i) => (c.slots[i] && RJ.AIRCRAFT[c.slots[i]] ? c.slots[i] : null));
    c.skill = [0, 1, 2].map((i) => (SKILLS[c.skill[i]] ? c.skill[i] : "veteran"));
    if (!FORMS[c.form]) c.form = "wing";
    c.spacing = RJ.clamp(+c.spacing || 1, 0.6, 3);
    if (!CALLS.includes(c.call)) c.call = "Viper";
    return c;
  };
  const save = () => { try { RJ.saveSettings(); } catch (e) { /* storage unavailable */ } };
  /** Aircraft that can fly as a wingman: everything with conventional flight (not the special vehicles). */
  SQ.eligible = () => Object.keys(RJ.AIRCRAFT).filter((id) => { const a = RJ.AIRCRAFT[id]; return a && a.flight && !a.flight.model && !a.flight.glider && !a.hidden; });

  /* ---------------- state helpers ---------------- */
  const mode = () => RJ.game && RJ.game.mode;
  const player = () => { const m = mode(); return m && m.player; };
  // every single-player flight (not multiplayer, spectator sims or the drag strip)
  const flying = () => RJ.state && RJ.state.mode === "playing" && mode() && player() && !mode().spectator && mode().kind !== "drag" && !(RJ.game.config && RJ.game.config.kind === "mp");
  const alive = () => SQ.list.filter((p) => p.ac.alive && !p.sq.leaving);
  const cs = (p) => p.sq.call;
  const lead = () => "Lead";
  const ready = (key, cd) => { const t = now(); if (SQ.cool[key] && t - SQ.cool[key] < cd) return false; SQ.cool[key] = t; return true; };
  const unit = (L, ac) => Math.max(L.vis.dims.span, ac.vis.dims.span, L.vis.dims.len * 0.75, ac.vis.dims.len * 0.75) + 5;
  const shortOf = (ac) => RJ.AIRCRAFT[ac.id].short;
  /** One radio line, spoken on the shared speech channel (squelch + radio voice) and written to the feed. */
  function say(who, text, o) {
    o = o || {};
    if (RJ.radio && RJ.radio.call) RJ.radio.call(who, text, { pri: o.pri || 2, voice: o.voice !== false });
    else if (RJ.ui && RJ.ui.feed) RJ.ui.feed(`📻 ${who}: ${text}`, "b");
  }
  /** Several wingmen answering in turn ("Copy, forming up." · "Two." · "Three."): only the first is voiced in full. */
  function chorus(lines) {
    const w = alive();
    if (!w.length) return;
    w.forEach((p, i) => {
      const l = typeof lines === "function" ? lines(p, i) : lines[Math.min(i, lines.length - 1)];
      if (!l) return;
      later(i * 0.65, () => { if (p.ac.alive) say(cs(p), l, { pri: i ? 1 : 2, voice: i < 2 }); });
    });
  }
  const arthur = (text) => { if (RJ.companion && RJ.companion.say && S().compOn !== false) RJ.companion.say(text, 2); else if (RJ.ui && RJ.ui.feed) RJ.ui.feed(`Arthur: ${text}`, "b"); };
  /** Radio lines and other follow-ups run on game time (they wait while paused, and keep their spacing). */
  SQ.q = [];
  const later = (sec, fn) => { SQ.q.push({ at: (SQ.t || 0) + sec, fn }); };
  const numWord = (n) => ["Lead", "One", "Two", "Three"][n] || String(n);

  /* ---------------- summoning ---------------- */
  function freeNumber() { for (let n = 1; n <= 3; n++) if (!SQ.list.some((p) => p.sq.n === n && !p.sq.leaving)) return n; return 0; }
  function freeSlot() { for (let i = 0; i < 3; i++) if (!alive().some((p) => p.sq.slot === i)) return i; return 0; }
  function groundTop(x, z, r) {
    const G = RJ.world.ground; let h = G(x, z);
    for (let a = 0; a < 6; a++) h = Math.max(h, G(x + Math.cos(a) * r, z + Math.sin(a) * r));
    return h;
  }
  /** Bring one jet in: spawned well out of sight on its own bearing, heading for an intercept point ahead of you. */
  function spawnOne(id, skill, k) {
    const pl = player();
    if (!pl || !RJ.AIRCRAFT[id]) return null;
    const n = freeNumber(); if (!n) return null;
    const c = SQ.cfg();
    const flatF = V3().copy(pl.vel.lengthSq() > 100 ? pl.vel : pl.fwd).setY(0);
    if (flatF.lengthSq() < 1e-4) flatF.set(0, 0, -1);
    flatF.normalize();
    // arrivals from different directions: behind left, behind right, high from the beam
    const brg = [[-145, 0], [150, 0], [-100, 1300], [110, -400]][k % 4];
    const D = RJ.rand(4600, 5600);
    const dir = flatF.clone().applyAxisAngle(UP, brg[0] * RJ.DEG);
    const p = V3().copy(pl.pos).addScaledVector(dir, D);
    p.y = Math.max(pl.pos.y + brg[1] + RJ.rand(-150, 150), groundTop(p.x, p.z, 1500) + 700);
    p.y = Math.min(p.y, 14000);
    const meet = V3().copy(pl.pos).addScaledVector(pl.vel, 18);
    const yaw = Math.atan2(-(meet.x - p.x), -(meet.z - p.z));
    const callsign = `${c.call} ${n}`;
    const ac = new RJ.Aircraft(id, { team: pl.team, livery: "wingman", callsign: `${callsign} (${RJ.AIRCRAFT[id].short})`, assist: true });
    const spec = RJ.AIRCRAFT[id].flight;
    ac.place(p, yaw, Math.min(spec.vmax * 0.82, Math.max(pl.speed + 120, spec.vmax * 0.6)));
    ac.neutral = false;
    const pi = new RJ.combat.Pilot(ac, skill, { role: "wingman", leader: pl, order: SQ.order === "form" ? "form" : SQ.order });
    // formation pilots follow you down low: a lower terrain floor than a free-roaming AI (they still pull up for ridges)
    pi.sk = pi.sk0 = Object.assign({}, pi.sk, { minAgl: Math.min(pi.sk.minAgl, 110) });
    pi.sq = { n, call: callsign, slot: freeSlot(), skill, joined: false, born: now(), I: 0, slotVel: V3(), prevSlot: null, err: 1e9, side: 0 };
    pi.side = pi.sq.slot % 2 ? -1 : 1;
    ac.pilot = pi;
    ac.sq = pi.sq;
    ac.sqAssist = (dt) => assist(pi, dt);
    RJ.combat.add(ac);
    SQ.list.push(pi);
    return pi;
  }
  /** Summon jets by aircraft id (null = the configured squadron). */
  SQ.summon = function (ids, why) {
    const pl = player();
    if (!flying() || !pl.alive) { RJ.ui.flash("NOT FLYING", "Start a flight to call in your squadron", 1.4); return 0; }
    if (pl.state === "ground" && pl.speed < 30) arthur("They're on their way, sir. They'll hold overhead until we're airborne.");
    const c = SQ.cfg();
    let want;
    if (ids && ids.length) want = ids.map((id) => ({ id, skill: c.skill[Math.max(0, c.slots.indexOf(id))] || "veteran" }));
    else want = c.slots.map((id, i) => (id ? { id, skill: c.skill[i] } : null)).filter(Boolean);
    if (!want.length) { RJ.ui.flash("SQUADRON EMPTY", "Pick your wingmen on the Squadron screen", 1.6); return 0; }
    if (!ids) { // the configured squadron: anyone already flying with you stays; only the missing ones are called
      const have = alive().map((p) => p.ac.id);
      want = want.filter((w) => { const i = have.indexOf(w.id); if (i >= 0) { have.splice(i, 1); return false; } return true; });
      if (!want.length) { chorus([`${lead()}, ${c.call} flight is already with you.`]); return 0; }
    }
    want = want.slice(0, 3);
    // a full squadron makes room: the longest-serving wingmen head home
    const over = alive().length + want.length - 3;
    if (over > 0) alive().sort((a, b) => a.sq.born - b.sq.born).slice(0, over).forEach((p) => leave(p, "swap"));
    const made = want.map((w, k) => spawnOne(w.id, w.skill, k)).filter(Boolean);
    if (!made.length) return 0;
    SQ.order = SQ.order === "race" ? "form" : SQ.order;
    RJ.ui.flash(made.length > 1 ? "SQUADRON INBOUND" : "WINGMAN INBOUND", made.map((p) => `${p.sq.call} · ${shortOf(p.ac)}`).join("   "), 2.4);
    made.forEach((p, i) => later(0.9 + i * 1.4, () => {
      if (!p.ac.alive || !player()) return;
      const d = p.ac.pos.distanceTo(player().pos) / NM, h = RJ.bfm ? RJ.bfm.clock(player(), p.ac.pos) : 6;
      say(cs(p), pick([`${lead()}, ${cs(p)}, ${shortOf(p.ac)}, checking in. ${Math.round(d)} miles, your ${h} o'clock. Coming to you.`,
        `${cs(p)} checking in, ${Math.round(d)} miles out on your ${h} o'clock. Joining up.`,
        `${lead()}, ${cs(p)}. Tally your jet, ${Math.round(d)} miles. Burner on, be there shortly.`]), { pri: 2, voice: i < 2 });
    }));
    return made.length;
  };
  /** A wingman leaves: climbs away (or heads for the home airfield) and is removed once far out of sight. */
  function leave(p, why) {
    if (p.sq.leaving) return;
    p.sq.leaving = why || "dismiss"; p.sq.leaveT = 0; p.order = "form";
    p.ac.target = null;
    const pl = player();
    const home = why === "rtb" && RJ.atlas && RJ.atlas.home ? V3(RJ.atlas.home.x, 0, RJ.atlas.home.z) : null;
    const away = home ? home.sub(p.ac.pos).setY(0) : V3().copy(p.ac.pos).sub(pl ? pl.pos : p.ac.pos).setY(0);
    if (away.lengthSq() < 1) away.copy(p.ac.fwd).setY(0);
    p.sq.away = away.normalize().applyAxisAngle(UP, (p.sq.n - 2) * 0.35);
  }
  SQ.dismiss = function (which, rtb) {
    const w = which ? [which] : alive();
    if (!w.length) return;
    w.forEach((p, i) => {
      later(i * 0.65, () => say(cs(p), rtb ? pick(["Copy, RTB.", `${cs(p)}, returning to base.`, "Roger, heading home. Good flying, lead."]) : pick([`${cs(p)}, copy. Breaking off. Good hunting, lead.`, "Roger, I'm out of here.", `${numWord(p.sq.n)}, detaching. See you on the ground.`]), { pri: i ? 1 : 2, voice: i < 2 }));
      leave(p, rtb ? "rtb" : "dismiss");
    });
    if (SQ.race) endRace(true);
    RJ.ui.flash(rtb ? "SQUADRON RTB" : "SQUADRON DISMISSED", null, 1.4);
  };

  /* ---------------- formation geometry ---------------- */
  const _f = V3(), _r = V3(), _u = V3(), _o = V3();
  function frame(L) {
    _f.copy(L.vel.lengthSq() > 400 ? L.vel : L.fwd).normalize();
    if (Math.abs(_f.y) > 0.94) _r.copy(L.right); else _r.crossVectors(_f, UP).normalize();
    _u.crossVectors(_r, _f).normalize();
  }
  function slotOffset(p) {
    const c = SQ.cfg(), F = SQ.race && SQ.race.phase !== "go" ? FORMS.side : FORMS[c.form], s = F.slots[p.sq.slot] || F.slots[0];
    const k = SQ.race && SQ.race.phase !== "go" ? 2.6 : c.spacing;
    return _o.set(s[0] * k * (SQ.mirror ? -1 : 1), s[1] * k, s[2] * k + (SQ.back || 0) * (p.sq.slot + 1) / 2);
  }
  /** World position of this wingman's slot off the leader (the steering adds the slot's own velocity). */
  function slotPos(p, out) {
    const L = p.leader, ac = p.ac, u = unit(L, ac), o = slotOffset(p);
    frame(L);
    return out.copy(L.pos).addScaledVector(_r, o.x * u).addScaledVector(_u, o.y * u).addScaledVector(_f, -o.z * u);
  }
  SQ.slotPos = slotPos;
  SQ.camK = () => (flying() ? SQ._camK || 1 : 1);

  /* ---------------- the brain (called from Pilot.think) ----------------
   * Returns true when it has decided what the jet does this think cycle (formation, join, race, leaving);
   * false hands control back to the existing combat AI (missile defence, guns defence, attacking a target). */
  const _t = V3(), _t2 = V3();
  SQ.think = function (p) {
    const ac = p.ac, L = p.leader, s = p.sq;
    if (s.leaving) { p.mode = "leave"; p.desired.copy(s.away).addScaledVector(UP, ac.agl < 1500 ? 0.25 : 0.05).normalize(); p.thr = 0.95; p.ab = false; p.fireWish = false; return true; }
    // a missile in the air: the combat AI defends (drag, notch, flares) whatever the order
    for (const m of ac.incoming) if (!m.lost && !m.decoyed && m.pos.distanceTo(ac.pos) < 4500) return false;
    if (!L || !L.alive) { p.mode = "orbit"; p.orbit(s.lastLead || ac.pos, 1800); return true; }
    s.lastLead = (s.lastLead || V3()).copy(L.pos);
    if (SQ.race && SQ.race.r.has(ac)) {
      if (SQ.race.phase === "go") { raceThink(p); return true; }
      p.mode = "form"; p.fireWish = false; return true;
    }
    // leader on the ground (runway start): hold overhead until he's airborne
    if (L.state === "ground" || (L.speed < 50 && L.agl < 40)) { p.orbit(L.pos, 2200); return true; }
    // orders: the existing wingman targeting (cover / attack / engage / defend / form self-defence)
    p.pickWingTarget();
    if (ac.target && ac.target.alive) {
      if (!s.engaged || s.engaged !== ac.target) {
        s.engaged = ac.target;
        if (ready("eng-" + s.n, 7) && SQ.order !== "form") say(cs(p), pick(["I've got the bandit.", `Engaging ${RJ.AIRCRAFT[ac.target.id] ? RJ.AIRCRAFT[ac.target.id].short : "bandit"}.`, "Tally, engaging.", `${cs(p)}, engaged.`, "He's mine, lead."]), { pri: 1, voice: Math.random() < 0.6 });
      }
      return false;
    }
    s.engaged = null;
    p.mode = s.err > 1600 ? "join" : "form";
    p.fireWish = false;
    return true;
  };

  /* ---------------- per-frame steering (called from Pilot.update) ---------------- */
  const _slot = V3(), _err = V3(), _vd = V3(), _rel = V3();
  SQ.steer = function (p, dt) {
    if (p.mode === "race") return raceSteer(p, dt);
    if (p.mode !== "form" && p.mode !== "join") return;
    const ac = p.ac, L = p.leader, s = p.sq;
    if (!L || !L.alive) return;
    slotPos(p, _slot);
    if (s.prevSlot && dt > 0) s.slotVel.lerp(_t.copy(_slot).sub(s.prevSlot).divideScalar(dt), RJ.clamp(dt * 6, 0, 1));
    else s.slotVel.copy(L.vel);
    s.prevSlot = (s.prevSlot || V3()).copy(_slot);
    if (s.slotVel.length() > L.vel.length() * 1.6 + 60) s.slotVel.copy(L.vel); // a camera cut / teleport, not real motion
    _err.copy(_slot).sub(ac.pos);
    const d = _err.length(); s.err = d;
    const F = ac.spec.flight, sk = p.sk;
    // closing speed that tapers with distance, so the jet arrives at the slot with the slot's speed (no overshoot)
    // (conservative: a jet bleeds speed slowly and the engine takes a second or two to spool down)
    const decel = 5.5 + sk.gUse * 3, vc = Math.min(Math.max(0, Math.sqrt(2 * decel * Math.max(0, d - 1.5)) - decel * 1.2), d * 0.45, F.vmax * 0.55);
    _vd.copy(s.slotVel).addScaledVector(_err, d > 0.01 ? vc / d : 0);
    // keep clear of the leader and the other wingmen: a soft bubble, plus "go under" when crossing behind the leader
    const u = unit(L, ac), R = u * 0.85;
    for (const o of RJ.combat.aircraft) {
      if (o === ac || !o.alive || !(o === L || o.sq)) continue;
      _rel.copy(ac.pos).sub(o.pos);
      const dd = _rel.length();
      if (dd < R * 1.8 && dd > 0.01) {
        const push = (R * 1.8 - dd) * 2.2;
        _vd.addScaledVector(_rel, push / dd);
        if (o === L && d > R * 1.5) _vd.addScaledVector(_u, -push * 0.6); // passing the leader: duck under him
      }
    }
    const vmin = F.vstall * 1.3;
    // close in: never turn more than ~35° off the leader's track (an overshoot is fixed by slowing, not a U-turn)
    const sv = s.slotVel.length();
    if (d < 3000 && sv > 40) {
      _t.copy(s.slotVel).divideScalar(sv);
      const along = _vd.dot(_t), sp = Math.max(along, vmin);
      _t2.copy(_vd).addScaledVector(_t, -along);
      if (_t2.length() > sp * 0.7) _t2.setLength(sp * 0.7);
      _vd.copy(_t).multiplyScalar(sp).add(_t2);
    }
    let spd = _vd.length();
    if (spd < vmin) { _vd.multiplyScalar(vmin / Math.max(spd, 1)); spd = vmin; }
    p.desired.copy(_vd).divideScalar(spd);
    // throttle: the leader's setting, plus a proportional and a slowly learned term (different jets need different power)
    const dv = spd - ac.speed;
    s.I = RJ.clamp(s.I + dv * dt * 0.015, -0.45, 0.45);
    const base = L.isPlayer || L.throttle != null ? RJ.clamp(L.throttle, 0, 1) : 0.75;
    p.thr = RJ.clamp(base + dv * 0.035 + s.I, 0.02, 1);
    p.ab = (dv > 14 && p.thr > 0.96) || (L.abLevel > 0.3 && dv > -6) || d > 2500;
    p.sqBrake = dv < -28;
    p.mode = d > 1600 ? "join" : "form";
    // joining from miles out: a little extra push (beyond what the engines alone give at this altitude) so the
    // flight arrives in seconds rather than minutes; it fades out before the jets are close enough to see clearly
    if (d > 900 && ac.state === "flying" && ac.speed < s.slotVel.length() + 190) ac.speed += RJ.clamp((d - 900) / 1500, 0, 1) * 30 * dt * Math.max(0, ac.fwd.dot(p.desired)); // (flight.js rebuilds vel from speed each step)
    // radio: in position
    if (!s.joined && d < 140) {
      s.joined = true;
      const all = alive();
      say(cs(p), pick([`${numWord(s.n)}'s in.`, `${cs(p)}, in position.`, `${cs(p)}, on your wing.`, "In position, lead."]), { pri: 1, voice: true });
      if (all.length > 1 && all.every((q) => q.sq.joined) && ready("formed", 30)) later(1.4, () => say(all[0].sq.call, `${lead()}, ${SQ.cfg().call} flight is formed up. ${FORMS[SQ.cfg().form].name}. Your lead.`, { pri: 1 }));
    }
    if (s.joined && d > 2500 && ready("lag-" + s.n, 25)) say(cs(p), pick(["Lost you for a second, lead. Rejoining.", `${cs(p)}, dropped back, coming up on burner.`, "Catching up, lead."]), { pri: 1, voice: false });
  };
  /** Station keeping inside ~100 m of the slot: a soft blend of position, speed and attitude toward the slot,
   * so a close formation holds steady through turns (the jet is still flown by the AI; this only removes wobble). */
  const _q = new THREE.Quaternion();
  function assist(p, dt) {
    if (p.mode !== "form" || !p.leader || !p.leader.alive || SQ.assistOff) return;
    const ac = p.ac, L = p.leader;
    if (ac.state !== "flying" || ac.agl < 25) return;
    slotPos(p, _slot);
    _err.copy(_slot).sub(ac.pos);
    const d = _err.length();
    const w = RJ.clamp(1 - (d - 25) / 90, 0, 1) * RJ.clamp((now() - p.sq.born - 4) / 3, 0, 1);
    if (w <= 0) return;
    ac.pos.addScaledVector(_err, w * (1 - Math.exp(-dt * 1.1)));
    // attitude: bank and pitch with the leader (his roll, your heading toward the slot)
    _q.copy(L.q);
    ac.q.slerp(_q, w * (1 - Math.exp(-dt * 1.4)));
    ac.updateBasis();
    const ts = p.sq.slotVel.length(), ns = ac.speed + (ts - ac.speed) * w * (1 - Math.exp(-dt * 0.9));
    ac.speed = ns; // airspeed only (vel also carries the wind, and flight.js rebuilds it from speed next step)
  }

  /* ---------------- orders ---------------- */
  /** order: form | cover | engage | attack (the leader's target) */
  SQ.setOrder = function (order, quiet) {
    const w = alive();
    if (!w.length) { if (!quiet) noWing(); return false; }
    const pl = player();
    if (order === "attack" && !(pl.target && pl.target.alive && pl.target.team !== pl.team)) {
      say(cs(w[0]), "Negative, lead, you've got no target locked. Lock one up and call it again.", { pri: 2 });
      return false;
    }
    const hostiles = RJ.combat.enemiesOf(pl).filter((e) => e.pos.distanceTo(pl.pos) < 40000);
    SQ.order = order;
    for (const p of w) { p.order = order === "engage" ? "engage" : order; p.t = 0; if (order === "form") p.ac.target = null; p.objective = pl.pos.clone(); }
    if (quiet) return true;
    const L = {
      form: [["Copy, forming up.", "Roger, rejoining.", "Returning to formation."], ["Two.", "Two, rejoining."], ["Three.", "Three, coming back."]],
      cover: hostiles.length ? [["Roger, covering your six.", "Copy, I've got your back.", "Defending you, lead. Nobody gets near you."], ["Two, covering.", "Two, eyes on your six."], ["Three, sweeping high."]]
        : [["Copy, defensive posture. Scope's clean for now.", "Roger, we've got your six. Nothing on radar yet."], ["Two, watching your six."], ["Three, eyes out."]],
      engage: hostiles.length ? [["Copy, weapons free. Engaging hostiles.", "Hostile aircraft detected. Engaging.", "Roger, we're going hunting."], ["Two, engaging.", "Two, cleared hot."], ["Three, in."]]
        : [["Negative contact, lead. No hostiles on radar. Holding formation, weapons free."], ["Two, nothing on scope."], ["Three."]],
      attack: [[`Copy, engaging your target.`, `Roger, going for ${pl.target ? shortOf(pl.target) : "him"}.`], ["Two, in on your target."], ["Three, supporting."]]
    }[order];
    chorus((p, i) => pick(L[Math.min(i, L.length - 1)]));
    RJ.ui.flash({ form: "FORM UP", cover: "DEFEND ME", engage: "ENGAGE HOSTILES", attack: "ATTACK MY TARGET" }[order], null, 1.4);
    RJ.emit && RJ.emit("wingOrderSq", { order });
    return true;
  };
  function noWing() {
    if (ready("nowing", 3)) { RJ.ui.flash("NO SQUADRON", `Say "bring in my squadron" or press ${RJ.keyLabel ? RJ.keyLabel(S().keys.squad || "9") : "9"}`, 1.8); }
  }
  SQ.setFormation = function (f, quiet) {
    if (!FORMS[f]) return;
    const c = SQ.cfg(); c.form = f; save();
    if (!alive().length) { if (!quiet) noWing(); return; }
    alive().forEach((p) => { p.sq.joined = p.sq.err < 140; });
    if (SQ.order !== "form" && SQ.order !== "cover") SQ.setOrder("form", true);
    if (!quiet) {
      chorus((p, i) => i ? pick([`${numWord(p.sq.n)}.`, `${numWord(p.sq.n)}, moving.`]) : pick([`Copy, ${FORMS[f].name.toLowerCase().replace(/ \(.*\)/, "")}.`, `Roger, going ${FORMS[f].short.toLowerCase()}.`, `${FORMS[f].name.replace(/ \(.*\)/, "")}, copy.`]));
      RJ.ui.flash(`FORMATION: ${FORMS[f].short}`, null, 1.3);
    }
  };
  SQ.space = function (k, quiet) {
    const c = SQ.cfg(); c.spacing = RJ.clamp(c.spacing * k, 0.6, 3); SQ.back = k < 1 ? 0 : SQ.back; save();
    if (!alive().length) { if (!quiet) noWing(); return; }
    if (!quiet) {
      chorus((p, i) => i ? `${numWord(p.sq.n)}.` : k < 1 ? pick(["Tightening up.", "Copy, closing it up.", "Moving in tight."]) : pick(["Copy, spreading out.", "Roger, giving you room.", "Opening it up."]));
      RJ.ui.flash(k < 1 ? "TIGHTEN FORMATION" : "SPREAD OUT", `Spacing ×${c.spacing.toFixed(1)}`, 1.2);
    }
  };
  /** Move a wingman (or the whole flight) to your left or right. */
  SQ.moveSide = function (side, who) {
    const w = alive(); if (!w.length) return noWing();
    const F = FORMS[SQ.cfg().form];
    const sgn = (i) => Math.sign(F.slots[i][0] * (SQ.mirror ? -1 : 1));
    if (!who) {
      // the whole flight: mirror so the first wingman is on that side
      const s0 = sgn(w[0].sq.slot);
      if ((side === "left" && s0 > 0) || (side === "right" && s0 < 0)) SQ.mirror = !SQ.mirror;
      chorus((p, i) => i ? `${numWord(p.sq.n)}.` : `Copy, moving to your ${side}.`);
    } else {
      const want = side === "left" ? -1 : 1;
      if (sgn(who.sq.slot) !== want) {
        const j = [0, 1, 2].find((i) => sgn(i) === want);
        const other = w.find((p) => p !== who && p.sq.slot === j);
        if (other) other.sq.slot = who.sq.slot;
        if (j != null) who.sq.slot = j;
      }
      say(cs(who), `${numWord(who.sq.n)}, moving to your ${side}.`, { pri: 2 });
    }
    w.forEach((p) => { p.sq.joined = false; });
    if (SQ.order !== "cover") SQ.setOrder("form", true);
  };
  SQ.fallBack = function () {
    if (!alive().length) return noWing();
    SQ.back = Math.min((SQ.back || 0) + 2.5, 8);
    chorus((p, i) => i ? `${numWord(p.sq.n)}.` : pick(["Copy, dropping back.", "Roger, falling back.", "Falling back to trail."]));
  };
  SQ.report = function () {
    const w = alive(); if (!w.length) return noWing();
    const pl = player();
    w.forEach((p, i) => later(i * 2.6, () => {
      const ac = p.ac, hp = Math.round(ac.hp / ac.maxHp * 100);
      const where = p.mode === "form" && p.sq.err < 200 ? "in position" : ac.target && ac.target.alive ? `engaged with ${/^[AEFHILMNORSX8]/.test(shortOf(ac.target)) ? "an" : "a"} ${shortOf(ac.target)}` : `${(ac.pos.distanceTo(pl.pos) / NM).toFixed(1)} miles, ${RJ.bfm ? RJ.bfm.clock(pl, ac.pos) : 6} o'clock`;
      const fuel = ac.fuel != null && ac.spec.flight.fuel ? `, fuel ${Math.round(RJ.clamp(ac.fuel / ac.spec.flight.fuel, 0, 1) * 100)} percent` : "";
      say(cs(p), `${cs(p)}, ${shortOf(ac)}. ${where[0].toUpperCase() + where.slice(1)}, airframe ${hp} percent, ${ac.missiles} missile${ac.missiles === 1 ? "" : "s"}${fuel}.${p.sq.skill === "ace" && hp > 90 ? " Ready for anything." : hp < 50 ? " I'm hurting, lead." : ""}`, { pri: 1, voice: i < 3 });
    }));
  };

  /* ---------------- race ---------------- */
  function gateMesh(R, kind) {
    const g = new THREE.Group();
    const col = kind === "finish" ? 0xffffff : 0xffb31c;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(R, Math.max(3, R * 0.04), 10, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.9, depthWrite: false }));
    g.add(ring);
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R * 0.92, R * 0.012, 6, 48), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.5, depthWrite: false }));
    g.add(inner);
    g.userData.ring = ring;
    return g;
  }
  function buildCourse(pl) {
    const G = RJ.world.ground, gates = [], N = 8, R = 95;
    const f = V3().copy(pl.vel.lengthSq() > 100 ? pl.vel : pl.fwd).setY(0).normalize();
    let pos = V3().copy(pl.pos), y = RJ.clamp(pl.pos.y, groundTop(pl.pos.x, pl.pos.z, 800) + 400, 9000);
    let dir = f.clone();
    for (let i = 0; i < N; i++) {
      const L = i === 0 ? Math.max(3000, pl.speed * 7.5 + 2200) : RJ.rand(2800, 3600); // the first gate is past where you'll be at GO
      if (i > 0) dir.applyAxisAngle(UP, RJ.rand(22, 42) * RJ.DEG * (Math.random() < 0.5 ? -1 : 1));
      const next = V3().copy(pos).addScaledVector(dir, L);
      let top = 0;
      for (let t = 0.25; t <= 1.001; t += 0.25) { const q = V3().copy(pos).lerp(next, t); top = Math.max(top, groundTop(q.x, q.z, 300)); }
      y = RJ.clamp(y + RJ.rand(-260, 260), top + 380, Math.max(top + 380, 9500));
      next.y = y;
      const n = V3().copy(next).sub(pos).normalize();
      const m = gateMesh(R, i === N - 1 ? "finish" : "gate");
      m.position.copy(next); m.lookAt(V3().copy(next).add(n));
      RJ.scene.add(m);
      gates.push({ p: next, n, R, mesh: m });
      pos = next;
    }
    // the plane of each gate faces along the path from the previous gate to the next
    for (let i = 0; i < N; i++) {
      const a = i ? gates[i - 1].p : pl.pos, b = gates[i + 1] ? gates[i + 1].p : null;
      const n = V3().copy(gates[i].p).sub(a).normalize();
      if (b) n.add(V3().copy(b).sub(gates[i].p).normalize()).normalize();
      gates[i].n = n; gates[i].mesh.lookAt(V3().copy(gates[i].p).add(n));
    }
    return gates;
  }
  SQ.startRace = function () {
    const pl = player(), w = alive();
    if (!w.length) return noWing();
    if (!pl.alive || pl.state !== "flying" || pl.agl < 60) { say(cs(w[0]), "Get airborne first, lead, then we'll race.", { pri: 2 }); return; }
    if (SQ.race) endRace(true);
    const r = SQ.race = { phase: "grid", t: 0, gates: buildCourse(pl), r: new Map(), done: [], start: 0 };
    for (const ac of [pl, ...w.map((p) => p.ac)]) r.r.set(ac, { next: 0, prev: ac.pos.clone(), fin: 0, pass: 0 });
    w.forEach((p) => { p.ac.target = null; p.sq.joined = false; p.mode = "form"; });
    SQ.prevOrder = SQ.order; SQ.order = "form";
    w.forEach((p) => { p.order = "form"; });
    chorus((p, i) => i ? pick([`${numWord(p.sq.n)}, ready.`, `${numWord(p.sq.n)}. You're going down, lead.`, `${numWord(p.sq.n)}, set.`]) : pick(["Copy, racing positions. Line abreast on me.", "Oh, you're on. Taking racing positions.", "Roger. Eight gates, first one dead ahead. Line up."]));
    RJ.ui.flash("RACE", "Line up abreast · 8 gates · follow the waypoint", 2.4);
    raceHud(true);
  };
  function endRace(silent) {
    const r = SQ.race; if (!r) return;
    for (const g of r.gates) { RJ.scene.remove(g.mesh); g.mesh.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    SQ.race = null;
    if (RJ.nav) RJ.nav.wp = null;
    raceHud(false);
    for (const p of alive()) { p.mode = "form"; p.sq.joined = false; }
    SQ.order = SQ.prevOrder && SQ.prevOrder !== "race" ? SQ.prevOrder : "form";
    alive().forEach((p) => { p.order = SQ.order; });
    if (!silent) later(4.2, () => { const w = alive(); if (w[0]) say(cs(w[0]), "Returning to formation.", { pri: 1 }); });
  }
  SQ.endRace = endRace;
  const place = (n) => n + (["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0] || "th");
  function progress(r, ac) {
    const st = r.r.get(ac); if (!st) return 0;
    if (st.fin) return 100 - st.fin;
    const g = r.gates[st.next]; if (!g) return st.next;
    const a = st.next ? r.gates[st.next - 1].p : r.startPos || g.p;
    const seg = Math.max(1, a.distanceTo(g.p));
    return st.next + RJ.clamp(1 - ac.pos.distanceTo(g.p) / seg, 0, 1);
  }
  function ranks(r) { return [...r.r.keys()].filter((a) => a.alive || r.r.get(a).fin).sort((a, b) => progress(r, b) - progress(r, a)); }
  function updateRace(dt) {
    const r = SQ.race, pl = player();
    if (!r) return;
    if (!pl || !pl.alive) { endRace(true); return; }
    r.t += dt;
    const w = alive();
    if (r.phase === "grid") {
      if (r.t > 4.5) { r.phase = "count"; r.t = 0; r.cnt = 4; }
    } else if (r.phase === "count") {
      const c = 3 - Math.floor(r.t);
      if (c !== r.cnt && c >= 1) { r.cnt = c; RJ.ui.flash(String(c), null, 0.8); RJ.audio.beep(660, 0.18, 0.08); }
      if (r.t >= 3) {
        r.phase = "go"; r.t = 0; r.start = now(); r.startPos = pl.pos.clone();
        RJ.ui.flash("GO!", null, 1); RJ.audio.beep(1320, 0.35, 0.1);
        if (w[0]) say(cs(w[0]), pick(["Go, go, go!", "Burners! Go!", "See you at the finish!"]), { pri: 3 });
        for (const p of w) { p.sq.raceDelay = { rookie: RJ.rand(0.5, 1.0), veteran: RJ.rand(0.2, 0.45), ace: RJ.rand(0.05, 0.18) }[p.sq.skill] || 0.3; p.mode = "race"; p.t = 0; }
      }
    } else if (r.phase === "go") {
      // gates: a pass is crossing the gate's plane inside the ring
      for (const [ac, st] of r.r) {
        if (st.fin || !ac.alive) { st.prev.copy(ac.pos); continue; }
        const g = r.gates[st.next];
        const s0 = _t.copy(st.prev).sub(g.p).dot(g.n), s1 = _t2.copy(ac.pos).sub(g.p).dot(g.n);
        if (s0 < 0 && s1 >= 0) {
          const k = s0 / (s0 - s1), hit = _t.copy(st.prev).lerp(ac.pos, k);
          if (hit.distanceTo(g.p) < g.R * (ac === pl ? 1.05 : 1.25)) {
            st.next++;
            if (ac === pl) { RJ.audio.beep(1050, 0.08, 0.06); if (RJ.audio.ring) RJ.audio.ring(); }
            if (st.next >= r.gates.length) {
              r.done.push(ac); st.fin = r.done.length; st.time = now() - r.start;
              if (ac === pl) {
                const n = st.fin, tot = r.r.size;
                RJ.ui.flash(n === 1 ? "YOU WIN!" : `${place(n).toUpperCase()} PLACE`, `${place(n)} of ${tot} · ${RJ.fmtTime ? RJ.fmtTime(st.time) : st.time.toFixed(1) + " s"}`, 3.2);
                const wq = w.find((p) => r.r.get(p.ac) && !r.r.get(p.ac).fin) || w[0];
                if (wq) later(0.9, () => say(cs(wq), n === 1 ? pick(["Good race, lead. I'll get you next time.", "Okay, you win this one. Nice flying.", "Not bad, lead. Not bad at all."]) : pick(["Better luck next time, lead!", "Ha! Drinks are on you tonight.", "Close one. Want a rematch?"]), { pri: 2 }));
              } else if (st.fin === 1) {
                const p = w.find((q) => q.ac === ac); if (p) say(cs(p), pick(["Finish! First place!", "And that's the line. Viper wins!", "Checkered flag! Too slow, lead."]).replace("Viper", cs(p)), { pri: 2 });
              }
            }
          }
        }
        st.prev.copy(ac.pos);
      }
      // overtakes, for the radio
      const order = ranks(r), pi = order.indexOf(pl);
      if (r.lastPi != null && pi !== r.lastPi && r.t > 4) {
        if (pi > r.lastPi) { const by = w.find((p) => p.ac === order[pi - 1]); if (by && ready("pass-" + by.sq.n, 10)) say(cs(by), pick(["Passing on your left, lead!", "See ya!", "Coming through!", "Excuse me, lead."]), { pri: 1 }); }
        else { const vic = w.find((p) => p.ac === order[pi + 1]); if (vic && ready("passed-" + vic.sq.n, 10)) say(cs(vic), pick(["Nice move, lead.", "Hey! Where did you come from?", "Okay, okay, I see you."]), { pri: 1, voice: Math.random() < 0.6 }); }
      }
      r.lastPi = pi;
      // AI pace: skill sets how hard each one is pushed; a small catch-up boost keeps it a race
      const pp = progress(r, pl);
      for (const p of w) {
        const st = r.r.get(p.ac); if (!st || st.fin) continue;
        const gap = pp - progress(r, p.ac), boost = { rookie: 1.2, veteran: 3.2, ace: 5.0 }[p.sq.skill] || 3;
        if (gap > 0.5 && p.ac.state === "flying") p.ac.speed += boost * RJ.clamp(gap - 0.5, 0, 1) * dt;
      }
      // player waypoint to the next gate
      const st = r.r.get(pl);
      if (RJ.nav && st && !st.fin && r.gates[st.next]) RJ.nav.wp = { x: r.gates[st.next].p.x, z: r.gates[st.next].p.z };
      // highlight the player's next gate
      r.gates.forEach((g, i) => { const on = st && i === st.next; g.mesh.userData.ring.material.opacity = on ? 1 : i < (st ? st.next : 0) ? 0.18 : 0.55; g.mesh.scale.setScalar(on ? 1 + 0.04 * Math.sin(now() * 6) : 1); });
      // finished: everyone home, or 30 s after you, or you've given up (far from your next gate for long)
      const allIn = [...r.r.values()].every((s) => s.fin), you = r.r.get(pl);
      if (!you.fin && r.gates[you.next] && pl.pos.distanceTo(r.gates[you.next].p) > 12000) r.lost = (r.lost || 0) + dt; else r.lost = 0;
      if (allIn || (you.fin && now() - r.start - you.time > 30) || r.lost > 20 || r.t > 240) {
        if (!you.fin) RJ.ui.flash("RACE OVER", r.lost > 20 ? "You left the course" : "Time's up", 2);
        endRace(false);
        return;
      }
    }
    raceHud(true);
  }
  /** AI racing: aim through each gate on a skill-dependent line, cut toward the next one, pass slower jets wide. */
  function raceThink(p) {
    const r = SQ.race, ac = p.ac, st = r.r.get(ac);
    p.mode = "race"; p.fireWish = false; p.ac.target = null;
    if (!st || st.fin) { p.mode = "form"; return; }
    p.sq.rt = r;
  }
  function raceSteer(p, dt) {
    const r = SQ.race, ac = p.ac;
    if (!r || r.phase !== "go") { p.mode = "form"; return; }
    const st = r.r.get(ac);
    if (!st || st.fin) { p.mode = "form"; p.thr = 0.8; p.ab = false; p.sq.joined = false; return; }
    if (p.sq.raceDelay > 0) { p.sq.raceDelay -= dt; return; }
    const g = r.gates[st.next], g2 = r.gates[st.next + 1];
    const sk = { rookie: 0.0, veteran: 0.45, ace: 0.85 }[p.sq.skill] || 0.45;
    const d = ac.pos.distanceTo(g.p);
    // thread the gate: each racer has its own lane through the ring; follow that lane's approach line with a
    // carrot (a point one look-ahead further down the line), so we arrive lined up instead of slewing at the last
    // second. Behind the gate's plane means we missed it: swing round to the far end of the approach line.
    const lr = _rel.set(-g.n.z, 0, g.n.x); if (lr.lengthSq() < 1e-4) lr.set(1, 0, 0); lr.normalize();
    const lane = [[-0.42, 0], [0.42, 0], [0, 0.42]][(p.sq.n - 1) % 3];
    const c = _t2.copy(g.p).addScaledVector(lr, lane[0] * g.R).addScaledVector(UP, lane[1] * g.R);
    const before = -_t.copy(ac.pos).sub(c).dot(g.n), look = Math.max(700, ac.speed * 2.2);
    const along = before;
    // a missed gate: come off the burner (tighter turn) and swing back far enough for this jet's turn radius
    if (p.sq.gate !== st.next) { p.sq.gate = st.next; p.sq.gateT = 0; }
    p.sq.gateT += dt;
    const missed = before < 0 || p.sq.gateT > 40;
    const turnR = ac.speed * ac.speed / (9.81 * 6);
    const aim = _t.copy(c).addScaledVector(g.n, -(before > 0 ? Math.max(0, before - look) : Math.max(2600, turnR * 2.4)));
    // racing line: on the final run-in, lean toward the next gate (aces cut it fine)
    if (g2 && before > 0 && before < 900) { const cut = _t2.copy(g2.p).sub(g.p); cut.addScaledVector(g.n, -cut.dot(g.n)).normalize(); aim.addScaledVector(cut, g.R * 0.25 * sk); }
    // rookies wander a little
    if (p.sq.skill === "rookie" && along > 900) aim.addScaledVector(ac.right, Math.sin(now() * 0.7 + p.sq.n) * 25);
    // overtaking: a racer just ahead and in the way → go round him
    if (along > 700) for (const o of r.r.keys()) {
      if (o === ac || !o.alive) continue;
      const rel = _rel.copy(o.pos).sub(ac.pos), dd = rel.length();
      if (dd < 260 && rel.dot(ac.fwd) > 0.6 * dd) {
        const lat = rel.dot(ac.right);
        aim.addScaledVector(ac.right, lat > 0 ? -55 : 55).addScaledVector(ac.up, 12);
        break;
      }
    }
    p.desired.copy(aim).sub(ac.pos).normalize();
    p.thr = missed ? 0.7 : 1; p.ab = !missed; p.sqBrake = false;
    // separation from everyone in the race (the leader included)
    for (const o of r.r.keys()) {
      if (o === ac || !o.alive) continue;
      _rel.copy(ac.pos).sub(o.pos); const dd = _rel.length();
      if (dd < 38 && dd > 0.1) p.desired.addScaledVector(_rel, (38 - dd) / 38 * 0.6 / dd).normalize();
    }
  }

  /* ---------------- awareness: contact calls, "you're clear" ---------------- */
  function watch(dt) {
    const pl = player(), w = alive();
    if (!pl || !pl.alive || !w.length) return;
    SQ.watchT = (SQ.watchT || 0) + dt;
    if (SQ.watchT < 0.5) return;
    SQ.watchT = 0;
    const foes = RJ.combat.enemiesOf(pl).filter((e) => e.alive);
    let near = 0;
    for (const e of foes) {
      const d = e.pos.distanceTo(pl.pos);
      if (d < 14000) near++;
      if (d < 15000 && !SQ.seen.has(e) && ready("contact", 6)) {
        SQ.seen.add(e);
        const p = w.reduce((a, b) => (a.ac.pos.distanceTo(e.pos) < b.ac.pos.distanceTo(e.pos) ? a : b));
        const hot = _t.copy(pl.pos).sub(e.pos).normalize().dot(e.fwd) > 0.5;
        const h = RJ.bfm ? RJ.bfm.clock(pl, e.pos) : 12;
        say(cs(p), pick([`${lead()}, ${cs(p)}. Bandit, ${h} o'clock, ${Math.max(1, Math.round(d / NM))} miles, ${hot ? "hot" : "cold"}.`,
          `Hostile aircraft approaching, ${h} o'clock, ${Math.max(1, Math.round(d / NM))} miles.`,
          `Contact, ${shortOf(e)}, your ${h} o'clock, ${hot ? "nose hot" : "heading away"}.`]), { pri: 2 });
      }
    }
    if (near) { SQ.contact = true; SQ.clearT = 0; }
    else if (SQ.contact) {
      SQ.clearT = (SQ.clearT || 0) + 0.5;
      if (SQ.clearT > 5) {
        SQ.contact = false; SQ.seen.clear();
        const p = w[0];
        if (SQ.order !== "form") say(cs(p), pick(["You're clear, lead. Returning to formation.", "Scope's clean. Rejoining.", `Area's clear. ${SQ.cfg().call} flight rejoining.`]), { pri: 2 });
        if (SQ.order === "engage" || SQ.order === "attack") SQ.setOrder("cover", true);
      }
    }
  }

  /* ---------------- per frame (from main.js) ---------------- */
  SQ.update = function (dt) {
    const m = mode();
    if (m !== SQ.modeRef) { // a new flight: the old squadron went with the old world (combat.reset disposed it)
      SQ.modeRef = m; SQ.list = []; SQ.seen.clear(); SQ.contact = false; SQ.back = 0; SQ.mirror = false; SQ.order = "form";
      if (SQ.race) { const r = SQ.race; SQ.race = null; r.gates.forEach((g) => RJ.scene.remove(g.mesh)); raceHud(false); }
      SQ.autoDone = false; SQ.t = 0; SQ.rejoin = null; SQ.q = [];
      menu(false);
    }
    if (!m || !flying()) return;
    SQ.t = (SQ.t || 0) + dt;
    const pl = player();
    for (let i = 0; i < SQ.q.length; i++) if (SQ.q[i].at <= SQ.t) { const f = SQ.q[i].fn; SQ.q.splice(i--, 1); try { f(); } catch (e) { console.warn("squadron", e); } }
    // auto-join at the start of a flight (Squadron screen option)
    if (!SQ.autoDone && SQ.cfg().auto && SQ.t > 4 && pl.alive && pl.state === "flying" && !m.spectator && m.kind !== "mp") { SQ.autoDone = true; SQ.summon(null, "auto"); }
    // a respawned player jet: the squadron follows the new one
    for (const p of SQ.list) if (p.leader !== pl && pl.alive) p.leader = pl;
    // a respawn that cleared the world (Free Flight) took the squadron with it: they fly back in to find you
    const gone = SQ.list.filter((p) => !RJ.combat.aircraft.includes(p.ac));
    if (gone.length) {
      const back = gone.filter((p) => !p.sq.leaving && p.ac.state !== "dead").map((p) => p.ac.id);
      SQ.list = SQ.list.filter((p) => !gone.includes(p));
      if (SQ.race) endRace(true);
      if (back.length) SQ.rejoin = { ids: back, t: 0 };
    }
    if (SQ.rejoin && pl.alive && pl.state === "flying") {
      SQ.rejoin.t += dt;
      if (SQ.rejoin.t > 4) { const ids = SQ.rejoin.ids; SQ.rejoin = null; SQ.summon(ids, "respawn"); }
    }
    // leaving jets: removed once far away
    for (let i = SQ.list.length - 1; i >= 0; i--) {
      const p = SQ.list[i];
      if (!p.ac.alive && p.ac.state === "dead") { SQ.list.splice(i, 1); continue; }
      if (!p.sq.leaving) continue;
      p.sq.leaveT += dt;
      if (p.sq.leaveT > 70 || (p.ac.pos.distanceTo(pl.pos) > 14000 && p.sq.leaveT > 8)) { RJ.combat.remove(p.ac); SQ.list.splice(i, 1); }
    }
    // chase camera pull-back while the flight is in close formation (main.js chaseTarget reads camK)
    const close = SQ.cfg().cam !== false && alive().some((p) => p.mode === "form" && p.sq.err < 250);
    const want = close ? 1 + 0.75 * RJ.clamp(SQ.cfg().spacing, 0.6, 2) : 1;
    SQ._camK = RJ.damp(SQ._camK || 1, want, 0.8, dt);
    updateRace(dt);
    watch(dt);
    if (SQ.menu) menuTick(dt);
  };

  /* ---------------- talking: voice / typed commands ---------------- */
  const ALIAS = {};
  function aliases() {
    if (ALIAS._built) return ALIAS;
    const add = (k, id) => { k = k.toLowerCase().replace(/[^a-z0-9]/g, ""); if (k && !ALIAS[k]) ALIAS[k] = id; };
    for (const id of SQ.eligible()) {
      const a = RJ.AIRCRAFT[id];
      add(id, id); add(a.short, id); add(a.short.replace(/[a-z]+$/i, ""), id);
      const nick = a.name.replace(a.short, "").trim(); if (nick.length > 3) add(nick, id);
    }
    const extra = { f35: "f35a", lightning: "f35a", f18: "fa18e", fa18: "fa18e", f18e: "fa18e", superhornet: "fa18e", hornet: "fa18e", raptor: "f22", strikeeagle: "f15ex", f15: "f15c", eagle: "f15c", falcon: "f16", fightingfalcon: "f16",
      warthog: "a10", tomcat: "f14", phantom: "f4", mustang: "p51", nighthawk: "f117", stealthfighter: "f117", growler: "ea18g", blackwidow: "yf23", f23: "yf23", spirit: "b2", stealthbomber: "b2", raider: "b21", lancer: "b1b", b1: "b1b",
      stratofortress: "b52", valkyrie: "xb70", blackbird: "sr71", sr71: "sr71", embraer: "e175", boeing: "b738", "737": "b738", airbus: "a380", jumbo: "a380" };
    for (const k in extra) if (RJ.AIRCRAFT[extra[k]]) add(k, extra[k]);
    ALIAS._built = true;
    return ALIAS;
  }
  const NUMW = { one: 1, a: 1, an: 1, two: 2, pair: 2, three: 3, "1": 1, "2": 2, "3": 3 };
  /** Aircraft ids named in a sentence, with counts ("two F-16s", "an F-35 and an F-16"). */
  function jetsIn(t) {
    const A = aliases(), out = [];
    // "f 35", "f-35", "f thirty five" → f35
    let s = " " + t.replace(/\b(f|a|b|e|p|x|sr|yf|xb|fa|ea)[\s-]+(\d)/g, "$1$2").replace(/\bf ?a ?18\b/g, "fa18").replace(/super hornet/g, "superhornet").replace(/strike eagle/g, "strikeeagle").replace(/fighting falcon/g, "fightingfalcon").replace(/black widow/g, "blackwidow").replace(/stealth (bomber|fighter)/g, "stealth$1").replace(/[^a-z0-9 ]/g, " ") + " ";
    s = s.replace(/\bf thirty five\b/g, "f35").replace(/\bf twenty two\b/g, "f22").replace(/\bf sixteen\b/g, "f16").replace(/\bf fifteen\b/g, "f15").replace(/\bf eighteen\b/g, "f18").replace(/\bf fourteen\b/g, "f14");
    const words = s.trim().split(/\s+/);
    for (let i = 0; i < words.length; i++) {
      let w = words[i], id = A[w] || A[w.replace(/s$/, "")];
      if (!id) continue;
      if (w === "viper" || /^(viper|ghost|reaper|saber|hammer)$/.test(w)) continue;
      const n = NUMW[words[i - 1]] || 1;
      for (let k = 0; k < n; k++) out.push(id);
    }
    return out.slice(0, 3);
  }
  /** The wingman a line is addressed to ("Viper 2, move left", "Two, report"). */
  function addressee(t) {
    const call = SQ.cfg().call.toLowerCase();
    const m = t.match(new RegExp(`\\b(?:${call}|wingman|number)\\s*(one|two|three|1|2|3)\\b`)) || t.match(/^\s*(two|three|one)\b[ ,]/);
    if (!m) return null;
    const n = NUMW[m[1]];
    return alive().find((p) => p.sq.n === n) || null;
  }
  /** Parse a pilot's radio call. Returns true if it was a squadron command (handled here, not sent to Arthur). */
  SQ.hear = function (q) {
    const t = " " + String(q || "").toLowerCase().replace(/[’']/g, "'").replace(/[.!?]/g, " ").replace(/\s+/g, " ") + " ";
    if (!flying()) return false;
    const who = addressee(t);
    const squadWord = /\b(squadron|squad|wingm[ae]n|wingmen|flight|viper|ghost|reaper|saber|hammer|escort|formation)\b/.test(t) || !!who;
    const has = alive().length > 0;
    const jets = jetsIn(t);
    const want = /\b(request|send|bring|get|summon|call in|call|give me|add|need|scramble|i want|spawn)\b/.test(t);
    // summon specific jets: "request an F-35 and an F-16", "get my F-35 alongside me"
    if (jets.length && (want || /\b(alongside|beside|next to|with me|on my wing)\b/.test(t))) {
      const already = jets.map((id) => alive().find((p) => p.ac.id === id)).filter(Boolean);
      if (already.length === jets.length && /\b(alongside|beside|next to|side by side)\b/.test(t)) {
        SQ.setFormation("side", true);
        const p = already[0], other = alive().find((x) => x !== p && x.sq.slot === 0);
        if (other) other.sq.slot = p.sq.slot; p.sq.slot = 0;
        say(cs(p), pick(["Copy, sliding in alongside.", "Coming up on your wing, lead.", "Roger, side by side."]), { pri: 2 });
        return true;
      }
      const n = SQ.summon(jets, "request");
      if (n && /\b(alongside|beside|side by side|next to)\b/.test(t)) SQ.setFormation("side", true);
      return true;
    }
    if (/\b(bring in|summon|call in|scramble|send in|bring up)\b.*\b(squadron|squad|wingm[ae]n|wingmen|flight|team|boys|guys)\b/.test(t) || /\b(my|the) (squadron|wingmen|squad)\b.*\b(in|up|here)\b/.test(t) || /\bsummon (my )?(squadron|wingmen)\b/.test(t)) { SQ.summon(null, "voice"); return true; }
    if (!has) {
      if (squadWord || /\b(form up|race me|let's race|defend me|cover my six|return to formation)\b/.test(t)) { noWing(); arthur("No wingmen with us yet, sir. Say \"bring in my squadron\" and I'll call them."); return true; }
      return false;
    }
    if (/\b(dismiss|dismissed|you can go|go home|cleared to leave|that's all|stand down)\b/.test(t)) { SQ.dismiss(who); return true; }
    if (/\b(return to base|rtb|head home|back to base)\b/.test(t)) { SQ.dismiss(who, true); return true; }
    if (/\b(race|racing|drag race|full throttle)\b/.test(t) && !/\b(stop|cancel|end)\b/.test(t)) { SQ.startRace(); return true; }
    if (SQ.race && /\b(stop|cancel|end|abort)\b.*\brace\b/.test(t)) { endRace(false); return true; }
    if (/\b(break off|disengage|knock it off|cease fire|hold fire|weapons hold|break it off)\b/.test(t)) {
      SQ.setOrder("form", true);
      chorus((p, i) => i ? `${numWord(p.sq.n)}.` : pick(["Copy, breaking off.", "Knock it off, copy. Rejoining.", "Roger, disengaging."]));
      return true;
    }
    if (/\b(my target|attack (my|the) target|go for my|hit my target|engage my target)\b/.test(t)) { SQ.setOrder("attack"); return true; }
    if (/\b(defend me|protect me|protect my|cover me|cover my (six|back|tail)|watch my (six|back|tail)|escort me|guard me|keep them off)\b/.test(t)) { SQ.setOrder("cover"); return true; }
    if (/\b(engage|weapons free|go get (them|'em)|take (them|him|em) (out|down)|attack (the )?(hostile|bandit|enem)|kill (them|the bandits)|cleared hot)\b/.test(t)) { SQ.setOrder("engage"); return true; }
    if (/\b(status|sitrep|report in|check in|report)\b/.test(t) && (squadWord || /\b(report status|status report|sitrep)\b/.test(t))) { if (who) { const k = SQ.list; SQ.list = [who]; SQ.report(); SQ.list = k; } else SQ.report(); return true; }
    // formation shapes
    const shape = /\b(v formation|v-formation|vee|vic|v shape)\b/.test(t) ? "vee" : /\b(trail|line astern|single file|in a line behind)\b/.test(t) ? "trail" : /\bechelon\b/.test(t) ? "echelon"
      : /\b(finger ?four|fingertip|wing formation|standard formation|military formation|tactical formation)\b/.test(t) ? "wing" : /\b(side by side|line abreast|alongside|beside me|next to me|abreast)\b/.test(t) ? "side" : null;
    if (shape) { SQ.setFormation(shape); return true; }
    if (/\b(tight|tighten|close up|close it up|closer|move in|bring it in)\b/.test(t)) { SQ.space(0.75); return true; }
    if (/\b(spread out|spread|loosen|open up|give me (some )?room|wider|space out|back off a bit)\b/.test(t)) { SQ.space(1.35); return true; }
    const side = /\b(left)\b/.test(t) ? "left" : /\b(right)\b/.test(t) ? "right" : null;
    if (side && /\b(move|go|slide|shift|get|to my|on my|cross)\b/.test(t)) { SQ.moveSide(side, who); return true; }
    if (/\b(fall back|drop back|back off|hang back)\b/.test(t)) { SQ.fallBack(); return true; }
    if (/\b(form up|form on me|rejoin|return to formation|back in formation|follow me|on me|join up|regroup|formation)\b/.test(t)) { SQ.back = 0; SQ.setOrder("form"); return true; }
    return false;
  };

  /* ---------------- radio menu (keyboard / touch fallback) ---------------- */
  const ITEMS = [
    { k: "1", t: () => (alive().length ? "Form up on me" : "Bring in my squadron"), f: () => (alive().length ? (SQ.back = 0, SQ.setOrder("form")) : SQ.summon(null, "menu")) },
    { k: "2", t: () => `Formation: ${FORMS[SQ.cfg().form].short} → ${FORMS[nextForm()].short}`, f: () => SQ.setFormation(nextForm()) },
    { k: "3", t: () => "Tighten formation", f: () => SQ.space(0.75) },
    { k: "4", t: () => "Spread out", f: () => SQ.space(1.35) },
    { k: "5", t: () => "Defend me / cover my six", f: () => SQ.setOrder("cover") },
    { k: "6", t: () => "Engage hostiles", f: () => SQ.setOrder("engage") },
    { k: "7", t: () => (SQ.race ? "End the race" : "Race me"), f: () => (SQ.race ? endRace(false) : SQ.startRace()) },
    { k: "8", t: () => "Status report", f: () => SQ.report() },
    { k: "0", t: () => (alive().length ? "Dismiss squadron" : "Close"), f: () => (alive().length ? SQ.dismiss() : null) }
  ];
  function nextForm() { const ks = Object.keys(FORMS); return ks[(ks.indexOf(SQ.cfg().form) + 1) % ks.length]; }
  function menuEl() {
    let el = document.getElementById("sq-radio");
    if (el) return el;
    const st = document.createElement("style");
    st.textContent = `#sq-radio{position:fixed;left:16px;top:50%;transform:translateY(-50%);z-index:40;min-width:250px;max-width:min(320px,80vw);padding:10px 12px;border:1px solid rgba(120,220,160,.45);border-radius:6px;background:rgba(4,14,10,.82);color:#c8ffd9;font:13px/1.35 ui-monospace,Menlo,Consolas,monospace;backdrop-filter:blur(3px)}
    #sq-radio h4{margin:0 0 6px;font:700 11px/1 system-ui;letter-spacing:.2em;color:#7dffb0}
    #sq-radio button{display:flex;gap:10px;width:100%;text-align:left;padding:6px 6px;border:0;border-radius:3px;background:none;color:inherit;font:inherit;cursor:pointer}
    #sq-radio button:hover,#sq-radio button:focus-visible{background:rgba(120,255,170,.14);outline:none}
    #sq-radio b{color:#ffd27a;min-width:1.2em}
    #sq-radio .ft{margin-top:6px;opacity:.65;font-size:11px}
    #sq-race{position:fixed;right:16px;top:96px;z-index:30;padding:8px 12px;border:1px solid rgba(255,190,80,.5);border-radius:6px;background:rgba(16,10,2,.75);color:#ffe3b0;font:12px/1.45 ui-monospace,Menlo,Consolas,monospace;pointer-events:none;min-width:190px}
    #sq-race h4{margin:0 0 4px;font:700 11px/1 system-ui;letter-spacing:.2em;color:#ffb31c}
    #sq-race .me{color:#fff;font-weight:700}
    @media (max-width:640px){#sq-radio{left:8px;top:auto;bottom:210px;transform:none;font-size:12px}#sq-race{top:64px;right:8px}}
    @media (max-height:520px){#sq-radio{top:8px;bottom:auto;transform:none;max-height:calc(100vh - 16px);overflow:auto;font-size:11px;padding:6px 10px}}`;
    document.head.appendChild(st);
    el = document.createElement("div"); el.id = "sq-radio"; el.hidden = true;
    el.setAttribute("role", "menu"); el.setAttribute("aria-label", "Squadron radio");
    document.body.appendChild(el);
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-k]"); if (b) choose(b.dataset.k); });
    return el;
  }
  function menu(on) {
    SQ.menu = !!on; SQ.menuT = 0;
    const el = document.getElementById("sq-radio") || (on ? menuEl() : null);
    if (!el) return;
    el.hidden = !on;
    if (on) renderMenu();
  }
  function renderMenu() {
    const el = menuEl(), w = alive();
    el.innerHTML = `<h4>📻 ${SQ.cfg().call.toUpperCase()} FLIGHT · ${w.length ? w.map((p) => `${p.sq.n}:${shortOf(p.ac)}`).join(" ") : "NO WINGMEN"}</h4>` +
      ITEMS.map((it) => `<button data-k="${it.k}" role="menuitem"><b>${it.k}</b><span>${it.t()}</span></button>`).join("") +
      `<div class="ft">${keyName()} closes · or hold ${RJ.keyLabel ? RJ.keyLabel(S().keys.talk || "y") : "Y"} and say it</div>`;
  }
  const keyName = () => (RJ.keyLabel ? RJ.keyLabel(S().keys.squad || "9") : "9");
  function choose(k) {
    const it = ITEMS.find((i) => i.k === k);
    menu(false);
    if (it) { RJ.audio.beep(1500, 0.04, 0.04); it.f(); }
  }
  function menuTick(dt) { SQ.menuT += dt; if (SQ.menuT > 8) menu(false); }
  SQ.toggleMenu = () => { if (!flying()) return; menu(!SQ.menu); };
  // keys: the radio key opens the menu; while it is open, digits pick an item and never reach the flight controls
  addEventListener("keydown", (e) => {
    if (!RJ.state || RJ.state.mode !== "playing" || RJ.input.capture) return;
    const tag = (e.target && e.target.tagName) || "";
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    const k = (e.key || "").toLowerCase(), key = (S().keys && S().keys.squad) || "9";
    if (k === key && !e.repeat) { e.preventDefault(); e.stopImmediatePropagation(); SQ.toggleMenu(); return; }
    if (SQ.menu) {
      if (/^[0-8]$/.test(k)) { e.preventDefault(); e.stopImmediatePropagation(); choose(k); }
      else if (k === "escape") { e.preventDefault(); e.stopImmediatePropagation(); menu(false); }
    }
  }, true);
  // touch: a radio button beside the other pads
  function touchButton() {
    const box = document.querySelector("#touch .pads2");
    if (!box || document.getElementById("t-sqd")) return;
    const b = document.createElement("button"); b.className = "pad sm"; b.id = "t-sqd"; b.textContent = "SQD";
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); SQ.toggleMenu(); });
    box.appendChild(b);
  }

  /* ---------------- race HUD ---------------- */
  function raceHud(on) {
    let el = document.getElementById("sq-race");
    if (!on) { if (el) el.hidden = true; return; }
    if (!el) { menuEl(); el = document.createElement("div"); el.id = "sq-race"; document.body.appendChild(el); }
    const r = SQ.race, pl = player(); if (!r || !pl) return;
    el.hidden = false;
    const st = r.r.get(pl), N = r.gates.length;
    const head = r.phase === "go" ? `GATE ${Math.min(st.next + 1, N)}/${N}${r.gates[st.next] ? ` · ${(pl.pos.distanceTo(r.gates[st.next].p) / 1000).toFixed(1)} km` : ""}` : r.phase === "grid" ? "LINE UP ABREAST" : "GET READY";
    const order = ranks(r);
    const name = (a) => (a === pl ? "YOU" : (a.sq ? a.sq.call : a.callsign) + " " + shortOf(a));
    const time = r.phase === "go" ? `${(now() - r.start).toFixed(1)} s` : "";
    el.innerHTML = `<h4>RACE · ${head}</h4>${order.map((a, i) => `<div class="${a === pl ? "me" : ""}">${i + 1}. ${name(a)}${r.r.get(a).fin ? " ✓" : ""}</div>`).join("")}<div style="opacity:.7">${time}</div>`;
  }

  /* ---------------- Squadron screen ---------------- */
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const CSS = `
  #scr-squad .panel{max-width:1040px;width:min(1040px,94vw);max-height:92vh;overflow:auto}
  .sq-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}
  .sq-card{padding:12px 14px;border:1px solid rgba(140,200,255,.25);border-radius:6px;background:linear-gradient(160deg,rgba(14,24,40,.8),rgba(6,10,16,.8));display:grid;gap:8px}
  .sq-card .cl{font:700 12px/1 system-ui;letter-spacing:.2em;color:#8fd0ff}
  .sq-card select{width:100%;padding:7px 8px;border-radius:4px;border:1px solid rgba(255,255,255,.2);background:#0b1220;color:#e8eef6;font:inherit}
  .sq-card .rl{font-size:12px;opacity:.75;min-height:2.6em}
  .sq-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .sq-dia{width:100%;max-width:420px;height:auto;background:rgba(0,0,0,.25);border-radius:6px;border:1px solid rgba(255,255,255,.08)}
  .sq-help{columns:2 260px;font-size:13px;line-height:1.6;opacity:.9}
  .sq-help b{color:#ffd27a}
  .sq-cols{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,420px);gap:16px;align-items:start}
  @media (max-width:760px){.sq-cols{grid-template-columns:1fr}}`;
  function build() {
    if (document.getElementById("scr-squad")) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const el = document.createElement("div");
    el.className = "screen scrim-left"; el.id = "scr-squad"; el.hidden = true;
    el.innerHTML = `<div class="panel setup">
      <div><p class="eyebrow">Mode 07 · New</p><h2 class="title">SQUADRON</h2><p class="ds">Pick up to three wingmen, any aircraft, any mix. Call them in during any flight: they fly in from the distance, form up on you, race you, and fight for you.</p></div>
      <section class="group"><h3>Wingmen</h3><div class="sq-grid" id="sq-slots"></div></section>
      <div class="sq-cols">
        <div>
          <section class="group"><h3>Callsign</h3><div class="chips" id="sq-call"></div></section>
          <section class="group"><h3>Formation</h3><div class="chips" id="sq-form"></div></section>
          <section class="group"><h3>Spacing <span id="sq-spv" style="opacity:.7"></span></h3><input type="range" id="sq-space" min="0.6" max="3" step="0.1" style="width:100%;max-width:360px" aria-label="Formation spacing"></section>
          <section class="group"><h3>Start of each flight</h3><div class="chips" id="sq-auto"></div></section>
          <section class="group"><h3>Chase camera</h3><div class="chips" id="sq-cam"></div></section>
        </div>
        <svg class="sq-dia" id="sq-dia" viewBox="-110 -30 220 200" role="img" aria-label="Formation diagram"></svg>
      </div>
      <section class="group"><h3>Radio commands</h3><div class="sq-help" id="sq-help"></div></section>
      <div class="actions"><button class="ghost" id="sq-back">Back</button></div>
    </div>`;
    document.body.appendChild(el);
    if (RJ.ui.SCREENS && !RJ.ui.SCREENS.includes("scr-squad")) RJ.ui.SCREENS.push("scr-squad");
    document.getElementById("sq-back").onclick = () => {
      RJ.ui.click && RJ.ui.click();
      const ret = SQ.ret || "scr-main"; SQ.ret = null;
      if (ret === "scr-main") { RJ.ui.refreshMain && RJ.ui.refreshMain(); }
      RJ.ui.show(ret);
    };
  }
  SQ.render = function () {
    build();
    const c = SQ.cfg(), ids = SQ.eligible();
    const groups = {};
    for (const id of ids) { const a = RJ.AIRCRAFT[id], g = a.cat || "other"; (groups[g] = groups[g] || []).push(id); }
    const GN = { modern: "Modern fighters", historic: "Historic", special: "Special", recon: "Recon & experimental", bomber: "Bombers", airliner: "Airliners", other: "Other" };
    const opts = (sel) => `<option value="">— Empty slot —</option>` + Object.keys(groups).map((g) => `<optgroup label="${esc(GN[g] || g)}">${groups[g].map((id) => `<option value="${id}"${id === sel ? " selected" : ""}>${esc(RJ.AIRCRAFT[id].name)}</option>`).join("")}</optgroup>`).join("");
    document.getElementById("sq-slots").innerHTML = [0, 1, 2].map((i) => {
      const id = c.slots[i], a = id && RJ.AIRCRAFT[id];
      return `<div class="sq-card"><span class="cl">${esc(c.call.toUpperCase())} ${i + 1}</span>
        <select data-slot="${i}" aria-label="${esc(c.call)} ${i + 1} aircraft">${opts(id)}</select>
        <div class="rl">${a ? esc(a.role || "") : "No jet in this slot."}</div>
        <div class="sq-row">${Object.keys(SKILLS).map((k) => `<button class="chip" data-skill="${i}" data-v="${k}" aria-pressed="${c.skill[i] === k}">${SKILLS[k]}</button>`).join("")}</div></div>`;
    }).join("");
    document.getElementById("sq-call").innerHTML = CALLS.map((k) => `<button class="chip" data-call="${k}" aria-pressed="${c.call === k}">${k}</button>`).join("");
    document.getElementById("sq-form").innerHTML = Object.keys(FORMS).map((k) => `<button class="chip" data-form="${k}" aria-pressed="${c.form === k}">${FORMS[k].name}</button>`).join("");
    document.getElementById("sq-auto").innerHTML = [["0", "Call them in when I ask"], ["1", "Join me automatically"]].map(([v, n]) => `<button class="chip" data-auto="${v}" aria-pressed="${String(+!!c.auto) === v}">${n}</button>`).join("");
    document.getElementById("sq-cam").innerHTML = [["1", "Pull back to show the formation"], ["0", "Stay close"]].map(([v, n]) => `<button class="chip" data-cam="${v}" aria-pressed="${String(+(c.cam !== false)) === v}">${n}</button>`).join("");
    const sp = document.getElementById("sq-space"); sp.value = c.spacing; document.getElementById("sq-spv").textContent = `×${(+c.spacing).toFixed(1)}`;
    diagram();
    const K = keyName(), T = RJ.keyLabel ? RJ.keyLabel(S().keys.talk || "y") : "Y";
    document.getElementById("sq-help").innerHTML = [
      `<b>Voice:</b> hold ${T} (or tap the mic) and talk. <b>Typing:</b> press Enter. <b>Radio menu:</b> ${K}, then a number.`,
      `<b>Summon:</b> "Bring in my squadron" · "Request an F-35 and an F-16" · "Get my F-22 alongside me"`,
      `<b>Formation:</b> "Form up" · "Fly alongside me" · "V formation" · "Trail" · "Echelon" · "Tighten formation" · "Spread out" · "Move to my left" · "Viper 2, move right" · "Fall back"`,
      `<b>Combat:</b> "Defend me" · "Cover my six" · "Engage hostile aircraft" · "Attack my target" · "Break off" · "Return to formation"`,
      `<b>Race:</b> "Let's race" · "Race me" · "Full throttle" — 8 gates, follow the waypoint`,
      `<b>General:</b> "Report status" · "Viper 3, report" · "Dismiss squadron" · "Return to base"`
    ].map((x) => `<p style="margin:0 0 8px">${x}</p>`).join("");
    const el = document.getElementById("scr-squad");
    el.onchange = (e) => {
      const s = e.target.closest("[data-slot]");
      if (s) { c.slots[+s.dataset.slot] = s.value || null; save(); SQ.render(); }
      if (e.target.id === "sq-space") { c.spacing = +e.target.value; save(); document.getElementById("sq-spv").textContent = `×${c.spacing.toFixed(1)}`; diagram(); }
    };
    el.oninput = (e) => { if (e.target.id === "sq-space") { c.spacing = +e.target.value; document.getElementById("sq-spv").textContent = `×${c.spacing.toFixed(1)}`; diagram(); } };
    el.onclick = (e) => {
      const b = e.target.closest("button"); if (!b) return;
      if (b.dataset.skill != null) { c.skill[+b.dataset.skill] = b.dataset.v; }
      else if (b.dataset.call) c.call = b.dataset.call;
      else if (b.dataset.form) c.form = b.dataset.form;
      else if (b.dataset.auto != null) c.auto = b.dataset.auto === "1";
      else if (b.dataset.cam != null) c.cam = b.dataset.cam === "1";
      else return;
      RJ.ui.click && RJ.ui.click(); save(); SQ.render();
    };
  };
  /** Top-down sketch of the chosen formation with the jets in their slots. */
  function diagram() {
    const c = SQ.cfg(), F = FORMS[c.form], svg = document.getElementById("sq-dia"); if (!svg) return;
    let ex = 0.1, ez = 0.1;
    F.slots.forEach((o, i) => { if (c.slots[i]) { ex = Math.max(ex, Math.abs(o[0]) * c.spacing); ez = Math.max(ez, o[2] * c.spacing); } });
    const k = Math.min(16 * c.spacing, 88 / ex, 130 / ez) / c.spacing;
    const jet = (x, y, lab, me) => `<g transform="translate(${x},${y})"><path d="M0,-9 L3,0 L10,5 L3,4 L2,9 L-2,9 L-3,4 L-10,5 L-3,0 Z" fill="${me ? "#ffd27a" : "#8fd0ff"}"/><text y="22" text-anchor="middle" font-size="8" fill="#cfe3f5" font-family="system-ui">${esc(lab)}</text></g>`;
    let s = `<text x="0" y="-16" text-anchor="middle" font-size="9" fill="#7dffb0" font-family="system-ui" letter-spacing="2">${esc(F.short)} · ×${(+c.spacing).toFixed(1)}</text>`;
    s += jet(0, 8, "YOU", true);
    F.slots.forEach((o, i) => { const id = c.slots[i]; if (!id) return; s += jet(o[0] * k * c.spacing, 8 + o[2] * k * c.spacing, `${c.call} ${i + 1} · ${RJ.AIRCRAFT[id].short}`); });
    svg.innerHTML = s;
  }
  SQ.show = function (ret) { SQ.ret = ret || "scr-main"; SQ.render(); RJ.ui.show("scr-squad"); };
  function addButtons() {
    const modes = document.querySelector("#scr-main .modes");
    if (modes && !document.getElementById("btn-squad")) {
      const b = document.createElement("button");
      b.className = "mode"; b.id = "btn-squad";
      b.innerHTML = `<span class="k">MODE 07 · NEW</span><span class="nm">SQUADRON</span><span class="ds">Pick up to three AI wingmen. Call them in on the radio, fly formation, race them, and let them defend you.</span>`;
      b.onclick = () => { RJ.ui.click && RJ.ui.click(); SQ.show("scr-main"); };
      modes.appendChild(b);
    }
    const pz = document.getElementById("pz-settings");
    if (pz && !document.getElementById("pz-squad")) {
      const b = document.createElement("button"); b.className = "ghost"; b.id = "pz-squad"; b.textContent = "Squadron";
      b.onclick = () => { RJ.ui.click && RJ.ui.click(); SQ.show("scr-pause"); };
      pz.parentNode.insertBefore(b, pz);
    }
    touchButton();
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", addButtons); else addButtons();
  setTimeout(addButtons, 0);
})(window.RJ);

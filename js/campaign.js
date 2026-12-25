/* Jet City — the Merge Update, part 4: a reason to come back.
 *   Ace Campaign:  ten named rival aces, each with a signature jet, paint scheme, fighting style and trick, beaten in
 *                  order. Beat one and his paint scheme is yours in the hangar.
 *   Pilot rank:    a fighter-pilot rating from Rookie to Legend, earned by kills, wins, medals and aces.
 *   Medals:        gun kills, guns-only wins, comebacks, five kills in a sortie, notching, untouchable wins…
 *   Debrief:       after every dogfight: max G, time on their six, time defensive, missiles you beat and how, corner
 *                  speed time, accuracy, the medals earned, and the rank bar (the results screen's replay shows the kill).
 *   School:        Arthur's dogfight school, five lessons: lock and launch, guns, beating missiles, corner speed and a
 *                  first one-on-one.
 * All of it runs on the normal dogfight (modes.js Dogfight) and AI (combat.js Pilot); progress is kept with the rest of
 * the pilot record (RJ.progress.merge). */
(function (RJ) {
  "use strict";
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), DEG = Math.PI / 180;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const CP = (RJ.campaign = {});
  const M = RJ.modes;

  /* ---------------- progress ---------------- */
  function P() {
    const p = RJ.progress.merge || (RJ.progress.merge = {});
    p.rating = p.rating || 0; p.aces = p.aces || {}; p.medals = p.medals || {}; p.school = p.school || {};
    p.gunKills = p.gunKills || 0; p.notched = p.notched || 0; p.sorties = p.sorties || 0; p.kills = p.kills || 0;
    return p;
  }
  CP.RANKS = [[0, "Rookie"], [300, "Wingman"], [900, "Flight Lead"], [2000, "Veteran"], [3500, "Ace"], [6000, "Double Ace"], [9500, "Top Gun"], [14000, "Legend"]];
  CP.rank = (r) => {
    r = r == null ? P().rating : r;
    let i = 0; while (i + 1 < CP.RANKS.length && r >= CP.RANKS[i + 1][0]) i++;
    const nx = CP.RANKS[i + 1];
    return { i, name: CP.RANKS[i][1], floor: CP.RANKS[i][0], next: nx ? nx[0] : null, nextName: nx ? nx[1] : null, rating: r };
  };

  /* ---------------- medals ---------------- */
  CP.MEDALS = [
    { id: "gunslinger", name: "Gunslinger", desc: "Shoot down 10 jets with the gun" },
    { id: "knife", name: "Knife Fighter", desc: "Win a fight with the gun alone: no missiles fired" },
    { id: "comeback", name: "Comeback", desc: "Win after your airframe dropped below 25%" },
    { id: "aceday", name: "Ace in a Day", desc: "Five kills in one sortie" },
    { id: "untouchable", name: "Untouchable", desc: "Win a fight without taking a single hit" },
    { id: "notch", name: "Ghost in the Notch", desc: "Defeat 5 radar missiles by notching them" },
    { id: "dancer", name: "Flare Dancer", desc: "Beat 3 missiles in one sortie" },
    { id: "energy", name: "Energy Fighter", desc: "Score a kill after 30 s of turning at corner speed" },
    { id: "slayer", name: "Ace Slayer", desc: "Beat all ten rival aces" },
    { id: "graduate", name: "Graduate", desc: "Pass all five lessons of Arthur's dogfight school" }
  ];
  function award(id, out) {
    const p = P();
    if (p.medals[id]) { p.medals[id]++; return; }
    p.medals[id] = 1; p.rating += 150; out.push(id);
  }

  /* ---------------- the rival aces ---------------- */
  const SKILL_PLUS = { react: 0.08, gUse: 1.0, aim: 1.25 * DEG, flare: 1.0, mslRate: 0.9, evade: 1.0, lead: 1.0, minAgl: 130 };
  CP.ACES = [
    { id: "grinder", name: "Viktor “Grinder” Hale", call: "Grinder", jet: "f4", arena: "desert", time: "noon", weather: "clear", style: "brawler", persona: "aggressive", skill: "veteran", hp: 1.25,
      paint: { name: "Ace: Grinder's Rust", body: 0x6b4a2e, trim: 0x2b2b2b, accent: 0xd9a21b },
      trick: "A brawler in an old Phantom. He closes to guns range and hangs on. Shoot early, and don't let a slow turning fight drag on.",
      brief: "First up, sir: Viktor Hale, call sign Grinder. Old Phantom, older habits. He'll close to guns range and hang on. Use your missiles early.",
      lines: { merge: ["Come here, kid!", "Let's dance, rookie."], hurt: ["Lucky shot!", "You'll pay for that!"], win: ["Back to flight school, kid."], lose: ["Not bad... for a rookie."] } },
    { id: "sidewinder", name: "Mara “Sidewinder” Ost", call: "Sidewinder", jet: "f16", arena: "mountains", time: "golden", weather: "scattered", style: "turner", persona: "steady", skill: "veteran", hp: 1.2,
      paint: { name: "Ace: Sidewinder", body: 0x1f3b5c, trim: 0xe8e8e8, accent: 0xff5a1f },
      trick: "A turning-fight specialist in a Viper. She'll try to make you overshoot. Hold corner speed and fight in the vertical.",
      brief: "Mara Ost, Sidewinder. F-16, and she can turn on a sixpence. Hold corner speed and don't overshoot her.",
      lines: { merge: ["Let's see you turn.", "Tally ho."], hurt: ["Okay, you're good."], win: ["Too fast, too far. Every time."], lose: ["Good fight. I'll get you next time."] } },
    { id: "longbow", name: "Elias “Longbow” Crane", call: "Longbow", jet: "f14", arena: "ocean", time: "morning", weather: "scattered", style: "sniper", persona: "missile", skill: "veteran", hp: 1.2,
      paint: { name: "Ace: Longbow", body: 0x8a8f86, trim: 0x4b4f49, accent: 0xc8102e },
      trick: "A Tomcat that shoots Phoenix missiles from very long range. Notch them with chaff, then close the distance fast.",
      brief: "Elias Crane, Longbow. Tomcat with Phoenix missiles: he'll shoot from very far away. Put them on your beam, chaff, and close in.",
      lines: { merge: ["You made it this close? Impressive."], hurt: ["Damn! Breaking off!"], win: ["Long range, long odds. Mine."], lose: ["Should have kept my distance."] } },
    { id: "twins", name: "The Kessler Twins", call: "Kessler", jet: "f15c", count: 2, arena: "mountains", time: "noon", weather: "scattered", style: ["turner", "boomer"], persona: ["aggressive", "steady"], skill: "ace", hp: 1.1,
      paint: { name: "Ace: Kessler Twins", body: 0x2a2d33, trim: 0x8a1c1c, accent: 0xe0e0e0 },
      trick: "Two F-15Cs that fight as a pair: one drags you, the other swings wide to sandwich you. Keep both in view; take the easy one first.",
      brief: "The Kessler twins. Two Eagles, one brain. One will drag you while the other comes round your side. Watch the arrows at the edge of the screen.",
      lines: { merge: ["Bracket him!", "I'll take the left."], hurt: ["Brother, I'm hit!"], win: ["Two on one. Never fair."], lose: ["Brother, eject!"] } },
    { id: "ghost", name: "Noor “Ghost” Haddad", call: "Ghost", jet: "f35a", arena: "clouds", time: "afternoon", weather: "cloudsea", style: "sniper", persona: "cautious", skill: "ace", hp: 1.15, stealth: 1.7,
      paint: { name: "Ace: Ghost", body: 0x3c4248, trim: 0x2a2f34, accent: 0x7fd0ff },
      trick: "Stealth: your radar barely holds her. Get close, use heat seekers (they don't care about stealth) or the gun.",
      brief: "Noor Haddad, Ghost. F-35, and she's nearly invisible to radar. Get close and switch to heat seekers with Z.",
      lines: { merge: ["You can't shoot what you can't see."], hurt: ["How did you find me?"], win: ["Never saw me coming."], lose: ["Seen. Finally."] } },
    { id: "hammer", name: "Bruno “Hammerhead” Voss", call: "Hammerhead", jet: "f15ex", arena: "mountains", time: "afternoon", weather: "scattered", style: "boomer", persona: "aggressive", skill: "ace", hp: 1.25,
      paint: { name: "Ace: Hammerhead", body: 0x6d7680, trim: 0x30353b, accent: 0xffb81c },
      trick: "Boom and zoom: he dives in, shoots, and climbs away. Don't chase him uphill; make him come down to you.",
      brief: "Bruno Voss, Hammerhead. Big, fast F-15EX. He dives, shoots and zooms away. Don't follow him into the climb.",
      lines: { merge: ["Hammer down!"], hurt: ["You dented my jet!"], win: ["Speed wins."], lose: ["Ran out of sky."] } },
    { id: "valkyrie", name: "Ingrid “Valkyrie” Strand", call: "Valkyrie", jet: "fa18e", arena: "sf", time: "golden", weather: "scattered", style: "turner", persona: "aggressive", skill: "ace", hp: 1.2,
      paint: { name: "Ace: Valkyrie", body: 0xe9edf0, trim: 0x0d2c6c, accent: 0xc8102e },
      trick: "Flies the Cobra: overshoot her and she'll stop dead and shoot you as you pass. Never fly slow in front of her.",
      brief: "Ingrid Strand, Valkyrie. Super Hornet, and she loves the Cobra. If you overshoot, she'll stop dead and you'll fly straight into her guns.",
      lines: { merge: ["Overshoot me. I dare you."], hurt: ["Hm. Better than I thought."], win: ["Right into my sights."], lose: ["Well flown."] } },
    { id: "widow", name: "Jonah “Widow” Price", call: "Widow", jet: "yf23", arena: "nyc", time: "sunset", weather: "scattered", style: "sniper", persona: "cautious", skill: "ace", hp: 1.2,
      paint: { name: "Ace: Widow", body: 0x151617, trim: 0x2d2f31, accent: 0xb31b1b },
      trick: "Hit and run. When he's hurt he disengages and comes back later. Don't let him escape: finish him while he runs.",
      brief: "Jonah Price, Widow. YF-23 over New York. He hits and runs; if you hurt him he'll run and come back. Chase him down.",
      lines: { merge: ["Welcome to my city."], hurt: ["Disengaging... for now."], win: ["Patience."], lose: ["Caught... in my own web."] } },
    { id: "tsar", name: "Dmitri “Tsar” Volkov", call: "Tsar", jet: "su57", arena: "mountains", time: "golden", weather: "scattered", style: "turner", persona: "aggressive", skill: "plus", hp: 1.3,
      paint: { name: "Ace: Tsar", body: 0x6f7f8a, trim: 0x3a4a56, accent: 0xd4a640 },
      trick: "Thrust vectoring: Kulbits and post-stall turns. He'll out-turn you slow. Keep your speed up and fight in the vertical.",
      brief: "Dmitri Volkov, Tsar. Su-57 with thrust vectoring: Kulbits, post-stall turns, the lot. Keep your speed, sir, and go vertical.",
      lines: { merge: ["Now you face the Tsar."], hurt: ["Impossible!"], win: ["Kneel."], lose: ["A worthy... opponent."] } },
    { id: "king", name: "Commander “Raptor King” Sato", call: "Raptor King", jet: "f22", arena: "clouds", time: "sunset", weather: "cloudsea", style: "boomer", persona: "aggressive", skill: "plus", hp: 1.4, escorts: ["su57", "su57"], wing: true,
      paint: { name: "Ace: Raptor King", body: 0x1a1c20, trim: 0xd4a640, accent: 0xd4a640 },
      trick: "The best pilot in the sky, in an F-22 with two Su-57 escorts. You get a wingman. Kill the escorts, save your missiles for him.",
      brief: "This is it, sir. Commander Sato, the Raptor King. F-22, two Su-57 escorts. You have a wingman this time: use him. Kill the escorts first.",
      lines: { merge: ["So you're the one who beat them all."], hurt: ["Finally, a real fight!"], win: ["Long live the king."], lose: ["The crown... is yours."] } }
  ];
  // the aces' paint schemes: hidden in the hangar until that ace is beaten
  for (const a of CP.ACES) RJ.PAINTS["ace_" + a.id] = Object.assign({ hidden: !P().aces[a.id] }, a.paint);
  CP.unlockedAce = (i) => i === 0 || !!P().aces[CP.ACES[i - 1].id];

  /* ---------------- the sortie tracker (every player dogfight) ---------------- */
  const S = (CP.sortie = {});
  CP.reset = function () {
    Object.assign(S, { t: 0, maxG: 0, sixT: 0, defT: 0, cornerT: 0, beat: 0, notched: 0, minHp: 1, gunKills: 0, mslKills: 0, kills: 0, hits: 0, on: false });
  };
  CP.reset();
  CP.frame = function (dt, pl) {
    const m = RJ.game.mode;
    if (!m || m.kind !== "fight" || m.spectator || !pl || !pl.alive) return;
    S.on = true; S.t += dt;
    S.maxG = Math.max(S.maxG, pl.g || 0);
    S.minHp = Math.min(S.minHp, pl.hp / pl.maxHp);
    const F = pl.spec.flight;
    const corner = (F.corner || F.vstall * Math.sqrt(F.gmax) * 1.05) / Math.sqrt(pl.massK ? pl.massK() : 1);
    const ias = RJ.ias(pl.speed, pl.pos.y);
    if (pl.g > 4 && Math.abs(ias - corner) < corner * 0.1) S.cornerT += dt;
    if (m.onCorner) m.onCorner(dt, pl.g > 5 && Math.abs(ias - corner) < corner * 0.1);
    let six = false, def = false;
    for (const e of RJ.combat.enemiesOf(pl)) {
      const d = e.pos.distanceTo(pl.pos); if (d > 1800) continue;
      if (RJ.bfm.ata(pl, e) < 30 && RJ.bfm.aspect(pl, e).aa < 60) six = true;
      if (RJ.bfm.ata(e, pl) < 30 && RJ.bfm.aspect(e, pl).aa < 60) def = true;
    }
    if (six) S.sixT += dt; if (def) S.defT += dt;
  };
  RJ.on("missileDefeated", (e) => { if (e.target && e.target.isPlayer) { S.beat++; if (e.how === "notched") { S.notched++; P().notched++; } } });
  RJ.on("destroyed", (d) => {
    const m = RJ.game && RJ.game.mode; if (!m || m.kind !== "fight" || m.spectator) return;
    if (d.by && d.by.isPlayer && d.ac !== d.by && d.ac.team !== d.by.team) {
      S.kills++; P().kills++;
      if (d.cause === "gun") { S.gunKills++; P().gunKills++; } else if (d.cause === "missile") S.mslKills++;
    }
  });

  /** End of any dogfight: medals, rating, and the debrief panel for the results screen. */
  CP.finish = function (mode, win) {
    const p = P(), pl = mode.player, st = pl ? pl.stats : {};
    const fresh = [];
    p.sorties++;
    let gain = S.kills * 50 + (win ? 100 : 0);
    if (p.gunKills >= 10) award("gunslinger", fresh);
    if (win && S.gunKills > 0 && !st.msl) award("knife", fresh);
    if (win && S.minHp < 0.25) award("comeback", fresh);
    if (S.kills >= 5) award("aceday", fresh);
    if (win && S.kills > 0 && !st.dmgTaken) award("untouchable", fresh);
    if (p.notched >= 5) award("notch", fresh);
    if (S.beat >= 3) award("dancer", fresh);
    if (S.kills > 0 && S.cornerT >= 30) award("energy", fresh);
    if (CP.ACES.every((a) => p.aces[a.id])) award("slayer", fresh);
    if (CP.LESSONS.every((l) => p.school[l.id])) award("graduate", fresh);
    const before = CP.rank(p.rating);
    p.rating += gain;
    RJ.saveProgress();
    return { gain: gain + fresh.length * 150, fresh, before, after: CP.rank(p.rating), st };
  };
  const fmtT = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  CP.debriefHTML = function (r, extra) {
    const st = r.st || {}, acc = st.shots ? Math.round(st.hits / st.shots * 100) : 0;
    const rows = [
      ["Max G", S.maxG.toFixed(1)], ["Time on their six", fmtT(S.sixT)], ["Time defensive", fmtT(S.defT)],
      ["Missiles beaten", `${S.beat}${S.notched ? ` (${S.notched} notched)` : ""}`], ["At corner speed", fmtT(S.cornerT)],
      ["Gun accuracy", `${acc}%`], ["Kills", `${S.kills}${S.kills ? ` (${S.gunKills} guns, ${S.mslKills} missile)` : ""}`]
    ];
    const rk = r.after, prog = rk.next ? RJ.clamp((rk.rating - rk.floor) / (rk.next - rk.floor), 0, 1) : 1;
    const medals = r.fresh.map((id) => CP.MEDALS.find((m) => m.id === id)).filter(Boolean);
    return `<div class="mu-deb">
      <h3>DEBRIEF</h3>
      ${extra || ""}
      <div class="mu-deb-grid">${rows.map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join("")}</div>
      ${medals.length ? `<div class="mu-medals">${medals.map((m) => `<span class="mu-medal new" title="${esc(m.desc)}">★ ${esc(m.name)}</span>`).join("")}</div>` : ""}
      <div class="mu-rank"><span>${esc(rk.name)}${r.before.i !== rk.i ? " · PROMOTED" : ""}</span><i><em style="width:${(prog * 100).toFixed(1)}%"></em></i><span>+${r.gain} · ${RJ.fmtInt(rk.rating)}${rk.next ? " / " + RJ.fmtInt(rk.next) : ""}</span></div>
      ${RJ.replay && RJ.replay.available && RJ.replay.available() ? `<p class="mu-hint">Watch the fight again with REPLAY.</p>` : ""}
    </div>`;
  };
  function injectDebrief(html) {
    let el = $("res-debrief");
    if (!el) { el = document.createElement("div"); el.id = "res-debrief"; const u = $("res-unlocks"); u.parentNode.insertBefore(el, u.nextSibling); }
    el.innerHTML = html;
  }
  // every dogfight gets the debrief after its own results
  if (M && M.Dogfight) {
    const orig = M.Dogfight.prototype.showResults;
    M.Dogfight.prototype.showResults = function () {
      orig.call(this);
      if (this.isAce || this.isLesson) return; // they write their own
      const surv = this.match && this.match.id === "survival";
      injectDebrief(CP.debriefHTML(CP.finish(this, surv ? this.wave > 1 : !!this.win)));
    };
  }
  RJ.on("results-clear", () => injectDebrief(""));

  /* ---------------- shared setup for campaign and school fights ---------------- */
  const dirFromYaw = (yaw) => V3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const yawFromDir = (d) => Math.atan2(-d.x, -d.z);
  async function arenaSetup(mode, arenaId, time, weather, progress) {
    const arena = M.ARENAS.find((a) => a.id === arenaId) || M.ARENAS[0];
    RJ.world.setEnvironment({ time: time || "golden", weather: weather || arena.weather });
    const reg = RJ.world.findRegion(arena.region);
    mode.center = V3(reg.x, 0, reg.z);
    mode.axis = dirFromYaw(reg.yaw);
    let alt = M.highestAround(reg.x, reg.z, 6000, 5) + 900;
    if (arena.id === "clouds") alt = Math.max(alt, RJ.world.cloudTop + 900);
    if (arena.id === "ocean") alt = Math.max(alt, 1500);
    mode.alt = alt;
    if (RJ.world.airbase) RJ.world.setAirbase(null);
    await RJ.world.prepare(mode.center, progress);
    RJ.game.allowBombs = false;
    mode.score = 0; mode.kills = 0; mode.deaths = 0; mode.t = 0; mode.wave = 0; mode.ended = false; mode.spectate = null; mode.endT = null;
    mode.match = { id: "duel", name: mode.title || "Ace", blue: 1, red: 1 };
    mode.diff = M.DIFFS[2];
    return { arena, reg, alt, side: V3(-mode.axis.z, 0, mode.axis.x) };
  }
  function playerAt(mode, dist, speedK) {
    const o = mode.o, pPos = V3(mode.center.x, mode.alt, mode.center.z).addScaledVector(mode.axis, -dist);
    mode.player = M.makePlayer(o.aircraft, pPos, yawFromDir(mode.axis), M.cruiseSpeed(RJ.AIRCRAFT[o.aircraft]) * (speedK || 1.2));
    mode.player.throttle = 0.85;
    return mode.player;
  }
  function spawn(mode, id, team, pos, dir, callsign, skill, opts, livery) {
    const ac = new RJ.Aircraft(id, { team, livery: livery || (team === "red" ? "aggressor" : "wingman"), callsign, assist: true });
    ac.place(pos, yawFromDir(dir), M.cruiseSpeed(ac.spec) * 1.2);
    ac.pilot = new RJ.combat.Pilot(ac, skill, opts);
    RJ.combat.add(ac);
    return ac;
  }

  /* ---------------- Ace fight ---------------- */
  class AceFight extends M.Dogfight {
    constructor(o) { super(o); this.isAce = true; this.noAdapt = true; this.ace = CP.ACES.find((a) => a.id === o.ace) || CP.ACES[0]; this.title = this.ace.call; }
    async setup(progress) {
      const A = this.ace, o = this.o;
      const { side } = await arenaSetup(this, A.arena, A.time, A.weather, progress);
      const pl = playerAt(this, 4200);
      this.infMsl = false;
      const sk = A.skill === "plus" ? SKILL_PLUS : A.skill;
      const n = A.count || 1;
      this.aceJets = [];
      for (let i = 0; i < n; i++) {
        const pos = V3(this.center.x, this.alt, this.center.z).addScaledVector(this.axis, 4200 + 150 * i).addScaledVector(side, (i % 2 ? 1 : -1) * 320 * Math.ceil(i / 2) * (n > 1 ? 1 : 0));
        const st = Array.isArray(A.style) ? A.style[i] : A.style, pe = Array.isArray(A.persona) ? A.persona[i] : A.persona;
        const ac = spawn(this, A.jet, "red", pos, this.axis.clone().negate(), n > 1 ? `${A.call} ${i + 1}` : A.call, sk, { style: st, persona: pe }, "ace_" + A.id);
        ac.ace = { name: A.call, id: A.id };
        ac.hp = ac.maxHp = Math.round(ac.spec.hp * (A.hp || 1));
        if (A.stealth) ac.stealthX = A.stealth;
        this.aceJets.push(ac);
      }
      for (let i = 0; i < (A.escorts || []).length; i++) {
        const pos = V3(this.center.x, this.alt + 150, this.center.z).addScaledVector(this.axis, 4600).addScaledVector(side, (i % 2 ? 1 : -1) * 700);
        spawn(this, A.escorts[i], "red", pos, this.axis.clone().negate(), `${A.call} escort ${i + 1}`, "ace", { role: "fighter" });
      }
      if (A.wing) {
        const p = pl.pos.clone().addScaledVector(side, 260).addScaledVector(this.axis, -150);
        spawn(this, "f15ex", "blue", p, this.axis, "Goose (F-15EX)", "ace", { role: "wingman", leader: pl, order: "cover" });
      }
      RJ.progress.stats.matches++; RJ.saveProgress();
      RJ.ui.flash(A.name.toUpperCase(), `${RJ.AIRCRAFT[A.jet].name} · ${A.trick.split(".")[0]}`, 3.2);
      setTimeout(() => {
        if (RJ.game.mode !== this || RJ.state.mode !== "playing") return;
        if (RJ.settings.compOn && RJ.companion) RJ.companion.say(A.brief, 2, { reply: true });
        else if (RJ.radio) RJ.radio.call("Control", A.brief, { pri: 2 });
      }, 2600);
      this.saidMerge = false; this.saidHurt = false;
    }
    update(dt) {
      super.update(dt);
      const pl = this.player, A = this.ace;
      if (!pl || this.ended) return;
      const ace = this.aceJets.find((a) => a.alive);
      if (!ace) return;
      const taunt = (k) => { if (RJ.radio && A.lines[k]) RJ.radio.call(A.call, pick(A.lines[k]), { team: "r", pri: 2 }); };
      if (!this.saidMerge && ace.pos.distanceTo(pl.pos) < 2200) { this.saidMerge = true; taunt("merge"); }
      if (!this.saidHurt && ace.hp < ace.maxHp * 0.5) { this.saidHurt = true; taunt("hurt"); }
    }
    onDestroyed(d) {
      super.onDestroyed(d);
      const A = this.ace;
      if (d.ac.isPlayer && d.by && d.by.ace && RJ.radio) RJ.radio.call(A.call, pick(A.lines.win), { team: "r", pri: 2 });
      if (d.ac.ace && RJ.radio && !this.aceJets.some((a) => a.alive && a !== d.ac)) RJ.radio.call(A.call, pick(A.lines.lose), { team: "r", pri: 2, voice: false });
    }
    objective() {
      const pl = this.player; if (!pl || !pl.alive) return "";
      const k = RJ.settings.keys;
      return RJ.simple() ? `${this.ace.call}: ${this.ace.trick.split(".")[0]}.` : `${this.ace.call}: ${this.ace.trick.split(".")[0]}. · ${RJ.keyLabel(k.weapon)} SRM/MRM · ${RJ.keyLabel(k.chaff)} chaff`;
    }
    status() {
      const A = RJ.combat.aircraft, red = A.filter((a) => a.alive && a.team === "red").length;
      return `<b>ACE CAMPAIGN · ${esc(this.ace.call.toUpperCase())}</b>${red} bandit${red === 1 ? "" : "s"} left`;
    }
    showResults() {
      const A = this.ace, pl = this.player, st = pl.stats, p = P();
      const first = this.win && !p.aces[A.id];
      if (this.win) { p.aces[A.id] = Object.assign(p.aces[A.id] || {}, { at: Date.now(), wins: ((p.aces[A.id] || {}).wins || 0) + 1 }); RJ.PAINTS["ace_" + A.id].hidden = false; }
      if (first) p.rating += 300 + 60 * CP.ACES.indexOf(A);
      const xp = this.win ? 400 + 100 * CP.ACES.indexOf(A) : 60;
      const unlocked = RJ.addXP(xp);
      const PS = RJ.progress.stats; PS.kills += this.kills; PS.deaths += this.deaths; if (this.win) PS.wins++; else PS.losses++;
      RJ.saveProgress();
      const r = CP.finish(this, this.win);
      if (first) r.gain += 300 + 60 * CP.ACES.indexOf(A);
      const acc = st.shots ? Math.round(st.hits / st.shots * 100) : 0;
      const next = CP.ACES[CP.ACES.indexOf(A) + 1];
      RJ.ui.showResults({
        eyebrow: `Ace Campaign · ${CP.ACES.indexOf(A) + 1} of 10 · ${pl.spec.short}`,
        title: this.win ? "ACE DOWN" : "SHOT DOWN", win: this.win,
        sub: this.win ? `${A.name} is down.${first ? ` Unlocked: ${A.paint.name.replace("Ace: ", "")} paint scheme in the hangar.` : ""}${next && first ? ` Next: ${next.name}.` : ""}` : `${A.name} wins this round. ${A.trick}`,
        stats: [["Kills", this.kills], ["Time", RJ.fmtTime(this.t)], ["Gun accuracy", `${acc}%`], ["Missiles hit", `${st.mslHits}/${st.msl}`], ["Damage taken", RJ.fmtInt(st.dmgTaken)]],
        xp, unlocked
      });
      injectDebrief(CP.debriefHTML(r));
    }
  }
  CP.AceFight = AceFight;

  /* ---------------- Dogfight school ---------------- */
  CP.LESSONS = [
    { id: "lock", name: "Lock and launch", desc: "Radar missiles at long range, heat seekers up close, and the launch zone that tells you when." },
    { id: "guns", name: "Guns, guns, guns", desc: "The lead-computing sight: put the pipper on him and squeeze." },
    { id: "defend", name: "Beat the missile", desc: "Notch a radar missile with chaff, then flare and break against a heat seeker." },
    { id: "corner", name: "Corner speed", desc: "Find the speed your jet turns best at, and stay there while you pull." },
    { id: "bfm", name: "First one-on-one", desc: "A real bandit, guns only, head-on. Put it all together." }
  ];
  /** A target drone: flies straight or in gentle S-turns, never shoots. */
  function drone(mode, pos, dir, turn, callsign) {
    const ac = spawn(mode, "f16", "red", pos, dir, callsign || "Drone", "rookie", { role: "fighter" }, "aggressor");
    ac.missiles = 0;
    const P0 = ac.pilot;
    P0.think = function () {
      const a = this.ac; this.fireWish = false; this.thr = 0.72; this.ab = false; this.mode = "drone";
      const t = a.time * (turn || 0);
      const h = a.heading * DEG + (turn ? Math.sin(t) * 0.6 : 0);
      this.desired.set(Math.sin(h), 0, -Math.cos(h));
      if (turn) { const s = Math.sin(t); this.desired.set(a.fwd.x + a.right.x * s * 0.5, 0, a.fwd.z + a.right.z * s * 0.5).normalize(); }
      this.desired.y = RJ.clamp((mode.alt - a.pos.y) / 1500, -0.15, 0.15);
      this.desired.normalize();
      this.avoidTerrain();
    };
    return ac;
  }
  class Lesson extends M.Dogfight {
    constructor(o) { super(o); this.isLesson = true; this.noAdapt = true; this.L = CP.LESSONS.find((l) => l.id === o.lesson) || CP.LESSONS[0]; this.title = this.L.name; this.step = 0; this.prog = 0; }
    async setup(progress) {
      const L = this.L;
      const { side } = await arenaSetup(this, L.id === "defend" ? "ocean" : "mountains", "noon", "scattered", progress);
      const pl = playerAt(this, L.id === "bfm" ? 3000 : 2000);
      if (RJ.weapons && RJ.weapons.standard) RJ.weapons.standard(pl); // the lessons teach the standard heat seeker and radar missile
      this.infMsl = true; this.infAmmo = true;
      const fwd = this.axis.clone(), base = pl.pos.clone();
      if (L.id === "lock") {
        this.d1 = drone(this, base.clone().addScaledVector(fwd, 6500).addScaledVector(side, 300), fwd, 0, "Drone 1");
        this.d2 = drone(this, base.clone().addScaledVector(fwd, 9000).addScaledVector(side, -600).add(V3(0, 200, 0)), fwd, 0, "Drone 2");
        pl.wsel = pl.wselLesson = "radar";
      } else if (L.id === "guns") {
        this.d1 = drone(this, base.clone().addScaledVector(fwd, 900).add(V3(0, 40, 0)), fwd, 0.35, "Drone");
        this.d1.place(this.d1.pos, Math.atan2(-fwd.x, -fwd.z), pl.speed * 0.9);
        pl.missiles = 0; this.infMsl = false; pl._lo = { ir: 0, radar: 0 }; pl._usedIr = 0; pl._usedRd = 0;
      } else if (L.id === "defend") {
        this.shooter = drone(this, base.clone().addScaledVector(fwd, 8000).addScaledVector(side, -2500), fwd.clone().negate(), 0, "Aggressor");
        this.shooter.hp = this.shooter.maxHp = 99999;
        this.launchAt = 5; this.beat = { radar: false, ir: false };
      } else if (L.id === "bfm") {
        const b = spawn(this, "f16", "red", base.clone().addScaledVector(fwd, 6000), fwd.clone().negate(), "Bandit", "rookie", { style: "turner", persona: "steady" });
        b.missiles = 0; this.bandit = b;
        pl.missiles = 0; this.infMsl = false; pl._lo = { ir: 0, radar: 0 }; pl._usedIr = 0; pl._usedRd = 0;
      }
      this.say(this.intro());
    }
    say(t) {
      if (!t) return;
      this.line = t;
      if (RJ.companion && RJ.settings.compOn !== false) RJ.companion.say(t, 2, { reply: true });
      else if (RJ.ui.feed) RJ.ui.feed("Arthur: " + t, "b");
    }
    intro() {
      const k = RJ.settings.keys, K = (a) => RJ.keyLabel(k[a]);
      return {
        lock: `Lesson one, sir. Two drones ahead. Lock the first with ${K("target")} and watch the launch zone bar right of centre. When the caret is inside the zone and it says LOCK, fire a radar missile with ${K("missile")}.`,
        guns: `Guns. Close behind the drone. The circle is the gun sight: it shows where your rounds will be. Put it on him and hold ${K("guns")}. It flashes SHOOT when you're on.`,
        defend: `Missile defence. Someone's about to fire a radar missile at you. When it comes, turn until it's at your three or nine o'clock, and drop countermeasures with ${K(RJ.simple() ? "flares" : "chaff")}. That's a notch.`,
        corner: `Corner speed. The green caret on your speed tape is the speed this jet turns best at. Pull hard, above five G, and use the throttle to stay inside the bracket. Fifteen seconds will do.`,
        bfm: `Your first real fight, sir. Guns only, head-on. Don't turn with him slow. Use the vertical and keep near corner speed. Hold ${K("camera")} to padlock him if you lose sight.`
      }[this.L.id];
    }
    onCorner(dt, ok) { if (this.L.id === "corner" && ok && !this.ended) this.prog += dt; }
    update(dt) {
      if (this.ended) { this.endT += dt; if (this.endT > 3 && !this.shown) { this.shown = true; this.showResults(); } return; }
      this.t += dt;
      const pl = this.player, L = this.L;
      if (!pl.alive) { this.end(false); return; }
      if (L.id === "lock") {
        if (this.step === 0 && !this.d1.alive) {
          this.step = 1; pl.wsel = pl.wselLesson = "ir";
          // bring drone 2 into heat-seeker reach: 3.5 km ahead, a little off the nose, same heading as you
          if (this.d2.alive) this.d2.place(pl.pos.clone().addScaledVector(pl.fwd, 3600).addScaledVector(pl.right, 500).add(V3(0, 120, 0)), yawFromDir(V3(pl.fwd.x, 0, pl.fwd.z).normalize()), pl.speed * 0.8); this.say(`Splash. Now the heat seeker: ${RJ.simple() ? "I've switched you to it" : `press ${RJ.keyLabel(RJ.settings.keys.weapon)} to switch to SRM`}. Get inside about four kilometres and fire at the second drone.`);
        }
        if (this.step === 1 && !this.d2.alive) this.pass();
      } else if (L.id === "guns") {
        if (!this.d1.alive) this.pass();
      } else if (L.id === "defend") {
        const sh = this.shooter;
        if (sh.alive && !RJ.combat.missiles.some((m) => m.owner === sh)) {
          this.launchAt -= dt;
          if (this.launchAt <= 0) {
            const kind = this.beat.radar ? "ir" : "radar";
            if (kind === "ir") { sh.place(pl.pos.clone().addScaledVector(pl.fwd, -2600).addScaledVector(pl.right, 400), yawFromDir(pl.fwd), pl.speed); }
            sh._mslKind = kind; RJ.combat.launchMissile(sh, pl); sh._mslKind = null;
            const m = RJ.combat.missiles[RJ.combat.missiles.length - 1]; if (m) m.dmg = 1; // training round
            this.cur = kind; this.launchAt = 6;
            if (kind === "ir") this.say(`Heat seeker, behind you! Flares with ${RJ.keyLabel(RJ.settings.keys.flares)} and break hard into it.`);
          }
        }
      } else if (L.id === "corner") {
        if (this.prog >= 15) this.pass();
      } else if (L.id === "bfm") {
        if (!this.bandit.alive) this.pass();
      }
    }
    onDestroyed(d) { if (d.ac.isPlayer) RJ.ui.flash(d.cause === "terrain" || d.cause === "water" ? "CRASHED" : "SHOT DOWN", "", 2.5, true); }
    pass() { if (this.ended) return; this.ended = true; this.endT = 0; this.win = true; RJ.ui.flash("LESSON PASSED", this.L.name, 3); }
    objective() {
      const L = this.L;
      if (L.id === "corner") return `At corner speed, above 5 G: ${Math.min(15, this.prog).toFixed(1)} / 15 s`;
      if (L.id === "defend") return `Missiles beaten: ${(this.beat.radar ? 1 : 0) + (this.beat.ir ? 1 : 0)} / 2 · radar: beam it + chaff · heat: flares + break`;
      if (L.id === "lock") return this.step === 0 ? "Lock drone 1 (T) · fire a missile (X) when it says LOCK" : RJ.simple() ? "Close in · fire a heat seeker at drone 2" : "Switch to SRM (Z) · close in · fire a heat seeker at drone 2";
      return this.line ? this.line.split(".")[0] : "";
    }
    status() { return `<b>DOGFIGHT SCHOOL · ${CP.LESSONS.indexOf(this.L) + 1} OF 5</b>${esc(this.L.name)}`; }
    showResults() {
      const L = this.L, p = P(), first = this.win && !p.school[L.id];
      if (this.win) p.school[L.id] = true;
      if (first) p.rating += 100;
      const xp = this.win ? 150 : 0, unlocked = this.win ? RJ.addXP(xp) : [];
      RJ.saveProgress();
      const r = CP.finish(this, this.win);
      if (first) r.gain += 100;
      const next = CP.LESSONS[CP.LESSONS.indexOf(L) + 1];
      RJ.ui.showResults({
        eyebrow: `Dogfight School · Lesson ${CP.LESSONS.indexOf(L) + 1} of 5`, title: this.win ? "LESSON PASSED" : "TRY AGAIN", win: this.win,
        sub: this.win ? (next ? `Next: ${next.name}. ${next.desc}` : "That's the course, sir. You're ready for the aces.") : L.desc,
        stats: [["Time", RJ.fmtTime(this.t)]], xp, unlocked
      });
      injectDebrief(CP.debriefHTML(r));
    }
  }
  RJ.on("missileDefeated", (e) => {
    const m = RJ.game && RJ.game.mode;
    if (!m || !m.isLesson || m.L.id !== "defend" || !e.target || !e.target.isPlayer) return;
    const k = e.msl.seeker === "ir" ? "ir" : "radar";
    if (m.beat[k]) return;
    m.beat[k] = true;
    if (k === "radar") m.say(e.how === "notched" || e.how === "chaff" ? "Lovely. That's a notch. Now get ready: the next one is a heat seeker." : "Beaten. Next: a heat seeker.");
    if (m.beat.radar && m.beat.ir) m.pass();
  });
  RJ.on("damage", (e) => {
    const m = RJ.game && RJ.game.mode;
    if (!m || !m.isLesson || m.L.id !== "defend" || !e.ac.isPlayer || e.kind !== "missile") return;
    e.ac.hp = e.ac.maxHp;
    m.say(m.cur === "ir" ? "That one would have hurt, sir. Flares, and break into it. Again." : "Hit. Remember: put it on your beam, at three or nine o'clock, then chaff. Again.");
    m.launchAt = 4;
  });
  CP.Lesson = Lesson;

  /* ---------------- the Ace Campaign screen ---------------- */
  const CSS = `
  #scr-aces .panel{max-width:1080px;width:min(1080px,94vw);max-height:92vh;overflow:auto}
  .mu-head{display:flex;gap:18px;align-items:flex-end;flex-wrap:wrap;justify-content:space-between}
  .mu-rankbox{min-width:240px}
  .mu-rankbox b{font:600 22px/1.1 var(--font-display,system-ui);letter-spacing:.06em;display:block}
  .mu-bar{height:6px;background:rgba(255,255,255,.12);border-radius:3px;margin-top:6px;overflow:hidden}.mu-bar em{display:block;height:100%;background:var(--accent,#ffb81c)}
  .mu-sub{opacity:.7;font-size:12px;margin-top:4px}
  .mu-aces{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
  .mu-ace{position:relative;text-align:left;padding:12px 12px 12px 16px;border:1px solid rgba(255,255,255,.14);border-radius:6px;background:rgba(8,12,18,.6);color:inherit;cursor:pointer;font:inherit;display:grid;gap:4px;overflow:hidden}
  .mu-ace:before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:linear-gradient(var(--c1),var(--c2))}
  .mu-ace:hover:not([disabled]),.mu-ace:focus-visible{border-color:var(--accent,#ffb81c);outline:none}
  .mu-ace[disabled]{opacity:.42;cursor:not-allowed}
  .mu-ace .n{font-size:11px;opacity:.65;letter-spacing:.12em}.mu-ace .nm{font-weight:700;font-size:15px}.mu-ace .jt{font-size:12px;opacity:.8}
  .mu-ace .tr{font-size:12px;opacity:.75;line-height:1.35}.mu-ace .st{font-size:11px;letter-spacing:.1em;color:var(--accent,#ffb81c)}
  .mu-ace.done .st{color:#8dffb0}
  .mu-lessons{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
  .mu-medalgrid{display:flex;flex-wrap:wrap;gap:6px}
  .mu-medal{display:inline-block;padding:4px 9px;border-radius:12px;border:1px solid rgba(255,255,255,.18);font-size:12px;opacity:.45}
  .mu-medal.got{opacity:1;border-color:var(--accent,#ffb81c);color:var(--accent,#ffb81c)}.mu-medal.new{opacity:1;border-color:#8dffb0;color:#8dffb0}
  .mu-deb{margin-top:14px;text-align:left}.mu-deb h3{font-size:12px;letter-spacing:.2em;opacity:.7;margin:0 0 8px}
  .mu-deb-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 14px}
  .mu-deb-grid div{display:flex;justify-content:space-between;gap:8px;font-size:13px;border-bottom:1px solid rgba(255,255,255,.08);padding:3px 0}
  .mu-deb-grid span{opacity:.7}.mu-medals{margin-top:10px;display:flex;flex-wrap:wrap;gap:6px}
  .mu-rank{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:center;margin-top:10px;font-size:12px;letter-spacing:.06em}
  .mu-rank i{display:block;height:6px;background:rgba(255,255,255,.12);border-radius:3px;overflow:hidden}.mu-rank em{display:block;height:100%;background:var(--accent,#ffb81c)}
  .mu-hint{opacity:.6;font-size:12px;margin:8px 0 0}
  @media (max-width:600px){.mu-aces,.mu-lessons{grid-template-columns:1fr 1fr}.mu-ace .tr{display:none}}`;
  function css() { if ($("mu-css")) return; const st = document.createElement("style"); st.id = "mu-css"; st.textContent = CSS; document.head.appendChild(st); }
  function build() {
    css();
    if ($("scr-aces")) return;
    const el = document.createElement("div");
    el.className = "screen scrim-left"; el.id = "scr-aces"; el.hidden = true;
    el.innerHTML = `<div class="panel setup">
      <div class="mu-head"><div><p class="eyebrow">Mode 07 · The Merge Update</p><h2 class="title">ACE CAMPAIGN</h2></div><div class="mu-rankbox" id="mu-rank"></div></div>
      <section class="group"><h3>Aircraft</h3><div class="acrow"><div><div class="nm" id="mu-ac-name"></div><div class="ds" id="mu-ac-role"></div></div><span class="spacer"></span><button class="ghost small" id="mu-ac-change">Change</button></div></section>
      <section class="group"><h3>Rival aces · beat them in order</h3><div class="mu-aces" id="mu-aces"></div></section>
      <section class="group"><h3>Arthur's dogfight school</h3><div class="mu-lessons" id="mu-lessons"></div></section>
      <section class="group"><h3>Medals</h3><div class="mu-medalgrid" id="mu-medalgrid"></div></section>
      <div class="actions"><button class="ghost" id="mu-back">Back</button></div>
    </div>`;
    document.body.appendChild(el);
    if (RJ.ui.SCREENS && !RJ.ui.SCREENS.includes("scr-aces")) RJ.ui.SCREENS.push("scr-aces");
    $("mu-back").onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.ui.refreshMain && RJ.ui.refreshMain(); RJ.ui.show("scr-main"); };
    $("mu-ac-change").onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.ui.openHangar("aces"); };
  }
  CP.render = function () {
    build();
    const p = P(), rk = CP.rank(), prog = rk.next ? (rk.rating - rk.floor) / (rk.next - rk.floor) : 1;
    $("mu-rank").innerHTML = `<p class="eyebrow">Pilot rank</p><b>${esc(rk.name.toUpperCase())}</b><div class="mu-bar"><em style="width:${(prog * 100).toFixed(1)}%"></em></div><div class="mu-sub">${RJ.fmtInt(rk.rating)}${rk.next ? " / " + RJ.fmtInt(rk.next) + " to " + esc(rk.nextName) : " · top rank"} · ${Object.keys(p.aces).length} of 10 aces</div>`;
    const sel = RJ.ui.fightSel, a = RJ.AIRCRAFT[sel.aircraft];
    $("mu-ac-name").textContent = a ? a.name : sel.aircraft; $("mu-ac-role").textContent = a ? a.role : "";
    const hex = (c) => "#" + (c >>> 0).toString(16).padStart(6, "0");
    $("mu-aces").innerHTML = CP.ACES.map((A, i) => {
      const open = CP.unlockedAce(i), done = !!p.aces[A.id];
      return `<button class="mu-ace${done ? " done" : ""}" data-ace="${A.id}" ${open ? "" : "disabled"} style="--c1:${hex(A.paint.body)};--c2:${hex(A.paint.accent)}">
        <span class="n">ACE ${i + 1}</span><span class="nm">${esc(A.name)}</span><span class="jt">${esc((A.count ? A.count + "× " : "") + RJ.AIRCRAFT[A.jet].name)}${A.escorts ? " + escorts" : ""}</span>
        <span class="tr">${esc(A.trick)}</span><span class="st">${done ? "BEATEN · PAINT UNLOCKED" : open ? "FLY" : "LOCKED · BEAT ACE " + i}</span></button>`;
    }).join("");
    $("mu-lessons").innerHTML = CP.LESSONS.map((L, i) => `<button class="mu-ace${p.school[L.id] ? " done" : ""}" data-lesson="${L.id}" style="--c1:#2f7fd0;--c2:#8dffb0"><span class="n">LESSON ${i + 1}</span><span class="nm">${esc(L.name)}</span><span class="tr">${esc(L.desc)}</span><span class="st">${p.school[L.id] ? "PASSED" : "START"}</span></button>`).join("");
    $("mu-medalgrid").innerHTML = CP.MEDALS.map((m) => `<span class="mu-medal${p.medals[m.id] ? " got" : ""}" title="${esc(m.desc)}">★ ${esc(m.name)}${p.medals[m.id] > 1 ? " ×" + p.medals[m.id] : ""}</span>`).join("");
    for (const b of document.querySelectorAll("#mu-aces [data-ace]")) b.onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.startGame("ace", { aircraft: sel.aircraft, ace: b.dataset.ace }); };
    for (const b of document.querySelectorAll("#mu-lessons [data-lesson]")) b.onclick = () => { RJ.ui.click && RJ.ui.click(); RJ.startGame("school", { aircraft: sel.aircraft, lesson: b.dataset.lesson }); };
  };
  CP.show = function () { CP.render(); RJ.ui.show("scr-aces"); };
  // main menu button
  function addButton() {
    css();
    if (RJ.ui && RJ.ui.showResults && !RJ.ui._muWrap) { const o = RJ.ui.showResults; RJ.ui.showResults = function (r) { injectDebrief(""); return o.call(this, r); }; RJ.ui._muWrap = true; }
    const modes = document.querySelector("#scr-main .modes");
    if (!modes || $("btn-aces")) return;
    const b = document.createElement("button");
    b.className = "mode"; b.id = "btn-aces";
    b.innerHTML = `<span class="k">MODE 07 · NEW</span><span class="nm">ACE CAMPAIGN</span><span class="ds">Ten rival aces, each with a signature jet and trick. Pilot ranks, medals, unlockable paint and Arthur's dogfight school.</span>`;
    b.onclick = () => { RJ.ui.click && RJ.ui.click(); CP.show(); };
    modes.appendChild(b);
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", addButton); else addButton();
  setTimeout(addButton, 0);
})(window.RJ);

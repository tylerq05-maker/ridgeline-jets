/* Jet City — the Merge Update: radio chatter in your own dogfights.
 * Your wingmen and the enemy talk on the radio: "Fox three!", "Splash one!", "Lead, bandit on your six, break right!",
 * "Two's hit!", "Merged!", acknowledgements of your orders, and now and then an intercepted enemy call. Every line is
 * triggered by a real game event (no random chatter), written to the radio feed, and the important ones are spoken on
 * Arthur's speech channel as radio calls (a different voice with a squelch click), so voices never talk over each other.
 * Arthur himself keeps the coaching; the radio never repeats what he has just said. */
(function (RJ) {
  "use strict";
  const RD = (RJ.radio = { cool: {}, t: 0 });
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const now = () => performance.now() / 1000;
  const cs = (ac) => (ac && ac.callsign ? String(ac.callsign).replace(/\s*\(.*\)\s*/, "").trim() : "Bandit") || "Bandit";
  const mode = () => RJ.game && RJ.game.mode;
  const player = () => { const m = mode(); return m && m.player; };
  const active = () => { const m = mode(); return !!(m && RJ.state.mode === "playing" && !m.spectator && (m.kind === "fight" || m.armed)); };
  const friendsAlive = (pl) => RJ.combat.friendsOf(pl).filter((a) => a.pilot && !a.neutral);
  const ready = (key, cd) => { const t = now(); if (RD.cool[key] && t - RD.cool[key] < cd) return false; RD.cool[key] = t; return true; };
  const foxFor = (m) => { const k = RJ.bfm ? RJ.bfm.missileKind(m) : "radar"; return k === "ir" ? "Fox two" : "Fox three"; };
  const clockOf = (pl, pos) => (RJ.bfm ? RJ.bfm.clock(pl, pos) : 6);

  /** One radio call: always written to the feed; spoken when voice is on and the line matters (voice: true). */
  RD.call = function (who, text, opts) {
    opts = opts || {};
    const team = opts.team || "b";
    if (RJ.ui && RJ.ui.feed) RJ.ui.feed(`📻 ${who}: ${text}`, team === "r" ? "r" : "b");
    if (opts.voice === false || RJ.settings.radioVoice === false || !RJ.companion || !RJ.companion.say) return;
    RJ.companion.say(text, opts.pri || 2, { speaker: who, male: true });
  };
  RD.reset = function () { RD.cool = {}; RD.t = 0; RD.merged = new Set(); RD.locks = new Set(); RD.hurt = new Set(); };
  RD.reset();

  /* ---------------- events ---------------- */
  RJ.on("missile", (e) => {
    if (!active()) return;
    const pl = player(), by = e.by, m = e.msl;
    if (!pl || !by) return;
    if (by === pl) { if (RJ.ui && RJ.ui.feed) RJ.ui.feed(`📻 Lead: ${foxFor(m)}!`, "b"); return; }
    if (by.team === pl.team && by.pilot && !by.neutral) {
      if (ready("fox-" + by.uid, 6)) RD.call(cs(by), pick([`${foxFor(m)}!`, `${foxFor(m)}, ${cs(m.target)}.`, `${cs(by)}, ${foxFor(m).toLowerCase()}.`]), { voice: Math.random() < 0.6 });
      return;
    }
    // intercepted: an enemy shooting at you calls his shot
    if (m.target === pl && Math.random() < 0.35 && ready("efox", 14)) RD.call(cs(by), pick([`${foxFor(m)}!`, "Missile away!", "Got him locked. Firing!"]), { team: "r", voice: Math.random() < 0.5, pri: 1 });
  });

  RJ.on("destroyed", (d) => {
    if (!active()) return;
    const pl = player(); if (!pl) return;
    const ac = d.ac, by = d.by;
    if (ac === pl) {
      const w = friendsAlive(pl)[0];
      if (w && ready("leadDown", 5)) RD.call(cs(w), pick(["Lead's down! Lead's down!", "Lead is hit! I don't see a chute!", "We've lost lead!"]), { pri: 2 });
      return;
    }
    if (ac.team !== pl.team && !ac.neutral) {
      // enemy jet down
      if (by === pl) {
        const w = friendsAlive(pl)[0];
        if (w && ready("goodKill", 4)) RD.call(cs(w), pick(["Good kill, lead!", "Splash one! Nice shooting!", "Scratch one bandit. Good hit, lead.", "He's going in! Good kill!"]), { voice: true, pri: 1 });
      } else if (by && by.team === pl.team && by.pilot) {
        if (ready("wkill-" + by.uid, 3)) RD.call(cs(by), pick(["Splash one!", "Bandit down!", `${cs(by)}, splash one.`, "Got him!"]), { pri: 2 });
      }
      if (Math.random() < 0.3 && ready("eject", 10)) RD.call(cs(ac), pick(["I'm hit! Ejecting!", "Eject! Eject!", "Mayday, mayday!"]), { team: "r", voice: false });
      return;
    }
    if (ac.team === pl.team && ac.pilot && !ac.neutral) {
      const w = friendsAlive(pl)[0];
      if (ready("fdown-" + ac.uid, 10)) RD.call(w ? cs(w) : cs(ac), w ? pick([`${cs(ac)} is down!`, `We lost ${cs(ac)}!`, `${cs(ac)} is hit, he's going in!`]) : pick(["I'm hit, I'm going down!", "Mayday! I'm out!"]), { pri: 2 });
    }
  });

  RJ.on("damage", (e) => {
    if (!active()) return;
    const pl = player(), ac = e.ac;
    if (!pl || ac === pl || !ac.alive || ac.team !== pl.team || !ac.pilot) return;
    if (ac.hp / ac.maxHp < 0.5 && !RD.hurt.has(ac)) { RD.hurt.add(ac); RD.call(cs(ac), pick([`${cs(ac)}'s hit! I'm hit!`, "Taking hits! I need help!", `${cs(ac)}'s damaged, still flying.`]), { pri: 2 }); }
  });

  RJ.on("missileDefeated", (e) => {
    if (!active()) return;
    const pl = player(), t = e.target;
    if (!pl || !t || t === pl || t.team !== pl.team || !t.pilot) return;
    if (ready("wdef-" + t.uid, 12)) RD.call(cs(t), pick(["Missile defeated.", "It went wide. I'm clear.", e.how === "flares" ? "Flares worked, missile's gone." : "Beat it. Still in the fight."]), { voice: false });
  });

  RJ.on("wingOrder", (o) => {
    if (!active()) return;
    const w = o.wingmen && o.wingmen[0]; if (!w) return;
    const L = { attack: ["Copy, engaging your target.", "Two, engaging.", `Copy lead, going for ${o.target ? cs(o.target) : "him"}.`], cover: ["Copy, I've got your six.", "Two, covering.", "Roger, clearing your six."],
      form: ["Two, rejoining.", "Copy, coming back to you.", "Roger, forming up."], defend: ["Copy, holding over the objective.", "Two, defending."] }[o.order];
    if (L) RD.call(cs(w), pick(L), { pri: 2 });
  });

  /* ---------------- watching the fight (per frame from main.js) ---------------- */
  RD.update = function (dt) {
    if (!active()) return;
    const pl = player(); if (!pl || !pl.alive) return;
    RD.t += dt;
    if (RD.t < 3) return;
    const wing = friendsAlive(pl);
    for (const e of RJ.combat.enemiesOf(pl)) {
      const d = e.pos.distanceTo(pl.pos);
      // a bandit settling in behind you: your wingman calls it (Arthur stays quiet on it for a while)
      if (wing.length && d < 1600) {
        const h = clockOf(pl, e.pos);
        if (h >= 5 && h <= 7 && e.target === pl && ready("six", 16)) {
          const right = RJ.bfm ? RJ.bfm.bearing(pl, e.pos) > 0 : Math.random() < 0.5;
          RD.call(cs(wing[0]), pick([`Lead, bandit on your six! Break ${right ? "right" : "left"}!`, `Break ${right ? "right" : "left"}, lead! He's on you!`, `Lead, check six! ${cs(e)} is on your tail!`]), { pri: 2 });
          if (RJ.companion && RJ.companion.cool) RJ.companion.cool.six = now();
        }
      }
      // the merge: a head-on pass inside 700 m
      if (d < 700 && !RD.merged.has(e)) {
        const asp = RJ.bfm ? RJ.bfm.aspect(pl, e).aa : 180;
        if (asp > 135) { RD.merged.add(e); if (ready("merge", 8)) RD.call(wing.length ? cs(wing[0]) : "Lead", pick(["Merged!", "Merge, merge!", "Merged with the bandit!"]), { voice: !!wing.length, pri: 1 }); }
      }
      if (d > 3000) RD.merged.delete(e);
      // the first time a bandit locks you, you sometimes overhear him
      if (e.target === pl && e.locked && !RD.locks.has(e)) { RD.locks.add(e); if (Math.random() < 0.4 && ready("elock", 18)) RD.call(cs(e), pick(["I have a lock!", "Locked. He's mine.", "Tone! Tone!"]), { team: "r", voice: false }); }
    }
  };
})(window.RJ);

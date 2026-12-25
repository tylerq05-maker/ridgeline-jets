/* Jet City — life kit: the event director. Locations register what can happen there; the director starts things by
 * themselves when someone is near, lets only one big event run at a time, shows a small panel with a start button near
 * a location, and offers a camera that is only ever used when the player asks for it. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit; if (!LK) return;
  const K = RJ.vkit, E = (LK.events = { all: [], big: null, hidden: "" }), clamp = K.clamp, V3 = () => new THREE.Vector3(); let U = null, watch = null, camOn = false, alt = 0, ut = 0;
  if (RJ.DEFAULT_KEYS) { RJ.DEFAULT_KEYS.event = RJ.DEFAULT_KEYS.event || "'"; RJ.DEFAULT_KEYS.eventcam = RJ.DEFAULT_KEYS.eventcam || "\\"; } if (RJ.ACTION_NAMES) { RJ.ACTION_NAMES.event = RJ.ACTION_NAMES.event || "Locations: start the event here"; RJ.ACTION_NAMES.eventcam = RJ.ACTION_NAMES.eventcam || "Locations: watch the event (camera)"; }
  if (RJ.settings && RJ.settings.keys) { if (!RJ.settings.keys.event) RJ.settings.keys.event = "'"; if (!RJ.settings.keys.eventcam) RJ.settings.keys.eventcam = "\\"; }
  /** Register an event.
   *  { id, S, name (panel heading), button ("OPEN THE GATES"), small (true: may run beside others, no button),
   *    near (metres: within this it may start by itself), show (metres: within this the panel shows, default 5000), first [a, b] and every [a, b] seconds between natural starts,
   *    phases: [{ name, secs (number or [a, b]), start(e), update(e, dt, k) }], cooldown (seconds), end(e), stop(e): put everything back at once,
   *    can(): may it start now?, cam(e, t, pos, look): places the camera in the LOCATION's metres and returns the field of view } */
  E.register = function (o) { const e = Object.assign({ near: 2200, show: 5200, first: [12, 35], every: [150, 320], cooldown: 30, phases: [], on: false, i: -1, t: 0, T: 0, k: 0, cool: 0, runs: 0, data: {} }, o); e.wait = rnd(e.first); E.all.push(e); (e.S.events = e.S.events || []).push(e); return e; };
  /** The events of a location that is being unloaded (all but those in the set). */
  E.drop = function (S, but) { E.all = E.all.filter((e) => { if (e.S !== S || but.has(e)) return true; if (e.on) E.stop(e); if (U && U.e === e) U.e = null; return false; }); };
  const rnd = (r) => (Array.isArray(r) ? r[0] + Math.random() * (r[1] - r[0]) : r);
  E.find = (id) => E.all.find((e) => e.id === id);
  /** Start an event (by id or object). Another big one that is running makes it wait, unless force. */
  E.trigger = function (id, force) { const e = typeof id === "string" ? E.find(id) : id; if (!e || e.on || !e.S.on || (e.can && !e.can())) return false; if (!e.small && E.big && E.big !== e) { if (!force) return false; E.stop(E.big); } e.on = true; e.i = -1; e.T = 0; e.runs++; if (!e.small) E.big = e; next(e); return true; };
  function next(e) { e.i++; const p = e.phases[e.i]; if (!p) { finish(e); return; } e.t = 0; e.k = 0; e.len = rnd(p.secs == null ? 5 : p.secs); e.phase = p.name || ""; if (p.start) safe(() => p.start(e), e); }
  function finish(e) { e.on = false; e.i = -1; e.phase = ""; e.cool = rnd(e.cooldown); e.wait = rnd(e.every); if (E.big === e) E.big = null; if (e.end) safe(() => e.end(e), e); if (watch === e) E.watch(false); }
  E.stop = function (id) { const e = typeof id === "string" ? E.find(id) : id; if (!e || !e.on) return; if (e.stop) safe(() => e.stop(e), e); finish(e); };
  const safe = (f, e) => { try { f(); } catch (x) { if (!e.err) console.warn("Event " + e.id, x.stack || x); e.err = x; } };
  const usable = () => { const m = RJ.game && RJ.game.mode; return !!(m && RJ.state.mode === "playing" && !m.spectator && (m.kind === "free" || (RJ.modes && RJ.modes.FreeFlight && m instanceof RJ.modes.FreeFlight))); };
  E.update = function (dt, cam) {
    if (RJ.state && RJ.state.mode && RJ.state.mode !== "playing" && RJ.state.mode !== "menu" && RJ.state.mode !== "test") dt = 0; let best = null, bd = 1e9; const c = cam.position;
    for (const e of E.all) {
      const S = e.S; if (!S.on) { if (e.on) E.stop(e); continue; } const d = (e.d = Math.hypot(c.x - S.x, c.y - S.y, c.z - S.z)); if (e.cool > 0) e.cool -= dt;
      if (e.on) { e.t += dt; e.T += dt; e.k = clamp(e.t / e.len, 0, 1); const p = e.phases[e.i]; if (p && p.update) safe(() => p.update(e, dt, e.k), e); if (e.on && e.t >= e.len) next(e); if (e.on && d > S.load * 0.95 && watch !== e) E.stop(e); }
      else if (e.auto !== false && d < e.near && e.cool <= 0) { if ((e.wait -= dt) <= 0) { if (!E.trigger(e)) e.wait = 8 + Math.random() * 10; } }
      if (!e.small && e.button && (d < e.show || (e.on && d < S.load)) && d < bd) { bd = d; best = e; }
    }
    if (watch && (!watch.on || !usable() || (camOn && RJ.view && !(RJ.view.cam.temp && RJ.view.cam.temp.kind === "script")))) E.watch(false);
    const sp = document.getElementById("sp-ui"), act = usable(), show = !!best && act && !(sp && sp.classList.contains("on")) && E.hidden !== best.id; if (!best) E.hidden = ""; if (show && RJ.input && RJ.input.action) { if (RJ.input.action("event")) press(best); if (RJ.input.action("eventcam")) E.watch(watch ? false : best); }
    if ((ut -= dt) <= 0 || (U && U.on !== show)) { ut = 0.2; panel(show, best); }
  };
  const press = (e) => { if (e.on) { if (e.i === 0) E.stop(e); } else if (e.cool <= 0) { if (!E.trigger(e, true) && RJ.ui) RJ.ui.flash("NOT YET", e.S.state === 2 ? "It is being made ready" : "The place is still loading", 1.4); } }; E.press = press;
  const key = (a) => (RJ.keyLabel && RJ.settings.keys[a] ? RJ.keyLabel(RJ.settings.keys[a]) : "");
  function panel(show, e) {
    if (!show && !U) return; if (!U) { const st = document.createElement("style"); st.textContent = "#lk-ui{position:fixed;left:14px;top:86px;z-index:24;width:208px;font:600 12px/1.35 var(--mono,ui-monospace,monospace);color:#eaf2f6;background:rgba(9,18,26,.72);border-left:3px solid #2aa7c9;border-radius:4px;padding:8px 10px;display:none;pointer-events:auto;user-select:none;-webkit-user-select:none}#lk-ui.on{display:block}#lk-ui .h{display:flex;justify-content:space-between;align-items:center;letter-spacing:.05em;color:#fff;font-size:13px}#lk-ui .x{all:unset;cursor:pointer;padding:2px 8px;margin:-4px -6px 0 0;font-size:15px;color:#9fb6c2}#lk-ui .p{min-height:1.35em;color:#9fb6c2;margin-top:2px}#lk-ui .r{height:3px;background:rgba(255,255,255,.14);margin-top:6px;border-radius:2px;overflow:hidden}#lk-ui .r i{display:block;height:100%;width:0;background:#2aa7c9}#lk-ui .b{display:flex;gap:6px;margin-top:7px}#lk-ui .b button{all:unset;box-sizing:border-box;flex:1;text-align:center;cursor:pointer;padding:9px 4px;border-radius:3px;background:rgba(255,255,255,.12);color:#fff}#lk-ui .b button.go{background:#157c99;flex:1.5}#lk-ui button:focus-visible{outline:2px solid #fff}@media (max-height:480px){#lk-ui{top:52px}}"; document.head.appendChild(st);
      const el = document.createElement("div"); el.id = "lk-ui"; el.innerHTML = '<div class="h"><span class="n"></span><button class="x" aria-label="Hide this panel">×</button></div><div class="p"></div><div class="r"><i></i></div><div class="b"><button class="go"></button><button class="w"></button></div>'; document.body.appendChild(el); const $ = (s) => el.querySelector(s), tap = (b, f) => b.addEventListener("pointerdown", (v) => { v.preventDefault(); v.stopPropagation(); f(); }); U = { el, n: $(".n"), p: $(".p"), r: $(".r i"), go: $(".go"), w: $(".w"), k: {} }; tap($(".x"), () => { if (U.e) E.hidden = U.e.id; }); tap(U.go, () => U.e && press(U.e)); tap(U.w, () => E.watch(watch ? false : U.e)); }
    if (U.on !== show) { U.on = show; U.el.classList.toggle("on", show); } if (!show) return; U.e = e; const put = (k, el, v) => { if (U.k[k] !== v) { U.k[k] = v; el.textContent = v; } }; put("n", U.n, e.S.name || e.name); put("p", U.p, e.on ? e.phase : e.cool > 0 ? "Next one possible in " + Math.ceil(e.cool / 5) * 5 + " s" : e.S.state === 2 ? e.name : "Loading"); const go = e.on ? (e.i === 0 ? "CANCEL" : "") : e.cool > 0 ? "" : e.button; put("go", U.go, go ? go + " [" + key("event") + "]" : ""); U.go.style.display = go ? "" : "none"; put("w", U.w, (watch ? "MY JET" : "WATCH") + " [" + key("eventcam") + "]"); U.w.style.display = e.cam && (e.on || watch) ? "" : "none"; let a = 0, b = 0; if (e.on) { e.phases.forEach((p, i) => { const l = i === e.i ? e.len : Array.isArray(p.secs) ? p.secs[0] : p.secs || 5; b += l; a += i < e.i ? l : i === e.i ? e.t : 0; }); } const w = b ? Math.round((a / b) * 100) + "%" : "0%"; if (U.k.r !== w) { U.k.r = w; U.r.style.width = w; }
  }
  /* the camera: only on request, and the jet circles at a safe height meanwhile */
  const P = V3(), Q = V3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
  E.watch = function (e) {
    if (!e) { if (!watch) return; watch = null; if (camOn) { camOn = false; if (RJ.view && RJ.view.cam.temp && RJ.view.cam.temp.kind === "script") RJ.scriptCam(null); } return; } if (!e.cam || !e.on || !usable() || !RJ.scriptCam) return; const pl = RJ.game.mode.player; if (pl && pl.state === "flying") for (let t = 0; t <= 8; t++) { const x = pl.pos.x + pl.vel.x * t, z = pl.pos.z + pl.vel.z * t, y = pl.pos.y + Math.min(0, pl.vel.y) * Math.min(t, 3); if (y < top(x, z) + (t ? 90 : 60)) { RJ.ui.flash("TOO LOW", "Climb clear of the ground, then watch", 1.6); return; } }
    watch = e; alt = 0; camOn = true; RJ.ui.flash("WATCHING", "Your jet circles by itself · " + key("eventcam") + " to return", 2); RJ.scriptCam((dt, op, oq) => { const S = e.S, a = [0, 0, 0], b = [0, 0, 0]; let f = 55; safe(() => { f = e.cam(e, e.T, a, b) || 55; }, e); S.world(a[0], a[1], a[2], P); S.world(b[0], b[1], b[2], Q); P.y = Math.max(P.y, RJ.world.ground(P.x, P.z) + 2); op.copy(P); M.lookAt(op, Q, UP); oq.setFromRotationMatrix(M); return f; }, 1e9);
  };
  const top = (x, z) => Math.max(RJ.world.ground(x, z), (RJ.atlas.heightAt && RJ.atlas.heightAt(x, z)) || 0);
  function mind(pl) {
    if (!watch || !pl || !pl.alive || pl.state !== "flying") return; const I = pl.input; if (Math.abs(I.pitch) > 0.4 || Math.abs(I.roll) > 0.4) { E.watch(false); return; } if (RJ.nav && RJ.nav.auto) return; const S = watch.S, v = Math.max(pl.speed, 20); let g = 0; for (const t of [0, 1, 3, 6, 10, 16]) { const q = Math.min(v * t, 9000); g = Math.max(g, top(pl.pos.x + pl.fwd.x * q, pl.pos.z + pl.fwd.z * q)); } const n = E.rk = ((E.rk || 0) + 1) % 12, a = n * 0.5236; E.rt = E.rt || new Float32Array(12); E.rt[n] = Math.max(top(pl.pos.x + Math.sin(a) * 2500, pl.pos.z + Math.cos(a) * 2500), top(pl.pos.x + Math.sin(a) * 5500, pl.pos.z + Math.cos(a) * 5500)); let r = 0; for (const h of E.rt) r = Math.max(r, h);
    const want = Math.max(g + 700, r + 450, alt || (alt = pl.pos.y)), low = pl.pos.y < g + 420; if (pl.spec.flight.model === "heli") { I.roll = I.yaw = I.pitch = 0; I.thrAbs = clamp(0.5 + (want - pl.pos.y) * 0.012 - pl.vel.y * 0.05, 0.15, 1); return; } const dP = Math.hypot(pl.pos.x - S.x, pl.pos.z - S.z); let aw = Math.atan2(pl.pos.x - S.x, -(pl.pos.z - S.z)) - Math.atan2(pl.fwd.x, -pl.fwd.z); aw = Math.atan2(Math.sin(aw), Math.cos(aw)); const bank = low ? 0 : dP < 3000 ? clamp(aw * 2, -0.9, 0.9) : dP > 9000 ? clamp((aw > 0 ? aw - Math.PI : aw + Math.PI) * 2, -1.05, 1.05) : 0.7;
    I.roll = clamp((bank - pl.bank) * 2.2, -1, 1); const vs = clamp((want - pl.pos.y) * 0.14, -0.12 * v, (pl.pos.y < g + 250 ? 0.6 : 0.34) * v * clamp((v - 90) / 60, 0.15, 1)); I.pitch = clamp((vs - pl.vel.y) / Math.max(25, v * 0.15) + Math.abs(pl.bank) * 0.25, -0.6, pl.pos.y < g + 250 ? 1 : 0.8); I.yaw = 0; I.brake = false; I.thrAbs = pl.pos.y < want - 200 || v < 190 ? 1 : v > 240 ? 0.45 : 0.75; I.guns = false;
  }
  if (RJ.nav && RJ.nav.control) { const c0 = RJ.nav.control; RJ.nav.control = function (pl) { c0.apply(this, arguments); mind(pl); }; }
  Object.defineProperty(E, "watching", { get: () => watch });
})(window.RJ);

/* Jet City — cockpit radio: music stations you can tune while you fly.
 *   Afterburner FM 102.5   hip-hop instrumentals (boom-bap and trap beats)
 *   Classic Rock Skies 94.4  70s/80s-style guitar rock
 *   My Music               the player's own audio files, kept in this browser only (IndexedDB), never uploaded
 * The station tracks are Creative Commons (CC BY 4.0) pieces by Kevin MacLeod (incompetech.com), listed in the
 * credits. One HTMLAudioElement streams the current track through a MediaElementSource into the game's mixer, so
 * nothing is decoded into memory up front. The music ducks under Arthur, wingmen and every other radio voice, and
 * DJ idents between songs go out on the existing speech channel (companion.js) as radio calls.
 * Press the radio key (default "." — every letter is already taken) or the FM touch button to cycle stations. */
(function (RJ) {
  "use strict";
  const FM = (RJ.fm = { idx: 0, lib: [], libReady: false, idbOk: true });
  const CDN = "https://cdn.jsdelivr.net/gh/tylerq05-maker/ridgeline-jets@main/"; // last-resort source on hosts that don't carry the music
  const KM = "Kevin MacLeod (incompetech.com)";
  const SRC = (isrc) => "https://incompetech.com/music/royalty-free/index.html?isrc=" + isrc;
  const STATIONS = [
    { id: "off", name: "Radio off" },
    {
      id: "hiphop", name: "Afterburner FM", freq: "102.5", genre: "Hip-hop", dj: "Afterburner FM 102.5",
      tracks: [
        { f: "mta", t: "MTA", isrc: "USUAN1100631" },
        { f: "basic_implosion", t: "Basic Implosion", isrc: "USUAN1600032" },
        { f: "griphop", t: "Griphop", isrc: "USUAN1100413" },
        { f: "lewis_and_dekalb", t: "Lewis and Dekalb", isrc: "USUAN1600027" },
        { f: "pyro_flow", t: "Pyro Flow", isrc: "USUAN1500039" },
        { f: "vicious", t: "Vicious", isrc: "USUAN1600026" }
      ],
      idents: [
        "Afterburner FM. Keep your nose hot.",
        "You're locked on Afterburner FM, one oh two point five.",
        "Afterburner FM. Heavy beats, high altitude.",
        "Wheels up, volume up. This is Afterburner FM.",
        "Afterburner FM. No brakes on these beats.",
        "Still climbing? Good. Afterburner FM keeps the bass in the cockpit.",
        "Afterburner FM. Pull hard, stay smooth.",
        "From the runway to the stratosphere, it's Afterburner FM."
      ]
    },
    {
      id: "rock", name: "Classic Rock Skies", freq: "94.4", genre: "Classic rock", dj: "Classic Rock Skies 94.4",
      tracks: [
        { f: "twisted", t: "Twisted", isrc: "USUAN1400046" },
        { f: "slow_burn", t: "Slow Burn", isrc: "USUAN1100609" },
        { f: "big_rock", t: "Big Rock", isrc: "USUAN1100305" },
        { f: "hotrock", t: "Hotrock", isrc: "USUAN1100201" },
        { f: "gearhead", t: "Gearhead", isrc: "USUAN1100221" },
        { f: "cool_rock", t: "Cool Rock", isrc: "USUAN1100279" }
      ],
      idents: [
        "Classic Rock Skies. Big riffs, blue skies.",
        "Ninety four point four, Classic Rock Skies. Turn it up, pilot.",
        "Classic Rock Skies. Guitars loud, altitude high.",
        "This is Classic Rock Skies, rocking every heading.",
        "Classic Rock Skies. Old school riffs for a new school jet.",
        "Keep the throttle forward. Classic Rock Skies.",
        "Classic Rock Skies. Where the solos go supersonic."
      ]
    },
    { id: "mine", name: "My Music", genre: "Your own files", tracks: null }
  ];
  FM.STATIONS = STATIONS;
  FM.CREDITS = STATIONS.filter((s) => s.tracks).flatMap((s) => s.tracks.map((t) => ({ title: t.t, artist: KM, license: "CC BY 4.0", url: SRC(t.isrc), station: s.name })));

  const S = () => RJ.settings;
  const AU = () => RJ.audio || {};
  const store = { get: (k, d) => { try { const v = localStorage.getItem("rj-fm-" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem("rj-fm-" + k, JSON.stringify(v)); } catch (e) { /* none */ } } };
  if (S()) {
    if (S().radioStation == null) S().radioStation = "off";   // off on first run
    if (S().radioVol == null) S().radioVol = 0.6;
  }
  FM.idx = Math.max(0, STATIONS.findIndex((s) => s.id === (S() && S().radioStation)));
  const station = () => STATIONS[FM.idx];

  /* ---------------- the radio key (rebindable like every other action) ---------------- */
  if (RJ.DEFAULT_KEYS && !RJ.DEFAULT_KEYS.radio) RJ.DEFAULT_KEYS.radio = ".";
  if (RJ.ACTION_NAMES && !RJ.ACTION_NAMES.radio) RJ.ACTION_NAMES.radio = "Cockpit radio: next station (Afterburner FM, Classic Rock Skies, My Music, off)";
  if (S() && S().keys && !S().keys.radio) S().keys.radio = ".";
  const radioKey = () => (S() && S().keys && S().keys.radio) || ".";

  /* ---------------- audio: one element, streamed into the mixer ---------------- */
  let el = null, srcNode = null, gainNode = null, blobUrl = null, duckHook = false, duckNow = 1, cur = null, failRun = 0, gap = null, liveStart = false;
  function ensureEl() {
    if (el) return el;
    el = new Audio(); el.preload = "auto"; el.crossOrigin = "anonymous";
    el.addEventListener("ended", () => betweenSongs());
    el.addEventListener("error", () => { if (cur) tryNextSource(); });
    el.addEventListener("playing", () => { failRun = 0; });
    el.addEventListener("loadedmetadata", onMeta);
    return el;
  }
  function route() {
    const A = AU();
    if (srcNode || !A.ctx || !el) return;
    try {
      srcNode = A.ctx.createMediaElementSource(el);
      gainNode = A.ctx.createGain(); gainNode.gain.value = 0;
      srcNode.connect(gainNode).connect(A.uiBus || A.master || A.ctx.destination); // master volume and mute apply
    } catch (e) { srcNode = null; gainNode = null; console.warn("radio: plain element output", e); }
  }
  function level() { return Math.max(0, Math.min(1, S().radioVol == null ? 0.6 : S().radioVol)) * duckNow; }
  function applyVol(tc) {
    if (!el) return;
    if (gainNode) { el.volume = 1; const t = AU().ctx.currentTime; gainNode.gain.cancelScheduledValues(t); gainNode.gain.setTargetAtTime(level(), t, tc || 0.08); }
    else el.volume = S().muted ? 0 : Math.max(0, Math.min(1, level() * (S().master == null ? 1 : S().master)));
  }

  // where a track can come from: the file itself, its base64 text copy (hosts that can't serve .mp3), then the CDN
  function sources(t) {
    if (t.blob) return [{ blob: t.blob }];
    const p = "assets/music/" + t.f + ".mp3";
    return [{ url: p }, { b64: p }].concat(FM.cdnDead ? [] : [{ url: CDN + p, cdn: true }]);
  }
  const getText = (u) => fetch(u).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); });
  function b64Blob(p) {
    const parts = (i, acc) => getText(p + ".b64." + i + ".txt").then((t) => parts(i + 1, acc + t.trim()), (e) => { if (!i) throw e; return acc; });
    return getText(p + ".b64.txt").catch(() => parts(0, "")).then((t) => {
      const bin = atob(t.trim()), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return new Blob([u8], { type: "audio/mpeg" });
    });
  }
  function setBlob(b) { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(b); return blobUrl; }
  function tryNextSource() {
    const c = cur; if (!c) return;
    const prev = c.srcs[c.si - 1]; if (prev && prev.cdn) FM.cdnDead = true;   // blocked here: don't wait on it again
    const s = c.srcs[c.si++];
    if (!s) { trackFailed(); return; }
    const go = (u) => { if (cur !== c) return; c.at = performance.now(); el.src = u; el.load(); if (wantPlay()) playEl(); };
    if (s.blob) go(setBlob(s.blob));
    else if (s.url) go(s.url);
    else b64Blob(s.b64).then((b) => go(setBlob(b)), () => { if (cur === c) tryNextSource(); });
  }
  function trackFailed() {
    if (cur && cur.t) cur.t.dead = true;   // not available on this host: skipped from now on
    cur = null; failRun++;
    const st = station(), n = st.id === "mine" ? FM.lib.length : st.tracks.length;
    if (failRun >= Math.max(1, n)) { panel(st, null, "Off the air: no tracks could be loaded here"); return; }
    startTrack(nextTrack(st), false);
  }
  function playEl() {
    route(); applyVol();
    const A = AU(); if (A.ctx && A.ctx.state === "suspended" && RJ.state.mode === "playing") A.ctx.resume().catch(() => {});
    const p = el.play(); if (p && p.catch) p.catch(() => { /* needs a gesture first; retried on the next one */ });
  }

  /* ---------------- stations, tracks and the DJ ---------------- */
  const order = {};   // a shuffled running order per station, so songs don't repeat back to back
  function nextTrack(st) {
    const list = st.id === "mine" ? FM.lib : st.tracks;
    if (!list || !list.length) return null;
    let o = order[st.id];
    if (!o || o.i >= o.q.length || o.q.length !== list.length) {
      const q = list.map((_, i) => i); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
      if (o && o.last != null && q.length > 1 && q[0] === o.last) q.push(q.shift());
      o = order[st.id] = { q, i: 0, last: o && o.last };
    }
    if (st.id === "mine" && !FM.shuffle) { o.q = list.map((_, i) => i); }
    for (let n = 0; n < o.q.length; n++) {
      const k = o.q[o.i++ % o.q.length];
      if (!list[k].dead || n === o.q.length - 1) { o.last = k; return list[k]; }
    }
    return list[0];
  }
  function startTrack(t, live) {
    clearTimeout(gap); gap = null;
    ensureEl();
    if (!t) { cur = null; el.removeAttribute("src"); try { el.load(); } catch (e) { /* none */ } return; }
    cur = { t, srcs: sources(t), si: 0 }; liveStart = !!live;
    tryNextSource();
    const st = station();
    panel(st, t);
  }
  // tuning in mid-song, like a real radio: jump into the track once its length is known
  function onMeta() {
    if (!liveStart || !el || !isFinite(el.duration) || el.duration < 40) return;
    liveStart = false;
    const to = el.duration * (0.1 + Math.random() * 0.4);
    try { if (el.seekable && el.seekable.length && el.seekable.end(el.seekable.length - 1) >= to) el.currentTime = to; } catch (e) { /* not seekable */ }
  }
  function betweenSongs() {
    const st = station();
    if (st.id === "off") return;
    const t = nextTrack(st);
    // the DJ talks between songs (now and then), on the radio voice channel, then the next song starts
    const C = RJ.companion;
    if (st.idents && C && C.say && Math.random() < 0.7 && wantPlay()) {
      const line = st.idents[Math.floor(Math.random() * st.idents.length)];
      let ok = false;
      try { ok = C.say(line, 1, { speaker: st.dj, reply: true }); } catch (e) { ok = false; }
      if (ok) {
        const t0 = performance.now();
        const wait = () => {
          const talking = window.speechSynthesis && speechSynthesis.speaking;
          if ((talking || performance.now() - t0 < 900) && performance.now() - t0 < 9000) { gap = setTimeout(wait, 250); return; }
          startTrack(t, false);
        };
        gap = setTimeout(wait, 400); return;
      }
    }
    startTrack(t, false);
  }
  FM.next = function () { if (station().id !== "off") { crackle(0.25); startTrack(nextTrack(station()), false); } };
  FM.setStation = function (id, quiet) {
    const i = STATIONS.findIndex((s) => s.id === id); if (i < 0) return;
    FM.idx = i; S().radioStation = id; if (RJ.saveSettings) RJ.saveSettings(); else store.set("station", id);
    tune(quiet);
  };
  FM.cycle = function () { FM.setStation(STATIONS[(FM.idx + 1) % STATIONS.length].id); };
  function tune(quiet) {
    const st = station();
    failRun = 0;
    if (!quiet) crackle(0.45);
    if (st.id === "off") { cur = null; clearTimeout(gap); if (el) { el.pause(); } panel(st, null); return; }
    if (st.id === "mine") {
      loadLib().then(() => {
        if (station().id !== "mine") return;
        if (!FM.lib.length) { startTrack(null); panel(st, null, "No songs yet · Settings ▸ Audio ▸ My Music ▸ Add songs"); return; }
        startTrack(nextTrack(st), false);
      });
      return;
    }
    startTrack(nextTrack(st), true);
  }
  FM._el = () => el;
  FM.state = () => ({ rs: el ? el.readyState : -1, ns: el ? el.networkState : -1, err: el && el.error ? el.error.code : 0, src: el ? String(el.currentSrc).slice(-40) : "", station: station().id, track: cur && cur.t ? cur.t.t || cur.t.name : null, time: el ? el.currentTime : 0, paused: el ? el.paused : true, duck: duckNow, vol: gainNode ? gainNode.gain.value : el ? el.volume : 0, routed: !!gainNode });

  /* ---------------- static between stations ---------------- */
  function crackle(dur) {
    const A = AU(); if (!A.ctx || !A.white) { if (A.radioStatic) A.radioStatic(); return; }
    try {
      const ctx = A.ctx, t = ctx.currentTime, src = ctx.createBufferSource(); src.buffer = A.white;
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.setValueAtTime(2600, t); bp.frequency.exponentialRampToValueAtTime(1100, t + dur); bp.Q.value = 0.8;
      const g = ctx.createGain(), v = 0.07 * Math.max(0.3, S().radioVol || 0.6);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.02);
      for (let k = 0.05; k < dur; k += 0.045) g.gain.setValueAtTime(v * (0.35 + Math.random() * 0.65), t + k); // crackle
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp).connect(g).connect(A.uiBus || A.master); src.start(t, Math.random()); src.stop(t + dur + 0.05);
    } catch (e) { /* none */ }
  }

  /* ---------------- ducking under voices ---------------- */
  function hookDuck() {
    const A = AU(); if (!A.duck || A.duck._fm) return !!(A.duck && A.duck._fm);
    const d0 = A.duck, u0 = A.unduck;
    A.duck = function () { duckHook = true; return d0.apply(this, arguments); }; A.duck._fm = true;
    A.unduck = function () { duckHook = false; return u0 ? u0.apply(this, arguments) : undefined; };
    return true;
  }
  FM.duck = (on) => { duckHook = !!on; };   // for voice clips that don't go through speech

  /* ---------------- when to play ---------------- */
  const stall = { t: -1, at: 0 };
  const PLAY_STATES = { playing: 1, photo: 1, results: 1 };
  function wantPlay() {
    const st = station();
    return st.id !== "off" && !document.hidden && !!PLAY_STATES[RJ.state && RJ.state.mode] && !(S().muted);
  }
  function tick() {
    hookDuck();
    if (!el) return;
    const talking = duckHook || (window.speechSynthesis && speechSynthesis.speaking) || (RJ.audio && RJ.audio.voiceClipPlaying) || (RJ.companion && RJ.companion.channel && !!RJ.companion.channel().current);
    const target = talking ? 0.25 : 1;
    if (duckNow !== target) { const down = target < duckNow; duckNow = target; applyVol(down ? 0.12 : 0.45); }
    // a source that never answers (blocked host, dead connection) moves on to the next one
    if (cur && cur.at && el.readyState === 0 && performance.now() - cur.at > 6000) { cur.at = 0; tryNextSource(); return; }
    if (cur && el.src) {
      if (wantPlay()) {
        if (el.paused && !gap) playEl();
        // stall watchdog: a track that stops moving for 8 s (lost connection, a host without range requests) is skipped
        const now = performance.now();
        if (gap || el.paused || el.ended || el.currentTime !== stall.t) { stall.t = el.currentTime; stall.at = now; }
        else if (now - stall.at > 8000) { stall.at = now; console.warn("radio: track stalled, skipping"); startTrack(nextTrack(station()), false); }
      } else { stall.at = performance.now(); if (!el.paused) el.pause(); }
    }
  }
  setInterval(tick, 120);
  document.addEventListener("visibilitychange", tick);
  // first gesture: a remembered station starts once the browser allows sound
  const gesture = () => { if (station().id !== "off" && !cur && !gap) tune(true); else if (cur && el && el.paused && wantPlay()) playEl(); };
  ["pointerdown", "keydown", "touchend"].forEach((ev) => addEventListener(ev, gesture, { passive: true }));
  if (RJ.on) RJ.on("settings", () => { applyVol(); const id = S().radioStation || "off"; if (id !== station().id) FM.setStation(id, false); });

  /* ---------------- the radio key ---------------- */
  addEventListener("keydown", (e) => {
    if (e.defaultPrevented || e.repeat || (RJ.input && RJ.input.capture)) return;
    if (/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || "") || (document.activeElement && document.activeElement.isContentEditable)) return;
    const k = e.key === " " ? "space" : (e.key || "").toLowerCase();
    if (k === radioKey()) { e.preventDefault(); FM.cycle(); }
  });
  // controller: the Home/Guide button where the browser reports it (every other button already has a job)
  let gpPrev = false;
  setInterval(() => {
    let pads = []; try { pads = navigator.getGamepads ? navigator.getGamepads() : []; } catch (e) { return; }
    let p = null; for (const x of pads || []) if (x && x.connected) { p = x; break; }
    const b = !!(p && p.buttons[16] && p.buttons[16].pressed);
    if (b && !gpPrev) FM.cycle();
    gpPrev = b;
  }, 100);

  /* ---------------- the cockpit radio panel ---------------- */
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  function css() {
    if (document.getElementById("fm-css")) return;
    const s = document.createElement("style"); s.id = "fm-css";
    s.textContent = `#fm-panel{position:fixed;left:14px;top:50%;transform:translate(-120%,-50%);z-index:60;min-width:210px;max-width:min(320px,80vw);padding:10px 14px 10px 12px;border-radius:10px;
background:linear-gradient(180deg,rgba(18,22,20,.92),rgba(8,10,9,.92));border:1px solid rgba(255,190,80,.35);box-shadow:0 6px 24px rgba(0,0,0,.45),inset 0 0 18px rgba(255,170,40,.06);
color:#ffd38a;font:600 12px/1.35 ui-monospace,Menlo,Consolas,monospace;letter-spacing:.04em;pointer-events:none;transition:transform .35s cubic-bezier(.2,.8,.2,1),opacity .35s;opacity:0}
#fm-panel.on{transform:translate(0,-50%);opacity:1}
#fm-panel .fq{font-size:10px;opacity:.7}#fm-panel .st{font-size:15px;color:#ffb84a;text-shadow:0 0 8px rgba(255,170,40,.45)}
#fm-panel .tr{margin-top:4px;color:#f3ead8;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#fm-panel .ar{color:#b9ad98;font-weight:400;font-size:11px}
#fm-panel .bars{display:inline-flex;gap:2px;margin-left:8px;vertical-align:middle}#fm-panel .bars i{width:3px;height:10px;background:#ffb84a;animation:fmb .9s ease-in-out infinite;transform-origin:bottom}
#fm-panel .bars i:nth-child(2){animation-delay:.2s}#fm-panel .bars i:nth-child(3){animation-delay:.4s}#fm-panel.off .bars{display:none}
@keyframes fmb{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}
@media (prefers-reduced-motion:reduce){#fm-panel{transition:opacity .2s}#fm-panel .bars i{animation:none}}
.fm-lib{margin-top:6px}.fm-lib ol{margin:6px 0;padding-left:20px;max-height:180px;overflow:auto}.fm-lib li{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:2px 0}
.fm-lib li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60vw}.fm-lib .note{font-size:11px;opacity:.75;margin-top:4px}`;
    document.head.appendChild(s);
  }
  function panel(st, t, msg) {
    if (!document.body) return;
    css();
    let p = document.getElementById("fm-panel");
    if (!p) { p = document.createElement("div"); p.id = "fm-panel"; p.setAttribute("role", "status"); p.setAttribute("aria-live", "polite"); document.body.appendChild(p); }
    const off = st.id === "off";
    p.classList.toggle("off", off);
    const title = t ? t.t || t.name : "", artist = t ? (t.blob ? "My Music" : KM) : "";
    p.innerHTML = `<div class="fq">📻 ${off ? "RADIO" : st.freq ? "FM " + esc(st.freq) : "LOCAL"}${off ? "" : " · " + esc(st.genre)}</div>` +
      `<div class="st">${esc(off ? "Radio off" : st.name)}<span class="bars"><i></i><i></i><i></i></span></div>` +
      (msg ? `<div class="tr">${esc(msg)}</div>` : t ? `<div class="tr">${esc(title)}</div><div class="ar">${esc(artist)}</div>` : "") +
      (off ? `<div class="ar">Press ${esc(RJ.keyLabel ? RJ.keyLabel(radioKey()) : radioKey())} to tune in</div>` : "");
    void p.offsetWidth; p.classList.add("on");
    clearTimeout(panel.t); panel.t = setTimeout(() => p.classList.remove("on"), msg ? 6000 : 4500);
  }

  /* ---------------- My Music: the player's own files, on this device only ---------------- */
  FM.shuffle = store.get("shuffle", true);
  let dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise((res, rej) => {
      try {
        if (!window.indexedDB) throw new Error("no IndexedDB");
        const r = indexedDB.open("rj-radio", 1);
        r.onupgradeneeded = () => { try { r.result.createObjectStore("songs", { keyPath: "id", autoIncrement: true }); } catch (e) { /* exists */ } };
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error || new Error("blocked")); r.onblocked = () => rej(new Error("blocked"));
      } catch (e) { rej(e); }
    }).catch((e) => { FM.idbOk = false; console.warn("My Music: IndexedDB unavailable, songs last for this session only", e && e.message); return null; });
    return dbP;
  }
  const tx = (mode, fn) => db().then((d) => {
    if (!d) return null;
    return new Promise((res, rej) => {
      try { const q = fn(d.transaction("songs", mode).objectStore("songs")); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }
      catch (e) { rej(e); }
    });
  }).catch((e) => { FM.idbOk = false; console.warn("My Music storage", e && e.message); return null; });
  let libP = null, sessionId = -1;
  function loadLib() {
    if (FM.libReady) return Promise.resolve(FM.lib);
    if (!libP) libP = tx("readonly", (s) => s.getAll()).then((rows) => {
      const saved = (rows || []).filter((r) => r && r.blob).map((r) => ({ id: r.id, name: r.name, blob: r.blob, saved: true }));
      FM.lib = saved.concat(FM.lib.filter((x) => !x.saved)); FM.libReady = true; return FM.lib;
    });
    return libP;
  }
  FM.loadLib = loadLib;
  FM.addFiles = function (files) {
    const list = Array.from(files || []).filter((f) => f && (/^audio\//.test(f.type) || /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)));
    return loadLib().then(() => Promise.all(list.map((f) => {
      const name = f.name.replace(/\.[^.]+$/, "");
      return tx("readwrite", (s) => s.add({ name, type: f.type, blob: f, added: Date.now() })).then((id) => {
        FM.lib.push(id != null ? { id, name, blob: f, saved: true } : { id: sessionId--, name, blob: f, saved: false });
      });
    }))).then(() => { if (station().id === "mine" && !cur) tune(true); return list.length; });
  };
  FM.remove = function (id) {
    const i = FM.lib.findIndex((x) => x.id === id); if (i < 0) return Promise.resolve();
    const [x] = FM.lib.splice(i, 1);
    const playing = cur && cur.t === x;
    return (x.saved ? tx("readwrite", (s) => s.delete(id)) : Promise.resolve()).then(() => { if (playing) { if (FM.lib.length) startTrack(nextTrack(station()), false); else startTrack(null); } });
  };
  FM.setShuffle = (on) => { FM.shuffle = !!on; store.set("shuffle", FM.shuffle); delete order.mine; };
  /** Settings ▸ Audio: the My Music list (ui.js gives us the container). */
  FM.mountLib = function (box) {
    if (!box) return;
    css();
    const draw = () => {
      const L = FM.lib;
      box.innerHTML = `<div class="fm-lib"><label class="ghost small" style="cursor:pointer">Add songs<input type="file" accept="audio/*" multiple id="fm-add" hidden></label>
 <button class="ghost small" id="fm-shuf" aria-pressed="${FM.shuffle}">Shuffle: ${FM.shuffle ? "on" : "off"}</button>
 ${L.length ? `<button class="ghost small" id="fm-next">Next ▸</button>` : ""} <span class="hint" id="fm-out"></span>
 ${L.length ? `<ol>${L.map((x) => `<li><span title="${esc(x.name)}">${esc(x.name)}${x.saved ? "" : " <em>(this session)</em>"}</span><button class="ghost small" data-fm-del="${x.id}" aria-label="Remove ${esc(x.name)}">Remove</button></li>`).join("")}</ol>` : `<div class="note">No songs yet.</div>`}
 <div class="note">🔒 Your files stay on this device: they are kept in this browser's storage and are never uploaded.${FM.idbOk ? "" : " Storage is blocked here, so the songs play for this session only."}</div></div>`;
      const add = box.querySelector("#fm-add");
      add.addEventListener("change", () => {
        const out = box.querySelector("#fm-out"); out.textContent = "Adding…";
        FM.addFiles(add.files).then((n) => { draw(); const o = box.querySelector("#fm-out"); if (o) o.textContent = n ? "Added " + n + (n === 1 ? " song" : " songs") : "Those files aren't audio"; }, () => { out.textContent = "Couldn't add those files"; });
      });
      box.querySelector("#fm-shuf").addEventListener("click", () => { FM.setShuffle(!FM.shuffle); draw(); });
      const nx = box.querySelector("#fm-next"); if (nx) nx.addEventListener("click", () => { if (station().id !== "mine") FM.setStation("mine"); else FM.next(); });
      box.querySelectorAll("[data-fm-del]").forEach((b) => b.addEventListener("click", () => FM.remove(+b.dataset.fmDel).then(draw)));
    };
    loadLib().then(draw); draw();
  };

  /* ---------------- touch button ---------------- */
  function touchBtn() {
    const host = document.querySelector("#touch .pads2"); if (!host || document.getElementById("t-fm")) return;
    const b = document.createElement("button"); b.className = "pad sm"; b.id = "t-fm"; b.textContent = "FM"; b.setAttribute("aria-label", "Radio: next station");
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); FM.cycle(); });
    host.appendChild(b);
  }
  if (document.readyState === "loading") addEventListener("DOMContentLoaded", touchBtn); else touchBtn();
})(window.RJ);

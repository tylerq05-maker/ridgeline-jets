/* Jet City — BEAST HUNT score and creature sound.
 * An original boss theme for every beast, composed here and synthesised in the browser (no audio files, no licence):
 * three looping act stems that escalate (act 1 learns, act 2 drives, act 3 is everything at once) plus stingers for
 * the beast's entrance, each act break, the finishing strike, victory and defeat. Every beast gets its own key, mode,
 * tempo and colour from a small palette, so the same writing sounds like a different film per fight.
 * Stems render once per fight with OfflineAudioContext (a second or two of CPU while the arena loads), then loop
 * seamlessly (each loop's reverb tail is folded back onto its start).
 * Also here: real-time creature sound (roars, growls, attack charge-ups, the slow-motion whoosh, hero-strike impacts)
 * built from oscillators, formant filters and noise. */
(function (RJ) {
  "use strict";
  const BS = (RJ.beastScore = { ready: false, act: 0 });
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SR = 32000, TAIL = 4;

  /* -------- palettes: one per beast (root note, scale, tempo, colour) -------- */
  // chords are [bar offset in semitones from the root, quality]; 8 bars per loop
  const PAL = {
    cinderhound: { root: 38, bpm: 132, scale: "phrygian", prog: [[0, "m"], [0, "m"], [1, "M"], [1, "M"], [-4, "M"], [-4, "M"], [-5, "m"], [-2, "M"]], drums: "war", lead: "brass", air: 0.25 },
    riftmoth: { root: 40, bpm: 118, scale: "minor", prog: [[0, "m"], [-4, "M"], [-9, "M"], [-2, "M"], [0, "m"], [-4, "M"], [-7, "m"], [-5, "M"]], drums: "pulse", lead: "choir", air: 0.6 },
    tidewyrm: { root: 36, bpm: 112, scale: "dorian", prog: [[0, "m"], [0, "m"], [-2, "M"], [-2, "M"], [-4, "M"], [-5, "m"], [-7, "m"], [-5, "M"]], drums: "deep", lead: "choir", air: 0.5 },
    ironback: { root: 33, bpm: 104, scale: "minor", prog: [[0, "m"], [0, "m"], [-4, "M"], [-4, "M"], [-7, "m"], [-7, "m"], [-5, "M"], [-5, "M"]], drums: "anvil", lead: "brass", air: 0.2 },
    voltgeist: { root: 41, bpm: 140, scale: "minor", prog: [[0, "m"], [3, "M"], [-2, "M"], [-4, "M"], [0, "m"], [3, "M"], [1, "M"], [-5, "M"]], drums: "pulse", lead: "synth", air: 0.35 },
    mirrorwing: { root: 43, bpm: 126, scale: "harmonic", prog: [[0, "m"], [-4, "M"], [-7, "m"], [-5, "M"], [0, "m"], [-4, "M"], [1, "M"], [-5, "M"]], drums: "war", lead: "synth", air: 0.55 },
    hivecrown: { root: 37, bpm: 120, scale: "phrygian", prog: [[0, "m"], [1, "M"], [0, "m"], [1, "M"], [-4, "M"], [-5, "m"], [-4, "M"], [-5, "M"]], drums: "pulse", lead: "brass", air: 0.3 },
    obsidian: { root: 31, bpm: 100, scale: "phrygian", prog: [[0, "m"], [0, "m"], [1, "M"], [1, "M"], [-4, "M"], [-5, "m"], [1, "M"], [-5, "M"]], drums: "anvil", lead: "brass", air: 0.2 },
    aurelion: { root: 38, bpm: 128, scale: "minor", prog: [[0, "m"], [-4, "M"], [-2, "M"], [-7, "m"], [0, "m"], [-4, "M"], [-9, "M"], [-5, "M"]], drums: "war", lead: "choir", air: 0.45 }
  };
  const TRI = { m: [0, 3, 7], M: [0, 4, 7] };

  /* -------- the offline studio -------- */
  function studio(len, sr) {
    const oc = new OfflineAudioContext(2, Math.ceil(len * sr), sr);
    const G = (v, to) => { const g = oc.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const F = (type, f, q) => { const b = oc.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
    const comp = oc.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 3.5; comp.attack.value = 0.01; comp.release.value = 0.25;
    comp.connect(oc.destination);
    const mix = G(0.62, comp);
    const verb = oc.createConvolver(), irN = Math.floor(sr * 3.2), ir = oc.createBuffer(2, irN, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irN; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irN, 3.4) * Math.min(1, i / (sr * 0.02)); }
    verb.buffer = ir; const send = G(1); send.connect(verb); verb.connect(G(0.5, mix));
    const bus = (pan, wet, gain) => { const g = G(gain), p = oc.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(mix); p.connect(G(wet, send)); return g; };
    const nb = oc.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = (t0, t1) => { const s = oc.createBufferSource(); s.buffer = nb; s.loop = true; s.start(Math.max(0, t0), Math.random() * 1.5); s.stop(t1); return s; };
    const osc = (type, f, t0, t1, det) => { const o = oc.createOscillator(); o.type = type; o.frequency.value = f; if (det) o.detune.value = det; o.start(Math.max(0, t0)); o.stop(t1); return o; };
    const env = (g, t, a, peak, hold, rel) => { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel); };
    return { oc, G, F, bus, noise, osc, env, send, mix };
  }

  /* the instruments */
  function kit(S, P) {
    const { G, F, noise, osc, env } = S;
    const B = { drum: S.bus(0, 0.32, 0.9), perc: S.bus(0.15, 0.3, 0.45), low: S.bus(-0.05, 0.2, 0.9), str: S.bus(-0.4, 0.35, 0.5), brass: S.bus(0.25, 0.45, 0.42), choir: S.bus(-0.2, 0.7, 0.32), hi: S.bus(0.45, 0.6, 0.18), fx: S.bus(0, 0.8, 0.5) };
    const I = {};
    I.taiko = (t, g = 1, f = 62) => {
      const o = osc("sine", f, t, t + 1.2), og = G(0, B.drum); o.frequency.setValueAtTime(f * 1.9, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); o.frequency.exponentialRampToValueAtTime(f * 0.72, t + 0.9);
      o.connect(og); env(og, t, 0.004, 0.9 * g, 0.02, 0.8);
      const n = noise(t, t + 0.4), ng = G(0, B.drum); n.connect(F("lowpass", P.drums === "anvil" ? 900 : 420, 0.8)).connect(ng); env(ng, t, 0.002, 0.5 * g, 0.01, 0.22);
    };
    I.snare = (t, g = 1) => {
      const n = noise(t, t + 0.4), ng = G(0, B.perc); n.connect(F("bandpass", 1900, 0.9)).connect(ng); env(ng, t, 0.002, 0.55 * g, 0.01, 0.2);
      const o = osc("triangle", 190, t, t + 0.25), og = G(0, B.perc); o.connect(og); env(og, t, 0.002, 0.3 * g, 0.01, 0.1);
    };
    I.tom = (t, f, g = 1) => { const o = osc("sine", f * 1.6, t, t + 0.6), og = G(0, B.drum); o.frequency.exponentialRampToValueAtTime(f, t + 0.08); o.connect(og); env(og, t, 0.003, 0.55 * g, 0.01, 0.35); };
    I.anvil = (t, g = 1) => {
      for (const [f, k] of [[1180, 1], [1730, 0.6], [2510, 0.4], [3420, 0.25]]) { const o = osc("sine", f, t, t + 1.2), og = G(0, B.hi); o.connect(og); env(og, t, 0.001, 0.12 * g * k, 0.0, 0.6 / k); }
    };
    I.swell = (t, dur, g = 1) => {
      const n = noise(t, t + dur + 0.1), f = F("highpass", 2500, 0.6), ng = G(0, B.fx); f.frequency.setValueAtTime(5000, t); f.frequency.exponentialRampToValueAtTime(900, t + dur);
      n.connect(f).connect(ng); ng.gain.setValueAtTime(0.0001, t); ng.gain.exponentialRampToValueAtTime(0.5 * g, t + dur); ng.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);
    };
    I.crash = (t, g = 1) => { const n = noise(t, t + 3), ng = G(0, B.hi); n.connect(F("highpass", 3000, 0.5)).connect(ng); env(ng, t, 0.003, 0.7 * g, 0.05, 2.4); };
    I.bass = (t, m, dur, g = 1, dirt) => {
      const f = midi(m), o = osc("sawtooth", f, t, t + dur + 0.3), lp = F("lowpass", dirt ? 900 : 320, dirt ? 4 : 1), og = G(0, B.low);
      o.connect(lp).connect(og); env(og, t, 0.01, 0.35 * g, dur * 0.6, dur * 0.4 + 0.1);
      const s = osc("sine", f / 2, t, t + dur + 0.3), sg = G(0, B.low); s.connect(sg); env(sg, t, 0.01, 0.45 * g, dur * 0.6, dur * 0.4 + 0.1);
    };
    I.ost = (t, m, dur, g = 1) => {
      const f = midi(m), o = osc("sawtooth", f, t, t + dur + 0.2), o2 = osc("square", f * 1.003, t, t + dur + 0.2), lp = F("lowpass", 700, 2.5), og = G(0, B.str);
      lp.frequency.setValueAtTime(2200, t); lp.frequency.exponentialRampToValueAtTime(500, t + dur);
      o.connect(lp); o2.connect(G(0.35, lp)); lp.connect(og); env(og, t, 0.006, 0.28 * g, dur * 0.3, dur * 0.7);
    };
    I.brass = (t, notes, dur, g = 1, bright = 1) => {
      for (const m of notes) {
        const f = midi(m), lp = F("lowpass", 300, 1.6), og = G(0, B.brass);
        lp.frequency.setValueAtTime(260, t); lp.frequency.exponentialRampToValueAtTime(1400 + 1600 * bright, t + 0.12); lp.frequency.exponentialRampToValueAtTime(900 + 500 * bright, t + dur);
        for (const d of [-9, 0, 8]) osc("sawtooth", f, t, t + dur + 0.6, d).connect(lp);
        lp.connect(og); og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.16 * g, t + 0.07); og.gain.setValueAtTime(0.16 * g, t + dur); og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5);
      }
    };
    I.choir = (t, notes, dur, g = 1) => {
      for (const m of notes) {
        const f = midi(m), og = G(0, B.choir), sum = G(1);
        for (const d of [-12, 0, 11]) osc("sawtooth", f, t, t + dur + 1.2, d).connect(sum);
        for (const [ff, q, k] of [[650, 6, 1], [1080, 7, 0.6], [2650, 8, 0.25]]) sum.connect(F("bandpass", ff, q)).connect(G(k, og));
        og.gain.setValueAtTime(0.0001, t); og.gain.exponentialRampToValueAtTime(0.5 * g, t + Math.min(0.9, dur * 0.4)); og.gain.setValueAtTime(0.5 * g, t + dur); og.gain.exponentialRampToValueAtTime(0.0001, t + dur + 1);
      }
    };
    I.synth = (t, m, dur, g = 1) => {
      const f = midi(m), lp = F("lowpass", 1800, 5), og = G(0, B.hi);
      osc("sawtooth", f, t, t + dur + 0.3, -6).connect(lp); osc("sawtooth", f, t, t + dur + 0.3, 7).connect(lp);
      lp.frequency.setValueAtTime(3800, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur);
      lp.connect(og); env(og, t, 0.01, 0.4 * g, dur * 0.5, dur * 0.5 + 0.15);
    };
    I.lead = (t, m, dur, g = 1) => P.lead === "choir" ? I.choir(t, [m], dur, g * 0.9) : P.lead === "synth" ? I.synth(t, m, dur, g) : I.brass(t, [m], dur, g * 1.2, 1.2);
    return I;
  }

  /** Writes one act's 8 bars into the studio, starting at t0. */
  function writeAct(I, P, act, t0) {
    const bar = 240 / P.bpm, b4 = bar / 4, b8 = bar / 8, b16 = bar / 16, R = P.root;
    const sc = { phrygian: [0, 1, 3, 5, 7, 8, 10], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], harmonic: [0, 2, 3, 5, 7, 8, 11] }[P.scale];
    // the hero motif: five notes that climb and fall back (scale degrees), stated once in act 2 and twice in act 3
    const motif = [[0, 2], [2, 1], [4, 1], [3, 2], [6, 1], [4, 1], [2, 2], [1, 1], [0, 3]];
    for (let b = 0; b < 8; b++) {
      const t = t0 + b * bar, [off, q] = P.prog[b], ch = TRI[q].map((x) => R + 12 + off + x), root = R + off;
      // drums
      const war = P.drums === "war" || P.drums === "anvil";
      I.taiko(t, 1, war ? 60 : 55);
      if (act >= 1) I.taiko(t + b4 * 2.5, 0.75, 70);
      if (act >= 2) { I.taiko(t + b4 * 1.5, 0.6, 80); I.snare(t + b4, 0.7); I.snare(t + b4 * 3, 0.8); }
      if (act >= 3) { for (let k = 0; k < 8; k++) if (k % 2) I.taiko(t + k * b8, 0.38, 95); I.snare(t + b4 * 3.5, 0.5); }
      if (P.drums === "anvil" && act >= 2) I.anvil(t + b4 * 2, 0.8);
      if (P.drums === "pulse") for (let k = 0; k < (act >= 2 ? 16 : 8); k++) I.tom(t + k * (act >= 2 ? b16 : b8), 180 + (k % 4) * 15, 0.18);
      if ((b === 3 || b === 7) && act >= 2) for (let k = 0; k < 8; k++) I.tom(t + b4 * 2 + k * b16, 150 - k * 9, 0.5 + k * 0.05);
      if (b === 0 && act >= 2) I.crash(t, act >= 3 ? 1 : 0.6);
      if (b === 7) I.swell(t + bar * 0.25, bar * 0.75, act >= 2 ? 1 : 0.5);
      // bass and ostinato
      if (b % 2 === 0 || act >= 2) I.bass(t, root, act >= 2 ? bar * 0.95 : bar * 1.9, act >= 3 ? 1.1 : 1, act >= 3);
      const pat = [0, 0, 7, 0, 12, 0, 7, 3];
      const steps = act >= 2 ? 16 : 8, st = act >= 2 ? b16 : b8;
      for (let k = 0; k < steps; k++) I.ost(t + k * st, R + 12 + off + pat[k % 8] + (act >= 3 && k % 4 === 2 ? 12 : 0), st * 0.9, act >= 3 ? 1.1 : 0.85);
      // harmony: choir pad every two bars, brass chords from act 2
      if (b % 2 === 0) I.choir(t, ch, bar * 2, act >= 2 ? 0.8 : 0.6 + P.air * 0.4);
      if (act === 1 && (b === 0 || b === 4)) I.brass(t, [ch[0] - 12, ch[0], ch[2]], b4 * 0.9, 0.9, 0.6);
      if (act >= 2) I.brass(t, [ch[0] - 12, ch[0], ch[1], ch[2]], bar * 0.92, act >= 3 ? 0.85 : 0.6, act >= 3 ? 1 : 0.7);
    }
    // the motif over the top
    if (act >= 2) {
      const reps = act >= 3 ? 2 : 1, beat = bar / 4;
      for (let r = 0; r < reps; r++) {
        let tt = t0 + r * bar * 4 + (act >= 3 ? 0 : bar * 4);
        for (const [deg, len] of motif) { const m = R + 24 + sc[deg % 7] + (deg >= 7 ? 12 : 0); I.lead(tt, m, beat * len * 0.95, act >= 3 ? 1 : 0.8); tt += beat * len; }
      }
    }
  }
  function writeSting(I, P, kind, t) {
    const R = P.root, bar = 240 / P.bpm;
    if (kind === "intro") {
      I.swell(t, 1.4, 1.2);
      for (let k = 0; k < 10; k++) I.taiko(t + k * 0.12, 0.25 + k * 0.06, 70 - k * 2);
      I.taiko(t + 1.4, 1.3, 48); I.crash(t + 1.4, 1.2);
      I.brass(t + 1.4, [R, R + 7, R + 12, R + 13, R + 19], 2.6, 1.3, 0.5);
      I.choir(t + 1.4, [R + 12, R + 15, R + 19], 3, 1);
      I.bass(t + 1.4, R, 3, 1.4, true);
    } else if (kind === "act") {
      I.swell(t, 0.9, 1.1);
      I.taiko(t + 0.9, 1.3, 46); I.crash(t + 0.9, 1);
      I.brass(t + 0.9, [R, R + 12, R + 15, R + 19], 1.6, 1.3, 1);
      I.brass(t + 1.9, [R - 1, R + 11, R + 14, R + 18], 1.4, 1.0, 0.6);
      I.bass(t + 0.9, R, 2.4, 1.3, true);
    } else if (kind === "finish") {
      I.swell(t, 1.2, 1.2);
      for (let k = 0; k < 12; k++) I.taiko(t + 1.2 + k * 0.1, 0.4 + k * 0.04, 60);
      I.brass(t + 1.2, [R + 12, R + 16, R + 19, R + 24], 2.4, 1, 1.2);
      I.choir(t + 1.2, [R + 24, R + 28, R + 31], 2.6, 1.2);
    } else if (kind === "victory") {
      // the minor key resolves to its major: the hunt is over
      I.taiko(t, 1.4, 46); I.crash(t, 1.2);
      I.brass(t, [R, R + 12, R + 16, R + 19], bar * 1.2, 1.3, 1);
      I.brass(t + bar * 1.25, [R - 2, R + 10, R + 14, R + 17], bar * 0.5, 1.1, 0.9);
      I.brass(t + bar * 1.8, [R + 5, R + 12, R + 17, R + 21], bar * 0.6, 1.2, 1);
      I.brass(t + bar * 2.5, [R, R + 12, R + 16, R + 19, R + 24], bar * 2.4, 1.4, 1.3);
      I.choir(t + bar * 2.5, [R + 24, R + 28, R + 31], bar * 2.6, 1.3);
      for (let k = 0; k < 16; k++) I.taiko(t + bar * 1.8 + k * 0.07, 0.25 + k * 0.03, 64);
      I.taiko(t + bar * 2.5, 1.5, 44); I.crash(t + bar * 2.5, 1.3);
      I.bass(t + bar * 2.5, R, bar * 2.4, 1.3);
    } else if (kind === "defeat") {
      I.taiko(t, 1, 44);
      I.brass(t, [R, R + 3, R + 7], 3, 0.8, 0.2);
      I.choir(t + 0.4, [R + 12, R + 15, R + 18], 3.4, 0.9);
      I.bass(t, R - 12 + 12, 3.6, 1.2);
    }
  }
  const STING_LEN = { intro: 5.5, act: 4.2, finish: 4.5, victory: 9, defeat: 5 };

  function render(fn, len) {
    const S = studio(len + TAIL, SR); const I = kit(S, BS.P);
    fn(I, S);
    return S.oc.startRendering();
  }
  /** Fold the reverb tail past `len` back onto the start, so the buffer loops without a seam. */
  function loopify(ctx, buf, len) {
    const n = Math.floor(len * SR), out = ctx.createBuffer(2, n, SR);
    for (let c = 0; c < 2; c++) {
      const src = buf.getChannelData(c), dst = out.getChannelData(c);
      dst.set(src.subarray(0, n));
      for (let i = n; i < src.length; i++) dst[(i - n) % n] += src[i];
    }
    return out;
  }

  /** Render this beast's score (call during loading). Resolves when the stems are ready; never rejects. */
  BS.prepare = function (beastId) {
    const AU = RJ.audio;
    BS.stop(0); BS.ready = false; BS.id = beastId;
    if (!AU || !AU.ctx || typeof OfflineAudioContext === "undefined") return Promise.resolve(false);
    if (BS.cache && BS.cache.id === beastId) { BS.stems = BS.cache.stems; BS.ready = true; return Promise.resolve(true); }
    const P = (BS.P = PAL[beastId] || PAL.cinderhound), bar = 240 / P.bpm, L = bar * 8;
    const jobs = [1, 2, 3].map((act) => render((I) => writeAct(I, P, act, 0), L).then((b) => loopify(AU.ctx, b, L)));
    for (const k of Object.keys(STING_LEN)) jobs.push(render((I) => writeSting(I, P, k, 0.02), STING_LEN[k]));
    const t0 = performance.now();
    return Promise.all(jobs).then((r) => {
      BS.stems = { acts: [null, r[0], r[1], r[2]], sting: {} };
      Object.keys(STING_LEN).forEach((k, i) => (BS.stems.sting[k] = r[3 + i]));
      BS.cache = { id: beastId, stems: BS.stems };
      BS.ready = true; BS.renderMs = performance.now() - t0;
      return true;
    }).catch((e) => { console.warn("beast score unavailable", e); return false; });
  };
  function out() {
    const AU = RJ.audio;
    if (!BS.bus) { BS.bus = AU.ctx.createGain(); BS.bus.gain.value = 1; BS.bus.connect(AU.musicBus || AU.master); }
    const vol = RJ.settings.muted ? 0 : (RJ.settings.musicVol == null ? 0.5 : RJ.settings.musicVol);
    BS.bus.gain.setTargetAtTime(vol * 1.1 * (BS.duckK == null ? 1 : BS.duckK), AU.ctx.currentTime, 0.2);
    return BS.bus;
  }
  /** Play act n's loop (1..3), crossfading from whatever is playing. */
  BS.play = function (act, fade = 1.5, delay = 0) {
    const AU = RJ.audio; if (!BS.ready || !AU.ctx) return;
    if (BS.act === act && BS.cur) return;
    const ctx = AU.ctx, t = ctx.currentTime + delay, bus = out();
    if (BS.cur) { const c = BS.cur; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, fade / 3); try { c.s.stop(t + fade * 2); } catch (e) { /* stopped */ } }
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = BS.stems.acts[act]; s.loop = true; s.connect(g); g.connect(bus);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(1, t + Math.max(0.05, fade));
    s.start(t); BS.cur = { s, g }; BS.act = act;
  };
  BS.sting = function (kind, gain = 1) {
    const AU = RJ.audio; if (!BS.ready || !AU.ctx || !BS.stems.sting[kind]) return;
    const ctx = AU.ctx, s = ctx.createBufferSource(), g = ctx.createGain(); g.gain.value = gain;
    s.buffer = BS.stems.sting[kind]; s.connect(g); g.connect(out()); s.start(ctx.currentTime + 0.01);
  };
  BS.stop = function (fade = 1.2) {
    const AU = RJ.audio; BS.act = 0;
    if (!BS.cur || !AU || !AU.ctx) { BS.cur = null; return; }
    const c = BS.cur, t = AU.ctx.currentTime; BS.cur = null;
    c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, Math.max(0.02, fade / 3));
    try { c.s.stop(t + Math.max(0.05, fade * 2)); } catch (e) { /* stopped */ }
  };
  /** Pull the score down under speech or a hush moment (k 0..1). */
  BS.duck = function (k) { BS.duckK = k; if (BS.bus && RJ.audio.ctx) out(); };
  BS.refresh = () => { if (BS.bus && RJ.audio.ctx) out(); };

  /* ======================= creature and moment sound (real time) ======================= */
  const AUc = () => RJ.audio && RJ.audio.ctx;
  function voice(dist) { return RJ.clamp(1.25 - dist / 14000, 0.25, 1.1); }
  /** A colossal roar: stacked low saws with a growl tremolo through vowel formants, a breath of noise, a pitch arc. */
  BS.roar = function (dist = 2000, opts = {}) {
    const ctx = AUc(); if (!ctx || RJ.settings.muted) return;
    const t = ctx.currentTime + Math.min(1.5, dist / 1400) * 0.35, dur = opts.dur || 2.6, g0 = voice(dist) * (opts.gain || 1);
    const pitch = opts.pitch || 1, out = ctx.createGain(); out.gain.value = 0; out.connect(RJ.audio.sfxBus);
    out.gain.setValueAtTime(0.0001, t); out.gain.exponentialRampToValueAtTime(0.64 * g0, t + 0.25); out.gain.setValueAtTime(0.64 * g0, t + dur * 0.55); out.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const growl = ctx.createOscillator(), gg = ctx.createGain(); growl.frequency.value = 24 + Math.random() * 10; gg.gain.value = 0.45; growl.connect(gg);
    const am = ctx.createGain(); am.gain.value = 0.6; gg.connect(am.gain); am.connect(out);
    const sum = ctx.createGain(); sum.gain.value = 0.22;
    const base = 52 * pitch;
    for (const [k, d] of [[1, -14], [1, 9], [1.5, 0], [2.01, 4], [0.5, 0]]) {
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.detune.value = d;
      o.frequency.setValueAtTime(base * k * 0.8, t); o.frequency.exponentialRampToValueAtTime(base * k * 1.25, t + dur * 0.3); o.frequency.exponentialRampToValueAtTime(base * k * 0.62, t + dur);
      const vib = ctx.createOscillator(), vg = ctx.createGain(); vib.frequency.value = 5 + Math.random() * 3; vg.gain.value = base * k * 0.03; vib.connect(vg).connect(o.frequency); vib.start(t); vib.stop(t + dur + 0.1);
      o.connect(sum); o.start(t); o.stop(t + dur + 0.1);
    }
    const f1 = ctx.createBiquadFilter(); f1.type = "bandpass"; f1.Q.value = 3; f1.frequency.setValueAtTime(380, t); f1.frequency.linearRampToValueAtTime(720, t + dur * 0.35); f1.frequency.linearRampToValueAtTime(330, t + dur);
    const f2 = ctx.createBiquadFilter(); f2.type = "bandpass"; f2.Q.value = 4; f2.frequency.setValueAtTime(900, t); f2.frequency.linearRampToValueAtTime(1250, t + dur * 0.35); f2.frequency.linearRampToValueAtTime(800, t + dur);
    const lo = ctx.createBiquadFilter(); lo.type = "lowpass"; lo.frequency.value = 260;
    sum.connect(f1).connect(am); sum.connect(f2).connect(am); sum.connect(lo).connect(am);
    const n = ctx.createBufferSource(); n.buffer = RJ.audio.white; n.loop = true;
    const nf = ctx.createBiquadFilter(); nf.type = "bandpass"; nf.frequency.value = 1400; nf.Q.value = 0.8; const ng = ctx.createGain(); ng.gain.value = 0.32;
    n.connect(nf).connect(ng).connect(am); n.start(t, Math.random() * 3); n.stop(t + dur + 0.1);
    growl.start(t); growl.stop(t + dur + 0.1);
    // the ground answers: a sub thump and rumble under the roar
    const sub = ctx.createOscillator(), sg = ctx.createGain(); sub.frequency.setValueAtTime(40, t); sub.frequency.exponentialRampToValueAtTime(28, t + dur);
    sg.gain.setValueAtTime(0.0001, t); sg.gain.exponentialRampToValueAtTime(0.4 * g0, t + 0.15); sg.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.9);
    sub.connect(sg).connect(RJ.audio.sfxBus); sub.start(t); sub.stop(t + dur);
  };
  /** The rising charge-up under an attack's tell: a tone that climbs and a hiss that swells (dur = tell length). */
  BS.charge = function (dur = 1.5, pitch = 1, gain = 1) {
    const ctx = AUc(); if (!ctx || RJ.settings.muted) return;
    const t = ctx.currentTime, g = ctx.createGain(); g.connect(RJ.audio.sfxBus);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2 * gain, t + dur * 0.85); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
    for (const k of [1, 1.5, 2.02]) {
      const o = ctx.createOscillator(); o.type = k === 1 ? "sawtooth" : "triangle";
      o.frequency.setValueAtTime(90 * pitch * k, t); o.frequency.exponentialRampToValueAtTime(420 * pitch * k, t + dur);
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(400, t); lp.frequency.exponentialRampToValueAtTime(3200, t + dur);
      o.connect(lp).connect(g); o.start(t); o.stop(t + dur + 0.2);
    }
    const n = ctx.createBufferSource(); n.buffer = RJ.audio.white; n.loop = true;
    const hp = ctx.createBiquadFilter(); hp.type = "bandpass"; hp.Q.value = 1.2; hp.frequency.setValueAtTime(600, t); hp.frequency.exponentialRampToValueAtTime(5000, t + dur);
    const ng = ctx.createGain(); ng.gain.value = 0.6; n.connect(hp).connect(ng).connect(g); n.start(t, Math.random() * 3); n.stop(t + dur + 0.2);
  };
  /** Slow-motion entry: a deep, sucked-in whoosh with the world's sound pulled down for a moment. */
  BS.whoosh = function (gain = 1) {
    const ctx = AUc(); if (!ctx || RJ.settings.muted) return;
    const t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = RJ.audio.brown || RJ.audio.white; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.Q.value = 6; f.frequency.setValueAtTime(2400, t); f.frequency.exponentialRampToValueAtTime(120, t + 0.9);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * gain, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    n.connect(f).connect(g).connect(RJ.audio.sfxBus); n.start(t, Math.random() * 3); n.stop(t + 1.4);
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(38, t + 1.1);
    const og = ctx.createGain(); og.gain.setValueAtTime(0.5 * gain, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(og).connect(RJ.audio.sfxBus); o.start(t); o.stop(t + 1.25);
    if (RJ.audio.duckG) { const d = RJ.audio.duckG.gain; d.cancelScheduledValues(t); d.setValueAtTime(d.value, t); d.linearRampToValueAtTime(0.35, t + 0.08); d.linearRampToValueAtTime(1, t + 1.6); }
  };
  /** A heavy, cracking impact for a hero strike or a weak point breaking. */
  BS.impact = function (gain = 1, bright = 1) {
    const ctx = AUc(); if (!ctx || RJ.settings.muted) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource(); n.buffer = RJ.audio.white; const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(6000 * bright, t); f.frequency.exponentialRampToValueAtTime(200, t + 0.9);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.9 * gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    n.connect(f).connect(g).connect(RJ.audio.sfxBus); n.start(t, Math.random()); n.stop(t + 1.2);
    for (const [f0, k] of [[58, 1], [92, 0.5]]) { const o = ctx.createOscillator(); o.frequency.setValueAtTime(f0 * 1.8, t); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.8); const og = ctx.createGain(); og.gain.setValueAtTime(0.85 * gain * k, t); og.gain.exponentialRampToValueAtTime(0.0001, t + 1); o.connect(og).connect(RJ.audio.sfxBus); o.start(t); o.stop(t + 1.05); }
  };
  /** Low rumble of the ground moving (sand, rock, sea), for emergences and collapses. */
  BS.rumble = function (dur = 4, gain = 1) {
    const ctx = AUc(); if (!ctx || RJ.settings.muted) return;
    const t = ctx.currentTime, n = ctx.createBufferSource(); n.buffer = RJ.audio.brown || RJ.audio.white; n.loop = true;
    const f = ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 160;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9 * gain, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(RJ.audio.sfxBus); n.start(t, Math.random() * 3); n.stop(t + dur + 0.1);
  };
})(window.RJ);

/* Ridgeline Jets — synthesized audio.
 * Engines are layered procedural models per engine family (fighter turbojet/low-bypass, high-bypass airliner,
 * heavy bomber turbofan, piston-prop, rocket) with spool dynamics, startup sequences, afterburner light-off,
 * directivity, distance air absorption and Doppler. Plus wind, ground roll, cabin ambience, warnings,
 * weapons/effects and the welcome voice. Everything is generated in code: no audio files are required. */
(function (RJ) {
  "use strict";
  const AU = { ctx: null };
  RJ.audio = AU;
  const lerp = (a, b, t) => a + (b - a) * t;

  /* ---------------- shared noise sources (per AudioContext, so offline renders work too) ---------------- */
  const BUF = new WeakMap();
  function buffers(ctx) {
    let B = BUF.get(ctx);
    if (B) return B;
    const mk = (sec) => ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    const white = mk(5), brown = mk(5.3), pink = mk(4.7), crackle = mk(4.1);
    const w = white.getChannelData(0), br = brown.getChannelData(0), pk = pink.getChannelData(0), cr = crackle.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < w.length; i++) w[i] = Math.random() * 2 - 1;
    for (let i = 0; i < br.length; i++) { const x = Math.random() * 2 - 1; last = (last + 0.02 * x) / 1.02; br[i] = last * 3.5; }
    for (let i = 0; i < pk.length; i++) {
      const x = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
      pk[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
    }
    // crackle: sparse sharp pops with a fast decay (afterburner rasp, piston exhaust)
    let env = 0;
    for (let i = 0; i < cr.length; i++) { if (Math.random() < 110 / ctx.sampleRate) env = 0.35 + Math.random() * 0.65; env *= 0.9968; cr[i] = (Math.random() * 2 - 1) * env; }
    // blend each loop's tail into its head so the seam never clicks
    for (const d of [w, br, pk, cr]) { const n = 2048, L = d.length; for (let k = 0; k < n; k++) { const a = k / n; d[L - n + k] = d[L - n + k] * (1 - a) + d[k] * a; } }
    B = { white, brown, pink, crackle };
    BUF.set(ctx, B);
    return B;
  }
  // loops of different lengths at slightly different rates: layers never line up into an audible pattern
  function loop(ctx, buf) {
    const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true;
    s.playbackRate.value = 0.96 + Math.random() * 0.08;
    s.start(0, Math.random() * buf.duration);
    return s;
  }
  const mkGain = (ctx, v = 0) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const mkFilt = (ctx, type, f, q) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q != null) b.Q.value = q; return b; };
  const mkOsc = (ctx, type, f = 100) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.start(); return o; };
  const P = (param, v, t = 0.08) => { if (AU.ctx) param.setTargetAtTime(v, AU.ctx.currentTime, t); };

  /* ---------------- engine families ----------------
   * whine: turbine tone at idle and full (Hz); wg: its gain idle..full (high-bypass fans whine most at idle)
   * roarF/roarG: jet-mixing roar low-pass cutoff and gain; deepG: steady low-frequency body; rasp: mid-band hiss
   * buzz: fan "buzz-saw" (supersonic fan tips) above `on` N1; rum: sub-bass hull rumble
   * up/down: spool rates (per s, slower at low N); start: seconds from starter to idle; size: loudness and reach
   * cock: [gain, cabin low-pass] heard from the cockpit */
  const PROFILES = {
    fighter: { kind: "jet", idle: 0.26, up: 0.95, down: 0.8, start: 4.2, size: 1, partial: 1.53,
      whine: [2500, 7000], wg: [0.05, 0.028], roarF: [300, 2700], roarG: [0.1, 0.6], deepG: [0.03, 0.12], rasp: [900, 3100], raspG: [0.03, 0.2],
      buzz: null, rum: [34, 52], rumG: [0.03, 0.08], abG: 1.0, crk: 0.34, cock: [0.85, 1500] },
    heavyjet: { kind: "jet", idle: 0.24, up: 0.6, down: 0.55, start: 5.5, size: 1.55, partial: 1.47,
      whine: [1700, 4700], wg: [0.035, 0.024], roarF: [200, 1800], roarG: [0.14, 0.72], deepG: [0.06, 0.2], rasp: [700, 2300], raspG: [0.03, 0.18],
      buzz: null, rum: [28, 44], rumG: [0.06, 0.14], abG: 1.0, crk: 0.27, cock: [0.75, 1100] },
    airliner: { kind: "jet", idle: 0.21, up: 0.36, down: 0.42, start: 7.5, size: 1.7, partial: 1.41,
      whine: [3300, 5500], wg: [0.045, 0.02], roarF: [170, 1300], roarG: [0.08, 0.8], deepG: [0.05, 0.25], rasp: [600, 1700], raspG: [0.015, 0.12],
      buzz: { on: 0.72, f: [70, 150], g: 0.11 }, rum: [26, 40], rumG: [0.05, 0.15], abG: 0, crk: 0, cock: [0.42, 800] },
    heavy: { kind: "jet", idle: 0.22, up: 0.32, down: 0.4, start: 7, size: 2, partial: 1.33,
      whine: [1500, 3400], wg: [0.03, 0.02], roarF: [130, 950], roarG: [0.14, 0.92], deepG: [0.1, 0.32], rasp: [500, 1250], raspG: [0.02, 0.14],
      buzz: { on: 0.75, f: [48, 96], g: 0.07 }, rum: [22, 36], rumG: [0.1, 0.25], abG: 0, crk: 0, cock: [0.55, 750] },
    fanmil: { kind: "jet", idle: 0.24, up: 0.6, down: 0.6, start: 5, size: 1.1, partial: 1.47,
      whine: [3800, 6400], wg: [0.07, 0.058], roarF: [220, 1500], roarG: [0.08, 0.52], deepG: [0.03, 0.1], rasp: [800, 2000], raspG: [0.02, 0.12],
      buzz: { on: 0.8, f: [90, 160], g: 0.05 }, rum: [30, 44], rumG: [0.03, 0.08], abG: 0, crk: 0, cock: [0.8, 1300] },
    bizjet: { kind: "jet", idle: 0.24, up: 0.6, down: 0.6, start: 5, size: 0.8, partial: 1.62,
      whine: [4200, 7800], wg: [0.05, 0.04], roarF: [300, 1900], roarG: [0.07, 0.42], deepG: [0.02, 0.07], rasp: [1200, 3200], raspG: [0.03, 0.12],
      buzz: { on: 0.8, f: [120, 210], g: 0.04 }, rum: [36, 50], rumG: [0.02, 0.05], abG: 0, crk: 0, cock: [0.5, 1000] },
    prop: { kind: "prop", idle: 0.18, up: 1.6, down: 1.1, start: 3, size: 0.95, cock: [0.9, 1700] },
    rocket: { kind: "rocket", idle: 0, up: 7, down: 7, start: 0.3, size: 1.25, cock: [0.9, 1600] },
    // turboshaft helicopter: turbine whine + main-rotor blade slap (blades × rotor Hz) + tail-rotor buzz
    heli: { kind: "heli", idle: 0.3, up: 0.7, down: 0.5, start: 6, size: 1.2, whine: [5200, 7400], cock: [0.6, 900] },
    // fan-made starfighter: ion-drive hum and roar (TIE: the twin-ion scream)
    space: { kind: "space", idle: 0.2, up: 2.2, down: 1.6, start: 1.5, size: 1.1, cock: [0.85, 1500] },
    // electric ducted fans: no combustion, a clean motor whine over the fan hiss
    electric: { kind: "electric", idle: 0.15, up: 3, down: 2.5, start: 0.8, size: 0.7, cock: [0.7, 1500] },
    // V-twin motorcycle engine
    motor: { kind: "prop", idle: 0.15, up: 3.2, down: 2.4, start: 1.2, size: 0.75, cyl: 2, rpm: [1300, 9500], noProp: true, cock: [1, 2400] }
  };
  /** Pick the engine family from the aircraft's real powerplant. */
  AU.profileFor = function (spec) {
    const eng = spec.flight.eng;
    const id = spec.cat === "airliner" ? "airliner" : eng === "prop" ? "prop" : eng === "rocket" ? "rocket"
      : spec.id === "a10" ? "fanmil" : spec.cat === "bizjet" ? "bizjet" : spec.cat === "cargo" || eng === "fan" ? "heavy"
      : spec.cat === "bomber" || eng === "ramjet" ? "heavyjet" : "fighter";
    const fam = spec.sound && spec.sound.family && PROFILES[spec.sound.family] ? spec.sound.family : id;
    const p = Object.assign({ id: fam }, PROFILES[fam]);
    if (fam === "prop" && spec.sound.cyl) { p.cyl = spec.sound.cyl; p.rpm = [700, 2700]; }
    if (fam === "heli") { p.blades = spec.sound.blades || 4; p.rotorHz = spec.sound.rotorHz || 5; }
    p.scream = !!(spec.sound && spec.sound.scream);
    p.pitch = Math.pow((spec.sound && spec.sound.pitch) || 1, 0.6);
    p.ab = !!spec.flight.ab;
    return p;
  };
  const profCache = new Map();
  const profOf = (spec) => { let p = profCache.get(spec.id); if (!p) profCache.set(spec.id, (p = AU.profileFor(spec))); return p; };

  /** Spool model: N (0 = stopped, idle..1 = thrust range). Starter runs it up to idle, then it chases the throttle. */
  function spool(st, p, thr, dt, alive) {
    const target = !alive ? 0 : p.kind === "rocket" ? thr : p.idle + (1 - p.idle) * thr;
    if (st.N == null) st.N = target;
    const N0 = st.N;
    let N = N0;
    if (alive && N < p.idle) N = Math.min(Math.max(target, p.idle), N + (dt / p.start) * p.idle * (1 + thr * 1.5));
    else if (target > N) N += (target - N) * (1 - Math.exp(-dt * p.up * (0.35 + N)));
    else N += (target - N) * (1 - Math.exp(-dt * p.down * (alive ? 1 : 0.22)));
    st.lightoff = p.kind !== "rocket" && N0 < p.idle * 0.45 && N >= p.idle * 0.45;
    st.N = N;
    return N;
  }
  /** Two-spool lag: the core (N2, heard as the turbine whine) answers the throttle first; the big fan / exhaust
   *  flow (N1, heard as the roar) follows a beat later, so a slam to full power is "whine rises, then the roar
   *  arrives", and a chop is the roar falling away under a still-spinning core. */
  function fanLag(st, p, N, dt) {
    if (st.N1 == null || p.kind !== "jet") { st.N1 = N; return N; }
    const k = N > st.N1 ? p.up * 1.9 : p.down * 1.5;
    st.N1 += (N - st.N1) * (1 - Math.exp(-dt * k));
    return st.N1;
  }

  /* ---------------- engine voice: every layer exists once, the family sets the mix ---------------- */
  class EngineVoice {
    constructor(ctx, bus) {
      this.ctx = ctx;
      const B = buffers(ctx);
      this.out = mkGain(ctx, 0);
      this.air = mkFilt(ctx, "lowpass", 18000, 0.5); // distance air absorption
      this.pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      this.out.connect(this.air);
      if (this.pan) this.air.connect(this.pan).connect(bus); else this.air.connect(bus);
      // ground reflection: the same sound arriving a few ms later off the ground. Direct + reflected paths
      // interfere into a comb filter that sweeps as the geometry changes: the "phasing" swoosh of a low pass.
      this.refD = ctx.createDelay(0.15); this.refD.delayTime.value = 0.01;
      this.refG = mkGain(ctx, 0);
      this.air.connect(this.refD).connect(this.refG).connect(this.pan || bus);
      const layer = (buf, type, f, q) => { const fl = mkFilt(ctx, type, f, q), g = mkGain(ctx); loop(ctx, buf).connect(fl).connect(g).connect(this.out); return { f: fl, g }; };
      this.roar = layer(B.brown, "lowpass", 400, 0.7);
      this.deep = layer(B.pink, "lowpass", 190, 0.6);
      this.rasp = layer(B.white, "bandpass", 1500, 0.9);
      this.abr = layer(B.brown, "lowpass", 600, 0.6);
      this.crk = layer(B.crackle, "highpass", 1200, 0.7);
      // turbine whine: two partials with a slow wander so it never reads as a test tone
      this.wg = mkGain(ctx); this.wg.connect(this.out);
      this.w1 = mkOsc(ctx, "sine", 2000); this.w2 = mkOsc(ctx, "sine", 3000);
      const w2g = mkGain(ctx, 0.42); this.w1.connect(this.wg); this.w2.connect(w2g).connect(this.wg);
      this.wob = mkOsc(ctx, "sine", 0.31 + Math.random() * 0.3); this.wobG = mkGain(ctx, 7);
      this.wob.connect(this.wobG); this.wobG.connect(this.w1.detune); this.wobG.connect(this.w2.detune);
      // the blade-pass tone is never a pure sine: a narrow band of turbulent noise rides on it (the "hiss-whine")
      this.wn = layer(B.white, "bandpass", 3000, 18);
      // fan buzz-saw: two slightly detuned saws through a band-pass
      this.bz1 = mkOsc(ctx, "sawtooth", 100); this.bz2 = mkOsc(ctx, "sawtooth", 100.7);
      this.bzF = mkFilt(ctx, "bandpass", 700, 1.3); this.bzG = mkGain(ctx);
      this.bz1.connect(this.bzF); this.bz2.connect(this.bzF); this.bzF.connect(this.bzG).connect(this.out);
      // hull rumble / piston firing note (soft-clipped so the prop note has bite)
      this.rum = mkOsc(ctx, "triangle", 40);
      const sh = ctx.createWaveShaper(), curve = new Float32Array(512);
      for (let i = 0; i < 512; i++) { const x = i / 256 - 1; curve[i] = Math.tanh(x * 2.4); }
      sh.curve = curve;
      this.rumF = mkFilt(ctx, "lowpass", 140, 0.8); this.rumG = mkGain(ctx);
      this.rum.connect(sh).connect(this.rumF).connect(this.rumG).connect(this.out);
      // propeller blade-pass thrum
      this.pb = mkOsc(ctx, "sawtooth", 60); this.pbF = mkFilt(ctx, "lowpass", 320, 1.1); this.pbG = mkGain(ctx);
      this.pb.connect(this.pbF).connect(this.pbG).connect(this.out);
      this.st = { N: null }; this.abLast = 0; this.prof = null; this.thrLast = 0;
    }
    /** s: {N, ab, thr, gain, air, front (0 tail-on .. 1 nose-on), pan, dop, interior} */
    apply(p, s) {
      const t = this.ctx.currentTime, T = (param, v, tc = 0.06) => param.setTargetAtTime(Math.min(v, 20000), t, tc); // Doppler on a fast fly-by can push a whine past the audio band
      const N = s.N, d = s.dop, fr = s.front, rear = 1 - fr;
      T(this.out.gain, s.gain, 0.09);
      if (this.lastQ !== p.scream) { this.lastQ = p.scream; this.rasp.f.Q.setTargetAtTime(p.scream ? 6 : 0.9, t, 0.2); }
      T(this.air.frequency, s.air, 0.12);
      if (this.pan) T(this.pan.pan, s.pan, 0.08);
      T(this.refG.gain, s.refl || 0, 0.1);
      if (s.refl) this.refD.delayTime.setTargetAtTime(RJ.clamp(s.rdel || 0, 0.0002, 0.14), t, 0.05);
      const zero = (...gs) => gs.forEach((g) => T(g.gain, 0, 0.1));
      if (p.kind === "prop") {
        // V12 piston: firing note = rpm/10 (1100 rpm idle → 3000 rpm), 4-blade prop at 0.42 reduction
        const n = RJ.clamp((N - p.idle) / (1 - p.idle), 0, 1), lit = RJ.clamp(N / p.idle, 0, 1);
        const R = p.rpm || [1100, 3000], cyl = p.cyl || 12;
        const rpm = N < p.idle ? R[0] * lit : lerp(R[0], R[1], n);
        const fire = (rpm * cyl / 120) * d, blade = p.noProp ? 0 : (rpm * (cyl > 6 ? 0.42 * 4 : 2) / 60) * d;
        if (this.rum.type !== "square") this.rum.type = "square";
        T(this.rum.frequency, Math.max(8, fire)); T(this.rumF.frequency, Math.max(120, fire * 3.2)); T(this.rumG.gain, lit * (0.13 + n * 0.1));
        T(this.pb.frequency, Math.max(4, blade)); T(this.pbF.frequency, 180 + n * 260); T(this.pbG.gain, p.noProp ? 0 : lit * (0.12 + n * 0.16) * (0.6 + fr * 0.6));
        T(this.roar.f.frequency, (320 + n * 700) * d); T(this.roar.g.gain, lit * (0.12 + n * 0.3) * (0.7 + rear * 0.5));
        T(this.deep.g.gain, lit * (0.05 + n * 0.08));
        T(this.rasp.f.frequency, 1400 * d); T(this.rasp.g.gain, lit * 0.02);
        // exhaust pops when the throttle comes back (overrun)
        const pop = RJ.clamp((this.thrLast - s.thr) * 6, 0, 1);
        this.popT = Math.max((this.popT || 0) * 0.96, pop);
        T(this.crk.f.frequency, 700); T(this.crk.g.gain, lit * (0.03 + this.popT * 0.4 + (1 - n) * 0.05));
        T(this.wobG.gain, 18);
        zero(this.wg, this.bzG, this.abr.g, this.wn.g);
        return;
      }
      if (this.rum.type !== "triangle") this.rum.type = "triangle";
      if (p.kind === "heli" || p.kind === "space" || p.kind === "electric") {
        const lit = RJ.clamp(N / p.idle, 0, 1), n = RJ.clamp((N - p.idle) / (1 - p.idle), 0, 1);
        if (p.kind === "space") { T(this.abr.f.frequency, (300 + s.ab * 900) * d, 0.1); T(this.abr.g.gain, s.ab * 0.85 * (0.7 + rear * 0.6), 0.1); T(this.crk.f.frequency, 1500); T(this.crk.g.gain, s.ab * 0.22, 0.1); }
        else zero(this.abr.g, this.crk.g);
        zero(this.wn.g);
        if (p.kind === "heli") {
          // blade slap: a low saw at blade-pass frequency, heavier with collective; turbine whine on top
          const bp = p.blades * p.rotorHz * lit * d;
          T(this.pb.frequency, Math.max(2, bp)); T(this.pbF.frequency, 140 + n * 160); T(this.pbG.gain, lit * (0.22 + n * 0.3) * (0.7 + fr * 0.5));
          T(this.w1.frequency, lerp(p.whine[0] * 0.3, p.whine[0], lit) * d); T(this.w2.frequency, p.whine[1] * lit * d);
          T(this.wg.gain, lit * 0.03 * (s.interior ? 0.5 : 1)); T(this.wobG.gain, 5);
          const tr = bp * 5.2; // tail rotor buzz
          T(this.bz1.frequency, Math.max(4, tr)); T(this.bz2.frequency, Math.max(4, tr * 1.01)); T(this.bzF.frequency, Math.max(60, tr * 4)); T(this.bzG.gain, lit * 0.04 * (0.4 + rear));
          T(this.roar.f.frequency, (240 + n * 500) * d); T(this.roar.g.gain, lit * (0.12 + n * 0.28)); // downwash
          T(this.deep.f.frequency, 160 * d); T(this.deep.g.gain, lit * (0.06 + n * 0.1));
          T(this.rasp.f.frequency, 1800 * d); T(this.rasp.g.gain, lit * 0.03);
          T(this.rum.frequency, Math.max(4, bp * 0.5)); T(this.rumF.frequency, 90); T(this.rumG.gain, lit * 0.08 * (s.interior ? 1.6 : 1));
          return;
        }
        T(this.pbG.gain, 0, 0.1);
        if (p.kind === "electric") {
          T(this.w1.frequency, (900 + n * 3400) * p.pitch * d); T(this.w2.frequency, (900 + n * 3400) * p.pitch * 1.5 * d);
          T(this.wg.gain, lit * (0.035 + n * 0.05)); T(this.wobG.gain, 3);
          T(this.roar.f.frequency, (400 + n * 1600) * d); T(this.roar.g.gain, lit * (0.04 + n * 0.3));
          T(this.rasp.f.frequency, (1500 + n * 2500) * d); T(this.rasp.g.gain, lit * n * 0.1);
          T(this.deep.g.gain, lit * 0.03); zero(this.bzG, this.rumG);
          return;
        }
        // space drive: a pitched hum chord, plus the scream for TIE-style craft
        const hum = (55 + n * 70) * p.pitch * d;
        T(this.rum.frequency, hum); T(this.rumF.frequency, 260 + n * 400); T(this.rumG.gain, lit * (0.1 + n * 0.08));
        T(this.bz1.frequency, hum * 2); T(this.bz2.frequency, hum * 2.013); T(this.bzF.frequency, hum * 8); T(this.bzG.gain, lit * (0.03 + n * 0.05));
        T(this.roar.f.frequency, (500 + n * 2200) * d); T(this.roar.g.gain, lit * (0.08 + n * 0.5) * (0.7 + rear * 0.6));
        T(this.deep.f.frequency, 190 * d); T(this.deep.g.gain, lit * (0.05 + n * 0.12));
        if (p.scream) {
          T(this.rasp.f.frequency, (1100 + n * 900) * d); T(this.rasp.g.gain, lit * (0.15 + n * 0.45));
          T(this.w1.frequency, (620 + n * 420) * d); T(this.w2.frequency, (620 + n * 420) * 1.06 * d); T(this.wg.gain, lit * (0.04 + n * 0.06)); T(this.wobG.gain, 40);
        } else {
          T(this.rasp.f.frequency, (1400 + n * 1500) * d); T(this.rasp.g.gain, lit * n * 0.12);
          T(this.w1.frequency, (1800 + n * 2600) * p.pitch * d); T(this.w2.frequency, (1800 + n * 2600) * p.pitch * 1.5 * d); T(this.wg.gain, lit * 0.025); T(this.wobG.gain, 7);
        }
        return;
      }
      if (p.kind === "rocket") {
        const on = RJ.clamp(N, 0, 1);
        T(this.roar.f.frequency, (1800 + on * 3600) * d); T(this.roar.g.gain, on * 1.05);
        T(this.rasp.f.frequency, 3000 * d); T(this.rasp.g.gain, on * 0.32);
        T(this.rum.frequency, 30 * d); T(this.rumF.frequency, 120); T(this.rumG.gain, on * 0.22);
        T(this.abr.f.frequency, 900 * d); T(this.abr.g.gain, on * 0.5);
        T(this.crk.f.frequency, 1800); T(this.crk.g.gain, on * 0.3);
        T(this.deep.g.gain, on * 0.2);
        zero(this.wg, this.bzG, this.pbG, this.wn.g);
        return;
      }
      // N (core) drives the turbine whine; N1 (fan / exhaust flow, lagging a beat behind) drives the roar
      const idle = p.idle, n = RJ.clamp((N - idle) / (1 - idle), 0, 1), lit = RJ.clamp(N / idle, 0, 1);
      const N1 = s.N1 != null ? s.N1 : N, n1 = RJ.clamp((N1 - idle) / (1 - idle), 0, 1), lit1 = RJ.clamp(N1 / idle, 0, 1), ln = Math.pow(n1, 0.8);
      // directivity: jet-mixing roar peaks ~40° off the tail (aft arc), the whine radiates from the inlet
      const aft = s.aft != null ? s.aft : 0.7 + rear * 0.6;
      // starter whine climbs to idle, then the turbine tone tracks N2
      const wf = (N < idle ? p.whine[0] * (0.12 + 0.88 * lit) : lerp(p.whine[0], p.whine[1], n)) * p.pitch * d;
      T(this.w1.frequency, wf); T(this.w2.frequency, wf * p.partial);
      const wgain = lerp(p.wg[0], p.wg[1], n) * Math.min(1, N / 0.06) * (0.45 + fr * 1.05) * (s.interior ? 0.6 : 1);
      T(this.wg.gain, wgain);
      T(this.wn.f.frequency, wf * 1.04); T(this.wn.g.gain, wgain * (0.5 + n * 0.6));
      T(this.wobG.gain, 7);
      T(this.roar.f.frequency, lerp(p.roarF[0], p.roarF[1], ln) * d);
      T(this.roar.g.gain, lerp(p.roarG[0], p.roarG[1], Math.pow(n1, 1.2)) * lit1 * lit1 * aft);
      T(this.deep.f.frequency, 190 * d); T(this.deep.g.gain, lerp(p.deepG[0], p.deepG[1], n1) * lit1 * (0.8 + rear * 0.4));
      T(this.rasp.f.frequency, lerp(p.rasp[0], p.rasp[1], ln) * d);
      T(this.rasp.g.gain, lerp(p.raspG[0], p.raspG[1], n1) * lit1 * (0.35 + aft * 0.55));
      if (p.buzz) {
        const bf = lerp(p.buzz.f[0], p.buzz.f[1], n1) * p.pitch * d;
        T(this.bz1.frequency, bf); T(this.bz2.frequency, bf * 1.007); T(this.bzF.frequency, bf * 6);
        T(this.bzG.gain, RJ.smooth(p.buzz.on, 1, N1) * p.buzz.g * (0.45 + fr * 1.0));
      } else T(this.bzG.gain, 0, 0.1);
      const ab = s.ab;
      T(this.rum.frequency, lerp(p.rum[0], p.rum[1], n1) * d); T(this.rumF.frequency, 140);
      T(this.rumG.gain, (lerp(p.rumG[0], p.rumG[1], n1) * lit1 + ab * p.abG * 0.07) * (s.interior ? 1.5 : 1));
      // reheat: a deep, unsteady roar that tears and flutters (random amplitude jitter at ~30 Hz writes) plus the
      // shock "crackle" that low-bypass military engines also make at full dry power, heard mostly from behind
      this.jit = lerp(this.jit || 1, 0.8 + Math.random() * 0.4, 0.6);
      T(this.abr.f.frequency, (260 + ab * 950) * d, 0.12); T(this.abr.g.gain, ab * p.abG * aft * this.jit, 0.05);
      const mil = p.crk ? RJ.smooth(0.82, 1, n1) * 0.3 : 0;
      T(this.crk.f.frequency, 1300); T(this.crk.g.gain, (ab + mil) * p.crk * (0.25 + aft * 0.7) * (0.85 + (this.jit - 1) * 1.2), 0.06);
      T(this.pbG.gain, 0, 0.1);
    }
    silence() { this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12); }
    stop() { try { this.silence(); const o = this.out; setTimeout(() => { try { o.disconnect(); } catch (e) { /* gone */ } }, 600); } catch (e) { /* closed */ } }
  }
  AU.EngineVoice = EngineVoice; // exposed for offline renders and tests

  /* ---------------- buses ---------------- */
  /** Called on every tap, click and key press until sound is running: browsers only start audio from a user
   *  gesture, and a context created or interrupted outside one stays "suspended" (silent) until resumed. On iPhone
   *  and iPad, Web Audio also follows the ring/silent switch; playing a silent media element (and asking for the
   *  "playback" audio session) routes the game through the media channel so it plays with the switch on silent. */
  AU.unlock = function () {
    if (!AU.ctx) return;
    if (AU.ctx.state !== "running") AU.ctx.resume().catch(() => {});
    try { if (navigator.audioSession && navigator.audioSession.type !== "playback") navigator.audioSession.type = "playback"; } catch (e) { /* not supported */ }
    if (!AU._silent) {
      try {
        // 0.1 s of silence as an 8 kHz, 8-bit mono WAV
        const n = 800, b = new Uint8Array(44 + n), v = new DataView(b.buffer), w = (o, s) => { for (let i = 0; i < s.length; i++) b[o + i] = s.charCodeAt(i); };
        w(0, "RIFF"); v.setUint32(4, 36 + n, true); w(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, "data"); v.setUint32(40, n, true); b.fill(128, 44);
        const el = new Audio(URL.createObjectURL(new Blob([b], { type: "audio/wav" })));
        el.loop = true; el.volume = 0.01; el.setAttribute("playsinline", "");
        const p = el.play(); if (p && p.catch) p.catch(() => { AU._silent = null; });
        AU._silent = el;
      } catch (e) { /* media element unavailable */ }
    }
  };
  AU.init = function () {
    if (AU.ctx) { AU.unlock(); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      AU.ctx = ctx;
      const B = buffers(ctx);
      AU.white = B.white; AU.brown = B.brown;
      // master → brick-wall limiter → speakers: nothing can clip, however much is going on
      AU.limiter = ctx.createDynamicsCompressor();
      AU.limiter.threshold.value = -2; AU.limiter.knee.value = 0; AU.limiter.ratio.value = 20; AU.limiter.attack.value = 0.002; AU.limiter.release.value = 0.12;
      AU.limiter.connect(ctx.destination);
      AU.master = mkGain(ctx, 1); AU.master.connect(AU.limiter);
      AU.comp = ctx.createDynamicsCompressor(); AU.comp.threshold.value = -14; AU.comp.ratio.value = 4;
      // everything mixed through the compressor (engines, weapons, ambience) dips a little under speech
      AU.mixDuck = mkGain(ctx, 1); AU.comp.connect(AU.mixDuck).connect(AU.master);
      AU.cabin = mkFilt(ctx, "lowpass", 18000, 0.6);
      AU.duckG = mkGain(ctx, 1);
      AU.engBus = mkGain(ctx, 1); AU.engBus.connect(AU.cabin).connect(AU.duckG).connect(AU.comp);
      AU.otherBus = mkGain(ctx, 1); AU.otherBus.connect(AU.duckG);
      AU.envBus = mkGain(ctx, 1); AU.envBus.connect(AU.comp);
      AU.sfxBus = mkGain(ctx, 1); AU.sfxBus.connect(AU.comp);
      AU.uiBus = mkGain(ctx, 1); AU.uiBus.connect(AU.master);
      AU.voiceBus = mkGain(ctx, 1); AU.voiceBus.connect(AU.master);
      // menu score and Beast Hunt themes: their own bus (the music slider sets each source), ducked deepest under speech
      AU.musicBus = mkGain(ctx, 1); AU.musicBus.connect(AU.master);
      buildEnvironment(ctx, B);
      // gun voice: noise amplitude-modulated at the fire rate
      const gn = loop(ctx, B.white), gf = mkFilt(ctx, "bandpass", 900, 0.7);
      AU.gunAM = mkGain(ctx, 0.5);
      AU.gunOsc = mkOsc(ctx, "square", 100);
      const amDepth = mkGain(ctx, 0.5); AU.gunOsc.connect(amDepth).connect(AU.gunAM.gain);
      AU.gunGain = mkGain(ctx); AU.gunF = gf;
      AU.gunSaw = mkOsc(ctx, "sawtooth", 100);
      const sawG = mkGain(ctx, 0.25); AU.gunSaw.connect(sawG).connect(AU.gunAM);
      gn.connect(gf).connect(AU.gunAM).connect(AU.gunGain).connect(AU.sfxBus);
      // tone voices for lock / warning beeps
      AU.toneOsc = mkOsc(ctx, "sine", 1000); AU.toneGain = mkGain(ctx); AU.toneOsc.connect(AU.toneGain).connect(AU.uiBus);
      AU.warnOsc = mkOsc(ctx, "square", 1100);
      const wlp = mkFilt(ctx, "lowpass", 2500);
      AU.warnGain = mkGain(ctx); AU.warnOsc.connect(wlp).connect(AU.warnGain).connect(AU.uiBus);
      AU.voices = [];
      AU.pool = [0, 1, 2].map(() => ({ v: new EngineVoice(ctx, AU.otherBus), ac: null }));
      AU.applyVolumes();
      RJ.on("settings", AU.applyVolumes);
      RJ.on("thunder", (d) => setTimeout(() => AU.thunder(d.dist), d.delay * 1000));
    } catch (e) { console.warn("Audio unavailable", e); AU.ctx = null; }
  };

  /** Wind (two bands), ground roll, cabin and cockpit ambience, stall / overspeed warnings. */
  function buildEnvironment(ctx, B) {
    const E = (AU.env = {});
    const L = (buf, type, f, q, bus = AU.envBus) => { const fl = mkFilt(ctx, type, f, q), g = mkGain(ctx); loop(ctx, buf).connect(fl).connect(g).connect(bus); return { f: fl, g }; };
    E.windLo = L(B.brown, "lowpass", 180, 0.7);
    E.windHi = L(B.white, "bandpass", 900, 0.55);
    E.whistle = L(B.white, "bandpass", 2600, 7);
    E.roll = L(B.brown, "lowpass", 110, 0.8);
    E.cabin = L(B.pink, "lowpass", 360, 0.7);
    E.fans = L(B.white, "bandpass", 3600, 3.5);
    E.hum = mkOsc(ctx, "sine", 400); E.humG = mkGain(ctx); E.hum.connect(E.humG).connect(AU.envBus);
    E.vib = mkOsc(ctx, "sine", 24); E.vibG = mkGain(ctx); E.vib.connect(E.vibG).connect(AU.envBus);
    // stick shaker / overspeed clacker: noise gated by a square LFO
    const shN = loop(ctx, B.brown), shF = mkFilt(ctx, "bandpass", 180, 1.2), shAM = mkGain(ctx, 0);
    E.shLfo = mkOsc(ctx, "square", 17); const shDepth = mkGain(ctx, 0.5); E.shLfo.connect(shDepth).connect(shAM.gain);
    E.shF = shF; E.shG = mkGain(ctx); shN.connect(shF).connect(shAM).connect(E.shG).connect(AU.uiBus);
    E.gust = 1; E.gustT = 0;
  }

  AU.applyVolumes = function () {
    if (!AU.ctx) return;
    const s = RJ.settings;
    P(AU.master.gain, s.muted ? 0 : s.master, 0.05);
    P(AU.engBus.gain, s.engineVol, 0.05);
    P(AU.otherBus.gain, s.engineVol, 0.05);
    P(AU.envBus.gain, s.envVol != null ? s.envVol : 0.7, 0.05);
    P(AU.sfxBus.gain, s.sfxVol, 0.05);
    P(AU.uiBus.gain, s.sfxVol * 0.6, 0.05);
    P(AU.voiceBus.gain, s.voiceVol != null ? s.voiceVol : 0.9, 0.05);
  };

  AU.setPlayerEngine = function (spec) {
    if (!AU.ctx) return;
    if (AU.engine) AU.engine.stop();
    AU.engine = new EngineVoice(AU.ctx, AU.engBus);
    AU.engine.prof = profOf(spec);
    AU.engine.fresh = true;
    AU._camP = null; AU._camV = null; // the camera teleports to the new flight: don't hear that as speed
    for (const s of AU.pool) { s.ac = null; s.v.silence(); }
    const g = spec.gun;
    if (g) { AU.gunOsc.frequency.value = g.rate; AU.gunSaw.frequency.value = g.brrt ? 65 : g.rate; AU.gunF.frequency.value = g.brrt ? 450 : spec.id === "p51" ? 700 : 1100; }
  };
  AU.stopEngines = function () {
    if (AU.cancelGreeting) AU.cancelGreeting();
    if (AU.engine) { AU.engine.stop(); AU.engine = null; }
    if (AU.pool) for (const s of AU.pool) { s.ac = null; s.v.silence(); }
    if (AU.mv) for (const v of AU.mv) { P(v.g.gain, 0, 0.1); P(v.rg.gain, 0, 0.1); v.m = null; }
    AU.setGun(false); AU.tone(null); AU.warn(null);
    const E = AU.env;
    if (E) for (const k of ["windLo", "windHi", "whistle", "roll", "cabin", "fans"]) P(E[k].g.gain, 0, 0.15);
    if (E) { P(E.humG.gain, 0); P(E.vibG.gain, 0); P(E.shG.gain, 0); }
    if (AU.buffetGain) P(AU.buffetGain.gain, 0);
  };

  /* ---------------- listener geometry ---------------- */
  const _v = new THREE.Vector3(), _r = new THREE.Vector3(), _f = new THREE.Vector3(), _e = new THREE.Vector3(), _ev = new THREE.Vector3();
  const _P = new THREE.Vector3(), _V = new THREE.Vector3(), _zero = new THREE.Vector3();
  /** What the listener hears from a source at `pos` (oriented by `q`): level, air absorption, pan, directivity
   *  (front: 0 tail-on .. 1 nose-on; aft: the jet-noise lobe ~40° off the tail) and the ground reflection.
   *  Leaves `_v` holding the unit vector source → listener. */
  function hearAt(pos, q, cam, p, out) {
    _v.subVectors(cam.position, pos);
    const d = Math.max(1, _v.length());
    _v.divideScalar(d);
    _f.set(0, 0, -1).applyQuaternion(q);
    const c = RJ.clamp(_f.dot(_v), -1, 1);
    out.front = (c + 1) / 2;
    const lobe = (Math.acos(c) - 2.44) / 0.5;
    out.aft = 0.6 + 0.4 * (1 - out.front) + 0.45 * Math.exp(-lobe * lobe);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
    out.pan = RJ.clamp(-_v.dot(_r), -0.85, 0.85);
    const ref = 45 * p.size;
    out.gain = 0.9 * p.size * ref / (ref + d);
    // air absorbs the highs first: far aircraft become a deep, distant rumble
    out.air = RJ.clamp(19000 / (1 + d / (420 * p.size)), 260, 18000);
    out.d = d;
    reflection(pos, cam.position, out);
    return out;
  }
  /** Ground reflection: path difference between the direct sound and its mirror image under the ground. While
   *  it is short the two interfere (a comb filter that sweeps as the jet moves: the classic flanging roar of a
   *  low fly-by); once it is long the terrain scatters it and it is dropped. */
  function reflection(src, lis, out) {
    let g = 0;
    try { g = RJ.world && RJ.world.ground ? RJ.world.ground((src.x + lis.x) / 2, (src.z + lis.z) / 2) : 0; } catch (e) { g = 0; }
    if (!(g > -1e5 && g < 1e5)) g = 0;
    const hs = Math.max(0.5, src.y - g), hl = Math.max(0.5, lis.y - g);
    const dx = src.x - lis.x, dz = src.z - lis.z, D2 = dx * dx + dz * dz;
    const r1 = Math.sqrt(D2 + (hs - hl) * (hs - hl)), r2 = Math.sqrt(D2 + (hs + hl) * (hs + hl));
    const tau = (r2 - r1) / 340;
    out.refl = 0.6 * (r1 / Math.max(r2, 1)) * (1 - RJ.smooth(0.025, 0.07, tau));
    out.rdel = tau;
  }

  /* ---------------- sound takes time to arrive ----------------
   * Each audible aircraft keeps ~24 s of position / velocity / spool history (30 Hz). The listener hears what a jet
   * was doing at the emission time t_e where |listener(now) − pos(t_e)| = c·(now − t_e): a distant jet's sound
   * trails behind it, the roar swells after it has passed, and a jet faster than sound arrives in silence. */
  const HN = 720, HK = ["x", "y", "z", "vx", "vy", "vz", "N", "N1", "ab"];
  function track(o, now, N, N1, ab) {
    let h = o._ah;
    if (!h) {
      const F = () => new Float32Array(HN);
      h = o._ah = { t: new Float64Array(HN), x: F(), y: F(), z: F(), vx: F(), vy: F(), vz: F(), N: F(), N1: F(), ab: F(), i: -1, c: 0 };
    }
    const P = o.pos, V = o.vel;
    if (h.c) {
      const j = h.i, dx = P.x - h.x[j], dy = P.y - h.y[j], dz = P.z - h.z[j], age = now - h.t[j];
      if (age < 0 || age > 0.5 || dx * dx + dy * dy + dz * dz > 4e6) h.c = 0; // teleport, respawn, replay scrub, or a gap
      else if (age < 1 / 45) return; // already sampled this tick
    }
    const i = (h.i = (h.i + 1) % HN);
    h.t[i] = now; h.x[i] = P.x; h.y[i] = P.y; h.z[i] = P.z;
    h.vx[i] = V ? V.x : 0; h.vy[i] = V ? V.y : 0; h.vz[i] = V ? V.z : 0;
    h.N[i] = N; h.N1[i] = N1; h.ab[i] = ab;
    h.c = Math.min(HN, h.c + 1);
  }
  /** Search back from the newest sample for the first one whose sound has reached L; interpolate the crossing. */
  function retarded(h, L, now, c, out) {
    let pj = -1, pf = 0;
    for (let k = 0; k < h.c; k++) {
      const j = (h.i - k + HN) % HN;
      const dx = L.x - h.x[j], dy = L.y - h.y[j], dz = L.z - h.z[j];
      const f = c * (now - h.t[j]) - Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (f >= 0) {
        // between the newer sample pj (not yet heard, f < 0) and this older one j (already heard)
        const b = pj < 0 ? j : pj, a = pj < 0 ? 0 : -pf / (f - pf);
        for (const key of HK) out[key] = lerp(h[key][b], h[key][j], a);
        out.age = now - lerp(h.t[b], h.t[j], a);
        return true;
      }
      pj = j; pf = f;
    }
    return false;
  }
  const _rs = {};
  /** Everything a voice needs for one aircraft as heard from the camera, with propagation delay and Doppler. */
  function listen(o, po, N, N1, ab, cam, camV, out) {
    const c = RJ.soundSpeed ? RJ.soundSpeed(o.pos.y) : 340;
    const dNow = o.pos.distanceTo(cam.position);
    // close to the camera (chase views) the lag is a few ms: hear the jet as it is now
    const w = RJ.smooth(60, 150, dNow), h = o._ah;
    _P.copy(o.pos); if (o.vel) _V.copy(o.vel); else _V.set(0, 0, 0);
    out.N = N; out.N1 = N1; out.ab = ab; out.lag = 0;
    let mute = 0;
    if (w > 0 && h && h.c > 2) {
      if (retarded(h, cam.position, h.t[h.i], c, _rs)) {
        _P.lerp(_e.set(_rs.x, _rs.y, _rs.z), w); _V.lerp(_ev.set(_rs.vx, _rs.vy, _rs.vz), w);
        if (w > 0.5) { out.N = _rs.N; out.N1 = _rs.N1; out.ab = _rs.ab; }
        out.lag = _rs.age * w;
      } else {
        // nothing it has emitted has reached us yet: only possible for a jet closing faster than sound
        _e.subVectors(cam.position, o.pos).normalize();
        if (_V.dot(_e) > c * 0.97) mute = w;
      }
    }
    hearAt(_P, o.q || o.mesh.quaternion, cam, po, out);
    // Doppler: f' = f (c + v_listener→source) / (c − v_source→listener)
    const vs = _V.dot(_v), vl = -camV.dot(_v);
    out.dopT = RJ.clamp((c + vl) / Math.max(40, c - vs), 0.55, 1.9);
    out.gain *= 1 - mute;
    out.mute = mute;
    out.relV = _ev.subVectors(_V, camV).length();
    return out;
  }
  /** Close pass: as the distance stops shrinking, the air the jet just tore through rushes past the camera. */
  function passCheck(st, h, po) {
    if (st.pd != null && h.d > st.pd + 0.3 && st.pd < 140 * po.size && !st.fly && h.relV > 70 && h.gain > 0.01) { st.fly = true; AU.jetFlyby(st.pd, h.pan, h.relV, po.size); }
    if (h.d > 400 * po.size) st.fly = false;
    st.pd = h.d;
  }
  const _h = {};

  /** Per-frame: player engine (startup, spool, afterburner), up to three other aircraft with propagation delay,
   *  Doppler and ground reflection, then wind and environment. */
  AU.update = function (pl, cam, inCockpit, others) {
    if (!AU.ctx || !AU.engine || !pl) return;
    AU._inPit = inCockpit;
    const now = performance.now() / 1000; // game clock: keeps spooling right even if the audio device is slow to start
    const dt = RJ.clamp(now - (AU._t || now), 0, 0.1); AU._t = now;
    // listener velocity (the camera may ride the jet, orbit it, or stand still for a fly-by). A camera cut is not
    // speed: keep the previous estimate rather than hearing a Mach 10 lurch.
    if (AU._camP && dt > 0) {
      const cv = _v.subVectors(cam.position, AU._camP).divideScalar(Math.max(dt, 1e-3));
      AU._camV = AU._camV || new THREE.Vector3();
      if (cv.length() < 1400) AU._camV.lerp(cv, RJ.clamp(dt * 8, 0, 1));
    }
    AU._camP = (AU._camP || new THREE.Vector3()).copy(cam.position);
    const camV = AU._camV || _zero;
    const E = AU.engine, p = E.prof;
    if (E.fresh) { E.fresh = false; E.st.N = pl.state === "ground" && pl.speed < 2 ? 0 : null; E.st.N1 = null; E.dop = 1; }
    const thr = pl.alive ? RJ.clamp(pl.throttle, 0, 1) : 0;
    let N = spool(E.st, p, thr, dt, pl.alive);
    if (pl.alive && pl.spool != null && p.kind !== "rocket" && E.st.N >= p.idle * 0.98) N = E.st.N = p.idle + (1 - p.idle) * pl.spool;
    const N1 = fanLag(E.st, p, N, dt);
    if (E.st.lightoff) AU.lightOff(p, inCockpit);
    const ab = pl.alive && p.ab ? pl.abLevel : 0;
    if (ab > 0.25 && E.abLast <= 0.25) {
      const dd = pl.pos ? pl.pos.distanceTo(cam.position) : 0;
      if (inCockpit || dd < 70) AU.abLight(inCockpit);
      else AU.abLight(false, dd, panOf(pl.pos, cam), Math.min(3, dd / 340)); // a camera out on the airfield hears it late
    }
    E.abLast = ab;
    // parameter writes at ~30 Hz: smooth, and light on the audio thread
    AU._acc = (AU._acc || 0) + dt;
    const write = AU._acc >= 1 / 30;
    if (write) AU._acc = 0;
    if (write && pl.pos) track(pl, now, N, N1, ab);
    if (write) {
      let s;
      if (inCockpit || !pl.pos) s = { gain: p.cock[0], air: 18000, front: 0.5, aft: 1, pan: 0, refl: 0, N, N1, ab, dop: 1 };
      else {
        listen(pl, p, N, N1, ab, cam, camV, _h);
        E.dop = lerp(E.dop || 1, _h.dopT, 0.5);
        s = { gain: _h.gain, air: _h.air, front: _h.front, aft: _h.aft, pan: _h.pan, refl: _h.refl, rdel: _h.rdel, N: _h.N, N1: _h.N1, ab: _h.ab, dop: E.dop, d: _h.d, lag: _h.lag };
        passCheck(E.st, _h, p);
      }
      if (pl.spec.flight.glider) s.gain = 0; // no engine: only the wind
      E.apply(p, Object.assign(s, { thr, interior: inCockpit }));
      E.thrLast = thr;
      E.dbg = s;
      P(AU.cabin.frequency, inCockpit ? p.cock[1] : 18000, 0.15);
    }
    // other aircraft: every one in earshot keeps spooling and leaves a sound trail; the three loudest get a voice
    // (assignments stick to avoid swapping mid-pass)
    const cand = [];
    for (const o of others || []) {
      if (o === pl || !o.spec || o.state === "dead" || !o.pos) continue;
      const po = profOf(o.spec), d = o.pos.distanceTo(cam.position);
      if (d > 7000 * po.size) continue;
      const st = o._aud || (o._aud = { N: null, N1: null, dop: 1 });
      const n = spool(st, po, o.alive ? RJ.clamp(o.throttle || 0, 0, 1) : 0, dt, o.alive);
      const n1 = fanLag(st, po, n, dt);
      if (write) track(o, now, n, n1, o.alive && po.ab ? o.abLevel || 0 : 0);
      cand.push({ o, po, score: po.size / (d + 80) });
    }
    cand.sort((a, b) => b.score - a.score);
    const top = cand.slice(0, 3);
    const want = new Set(top.map((c) => c.o));
    for (const slot of AU.pool) if (slot.ac && !want.has(slot.ac)) { slot.ac = null; slot.v.silence(); }
    for (const c of top) {
      if (AU.pool.some((s) => s.ac === c.o)) continue;
      const free = AU.pool.find((s) => !s.ac);
      if (free) free.ac = c.o;
    }
    if (write) for (const slot of AU.pool) {
      const o = slot.ac;
      if (!o || !o._aud) continue;
      const po = profOf(o.spec), st = o._aud;
      listen(o, po, st.N, st.N1, o.alive && po.ab ? o.abLevel || 0 : 0, cam, camV, _h);
      st.dop = lerp(st.dop || 1, _h.dopT, 0.5);
      // a wingman or bandit lighting the burners nearby: the whump reaches you along with its roar
      if (st.abL == null) st.abL = _h.ab;
      if (_h.ab > 0.25 && st.abL <= 0.25 && _h.d < 3000 && _h.gain > 0.01) AU.abLight(false, _h.d, _h.pan, 0);
      st.abL = _h.ab;
      passCheck(st, _h, po);
      slot.v.apply(po, { N: _h.N, N1: _h.N1, ab: _h.ab, thr: o.throttle || 0, gain: _h.gain, air: _h.air, front: _h.front, aft: _h.aft, pan: _h.pan, refl: _h.refl, rdel: _h.rdel, dop: st.dop, interior: false });
      slot.v.dbg = { d: _h.d, lag: _h.lag, dop: st.dop, refl: _h.refl, rdel: _h.rdel, gain: _h.gain, aft: _h.aft, mute: _h.mute };
    }
    if (write) environment(pl, inCockpit, camV, p, N);
    missileVoices(cam, camV, dt, write);
  };

  /* ---------------- missiles: motor roar on the two nearest burning missiles (distance-filtered, panned,
   * Doppler-shifted), a crack when a motor lights, and a tearing whoosh when one passes close by ---------------- */
  const _mr = new THREE.Vector3(), _mq = new THREE.Vector3();
  function panOf(pos, cam) { _mr.subVectors(pos, cam.position); const d = _mr.length() || 1; _mq.set(1, 0, 0).applyQuaternion(cam.quaternion); return RJ.clamp(_mr.dot(_mq) / d, -1, 1) * 0.85; }
  function missileVoice() {
    const ctx = AU.ctx, src = ctx.createBufferSource(); src.buffer = AU.white; src.loop = true;
    const bp = mkFilt(ctx, "bandpass", 900, 0.7), lp = mkFilt(ctx, "lowpass", 4000, 0.5), g = mkGain(ctx, 0);
    const pn = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    src.connect(bp).connect(lp).connect(g); if (pn) g.connect(pn).connect(AU.sfxBus); else g.connect(AU.sfxBus);
    const rum = mkOsc(ctx, "sawtooth", 46), rg = mkGain(ctx, 0); rum.connect(mkFilt(ctx, "lowpass", 160, 0.7)).connect(rg).connect(pn || AU.sfxBus);
    src.start(); return { src, bp, lp, g, pn, rum, rg, m: null };
  }
  function missileVoices(cam, camV, dt, write) {
    const C = RJ.combat; if (!C || !AU.white) return;
    AU.mv = AU.mv || [missileVoice(), missileVoice()];
    const live = [];
    for (const m of C.missiles) {
      const d = m.pos.distanceTo(cam.position);
      // close pass: the whoosh plays as the distance stops shrinking
      if (m._ad != null && d > m._ad && m._ad < 160 && !m._fly) { m._fly = true; AU.missileFlyby(m._ad, panOf(m.pos, cam)); if (m._ad < 45 && RJ.camKick) RJ.camKick(0.25); }
      m._ad = d;
      if (m.lit && m.t < m.burn && d < 3500) live.push({ m, d });
    }
    live.sort((a, b) => a.d - b.d);
    if (!write) return;
    AU.mv.forEach((v, i) => {
      const c = live[i];
      if (!c) { P(v.g.gain, 0, 0.12); P(v.rg.gain, 0, 0.12); v.m = null; return; }
      const m = c.m, d = c.d, k = 1 / (1 + d / 140), muf = AU._inPit ? 0.4 : 1;
      _mr.subVectors(cam.position, m.pos).normalize();
      const sp = RJ.soundSpeed ? RJ.soundSpeed(m.pos.y) : 340, dop = RJ.clamp((sp - camV.dot(_mr)) / Math.max(60, sp - m.vel.dot(_mr)), 0.5, 2);
      P(v.g.gain, 0.42 * k * muf, 0.06); P(v.rg.gain, 0.16 * k * muf, 0.06);
      P(v.bp.frequency, (700 + 500 * (m.var || 1)) * dop, 0.05);
      P(v.lp.frequency, Math.max(500, 9000 / (1 + d / 600)) * (AU._inPit ? 0.15 : 1), 0.1);
      v.src.playbackRate.setTargetAtTime(RJ.clamp(dop, 0.6, 1.6), AU.ctx.currentTime, 0.05);
      if (v.pn) P(v.pn.pan, panOf(m.pos, cam), 0.05);
      v.m = m;
    });
  }
  AU.missileIgnite = function (msl) {
    if (!AU.ctx || !RJ.camera) return;
    const cam = RJ.camera, d = msl.pos.distanceTo(cam.position), g = 1 / (1 + d / 200);
    if (g < 0.03 || (msl.owner && msl.owner.isPlayer && d < 80)) return; // the player's own launch has its own cue
    const delay = Math.min(2.5, d / 340), pan = panOf(msl.pos, cam);
    burst({ f0: 3200 / (1 + d / 1500), f1: 260, dur: 1.3, gain: 0.55 * g, attack: 0.008, pan, delay });
    burst({ brown: true, f0: 700, f1: 90, dur: 1.1, gain: 0.45 * g, pan, delay });
  };
  AU.missileFlyby = function (d, pan) {
    const g = RJ.clamp(1.3 / (1 + d / 40), 0.08, 1) * (AU._inPit ? 0.5 : 1);
    burst({ f0: 5200, f1: 380, dur: 0.9, gain: 0.55 * g, attack: 0.05, pan, type: "bandpass", q: 0.8 });
    burst({ brown: true, f0: 900, f1: 120, dur: 1.2, gain: 0.5 * g, attack: 0.04, pan });
  };

  function environment(pl, inCockpit, camV, p, N) {
    const E = AU.env;
    if (!E) return;
    // listener airspeed: the jet's when inside it, the camera's otherwise (a fixed fly-by camera hears no wind)
    const v = Math.min(1200, inCockpit ? pl.speed : camV.length()), hyK = pl.hyperK || 0;
    const rho = RJ.rho(inCockpit ? pl.pos.y : Math.max(0, AU._camP.y));
    const q = RJ.clamp(0.5 * rho * v * v / 42000, 0, 1.4);
    E.gustT -= 1 / 30;
    if (E.gustT <= 0) { E.gustT = 0.25 + Math.random() * 0.6; E.gustTo = 0.75 + Math.random() * 0.5; }
    E.gust = lerp(E.gust, E.gustTo || 1, 0.08);
    // transonic: shocks dancing on the skin make the flow roar and buffet (M 0.85–1.0); once supersonic it settles
    const M = pl.alive ? pl.mach || 0 : 0, tb = RJ.smooth(0.85, 0.98, M) * (1 - RJ.smooth(1.0, 1.1, M)), sup = RJ.smooth(1.0, 1.15, M);
    const buf = tb * (0.75 + 0.5 * Math.sin(performance.now() * 0.023) * Math.sin(performance.now() * 0.0071));
    // angle of attack: pulling hard, the flow over the canopy and wing roots goes rough (deeper, louder roar and a
    // tearing vortex hiss) — scaled by q, so it only matters when the listener is riding the jet
    const al = pl.alive && pl.state === "flying" ? RJ.smooth(0.08, 0.38, Math.abs(pl.aoa || 0)) : 0;
    const lo = Math.pow(q, 0.8) * (inCockpit ? 0.32 : 0.45) * E.gust * (1 + buf * 0.7 + al * 0.45 - sup * (inCockpit ? 0.18 : 0)) + hyK * 0.5;
    const hi = q * (inCockpit ? 0.1 : 0.3) * (1 + tb * 0.5 + al * 0.8 - sup * (inCockpit ? 0.25 : 0)) + hyK * 0.25;
    P(E.windLo.g.gain, lo, 0.1); P(E.windLo.f.frequency, (120 + Math.sqrt(q) * 260) * (1 - tb * 0.25 - al * 0.2), 0.2);
    P(E.windHi.g.gain, hi, 0.15); P(E.windHi.f.frequency, (700 + v * 6) * (1 - al * 0.25), 0.2);
    P(E.whistle.g.gain, inCockpit ? 0 : RJ.smooth(0.5, 1.2, q) * 0.025, 0.2); P(E.whistle.f.frequency, 1800 + v * 4, 0.2);
    // tyres on the runway: rumble that builds with speed, plus seams every ~25 m
    const ground = pl.alive && pl.state === "ground";
    const rs = ground ? RJ.clamp(pl.speed / 70, 0, 1) : 0;
    P(E.roll.g.gain, rs * (inCockpit ? 0.4 : 0.22), 0.08); P(E.roll.f.frequency, 70 + pl.speed * 1.4, 0.1);
    if (ground && pl.speed > 4) { AU._seam = (AU._seam || 0) + pl.speed / 30; if (AU._seam > 25) { AU._seam = 0; thump(80, 0.07, 0.05 * rs * (inCockpit ? 1.6 : 1)); } }
    // touchdown chirp
    if (AU._wasAir && ground && pl.alive) { const sink = Math.abs(AU._vy || 0); burst({ f0: 2600, dur: 0.22, gain: RJ.clamp(0.05 + sink * 0.03, 0.05, 0.3), type: "bandpass", q: 2.2, bus: AU.envBus }); thump(60, 0.35, RJ.clamp(0.1 + sink * 0.05, 0.1, 0.5)); }
    AU._wasAir = pl.state === "flying"; AU._vy = pl.vel ? pl.vel.y : 0;
    // inside big aircraft: pressurisation hiss, avionics hum, airframe vibration; small cockpits: avionics fans
    const big = p.id === "airliner" || p.id === "heavy";
    P(E.cabin.g.gain, inCockpit && big ? 0.05 + q * 0.04 : 0, 0.3);
    P(E.humG.gain, inCockpit && big ? 0.0035 : 0, 0.3);
    P(E.vibG.gain, inCockpit && big ? 0.03 + N * 0.05 : 0, 0.3);
    P(E.fans.g.gain, inCockpit ? 0.006 : 0, 0.3);
    // stall: stick shaker in airliners and bombers, chopped tone in fighters; airliner overspeed clacker
    const F = pl.spec.flight, air = pl.alive && pl.state === "flying" && pl.agl > 8;
    const stall = air && pl.speed < F.vstall * 1.08;
    const over = air && big && pl.mach > 0.9;
    if (stall && big) { E.shLfo.frequency.value = 17; E.shF.frequency.value = 160; P(E.shG.gain, 0.32, 0.03); }
    else if (over) { E.shLfo.frequency.value = 7; E.shF.frequency.value = 2400; P(E.shG.gain, 0.08, 0.03); }
    else P(E.shG.gain, 0, 0.05);
    if (stall && !big && Math.floor(performance.now() / 160) % 2 === 0) AU.beep(1500, 0.06, 0.025);
  }

  /** Light-off: the combustor catches with a soft whoomp, then the roar comes up behind the starter whine. */
  AU.lightOff = function (p, inCockpit) {
    const g = (inCockpit ? 0.5 : 0.35) * Math.sqrt(p.size);
    burst({ brown: true, f0: 900, f1: 140, dur: 0.9, gain: g, attack: 0.06, bus: AU.engBus });
    thump(48, 0.6, g * 0.6);
  };
  /** Afterburner light: a deep thud and a tearing rush as the reheat catches. */
  /** Afterburner light: unburnt fuel in the jet pipe catches all at once — a low pressure punch ("whump"), the
   *  flame front ripping down the nozzle, then the reheat roar swelling in behind. With `dist` it is heard from
   *  outside (another jet, or yours from a distant camera): quieter, darker with distance, panned and delayed. */
  AU.abLight = function (inCockpit, dist, pan = 0, delay = 0) {
    if (!AU.ctx) return;
    const ext = dist != null;
    const k = ext ? RJ.clamp(1.4 / (1 + dist / 150), 0, 1) : 1;
    if (k < 0.02) return;
    const hiCut = ext ? Math.max(450, 7000 / (1 + dist / 500)) : inCockpit ? 1100 : 5000;
    const bus = ext ? AU.sfxBus : AU.engBus;
    thump(36, 0.8, (inCockpit ? 0.5 : 0.42) * k, delay); thump(66, 0.22, 0.22 * k, delay);
    burst({ brown: true, f0: Math.min(2400, hiCut), f1: 130, dur: 0.55, gain: (inCockpit ? 0.36 : 0.48) * k, attack: 0.006, bus, pan, delay });
    burst({ f0: Math.min(1700, hiCut), f1: 260, dur: 0.6, gain: (inCockpit ? 0.06 : 0.14) * k, attack: 0.03, type: "bandpass", q: 0.7, bus, pan, delay: delay + 0.04 });
    burst({ brown: true, f0: 560, f1: 140, dur: 1.5, gain: 0.28 * k, attack: 0.22, bus, pan, delay: delay + 0.06 });
  };
  /** A jet tearing past the camera: the ripped air rushing by after the closest point (louder the closer and
   *  faster), panned to where it went. */
  AU.jetFlyby = function (d, pan, rel, size = 1) {
    if (!AU.ctx) return;
    const g = RJ.clamp(Math.sqrt(size) * (1.3 / (1 + d / 35)) * RJ.smooth(60, 260, rel), 0, 0.85) * (AU._inPit ? 0.4 : 1);
    if (g < 0.02) return;
    burst({ brown: true, f0: 1500, f1: 110, dur: 1.7, gain: 0.55 * g, attack: 0.1, pan });
    burst({ f0: 4200, f1: 380, dur: 1.1, gain: 0.26 * g, attack: 0.04, pan, type: "bandpass", q: 0.7 });
    thump(48, 0.6, 0.3 * g);
    if (d < 45 && RJ.camKick && !AU._inPit) RJ.camKick(0.15 * g);
  };

  AU.setGun = function (on) { if (AU.gunGain) P(AU.gunGain.gain, on ? 0.75 : 0, on ? 0.01 : 0.03); };

  /** Lock tone: null | 'search' | 'locking' | 'locked'. */
  AU.tone = function (mode) {
    if (!AU.ctx) return;
    const t = AU.ctx.currentTime;
    if (mode === AU._tone && mode !== "locking") return;
    AU._tone = mode;
    if (!mode) { P(AU.toneGain.gain, 0, 0.02); return; }
    if (mode === "locked") { AU.toneOsc.frequency.setValueAtTime(1350, t); P(AU.toneGain.gain, 0.09, 0.01); }
    if (mode === "locking") { AU.toneOsc.frequency.setValueAtTime(900, t); P(AU.toneGain.gain, (Math.floor(performance.now() / 90) % 2) * 0.07, 0.005); }
  };
  /** Warning: null | 'lock' (being locked) | 'missile' (inbound). */
  AU.warn = function (mode, u) {
    if (!AU.ctx) return;
    const ms = performance.now();
    if (!mode) { P(AU.warnGain.gain, 0, 0.02); return; }
    if (mode === "missile") {
      // urgency (0..1, from the shortest time to impact): the warble quickens and climbs as the missile closes
      u = RJ.clamp(u || 0, 0, 1);
      const per = 120 - 75 * u;
      AU.warnOsc.frequency.setValueAtTime(Math.floor(ms / per) % 2 ? 1250 + 550 * u : 900 + 380 * u, AU.ctx.currentTime);
      P(AU.warnGain.gain, 0.08, 0.005);
    } else {
      AU.warnOsc.frequency.setValueAtTime(620, AU.ctx.currentTime);
      P(AU.warnGain.gain, (Math.floor(ms / 330) % 2) * 0.05, 0.005);
    }
  };

  /* ---------------- Free Flight entry sound ----------------
   * A futuristic "systems online" chime and a soft airfield bed; Nova (companion.js) speaks the greeting over it. */
  /** Duck under a voice until unduck(), with smooth ramps: engines to `level`, the rest of the mix (weapons,
   *  ambience) by 2 dB, music by 8 dB. Voices and cockpit warnings are never ducked. */
  const DUCKS = () => [[AU.duckG, 1], [AU.mixDuck, 0.8], [AU.musicBus, 0.4]];
  AU.duck = function (level) {
    if (!AU.ctx) return;
    const t = AU.ctx.currentTime;
    for (const [n, k] of DUCKS()) { if (!n) continue; n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(k === 1 ? level : k, t, 0.4); }
  };
  AU.unduck = function (tc = 1.1) {
    if (!AU.ctx) return;
    const t = AU.ctx.currentTime;
    for (const [n] of DUCKS()) { if (!n) continue; n.gain.cancelScheduledValues(t); n.gain.setTargetAtTime(1, t, tc); }
  };
  /** "Systems online": a soft rising sweep, a few data blips, then a warm three-note chime with a short tail. */
  function startupSound(t) {
    const ctx = AU.ctx;
    const sw = mkOsc(ctx, "sine", 160), swF = mkFilt(ctx, "lowpass", 1400), swG = mkGain(ctx, 0);
    sw.connect(swF).connect(swG).connect(AU.voiceBus);
    sw.frequency.setValueAtTime(160, t); sw.frequency.exponentialRampToValueAtTime(880, t + 0.85);
    swG.gain.setValueAtTime(0.0001, t); swG.gain.exponentialRampToValueAtTime(0.07, t + 0.5); swG.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    sw.stop(t + 1.05);
    [2400, 3200, 2800, 3600].forEach((f, i) => {
      const o = mkOsc(ctx, "sine", f), g = mkGain(ctx, 0), s0 = t + 0.5 + i * 0.07;
      o.connect(g).connect(AU.voiceBus);
      g.gain.setValueAtTime(0.0001, s0); g.gain.exponentialRampToValueAtTime(0.025, s0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 0.05);
      o.stop(s0 + 0.06);
    });
    const dl = ctx.createDelay(1), fb = mkGain(ctx, 0.3), lp = mkFilt(ctx, "lowpass", 2600), wet = mkGain(ctx, 0.35);
    dl.delayTime.value = 0.23; dl.connect(lp).connect(fb).connect(dl); lp.connect(wet).connect(AU.voiceBus);
    [[440, 0], [659.3, 0.09], [987.8, 0.18]].forEach(([f, o]) => {
      const c = mkOsc(ctx, "sine", f), m = mkOsc(ctx, "sine", f * 2.01), mi = mkGain(ctx, 0), g = mkGain(ctx, 0);
      m.connect(mi).connect(c.frequency); c.connect(g); g.connect(AU.voiceBus); g.connect(dl);
      const s0 = t + 0.85 + o;
      mi.gain.setValueAtTime(f * 0.5, s0); mi.gain.exponentialRampToValueAtTime(1, s0 + 0.9);
      g.gain.setValueAtTime(0.0001, s0); g.gain.exponentialRampToValueAtTime(0.08, s0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, s0 + 1.5);
      c.stop(s0 + 1.6); m.stop(s0 + 1.6);
    });
  }
  function ambienceBed(t, hold) {
    const ctx = AU.ctx, B = buffers(ctx), bed = mkGain(ctx, 0);
    bed.connect(AU.voiceBus);
    const a = loop(ctx, B.pink), af = mkFilt(ctx, "lowpass", 420); a.connect(af).connect(bed);
    const r = loop(ctx, B.brown), rf = mkFilt(ctx, "lowpass", 90), rg = mkGain(ctx, 0.7); r.connect(rf).connect(rg).connect(bed);
    const w = mkOsc(ctx, "sine", 3650), wg = mkGain(ctx, 0.012); w.connect(wg).connect(bed); // a distant turbine idling on the ramp
    bed.gain.setValueAtTime(0.0001, t); bed.gain.exponentialRampToValueAtTime(0.14, t + 1.2);
    bed.gain.setValueAtTime(0.14, t + hold); bed.gain.exponentialRampToValueAtTime(0.0001, t + hold + 2.5);
    const end = t + hold + 2.7; [a, r].forEach((x) => x.stop(end)); w.stop(end);
  }
  /** Leaving the flight: make sure nothing stays ducked. */
  AU.cancelGreeting = function () { AU.unduck(0.3); };
  /** Free Flight entry: the systems-online chime (Nova greets over it). */
  AU.welcome = async function (kind) {
    if (!AU.ctx || kind !== "free" || RJ.settings.muted) return;
    if (AU.ctx.state === "suspended") await AU.ctx.resume();
    const t = AU.ctx.currentTime + 0.25;
    startupSound(t);
    ambienceBed(t, 9.5);
  };

  function burst(opts) {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime + (opts.delay || 0);
    const src = ctx.createBufferSource(); src.buffer = opts.brown ? AU.brown : AU.white;
    const f = ctx.createBiquadFilter(); f.type = opts.type || "lowpass";
    f.frequency.setValueAtTime(opts.f0, t); if (opts.f1) f.frequency.exponentialRampToValueAtTime(opts.f1, t + opts.dur);
    if (opts.q) f.Q.value = opts.q;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(opts.gain, t + (opts.attack || 0.005)); g.gain.exponentialRampToValueAtTime(0.0001, t + opts.dur);
    let out = g;
    if (opts.pan && ctx.createStereoPanner) { const pn = ctx.createStereoPanner(); pn.pan.value = opts.pan; g.connect(pn); out = pn; }
    src.connect(f).connect(g); out.connect(opts.bus || AU.sfxBus);
    src.start(t, Math.random()); src.stop(t + opts.dur + 0.05);
  }
  function thump(freq, dur, gain, delay = 0) {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 0.4, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(AU.sfxBus); o.start(t); o.stop(t + dur + 0.05);
  }
  const distGain = (d) => 1 / (1 + d / 350);

  /** A blast, heard when its sound gets here (340 m/s). Close by: a hard crack, a chest thump and debris pattering
   * down; far off the air has eaten the crack and only a dull roll is left. */
  AU.explosion = (dist = 0, big = 1) => {
    const g = distGain(dist) * big, delay = Math.min(2.5, dist / 340), near = RJ.clamp(1 - dist / 900, 0, 1);
    burst({ brown: true, f0: 350 + 1100 * near, f1: 55, dur: 1.7 * Math.sqrt(big) + (1 - near) * 0.5, gain: Math.min(1.2, 0.9 * g), delay, attack: near > 0.2 ? 0.005 : 0.04 });
    thump(70, 0.9, Math.min(0.9, 0.7 * g), delay);
    if (near > 0.1) {
      burst({ f0: 5200, f1: 900, dur: 0.11, gain: Math.min(0.5, 0.4 * g * near), delay, attack: 0.001 });
      burst({ f0: 2600, f1: 1500, dur: 0.8, gain: 0.09 * g * near, delay: delay + 0.25, attack: 0.15, type: "bandpass", q: 1.5 });
    }
  };
  AU.missileLaunch = () => {
    // release clunk, then the motor's crack and a roar that tears away into the distance
    thump(160, 0.12, 0.35); burst({ f0: 1800, dur: 0.06, gain: 0.25, type: "bandpass", q: 4 });
    burst({ f0: 4200, f1: 400, dur: 2.4, gain: 0.5, attack: 0.015, delay: 0.07 }); burst({ brown: true, f0: 650, f1: 90, dur: 1.8, gain: 0.6, delay: 0.07 });
    thump(55, 0.6, 0.45, 0.07);
  };
  AU.radioStatic = () => { burst({ f0: 3200, f1: 1400, dur: 0.16, gain: 0.05, type: "bandpass", q: 0.7 }); };
  /* An open-mic bed under radio voices: band-limited hiss with a faint carrier crackle, keyed on and off with a click.
   * (Browser speech can't be routed through Web Audio, so the voice itself is clean; this sits under it.) */
  AU.radioBed = function (on) {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime;
    if (on) {
      if (AU._bed) return;
      const src = ctx.createBufferSource(); src.buffer = AU.white; src.loop = true;
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 700;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 3800;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.022, t + 0.06);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 7.3; const lg = ctx.createGain(); lg.gain.value = 0.006; lfo.connect(lg).connect(g.gain);
      src.connect(hp).connect(lp).connect(g).connect(AU.sfxBus); src.start(t, Math.random()); lfo.start(t);
      AU._bed = { src, g, lfo };
      burst({ f0: 2400, dur: 0.035, gain: 0.08, type: "bandpass", q: 2 }); // key-up click
    } else {
      const b = AU._bed; if (!b) return; AU._bed = null;
      b.g.gain.cancelScheduledValues(t); b.g.gain.setValueAtTime(Math.max(0.0001, b.g.gain.value), t); b.g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      b.src.stop(t + 0.15); b.lfo.stop(t + 0.15);
      burst({ f0: 3000, f1: 1200, dur: 0.22, gain: 0.06, type: "bandpass", q: 0.7, delay: 0.02 }); // squelch tail
    }
  };
  AU.flare = () => { burst({ f0: 2500, f1: 800, dur: 0.25, gain: 0.25, type: "bandpass", q: 1 }); };
  AU.hit = () => { burst({ f0: 2200, dur: 0.12, gain: 0.35, type: "bandpass", q: 3 }); thump(140, 0.15, 0.3); };
  let hitT = -1;
  AU.hitMarker = () => { // a crisp tick; a long burst ticks at most 14 times a second
    if (!AU.ctx || (AU.ctx.currentTime - hitT < 0.07 && AU.ctx.currentTime >= hitT)) return; hitT = AU.ctx.currentTime;
    burst({ f0: 4200, dur: 0.05, gain: 0.12, type: "bandpass", q: 6, bus: AU.uiBus });
  };
  /** Your kill: two short, lower notes after the last tick. */
  AU.killMarker = () => { burst({ f0: 2100, dur: 0.07, gain: 0.2, type: "bandpass", q: 7, bus: AU.uiBus }); burst({ f0: 1250, dur: 0.13, gain: 0.24, type: "bandpass", q: 7, bus: AU.uiBus, delay: 0.085 }); };
  /** The boom as an observer hears it when the Mach cone passes: an N-wave (two pressure jumps a fraction of a
   *  second apart, the gap growing with aircraft length and distance), its ground reflection, sub-bass, and the
   *  rumble rolling back off the terrain. Distance takes the high end (air absorption) and the level (~r^-3/4). */
  AU.boomNWave = (dist, strength, pan = 0, len = 15) => {
    if (!AU.ctx) return;
    const muf = AU._inPit ? 0.45 : 1; // heard through the canopy: duller and quieter
    const g = RJ.clamp(strength, 0, 1.4) * muf, hiCut = 9000 / (1 + dist / 1500) * (AU._inPit ? 0.06 : 1), gap = 0.06 + len * 0.0045 + Math.pow(Math.max(dist, 50), 0.25) * 0.012;
    const crack = (dl, k) => {
      burst({ f0: Math.max(500, hiCut), f1: Math.max(250, hiCut * 0.25), dur: 0.12, gain: 0.9 * g * k, delay: dl, attack: 0.002, pan });
      thump(52, 0.5, 0.95 * g * k, dl); thump(31, 0.9, 0.7 * g * k, dl);
    };
    crack(0, 1); crack(gap, 0.9);
    crack(0.025 + Math.min(0.05, 30 / Math.max(dist, 30)), 0.35);                              // ground reflection
    burst({ brown: true, f0: Math.min(700, hiCut), f1: 50, dur: 2.8, gain: 0.55 * g, delay: 0.04, attack: 0.03, pan: pan * 0.6 });
    burst({ brown: true, f0: 380, f1: 55, dur: 1.8, gain: 0.25 * g, delay: 0.9, attack: 0.08, pan: -pan * 0.4 });
    burst({ brown: true, f0: 260, f1: 45, dur: 2.2, gain: 0.14 * g, delay: 2.1, attack: 0.15, pan: pan * 0.2 });
  };
  /** The Mach 1 crossing heard from inside / alongside the jet: no outside boom reaches you. Cockpit: a muffled
   *  structural thump, a shudder through the airframe and the flow note settling. Chase: a deep pressure thump. */
  AU.machCue = (inCockpit, vis = 0.5) => {
    if (!AU.ctx) return;
    if (inCockpit) {
      thump(42, 0.45, 0.45, 0); thump(68, 0.18, 0.22, 0.02);
      burst({ brown: true, f0: 260, f1: 70, dur: 0.9, gain: 0.32, attack: 0.03, bus: AU.envBus });
      burst({ f0: 180, dur: 0.35, gain: 0.08, type: "bandpass", q: 3, delay: 0.05, bus: AU.envBus }); // airframe creak
    } else {
      thump(36, 1.0, 0.6 + vis * 0.25, 0); thump(58, 0.35, 0.3, 0.01);
      burst({ brown: true, f0: 520, f1: 60, dur: 1.6, gain: 0.35 + vis * 0.15, attack: 0.02 });
      burst({ f0: 1400, f1: 300, dur: 0.6, gain: 0.08, type: "bandpass", q: 0.7, attack: 0.05 });
    }
  };
  /** Sonic boom: N-wave double crack, sub-bass punch, rolling rumble and terrain echoes. */
  AU.sonicBoom = (dist = 0, cockpit = false, big = 1) => {
    if (!AU.ctx) return;
    const g = Math.min(1.3, (1 / (1 + dist / 900)) * big);
    const delay = Math.min(3, dist / 340);
    if (cockpit) {
      // inside the jet you hear the pressure wave detach as a muffled thud and an air rush
      thump(48, 0.7, 0.8 * g, delay);
      burst({ brown: true, f0: 700, f1: 120, dur: 1.4, gain: 0.55 * g, delay, attack: 0.03 });
      burst({ f0: 2600, f1: 500, dur: 0.9, gain: 0.25 * g, delay, type: "bandpass", q: 0.6 });
      return;
    }
    burst({ f0: 3800, f1: 900, dur: 0.18, gain: 0.95 * g, delay, attack: 0.002 });
    burst({ f0: 3200, f1: 800, dur: 0.18, gain: 0.85 * g, delay: delay + 0.12, attack: 0.002 });
    thump(58, 0.9, 1.0 * g, delay); thump(46, 1.1, 0.85 * g, delay + 0.12);
    burst({ brown: true, f0: 600, f1: 60, dur: 3.2, gain: 0.75 * g, delay: delay + 0.05, attack: 0.04 });
    // echoes off the mountains
    burst({ brown: true, f0: 400, f1: 70, dur: 1.6, gain: 0.32 * g, delay: delay + 0.85, attack: 0.05 });
    burst({ brown: true, f0: 300, f1: 60, dur: 1.8, gain: 0.18 * g, delay: delay + 1.9, attack: 0.08 });
  };
  /** Continuous transonic buffet rumble (0..1). */
  AU.buffet = (level) => {
    if (!AU.ctx) return;
    if (!AU.buffetGain) {
      const n = loop(AU.ctx, AU.brown), f = AU.ctx.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 140;
      AU.buffetGain = AU.ctx.createGain(); AU.buffetGain.gain.value = 0;
      n.connect(f).connect(AU.buffetGain).connect(AU.envBus);
    }
    P(AU.buffetGain.gain, RJ.clamp(level, 0, 1) * 0.9, 0.08);
  };
  AU.ring = () => {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(660, t); o.frequency.setValueAtTime(990, t + 0.08);
    g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(AU.uiBus); o.start(t); o.stop(t + 0.4);
  };
  /** Bright three-note chime for a landmark discovery. */
  AU.discover = function () { [0, 0.12, 0.26].forEach((t, i) => setTimeout(() => AU.beep && AU.beep([660, 880, 1320][i], 0.22, 0.08), t * 1000)); };
  AU.click = () => {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "square"; o.frequency.value = 1800; g.gain.setValueAtTime(0.03, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
    o.connect(g).connect(AU.uiBus); o.start(t); o.stop(t + 0.05);
  };
  /* ---------------- menu music: "Scramble", an original cinematic military score (D minor, 92 bpm) ----------------
     Composed here and synthesised once into a buffer (OfflineAudioContext) the first time a menu needs it, then looped:
     the 8-bar build-up plays once, bars 8-31 loop seamlessly (the reverb tail is folded back onto the loop start).
     Being original it needs no licence. A track the player loads in Settings ▸ Audio (their own file, kept in this
     browser's IndexedDB) replaces it. main.js turns it on only in the "menu" and "hangar" states. */
  const BPM = 92, BAR = 240 / BPM, INTRO = 8, BARS = 32;
  const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
  const SR = 32000, TAIL = 5;
  // bars [b0, b1) with their tails; the parts render in parallel (one thread each) and are overlap-added
  function renderPart(b0, b1) {
    const sr = SR, oc = new OfflineAudioContext(2, Math.ceil(((b1 - b0) * BAR + TAIL) * sr), sr), inR = (b) => b >= b0 && b < b1;
    const G = (v, to) => { const g = mkGain(oc, v); if (to) g.connect(to); return g; };
    const at = (b, beat = 0) => (b - b0) * BAR + beat * BAR / 4, S16 = BAR / 16;
    const mix = G(0.7, oc.destination), verb = oc.createConvolver(), irN = Math.floor(sr * 3.4), ir = oc.createBuffer(2, irN, sr);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < irN; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irN, 3.2) * Math.min(1, i / (sr * 0.015)); }
    verb.buffer = ir; const send = G(1); send.connect(verb); verb.connect(G(0.45, mix));
    const bus = (pan, wet, gain = 1) => { const g = G(gain), p = oc.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(mix); p.connect(G(wet, send)); return g; };
    const B = { drum: bus(0, 0.3, 0.55), snare: bus(0.12, 0.28, 0.6), low: bus(-0.1, 0.25, 1.2), str: bus(-0.35, 0.35, 2.5), hi: bus(0.4, 0.7, 1.9), brass: bus(0.22, 0.45, 3), fx: bus(0, 0.6, 0.7) };
    const nb = oc.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = (t0 = 0, t1) => { const s = oc.createBufferSource(); s.buffer = nb; s.loop = true; s.start(t0, Math.random() * 2); if (t1) s.stop(t1); return s; };
    // drums: one voice per drum, retriggered by automation (cheap, and no clicks between hits)
    const drum = (f0, decay, to, click) => {
      const o = mkOsc(oc, "sine", f0), g = G(0, to), ng = G(0, to); o.connect(g); noise().connect(mkFilt(oc, "lowpass", click, 0.7)).connect(ng);
      return (t, v = 1) => {
        o.frequency.setValueAtTime(f0 * 2.3, t); o.frequency.exponentialRampToValueAtTime(f0, t + 0.07);
        g.gain.setTargetAtTime(v, t, 0.002); g.gain.setTargetAtTime(0, t + 0.012, decay);
        ng.gain.setTargetAtTime(v * 0.45, t, 0.001); ng.gain.setTargetAtTime(0, t + 0.005, 0.03);
      };
    };
    const low = drum(38, 0.7, B.drum, 300), taiko = drum(54, 0.38, B.drum, 800), tom = drum(84, 0.24, B.drum, 1400);
    const sBody = drum(185, 0.05, B.snare, 5000), sWire = G(0, B.snare);
    noise().connect(mkFilt(oc, "highpass", 1400, 0.5)).connect(mkFilt(oc, "peaking", 3200, 1)).connect(sWire);
    const snare = (t, v) => { sBody(t, v * 0.6); sWire.gain.setTargetAtTime(v, t, 0.001); sWire.gain.setTargetAtTime(0, t + 0.006, 0.055); };
    const roll = (t, d, v0, v1) => { const n = Math.round(d / (S16 / 2)); for (let i = 0; i < n; i++) snare(t + i * S16 / 2, v0 + (v1 - v0) * i / n); };
    const boom = (t, v = 1) => {
      const o = oc.createOscillator(), g = G(0, B.drum); o.frequency.setValueAtTime(72, t); o.frequency.exponentialRampToValueAtTime(27, t + 1.6); o.connect(g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * 0.8, t + 0.008); g.gain.setTargetAtTime(0, t + 0.05, 0.8); o.start(t); o.stop(t + 5);
      const f = mkFilt(oc, "lowpass", 3000, 0.5), ng = G(0, B.fx); f.frequency.setValueAtTime(3000, t); f.frequency.exponentialRampToValueAtTime(110, t + 1.4);
      noise(t, t + 4).connect(f).connect(ng); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(v * 0.8, t + 0.004); ng.gain.setTargetAtTime(0, t + 0.02, 0.45);
    };
    const crash = (t, v) => { const g = G(0, B.fx); noise(t, t + 5).connect(mkFilt(oc, "highpass", 4500, 0.5)).connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.005); g.gain.setTargetAtTime(0, t + 0.02, 1.1); };
    const riser = (t, d, v, hp) => {
      const f = mkFilt(oc, hp ? "highpass" : "bandpass", 250, hp ? 0.5 : 1.4), g = G(0, B.fx);
      noise(t, t + d + 0.1).connect(f).connect(g); f.frequency.setValueAtTime(hp ? 3000 : 250, t); f.frequency.exponentialRampToValueAtTime(hp ? 9000 : 6500, t + d);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d - 0.02); g.gain.linearRampToValueAtTime(0, t + d + 0.03);
    };
    // pitched voices: detuned saw stacks through a moving lowpass (brass bite, string body), optional tremolo
    const tone = (to, t, d, f, o) => {
      const g = G(0, to), lp = mkFilt(oc, "lowpass", o.lp0, o.q || 0.8); let head = g;
      if (o.trem) { const tg = G(0.55, g), l = oc.createOscillator(), lg = G(0.45, tg.gain); l.frequency.value = o.trem; l.connect(lg); l.start(t); l.stop(t + d + o.r * 5); head = tg; }
      lp.connect(head); lp.frequency.setValueAtTime(o.lp0, t); lp.frequency.setTargetAtTime(o.lp1, t, o.lpT || 0.25);
      g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(o.g, t, o.a); g.gain.setTargetAtTime(0, t + d, o.r);
      for (const dt of o.det || [-8, 7]) { const s = oc.createOscillator(); s.type = o.type || "sawtooth"; s.frequency.value = f; s.detune.value = dt; s.connect(lp); s.start(t); s.stop(t + d + o.r * 5); }
    };
    const brass = (t, d, m, v, bright = 1) => tone(B.brass, t, d, midi(m), { g: v, a: 0.09, r: 0.3, lp0: 280, lp1: 1500 * bright, lpT: 0.28, q: 1.3, det: [-10, 0, 9] });
    const horn = (t, d, m, v) => { tone(B.brass, t, d, midi(m), { g: v, a: 0.05, r: 0.22, lp0: 600, lp1: 2300, lpT: 0.12, q: 1.6, det: [-7, 6] }); tone(B.brass, t, d, midi(m - 12), { g: v * 0.7, a: 0.06, r: 0.25, lp0: 400, lp1: 1500, lpT: 0.15, det: [-5, 5] }); };
    const braam = (t, d, m, v) => { tone(B.low, t, d, midi(m), { g: v, a: 0.05, r: 0.9, lp0: 110, lp1: 1100, lpT: 0.5, q: 2.5, det: [-14, -5, 4, 13] }); tone(B.low, t, d, midi(m + 7), { g: v * 0.5, a: 0.08, r: 0.9, lp0: 110, lp1: 800, lpT: 0.6, q: 2, det: [-6, 6] }); };
    const drone = (t, d, m, v) => { tone(B.low, t, d, midi(m), { g: v, a: 0.5, r: 0.6, lp0: 180, lp1: 420, lpT: 1, det: [-11, 10] }); tone(B.low, t, d, midi(m - 12), { g: v * 0.55, a: 0.5, r: 0.6, type: "sine", lp0: 300, lp1: 300, det: [0] }); };
    const trem = (t, d, m, v) => tone(B.hi, t, d, midi(m), { g: v, a: 0.6, r: 0.8, lp0: 2600, lp1: 3400, lpT: 1, det: [-6, 5], trem: 11 });
    const ostinato = (to, cut) => {
      const g = G(0, to), lp = mkFilt(oc, "lowpass", cut, 1.1); lp.connect(g);
      const os = [-9, 0, 8].map((d) => { const s = mkOsc(oc, "sawtooth", 147); s.detune.value = d; s.connect(lp); return s; });
      return (t, m, v) => { os.forEach((s) => s.frequency.setValueAtTime(midi(m), t)); g.gain.setTargetAtTime(v, t, 0.003); g.gain.setTargetAtTime(v * 0.12, t + 0.035, 0.045); };
    };
    const osti = ostinato(B.str, 2400), ostiHi = ostinato(B.hi, 3800);
    // Dm – B♭ – Gm – A, each a bar
    const CH = [[50, 53, 57, 62], [50, 53, 58, 62], [50, 55, 58, 62], [49, 52, 57, 61]], ROOT = [38, 34, 31, 33], OST = [50, 46, 43, 45];
    const OPAT = [0, 0, 7, 0, 0, 0, 8, 7, 0, 0, 7, 0, 12, 10, 8, 7];
    const THEME = [[[0, 1.5, 62], [1.5, 0.5, 64], [2, 2, 65]], [[0, 3, 70], [3, 1, 69]], [[0, 1.5, 67], [1.5, 0.5, 65], [2, 2, 62]], [[0, 2, 64], [2, 2, 61]],
      [[0, 1.5, 62], [1.5, 0.5, 64], [2, 2, 65]], [[0, 2, 70], [2, 2, 74]], [[0, 2, 74], [2, 1, 72], [3, 1, 70]], [[0, 4, 69]]];
    const TAIKO = [[0, low, 1], [3, tom, 0.5], [6, tom, 0.6], [8, taiko, 0.9], [10, tom, 0.45], [11, tom, 0.55], [12, taiko, 0.85], [14, tom, 0.6], [15, tom, 0.75]];
    const SNARE = [[2, 0.2], [3, 0.25], [4, 0.75], [7, 0.2], [10, 0.2], [11, 0.25], [12, 0.8], [14, 0.3], [15, 0.35]];
    for (let b = b0; b < b1; b++) {
      const k = b % 4, t = at(b), sec = b < 4 ? 0 : b < 8 ? 1 : b < 16 ? 2 : b < 24 ? 3 : b < 28 ? 4 : 5, full = sec === 2 || sec === 3 || sec === 5;
      drone(t, BAR, ROOT[k] + 12, sec === 0 ? 0.05 + b * 0.012 : 0.09);
      if ((sec <= 1 && k % 2 === 0) || sec === 4) braam(t, sec === 4 ? BAR * 0.9 : BAR * 1.8, ROOT[k] + 12, sec === 0 ? 0.09 : 0.12);
      if (sec <= 1 || sec === 4) trem(t, BAR, CH[k][3] + 12, 0.012 + (sec === 1 ? 0.01 : sec === 4 ? 0.016 : 0) + (b % 4) * 0.002);
      if (sec >= 1) for (let i = 0; i < 16; i++) {
        const v = (sec === 1 ? 0.1 + 0.03 * (b - 4) : sec === 4 ? 0.16 : 0.22) * (i % 4 === 0 ? 1 : 0.7);
        osti(t + i * S16, OST[k] + OPAT[i], v);
        if (sec === 5) ostiHi(t + i * S16, OST[k] + OPAT[i] + 24, v * 0.35);
      }
      if (sec === 0) { low(t, 0.75); if (b === 3) { tom(at(b, 3), 0.5); tom(at(b, 3.5), 0.7); } }
      else if (sec === 1) TAIKO.forEach(([s, fn, v]) => { if (s % 4 === 0 || (b === 7 && s >= 12)) fn(t + s * S16, v * 0.8); });
      else if (sec === 4) { low(t, 0.8); taiko(at(b, 2), 0.6); }
      if (full) {
        TAIKO.forEach(([s, fn, v]) => fn(t + s * S16, v));
        SNARE.forEach(([s, v]) => { if (sec !== 2 || s === 4 || s === 12) snare(t + s * S16, v * (sec === 5 ? 1.1 : 0.9)); });
        CH[k].forEach((m) => brass(t, BAR * 0.97, m, sec === 2 ? 0.026 : sec === 3 ? 0.022 : 0.032, sec === 5 ? 1.4 : 1));
        brass(t, BAR * 0.97, ROOT[k] + 12, sec === 2 ? 0.03 : 0.04, 0.6);
      }
      if (sec === 3 || sec === 5) THEME[sec === 3 ? b - 16 : b - 24].forEach(([x, d, m]) => {
        horn(at(b, x), d * BAR / 4 - 0.04, m, sec === 5 ? 0.05 : 0.04);
        if (sec === 5) trem(at(b, x), d * BAR / 4, m + 12, 0.02);
      });
    }
    const ev = (b, fn) => { if (inR(b)) fn(); };
    [[8, 1], [16, 0.75], [28, 1]].forEach(([b, v]) => ev(b, () => { boom(at(b), v); crash(at(b), 0.22 * v); }));
    ev(24, () => crash(at(24), 0.12));
    ev(6, () => riser(at(6), BAR * 2, 0.22)); ev(7, () => { riser(at(7), BAR, 0.12, true); roll(at(7, 2), BAR / 2, 0.1, 0.7); });
    ev(15, () => roll(at(15, 3), BAR / 4, 0.15, 0.5)); ev(23, () => roll(at(23, 2), BAR / 2, 0.12, 0.6));
    ev(26, () => riser(at(26), BAR * 2, 0.24)); ev(27, () => roll(at(27), BAR, 0.08, 0.75));
    ev(30, () => riser(at(30), BAR * 2, 0.16)); ev(31, () => { riser(at(31), BAR, 0.12, true); roll(at(31, 2), BAR / 2, 0.15, 0.75); });
    return oc.startRendering();
  }
  function renderScore() {
    const CUTS = [0, 4, 8, 12, 16, 20, 24, 28, 32];
    return Promise.all(CUTS.slice(0, -1).map((b, i) => renderPart(b, CUTS[i + 1]))).then((parts) => {
      const END = BARS * BAR, L0 = Math.round(INTRO * BAR * SR), L1 = Math.round(END * SR), out = new AudioBuffer({ numberOfChannels: 2, length: L1, sampleRate: SR });
      for (let c = 0; c < 2; c++) {
        const d = out.getChannelData(c);
        parts.forEach((p, i) => {   // overlap-add; anything past the loop end (the last tails) wraps onto the loop start
          const o = Math.round(CUTS[i] * BAR * SR), src = p.getChannelData(c);
          for (let j = 0; j < src.length; j++) { const q = o + j; d[q < L1 ? q : L0 + q - L1] += src[j]; }
        });
      }
      let pk = 0;
      for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = 0; i < L1; i++) pk = Math.max(pk, Math.abs(d[i])); }
      const k = 1.5 / (pk || 1);   // gentle tanh limiter: only the big impacts get squeezed
      for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = 0; i < L1; i++) d[i] = Math.tanh(d[i] * k); }
      return out;
    });
  }
  AU._renderScore = renderScore;
  // the player's own track, kept in this browser only
  const musDB = () => new Promise((res, rej) => { const r = indexedDB.open("rj-music", 1); r.onupgradeneeded = () => r.result.createObjectStore("t"); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const idb = (mode, fn) => musDB().then((db) => new Promise((res, rej) => { const q = fn(db.transaction("t", mode).objectStore("t")); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }));
  function loadTrack(M) {
    M.loading = true;
    const own = RJ.settings.musicTrack ? idb("readonly", (s) => s.get("track")).then((ab) => ab && AU.ctx.decodeAudioData(ab.slice(0))).catch(() => null) : Promise.resolve(null);
    own.then((b) => b ? { b, ls: 0, le: b.duration } : (M.score ? M.score : renderScore().then((sb) => (M.score = { b: sb, ls: INTRO * BAR, le: BARS * BAR }))))
      .then((r) => { M.buf = r.b; M.ls = r.ls; M.le = r.le; M.loading = false; M.pos = 0; AU.music(M.want); })
      .catch((e) => { M.loading = false; M.failed = true; console.warn("menu music unavailable", e); });
  }
  function stopMusic(M) {
    M.stopT = null;
    if (!M.src) return;
    let p = AU.ctx.currentTime - M.t0;
    if (p >= M.le) p = M.ls + (p - M.ls) % (M.le - M.ls);
    M.pos = p; try { M.src.stop(); } catch (e) { /* stopped */ } M.src.disconnect(); M.src = null;
  }
  /** Menu soundtrack on/off. Fades in, fades out fast when flying starts, and resumes where it left off. */
  AU.music = function (on) {
    if (!AU.ctx) return;
    const ctx = AU.ctx, vol = RJ.settings.musicVol == null ? 0.5 : RJ.settings.musicVol, want = !!on && !RJ.settings.muted && vol > 0;
    const M = AU._mus || (AU._mus = { out: mkGain(ctx, 0), pos: 0 });
    if (!M.wired) { M.out.connect(AU.musicBus || AU.master); M.wired = true; }
    M.want = want;
    if (RJ.settings.musicSC && !AU._scFail) {   // a SoundCloud link plays in SoundCloud's own player; the score stays silent
      if (M.src) { M.out.gain.setTargetAtTime(0, ctx.currentTime, 0.1); if (!M.stopT) M.stopT = setTimeout(() => stopMusic(M), 500); }
      return scMusic(want, vol);
    }
    if (SC.box) scDrop();
    if (want && !M.buf && !M.loading && !M.failed) loadTrack(M);
    if (want && M.buf && !M.src) {
      if (M.stopT) { clearTimeout(M.stopT); M.stopT = null; }
      const s = ctx.createBufferSource(), t = ctx.currentTime + 0.03;
      s.buffer = M.buf; s.loop = true; s.loopStart = M.ls; s.loopEnd = M.le; s.connect(M.out);
      s.start(t, M.pos); M.src = s; M.t0 = t - M.pos;
      M.out.gain.cancelScheduledValues(ctx.currentTime); M.out.gain.setValueAtTime(0, ctx.currentTime);
    }
    if (!M.src) return;
    M.out.gain.setTargetAtTime(want ? vol * 0.36 : 0, ctx.currentTime, want ? (M.pos ? 0.8 : 0.15) : 0.22);
    if (!want && !M.stopT) M.stopT = setTimeout(() => stopMusic(M), 1400);
    if (want && M.stopT) { clearTimeout(M.stopT); M.stopT = null; }
  };
  /** Settings ▸ Audio: use the player's own track (File), or null for the built-in score. */
  AU.setMusicTrack = function (file) {
    const swap = () => {
      const M = AU._mus;
      if (M) { if (M.stopT) clearTimeout(M.stopT); M.stopT = 0; if (M.src) { try { M.src.stop(); } catch (e) { /* stopped */ } M.src = null; } M.buf = null; M.pos = 0; M.failed = false; M.loading = false; AU.music(M.want); }
    };
    if (!file) { RJ.settings.musicTrack = ""; RJ.saveSettings(); return idb("readwrite", (s) => s.delete("track")).catch(() => null).then(swap); }
    return file.arrayBuffer().then((ab) => (AU.ctx ? AU.ctx.decodeAudioData(ab.slice(0)) : Promise.resolve()).then(() => idb("readwrite", (s) => s.put(ab, "track"))))
      .then(() => { RJ.settings.musicTrack = file.name; RJ.saveSettings(); swap(); return true; });
  };
  /* SoundCloud: the official embed player (Widget API), shown small in the corner of the menus. Nothing is downloaded;
     the track streams from SoundCloud. Volume fades through the widget, then it pauses and hides while flying. */
  const SC = { box: null, w: null, ready: false, playing: false, vol: 0, target: 0, timer: 0 };
  function scDrop() {
    clearInterval(SC.timer); clearTimeout(SC.wait);
    if (SC.box) SC.box.remove();
    Object.assign(SC, { box: null, w: null, ready: false, playing: false, vol: 0, target: 0, timer: 0 });
  }
  const scSay = (t) => { if (SC.box) SC.box.querySelector(".sc-st").textContent = t || ""; };
  function scFail(why) {
    console.warn("SoundCloud menu music unavailable:", why);
    const box = SC.box; SC.box = null; scDrop(); AU._scFail = why;
    if (box) {   // leave the reason on screen for a few seconds
      const f = box.querySelector("iframe"); if (f) f.remove();
      box.hidden = false; box.querySelector(".sc-st").textContent = AU.scWhy() + " Playing the built-in score instead.";
      setTimeout(() => box.remove(), 10000);
    }
    if (AU._mus) AU.music(AU._mus.want);   // fall back to the built-in score
  }
  AU.scWhy = () => ({ api: "Couldn't reach SoundCloud (no internet, or this page blocks it: use the game website).", load: "SoundCloud didn't load this track. Use the full soundcloud.com link of a single track.", track: "SoundCloud won't play this track here (the uploader may have turned off embedding)." })[AU._scFail] || "";
  function scLoad() {
    const box = (SC.box = document.createElement("div"));
    box.id = "sc-mini";
    box.innerHTML = `<div class="sc-lb">♪ MENU MUSIC · SOUNDCLOUD</div><div class="sc-st">Loading SoundCloud…</div>`;
    const f = document.createElement("iframe");
    f.title = "SoundCloud player"; f.allow = "autoplay; encrypted-media"; f.scrolling = "no"; f.frameBorder = "no"; f.width = "100%"; f.height = "120";
    f.src = "https://w.soundcloud.com/player/?url=" + encodeURIComponent(RJ.settings.musicSC) + "&auto_play=false&hide_related=true&show_comments=false&show_reposts=false&show_teaser=false&visual=false&color=%23f0b429";
    box.appendChild(f); document.body.appendChild(box);
    SC.wait = setTimeout(() => { if (!SC.ready) scFail("load"); }, 20000);
    const hook = () => {
      const E = window.SC.Widget.Events, w = (SC.w = window.SC.Widget(f));
      w.bind(E.READY, () => { SC.ready = true; clearTimeout(SC.wait); scSay(""); w.setVolume(0); scApply(); });
      w.bind(E.PLAY, () => scSay(""));
      w.bind(E.FINISH, () => { if (SC.target > 0) { w.seekTo(0); w.play(); } });   // loop
      w.bind(E.ERROR, () => scFail("track"));
    };
    if (window.SC && window.SC.Widget) return hook();
    const s = document.createElement("script");
    s.src = "https://w.soundcloud.com/player/api.js"; s.onload = hook; s.onerror = () => scFail("api");
    document.head.appendChild(s);
  }
  function scApply() {
    if (SC.box) SC.box.hidden = !(SC.target > 0) && (!SC.ready || !SC.playing);
    if (!SC.ready) return;
    if (SC.target > 0 && !SC.playing) {
      SC.w.play(); SC.playing = true;
      setTimeout(() => { if (SC.w && SC.target > 0) SC.w.isPaused((p) => { if (p) scSay("Press ▶ on the player to start the music."); }); }, 2500);   // browser blocked autoplay
    }
    clearInterval(SC.timer);
    SC.timer = setInterval(() => {   // ~1 s fades
      SC.vol += Math.max(-9, Math.min(6, SC.target - SC.vol));
      SC.w.setVolume(Math.round(SC.vol));
      if (Math.abs(SC.vol - SC.target) < 0.5) {
        clearInterval(SC.timer);
        if (SC.target === 0) { SC.w.pause(); SC.playing = false; SC.box.hidden = true; }
      }
    }, 100);
  }
  function scMusic(want, vol) {
    const master = RJ.settings.master == null ? 1 : RJ.settings.master;
    SC.target = want ? Math.max(1, Math.round(vol * master * 100)) : 0;
    if (want && !SC.box) scLoad();
    scApply();
  }
  /** Settings ▸ Audio: play a SoundCloud link on the menus ("" turns it off). */
  AU.setMusicSC = function (url) {
    RJ.settings.musicSC = url; RJ.saveSettings();
    AU._scFail = false; scDrop();
    if (AU._mus) AU.music(AU._mus.want);
  };
  AU.scStatus = () => !RJ.settings.musicSC ? "" : AU._scFail ? "fail" : SC.ready ? "ok" : "wait";
  /** Thunder heard at `dist` m: a sharp crack and ripping overhead, a long low roll far away (the air soaks up the highs). */
  AU.thunder = (dist = 3000) => {
    const near = RJ.clamp(1 - dist / 2500, 0, 1), lvl = RJ.clamp(1.3 - dist / 16000, 0.15, 1) * (AU._inPit ? 0.6 : 1);
    if (near > 0) { burst({ f0: 5200, f1: 900, dur: 0.25, gain: 0.7 * near * lvl, attack: 0.002 }); thump(60, 0.6, 0.6 * near * lvl, 0.02); }
    burst({ brown: true, f0: RJ.lerp(260, 650, near), f1: 45, dur: RJ.lerp(4.5, 3, near), gain: 0.85 * lvl, attack: RJ.lerp(0.35, 0.05, near) });
    burst({ brown: true, f0: 220, f1: 40, dur: 3, gain: 0.35 * lvl, delay: RJ.rand(0.6, 1.4), attack: 0.3 });
    thump(42, 2.5, 0.45 * lvl, 0.1);
  };
  AU.splash = (dist = 0) => burst({ f0: 1800, f1: 300, dur: 1.2, gain: 0.6 * distGain(dist) });
  AU.bombWhistle = () => {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.setValueAtTime(1300, t); o.frequency.exponentialRampToValueAtTime(350, t + 1.2);
    g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2);
    o.connect(g).connect(AU.sfxBus); o.start(t); o.stop(t + 1.25);
  };
  AU.beep = (f = 880, d = 0.08, gain = 0.06) => {
    if (!AU.ctx) return;
    const ctx = AU.ctx, t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = f; g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(AU.uiBus); o.start(t); o.stop(t + d + 0.02);
  };
})(window.RJ);

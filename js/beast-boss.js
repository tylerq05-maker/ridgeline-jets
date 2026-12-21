/* Jet City — BEAST HUNT boss framework, shared by every beast:
 *   telegraphs   ground decals that show where an attack will land and fill up as it charges (circle, ring, cone, lane)
 *   vfx          boss explosions with shock shells, glowing ichor, flying rock chunks that bounce and settle,
 *                fire eruptions, ground shockwave walls, smoke towers (all pooled; lighter on phones and LITE)
 *   director     scripted camera shots (intros, act breaks, hero strikes, the kill cam) on top of main.js's camera,
 *                letterbox, title cards, act cards, subtitles, on-screen prompts, a skip button
 *   moments      slow motion, colour-grade shifts, controller rumble, fly-through gates for hero strikes
 *   hud          the boss bar: name, act markers, lagging damage, tails and weak points, damage numbers
 * beasts.js drives these per beast. Nothing here knows which beast it is. */
(function (RJ) {
  "use strict";
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0), TAU = Math.PI * 2;
  const R = (a) => (Math.random() - 0.5) * 2 * a;
  const $ = (id) => document.getElementById(id);
  const BB = (RJ.bossfx = { decals: [], chunks: [], shells: [], walls: [], gates: [], eruptions: [], pops: [] });
  const tv = V3(), tv2 = V3();
  const lite = () => RJ.settings.quality === "low" || (RJ.perf && RJ.perf.scale < 0.75) || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent || "");
  BB.lite = lite;
  const gnd = (x, z) => RJ.world.ground(x, z);
  BB.ground = gnd;

  /* ======================= TELEGRAPHS ======================= */
  const DECAL_VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  const DECAL_FS = [
    "uniform vec3 col; uniform float prog; uniform float time; uniform float alpha; uniform float sides; uniform float hot;",
    "varying vec2 vUv;",
    "void main(){",
    "  float u = vUv.x, v = vUv.y;",
    "  float edge = smoothstep(0.955, 1.0, u) + (sides > 0.5 ? max(smoothstep(0.05, 0.0, v), smoothstep(0.95, 1.0, v)) : 0.0);",
    "  float fill = step(u, prog);",
    "  float ch = fract(u * 9.0 - time * 1.6);",
    "  float stripes = smoothstep(0.0, 0.08, ch) * smoothstep(0.5, 0.38, ch);",
    "  float front = smoothstep(0.05, 0.0, abs(u - prog)) * step(0.01, prog);",
    "  float a = 0.035 + 0.5 * min(edge, 1.0) + 0.11 * fill + 0.09 * stripes * (1.0 - fill) + 0.55 * front;",
    "  a += hot * (0.25 + 0.25 * sin(time * 28.0));",
    "  gl_FragColor = vec4(col * (1.0 + fill * 0.5 + hot), clamp(a * alpha, 0.0, 1.0));",
    "}"].join("\n");
  function decalMat(color) {
    return new THREE.ShaderMaterial({
      uniforms: { col: { value: new THREE.Color(color) }, prog: { value: 0 }, time: { value: 0 }, alpha: { value: 0 }, sides: { value: 0 }, hot: { value: 0 } },
      vertexShader: DECAL_VS, fragmentShader: DECAL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
    });
  }
  /** A draped polar patch: u = radial 0..1 (r0..r1), v = angle 0..1 (a0..a1). */
  function polarGeo(cx, cz, r0, r1, a0, a1, lift, fy) {
    // fine enough to follow canyons and dunes: a vertex every ~110 m along the radius and ~130 m round the arc
    const nr = RJ.clamp(Math.round((r1 - r0) / 110), 6, 34), na = RJ.clamp(Math.round(Math.abs(a1 - a0) * r1 / 130), 14, 72), pos = [], uv = [], idx = [];
    for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) {
      const r = r0 + (r1 - r0) * (i / nr), a = a0 + (a1 - a0) * (j / na), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      pos.push(x, fy != null ? fy : gnd(x, z) + lift, z); uv.push(i / nr, j / na);
    }
    for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const k = i * (na + 1) + j; idx.push(k, k + na + 1, k + 1, k + 1, k + na + 1, k + na + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeBoundingSphere(); return g;
  }
  /** A draped lane from a to b (u along, v across). */
  function laneGeo(ax, az, bx, bz, w, lift, fy) {
    const L = Math.hypot(bx - ax, bz - az) || 1, dx = (bx - ax) / L, dz = (bz - az) / L, px = -dz, pz = dx;
    const nl = RJ.clamp(Math.round(L / 90), 4, 90), nw = RJ.clamp(Math.round(w / 140), 3, 10), pos = [], uv = [], idx = [];
    for (let i = 0; i <= nl; i++) for (let j = 0; j <= nw; j++) {
      const s = i / nl, c = j / nw - 0.5, x = ax + dx * L * s + px * w * c, z = az + dz * L * s + pz * w * c;
      pos.push(x, fy != null ? fy : gnd(x, z) + lift, z); uv.push(s, j / nw);
    }
    for (let i = 0; i < nl; i++) for (let j = 0; j < nw; j++) { const k = i * (nw + 1) + j; idx.push(k, k + nw + 1, k + 1, k + 1, k + nw + 1, k + nw + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeBoundingSphere(); return g;
  }
  /**
   * Show where an attack lands. o: { shape: "circle"|"ring"|"cone"|"lane", pos, r, r0, yaw, half, to, w, dur, hold, color }
   * The patch fills from the centre (or the start of the lane) over `dur` seconds, flashes at the moment of impact,
   * stays `hold` seconds, then fades. Returns a handle: h.done(), h.prog (settable when dur is 0).
   */
  BB.tele = function (o) {
    const lift = o.lift != null ? o.lift : 9;
    let g;
    if (o.shape === "lane") g = laneGeo(o.pos.x, o.pos.z, o.to.x, o.to.z, o.w || 300, lift, o.y);
    else if (o.shape === "cone") g = polarGeo(o.pos.x, o.pos.z, o.r0 || 0, o.r, (o.yaw || 0) - (o.half || 0.5), (o.yaw || 0) + (o.half || 0.5), lift, o.y);
    else g = polarGeo(o.pos.x, o.pos.z, o.shape === "ring" ? o.r0 || o.r * 0.85 : 0, o.r, 0, TAU, lift, o.y);
    const m = new THREE.Mesh(g, decalMat(o.color || 0xff5a1e));
    m.frustumCulled = false; m.renderOrder = 6;
    m.material.uniforms.sides.value = o.shape === "lane" || o.shape === "cone" ? 1 : 0;
    RJ.scene.add(m);
    const h = { m, t: 0, dur: o.dur || 0, hold: o.hold != null ? o.hold : 0.35, prog: 0, fade: 0, dead: false, o };
    h.done = () => { if (!h.fade) h.fade = 0.0001; };
    BB.decals.push(h);
    return h;
  };
  function tickDecals(dt) {
    for (let i = BB.decals.length - 1; i >= 0; i--) {
      const h = BB.decals[i], U = h.m.material.uniforms;
      h.t += dt; U.time.value = h.t;
      if (h.dur > 0) h.prog = Math.min(1, h.t / h.dur);
      U.prog.value = h.prog;
      U.hot.value = h.prog >= 1 ? Math.max(0, 1 - (h.t - h.dur) / Math.max(0.1, h.hold)) : 0;
      if (h.dur > 0 && h.t > h.dur + h.hold && !h.fade) h.fade = 0.0001;
      if (h.fade) h.fade += dt;
      U.alpha.value = Math.min(1, h.t / 0.25) * (h.fade ? Math.max(0, 1 - h.fade / 0.4) : 1);
      if (h.fade > 0.4) { RJ.scene.remove(h.m); h.m.geometry.dispose(); h.m.material.dispose(); BB.decals.splice(i, 1); }
    }
  }

  /* ======================= VFX ======================= */
  const FXOK = () => RJ.fx && RJ.fx.fireP;
  /** Glowing blood: hot droplets in the beast's colour that spray from a wound and fall. */
  BB.ichor = function (p, color, n = 24, speed = 60) {
    if (!FXOK()) return;
    const c = new THREE.Color(color), k = lite() ? 0.5 : 1;
    for (let i = 0; i < n * k; i++) RJ.fx.fireP.spawn(p.x, p.y, p.z, R(speed), R(speed) + speed * 0.4, R(speed), 0.8 + Math.random() * 1.2, 6 + Math.random() * 6, 2, c.r * 1.2 + 0.2, c.g * 1.1 + 0.1, c.b + 0.05, 1, -28, 0.5);
    for (let i = 0; i < n * 0.4 * k; i++) RJ.fx.smokeP.spawn(p.x + R(8), p.y + R(8), p.z + R(8), R(10), 6 + R(6), R(10), 2 + Math.random() * 2, 14, 60, 0.12, 0.09, 0.08, 0.5, 1, 0.5);
  };
  /** A boss-sized blast: fireball, a fast shock shell, a light flash, shake and rumble scaled by distance. */
  BB.blast = function (p, s = 3, opts = {}) {
    if (!FXOK()) return;
    RJ.fx.explosion(p, Math.min(s, lite() ? 4 : 7), null);
    BB.shell(p, s * 45, 0.55, opts.color || 0xffc890);
    const cam = RJ.camera, d = cam ? cam.position.distanceTo(p) : 3000;
    const k = RJ.clamp(1.4 - d / (1800 + s * 500), 0, 1);
    if (k > 0 && RJ.camKick) RJ.camKick(k * Math.min(1.6, s * 0.35));
    if (k > 0.2) BB.rumble(k * 0.8, k, 220 + s * 40);
    if (opts.sound !== false && RJ.audio.explosion) RJ.audio.explosion(d * 0.6, Math.min(2.2, 0.6 + s * 0.2));
    if (opts.debris) BB.chunkBurst(p, Math.round(opts.debris), s * 6, opts);
  };
  /* shock shells: expanding additive spheres (air) */
  let SHELL_GEO = null;
  BB.shell = function (p, r, dur, color) {
    if (!SHELL_GEO) SHELL_GEO = new THREE.SphereGeometry(1, 20, 14);
    let s = BB.shells.find((x) => !x.on);
    if (!s) {
      if (BB.shells.length > 10) s = BB.shells[0];
      else { s = { m: new THREE.Mesh(SHELL_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.BackSide })) }; s.m.frustumCulled = false; BB.shells.push(s); RJ.scene.add(s.m); }
    }
    s.on = true; s.t = 0; s.dur = dur; s.r = r; s.m.position.copy(p); s.m.material.color.setHex(color || 0xffffff); s.m.visible = true;
  };
  function tickShells(dt) {
    for (const s of BB.shells) {
      if (!s.on) continue;
      s.t += dt; const k = s.t / s.dur;
      if (k >= 1) { s.on = false; s.m.visible = false; continue; }
      s.m.scale.setScalar(s.r * (0.15 + 0.85 * Math.sqrt(k))); s.m.material.opacity = 0.35 * (1 - k) * (1 - k);
    }
  }
  /* ground shockwave walls: a bright band of dust and heat that races outward from an impact */
  let WALL_GEO = null;
  BB.wave = function (p, r1, dur, color, h) {
    if (!WALL_GEO) { WALL_GEO = new THREE.CylinderGeometry(1, 1, 1, 64, 1, true); WALL_GEO.translate(0, 0.5, 0); }
    const mat = new THREE.ShaderMaterial({
      uniforms: { col: { value: new THREE.Color(color || 0xffc080) }, a: { value: 1 } },
      vertexShader: "varying float vy; void main(){ vy = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 col; uniform float a; varying float vy; void main(){ float k = pow(1.0 - vy, 2.2); gl_FragColor = vec4(col * (0.6 + k), k * a * 0.75); }",
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide
    });
    const m = new THREE.Mesh(WALL_GEO, mat); m.frustumCulled = false; m.position.set(p.x, gnd(p.x, p.z) - 5, p.z); RJ.scene.add(m);
    const w = { m, t: 0, dur, r1, h: h || 220, p: p.clone(), dustT: 0 };
    BB.walls.push(w); return w;
  };
  function tickWalls(dt) {
    for (let i = BB.walls.length - 1; i >= 0; i--) {
      const w = BB.walls[i]; w.t += dt; const k = w.t / w.dur;
      if (k >= 1) { RJ.scene.remove(w.m); w.m.material.dispose(); BB.walls.splice(i, 1); continue; }
      const r = Math.max(1, w.r1 * k); w.m.scale.set(r, w.h * (1 - k * 0.5), r); w.m.material.uniforms.a.value = 1 - k;
      if (FXOK() && (w.dustT -= dt) <= 0) {
        w.dustT = lite() ? 0.16 : 0.08;
        for (let j = 0; j < (lite() ? 5 : 10); j++) { const a = Math.random() * TAU, x = w.p.x + Math.sin(a) * r, z = w.p.z + Math.cos(a) * r; RJ.fx.smokeP.spawn(x, gnd(x, z) + 5, z, Math.sin(a) * 40, 25 + Math.random() * 30, Math.cos(a) * 40, 3 + Math.random() * 2, 30, 140, 0.55, 0.47, 0.38, 0.55, 1, 0.6); }
      }
    }
  }
  /* rock chunks: real meshes that fly, spin, trail smoke, bounce on the ground and settle */
  let CHUNK_GEOS = null, CHUNK_TEX = null;
  function crackTexture() {
    const c = document.createElement("canvas"); c.width = c.height = 128;
    const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = "#fff"; g.lineCap = "round";
    for (let k = 0; k < 9; k++) {
      let x = Math.random() * 128, y = Math.random() * 128; g.lineWidth = 1 + Math.random() * 3; g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 7; s++) { x += R(26); y += R(26); g.lineTo(x, y); }
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  BB.crackTex = () => CHUNK_TEX || (CHUNK_TEX = crackTexture());
  function chunkGeos() {
    if (CHUNK_GEOS) return CHUNK_GEOS;
    CHUNK_GEOS = [];
    for (let k = 0; k < 4; k++) {
      const g = new THREE.IcosahedronGeometry(1, k === 0 ? 1 : 0), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const s = 0.7 + Math.random() * 0.55; P.setXYZ(i, P.getX(i) * s * (k === 2 ? 1.5 : 1), P.getY(i) * s * (k === 3 ? 0.55 : 1), P.getZ(i) * s); }
      g.computeVertexNormals(); CHUNK_GEOS.push(g);
    }
    return CHUNK_GEOS;
  }
  BB.chunkMat = function (color, glow) {
    return new THREE.MeshStandardMaterial({ color: color || 0x2b2522, roughness: 0.92, metalness: 0.05, emissive: new THREE.Color(glow || 0xff5a14), emissiveMap: BB.crackTex(), emissiveIntensity: 1.2, flatShading: true });
  };
  /** Launch one chunk. o: { pos, vel, size, mat, life, trail: "fire"|"smoke"|null, spin } */
  BB.chunk = function (o) {
    const max = lite() ? 26 : 56;
    let c = BB.chunks.find((x) => !x.on);
    if (!c) {
      if (BB.chunks.length >= max) { c = BB.chunks.reduce((a, b) => (a.t > b.t ? a : b)); }
      else { c = { m: new THREE.Mesh(chunkGeos()[BB.chunks.length % 4], null) }; c.m.castShadow = true; c.m.frustumCulled = true; BB.chunks.push(c); RJ.scene.add(c.m); }
    }
    c.on = true; c.t = 0; c.life = o.life || 9; c.settled = false; c.bounces = 0;
    c.m.material = o.mat || (BB._defChunkMat || (BB._defChunkMat = BB.chunkMat()));
    c.m.position.copy(o.pos); c.v = (c.v || V3()).copy(o.vel || V3()); c.size = o.size || 30; c.m.scale.setScalar(c.size);
    c.spin = (c.spin || V3()).set(R(2), R(2), R(2)).multiplyScalar(o.spin != null ? o.spin : 1); c.trail = o.trail === undefined ? "smoke" : o.trail; c.fxT = 0;
    c.m.visible = true; c.onLand = o.onLand || null;
    return c;
  };
  BB.chunkBurst = function (p, n, speed, o = {}) {
    n = Math.round(n * (lite() ? 0.5 : 1));
    for (let i = 0; i < n; i++) {
      const d = tv.set(R(1), Math.random() * 0.9 + 0.25, R(1)).normalize();
      BB.chunk({ pos: p.clone().addScaledVector(d, (o.spread || 20) * Math.random()), vel: d.multiplyScalar(speed * (0.5 + Math.random())).add(o.vel || V3()), size: (o.size || 25) * (0.5 + Math.random()), mat: o.mat, trail: i % 2 ? "fire" : "smoke", life: o.life });
    }
  };
  function tickChunks(dt) {
    for (const c of BB.chunks) {
      if (!c.on) continue;
      c.t += dt;
      if (c.t > c.life) { c.m.scale.multiplyScalar(Math.max(0, 1 - dt * 2)); if (c.m.scale.x < c.size * 0.05) { c.on = false; c.m.visible = false; } continue; }
      if (c.settled) continue;
      c.v.y -= RJ.G0 * dt; c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.spin.x * dt; c.m.rotation.y += c.spin.y * dt; c.m.rotation.z += c.spin.z * dt;
      const g0 = gnd(c.m.position.x, c.m.position.z);
      if (c.trail && FXOK() && (c.fxT -= dt) <= 0) {
        c.fxT = lite() ? 0.12 : 0.06;
        if (c.trail === "fire") RJ.fx.fire(c.m.position, tv.copy(c.v).multiplyScalar(0.1), c.size * 0.8);
        RJ.fx.smoke(c.m.position, tv.copy(c.v).multiplyScalar(0.05), c.size * 0.9, 0.16, 3.5, 0.45);
      }
      if (c.m.position.y < g0 + c.size * 0.5) {
        c.m.position.y = g0 + c.size * 0.5;
        if (c.bounces === 0) {
          const sea = RJ.world.isWaterAt && RJ.world.isWaterAt(c.m.position.x, c.m.position.z);
          if (FXOK()) { if (sea) RJ.fx.splash(c.m.position, c.size / 10); else RJ.fx.dust(c.m.position, Math.min(4, c.size / 14)); }
          if (c.onLand) c.onLand(c);
        }
        c.bounces++;
        if (c.bounces > 2 || c.v.length() < 25) { c.settled = true; c.trail = null; if (c.life - c.t > 6) c.life = c.t + 6 + Math.random() * 4; }
        c.v.y = Math.abs(c.v.y) * 0.3; c.v.x *= 0.5; c.v.z *= 0.5; c.spin.multiplyScalar(0.5);
      }
    }
  }
  /** A column of fire that bursts from the ground (an eruption). Returns the handle; damage is the caller's job. */
  BB.eruption = function (p, h, dur, color, water) {
    const e = { p: p.clone(), h, dur, t: 0, fxT: 0, color: new THREE.Color(color || 0xff7a2a), water: !!water };
    e.p.y = gnd(p.x, p.z);
    BB.eruptions.push(e);
    if (e.water) { if (FXOK()) RJ.fx.splash(e.p, 7); if (RJ.audio.splash) RJ.audio.splash(RJ.camera ? RJ.camera.position.distanceTo(e.p) * 0.5 : 2000); BB.wave(e.p, h * 0.5, 1.2, 0xe8f6ff, 70); }
    else { BB.blast(tv.copy(e.p).setY(e.p.y + 20), 2.2, { sound: true }); BB.wave(e.p, h * 0.6, 1.2, color || 0xffa060, 90); }
    return e;
  };
  function tickEruptions(dt) {
    for (let i = BB.eruptions.length - 1; i >= 0; i--) {
      const e = BB.eruptions[i]; e.t += dt;
      if (e.t > e.dur + 3) { BB.eruptions.splice(i, 1); continue; }
      if (!FXOK() || e.t > e.dur || (e.fxT -= dt) > 0) continue;
      e.fxT = lite() ? 0.06 : 0.03;
      const k = 1 - e.t / e.dur, r = e.h * 0.08;
      if (e.water) {
        // a column of white water: spray that shoots up and falls back, mist at the base
        for (let j = 0; j < (lite() ? 4 : 8); j++) RJ.fx.smokeP.spawn(e.p.x + R(r), e.p.y + Math.random() * 0.2 * e.h, e.p.z + R(r), R(r * 0.5), e.h * (0.8 + Math.random() * 0.5) * k + 60, R(r * 0.5), 1.6 + Math.random(), r * 0.8, r * 3, 0.92, 0.96, 1, 0.75, -e.h * 0.35, 0.3);
        RJ.fx.smokeP.spawn(e.p.x + R(r * 2), e.p.y + 10, e.p.z + R(r * 2), R(30), 15, R(30), 4, r * 2, r * 7, 0.9, 0.94, 0.98, 0.4, 0, 0.5);
        continue;
      }
      for (let j = 0; j < (lite() ? 3 : 6); j++) {
        const y = Math.random() * 0.25 * e.h;
        RJ.fx.fireP.spawn(e.p.x + R(r), e.p.y + y, e.p.z + R(r), R(r * 0.4), e.h * (0.7 + Math.random() * 0.6) * k + 80, R(r * 0.4), 0.9 + Math.random() * 0.5, r * 0.9, r * 2.6, e.color.r * 1.2, e.color.g, e.color.b * 0.8 + 0.05, 1, -e.h * 0.25, 0.4);
      }
      RJ.fx.smokeP.spawn(e.p.x + R(r), e.p.y + e.h * (0.5 + Math.random() * 0.5), e.p.z + R(r), R(20), 50 + Math.random() * 40, R(20), 7 + Math.random() * 4, r * 2, r * 6, 0.1, 0.08, 0.07, 0.6, 1, 0.3);
    }
  }
  /** A tall, slow tower of dark smoke (burning arena). */
  BB.smokeTower = function (p, s = 1) {
    if (!FXOK()) return;
    for (let i = 0; i < (lite() ? 2 : 4); i++) {
      const d = 0.06 + Math.random() * 0.08;
      RJ.fx.smokeP.spawn(p.x + R(40 * s), p.y + R(20), p.z + R(40 * s), R(6) + RJ.fx.wind.x * 2, 28 + Math.random() * 30, R(6) + RJ.fx.wind.z * 2, 14 + Math.random() * 8, 60 * s, 260 * s, d * 1.3, d * 1.05, d, 0.55, 0.2, 0.05);
    }
  };
  /** Ground fire: a cluster of flames on the ground. */
  BB.groundFlame = function (p, s = 1, color) {
    if (!FXOK()) return;
    const c = color ? new THREE.Color(color) : null;
    for (let i = 0; i < (lite() ? 1 : 3); i++) {
      if (c) RJ.fx.fireP.spawn(p.x + R(30 * s), p.y + 4, p.z + R(30 * s), R(4), 30 + Math.random() * 40 * s, R(4), 0.8 + Math.random() * 0.8, 18 * s, 50 * s, c.r * 1.2, c.g, c.b * 0.6, 0.9, 5, 1.2);
      else RJ.fx.fire(tv.set(p.x + R(30 * s), p.y + 4, p.z + R(30 * s)), tv2.set(R(4), 30 + Math.random() * 40 * s, R(4)), 18 * s + Math.random() * 20 * s);
    }
  };

  /* ======================= FLY-THROUGH GATES (hero strikes) ======================= */
  let GATE_GEO = null;
  /** A glowing ring in the sky: fly through it (its plane, inside its radius) while it is open. */
  BB.gate = function (o) {
    if (!GATE_GEO) GATE_GEO = new THREE.TorusGeometry(1, 0.045, 8, 72);
    const g = new THREE.Group();
    const ring = new THREE.Mesh(GATE_GEO, new THREE.MeshBasicMaterial({ color: o.color || 0xffd24a, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    const ring2 = new THREE.Mesh(GATE_GEO, ring.material.clone()); ring2.material.opacity = 0.35;
    g.add(ring, ring2); ring.frustumCulled = ring2.frustumCulled = false; RJ.scene.add(g);
    const G = { g, ring, ring2, pos: o.pos.clone(), n: o.normal.clone().normalize(), r: o.r, t: 0, life: o.life || 6, on: true, passed: false, prev: null, label: o.label || "FLY THROUGH" };
    BB.gates.push(G); return G;
  };
  BB.gateCheck = function (G, pl) {
    if (!G || !G.on || !pl || !pl.alive) return false;
    const cur = pl.pos.clone();
    if (G.prev) {
      const d0 = tv.copy(G.prev).sub(G.pos).dot(G.n), d1 = tv.copy(cur).sub(G.pos).dot(G.n);
      if (d0 * d1 <= 0 && d0 !== d1) {
        const s = d0 / (d0 - d1), hit = tv2.copy(G.prev).lerp(cur, s);
        if (hit.distanceTo(G.pos) < G.r * 1.08) { G.passed = true; G.on = false; G.prev = null; return true; }
      }
    }
    G.prev = cur; return false;
  };
  BB.gateKill = function (G) { if (!G) return; G.on = false; G.dead = true; };
  function tickGates(dt) {
    for (let i = BB.gates.length - 1; i >= 0; i--) {
      const G = BB.gates[i]; G.t += dt;
      if (G.t > G.life) G.on = false;
      const fade = G.on ? Math.min(1, G.t / 0.3) : Math.max(0, (G.fadeK = (G.fadeK == null ? 1 : G.fadeK) - dt * (G.passed ? 1.2 : 3)));
      if (!G.on && fade <= 0) { RJ.scene.remove(G.g); BB.gates.splice(i, 1); continue; }
      G.g.position.copy(G.pos); G.g.quaternion.setFromUnitVectors(tv.set(0, 0, 1), G.n);
      const pulse = 1 + 0.06 * Math.sin(G.t * 8);
      G.ring.scale.setScalar(G.r * pulse * (G.passed ? 1 + (1 - fade) * 0.6 : 1)); G.ring2.scale.setScalar(G.r * (1.25 + 0.15 * Math.sin(G.t * 3)));
      G.ring.material.opacity = 0.95 * fade; G.ring2.material.opacity = 0.32 * fade;
    }
  }

  /* ======================= MOMENTS: slow motion, grade, rumble ======================= */
  BB.slow = { k: 1, want: 1, t: 0, until: 0 };
  /** Drop the world to `k` speed for `dur` real seconds, easing back over `out` seconds. */
  BB.slowmo = function (k, dur, out = 0.6, whoosh = true) {
    BB.slow.want = k; BB.slow.hold = dur; BB.slow.out = out; BB.slow.k = Math.min(BB.slow.k, 1);
    if (whoosh && RJ.beastScore) RJ.beastScore.whoosh(0.9);
  };
  function tickSlow(rdt) {
    const S = BB.slow;
    if (S.hold > 0) { S.hold -= rdt; S.k = RJ.damp(S.k, S.want, 14, rdt); }
    else S.k = Math.min(1, S.k + rdt / Math.max(0.05, S.out || 0.6) * (1 - S.want + 0.05));
    const m = RJ.game.mode; if (m && m.isBeast) m.timeScale = S.k;
  }
  /* colour grade: a base look per act (set by the beast) plus short punches (big hits) */
  BB.grade = { base: { exposure: 1, sat: 1, contrast: 1, tint: [1, 1, 1] }, cur: { exposure: 1, sat: 1, contrast: 1, tint: [1, 1, 1] }, punch: 0, punchTint: [1, 0.8, 0.6] };
  BB.setGrade = function (g) { Object.assign(BB.grade.base, g); };
  BB.punch = function (k, tint) { BB.grade.punch = Math.max(BB.grade.punch, k); if (tint) BB.grade.punchTint = tint; };
  function tickGrade(rdt) {
    const G = BB.grade, c = G.cur, b = G.base;
    c.exposure = RJ.damp(c.exposure, b.exposure, 0.8, rdt); c.sat = RJ.damp(c.sat, b.sat, 0.8, rdt); c.contrast = RJ.damp(c.contrast, b.contrast, 0.8, rdt);
    for (let i = 0; i < 3; i++) c.tint[i] = RJ.damp(c.tint[i], b.tint[i], 0.8, rdt);
    G.punch = Math.max(0, G.punch - rdt * 2.2);
  }
  const _g = { exposure: 1, sat: 1, contrast: 1, tint: [1, 1, 1], bloom: 0.6 };
  BB.gradeMod = function (g) {
    const m = RJ.game.mode;
    if (!m || !m.isBeast || RJ.state.mode !== "playing") return g;
    const c = BB.grade.cur, p = BB.grade.punch, pt = BB.grade.punchTint;
    _g.exposure = (g.exposure || 1) * c.exposure * (1 + p * 0.35);
    _g.sat = (g.sat || 1.05) * c.sat * (1 + p * 0.25);
    _g.contrast = (g.contrast || 1.04) * c.contrast * (1 + p * 0.08);
    const t = g.tint || [1, 1, 1];
    for (let i = 0; i < 3; i++) _g.tint[i] = t[i] * c.tint[i] * (1 + (pt[i] - 1) * p);
    _g.bloom = (g.bloom != null ? g.bloom : 0.6) * (1 + p * 0.8);
    return _g;
  };
  if (RJ.post) RJ.post.gradeMod = BB.gradeMod;
  BB.rumble = function (strong, weak, ms) { if (RJ.bfm && RJ.bfm.rumble) RJ.bfm.rumble(strong, weak, ms); };
  BB.flash = function (k, col) { const P = RJ.post && RJ.post.fx; if (!P) return; P.flash = Math.max(P.flash, k); P.flashCol = col || [1, 0.85, 0.6]; };
  BB.chroma = function (k) { const P = RJ.post && RJ.post.fx; if (P) P.chroma = Math.max(P.chroma, k); };

  /* ======================= DIRECTOR: scripted shots ======================= */
  /**
   * Run a sequence of shots. shots: [{ dur, cam(k, dt, outP, outQ, s) -> fov, start(s), focus }], opts: { onEnd, skippable, hold }
   * Shot times are real seconds. The HUD hides, the letterbox closes and (if skippable) a skip button shows.
   */
  BB.cine = function (shots, opts = {}) {
    BB.cineEnd(true);
    const total = shots.reduce((a, s) => a + s.dur, 0);
    const C = (BB.cur = { shots, opts, i: -1, t: 0, lt: 0, total, done: false });
    document.body.classList.add("bh-cine");
    if (opts.skippable) skipBtn(true);
    RJ.scriptCam((dt, P, Q, f, T) => {
      if (C.done) return 50;
      if (C.i < 0 || C.lt >= shots[C.i].dur) {
        if (C.i >= 0) C.lt -= shots[C.i].dur;
        C.i++;
        if (C.i >= shots.length) { BB.cineEnd(false); return 50; }
        const s = shots[C.i]; s.k = 0; if (s.start) s.start(s);
      }
      const s = shots[C.i];
      const k = RJ.clamp(C.lt / s.dur, 0, 1);
      const fov = s.cam(k, dt, P, Q, s) || 50;
      if (s.focus) T.focusD = P.distanceTo(s.focus());
      C.lt += dt; C.t += dt;
      return fov;
    }, total + 5);
    return C;
  };
  /** End the sequence: skipped = true runs onEnd(true) so the caller can jump to the end state. */
  BB.cineEnd = function (silent, skipped) {
    const C = BB.cur; if (!C || C.done) return;
    C.done = true; BB.cur = null;
    document.body.classList.remove("bh-cine"); skipBtn(false);
    RJ.scriptCam(null);
    if (!silent && C.opts.onEnd) C.opts.onEnd(!!skipped);
  };
  BB.skip = function () { const C = BB.cur; if (!C || !C.opts.skippable) return; if (C.opts.onSkip) C.opts.onSkip(); BB.cineEnd(false, true); };
  BB.active = () => !!BB.cur;
  function skipBtn(on) {
    let b = $("bh-skip");
    if (!b && on) { b = document.createElement("button"); b.id = "bh-skip"; b.textContent = "SKIP ▸"; b.onclick = () => BB.skip(); document.body.appendChild(b); }
    if (b) b.hidden = !on;
  }
  addEventListener("keydown", (e) => { if (BB.cur && BB.cur.opts.skippable && (e.code === "Enter" || e.code === "Space" || e.code === "Escape" || e.code === "KeyK")) { e.preventDefault(); e.stopPropagation(); BB.skip(); } }, true);
  /* shot helpers */
  const _m = new THREE.Matrix4(), _up = V3(0, 1, 0);
  BB.look = function (P, Q, from, at, roll) {
    P.copy(from); const gy = gnd(P.x, P.z) + 6; if (P.y < gy) P.y = gy;
    _m.lookAt(P, at, _up); Q.setFromRotationMatrix(_m);
    if (roll) Q.multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 0, 1), roll));
  };
  BB.ease = (k) => k * k * (3 - 2 * k);
  BB.easeOut = (k) => 1 - (1 - k) * (1 - k);

  /* ======================= OVERLAYS: cards, subtitles, prompts, labels ======================= */
  const CSS = `
  body.bh-cine #game-ui,body.bh-cine #beastbar,body.bh-cine #hud,body.bh-cine #rj-caption,body.bh-cine #howto,body.bh-cine #lever,body.bh-cine #touch{opacity:0!important;transition:opacity .4s;pointer-events:none}
  body.bh-mode #msg{top:clamp(205px,35%,420px)}
  #bh-lb{position:fixed;inset:0;pointer-events:none;z-index:40}
  #bh-lb::before,#bh-lb::after{content:"";position:absolute;left:0;right:0;height:0;background:#000;transition:height .7s cubic-bezier(.2,.7,.2,1)}
  #bh-lb::before{top:0}#bh-lb::after{bottom:0}
  body.bh-cine #bh-lb::before,body.bh-cine #bh-lb::after{height:10.5vh}
  #bh-skip{position:fixed;right:22px;bottom:calc(10.5vh + 14px);z-index:44;pointer-events:auto;background:rgba(0,0,0,.45);color:#fff;border:1px solid rgba(255,255,255,.35);border-radius:3px;font:600 12px/1 "Saira",system-ui,sans-serif;letter-spacing:.24em;padding:9px 14px;cursor:pointer}
  #bh-skip:hover{background:rgba(255,255,255,.15)}
  #bh-title{position:fixed;left:0;right:0;top:36%;text-align:center;z-index:42;pointer-events:none;color:#fff;font-family:"Saira",system-ui,sans-serif;opacity:0;transition:opacity .6s}
  #bh-title.on{opacity:1}
  #bh-title .ey{font:600 clamp(11px,1.5vw,15px)/1 "Saira",system-ui;letter-spacing:.6em;color:var(--bc,#ffb24a);text-transform:uppercase;margin-bottom:.9em}
  #bh-title .big{font-weight:800;font-size:clamp(44px,10vw,148px);line-height:.92;letter-spacing:.32em;text-indent:.32em;text-transform:uppercase;
    background:linear-gradient(180deg,#fff 0%,#ffe6c4 45%,var(--bc,#ffb24a) 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
    filter:drop-shadow(0 0 18px var(--bg,rgba(255,110,30,.55))) drop-shadow(0 3px 2px rgba(0,0,0,.6));transition:letter-spacing 4.5s cubic-bezier(.15,.7,.2,1),text-indent 4.5s cubic-bezier(.15,.7,.2,1)}
  #bh-title.on .big{letter-spacing:.12em;text-indent:.12em}
  #bh-title .sub{margin-top:.7em;font:500 italic clamp(14px,2vw,24px)/1.2 "Saira",system-ui;letter-spacing:.14em;color:#f4e6d4;text-shadow:0 2px 6px #000}
  #bh-title .tl{margin-top:.6em;color:var(--bc,#ffb24a);letter-spacing:.5em;font-size:clamp(12px,1.6vw,18px)}
  #bh-title .rule{width:0;height:1px;margin:.9em auto 0;background:linear-gradient(90deg,transparent,var(--bc,#ffb24a),transparent);transition:width 1.6s .3s}
  #bh-title.on .rule{width:min(520px,60vw)}
  #bh-sub{position:fixed;left:50%;bottom:calc(10.5vh + 18px);transform:translateX(-50%);max-width:min(860px,88vw);z-index:43;pointer-events:none;text-align:center;font:500 clamp(13px,1.7vw,19px)/1.45 "Saira",system-ui,sans-serif;color:#fff;text-shadow:0 1px 3px #000,0 0 10px #000;opacity:0;transition:opacity .35s}
  #bh-sub.on{opacity:1}
  #bh-sub b{color:var(--bc,#ffb24a);letter-spacing:.18em;font-size:.8em;margin-right:.6em}
  body:not(.bh-cine) #bh-sub{bottom:118px}
  #bh-prompt{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 175px);transform:translateX(-50%);z-index:30;pointer-events:none;text-align:center;font:700 clamp(15px,2.2vw,24px)/1.2 "Saira",system-ui,sans-serif;letter-spacing:.22em;color:#ffe08a;text-shadow:0 0 14px rgba(255,150,40,.9),0 2px 3px #000;opacity:0;transition:opacity .3s}
  #bh-prompt.on{opacity:1;animation:bhPulse 0.9s ease-in-out infinite}
  #bh-prompt small{display:block;font-size:.55em;letter-spacing:.3em;color:#fff;margin-top:.5em;opacity:.85}
  @keyframes bhPulse{50%{transform:translateX(-50%) scale(1.04)}}
  #bh-labels{position:fixed;inset:0;pointer-events:none;z-index:41}
  #bh-labels .wl{position:absolute;transform:translate(-50%,-50%);font:700 12px/1 "Saira",system-ui;letter-spacing:.22em;color:#ffd24a;text-shadow:0 0 6px #000,0 0 12px #000;white-space:nowrap;transition:opacity .3s}
  #bh-labels .wl i{display:block;margin:0 auto 7px;width:26px;height:26px;border:2px solid #ffd24a;transform:rotate(45deg);box-shadow:0 0 14px rgba(255,200,60,.9);animation:bhSpin 1.2s ease-in-out infinite}
  @keyframes bhSpin{50%{transform:rotate(45deg) scale(1.3)}}
  #bh-fade{position:fixed;inset:0;background:#000;z-index:45;pointer-events:none;opacity:0;transition:opacity .5s}
  #bh-fade.on{opacity:1}
  #beastbar{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 50px);transform:translateX(-50%);width:min(680px,88vw);z-index:6;pointer-events:none;font:600 13px/1.2 "Saira",system-ui,sans-serif;color:#ffe9d2;text-shadow:0 1px 3px #000}
  #beastbar .bb-top{display:flex;gap:12px;align-items:flex-end;justify-content:space-between}
  #beastbar .bb-nm{display:flex;flex-direction:column;gap:2px}
  #beastbar #bb-name{font-size:21px;letter-spacing:.2em;text-transform:uppercase;font-weight:800}
  #beastbar #bb-title{font-size:11px;letter-spacing:.16em;opacity:.75;font-style:italic;font-weight:500}
  #beastbar .bb-rt{text-align:right;display:flex;flex-direction:column;gap:3px;align-items:flex-end}
  #beastbar #bb-act{font-size:11px;letter-spacing:.28em;color:var(--bc,#ffb24a)}
  #beastbar #bb-tails{letter-spacing:.18em;font-size:14px;color:var(--bc,#ffb24a)}
  #beastbar #bb-tails s{opacity:.28;text-decoration:none}
  #beastbar .bb-bar{position:relative;height:13px;margin-top:6px;background:rgba(0,0,0,.6);border:1px solid rgba(255,220,180,.45);border-radius:2px;overflow:hidden;box-shadow:0 0 12px rgba(0,0,0,.5)}
  #beastbar .bb-bar i{position:absolute;left:0;top:0;bottom:0}
  #beastbar #bb-lag{background:#fff3d6;opacity:.85}
  #beastbar #bb-fill{background:linear-gradient(90deg,var(--b0,#ff3a10),var(--bc,#ffb24a));box-shadow:0 0 10px var(--bc,#ffb24a) inset}
  #beastbar .bb-mk{position:absolute;top:-3px;bottom:-3px;width:2px;background:rgba(255,255,255,.85);box-shadow:0 0 4px #000}
  #beastbar.hit .bb-bar{border-color:#fff}
  #beastbar.inv #bb-fill{filter:saturate(.2) brightness(1.4)}
  #beastbar .bb-wp{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:6px;min-height:18px}
  #beastbar .bb-wp span{font-size:10px;letter-spacing:.14em;padding:3px 7px;border:1px solid rgba(255,255,255,.25);border-radius:2px;background:rgba(0,0,0,.4);opacity:.75}
  #beastbar .bb-wp span.ex{border-color:#ffd24a;color:#ffd24a;opacity:1;box-shadow:0 0 8px rgba(255,200,60,.6)}
  #beastbar .bb-wp span.br{text-decoration:line-through;opacity:.35}
  #beastbar #bb-tell{margin-top:7px;text-align:center;color:#ffd24a;font-size:14px;letter-spacing:.08em;min-height:17px;text-shadow:0 0 8px rgba(0,0,0,.9),0 1px 2px #000}
  #beastbar #bb-tell.warn{color:#ff6a4a}
  #beastbar.dead{opacity:0;transition:opacity 2s}
  @media (max-width:640px){#beastbar #bb-name{font-size:16px}#beastbar .bb-wp{display:none}}`;
  function ensureDom() {
    if ($("bh-lb")) return;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    for (const id of ["bh-lb", "bh-title", "bh-sub", "bh-prompt", "bh-labels", "bh-fade"]) { const d = document.createElement("div"); d.id = id; document.body.appendChild(d); }
  }
  BB.ensureDom = ensureDom;
  BB.setColor = function (c) {
    ensureDom();
    const r = document.documentElement.style;
    const col = new THREE.Color(c), hsl = {}; col.getHSL(hsl);
    const light = new THREE.Color().setHSL(hsl.h, Math.min(1, hsl.s * 0.9 + 0.1), 0.62), dark = new THREE.Color().setHSL(hsl.h, 1, 0.42);
    r.setProperty("--bc", "#" + light.getHexString()); r.setProperty("--b0", "#" + dark.getHexString());
    r.setProperty("--bg", `rgba(${Math.round(col.r * 255)},${Math.round(col.g * 255)},${Math.round(col.b * 255)},.55)`);
  };
  let titleT = 0;
  /** Big title card: eyebrow, huge word, subtitle, a line of small print. */
  BB.title = function (big, sub, opts = {}) {
    ensureDom();
    const el = $("bh-title"); clearTimeout(titleT);
    el.style.top = opts.top || "36%";
    el.innerHTML = `${opts.eyebrow ? `<div class="ey">${opts.eyebrow}</div>` : ""}<div class="big" style="${opts.size ? "font-size:" + opts.size : ""}">${big}</div>${sub ? `<div class="sub">${sub}</div>` : ""}${opts.line ? `<div class="tl">${opts.line}</div>` : ""}<div class="rule"></div>`;
    el.classList.remove("on"); void el.offsetWidth; el.classList.add("on");
    titleT = setTimeout(() => el.classList.remove("on"), (opts.dur || 3.2) * 1000);
  };
  BB.titleOff = () => { const el = $("bh-title"); if (el) el.classList.remove("on"); };
  let subT = 0;
  BB.subtitle = function (who, text, dur = 4) {
    ensureDom(); const el = $("bh-sub"); clearTimeout(subT);
    el.innerHTML = (who ? `<b>${who}</b>` : "") + text; el.classList.add("on");
    subT = setTimeout(() => el.classList.remove("on"), dur * 1000);
  };
  BB.prompt = function (text, small) {
    ensureDom(); const el = $("bh-prompt");
    if (!text) { el.classList.remove("on"); return; }
    el.innerHTML = text + (small ? `<small>${small}</small>` : ""); el.classList.add("on");
  };
  // the death fade runs on its own wall-clock timer, so even if the game update crashes it can never leave the screen black
  let fadeTimer = 0;
  BB.fade = function (on) {
    ensureDom(); $("bh-fade").classList.toggle("on", !!on);
    clearTimeout(fadeTimer);
    if (on) fadeTimer = setTimeout(() => {
      if (!$("bh-fade").classList.contains("on")) return;
      $("bh-fade").classList.remove("on");
      const m = RJ.game && RJ.game.mode;
      let ok = true;
      try { if (m && m.beast && m.player && !m.player.alive && m.restartAct) m.restartAct(); }
      catch (e) { ok = false; console.warn("Beast Hunt respawn failed", e); }
      if (!ok && RJ.ui && RJ.ui.toast) RJ.ui.toast('Respawn failed. <button class="ghost small" onclick="location.reload()">Reload the game</button>', 60000);
    }, 6000);
  };
  /** World-anchored labels (weak points during the intro): items [{ pos(): Vector3, text }]; null clears. */
  BB.labels = function (items) { ensureDom(); BB._labels = items; if (!items) $("bh-labels").innerHTML = ""; };
  function tickLabels() {
    const items = BB._labels, el = $("bh-labels"); if (!el) return;
    if (!items) return;
    const cam = RJ.camera; if (!cam) return;
    if (el.children.length !== items.length) el.innerHTML = items.map(() => `<div class="wl"><i></i><span></span></div>`).join("");
    items.forEach((it, i) => {
      const d = el.children[i], p = tv.copy(it.pos()).project(cam), on = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1 && (!it.on || it.on());
      d.style.opacity = on ? 1 : 0;
      d.style.left = ((p.x + 1) / 2 * innerWidth) + "px"; d.style.top = ((1 - p.y) / 2 * innerHeight) + "px";
      d.lastChild.textContent = it.text;
    });
  }

  /* ======================= BOSS HUD ======================= */
  BB.bar = function (b) {
    ensureDom();
    let el = $("beastbar");
    if (!el) {
      el = document.createElement("div"); el.id = "beastbar";
      el.innerHTML = `<div class="bb-top"><div class="bb-nm"><b id="bb-name"></b><span id="bb-title"></span></div><div class="bb-rt"><span id="bb-tails"></span><span id="bb-act"></span></div></div>
        <div class="bb-bar"><i id="bb-lag"></i><i id="bb-fill"></i><span class="bb-mk" id="bb-mk1"></span><span class="bb-mk" id="bb-mk2"></span></div><div class="bb-wp" id="bb-wp"></div><div id="bb-tell"></div>`;
      document.body.appendChild(el);
    }
    return el;
  };
  /** Per frame: draws the bar for beast b (see beasts.js for the fields). */
  BB.barUpdate = function (b, show) {
    const el = BB.bar(b);
    el.hidden = !show; if (!show) return;
    el.classList.toggle("dead", !b.alive);
    const f = Math.max(0, b.hp / b.maxHp);
    b._lag = b._lag == null ? f : f > b._lag ? f : RJ.damp(b._lag, f, b._lagHold > 0 ? 0 : 2.2, 1 / 60);
    b._lagHold = Math.max(0, (b._lagHold || 0) - 1 / 60);
    $("bb-name").textContent = b.def.name; $("bb-title").textContent = b.def.title;
    const tails = b.tailState ? b.tailState() : [];
    $("bb-tails").innerHTML = tails.map((t) => (t ? "✦" : "<s>✦</s>")).join("");
    const actName = b.actName ? b.actName() : "";
    $("bb-act").textContent = !b.alive ? "SLAIN" : actName;
    $("bb-fill").style.width = (f * 100).toFixed(2) + "%"; $("bb-lag").style.width = (b._lag * 100).toFixed(2) + "%";
    const th = b.thresholds || [];
    for (let i = 0; i < 2; i++) { const mk = $("bb-mk" + (i + 1)); if (th[i] != null) { mk.style.left = (th[i] * 100) + "%"; mk.hidden = f < th[i]; } else mk.hidden = true; }
    el.classList.toggle("inv", !!b.invuln);
    if (b._hitT > 0) { b._hitT -= 1 / 60; el.classList.add("hit"); } else el.classList.remove("hit");
    const wp = b.weakList ? b.weakList() : [];
    const key = wp.map((w) => w.name + w.st).join("|");
    if (key !== el._wpKey) { el._wpKey = key; $("bb-wp").innerHTML = wp.map((w) => `<span class="${w.st}">${w.name.toUpperCase()}</span>`).join(""); }
    const tell = $("bb-tell"); const T = b.tellLine ? b.tellLine() : ["", false];
    tell.textContent = T[0]; tell.classList.toggle("warn", !!T[1]);
  };
  /** Damage numbers that float up from where a weak point was hit (drawn on the HUD canvas). */
  BB.pop = function (pos, n, crit) {
    BB.pops.push({ p: pos.clone(), n: Math.round(n), t: 0, crit: !!crit, dx: R(14) });
    if (BB.pops.length > 24) BB.pops.shift();
  };
  BB.drawPops = function (x, h) {
    const { proj, cam } = h;
    for (let i = BB.pops.length - 1; i >= 0; i--) {
      const q = BB.pops[i]; q.t += 1 / 60;
      if (q.t > 1.1) { BB.pops.splice(i, 1); continue; }
      const s = proj(q.p, cam); if (!s.on) continue;
      const a = 1 - Math.max(0, q.t - 0.6) / 0.5, rise = q.t * 46;
      x.save(); x.globalAlpha = a; x.font = `800 ${q.crit ? 22 : 15}px Saira, system-ui, sans-serif`; x.textAlign = "center";
      x.lineWidth = 3; x.strokeStyle = "rgba(0,0,0,.8)"; x.fillStyle = q.crit ? "#ffd24a" : "#ffffff";
      const tx = s.x + q.dx, ty = s.y - 22 - rise; x.strokeText(String(q.n), tx, ty); x.fillText(String(q.n), tx, ty);
      x.restore();
    }
  };

  /* ======================= PER FRAME / PER STEP ======================= */
  /** Simulation step (scaled time). */
  BB.update = function (dt) { tickDecals(dt); tickShells(dt); tickWalls(dt); tickChunks(dt); tickEruptions(dt); tickGates(dt); };
  let lastT = 0;
  /** Render frame (real time): slow motion, grade, labels. */
  BB.frame = function () {
    const now = performance.now(), rdt = RJ.clamp((now - (lastT || now)) / 1000, 0, 0.1); lastT = now;
    tickSlow(rdt); tickGrade(rdt); tickLabels();
  };
  BB.clear = function () {
    BB.cineEnd(true);
    for (const h of BB.decals) { RJ.scene.remove(h.m); h.m.geometry.dispose(); h.m.material.dispose(); } BB.decals.length = 0;
    for (const s of BB.shells) { s.on = false; s.m.visible = false; }
    for (const w of BB.walls) RJ.scene.remove(w.m); BB.walls.length = 0;
    for (const c of BB.chunks) { c.on = false; c.m.visible = false; }
    for (const G of BB.gates) RJ.scene.remove(G.g); BB.gates.length = 0;
    BB.eruptions.length = 0; BB.pops.length = 0;
    BB.slow.k = 1; BB.slow.want = 1; BB.slow.hold = 0;
    BB.grade.base = { exposure: 1, sat: 1, contrast: 1, tint: [1, 1, 1] }; BB.grade.cur = { exposure: 1, sat: 1, contrast: 1, tint: [1, 1, 1] }; BB.grade.punch = 0;
    BB.labels(null); BB.prompt(null); BB.titleOff(); BB.fade(false);
    const s = $("bh-sub"); if (s) s.classList.remove("on");
  };
  /** Hazard clean-up only (checkpoint restarts keep the pools). */
  BB.clearHazards = function () {
    for (const h of BB.decals) { RJ.scene.remove(h.m); h.m.geometry.dispose(); h.m.material.dispose(); } BB.decals.length = 0;
    for (const w of BB.walls) RJ.scene.remove(w.m); BB.walls.length = 0;
    for (const G of BB.gates) RJ.scene.remove(G.g); BB.gates.length = 0;
    BB.eruptions.length = 0;
  };
})(window.RJ);

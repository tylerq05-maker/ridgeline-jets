/* Jet City — hangar showrooms for the jet picker.
 * Ten scenes built in code: rooms, props, ground crew, weather, lighting and an ambient sound bed for each, plus a
 * trophy case filled from Beast Hunt and the Ace Campaign. Ground equipment, crew and some scenery are swapped for
 * downloaded models (assets/hangar/, see kit() and crewModel()) once those load; the code-built ones are the fallback.
 *   RJ.hangars.LIST              the ten scenes (id, name, icon, card colours)
 *   RJ.hangars.build(id, size)   → set { g, update(dt, t), bg, fog, key, hemi, rim, grade, maxR, ceil, mirror, flying, amb }
 *   RJ.hangars.ambient(kind)     start / stop the scene's sound bed (null stops)
 * Phones and the Low preset get a lighter version (smaller textures, fewer props and particles, no floor mirror). */
(function (RJ) {
  "use strict";
  const H = (RJ.hangars = {});
  const T = THREE, PI = Math.PI;

  H.LIST = [
    { id: "airbase", name: "Airbase Hangar", icon: "🛠️", c: ["#4a5a6e", "#10151c"] },
    { id: "carrier", name: "Carrier Deck", icon: "⚓", c: ["#f39a52", "#28365a"] },
    { id: "bunker", name: "Underground Bunker", icon: "🚨", c: ["#7a2a1a", "#120b0a"] },
    { id: "stealth", name: "Stealth Hangar", icon: "🌙", c: ["#24508a", "#04070d"] },
    { id: "desert", name: "Desert Flight Line", icon: "☀️", c: ["#f0c27a", "#5d9fd8"] },
    { id: "arctic", name: "Arctic Base", icon: "❄️", c: ["#e8f3fc", "#5f7f9c"] },
    { id: "scifi", name: "Sci-Fi Hangar", icon: "🛸", c: ["#00d8ff", "#1c0d44"] },
    { id: "jungle", name: "Jungle Island", icon: "🌴", c: ["#3c8a52", "#0c2620"] },
    { id: "cave", name: "Mountain Cave", icon: "⛰️", c: ["#7a6f64", "#181a1f"] },
    { id: "flying", name: "In Flight", icon: "✈️", c: ["#8cc0ff", "#f3f7ff"] }
  ];
  H.byId = (id) => H.LIST.find((h) => h.id === id) || H.LIST[0];

  /* ---------------- seeded random ---------------- */
  let seed = 1;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + (b - a) * rnd();
  const pick = (a) => a[Math.floor(rnd() * a.length)];

  /* ---------------- textures (canvas) ---------------- */
  let TS = 1024; // texture size, halved in the light version
  function cv(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; }
  function tex(c, rx, ry) { const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx || 1, ry || 1); t.anisotropy = 8; return t; }
  /** soft mottling: a tiny random grid scaled up with smoothing, blended over the base */
  function mottle(g, w, h, cells, alpha, mode, lo, hi) {
    const s = cv(cells, cells), sg = s.getContext("2d"), id = sg.createImageData(cells, cells);
    for (let i = 0; i < cells * cells; i++) { const v = (lo || 0) + rnd() * ((hi || 255) - (lo || 0)); id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = v; id.data[i * 4 + 3] = 255; }
    sg.putImageData(id, 0, 0);
    g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode || "overlay"; g.imageSmoothingEnabled = true; g.drawImage(s, 0, 0, w, h); g.restore();
  }
  function speckle(g, w, h, amt, tint) {
    const id = g.getImageData(0, 0, w, h), d = id.data;
    for (let i = 0; i < d.length; i += 4) { const v = (rnd() - 0.5) * amt; d[i] += v * (tint ? tint[0] : 1); d[i + 1] += v * (tint ? tint[1] : 1); d[i + 2] += v * (tint ? tint[2] : 1); }
    g.putImageData(id, 0, 0);
  }
  function panels(o) {
    o = o || {}; const W = o.w || TS, Hh = o.h || TS, c = cv(W, Hh), g = c.getContext("2d");
    g.fillStyle = o.base || "#6d747c"; g.fillRect(0, 0, W, Hh);
    if (o.corr) for (let x = 0; x < W; x += o.corr) { const gr = g.createLinearGradient(x, 0, x + o.corr, 0); gr.addColorStop(0, "rgba(0,0,0,0.22)"); gr.addColorStop(0.5, "rgba(255,255,255,0.12)"); gr.addColorStop(1, "rgba(0,0,0,0.22)"); g.fillStyle = gr; g.fillRect(x, 0, o.corr, Hh); }
    mottle(g, W, Hh, 16, 0.25); mottle(g, W, Hh, 64, 0.15);
    const px = o.px || 4, py = o.py || 2;
    for (let i = 0; i <= px; i++) { const x = (i / px) * W; g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(x - 1.5, 0, 3, Hh); if (o.rivets !== false) for (let y = 8; y < Hh; y += 22) { g.fillStyle = "rgba(0,0,0,0.45)"; g.beginPath(); g.arc(x + 7, y + 1, 2.6, 0, 7); g.fill(); g.fillStyle = "rgba(255,255,255,0.35)"; g.beginPath(); g.arc(x + 6.4, y, 1.6, 0, 7); g.fill(); } }
    for (let j = 0; j <= py; j++) { const y = (j / py) * Hh; g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, y - 1.5, W, 3); }
    if (o.streaks !== false) for (let i = 0; i < 26; i++) { const x = rnd() * W, w = rr(3, 18), gr = g.createLinearGradient(0, 0, 0, Hh * rr(0.2, 0.9)); gr.addColorStop(0, `rgba(${o.streakRgb || "40,30,20"},${rr(0.1, 0.3)})`); gr.addColorStop(1, `rgba(${o.streakRgb || "40,30,20"},0)`); g.fillStyle = gr; g.fillRect(x, 0, w, Hh); }
    speckle(g, W, Hh, o.speck || 14);
    return c;
  }
  function signC(lines, o) {
    o = o || {}; const W = o.w || 512, Hh = o.h || 256, c = cv(W, Hh), g = c.getContext("2d");
    g.fillStyle = o.bg || "#f2c230"; g.fillRect(0, 0, W, Hh);
    if (o.stripes) { g.save(); g.beginPath(); g.rect(0, 0, W, Hh); g.rect(18, 18, W - 36, Hh - 36); g.clip("evenodd"); for (let x = -Hh; x < W + Hh; x += 36) { g.fillStyle = "#111"; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 18, 0); g.lineTo(x + 18 - Hh, Hh); g.lineTo(x - Hh, Hh); g.fill(); } g.restore(); }
    g.fillStyle = o.fg || "#111"; g.textAlign = "center"; g.textBaseline = "middle";
    const n = lines.length; lines.forEach((t, i) => { const fs = (o.fs || 64) * (i === 0 ? 1 : 0.62); g.font = `800 ${fs}px Arial, Helvetica, sans-serif`; g.fillText(t, W / 2, Hh / 2 + (i - (n - 1) / 2) * (o.fs || 64) * 0.95); });
    if (!/rgba\(0,0,0,0\)/.test(o.bg || "")) { mottle(g, W, Hh, 32, 0.18); speckle(g, W, Hh, 10); }
    return c;
  }
  function stripesC() { const c = cv(256, 64), g = c.getContext("2d"); g.fillStyle = "#f2b81c"; g.fillRect(0, 0, 256, 64); g.fillStyle = "#151515"; for (let x = -64; x < 320; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 24, 0); g.lineTo(x - 40, 64); g.lineTo(x - 64, 64); g.fill(); } mottle(g, 256, 64, 16, 0.3); return c; }
  function gradC(stops, w, h, horiz) { const c = cv(w || 4, h || 256), g = c.getContext("2d"), gr = horiz ? g.createLinearGradient(0, 0, c.width, 0) : g.createLinearGradient(0, 0, 0, c.height); stops.forEach(([p, col]) => gr.addColorStop(p, col)); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); return c; }
  function softC(rgb, inner) { const c = cv(128), g = c.getContext("2d"), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${rgb},1)`); gr.addColorStop(inner || 0.35, `rgba(${rgb},0.5)`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return c; }
  function woodC(base) {
    const S = 512, c = cv(S), g = c.getContext("2d"); g.fillStyle = base || "#9a7448"; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 64) { g.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,255,255"},${rr(0.03, 0.12)})`; g.fillRect(0, y, S, 64); g.fillStyle = "rgba(0,0,0,0.5)"; g.fillRect(0, y, S, 3); for (let k = 0; k < 18; k++) { g.strokeStyle = `rgba(40,25,10,${rr(0.08, 0.25)})`; g.lineWidth = 1; g.beginPath(); const yy = y + rr(4, 60); g.moveTo(0, yy); g.bezierCurveTo(S * 0.3, yy + rr(-6, 6), S * 0.6, yy + rr(-6, 6), S, yy + rr(-4, 4)); g.stroke(); } }
    speckle(g, S, S, 16); return c;
  }
  function screenC(kind) {
    const c = cv(256, 160), g = c.getContext("2d"); g.fillStyle = "#03101a"; g.fillRect(0, 0, 256, 160);
    g.strokeStyle = "rgba(60,200,255,0.25)"; for (let x = 0; x < 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 160); g.stroke(); } for (let y = 0; y < 160; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    g.strokeStyle = kind === 1 ? "#ffb02e" : "#3cf0ff"; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 256; x += 4) { const y = 80 + Math.sin(x * 0.05 + rnd()) * 30 * rnd() + Math.sin(x * 0.013) * 20; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke();
    g.fillStyle = "#7fffb0"; g.font = "bold 14px monospace"; g.fillText("SYS " + (rnd() * 100 | 0) + "%  OK", 10, 18); g.fillText("HYD 3000 PSI", 10, 150);
    return c;
  }

  /* ---------------- materials & mesh helpers ---------------- */
  let G = null, LITE = false; // the group being built
  function std(c, o) { return new T.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.7, metalness: 0.1 }, o || {})); }
  function basic(c, o) { return new T.MeshBasicMaterial(Object.assign({ color: c }, o || {})); }
  function glow(c, k) { return new T.MeshStandardMaterial({ color: 0x111111, emissive: c, emissiveIntensity: k || 2, roughness: 0.4 }); }
  function add(m, x, y, z, p) { m.position.set(x || 0, y || 0, z || 0); (p || G).add(m); return m; }
  function mesh(geo, mat, x, y, z, p, sh) { const m = new T.Mesh(geo, mat); if (sh !== false) { m.castShadow = true; m.receiveShadow = true; } return add(m, x, y, z, p); }
  function box(w, h, d, mat, x, y, z, p, ry) { const m = mesh(new T.BoxGeometry(w, h, d), mat, x, y, z, p); if (ry) m.rotation.y = ry; return m; }
  function cyl(rt, rb, h, mat, x, y, z, p, seg) { return mesh(new T.CylinderGeometry(rt, rb, h, seg || 16), mat, x, y, z, p); }
  function grp(x, y, z, ry, p) { const g = new T.Group(); g.position.set(x || 0, y || 0, z || 0); g.rotation.y = ry || 0; (p || G).add(g); return g; }
  function plane(w, h, mat, x, y, z, p) { return mesh(new T.PlaneGeometry(w, h), mat, x, y, z, p, false); }
  function sign(lines, w, h, x, y, z, ry, o, p) { const m = plane(w, h, std(0xffffff, { map: tex(signC(lines, o)), roughness: 0.55 }), x, y, z, p); m.rotation.y = ry || 0; return m; }
  const UPV = new T.Vector3(0, 1, 0);

  /** a cone of light: additive, brightest at the lamp, fading out (no real volumetrics, but it reads in haze) */
  let beamTex = null;
  function beam(x, y, z, len, r0, r1, color, op, dir, p) {
    if (!beamTex) beamTex = tex(gradC([[0, "rgba(255,255,255,1)"], [0.35, "rgba(255,255,255,0.35)"], [1, "rgba(255,255,255,0)"]], 4, 256));
    const geo = new T.CylinderGeometry(r0, r1, len, 28, 1, true); geo.translate(0, -len / 2, 0);
    const m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: beamTex, color, transparent: true, opacity: op || 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
    m.position.set(x, y, z); if (dir) m.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), dir.clone().normalize());
    m.renderOrder = 5; (p || G).add(m); return m;
  }
  function sky(top, hor, bot, sunDir, sunCol, R) {
    const m = new T.Mesh(new T.SphereGeometry(R, 48, 24), new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new T.Color(top) }, hor: { value: new T.Color(hor) }, bot: { value: new T.Color(bot) }, sunDir: { value: sunDir.clone().normalize() }, sunCol: { value: new T.Color(sunCol) } },
      vertexShader: "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform vec3 top, hor, bot, sunDir, sunCol; varying vec3 vD; void main(){ vec3 d = normalize(vD); float h = d.y; vec3 c = h > 0.0 ? mix(hor, top, pow(max(h, 0.0), 0.5)) : mix(hor, bot, pow(max(-h, 0.0), 0.35)); float s = max(dot(d, sunDir), 0.0); c += sunCol * (pow(s, 900.0) * 2.2 + pow(s, 40.0) * 0.25 + pow(s, 6.0) * 0.1); gl_FragColor = vec4(c, 1.0); }"
    }));
    m.renderOrder = -10; G.add(m); LASTSKY = m; return m;
  }

  /* ---------------- animation registry ---------------- */
  let ANIM = [];
  const anim = (f) => ANIM.push(f);
  /* ---- big hangar events: each runs for `dur` seconds every a..b seconds (first one sooner) ----
     fn(k, dt) gets progress 0..1 every frame while running, and is always called once with k = 1 to tidy up. */
  let EVTS = [], LFX = null, FLY = [];
  function evt(name, a, b, dur, fn, first) { EVTS.push({ name, a, b, dur, fn, left: first != null ? first : rr(a, b) * 0.5, k: -1 }); }
  /** a flyable jet for fly-bys (built on first use, gear up, engines lit, kept out of H.dispose since its parts are shared) */
  function flyJet(parent, ids) {
    const id = ids.find((i) => RJ.AIRCRAFT && RJ.AIRCRAFT[i]) || "f16";
    const m = RJ.buildAircraft(id, null); if (RJ.lighting && m.userData.materials) RJ.lighting.untrack(m.userData.materials);
    m.traverse((o) => { if (o.name === "rjAcLights" || o.name === "rjLandingBeam") o.visible = false; if (o.isMesh) o.castShadow = true; });
    (m.userData.flames || []).forEach((f) => { f.flame.visible = true; f.glow.material.opacity = 0.9; });
    if (RJ.setGear) RJ.setGear(m, 0);
    m.visible = false; parent.add(m); FLY.push(m); return m;
  }
  /** forward is -z: heading 0 flies toward -z, PI/2 toward -x, -PI/2 toward +x */
  function aim(m, heading, pitch, roll) { m.rotation.set(0, 0, 0); m.rotateY(heading); m.rotateX(pitch || 0); m.rotateZ(roll || 0); }
  const sfx = (f) => { try { f(); } catch (e) { } };
  /** a rotating warning beacon + klaxon that runs as an event; dims the room lights while it spins */
  function alarmEvt(name, col, x, y, z, a, b, dur, first) {
    const lfx = LFX, l = new T.PointLight(col, 0, 90, 1.4); l.position.set(x, y - 1, z); G.add(l);
    const lm = basic(col); lm.color.multiplyScalar(0.25); mesh(new T.CylinderGeometry(0.45, 0.45, 0.7, 14), lm, x, y, z, null, false);
    let n = -1;
    evt(name, a, b, dur, (k) => {
      if (k >= 1) { l.intensity = 0; lfx.k = 1; lm.color.set(col).multiplyScalar(0.25); n = -1; return; }
      const c = k * dur * 1.5, on = c % 1 < 0.5;
      l.intensity = on ? 6 : 0.6; lm.color.set(col).multiplyScalar(on ? 2.5 : 0.25); lfx.k = 0.5;
      if ((c | 0) !== n) { n = c | 0; sfx(() => blip(760, 590, 0.45, 0.05, "square", 900)); }
    }, first);
  }

  /* ---------------- particles ---------------- */
  const softTex = {};
  function points(n, b, o) {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = rr(b[0], b[1]); pos[i * 3 + 1] = rr(b[2], b[3]); pos[i * 3 + 2] = rr(b[4], b[5]); const j = o.jit || 0; vel[i * 3] = o.v[0] + rr(-j, j); vel[i * 3 + 1] = o.v[1] + rr(-j, j) * (o.jy == null ? 1 : o.jy); vel[i * 3 + 2] = o.v[2] + rr(-j, j); }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    const key = o.rgb || "255,255,255"; softTex[key] = softTex[key] || tex(softC(key, o.inner));
    const m = new T.Points(geo, new T.PointsMaterial({ size: o.size || 0.1, map: softTex[key], transparent: true, opacity: o.op || 0.8, depthWrite: false, blending: o.add ? T.AdditiveBlending : T.NormalBlending, sizeAttenuation: true, fog: o.fog !== false }));
    // cap sprite size so a mote drifting past the camera can't become a screen-filling blob
    m.material.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <fog_vertex>", "#include <fog_vertex>\n gl_PointSize = min(gl_PointSize, 22.0);"); };
    m.frustumCulled = false; G.add(m);
    let t = 0;
    anim((dt) => {
      t += dt; const sw = o.swirl || 0;
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        pos[k] += (vel[k] + (sw ? Math.sin(t * 0.7 + i) * sw : 0)) * dt; pos[k + 1] += vel[k + 1] * dt; pos[k + 2] += (vel[k + 2] + (sw ? Math.cos(t * 0.5 + i * 1.3) * sw : 0)) * dt;
        if (pos[k] < b[0]) pos[k] += b[1] - b[0]; else if (pos[k] > b[1]) pos[k] -= b[1] - b[0];
        if (pos[k + 1] < b[2]) pos[k + 1] += b[3] - b[2]; else if (pos[k + 1] > b[3]) pos[k + 1] -= b[3] - b[2];
        if (pos[k + 2] < b[4]) pos[k + 2] += b[5] - b[4]; else if (pos[k + 2] > b[5]) pos[k + 2] -= b[5] - b[4];
      }
      geo.attributes.position.needsUpdate = true;
    });
    return m;
  }
  /** rain: short falling streaks (line segments) */
  function rain(n, b, speed, col, op, wind) {
    const pos = new Float32Array(n * 6), len = speed * 0.035;
    for (let i = 0; i < n; i++) { const x = rr(b[0], b[1]), y = rr(b[2], b[3]), z = rr(b[4], b[5]); pos.set([x, y, z, x + (wind || 0) * 0.03, y - len, z], i * 6); }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    const m = new T.LineSegments(geo, new T.LineBasicMaterial({ color: col || 0xaabbcc, transparent: true, opacity: op || 0.45, depthWrite: false }));
    m.frustumCulled = false; G.add(m);
    anim((dt) => {
      const dy = speed * dt, dx = (wind || 0) * dt;
      for (let i = 0; i < n; i++) { const k = i * 6; pos[k + 1] -= dy; pos[k + 4] -= dy; pos[k] += dx; pos[k + 3] += dx; if (pos[k + 1] < b[2]) { const x = rr(b[0], b[1]), z = rr(b[4], b[5]); pos[k] = x; pos[k + 3] = x + (wind || 0) * 0.03; pos[k + 1] = b[3]; pos[k + 4] = b[3] - len; pos[k + 2] = pos[k + 5] = z; } }
      geo.attributes.position.needsUpdate = true;
    });
    return m;
  }

  /* ---------------- people ---------------- */
  const SKIN = [0xe0b494, 0xc68b62, 0x8d5a3b, 0xf1c9a5, 0x6b432a];

  /* ---------------- props ---------------- */
  const wheelGeo = () => { const g = new T.CylinderGeometry(1, 1, 1, 20); g.rotateZ(PI / 2); return g; };
  function wheel(r, w, x, y, z, p) { const m = mesh(wheelGeo(), std(0x161616, { roughness: 0.9 }), x, y, z, p); m.scale.set(w, r, r); mesh(wheelGeo(), std(0x8a8f96, { metalness: 0.6, roughness: 0.4 }), x + Math.sign(x || 1) * w * 0.05, y, z, p).scale.set(w * 1.02, r * 0.55, r * 0.55); return m; }
  function beacon(x, y, z, p, col) {
    col = col || 0xffa000;
    const b = mesh(new T.CylinderGeometry(0.12, 0.14, 0.2, 12), glow(col, 3), x, y, z, p);
    const piv = grp(x, y, z, 0, p), cone = beam(0, 0, 0, 7, 0.1, 1.6, col, 0.08, new T.Vector3(1, -0.15, 0), piv);
    anim((dt) => { piv.rotation.y += dt * 4.5; });
    return b;
  }
  /* ---------------- downloaded props (Sketchfab, CC BY 4.0; credits in assets/CREDITS-A.md and on the main menu) ----------------
   * Every code-built prop below stays as the fallback. kit(obj, key) loads the prop's .glb on first use (i.e. when the
   * jet picker builds a hangar), then hides the procedural meshes and puts a clone of the model in their place, fitted
   * to the prop's footprint: `fit` is the axis that is scaled to `size` metres (x width, y height, z length, m = the
   * longest side), `yaw` turns the file's front to the procedural one (-z). The loaded scene is shared by every copy. */
  const KIT_DIR = "assets/hangar/";
  const KIT = {
    tug: { f: "tug.glb", fit: "x", size: 1.9, yaw: 0, credit: "Aircraft_Tug by Chukk007" },
    fuel: { f: "fuel.glb", fit: "z", size: 8.2, yaw: PI, credit: "Ural ATZ-5-4320 Fuel truck by Hsu.Pei.Ge" },
    fire: { f: "fire.glb", fit: "z", size: 9.2, yaw: -PI / 2, credit: "Low Poly Fire Truck by jg-3d" },
    gpu: { f: "gpu.glb", fit: "m", size: 2.6, yaw: PI / 2, credit: "GPU (Airport Ground Power Unit) by omri_ha_muglob" },
    toolcart: { f: "toolcart.glb", fit: "y", size: 1.1, yaw: PI, credit: "[Free] Drawer Tool Cart (Used) by rprispil" },
    trolley: { f: "trolley.glb", fit: "m", size: 5.2, yaw: PI / 2, credit: "cart with R-27ET A-A soviet missiles by Tiltow" },
    ladder: { f: "ladder.glb", fit: "y", size: 3.2, yaw: 0, credit: "Mig-31 Boarding Ladder by guifly" },
    stairs: { f: "stairs.glb", fit: "y", size: 4.2, yaw: PI, credit: "Unmotorised airstairs (less detailed) by ilikechesburgers131" },
    crate: { f: "crate.glb", fit: "x", size: 1.1, yaw: 0, credit: "Wooden Crate by Memorie" },
    barrel: { f: "barrel.glb", fit: "y", size: 0.9, yaw: 0, credit: "Barrel by blackalder" },
    palm: { f: "palm.glb", fit: "y", size: 12, yaw: 0, credit: "Realistic Palm Tree Low Poly by hamzaunity3d" },
    plant: { f: "plant.glb", fit: "m", size: 2.4, yaw: 0, credit: "Tropical Plant by alint" },
    radar: { f: "radar.glb", fit: "y", size: 2.6, yaw: 0, credit: "Low-Poly Radar Dish by joe_carrot" },
    truck: { f: "truck.glb", fit: "z", size: 7.2, yaw: PI, credit: "Ural 4320 by davidbroutian" },
  };
  H.KIT = KIT;
  const kitP = {};
  /** the model, normalised once: front -z, centred on x/z, standing on y = 0, 1 unit along its fit axis */
  function kitLoad(key) {
    if (kitP[key]) return kitP[key];
    const d = KIT[key];
    return (kitP[key] = RJ.models.load(KIT_DIR + d.f).then((scene) => {
      const inner = new T.Group(); inner.add(scene); inner.rotation.y = d.yaw || 0; inner.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(inner), s = b.getSize(new T.Vector3());
      const L = d.fit === "m" ? Math.max(s.x, s.z) : s[d.fit];
      const tpl = new T.Group(), k = 1 / (L || 1); tpl.add(inner);
      inner.scale.setScalar(k); inner.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k, -(b.min.z + b.max.z) / 2 * k);
      scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; const ms = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of ms) if (m && m.metalness > 0.6 && !m.metalnessMap) m.metalness = 0.6; } });
      const dims = s.multiplyScalar(k); let odd = key === "crew" || !H.kitb;
      tpl.traverse((o) => { if (o.isMesh && (o.isSkinnedMesh || Array.isArray(o.material) || !o.geometry.attributes.normal)) odd = true; });
      if (!odd) { // some files are hundreds of little parts (the fuel truck: 386): one mesh per material from here on
        const w = new T.Group(); w.add(H.kitb.weld(tpl, true)); w.traverse((o) => { if (o.isMesh) o.receiveShadow = true; }); tpl.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); w.userData.dims = dims; return w; }
      tpl.userData.dims = dims;
      return tpl;
    }));
  }
  /** swap a code-built prop for its model once loaded. obj: the prop's group (or a single mesh). o.size overrides the fit size. */
  function kit(obj, key, o) {
    if (!obj || !RJ.models || !RJ.models.load) return obj;
    const d = KIT[key], size = (o && o.size) || d.size, shadow = !LITE;
    kitLoad(key).then((tpl) => {
      const c = tpl.clone(); c.userData.kit = key; c.scale.setScalar(size);
      c.traverse((m) => { if (m.isMesh) m.castShadow = shadow; });
      if (o && o.tint != null) c.traverse((m) => { if (m.isMesh && !m.userData.kitTint) { m.material = m.material.clone(); m.material.color.multiply(new T.Color(o.tint)); m.userData.kitTint = true; } });
      if (obj.isGroup) { for (const ch of obj.children) ch.visible = false; obj.add(c); if (o && o.y != null) c.position.y = o.y; }
      else if (obj.parent) { c.position.copy(obj.position); c.position.y = (o && o.y) || 0; c.rotation.y = obj.rotation.y; obj.parent.add(c); obj.visible = false; }
      if (o && o.then) o.then(c);
    }, (e) => { if (!kit.warned) { kit.warned = true; console.warn("hangar props: model failed, keeping the built-in props", e); } });
    return obj;
  }
  function toolCart(x, z, ry, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0xc0242a, { metalness: 0.5, roughness: 0.35 });
    box(1.1, 0.85, 0.55, m, 0, 0.6, 0, g);
    for (let i = 0; i < 4; i++) { box(1.0, 0.012, 0.02, std(0x222222), 0, 0.3 + i * 0.18, 0.28, g); box(0.3, 0.03, 0.03, std(0xb8bcc2, { metalness: 0.9, roughness: 0.2 }), 0, 0.35 + i * 0.18, 0.29, g); }
    box(1.15, 0.05, 0.6, std(0x2a2a2a, { roughness: 0.9 }), 0, 1.05, 0, g);
    cyl(0.02, 0.02, 0.7, std(0xb8bcc2, { metalness: 0.9, roughness: 0.2 }), 0.62, 0.95, 0, g, 8).rotation.x = PI / 2;
    for (const [sx, sz] of [[-0.45, -0.2], [0.45, -0.2], [-0.45, 0.2], [0.45, 0.2]]) wheel(0.08, 0.05, sx, 0.08, sz, g);
    box(0.35, 0.08, 0.15, std(0x3a5fd0), -0.2, 1.12, 0, g); box(0.25, 0.05, 0.05, std(0xaaaaaa, { metalness: 0.9, roughness: 0.3 }), 0.25, 1.1, 0.1, g, 0.6);
    return kit(g, "toolcart");
  }
  function tug(x, z, ry, col) {
    const g = grp(x, 0, z, ry), paint = std(col || 0xe0b21c, { metalness: 0.3, roughness: 0.45 }), dark = std(0x1d1f22, { roughness: 0.7 });
    box(1.9, 0.7, 3.6, paint, 0, 0.75, 0, g);
    box(1.95, 0.25, 3.7, dark, 0, 0.42, 0, g);
    box(1.6, 0.9, 1.2, paint, 0, 1.5, -0.8, g);
    box(1.5, 0.6, 0.02, std(0x88aacc, { metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.55 }), 0, 1.6, -0.19, g);
    box(0.5, 0.15, 0.15, std(0x555555, { metalness: 0.8 }), 0, 0.5, 1.95, g);
    for (const [sx, sz] of [[-0.95, -1.15], [0.95, -1.15], [-0.95, 1.15], [0.95, 1.15]]) wheel(0.45, 0.4, sx, 0.45, sz, g);
    box(1.6, 0.4, 0.04, new T.MeshStandardMaterial({ map: tex(stripesC()), roughness: 0.5 }), 0, 0.75, 1.82, g);
    beacon(0, 2.05, -0.8, g);
    return kit(g, "tug");
  }
  function fuelTruck(x, z, ry, col) {
    const g = grp(x, 0, z, ry), paint = std(col || 0x5b6648, { roughness: 0.6, metalness: 0.2 }), dark = std(0x1b1c1e, { roughness: 0.8 }), alu = std(0xc8ccd2, { metalness: 0.85, roughness: 0.3 });
    box(2.3, 2.0, 2.0, paint, 0, 1.6, -3.6, g);
    box(2.1, 0.7, 0.04, std(0x8fb0cc, { metalness: 0.9, roughness: 0.05 }), 0, 2.1, -4.61, g);
    box(2.4, 0.3, 8.8, dark, 0, 0.75, 0, g);
    const tank = cyl(1.15, 1.15, 5.8, alu, 0, 2.05, 0.9, g, 28); tank.rotation.x = PI / 2;
    for (let i = -2; i <= 2; i++) { const r = mesh(new T.TorusGeometry(1.17, 0.05, 6, 28), std(0x8a8f96, { metalness: 0.7 }), 0, 2.05, 0.9 + i * 1.3, g); }
    mesh(new T.SphereGeometry(1.15, 20, 12, 0, PI * 2, 0, PI / 2), alu, 0, 2.05, 3.8, g).rotation.x = PI / 2;
    box(0.6, 0.06, 4.8, std(0x777777, { metalness: 0.7 }), 0, 3.24, 0.9, g);
    const reel = mesh(new T.TorusGeometry(0.4, 0.12, 8, 20), std(0x111111, { roughness: 0.9 }), 1.25, 1.2, 3.6, g); reel.rotation.y = PI / 2;
    for (const sz of [-3.6, 1.4, 2.9]) { wheel(0.55, 0.45, -1.1, 0.55, sz, g); wheel(0.55, 0.45, 1.1, 0.55, sz, g); }
    sign(["FLAMMABLE", "JP-8"], 1.4, 0.6, 1.17, 2.0, 0.9, PI / 2, { bg: "#c8281e", fg: "#fff", fs: 70 }, g);
    sign(["FLAMMABLE", "JP-8"], 1.4, 0.6, -1.17, 2.0, 0.9, -PI / 2, { bg: "#c8281e", fg: "#fff", fs: 70 }, g);
    beacon(0, 2.75, -3.6, g);
    return kit(g, "fuel");
  }
  function ladder(x, z, ry, h, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0xe8c21c, { metalness: 0.4, roughness: 0.45 });
    for (const sx of [-0.35, 0.35]) { const r = cyl(0.03, 0.03, h * 1.08, m, sx, h * 0.52, 0, g, 8); r.rotation.x = -0.32; }
    const n = Math.round(h / 0.3);
    for (let i = 1; i < n; i++) { const y = i * 0.3, zz = -Math.tan(0.32) * (y - h * 0.52); box(0.7, 0.03, 0.12, std(0x777777, { metalness: 0.7 }), 0, y, zz, g); }
    box(0.8, 0.05, 0.6, std(0x666666, { metalness: 0.7 }), 0, h, -Math.tan(0.32) * (h * 0.48), g);
    for (const sx of [-0.4, 0.4]) wheel(0.08, 0.05, sx, 0.08, 0.6, g);
    return kit(g, "ladder", { size: h * 1.05 });
  }
  function crate(x, z, ry, s, y, stencil) {
    const c = cv(256), g = c.getContext("2d"); g.drawImage(woodC(pick(["#8a6a42", "#7d6844", "#5f6a3e"])), 0, 0, 256, 256);
    g.strokeStyle = "rgba(20,12,4,0.8)"; g.lineWidth = 14; g.strokeRect(7, 7, 242, 242); g.beginPath(); g.moveTo(7, 7); g.lineTo(249, 249); g.stroke();
    if (stencil !== false) { g.fillStyle = "rgba(240,235,220,0.75)"; g.font = "bold 30px monospace"; g.textAlign = "center"; g.fillText(pick(["AMMO 20MM", "FRAGILE", "SPARES", "AVIONICS", "RJ-07", "LOX", "TOOLS"]), 128, 135); }
    const m = mesh(new T.BoxGeometry(s, s * 0.8, s), std(0xffffff, { map: tex(c), roughness: 0.85 }), x, (y || 0) + s * 0.4, z); m.rotation.y = ry || 0; return kit(m, "crate", { size: s, y: y || 0 });
  }
  function cone(x, z) { const g = grp(x, 0, z, 0); box(0.38, 0.04, 0.38, std(0x222222), 0, 0.02, 0, g); cyl(0.03, 0.15, 0.7, std(0xff5a12, { roughness: 0.5 }), 0, 0.38, 0, g, 12); cyl(0.075, 0.1, 0.12, std(0xffffff, { roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.15 }), 0, 0.45, 0, g, 12); return g; }
  function missile(x, y, z, len, p, col) {
    const g = grp(x, y, z, 0, p), body = std(col || 0xe8e8e4, { roughness: 0.35, metalness: 0.2 });
    const b = cyl(0.09, 0.09, len, body, 0, 0, 0, g, 14); b.rotation.x = PI / 2;
    const n = cyl(0.0, 0.09, 0.35, std(0x6e6a5e, { roughness: 0.3 }), 0, 0, -len / 2 - 0.17, g, 14); n.rotation.x = -PI / 2;
    for (let i = 0; i < 4; i++) { const f = box(0.42, 0.01, 0.28, body, 0, 0, len / 2 - 0.2, g); f.rotation.z = (i / 4) * PI; const f2 = box(0.3, 0.01, 0.16, body, 0, 0, -len / 2 + 0.6, g); f2.rotation.z = (i / 4) * PI; }
    box(0.19, 0.035, 0.12, std(0xd4b21a), 0, 0, -len / 2 + 0.9, g);
    return g;
  }
  function missileRack(x, z, ry, n) {
    const g = grp(x, 0, z, ry), m = std(0x3c4a3a, { metalness: 0.5, roughness: 0.55 });
    for (const sx of [-1.4, 1.4]) { box(0.1, 1.6, 0.1, m, sx, 0.8, -1.6, g); box(0.1, 1.6, 0.1, m, sx, 0.8, 1.6, g); box(0.1, 0.1, 3.3, m, sx, 0.05, 0, g); }
    for (const y of [0.5, 1.1]) for (const zz of [-1.6, 1.6]) box(2.9, 0.08, 0.1, m, 0, y, zz, g);
    for (let i = 0; i < (n || 6); i++) missile(-1.0 + (i % 3) * 1.0, i < 3 ? 0.65 : 1.25, 0, 3.4, g);
    sign(["DANGER", "EXPLOSIVES"], 1.2, 0.6, 0, 1.75, 1.66, 0, { stripes: true, fs: 64 }, g);
    for (const sx of [-1.2, 1.2]) wheel(0.18, 0.1, sx, 0.18, -1.3, g);
    return kit(g, "trolley");
  }
  function screenCart(x, z, ry) {
    const g = grp(x, 0, z, ry), m = std(0x2a2e33, { metalness: 0.5, roughness: 0.5 });
    box(0.8, 1.0, 0.6, m, 0, 0.6, 0, g); cyl(0.03, 0.03, 0.6, m, 0, 1.35, 0, g, 6);
    box(0.75, 0.48, 0.05, m, 0, 1.75, 0, g);
    const sc = plane(0.68, 0.42, new T.MeshBasicMaterial({ map: tex(screenC(rnd() < 0.5 ? 0 : 1)), toneMapped: false }), 0, 1.75, 0.03, g);
    for (const [sx, sz] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) wheel(0.07, 0.05, sx, 0.07, sz, g);
    const cable = mesh(new T.TorusGeometry(0.5, 0.02, 6, 24, PI), std(0x111111), 0.2, 0.0, 0.8, g); cable.rotation.x = PI / 2;
    return g;
  }
  function genset(x, z, ry, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0x6c7a4e, { metalness: 0.3, roughness: 0.6 });
    box(1.6, 1.3, 2.6, m, 0, 0.85, 0, g); box(1.7, 0.2, 2.7, std(0x222222), 0, 0.12, 0, g);
    for (let i = 0; i < 8; i++) box(1.62, 0.04, 0.02, std(0x1c1c1c), 0, 0.5 + i * 0.1, 1.31, g);
    cyl(0.07, 0.07, 0.8, std(0x333333, { metalness: 0.8 }), 0.5, 1.9, -0.8, g, 10);
    if (!LITE) points(12, [x + 0.3, x + 0.9, 2.2, 5, z - 1.2, z - 0.4], { v: [0.1, 0.5, 0], jit: 0.15, size: 0.8, rgb: "90,90,90", op: 0.25 });
    return kit(g, "gpu");
  }
  function sandbags(x, z, ry, len, rows) {
    const g = grp(x, 0, z, ry), m = std(0xb39d6e, { roughness: 0.95 }), geo = new T.SphereGeometry(0.5, 12, 8);
    for (let r = 0; r < rows; r++) for (let i = 0; i < len; i++) { const b = new T.Mesh(geo, m); b.scale.set(0.62, 0.28, 0.36); b.position.set(i * 0.62 + (r % 2) * 0.31 - len * 0.31, 0.14 + r * 0.25, 0); b.rotation.y = rr(-0.08, 0.08); b.castShadow = b.receiveShadow = true; g.add(b); }
    return g;
  }
  function palm(x, z, h, lean, p) {
    const g = grp(x, 0, z, rnd() * PI * 2, p), bark = std(0x7a6248, { roughness: 0.95, map: tex(woodC("#7a6248")) });
    const segs = 9; let px = 0, py = 0;
    for (let i = 0; i < segs; i++) { const t = i / segs, nx = Math.pow((i + 1) / segs, 2) * lean, ny = ((i + 1) / segs) * h; const len = Math.hypot(nx - px, ny - py); const s = cyl(0.22 - t * 0.08, 0.26 - t * 0.08, len, bark, (px + nx) / 2, (py + ny) / 2, 0, g, 10); s.rotation.z = -Math.atan2(nx - px, ny - py); px = nx; py = ny; }
    const crown = grp(px, py, 0, 0, g);
    if (!H._leaf) { const c = cv(256, 64), gg = c.getContext("2d"); gg.fillStyle = "#3b7a2c"; gg.beginPath(); gg.moveTo(0, 32); for (let i = 0; i <= 24; i++) { const xx = i / 24 * 256, w = Math.sin(i / 24 * PI) * 30; gg.lineTo(xx, 32 - w); gg.lineTo(xx + 5, 32 - w * 0.2); } for (let i = 24; i >= 0; i--) { const xx = i / 24 * 256, w = Math.sin(i / 24 * PI) * 30; gg.lineTo(xx + 5, 32 + w * 0.2); gg.lineTo(xx, 32 + w); } gg.fill(); gg.strokeStyle = "#a6b84a"; gg.lineWidth = 2; gg.beginPath(); gg.moveTo(0, 32); gg.lineTo(256, 32); gg.stroke(); H._leaf = c; }
    const lm = new T.MeshStandardMaterial({ map: tex(H._leaf), alphaTest: 0.4, side: T.DoubleSide, roughness: 0.8 });
    const fronds = [];
    for (let i = 0; i < 9; i++) {
      const geo = new T.PlaneGeometry(4.2, 1.2, 8, 1); const pa = geo.attributes.position;
      for (let k = 0; k < pa.count; k++) { const xx = pa.getX(k) + 2.1; pa.setX(k, xx); pa.setZ(k, -0.09 * xx * xx); }
      geo.rotateX(-PI / 2); geo.computeVertexNormals();
      const f = new T.Mesh(geo, lm); f.castShadow = true; const piv = grp(0, 0, 0, (i / 9) * PI * 2 + rr(-0.2, 0.2), crown); f.rotation.x = rr(-0.1, 0.1); f.rotation.z = rr(0.15, 0.5); piv.add(f); fronds.push(f);
    }
    for (let i = 0; i < 4; i++) mesh(new T.SphereGeometry(0.17, 8, 6), std(0x5a4a20), rr(-0.3, 0.3), -0.3, rr(-0.3, 0.3), crown);
    const ph = rnd() * 6; anim((dt, t) => { crown.rotation.z = Math.sin(t * 0.8 + ph) * 0.05; for (let i = 0; i < fronds.length; i++) fronds[i].rotation.z = 0.3 + Math.sin(t * 1.6 + i + ph) * 0.06; });
    return kit(g, "palm", { size: h * 1.05, then: (c) => { c.rotation.y = Math.random() * 6; anim((dt, t) => { c.rotation.z = Math.sin(t * 0.8 + ph) * 0.015; }); } });
  }
  function jeep(x, z, ry, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0x4e5a3a, { roughness: 0.75 }), dark = std(0x1a1a1a, { roughness: 0.8 });
    box(1.8, 0.7, 3.8, m, 0, 0.95, 0, g); box(1.75, 0.35, 1.3, m, 0, 1.45, -1.2, g);
    box(1.6, 0.6, 0.05, std(0x88aacc, { metalness: 0.8, roughness: 0.1, transparent: true, opacity: 0.5 }), 0, 1.6, -0.3, g).rotation.x = -0.3;
    for (const [sx, sz] of [[-0.9, -1.3], [0.9, -1.3], [-0.9, 1.3], [0.9, 1.3]]) wheel(0.42, 0.32, sx, 0.42, sz, g);
    wheel(0.42, 0.3, 0, 1.2, 1.95, g).rotation.x = PI / 2;
    box(0.5, 0.2, 0.04, glow(0xfff2c0, 1.2), -0.55, 1.0, -1.91, g); box(0.5, 0.2, 0.04, glow(0xfff2c0, 1.2), 0.55, 1.0, -1.91, g);
    return kit(g, "truck");
  }
  function heater(x, z, ry, light) {
    const g = grp(x, 0, z, ry), m = std(0x2a2c30, { metalness: 0.5, roughness: 0.5 });
    box(1.0, 0.9, 1.4, m, 0, 0.6, 0, g); cyl(0.42, 0.42, 0.4, m, 0, 0.9, -0.85, g, 20).rotation.x = PI / 2;
    const coil = mesh(new T.CircleGeometry(0.38, 24), glow(0xff5a10, 3), 0, 0.9, -1.06, g, false); coil.rotation.y = PI;
    for (let i = 0; i < 5; i++) { const r = mesh(new T.TorusGeometry(0.08 + i * 0.065, 0.012, 4, 24), std(0x111111), 0, 0.9, -1.07, g); }
    for (const sx of [-0.4, 0.4]) wheel(0.14, 0.08, sx, 0.14, 0.5, g);
    if (light) { const L = new T.PointLight(0xff7a30, 1.2, 14, 2); L.position.set(0, 1.0, -2); g.add(L); anim((dt, t) => { L.intensity = 1.1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 3.1) * 0.1; }); }
    return g;
  }
  function robotArm(x, z, ry, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0xe8ecf0, { metalness: 0.4, roughness: 0.3 }), j = std(0x22262c, { metalness: 0.7, roughness: 0.3 }), acc = glow(0x00e5ff, 2.5);
    cyl(0.7, 0.9, 0.6, j, 0, 0.3, 0, g, 24);
    const yaw = grp(0, 0.6, 0, 0, g); cyl(0.5, 0.6, 0.8, m, 0, 0.4, 0, yaw, 20);
    const sh = grp(0, 0.9, 0, 0, yaw); mesh(new T.SphereGeometry(0.42, 16, 12), j, 0, 0, 0, sh); box(0.5, 3.2, 0.5, m, 0, 1.6, 0, sh); box(0.52, 0.06, 0.52, acc, 0, 1.0, 0, sh);
    const el = grp(0, 3.2, 0, 0, sh); mesh(new T.SphereGeometry(0.34, 16, 12), j, 0, 0, 0, el); box(0.38, 2.6, 0.38, m, 0, 1.3, 0, el); box(0.4, 0.05, 0.4, acc, 0, 0.8, 0, el);
    const wr = grp(0, 2.6, 0, 0, el); mesh(new T.SphereGeometry(0.24, 12, 10), j, 0, 0, 0, wr); box(0.12, 0.5, 0.12, j, -0.14, 0.35, 0, wr); box(0.12, 0.5, 0.12, j, 0.14, 0.35, 0, wr);
    const tip = mesh(new T.SphereGeometry(0.08, 10, 8), glow(0x00e5ff, 5), 0, 0.6, 0, wr, false);
    const ph = rnd() * 6;
    anim((dt, t) => { yaw.rotation.y = Math.sin(t * 0.35 + ph) * 0.8; sh.rotation.x = -0.4 + Math.sin(t * 0.5 + ph) * 0.3; el.rotation.x = 1.2 + Math.sin(t * 0.7 + ph * 2) * 0.35; wr.rotation.x = 0.6 + Math.sin(t * 1.1 + ph) * 0.4; tip.material.emissiveIntensity = 3 + Math.sin(t * 9) * 2; });
    return g;
  }
  function holo(lines, w, h, x, y, z, ry, col) {
    const c = cv(512, 320), g = c.getContext("2d"), cc = col || "0,229,255";
    g.fillStyle = `rgba(${cc},0.08)`; g.fillRect(0, 0, 512, 320); g.strokeStyle = `rgba(${cc},0.9)`; g.lineWidth = 3; g.strokeRect(6, 6, 500, 308);
    g.beginPath(); g.moveTo(6, 60); g.lineTo(506, 60); g.stroke();
    g.fillStyle = `rgba(${cc},1)`; g.font = "bold 34px monospace"; g.fillText(lines[0], 20, 44); g.font = "24px monospace";
    lines.slice(1).forEach((l, i) => g.fillText(l, 20, 100 + i * 38));
    for (let y2 = 0; y2 < 320; y2 += 4) { g.fillStyle = "rgba(0,0,0,0.18)"; g.fillRect(0, y2, 512, 2); }
    const m = plane(w, h, new T.MeshBasicMaterial({ map: tex(c), transparent: true, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }), x, y, z); m.rotation.y = ry || 0;
    const ph = rnd() * 6; anim((dt, t) => { m.material.opacity = 0.75 + Math.sin(t * 2 + ph) * 0.1 + (Math.sin(t * 37 + ph) > 0.97 ? -0.4 : 0); m.position.y = y + Math.sin(t * 0.8 + ph) * 0.08; });
    return m;
  }

  /* ---------------- trophies (Beast Hunt + Ace Campaign) ---------------- */
  function trophyList() {
    const out = [];
    try { const B = RJ.beasts, pb = (RJ.progress.beasts || {}).beaten || {}; if (B && B.DEFS) for (const d of B.DEFS) if (pb[d.id]) out.push({ kind: "beast", name: d.name, sub: d.title || "", col: (d.tint && d.tint.emissive) || 0xff6a2a }); } catch (e) { }
    try { const C = RJ.campaign, pa = ((RJ.progress.merge || {}).aces) || {}; if (C && C.ACES) for (const a of C.ACES) if (pa[a.id]) out.push({ kind: "ace", name: a.call || a.name, sub: (RJ.AIRCRAFT[a.jet] || {}).name || "", paint: a.paint }); } catch (e) { }
    return out;
  }
  function plaqueC(t) {
    const c = cv(256, 320), g = c.getContext("2d");
    g.fillStyle = "#2a1d12"; g.fillRect(0, 0, 256, 320); g.fillStyle = "#c9a24a"; g.fillRect(10, 10, 236, 300); g.fillStyle = "#0f1620"; g.fillRect(22, 22, 212, 190);
    const sk = g.createLinearGradient(0, 22, 0, 212); sk.addColorStop(0, "#6aa6e0"); sk.addColorStop(1, "#dce9f5"); g.fillStyle = sk; g.fillRect(24, 24, 208, 186);
    const p = t.paint || {}, col = (n) => "#" + ((n || 0x667788) >>> 0).toString(16).padStart(6, "0");
    g.save(); g.translate(128, 118); g.rotate(-0.25); g.fillStyle = col(p.body); g.beginPath(); g.moveTo(-80, 6); g.lineTo(70, 0); g.lineTo(84, 4); g.lineTo(70, 9); g.lineTo(-80, 12); g.fill();
    g.beginPath(); g.moveTo(-10, 8); g.lineTo(-48, 52); g.lineTo(-30, 52); g.lineTo(20, 8); g.fill(); g.beginPath(); g.moveTo(-60, 6); g.lineTo(-80, -26); g.lineTo(-68, -26); g.lineTo(-44, 6); g.fill();
    g.fillStyle = col(p.accent); g.fillRect(-70, 6, 30, 4); g.restore();
    g.fillStyle = "rgba(200,20,20,0.85)"; g.font = "bold 26px Arial"; g.save(); g.translate(170, 190); g.rotate(-0.3); g.strokeStyle = "rgba(200,20,20,0.85)"; g.lineWidth = 3; g.strokeRect(-62, -24, 124, 34); g.fillText("SPLASHED", -58, 2); g.restore();
    g.fillStyle = "#2a1d12"; g.textAlign = "center"; g.font = "bold 26px Georgia, serif"; g.fillText(t.name.toUpperCase().slice(0, 16), 128, 250); g.font = "18px Georgia, serif"; g.fillText(t.sub.slice(0, 22), 128, 280);
    return c;
  }
  function trophies(x, z, ry, scale) {
    const g = grp(x, 0, z, ry); g.scale.setScalar(scale || 1);
    const wood = std(0x3a2616, { roughness: 0.45, metalness: 0.05, map: tex(woodC("#4a3020")) }), brass = std(0xc9a24a, { metalness: 0.9, roughness: 0.25 });
    box(4.2, 0.9, 1.2, wood, 0, 0.45, 0, g); box(4.3, 0.06, 1.3, brass, 0, 0.92, 0, g);
    box(4.2, 2.2, 0.15, wood, 0, 2.0, -0.55, g);
    const glass = box(4.1, 1.6, 1.1, new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.02, metalness: 0.1, transparent: true, opacity: 0.12, depthWrite: false }), 0, 1.75, 0, g); glass.castShadow = false;
    const L = trophyList();
    wood.emissive = new T.Color(0x3a2616); wood.emissiveIntensity = 0.55; box(3.9, 0.04, 0.08, basic(0xffe8c0), 0, 2.5, 0.35, g); // lit from its own lamp strip (no extra light source)
    if (!L.length) { sign(["TROPHY CASE", "Beat beasts and aces to fill it"], 2.6, 0.9, 0, 1.75, -0.4, 0, { bg: "#141414", fg: "#c9a24a", fs: 58, w: 768, h: 256 }, g); return g; }
    const beasts = L.filter((t) => t.kind === "beast"), aces = L.filter((t) => t.kind === "ace");
    beasts.slice(0, 9).forEach((t, i) => {
      const xx = -1.8 + (i % 5) * 0.9, zz = i < 5 ? 0.15 : -0.25, sub = grp(xx, 0.95, zz, rr(-0.3, 0.3), g);
      cyl(0.18, 0.22, 0.12, brass, 0, 0.06, 0, sub, 16);
      const mat = std(0x221a14, { emissive: t.col, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.2 });
      let px = 0, py = 0.12;
      for (let k = 0; k < 6; k++) { const nx = Math.sin(k * 0.35) * 0.18, ny = 0.12 + (k + 1) * 0.12, s = cyl(0.07 * (1 - k / 7) + 0.005, 0.07 * (1 - (k - 1) / 7), Math.hypot(nx - px, ny - py), mat, (px + nx) / 2, (py + ny) / 2, 0, sub, 10); s.rotation.z = -Math.atan2(nx - px, ny - py); px = nx; py = ny; }
      const tag = plane(0.36, 0.09, std(0xffffff, { map: tex(signC([t.name.toUpperCase()], { bg: "#c9a24a", fg: "#2a1d12", fs: 90, w: 512, h: 128 })) }), 0, 0.06, 0.23, sub);
    });
    aces.slice(0, 10).forEach((t, i) => { const p = plane(0.62, 0.78, std(0xffffff, { map: tex(plaqueC(t)), roughness: 0.4 }), -1.75 + (i % 5) * 0.88, i < 5 ? 2.55 : 1.7, -0.46, g); });
    return g;
  }

  /* the ten scenes are in js/hangars-scenes.js, built with js/hangars-kit.js */



  /* ======================= build / dispose ======================= */
  /** room half-width for a jet of this size, in a few buckets (the room is rebuilt only when the bucket changes) */
  H.roomR = (size) => [40, 56, 80, 110].find((r) => r >= size * 2 + 12) || 150;
  H.lite = () => !!(RJ.isTouch || RJ.settings.quality === "low");
  H.sfx = { blip: (...a) => sfx(() => blip(...a)), swell: (...a) => sfx(() => swell(...a)) };
  /* ======================= DETAIL KIT: jointed crew with jobs, vehicles, scenery ======================= */
  // shared geometry/material caches for one build (H.dispose disposes them via the meshes that use them)
  let GC = {}, MCc = {};
  const gG = (k, f) => GC[k] || (GC[k] = f());
  const sm = (c, o) => { const k = c + "|" + JSON.stringify(o || {}); return MCc[k] || (MCc[k] = std(c, o)); };
  const OUTFIT = {
    ground: { suit: 0x39424c, tops: [0xd8ff2a, 0xff7a1a, 0xd8ff2a], hat: "cranial", vest: true },
    deck: { suit: 0x2c3440, tops: [0xf2d21c, 0x7a3cc8, 0x2e9a3a, 0xc8281e, 0xf0f0f0, 0x2a5ad8, 0x7a5030], hat: "cranial", jersey: true },
    arctic: { suit: 0x26303c, tops: [0xff5a1a, 0x2a2f36, 0xd8ff2a, 0xc8281e], hat: "hood", bulk: 1.22, gloves: true },
    jungle: { suit: 0x4e5a34, tops: [0x5d6a3c, 0x6e6a48, 0xd8ff2a], hat: "boonie" },
    desert: { suit: 0xb3976a, tops: [0xc8aa7a, 0xd8ff2a, 0xb3976a], hat: "cap" },
    stealth: { suit: 0x121418, tops: [0x15181d, 0x1d2630], hat: "none", accent: 0x3cf0ff },
    scifi: { suit: 0xd5dbe5, tops: [0xe8ecf2, 0xa8b2c2, 0x2a3040], hat: "visor", accent: 0x3cf0ff },
    under: { suit: 0x30343a, tops: [0xff7a1a, 0xd8ff2a, 0x3a4048], hat: "helmet" },
    alpine: { suit: 0xe6e9ee, tops: [0xd8dde4, 0xff5a1a, 0x8a96a4], hat: "hood", bulk: 1.12, gloves: true },
  };
  /** a jointed person (faces +z): hips > torso > head/shoulders > elbows; hips > thighs > knees */
  function rig(o) {
    const of = OUTFIT[o.outfit] || OUTFIT.ground, hat = o.hat || of.hat, top = o.top != null ? o.top : pick(of.tops), b = of.bulk || 1;
    const root = grp(o.x, 0, o.z, o.ry || 0, o.p);
    const suit = sm(o.suit || of.suit, { roughness: 0.85 }), shirt = sm(top, { roughness: 0.62, emissive: of.vest || of.jersey ? top : 0x000000, emissiveIntensity: 0.1 });
    const skin = sm(pick(SKIN), { roughness: 0.6 }), boot = sm(0x1a1816, { roughness: 0.8 }), glove = of.gloves ? sm(0x1c1c1c, { roughness: 0.8 }) : skin;
    const limb = gG("limb", () => { const g = new T.CylinderGeometry(0.068, 0.058, 0.45, 8); g.translate(0, -0.225, 0); return g; });
    const ball = gG("ball", () => new T.SphereGeometry(1, 10, 8));
    const sh = !LITE;
    const M = (geo, mat, x, y, z, p, sx, sy, sz) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); if (sx) m.scale.set(sx, sy, sz); m.castShadow = sh; p.add(m); return m; };
    const hips = new T.Group(); hips.position.y = 0.95; root.add(hips);
    M(gG("pelvis", () => new T.BoxGeometry(0.36, 0.2, 0.22)), suit, 0, -0.02, 0, hips, b, 1, b);
    const torso = new T.Group(); hips.add(torso);
    M(gG("torso", () => { const g = new T.CylinderGeometry(0.2, 0.16, 0.56, 10); g.scale(1, 1, 0.62); return g; }), shirt, 0, 0.3, 0, torso, b, 1, b);
    if (of.vest) { M(gG("vstripe", () => new T.BoxGeometry(0.43, 0.045, 0.27)), sm(0xe8e8e8, { emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.3 }), 0, 0.26, 0, torso, b, 1, b); }
    if (of.accent) M(gG("accent", () => new T.BoxGeometry(0.03, 0.4, 0.26)), glow(of.accent, 1.6), 0.16 * b, 0.32, 0, torso);
    M(ball, skin, 0, 0.6, 0, torso, 0.05, 0.06, 0.05);
    const head = new T.Group(); head.position.y = 0.66; torso.add(head);
    M(ball, skin, 0, 0.1, 0.01, head, 0.105, 0.125, 0.11);
    const hm = sm(o.helmet || (hat === "cranial" ? top : 0xeeeeee), { roughness: 0.4 });
    if (hat === "cranial") { M(gG("dome", () => new T.SphereGeometry(0.125, 12, 6, 0, PI * 2, 0, PI * 0.55)), hm, 0, 0.13, 0, head); M(gG("cup", () => new T.CylinderGeometry(0.05, 0.05, 0.05, 10)), sm(0x202020), 0.12, 0.1, 0, head).rotation.z = PI / 2; M(gG("cup"), sm(0x202020), -0.12, 0.1, 0, head).rotation.z = PI / 2; M(gG("goggle", () => new T.BoxGeometry(0.19, 0.05, 0.05)), sm(0x1a1a1a, { metalness: 0.6, roughness: 0.2 }), 0, 0.2, 0.09, head); }
    else if (hat === "hood") { M(gG("hood", () => new T.SphereGeometry(0.15, 12, 8, 0, PI * 2, 0, PI * 0.62)), sm(top, { roughness: 0.95 }), 0, 0.09, -0.01, head); M(gG("fur", () => new T.TorusGeometry(0.11, 0.035, 6, 14)), sm(0xcfc2a8, { roughness: 1 }), 0, 0.09, 0.06, head); }
    else if (hat === "cap") { M(gG("cap", () => new T.SphereGeometry(0.118, 12, 6, 0, PI * 2, 0, PI * 0.45)), sm(0x6a5a3a), 0, 0.12, 0, head); M(gG("brim", () => new T.BoxGeometry(0.15, 0.018, 0.11)), sm(0x6a5a3a), 0, 0.15, 0.12, head); }
    else if (hat === "boonie") { M(gG("cap", () => new T.SphereGeometry(0.118, 12, 6, 0, PI * 2, 0, PI * 0.45)), sm(0x5d6a3c), 0, 0.12, 0, head); M(gG("boon", () => new T.CylinderGeometry(0.2, 0.2, 0.015, 14)), sm(0x5d6a3c), 0, 0.15, 0, head); }
    else if (hat === "helmet") { M(gG("dome", () => new T.SphereGeometry(0.125, 12, 6, 0, PI * 2, 0, PI * 0.55)), sm(0xf2c21c, { roughness: 0.4 }), 0, 0.13, 0, head); }
    else if (hat === "visor") { M(gG("dome", () => new T.SphereGeometry(0.125, 12, 6, 0, PI * 2, 0, PI * 0.55)), sm(0xeef2f8, { roughness: 0.25, metalness: 0.3 }), 0, 0.12, 0, head); M(gG("visor", () => new T.BoxGeometry(0.2, 0.06, 0.04)), glow(of.accent || 0x3cf0ff, 1.5), 0, 0.12, 0.1, head); }
    const leg = (sx) => { const th = new T.Group(); th.position.set(sx * 0.1, -0.06, 0); hips.add(th); M(limb, suit, 0, 0, 0, th, 1.3 * b, 1, 1.3 * b); const kn = new T.Group(); kn.position.y = -0.44; th.add(kn); M(limb, suit, 0, 0, 0, kn, 1.12 * b, 1, 1.12 * b); M(gG("boot", () => new T.BoxGeometry(0.13, 0.1, 0.28)), boot, 0, -0.45, 0.05, kn); return [th, kn]; };
    const arm = (sx) => { const s = new T.Group(); s.position.set(sx * 0.25 * b, 0.55, 0); torso.add(s); M(limb, shirt, 0, 0, 0, s, 0.9 * b, 0.74, 0.9 * b); const el = new T.Group(); el.position.y = -0.33; s.add(el); M(limb, of.jersey || of.vest ? suit : shirt, 0, 0, 0, el, 0.78 * b, 0.68, 0.78 * b); const hand = new T.Group(); hand.position.y = -0.32; el.add(hand); M(ball, glove, 0, 0, 0, hand, 0.05, 0.06, 0.05); return [s, el, hand]; };
    const P = { root, hips, torso, head, L: leg(-1), Rl: leg(1), A: arm(-1), B: arm(1), props: {} };
    // hand props
    const pr = o.props || [];
    const hb = P.B[2], ha = P.A[2];
    const prop = (k, f) => { if (pr.includes(k)) { const m = f(); m.visible = false; P.props[k] = m; } };
    if (pr.includes("wands")) P.props.wands = { parts: [ha, hb].map((hh) => { const w = new T.Mesh(gG("wand", () => new T.CylinderGeometry(0.025, 0.025, 0.42, 6)), glow(0xff6a1a, 4)); w.position.y = -0.2; w.visible = false; hh.add(w); return w; }) };
    prop("nozzle", () => { const m = new T.Mesh(gG("noz", () => new T.CylinderGeometry(0.04, 0.05, 0.35, 8)), sm(0x2a2a2a, { metalness: 0.6 })); m.rotation.x = PI / 2; m.position.set(0, -0.04, 0.16); hb.add(m); return m; });
    prop("rag", () => { const m = new T.Mesh(gG("rag", () => new T.BoxGeometry(0.16, 0.03, 0.14)), sm(0xd8d0b0, { roughness: 1 })); m.position.set(0, -0.06, 0.03); hb.add(m); return m; });
    prop("torch", () => { const g = new T.Group(); const m = new T.Mesh(gG("torch", () => new T.CylinderGeometry(0.03, 0.035, 0.22, 8)), sm(0x222222, { metalness: 0.5 })); m.rotation.x = PI / 2; g.add(m); const c = beam(0, 0, 0, 3.2, 0.03, 0.55, 0xfff2d0, LITE ? 0.08 : 0.14, null, g); c.rotation.x = -PI / 2; c.position.z = 0.1; g.position.set(0, -0.05, 0.12); hb.add(g); return g; });
    prop("box", () => { const m = new T.Mesh(gG("cbox", () => new T.BoxGeometry(0.5, 0.36, 0.38)), sm(0x5f6a3e, { roughness: 0.8 })); m.position.set(-0.25, -0.05, 0.25); hb.add(m); return m; });
    prop("tablet", () => { const m = new T.Mesh(gG("tab", () => new T.BoxGeometry(0.24, 0.02, 0.17)), glow(0x4ab8ff, 0.9)); m.position.set(0, -0.06, 0.1); m.rotation.x = 0.6; hb.add(m); return m; });
    prop("wrench", () => { const m = new T.Mesh(gG("wr", () => new T.BoxGeometry(0.04, 0.3, 0.03)), sm(0xb8bcc2, { metalness: 0.9, roughness: 0.25 })); m.position.set(0, -0.12, 0.04); hb.add(m); return m; });
    prop("shovel", () => { const g = new T.Group(); const h = new T.Mesh(gG("shh", () => new T.CylinderGeometry(0.02, 0.02, 1.2, 6)), sm(0x6a4a2a)); h.position.y = -0.4; g.add(h); const bl = new T.Mesh(gG("shb", () => new T.BoxGeometry(0.32, 0.02, 0.36)), sm(0xd03020, { metalness: 0.4 })); bl.position.set(0, -1.0, 0.1); g.add(bl); hb.add(g); return g; });
    crewModel(P, o.suit || of.suit, top, b);
    return P;
  }
  /* ---------------- rigged crew (Sketchfab, CC BY 4.0) ----------------
   * The jointed figure above stays as the fallback. Once the rigged worker has loaded, each figure gets its own
   * skinned clone (SkeletonUtils) driven by an AnimationMixer: the file's walk cycle while walking, its idle otherwise,
   * with simple bone offsets on top for the jobs (arms forward to refuel or type, wands up, crouched to kneel...).
   * The outfit is re-dyed per hangar in the shader: the navy shirt takes the top colour (deck jersey, vest, parka...)
   * and the jeans the suit colour, split at the waist, with the hi-vis panels in the other colour, so deck crews wear
   * their jersey colours and Arctic, jungle, desert, stealth and sci-fi crews their own gear. */
  KIT.crew = { f: "crew.glb", fit: "y", size: 1.78, yaw: 0, credit: "Mapontes - Animated Worker / Rigged Character by Marcelo-Apontes" };
  const DYE = {};
  function dyeMat(src, suit, top, waist) {
    const key = src.uuid + "|" + suit + "|" + top; if (DYE[key]) return DYE[key];
    const m = src.clone(); m.userData.rjDye = true;
    const uS = { value: new T.Color(suit) }, uT = { value: new T.Color(top) }, uW = { value: waist };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.rjSuit = uS; sh.uniforms.rjTop = uT; sh.uniforms.rjWaist = uW;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying float vRjY;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRjY = position.y;");
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 rjSuit; uniform vec3 rjTop; uniform float rjWaist; varying float vRjY;")
        .replace("#include <map_fragment>", [
          "#include <map_fragment>",
          "{ vec3 c = diffuseColor.rgb; float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), sat = (mx - mn) / max(mx, 1e-3), lum = dot(c, vec3(0.299, 0.587, 0.114));",
          "  float navy = smoothstep(0.01, 0.04, c.b - c.r) * smoothstep(-0.03, 0.0, c.b - c.g);",
          "  float hv = smoothstep(0.5, 0.68, sat) * smoothstep(0.18, 0.3, c.r - c.g) * step(c.b, c.g) * smoothstep(0.35, 0.5, mx);",
          "  float up = smoothstep(rjWaist - 0.01, rjWaist + 0.01, vRjY);",
          "  diffuseColor.rgb = mix(c, mix(rjSuit, rjTop, up) * clamp(lum / 0.035, 0.5, 1.6), navy);",
          "  diffuseColor.rgb = mix(diffuseColor.rgb, mix(rjTop, rjSuit, up) * clamp(lum / 0.3, 0.6, 1.3), hv); }"
        ].join("\n"));
    };
    m.customProgramCacheKey = () => "rjDye";
    return (DYE[key] = m);
  }
  let skelP = null;
  const skelUtils = () => T.SkeletonUtils ? Promise.resolve(T.SkeletonUtils) : (skelP = skelP || new Promise((res, rej) => { const s = document.createElement("script"); s.src = "js/vendor/SkeletonUtils.js"; s.onload = () => res(T.SkeletonUtils); s.onerror = rej; document.head.appendChild(s); }));
  const BONES = { spine: /Spine1(_\d+)?$/, neck: /Neck(_\d+)?$/, la: /LeftArm(_\d+)?$/, ra: /RightArm(_\d+)?$/, lf: /LeftForeArm(_\d+)?$/, rf: /RightForeArm(_\d+)?$/, lh: /LeftHand(_\d+)?$/, rh: /RightHand(_\d+)?$/, lt: /LeftUpLeg(_\d+)?$/, rt: /RightUpLeg(_\d+)?$/, lk: /LeftLeg(_\d+)?$/, rk: /RightLeg(_\d+)?$/ };
  /** dress a rig() figure in the rigged model (async; the jointed figure shows until then) */
  function crewModel(P, suit, top, bulk) {
    if (!RJ.models || !RJ.models.load) return;
    Promise.all([kitLoad("crew"), skelUtils()]).then(([tpl, SU]) => {
      const c = SU.clone(tpl), clips = tpl.children[0].children[0].animations || [];
      c.userData.kit = "crew"; c.scale.set(1.78 * (bulk || 1), 1.78, 1.78 * (bulk || 1));
      const B = {}; c.traverse((o) => {
        if (o.isMesh) { o.castShadow = !LITE; o.frustumCulled = false; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; o.material = dyeMat(o.material, suit, top, bb.min.y + (bb.max.y - bb.min.y) * 0.53); }
        if (o.isBone) for (const k in BONES) if (!B[k] && BONES[k].test(o.name)) B[k] = o;
      });
      if (!B.ra || !B.la) return;
      const mixer = new T.AnimationMixer(c), act = {};
      for (const cl of clips) act[cl.name] = mixer.clipAction(cl);
      if (!act.walk || !act.idle) return;
      act.idle.time = Math.random() * 5; act.walk.time = Math.random() * 5;
      // hand props move from the jointed hands to the model's hands (their bones are in the file's own scale)
      const props = []; for (const k in P.props) props.push(...(P.props[k].parts || [P.props[k]]));
      const hold = (proc, bone) => { const h = new T.Group(); h.rotation.x = PI; bone.add(h);
        const ws = new T.Vector3(); bone.getWorldScale(ws); h.scale.setScalar(1 / (ws.y || 1)); h.position.y = 0.06 / (ws.y || 1);
        for (const ch of props) if (ch.parent === proc) h.add(ch); };
      P.root.add(c); c.updateMatrixWorld(true);
      hold(P.B[2], B.rh); hold(P.A[2], B.lh);
      P.hips.visible = false;
      P.mdl = { c, mixer, act, B, cur: null };
    }, (e) => { if (!crewModel.warned) { crewModel.warned = true; console.warn("hangar crew: model failed, keeping the built-in crew", e); } });
  }
  const _q = new T.Quaternion(), _qp = new T.Quaternion(), _qr = new T.Quaternion(), _ax = new T.Vector3();
  /** turn a bone by ang about an axis given in the figure's own frame (x = its left, y up, z forward) */
  function bend(P, b, x, y, z, ang) {
    if (!b || !ang) return;
    b.parent.getWorldQuaternion(_qp); P.root.getWorldQuaternion(_qr);
    _ax.set(x, y, z).applyQuaternion(_qr).applyQuaternion(_qp.invert());
    b.quaternion.premultiply(_q.setFromAxisAngle(_ax, ang));
  }
  /** the rigged model's version of pose(): walk / idle clips plus a few bone offsets per job */
  function mdlPose(P, name, t, dt, speed) {
    const M = P.mdl, walking = name === "walk" || name === "carry" || name === "push", want = walking ? "walk" : "idle";
    if (M.cur !== want) { const a = M.act[want]; a.enabled = true; a.setEffectiveWeight(1); a.play(); if (M.cur) a.crossFadeFrom(M.act[M.cur], 0.3, false); M.cur = want; }
    if (walking) M.act.walk.timeScale = (speed || 1.3) / 1.3;
    M.mixer.update(Math.min(dt || 0, 0.1));
    const B = M.B, s1 = Math.sin(t), fwd = (b, a) => bend(P, b, 1, 0, 0, -a), side = (b, a) => bend(P, b, 0, 0, 1, a);
    let dy = 0;
    switch (name) {
      case "carry": fwd(B.la, 0.75); fwd(B.ra, 0.75); fwd(B.lf, 0.9); fwd(B.rf, 0.9); break;
      case "push": bend(P, B.spine, 1, 0, 0, 0.3); fwd(B.la, 1.3); fwd(B.ra, 1.3); break;
      case "look": bend(P, B.neck, 1, 0, 0, -0.3); break;
      case "talk": fwd(B.ra, 0.6 + Math.sin(t * 2.3) * 0.2); fwd(B.rf, 0.9 + Math.sin(t * 3.1) * 0.3); break;
      case "salute": fwd(B.ra, 1.1); side(B.ra, -0.9); fwd(B.rf, 2.1); break;
      case "point": fwd(B.ra, 1.5); side(B.ra, Math.sin(t * 0.5) * 0.25); break;
      case "wands": { const k = Math.sin(t * 2.4); side(B.la, 1.4 + k * 0.5); side(B.ra, -1.4 - k * 0.5); fwd(B.lf, 0.5 + k * 0.4); fwd(B.rf, 0.5 + k * 0.4); break; }
      case "wipe": bend(P, B.spine, 1, 0, 0, 0.12); fwd(B.ra, 1.4 + Math.sin(t * 4) * 0.25); side(B.ra, Math.cos(t * 4) * 0.3); fwd(B.rf, 0.4); break;
      case "fuel": bend(P, B.spine, 1, 0, 0, 0.08); fwd(B.la, 0.7); fwd(B.ra, 0.85); fwd(B.lf, 0.8); fwd(B.rf, 0.5); break;
      case "panel": case "type": fwd(B.la, 0.6); fwd(B.ra, 0.6); fwd(B.lf, 1.0 + Math.sin(t * 9) * 0.05); fwd(B.rf, 1.0 + Math.sin(t * 11 + 1) * 0.05); bend(P, B.neck, 1, 0, 0, 0.25); break;
      case "inspect": fwd(B.ra, 2.0 + Math.sin(t * 0.8) * 0.2); bend(P, B.neck, 1, 0, 0, -0.35); break;
      case "kneel": dy = -0.42; fwd(B.lt, 1.5); fwd(B.lk, -1.6); fwd(B.rt, 0.2); fwd(B.rk, -1.8); bend(P, B.spine, 1, 0, 0, 0.3); fwd(B.ra, 1.2 + s1 * 0.2); fwd(B.rf, 0.4); break;
      case "under": dy = -0.5; fwd(B.lt, 1.6); fwd(B.rt, 1.6); fwd(B.lk, -2.2); fwd(B.rk, -2.2); bend(P, B.spine, 1, 0, 0, 0.5); fwd(B.ra, 2.3 + Math.sin(t * 3) * 0.15); bend(P, B.neck, 1, 0, 0, -0.6); break;
      case "shovel": { const k = Math.sin(t * 2.2); bend(P, B.spine, 1, 0, 0, 0.35 + k * 0.2); fwd(B.la, 0.9 + k * 0.3); fwd(B.ra, 0.7 + k * 0.3); break; }
    }
    M.c.position.y = dy;
  }
  /** set a pose. t = time, ph = phase. Conventions: thigh/shoulder x < 0 swings forward (+z), knee > 0 bends back, elbow < 0 bends forward */
  function pose(P, name, t, w, speed) {
    if (P.mdl) return mdlPose(P, name, t, w, speed);
    let hy = 0.95, tl = 0, ty = 0, hx = 0, hyw = 0, th = [0, 0], kn = [0, 0], sx = [0.05, 0.05], sz = [0, 0], el = [-0.15, -0.15];
    const s1 = Math.sin(t), s2 = Math.sin(t * 2.3);
    switch (name) {
      case "walk": case "carry": case "push": { const sp = name === "walk" ? 1 : 0.8, a = Math.sin(t * 7 * sp) * (name === "push" ? 0.45 : 0.55); th = [a, -a]; kn = [Math.max(0, a) * 1.1 + 0.05, Math.max(0, -a) * 1.1 + 0.05]; hy = 0.95 - 0.02 + Math.abs(Math.cos(t * 7 * sp)) * 0.035;
        if (name === "walk") { sx = [-a * 0.8, a * 0.8]; el = [-0.25, -0.25]; }
        else if (name === "carry") { sx = [-0.75, -0.75]; el = [-1.1, -1.1]; sz = [-0.15, 0.15]; }
        else { tl = 0.35; sx = [-1.4, -1.4]; el = [-0.2, -0.2]; }
        break; }
      case "idle": sx = [0.08 + s1 * 0.02, 0.06]; hyw = Math.sin(t * 0.3) * 0.4; break;
      case "look": hx = -0.25; hyw = Math.sin(t * 0.4) * 0.3; sx = [0.05, -0.15]; break;
      case "talk": sx = [0.1, -0.7 + s2 * 0.25]; el = [-0.2, -1.0 + Math.sin(t * 3.1) * 0.35]; sz = [0, 0.2]; hyw = Math.sin(t * 0.7) * 0.25; break;
      case "salute": sx = [0.05, -1.2]; sz = [0, 1.0]; el = [-0.1, -2.3]; hx = -0.05; break;
      case "point": sx = [0.05, -1.55]; el = [-0.1, -0.1]; sz = [0, Math.sin(t * 0.5) * 0.3]; break;
      case "wands": { const k = Math.sin(t * 2.4); sz = [-1.35 - k * 0.6, 1.35 + k * 0.6]; el = [-0.6 - k * 0.5, -0.6 - k * 0.5]; sx = [-0.2, -0.2]; break; }
      case "wipe": tl = 0.12; sx = [-0.3, -1.45 + Math.sin(t * 4) * 0.3]; sz = [0, Math.cos(t * 4) * 0.35]; el = [-0.4, -0.5 + Math.sin(t * 4) * 0.2]; hx = -0.2; break;
      case "fuel": tl = 0.08; sx = [-0.7, -0.85]; el = [-0.9, -0.5]; break;
      case "panel": tl = 0.1; sx = [-0.7, -0.75]; el = [-1.0 + Math.sin(t * 9) * 0.05, -0.95 + Math.sin(t * 11 + 1) * 0.05]; hx = 0.25; break;
      case "inspect": hx = -0.45 + Math.sin(t * 0.6) * 0.1; sx = [0.05, -2.2 + Math.sin(t * 0.8) * 0.2]; el = [-0.1, -0.2]; sz = [0, Math.sin(t * 0.5) * 0.3]; hyw = Math.sin(t * 0.5) * 0.3; break;
      case "kneel": hy = 0.56; th = [-1.45, 0.15]; kn = [1.45, 1.75]; tl = 0.25; sx = [-0.4, -1.5 + Math.sin(t * 2.6) * 0.25]; el = [-0.6, -0.3 + Math.sin(t * 5) * 0.2]; hx = -0.3; break;
      case "under": hy = 0.5; th = [-1.6, -1.6]; kn = [2.25, 2.25]; tl = 0.45; sx = [-1.2, -2.6 + Math.sin(t * 3) * 0.15]; el = [-0.5, -0.4]; hx = -0.7; break;
      case "shovel": { const k = Math.sin(t * 2.2); tl = 0.35 + k * 0.2; th = [-0.5, 0.25]; kn = [0.7, 0.25]; hy = 0.85; sx = [-0.9 - k * 0.3, -0.7 - k * 0.3]; el = [-0.6, -0.4]; break; }
      case "type": sx = [-0.55, -0.55]; el = [-1.25 + Math.sin(t * 12) * 0.06, -1.25 + Math.sin(t * 13 + 2) * 0.06]; hx = 0.1; break;
    }
    P.hips.position.y = hy; P.torso.rotation.x = tl; P.torso.rotation.y = ty; P.head.rotation.x = hx; P.head.rotation.y = hyw;
    P.L[0].rotation.x = th[0]; P.Rl[0].rotation.x = th[1]; P.L[1].rotation.x = kn[0]; P.Rl[1].rotation.x = kn[1];
    P.A[0].rotation.x = sx[0]; P.B[0].rotation.x = sx[1]; P.A[0].rotation.z = -0.08 + sz[0]; P.B[0].rotation.z = 0.08 + sz[1]; P.A[1].rotation.x = el[0]; P.B[1].rotation.x = el[1];
  }
  const POSE_PROP = { wands: "wands", fuel: "nozzle", wipe: "rag", inspect: "torch", carry: "box", panel: "tablet", kneel: "wrench", under: "torch", shovel: "shovel" };
  let CREW = [], AVOID = null;
  /** crew member that works through jobs: [{x, z, look:[x,z] | face, pose, dur:[a,b]}] walking between them */
  function worker(o) {
    const jobs = o.jobs, props = [...new Set(jobs.map((j) => POSE_PROP[j.pose]).filter(Boolean))]; if (o.carry) props.push("box");
    const P = rig({ outfit: o.outfit, top: o.top, x: jobs[0].x, z: jobs[0].z, p: o.p, props, helmet: o.helmet });
    let ji = 0, st = "work", tj = rr(jobs[0].dur[0], jobs[0].dur[1]) * rnd(), route = [], ph = rnd() * 10, react = 0, cur = null;
    const sp = o.speed || rr(1.1, 1.5);
    const faceTo = (dx, dz, dt, k) => { const want = Math.atan2(dx, dz); let dr = want - P.root.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2; P.root.rotation.y += dr * Math.min(1, dt * (k || 5)); };
    const setProp = (name) => { const want = POSE_PROP[name] || (st === "walk" && o.carry ? "box" : null); if (cur === want) return; for (const k in P.props) { const m = P.props[k]; if (m.parts) m.parts.forEach((pp) => (pp.visible = k === want)); else m.visible = k === want; } cur = want; };
    for (const k in P.props) if (P.props[k].parts) P.props[k].parts.forEach((pp) => (pp.visible = false));
    const start = (j) => { route = []; const a = P.root.position, A = AVOID;
      if (A && Math.sign(a.x || 1) !== Math.sign(j.x || 1) && Math.abs(a.z) < A.z && Math.abs(j.z) < A.z) { const zz = (a.z + j.z < 0 ? -1 : 1) * A.z * 1.08; route.push([a.x, zz], [j.x, zz]); }
      route.push([j.x, j.z]); st = "walk"; };
    const me = { P, react: (s) => (react = s) };
    anim((dt, t) => {
      ph += dt; const j = jobs[ji];
      if (react > 0) { react -= dt; setProp(null); faceTo(-P.root.position.x, -P.root.position.z, dt, 3); pose(P, react > 1.2 && o.salute ? "salute" : "look", ph, dt); return; }
      if (st === "walk") {
        const tg = route[0], dx = tg[0] - P.root.position.x, dz = tg[1] - P.root.position.z, d = Math.hypot(dx, dz);
        if (d < 0.25) { route.shift(); if (!route.length) { st = "work"; tj = rr(j.dur[0], j.dur[1]); } return; }
        faceTo(dx, dz, dt, 6); const m = Math.min(sp * dt, d), f = Math.max(0, Math.cos(Math.atan2(dx, dz) - P.root.rotation.y));
        P.root.position.x += Math.sin(P.root.rotation.y) * m * f; P.root.position.z += Math.cos(P.root.rotation.y) * m * f;
        setProp(o.carry ? "carry" : null); pose(P, o.carry ? "carry" : o.push ? "push" : "walk", ph * sp * 0.75, dt, sp * f);
      } else {
        if (j.look) faceTo(j.look[0] - P.root.position.x, j.look[1] - P.root.position.z, dt, 4); else if (j.face != null) faceTo(Math.sin(j.face), Math.cos(j.face), dt, 4);
        setProp(j.pose); pose(P, j.pose, ph + ji, dt); tj -= dt;
        if (tj <= 0 && jobs.length > 1) { ji = (ji + 1 + (o.random ? (rnd() * (jobs.length - 1)) | 0 : 0)) % jobs.length; start(jobs[ji]); }
      }
    });
    CREW.push(me); return me;
  }
  /** a crew working round the jet in the middle (S = half-size of the jet's box; nose toward -z) */
  function jetCrew(S, outfit, n, o) {
    o = o || {}; AVOID = { x: S * 0.3, z: S * 0.95 };
    const J = (x, z, pose, a, b, look) => ({ x, z, pose, dur: [a, b], look: look || [0, z] });
    const ox = o.fuelX != null ? o.fuelX : S * 1.05;
    const roles = [
      [J(ox * 0.6, S * 0.2, "fuel", 14, 24, [0, S * 0.2]), J(ox * 0.62, S * 0.55, "panel", 6, 10, [ox, S * 0.6])],
      [J(S * 0.32, -S * 0.55, "kneel", 8, 14, [0, -S * 0.55]), J(-S * 0.3, -S * 0.5, "kneel", 8, 12, [0, -S * 0.5]), J(S * 0.2, -S * 0.95, "wipe", 8, 12, [0, -S * 0.8])],
      [J(-S * 0.85, S * 0.15, "inspect", 7, 12, [-S * 0.6, S * 0.1]), J(-S * 0.25, S * 1.12, "inspect", 7, 11, [0, S * 0.85]), J(S * 0.85, S * 0.2, "inspect", 6, 10, [S * 0.6, S * 0.1])],
      [J(0, -S * 1.75, "wands", 10, 18, [0, 0]), J(S * 0.45, -S * 1.75, "idle", 3, 5, [0, 0])],
      [J(S * 1.15, S * 1.05, "talk", 6, 10, [S * 1.35, S * 0.85]), J(S * 1.0, -S * 0.15, "panel", 6, 9, [S * 1.3, -S * 0.2])],
      [J(S * 1.35, S * 0.85, "talk", 6, 10, [S * 1.15, S * 1.05]), J(-S * 1.2, S * 0.9, "idle", 3, 6, [0, 0])],
      [J(-S * 0.12, S * 0.3, "under", 9, 14, [0, S * 0.1]), J(-S * 0.7, -S * 0.2, "wipe", 7, 11, [-S * 0.5, -S * 0.2])],
      [J(-S * 1.4, -S * 0.6, "idle", 2, 3, [0, 0]), J(S * 0.6, S * 0.55, "idle", 1, 2, [0, S * 0.4]), J(S * 1.4, -S * 0.9, "idle", 1, 2, [0, 0])],
    ];
    const N = Math.min(roles.length, LITE ? Math.min(n, 4) : n), out = [];
    for (let i = 0; i < N; i++) out.push(worker({ outfit, jobs: roles[i], carry: i === 7, salute: i === 3 || i === 4, top: o.tops ? o.tops[i % o.tops.length] : undefined }));
    // a fuel hose from the bowser to the jet's wing root
    if (o.hose) { const [hx, hz] = o.hose; const c = new T.CatmullRomCurve3([V(hx, 0.9, hz), V((hx + ox * 0.6) / 2, 0.08, (hz + S * 0.2) / 2), V(ox * 0.6 + 0.3, 0.06, S * 0.25), V(ox * 0.6 - 0.1, 1.0, S * 0.2)]); mesh(new T.TubeGeometry(c, 30, 0.05, 6), sm(0x111111, { roughness: 0.7 }), 0, 0, 0); }
    return out;
  }
  const V = (x, y, z) => new T.Vector3(x, y, z);
  /** instanced copies of one mesh: list of [x, y, z, scale, ry, (sy)] */
  function inst(geo, mat, list, shadow) {
    const m = new T.InstancedMesh(geo, mat, list.length), o = new T.Object3D();
    list.forEach((e, i) => { o.position.set(e[0], e[1], e[2]); o.rotation.set(0, e[4] || 0, 0); o.scale.set(e[3], e[5] || e[3], e[3]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = !!shadow && !LITE; m.receiveShadow = !!shadow; G.add(m); return m;
  }
  /** cheap pine/fir: two stacked cones + trunk, instanced */
  function pines(list, col, snow) {
    const cone = new T.ConeGeometry(1, 1, 7); cone.translate(0, 0.5, 0);
    const c1 = cone.clone(); c1.scale(2.2, 3.2, 2.2); c1.translate(0, 1.2, 0); const c2 = cone.clone(); c2.scale(1.6, 2.6, 1.6); c2.translate(0, 3.0, 0); const c3 = cone.clone(); c3.scale(1.0, 2.0, 1.0); c3.translate(0, 4.6, 0);
    const tr = new T.CylinderGeometry(0.18, 0.25, 1.4, 5); tr.translate(0, 0.7, 0);
    inst(tr, sm(0x4a3626, { roughness: 1 }), list);
    const fm = sm(col || 0x24452c, { roughness: 0.95, flatShading: true });
    for (const g of [c1, c2, c3]) inst(g, fm, list);
    if (snow) { const sc = c3.clone(); sc.scale(1.02, 0.5, 1.02); sc.translate(0, 3.0, 0); inst(sc, sm(0xf2f6fa, { roughness: 0.8, flatShading: true }), list); }
  }
  /** scatter positions in a ring sector (around the origin), avoiding |x|<keep.x && |z|<keep.z */
  function scatter(n, r0, r1, a0, arc, f) { const out = []; for (let i = 0; i < n; i++) { const a = a0 + rnd() * arc, r = r0 + Math.sqrt(rnd()) * (r1 - r0); out.push(f ? f(Math.sin(a) * r, -Math.cos(a) * r) : [Math.sin(a) * r, 0, -Math.cos(a) * r, rr(0.7, 1.4), rnd() * 6]); } return out; }
  /** faceted terrain ring: height grows outward, coloured by height (rock → snow) */
  function terrain(r0, r1, a0, arc, hmax, o) {
    o = o || {}; const nA = o.nA || (LITE ? 60 : 110), nR = o.nR || (LITE ? 10 : 18), pos = [], col = [], idx = [];
    const ph = [rnd() * 9, rnd() * 9, rnd() * 9, rnd() * 9], c0 = new T.Color(o.low || 0x5a5248), c1 = new T.Color(o.mid || 0x6e665c), c2 = new T.Color(o.snow || 0xf4f7fb), tmp = new T.Color();
    for (let i = 0; i <= nR; i++) for (let j = 0; j <= nA; j++) {
      const u = i / nR, a = a0 + arc * (j / nA), r = r0 + (r1 - r0) * Math.pow(u, 1.15);
      const n = 0.5 + 0.3 * Math.sin(a * 5 + ph[0]) * Math.sin(u * 3 + ph[1]) + 0.22 * Math.sin(a * 13 + ph[2] + u * 4) + 0.12 * Math.sin(a * 29 + ph[3] - u * 7) + 0.06 * (rnd() - 0.5);
      const ramp = Math.pow(Math.min(1, u * 1.25), o.pow || 1.3), h = (o.base || 0) + hmax * ramp * Math.max(0.05, n) * (o.peaks ? 0.6 + 0.4 * Math.abs(Math.sin(a * 3.3 + ph[1])) : 1);
      pos.push(Math.sin(a) * r, h, -Math.cos(a) * r);
      const k = h / (hmax + 1e-6); tmp.copy(c0).lerp(c1, Math.min(1, k * 2)); if (k > (o.snowLine == null ? 0.55 : o.snowLine)) tmp.lerp(c2, Math.min(1, (k - (o.snowLine == null ? 0.55 : o.snowLine)) * 6));
      if (o.sand) tmp.copy(c0).lerp(c1, 0.5 + 0.5 * Math.sin(a * 40 + u * 20) * 0.5 + k * 0.5);
      col.push(tmp.r, tmp.g, tmp.b);
      if (i < nR && j < nA) { const q = i * (nA + 1) + j; idx.push(q, q + nA + 1, q + 1, q + 1, q + nA + 1, q + nA + 2); }
    }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("color", new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new T.Mesh(geo, std(0xffffff, { vertexColors: true, flatShading: !o.smooth, roughness: 0.95, side: T.DoubleSide })); m.receiveShadow = true; G.add(m);
    if (o.trees) { const L = [], sl = o.snowLine == null ? 0.55 : o.snowLine; for (let i = 0; i < o.trees * 3 && L.length < o.trees; i++) { const v = (rnd() * pos.length / 3) | 0, y = pos[v * 3 + 1], kk = (y - (o.base || 0)) / hmax; if (kk > 0.03 && kk < sl * 0.8) L.push([pos[v * 3] + rr(-3, 3), y - 0.6, pos[v * 3 + 2] + rr(-3, 3), rr(1.6, 3.6), rnd() * 6]); } if (L.length) pines(L, o.treeCol, o.treeSnow); }
    return m;
  }
  /** lattice mast with a blinking red light on top */
  function mast(x, z, h, p, y) {
    const g = grp(x, y || 0, z, rnd(), p), m = sm(0xb8bcc2, { metalness: 0.7, roughness: 0.4 }), w = Math.max(0.6, h * 0.04);
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const c = cyl(0.06, 0.08, h, m, a * w, h / 2, b * w, g, 5); c.castShadow = false; }
    for (let y2 = 2; y2 < h; y2 += 2.5) for (let k = 0; k < 4; k++) { const bb = box(w * 2, 0.05, 0.05, m, 0, y2, (k % 2 ? 1 : -1) * w, g, k > 1 ? PI / 2 : 0); bb.castShadow = false; if (k > 1) bb.position.set((k % 2 ? 1 : -1) * w, y2, 0); }
    const lm = basic(0xff2a10); mesh(gG("redl", () => new T.SphereGeometry(0.25, 8, 6)), lm, 0, h + 0.3, 0, g, false);
    const ph = rnd() * 3; anim((dt, t) => { lm.color.setHex((t + ph) % 1.6 < 0.25 ? 0xff2a10 : 0x2a0805); });
    return g;
  }
  /** rotating radar: dish or a long bar array */
  function radar(x, y, z, s, kind, p) {
    const g = grp(x, y, z, 0, p), m = sm(0xe4e6e8, { roughness: 0.45, metalness: 0.3 });
    cyl(0.4 * s, 0.6 * s, 1.6 * s, sm(0x6a7078, { metalness: 0.6 }), 0, 0.8 * s, 0, g, 10);
    const head = grp(0, 1.7 * s, 0, rnd() * 6, g);
    if (kind === "bar") { box(5 * s, 1.1 * s, 0.25 * s, m, 0, 0.6 * s, 0, head); box(5.2 * s, 0.1 * s, 0.6 * s, sm(0x8a8f96, { metalness: 0.6 }), 0, 0, 0, head); }
    else { const d = mesh(gG("dish", () => new T.SphereGeometry(1, 18, 8, 0, PI * 2, 0, 0.75)), m, 0, 1.2 * s, 0, head); d.scale.set(2 * s, 2 * s, 0.8 * s); d.rotation.x = -PI / 2 - 0.3; cyl(0.05 * s, 0.05 * s, 1.8 * s, m, 0, 1.35 * s, 0.7 * s, head, 6).rotation.x = -0.9; kit(head, "radar", { size: 3.4 * s }); }
    const sp = rr(0.5, 0.9); anim((dt) => { head.rotation.y += dt * sp; });
    return g;
  }
  /** a searchlight: lamp housing + additive beam sweeping back and forth */
  function searchlight(x, y, z, col, yaw0, swing, pitch, len, p) {
    const g = grp(x, y, z, 0, p); cyl(0.5, 0.6, 0.9, sm(0x2a2e34, { metalness: 0.6 }), 0, 0, 0, g, 10).rotation.x = PI / 2;
    const b = beam(0, 0, 0, len || 160, 0.4, (len || 160) * 0.08, col || 0xdfe8ff, LITE ? 0.05 : 0.09, null, g);
    const ph = rnd() * 6, d = new T.Vector3();
    anim((dt, t) => { const a = yaw0 + Math.sin(t * 0.25 + ph) * (swing || 0.6), e = (pitch || 0.35) + Math.sin(t * 0.17 + ph) * 0.1; d.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); b.quaternion.setFromUnitVectors(UPV.clone().negate(), d); g.children[0].lookAt(g.position.clone().add(d)); });
    return b;
  }
  /** helicopter on a slow orbit (cx, cy, cz, radius, speed rad/s) */
  function heli(cx, cy, cz, rad, spd, col, p) {
    const g = grp(cx, cy, cz, 0, p), m = sm(col || 0x4a5240, { roughness: 0.6, metalness: 0.2 }), dk = sm(0x1a1c1e);
    const body = mesh(gG("hb", () => new T.SphereGeometry(1, 12, 8)), m, 0, 0, 0, g); body.scale.set(1.3, 1.3, 2.6);
    box(0.3, 0.35, 6, m, 0, 0.35, 4.6, g); box(0.15, 1.6, 1.0, m, 0, 1.1, 7.4, g);
    mesh(gG("hcan", () => new T.SphereGeometry(1, 10, 6, 0, PI * 2, 0, PI / 2)), sm(0x203040, { metalness: 0.8, roughness: 0.1 }), 0, 0.15, -1.6, g).scale.set(1.0, 0.9, 1.1);
    for (const sx of [-1, 1]) box(0.1, 0.1, 3.6, dk, sx * 1.0, -1.5, 0, g);
    const rot = grp(0, 1.5, 0, 0, g); box(11, 0.06, 0.35, dk, 0, 0, 0, rot); box(0.35, 0.06, 11, dk, 0, 0, 0, rot);
    const tr = grp(0.2, 1.2, 7.4, 0, g); box(0.05, 2.2, 0.2, dk, 0, 0, 0, tr);
    const lm = basic(0xff3010); mesh(gG("redl", () => new T.SphereGeometry(0.25, 8, 6)), lm, 0, -1.2, 0, g, false);
    const ph = rnd() * 6;
    anim((dt, t) => { const a = t * spd + ph; g.position.set(cx + Math.sin(a) * rad, cy + Math.sin(t * 0.3 + ph) * 4, cz - Math.cos(a) * rad); g.rotation.y = -a + (spd > 0 ? -PI / 2 : PI / 2); g.rotation.z = Math.sign(spd) * 0.15; rot.rotation.y += dt * 28; tr.rotation.x += dt * 40; lm.color.setHex(t % 1.2 < 0.15 ? 0xff3010 : 0x300805); });
    return g;
  }
  /** small quad drone orbiting / bobbing */
  function drone(cx, cy, cz, rad, spd, col, p) {
    const g = grp(cx, cy, cz, 0, p), m = sm(0x2a2e36, { metalness: 0.6, roughness: 0.35 });
    box(0.7, 0.18, 0.7, m, 0, 0, 0, g); const rs = [];
    for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(0.5, 0.05, 0.06, m, a * 0.35, 0.02, b * 0.35, g, PI / 4 * a * b); const r = cyl(0.28, 0.28, 0.02, sm(0x111111, { transparent: true, opacity: 0.5 }), a * 0.55, 0.1, b * 0.55, g, 12); rs.push(r); }
    const lm = glow(col || 0x3cf0ff, 3); mesh(gG("dl", () => new T.SphereGeometry(0.08, 8, 6)), lm, 0, -0.1, 0.36, g, false);
    const ph = rnd() * 6;
    anim((dt, t) => { const a = t * spd + ph; g.position.set(cx + Math.sin(a) * rad, cy + Math.sin(t * 1.3 + ph) * 0.6, cz - Math.cos(a) * rad * 0.7); g.rotation.y = -a; g.rotation.z = 0.12; for (const r of rs) r.rotation.y += dt * 40; });
    return g;
  }
  /** drive an object round a closed polyline [[x,z],...] at speed m/s */
  function drive(obj, pts, speed, y) {
    let i = 0, d = 0; const segs = pts.map((p, k) => { const q = pts[(k + 1) % pts.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]); });
    anim((dt) => { d += speed * dt; while (d > segs[i]) { d -= segs[i]; i = (i + 1) % pts.length; } const p = pts[i], q = pts[(i + 1) % pts.length], k = d / segs[i];
      obj.position.set(p[0] + (q[0] - p[0]) * k, y || 0, p[1] + (q[1] - p[1]) * k); const want = Math.atan2(q[0] - p[0], q[1] - p[1]) + PI; let dr = want - obj.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2; obj.rotation.y += dr * Math.min(1, dt * 3); });
  }
  /** a windsock on a pole */
  function windsock(x, z, p) {
    const g = grp(x, 0, z, 0, p); cyl(0.08, 0.1, 7, sm(0xd8d8d8, { metalness: 0.6 }), 0, 3.5, 0, g, 6);
    const c = cv(128, 32), gg = c.getContext("2d"); for (let i = 0; i < 5; i++) { gg.fillStyle = i % 2 ? "#f4f4f4" : "#ff5a12"; gg.fillRect(i * 25.6, 0, 25.6, 32); }
    const geo = new T.CylinderGeometry(0.35, 0.18, 2.6, 12, 1, true); geo.rotateZ(PI / 2); geo.translate(1.3, 0, 0);
    const s = mesh(geo, std(0xffffff, { map: tex(c), side: T.DoubleSide, roughness: 0.8 }), 0, 6.8, 0, g);
    const ph = rnd() * 6; anim((dt, t) => { s.rotation.y = -0.6 + Math.sin(t * 0.5 + ph) * 0.25; s.rotation.z = -0.1 + Math.sin(t * 2.3 + ph) * 0.06; });
  }
  /** a lit window texture for buildings */
  let winT = null;
  function windowsC(lit) { const c = cv(128, 256), g = c.getContext("2d"); g.fillStyle = "#3a3f46"; g.fillRect(0, 0, 128, 256); for (let y = 8; y < 256; y += 24) for (let x = 6; x < 128; x += 20) { const on = rnd() < lit; g.fillStyle = on ? `rgba(255,${200 + rnd() * 40 | 0},140,${0.6 + rnd() * 0.4})` : "rgba(20,28,40,0.9)"; g.fillRect(x, y, 12, 14); } return c; }
  /** a control tower (cab with tinted glass, lit inside) */
  function tower(x, z, h, p) {
    const g = grp(x, 0, z, rnd() * 6, p), c = sm(0xb8b4ac, { roughness: 0.8 });
    cyl(2.4, 3.0, h, c, 0, h / 2, 0, g, 12);
    cyl(5.2, 4.2, 1.2, c, 0, h + 0.6, 0, g, 12);
    cyl(5.0, 5.4, 3.6, std(0x5a8ab0, { metalness: 0.8, roughness: 0.08, emissive: 0x4a6a80, emissiveIntensity: 0.25, transparent: true, opacity: 0.85 }), 0, h + 3, 0, g, 12);
    cyl(5.8, 5.8, 0.6, sm(0x6a6e74, { metalness: 0.6 }), 0, h + 5.1, 0, g, 12);
    radar(0, h + 5.4, 0, 0.9, "dish", g); mast(2.5, 1.5, 6, g, h + 5.4);
    return g;
  }
  /** catwalk between two points at height y: grated deck, railings, posts, hanger rods */
  function catwalk(x0, z0, x1, z1, y, p, hang) {
    const len = Math.hypot(x1 - x0, z1 - z0), g = grp((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(x1 - x0, z1 - z0), p), m = sm(0x5a6068, { metalness: 0.7, roughness: 0.45 }), rail = sm(0xe0b21c, { metalness: 0.4, roughness: 0.5 });
    box(1.6, 0.08, len, m, 0, 0, 0, g); for (const sx of [-0.78, 0.78]) { box(0.05, 0.05, len, rail, sx, 1.05, 0, g); box(0.04, 0.04, len, rail, sx, 0.55, 0, g); }
    const n = Math.max(2, Math.round(len / 3)); for (let i = 0; i <= n; i++) { const zz = -len / 2 + i * len / n; for (const sx of [-0.78, 0.78]) { const pp = box(0.05, 1.05, 0.05, rail, sx, 0.52, zz, g); pp.castShadow = false; } if (hang && i % 2 === 0) for (const sx of [-0.7, 0.7]) box(0.04, hang, 0.04, m, sx, hang / 2, zz, g).castShadow = false; }
    return g;
  }
  /** an overhead travelling crane: rails along z at ±x, a bridge moving along them, trolley + hook */
  function crane(xw, zl, y, p) {
    const m = sm(0xe0b21c, { metalness: 0.5, roughness: 0.45 }), dk = sm(0x3a3e44, { metalness: 0.7 });
    for (const sx of [-1, 1]) box(0.6, 0.8, zl * 2, dk, sx * xw, y, 0, p);
    const br = grp(0, y + 0.8, 0, 0, p); box(xw * 2, 1.1, 1.0, m, 0, 0, -0.8, br); box(xw * 2, 1.1, 1.0, m, 0, 0, 0.8, br);
    const tr = grp(0, -0.6, 0, 0, br); box(2.4, 0.9, 2.6, dk, 0, 0, 0, tr); const cable = cyl(0.04, 0.04, 1, dk, 0, 0, 0, tr, 5); const hook = box(0.6, 0.5, 0.3, m, 0, 0, 0, tr);
    const ph = rnd() * 6;
    anim((dt, t) => { br.position.z = Math.sin(t * 0.05 + ph) * zl * 0.7; tr.position.x = Math.sin(t * 0.08 + ph * 2) * xw * 0.6; const drop = 3 + Math.sin(t * 0.13 + ph) * 2; cable.scale.y = drop; cable.position.y = -0.45 - drop / 2; hook.position.y = -0.45 - drop; });
    return br;
  }
  /** an animated wall screen (a scrolling chart) */
  function screen(x, y, z, ry, w, h, kind, p) {
    const t2 = tex(screenC(kind || 0)); const m = plane(w, h, basic(0xffffff, { map: t2, toneMapped: false }), x, y, z, p); m.rotation.y = ry || 0;
    box(w + 0.2, h + 0.2, 0.12, sm(0x1a1c20, { metalness: 0.6 }), 0, 0, -0.08, m);
    const sp = rr(0.03, 0.08); anim((dt) => { t2.offset.x += dt * sp; }); return m;
  }
  /** a glowing torus ring (holo) spinning */
  function ring(x, y, z, r, col, op, tilt, spd, p) {
    const m = mesh(new T.TorusGeometry(r, Math.max(0.03, r * 0.012), 6, 64), basic(col, { transparent: true, opacity: op || 0.6, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }), x, y, z, p, false);
    m.rotation.x = PI / 2 + (tilt || 0); const s = spd || 0.3; anim((dt) => { m.rotation.z += dt * s; }); return m;
  }
  /** a burst of sparks at a point every few seconds (welding) */
  function sparks(x, y, z, p) {
    const n = LITE ? 20 : 50, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), life = new Float32Array(n);
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    const m = new T.Points(geo, new T.PointsMaterial({ size: 0.12, map: softTex["255,200,120"] || (softTex["255,200,120"] = tex(softC("255,200,120"))), transparent: true, blending: T.AdditiveBlending, depthWrite: false, color: 0xffc070 }));
    m.position.set(x, y, z); m.frustumCulled = false; (p || G).add(m);
    const lm = new T.PointLight(0x9ad0ff, 0, 18, 2); lm.position.set(x, y, z); (p || G).add(lm);
    let on = 0, nextOn = rr(1, 4);
    anim((dt, t) => { nextOn -= dt; if (nextOn < 0) { on = rr(0.6, 1.8); nextOn = rr(2, 6); } on -= dt; lm.intensity = on > 0 ? (Math.random() < 0.5 ? 3 : 1) : 0;
      for (let i = 0; i < n; i++) { life[i] -= dt; if (life[i] <= 0) { if (on > 0) { life[i] = rr(0.3, 0.9); pos[i * 3] = pos[i * 3 + 1] = pos[i * 3 + 2] = 0; vel[i * 3] = rr(-3, 3); vel[i * 3 + 1] = rr(0, 4); vel[i * 3 + 2] = rr(-3, 3); } else { pos[i * 3 + 1] = -999; continue; } }
        vel[i * 3 + 1] -= 9.8 * dt; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; }
      geo.attributes.position.needsUpdate = true; });
  }
  /** fire truck */
  function fireTruck(x, z, ry, p) {
    const g = grp(x, 0, z, ry, p), r = sm(0xc8221a, { roughness: 0.4, metalness: 0.3 }), dk = sm(0x1a1a1a);
    box(2.6, 2.2, 9, r, 0, 1.8, 0, g); box(2.5, 1.2, 2.4, sm(0x8fb0cc, { metalness: 0.9, roughness: 0.05 }), 0, 2.5, -3.6, g);
    box(2.7, 0.3, 9.2, dk, 0, 0.75, 0, g); box(0.6, 0.6, 2, sm(0xd8d8d8, { metalness: 0.8 }), 0, 3.2, -1.6, g);
    for (const sz of [-3.2, 0.8, 3.0]) { wheel(0.6, 0.5, -1.25, 0.6, sz, g); wheel(0.6, 0.5, 1.25, 0.6, sz, g); }
    beacon(-0.8, 3.0, -4.2, g, 0xff2010); beacon(0.8, 3.0, -4.2, g, 0x2050ff);
    box(2.62, 0.2, 9.02, sm(0xf2f2f2, { emissive: 0xffffff, emissiveIntensity: 0.2 }), 0, 1.4, 0, g);
    return kit(g, "fire");
  }
  /** mobile boarding stairs */
  function stairs(x, z, ry, h, p) {
    const g = grp(x, 0, z, ry, p), m = sm(0xe8e8e8, { metalness: 0.4, roughness: 0.4 }), dk = sm(0x3a3e44);
    box(1.6, 0.4, 4.5, dk, 0, 0.5, 0.5, g); for (const sz of [-1.3, 2.2]) { wheel(0.3, 0.25, -0.75, 0.3, sz, g); wheel(0.3, 0.25, 0.75, 0.3, sz, g); }
    const n = Math.round(h / 0.25); for (let i = 0; i < n; i++) box(1.1, 0.06, 0.32, m, 0, 0.8 + i * 0.25 * (h - 0.8) / h, 2.4 - i * 0.28, g);
    box(1.3, 0.08, 1.2, m, 0, h, 2.4 - n * 0.28 - 0.4, g);
    for (const sx of [-0.6, 0.6]) { const r = box(0.05, 0.05, n * 0.29, m, sx, h * 0.5 + 1.2, 2.4 - n * 0.14, g); r.rotation.x = Math.atan2(h - 0.8, n * 0.28); }
    return kit(g, "stairs", { size: h + 0.2 });
  }
  /** snowcat / tracked vehicle */
  function snowcat(x, z, ry, p) {
    const g = grp(x, 0, z, ry, p), m = sm(0xd8401a, { roughness: 0.5 }), dk = sm(0x1a1a1a, { roughness: 0.9 });
    for (const sx of [-1.1, 1.1]) box(0.8, 0.9, 4.2, dk, sx, 0.45, 0, g);
    box(2.2, 1.4, 3.4, m, 0, 1.5, 0.2, g); box(2.0, 0.8, 0.04, sm(0x8fb0cc, { metalness: 0.9, roughness: 0.05 }), 0, 1.8, -1.52, g);
    box(2.8, 0.9, 0.3, sm(0xe0e0e0), 0, 0.6, -2.4, g); beacon(0, 2.4, 0.5, g);
    box(0.4, 0.2, 0.04, glow(0xfff2c0, 1.5), -0.7, 1.2, -1.5, g); box(0.4, 0.2, 0.04, glow(0xfff2c0, 1.5), 0.7, 1.2, -1.5, g);
    return g;
  }
  /** fuel tank farm: n vertical tanks */
  function tanks(x, z, n, r, h, col) { for (let i = 0; i < n; i++) { const g = grp(x + (i % 3) * r * 2.6, 0, z + Math.floor(i / 3) * r * 2.6, 0); cyl(r, r, h, sm(col || 0xd8d4c8, { metalness: 0.4, roughness: 0.5 }), 0, h / 2, 0, g, 20); cyl(r * 1.02, r * 0.3, r * 0.4, sm(0xb8b4a8, { metalness: 0.4 }), 0, h + r * 0.2, 0, g, 20); for (let k = 1; k < 4; k++) mesh(new T.TorusGeometry(r * 1.01, 0.06, 4, 24), sm(0x8a8a86), 0, h * k / 4, 0, g).rotation.x = PI / 2; } }
  /** runway with markings + edge lights, centred at x,z running along ry */
  function runway(x, z, len, w, ry, o) {
    o = o || {}; const g = grp(x, 0.03, z, ry || 0, o.p);
    const c = cv(256, 2048), gg = c.getContext("2d"); gg.fillStyle = "#2c2e30"; gg.fillRect(0, 0, 256, 2048); mottle(gg, 256, 2048, 16, 0.2); speckle(gg, 256, 2048, 30);
    gg.fillStyle = "#f2f2f2"; for (let y = 120; y < 1930; y += 60) gg.fillRect(124, y, 8, 32); for (const y of [20, 1990]) for (let x = 20; x < 236; x += 22) if (x < 110 || x > 140) gg.fillRect(x, y, 12, 40);
    gg.fillRect(6, 0, 4, 2048); gg.fillRect(246, 0, 4, 2048); gg.fillStyle = "rgba(10,10,10,0.35)"; for (let i = 0; i < 40; i++) gg.fillRect(118 + rr(-12, 12), rr(80, 1960), rr(6, 14), rr(60, 200));
    const rw = plane(w, len, std(0xffffff, { map: tex(c), roughness: 0.85 }), 0, 0, 0, g); rw.rotation.x = -PI / 2; rw.receiveShadow = true;
    const n = LITE ? 30 : 70, pos = new Float32Array(n * 2 * 3); for (let i = 0; i < n; i++) for (const k of [0, 1]) { const q = (i * 2 + k) * 3; pos[q] = (k ? 1 : -1) * (w / 2 + 1); pos[q + 1] = 0.35; pos[q + 2] = -len / 2 + i * len / (n - 1); }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3));
    const pm = new T.Points(geo, new T.PointsMaterial({ size: o.lightSize || 1.6, color: o.lightCol || 0xfff0c8, map: softTex["255,255,255"] || (softTex["255,255,255"] = tex(softC("255,255,255"))), transparent: true, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false })); g.add(pm);
    return g;
  }
  /** a waterfall (scrolling streak sheet) with spray at the base */
  function waterfall(x, y, z, w, h, ry, p) {
    const c = cv(128, 256), gg = c.getContext("2d"); gg.fillStyle = "rgba(220,235,240,0.55)"; gg.fillRect(0, 0, 128, 256); for (let i = 0; i < 140; i++) { gg.fillStyle = `rgba(255,255,255,${rr(0.15, 0.8)})`; gg.fillRect(rr(0, 128), rr(0, 256), rr(1, 4), rr(20, 90)); }
    const t2 = tex(c, Math.max(1, w / 12), Math.max(1, h / 25)); const m = plane(w, h, new T.MeshBasicMaterial({ map: t2, transparent: true, opacity: 0.85, depthWrite: false, side: T.DoubleSide }), x, y + h / 2, z, p); m.rotation.y = ry || 0;
    anim((dt) => { t2.offset.y += dt * 0.9; });
    points(LITE ? 60 : 160, [x - w * 0.7, x + w * 0.7, y, y + h * 0.25, z - 6, z + 6], { v: [0, 2.5, 0], jit: 1.5, size: 2.2, rgb: "235,245,250", op: 0.35 });
    return m;
  }
  /** a strip of flowing water (river) */
  function river(x, z, w, len, ry) { const c = cv(128, 512), gg = c.getContext("2d"); gg.fillStyle = "#2a5a5c"; gg.fillRect(0, 0, 128, 512); for (let i = 0; i < 160; i++) { gg.fillStyle = `rgba(200,230,230,${rr(0.05, 0.3)})`; gg.fillRect(rr(0, 128), rr(0, 512), rr(2, 30), rr(2, 6)); }
    const t2 = tex(c, w / 20, len / 40); const m = plane(w, len, std(0xffffff, { map: t2, roughness: 0.15, metalness: 0.3 }), x, 0.15, z); m.rotation.set(-PI / 2, 0, ry || 0); anim((dt) => { t2.offset.y -= dt * 0.25; }); return m; }
  /** distant aircraft trail crossing the sky (a tiny jet + contrail) every so often */
  function skyTraffic(y, dist, n) {
    for (let i = 0; i < (n || 2); i++) { const g = grp(0, y + rr(-30, 60), 0, 0); const j = box(1.6, 0.4, 3.2, basic(0x30343a), 0, 0, 0, g); const trail = mesh(new T.CylinderGeometry(0.4, 1.4, 160, 8, 1, true), basic(0xffffff, { transparent: true, opacity: 0.35, depthWrite: false }), 0, 0, 82, g, false); trail.rotation.x = PI / 2;
      const ph = rnd() * 100, sp = rr(0.012, 0.02), side = rnd() < 0.5 ? -1 : 1, dd = dist * rr(0.8, 1.2);
      anim((dt, t) => { const u = ((t * sp + ph / 100) % 1) * 2 - 1; g.position.x = u * dist * 1.5 * side; g.position.z = -dd + u * dist * 0.4; g.rotation.y = side > 0 ? -PI / 2 - 0.25 : PI / 2 + 0.25; }); }
  }
  /** a distant ship silhouette */
  function ship(x, z, len, ry, col, p) { const g = grp(x, 0, z, ry || 0, p), m = sm(col || 0x5a6068, { roughness: 0.7 });
    const hull = box(len * 0.12, len * 0.06, len, m, 0, len * 0.02, 0, g); box(len * 0.08, len * 0.06, len * 0.22, m, 0, len * 0.08, len * 0.05, g); box(len * 0.05, len * 0.05, len * 0.08, m, 0, len * 0.13, len * 0.05, g); mast(0, len * 0.05, len * 0.1, g, len * 0.15); radar(0, len * 0.1, -len * 0.2, len * 0.012, "bar", g); return g; }

  /** the old one-line crew calls, now built on the jointed rig */
  function person(o) {
    o = o || {}; const pn = o.act === "signal" ? "wands" : o.act === "work" ? "panel" : o.act === "kneel" ? "kneel" : o.act === "look" ? "look" : "idle";
    const props = pn === "wands" ? ["wands"] : pn === "panel" || o.clip ? ["tablet"] : pn === "kneel" ? ["wrench"] : [];
    const P = rig({ outfit: "ground", top: o.vest || 0xd8ff2a, suit: o.suit, hat: o.hat || "none", helmet: o.helmet, x: o.x, z: o.z, ry: o.ry, p: o.p, props });
    for (const k in P.props) { const m = P.props[k]; if (m.parts) m.parts.forEach((q) => (q.visible = true)); else m.visible = true; }
    const ph = rnd() * 9;
    if (o.path) {
      const path = o.path, sp = o.speed || 1.25; let i = 0; P.root.position.set(path[0][0], 0, path[0][1]);
      anim((dt, t) => { const tg = path[(i + 1) % path.length], dx = tg[0] - P.root.position.x, dz = tg[1] - P.root.position.z, d = Math.hypot(dx, dz);
        if (d < 0.3) { i = (i + 1) % path.length; return; }
        let dr = Math.atan2(dx, dz) - P.root.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2; P.root.rotation.y += dr * Math.min(1, dt * 4);
        const m = Math.min(sp * dt, d); P.root.position.x += Math.sin(P.root.rotation.y) * m; P.root.position.z += Math.cos(P.root.rotation.y) * m;
        pose(P, o.clip ? "carry" : "walk", (t + ph) * sp * 0.75, dt, sp); if (o.clip) { P.B[0].rotation.x = -0.9; P.B[1].rotation.x = -1.2; } });
    } else anim((dt, t) => pose(P, pn, t + ph, dt));
    CREW.push({ P, react: () => {} });
    return P;
  }

  /* ======================= IN-FLIGHT SHOW: moving land, manoeuvres, camera director ======================= */
  const flyingShow = (R, S, cfg) => {
    if (LITE) return;
    // ---- wingtip vortex trails ----
    const NT = 160, tpos = new Float32Array(NT * 2 * 3).fill(-9999), tgeo = new T.BufferGeometry(); tgeo.setAttribute("position", new T.BufferAttribute(tpos, 3));
    const tr = new T.Points(tgeo, new T.PointsMaterial({ size: 0.9, map: softTex["255,255,255"] || (softTex["255,255,255"] = tex(softC("255,255,255"))), transparent: true, opacity: 0.55, depthWrite: false })); tr.frustumCulled = false; G.add(tr); let th = 0;
    // ---- manoeuvre library: each returns {x,y,z,p,yw,r} for u in 0..1 and must start and end level ----
    const bell = (u) => Math.sin(u * PI), sm3 = (u) => u * u * (3 - 2 * u);
    const MAN = {
      cruise: { d: 6, f: (u, t) => ({ x: 0, y: Math.sin(t * 0.6) * 0.6, z: 0, p: 0, yw: 0, r: Math.sin(t * 0.4) * 0.06 }) },
      bank: { d: 7, f: (u) => ({ x: -S * 2.5 * bell(u), y: 0, z: 0, p: 0.05 * bell(u), yw: 0.35 * Math.sin(u * PI * 2) * 0.5, r: 1.0 * bell(u) }) },
      bankR: { d: 7, f: (u) => ({ x: S * 2.5 * bell(u), y: 0, z: 0, p: 0.05 * bell(u), yw: -0.35 * Math.sin(u * PI * 2) * 0.5, r: -1.0 * bell(u) }) },
      aileron: { d: 3.6, f: (u) => ({ x: 0, y: S * 0.15 * bell(u), z: 0, p: 0, yw: 0, r: PI * 2 * sm3(u) }) },
      barrel: { d: 6, f: (u) => { const a = PI * 2 * sm3(u); return { x: -Math.sin(a) * S * 1.4, y: (1 - Math.cos(a)) * S * 1.0, z: 0, p: 0.12 * bell(u), yw: 0, r: a }; } },
      loop: { d: 9, f: (u) => { const a = PI * 2 * sm3(u), rr2 = S * 5; return { x: 0, y: (1 - Math.cos(a)) * rr2, z: -Math.sin(a) * rr2 * 0.6, p: a, yw: 0, r: 0 }; } },
      climbRoll: { d: 9, f: (u) => { const up = sm3(Math.min(1, u * 3)) * (1 - sm3(Math.max(0, (u - 0.66) * 3))); return { x: 0, y: S * 6 * bell(u), z: 0, p: 1.25 * up, yw: 0, r: PI * 2 * sm3(Math.min(1, Math.max(0, (u - 0.25) * 2.4))) }; } },
      highG: { d: 6, f: (u) => ({ x: -S * 2.8 * bell(u), y: S * 0.8 * bell(u), z: 0, p: 0.18 * bell(u), yw: 0.15 * bell(u), r: 1.35 * bell(u), g: bell(u) }) },
      splitS: { d: 8, f: (u) => { const r1 = sm3(Math.min(1, u * 4)), a = PI * 2 * sm3(Math.max(0, (u - 0.2) / 0.8)); return { x: 0, y: -(1 - Math.cos(a)) * S * 4, z: Math.sin(a) * S * 2.4, p: -a, yw: 0, r: PI * r1 * (1 - sm3(Math.max(0, (u - 0.8) * 5))) }; } },
      knife: { d: 6, f: (u) => ({ x: 0, y: 0, z: 0, p: 0.04 * bell(u), yw: -0.05 * bell(u), r: (PI / 2) * sm3(Math.min(1, u * 4)) * (1 - sm3(Math.max(0, (u - 0.75) * 4))) }) },
      dive: { d: 7, f: (u) => ({ x: 0, y: -S * 4 * bell(u), z: 0, p: -0.45 * Math.sin(u * PI * 2) * 0.6, yw: 0, r: 0 }) },
    };
    const AGILE = ["aileron", "barrel", "loop", "climbRoll", "highG", "splitS", "knife", "bank", "bankR", "dive", "cruise"], HEAVY = ["cruise", "bank", "bankR", "dive", "cruise"];
    let man = "cruise", mt = 0, prev = null;
    // ---- camera director ----
    const SHOTS = ["chase", "side", "front", "rear", "wide", "close", "under"]; let shot = "chase", st = 0, sDur = 7, camP = null, camL = null;
    const shotPos = (k, m, q, s) => { const o = new T.Vector3();
      switch (k) { case "chase": o.set(s * 0.3, s * 0.2, s * 1.3); break; case "side": o.set(s * 1.5, s * 0.08, -s * 0.1); break; case "front": o.set(-s * 0.45, s * 0.12, -s * 1.6); break;
        case "rear": o.set(-s * 0.6, -s * 0.05, s * 1.1); break; case "wide": o.set(s * 3.2, s * 1.4, s * 2.6); break; case "close": o.set(s * 0.42, s * 0.18, -s * 0.28); break; case "under": o.set(s * 0.6, -s * 0.55, s * 0.7); break; }
      if (k === "chase" || k === "close") o.applyQuaternion(q); return o.add(m.position); };
    const qT = new T.Quaternion(), eu = new T.Euler(0, 0, 0, "YXZ"), look = new T.Vector3(), tmp = new T.Vector3();
    cfg.drive = (dt, m, user) => {
      if (!m) return null; const s = HV_SIZE(m);
      const heavy = s > 34; mt += dt; const M = MAN[man];
      if (mt >= M.d) { mt = 0; prev = man; const L2 = heavy ? HEAVY : AGILE; do { man = L2[(Math.random() * L2.length) | 0]; } while (man === prev && L2.length > 1); }
      const st2 = MAN[man].f(Math.min(1, mt / MAN[man].d), mt);
      m.position.set(st2.x, st2.y, st2.z); eu.set(st2.p, st2.yw, st2.r, "YXZ"); m.quaternion.setFromEuler(eu);
      // trails from the wingtips in hard pulls / rolls
      const d = m.userData.dims || { span: s * 0.6 }, g = (st2.g || 0) + Math.min(1, Math.abs(st2.p) * 0.8) * 0.6;
      th = (th + 1) % NT; for (const sx of [0, 1]) { const i = (sx * NT + th) * 3; if (g > 0.35) { tmp.set((sx ? 1 : -1) * d.span * 0.48, 0, d.len * 0.05).applyQuaternion(m.quaternion).add(m.position); tpos[i] = tmp.x; tpos[i + 1] = tmp.y; tpos[i + 2] = tmp.z; } else { tpos[i + 1] = -9999; } }
      for (let i = 0; i < NT * 2; i++) tpos[i * 3 + 2] += dt * 120; tgeo.attributes.position.needsUpdate = true;
      for (const f of m.userData.flames || []) { f.flame.scale.setScalar(1 + (st2.g || 0) * 0.4 + Math.abs(Math.sin(mt * 30)) * 0.05); }
      if (user) { camP = null; return null; }
      st += dt; if (st > sDur) { st = 0; sDur = rr(6, 9); let n; do { n = SHOTS[(Math.random() * SHOTS.length) | 0]; } while (n === shot); shot = n; }
      const want = shotPos(shot, m, m.quaternion, s); look.copy(m.position);
      if (!camP) { camP = want.clone(); camL = look.clone(); }
      const k = 1 - Math.exp(-dt * (shot === "front" ? 1.2 : 2.2)); camP.lerp(want, k); camL.lerp(look, 1 - Math.exp(-dt * 6));
      return { pos: camP, look: camL };
    };
    cfg.maxR = 600;
  };
  /* what js/hangars-scenes.js works with */
  H.SCENES = {};
  H.K = { rnd, rr, pick, cv, tex, mottle, softC, gradC, signC, std, basic, glow, sm, add, mesh, box, cyl, grp, plane, sign, beam, anim, evt, flyJet, aim, sfx, blip: (...a) => blip(...a), swell: (...a) => swell(...a), alarmEvt, points, rain, wheel, beacon, kit, toolCart, tug, fuelTruck, ladder, crate, cone, missile, missileRack, screenCart, genset, sandbags, palm, jeep, heater, robotArm, holo, trophies, worker, jetCrew, person, rig, pose, inst, pines, scatter, terrain, mast, radar, searchlight, heli, drone, drive, windsock, tower, crane, screen, ring, sparks, fireTruck, stairs, snowcat, tanks, runway, waterfall, river, skyTraffic, ship,
    get G() { return G; }, set G(g) { G = g; }, get LITE() { return LITE; }, get lfx() { return LFX; }, softTex, flying: flyingShow, holoJet(m) { H._holoJet = m; return m; } };
  const HV_SIZE = (m) => { const d = m.userData.dims; return d ? Math.max(d.len, d.span) : 20; };

  H.build = function (id, size) {
    LITE = H.lite(); TS = LITE ? 512 : 1024; EVTS = []; FLY = []; LFX = { k: 1, flash: 0, flashCol: 0xffffff, fog: 1 }; seed = 7 + H.LIST.findIndex((h) => h.id === id) * 101; ANIM = []; beamTex = null; for (const k in softTex) delete softTex[k];
    const S = Math.max(9, size * 0.62);                                // half-size of the jet's parking box
    const R = H.roomR(size); H._holoJet = null;
    G = new T.Group(); G.name = "hangarSet";
    const own = H.SCENES[id] || H.SCENES.airbase; H.kitb.u = R / 40; H.kitb.begin(); GC = {}; MCc = {}; CREW = []; AVOID = null; winT = null;
    let cfg;
    try { cfg = own(R, S, H.K); } catch (e) { console.warn("hangar build", id, e); cfg = { bg: 0x10151c, fog: [0x10151c, 60, 300], hemi: [0xffffff, 0x222222, 0.6], key: [0xffffff, 1.5, [30, 60, 20]], rim: [0x88aaff, 0.6, [-40, 20, -40]], grade: {}, maxR: 80, ceil: 60, amb: "hangar" }; }
    const anims = ANIM, evts = EVTS, lfx = LFX; let t = 0;
    // big glossy floors catch a pin-point light highlight that bloom turns into a white blob: cap their gloss
    G.traverse((o) => { const m = o.material, gp = o.geometry && o.geometry.parameters;
      if (m && m.roughness != null && gp && gp.width && gp.height && gp.width * gp.height > 300 && m.roughness < 0.7 && !m.userData.keepRough) m.roughness = 0.7; });
    if (H.kitb) H.kitb.end(cfg);
    cfg.g = G; cfg.id = id; cfg.R = R; cfg.S = S; const crew = CREW;
    cfg.onJet = () => { for (const c of crew) c.react(rr(1.6, 3.2)); };
    cfg.lfx = lfx; cfg.fly = FLY;
    cfg.update = (dt) => {
      t += dt; for (const f of anims) f(dt, t);
      for (const e of evts) {
        if (e.k < 0) { e.left -= dt; if (e.left <= 0) e.k = 0; continue; }
        e.k = Math.min(1, e.k + dt / e.dur); e.fn(e.k, dt);
        if (e.k >= 1) { e.k = -1; e.left = rr(e.a, e.b); }
      }
    };
    /** start an event now (the showroom button / tests) */
    cfg.fire = (name) => { for (const e of evts) if (!name || e.name === name) { if (e.k < 0) e.k = 0; return e.name; } return null; };
    cfg.events = evts.map((e) => e.name); cfg.evts = evts;
    G = null;
    return cfg;
  };
  H.dispose = function (set) {
    if (!set || !set.g) return; if (set.free) set.free();
    for (const m of set.fly || []) if (m.parent) m.parent.remove(m);   // fly-by jets share geometry with the game's jets
    // downloaded props and crew (userData.kit) share their geometry and textures with every hangar: leave them loaded
    const walk = (o) => {
      if (o.userData.kit) return;
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { for (const k of ["map", "emissiveMap", "roughnessMap", "bumpMap", "alphaMap", "normalMap"]) if (m[k]) m[k].dispose(); m.dispose(); }
      for (const c of o.children) walk(c);
    };
    walk(set.g);
    if (set.g.parent) set.g.parent.remove(set.g);
  };
  /** the sci-fi hangar's hologram shows the selected jet's numbers */
  H.jetInfo = function (id) {
    const m = H._holoJet; if (!m || !m.parent) return;
    const a = RJ.AIRCRAFT[id]; if (!a) return; const st = RJ.aircraftStats(id), F = a.flight;
    const c = m.material.map.image, g = c.getContext("2d"), cc = "0,229,255";
    g.clearRect(0, 0, 512, 320); g.fillStyle = `rgba(${cc},0.08)`; g.fillRect(0, 0, 512, 320); g.strokeStyle = `rgba(${cc},0.9)`; g.lineWidth = 3; g.strokeRect(6, 6, 500, 308); g.beginPath(); g.moveTo(6, 60); g.lineTo(506, 60); g.stroke();
    g.fillStyle = `rgba(${cc},1)`; g.font = "bold 30px monospace"; g.fillText(a.name.toUpperCase().slice(0, 26), 20, 44); g.font = "24px monospace";
    [`MAX SPEED  M${st.mach.toFixed(2)}`, `G LIMIT    ${F.gmax} G`, `ROLL RATE  ${F.roll}°/s`, `MISSILES   ${a.msl && a.msl.n ? a.msl.n : 0}`, `STATUS     READY`].forEach((l, i) => g.fillText(l, 20, 100 + i * 42));
    for (let y = 0; y < 320; y += 4) { g.fillStyle = "rgba(0,0,0,0.18)"; g.fillRect(0, y, 512, 2); }
    m.material.map.needsUpdate = true;
  };

  /* ======================= ambient sound ======================= */
  const AMB = { kind: null, master: null, nodes: [], next: {} };
  function AUc() { const AU = RJ.audio; return AU && AU.ctx && AU.white && AU.envBus ? AU : null; }
  function noise(AU, type, f, q, gain, lfo) {
    const ctx = AU.ctx, src = ctx.createBufferSource(); src.buffer = AU.white; src.loop = true;
    const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(fl).connect(g).connect(AMB.master); src.start(0, Math.random() * 2); AMB.nodes.push(src);
    if (lfo) { const o = ctx.createOscillator(); o.frequency.value = lfo[0]; const lg = ctx.createGain(); lg.gain.value = gain * lfo[1]; o.connect(lg).connect(g.gain); o.start(); AMB.nodes.push(o); if (lfo[2]) { const fg = ctx.createGain(); fg.gain.value = lfo[2]; o.connect(fg).connect(fl.frequency); } }
    return g;
  }
  function tone(AU, f, gain, type) { const ctx = AU.ctx, o = ctx.createOscillator(); o.type = type || "sine"; o.frequency.value = f; const g = ctx.createGain(); g.gain.value = gain; o.connect(g).connect(AMB.master); o.start(); AMB.nodes.push(o); return o; }
  function blip(f0, f1, dur, gain, type, filt) {
    const AU = AUc(); if (!AU || !AMB.master) return; const ctx = AU.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type || "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur * 0.2)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let n = o; if (filt) { const fl = ctx.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = filt; o.connect(fl); n = fl; } n.connect(g).connect(AMB.master); o.start(t); o.stop(t + dur + 0.05);
  }
  function swell(f, dur, gain, q) {
    const AU = AUc(); if (!AU || !AMB.master) return; const ctx = AU.ctx, t = ctx.currentTime;
    const src = ctx.createBufferSource(); src.buffer = AU.white; const fl = ctx.createBiquadFilter(); fl.type = q ? "bandpass" : "lowpass"; fl.frequency.value = f; fl.Q.value = q || 0.7;
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.4); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(fl).connect(g).connect(AMB.master); src.start(t, Math.random()); src.stop(t + dur + 0.1);
  }
  function radioChatter() { const AU = AUc(); if (!AU) return; const n = 3 + (Math.random() * 5 | 0); for (let i = 0; i < n; i++) setTimeout(() => blip(rr(500, 900), rr(400, 800), rr(0.08, 0.2), 0.02, "sawtooth", 1500), i * rr(90, 160)); setTimeout(() => swell(2000, 0.25, 0.02, 2), n * 130); }
  const EVENTS = {
    hangar: [[6, 14, () => swell(220, 5, 0.05)], [4, 9, () => blip(2400, 2000, 0.05, 0.02, "square")]],
    deck: [[5, 10, radioChatter], [7, 16, () => swell(300, 4, 0.08)], [3, 7, () => blip(2600, 3200, 0.25, 0.012, "sine")]],
    bunker: [[1.5, 4, () => blip(1300, 650, 0.12, 0.05)], [12, 25, () => { for (let i = 0; i < 4; i++) setTimeout(() => blip(780, 620, 0.5, 0.02, "square", 900), i * 650); }], [8, 15, () => swell(90, 6, 0.1)]],
    stealth: [[6, 12, () => blip(1800, 1800, 0.08, 0.015)], [10, 20, () => swell(150, 3, 0.04)]],
    desert: [[3, 8, () => swell(700, 3, 0.05, 1.5)], [10, 25, () => swell(200, 6, 0.04)]],
    arctic: [[3, 6, () => swell(500, 4, 0.07, 3)], [10, 18, () => blip(300, 200, 0.2, 0.03, "triangle")]],
    scifi: [[2, 5, () => blip(rr(900, 1600), rr(900, 1600), 0.09, 0.02)], [6, 12, () => { blip(500, 1500, 0.6, 0.015, "sine"); }], [9, 15, () => swell(3000, 1.2, 0.015, 4)]],
    jungle: [[1.2, 3.5, () => { const f = rr(2200, 4200); blip(f, f * rr(0.7, 1.4), rr(0.06, 0.15), 0.03); setTimeout(() => blip(f * 1.1, f * 0.8, 0.08, 0.025), 120); }], [8, 20, () => swell(80, 4, 0.12)]],
    cave: [[2, 5, () => blip(1500, 700, 0.1, 0.04)], [8, 16, () => swell(260, 6, 0.06, 2)], [15, 30, () => { blip(1800, 1200, 1.2, 0.02, "sine", 1500); }]],
    flying: [[6, 12, () => swell(400, 3, 0.04, 1)]]
  };
  H.ambient = function (kind) {
    if (kind === AMB.kind && (AMB.master || !kind)) return;
    const AU = AUc();
    if (AMB.master && AU) { const old = AMB.master, nodes = AMB.nodes, t = AU.ctx.currentTime; old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + 0.8); setTimeout(() => { for (const n of nodes) try { n.stop(); } catch (e) { } old.disconnect(); }, 900); }
    AMB.master = null; AMB.nodes = []; AMB.kind = kind; AMB.next = {};
    if (!kind || !AU) { if (!AU) AMB.kind = null; return; }
    const ctx = AU.ctx; AMB.master = ctx.createGain(); AMB.master.gain.value = 0; AMB.master.connect(AU.envBus);
    AMB.master.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
    switch (kind) {
      case "hangar": tone(AU, 60, 0.012); tone(AU, 120, 0.006); noise(AU, "lowpass", 300, 0.7, 0.05); noise(AU, "bandpass", 900, 0.6, 0.012, [0.1, 0.4]); break;
      case "deck": noise(AU, "bandpass", 500, 0.5, 0.09, [0.13, 0.5, 150]); noise(AU, "lowpass", 220, 0.7, 0.14, [0.09, 0.6]); noise(AU, "highpass", 2500, 0.5, 0.012, [0.2, 0.5]); break;
      case "bunker": tone(AU, 42, 0.03); tone(AU, 84, 0.008); noise(AU, "lowpass", 120, 0.7, 0.12, [0.05, 0.3]); break;
      case "stealth": tone(AU, 50, 0.015); tone(AU, 100, 0.01); tone(AU, 150, 0.004); noise(AU, "bandpass", 600, 0.4, 0.02, [0.07, 0.3]); break;
      case "desert": noise(AU, "bandpass", 600, 0.5, 0.1, [0.11, 0.7, 250]); noise(AU, "bandpass", 5200, 8, 0.03, [28, 0.9]); break;
      case "arctic": noise(AU, "bandpass", 700, 2.5, 0.12, [0.09, 0.8, 350]); noise(AU, "lowpass", 260, 0.7, 0.08, [0.06, 0.5]); tone(AU, 55, 0.01); break;
      case "scifi": tone(AU, 55, 0.018, "sine"); tone(AU, 110.5, 0.01, "triangle"); tone(AU, 220.7, 0.004, "sine"); noise(AU, "bandpass", 1800, 3, 0.008, [0.3, 0.6, 600]); break;
      case "jungle": noise(AU, "highpass", 1800, 0.5, 0.06); noise(AU, "bandpass", 700, 0.5, 0.05); noise(AU, "lowpass", 260, 0.7, 0.07, [0.1, 0.6]); break;
      case "cave": noise(AU, "bandpass", 380, 3, 0.07, [0.07, 0.7, 120]); tone(AU, 48, 0.012); break;
      case "flying": noise(AU, "lowpass", 180, 0.7, 0.22); noise(AU, "bandpass", 900, 0.5, 0.06, [0.15, 0.3]); noise(AU, "highpass", 3000, 0.5, 0.02); tone(AU, 70, 0.02, "sawtooth"); break;
    }
  };
  H.tickAudio = function (dt) {
    const ev = EVENTS[AMB.kind]; if (!ev || !AMB.master) return;
    ev.forEach((e, i) => { if (AMB.next[i] == null) AMB.next[i] = rr(e[0], e[1]) * 0.5; AMB.next[i] -= dt; if (AMB.next[i] <= 0) { AMB.next[i] = rr(e[0], e[1]); try { e[2](); } catch (x) { } } });
  };
})(window.RJ);

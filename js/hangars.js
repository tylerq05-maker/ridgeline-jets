/* Jet City — hangar showrooms for the jet picker.
 * Ten scenes built entirely in code (no downloaded models): rooms, props, ground crew, weather, lighting and an
 * ambient sound bed for each, plus a trophy case filled from Beast Hunt and the Ace Campaign.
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
  function blotch(g, w, h, n, r0, r1, rgb, a0, a1) {
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, r = rr(r0, r1), gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${rgb},${rr(a0, a1)})`); gr.addColorStop(0.6, `rgba(${rgb},${rr(a0, a1) * 0.4})`); gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * rr(0.5, 1), rnd() * PI, 0, PI * 2); g.fill();
    }
  }
  function concrete(o) {
    o = o || {}; const S = o.size || TS, c = cv(S), g = c.getContext("2d");
    g.fillStyle = o.base || "#8a8a86"; g.fillRect(0, 0, S, S);
    mottle(g, S, S, 6, 0.45); mottle(g, S, S, 24, 0.3); mottle(g, S, S, 96, 0.22); mottle(g, S, S, 256, 0.12);
    speckle(g, S, S, o.speck || 22);
    blotch(g, S, S, o.stains == null ? 7 : o.stains, S * 0.02, S * 0.09, o.stainRgb || "22,18,14", 0.18, 0.5); // oil and water stains
    blotch(g, S, S, o.light || 4, S * 0.05, S * 0.15, "255,255,255", 0.04, 0.1);
    if (o.tyres) { g.strokeStyle = "rgba(15,15,15,0.18)"; for (let i = 0; i < o.tyres; i++) { g.lineWidth = rr(S * 0.012, S * 0.025); g.beginPath(); const x = rnd() * S; g.moveTo(x, -10); g.bezierCurveTo(x + rr(-S * 0.3, S * 0.3), S * 0.3, x + rr(-S * 0.3, S * 0.3), S * 0.7, x + rr(-S * 0.2, S * 0.2), S + 10); g.stroke(); } }
    const J = o.joints == null ? 2 : o.joints;
    for (let i = 0; i <= J; i++) { const p = (i / J) * S; g.fillStyle = "rgba(0,0,0,0.45)"; g.fillRect(p - 1.5, 0, 3, S); g.fillRect(0, p - 1.5, S, 3); g.fillStyle = "rgba(255,255,255,0.08)"; g.fillRect(p + 1.5, 0, 1, S); g.fillRect(0, p + 1.5, S, 1); }
    if (o.cracks) { g.strokeStyle = "rgba(0,0,0,0.35)"; g.lineWidth = 1; for (let i = 0; i < o.cracks; i++) { let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 12; k++) { x += rr(-14, 14); y += rr(-14, 14); g.lineTo(x, y); } g.stroke(); } }
    return c;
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
  function cloudC(S) {
    S = S || 512; const c = cv(S), g = c.getContext("2d");
    for (let i = 0; i < 70; i++) { const x = rr(0.15, 0.85) * S, y = rr(0.3, 0.75) * S, r = rr(0.06, 0.2) * S, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(0, 0, S, S); }
    return c;
  }
  function cloudSeaC(S) {
    const c = cv(S), g = c.getContext("2d"); g.clearRect(0, 0, S, S);
    for (let i = 0; i < 420; i++) { const x = rnd() * S, y = rnd() * S, r = rr(0.02, 0.09) * S, sh = rr(0.75, 1); for (const [dx, dy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r); gr.addColorStop(0, `rgba(${255 * sh | 0},${255 * sh | 0},${255 | 0},0.5)`); gr.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = gr; g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2); } }
    return c;
  }
  function rockC(base, S) {
    S = S || TS; const c = cv(S), g = c.getContext("2d"); g.fillStyle = base || "#6b6259"; g.fillRect(0, 0, S, S);
    mottle(g, S, S, 5, 0.6); mottle(g, S, S, 20, 0.45); mottle(g, S, S, 80, 0.3); mottle(g, S, S, 300, 0.18); speckle(g, S, S, 30);
    g.strokeStyle = "rgba(0,0,0,0.4)"; for (let i = 0; i < 40; i++) { g.lineWidth = rr(1, 3); let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 10; k++) { x += rr(-30, 30); y += rr(-10, 30); g.lineTo(x, y); } g.stroke(); }
    blotch(g, S, S, 12, S * 0.05, S * 0.15, "60,70,40", 0.1, 0.3);
    return c;
  }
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
  function decal(c, w, h, x, z, ry, o) { const m = plane(w, h, new T.MeshStandardMaterial(Object.assign({ map: tex(c), transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }, o || {})), x, 0.03, z); m.rotation.x = -PI / 2; m.rotation.z = ry || 0; m.receiveShadow = true; return m; }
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
  /** jagged distant ridgeline all round (or an arc), fading into the haze */
  function ridges(radius, h0, h1, color, seg, arc, a0, yb) {
    const n = seg || 160, pos = [], idx = [], A = arc || PI * 2, s0 = a0 || 0;
    for (let i = 0; i <= n; i++) {
      const a = s0 + (i / n) * A, f = i / n * 9.0;
      const h = h0 + (h1 - h0) * (0.5 + 0.28 * Math.sin(f * 1.7 + 1) + 0.16 * Math.sin(f * 4.3) + 0.08 * Math.sin(f * 11.7) + 0.05 * (rnd() - 0.5));
      pos.push(Math.sin(a) * radius, yb || 0, -Math.cos(a) * radius, Math.sin(a) * radius, h, -Math.cos(a) * radius);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new T.Mesh(geo, basic(color, { side: T.DoubleSide, fog: true })); G.add(m); return m;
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
  function person(o) {
    o = o || {};
    const g = grp(o.x, 0, o.z, o.ry || 0, o.p), suit = std(o.suit || 0x3c4a5a, { roughness: 0.85 }), vest = std(o.vest || 0xd8ff2a, { roughness: 0.6, emissive: o.vest || 0xd8ff2a, emissiveIntensity: 0.08 });
    const skin = std(pick(SKIN), { roughness: 0.6 }), boot = std(0x1c1a18, { roughness: 0.8 });
    const leg = (sx) => { const hip = grp(sx * 0.1, 0.92, 0, 0, g); cyl(0.075, 0.065, 0.86, suit, 0, -0.43, 0, hip, 8); box(0.13, 0.1, 0.28, boot, 0, -0.87, 0.05, hip); return hip; };
    const arm = (sx) => { const sh = grp(sx * 0.25, 1.46, 0, 0, g); cyl(0.058, 0.05, 0.6, o.vestArms ? vest : suit, 0, -0.3, 0, sh, 8); mesh(new T.SphereGeometry(0.055, 8, 6), o.gloves ? boot : skin, 0, -0.62, 0, sh); return sh; };
    const lL = leg(-1), lR = leg(1), aL = arm(-1), aR = arm(1);
    box(0.42, 0.56, 0.24, suit, 0, 1.22, 0, g);
    box(0.45, 0.42, 0.27, vest, 0, 1.28, 0, g);
    if (o.stripe !== false) box(0.46, 0.05, 0.28, std(0xdddddd, { emissive: 0xffffff, emissiveIntensity: 0.25, roughness: 0.3 }), 0, 1.2, 0, g);
    cyl(0.05, 0.06, 0.1, skin, 0, 1.55, 0, g, 8);
    mesh(new T.SphereGeometry(0.115, 14, 10), skin, 0, 1.71, 0.01, g);
    const hm = std(o.helmet || 0xf2f2f2, { roughness: 0.35 });
    if (o.hat === "cranial") { mesh(new T.SphereGeometry(0.13, 14, 8, 0, PI * 2, 0, PI * 0.55), hm, 0, 1.73, 0, g); mesh(new T.TorusGeometry(0.1, 0.03, 6, 12), std(0x222222), -0.12, 1.7, 0, g).rotation.y = PI / 2; mesh(new T.TorusGeometry(0.1, 0.03, 6, 12), std(0x222222), 0.12, 1.7, 0, g).rotation.y = PI / 2; }
    else if (o.hat === "hood") mesh(new T.SphereGeometry(0.15, 14, 8, 0, PI * 2, 0, PI * 0.6), std(o.suit || 0x445566, { roughness: 0.95 }), 0, 1.71, -0.01, g);
    else if (o.hat === "cap") { mesh(new T.SphereGeometry(0.122, 14, 8, 0, PI * 2, 0, PI * 0.45), hm, 0, 1.72, 0, g); box(0.16, 0.02, 0.12, hm, 0, 1.75, 0.13, g); }
    else if (o.hat !== "none") mesh(new T.SphereGeometry(0.13, 14, 8, 0, PI * 2, 0, PI * 0.5), hm, 0, 1.72, 0, g);
    if (o.clip) box(0.22, 0.3, 0.02, std(0x8a6a3a), 0.05, 1.05, 0.22, aR).rotation.x = -0.4;
    const P = { g, lL, lR, aL, aR, ph: rnd() * 6 };
    if (o.path) { // walk a loop of points
      const path = o.path, sp = o.speed || 1.25; let i = 0;
      g.position.set(path[0][0], 0, path[0][1]);
      anim((dt, t) => {
        const tgt = path[(i + 1) % path.length], dx = tgt[0] - g.position.x, dz = tgt[1] - g.position.z, d = Math.hypot(dx, dz);
        if (d < 0.3) { i = (i + 1) % path.length; return; }
        const want = Math.atan2(dx, dz); let dr = want - g.rotation.y; while (dr > PI) dr -= PI * 2; while (dr < -PI) dr += PI * 2;
        g.rotation.y += dr * Math.min(1, dt * 4);
        const m = Math.min(sp * dt, d); g.position.x += Math.sin(g.rotation.y) * m; g.position.z += Math.cos(g.rotation.y) * m;
        P.ph += dt * sp * 4.6; const s = Math.sin(P.ph) * 0.5;
        lL.rotation.x = s; lR.rotation.x = -s; aL.rotation.x = -s * 0.8; aR.rotation.x = o.clip ? -0.6 : s * 0.8; g.position.y = Math.abs(Math.cos(P.ph)) * 0.04;
      });
    } else if (o.act === "work") anim((dt, t) => { aR.rotation.x = -1.2 + Math.sin(t * 5 + P.ph) * 0.35; aL.rotation.x = -0.9 + Math.sin(t * 2 + P.ph) * 0.15; g.rotation.x = 0.15; })
    else if (o.act === "signal") anim((dt, t) => { const k = Math.sin(t * 2.2 + P.ph); aL.rotation.z = -2.6 + k * 0.4; aR.rotation.z = 2.6 - k * 0.4; })
    else if (o.act === "look") anim((dt, t) => { g.rotation.y = (o.ry || 0) + Math.sin(t * 0.3 + P.ph) * 0.6; aR.rotation.x = -0.2; aL.rotation.x = -0.2; });
    else if (o.act === "kneel") { lL.rotation.x = -1.5; lR.rotation.x = 0.3; g.position.y = -0.4; anim((dt, t) => { aR.rotation.x = -1 + Math.sin(t * 4 + P.ph) * 0.3; }); }
    return P;
  }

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
  function toolCart(x, z, ry, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0xc0242a, { metalness: 0.5, roughness: 0.35 });
    box(1.1, 0.85, 0.55, m, 0, 0.6, 0, g);
    for (let i = 0; i < 4; i++) { box(1.0, 0.012, 0.02, std(0x222222), 0, 0.3 + i * 0.18, 0.28, g); box(0.3, 0.03, 0.03, std(0xb8bcc2, { metalness: 0.9, roughness: 0.2 }), 0, 0.35 + i * 0.18, 0.29, g); }
    box(1.15, 0.05, 0.6, std(0x2a2a2a, { roughness: 0.9 }), 0, 1.05, 0, g);
    cyl(0.02, 0.02, 0.7, std(0xb8bcc2, { metalness: 0.9, roughness: 0.2 }), 0.62, 0.95, 0, g, 8).rotation.x = PI / 2;
    for (const [sx, sz] of [[-0.45, -0.2], [0.45, -0.2], [-0.45, 0.2], [0.45, 0.2]]) wheel(0.08, 0.05, sx, 0.08, sz, g);
    box(0.35, 0.08, 0.15, std(0x3a5fd0), -0.2, 1.12, 0, g); box(0.25, 0.05, 0.05, std(0xaaaaaa, { metalness: 0.9, roughness: 0.3 }), 0.25, 1.1, 0.1, g, 0.6);
    return g;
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
    return g;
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
    return g;
  }
  function ladder(x, z, ry, h, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0xe8c21c, { metalness: 0.4, roughness: 0.45 });
    for (const sx of [-0.35, 0.35]) { const r = cyl(0.03, 0.03, h * 1.08, m, sx, h * 0.52, 0, g, 8); r.rotation.x = -0.32; }
    const n = Math.round(h / 0.3);
    for (let i = 1; i < n; i++) { const y = i * 0.3, zz = -Math.tan(0.32) * (y - h * 0.52); box(0.7, 0.03, 0.12, std(0x777777, { metalness: 0.7 }), 0, y, zz, g); }
    box(0.8, 0.05, 0.6, std(0x666666, { metalness: 0.7 }), 0, h, -Math.tan(0.32) * (h * 0.48), g);
    for (const sx of [-0.4, 0.4]) wheel(0.08, 0.05, sx, 0.08, 0.6, g);
    return g;
  }
  function crate(x, z, ry, s, y, stencil) {
    const c = cv(256), g = c.getContext("2d"); g.drawImage(woodC(pick(["#8a6a42", "#7d6844", "#5f6a3e"])), 0, 0, 256, 256);
    g.strokeStyle = "rgba(20,12,4,0.8)"; g.lineWidth = 14; g.strokeRect(7, 7, 242, 242); g.beginPath(); g.moveTo(7, 7); g.lineTo(249, 249); g.stroke();
    if (stencil !== false) { g.fillStyle = "rgba(240,235,220,0.75)"; g.font = "bold 30px monospace"; g.textAlign = "center"; g.fillText(pick(["AMMO 20MM", "FRAGILE", "SPARES", "AVIONICS", "RJ-07", "LOX", "TOOLS"]), 128, 135); }
    const m = mesh(new T.BoxGeometry(s, s * 0.8, s), std(0xffffff, { map: tex(c), roughness: 0.85 }), x, (y || 0) + s * 0.4, z); m.rotation.y = ry || 0; return m;
  }
  function crates(x, z, ry, n) { for (let i = 0; i < n; i++) { const s = rr(0.9, 1.4); crate(x + rr(-1.2, 1.2), z + rr(-1.2, 1.2), (ry || 0) + rr(-0.3, 0.3), s); if (rnd() < 0.5) crate(x + rr(-0.5, 0.5), z + rr(-0.5, 0.5), rr(0, PI), s * 0.8, s * 0.8); } }
  function drum(x, z, col, y) {
    const g = grp(x, y || 0, z, rnd() * PI), m = std(col || pick([0x2c5d9a, 0xb33a24, 0x3e5e2a, 0x2a2a2a]), { metalness: 0.5, roughness: 0.45 });
    cyl(0.3, 0.3, 0.9, m, 0, 0.45, 0, g, 20);
    for (const y2 of [0.3, 0.6]) mesh(new T.TorusGeometry(0.305, 0.015, 6, 24), m, 0, y2, 0, g).rotation.x = PI / 2;
    cyl(0.05, 0.05, 0.03, std(0x999999, { metalness: 0.9 }), 0.15, 0.91, 0, g, 8);
    return g;
  }
  function drums(x, z, n, col) { for (let i = 0; i < n; i++) drum(x + (i % 3) * 0.66 + rr(-0.05, 0.05), z + Math.floor(i / 3) * 0.66, col); }
  function extinguisher(x, z, ry) {
    const g = grp(x, 0, z, ry), red = std(0xc4161c, { roughness: 0.3, metalness: 0.2 });
    cyl(0.22, 0.22, 1.1, red, 0, 0.75, 0, g, 18); mesh(new T.SphereGeometry(0.22, 16, 8, 0, PI * 2, 0, PI / 2), red, 0, 1.3, 0, g);
    box(0.5, 0.06, 0.35, std(0x333333, { metalness: 0.6 }), 0, 0.2, 0, g); wheel(0.2, 0.06, -0.28, 0.2, 0.05, g); wheel(0.2, 0.06, 0.28, 0.2, 0.05, g);
    const hose = mesh(new T.TorusGeometry(0.18, 0.025, 6, 16, PI * 1.4), std(0x111111), 0.15, 1.05, 0.15, g);
    sign(["FIRE"], 0.5, 0.25, 0, 1.75, 0.0, 0, { bg: "#c4161c", fg: "#fff", fs: 110 }, g);
    return g;
  }
  function cone(x, z) { const g = grp(x, 0, z, 0); box(0.38, 0.04, 0.38, std(0x222222), 0, 0.02, 0, g); cyl(0.03, 0.15, 0.7, std(0xff5a12, { roughness: 0.5 }), 0, 0.38, 0, g, 12); cyl(0.075, 0.1, 0.12, std(0xffffff, { roughness: 0.3, emissive: 0xffffff, emissiveIntensity: 0.15 }), 0, 0.45, 0, g, 12); return g; }
  function fan(x, y, z, ry, r) {
    const g = grp(x, y, z, ry), m = std(0x444a50, { metalness: 0.6, roughness: 0.4 });
    mesh(new T.TorusGeometry(r, r * 0.06, 8, 32), m, 0, 0, 0, g);
    for (let i = 0; i < 6; i++) { const s = box(r * 2, 0.02, 0.02, m, 0, 0, 0.12, g); s.rotation.z = (i / 6) * PI; }
    const hub = grp(0, 0, 0, 0, g); cyl(r * 0.15, r * 0.15, 0.2, m, 0, 0, 0, hub, 12).rotation.x = PI / 2;
    for (let i = 0; i < 5; i++) { const bl = box(r * 0.25, r * 0.85, 0.03, std(0x6a7076, { metalness: 0.6, roughness: 0.35 }), 0, r * 0.5, 0, grp(0, 0, 0, 0, hub)); bl.parent.rotation.z = (i / 5) * PI * 2; bl.rotation.y = 0.5; }
    anim((dt) => { hub.rotation.z += dt * 7; });
    return g;
  }
  function highBay(x, y, z, col, beamLen, op) {
    const g = grp(x, y, z, 0), dark = std(0x2b2f33, { metalness: 0.6, roughness: 0.4 });
    mesh(new T.CylinderGeometry(0.35, 0.9, 0.7, 24, 1, true), Object.assign(dark, { side: T.DoubleSide }), 0, 0, 0, g);
    mesh(new T.CircleGeometry(0.85, 24), glow(col || 0xfff1d6, 4), 0, -0.34, 0, g, false).rotation.x = PI / 2;
    cyl(0.02, 0.02, 3, dark, 0, 1.8, 0, g, 6);
    beam(0, -0.35, 0, beamLen || y, 0.85, (beamLen || y) * 0.42, col || 0xfff1d6, op || 0.06, null, g);
    return g;
  }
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
    return g;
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
    return g;
  }
  function pipes(x0, x1, y, z, n, col, p) {
    const m = std(col || 0x6a7076, { metalness: 0.6, roughness: 0.4 });
    for (let i = 0; i < n; i++) { const c = cyl(0.12 + (i % 2) * 0.06, 0.12 + (i % 2) * 0.06, Math.abs(x1 - x0), m, (x0 + x1) / 2, y + i * 0.42, z, p, 14); c.rotation.z = PI / 2; for (let xx = Math.min(x0, x1) + 2; xx < Math.max(x0, x1); xx += 4) { const f = cyl(0.22, 0.22, 0.1, m, xx, y + i * 0.42, z, p, 14); f.rotation.z = PI / 2; } }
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
    return g;
  }
  function bush(x, z, s, col) {
    const g = grp(x, 0, z, rnd() * 6), m = std(col || pick([0x2f6b2a, 0x3b7f34, 0x285a26]), { roughness: 0.9, flatShading: true });
    for (let i = 0; i < 6; i++) { const b = mesh(new T.IcosahedronGeometry(rr(0.5, 1) * s, 0), m, rr(-0.8, 0.8) * s, rr(0.3, 0.8) * s, rr(-0.8, 0.8) * s, g); b.rotation.set(rnd(), rnd(), rnd()); }
    return g;
  }
  function jeep(x, z, ry, col) {
    const g = grp(x, 0, z, ry), m = std(col || 0x4e5a3a, { roughness: 0.75 }), dark = std(0x1a1a1a, { roughness: 0.8 });
    box(1.8, 0.7, 3.8, m, 0, 0.95, 0, g); box(1.75, 0.35, 1.3, m, 0, 1.45, -1.2, g);
    box(1.6, 0.6, 0.05, std(0x88aacc, { metalness: 0.8, roughness: 0.1, transparent: true, opacity: 0.5 }), 0, 1.6, -0.3, g).rotation.x = -0.3;
    for (const [sx, sz] of [[-0.9, -1.3], [0.9, -1.3], [-0.9, 1.3], [0.9, 1.3]]) wheel(0.42, 0.32, sx, 0.42, sz, g);
    wheel(0.42, 0.3, 0, 1.2, 1.95, g).rotation.x = PI / 2;
    box(0.5, 0.2, 0.04, glow(0xfff2c0, 1.2), -0.55, 1.0, -1.91, g); box(0.5, 0.2, 0.04, glow(0xfff2c0, 1.2), 0.55, 1.0, -1.91, g);
    return g;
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
    const lamp = new T.PointLight(0xfff0d0, 0.8, 5, 2); lamp.position.set(0, 2.5, 0.4); g.add(lamp);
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

  /* ======================= the ten scenes ======================= */
  const B = {};
  let LASTSKY = null;

  /* ======================= PHOTO BACKDROPS =======================
   * Real 360° photos (Poly Haven, CC0) projected onto a dome whose lower half is flattened into a floor, so the jet
   * stands on the photo's own floor. The same photo lights the jet (reflections), and a key light is aimed from the
   * photo's brightest light source so shadows fall the right way. */
  const PH = H.PHOTO = {
    airbase: { h: 3.2, gain: 0.85, fb: 0x6a6660, key: [0.91, 0.37, 0.19], kc: 0xfff4e6, ki: 0.8, grade: { exposure: 0.95, bloom: 0.25, contrast: 1.05 } },
    bunker: { h: 3.0, look: -2.135, gain: 1.0, fb: 0x5a4c3e, key: [0.75, 0.11, 0.66], kc: 0xfff2cc, ki: 1.0, grade: { exposure: 0.9, bloom: 0.35, contrast: 1.08, tint: [1.04, 0.98, 0.94] } },
    stealth: { h: 3.4, gain: 1.0, fb: 0x10182a, key: [0.33, 0.85, 0.41], kc: 0x9ab8ff, ki: 0.9, grade: { exposure: 0.9, bloom: 0.45, contrast: 1.12 } },
    desert: { h: 3.6, look: -1.07, gain: 0.85, fb: 0xc4a888, key: [0.53, 0.73, 0.43], kc: 0xfff4e0, ki: 1.2, grade: { exposure: 0.95, bloom: 0.25, sat: 1.05, contrast: 1.06 } },
    arctic: { h: 3.6, gain: 0.9, fb: 0xc8d0d8, key: [0.75, 0.37, 0.55], kc: 0xffd8b8, ki: 1.0, grade: { exposure: 0.95, bloom: 0.35 } },
    jungle: { h: 3.4, look: -1.26, gain: 1.0, fb: 0x4a5a3a, key: [0.81, 0.51, 0.28], kc: 0xe8f0ff, ki: 1.1, grade: { exposure: 0.95, bloom: 0.3, sat: 1.08 } },
    cave: { h: 3.2, look: 2.51, gain: 1.0, fb: 0x6a6a62, key: [-0.76, 0.44, 0.47], kc: 0xe0e8ff, ki: 1.2, grade: { exposure: 0.95, bloom: 0.3, contrast: 1.08 } },
    carrier: { sky: true, gain: 1.0, fb: 0x8a7a78, env: 0.4 },
    flying: { env: true },
    scifi: { env: true }
  };
  H.photoOn = () => !RJ.noPhotoHangars;
  H.photoUrl = (id) => "assets/hangars/" + id + (LITE || RJ.isTouch || PH[id].env === true ? "_2k" : "") + ".jpg";
  const PTEX = {}, PORDER = [];
  /** load (or reuse) a backdrop photo; cb(texture) runs once it is ready (straight away if cached) */
  H.photoTex = function (id, cb, err) {
    const url = H.photoUrl(id), c = PTEX[url];
    if (c) { if (c.tex) cb(c.tex); else c.cbs.push(cb); return; }
    const e = PTEX[url] = { tex: null, cbs: [cb] }; PORDER.push(url);
    while (PORDER.length > 4) { const old = PORDER.shift(), o = PTEX[old]; if (o && o.tex && (!H._cur || H._cur !== old)) { o.tex.dispose(); delete PTEX[old]; } else if (o) PORDER.push(old); if (PORDER.length > 4 && PORDER.every((u) => PTEX[u] && !PTEX[u].tex)) break; }
    new T.TextureLoader().load(url, (t) => {
      t.generateMipmaps = false; t.minFilter = T.LinearFilter; t.magFilter = T.LinearFilter; t.wrapS = T.RepeatWrapping; t.anisotropy = 1;
      e.tex = t; for (const f of e.cbs) try { f(t); } catch (x) { console.warn(x); } e.cbs = [];
    }, undefined, () => { delete PTEX[url]; if (err) err(); });
  };
  const DOME_VS = "varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
  const DOME_FS = "uniform sampler2D map; uniform float k, rdy; uniform vec3 fb, add; varying vec3 vD; void main(){ vec3 d = normalize(vD); float az = abs(d.x) + abs(d.z) < 1e-5 ? 0.0 : atan(d.z, d.x); vec2 uv = vec2(az * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5); vec3 c = mix(fb, texture2D(map, uv).rgb, rdy); gl_FragColor = vec4(c * k + add, 1.0); }";
  /** a bounded copy of a photo for the reflection map: values can't exceed gain, so the PMREM can't overflow */
  H.envScene = function (t, gain) {
    // a plain textured sphere (a custom shader here came out NaN in the older engine's reflection bake); z is flipped so
    // the sphere's own UVs line up with the dome's photo mapping
    const geo = new T.SphereGeometry(50, 64, 32); geo.scale(1, 1, -1);
    const sc = new T.Scene(), m = new T.Mesh(geo, new T.MeshBasicMaterial({ map: t, side: T.DoubleSide, depthWrite: false, fog: false, toneMapped: false, color: new T.Color(gain, gain, gain) }));
    sc.add(m); return sc;
  };
  /** the photo dome. ground>0: flatten the lower half into a floor that far below the photo's camera */
  function photoDome(id, rad, ground) {
    const p = PH[id], geo = new T.SphereGeometry(rad, LITE ? 72 : 128, LITE ? 36 : 64);
    if (ground) {
      const pos = geo.attributes.position, v = new T.Vector3(), y1 = -ground * 1.5;
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i); if (v.y < 0) { v.multiplyScalar(v.y < y1 ? -ground / v.y : 1 - (v.y * v.y) / (3 * y1 * y1)); pos.setXYZ(i, v.x, v.y, v.z); } }
      geo.computeBoundingSphere();
    }
    const blank = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
    const mat = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { map: { value: blank }, k: { value: 1 }, rdy: { value: 0 }, fb: { value: new T.Color(p.fb) }, add: { value: new T.Color(0, 0, 0) } }, vertexShader: DOME_VS, fragmentShader: DOME_FS });
    const m = new T.Mesh(geo, mat); m.position.y = ground || 0; m.renderOrder = -10; m.frustumCulled = false; m.name = "photoDome"; G.add(m);
    const ph = { id, dome: m, gain: p.gain, envGain: p.env || 0.55, tex: null, onReady: [] };
    H.photoTex(id, (t) => { mat.uniforms.map.value = t; ph.tex = t; blank.dispose(); let a = 0; const fade = (dt) => { a = Math.min(1, a + dt * 2.5); mat.uniforms.rdy.value = a; }; ph.fade = fade; for (const f of ph.onReady) f(t); ph.onReady = []; });
    return ph;
  }
  /** shadows from the key light land on the photo's floor */
  function catcher(size) {
    const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.ShadowMaterial({ opacity: LITE ? 0.4 : 0.5 })); m.rotation.x = -PI / 2; m.position.y = 0.01; m.receiveShadow = true; m.renderOrder = -5; G.add(m); return m;
  }
  /** shared shell for the photo hangars: dome + shadow catcher + lighting from the photo */
  function photoRoom(id, R, S, o) {
    const p = PH[id], h = p.h * Math.max(1, S / 10), rad = Math.max(h * 20, S * 9); // dome about the size of the real room, so its walls stand up instead of smearing across the floor
    const ph = photoDome(id, rad, h); catcher(Math.max(S * 8, 80));
    const kd = new T.Vector3(...p.key).normalize(); if (kd.y < 0.35) { kd.y = 0.35; kd.normalize(); }
    const fbc = new T.Color(p.fb), sky = fbc.clone().lerp(new T.Color(p.kc), 0.4);
    const cfg = Object.assign({ photo: ph, bg: p.fb, fog: [p.fb, rad * 3, rad * 10], hemi: [sky.getHex(), fbc.clone().multiplyScalar(0.6).getHex(), 0.22], key: [p.kc, p.ki, [kd.x * R * 2, kd.y * R * 2, kd.z * R * 2]], rim: [p.kc, 0.35, [-kd.x * R, R * 0.6, -kd.z * R]], grade: p.grade, maxR: rad * 0.6, look: p.look != null ? p.look : Math.atan2(p.key[0], p.key[2]) + 0.9, ceil: h * 3.2, mirror: false }, o || {});
    return cfg;
  }
  /** light-only alarm: rotating coloured light sweeping the room, room dims, klaxon */
  function lightAlarm(name, col, pos, a, b, dur, first) {
    const lfx = LFX, l = new T.PointLight(col, 0, 120, 1.2); l.position.copy(pos); G.add(l); let n = -1;
    evt(name, a, b, dur, (k) => {
      if (k >= 1) { l.intensity = 0; lfx.k = 1; lfx.flash = 0; n = -1; return; }
      const c = k * dur * 1.5, on = c % 1 < 0.5; l.intensity = on ? 7 : 0.5; lfx.k = 0.45; lfx.flash = on ? 0.35 : 0; lfx.flashCol = col;
      if ((c | 0) !== n) { n = c | 0; sfx(() => blip(760, 590, 0.45, 0.05, "square", 900)); }
    }, first);
  }
  const PB = {};
  PB.airbase = (R, S) => {
    const cfg = photoRoom("airbase", R, S, { reveal: "lights", amb: "hangar" });
    if (!LITE) points(260, [-S * 3, S * 3, 1, S * 2, -S * 3, S * 3], { v: [0.05, 0.02, 0], jit: 0.06, size: 0.07, rgb: "255,240,210", op: 0.45, add: true, swirl: 0.05 });
    trophies(-S * 1.9, -S * 1.4, 0.5, 1);
    lightAlarm("Scramble alarm", 0xffa020, new T.Vector3(0, S * 1.6, -S * 1.5), 30, 50, 6, 9);
    return cfg;
  };
  PB.bunker = (R, S) => {
    const cfg = photoRoom("bunker", R, S, { reveal: "lights", amb: "bunker" });
    if (!LITE) points(200, [-S * 3, S * 3, 0.5, S * 1.6, -S * 3, S * 3], { v: [0.02, 0.01, 0.04], jit: 0.04, size: 0.06, rgb: "255,210,170", op: 0.4, add: true, swirl: 0.04 });
    trophies(-S * 1.8, S * 1.4, PI - 0.5, 1);
    lightAlarm("Red alert", 0xff2010, new T.Vector3(S * 0.5, S * 1.4, -S * 1.2), 28, 45, 6, 10);
    return cfg;
  };
  PB.stealth = (R, S) => {
    const cfg = photoRoom("stealth", R, S, { reveal: "lights", amb: "stealth" });
    if (!LITE) points(220, [-S * 3, S * 3, 0.5, S * 2, -S * 3, S * 3], { v: [0.03, 0.01, 0.02], jit: 0.04, size: 0.06, rgb: "170,200,255", op: 0.45, add: true, swirl: 0.05 });
    // a blue light ring on the floor round the parking spot
    const ring = new T.Mesh(new T.RingGeometry(S * 1.55, S * 1.62, 96), basic(0x3a8aff, { transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false })); ring.rotation.x = -PI / 2; ring.position.y = 0.03; G.add(ring);
    anim((dt, t) => { ring.material.opacity = 0.55 + Math.sin(t * 1.6) * 0.25; });
    trophies(-S * 1.9, -S * 1.3, 0.5, 1);
    const lfxS = LFX, sLt = new T.SpotLight(0xe8f4ff, 0, S * 12, 0.2, 0.45, 1); sLt.position.set(-S * 2.5, S * 2.6, -S * 2.2); G.add(sLt); G.add(sLt.target);
    const cone = beam(0, 0, 0, 1, 0.08, 1, 0xcfe4ff, 0); cone.visible = false;
    evt("Searchlight", 18, 32, 6.5, (k) => {
      if (k >= 1) { sLt.intensity = 0; cone.visible = false; lfxS.k = 1; return; }
      const w = Math.min(1, k * 6, (1 - k) * 6);
      if (!cone.visible) sfx(() => { blip(90, 60, 0.4, 0.1, "square", 200); });
      sLt.intensity = 4 * w; lfxS.k = 1 - 0.6 * w;
      sLt.target.position.set(-S * 2 + S * 4 * k, 0, Math.sin(k * PI * 2) * S * 0.6);
      const d = sLt.target.position.clone().sub(sLt.position), len = d.length();
      cone.visible = true; cone.position.copy(sLt.position); cone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d.normalize());
      cone.scale.set(len * 0.2, len, len * 0.2); cone.material.opacity = 0.14 * w;
    }, 7);
    return cfg;
  };
  PB.desert = (R, S) => {
    const cfg = photoRoom("desert", R, S, { reveal: "taxi", amb: "desert" });
    if (!LITE) points(400, [-S * 5, S * 5, 0, 2.5, -S * 5, S * 5], { v: [4, 0.2, 1.2], jit: 1.0, size: 0.1, rgb: "220,190,140", op: 0.45 });
    trophies(-S * 2.0, -S * 0.4, 0.9, 1);
    const nD = LITE ? 150 : 420, dP = new Float32Array(nD * 3), dD = []; for (let i = 0; i < nD; i++) dD.push([rnd() * PI * 2, rnd(), rr(0.6, 1.5)]);
    const dGeo = new T.BufferGeometry(); dGeo.setAttribute("position", new T.BufferAttribute(dP, 3));
    softTex["205,170,125"] = softTex["205,170,125"] || tex(softC("205,170,125"));
    const twister = new T.Points(dGeo, new T.PointsMaterial({ size: 4, map: softTex["205,170,125"], transparent: true, opacity: 0, depthWrite: false })); twister.frustumCulled = false; G.add(twister);
    const D = S * 5;
    evt("Dust twister", 25, 40, 12, (k) => {
      if (k >= 1) { twister.material.opacity = 0; return; }
      if (twister.material.opacity === 0) sfx(() => swell(520, 11, 0.25, 1.2));
      twister.material.opacity = 0.55 * Math.min(1, k * 5, (1 - k) * 5);
      const cx = -D + D * 2 * k, cz = -D * 0.9, tt = k * 12;
      for (let i = 0; i < nD; i++) { const [a0, h, sp] = dD[i], y = h * S * 2.5, r = 1.5 + y * 0.3 + Math.sin(tt + h * 6) * 1.5, a = a0 + tt * sp * 3; dP[i * 3] = cx + Math.cos(a) * r + Math.sin(y * 0.1 + tt) * 3; dP[i * 3 + 1] = y; dP[i * 3 + 2] = cz + Math.sin(a) * r; }
      dGeo.attributes.position.needsUpdate = true;
    }, 8);
    return cfg;
  };
  PB.arctic = (R, S) => {
    const cfg = photoRoom("arctic", R, S, { reveal: "taxi", amb: "arctic" });
    points(LITE ? 300 : 900, [-S * 4, S * 4, 0, S * 2.5, -S * 4, S * 4], { v: [0.6, -1.2, 0.3], jit: 0.4, size: 0.09, rgb: "255,255,255", op: 0.85 });
    trophies(S * 1.9, S * 1.3, PI - 0.4, 1);
    const lfxA = LFX, gust = points(LITE ? 400 : 1400, [-S * 4, S * 4, 0, S * 2.5, -S * 4, S * 4], { v: [6, -1.5, 4], jit: 2.5, size: 0.2, rgb: "255,255,255", op: 0 });
    let gOn = false;
    evt("Snowstorm", 25, 45, 10, (k) => {
      const w = k >= 1 ? 0 : Math.sin(PI * k); gust.material.opacity = 0.9 * w; lfxA.fog = 1 - 0.75 * w; lfxA.k = 1 - 0.3 * w; lfxA.flash = 0.25 * w; lfxA.flashCol = 0xffffff;
      if (!gOn && k < 1) { gOn = true; sfx(() => { swell(600, 9, 0.35, 1.5); swell(240, 8, 0.25); }); } if (k >= 1) gOn = false;
    }, 9);
    return cfg;
  };
  PB.jungle = (R, S) => {
    const cfg = photoRoom("jungle", R, S, { reveal: "taxi", amb: "jungle" });
    rain(LITE ? 200 : 700, [-S * 4, S * 4, 0, S * 3, -S * 4, S * 4], 14, 0xc8d4dc, 0.35, 1.5);
    if (!LITE) points(120, [-S * 3, S * 3, 0.5, S * 1.5, -S * 3, S * 3], { v: [0.1, 0.05, 0], jit: 0.2, size: 0.07, rgb: "220,255,150", op: 0.8, add: true, swirl: 0.3 });
    trophies(-S * 1.9, S * 1.3, PI - 0.3, 1);
    const flash = new T.HemisphereLight(0xdfe8ff, 0x222222, 0); G.add(flash);
    const lfxJ = LFX; let struck = false;
    evt("Lightning", 10, 22, 2.4, (k) => {
      if (k >= 1) { flash.intensity = 0; lfxJ.flash = 0; struck = false; return; }
      if (!struck) { struck = true; setTimeout(() => sfx(() => { swell(70, 4.5, 0.45); blip(110, 38, 1.8, 0.1, "sawtooth", 180); }), 900); }
      const tt = k * 2.4, lit = tt < 0.08 || (tt > 0.16 && tt < 0.27) || (tt > 0.36 && tt < 0.42);
      flash.intensity = lit ? 3 : 0; lfxJ.flash = lit ? 0.9 : 0; lfxJ.flashCol = 0xdfe8ff;
    }, 5);
    return cfg;
  };
  PB.cave = (R, S) => {
    const cfg = photoRoom("cave", R, S, { reveal: "taxi", amb: "cave" });
    if (!LITE) points(220, [-S * 3, S * 3, 0.5, S * 2, -S * 3, S * 3], { v: [0, 0.03, -0.1], jit: 0.05, size: 0.06, rgb: "255,230,190", op: 0.5, add: true, swirl: 0.05 });
    trophies(-S * 1.9, S * 1.2, PI - 0.4, 1);
    const hostV = G; let fj = null; const D = S * 9;
    evt("Fly-by", 22, 40, 4.5, (k) => {
      if (!fj) fj = flyJet(hostV, ["f16", "f15c", "f22"]);
      if (k >= 1) { fj.visible = false; return; }
      if (!fj.visible) sfx(() => { swell(220, 3.8, 0.38); blip(760, 200, 3.2, 0.05, "sawtooth", 900); });
      fj.visible = true; fj.position.set(-D + D * 2 * k, S * 1.6 + Math.sin(k * 3) * 2, -D * 0.8); aim(fj, -PI / 2, 0, -0.5);
    }, 8);
    return cfg;
  };

  B.airbase = (R, S) => {
    const L = R * 1.2, Hc = Math.max(16, R * 0.62);
    const floor = plane(R * 2, L * 2, std(0xffffff, { map: tex(concrete({ base: "#8d8f8e", joints: 4, stains: 10, tyres: 5 }), R / 12, L / 12), roughness: 0.32, metalness: 0.05, transparent: !LITE, opacity: LITE ? 1 : 0.86 }));
    floor.rotation.x = -PI / 2; floor.receiveShadow = true;
    // painted floor: centreline, parking box, hazard edges
    const lineC = cv(64, 512), lg = lineC.getContext("2d"); lg.fillStyle = "#f2c230"; lg.fillRect(0, 0, 64, 512); mottle(lg, 64, 512, 8, 0.4);
    const lm = new T.MeshStandardMaterial({ map: tex(lineC), roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const strip = (w, l, x, z, ry) => { const m = plane(w, l, lm, x, 0.02, z); m.rotation.x = -PI / 2; m.rotation.z = ry || 0; m.receiveShadow = true; };
    strip(0.3, L * 1.9, 0, 0); strip(0.25, S * 1.6, -S * 0.75, 0); strip(0.25, S * 1.6, S * 0.75, 0); strip(S * 1.5, 0.25, 0, -S * 0.8, 0); strip(S * 1.5, 0.25, 0, S * 0.8, 0);
    decal(signC(["07"], { bg: "rgba(0,0,0,0)", fg: "#f2c230", fs: 220, w: 512, h: 256 }), 6, 3, 0, S * 0.95);
    decal(signC(["NO STEP"], { bg: "rgba(0,0,0,0)", fg: "#e33", fs: 120, w: 512, h: 128 }), 4, 1, -S * 0.55, S * 0.95);
    // arched roof: ribs + corrugated skin
    const rib = std(0x50565c, { metalness: 0.7, roughness: 0.4 });
    const wallT = tex(panels({ base: "#7b838b", corr: 16, px: 6, py: 3 }), 6, 2);
    const vault = mesh(new T.CylinderGeometry(R, R, L * 2, 48, 1, true, -PI / 2, PI), std(0xffffff, { map: wallT, side: T.BackSide, roughness: 0.55, metalness: 0.5 }), 0, 0, 0, null, false);
    vault.rotation.x = -PI / 2; vault.scale.set(1, 1, Hc / R); vault.receiveShadow = true;
    for (let z = -L + 4; z < L; z += 8) { const t = mesh(new T.TorusGeometry(R * 0.985, 0.25, 6, 40, PI), rib, 0, 0, z, null, false); t.scale.set(1, Hc / R, 1); }
    // back wall with closed doors (+ lit windows), front opening to the apron at dusk
    const back = plane(R * 2, Hc, std(0xffffff, { map: tex(panels({ base: "#5f676f", corr: 10, px: 8, py: 2 }), 4, 1), roughness: 0.6, metalness: 0.4, side: T.DoubleSide }), 0, Hc / 2, L);
    back.rotation.y = PI;
    const front = new T.Group(); G.add(front);
    for (const sx of [-1, 1]) { const w = box(R * 0.45, Hc * 0.95, 0.6, std(0x5f676f, { map: wallT, metalness: 0.4, roughness: 0.55 }), sx * (R - R * 0.225), Hc * 0.47, -L, front); }
    box(R * 2, Hc * 0.25, 0.6, std(0x4a5056, { metalness: 0.5 }), 0, Hc * 0.95, -L, front);
    sky(0x0c1b3a, 0xd8784a, 0x2b2622, new T.Vector3(-1, -0.03, -0.4), 0x804020, R * 12);
    const apron = plane(R * 30, R * 30, std(0x3a3d40, { map: tex(concrete({ base: "#4a4d50", joints: 6 }), 20, 20), roughness: 0.8 }), 0, -0.05, -L - R * 15); apron.rotation.x = -PI / 2;
    for (let i = 0; i < 40; i++) mesh(new T.SphereGeometry(0.25, 6, 4), glow(i % 2 ? 0x3aa0ff : 0xfff2c0, 4), -R * 4 + i * R * 0.2, 0.2, -L - R * 3, null, false);
    ridges(R * 10, R * 0.4, R * 1.2, 0x2c3140, 120, PI * 0.9, -PI * 0.45);
    // lights
    const nz = Math.max(2, Math.round(L / 12));
    for (let i = 0; i < nz; i++) for (const sx of [-0.4, 0.4]) highBay(sx * R, Hc - 2.5, -L + (i + 0.5) * (2 * L / nz), 0xfff1d6, Hc - 2.5, LITE ? 0.03 : 0.05);
    // props
    toolCart(-S * 0.9, S * 0.2, 0.4); toolCart(S * 0.95, -S * 0.35, -0.8, 0x2050c0); toolCart(-S * 0.7, -S * 0.75, 1.9);
    tug(S * 1.1, S * 0.8, -0.7);
    ladder(S * 0.45, S * 0.15, -PI / 2 + 0.2, 3.2);
    if (!LITE) fuelTruck(-R * 0.62, -L * 0.45, 0.25);
    crates(R * 0.72, -L * 0.55, 0.2, LITE ? 3 : 6); drums(-R * 0.8, L * 0.55, 6); drums(R * 0.8, L * 0.6, 3, 0xb33a24);
    extinguisher(R * 0.9, L * 0.2, -PI / 2); extinguisher(-R * 0.9, -L * 0.1, PI / 2);
    for (const [x, z] of [[-S * 0.6, -S * 0.9], [S * 0.6, -S * 0.9], [S * 0.6, S * 0.9], [-S * 0.6, S * 0.9]]) cone(x, z);
    fan(-R * 0.98, Hc * 0.35, L * 0.4, PI / 2, 1.8); fan(R * 0.98, Hc * 0.35, L * 0.4, -PI / 2, 1.8);
    sign(["DANGER", "INTAKE AREA"], 3, 1.5, -R * 0.98, 3, -L * 0.2, PI / 2, { stripes: true });
    sign(["HANGAR 7", "357th FIGHTER SQN"], 8, 2.6, 0, Hc * 0.6, L - 0.4, PI, { bg: "#14233a", fg: "#f2c230", fs: 80, w: 1024, h: 320 });
    sign(["NO SMOKING", "WITHIN 50 FT"], 2.4, 1.2, R * 0.98, 3, L * 0.5, -PI / 2, { bg: "#c8281e", fg: "#fff" });
    pipes(-R * 0.95, R * 0.95, Hc * 0.55, L - 0.6, 2);
    // ground crew
    person({ path: [[-R * 0.6, L * 0.6], [R * 0.5, L * 0.6], [R * 0.6, -L * 0.3], [-R * 0.5, -L * 0.4]], vest: 0xd8ff2a, hat: "cranial" });
    person({ path: [[S * 1.2, -S], [S * 1.2, S], [-S * 1.2, S * 1.1], [-S * 1.1, -S]], speed: 1.0, vest: 0xff7a10, hat: "cap", helmet: 0x223355, clip: true });
    person({ x: -S * 0.75, z: S * 0.35, ry: 1.2, act: "work", vest: 0xd8ff2a, hat: "cranial" });
    person({ x: S * 0.55, z: -S * 0.6, ry: -2.4, act: "kneel", vest: 0xd8ff2a });
    if (!LITE) points(220, [-R * 0.8, R * 0.8, 1, Hc - 3, -L * 0.8, L * 0.8], { v: [0.05, 0.02, 0], jit: 0.06, size: 0.06, rgb: "255,240,210", op: 0.5, add: true, swirl: 0.05 });
    trophies(-R * 0.55, -L * 0.82, 0.25, 1);
    alarmEvt("Scramble alarm", 0xffa020, 0, Hc * 0.8, -L * 0.45, 30, 50, 6, 9);
    return { reveal: "lights", bg: 0x1a2028, fog: [0x252b33, R * 1.2, R * 5], hemi: [0xdfe8f5, 0x3a3836, 0.4], key: [0xfff0dc, 1.0, [R * 0.3, Hc * 0.95, R * 0.2]], rim: [0xffa060, 0.6, [-R, Hc * 0.4, -L]], grade: { exposure: 0.85, bloom: 0.3 }, maxR: Math.min(R, L) * 0.9, ceil: Hc, mirror: true, amb: "hangar" };
  };

  B.carrier = (R, S) => {
    const W = Math.max(42, R * 1.1), Ld = Math.max(160, R * 4), deckY = 0;
    const deckC = cv(TS), dg = deckC.getContext("2d"); dg.fillStyle = "#3d4045"; dg.fillRect(0, 0, TS, TS); mottle(dg, TS, TS, 12, 0.35); mottle(dg, TS, TS, 64, 0.25); speckle(dg, TS, TS, 40); blotch(dg, TS, TS, 14, TS * 0.02, TS * 0.07, "10,10,10", 0.2, 0.5); blotch(dg, TS, TS, 6, TS * 0.03, TS * 0.08, "200,200,200", 0.05, 0.12);
    const deck = box(W * 2, 1.2, Ld, std(0xffffff, { map: tex(deckC, W / 14, Ld / 14), roughness: 0.85 }), 0, -0.6, -Ld * 0.25);
    // deck markings
    const ln = (w, l, x, z, col, ry) => { const m = plane(w, l, std(col, { roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }), x, 0.02, z); m.rotation.x = -PI / 2; m.rotation.z = ry || 0; m.receiveShadow = true; return m; };
    for (let z = -Ld * 0.7; z < Ld * 0.2; z += 9) ln(0.5, 5, -W * 0.35, z, 0xf0f0f0, 0.15);
    ln(0.3, Ld * 0.9, W * 0.62, -Ld * 0.2, 0xe03030); ln(0.3, Ld * 0.9, -W * 0.62, -Ld * 0.2, 0xf2c230);
    ln(0.6, Ld * 0.6, 0.0, -Ld * 0.32, 0x15161a); for (let z = -Ld * 0.6; z < -Ld * 0.02; z += 2.2) ln(0.25, 0.8, 0, z, 0x8a8f96);
    decal(signC(["73"], { bg: "rgba(0,0,0,0)", fg: "#f4f4f0", fs: 230, w: 512, h: 256 }), 16, 8, -W * 0.45, -Ld * 0.55, PI);
    // catapult shuttle + jet blast deflector behind the jet
    box(0.8, 0.2, 1.4, std(0x7a7f86, { metalness: 0.8 }), 0, 0.1, -S * 0.55);
    const jbd = box(S * 1.4, 4, 0.4, std(0x5c6168, { metalness: 0.6, roughness: 0.5 }), 0, 1.2, S * 1.9); jbd.rotation.x = -0.75;
    for (let i = -3; i <= 3; i++) box(0.1, 4, 0.5, std(0x3c4148), i * S * 0.2, 1.2, S * 1.9).rotation.x = -0.75;
    // deck-edge safety nets + catwalk
    const netC = cv(256, 64), ng = netC.getContext("2d"); ng.strokeStyle = "rgba(40,40,40,0.9)"; ng.lineWidth = 3; for (let i = -64; i < 320; i += 16) { ng.beginPath(); ng.moveTo(i, 0); ng.lineTo(i + 64, 64); ng.stroke(); ng.beginPath(); ng.moveTo(i + 64, 0); ng.lineTo(i, 64); ng.stroke(); }
    for (const sx of [-1, 1]) { const n = plane(Ld, 2.5, new T.MeshStandardMaterial({ map: tex(netC, Ld / 4, 1), transparent: true, alphaTest: 0.3, side: T.DoubleSide }), sx * (W + 1.25), -1.2, -Ld * 0.25); n.rotation.y = PI / 2; n.rotation.x = sx * 0.2; }
    // island tower (left side, behind)
    const isl = grp(-W * 0.78, 0, -Ld * 0.16, 0), grey = std(0x8a9099, { roughness: 0.7, metalness: 0.2, map: tex(panels({ base: "#8a9099", px: 3, py: 3, streakRgb: "60,40,30" }), 2, 2) });
    box(10, 16, 26, grey, 0, 8, 0, isl); box(8.5, 7, 20, grey, 0.5, 19.5, -1, isl); box(7, 5, 14, grey, 0.8, 25.5, -2, isl);
    const winC = cv(512, 64), wg = winC.getContext("2d"); wg.fillStyle = "#0b1218"; wg.fillRect(0, 0, 512, 64); for (let x = 6; x < 512; x += 30) { wg.fillStyle = rnd() < 0.6 ? "#ffd89a" : "#2a3a48"; wg.fillRect(x, 12, 22, 36); }
    const winM = new T.MeshStandardMaterial({ map: tex(winC, 2, 1), emissive: 0xffffff, emissiveMap: tex(winC, 2, 1), emissiveIntensity: 0.6, roughness: 0.2 });
    box(8.6, 1.6, 20.2, winM, 0.5, 21.5, -1, isl); box(7.1, 1.3, 14.2, winM, 0.8, 27, -2, isl);
    cyl(0.25, 0.4, 16, std(0x666b72, { metalness: 0.6 }), 0.8, 36, -2, isl, 10);
    const rad = grp(0.8, 33, -2, 0, isl); box(5, 1.5, 0.2, std(0x50565c, { metalness: 0.7 }), 0, 0, 0, rad); anim((dt) => { rad.rotation.y += dt * 1.2; });
    const rad2 = grp(0.8, 40, -2, 0, isl); box(2.5, 0.5, 0.15, std(0x50565c, { metalness: 0.7 }), 0, 0, 0, rad2); anim((dt) => { rad2.rotation.y -= dt * 2.4; });
    for (let i = 0; i < 6; i++) box(rr(0.1, 0.2), rr(2, 5), 0.1, std(0x444444), rr(-3, 3), 30 + rr(0, 6), rr(-6, 4), isl);
    sign(["73"], 6, 5, 5.05, 12, 4, PI / 2, { bg: "#8a9099", fg: "#f4f4f0", fs: 220 }, isl);
    beacon(0.8, 44.2, -2, isl, 0xff2020);
    // sea, sky, escorts, birds
    sky(0x2a3c6a, 0xff8a40, 0x1e2a3a, new T.Vector3(-0.35, 0.06, -1), 0xffa050, 4000);
    const seaC = cv(512), sg = seaC.getContext("2d"); sg.fillStyle = "#808080"; sg.fillRect(0, 0, 512, 512); mottle(sg, 512, 512, 32, 0.6); mottle(sg, 512, 512, 128, 0.4);
    const seaT = tex(seaC, 60, 60);
    const sea = plane(9000, 9000, std(0x0e2a40, { roughness: 0.18, metalness: 0.4, bumpMap: seaT, bumpScale: 0.3 }), 0, -18, 0); sea.rotation.x = -PI / 2;
    anim((dt) => { seaT.offset.x += dt * 0.004; seaT.offset.y += dt * 0.012; });
    if (!LITE) points(300, [-W * 3, W * 3, -17.9, -17.5, -Ld, Ld * 0.6], { v: [0, 0, 2], jit: 0.5, jy: 0, size: 1.2, rgb: "255,255,255", op: 0.35 }); // whitecaps
    for (const [x, z, s] of [[-900, -2600, 1], [1400, -3200, 0.8]]) { const sh = grp(x, -18, z, 0.4); box(22 * s, 10 * s, 150 * s, std(0x3d434c), 0, 3 * s, 0, sh); box(14 * s, 14 * s, 30 * s, std(0x3d434c), 0, 14 * s, -10 * s, sh); cyl(1 * s, 1 * s, 22 * s, std(0x3d434c), 0, 25 * s, -10 * s, sh); }
    const birds = []; for (let i = 0; i < (LITE ? 3 : 7); i++) { const b = grp(0, 0, 0, 0); const wm = std(0xeeeeee); const wl = box(0.9, 0.04, 0.3, wm, -0.45, 0, 0, b), wr2 = box(0.9, 0.04, 0.3, wm, 0.45, 0, 0, b); birds.push({ b, wl, wr: wr2, r: rr(30, 80), h: rr(18, 40), a: rr(0, 6), s: rr(0.15, 0.3), cx: rr(-60, 40), cz: rr(-120, -40) }); }
    anim((dt, t) => { for (const B2 of birds) { B2.a += dt * B2.s; B2.b.position.set(B2.cx + Math.cos(B2.a) * B2.r, B2.h + Math.sin(t + B2.a) * 2, B2.cz + Math.sin(B2.a) * B2.r); B2.b.rotation.y = -B2.a; const f = Math.sin(t * 7 + B2.a * 3) * 0.5; B2.wl.rotation.z = f; B2.wr.rotation.z = -f; } });
    // deck crew in their jersey colours (yellow directors, green cat crew, purple fuel, red ordnance, white safety)
    tug(-S * 1.1, S * 1.3, 0.9, 0xd8d8d0);
    const wt = grp(S * 1.1, 0, -S * 0.2, -0.3); box(1.4, 0.15, 2.6, std(0x3a3f45, { metalness: 0.6 }), 0, 0.4, 0, wt); for (const [sx, sz] of [[-0.6, -1], [0.6, -1], [-0.6, 1], [0.6, 1]]) wheel(0.2, 0.12, sx, 0.2, sz, wt); missile(-0.3, 0.62, 0, 3.4, wt); missile(0.3, 0.62, 0, 3.4, wt);
    person({ x: -S * 0.3, z: -S * 1.4, ry: PI, act: "signal", vest: 0xf2d81c, suit: 0x8a7a30, hat: "cranial", helmet: 0xf2d81c, vestArms: true, stripe: false });
    person({ x: S * 0.7, z: -S * 0.9, ry: -2.5, act: "look", vest: 0x3aa83a, suit: 0x2f5a2f, hat: "cranial", helmet: 0x3aa83a, vestArms: true, stripe: false });
    person({ x: S * 1.25, z: S * 0.0, ry: -1.4, act: "work", vest: 0xc82020, suit: 0x6a2020, hat: "cranial", helmet: 0xc82020, vestArms: true, stripe: false });
    person({ path: [[-W * 0.6, S * 2], [-W * 0.6, -S * 2.5], [-W * 0.3, -S * 2.5], [-W * 0.3, S * 2]], vest: 0x8a3ac8, suit: 0x4a2a6a, hat: "cranial", helmet: 0x8a3ac8, vestArms: true, stripe: false });
    person({ path: [[W * 0.5, S * 2.2], [W * 0.2, -S * 3], [W * 0.55, -S * 3.2]], speed: 1.4, vest: 0xf0f0f0, suit: 0xc0c0c0, hat: "cranial", helmet: 0xf0f0f0, vestArms: true, stripe: false });
    for (const [x, z] of [[-S * 0.5, S * 0.4], [S * 0.5, S * 0.4]]) box(0.25, 0.2, 0.5, std(0xf2c230), x, 0.1, z);
    trophies(-W * 0.78 + 5.8, -Ld * 0.16 + 9, PI / 2, 1);
    // another jet launches off the waist catapult beside you
    const hostC = G; let cj = null, fired = false; const cx = -W * 0.4, z0 = S * 0.8;
    evt("Catapult launch", 30, 50, 7.5, (k) => {
      if (!cj) cj = flyJet(hostC, ["fa18e", "f35a", "f14"]);
      if (k >= 1) { cj.visible = false; fired = false; return; }
      const gh = cj.userData.dims.gearH || 2;
      if (!cj.visible) { cj.visible = true; if (RJ.setGear) RJ.setGear(cj, 1); sfx(() => swell(320, 2.8, 0.25)); }
      const u = Math.max(0, (k - 0.35) / 0.65), dist = 1500 * u * u;
      if (u > 0 && !fired) { fired = true; sfx(() => { blip(160, 50, 3, 0.12, "sawtooth", 350); swell(1000, 2.2, 0.2, 0.8); }); }
      const air = Math.max(0, dist - Ld * 0.75 - z0);
      cj.position.set(cx, gh + air * 0.2, z0 - dist + (u === 0 ? Math.sin(k * 90) * 0.03 : 0));
      aim(cj, 0, Math.min(0.28, air * 0.004));
      if (air > 15 && RJ.setGear) RJ.setGear(cj, 0);
    }, 6);
    return { reveal: "elevator", bg: 0x9a6a50, fog: [0xc78a64, 150, 3800], hemi: [0xffd0a8, 0x2a3a50, 0.7], key: [0xffb27a, 2.2, [-R * 0.5, R * 0.3, -R * 1.4]], rim: [0x7aa0ff, 0.5, [R, R * 0.4, R]], grade: { exposure: 1.0, bloom: 0.55, sat: 1.1 }, maxR: 200, ceil: 90, mirror: false, amb: "deck", sunDir: new T.Vector3(-0.35, 0.12, -1) };
  };

  B.bunker = (R, S) => {
    const L = R * 1.25, Hc = Math.max(12, R * 0.5);
    const conc = concrete({ base: "#77736c", joints: 3, stains: 14, cracks: 18, stainRgb: "30,24,18" });
    const fl = plane(R * 2, L * 2, std(0xffffff, { map: tex(conc, R / 10, L / 10), roughness: 0.55, transparent: !LITE, opacity: LITE ? 1 : 0.9 }), 0, 0, 0); fl.rotation.x = -PI / 2; fl.receiveShadow = true;
    // puddles (glossy)
    for (let i = 0; i < 6; i++) { const p = mesh(new T.CircleGeometry(rr(0.8, 2.2), 24), std(0x101214, { roughness: 0.03, metalness: 0.4, transparent: true, opacity: 0.7, polygonOffset: true, polygonOffsetFactor: -3 }), rr(-R * 0.8, R * 0.8), 0.025, rr(-L * 0.8, L * 0.8), null, false); p.rotation.x = -PI / 2; p.scale.y = rr(0.5, 1); }
    // vault with form-tie holes
    const vc = concrete({ base: "#6e6a64", joints: 6, stains: 20, cracks: 30, light: 2 }), vg = vc.getContext("2d");
    for (let x = 40; x < TS; x += 85) for (let y = 40; y < TS; y += 85) { vg.fillStyle = "rgba(0,0,0,0.5)"; vg.beginPath(); vg.arc(x, y, 5, 0, 7); vg.fill(); }
    const vault = mesh(new T.CylinderGeometry(R, R, L * 2, 40, 1, true, -PI / 2, PI), std(0xffffff, { map: tex(vc, 3, 3), side: T.BackSide, roughness: 0.9 }), 0, 0, 0, null, false);
    vault.rotation.x = -PI / 2; vault.scale.set(1, 1, Hc / R); vault.receiveShadow = true;
    // blast doors (front): two leaves with ribs and hazard edges, a slit of daylight between them
    const doorM = std(0x5a5e5a, { metalness: 0.6, roughness: 0.55, map: tex(panels({ base: "#5e625c", px: 3, py: 4, streakRgb: "90,50,20" }), 1, 1) });
    const hz = new T.MeshStandardMaterial({ map: tex(stripesC(), 6, 1), roughness: 0.5 });
    const doorsB = [];
    for (const sx of [-1, 1]) {
      const d = grp(sx * R * 0.48, 0, -L + 0.8, 0); doorsB.push([d, sx]);
      box(R * 0.94, Hc * 0.98, 1.6, doorM, 0, Hc * 0.49, 0, d);
      for (let i = 0; i < 5; i++) box(R * 0.94, 0.35, 0.5, doorM, 0, 1 + i * Hc * 0.2, 1.0, d);
      box(0.5, Hc * 0.98, 0.1, hz, -sx * R * 0.46, Hc * 0.49, 0.85, d).rotation.z = 0;
    }
    const slit = plane(0.35, Hc * 0.95, basic(0xfff4dc, { toneMapped: false }), 0, Hc * 0.48, -L + 0.0); beam(0, Hc * 0.5, -L + 0.3, L * 0.9, 0.3, 4, 0xfff0d0, 0.08, new T.Vector3(0, -0.15, 1));
    const backW = plane(R * 2, Hc, std(0xffffff, { map: tex(vc, 2, 1), roughness: 0.9 }), 0, Hc / 2, L); backW.rotation.y = PI;
    fan(0, Hc * 0.55, L - 0.3, PI, Math.min(3, Hc * 0.2));
    // red rotating beacons + sodium lamps
    for (const [x, z] of [[-R * 0.85, -L * 0.6], [R * 0.85, -L * 0.6], [-R * 0.85, L * 0.5], [R * 0.85, L * 0.5]]) beacon(x, 3.2, z, null, 0xff1a10);
    const nz = Math.max(2, Math.round(L / 14));
    for (let i = 0; i < nz; i++) highBay(0, Hc - 1.6, -L + (i + 0.5) * (2 * L / nz), 0xffa040, Hc - 1.6, 0.05);
    pipes(-R * 0.9, R * 0.9, Hc * 0.3, L - 0.8, 3, 0x7a4a30);
    for (const sx of [-1, 1]) { for (let i = 0; i < 3; i++) { const c = cyl(0.15, 0.15, L * 1.9, std(i === 1 ? 0x2a5a8a : 0x5a5e62, { metalness: 0.6, roughness: 0.4 }), sx * R * 0.92, 2 + i * 0.45, 0, null, 12); c.rotation.x = PI / 2; } }
    // steam vents & drips
    if (!LITE) { points(70, [R * 0.85, R * 0.95, 0.3, 7, L * 0.2, L * 0.3], { v: [-0.25, 1.1, 0], jit: 0.3, size: 1.6, rgb: "200,200,200", op: 0.12 }); points(70, [-R * 0.95, -R * 0.85, 0.3, 7, -L * 0.3, -L * 0.2], { v: [0.25, 1.1, 0], jit: 0.3, size: 1.6, rgb: "200,200,200", op: 0.12 }); }
    rain(LITE ? 20 : 60, [-R * 0.7, R * 0.7, 0, Hc - 1, -L * 0.7, L * 0.7], 9, 0x9ab0c0, 0.35);
    // ordnance
    missileRack(-R * 0.62, -L * 0.25, PI / 2, 6); missileRack(R * 0.62, L * 0.35, -PI / 2, 4);
    const bt = grp(S * 0.9, 0, S * 0.7, -0.6); box(1.3, 0.2, 2.6, std(0x3c4a3a, { metalness: 0.5 }), 0, 0.45, 0, bt); for (const [sx, sz] of [[-0.55, -1], [0.55, -1], [-0.55, 1], [0.55, 1]]) wheel(0.2, 0.12, sx, 0.2, sz, bt);
    const bomb = cyl(0.3, 0.3, 2.2, std(0x5a6b46, { roughness: 0.6 }), 0, 0.95, 0, bt, 18); bomb.rotation.x = PI / 2; mesh(new T.SphereGeometry(0.3, 14, 10), std(0x5a6b46), 0, 0.95, -1.1, bt);
    for (let i = 0; i < 4; i++) box(0.7, 0.02, 0.5, std(0x5a6b46), 0, 0.95, 1.2, bt).rotation.z = i * PI / 4;
    box(0.62, 0.04, 0.05, std(0xd4b21a), 0, 0.95, -0.6, bt).rotation.y = PI / 2;
    crates(-R * 0.7, L * 0.65, 0, LITE ? 3 : 7); drums(R * 0.7, -L * 0.75, 6, 0x3e5e2a);
    sign(["DANGER", "EXPLOSIVES AREA"], 4, 2, R * 0.98, 4, -L * 0.1, -PI / 2, { stripes: true });
    sign(["SHELTER 3"], 5, 1.6, 0, Hc * 0.82, L - 0.5, PI, { bg: "#202020", fg: "#f2c230", fs: 120, w: 768, h: 256 });
    sign(["BLAST DOOR", "STAND CLEAR"], 3, 1.5, -R * 0.98, 4, -L * 0.7, PI / 2, { bg: "#c8281e", fg: "#fff" });
    for (let i = 0; i < 4; i++) box(R * 1.6, 0.25, 0.02, std(0xf2c230, { polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0.02, -S + i * S * 0.7).rotation.x = -PI / 2;
    person({ path: [[-R * 0.5, -L * 0.6], [-R * 0.5, L * 0.6], [R * 0.4, L * 0.6], [R * 0.4, -L * 0.6]], vest: 0xff7a10, suit: 0x3a4a2a, hat: "", helmet: 0x3a4a2a, clip: true, speed: 1.0 });
    person({ x: -R * 0.5, z: -L * 0.2, ry: PI / 2, act: "work", vest: 0xff7a10, suit: 0x3a4a2a, helmet: 0x3a4a2a });
    person({ x: S * 0.4, z: -S * 1.2, ry: 0.4, act: "look", vest: 0xd8ff2a, suit: 0x2a2a2a, hat: "cap", helmet: 0x2a2a2a });
    trophies(R * 0.55, L * 0.75, PI + 0.3, 1);
    alarmEvt("Red alert", 0xff2010, 0, Hc * 0.92, 0, 28, 45, 6, 8);
    const revealFx = (k) => { const o = k < 0.18 ? k / 0.18 : k < 0.78 ? 1 : 1 - (k - 0.78) / 0.22; for (const [d, sx] of doorsB) d.position.x = sx * R * (0.48 + 0.46 * o * o * (3 - 2 * o)); };
    return { reveal: "doors", revealFx, bg: 0x0c0a08, fog: [0x1a120c, R * 0.6, R * 3.5], hemi: [0xffb080, 0x1a0e08, 0.3], key: [0xffb070, 1.3, [R * 0.2, Hc * 0.95, R * 0.1]], rim: [0xff3020, 0.7, [-R, Hc * 0.5, L]], grade: { exposure: 1.0, bloom: 0.75, contrast: 1.12 }, maxR: Math.min(R, L) * 0.85, ceil: Hc, mirror: true, amb: "bunker" };
  };

  B.stealth = (R, S) => {
    const L = R * 1.2, Hc = Math.max(18, R * 0.55);
    const fc = concrete({ base: "#16181c", joints: 5, stains: 2, speck: 10, light: 6 });
    const floor = plane(R * 2, L * 2, std(0xffffff, { map: tex(fc, R / 10, L / 10), roughness: 0.14, metalness: 0.3, transparent: !LITE, opacity: LITE ? 1 : 0.8 })); floor.rotation.x = -PI / 2; floor.receiveShadow = true;
    const wt = tex(panels({ base: "#1b1f26", px: 8, py: 4, rivets: false, streaks: false, speck: 8 }), 4, 2);
    const wm = std(0xffffff, { map: wt, roughness: 0.5, metalness: 0.6, side: T.DoubleSide });
    for (const [x, z, ry, w] of [[-R, 0, PI / 2, L * 2], [R, 0, -PI / 2, L * 2], [0, L, PI, R * 2], [0, -L, 0, R * 2]]) { const p = plane(w, Hc, wm, x, Hc / 2, z); p.rotation.y = ry; p.receiveShadow = true; }
    const ceil = plane(R * 2, L * 2, std(0x0a0c10, { roughness: 0.8 }), 0, Hc, 0); ceil.rotation.x = PI / 2;
    for (let z = -L + 5; z < L; z += 10) box(R * 2, 0.8, 0.4, std(0x22262c, { metalness: 0.7 }), 0, Hc - 0.4, z);
    // blue light strips: floor edges, walls, a ring of light round the jet
    const blue = glow(0x2a8cff, 3), cyanStrip = glow(0x6ad4ff, 2.5);
    for (const sx of [-1, 1]) { box(0.08, 0.08, L * 2, blue, sx * (R - 0.3), 0.05, 0); box(0.06, 0.06, L * 2, cyanStrip, sx * (R - 0.05), Hc * 0.6, 0); }
    box(R * 2, 0.08, 0.08, blue, 0, 0.05, -L + 0.3); box(R * 2, 0.08, 0.08, blue, 0, 0.05, L - 0.3);
    const ring = mesh(new T.RingGeometry(S * 0.9, S * 0.9 + 0.18, 96), glow(0x2a8cff, 2.5), 0, 0.03, 0, null, false); ring.rotation.x = -PI / 2;
    const ring2 = mesh(new T.RingGeometry(S * 1.05, S * 1.05 + 0.05, 96), glow(0x2a8cff, 1.4), 0, 0.03, 0, null, false); ring2.rotation.x = -PI / 2;
    anim((dt, t) => { ring.material.emissiveIntensity = 2 + Math.sin(t * 1.5) * 0.7; });
    // cool spot beams through haze
    for (const [x, z] of [[-S * 0.8, -S * 0.6], [S * 0.8, -S * 0.6], [-S * 0.8, S * 0.6], [S * 0.8, S * 0.6], [0, 0]]) { const tgt = new T.Vector3(-x * 0.3, -Hc, -z * 0.3); mesh(new T.CylinderGeometry(0.3, 0.5, 0.6, 16), std(0x111111), x, Hc - 0.3, z); mesh(new T.CircleGeometry(0.45, 16), glow(0xbfe0ff, 5), x, Hc - 0.61, z, null, false).rotation.x = PI / 2; beam(x, Hc - 0.6, z, Hc * 1.05, 0.4, Hc * 0.18, 0x9ccaff, 0.09, tgt); }
    // sweeping security light
    const sweep = grp(-R * 0.9, Hc * 0.7, -L * 0.6, 0); beam(0, 0, 0, R * 1.5, 0.2, 2.5, 0xdfefff, 0.06, new T.Vector3(1, -0.45, 0.4), sweep);
    const sl = new T.SpotLight(0xcfe4ff, 2.5, R * 2.5, 0.25, 0.6, 1.5); sweep.add(sl); sl.target.position.set(R, -R * 0.5, R * 0.4); sweep.add(sl.target);
    anim((dt, t) => { sweep.rotation.y = Math.sin(t * 0.3) * 0.9; });
    // haze + dust in the beams
    if (!LITE) points(320, [-R * 0.9, R * 0.9, 0.5, Hc - 1, -L * 0.9, L * 0.9], { v: [0.04, 0.01, 0.02], jit: 0.05, size: 0.05, rgb: "170,210,255", op: 0.7, add: true, swirl: 0.04 });
    if (!LITE) points(40, [-R * 0.9, R * 0.9, 0.2, 3, -L * 0.9, L * 0.9], { v: [0.1, 0, 0.05], jit: 0.05, size: 7, rgb: "60,90,130", op: 0.06 });
    // curtains (radar-absorbent drapes) along the back
    const cc = cv(512, 64), cg = cc.getContext("2d"); for (let x = 0; x < 512; x += 16) { const gr = cg.createLinearGradient(x, 0, x + 16, 0); gr.addColorStop(0, "#0a0b0e"); gr.addColorStop(0.5, "#24272e"); gr.addColorStop(1, "#0a0b0e"); cg.fillStyle = gr; cg.fillRect(x, 0, 16, 64); }
    for (const sx of [-1, 1]) { const ct = plane(R * 0.7, Hc * 0.85, std(0xffffff, { map: tex(cc, 6, 1), roughness: 0.95, side: T.DoubleSide }), sx * R * 0.55, Hc * 0.43, L - 1.5); ct.rotation.y = PI; }
    screenCart(-S * 0.9, S * 0.4, 0.8); screenCart(S * 0.95, S * 0.2, -0.9); screenCart(-S * 1.1, -S * 0.5, 2.1);
    ladder(S * 0.5, -S * 0.05, -PI / 2, 3.0, 0x2a2e33);
    for (let i = 0; i < 4; i++) cyl(0.18, 0.18, 1.5, std(i % 2 ? 0x2a6a3a : 0x6a6e74, { metalness: 0.6, roughness: 0.3 }), R * 0.8 + (i % 2) * 0.4, 0.75, -L * 0.3 + i * 0.45, null, 14);
    crates(R * 0.75, L * 0.6, 0.1, LITE ? 2 : 4);
    sign(["RESTRICTED AREA", "AUTHORIZED PERSONNEL ONLY"], 6, 2, 0, Hc * 0.55, L - 0.2, PI, { bg: "#0d1420", fg: "#6ad4ff", fs: 70, w: 1024, h: 320 });
    sign(["USE OF DEADLY", "FORCE AUTHORIZED"], 3, 1.5, R - 0.2, 3, 0, -PI / 2, { bg: "#c8281e", fg: "#fff", fs: 60 });
    person({ path: [[-R * 0.7, -L * 0.7], [-R * 0.7, L * 0.7]], speed: 0.9, vest: 0x1a1a1a, suit: 0x1c2026, hat: "cap", helmet: 0x111111, stripe: false });
    person({ path: [[R * 0.7, L * 0.7], [R * 0.7, -L * 0.7]], speed: 0.9, vest: 0x1a1a1a, suit: 0x1c2026, hat: "cap", helmet: 0x111111, stripe: false });
    person({ x: -S * 0.95, z: S * 0.7, ry: 0.6, act: "work", vest: 0x2a3a5a, suit: 0xdde4ee, hat: "cap", helmet: 0xdde4ee, stripe: false });
    trophies(-R * 0.6, -L * 0.8, 0.3, 1);
    // a searchlight sweeps across the jet while the room lights dim
    const lfxS = LFX, sLt = new T.SpotLight(0xe8f4ff, 0, R * 5, 0.17, 0.45, 1); sLt.position.set(-R * 0.8, Hc * 0.95, -L * 0.7); G.add(sLt); G.add(sLt.target);
    const cone = beam(0, 0, 0, 1, 0.08, 1, 0xcfe4ff, 0); cone.visible = false;
    const lampS = mesh(new T.CylinderGeometry(0.6, 0.8, 1.2, 14), std(0x222831, { metalness: 0.7 }), sLt.position.x, sLt.position.y, sLt.position.z);
    evt("Searchlight", 18, 32, 6.5, (k) => {
      if (k >= 1) { sLt.intensity = 0; cone.visible = false; lfxS.k = 1; return; }
      const w = Math.min(1, k * 6, (1 - k) * 6);
      if (!cone.visible) sfx(() => { blip(90, 60, 0.4, 0.1, "square", 200); });
      sLt.intensity = 3.5 * w; lfxS.k = 1 - 0.55 * w;
      sLt.target.position.set(-R * 0.7 + R * 1.4 * k, 0, Math.sin(k * PI * 2) * S * 0.6);
      const d = sLt.target.position.clone().sub(sLt.position), len = d.length();
      cone.visible = true; cone.position.copy(sLt.position); cone.quaternion.setFromUnitVectors(new T.Vector3(0, -1, 0), d.normalize());
      cone.scale.set(len * 0.17, len, len * 0.17); cone.material.opacity = 0.16 * w; lampS.lookAt(sLt.target.position);
    }, 7);
    return { reveal: "lights", bg: 0x03050a, fog: [0x06101e, R * 0.6, R * 4], hemi: [0x6a9aff, 0x050608, 0.22], key: [0xbfd8ff, 1.2, [R * 0.1, Hc * 0.95, R * 0.25]], rim: [0x2a6aff, 1.0, [-R, Hc * 0.3, -L]], grade: { exposure: 1.05, bloom: 0.85, contrast: 1.12, tint: [0.92, 0.98, 1.08] }, maxR: Math.min(R, L) * 0.85, ceil: Hc, mirror: true, amb: "stealth" };
  };

  B.desert = (R, S) => {
    const sandC = cv(TS), sg = sandC.getContext("2d"); sg.fillStyle = "#cfa66c"; sg.fillRect(0, 0, TS, TS); mottle(sg, TS, TS, 8, 0.4); mottle(sg, TS, TS, 40, 0.3); speckle(sg, TS, TS, 26);
    sg.strokeStyle = "rgba(120,80,40,0.18)"; for (let y = 0; y < TS; y += 9) { sg.lineWidth = rr(1, 3); sg.beginPath(); sg.moveTo(0, y); for (let x = 0; x <= TS; x += 32) sg.lineTo(x, y + Math.sin(x * 0.02 + y) * 4); sg.stroke(); }
    const dune = new T.PlaneGeometry(R * 40, R * 40, 120, 120), pa = dune.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), d = Math.hypot(x, y); const h = d < R * 1.5 ? 0 : Math.min(1, (d - R * 1.5) / (R * 3)) * (Math.sin(x * 0.012 + Math.sin(y * 0.01) * 2) * 6 + Math.sin(y * 0.025 + x * 0.004) * 4 + 5); pa.setZ(i, h); }
    dune.computeVertexNormals(); const ground = mesh(dune, std(0xffffff, { map: tex(sandC, 60, 60), roughness: 0.95 }), 0, -0.05, 0); ground.rotation.x = -PI / 2; ground.castShadow = false;
    const pad = plane(S * 3.2, S * 3.2, std(0xffffff, { map: tex(concrete({ base: "#b8aa92", joints: 3, stains: 6, tyres: 3 }), 2, 2), roughness: 0.8 }), 0, 0.01, 0); pad.rotation.x = -PI / 2; pad.receiveShadow = true;
    sky(0x2f6fc4, 0xcfe0ee, 0xc8a878, new T.Vector3(0.5, 0.75, -0.4), 0xfff2d0, R * 30);
    ridges(R * 22, R * 0.8, R * 3.2, 0xb79a80, 140); ridges(R * 14, R * 0.3, R * 1.1, 0xc4a47c, 120, PI * 1.2, -PI * 0.6);
    // camouflage net canopy over the jet, poles + gently moving
    const netC = cv(512), ng = netC.getContext("2d"); ng.clearRect(0, 0, 512, 512);
    for (let i = 0; i < 900; i++) { ng.fillStyle = pick(["#8b7a52", "#6e6040", "#a48f62", "#584c32"]); ng.beginPath(); const x = rnd() * 512, y = rnd() * 512; ng.moveTo(x, y); for (let k = 0; k < 4; k++) ng.lineTo(x + rr(-14, 14), y + rr(-14, 14)); ng.fill(); }
    const netG = new T.PlaneGeometry(S * 2.6, S * 2.4, 24, 24), np = netG.attributes.position, base = Float32Array.from(np.array);
    const netH = S * 0.6 + 4; const net = mesh(netG, new T.MeshStandardMaterial({ map: tex(netC, 2, 2), alphaTest: 0.35, side: T.DoubleSide, roughness: 0.95 }), 0, netH, S * 0.1); net.rotation.x = -PI / 2;
    anim((dt, t) => { for (let i = 0; i < np.count; i++) { const x = base[i * 3], y = base[i * 3 + 1], e = Math.max(Math.abs(x) / (S * 1.3), Math.abs(y) / (S * 1.2)); np.setZ(i, -(1 - e * e) * 0.6 + Math.sin(t * 1.3 + x * 0.2 + y * 0.1) * 0.15 * (1 - e)); } np.needsUpdate = true; });
    for (const [x, z] of [[-S * 1.3, -S * 1.1], [S * 1.3, -S * 1.1], [-S * 1.3, S * 1.3], [S * 1.3, S * 1.3]]) cyl(0.08, 0.1, netH, std(0x6a5a3a), x, netH / 2, z, null, 8);
    sandbags(-S * 1.4, -S * 0.2, PI / 2, 12, 4); sandbags(S * 1.6, S * 0.5, PI / 2, 9, 3); sandbags(0, -S * 1.6, 0, 8, 3);
    fuelTruck(S * 2.1, -S * 1.0, -0.4, 0xb4a27a); genset(-S * 1.9, S * 1.4, 0.6, 0xa89a72);
    const tent = grp(-S * 2.5, 0, -S * 1.6, 0.4), canvasM = std(0x9a8a62, { roughness: 1, side: T.DoubleSide });
    const tg = new T.CylinderGeometry(3, 3, 7, 4, 1, true, 0, PI); const tm = mesh(tg, canvasM, 0, 0, 0, tent); tm.rotation.z = PI / 2; tm.rotation.y = PI / 4; tm.scale.set(1, 1, 0.9);
    drums(S * 1.8, S * 1.6, 5, 0x6e6040); crates(-S * 1.7, -S * 0.9, 0.2, LITE ? 2 : 4);
    for (let i = 0; i < 6; i++) { const c = box(0.35, 0.5, 0.18, std(0x4e5a3a), -S * 1.2 + i * 0.4, 0.25, S * 1.55); }
    // windsock
    cyl(0.06, 0.06, 7, std(0xdddddd, { metalness: 0.6 }), S * 2.6, 3.5, S * 1.8, null, 8);
    const sockP = grp(S * 2.6, 6.8, S * 1.8, 0); const sockC = cv(256, 32), sc2 = sockC.getContext("2d"); for (let i = 0; i < 5; i++) { sc2.fillStyle = i % 2 ? "#fff" : "#ff5a12"; sc2.fillRect(i * 51.2, 0, 51.2, 32); }
    const sg2 = new T.CylinderGeometry(0.25, 0.45, 2.6, 12, 1, true); sg2.rotateZ(PI / 2); sg2.translate(1.3, 0, 0); const sock = mesh(sg2, std(0xffffff, { map: tex(sockC), side: T.DoubleSide }), 0, 0, 0, sockP);
    anim((dt, t) => { sockP.rotation.y = -0.4 + Math.sin(t * 0.7) * 0.25; sock.rotation.z = -0.15 + Math.sin(t * 3.3) * 0.06; });
    // blowing sand + a dust devil
    if (!LITE) points(500, [-R * 3, R * 3, 0, 2.5, -R * 3, R * 3], { v: [5, 0.2, 1.5], jit: 1.2, size: 0.12, rgb: "220,190,140", op: 0.5 });
    const devil = points(LITE ? 60 : 180, [-3, 3, 0, 14, -3, 3], { v: [0, 2, 0], jit: 0.3, size: 0.8, rgb: "210,180,130", op: 0.18 });
    devil.position.set(-R * 2.2, 0, -R * 2.8); anim((dt, t) => { devil.rotation.y += dt * 3; devil.position.x = -R * 2.2 + Math.sin(t * 0.07) * R; });
    person({ path: [[-S * 1.1, S * 1.0], [S * 1.2, S * 1.0], [S * 1.2, -S * 1.0], [-S * 1.0, -S * 0.9]], vest: 0xc8b080, suit: 0xb8a070, hat: "cap", helmet: 0xa89060, stripe: false });
    person({ x: S * 0.7, z: S * 0.45, ry: -2.2, act: "work", vest: 0xd8ff2a, suit: 0xb8a070, hat: "cranial" });
    person({ x: -S * 2.3, z: -S * 1.2, ry: 0.4, act: "look", vest: 0x9a8a62, suit: 0xa89a72, hat: "cap", helmet: 0x8a7a52, stripe: false });
    trophies(-S * 2.0, -S * 0.2, 0.9, 1);
    // a dust twister wanders across the flight line
    const nD = LITE ? 150 : 420, dP = new Float32Array(nD * 3), dD = []; for (let i = 0; i < nD; i++) dD.push([rnd() * PI * 2, rnd(), rr(0.6, 1.5)]);
    const dGeo = new T.BufferGeometry(); dGeo.setAttribute("position", new T.BufferAttribute(dP, 3));
    softTex["205,170,125"] = softTex["205,170,125"] || tex(softC("205,170,125"));
    const twister = new T.Points(dGeo, new T.PointsMaterial({ size: 4, map: softTex["205,170,125"], transparent: true, opacity: 0, depthWrite: false, fog: true })); twister.frustumCulled = false; G.add(twister);
    evt("Dust twister", 25, 40, 12, (k) => {
      if (k >= 1) { twister.material.opacity = 0; return; }
      if (twister.material.opacity === 0) sfx(() => swell(520, 11, 0.25, 1.2));
      twister.material.opacity = 0.55 * Math.min(1, k * 5, (1 - k) * 5);
      const cx = -R * 2 + R * 4 * k, cz = -R * 1.7, tt = k * 12;
      for (let i = 0; i < nD; i++) { const [a0, h, sp] = dD[i], y = h * R * 0.5, r = 1.5 + y * 0.3 + Math.sin(tt + h * 6) * 1.5, a = a0 + tt * sp * 3; dP[i * 3] = cx + Math.cos(a) * r + Math.sin(y * 0.1 + tt) * 3; dP[i * 3 + 1] = y; dP[i * 3 + 2] = cz + Math.sin(a) * r; }
      dGeo.attributes.position.needsUpdate = true;
    }, 8);
    return { reveal: "taxi", bg: 0x9fc3e8, fog: [0xd8c8a8, R * 4, R * 26], hemi: [0xbad8ff, 0xc8a070, 0.5], key: [0xfff0d0, 1.5, [R * 0.6, R * 1.1, -R * 0.4]], rim: [0xffd8a0, 0.3, [-R, R * 0.4, R]], grade: { exposure: 1.0, bloom: 0.35, sat: 1.05, contrast: 1.08 }, maxR: R * 3, ceil: 200, mirror: false, amb: "desert", sunDir: new T.Vector3(0.5, 0.75, -0.4), heat: true };
  };

  B.arctic = (R, S) => {
    const L = R * 1.15, Hc = Math.max(15, R * 0.5);
    const fl = plane(R * 2, L * 2, std(0xffffff, { map: tex(concrete({ base: "#8a9096", joints: 4, stains: 8, stainRgb: "40,50,60" }), R / 12, L / 12), roughness: 0.25, metalness: 0.05, transparent: !LITE, opacity: LITE ? 1 : 0.86 })); fl.rotation.x = -PI / 2; fl.receiveShadow = true;
    const wm = std(0xffffff, { map: tex(panels({ base: "#c4d2dc", corr: 14, px: 6, py: 3, streakRgb: "200,230,255" }), 5, 2), roughness: 0.5, metalness: 0.3, side: T.DoubleSide });
    for (const [x, z, ry, w] of [[-R, 0, PI / 2, L * 2], [R, 0, -PI / 2, L * 2], [0, L, PI, R * 2]]) { const p = plane(w, Hc, wm, x, Hc / 2, z); p.rotation.y = ry; p.receiveShadow = true; }
    const ceil = plane(R * 2, L * 2, std(0x9aa8b4, { roughness: 0.7 }), 0, Hc, 0); ceil.rotation.x = PI / 2;
    for (let z = -L + 4; z < L; z += 8) box(R * 2, 0.7, 0.3, std(0x5a6672, { metalness: 0.6 }), 0, Hc - 0.35, z);
    // front: door open on a blizzard; door panels slid aside, icicles along the lintel
    box(R * 2, Hc * 0.18, 0.8, std(0x8a98a4, { metalness: 0.5 }), 0, Hc * 0.91, -L);
    for (const sx of [-1, 1]) box(R * 0.28, Hc * 0.85, 0.6, wm, sx * (R - R * 0.14), Hc * 0.42, -L - 0.5);
    for (let x = -R; x < R; x += rr(0.4, 1.0)) { const h = rr(0.3, 1.6); const ic = cyl(0.0, rr(0.05, 0.12), h, std(0xdff4ff, { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.85 }), x, Hc * 0.82 - h / 2, -L - 0.1, null, 6); ic.rotation.x = PI; }
    const snowC = cv(512), snc = snowC.getContext("2d"); snc.fillStyle = "#eef4fa"; snc.fillRect(0, 0, 512, 512); mottle(snc, 512, 512, 12, 0.25); speckle(snc, 512, 512, 14, [0.9, 0.95, 1]);
    const snowT = tex(snowC, 40, 40), snowM = std(0xffffff, { map: snowT, roughness: 0.9 });
    const outside = plane(R * 40, R * 40, snowM, 0, -0.02, -L - R * 20); outside.rotation.x = -PI / 2;
    for (let i = 0; i < 14; i++) { const d = mesh(new T.SphereGeometry(1, 16, 8, 0, PI * 2, 0, PI / 2), snowM, rr(-R * 0.9, R * 0.9), 0, -L + rr(0, R * 0.35), null); d.scale.set(rr(1.5, 4), rr(0.2, 0.7), rr(1, 2.5)); }
    sky(0x9fb2c4, 0xdde6ee, 0xe4ecf2, new T.Vector3(0.2, 0.2, -1), 0xffffff, R * 20);
    ridges(R * 12, R * 0.5, R * 1.6, 0xc8d4de, 100, PI * 0.9, -PI * 0.45);
    points(LITE ? 300 : 900, [-R * 1.2, R * 1.2, 0, Hc * 1.2, -L - R * 2, -L + R * 0.5], { v: [3, -2.2, 3.5], jit: 1.2, size: 0.16, rgb: "255,255,255", op: 0.9 });
    if (!LITE) points(200, [-R * 1.2, R * 1.2, 0, 1.5, -L - R, -L + R * 0.6], { v: [4, 0.1, 5], jit: 1.5, size: 0.5, rgb: "240,248,255", op: 0.25 });
    // de-icing truck with boom, heaters glowing orange, snowplow
    const di = grp(-S * 1.6, 0, -S * 0.9, 0.6), orange = std(0xe86a1a, { roughness: 0.5, metalness: 0.2 });
    box(2.4, 2.2, 2.2, orange, 0, 1.7, -3.2, di); box(2.5, 0.3, 8, std(0x1b1c1e), 0, 0.8, 0, di); const tk = cyl(1.0, 1.0, 4, std(0xdddddd, { metalness: 0.5 }), 0, 2.0, 0.6, di, 24); tk.rotation.x = PI / 2;
    for (const sz of [-3.2, 1.0, 2.6]) { wheel(0.55, 0.45, -1.15, 0.55, sz, di); wheel(0.55, 0.45, 1.15, 0.55, sz, di); }
    const boom = grp(0, 3.0, 2.8, 0, di); const b1 = box(0.4, 0.4, 6, orange, 0, 0, -3, boom); boom.rotation.x = 0.55; const bk = grp(0, 0, -6, 0, boom); box(1.4, 1.1, 1.2, std(0xf0f0f0), 0, 0.3, 0, bk); bk.rotation.x = -0.55;
    if (!LITE) { const spray = points(120, [-0.5, 0.5, -1, 0, -0.5, 0.5], { v: [0, -3, 0], jit: 0.6, size: 0.25, rgb: "255,200,120", op: 0.4 }); bk.add(spray); }
    beacon(0, 2.9, -3.2, di);
    heater(S * 1.25, S * 0.4, -2.2, true); heater(-S * 1.2, S * 0.7, 2.3, !LITE); heater(S * 0.3, S * 1.4, PI, false);
    const plow = grp(R * 0.7, 0, L * 0.5, -PI / 2 - 0.2); box(2.2, 1.6, 4, std(0xd8b018, { roughness: 0.5 }), 0, 1.3, 0, plow); box(3.2, 1.2, 0.2, std(0x666666, { metalness: 0.6 }), 0, 0.7, -2.4, plow).rotation.x = 0.3; for (const [sx, sz] of [[-1.1, -1.2], [1.1, -1.2], [-1.1, 1.2], [1.1, 1.2]]) wheel(0.55, 0.45, sx, 0.55, sz, plow);
    crates(-R * 0.75, L * 0.6, 0, LITE ? 2 : 5); drums(R * 0.75, -L * 0.2, 3, 0x2c5d9a);
    fan(R * 0.98, Hc * 0.45, L * 0.5, -PI / 2, 1.5);
    nzLamps(R, L, Hc, 0xe8f4ff);
    sign(["THULE NORTH", "ARCTIC OPS"], 6, 2, 0, Hc * 0.6, L - 0.3, PI, { bg: "#18324a", fg: "#e8f4ff", fs: 76, w: 1024, h: 320 });
    sign(["ICE ON", "APRON"], 2.4, 1.2, R - 0.2, 3, -L * 0.6, -PI / 2, { stripes: true });
    person({ path: [[-R * 0.5, L * 0.5], [R * 0.3, L * 0.5], [R * 0.3, -L * 0.6], [-R * 0.5, -L * 0.6]], vest: 0xd8ff2a, suit: 0x2a4a6a, hat: "hood", speed: 1.0 });
    person({ x: S * 1.0, z: S * 0.2, ry: -2.0, act: "look", vest: 0xff7a10, suit: 0x8a2a1a, hat: "hood" });
    person({ x: -S * 0.6, z: S * 0.5, ry: 2.2, act: "work", vest: 0xd8ff2a, suit: 0x2a4a6a, hat: "hood" });
    trophies(R * 0.55, L * 0.8, PI - 0.3, 1);
    // a snowstorm gusts in through the open door
    const lfxA = LFX, gust = points(LITE ? 400 : 1400, [-R * 1.1, R * 1.1, 0, Hc, -L - R, L], { v: [5, -1.5, 10], jit: 2.5, size: 0.2, rgb: "255,255,255", op: 0 });
    let gOn = false;
    evt("Snowstorm", 25, 45, 10, (k) => {
      const w = k >= 1 ? 0 : Math.sin(PI * k); gust.material.opacity = 0.9 * w; lfxA.fog = 1 - 0.75 * w; lfxA.k = 1 - 0.3 * w;
      if (!gOn && k < 1) { gOn = true; sfx(() => { swell(600, 9, 0.35, 1.5); swell(240, 8, 0.25); }); } if (k >= 1) gOn = false;
    }, 9);
    return { reveal: "taxi", bg: 0xcfdce8, fog: [0xd8e4ee, R * 2, R * 14], hemi: [0xe8f2ff, 0x6a7a8a, 0.75], key: [0xe8f4ff, 1.4, [-R * 0.3, Hc * 0.95, -R * 0.6]], rim: [0xff8a40, 0.6, [R, 2, R]], grade: { exposure: 1.02, bloom: 0.45, tint: [0.96, 1.0, 1.06] }, maxR: Math.min(R, L) * 0.9, ceil: Hc, mirror: true, amb: "arctic" };
  };
  function nzLamps(R, L, Hc, col) { const n = Math.max(2, Math.round(L / 13)); for (let i = 0; i < n; i++) for (const sx of [-0.45, 0.45]) highBay(sx * R, Hc - 1.8, -L + (i + 0.5) * (2 * L / n), col, Hc - 1.8, 0.045); }

  B.scifi = (R, S) => {
    const L = R * 1.15, Hc = Math.max(16, R * 0.55);
    const hc = cv(TS), hg = hc.getContext("2d"); hg.fillStyle = "#0b0f1a"; hg.fillRect(0, 0, TS, TS); mottle(hg, TS, TS, 32, 0.15);
    const hexR = TS / 8; hg.lineWidth = 3;
    for (let row = -1; row < 10; row++) for (let col = -1; col < 10; col++) { const cx = col * hexR * 1.5, cy = row * hexR * Math.sqrt(3) + (col % 2 ? hexR * Math.sqrt(3) / 2 : 0); hg.beginPath(); for (let k = 0; k < 6; k++) { const a = k * PI / 3; hg.lineTo(cx + Math.cos(a) * hexR * 0.96, cy + Math.sin(a) * hexR * 0.96); } hg.closePath(); hg.fillStyle = `rgba(30,40,70,${rr(0.2, 0.6)})`; hg.fill(); hg.strokeStyle = "rgba(0,0,0,0.9)"; hg.stroke(); }
    const he = cv(TS), heg = he.getContext("2d"); heg.fillStyle = "#000"; heg.fillRect(0, 0, TS, TS); heg.lineWidth = 2.5;
    for (let row = -1; row < 10; row++) for (let col = -1; col < 10; col++) { const cx = col * hexR * 1.5, cy = row * hexR * Math.sqrt(3) + (col % 2 ? hexR * Math.sqrt(3) / 2 : 0); heg.strokeStyle = rnd() < 0.15 ? "rgba(255,60,220,0.9)" : "rgba(0,220,255,0.75)"; heg.beginPath(); for (let k = 0; k < 6; k++) { const a = k * PI / 3; heg.lineTo(cx + Math.cos(a) * hexR * 0.9, cy + Math.sin(a) * hexR * 0.9); } heg.closePath(); heg.stroke(); }
    const emT = tex(he, R / 12, L / 12);
    const floorM = std(0xffffff, { map: tex(hc, R / 12, L / 12), emissive: 0xffffff, emissiveMap: emT, emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.6, transparent: !LITE, opacity: LITE ? 1 : 0.84 });
    const fl = plane(R * 2, L * 2, floorM); fl.rotation.x = -PI / 2; fl.receiveShadow = true;
    anim((dt, t) => { floorM.emissiveIntensity = 0.75 + Math.sin(t * 1.2) * 0.25; });
    // walls: angled panels with glowing seams, octagonal hall
    const wc = panels({ base: "#1c2030", px: 6, py: 6, rivets: false, streaks: false, speck: 6 }), wcg = wc.getContext("2d");
    for (let i = 0; i < 6; i++) { wcg.fillStyle = "rgba(0,229,255,0.9)"; wcg.fillRect(0, (i + 0.5) * TS / 6, TS, 3); }
    const wm = std(0xffffff, { map: tex(wc, 4, 1), emissive: 0x00a8c8, emissiveMap: tex(wc, 4, 1), emissiveIntensity: 0.25, roughness: 0.3, metalness: 0.8, side: T.DoubleSide });
    const n = 8, rad = Math.max(R, L) * 1.02;
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, w = 2 * rad * Math.tan(PI / n); const p = plane(w, Hc, wm, Math.sin(a) * rad, Hc / 2, Math.cos(a) * rad); p.rotation.y = a + PI; p.receiveShadow = true; }
    const ceilM = std(0x0d1020, { roughness: 0.4, metalness: 0.7 }); const ce = mesh(new T.CircleGeometry(rad * 1.1, 8), ceilM, 0, Hc, 0, null, false); ce.rotation.x = PI / 2; ce.rotation.z = PI / 8;
    const halo = mesh(new T.TorusGeometry(S * 0.9, 0.12, 8, 96), glow(0x00e5ff, 3), 0, Hc - 0.5, 0, null, false); halo.rotation.x = PI / 2;
    const halo2 = mesh(new T.TorusGeometry(S * 1.15, 0.06, 8, 96), glow(0xff3ce0, 2.5), 0, Hc - 0.9, 0, null, false); halo2.rotation.x = PI / 2;
    beam(0, Hc - 0.5, 0, Hc, S * 0.9, S * 1.0, 0x00c8ff, 0.05);
    // floor rings round the jet, rotating scanner
    const rings = []; for (let i = 0; i < 3; i++) { const r = mesh(new T.RingGeometry(S * (0.85 + i * 0.14), S * (0.85 + i * 0.14) + 0.08, 96, 1, 0, PI * rr(0.6, 1.6)), glow(i === 1 ? 0xff3ce0 : 0x00e5ff, 3), 0, 0.04 + i * 0.01, 0, null, false); r.rotation.x = -PI / 2; rings.push(r); }
    anim((dt, t) => { rings.forEach((r, i) => { r.rotation.z += dt * (i % 2 ? -0.4 : 0.3); }); halo2.rotation.z += dt * 0.2; });
    const scan = mesh(new T.TorusGeometry(S * 0.75, 0.05, 6, 96), glow(0x00ffb0, 4), 0, 1, 0, null, false); scan.rotation.x = PI / 2;
    anim((dt, t) => { scan.position.y = 0.5 + (Math.sin(t * 0.6) * 0.5 + 0.5) * Math.max(4, S * 0.35); scan.material.emissiveIntensity = 3 + Math.sin(t * 7) * 1; });
    // robot arms either side, sliding doors that cycle
    robotArm(-S * 1.05, -S * 0.2, 0.9); robotArm(S * 1.05, S * 0.15, -2.3, 0x2a2f3a);
    const doorG = grp(0, 0, -rad * 0.98, 0), dm = std(0x2a3042, { metalness: 0.8, roughness: 0.3 });
    const dL = box(R * 0.4, Hc * 0.8, 0.6, dm, -R * 0.2, Hc * 0.4, 0, doorG), dR = box(R * 0.4, Hc * 0.8, 0.6, dm, R * 0.2, Hc * 0.4, 0, doorG);
    box(R * 0.82, 0.15, 0.7, glow(0xff3ce0, 3), 0, Hc * 0.81, 0, doorG);
    const doorLight = plane(R * 0.78, Hc * 0.78, basic(0x9fe8ff, { toneMapped: false }), 0, Hc * 0.39, -0.5, doorG);
    anim((dt, t) => { const o = Math.max(0, Math.min(1, Math.sin(t * 0.25) * 2)); dL.position.x = -R * 0.2 - o * R * 0.38; dR.position.x = R * 0.2 + o * R * 0.38; });
    // holograms with this jet's data (filled when the jet is set) + general ones
    H._holoJet = holo(["AIRFRAME", "Scanning…"], 5.2, 3.2, S * 0.95, S * 0.25 + 3.5, -S * 0.45, -0.6);
    holo(["HANGAR CONTROL", "Bay 01  ONLINE", "Power   98.2%", "Shield  ACTIVE"], 4, 2.5, -S * 1.25, 4.5, -S * 0.9, 0.7, "255,60,220");
    holo(["FLIGHT PLAN", "WPT 1  NEO-CITY", "WPT 2  ORBIT", "ETA    00:42"], 4, 2.5, -S * 0.2, 6, -S * 1.6, 0.05);
    // drones
    for (let i = 0; i < (LITE ? 2 : 4); i++) { const d = grp(0, 0, 0, 0); mesh(new T.SphereGeometry(0.35, 16, 12), std(0xdfe6ee, { metalness: 0.7, roughness: 0.2 }), 0, 0, 0, d); mesh(new T.TorusGeometry(0.55, 0.05, 6, 24), std(0x22262c), 0, 0, 0, d).rotation.x = PI / 2; const eye = mesh(new T.SphereGeometry(0.12, 10, 8), glow(i % 2 ? 0xff3ce0 : 0x00e5ff, 5), 0, 0, 0.3, d, false); const ph = rnd() * 6, r = S * rr(0.9, 1.4), h = rr(5, Hc - 3); anim((dt, t) => { const a = t * 0.25 + ph; d.position.set(Math.cos(a) * r, h + Math.sin(t * 1.3 + ph) * 0.6, Math.sin(a) * r); d.rotation.y = -a; }); }
    if (!LITE) points(200, [-R * 0.9, R * 0.9, 0.3, Hc - 1, -L * 0.9, L * 0.9], { v: [0, 0.15, 0], jit: 0.08, size: 0.08, rgb: "120,240,255", op: 0.8, add: true, swirl: 0.06 });
    const crM = std(0x2a3042, { metalness: 0.7, roughness: 0.3 });
    for (const [x, z] of [[R * 0.6, L * 0.6], [R * 0.7, L * 0.4], [-R * 0.6, L * 0.55]]) { box(1.6, 1.2, 1.2, crM, x, 0.6, z); box(1.62, 0.06, 1.22, glow(0x00e5ff, 2), x, 0.9, z); }
    person({ path: [[-S * 1.3, S * 1.2], [S * 1.3, S * 1.2], [S * 1.3, -S * 1.1], [-S * 1.3, -S * 1.1]], vest: 0xe8ecf0, suit: 0x1c2030, hat: "cap", helmet: 0xe8ecf0, stripe: false });
    person({ x: S * 0.65, z: -S * 0.95, ry: -2.6, act: "work", vest: 0x00e5ff, suit: 0x1c2030, hat: "cranial", helmet: 0xe8ecf0, stripe: false });
    trophies(R * 0.5, L * 0.7, PI - 0.4, 1);
    // a scanning plane of light sweeps over the jet
    const sweepM = new T.MeshBasicMaterial({ color: 0x40e8ff, map: tex(gradC([[0, "rgba(255,255,255,0)"], [0.5, "rgba(255,255,255,1)"], [1, "rgba(255,255,255,0)"]], 256, 4)), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false });
    const sweep = mesh(new T.PlaneGeometry(S * 3.2, Hc * 0.7), sweepM, 0, Hc * 0.35, 0, null, false); sweep.rotation.y = PI / 2;
    const sweepEdge = mesh(new T.BoxGeometry(0.15, 0.15, S * 3.2), basic(0x9ff6ff), 0, 0.1, 0, null, false); sweepEdge.visible = false;
    evt("Scan sweep", 15, 28, 4.5, (k) => {
      if (k >= 1) { sweepM.opacity = 0; sweepEdge.visible = false; return; }
      if (!sweepEdge.visible) sfx(() => blip(380, 1600, 4, 0.03, "sine"));
      const x = -S * 1.7 + S * 3.4 * k; sweep.position.x = x; sweepEdge.position.x = x; sweepEdge.visible = true; sweepM.opacity = 0.35 * Math.sin(PI * k);
    }, 5);
    return { reveal: "holo", bg: 0x050512, fog: [0x0a0a24, R * 0.8, R * 4], hemi: [0x7a9aff, 0x10081a, 0.35], key: [0xd8e8ff, 1.3, [R * 0.2, Hc * 0.95, R * 0.25]], rim: [0xff3ce0, 1.0, [-R, Hc * 0.4, -L]], grade: { exposure: 1.05, bloom: 0.95, contrast: 1.1, sat: 1.15 }, maxR: rad * 0.85, ceil: Hc, mirror: true, amb: "scifi" };
  };

  B.jungle = (R, S) => {
    const L = R * 1.1, Hc = Math.max(12, R * 0.42);
    const fl = plane(R * 2.2, L * 2.2, std(0xffffff, { map: tex(concrete({ base: "#6e706a", joints: 4, stains: 16, stainRgb: "30,40,20", cracks: 12 }), R / 10, L / 10), roughness: 0.18, metalness: 0.05, transparent: false, opacity: 1 })); fl.rotation.x = -PI / 2; fl.receiveShadow = true;
    blotchMoss(R, L);
    // open-sided steel frame + rusty tin roof
    const steel = std(0x4a4e48, { metalness: 0.6, roughness: 0.6 });
    for (let z = -L; z <= L + 0.01; z += L / 2) for (const sx of [-1, 1]) { box(0.45, Hc, 0.45, steel, sx * R, Hc / 2, z); }
    const roofC = panels({ base: "#8a5a3a", corr: 12, px: 4, py: 2, streakRgb: "60,30,10", speck: 30 }); const rg = roofC.getContext("2d"); blotch(rg, TS, TS, 30, 20, 90, "120,60,20", 0.2, 0.5);
    const roofM = std(0xffffff, { map: tex(roofC, 4, 3), roughness: 0.7, metalness: 0.5, side: T.DoubleSide });
    for (const sx of [-1, 1]) { const r = plane(R * 1.15, L * 2.2, roofM, sx * R * 0.52, Hc + R * 0.12, 0); r.rotation.x = -PI / 2; r.rotation.y = sx * 0.21; r.castShadow = true; }
    for (let z = -L; z <= L + 0.01; z += L / 4) box(R * 2.1, 0.3, 0.3, steel, 0, Hc, z);
    for (let i = 0; i < 2; i++) { const f = fan(0, Hc - 0.6, (i ? 1 : -1) * L * 0.5, 0, 1.6); f.rotation.x = -PI / 2; }
    // rain everywhere outside, drip streams from the roof edge, splashes
    sky(0x5a6a72, 0xa8b8b8, 0x4a5a52, new T.Vector3(0.2, 0.4, -1), 0xddeeff, R * 20);
    rain(LITE ? 400 : 1400, [-R * 4, R * 4, 0, R * 1.4, -L * 4, L * 4], 22, 0xbfd0dc, 0.35, 2);
    for (const sx of [-1, 1]) rain(LITE ? 40 : 120, [sx * R * 1.13 - 0.1, sx * R * 1.13 + 0.1, 0, Hc - 0.2, -L, L], 9, 0xd8e8f4, 0.7);
    if (!LITE) for (const sx of [-1, 1]) points(80, [sx * R * 1.13 - 0.3, sx * R * 1.13 + 0.3, 0.02, 0.25, -L, L], { v: [0, 0.6, 0], jit: 0.4, size: 0.12, rgb: "230,240,255", op: 0.5 });
    // ocean & mist beyond, palms and jungle round
    const sea = plane(R * 60, R * 30, std(0x1e4a50, { roughness: 0.15, metalness: 0.3 }), 0, -1.2, -L - R * 16); sea.rotation.x = -PI / 2;
    const beach = plane(R * 60, R * 2.5, std(0xd8c49a, { roughness: 0.95 }), 0, -0.6, -L - R * 1.2); beach.rotation.x = -PI / 2.2;
    const groundM = std(0xffffff, { map: tex(rockC("#3a5a2a", 512), 30, 30), roughness: 0.95 });
    const grd = plane(R * 30, R * 30, groundM, 0, -0.05, L + R * 2); grd.rotation.x = -PI / 2;
    for (const sx of [-1, 1]) { const s = plane(R * 4, L * 6, groundM, sx * (R * 3.1), -0.05, 0); s.rotation.x = -PI / 2; }
    const np = LITE ? 8 : 18;
    for (let i = 0; i < np; i++) { const side = i % 2 ? 1 : -1; palm(side * rr(R * 1.4, R * 3.2), rr(-L * 2, L * 2), rr(9, 15), rr(1, 4) * side); }
    for (let i = 0; i < (LITE ? 10 : 30); i++) { const side = rnd() < 0.5 ? 1 : -1; bush(side * rr(R * 1.25, R * 3), rr(-L * 2, L * 2.5), rr(0.8, 2)); }
    for (let i = 0; i < 6; i++) bush(rr(-R * 2, R * 2), L + rr(R * 0.3, R * 2), rr(1.2, 2.4));
    ridges(R * 9, R * 0.6, R * 2.2, 0x4a6a5a, 100, PI * 0.8, -PI * 0.4, -1);
    if (!LITE) points(30, [-R * 6, R * 6, 1, 8, -L * 8, -L * 2], { v: [0.6, 0, 0], jit: 0.2, size: 25, rgb: "220,230,230", op: 0.07 });
    // props
    jeep(-S * 1.5, S * 0.9, 0.7); crates(R * 0.75, L * 0.55, 0.3, LITE ? 3 : 6); drums(-R * 0.8, -L * 0.6, 6, 0x6a3a1a);
    const tbl = grp(R * 0.7, 0, -L * 0.4, -0.5); box(2, 0.08, 1, std(0x6a4a2a, { map: tex(woodC()) }), 0, 0.9, 0, tbl); for (const [sx, sz] of [[-0.9, -0.4], [0.9, -0.4], [-0.9, 0.4], [0.9, 0.4]]) box(0.08, 0.9, 0.08, std(0x4a3a2a), sx, 0.45, sz, tbl);
    box(0.6, 0.35, 0.35, std(0x3a4a2a), -0.4, 1.12, 0, tbl); box(0.4, 0.04, 0.3, glow(0x9aff6a, 1.5), -0.4, 1.3, 0.1, tbl).rotation.x = -0.6; cyl(0.01, 0.01, 1.2, std(0x222222), -0.6, 1.8, -0.1, tbl, 4);
    const hm = mesh(new T.CylinderGeometry(1.2, 1.2, 0.8, 16, 1, true, PI * 0.15, PI * 0.7), std(0x3a6a5a, { side: T.DoubleSide, roughness: 0.9 }), -R * 0.95, 1.6, L * 0.3, null); hm.rotation.z = PI / 2; hm.rotation.x = PI / 2;
    toolCart(S * 1.1, -S * 0.5, -0.9, 0x2a6a3a); ladder(-S * 0.5, -S * 0.1, PI / 2, 3);
    sign(["ISLAND STRIP 4", "MIND THE COCONUTS"], 4.4, 1.6, 0, Hc - 1.2, L, PI, { bg: "#2a4a2a", fg: "#f4e4b0", fs: 64, w: 1024, h: 384 });
    person({ path: [[-R * 0.6, L * 0.5], [R * 0.5, L * 0.6], [R * 0.6, -L * 0.6], [-R * 0.5, -L * 0.5]], vest: 0xd8ff2a, suit: 0x5a6a3a, hat: "cap", helmet: 0x4a5a2a, speed: 1.0 });
    person({ x: S * 0.9, z: S * 0.6, ry: -2.3, act: "work", vest: 0xd8ff2a, suit: 0x5a6a3a, hat: "cap", helmet: 0x4a5a2a });
    person({ x: R * 0.75, z: -L * 0.45, ry: -2.0, act: "look", vest: 0x6a7a4a, suit: 0x6a7a4a, hat: "cap", helmet: 0x3a4a2a, stripe: false });
    trophies(-R * 0.55, L * 0.75, PI - 0.3, 1);
    // occasional lightning far out to sea
    const flash = new T.HemisphereLight(0xdfe8ff, 0x222222, 0); G.add(flash);
    const lfxJ = LFX, boltM = new T.LineBasicMaterial({ color: 0xeef4ff, transparent: true, opacity: 0, fog: false }), bolt = new T.LineSegments(new T.BufferGeometry(), boltM); bolt.frustumCulled = false; G.add(bolt);
    const makeBolt = () => { const P = []; let p = new T.Vector3(rr(-R * 5, R * 5), R * 3.2, -L - R * rr(5, 10)); const seg = (a, b) => P.push(a.x, a.y, a.z, b.x, b.y, b.z);
      while (p.y > 0) { const q = p.clone().add(new T.Vector3(rr(-R * 0.3, R * 0.3), -rr(R * 0.12, R * 0.3), rr(-R * 0.1, R * 0.1))); seg(p, q); if (rnd() < 0.3) seg(q, q.clone().add(new T.Vector3(rr(-R * 0.5, R * 0.5), -rr(R * 0.2, R * 0.4), 0))); p = q; }
      bolt.geometry.dispose(); bolt.geometry = new T.BufferGeometry(); bolt.geometry.setAttribute("position", new T.Float32BufferAttribute(P, 3)); };
    let struck = false;
    evt("Lightning", 10, 22, 2.4, (k) => {
      if (k >= 1) { flash.intensity = 0; boltM.opacity = 0; lfxJ.flash = 0; struck = false; return; }
      if (!struck) { struck = true; makeBolt(); setTimeout(() => sfx(() => { swell(70, 4.5, 0.45); blip(110, 38, 1.8, 0.1, "sawtooth", 180); }), 900); }
      const tt = k * 2.4, lit = tt < 0.08 || (tt > 0.16 && tt < 0.27) || (tt > 0.36 && tt < 0.42);
      flash.intensity = lit ? 4 : 0; boltM.opacity = lit ? 1 : 0; lfxJ.flash = lit ? 1.1 : 0; lfxJ.flashCol = 0xdfe8ff;
    }, 5);
    return { reveal: "taxi", bg: 0x6a7a7c, fog: [0x8a9a9a, R * 1.2, R * 9], hemi: [0xc8dcd8, 0x2a3a22, 0.7], key: [0xe8f0f0, 1.1, [R * 0.3, R * 1.4, -R * 0.4]], rim: [0x9ad0c0, 0.4, [-R, R * 0.4, R]], grade: { exposure: 1.02, bloom: 0.4, sat: 1.1 }, maxR: R * 1.6, ceil: Hc + R * 0.1, mirror: false, amb: "jungle" };
  };
  function blotchMoss(R, L) { /* moss creeping in at the slab edges: a dark green decal ring */ const c = cv(512), g = c.getContext("2d"); g.clearRect(0, 0, 512, 512); blotch(g, 512, 512, 60, 10, 40, "40,70,30", 0.2, 0.5); for (const [x, z] of [[-R, -L], [R, -L], [-R, L], [R, L]]) decal(c, R * 0.6, L * 0.6, x * 0.85, z * 0.85, rnd() * 3); }

  B.cave = (R, S) => {
    const L = R * 1.3, Hc = Math.max(14, R * 0.55);
    const rockT = tex(rockC("#5f5850"), 4, 3);
    const rockM = std(0xffffff, { map: rockT, bumpMap: rockT, bumpScale: 0.6, roughness: 0.95, side: T.BackSide });
    // irregular cave: a displaced half-ellipsoid shell, open on the -z side to the valley
    const geo = new T.SphereGeometry(1, 64, 32, 0, PI * 2, 0, PI / 2), pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), n = 1 + 0.08 * Math.sin(x * 9 + z * 5) + 0.06 * Math.sin(y * 13 + x * 7) + 0.05 * (rnd() - 0.5) + 0.04 * Math.sin(z * 21); pa.setXYZ(i, x * R * n, y * Hc * 1.15 * n, z * L * n); }
    // cut the mouth: drop vertices in the -z cap beyond the opening
    const idx = []; const src = geo.index.array;
    for (let i = 0; i < src.length; i += 3) { let open = 0; for (let k = 0; k < 3; k++) { const v = src[i + k]; if (pa.getZ(v) < -L * 0.72 && pa.getY(v) < Hc * 0.95 && Math.abs(pa.getX(v)) < R * 0.78) open++; } if (open < 2) idx.push(src[i], src[i + 1], src[i + 2]); }
    geo.setIndex(idx); geo.computeVertexNormals();
    const cave = mesh(geo, rockM, 0, -0.5, 0, null); cave.castShadow = false;
    const floorT = tex(rockC("#5a544c", TS), R / 8, L / 8);
    const fl = plane(R * 2.4, L * 2.4, std(0xffffff, { map: floorT, roughness: 0.9 })); fl.rotation.x = -PI / 2; fl.receiveShadow = true;
    const pad = plane(S * 3, S * 3, std(0xffffff, { map: tex(concrete({ base: "#80807a", joints: 3, stains: 8 }), 2, 2), roughness: 0.45 }), 0, 0.02, 0); pad.rotation.x = -PI / 2; pad.receiveShadow = true;
    for (let i = 0; i < 26; i++) { const r = mesh(new T.DodecahedronGeometry(rr(0.3, 1.6), 0), std(0x5a544c, { roughness: 0.95, flatShading: true, map: rockT }), rr(-R * 0.9, R * 0.9), 0, rr(-L * 0.6, L * 0.85)); if (Math.hypot(r.position.x, r.position.z) < S * 1.4) r.position.x += Math.sign(r.position.x || 1) * S; r.rotation.set(rnd(), rnd(), rnd()); r.scale.y = rr(0.4, 0.9); }
    for (let i = 0; i < 18; i++) { const h = rr(0.8, 3.5), x = rr(-R * 0.7, R * 0.7), z = rr(-L * 0.4, L * 0.8); const st = cyl(0.02, rr(0.15, 0.4), h, std(0x6a6258, { roughness: 0.8 }), x, Hc * 1.05 - h / 2 - Math.abs(x) / R * Hc * 0.4, z, null, 7); st.rotation.x = PI; }
    // the valley through the mouth
    sky(0x4a78b8, 0xd8c8b0, 0x8a98a8, new T.Vector3(-0.3, 0.25, -1), 0xffe0b0, R * 40);
    const valley = plane(R * 80, R * 80, std(0x5a6a4a, { roughness: 1 }), 0, -R * 3, -R * 30); valley.rotation.x = -PI / 2;
    ridges(R * 26, R * 0.5, R * 4, 0x5d6a80, 120, PI * 0.9, -PI * 0.45, -R * 3); ridges(R * 16, -R * 1.5, R * 1.5, 0x4c5a4a, 100, PI * 0.7, -PI * 0.35, -R * 3);
    const cs = tex(cloudSeaC(512), 3, 3); const cl = plane(R * 60, R * 40, new T.MeshBasicMaterial({ map: cs, transparent: true, opacity: 0.85, depthWrite: false, fog: false }), 0, -R * 1.2, -R * 22); cl.rotation.x = -PI / 2;
    anim((dt) => { cs.offset.x += dt * 0.004; });
    const cs2 = tex(cloudSeaC(512), 2, 2); const cl2 = plane(R * 60, R * 40, new T.MeshBasicMaterial({ map: cs2, transparent: true, opacity: 0.6, depthWrite: false, fog: false }), 0, -R * 0.6, -R * 20); cl2.rotation.x = -PI / 2;
    anim((dt) => { cs2.offset.x += dt * 0.007; });
    beam(0, Hc * 0.8, -L * 0.95, L * 1.6, R * 0.5, R * 0.8, 0xffe8c0, 0.05, new T.Vector3(0.2, -0.45, 1));
    // concrete hardstand lip + gantry crane + lamps on stands + string lights
    box(R * 1.5, 0.8, 1.5, std(0x7a7a74, { map: tex(concrete({ base: "#7a7a74" })) }), 0, 0.4, -L * 0.72);
    const crane = grp(0, 0, -S * 0.1, 0), yel = std(0xd8b018, { metalness: 0.4, roughness: 0.5 });
    for (const sx of [-1, 1]) { box(0.3, Hc * 0.75, 0.3, yel, sx * S * 1.75, Hc * 0.375, -S * 1.5, crane); box(0.3, Hc * 0.75, 0.3, yel, sx * S * 1.75, Hc * 0.375, S * 1.5, crane); box(0.4, 0.5, S * 3, yel, sx * S * 1.75, Hc * 0.75, 0, crane); }
    const bridge = box(S * 3.5 + 0.3, 0.7, 0.6, yel, 0, Hc * 0.75 + 0.5, 0, crane); const hook = grp(0, Hc * 0.75, 0, 0, crane); cyl(0.02, 0.02, 3, std(0x222222), 0, -1.5, 0, hook, 4); mesh(new T.TorusGeometry(0.2, 0.05, 6, 12, PI * 1.5), std(0x333333, { metalness: 0.8 }), 0, -3.1, 0, hook);
    anim((dt, t) => { bridge.position.z = Math.sin(t * 0.15) * S * 0.7; hook.position.z = bridge.position.z; });
    for (const [x, z] of [[-R * 0.6, L * 0.3], [R * 0.6, L * 0.2], [-R * 0.55, -L * 0.3], [R * 0.55, -L * 0.35]]) { const s = grp(x, 0, z, Math.atan2(-x, -z)); cyl(0.05, 0.08, 5, std(0x333333, { metalness: 0.6 }), 0, 2.5, 0, s, 8); const head = box(1.2, 0.7, 0.4, std(0x2a2a2a), 0, 5.1, 0, s); plane(1.0, 0.5, basic(0xfff2d0, { toneMapped: false }), 0, 5.1, 0.21, s); beam(0, 5.1, 0.3, 12, 0.4, 3.5, 0xfff2d0, 0.06, new T.Vector3(0, -0.4, 1), s); }
    const bulbs = [];
    for (const sx of [-1, 1]) { const n2 = LITE ? 10 : 22; for (let i = 0; i < n2; i++) { const z = -L * 0.65 + i * (L * 1.5 / n2), y = Hc * 0.55 + Math.sin(i * 0.9) * 0.4, x = sx * R * 0.82; bulbs.push(mesh(new T.SphereGeometry(0.1, 8, 6), glow(0xffc070, 4), x, y, z, null, false)); } }
    anim((dt, t) => { bulbs.forEach((b, i) => { b.material.emissiveIntensity = 3.5 + Math.sin(t * 3 + i) * 0.5; }); });
    genset(R * 0.65, L * 0.55, -0.4); drums(-R * 0.7, L * 0.6, 6); crates(R * 0.55, -L * 0.1, 0.3, LITE ? 3 : 6);
    for (let i = 0; i < 3; i++) { const t2 = cyl(0.8, 0.8, 3.5, std(i ? 0x3e5e2a : 0xb8b8b0, { metalness: 0.5, roughness: 0.4 }), -R * 0.55 + i * 1.8, 0.8, -L * 0.05, null, 20); t2.rotation.z = PI / 2; }
    sign(["DEEP ROCK", "MOUNTAIN STATION"], 5.5, 2, 0, Hc * 0.55, L * 0.95, PI, { bg: "#202418", fg: "#f2c230", fs: 74, w: 1024, h: 384 });
    rain(LITE ? 15 : 45, [-R * 0.6, R * 0.6, 0, Hc - 1, -L * 0.3, L * 0.8], 8, 0xaabbcc, 0.4);
    // birds of prey over the valley
    for (let i = 0; i < 3; i++) { const b = grp(0, 0, 0, 0), wm = std(0x2a2420); const wl = box(1.6, 0.05, 0.4, wm, -0.8, 0, 0, b), wr2 = box(1.6, 0.05, 0.4, wm, 0.8, 0, 0, b); const ph = rnd() * 6, rad = rr(R * 1.5, R * 3); anim((dt, t) => { const a = t * 0.1 + ph; b.position.set(Math.cos(a) * rad, -R * 0.3 + Math.sin(t * 0.3 + ph) * 3, -R * 6 + Math.sin(a) * rad); b.rotation.y = -a; const f = Math.sin(t * 2 + ph) * 0.15; wl.rotation.z = f; wr2.rotation.z = -f; }); }
    if (!LITE) points(240, [-R * 0.8, R * 0.8, 0.5, Hc - 1, -L * 0.8, L * 0.8], { v: [0, 0.03, -0.12], jit: 0.05, size: 0.06, rgb: "255,230,190", op: 0.6, add: true, swirl: 0.05 });
    person({ path: [[-R * 0.5, L * 0.6], [R * 0.4, L * 0.6], [R * 0.4, -L * 0.4], [-R * 0.45, -L * 0.45]], vest: 0xff7a10, suit: 0x3a3a3a, hat: "", helmet: 0xf2c230, speed: 1.0 });
    person({ x: S * 1.0, z: S * 0.3, ry: -2.4, act: "work", vest: 0xd8ff2a, suit: 0x3a3a3a, hat: "", helmet: 0xf2c230 });
    trophies(-R * 0.55, L * 0.7, PI - 0.4, 1);
    // a jet screams past outside the cave mouth
    const hostV = G; let fj = null;
    evt("Fly-by", 22, 40, 4.5, (k) => {
      if (!fj) fj = flyJet(hostV, ["f16", "f15c", "f22"]);
      if (k >= 1) { fj.visible = false; return; }
      if (!fj.visible) sfx(() => { swell(220, 3.8, 0.38); blip(760, 200, 3.2, 0.05, "sawtooth", 900); });
      fj.visible = true; fj.position.set(-R * 5 + R * 10 * k, Hc * 0.05 + Math.sin(k * 3) * 2, -L - R * 2.4); aim(fj, -PI / 2, 0, -0.5);
    }, 8);
    return { reveal: "taxi", bg: 0x2a2a2c, fog: [0x6a6a6c, R * 2, R * 22], hemi: [0xd8c8b0, 0x2a2622, 0.45], key: [0xffe0b8, 1.6, [-R * 0.2, Hc * 1.6, -L * 1.2]], rim: [0xffb060, 0.6, [R, Hc * 0.5, L]], grade: { exposure: 1.0, bloom: 0.6, contrast: 1.1 }, maxR: Math.min(R, L) * 0.85, ceil: Hc * 1.05, mirror: false, amb: "cave" };
  };

  B.flying = (R, S) => {
    const sun = new T.Vector3(-0.4, 0.35, -1).normalize();
    sky(0x1f5fbf, 0xbfdcf5, 0xe8f0f8, sun, 0xfff2d0, 8000);
    // cloud sea far below, two layers drifting back past the jet + passing puffs that sell the speed
    const cs = tex(cloudSeaC(LITE ? 512 : 1024), 6, 6), cs2 = tex(cloudSeaC(512), 4, 4);
    const sea1 = plane(12000, 12000, new T.MeshBasicMaterial({ map: cs, transparent: true, opacity: 0.8, depthWrite: false, fog: true }), 0, -220, 0); sea1.rotation.x = -PI / 2;
    const sea2 = plane(12000, 12000, new T.MeshBasicMaterial({ map: cs2, transparent: true, opacity: 0.6, depthWrite: false, fog: true }), 0, -140, 0); sea2.rotation.x = -PI / 2;
    const floor = plane(14000, 14000, basic(0x9fb4cc, { fog: true }), 0, -260, 0); floor.rotation.x = -PI / 2;
    anim((dt) => { cs.offset.y -= dt * 0.012; cs2.offset.y -= dt * 0.02; });
    const ct = tex(cloudC(256)), puffs = [];
    const puffX = () => (Math.random() < 0.5 ? -1 : 1) * rr(260, 700);   // keep puffs clear of the camera orbit
    for (let i = 0; i < (LITE ? 14 : 36); i++) { const sp = new T.Sprite(new T.SpriteMaterial({ map: ct, transparent: true, opacity: rr(0.35, 0.8), depthWrite: false, fog: true })); const s = rr(40, 140); sp.scale.set(s * 2, s, 1); sp.position.set(puffX(), rr(-120, 80), rr(-1800, 400)); G.add(sp); puffs.push(sp); }
    anim((dt) => { for (const p of puffs) { p.position.z += dt * 240; if (p.position.z > 500) { p.position.z = -1800; p.position.x = puffX(); p.position.y = rr(-120, 80); } } });
    const sunSp = new T.Sprite(new T.SpriteMaterial({ map: tex(softC("255,248,220", 0.15)), blending: T.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false })); sunSp.scale.set(900, 900, 1); sunSp.position.copy(sun).multiplyScalar(6000); G.add(sunSp);
    // speed streaks: faint air lines whipping past
    if (!LITE) points(240, [-S * 4, S * 4, -S * 2, S * 2, -S * 10, S * 4], { v: [0, 0, 160], jit: 4, size: 0.25, rgb: "255,255,255", op: 0.35 });
    // a wingman slides up alongside, holds, then breaks away
    const hostF = G; let wj = null;
    evt("Wingman", 20, 35, 9, (k) => {
      if (!wj) wj = flyJet(hostF, ["f22", "f35a", "f15ex"]);
      if (k >= 1) { wj.visible = false; return; }
      if (!wj.visible) sfx(() => swell(480, 4, 0.22, 1));
      wj.visible = true; let x = S * 1.9, y = S * 0.45, z = S * 1.1, pitch = 0, roll = 0;
      if (k < 0.3) { const u = 1 - k / 0.3; z = 260 * u * u; } else if (k > 0.7) { const u = (k - 0.7) / 0.3; z = -420 * u * u; y += 130 * u * u; x += 90 * u * u; pitch = 0.35 * Math.min(1, u * 4); roll = -1.3 * Math.min(1, u * 3); }
      wj.position.set(x + Math.sin(k * 21) * 0.3, y + Math.sin(k * 13) * 0.4, z); aim(wj, 0, pitch, roll);
    }, 10);
    return { reveal: "drop", bg: 0x5a8fd0, fog: [0x9cc0e6, 2000, 12000], hemi: [0xbcd8ff, 0x8a9aaa, 0.55], key: [0xfff4e0, 1.7, [-R * 0.4, R * 0.5, -R]], rim: [0xbfd8ff, 0.6, [R, -R * 0.2, R]], grade: { exposure: 1.0, bloom: 0.5, sat: 1.05 }, maxR: 400, ceil: 9999, mirror: false, flying: true, amb: "flying", sunDir: sun };
  };

  /* ======================= build / dispose ======================= */
  /** room half-width for a jet of this size, in a few buckets (the room is rebuilt only when the bucket changes) */
  H.roomR = (size) => [40, 56, 80, 110].find((r) => r >= size * 2 + 12) || 150;
  H.lite = () => !!(RJ.isTouch || RJ.settings.quality === "low");
  H.sfx = { blip: (...a) => sfx(() => blip(...a)), swell: (...a) => sfx(() => swell(...a)) };
  H.build = function (id, size) {
    LITE = H.lite(); TS = LITE ? 512 : 1024; EVTS = []; FLY = []; LFX = { k: 1, flash: 0, flashCol: 0xffffff, fog: 1 }; seed = 7 + H.LIST.findIndex((h) => h.id === id) * 101; ANIM = []; beamTex = null; for (const k in softTex) delete softTex[k];
    const S = Math.max(9, size * 0.62);                                // half-size of the jet's parking box
    const R = H.roomR(size); H._holoJet = null;
    G = new T.Group(); G.name = "hangarSet";
    const usePhoto = H.photoOn() && PH[id];
    const fn = (usePhoto && PB[id]) || B[id] || B.airbase; LASTSKY = null;
    let cfg;
    try { cfg = fn(R, S);
      if (usePhoto && PH[id].sky) { if (LASTSKY) LASTSKY.visible = false; cfg.photo = photoDome(id, (cfg.fog && cfg.fog[2]) ? Math.min(9000, Math.max(3000, cfg.fog[2] * 0.6)) : 4000, 0); }
      if (usePhoto && PH[id].env) { const ph = { id, env: true, envGain: id === "flying" ? 0.5 : 0.7, onReady: [] }; H.photoTex(id, (t) => { ph.tex = t; for (const f of ph.onReady) f(t); ph.onReady = []; }); cfg.photo = ph; }
    } catch (e) { console.warn("hangar build", id, e); cfg = { bg: 0x10151c, fog: [0x10151c, 60, 300], hemi: [0xffffff, 0x222222, 0.6], key: [0xffffff, 1.5, [30, 60, 20]], rim: [0x88aaff, 0.6, [-40, 20, -40]], grade: {}, maxR: 80, ceil: 60, amb: "hangar" }; }
    const anims = ANIM, evts = EVTS, lfx = LFX; let t = 0;
    // big glossy floors catch a pin-point light highlight that bloom turns into a white blob: cap their gloss
    G.traverse((o) => { const m = o.material, gp = o.geometry && o.geometry.parameters;
      if (m && m.roughness != null && gp && gp.width && gp.height && gp.width * gp.height > 300 && m.roughness < 0.7) m.roughness = 0.7; });
    cfg.g = G; cfg.id = id; cfg.R = R; cfg.S = S;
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
    if (!set || !set.g) return;
    for (const m of set.fly || []) if (m.parent) m.parent.remove(m);   // fly-by jets share geometry with the game's jets
    set.g.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of ms) { for (const k of ["map", "emissiveMap", "roughnessMap", "bumpMap", "alphaMap", "normalMap"]) if (m[k]) m[k].dispose(); m.dispose(); }
    });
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

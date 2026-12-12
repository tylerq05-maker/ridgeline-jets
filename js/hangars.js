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
  function personOld(o) {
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
      tpl.userData.dims = s.multiplyScalar(k);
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
  function crates(x, z, ry, n) { for (let i = 0; i < n; i++) { const s = rr(0.9, 1.4); crate(x + rr(-1.2, 1.2), z + rr(-1.2, 1.2), (ry || 0) + rr(-0.3, 0.3), s); if (rnd() < 0.5) crate(x + rr(-0.5, 0.5), z + rr(-0.5, 0.5), rr(0, PI), s * 0.8, s * 0.8); } }
  function drum(x, z, col, y) {
    const g = grp(x, y || 0, z, rnd() * PI), m = std(col || pick([0x2c5d9a, 0xb33a24, 0x3e5e2a, 0x2a2a2a]), { metalness: 0.5, roughness: 0.45 });
    cyl(0.3, 0.3, 0.9, m, 0, 0.45, 0, g, 20);
    for (const y2 of [0.3, 0.6]) mesh(new T.TorusGeometry(0.305, 0.015, 6, 24), m, 0, y2, 0, g).rotation.x = PI / 2;
    cyl(0.05, 0.05, 0.03, std(0x999999, { metalness: 0.9 }), 0.15, 0.91, 0, g, 8);
    return kit(g, "barrel");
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
    return kit(g, "palm", { size: h * 1.05, then: (c) => { c.rotation.y = Math.random() * 6; anim((dt, t) => { c.rotation.z = Math.sin(t * 0.8 + ph) * 0.015; }); } });
  }
  function bush(x, z, s, col) {
    const g = grp(x, 0, z, rnd() * 6), m = std(col || pick([0x2f6b2a, 0x3b7f34, 0x285a26]), { roughness: 0.9, flatShading: true });
    for (let i = 0; i < 6; i++) { const b = mesh(new T.IcosahedronGeometry(rr(0.5, 1) * s, 0), m, rr(-0.8, 0.8) * s, rr(0.3, 0.8) * s, rr(-0.8, 0.8) * s, g); b.rotation.set(rnd(), rnd(), rnd()); }
    return kit(g, "plant", { size: s * 2.2 });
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
    // (doors now rest open on the cavern beyond)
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
    const revealFx = (k) => { const o = k < 0.18 ? 0.7 + 0.3 * k / 0.18 : k < 0.78 ? 1 : 1 - 0.3 * (k - 0.78) / 0.22; for (const [d, sx] of doorsB) d.position.x = sx * R * (0.48 + 0.46 * o * o * (3 - 2 * o)); };
    revealFx(1);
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
  function building(x, z, w, d, h, o) {
    o = o || {}; if (!winT) winT = tex(windowsC(o.lit == null ? 0.35 : o.lit));
    const t2 = winT.clone(); t2.needsUpdate = true; t2.repeat.set(Math.max(1, w / 6), Math.max(1, h / 12));
    const g = grp(x, 0, z, o.ry || 0, o.p);
    box(w, h, d, std(0xffffff, { color: o.col || 0x9a9ea4, map: t2, emissiveMap: t2, emissive: 0xffffff, emissiveIntensity: o.glow == null ? 0.35 : o.glow, roughness: 0.7 }), 0, h / 2, 0, g);
    box(w * 1.02, 0.6, d * 1.02, sm(0x4a4e54), 0, h + 0.3, 0, g);
    if (o.roof !== false) { box(w * 0.2, 1.4, d * 0.2, sm(0x8a8e94, { metalness: 0.5 }), w * 0.25, h + 1.2, 0, g); }
    return g;
  }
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
  /** shelter / hangar building seen from outside (arched or box) */
  function shed(x, z, w, d, h, ry, o) {
    o = o || {}; const g = grp(x, 0, z, ry || 0, o.p), m = sm(o.col || 0x7d858c, { metalness: 0.4, roughness: 0.6 });
    if (o.arch) { const v = mesh(new T.CylinderGeometry(w / 2, w / 2, d, 24, 1, false, -PI / 2, PI), m, 0, 0, 0, g); v.rotation.x = PI / 2; v.scale.set(1, h / (w / 2), 1); v.rotation.z = 0; v.rotation.set(PI / 2, 0, 0); v.scale.set(1, 1, h / (w / 2)); }
    else box(w, h, d, m, 0, h / 2, 0, g);
    const door = plane(w * 0.8, h * 0.75, basic(o.lit ? 0xffd8a0 : 0x1a1c20, { toneMapped: !o.lit }), 0, h * 0.37, -d / 2 - 0.05, g); door.rotation.y = PI;
    if (o.lit) beam(0, h * 0.4, -d / 2 - 2, h * 0.9, w * 0.3, w * 0.45, 0xffd8a0, 0.05, V(0, -0.2, -1), g);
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
  /** a glass observation room on the wall (lit, with silhouettes) */
  function obsRoom(x, y, z, w, ry, col, p) {
    const g = grp(x, y, z, ry || 0, p); box(w, 0.4, 4, sm(0x2a2e34, { metalness: 0.6 }), 0, 0, 1.5, g); box(w, 0.4, 4, sm(0x2a2e34, { metalness: 0.6 }), 0, 3.6, 1.5, g);
    const gl = plane(w, 3.2, std(col || 0x9ad8ff, { side: T.DoubleSide, metalness: 0.9, roughness: 0.05, transparent: true, opacity: 0.35, emissive: col || 0x4a90c0, emissiveIntensity: 0.4 }), 0, 1.8, -0.4, g); gl.rotation.y = 0;
    plane(w * 0.95, 3.2, basic(col ? new T.Color(col).multiplyScalar(0.3) : 0x203848), 0, 1.8, 2.8, g).rotation.y = PI;
    for (let i = 0; i < Math.max(1, Math.round(w / 5)); i++) { const pp = rig({ outfit: "stealth", x: -w / 2 + 2 + i * 5 * rr(0.8, 1.1), z: 0.6, ry: PI, p: g }); pp.root.position.y = 0.2; const ph = rnd() * 9; anim((dt, t) => pose(pp, i % 2 ? "type" : "look", t + ph, dt)); }
    return g;
  }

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

  /* ======================= PER-HANGAR DETAIL PASSES ======================= */
  const UP = {};
  UP.airbase = (R, S) => {
    const L = R * 1.2, Hc = Math.max(16, R * 0.62), oz = -L;
    jetCrew(S, "ground", 7, { fuelX: -S * 1.05, hose: [-R * 0.62 + 1.4, -L * 0.45 + 3.8] });
    crane(R * 0.62, L * 0.85, Hc * 0.66, G);
    stairs(R * 0.72, L * 0.3, PI, 4.2); genset(S * 1.05, -S * 0.95, 0.4);
    { const c = new T.CatmullRomCurve3([V(S * 1.05, 0.6, -S * 0.95), V(S * 0.7, 0.05, -S * 0.7), V(S * 0.25, 0.05, -S * 0.35), V(S * 0.12, 1.1, -S * 0.3)]); mesh(new T.TubeGeometry(c, 24, 0.04, 6), sm(0x111111), 0, 0, 0); }
    for (let i = 0; i < 3; i++) obsRoom(-R * 0.5 + i * R * 0.5, Hc * 0.42, L - 4.2, R * 0.3, 0, 0xffd8a0);
    // the airfield beyond the doors
    runway(0, oz - R * 3.2, R * 18, 46, PI / 2);
    for (let i = 0; i < 2; i++) { const tw = plane(R * 18, 22, std(0x34373a, { roughness: 0.9 }), 0, 0.02, oz - R * (1.2 + i * 0.9)); tw.rotation.x = -PI / 2; }
    tower(-R * 0.85, oz - R * 2.3, 26);
    shed(R * 0.85, oz - R * 1.5, 28, 34, 14, 0, { arch: true, lit: true }); shed(-R * 3.4, oz - R * 1.3, 30, 36, 15, 0.1, { arch: true }); shed(R * 3.6, oz - R * 1.5, 30, 36, 15, -0.1, { arch: true, lit: true });
    building(-R * 2.6, oz - R * 4.6, 30, 14, 9, { lit: 0.5 }); building(R * 1.0, oz - R * 4.8, 40, 16, 7, { lit: 0.6 }); building(R * 3.4, oz - R * 4.4, 22, 14, 12);
    radar(R * 0.15, 0, oz - R * 4.2, 2.2, "dish"); fireTruck(-R * 0.3, oz - R * 1.1, 0.5); radar(-R * 4.2, 0, oz - R * 3.9, 2, "bar"); mast(-R * 0.8, oz - R * 4.5, 32); mast(R * 4.5, oz - R * 2.4, 24);
    windsock(R * 2.2, oz - R * 2.5); fireTruck(R * 0.7, oz - R * 1.7, -0.6);
    { const ft = fuelTruck(0, 0, 0); drive(ft, [[-R * 2.6, oz - R * 0.8], [R * 2.8, oz - R * 0.8], [R * 2.8, oz - R * 2.1], [-R * 2.6, oz - R * 2.1]], 7); }
    { const j = jeep(0, 0, 0); drive(j, [[R * 3, oz - R * 1.0], [-R * 3.2, oz - R * 1.0], [-R * 3.2, oz - R * 2.3], [R * 3, oz - R * 2.3]], 10); }
    heli(-R * 2, R * 1.3, oz - R * 5, R * 2.5, 0.08, 0x3a4436);
    if (!LITE) skyTraffic(R * 2.5, R * 10, 2);
    const host = G; let tj = null; const rz = oz - R * 3.2;
    evt("Runway takeoff", 26, 46, 13, (k) => {
      if (!tj) tj = flyJet(host, ["f15ex", "f16", "f22"]);
      if (k >= 1) { tj.visible = false; return; }
      if (!tj.visible) { tj.visible = true; if (RJ.setGear) RJ.setGear(tj, 1); sfx(() => swell(260, 6, 0.22)); }
      const u = k * k, lift = Math.max(0, (k - 0.6) / 0.4), gh = (tj.userData.dims && tj.userData.dims.gearH) || 2;
      tj.position.set(R * 8 - u * R * 18, gh + lift * lift * R * 1.8, rz); aim(tj, PI / 2, lift * 0.3, 0);
      if (lift > 0.3 && RJ.setGear) RJ.setGear(tj, 0);
    }, 5);
  };
  UP.carrier = (R, S) => {
    const W = Math.max(42, R * 1.1), Ld = Math.max(160, R * 4);
    jetCrew(S, "deck", 8, { tops: [0x7a3cc8, 0x2e9a3a, 0x2e9a3a, 0xf2d21c, 0xf0f0f0, 0x7a5030, 0x2e9a3a, 0x2a5ad8], fuelX: S * 1.05, hose: [S * 2.3, S * 1.6] });
    // aviation fuel station (purple) + hose reel
    { const g = grp(S * 2.4, 0, S * 1.6, -0.3); box(1.4, 1.2, 1.0, sm(0x7a3cc8, { roughness: 0.5 }), 0, 0.6, 0, g); mesh(new T.TorusGeometry(0.4, 0.12, 8, 16), sm(0x111111), 0, 0.8, 0.55, g); sign(["JP-5"], 0.8, 0.4, 0, 1.0, 0.51, 0, { bg: "#7a3cc8", fg: "#fff", fs: 120 }, g); }
    // tie-down points across the deck
    { const L = []; for (let x = -W * 0.9; x < W * 0.9; x += 4.5) for (let z = -Ld * 0.72; z < Ld * 0.22; z += 4.5) if (Math.abs(x) > S * 0.9 || Math.abs(z) > S * 1.2) L.push([x + ((z / 4.5) % 2) * 2.25, 0.02, z, 1]);
      inst(new T.CylinderGeometry(0.18, 0.2, 0.04, 8), sm(0x8a8f96, { metalness: 0.8, roughness: 0.4 }), L); }
    // arresting wires on the angled deck (aft), with sheave supports
    for (let i = 0; i < 4; i++) { const z = Ld * 0.06 + i * 9, g = grp(-W * 0.15, 0, z, -0.16); const c = cyl(0.05, 0.05, W * 1.2, sm(0x2a2a2a, { metalness: 0.6 }), 0, 0.12, 0, g, 6); c.rotation.z = PI / 2; for (const sx of [-1, 1]) box(0.6, 0.3, 0.8, sm(0xd8d8d8), sx * W * 0.6, 0.15, 0, g); }
    // parking numbers & foul lines
    for (let i = 0; i < 6; i++) decal(signC([String(100 + i * 3)], { bg: "rgba(0,0,0,0)", fg: "#f2c230", fs: 150, w: 256, h: 128 }), 3.2, 1.6, W * 0.8, -Ld * 0.62 + i * 14, -PI / 2);
    for (let z = -Ld * 0.7; z < Ld * 0.2; z += 3) box(0.25, 0.02, 1.4, sm(0xf2c230, { polygonOffset: true, polygonOffsetFactor: -2 }), -W * 0.55, 0.02, z);
    // deck-edge elevator: hazard border + hydraulic rams below the lip
    { const ex = W * 0.92, ez = -Ld * 0.28; const hz = std(0xffffff, { map: tex(stripesC(), 8, 1), roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
      for (const [w, d, x, z] of [[18, 0.6, 0, -9], [18, 0.6, 0, 9], [0.6, 18, -9, 0]]) { const p = plane(w, d, hz, ex + x, 0.03, ez + z); p.rotation.x = -PI / 2; }
      for (const zz of [-6, 6]) { cyl(0.5, 0.5, 10, sm(0xb8bcc2, { metalness: 0.9, roughness: 0.2 }), ex + 9.5, -6, ez + zz, null, 12); cyl(0.8, 0.8, 4, sm(0x4a4e54, { metalness: 0.7 }), ex + 9.5, -13, ez + zz, null, 12); } }
    // parked jets with wings folded, chocks and chains
    const host = G;
    for (const [x, z, ry] of [[-W * 0.68, -Ld * 0.42, 0.7], [-W * 0.6, -Ld * 0.55, 0.7], [W * 0.62, -Ld * 0.5, -0.7]].slice(0, LITE ? 1 : 3)) {
      const j = flyJet(host, ["fa18e", "fa18f", "f35c", "f14"]); j.visible = true; if (RJ.setGear) RJ.setGear(j, 1);
      (j.userData.flames || []).forEach((f) => { f.flame.visible = false; f.glow.material.opacity = 0.15; if (f.halo) f.halo.visible = false; });
      j.position.set(x, (j.userData.dims && j.userData.dims.gearH) || 2, z); j.rotation.set(0, ry, 0);
      for (const s of [-1, 1]) box(0.25, 0.2, 0.5, sm(0xf2c230), x + s * 1.5, 0.1, z + 1);
    }
    // more support kit on deck
    fireTruck(W * 0.55, Ld * 0.12, -0.4); { const t = tug(0, 0, 0, 0xd8d8d0); drive(t, [[W * 0.4, Ld * 0.15], [W * 0.4, -Ld * 0.6], [W * 0.15, -Ld * 0.6], [W * 0.15, Ld * 0.15]], 3.5); }
    genset(-S * 1.4, -S * 0.9, 0.3, 0xd8d8d0); toolCart(S * 1.6, -S * 1.2, -0.5); stairs(-S * 1.25, S * 0.2, PI / 2, 3.4);
    for (let i = 0; i < (LITE ? 0 : 4); i++) worker({ outfit: "deck", top: [0xc8281e, 0x2e9a3a, 0xf0f0f0, 0x2a5ad8][i], jobs: [{ x: -W * 0.6 + i * 3, z: -Ld * 0.45 + i * 5, pose: ["kneel", "inspect", "talk", "idle"][i], dur: [6, 10], look: [-W * 0.65, -Ld * 0.47] }, { x: -W * 0.5 + i * 2, z: -Ld * 0.3, pose: "idle", dur: [3, 5], look: [0, 0] }], carry: i === 3 });
    // deck edge lights, more escorts, a helicopter on plane guard, traffic overhead
    { const n = LITE ? 30 : 80, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { pos[i * 3] = (i % 2 ? 1 : -1) * W * 0.99; pos[i * 3 + 1] = 0.3; pos[i * 3 + 2] = -Ld * 0.74 + (i >> 1) * (Ld * 0.98 / (n / 2)); }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(pos, 3)); const pm = new T.Points(geo, new T.PointsMaterial({ size: 1.1, color: 0xffe0a0, map: softTex["255,255,255"] || (softTex["255,255,255"] = tex(softC("255,255,255"))), transparent: true, blending: T.AdditiveBlending, depthWrite: false })); G.add(pm); }
    for (const [x, z, l, ry] of [[-2600, -1500, 160, 0.3], [2100, -5200, 140, -0.2], [-4200, -6200, 190, 0.5]]) ship(x, z, l, ry, 0x4e5660);
    heli(W * 4, 55, -Ld * 0.2, 260, 0.1, 0x6a7078);
    searchlight(-W * 0.78 + 0.8, 30, -Ld * 0.16, 0xfff0d0, -0.4, 0.5, -0.25, 260);
    if (!LITE) skyTraffic(420, 2400, 3);
    // wake + foam along the hull
    if (!LITE) points(240, [-W * 1.2, W * 1.2, -17.8, -17.4, Ld * 0.25, Ld * 1.6], { v: [0, 0, 6], jit: 1.5, jy: 0, size: 2.2, rgb: "255,255,255", op: 0.45 });
  };
  UP.scifi = (R, S) => {
    const L = R * 1.15, Hc = Math.max(16, R * 0.55);
    // holographic ring stack round the platform, spinning both ways
    for (let i = 0; i < 4; i++) ring(0, 0.3 + i * Hc * 0.13, 0, S * (1.25 + i * 0.08), i % 2 ? 0xff3ce0 : 0x3cf0ff, 0.35 - i * 0.05, (i - 1.5) * 0.04, (i % 2 ? -1 : 1) * (0.2 + i * 0.1));
    // elevated walkways round the hall + glass observation decks
    const cw = Hc * 0.52, rx = R * 0.86, rz = L * 0.86;
    catwalk(-rx, -rz, rx, -rz, cw, G); catwalk(-rx, -rz, -rx, rz, cw, G); catwalk(rx, -rz, rx, rz * 0.4, cw, G);
    obsRoom(-R * 0.45, cw + 0.2, -L + 4.2, R * 0.5, PI, 0x3cf0ff); obsRoom(-R + 4.2, cw + 0.2, -L * 0.2, L * 0.6, -PI / 2, 0xff3ce0);
    // floating screens with live charts
    for (let i = 0; i < 5; i++) { const a = -PI * 0.75 + i * 0.33; screen(Math.sin(a) * S * 1.9, S * 0.55 + (i % 2) * 1.6, -Math.cos(a) * S * 1.9, a + PI, 3.2, 2, i % 2); }
    // repair station: robot arms + welding sparks behind the tail, inspection drones round the jet
    robotArm(-S * 0.8, S * 1.15, PI * 0.8, 0xdfe6ee); robotArm(S * 0.8, S * 1.15, -PI * 0.8, 0xdfe6ee); sparks(-S * 0.3, 2.2, S * 1.05);
    for (let i = 0; i < (LITE ? 2 : 4); i++) drone(0, S * 0.4 + i * 1.2, 0, S * (0.9 + i * 0.15), (i % 2 ? -1 : 1) * 0.35, i % 2 ? 0xff3ce0 : 0x3cf0ff);
    // light columns at the corners, a mechanical ring in the ceiling
    for (const [x, z] of [[-rx, -rz], [rx, -rz], [-rx, rz], [rx, rz]]) { cyl(0.6, 0.6, Hc, sm(0x1a2030, { metalness: 0.9, roughness: 0.25 }), x, Hc / 2, z, null, 12); box(0.12, Hc * 0.9, 0.12, glow(0x3cf0ff, 2.5), x + 0.55, Hc / 2, z); }
    { const cr = grp(0, Hc - 1.2, 0, 0); const r1 = mesh(new T.TorusGeometry(S * 1.1, 0.35, 8, 48), sm(0x2a3042, { metalness: 0.9, roughness: 0.25 }), 0, 0, 0, cr); r1.rotation.x = PI / 2; for (let i = 0; i < 8; i++) { const a = i * PI / 4; box(0.6, 1.4, 0.6, glow(i % 2 ? 0xff3ce0 : 0x3cf0ff, 1.5), Math.sin(a) * S * 1.1, -0.8, Math.cos(a) * S * 1.1, cr); } anim((dt) => { cr.rotation.y += dt * 0.1; }); }
    jetCrew(S, "scifi", 5);
  };
  UP.stealth = (R, S) => {
    const L = R * 1.2, Hc = Math.max(18, R * 0.55);
    catwalk(-R * 0.8, -L * 0.5, R * 0.8, -L * 0.5, Hc * 0.62, G, Hc * 0.38); catwalk(-R * 0.8, L * 0.45, R * 0.8, L * 0.45, Hc * 0.62, G, Hc * 0.38);
    catwalk(-R * 0.88, -L * 0.85, -R * 0.88, L * 0.85, Hc * 0.62, G);
    obsRoom(R * 0.2, Hc * 0.6, -L + 4.2, R * 0.8, PI, 0x6ab8ff); obsRoom(-R + 4.2, Hc * 0.3, -L * 0.3, L * 0.5, -PI / 2, 0xff4030);
    // signature: a scanning gantry that sweeps the jet, red laser sheet + diagnostic holograms
    const gy = grp(0, 0, -S * 1.4, 0), gm = sm(0x181b20, { metalness: 0.85, roughness: 0.3 }), gw = S * 1.15;
    for (const sx of [-1, 1]) { box(0.7, Hc * 0.55, 0.9, gm, sx * gw, Hc * 0.275, 0, gy); box(0.08, Hc * 0.5, 0.08, glow(0x3cf0ff, 2), sx * (gw - 0.4), Hc * 0.27, 0.46, gy); }
    box(gw * 2 + 0.7, 0.9, 1.2, gm, 0, Hc * 0.55, 0, gy); box(gw * 2, 0.1, 0.1, glow(0xff2a20, 3), 0, Hc * 0.55 - 0.5, 0.2, gy);
    const sheet = plane(gw * 2, Hc * 0.53, basic(0xff3020, { transparent: true, opacity: 0.12, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, toneMapped: false }), 0, Hc * 0.27, 0.1, gy);
    const lz = grp(0, Hc * 0.55 - 0.6, 0, 0, gy); for (let i = 0; i < 5; i++) beam((i - 2) * gw * 0.4, 0, 0, Hc * 0.55, 0.05, 0.6, 0x3cf0ff, 0.08, null, lz);
    let gt = 0; anim((dt) => { gt += dt; const c = gt % 18, u = c < 12 ? c / 12 : 1 - (c - 12) / 6; gy.position.z = -S * 1.4 + S * 2.8 * (u * u * (3 - 2 * u)); sheet.material.opacity = c < 12 ? 0.12 + Math.sin(gt * 9) * 0.03 : 0.04; });
    holo(["SCAN  73%", "RCS  -42 dBsm", "COATING  OK", "IR SIG  LOW"], 4.5, 2.6, -S * 1.35, S * 0.7, S * 0.3, PI / 2 - 0.3, 0x3cf0ff);
    robotArm(-S * 1.0, -S * 0.3, PI / 2, 0x1d2228); robotArm(S * 1.0, S * 0.5, -PI / 2, 0x1d2228);
    for (let i = 0; i < (LITE ? 1 : 3); i++) drone(0, Hc * 0.35 + i * 1.5, 0, S * (1.2 + i * 0.3), (i % 2 ? -1 : 1) * 0.25, 0xff3020);
    // security: cameras + a blast door that opens now and then
    for (const [x, z, ry] of [[-R + 0.4, -L + 0.4, 0.8], [R - 0.4, -L + 0.4, -0.8], [R - 0.4, L - 0.4, -2.4]]) { const c = grp(x, Hc * 0.8, z, ry); box(0.4, 0.35, 0.8, sm(0xd8d8d8), 0, 0, 0.3, c); mesh(gG("redl", () => new T.SphereGeometry(0.25, 8, 6)), glow(0xff2010, 4), 0, 0, 0.72, c, false).scale.setScalar(0.25); const ph = rnd() * 6; anim((dt, t) => { c.rotation.y = ry + Math.sin(t * 0.3 + ph) * 0.5; }); }
    { const dg = grp(R - 0.3, 0, L * 0.2, -PI / 2), dm = sm(0x22262c, { metalness: 0.8, roughness: 0.4 }); plane(10, 9, basic(0x6ab8ff, { toneMapped: false }), 0, 4.5, -0.6, dg).rotation.y = PI; const d1 = box(5, 9, 0.5, dm, -2.5, 4.5, 0, dg), d2 = box(5, 9, 0.5, dm, 2.5, 4.5, 0, dg); box(10.4, 0.3, 0.6, glow(0xff2010, 3), 0, 9.2, 0, dg);
      let dt0 = 0; anim((dt) => { dt0 += dt; const c = dt0 % 24, o = c < 2 ? c / 2 : c < 8 ? 1 : c < 10 ? 1 - (c - 8) / 2 : 0; d1.position.x = -2.5 - o * 4.8; d2.position.x = 2.5 + o * 4.8; }); }
    jetCrew(S, "stealth", 5);
  };
  UP.bunker = (R, S, cfg) => {
    const L = R * 1.25, Hc = Math.max(12, R * 0.5), cz = -L - R * 2.3, CR = R * 2.4, CH = R * 1.5;
    cfg.fog = [0x1a120c, R * 1.2, R * 9];
    for (const [x, z, c] of [[0, cz - CR * 0.3, 0xffc080], [-CR * 0.5, cz, 0x80c8ff], [CR * 0.5, cz + CR * 0.2, 0xffb060]]) { const l = new T.PointLight(c, 3, CR * 1.6, 1.3); l.position.set(x, CH * 0.6, z); G.add(l); }
    // the cavern beyond the (now open) blast doors: a huge rock dome
    { const geo = new T.SphereGeometry(1, LITE ? 32 : 56, LITE ? 16 : 28, 0, PI * 2, 0, PI / 2), pa = geo.attributes.position;
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), n = 1 + 0.1 * Math.sin(x * 7 + z * 4) + 0.07 * Math.sin(y * 11 + x * 5) + 0.05 * Math.sin(z * 17 - y * 9); pa.setXYZ(i, x * n, y * n, z * n); }
      geo.computeVertexNormals(); const rt = tex(rockC("#4a4440"), 6, 3); const dome = mesh(geo, std(0xffffff, { map: rt, bumpMap: rt, bumpScale: 0.8, roughness: 0.95, side: T.BackSide }), 0, -2, cz, null, false); dome.scale.set(CR, CH, CR * 1.1); }
    { const f = plane(CR * 2.2, CR * 2.3, std(0xffffff, { map: tex(concrete({ base: "#4e4c48", joints: 6, stains: 20 }), 12, 12), roughness: 0.6 }), 0, -0.02, cz); f.rotation.x = -PI / 2; f.receiveShadow = true; }
    // tunnel between the vault and the cavern: floor strip lights
    for (let i = 0; i < 16; i++) box(0.5, 0.05, 1.8, glow(i % 2 ? 0x3cc8ff : 0xffb040, 2.5), (i % 2 ? 1 : -1) * R * 0.35, 0.03, -L - 2 - i * R * 0.25);
    // multi-level city along the cavern walls: stacked blocks with lit windows, bridges between them
    for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { const z = cz - CR * 0.55 + k * CR * 0.42, x = sx * CR * (0.62 - (k % 2) * 0.06); for (let lv = 0; lv < 3; lv++) building(x, z, 22, 18, 10, { lit: 0.55, glow: 0.5, roof: false, col: 0x5a5e64, ry: sx < 0 ? PI / 2 : -PI / 2 }).position.y = lv * 11.5; }
    for (let lv = 1; lv < 3; lv++) for (let k = 0; k < 3; k++) catwalk(-CR * 0.62, cz - CR * 0.35 + k * CR * 0.42, CR * 0.62, cz - CR * 0.35 + k * CR * 0.42, lv * 11.5, G);
    // giant steel supports
    for (const [x, z] of [[-CR * 0.4, cz - CR * 0.5], [CR * 0.4, cz - CR * 0.5], [-CR * 0.4, cz + CR * 0.2], [CR * 0.4, cz + CR * 0.2]]) { const h = CH * 0.95; box(2.4, h, 2.4, sm(0x3a3e44, { metalness: 0.7, roughness: 0.5 }), x, h / 2, z); box(2.6, 1.2, 2.6, sm(0xe0b21c), x, 1.2, z); }
    // signature: a multi-level aircraft elevator carrying a jet between the cavern floor and the upper hangar deck
    const ex = 0, ez = cz - CR * 0.25, upY = CH * 0.42, pw = 30;
    box(pw + 14, 1.6, pw * 0.7, sm(0x4a4e54, { metalness: 0.5 }), ex, upY - 0.8, ez - pw * 0.85); // upper deck
    { const tm = plane(pw, upY * 0.55, basic(0xffd8a0, { toneMapped: false }), ex, upY + upY * 0.27, ez - pw * 1.15); }
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { box(1.4, upY + 4, 1.4, sm(0x2e3238, { metalness: 0.8 }), ex + sx * (pw / 2 + 1.2), (upY + 4) / 2, ez + sz * (pw * 0.35 + 1)); beacon(ex + sx * (pw / 2 + 1.2), upY + 4.4, ez + sz * (pw * 0.35 + 1), null, 0xffa020); }
    const plat = grp(ex, 0, ez, 0); box(pw, 1.0, pw * 0.7, std(0xffffff, { map: tex(panels({ base: "#5a5e62", px: 4, py: 3 }), 2, 2), metalness: 0.5, roughness: 0.5 }), 0, 0.5, 0, plat);
    box(pw, 0.12, 0.5, std(0xffffff, { map: tex(stripesC(), 8, 1) }), 0, 1.06, pw * 0.35, plat); box(pw, 0.12, 0.5, std(0xffffff, { map: tex(stripesC(), 8, 1) }), 0, 1.06, -pw * 0.35, plat);
    const rams = []; for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = cyl(0.6, 0.6, 1, sm(0xc8ccd2, { metalness: 0.95, roughness: 0.15 }), ex + sx * pw * 0.3, 0, ez + sz * pw * 0.2, null, 12); rams.push(r); }
    const host = G; let lj = null;
    anim((dt, t) => { const c = (t + 4) % 36, u = c < 6 ? 0 : c < 14 ? (c - 6) / 8 : c < 22 ? 1 : c < 30 ? 1 - (c - 22) / 8 : 0, e = u * u * (3 - 2 * u); plat.position.y = e * upY; for (const r of rams) { r.scale.y = Math.max(0.1, e * upY); r.position.y = r.scale.y / 2; }
      if (!lj) { lj = flyJet(host, ["f35a", "f15ex", "f16"]); lj.visible = true; if (RJ.setGear) RJ.setGear(lj, 1); (lj.userData.flames || []).forEach((f) => { f.flame.visible = false; f.glow.material.opacity = 0.12; if (f.halo) f.halo.visible = false; }); lj.rotation.y = PI * 0.15; }
      lj.position.set(ex, plat.position.y + 1 + ((lj.userData.dims && lj.userData.dims.gearH) || 2), ez); });
    crane(CR * 0.5, CR * 0.6, CH * 0.62, grp(0, 0, cz, 0));
    sparks(-CR * 0.55, 11.5 + 1, cz - CR * 0.2); sparks(CR * 0.5, 2, cz + CR * 0.3); sparks(-CR * 0.3, 1.5, cz - CR * 0.6);
    if (!LITE) { points(60, [-CR * 0.7, CR * 0.7, 0, 6, cz - CR * 0.7, cz + CR * 0.5], { v: [0, 0.8, 0], jit: 0.3, size: 5, rgb: "200,200,200", op: 0.08 }); points(200, [-CR * 0.8, CR * 0.8, 1, CH * 0.8, cz - CR, cz + CR * 0.5], { v: [0.05, 0.02, 0], jit: 0.05, size: 0.15, rgb: "255,220,170", op: 0.4, add: true }); }
    for (let i = 0; i < 6; i++) highBay((i % 3 - 1) * CR * 0.45, CH * 0.75, cz - CR * 0.5 + (i >> 1) * CR * 0.5, 0xffc080, CH * 0.75, 0.035);
    { const v = tug(0, 0, 0, 0xe0b21c); drive(v, [[-CR * 0.4, cz + CR * 0.4], [CR * 0.4, cz + CR * 0.4], [CR * 0.4, cz - CR * 0.6], [-CR * 0.4, cz - CR * 0.6]], 4); }
    { const v = jeep(0, 0, 0, 0x30343a); drive(v, [[CR * 0.3, cz], [-CR * 0.5, cz], [-CR * 0.5, cz + CR * 0.5], [CR * 0.3, cz + CR * 0.5]], 6); }
    for (let i = 0; i < (LITE ? 3 : 6); i++) worker({ outfit: "under", jobs: [{ x: rr(-CR * 0.5, CR * 0.5), z: cz + rr(-CR * 0.6, CR * 0.4), pose: pick(["panel", "inspect", "talk", "kneel"]), dur: [5, 9] }, { x: rr(-CR * 0.5, CR * 0.5), z: cz + rr(-CR * 0.6, CR * 0.4), pose: "idle", dur: [2, 4] }] });
    jetCrew(S, "under", 6);
  };
  UP.desert = (R, S, cfg) => {
    const oz = -R * 1.2; cfg.grade = Object.assign({}, cfg.grade, { exposure: ((cfg.grade || {}).exposure || 1.05) * 0.82 });
    jetCrew(S, "desert", 6, { hose: [S * 2.0, S * 0.4] }); fuelTruck(S * 2.6, S * 0.6, PI * 0.5);
    terrain(R * 7, R * 14, -PI * 0.7, PI * 1.4, R * 1.6, { low: 0xb8865a, mid: 0xc89464, snow: 0xc89464, snowLine: 9, peaks: true, pow: 2.4 });
    runway(0, oz - R * 3.4, R * 20, 46, PI / 2, { lightCol: 0xffe8c0 });
    tower(-R * 0.7, oz - R * 1.7, 24);
    for (let i = 0; i < 4; i++) shed(-R * 3.6 + i * R * 2.2, oz - R * 5.2, 26, 30, 11, 0, { arch: true, col: 0xb8a888, lit: i % 2 === 0 });
    tanks(R * 0.9, oz - R * 1.5, 6, 5, 9); building(-R * 0.4, oz - R * 1.5, 26, 12, 6, { col: 0xc8b898, lit: 0.2 }); building(R * 4, oz - R * 3.6, 18, 14, 9, { col: 0xc8b898 });
    radar(-R * 3.4, 0, oz - R * 2.8, 2.4, "dish"); radar(R * 1.2, 0, oz - R * 6, 2, "bar"); mast(-R * 2.6, oz - R * 1.4, 30);
    { const t = fuelTruck(0, 0, 0, 0xc8b898); drive(t, [[R * 3, oz - R * 0.9], [-R * 3, oz - R * 0.9], [-R * 3, oz - R * 2.4], [R * 3, oz - R * 2.4]], 8); }
    { const j = jeep(0, 0, 0, 0xb8a070); drive(j, [[-R * 4, oz - R * 4.2], [R * 4, oz - R * 4.2]], 12); }
    heli(R * 2, R * 1.1, oz - R * 4, R * 3, -0.07, 0xa89a72); if (!LITE) skyTraffic(R * 3, R * 11, 2);
    // dust blowing across the flight line + heat shimmer glints low over the sand
    if (!LITE) { points(160, [-R * 4, R * 4, 0.2, 2.5, oz - R * 4, R], { v: [3.5, 0.1, 0], jit: 0.8, size: 3.5, rgb: "214,186,140", op: 0.09 }); points(90, [-R * 5, R * 5, 0.5, 1.5, oz - R * 6, oz - R * 0.5], { v: [0.2, 0, 0], jit: 0.2, size: 6, rgb: "255,240,220", op: 0.05, add: true }); }
    const host = G; let tj = null; const rz = oz - R * 3.4;
    evt("Runway takeoff", 24, 42, 13, (k) => { if (!tj) tj = flyJet(host, ["f15ex", "f16", "a10"]); if (k >= 1) { tj.visible = false; return; }
      if (!tj.visible) { tj.visible = true; if (RJ.setGear) RJ.setGear(tj, 1); sfx(() => swell(260, 6, 0.2)); }
      const u = k * k, lift = Math.max(0, (k - 0.6) / 0.4), gh = (tj.userData.dims && tj.userData.dims.gearH) || 2; tj.position.set(-R * 9 + u * R * 20, gh + lift * lift * R * 1.8, rz); aim(tj, -PI / 2, lift * 0.3, 0); if (lift > 0.3 && RJ.setGear) RJ.setGear(tj, 0); }, 8);
  };
  UP.arctic = (R, S, cfg) => { cfg.grade = Object.assign({}, cfg.grade, { exposure: ((cfg.grade || {}).exposure || 1.05) * 0.85 });
    const L = R * 1.15, Hc = Math.max(15, R * 0.5), oz = -L;
    jetCrew(S, "arctic", 6, { hose: [-S * 1.7, -S * 0.5], fuelX: -S * 1.05 });
    worker({ outfit: "arctic", jobs: [{ x: -R * 0.4, z: oz + 3, pose: "shovel", dur: [8, 14], face: PI }, { x: R * 0.35, z: oz + 4, pose: "shovel", dur: [8, 12], face: PI }] });
    catwalk(-R * 0.9, -L * 0.8, -R * 0.9, L * 0.8, Hc * 0.58, G); obsRoom(R * 0.3, Hc * 0.55, L - 4.2, R * 0.6, 0, 0xffd8a0);
    // outside: snowfield, frozen lake, glacier mountains, snow-laden pines, radar domes, a lit base
    { const sf = plane(R * 40, R * 30, std(0xeef3f8, { roughness: 0.75 }), 0, -0.06, oz - R * 15); sf.rotation.x = -PI / 2; }
    { const lk = plane(R * 4, R * 2.4, std(0x9ab4c8, { roughness: 0.05, metalness: 0.6 }), R * 2.6, 0.02, oz - R * 3.4); lk.rotation.x = -PI / 2; }
    terrain(R * 5.5, R * 12, -PI * 0.65, PI * 1.3, R * 2.4, { low: 0x8a96a2, mid: 0x6a7480, snow: 0xf4f8fc, snowLine: 0.25, peaks: true });
    pines(scatter(LITE ? 60 : 180, R * 2.5, R * 5.5, -PI * 0.6, PI * 1.2, (x, z) => [x, 0, z + oz, rr(1.2, 2.6), rnd() * 6]), 0x2a4636, true);
    for (const [x, z, r] of [[-R * 2.2, oz - R * 2.6, 9], [-R * 3.2, oz - R * 1.8, 7]]) { mesh(new T.SphereGeometry(r, 24, 12, 0, PI * 2, 0, PI / 2), sm(0xf4f6f8, { roughness: 0.5 }), x, 2.5, z); cyl(r, r, 2.5, sm(0xb8bcc2), x, 1.25, z, null, 24); }
    for (let i = 0; i < 4; i++) building(-R * 1.2 + i * R * 0.9, oz - R * 1.6 - (i % 2) * R * 0.5, 16, 12, 7 + (i % 2) * 4, { col: 0x8a96a4, lit: 0.6, glow: 0.7 });
    shed(R * 1.2, oz - R * 1.5, 30, 30, 14, -0.2, { col: 0xb8c4d0, lit: true });
    mast(-R * 0.5, oz - R * 2.6, 34); radar(R * 0.2, 0, oz - R * 2.9, 2, "bar");
    for (const [x, a] of [[-R * 1.6, 0.4], [R * 0.6, -0.3]]) searchlight(x, 6, oz - R * 1.2, 0xe8f4ff, a, 0.7, 0.45, R * 4);
    { const sc = snowcat(0, 0, 0); drive(sc, [[R * 2.5, oz - R * 0.9], [-R * 2.5, oz - R * 0.9], [-R * 2.5, oz - R * 2.2], [R * 2.5, oz - R * 2.2]], 4); }
    { const t = fuelTruck(-S * 2.3, -S * 0.6, 0.2, 0x8a2a1a); }
    heli(-R * 1.5, R * 1.0, oz - R * 5, R * 2.2, 0.09, 0xd8401a); if (!LITE) skyTraffic(R * 2.8, R * 9, 1);
    if (!LITE) points(900, [-R * 5, R * 5, 0, R * 1.5, oz - R * 6, oz + 2], { v: [3, -2.2, 1], jit: 1.2, size: 0.35, rgb: "255,255,255", op: 0.7 });
  };
  UP.jungle = (R, S, cfg) => { cfg.grade = Object.assign({}, cfg.grade, { exposure: ((cfg.grade || {}).exposure || 1.05) * 0.85 });
    const L = R * 1.1, oz = -L;
    jetCrew(S, "jungle", 6);
    // a cliff with a big waterfall feeding a river that runs out to the sea, with spray
    terrain(R * 3.2, R * 7, -PI * 0.55, PI * 0.5, R * 1.7, { low: 0x3a4a30, mid: 0x4a5a3a, snow: 0x2e5a2a, snowLine: 0.55, peaks: true });
    waterfall(-R * 3.4, 0, oz - R * 1.6, R * 0.9, R * 1.6, 0.6);
    river(-R * 2.4, oz - R * 1.0, R * 0.5, R * 3, 1.1);
    // three layers of vegetation: understorey, mid palms (builder), giant canopy trees
    { const tr = new T.CylinderGeometry(0.6, 1.0, 1, 6); tr.translate(0, 0.5, 0); const cr = new T.IcosahedronGeometry(1, 1);
      const list = scatter(LITE ? 30 : 90, R * 1.6, R * 6, -PI * 0.95, PI * 1.9, (x, z) => [x, 0, z, rr(0.8, 1.4), rnd() * 6]).filter((e) => Math.abs(e[0]) > R * 1.3 || e[2] < -L * 1.3);
      inst(tr, sm(0x4a3a2a, { roughness: 1 }), list.map((e) => [e[0], 0, e[2], e[3] * 1.2, 0, e[3] * 22]));
      inst(cr, sm(0x2a5a26, { roughness: 0.9, flatShading: true }), list.map((e) => [e[0], e[3] * 22, e[2], e[3] * 8, e[4], e[3] * 4.5]));
      inst(cr, sm(0x3a6e2c, { roughness: 0.9, flatShading: true }), list.map((e) => [e[0] + 3, e[3] * 19, e[2] - 2, e[3] * 6, e[4], e[3] * 3.5]));
      const fern = new T.ConeGeometry(1, 1, 5); fern.translate(0, 0.5, 0);
      inst(fern, sm(0x2e6a2a, { roughness: 0.9, flatShading: true }), scatter(LITE ? 60 : 240, R * 1.25, R * 4.5, -PI, PI * 2, (x, z) => [x, 0, z, rr(0.8, 1.8), rnd() * 6, rr(0.6, 1.4)]).filter((e) => Math.abs(e[0]) > R * 1.15 || e[2] < -L * 1.15)); }
    // the installation: radar on stilts, observation platform, fuel tanks, comms
    { const p = grp(R * 2.0, 0, oz - R * 1.2, 0); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cyl(0.3, 0.4, 14, sm(0x5a5248), a * 3, 7, b * 3, p, 6); box(8, 0.5, 8, sm(0x6a5a40), 0, 14, 0, p); box(7, 3, 7, sm(0x5d6a3c), 0, 15.8, 0, p); radar(0, 17.4, 0, 1.4, "dish", p); }
    tanks(-R * 1.8, L * 0.2, 3, 3.5, 6, 0x5d6a3c); mast(R * 2.6, oz - R * 2.4, 30); building(R * 1.4, L * 0.9, 18, 10, 6, { col: 0x6a7448, lit: 0.4 });
    searchlight(R * 1.6, 10, oz - R * 0.6, 0xdfe8ff, -0.6, 0.8, 0.3, R * 3);
    for (let i = 0; i < (LITE ? 1 : 3); i++) drone(rr(-R, R), R * 0.9 + i * 6, oz - R * rr(1, 2.5), R * rr(0.8, 1.6), (i % 2 ? -1 : 1) * 0.15, 0x7fff8a);
    heli(R * 3, R * 1.0, oz - R * 3, R * 2.8, -0.08, 0x4e5a34);
    { const j = jeep(0, 0, 0); drive(j, [[R * 1.3, L * 0.8], [R * 1.3, -L * 0.9], [-R * 1.3, -L * 0.9], [-R * 1.3, L * 0.8]], 6); }
    if (!LITE) { points(120, [-R * 3, R * 3, 2, R * 0.8, oz - R * 3, L], { v: [0.1, 0.05, 0], jit: 0.08, size: 0.12, rgb: "255,250,200", op: 0.6, add: true }); points(40, [-R * 5, R * 5, 2, 14, oz - R * 5, oz - R], { v: [0.4, 0, 0], jit: 0.1, size: 40, rgb: "230,240,235", op: 0.05 }); }
  };
  UP.cave = (R, S, cfg) => { cfg.grade = Object.assign({}, cfg.grade, { exposure: ((cfg.grade || {}).exposure || 1.05) * 0.85 });
    const L = R * 1.3, Hc = Math.max(14, R * 0.55), mz = -L * 0.75;
    jetCrew(S, "alpine", 6);
    // signature: two colossal blast doors folded back either side of the mouth, with lit control windows in the rock
    for (const sx of [-1, 1]) { const d = grp(sx * R * 0.95, 0, mz - 1, sx * 0.35), dm = std(0xffffff, { map: tex(panels({ base: "#6a6e6a", px: 3, py: 5, streakRgb: "60,40,20" }), 1, 2), metalness: 0.7, roughness: 0.5 });
      box(4, Hc * 1.25, R * 0.9, dm, 0, Hc * 0.62, -R * 0.45, d); for (let i = 0; i < 6; i++) box(4.6, 0.6, R * 0.9, sm(0x4a4e4a, { metalness: 0.7 }), 0, 1.5 + i * Hc * 0.2, -R * 0.45, d);
      box(4.2, Hc * 1.25, 0.6, std(0xffffff, { map: tex(stripesC(), 1, 10) }), 0, Hc * 0.62, 0.05, d); }
    for (let i = 0; i < 5; i++) plane(3.5, 1.6, basic(0xffd8a0, { toneMapped: false }), -R * 0.7 + i * R * 0.35, Hc * 0.82, mz + 0.6).rotation.y = 0;
    // valley: snowy peaks, pine forest, a winding road with a fuel truck, radar on the ridge
    terrain(R * 3.2, R * 16, -PI * 0.55, PI * 1.1, R * 3.6, { low: 0x4a5a40, mid: 0x6a6e70, snow: 0xf4f7fb, snowLine: 0.42, peaks: true, base: -R * 1.4, trees: LITE ? 120 : 420, treeCol: 0x24402c, treeSnow: true });
    { const pts = []; for (let i = 0; i <= 40; i++) { const u = i / 40; pts.push(V(Math.sin(u * 9) * R * 1.4, -R * 0.05 - u * R * 0.8, mz - R * 0.8 - u * R * 5)); } const c = new T.CatmullRomCurve3(pts); const road = mesh(new T.TubeGeometry(c, 120, 4, 3, false), sm(0x3a3a3c, { roughness: 0.9 }), 0, 0, 0, null, false); road.scale.y = 0.15;
      const ft = fuelTruck(0, 0, 0, 0x6a2a1a); let u = 0; anim((dt) => { u = (u + dt * 0.012) % 1; const p = c.getPointAt(u), q = c.getPointAt(Math.min(1, u + 0.01)); ft.position.set(p.x, p.y * 0.15 + 0.6, p.z); ft.rotation.y = Math.atan2(q.x - p.x, q.z - p.z) + PI; }); }
    { const rp = grp(-R * 1.9, R * 0.35, mz - R * 1.2, 0); box(10, 2, 10, sm(0x6a6e70), 0, 1, 0, rp); radar(0, 2, 0, 2, "dish", rp); mast(4, 3, 22, rp, 2); }
    for (const [x, a] of [[-R * 0.6, -0.3], [R * 0.6, 0.3]]) searchlight(x, Hc * 0.9, mz, 0xe8f0ff, a, 0.5, 0.15, R * 5);
    heli(R * 1.5, R * 0.6, mz - R * 4, R * 2.4, 0.07, 0x3a4436); if (!LITE) skyTraffic(R * 1.8, R * 8, 2);
    // snow falling outside, valley fog banks
    if (!LITE) { points(700, [-R * 4, R * 4, -R, R * 1.4, mz - R * 6, mz], { v: [0.8, -2.5, 0.4], jit: 0.6, size: 0.3, rgb: "255,255,255", op: 0.7 }); points(30, [-R * 6, R * 6, -R * 0.6, 0, mz - R * 9, mz - R * 2], { v: [1.2, 0, 0], jit: 0.2, size: 90, rgb: "220,228,236", op: 0.06 }); }
    // warm light spilling out of the mountain
    beam(0, Hc * 0.6, mz + 2, R * 2.4, R * 0.4, R * 0.9, 0xffd8a0, 0.03, V(0, -0.15, -1));
  };
  /* the in-flight showcase: aircraft-appropriate manoeuvres, a camera director, changing scenery under the clouds */
  UP.flying = (R, S, cfg) => {
    if (LITE) return;
    const T0 = { z: 0 };
    // ---- biome tiles that stream past below the cloud deck ----
    const TILE = 7000, GY = -1500, tiles = [], kinds = ["ocean", "coast", "mountains", "forest", "desert", "city"]; let ki = (rnd() * kinds.length) | 0;
    const seaC = cv(512), sg = seaC.getContext("2d"); sg.fillStyle = "#18405a"; sg.fillRect(0, 0, 512, 512); mottle(sg, 512, 512, 24, 0.35); for (let i = 0; i < 260; i++) { sg.fillStyle = `rgba(255,255,255,${rr(0.04, 0.2)})`; sg.fillRect(rr(0, 512), rr(0, 512), rr(2, 10), 1); }
    const seaT = tex(seaC, 14, 14), seaM = std(0xffffff, { map: seaT, roughness: 0.25, metalness: 0.2 });
    const winC2 = windowsC(0.3), cityT = tex(winC2, 1, 3);
    const hf = (kind, g) => { const n = 72, geo = new T.PlaneGeometry(TILE, TILE, n, n); geo.rotateX(-PI / 2); const pa = geo.attributes.position, col = [], c = new T.Color(), ph = [rnd() * 9, rnd() * 9, rnd() * 9];
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i), e = Math.cos(z / TILE * PI); let h = 0, k = 0;
        if (kind === "mountains") { h = Math.max(0, Math.abs(Math.sin(x * 0.0011 + ph[0]) * Math.sin(z * 0.0013 + ph[1])) * 1100 + Math.sin(x * 0.004 + z * 0.003) * 160 - 120) * (0.6 + 0.4 * e); k = h / 1100; c.setHex(0x55604c).lerp(new T.Color(0x7a7870), Math.min(1, k * 2)); if (k > 0.5) c.lerp(new T.Color(0xf4f7fb), Math.min(1, (k - 0.5) * 4)); }
        else if (kind === "desert") { h = (Math.sin(x * 0.006 + Math.sin(z * 0.002) * 2 + ph[0]) * 0.5 + 0.5) * 90 + Math.sin(z * 0.0015 + ph[1]) * 60; c.setHex(0xc8945a).lerp(new T.Color(0xe0b070), (Math.sin(x * 0.006 + ph[0]) + 1) / 2); }
        else if (kind === "forest") { h = Math.sin(x * 0.0018 + ph[0]) * Math.sin(z * 0.0016 + ph[1]) * 220 + 120; c.setHex(0x2a4a26).lerp(new T.Color(0x3e6a30), (Math.sin(x * 0.01 + z * 0.012) + 1) / 2); }
        else if (kind === "coast") { const sh = x + Math.sin(z * 0.002 + ph[0]) * 900; h = sh < 0 ? Math.min(260, -sh * 0.12) + Math.sin(x * 0.01 + z * 0.008) * 20 : -30; c.setHex(sh < 0 && sh > -300 ? 0xd8c8a0 : 0x4a6a36); }
        else if (kind === "city") { h = 0; c.setHex(0x6a6e72).lerp(new T.Color(0x4e5a40), (Math.sin(x * 0.003 + ph[0]) * Math.sin(z * 0.003) > 0.6) ? 1 : 0); }
        pa.setY(i, h); col.push(c.r, c.g, c.b); }
      geo.setAttribute("color", new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals();
      const m = new T.Mesh(geo, std(0xffffff, { vertexColors: true, flatShading: kind === "mountains", roughness: 0.95 })); g.add(m); };
    const makeTile = (kind) => { const g = new T.Group(); g.userData.kind = kind;
      if (kind !== "ocean") hf(kind, g);
      if (kind === "ocean" || kind === "coast") { const s = new T.Mesh(new T.PlaneGeometry(TILE, TILE), seaM); s.rotation.x = -PI / 2; s.position.y = kind === "coast" ? 0 : 0; g.add(s); }
      if (kind === "forest") { const cone = new T.ConeGeometry(1, 1, 6); cone.translate(0, 0.5, 0); const L2 = []; for (let i = 0; i < 900; i++) { const x = rr(-TILE / 2, TILE / 2), z = rr(-TILE / 2, TILE / 2); L2.push([x, Math.sin(x * 0.0018) * 0 + 120, z, rr(14, 26), 0, rr(30, 50)]); } const im = new T.InstancedMesh(cone, sm(0x1e3a1c, { flatShading: true }), L2.length), o = new T.Object3D(); L2.forEach((e, i) => { o.position.set(e[0], 0, e[2]); o.scale.set(e[3], e[5], e[3]); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.userData.hf = true; g.add(im); }
      if (kind === "city") { const bx = new T.BoxGeometry(1, 1, 1); bx.translate(0, 0.5, 0); const n = 700, im = new T.InstancedMesh(bx, std(0xffffff, { map: cityT, emissiveMap: cityT, emissive: 0xffffff, emissiveIntensity: 0.3, roughness: 0.6, color: 0xb8bcc4 }), n), o = new T.Object3D();
        for (let i = 0; i < n; i++) { const x = rr(-TILE * 0.35, TILE * 0.35), z = rr(-TILE / 2, TILE / 2), core = Math.exp(-(x * x) / (TILE * TILE * 0.02)), h = rr(20, 60) + core * rr(40, 380) * (rnd() < 0.4 ? 1 : 0.3); o.position.set(Math.round(x / 60) * 60, 0, Math.round(z / 60) * 60); o.scale.set(rr(25, 50), h, rr(25, 50)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } g.add(im); }
      g.position.y = GY; G.add(g); return g; };
    for (let i = 0; i < 3; i++) { const t = makeTile(kinds[ki]); t.position.z = -i * TILE + TILE * 0.3; tiles.push(t); if (i < 2 && rnd() < 0.6) ki = (ki + 1) % kinds.length; }
    const SPD = 260;
    anim((dt) => { seaT.offset.y -= dt * 0.002; for (const t of tiles) t.position.z += dt * SPD;
      const last = tiles[0]; if (last.position.z > TILE * 1.3) { tiles.shift(); G.remove(last); last.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); ki = (ki + 1) % kinds.length; const nt = makeTile(kinds[ki]); nt.position.z = tiles[tiles.length - 1].position.z - TILE; tiles.push(nt); } });
    // thin the cloud deck so the land shows through, and push it down
    G.traverse((o) => { if (o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.width === 12000) { o.position.y = o.position.y < -200 ? -700 : -420; o.material.opacity *= 0.55; } if (o.isMesh && o.geometry && o.geometry.parameters && o.geometry.parameters.width === 14000) o.visible = false; });
    cfg.fog = [0xa8c4e4, 3000, 16000];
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
      switch (k) { case "chase": o.set(s * 0.25, s * 0.35, s * 1.25); break; case "side": o.set(s * 1.5, s * 0.08, -s * 0.1); break; case "front": o.set(-s * 0.45, s * 0.12, -s * 1.6); break;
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
  const HV_SIZE = (m) => { const d = m.userData.dims; return d ? Math.max(d.len, d.span) : 20; };

  H.build = function (id, size) {
    LITE = H.lite(); TS = LITE ? 512 : 1024; EVTS = []; FLY = []; LFX = { k: 1, flash: 0, flashCol: 0xffffff, fog: 1 }; seed = 7 + H.LIST.findIndex((h) => h.id === id) * 101; ANIM = []; beamTex = null; for (const k in softTex) delete softTex[k];
    const S = Math.max(9, size * 0.62);                                // half-size of the jet's parking box
    const R = H.roomR(size); H._holoJet = null;
    G = new T.Group(); G.name = "hangarSet";
    const fn = B[id] || B.airbase; LASTSKY = null; GC = {}; MCc = {}; CREW = []; AVOID = null; winT = null;
    let cfg;
    try { cfg = fn(R, S); if (UP[id]) { try { UP[id](R, S, cfg); } catch (e) { console.warn("hangar detail", id, e); } } }catch (e) { console.warn("hangar build", id, e); cfg = { bg: 0x10151c, fog: [0x10151c, 60, 300], hemi: [0xffffff, 0x222222, 0.6], key: [0xffffff, 1.5, [30, 60, 20]], rim: [0x88aaff, 0.6, [-40, 20, -40]], grade: {}, maxR: 80, ceil: 60, amb: "hangar" }; }
    const anims = ANIM, evts = EVTS, lfx = LFX; let t = 0;
    // big glossy floors catch a pin-point light highlight that bloom turns into a white blob: cap their gloss
    G.traverse((o) => { const m = o.material, gp = o.geometry && o.geometry.parameters;
      if (m && m.roughness != null && gp && gp.width && gp.height && gp.width * gp.height > 300 && m.roughness < 0.7) m.roughness = 0.7; });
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
    if (!set || !set.g) return;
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

/* Jet City — Cape Halcyon: a spaceport on its own launch island, with the 520 m heavy launcher "Halcyon". Everything
 * is generated in code (geometry, textures, normal maps); there are no model files.
 *
 * Place: open water about 47 km north-west of home. The spot was found once by a survey of the (deterministic) world and
 * is re-checked when planned. Terrain sites raise the island, a visitors' islet across a lagoon and a rocky headland;
 * js/airports.js levels the runway beside it. Local frame: the pad is the origin, +z faces home, metres everywhere.
 * Files: this one plans the site and builds and draws the facility and the rocket; js/spaceport-launch.js runs the
 * countdown, launch effects, sound, watch camera and the roll-out of the next rocket.
 * Drawing: far model (~5k triangles) out to 150 km, on the far-horizon layer past the main camera's range; the full
 * model within ~9 km; railings, engine plumbing, vehicles and palms only close by. Shaders and textures are warmed up
 * before anything is added to the scene. Floodlights and the launch fire light the facility inside its own materials
 * (no extra real lights). Buildings are solid through a height field, the tower, masts and rocket through solidAt. */
(function (RJ) {
  "use strict";
  if (!window.THREE) return;
  const SP = (RJ.spaceport = { site: null, lm: null });
  const TAU = Math.PI * 2, V3 = RJ.V3, NEAR_D = 9500, DETAIL_D = 3200;
  SP.DEF = { id: "spaceport", name: "Cape Halcyon Spaceport", sub: "A launch island, and a rocket taller than any skyscraper", icon: "tower", r: 6500, xp: 500 };
  if (RJ.atlas && RJ.atlas.DEFS && !RJ.atlas.DEFS.some((d) => d.id === SP.DEF.id)) RJ.atlas.DEFS.push(SP.DEF);

  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); };

  /* ======================= layout (pad = origin, +z toward home) ======================= */
  const X0 = -40131, Z0 = -28731, ROT = 0.873, E = 20; // world position of the pad, heading of local +z, island level
  const DECK = 46, BASE = 62;       // pad deck and the rocket's engine-exit plane above the island
  const RH = 520;                   // rocket height
  const TW = { x: 126, z: -72, y0: DECK, top: 662, h: 19 }; // launch tower: centre, foot, top, half width
  const VAB = { x: 0, z: -1900, w: 560, d: 440, h: 700 };
  SP.K = { X0, Z0, ROT, E, DECK, BASE, RH, TW, VAB };
  const cR = Math.cos(ROT), sR = Math.sin(ROT);
  /** Local (pad frame) → world, and back. */
  SP.toWorld = (x, y, z, out) => { const X = X0 + x * cR + z * sR, Z = Z0 - x * sR + z * cR; if (out) return out.set(X, y + E, Z); return [X, y + E, Z]; };
  SP.toLocal = (X, Z) => { const dx = X - X0, dz = Z - Z0; return [dx * cR - dz * sR, dx * sR + dz * cR]; };
  const w2 = (x, z) => { const p = SP.toWorld(x, 0, z); return { x: Math.round(p[0]), z: Math.round(p[2]) }; };

  SP.plan = function (gen, home, sites) {
    SP.site = null;
    const near = (x, z) => sites.some((s) => s.kind !== "apt" && Math.hypot(s.x - x, s.z - z) < (s.r || s.len || 0) + (s.fall || 0) + 6000);
    if (near(X0, Z0) || gen.height(X0, Z0) > 60) { console.warn("Spaceport: the site is taken"); return; }
    const f = (id, x, z, r, fall, elev) => sites.push(Object.assign({ type: "flat", kind: "spaceport", id, r, fall, elev }, w2(x, z)));
    f("spaceport", 0, -1150, 1900, 620, E);
    f("spaceport-visitors", 2640, 420, 300, 420, E - 3);
    f("spaceport-landing", 1500, -80, 520, 420, E);
    sites.push(Object.assign({ type: "plateau", kind: "spaceport", id: "spaceport-head", r: 120, fall: 520, elev: 128 }, w2(1250, -3150)));
    SP.site = { x: X0, z: Z0, elev: E, rot: ROT, r: 2600 };
    if (RJ.gcastles) RJ.gcastles.sites.spaceport = SP.site; // villages and towns keep their distance
  };

  /* ======================= procedural textures ======================= */
  let TX = null;
  const pause = () => new Promise((r) => setTimeout(r, 0));
  function canvas(w, h) { const c = document.createElement("canvas"); c.width = w; c.height = h || w; return [c, c.getContext("2d", { willReadFrequently: true })]; }
  function tex(c, rep = true) { const t = new THREE.CanvasTexture(c); if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = RJ.aniso ? RJ.aniso() : 4; return t; }
  /** Normal map from a height canvas (red channel, tileable). */
  function normalOf(hc, k) {
    const n = hc.width, m = hc.height, s = hc.getContext("2d").getImageData(0, 0, n, m).data, [c, g] = canvas(n, m), o = g.createImageData(n, m), d = o.data;
    for (let y = 0; y < m; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, l = s[(y * n + (x + n - 1) % n) * 4], r = s[(y * n + (x + 1) % n) * 4], u = s[(((y + m - 1) % m) * n + x) * 4], b = s[(((y + 1) % m) * n + x) * 4];
      let nx = (l - r) * k / 255, ny = (b - u) * k / 255; const L = 1 / Math.hypot(nx, ny, 1);
      d[i] = 127.5 + nx * L * 127.5; d[i + 1] = 127.5 + ny * L * 127.5; d[i + 2] = 127.5 + L * 127.5; d[i + 3] = 255;
    }
    g.putImageData(o, 0, 0); return tex(c);
  }
  /** three reads roughness from green and metalness from blue. */
  function packRM(rc, metal) {
    const n = rc.width, m = rc.height, g = rc.getContext("2d"), im = g.getImageData(0, 0, n, m), d = im.data;
    for (let i = 0; i < d.length; i += 4) { d[i + 1] = d[i]; d[i + 2] = metal; } g.putImageData(im, 0, 0); return tex(rc);
  }
  async function textures() {
    if (TX) return TX;
    let seed = 11; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const T = {}, speck = (g, n, w, h, a, lo, hi, sz) => { for (let i = 0; i < n; i++) { const v = lo + R() * (hi - lo) | 0; g.fillStyle = `rgba(${v},${v},${v},${a * R()})`; g.fillRect(R() * w, R() * h, 1 + R() * sz, 1 + R() * sz); } };
    /* hull: 24 m tile. Four rolled plates across, ring welds, stringer lines, rivet rows, small ports and scuffs */
    {
      const n = 1024, [c, g] = canvas(n), [hc, h] = canvas(n), [rc, r] = canvas(n);
      g.fillStyle = "#f1f0ec"; g.fillRect(0, 0, n, n); h.fillStyle = "#808080"; h.fillRect(0, 0, n, n); r.fillStyle = "#686868"; r.fillRect(0, 0, n, n);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { // plates a little different in tone and gloss
        const x = i * 256 + (j & 1) * 128, y = j * 256, v = 226 + R() * 26 | 0;
        for (const q of [x, x - n]) { g.fillStyle = `rgba(${v},${v},${v - 3},0.8)`; g.fillRect(q, y, 256, 256); const u = 84 + R() * 44 | 0; r.fillStyle = `rgb(${u},${u},${u})`; r.fillRect(q, y, 256, 256); }
      }
      for (let i = 0; i < 150; i++) { // faint vertical streaks: condensation and handling
        const x = R() * n, y = R() * n, L = 80 + R() * 500, gr = g.createLinearGradient(0, y, 0, y + L), a = 0.03 + R() * 0.06; gr.addColorStop(0, `rgba(96,92,84,${a})`); gr.addColorStop(1, "rgba(96,92,84,0)");
        g.fillStyle = gr; g.fillRect(x, y, 2 + R() * 9, L); r.fillStyle = `rgba(170,170,170,${a})`; r.fillRect(x, y, 3 + R() * 8, L);
      }
      for (let j = 0; j < 8; j++) { // ring frames: a proud weld land every 3 m, a double joint every 12 m
        const y = j * 128, big = j % 4 === 0;
        h.fillStyle = "#969696"; h.fillRect(0, y, n, big ? 14 : 6); h.fillStyle = "#5c5c5c"; h.fillRect(0, y + (big ? 14 : 6), n, 2); h.fillRect(0, (y + n - 2) % n, n, 2);
        g.fillStyle = big ? "rgba(70,68,64,0.34)" : "rgba(90,88,84,0.2)"; g.fillRect(0, y + (big ? 14 : 6), n, 3); g.fillRect(0, (y + n - 3) % n, n, 3);
        for (let i = 0; i < 128; i++) { h.fillStyle = "#b4b4b4"; h.fillRect(i * 8 + 2, y + (big ? 5 : 2), 3, 3); if (big) { g.fillStyle = "rgba(80,78,74,0.22)"; g.fillRect(i * 8 + 2, y + 6, 3, 3); } }
      }
      for (let i = 0; i < 32; i++) { h.fillStyle = "#8a8a8a"; h.fillRect(i * 32 + 13, 0, 5, n); g.fillStyle = "rgba(110,108,102,0.10)"; g.fillRect(i * 32 + 18, 0, 2, n); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const x = (i * 256 + (j & 1) * 128) % n; h.fillStyle = "#585858"; h.fillRect(x, j * 256, 3, 256); g.fillStyle = "rgba(60,58,54,0.4)"; g.fillRect(x, j * 256, 2, 256); }
      for (let i = 0; i < 7; i++) { // flush service ports
        const x = 60 + R() * 880, y = 60 + R() * 880, s = 18 + R() * 26; h.fillStyle = "#4c4c4c"; h.fillRect(x, y, s, s * 1.4); h.fillStyle = "#828282"; h.fillRect(x + 2, y + 2, s - 4, s * 1.4 - 4);
        g.strokeStyle = "rgba(60,58,56,0.5)"; g.lineWidth = 1.6; g.strokeRect(x, y, s, s * 1.4); g.fillStyle = "rgba(160,60,30,0.6)"; g.fillRect(x + s * 0.2, y + s * 1.55, s * 0.6, 3);
      }
      speck(g, 2600, n, n, 0.12, 90, 200, 3);
      T.hull = tex(c); T.hullN = normalOf(hc, 2.2); T.hullR = packRM(rc, 40);
    }
    await pause();
    /* metal: brushed plate with vertical cooling-tube ribs (engine bells, pipes); 4 m tile */
    {
      const n = 512, [c, g] = canvas(n), [hc, h] = canvas(n), [rc, r] = canvas(n);
      g.fillStyle = "#d9d9d9"; g.fillRect(0, 0, n, n); r.fillStyle = "#5a5a5a"; r.fillRect(0, 0, n, n);
      for (let i = 0; i < 32; i++) { const q = h.createLinearGradient(i * 16, 0, i * 16 + 16, 0); q.addColorStop(0, "#303030"); q.addColorStop(0.5, "#e0e0e0"); q.addColorStop(1, "#303030"); h.fillStyle = q; h.fillRect(i * 16, 0, 16, n); g.fillStyle = `rgba(30,28,26,${0.24 + R() * 0.12})`; g.fillRect(i * 16, 0, 2.4, n); g.fillStyle = `rgba(255,255,255,${R() * 0.14})`; g.fillRect(i * 16 + 6, 0, 4, n); }
      for (let j = 0; j < 4; j++) { h.fillStyle = "rgba(255,255,255,0.85)"; h.fillRect(0, j * 128, n, 11); g.fillStyle = "rgba(50,46,42,0.35)"; g.fillRect(0, j * 128 + 11, n, 3); }
      for (let i = 0; i < 90; i++) { const v = R() < 0.5 ? 40 : 200; r.fillStyle = `rgba(${v},${v},${v},0.12)`; r.fillRect(R() * n, R() * n, 8 + R() * 60, 40 + R() * 160); g.fillStyle = `rgba(60,48,40,${R() * 0.09})`; g.fillRect(R() * n, R() * n, 6 + R() * 40, 60 + R() * 200); }
      speck(g, 1800, n, n, 0.2, 30, 160, 3);
      T.metal = tex(c); T.metalN = normalOf(hc, 1.5); T.metalR = packRM(rc, 235);
    }
    await pause();
    /* painted structural steel: plate seams, bolted joints, light grime and a little rust at the bolts; 10 m tile */
    {
      const n = 512, [c, g] = canvas(n), [hc, h] = canvas(n);
      g.fillStyle = "#dcdcda"; g.fillRect(0, 0, n, n); h.fillStyle = "#808080"; h.fillRect(0, 0, n, n);
      for (let i = 0; i < 70; i++) { const x = R() * n, y = R() * n, q = 30 + R() * 90, d = g.createRadialGradient(x, y, 0, x, y, q), v = R() < 0.6; d.addColorStop(0, v ? "rgba(70,68,64,0.10)" : "rgba(255,255,255,0.12)"); d.addColorStop(1, "rgba(120,118,112,0)"); g.fillStyle = d; g.fillRect(x - q, y - q, q * 2, q * 2); }
      for (let i = 0; i < 4; i++) { g.fillStyle = "rgba(50,50,50,0.35)"; g.fillRect(0, i * 128, n, 2); g.fillRect(i * 128, 0, 2, n); h.fillStyle = "#404040"; h.fillRect(0, i * 128, n, 3); h.fillRect(i * 128, 0, 3, n); }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) for (const o of [8, 118]) { const x = i * 32 + 14, y = j * 128 + o; h.fillStyle = "#d8d8d8"; h.fillRect(x, y, 5, 5); g.fillStyle = "rgba(60,56,52,0.4)"; g.fillRect(x, y + 4, 5, 2); if (R() < 0.12) { const q = g.createLinearGradient(0, y, 0, y + 34); q.addColorStop(0, "rgba(122,70,38,0.4)"); q.addColorStop(1, "rgba(122,70,38,0)"); g.fillStyle = q; g.fillRect(x, y + 4, 4, 34); } }
      speck(g, 900, n, n, 0.16, 60, 170, 2);
      T.steel = tex(c); T.steelN = normalOf(hc, 1.6);
    }
    /* concrete: 40 m tile of 5 m slabs, formwork, cracks, tyre and fuel stains */
    {
      const n = 1024, [c, g] = canvas(n), [hc, h] = canvas(n);
      g.fillStyle = "#b9b5ab"; g.fillRect(0, 0, n, n); h.fillStyle = "#808080"; h.fillRect(0, 0, n, n);
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = 168 + R() * 30 | 0; g.fillStyle = `rgba(${v},${v - 3},${v - 11},0.75)`; g.fillRect(i * 128, j * 128, 128, 128); }
      for (let i = 0; i < 260; i++) { const x = R() * n, y = R() * n, s = 20 + R() * 120, q = g.createRadialGradient(x, y, 0, x, y, s), d = R() < 0.6; q.addColorStop(0, d ? "rgba(70,66,60,0.13)" : "rgba(226,222,212,0.13)"); q.addColorStop(1, "rgba(120,116,108,0)"); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); }
      for (let i = 0; i < 8; i++) { g.fillStyle = "rgba(58,55,50,0.62)"; g.fillRect(i * 128, 0, 3, n); g.fillRect(0, i * 128, n, 3); h.fillStyle = "#3a3a3a"; h.fillRect(i * 128, 0, 3, n); h.fillRect(0, i * 128, n, 3); }
      for (let i = 0; i < 26; i++) { let x = R() * n, y = R() * n; g.strokeStyle = "rgba(60,56,50,0.4)"; g.lineWidth = 1 + R(); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (R() - 0.5) * 60; y += (R() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
      speck(g, 9000, n, n, 0.22, 70, 220, 3); speck(h, 5000, n, n, 0.3, 80, 170, 3);
      T.conc = tex(c); T.concN = normalOf(hc, 1.6);
    }
    await pause();
    /* building cladding: 48 m tile of ribbed sheet in panels, louvre rows and rain streaks */
    {
      const n = 1024, [c, g] = canvas(n), [hc, h] = canvas(n);
      g.fillStyle = "#e4e4e2"; g.fillRect(0, 0, n, n); h.fillStyle = "#707070"; h.fillRect(0, 0, n, n);
      for (let i = 0; i < 64; i++) { h.fillStyle = "#b0b0b0"; h.fillRect(i * 16, 0, 8, n); g.fillStyle = "rgba(60,62,66,0.09)"; g.fillRect(i * 16 + 8, 0, 4, n); }
      for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const v = 212 + R() * 34 | 0; g.fillStyle = `rgba(${v},${v},${v},0.42)`; g.fillRect(i * 128, j * 128, 128, 128); }
      for (let i = 0; i < 8; i++) { g.fillStyle = "rgba(50,52,56,0.42)"; g.fillRect(0, i * 128, n, 4); g.fillRect(i * 128, 0, 3, n); h.fillStyle = "#2c2c2c"; h.fillRect(0, i * 128, n, 5); h.fillRect(i * 128, 0, 4, n); }
      for (let i = 0; i < 1; i++) { const x = (R() * 7 | 0) * 128 + 14, y = (R() * 7 | 0) * 128 + 26; g.fillStyle = "#a2a6aa"; g.fillRect(x, y, 100, 62); for (let k = 0; k < 9; k++) { g.fillStyle = "#c2c5c8"; g.fillRect(x, y + k * 7, 100, 3); h.fillStyle = "#e0e0e0"; h.fillRect(x, y + k * 7, 100, 3); } }
      for (let i = 0; i < 170; i++) { const x = R() * n, y = (R() * 8 | 0) * 128, L = 60 + R() * 300, q = g.createLinearGradient(0, y, 0, y + L); q.addColorStop(0, "rgba(80,74,66,0.17)"); q.addColorStop(1, "rgba(80,74,66,0)"); g.fillStyle = q; g.fillRect(x, y, 3 + R() * 10, L); }
      T.clad = tex(c); T.cladN = normalOf(hc, 1.3);
    }
    await pause();
    /* office front: 4 storeys × 8 bays of glass in a 16 m tile (4 m storeys); emissive twin with some rooms lit */
    {
      const n = 512, [c, g] = canvas(n), [ec, e] = canvas(n), [rc, r] = canvas(n);
      g.fillStyle = "#cfd2d4"; g.fillRect(0, 0, n, n); e.fillStyle = "#000"; e.fillRect(0, 0, n, n); r.fillStyle = "#b0b0b0"; r.fillRect(0, 0, n, n);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) {
        const x = i * 64 + 4, y = j * 128 + 26, q = g.createLinearGradient(0, y, 0, y + 82), t = R(); q.addColorStop(0, `rgb(${34 + t * 20 | 0},${54 + t * 24 | 0},${70 + t * 26 | 0})`); q.addColorStop(1, `rgb(${70 + t * 20 | 0},${98 + t * 20 | 0},${116 + t * 20 | 0})`);
        g.fillStyle = q; g.fillRect(x, y, 56, 82); r.fillStyle = "#1c1c1c"; r.fillRect(x, y, 56, 82); g.fillStyle = "#50565c"; g.fillRect(x + 27, y, 2, 82);
        if (R() < 0.62) { const w = 170 + R() * 80 | 0; e.fillStyle = R() < 0.3 ? `rgb(${w * 0.8 | 0},${w * 0.95 | 0},${w})` : `rgb(${w},${w * 0.84 | 0},${w * 0.58 | 0})`; e.fillRect(x, y, 56, 82); e.fillStyle = "rgba(0,0,0,0.45)"; e.fillRect(x + R() * 30, y + 40, 22, 42); }
      }
      T.win = tex(c); T.winE = tex(ec); T.winR = packRM(rc, 20);
    }
    /* road, 14 m wide: u across, 28 m along */
    {
      const n = 256, [c, g] = canvas(n); g.fillStyle = "#4b4c4e"; g.fillRect(0, 0, n, n); speck(g, 6000, n, n, 0.4, 40, 120, 2);
      for (const x of [64, 192]) { const q = g.createLinearGradient(x - 40, 0, x + 40, 0); q.addColorStop(0, "rgba(28,28,30,0)"); q.addColorStop(0.5, "rgba(28,28,30,0.3)"); q.addColorStop(1, "rgba(28,28,30,0)"); g.fillStyle = q; g.fillRect(x - 40, 0, 80, n); }
      g.fillStyle = "#d8d6cc"; g.fillRect(8, 0, 5, n); g.fillRect(243, 0, 5, n); g.fillStyle = "#e0b43a"; g.fillRect(125, 0, 6, 150);
      T.road = tex(c);
    }
    /* palm frond (alpha cut-out) */
    {
      const [c, g] = canvas(256, 128); g.clearRect(0, 0, 256, 128); g.strokeStyle = "#7d8a48"; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 64); g.lineTo(250, 64); g.stroke();
      for (let i = 0; i < 62; i++) for (const s of [-1, 1]) { const x = 8 + i * 3.9, L = 58 * Math.sin(Math.min(1, (i + 5) / 22) * 1.57) * (1 - Math.pow(i / 64, 3)), v = R(); g.strokeStyle = `rgb(${58 + v * 40 | 0},${92 + v * 46 | 0},${34 + v * 18 | 0})`; g.lineWidth = 3.1; g.beginPath(); g.moveTo(x, 64); g.quadraticCurveTo(x + 10, 64 + s * L * 0.5, x + 24, 64 + s * L); g.stroke(); }
      T.frond = tex(c, false);
    }
    await pause();
    T.decal = tex(decalSheet(R), false);
    TX = T; return T;
  }

  /* ---------------- markings ----------------
   * One 2048 × 1024 sheet: the name, the emblem (a kingfisher's wing over a rising arc), numbers, stencils. */
  const DC = { name: [0, 0, 1536, 256], emblem: [0, 256, 512, 512], num: [512, 256, 512, 256], port: [512, 512, 512, 256], bars: [1024, 256, 512, 256], hatch: [1024, 512, 256, 256], arrow: [1280, 512, 256, 256], sten: [0, 768, 1024, 128], sten2: [0, 896, 1024, 128], bignum: [1536, 0, 512, 512], cape: [1024, 768, 1024, 256], haz: [1536, 512, 512, 128], h: [1536, 640, 128, 128] };
  SP.emblem = function (g, x, y, s, fg, acc, bg) {
    g.save(); g.translate(x, y); g.scale(s, s);
    if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.lineWidth = 0.045; g.strokeStyle = fg; g.beginPath(); g.arc(0, 0, 0.93, 0, TAU); g.stroke(); }
    // the horizon arc and three stars
    g.lineWidth = 0.07; g.strokeStyle = acc; g.beginPath(); g.arc(-0.05, 1.12, 1.02, -2.45, -0.72); g.stroke();
    g.fillStyle = fg; for (const [a, b, r] of [[-0.5, -0.38, 0.045], [-0.3, -0.6, 0.06], [-0.62, -0.08, 0.035]]) { g.beginPath(); for (let i = 0; i < 8; i++) { const q = i / 8 * TAU, w = i & 1 ? r * 0.35 : r * 1.6; g.lineTo(a + Math.cos(q) * w, b + Math.sin(q) * w); } g.fill(); }
    // the bird: a long dagger bill rising to the upper right, swept wing feathers
    g.fillStyle = fg; g.beginPath(); g.moveTo(0.74, -0.7); g.quadraticCurveTo(0.34, -0.42, 0.2, -0.16); g.quadraticCurveTo(0.12, 0.1, -0.3, 0.42); g.quadraticCurveTo(0.12, 0.32, 0.3, 0.02); g.quadraticCurveTo(0.42, -0.28, 0.74, -0.7); g.fill();
    for (let i = 0; i < 4; i++) { const o = i * 0.13; g.fillStyle = i === 3 ? acc : fg; g.beginPath(); g.moveTo(0.2 - o * 0.55, -0.12 + o * 0.9); g.quadraticCurveTo(-0.16 - o * 0.5, -0.24 + o, -0.62 + o * 0.6, -0.14 + o * 1.25); g.quadraticCurveTo(-0.2 - o * 0.3, -0.1 + o, 0.13 - o * 0.6, 0.0 + o * 0.9); g.fill(); }
    g.restore();
  };
  function decalSheet() {
    const [c, g] = canvas(2048, 1024), ink = "#1d2730", org = "#e2571e"; g.clearRect(0, 0, 2048, 1024);
    const fit = (t, x, y, w, h, font, col, sp) => { g.save(); g.font = font; g.fillStyle = col; g.textBaseline = "middle"; g.textAlign = "center"; if (sp && "letterSpacing" in g) g.letterSpacing = sp; const m = g.measureText(t).width; g.translate(x + w / 2, y + h / 2); g.scale(Math.min(w * 0.96 / m, 1.6), 1); g.fillText(t, 0, 0); g.restore(); };
    fit("HALCYON", 0, 0, 1536, 268, "900 236px Arial, Helvetica, sans-serif", ink, "26px");
    SP.emblem(g, 256, 512, 246, "#f4f1ea", org, "#16344a");
    fit("H-07", 512, 256, 512, 262, "900 210px Arial, Helvetica, sans-serif", ink, "8px");
    fit("CREW ACCESS", 512, 512, 512, 90, "800 62px Arial, Helvetica, sans-serif", org); g.strokeStyle = org; g.lineWidth = 9; g.strokeRect(640, 606, 256, 150); fit("RESCUE", 640, 606, 256, 150, "800 54px Arial, Helvetica, sans-serif", org);
    for (let i = 0; i < 5; i++) { g.fillStyle = i === 2 ? org : ink; g.fillRect(1024, 262 + i * 50, 512 - i * 74, 30); }
    for (let i = -4; i < 8; i++) { g.fillStyle = i & 1 ? "#f0b51f" : "#1a1a1a"; g.save(); g.beginPath(); g.rect(1024, 512, 256, 256); g.clip(); g.translate(1024 + i * 52, 512); g.transform(1, 0, -0.5, 1, 100, 0); g.fillRect(0, 0, 52, 256); g.restore(); }
    g.clearRect(1050, 538, 204, 204); fit("DOOR", 1050, 560, 204, 60, "800 54px Arial, Helvetica, sans-serif", ink); fit("4-B", 1050, 640, 204, 70, "800 64px Arial, Helvetica, sans-serif", ink);
    g.fillStyle = org; g.beginPath(); g.moveTo(1408, 530); g.lineTo(1510, 660); g.lineTo(1450, 660); g.lineTo(1450, 750); g.lineTo(1366, 750); g.lineTo(1366, 660); g.lineTo(1306, 660); g.fill();
    fit("LOX VENT · KEEP CLEAR · CRYOGENIC", 0, 768, 1024, 128, "800 74px Arial, Helvetica, sans-serif", ink); fit("NO STEP   ▲ LIFT POINT 220 t   TANK 2 LCH4", 0, 896, 1024, 128, "800 66px Arial, Helvetica, sans-serif", "#8c2a12");
    fit("7", 1536, 0, 512, 540, "900 520px Arial, Helvetica, sans-serif", ink);
    fit("CAPE HALCYON", 1024, 768, 1024, 256, "900 170px Arial, Helvetica, sans-serif", ink, "10px");
    for (let i = -2; i < 12; i++) { g.fillStyle = i & 1 ? "#f0b51f" : "#1a1a1a"; g.save(); g.beginPath(); g.rect(1536, 512, 512, 128); g.clip(); g.translate(1536 + i * 52, 512); g.transform(1, 0, -0.5, 1, 40, 0); g.fillRect(0, 0, 52, 128); g.restore(); }
    fit("H", 1536, 640, 128, 136, "900 120px Arial, Helvetica, sans-serif", "#f2f0e8");
    return c;
  }
  SP.DC = DC;

  /* ======================= geometry kit ======================= */
  // growable typed buffers: position (f32), normal (i8), colour (u8), uv (f32)
  class Buf {
    constructor(n = 6000) { this.n = 0; this.cap = n; this.p = new Float32Array(n * 3); this.q = new Int8Array(n * 4); this.c = new Uint8Array(n * 4); this.u = new Float32Array(n * 2); }
    grow() { const k = this.cap * 2, f = (A, m) => { const b = new A.constructor(k * m); b.set(A); return b; }; this.p = f(this.p, 3); this.q = f(this.q, 4); this.c = f(this.c, 4); this.u = f(this.u, 2); this.cap = k; }
    v(x, y, z, nx, ny, nz, c, u, w) {
      if (this.n >= this.cap) this.grow();
      const i = this.n++; if (XF) { const e = XF; const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14]; x = X; y = Y; z = Z; const A = e[0] * nx + e[4] * ny + e[8] * nz, B = e[1] * nx + e[5] * ny + e[9] * nz, C = e[2] * nx + e[6] * ny + e[10] * nz; nx = A; ny = B; nz = C; }
      this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.q[i * 4] = nx * 127; this.q[i * 4 + 1] = ny * 127; this.q[i * 4 + 2] = nz * 127;
      this.c[i * 4] = clamp(c[0], 0, 1) * 255; this.c[i * 4 + 1] = clamp(c[1], 0, 1) * 255; this.c[i * 4 + 2] = clamp(c[2], 0, 1) * 255; this.c[i * 4 + 3] = 255; this.u[i * 2] = u; this.u[i * 2 + 1] = w;
    }
    geo() {
      const g = new THREE.BufferGeometry(), n = this.n;
      g.setAttribute("position", new THREE.BufferAttribute(this.p.slice(0, n * 3), 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.q.slice(0, n * 4), 4, true));
      g.setAttribute("color", new THREE.BufferAttribute(this.c.slice(0, n * 4), 4, true)); g.setAttribute("uv", new THREE.BufferAttribute(this.u.slice(0, n * 2), 2));
      g.computeBoundingSphere(); return g;
    }
  }
  let XF = null; const xfStack = [], _xm = new THREE.Matrix4(), _xq = new THREE.Quaternion(), _xe = new THREE.Euler();
  function at(x, y, z, ry, fn, rx = 0, rz = 0) { // run fn with everything moved to (x, y, z) and turned
    const m = new THREE.Matrix4().compose(V3(x, y, z), _xq.setFromEuler(_xe.set(rx, ry || 0, rz, "YXZ")), V3(1, 1, 1));
    if (XF) m.premultiply(_xm.fromArray(XF)); xfStack.push(XF); XF = m.elements.slice(); try { fn(); } finally { XF = xfStack.pop(); }
  }
  const UVS = { hull: 24, metal: 4, steel: 10, conc: 40, clad: 48, win: 16, road: 14 };
  let G = {}; // current target buffers by material key
  const B = (k) => G[k] || (G[k] = Object.assign(new Buf(), { k }));
  function quad(k, a, b, c, d, col, uv) {
    const q = B(k); const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * nx + ny * ny + nz * nz < 1e-9) { const px = c[0] - a[0], py = c[1] - a[1], pz = c[2] - a[2], tri = Math.hypot(ux, uy, uz) > 1e-6, ex = tri ? ux : px, ey = tri ? uy : py, ez = tri ? uz : pz, fx = tri ? px : vx, fy = tri ? py : vy, fz = tri ? pz : vz; nx = ey * fz - ez * fy; ny = ez * fx - ex * fz; nz = ex * fy - ey * fx; } // a triangle given as a quad
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const S = UVS[k] || 10; let U;
    if (uv) U = uv; else { const W = Math.hypot(ux, uy, uz) / S, H = Math.hypot(vx, vy, vz) / S; let u0, v0; if (Math.abs(ny) > 0.7) { U = [a, b, c, d].map((p) => [p[0] / S, p[2] / S]); } else { u0 = (Math.abs(nx) > Math.abs(nz) ? a[2] : a[0]) / S; v0 = a[1] / S; U = [[u0, v0], [u0 + W, v0], [u0 + W, v0 + H], [u0, v0 + H]]; } }
    const cc = col.length === 4 && Array.isArray(col[0]) ? col : null;
    for (const [p, i] of [[a, 0], [b, 1], [c, 2], [a, 0], [c, 2], [d, 3]]) q.v(p[0], p[1], p[2], nx, ny, nz, cc ? cc[i] : col, U[i][0], U[i][1]);
  }
  /** Box: centre x/z, bottom y0 to top y1, full sizes; o: { t: taper of the top, no: faces to leave out, ao: darken the foot } */
  function box(k, x, y0, z, sx, y1, sz, col, o = {}) {
    const a = sx / 2, b = sz / 2, A = a * (o.t || 1), C = b * (o.tz || o.t || 1), no = o.no || "", lo = o.ao ? col.map((v) => v * (1 - o.ao)) : col, cs = [lo, lo, col, col];
    if (!no.includes("f")) quad(k, [x - a, y0, z + b], [x + a, y0, z + b], [x + A, y1, z + C], [x - A, y1, z + C], cs);
    if (!no.includes("b")) quad(k, [x + a, y0, z - b], [x - a, y0, z - b], [x - A, y1, z - C], [x + A, y1, z - C], cs);
    if (!no.includes("r")) quad(k, [x + a, y0, z + b], [x + a, y0, z - b], [x + A, y1, z - C], [x + A, y1, z + C], cs);
    if (!no.includes("l")) quad(k, [x - a, y0, z - b], [x - a, y0, z + b], [x - A, y1, z + C], [x - A, y1, z - C], cs);
    if (!no.includes("t")) quad(k, [x - A, y1, z + C], [x + A, y1, z + C], [x + A, y1, z - C], [x - A, y1, z - C], o.top || col);
    if (!no.includes("u")) quad(k, [x - a, y0, z - b], [x + a, y0, z - b], [x + a, y0, z + b], [x - a, y0, z + b], lo);
  }
  /** Square-section member between two points. */
  function beam(k, p, q, w, col, h) {
    h = h || w; let dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2]; const L = Math.hypot(dx, dy, dz) || 1; dx /= L; dy /= L; dz /= L;
    let sx, sz; if (Math.abs(dy) > 0.985) { sx = 1; sz = 0; } else { const l = Math.hypot(dx, dz); sx = -dz / l; sz = dx / l; }
    const ux = -sz * dy, uy = sz * dx - sx * dz, uz = sx * dy, S = UVS[k] || 10, b = B(k), a = w / 2, e = h / 2;
    for (const [s0, u0, s1, u1, ns, nu] of [[-1, 1, 1, 1, 0, 1], [1, 1, 1, -1, 1, 0], [1, -1, -1, -1, 0, -1], [-1, -1, -1, 1, -1, 0]]) {
      const nx = sx * ns + ux * nu, ny = uy * nu, nz = sz * ns + uz * nu, X = (c, s, u, i) => c[i] + (i === 0 ? sx * s * a + ux * u * e : i === 1 ? uy * u * e : sz * s * a + uz * u * e);
      const V = [[p, s0, u0, 0, 0], [p, s1, u1, w / S, 0], [q, s1, u1, w / S, L / S], [q, s0, u0, 0, L / S]];
      for (const i of [0, 1, 2, 0, 2, 3]) { const t = V[i]; b.v(X(t[0], t[1], t[2], 0), X(t[0], t[1], t[2], 1), X(t[0], t[1], t[2], 2), nx, ny, nz, col, t[3], t[4]); }
    }
  }
  /** Surface of revolution round y at (x, z): prof [[r, y, colour?, u scale?]…]; o: { a0, a1, uv: [u repeats, v per metre], flip, hard } */
  function lathe(k, x, z, prof, seg, col, o = {}) {
    const b = B(k), a0 = o.a0 || 0, a1 = o.a1 == null ? TAU : o.a1, S = UVS[k] || 10, m = prof.length; let v = 0;
    let rm = 0; for (const p of prof) rm = Math.max(rm, p[0]); const U = o.u || Math.max(1, Math.round((rm * (a1 - a0)) / S)), sg = o.flip ? -1 : 1;
    const N = []; for (let i = 0; i < m - 1; i++) { const dr = prof[i + 1][0] - prof[i][0], dy = prof[i + 1][1] - prof[i][1], l = Math.hypot(dr, dy) || 1; N.push([dy / l * sg, -dr / l * sg]); }
    for (let i = 0; i < m - 1; i++) {
      const A = prof[i], C = prof[i + 1], L = Math.hypot(C[0] - A[0], C[1] - A[1]), v1 = v + L / (o.vs || S);
      const nn = (j, f) => { if (o.hard) return N[i]; const p = N[j - 1], q = N[j]; if (!p || !q) return N[i]; const d = p[0] * q[0] + p[1] * q[1]; if (d < 0.72) return N[i]; const l = Math.hypot(p[0] + q[0], p[1] + q[1]) || 1; return [(p[0] + q[0]) / l, (p[1] + q[1]) / l]; };
      const n0 = nn(i), n1 = nn(i + 1), c0 = A[2] || col, c1 = C[2] || col;
      for (let s = 0; s < seg; s++) {
        const t0 = s / seg, t1 = (s + 1) / seg, p0 = a0 + (a1 - a0) * t0, p1 = a0 + (a1 - a0) * t1, s0 = Math.sin(p0), k0 = Math.cos(p0), s1 = Math.sin(p1), k1 = Math.cos(p1);
        const P = [[A[0], A[1], s0, k0, n0, c0, t0 * U, v], [A[0], A[1], s1, k1, n0, c0, t1 * U, v], [C[0], C[1], s1, k1, n1, c1, t1 * U, v1], [C[0], C[1], s0, k0, n1, c1, t0 * U, v1]];
        for (const j of o.flip ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) { const q = P[j]; if (q[0] === 0 && ((j === 1 && A[0] === 0) || (j === 2 && C[0] === 0 && false))) { /* pole */ } b.v(x + q[0] * q[2], q[1], z + q[0] * q[3], q[4][0] * q[2], q[4][1], q[4][0] * q[3], q[5], q[6], q[7]); }
      }
      v = v1;
    }
  }
  const cyl = (k, x, y0, z, r, y1, seg, col, o = {}) => lathe(k, x, z, o.cap === false ? [[r, y0], [o.r1 == null ? r : o.r1, y1]] : [[0, y0], [r, y0], [o.r1 == null ? r : o.r1, y1], [0, y1]], seg, col, o);
  /** Pipe through points (mitred, smooth shaded). */
  function tube(k, pts, r, seg, col, o = {}) {
    const b = B(k), n = pts.length, S = UVS[k] || 10, fr = []; let L = 0, up = null;
    for (let i = 0; i < n; i++) {
      const p = pts[Math.max(0, i - 1)], q = pts[Math.min(n - 1, i + 1)]; let d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]; const l = Math.hypot(...d) || 1; d = d.map((v) => v / l);
      if (!up) up = Math.abs(d[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      let s = [up[1] * d[2] - up[2] * d[1], up[2] * d[0] - up[0] * d[2], up[0] * d[1] - up[1] * d[0]]; const m = Math.hypot(...s) || 1; s = s.map((v) => v / m); up = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
      if (i) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]); fr.push([pts[i], s, up, L / S]);
    }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < seg; j++) {
      const f = (F, t) => { const c = Math.cos(t * TAU / seg), s = Math.sin(t * TAU / seg), nx = F[1][0] * c + F[2][0] * s, ny = F[1][1] * c + F[2][1] * s, nz = F[1][2] * c + F[2][2] * s; return [F[0][0] + nx * r, F[0][1] + ny * r, F[0][2] + nz * r, nx, ny, nz, t / seg * Math.max(1, Math.round(r * TAU / S)), F[3]]; };
      const Q = [f(fr[i], j), f(fr[i + 1], j), f(fr[i + 1], j + 1), f(fr[i], j + 1)]; for (const m of [0, 2, 1, 0, 3, 2]) { const q = Q[m]; b.v(q[0], q[1], q[2], q[3], q[4], q[5], col, q[6], q[7]); }
    }
    if (o.cap) for (const F of [fr[0], fr[n - 1]]) void F;
  }
  function torus(k, x, y, z, R, r, seg, rs, col) { const P = []; for (let i = 0; i <= rs; i++) { const a = -i / rs * TAU; P.push([R + Math.cos(a) * r, y - Math.sin(a) * r]); } lathe(k, x, z, P.reverse().map((p) => p), seg, col, { flip: false }); }
  function sphere(k, x, y, z, r, seg, col, o = {}) { const P = [], n = o.n || seg >> 1; for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI * (o.half ? 0.5 : 1) + (o.half ? Math.PI / 2 : 0); P.push([Math.max(0, Math.cos(a) * r), y + Math.sin(a) * r * (o.sy || 1)]); } lathe(k, x, z, P, seg, col, o); }
  /** Curved marking on a cylinder: rect from the decal sheet, centre angle a, centre height y, width and height in metres; rot: text reading up the hull. */
  function decal(x, z, r, a, y, w, h, rect, rot) {
    const b = B("decal"), n = Math.max(2, Math.ceil(w / r / 0.12)), da = w / r, [rx, ry, rw, rh] = rect, U = (u, v) => rot ? [(rx + v * rw) / 2048, 1 - (ry + u * rh) / 1024] : [(rx + u * rw) / 2048, 1 - (ry + (1 - v) * rh) / 1024];
    const P = (i, t) => { const q = a - da / 2 + da * i / n, s = Math.sin(q), c = Math.cos(q), uv = U(i / n, t); return [x + s * r, y - h / 2 + h * t, z + c * r, s, 0, c, uv[0], uv[1]]; };
    for (let i = 0; i < n; i++) { const Q = [P(i, 0), P(i + 1, 0), P(i + 1, 1), P(i, 1)]; for (const m of [0, 1, 2, 0, 2, 3]) { const q = Q[m]; b.v(q[0], q[1], q[2], q[3], q[4], q[5], WHITE, q[6], q[7]); } }
  }
  /** Flat marking: centre, half-size right vector and up vector. */
  function decalFlat(c, r, u, rect) { const [rx, ry, rw, rh] = rect, a = rx / 2048, b = (rx + rw) / 2048, t = 1 - ry / 1024, d = 1 - (ry + rh) / 1024, p = (s, q) => [c[0] + r[0] * s + u[0] * q, c[1] + r[1] * s + u[1] * q, c[2] + r[2] * s + u[2] * q]; quad("decal", p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), WHITE, [[a, d], [b, d], [b, t], [a, t]]); }
  function rail(k, pts, h, col, step = 3) { // handrail along a polyline
    for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], L = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]), n = Math.max(1, Math.round(L / step)); for (const t of [h, h * 0.55]) beam(k, [p[0], p[1] + t, p[2]], [q[0], q[1] + t, q[2]], 0.09, col); for (let j = 0; j <= n; j++) { const u = j / n, x = lerp(p[0], q[0], u), y = lerp(p[1], q[1], u), z = lerp(p[2], q[2], u); beam(k, [x, y, z], [x, y + h, z], 0.09, col); } }
  }
  const WHITE = [1, 1, 1], GRAPH = [0.17, 0.18, 0.2], ORANGE = [0.86, 0.33, 0.11], TEAL = [0.1, 0.3, 0.38], STEEL = [0.62, 0.64, 0.66], DSTEEL = [0.36, 0.38, 0.4], TRED = [0.66, 0.22, 0.12], YEL = [0.93, 0.7, 0.16], CONC = [0.92, 0.91, 0.88], BRICK = [0.52, 0.42, 0.34];
  const LAMPS = []; // [x, y, z, r, g, b, size, kind]: kind 0 steady at night, 1 slow red blink, 2 white strobe, 3 launch warning, 4 always
  const lamp = (x, y, z, c, s, kind) => { if (XF) { const e = XF; LAMPS.push([e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14], c[0], c[1], c[2], s, kind || 0]); } else LAMPS.push([x, y, z, c[0], c[1], c[2], s, kind || 0]); };
  const RED = [1, 0.08, 0.04], WARM = [1, 0.78, 0.48], COOL = [0.86, 0.94, 1], AMB = [1, 0.55, 0.08];
  SP.kit = { Buf, box, beam, lathe, cyl, tube, sphere, at, quad };

  /* ======================= the rocket =======================
   * y = 0 at the engine exit plane. Core Ø46 m with 19 engines, four Ø30 m boosters with 7 each (47 burning at lift-off),
   * a black interstage, the upper stage with one great vacuum engine, a service module and the crewed ship "Kestrel's
   * Wake" under a slender escape spire. */
  const CR = 23, BR = 15, BD = 39.2, CORE_H = 262, INTER = 300, S2_H = 392, SM_H = 424, BELL = 4.35;
  SP.R = { CR, BR, BD, CORE_H, INTER, S2_H, SM_H, BELL };
  const ENG_CORE = [[0, 0]]; for (let i = 0; i < 6; i++) ENG_CORE.push([Math.sin(i / 6 * TAU) * 9.4, Math.cos(i / 6 * TAU) * 9.4]); for (let i = 0; i < 12; i++) ENG_CORE.push([Math.sin((i + 0.5) / 12 * TAU) * 18.2, Math.cos((i + 0.5) / 12 * TAU) * 18.2]);
  const ENG_BOOST = [[0, 0]]; for (let i = 0; i < 6; i++) ENG_BOOST.push([Math.sin((i + 0.5) / 6 * TAU) * 9.7, Math.cos((i + 0.5) / 6 * TAU) * 9.7]);
  SP.ENG_CORE = ENG_CORE; SP.ENG_BOOST = ENG_BOOST;
  const bellR = (t, r) => r * (0.3 + 0.7 * Math.pow(Math.sin(Math.min(1, t) * Math.PI / 2), 0.74)); // thrust-optimised contour: fast flare, then nearly straight
  /** Engine: exit at y = 0, throat at 1.55 r, powerhead above. hi: tubes, pumps and struts. */
  function engine(r, hi, seg) {
    const H = r * 1.62, out = [], inn = [], n = hi ? 13 : 5;
    for (let i = 0; i <= n; i++) {
      const t = i / n, y = t * H, R = bellR(1 - t, r), hot = Math.pow(1 - t, 2.2); // straw, bronze and blue tint toward the lip
      out.push([R, y, [lerp(0.46, 0.66, hot) + 0.12 * Math.sin(t * 9), lerp(0.43, 0.5, hot), lerp(0.42, 0.44, hot) + 0.16 * Math.exp(-Math.pow((t - 0.32) / 0.14, 2))]]);
      inn.push([R * 0.965 - 0.04, y, [lerp(0.05, 0.4, hot), lerp(0.045, 0.33, hot), lerp(0.045, 0.28, hot)]]);
    }
    lathe("metal", 0, 0, out, seg, STEEL, { u: 5, vs: 5 }); lathe("metal", 0, 0, inn, seg, STEEL, { flip: true, u: 5, vs: 5 });
    lathe("metal", 0, 0, [[inn[0][0], 0], [r, 0]], seg, [0.72, 0.6, 0.48]); lathe("metal", 0, 0, [[0, H], [bellR(0, r), H]], seg, [0.02, 0.02, 0.02], { flip: false });
    lathe("metal", 0, 0, [[bellR(0, r), H], [r * 0.46, H + r * 0.36], [r * 0.46, H + r * 0.72], [r * 0.2, H + r * 0.86]], hi ? 14 : 6, [0.42, 0.4, 0.4], { u: 2 });
    if (!hi) return;
    torus("metal", 0, H * 0.06, 0, r * 0.985, r * 0.045, seg, 6, [0.62, 0.52, 0.42]); torus("metal", 0, H * 0.4, 0, bellR(0.6, r) + r * 0.03, r * 0.05, seg, 6, [0.55, 0.53, 0.52]); torus("metal", 0, H * 0.985, 0, r * 0.38, r * 0.085, 14, 6, [0.6, 0.56, 0.5]);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + 0.4, s = Math.sin(a), c = Math.cos(a); tube("metal", [[s * bellR(0.6, r) * 1.05, H * 0.4, c * bellR(0.6, r) * 1.05], [s * r * 0.93, H * 0.72, c * r * 0.93], [s * r * 0.62, H + r * 0.2, c * r * 0.62], [s * r * 0.4, H + r * 0.45, c * r * 0.4]], r * 0.055, 6, [0.66, 0.6, 0.52]); }
    for (const [sx, a] of [[1, 0.2], [-1, 2.6]]) { // turbopumps with their feed and turbine exhaust lines
      const x = Math.sin(a) * r * 0.62 * sx, z = Math.cos(a) * r * 0.62; cyl("metal", x, H + r * 0.1, z, r * 0.17, H + r * 0.74, 9, [0.52, 0.5, 0.5]); torus("metal", x, H + r * 0.3, z, r * 0.19, r * 0.07, 10, 5, [0.7, 0.64, 0.56]);
      tube("metal", [[x, H + r * 0.7, z], [x * 0.9, H + r * 1.0, z * 0.9], [x * 0.4, H + r * 1.25, z * 0.4]], r * 0.1, 7, [0.75, 0.74, 0.72]); tube("metal", [[x, H + r * 0.2, z], [x * 1.25, H - r * 0.1, z * 1.25], [x * 1.05, H * 0.62, z * 1.05]], r * 0.07, 6, [0.35, 0.3, 0.28]);
    }
    for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2 + 0.9, s = Math.sin(a), c = Math.cos(a); beam("metal", [s * r * 0.75, H + r * 1.2, c * r * 0.75], [s * bellR(0.32, r), H * 0.7, c * bellR(0.32, r)], r * 0.07, [0.8, 0.8, 0.8]); beam("metal", [s * r * 0.72, H + r * 1.05, c * r * 0.72], [s * r * 0.5, H + r * 0.2, c * r * 0.5], r * 0.12, [0.3, 0.3, 0.32]); }
  }
  /** Aft bay: flared skirt, heat shield with a boot round every engine. */
  function aft(r, eng, y0, y1, seg) {
    lathe("hull", 0, 0, [[r * 1.035, y0], [r * 1.045, y0 + 1.2], [r * 1.0, y1 - 2], [r, y1]], seg, GRAPH);
    lathe("metal", 0, 0, [[0, y0 + 2.4], [r * 1.02, y0 + 2.4]], seg, [0.12, 0.11, 0.1], { flip: true }); lathe("metal", 0, 0, [[r * 0.97, y0 + 2.4], [r * 0.97, y0], [r * 1.035, y0]], seg, [0.3, 0.28, 0.26], { flip: true });
    for (const [x, z] of eng) lathe("metal", x, z, [[BELL * 0.44, y0 - 1.6], [BELL * 0.8, y0 + 0.6], [BELL * 0.96, y0 + 2.6]], 14, [0.2, 0.18, 0.17]);
  }
  function stringers(x, z, r, y0, y1, n, w, col) { for (let i = 0; i < n; i++) { const a = i / n * TAU, s = Math.sin(a), c = Math.cos(a), R = r + w * 0.3; beam("hull", [x + s * R, y0, z + c * R], [x + s * R, y1, z + c * R], w, col); } }
  function bandRing(x, z, r, y, h, col, seg, k) { lathe(k || "hull", x, z, [[r, y], [r + 0.42, y + 0.18], [r + 0.42, y + h - 0.18], [r, y + h]], seg, col, { hard: true }); }
  function door(r, a, y, w, h, col) { // proud frame and recessed hatch on a hull of radius r
    at(Math.sin(a) * (r + 0.05), y, Math.cos(a) * (r + 0.05), a, () => { box("hull", 0, 0, 0, w, h, 0.3, col); for (const s of [-1, 1]) box("steel", s * w / 2, -0.2, 0.1, 0.25, h + 0.2, 0.5, DSTEEL); box("steel", 0, h, 0.1, w + 0.25, h + 0.25, 0.5, DSTEEL); box("steel", w * 0.3, h * 0.45, 0.25, 0.3, h * 0.52, 0.25, YEL); });
  }
  function buildCore(hi) {
    const S = hi ? 72 : 40; G = {};
    aft(CR, ENG_CORE, 10.5, 27, S);
    // lower tank, ribbed intertank, upper tank
    lathe("hull", 0, 0, [[CR, 27], [CR, 62], [CR, 100], [CR, 128]], S, WHITE);
    lathe("hull", 0, 0, [[CR, 128], [CR, 152]], S, [0.78, 0.79, 0.8]); stringers(0, 0, CR, 129.5, 150.5, hi ? 96 : 40, 0.7, [0.72, 0.73, 0.75]);
    lathe("hull", 0, 0, [[CR, 152], [CR, 200], [CR, CORE_H]], S, WHITE);
    for (const [y, h, c] of [[26.4, 1.6, ORANGE], [128, 1.5, GRAPH], [150.5, 1.5, GRAPH], [CORE_H - 9, 6.5, ORANGE], [CORE_H - 2, 2, GRAPH]]) bandRing(0, 0, CR, y, h, c, S);
    // black interstage: open lattice vents for hot staging, stringers
    lathe("hull", 0, 0, [[CR, CORE_H], [CR, INTER - 14], [CR - 0.6, INTER]], S, GRAPH); stringers(0, 0, CR, CORE_H + 1, INTER - 16, hi ? 80 : 36, 0.62, [0.21, 0.22, 0.24]);
    for (let i = 0; i < 24; i++) at(Math.sin((i + 0.5) / 24 * TAU) * (CR - 0.1), INTER - 13, Math.cos((i + 0.5) / 24 * TAU) * (CR - 0.1), (i + 0.5) / 24 * TAU, () => { box("metal", 0, 0, 0, 4.4, 10, 0.5, [0.03, 0.03, 0.035]); beam("steel", [-2.2, 0, 0.3], [2.2, 10, 0.3], 0.5, DSTEEL); beam("steel", [2.2, 0, 0.3], [-2.2, 10, 0.3], 0.5, DSTEEL); });
    bandRing(0, 0, CR, INTER - 2.4, 2.2, STEEL, S);
    // raceways, feed lines and cable trays run up the gaps between the boosters
    const dg = (i) => (i + 0.5) / 4 * TAU;
    for (let i = 0; i < 4; i++) {
      const a = dg(i), P = (o, y, R) => [Math.sin(a + o) * R, y, Math.cos(a + o) * R];
      beam("hull", P(0, 29, CR + 0.7), P(0, CORE_H + 6, CR + 0.7), 2.6, [0.86, 0.86, 0.85], 1.7);
      if (hi) for (let y = 34; y < CORE_H; y += 9) { const q = P(0, y, CR + 0.9); at(q[0], y, q[2], a, () => box("steel", 0, 0, 0, 3.3, 0.7, 1.9, DSTEEL)); }
      if (i & 1) { tube("hull", [P(0.17, 20, CR + 1), P(0.17, 34, CR + 2.1), P(0.17, 122, CR + 2.1), P(0.17, 136, CR + 1.4), P(0.17, 140, CR - 1)], 1.55, hi ? 14 : 8, [0.93, 0.93, 0.92]); if (hi) for (let y = 40; y < 122; y += 10.5) { const q = P(0.17, y, CR + 2.1); torus("steel", q[0], y, q[2], 1.65, 0.24, 14, 5, STEEL); q[1] = y; beam("steel", P(0.17, y, CR), q, 0.7, DSTEEL); } }
      else { tube("metal", [P(-0.13, 24, CR + 0.7), P(-0.13, CORE_H - 14, CR + 0.7), P(-0.13, CORE_H - 9, CR - 0.6)], 0.55, 8, [0.8, 0.78, 0.74]); tube("metal", [P(-0.17, 24, CR + 0.7), P(-0.17, 214, CR + 0.7), P(-0.17, 218, CR - 0.6)], 0.42, 8, [0.75, 0.7, 0.62]); }
      if (hi) { door(CR, a + 0.3, 134, 3, 5, [0.8, 0.8, 0.8]); door(CR, a - 0.32, 18, 2.6, 4, [0.24, 0.25, 0.27]); }
      // booster attachment struts, forward and aft
      const b = i / 4 * TAU, s = Math.sin(b), c = Math.cos(b); for (const y of [40, 226]) for (const o of [-1, 1]) { beam("metal", [s * (CR - 0.5) + c * o * 7, y, c * (CR - 0.5) - s * o * 7], [s * (BD - BR + 2.4) + c * o * 3.4, y + (y > 100 ? 5 : -5), c * (BD - BR + 2.4) - s * o * 3.4], 1.5, [0.5, 0.5, 0.52]); }
    }
    for (let i = 0; i < 4; i++) for (const [y, h, q] of [[56, 24, 0], [80, 24, 1], [164, 20, 0]]) if ((i + q) % 2 === 0) lathe("hull", 0, 0, [[CR + 0.05, y], [CR + 0.05, y + h]], 14, GRAPH, { a0: dg(i) - 0.36, a1: dg(i) + 0.36 }); // roll pattern
    for (const y of [70, 176, 243]) for (let i = 0; i < 4; i++) { const a = dg(i) - 0.42; at(Math.sin(a) * (CR + 0.2), y, Math.cos(a) * (CR + 0.2), a, () => { box("steel", 0, 0, 0.3, 1.8, 1.6, 1, STEEL); if (hi) tube("metal", [[0, 0.8, 0.6], [0, 0.8, 1.7]], 0.42, 8, DSTEEL); }); }
    // markings
    for (const a of [dg(3) - 0.0, dg(1)]) { decal(0, 0, CR + 0.12, a + 0.36, 206, 16, 92, DC.name, true); }
    for (let i = 0; i < 4; i++) decal(0, 0, CR + 0.14, dg(i) + (i & 1 ? 0.42 : -0.4), 242, 16, 2, DC.sten); for (const a of [dg(0) - 0.02, dg(2)]) decal(0, 0, CR + 0.12, a - 0.4, 188, 13, 13, DC.emblem);
    for (let i = 0; i < 4; i++) decal(0, 0, CR + 0.13, dg(i) + 0.44, 112, 12, 1.5, DC.sten2);
    return G;
  }
  function buildBooster(hi) {
    const S = hi ? 52 : 28; G = {};
    aft(BR, ENG_BOOST, 10.5, 25, S);
    lathe("hull", 0, 0, [[BR, 25], [BR, 80], [BR, 112]], S, WHITE); lathe("hull", 0, 0, [[BR, 112], [BR, 128]], S, [0.76, 0.77, 0.78]); stringers(0, 0, BR, 113, 127, hi ? 64 : 28, 0.6, [0.7, 0.71, 0.73]);
    lathe("hull", 0, 0, [[BR, 128], [BR, 190], [BR, 238]], S, WHITE);
    for (const [y, h, c] of [[24.4, 1.5, ORANGE], [111.4, 1.4, GRAPH], [126.6, 1.4, GRAPH], [237, 1.6, GRAPH]]) bandRing(0, 0, BR, y, h, c, S);
    // ogive nose leaning in toward the core, orange tip
    const N = []; for (let i = 0; i <= 12; i++) { const t = i / 12, r = BR * Math.sqrt(Math.max(0, 1 - Math.pow(t, 1.9))); N.push([Math.max(r, i === 12 ? 0 : 0.6), 240 + t * 44, i > 9 ? ORANGE : i < 2 ? GRAPH : WHITE]); }
    lathe("hull", 0, 0, N, S, WHITE); cyl("metal", 0, 283, 0, 0.5, 290, 8, STEEL, { r1: 0.12 });
    // raceway on the outer side, small lines
    beam("hull", [0, 27, BR + 0.5], [0, 246, BR + 0.5], 1.9, [0.84, 0.84, 0.83], 1.3); for (const o of [-0.75, 0.75]) tube("metal", [[Math.sin(o) * (BR + 0.4), 20, Math.cos(o) * (BR + 0.4)], [Math.sin(o) * (BR + 0.4), 236, Math.cos(o) * (BR + 0.4)]], 0.38, 7, [0.78, 0.75, 0.7]);
    if (hi) for (let y = 34; y < 240; y += 12) box("steel", 0, y, BR + 0.6, 2.4, y + 0.6, 1.5, DSTEEL);
    // four folded grid fins at the shoulder
    for (let i = 0; i < 4; i++) at(0, 226, 0, (i + 0.5) / 4 * TAU, () => {
      box("steel", 0, -2.2, BR + 0.7, 2.6, 2.6, 2.2, DSTEEL);
      at(0, -1.2, BR + 1.7, 0, () => { const W = 9.6, H = 12, z = 0.6, t = 1.25; for (const s of [-1, 1]) { box("metal", s * W / 2, -H, z, 0.45, 0, t, [0.42, 0.43, 0.46]); box("metal", 0, s < 0 ? -H - 0.2 : -0.25, z, W, s < 0 ? -H + 0.25 : 0.2, t, [0.42, 0.43, 0.46]); }
        const n = hi ? 7 : 3; for (let q = -n; q <= n; q++) for (const s of [-1, 1]) { const x0 = q / n * W, X = (y) => x0 + s * (y + H / 2) * 0.8; let ya = -H, yb = 0; const clip = (lim) => { const y = (lim - x0) / (s * 0.8) - H / 2; return y; }; const a = clip(-W / 2), b = clip(W / 2); ya = Math.max(ya, Math.min(a, b)); yb = Math.min(yb, Math.max(a, b)); if (yb - ya > 0.4) beam("metal", [X(ya), ya, z], [X(yb), yb, z], 0.16, [0.5, 0.5, 0.52], t); } });
    });
    // swept stabilising fins at the tail, away from the core (which is toward -z)
    for (const a of [-0.95, 0, 0.95]) at(Math.sin(a) * BR, 0, Math.cos(a) * BR, a, () => { const P = (y, z, x) => [x, y, z], w = 0.75; const o = [[64, -0.4], [20, 12.5], [7, 12.5], [13, -0.4]]; const L = o.map(([y, z]) => P(y, z, -w * (z > 5 ? 0.35 : 1))), R = o.map(([y, z]) => P(y, z, w * (z > 5 ? 0.35 : 1))); quad("hull", R[3], R[2], R[1], R[0], GRAPH); quad("hull", L[0], L[1], L[2], L[3], GRAPH); quad("hull", R[1], R[2], L[2], L[1], ORANGE); quad("hull", L[0], R[0], R[1], L[1], [0.3, 0.31, 0.33]); quad("hull", R[3], L[3], L[2], R[2], [0.2, 0.2, 0.2]); });
    if (hi) { door(BR, 0.5, 116, 2.4, 4, [0.8, 0.8, 0.8]); door(BR, -0.5, 15, 2.2, 3.4, [0.24, 0.25, 0.27]); }
    for (const a of [-1.15, 1.15]) at(Math.sin(a) * (BR + 0.2), 247, Math.cos(a) * (BR + 0.2) * 0.97, a, () => { box("hull", 0, 0, 0, 3.2, 5, 1.6, GRAPH, { t: 0.8 }); for (let q = 0; q < 3; q++) cyl("metal", (q - 1) * 0.9, 1, 1, 0.34, 1.9, 7, [0.1, 0.1, 0.1]); });
    decal(0, 0, BR + 0.12, 0.62, 176, 9.5, 57, DC.name, true); decal(0, 0, BR + 0.12, -0.62, 176, 9.5, 57, DC.name, true); for (const a of [-0.62, 0.62]) { decal(0, 0, BR + 0.12, a, 220, 10, 5, DC.bars); decal(0, 0, BR + 0.12, a, 88, 11, 5.5, DC.num); }
    return G;
  }
  function buildUpper(hi) { // the second stage, from the interstage joint up; its engine hangs inside the interstage
    const S = hi ? 64 : 36; G = {};
    lathe("hull", 0, 0, [[CR - 0.7, INTER - 1], [CR - 0.7, INTER + 40], [CR - 0.7, INTER + 44]], S, WHITE); lathe("hull", 0, 0, [[CR - 0.7, INTER + 44], [CR - 0.7, INTER + 54]], S, [0.76, 0.77, 0.79]); stringers(0, 0, CR - 0.7, INTER + 45, INTER + 53, hi ? 84 : 36, 0.6, [0.7, 0.71, 0.74]); lathe("hull", 0, 0, [[CR - 0.7, INTER + 54], [CR - 0.7, S2_H - 12], [20.2, S2_H]], S, WHITE);
    lathe("metal", 0, 0, [[0, INTER - 1], [CR - 0.7, INTER - 1]], S, [0.3, 0.29, 0.28], { flip: true });
    for (const [y, h, c] of [[INTER, 2, GRAPH], [INTER + 43, 1.4, GRAPH], [INTER + 53.4, 1.4, GRAPH], [S2_H - 13.5, 1.6, TEAL]]) bandRing(0, 0, CR - 0.7, y, h, c, S);
    // service module: radiator panels, windows of the avionics ring, RCS quads
    lathe("hull", 0, 0, [[20.2, S2_H], [20.2, SM_H - 3], [21, SM_H]], S, [0.82, 0.83, 0.84]);
    for (let i = 0; i < 16; i++) at(Math.sin(i / 16 * TAU) * 20.15, S2_H + 3, Math.cos(i / 16 * TAU) * 20.15, i / 16 * TAU, () => { if (i % 4 === 2) { box("steel", 0, 8, 0.6, 3.2, 13, 1.5, STEEL); for (const [x, y] of [[-1.9, 10.5], [1.9, 10.5], [0, 14.2], [0, 6.8]]) cyl("metal", x, y - 0.4, 1, 0.5, y + 0.4, 8, [0.15, 0.15, 0.15]); } else { box("metal", 0, 0, 0.1, 6.4, 24, 0.5, [0.6, 0.62, 0.66]); if (hi) for (let q = 1; q < 8; q++) box("steel", 0, q * 3, 0.3, 6.4, q * 3 + 0.25, 0.4, DSTEEL); } });
    bandRing(0, 0, 20.2, S2_H + 0.4, 1.4, GRAPH, S);
    for (const a of [0.9, 0.9 + Math.PI]) { beam("hull", [Math.sin(a) * CR, INTER, Math.cos(a) * CR], [Math.sin(a) * CR, S2_H - 13, Math.cos(a) * CR], 2.2, [0.85, 0.85, 0.84], 1.5); }
    decal(0, 0, CR - 0.55, dgA(3) + 0.34, INTER + 68, 20, 20, DC.emblem); decal(0, 0, CR - 0.55, dgA(1) + 0.34, INTER + 68, 20, 20, DC.emblem); decal(0, 0, CR - 0.55, dgA(0), INTER + 22, 30, 15, DC.num); decal(0, 0, CR - 0.55, dgA(2), INTER + 22, 30, 15, DC.num);
    // the crewed ship: a flared base, long ogive, dark windward side, cockpit windows, side hatch, small swept strakes
    const N = []; const y0 = SM_H, H = 76; for (let i = 0; i <= 18; i++) { const t = i / 18, r = 21.6 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.75)), 0.62); N.push([Math.max(r, 1.3), y0 + 2 + t * H]); }
    lathe("hull", 0, 0, [[21, y0], [21.6, y0 + 2]], S, GRAPH); lathe("hull", 0, 0, N, S >> 1, WHITE, { a0: dgA(3) + 0.55 - 0.2, a1: dgA(3) + 0.55 + Math.PI + 0.2 }); lathe("hull", 0, 0, N, S >> 1, [0.13, 0.135, 0.15], { a0: dgA(3) + 0.55 + Math.PI + 0.2, a1: dgA(3) + 0.55 + TAU - 0.2 });
    const rAt = (y) => { const t = clamp((y - y0 - 2) / H, 0, 1); return 21.6 * Math.pow(Math.max(0, 1 - Math.pow(t, 1.75)), 0.62); };
    const wa = dgA(3) + 0.55 + Math.PI / 2; for (const [y, h, n, w] of [[y0 + 52, 5, 6, 3.1], [y0 + 38, 2.2, 9, 1.7], [y0 + 28, 2.2, 9, 1.7]]) for (let i = 0; i < n; i++) { const a = wa + (i - (n - 1) / 2) * (w * 1.3 / rAt(y)), r = rAt(y), r1 = rAt(y + h); at(Math.sin(a) * r, y, Math.cos(a) * r, a, () => box("glass", 0, 0, 0, w, h, 0.7, [0.05, 0.08, 0.11]), Math.atan2(r1 - r, h) * 1.0); }
    door(rAt(y0 + 9) - 0.3, ARM_A, y0 + 8, 4.2, 7, [0.9, 0.5, 0.3]); decal(0, 0, rAt(y0 + 20) + 0.7, ARM_A + 0.02, y0 + 18.6, 9, 4.5, DC.port);
    for (const a of [wa - Math.PI / 2 - 0.12, wa + Math.PI / 2 + 0.12]) at(0, 0, 0, a, () => { const r = 20.5, q = [[y0 + 40, r - 4], [y0 + 8, r + 10], [y0 + 2, r + 10], [y0 + 1, r - 1]]; for (const s of [1, -1]) { const P = q.map(([y, z]) => [s * (z > r ? 0.25 : 0.9), y, z]); s > 0 ? quad("hull", P[3], P[2], P[1], P[0], [0.16, 0.165, 0.18]) : quad("hull", P[0], P[1], P[2], P[3], [0.16, 0.165, 0.18]); } });
    // escape spire
    const t0 = y0 + H; lathe("hull", 0, 0, [[2.2, t0 - 3], [1.5, t0 + 3], [1.5, t0 + 11], [0.9, t0 + 13], [0.35, RH - 2], [0, RH]], 16, ORANGE); for (let i = 0; i < 4; i++) { const a = i / 4 * TAU, s = Math.sin(a), c = Math.cos(a); cyl("metal", s * 1.9, t0 + 2, c * 1.9, 0.55, t0 + 5, 8, [0.2, 0.2, 0.2], { r1: 0.3 }); }
    return G;
  }
  const dgA = (i) => (i + 0.5) / 4 * TAU, ARM_A = Math.atan2(TW.x, TW.z); // the hull angle facing the tower
  SP.ARM_A = ARM_A;

  /* ======================= launch tower and arms ======================= */
  const TR = Math.atan2(-TW.x, -TW.z), ARM_L = Math.hypot(TW.x, TW.z); // the tower turned so its +z face looks at the rocket
  const ARMS = [ // height above the island, tip radius it reaches, kind, swing (radians)
    { y: BASE + 140, r: CR + 2, kind: "umb", sw: -1.5 }, { y: BASE + 276, r: CR + 2, kind: "umb", sw: 1.5 }, { y: BASE + 347, r: CR + 1.5, kind: "umb", sw: -1.45 }, { y: BASE + 408, r: 22.5, kind: "umb", sw: 1.45 }, { y: BASE + SM_H + 8, r: 21, kind: "crew", sw: -1.6 }];
  SP.ARMS = ARMS;
  function tower(hi) { // hi: only the fine detail; otherwise the structure
    const h = TW.h, y0 = TW.y0, N = 28, dy = (TW.top - 26 - y0) / N, C = TRED, C2 = [0.74, 0.75, 0.76];
    const wAt = (y) => h + 8 * Math.pow(Math.max(0, 1 - (y - y0) / 110), 1.6);
    at(TW.x, 0, TW.z, TR, () => {
      const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
      if (!hi) {
        for (const [a, b] of cs) { box("conc", a * wAt(y0), y0 - 2, b * wAt(y0), 11, y0 + 3.5, 11, CONC); }
        for (let i = 0; i < N; i++) {
          const y = y0 + i * dy, w0 = wAt(y), w1 = wAt(y + dy), col = Math.floor(i / 4) % 2 ? C2 : C;
          for (let k = 0; k < 4; k++) {
            const a = cs[k], b = cs[(k + 1) % 4], P = (c, w, Y) => [c[0] * w, Y, c[1] * w], mid = (Y, w) => [(a[0] + b[0]) / 2 * w, Y, (a[1] + b[1]) / 2 * w];
            beam("steel", P(a, w0, y), P(a, w1, y + dy), 3.3 - i * 0.045, col); // leg
            beam("steel", P(a, w1, y + dy), P(b, w1, y + dy), 1.5, col, 2); // ring girder
            beam("steel", P(a, w0, y), mid(y + dy, w1), 1.15, col); beam("steel", P(b, w0, y), mid(y + dy, w1), 1.15, col); // K bracing
            const m = (p, q, t) => [lerp(p[0], q[0], t), lerp(p[1], q[1], t), lerp(p[2], q[2], t)], g0 = m(P(a, w0, y), mid(y + dy, w1), 0.5), g1 = m(P(b, w0, y), mid(y + dy, w1), 0.5);
            beam("steel", m(P(a, w0, y), P(a, w1, y + dy), 0.5), g0, 0.6, col); beam("steel", m(P(b, w0, y), P(b, w1, y + dy), 0.5), g1, 0.6, col); beam("steel", g0, g1, 0.6, col); beam("steel", g0, m(P(a, w1, y + dy), mid(y + dy, w1), 0.5), 0.5, col); beam("steel", g1, m(P(b, w1, y + dy), mid(y + dy, w1), 0.5), 0.5, col);
          }
          // work platform with an opening for the lifts and the pipe shaft
          const w = w1 - 0.6, Y = y + dy; for (const [x, z, sx, sz] of [[0, w * 0.68, w * 2, w * 0.64], [0, -w * 0.82, w * 2, w * 0.36], [-w * 0.76, -w * 0.14, w * 0.48, w], [w * 0.8, -w * 0.14, w * 0.4, w]]) box("steel", x, Y - 0.35, z, sx, Y, sz, [0.42, 0.43, 0.45]);
        }
        // lift shafts, stair core, pipe and cable risers
        for (const x of [-4.4, 4.4]) for (const [a, b] of cs) beam("steel", [x + a * 3.6, y0, -4 + b * 3.6], [x + a * 3.6, TW.top - 20, -4 + b * 3.6], 0.6, YEL);
        for (let i = 0; i < 9; i++) { const x = -h + 3.4 + i * 1.7, r = [0.75, 0.75, 0.5, 0.95, 0.5, 0.95, 0.4, 0.6, 0.6][i]; tube("metal", [[x, y0, -h - 1.5], [x, TW.top - 40 - i * 34, -h - 1.5]], r, 8, [[0.85, 0.85, 0.84], [0.8, 0.8, 0.8], [0.3, 0.5, 0.75], [0.88, 0.88, 0.86], [0.8, 0.62, 0.2], [0.86, 0.87, 0.88], [0.7, 0.2, 0.12], [0.6, 0.62, 0.64], [0.6, 0.62, 0.64]][i]); }
        box("steel", h - 5, y0, -h - 1.2, 5, TW.top - 34, 0.7, [0.5, 0.51, 0.53]); // cable tray
        // head: machinery house, slewing hammerhead crane, mast
        const T = TW.top - 26; box("clad", 0, T, -6, 26, T + 11, 20, [0.86, 0.87, 0.88]); box("steel", 0, T + 11, -6, 28, T + 12, 22, DSTEEL); box("win", 8, T + 1, 12, 14, T + 7, 9, WHITE); box("steel", 8, T + 7, 12, 15, T + 7.8, 10, ORANGE);
        const cy = T + 24; lathe("steel", 0, -6, [[5, T + 12], [4, cy - 3], [6, cy - 2.4], [6, cy]], 14, YEL); at(0, cy, -6, 0.5, () => {
          for (const s of [-1, 1]) { beam("steel", [s * 2.6, 0.8, -34], [s * 2.6, 0.8, 66], 0.9, YEL); for (let z = -34; z < 66; z += 8.33) { beam("steel", [s * 2.6, 0.8, z], [0, 7, z + 4.2], 0.5, YEL); beam("steel", [0, 7, z + 4.2], [s * 2.6, 0.8, z + 8.33], 0.5, YEL); } } beam("steel", [0, 7, -30], [0, 7, 62], 0.9, YEL); for (let z = -34; z <= 66; z += 8.33) beam("steel", [-2.6, 0.8, z], [2.6, 0.8, z], 0.45, YEL);
          beam("steel", [0, 0, 0], [0, 22, 0], 2, YEL); beam("steel", [0, 22, 0], [0, 7, 48], 0.35, DSTEEL); beam("steel", [0, 22, 0], [0, 7, -30], 0.35, DSTEEL); box("conc", 0, -7, -30, 8, 0.6, 8, [0.6, 0.6, 0.6]); box("steel", 0, -1.6, 40, 4, 0.2, 5, DSTEEL); beam("steel", [0, -1, 40], [0, -30, 40], 0.22, [0.1, 0.1, 0.1]); box("steel", 0, -33, 40, 2, -30, 1.4, YEL); lamp(0, 23, 0, RED, 9, 1); lamp(0, 2, 66, RED, 7, 1);
        });
        for (const [a, b] of cs) beam("steel", [a * 4, T + 12, -15 + b * 2.4], [0, TW.top + 26, -15], 0.8, C2); cyl("metal", 0, TW.top + 26, -15, 0.8, TW.top + 74, 8, [0.92, 0.92, 0.92], { r1: 0.2 }); lamp(0, TW.top + 74, -15, RED, 12, 1);
        for (let i = 3; i < N; i += 4) for (const [a, b] of cs) lamp(a * (wAt(y0 + i * dy) + 1.6), y0 + i * dy, b * (wAt(y0 + i * dy) + 1.6), RED, 7, 1);
      } else {
        for (let i = 0; i < N; i++) {
          const w = wAt(y0 + (i + 1) * dy) + 0.4, Y = y0 + (i + 1) * dy; rail("steel", [[-w, Y, w], [w, Y, w], [w, Y, -w], [-w, Y, -w], [-w, Y, w]], 1.2, YEL, 4);
          // two stair flights a storey, cabins, valve skids, junction boxes, a lit doorway
          const X = -h + 5; for (const [a, b, z0, z1] of [[0, 0.5, -9, 3], [0.5, 1, 3, -9]]) { const p = [X + (a ? 2.2 : 0), Y - dy + a * dy, z0], q = [X + (a ? 2.2 : 0), Y - dy + b * dy, z1]; for (const s of [-0.9, 0.9]) { beam("steel", [p[0] + s, p[1], p[2]], [q[0] + s, q[1], q[2]], 0.2, DSTEEL, 0.5); beam("steel", [p[0] + s, p[1] + 1.1, p[2]], [q[0] + s, q[1] + 1.1, q[2]], 0.09, YEL); } for (let t = 1; t < 16; t++) box("steel", p[0], lerp(p[1], q[1], t / 16) - 0.06, lerp(p[2], q[2], t / 16), 1.8, lerp(p[1], q[1], t / 16) + 0.06, 0.55, [0.5, 0.5, 0.52]); }
          if (hash(i, 3) < 0.6) { const x = hash(i, 4) * 14 - 3; box("clad", x, Y, 11, 7, Y + 3.2, 4.4, [0.8, 0.82, 0.84]); box("steel", x + 1.5, Y, 13.3, 1, Y + 2.1, 0.12, TEAL); box("win", x - 1.6, Y + 1.2, 13.3, 2, Y + 2.3, 0.12, WHITE); }
          if (hash(i, 5) < 0.7) { const x = hash(i, 6) * 18 - 9; cyl("metal", x, Y, 6, 0.9, Y + 2.6, 9, [0.85, 0.86, 0.88]); tube("metal", [[x, Y + 1.4, 6], [x + 3, Y + 1.4, 6], [x + 3, Y + 1.4, -h]], 0.2, 6, [0.3, 0.45, 0.7]); }
          for (const s of [-1, 1]) { box("steel", s * w * 0.6, Y - 1, w - 0.4, 0.8, Y - 0.4, 0.5, [0.9, 0.9, 0.86]); lamp(s * w * 0.6, Y - 1.3, w - 0.2, WARM, 3.2, 0); } lamp(s1(i) * w * 0.4, Y - 1.3, -w + 2, WARM, 2.6, 0);
          for (let q = 0; q < 9; q++) box("steel", -h + 3.4 + q * 1.7, Y - 0.8, -h - 0.9, 1.3, Y - 0.4, 1, DSTEEL);
        }
      }
    });
  }
  const s1 = (i) => (i & 1 ? 1 : -1);
  /** One swing arm in its own frame: pivot at the origin, the arm lying along +z when connected. */
  function arm(A) {
    G = {}; const L = ARM_L - TW.h - A.r - 1.2, crew = A.kind === "crew", W = crew ? 3.2 : 2.6, H = crew ? 5.4 : 5, col = crew ? [0.88, 0.89, 0.9] : [0.74, 0.75, 0.77], n = Math.round(L / 6.5);
    for (const s of [-1, 1]) for (const y of [0, H]) beam("steel", [s * W, y, 0], [s * W, y, L - (crew ? 9 : 2)], 0.75, col);
    for (let i = 0; i < n; i++) { const z0 = i / n * (L - 2), z1 = (i + 1) / n * (L - 2), d = i & 1; for (const s of [-1, 1]) { beam("steel", [s * W, d ? 0 : H, z0], [s * W, d ? H : 0, z1], 0.42, col); beam("steel", [s * W, 0, z1], [s * W, H, z1], 0.42, col); } beam("steel", [-W, 0, z1], [W, 0, z1], 0.36, col); beam("steel", [-W, H, z1], [W, H, z1], 0.36, col); beam("steel", [-W, H, z0], [W, H, z1], 0.3, col); }
    box("steel", 0, 0.1, L / 2, W * 2, 0.4, L, [0.4, 0.41, 0.43]);
    beam("steel", [0, H + 16, -1], [0, H, L * 0.62], 0.7, col); for (const s of [-1, 1]) beam("steel", [s * W, H, 0], [0, H + 16, -1], 0.9, col); cyl("metal", 0, -3, -1.5, 1.9, H + 17, 12, DSTEEL);
    if (crew) {
      // enclosed walkway and the white room, its bellows against the hatch
      box("clad", 0, 0.4, L * 0.45, W * 1.7, 4.6, L * 0.86, [0.95, 0.96, 0.97]); for (let i = 0; i < 14; i++) for (const s of [-1, 1]) { box("glass", s * W * 0.86, 1.8, 6 + i * (L * 0.055), 0.14, 3.4, 2.6, [0.06, 0.1, 0.14]); lamp(s * W * 0.95, 2.6, 6 + i * (L * 0.055), COOL, 3, 0); }
      box("clad", 0, -0.6, L - 7, 10, 7.6, 10, WHITE); box("steel", 0, 7.6, L - 7, 10.6, 8.2, 10.6, ORANGE); box("metal", 0, 0.6, L - 0.9, 6, 7, 2.4, [0.1, 0.1, 0.11]); for (const s of [-1, 1]) { box("glass", s * 5.05, 2.4, L - 7, 0.14, 5, 6, [0.06, 0.1, 0.14]); lamp(s * 5.3, 6.6, L - 7, WARM, 5, 0); }
      decalFlat([5.12, 3.6, L - 7], [0, 0, -4.2], [0, 1.0, 0], DC.cape);
    } else {
      // propellant and power lines drooping to the hull plate
      for (let i = 0; i < 5; i++) { const x = -1.9 + i * 0.95, P = []; for (let q = 0; q <= 8; q++) { const t = q / 8; P.push([x, 1.1 + (q > 6 ? -(q - 6) * 1.1 + (q === 8 ? 1.6 : 0) : 0), t * (L + 0.8)]); } tube("metal", P, [0.42, 0.42, 0.6, 0.3, 0.3][i], 7, [[0.9, 0.9, 0.9], [0.9, 0.9, 0.9], [0.92, 0.92, 0.9], [0.75, 0.3, 0.1], [0.16, 0.16, 0.17]][i]); }
      box("steel", 0, -1, L - 0.4, 5.6, 4.6, 1.8, STEEL); for (let i = 0; i < 4; i++) box("metal", -1.8 + i * 1.2, 0, L + 0.6, 0.8, 2.6, 0.8, [0.2, 0.2, 0.22]);
    }
    rail("steel", [[-W, H, 0], [-W, H, L - 4]], 1.2, YEL, 6); rail("steel", [[W, H, 0], [W, H, L - 4]], 1.2, YEL, 6); lamp(0, H + 17, -1, AMB, 5, 3); lamp(0, -0.8, L - 2, AMB, 5, 3);
    return G;
  }

  SP._ = { hash, lerp, clamp, smooth, canvas, tex, pause, textures, Buf, B, at, box, beam, lathe, cyl, tube, torus, sphere, quad, decal, decalFlat, rail, lamp, LAMPS, engine, buildCore, buildBooster, buildUpper, tower, arm, TR, ARM_L, begin: () => (G = {}), get G() { return G; }, set G(v) { G = v; },
    C: { WHITE, GRAPH, ORANGE, TEAL, STEEL, DSTEEL, TRED, YEL, CONC, BRICK, RED, WARM, COOL, AMB }, NEAR_D, DETAIL_D };
})(window.RJ);

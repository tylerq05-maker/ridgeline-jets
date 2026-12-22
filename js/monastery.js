/* Ridgeline Jets — the Sky Monastery: a temple complex built round a mountain peak, all code-generated (no model
 * files). It takes the spot the Rocca Altavetta castle used: a prominent summit about 260° from home.
 *
 * Planning (atlas.ensure, right after the giant castles): a ring-and-bearing search like castles-giant.js, then a short
 * climb to the true top; a small "plateau" terrain site levels the summit court and leaves the flanks steep.
 * Layout (built from the real ground at runtime, deterministic): a walled summit court with a five-roofed main hall,
 * two pagodas, a stupa and prayer-wheel galleries; a dozen halls, pagodas and white houses on stone platforms clinging
 * to the flanks 70–560 m lower, with balconies on struts over the drops; a switchback stairway down the front to a
 * gate, stairs and covered bridges linking the ledges; prayer flags strung between roofs, lanterns along the stairs
 * and eaves, bells, smoke, birds and mist.
 * Drawing: far model (~5k triangles, vertex colours, lantern points at night) out to 150 km, on the far-horizon layer
 * beyond the main camera's range; full model (merged per material + instanced lanterns, flags, wheels, bells) within
 * ~8.5 km, built and warmed up when the camera comes within 30 km. A height field rasterised from the solid parts joins
 * RJ.world.ground: jets crash into walls and roofs and can touch down in the summit court. */
(function (RJ) {
  "use strict";
  if (!window.THREE) return;
  const M = (RJ.monastery = { site: null, lm: null });
  const TAU = Math.PI * 2, V3 = RJ.V3;
  // everything below is laid out in design units; SC blows it up to landmark scale (heights and ground included)
  const SC = 1.5, FOOT = 1000, NEAR_D = 8500;
  M.DEF = { id: "skymonastery", name: "Sky Monastery", sub: "Temples, stairways and prayer flags clinging to a mountain peak", icon: "pagoda", r: 6500, xp: 450 };
  if (RJ.atlas && RJ.atlas.DEFS && !RJ.atlas.DEFS.some((d) => d.id === M.DEF.id)) RJ.atlas.DEFS.push(M.DEF);

  const hash = (a, b, c) => { let h = (a * 374761393 + b * 668265263 + (c || 0) * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d); };

  /* ======================= placement ======================= */
  // the mountain: a level court with steep shoulders falling into the natural slopes over 760 m
  const siteOf = (c, elev) => ({ type: "plateau", kind: "skymonastery", id: "skymonastery", x: c.x, z: c.z, r: 205, fall: 760, elev });
  M.plan = function (gen, home, sites) {
    M.site = null;
    const zones = Object.values(gen.zones || {}), nyc = gen.nyc, sfz = gen.sfZone, ev = gen.everest;
    const GC = RJ.gcastles, P = RJ.atlas && RJ.atlas.plan;
    const marks = P ? ["dam", "bridge", "summit", "lake", "arch", "wreck", "lighthouse"].map((k) => P[k]).filter(Boolean) : [];
    const want = 260 * Math.PI / 180, R = FOOT;
    const clear = (x, z) => {
      if (Math.hypot(x, z) < 15000) return false;
      if (nyc && Math.hypot(nyc.cx - x, nyc.cz - z) < nyc.R + R + 6000) return false;
      if (sfz && Math.hypot(sfz.x - x, sfz.z - z) < sfz.R + R + 6000) return false;
      if (ev && Math.hypot(ev.x - x, ev.z - z) < ev.r + R + 3000) return false;
      if (zones.some((zn) => Math.hypot(zn.x - x, zn.z - z) < zn.r + R + 3000)) return false;
      if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < Math.max((s.r || s.len || 0) + (s.fall || 0), s.plain || 0) + R + (s.kind === "apt" ? 4000 : 8000))) return false;
      if (RJ.cities && Object.values(RJ.cities.sites).some((c) => Math.hypot(c.x - x, c.z - z) < 30000 + R)) return false;
      if (GC && Object.values(GC.sites).some((p) => Math.hypot(p.x - x, p.z - z) < 24000)) return false;
      if (marks.some((q) => Math.hypot(q.x - x, q.z - z) < R + 6000)) return false;
      const f = gen.fields(x, z);
      return !(f.him > 0 || f.nyc > 0 || f.sf > 0 || f.snowZ > 0 || f.ash > 0 || f.land < 0.97);
    };
    // 1. every hill in the search fan, climbed to its top (fixed steps: same answer on every machine)
    const cands = [];
    for (let r = 17000; r <= 105000; r += 3500) for (let j = 0; j < 30; j++) {
      const a = want + ((j - 15) / 15) * 1.15 + (r % 7000 ? 0.04 : 0);
      let x = home.x + Math.sin(a) * r, z = home.z - Math.cos(a) * r, h = gen.height(x, z);
      if (h < 500 || h > 2600 || !clear(x, z)) continue;
      for (let st = 320, n = 0; st > 30 && n < 24; n++) {
        let bx = x, bz = z, bh = h;
        for (let k = 0; k < 8; k++) { const b = (k / 8) * TAU, qx = x + Math.cos(b) * st, qz = z + Math.sin(b) * st, qh = gen.height(qx, qz); if (qh > bh) { bx = qx; bz = qz; bh = qh; } }
        if (bh > h) { x = bx; z = bz; h = bh; } else st *= 0.5;
      }
      x = Math.round(x); z = Math.round(z);
      if (h < 700 || h > 2500 || !clear(x, z) || cands.some((c) => Math.hypot(c.x - x, c.z - z) < 300)) continue;
      let ring = 0, lo = 1e9;
      for (let k = 0; k < 12; k++) { const b = (k / 12) * TAU, c = Math.cos(b), q = Math.sin(b); ring += gen.height(x + c * 2400, z + q * 2400); lo = Math.min(lo, gen.height(x + c * 900, z + q * 900)); }
      const prom = h - ring / 12;
      if (prom < 250 || lo < 20) continue;
      cands.push({ x, z, top: h, prom, sc: angDiff(Math.atan2(x - home.x, -(z - home.z)), want) * 0.9 + Math.abs(Math.hypot(x - home.x, z - home.z) - 42000) / 70000 - Math.min(prom, 1000) / 700 });
    }
    cands.sort((p, q) => p.sc - q.sc);
    // 2. the best of them measured as they will really stand: with the site in place and the eroded ranges round it.
    // The peak has to look down on its neighbours.
    let best = null;
    try {
      for (const c of cands.slice(0, 24)) for (const lift of [60, 200]) {
        const elev = Math.round(c.top + lift), site = siteOf(c, elev);
        if (elev > 2600) continue;
        gen.setSites(sites.concat([site]));
        let near = 0, far = 0, foot = 0;
        for (let k = 0; k < 20; k++) {
          const b = (k / 20) * TAU, cs = Math.cos(b), sn = Math.sin(b);
          foot += gen.height(c.x + cs * 750, c.z + sn * 750) / 20;
          for (const q of [1200, 1800, 2500, 3300]) near = Math.max(near, gen.height(c.x + cs * q, c.z + sn * q));
          for (const q of [4300, 5500]) far = Math.max(far, gen.height(c.x + cs * q, c.z + sn * q));
        }
        const drop = elev - foot, dom = elev - near;
        if (dom < 40 || drop < 260) continue;
        const sc = c.sc - Math.min(dom, 450) / 350 - RJ.clamp(elev - far, -300, 300) / 900 + Math.abs(drop - 620) / 700 + (lift > 100 ? 0.1 : 0);
        if (!best || sc < best.sc) best = Object.assign({}, c, { sc, elev, lift, drop, dom, site });
      }
    } finally { gen.setSites([]); }
    if (!best) { console.warn("Sky Monastery: no summit found"); return; }
    best.rot = Math.atan2(home.x - best.x, home.z - best.z); // local +z (the main stair and gate) faces home
    M.site = best;
    sites.push(best.site);
    // villages and towns keep their distance (village.js walks the giant castles' sites)
    if (GC) GC.sites.skymonastery = best;
  };

  /* ======================= procedural textures ======================= */
  let TX = null;
  function canvas(n) { const c = document.createElement("canvas"); c.width = c.height = n; return [c, c.getContext("2d")]; }
  function texOf(c) { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }
  function textures() {
    if (TX) return TX;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    // whitewashed wall, 4 × 4 Tibetan windows per tile (48 m × 56 m); emissive twin with ~55% of the windows lit
    const [wc, w] = canvas(512), [ec, e] = canvas(512);
    w.fillStyle = "#ece6d8"; w.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) { const g = 200 + rnd() * 40 | 0; w.fillStyle = `rgba(${g},${g - 8},${g - 22},0.18)`; w.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 14, 2 + rnd() * 10); }
    e.fillStyle = "#1c1712"; e.fillRect(0, 0, 512, 512); // a little lamplight on the plaster
    for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
      const x = c * 128 + 64, yb = r * 128 + 98; // canvas y grows down: row 0 is the tile's top storey
      if (rnd() < 0.14) continue;
      const tw = 34, bw = 44, h = 54;
      // rain streak below the sill
      const gr = w.createLinearGradient(0, yb, 0, yb + 40); gr.addColorStop(0, "rgba(120,100,80,0.28)"); gr.addColorStop(1, "rgba(120,100,80,0)");
      w.fillStyle = gr; w.fillRect(x - 14, yb, 28, 40);
      // black trapezoid surround, wider at the sill
      w.fillStyle = "#17120f"; w.beginPath(); w.moveTo(x - tw / 2 - 6, yb - h); w.lineTo(x + tw / 2 + 6, yb - h); w.lineTo(x + bw / 2 + 6, yb); w.lineTo(x - bw / 2 - 6, yb); w.fill();
      // painted lintel: red with a white band and a little black cornice
      w.fillStyle = "#1c1410"; w.fillRect(x - 30, yb - h - 14, 60, 5);
      w.fillStyle = "#8c2a1c"; w.fillRect(x - 28, yb - h - 9, 56, 6);
      w.fillStyle = "#d8c08a"; w.fillRect(x - 28, yb - h - 3, 56, 3);
      // the window itself
      w.fillStyle = "#2c2420"; w.fillRect(x - 15, yb - h + 6, 30, h - 12);
      w.fillStyle = "#7a2a1a"; w.fillRect(x - 1.5, yb - h + 6, 3, h - 12); w.fillRect(x - 15, yb - h / 2 - 1, 30, 3);
      if (rnd() < 0.58) { e.fillStyle = rnd() < 0.3 ? "#ffb35a" : "#ffd08a"; e.fillRect(x - 15, yb - h + 6, 30, h - 12); e.fillStyle = "#000"; e.fillRect(x - 1.5, yb - h + 6, 3, h - 12); e.fillRect(x - 15, yb - h / 2 - 1, 30, 3); }
    }
    // timber hall front, one 14 m storey per tile: red columns, lattice windows, a painted beam under the eave
    const [lc, l] = canvas(256), [gc, g2] = canvas(256);
    l.fillStyle = "#5a1a12"; l.fillRect(0, 0, 256, 256); g2.fillStyle = "#1a0c08"; g2.fillRect(0, 0, 256, 256);
    l.fillStyle = "#1d4b4e"; l.fillRect(0, 0, 256, 34); l.fillStyle = "#c99a3c"; l.fillRect(0, 34, 256, 6); l.fillRect(0, 0, 256, 4);
    for (let i = 0; i < 8; i++) { l.fillStyle = i % 2 ? "#d8b45a" : "#a8402a"; l.fillRect(i * 32 + 8, 10, 16, 16); }
    for (let i = 0; i < 2; i++) {
      const x = i * 128 + 20;
      l.fillStyle = "#2a1510"; l.fillRect(x, 58, 92, 128); g2.fillStyle = i ? "#ffc070" : "#ffad58"; g2.fillRect(x + 4, 62, 84, 120);
      for (let u = 0; u <= 6; u++) for (const [q, c] of [[l, "#8a3a22"], [g2, "#201008"]]) { q.fillStyle = c; q.fillRect(x + u * 15, 58, 3, 128); q.fillRect(x, 58 + u * 21, 92, 3); }
      l.fillStyle = "#6e2418"; l.fillRect(x, 192, 92, 50); l.fillStyle = "#8a3524"; l.fillRect(x + 8, 200, 76, 34);
    }
    for (let i = 0; i < 2; i++) { const gd = l.createLinearGradient(i * 128 - 8, 0, i * 128 + 12, 0); gd.addColorStop(0, "#6b1c10"); gd.addColorStop(0.45, "#b03a22"); gd.addColorStop(1, "#5a160c"); l.fillStyle = gd; l.fillRect(i * 128 - 8, 40, 20, 216); }
    // dry-stone masonry: courses of uneven blocks (tile 24 m)
    const [sc, s] = canvas(512);
    s.fillStyle = "#5e5850"; s.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512;) {
      const hh = 18 + rnd() * 16;
      for (let x = -rnd() * 40; x < 512;) {
        const ww = 26 + rnd() * 48, g = 128 + rnd() * 46 | 0, t = rnd() * 16 | 0;
        s.fillStyle = `rgb(${g + t},${g + 4},${g - 8 - t})`; s.fillRect(x + 2, y + 2, ww - 3, hh - 3);
        s.fillStyle = "rgba(255,255,255,0.08)"; s.fillRect(x + 2, y + 2, ww - 3, 3);
        x += ww;
      }
      y += hh;
    }
    for (let i = 0; i < 1500; i++) { s.fillStyle = `rgba(40,36,30,${0.05 + rnd() * 0.08})`; s.fillRect(rnd() * 512, rnd() * 512, 2 + rnd() * 6, 2 + rnd() * 6); }
    // glazed roof tiles: rolled channels down the slope (tile 6 m along the eave × 6 m up the slope)
    const [rc, q] = canvas(256);
    for (let i = 0; i < 8; i++) {
      const g = q.createLinearGradient(i * 32, 0, i * 32 + 32, 0);
      g.addColorStop(0, "#5a5a5a"); g.addColorStop(0.2, "#d8d8d8"); g.addColorStop(0.5, "#ffffff"); g.addColorStop(0.8, "#bdbdbd"); g.addColorStop(1, "#4a4a4a");
      q.fillStyle = g; q.fillRect(i * 32, 0, 32, 256);
    }
    for (let y = 0; y < 256; y += 32) { q.fillStyle = "rgba(0,0,0,0.35)"; q.fillRect(0, y, 256, 3); q.fillStyle = "rgba(255,255,255,0.15)"; q.fillRect(0, y + 3, 256, 2); }
    // a soft cloud puff for the mist
    const [mc, m] = canvas(128), g = m.createRadialGradient(64, 64, 4, 64, 64, 62);
    g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(0.45, "rgba(255,255,255,0.45)"); g.addColorStop(1, "rgba(255,255,255,0)");
    m.fillStyle = g; m.fillRect(0, 0, 128, 128);
    TX = { lat: texOf(lc), latLit: texOf(gc), wall: texOf(wc), lit: texOf(ec), stone: texOf(sc), roof: texOf(rc), mist: new THREE.CanvasTexture(mc) };
    return TX;
  }

  /* ======================= geometry kit ======================= */
  // world-metre UV scale per material: [along, up]
  const SU = { wall: [48 / SC, 56 / SC], lat: [14, 14], stone: [24 / SC, 24 / SC], roof: [6, 6], wood: [12, 12], trim: [12, 12], gold: [8, 8] };
  // far model: one vertex-coloured buffer; these tint each material's vertex colour to its textured look
  const FAR_TINT = { wall: [0.8, 0.77, 0.7], lat: [0.36, 0.13, 0.09], stone: [0.55, 0.53, 0.5], roof: [0.95, 0.95, 0.95], wood: [1, 1, 1], trim: [1, 1, 1], gold: [0.9, 0.66, 0.24] };
  const KEYS = ["wall", "lat", "stone", "roof", "wood", "trim", "gold"];
  let B = null, LO = false, VB = 0;
  const _n = [0, 0, 0];
  function begin(lo) { LO = lo; B = {}; for (const k of KEYS.concat(["far"])) B[k] = { p: [], n: [], c: [], u: [] }; }
  function push(key, p, n, c, uv) {
    const b = LO ? B.far : B[key];
    b.p.push(p[0], p[1], p[2]); b.n.push(n[0], n[1], n[2]);
    if (LO) { const t = FAR_TINT[key]; b.c.push(c[0] * t[0], c[1] * t[1], c[2] * t[2]); return; }
    b.c.push(c[0], c[1], c[2]);
    if (uv) { b.u.push(uv[0], uv[1]); return; }
    const S = SU[key];
    if (Math.abs(n[1]) > 0.65) b.u.push(p[0] / S[0], p[2] / S[0]);
    else { const l = Math.hypot(n[0], n[2]) || 1; b.u.push((-p[0] * n[2] / l + p[2] * n[0] / l) / S[0], (p[1] - VB) / S[1]); }
  }
  function nrm(a, b, c) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z) || 1;
    return [x / l, y / l, z / l];
  }
  /** A flat quad; `out` (a point or direction) flips it to face away from the inside. */
  function quad(key, a, b, c, d, col, out) {
    let n = nrm(a, b, d);
    if (out) { const cx = (a[0] + c[0]) / 2, cy = (a[1] + c[1]) / 2, cz = (a[2] + c[2]) / 2; const o = out.dir ? out.dir : [cx - out[0], cy - out[1], cz - out[2]]; if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) { const t = b; b = d; d = t; n = [-n[0], -n[1], -n[2]]; } }
    push(key, a, n, col); push(key, b, n, col); push(key, c, n, col);
    push(key, a, n, col); push(key, c, n, col); push(key, d, n, col);
  }
  /** Frame for a building: local (x, z) → monastery coordinates. */
  const Fr = (cx, cz, rot) => { const c = Math.cos(rot), s = Math.sin(rot); return (x, z, y) => [cx + x * c + z * s, y, cz - x * s + z * c]; };
  /** A box with straight or battered sides (half sizes at the bottom and top), optional top. */
  function block(key, F, hw0, hd0, hw1, hd1, y0, y1, col, cap = true, cx = 0, cz = 0) {
    const bt = [F(cx - hw0, cz - hd0, y0), F(cx + hw0, cz - hd0, y0), F(cx + hw0, cz + hd0, y0), F(cx - hw0, cz + hd0, y0)];
    const tp = [F(cx - hw1, cz - hd1, y1), F(cx + hw1, cz - hd1, y1), F(cx + hw1, cz + hd1, y1), F(cx - hw1, cz + hd1, y1)];
    const ctr = F(cx, cz, (y0 + y1) / 2);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; quad(key, bt[i], bt[j], tp[j], tp[i], col, ctr); }
    if (cap) quad(key, tp[0], tp[1], tp[2], tp[3], col, { dir: [0, 1, 0] });
    if (LO && key === "lat") for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (const q of [-0.45, 0.45]) K.lan.push(F(cx + (u || q) * hw0 * 1.02, cz + (v || q) * hd0 * 1.02, (y0 + y1) / 2)); // lit windows, seen from afar
  }
  /** A square-section beam between two points. */
  function beam(key, p0, p1, w, col, h) {
    h = h || w;
    const d = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= L; d[1] /= L; d[2] /= L;
    let s = Math.abs(d[1]) > 0.98 ? [1, 0, 0] : [-d[2], 0, d[0]]; const sl = Math.hypot(s[0], s[2]) || 1; s = [s[0] / sl, 0, s[2] / sl];
    const u = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]];
    const cs = [[1, 1], [1, -1], [-1, -1], [-1, 1]], at = (p, k) => [p[0] + s[0] * cs[k][0] * w / 2 + u[0] * cs[k][1] * h / 2, p[1] + s[1] * cs[k][0] * w / 2 + u[1] * cs[k][1] * h / 2, p[2] + s[2] * cs[k][0] * w / 2 + u[2] * cs[k][1] * h / 2];
    const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2];
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; quad(key, at(p0, k), at(p0, j), at(p1, j), at(p1, k), col, mid); }
  }
  const _m4 = new THREE.Matrix4(), _m3 = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
  /** Append a three.js geometry (lathe, sphere…) placed at (x, y, z). */
  function addGeo(key, geo, x, y, z, col, sx = 1, sy = 1, sz = 1) {
    _m4.makeScale(sx, sy, sz).setPosition(x, y, z); _m3.getNormalMatrix(_m4);
    const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, n = I ? I.count : P.count;
    for (let i = 0; i < n; i++) {
      const k = I ? I.getX(i) : i;
      _v.fromBufferAttribute(P, k).applyMatrix4(_m4); _w.fromBufferAttribute(N, k).applyMatrix3(_m3).normalize();
      push(key, [_v.x, _v.y, _v.z], [_w.x, _w.y, _w.z], col);
    }
    geo.dispose();
  }
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(p[0], p[1])), seg);

  /* ---------------- roofs ---------------- */
  /** Hipped roof with concave slopes and upturned corners; o: { F, a, b, y, H, lift, col }. Returns eave corner points. */
  function roof(o) {
    const { F, a, b } = o, rx = Math.max(0, a - b), nt = LO ? 2 : 10, nu = LO ? 2 : 6, flare = 0.07, th = Math.max(1.2, b * 0.05);
    const surf = (side, t, u, dy) => {
      let ex, ez, qx, qz;
      if (side === 0) { ex = t * a; ez = b; qx = t * rx; qz = 0; }
      else if (side === 1) { ex = -t * a; ez = -b; qx = -t * rx; qz = 0; }
      else if (side === 2) { ex = a; ez = -t * b; qx = rx; qz = 0; }
      else { ex = -a; ez = t * b; qx = -rx; qz = 0; }
      const ct = Math.pow(Math.abs(t), 4) * (1 - u), fl = 1 + flare * ct;
      const x = (ex + (qx - ex) * u) * fl, z = (ez + (qz - ez) * u) * fl;
      return F(x, z, o.y + o.H * Math.pow(u, 1.7) + o.lift * ct * (1 - u) + (dy || 0));
    };
    const slope = Math.hypot(b, o.H);
    for (let side = 0; side < 4; side++) {
      const half = side < 2 ? a : b, G = [];
      for (let i = 0; i <= nt; i++) { G.push([]); for (let j = 0; j <= nu; j++) G[i].push(surf(side, -1 + (2 * i) / nt, j / nu)); }
      const N = (i, j) => {
        const i0 = Math.max(0, i - 1), i1 = Math.min(nt, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nu, j + 1);
        const dt = [G[i1][j][0] - G[i0][j][0], G[i1][j][1] - G[i0][j][1], G[i1][j][2] - G[i0][j][2]];
        const du = [G[i][j1][0] - G[i][j0][0], G[i][j1][1] - G[i][j0][1], G[i][j1][2] - G[i][j0][2]];
        let n = [du[1] * dt[2] - du[2] * dt[1], du[2] * dt[0] - du[0] * dt[2], du[0] * dt[1] - du[1] * dt[0]];
        const l = Math.hypot(n[0], n[1], n[2]) || 1; n = [n[0] / l, n[1] / l, n[2] / l];
        if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
        return n;
      };
      const col = (j) => { const k = 0.82 + 0.18 * (j / nu); return [o.col[0] * k, o.col[1] * k, o.col[2] * k]; };
      const uv = (i, j) => [((-1 + (2 * i) / nt) * half) / 6, ((j / nu) * slope) / 6];
      for (let i = 0; i < nt; i++) for (let j = 0; j < nu; j++) {
        const A = [i, j], Bq = [i + 1, j], C = [i + 1, j + 1], D = [i, j + 1];
        let tri1 = [A, Bq, C], tri2 = [A, C, D];
        const gn = nrm(G[A[0]][A[1]], G[Bq[0]][Bq[1]], G[C[0]][C[1]]);
        if (gn[1] < 0) { tri1 = [A, C, Bq]; tri2 = [A, D, C]; }
        for (const tr of [tri1, tri2]) for (const [ii, jj] of tr) push("roof", G[ii][jj], N(ii, jj), col(jj), uv(ii, jj));
      }
      if (LO) continue;
      // fascia board along the eave and a dark soffit under the overhang
      const out = { dir: [0, 0, 0] };
      for (let i = 0; i < nt; i++) {
        const t0 = -1 + (2 * i) / nt, t1 = t0 + 2 / nt, p0 = surf(side, t0, 0), p1 = surf(side, t1, 0), q0 = surf(side, t0, 0, -th), q1 = surf(side, t1, 0, -th);
        const r0 = surf(side, t0, 0.32, -th), r1 = surf(side, t1, 0.32, -th), c = F(0, 0, o.y);
        out.dir = [(p0[0] + p1[0]) / 2 - c[0], 0, (p0[2] + p1[2]) / 2 - c[2]];
        quad("wood", p0, p1, q1, q0, [0.32, 0.08, 0.06], out);
        quad("wood", q0, q1, r1, r0, [0.2, 0.1, 0.07], { dir: [0, -1, 0] });
      }
    }
    const top = o.y + o.H, rc = [o.col[0] * 0.75, o.col[1] * 0.75, o.col[2] * 0.75];
    if (rx > 0 && !LO) {
      beam("roof", F(-rx - 1, 0, top + 0.6), F(rx + 1, 0, top + 0.6), th * 2.2, rc, th * 2);
      // gold horns curling up off both ends of the ridge
      for (const sg of [-1, 1]) { beam("gold", F(sg * (rx + 1), 0, top + 1), F(sg * (rx + th * 3), 0, top + th * 4), th * 1.4, [1, 1, 1]); beam("gold", F(sg * (rx + th * 3), 0, top + th * 4), F(sg * (rx + th * 2), 0, top + th * 6.5), th, [1, 1, 1]); }
    }
    // hip ridges
    if (!LO) for (const [side, t] of [[0, 1], [0, -1], [1, 1], [1, -1]]) for (let k = 0; k < 4; k++) beam("roof", surf(side, t, k / 4, 0.3), surf(side, t, (k + 1) / 4, 0.3), th * 1.1, rc);
    const corners = [];
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) corners.push(F(sx * a * (1 + flare), sz * b * (1 + flare), o.y + o.lift - th));
    for (const c of corners) K.lan.push([c[0], c[1] - 9 - th * 2, c[2]]);
    if (!LO) {
      for (const c of corners) { K.bells.push([c[0], c[1] - 1, c[2], th * 1.1]); beam("wood", [c[0], c[1] + 0.5, c[2]], [c[0], c[1] - 7 - th * 2, c[2]], 0.35, DARKW); }
      // lanterns hung along the long eaves
      const n = Math.floor((2 * a) / 26);
      for (let i = 1; i < n; i++) for (const side of [0, 1]) { const p = surf(side, -1 + (2 * i) / n, 0, -th); K.lan.push([p[0], p[1] - 5, p[2]]); beam("wood", p, [p[0], p[1] - 3.5, p[2]], 0.35, DARKW); }
    }
    return { top, corners, rx };
  }
  /** Gold spire: stacked rings, a parasol and a jewel. */
  function finial(x, y, z, h, r) {
    const P = [[0, 0], [r * 1.2, 0], [r * 1.2, h * 0.04], [r * 0.6, h * 0.08], [r * 0.95, h * 0.18], [r * 0.95, h * 0.26], [r * 0.45, h * 0.32], [r * 0.6, h * 0.36], [r * 0.38, h * 0.4], [r * 0.52, h * 0.44], [r * 0.32, h * 0.48], [r * 0.45, h * 0.52], [r * 0.26, h * 0.56], [r * 0.38, h * 0.6], [r * 0.2, h * 0.64], [r * 1.0, h * 0.72], [r * 0.15, h * 0.75], [r * 0.4, h * 0.82], [r * 0.28, h * 0.9], [r * 0.08, h * 0.95], [0, h]];
    addGeo("gold", LO ? lathe([[r * 1.2, 0], [r * 0.5, h * 0.4], [0, h]], 4) : lathe(P, 14), x, y, z, [1, 1, 1]);
    if (!LO) K.flagTop.push([x, y + h * 0.7, z]);
  }

  /* ---------------- buildings ---------------- */
  const WHITE = [0.8, 0.79, 0.77], PENBEY = [0.33, 0.08, 0.06], OCHRE = [0.78, 0.52, 0.16], RED = [0.44, 0.1, 0.065], TEAL = [0.12, 0.31, 0.32], GOLDR = [0.88, 0.62, 0.18], STONE = [0.6, 0.55, 0.48], PAVE = [0.62, 0.58, 0.52];
  const WOOD = [0.42, 0.1, 0.07], DARKW = [0.26, 0.12, 0.07];
  /** Tiered temple hall: whitewashed walls with windows, a dark red frieze, `tiers` upturned roofs, gold finial. */
  function hall(o) {
    const F = Fr(o.cx, o.cz, o.rot), tap = 0.035, bandH = Math.max(5, o.hd * 0.12);
    VB = o.y0;
    block("wall", F, o.hw, o.hd, o.hw * (1 - tap), o.hd * (1 - tap), o.y0, o.y0 + o.wallH, WHITE, false);
    let w = o.hw * (1 - tap) + 1.2, d = o.hd * (1 - tap) + 1.2, y = o.y0 + o.wallH;
    block("trim", F, w, d, w, d, y - 1, y + bandH, o.band || PENBEY, false);
    block("trim", F, w + 0.6, d + 0.6, w + 0.6, d + 0.6, y - 2.6, y - 1, OCHRE, false);
    // gilded mirrors on the frieze
    if (!LO) for (const [sz, half, ax] of [[1, w, 0], [-1, w, 0], [1, d, 1], [-1, d, 1]]) {
      const n = Math.max(2, Math.floor(half / 14));
      for (let i = 0; i < n; i++) {
        const u = -half + ((i + 0.5) * 2 * half) / n, r = bandH * 0.3, yc = y + bandH * 0.45;
        const off = (ax ? w : d) + 0.25;
        const pts = ax ? [[sz * off, u - r], [sz * off, u + r]] : [[u - r, sz * off], [u + r, sz * off]];
        const a = F(pts[0][0], pts[0][1], yc - r), b2 = F(pts[1][0], pts[1][1], yc - r), c = F(pts[1][0], pts[1][1], yc + r), dd = F(pts[0][0], pts[0][1], yc + r);
        quad("gold", a, b2, c, dd, [1, 1, 1], F(0, 0, yc));
      }
    }
    y += bandH;
    const tiers = o.tiers, story = o.story || 14;
    let info = null;
    for (let i = 0; i < tiers; i++) {
      const over = Math.max(8, d * 0.22), a = w + over, b = d + over, H = b * (o.pitch || 0.42);
      info = roof({ F, a, b, y, H, lift: b * 0.17, col: o.roofCol });
      if (i === tiers - 1) break;
      // next drum stands on this roof's slope
      const w2 = w * 0.68, d2 = d * 0.68, u = 1 - d2 / b, base = y + H * Math.pow(u, 1.7) - 2;
      w = w2; d = d2;
      const dh = story + (i === 0 ? 4 : 0); VB = o.drum === "wall" && i === 0 ? base : base + dh;
      if (o.drum === "wall" && i === 0) block("wall", F, w, d, w, d, base, base + dh, WHITE, false);
      else block("lat", F, w, d, w, d, base, base + dh, WHITE, false);
      block("trim", F, w + 0.5, d + 0.5, w + 0.5, d + 0.5, base + dh - 2, base + dh, OCHRE, false);
      y = base + dh;
    }
    if (info.rx > 0) for (const sg of [-1, 0, 1]) { const p = F(sg * info.rx * 0.8, 0, 0); finial(p[0], info.top, p[2], sg ? o.hd * 0.18 : o.hd * 0.34, (sg ? 0.02 : 0.035) * o.hd + 0.8); }
    else { const p = F(0, 0, 0); finial(p[0], info.top - 1, p[2], o.hd * 0.4, 0.04 * o.hd + 0.8); }
    return info;
  }
  /** Square pagoda: `n` storeys, each with a deep upturned roof, on a stone plinth; gold spire. */
  function pagoda(o) {
    const F = Fr(o.cx, o.cz, o.rot);
    block("stone", F, o.w * 1.45, o.w * 1.45, o.w * 1.35, o.w * 1.35, o.y0 - 6, o.y0 + 6, STONE);
    let y = o.y0 + 6, top = y;
    for (let i = 0; i < o.n; i++) {
      const wi = o.w * (1 - 0.07 * i), dh = o.th * (i === 0 ? 1.4 : 0.62);
      VB = o.white && i === 0 ? y : y + dh;
      if (o.white && i === 0) block("wall", F, wi, wi, wi, wi, y, y + dh, WHITE, false);
      else block("lat", F, wi, wi, wi, wi, y, y + dh, WHITE, false);
      block("trim", F, wi + 0.4, wi + 0.4, wi + 0.4, wi + 0.4, y + dh - 1.8, y + dh, OCHRE, false);
      y += dh;
      const a = wi * 1.62;
      const r = roof({ F, a, b: a, y, H: a * 0.36, lift: a * 0.3, col: o.roofCol });
      top = r.top; y = y + a * 0.36 * Math.pow(1 - (wi * 0.93) / a, 1.7) - 1;
    }
    const c = F(0, 0, 0);
    finial(c[0], top - 2, c[2], o.w * 2.4, o.w * 0.18);
    return top + o.w * 2.4;
  }
  /** Stupa: stepped white terraces, a bell-shaped dome, square harmika and a gold spire of thirteen rings. */
  function stupa(o) {
    const F = Fr(o.cx, o.cz, 0), R = o.R;
    let y = o.y0;
    for (let i = 0; i < 3; i++) { const h = R * 0.16, s = R * (1.25 - i * 0.14); block("trim", F, s, s, s * 0.98, s * 0.98, y - (i ? 0 : 8), y + h, [0.74, 0.72, 0.68]); block("trim", F, s + 0.4, s + 0.4, s + 0.4, s + 0.4, y + h - 1.5, y + h, i === 2 ? GOLDR : PENBEY, false); y += h; }
    const dome = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; dome.push([R * 0.92 * Math.cos(a) * (1 + 0.08 * Math.sin(a * 2)), R * 0.85 * Math.sin(a)]); }
    dome.unshift([R * 0.95, -1]); dome.push([0, R * 0.86]);
    addGeo("trim", lathe(dome, LO ? 8 : 24), o.cx, y, o.cz, [0.76, 0.75, 0.71]);
    // gold band round the dome's shoulder
    addGeo("gold", lathe([[R * 0.93, 0], [R * 0.95, R * 0.06], [R * 0.9, R * 0.1]], LO ? 8 : 24), o.cx, y + R * 0.08, o.cz, [1, 1, 1]);
    y += R * 0.78;
    block("trim", F, R * 0.26, R * 0.26, R * 0.3, R * 0.3, y, y + R * 0.3, [0.74, 0.71, 0.66]);
    block("gold", F, R * 0.34, R * 0.34, R * 0.34, R * 0.34, y + R * 0.3, y + R * 0.36, [1, 1, 1]);
    y += R * 0.36;
    const P = [[0, 0], [R * 0.2, 0]]; for (let i = 0; i < 13; i++) { const k = 1 - i / 15; P.push([R * 0.19 * k, R * (0.05 + i * 0.07)], [R * 0.13 * k, R * (0.08 + i * 0.07)]); }
    P.push([R * 0.38, R * 1.0], [R * 0.06, R * 1.06], [R * 0.14, R * 1.14], [R * 0.02, R * 1.26], [0, R * 1.3]);
    addGeo("gold", LO ? lathe([[R * 0.2, 0], [R * 0.1, R], [0, R * 1.3]], 4) : lathe(P, 14), o.cx, y, o.cz, [1, 1, 1]);
    if (!LO) { K.flagTop.push([o.cx, y + R * 1.05, o.cz]); K.smoke.push([o.cx + R * 1.5, o.y0 + 6, o.cz]); }
    return y + R * 1.3;
  }
  /** Tibetan white house: battered walls with windows, red frieze, flat roof with parapet; maybe a gold pavilion. */
  function house(o) {
    const F = Fr(o.cx, o.cz, o.rot), tap = 0.05;
    VB = o.y0;
    block("wall", F, o.hw, o.hd, o.hw * (1 - tap), o.hd * (1 - tap), o.y0, o.y0 + o.H, WHITE, false);
    const w = o.hw * (1 - tap), d = o.hd * (1 - tap), y = o.y0 + o.H, bh = 7;
    block("trim", F, w + 0.8, d + 0.8, w + 0.8, d + 0.8, y, y + bh, o.band || PENBEY, true);
    block("trim", F, w + 1.2, d + 1.2, w + 1.2, d + 1.2, y + bh, y + bh + 1.4, [0.24, 0.2, 0.17], true);
    if (o.pav) { hall({ cx: o.cx, cz: o.cz - d * 0.2, rot: o.rot, hw: w * 0.36, hd: d * 0.36, y0: y + bh + 1.4, wallH: 10, tiers: 1, roofCol: GOLDR, story: 8 }); }
    if (!LO) { const c = F(w * 0.6, -d * 0.6, y + bh + 1.4); K.smoke.push(c); block("trim", F, 2.5, 2.5, 2.2, 2.2, y + bh, y + bh + 9, [0.8, 0.78, 0.72], true, w * 0.6, -d * 0.6); K.flagTop.push(F(-w * 0.7, d * 0.7, y + bh + 14)); beam("wood", F(-w * 0.7, d * 0.7, y + bh), F(-w * 0.7, d * 0.7, y + bh + 16), 0.9, DARKW); }
    return y + bh;
  }
  /** Open pavilion on four red columns (the great bell hangs in one). */
  function pavilion(o) {
    const F = Fr(o.cx, o.cz, o.rot), s = o.s, h = o.h;
    block("stone", F, s + 4, s + 4, s + 4, s + 4, o.y0 - 2, o.y0 + 2, STONE);
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) block("trim", F, 2.2, 2.2, 2, 2, o.y0 + 2, o.y0 + h, RED, false, x * (s - 3), z * (s - 3));
    block("trim", F, s, s, s, s, o.y0 + h - 4, o.y0 + h, PENBEY, true);
    const r = roof({ F, a: s * 1.5, b: s * 1.5, y: o.y0 + h, H: s * 0.7, lift: s * 0.35, col: o.roofCol || TEAL });
    const c = F(0, 0, 0); finial(c[0], r.top - 1, c[2], s * 0.7, s * 0.06);
    if (o.bell && !LO) {
      // the great bronze bell, 30 m of it
      const bh = h * 0.62, br = s * 0.62;
      addGeo("gold", lathe([[0, -0.5], [br * 0.9, -0.5], [br, 0], [br * 0.95, bh * 0.04], [br * 0.7, bh * 0.2], [br * 0.55, bh * 0.6], [br * 0.5, bh * 0.92], [br * 0.42, bh], [0, bh]], 20), c[0], o.y0 + h - 4 - bh, c[2], [0.55, 0.42, 0.28]);
      beam("wood", F(-s, 0, o.y0 + h - 4), F(s, 0, o.y0 + h - 4), 2.5, DARKW);
    }
  }
  /** Gate: two white pylons with red friezes and a three-roofed archway between them. */
  function gate(o) {
    const F = Fr(o.cx, o.cz, o.rot), s = o.s;
    VB = o.y0;
    for (const sx of [-1, 1]) {
      block("stone", F, s * 0.36, s * 0.3, s * 0.34, s * 0.28, o.y0 - 1, o.y0 + 4, STONE, true, sx * s * 0.72, 0);
      block("wall", F, s * 0.3, s * 0.24, s * 0.27, s * 0.22, o.y0 + 4, o.y0 + s * 0.95, WHITE, false, sx * s * 0.72, 0);
      block("trim", F, s * 0.29, s * 0.23, s * 0.29, s * 0.23, o.y0 + s * 0.95, o.y0 + s * 1.05, PENBEY, true, sx * s * 0.72, 0);
      const Fs = Fr(...F(sx * s * 0.72, 0, 0).filter((_, i) => i !== 1), o.rot);
      roof({ F: Fs, a: s * 0.42, b: s * 0.36, y: o.y0 + s * 1.05, H: s * 0.16, lift: s * 0.08, col: o.roofCol });
    }
    block("trim", F, s * 0.5, s * 0.12, s * 0.5, s * 0.12, o.y0 + s * 0.7, o.y0 + s * 0.92, RED, true);
    block("trim", F, s * 0.52, s * 0.13, s * 0.52, s * 0.13, o.y0 + s * 0.62, o.y0 + s * 0.7, OCHRE, true);
    const r = roof({ F, a: s * 0.7, b: s * 0.24, y: o.y0 + s * 0.92, H: s * 0.16, lift: s * 0.1, col: o.roofCol });
    const c = F(0, 0, 0); finial(c[0], r.top - 1, c[2], s * 0.22, s * 0.03);
    if (!LO) for (const sx of [-1, 1]) K.lan.push(F(sx * s * 0.42, s * 0.2, o.y0 + s * 0.55));
  }
  /** Stone platform: battered retaining walls from below the lowest ground up to `top`. */
  function podium(F, hw, hd, top, bottom, cx = 0, cz = 0) {
    const bat = Math.min(18, (top - bottom) * 0.06);
    block("stone", F, hw + bat, hd + bat, hw, hd, bottom, top, STONE, true, cx, cz);
    if (!LO) block("trim", F, hw + 0.3, hd + 0.3, hw + 0.3, hd + 0.3, top - 2.2, top + 1.6, [0.6, 0.53, 0.43], false, cx, cz);
  }
  /** Wooden balcony on struts, sticking out over the drop. */
  function balcony(F, x0, x1, z0, len, y) {
    const th = 2.4;
    block("wood", F, (x1 - x0) / 2, len / 2, (x1 - x0) / 2, len / 2, y - th, y, DARKW, true, (x0 + x1) / 2, z0 + len / 2);
    if (LO) return;
    const n = Math.max(2, Math.round((x1 - x0) / 14));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      beam("wood", F(x, z0 + len - 1, y), F(x, z0 + len - 1, y + 5), 0.9, WOOD);
      beam("wood", F(x, z0 + len - 2, y - th), F(x, z0 + 0.5, y - th - len * 1.3), 1.4, DARKW);
      beam("wood", F(x, z0 + len * 0.5, y - th), F(x, z0 + 0.5, y - th - len * 0.7), 1.1, DARKW);
      if (i % 2 === 0) K.lan.push(F(x, z0 + len - 1, y + 7));
    }
    beam("wood", F(x0, z0 + len - 1, y + 5), F(x1, z0 + len - 1, y + 5), 0.8, WOOD);
    beam("wood", F(x0, z0 + len - 1, y + 2.4), F(x1, z0 + len - 1, y + 2.4), 0.5, WOOD);
    for (const x of [x0, x1]) beam("wood", F(x, z0, y + 5), F(x, z0 + len - 1, y + 5), 0.8, WOOD);
  }
  /** Stepped stairway along points [x, z, y]: treads, risers, side walls to the ground, parapets, lanterns. */
  function stair(pts, w, gnd, lanterns = true) {
    const T = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], Bp = pts[i + 1], dy = Bp[2] - A[2], n = LO ? 1 : Math.max(1, Math.round(Math.abs(dy) / 1.7));
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n;
        T.push({ a: [A[0] + (Bp[0] - A[0]) * t0, A[1] + (Bp[1] - A[1]) * t0], b: [A[0] + (Bp[0] - A[0]) * t1, A[1] + (Bp[1] - A[1]) * t1], y: LO ? null : A[2] + dy * (k + 0.5) / n, y0: A[2] + dy * t0, y1: A[2] + dy * t1 });
      }
    }
    const side = (t) => { const dx = t.b[0] - t.a[0], dz = t.b[1] - t.a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l * w / 2, dx / l * w / 2]; };
    let lanAcc = 0;
    for (let i = 0; i < T.length; i++) {
      const t = T[i], s = side(t), ya = LO ? t.y0 : t.y, yb = LO ? t.y1 : t.y;
      const pa = [t.a[0] + s[0], ya, t.a[1] + s[1]], pb = [t.b[0] + s[0], yb, t.b[1] + s[1]], qa = [t.a[0] - s[0], ya, t.a[1] - s[1]], qb = [t.b[0] - s[0], yb, t.b[1] - s[1]];
      quad("stone", pa, pb, qb, qa, [0.74, 0.7, 0.63], { dir: [0, 1, 0] });
      // the causeway's sides go down below the ground
      const g = Math.min(gnd(t.a[0], t.a[1]), gnd(t.b[0], t.b[1])) - 6, lowA = Math.min(g, ya - 3), lowB = Math.min(g, yb - 3);
      quad("stone", pa, pb, [pb[0], lowB, pb[2]], [pa[0], lowA, pa[2]], STONE, [(t.a[0] + t.b[0]) / 2, ya, (t.a[1] + t.b[1]) / 2]);
      quad("stone", qa, qb, [qb[0], lowB, qb[2]], [qa[0], lowA, qa[2]], STONE, [(t.a[0] + t.b[0]) / 2, ya, (t.a[1] + t.b[1]) / 2]);
      const nx = T[i + 1];
      if (nx && !LO && Math.abs(nx.y - t.y) > 0.05) {
        const lo = Math.min(nx.y, t.y), hi = Math.max(nx.y, t.y), dirUp = nx.y > t.y ? [t.a[0] - t.b[0], 0, t.a[1] - t.b[1]] : [t.b[0] - t.a[0], 0, t.b[1] - t.a[1]];
        quad("stone", [pb[0], lo, pb[2]], [qb[0], lo, qb[2]], [qb[0], hi, qb[2]], [pb[0], hi, pb[2]], [0.42, 0.39, 0.35], { dir: dirUp });
      }
      lanAcc += Math.hypot(t.b[0] - t.a[0], t.b[1] - t.a[1], 0);
      if (lanterns && lanAcc > 26) { lanAcc = 0; K.lan.push([pb[0], yb + 5.5, pb[2]], [qb[0], yb + 5.5, qb[2]]); }
    }
    if (LO) return;
    // parapets: one sloped wall per path segment on each side
    for (let i = 0; i < pts.length - 1; i++) {
      const A = pts[i], Bp = pts[i + 1], dx = Bp[0] - A[0], dz = Bp[1] - A[1], l = Math.hypot(dx, dz) || 1, sx = -dz / l * (w / 2 + 0.8), sz = dx / l * (w / 2 + 0.8);
      for (const sg of [-1, 1]) beam("stone", [A[0] + sx * sg, A[2] + 1.8, A[1] + sz * sg], [Bp[0] + sx * sg, Bp[2] + 1.8, Bp[1] + sz * sg], 1.6, [0.68, 0.63, 0.56], 3.4);
    }
  }
  /** Covered wooden bridge from a to b ([x, z, y]); stone piers where the ground is in reach. */
  function bridge(a, b, gnd) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), rot = Math.atan2(dx, dz), F = Fr(a[0], a[1], rot), w = 9;
    const n = Math.max(2, Math.round(L / 16)), yAt = (t) => a[2] + (b[2] - a[2]) * t;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const p = [F(-w, L * t0, yAt(t0)), F(w, L * t0, yAt(t0)), F(w, L * t1, yAt(t1)), F(-w, L * t1, yAt(t1))];
      quad("wood", p[0], p[1], p[2], p[3], DARKW, { dir: [0, 1, 0] });
      quad("wood", [p[0][0], p[0][1] - 3, p[0][2]], [p[1][0], p[1][1] - 3, p[1][2]], [p[2][0], p[2][1] - 3, p[2][2]], [p[3][0], p[3][1] - 3, p[3][2]], DARKW, { dir: [0, -1, 0] });
      for (const sx of [-1, 1]) quad("wood", F(sx * w, L * t0, yAt(t0)), F(sx * w, L * t1, yAt(t1)), F(sx * w, L * t1, yAt(t1) - 3), F(sx * w, L * t0, yAt(t0) - 3), WOOD, { dir: [F(sx, 0, 0)[0] - a[0], 0, F(sx, 0, 0)[2] - a[1]] });
      // gabled roof
      const ra = F(-w - 3, L * t0, yAt(t0) + 11), rb = F(-w - 3, L * t1, yAt(t1) + 11), rc = F(0, L * t1, yAt(t1) + 16), rd = F(0, L * t0, yAt(t0) + 16);
      const sa = F(w + 3, L * t0, yAt(t0) + 11), sb = F(w + 3, L * t1, yAt(t1) + 11);
      quad("roof", ra, rb, rc, rd, TEAL, { dir: [0, 1, 0] }); quad("roof", sa, sb, rc, rd, TEAL, { dir: [0, 1, 0] });
      if (LO) continue;
      quad("wood", ra, rb, rc, rd, DARKW, { dir: [0, -1, 0] }); quad("wood", sa, sb, rc, rd, DARKW, { dir: [0, -1, 0] });
      for (const sx of [-1, 1]) { beam("wood", F(sx * w, L * t0, yAt(t0)), F(sx * w, L * t0, yAt(t0) + 11), 1.2, WOOD); beam("wood", F(sx * w, L * t0, yAt(t0) + 3.5), F(sx * w, L * t1, yAt(t1) + 3.5), 0.6, WOOD); }
      if (i % 2) K.lan.push(F(0, L * (t0 + t1) / 2, yAt((t0 + t1) / 2) + 9));
      // piers where the ground is near enough below
      const tm = (t0 + t1) / 2, pc = F(0, L * tm, 0), g = gnd(pc[0], pc[2]), yy = yAt(tm) - 3;
      if (i % 2 === 0 && yy - g > 6 && yy - g < 170) block("stone", F, w * 0.7 + (yy - g) * 0.05, 4 + (yy - g) * 0.04, w * 0.7, 4, g - 8, yy, STONE, false, 0, L * tm);
    }
  }

  /* ======================= layout ======================= */
  let K = null; // near-only decoration anchors collected while building
  /** Plan the ledges, stairs and bridges from the real ground (deterministic). */
  function layout(s) {
    const gen = RJ.world.gen, F = Fr(0, 0, 0);
    const c = Math.cos(s.rot), sn = Math.sin(s.rot);
    const gnd = (x, z) => gen.height(s.x + (x * c + z * sn) * SC, s.z + (z * c - x * sn) * SC) / SC;
    const E = s.elev / SC, C = E + 14;
    const L = { E, C, gnd, ledges: [], links: [], bridges: [] };
    // court rim: an irregular 18-gon
    L.rim = []; for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, r = 158 + 14 * Math.sin(a * 3 + 1) + 8 * Math.sin(a * 5); L.rim.push([Math.sin(a) * r, Math.cos(a) * r]); }
    L.rimR = (a) => { const i = ((a / TAU) * 18 % 18 + 18) % 18, k = Math.floor(i), f = i - k, p = L.rim[k], q = L.rim[(k + 1) % 18]; return Math.hypot(p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f); };
    // ledge candidates round the flanks, outside the front sector the main stair uses
    const cands = [];
    for (const small of [0, 1]) for (const r of [235, 280, 330, 380, 430, 480, 530, 590]) for (let k = 0; k < 30; k++) {
      const a = (k / 30) * TAU + r * 0.0041 + small * 0.1;
      if (angDiff(a, 0) < 0.42) continue;
      const hw = small ? 15 + hash(k, r, 4) * 7 : 28 + hash(k, r, 1) * 24, hd = small ? 12 + hash(k, r, 5) * 5 : 21 + hash(k, r, 2) * 11, x = Math.sin(a) * r, z = Math.cos(a) * r;
      const Fl = Fr(x, z, a), phw = hw + (small ? 4 : 8), phd = hd + (small ? 7 : 16);
      let gmax = -1e9, gmin = 1e9;
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0], [0, 1], [0, -1], [1, 0], [-1, 0]]) { const p = Fl(u * phw, v * phd, 0); const g = gnd(p[0], p[2]); gmax = Math.max(gmax, g); gmin = Math.min(gmin, g); }
      const top = gmax + 3, drop = C - top, exposed = top - gmin;
      if (drop < 34 || drop > 560 || exposed > (small ? 95 : 125) || exposed < 14) continue;
      cands.push({ small, a, r, x, z, hw, hd, phw, phd, top, bottom: gmin - 12, drop, exposed, sc: exposed * 0.5 + hash(k, r, 3) * 50 + Math.min(drop, 300) * 0.22 });
    }
    cands.sort((p, q) => q.sc - p.sc);
    for (const cd of cands) {
      if (L.ledges.length >= 22) break;
      if (L.ledges.some((o) => Math.hypot(o.x - cd.x, o.z - cd.z) < Math.max(o.phw, o.phd) + Math.max(cd.phw, cd.phd) + (cd.small || o.small ? 22 : 34))) continue;
      // keep a mix of heights: no more than five large and four small per band
      const band = (cd.drop < 110 ? 0 : cd.drop < 210 ? 1 : 2) + cd.small * 3;
      if (L.ledges.filter((o) => o.band === band).length >= (cd.small ? 4 : 5)) continue;
      cd.band = band; L.ledges.push(cd);
    }
    L.ledges.sort((p, q) => p.a - q.a);
    const kinds = ["hall", "house", "pagoda", "house", "hall", "bell", "house", "pagoda", "hall", "house", "house", "hall", "pagoda"];
    const smalls = ["house", "shrine", "pagoda", "house", "stupa", "shrine"];
    let nb = 0, ns = 0; L.ledges.forEach((o, i) => { o.kind = o.small ? smalls[ns++ % smalls.length] : kinds[nb++ % kinds.length]; o.i = i; });
    // main stair: switchbacks down the front from the court rim toward home, ending at the gate
    const pts = []; let side = 1, z = L.rimR(0) - 6;
    pts.push([0, z - 18, C], [0, z, C]);
    const legs = 7;
    for (let k = 0; k < legs; k++) {
      const z1 = z + 62, x0 = k === 0 ? 0 : side * -80, x1 = side * 80;
      const nn = 8;
      for (let i = 1; i <= nn; i++) { const t = i / nn; pts.push([x0 + (x1 - x0) * t, z + (z1 - z) * t, 0]); }
      z = z1; side = -side;
      if (gnd(pts[pts.length - 1][0], pts[pts.length - 1][1]) < E - 470) break;
    }
    const last = pts[pts.length - 1];
    pts.push([last[0] * 0.5, last[1] + 40, 0], [0, last[1] + 80, 0]);
    for (let i = 2; i < pts.length; i++) pts[i][2] = gnd(pts[i][0], pts[i][1]) + 1.5;
    // smooth, but never sink into the ground and never climb back up on the way down
    for (let it = 0; it < 3; it++) for (let i = 2; i < pts.length - 1; i++) pts[i][2] = Math.max(gnd(pts[i][0], pts[i][1]) + 1, (pts[i - 1][2] + pts[i][2] + pts[i + 1][2]) / 3);
    for (let i = 2; i < pts.length; i++) pts[i][2] = Math.min(pts[i][2], pts[i - 1][2]);
    L.main = pts;
    // landings at the switchback corners
    L.landings = []; for (let i = 3; i < pts.length - 3; i++) if ((i - 2) % 8 === 0) L.landings.push(pts[i]);
    const end = pts[pts.length - 1];
    L.gate = { x: end[0], z: end[1], y: end[2] };
    // each ledge is linked up toward the court, or to a higher neighbour, by a stair (two legs when it is steep)
    for (const o of L.ledges) {
      const Fl = Fr(o.x, o.z, o.a), inner = Fl(0, -o.phd + 2, 0);
      const ra = Math.atan2(inner[0], inner[2]), rr = L.rimR(ra) - 4;
      let tx = Math.sin(ra) * rr, tz = Math.cos(ra) * rr, ty = C;
      const up = L.ledges.filter((q) => q !== o && q.top > o.top + 25 && Math.hypot(q.x - o.x, q.z - o.z) < 260).sort((p, q) => Math.hypot(p.x - o.x, p.z - o.z) - Math.hypot(q.x - o.x, q.z - o.z))[0];
      if (up && Math.hypot(up.x - o.x, up.z - o.z) < Math.hypot(tx - inner[0], tz - inner[2]) * 0.8) { const Fu = Fr(up.x, up.z, up.a), e = Fu(up.phw - 4, 0, 0); tx = e[0]; tz = e[2]; ty = up.top; }
      const run = Math.hypot(tx - inner[0], tz - inner[2]), rise = ty - o.top, legsN = rise / run > 0.75 ? 2 : 1;
      const P = [[inner[0], inner[2], o.top]];
      if (legsN === 2) { const mx = (inner[0] + tx) / 2, mz = (inner[2] + tz) / 2, px = -(tz - inner[2]) / run, pz = (tx - inner[0]) / run, off = 70 * (o.i % 2 ? 1 : -1); P.push([mx + px * off, mz + pz * off, 0]); }
      P.push([tx, tz, ty]);
      const Q = [P[0]];
      for (let k = 0; k < P.length - 1; k++) { const A = P[k], Bp = P[k + 1], n = Math.max(2, Math.round(Math.hypot(Bp[0] - A[0], Bp[1] - A[1]) / 12)); for (let i = 1; i <= n; i++) Q.push([A[0] + (Bp[0] - A[0]) * i / n, A[1] + (Bp[1] - A[1]) * i / n, 0]); }
      Q[Q.length - 1][2] = ty;
      for (let i = 1; i < Q.length - 1; i++) Q[i][2] = Math.max(gnd(Q[i][0], Q[i][1]) + 1.2, o.top + (ty - o.top) * (i / (Q.length - 1)) - 40);
      for (let it = 0; it < 2; it++) for (let i = 1; i < Q.length - 1; i++) Q[i][2] = Math.max(gnd(Q[i][0], Q[i][1]) + 0.8, (Q[i - 1][2] + Q[i][2] + Q[i + 1][2]) / 3);
      for (let i = 1; i < Q.length; i++) Q[i][2] = Math.max(Q[i][2], Q[i - 1][2]); // climbs all the way up
      Q[Q.length - 1][2] = Math.max(Q[Q.length - 1][2], ty);
      L.links.push(Q);
    }
    // covered bridges between neighbouring ledges at similar heights across a gap
    for (let i = 0; i < L.ledges.length; i++) for (const st of [1, 2]) {
      const o = L.ledges[i], q = L.ledges[(i + st) % L.ledges.length], d = Math.hypot(o.x - q.x, o.z - q.z);
      if (o === q || d > 260 || d < 60 || Math.abs(o.top - q.top) > d * 0.35 || L.bridges.length >= 6) continue;
      const Fo = Fr(o.x, o.z, o.a), Fq = Fr(q.x, q.z, q.a);
      const ea = Fo(o.phw * (angDiff(q.a, o.a + 0.01) < angDiff(q.a, o.a - 0.01) ? 1 : -1), 0, 0), eb = Fq(q.phw * (angDiff(o.a, q.a + 0.01) < angDiff(o.a, q.a - 0.01) ? 1 : -1), 0, 0);
      const mx = (ea[0] + eb[0]) / 2, mz = (ea[2] + eb[2]) / 2;
      if (gnd(mx, mz) > (o.top + q.top) / 2 - 8) continue; // no gap to cross: the ledge stairs serve
      L.bridges.push([[ea[0], ea[2], o.top + 0.5], [eb[0], eb[2], q.top + 0.5]]);
    }
    return L;
  }

  /** Build the whole complex into the current buffers (far or near). */
  function construct(L) {
    const { E, C, gnd } = L, F0 = Fr(0, 0, 0);
    K = { lan: [], bells: [], flagTop: [], smoke: [], wheels: [], flags: [], strings: [], win: [] };
    // ---- summit court: a walled stone platform following the rim ----
    let lowest = 1e9; for (const p of L.rim) lowest = Math.min(lowest, gnd(p[0], p[1]));
    for (let i = 0; i < 18; i++) {
      const p = L.rim[i], q = L.rim[(i + 1) % 18], gp = gnd(p[0], p[1]) - 14, gq = gnd(q[0], q[1]) - 14;
      const op = Math.hypot(p[0], p[1]), oq = Math.hypot(q[0], q[1]), bp = Math.min(30, (C - gp) * 0.12), bq = Math.min(30, (C - gq) * 0.12);
      const P0 = [p[0], C, p[1]], Q0 = [q[0], C, q[1]], P1 = [p[0] * (1 + bp / op), gp, p[1] * (1 + bp / op)], Q1 = [q[0] * (1 + bq / oq), gq, q[1] * (1 + bq / oq)];
      quad("stone", P0, Q0, Q1, P1, STONE, [0, C, 0]);
      quad("stone", P0, Q0, [0, C, 0], [0, C, 0], PAVE, { dir: [0, 1, 0] });
      if (!LO && i !== 0 && i !== 17) {
        // parapet with merlons and lanterns
        beam("trim", [p[0] * 1.005, C + 2.5, p[1] * 1.005], [q[0] * 1.005, C + 2.5, q[1] * 1.005], 2.6, [0.7, 0.67, 0.6], 5);
        beam("trim", [p[0] * 1.01, C + 5.2, p[1] * 1.01], [q[0] * 1.01, C + 5.2, q[1] * 1.01], 3, PENBEY, 1.2);
        K.lan.push([p[0] * 1.01, C + 9, p[1] * 1.01]);
        // a prayer-flag pole on every other corner
        if (i % 2 === 0) { beam("wood", [p[0] * 0.98, C, p[1] * 0.98], [p[0] * 0.98, C + 42, p[1] * 0.98], 1.2, DARKW); K.flagTop.push([p[0] * 0.98, C + 41, p[1] * 0.98]); K.rimPoles = (K.rimPoles || []).concat([[p[0] * 0.98, C + 41, p[1] * 0.98]]); }
      }
    }
    // a lower terrace skirting the court on the sides and back
    // ---- the main hall ----
    const hallF = Fr(0, -24, 0);
    podium(hallF, 88, 64, C + 12, C - 4);
    // front steps up onto the hall podium
    if (!LO) for (let i = 0; i < 6; i++) block("stone", hallF, 30, 3, 30, 3, C - 2, C + 2 * i + 2, [0.74, 0.7, 0.63], true, 0, 64 + (6 - i) * 4);
    const H1 = hall({ cx: 0, cz: -30, rot: 0, hw: 72, hd: 50, y0: C + 12, wallH: 74.7, tiers: 4, pitch: 0.46, roofCol: RED, story: 14, drum: "wall" });
    // gilded porch roof over the entrance
    const porchF = Fr(0, 30, 0);
    if (!LO) for (const sx of [-1, -0.33, 0.33, 1]) block("trim", porchF, 2.4, 2.4, 2.2, 2.2, C + 12, C + 40, RED, false, sx * 34, 8);
    roof({ F: porchF, a: 44, b: 16, y: C + 40, H: 9, lift: 4, col: GOLDR });
    // prayer-wheel galleries along the hall's flanks
    for (const sx of [-1, 1]) {
      const gF = Fr(sx * 104, -10, 0);
      block("stone", gF, 9, 40, 9, 40, C - 2, C + 2, PAVE);
      block("trim", gF, 2, 40, 2, 40, C + 2, C + 13, PENBEY, false, sx * 5.5, 0);
      roof({ F: Fr(sx * 104, -10, Math.PI / 2), a: 46, b: 11, y: C + 13, H: 5, lift: 2.5, col: TEAL });
      if (!LO) for (let k = 0; k < 12; k++) K.wheels.push([sx * 104 - sx * 1.5, C + 2, -10 - 36 + k * 6.5]);
    }
    // two pagodas and the stupa on the court
    const pg1 = pagoda({ cx: -112, cz: 70, rot: 0.2, w: 15, y0: C, n: 7, th: 31, roofCol: TEAL });
    const pg2 = pagoda({ cx: 104, cz: -88, rot: -0.3, w: 12, y0: C, n: 5, th: 31, roofCol: RED, white: true });
    const stTop = stupa({ cx: 80, cz: 76, y0: C, R: 24 });
    // the incense burner in front of the hall
    if (!LO) { block("trim", F0, 6, 6, 4, 4, C, C + 14, [0.72, 0.7, 0.64], true, 0, 96); K.smoke.push([0, C + 15, 96]); }
    // top-of-stair gate pavilion on the rim
    const rz = L.rimR(0);
    pavilion({ cx: 0, cz: rz - 14, rot: 0, s: 16, y0: C, h: 26, roofCol: RED });
    // ---- the ledges ----
    for (const o of L.ledges) {
      const F = Fr(o.x, o.z, o.a);
      podium(F, o.phw, o.phd, o.top, o.bottom);
      const by = o.top + 1.6;
      if (o.kind === "hall") hall({ cx: o.x, cz: o.z, rot: o.a, hw: o.hw, hd: o.hd * 0.8, y0: by, wallH: 28, tiers: 2 + (o.i % 2), roofCol: o.i % 3 ? TEAL : RED, story: 14, pitch: 0.48 });
      else if (o.kind === "house") house({ cx: o.x, cz: o.z, rot: o.a, hw: o.hw, hd: o.hd * 0.85, y0: by, H: o.small ? 18.7 + 9.33 * (o.i % 2) : 28 + 9.33 * (o.i % 4), pav: !o.small && o.i % 2 === 1, band: o.i % 4 === 2 ? OCHRE : PENBEY });
      else if (o.kind === "pagoda") pagoda({ cx: o.x, cz: o.z, rot: o.a, w: Math.min(o.hw, o.hd) * 0.5, y0: by, n: 5 - (o.i % 2), th: 22, roofCol: o.i % 2 ? RED : TEAL });
      else if (o.kind === "shrine") hall({ cx: o.x, cz: o.z, rot: o.a, hw: o.hw * 0.85, hd: o.hd * 0.75, y0: by, wallH: 9.33, tiers: 2, roofCol: o.i % 2 ? GOLDR : TEAL, story: 9, pitch: 0.5 });
      else if (o.kind === "stupa") stupa({ cx: o.x, cz: o.z, y0: by, R: o.hd * 0.75 });
      else pavilion({ cx: o.x, cz: o.z, rot: o.a, s: Math.min(o.hw, o.hd) * 0.7, y0: by, h: 46, bell: true, roofCol: TEAL });
      balcony(F, -o.phw * 0.7, o.phw * 0.7, o.phd, o.small ? 11 : 20, o.top);
      if (!LO) for (const sx of [-1, 1]) K.lan.push(F(sx * o.phw * 0.95, o.phd * 0.95, o.top + 6));
    }
    // ---- stairs, bridges, landings, gate ----
    stair(L.main, 24, gnd);
    for (const p of L.landings) { const Fl = Fr(p[0], p[1], 0); podium(Fl, 22, 22, p[2] + 0.2, Math.min(gnd(p[0] - 20, p[1]), gnd(p[0] + 20, p[1]), gnd(p[0], p[1] + 20), gnd(p[0], p[1] - 20)) - 10); stupa({ cx: p[0] + Math.sign(p[0]) * 12, cz: p[1], y0: p[2] + 0.2, R: 6 }); }
    for (const Q of L.links) stair(Q, 11, gnd);
    for (const [a, b] of L.bridges) bridge(a, b, gnd);
    gate({ cx: L.gate.x, cz: L.gate.z + 14, rot: 0, y0: L.gate.y, s: 56, roofCol: RED });
    {
      const Fg = Fr(L.gate.x, L.gate.z, 0), g = L.gate;
      let lo = 1e9; for (const x of [-66, 0, 66]) for (const z of [-14, 14, 42]) lo = Math.min(lo, gnd(g.x + x, g.z + z));
      podium(Fg, 64, 26, g.y + 0.2, lo - 10, 0, 14);
    }
    // ---- prayer flags ----
    if (!LO) {
      const top = [0, H1.top + 20, -30];
      for (const p of K.rimPoles || []) K.strings.push([top, p, 0.06]);
      K.strings.push([[-112, pg1 - 60, 70], top, 0.05], [[104, pg2 - 50, -88], top, 0.05], [[80, stTop - 10, 76], top, 0.05]);
      const ledgeTops = K.flagTop.filter((p) => p[1] < C - 20);
      for (const p of ledgeTops) {
        const a = Math.atan2(p[0], p[2]), r = L.rimR(a) - 2, q = [Math.sin(a) * r, C + 30, Math.cos(a) * r];
        K.strings.push([p, q, 0.08]);
      }
      for (const [a, b] of L.bridges) K.strings.push([[a[0], a[2] + 20, a[1]], [b[0], b[2] + 20, b[1]], 0.07]);
    }
  }

  /* ======================= near model ======================= */
  function geoOf(b, uv) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(b.p, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(b.n, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(b.c, 3));
    if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2));
    g.computeBoundingSphere();
    return g;
  }
  function flagMaterial(timeU, dayU) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uT = timeU; sh.uniforms.uDay = dayU;
      sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform float uDay;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * uDay;"); // thin cloth glows with the light behind it
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aWave;\nuniform float uT;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat wv = sin(uT * 4.3 + aWave.w) * 0.8 + sin(uT * 7.1 + aWave.w * 1.7) * 0.35;\ntransformed += aWave.xyz * wv;");
    };
    m.customProgramCacheKey = () => "monastery-flags";
    return m;
  }
  /** Paper lanterns: red with gilt caps by day; at night the flame shows through, brightest in the middle. */
  function lanternMaterial() {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: 0x000000 });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\nfloat lf = abs(dot(normalize(vNormal), normalize(vViewPosition)));\ntotalEmissiveRadiance *= vec3(0.5, 0.22, 0.12) + vec3(0.6, 0.85, 0.9) * lf * lf * lf;"); };
    m.customProgramCacheKey = () => "monastery-lantern";
    return m;
  }
  function spinMaterial(base, timeU) {
    base.onBeforeCompile = (sh) => {
      sh.uniforms.uT = timeU;
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform float uT;")
        .replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\nfloat sa = uT * 1.3, sc = cos(sa), ss = sin(sa);\nobjectNormal.xz = mat2(sc, -ss, ss, sc) * objectNormal.xz;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.xz = mat2(sc, -ss, ss, sc) * transformed.xz;");
    };
    base.customProgramCacheKey = () => "monastery-spin";
    return base;
  }
  function buildNear(lm) {
    const L = lm.L, tx = textures(), grp = new THREE.Group(), s = lm.s;
    grp.name = "monastery"; grp.position.set(s.x, 0, s.z); grp.rotation.y = s.rot; grp.scale.setScalar(SC);
    begin(false); construct(L);
    const mats = lm.mats = {
      wall: new THREE.MeshStandardMaterial({ map: tx.wall, emissiveMap: tx.lit, emissive: new THREE.Color(1, 0.6, 0.28), emissiveIntensity: 0, vertexColors: true, roughness: 0.92 }),
      lat: new THREE.MeshStandardMaterial({ map: tx.lat, emissiveMap: tx.latLit, emissive: new THREE.Color(1, 0.6, 0.28), emissiveIntensity: 0, vertexColors: true, roughness: 0.8 }),
      stone: new THREE.MeshStandardMaterial({ map: tx.stone, emissiveMap: tx.stone, emissive: new THREE.Color(1, 0.52, 0.22), emissiveIntensity: 0, vertexColors: true, roughness: 0.96 }),
      roof: new THREE.MeshStandardMaterial({ map: tx.roof, emissiveMap: tx.roof, emissive: new THREE.Color(1, 0.3, 0.12), emissiveIntensity: 0, vertexColors: true, roughness: 0.55, metalness: 0.15 }),
      wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      trim: new THREE.MeshStandardMaterial({ vertexColors: true, emissive: new THREE.Color(1, 0.45, 0.18), emissiveIntensity: 0, roughness: 0.85 }),
      gold: new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xe2a63e, metalness: 0.75, roughness: 0.3, emissive: 0x3a2206 })
    };
    let tris = 0;
    const solids = [];
    for (const k of KEYS) {
      const b = B[k]; if (!b.p.length) continue;
      const m = new THREE.Mesh(geoOf(b, !!mats[k].map), mats[k]);
      m.castShadow = k !== "gold"; m.receiveShadow = true; m.name = "monastery:" + k;
      grp.add(m); solids.push(b.p); tris += b.p.length / 9;
    }
    const time = (lm.timeU = { value: 0 });
    // lanterns
    const lg = new THREE.SphereGeometry(1.75, 8, 5); lg.scale(1, 1.25, 1);
    { const P = lg.attributes.position, cl = []; for (let i = 0; i < P.count; i++) cl.push(...(Math.abs(P.getY(i)) > 1.6 ? [0.75, 0.5, 0.14] : [0.62, 0.07, 0.035])); lg.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); }
    const lanM = (lm.lanM = lanternMaterial());
    const lan = new THREE.InstancedMesh(lg, lanM, K.lan.length), m4 = new THREE.Matrix4();
    K.lan.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); lan.setMatrixAt(i, m4); });
    lan.name = "monastery:lanterns"; grp.add(lan); tris += (K.lan.length * lg.index.count) / 3;
    // bells
    const bg = lathe([[0, 0], [0.9, 0], [0.62, 0.3], [0.5, 1.1], [0, 1.2]], 8);
    const bells = new THREE.InstancedMesh(bg, new THREE.MeshStandardMaterial({ color: 0xb08040, metalness: 0.7, roughness: 0.4 }), K.bells.length);
    const q = new THREE.Quaternion(), sc = new THREE.Vector3(), pv = new THREE.Vector3();
    K.bells.forEach((p, i) => { m4.compose(pv.set(p[0], p[1] - p[3] * 1.2, p[2]), q, sc.set(p[3], p[3] * 1.4, p[3])); bells.setMatrixAt(i, m4); });
    bells.name = "monastery:bells"; grp.add(bells);
    // prayer wheels (spinning in the vertex shader)
    const wg = new THREE.CylinderGeometry(2.4, 2.4, 6.5, 12, 1); wg.translate(0, 3.6, 0);
    { const P = wg.attributes.position, cl = []; for (let i = 0; i < P.count; i++) { const a = Math.atan2(P.getZ(i), P.getX(i)), st = Math.floor(((a + Math.PI) / TAU) * 12) % 2, y = P.getY(i); const band = y < 1.6 || y > 5.6; cl.push(...(band ? [0.4, 0.08, 0.05] : st ? [0.95, 0.7, 0.25] : [0.6, 0.14, 0.08])); } wg.setAttribute("color", new THREE.Float32BufferAttribute(cl, 3)); }
    const wheels = new THREE.InstancedMesh(wg, spinMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.4 }), time), K.wheels.length);
    K.wheels.forEach((p, i) => { m4.makeTranslation(p[0], p[1], p[2]); wheels.setMatrixAt(i, m4); });
    wheels.name = "monastery:wheels"; grp.add(wheels);
    // prayer flags: five colours in turn along catenaries
    const FC = [[0.12, 0.3, 0.85], [0.92, 0.92, 0.9], [0.85, 0.12, 0.08], [0.1, 0.55, 0.22], [0.95, 0.78, 0.1]];
    const fp = [], fc = [], fw = [];
    K.strings.forEach(([a, b, sag], si) => {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], len = Math.hypot(dx, dy, dz), n = Math.floor(len / 8.5);
      const hl = Math.hypot(dx, dz) || 1, px = -dz / hl, pz = dx / hl;
      const at = (t) => [a[0] + dx * t, a[1] + dy * t - sag * len * 4 * t * (1 - t), a[2] + dz * t];
      for (let i = 0; i < n; i++) {
        const t0 = (i + 0.08) / n, t1 = (i + 0.92) / n, p0 = at(t0), p1 = at(t1), c = FC[i % 5], ph = i * 0.9 + si * 2.3, h = 8;
        const v = [p0, p1, [p1[0], p1[1] - h, p1[2]], [p0[0], p0[1] - h, p0[2]]];
        for (const k of [0, 1, 2, 0, 2, 3]) {
          fp.push(...v[k]); fc.push(...c);
          const amp = k >= 2 ? 2.2 : 0.15; fw.push(px * amp + dx / len * amp * 0.3, amp * 0.25, pz * amp + dz / len * amp * 0.3, ph + (k === 1 || k === 2 ? 0.6 : 0));
        }
      }
    });
    if (fp.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(fp, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(fc, 3)); g.setAttribute("aWave", new THREE.Float32BufferAttribute(fw, 4));
      g.computeVertexNormals(); g.computeBoundingSphere();
      const fm = new THREE.Mesh(g, flagMaterial(time, (lm.dayU = { value: 0.4 }))); fm.name = "monastery:flags"; fm.frustumCulled = false; grp.add(fm); tris += fp.length / 9;
    }
    // mist wisps below the ledges
    lm.mist = [];
    const mm = new THREE.SpriteMaterial({ map: tx.mist, transparent: true, depthWrite: false, opacity: 0.3, fog: true });
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU + hash(i, 5) * 0.3, r = 330 + hash(i, 6) * 360, y = L.E - 260 - hash(i, 7) * 260;
      const sp = new THREE.Sprite(mm); sp.position.set(Math.sin(a) * r, y, Math.cos(a) * r); const k = 240 + hash(i, 8) * 260; sp.scale.set(k * 1.8, k * 0.55, 1);
      sp.userData = { a, r, y, w: 0.004 + hash(i, 9) * 0.006 }; grp.add(sp); lm.mist.push(sp);
    }
    lm.mistM = mm;
    // birds circling above the court
    const bgeo = new THREE.BufferGeometry();
    bgeo.setAttribute("position", new THREE.Float32BufferAttribute([0, 0, 0.6, -3, 0.5, -0.4, 0, 0, -0.6, 0, 0, 0.6, 0, 0, -0.6, 3, 0.5, -0.4], 3));
    const birds = new THREE.InstancedMesh(bgeo, new THREE.MeshBasicMaterial({ color: 0x1a1a1c, side: THREE.DoubleSide }), 9);
    birds.frustumCulled = false; birds.name = "monastery:birds"; grp.add(birds); lm.birds = birds;
    lm.smoke = K.smoke.slice(0, 12);
    lm.tris = Math.round(tris);
    lm.counts = { lanterns: K.lan.length, flags: fp.length / 18, wheels: K.wheels.length, bells: K.bells.length, ledges: L.ledges.length, bridges: L.bridges.length };
    heightField(lm, solids);
    B = null;
    return grp;
  }

  /* ---------------- collision: a max-height field over the solid parts ---------------- */
  function heightField(lm, solids) {
    const s = lm.s, c = Math.cos(s.rot) * SC, sn = Math.sin(s.rot) * SC;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    const wx = (x, z) => s.x + x * c + z * sn, wz = (x, z) => s.z - x * sn + z * c;
    for (const P of solids) for (let i = 0; i < P.length; i += 3) { const X = wx(P[i], P[i + 2]), Z = wz(P[i], P[i + 2]); if (X < x0) x0 = X; if (X > x1) x1 = X; if (Z < z0) z0 = Z; if (Z > z1) z1 = Z; }
    const cell = 6, N = Math.ceil(Math.max(x1 - x0, z1 - z0) / cell) + 2, hf = new Float32Array(N * N).fill(-Infinity);
    const put = (X, Y, Z) => { const i = ((X - x0) / cell) | 0, j = ((Z - z0) / cell) | 0; if (i >= 0 && j >= 0 && i < N && j < N) { const o = j * N + i; if (Y > hf[o]) hf[o] = Y; } };
    for (const P of solids) for (let t = 0; t < P.length; t += 9) {
      const ax = wx(P[t], P[t + 2]), az = wz(P[t], P[t + 2]), bx = wx(P[t + 3], P[t + 5]), bz = wz(P[t + 3], P[t + 5]), cx = wx(P[t + 6], P[t + 8]), cz = wz(P[t + 6], P[t + 8]);
      const ay = P[t + 1] * SC, by = P[t + 4] * SC, cy = P[t + 7] * SC;
      const e = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - ax, cz - az), Math.hypot(cx - bx, cz - bz));
      const k = Math.min(160, Math.ceil(e / (cell * 0.7)) || 1);
      for (let i = 0; i <= k; i++) for (let j = 0; j <= k - i; j++) { const u = i / k, w = j / k; put(ax + (bx - ax) * u + (cx - ax) * w, ay + (by - ay) * u + (cy - ay) * w, az + (bz - az) * u + (cz - az) * w); }
    }
    lm.hf = { hf, N, x0, z0, cell };
  }
  function heightAt(lm, x, z) {
    const H = lm.hf; if (!H) return -Infinity;
    if (x < H.x0 || z < H.z0) return -Infinity;
    const i = ((x - H.x0) / H.cell) | 0, j = ((z - H.z0) / H.cell) | 0;
    if (i >= H.N || j >= H.N) return -Infinity;
    return H.hf[j * H.N + i];
  }

  /* ======================= far model ======================= */
  function buildFar(lm) {
    begin(true); construct(lm.L);
    const g = geoOf(B.far, false);
    lm.farTris = B.far.p.length / 9;
    const s = lm.s;
    lm.farLit = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }); // seen from below: the roofs have no soffits here
    lm.farBasic = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
    // on the far-horizon layer there is no scene fog: blend to the same aerial haze as the distant mountains
    const hz = (lm.haze = { hzK: { value: new THREE.Vector3() }, hzC: { value: new THREE.Color() } });
    lm.farBasic.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, hz);
      sh.fragmentShader = "uniform vec3 hzK; uniform vec3 hzC;\n" + sh.fragmentShader.replace("#include <fog_fragment>", "gl_FragColor.rgb = mix(gl_FragColor.rgb, hzC, hzK);");
    };
    const mesh = new THREE.Mesh(g, lm.farLit); mesh.name = "monastery:far";
    // lanterns as glowing points at night (roof corners and stairs)
    const pts = []; K.lan.forEach((p) => pts.push(p[0], p[1], p[2]));
    B = null;
    const pg = new THREE.BufferGeometry(); pg.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    lm.farPtsM = new THREE.PointsMaterial({ color: 0x000000, size: 2.5, sizeAttenuation: false, fog: false, depthWrite: false, transparent: true });
    const points = new THREE.Points(pg, lm.farPtsM); points.name = "monastery:far-lights";
    const grp = new THREE.Group(); grp.name = "monastery-far"; grp.position.set(s.x, 0, s.z); grp.rotation.y = s.rot; grp.scale.setScalar(SC);
    grp.add(mesh, points); grp.visible = false;
    lm.far = grp; lm.farMesh = mesh; lm.farPts = points;
  }

  /* ======================= runtime ======================= */
  const nightK = () => { const W = RJ.world; let k = 1 - RJ.smooth(-4, 9, W.sunElev); const wx = W.WEATHER && W.env && W.WEATHER[W.env.weather]; if (wx && wx.dark) k = Math.max(k, wx.dark * 0.6); return RJ.clamp(k, 0, 1); };
  const LAMP = new THREE.Color(3, 1.05, 0.28), _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion(), _be = new THREE.Euler(), _bs = new THREE.Vector3(), _bp = new THREE.Vector3();
  async function loadNear(lm) {
    lm.state = 1;
    try {
      await new Promise((r) => setTimeout(r, 0));
      const t0 = performance.now();
      const grp = buildNear(lm);
      lm.buildMs = Math.round(performance.now() - t0);
      grp.visible = false;
      grp.updateMatrixWorld(true);
      if (RJ.warmUp) await RJ.warmUp(grp);
      RJ.world.scene.add(grp);
      lm.group = grp; lm.state = 2;
    } catch (e) { lm.state = 3; console.warn("Sky Monastery failed to build", e); }
  }
  /** Haze between the camera and the monastery: the formula of the world's distant-terrain shader. */
  function haze(lm, cam, d) {
    const W = RJ.world, u = W.farMat && W.farMat.uniforms, K = lm.haze.hzK.value;
    if (!u) return 0;
    const P = u.fogParams.value, Hs = Math.max(P.y, 1), y0 = Math.max(cam.position.y, 0), y1 = lm.L.C * SC, dy = y1 - y0;
    const e0 = Math.exp(-y0 / Hs), e1 = Math.exp(-y1 / Hs), k = Math.abs(dy) < 1 ? e0 : (e0 - e1) * Hs / dy, x = P.x * Math.hypot(d, dy) * Math.max(k, 0);
    K.set(1 - Math.exp(-x * 0.8), 1 - Math.exp(-x * 0.96), 1 - Math.exp(-x * 1.3));
    const q = RJ.smooth(14000, 70000, d) * 0.75; K.set(Math.max(K.x, q), Math.max(K.y, q), Math.max(K.z, q));
    lm.haze.hzC.value.copy(u.fogCol.value);
    return K.y;
  }
  function update(lm, dt, cam) {
    if (!cam) return;
    const W = RJ.world, s = lm.s, d = Math.hypot(cam.position.x - s.x, cam.position.z - s.z);
    lm.dist = d; lm.t = (lm.t || 0) + dt;
    if (!lm.far && d < 150000) { try { buildFar(lm); if (RJ.warmUp) RJ.warmUp(lm.far); W.scene.add(lm.far); } catch (e) { console.warn("Sky Monastery far model failed", e); lm.far = { visible: false }; } }
    if (!lm.state && d < Math.max(30000, W.viewRange * 1.6)) loadNear(lm);
    const camFar = W.camera ? W.camera.far : W.viewRange, night = nightK();
    const nearVis = lm.state === 2 && d < Math.min(NEAR_D, camFar + FOOT);
    if (lm.group) lm.group.visible = nearVis;
    if (lm.farMesh) {
      const show = !nearVis && d < 150000;
      lm.far.visible = show;
      if (show) {
        const back = d - FOOT * 0.5 > camFar * 0.92, layer = back ? W.BACK : 0;
        if (lm.farMesh.layers.mask !== 1 << layer) { lm.farMesh.layers.set(layer); lm.farPts.layers.set(layer); lm.farMesh.material = back ? lm.farBasic : lm.farLit; }
        if (back) {
          const f = haze(lm, cam, d); // 0…1 along the sight line to the court
          lm.farBasic.color.setScalar(0.95 * (1 - night * 0.85));
          lm.farPtsM.opacity = 1 - f * 0.6;
        }
        lm.farPtsM.color.setRGB(1.7, 0.75, 0.22).multiplyScalar(night * (back ? 0.8 : 1));
        lm.farPts.visible = night > 0.05;
      }
    }
    if (nearVis) {
      lm.timeU.value += dt; lm.dayU.value = 0.42 - 0.37 * night;
      lm.mats.wall.emissiveIntensity = night * 1.8; lm.mats.lat.emissiveIntensity = night * 1.5;
      lm.mats.stone.emissiveIntensity = night * 0.09; lm.mats.roof.emissiveIntensity = night * 0.05; lm.mats.trim.emissiveIntensity = night * 0.05; // lantern light on masonry and tiles
      lm.lanM.emissive.copy(LAMP).multiplyScalar(night);
      // mist drifts slowly round the mountain, lit like the sky
      const fc = W.scene.fog ? W.scene.fog.color : null;
      if (fc) lm.mistM.color.copy(fc).multiplyScalar(1.15);
      lm.mistM.opacity = 0.3 * (1 - night * 0.85);
      for (const sp of lm.mist) { const u = sp.userData; u.a += u.w * dt * 0.2; sp.position.set(Math.sin(u.a) * u.r, u.y + Math.sin(lm.t * 0.1 + u.a) * 12, Math.cos(u.a) * u.r); }
      // birds
      const m4 = _bm, q = _bq, e = _be, sc = _bs, p = _bp;
      for (let i = 0; i < 9; i++) {
        const ph = lm.t * (0.05 + hash(i, 11) * 0.03) + i * 0.7, r = 180 + hash(i, 12) * 260, y = lm.L.C + 120 + hash(i, 13) * 200 + Math.sin(lm.t * 0.3 + i) * 15;
        p.set(Math.sin(ph) * r, y, Math.cos(ph) * r);
        e.set(0, ph + Math.PI, 0.35); q.setFromEuler(e);
        const flap = 1 + 0.6 * Math.sin(lm.t * (6 + i) + i);
        m4.compose(p, q, sc.set(2.2, 2.2 * flap, 2.2)); lm.birds.setMatrixAt(i, m4);
      }
      lm.birds.instanceMatrix.needsUpdate = true;
      // incense and chimney smoke
      lm.smokeT = (lm.smokeT || 0) + dt;
      if (d < 6000 && lm.smokeT > 0.35 && RJ.fx && RJ.fx.smoke && lm.smoke.length) {
        lm.smokeT = 0;
        const c = Math.cos(s.rot) * SC, sn = Math.sin(s.rot) * SC, k = (lm.si = ((lm.si || 0) + 1) % lm.smoke.length), q2 = lm.smoke[k];
        RJ.fx.smoke(V3(s.x + q2[0] * c + q2[2] * sn, q2[1] * SC + 2, s.z - q2[0] * sn + q2[2] * c), V3(3, 4, 1), 9, 0.82, 9, 0.35);
      }
    }
    // the name on arrival
    const inR = FOOT + 3500;
    if (d < inR && !lm.shown && RJ.game && RJ.game.mode && RJ.ui && RJ.ui.flash) { lm.shown = true; RJ.ui.flash(M.DEF.name.toUpperCase(), M.DEF.sub, 4); }
    else if (d > inR * 1.6) lm.shown = false;
  }
  M.make = function () {
    const s = M.site, lm = { group: null, s, cx: s.x, cz: s.z, state: 0 };
    lm.L = layout(s);
    lm.marker = V3(s.x, lm.L.C * SC + 420, s.z);
    lm.heightAt = (x, z) => heightAt(lm, x, z);
    lm.update = (dt, cam) => update(lm, dt, cam);
    M.lm = lm;
    return lm;
  };
  /** Positions for tests and "take me to". */
  M.info = () => { const lm = M.lm; return lm && { x: lm.s.x, z: lm.s.z, elev: lm.s.elev, rot: lm.s.rot, C: lm.L.C * SC, state: lm.state, tris: lm.tris, farTris: lm.farTris, buildMs: lm.buildMs, counts: lm.counts, gate: lm.L.gate, ledges: lm.L.ledges.map((o) => [Math.round(o.x), Math.round(o.z), Math.round(o.top), o.kind, Math.round(o.exposed)]) }; };
  /** Local (monastery frame, design units) → world. */
  M.toWorld = (x, y, z) => { const s = M.site, c = Math.cos(s.rot) * SC, sn = Math.sin(s.rot) * SC; return [s.x + x * c + z * sn, y * SC, s.z - x * sn + z * c]; };

  // join the giant castles' planning and building passes (atlas.ensure calls them)
  const GC = RJ.gcastles;
  if (GC) {
    const plan0 = GC.plan, build0 = GC.build;
    GC.plan = function (gen, home, sites) { plan0.apply(this, arguments); try { M.plan(gen, home, sites); } catch (e) { console.warn("Sky Monastery placement failed", e); } };
    GC.build = function (add) { build0.apply(this, arguments); try { if (M.site) add(M.DEF.id, M.make()); } catch (e) { console.warn("Sky Monastery failed", e); } };
  }
})(window.RJ);

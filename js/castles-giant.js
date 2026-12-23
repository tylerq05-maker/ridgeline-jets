/* Ridgeline Jets — the giant castles: nine colossal fortresses, 1.2 to 2 km tall and up to 4.4 km across, written in
 * code with the castle kit (js/castle-kit.js) and scattered round the map as places of their own. Highkeep
 * (js/castle.js) is the castle above the first runway.
 *
 * Planning (atlas.ensure, after the cities and airports): each castle gets a spot of its kind (sea, summit or open
 * hills) in its own compass sector, clear of every landmark, city plain, airport and realm, and a terrain site that
 * levels the ground under it (none at sea). The atlas then gives it discovery, the radar and map marker, and race /
 * "take me to" destinations by name.
 * Streaming: within 160 km a silhouette model (the same design at lod 2: few sides, nothing small, baked shading) is
 * built and drawn on the far-horizon layer, hazed toward the horizon colour. Within ~32 km the full castle is built a
 * few milliseconds per frame (no freezes): merged geometry per material and per 800 m cell, instanced merlons, windows,
 * fires, waving flags and birds. Detail shows within ~4.5 km of the walls; lit windows carry much further at night.
 * Collision comes from the kit: a height field (crash into walls and towers, land on terraces and courtyards), solid
 * gate lintels with open, flyable gateways, and top-and-bottom fields for floating rock. */
(function (RJ) {
  "use strict";
  const GC = (RJ.gcastles = { list: [], sites: {}, jobs: [] });
  const TAU = Math.PI * 2, V3 = RJ.V3, PI = Math.PI;
  const K = () => RJ.ckit;

  /* ======================= shared design helpers ======================= */
  /** Interpolated radius of a profile [[r, y]...] at height y. */
  /** Height of a profile [[r, y]...] (radius growing upward) where it reaches radius r. */
  const profY = (prof, r) => { for (let i = 0; i < prof.length - 1; i++) { const [ra, ya] = prof[i], [rb, yb] = prof[i + 1]; if (r >= ra && r <= rb) return ya + (yb - ya) * ((r - ra) / (rb - ra || 1)); } return prof[prof.length - 1][1]; };
  const profR = (prof, y) => { for (let i = 0; i < prof.length - 1; i++) { const [ra, ya] = prof[i], [rb, yb] = prof[i + 1]; if (y >= ya && y <= yb) return ra + (rb - ra) * ((y - ya) / (yb - ya || 1)); } return prof[y < prof[0][1] ? 0 : prof.length - 1][0]; };
  /**
   * A ring of curtain walls with towers on every corner, optional towers along the walls and arched gates on the
   * segments facing the given bearings (0 = +z, the side facing home).
   */
  function curtain(k, o) {
    const n = o.n, cx = o.cx || 0, cz = o.cz || 0, y0 = o.y0 || 0, rot0 = o.rot != null ? o.rot : PI / n;
    const pts = k.ringPts(cx, cz, o.r, n, rot0, 0);
    const gateSeg = new Set((o.gates || []).map((th) => ((Math.round(((th - rot0) / TAU) * n - 0.5) % n) + n) % n));
    const wallOpts = { merlons: o.mw, lit: o.slitLit, torchStep: o.torchStep, band: o.band };
    const tower = (x, z, big) => {
      if (o.towerFn) return o.towerFn(k, x, z, y0, big);
      k.use(o.tmat || o.mat || "stone", o.tcolor != null ? o.tcolor : o.color);
      k.tower(x, z, y0, o.tr * (big ? 1.25 : 1), o.tH * (big ? 1.18 : 1) * (0.94 + 0.12 * k.rand(0, 1)), Object.assign({ sides: o.sides || 16, roof: o.roof || "cone", roofH: o.roofH, roofColor: o.roofColor, flag: big || k.rand(0, 1) < (o.flagP || 0.25) ? o.flag : null, lit: o.lit }, o.towerOpts || {}));
    };
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L;
      k.use(o.mat || "stone", o.color);
      if (gateSeg.has(i)) {
        const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, pier = o.gw * 0.35, half = o.gw / 2 + pier;
        k.wall(a[0], a[1], mx - ux * half, mz - uz * half, y0, o.h, o.th, wallOpts);
        k.wall(mx + ux * half, mz + uz * half, b[0], b[1], y0, o.h, o.th, wallOpts);
        k.use(o.mat || "stone", o.color);
        k.gate(mx, mz, y0, Math.atan2(ux, uz) - PI / 2, o.gw, o.gh, o.th * 1.5, Math.max(o.h * 1.3, o.gh + o.gw * 0.75), { pointed: o.pointed, name: o.gateName, trim: o.trim });
        if (o.gateBanner != null) for (const s of [-1, 1]) { const nx = uz, nz = -ux; for (const side of [1, -1]) k.banner(mx + ux * s * (half - pier / 2) + nx * side * (o.th * 0.75 + 1), y0 + Math.max(o.h * 1.3, o.gh + o.gw * 0.75) - 10, mz + uz * s * (half - pier / 2) + nz * side * (o.th * 0.75 + 1), pier * 0.7, o.gh * 0.7, Math.atan2(nx * side, nz * side), o.gateBanner); }
        for (const s of [-1, 1]) tower(mx + ux * s * (half + o.tr * 1.3), mz + uz * s * (half + o.tr * 1.3), true);
      } else k.wall(a[0], a[1], b[0], b[1], y0, o.h, o.th, wallOpts);
      if (o.mid) for (let j = 1; j <= o.mid; j++) {
        const t = j / (o.mid + 1);
        if (gateSeg.has(i) && Math.abs(t - 0.5) < (o.gw * 1.2 + o.tr * 3) / L) continue;
        const sv = o.tr, oh = o.tH; o.tr *= 0.75; o.tH *= 0.85;
        tower(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, false);
        o.tr = sv; o.tH = oh;
      }
    }
    for (const p of pts) tower(p[0], p[1], false);
    return pts;
  }
  /** A roofed hall: box w x d, walls H, gable roof of rise rh along the longer side, rows of windows. */
  function hall(k, x, z, y0, w, d, H, rh, rot, o = {}) {
    k.use(o.mat || "stone", o.color);
    k.box(x, z, y0 - 30, y0 + H, w, d, rot, { bevel: Math.min(w, d) * 0.04 });
    const along = d >= w;
    k.use("roof", o.roofColor != null ? o.roofColor : 0x8a3b2a);
    if (rh > 0) k.gable(x, z, y0 + H, (along ? w : d) + 8, (along ? d : w) + 8, rh, rot + (along ? 0 : PI / 2), { color: o.roofColor != null ? o.roofColor : 0x8a3b2a });
    const c = Math.cos(rot), s = Math.sin(rot), sp = o.wsp || 26, wy = [];
    for (let y = y0 + 22; y < y0 + H - 18; y += o.wrow || 48) wy.push(y);
    for (const y of wy) {
      for (let u = -w / 2 + sp; u <= w / 2 - sp * 0.6; u += sp) for (const sg of [1, -1]) { const lx = u, lz = sg * (d / 2 + 0.8); k.win(x + lx * c + lz * s, y, z - lx * s + lz * c, rot + (sg > 0 ? 0 : PI), o.ww || 9, o.wh || 22, o.lit != null ? o.lit : 0.6); }
      for (let v = -d / 2 + sp; v <= d / 2 - sp * 0.6; v += sp) for (const sg of [1, -1]) { const lx = sg * (w / 2 + 0.8), lz = v; k.win(x + lx * c + lz * s, y, z - lx * s + lz * c, rot + sg * PI / 2, o.ww || 9, o.wh || 22, o.lit != null ? o.lit : 0.6); }
    }
  }
  /** A straight beam between two points (flying buttress arms, bridges of chain, spokes). */
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _Z = new THREE.Vector3(0, 0, 1);
  function beam(k, ax, ay, az, bx, by, bz, w, h, o = {}) {
    _v.set(bx - ax, by - ay, bz - az); const L = _v.length(); _v.divideScalar(L);
    const g = new THREE.BoxGeometry(w, h, L);
    _q.setFromUnitVectors(_Z, _v);
    _m.compose(new THREE.Vector3((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2), _q, new THREE.Vector3(1, 1, 1));
    k.geo(g, _m, o);
  }
  /** A crystal: hexagonal prism with a pointed tip, tilted (tx, tz radians). */
  function crystal(k, x, z, y0, r, h, tx, tz, color) {
    const g1 = new THREE.CylinderGeometry(r, r * 1.08, h, 6, 1), g2 = new THREE.ConeGeometry(r, h * 0.32, 6, 1);
    g1.translate(0, h / 2, 0); g2.translate(0, h + h * 0.16, 0);
    const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(tx, 0, tz)).setPosition(x, y0 - 30, z);
    k.geo(g1, m, { mat: "ice", color }); k.geo(g2, m, { mat: "ice", color });
    if (k.solid) k.prims.push({ t: "lathe", x: x + Math.sin(tz) * -h * 0.5, z: z + Math.sin(tx) * h * 0.5, s: 1, y0: y0 - 30, prof: [[r * 1.1, 0], [r, h * Math.cos(Math.max(Math.abs(tx), Math.abs(tz)))], [0, h * 1.3 * Math.cos(Math.max(Math.abs(tx), Math.abs(tz)))]], float: false, bot: y0 - 30 });
  }
  /** A water / lava sheet running down a lathe-shaped slope at bearing a (radians, 0 = +z), width w. */
  function slopeStrip(k, mat, prof, y0, a, w, color, lift, from, to) {
    const rows = [], sx = Math.sin(a), cz = Math.cos(a), px = cz, pz = -sx;
    const ys = []; for (let i = 0; i <= 10; i++) ys.push(from + (to - from) * (i / 10));
    for (const y of ys) { const r = profR(prof, y - y0) + lift; rows.push([[sx * r + px * w / 2, y, cz * r + pz * w / 2], [sx * r - px * w / 2, y, cz * r - pz * w / 2]]); }
    k.strip(mat, rows, color);
  }

  /* ======================= the nine designs ======================= */
  // All in castle-local metres: y = 0 is the levelled ground (sea level at sea), +z faces home and the main gate.

  /** Emberspire: a Gothic cathedral-fortress — nave, transept, flying buttresses, a 1.7 km crossing spire. */
  function* emberspire(k) {
    const STONE = 0xbdb29c, SLATE = 0x3e4a5b, LEAD = 0x5d6772, VERD = 0x5a9884, RED = 0x8e1b22;
    k.use("stone", 0xa79d89);
    k.lathe(0, 0, -60, [[1240, 0], [1215, 70], [1195, 92]], { sides: 8, rot: PI / 8, smooth: false });
    yield;
    curtain(k, { y0: 32, r: 1140, n: 8, h: 170, th: 42, tr: 64, tH: 310, roof: "spire", roofH: 230, roofColor: SLATE, flag: RED, flagP: 0.5, gates: [0, PI], gw: 150, gh: 125, pointed: true, mid: 2, color: STONE, gateBanner: RED, gateName: "Emberspire gate" });
    yield;
    const NW = 270, NZ0 = 520, NZ1 = -730, NL = NZ0 - NZ1, NC = (NZ0 + NZ1) / 2, NH = 430, TZ = -250, TW = 240, TL = 940, Y = 32;
    k.use("stone", STONE);
    k.box(0, NC, Y, Y + NH, NW, NL, 0, { bevel: 10 });
    k.gable(0, NC, Y + NH, NW + 24, NL, 230, 0, { color: SLATE });
    for (const s of [-1, 1]) { k.use("stone", STONE); k.box(s * (NW / 2 + 70), NC + 40, Y, Y + 230, 140, NL - 300, 0, { bevel: 6 }); k.gable(s * (NW / 2 + 70), NC + 40, Y + 230, 150, NL - 300, 50, 0, { color: LEAD }); }
    k.use("stone", STONE);
    k.box(0, TZ, Y, Y + NH, TL, TW, 0, { bevel: 10 });
    k.gable(0, TZ, Y + NH, TW + 24, TL, 230, PI / 2, { color: SLATE });
    k.use("stone", STONE); k.prism(0, NZ1, Y, Y + NH, NW / 2 + 4, NW / 2 + 4, { sides: 12, smooth: false, rot: PI / 12 });
    k.lathe(0, NZ1, Y + NH, [[NW / 2 + 14, 0], [0.01, 210]], { sides: 12, mat: "roof", color: SLATE, smooth: false, rot: PI / 12 });
    yield;
    // crossing tower, lantern and the great spire
    k.use("stone", STONE); k.box(0, TZ, Y + NH - 20, Y + 900, 210, 210, 0, { bevel: 24 });
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.use("stone", STONE); k.tower(ox * 104, TZ + oz * 104, Y + NH, 18, 900 - NH + 40, { sides: 8, roof: "spire", roofH: 170, roofColor: LEAD, corbel: false, windows: 0 }); }
    for (const s of [-1, 1]) for (const f of [0, 1]) { const rot = f ? PI / 2 : 0, c = Math.cos(rot), sn = Math.sin(rot); for (let u = -60; u <= 60; u += 40) k.win(u * c + s * 106 * sn, Y + 640, TZ - u * sn + s * 106 * c, rot + (s < 0 ? PI : 0), 20, 150, 0.95); }
    k.use("stone", STONE); k.tower(0, TZ, Y + 900, 88, 200, { sides: 8, rot: PI / 8, roof: "spire", roofH: 540, roofColor: VERD, windows: 2, lit: 0.9, flag: RED });
    yield;
    // west front: twin towers with spires, rose window, portal and banners
    for (const s of [-1, 1]) {
      k.use("stone", STONE); k.box(s * 175, NZ0 - 30, Y, Y + 1000, 150, 150, 0, { bevel: 16 });
      k.tower(s * 175, NZ0 - 30, Y + 1000, 64, 110, { sides: 8, rot: PI / 8, roof: "spire", roofH: 380, roofColor: VERD, windows: 1, lit: 0.9 });
      for (let y = Y + 140; y < Y + 950; y += 120) k.win(s * 175, y, NZ0 + 46, 0, 22, 80, 0.8);
      k.banner(s * 98, Y + 400, NZ0 + 2, 46, 210, 0, RED);
    }
    k.use("stone", STONE); k.box(0, NZ0 + 4, Y + 430, Y + 560, 230, 20, 0);
    k.gable(0, NZ0 + 4, Y + 560, 236, 24, 150, 0, { color: STONE, mat: "stone" });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.win(Math.cos(a) * 62, Y + 270 + Math.sin(a) * 62, NZ0 + 2, 0, 18, 26, 1); }
    k.win(0, Y + 258, NZ0 + 2.5, 0, 40, 40, 1);
    k.win(0, Y, NZ0 + 2, 0, 70, 150, 0.0);
    yield;
    // flying buttresses, pinnacles and tall lancet windows down both sides of the nave
    for (let z = NZ0 - 130; z > NZ1 + 60; z -= 96) {
      if (Math.abs(z - TZ) < TW / 2 + 40) continue;
      for (const s of [-1, 1]) {
        const px = s * (NW / 2 + 175);
        k.use("stone", STONE); k.box(px, z, Y, Y + 330, 34, 46, 0, { bevel: 6 });
        k.tower(px, z, Y + 330, 15, 26, { sides: 4, rot: PI / 4, roof: "spire", roofH: 120, roofColor: LEAD, corbel: false, windows: 0, finial: false });
        k.use("stone", STONE); beam(k, px, Y + 300, z, s * (NW / 2 + 4), Y + 380, z, 16, 18);
        beam(k, px, Y + 200, z, s * (NW / 2 + 140), Y + 215, z, 14, 14);
        k.win(s * (NW / 2 + 141), Y + 50, z - 48, s * PI / 2, 24, 120, 0.85);
        k.win(s * (NW / 2 + 1), Y + 250, z - 48, s * PI / 2, 26, 150, 0.9);
      }
    }
    for (let z = NZ0 - 130; z > NZ1 + 60; z -= 96) for (const s of [-1, 1]) for (const x of [s * (TL / 2 + 1)]) if (Math.abs(z - TZ) < TW / 2) k.win(x, Y + 160, z, s * PI / 2, 40, 210, 0.9);
    yield;
    // close: cloister, chapter house, palace and canons' houses with red tile roofs
    hall(k, -560, 180, Y, 140, 420, 120, 70, 0.0, { color: STONE, roofColor: 0x8b3b2a });
    hall(k, 560, 180, Y, 140, 420, 120, 70, 0.0, { color: STONE, roofColor: 0x8b3b2a });
    hall(k, 560, -470, Y, 300, 160, 150, 80, 0.0, { color: STONE, roofColor: SLATE });
    k.use("stone", STONE); k.tower(-560, -500, Y, 95, 140, { sides: 8, rot: PI / 8, roof: "cone", roofH: 170, roofColor: SLATE, corbel: false });
    for (let i = 0; i < 10; i++) { const a = PI * 0.15 + (i / 10) * PI * 0.7; hall(k, Math.cos(a) * 880, -Math.sin(a) * 880 + 60, Y, 70, 110, 60, 36, a, { color: 0xb0a690, roofColor: 0x9a4a32 }); }
    k.use("stone", 0x9a917f); k.floor(0, 800, Y + 2, 230, { sides: 8 });
    for (let z = 650; z < 1050; z += 70) for (const s of [-1, 1]) k.fire(s * 70, Y + 10, z, 5);
    k.birdFlock(0, Y + 1250, TZ, 380, 26);
  }

  /** Silverfall: white towers on a sheer crag ringed by a moat that its waterfalls feed; a viaduct jets can fly under. */
  function* silverfall(k) {
    const WHITE = 0xe6e3dc, BLUE = 0x34598c, ROCK = 0x7c7569, FLAG = 0x2b4f9e;
    const CRAG = [[1060, 0], [1030, 90], [1000, 180], [962, 300], [926, 420], [890, 530], [850, 640], [812, 740], [785, 790], [770, 800]], PLAT = 720; // crag profile from y0 = -80
    k.use("water");
    k.annulus("water", 0, 0, 3, 1040, 1235, 0x3d6c84);
    k.rock(0, 0, -80, CRAG, { color: ROCK, topColor: 0x6b7650, jag: 0.08, sides: 24 });
    yield;
    for (const a of [0.7, 2.3, 3.4, 4.6, 5.6]) slopeStrip(k, "water", CRAG, -80, a, 120, 0xb8d6e2, 42, PLAT - 2, 4);
    // the viaduct: a barbican pylon at the moat's edge, three arches 700 m high up to the gate on the rim
    k.use("stone", WHITE); k.box(0, 1150, -20, PLAT + 90, 170, 170, 0, { bevel: 14 });
    k.tower(0, 1150, PLAT + 90, 70, 80, { sides: 8, rot: PI / 8, roof: "cone", roofH: 190, roofColor: BLUE, flag: FLAG });
    for (let y = 100; y < PLAT; y += 110) for (const s of [-1, 1]) k.win(s * 86, y, 1150, s * PI / 2, 14, 40, 0.6);
    k.use("stone", WHITE); k.bridge(0, 1065, 0, 770, 0, PLAT + 10, 90, 3, { name: "Silverfall viaduct" });
    yield;
    curtain(k, { y0: PLAT, r: 690, n: 12, h: 130, th: 30, tr: 44, tH: 290, roof: "cone", roofH: 210, roofColor: BLUE, flag: FLAG, flagP: 0.4, gates: [0], gw: 110, gh: 95, color: WHITE, gateBanner: FLAG });
    yield;
    curtain(k, { y0: PLAT, r: 380, n: 8, h: 170, th: 32, tr: 40, tH: 330, roof: "cone", roofH: 220, roofColor: BLUE, flag: FLAG, gates: [0], gw: 80, gh: 90, color: WHITE });
    k.use("stone", WHITE); k.tower(0, -60, PLAT, 108, 650, { sides: 16, roof: "cone", roofH: 330, roofColor: BLUE, flag: FLAG, lit: 0.8 });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.4, r = 210; k.use("stone", WHITE); k.tower(Math.sin(a) * r, -60 + Math.cos(a) * r, PLAT, 48 + k.rand(0, 14), 330 + k.rand(0, 170), { sides: 14, roof: "cone", roofH: 170, roofColor: BLUE, flag: k.rand(0, 1) < 0.6 ? FLAG : null }); }
    hall(k, -470, -150, PLAT, 120, 300, 110, 70, 0.3, { color: WHITE, roofColor: BLUE });
    hall(k, 470, -150, PLAT, 120, 300, 110, 70, -0.3, { color: WHITE, roofColor: BLUE });
    hall(k, 0, 520, PLAT, 260, 90, 80, 50, 0, { color: WHITE, roofColor: BLUE });
    k.use("stone", 0x9b958a); k.floor(0, 0, PLAT + 1, 690, { sides: 12, col: false });
    k.birdFlock(0, PLAT + 520, 0, 520, 30);
  }

  /** Stormspire: a castle on a rock island hanging 600 m in the air, chained to four pylons. Fly under it. */
  function* stormspire(k) {
    const DARK = 0x707682, ROOF = 0x4b3f6e, ROCK = 0x5d5852, FLAG = 0x5b2e8a, ISL = 1150;
    const pylons = [];
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + (i / 4) * TAU, x = Math.sin(a) * 1150, z = Math.cos(a) * 1150;
      k.rock(x, z, -30, [[190, 0], [140, 60], [80, 95]], { color: ROCK, jag: 0.2 });
      k.use("stone", DARK); k.box(x, z, 0, 380, 190, 190, a, { bevel: 22, taper: 0.8 });
      k.tower(x, z, 380, 58, 70, { sides: 8, rot: PI / 8, roof: "spire", roofH: 190, roofColor: ROOF, windows: 1, fire: true });
      pylons.push([x, z, a]);
    }
    yield;
    // the island: an inverted crag, its top levelled for the castle
    k.float = true;
    const ISLP = [[0.01, 0], [110, 70], [170, 150], [310, 230], [380, 330], [560, 400], [610, 480], [780, 550], [830, 600], [860, 630]];
    k.rock(0, 0, ISL - 630, ISLP, { color: ROCK, topColor: 0x5f6b4c, jag: 0.17, sides: 26 });
    // stalactites of rock hanging from the underside
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + k.rand(-0.2, 0.2), r = k.rand(250, 700), under = ISL - 630 + profY(ISLP, r) - 10, h = k.rand(140, 320), w = k.rand(60, 130);
      k.rock(Math.sin(a) * r, Math.cos(a) * r, under - h, [[0.01, 0], [w * 0.5, h * 0.45], [w, h * 0.85], [w * 1.2, h + 30]], { color: ROCK, jag: 0.25, sides: 9, cap: false });
    }
    for (const [a, r, y, s] of [[0.1, 1060, 760, 120], [1.7, 1180, 1250, 90], [3.0, 1000, 650, 160], [4.4, 1150, 1050, 110], [5.3, 980, 1350, 80]]) {
      k.rock(Math.sin(a) * r, Math.cos(a) * r, y, [[0.01, 0], [s * 0.6, s * 0.45], [s, s * 0.85], [s * 0.75, s * 1.05]], { color: ROCK, topColor: 0x5f6b4c, jag: 0.22 });
    }
    k.float = false;
    yield;
    // chains: sagging links from each pylon top to the island's rim
    if (!k.far) for (const [x, z, a] of pylons) {
      const ax = x, ay = 400, az = z, bx = Math.sin(a) * 780, by = ISL - 60, bz = Math.cos(a) * 780, N = 34;
      for (let i = 0; i < N; i++) {
        const t = (i + 0.5) / N, px = ax + (bx - ax) * t, py = ay + (by - ay) * t - 90 * 4 * t * (1 - t), pz = az + (bz - az) * t;
        const t2 = (i + 1.5) / N, qx = ax + (bx - ax) * t2, qy = ay + (by - ay) * t2 - 90 * 4 * t2 * (1 - t2), qz = az + (bz - az) * t2;
        const g = new THREE.TorusGeometry(11, 3.2, 5, 10); g.scale(1, 1.7, 1); if (i % 2) g.rotateY(PI / 2);
        _v.set(qx - px, qy - py, qz - pz).normalize(); _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v);
        _m.compose(new THREE.Vector3(px, py, pz), _q, new THREE.Vector3(1, 1, 1));
        k.geo(g, _m, { mat: "trim", color: 0x3b3a3c });
      }
    } else for (const [x, z, a] of pylons) { k.use("trim", 0x3b3a3c); beam(k, x, 400, z, Math.sin(a) * 780, ISL - 60, Math.cos(a) * 780, 30, 30); }
    yield;
    k.float = true;
    curtain(k, { y0: ISL, r: 700, n: 9, h: 110, th: 30, tr: 42, tH: 250, roof: "spire", roofH: 200, roofColor: ROOF, flag: FLAG, flagP: 0.5, color: DARK, gates: [] });
    yield;
    k.use("stone", DARK); k.box(0, -40, ISL, ISL + 260, 320, 280, 0, { bevel: 24 });
    k.crenels(-160, -180, 160, -180, ISL + 260, [0], 9); k.crenels(-160, 100, 160, 100, ISL + 260, [0], 9);
    k.tower(0, -40, ISL + 260, 96, 260, { sides: 12, roof: "spire", roofH: 330, roofColor: ROOF, flag: FLAG, lit: 0.85 });
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.use("stone", DARK); k.tower(ox * 300, -40 + oz * 260, ISL, 46, 360, { sides: 12, roof: "spire", roofH: 190, roofColor: ROOF, flag: ox > 0 ? FLAG : null }); }
    hall(k, -380, 300, ISL, 110, 260, 90, 60, 0.5, { color: DARK, roofColor: ROOF });
    hall(k, 380, 300, ISL, 110, 260, 90, 60, -0.5, { color: DARK, roofColor: ROOF });
    k.use("stone", 0x6a6a66); k.floor(0, 0, ISL + 1, 700, { sides: 12, col: false });
    k.float = false;
    // a stream spilling off the island's edge
    const rim = 830, wa = 2.2, sx = Math.sin(wa), cz = Math.cos(wa), px = cz, pz = -sx, rows = [];
    for (let i = 0; i <= 8; i++) { const y = ISL - 4 - i * 70, r = rim + i * i * 2.2; rows.push([[sx * r + px * 45, y, cz * r + pz * 45], [sx * r - px * 45, y, cz * r - pz * 45]]); }
    k.strip("water", rows, 0xc8dde8);
    k.birdFlock(0, ISL + 400, -40, 450, 24);
  }

  /** Ironmoat: a ringed city — three concentric walls with aligned gates, streets of houses, a citadel at the hub. */
  function* ringcity(k) {
    const IRON = 0x77716b, RUST = 0x8a3c28, COPPER = 0x4f8a78, FLAG = 0x9e2a1c;
    k.annulus("water", 0, 0, 2, 2080, 2190, 0x37525c);
    k.use("stone", 0x6a655f); k.lathe(0, 0, -30, [[2075, 0], [2075, 34]], { sides: 48, cap: false, col: false });
    yield;
    const rings = [
      { r: 2020, n: 24, h: 140, th: 34, tr: 50, tH: 230, gw: 150, gh: 125 },
      { r: 1380, n: 20, h: 200, th: 40, tr: 58, tH: 310, gw: 160, gh: 145 },
      { r: 780, n: 12, h: 270, th: 46, tr: 68, tH: 400, gw: 160, gh: 150 }
    ];
    for (const R of rings) { curtain(k, Object.assign({ gates: [0, PI / 2, PI, -PI / 2], roof: "cone", roofColor: RUST, flag: FLAG, flagP: 0.2, color: IRON, gateBanner: FLAG, gateName: "Ironmoat gate", mid: R.r > 1000 ? 1 : 0 }, R)); yield; }
    // paved streets between the rings, then houses, leaving the four gate avenues open
    k.annulus("stone", 0, 0, 1.5, 700, 2040, 0x7b746a, 64);
    const bands = [[840, 1320], [1440, 1960]];
    let cnt = 0;
    for (const [r0, r1] of bands) {
      for (let r = r0 + 40; r < r1 - 30; r += 78) {
        const n = Math.floor((TAU * r) / 64);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + (r % 2) * 0.01;
          const ad = Math.min(...[0, PI / 2, PI, 1.5 * PI, TAU].map((g) => Math.abs(a - g)));
          if (ad * r < 120) continue;
          if (k.rand(0, 1) < 0.12) continue;
          const x = Math.sin(a) * r, z = Math.cos(a) * r, w = k.rand(34, 50), d = k.rand(34, 52), h = k.rand(26, 74);
          k.use("stone", k.pick([0x8a8278, 0x9a9184, 0x7d766d, 0xa39a8b]));
          k.box(x, z, -20, h, w, d, a, {});
          k.use("roof", k.pick([RUST, RUST, 0x6e3424, 0x4e5a62, COPPER]));
          k.gable(x, z, h, w + 6, d + 6, 18 + w * 0.25, a + PI / 2, { color: k.pick([RUST, RUST, 0x6e3424, 0x4e5a62]) });
          k.win(x + Math.sin(a) * (d / 2 + 0.8), h * 0.45, z + Math.cos(a) * (d / 2 + 0.8), a, 7, 14, 0.55);
          k.win(x - Math.sin(a) * (d / 2 + 0.8), h * 0.45, z - Math.cos(a) * (d / 2 + 0.8), a + PI, 7, 14, 0.4);
          if (++cnt % 150 === 0) yield;
        }
      }
    }
    // the citadel on its mound
    k.use("stone", 0x6d6862); k.lathe(0, 0, -30, [[700, 0], [600, 110], [560, 150]], { sides: 32 });
    k.use("stone", IRON); k.box(0, 0, 120, 640, 330, 330, 0, { bevel: 26 });
    k.crenels(-165, 165, 165, 165, 640, [0], 12); k.crenels(-165, -165, 165, -165, 640, [0], 12); k.crenels(165, -165, 165, 165, 640, [0], 12); k.crenels(-165, -165, -165, 165, 640, [0], 12);
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.use("stone", IRON); k.tower(ox * 170, oz * 170, 120, 62, 740, { sides: 16, roof: "cone", roofH: 200, roofColor: COPPER, flag: FLAG }); }
    for (const s of [-1, 1]) for (const f of [0, 1]) for (let y = 200; y < 620; y += 70) for (let u = -120; u <= 120; u += 48) { const rot = f ? PI / 2 : 0, c = Math.cos(rot), sn = Math.sin(rot); k.win(u * c + s * 166 * sn, y, -u * sn + s * 166 * c, rot + (s < 0 ? PI : 0), 10, 26, 0.7); }
    k.use("stone", IRON); k.tower(0, 0, 640, 112, 420, { sides: 16, roof: "spire", roofH: 250, roofColor: COPPER, flag: FLAG, lit: 0.8 });
    for (let i = 0; i < 4; i++) { const a = PI / 4 + (i / 4) * TAU; for (const rr of [1100, 1700]) k.fire(Math.sin(a) * rr, 12, Math.cos(a) * rr, 8); }
    k.birdFlock(0, 1100, 0, 500, 26);
  }

  /** Hearthfire: a black basalt keep on a smoking mound, lava channels running down to a lava moat. */
  function* hearthfire(k) {
    const BASALT = 0x35302e, OBS = 0x262223, ROOF = 0x4a221c, FLAG = 0xc0390f, MOUND = [[1250, 0], [1200, 60], [1120, 130], [1030, 190], [940, 260], [850, 320], [770, 380], [720, 410], [705, 420]], TOP = 360;
    k.annulus("lava", 0, 0, 2, 1255, 1365, 0xff6a20);
    k.rock(0, 0, -60, MOUND, { color: 0x4a403a, topColor: 0x302826, jag: 0.15, sides: 28 });
    for (let i = 0; i < 10; i++) { const a = k.rand(0, TAU), r = k.rand(900, 1180); k.rock(Math.sin(a) * r, Math.cos(a) * r, -40, [[k.rand(70, 130), 0], [k.rand(40, 80), k.rand(90, 220)], [0.01, k.rand(200, 320)]], { color: 0x3a322e, jag: 0.3, sides: 7 }); }
    yield;
    for (let i = 0; i < 7; i++) slopeStrip(k, "lava", MOUND, -60, 0.45 + (i / 7) * TAU, 60, 0xff7a2a, 40, TOP - 4, 3);
    curtain(k, { y0: TOP, r: 650, n: 6, h: 170, th: 46, tr: 74, tH: 330, sides: 6, roof: "spire", roofH: 280, roofColor: ROOF, flag: FLAG, flagP: 0.6, gates: [0], gw: 130, gh: 105, pointed: true, color: BASALT, mid: 1, gateBanner: FLAG, towerOpts: { fire: true, rot: PI / 6 } });
    yield;
    // the great keep: a battered hexagonal tower crowned with spikes
    k.use("stone", OBS);
    const KP = [[300, 0], [252, 200], [218, 600], [205, 870]];
    k.lathe(0, -40, TOP - 20, KP, { sides: 6, smooth: false, rot: PI / 6 });
    for (let i = 0; i < 6; i++) { const a = PI / 6 + (i / 6) * TAU, r = 205; k.lathe(Math.cos(a) * r, -40 + Math.sin(a) * r, TOP + 850, [[30, 0], [0.01, 250]], { sides: 4, mat: "stone", color: OBS }); k.fire(Math.cos(a) * (r + 14), TOP + 860, -40 + Math.sin(a) * (r + 14), 9); }
    k.lathe(0, -40, TOP + 850, [[150, 0], [104, 80], [0.01, 390]], { sides: 6, mat: "roof", color: ROOF, smooth: false, rot: PI / 6 });
    for (let y = TOP + 80; y < TOP + 820; y += 64) for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, r = profR(KP, y - TOP + 20) * Math.cos(PI / 6) + 1; k.win(Math.cos(a) * r, y, -40 + Math.sin(a) * r, Math.atan2(Math.cos(a), Math.sin(a)), 12, 34, 0.75); }
    yield;
    // lava falls from the keep's spouts and the gate; forges and braziers
    for (const a of [1.2, 3.3, 5.2]) slopeStrip(k, "lava", KP, TOP - 20, a, 36, 0xff8a3a, 10, TOP + 560, TOP + 4);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.5; hall(k, Math.sin(a) * 420, Math.cos(a) * 420, TOP, 90, 150, 90, 50, a, { color: BASALT, roofColor: ROOF, lit: 0.8 }); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; k.fire(Math.sin(a) * 560, TOP + 8, Math.cos(a) * 560, 10); }
    k.birdFlock(0, TOP + 900, -40, 420, 18);
  }

  /** Tidewatch: a sea fortress on six rock stacks joined by arched bridges, with a 1.7 km lighthouse. */
  function* tidewatch(k) {
    const GRAN = 0x8e918d, TEAL = 0x2f5f6d, ROCK = 0x5f5a54, FLAG = 0x1f4f7a;
    const stacks = [[0, 0, 440, 330], [-930, 330, 260, 250], [930, 300, 260, 270], [640, -760, 210, 230], [-700, -680, 210, 240], [0, -1130, 230, 420]];
    for (const [x, z, r, top] of stacks) k.rock(x, z, -170, [[r * 1.35, 0], [r * 1.22, 120], [r * 1.08, 175], [r * 1.02, 240], [r * 1.05, 170 + top * 0.45], [r * 0.98, 170 + top * 0.75], [r * 0.97, 165 + top], [r * 0.93, 170 + top]], { color: ROCK, topColor: 0x6b6f5a, jag: 0.15, sides: 20 });
    yield;
    // bridges between the stacks: arches over open water
    const bridges = [[0, 1], [0, 2], [0, 3], [0, 4], [3, 5], [4, 5]];
    for (const [i, j] of bridges) {
      const A = stacks[i], B = stacks[j], dx = B[0] - A[0], dz = B[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
      const deck = Math.min(A[3], B[3]) - 30;
      k.use("stone", GRAN); k.bridge(A[0] + ux * A[2] * 0.85, A[1] + uz * A[2] * 0.85, B[0] - ux * B[2] * 0.85, B[1] - uz * B[2] * 0.85, 0, deck, 60, 3, { name: "Tidewatch arches" });
    }
    yield;
    // forts on each stack
    curtain(k, { y0: 330, r: 380, n: 10, h: 110, th: 30, tr: 40, tH: 230, roof: "cone", roofH: 170, roofColor: TEAL, flag: FLAG, flagP: 0.4, gates: [0], gw: 70, gh: 60, color: GRAN });
    k.use("stone", GRAN); k.tower(0, -40, 330, 90, 560, { sides: 16, roof: "cone", roofH: 230, roofColor: TEAL, flag: FLAG, lit: 0.8 });
    hall(k, -170, 120, 330, 110, 200, 100, 60, 0.2, { color: GRAN, roofColor: TEAL });
    hall(k, 170, 120, 330, 110, 200, 100, 60, -0.2, { color: GRAN, roofColor: TEAL });
    for (const [x, z, r, top] of stacks.slice(1, 5)) curtain(k, { cx: x, cz: z, y0: top, r: r * 0.78, n: 6, h: 70, th: 22, tr: 26, tH: 150, roof: "cone", roofH: 100, roofColor: TEAL, flag: FLAG, flagP: 0.3, color: GRAN, mw: 7 });
    for (const [x, z, , top] of stacks.slice(1, 5)) { k.use("stone", GRAN); k.tower(x, z, top, 48, 210, { sides: 12, roof: "cone", roofH: 120, roofColor: TEAL }); }
    yield;
    // the lighthouse: red and white bands, a gallery, a glowing lantern and a sweeping beam at night
    const [lx, lz, , lt] = stacks[5], bands = 9, LH = 1050;
    for (let i = 0; i < bands; i++) {
      const y0 = lt + (i / bands) * LH, y1 = lt + ((i + 1) / bands) * LH, r0 = 92 - (i / bands) * 34, r1 = 92 - ((i + 1) / bands) * 34;
      k.use("stone", i % 2 ? 0xa63a2e : 0xe6e1d8); k.lathe(lx, lz, y0 - (i ? 0 : 40), [[r0, 0], [r1, y1 - y0 + (i ? 0 : 40)]], { sides: 16, cap: i === bands - 1 });
    }
    for (let y = lt + 80; y < lt + LH - 40; y += 90) k.win(lx, y, lz + 92 - ((y - lt) / LH) * 34 + 1, 0, 9, 22, 0.7);
    const g = lt + LH;
    k.use("stone", 0xe6e1d8); k.lathe(lx, lz, g, [[58, 0], [80, 14], [80, 24], [56, 26]], { sides: 16 });
    k.use("trim", 0x2c3236); k.prism(lx, lz, g + 24, g + 120, 52, 52, { sides: 12 });
    k.win(lx, g + 34, lz + 53, 0, 60, 70, 1); k.win(lx, g + 34, lz - 53, PI, 60, 70, 1); k.win(lx + 53, g + 34, lz, PI / 2, 60, 70, 1); k.win(lx - 53, g + 34, lz, -PI / 2, 60, 70, 1);
    k.use("roof", TEAL); k.lathe(lx, lz, g + 120, [[62, 0], [40, 50], [0.01, 110]], { sides: 16, mat: "roof", color: TEAL });
    k.lathe(lx, lz, g + 226, [[6, 0], [2, 50]], { sides: 6, mat: "trim", color: 0xd8b04a, col: false });
    k.fire(lx, g + 52, lz, 30);
    if (!k.far) {
      const M = K().materials(), geo = new THREE.ConeGeometry(260, 3200, 16, 1, true); geo.translate(0, 1600, 0); geo.rotateZ(-PI / 2);
      const beamG = new THREE.Group(); beamG.position.set(lx, g + 70, lz);
      const b1 = new THREE.Mesh(geo, M.beam), b2 = new THREE.Mesh(geo, M.beam); b2.rotation.y = PI; beamG.add(b1, b2);
      b1.frustumCulled = b2.frustumCulled = false;
      k.extra(beamG, (dt, t, night) => { beamG.visible = night > 0.2; beamG.rotation.y = t * 0.45; });
    }
    k.birdFlock(lx, lt + 500, lz, 380, 30);
  }

  /** Rimecrown: an ice citadel on a snow-crowned summit — walls of blue ice and towers of crystal. */
  function* rimecrown(k) {
    const ICE = 0x8fc8e8, ICE2 = 0xb4e0f5, PALE = 0xdde5ec, ROOF = 0x9cc6df, TOP = 250, FLAG = 0x3b7fc4;
    k.rock(0, 0, -60, [[1080, 0], [990, 120], [830, 250], [770, 310]], { color: 0xc5d2db, topColor: 0xf3f7fa, jag: 0.12, sides: 24 });
    yield;
    const spike = (kk, x, z, y0, big) => { const n = big ? 3 : 2; for (let i = 0; i < n; i++) crystal(kk, x + kk.rand(-20, 20), z + kk.rand(-20, 20), y0, (big ? 46 : 34) - i * 8, (big ? 380 : 260) * (1 - i * 0.25) * kk.rand(0.85, 1.15), kk.rand(-0.18, 0.18), kk.rand(-0.18, 0.18), i ? ICE2 : ICE); };
    curtain(k, { y0: TOP, r: 740, n: 10, h: 160, th: 40, tr: 40, tH: 300, mat: "ice", color: ICE, towerFn: spike, gates: [0], gw: 140, gh: 110, pointed: true, mw: 12 });
    yield;
    // the crown: a great crystal spire in a ring of leaning shards
    crystal(k, 0, -60, TOP, 125, 920, 0, 0, ICE);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, r = k.rand(170, 260), lean = k.rand(0.1, 0.26); crystal(k, Math.sin(a) * r, -60 + Math.cos(a) * r, TOP, k.rand(50, 85), k.rand(360, 760), Math.cos(a) * lean, -Math.sin(a) * lean, k.pick([ICE, ICE2])); }
    yield;
    // a frost palace of pale stone with ice-blue spires
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5, r = 470; hall(k, Math.sin(a) * r, Math.cos(a) * r, TOP, 100, 190, 100, 70, a, { color: PALE, roofColor: ROOF, lit: 0.7 }); k.use("stone", PALE); k.tower(Math.sin(a) * (r + 140), Math.cos(a) * (r + 140), TOP, 34, 230, { sides: 12, roof: "spire", roofH: 200, roofColor: ROOF, flag: i % 2 ? FLAG : null }); }
    k.use("stone", 0xe8eef3); k.floor(0, 0, TOP + 1, 740, { sides: 10, col: false });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; k.fire(Math.sin(a) * 330, TOP + 6, -60 + Math.cos(a) * 330, 7); }
    k.birdFlock(0, TOP + 800, -60, 400, 16);
  }

  /** Sunring: a sandstone kasbah on stepped terraces, a golden dome, turquoise domes and four minarets. */
  function* kasbah(k) {
    const SAND = 0xcb9d66, SAND2 = 0xb8874f, GOLD = 0xd6a43c, TURQ = 0x2b8f8c, FLAG = 0x1f7a5a;
    k.use("stone", SAND2); k.box(0, 0, -40, 110, 2040, 2040, 0, { bevel: 90, taper: 0.98 });
    k.use("stone", SAND); k.box(0, 0, 100, 260, 1460, 1460, 0, { bevel: 60, taper: 0.97 });
    k.use("stone", SAND2); k.box(0, -80, 250, 420, 920, 920, 0, { bevel: 40, taper: 0.96 });
    k.stairs(0, 980, 110, 0, 735, 260, 170);
    k.stairs(0, 700, 260, 0, 380, 420, 130);
    yield;
    const sqTower = (kk, x, z, y0, big) => { kk.use("stone", SAND); const r = big ? 62 : 48, h = big ? 260 : 210; kk.tower(x, z, y0, r, h, { sides: 4, rot: PI / 4, taper: 0.82, roof: big ? "onion" : "flat", roofH: 150, roofColor: TURQ, corbel: true, windows: 2, lit: 0.6, flag: big ? FLAG : null }); };
    curtain(k, { y0: 110, r: 940 * Math.SQRT2, n: 4, rot: PI / 4, h: 120, th: 40, towerFn: sqTower, mid: 3, tr: 48, tH: 210, gates: [0, PI], gw: 150, gh: 110, color: SAND, pointed: true, gateBanner: FLAG, mw: 14 });
    yield;
    curtain(k, { y0: 260, r: 690 * Math.SQRT2, n: 4, rot: PI / 4, h: 110, th: 34, towerFn: sqTower, mid: 2, tr: 44, tH: 190, gates: [0], gw: 110, gh: 90, color: SAND2, pointed: true, mw: 12 });
    yield;
    // the palace: drum, golden dome, four turquoise domes, four minarets
    const PY = 420, PZ = -80;
    k.use("stone", SAND); k.box(0, PZ, PY, PY + 150, 560, 560, 0, { bevel: 30 });
    k.prism(0, PZ, PY + 150, PY + 400, 240, 240, { sides: 24 });
    k.lathe(0, PZ, PY + 380, [[240, 0], [262, 14], [262, 26], [240, 30]], { sides: 24, col: false });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.win(Math.sin(a) * 241, PY + 210, PZ + Math.cos(a) * 241, a, 20, 110, 0.9); }
    k.lathe(0, PZ, PY + 400, [[255, 0], [272, 80], [246, 200], [180, 310], [94, 385], [22, 425], [0.01, 436]], { sides: 28, mat: "roof", color: GOLD, smooth: true });
    k.lathe(0, PZ, PY + 832, [[10, 0], [4, 70]], { sides: 6, mat: "trim", color: GOLD, col: false });
    for (const [ox, oz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      k.use("stone", SAND); k.prism(ox * 210, PZ + oz * 210, PY + 150, PY + 220, 70, 70, { sides: 16 });
      k.lathe(ox * 210, PZ + oz * 210, PY + 220, [[78, 0], [80, 30], [60, 90], [26, 125], [0.01, 140]], { sides: 18, mat: "roof", color: TURQ, smooth: true });
      k.use("stone", 0xd8ad78);
      k.tower(ox * 400, PZ + oz * 400, PY, 38, 880, { sides: 8, roof: "onion", roofH: 130, roofColor: TURQ, corbel: true, windows: 5, lit: 0.7 });
      for (const by of [330, 620]) k.lathe(ox * 400, PZ + oz * 400, PY + by, [[38, 0], [52, 14], [52, 22], [38, 24]], { sides: 8, col: false });
    }
    for (const s of [-1, 1]) for (let u = -220; u <= 220; u += 44) { k.win(u, PY + 40, PZ + s * 281, s > 0 ? 0 : PI, 18, 50, 0.7); k.win(s * 281, PY + 40, PZ + u, s * PI / 2, 18, 50, 0.7); }
    yield;
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + PI / 8; hall(k, Math.sin(a) * 560, Math.cos(a) * 560, 260, 110, 150, 70, 0, a, { color: SAND, lit: 0.6 }); k.crenels(Math.sin(a) * 560 - 40, Math.cos(a) * 560, Math.sin(a) * 560 + 40, Math.cos(a) * 560, 330, [0], 8); }
    for (let z = -900; z <= 900; z += 150) for (const s of [-1, 1]) k.fire(s * 900, 118, z, 7);
    for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; k.fire(Math.sin(a) * 300, PY + 158, PZ + Math.cos(a) * 300, 6); }
    k.birdFlock(0, 1000, PZ, 380, 20);
  }

  /** Crane Peak: a five-tiered Japanese castle on battered stone platforms, white walls and flared tile roofs. */
  function* cranepeak(k) {
    const GRANITE = 0x8b867c, PLASTER = 0xefece3, TILE = 0x3d4849, COPPER = 0x5e8e7d, WOOD = 0x2e2723, GOLD = 0xd8ae48;
    const T1 = 270, T2 = 480;
    k.use("stone", GRANITE); k.lathe(0, 0, -40, [[1260, 0], [1130, 100], [1040, 220], [1000, T1 + 40]], { sides: 4, rot: PI / 4, smooth: false });
    k.lathe(0, -120, T1, [[650, 0], [590, 100], [570, T2 - T1]], { sides: 4, rot: PI / 4, smooth: false });
    yield;
    // white walls with tile caps round the first platform, corner yagura, a roofed gate
    const yagura = (kk, x, z, y0, big) => {
      const w = big ? 110 : 90;
      kk.use("plain", PLASTER); kk.box(x, z, y0 - 10, y0 + 90, w, w, 0, {});
      kk.lathe(x, z, y0 + 90, [[w * 0.95, 0], [w * 0.82, 16], [w * 0.62, 30]], { sides: 4, rot: PI / 4, mat: "roof", color: TILE, smooth: false });
      kk.use("plain", PLASTER); kk.box(x, z, y0 + 110, y0 + 180, w * 0.62, w * 0.62, 0, {});
      kk.lathe(x, z, y0 + 180, [[w * 0.72, 0], [w * 0.56, 18], [w * 0.3, 50], [0.01, 74]], { sides: 4, rot: PI / 4, mat: "roof", color: TILE, smooth: false });
      for (const s of [-1, 1]) { kk.win(x, y0 + 40, z + s * (w / 2 + 0.8), s > 0 ? 0 : PI, 12, 22, 0.6); kk.win(x + s * (w / 2 + 0.8), y0 + 40, z, s * PI / 2, 12, 22, 0.6); }
    };
    const half = 1000 * Math.SQRT1_2 - 40;
    curtain(k, { y0: T1, r: half * Math.SQRT2, n: 4, rot: PI / 4, h: 70, th: 18, towerFn: yagura, mid: 2, tr: 45, tH: 180, gates: [0], gw: 130, gh: 100, mat: "plain", color: PLASTER, mw: 0, band: false });
    for (let i = 0; i < 4; i++) { const a = PI / 4 + (i / 4) * TAU, b = a + PI / 2, ax = Math.sin(a) * half * Math.SQRT2, az = Math.cos(a) * half * Math.SQRT2, bx = Math.sin(b) * half * Math.SQRT2, bz = Math.cos(b) * half * Math.SQRT2; const L = Math.hypot(bx - ax, bz - az); k.use("roof", TILE); k.gable((ax + bx) / 2, (az + bz) / 2, T1 + 70, 30, L, 14, Math.atan2(bx - ax, bz - az), { color: TILE }); }
    k.use("roof", TILE); k.gable(0, half, T1 + 205, 250, 70, 60, PI / 2, { color: TILE, col: false });
    yield;
    // the tenshu: five storeys, each with a flared roof skirt, gables and lit shoji windows
    const tiers = [[300, 240], [258, 215], [216, 195], [174, 180], [128, 175]];
    let y = T2;
    const KZ = -120;
    for (let i = 0; i < tiers.length; i++) {
      const [w, h] = tiers[i], top = i === tiers.length - 1;
      k.use("plain", PLASTER); k.box(0, KZ, y - (i ? 20 : 40), y + h, w * 2, w * 1.8, 0, {});
      k.use("plain", WOOD); k.box(0, KZ, y + h * 0.18, y + h * 0.3, w * 2 + 6, w * 1.8 + 6, 0, { col: false });
      for (const s of [-1, 1]) {
        for (let u = -w + 34; u <= w - 34; u += 38) k.win(u, y + h * 0.48, KZ + s * (w * 0.9 + 1), s > 0 ? 0 : PI, 22, h * 0.26, 0.75);
        for (let u = -w * 0.9 + 34; u <= w * 0.9 - 34; u += 38) k.win(s * (w + 1), y + h * 0.48, KZ + u, s * PI / 2, 22, h * 0.26, 0.75);
      }
      const R0 = (w + 85) * Math.SQRT2, sx = 1, sz = 0.9;
      if (!top) k.lathe(0, KZ, y + h - 6, [[R0, 18], [R0 * 0.93, 4], [R0 * 0.84, 26], [w * 1.04 * Math.SQRT2, 70]], { sides: 4, rot: PI / 4, sx, sz, mat: "roof", color: i === 0 ? TILE : COPPER, smooth: false });
      else k.lathe(0, KZ, y + h - 6, [[R0, 18], [R0 * 0.93, 4], [R0 * 0.84, 30], [w * 0.75 * Math.SQRT2, 110], [w * 0.25 * Math.SQRT2, 190], [0.01, 220]], { sides: 4, rot: PI / 4, sx, sz, mat: "roof", color: COPPER, smooth: false });
      if (i === 1 || i === 3) for (const s of [-1, 1]) { k.gable(0, KZ + s * (w * 0.9 + 40), y + h + 10, w * 0.9, 80, 80, 0, { color: COPPER }); k.gable(s * (w + 40), KZ, y + h + 10, w * 0.8, 80, 80, PI / 2, { color: COPPER }); }
      y += h + (top ? 0 : 50);
    }
    // gilded shachihoko on the ridge, banners and lanterns
    for (const s of [-1, 1]) { k.use("trim", GOLD); k.box(s * 30, KZ, y + 190, y + 250, 16, 22, 0, { col: false }); }
    k.use("trim", GOLD); k.lathe(0, KZ, y + 210, [[6, 0], [2, 60]], { sides: 6, col: false });
    yield;
    // the secondary keeps and gardens: sakura round the platform
    for (const s of [-1, 1]) {
      let yy = T2; const kx = s * 420, kz = -380;
      for (const [w, h] of [[120, 130], [96, 110], [72, 100]]) { k.use("plain", PLASTER); k.box(kx, kz, yy - 20, yy + h, w * 2, w * 1.8, 0, {}); for (const f of [-1, 1]) k.win(kx, yy + h * 0.45, kz + f * (w * 0.9 + 1), f > 0 ? 0 : PI, 20, 30, 0.7); k.lathe(kx, kz, yy + h, [[(w + 40) * Math.SQRT2, 0], [(w + 40) * Math.SQRT2 * 0.85, 18], [w * 0.4 * Math.SQRT2, 90], [0.01, 120]], { sides: 4, rot: PI / 4, sz: 0.9, mat: "roof", color: TILE, smooth: false }); yy += h + 40; }
    }
    for (let i = 0; i < 34; i++) {
      const a = k.rand(0, TAU), r = k.rand(470, 640), x = Math.sin(a) * r, z = Math.cos(a) * r;
      if (Math.abs(x) < 90 && z > 0) continue;
      k.use("plain", 0x4a3a2e); k.prism(x, z, T1 - 4, T1 + 26, 5, 3, { sides: 5, col: false });
      k.use("plain", k.pick([0xf0b8cc, 0xe9a3bd, 0xf6cad8])); k.lathe(x, z, T1 + 18, [[20, 0], [36, 14], [30, 34], [0.01, 46]], { sides: 7, smooth: false, col: false });
    }
    for (let z = 330; z < 700; z += 60) for (const s of [-1, 1]) k.fire(s * 80, T1 + 10, z, 6);
    k.birdFlock(0, 1500, KZ, 420, 22);
  }

  /* ======================= the castles ======================= */
  // kind: where it belongs · bear: preferred bearing from home · H: height of the tallest point above its ground (m)
  // R: footprint radius (m) · build: the design
  GC.DEFS = [
    { id: "emberspire", name: "Emberspire Cathedral", sub: "A Gothic cathedral-fortress, its spire 1.7 km tall", kind: "hill", bear: 20, H: 1700, R: 1250, build: emberspire },
    { id: "silverspire", name: "Silverfall Citadel", sub: "White towers on a sheer crag, waterfalls feeding the moat", kind: "hill", bear: 60, H: 1800, R: 1240, build: silverfall },
    { id: "stormspire", name: "Stormspire Aerie", sub: "A castle on a rock island chained 600 m above the plain", kind: "hill", bear: 100, H: 2000, R: 1350, build: stormspire },
    { id: "ironmoat", name: "Ironmoat Ringcity", sub: "Three rings of walls, a city and a citadel, 4.4 km across", kind: "hill", bear: 140, H: 1330, R: 2200, build: ringcity },
    { id: "hearthvale", name: "Hearthfire Hold", sub: "A black basalt keep above rivers of lava", kind: "hill", bear: 180, H: 1600, R: 1370, build: hearthfire },
    { id: "tidewatch", name: "Tidewatch Sea Fortress", sub: "Six sea stacks, their bridges and a 1.7 km lighthouse", kind: "sea", bear: 220, H: 1740, R: 1500, build: tidewatch },
    { id: "altavetta", name: "Rimecrown Citadel", sub: "Walls of ice and towers of crystal on a summit", kind: "summit", bear: 260, H: 1490, R: 1100, build: rimecrown },
    { id: "sunring", name: "Sunring Kasbah", sub: "A sandstone kasbah on three terraces under a golden dome", kind: "hill", bear: 300, H: 1480, R: 1450, build: kasbah },
    { id: "cranepeak", name: "Crane Peak Castle", sub: "A five-tiered tenshu on stone platforms, 1.9 km tall", kind: "hill", bear: 340, H: 1900, R: 1300, build: cranepeak }
  ];
  GC.DEFS.forEach((d, i) => { d.icon = "castle"; d.r = Math.max(6000, d.R + 4500); d.xp = 450; d.seed = 7919 * (i + 3); });
  // the castles join the atlas: discovery, radar markers, the map, the Atlas screen, race destinations
  if (RJ.atlas && RJ.atlas.DEFS) for (const d of GC.DEFS) {
    const e = RJ.atlas.DEFS.find((x) => x.id === d.id);
    if (e) Object.assign(e, { name: d.name, sub: d.sub, r: d.r }); else RJ.atlas.DEFS.push({ id: d.id, name: d.name, sub: d.sub, icon: d.icon, r: d.r, xp: d.xp });
  }
  /* ======================= placement ======================= */
  const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return Math.abs(d); };
  GC.plan = function (gen, home, sites) {
    const zones = Object.values(gen.zones || {}), nyc = gen.nyc, sfz = gen.sfZone, ev = gen.everest;
    const tokyo = RJ.cities && RJ.cities.sites && RJ.cities.sites.tokyo;
    const placed = [];
    // fixed ring-and-bearing search: identical on every machine
    const order = ["tidewatch", "altavetta", "cranepeak", "hearthvale", "stormspire", "emberspire", "silverspire", "ironmoat", "sunring"];
    for (const id of order) {
      const d = GC.DEFS.find((q) => q.id === id), R = d.R;
      const want = d.bear * Math.PI / 180;
      let best = null;
      for (let r = 17000; r <= 105000; r += 3500) for (let j = 0; j < 30; j++) {
        const a = want + ((j - 15) / 15) * (d.kind === "sea" ? Math.PI : 1.15) + (r % 7000 ? 0.04 : 0), x = home.x + Math.sin(a) * r, z = home.z - Math.cos(a) * r;
        if (tokyo && id === "cranepeak" && Math.hypot(tokyo.x - x, tokyo.z - z) > 85000) continue;
        if (Math.hypot(x, z) < 15000) continue; // keep the region spawns near the origin open
        if (nyc && Math.hypot(nyc.cx - x, nyc.cz - z) < nyc.R + R + 6000) continue;
        if (sfz && Math.hypot(sfz.x - x, sfz.z - z) < sfz.R + R + 6000) continue;
        if (ev && Math.hypot(ev.x - x, ev.z - z) < ev.r + R + 3000) continue;
        if (zones.some((zn) => Math.hypot(zn.x - x, zn.z - z) < zn.r + R + 3000)) continue;
        if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < Math.max((s.r || s.len || 0) + (s.fall || 0), s.plain || 0) + R + (s.kind === "apt" ? 4000 : 8000))) continue;
        if (RJ.cities && Object.values(RJ.cities.sites).some((c) => Math.hypot(c.x - x, c.z - z) < 30000 + R)) continue; // metro suburbs
        if (placed.some((p) => Math.hypot(p.x - x, p.z - z) < 24000)) continue;
        const f = gen.fields(x, z);
        if (f.him > 0 || f.nyc > 0 || f.sf > 0 || f.snowZ > 0 || f.ash > 0) continue;
        let sc = angDiff(a, want) * 0.6 + Math.abs(r - 45000) / 120000;
        if (d.kind === "sea") {
          if (f.h > -18 || f.h < -150) continue;
          let wet = true, land = false;
          for (let k = 0; k < 12 && wet; k++) { const b = (k / 12) * TAU, c = Math.cos(b), s = Math.sin(b);
            if (gen.height(x + c * R * 0.65, z + s * R * 0.65) > -6) wet = false;
            for (const q of [R * 1.6, R * 2.4, 6000]) if (gen.height(x + c * q, z + s * q) > 8) land = true; }
          if (!wet || !land) continue;
          sc += Math.abs(f.h + 45) / 200;
          if (!best || sc < best.sc) best = { x, z, sc, elev: 0, a };
        } else {
          if (f.land < 0.97 || f.wl > -1e8 && f.h < f.wl + 3) continue;
          const lo = d.kind === "summit" ? 650 : 30, hi = d.kind === "summit" ? 2600 : 950;
          if (f.h < lo || f.h > hi) continue;
          const hs = [];
          for (let k = 0; k < 10; k++) { const b = (k / 10) * TAU; for (const q of [R * 0.5, R * 0.95]) hs.push(gen.height(x + Math.cos(b) * q, z + Math.sin(b) * q)); }
          if (Math.min(...hs) < 4) continue;
          hs.sort((p, q) => p - q);
          const med = hs[hs.length >> 1], spread = hs[hs.length - 1] - hs[0];
          if (d.kind === "summit") {
            // a prominent top: higher than its surroundings 2–3 km out, not a knife edge
            let ring = 0; for (let k = 0; k < 8; k++) { const b = (k / 8) * TAU; ring += gen.height(x + Math.cos(b) * (R + 1800), z + Math.sin(b) * (R + 1800)); }
            const prom = f.h - ring / 8;
            if (prom < 120 || spread > 900) continue;
            sc += -prom / 900 + spread / 3000;
            if (!best || sc < best.sc) best = { x, z, sc, elev: Math.round(Math.max(med, f.h - 120)), a };
          } else {
            if (spread > 420) continue;
            sc += spread / 700;
            if (d.kind === "tokyo" && tokyo) sc += Math.abs(Math.hypot(tokyo.x - x, tokyo.z - z) - 34000) / 30000;
            if (!best || sc < best.sc) best = { x, z, sc, elev: Math.round(med), a };
          }
        }
      }
      if (!best) { console.warn("Giant castle: no site for " + id); continue; }
      // the gate (+z of most files) faces back toward home
      best.rot = Math.atan2(home.x - best.x, home.z - best.z) + (d.yaw || 0);
      best.id = id; placed.push(best); GC.sites[id] = best;
      if (d.kind === "summit") sites.push({ type: "plateau", kind: "gc", id, x: best.x, z: best.z, r: R, fall: 1500, elev: best.elev });
      else if (d.kind !== "sea") sites.push({ type: "flat", kind: "gc", id, x: best.x, z: best.z, r: R, fall: 1100, elev: best.elev });
    }
  };

  /* ======================= runtime: streaming, levels of detail, collision ======================= */
  /** Run the design and its finishing steps as one generator; the result lands in lm[slot]. */
  function* job(lm, far) {
    const d = lm.def0, k = K().create({ seed: d.seed, R: d.R, lod: far ? 2 : 0 });
    yield* d.build(k);
    const out = yield* k.finish();
    let col = null;
    if (!far) col = yield* k.collide(d.R * 1.12 + 60, Math.max(9, (d.R * 2.24) / 420));
    const W = RJ.world, g = new THREE.Group();
    g.position.set(lm.s.x, lm.s.elev, lm.s.z); g.rotation.y = lm.s.rot; g.updateMatrixWorld(true);
    g.name = "gcastle:" + d.id + (far ? ":far" : "");
    for (const m of out.meshes) { g.add(m); m.updateMatrix(); m.updateMatrixWorld(true); if (far) { m.layers.set(W.BACK); m.castShadow = m.receiveShadow = false; } }
    const det = new THREE.Group(); det.name = g.name + ":detail"; g.add(det);
    for (const m of out.detail) det.add(m);
    if (out.wins) g.add(out.wins);
    if (out.fires) g.add(out.fires);
    if (out.birds) det.add(out.birds);
    for (const e of out.extras || []) det.add(e.obj);
    g.visible = false; W.scene.add(g);
    if (far) { lm.far = { group: g, mats: out.farMats, win: out.farWin }; }
    else {
      // the meshes start hidden and are revealed a few per frame once the castle comes into range: their GPU uploads
      // (and shadow-map entries) are spread out instead of landing on one frame
      const reveal = g.children.filter((m) => m !== det).concat(det.children);
      for (const m of reveal) m.visible = false;
      lm.near = { group: g, detail: det, wins: out.wins, fires: out.fires, birds: out.birds, extras: out.extras || [], gates: k.gates, lintels: k.lintels, col, reveal, shown: 0 };
    }
  }
  /** Background build queue: a few milliseconds a frame, nearest castle first; urgent jobs (the jet is at the walls) finish at once. */
  function pump(budget) {
    const Q = GC.jobs; if (!Q.length) return;
    Q.sort((a, b) => (a.far === b.far ? a.lm.dist - b.lm.dist : a.far ? 1 : -1));
    const t0 = performance.now();
    while (Q.length) {
      const j = Q[0], urgent = !j.far && j.lm.dist < j.lm.def0.R + 6000;
      let r;
      try { r = j.it.next(); } catch (e) { console.warn("Giant castle build failed: " + j.lm.def0.id, e); Q.shift(); j.lm[j.far ? "farState" : "state"] = 3; continue; }
      if (r.done) { Q.shift(); j.lm[j.far ? "farState" : "state"] = 2; GC.built = (GC.built || 0) + 1; }
      if (!urgent && performance.now() - t0 > budget) break;
    }
    const ms = performance.now() - t0; GC.buildMs = (GC.buildMs || 0) + ms; if (ms > (GC.pumpMax || 0)) GC.pumpMax = ms; // for tests
  }
  function queue(lm, far) { lm[far ? "farState" : "state"] = 1; GC.jobs.push({ lm, far, it: job(lm, far) }); }
  function dispose(grp) {
    if (!grp) return;
    grp.parent && grp.parent.remove(grp);
    const shared = K().mats ? new Set(Object.values(K().mats)) : new Set(), geos = new Set([K().boxGeo(), K().winGeo(), K().fireGeo(), K().birdGeo()]);
    grp.traverse((o) => { if (o.geometry && !geos.has(o.geometry)) o.geometry.dispose(); if (o.material && !shared.has(o.material) && o.material.dispose) o.material.dispose(); });
  }

  /* ---- collision queries (world → castle-local) ---- */
  function toLocal(lm, x, z) { const dx = x - lm.s.x, dz = z - lm.s.z, c = Math.cos(lm.s.rot), n = Math.sin(lm.s.rot); return [dx * c - dz * n, dx * n + dz * c]; }
  function cellOf(C, lx, lz) { const i = Math.floor((lx - C.x0) / C.cell), j = Math.floor((lz - C.z0) / C.cell); return i < 0 || j < 0 || i >= C.N || j >= C.N ? -1 : j * C.N + i; }
  function heightAt(lm, x, z) {
    const N = lm.near; if (!N || !N.col) return -Infinity;
    if (Math.abs(x - lm.s.x) > lm.def0.R * 1.2 + 100 || Math.abs(z - lm.s.z) > lm.def0.R * 1.2 + 100) return -Infinity;
    const [lx, lz] = toLocal(lm, x, z), o = cellOf(N.col, lx, lz);
    return o < 0 || N.col.hf[o] === -Infinity ? -Infinity : lm.s.elev + N.col.hf[o];
  }
  function solidAt(lm, p) {
    const N = lm.near; if (!N || !N.col) return false;
    if (Math.abs(p.x - lm.s.x) > lm.def0.R * 1.2 + 100 || Math.abs(p.z - lm.s.z) > lm.def0.R * 1.2 + 100) return false;
    const [lx, lz] = toLocal(lm, p.x, p.z), y = p.y - lm.s.elev, C = N.col;
    if (C.ff) { const o = cellOf(C, lx, lz); if (o >= 0 && y <= C.ff[o] && y >= C.fb[o]) return true; }
    for (const L of N.lintels) {
      if (y < L.y0 || y > L.y1) continue;
      const du = lx - L.x, dv = lz - L.z, a = du * L.c - dv * L.s, b = du * L.s + dv * L.c;
      if (Math.abs(a) < L.hw && Math.abs(b) < L.hd) return true;
    }
    return false;
  }
  /** Flying through a great gate or under a viaduct arch: a flash and a chime. */
  function gateCheck(lm, pl) {
    const N = lm.near; if (!N || !N.gates.length) return;
    const [lx, lz] = toLocal(lm, pl.pos.x, pl.pos.z), y = pl.pos.y - lm.s.elev;
    const prev = lm.prevGate || (lm.prevGate = new Array(N.gates.length).fill(null));
    N.gates.forEach((G, i) => {
      const du = lx - G.x, dv = lz - G.z, a = du * Math.cos(G.rot) - dv * Math.sin(G.rot), b = du * Math.sin(G.rot) + dv * Math.cos(G.rot);
      const p = prev[i];
      if (p != null && Math.abs(a) < G.hw && Math.abs(b) < 400 && p * b <= 0 && p !== b && y > G.y0 && y < G.y1) {
        lm.gatesFlown = (lm.gatesFlown || 0) + 1;
        RJ.ui.flash(G.name ? G.name.toUpperCase() : "THROUGH THE GATE", lm.def0.name, 1.6);
        if (RJ.audio && RJ.audio.ring) RJ.audio.ring();
      }
      prev[i] = Math.abs(a) < G.hw * 3 ? b : null;
    });
  }

  /* ---- per frame ---- */
  let warmT = 0;
  function update(lm, dt, cam) {
    if (!cam) return;
    const W = RJ.world, d = Math.hypot(cam.position.x - lm.s.x, cam.position.z - lm.s.z), R = lm.def0.R;
    lm.dist = d;
    // shared work once per frame (the first castle in the list)
    let night = GC.night || 0;
    if (lm === GC.list[0]) {
      night = GC.night = K().tick(dt) || 0;
      pump(RJ.state && RJ.state.mode === "playing" ? 3 : 8);
      if (GC.warm && (warmT += dt) > 3) { dispose(GC.warm); GC.warm = null; }
    }
    if (!lm.farState && d < 160000) queue(lm, true);
    if (!lm.state && d < Math.max(32000, W.viewRange * 2.2)) queue(lm, false);
    if (lm.near && d > 95000) { dispose(lm.near.group); lm.near = null; lm.state = 0; lm.prevGate = null; }
    const N = lm.near, nearOK = !!N, camFar = (W.camera ? W.camera.far : W.viewRange) + R;
    if (N) {
      N.group.visible = d < camFar;
      if (N.group.visible && N.shown < N.reveal.length) for (let i = 0; i < 3 && N.shown < N.reveal.length; i++) N.reveal[N.shown++].visible = true;
      const edge = d - R;
      N.detail.visible = N.group.visible && edge < 4500;
      if (N.wins) N.wins.visible = N.group.visible && (edge < 5500 || (night > 0.25 && edge < 20000));
      if (N.fires) N.fires.visible = N.group.visible && (edge < 3500 || (night > 0.2 && edge < 14000));
      if (N.detail.visible) {
        const t = K().timeU.value;
        if (N.birds) K().flyBirds(N.birds, t);
        for (const e of N.extras) if (e.update) e.update(dt, t, night);
      }
      const pl = RJ.game && RJ.game.mode && RJ.game.mode.player;
      if (pl && pl.state === "flying" && d < R + 800) gateCheck(lm, pl); else lm.prevGate = null;
    }
    const F = lm.far;
    if (F) {
      // the far pass starts at half the view range; nearer, the full castle covers it
      F.group.visible = d < 160000 && (d + R > W.viewRange * 0.5 || !nearOK);
      if (F.group.visible) {
        const k = RJ.clamp((d - 12000) / 110000, 0, 0.72), fc = W.scene.fog ? W.scene.fog.color : null, day = 0.2 + 0.8 * RJ.smooth(-6, 14, W.sunElev);
        for (const m of F.mats) { const U = m.userData.U; U.ckFogK.value = k; if (fc) U.ckFogCol.value.copy(fc); U.ckBright.value = m.userData.glow ? 1 : day; }
        if (F.win) F.win.color.setRGB(1, 0.62, 0.28).multiplyScalar(night * 1.6 * (1 - k * 0.6));
      }
    }
    // the location banner: every time you arrive (leave and come back to see it again)
    const inR = R + 3500;
    if (d < inR && !lm.shown && RJ.game && RJ.game.mode && RJ.ui && RJ.ui.flash) { lm.shown = true; RJ.ui.flash(lm.def0.name.toUpperCase(), lm.def0.sub, 4); }
    else if (d > inR * 1.6) lm.shown = false;
  }

  /** Compile every castle material once while the flight loads (a tiny hidden sample of each), so the first castle
   * to come into view doesn't stall a frame on shader compiles. */
  function warmUp() {
    if (GC.warm) return;
    const W = RJ.world, g = new THREE.Group(); g.name = "gcastle:warm";
    for (const far of [false, true]) {
      const k = K().create({ seed: 1, R: 100, lod: far ? 2 : 0 });
      for (const m of ["stone", "rock", "roof", "trim", "plain", "ice", "water", "lava"]) { k.use(m, 0x888888); k.box(0, 0, 0, 40, 40, 40, 0); }
      k.merlon(0, 0, 0, 0, 1, 1, 1); k.win(0, 0, 0, 0, 1, 1, 1); k.fire(0, 0, 0, 1); k.flag(0, 0, 0, 10, 4, 3, 0, 0xff0000); k.birdFlock(0, 0, 0, 10, 1);
      const it = k.finish(); let r; while (!(r = it.next()).done);
      const out = r.value;
      for (const m of out.meshes.concat(out.detail, [out.wins, out.fires, out.birds].filter(Boolean))) { if (far) m.layers.set(W.BACK); m.frustumCulled = false; g.add(m); }
    }
    g.position.set(0, -20000, 0); g.scale.setScalar(0.001);
    W.scene.add(g); GC.warm = g; warmT = 0;
  }

  /** Hand every placed castle to the atlas. */
  GC.build = function (add) {
    try { warmUp(); } catch (e) { console.warn("Castle warm-up failed", e); }
    for (const d of GC.DEFS) {
      const s = GC.sites[d.id]; if (!s) continue;
      const lm = { group: null, s, def0: d, cx: s.x, cz: s.z, state: 0, farState: 0, dist: Infinity };
      lm.marker = V3(s.x, s.elev + d.H + 150, s.z);
      lm.heightAt = (x, z) => heightAt(lm, x, z);
      lm.solidAt = (p) => solidAt(lm, p);
      lm.update = (dt, cam) => update(lm, dt, cam);
      GC.list.push(lm);
      add(d.id, lm);
    }
  };
  /** World position of a castle's top and a viewpoint (tests and the companion's "take me to"). */
  GC.info = (id) => { const lm = GC.list.find((l) => l.def0.id === id); return lm && { x: lm.s.x, z: lm.s.z, elev: lm.s.elev, rot: lm.s.rot, H: lm.def0.H, R: lm.def0.R, loaded: lm.state === 2, far: lm.farState === 2, gates: lm.near ? lm.near.gates.length : 0 }; };
  /** Finish any pending builds now (tests). */
  GC.flush = () => pump(1e9);
})(window.RJ);

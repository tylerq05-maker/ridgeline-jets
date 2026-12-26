/* Jet City — Talcarra, the canyon city north-east of home, plan and shared tools (js/canyon-*.js).
 * A canyon 360 m deep runs in from the sea. Six terraces of carved houses climb both walls, bridges cross from side to side, and in a
 * round basin at the end stands the citadel on its rock. The water is the sea: ships sail up to the citadel's foot.
 *   canyon-kit.js    where everything is, the ground works, the terraces, the house fronts
 *   canyon-street.js the sea gate, the street with its bridges      canyon-heart.js  the basin, the citadel, the great fall
 *   canyon-life.js   what moves and lives      canyon-wonders.js  the falcons, the sky clock, the leaping water, the towers and gardens on the rim, the night show
 * Frame: local metres round (X0, Z0), y = 0 is the sea, +z towards the sea. All designs, names and signs are original. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate; if (!LK || !W || !EK) return;
  const CC = (RJ.canyon = { X0: 3700, Z0: -10950 }), { O, mix, hsh } = W, L = LK.L, B = LK.Builder.prototype, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;

  /* ======================= the lines of the canyon ======================= */
  // foot of the two walls, from the sea inwards to the north gate, one point every 36 m; C: the middle of the street
  const FOOT = { W: [[831,1597],[842,1563],[847,1528],[844,1492],[836,1457],[828,1422],[819,1387],[809,1352],[799,1318],[787,1284],[775,1250],[762,1216],[748,1183],[733,1150],[718,1118],[702,1085],[685,1054],[668,1022],[650,991],[632,960],[613,929],[594,898],[574,868],[554,838],[533,809],[512,780],[490,752],[467,724],[444,696],[421,668],[398,641],[375,613],[351,586],[327,559],[304,532],[280,505],[256,478],[232,451],[208,424],[183,398],[159,372],[134,346],[109,320],[84,294],[59,268],[33,243],[3,223],[-30,209],[-65,202],[-101,203],[-136,211],[-170,222],[-205,230],[-241,237],[-275,248],[-309,259],[-344,267],[-380,272],[-416,275],[-452,274],[-488,271],[-523,265],[-558,257],[-592,245],[-625,231],[-657,214],[-687,195],[-716,174],[-743,150],[-768,124],[-791,96],[-812,67],[-830,36],[-846,4],[-859,-30],[-870,-64],[-878,-99],[-883,-135],[-885,-171],[-884,-207],[-881,-243],[-874,-278],[-865,-313],[-853,-347],[-839,-380],[-822,-412],[-802,-442],[-780,-470],[-756,-497],[-730,-522],[-702,-545],[-672,-565],[-641,-583],[-609,-598],[-576,-613],[-545,-631],[-513,-649],[-481,-664],[-447,-676],[-412,-686],[-377,-694],[-341,-698],[-306,-700],[-270,-699],[-234,-695],[-198,-689],[-164,-680],[-130,-668],[-97,-654],[-65,-637],[-34,-618],[-15,-604]], E: [[1096,1594],[1085,1560],[1079,1525],[1072,1489],[1065,1454],[1057,1419],[1049,1384],[1040,1349],[1031,1314],[1021,1280],[1011,1245],[999,1211],[987,1177],[974,1144],[961,1110],[946,1077],[931,1045],[915,1012],[899,980],[883,948],[865,916],[848,885],[829,854],[811,823],[792,793],[773,762],[753,732],[732,703],[711,673],[690,644],[668,616],[645,588],[623,560],[600,532],[576,505],[553,477],[530,450],[506,423],[482,396],[459,368],[435,341],[411,315],[387,288],[362,261],[338,235],[313,209],[288,183],[263,157],[238,131],[213,105],[188,79],[167,51],[151,18],[143,-17],[142,-53],[148,-88],[158,-123],[164,-158],[169,-194],[170,-230],[169,-266],[165,-302],[158,-337],[148,-372],[136,-405],[121,-438],[104,-470],[85,-500],[63,-529],[39,-556],[13,-581],[-15,-604],[-15,-604]] };
  CC.MID = [[1000,1980],[999,1895],[997,1773],[985,1640],[961,1502],[926,1354],[880,1210],[820,1073],[749,939],[670,810],[582,688],[486,571],[390,460],[295,353],[200,252],[110,160],[21,73],[-62,-6],[-120,-60]];
  /** Terrace k: height of its floor and how far its front edge stands back from the foot. The last one is the rim. */
  CC.Y = [6, 64, 122, 180, 238, 296, 354]; CC.SET = 26; CC.RIM = 354;
  const N = {}; for (const k of ["W", "E"]) { const P = FOOT[k], o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let j = 0; j < 4; j++) { const t = j / 4, f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); o.push([f(0), f(1)]); } } o.push(P[P.length - 1].slice());
    const s = k === "W" ? 1 : -1; let D = 0; N[k] = o.map((p, i) => { const a = o[Math.max(0, i - 3)], b = o[Math.min(o.length - 1, i + 3)], x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; if (i) D += Math.hypot(p[0] - o[i - 1][0], p[1] - o[i - 1][1]); return { x: p[0], z: p[1], nx: (s * z) / l, nz: (-s * x) / l, d: D }; }); }
  CC.WALL = N; // n points into the rock
  CC.LEN = { W: N.W[N.W.length - 1].d, E: N.E[N.E.length - 1].d };
  /** Point at d metres along a wall, set back by o: [x, z, yaw of a front there (looking into the canyon)]. */
  CC.at = function (w, d, o) { const l = N[w]; let i = Math.max(0, Math.min(l.length - 2, Math.floor((d / CC.LEN[w]) * (l.length - 1)))); while (i > 0 && l[i].d > d) i--; while (i < l.length - 2 && l[i + 1].d < d) i++; const a = l[i], b = l[i + 1], t = Math.max(0, Math.min(1, (d - a.d) / (b.d - a.d))), nx = mix(a.nx, b.nx, t), nz = mix(a.nz, b.nz, t), q = Math.hypot(nx, nz) || 1; return [mix(a.x, b.x, t) + (nx / q) * (o || 0), mix(a.z, b.z, t) + (nz / q) * (o || 0), Math.atan2(-nx, -nz)]; };
  /** The line of a wall between d0 and d1, set back by o, a point about every st metres; b.cliff, b.face and deck fronts face the canyon when it is drawn in this order. */
  CC.line = function (w, d0, d1, o, st) { const n = Math.max(1, Math.round((d1 - d0) / (st || 9))), r = []; for (let i = 0; i <= n; i++) { const p = CC.at(w, mix(d0, d1, i / n), o); r.push([p[0], p[1]]); } return w === "E" ? r.reverse() : r; };

  const TR = {};
  /** A terrace line: wall w set back by off. len: its true length; at(s) → [x, z, yaw, d of the foot]; pt(d) → [x, z]. */
  CC.track = function (w, off) { const id = w + off; if (TR[id]) return TR[id]; const n = Math.ceil(CC.LEN[w] / 3), P = [], D = [0]; for (let i = 0; i <= n; i++) { const d = (CC.LEN[w] * i) / n, q = CC.at(w, d, off); P.push([q[0], q[1], q[2], d]); if (i) D.push(D[i - 1] + Math.hypot(q[0] - P[i - 1][0], q[1] - P[i - 1][1])); }
    return (TR[id] = { w, off, len: D[n], at(s) { let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (D[m] <= s) a = m; else b = m; } const t = Math.max(0, Math.min(1, (s - D[a]) / (D[b] - D[a] || 1))), p = P[a], q = P[b]; let e = q[2] - p[2]; if (e > PI) e -= TAU; if (e < -PI) e += TAU; return [mix(p[0], q[0], t), mix(p[1], q[1], t), p[2] + e * t, mix(p[3], q[3], t)]; } }); };
  /** The axis of the upper canyon behind the great fall: u across, v inwards from the lip. */
  CC.AX = { x: 0, z: -640, dx: 0.4245, dz: -0.9054 }; CC.uv = (x, z) => { const A = CC.AX, a = x - A.x, b = z - A.z; return [a * -A.dz + b * A.dx, a * A.dx + b * A.dz]; }; CC.xz = (u, v) => { const A = CC.AX; return [A.x - u * A.dz + v * A.dx, A.z + u * A.dx + v * A.dz]; };
  /** Is this point in the gap through which the river comes? */
  CC.gap = (x, z, m) => { const [u, v] = CC.uv(x, z); return abs(u) < 96 + (m || 0) && v > -120; };
  /** Straight across the street at MID[i]: the two ends on terrace k: { a, b, c middle, len, ry, y }. */
  CC.cross = function (i, k) { const M = CC.MID, p = M[i], q = M[Math.min(M.length - 1, i + 1)], o = M[Math.max(0, i - 1)], l = Math.hypot(q[0] - o[0], q[1] - o[1]), tx = (q[0] - o[0]) / l, tz = (q[1] - o[1]) / l, E = {}; for (const w of ["W", "E"]) { const T = CC.track(w, 26 * k); let m = 1e9; for (let s = 0; s < Math.min(T.len, 2400); s += 2) { const e = T.at(s), v = abs((e[0] - p[0]) * tx + (e[1] - p[1]) * tz), h = Math.hypot(e[0] - p[0], e[1] - p[1]); if (h < 420 && v < m) { m = v; E[w] = e; } } } const a = E.W, b = E.E, dx = b[0] - a[0], dz = b[1] - a[1]; return { a, b, c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], len: Math.hypot(dx, dz), ry: Math.atan2(-dz, dx), y: CC.Y[k] }; };

  /* ======================= the ground ======================= */
  const R0 = CC.RIM - 0.8, DEEP = -5.6; /* shallow enough for the bed to turn the water turquoise */ CC.MESA = { x: -470, z: -170, r: 205, y: 232 }; CC.GATE = { x: -15, z: -604, y: 112, w: 78 };
  CC.NOSE = [[170, -190, 0]]; // where the street opens into the basin
  LK.plan((gen, plan, sites) => {
    const ops = [], M = CC.MID, set = (op, x0, z0, x1, z1, e, r, fall, o) => ops.push(Object.assign({ op, x0, z0, x1, z1, e0: e, e1: e, r, fall }, o));
    for (let i = 0; i < M.length - 1; i++) set("set", ...M[i], ...M[i + 1], R0, 352, 190); set("set", -300, -230, -430, -180, R0, 716, 190); // the plateau, level to the rim
    set("cut", 0, -640, 150, -960, CC.GATE.y - 3, 62, 96); // the upper canyon behind the great fall
    for (let i = 0; i < M.length - 1; i++) set("cut", ...M[i], ...M[i + 1], DEEP, 164, 163); set("cut", -300, -230, -300, -230, DEEP, 523, 162); set("cut", -430, -180, -430, -180, DEEP, 509, 162);
    for (const q of CC.NOSE) set("cut", q[0], q[1], q[0], q[1], DEEP, q[2], 163);
    set("set", CC.MESA.x, CC.MESA.z, CC.MESA.x, CC.MESA.z, CC.MESA.y - 10, 90, 84);
    for (let i = 0; i < M.length - 1; i++) { set("dry", ...M[i], ...M[i + 1], 0, 330, 0); set("open", ...M[i], ...M[i + 1], 0, 390, 40); if (i > 3) { set("mown", ...M[i], ...M[i + 1], 0, 500, 70, { lush: true }); set("pave", ...M[i], ...M[i + 1], 0, 312, 30); } } set("dry", -365, -205, -365, -205, 0, 700, 0); set("open", -365, -205, -365, -205, 0, 760, 40); set("mown", -365, -205, -365, -205, 0, 880, 80, { lush: true }); set("pave", -365, -205, -365, -205, 0, 690, 30); set("open", 0, -640, 150, -960, 0, 150, 40);
    sites.push({ type: "works", kind: "talcarra", x: CC.X0, z: CC.Z0, r: 2150, fall: 1, noClear: true, sea: true, ops });
  });
})(window.RJ);

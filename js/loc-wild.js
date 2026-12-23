/* Jet City — small shared helpers for the far realms and wild places (js/loc-peaks.js, loc-observatory.js, loc-redwoods.js, loc-arch.js …).
 * Everything itself comes from the life kit (docs/transform/LIFEKIT.md); this only saves repeating the same few lines in every place. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit; if (!LK) return;
  const L = LK.L, P = LK.people, M = LK.moves, TAU = Math.PI * 2, W = (RJ.wild = {}), mix = (a, b, t) => a + (b - a) * t;
  const O = (W.O = (l, c, o) => Object.assign({ l, c: typeof c === "number" ? LK.rgb(c) : c }, o)); W.mix = mix; W.NEAR = [130, 620, 1e5]; W.MID = [220, 1100, 1e5]; W.BIG = [320, 1600, 1e5];
  /** Hide the old landmark while its new version is there (its collisions stay). */
  W.old = (S, id) => { const u = S.update; S.update = function (S, dt, cam, d) { const lm = RJ.atlas.byId[id]; if (lm && lm.group) lm.group.visible = false; if (u) u(S, dt, cam, d); }; return S; };
  /** One person. */
  W.ppl = (S, kit, act, x, z, yaw, o) => P.add(S, Object.assign({ kit, act, x, z, yaw: yaw || 0 }, o));
  /** Someone walks along points [x, y, z] one after the other; done(p) at the end. */
  W.march = (p, pts, speed, act, wait, done) => { let i = 0; p.brain = (p, now) => { if (i < pts.length) { const q = pts[i++]; p.next = now + p.go(q[0], q[1], q[2], speed, act); } else { p.next = 1e9; p.brain = null; p.do("stand"); if (done) done(p); } }; p.next = LK.now + (wait || 0); };
  W.rest = (p, x, y, z, yaw, act) => { p.brain = null; p.next = 1e9; p.settle(LK.now); p.x = x; p.y = y; p.z = z; p.yaw = p.py = yaw; p.show(true); p.do(act || "stand"); };
  /** Points along a line on the ground, `up` above it, one every `step` metres; smooth: evened out (never below the ground). */
  W.drape = (S, pts, step, up, smooth) => { const o = []; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) o.push([mix(a[0], b[0], k / n), 0, mix(a[1], b[1], k / n)]); } o.push([pts[pts.length - 1][0], 0, pts[pts.length - 1][1]]); for (const q of o) q[1] = S.ground(q[0], q[2]) + up; for (let j = 0; j < (smooth || 0); j++) { const y = o.map((q, i) => (o[Math.max(0, i - 1)][1] + q[1] * 2 + o[Math.min(o.length - 1, i + 1)][1]) / 4); o.forEach((q, i) => (q[1] = Math.max(S.ground(q[0], q[2]) + up * 0.6, y[i]))); } return o; };
  /** A raised path or berm along points: flat top, banks that reach down into the coarse ground. */
  W.berm = (b, p, w, deep, spread, top, bank) => { b.band(p, -w / 2, w / 2, 0, top); for (const s of [1, -1]) b.edge(p, (s * w) / 2, 0, -deep, s > 0, bank || top, s * spread); };
  /** Domed expedition tent; its colour comes with the copy (scatter with tint). */
  W.dome = (b, w, h, d, lit) => { const n = b.lod > 1 ? 6 : b.lod ? 8 : 12, m = b.lod ? 3 : 4, Q = (i, j) => { const a = (i / n) * TAU, e = (j / m) * 1.5; return [(Math.sin(a) * Math.cos(e) * w) / 2, Math.sin(e) * h, (Math.cos(a) * Math.cos(e) * d) / 2]; }; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) b.quad(Q(i - 0.5, j), Q(i + 0.5, j), Q(i + 0.5, j + 1), Q(i - 0.5, j + 1), O(L.fabric, i === 0 && j < 2 ? [0.16, 0.15, 0.15] : j === m - 1 ? [1.25, 1.22, 1.15] : [1, 1, 1], { t: 1, w: lit ? 253 : 0 })); if (!b.lod) for (let i = 0; i < n; i += 3) for (let j = 0; j < m; j++) { const s = 1.02, A = Q(i + 0.5, j), B = Q(i + 0.5, j + 1); b.beam(A.map((v) => v * s), B.map((v) => v * s), 0.05, 0.05, O(L.plain, 0x2a2c30)); } };
  /** Long tunnel tent for meals, stores and beds, along z. */
  W.hall = (b, x, y, z, ry, w, h, d, c, o) => { o = o || {}; b.push(x, y, z, ry); const n = b.lod > 1 ? 5 : 9, C = LK.rgb(c), P2 = (i, Z) => { const a = Math.PI * (i / n); return [Math.cos(a) * w / 2, Math.pow(Math.sin(a), 0.8) * h, Z]; }, k = b.lod ? 1 : Math.round(d / 2); for (let i = 0; i < n; i++) for (let q = 0; q < k; q++) { const z0 = -d / 2 + (d * q) / k, z1 = z0 + d / k, s = i === (n >> 1) || q % 3 === 2 ? 0.82 : 1; b.quad(P2(i, z1), P2(i, z0), P2(i + 1, z0), P2(i + 1, z1), O(L.fabric, C.map((v) => v * s), { w: 253 })); } for (const s of [1, -1]) for (let i = 0; i < n; i++) { const A = P2(i, s * d / 2), B = P2(i + 1, s * d / 2), m = [0, 0, s * d / 2]; if (s > 0) b.tri(m, A, B, O(L.fabric, C.map((v) => v * 0.7))); else b.tri(m, B, A, O(L.fabric, C.map((v) => v * 0.7))); } if (b.lod < 2) { b.quad([-0.7, 0, d / 2 + 0.04], [0.7, 0, d / 2 + 0.04], [0.6, Math.min(2, h * 0.8), d / 2 + 0.04], [-0.6, Math.min(2, h * 0.8), d / 2 + 0.04], O(L.fabric, [0.9, 0.75, 0.45], { w: 255 })); } b.pop(); };
  /** Camera: W.shot(p, l, [from], [at], field of view). */
  W.shot = (p, l, a, c, f) => { p[0] = a[0]; p[1] = a[1]; p[2] = a[2]; l[0] = c[0]; l[1] = c[1]; l[2] = c[2]; return f; };
  /** A thing carried under a helicopter, a load, a block …: own mover type made with the kit's Shape. */
  W.type = (id, o, make) => { if (!M.types[id]) M.define(id, Object.assign({ len: 4, wb: 1, top: 2, far: 400, gone: 5000, make }, o)); };
})(window.RJ);

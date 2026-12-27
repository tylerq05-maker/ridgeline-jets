/* Jet City — life between the big places: homes, farms, small towns and the roads that join them (docs/transform/homes).
 * js/homes-data.js says where they stand, js/homes-models.js holds the buildings they share, js/homes-green.js and
 * js/homes-wild.js the kinds. A kind is one function that lays a place out in its own metres:
 *     HM.kind("dairy", { … }, (H) => { H.put("barn", 40, -60, 0.2); H.field(…); H.tree(…); H.life(async (S) => { … }); });
 * It runs twice: when the ground is planned (for the trees and ponds) and when the place is built. The street comes in at
 * (0, 460) and (0, -460), a side road at (-460, 0). The ground is an even, gently tilted plane 430 m round the middle.
 * Cost: near by, buildings are copies of shared models in three stages; from further away the whole place is ONE mesh. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, DATA = RJ.homesData; if (!LK || !W || !EK || !DATA) return;
  const L = LK.L, X = LK.fx, M = LK.moves, P = LK.people, { O, mix, hsh } = W, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, FLAT = 425, GATE = 460, SMALL = 84, BIG = 1.6 /* single homes are laid out at 1 and then made this much larger, so they can be seen from a jet; people and cars keep their size */;
  const HM = (RJ.homes = { kinds: {}, models: {}, crops: {}, list: [], made: {} });
  /** A building or thing shared by all places. size: [width, depth, height] for collisions (omit: nothing solid); o: { deep, dist, plant } */
  HM.model = (id, size, make, o) => { HM.models[id] = Object.assign({ id, size, make }, o); };
  HM.kind = (id, o, lay) => { HM.kinds[id] = Object.assign({ id, lay }, o); };
  /** Which surfaces take the tint of a copy: those in the model's own wall colour (m.tint: that colour, a list, or true for all). */
  const paintable = (b, T) => { const L_ = T === true ? null : typeof T === "function" ? [] : Array.isArray(T[0]) ? T : [T], hit = (o) => o && o.t == null && o.c && (!L_ || (typeof T === "function" && T(o.c)) || L_.some((t) => abs(t[0] - o.c[0]) + abs(t[1] - o.c[1]) + abs(t[2] - o.c[2]) < 0.02)); for (const k of ["quad", "tri", "lathe", "lump", "beam", "box"]) { const f = b[k]; b[k] = function (...a) { const i = a.length - 1; if (hit(a[i])) a[i] = Object.assign({}, a[i], { t: 1 }); return f.apply(this, a); }; } };
  /** The three stages of a model, one per step, made once and shared. */
  /** Faces without a lamp get a mark that makes them dark at night: 251 fields and roads, 252 walls and roofs. */
  const dusk = (g, v) => { const a = g && g.attributes.aM; if (a) { const q = a.array; for (let i = 1; i < q.length; i += 4) if (!q[i]) q[i] = v; } return g; };
  const geos = async (id) => { if (HM.made[id]) return HM.made[id]; const m = HM.models[id]; if (!m) throw new Error("no model " + id); const g = []; for (const k of [0, 1, 2]) { g.push(LK.levels((b, l) => { if (l === k) { if (m.tint) paintable(b, m.tint); m.make(b, l); } })[k]); await LK.breathe(); } for (const x of g) dusk(x, id.startsWith("crop-") ? 251 : 252); return (HM.made[id] = g); };
  HM.geos = geos;

  /* ======================= the layout of one place ======================= */
  function Layout(p, no) { this.p = p; this.R = p.small ? SMALL : FLAT; /* the even ground reaches this far */ this.no = no; this.items = []; this.trees = []; this.plants = []; this.used = []; this.draws = []; this.tiles = []; this.lamps = []; this.ops = []; this.waters = []; this.lives = []; this.streets = []; this.dry = p.dry; this.n = 0; /* the side of the road for the main thing: away from the side road, which always comes from -x */ this.side = p.used & 4 || no % 2 ? 1 : -1; }
  const H = Layout.prototype;
  /** A steady random number 0..1 for this place. */
  H.r = function (k) { return hsh(this.no * 13 + 7, k == null ? ++this.n * 1.37 + 90 : k); };
  H.pick = function (a, k) { return a[Math.floor(this.r(k) * a.length) % a.length]; };
  H.y = function (x, z) { return this.p.a * x + this.p.b * z; };
  H.free = function (x, z, r) { return Math.hypot(x, z) + r * 0.6 < this.R - 4 && !this.used.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2] + r) && !this.streets.some((s) => s.near(x, z) < s.w / 2 + r); };
  H.keep = function (x, z, r) { this.used.push([x, z, r]); };
  /** Nothing stands on a road: a building that would touch one moves aside (up to 48 m), a house in a row is left out. Returns [x, z] or null. */
  H.clear = function (w, d, x, z, ry, row) {
    const c = cos(ry), s = sin(ry), A = Math.ceil(w / 5) + 1, B = Math.ceil(d / 5) + 1; for (let n = 0; n < 17; n++) {
      let hit = null; for (const t of this.streets) { for (let i = 0; i < A * B && !hit; i++) { const u = ((i % A) / (A - 1) - 0.5) * w, v = (Math.floor(i / A) / (B - 1) - 0.5) * d; if (t.near(x + u * c + v * s, z - u * s + v * c) < t.w / 2 + 0.6) hit = t; } if (hit) break; }
      if (!hit) return [x, z]; if (row) return null; let gx = hit.near(x + 1, z) - hit.near(x - 1, z), gz = hit.near(x, z + 1) - hit.near(x, z - 1); const l = Math.hypot(gx, gz); if (l < 0.2) { gx = 0; gz = 1; } else { gx /= l; gz /= l; } x += gx * 3; z += gz * 3;
    } return null;
  };
  /** Put a model down. o: { s size, c tint, y lift, free: only where there is room (returns false otherwise), r room round it, soft: nothing solid } */
  H.put = function (id, x, z, ry, o) {
    o = o || {}; const m = HM.models[id], s = o.s || 1; if (m && m.size && !o.soft && o.r !== 0) { const p = this.clear(m.size[0] * s, m.size[1] * s, x, z, ry || 0, /^(town|cottage)/.test(id)); if (!p) return false; x = p[0]; z = p[1]; } const r = o.r != null ? o.r : m && m.size ? Math.max(m.size[0], m.size[1]) * 0.5 * s : 2; if (o.free && !this.free(x, z, r)) return false; if (o.r !== 0) this.keep(x, z, r);
    const it = { id, x, z, y: this.y(x, z) + (o.y || 0), ry: ry || 0, s, c: o.c, sy: o.sy }; this.items.push(it);
    if (m && m.size && !o.soft) { it.solid = [x, z, m.size[0] * s, m.size[1] * s, this.y(x, z) + m.size[2] * s * (o.sy || 1), ry || 0]; it.road = o.r !== 0; (this.solids = this.solids || []).push(it.solid); } return true;
  };
  /** A tree of the game's own woods: kind 0 spruce 1 pine 2 fir 3 oak 4 birch 5 dead 6 palm 7 shrub, height in metres. */
  H.tree = function (x, z, k, h) { this.trees.push([x, z, k, h]); };
  /** Trees along a line, every `step` metres. */
  H.row = function (x0, z0, x1, z1, step, k, h, o) { const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step)); for (let i = 0; i <= n; i++) { const x = mix(x0, x1, i / n), z = mix(z0, z1, i / n); if (!o || !o.free || this.free(x, z, 3)) this.tree(x, z, k, h * (0.88 + hsh(i + this.no, x0 + 3) * 0.24)); } };
  /** A loose wood: n trees inside x, z, r, where there is room. */
  H.wood = function (x, z, r, n, kinds, h0, h1) { for (let i = 0; i < n; i++) { const a = this.r() * TAU, d = Math.sqrt(this.r()) * r, tx = x + sin(a) * d, tz = z + cos(a) * d; if (this.free(tx, tz, 5)) this.tree(tx, tz, kinds[i % kinds.length], mix(h0, h1, this.r())); } };
  /** Small plants of our own (fruit trees, vines, palms …) in their own colour: geo "bloom" | "palm" | "cypress" | "vine" | "bush". */
  H.plant = function (geo, x, z, h, w, c, ry) { this.plants.push({ geo, x, z, y: this.y(x, z) - 0.2, sx: h * (w || 0.8), sy: h, ry: ry == null ? x * 1.7 + z : ry, c: c || [0.4, 0.54, 0.22] }); };
  /** A street or lane along points [x, z]. o: { l, c, walk, lines, lamps: metres between lamps, cars } */
  H.street = function (pts, w, o) {
    const s = { pts, w, o: o || {}, near(x, z) { let m = 1e9; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], u = b[0] - a[0], v = b[1] - a[1], t = LK.clamp(((x - a[0]) * u + (z - a[1]) * v) / (u * u + v * v || 1), 0, 1); m = Math.min(m, Math.hypot(x - a[0] - u * t, z - a[1] - v * t)); } return m; } };
    this.streets.push(s); return s;
  };
  /** The through road and, if a neighbour lies that way, the side road. */
  H.through = function (w, o) { const g = this.p.used, l = [], n = this.no * 1.3; for (let i = 0; i <= 20; i++) { const z = mix(-GATE, GATE, i / 20); l.push([sin((z / GATE) * PI) * sin(n) * 9, z]); } const a = this.street(l, w || 9, o); if (g & 4) this.street([[-GATE, 0], [-GATE * 0.5, sin(n) * 3], [0, 0]], w || 9, o); return a; };
  /** Fields: a grid of 24 m tiles of one crop. c: one colour or a list (stripes). */
  H.field = function (x, z, nx, nz, ry, crop, c, o) { o = o || {}; const co = cos(ry), si = sin(ry), k0 = crop === "grass" ? 0.82 : 1, cs = (Array.isArray(c && c[0]) ? c : [c || [1, 1, 1]]).map((q) => q.map((v) => v * k0)), T = 24; let k = 0; for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const u = (i - (nx - 1) / 2) * T, v = (j - (nz - 1) / 2) * T, X_ = x + u * co + v * si, Z_ = z - u * si + v * co; if (Math.hypot(X_, Z_) > this.R - 12 || (o.ok && !o.ok(X_, Z_, u, v)) || (o.free !== false && !this.free(X_, Z_, 13))) continue; const q = cs[(o.by === "z" ? j : i) % cs.length], t = 0.93 + hsh(i * 7 + j, this.no) * 0.14; this.tiles.push({ crop, x: X_, z: Z_, ry, c: q.map((w) => w * t), u, v, i, j }); k++; } if (o.claim !== false && k) this.field.last = [x, z]; return k; };
  /** Everything only this place has: fn(b, lod, y(x, z)). */
  H.draw = function (fn, o) { this.draws.push([fn, o || {}]); };
  H.light = function (x, y, z, c, s) { const k = c || [1, 0.78, 0.48]; this.lamps.push([x, this.y(x, z) + y, z, k[0], k[1], k[2], s || 2]); };
  /** A pond or lake: outline round x, z of half widths rx, rz; water `drop` metres under the ground there. */
  H.pond = function (x, z, rx, rz, drop, o) { o = o || {}; const y = o.y != null ? o.y : Math.min(this.y(x + rx, z), this.y(x - rx, z), this.y(x, z + rz), this.y(x, z - rz)) - (drop == null ? 1.2 : drop), R = Math.min(rx, rz), a = rx > rz ? [rx - R, 0] : [0, rz - R]; this.ops.push({ op: "cut", x0: x - a[0], z0: z - a[1], x1: x + a[0], z1: z + a[1], e0: y - 5, r: R - 14, fall: 34, wob: o.wob || 0 }, { op: "water", x0: x - a[0], z0: z - a[1], x1: x + a[0], z1: z + a[1], e0: y, r: R + 40, fall: 0 }); this.used.push([x, z, Math.max(rx, rz) + 8]); return y; };
  /** A pool with clear water, a rim and light in it. P: outline (EK.round, EK.rect). */
  H.pool = function (P_, o) { o = o || {}; let y = -1e9, cx = 0, cz = 0; for (const q of P_) { y = Math.max(y, this.y(q[0], q[1])); cx += q[0] / P_.length; cz += q[1] / P_.length; } y = o.y != null ? o.y : y + 0.5; this.waters.push({ P: P_, y, c: o.c, deep: o.deep || 3, glow: o.glow == null ? 1 : o.glow, rough: o.rough, mid: [cx, cz], rim: o.rim || [1, 0.96, 0.88] }); return y; };
  /** People, animals, cars, sounds: async fn(S, H), run last. */
  H.life = function (fn) { this.lives.push(fn); };
  /** A lawn, terrace, square … under the things of a place: flat outline a little above the ground. */
  H.floor = function (P_, o) { if (o.l === L.plaster && o.c[1] > o.c[0]) o = Object.assign({}, o, { c: o.c.map((v) => v * 0.82) }); /* lawn */ this.draw((b, l, y) => { const up = (o.up || 0.25); if (o.level != null) { b.deck(P_, o.level, 1.6, O(o.l, o.c)); return; } let cx = 0, cz = 0; for (const q of P_) { cx += q[0] / P_.length; cz += q[1] / P_.length; } const n = P_.length, R = o.rep || LK.REP[o.l || 0], v = (q, k) => [q[0], y(q[0], q[1]) + up + (k || 0), q[1]], uv = (q) => [q[0] / R[0], q[1] / R[1]]; for (let i = 0; i < n; i++) { const a = P_[i], c = P_[(i + 1) % n]; b.tri(v(a), v(c), v([cx, cz]), O(o.l, o.c, { uv: [uv(a), uv(c), uv([cx, cz])], n: [0, 1, 0], rep: o.rep })); } }); };

  /** Middle of the through road at z. */
  H.cx = function (z) { return sin((z / GATE) * PI) * sin(this.no * 1.3) * 9; };
  /** Models side by side along a line, fronts to its right hand side (the side of (-dz, dx)). ids: one or a list; gap: metres between; o: { s, skip: share left out, set: metres back from the line, tone } → what was placed [[x, z, ry, id], …] */
  H.line = function (ids, x0, z0, x1, z1, o) {
    o = o || {}; const a = Array.isArray(ids) ? ids : [ids], l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l, ry = Math.atan2(-uz, ux), out = []; let d = 0, k = Math.floor(this.r() * 7);
    while (d < l) { const id = a[k++ % a.length], m = HM.models[id].size, s = o.s || 1, w = m[0] * s; if (d + w > l) break; const t = d + w / 2, back = (o.set || 0) + (m[1] * s) / 2, x = x0 + ux * t + uz * back, z = z0 + uz * t - ux * back; if (!(o.skip && this.r() < o.skip) && (o.free === false || this.free(x, z, Math.min(w, m[1] * s) * 0.45)) && Math.hypot(x, z) < FLAT - 20) { this.put(id, x, z, ry, { s, r: Math.max(w, m[1] * s) * 0.46, c: o.tone === false ? null : HM.tone(this.no * 31 + k) }); out.push([x, z, ry, id]); } d += w + (o.gap == null ? 2 : o.gap); } return out;
  };
  /** Something that turns: a mill's sails, a wind pump. h: metres above the ground, v: radians a second. */
  H.spin = function (id, x, z, h, ry, v) { (this.spins = this.spins || []).push({ id, x, z, y: this.y(x, z) + h, ry, v }); };
  /** Life in short: { crowds: [[x, z, r or [w, d], n, kit, stroll]], graze: [[type, x, z, r, n]], park: [[type, x, z, ry]], traffic: n, walk: [[[x, z], …], …], walkers: n, kit, sound: [[kind, x, z, r, vol]], smoke: [[x, z, height]], at } — and the place reacts to a low jet. */
  H.live = function (o) {
    const K = this.p.small ? BIG : 1; if (K > 1) { const m = (l, f) => (l || []).map(f); o = Object.assign({}, o, { crowds: m(o.crowds, ([x, z, a, n, ...r]) => [x * K, z * K, Array.isArray(a) ? [a[0] * K, a[1] * K] : a * K, Math.round(n * 1.3), ...r]), graze: m(o.graze, ([t, x, z, r, n]) => [t, x * K, z * K, r * K, Math.round(n * 1.4)]), park: m(o.park, ([t, x, z, ...r]) => [t, x * K, z * K, ...r]), smoke: m(o.smoke, (q) => q.map((v) => v * K)), sound: m(o.sound, ([k, x, z, r, v]) => [k, x * K, z * K, r * 1.3, v]) }); }
    this.life(async (S, h) => {
      const g = [], an = [], cars = [], at = (q, up) => [q[0], h.y(q[0], q[1]) + (up || 0), q[1]], kinds = new Set();
      for (const [x, z, a, n, kit, stroll, more] of o.crowds || []) { const c = P.group(); P.crowd(S, Object.assign({ x, z }, Array.isArray(a) ? { w: a[0], d: a[1] } : { r: a }), Math.round(n * (LK.q() ? 1 : 0.6)), Object.assign({ kit, stroll: stroll == null ? 0.4 : stroll, group: c }, more)); g.push(c); } await LK.breathe();
      for (const q of o.graze || []) kinds.add(q[0]); for (const q of o.park || []) kinds.add(q[0]); if (o.traffic) for (const k of ["sedan", "van", "pickup", "suv"]) kinds.add(k); if (kinds.size) await M.ready([...kinds]);
      for (const [t, x, z, r, n] of o.graze || []) an.push(...(M.graze(S, t, { x, z, r }, n) || []));
      for (const [t, x, z, ry, c] of o.park || []) { const m = M.add(S, t, { x, y: h.y(x, z) + (o.lift || 0.3), z, yaw: ry, color: c == null ? undefined : c }); m.still = true; cars.push(m); }
      const st = h.streets[0] && h.streets[0].line; if (o.traffic && st) { const off = (k) => st.map((v, i) => { const a = st[Math.max(0, i - 1)], b = st[Math.min(st.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [v[0] - ((b[2] - a[2]) / d) * k, v[1] + 0.05, v[2] + ((b[0] - a[0]) / d) * k]; }), w = h.streets[0].w * 0.25; M.traffic(S, M.path(S, off(w).concat(off(-w).reverse()), { loop: true }), ["sedan", "van", "pickup", "suv"], LK.q() ? o.traffic : Math.ceil(o.traffic / 2), { speed: 10 }); }
      if (o.walk) P.walkers(S, P.net(S, o.walk.map((l) => { const e = []; for (let i = 0; i < l.length - 1; i++) { const n = Math.max(1, Math.round(Math.hypot(l[i + 1][0] - l[i][0], l[i + 1][1] - l[i][1]) / 14)); for (let k = 0; k < n; k++) e.push(at([mix(l[i][0], l[i + 1][0], k / n), mix(l[i][1], l[i + 1][1], k / n)], o.step || 0.32)); } e.push(at(l[l.length - 1], o.step || 0.32)); return e; }), { step: 14, w: 1.6 }), Math.round((o.walkers || 14) * (LK.q() ? 1 : 0.6)), { kit: o.kit || ["city", "tourist"], stops: ["talk", "lookup"] });
      for (const [k, x, z, r, v] of o.sound || []) LK.sound.add(S, { kind: k, x, y: h.y(x, z) + 4, z, r: r || 200, vol: v || 0.4 });
      for (const [x, z, y] of o.smoke || []) X.emitter(S, { x, y: h.y(x, z) + y, z, n: 9, vel: [0.3, 1.8, 0], spread: 0.25, life: 7, size: [0.7, 4.6], grav: 0, wind: 0.5, col: [[0.62, 0.62, 0.64], [0.78, 0.78, 0.8]], alpha: 0.16, reach: 900 });
      const c = o.at || (o.crowds && o.crowds[0]) || [0, 0]; EK.react(S, { groups: g, animals: an, cars, h: 240, r: 420, at: at(c, 3) });
    });
  };

  const spec = (a, no) => { const [k, x, z, y, gx, gz, rot, used] = a, r = rot / 100, c = cos(r), s = sin(r), X_ = gx / 1000, Z_ = gz / 1000; return { k, x, z, y, gx: X_, gz: Z_, rot: r, used, a: X_ * c - Z_ * s, b: X_ * s + Z_ * c, id: "home-" + no }; };
  HM.places = DATA.places.map(spec); for (const a of DATA.small || []) { const p = spec([...a.slice(0, 7), 0], HM.places.length); p.small = true; p.lane = a[7] || 0; HM.places.push(p); } // (single homes come after the big places, so those keep their numbers)
  HM.places.forEach((p) => { p.dry = /^(hacienda|oasis|roadstop|mirrors|pueblo|villa|pivot|s-adobe|s-desert|s-ranch|s-camp)$/.test(p.k); });
  const grow = (h, K) => { const xz = (o) => { o.x *= K; o.z *= K; if (o.y != null) o.y *= K; return o; };
    for (const i of h.items) { xz(i); i.s *= K; } for (const q of h.solids || []) for (const n of [0, 1, 2, 3, 4, 6]) if (q[n] != null) q[n] *= K; for (const t of h.trees) { t[0] *= K; t[1] *= K; t[3] *= 1.12; } for (const t of h.plants) { xz(t); t.sx *= K; t.sy *= K; } for (const t of h.tiles) { t.x *= K; t.z *= K; t.s = K; }
    for (const l of h.lamps) { for (const n of [0, 1, 2]) l[n] *= K; l[6] *= 1.3; } for (const o of h.ops) for (const n of ["x0", "z0", "x1", "z1", "r", "fall", "e0", "e1"]) if (o[n] != null) o[n] *= K; for (const w of h.waters) { w.P = w.P.map((q) => [q[0] * K, q[1] * K]); w.y *= K; w.mid = w.mid.map((v) => v * K); }
    for (const t of h.streets) { for (let i = 0; i < t.pts.length; i++) t.pts[i] = [t.pts[i][0] * K, t.pts[i][1] * K]; t.w *= 1.35; } for (const q of h.spins || []) { xz(q); q.s = K; } h.K = K; h.R *= K; };
  const lay = (p, no) => { const h = new Layout(p, no), k = HM.kinds[p.k]; if (!k) return null; k.lay(h); if (h.parking) { const [x, z, r] = h.parking; h.trees = h.trees.filter((t) => Math.hypot(t[0] - x, t[1] - z) > r + 2); h.plants = h.plants.filter((t) => Math.hypot(t.x - x, t.z - z) > r); } if (p.small) grow(h, BIG);
    // streets laid after a building: the same rule once more
    h.items = h.items.filter((i) => { if (!i.road) return true; const q = i.solid, r = h.clear(q[2], q[3], i.x, i.z, i.ry, /^(town|cottage)/.test(i.id)); if (!r) { h.solids.splice(h.solids.indexOf(q), 1); return false; } if (r[0] !== i.x || r[1] !== i.z) { const d = h.y(r[0], r[1]) - h.y(i.x, i.z); i.x = q[0] = r[0]; i.z = q[1] = r[1]; i.y += d; q[4] += d; } return true; });
    const on = (x, z, g) => h.streets.some((s) => s.near(x, z) < s.w / 2 + g); h.trees = h.trees.filter((t) => !on(t[0], t[1], 2)); h.plants = h.plants.filter((t) => !on(t.x, t.z, 0.6)); h.tiles = h.tiles.filter((t) => !on(t.x, t.z, 10 * (t.s || 1))); return h; };
  HM.lay = lay; HM.grown = BIG;

  /* ======================= roads ======================= */
  HM.roads = []; { const N = 13; for (const r of DATA.roads) { const v = r.split(",").map(Number), pts = []; let a = [0, 0, 0]; for (let i = 0; i < v.length; i += 3) { a = [a[0] + v[i], a[1] + v[i + 1], a[2] + v[i + 2]]; pts.push(a); } for (let i = 0; i < pts.length - 1; ) { let e = Math.min(pts.length - 1, i + N - 1); if (pts.length - 1 - e < 4) e = pts.length - 1; HM.roads.push({ all: pts, i0: i, i1: e }); i = e; } } }
  const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
  /** The road's points [x, height, z] in the world, one every `step` metres. */
  const curve = (R, step) => { const o = [], A = R.all, at = (i) => A[LK.clamp(i, 0, A.length - 1)]; for (let i = R.i0; i < R.i1; i++) { const q = [at(i - 1), at(i), at(i + 1), at(i + 2)], n = Math.max(1, Math.round(Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1]) / step)); for (let k = 0; k < n; k++) { const t = k / n; o.push([cr(q[0][0], q[1][0], q[2][0], q[3][0], t), mix(q[1][2], q[2][2], t), cr(q[0][1], q[1][1], q[2][1], q[3][1], t)]); } } const e = A[R.i1]; o.push([e[0], e[2], e[1]]); return o; };

  /* ======================= the ground ======================= */
  const out = (HM.gone = (no) => !!((LK.noHome && LK.noHome.has(no)) || (RJ.goal && RJ.goal.skipHome(no)))); // homes that made way for a bigger place (the numbers of the others stay)
  LK.plan((gen, plan, sites) => {
    HM.places.forEach((p, no) => {
      const k = HM.kinds[p.k]; if (!k || out(no)) return; const h = lay(p, no), c = cos(p.rot), s = sin(p.rot), T = (x, z) => [x * c + z * s, -x * s + z * c], open = k.open || 400;
      const ops = [{ op: "set", x0: 0, z0: 0, x1: 0, z1: 0, e0: p.y, e1: p.y, gx: p.gx, gz: p.gz, r: h.R + 5, fall: p.small ? 70 : 150 }, { op: "dry", x0: 0, z0: 0, x1: 0, z1: 0, r: h.R, fall: 0 }, { op: "open", x0: 0, z0: 0, x1: 0, z1: 0, r: p.small ? h.R : open - 40, fall: p.small ? 30 : 60, wob: p.small ? 8 : 26 }, { op: "mown", x0: 0, z0: 0, x1: 0, z1: 0, r: p.small ? h.R - 14 : 395, fall: p.small ? 20 : 40, soft: open < 300, lush: !!k.lush }]; if (p.small) ops.push({ op: "mown", x0: 0, z0: 0, x1: 0, z1: 0, r: h.R * 0.62, fall: 20 }); if (open < 300) for (const t of h.streets) for (let i = 0; i < t.pts.length - 1; i += t.pts.length > 12 ? 4 : 1) { const e = t.pts[Math.min(t.pts.length - 1, i + (t.pts.length > 12 ? 4 : 1))], a = T(...t.pts[i]), b = T(...e); ops.push({ op: "mown", x0: a[0], z0: a[1], x1: b[0], z1: b[1], r: t.w * 0.5 + 3, fall: 3 }); if (p.small && p.lane) ops.push({ op: "open", x0: 0, z0: 0, ...((e) => ({ x1: e[0], z1: e[1] }))(T(0, h.R + p.lane)), r: 7, fall: 8 }); }
      for (const q of h.ops) { const a = T(q.x0, q.z0), b = T(q.x1 == null ? q.x0 : q.x1, q.z1 == null ? q.z0 : q.z1), e = Object.assign({}, q, { x0: a[0], z0: a[1], x1: b[0], z1: b[1] }); if (q.e0 != null) { e.e0 = q.e0 + p.y; e.e1 = (q.e1 == null ? q.e0 : q.e1) + p.y; } ops.push(e); }
      sites.push({ type: "works", kind: "home", x: p.x, z: p.z, r: p.small ? h.R + 80 + (p.lane || 0) : FLAT + 160, fall: 1, noClear: true, ops, trees: h.trees.map(([x, z, q, t]) => { const w = T(x, z); return [Math.round(w[0] * 10) / 10, Math.round(w[1] * 10) / 10, q, Math.round(t * 10) / 10]; }) });
    });
    HM.roads.forEach((R, no) => { if (LK.noRoad && LK.noRoad.has(no)) return; const l = curve(R, 90), a = l[0], e = l[l.length - 1], cx = (a[0] + e[0]) / 2, cz = (a[2] + e[2]) / 2, ops = [], trees = []; let r = 0; for (const q of l) r = Math.max(r, Math.hypot(q[0] - cx, q[2] - cz));
      for (let i = 0; i < l.length - 1; i++) { const u = l[i], v = l[i + 1], g = { x0: u[0] - cx, z0: u[2] - cz, x1: v[0] - cx, z1: v[2] - cz }; ops.push(Object.assign({ op: "set", e0: u[1], e1: v[1], r: 13, fall: 30, mow: 1 }, g), Object.assign({ op: "open", r: 20, fall: 22 }, g)); }
      // trees beside the road, in runs of one kind: an avenue here, open fields there
      const f = curve(R, 34), wild = [3, 4, 3, 1][no % 4]; for (let i = 2; i < f.length - 2; i++) { const run = hsh(Math.floor(i / 9) + no * 17, 5); if (run < 0.46) continue; const p = f[i], q = f[i + 1], d = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, nx = (q[2] - p[2]) / d, nz = -(q[0] - p[0]) / d; for (const s of run > 0.74 ? [1, -1] : [run * 100 % 2 > 1 ? 1 : -1]) trees.push([Math.round(p[0] + nx * s * 15 - cx), Math.round(p[2] + nz * s * 15 - cz), wild, 15 + Math.round(hsh(i, no) * 8)]); }
      R.x = cx; R.z = cz; R.r = r; sites.push({ type: "works", kind: "homeroad", x: cx, z: cz, r: r + 45, fall: 1, noClear: true, ops, trees }); });
  });

  /* ======================= building ======================= */
  const V3 = THREE.Vector3, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new V3(), _s = new V3(), _n = new THREE.Matrix3(), _v = new V3();
  const mat4 = (i) => new THREE.Matrix4().compose(_p.set(i.x, i.y, i.z), _q.setFromEuler(_e.set(i.rx || 0, i.ry || 0, i.rz || 0, "YXZ")), _s.set(i.s || 1, (i.s || 1) * (i.sy || 1), i.s || 1));
  /** Many placed models as one mesh: list of [geometry, matrix, tint]. */
  function bake(list) {
    let nv = 0, ni = 0; for (const [g] of list) { nv += g.attributes.position.count; ni += g.index.count; } if (!nv) return null;
    const Po = new Float32Array(nv * 3), No = new Int8Array(nv * 4), Uv = new Float32Array(nv * 2), Am = new Uint8Array(nv * 4), Co = new Uint8Array(nv * 4), Ix = new (nv > 65535 ? Uint32Array : Uint16Array)(ni); let v = 0, k = 0;
    for (const [g, m, c] of list) { const a = g.attributes, n = a.position.count, p = a.position.array, q = a.normal.array, u = a.uv.array, f = a.aM.array, w = a.color.array, cs = a.color.itemSize, ns = a.normal.itemSize, us = a.uv.itemSize; if (m) _n.setFromMatrix4(m);
      for (let i = 0; i < n; i++) { _v.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2]); if (m) _v.applyMatrix4(m); Po[(v + i) * 3] = _v.x; Po[(v + i) * 3 + 1] = _v.y; Po[(v + i) * 3 + 2] = _v.z; _v.set(q[i * ns], q[i * ns + 1], q[i * ns + 2]); if (m) _v.applyMatrix3(_n).normalize().multiplyScalar(127); No[(v + i) * 4] = _v.x; No[(v + i) * 4 + 1] = _v.y; No[(v + i) * 4 + 2] = _v.z; Uv[(v + i) * 2] = u[i * us]; Uv[(v + i) * 2 + 1] = u[i * us + 1]; for (let j = 0; j < 4; j++) { Am[(v + i) * 4 + j] = f[i * 4 + j]; Co[(v + i) * 4 + j] = j < cs ? Math.min(255, w[i * cs + j] * (c && j < 3 && f[i * 4 + 3] > 127 ? c[j] : 1)) : 255; } }
      const x = g.index.array; for (let i = 0; i < x.length; i++) Ix[k++] = x[i] + v; v += n; }
    const G = new THREE.BufferGeometry(); G.setAttribute("position", new THREE.BufferAttribute(Po, 3)); G.setAttribute("normal", new THREE.BufferAttribute(No, 4, true)); G.setAttribute("uv", new THREE.BufferAttribute(Uv, 2)); G.setAttribute("aM", new THREE.BufferAttribute(Am, 4, true)); G.setAttribute("color", new THREE.BufferAttribute(Co, 4, true)); G.setIndex(new THREE.BufferAttribute(Ix, 1)); G.computeBoundingSphere(); return G;
  }
  HM.bake = bake;
  const PLANTS = { bloom: () => W.broadleaf(), bush: () => HM.bush(), palm: () => EK.palm(), cypress: () => EK.cypress(), vine: () => HM.vine() };
  /** A road or street as one strip with edges, lines and pavement. */
  const strip = (b, l, w, o) => b.road(l, w, { l: o.l == null ? L.asphalt : o.l, c: o.c || [0.5, 0.5, 0.51], walk: b.lod < 2 ? o.walk : 0, skirt: 3, slope: 0.5, lines: o.lines, sl: o.sl == null ? L.plaster : o.sl, sc: o.sc || (o.dry ? [0.74, 0.6, 0.42] : [0.36, 0.42, 0.2]) });

  /* A place is built in two steps. First the far version: one mesh, light and quick, seen from many kilometres away. The rest
   * (copies of the buildings in three stages, gardens, people, animals, cars) is made when you come near: S.close(). */
  async function build(S, p, no) {
    const h = (S.lay = lay(p, no)), q = LK.q(), low = q < 1, yy = (x, z) => (Math.hypot(x, z) < h.R ? h.y(x, z) : S.ground(x, z)), far = []; if (!S.trash) S.trash = [];
    for (const i of h.items) { const m = HM.models[i.id]; if (m && !m.small) { const g = await geos(i.id); if (g[2]) far.push([g[2], mat4(i), i.c]); } }
    for (const s of h.solids || []) S.solid(...s);
    /* fields */
    const cr_ = (S.crops = new Map()), a0 = -Math.atan(p.b), b0 = Math.atan(p.a); for (const t of h.tiles) (cr_.get(t.crop) || cr_.set(t.crop, []).get(t.crop)).push(t);
    for (const [id, l] of cr_) { const g = await geos("crop-" + id), list = l.map((t) => { const c = cos(t.ry), s = sin(t.ry), a = p.a * c - p.b * s, b = p.a * s + p.b * c; return { x: t.x, z: t.z, y: h.y(t.x, t.z) + 0.18, ry: t.ry, rx: -Math.atan(b), rz: Math.atan(a), c: t.c, s: t.s }; }); cr_.set(id, list); for (const i of list) far.push([g[2], mat4(i), i.c]); } void a0; void b0; await LK.breathe();
    /* streets and what only this place has */
    const own = [], step = low ? 26 : 16; for (const s of h.streets) { const l = []; for (let i = 0; i < s.pts.length - 1; i++) { const [a, b] = [s.pts[i], s.pts[i + 1]], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step)); for (let k = 0; k < n; k++) l.push([mix(a[0], b[0], k / n), 0, mix(a[1], b[1], k / n)]); } const e = s.pts[s.pts.length - 1]; l.push([e[0], 0, e[1]]); for (const v of l) v[1] = yy(v[0], v[2]) + (s.o.up || 0.32); s.line = l; own.push((b) => strip(b, l, s.w, Object.assign({ dry: h.dry }, s.o))); if (s.o.lamps) { let d = 0, at = s.o.lamps * 0.5, side = 1; for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1], g = Math.hypot(b[0] - a[0], b[2] - a[2]); while (at < d + g) { const t = (at - d) / g, nx = -(b[2] - a[2]) / g, nz = (b[0] - a[0]) / g, u = s.w / 2 + 1.4, x = mix(a[0], b[0], t) + nx * u * side, z = mix(a[2], b[2], t) + nz * u * side; h.posts = h.posts || []; h.posts.push({ x, y: yy(x, z), z, ry: Math.atan2(-nx * side, -nz * side) }); h.lamps.push([x - nx * side * 1.8, yy(x, z) + 7.3, z - nz * side * 1.8, 1, 0.8, 0.5, 2.6]); side = -side; at += s.o.lamps; } d += g; } } }
    for (const w of h.waters) own.push((b) => b.rim(w.P, w.y, 1.1, 0.35, O(L.concrete, w.rim, { deep: 2.5 })));
    const K = h.K || 1, y1 = K === 1 ? yy : (x, z) => yy(x * K, z * K) / K, drawn = h.draws.map(([fn]) => (b, l) => fn(b, l, y1)); if (K === 1) own.push(...drawn);
    const made = async (l, k) => { const b = new LK.Builder(k); for (const f of l) { f(b, k); await LK.breathe(); } return b.p.length ? dusk(RJ.vkit.geometry(b, 1), 251) : null; }, one = async (k) => { const g = await made(own, k); if (K === 1 || !drawn.length) return g; const d = await made(drawn, k); if (!d) return g; const o = bake([[d, mat4({ x: 0, y: 0, z: 0, s: K }), null]].concat(g ? [[g, null, null]] : [])); d.dispose(); if (g) g.dispose(); return o; };
    if (own.length || drawn.length) { S.own2 = await one(2); if (S.own2) far.push([S.own2, null, null]); }
    if (h.spins) for (const q of h.spins) far.push([(await geos(q.id))[2], mat4(q), null]);
    if (h.waters.length) far.push([LK.levels((b, l) => { if (l === 2) for (const w of h.waters) b.plate2(w.P, w.y + 0.1, O(L.plain, (w.c || [0.1, 0.62, 0.7]).map((v) => v * 0.9 + 0.06))); })[2], null, null]);
    const G = bake(far); await LK.breathe(); if (G) { const m = new THREE.Mesh(G, LK.material(true)); S.group.add(m); S.farMesh = m; }
    S.isFar = true; S.near = null; S.limit = (p.small ? [460, 760, 1100, 1500] : [620, 1050, 1500, 2100])[q]; let going = null;
    S.close = () => going || (going = LK.enqueue(async () => { if (S.state !== 2 && S.state !== 1) return; const keep = S.keep, G0 = S.group, near = new THREE.Group(); S.keep = true; near.visible = false; near.matrixAutoUpdate = false; near.name = "near:" + S.id; G0.add(near); S.group = near;
      try { await details(S, p, h, one, own); } catch (e) { console.warn("Location, near version: " + S.id, (e && e.stack) || e); } S.group = G0; near.updateMatrixWorld(true); await LK.warm(near); near.traverse((o) => { if (!o.userData.moves) o.matrixAutoUpdate = false; }); near.visible = false; S.near = near; S.keep = keep; S.bytes = LK.weigh(G0); }));
  }
  async function details(S, p, h, one, own) {
    const q = LK.q(), low = q < 1, N = { group: S.group, lods: S.lods, trash: S.trash, ground: S.ground }, near = S.group;
    /* buildings: copies of shared models */
    const by = new Map(); for (const i of h.items) (by.get(i.id) || by.set(i.id, []).get(i.id)).push(i);
    for (const [id, l] of by) { const g = await geos(id), m = HM.models[id]; LK.scatter(N, g, l, { dist: m.dist || [190, 640, 1e5], cell: m.cell || (low ? 900 : 330), tint: true, shadow: !low && m.shadow !== false }); await LK.breathe(); }
    for (const [id, list] of S.crops) { LK.scatter(N, await geos("crop-" + id), list, { dist: [150, 520, 1e5], cell: low ? 900 : 330, tint: true }); await LK.breathe(); }
    if (own.length || h.draws.length) { const g = [await one(0), await one(1), S.own2]; LK.lod(N, g, { dist: [230, 760, 1e5], own: true, r: h.R + 45, shadow: !low }); }
    if (h.posts) LK.scatter(N, await geos("lamp"), h.posts, { dist: [150, 420, 900], cell: Infinity, tint: true });
    if (h.waters.length) EK.water({ group: near }, h.waters.map((w) => ({ P: w.P, y: w.y, c: w.c, deep: w.deep, glow: w.glow, rough: w.rough })));
    await LK.breathe();
    /* plants in their own colours */
    const pl = new Map(); for (const t of h.plants) (pl.get(t.geo) || pl.set(t.geo, []).get(t.geo)).push(t); for (const [g, l] of pl) { W.plant(S, PLANTS[g](), low && l.length > 160 ? l.filter((_, i) => i % 2) : l, 330, g === "vine" || g === "bush" ? [90, 300, 1500] : [130, 480, 3600], !low && g !== "vine"); await LK.breathe(); }
    if (h.spins) { const T = []; for (const q of h.spins) { const g = await geos(q.id), m = new THREE.Mesh(g[1], LK.material(true)), o = new THREE.Group(); o.position.set(q.x, q.y, q.z); o.rotation.y = q.ry; o.scale.setScalar(q.s || 1); m.userData.moves = o.userData.moves = true; o.add(m); near.add(o); T.push([m, q.v]); } S.ticks.push((dt) => { if (!S.isFar) for (const t of T) t[0].rotation.z -= dt * t[1]; }); }
    if (h.lamps.length) X.lights(S, h.lamps);
    for (const f of h.lives) { await f(S, h); await LK.breathe(); }
  }
  const swap = (S, dt, cam, d) => { if (!S.near) { if (d < S.limit * 1.35 + 250 && S.close) S.close(); return; } const f = S.isFar ? d > S.limit * 0.94 : d > S.limit; if (f === S.isFar) return; S.isFar = f; if (S.farMesh) S.farMesh.visible = f; S.near.visible = !f; };

  /* ----- one stretch of road between two places ----- */
  async function road(S, R, no) {
    const low = LK.q() < 1, l = curve(R, low ? 34 : 22).map(([x, , z]) => { const q = S.local(x, z); return [q[0], 0, q[1]]; }), nrm = (i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(l.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [-(b[2] - a[2]) / d, (b[0] - a[0]) / d]; };
    for (let i = 0; i < l.length; i++) { const n = nrm(i), v = l[i]; v[1] = Math.max(S.ground(v[0], v[2]), S.ground(v[0] + n[0] * 4, v[2] + n[1] * 4), S.ground(v[0] - n[0] * 4, v[2] - n[1] * 4)); } for (let k = 0; k < 2; k++) { const y = l.map((v, i) => (i && i < l.length - 1 ? Math.max(v[1] - 0.15, (l[i - 1][1] + v[1] * 2 + l[i + 1][1]) / 4) : v[1])); l.forEach((v, i) => (v[1] = y[i])); } for (const v of l) v[1] += 0.32; await LK.breathe();
    const dry = RJ.world.gen.fields(S.x, S.z).dry > 0.45, g = []; for (const k of [0, 1, 2]) { g.push(LK.levels((b, q) => { if (q === k) strip(b, l, 9, { dry }); })[k]); await LK.breathe(); } LK.lod(S, g, { r: R.r + 10, dist: [260, 900, 6000], shadow: false, own: true });
    /* beside it: a lone house now and then, hay bales, walls and gates */
    const items = new Map(), add = (id, i, side, off, ry, o) => { const n = nrm(i), x = l[i][0] + n[0] * side * off, z = l[i][2] + n[1] * side * off, y = S.ground(x, z), e = 12, sl = Math.max(abs(S.ground(x + e, z) - y), abs(S.ground(x, z + e) - y)) / e; if (sl > 0.16) return null; const it = Object.assign({ x, y: y - (sl * 6 > 0.4 ? 0.3 : 0), z, ry: Math.atan2(-n[0] * side, -n[1] * side) + (ry || 0) }, o); (items.get(id) || items.set(id, []).get(id)).push(it); const m = HM.models[id]; if (m.size) S.solid(x, z, m.size[0], m.size[1], y + m.size[2], it.ry); return it; }, L_ = [], n0 = Math.max(3, Math.round(420 / (low ? 34 : 22)));
    for (let i = Math.round(n0 * 0.6), k = 0; i < l.length - 4; i += n0, k++) { const v = hsh(no * 7 + k, 31), s = hsh(no + k, 33) > 0.5 ? 1 : -1; if (v < 0.4) { const id = dry ? ["adobe1", "adobe2"][k % 2] : ["cottage", "farmhouse", "cottage", "aframe"][Math.floor(v * 10)], it = add(id, i, s, 40, 0, { c: HM.tone(no * 5 + k) }); if (it) { L_.push([it.x + sin(it.ry) * 12, it.y + 4, it.z + cos(it.ry) * 12, 1, 0.76, 0.44, 2.6]); if (!dry) add("barnS", i + 2, s, 62, 0.3); } } else if (v < 0.62 && !dry) for (let j = 0; j < 7; j++) add("bale", Math.min(l.length - 2, i + (j % 3)), s, 24 + j * 6 + hsh(j, no) * 6, j, {}); else if (v < 0.72) add(dry ? "rockpile" : "watermill", i, s, 34, 0, {}); }
    for (const [id, a] of items) { LK.scatter(S, await geos(id), a, { dist: [180, 620, HM.models[id].small ? 900 : 4600], cell: Infinity, tint: true }); await LK.breathe(); } if (L_.length) X.lights(S, L_);
    /* traffic there and back */
    const off = (s) => l.map((v, i) => { const n = nrm(i); return [v[0] + n[0] * s, v[1] + 0.05, v[2] + n[1] * s]; }); await M.ready(["sedan", "pickup", "van", "suv", "truck"]); M.traffic(S, M.path(S, off(-2.3).concat(off(2.3).reverse()), { loop: true }), ["sedan", "pickup", "suv", "van", "sedan", "truck"], low ? 3 : 6, { speed: 17 });
  }

  LK.start(() => {
    HM.places.forEach((p, no) => { const k = HM.kinds[p.k]; if (!k || out(no)) return; const S = LK.site({ id: p.id, name: k.title, x: p.x, y: p.y, z: p.z, rot: p.rot, r: p.small ? 150 : 450, load: LK.q() ? (p.small ? 3600 : 5000) : p.small ? 2300 : 3800, /* Low sees less far */ build: (S) => build(S, p, no), update: swap }); HM.list.push(S); if (k.name) { S.title = k.name(HM.places.filter((e, i) => i < no && e.k === p.k).length); EK.mark(S, k.sub, { name: S.title, up: k.up || 60, r: 700, xp: 80, icon: k.icon || "home" }); } });
    HM.roads.forEach((R, no) => LK.noRoad && LK.noRoad.has(no) ? null : LK.site({ id: "road-" + no, x: R.x, y: RJ.world.gen.height(R.x, R.z), z: R.z, rot: 0, r: R.r, load: LK.q() ? 4600 : 3000, build: (S) => road(S, R, no) }));
  });
  /** House colours: warm whites, clay, sage, sky, straw, rose. */
  HM.tone = (k) => { const T = [[1, 0.97, 0.9], [1, 0.86, 0.7], [0.84, 0.92, 0.8], [0.8, 0.9, 1], [1, 0.94, 0.72], [1, 0.82, 0.78], [0.94, 0.94, 0.96]], c = T[Math.floor(hsh(k, 51) * 7) % 7], v = 0.92 + hsh(k, 52) * 0.14; return c.map((q) => q * v); };
})(window.RJ);

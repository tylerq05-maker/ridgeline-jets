/* Jet City — the village's ten houses, each designed on its own (plan, silhouette, roofs, materials, details), and
 * its landmark buildings. Drawn with the kit's modelling tools in life-size metres; the front faces +z and y = 0 is
 * the ground. Every design runs three times, once per level of detail: 0 near (rafters, tile ribs, lattice bars,
 * furniture), 1 middle (same shapes, fewer pieces), 2 far (roof forms, colours and the wall pattern).
 * `lot` is the plot in life-size metres (width, depth). b.nodes collects the ridges people can run along. */
(function (RJ) {
  "use strict";
  const K = RJ.vkit, L = K.L, TAU = Math.PI * 2;
  const H = (RJ.vhouses = { list: [], marks: {} });
  // palette: read off the imported village (weathered timber, pale render, faded green, blue, ochre and rust boards)
  const C = (H.C = {
    slate: [0.46, 0.425, 0.385], iron: [0.36, 0.35, 0.34], moss: [0.31, 0.38, 0.3], teal: [0.35, 0.42, 0.37], rust: [0.47, 0.29, 0.22], plum: [0.4, 0.22, 0.24], ochre: [0.55, 0.42, 0.2], straw: [0.6, 0.51, 0.33], copper: [0.33, 0.5, 0.43], indigo: [0.4, 0.39, 0.4], umber: [0.35, 0.27, 0.2],
    cream: [0.9, 0.86, 0.76], white: [0.93, 0.92, 0.88], clay: [0.76, 0.63, 0.47], sand: [0.83, 0.75, 0.6], grey: [0.72, 0.73, 0.71], rose: [0.78, 0.6, 0.52],
    dark: [0.33, 0.25, 0.19], mid: [0.52, 0.4, 0.28], honey: [0.67, 0.5, 0.32], black: [0.2, 0.17, 0.15], red: [0.6, 0.2, 0.15], stone: [0.63, 0.63, 0.6], leaf: [0.44, 0.52, 0.31], pine: [0.32, 0.41, 0.28], gravel: [0.8, 0.77, 0.7],
  });
  const step = (b, x, z, w) => b.box(x, 0, z, w, 0.22, 0.7, { l: L.fieldstone, c: C.stone, max: 1 });
  const shrub = (b, x, z, r, c) => b.lump(x, 0, z, r, r * 0.85, r, { l: L.leaves, c: c || C.leaf, max: 1 });
  const rock = (b, x, z, r, h) => b.lump(x, -0.05, z, r, h || r * 0.8, r * 0.8, { l: L.fieldstone, c: C.stone, max: 1, rough: 0.5, rep: [5, 5] });
  const slab = (b, x, z, r) => { if (b.lod === 0) b.lathe(x, z, [[r, 0], [r * 0.94, 0.09]], 7, { l: L.paving, c: C.stone, rep: [4, 4] }); };
  const pool = (b, x, z, rx, rz) => { if (b.lod === 2) return; const n = 12, y = 0.04; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = ((i + 1) / n) * TAU; b.tri([x, y, z], [x + Math.sin(a) * rx, y, z + Math.cos(a) * rz], [x + Math.sin(e) * rx, y, z + Math.cos(e) * rz], { l: L.ripple, c: [0.12, 0.25, 0.27], n: [0, 1, 0] }); if (b.lod === 0) rock(b, x + Math.sin(a) * (rx + 0.15), z + Math.cos(a) * (rz + 0.15), 0.26 + (i % 3) * 0.08); } };
  /** Small ornamental tree modelled into a garden: bent trunk and layered pads of needles or leaves. */
  const bonsai = (b, x, z, h, c, spread) => { const s = spread || 1; b.lathe(x, z, [[0.16 * s, 0], [0.11 * s, h * 0.5]], 6, { l: L.bark, c: C.mid, cap: false, max: 1 }); b.beam([x, h * 0.45, z], [x + 0.5 * s, h * 0.75, z + 0.1], 0.13, 0.13, { l: L.bark, c: C.mid, max: 1 }); b.lump(x + 0.5 * s, h * 0.72, z, 0.95 * s, h * 0.2, 0.85 * s, { l: L.leaves, c, sink: 1 }); b.lump(x - 0.5 * s, h * 0.55, z + 0.3, 0.8 * s, h * 0.17, 0.7 * s, { l: L.leaves, c, max: 1, sink: 1 }); b.lump(x + 0.05, h * 0.92, z - 0.1, 0.65 * s, h * 0.18, 0.6 * s, { l: L.leaves, c, max: 1, sink: 1 }); };
  const laundry = (b, x0, y, z0, x1, z1) => { if (b.lod) return; b.beam([x0, y, z0], [x1, y, z1], 0.05, 0.05, { c: C.mid }); const cs = [C.white, C.indigo, C.rose, C.cream]; for (let i = 0; i < 4; i++) { const t = (i + 0.3) / 4.4, u = t + 0.17, a = [x0 + (x1 - x0) * t, y, z0 + (z1 - z0) * t], c = [x0 + (x1 - x0) * u, y, z0 + (z1 - z0) * u], h = 0.7 + (i % 2) * 0.35, o = { l: L.cloth, c: cs[i], t: 0.3, uv: [[0, 0], [0.4, 0], [0.4, 1], [0, 1]] }; b.quad([a[0], y - h, a[2]], [c[0], y - h, c[2]], c, a, o); b.quad([c[0], y - h, c[2]], [a[0], y - h, a[2]], a, c, o); } };
  const banner = (b, x, y, z, w, h, c, k) => { const o = { l: L.cloth, c, t: 0.3, uv: [[0, 0], [w / 2, 0], [w / 2, 1], [0, 1]] }; b.beam([x, 0, z], [x, y + 0.2, z], 0.08, 0.08, { c: C.dark, max: 1 }); b.quad([x + 0.06, y - h, z], [x + w, y - h, z], [x + w, y, z], [x + 0.06, y, z], o); b.quad([x + w, y - h, z], [x + 0.06, y - h, z], [x + 0.06, y, z], [x + w, y, z], o); if (k != null && b.lod < 2) { const u = (k % 4) / 4, v = 1 - (Math.floor(k / 4) + 1) / 4; b.quad([x + 0.1, y - h * 0.95, z + 0.03], [x + w - 0.04, y - h * 0.95, z + 0.03], [x + w - 0.04, y - 0.1, z + 0.03], [x + 0.1, y - 0.1, z + 0.03], { l: L.signs, c: [0.95, 0.92, 0.84], t: 0.3, uv: [[u, v], [u + 0.25, v], [u + 0.25, v + 0.25], [u, v + 0.25]] }); } };
  const S = "shoji", Q = "koshi", D = "door", O = "open", P = "shop";
  const add = (o) => H.list.push(o);

  /* 1 — Hearthwing: a family home under one great sloping tiled roof that sweeps down over a deep front porch. */
  add({ id: "hearthwing", name: "Hearthwing family home", lot: [15, 14.5], build(b) {
    const w = { c: C.cream, tc: C.dark, dado: [0.5, 0.39, 0.29] };
    b.base(0, -0.2, 12.4, 10.4, 0.45, { l: L.fieldstone, c: C.stone });
    b.room(0, -1, 11, 7.6, 0.45, 2.9, { s: [[2, 2.4, 0.05, 2.1, S], [5.5, 2, 0, 2.2, D], [9, 2.4, 0.05, 2.1, S]], e: [[2.2, 1.6, 0.9, 1.1, Q], [5.4, 1.6, 0.9, 1.1, S]], n: [[2.5, 1.8, 0.95, 1, Q], [7.5, 2.6, 0.95, 1, S]], w: [[3.6, 2.4, 0.9, 1.1, S]] }, w);
    b.deck(0, 3.9, 11, 2.2, 0.62, { c: C.honey }); step(b, 0, 5.35, 2.6); b.box(0, 0, 5.05, 2, 0.42, 0.5, { l: L.ashlar, c: C.stone, max: 1 });
    for (const x of [-5.3, -1.7, 1.7, 5.3]) { b.box(x, 0.6, 4.75, 0.24, 2.35, 0.24, { l: L.beam, c: C.mid }); if (b.lod === 0) b.beam([x, 2.4, 4.75], [x, 2.95, 4.0], 0.12, 0.14, { c: C.mid }); }
    b.beam([-5.5, 2.98, 4.75], [5.5, 2.98, 4.75], 0.22, 0.26, { c: C.dark, max: 1 });
    b.rail([[-5.3, 0.62, 4.75], [-1.7, 0.62, 4.75]], { c: C.mid, h: 0.75 }); b.rail([[1.7, 0.62, 4.75], [5.3, 0.62, 4.75]], { c: C.mid, h: 0.75 });
    b.roof({ x: 0, y: 3.35, z: 0, a: 7, b: 6.1, h: 5, type: "irimoya", r: 4.4, t0: 0.46, curve: 0.5, lift: 0.45, c: C.slate, tc: C.dark, gc: C.cream, eave: 0.2 });
    b.push(0, 3.15, 4.9, 0); b.roof({ a: 1.9, b: 1.15, h: 1.05, type: "gable", ry: Math.PI / 2, curve: 0.2, lift: 0.2, c: C.slate, tc: C.dark, rafters: false, verge: 0.25, wallS: 0.05, walk: false }); b.pop();
    b.sign(0, 2.75, 5.12, 1.1, 0.5, 13, { c: C.honey }); b.lantern(-1.35, 2.8, 5.0, 0.9); b.lantern(1.35, 2.8, 5.0, 0.9);
    b.chimney(-2.6, 6.6, -2.7, 2.3); b.bench(-3.5, 4.2, 1.6); b.pot(4.6, 0.62, 4.4, 1); b.pot(-4.9, 0.62, 4.4, 0.8); b.barrel(6.3, 0, -1.2, 1.2); b.barrel(6.3, 0, -2, 1); b.crate(6.3, 0, 0, 1);
    shrub(b, -6.6, 3.4, 0.7); shrub(b, 6.6, 3.6, 0.8); shrub(b, -6.7, -2, 0.6, C.pine); bonsai(b, -5.9, 5.9, 2.4, C.pine);
  } });

  /* 2 — Twin Gallery: two storeys, a gallery running the whole length upstairs, a cross-wing and an outside stair. */
  add({ id: "twingallery", name: "Twin Gallery residence", lot: [17, 13], build(b) {
    const g = { c: C.sand, tc: C.black, dado: [0.42, 0.33, 0.25] }, u = { l: L.planks, c: [0.6, 0.45, 0.31], tc: C.black };
    b.base(0, 0, 14.6, 9.4, 0.4, {});
    b.room(-1.2, -0.6, 11, 6.6, 0.4, 2.8, { s: [[1.8, 2.2, 0.1, 2, S], [4.6, 1.8, 0, 2.1, D], [7.4, 2.2, 0.8, 1.2, Q], [9.8, 1.3, 0.8, 1.2, Q]], e: [[3, 1.8, 0.9, 1.1, S]], n: [[3, 2.4, 0.9, 1.1, S], [8, 2.4, 0.9, 1.1, S]], w: [[3.3, 2.4, 0.9, 1.1, Q]] }, g);
    b.roof({ x: -1.2, y: 3.1, z: -0.6, a: 6.4, b: 4.4, h: 0.95, type: "hip", r: 5.1, curve: 0.25, lift: 0.22, c: C.teal, tc: C.black, ribs: true, walk: false, eave: 0.6, onig: false });
    b.room(-1.2, -0.9, 9.8, 5.4, 3.35, 2.7, { s: [[1.4, 1.8, 0.1, 2, S], [3.9, 1.8, 0.1, 2, S], [6.4, 1.8, 0.1, 2, S], [8.7, 1.5, 0.1, 2, S]], e: [[2.6, 1.6, 0.8, 1.2, Q]], n: [[2.5, 2, 0.9, 1.1, S], [7.2, 2, 0.9, 1.1, S]], w: [[2.7, 2.2, 0.8, 1.2, S]] }, u);
    b.deck(-0.2, 2.75, 12.2, 1.8, 3.75, { c: C.honey, y0: 0.4 }); // the gallery, carried on posts from the ground
    b.rail([[-6.3, 3.75, 1.95], [-6.3, 3.75, 3.6], [5.0, 3.75, 3.6]], { c: C.red }); for (const x of [-6.2, -3.2, -0.2, 2.8, 5.8]) b.box(x, 3.75, 3.55, 0.17, 2.25, 0.17, { l: L.beam, c: C.red });
    b.roof({ x: -0.9, y: 6, z: 0.2, a: 6.6, b: 4.7, h: 2.9, type: "irimoya", r: 4, t0: 0.5, curve: 0.45, lift: 0.5, c: C.teal, tc: C.black, gc: C.sand, gl: L.planks, bc: C.red });
    // the cross-wing on the right with its own gable to the street
    b.room(5.9, -0.2, 3.4, 7.4, 0.4, 3.9, { s: [[1.7, 1.9, 0.9, 1.3, Q]], e: [[2, 1.6, 1, 1.1, S], [5.3, 1.6, 1, 1.1, S]], n: [[1.7, 1.6, 1, 1.1, S]] }, g);
    b.push(5.9, 0, -0.2, Math.PI / 2); b.roof({ y: 4.3, a: 4.6, b: 2.5, h: 2, type: "gable", curve: 0.35, lift: 0.3, c: C.teal, tc: C.black, gc: C.sand, wallS: 0.28 }); b.pop();
    b.push(6.75, 0, 4.55, 0); b.stairs(0, 0.05, 0.75, 1.2, 0.01, 0.35, { max: 0 }); b.pop();
    b.push(7.9, 0, 3.1, Math.PI / 2); b.stairs(0, 0.1, 0.4, 1.15, 3.4, 3.65, { open: true, l: L.planks, c: C.mid, rail: true, rc: C.red }); b.pop(); // outside stair up to the gallery
    b.lantern(-0.1, 2.75, 3.2, 1); b.noren(-2.1, 2.65, 3.6, 2, 0.6, C.indigo, 10); laundry(b, 2.5, 5.7, 3.3, 5.6, 3.3); b.barrel(-6.6, 0.4, 2.6, 1); b.pot(-5.2, 3.75, 3.2, 0.8); b.pot(1.4, 3.75, 3.2, 0.7); shrub(b, -7.4, 2, 0.7); shrub(b, -7.5, 0.4, 0.55, C.pine); b.crate(-6.7, 0, -4.3, 1.3); step(b, -2.1, 4.9, 2.2);
  } });

  /* 3 — Lantern & Scale: a merchant's shop with a striped awning and stocked windows; the family lives above. */
  add({ id: "merchant", name: "Merchant's shop and home", lot: [12, 14], shop: true, build(b) {
    const g = { l: L.planks, c: [0.5, 0.36, 0.25], tc: C.black }, u = { c: C.white, tc: C.dark };
    b.base(0, -0.4, 10.2, 10.6, 0.3, { l: L.ashlar }); b.box(0, 0.3, -0.6, 9, 0.12, 9.2, { l: L.planks, c: C.honey, max: 1 });
    b.room(0, -0.6, 9.4, 9.2, 0.3, 3.2, { s: [[1.7, 2.4, 0.5, 2, P], [4.7, 2.4, 0.05, 2.45, O], [7.7, 2.4, 0.5, 2, P]], e: [[3, 2, 1, 1.2, Q]], n: [[2.2, 1.2, 0, 2.1, D], [6.4, 2, 1, 1.1, Q]], w: [[3, 2, 1, 1.2, Q], [6.6, 2, 1, 1.2, Q]] }, g);
    for (const x of [-3, 3]) { b.box(x, 0.3, 4.35, 2.5, 0.5, 0.7, { l: L.planks, c: C.mid, max: 1 }); if (b.lod === 0) { for (let i = 0; i < 6; i++) b.lathe(x - 1 + i * 0.4, 4.35, [[0.1, 0.8], [0.15, 0.95 + (i % 3) * 0.08], [0.06, 1.1 + (i % 3) * 0.08]], 7, { l: L.plaster, c: [C.rust, C.straw, C.indigo, C.copper][i % 4] }); } }
    b.awning(0, 3.05, 4.05, 9.8, 2.2, 0.75, C.rust, C.cream);
    b.roof({ x: 0, y: 3.5, z: -0.6, a: 5.6, b: 5.4, h: 0.8, type: "hip", r: 4.6, curve: 0.2, lift: 0.15, c: C.iron, tc: C.black, ribs: true, walk: false, eave: 0.5, onig: false });
    b.room(0, -1, 8.2, 7.4, 3.7, 2.7, { s: [[1.6, 1.5, 0.8, 1.3, Q], [4.1, 2.2, 0.8, 1.3, S], [6.6, 1.5, 0.8, 1.3, Q]], e: [[2, 1.6, 0.9, 1.1, S], [5.2, 1.6, 0.9, 1.1, S]], n: [[4.1, 3, 0.9, 1.1, S]], w: [[3.7, 2, 0.9, 1.1, S]] }, u);
    b.deck(0, 3.1, 5.4, 0.9, 4.35, { c: C.mid, y0: 3.9 }); b.rail([[-2.7, 4.35, 2.8], [-2.7, 4.35, 3.5], [2.7, 4.35, 3.5], [2.7, 4.35, 2.8]], { c: C.dark, h: 0.7 });
    b.push(0, 0, -1, Math.PI / 2); b.roof({ y: 6.4, a: 5, b: 5.1, h: 3.1, type: "gable", curve: 0.42, lift: 0.35, c: C.iron, tc: C.black, gc: C.white, wallS: 0.17, verge: 0.9, bc: C.rust }); b.pop(); // gable end to the street
    b.push(0, 7.15, 3.95, 0); b.sign(0, 0, 0, 1.5, 1.5, 9, { c: C.honey, big: true }); b.pop();
    b.sign(0, 3.3, 4.95, 4.4, 0.8, 12, { c: [0.9, 0.72, 0.42], fc: C.red, big: true }); b.push(-4.95, 0, 4.4, Math.PI / 2); b.sign(0, 3.8, 0, 0.8, 2.2, 1, { two: true, c: [0.95, 0.75, 0.6] }); b.pop();
    for (const x of [-4.2, -1.4, 1.4, 4.2]) b.lantern(x, 2.1, 6.28, 0.95); banner(b, 4.9, 3.6, 6.6, 0.8, 2.6, C.indigo, 3); b.barrel(-4.6, 0, 6.2, 1.1); b.barrel(-4, 0, 6.5, 0.9); b.crate(4.1, 0, 6.3, 1.1); b.crate(4.1, 0.55, 6.3, 0.9, C.honey); b.chimney(3, 6.8, -3.2, 2.4); b.crate(-5.4, 0, -3, 1.4); b.barrel(-5.4, 0, -1.6, 1.2);
  } });

  /* 4 — Stonecrane Hall: a wealthy household; three linked roofs on a battered stone base with a broad balcony. */
  add({ id: "stonecrane", name: "Stonecrane Hall, a wealthy residence", lot: [24, 19], big: true, build(b) {
    const w = { c: C.white, tc: [0.36, 0.22, 0.16], dado: C.grey, dadoH: 0.7 }, base = { l: L.ashlar, c: [0.66, 0.66, 0.64] };
    b.quad([-9.6, 0, 6.6], [9.6, 0, 6.6], [9.1, 1.7, 6], [-9.1, 1.7, 6], base); b.quad([9.6, 0, -6.6], [-9.6, 0, -6.6], [-9.1, 1.7, -6], [9.1, 1.7, -6], base); b.quad([9.6, 0, 6.6], [9.6, 0, -6.6], [9.1, 1.7, -6], [9.1, 1.7, 6], base); b.quad([-9.6, 0, -6.6], [-9.6, 0, 6.6], [-9.1, 1.7, 6], [-9.1, 1.7, -6], base); b.quad([-9.1, 1.7, 6], [9.1, 1.7, 6], [9.1, 1.7, -6], [-9.1, 1.7, -6], { l: L.paving, c: C.stone });
    b.room(0, -1, 9.6, 8, 1.7, 3.1, { s: [[1.7, 2.6, 0.1, 2.3, S], [4.8, 2.2, 0, 2.4, D], [7.9, 2.6, 0.1, 2.3, S]], n: [[2.6, 2.8, 0.7, 1.6, S], [7, 2.8, 0.7, 1.6, S]] }, w);
    for (const k of [-1, 1]) { b.room(k * 6.9, 0.6, 4.2, 7.4, 1.7, 2.9, { s: [[2.1, 2.7, 0.7, 1.6, S]], e: k > 0 ? [[2.3, 2, 0.7, 1.6, Q], [5.2, 2, 0.7, 1.6, Q]] : [], w: k < 0 ? [[2.3, 2, 0.7, 1.6, Q], [5.2, 2, 0.7, 1.6, Q]] : [], n: [[2.1, 1.8, 0.8, 1.3, S]] }, w); b.push(k * 6.9, 0, 0.6, Math.PI / 2); b.roof({ y: 4.65, a: 5.1, b: 3.5, h: 2.5, type: "irimoya", r: 2.9, t0: 0.5, curve: 0.48, lift: 0.5, c: C.copper, rc: [0.3, 0.4, 0.36], tc: [0.36, 0.22, 0.16], gc: C.white, bc: C.ochre }); b.pop(); }
    b.roof({ y: 4.8, z: -1, a: 6.2, b: 5.6, h: 1.1, type: "hip", r: 4.6, curve: 0.25, lift: 0.3, c: C.copper, tc: [0.36, 0.22, 0.16], walk: false, onig: false, eave: 0.5 });
    b.room(0, -1.2, 8.2, 6.2, 5.2, 2.8, { s: [[1.6, 2, 0.1, 2.1, S], [4.1, 2, 0.1, 2.1, S], [6.6, 2, 0.1, 2.1, S]], e: [[3.1, 2.4, 0.8, 1.3, Q]], n: [[4.1, 4, 0.8, 1.3, S]], w: [[3.1, 2.4, 0.8, 1.3, Q]] }, w);
    b.deck(0, 3.5, 8.8, 3.2, 5.35, { c: C.honey, y0: 1.7 }); b.rail([[-4.3, 5.35, 2.1], [-4.3, 5.35, 5], [4.3, 5.35, 5], [4.3, 5.35, 2.1]], { c: [0.45, 0.2, 0.15], cap: true }); for (const x of [-4.2, -1.5, 1.5, 4.2]) b.box(x, 1.7, 4.9, 0.3, 3.55, 0.3, { l: L.beam, c: [0.45, 0.2, 0.15] }); // broad balcony over the steps
    b.roof({ y: 7.95, z: -1.2, a: 5.9, b: 4.7, h: 3.5, type: "irimoya", r: 3.7, t0: 0.44, curve: 0.52, lift: 0.7, c: C.copper, rc: [0.3, 0.4, 0.36], tc: [0.36, 0.22, 0.16], gc: C.white, bc: C.ochre, rw: 0.45, rh: 0.5 });
    b.stairs(0, 0, 8.7, 4.2, 2.7, 1.7, { l: L.ashlar, c: C.stone }); for (const k of [-1, 1]) { b.box(k * 2.4, 0, 7.4, 0.5, 1.7, 2.8, { l: L.ashlar, c: C.stone, max: 1 }); b.stoneLantern(k * 3.4, 0, 8.8, 1.1); b.lantern(k * 1.5, 4.7, 5.1, 1.2, [1, 0.75, 0.4]); }
    b.sign(0, 4.55, 5.08, 2.2, 0.7, 13, { c: [0.85, 0.68, 0.35] }); if (b.lod < 2) for (const k of [-1, 1]) b.push(k * 6.9, 0, 4.4, 0).sign(0, 4.95, 1.0, 0.9, 0.9, 8, { c: C.ochre, fc: C.ochre }).__ || b.pop();
    bonsai(b, -8.6, 7.6, 2.8, C.pine, 1.2); bonsai(b, 8.7, 7.7, 2.4, C.pine, 1.1); shrub(b, -6.2, 7.6, 0.7); shrub(b, 6.3, 7.5, 0.7); shrub(b, 10.6, 2, 0.8); shrub(b, -10.6, 1, 0.8);
    b.gwall(-11.6, 9.2, -3, 9.2, 1.7, { rc: C.copper }); b.gwall(3, 9.2, 11.6, 9.2, 1.7, { rc: C.copper });
  } });
  // (sign() returns nothing; keep push/pop balanced for the wing crests above)
  K.Builder.prototype.sign = ((f) => function () { f.apply(this, arguments); return this; })(K.Builder.prototype.sign);

  /* 5 — Crescent Den: a compact ninja family's house under one bark roof curved like a drawn bow; walled garden. */
  add({ id: "crescent", name: "Crescent Den, a ninja family's house", lot: [15, 15.5], build(b) {
    const w = { l: L.planks, c: [0.38, 0.3, 0.24], tc: C.black, dado: [0.3, 0.24, 0.2] };
    b.push(1.2, 0, -2.2, 0); b.base(0, 0, 9.2, 7.6, 0.4, { l: L.fieldstone, c: C.stone });
    b.room(0, 0, 7.8, 6, 0.4, 2.7, { s: [[1.5, 1.4, 0.9, 1.2, Q], [3.9, 1.8, 0, 2.1, D], [6.3, 1.4, 0.9, 1.2, Q]], e: [[3, 1.2, 1.1, 0.9, Q]], n: [[2, 1.6, 0.9, 1, S], [5.6, 1.6, 0.9, 1, S]], w: [[3, 2.2, 0.5, 1.7, S]] }, w);
    b.roof({ y: 2.95, a: 6, b: 4.7, h: 3.6, type: "gable", curve: 0.72, lift: 0.95, sag: 1.35, l: L.bark_shingle, c: [0.5, 0.43, 0.33], rc: [0.3, 0.25, 0.2], tc: C.black, bc: C.indigo, gl: L.planks, gc: [0.42, 0.33, 0.26], wallS: 0.3, th: 0.38, verge: 1.5, rw: 0.55, rh: 0.4, ribs: false });
    if (b.lod < 2) for (const k of [-3, -1.5, 0, 1.5, 3]) { b.push(k, 6.5 + k * k * 0.035, 0, 0); b.beam([0, 0, -0.55], [0, 0, 0.55], 0.2, 0.22, { c: C.black }); b.pop(); } // logs that weigh down the ridge
    if (b.lod < 2) b.lathe(-2.4, 3.02, [[0.62, 1.75], [0.62, 1.8]], 12, { l: L.koshi, w: 7, c: [1, 1, 1], max: -1 });
    b.deck(-0.2, 3.7, 7, 1.5, 0.55, { c: C.mid }); step(b, 0, 4.85, 1.8); b.lantern(1.5, 2.7, 3.5, 0.9, [0.6, 0.75, 1]); b.pop();
    // the garden: stepping stones to the gate, a pond, raked gravel, clipped shrubs, a training post
    b.box(-3.6, -0.1, 3.6, 4.6, 0.14, 3.8, { l: L.sand, c: C.gravel, max: 1 }); for (const [x, z] of [[1.1, 3.2], [0.7, 4.2], [1.0, 5.2], [0.6, 6.2], [0.9, 7.1]]) slab(b, x, z, 0.45); pool(b, 4.6, 4.6, 1.5, 1.05); rock(b, -4.6, 4.2, 0.65, 0.9); rock(b, -3.6, 3.2, 0.4); rock(b, -2.7, 4.5, 0.35); bonsai(b, 5.9, 5.8, 2.6, C.pine, 1.1); shrub(b, -5.8, 5.9, 0.75); shrub(b, -5.9, 1.6, 0.6, C.pine); shrub(b, 3.1, 6.3, 0.5);
    b.box(-5.6, 0, -1.6, 0.35, 1.9, 0.35, { l: L.bark, c: C.mid, max: 1 }); if (b.lod === 0) { b.beam([-6.2, 1.35, -1.6], [-5, 1.35, -1.6], 0.1, 0.1, { c: C.mid }); b.lathe(-5.6, -1.6, [[0.21, 0.9], [0.23, 1.1], [0.21, 1.3]], 8, { l: L.cloth, c: C.cream, cap: false }); } b.stoneLantern(2.6, 0, 5, 0.9);
    b.fence([[-0.6, 7.5], [-6.9, 7.5], [-6.9, -6.8], [7, -6.8], [7, 7.5], [2.2, 7.5]], 1.45, { c: [0.42, 0.33, 0.25] });
    for (const k of [-0.6, 2.2]) b.box(k, 0, 7.5, 0.28, 2.5, 0.28, { l: L.beam, c: C.black }); b.push(0.8, 2.45, 7.5, 0); b.roof({ a: 2.1, b: 0.85, h: 0.6, type: "gable", curve: 0.5, lift: 0.25, sag: 0.35, l: L.bark_shingle, c: [0.5, 0.43, 0.33], ribs: false, rafters: false, tc: C.black, verge: 0.15, wallS: 0.05, walk: false, onig: false }); b.pop();
  } });

  /* 6 — Four Winds: rooms and covered walkways round an inner garden, sliding screens all along. */
  add({ id: "fourwinds", name: "Four Winds courtyard home", lot: [22, 21], big: true, build(b) {
    const w = { c: C.cream, tc: C.mid, bay: 1.9 }, sc = (n, L0) => { const a = []; for (let i = 0; i < n; i++) a.push([(i + 0.5) * (L0 / n), L0 / n - 0.35, 0.05, 2.15, S]); return a; }, R0 = { c: C.moss, tc: C.dark, gc: C.cream, curve: 0.38 };
    b.base(0, 0, 20.4, 19, 0.35, { l: L.fieldstone, c: C.stone, tl: L.sand, tcol: C.gravel });
    b.room(0, -6.4, 18, 5, 0.35, 2.9, { s: sc(6, 18), n: [[3, 2, 0.9, 1.1, S], [9, 3, 0.9, 1.1, S], [15, 2, 0.9, 1.1, S]], e: [[2.5, 1.8, 0.9, 1.1, Q]], w: [[2.5, 1.8, 0.9, 1.1, Q]] }, w);
    for (const k of [-1, 1]) { const inn = sc(3, 8.4), out = [[2, 1.8, 0.9, 1.1, Q], [6.4, 1.8, 0.9, 1.1, Q]]; b.room(k * 7, 0.8, 4, 8.4, 0.35, 2.6, { e: k > 0 ? out : inn, w: k > 0 ? inn : out, s: [[2, 1.6, 0.9, 1.1, Q]] }, w); b.push(k * 7, 0, 1.2, Math.PI / 2); b.roof(Object.assign({ y: 2.95, a: 5.6, b: 3.2, h: 1.9, type: "gable", wallS: 0.26, lift: 0.25 }, R0)); b.pop(); }
    b.roof(Object.assign({ y: 3.25, z: -6.4, a: 10.4, b: 4, h: 2.9, type: "irimoya", r: 7.8, t0: 0.5, lift: 0.5 }, R0));
    // front range: gatehouse in the middle, plastered wall either side with a tiled walkway behind
    b.gwall(-9.4, 8.4, -2.3, 8.4, 2.1, { rc: C.moss, y: 0.35 }); b.gwall(2.3, 8.4, 9.4, 8.4, 2.1, { rc: C.moss, y: 0.35 }); for (const k of [-1, 1]) for (const z of [7.6, 9]) b.box(k * 1.9, 0.35, z, 0.32, 2.9, 0.32, { l: L.beam, c: C.dark }); b.roof(Object.assign({ y: 3.15, z: 8.3, a: 3.4, b: 2.1, h: 1.6, type: "irimoya", r: 2, t0: 0.5, lift: 0.4 }, R0)); if (b.lod < 2) { b.box(-1.05, 0.35, 8.3, 1.5, 2.5, 0.12, { l: L.planks, c: C.mid, skip: "b" }); b.push(1.75, 0, 8.3, Math.PI / 2.4); b.box(0.75, 0.35, 0, 1.5, 2.5, 0.12, { l: L.planks, c: C.mid }); b.pop(); } b.sign(0, 2.55, 9.12, 1.7, 0.5, 12, {}); b.lantern(-1.3, 2.8, 9.3, 1); b.lantern(1.3, 2.8, 9.3, 1);
    // the covered walkway round the garden
    b.deck(0, -3.2, 10, 1.4, 0.7, { c: C.honey, y0: 0.35 }); for (const k of [-1, 1]) { b.deck(k * 4.3, 1.1, 1.4, 7.4, 0.7, { c: C.honey, y0: 0.35 }); for (const z of [-2.4, 0.2, 2.8, 4.7]) b.box(k * 3.7, 0.7, z, 0.16, 2.1, 0.16, { l: L.beam, c: C.mid, max: 1 }); if (b.lod < 2) { const zz = [[k * 5.1, 2.9], [k * 3.3, 2.65]]; b.quad(...(k > 0 ? [[zz[1][0], zz[1][1], -2.5], [zz[1][0], zz[1][1], 5], [zz[0][0], zz[0][1], 5], [zz[0][0], zz[0][1], -2.5]] : [[zz[1][0], zz[1][1], 5], [zz[1][0], zz[1][1], -2.5], [zz[0][0], zz[0][1], -2.5], [zz[0][0], zz[0][1], 5]]).slice().reverse(), { l: L.kawara, c: C.moss, t: 1, n: [k * 0.15, 0.98, 0] }); } }
    // the garden: pond with a stone bridge, lantern, raked gravel round standing stones, a maple
    pool(b, -0.8, 1.6, 2, 1.5); b.box(-0.8, 0.42, 1.6, 0.8, 0.16, 3.7, { l: L.ashlar, c: C.stone, max: 1, skip: "" }); b.push(0, 0.35, 0, 0); rock(b, 1.9, 3.9, 0.55, 1.1); rock(b, 2.5, 3.3, 0.35, 0.6); b.stoneLantern(1.7, 0, 0, 1.05); bonsai(b, 2, 1.7, 3.4, [0.62, 0.3, 0.17], 1.35); shrub(b, -2.7, 4, 0.6); shrub(b, -2.8, -0.6, 0.5, C.pine); shrub(b, 0.4, 4.4, 0.5); for (const z of [5.2, 6.1, 7]) slab(b, 0, z, 0.5); b.pop(); shrub(b, -8.4, 9.9, 0.7); shrub(b, 8.4, 9.9, 0.7); shrub(b, -5, 9.9, 0.55, C.pine);
  } });

  /* 7 — Heronstilt: a hillside house on braced posts, reached by stairs, with a viewing balcony over the drop. */
  add({ id: "heronstilt", name: "Heronstilt hillside house", lot: [14, 16], hill: true, build(b) {
    const w = { l: L.planks, c: [0.62, 0.48, 0.34], tc: C.dark }, dk = 4.2; // ground falls away toward +z: the deck stands level with the slope behind
    for (const x of [-4.4, 0, 4.4]) for (const z of [-3.6, 0, 3.6, 6]) { const deep = -3 - (z + 3.6) * 0.45; b.box(x, deep, z, 0.34, dk - deep, 0.34, { l: L.beam, c: C.dark, max: 1 }); if (b.lod < 2) b.lathe(x, z, [[0.5, deep], [0.36, 0.25]], 6, { l: L.fieldstone, c: C.stone, max: 0 }); }
    if (b.lod === 2) for (const x of [-4.4, 4.4]) for (const z of [-3.6, 6]) b.box(x, -6, z, 0.5, dk + 6, 0.5, { l: L.beam, c: C.dark, skip: "bt" });
    for (const x of [-4.4, 0, 4.4]) { b.beam([x, 0.4, -3.6], [x, dk - 0.3, 0], 0.16, 0.2, { c: C.mid, max: 1 }); b.beam([x, 0.4, 6], [x, dk - 0.3, 3.6], 0.16, 0.2, { c: C.mid, max: 1 }); b.beam([x, 2.1, -3.6], [x, 2.1, 6], 0.18, 0.22, { c: C.mid, max: 0 }); } for (const z of [0, 6]) { b.beam([-4.4, 0.4, z], [0, dk - 0.3, z], 0.16, 0.2, { c: C.mid, max: 1 }); b.beam([4.4, 0.4, z], [0, dk - 0.3, z], 0.16, 0.2, { c: C.mid, max: 1 }); b.beam([-4.4, 2.1, z], [4.4, 2.1, z], 0.18, 0.22, { c: C.mid, max: 0 }); }
    b.box(0, dk - 0.35, 1, 10.4, 0.35, 11.2, { l: L.planks, c: C.honey, skip: "" });
    b.room(0, -0.8, 8.6, 6.2, dk, 2.8, { s: [[1.6, 2, 0.05, 2.2, S], [4.3, 2, 0.05, 2.2, S], [7, 2, 0.05, 2.2, S]], e: [[2, 1.6, 0.8, 1.2, S], [4.6, 1.2, 0.8, 1.2, Q]], n: [[2.4, 1.6, 0, 2.1, D], [6, 1.8, 0.8, 1.2, Q]], w: [[3.1, 2.6, 0.7, 1.4, S]] }, w);
    b.rail([[-5.1, dk, 2.4], [-5.1, dk, 6.5], [5.1, dk, 6.5], [5.1, dk, 2.4]], { c: C.red, cap: true }); // the viewing balcony
    b.push(0, 0, -0.8, Math.PI / 2); b.roof({ y: dk + 2.7, a: 5.7, b: 5.7, h: 4.3, type: "gable", curve: 0.4, lift: 0.35, l: L.bark_shingle, c: [0.47, 0.42, 0.34], rc: C.dark, tc: C.dark, gl: L.planks, gc: [0.62, 0.48, 0.34], wallS: 0.23, th: 0.32, verge: 1.4, ribs: false }); b.pop(); // steep gable looking down the valley
    b.box(0, dk + 4.6, 2.46, 1.7, 1.1, 0.06, { l: L.koshi, c: [1, 1, 1], w: 33, max: 1, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }); b.push(0, 0, 0, 0); b.roof({ y: dk + 2.75, z: 4.6, a: 4.6, b: 2.3, h: 0.7, type: "gable", curve: 0.1, lift: 0.1, l: L.bark_shingle, c: [0.47, 0.42, 0.34], tc: C.dark, ribs: false, verge: 0.2, walk: false, onig: false, wallS: 0.05 }); for (const x of [-4.2, 4.2]) b.box(x, dk, 6.2, 0.18, 2.75, 0.18, { l: L.beam, c: C.red }); b.pop();
    b.push(-6.1, 0, 4.6, 0); b.stairs(0, -2.2, 2.2, 1.3, 6.4, 6.4, { open: true, l: L.planks, c: C.mid, rail: true, rc: C.red }); b.pop(); b.box(-5.7, dk - 0.3, -2.4, 1.6, 0.3, 1.8, { l: L.planks, c: C.honey, skip: "", max: 1 });
    b.lantern(-3.4, dk + 2.6, 6, 1); b.lantern(3.4, dk + 2.6, 6, 1); b.pot(-4.6, dk, 5.9, 0.9); b.pot(4.6, dk, 5.9, 0.9); b.bench(2.2, 0, 0); if (b.lod === 0) { b.push(0, dk, 0, 0); b.bench(2, 5.4, 1.8); b.barrel(-3.9, 0, 3, 1); b.pop(); } b.chimney(2.6, dk + 4.4, -2.6, 2.2); laundry(b, -4.6, dk + 2.2, 3, -4.6, 6);
  } });

  /* 8 — The Steaming Heron: a noodle house, open to the street: counter, kitchen, curtains, tables outside. */
  add({ id: "noodle", name: "The Steaming Heron noodle house", lot: [15, 15.5], shop: true, build(b) {
    const w = { l: L.planks, c: [0.56, 0.36, 0.24], tc: C.black }, zf = 1.6;
    b.base(0, -1.8, 13, 9, 0.25, { l: L.ashlar });
    b.wall(6, zf, 6, -6, 0.25, 3.1, [[2.6, 1.8, 1, 1.2, Q], [5.6, 1.4, 1, 1.2, Q]], w); b.wall(6, -6, -6, -6, 0.25, 3.1, [[2, 1.2, 0, 2.1, D], [8, 2.4, 1, 1.1, Q]], w); b.wall(-6, -6, -6, zf, 0.25, 3.1, [[3.4, 2.4, 1, 1.2, Q]], w);
    for (const x of [-6, -2, 2, 6]) b.box(x, 0.25, zf, 0.26, 3.1, 0.26, { l: L.beam, c: C.black }); b.beam([-6.1, 3.2, zf], [6.1, 3.2, zf], 0.26, 0.3, { c: C.black }); b.quad([-5.9, 0.27, zf], [5.9, 0.27, zf], [5.9, 0.27, -5.9], [-5.9, 0.27, -5.9], { l: L.planks, c: C.honey });
    // inside: back kitchen wall with shelves and ovens, all lit
    const lit = { l: L.goods, c: [1, 0.95, 0.85], w: 255 }; b.quad([-5.9, 0.3, -4.6], [5.9, 0.3, -4.6], [5.9, 3.3, -4.6], [-5.9, 3.3, -4.6], lit); for (const k of [-1, 1]) b.quad(...(k > 0 ? [[5.85, 0.3, zf], [5.85, 0.3, -4.6], [5.85, 3.3, -4.6], [5.85, 3.3, zf]] : [[-5.85, 0.3, -4.6], [-5.85, 0.3, zf], [-5.85, 3.3, zf], [-5.85, 3.3, -4.6]]), { l: L.planks, c: C.honey, w: 255 });
    b.box(0, 0.25, -3.6, 8, 0.95, 0.9, { l: L.ashlar, c: C.stone, max: 1 }); if (b.lod === 0) for (const x of [-3, -1, 1, 3]) { b.lathe(x, -3.6, [[0.42, 1.2], [0.46, 1.55], [0.4, 1.6]], 10, { l: L.beam, c: [0.35, 0.33, 0.32] }); b.lathe(x, -3.6, [[0.36, 1.6], [0.02, 1.62]], 9, { l: L.shoji, c: [1, 0.85, 0.6], w: 255, rep: [9, 9] }); }
    // the counter with stools, and bowls on it
    b.box(-0.6, 0.25, 0.2, 9.6, 1.0, 0.55, { l: L.planks, c: C.mid }); b.box(-0.6, 1.25, 0.25, 10, 0.1, 0.8, { l: L.planks, c: C.honey, skip: "" }); if (b.lod === 0) for (let i = 0; i < 9; i++) { b.lathe(-4.8 + i * 1.05, 0.98, [[0.2, 0.25], [0.1, 0.35], [0.1, 0.8], [0.22, 0.86]], 8, { l: L.planks, c: C.dark }); if (i % 2) { b.lathe(-4.8 + i * 1.05, 0.35, [[0.08, 1.35], [0.19, 1.52]], 8, { l: L.plaster, c: i % 4 === 1 ? C.rust : C.indigo }); } }
    for (const [x, ww] of [[-4, 3.6], [0, 3.6], [4, 3.6]]) b.noren(x, 3.05, zf + 0.12, ww, 0.95, x ? C.indigo : C.red, x ? 10 : 14); for (const x of [-5.3, -3.2, -1, 1, 3.2, 5.3]) b.lantern(x, 3.35, zf + 1.35, 1.15);
    b.roof({ y: 3.45, z: -2, a: 7.6, b: 6, h: 3.4, type: "irimoya", r: 4.8, t0: 0.55, curve: 0.4, lift: 0.55, c: C.rust, rc: [0.36, 0.2, 0.15], tc: C.black, gc: C.sand, bc: C.black });
    // raised smoke vent on the ridge, and the giant bowl sign over the front
    b.room(0, -2, 4.6, 1.5, 6.25, 1.1, { s: [[2.3, 4, 0.2, 0.7, Q]], n: [[2.3, 4, 0.2, 0.7, Q]] }, w); b.roof({ y: 7.3, z: -2, a: 3.1, b: 1.5, h: 0.9, type: "gable", curve: 0.3, lift: 0.2, c: C.rust, tc: C.black, rafters: false, wallS: 0.2, verge: 0.4 }); b.smoke = b.tp([0, 8.2, -2]);
    b.push(0, 4.1, 3.0, 0); b.sign(0, 0, 0, 2.3, 2.1, 14, { c: [0.98, 0.86, 0.55], fc: C.red, big: true, lit: true }); b.pop(); b.push(-6.6, 0, 2.4, 0); b.sign(0, 1.2, 0, 0.8, 2.3, 4, { two: true, c: [0.95, 0.6, 0.45] }); b.pop();
    for (const [x, z, r] of [[-4.2, 5, 0.1], [0.2, 5.4, -0.15], [4.4, 4.9, 0.2]]) b.table(x, z, r); if (b.lod < 2) for (const x of [-4.2, 4.4]) { b.beam([x, 0, 5], [x, 2.7, 5], 0.09, 0.09, { c: C.mid }); b.tent({ x, y: 2.45, z: 5, r: 1.7, h: 0.55, n: 8, l: L.cloth, c: x < 0 ? C.rust : C.cream, lift: 0, th: 0.04, rafters: false, walk: false, t: 0 }); }
    b.barrel(6.7, 0, 0.6, 1.2); b.barrel(6.8, 0, -0.4, 1); b.crate(6.7, 0, -1.6, 1.2); banner(b, 5.9, 3.7, 6.4, 0.85, 2.8, C.red, 5); shrub(b, -6.8, 5.8, 0.5);
  } });

  /* 9 — Seven Eaves: an advanced traditional residence; stacked floors turn on each other, roofs interlock. */
  add({ id: "seveneaves", name: "Seven Eaves tower residence", lot: [19, 18], big: true, build(b) {
    const w = { c: C.white, tc: [0.44, 0.17, 0.13], dado: [0.36, 0.28, 0.24] }, dk = { l: L.planks, c: [0.34, 0.27, 0.23], tc: [0.44, 0.17, 0.13] }, R0 = { c: C.indigo, rc: [0.18, 0.22, 0.32], tc: [0.3, 0.14, 0.11], gc: C.white, bc: C.ochre };
    b.base(0, 0, 16.4, 14, 0.9, { l: L.ashlar }); b.stairs(-2.5, 0, 8.4, 3, 1.5, 0.9, { l: L.ashlar, c: C.stone });
    b.room(-1, 0, 11.6, 9, 0.9, 3, { s: [[1.8, 2.2, 0.6, 1.7, Q], [4.5, 2.2, 0, 2.3, D], [7.2, 2.2, 0.6, 1.7, Q], [9.9, 2, 0.6, 1.7, S]], e: [[2.5, 2, 0.8, 1.3, S]], n: [[3, 2.4, 0.8, 1.3, S], [8.4, 2.4, 0.8, 1.3, S]], w: [[2.4, 2, 0.8, 1.3, S], [6.4, 2, 0.8, 1.3, S]] }, w);
    b.room(6.4, 1.8, 3.8, 6.4, 0.9, 2.7, { s: [[1.9, 2.4, 0.4, 1.9, S]], e: [[1.8, 1.8, 0.8, 1.2, Q], [4.6, 1.8, 0.8, 1.2, Q]] }, dk); b.push(6.4, 0, 1.8, Math.PI / 2); b.roof(Object.assign({ y: 3.5, a: 4.4, b: 3, h: 1.9, type: "irimoya", r: 2.3, t0: 0.5, curve: 0.45, lift: 0.5 }, R0)); b.pop(); // low side pavilion
    b.roof(Object.assign({ x: -1, y: 3.9, a: 7.5, b: 6.2, h: 1.5, type: "hip", r: 5.2, curve: 0.3, lift: 0.45, walk: false, onig: false, eave: 0.4 }, R0));
    // second storey, turned across the first, with bay windows that lean out on brackets
    b.room(-1, 0, 7.6, 8.2, 4.6, 2.9, { s: [[1.4, 1.5, 0.7, 1.4, S], [3.8, 1.9, 0.05, 2.2, S], [6.2, 1.5, 0.7, 1.4, S]], e: [[2.2, 1.8, 0.7, 1.4, S], [6, 1.8, 0.7, 1.4, S]], n: [[3.8, 3, 0.8, 1.2, S]], w: [[4.1, 3, 0.7, 1.4, Q]] }, dk);
    b.box(-5.4, 5.1, 1.2, 1.3, 2.1, 3, { l: L.koshi, c: [1, 1, 1], w: 77, max: 1, uv: [[0, 0], [2, 0], [2, 1], [0, 1]], skip: "t" }); b.push(-5.3, 7.15, 1.2, 0); b.roof(Object.assign({}, R0, { a: 1.2, b: 2, h: 0.7, type: "hip", r: 0.1, lift: 0.2, curve: 0.3, rafters: false, walk: false, onig: false, ry: 0 })); b.pop();
    b.deck(-1, 5.1, 6.4, 1.9, 4.95, { c: C.honey, y0: 4.1 }); b.rail([[-4.1, 4.95, 4.2], [-4.1, 4.95, 5.95], [2.1, 4.95, 5.95], [2.1, 4.95, 4.2]], { c: C.ochre, cap: true });
    b.push(-1, 0, 0, Math.PI / 2); b.roof(Object.assign({ y: 7.4, a: 5.9, b: 5.1, h: 2.3, type: "irimoya", r: 4.1, t0: 0.45, curve: 0.42, lift: 0.6 }, R0)); b.pop();
    // third storey: an octagonal study with a moon window all round, under a tent roof
    b.lathe(-1, -0.6, [[2.6, 8.6], [2.6, 11.4]], 8, { l: L.facade, c: C.white, w: 91, rot: TAU / 16, flat: true, exact: true, cap: false, rep: [2.05, 2.8] }); b.tent(Object.assign({ x: -1, y: 11.2, z: -0.6, r: 4.5, h: 2.9, n: 8, curve: 0.55, lift: 0.5, finial: 2, rot: TAU / 16 }, R0));
    if (b.lod < 2) { b.lathe(-1, -0.6, [[3.3, 9.0], [3.3, 9.15]], 8, { l: L.planks, c: C.honey, rot: TAU / 16, exact: true, flat: true }); const pts = []; for (let i = 0; i <= 8; i++) { const a = TAU / 16 + (i / 8) * TAU; pts.push([-1 + Math.sin(a) * 3.2, 9.15, -0.6 + Math.cos(a) * 3.2]); } b.rail(pts, { c: C.ochre, h: 0.8 }); }
    b.push(-1, 0, 0, 0); b.sign(0, 8.2, 5.2, 1.5, 1.5, 8, { c: C.ochre, fc: C.red }); b.pop(); for (const x of [-3.9, -1.1]) b.lantern(x, 3.7, 6.1, 1.2, [1, 0.7, 0.35]); b.stoneLantern(-5.2, 0, 8.2, 1.2); b.stoneLantern(0.4, 0, 8.2, 1.2); bonsai(b, 7.6, 7.4, 3, [0.7, 0.42, 0.45], 1.3); bonsai(b, -8, 6, 2.6, C.pine, 1.1); shrub(b, 5, 7.6, 0.7); shrub(b, -7.6, -5, 0.8); rock(b, 6.2, 7.9, 0.5);
  } });

  /* 10 — Hall of Many Hearths: the great communal residence; six roofs climb round a tall central hall. */
  add({ id: "manyhearths", name: "Hall of Many Hearths, the communal residence", lot: [38, 31], big: true, huge: true, build(b) {
    const w = { c: C.sand, tc: C.dark, dado: [0.5, 0.36, 0.25] }, u = { l: L.planks, c: [0.6, 0.42, 0.28], tc: C.dark }, R0 = { c: C.rust, rc: [0.34, 0.2, 0.15], tc: C.dark, gc: C.cream, bc: C.dark, raft: 0.9, rib: 0.6 }, row = (n, len, t, y, h) => { const a = []; for (let i = 0; i < n; i++) a.push([(i + 0.5) * (len / n), len / n * 0.62, y == null ? 0.8 : y, h || 1.3, i % 3 === 1 ? Q : t || S]); return a; };
    b.base(0, 0, 35, 27, 0.8, { l: L.fieldstone, c: C.stone });
    // ground floor: a long front range and two wings going back
    b.room(0, 3, 30, 9, 0.8, 3.2, { s: row(5, 12).concat([[15, 3.4, 0, 2.6, O]], row(5, 12).map((q) => [q[0] + 18, q[1], q[2], q[3], q[4]])), n: row(8, 30), e: row(3, 9), w: row(3, 9) }, w);
    for (const k of [-1, 1]) { b.room(k * 12, -7, 7, 11, 0.8, 5.6, { [k > 0 ? "e" : "w"]: row(4, 11).concat(b.lod < 2 ? [] : []), [k > 0 ? "w" : "e"]: row(4, 11), n: row(2, 7) }, w); b.push(k * 12, 0, -6.6, Math.PI / 2); b.roof(Object.assign({ y: 6.3, a: 7.6, b: 5.1, h: 3.4, type: "irimoya", r: 5, t0: 0.45, curve: 0.42, lift: 0.6 }, R0)); b.pop();
      b.deck(k * 7.6, -7, 1.8, 10, 4.2, { c: C.honey, y0: 0.8 }); b.rail([[k * 6.75, 4.2, -12], [k * 6.75, 4.2, -2]], { c: C.red }); }
    b.roof(Object.assign({ y: 4, z: 3, a: 16.8, b: 6.6, h: 1.9, type: "hip", r: 14, curve: 0.25, lift: 0.5, walk: false, onig: false, eave: 0.35 }, R0));
    // second floor with the great balcony along the whole front
    b.room(0, 2.2, 26, 7, 5, 3, { s: row(10, 26, S, 0.1, 2.2), n: row(8, 26), e: row(2, 7), w: row(2, 7) }, u); b.deck(0, 7.3, 27, 3.2, 5.1, { c: C.honey, y0: 0.8 }); b.rail([[-13.4, 5.1, 5.8], [-13.4, 5.1, 8.8], [13.4, 5.1, 8.8], [13.4, 5.1, 5.8]], { c: C.red, cap: true });
    for (const k of [-1, 1]) { b.push(k * 9.4, 0, 2.6, Math.PI / 2); b.roof(Object.assign({ y: 7.9, a: 6.4, b: 5.2, h: 3.6, type: "irimoya", r: 4.4, t0: 0.42, curve: 0.45, lift: 0.7 }, R0)); b.pop(); }
    b.roof(Object.assign({ y: 7.9, z: 2.2, a: 8, b: 5.2, h: 2, type: "gable", curve: 0.3, lift: 0.1, walk: false, wallS: 0.1, onig: false }, R0));
    // the central hall: two more floors and the highest roof
    b.room(0, 0.6, 11.6, 9.6, 8, 3.4, { s: row(4, 11.6, S, 0.3, 2.3), n: row(4, 11.6), e: row(3, 9.6), w: row(3, 9.6) }, w); b.roof(Object.assign({ y: 11.3, z: 0.6, a: 7.6, b: 6.6, h: 1.4, type: "hip", r: 5.4, curve: 0.25, lift: 0.4, walk: false, onig: false }, R0));
    b.room(0, 0.6, 9, 7.4, 12.1, 2.9, { s: row(3, 9, S, 0.2, 2.1), n: row(3, 9), e: row(2, 7.4), w: row(2, 7.4) }, u); if (b.lod < 2) { b.box(0, 12, 0.6, 11.4, 0.16, 9.8, { l: L.planks, c: C.honey, skip: "" }); b.rail([[-5.6, 12.15, -4.2], [-5.6, 12.15, 5.4], [5.6, 12.15, 5.4], [5.6, 12.15, -4.2], [-5.6, 12.15, -4.2]], { c: C.red }); }
    b.push(0, 0, 0.6, 0); b.roof(Object.assign({ y: 14.8, a: 7.6, b: 6, h: 5, type: "irimoya", r: 5, t0: 0.42, curve: 0.52, lift: 1, rw: 0.6, rh: 0.7 }, R0)); b.pop();
    // entrance porch with a curved gable, steps, lanterns, the house sign, kitchens at the back
    for (const x of [-3, 3]) b.box(x, 0, 11.4, 0.42, 4.1, 0.42, { l: L.beam, c: C.red }); b.push(0, 0, 10, Math.PI / 2); b.roof(Object.assign({}, R0, { y: 4.1, a: 2.8, b: 4.4, h: 2.1, type: "gable", curve: 0.7, lift: 0.5, wallS: 0.08, verge: 0.4, walk: false })); b.pop(); b.stairs(0, 0, 14.6, 6, 1.4, 0.8, { l: L.ashlar, c: C.stone }); b.box(0, 0, 11.6, 6.4, 0.8, 3.2, { l: L.ashlar, c: C.stone, max: 1 }); b.sign(0, 4.05, 12.35, 3.2, 1, 12, { c: [0.92, 0.72, 0.4], fc: C.dark, big: true }); for (const x of [-2.4, 2.4]) b.lantern(x, 4, 12.4, 1.8); for (const x of [-11, -7, 7, 11]) b.lantern(x, 7.7, 8.4, 1.2);
    b.chimney(-12, 9.4, -9, 2.8); b.chimney(12, 9.4, -9, 2.8); laundry(b, -6, 7.1, 8.4, 2, 8.4); laundry(b, 8, 7.1, 8.4, 13, 8.4); banner(b, -15.5, 7, 12.4, 1.2, 4.6, C.red, 6); banner(b, 14.4, 7, 12.4, 1.2, 4.6, C.red, 2);
    pool(b, 0, -9.4, 2.6, 1.8); bonsai(b, 3.6, -9, 4.4, [0.75, 0.5, 0.52], 1.8); bonsai(b, -3.6, -10.4, 3.2, C.pine, 1.4); b.stoneLantern(2, 0.8, -6.6, 1.2); for (const [x, z, r] of [[-9, 12.6, 0.2], [9, 12.8, -0.1], [-12.5, 12.4, 0], [12.6, 12.6, 0.3]]) b.table(x, z, r); for (const x of [-16.6, 16.6]) { shrub(b, x, 10, 1); shrub(b, x, 6, 0.8, C.pine); bonsai(b, x, 13, 3.4, C.pine, 1.4); } b.barrel(17.7, 0, -4, 1.4); b.barrel(17.7, 0, -5.4, 1.2); b.crate(17.8, 0, -7, 1.6);
  } });

  /* ======================= LANDMARKS ======================= */
  const M = H.marks, tier = (b, R0, x, z, y, wd, dp, h, ops, wo, roof) => { b.room(x, z, wd, dp, y, h, ops, wo); return b.roof(Object.assign({ x, z, y: y + h - 0.1 }, R0, roof)); };
  const rowOf = (n, len, t, y, h, f) => { const a = []; for (let i = 0; i < n; i++) a.push([(i + 0.5) * (len / n), (len / n) * (f || 0.62), y == null ? 0.8 : y, h || 1.4, t || S]); return a; };

  /** The Heronwing: the village leader's hall. A white keep on a stone podium between two long wings swept back like
   *  a bird's; a green copper roof with a single tall gable. */
  M.heronwing = { size: [62, 40], build(b) {
    const w = { c: C.white, tc: [0.3, 0.24, 0.2], dado: [0.42, 0.36, 0.32] }, R0 = { c: C.copper, rc: [0.27, 0.38, 0.34], tc: [0.3, 0.24, 0.2], gc: C.white, bc: C.ochre, raft: 1.1, rib: 0.7 };
    b.base(0, -2, 58, 32, 1.6, { l: L.ashlar }); b.base(0, -2, 30, 24, 4.4, { l: L.ashlar, c: [0.6, 0.6, 0.58] }); b.stairs(0, 0, 18.4, 12, 8.4, 4.4, { l: L.ashlar, c: C.stone }); for (const k of [-1, 1]) { b.box(k * 6.9, 0, 14, 1.2, 4.6, 8.6, { l: L.ashlar, c: C.stone }); b.stoneLantern(k * 6.9, 4.6, 17.4, 2.2); }
    for (const k of [-1, 1]) { b.push(k * 13, 0, -1, -k * 0.32); b.room(k * 8, 0, 20, 9, 1.6, 4, { s: rowOf(8, 20, S, 0.2, 2.8, 0.78), n: rowOf(6, 20), e: k > 0 ? rowOf(3, 9, Q) : [], w: k < 0 ? rowOf(3, 9, Q) : [] }, w); b.roof(Object.assign({ x: k * 8, y: 5.5, a: 12.4, b: 6.6, h: 4.2, type: "irimoya", r: 8.4, t0: 0.42, curve: 0.55, lift: 1.3 }, R0)); b.deck(k * 8, 5.6, 20, 2, 1.95, { c: C.honey, y0: 1.6 }); b.rail([[k * 8 - 10, 1.95, 6.5], [k * 8 + 10, 1.95, 6.5]], { c: C.red }); b.pop(); }
    tier(b, R0, 0, -2, 4.4, 24, 16, 5, { s: rowOf(3, 8.5, Q, 0.8, 2.4).concat([[12, 5, 0, 3.8, O]], rowOf(3, 8.5, Q, 0.8, 2.4).map((q) => [q[0] + 15.5, q[1], q[2], q[3], q[4]])), n: rowOf(8, 24, Q), e: rowOf(5, 16, Q), w: rowOf(5, 16, Q) }, w, { a: 15.4, b: 11, h: 3, type: "hip", r: 10.5, curve: 0.3, lift: 1, walk: false, onig: false, eave: 0.4 });
    tier(b, R0, 0, -2, 10.8, 19, 12.4, 4.6, { s: rowOf(6, 19, S, 0.4, 2.8, 0.7), n: rowOf(6, 19), e: rowOf(4, 12.4), w: rowOf(4, 12.4) }, w, { a: 12.6, b: 9, h: 2.6, type: "hip", r: 8.4, curve: 0.3, lift: 1, walk: false, onig: false, eave: 0.4 }); if (b.lod < 2) { b.box(0, 10.6, -2, 22, 0.25, 15.4, { l: L.planks, c: C.honey, skip: "" }); b.rail([[-10.9, 10.85, -9.6], [-10.9, 10.85, 5.6], [10.9, 10.85, 5.6], [10.9, 10.85, -9.6], [-10.9, 10.85, -9.6]], { c: C.red, cap: true, h: 1.1 }); }
    b.room(0, -2, 13.6, 9.6, 16.6, 4, { s: rowOf(4, 13.6, S, 0.4, 2.5, 0.7), n: rowOf(4, 13.6), e: rowOf(3, 9.6), w: rowOf(3, 9.6) }, w); b.push(0, 0, -2, 0); b.roof(Object.assign({}, R0, { y: 20.4, a: 10.4, b: 8.4, h: 8, type: "irimoya", r: 6.4, t0: 0.34, curve: 0.6, lift: 1.7, rw: 0.9, rh: 1 })); b.pop();
    b.push(0, 9.2, 7.6, 0); b.sign(0, 0, 0, 4, 4, 8, { c: [0.9, 0.78, 0.5], fc: C.ochre, big: true }); b.pop(); for (const k of [-1, 1]) { b.lantern(k * 3.4, 8.7, 8.2, 2.4, [1, 0.75, 0.42]); if (b.lod < 2) { b.push(k * 6.1, 29.2, -2, k > 0 ? -Math.PI / 2 : Math.PI / 2); const g = { l: L.beam, c: C.ochre }, up = [[0, 2.5, 0.7], [0, 3.1, 1.15], [0, 3.8, 0.95], [0, 4.5, 0.7], [0, 5, 1.05]]; for (const q of [-0.18, 0.18]) b.beam([q, 0, 0], [q, 1.7, 0.05], 0.14, 0.14, g); b.lump(0, 1.6, 0, 0.55, 1.1, 1.15, g); for (let i = 0; i < 4; i++) b.beam(up[i], up[i + 1], 0.3 - i * 0.03, 0.3 - i * 0.03, g); b.beam([0, 5, 1], [0, 4.75, 2.3], 0.14, 0.14, g); b.beam([0, 5, 0.9], [0, 5.35, 0], 0.08, 0.1, g); for (const q of [-1, 1]) { b.tri([q * 0.3, 2.5, 0.6], [q * 1.9, 3.7, -0.6], [q * 0.3, 1.9, -0.9], g); b.tri([q * 0.3, 1.9, -0.9], [q * 1.9, 3.7, -0.6], [q * 0.3, 2.5, 0.6], g); } b.pop(); } } // gilded herons on the gable ends
    banner(b, -10.4, 11, 17, 1.8, 7, C.teal, 8); banner(b, 8.6, 11, 17, 1.8, 7, C.teal, 8); bonsai(b, -14, 13, 6, C.pine, 2.6); bonsai(b, 14, 13, 6, C.pine, 2.6);
  } };

  /** The Hour Pagoda: a five-roofed bell tower on the plaza. */
  M.pagoda = { size: [20, 20], build(b) {
    const w = { c: C.white, tc: C.red }, R0 = { c: C.iron, rc: [0.2, 0.22, 0.24], tc: C.red };
    b.base(0, 0, 19, 19, 1.5, { l: L.ashlar }); b.stairs(0, 0, 11.6, 4, 2.1, 1.5, { l: L.ashlar, c: C.stone }); let y = 1.5;
    for (let i = 0; i < 5; i++) { const s = 10.6 - i * 1.35, h = 4 - i * 0.22; b.room(0, 0, s, s, y, h, { s: [[s / 2, 2.4, i ? 0.6 : 0, i ? 2 : 2.8, i ? Q : D], [s * 0.16, 1.3, 0.8, 1.6, S], [s * 0.84, 1.3, 0.8, 1.6, S]], e: [[s / 2, 2.4, 0.6, 2, Q]], n: [[s / 2, 2.4, 0.6, 2, Q]], w: [[s / 2, 2.4, 0.6, 2, Q]] }, w); b.tent(Object.assign({ y: y + h - 0.2, r: s * 0.707 + 4.2 - i * 0.2, r1: s * 0.5, h: i === 4 ? 4.4 : 1.9, n: 4, curve: 0.45, lift: 1.1, finial: i === 4 ? 9 : 0, walk: i === 4 }, i === 4 ? { r1: 0 } : {}, R0)); if (b.lod < 2 && i) { const q = s / 2 + 0.9; b.box(0, y - 0.1, 0, s + 2, 0.14, s + 2, { l: L.planks, c: C.red, skip: "" }); b.rail([[-q, y, q], [q, y, q], [q, y, -q], [-q, y, -q], [-q, y, q]], { c: C.red, h: 0.8 }); } if (b.lod === 0) for (const [a, c] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.lantern(a * (s / 2 + 2.3), y + h + 0.2, c * (s / 2 + 2.3), 0.9, [0.9, 0.75, 0.45]); y += h + 1; }
  } };

  /** Main gate: two square towers, a bridge of rooms between them and a wide double roof. */
  M.gate = { size: [54, 16], build(b) {
    const w = { c: C.white, tc: C.dark }, st = { l: L.ashlar, c: [0.62, 0.62, 0.59], rep: [6, 4.5] }, R0 = { c: C.slate, tc: C.dark, gc: C.white, bc: C.red, raft: 1.2, rib: 0.8 };
    for (const k of [-1, 1]) { const x = k * 15, q = (a, c, e, f, y0, y1) => { const A = [[x - a, y0, c], [x + a, y0, c], [x + a, y0, -c], [x - a, y0, -c]], B2 = [[x - e, y1, f], [x + e, y1, f], [x + e, y1, -f], [x - e, y1, -f]]; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(A[i], A[j], B2[j], B2[i], st); } }; q(6.6, 6.6, 5.2, 5.6, -2, 13); b.room(x, 0, 10, 10.6, 13, 4, { s: rowOf(3, 10, Q), n: rowOf(3, 10, Q), e: rowOf(3, 10.6, Q), w: rowOf(3, 10.6, Q) }, w); b.roof(Object.assign({ x, y: 16.8, a: 7.6, b: 7.6, h: 1.7, type: "hip", r: 4.6, curve: 0.3, lift: 0.8, walk: false, onig: false }, R0)); b.room(x, 0, 7.4, 7.6, 18.3, 3.2, { s: rowOf(2, 7.4), n: rowOf(2, 7.4), e: rowOf(2, 7.6), w: rowOf(2, 7.6) }, w); b.roof(Object.assign({ x, y: 21.3, a: 6.4, b: 6, h: 4.2, type: "irimoya", r: 3.6, t0: 0.4, curve: 0.55, lift: 1.1 }, R0)); banner(b, x - 1.2, 12, 6.9, 2.4, 8, C.teal, 8); b.lantern(x - k * 6.4, 7, 6.9, 2.6); b.lantern(x + k * 4, 9, 6.9, 2);
      b.push(k * 9, 0, 0, k * -1.25); b.box(-k * 4.2, 0, 0, 8.4, 11.6, 0.7, { l: L.planks, c: [0.44, 0.33, 0.25], rep: [4, 6] }); if (b.lod < 2) for (const y of [1.4, 5.6, 9.8]) b.box(-k * 4.2, y, 0, 8.6, 0.5, 0.95, { l: L.beam, c: [0.3, 0.3, 0.3], skip: "" }); b.pop(); }
    b.box(0, 12.6, 0, 21, 1, 7, { l: L.beam, c: C.dark, skip: "", rep: [6, 3] }); b.room(0, 0, 21, 6.4, 13.6, 3.6, { s: rowOf(7, 21, S, 0.4, 2.4, 0.74), n: rowOf(7, 21, S, 0.4, 2.4, 0.74) }, w); b.roof(Object.assign({ y: 17, a: 11.4, b: 5.4, h: 3.8, type: "gable", curve: 0.5, lift: 0.3, wallS: 0.2 }, R0)); b.push(0, 9.4, 3.7, 0); b.sign(0, 0, 0, 3.2, 3.2, 8, { c: [0.92, 0.8, 0.52], fc: C.red, big: true }); b.pop(); for (const x of [-6.4, 6.4]) b.push(x, 10.3, 3.7, 0).sign(0, 0, 0, 4.4, 1.7, x < 0 ? 12 : 13, { c: [0.95, 0.9, 0.78], big: true }).pop();
  } };

  /** Kettle Moon Baths: steaming pools in a rock garden behind a long bathhouse. */
  M.baths = { size: [40, 34], build(b) {
    const w = { l: L.planks, c: [0.58, 0.44, 0.3], tc: C.black }, R0 = { c: C.plum, tc: C.black, gc: C.cream, bc: C.black };
    b.base(0, 6, 34, 13, 0.6, { l: L.fieldstone, c: C.stone }); b.room(0, 6, 30, 9.4, 0.6, 3.4, { s: rowOf(5, 11, Q).concat([[15, 4, 0, 2.7, O]], rowOf(5, 11, Q).map((q) => [q[0] + 19, q[1], q[2], q[3], q[4]])), n: rowOf(9, 30, S, 0.1, 2.4, 0.8), e: rowOf(3, 9.4), w: rowOf(3, 9.4) }, w); b.roof(Object.assign({ z: 6, y: 3.9, a: 17.4, b: 6.8, h: 4.2, type: "irimoya", r: 12.4, t0: 0.46, curve: 0.5, lift: 0.8 }, R0)); b.room(0, 6, 9, 3, 7.2, 1.8, { s: rowOf(3, 9, Q, 0.3, 1.2, 0.85), n: rowOf(3, 9, Q, 0.3, 1.2, 0.85) }, w); b.roof(Object.assign({ z: 6, y: 8.9, a: 6, b: 2.8, h: 1.8, type: "gable", wallS: 0.2, lift: 0.3 }, R0)); b.smoke = b.tp([0, 10.5, 6]);
    b.noren(0, 3.3, 10.9, 4.2, 1.5, C.indigo, 14); b.sign(0, 4.05, 12.2, 5, 1, 13, { big: true, c: [0.9, 0.75, 0.5] }); for (const x of [-3, 3]) b.lantern(x, 3.7, 11.6, 1.6); for (const [x, z, rx, rz] of [[-8, -5.4, 5.4, 4], [4.6, -7, 4.4, 3.4], [12, -3.6, 2.6, 2.4]]) { const n = 16; for (let i = 0; i < n; i++) { const a = (i / n) * TAU, e = ((i + 1) / n) * TAU; b.tri([x, 0.25, z], [x + Math.sin(a) * rx, 0.25, z + Math.cos(a) * rz], [x + Math.sin(e) * rx, 0.25, z + Math.cos(e) * rz], { l: L.ripple, c: [0.42, 0.62, 0.6], n: [0, 1, 0] }); b.lump(x + Math.sin(a) * (rx + 0.3), -0.1, z + Math.cos(a) * (rz + 0.3), 0.9, 0.7 + (i % 4) * 0.25, 0.8, { l: L.fieldstone, c: [0.55, 0.54, 0.51], rough: 0.5, max: 1, rep: [5, 5] }); } }
    b.fence([[-19, 0], [-19, -15.5], [19, -15.5], [19, 0]], 2.4, { c: C.mid }); bonsai(b, -15.4, -9, 5, [0.66, 0.32, 0.18], 2.2); bonsai(b, 15.4, -10, 5, C.pine, 2.2); b.stoneLantern(-1.6, 0, -11, 1.6); b.stoneLantern(9.4, 0, -10.8, 1.4); rock(b, -2, -3.4, 1.3, 1.8); b.push(-8, 0, -5.4, 0); for (const k of [-1, 1]) b.box(k * 2.2, 0, 0, 0.2, 3, 0.2, { l: L.beam, c: C.black, max: 1 }); b.tent({ y: 3, r: 3.6, h: 1.6, n: 4, l: L.bark_shingle, c: C.umber, rafters: false, lift: 0.3 }); b.pop();
  } };

  /** Watchtower on the wall and in the hills. */
  M.watch = { size: [12, 12], build(b) {
    const o = { l: L.beam, c: C.dark }, q = (y, s) => s - y * 0.035; b.base(0, 0, 9, 9, 1.4, { l: L.ashlar }); for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.beam([i * 3.6, 1, j * 3.6], [i * 2.7, 15, j * 2.7], 0.5, 0.5, o); for (let y = 1.4; y < 14; y += 4.4) for (let s = 0; s < 4; s++) { const c = Math.cos(s * Math.PI / 2), n = Math.sin(s * Math.PI / 2), a = q(y, 3.6) , e = q(y + 4.4, 3.6), R = (x, yy, z) => [x * c + z * n, yy, -x * n + z * c]; b.beam(R(-a, y, a), R(e, y + 4.4, e), 0.2, 0.24, { c: C.mid, max: 1, open: true }); b.beam(R(a, y, a), R(-e, y + 4.4, e), 0.2, 0.24, { c: C.mid, max: 0, open: true }); b.beam(R(-a, y, a), R(a, y, a), 0.26, 0.3, { c: C.dark, max: 1, open: true }); }
    b.box(0, 14.8, 0, 8.4, 0.4, 8.4, { l: L.planks, c: C.honey, skip: "" }); b.rail([[-4, 15.2, 4], [4, 15.2, 4], [4, 15.2, -4], [-4, 15.2, -4], [-4, 15.2, 4]], { c: C.red, h: 1.2, cap: true }); b.room(0, 0, 5, 5, 15.2, 2.9, { s: rowOf(1, 5, Q), e: rowOf(1, 5, Q), n: rowOf(1, 5, Q), w: rowOf(1, 5, Q) }, { l: L.planks, c: [0.5, 0.38, 0.27], tc: C.black }); b.tent({ y: 18, r: 7, h: 4, n: 4, curve: 0.5, lift: 0.8, c: C.slate, finial: 2.2 }); b.lantern(3, 17.4, 3, 2); b.lantern(-3, 17.4, 3, 2); b.beam([2.2, 0, 4.2], [2.2, 15, 3.6], 0.1, 0.14, { c: C.mid, max: 0 }); b.beam([3, 0, 4.2], [3, 15, 3.6], 0.1, 0.14, { c: C.mid, max: 0 }); if (b.lod === 0) for (let y = 0.4; y < 15; y += 0.6) b.beam([2.2, y, 4.2 - y * 0.04], [3, y, 4.2 - y * 0.04], 0.07, 0.07, { c: C.mid, open: true });
  } };

  /** One bay of the great wall (24 m long, life size): battered stone foot, plastered top, tiled walk with lanterns. */
  M.wallbay = { size: [24, 6], build(b) { const n = b.lod === 2 ? 1 : 2, W = 24, st = { l: L.ashlar, c: [0.6, 0.6, 0.57], rep: [6, 4.5] }; for (let i = 0; i < n; i++) { const a = -W / 2 + (i * W) / n, e = a + W / n; b.quad([a, -3, 2.9], [e, -3, 2.9], [e, 6, 1.9], [a, 6, 1.9], st); b.quad([e, -3, -2.9], [a, -3, -2.9], [a, 6, -1.9], [e, 6, -1.9], st); b.quad([a, 6, 1.9], [e, 6, 1.9], [e, 8.6, 1.9], [a, 8.6, 1.9], { l: L.plaster, c: C.cream }); b.quad([e, 6, -1.9], [a, 6, -1.9], [a, 8.6, -1.9], [e, 8.6, -1.9], { l: L.plaster, c: C.cream }); }
    b.roof({ y: 8.7, a: W / 2, b: 2.9, h: 1.7, type: "gable", curve: 0.2, lift: 0, c: C.slate, tc: C.dark, ribs: b.lod === 0, rafters: false, verge: 0, wallS: 0.2, onig: false, ends: false, raft: 1 }); if (b.lod === 0) for (let x = -10; x <= 10; x += 4) { b.box(x, 6.8, 1.95, 0.5, 0.9, 0.12, { l: L.koshi, c: C.white, uv: [[0, 0], [0.4, 0], [0.4, 0.6], [0, 0.6]] }); b.box(x, 6.8, -1.95, 0.5, 0.9, 0.12, { l: L.koshi, c: C.white, uv: [[0, 0], [0.4, 0], [0.4, 0.6], [0, 0.6]] }); } b.box(0, -3, 2.6, 1.8, 9.4, 1.6, { l: L.ashlar, c: [0.56, 0.56, 0.54], max: 1 }); b.lantern(0, 6.4, 3.6, 1.6); b.lantern(0, 6.4, -2.6, 1.6);
  } };

  /** Tail-feather gateway: two leaning posts and an upswept beam; marks shrines, bridges and forest trails. */
  M.torii = { size: [10, 3], build(b) { const o = { l: L.beam, c: [0.62, 0.23, 0.16], rep: [3, 1.6] }; for (const k of [-1, 1]) { b.beam([k * 3.5, 0, 0], [k * 3, 6.2, 0], 0.55, 0.55, o); b.lathe(k * 3.5, 0, [[0.6, 0], [0.5, 0.7]], 8, { l: L.ashlar, c: C.stone }); } b.beam([-3.9, 4.7, 0], [3.9, 4.7, 0], 0.34, 0.5, o); const n = b.lod === 2 ? 2 : 6; for (let i = 0; i < n; i++) { const a = (i / n) * 2 - 1, e = ((i + 1) / n) * 2 - 1; b.beam([a * 5, 6.1 + a * a * 0.9, 0], [e * 5, 6.1 + e * e * 0.9, 0], 0.6, 0.55, o); b.beam([a * 5.3, 6.55 + a * a * 0.95, 0], [e * 5.3, 6.55 + e * e * 0.95, 0], 0.95, 0.22, { l: L.beam, c: C.iron }); } b.box(0, 4.95, 0, 0.9, 1.1, 0.25, { l: L.signs, c: [0.9, 0.8, 0.5], uv: [[0, 0.25], [0.25, 0.25], [0.25, 0.5], [0, 0.5]], max: 1 }); } };

  /** Woodland shrine: a small raised sanctuary with a rope and a mossy roof. */
  M.shrine = { size: [12, 14], build(b) { b.base(0, 0, 9, 9, 0.8, { l: L.fieldstone, c: C.stone }); b.stairs(0, 0, 6.2, 2.6, 1.7, 0.8, {}); b.room(0, -0.8, 5, 4.4, 1.6, 2.8, { s: [[2.5, 2.2, 0.1, 2.2, Q]] }, { l: L.planks, c: [0.55, 0.4, 0.28], tc: C.red }); b.deck(0, -0.4, 7, 6.6, 1.6, { c: C.mid, y0: 0.8 }); b.rail([[-1.4, 1.6, 2.8], [-3.4, 1.6, 2.8], [-3.4, 1.6, -3.6], [3.4, 1.6, -3.6], [3.4, 1.6, 2.8], [1.4, 1.6, 2.8]], { c: C.red }); b.push(0, 0, -0.2, 0); b.roof({ y: 4.3, a: 5, b: 4.8, h: 3.8, type: "irimoya", r: 2.6, t0: 0.5, curve: 0.65, lift: 0.8, l: L.bark_shingle, c: [0.42, 0.46, 0.33], rc: C.dark, ribs: false, th: 0.34, gc: C.red, gl: L.planks }); b.pop(); for (const k of [-1, 1]) { b.box(k * 2.2, 1.6, 3.2, 0.26, 2.7, 0.26, { l: L.beam, c: C.red }); b.stoneLantern(k * 3.4, 0, 6.4, 1.2); } b.beam([-2.2, 3.9, 3.35], [2.2, 3.9, 3.35], 0.26, 0.26, { l: L.cloth, c: C.straw, max: 1 }); if (b.lod === 0) for (const x of [-1.3, 0, 1.3]) b.quad([x - 0.2, 3, 3.4], [x + 0.2, 3, 3.4], [x + 0.2, 3.8, 3.4], [x - 0.2, 3.8, 3.4], { l: L.cloth, c: C.white, t: 0.3 }); } };

  /** Market stall. */
  M.stall = { size: [5, 4], variants: 4, build(b, v) { const c = [C.rust, C.indigo, C.ochre, C.moss][v || 0]; b.box(0, 0, 0, 3.6, 0.95, 1.5, { l: L.planks, c: C.mid }); b.quad([-1.7, 0.98, 0.75], [1.7, 0.98, 0.75], [1.7, 1.25, -0.7], [-1.7, 1.25, -0.7], { l: L.goods, c: [1, 1, 1], uv: [[0, 0], [1, 0], [1, 0.33], [0, 0.33]] }); for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) b.box(i * 1.9, 0, j * 1.1, 0.12, j > 0 ? 2.5 : 2.9, 0.12, { l: L.beam, c: C.dark, max: 1 }); b.awning(0, 2.95, -1.3, 4.4, 2.9, 0.55, c, C.cream); if (b.lod === 0) for (let i = 0; i < 8; i++) b.lump(-1.4 + (i % 4) * 0.9, 1, 0.35 - Math.floor(i / 4) * 0.6, 0.24, 0.22, 0.22, { l: L.leaves, c: [[0.75, 0.3, 0.15], [0.8, 0.65, 0.2], [0.4, 0.6, 0.25], [0.6, 0.25, 0.3]][(i + (v || 0)) % 4] }); b.lantern(-1.7, 2.3, 1.4, 0.8); b.lantern(1.7, 2.3, 1.4, 0.8); b.crate(2.4, 0, 0.3, 1); b.barrel(-2.4, 0, 0.2, 0.9); } };
  /** Street lantern: a leaning post with a paper lamp. */
  M.lamp = { size: [1, 1], build(b) { b.box(0, 0, 0, 0.2, 3, 0.2, { l: L.beam, c: C.dark }); b.box(0, 0, 0, 0.5, 0.35, 0.5, { l: L.ashlar, c: C.stone, max: 0 }); if (b.lod < 2) b.beam([-0.1, 2.85, 0], [0.75, 3.05, 0], 0.1, 0.12, { c: C.dark }); b.box(0.6, 2.1, 0, 0.42, 0.7, 0.42, { l: L.shoji, c: [1, 0.72, 0.4], w: 255, uv: [[0.1, 0.25], [0.6, 0.25], [0.6, 0.6], [0.1, 0.6]] }); b.lathe(0.6, 0, [[0.42, 2.8], [0.04, 3.02]], 4, { l: L.beam, c: C.dark, rot: Math.PI / 4, exact: true, max: 1 }); } };
  /** Arched timber bridge, unit length 24 m life size, 7 wide (scaled to the span). */
  M.bridge = { size: [24, 7], build(b) { const n = b.lod === 2 ? 4 : 10, Y = (t) => 1.9 * (1 - (t * 2 - 1) * (t * 2 - 1)), c = [0.6, 0.24, 0.17]; for (let i = 0; i < n; i++) { const a = i / n, e = (i + 1) / n, x0 = -12 + a * 24, x1 = -12 + e * 24; b.quad([x0, Y(a), 3.2], [x1, Y(e), 3.2], [x1, Y(e), -3.2], [x0, Y(a), -3.2], { l: L.planks, c: C.honey, uv: [[0, a * 7], [0, e * 7], [2.6, e * 7], [2.6, a * 7]] }); b.quad([x1, Y(e) - 0.4, 3.2], [x0, Y(a) - 0.4, 3.2], [x0, Y(a) - 0.4, -3.2], [x1, Y(e) - 0.4, -3.2], { l: L.planks, c: C.dark }); for (const k of [-1, 1]) { const q = [[x0, Y(a) - 0.5, k * 3.25], [x1, Y(e) - 0.5, k * 3.25], [x1, Y(e) + 0.05, k * 3.25], [x0, Y(a) + 0.05, k * 3.25]]; if (k > 0) b.quad(...q, { l: L.beam, c }); else b.quad(q[1], q[0], q[3], q[2], { l: L.beam, c }); b.beam([x0, Y(a) + 1.1, k * 3], [x1, Y(e) + 1.1, k * 3], 0.2, 0.18, { c, open: true }); b.beam([x0, Y(a) + 0.6, k * 3], [x1, Y(e) + 0.6, k * 3], 0.12, 0.12, { c, open: true, max: 0 }); b.box(x0, Y(a), k * 3, 0.22, 1.4, 0.22, { l: L.beam, c, max: 1 }); } } for (const x of [-6, 0, 6]) for (const k of [-1, 1]) b.box(x, -11, k * 2.6, 0.55, 11 + Y((x + 12) / 24) - 0.4, 0.55, { l: L.beam, c: C.dark }); } };
  /** Training ground furniture. */
  M.dojo = { size: [22, 16], build(b) { const w = { l: L.planks, c: [0.6, 0.45, 0.31], tc: C.dark }; b.base(0, 0, 19, 13, 0.7, { l: L.fieldstone, c: C.stone }); b.room(0, 0, 16, 9.6, 0.7, 3.6, { s: rowOf(5, 16, S, 0.05, 2.8, 0.86), n: rowOf(5, 16, Q), e: rowOf(3, 9.6, Q), w: rowOf(3, 9.6, Q) }, w); b.deck(0, 5.8, 17, 2, 1.0, { c: C.honey, y0: 0.7 }); b.roof({ y: 4.2, a: 10.4, b: 7.6, h: 5.2, type: "irimoya", r: 6.4, t0: 0.5, curve: 0.5, lift: 0.8, c: C.moss, tc: C.dark, gc: C.cream, raft: 1 }); b.sign(0, 4.1, 7.6, 3, 1, 13, { big: true }); for (const x of [-7, 7]) b.lantern(x, 4, 7.2, 1.4); } };

  /** Run a design in short steps: its list of parts is written down first, then built part by part with pauses between. */
  const BP = K.Builder.prototype, LIVE = { push: 1, pop: 1, tp: 1 };
  H.construct = async function (def, lod, v) {
    const b = new K.Builder(lod), plan = new K.Builder(lod), todo = [];
    for (const n of Object.keys(BP)) plan[n] = n === "tp" ? BP.tp : function (...a) { todo.push([n, a]); return LIVE[n] ? BP[n].apply(this, a) : this; };
    def.build(plan, v); for (const [n, a] of todo) { b[n](...a); await K.breathe(); } if (plan.smoke) b.smoke = plan.smoke; return b;
  };
  /** Build the geometry set of one design: three levels of detail, occlusion baked into the first two. */
  H.make = async function (def, v) {
    const out = { lods: [], tris: [] };
    for (let lod = 0; lod < 3; lod++) { const b = await H.construct(def, lod, v); await K.breathe(); await K.bakeAO(b, lod === 0 ? 84 : 56); await K.breathe(); if (lod === 0) { out.ridges = b.nodes; out.smoke = b.smoke; } out.lods.push(K.geometry(b, K.S)); out.tris.push(b.ix.length / 3); await K.breathe(); }
    const bb = out.lods[0].boundingBox; out.top = bb.max.y; out.r = Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z); return out;
  };
})(window.RJ);

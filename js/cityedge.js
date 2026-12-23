/* Jet City — the districts around the real map of a city.
 * The OpenStreetMap core (js/osmcity.js) covers a few square kilometres; around it the game lays out the rest of the town on
 * a street grid turned to the coast: more city blocks, apartment quarters, streets of houses with gardens, new towns,
 * second centres, works and warehouses, parks. Nothing is drawn here: every 500 m tile is written in the same form as a tile
 * of the real map, when it is first needed, so facades, streets, trees, lamps, parked cars, traffic, people, streaming by
 * distance and collisions are the ones the real map has.
 *
 *   const E = RJ.cityEdge(id, o); yield* E.plan(); E.lot(…) / E.area(…); RJ.osm.city(id, data, { …, extra: E })
 *   o: { c(s, p) → [x, z], OZ, g, street, aveEvery, coreR, MR, M, coast, kindAt(s, p, d) → { kind, q, D } | null,
 *        ground(x, z), free(s, p, x, z, rad) → may something stand here, open(s, p, x, z) → may a street run here } */
(function (RJ) {
  "use strict";
  const lerp = (a, b, t) => a + (b - a) * t, TAU = Math.PI * 2;
  /** Pitch of the outer streets, in core blocks. */
  const PITCH = { tokyo: 1.5, rio: 1.5, hk: 2, dubai: 1, chicago: 1, tampa: 1 };
  /** Harbour, bays, lake and rivers the street maps leave out (they only hold what is drawn as an area), traced from the empty
   *  ground between the quays: rings [east, north, …] in metres round the map's origin. They run out into the game's sea. */
  const SEA = {
    hk: [[-1133,2441,-58,2441,-58,2386,-68,2376,-98,2376,-113,2341,-143,2341,-193,2276,-423,2276,-438,2261,-438,2201,-453,2191,-488,2121,-483,1836,-458,1796,-388,1736,-138,1736,-93,1746,-68,1791,2,1861,87,1906,82,2116,117,2121,132,2136,242,2136,262,2121,297,2116,457,2111,462,1976,482,1981,482,2056,502,2096,502,2141,542,2161,622,2151,627,2076,587,2071,582,2096,562,2101,557,2056,567,2046,662,2046,702,2056,747,2086,777,2086,787,2051,802,2041,797,2001,667,2001,642,1996,637,1976,812,1976,822,1886,802,1821,622,1781,612,1751,637,1741,782,1776,857,1776,867,1761,862,1716,667,1676,657,1646,672,1626,687,1626,852,1656,862,1591,907,1571,927,1451,897,1431,892,1391,617,1336,587,1326,577,1301,592,1251,617,1241,902,1301,947,1301,957,1291,957,1251,907,1186,902,1161,912,1146,957,1141,967,1091,987,1091,1027,1141,1057,1141,1067,1101,1087,1086,1217,1096,1257,1116,1352,1121,1427,1121,1437,1111,1472,1111,1487,1091,1607,1101,1627,1146,1627,1181,1692,1191,1702,1216,1742,1241,1777,1301,1777,1346,1792,1371,1817,1381,1897,1471,2207,1751,2257,1756,2267,1766,2267,1801,2292,1821,2307,1861,2357,1861,2372,1831,2417,1826,2417,1671,2357,1626,2377,1576,2392,1566,2482,1611,2492,1626,2492,1821,2547,1821,2582,1736,2602,1731,3052,1936,3087,1936,3112,1891,3137,1886,3162,1906,3152,1931,3157,1981,3197,1981,3197,1716,3197,711,3132,656,3037,541,2992,541,2947,576,2917,556,2927,531,3057,446,3057,421,3087,396,3097,351,3117,346,3142,306,3177,291,3177,241,3167,231,3002,181,2932,181,2897,151,2817,136,2757,111,2717,111,2662,66,2657,41,2632,26,2597,-19,2522,-59,2482,-54,2492,141,2517,166,2507,196,2472,196,2457,176,2422,176,2412,191,2382,196,2362,176,2362,146,2347,116,2287,121,2272,151,2232,156,2062,16,2012,16,1987,41,1807,21,1797,81,1772,96,1747,81,1742,11,1612,1,1597,21,1597,116,1612,166,1562,181,1542,201,1422,221,1377,211,1332,176,1322,101,1297,86,1262,16,1222,-19,1137,-29,1112,-14,987,-9,947,1,892,36,762,46,637,71,612,91,447,156,397,201,397,236,437,251,447,281,437,291,377,291,377,316,422,341,417,366,342,371,357,446,327,466,307,461,287,416,262,416,257,456,267,486,237,506,217,501,197,451,167,451,162,491,172,526,162,536,122,536,107,491,72,481,67,521,77,556,67,566,27,566,12,516,-23,511,-23,586,-33,596,-63,601,-83,541,-118,536,-118,611,-128,621,-158,626,-173,606,-178,571,-213,561,-213,631,-223,646,-253,651,-268,631,-273,596,-308,591,-308,656,-333,671,-443,561,-453,501,-508,501,-533,526,-608,541,-643,566,-643,591,-613,601,-603,641,-643,656,-668,681,-713,676,-773,696,-793,691,-803,661,-793,636,-678,601,-678,571,-688,561,-728,561,-773,586,-833,601,-933,726,-1133,771],[3188,700,3188,1850,4300,1700,4300,300,3600,300],[-1128,770,-1900,900,-2500,1300,-2500,1900,-1900,2600,-1130,2900,-560,2900,-560,2440,-1128,2440]],
    rio: [[1150,2051,1745,2051,1745,26,1720,26,1685,6,1455,-199,1435,-284,1285,-414,1285,-434,1310,-464,1310,-499,1285,-519,1250,-519,1235,-504,1230,-439,1215,-409,1155,-374,1125,-384,1100,-464,1060,-464,995,-429,990,-374,590,-194,445,-124,425,-89,405,-79,340,-79,320,-99,250,-99,160,-44,130,-44,85,11,50,106,55,271,95,381,145,456,230,541,290,581,340,581,365,556,390,551,410,521,450,521,535,476,600,426,655,406,765,401,825,416,885,476,925,491,980,531,1140,676,1200,746,1220,791,1255,826,1370,991,1400,1086,1395,1216,1370,1276,1310,1341,1300,1376,1185,1386,1115,1431,1105,1816,1135,2021],[1695,-1694,1745,-1694,1745,-3009,-480,-3009,-480,-2964,-455,-2934,-425,-2929,-410,-2904,-410,-2874,-370,-2849,-365,-2809,-320,-2754,-280,-2739,-260,-2694,-225,-2679,-200,-2634,-170,-2629,-140,-2579,-110,-2574,-90,-2559,-80,-2529,-35,-2514,-15,-2469,45,-2429,85,-2424,100,-2414,110,-2384,150,-2379,185,-2329,240,-2294,290,-2284,300,-2259,330,-2234,415,-2209,435,-2174,490,-2159,505,-2134,540,-2109,615,-2089,630,-2069,665,-2069,685,-2029,715,-2014,770,-2009,805,-1969,855,-1944,910,-1944,960,-2034,985,-2044,1225,-1919,1500,-1754,1625,-1704],[1735,-60,1735,1900,2000,1650,2300,1150,2500,500,2480,0,2200,-250,1900,-180],[1738,-1715,3400,-1900,3400,-5000,1300,-5000,1020,-4103,1738,-4103]],
    chicago: [[1936,536,1986,536,1986,-1214,1956,-1214,1941,-1179,1891,-1144,1801,-1139,1751,-1159,1711,-1159,1691,-1139,1641,-1094,1646,-304,1631,-109,1631,101,1621,111,1621,166,1671,196,1681,216,1681,266,1666,286,1621,296,1621,331,1631,351,1676,386,1781,391,1856,421,1896,451],[1719,1019,1477,1029,1196,1069,1001,1099,916,1063,761,956,561,929,152,929,11,901,-87,842,-158,825,-172,885,-113,898,-11,959,148,991,559,991,739,1014,884,1117,999,1161,1204,1131,1483,1091,1721,1081],[-193,844,-213,932,-299,1189,-394,1353,-506,1482,-654,1680,-778,1777,-742,1823,-612,1720,-460,1518,-346,1387,-245,1211,-157,948,-137,856],[-123,793,-147,697,-172,360,-154,-56,-65,-351,44,-653,104,-996,128,-1212,72,-1218,48,-1004,-10,-667,-119,-369,-210,-64,-228,360,-203,703,-177,807],[1950,-1210,1950,520,1990,1100,1990,2700,2700,2700,3300,1500,4700,1000,4700,-1700,2600,-2500,1700,-2400,1500,-1900,1572,-1205]],
    tampa: [[-1239,1250,-1204,1245,-1199,1190,-1159,1155,-1089,1145,-1044,1110,-749,1080,-734,1045,-669,1045,-659,1020,-639,1005,-649,805,-764,260,-759,230,-749,230,-729,200,-729,145,-764,120,-769,95,-749,55,-724,45,-724,0,-679,-65,-674,-105,-579,-185,-489,-280,-469,-285,-359,-415,-314,-435,-274,-495,-244,-505,-239,-540,-209,-565,-169,-640,-124,-640,-114,-650,-94,-700,-94,-785,-134,-795,-139,-870,-99,-970,-74,-990,-69,-1020,101,-1090,131,-1120,201,-1125,221,-1145,261,-1150,506,-1060,561,-1055,586,-1035,731,-1000,781,-965,881,-955,911,-925,946,-910,1006,-905,1006,-1195,981,-1185,966,-1130,951,-1115,906,-1125,896,-1135,896,-1170,886,-1180,856,-1180,846,-1130,826,-1125,811,-1095,731,-1095,531,-1155,516,-1170,426,-1200,381,-1205,321,-1230,266,-1230,226,-1265,196,-1330,176,-1345,166,-1380,176,-1435,221,-1450,276,-1450,276,-1480,236,-1490,216,-1515,256,-1595,256,-1620,41,-1620,41,-1595,51,-1530,16,-1460,-9,-1435,-59,-1305,-104,-1285,-159,-1280,-194,-1260,-209,-1275,-244,-1275,-294,-1295,-349,-1360,-359,-1400,-399,-1405,-414,-1420,-414,-1435,-394,-1455,-319,-1505,-334,-1620,-874,-1620,-874,-1600,-759,-1500,-604,-1430,-599,-1415,-529,-1380,-454,-1380,-404,-1310,-229,-1140,-229,-1110,-204,-1085,-169,-990,-184,-970,-204,-820,-229,-750,-239,-670,-274,-595,-344,-550,-369,-510,-404,-495,-409,-445,-439,-425,-519,-330,-569,-325,-594,-305,-619,-255,-649,-225,-709,-230,-724,-210,-724,-170,-734,-155,-809,-145,-804,-80,-814,-30,-844,-10,-844,25,-859,40,-859,135,-839,150,-849,345,-804,370,-794,415,-799,455,-819,470,-819,500,-789,535,-789,585,-779,605,-789,675,-824,695,-869,695,-929,660,-1084,665,-1079,695,-984,700,-964,710,-944,730,-919,790,-869,790,-854,745,-769,745,-759,755,-759,805,-779,960,-789,970,-849,965,-864,995,-984,995,-994,1005,-1039,1005,-1054,970,-1099,970,-1124,1035,-1209,1055,-1224,1075,-1259,1085,-1259,1240],[-880,-1612,1000,-1612,1700,-2200,2000,-3500,1700,-6300,-1200,-6300,-2000,-4500,-1700,-2600,-1100,-2000]]
  };
  const WALK = (id) => RJ.streets.CITY[id].walk;
  /** The traced water of a city as rings with their bounds; is a point (or a point within m metres) on it? */
  const RINGS = {}, rings = (id) => RINGS[id] || (RINGS[id] = (SEA[id] || []).map((P) => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < P.length; i += 2) { x0 = Math.min(x0, P[i]); x1 = Math.max(x1, P[i]); y0 = Math.min(y0, P[i + 1]); y1 = Math.max(y1, P[i + 1]); } return { P, x0, x1, y0, y1 }; }));
  const wetAt = (id, OZ, x, z, m) => { const L = rings(id); if (!L.length) return false; const O = RJ.osm.geo, [e, n] = OZ.pl.toLocal(x, z); m = m || 0; for (const r of L) { if (e < r.x0 - m || e > r.x1 + m || n < r.y0 - m || n > r.y1 + m) continue; if (O.inPoly(r.P, e, n)) return true; if (m) for (let k = 0; k < 4; k++) if (O.inPoly(r.P, e + (k & 1 ? m : -m), n + (k & 2 ? m : -m))) return true; } return false; };
  RJ.cityEdge = function (id, o) {
    const O = RJ.osm.geo, H = O.hash, { c, OZ, g } = o, M = o.M || {}, TILE = 500, k = PITCH[id] || 1.5, G = g * k, sub = k === 1.5 ? g / 2 : g, ck = id.charCodeAt(0) * 31 + id.charCodeAt(1);
    // the inner square keeps the blocks of the old centre; its edge is a street of both grids
    const step = k === 1.5 ? 3 : k, NC = Math.max(1, Math.round(o.coreR / g / step)) * step, Q = NC * g, NO = Math.ceil(o.MR / G), core = new Uint8Array(4 * NC * NC), outer = new Uint8Array(4 * NO * NO);
    const E = { id, tiles: new Map(), G, Q, count: 0 }, ci = (i, j) => (i + NC) * 2 * NC + j + NC, oi = (i, j) => (i + NO) * 2 * NO + j + NO;
    const KINDS = ["", "suburb", "residential", "cbd", "newtown", "industrial", "park", "lots", "open"], [w0, w1] = WALK(id);
    const h2 = (i, j, n) => H(i * 3.7 + n * 17.3 + ck, j * 5.1 - n * 7.7);
    /* ---------- streets: how wide a line of the grid is, and how far the blocks keep from it ---------- */
    const line = (v, inner) => {
      if (Math.abs(Math.abs(v) - Q) < 1) return { cls: 3, w: 13, off: 6.5 + w0 + 0.6 };
      if (!inner) { const n = Math.round(v / G); return n % 4 === 0 ? { cls: 3, w: 13, off: 6.5 + w0 + 0.6 } : n % 2 === 0 ? { cls: 4, w: 9.6, off: 4.8 + w1 + 0.5 } : { cls: 5, w: 7.6, off: 3.8 + w1 + 0.5 }; }
      const ave = Math.round(v / g) % (o.aveEvery || 4) === 0, half = o.street / 2; if (ave && half - w0 > 4.4) return { cls: 3, w: Math.min(16, (half - w0 - 0.2) * 2), off: half };
      return { cls: ave ? 4 : 5, w: Math.min(ave ? 10 : 8.4, (half - w1 - 0.2) * 2), off: half };
    };
    const inner = (s, p) => Math.abs(s) < Q && Math.abs(p) < Q;
    const state = (s, p) => inner(s, p) ? core[ci(Math.floor(s / g), Math.floor(p / g))] : Math.abs(s) < NO * G && Math.abs(p) < NO * G ? outer[oi(Math.floor(s / G), Math.floor(p / G))] : 0;
    const keyOf = (x, z) => { const [e, n] = OZ.pl.toLocal(x, z); return Math.floor(e / TILE) + "," + Math.floor(n / TILE); };
    const tile = (x, z) => { const key = keyOf(x, z); let T = E.tiles.get(key); if (!T) E.tiles.set(key, (T = { cells: [], lots: [], A: [], R: [], h: 0 })); return T; };
    /** Is a point on the ground of the real map (or within m metres of it)? */
    const inBox = (x, z, m) => { const [e, n] = OZ.pl.toLocal(x, z), b = OZ.box; return e > b[0] - m && e < b[2] + m && n > b[1] - m && n < b[3] + m; };
    const RING = rings(id), wet = (E.wet = (x, z, m) => wetAt(id, OZ, x, z, m));
    /** The water of one map tile, in pieces small enough to follow the ground where it falls away to the sea. */
    function sea(ti, tj, T) {
      const x0 = ti * TILE, y0 = tj * TILE; for (const r of RING) { if (r.x1 < x0 || r.x0 > x0 + TILE || r.y1 < y0 || r.y0 > y0 + TILE) continue;
        let lo = 1e9, hi = -1e9; for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const [x, z] = OZ.pl.toWorld(x0 + a * TILE / 4, y0 + b * TILE / 4), y = o.ground(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); } if (hi < 0) continue;
        const m = hi - lo > 1 ? 5 : 1, d = TILE / m; for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) { const R = O.clip(r.P, [x0 + a * d, y0 + b * d, x0 + (a + 1) * d, y0 + (b + 1) * d]); if (R.length < 6 || Math.abs(O.area2(R)) < 20) continue; const P = new Array(R.length); for (let k = 0; k < R.length; k += 2) { const q = OZ.pl.toWorld(R[k], R[k + 1]); P[k] = q[0]; P[k + 1] = q[1]; } T.A.push({ P, ty: 3 }); } }
    }
    E.inBox = inBox; E.paved = (x, z) => { if (wet(x, z)) return true; const q = o.toSP(x, z); if (state(q[0], q[1])) return true; for (let k = 0; k < 4; k++) if (state(q[0] + (k & 1 ? 14 : -14), q[1] + (k & 2 ? 14 : -14))) return true; return false; };

    /* ---------- the plan: what each block is ---------- */
    E.plan = function* () {
      let n = 0;
      for (let i = -NC; i < NC; i++) for (let j = -NC; j < NC; j++) { // blocks of the centre without a plot of their own
        if (core[ci(i, j)]) continue; if ((++n & 3) === 0) yield; // (a dozen terrain heights for each)
        const s = (i + 0.5) * g, p = (j + 0.5) * g, [x, z] = c(s, p); if (inBox(x, z, 0) || wet(x, z, g * 0.35) || !o.free(s, p, x, z, 0)) continue;
        const d = Math.hypot(s, p), K = o.canyon && Math.abs(s - o.canyon.s) < o.canyon.w / 2 ? 6 : d < o.coreR * 0.75 ? 2 : h2(i, j, 1) < 0.06 ? 6 : h2(i, j, 1) < 0.5 ? 2 : o.kindAt(s, p, d) ? 1 : 0;
        if (K) add(true, i, j, K, s, p, x, z, 1, null);
      }
      for (let i = -NO; i < NO; i++) for (let j = -NO; j < NO; j++) {
        const s = (i + 0.5) * G, p = (j + 0.5) * G, d = Math.hypot(s, p); if (d > o.MR || inner(s, p) || outer[oi(i, j)]) continue; if ((++n & 3) === 0) yield;
        const K = o.kindAt(s, p, d); if (!K) continue; const [x, z] = c(s, p); if (inBox(x, z, 0) || wet(x, z, G * 0.35) || !o.free(s, p, x, z, 0)) continue;
        add(false, i, j, KINDS.indexOf(K.kind), s, p, x, z, K.q, K.D);
      }
      yield* rim();
      for (const r of RING) for (let a = Math.floor(r.x0 / TILE); a <= Math.floor(r.x1 / TILE); a++) for (let b = Math.floor(r.y0 / TILE); b <= Math.floor(r.y1 / TILE); b++) if (O.clip(r.P, [a * TILE, b * TILE, (a + 1) * TILE, (b + 1) * TILE]).length > 5) tile(...OZ.pl.toWorld((a + 0.5) * TILE, (b + 0.5) * TILE));
    };
    function add(inr, i, j, K, s, p, x, z, q, D) {
      (inr ? core : outer)[inr ? ci(i, j) : oi(i, j)] = K; const T = tile(x, z), cell = [inr ? 1 : 0, i, j, K, q, D]; T.cells.push(cell); E.count++;
      T.h = Math.max(T.h, K === 3 ? cbdH(cell) : K === 4 ? newH(cell) : K === 2 ? resH(cell, s, p) * 1.15 : K === 5 ? 40 : K === 6 ? 0 : 10);
    }
    /** One plot of the centre with its own size and height (metres along the coast's normal and along the coast). */
    E.lot = function (s, p, w, d, h, form, u) {
      const [x, z] = c(s, p); if (inBox(x, z, 12 + Math.max(w, d) / 2) || wet(x, z, Math.max(w, d) / 2)) return false; const T = tile(x, z), i = Math.floor(s / g), j = Math.floor(p / g);
      if (inner(s, p) && !core[ci(i, j)]) { core[ci(i, j)] = 7; const [cx, cz] = c((i + 0.5) * g, (j + 0.5) * g); tile(cx, cz).cells.push([1, i, j, 7, 1, null]); E.count++; }
      if (!inner(s, p) && Math.max(Math.abs(s), Math.abs(p)) < NO * G) outer[oi(Math.floor(s / G), Math.floor(p / G))] = 7;
      T.lots.push([s, p, w, d, h, form || 0, u]); T.h = Math.max(T.h, h); return true;
    };
    /** A block of the centre given to a park (1), a square (4) or a sports ground (5). */
    E.area = function (s, p, ty) { const i = Math.floor(s / g), j = Math.floor(p / g), [x, z] = c(s, p); if (!inner(s, p) || inBox(x, z, 10)) return false; core[ci(i, j)] = 8; tile(x, z).cells.push([1, i, j, 8, ty, null]); E.count++; return true; };

    /** The street around the edge of the real map, where the two street plans meet. */
    function* rim() {
      const b = OZ.box, m = 8, P = [[b[0] - m, b[1] - m], [b[2] + m, b[1] - m], [b[2] + m, b[3] + m], [b[0] - m, b[3] + m]];
      for (let k = 0; k < 4; k++) {
        const A = P[k], B = P[(k + 1) & 3], L = Math.hypot(B[0] - A[0], B[1] - A[1]), n = Math.round(L / 90), ox = (B[1] - A[1]) / L * 45, on = -(B[0] - A[0]) / L * 45;
        for (let q = 0; q < n; q++) { yield; const e0 = lerp(A[0], B[0], q / n), n0 = lerp(A[1], B[1], q / n), e1 = lerp(A[0], B[0], (q + 1) / n), n1 = lerp(A[1], B[1], (q + 1) / n), [mx, mz] = OZ.pl.toWorld((e0 + e1) / 2 + ox, (n0 + n1) / 2 + on), sp = o.toSP(mx, mz); if (!state(sp[0], sp[1])) continue; const a = OZ.pl.toWorld(e0, n0), z = OZ.pl.toWorld(e1, n1); if (runs(a, z)) tile((a[0] + z[0]) / 2, (a[1] + z[1]) / 2).R.push({ P: [a[0], a[1], z[0], z[1]], cls: 3, w: 12 }); }
      }
    }
    /** May a street run from a to b? Dry, not too steep, off the landmarks. */
    function runs(a, b) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 6) return false; let y0 = 0;
      for (let k = 0; k <= 2; k++) { const x = lerp(a[0], b[0], k / 2), z = lerp(a[1], b[1], k / 2), y = o.ground(x, z); if (y < 1 || k && Math.abs(y - y0) > L * 0.13) return false; y0 = y; const [s, p] = o.toSP(x, z); if (wet(x, z, 6) || !o.open(s, p, x, z)) return false; } return true;
    }
    function street(T, s0, p0, s1, p1, ln) {
      let a = c(s0, p0), b = c(s1, p1); const ia = inBox(a[0], a[1], 8), ib = inBox(b[0], b[1], 8); if (ia && ib) return;
      if (ia || ib) { let u = ia ? b : a, v = ia ? a : b; for (let k = 0; k < 10; k++) { const m = [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2]; if (inBox(m[0], m[1], 8)) v = m; else u = m; } if (ia) a = u; else b = u; }
      if (runs(a, b)) T.R.push({ P: [a[0], a[1], b[0], b[1]], cls: ln.cls, w: ln.w });
    }
    /** The four sides of a block; a side between two blocks belongs to one of them. */
    function sides(T, cell) {
      const [inr, i, j] = cell, q = inr ? g : G, N = inr ? core : outer, ix = inr ? ci : oi, lim = inr ? NC : NO, has = (a, b) => a >= -lim && a < lim && b >= -lim && b < lim && N[ix(a, b)] > 0;
      for (let k = 0; k < 4; k++) {
        const alongP = k < 2, hi = k & 1, v = (alongP ? i + hi : j + hi) * q, t0 = (alongP ? j : i) * q, t1 = t0 + q, mid = (t0 + t1) / 2, ln = line(v, inr);
        if (Math.abs(Math.abs(v) - Q) < 1 && Math.abs(mid) < Q) { // the edge of the centre: short pieces, so that the streets of both sides meet it in a corner
          for (let t = t0; t < t1 - 1; t += sub) { const m = t + sub / 2, out = v + Math.sign(v) * 5; if (inr && (alongP ? state(out, m) : state(m, out))) continue; if (alongP) street(T, v, t, v, t + sub, ln); else street(T, t, v, t + sub, v, ln); } continue; }
        const ni = alongP ? i + (hi ? 1 : -1) : i, nj = alongP ? j : j + (hi ? 1 : -1); if (!hi && has(ni, nj)) continue;
        if (alongP) street(T, v, t0, v, t1, ln); else street(T, t0, v, t1, v, ln);
      }
    }

    /* ---------- what stands in a block ---------- */
    const resR = M.res || [12, 40];
    function resH(cell, s, p) { const [inr, i, j] = cell, d = Math.hypot(s, p); return lerp(resR[0], resR[1], Math.pow(h2(i, j, 20 + inr), 1.4)) * lerp(1, 0.7, RJ.smooth(o.coreR * 1.5, o.MR, d)); }
    function cbdH(cell) { const D = cell[5], r = h2(cell[1], cell[2], 21); return Math.max(40, lerp(D.h[1], D.h[0], cell[4]) * lerp(0.45, 1.05, Math.pow(r, 0.6))); }
    function newH(cell) { return lerp(id === "hk" ? 75 : 110, id === "hk" ? 215 : 190, Math.pow(h2(cell[1], cell[2], 22), id === "hk" ? 1.3 : 1)) * lerp(1, 0.7, cell[4]); }
    /** Rings in block coordinates (centre, half sizes) by shape. */
    const SHAPE = [
      (w, d) => [-w, -d, w, -d, w, d, -w, d],
      (w, d, r) => { const a = w * (0.1 + r * 0.3), b = d * (0.05 + r * 0.25); return [-w, -d, w, -d, w, b, a, b, a, d, -w, d]; }, // L
      (w, d) => { const a = w * 0.7, b = d * 0.7; return [-a, -d, a, -d, w, -b, w, b, a, d, -a, d, -w, b, -w, -b]; }, // cut corners
      (w, d) => { const P = []; for (let k = 0; k < 16; k++) P.push(Math.cos(k / 16 * TAU) * w, Math.sin(k / 16 * TAU) * d); return P; }, // round
      (w, d) => { const a = w * 0.42, b = d * 0.42; return [-a, -d, a, -d, a, -b, w, -b, w, b, a, b, a, d, -a, d, -a, b, -w, b, -w, -b, -a, -b]; }, // cross
      (w, d) => { const a = w * 0.45, b = -d * 0.3; return [-w, -d, w, -d, w, d, a, d, a, b, -a, b, -a, d, -w, d]; }, // U round a court
      (w, d) => [-w, -d, w, -d * 0.2, w * 0.1, d], // three corners
      (w, d) => { const a = w * 0.25; return [-w, -d, w, -d, w, -d * 0.35, a, -d * 0.35, a, d * 0.35, w, d * 0.35, w, d, -w, d, -w, d * 0.35, -a, d * 0.35, -a, -d * 0.35, -w, -d * 0.35]; } // H
    ];
    /** Everything of one tile, a few buildings at a time. done(b) checks the ground, chooses the facade and keeps the building. */
    E.fill = function* (key, T, done) {
      const t = E.tiles.get(key); if (!t) return; let n = 0, sd = 0; const [ti, tj] = key.split(",").map(Number);
      const put = (s, p, w, d, h, u) => {
        u = u || {}; const [cx, cz] = c(s, p), rad = Math.max(w, d) / 2; if (inBox(cx, cz, 14 + rad) || wet(cx, cz, rad + 5) || !o.free(s, p, cx, cz, rad)) return null;
        const R = SHAPE[u.form || 0](w / 2, d / 2, u.r || 0), P = new Array(R.length); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
        for (let k = 0; k < R.length; k += 2) { const [x, z] = c(s + R[k] * (u.fs || 1), p + R[k + 1] * (u.fp || 1)); P[k] = x; P[k + 1] = z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
        const b = { P, cx, cz, x0, x1, z0, z1, h, mh: u.mh || 0, roof: u.roof || 0, mat: 0, kind: u.kind || 0, part: !!u.part, est: true, lv: 0, rh: u.rh || 0, col: u.col || null, rcol: u.rcol || null, area: Math.abs(O.area2(P)), seed: Math.floor(H(ti * 911 + ++sd, tj * 1741 + 5) * 9973), fs: u.style, edge: true };
        return done(b) ? b : null;
      };
      const plot = (a0, a1, b0, b1, ty, m, dir, lots) => { const P = []; for (const [s, p] of [[a0, b0], [a1, b0], [a1, b1], [a0, b1]]) { const [x, z] = c(s, p); if (inBox(x, z, m == null ? 6 : m) || wet(x, z, 4) || o.ground(x, z) < 0.9) return false; P.push(x, z); } T.A.push({ P, ty, dir, m: lots }); return true; };
      const DS = [c(1, 0)[0] - c(0, 0)[0], c(1, 0)[1] - c(0, 0)[1]], DP = [c(0, 1)[0] - c(0, 0)[0], c(0, 1)[1] - c(0, 0)[1]];
      sea(ti, tj, T); for (const r of t.R) T.R.push(r);
      for (const L of t.lots) { if ((++n & 7) === 0) yield; if (L[6]) { put(L[0], L[1], L[2], L[3], L[4], L[6]); continue; } const [s, p, w, d, h, form] = L, r = H(s * 1.3 + ck, p * 1.7), f = form || (h > 70 ? (r < 0.12 ? 2 : r < 0.2 ? 3 : r < 0.27 ? 4 : r < 0.33 ? 7 : 0) : w > 24 ? (r < 0.22 ? 1 : r < 0.34 ? 5 : r < 0.42 ? 7 : 0) : 0);
        if (h > 55 && w > 26 && r > 0.42 && r < 0.72 && !form) { const ph = 11 + r * 9; put(s, p, w, d, ph); put(s + (r - 0.57) * w * 0.5, p + (r - 0.5) * d * 0.4, w * 0.62, d * 0.62, h, { mh: ph, form: r > 0.65 ? 2 : 0 }); } else put(s, p, w, d, h, { form: f, r }); }
      for (const cell of t.cells) {
        yield; const [inr, i, j, K, q] = cell, q2 = inr ? g : G, s0 = i * q2, p0 = j * q2, L = [line(s0, inr), line(s0 + q2, inr), line(p0, inr), line(p0 + q2, inr)], a0 = s0 + L[0].off, a1 = s0 + q2 - L[1].off, b0 = p0 + L[2].off, b1 = p0 + q2 - L[3].off, cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, r = (k) => h2(i, j, k + 30 + inr * 50);
        sides(T, cell); yield;
        if (K === 1) yield* houses(a0, a1, b0, b1, r); else if (K === 2) yield* flats(cell, a0, a1, b0, b1, r, resH(cell, cs, cp)); else if (K === 3) centre(cell, a0, a1, b0, b1, r); else if (K === 4) newtown(cell, a0, a1, b0, b1, r); else if (K === 5) works(a0, a1, b0, b1, r);
        else if (K === 6) plot(a0, a1, b0, b1, r(1) < 0.12 && !inr ? 5 : 1); else if (K === 8) plot(a0, a1, b0, b1, q);
      }
      /** Two rows of houses back to back, gardens in front and between them. */
      function* houses(a0, a1, b0, b1, r) {
        const roll = r(1), turn = r(2) < 0.5, U0 = turn ? b0 : a0, U1 = turn ? b1 : a1, T0 = turn ? a0 : b0, T1 = turn ? a1 : b1, hw = M.house || [9, 12], hh = M.houseH || [6, 9], at = (u, v) => turn ? [v, u] : [u, v];
        if (roll < 0.035) { plot(a0, a1, b0, b1, 5); return; } if (roll < 0.075) { plot(a0, a1, b0, b1, 1); return; }
        if (roll < 0.11) { // a school or a hall with its yard
          put(lerp(a0, a1, 0.3), (b0 + b1) / 2, (a1 - a0) * 0.36, (b1 - b0) * 0.8, 9 + r(3) * 5, { form: r(4) < 0.5 ? 1 : 5, r: r(5) }); plot(lerp(a0, a1, 0.56), a1, b0, b1, r(6) < 0.6 ? 5 : 4); return; }
        const lot = hw[1] + (M.gap || 4.5), m = Math.max(1, Math.floor((T1 - T0) / lot)), deep = U1 - U0; plot(a0, a1, b0, b1, 8, null, turn ? DP : DS, m);
        for (let sd2 = -1; sd2 <= 1; sd2 += 2) for (let q = 0; q < m; q++) {
          if ((++n & 3) === 0) yield; const z = (k) => r(100 + q * 13 + k + (sd2 > 0 ? 400 : 0)); if (z(0) < 0.05) continue;
          const w = lerp(hw[0], hw[1], z(1)), d = Math.min(deep * 0.36, w * lerp(0.85, 1.3, z(2))), front = lerp(2, 6, z(3)) * (M.yard || 1), h = lerp(hh[0], hh[1], z(4)), u = sd2 > 0 ? U1 - front - d / 2 : U0 + front + d / 2, v = lerp(T0, T1, (q + 0.5) / m) + (z(5) - 0.5) * 2, [s, p] = at(u, v), col = M.roofs ? M.roofs[Math.floor(z(6) * M.roofs.length)] : null;
          const shape = z(7) < 0.25 && w > 9 ? 1 : 0, b = put(s, p, turn ? w : d, turn ? d : w, h, { roof: M.flat || shape ? 0 : z(8) < 0.55 ? 1 : 2, rcol: col, kind: 1, form: shape, r: z(9) }); if (!b) continue;
          if (z(10) < 0.34) { const [gs, gp] = at(u + sd2 * (d / 2 - 2.6), v + (w / 2 + 1.75) * (z(11) < 0.5 ? 1 : -1)); put(gs, gp, turn ? 3.4 : 5.4, turn ? 5.4 : 3.4, 2.9, { kind: 1 }); } // garage
          if (M.pool && z(12) < M.pool) { const [ps, pp] = at(u - sd2 * (d / 2 + 5), v); plot(ps - (turn ? 3.6 : 1.9), ps + (turn ? 3.6 : 1.9), pp - (turn ? 1.9 : 3.6), pp + (turn ? 1.9 : 3.6), 9); }
        }
      }
      /** Apartment blocks: round a court, in rows on a lawn, as towers in a park, or shops with a square. */
      function* flats(cell, a0, a1, b0, b1, r, h) {
        const A = a1 - a0, B = b1 - b0, roll = r(1), cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, low = Math.min(h, 26), dp = Math.min(14, A * 0.3, B * 0.3);
        if (roll < 0.52) { // street walls of houses side by side round a garden
          plot(a0 + dp, a1 - dp, b0 + dp, b1 - dp, 8);
          for (let sd2 = 0; sd2 < 2; sd2++) { const m = Math.max(2, Math.round(B / lerp(13, 21, r(4 + sd2)))); for (let q = 0; q < m; q++) { if ((++n & 3) === 0) yield; const z = r(200 + q * 7 + sd2 * 90); if (z < 0.05) continue; const w = B / m, hh = Math.max(9, Math.round(low * lerp(0.62, 1.12, r(300 + q * 7 + sd2 * 90)) / 3.1) * 3.1); put(sd2 ? a1 - dp / 2 : a0 + dp / 2, b0 + (q + 0.5) * w, dp, w - 0.05, hh); } }
          for (let sd2 = 0; sd2 < 2; sd2++) { const S0 = a0 + dp + 3, S1 = a1 - dp - 3, m = Math.max(1, Math.round((S1 - S0) / 19)); if (S1 - S0 < 12) continue; for (let q = 0; q < m; q++) { const z = r(400 + q * 7 + sd2 * 90); if (z < 0.22) continue; const w = (S1 - S0) / m, hh = Math.max(9, Math.round(low * lerp(0.6, 1.1, r(500 + q * 7 + sd2 * 90)) / 3.1) * 3.1); put(S0 + (q + 0.5) * w, sd2 ? b1 - dp / 2 : b0 + dp / 2, w - 0.05, dp, hh); } }
        } else if (roll < 0.74) { plot(a0, a1, b0, b1, 1); const m = A > 62 ? 3 : 2; for (let q = 0; q < m; q++) put(lerp(a0, a1, (q + 0.5) / m), cp, 12.5, B * lerp(0.72, 0.94, r(5 + q)), h * lerp(0.85, 1.05, r(9 + q)), { form: 0 }); }
        else if (roll < 0.9) { plot(a0, a1, b0, b1, 1); const m = r(5) < 0.5 ? 2 : 3, f = [0, 2, 4, 7][Math.floor(r(6) * 4)], w = Math.min(24, A * 0.36); for (let q = 0; q < m; q++) put(cs + (q === 2 ? 0 : q ? 1 : -1) * A * 0.27, cp + (q === 2 ? 0.3 : q ? -0.24 : -0.2) * B, w, w, h * lerp(1, 1.15, r(7 + q)), { form: f }); }
        else { plot(lerp(a0, a1, 0.62), a1, b0, b1, 4); put(lerp(a0, a1, 0.31), cp, A * 0.6, B * 0.94, 9 + r(5) * 5, { form: r(6) < 0.4 ? 1 : 0, r: r(7) }); if (h > 24) put(lerp(a0, a1, 0.28), cp + (r(8) - 0.5) * B * 0.4, A * 0.36, B * 0.34, h, { mh: 8 }); }
      }
      function centre(cell, a0, a1, b0, b1, r) {
        const A = a1 - a0, B = b1 - b0, h = cbdH(cell), cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, ph = 11 + r(1) * 10; if (r(9) < 0.08) { plot(a0, a1, b0, b1, r(8) < 0.5 ? 4 : 1); return; }
        put(cs, cp, A * 0.98, B * 0.98, ph, { form: r(2) < 0.3 ? 1 : 0, r: r(3) }); const two = r(4) < 0.42 && A > 60;
        for (let q = 0; q < (two ? 2 : 1); q++) { const w = two ? A * 0.36 : Math.min(48, A * lerp(0.46, 0.62, r(5))); put(cs + (two ? (q ? 1 : -1) * A * 0.25 : (r(6) - 0.5) * A * 0.2), cp + (r(7 + q) - 0.5) * B * 0.3, w, w * lerp(0.9, 1.25, r(11 + q)), h * (q ? 0.74 : 1), { mh: ph - 0.5, form: [0, 0, 2, 3, 4, 7][Math.floor(r(13 + q) * 6)] }); }
      }
      function newtown(cell, a0, a1, b0, b1, r) {
        const A = a1 - a0, B = b1 - b0, h = newH(cell); put((a0 + a1) / 2, (b0 + b1) / 2, A * 0.98, B * 0.98, 9.5, { form: r(1) < 0.4 ? 1 : 0, r: 0.8 });
        const w = Math.min(28, A * 0.34); for (let q = 0; q < 4; q++) if (r(3 + q) > 0.1) put(lerp(a0, a1, q & 1 ? 0.75 : 0.25), lerp(b0, b1, q & 2 ? 0.76 : 0.24), w, w, h * lerp(0.88, 1.06, r(8 + q)), { mh: 9, form: r(2) < 0.6 ? 4 : 7, style: r(12) < 0.75 ? 11 : 7 });
      }
      /** Sheds, tank farms, a works with chimneys. */
      function works(a0, a1, b0, b1, r) {
        const A = a1 - a0, B = b1 - b0, roll = r(1), cs = (a0 + a1) / 2, cp = (b0 + b1) / 2, TONE = [[0.56, 0.6, 0.63], [0.68, 0.66, 0.6], [0.42, 0.5, 0.56], [0.55, 0.42, 0.34], [0.62, 0.64, 0.66]], col = TONE[Math.floor(r(2) * 5)];
        if (roll < 0.66) { const m = r(3) < 0.55 ? 2 : 1; for (let q = 0; q < m; q++) put(cs, m === 2 ? lerp(b0, b1, q ? 0.76 : 0.24) : cp, A * 0.92, B * (m === 2 ? 0.42 : lerp(0.6, 0.86, r(5))), lerp(8.5, 14, r(6 + q)), { style: 22, col, roof: r(8) < 0.6 ? 1 : 0, rh: 2.6, rcol: [col[0] * 0.8, col[1] * 0.8, col[2] * 0.8] }); }
        else if (roll < 0.84) { for (let q = 0; q < 4; q++) { const w = lerp(15, 25, r(10 + q)), v = 0.86 - r(14 + q) * 0.16; put(lerp(a0, a1, q & 1 ? 0.76 : 0.24), lerp(b0, b1, q & 2 ? 0.76 : 0.24), w, w, lerp(10, 18, r(18 + q)), { form: 3, style: 9, col: [v, v, v * 0.96], roof: 3, rh: 1.6, rcol: [v * 0.9, v * 0.9, v * 0.87] }); } }
        else { put(cs, cp, A * 0.74, B * 0.6, lerp(18, 30, r(3)), { style: 22, col, form: 1, r: r(4) }); for (let q = 0; q < 2; q++) { const ch = lerp(55, 105, r(5 + q)), s = lerp(a0, a1, q ? 0.88 : 0.12); put(s, b1 - 6, 5.6, 5.6, ch - 6, { form: 3, style: 9, col: [0.66, 0.62, 0.57] }); put(s, b1 - 6, 5.9, 5.9, ch, { form: 3, style: 9, mh: ch - 6, col: [0.6, 0.14, 0.1] }); } }
      }
    };
    return E;
  };
  RJ.cityEdge.wet = wetAt;
})(window.RJ);

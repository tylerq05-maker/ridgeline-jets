/* Ridgeline Jets — airports and landing.
 * One registry of every runway in the world: the home / seaside airbase (world.js), the Hidden Airbase (atlas), the
 * living world's city airports (living.js) and eight new airfields planned here on flattened terrain pads — four
 * international airports, two military bases, a Himalayan mountain strip and a reef island strip. The new fields are
 * built with the world's airbase builder only while the camera is near (they unload again far away).
 * On top of the registry: landing judgement (sink rate, bank, gear, surface → butter / good / firm / hard, damage or
 * a crash), a rough-field penalty off the pavement, the HUD approach guide (runway outline, ILS-style glide slope and
 * localizer), runways on the radar and the map, tower calls and airport starts for Free Flight. */
(function (RJ) {
  "use strict";
  const AP = (RJ.airports = { list: [], planned: false, sel: null });
  const DEG = Math.PI / 180;
  const hdgOf = (dx, dz) => ((Math.atan2(dx, -dz) / DEG) % 360 + 360) % 360;
  const num = (h) => (RJ.world && RJ.world.rwyNum ? RJ.world.rwyNum(h) : String(Math.round(h / 10) % 36 || 36).padStart(2, "0"));

  /* ======================= the new airfields ======================= */
  // Sites found once by a terrain survey (deterministic world): a 4 km pad beside each big city that had no airport,
  // a desert base, a forest base, the strip below Everest and a reef strip in the shallows. Each is re-checked when planned.
  const KIND = {
    intl: { label: "International airport", rw: 60, S: 1, halfW: 340, side: 150, opt: { terminal: true, hangars: 2, tanks: 2, vehicles: 8, tower: 44, parkGap: 80 }, parked: ["b738", "a380", "e175", "b738", "g650"], buildR: 30000 },
    mil: { label: "Military air base", rw: 46, S: 1, halfW: 330, side: 140, opt: { hangars: 4, tanks: 3, vehicles: 5 }, parked: ["f15c", "f16", "fa18e", "f35a", "a10"], buildR: 28000 },
    cape: { label: "Spaceport runway", rw: 60, S: 1, halfW: 330, side: 140, opt: { hangars: 2, tanks: 1, vehicles: 4 }, parked: ["g650", "f16"], buildR: 24000 },
    estate: { label: "Private runway", rw: 34, S: 0.42, halfW: 115, side: 55, opt: { hangars: 0, tanks: 0, vehicles: 0, tower: 12, als: false, parkGap: 22 }, parked: ["g650"], buildR: 18000 },
    strip: { label: "Airstrip", rw: 26, S: 0.42, halfW: 115, side: 55, opt: { hangars: 1, tanks: 1, vehicles: 2, tower: 12, als: false, parkGap: 22 }, parked: ["c172", "c172"], buildR: 18000 }
  };
  const NEW = [
    { id: "dxb", name: "Dubai International", short: "Dubai", kind: "intl", x: 56887, z: 76152, yaw: 0.7854, len: 4000 },
    { id: "ord", name: "Chicago Lakeshore International", short: "Chicago", kind: "intl", x: 66968, z: 99138, yaw: 0.7854, len: 4000 },
    { id: "hkg", name: "Hong Kong International", short: "Hong Kong", kind: "intl", x: -100173, z: 13245, yaw: 0, len: 3800 },
    { id: "gig", name: "Rio de Janeiro International", short: "Rio", kind: "intl", x: 7078, z: -90651, yaw: 0.7854, len: 3800 },
    { id: "sandstone", name: "Sandstone Air Base", short: "Sandstone", kind: "mil", x: -58172, z: -56365, yaw: 0, len: 3600, desert: true },
    { id: "ironwood", name: "Ironwood Air Base", short: "Ironwood", kind: "mil", x: 19993, z: 29938, yaw: 0, len: 3600 },
    { id: "lukla", name: "Lukla Mountain Strip", short: "Lukla", kind: "strip", x: 29600, z: -16200, yaw: 1.9635, len: 800, gs: 4.5, hard: "Short, high and walled in by the Himalaya" },
    { id: "gullcay", name: "Gull Cay Reef Strip", short: "Gull Cay", kind: "strip", x: -3634, z: 78916, yaw: 0, len: 1500, elev: 5, hard: "A short reef strip with water at both ends" },
    { id: "contrail", name: "Contrail House Runway", short: "Contrail House", kind: "estate", x: -1000, z: -11000, yaw: 0, len: 2400 }, // the jet lover's mansion (js/est-jet.js)
    { id: "halcyon", name: "Cape Halcyon Shuttle Runway", short: "Cape Halcyon", kind: "cape", x: -42394, z: -27823, yaw: 0.873, len: 3600, elev: 20 } // beside the launch complex (js/spaceport.js)
  ];

  /** Plan the new airfields' terrain pads (called by the atlas before it registers its sites). */
  AP.plan = function (gen, sites) {
    if (AP.planned) return; AP.planned = true;
    const W = RJ.world, prev = sites.slice();
    if (gen.setErode) gen.setErode(false); // ...but the mountains as planned: the eroded shapes keep to them round each airfield
    gen.setSites(prev); // measure the final terrain around each site (city plains, coasts) before levelling it
    for (const N of NEW) {
      const K = KIND[N.kind], dx = -Math.sin(N.yaw), dz = -Math.cos(N.yaw), vx = -dz, vz = dx;
      const hs = [];
      for (let i = -5; i <= 5; i++) for (const v of [-K.halfW + K.side, K.side, K.halfW + K.side]) { const u = i / 5 * (N.len / 2 + 120); hs.push(gen.height(N.x + dx * u + vx * v, N.z + dz * u + vz * v)); }
      hs.sort((a, b) => a - b);
      const spread = hs[hs.length - 1] - hs[0], med = hs[hs.length >> 1];
      if (N.elev == null && (spread > 220 || hs[0] < -30)) { console.warn("Airport site rejected: " + N.id, Math.round(spread)); continue; }
      if (sites.some((s) => s.kind !== "apt" && Math.hypot(s.x - N.x, s.z - N.z) < (s.r || s.len || 0) + N.len / 2 + 600)) { console.warn("Airport site overlaps a landmark: " + N.id); continue; }
      const elev = N.elev != null ? N.elev : Math.max(6, Math.round(med));
      const ab = { x: N.x, z: N.z, dx, dz, yaw: N.yaw, len: N.len, halfW: K.halfW, side: K.side, elev };
      sites.push(Object.assign({ type: "pad", kind: "apt", id: N.id, fall: N.kind === "strip" || N.kind === "estate" ? 320 : 480 }, ab));
      AP.list.push(makeEntry(N.id, N.name, N.short, N.kind, ab, Object.assign({ new: N, K }, { gs: N.gs, hard: N.hard })));
    }
    gen.setSites([]);
    if (gen.setErode) gen.setErode(true);
  };

  /* ======================= registry ======================= */
  // A runway: centre, unit direction u (end 0 is landed on flying +u), length, width, elevation; two ends with the
  // threshold, landing direction and designator. Paved areas are oriented rectangles {x, z, ux, uz, hl, hw}.
  function runway(x, z, ux, uz, len, wid, elev, gs) {
    const ends = [1, -1].map((sg) => {
      const dx = ux * sg, dz = uz * sg, hd = hdgOf(dx, dz);
      return { tx: x - dx * len / 2, tz: z - dz * len / 2, dx, dz, hdg: hd, num: num(hd) };
    });
    return { x, z, ux, uz, len, wid, elev, ends, gs: gs || 3 };
  }
  const rect = (x, z, ux, uz, hl, hw) => ({ x, z, ux, uz, hl, hw });
  /** Registry entry for a world-builder airbase pad (home, seaside, Hidden Airbase, the new fields). */
  function makeEntry(id, name, short, kind, ab, extra) {
    const O = (extra && extra.K && extra.K.opt) || ab.opt || {}, S = (extra && extra.K && extra.K.S) || (ab.opt && ab.opt.S) || 1;
    const RW = (extra && extra.K && extra.K.rw) || (ab.opt && ab.opt.rw) || 46, L = ab.len;
    const ux = ab.dx, uz = ab.dz, vx = -uz, vz = ux, at = (v, u) => [ab.x + vx * v + ux * u, ab.z + vz * v + uz * u];
    const TX = 160 * S, AX = 330 * S, AW = 220 * S, AL = Math.min(520 * S, L * 0.6);
    const rw = runway(ab.x, ab.z, ux, uz, L, RW, ab.elev, extra && extra.gs);
    const paved = [rect(ab.x, ab.z, ux, uz, L / 2 + 150, RW / 2 + 33)]; // runway, shoulders and the graded strip
    let p = at(TX, 0); paved.push(rect(p[0], p[1], ux, uz, L * 0.4, 13));
    p = at(AX, 0); paved.push(rect(p[0], p[1], ux, uz, AL / 2, AW / 2));
    for (const zz of [-L * 0.38, 0, L * 0.38]) { p = at((RW / 2 + TX) / 2, -zz); paved.push(rect(p[0], p[1], ux, uz, 12, (TX - RW / 2) / 2 + 2)); }
    // the detailed valley airfield (js/loc-airbase.js) has more ramps: [x0, x1, z0, z1] in its own metres
    if (RJ.airfieldSite && RJ.airfieldSite(ab)) for (const [x0, x1, z0, z1] of RJ.airfieldSite.paved) { p = at((x0 + x1) / 2, -(z0 + z1) / 2); paved.push(rect(p[0], p[1], ux, uz, (z1 - z0) / 2, (x1 - x0) / 2)); }
    void O;
    return Object.assign({ id, name, short, kind, x: ab.x, z: ab.z, elev: ab.elev, ab, runways: [rw], paved, R: L / 2 + 700 }, extra || {});
  }
  /** A runway on something a place builds itself (a floating isle): no ground works, no buildings of ours. paved: [x, z, half width, half length] beside its middle. */
  AP.add = function (o) { const dx = -Math.sin(o.yaw), dz = -Math.cos(o.yaw), at = (v, u) => [o.x - dz * v - dx * u, o.z + dx * v - dz * u]; AP.list.push({ id: o.id, name: o.name, short: o.short, kind: o.kind, x: o.x, z: o.z, elev: o.elev, ab: { x: o.x, z: o.z, dx, dz, yaw: o.yaw, len: o.len, elev: o.elev, halfW: 60, side: 40 }, runways: [runway(o.x, o.z, dx, dz, o.len, o.wid, o.elev, 3)], R: o.R, hard: o.hard, afloat: true,
    paved: [rect(o.x, o.z, dx, dz, o.len / 2, o.wid / 2 + 20)].concat((o.paved || []).map(([v, u, hw, hl]) => { const p = at(v, u); return rect(p[0], p[1], dx, dz, hl, hw); })) }); };
  /** The living world's city airports: two parallel runways each (A departures, B arrivals). */
  function livingEntry(a) {
    const C = RJ.cities, nm = a.city === "nyc" ? "New York" : a.city === "sf" ? "San Francisco" : (C && C.SPEC[a.city] && C.SPEC[a.city].name) || a.city;
    const at = (u, v) => a.W(u, v), paved = [];
    const R = (u, v, lu, lv) => { const [x, z] = at(u, v); paved.push(rect(x, z, a.ux, a.uz, lu / 2, lv / 2)); };
    R(0, -430, 3800, 60); R(0, -680, 3600, 56); R(0, -560, 3800, 24); R(0, -300, 3800, 24);
    for (const u of [-1850, -900, 0, 900, 1850]) R(u, -480, 24, 400);
    R(0, -40, 2600, 420); R(1600, 40, 700, 280); R(-1500, 120, 600, 240);
    const [ax, az] = at(0, -430), [bx, bz] = at(0, -680);
    return { id: "city-" + a.city, name: nm + " International", short: nm, kind: "intl", x: a.x, z: a.z, elev: a.E, living: a,
      runways: [runway(bx, bz, a.ux, a.uz, 3600, 56, a.E), runway(ax, az, a.ux, a.uz, 3800, 60, a.E)], paved, R: 3600 };
  }
  let dyn = null, dynAb = null, staticDone = false;
  function collectStatic() {
    if (staticDone || !(RJ.atlas && RJ.atlas.built)) return;
    staticDone = true;
    const P = RJ.atlas.plan;
    if (P && P.airbase) AP.list.push(makeEntry("hidden", "The Hidden Airbase", "Hidden", "mil", P.airbase, { atlas: true }));
    if (RJ.living) for (const a of RJ.living.airports) AP.list.push(livingEntry(a));
    if (P && P.carrier && RJ.carrier) AP.list.push({ id: "carrier", name: "The Coastal Carrier", short: "Carrier", kind: "carrier", x: P.carrier.x, z: P.carrier.z, elev: 20, runways: [], paved: [], R: 400, carrier: true });
  }
  /** Every airfield, including the airbase the current flight built (home strip, seaside air station). */
  AP.all = function () {
    collectStatic();
    const ab = RJ.world && RJ.world.airbase;
    if (ab !== dynAb) {
      dynAb = ab; dyn = null;
      if (ab && !AP.list.some((a) => a.ab === ab)) {
        const home = RJ.atlas && RJ.atlas.home && RJ.atlas.home.ab;
        const nm = ab === home || (home && Math.hypot(ab.x - home.x, ab.z - home.z) < 50) ? ["Ridgeline Air Base", "Ridgeline"] : ab.elev <= 8 ? ["Seaside Air Station", "Seaside"] : ["Valley Airfield", "Valley"];
        dyn = makeEntry("home", nm[0], nm[1], "mil", ab, { dynamic: true });
      }
    }
    return dyn ? AP.list.concat([dyn]) : AP.list;
  };
  AP.byId = (id) => AP.all().find((a) => a.id === id) || null;
  const inRect = (r, x, z) => { const dx = x - r.x, dz = z - r.z, a = dx * r.ux + dz * r.uz, c = -dx * r.uz + dz * r.ux; return Math.abs(a) <= r.hl && Math.abs(c) <= r.hw; };
  /** What's under (x, z): { apt, rw, runway: true } on a runway, { apt, runway: false } on other pavement, or null. */
  AP.surfaceAt = function (x, z) {
    for (const a of AP.all()) {
      if (a.carrier || Math.abs(x - a.x) > a.R + 1500 || Math.abs(z - a.z) > a.R + 1500) continue;
      for (const rw of a.runways) if (inRect({ x: rw.x, z: rw.z, ux: rw.ux, uz: rw.uz, hl: rw.len / 2 + 150, hw: rw.wid / 2 + 6 }, x, z)) return { apt: a, rw, runway: true };
      for (const r of a.paved) if (inRect(r, x, z)) return { apt: a, rw: null, runway: false };
    }
    return null;
  };
  /** A prepared surface: pavement, the carrier deck, or a built structure (castle courtyard, an airport platform). */
  AP.prepared = function (x, z) {
    const K = RJ.carrier, W = RJ.world;
    if (K && K.site && K.onDeck(x, z)) return true;
    if (AP.surfaceAt(x, z)) return true;
    const t = W.terrainHeight(x, z) - 0.6;
    if (W.castle && RJ.castle.heightAt(x, z) >= t) return true;
    if (RJ.atlas && RJ.atlas.built && RJ.atlas.heightAt(x, z) >= t) return true;
    return false;
  };

  /* ======================= landing judgement ======================= */
  const GRADES = [[0.9, "BUTTER"], [1.9, "GOOD"], [3.2, "FIRM"], [99, "HARD"]];
  /**
   * The player's wheels (or belly) reached the ground. `base` is the airframe check (gear down, wings level, nose not
   * buried, level ground, not water). Returns { crash, why } or { grade, sink, dmg, surf, deck, off }.
   */
  AP.judge = function (ac, gnd, base) {
    const sink = Math.max(0, -ac.vel.y), F = ac.spec.flight, x = ac.pos.x, z = ac.pos.z, K = RJ.carrier;
    const deck = !!(K && K.site && K.onDeck(x, z));
    if (!base) return { crash: true, sink, why: ac.gearT < 0.95 ? "GEAR UP" : gnd <= 0.5 || RJ.world.isWaterAt(x, z) ? "DITCHED" : Math.abs(ac.bank) >= 0.3 ? "WINGTIP STRIKE" : ac.fwd.y <= -0.12 ? "NOSE FIRST" : "ROUGH GROUND" };
    const surf = deck ? null : AP.surfaceAt(x, z), prep = deck || !!surf || AP.prepared(x, z);
    if (prep) {
      const lim = deck ? 7.5 : 6.2;
      if (sink > lim) return { crash: true, sink, why: "TOO HARD" };
      const grade = GRADES.find((g) => sink < g[0])[1];
      // carrier traps are meant to be firm: no damage short of a really heavy arrival
      const dmg = grade === "HARD" && (!deck || sink > 5.5) ? ac.maxHp * (0.12 + 0.45 * (sink - 3.2) / (lim - 3.2)) : 0;
      return { grade, sink, dmg, surf, deck, apt: surf && surf.apt, off: !!surf && !surf.runway };
    }
    // natural ground: a gentle arrival rolls out with damage, anything firmer or faster digs in
    if (sink > 3 || ac.speed > F.vstall * 2.1) return { crash: true, sink, why: "OFF THE RUNWAY" };
    return { grade: "OFF RUNWAY", sink, dmg: ac.maxHp * 0.3, surf: null, off: true, rough: true };
  };
  /** Wheels on unprepared ground (player only): extra rolling drag, and damage when fast. Cheap: once per frame. */
  AP.rough = function (ac) { return !AP.prepared(ac.pos.x, ac.pos.z); };

  /* ======================= approach guidance ======================= */
  const windVec = () => { const wx = RJ.world.wx && RJ.world.env ? RJ.world.wx() : {}; const s = wx.wind || 4; return { x: Math.cos(4.4) * s, z: Math.sin(4.4) * s, s }; };
  /** Terrain under each end's final approach (once): the glide angle needed to clear it by 40 m, and that end's glide slope. */
  function terrainOf(rw) {
    if (rw.ends[0].need != null) return;
    const gen = RJ.world.gen, aim = Math.min(300, rw.len * 0.15);
    for (const e of rw.ends) {
      let need = 0;
      for (let d = 250; d <= 5000; d += 250) need = Math.max(need, Math.atan2(gen.height(e.tx - e.dx * d, e.tz - e.dz * d) + 40 - rw.elev, d + aim) / DEG);
      e.need = need; e.gs = RJ.clamp(Math.max(rw.gs, need + 0.6), rw.gs, 6.5);
    }
  }
  /** The runway end in use: landing into the wind, unless terrain blocks that end's approach (a mountain strip). */
  AP.inUse = function (rw) {
    terrainOf(rw);
    const [a, b] = rw.ends;
    if (a.need > 6 !== b.need > 6) return a.need > 6 ? b : a;
    const w = windVec(); return a.dx * w.x + a.dz * w.z <= 0 ? a : b;
  };
  /** Where to take off from: into the wind, unless rising terrain lies beyond the far end (then the downhill way). */
  AP.departEnd = function (rw) {
    terrainOf(rw);
    const [a, b] = rw.ends; // departing along a's direction flies out over b's approach
    if (a.need > 4 || b.need > 4) return b.need <= a.need ? a : b;
    return AP.inUse(rw);
  };
  AP.windText = function () { const w = windVec(), from = (hdgOf(-w.x, -w.z) + 360) % 360; return `wind ${String(Math.round(from / 10) * 10 || 360).padStart(3, "0")} at ${Math.round(w.s * 1.944)}`; };
  /** Best runway end for the player's approach: ahead of the nose, roughly aligned, nearest the extended centreline. */
  AP.approach = function (pl) {
    let best = null;
    const fx = pl.fwd.x, fz = pl.fwd.z, fl = Math.hypot(fx, fz) || 1;
    for (const a of AP.all()) {
      if (a.carrier || (AP.sel && a !== AP.sel)) continue;
      const dc = Math.hypot(a.x - pl.pos.x, a.z - pl.pos.z); if (dc > (AP.sel ? 80000 : 24000)) continue;
      for (const rw of a.runways) for (const e of rw.ends) {
        terrainOf(rw);
        if (e.need > 6.5 && !AP.sel) continue; // that end's final is through a mountainside
        const rx = pl.pos.x - e.tx, rz = pl.pos.z - e.tz, along = -(rx * e.dx + rz * e.dz), lat = rx * -e.dz + rz * e.dx;
        if (along < -rw.len * 0.95) continue;
        const cos = (fx * e.dx + fz * e.dz) / fl;
        if (cos < (AP.sel ? -1 : 0.35)) continue;
        const score = Math.abs(lat) + Math.max(0, along) * 0.08 + (1 - cos) * 5000 + (AP.sel && e !== AP.inUse(rw) ? 1500 : 0);
        if (!best || score < best.score) best = { a, rw, e, along, lat, cos, score };
      }
    }
    if (!best) return null;
    const { rw, along } = best, aimD = Math.min(300, rw.len * 0.15), hAbove = pl.pos.y - (rw.elev + (pl.gearH || 2)), d = Math.max(1, along + aimD);
    best.gsDev = Math.atan2(hAbove, d) / DEG - (best.e.gs || rw.gs); // + above the glide path
    best.locDev = Math.atan2(best.lat, d + rw.len) / DEG; // + right of the centreline
    best.aimD = aimD;
    return best;
  };

  /** HUD: synthetic runway, aim point, ILS-style cross-pointers and the approach readout. */
  AP.hud = function (x, h) {
    const pl = h.pl;
    if (!pl || !pl.alive || pl.onGround || RJ.settings.landAssist === false || pl.spec.flight.model) return;
    const ap = AP.approach(pl);
    AP.cur = ap;
    if (!ap || ap.along > 20000 || Math.abs(ap.lat) > 4000 || ap.along < -200) return;
    if (!(pl.gearDown || ap.along < 9000 || AP.sel === ap.a) || pl.agl > 3000) return;
    const { rw, e } = ap, col = "#7fd3ff";
    x.save(); x.strokeStyle = col; x.fillStyle = col; x.lineWidth = 1.6;
    // runway outline and the extended centreline, drawn on the ground
    const px = -e.dz, pz = e.dx, w = rw.wid / 2, y = rw.elev + 0.4, V = (s, l) => new THREE.Vector3(e.tx + e.dx * s + px * l, y, e.tz + e.dz * s + pz * l);
    const c = [V(0, -w), V(rw.len, -w), V(rw.len, w), V(0, w)].map((p) => h.proj(p, h.cam));
    if (c.every((p) => p.on)) { x.beginPath(); x.moveTo(c[0].x, c[0].y); for (let i = 1; i < 4; i++) x.lineTo(c[i].x, c[i].y); x.closePath(); x.stroke(); }
    x.setLineDash([6, 8]); x.beginPath(); let st = false;
    for (let s = -6000; s <= 0; s += 500) { const p = h.proj(V(s, 0), h.cam); if (!p.on) { st = false; continue; } if (!st) { x.moveTo(p.x, p.y); st = true; } else x.lineTo(p.x, p.y); }
    x.stroke(); x.setLineDash([]);
    const aim = h.proj(V(ap.aimD, 0), h.cam);
    if (aim.on) { x.beginPath(); x.arc(aim.x, aim.y, 5, 0, Math.PI * 2); x.stroke(); }
    // cross-pointers: glide slope on the right edge, localizer along the bottom (two dots = 0.7° / 2.5°)
    const S = 62, bx = h.W / 2 + Math.min(240, h.W * 0.2), by = h.Hh / 2 + 70;
    x.globalAlpha = 0.85; x.strokeRect(bx - S / 2, by - S / 2, S, S);
    x.beginPath(); x.moveTo(bx - S / 2, by); x.lineTo(bx + S / 2, by); x.moveTo(bx, by - S / 2); x.lineTo(bx, by + S / 2); x.globalAlpha = 0.35; x.stroke(); x.globalAlpha = 1;
    const gy = by + RJ.clamp(ap.gsDev / 0.7, -1, 1) * S / 2, lx = bx - RJ.clamp(ap.locDev / 2.5, -1, 1) * S / 2;
    x.lineWidth = 2.4; x.beginPath(); x.moveTo(bx - S / 2, gy); x.lineTo(bx + S / 2, gy); x.moveTo(lx, by - S / 2); x.lineTo(lx, by + S / 2); x.stroke(); x.lineWidth = 1.6;
    // readout
    const su = RJ.speedUnit ? RJ.speedUnit() : ["kt", 1.944], vref = pl.spec.flight.vstall * 1.3, km = Math.max(0, ap.along) / 1000;
    const gsT = Math.abs(ap.gsDev) < 0.25 ? "ON GLIDE PATH" : ap.gsDev > 0 ? (ap.gsDev > 0.7 ? "HIGH" : "SLIGHTLY HIGH") : (ap.gsDev < -0.7 ? "LOW" : "SLIGHTLY LOW");
    const locT = Math.abs(ap.lat) < 8 ? "ON CENTRELINE" : ap.lat > 0 ? `${Math.round(ap.lat)} m RIGHT` : `${Math.round(-ap.lat)} m LEFT`;
    h.text(`RWY ${e.num} · ${ap.a.short.toUpperCase()} · ${RJ.distTxt(km * 1000)}${e.gs > 3.2 ? ` · GS ${e.gs.toFixed(1)}°` : ""}`, bx, by + S / 2 + 16, "center", 12);
    h.text(`${gsT} · ${locT}`, bx, by + S / 2 + 31, "center", 11);
    h.text(`VREF ${Math.round(vref * su[1])} · GEAR ${pl.gearT > 0.98 ? "DOWN" : pl.gearT > 0.02 ? "TRANSIT" : "UP"}${ap.a.hard ? " · SHORT STRIP" : ""}`, bx, by + S / 2 + 45, "center", 11);
    if (!pl.gearDown && ap.along < 5000 && pl.agl < 600) { x.fillStyle = "#ff5a4a"; h.text(`GEAR UP · ${RJ.keyLabel(RJ.settings.keys.gear)} TO LOWER`, h.W / 2, h.Hh / 2 + 110, "center", 15); }
    x.restore();
  };

  /** Radar: runways as short bars (with their names close in). */
  AP.radar = function (x, pl, ox, oy, R, range, f, r) {
    x.save(); x.strokeStyle = "#7fd3ff"; x.fillStyle = "#7fd3ff"; x.lineWidth = 2; x.font = "9px sans-serif"; x.textAlign = "center";
    for (const a of AP.all()) {
      const d = Math.hypot(a.x - pl.pos.x, a.z - pl.pos.z); if (d > range * 1.2) continue;
      const P = (wx, wz) => { const dx = wx - pl.pos.x, dz = wz - pl.pos.z; return [ox + (dx * r.x + dz * r.z) / range * R, oy - (dx * f.x + dz * f.z) / range * R]; };
      x.globalAlpha = d > range ? 0.45 : 1;
      if (a.carrier) continue;
      for (const rw of a.runways) {
        const L = Math.max(rw.len, range * 0.06) / 2, [x1, y1] = P(rw.x - rw.ux * L, rw.z - rw.uz * L), [x2, y2] = P(rw.x + rw.ux * L, rw.z + rw.uz * L);
        x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke();
      }
      if (d < range * 0.85 && (a === AP.sel || d < range * 0.5)) { const [tx, ty] = P(a.x, a.z); x.fillText(a.short, tx, ty - 6); }
    }
    x.restore();
  };

  /* ======================= map ======================= */
  AP.mapDraw = function (ctx, toScreen, mpp, W, H) {
    ctx.save(); ctx.font = "12px system-ui, sans-serif"; ctx.textAlign = "left";
    for (const a of AP.all()) {
      const p = toScreen(a.x, a.z);
      if (p.x < -60 || p.y < -60 || p.x > W + 60 || p.y > H + 60) continue;
      ctx.strokeStyle = a === AP.sel ? "#ffd27a" : "#7fd3ff"; ctx.lineWidth = 3;
      if (a.carrier) { ctx.beginPath(); ctx.arc(p.x, p.y, 5, 0, Math.PI * 2); ctx.stroke(); }
      for (const rw of a.runways) {
        const L = Math.max(rw.len / 2, 7 * mpp), q1 = toScreen(rw.x - rw.ux * L, rw.z - rw.uz * L), q2 = toScreen(rw.x + rw.ux * L, rw.z + rw.uz * L);
        ctx.beginPath(); ctx.moveTo(q1.x, q1.y); ctx.lineTo(q2.x, q2.y); ctx.stroke();
      }
    } // (the names are the map's: it knows which have room, and which was clicked)
    ctx.restore();
  };
  /** Select an airport: HUD guidance to its runway in use, a map waypoint over it, and a call from the tower. */
  AP.select = function (a) {
    AP.sel = a || null;
    if (!a) return;
    if (RJ.nav) { const p = RJ.places && RJ.places.all().find((q) => q.apt === a); RJ.nav.setWaypoint(a.x, a.z, a.name, p ? { y: p.y, id: p.id, r: p.r } : null); }
    const rw = a.runways[0], e = rw && AP.inUse(rw);
    RJ.ui.flash(a.name.toUpperCase(), e ? `Runway ${e.num} in use · ${AP.windText()} · ${(rw.len * 3.281 / 1000).toFixed(1)}k ft` : "Carrier: fly the ball onto the angled deck", 2.2);
  };

  /* ======================= tower and life cycle ======================= */
  const said = {};
  const tower = (a, text) => RJ.companion && RJ.companion.say(text, 2, { speaker: a.short + " Tower", male: true });
  const arthur = (text) => RJ.companion && RJ.companion.say(text, 2);
  function player() { const m = RJ.game && RJ.game.mode; return m && m.player; }
  /** Per frame: build / unload the new airfields near the camera, light them at night, and the radio. */
  AP.update = function (dt, cam) {
    if (!cam) return;
    const lite = RJ.settings.quality === "low" || RJ.isTouch, W = RJ.world;
    const night = W.sunElev < 12 || ((W.WEATHER && W.env && W.WEATHER[W.env.weather]) || {}).dark > 0.3;
    let built = false;
    for (const a of AP.list) {
      if (!a.new) continue;
      const d = Math.hypot(cam.position.x - a.x, cam.position.z - a.z), R = a.K.buildR * (lite ? 0.6 : 1);
      if (!a.group && d < R) {
        if (built) continue; // one airfield per frame
        try {
          const ab = Object.assign({}, a.ab, { opt: Object.assign({ rw: a.K.rw, S: a.K.S, parked: lite ? [] : a.K.parked.filter((id) => RJ.AIRCRAFT[id]).slice(0, a.kind === "strip" ? 2 : 4), lite }, a.K.opt) });
          if (a.new.desert) ab.opt.parked = lite ? [] : ["f15ex", "f16", "a10", "c17"].filter((id) => RJ.AIRCRAFT[id]).slice(0, 3);
          built = true; a.group = W.buildAirbaseGroup(ab); W.scene.add(a.group);
        } catch (e) { console.warn("Airport build failed: " + a.id, e); a.group = null; a.new = null; }
      } else if (a.group && d > R + 9000) { unload(a); }
      if (a.group && a.group.userData.lights) a.group.userData.lights.visible = night;
    }
    const pl = player();
    if (pl && pl.alive && !pl.spec.flight.model) radio(pl);
  };
  function unload(a) {
    const g = a.group; a.group = null; RJ.world.scene.remove(g);
    const skip = new Set(); g.traverse((o) => { if (o.userData && o.userData.shared) o.traverse((c) => skip.add(c)); });
    g.traverse((o) => { if (skip.has(o)) return; if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); });
    (g.userData.tex || []).forEach((t) => t.dispose());
  }
  function radio(pl) {
    if (pl.onGround) {
      const s = AP.surfaceAt(pl.pos.x, pl.pos.z);
      if (s && s.runway && pl.speed < 3 && pl.throttle > 0.5) {
        const e = AP.endAhead(s.rw, pl), k = "to" + s.apt.id + e.num;
        if (!said[k] || performance.now() - said[k] > 90000) { said[k] = performance.now(); tower(s.apt, `${s.apt.short} Tower, runway ${e.num}, ${AP.windText()}, cleared for takeoff.`); }
      }
      return;
    }
    const ap = AP.cur;
    if (!ap || ap.along < 300 || ap.along > 9000 || Math.abs(ap.lat) > 900) return;
    const k = ap.a.id + ap.e.num;
    // gear still up on a long final: tower clears you and Arthur relays it with a reminder (recorded line)
    if (!pl.gearDown && !said["ctl" + k] && ap.along > 4500) { said["ctl" + k] = performance.now(); said["gw" + k] = 0; tower(ap.a, `${ap.a.short} Tower, runway ${ap.e.num}, ${AP.windText()}, cleared to land.`); setTimeout(() => { if (!pl.gearDown && pl.alive) arthur("Tower clears us to land, sir. Gear down."); }, 3500); }
    if (pl.gearDown && !said["ctl" + k]) { said["ctl" + k] = performance.now(); said["gw" + k] = 0; tower(ap.a, `${ap.a.short} Tower, runway ${ap.e.num}, ${AP.windText()}, cleared to land.`); }
    if (!pl.gearDown && ap.along < 4500 && pl.agl < 500 && !said["gw" + k]) { said["gw" + k] = 1; arthur("Check your gear! We're on short final with the wheels up."); }
  }
  /** The runway end the aircraft is pointing down (for takeoff calls). */
  AP.endAhead = function (rw, ac) { return ac.fwd.x * rw.ends[0].dx + ac.fwd.z * rw.ends[0].dz >= 0 ? rw.ends[0] : rw.ends[1]; };

  /** Where to start on an airport's runway in use (Free Flight): lined up a little past the threshold. */
  AP.startPos = function (id) {
    const a = AP.byId(id); if (!a || !a.runways.length) return null;
    const rw = a.runways[0], e = AP.departEnd(rw), back = Math.min(120, rw.len * 0.06);
    return { apt: a, rw, e, pos: new THREE.Vector3(e.tx + e.dx * back, 0, e.tz + e.dz * back), yaw: Math.atan2(-e.dx, -e.dz) };
  };
  /** Airports for the start menu (the carrier has its own catapult start). */
  AP.startList = function () { return AP.all().filter((a) => !a.carrier && !a.dynamic).map((a) => ({ id: a.id, name: a.name, kind: a.kind })); };

  // grades, damage, the welcome call
  if (RJ.on) {
    RJ.on("touchdown", (ac) => {
      if (!ac.isPlayer || !ac.landing) return;
      const j = ac.landing, a = j.apt;
      const line = { BUTTER: ["Butter! Didn't even feel that one.", "Greased it. Beautiful landing."], GOOD: ["Nice landing.", "Good touchdown. Nicely done."], FIRM: ["Bit firm, but we're down.", "Firm arrival. Gear's fine."], HARD: ["Ouch. That was a hard landing, check for damage.", "Hard landing! We bent something."], "OFF RUNWAY": ["We're off the runway! Brake, brake!", "That's grass, not concrete!"] }[j.grade];
      if (line) setTimeout(() => arthur(line[Math.floor(Math.random() * line.length)] + (a && !j.off && j.grade !== "HARD" ? ` Welcome to ${a.short}.` : "")), 900);
      if (a && AP.sel === a) AP.sel = null;
    });
    RJ.on("liftoff", (ac) => {
      if (!ac.isPlayer) return;
      const s = AP.surfaceAt(ac.pos.x, ac.pos.z);
      if (s && !said["dep" + s.apt.id] && RJ.companion) { said["dep" + s.apt.id] = 1; setTimeout(() => tower(s.apt, `${s.apt.short} departure, radar contact. Good day.`), 2500); }
    });
  }
  AP.reset = function () { for (const k in said) delete said[k]; AP.cur = null; };
})(window.RJ);

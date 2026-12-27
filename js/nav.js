/* Ridgeline Jets — full-screen map, waypoints and autopilot.
 * M opens the map: shaded terrain generated from the same height function as the world, every place, your live
 * position and heading, and a search box (places.js). Click a place or its name, or any empty spot, to go there: the HUD
 * then says which way to turn, how far and how long, a beam marks the spot in the world, and L engages an autopilot that
 * flies there with terrain clearance. While the map is open in Free Flight and the stick is let go, the jet holds level. */
(function (RJ) {
  "use strict";
  const N = (RJ.nav = { wp: null, auto: false, open: false });
  const $ = (id) => document.getElementById(id);
  const MI = 1609.344, MPH = 2.23694;
  const view = { cx: 0, cz: 0, span: 80000 };
  let cv, ctx, job = null, marker = null;

  /* ---------------- overlay ---------------- */
  function build() {
    if ($("map")) return;
    const d = document.createElement("div");
    d.id = "map"; d.hidden = true;
    d.innerHTML = '<canvas id="map-cv"></canvas>' +
      '<div class="map-bar"><b>MAP</b><span class="map-hint">Click any place, its name, or an empty spot to go there · drag to move · scroll to zoom</span>' +
      '<span class="map-sp"></span><button class="tool" id="map-me">FIND ME</button><button class="tool" id="map-clear">CLEAR DESTINATION</button>' +
      '<button class="tool" id="map-ap">AUTOPILOT: OFF</button><button class="tool" id="map-close">CLOSE (M)</button></div>' +
      '<div class="map-go"><div class="map-info" id="map-info"></div><button class="btn" id="map-fly" hidden>FLY</button></div>';
    document.body.appendChild(d);
    cv = $("map-cv"); ctx = cv.getContext("2d");
    $("map-close").onclick = () => N.toggle(false);
    $("map-clear").onclick = () => N.clear();
    $("map-me").onclick = () => { const p = player(); if (p) { view.cx = p.pos.x; view.cz = p.pos.z; requestTerrain(); } };
    $("map-ap").onclick = () => N.toggleAuto(player());
    $("map-fly").onclick = () => N.toggle(false);
    if (RJ.places) find = RJ.places.mount(d, { from: () => { const p = player(); return p ? { x: p.pos.x, z: p.pos.z } : { x: view.cx, z: view.cz }; }, pick: (p) => { RJ.places.go(p); N.show(p); $("map-fly").hidden = !player(); $("map-fly").focus(); /* Enter again: fly */ },
      hover: (p) => { over = p; }, found: (l) => { found = l && new Set(l.map((p) => p.id)); } });
    // Escape closes the map (it used to open the pause menu behind it), Enter flies, / goes to the search box
    addEventListener("keydown", (e) => {
      if (!N.open || (find && find.typing())) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); N.toggle(false); }
      else if (e.key === "Enter") { // (Enter would open the radio chat behind the map)
        e.stopImmediatePropagation(); const b = e.target && e.target.closest && e.target.closest("button"); if (!b || b.id === "map-fly") { e.preventDefault(); if (N.wp) N.toggle(false); }
      } else if (e.key === "/" && find) { e.preventDefault(); e.stopImmediatePropagation(); find.focus(); }
    }, true);
    let down = null;
    cv.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => {
      if (!down) { over = placeAt(e.clientX, e.clientY); cv.style.cursor = over ? "pointer" : ""; return; }
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 6) down.moved = true;
      if (down.moved) { const m = mpp(); view.cx = down.cx - dx * m; view.cz = down.cz - dy * m; }
    });
    cv.addEventListener("pointerup", (e) => {
      if (!down) return;
      if (!down.moved) {
        const p = placeAt(e.clientX, e.clientY, e.pointerType === "touch" ? 30 : 0);
        if (p) RJ.places.go(p); // the place itself, wherever on its mark or its name the click fell
        else { const w = toWorld(e.clientX, e.clientY); if (RJ.airports) RJ.airports.sel = null; N.setWaypoint(w.x, w.z); }
      }
      else requestTerrain();
      down = null;
    });
    cv.addEventListener("wheel", (e) => {
      e.preventDefault();
      const before = toWorld(e.clientX, e.clientY);
      view.span = RJ.clamp(view.span * (e.deltaY > 0 ? 1.25 : 0.8), 6000, 600000);
      const after = toWorld(e.clientX, e.clientY);
      view.cx += before.x - after.x; view.cz += before.z - after.z;
      requestTerrain();
    }, { passive: false });
    addEventListener("resize", () => { if (N.open) { size(); requestTerrain(); } });
  }
  const player = () => RJ.game && RJ.game.mode && RJ.game.mode.player;
  /** What a click at a screen point means: a mark within reach, else the name under the pointer, else nothing (= that exact
   *  spot). hits is filled by draw(): every mark, and the box of every name as it was really drawn. */
  let hits = [], over = null, found = null, find = null;
  function placeAt(sx, sy, reach) {
    let best = null, bd = reach || 16;
    for (const h of hits) { const d = Math.hypot(h.x - sx, h.y - sy); if (d < bd) { bd = d; best = h.place; } }
    if (best && bd < 6) return best; // right on a mark; a name that runs past somebody else's mark still means its own place
    for (const h of hits) if (h.box && sx >= h.box.x - 3 && sx <= h.box.x + h.box.w + 3 && sy >= h.box.y - 2 && sy <= h.box.y + h.box.h + 2) return h.place;
    return best;
  }
  /** Move the map so that a place and you are both on it (only the place when you are very far apart). */
  N.show = function (p) {
    const pl = player(), a = pl ? pl.pos : p, d = Math.hypot(a.x - p.x, a.z - p.z), portrait = innerHeight / innerWidth;
    view.cx = (a.x + p.x) / 2; view.cz = (a.z + p.z) / 2; view.span = RJ.clamp(Math.max(Math.abs(a.x - p.x) * Math.min(1, portrait), Math.abs(a.z - p.z) * Math.min(1, 1 / portrait), d * 0.5) * 1.9, 9000, 600000);
    if (innerWidth > 900) view.cx -= 150 * mpp(); // the search list covers the left edge
    requestTerrain();
  };
  function size() { const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const mpp = () => view.span / Math.min(innerWidth, innerHeight); // metres per CSS pixel
  const toWorld = (sx, sy) => ({ x: view.cx + (sx - innerWidth / 2) * mpp(), z: view.cz + (sy - innerHeight / 2) * mpp() });
  const toScreen = (x, z) => ({ x: innerWidth / 2 + (x - view.cx) / mpp(), y: innerHeight / 2 + (z - view.cz) / mpp() });

  /* ---------------- terrain image: sampled progressively so opening the map never stalls a frame ----------------
     Two passes: a coarse image appears at once, then a sharp one (about 3x finer) fills in over it a few rows a frame.
     Colours follow the world's own fields: forest, desert, canyon rock, bare cliffs, snow and ice, shallow and deep
     water, with relief shading lit from the north-west and crisp coastlines. */
  let coarse = null, fine = null, prev = null; // prev: the last picture, shown until the new one covers it
  const pool = [];
  function canvas() { let c = pool.find((q) => ![coarse, fine, prev].some((J) => J && J.cv === q)); if (!c) { c = document.createElement("canvas"); c.c2 = c.getContext("2d"); pool.push(c); } return c; }
  function makeJob(gw) {
    const cvs = canvas(), c2 = cvs.c2;
    const gh = Math.max(1, Math.round(gw * innerHeight / innerWidth)), step = mpp() * innerWidth / gw;
    cvs.width = gw; cvs.height = gh;
    return { gw, gh, step, x0: view.cx - innerWidth / 2 * mpp(), z0: view.cz - innerHeight / 2 * mpp(), row: 0, done: 0,
      F: new Array(gw * (gh + 1)), img: c2.createImageData(gw, gh), cv: cvs, cx: c2 };
  }
  function requestTerrain() {
    if (fine && fine.done > fine.gh * 0.6) prev = fine; else if (coarse && coarse.done >= coarse.gh) prev = coarse;
    coarse = fine = null; coarse = makeJob(Math.round(RJ.clamp(innerWidth / 4, 120, 320)));
    job = coarse;
  }
  const mix = (c, d, t) => { c[0] += (d[0] - c[0]) * t; c[1] += (d[1] - c[1]) * t; c[2] += (d[2] - c[2]) * t; };
  const C = { grass: [98, 132, 70], lush: [70, 118, 58], forest: [38, 72, 40], dry: [196, 170, 118], canyon: [176, 104, 70],
    rock: [124, 116, 108], dark: [78, 72, 68], snow: [240, 244, 250], ice: [214, 232, 246], city: [150, 148, 144], sand: [214, 200, 156],
    shallow: [70, 168, 178], sea: [34, 90, 140], deep: [14, 40, 84], lake: [48, 112, 150] };
  function colour(J, i, j) {
    const gw = J.gw, F = J.F, f = F[j * gw + i];
    const fl = F[j * gw + Math.max(0, i - 1)], fr = F[j * gw + Math.min(gw - 1, i + 1)];
    const fu = F[Math.max(0, j - 1) * gw + i], fd = F[(j + 1) * gw + i] || f;
    const dx = (fr.h - fl.h) / (2 * J.step), dz = (fd.h - fu.h) / (2 * J.step), slope = Math.hypot(dx, dz);
    const c = [0, 0, 0];
    if (f.wet) {
      if (f.lake) { c[0] = C.lake[0]; c[1] = C.lake[1]; c[2] = C.lake[2]; }
      else { const d = RJ.clamp(-f.h / 900, 0, 1); c[0] = C.shallow[0]; c[1] = C.shallow[1]; c[2] = C.shallow[2]; mix(c, C.sea, RJ.smooth(0.0, 0.12, d)); mix(c, C.deep, RJ.smooth(0.15, 1, d)); }
      // coastline: a fine dark edge where water meets land
      if (!fl.wet || !fr.wet || !fu.wet || !fd.wet) { c[0] *= 0.62; c[1] *= 0.66; c[2] *= 0.7; }
      return c;
    }
    c[0] = C.grass[0]; c[1] = C.grass[1]; c[2] = C.grass[2];
    mix(c, C.lush, RJ.clamp(f.forest * 0.6, 0, 1));
    mix(c, C.dry, RJ.clamp(Math.max(f.dry * 1.3, (f.vld || 0) * 0.85), 0, 1));
    mix(c, C.forest, RJ.clamp((f.forest - 0.25) * 1.4, 0, 0.9) * (1 - RJ.smooth(1900, 2400, f.h)));
    mix(c, C.canyon, RJ.clamp(f.canyon, 0, 1) * 0.8);
    if (f.h < 6) mix(c, C.sand, 0.55);
    mix(c, C.rock, RJ.clamp(RJ.smooth(0.35, 0.9, slope) + RJ.smooth(2100, 2900, f.h) * 0.7 + (f.rocky || 0) * 0.3, 0, 1));
    mix(c, C.dark, RJ.clamp(f.ash, 0, 1) * 0.85 + RJ.smooth(1.1, 2.2, slope) * 0.2);
    const snow = Math.max(RJ.smooth(2500, 3300, f.h), f.snowZ * RJ.smooth(400, 1400, f.h), f.glac || 0, f.snw || 0) * (1 - RJ.smooth(0.7, 1.25, slope));
    mix(c, f.glac > 0.5 ? C.ice : C.snow, RJ.clamp(snow, 0, 1));
    mix(c, C.city, RJ.clamp(Math.max(f.urban || 0, f.nyc || 0, f.sf || 0), 0, 1) * 0.75);
    // relief: lit from the north-west, exaggerated a little when zoomed out so ranges still read
    const ex = RJ.clamp(J.step / 60, 1.2, 4), nx = -dx * ex, nz = -dz * ex, nl = Math.hypot(nx, 1, nz);
    const lit = (nx * -0.55 + 1 * 0.62 + nz * -0.55) / nl / 0.62;
    const sh = RJ.clamp(0.52 + 0.55 * lit, 0.5, 1.25);
    c[0] *= sh; c[1] *= sh; c[2] *= sh;
    return c;
  }
  function sampleRow(J, j) {
    const gen = RJ.world.gen, z = J.z0 + (j + 0.5) * J.step;
    for (let i = 0; i < J.gw; i++) {
      const f = gen.fields(J.x0 + (i + 0.5) * J.step, z);
      J.F[j * J.gw + i] = { h: f.h, wet: f.h < 0.5 || (f.wl > -1e8 && f.wl > f.h) ? 1 : 0, lake: f.h >= 0.5 && f.wl > -1e8 && f.wl > f.h,
        forest: f.forest, dry: f.dry, canyon: f.canyon, ash: f.ash, snowZ: f.snowZ, glac: f.glac, snw: f.snw, vld: f.vld, rocky: f.rocky, urban: f.urban, nyc: f.nyc, sf: f.sf };
    }
  }
  function workTerrain(budget) {
    const t0 = performance.now();
    while (performance.now() - t0 < budget) {
      const J = job; if (!J) return;
      if (J.row < J.gh) { sampleRow(J, J.row); J.row++; }
      // colour the row above once its lower neighbour exists (central differences for the shading)
      while (J.done < J.gh && (J.done < J.row - 1 || J.row >= J.gh)) {
        const j = J.done, d = J.img.data;
        for (let i = 0; i < J.gw; i++) { const c = colour(J, i, j), o = (j * J.gw + i) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = 255; }
        J.done++;
      }
      if (J.done >= J.gh) {
        J.cx.putImageData(J.img, 0, 0); J.put = J.done;
        if (J === coarse && !fine) { fine = makeJob(Math.round(RJ.clamp(innerWidth / 1.4, 320, 1100))); job = fine; prev = null; }
        else { job = null; return; }
      }
    }
    if (job && job.done > (job.put || 0)) { job.cx.putImageData(job.img, 0, 0, 0, job.put || 0, job.gw, job.done - (job.put || 0)); job.put = job.done; }
  }

  function draw() {
    const W = innerWidth, H = innerHeight;
    ctx.fillStyle = "#0b1016"; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    for (const J of [prev, coarse, fine]) {
      if (!J || !J.done) continue;
      const a = toScreen(J.x0, J.z0), k = J.step / mpp();
      ctx.drawImage(J.cv, 0, 0, J.gw, J.done, a.x, a.y, J.gw * k, J.done * k);
    }
    // grid every 10 miles (or 2 when zoomed in)
    const gs = view.span > 150000 ? 50 * MI : view.span > 30000 ? 10 * MI : 2 * MI;
    ctx.strokeStyle = "rgba(255,255,255,0.08)"; ctx.lineWidth = 1;
    const tl = toWorld(0, 0), br = toWorld(W, H);
    ctx.beginPath();
    for (let x = Math.ceil(tl.x / gs) * gs; x < br.x; x += gs) { const p = toScreen(x, 0); ctx.moveTo(p.x, 0); ctx.lineTo(p.x, H); }
    for (let z = Math.ceil(tl.z / gs) * gs; z < br.z; z += gs) { const p = toScreen(0, z); ctx.moveTo(0, p.y); ctx.lineTo(W, p.y); }
    ctx.stroke();
    // places: the destination and what the pointer or the search is on first, then cities and landmarks, then villages and farms;
    // outlined labels, and no label drawn over another
    const marks = [], lit = (id) => (found ? found.has(id) : true); hits = [];
    for (const q of RJ.places ? RJ.places.all() : []) {
      if (q.group) continue; // "the nearest windmill" has no spot of its own
      const p = toScreen(q.x, q.z);
      if (p.x < -60 || p.y < -60 || p.x > W + 60 || p.y > H + 60) continue;
      const city = !q.apt && q.big && (q.icon === "city" || q.id === "leaf"), on = (over && over.id === q.id) || (N.wp && N.wp.id === q.id), h = { x: p.x, y: p.y, place: q, box: null }; hits.push(h);
      marks.push({ p, h, q, name: q.name, on, dim: !lit(q.id), big: city, rank: (on ? 8 : 0) + (found && lit(q.id) ? 4 : 0) + (city ? 2 : q.big ? 1 : 0) });
    }
    if (over && over.group) { const p = toScreen(over.x, over.z); marks.push({ p, h: {}, q: over, name: over.name, on: true, big: false, rank: 9 }); }
    marks.sort((m1, m2) => m2.rank - m1.rank);
    if (RJ.airports) RJ.airports.mapDraw(ctx, toScreen, mpp(), W, H); // runways under the names
    const boxes = [], hit = (r) => boxes.some((q) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);
    ctx.textAlign = "left"; ctx.lineJoin = "round";
    for (const m of marks) {
      const port = !!m.q.apt;
      ctx.globalAlpha = m.dim && !m.on ? 0.28 : 1;
      // the dot always shows; the name only where there's room for it
      if (!port) {
        ctx.fillStyle = m.big ? "#ffcf5a" : "#ffe3a3"; ctx.strokeStyle = "rgba(10,8,4,0.85)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(m.p.x, m.p.y, m.big ? 5.5 : m.q.big ? 4.5 : 3.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // names after all the dots, so no dot sits on a letter
    for (const m of marks) {
      const fs = m.big ? 15 : 12, port = !!m.q.apt, dy = port ? 14 : 0;
      ctx.font = `${m.big || m.on ? 700 : 600} ${fs}px system-ui, sans-serif`;
      const w = ctx.measureText(m.name).width, r = { x: m.p.x + 8, y: m.p.y - fs * 0.75 + dy, w: w + 4, h: fs + 4 };
      if (m.on || (found && !m.dim)) { ctx.strokeStyle = m.on ? "#fff" : "#ffb81c"; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(m.p.x, m.p.y, m.on ? 11 : 9, 0, Math.PI * 2); ctx.stroke(); }
      if ((m.dim && !m.on) || (!m.on && hit(r))) continue;
      boxes.push(r); m.h.box = r;
      ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(8,12,16,0.85)"; ctx.strokeText(m.name, m.p.x + 9, m.p.y + fs * 0.35 + dy);
      ctx.fillStyle = m.on ? "#ffffff" : port ? "#cdeeff" : m.big ? "#fff6dc" : "#f2ead8"; ctx.fillText(m.name, m.p.x + 9, m.p.y + fs * 0.35 + dy);
    }
    const pl = player();
    // waypoint + route line
    if (N.wp) {
      const w = toScreen(N.wp.x, N.wp.z);
      if (pl) { const p = toScreen(pl.pos.x, pl.pos.z); ctx.strokeStyle = "#ffb81c"; ctx.setLineDash([8, 6]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(w.x, w.y); ctx.stroke(); ctx.setLineDash([]); }
      ctx.fillStyle = "#ffb81c"; ctx.strokeStyle = "#1a1206"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w.x, w.y - 12); ctx.lineTo(w.x + 9, w.y); ctx.lineTo(w.x, w.y + 12); ctx.lineTo(w.x - 9, w.y); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    // the player: arrow along the heading
    if (pl) {
      const p = toScreen(pl.pos.x, pl.pos.z), a = Math.atan2(pl.fwd.x, -pl.fwd.z);
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(a);
      ctx.fillStyle = "#8dffb0"; ctx.strokeStyle = "#062010"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(9, 10); ctx.lineTo(0, 5); ctx.lineTo(-9, 10); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    // scale bar
    const bar = gs / mpp();
    ctx.fillStyle = "rgba(8,12,16,0.6)"; ctx.fillRect(12, H - 52, bar + 16, 34);
    ctx.fillStyle = "#e8f2ff"; ctx.fillRect(20, H - 28, bar, 3); ctx.fillRect(20, H - 33, 2, 8); ctx.fillRect(20 + bar - 2, H - 33, 2, 8);
    ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "left"; ctx.fillText(`${Math.round(gs / MI)} mi`, 20, H - 38);
    // north arrow
    ctx.save(); ctx.translate(W - 34, 78);
    ctx.fillStyle = "rgba(8,12,16,0.6)"; ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#ff6a5a"; ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(6, 2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#e8f2ff"; ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(6, 2); ctx.lineTo(-6, 2); ctx.closePath(); ctx.fill();
    ctx.font = "700 10px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#fff"; ctx.fillText("N", 0, -22 + 30 - 30);
    ctx.restore(); ctx.textAlign = "left";
    $("map-info").textContent = info(pl); $("map-fly").hidden = !N.wp || !pl;
    $("map-ap").textContent = `AUTOPILOT: ${N.auto ? "ON" : "OFF"}`;
    $("map-ap").classList.toggle("on", N.auto);
  }
  const fmtT = (s) => { if (!isFinite(s)) return "--:--"; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`; };
  const fmtD = (m) => RJ.distTxt(m), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  function wpInfo(pl) {
    if (!N.wp || !pl) return null;
    const dx = N.wp.x - pl.pos.x, dz = N.wp.z - pl.pos.z, d = Math.hypot(dx, dz);
    const gs = Math.hypot(pl.vel.x, pl.vel.z), to = Math.atan2(dx, -dz);
    const brg = (to / RJ.DEG + 360) % 360;
    // rel: how far to turn from where you are really going (+ = right). Straight behind you either side will do: stay with one
    const rel0 = wrap(to - (gs > 20 ? Math.atan2(pl.vel.x, -pl.vel.z) : Math.atan2(pl.fwd.x, -pl.fwd.z)));
    if (Math.abs(rel0) < 2.8 || !N.wp.side) N.wp.side = rel0 < 0 ? -1 : 1;
    const rel = Math.abs(rel0) < 2.8 ? rel0 : N.wp.side * Math.abs(rel0);
    // time to go: the turn is flown first (at about 3 g), then the straight line
    const turn = Math.abs(rel) > 0.35 ? Math.abs(rel) * Math.max(gs, 60) / 28 : 0;
    return { d, eta: gs > 20 ? d / gs + turn : Infinity, brg, dx, dz, rel };
  }
  /** Which way to turn, in words. */
  function turnTxt(rel) {
    const a = Math.round(Math.abs(rel) / RJ.DEG), s = rel < 0 ? "LEFT" : "RIGHT";
    return a < 5 ? "STRAIGHT AHEAD" : a < 20 ? `A LITTLE ${s} ${a}°` : a > 150 ? `BEHIND YOU · TURN ${s}` : `TURN ${s} ${Math.round(a / 5) * 5}°`;
  }
  function info(pl) {
    const w = wpInfo(pl);
    if (!w) return "Search for a place or click the map to go somewhere.";
    const fly = pl.state === "flying";
    return `${N.wp.name || "Map point"} · ${fmtD(w.d)} ${COMPASS[Math.round(w.brg / 45) % 8]}${fly ? ` · ${turnTxt(w.rel).toLowerCase()}` : ""}${fly && isFinite(w.eta) ? ` · about ${fmtT(w.eta)}` : ""}`;
  }

  N._work = (ms) => workTerrain(ms); N._busy = () => !!job; N._draw = () => draw(); N._at = (x, y) => placeAt(x, y); N._hits = () => hits; N._info = (pl) => wpInfo(pl); // tests: drive the map directly
  /* ---------------- API ---------------- */
  N.toggle = function (on) {
    build();
    N.open = on != null ? on : !N.open;
    $("map").hidden = !N.open;
    if (!N.open) { if (find) find.el.classList.remove("open"); if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); N.hold = null; }
    if (N.open) {
      size(); over = null; if (find) find.open();
      const p = player();
      if (p) { view.cx = p.pos.x; view.cz = p.pos.z; }
      requestTerrain();
      const loop = () => { if (!N.open) return; workTerrain(8); draw(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  };
  /** Go to a spot. name and o (y: height of the place's mark, id, r: its size) come with a place; a bare spot has neither. */
  N.setWaypoint = function (x, z, name, o) {
    N.wp = Object.assign({ x, z, name: name || null }, o);
    const pl = player(), w = wpInfo(pl), dir = w && COMPASS[Math.round(w.brg / 45) % 8];
    RJ.ui.flash(name ? name.toUpperCase() : "DESTINATION SET", w ? `${fmtD(w.d)} ${dir} · ${turnTxt(w.rel).toLowerCase()}` : null, 1.6);
    if (RJ.audio.beep) RJ.audio.beep(880, 0.12, 0.06);
    if (RJ.companion && w) RJ.companion.say(`${name ? `Setting course for ${name}` : "Course set"}, ${w.d < MI ? "just" : `${Math.round(w.d / MI)} ${Math.round(w.d / MI) === 1 ? "mile" : "miles"}`} to the ${dir}.${N.auto ? " Autopilot is taking us there." : ""}`, 2);
  };
  N.clear = function () { N.wp = null; if (N.auto) N.auto = false; if (RJ.airports) RJ.airports.sel = null; if (marker) marker.visible = false; RJ.ui.flash("DESTINATION CLEARED", null, 0.8); };
  N.reset = function () { N.wp = null; N.auto = false; if (RJ.airports) { RJ.airports.sel = null; RJ.airports.reset(); } if (marker) marker.visible = false; if (N.open) N.toggle(false); };
  N.toggleAuto = function (pl) {
    if (!pl) return;
    const md = pl.spec.flight.model;
    if (md === "car" || md === "bike") { RJ.ui.flash("NO AUTOPILOT", "Aircraft only", 0.9); return; }
    if (!N.wp && !N.auto) { RJ.ui.flash("PICK A PLACE FIRST", "Open the map (M), then search or click", 1.1); return; }
    if (pl.state !== "flying" && !N.auto) { RJ.ui.flash("TAKE OFF FIRST", null, 0.9); return; }
    N.auto = !N.auto;
    N.alt = Math.max(pl.pos.y, RJ.world.ground(pl.pos.x, pl.pos.z) + 450); N.out = null; N.wp0 = null;
    RJ.ui.flash(N.auto ? "AUTOPILOT ON" : "AUTOPILOT OFF", N.auto ? "Move the stick to take over" : null, 1);
  };

  /** Autopilot: overrides the stick after the controls are read. */
  N.control = function (pl, dt) {
    const inp = pl.input;
    if (!N.auto) {
      // looking at the map or typing a place name in Free Flight: with the stick let go, hold this heading and stay off the ground
      const m = RJ.game.mode, F = pl.spec.flight;
      if (!N.open || !m || m.kind !== "free" || m.act || F.model || pl.state !== "flying" || !pl.alive || Math.abs(inp.pitch) > 0.1 || Math.abs(inp.roll) > 0.1) { N.hold = null; return; }
      if (!N.hold) N.hold = { hdg: Math.atan2(pl.vel.x, -pl.vel.z), alt: Math.max(pl.pos.y, RJ.world.ground(pl.pos.x, pl.pos.z) + 250) };
      steer(pl, wrap(N.hold.hdg - Math.atan2(pl.fwd.x, -pl.fwd.z)), Math.max(N.hold.alt, groundAhead(pl) + 250));
      return;
    }
    if (!N.wp || !pl.alive || pl.state !== "flying") { N.auto = false; return; }
    if (Math.abs(inp.pitch) > 0.4 || Math.abs(inp.roll) > 0.4) { N.auto = false; RJ.ui.flash("AUTOPILOT OFF", "You have control", 0.9); return; }
    const w = wpInfo(pl), F = pl.spec.flight, v = Math.max(pl.speed, 20);
    const hdg = Math.atan2(pl.fwd.x, -pl.fwd.z);
    let err = wrap(Math.atan2(w.dx, -w.dz) - hdg); // + = turn right
    if (Math.abs(err) > 2.8) err = N.wp.side * Math.abs(err); // straight behind: keep turning the way the turn began
    // terrain-following: hold the engage altitude, or clear the highest ground ahead by 350 m
    const gmax = groundAhead(pl);
    // a place is to be seen: come down in time to pass 300 m over its highest point (about 1 down for 7 along)
    let cruise = N.alt;
    if (N.wp.y != null && !F.model) { const over = N.wp.y + 300, room = Math.max(0, w.d - v * 8) / 7; if (cruise > over + room) cruise = over + room; }
    const altT = Math.max(cruise, gmax + 350, RJ.world.ground(pl.pos.x, pl.pos.z) + 250);
    if (F.model === "heli") {
      // helicopters fly low: clear the ground ahead by 150 m instead of holding the engage altitude
      const altH = Math.max(gmax + 150, RJ.world.ground(pl.pos.x, pl.pos.z) + 120);
      inp.yaw = RJ.clamp(err * 2.2, -1, 1); inp.roll = 0;
      // climb to a safe height first, then nose down and go
      inp.pitch = pl.pos.y > altH - 80 && pl.agl > 50 ? (Math.abs(err) < 0.5 ? 0.85 : 0.15) : 0;
      inp.thrAbs = RJ.clamp(0.5 + (altH - pl.pos.y) * 0.012, 0.15, 1);
      return;
    }
    if (F.model === "space") {
      // point the nose straight at the climb/turn target (no lift to bank against)
      const tgt = new THREE.Vector3(w.dx, 0, w.dz).normalize();
      tgt.y = RJ.clamp((altT - pl.pos.y) / Math.max(v * 3, 600), -0.5, 0.5);
      tgt.normalize();
      const local = tgt.applyQuaternion(pl.q.clone().invert());
      inp.pitch = RJ.clamp(local.y * 4, -1, 1);
      inp.yaw = RJ.clamp(local.x * 4, -1, 1);
      inp.roll = RJ.clamp(-pl.bank * 2, -1, 1);
      return;
    }
    // a spot inside the turning circle can't be reached by turning: fly on until there is room, then turn
    // (asked once for a new destination, and again after a full circle that didn't get there)
    const R = v * v / (9.81 * Math.tan(bankMax(pl))), side = Math.abs(w.d * Math.sin(err)), room = Math.hypot(side - R, w.d * Math.cos(err)) / R;
    if (N.wp0 !== N.wp) { N.wp0 = N.wp; N.round = 0; N.lastH = hdg; N.out = Math.abs(err) > 0.3 && room < 1.15; }
    N.round += Math.abs(wrap(hdg - N.lastH)); N.lastH = hdg; if (Math.abs(err) < 0.3) N.round = 0;
    if (N.round > 6) { N.round = 0; N.out = true; }
    if (N.out && (room > 1.35 || Math.abs(err) < 0.2)) { N.out = false; N.round = 0; }
    steer(pl, N.out ? 0 : err, altT);
  };
  /** The highest ground on the way the nose points, up to 20 seconds ahead. */
  function groundAhead(pl) {
    const v = Math.max(pl.speed, 20); let g = 0;
    for (const t of [1, 3, 6, 12, 20]) { const d = Math.min(v * t, 30000); g = Math.max(g, RJ.world.ground(pl.pos.x + pl.fwd.x * d, pl.pos.z + pl.fwd.z * d)); }
    return g;
  }
  /** The steepest bank this aircraft can hold level at its speed and height: a heavy or slow jet that banks like a fighter falls out
   *  of the sky (a B-52 and a slow SR-71 did). */
  const stallAt = (pl) => (pl.spec.flight.vstall || 50) * 1.08 / Math.sqrt(Math.max(RJ.rho(pl.pos.y), 0.02));
  function bankMax(pl) { const F = pl.spec.flight, s = pl.speed / stallAt(pl), n = Math.min((F.gmax || 4) * 0.6, s * s * 0.62); return RJ.clamp(Math.acos(1 / Math.max(n, 1.06)), s > 1.45 ? 0.5 : 0.34, 1.2); }
  /** Fixed-wing: bank towards err (radians, + = right), pitch for the climb rate that brings altitude altT, power when slow. */
  function steer(pl, err, altT) {
    const inp = pl.input, v = Math.max(pl.speed, 20), top = bankMax(pl), slow = v / stallAt(pl);
    const vsT = RJ.clamp((altT - pl.pos.y) * 0.12, -0.2 * v, (slow < 1.5 ? 0.06 : 0.25) * v), sink = RJ.clamp((vsT - pl.vel.y - 12) / 30, 0, 1); // losing height in the turn: less bank
    const bankD = RJ.clamp(err * 2.6, -top, top) * (1 - 0.7 * sink);
    inp.roll = RJ.clamp((bankD - pl.bank) * 2.2, -1, 1);
    inp.pitch = RJ.clamp((vsT - pl.vel.y) / Math.max(25, v * 0.15) + Math.abs(pl.bank) * 0.25, -0.7, 0.8);
    inp.yaw = 0;
    if (slow < 1.7) { inp.thrAbs = 1; inp.thr = 1; } // nobody is minding the throttle
  }

  /** Per frame: the 3D marker and the arrival check. */
  N.update = function (pl, cam, dt) {
    if (!N.wp || !pl) { if (marker) marker.visible = false; return; }
    if (!marker) {
      marker = new THREE.Group();
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb81c, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      beam.geometry.translate(0, 0.5, 0);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 6, 48), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      ring.rotation.x = Math.PI / 2;
      marker.add(beam, ring); marker.userData = { beam, ring };
      for (const m of [beam, ring]) { m.frustumCulled = false; m.layers.enable(RJ.world.BACK); }
      RJ.scene.add(marker);
    }
    const g = RJ.world.ground(N.wp.x, N.wp.z);
    const d = Math.hypot(N.wp.x - cam.position.x, N.wp.z - cam.position.z);
    marker.visible = true;
    marker.position.set(N.wp.x, g, N.wp.z);
    const r = RJ.clamp(d * 0.005, 6, 600);
    marker.userData.beam.scale.set(r, 9000, r);
    marker.userData.ring.scale.setScalar(r * 6);
    marker.userData.ring.position.y = 3;
    marker.userData.beam.material.opacity = (0.25 + 0.15 * Math.sin(performance.now() / 300)) * RJ.clamp(d / 2500, 0.25, 1); // close up, the place itself is what you came to see
    // there: over the spot, or just past the nearest you will get to it. Miss it by more and the directions bring you back round
    const w = wpInfo(pl), wp = N.wp, name = wp.name;
    wp.min = Math.min(wp.min == null ? Infinity : wp.min, w.d);
    const pass = Math.max(450, pl.speed * 1.2, Math.min(2500, (wp.r || 0) * 0.3), N.auto && !pl.spec.flight.model ? pl.speed * pl.speed / (9.81 * Math.tan(bankMax(pl))) * 0.12 : 0); // (a bomber on autopilot needs miles to turn)
    if (wp.gate && !N.auto) return; // a race sets the next gate itself, every frame: no "you are here" at each one
    if (pl.alive && (w.d < Math.max(120, pl.speed * 0.5) || (wp.min < pass && w.d > wp.min + 25))) {
      N.wp = null; marker.visible = false;
      const wasAuto = N.auto; N.auto = false;
      RJ.ui.flash(name ? name.toUpperCase() : "YOU'RE THERE", name ? `You're here${wasAuto ? " · autopilot off, you have control" : ""}` : wasAuto ? "Autopilot off · you have control" : null, 2);
      if (RJ.audio.discover) RJ.audio.discover();
      if (RJ.companion) RJ.companion.say(wasAuto ? `We've arrived${name ? ` at ${name}` : ""}. Autopilot disengaged, you have control.` : `${name || "Your spot"}, right below. Nice flying.`, 2);
    }
  };
  /** High ground on the straight line to the destination: how high to climb to clear it, or 0. Two samples a frame. */
  const RIDGE = { n: 24, i: 0, h: new Float32Array(24), wp: null };
  function ridge(pl, w) {
    const L = Math.min(w.d - 1200, Math.max(6000, pl.speed * 40)); if (RIDGE.wp !== N.wp) { RIDGE.wp = N.wp; RIDGE.h.fill(0); RIDGE.i = 0; }
    if (L < 1500 || Math.abs(w.rel) > 0.8) return 0;
    for (let k = 0; k < 2; k++) { const i = RIDGE.i = (RIDGE.i + 1) % RIDGE.n, s = (i + 1.5) / (RIDGE.n + 0.5) * L / w.d; RIDGE.h[i] = RJ.world.ground(pl.pos.x + w.dx * s, pl.pos.z + w.dz * s); }
    let top = 0; for (const h of RIDGE.h) if (h > top) top = h;
    return top + 40 > pl.pos.y ? Math.ceil((top + 150) * 3.28084 / 500) * 500 : 0;
  }

  /** HUD: where the destination is and what to do. Name, distance and time with the turn to make under the heading tape; a
   *  diamond over the place itself while it is on the screen; otherwise an arrow on the side to turn to. */
  const hR = new THREE.Vector3(), hU = new THREE.Vector3(), hF = new THREE.Vector3(), hP = new THREE.Vector3();
  N.hud = function (x, h) {
    const pl = h.pl, w = wpInfo(pl), top = h.W < 700 && h.Hh > h.W ? 224 : Math.max(78, h.Hh * 0.12) + 48; // (upright phone: below the event panel)
    if (!w) { if (N.auto) h.text("AUTOPILOT", h.W / 2, top, "center", 13); return; }
    const y = N.wp.y != null ? N.wp.y : Math.max(0, RJ.world.ground(N.wp.x, N.wp.z)) + 60;
    const p = h.proj(hP.set(N.wp.x, y, N.wp.z), h.cam), name = (N.wp.name || (N.wp.gate ? "Next gate" : "Map point")).toUpperCase(), DEG = RJ.DEG;
    x.save();
    x.strokeStyle = "#ffb81c"; x.fillStyle = "#ffb81c"; x.lineWidth = 2;
    if (p.on) {
      x.beginPath(); x.moveTo(p.x, p.y - 11); x.lineTo(p.x + 9, p.y); x.lineTo(p.x, p.y + 11); x.lineTo(p.x - 9, p.y); x.closePath(); x.stroke();
      if (p.y > top + 40) { h.text(name, p.x, p.y - 18, "center", 12); h.text(fmtD(w.d), p.x, p.y + 26, "center", 12); }
    } else {
      // Level with the horizon and measured from the way you fly, so it always lies on the side to turn to, also for a place
      // behind you. (It used to be mirrored for anything behind, and sent you the wrong way round.)
      const a0 = Math.abs(w.rel), el = Math.atan2(y - pl.pos.y, w.d), climb = Math.asin(RJ.clamp(pl.vel.y / Math.max(pl.speed, 1), -1, 1));
      const ax = a0 < Math.PI / 2 ? Math.sin(w.rel) : Math.sign(w.rel), up = Math.sin(el - climb) * Math.max(0, Math.cos(w.rel));
      const e = h.cam.matrixWorld.elements; hF.set(-e[8], -e[9], -e[10]); hR.set(-hF.z, 0, hF.x); if (hR.lengthSq() < 0.01) hR.set(e[0], e[1], e[2]); hR.normalize(); hU.crossVectors(hR, hF);
      const px = (v) => v.x * e[0] + v.y * e[1] + v.z * e[2], py = (v) => v.x * e[4] + v.y * e[5] + v.z * e[6];
      const sx = ax * px(hR) + up * px(hU), sy = -(ax * py(hR) + up * py(hU)), a = Math.atan2(sy, sx), R = Math.min(h.W, h.Hh) * 0.3;
      const cx = h.W / 2 + Math.cos(a) * R, cy = h.Hh / 2 + Math.sin(a) * R;
      x.save(); x.translate(cx, cy); x.rotate(a); x.lineJoin = "round";
      x.beginPath(); x.moveTo(24, 0); x.lineTo(-12, -15); x.lineTo(-5, 0); x.lineTo(-12, 15); x.closePath(); x.lineWidth = 5; x.strokeStyle = "rgba(0,0,0,0.45)"; x.stroke(); x.fill();
      x.restore();
    }
    const climbTo = pl.state === "flying" && !N.auto ? ridge(pl, w) : 0, below = pl.pos.y - y;
    h.text(`${name} · ${fmtD(w.d)}${isFinite(w.eta) ? ` · ${fmtT(w.eta)}` : ""}`, h.W / 2, top, "center", 15);
    h.text(N.auto ? "AUTOPILOT" : climbTo ? `HIGH GROUND AHEAD · CLIMB TO ${RJ.fmtInt(climbTo)} FT` : Math.abs(w.rel) < 5 * DEG && below > 900 && w.d < below * 4 ? `STRAIGHT AHEAD · ${RJ.fmtInt(Math.round(below * 3.28084 / 500) * 500)} FT BELOW YOU` : turnTxt(w.rel), h.W / 2, top + 18, "center", 13);
    x.restore();
  };
  /** For the heading tape and the radar: bearing of the destination in degrees, or null. */
  N.bearing = function (pl) { const w = wpInfo(pl); return w ? w.brg : null; };
})(window.RJ);

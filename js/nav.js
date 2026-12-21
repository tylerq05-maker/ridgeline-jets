/* Ridgeline Jets — full-screen map, waypoints and autopilot.
 * M opens the map: shaded terrain generated from the same height function as the world, landmarks, your live
 * position and heading. Click to set a waypoint; the HUD then points to it with distance and ETA, a beam marks it
 * in the world, and L engages an autopilot that flies there with terrain clearance. */
(function (RJ) {
  "use strict";
  const N = (RJ.nav = { wp: null, auto: false, open: false });
  const $ = (id) => document.getElementById(id);
  const MI = 1609.344, MPH = 2.23694;
  const view = { cx: 0, cz: 0, span: 80000 };
  let cv, ctx, terr, tctx, job = null, marker = null;

  /* ---------------- overlay ---------------- */
  function build() {
    if ($("map")) return;
    const d = document.createElement("div");
    d.id = "map"; d.hidden = true;
    d.innerHTML = '<canvas id="map-cv"></canvas>' +
      '<div class="map-bar"><b>MAP</b><span class="map-hint">Click to set a waypoint (click an airport to fly its approach) · drag to pan · scroll to zoom</span>' +
      '<span class="map-sp"></span><button class="tool" id="map-me">CENTER</button><button class="tool" id="map-clear">CLEAR WAYPOINT</button>' +
      '<button class="tool" id="map-ap">AUTOPILOT: OFF</button><button class="tool" id="map-close">CLOSE (M)</button></div>' +
      '<div class="map-info" id="map-info"></div>';
    document.body.appendChild(d);
    cv = $("map-cv"); ctx = cv.getContext("2d");
    terr = document.createElement("canvas"); tctx = terr.getContext("2d");
    $("map-close").onclick = () => N.toggle(false);
    $("map-clear").onclick = () => N.clear();
    $("map-me").onclick = () => { const p = player(); if (p) { view.cx = p.pos.x; view.cz = p.pos.z; requestTerrain(); } };
    $("map-ap").onclick = () => N.toggleAuto(player());
    let down = null;
    cv.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY, cx: view.cx, cz: view.cz, moved: false }; cv.setPointerCapture(e.pointerId); });
    cv.addEventListener("pointermove", (e) => {
      if (!down) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y;
      if (Math.hypot(dx, dy) > 6) down.moved = true;
      if (down.moved) { const m = mpp(); view.cx = down.cx - dx * m; view.cz = down.cz - dy * m; }
    });
    cv.addEventListener("pointerup", (e) => {
      if (!down) return;
      if (!down.moved) {
        const apt = RJ.airports && RJ.airports.mapHit(e.clientX, e.clientY, toScreen);
        if (apt) RJ.airports.select(apt); // an airport: waypoint over it plus approach guidance to its runway in use
        else { const w = toWorld(e.clientX, e.clientY); N.setWaypoint(w.x, w.z); }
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
  function size() { const dpr = Math.min(2, devicePixelRatio || 1); cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); }
  const mpp = () => view.span / Math.min(innerWidth, innerHeight); // metres per CSS pixel
  const toWorld = (sx, sy) => ({ x: view.cx + (sx - innerWidth / 2) * mpp(), z: view.cz + (sy - innerHeight / 2) * mpp() });
  const toScreen = (x, z) => ({ x: innerWidth / 2 + (x - view.cx) / mpp(), y: innerHeight / 2 + (z - view.cz) / mpp() });

  /* ---------------- terrain image: sampled progressively so opening the map never stalls a frame ----------------
     Two passes: a coarse image appears at once, then a sharp one (about 3x finer) fills in over it a few rows a frame.
     Colours follow the world's own fields: forest, desert, canyon rock, bare cliffs, snow and ice, shallow and deep
     water, with relief shading lit from the north-west and crisp coastlines. */
  let coarse = null, fine = null, fineCv = null, fineCtx = null;
  function makeJob(gw, cvs, c2) {
    const gh = Math.max(1, Math.round(gw * innerHeight / innerWidth)), step = mpp() * innerWidth / gw;
    cvs.width = gw; cvs.height = gh;
    return { gw, gh, step, x0: view.cx - innerWidth / 2 * mpp(), z0: view.cz - innerHeight / 2 * mpp(), row: 0, done: 0,
      F: new Array(gw * (gh + 1)), img: c2.createImageData(gw, gh), cv: cvs, cx: c2 };
  }
  function requestTerrain() {
    if (!fineCv) { fineCv = document.createElement("canvas"); fineCtx = fineCv.getContext("2d"); }
    coarse = makeJob(Math.round(RJ.clamp(innerWidth / 4, 120, 320)), terr, tctx);
    fine = null; job = coarse;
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
    mix(c, C.dry, RJ.clamp(f.dry * 1.3, 0, 1));
    mix(c, C.forest, RJ.clamp((f.forest - 0.25) * 1.4, 0, 0.9) * (1 - RJ.smooth(1900, 2400, f.h)));
    mix(c, C.canyon, RJ.clamp(f.canyon, 0, 1) * 0.8);
    if (f.h < 6) mix(c, C.sand, 0.55);
    mix(c, C.rock, RJ.clamp(RJ.smooth(0.35, 0.9, slope) + RJ.smooth(2100, 2900, f.h) * 0.7 + (f.rocky || 0) * 0.3, 0, 1));
    mix(c, C.dark, RJ.clamp(f.ash, 0, 1) * 0.85 + RJ.smooth(1.1, 2.2, slope) * 0.2);
    const snow = Math.max(RJ.smooth(2500, 3300, f.h), f.snowZ * RJ.smooth(400, 1400, f.h), f.glac || 0) * (1 - RJ.smooth(0.7, 1.25, slope));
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
        forest: f.forest, dry: f.dry, canyon: f.canyon, ash: f.ash, snowZ: f.snowZ, glac: f.glac, rocky: f.rocky, urban: f.urban, nyc: f.nyc, sf: f.sf };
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
        if (J === coarse && !fine) { fine = makeJob(Math.round(RJ.clamp(innerWidth / 1.4, 320, 1100)), fineCv, fineCtx); job = fine; }
        else { job = null; return; }
      }
    }
    if (job && job.done > (job.put || 0)) { job.cx.putImageData(job.img, 0, 0, 0, job.put || 0, job.gw, job.done - (job.put || 0)); job.put = job.done; }
  }

  function draw() {
    const W = innerWidth, H = innerHeight;
    ctx.fillStyle = "#0b1016"; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true;
    for (const J of [coarse, fine]) {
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
    // landmarks: cities first and larger, outlined labels, and no label drawn over another
    const marks = [], apNames = new Set(RJ.airports && RJ.airports.all ? RJ.airports.all().map((ap) => ap.name) : []);
    for (const lm of (RJ.atlas && RJ.atlas.list) || []) {
      const mk = lm.marker || (lm.s && { x: lm.s.x, z: lm.s.z });
      if (!mk || !lm.def || apNames.has(lm.def.name)) continue; // airports draw their own symbol and name
      const p = toScreen(mk.x, mk.z);
      if (p.x < -60 || p.y < -60 || p.x > W + 60 || p.y > H + 60) continue;
      marks.push({ p, name: lm.def.name, big: lm.def.icon === "city" || /city|york|francisco|village/i.test(lm.def.name) });
    }
    marks.sort((m1, m2) => m2.big - m1.big);
    const boxes = [], hit = (r) => boxes.some((q) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);
    ctx.textAlign = "left"; ctx.lineJoin = "round";
    for (const m of marks) {
      const fs = m.big ? 15 : 12;
      ctx.font = `${m.big ? 700 : 600} ${fs}px system-ui, sans-serif`;
      const w = ctx.measureText(m.name).width, r = { x: m.p.x + 8, y: m.p.y - fs * 0.75, w: w + 4, h: fs + 4 };
      // the dot always shows; the name only where there's room for it
      ctx.fillStyle = m.big ? "#ffcf5a" : "#ffe3a3"; ctx.strokeStyle = "rgba(10,8,4,0.85)"; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(m.p.x, m.p.y, m.big ? 5.5 : 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (hit(r)) continue;
      boxes.push(r);
      ctx.lineWidth = 3.5; ctx.strokeStyle = "rgba(8,12,16,0.85)"; ctx.strokeText(m.name, m.p.x + 9, m.p.y + fs * 0.35);
      ctx.fillStyle = m.big ? "#fff6dc" : "#f2ead8"; ctx.fillText(m.name, m.p.x + 9, m.p.y + fs * 0.35);
    }
    if (RJ.airports) RJ.airports.mapDraw(ctx, toScreen, mpp(), W, H);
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
    $("map-info").textContent = info(pl);
    $("map-ap").textContent = `AUTOPILOT: ${N.auto ? "ON" : "OFF"}`;
    $("map-ap").classList.toggle("on", N.auto);
  }
  const fmtT = (s) => { if (!isFinite(s)) return "--:--"; s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, ss = s % 60; return h ? `${h}:${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}` : `${m}:${String(ss).padStart(2, "0")}`; };
  const fmtD = (m) => (m < 0.5 * MI ? `${Math.round(m * 3.281)} ft` : `${(m / MI).toFixed(m < 10 * MI ? 1 : 0)} mi`);
  function wpInfo(pl) {
    if (!N.wp || !pl) return null;
    const dx = N.wp.x - pl.pos.x, dz = N.wp.z - pl.pos.z, d = Math.hypot(dx, dz);
    const gs = Math.hypot(pl.vel.x, pl.vel.z);
    const brg = (Math.atan2(dx, -dz) / RJ.DEG + 360) % 360;
    return { d, eta: gs > 1 ? d / gs : Infinity, brg, dx, dz };
  }
  function info(pl) {
    const w = wpInfo(pl);
    if (!w) return "No waypoint. Click the map to set one.";
    return `Waypoint ${fmtD(w.d)} · bearing ${String(Math.round(w.brg)).padStart(3, "0")}° · ETA ${fmtT(w.eta)} at ${Math.round(pl.speed * MPH)} mph`;
  }

  N._work = (ms) => workTerrain(ms); N._busy = () => !!job; // tests: drive the map's sampling directly
  /* ---------------- API ---------------- */
  N.toggle = function (on) {
    build();
    N.open = on != null ? on : !N.open;
    $("map").hidden = !N.open;
    if (N.open) {
      size();
      const p = player();
      if (p) { view.cx = p.pos.x; view.cz = p.pos.z; }
      requestTerrain();
      const loop = () => { if (!N.open) return; workTerrain(8); draw(); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
  };
  N.setWaypoint = function (x, z) {
    N.wp = { x, z };
    const pl = player(), w = wpInfo(pl);
    RJ.ui.flash("WAYPOINT SET", w ? `${fmtD(w.d)} · bearing ${String(Math.round(w.brg)).padStart(3, "0")}°` : null, 1.2);
    if (RJ.audio.beep) RJ.audio.beep(880, 0.12, 0.06);
    if (RJ.companion && w) RJ.companion.say(`Waypoint set, ${w.d < MI ? "just ahead" : `${Math.round(w.d / MI)} miles out`}, bearing ${String(Math.round(w.brg)).padStart(3, "0")}.${N.auto ? " Autopilot is taking us there." : ""}`, 2);
  };
  N.clear = function () { N.wp = null; if (N.auto) N.auto = false; if (RJ.airports) RJ.airports.sel = null; if (marker) marker.visible = false; RJ.ui.flash("WAYPOINT CLEARED", null, 0.8); };
  N.reset = function () { N.wp = null; N.auto = false; if (RJ.airports) { RJ.airports.sel = null; RJ.airports.reset(); } if (marker) marker.visible = false; if (N.open) N.toggle(false); };
  N.toggleAuto = function (pl) {
    if (!pl) return;
    const md = pl.spec.flight.model;
    if (md === "car" || md === "bike") { RJ.ui.flash("NO AUTOPILOT", "Aircraft only", 0.9); return; }
    if (!N.wp && !N.auto) { RJ.ui.flash("SET A WAYPOINT FIRST", "Open the map (M) and click", 1.1); return; }
    if (pl.state !== "flying" && !N.auto) { RJ.ui.flash("TAKE OFF FIRST", null, 0.9); return; }
    N.auto = !N.auto;
    N.alt = Math.max(pl.pos.y, RJ.world.ground(pl.pos.x, pl.pos.z) + 450);
    RJ.ui.flash(N.auto ? "AUTOPILOT ON" : "AUTOPILOT OFF", N.auto ? "Move the stick to take over" : null, 1);
  };

  /** Autopilot: overrides the stick after the controls are read. */
  N.control = function (pl, dt) {
    if (!N.auto) return;
    const inp = pl.input;
    if (!N.wp || !pl.alive || pl.state !== "flying") { N.auto = false; return; }
    if (Math.abs(inp.pitch) > 0.4 || Math.abs(inp.roll) > 0.4) { N.auto = false; RJ.ui.flash("AUTOPILOT OFF", "You have control", 0.9); return; }
    const w = wpInfo(pl), F = pl.spec.flight, v = Math.max(pl.speed, 20);
    const hdg = Math.atan2(pl.fwd.x, -pl.fwd.z);
    let err = Math.atan2(w.dx, -w.dz) - hdg;
    err = Math.atan2(Math.sin(err), Math.cos(err)); // + = turn right
    // terrain-following: hold the engage altitude, or clear the highest ground ahead by 350 m
    let gmax = 0;
    for (const t of [1, 3, 6, 12, 20]) {
      const d = Math.min(v * t, 30000), px = pl.pos.x + pl.fwd.x * d, pz = pl.pos.z + pl.fwd.z * d;
      gmax = Math.max(gmax, RJ.world.ground(px, pz));
    }
    const altT = Math.max(N.alt, gmax + 350, RJ.world.ground(pl.pos.x, pl.pos.z) + 250);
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
    // fixed-wing: bank to turn, pitch for the climb rate
    const bankD = RJ.clamp(err * 2.6, -1.2, 1.2);
    inp.roll = RJ.clamp((bankD - pl.bank) * 2.2, -1, 1);
    const vsT = RJ.clamp((altT - pl.pos.y) * 0.12, -0.2 * v, 0.25 * v);
    inp.pitch = RJ.clamp((vsT - pl.vel.y) / Math.max(25, v * 0.15) + Math.abs(pl.bank) * 0.25, -0.7, 0.8);
    inp.yaw = 0;
  };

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
    marker.userData.beam.material.opacity = 0.25 + 0.15 * Math.sin(performance.now() / 300);
    const w = wpInfo(pl);
    if (pl.alive && w.d < Math.max(700, pl.speed * 3)) {
      N.wp = null; marker.visible = false;
      const wasAuto = N.auto; N.auto = false;
      RJ.ui.flash("WAYPOINT REACHED", wasAuto ? "Autopilot off · you have control" : null, 1.8);
      if (RJ.audio.discover) RJ.audio.discover();
      if (RJ.companion) RJ.companion.say(wasAuto ? "We've arrived at the waypoint. Autopilot disengaged, you have control." : "Waypoint reached. Nice flying.", 2);
    }
  };

  /** HUD symbology: diamond over the waypoint, or an arrow on the screen edge, plus distance and ETA. */
  N.hud = function (x, h) {
    const pl = h.pl, w = wpInfo(pl);
    if (!w) { if (N.auto) h.text("AUTOPILOT", h.W / 2, 120, "center", 13); return; }
    const g = RJ.world.ground(N.wp.x, N.wp.z);
    const p = h.proj(new THREE.Vector3(N.wp.x, g + 60, N.wp.z), h.cam);
    x.save();
    x.strokeStyle = "#ffb81c"; x.fillStyle = "#ffb81c"; x.lineWidth = 2;
    const label = `WPT ${fmtD(w.d)} · ETA ${fmtT(w.eta)}`;
    if (p.on) {
      x.beginPath(); x.moveTo(p.x, p.y - 11); x.lineTo(p.x + 9, p.y); x.lineTo(p.x, p.y + 11); x.lineTo(p.x - 9, p.y); x.closePath(); x.stroke();
      h.text(fmtD(w.d), p.x, p.y - 18, "center", 12);
    } else {
      // direction on screen (behind you: mirrored)
      let ax = p.vx, ay = -p.vy;
      if (!p.front) { ax = -ax; ay = -ay; }
      if (Math.abs(ax) + Math.abs(ay) < 1e-6) ay = 1;
      const a = Math.atan2(ay, ax), R = Math.min(h.W, h.Hh) * 0.36;
      const cx = h.W / 2 + Math.cos(a) * R, cy = h.Hh / 2 + Math.sin(a) * R;
      x.save(); x.translate(cx, cy); x.rotate(a);
      x.beginPath(); x.moveTo(16, 0); x.lineTo(-8, -10); x.lineTo(-3, 0); x.lineTo(-8, 10); x.closePath(); x.fill();
      x.restore();
    }
    h.text(label + (N.auto ? " · AUTOPILOT" : ""), h.W / 2, 120, "center", 13);
    x.restore();
  };
})(window.RJ);

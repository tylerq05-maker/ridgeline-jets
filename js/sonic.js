/* Ridgeline Jets — transonic condensation, the Mach 1 transition and the sonic boom.
 * - Vapor: a Prandtl–Glauert cloud forms in the expansion region just behind the shock. Its sharp front sits
 *   at the shock and slides aft as Mach rises (mid-fuselage at M 0.93, the tail by ~1.05, then it detaches);
 *   denser over the upper surfaces, two offset layers for depth, sunlit, and only as thick as the air allows
 *   (humidity from weather, cloud, sea air, altitude and temperature).
 * - Crossing Mach 1 (re-armed below M 0.97 in flight.js): the cloud at its peak detaches into the air mass,
 *   stretches and erodes behind the jet and sheds slow wisps; a faint pressure ripple; sea spray or dust when
 *   low. No rings, no fireball.
 * - Sound (S.listen): the boom is the Mach cone sweeping over a listener, not an event at the crossing. Each
 *   frame, for every supersonic aircraft, the camera is tested against its cone (half-angle asin(1/M)); the
 *   N-wave plays when the cone passes, with distance falloff, air absorption and pan. A listener moving with
 *   the jet (cockpit, chase) is never crossed: it gets the structural/pressure cue at the crossing instead. */
(function (RJ) {
  "use strict";
  const S = { events: [], shocks: [] };
  RJ.sonic = S;
  const V3 = RJ.V3;
  const tv = V3(), tv2 = V3();

  S.init = function (scene) {
    S.scene = scene;
    const N = RJ.world.GLSL_NOISE;
    S.baseMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
      uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
        time: { value: 0 }, opacity: { value: 0 }, erosion: { value: 0.4 }, seed: { value: 0 }, ends: { value: 1 }, shock: { value: -1 }, top: { value: 0 }, radial: { value: 0 },
        freq: { value: new THREE.Vector2(36, 3) }, flow: { value: 1.5 },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, shadeCol: { value: new THREE.Color(0.6, 0.65, 0.72) }
      }]), RJ.world.atmoUniforms()),
      vertexShader: [
        "varying vec2 vUv; varying vec3 vNW; varying vec3 vWP; varying vec3 vOP;",
        "#include <fog_pars_vertex>",
        "void main(){ vUv = uv; vOP = position; vec4 wp = modelMatrix * vec4(position, 1.0); vWP = wp.xyz; vNW = normalize(mat3(modelMatrix) * normal);",
        "  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;",
        "#include <fog_vertex>",
        "}"
      ].join("\n"),
      fragmentShader: [
        "uniform float time; uniform float opacity; uniform float erosion; uniform float seed; uniform float ends; uniform vec2 freq; uniform float flow; uniform float shock; uniform float top; uniform float radial;",
        "uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 shadeCol;",
        "varying vec2 vUv; varying vec3 vNW; varying vec3 vWP; varying vec3 vOP;",
        N,
        "#include <fog_pars_fragment>",
        "void main(){",
        "  vec2 p = vec2(vUv.x * freq.x, vUv.y * freq.y) + seed;",
        "  float n = rjFbm(p + vec2(time * 0.35, -time * flow));",
        "  float dens = mix(smoothstep(erosion - 0.12, erosion + 0.38, n), 0.55 + 0.6 * smoothstep(erosion - 0.3, erosion + 0.3, n) * (0.6 + 0.4 * (1.0 - vUv.y)), radial);",
        "  float e = mix(1.0, sin(clamp(vUv.y, 0.0, 1.0) * 3.14159), ends);",
        // a sharp front at the shock (slightly ragged), fading out aft as the air recompresses and the drops evaporate
        "  if (shock > -0.5) { float sf = shock + (n - 0.5) * 0.05; e = smoothstep(sf - 0.015, sf + 0.03, vUv.y) * (1.0 - smoothstep(sf + 0.12, sf + 0.55, vUv.y)) * (0.6 + 0.4 * smoothstep(1.0, 0.6, vUv.y)); }",
        // condensation is heaviest over the upper surfaces where the expansion is strongest
        "  e *= mix(1.0, 0.55 + 0.6 * smoothstep(-0.7, 0.8, vOP.y / max(length(vOP.xy), 1e-3)), top);",
        // never a clean ring: the wide rear rim evaporates completely and the cloud is patchy around the airframe
        "  e *= 1.0 - smoothstep(0.7, 0.96, vUv.y);",
        "  float ang = atan(vOP.y, vOP.x); e *= mix(1.0, 0.25 + 0.9 * rjVN(vec2(ang * 1.6 + seed, time * 0.25)), top);",
        // vapor cone (the reference look): uv.y runs from the apex at the fuselage out to the flared rim. Densest
        // close to the airframe, feathering into wisps toward a ragged, uneven rim; streaks radiate along the flow
        // (uv.y 0..0.64 runs down the cone, 0.64..1 back in across its rear face)
        "  if (radial > 0.5) { float y = vUv.y / 0.64, rag = rjVN(vec2(ang * 2.6 + seed, time * 0.7)) * 0.6 + rjVN(vec2(ang * 7.0 - seed, y * 2.0 - time * 1.6)) * 0.4;",
        // thin and wispy where it starts, thickest just ahead of the shock, then cut off by it with a torn edge
        "    float core = smoothstep(0.03, 0.62, y - rag * 0.22) * (1.0 - smoothstep(mix(0.5, 0.94, ends), mix(1.0, 1.56, ends), y + (rag - 0.5) * 0.5));",
        "    core *= mix(1.0, smoothstep(0.18, 0.62, rag), smoothstep(0.7, 1.0, y) * 0.85);",
        // the rim never condenses: cone and rear face both evaporate, unevenly, before they meet at the edge
        "    core *= smoothstep(0.02, 0.24 + 0.42 * rag, abs(y - 1.0)) * mix(1.0, 0.45, smoothstep(0.98, 1.02, y));",
        "    e = core * (0.25 + 0.95 * min(y, 1.0)) * (0.4 + 0.95 * rag) * (0.75 + 0.25 * rjVN(vec2(ang * 1.0 + seed * 2.0, time * 0.4))); }",
        "  vec3 V = normalize(cameraPosition - vWP); vec3 Nn = normalize(vNW);",
        "  float fres = abs(dot(Nn, V));",
        // thin sheet: edge-on it reads dense, face-on it is a translucent streaky veil
        // a soft veil: only slightly denser where seen edge-on, so the silhouette never draws a bright outline
        "  float a = dens * e * mix(mix(0.72, 0.62, fres), 1.15 * smoothstep(0.02, 0.6, fres), radial) * opacity;",
        "  if (a < 0.003) discard;",
        "  float lit = abs(dot(Nn, sunDir));",
        "  float fwd = pow(max(dot(-V, sunDir), 0.0), 6.0);",
        "  vec3 col = mix(shadeCol, sunCol, 0.45 + 0.55 * lit) + sunCol * fwd * 1.5 + sunCol * n * 0.12;",
        // vapor cone: real condensation reads against the sky by its grey-blue shaded side and a slightly darker rim
        "  if (radial > 0.5) col = mix(shadeCol * vec3(0.78, 0.82, 0.9), sunCol * 0.97, 0.3 + 0.55 * lit) * (0.8 + 0.2 * (1.0 - vUv.y)) * (0.9 + 0.14 * n) + sunCol * (fwd * 0.9 + pow(max(dot(-V, sunDir), 0.0), 2.0) * 0.18);",
        "  gl_FragColor = vec4(col, a);",
        "#include <fog_fragment>",
        "}"
      ].join("\n")
    });
    // bell-shaped shock cone flaring backwards (lathe profile r,z); +Z is aft
    const prof = [[0.30, -0.6], [0.55, -0.42], [0.78, -0.2], [0.95, 0.1], [1.05, 0.45], [1.1, 0.8], [1.12, 1.0]];
    S.coneGeo = new THREE.LatheGeometry(prof.map(([r, z]) => new THREE.Vector2(r, z)), 48);
    S.coneGeo.rotateX(Math.PI / 2);
    // the Prandtl–Glauert vapor cone (r, z): widens almost straight from the fuselage to the shock, where it ends flat:
    // the last points fold back inward and close the rear face
    const vp = [[0.10, 0.0], [0.21, 0.12], [0.33, 0.25], [0.46, 0.39], [0.60, 0.54], [0.74, 0.69], [0.87, 0.84], [0.97, 0.97], [0.93, 1.03], [0.74, 1.04], [0.52, 1.03], [0.30, 1.0]];
    S.vcGeo = new THREE.LatheGeometry(vp.map(([r, z]) => new THREE.Vector2(r, z)), 96);
    S.vcGeo.rotateX(Math.PI / 2);
  };
  /** Cloud size from the airframe: about one wingspan across each way, a third of the fuselage deep. */
  const vcSize = (d) => [Math.max(Math.min(d.span * 0.78, d.len * 0.62), 4), Math.max(d.len * 0.44, 4)];

  function makeMat(o) {
    const m = S.baseMat.clone();
    m.uniforms.map && (m.uniforms.map.value = null);
    Object.assign(m.uniforms, RJ.world.atmoUniforms());
    m.uniforms.seed.value = Math.random() * 100;
    m.uniforms.freq.value.set(o.fx, o.fy);
    m.uniforms.flow.value = o.flow;
    m.uniforms.ends.value = o.ends;
    syncLight(m);
    return m;
  }
  function syncLight(m) {
    const W = RJ.world;
    m.uniforms.sunDir.value.copy(W.sunDir);
    m.uniforms.sunCol.value.copy(W.sun.color).multiplyScalar(Math.min(1.4, (W.sunIntensity || 1) * 1.15 + 0.15));
    m.uniforms.shadeCol.value.copy(W.horizonColor || new THREE.Color(0.6, 0.65, 0.7)).lerp(new THREE.Color(0.55, 0.58, 0.65), 0.5);
  }

  /** 0..1 how readily vapor condenses around this aircraft right now. */
  S.humidity = function (ac) {
    if (ac._humT != null && ac.time - ac._humT < 0.5) return ac._hum;
    const W = RJ.world, wx = W.WEATHER[W.env.weather] || {};
    let h = (wx.humid != null ? wx.humid : 0.5);
    h *= 1 - RJ.smooth(3000, 11000, ac.pos.y) * 0.75;
    if (ac.agl < 600 && W.isWaterAt(ac.pos.x, ac.pos.z)) h += 0.35 * (1 - ac.agl / 600);
    if (W.inCloud > 0.05 || W.cloudDensityAt(ac.pos, 1.3) > 0) h += 0.5;
    if (W.env.time === "dawn" || W.env.time === "morning") h += 0.1;
    // cold air holds little water vapour: thin, faint clouds high up (still possible in humid layers)
    h *= 0.35 + 0.65 * RJ.smooth(218, 262, RJ.airTemp(ac.pos.y));
    ac._hum = RJ.clamp(h, 0, 1); ac._humT = ac.time;
    return ac._hum;
  };

  /* ---------- attached transonic cone ---------- */
  function coneFor(ac) {
    if (ac._cone) return ac._cone;
    const d = ac.vis.dims;
    const [R, L] = vcSize(d);
    // three nested layers a little apart give the sheet thickness and soft depth; apex near the wing
    const g = new THREE.Group(); g.position.set(0, d.minY + d.height * 0.38, d.minZ + d.len * 0.36); g.visible = false; g.userData = { R, L, z0: d.minZ + d.len * 0.36, len: d.len };
    let ly = 0; for (const [k, dz, fx] of [[1, 0, 9], [0.84, 0.05, 7], [0.66, 0.1, 6]]) {
      const m = new THREE.Mesh(S.vcGeo, makeMat({ fx, fy: 2.2, flow: -1.4, ends: ly++ ? 0 : 1 }));
      m.scale.set(R * k, R * k * 1.04, L * (1 - dz)); m.position.z = dz * L; m.renderOrder = 10; m.frustumCulled = false; m.layers.set(RJ.LATE);
      m.material.uniforms.radial.value = 1; m.material.uniforms.top.value = 0.25;
      g.add(m);
    }
    ac.mesh.add(g);
    ac._cone = g;
    return g;
  }
  /** Shock position along the cloud (0 front … 1 aft) for a Mach number: the shock walks aft toward M 1. */

  /* ---------- the boom ---------- */
  S.trigger = function (ac) {
    const W = RJ.world, d = ac.vis.dims;
    const hum = S.humidity(ac);
    const vis = RJ.clamp((hum - 0.12) / 0.6, 0, 1); // dry air: the shock is still there, but nothing condenses
    ac._boomPulse = vis;
    const [R0, L0] = vcSize(d);
    const center = ac.mesh.localToWorld(tv.set(0, d.minY + d.height * 0.38, d.minZ + d.len * 0.36)).clone();
    const ev = { t: 0, ac, center, q: ac.q.clone(), vel: ac.vel.clone(), R0, L0, vis, meshes: [] };
    const add = (geo, o) => { const m = new THREE.Mesh(geo, makeMat(o)); m.position.copy(center); m.quaternion.copy(ev.q); m.frustumCulled = false; m.renderOrder = 10; m.layers.set(RJ.LATE); S.scene.add(m); ev.meshes.push(m); return m; };
    // the cloud at its peak detaches into the air mass: two layers that stretch aft, erode and evaporate
    if (vis > 0.02) {
    ev.shell = add(S.vcGeo, { fx: 9, fy: 2.2, flow: -0.8, ends: 1 });
    ev.inner = add(S.vcGeo, { fx: 7, fy: 2.0, flow: -0.6, ends: 0 });
    for (const mm of [ev.shell, ev.inner]) { mm.material.uniforms.top.value = 0.25; mm.material.uniforms.radial.value = 1; }
    S.events.push(ev);
    }
    // sunlit particle burst + lingering wisps
    const near = W.cloudNear || 0;
    const inCloud = (W.inCloud || 0) > 0.1 || near > 0.05 || W.cloudDensityAt(ac.pos, 1.4) > 0;
    if (vis > 0.02) RJ.fx.boomBurst(center, ac.fwd, ac.up, ac.right, ac.vel, R0, L0, vis * (inCloud ? 1.5 : 1), W.sunDir);
    if (inCloud) W.punchHole(center, 0.55 + vis * 0.6);
    const gnd = W.ground(ac.pos.x, ac.pos.z);
    const agl = ac.pos.y - gnd;
    if (agl < 260) {
      const k = 1 - agl / 260;
      if (W.isWaterAt(ac.pos.x, ac.pos.z)) RJ.fx.sprayRing(tv2.set(ac.pos.x, 0.8, ac.pos.z), k, ac.vel);
      else RJ.fx.dustRing(tv2.set(ac.pos.x, gnd + 1, ac.pos.z), k, ac.vel);
    }
    S.shocks.push({ pos: center.clone(), t: 0, R0, vis, k: 0.55 });
    if (S.shocks.length > 3) S.shocks.shift();
    RJ.emit("boomfx", { ac, vis, center, inCloud });
  };

  S.update = function (dt, list) {
    for (const ac of list) {
      if (!ac.alive || ac.state !== "flying") { if (ac._cone) ac._cone.visible = false; continue; }
      const m = ac.mach;
      const amt = RJ.smooth(0.92, 0.985, m) * (1 - RJ.smooth(1.02, 1.09, m));
      ac._trans = RJ.damp(ac._trans || 0, amt, 6, dt); // smoothed, so speed jitter never makes it pop
      const tr = ac._trans;
      if (tr > 0.01) {
        const hum = S.humidity(ac);
        // sparse air (high, cold, dry) gives a faint veil; humid low air a dense, bright cloud
        ac._boomPulse = Math.max(0, (ac._boomPulse || 0) - dt * 2.2);
        const a = (tr * RJ.smooth(0.1, 0.3, hum) * (0.3 + hum * 0.8)) * (1 + 0.7 * ac._boomPulse);
        const cone = coneFor(ac);
        cone.visible = a > 0.015;
        const ud = cone.userData, grow = 0.55 + 0.45 * RJ.smooth(0.92, 1.0, m), aft = RJ.smooth(1.0, 1.08, m);
        const tt = ac.time, wob = 0.07 * (0.4 + tr);
        cone.scale.set(grow * (1 + wob * Math.sin(tt * 5.3 + ac.uid)), grow * (1 + wob * Math.sin(tt * 4.1 + 1.7 + ac.uid)), (1 + aft * 0.6) * (1 + 0.05 * Math.sin(tt * 6.7)));
        cone.position.z = ud.z0 + aft * ud.len * 0.35;                       // the shock walks aft past Mach 1
        cone.children.forEach((mm, i) => {
          const U = mm.material.uniforms;
          U.time.value += dt * (1 + (m - 0.9) * 3);
          U.opacity.value = a * [1.45, 1.0, 0.7][i];
          U.erosion.value = 0.5 - a * 0.2;
          if ((U._syncT = (U._syncT || 0) + dt) > 1) { U._syncT = 0; syncLight(mm.material); }
        });
      } else if (ac._cone) ac._cone.visible = false;
    }
    for (let i = S.events.length - 1; i >= 0; i--) {
      const ev = S.events[i];
      ev.t += dt;
      const t = ev.t;
      // the vapor belongs to the air mass: it barely follows the jet and drifts to a stop
      const drift = Math.exp(-t * 1.8) * 0.16;
      for (const mm of ev.meshes) { mm.position.addScaledVector(ev.vel, drift * dt); mm.material.uniforms.time.value += dt; }
      const R = ev.R0, L = ev.L0, v = ev.vis;
      // left behind in the air: it billows a little wider, stretches aft as the flow relaxes, and evaporates
      const sr = 1 + 0.35 * (1 - Math.exp(-t * 2.2)), sl = 1 + 2.0 * (1 - Math.exp(-t * 1.6));
      const wx = 1 + 0.08 * Math.sin(t * 3.1 + ev.R0), wy = 1 - 0.06 * Math.sin(t * 2.3);
      ev.shell.scale.set(R * sr * wx, R * sr * 1.04 * wy, L * sl);
      ev.inner.scale.set(R * sr * 0.86 * wy, R * sr * 0.9 * wx, L * sl * 0.85);
      const fade = Math.exp(-t * 2.1) * RJ.smooth(0, 0.05, t);
      ev.shell.material.uniforms.opacity.value = v * 0.85 * fade;
      ev.inner.material.uniforms.opacity.value = v * 0.55 * fade;
      for (const mm of [ev.shell, ev.inner]) mm.material.uniforms.erosion.value = 0.4 + t * 0.35;
      if (t > 2.4) {
        for (const mm of ev.meshes) { S.scene.remove(mm); mm.material.dispose(); }
        S.events.splice(i, 1);
      }
    }
    for (let i = S.shocks.length - 1; i >= 0; i--) { S.shocks[i].t += dt; if (S.shocks[i].t > 1.3) S.shocks.splice(i, 1); }
  };

  /** Screen-space shock ripples for the post pass: [u, v, radius (screen heights), strength]. */
  S.screenShocks = function (camera) {
    const out = [];
    const tanH = Math.tan((camera.fov * RJ.DEG) / 2);
    for (const s of S.shocks) {
      const dist = s.pos.distanceTo(camera.position);
      const fade = Math.exp(-s.t * 2.6) * RJ.smooth(0, 0.03, s.t);
      const vv = tv.copy(s.pos).applyMatrix4(camera.matrixWorldInverse);
      if (dist < 60 || vv.z > -1) {
        // the shock is right around the camera (cockpit or tight chase): ring sweeps out from the center
        out.push([0.5, 0.5, 0.05 + s.t * 1.1, 0.012 * fade]);
        continue;
      }
      const p = tv.copy(s.pos).project(camera);
      const rWorld = s.R0 * 1.4 + s.t * 340;
      const rad = rWorld / dist / (2 * tanH);
      out.push([(p.x + 1) / 2, (p.y + 1) / 2, rad, 0.012 * (s.k || 1) * fade * RJ.clamp(220 / dist, 0.25, 1)]);
    }
    return out.slice(-3);
  };

  /** Restrained air distortion around a transonic airframe (and a faint nose shock when supersonic), for the post pass. */
  S.screenHeat = function (P, camera, ac) {
    if (!ac || !ac.alive || ac.state !== "flying" || P.heat.length >= 4) return;
    const k = (ac._trans || 0) * 0.1 + RJ.smooth(1.0, 1.2, ac.mach) * 0.03;
    if (k < 0.02) return;
    const d = ac.pos.distanceTo(camera.position); if (d < 6) return;
    const p = tv.copy(ac.pos).project(camera); if (p.z > 1 || Math.abs(p.x) > 1.2 || Math.abs(p.y) > 1.2) return;
    const rad = (ac.vis.dims.len * 0.7) / d / (2 * Math.tan((camera.fov * RJ.DEG) / 2));
    P.heat.push([(p.x + 1) / 2, (p.y + 1) / 2, RJ.clamp(rad, 0.01, 0.4), k * RJ.clamp(150 / d, 0.2, 1)]);
  };
  /** The boom as heard: fires when an aircraft's Mach cone sweeps over the listener (the camera). */
  S.listen = function (camera, camV, list) {
    const cp = camera.position, right = tv2.set(1, 0, 0).applyQuaternion(camera.quaternion);
    for (const ac of list) {
      if (!ac.alive || ac.state !== "flying" || ac.mach < 1.0) { ac._coneIn = undefined; continue; }
      const d = tv.copy(cp).sub(ac.pos), dist = d.length();
      if (dist > 30000) { ac._coneIn = undefined; continue; }
      // a listener moving with the jet (cockpit, chase) is never overtaken by its own cone
      if (camV && dist < 600 && tv2.copy(camV).sub(ac.vel).length() < ac.speed * 0.3) { ac._coneIn = undefined; right.set(1, 0, 0).applyQuaternion(camera.quaternion); continue; }
      d.divideScalar(Math.max(dist, 1));
      const behind = -d.dot(tv2.copy(ac.vel).normalize()), inside = behind > Math.sqrt(1 - 1 / (ac.mach * ac.mach));
      right.set(1, 0, 0).applyQuaternion(camera.quaternion);
      if (ac._coneIn === false && inside) {
        // perpendicular miss distance sets the strength (overpressure ~ r^-3/4) and how much high end survives
        const pan = RJ.clamp(-d.dot(right), -0.85, 0.85);
        RJ.audio.boomNWave(dist, RJ.clamp(1.6 * Math.pow(250 / Math.max(dist, 60), 0.75), 0.03, 1.4) * (0.8 + Math.min(0.5, (ac.mach - 1) * 0.6)), pan, ac.vis.dims.len);
        if (dist < 1500) RJ.camKick && RJ.camKick(0.5 * (1 - dist / 1500));
      }
      ac._coneIn = inside;
    }
  };

  /* ---------- condensation that rides on the airframe ----------
   * Hard pulls drop the pressure over the wing: a sheet of cloud snaps into being behind the leading edge, streams
   * back over the wing and evaporates just behind the trailing edge. It is one mesh per jet in the jet's own frame,
   * shaped from the measured wing, so it always sits on the wing. The cores of the wingtip vortices and the
   * high-altitude contrails are ribbons (ribbons.js) attached to the airframe. */
  const SHEET_VS = [
    "attribute vec2 aP; varying vec2 vP; varying vec2 vUv; varying vec3 vN; varying vec3 vWP; uniform float puff;",
    "#include <fog_pars_vertex>",
    "void main(){ vP = aP; vUv = uv; vec3 p = position + normal * puff * aP.y; vec4 wp = modelMatrix * vec4(p, 1.0); vWP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);",
    "  vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;",
    "#include <fog_vertex>",
    "}"].join("\n");
  const sheetFS = (N) => [
    "uniform float time; uniform float k; uniform float seed; uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 shadeCol;",
    "varying vec2 vP; varying vec2 vUv; varying vec3 vN; varying vec3 vWP;", N,
    "#include <fog_pars_fragment>",
    "void main(){",
    // vUv.x: 0 root .. 1 tip in metres of span; vUv.y: metres aft of the leading edge; vP.x: share of the chord
    "  float c = vP.x, sp = uv0(vP);",
    "  float n = rjFbm(vec2(vUv.x * 1.15 + seed, vUv.y * 0.32 - time * 9.0));",
    "  float st = rjVN(vec2(vUv.x * 3.1 - seed + n * 0.8, vUv.y * 0.3 - time * 13.0));",
    // starts a little behind the leading edge (further forward the harder the pull), thickest over the wing, gone behind it
    "  float front = 0.30 - 0.22 * k + (n - 0.5) * 0.16, back = 1.05 + 0.5 * k + (n - 0.5) * 0.9;",
    "  float e = smoothstep(front, front + 0.2, c) * (1.0 - smoothstep(0.42 + (n - 0.5) * 0.5, back, c));",
    "  float side = smoothstep(0.0, 0.14, sp) * (1.0 - smoothstep(0.86, 1.0, sp));",
    "  float a = e * side * (0.30 + 0.95 * smoothstep(0.62 - 0.42 * k, 1.0 - 0.2 * k, n * 0.95 + st * 0.2)) * k * 1.05;",
    "  vec3 V = normalize(cameraPosition - vWP); a *= mix(1.25, 0.85, abs(dot(normalize(vN), V)));",
    "  a *= 0.55 + 0.7 * rjVN(vec2(vUv.x * 0.45 + seed, time * 1.7)); a = min(a, 0.66); if (a < 0.004) discard;",
    "  float lit = 0.5 + 0.5 * dot(normalize(vN), sunDir), fwd = pow(max(dot(-V, sunDir), 0.0), 5.0);",
    "  vec3 col = mix(shadeCol, sunCol, 0.35 + 0.6 * lit) * (0.88 + 0.2 * n) + sunCol * fwd * 0.7;",
    "  gl_FragColor = vec4(col, a);",
    "#include <fog_fragment>",
    "}"].join("\n").replace("void main(){", "float uv0(vec2 p){ return p.y; }\nvoid main(){");
  // the Mach cones off the nose and tail once supersonic: seen only edge-on, like the shock lines in the photographs
  const SHOCK_VS = "varying float vF; varying float vL; void main(){ vL = uv.y; vec4 mv = modelViewMatrix * vec4(position, 1.0); vF = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }";
  const SHOCK_FS = "uniform float k; varying float vF; varying float vL; void main(){ float e = smoothstep(0.72, 0.985, vF); float a = e * smoothstep(0.0, 0.05, vL) * pow(1.0 - vL, 1.6) * k; if (a < 0.003) discard; gl_FragColor = vec4(vec3(0.93, 0.96, 1.0), a); }";
  let shockGeo = null;

  function sheetGeo(ac) {
    const U = ac.vis, d = U.dims, tips = U.tips, T = tips[0], W = U.wing, hs = Math.abs(T.x) || d.span / 2;
    const lin = (f, x) => f.a + f.b * x;
    // no measured wing (the drawn airframes): a plain taper from the wing root to the tip point
    const zl = W ? (x) => lin(W.fl, x) : (x) => T.z - 0.09 * d.len - (1 - x / hs) * 0.2 * d.len, zt = W ? (x) => lin(W.ft, x) : (x) => T.z + (1 - x / hs) * 0.04 * d.len, y = W ? (x) => lin(W.fy, x) : () => T.y;
    const nx = 12, nz = 9, P = [], N = [], UV = [], A = [], I = [], x0 = Math.min(hs * 0.3, 0.16 * hs + 0.5), x1 = hs * 0.97;
    for (const layer of [0, 1]) for (const s of [1, -1]) {
      const b = P.length / 3;
      for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const u = i / nx, x = RJ.lerp(x0, x1, u), a = zl(x), ch = Math.max(0.6, zt(x) - a), c = j / nz * 1.5, z = a + c * ch;
        // hugs the upper surface, a little proud of it; the second layer rides higher and gives the cloud its depth
        const h = ch * (0.035 + 0.065 * Math.sin(Math.min(1, c * 1.25) * Math.PI) + layer * 0.05 * Math.sin(Math.min(1, c / 1.4) * Math.PI)) + 0.06;
        P.push(s * x, y(x) + h, z); N.push(0, 1, 0); UV.push(x + (s > 0 ? 0 : 37) + layer * 11, c * ch); A.push(c, u);
      }
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const q = b + i * (nz + 1) + j; I.push(q, q + 1, q + nz + 1, q + 1, q + nz + 2, q + nz + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute("aP", new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
    return g;
  }
  let sheetMat = null, shockMat = null;
  /** The jet's own set of effects, made once (for the player while the flight loads, so nothing compiles in the air). */
  function kit(ac) {
    const K = ac._air; if (K && K.wing === ac.vis.wing) return K;
    if (K) dropKit(ac); // the detailed model arrived: measure again
    if (!sheetMat) {
      sheetMat = new THREE.ShaderMaterial({ vertexShader: SHEET_VS, fragmentShader: sheetFS(RJ.world.GLSL_NOISE), transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
        uniforms: Object.assign(THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, k: { value: 0 }, puff: { value: 0 }, seed: { value: 0 }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) }, shadeCol: { value: new THREE.Color(0.6, 0.65, 0.72) } }]), RJ.world.atmoUniforms()) });
      shockMat = new THREE.ShaderMaterial({ vertexShader: SHOCK_VS, fragmentShader: SHOCK_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { k: { value: 0 } } });
      shockGeo = new THREE.ConeGeometry(1, 1, 56, 1, true); shockGeo.translate(0, -0.5, 0); shockGeo.rotateX(-Math.PI / 2); // apex at the origin, opening aft (+Z)
      const uv = shockGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, shockGeo.attributes.position.getZ(i));
    }
    const F = ac.spec.flight, U = ac.vis, d = U.dims, k = { wing: U.wing, g: 0, sync: 9, tips: [], con: [], prime: 3 };
    const mk = (geo, mat, order) => { const m = new THREE.Mesh(geo, mat); m.visible = false; m.frustumCulled = false; m.renderOrder = order; m.layers.set(RJ.LATE); ac.mesh.add(m); return m; };
    if (U.tips && U.tips.length > 1 && F.gmax > 5) { const m = sheetMat.clone(); Object.assign(m.uniforms, RJ.world.atmoUniforms()); m.uniforms.seed.value = (ac.uid * 7.3) % 50; k.sheet = mk(sheetGeo(ac), m, 10); k.sheet.position.y = 0; }
    if (!F.subsonic) {
      const m = shockMat.clone(); k.shock = [mk(shockGeo, m, 9), mk(shockGeo, m, 9)];
      k.shock[0].position.set(0, d.minY + d.height * 0.36, d.minZ + d.len * 0.01); k.shock[1].position.set(0, d.minY + d.height * 0.4, d.minZ + d.len * 0.72);
    }
    ac._air = k; ac.mesh.updateMatrixWorld(true);
    return k;
  }
  function dropKit(ac) {
    const K = ac._air; if (!K) return;
    for (const r of K.tips.concat(K.con)) r.release();
    if (K.sheet) { ac.mesh.remove(K.sheet); K.sheet.geometry.dispose(); K.sheet.material.dispose(); }
    if (K.shock) { for (const m of K.shock) ac.mesh.remove(m); K.shock[0].material.dispose(); }
    ac._air = null;
  }
  S.drop = dropKit;
  const strand = (ac, at, o) => { const r = RJ.ribbons.create(o); r.follow = { mesh: ac.mesh, at }; return r; };
  const live = (list) => { for (let i = list.length - 1; i >= 0; i--) if (list[i].dead) list.splice(i, 1); };

  /** Called once per visual update of each aircraft (flight.js). */
  S.airflow = function (ac, dt) {
    const F = ac.spec.flight; if (F.model || !RJ.ribbons || !ac.vis.tips) return;
    const cam = RJ.camera, dist = cam ? cam.position.distanceTo(ac.pos) : 0, fly = ac.state === "flying" && ac.alive, alt = ac.pos.y;
    const g = Math.abs(ac.g), fighter = F.gmax > 5, gT = fighter ? 3.6 : 1.7;
    const crowd = RJ.combat.crowd && !ac.isPlayer, pulling = fly && dist < 6000 && g > gT - 0.4 && ac.speed > 90 && alt < 13000, fast = ac.mach > 1.005 && dist < 1500;
    const c0 = (RJ.game && RJ.game.contrailAlt) || 7800, high = fly && !crowd && alt > c0 && alt < 22000 && F.eng !== "rocket" && F.eng !== "prop" && dist < 25000;
    let K = ac._air;
    if (!K && !(ac.isPlayer || pulling || (fast && !F.subsonic) || high)) return;
    K = kit(ac);
    const hum = fly ? S.humidity(ac) : 0, W = RJ.world;
    // ---- over the wing ----
    const need = gT + 2.6 - hum * 2.0, want = pulling ? RJ.smooth(need, need + 3.4, g) * RJ.clamp(0.25 + hum * 1.1, 0, 1) * RJ.smooth(90, 170, ac.speed) : 0;
    K.g = RJ.damp(K.g, want, want > K.g ? 7 : 5, dt);
    if (K.sheet) {
      const on = K.g > 0.015 && dist < 2500 && RJ.settings.quality !== "low" || K.prime > 0;
      K.sheet.visible = on && ac.mesh.visible;
      if (on) {
        const U = K.sheet.material.uniforms; U.time.value = (U.time.value + dt * RJ.clamp(ac.speed / 250, 0.5, 1.6)) % 500; U.k.value = K.g; U.puff.value = 0.1 + K.g * 0.16;
        if ((K.sync += dt) > 0.5) { K.sync = 0; syncLight(K.sheet.material); }
      }
    }
    // ---- wingtip vortex cores ----
    live(K.tips);
    const kt = pulling ? RJ.smooth(gT, gT + 3, g) * RJ.clamp(0.3 + hum * 0.9, 0, 1) * (1 - RJ.smooth(6000, 13000, alt) * 0.7) : 0;
    if (!K.tips.length && (kt > 0.02 || ac.isPlayer) && dist < 3500) for (const t of ac.vis.tips) K.tips.push(strand(ac, t, { life: fighter ? 1.5 : 2.6, w0: fighter ? 0.1 : 0.25, w1: fighter ? 1.5 : 3.2, alpha: 0.42, pow: 1.7, spacing: 7, max: 150, rise: 0, spread: 0.7, fadeIn: 0.03, a0: 0.5, wPow: 0.8 }));
    for (const r of K.tips) r.k = kt;
    // ---- contrails: they form a few lengths behind the engines, one per engine, and merge as they spread ----
    live(K.con);
    let kc = 0;
    if (high) kc = 0.15 + 0.85 * RJ.smooth(c0, c0 + 1700, alt) * (1 - RJ.smooth(18000, 22000, alt));
    if (kc > 0.02 && !K.con.length) {
      const nz = ac.vis.nozzles, n = nz.length; let use = nz;
      if (n > 4) use = [nz[0], nz[1], nz[n - 2], nz[n - 1]];
      if (n === 2 && Math.abs(nz[0].x - nz[1].x) < 1.5) use = [nz[0]];
      for (const p of use) K.con.push(strand(ac, p.clone().add(tv.set(0, 0, ac.vis.dims.len * 0.6)), { life: ac.isPlayer ? 26 : 18, w0: 0.7 + ac.radius * 0.03, w1: 15 + ac.radius * 0.9, alpha: 0.72, spacing: 45, max: 260, rise: -0.15, spread: 1.1, fadeIn: 0.22, a0: 0, pow: 1.1 }));
    }
    for (const r of K.con) r.k = kc * (ac.throttle > 0.05 ? 1 : 0.3);
    // ---- supersonic: faint shock lines at the Mach angle, clearest low down in thick air ----
    if (K.shock) {
      const M = ac.mach, a = fly && fast ? RJ.smooth(1.01, 1.12, M) * (0.07 + 0.17 * RJ.atmo(alt).delta + 0.1 * hum) * (1 - RJ.smooth(2.4, 3.2, M) * 0.5) * RJ.clamp(400 / Math.max(dist, 1), 0.3, 1) : 0, on = a > 0.01 || K.prime > 0;
      if (on) {
        const L = ac.vis.dims.len, tn = Math.min(2.2, 1 / Math.sqrt(Math.max(M * M - 1, 0.05)));
        K.shock[0].scale.set(L * 1.5 * tn, L * 1.5 * tn, L * 1.5); K.shock[1].scale.set(L * 1.1 * tn, L * 1.1 * tn, L * 1.1);
        K.shock[0].material.uniforms.k.value = a;
      }
      K.shock[0].visible = K.shock[1].visible = on;
    }
    if (K.prime > 0) { K.prime--; if (ac.isPlayer && !F.subsonic) coneFor(ac); }
  };

  S.reset = function () {
    for (const ev of S.events) for (const mm of ev.meshes) { S.scene.remove(mm); mm.material.dispose(); }
    S.events.length = 0; S.shocks.length = 0;
  };
})(window.RJ);

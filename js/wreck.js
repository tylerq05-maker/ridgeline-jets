/* Jet City — the Merge Update: wrecks that come apart.
 * When a jet is shot down in the air, the blast tears a wing (sometimes the tail) off. The wreck itself is clipped so
 * the part is really gone (clipping planes in the airframe's own space, updated every frame), and the part flies off
 * as its own body: a copy of the airframe clipped to just that wing or tail, tumbling, trailing fuel vapour and smoke,
 * until it hits the ground. The wreck rolls hard towards the missing wing as it spins in. The materials are cloned for
 * the few seconds a wreck lives, so other jets of the same type are untouched. Heavy hits on a live jet can also
 * knock a panel off (a small spinning chunk). */
(function (RJ) {
  "use strict";
  const V3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
  const WK = (RJ.wreck = { parts: [], wrecks: [] });
  const tv = V3(), tv2 = V3(), tq = new THREE.Quaternion(), te = new THREE.Euler();
  const R = (a) => (Math.random() - 0.5) * 2 * a;

  /** Clone a jet's visible airframe meshes (no flames, glows, lights or sprites), each with its own material copy. */
  function cloneAirframe(src) {
    // Object3D.copy deep-copies userData through JSON, and a jet's userData holds its materials and flame meshes:
    // that serialised whole materials (and warned "Unable to serialize Texture") on every kill. The wreck never
    // reads userData, so clone without it.
    const saved = [];
    src.traverse((o) => { saved.push([o, o.userData]); o.userData = {}; });
    let g;
    try { g = src.clone(true); } finally { for (const [o, u] of saved) o.userData = u; }
    const drop = [];
    g.traverse((o) => {
      if (o.isLight || o.isSprite || o.isPoints || o.isLine) { drop.push(o); return; }
      if (!o.isMesh) return;
      const m = o.material, add = m && (Array.isArray(m) ? m[0] : m);
      if (!add || add.blending === THREE.AdditiveBlending || add.isShaderMaterial || add.isRawShaderMaterial || o.name === "flame" || /glow|halo|flame|plume|nav|strobe|beacon/i.test(o.name || "")) { drop.push(o); return; }
      o.material = Array.isArray(m) ? m.map((x) => x.clone()) : m.clone();
    });
    for (const o of drop) if (o.parent) o.parent.remove(o);
    return g;
  }
  /** Give every mesh material under g the clip planes (and mode). */
  const skin = (o) => {
    if (!o.isMesh || !o.material) return false;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return !!m && m.blending !== THREE.AdditiveBlending && !m.isShaderMaterial && !m.isRawShaderMaterial;
  };
  function clipAll(g, planes, intersect) {
    g.traverse((o) => {
      if (!skin(o)) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        m.clippingPlanes = planes; m.clipIntersection = !!intersect; m.clipShadows = true; m.side = THREE.DoubleSide; m.needsUpdate = true;
      }
    });
  }
  function cloneMaterials(g) {
    g.traverse((o) => {
      if (!skin(o)) return;
      o.material = Array.isArray(o.material) ? o.material.map((x) => x.clone()) : o.material.clone();
    });
  }
  /* The region a part occupies, in the airframe's own space: side wing = beyond the wing root on one side,
   * within the wing's chord band; tail = aft of the wing trailing edge, above the fuselage. Each is a list of
   * half-spaces {n, p} (normal, point) where the part is on the negative side of every plane. */
  function region(ac, kind, side) {
    const v = ac.vis, d = v.dims, tip = v.tips && v.tips[0];
    const span = tip ? Math.abs(tip.x) : d.span * 0.5, tz = tip ? tip.z : d.len * 0.12, ty = tip ? tip.y : 0;
    if (kind === "wing") {
      const root = Math.max(span * 0.32, d.span * 0.12), band = Math.max(d.len * 0.24, span * 0.55);
      return [
        { n: V3(-side, 0, 0), p: V3(side * root, 0, 0) },
        { n: V3(0, 0, -1), p: V3(0, 0, tz - band) },
        { n: V3(0, 0, 1), p: V3(0, 0, tz + band * 0.6) }
      ];
    }
    // tail: everything aft of 32 % length behind the centre and above the fuselage centreline
    return [
      { n: V3(0, 0, -1), p: V3(0, 0, d.len * 0.3) },
      { n: V3(0, -1, 0), p: V3(0, ty + d.height * 0.22, 0) }
    ];
  }
  function makePlanes(reg) { return reg.map(() => new THREE.Plane()); }
  /** Update world-space planes from the region and the object's world matrix (flip = keep the inside). */
  const _nm = new THREE.Matrix3();
  function placePlanes(planes, reg, obj, flip) {
    obj.updateMatrixWorld(true);
    _nm.getNormalMatrix(obj.matrixWorld);
    for (let i = 0; i < reg.length; i++) {
      const n = tv.copy(reg[i].n).applyMatrix3(_nm).normalize(), p = tv2.copy(reg[i].p).applyMatrix4(obj.matrixWorld);
      if (flip) n.negate();
      planes[i].setFromNormalAndCoplanarPoint(n, p);
    }
  }

  /* Shader warm-up: clipping needs its own shader variants, and compiling them at the moment of a kill would freeze
   * the game right when it matters. So every combat jet gets its own clipped materials as soon as its model is in,
   * with the planes parked where they cut nothing (same shaders, compiled with the jet), and one hidden copy of each
   * type's torn-off part is drawn for a couple of frames to compile that variant too. */
  const NEVER = () => new THREE.Plane(new THREE.Vector3(0, 1, 0), 1e9);    // distance always > 0: clips nothing
  const ALWAYS = () => new THREE.Plane(new THREE.Vector3(0, 1, 0), -1e9);  // distance always < 0: clips everything
  const warmed = new Set(), warmKeep = [];
  WK.prep = function (ac) {
    if (ac._wkPrep || !ac.mesh || !ac.vis || !ac.vis.dims || RJ.combat.crowd || ac.neutral || ac.remote) return;
    if (ac.spec.flight && ac.spec.flight.model) { ac._wkPrep = true; return; }
    if (RJ.models && RJ.models.has && RJ.models.has(ac.id, null) && !ac.mesh.userData.gltf) return; // its model is still loading
    ac._wkPrep = true;
    cloneMaterials(ac.mesh);
    ac._wkPlanes = [NEVER(), NEVER(), NEVER()];
    clipAll(ac.mesh, ac._wkPlanes, true);
    if (warmed.has(ac.id) || !RJ.camera) return;
    warmed.add(ac.id);
    // the first jet of each type is drawn for a few frames even if it is off screen, so its clipped wreck shaders
    // exist before the first kill (a jet shot down before it was ever seen would otherwise compile them then)
    const unculled = [];
    ac.mesh.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; unculled.push(o); } });
    warmKeep.push({ restore: unculled, n: 3 });
    const part = cloneAirframe(ac.mesh);
    clipAll(part, [ALWAYS(), ALWAYS(), ALWAYS()], false);
    // drawn for two real frames (renderer.compile ignores clipping, so it can't build these): never culled, every
    // fragment clipped, so it compiles its shaders without ever being seen; then removed but not disposed
    part.traverse((o) => { o.castShadow = false; o.frustumCulled = false; });
    part.position.copy(RJ.camera.position);
    RJ.scene.add(part);
    warmKeep.push({ obj: part, n: 3 });
  };
  /** Tear a part off a jet that has just been shot down. */
  WK.tear = function (ac) {
    if (!ac || !ac.mesh || ac.lodFar || !ac.vis || !ac.vis.dims || ac._torn) return;
    if (RJ.settings.quality === "low" && WK.wrecks.length >= 1) return;
    if (WK.wrecks.length >= 4) return;
    if (!RJ.camera || ac.pos.distanceTo(RJ.camera.position) > 3500) return;
    const kind = Math.random() < 0.72 ? "wing" : "tail", side = Math.random() < 0.5 ? -1 : 1;
    const reg = region(ac, kind, side);
    // the wreck: own materials, the part's region clipped away (intersection of the region's half-spaces)
    let wPlanes = ac._wkPlanes;
    if (!wPlanes) { cloneMaterials(ac.mesh); wPlanes = makePlanes(reg); clipAll(ac.mesh, wPlanes, true); }
    // the part: a copy of the airframe that keeps only that region (union of the flipped half-spaces)
    const part = cloneAirframe(ac.mesh);
    const pPlanes = makePlanes(reg);
    clipAll(part, pPlanes, false);
    part.position.copy(ac.mesh.position); part.quaternion.copy(ac.mesh.quaternion); part.scale.copy(ac.mesh.scale);
    RJ.scene.add(part);
    // the part flies off sideways and up out of the blast, tumbling fast, slowed hard by drag (it's a flat plate)
    const out = tv.copy(ac.right).multiplyScalar(side * RJ.rand(18, 34)).addScaledVector(ac.up, RJ.rand(8, 20));
    if (kind === "tail") out.copy(ac.up).multiplyScalar(RJ.rand(14, 26)).addScaledVector(ac.fwd, -RJ.rand(5, 12));
    part.traverse((o) => { o.castShadow = false; });
    const P = { obj: part, reg, planes: pPlanes, vel: ac.vel.clone().multiplyScalar(0.82).add(out), spin: V3(R(5), R(5), side * RJ.rand(5, 9)),
      life: 22, fxT: 0, kind, size: kind === "wing" ? ac.vis.dims.span * 0.35 : ac.vis.dims.height, smoke: 1 };
    WK.parts.push(P);
    WK.wrecks.push({ ac, reg, planes: wPlanes });
    // the wreck rolls toward the missing wing and spins in
    if (ac.spin) {
      if (kind === "wing") { ac.spin.z = side * RJ.rand(3.5, 5.5); ac.spin.x = R(0.6); }
      else { ac.spin.x = RJ.rand(1.5, 2.6) * (Math.random() < 0.5 ? -1 : 1); ac.spin.y = R(1.2); }
    }
    ac._torn = kind;
    if (RJ.fx) { RJ.fx.debris(ac.pos, ac.vel, 0.6); RJ.fx.fire(ac.pos.clone().addScaledVector(ac.right, side * P.size * 0.6), ac.vel.clone().multiplyScalar(0.6), 6); }
    RJ.emit("tear", { ac, kind, side });
  };

  /** A small panel blown off a live jet by a heavy hit: a plain plate in the airframe's paint. */
  WK.panel = function (ac) {
    if (!ac || !ac.mesh || ac.lodFar || WK.parts.length > 10) return;
    if (!RJ.camera || ac.pos.distanceTo(RJ.camera.position) > 1500) return;
    const col = (ac.spec.colors && ac.spec.colors.body) || 0x888888;
    const s = Math.max(0.6, ac.vis.dims.span * 0.07);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(s * 1.6, 0.05, s), new THREE.MeshStandardMaterial({ color: col, roughness: 0.55, metalness: 0.35 }));
    mesh.position.copy(ac.pos).addScaledVector(ac.up, 0.8);
    RJ.scene.add(mesh);
    WK.parts.push({ obj: mesh, vel: ac.vel.clone().multiplyScalar(0.7).addScaledVector(ac.up, RJ.rand(6, 14)).addScaledVector(ac.right, R(12)), spin: V3(R(9), R(9), R(9)),
      life: 9, fxT: 0, kind: "panel", size: s, smoke: 0, geo: true });
  };

  WK.update = function (dt) {
    if (!dt) return;
    for (let i = WK.parts.length - 1; i >= 0; i--) {
      const P = WK.parts[i];
      P.life -= dt;
      const sp = P.vel.length();
      // flat plate: strong drag, a little lift that makes it flutter
      P.vel.y -= RJ.G0 * dt;
      P.vel.multiplyScalar(Math.exp(-dt * (P.kind === "panel" ? 1.4 : 0.55) * Math.min(2, sp / 120 + 0.4)));
      P.obj.position.addScaledVector(P.vel, dt);
      P.obj.quaternion.multiply(tq.setFromEuler(te.set(P.spin.x * dt, P.spin.y * dt, P.spin.z * dt)));
      P.spin.multiplyScalar(Math.exp(-dt * 0.08));
      P.fxT += dt;
      if (P.smoke && P.fxT > 0.05 && RJ.fx) {
        P.fxT = 0;
        const k = RJ.clamp(P.life / 22, 0, 1);
        RJ.fx.smoke(P.obj.position, tv.copy(P.vel).multiplyScalar(0.1), (1.6 + P.size * 0.25) * (0.6 + k * 0.6), 0.16, 3.5, 0.32 + 0.18 * k);
        if (P.life > 17 && Math.random() < 0.5) RJ.fx.fire(P.obj.position, tv.copy(P.vel).multiplyScalar(0.3), 2 + P.size * 0.2);
      }
      const gnd = RJ.world.ground(P.obj.position.x, P.obj.position.z);
      if (P.obj.position.y < gnd + 0.5 || P.life <= 0) {
        if (P.obj.position.y < gnd + 0.5 && RJ.fx && P.kind !== "panel") {
          if (gnd <= 0.5) RJ.fx.splash(P.obj.position, 0.5); else RJ.fx.dust(P.obj.position, 0.5);
        }
        dispose(P);
        WK.parts.splice(i, 1);
      }
    }
  };
  /** After the frame's interpolation: put every clip plane on the airframe as it will be drawn. */
  WK.sync = function () {
    for (const ac of RJ.combat.aircraft) if (!ac._wkPrep && ac.alive) WK.prep(ac);
    for (let i = warmKeep.length - 1; i >= 0; i--) {
      const w = warmKeep[i];
      if (--w.n > 0) continue;
      if (w.obj) RJ.scene.remove(w.obj); // removed, not disposed: the shaders stay compiled
      if (w.restore) for (const o of w.restore) o.frustumCulled = true;
      warmKeep.splice(i, 1);
    }
    for (let i = WK.wrecks.length - 1; i >= 0; i--) {
      const w = WK.wrecks[i];
      if (w.ac.state !== "falling") { WK.wrecks.splice(i, 1); continue; }
      placePlanes(w.planes, w.reg, w.ac.mesh, false);
    }
    for (const P of WK.parts) if (P.reg) placePlanes(P.planes, P.reg, P.obj, true);
  };
  function dispose(P) {
    RJ.scene.remove(P.obj);
    P.obj.traverse((o) => {
      if (!o.isMesh) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m && m.dispose) m.dispose();
      if (P.geo && o.geometry) o.geometry.dispose();
    });
  }
  WK.clear = function () { for (const P of WK.parts) dispose(P); WK.parts.length = 0; WK.wrecks.length = 0; };

  // a kill in the air (guns or missile, not flying into the ground) tears something off most of the time
  RJ.on("destroyed", (d) => {
    const ac = d.ac;
    if (!ac || d.cause === "terrain" || d.cause === "water") return;
    if (ac.spec.flight && ac.spec.flight.model) return; // helicopters, starships: their own break-up
    if (Math.random() < (d.cause === "missile" ? 0.85 : 0.6)) setTimeout(() => { if (ac.state === "falling") WK.tear(ac); }, 0);
  });
  RJ.on("damage", (e) => {
    const ac = e.ac;
    if (!ac.alive || e.amount < 14 || Math.random() > 0.35) return;
    WK.panel(ac);
  });
})(window.RJ);

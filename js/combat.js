/* Ridgeline Jets — combat: guns, missiles (proportional navigation), flares, bombs, lock-on and AI pilots. */
(function (RJ) {
  "use strict";
  const V3 = RJ.V3, DEG = RJ.DEG;
  const C = { aircraft: [], missiles: [], flares: [], bombs: [] };
  RJ.combat = C;
  const tv = V3(), tv2 = V3(), tv3 = V3();

  /* ======================= BULLETS (instanced tracers) =======================
   * Rounds are drawn as camera-facing glowing streaks stretched along their velocity, one instanced draw call for
   * all of them. Every third round is a tracer: a long, white-hot streak with an amber/red glow that never gets
   * thinner than a few pixels, so a burst stays readable out to 1.5 km against sky and ground alike (blended
   * premultiplied: part glow, part paint, so it doesn't wash out on bright sky). Ball rounds between them are faint
   * thin streaks. Purely visual: the ballistics and hit tests below are unchanged. */
  const sc2 = new THREE.Vector3(), _bc = new THREE.Color();
  const MAXB = 900;
  let TA = null; // tracer instance arrays: head (xyz), dir (xyz + length), colour (rgb + width), look (min pixels, alpha)
  function tracerMesh() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]), 3));
    g.setIndex([0, 1, 2, 1, 3, 2]);
    TA = { head: new Float32Array(MAXB * 3), dir: new Float32Array(MAXB * 4), col: new Float32Array(MAXB * 4), look: new Float32Array(MAXB * 2) };
    TA.attrs = [["iHead", TA.head, 3], ["iDir", TA.dir, 4], ["iCol", TA.col, 4], ["iLook", TA.look, 2]].map(([n, a, k]) => { const at = new THREE.InstancedBufferAttribute(a, k); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, at); return at; });
    g.instanceCount = 0;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
      uniforms: { pxK: { value: 0.002 } },
      vertexShader: [
        "attribute vec3 iHead; attribute vec4 iDir; attribute vec4 iCol; attribute vec2 iLook;",
        "uniform float pxK; varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vCore;",
        "void main(){",
        "  vec3 p = iHead - iDir.xyz * iDir.w * (1.0 - position.y);",
        "  vec3 toCam = cameraPosition - p; float d = length(toCam);",
        "  vec3 side = cross(iDir.xyz, toCam); float sl = length(side); side = sl > 1e-4 ? side / sl : vec3(0.0, 1.0, 0.0);",
        "  float w = max(iCol.w, d * pxK * iLook.x);",                       // never thinner than iLook.x pixels
        "  p += side * w * position.x;",
        "  vUv = position.xy; vCol = iCol.rgb;",
        "  vCore = clamp(iCol.w / w, 0.25, 1.0);",                          // far away the white core shrinks inside the glow
        "  vA = iLook.y * (1.0 - smoothstep(2600.0, 4200.0, d));",
        "  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);",
        "}"
      ].join("\n"),
      fragmentShader: [
        "varying vec2 vUv; varying vec3 vCol; varying float vA; varying float vCore;",
        "void main(){",
        "  float x = min(abs(vUv.x), 1.0), y = clamp(vUv.y, 0.0, 1.0);",   // clamped: pow() of a value a hair below 0 is NaN on some GPUs
        "  float glow = (1.0 - x) * (1.0 - x);",
        "  float core = exp(-x * x / (0.06 * vCore + 0.02));",
        "  float along = pow(max(y, 1e-4), 1.6) * smoothstep(1.0, 0.93, y) + smoothstep(0.9, 1.0, y) * 0.6;", // bright near the head, fading down the tail
        "  float a = clamp((glow * 0.7 + core) * along * vA, 0.0, 1.0);",
        "  vec3 c = mix(vCol, vec3(1.0, 0.97, 0.88), core * 0.85) * (glow * 0.9 + core * 1.6) * along * vA;",
        "  gl_FragColor = vec4(max(c, vec3(0.0)), a * 0.75);",
        "}"
      ].join("\n")
    });
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.renderOrder = 9; m.layers.set(RJ.LATE);
    m.count = 0; m.instanceMatrix = { needsUpdate: false }; // the old InstancedMesh fields some code still touches
    return m;
  }
  C.init = function (scene) {
    C.tracers = tracerMesh();
    scene.add(C.tracers);
    C.bullets = [];
    for (let i = 0; i < MAXB; i++) C.bullets.push({ p: V3(), v: V3(), life: 0, owner: null, dmg: 0 });
    C.bi = 0;
    // missile mesh template
    const mg = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.2, 8), new THREE.MeshLambertMaterial({ color: 0xe8e8e4 }));
    body.geometry.rotateX(Math.PI / 2); mg.add(body);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.45, 8), new THREE.MeshLambertMaterial({ color: 0x9aa0a6 }));
    nose.geometry.rotateX(-Math.PI / 2); nose.position.z = -1.82; mg.add(nose);
    const fins = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.02, 0.35), body.material); fins.position.z = 1.4; mg.add(fins);
    const fins2 = fins.clone(); fins2.rotation.z = Math.PI / 2; mg.add(fins2);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.6, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
    flame.geometry.rotateX(Math.PI / 2); flame.position.z = 2.4; flame.name = "flame"; flame.layers.set(RJ.LATE); mg.add(flame);
    C.missileTpl = mg;
    const bg = new THREE.Group();
    const bb = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.4, 8), new THREE.MeshLambertMaterial({ color: 0x4f5546 }));
    bb.geometry.rotateX(Math.PI / 2); bg.add(bb);
    C.bombTpl = bg;
  };

  C.reset = function () {
    if (RJ.nuke) RJ.nuke.reset(); if (RJ.meteor) RJ.meteor.reset();
    C.aircraft.forEach((a) => a.dispose());
    C.aircraft = [];
    C.missiles.forEach((m) => RJ.scene.remove(m.mesh)); C.missiles = [];
    if (RJ.missileFx) RJ.missileFx.clear();
    C.bombs.forEach((b) => RJ.scene.remove(b.mesh)); C.bombs = [];
    if (RJ.missileFx) C.flares.forEach((f) => { if (!f.chaff) RJ.missileFx.flareEnd(f); });
    C.flares = [];
    if (C.crowdMesh) C.crowdMesh.visible = false;
    if (RJ.airspace) RJ.airspace.clear();
    if (RJ.wreck) RJ.wreck.clear();
    for (const b of C.bullets) b.life = 0;
    C.tracers.count = 0; C.tracers.geometry.instanceCount = 0;
  };
  C.add = function (ac) { C.aircraft.push(ac); return ac; };
  /** Take an aircraft out of the world (Free Flight traffic leaving the area, or a wreck that has burnt out). */
  C.remove = function (ac) {
    const i = C.aircraft.indexOf(ac);
    if (i < 0) return;
    ac.alive = false; ac.state = "dead";
    for (const o of C.aircraft) if (o.target === ac) { o.target = null; o.lockT = 0; o.locked = false; }
    for (const m of C.missiles) if (m.target === ac) m.lost = true;
    if (ac._srib && RJ.missileFx) RJ.missileFx.smoke(ac, null);
    ac.dispose(); C.aircraft.splice(i, 1);
  };
  /* Neutral aircraft (Free Flight traffic, airshows) are never picked automatically: only an aircraft that is
   * already hostile is. all = true includes them (the player cycling targets on purpose). */
  C.enemiesOf = (ac, all) => C.aircraft.filter((o) => o.alive && o.team !== ac.team && (all || !o.neutral));
  C.friendsOf = (ac) => C.aircraft.filter((o) => o.alive && o.team === ac.team && o !== ac);

  /* ======================= GUNS ======================= */
  /** Fire the gun for this frame if the trigger is held. Gun heat stops a held trigger from working forever. */
  const _nose = new THREE.Vector3();
  C.fireGun = function (ac, dt, aimDir) {
    const g = ac.spec.gun;
    ac.firing = false;
    if (!g || g.turret || !ac.alive || !ac.input.guns || ac.overheated) return false;
    // guns never run out of ammunition, for any aircraft in any mode (gun heat still pauses a very long burst)
    if (!C.infiniteGuns && ac.isPlayer && C.ammoOf(ac) <= 0) { if (!ac._dryT || ac.time - ac._dryT > 2) { ac._dryT = ac.time; RJ.emit("gunsEmpty", ac); } return false; }
    ac.firing = true;
    ac.gunAcc = (ac.gunAcc || 0) + dt * g.rate;
    let fired = 0;
    while (ac.gunAcc >= 1) {
      ac.gunAcc -= 1;
      // nose pointed off the flight path (Cobra, post-stall): the gun fires where the nose points
      spawnBullet(ac, aimDir || ((ac.mnvP || ac.mnvY) ? _nose.set(0, 0, -1).applyQuaternion(ac.mesh.quaternion) : ac.fwd), g, fired);
      fired++;
      if (!C.infiniteGuns && ac.isPlayer && !(RJ.game.mode && RJ.game.mode.infAmmo)) { ac.ammo--; if (ac.ammo <= 0) { ac.firing = false; break; } }
      ac.gunHeat += g.heat;
      if (ac.gunHeat >= 1) { ac.gunHeat = 1; ac.overheated = true; ac.firing = false; break; }
    }
    return fired > 0;
  };
  function spawnBullet(ac, dir, g, k) {
    const b = C.bullets[C.bi]; C.bi = (C.bi + 1) % MAXB;
    const s = g.spread;
    b.v.copy(dir).add(tv.set((Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2, (Math.random() - 0.5) * s * 2)).normalize().multiplyScalar(g.speed).add(ac.vel);
    const muzzle = ac.vis.cockpit.z + 1.5;
    b.p.copy(ac.pos).addScaledVector(ac.fwd, -muzzle + 2).addScaledVector(ac.right, (k % 2 ? 0.6 : -0.6) * (ac.id === "p51" ? 4 : 1));
    b.life = b.life0 = 2.4; b.owner = ac; b.dmg = g.dmg; b.col = g.color || 0xffd27a; b.len = g.laser ? 2.6 : 1;
    ac._rnd = ((ac._rnd || 0) + 1) % 3; b.tr = g.laser || ac._rnd === 0; // every third round a tracer (lasers: every bolt)
    ac.stats.shots++;
    if (k === 0) muzzleFx(ac, b.p, dir, g);
  }
  /** Muzzle flash: a white-hot star, a short cone of flame and sparks thrown forward, a puff of gun smoke that falls
   * behind, and a flicker of light on the nose (player's jet, or any jet near the camera). */
  function muzzleFx(ac, p, dir, g) {
    const fx = RJ.fx, v = ac.vel, big = g.brrt ? 1.6 : 1, cam = RJ.camera;
    const d = cam ? cam.position.distanceTo(p) : 0;
    fx.muzzle(p, v, (g.brrt ? 3.5 : 2) * (0.85 + Math.random() * 0.4));
    if (d > 2500) return;
    if (g.laser) return;
    fx.fireP.spawn(p.x, p.y, p.z, v.x + dir.x * 60, v.y + dir.y * 60, v.z + dir.z * 60, 0.05, 1.4 * big, 3.2 * big, 1, 0.75, 0.35, 0.85, 0, 0);
    for (let i = 0; i < 3; i++) {
      const sp = 120 + Math.random() * 160;
      fx.fireP.spawn(p.x, p.y, p.z, v.x + dir.x * sp + (Math.random() - 0.5) * 50, v.y + dir.y * sp + (Math.random() - 0.5) * 50, v.z + dir.z * sp + (Math.random() - 0.5) * 50, 0.06 + Math.random() * 0.06, 0.35, 0.15, 1, 0.85, 0.5, 1, 0, 3);
    }
    if ((ac._smk = (ac._smk || 0) + 1) % 2 === 0) fx.smokeP.spawn(p.x, p.y, p.z, v.x * 0.92 + (Math.random() - 0.5) * 3, v.y * 0.92 + (Math.random() - 0.5) * 3, v.z * 0.92 + (Math.random() - 0.5) * 3, 0.7 + Math.random() * 0.5, 0.8 * big, 4.5 * big, 0.72, 0.72, 0.74, 0.32, 0, 2.5);
    if ((ac.isPlayer || d < 400) && fx.lightLevel < 0.75) { fx.light.position.copy(p); fx.light.color.setHex(0xffc27a); fx.lightLevel = 0.55 + Math.random() * 0.25; }
  }
  /* Impacts. On a jet: a small white pop on the skin where the round struck, sparks glancing off along the bullet's path,
   * now and then a scrap of panel, and a puff of torn paint and soot. A miss shows none of this: the tracer flies on.
   * On the ground: a dust kick with dirt thrown up; on water: a white splash column. Capped per frame. */
  let fxBudget = 0;
  const _hk = V3(), _hd = V3();
  function hitFx(p, ac, dir) {
    const fx = RJ.fx, cam = RJ.camera, vel = ac.vel;
    if (RJ.missileFx && RJ.missileFx.skinPoint) p = RJ.missileFx.skinPoint(ac, p, _hk);
    const d2 = cam ? cam.position.distanceToSquared(p) : 0;
    if (fxBudget <= 0 || d2 > 9e6) { fx.spark(p, vel); return; }
    fxBudget -= 2;
    // rounds arrive far faster than the eye can count: every other one pops, one in four smokes, all of them spark
    const n = (ac._hitN = (ac._hitN || 0) + 1), full = n % 2 === 1;
    const v = _hd.copy(dir).normalize();
    fx.sparks(p, full ? 7 : 4, vel.x * 0.95, vel.y * 0.95, vel.z * 0.95, 95, v, 0.95, 0.36, 0.3);
    if (!full) return;
    fx.fireP.spawn(p.x, p.y, p.z, vel.x, vel.y, vel.z, 0.075, 1.8, 4.8, 1, 0.95, 0.8, 1, 0, 0);
    fx.fireP.spawn(p.x, p.y, p.z, vel.x, vel.y, vel.z, 0.17, 1.5, 2.6, 1, 0.55, 0.2, 0.9, 0, 0);
    if (n % 4 !== 1) return;
    const g = 0.2 + Math.random() * 0.2;
    fx.smokeP.spawn(p.x, p.y, p.z, vel.x * 0.82, vel.y * 0.82, vel.z * 0.82, 0.7 + Math.random() * 0.4, 0.9, 3.8, g, g * 0.97, g * 0.92, 0.6, 0, 2.2);
    if (d2 < 1.5e6 && n % 12 === 1 && !ac.beastPart && RJ.missileFx && RJ.missileFx.debris) RJ.missileFx.debris(p, vel, 1, false, ac);
    if (d2 < 1.44e6 && fx.lightLevel < 0.45) { fx.light.position.copy(p); fx.light.color.setHex(0xffd090); fx.lightLevel = 0.45; }
  }
  function groundFx(p) {
    const fx = RJ.fx, cam = RJ.camera;
    if (fxBudget <= 0 || !cam || cam.position.distanceToSquared(p) > 1.2e7) return;
    fxBudget--;
    const W = RJ.world, wet = W.isWaterAt ? W.isWaterAt(p.x, p.z) : p.y < 1, y = W.ground(p.x, p.z) + 0.3;
    if (wet) {
      for (let i = 0; i < 6; i++) fx.smokeP.spawn(p.x + (Math.random() - 0.5) * 1.5, y, p.z + (Math.random() - 0.5) * 1.5, (Math.random() - 0.5) * 5, 14 + Math.random() * 16, (Math.random() - 0.5) * 5, 0.9 + Math.random() * 0.6, 0.8, 4, 0.96, 0.98, 1, 0.8, -14, 0.5);
      fx.smokeP.spawn(p.x, y, p.z, 0, 1.5, 0, 1.6, 2, 7, 0.95, 0.97, 1, 0.35, 0, 0.5); // mist
    } else {
      fx.fireP.spawn(p.x, y, p.z, 0, 2, 0, 0.06, 1.2, 2.4, 1, 0.8, 0.45, 0.8, 0, 0);
      for (let i = 0; i < 4; i++) fx.smokeP.spawn(p.x, y, p.z, (Math.random() - 0.5) * 8, 6 + Math.random() * 10, (Math.random() - 0.5) * 8, 1.4 + Math.random(), 1.2, 6, 0.55, 0.47, 0.38, 0.6, -3, 0.8);
      for (let i = 0; i < 4; i++) fx.smokeP.spawn(p.x, y, p.z, (Math.random() - 0.5) * 14, 8 + Math.random() * 14, (Math.random() - 0.5) * 14, 0.7 + Math.random() * 0.5, 0.3, 0.3, 0.25, 0.2, 0.16, 1, -9.8, 0.3); // dirt clods
    }
  }
  /* Real magazines (rounds) for the player's gun: what each airframe actually carries. */
  const ROUNDS = { f22: 480, f35a: 181, f15ex: 940, f16: 511, fa18e: 412, f15c: 940, a10: 1174, f14: 675, f4: 639, p51: 1880, yf23: 480, su57: 150 };
  C.ammoOf = function (ac) {
    const g = ac.spec.gun; if (!g || g.turret) return 0;
    if (ac.ammo == null) ac.ammo = ac.ammoMax = ROUNDS[ac.id] || Math.round(g.rate * 5.5);
    return ac.ammo;
  };
  C.infiniteGuns = true;
  C.rearmGun = (ac) => { ac.ammo = null; C.ammoOf(ac); };
  /** Rear turret (B-52): auto-fires at the nearest enemy behind. */
  function turret(ac, dt) {
    const g = ac.spec.gun;
    if (!g || !g.turret || !ac.alive || ac.neutral) return;
    let best = null, bd = 1300;
    for (const e of C.enemiesOf(ac)) {
      const d = e.pos.distanceTo(ac.pos);
      if (d > bd) continue;
      const rel = tv.copy(e.pos).sub(ac.pos).normalize();
      if (rel.dot(ac.fwd) > -0.5) continue;
      best = e; bd = d;
    }
    ac.firing = !!best && !ac.overheated;
    if (!ac.firing) return;
    const tof = bd / g.speed;
    const aim = tv2.copy(best.pos).addScaledVector(best.vel, tof).sub(ac.pos).normalize();
    ac.gunAcc = (ac.gunAcc || 0) + dt * g.rate;
    while (ac.gunAcc >= 1) {
      ac.gunAcc -= 1;
      const b = C.bullets[C.bi]; C.bi = (C.bi + 1) % MAXB;
      b.v.copy(aim).add(tv.set((Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02)).normalize().multiplyScalar(g.speed).add(ac.vel);
      b.p.copy(ac.pos).addScaledVector(ac.fwd, -ac.vis.dims.len * 0.5);
      b.life = b.life0 = 1.6; b.owner = ac; b.dmg = g.dmg; b.col = 0xffd27a; b.len = 1;
      ac._rnd = ((ac._rnd || 0) + 1) % 3; b.tr = ac._rnd === 0;
      ac.gunHeat += g.heat; ac.stats.shots++;
      if (ac.gunHeat >= 1) { ac.overheated = true; break; }
    }
  }

  const mtx = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = V3(1, 1, 1), Z = V3(0, 0, 1);
  const LIVE = [];
  const GUN_NEAR = 1.5; // hit-sphere scale for friendly rounds vs enemy aircraft
  function updateBullets(dt) {
    let n = 0;
    fxBudget = 14;
    const cam = RJ.camera, TR = C.tracers;
    if (cam && RJ.renderer) TR.material.uniforms.pxK.value = 2 * Math.tan(cam.fov * DEG / 2) / Math.max(200, RJ.renderer.domElement.height);
    LIVE.length = 0;
    let pTeam = null;
    for (const ac of C.aircraft) { if (ac.alive) LIVE.push(ac); if (ac.isPlayer && !ac.remote) pTeam = ac.team; }
    const ff = RJ.game.friendlyFire;
    for (const b of C.bullets) {
      if (b.life <= 0) continue;
      b.life -= dt;
      const p0x = b.p.x, p0y = b.p.y, p0z = b.p.z;
      b.p.addScaledVector(b.v, dt);
      b.v.y -= RJ.G0 * dt;
      // hit test: segment vs aircraft spheres
      const sx = b.p.x - p0x, sy = b.p.y - p0y, sz = b.p.z - p0z, reach = Math.abs(sx) + Math.abs(sy) + Math.abs(sz);
      // the player's and wingmen's rounds count as hits when they pass close to an enemy jet, not only on contact
      // (enemy fire at us and hits on giant beasts keep the plain airframe radius)
      const near = pTeam != null && b.owner && !b.owner.remote && b.owner.team === pTeam;
      for (const ac of LIVE) {
        const r = near && ac.team !== pTeam && !ac.beastPart ? ac.radius * GUN_NEAR : ac.radius;
        const dx = ac.pos.x - p0x, dy = ac.pos.y - p0y, dz = ac.pos.z - p0z;
        if (Math.abs(dx) > reach + r || Math.abs(dz) > reach + r || Math.abs(dy) > reach + r) continue;
        if (!ac.alive || ac === b.owner || (b.owner && ac.team === b.owner.team && !ff)) continue;
        const sl = sx * sx + sy * sy + sz * sz;
        let t = sl > 0 ? (dx * sx + dy * sy + dz * sz) / sl : 0;
        t = RJ.clamp(t, 0, 1);
        const cx = p0x + sx * t - ac.pos.x, cy = p0y + sy * t - ac.pos.y, cz = p0z + sz * t - ac.pos.z;
        if (cx * cx + cy * cy + cz * cz < r * r) {
          b.life = 0;
          if (!(b.owner && b.owner.remote)) ac.damage(b.dmg, b.owner, "gun"); // a remote shooter's game scores its own hits
          if (b.owner) { b.owner.stats.hits++; if (b.owner.isPlayer) RJ.emit("hitmarker", ac); }
          hitFx(tv.set(p0x + sx * t, p0y + sy * t, p0z + sz * t), ac, b.v);
          break;
        }
      }
      if (b.life <= 0) continue;
      if (b.p.y < 60 || (b.life < 2.2 && Math.random() < 0.05)) {
        const gnd = RJ.world.ground(b.p.x, b.p.z);
        if (b.p.y < gnd) { b.life = 0; if (Math.random() < 0.3) RJ.fx.dust(b.p, 0.08); groundFx(b.p); continue; }
      }
      if (n < MAXB) {
        // streak from the head back along the velocity: never longer than the path flown since the muzzle
        const sp = b.v.length() || 1, laser = (b.len || 1) > 1, age = (b.life0 || 2.4) - b.life;
        const L = Math.min(laser ? 26 : b.tr ? 0.05 * sp : 0.022 * sp, sp * Math.max(age, 0.004) + 2);
        const H = TA.head, D = TA.dir, Cc = TA.col, K = TA.look, i3 = n * 3, i4 = n * 4;
        H[i3] = b.p.x; H[i3 + 1] = b.p.y; H[i3 + 2] = b.p.z;
        D[i4] = b.v.x / sp; D[i4 + 1] = b.v.y / sp; D[i4 + 2] = b.v.z / sp; D[i4 + 3] = L;
        _bc.setHex(b.col || 0xffd27a);
        if (laser) _bc.multiplyScalar(1.6);
        else if (b.tr) _bc.setRGB(1, 0.42 + 0.25 * _bc.g, 0.12); // tracer compound burns orange-red around the white core
        Cc[i4] = _bc.r; Cc[i4 + 1] = _bc.g; Cc[i4 + 2] = _bc.b;
        Cc[i4 + 3] = laser ? 0.5 : b.tr ? 0.22 : 0.06;          // physical half-width (m)
        K[n * 2] = laser ? 3.5 : b.tr ? 2.6 : 0.7;               // minimum half-width in pixels
        K[n * 2 + 1] = laser ? 1 : b.tr ? 1 : 0.35;             // brightness
        n++;
      }
    }
    C.tracers.count = n;
    TR.geometry.instanceCount = n;
    for (const at of TA.attrs) {
      if (at.addUpdateRange) { at.clearUpdateRanges(); at.addUpdateRange(0, Math.max(1, n) * at.itemSize); } else { at.updateRange.offset = 0; at.updateRange.count = Math.max(1, n) * at.itemSize; }
      at.needsUpdate = true;
    }
  }

  /* ======================= MISSILE KINDS (Merge Update) =======================
   * Every missile is a heat seeker (SRM: short range, quick lock, wide off-boresight on AIM-9X jets, fooled by
   * flares, can't be notched) or a radar missile (MRM: long range, slower lock, fooled by chaff and by "notching":
   * flying at 90° to it so your speed toward it drops into the radar's Doppler blind spot). Mixed loadouts carry a
   * share of each; the player picks with the weapon key, AI pilots pick by range. Motors burn out and the missile
   * coasts, slowing with drag (thicker air low down, every hard turn costs it energy), so a missile fired too far
   * away or at a fleeing target runs out of energy and falls short: the launch zone on the HUD shows where it won't. */
  const KIN = {
    ir: { boost: 420, boostT: 1.3, sus: 140, burn: 2.4, top: 950, cd: 3.4e-4, life: 13, vmin: 260, g: 40, rmin: 300 },
    radar: { boost: 330, boostT: 1.5, sus: 150, burn: 4.6, top: 1250, cd: 2.0e-4, life: 26, vmin: 280, g: 32, rmin: 800 },
    heavy: { boost: 280, boostT: 2.0, sus: 130, burn: 7.0, top: 1450, cd: 1.3e-4, life: 36, vmin: 300, g: 22, rmin: 1400 }
  };
  C.KIN = KIN;
  /** The hangar-selected missile's own numbers (weapons.js), or null on standard missiles. */
  const profOf = (ac) => (RJ.weapons && RJ.weapons.profile ? RJ.weapons.profile(ac) : null);
  C.kinFor = function (ac, kind) { const P = profOf(ac); return P ? P.kin : KIN[kind === "ir" ? "ir" : /aim-54|phoenix|aim-47/.test(mslName(ac)) ? "heavy" : "radar"]; };
  const mslName = (ac) => ((ac.spec.msl && ac.spec.msl.name) || "").toLowerCase();
  /** How many of each kind this airframe carries: { ir, radar }. */
  C.loadout = function (ac) {
    if (ac._lo) return ac._lo;
    const n = (ac.spec.msl && ac.spec.msl.n) || 0, nm = mslName(ac), P = profOf(ac);
    if (P) { ac._lo = P.seek === "ir" ? { ir: n, radar: 0 } : { ir: 0, radar: n }; ac._usedIr = 0; ac._usedRd = 0; return ac._lo; } // the hangar's pick fills every station
    const ir = /aim-9|sidewinder|r-73/.test(nm), rad = /aim-120|aim-7|amraam|aim-54|phoenix|aim-47|r-77|defensive|fictional|hypersonic|missiles/.test(nm);
    let a = 0;
    if (ir && rad) a = Math.min(n - 1, Math.max(2, Math.round(n / 3))); else if (ir) a = n;
    ac._lo = { ir: a, radar: n - a };
    ac._usedIr = 0; ac._usedRd = 0;
    return ac._lo;
  };
  /** Missiles of each kind still on the rails (follows ac.missiles when something rearms the jet). */
  C.avail = function (ac) {
    const lo = C.loadout(ac);
    let ir = lo.ir - ac._usedIr, rd = lo.radar - ac._usedRd;
    while (ir + rd < ac.missiles && (ac._usedRd > 0 || ac._usedIr > 0)) { if (ac._usedRd > 0) { ac._usedRd--; rd++; } else { ac._usedIr--; ir++; } }
    while (ir + rd > ac.missiles && (ir > 0 || rd > 0)) { if (rd > 0 && rd >= ir) { ac._usedRd++; rd--; } else { ac._usedIr++; ir--; } }
    return { ir, radar: rd };
  };
  /** The missile type (missilefx) a kind fires on this jet. */
  function typeForKind(ac, kind) {
    const nm = mslName(ac);
    if (kind === "ir") return "ir";
    if (/aim-54|phoenix|aim-47/.test(nm)) return "heavy";
    if (/hypersonic|proton|concussion/.test(nm)) return "exp";
    return "radar";
  }
  /** Seeker of a fired missile type: ir | radar | special (X-99 and sci-fi weapons keep their own rules). */
  C.seekerOfType = function (type) {
    if (!type) return "radar";
    let base = type;
    if (/^w_/.test(type) && RJ.weapons) { const w = RJ.weapons.byId(type.slice(2)); if (w && w.p) return w.p.seek; base = w ? w.base : "radar"; }
    if (base === "ir") return "ir";
    if (base === "radar") return "radar";
    if (base === "heavy") return "heavy";
    return "special";
  };
  /** Seeker field of view, lock range and lock time for a kind on this jet. */
  C.seekerFor = function (ac, kind) {
    const m = ac.spec.msl || {}, nm = mslName(ac), P = profOf(ac);
    if (P) return { cone: Math.max(P.cone, m.cone >= 180 ? 180 : 0), range: P.range, lock: P.lock };
    if (m.cone >= 180) return { cone: m.cone, range: m.range, lock: m.lock };
    if (kind === "ir") {
      const x9 = /9x/.test(nm), hmd = x9 && ac.isPlayer && RJ.bfm && RJ.bfm.padlock;
      return { cone: x9 ? (hmd ? 90 : 60) : 28, range: Math.min(m.range || 4000, x9 ? 5200 : 3800), lock: (m.lock || 1) * 0.55, hmd };
    }
    return { cone: m.cone || 35, range: m.range || 6000, lock: m.lock || 1 };
  };
  /** The kind the jet will fire next: the player's selection, or for AI the best for this shot. */
  C.kindFor = function (ac, t) {
    const av = C.avail(ac);
    if (!av.ir && !av.radar) return null;
    if (!av.ir) return "radar";
    if (!av.radar) return "ir";
    if (ac.isPlayer && ac.wsel) return ac.wsel;
    if (!t) return "radar";
    const d = t.pos.distanceTo(ac.pos), s = C.seekerFor(ac, "ir");
    const ang = Math.acos(RJ.clamp(tv.copy(t.pos).sub(ac.pos).normalize().dot(ac.fwd), -1, 1)) / DEG;
    return d < s.range * 0.8 && ang < s.cone ? "ir" : "radar";
  };
  /** Player: step the selected missile (SRM ↔ MRM). */
  C.selectWeapon = function (ac) {
    const av = C.avail(ac), W1 = ac._wpn;
    if (W1 && W1.p) { RJ.ui.flash(W1.name.toUpperCase(), ac.missiles > 0 ? W1.p.how : "No missiles left", 1.6); return; }
    if (!av.ir || !av.radar) { RJ.ui.flash(av.ir ? "SRM ONLY" : av.radar ? "MRM ONLY" : "NO MISSILES", av.ir ? "Heat seekers" : av.radar ? "Radar missiles" : null, 0.9); ac.wsel = av.ir ? "ir" : "radar"; return; }
    ac.wsel = (ac.wsel || "radar") === "radar" ? "ir" : "radar";
    ac.lockT = 0; ac.locked = false;
    RJ.ui.flash(ac.wsel === "ir" ? "SRM · HEAT SEEKER" : "MRM · RADAR MISSILE", ac.wsel === "ir" ? "Short range, quick lock, beats chaff" : "Long range, beats flares", 1.1);
    RJ.audio.beep(ac.wsel === "ir" ? 1500 : 900, 0.05, 0.05);
  };

  /* ======================= LOCK-ON ======================= */
  /** Is target inside ac's missile seeker cone and range? */
  C.inSeeker = function (ac, t, kind) {
    const m = ac.spec.msl;
    if (!m || !m.n || !t || !t.alive) return false;
    kind = kind || C.kindFor(ac, t) || "radar";
    const sk = C.seekerFor(ac, kind);
    const as = ac.isPlayer && C.lockAssist; // Free Flight: a friendlier seeker for the player
    const d = tv.copy(t.pos).sub(ac.pos);
    const dist = d.length();
    if (dist > sk.range * (as ? as.range : 1)) return false;
    const ang = Math.acos(RJ.clamp(d.dot(ac.fwd) / dist, -1, 1)) / DEG;
    return ang <= sk.cone * (as ? as.cone : 1);
  };
  function updateLock(ac, dt) {
    const m = ac.spec.msl;
    if (!m || !m.n || ac.missiles <= 0) { ac.lockT = 0; ac.locked = false; return; }
    const t = ac.target;
    const kind = t ? C.kindFor(ac, t) : null;
    if (t && t.alive && kind && C.inSeeker(ac, t, kind)) {
      // stealth hides you from radar, not from a heat seeker; a jammer only fights radar
      const P = profOf(ac), resist = kind === "ir" || (P && P.seek === "optical") ? 1 : (t.spec.stealth || 1) * (t.stealthX || 1) * (t.spec.jammer ? 2 : 1);
      ac.lockKind = kind;
      ac.lockT = Math.min(1, ac.lockT + dt / (C.seekerFor(ac, kind).lock * resist * (ac.isPlayer && C.lockAssist ? C.lockAssist.time : 1)));
      t.lockedByT = Math.max(t.lockedByT, 0.25);
      ac.locked = ac.lockT >= 1;
    } else { ac.lockT = Math.max(0, ac.lockT - dt * 2); ac.locked = false; }
  }
  /** Pick the enemy closest to the nose (for the player's target cycling). */
  C.cycleTarget = function (ac) {
    const list = C.enemiesOf(ac, true).map((e) => {
      const d = tv.copy(e.pos).sub(ac.pos); const dist = d.length();
      return { e, ang: Math.acos(RJ.clamp(d.dot(ac.fwd) / dist, -1, 1)), dist };
    }).sort((a, b) => a.ang - b.ang);
    if (!list.length) { ac.target = null; return; }
    const idx = list.findIndex((x) => x.e === ac.target);
    ac.target = list[(idx + 1) % list.length].e;
    ac.lockT = 0; ac.locked = false;
  };
  C.autoTarget = function (ac) {
    if (ac.target && ac.target.alive) return;
    let best = null, bs = Infinity;
    for (const e of C.enemiesOf(ac)) {
      const d = tv.copy(e.pos).sub(ac.pos); const dist = d.length();
      const ang = Math.acos(RJ.clamp(d.dot(ac.fwd) / dist, -1, 1));
      const s = ang * 3000 + dist + (C.crowd ? (e._tby || 0) * 1500 : 0); // big battles: spread attackers over the bandits
      if (s < bs) { bs = s; best = e; }
    }
    ac.target = best; ac.lockT = 0; ac.locked = false;
  };

  /* ======================= MISSILES ======================= */
  C.fireMissile = function (ac) {
    const m = ac.spec.msl;
    if (!m || ac.missiles <= 0 || ac.mslCd > 0 || !ac.alive) return false;
    if (!ac.locked || !ac.target || !ac.target.alive) return false;
    const kind = C.kindFor(ac, ac.target) || "radar";
    if (!(ac.isPlayer && RJ.game.mode && RJ.game.mode.infMsl)) { C.avail(ac); ac.missiles--; if (kind === "ir") ac._usedIr++; else ac._usedRd++; }
    const P = profOf(ac); ac.mslCd = P ? P.reload : 1.1; ac.stats.msl++;
    ac._mslKind = kind;
    const ok = C.launchMissile(ac, ac.target);
    ac._mslKind = null; ac.lockT = Math.min(ac.lockT, 0.999); ac.locked = C.kindFor(ac, ac.target) === kind && ac.locked; // the next shot of another kind locks afresh
    return ok;
  };
  /** Put a missile in the air from ac toward target (no lock or ammo checks: also used for network copies). */
  C.launchMissile = function (ac, target) {
    const m = ac.spec.msl || {};
    if (!target) return false;
    const MF = RJ.missileFx, kind0 = ac._mslKind;
    const wpn = MF && !ac._mslType ? ac._wpn : null; // the hangar's pick: every shot
    const type = MF ? (wpn ? wpn.fx : kind0 && !ac._mslType ? typeForKind(ac, kind0) : MF.typeFor(ac)) : null;
    const mesh = MF ? MF.mesh(type) : C.missileTpl.clone();
    if (wpn) RJ.weapons.dress(mesh, wpn); // the hangar-selected missile model, with its own motor and trail
    RJ.scene.add(mesh);
    // off the next loaded pylon (weapons.js): it drops clear with the jet's speed, then the motor lights
    const kindNow = kind0 || (C.seekerOfType(type) === "ir" ? "ir" : "radar");
    const pyl = RJ.weapons && RJ.weapons.release ? RJ.weapons.release(ac, kindNow, V3()) : null;
    const side = (ac.missiles + (ac.stats ? ac.stats.msl : 0)) % 2 ? 1 : -1;
    const p = pyl ? pyl.pos : ac.pos.clone().addScaledVector(ac.right, side * Math.min(3, ac.vis.dims.span * 0.25)).addScaledVector(ac.up, -1.2);
    const msl = {
      owner: ac, target, pos: p, vel: ac.vel.clone().addScaledVector(ac.up, pyl ? -5 : -12), mesh, type,
      speed: ac.speed, top: (m.speed || 950), t: 0, burn: 3.2, life: 16, decoyed: null, lost: false, trailT: 0, ign: 0,
      gLimit: m.speed ? 25 : 32, dmg: m.speed ? 95 : 80
    };
    msl.seeker = C.seekerOfType(type);
    msl.kin = msl.seeker === "special" ? null : KIN[msl.seeker === "heavy" ? "heavy" : msl.seeker];
    if (msl.kin) { msl.burn = msl.kin.burn; msl.life = msl.kin.life; msl.notchT = 0; msl.top = m.speed && msl.seeker !== "ir" ? Math.max(msl.kin.top, m.speed) : msl.kin.top; }
    const P = wpn && wpn.p;
    if (P) { msl.prof = P; msl.kin = P.kin; msl.burn = P.kin.burn; msl.life = P.kin.life; msl.top = P.kin.top; msl.notchT = 0; msl.offT = 0; msl.dmg = P.dmg; if (P.splash) msl.splash = P.splash; }
    mesh.position.copy(p); mesh.quaternion.setFromUnitVectors(Z, tv.copy(ac.fwd).negate()); // leaves the rail pointing where the jet points
    if (MF) MF.launch(msl); if (P) msl.gLimit = P.g; // per-type turn limit, ignition delay, release puff
    if (pyl && MF && !(MF.TYPES[type] || {}).energy) { const i0 = msl.ign || 0; msl.ign = Math.max(i0, 0.36 + Math.random() * 0.12); msl.burn += msl.ign - i0; msl.life += msl.ign - i0; msl.pylon = true; } // a visible drop off the pylon before the motor lights
    if (ac._mslTune) ac._mslTune(msl); // X-99 specials: speed, damage, blast radius
    if (ac.isPlayer && C.lockAssist) { msl.burn *= C.lockAssist.burn; msl.assist = true; } // Free Flight: the motor burns long enough to reach the longer lock range
    if (m.cone >= 180) {
      // all-aspect defensive launch: eject the missile toward the target so its seeker starts on it
      msl.vel.copy(target.pos).sub(p).normalize().multiplyScalar(Math.max(ac.speed * 0.6, 180));
      msl.speed = msl.vel.length();
    }
    C.missiles.push(msl);
    if (wpn) RJ.weapons.sync(ac); // that station is empty now
    target.incoming.push(msl);
    RJ.emit("missile", { msl, by: ac });
    return true;
  };

  function updateMissiles(dt) {
    if (RJ.missileFx) RJ.missileFx.tick(dt);
    for (let i = C.missiles.length - 1; i >= 0; i--) {
      const m = C.missiles[i];
      m.t += dt; m.life -= dt;
      // off the rail / out of the bay: the missile falls clear of the jet for a moment before its motor lights
      // (missilefx sets m.ign per type), so it visibly separates instead of shooting out at full speed
      if (m.t < (m.ign || 0)) {
        m.vel.y -= RJ.G0 * dt; m.vel.multiplyScalar(1 - 0.08 * dt);
        m.pos.addScaledVector(m.vel, dt); m.speed = m.vel.length();
        m.mesh.position.copy(m.pos);
        m.mesh.quaternion.setFromUnitVectors(Z, tv.copy(m.vel).normalize().negate()); // rebuilt each step: the roll on top never accumulates
        if (RJ.missileFx && m.type) RJ.missileFx.update(m, dt, 0);
        if (m.pos.y < RJ.world.ground(m.pos.x, m.pos.z)) detonate(m, i, null); // dropped low: it can hit the ground before the motor lights
        continue;
      }
      const K = m.kin;
      if (K) {
        // boost, sustain, then coast: drag grows with speed² and air density, gravity pulls on climbs, every hard
        // turn costs energy (induced drag): a missile that has to chase a turning, fleeing jet slows down fast
        const bt = m.t - (m.ign || 0), rr = RJ.rho(m.pos.y);
        const thrust = m.t < m.burn ? (bt < K.boostT ? K.boost : K.sus) : 0;
        const drag = K.cd * rr * m.speed * m.speed * (m.assist ? 0.55 : 1) + (m.turnG || 0) * RJ.G0 * 0.09;
        m.speed += (thrust - drag - RJ.G0 * (m.vel.y / Math.max(m.speed, 1))) * dt;
        if (m.t < m.burn) m.speed = Math.min(m.speed, m.top + m.owner.speed * 0.3);
        m.speed = Math.max(120, m.speed);
      } else if (m.t < m.burn) m.speed = Math.min(m.top + m.owner.speed * 0.3, m.speed + (m.t - (m.ign || 0) < 1.2 ? 330 : 200) * dt);
      else m.speed = Math.max(150, m.speed - (40 + m.speed * 0.04) * dt * (0.4 + RJ.rho(m.pos.y)));
      const tgtObj = m.decoyed || m.target;
      let tpos = null, tvel = null;
      if (m.decoyed && m.decoyed.life > 0) { tpos = m.decoyed.p; tvel = m.decoyed.v; }
      else if (!m.decoyed && m.target && m.target.alive && !m.lost) { tpos = m.target.pos; tvel = m.target.vel; }
      const dir = tv.copy(m.vel).normalize();
      if (tpos) {
        const rel = tv2.copy(tpos).sub(m.pos);
        const dist = rel.length();
        // seeker gimbal limit: beaming / hard breaks can defeat the missile
        const off = Math.acos(RJ.clamp(rel.dot(dir) / dist, -1, 1));
        if (off > 75 * DEG && m.t > 0.6) { m.lost = true; m._how = m._how || "evaded"; }
        const sk = m.seeker || "special", T = m.target;
        // beam factor: 1 when the target flies at 90° to the missile's line of sight (flares and chaff separate from
        // a crossing jet; a radar sees no Doppler from it), 0 when it flies straight at or away from the missile
        const radial = !m.decoyed && T && T.alive ? T.vel.dot(rel) / Math.max(dist, 1) : 0;
        const beam = T && T.speed > 1 ? 1 - Math.min(1, Math.abs(radial) / T.speed) : 0;
        // guided by the launching jet (laser, wire, older radar missiles): it needs the target in front of that jet
        const PR = m.prof;
        if (PR && PR.steer && !m.decoyed && T && m.owner && m.owner.alive) {
          const o = tv3.copy(T.pos).sub(m.owner.pos).normalize().dot(m.owner.fwd);
          m.guideOff = Math.acos(RJ.clamp(o, -1, 1)) / DEG;
          if (m.guideOff > PR.steer) m.offT += dt; else m.offT = Math.max(0, m.offT - dt * 2);
          if (m.offT > 1.4) { m.lost = true; m._how = "unguided"; }
        }
        // decoys: flares seduce heat seekers, chaff seduces radar missiles (X-99 / sci-fi specials: either)
        if (!m.decoyed && m.t > 0.3 && T) {
          for (const f of C.flares) {
            if (f.life <= 0 || f.tested.has(m) || f.owner !== T) continue;
            const isChaff = !!f.chaff;
            if (PR && !(isChaff ? PR.chaff : PR.flare)) continue;
            if (sk === "ir" && isChaff || (sk === "radar" || sk === "heavy") && !isChaff) continue;
            const fr = tv3.copy(f.p).sub(m.pos); const fd = fr.length();
            if (fd > dist * 1.25 + 200) continue;
            // decoys only work on the missile's own seeker, in its last few kilometres (until then it is guided on the
            // launcher's data): chaff inside ~3 km, flares inside ~2.5 km. Untested decoys stay live for a later look.
            if (sk !== "special" && fd > (isChaff ? 3000 : 2500)) continue;
            f.tested.add(m);
            const fang = Math.acos(RJ.clamp(fr.dot(dir) / fd, -1, 1));
            const jam = T.spec.jammer ? 0.15 : 0;
            let pk = sk === "special" ? (C.crowd ? 0.24 : 0.38) : isChaff ? 0.12 + 0.55 * beam * beam : (C.crowd ? 0.2 : 0.3) + 0.2 * beam;
            if (sk === "ir" && /9x/.test(mslName(m.owner))) pk *= 0.8; // imaging seeker: harder to fool
            if (PR) pk *= isChaff ? PR.chaff : PR.flare;
            if (fang < 30 * DEG && Math.random() < pk + jam) { m.decoyed = f; m._how = isChaff ? "chaff" : "flares"; break; }
          }
        }
        // the notch: a radar missile loses a target whose closing speed toward it stays near zero (beaming it),
        // quicker when it is looking down at a jet over the ground clutter
        if ((sk === "radar" || sk === "heavy") && !m.decoyed && T && T.alive && !T.beastPart && m.t > 1) { // a kilometre-wide beast fills the radar: no notch
          const lookDown = T.pos.y < m.pos.y - 150 && T.agl < 4000;
          if (Math.abs(radial) < 55) m.notchT += dt * (lookDown ? 1.6 : 1); else m.notchT = Math.max(0, m.notchT - dt * 1.5);
          if (m.notchT > 1.2) { m.lost = true; m._how = "notched"; }
        }
        // out of energy: once the motor is out a missile that can't stay well above the target's speed is finished
        if (m.kin && m.t > m.burn && !m.lost && T && m.speed < Math.max(m.kin.vmin * (T.beastPart ? 0.6 : 1), T.speed * 1.12)) { m.lost = true; m._how = "energy"; }
        // proportional navigation toward a lead point
        const closing = Math.max(80, m.speed - tvel.dot(rel) / Math.max(dist, 1));
        const tgo = dist / closing;
        const aim = tv3.copy(tpos).addScaledVector(tvel, tgo * 0.9).sub(m.pos).normalize();
        if (PR && PR.loft && dist > 4500 && m.t < m.burn) { aim.y += 0.32 * RJ.clamp((dist - 4500) / 3000, 0, 1); aim.normalize(); } // climbs into thin air first, then dives
        // turn performance follows dynamic pressure: a slow missile in thin air can barely turn
        const qf = m.kin ? RJ.clamp(RJ.rho(m.pos.y) * (m.speed / 650) * (m.speed / 650) * 1.4, 0.15, 1) : 1;
        let maxTurn = (m.gLimit * qf * RJ.G0 / Math.max(m.speed, 100)) * dt;
        if (m.target && m.target.spec.jammer && !m.decoyed) maxTurn *= 0.6;
        const ang = Math.acos(RJ.clamp(aim.dot(dir), -1, 1));
        if (ang > 1e-4) dir.lerp(aim, Math.min(1, maxTurn / ang)).normalize();
        m.turn = RJ.damp(m.turn || 0, maxTurn > 0 ? Math.min(ang, maxTurn) / maxTurn : 0, 8, dt); // 1 = pulling at the limit
        m.turnG = (Math.min(ang, maxTurn) / Math.max(dt, 1e-4)) * m.speed / RJ.G0;
        // proximity fuse
        if (dist < (m.decoyed ? 10 : 14 + (m.target ? m.target.radius * (m.target.beastPart ? 0.85 : 0.4) : 0))) { detonate(m, i, m.decoyed ? null : m.target); continue; }
      }
      // defeated (seduced by a flare or the seeker lost the target): no longer a threat, self-destructs shortly
      if ((m.lost || m.decoyed) && !m._defeated && m.target && m.target.alive) {
        m._defeated = m.decoyed ? (m._how || "flares") : (m._how || "evaded");
        m.life = Math.min(m.life, m.decoyed ? 3.2 : 2.2);
        const k = m.target.incoming.indexOf(m); if (k >= 0) m.target.incoming.splice(k, 1);
        RJ.emit("missileDefeated", { msl: m, by: m.owner, target: m.target, how: m._defeated });
      }
      m.vel.copy(dir).multiplyScalar(m.speed);
      m.pos.addScaledVector(m.vel, dt);
      m.mesh.position.copy(m.pos);
      m.mesh.quaternion.setFromUnitVectors(Z, tv2.copy(dir).negate());
      if (RJ.missileFx && m.type) RJ.missileFx.update(m, dt, m.turn || 0);
      else {
        const fl = m.mesh.getObjectByName("flame"); if (fl) fl.visible = m.t < m.burn;
        m.trailT += dt;
        if (m.trailT > 0.02) { m.trailT = 0; if (m.t < m.burn) { RJ.fx.smoke(m.pos, tv2.copy(m.vel).multiplyScalar(0.02), 1.3, 0.9, 3.5, 0.6); RJ.fx.fire(m.pos, tv2.copy(m.vel).multiplyScalar(0.5), 1.2); } }
      }
      const gnd = RJ.world.ground(m.pos.x, m.pos.z);
      if (m.pos.y < gnd || m.life <= 0) { detonate(m, i, null); continue; }
    }
  }
  C.stepMissiles = updateMissiles; // tests fly missiles without the rest of the game
  function detonate(m, i, hit) {
    if (RJ.missileFx && m.type) RJ.missileFx.impact(m, hit && hit.alive ? hit : null);
    else RJ.fx.explosion(m.pos, 0.6, null);
    RJ.emit("explosion", { pos: m.pos.clone(), big: 0.6 * (m.boom || 1) });
    if (m.owner && m.owner.remote) { /* cosmetic copy of another player's missile: their game scores it */ }
    else if (hit && hit.alive) {
      m._csHit = true; // the spectator modes read this to tell a hit from a defeated missile
      hit.damage(m.dmg * RJ.rand(0.85, 1.15), m.owner, "missile");
      m.owner.stats.mslHits++;
      if (m.owner.isPlayer) RJ.emit("hitmarker", hit);
    } else if (m.target && m.target.alive && !m.splash) {
      // near-miss splash damage
      const d = m.pos.distanceTo(m.target.pos);
      if (d < 35) m.target.damage(m.dmg * 0.4 * (1 - d / 35), m.owner, "missile");
    }
    // area weapons (the X-99's Nova): everything hostile inside the blast radius takes damage
    if (m.splash && !(m.owner && m.owner.remote)) for (const e of C.enemiesOf(m.owner, true)) {
      if (e === hit) continue;
      const d = m.pos.distanceTo(e.pos); if (d < m.splash) e.damage(m.dmg * 0.8 * (1 - d / m.splash), m.owner, "missile");
    }
    if (RJ.missileFx && m.type) RJ.missileFx.release(m); else RJ.scene.remove(m.mesh); // the smoke trail lingers and fades
    C.missiles.splice(i, 1);
    if (m.target) { const k = m.target.incoming.indexOf(m); if (k >= 0) m.target.incoming.splice(k, 1); }
  }

  /* ======================= FLARES ======================= */
  C.dropFlares = function (ac) {
    if (!ac.alive || ac.flares <= 0 || ac.flareCd > 0) return false;
    ac.flareCd = 0.55;
    const n = Math.min(2, ac.flares);
    // each press kicks the pair out at a different angle (sideways and a little up, then over and down), so a
    // held salvo fans out into "angel wings"; missilefx adds cosmetic flares around them for the full fan
    const seq = ac._flrSeq = ((ac._flrSeq || 0) + 1) % 3, up = [-6, 6, -16][seq], out = [27, 22, 31][seq];
    for (let k = 0; k < n; k++) {
      ac.flares--; ac.stats.flares++;
      const side = k ? 1 : -1;
      const v = ac.vel.clone().multiplyScalar(0.55).addScaledVector(ac.right, side * out).addScaledVector(ac.up, up);
      const f = { p: ac.pos.clone().addScaledVector(ac.up, -1.2), v, life: 3.2, owner: ac, tested: new Set() };
      if (RJ.missileFx) RJ.missileFx.flareStart(f);
      C.flares.push(f);
    }
    if (RJ.missileFx && RJ.missileFx.flareSalvo) RJ.missileFx.flareSalvo(ac, seq);
    RJ.emit("flares", ac);
    return true;
  };
  /** Chaff: a cloud of foil that radar missiles see as a jet; it hangs in the air (no heat, heavy drag). */
  C.dropChaff = function (ac) {
    if (!ac.alive || ac.chaffCd > 0) return false;
    if (ac.chaff == null) ac.chaff = ac.spec.flares || 0;
    if (ac.chaff <= 0) return false;
    ac.chaffCd = 0.5;
    const n = Math.min(2, ac.chaff);
    for (let k = 0; k < n; k++) {
      ac.chaff--; ac.stats.chaff = (ac.stats.chaff || 0) + 1;
      const side = k ? 1 : -1;
      const v = ac.vel.clone().multiplyScalar(0.35).addScaledVector(ac.right, side * 14).addScaledVector(ac.up, -10);
      C.flares.push({ p: ac.pos.clone(), v, life: 3.6, owner: ac, tested: new Set(), chaff: true, fxT: 0 });
    }
    RJ.emit("chaff", ac);
    return true;
  };
  function updateFlares(dt) {
    for (let i = C.flares.length - 1; i >= 0; i--) {
      const f = C.flares[i];
      f.life -= dt;
      if (f.chaff) {
        if (f.life <= 0) { C.flares.splice(i, 1); continue; }
        // foil: brakes to a near stop and drifts down, glittering, as a slowly spreading grey bloom
        f.v.y -= RJ.G0 * 0.15 * dt; f.v.multiplyScalar(Math.pow(0.08, dt)); f.p.addScaledVector(f.v, dt);
        f.fxT -= dt;
        if (f.fxT <= 0 && RJ.fx && (!RJ.camera || f.p.distanceTo(RJ.camera.position) < 3000)) {
          f.fxT = 0.12;
          RJ.fx.smoke(f.p, f.v, 3 + (3.6 - f.life) * 2.2, 0.95, 1.6, 0.22);
          if (RJ.fx.spark) for (let k = 0; k < 2; k++) RJ.fx.spark(tv.set(f.p.x + (Math.random() - 0.5) * 8, f.p.y + (Math.random() - 0.5) * 6, f.p.z + (Math.random() - 0.5) * 8), f.v);
        }
        continue;
      }
      if (f.life <= 0) { if (RJ.missileFx) RJ.missileFx.flareEnd(f); C.flares.splice(i, 1); continue; }
      f.v.y -= RJ.G0 * dt; f.v.multiplyScalar(Math.pow(0.4, dt));
      f.p.addScaledVector(f.v, dt);
      if (RJ.missileFx) RJ.missileFx.flareUpdate(f, dt); else RJ.fx.flareGlow(f.p, f.v);
    }
  }

  /* ======================= BOMBS (free flight) ======================= */
  C.dropBomb = function (ac) {
    if (!ac.alive || ac.bombs <= 0 || ac.bombCd > 0) return false;
    ac.bombs--; ac.bombCd = 0.3;
    const mesh = ac._bombW && RJ.weapons.model(ac._bombW) ? RJ.weapons.bombMesh(ac._bombW) : C.bombTpl.clone(); RJ.scene.add(mesh);
    const side = ac.bombs % 2 ? 1 : -1;
    C.bombs.push({ p: ac.pos.clone().addScaledVector(ac.right, side * 2).addScaledVector(ac.up, -2), v: ac.vel.clone().addScaledVector(ac.up, -6), mesh, owner: ac, life: 40, nuke: !!(ac._bombW && ac._bombW.nuke) });
    RJ.emit("bomb", ac);
    return true;
  };
  function updateBombs(dt) {
    for (let i = C.bombs.length - 1; i >= 0; i--) {
      const b = C.bombs[i];
      b.life -= dt;
      b.v.y -= RJ.G0 * dt; b.v.multiplyScalar(Math.pow(0.985, dt));
      b.p.addScaledVector(b.v, dt);
      b.mesh.position.copy(b.p);
      b.mesh.quaternion.setFromUnitVectors(Z, tv.copy(b.v).normalize().negate());
      const gnd = RJ.world.ground(b.p.x, b.p.z);
      // atomic bomb: airburst about 500 m above the ground (or on impact if dropped lower)
      if (b.nuke && RJ.nuke && (b.p.y < gnd + 500 && b.v.y < 0 || b.life <= 0)) { RJ.nuke.detonate(b.p, b.owner); RJ.scene.remove(b.mesh); C.bombs.splice(i, 1); continue; }
      if (b.p.y < gnd + 1 || b.life <= 0) {
        b.p.y = Math.max(b.p.y, gnd);
        RJ.fx.explosion(b.p, 2.2, null);
        if (gnd <= 0.5) RJ.fx.splash(b.p, 1.8); else RJ.fx.dust(b.p, 1.6);
        RJ.emit("explosion", { pos: b.p.clone(), big: 1.6 });
        RJ.scene.remove(b.mesh);
        C.bombs.splice(i, 1);
      }
    }
  }
  /** Where a bomb released now would land (for the HUD). */
  C.bombImpact = function (ac) {
    const p = ac.pos.clone(), v = ac.vel.clone(), st = 0.1, damp = Math.pow(0.985, st);
    for (let i = 0; i < 600; i++) {
      v.y -= RJ.G0 * st; v.multiplyScalar(damp); p.addScaledVector(v, st);
      if (p.y < RJ.world.ground(p.x, p.z)) return p;
    }
    return null;
  };

  /* ======================= AI PILOT ======================= */
  const DIFF = {
    rookie: { react: 0.45, gUse: 0.62, aim: 4.2 * DEG, flare: 0.35, mslRate: 0.25, evade: 0.45, lead: 0.6, minAgl: 380 },
    veteran: { react: 0.25, gUse: 0.82, aim: 2.6 * DEG, flare: 0.7, mslRate: 0.5, evade: 0.75, lead: 0.85, minAgl: 250 },
    ace: { react: 0.12, gUse: 0.97, aim: 1.6 * DEG, flare: 0.95, mslRate: 0.8, evade: 0.95, lead: 1.0, minAgl: 150 }
  };
  C.DIFF = DIFF;
  /* Fighting styles: how a pilot likes to win the merge.
   * vert: liking for the vertical (yo-yos, zooms, oblique loops) · scissor: willingness to scissor when overshot
   * merge: what it does at a head-on pass (vertical | flat | slice | extend). */
  const STYLES = {
    turner: { name: "turner", mslMul: 0.8, gunRange: 1100, closeAB: 2200, vert: 0.25, scissor: 1, merge: "flat" },       // rate fight at corner speed
    brawler: { name: "brawler", mslMul: 0.6, gunRange: 1300, closeAB: 1400, vert: 0.45, scissor: 0.8, merge: "slice" },  // presses in for guns
    boomer: { name: "boomer", mslMul: 1.0, gunRange: 900, closeAB: 2600, vert: 1, scissor: 0.2, merge: "vertical" },     // boom-and-zoom: dive, shoot, extend, climb
    sniper: { name: "sniper", mslMul: 1.6, gunRange: 800, closeAB: 3000, vert: 0.5, scissor: 0.1, merge: "extend" }      // keeps missile range, cranks away when close
  };
  /** What the airframe is good at: thrust/weight, g, roll rate, stealth, missiles. */
  function capsOf(ac) {
    const s = ac.spec, F = s.flight || {};
    return { tw: (F.ab || F.mil || 8) / RJ.G0, gmax: F.gmax || 7, roll: F.roll || 180, stealth: s.stealth || 1,
      msl: (s.msl && s.msl.n) || 0, mrange: (s.msl && s.msl.range) || 0, gun: !!s.gun, vmax: F.vmax || 300 };
  }
  /* Personality from capabilities (with some randomness): high-T/W jets go vertical, high-g agile jets turn,
   * missile-heavy / stealthy jets snipe from range, rugged gun platforms brawl. */
  const pickStyle = (ac, cap) => {
    cap = cap || capsOf(ac);
    const sc = {
      turner: Math.max(0, cap.gmax - 7) * 0.8 + cap.roll / 260 + (cap.tw < 1.4 ? 0.3 : 0),
      boomer: Math.max(0, cap.tw - 1.2) * 3.2 + (cap.vmax > 650 ? 0.35 : 0),
      sniper: cap.msl / 9 + (cap.mrange >= 9000 ? 0.45 : 0) + (cap.stealth - 1) * 1.1,
      brawler: (cap.gun ? 0.45 : 0) + (ac.spec.hp || 120) / 400
    };
    let best = "turner", bs = -1;
    for (const k in sc) { const v = sc[k] + Math.random() * 0.75; if (v > bs) { bs = v; best = k; } }
    return best;
  };
  C.STYLES = STYLES;
  /* Personalities (Merge Update): on top of the fighting style, how the man in the cockpit behaves.
   * mslMul: how readily he shoots · shootOut: how far past the launch zone he'll still fire · gunMul: guns range
   * bugout: airframe health below which he runs for home · evadeMul: how seriously he takes threats. */
  const PERSONAS = {
    aggressive: { name: "aggressive", mslMul: 1.0, shootOut: 1.0, gunMul: 1.25, bugout: 0.1, evadeMul: 0.85 },
    cautious: { name: "cautious", mslMul: 0.85, shootOut: 0.85, gunMul: 0.9, bugout: 0.42, evadeMul: 1.15 },
    missile: { name: "missile-happy", mslMul: 1.9, shootOut: 1.25, gunMul: 0.8, bugout: 0.25, evadeMul: 1 },
    steady: { name: "steady", mslMul: 1.0, shootOut: 0.95, gunMul: 1.0, bugout: 0.25, evadeMul: 1 }
  };
  C.PERSONAS = PERSONAS;
  const pickPersona = (style) => {
    const w = { aggressive: style === "brawler" ? 3 : 1.2, cautious: style === "sniper" ? 2 : 1, missile: style === "sniper" ? 2.5 : style === "boomer" ? 1.2 : 0.6, steady: 1.5 };
    let tot = 0; for (const k in w) tot += w[k];
    let r = Math.random() * tot; for (const k in w) { r -= w[k]; if (r <= 0) return k; }
    return "steady";
  };
  /* Adaptive difficulty: in your dogfights the enemy gets sharper while you keep winning and eases off when you
   * keep getting shot down (a rating from -1 to 1, kept between sessions; off in Settings). */
  C.adaptK = RJ.clamp(+(RJ.store.get("adapt", 0)) || 0, -1, 1);
  const lerpSk = (a, b, t) => { const o = {}; for (const k in a) o[k] = a[k] + (b[k] - a[k]) * t; return o; };
  C.applyAdapt = function () {
    const pl = RJ.game && RJ.game.mode && RJ.game.mode.player;
    const on = RJ.settings.adaptive !== false && RJ.game.mode && RJ.game.mode.kind === "fight" && !RJ.game.mode.spectator && !RJ.game.mode.noAdapt;
    for (const a of C.aircraft) {
      const P = a.pilot; if (!P || !P.sk0) continue;
      if (!on || !pl || a.team === pl.team) { P.sk = P.sk0; continue; }
      const k = C.adaptK * 0.55;
      P.sk = k >= 0 ? lerpSk(P.sk0, DIFF.ace, k) : lerpSk(P.sk0, DIFF.rookie, -k);
    }
  };
  RJ.on("destroyed", (d) => {
    const m = RJ.game && RJ.game.mode;
    if (!m || m.kind !== "fight" || m.spectator || !m.player || RJ.settings.adaptive === false) return;
    if (d.ac === m.player) C.adaptK = RJ.clamp(C.adaptK - 0.22, -1, 1);
    else if (d.by === m.player && d.ac.team !== m.player.team) C.adaptK = RJ.clamp(C.adaptK + 0.08, -1, 1);
    else return;
    RJ.store.set("adapt", +C.adaptK.toFixed(3));
    C.applyAdapt();
  });
  const UPV = V3(0, 1, 0), _a = V3(), _b = V3(), _c = V3(), _los = V3();
  /** Lowest clearance (m) along a straight path from p in direction d for the given distances. */
  function pathClear(p, d, dists, climb) {
    let m = Infinity;
    for (const s of dists) {
      const x = p.x + d.x * s, z = p.z + d.z * s, y = p.y + (climb || d.y) * s;
      m = Math.min(m, y - RJ.world.ground(x, z));
    }
    return m;
  }

  class Pilot {
    /** opts: role (fighter | wingman | strike | route | runner), style, order, leader, route, objective, alt */
    constructor(ac, skill, opts) {
      opts = opts || {};
      this.ac = ac; this.sk = (typeof skill === "string" ? DIFF[skill] : skill) || DIFF.veteran;
      this.t = Math.random() * 0.3; this.mode = "attack"; this.jinkT = 0; this.jinkDir = 1; this.burstT = 0;
      this.desired = V3().copy(ac.fwd); this.thr = 0.85; this.ab = false; this.fireWish = false;
      this.mslWait = RJ.rand(2, 5);
      this.role = opts.role || "fighter";
      this.cap = capsOf(ac);
      this.style = STYLES[opts.style] || STYLES[pickStyle(ac, this.cap)];
      this.persona = PERSONAS[opts.persona] || PERSONAS[pickPersona(this.style.name)];
      this.sk0 = this.sk;
      // personal liking for the vertical: the style's, pushed by the jet's thrust/weight
      this.vert = RJ.clamp(this.style.vert * 0.6 + (this.cap.tw - 1.15) * 0.9 + Math.random() * 0.15, 0, 1);
      this.circleT = 0; this.defT = 0; this.mergeT = -99; this.clock = 0; this.tactic = ""; this.brake = false;
      this.order = opts.order || (this.role === "wingman" ? "cover" : null);
      this.leader = opts.leader || null;
      this.route = opts.route || null; this.wp = 0; this.loop = !!opts.loop;
      this.objective = opts.objective || null;
      this.alt = opts.alt || null;
      this.side = opts.side || (Math.random() < 0.5 ? -1 : 1);
      this.phase = null; this.phaseT = 0; this.stuckT = 0;
    }
    get done() { return !!this.route && this.wp >= this.route.length && !this.loop; }
    think() {
      const ac = this.ac, sk = this.sk, dtT = sk.react;
      this.phaseT -= dtT; this.clock += dtT; this.brake = false;
      // scripted break (formation split, flank): hold a heading for a moment, terrain permitting
      if (this.overT > 0) { this.overT -= dtT; this.mode = "break"; this.desired.copy(this.overDir); this.thr = 1; this.ab = true; this.fireWish = false; this.avoidTerrain(); return; }
      // your own squadron (squadron.js): formation, joining, racing and leaving are flown there; combat falls through
      this.sqBrake = false;
      if (this.sq && RJ.squad && RJ.squad.think(this)) { this.avoidTerrain(); return; }
      // ---------- target selection by role / order ----------
      if (this.role === "wingman" && this.leader && this.leader.alive) this.pickWingTarget();
      else if (this.role === "fighter" || this.role === "wingman") {
        C.autoTarget(ac); // a wingman without a leader fights on alone
        // limited sensors (Free Flight interceptors): beyond detection range they search the last known position
        if (this.detect && ac.target && ac.target.pos.distanceTo(ac.pos) > this.detect && !(ac.lastHitBy === ac.target && ac.time - ac.lastHitAt < 8)) ac.target = null;
      }
      else if (this.role === "strike" || this.role === "route" || this.role === "runner") ac.target = null;
      const tgt = ac.target && ac.target.alive ? ac.target : null;
      // ---------- threats ----------
      // the most urgent missile (shortest time to go), ignoring ones already defeated
      let threat = null, td = 1e9, tgo = 1e9;
      for (const m of ac.incoming) {
        if (m.lost || m.decoyed) continue;
        const rel = tv.copy(ac.pos).sub(m.pos), d = rel.length();
        const cl = tv2.copy(m.vel).sub(ac.vel).dot(rel) / Math.max(d, 1);
        const tg = d / Math.max(cl, 40);
        if (tg < tgo) { tgo = tg; td = d; threat = m; }
      }
      let gunner = null, gd = 1e9;
      for (const e of C.enemiesOf(ac)) {
        const rel = tv.copy(ac.pos).sub(e.pos); const d = rel.length();
        if (d < 1200 && d < gd && rel.dot(e.fwd) / d > (d < 600 ? 0.93 : 0.96) && tv2.copy(e.pos).sub(ac.pos).dot(ac.fwd) < 0.3 * d) { gunner = e; gd = d; }
      }
      this.fireWish = false;
      const F = ac.spec.flight, corner = F.vstall * Math.sqrt(F.gmax) * 1.05;
      const pe = this.persona || PERSONAS.steady;
      // a badly hurt pilot runs for it (once he's clear and healthy enough he may come back)
      if (tgt && !threat && this.role === "fighter" && ac.hp / ac.maxHp < pe.bugout && !this.bugDone && ac.time > 10) { this.bugT = RJ.rand(10, 18); this.bugDone = true; }
      if (this.bugT > 0 && !threat) { this.bugT -= dtT; this.bugOut(tgt); this.avoidTerrain(); return; }
      // a pair on the same bandit: the second man swings out wide to come in from the other side (the sandwich)
      this.partner = null;
      if (tgt && (this.role === "fighter" || this.role === "wingman")) for (const o of C.aircraft) {
        if (o === ac || !o.alive || o.team !== ac.team || !o.pilot || o.target !== tgt || o.pilot.mode === "evade") continue;
        if (o.pos.distanceTo(ac.pos) < 4000) { this.partner = o; break; }
      }
      this.corner = corner;
      const wasDef = this.mode === "evade" || this.mode === "defend";
      if (threat && (td < 3200 || tgo < 7) && (wasDef || Math.random() < Math.min(1, sk.evade * pe.evadeMul))) this.defendMissile(threat, td, tgo, corner);
      else if (this.phase === "splitS") this.splitS(corner);
      else if (gunner && this.role !== "route" && (wasDef || Math.random() < sk.evade)) this.defendGuns(gunner, gd, corner);
      else if (this.role === "route" || this.role === "strike" || this.role === "runner") this.flyRoute();
      else if (this.role === "wingman" && this.order === "form" && this.leader && this.leader.alive && !tgt) this.formUp(0);
      else if (this.role === "wingman" && this.order === "defend" && !tgt && this.objective) this.orbit(this.objective, 1300);
      else if (tgt) this.attack(tgt, corner);
      else if (this.role === "wingman" && this.leader && this.leader.alive) this.formUp(this.order === "cover" ? 180 : 0);
      else if (this.objective) this.orbit(this.objective, 1600);
      else {
        this.mode = "patrol";
        this.desired.copy(ac.fwd); this.desired.y = 0; this.desired.normalize();
        this.thr = 0.75; this.ab = false;
      }
      // ---------- energy: never wallow near the stall ----------
      if (ac.speed < F.vstall * 1.18 && ac.agl > 250 && this.mode !== "form") {
        this.mode = "recover";
        this.desired.set(ac.fwd.x, Math.min(ac.fwd.y, -0.25), ac.fwd.z).normalize();
        this.thr = 1; this.ab = true; this.fireWish = false;
      }
      if (C.crowd) {
        this.separate();
        // defensive barrel roll / missile-defeat roll now and then, so the sky isn't full of identical flat turns
        if ((this.mode === "defend" || this.mode === "evade") && !(this.rollT > 0) && Math.random() < 0.18 * sk.evade) { this.rollT = RJ.rand(1.1, 2.0); this.rollDir = Math.random() < 0.5 ? -1 : 1; }
      }
      if (RJ.mnv && this.role !== "route") RJ.mnv.ai(this, threat, tgo, gunner, gd, tgt); // Cobra, Kulbit, post-stall (capable jets)
      this.avoidTerrain();
    }
    /** Run away: extend from the bandit at full power, low and fast, jinking now and then. */
    bugOut(tgt) {
      const ac = this.ac;
      this.mode = "bugout"; this.tactic = "bugging out"; this.thr = 1; this.ab = true; this.fireWish = false;
      const away = _a.copy(ac.pos).sub(tgt ? tgt.pos : ac.pos.clone().addScaledVector(ac.fwd, -100)); away.y = 0;
      if (away.lengthSq() < 1) away.copy(ac.fwd).setY(0);
      away.normalize();
      this.desired.copy(away).addScaledVector(UPV, ac.agl > this.sk.minAgl * 2 + 300 ? -0.12 : 0.05).normalize();
      if (this.ac.incoming.length && Math.random() < 0.3) C.dropFlares(ac);
    }
    /** Countermeasures for this missile: flares for heat seekers, chaff for radar ones. */
    cm(m) {
      const sk = m.seeker || "special";
      if (sk === "ir") return C.dropFlares(this.ac);
      if (sk === "radar" || sk === "heavy") return C.dropChaff(this.ac);
      return C.dropFlares(this.ac) || C.dropChaff(this.ac);
    }
    /** Big battles: steer clear of the nearest friendly on a collision course (formation slots excepted). */
    separate() {
      const ac = this.ac, R = this.mode === "form" ? 32 : 150;
      let best = null, bd = R * R * 4;
      for (const o of C.aircraft) {
        if (o === ac || !o.alive || (o.team !== ac.team && !(ac.neutral && o.isPlayer))) continue; // traffic also gives the player room
        const dx = o.pos.x - ac.pos.x, dy = o.pos.y - ac.pos.y, dz = o.pos.z - ac.pos.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < bd) { bd = d2; best = o; }
      }
      if (!best) return;
      const d = Math.sqrt(bd), rel = tv.copy(best.pos).sub(ac.pos);
      if (rel.dot(ac.fwd) < -0.3 * d) return; // it's behind us: its problem
      const closing = -tv2.copy(best.vel).sub(ac.vel).dot(rel) / Math.max(d, 1);
      if (d < R || (closing > 5 && d / closing < 3)) this.desired.addScaledVector(rel.normalize(), -(0.4 + 0.8 * (1 - Math.min(d / (2 * R), 1)))).addScaledVector(UPV, best.pos.y > ac.pos.y ? -0.2 : 0.2).normalize();
    }
    /** Wingman target choice from the player's order. */
    pickWingTarget() {
      const ac = this.ac, L = this.leader;
      if (this.order === "attack") { ac.target = L.target && L.target.alive && L.target.team !== ac.team ? L.target : (ac.target && ac.target.alive ? ac.target : null); if (!ac.target) C.autoTarget(ac); return; }
      // squadron "engage": every hostile in reach, spread across the flight (nobody piles onto one bandit if another is free)
      const taken = (e) => C.aircraft.some((o) => o !== ac && o.alive && o.sq && o.target === e);
      if (this.order === "engage") {
        if (ac.target && ac.target.alive && !ac.target.neutral && ac.target.team !== ac.team && ac.target.pos.distanceTo(L.pos) < 30000) return;
        let best = null, bs = Infinity;
        for (const e of C.enemiesOf(ac)) {
          const d = e.pos.distanceTo(L.pos); if (d > 30000) continue;
          const sc = d * 0.6 + e.pos.distanceTo(ac.pos) + (taken(e) ? 6000 : 0) - (e.target === L ? 4000 : 0);
          if (sc < bs) { bs = sc; best = e; }
        }
        if (best !== ac.target) { ac.target = best; ac.lockT = 0; ac.locked = false; }
        return;
      }
      if (this.order === "cover") {
        // engage whoever is threatening the leader: aiming at them, locked on, or sitting in their rear hemisphere
        let best = null, bs = Infinity;
        for (const e of C.enemiesOf(ac)) {
          const rel = tv.copy(L.pos).sub(e.pos), d = rel.length();
          // squadron escorts also go out to meet anything closing on the leader inside 9 km
          const threat = e.target === L || (d < 3000 && rel.dot(e.fwd) / d > 0.7) || (this.sq && d < 9000 && rel.dot(e.fwd) / d > 0.6);
          if (!threat) continue;
          const sc = d + e.pos.distanceTo(ac.pos) * 0.5 + (this.sq && taken(e) ? 2500 : 0);
          if (sc < bs) { bs = sc; best = e; }
        }
        if (best) { if (ac.target !== best) { ac.target = best; ac.lockT = 0; ac.locked = false; } return; }
        if (ac.target && ac.target.alive && ac.target.pos.distanceTo(L.pos) < 4000) return;
        ac.target = null; return;
      }
      if (this.order === "defend" && this.objective) {
        let best = null, bs = Infinity;
        for (const e of C.enemiesOf(ac)) { const d = e.pos.distanceTo(this.objective); if (d < 5000 && d < bs) { bs = d; best = e; } }
        ac.target = best; return;
      }
      if (this.order === "form") {
        // only fight back if someone is actually shooting at us
        const shooter = ac.lastHitBy && ac.lastHitBy.alive && ac.time - ac.lastHitAt < 6 ? ac.lastHitBy : null;
        ac.target = shooter; return;
      }
    }
    /** Missile defence: drag IR shots, beam/notch radar shots, flares on time, a hard break at the last second. */
    defendMissile(m, td, tgo, corner) {
      const ac = this.ac, sk = this.sk;
      this.mode = "evade"; this.phase = null; this.thr = 1; this.ab = true;
      const los = _los.copy(m.pos).sub(ac.pos).normalize(); // toward the missile
      const ir = m.seeker ? m.seeker === "ir" : m.type === "ir" || m.type === "heat";
      const low = ac.agl < sk.minAgl * 3 + 300;
      if (tgo < 2.1 || td < 600) {
        // last-ditch: pull hard across the missile's flight path in our own lift plane, dumping flares
        if (this.ldM !== m) {
          this.ldM = m;
          const mv = _a.copy(m.vel).normalize(), d = (this.ldDir = this.ldDir || V3());
          d.copy(ac.up).addScaledVector(mv, -ac.up.dot(mv));
          if (d.lengthSq() < 1e-3) d.copy(ac.right);
          if (low && d.y < 0.2) d.y = 0.2 + Math.abs(d.y) * 0.5;
          d.normalize();
        }
        this.tactic = "last-ditch break";
        this.desired.copy(this.ldDir).addScaledVector(ac.fwd, 0.15).normalize();
        if (Math.random() < sk.flare) this.cm(m);
        return;
      }
      this.ldM = null;
      if (ir && tgo > 4) {
        // drag: put the missile on the tail and make it chase until its motor burns out
        this.tactic = "drag";
        this.desired.copy(los).negate();
        this.desired.y = low ? Math.max(0.08, this.desired.y) : RJ.clamp(this.desired.y, -0.3, 0.1);
        this.desired.normalize();
        if (tgo < 5.5 && Math.random() < sk.flare * 0.5) this.cm(m);
      } else {
        // beam (IR) / notch (radar, nose low into the clutter): perpendicular to the line of sight so the seeker must lead hard
        this.tactic = ir ? "beam" : "notch";
        const side = _a.copy(los).cross(UPV).normalize();
        if (side.dot(ac.fwd) < 0) side.negate();
        this.desired.copy(side).addScaledVector(UPV, low ? 0.06 : ir ? -0.12 : -0.3).normalize();
        if ((ir ? tgo < 4 : tgo < 5) && Math.random() < sk.flare * (ir ? 0.9 : 0.8)) this.cm(m);
      }
    }
    /** Guns defence: break into the attacker (forcing an overshoot), jink out of plane inside guns range. */
    defendGuns(e, d, corner) {
      const ac = this.ac, sk = this.sk;
      this.mode = "defend"; this.thr = 1;
      if (this.phase !== "splitS") this.phase = null;
      const rel = _a.copy(e.pos).sub(ac.pos);
      const lat = _b.copy(rel).addScaledVector(ac.fwd, -rel.dot(ac.fwd));
      if (lat.lengthSq() < 1) lat.copy(ac.right).multiplyScalar(this.side);
      lat.normalize();
      this.jinkT -= sk.react;
      if (d < 500) {
        this.tactic = "guns jink";
        if (this.jinkT <= 0) { this.jinkT = RJ.rand(0.7, 1.4); this.jinkDir = Math.random() < 0.5 ? -1 : 1; }
        const oop = _c.copy(ac.fwd).cross(lat).multiplyScalar(this.jinkDir);
        this.desired.copy(lat).multiplyScalar(0.6).add(oop).addScaledVector(ac.fwd, 0.2).normalize();
      } else {
        this.tactic = "break into";
        this.desired.copy(lat).addScaledVector(ac.fwd, 0.2).addScaledVector(UPV, ac.speed < corner * 0.85 ? -0.25 : 0.08).normalize();
      }
      this.ab = ac.speed < corner * 1.15;
      if (ac.speed > corner * 1.35) this.thr = 0.6;
      this.defT += sk.react;
      if (this.defT > 4 && d > 450 && this.canSplitS() && Math.random() < 0.3) { this.startSplitS(); this.mode = "defend"; }
      if (ac.lockedByT > 0 && Math.random() < sk.flare * 0.3) C.dropFlares(ac);
    }
    /** Enough height (and not too fast) to roll inverted and pull through a half loop downward? */
    canSplitS() {
      const ac = this.ac, F = ac.spec.flight, L = (ac.speed / F.vstall) * (ac.speed / F.vstall) * RJ.rho(ac.pos.y), n = Math.max(2, Math.min(F.gmax * this.sk.gUse * 0.8, L * 0.75));
      const r = (ac.speed * ac.speed) / (RJ.G0 * n);
      return ac.agl > 2.4 * r + this.sk.minAgl * 2.5 + 400 && ac.speed < F.vmax * 0.7;
    }
    startSplitS() {
      this.phase = "splitS"; this.phaseT = 8; this.ssStage = 0; this.defT = 0;
      this.phaseDir = (this.phaseDir || V3()).copy(this.ac.fwd).setY(0);
      if (this.phaseDir.lengthSq() < 1e-4) this.phaseDir.copy(this.ac.up).negate().setY(0);
      this.phaseDir.normalize();
    }
    /** Split-S: half-roll, pull through the bottom of a half loop, then a diving extension away. */
    splitS() {
      const ac = this.ac;
      this.mode = "splitS"; this.tactic = "split-S"; this.thr = 0.55; this.ab = false; this.fireWish = false;
      if (this.ssStage === 0) {
        this.desired.copy(this.phaseDir).multiplyScalar(0.25).addScaledVector(UPV, -1).normalize();
        if (ac.fwd.y < -0.55) this.ssStage = 1;
      } else {
        const back = _a.copy(this.phaseDir).negate();
        this.desired.copy(back).addScaledVector(UPV, -0.1).normalize();
        this.thr = 0.8;
        if (ac.fwd.dot(back) > 0.6 && ac.fwd.y > -0.35) { this.setPhase("extend", RJ.rand(3, 5)); return; } // dive escape: keep running
      }
      if (this.phaseT <= 0) this.endPhase();
    }
    setPhase(name, t) { this.phase = name; this.phaseT = t; this.tactic = name; }
    endPhase() { this.phase = null; this.phaseT = 0; this.lastPhaseEnd = this.clock; }
    attack(tgt, corner) {
      const ac = this.ac, sk = this.sk, st = this.style, F = ac.spec.flight, G = RJ.G0;
      this.mode = "attack";
      const rel = tv.copy(tgt.pos).sub(ac.pos);
      const dist = rel.length();
      const los = _los.copy(rel).multiplyScalar(1 / Math.max(dist, 1));
      const g = ac.spec.gun;
      const bspeed = g ? g.speed : 1000;
      const tof = dist / (bspeed + ac.speed * 0.5);
      const closing = -tv3.copy(tgt.vel).sub(ac.vel).dot(rel) / Math.max(dist, 1);
      const ata = Math.acos(RJ.clamp(los.dot(ac.fwd), -1, 1)); // our nose off the bandit
      const tail = los.dot(tgt.fwd);                               // > 0: we're behind the bandit (it flies away from us); < 0: it points at us
      const eDiff = (ac.pos.y - tgt.pos.y) + (ac.speed * ac.speed - tgt.speed * tgt.speed) / (2 * G); // specific-energy edge (m)
      const need = sk.minAgl;
      // gun solution (lead), whatever geometry we're flying
      const gunAim = _b.copy(tgt.pos).addScaledVector(tgt.vel, tof * sk.lead).sub(ac.pos);
      const offG = Math.acos(RJ.clamp(gunAim.dot(ac.fwd) / Math.max(gunAim.length(), 1), -1, 1));
      const pe = this.persona || PERSONAS.steady;
      this.fireWish = !!g && dist < st.gunRange * pe.gunMul && offG < sk.aim * (1 + 300 / Math.max(dist, 150));
      // missiles: only inside the launch zone (a missile-happy pilot pushes it), so a smart target can make him wait
      this.mslWait -= sk.react;
      const mm = sk.mslRate * st.mslMul * pe.mslMul;
      if (ac.locked && this.mslWait <= 0 && Math.random() < mm) {
        const kind = C.kindFor(ac, tgt), z = RJ.bfm && kind ? RJ.bfm.dlz(ac, tgt, kind) : null;
        if (!z || dist < z.rmax * pe.shootOut && dist > z.rmin) { if (C.fireMissile(ac)) this.mslWait = RJ.rand(5, 10) / mm; }
        else this.mslWait = RJ.rand(1, 2.5);
      }
      // the sandwich: with a partner on the same bandit, the higher callsign swings out to his beam
      if (this.partner && this.ac.uid > this.partner.uid && dist > 1800 && dist < 8000 && st.name !== "sniper" && !this.phase) {
        const side = _c.copy(tgt.vel).cross(UPV); if (side.lengthSq() < 1) side.copy(tgt.right);
        side.normalize();
        if (side.dot(_a.copy(ac.pos).sub(tgt.pos)) < 0) side.negate();
        const aimP = _a.copy(tgt.pos).addScaledVector(side, Math.min(1600, dist * 0.45)).addScaledVector(tgt.vel, 2);
        this.desired.copy(aimP.sub(ac.pos)).normalize();
        this.mode = "bracket"; this.tactic = "bracket"; this.thr = 1; this.ab = dist > 4000;
        return;
      }
      // ---- situation timers ----
      if (-tail > 0.6 && ata > 2.0 && dist < 2500) this.defT += sk.react; else this.defT = Math.max(0, this.defT - sk.react);
      const flat = Math.abs(ac.fwd.y) < 0.35 && Math.abs(tgt.fwd.y) < 0.4;
      if (dist < 4000 && flat && Math.abs(ac.bank) > 0.75 && offG > 0.25) this.circleT += sk.react;
      else this.circleT = Math.max(0, this.circleT - sk.react * (flat ? 0.5 : 1.5));
      if (dist < 3000 && ata > 1.2) this.stuckT += sk.react; else this.stuckT = Math.max(0, this.stuckT - sk.react * 2);
      if (dist < 1500 && closing > 120 && -tail > 0.6 && ata < 0.8) this.headOn = true;
      const fresh = !this.phase && this.clock - (this.lastPhaseEnd || -99) > 2.5;
      const roomBelow = ac.agl > need * 4 + 1200;
      if (this.phase && this.phaseT <= 0) this.endPhase();
      // ---- stalemate: >25 s of flat co-turning (or the nose stuck far off) → change the plane of the fight ----
      if (!this.phase && (this.circleT > 25 || this.stuckT > 16)) {
        const r = Math.random();
        if (ac.speed > corner * 0.85 && r < 0.35 + this.vert * 0.5) this.setPhase("vertical", RJ.rand(4, 6));
        else if (roomBelow && r < 0.75) this.setPhase("slice", RJ.rand(3, 4.5));
        else this.setPhase("extend", RJ.rand(5, 8));
        this.circleT = 0; this.stuckT = 0;
      }
      // ---- just passed a head-on merge: the style's merge move (one-circle / two-circle / vertical / extend) ----
      if (this.headOn && los.dot(ac.fwd) < 0.15 && dist < 1500) {
        this.headOn = false;
        if (!this.phase && this.clock - this.mergeT > 6) {
          this.mergeT = this.clock;
          let mv = st.merge;
          if (mv === "flat" && this.vert > 0.6 && Math.random() < 0.5) mv = "vertical";
          if (mv === "extend" && ac.missiles <= 0) mv = "flat";
          if (mv === "slice" && !roomBelow) mv = "flat";
          if (mv === "vertical" && ac.speed < corner * 0.9) mv = roomBelow ? "slice" : "flat";
          if (mv !== "flat") this.setPhase(mv, mv === "extend" ? RJ.rand(5, 7) : mv === "vertical" ? RJ.rand(3.5, 5) : RJ.rand(3, 4));
          else this.tactic = "flat turn";
        }
      } else if (dist > 2500) this.headOn = false;
      // ---- defensive: overshot / bandit settling on the six ----
      if (fresh && dist < 700 && -tail > 0.4 && los.dot(ac.fwd) < 0.3 && closing < 150) {
        const r = Math.random();
        if (r < st.scissor * 0.6 && ac.speed < corner * 1.3) this.setPhase("scissors", RJ.rand(4, 7));
        else if (ac.speed > corner * 1.05 && r < 0.4 + this.vert * 0.4) this.setPhase("vertical", RJ.rand(3, 4.5));
        else if (this.canSplitS() && r < 0.8) this.startSplitS();
      }
      if (!this.phase && this.defT > 5) {
        if (this.canSplitS() && Math.random() < 0.5) this.startSplitS();
        else if (ac.speed > tgt.speed * 1.15 && dist > 1200) this.setPhase("extend", RJ.rand(4, 6)); // faster: run for it
      }
      // ---- offensive geometry: yo-yos to avoid overshooting or to close the range ----
      if (fresh && !this.phase && tail > 0.2 && dist < 1500 && closing > 60 + dist * 0.03 && ata > 0.35 && Math.random() < 0.3 + this.vert * 0.4) this.setPhase("hiyoyo", RJ.rand(2, 3.5));
      else if (fresh && !this.phase && tail > 0.2 && dist > 900 && dist < 3500 && closing < -15 && ata > 0.25 && ac.agl > need * 3 + 500 && Math.random() < 0.35) this.setPhase("loyoyo", RJ.rand(2.5, 3.5));
      // ---- energy ----
      if (!this.phase && ac.speed < Math.max(corner * 0.7, F.vstall * 1.5) && (tail < 0.3 || ata > 0.8) && !(-tail > 0.7 && dist < 1500)) this.setPhase("extend", RJ.rand(4, 6)); // out of energy: unload, extend, come back
      if (fresh && !this.phase && (st.name === "boomer" || this.vert > 0.7) && dist < 3200 && ata > 0.5 && ac.speed > corner * 1.05 && (ac.pos.y < tgt.pos.y + 300 || eDiff > 600)) this.setPhase("zoom", RJ.rand(4, 6)); // boom-and-zoom
      if (st.name === "sniper" && !this.phase && ac.missiles > 0 && dist < 1300 && ata > 0.6) this.setPhase("extend", RJ.rand(4, 6)); // open up to missile range
      switch (this.phase) {
        case "extend": {
          this.mode = "extend";
          // unloaded run away from the fight in burner, diving for speed if there's room, then turn back in
          this.desired.copy(rel).negate().setY(0).normalize().addScaledVector(UPV, ac.agl > need * 3 + 600 ? -0.12 : 0.05).normalize();
          this.thr = 1; this.ab = true;
          if (dist > (st.name === "sniper" ? 5000 : 3500) && ac.speed > corner * 1.15) this.endPhase();
          return;
        }
        case "vertical":
          this.mode = "vertical";
          this.desired.copy(ac.fwd).setY(0).normalize().addScaledVector(ac.right, this.side * 0.4).addScaledVector(UPV, 1.1).normalize();
          this.thr = 1; this.ab = true;
          if (ac.speed < corner * 0.62) this.endPhase(); // over the top: pursuit pulls the nose back down onto him
          return;
        case "zoom":
          this.mode = "zoom";
          this.desired.copy(ac.fwd).setY(0).normalize().addScaledVector(UPV, 0.9).normalize();
          this.thr = 1; this.ab = true;
          if (ac.pos.y > tgt.pos.y + 900 || ac.speed < corner * 0.75) this.endPhase();
          return;
        case "hiyoyo":
          this.mode = "hiyoyo";
          this.desired.copy(los).addScaledVector(UPV, 0.8).normalize();
          this.thr = 0.7; this.ab = false;
          if (ac.pos.y > tgt.pos.y + 400 || closing < 20 || offG < 0.2) this.endPhase();
          return;
        case "loyoyo":
          this.mode = "loyoyo";
          this.desired.copy(los).addScaledVector(UPV, -0.55).normalize();
          this.thr = 1; this.ab = true;
          if (closing > 60 || ac.agl < need * 3) this.endPhase();
          return;
        case "slice":
          this.mode = "slice";
          this.desired.copy(los).setY(0).normalize().addScaledVector(UPV, -0.6).normalize();
          this.thr = 1; this.ab = ac.speed < corner;
          if (ac.agl < need * 3 + 300) this.endPhase();
          return;
        case "scissors":
          this.mode = "scissors";
          // reverse into him each time he crosses, slow down so he ends up in front, rolling over the top
          this.desired.copy(los).addScaledVector(UPV, 0.4 * Math.sin(this.clock * 1.7)).normalize();
          this.thr = 0.3; this.ab = false; this.brake = ac.speed > corner * 0.85;
          if ((tail > 0.3 && ata < 0.6) || ac.speed < F.vstall * 1.3) this.endPhase();
          return;
      }
      // ---- pursuit: lead for guns, lag to hold position without overshooting, pure to close, intercept at range ----
      let aim;
      if (dist > 2500) { aim = tv2.copy(tgt.pos).addScaledVector(tgt.vel, Math.min(8, dist / Math.max(100, ac.speed))).sub(ac.pos); this.tactic = "intercept"; }
      else if (tail > 0 && dist < 2000 && ata > 0.3 && (closing > 110 || ac.speed > corner * 1.3)) { aim = tv2.copy(tgt.pos).addScaledVector(tgt.fwd, -Math.min(dist * 0.6, 450)).sub(ac.pos); this.tactic = "lag pursuit"; }
      else if (dist < st.gunRange * 2 && ata < 0.7) { aim = gunAim; this.tactic = "lead pursuit"; }
      else { aim = tv2.copy(tgt.pos).sub(ac.pos); this.tactic = "pure pursuit"; }
      this.desired.copy(aim).normalize();
      // fights drifting into the weeds: bias the turn upward
      if (ac.agl < need * 2.5) this.desired.addScaledVector(UPV, 0.15).normalize();
      // avoid head-on collisions: break up and to the right (both jets doing it means a left-to-left pass)
      // (judged by time as well as distance: two fast jets need the G to build before the merge, not at it)
      if ((dist < 600 || dist < closing * 1.5) && closing > 120) this.desired.addScaledVector(ac.up, 0.45).addScaledVector(ac.right, 0.9).normalize();
      // energy management by style
      if (st.name === "turner") { this.ab = dist > st.closeAB || ac.speed < corner * 0.95; this.thr = ac.speed > corner * 1.25 && dist < 1500 ? 0.55 : 0.95; }
      else if (st.name === "brawler") { this.ab = dist > st.closeAB || ac.speed < corner; this.thr = dist < 500 && closing > 80 ? 0.4 : 1; }
      else { this.ab = dist > st.closeAB || ac.speed < corner * 1.1; this.thr = dist < 700 && closing > 60 ? 0.45 : 0.95; }
      // snipers hold the target at missile range with a crank
      if (st.name === "sniper" && dist > 1500 && dist < 4500 && ac.locked) this.desired.addScaledVector(ac.right, this.side * 0.35).normalize();
    }
    /** Waypoint following for bombers, strike packages and fleeing targets. */
    flyRoute() {
      const ac = this.ac;
      this.mode = "route";
      if (!this.route || !this.route.length) { this.desired.copy(ac.fwd).setY(0).normalize(); return; }
      if (this.wp >= this.route.length) { if (this.loop) this.wp = 0; else { this.desired.copy(ac.fwd).setY(0).normalize(); this.thr = 0.8; return; } }
      const w = this.route[this.wp];
      const rel = tv.copy(w).sub(ac.pos);
      const dh = Math.hypot(rel.x, rel.z);
      if (dh < Math.max(450, ac.speed * 2.5)) { this.wp++; return this.flyRoute(); }
      this.desired.set(rel.x / dh, RJ.clamp((w.y - ac.pos.y) / Math.max(dh, 400), -0.35, 0.45), rel.z / dh).normalize();
      const F = ac.spec.flight;
      this.thr = this.role === "runner" ? 1 : this.role === "strike" ? 0.9 : 0.78;
      this.ab = this.role === "runner" || ac.speed < F.vstall * 1.6;
      // cruise speed (Free Flight traffic): airliners hold their cruise instead of a fixed throttle
      if (this.cruise && this.role !== "runner") { this.thr = RJ.clamp(0.62 + (this.cruise - ac.speed) * 0.025, 0.08, 1); this.ab = ac.speed < this.cruise - 25 && this.cruise > F.vmax * 0.7; }
      if (this.role === "runner") {
        // jink now and then so a straight tail chase isn't free
        this.jinkT -= this.sk.react;
        if (this.jinkT <= 0) { this.jinkT = RJ.rand(2, 4); this.jinkDir = -this.jinkDir; }
        this.desired.addScaledVector(ac.right, this.jinkDir * 0.25).normalize();
      }
    }
    /** Formation slot off the leader's wing (spread > 0 for a looser cover position). */
    formUp(spread) {
      const ac = this.ac, L = this.leader;
      this.mode = "form";
      const d = L.vis.dims, k = this.formK || 1, back = (30 + d.len * 1.4) * k + spread, out = ((22 + d.span * 1.2) * k + spread * 0.6) * this.side * (this.formOut || 1);
      const flatF = tv3.copy(L.fwd).setY(0).normalize(), flatR = V3(-flatF.z, 0, flatF.x);
      const slot = tv.copy(L.pos).addScaledVector(flatF, -back).addScaledVector(flatR, out).addScaledVector(UPV, 6 + spread * 0.2);
      const lead = tv2.copy(slot).addScaledVector(L.vel, 1.6).sub(ac.pos);
      const gap = lead.length();
      this.desired.copy(lead).normalize();
      if (gap < 160) this.desired.lerp(L.fwd, 1 - gap / 160).normalize();
      const along = tv3.copy(slot).sub(ac.pos).dot(L.fwd);
      this.thr = RJ.clamp((L.throttle || 0.8) + along * 0.004, 0.15, 1);
      this.ab = along > 350 || (L.abLevel > 0.2 && along > 40);
    }
    orbit(c, R) {
      const ac = this.ac;
      this.mode = "orbit";
      const rel = tv.copy(ac.pos).sub(c).setY(0);
      const d = rel.length() || 1;
      const tang = tv2.set(-rel.z / d * this.side, 0, rel.x / d * this.side);
      const radial = tv3.copy(rel).multiplyScalar(-(d - R) / (d * 800));
      this.desired.copy(tang).add(radial);
      const wantY = Math.max(c.y + 700, RJ.world.ground(ac.pos.x, ac.pos.z) + 500);
      this.desired.y = RJ.clamp((wantY - ac.pos.y) / 1500, -0.3, 0.4);
      this.desired.normalize();
      this.thr = 0.8; this.ab = false;
    }
    /** Look along the real flight path; if it hits terrain, pick the escape heading with the most room. */
    avoidTerrain() {
      const ac = this.ac, sk = this.sk;
      const v = Math.max(ac.speed, 80), vdir = tv.copy(ac.vel).normalize();
      const dists = [v * 1.2, v * 2.5, v * 4.5];
      const clear = Math.min(ac.agl, pathClear(ac.pos, vdir, dists));
      const need = sk.minAgl * (this.role === "runner" || this.role === "strike" ? 0.55 : 1) * (C.crowd ? 1.3 : 1);
      // diving at a target near the ground: never commit below the floor
      if (ac.agl < need * 2.2 && this.desired.y < -0.1) this.desired.y = -0.1;
      // sink rate: can we still pull out of this dive (at the g we'll actually use) above the floor?
      const sink = -ac.vel.y;
      let pullout = false;
      if (sink > 15 || this.desired.y < -0.12) {
        // the G it can really pull: the limiter, or the lift left at this speed; plus the time to roll upright and load up
        const F = ac.spec.flight, L = F.model ? 99 : (v / F.vstall) * (v / F.vstall) * RJ.rho(ac.pos.y) * ac.massK();
        const n = Math.max(1, Math.min((F.gmax || 6) * sk.gUse * 0.85, L * 0.85) - 1), R = (v * v) / (RJ.G0 * n);
        const rollT = Math.abs(ac.bank) / Math.max(0.6, (F.roll || 180) * DEG * 0.7), lag = sk.react * 1.5 + (F.wnG ? 2.6 / F.wnG : 0.4) + rollT * 0.6;
        // measured against the highest ground the pull-out will cross, not just the ground right below
        let hi = ac.pos.y - ac.agl; const hx = vdir.x, hz = vdir.z;
        for (const t of [1.5, 3, 5]) hi = Math.max(hi, RJ.world.ground(ac.pos.x + hx * v * t, ac.pos.z + hz * v * t));
        const room = ac.pos.y - hi - need * 0.9, loss = (s) => R * (1 - Math.sqrt(1 - s * s)) + s * v * lag;
        if (sink > 15) pullout = room < loss(RJ.clamp(sink / v, 0, 1));
        // never aim into a dive steeper than the height below can absorb
        if (!pullout && this.desired.y < -0.12) {
          let s = Math.min(0.98, -this.desired.y);
          while (s > 0.12 && loss(s) + s * v * 0.8 > room) s -= 0.08;
          if (s < -this.desired.y - 0.01) { this.desired.y = -s; this.desired.normalize(); }
        }
      }
      this.dvBrake = false;
      if (clear >= need && ac.agl >= need * 0.7 && !pullout) return;
      if (pullout && this.phase && this.phase !== "vertical" && this.phase !== "zoom") this.endPhase();
      this.mode = "climb"; this.rollT = 0;
      const flat = tv2.copy(ac.fwd).setY(0).normalize();
      let best = null;
      for (const a of [0, -0.6, 0.6, -1.1, 1.1]) {
        const d = flat.clone().applyAxisAngle(UPV, a);
        const c = pathClear(ac.pos, d, dists, 0.35) - Math.abs(a) * 40;
        if (!best || c > best.c) best = { d, c };
      }
      const urgent = clear < need * 0.4 || ac.agl < need * 0.35 || (pullout && ac.fwd.y < -0.3);
      this.desired.copy(best.d).addScaledVector(UPV, urgent ? 1.3 : 0.65).normalize();
      this.ab = true; this.thr = 1; this.fireWish = false;
      // recovering from a dive above corner speed: power off and brakes out, the pull-out radius grows with speed squared
      if (sink > v * 0.12 && !ac.spec.flight.model) {
        const vc = ac.spec.flight.corner / Math.sqrt(Math.max(0.2, RJ.rho(ac.pos.y)));
        if (v > vc * 0.95) { this.ab = false; this.thr = 0.1; this.dvBrake = v > vc * 1.05; }
      }
    }
    update(dt) {
      const ac = this.ac;
      if (!ac.alive) return;
      this.t -= dt;
      if (this.t <= 0) { this.t = this.sk.react * RJ.rand(0.8, 1.2); this.think(); }
      if (this.sq && RJ.squad) RJ.squad.steer(this, dt); // formation / race steering runs every frame
      // bank-to-turn steering toward the desired direction
      const inv = new THREE.Quaternion().copy(ac.q).invert();
      const l = tv.copy(this.desired).applyQuaternion(inv);
      const off = Math.acos(RJ.clamp(-l.z, -1, 1));
      let rollErr = Math.atan2(l.x, Math.max(l.y, -1e9));
      if (off < 0.12) rollErr = RJ.lerp(-ac.bank * 0.8, rollErr, off / 0.12);
      const roll = RJ.clamp(rollErr * 2.4, -1, 1);
      let pitch = 0;
      let gUse = this.mode === "form" || this.mode === "route" || this.mode === "orbit" ? Math.min(this.sk.gUse, 0.55) : this.sk.gUse;
      if (this.sq && (this.mode === "form" || this.mode === "join" || this.mode === "race")) gUse = Math.max(0.6, this.sk.gUse); // keep up with the leader's hardest turns
      if (this.mode === "evade" || this.mode === "defend" || this.mode === "climb" || this.mode === "splitS") gUse = Math.min(1, gUse + 0.12); // defensive / pull-up: everything the jet has
      if (l.y > 0 || Math.abs(rollErr) < 1.2) pitch = RJ.clamp(off * 3.2, 0, 1) * Math.max(0, Math.cos(rollErr)) * gUse;
      if (off < 0.1) pitch = RJ.clamp(l.y * 12, -0.4, 1) * gUse;
      ac.input.pitch = pitch;
      ac.input.roll = roll;
      ac.input.yaw = off < 0.15 ? RJ.clamp(l.x * 8, -1, 1) : 0;
      ac.input.thrAbs = this.thr;
      ac.input.ab = this.ab;
      ac.input.brake = (this.mode === "form" && this.thr < 0.2) || (this.brake && this.mode === "scissors") || !!this.sqBrake || !!(this.dvBrake && this.mode === "climb");
      if (this.rollT > 0 && ac.agl > 400 && this.mode !== "climb" && this.mode !== "recover") { this.rollT -= dt; ac.input.roll = this.rollDir; ac.input.pitch = 0.5 * gUse; ac.input.yaw = 0; }
      // fire in bursts
      if (this.fireWish && !ac.overheated) { this.burstT += dt; ac.input.guns = this.burstT < 0.7; if (this.burstT > 1.1) this.burstT = 0; }
      else { ac.input.guns = false; this.burstT = 0; }
    }
  }
  C.Pilot = Pilot;

  /* ======================= CROWD LOD ======================= */
  /* In big battles, aircraft beyond ~2.5 km from the camera are drawn as one instanced low-poly silhouette each
   * (a single draw call for all of them) instead of their full model, and beyond 6 km they simulate at half rate. */
  function impostorGeo() {
    const P = [], tri = (a, b, c) => P.push(...a, ...b, ...c);
    const n = [0, 0, -0.5], t = [0, 0, 0.5], r = [[0.05, 0, -0.15], [0, 0.045, -0.15], [-0.05, 0, -0.15], [0, -0.035, -0.15]];
    const r2 = r.map((v) => [v[0] * 0.8, v[1] * 0.8, 0.45]);
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; tri(n, r[j], r[i]); tri(r[i], r[j], r2[j]); tri(r[i], r2[j], r2[i]); tri(r2[i], r2[j], t); }
    tri([0, 0, -0.12], [-0.46, 0, 0.22], [0, 0, 0.3]); tri([0, 0, -0.12], [0, 0, 0.3], [0.46, 0, 0.22]); // wings
    tri([0, 0, 0.3], [-0.17, 0, 0.5], [0, 0, 0.5]); tri([0, 0, 0.3], [0, 0, 0.5], [0.17, 0, 0.5]); // tailplanes
    tri([0, 0.03, 0.28], [0, 0.03, 0.5], [0, 0.19, 0.52]); // fin
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals();
    return g;
  }
  C.impostorGeo = impostorGeo;
  const _m4 = new THREE.Matrix4(), _sc = V3(), _ic = new THREE.Color();
  C.drawCrowd = function (camera) {
    if (!C.crowdMesh) {
      C.crowdMesh = new THREE.InstancedMesh(impostorGeo(), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 160);
      C.crowdMesh.frustumCulled = false; C.crowdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      RJ.scene.add(C.crowdMesh);
    }
    const cm = C.crowdMesh, cp = camera.position, mode = RJ.game.mode, focus = mode && (mode.player && mode.player.alive ? mode.player : mode.spectate);
    const myTeam = mode && mode.player ? mode.player.team : "blue";
    let n = 0;
    for (const a of C.aircraft) {
      if (a.state === "dead") { a.lodFar = false; a.simFar = false; continue; }
      if (a.beastPart || !a.vis || !a.vis.dims) continue; // beast hit spheres and anything without an airframe keep their own drawing
      const d = a.pos.distanceTo(cp);
      // big battles swap to the silhouette from ~2.5 km; smaller fights from ~4 km, where a jet is a few pixels long
      const far = a !== focus && !a.isPlayer && (C.crowd ? (a.lodFar ? d > 2200 : d > 2600) : (a.lodFar ? d > 3600 : d > 4000));
      a.simFar = C.crowd && far && d > 6000 && a.state === "flying" && a.agl > 1500;
      if (far !== !!a.lodFar) { a.lodFar = far; a.mesh.visible = !far; if (!far) a.syncMesh(); }
      if (!far || n >= 160) continue;
      // grow slowly with range so distant jets stay readable as specks instead of vanishing
      const s = a.vis.dims.len * Math.max(1, d / 2000);
      _m4.compose(a.pos, a.q, _sc.set(s, s, s));
      cm.setMatrixAt(n, _m4);
      cm.setColorAt(n, _ic.setHex(a.neutral ? 0xdfe3e7 : a.team === myTeam ? 0x5a6676 : 0x6a5a52)); // traffic: light airframes
      n++;
    }
    cm.count = n; cm.visible = n > 0;
    cm.instanceMatrix.needsUpdate = true; if (cm.instanceColor) cm.instanceColor.needsUpdate = true;
  };

  /* ======================= PER-FRAME ======================= */
  C.update = function (dt0) {
    if (RJ.nuke) RJ.nuke.update(dt0);
    C.crowd = C.aircraft.length > 16 || !!C.forceCrowd; // big battles (and Free Flight traffic) switch on the crowd optimisations (LOD, staggered updates)
    for (const ac of C.aircraft) {
      let dt = dt0;
      if (ac.simFar) { ac._simAcc = (ac._simAcc || 0) + dt0; if (ac._simAcc < dt0 * 1.99) continue; dt = ac._simAcc; ac._simAcc = 0; } // far away: half-rate physics + AI
      if (ac.kin && ac.alive) ac.kin(dt); // tight-formation slot (airshows): placed off the leader instead of flown
      else {
        if (ac.pilot) ac.pilot.update(dt);
        ac.update(dt);
        if (ac.sqAssist && ac.alive) ac.sqAssist(dt); // squadron station keeping (squadron.js)
      }
      if (ac.alive) {
        updateLock(ac, dt);
        if (ac.spec.gun && ac.spec.gun.turret) turret(ac, dt);
        else if (ac.bombs > 0 && ac.isPlayer && RJ.game && RJ.game.allowBombs) {
          ac.firing = false;
          if (ac.input.guns) C.dropBomb(ac);
        } else if (!(RJ.game && RJ.game.weaponsOff && !ac.pilot)) C.fireGun(ac, dt);
      } else ac.firing = false;
      ac.updateVisual(dt);
      if (RJ.weapons && RJ.weapons.rackUpdate) RJ.weapons.rackUpdate(ac, dt);
    }
    const dt = dt0;
    updateBullets(dt);
    updateMissiles(dt);
    updateFlares(dt);
    updateBombs(dt);
    // mid-air collisions (big battles: every other step, which is still every 17 ms)
    C._cs = !C._cs;
    if (C.crowd && C._cs) return;
    const A = C.aircraft;
    for (let i = 0; i < A.length; i++) for (let j = i + 1; j < A.length; j++) {
      const a = A[i], b = A[j];
      if (!a.alive || !b.alive || (a.team === b.team && a.air && b.air && a.air.show && a.air.show === b.air.show)) continue; // a display team's choreography never collides with itself
      if ((a.sq && (b.sq || b.isPlayer)) || (b.sq && a.isPlayer)) continue; // your squadron flies its own separation; a brush in close formation isn't fatal
      if (a.beastPart || b.beastPart) continue; // a beast's hit spheres are targets, not bodies: beasts.js handles flying into one (and its fly-through gates)
      const r = (a.radius + b.radius) * 0.55;
      if (a.pos.distanceToSquared(b.pos) < r * r) { a.destroy(b, "collision"); b.destroy(a, "collision"); }
    }
  };
})(window.RJ);

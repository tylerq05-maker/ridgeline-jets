/* Jet City — downloaded landmark models (Sketchfab, CC BY 4.0; credits in assets/CREDITS-A.md and on the main menu).
 *
 * The code-built landmarks stay the source of truth: their positions, heights, collision boxes, lights and the
 * minimap are untouched. RJ.lmodels.add() puts a model on top of one: when the camera first comes within `near`
 * metres, the .glb is loaded (RJ.models.load: fetch with the base64 text fallback), fitted to the code-built
 * landmark's size and position, and only then are the code-built meshes hidden. If the file is missing or fails,
 * nothing changes. Fits:
 *   { h }                      uniform scale to a height h (metres), centred on its footprint, base at y = 0
 *   { span, towerH, across }   a suspension bridge: the two tower tops are found in the model, the line between
 *                              them is laid along local +x, scaled so they stand `span` apart and centred between
 *                              them; towerH (optional) scales the height separately (for stylised files whose
 *                              towers are out of proportion), across the width (defaults to the span scale);
 *                              longLeft puts the longer approach on the -x side.
 * The entry's parent group and local position place it: a group already rotated with the landmark (Liberty's
 * frame, a bridge's frame) or the city group with world coordinates. */
(function (RJ) {
  "use strict";
  const T = THREE, LIST = [];
  const LM = (RJ.lmodels = { LIST });
  /** Website only: the Claude-app build doesn't load this script (its size budget has no room for these files), so
   * RJ.lmodels is undefined there and every landmark stays code-built. Setting off = true has the same effect. */
  LM.off = false;

  LM.add = function (o) {
    if (!o || !o.url || !o.parent) return;
    const e = Object.assign({ near: 9000, state: 0, hide: [] }, o);
    // the trigger point in world space
    if (e.at == null) { const v = new T.Vector3(); (e.anchor || e.parent).getWorldPosition(v); e.at = [v.x, v.z]; }
    LIST.push(e); return e;
  };
  LM.update = function (cam) {
    if (LM.off || !LIST.length || !cam) return;
    const p = cam.position;
    for (const e of LIST) if (!e.state && Math.hypot(p.x - e.at[0], p.z - e.at[1]) < e.near) load(e);
  };

  function towersOf(obj) {
    // world-space vertices in the top 12% of the model, split into two clusters along the longer horizontal axis
    obj.updateMatrixWorld(true);
    const b = new T.Box3().setFromObject(obj), s = b.getSize(new T.Vector3()), v = new T.Vector3(), pts = [];
    obj.traverse((m) => { if (!m.isMesh) return; const a = m.geometry.attributes.position, step = Math.max(1, (a.count / 40000) | 0);
      for (let i = 0; i < a.count; i += step) { v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); if (v.y > b.max.y - s.y * 0.12) pts.push(v.clone()); } });
    if (pts.length < 4) return null;
    let A = pts[0], B = pts[0], best = 0;
    for (const q of pts) { const d = q.distanceToSquared(pts[0]); if (d > best) { best = d; B = q; } }
    best = 0; for (const q of pts) { const d = q.distanceToSquared(B); if (d > best) { best = d; A = q; } }
    const ca = new T.Vector3(), cb = new T.Vector3(); let na = 0, nb = 0;
    for (const q of pts) { if (q.distanceToSquared(A) < q.distanceToSquared(B)) { ca.add(q); na++; } else { cb.add(q); nb++; } }
    if (!na || !nb) return null;
    return { a: ca.divideScalar(na), b: cb.divideScalar(nb), box: b };
  }

  function fit(scene, e) {
    const f = e.fit, inner = new T.Group(), outer = new T.Group();
    inner.add(scene); outer.add(inner);
    inner.rotation.y = e.yaw || 0; outer.updateMatrixWorld(true);
    if (f.h) {
      let b = new T.Box3().setFromObject(inner), s = b.getSize(new T.Vector3());
      if (f.long && (s.x >= s.z) !== (f.long === "x")) { inner.rotation.y += Math.PI / 2; outer.updateMatrixWorld(true); b = new T.Box3().setFromObject(inner); s = b.getSize(new T.Vector3()); }
      const k = f.h / s.y;
      inner.scale.setScalar(k); inner.position.set(-(b.min.x + b.max.x) / 2 * k, -b.min.y * k + (f.y || 0), -(b.min.z + b.max.z) / 2 * k);
    } else if (f.span) {
      const t = towersOf(inner); if (!t) throw new Error("no towers found");
      const dx = t.b.x - t.a.x, dz = t.b.z - t.a.z, d = Math.hypot(dx, dz);
      // turn the a→b line onto +x, then scale and centre on the midpoint between the towers
      inner.rotation.y += Math.atan2(dz, dx); outer.updateMatrixWorld(true);
      const t2 = towersOf(inner), mid = t2.a.clone().add(t2.b).multiplyScalar(0.5), b = t2.box;
      const kx = f.span / d, ky = f.towerH ? f.towerH / (Math.max(t2.a.y, t2.b.y) - b.min.y) : kx, kz = f.across || (f.towerH ? Math.sqrt(kx * ky) : kx);
      let flip = false;
      if (f.longLeft) flip = (b.max.x - mid.x) > (mid.x - b.min.x);
      const wrap = new T.Group(); outer.remove(inner); wrap.add(inner); outer.add(wrap);
      inner.position.set(-mid.x, -b.min.y + (f.y0 || 0) / ky, -mid.z);
      wrap.scale.set(kx, ky, kz); if (flip) wrap.rotation.y = Math.PI;
    }
    outer.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; const ms = Array.isArray(m.material) ? m.material : [m.material];
      for (const mt of ms) if (mt && mt.metalness > 0.7 && !mt.metalnessMap) mt.metalness = 0.5; } });
    return outer;
  }

  /* Albedo trims so the files sit at the brightness of the city around them (measured mean linear albedo: most
   * landmarks 0.37-0.54; Transamerica 1.0 and Chrysler 0.81 were near-white). The Golden Gate file is a near-black
   * pure red (0.08): it takes the bridge's real International Orange instead. */
  const ALB = { transamerica: 0.6, chrysler: 0.7, goldengate: 0xc0362c };
  function trim(obj, k) {
    obj.traverse((m) => { if (!m.isMesh) return; for (const mt of [].concat(m.material)) if (mt && mt.color && !mt.userData.lmAlb) { mt.userData.lmAlb = 1; if (k > 255) mt.color.setHex(k); else mt.color.multiplyScalar(k); } });
  }
  function load(e) {
    e.state = 1;
    if (!RJ.models || !RJ.models.load) { e.state = 3; return; }
    RJ.models.load(e.url).then(async (scene) => {
      const m = fit(scene, e);
      if (ALB[e.key]) trim(m, ALB[e.key]);
      m.name = "lmodel:" + e.key; m.userData.lmodel = e.key;
      if (e.pos) m.position.set(e.pos[0], e.pos[1], e.pos[2]);
      if (e.rotY) m.rotation.y = e.rotY;
      if (RJ.facade) await RJ.facade.warm(m); // no freeze when it takes the place of the built-in one
      e.parent.add(m); e.model = m;
      for (const h of e.hide) if (h) h.visible = false;
      e.state = 2;
      if (e.onLoad) e.onLoad(m);
    }).catch((err) => { e.state = 3; console.warn("Landmark model " + e.key + " unavailable; keeping the built-in one", err && err.message || err); });
  }
})(window.RJ);

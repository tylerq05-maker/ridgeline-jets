/* Jet City — the showroom building kit (used by js/hangars-scenes.js).
 *   Bld        collects static architecture (boxes, bars, trusses, pipes, stairs, shelves, rock...) and merges it into one
 *              mesh per surface. The room's lamps, sky light and corner shading are worked out once per vertex and stored
 *              as colours, so hundreds of parts cost a handful of draw calls and no live lights.
 *   surf(kind) tiling surface textures, sky(o) painted skies: drawn once on the graphics card by a small shader.
 *   floor(...) the floor: takes the jet's live shadow; polished ones let a mirrored copy of the room show through.
 *   contact(m) the jet's own soft contact shadow, drawn from above once per jet.
 *   weld(obj)  merges a parked jet or prop into one mesh per material.
 * Works on three r128 and r170. */
(function (RJ) {
  "use strict";
  const H = RJ.hangars; if (!H) return;
  const T = THREE, PI = Math.PI, C = new T.Color();
  const K = (H.kitb = {});

  /* ---------------- textures drawn on the graphics card ---------------- */
  const VS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const NOISE = `
  float hh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float vn(vec2 p, float per){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); vec2 a = mod(i, per), b = mod(i + 1.0, per);
    return mix(mix(hh(a), hh(vec2(b.x, a.y)), f.x), mix(hh(vec2(a.x, b.y)), hh(b), f.x), f.y); }
  float fbt(vec2 p, float per){ float s = 0.0, w = 0.5; for (int i = 0; i < 6; i++) { s += w * vn(p, per); p = p * 2.0; per *= 2.0; w *= 0.5; } return s; }`;
  const SURF_FS = `precision highp float; varying vec2 vUv; uniform float kind;` + NOISE + `
  float hgt(vec2 u){
    if (kind < 0.5) return fbt(u * 32.0, 32.0) * 0.25;
    if (kind < 1.5) return fbt(u * 16.0, 16.0) * 0.2;
    if (kind < 2.5) return abs(fract(u.x * 24.0) - 0.5) * 3.0 + fbt(u * 16.0, 16.0) * 0.15;
    if (kind < 3.5) { vec2 w = u + 0.05 * vec2(fbt(u * 4.0, 4.0), fbt(u * 4.0 + 1.0, 4.0)); float r = abs(vn(w * 6.0, 6.0) - 0.5) * 1.6 + abs(vn(w * 14.0, 14.0) - 0.5) * 0.9 + abs(vn(w * 32.0, 32.0) - 0.5) * 0.5; return r * 1.6 + fbt(u * 40.0, 40.0) * 0.6; }
    if (kind < 4.5) { float w = fbt(u * 4.0, 4.0); return sin((u.y * 26.0 + w * 3.2) * 6.2832) * 0.32 * (0.4 + fbt(u * 3.0 + 2.0, 3.0)) + fbt(u * 32.0, 32.0) * 0.3; }
    if (kind < 5.5) return fbt(u * 5.0, 5.0) * 1.6 + fbt(u * 40.0, 40.0) * 0.12;
    if (kind < 6.5) return fbt(u * 128.0, 128.0) * 0.8;
    if (kind < 7.5) return fbt(u * 24.0, 24.0) * 2.0;
    return fbt(u * 12.0, 12.0) * 0.12; }
  void main(){ vec2 u = vUv; float e = 1.0 / 700.0, h = hgt(u), sl = (hgt(u + vec2(e, e)) - h);
    float big = fbt(u * 3.0, 3.0), mid = fbt(u * 11.0 + 3.0, 11.0), fine = fbt(u * 90.0, 90.0), a = 1.0; vec3 c;
    if (kind < 0.5) { /* concrete slab: joints, trowel marks, water and oil stains; alpha = how dull the spot is */
      float v = 0.66 + (big - 0.5) * 0.5 + (mid - 0.5) * 0.35 + (fine - 0.5) * 0.3; vec2 j = abs(fract(u * 2.0 + 0.5) - 0.5) * 2.0; float jl = min(j.x, j.y);
      v *= mix(0.5, 1.0, smoothstep(0.0, 0.012, jl)) * mix(0.9, 1.0, smoothstep(0.0, 0.1, jl)); v *= 0.96 + 0.08 * hh(floor(u * 2.0 + 0.5));
      float st = smoothstep(0.6, 0.76, fbt(u * 7.0 + 5.0, 7.0)); v *= 1.0 - st * 0.34; float cr = abs(vn(u * 5.0 + 0.3 * vec2(mid, big), 5.0) - 0.5); v *= mix(0.72, 1.0, smoothstep(0.0, 0.006, cr) );
      c = vec3(v * 1.01, v, v * 0.97); a = clamp(0.80 + (mid - 0.5) * 0.5 - st * 0.2 - smoothstep(0.52, 0.7, big) * 0.3, 0.3, 1.0); }
    else if (kind < 1.5) { /* riveted steel panels with run marks */
      vec2 g = u * vec2(4.0, 2.0), f = fract(g); float s = min(min(f.x, 1.0 - f.x) / 4.0, min(f.y, 1.0 - f.y) / 2.0); float v = 0.8 + 0.12 * (hh(floor(g)) - 0.5) + (big - 0.5) * 0.22 + (fine - 0.5) * 0.12;
      v *= mix(0.42, 1.0, smoothstep(0.0, 0.004, s)); v += 0.12 * smoothstep(0.004, 0.006, s) * (1.0 - smoothstep(0.006, 0.010, s));
      vec2 rv = fract(u * 64.0) - 0.5; float edge = step(s, 0.0155) * step(0.0078, s); v += edge * (smoothstep(0.32, 0.18, length(rv + 0.08)) * 0.25 - smoothstep(0.42, 0.25, length(rv - 0.06)) * 0.2);
      float run = fbt(vec2(u.x * 60.0, u.y * 3.0), 60.0); v *= 1.0 - 0.3 * smoothstep(0.55, 0.75, run) * f.y; c = vec3(v * 1.01, v, v * 0.985); }
    else if (kind < 2.5) { float x = fract(u.x * 24.0), v = 0.62 + 0.42 * smoothstep(0.05, 0.4, x) * smoothstep(1.0, 0.6, x); v += (big - 0.5) * 0.25 + (fine - 0.5) * 0.1; v *= mix(0.6, 1.0, smoothstep(0.0, 0.006, abs(fract(u.y * 2.0) - 0.5)));
      float run = fbt(vec2(u.x * 40.0, u.y * 2.0 + 3.0), 40.0); v *= 1.0 - 0.28 * smoothstep(0.52, 0.72, run); c = vec3(v); }
    else if (kind < 3.5) { float v = 0.40 + h * 0.62 + (big - 0.5) * 0.4; v += sl * 3.4; c = vec3(v * 1.03, v, v * 0.95); }
    else if (kind < 4.5) { float v = 0.84 + (big - 0.5) * 0.18 + (fine - 0.5) * 0.18 + sl * 2.6; c = vec3(v, v * 0.985, v * 0.95); }
    else if (kind < 5.5) { float v = 0.90 + sl * 3.2 + (fine - 0.5) * 0.07; c = vec3(v * 0.97, v * 0.99, v * 1.02) + 0.35 * smoothstep(0.86, 0.9, hh(floor(u * 700.0))) * smoothstep(0.6, 0.8, fine); }
    else if (kind < 6.5) { float v = 0.72 + (big - 0.5) * 0.4 + (mid - 0.5) * 0.3 + (fine - 0.5) * 0.55; float wear = smoothstep(0.56, 0.72, fbt(vec2(u.x * 9.0, u.y * 2.0), 18.0)); v = mix(v, v * 1.3, wear * 0.6); float st = smoothstep(0.62, 0.8, fbt(u * 6.0 + 2.0, 6.0)); v *= 1.0 - 0.45 * st;
      vec2 j = abs(fract(u * 2.0 + 0.5) - 0.5); v *= mix(0.6, 1.0, smoothstep(0.0, 0.004, min(j.x, j.y))); c = vec3(v); a = clamp(0.86 - st * 0.35 - smoothstep(0.5, 0.66, big) * 0.45, 0.25, 1.0); }
    else if (kind < 7.5) { float v = 0.5 + (h - 1.0) * 0.6 + sl * 4.0 + (big - 0.5) * 0.5; c = vec3(v * (0.8 + mid * 0.5), v * 1.05, v * 0.7); }
    else if (kind > 8.5) { float v = 0.94 + (big - 0.5) * 0.10 + (fine - 0.5) * 0.03; vec2 j = abs(fract(u * vec2(2.0, 1.0) + 0.5) - 0.5) / vec2(2.0, 1.0); v *= mix(0.78, 1.0, smoothstep(0.0, 0.003, min(j.x, j.y))); c = vec3(v); a = clamp(0.8 + (mid - 0.5) * 0.3, 0.3, 1.0); }
    else { float v = 0.86 + (big - 0.5) * 0.18 + (fine - 0.5) * 0.12; float ch = smoothstep(0.7, 0.78, fbt(u * 26.0, 26.0)); v *= 1.0 - ch * 0.35; c = vec3(v); }
    gl_FragColor = vec4(clamp(c, 0.0, 1.0), a); }`;
  const SKY_FS = `precision highp float; varying vec2 vUv; uniform vec3 top, hor, bot, sunDir, sunCol, cloudHi, cloudLo; uniform vec4 cl; uniform float stars, aurora, seed;` + NOISE + `
  float fb(vec2 p){ return fbt(p, 4096.0); }
  float dens(vec2 q){ float d = fb(q + seed) * 0.66 + fb(q * 2.7 + 9.0 + seed) * 0.34; return smoothstep(1.0 - cl.x, 1.0 - cl.x + cl.y, d); }
  void main(){ float ph = vUv.x * 6.28318531, th = (1.0 - vUv.y) * 3.14159265; vec3 d = vec3(-cos(ph) * sin(th), cos(th), sin(ph) * sin(th)); float h = d.y, ah = abs(h);
    vec3 c = h > 0.0 ? mix(hor, top, pow(ah, cl.w)) : mix(hor, bot, pow(ah, 0.35)); float s = max(dot(d, sunDir), 0.0); vec3 glow = sunCol * (pow(s, 6.0) * 0.16 + pow(s, 28.0) * 0.28); c += glow * (0.35 + 0.65 * exp(-ah * 5.0));
    if (stars > 0.0) { vec2 g = vec2(ph * 90.0 * max(0.15, sin(th)), th * 90.0); vec2 i = floor(g), f = fract(g) - 0.5; float r = hh(i + 7.0); c += stars * step(0.965, r) * smoothstep(0.32, 0.0, length(f - (vec2(hh(i), hh(i + 3.0)) - 0.5) * 0.5)) * (0.4 + hh(i + 11.0)) * smoothstep(0.0, 0.15, h); }
    if (aurora > 0.0 && h > 0.0) { for (int k = 0; k < 3; k++) { float fk = float(k); float az = ph + fk * 1.7; float base = 0.13 + 0.1 * fk + 0.09 * sin(az * 2.0 + fk) + 0.05 * sin(az * 5.0 + fk * 3.0); float y = (h - base) / (0.32 + 0.12 * sin(az * 3.0)); float ray = 0.35 + 0.9 * vn(vec2(az * 38.0, fk), 4096.0) * vn(vec2(az * 9.0, fk + 4.0), 4096.0) * 2.0;
      float b = smoothstep(-0.05, 0.03, y) * exp(-max(y, 0.0) * 3.6) * ray * (0.35 + 0.65 * smoothstep(0.25, 0.75, vn(vec2(az * 1.6 + fk * 5.0, 2.0), 4096.0))); c += aurora * b * mix(vec3(0.10, 0.95, 0.5), vec3(0.55, 0.2, 0.85), smoothstep(0.1, 0.85, y)) * (1.0 - 0.25 * fk); } }
    if (cl.x > 0.0) { float hz = max(ah, 0.012); vec2 q = d.xz / (hz + 0.10) * cl.z; float dn = dens(q); vec2 sd = normalize(sunDir.xz + 1e-4) * 0.22; float lit = clamp(dn - dens(q + sd) * 0.8 + 0.42, 0.0, 1.0);
      vec3 cc = mix(cloudLo, cloudHi, lit) + sunCol * pow(s, 10.0) * 0.45 * (1.0 - dn * 0.6); float k = dn * smoothstep(0.0, 0.09, ah); if (h < 0.0) k *= 0.0; c = mix(c, cc, k * 0.94); }
    c += (hh(gl_FragCoord.xy) - 0.5) / 160.0; gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`;
  let quad = null;
  const qmat = {};
  function paint(rt, key, fs, uni) {
    if (!quad) { quad = { s: new T.Scene(), c: new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), m: new T.Mesh(new T.PlaneGeometry(2, 2)) }; quad.m.frustumCulled = false; quad.s.add(quad.m); }
    let m = qmat[key];
    if (!m) { const u = {}; for (const k in uni) u[k] = { value: null }; m = qmat[key] = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false }); }
    for (const k in uni) m.uniforms[k].value = uni[k];
    quad.m.material = m; const r = RJ.renderer, prev = r.getRenderTarget(); r.setRenderTarget(rt); r.render(quad.s, quad.c); r.setRenderTarget(prev);
  }
  let FREE = [];                                                       // render targets of the scene being built
  function rtex(w, h, mip) {
    const rt = new T.WebGLRenderTarget(w, h, { depthBuffer: false, stencilBuffer: false, generateMipmaps: !!mip, minFilter: mip ? T.LinearMipmapLinearFilter : T.LinearFilter, magFilter: T.LinearFilter });
    const t = rt.texture; t.wrapS = t.wrapT = T.RepeatWrapping; if (mip) t.anisotropy = 8; return rt;
  }
  const KIND = { concrete: 0, panel: 1, corr: 2, rock: 3, sand: 4, snow: 5, deck: 6, moss: 7, paint: 8, clean: 9 };
  /** metres one repeat of each surface covers */
  const TILE = { concrete: 14, panel: 8, corr: 7, rock: 17, sand: 9, snow: 14, deck: 16, moss: 10, paint: 5, clean: 8 };
  let SURF = {};
  K.surf = function (kind) {
    if (SURF[kind]) return SURF[kind];
    const n = H.lite() ? 512 : 1024, rt = rtex(n, n, true); paint(rt, "surf", SURF_FS, { kind: KIND[kind] }); FREE.push(rt); return (SURF[kind] = rt.texture);
  };
  const v3 = (c) => { C.set(c); return new T.Vector3(C.r, C.g, C.b); };
  /** a painted sky. o: {top, hor, bot, sun:[x,y,z], sunCol, clouds, soft, scale, fall, hi, lo, stars, aurora, seed, R, spin} */
  K.sky = function (o, G, mirror) {
    const n = H.lite() ? 1024 : 2048, rt = rtex(n, n / 2, false); rt.texture.wrapT = T.ClampToEdgeWrapping;
    paint(rt, "sky", SKY_FS, { top: v3(o.top), hor: v3(o.hor), bot: v3(o.bot), sunDir: new T.Vector3(...o.sun).normalize(), sunCol: v3(o.sunCol || 0x000000).multiplyScalar(o.sunK || 1), cloudHi: v3(o.hi || 0xffffff), cloudLo: v3(o.lo || 0x8090a0), cl: new T.Vector4(o.clouds || 0, o.soft || 0.25, o.scale || 0.8, o.fall || 0.5), stars: o.stars || 0, aurora: o.aurora || 0, seed: o.seed || 0 });
    FREE.push(rt);
    const mat = new T.MeshBasicMaterial({ map: rt.texture, side: T.BackSide, fog: false, depthWrite: false }), geo = new T.SphereGeometry(o.R, 48, 24);
    const m = new T.Mesh(geo, mat); m.renderOrder = 9; m.userData.sky = true; /* after the solid things: what they hide costs nothing */ G.add(m);
    if (mirror) { const q = new T.Mesh(geo, mat); q.scale.y = -1; q.renderOrder = 8; q.userData.sky = true; q.scale.multiplyScalar(0.99); G.add(q); }
    return m;
  };

  /* ---------------- the merging builder ---------------- */
  const E = new T.Euler(), Q = new T.Quaternion(), M = new T.Matrix4(), P0 = new T.Vector3(), S1 = new T.Vector3(1, 1, 1), UP = new T.Vector3(0, 1, 0), VX = new T.Vector3(), VY = new T.Vector3(), VZ = new T.Vector3();
  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const FACES = [[1, 0, 0, 0, 0, -1, 0, 1, 0], [-1, 0, 0, 0, 0, 1, 0, 1, 0], [0, 1, 0, 1, 0, 0, 0, 0, -1], [0, -1, 0, 1, 0, 0, 0, 0, 1], [0, 0, 1, 1, 0, 0, 0, 1, 0], [0, 0, -1, -1, 0, 0, 0, 1, 0]];
  class Bld {
    /** o: {sky, gnd, k: ambient colours and strength, sun: {d:[x,y,z], c, k}, lamps: [{p:[x,y,z], c, k, r, d:[x,y,z] (aimed), cone}], occ: (x,y,z,nx,ny,nz) => 0..1} */
    constructor(o) { this.o = o || {}; this.b = {}; this.lamps = []; for (const l of this.o.lamps || []) this.lamp(l); this.off = null; }
    lamp(l) { C.set(l.c); this.lamps.push({ x: l.p[0], y: l.p[1], z: l.p[2], r: C.r * l.k, g: C.g * l.k, b: C.b * l.k, R: l.r, d: l.d ? new T.Vector3(...l.d).normalize() : null, cone: l.cone == null ? 0.5 : l.cone }); }
    buf(m) { return this.b[m] || (this.b[m] = { p: [], n: [], u: [], c: [], i: [], e: [] }); }
    /** everything added inside f is moved by (x, y, z), turned ry and scaled k */
    at(x, y, z, ry, f, k) { const old = this.off; const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry || 0, 0)), new T.Vector3(k || 1, k || 1, k || 1)); this.off = old ? old.clone().multiply(m) : m; f(this); this.off = old; return this; }
    _m(x, y, z, r) { P0.set(x, y, z); if (r == null) Q.identity(); else if (typeof r === "number") Q.setFromAxisAngle(UP, r); else Q.setFromEuler(E.set(r[0], r[1], r[2])); M.compose(P0, Q, S1); return this.off ? M.premultiply(this.off) : M; }
    _box(w, h, d, m, o) {
      const mt = o.m || "paint", B = this.buf(mt), sg = o.s || 6, e = m.elements, ts = (o.t || 1) / (TILE[mt] || 4); C.set(o.c == null ? 0xffffff : o.c); const cr = C.r * (o.k || 1), cg = C.g * (o.k || 1), cb = C.b * (o.k || 1);
      const sc = Math.hypot(e[0], e[1], e[2]);
      for (let f = 0; f < 6; f++) {
        if (o.skip && o.skip.indexOf(f) >= 0) continue; const F = FACES[f], hw = w / 2, hh = h / 2, hd = d / 2;
        const lu = Math.abs(F[3]) * w + Math.abs(F[4]) * h + Math.abs(F[5]) * d, lv = Math.abs(F[6]) * w + Math.abs(F[7]) * h + Math.abs(F[8]) * d; if (lu < 1e-6 || lv < 1e-6) continue;
        const nu = clamp(Math.ceil(lu * sc / sg), 1, 40), nv = clamp(Math.ceil(lv * sc / sg), 1, 40), i0 = B.p.length / 3;
        const nx = (e[0] * F[0] + e[4] * F[1] + e[8] * F[2]) / sc, ny = (e[1] * F[0] + e[5] * F[1] + e[9] * F[2]) / sc, nz = (e[2] * F[0] + e[6] * F[1] + e[10] * F[2]) / sc;
        for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
          const a = i / nu - 0.5, b = j / nv - 0.5, x = F[0] * hw + F[3] * a * w + F[6] * b * w, y = F[1] * hh + F[4] * a * h + F[7] * b * h, z = F[2] * hd + F[5] * a * d + F[8] * b * d;
          B.p.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]); B.n.push(nx, ny, nz);
          B.u.push((a + 0.5) * lu * sc * ts, (b + 0.5) * lv * sc * ts); B.c.push(cr, cg, cb); B.e.push(o.e || 0);
          if (i < nu && j < nv) { const q = i0 + j * (nu + 1) + i; B.i.push(q, q + 1, q + nu + 2, q, q + nu + 2, q + nu + 1); }
        }
      }
      return this;
    }
    /** box centred at x, y, z. r: turn about y, or [rx, ry, rz]. o: {c colour, m surface, r, s max. facet, k brightness, e self-lit part 0..1} */
    box(w, h, d, x, y, z, o) { o = o || {}; return this._box(w, h, d, this._m(x, y, z, o.r), o); }
    /** a box from the floor up: y is its foot */
    post(w, h, d, x, y, z, o) { return this.box(w, h, d, x, y + h / 2, z, o); }
    /** a bar from a to b */
    bar(a, b, w, h, o) {
      VZ.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const L = VZ.length(); if (L < 1e-4) return this; VZ.multiplyScalar(1 / L); VX.crossVectors(Math.abs(VZ.y) > 0.98 ? VX.set(1, 0, 0) : UP, VZ).normalize(); VY.crossVectors(VZ, VX);
      M.makeBasis(VX, VY, VZ); M.setPosition((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); if (this.off) M.premultiply(this.off); return this._box(w, h || w, L, M, o || {});
    }
    /** any three.js geometry. uv: metres are taken from a box projection */
    geo(g, x, y, z, o) {
      o = o || {}; const m = this._m(x, y, z, o.r).clone(); if (o.sc) m.scale(new T.Vector3(...o.sc)); const mt = o.m || "paint", B = this.buf(mt), i0 = B.p.length / 3, pa = g.attributes.position, na = g.attributes.normal, nm = new T.Matrix3().getNormalMatrix(m), ts = (o.t || 1) / (TILE[mt] || 4), ca = o.vc ? g.attributes.color : null;
      C.set(o.c == null ? 0xffffff : o.c); const cr = C.r * (o.k || 1), cg = C.g * (o.k || 1), cb = C.b * (o.k || 1);
      for (let i = 0; i < pa.count; i++) {
        VX.fromBufferAttribute(pa, i).applyMatrix4(m); VY.fromBufferAttribute(na, i).applyMatrix3(nm).normalize(); if (o.flip) VY.negate(); B.p.push(VX.x, VX.y, VX.z); B.n.push(VY.x, VY.y, VY.z);
        if (o.uv && g.attributes.uv) B.u.push(g.attributes.uv.getX(i) * o.uv[0], g.attributes.uv.getY(i) * o.uv[1]);
        else { const ax = Math.abs(VY.x), ay = Math.abs(VY.y), az = Math.abs(VY.z); if (ay > ax && ay > az) B.u.push(VX.x * ts, VX.z * ts); else if (ax > az) B.u.push(VX.z * ts, VX.y * ts); else B.u.push(VX.x * ts, VX.y * ts); }
        if (ca) B.c.push(ca.getX(i) * cr, ca.getY(i) * cg, ca.getZ(i) * cb); else B.c.push(cr, cg, cb); B.e.push(o.e || 0);
      }
      const ix = g.index, n = ix ? ix.count : pa.count, fl = (m.determinant() < 0) !== !!o.flip;
      for (let i = 0; i < n; i += 3) { const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2; if (fl) B.i.push(i0 + a, i0 + c, i0 + b); else B.i.push(i0 + a, i0 + b, i0 + c); }
      if (!o.keep) g.dispose(); return this;
    }
    cyl(r0, r1, h, x, y, z, o) { o = o || {}; return this.geo(new T.CylinderGeometry(r0, r1, h, o.n || 12, o.sh || 1, !!o.open), x, y, z, o); }
    ball(r, x, y, z, o) { o = o || {}; return this.geo(new T.SphereGeometry(r, o.n || 12, o.nh || 8), x, y, z, o); }
    pipe(pts, r, o) { o = o || {}; const c = new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p)), false, "catmullrom", o.tension == null ? 0.2 : o.tension); return this.geo(new T.TubeGeometry(c, o.seg || pts.length * 5, r, o.n || 7, false), 0, 0, 0, o); }
    lathe(prof, x, y, z, o) { return this.geo(new T.LatheGeometry(prof.map((p) => new T.Vector2(p[0], p[1])), (o && o.n) || 20), x, y, z, o); }
    /** self-lit boxes and discs (lamps, screens, light strips); k above 1 blooms a little */
    lite(w, h, d, x, y, z, c, k, r) { return this.box(w, h, d, x, y, z, { m: "glow", c, k: k || 1, r, s: 999 }); }
    disc(r, x, y, z, c, k, rot, r0) { return this.geo(r0 ? new T.RingGeometry(r0, r, 48) : new T.CircleGeometry(r, 20), x, y, z, { m: "glow", c, k: k || 1, r: rot }); }
    /** a flat steel truss from a to b, hanging dep below that line (dep < 0: standing above it) */
    truss(a, b, dep, n, w, o) {
      const at = (u, dn) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - dn, a[2] + (b[2] - a[2]) * u]; this.bar(a, b, w, w, o); this.bar(at(0, dep), at(1, dep), w, w, o);
      for (let i = 0; i <= n; i++) { this.bar(at(i / n, 0), at(i / n, dep), w * 0.6, w * 0.6, o); if (i < n) this.bar(at((i + (i % 2)) / n, 0), at((i + 1 - (i % 2)) / n, dep), w * 0.55, w * 0.55, o); } return this;
    }
    /** a riveted I-section column with base plate, stiffeners and bolts */
    column(h, x, z, w, o) { o = o || {}; const y = o.y || 0; this.post(w, h, w * 0.16, x, y, z - w * 0.42, o); this.post(w, h, w * 0.16, x, y, z + w * 0.42, o); this.post(w * 0.18, h, w * 0.8, x, y, z, o);
      this.post(w * 1.9, 0.1, w * 1.9, x, y, z, { c: 0x33373c }); this.post(w * 1.3, 0.35, w * 1.3, x, y, z, { c: 0x6a6e70, m: "concrete" }); for (const a of [-1, 1]) for (const b of [-1, 1]) this.post(0.09, 0.22, 0.09, x + a * w * 0.8, y, z + b * w * 0.8, { c: 0x9aa0a6 }); return this; }
    /** handrail: posts, two rails, kick plate */
    rail(a, b, o) { const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 1.8)), c = Object.assign({ c: 0xe0b21c }, o); for (const y of [1.05, 0.55]) this.bar([a[0], a[1] + y, a[2]], [b[0], b[1] + y, b[2]], 0.05, 0.05, c); this.bar([a[0], a[1] + 0.08, a[2]], [b[0], b[1] + 0.08, b[2]], 0.02, 0.15, c);
      for (let i = 0; i <= n; i++) { const u = i / n; this.post(0.05, 1.05, 0.05, a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u, c); } return this; }
    /** a grated walkway from a to b, w wide, rails both sides, hung from hang metres above or on brackets */
    walk(a, b, w, o) { o = o || {}; const L = Math.hypot(b[0] - a[0], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L, nx = -uz * w / 2, nz = ux * w / 2, y = a[1], st = { c: o.c || 0x4a4f55 };
      this.bar([a[0], y - 0.05, a[2]], [b[0], y - 0.05, b[2]], w, 0.08, { c: o.deck || 0x5d646b, m: "deck", s: 4 }); for (const s of [-1, 1]) { this.bar([a[0] + nx * s, y - 0.2, a[2] + nz * s], [b[0] + nx * s, y - 0.2, b[2] + nz * s], 0.12, 0.35, st); if (o.rail !== s) this.rail([a[0] + nx * s, y, a[2] + nz * s], [b[0] + nx * s, y, b[2] + nz * s], { c: o.rc || 0xe0b21c }); }
      const n = Math.max(1, Math.round(L / 6)); for (let i = 0; i <= n; i++) { const x = a[0] + ux * L * i / n, z = a[2] + uz * L * i / n; if (o.hang) for (const s of [-1, 1]) this.bar([x + nx * s, y, z + nz * s], [x + nx * s, y + o.hang, z + nz * s], 0.06, 0.06, st); if (o.legs) for (const s of [-1, 1]) this.post(0.22, y, 0.22, x + nx * s * 0.8, 0, z + nz * s * 0.8, st); } return this; }
    /** open steel stairs climbing h over run metres, going +z from (x, z) */
    stairs(x, y, z, ry, h, w, o) { o = o || {}; const n = Math.max(3, Math.round(h / 0.24)), run = o.run || h * 1.1, st = { c: o.c || 0x4a4f55 }; return this.at(x, y, z, ry, (q) => { for (const s of [-1, 1]) { q.bar([s * w / 2, 0, 0], [s * w / 2, h, run], 0.08, 0.3, st); q.bar([s * w / 2, 1.0, 0], [s * w / 2, h + 1.0, run], 0.05, 0.05, { c: 0xe0b21c }); for (let i = 0; i <= 4; i++) q.post(0.05, 1, 0.05, s * w / 2, h * i / 4, run * i / 4, { c: 0xe0b21c }); } for (let i = 0; i < n; i++) q.box(w, 0.05, 0.3, 0, h * (i + 1) / n, run * (i + 0.7) / n, { c: 0x6a7178 }); }); }
    ladder(x, y, z, ry, h, cage) { return this.at(x, y, z, ry, (q) => { for (const s of [-1, 1]) q.post(0.05, h, 0.05, s * 0.23, 0, 0, { c: 0xc8a018 }); for (let i = 1; i < h / 0.32; i++) q.box(0.46, 0.035, 0.035, 0, i * 0.32, 0, { c: 0xc8a018 }); if (cage) for (let i = 0; i < (h - 2.4) / 1.1; i++) q.geo(new T.TorusGeometry(0.4, 0.025, 4, 10, PI), 0, 2.4 + i * 1.1, 0.02, { r: [PI / 2, 0, 0], c: 0xc8a018 }); }); }
    /** cable tray with cables along a line */
    tray(a, b, w, o) { this.bar([a[0], a[1], a[2]], [b[0], b[1], b[2]], w, 0.04, { c: 0x7a8086 }); const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), ux = (b[0] - a[0]) / L, uz = (b[2] - a[2]) / L; const cs = (o && o.cables) || [0x15171a, 0x2a2d31, 0xa83a1a, 0x15171a, 0x1a4a7a]; cs.forEach((c, i) => { const t = (i / (cs.length - 1) - 0.5) * w * 0.8; this.bar([a[0] - uz * t, a[1] + 0.07, a[2] + ux * t], [b[0] - uz * t, b[1] + 0.07, b[2] + ux * t], 0.08, 0.08, { c }); }); return this; }

    /* ---- set dressing ---- */
    shelf(x, y, z, ry, w, rnd) { const cs = [0x3e5e8a, 0x8a3a24, 0x6a6e52, 0xc8a24a, 0x4a4f55, 0xb8b4a8, 0x2e6a4a]; return this.at(x, y, z, ry, (q) => { for (const a of [-1, 1]) for (const b of [-1, 1]) q.post(0.08, 3, 0.08, a * w / 2, 0, b * 0.4, { c: 0x2a5a9a }); for (let l = 0; l < 4; l++) { q.box(w, 0.06, 0.86, 0, 0.25 + l * 0.85, 0, { c: 0xd87a1a }); let u = -w / 2 + 0.15; while (u < w / 2 - 0.4) { const bw = 0.3 + rnd() * 0.6, bh = 0.25 + rnd() * 0.42; if (rnd() < 0.85) q.post(bw, bh, 0.45 + rnd() * 0.3, u + bw / 2, 0.28 + l * 0.85, 0, { c: cs[(rnd() * cs.length) | 0] }); u += bw + 0.06; } } }); }
    lockers(x, z, ry, n, c) { return this.at(x, 0, z, ry, (q) => { for (let i = 0; i < n; i++) { q.post(0.5, 2, 0.5, i * 0.52 - n * 0.26, 0.1, 0, { c: c || 0x5a7288 }); q.box(0.46, 1.9, 0.02, i * 0.52 - n * 0.26, 1.1, 0.26, { c: c || 0x6a8298 }); for (let k = 0; k < 4; k++) q.box(0.26, 0.02, 0.02, i * 0.52 - n * 0.26, 1.7 + k * 0.07, 0.275, { c: 0x1a2028 }); q.box(0.03, 0.14, 0.04, i * 0.52 - n * 0.26 + 0.17, 1.1, 0.28, { c: 0xc8ccd0 }); } }); }
    bench(x, z, ry, w) { return this.at(x, 0, z, ry, (q) => { q.box(w, 0.08, 0.85, 0, 0.95, 0, { c: 0x9a7448 }); q.box(w, 0.9, 0.05, 0, 1.75, -0.42, { c: 0x5f6a72 }); for (const s of [-1, 1]) q.post(0.7, 0.9, 0.75, s * (w / 2 - 0.4), 0, 0, { c: 0xa82a22 }); for (let i = 0; i < w * 2.2; i++) q.box(0.05 + (i % 3) * 0.03, 0.22 + (i % 4) * 0.07, 0.03, -w / 2 + 0.3 + i * 0.44, 1.75, -0.37, { c: [0xc8ccd0, 0xd8a020, 0x2a2d31, 0xc03020][i % 4] }); q.post(0.35, 0.26, 0.3, w * 0.12, 0.99, 0.05, { c: 0x2d5a8a }); q.post(0.25, 0.4, 0.25, -w * 0.2, 0.99, 0, { c: 0x3a3f45 }); q.lite(w * 0.7, 0.04, 0.12, 0, 2.3, -0.2, 0xfff0d0, 1.3); }); }
    drum(x, y, z, c) { this.cyl(0.3, 0.3, 0.88, x, y + 0.44, z, { c, n: 14 }); for (const h of [0.02, 0.3, 0.6, 0.87]) this.cyl(0.315, 0.315, 0.035, x, y + h, z, { c, k: 0.75, n: 14 }); return this; }
    crate(s, x, y, z, ry, c) { c = c || 0x9a7a4e; return this.at(x, y, z, ry, (q) => { q.post(s, s * 0.8, s, 0, 0, 0, { c }); for (const a of [-1, 1]) for (const b of [-1, 1]) { q.post(0.09, s * 0.8, 0.09, a * s / 2, 0, b * s / 2, { c, k: 1.2 }); q.box(s + 0.1, 0.09, 0.06, 0, s * 0.4 + a * s * 0.36, b * (s / 2 + 0.01), { c, k: 1.15 }); q.box(0.06, 0.09, s + 0.1, b * (s / 2 + 0.01), s * 0.4 + a * s * 0.36, 0, { c, k: 1.15 }); } }); }
    tyres(x, z, n) { for (let i = 0; i < n; i++) this.geo(new T.TorusGeometry(0.36, 0.16, 7, 16), x + Math.sin(i * 7) * 0.03, 0.16 + i * 0.31, z, { r: [PI / 2, 0, 0], c: 0x1a1b1d }); return this; }
    /** a jet engine lying along z on a wheeled stand (or bare, to hang from a crane) */
    engine(x, y, z, ry, k, stand) { return this.at(x, y, z, ry, (q) => { const n = 26;
      q.lathe([[0.62, -2.1], [0.66, -1.9], [0.66, -1.2], [0.6, -1.1], [0.56, -0.7], [0.56, 0.3], [0.5, 0.5], [0.54, 0.9], [0.52, 1.5], [0.44, 2.2], [0.38, 2.45]], 0, 0, 0, { r: [PI / 2, 0, 0], c: 0xb4b8bc, n }); q.lathe([[0.64, -0.02], [0.67, 0.06], [0.64, 0.12]], 0, 0, -1.2, { r: [PI / 2, 0, 0], c: 0x5a5f66, n }); q.lathe([[0.55, -0.02], [0.6, 0.05], [0.55, 0.12]], 0, 0, 0.3, { r: [PI / 2, 0, 0], c: 0xc89a50, n }); q.lathe([[0.53, 0], [0.56, 0.1], [0.45, 0.75]], 0, 0, 1.55, { r: [PI / 2, 0, 0], c: 0x8a6a4a, n });
      q.geo(new T.CircleGeometry(0.6, 24), 0, 0, -2.05, { r: [0, PI, 0], c: 0x17191c }); for (let i = 0; i < 18; i++) { const a = i / 18 * PI * 2; q.box(0.07, 0.42, 0.04, Math.sin(a) * 0.38, Math.cos(a) * 0.38, -2.08, { r: [0, 0.5, -a], c: 0xa8adb4 }); } q.ball(0.17, 0, 0, -2.1, { c: 0xd8dade });
      for (let i = 0; i < 9; i++) { const a = 0.6 + i * 0.62; q.pipe([[Math.sin(a) * 0.6, Math.cos(a) * 0.6, -0.9 + (i % 3) * 0.2], [Math.sin(a + 0.2) * 0.68, Math.cos(a + 0.2) * 0.68, -0.2], [Math.sin(a + 0.35) * 0.6, Math.cos(a + 0.35) * 0.6, 0.6 + (i % 2) * 0.4]], 0.03, { c: [0xc8a050, 0x8a9098, 0x9a5a34][i % 3], n: 5 }); } q.box(0.5, 0.3, 0.9, 0.1, -0.66, -0.4, { c: 0x4a4f56 }); q.box(0.3, 0.25, 0.5, -0.35, -0.6, 0.2, { c: 0x6a5a3a });
      if (stand) { const sy = -y / (k || 1); for (const s of [-1, 1]) { q.bar([s * 0.75, sy + 0.25, -1.9], [s * 0.75, sy + 0.25, 1.9], 0.12, 0.16, { c: 0xe0b21c }); for (const zz of [-1.2, 1.2]) { q.bar([s * 0.75, sy + 0.25, zz], [s * 0.5, -0.35, zz], 0.1, 0.1, { c: 0xe0b21c }); q.cyl(0.16, 0.16, 0.1, s * 0.85, sy + 0.16, zz * 1.4, { r: [0, 0, PI / 2], c: 0x1a1b1d }); } } for (const zz of [-1.2, 1.2]) q.box(1.6, 0.12, 0.12, 0, sy + 0.25, zz, { c: 0xe0b21c }); } }, k); }
    /** windows of a lit office: rows of panes, some dark, with frames. Faces +z of (x, z, ry) */
    windows(x, y, z, ry, w, h, nx, ny, lit, rnd, on, off) { return this.at(x, y, z, ry, (q) => { const pw = w / nx, ph = h / ny; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const l = rnd() < lit; q.box(pw * 0.9, ph * 0.86, 0.05, -w / 2 + pw * (i + 0.5), ph * (j + 0.5), 0, { m: "glow", c: l ? on || 0xffd39a : off || 0x141c26, k: l ? 0.62 + rnd() * 0.5 : 1, s: 999 }); } for (let i = 0; i <= nx; i++) q.post(0.12, h, 0.14, -w / 2 + pw * i, 0, 0.04, { c: 0x2d3238 }); for (let j = 0; j <= ny; j++) q.box(w, 0.12, 0.14, 0, ph * j, 0.04, { c: 0x2d3238 }); }); }

    /** bake the light and make the meshes. o: {mirror: also add an upside-down copy for polished floors, noFog} → list of materials */
    done(G, o) {
      o = o || {}; const A = this.o, sk = new T.Color(A.sky == null ? 0x8090a0 : A.sky).multiplyScalar(A.k == null ? 1 : A.k), gd = new T.Color(A.gnd == null ? 0x40403c : A.gnd).multiplyScalar(A.k == null ? 1 : A.k), Ls = this.lamps, sun = A.sun ? { d: new T.Vector3(...A.sun.d).normalize(), c: new T.Color(A.sun.c).multiplyScalar(A.sun.k || 1) } : null, mats = [];
      for (const mt in this.b) {
        const B = this.b[mt], n = B.p.length / 3; if (!n) continue; const p = new Float32Array(B.p), nr = B.n, col = new Float32Array(n * 3), glow = mt === "glow";
        for (let i = 0; i < n; i++) {
          const k = i * 3, x = p[k], y = p[k + 1], z = p[k + 2], nx = nr[k], ny = nr[k + 1], nz = nr[k + 2]; let r = 1, g = 1, b = 1;
          if (!glow) {
            const u = ny * 0.5 + 0.5; let ao = A.noAO ? 1 : ny > 0.7 ? 1 : 0.6 + 0.4 * clamp(y / 3.5, 0, 1); if (A.occ) ao *= A.occ(x, y, z, nx, ny, nz);
            r = (gd.r + (sk.r - gd.r) * u) * ao; g = (gd.g + (sk.g - gd.g) * u) * ao; b = (gd.b + (sk.b - gd.b) * u) * ao;
            if (sun) { const d = Math.max(0, nx * sun.d.x + ny * sun.d.y + nz * sun.d.z) * (A.shade ? A.shade(x, y, z) : 1); r += sun.c.r * d; g += sun.c.g * d; b += sun.c.b * d; }
            for (const l of Ls) { const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > l.R * l.R) continue; const d = Math.sqrt(d2) + 0.01; let q = clamp((nx * dx + ny * dy + nz * dz) / d * 0.85 + 0.15, 0, 1); if (l.d) q *= clamp((-(l.d.x * dx + l.d.y * dy + l.d.z * dz) / d - l.cone) / (1 - l.cone) * 1.6, 0, 1); const f = 1 - d / l.R; q *= f * f * ao; r += l.r * q; g += l.g * q; b += l.b * q; }
            const e = B.e[i]; if (e) { r += (1 - r) * e; g += (1 - g) * e; b += (1 - b) * e; }
          }
          col[k] = Math.min(6, B.c[k] * r); col[k + 1] = Math.min(6, B.c[k + 1] * g); col[k + 2] = Math.min(6, B.c[k + 2] * b);
        }
        const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.BufferAttribute(p, 3)); geo.setAttribute("color", new T.BufferAttribute(col, 3)); if (!glow) geo.setAttribute("uv", new T.BufferAttribute(new Float32Array(B.u), 2)); geo.setIndex(n > 65535 ? new T.BufferAttribute(new Uint32Array(B.i), 1) : new T.BufferAttribute(new Uint16Array(B.i), 1));
        const mat = new T.MeshBasicMaterial(Object.assign({ vertexColors: true, fog: !o.noFog }, glow ? {} : { map: K.surf(mt) })); mat.userData.glow = glow; mats.push(mat); const m = new T.Mesh(geo, mat); m.matrixAutoUpdate = false; m.updateMatrix(); G.add(m);
        if (o.mirror) { const q = new T.Mesh(geo, mat); q.scale.y = -1; q.position.y = -0.02; q.matrixAutoUpdate = false; q.updateMatrix(); q.userData.mir = true; G.add(q); }
      }
      this.b = {}; (K.mats = K.mats || []).push(...mats); return mats;
    }
  }
  K.Bld = Bld;

  /* ---------------- floors ---------------- */
  /** a floor of w x d metres: baked lamp pools in its colours, live shadow of the jet, and (gloss > 0) see-through where it is wet or polished.
   *  o: {m surface, c colour, gloss 0..1, rough, seg, B: the Bld whose lamps light it, amb, env, x, y, z, pool: strength} */
  K.floor = function (G, w, d, o) {
    const n = o.seg || 40, geo = o.round ? new T.RingGeometry(0.01, w / 2, 72, n >> 1) : new T.PlaneGeometry(w, d, n, n); geo.rotateX(-PI / 2); geo.translate(o.x || 0, 0, o.z || 0); const pa = geo.attributes.position, uv = geo.attributes.uv, ts = 1 / (TILE[o.m] * Math.pow(Math.max(1, K.u || 1), 0.65)), col = [], c = new T.Color(o.c), Ls = o.B ? o.B.lamps : [], pk = o.pool == null ? 0.35 : o.pool, am = o.amb == null ? 0.65 : o.amb;
    for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), z = pa.getZ(i); uv.setXY(i, x * ts, z * ts); let r = am, g = am, b = am; for (const l of Ls) { const dx = l.x - x, dy = l.y, dz = l.z - z, dd = Math.sqrt(dx * dx + dy * dy + dz * dz); if (dd > l.R) continue; let q = Math.max(0, dy / dd) * (1 - dd / l.R) * pk; if (l.d) q *= clamp((-(l.d.x * dx + l.d.y * dy + l.d.z * dz) / dd - l.cone) / (1 - l.cone) * 1.6, 0, 1); r += l.r * q; g += l.g * q; b += l.b * q; } const a = (o.occ ? o.occ(x, z) : 1) * (0.8 + 0.4 * K.fbm(x * 0.021 + 5, 2, z * 0.021, 2)); /* broad patches hide the repeat */ col.push(c.r * r * a, c.g * g * a, c.b * b * a); }
    geo.setAttribute("color", new T.Float32BufferAttribute(col, 3)); const gl = H.lite() ? 0 : o.gloss || 0;
    if (o.plain) { const f = new T.Mesh(geo, new T.MeshLambertMaterial({ map: K.surf(o.m), vertexColors: true })); f.receiveShadow = true; f.position.y = o.y || 0; G.add(f); return f; } // no reflections to work out: the cheap material
    const m = new T.MeshStandardMaterial({ map: K.surf(o.m), vertexColors: true, roughness: o.rough == null ? 0.7 : o.rough, metalness: 0, envMapIntensity: o.env == null ? 0.25 : o.env, transparent: gl > 0 }); m.userData.keepRough = true;
    m.onBeforeCompile = (sh) => { sh.uniforms.rjGl = { value: gl }; sh.fragmentShader = "uniform float rjGl;\n" + sh.fragmentShader.replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\n reflectedLight.directSpecular *= " + (o.spec == null ? 0.12 : o.spec).toFixed(2) + ";").replace("#include <roughnessmap_fragment>", o.wet ? "#include <roughnessmap_fragment>\n roughnessFactor = mix(0.16, 0.92, smoothstep(0.35, 0.8, diffuseColor.a)); diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.35, 0.8, diffuseColor.a));" : "#include <roughnessmap_fragment>").replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n { float rf = 1.0 - abs(dot(normalize(vViewPosition), normal)); rf = 0.45 + 0.55 * rf * rf; float wet = clamp((1.0 - diffuseColor.a) * 1.6 + 0.35, 0.0, 1.0); diffuseColor.a = 1.0 - rjGl * wet * rf; }"); }; m.customProgramCacheKey = () => "rjFloor" + (o.wet ? 1 : 0) + "|" + (o.spec == null ? 0.12 : o.spec);
    const f = new T.Mesh(geo, m); f.receiveShadow = true; f.position.y = o.y || 0; f.renderOrder = 0; G.add(f); return f;
  };
  /** painted markings, tyre marks and stains on one transparent sheet over the floor. draw(g, S) works in metres, origin in the middle */
  K.marks = function (G, w, d, px, draw, o) {
    o = o || {}; const c = document.createElement("canvas"), W = Math.min(2048, Math.round(w * px)), D = Math.min(2048, Math.round(d * px)); c.width = W; c.height = D; const g = c.getContext("2d"); g.translate(W / 2, D / 2); g.scale(W / w, D / d); draw(g);
    const t = new T.CanvasTexture(c); t.anisotropy = 8;
    if (o.basic || o.wall) { const q = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: o.c == null ? (o.wall ? 0xb0a898 : 0xffffff) : o.c, polygonOffset: true, polygonOffsetFactor: -2 })); if (o.basic) q.rotation.x = -PI / 2; else q.rotation.y = o.ry || 0; q.position.set(o.x || 0, o.y || 0, o.z || 0); q.renderOrder = 0.5; G.add(q); return q; }
    const m = new T.Mesh(new T.PlaneGeometry(w, d), new (H.lite() || o.flat ? T.MeshBasicMaterial : T.MeshLambertMaterial)({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, color: H.lite() || o.flat ? new T.Color(o.c == null ? 0xffffff : o.c).multiplyScalar(0.7) : o.c == null ? 0xffffff : o.c })); m.rotation.x = -PI / 2; m.position.set(o.x || 0, 0.015, o.z || 0); m.receiveShadow = true; m.renderOrder = 0.5; G.add(m); return m;
  };
  /** brush strokes for K.marks */
  K.pen = {
    line(g, x0, y0, x1, y1, w, c) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); },
    text(g, s, x, y, h, c, rot, font) { g.save(); g.translate(x, y); g.rotate(rot || 0); g.scale(h / 100, h / 100); g.fillStyle = c; g.font = font || "800 100px 'Arial Narrow', Arial, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, 0, 0); g.restore(); },
    hazard(g, x, y, w, h, a, b) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = a || "#e8b01c"; g.fillRect(x, y, w, h); g.fillStyle = b || "#15161a"; const s = Math.min(w, h) * 1.1, L = w + h; for (let u = -L; u < L; u += s * 1.6) { g.beginPath(); g.moveTo(x + u, y); g.lineTo(x + u + s * 0.8, y); g.lineTo(x + u + s * 0.8 + h, y + h); g.lineTo(x + u + h, y + h); g.fill(); } g.restore(); },
    tyre(g, x0, y0, x1, y1, bend, a) { g.strokeStyle = `rgba(12,12,14,${a || 0.22})`; g.lineCap = "round"; for (const o of [-0.16, 0, 0.16]) { g.lineWidth = 0.1; g.beginPath(); g.moveTo(x0 + o, y0); g.quadraticCurveTo((x0 + x1) / 2 + bend + o, (y0 + y1) / 2, x1 + o, y1); g.stroke(); } },
    spill(g, x, y, r, a, rgb, rnd) { for (let i = 0; i < 7; i++) { const q = r * (0.35 + rnd() * 0.65), px = x + (rnd() - 0.5) * r, py = y + (rnd() - 0.5) * r, gr = g.createRadialGradient(px, py, 0, px, py, q); gr.addColorStop(0, `rgba(${rgb || "14,12,10"},${a})`); gr.addColorStop(0.7, `rgba(${rgb || "14,12,10"},${a * 0.5})`); gr.addColorStop(1, `rgba(${rgb || "14,12,10"},0)`); g.fillStyle = gr; g.fillRect(px - q, py - q, q * 2, q * 2); } },
    wear(g, w, d, n, rnd) { g.globalCompositeOperation = "destination-out"; for (let i = 0; i < n; i++) { const x = (rnd() - 0.5) * w, y = (rnd() - 0.5) * d, r = 0.03 + rnd() * rnd() * 0.5; g.fillStyle = `rgba(0,0,0,${0.15 + rnd() * 0.5})`; g.beginPath(); g.ellipse(x, y, r, r * (0.3 + rnd() * 0.7), rnd() * 3, 0, 7); g.fill(); } g.globalCompositeOperation = "source-over"; }
  };

  /* ---------------- open water ---------------- */
  const WAVE_FS = "precision highp float; varying vec2 vUv;" + NOISE + " float w(vec2 u){ return fbt(u * vec2(10.0, 14.0), 10.0 * 14.0) * 0.6 + abs(fbt(u * 23.0 + 3.0, 23.0) - 0.5) * 0.9; } void main(){ float e = 1.0 / 512.0, h = w(vUv); vec2 d = vec2(w(vUv + vec2(e, 0.0)) - h, w(vUv + vec2(0.0, e)) - h); gl_FragColor = vec4(clamp(d * 14.0 + 0.5, 0.0, 1.0), h, 1.0); }";
  /** a sea at height y with moving waves: sky mirror by angle, a glittering sun path, haze at the horizon */
  K.sea = function (G, y, R0, o) {
    const rt = rtex(512, 512, true); paint(rt, "wave", WAVE_FS, {}); FREE.push(rt); const U = { t: { value: rt.texture }, tm: { value: 0 }, deep: { value: v3(o.deep) }, sky: { value: v3(o.sky) }, hor: { value: v3(o.hor) }, sun: { value: new T.Vector3(...o.sun).normalize() }, sc: { value: v3(o.sunCol).multiplyScalar(o.sunK || 1) }, R0: { value: R0 }, k: { value: 1 }, st: { value: o.steep || 1 }, off: { value: 0 } };
    const g = new T.CircleGeometry(R0, 64); g.rotateX(-PI / 2);
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, vertexShader: "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "precision highp float; varying vec3 vW; uniform sampler2D t; uniform float tm, R0, k, st, off; uniform vec3 deep, sky, hor, sun, sc; void main(){ vec3 V = cameraPosition - vW; float D = length(V); V /= D; float nk = 1.0 / (1.0 + D * 0.004); vec2 q = vW.xz - vec2(0.0, off); mat2 mA = mat2(0.8, 0.6, -0.6, 0.8), mB = mat2(0.28, -0.96, 0.96, 0.28); vec2 a = (texture2D(t, mA * q * 0.021 + vec2(tm * 0.014, tm * 0.021)).xy - 0.5) * nk * 1.4 + (texture2D(t, mB * q * 0.0052 - vec2(tm * 0.008, tm * 0.003)).xy - 0.5) * 0.9 + (texture2D(t, q * vec2(0.0009, 0.0013) + vec2(0.0, tm * 0.001)).xy - 0.5) * 0.9; vec3 n = normalize(vec3(a.x * st, 1.0, a.y * st)); float f = 0.04 + 0.62 * pow(1.0 - max(dot(V, normalize(mix(n, vec3(0.0, 1.0, 0.0), 0.3))), 0.0), 3.0); vec3 r = reflect(-V, n); r.y = abs(r.y); vec3 c = mix(deep * (1.0 + a.y * 1.2), mix(hor, sky, smoothstep(0.0, 0.45, r.y)), f); vec3 rn = normalize(reflect(-V, normalize(vec3(a.x * st * 2.2, 1.0, a.y * st * 2.2)))); float s = max(dot(rn, sun), 0.0); c += sc * (pow(s, 160.0) * 1.8 + pow(s, 14.0) * 0.22); float hz = smoothstep(0.35, 1.0, D / R0); gl_FragColor = vec4(mix(c, hor, hz) * k, 1.0); }" }));
    m.position.y = y; m.renderOrder = 7; G.add(m); K.seaU = U; return U;
  };

  /** an island for the scene seen from the air: beach, green slopes, rock, snow on the high ones; light is baked in */
  K.isle = function (rad, high, seed, sun, n) {
    const g = new T.PlaneGeometry(rad * 2, rad * 2, n, n); g.rotateX(-PI / 2); const p = g.attributes.position, c = new T.Color(), t = new T.Color(), sd = new T.Vector3(...sun).normalize(), nv = new T.Vector3();
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) / rad, z = p.getZ(i) / rad, d = Math.sqrt(x * x + z * z), a = K.fbm(x * 1.7 + seed, 3, z * 1.7 + seed, 4); p.setY(i, (clamp((0.98 - d) * 1.5 + (a - 0.5) * 1.5, -0.2, 1)) * (0.12 + 0.88 * K.ridge(x * 1.5 + seed * 2, 7, z * 1.5, 5) * clamp(1.25 - d * 1.2, 0, 1)) * high); }
    g.computeVertexNormals(); const N = g.attributes.normal, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const h = p.getY(i), q = h / high, st = N.getY(i), v = K.n3(p.getX(i) * 0.02, seed, p.getZ(i) * 0.02);
      if (h < 14) c.setHex(0xd8c49a); else { c.setHex(0x39592c).lerp(t.setHex(0x5f7438), v); c.lerp(t.setHex(0x7a6a5c), clamp((0.86 - st) * 5 + (q - 0.34) * 3, 0, 1)); if (high > 700) c.lerp(t.setHex(0xf6f4f8), clamp((q - 0.4 + v * 0.1) * 7, 0, 1) * clamp((st - 0.5) * 4, 0, 1)); }
      const l = Math.max(0, nv.fromBufferAttribute(N, i).dot(sd)); col[i * 3] = c.r * (0.5 + l * 1.15); col[i * 3 + 1] = c.g * (0.52 + l * 0.85); col[i * 3 + 2] = c.b * (0.68 + l * 0.6); }
    g.setAttribute("color", new T.BufferAttribute(col, 3)); return g;
  };

  /* ---------------- merging parked jets and props ---------------- */
  /** one mesh per material instead of dozens; the source geometry is left alone (it is shared with the game's jets) */
  K.weld = function (obj, shadow) {
    obj.updateMatrixWorld(true); const inv = obj.matrixWorld.clone(); inv.copy(obj.matrixWorld).invert(); const by = new Map(), hide = [];
    obj.traverseVisible((o) => { if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || Array.isArray(o.material) || o.material.type === "ShaderMaterial") return; if (!o.geometry.attributes.position || !o.geometry.attributes.normal) return; const mt = o.material; if (!by.has(mt)) by.set(mt, []); by.get(mt).push(o); hide.push(o); });
    const g = new T.Group(), m = new T.Matrix4(), nm = new T.Matrix3();
    for (const [mt, L] of by) { const p = [], n = [], u = [], c = [], ix = [], hasC = !!mt.vertexColors; for (const o of L) { m.multiplyMatrices(inv, o.matrixWorld); nm.getNormalMatrix(m); const a = o.geometry.attributes, i0 = p.length / 3, fl = m.determinant() < 0; for (let i = 0; i < a.position.count; i++) { VX.fromBufferAttribute(a.position, i).applyMatrix4(m); p.push(VX.x, VX.y, VX.z); VY.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); n.push(VY.x, VY.y, VY.z); u.push(a.uv ? a.uv.getX(i) : 0, a.uv ? a.uv.getY(i) : 0); if (hasC) c.push(a.color ? a.color.getX(i) : 1, a.color ? a.color.getY(i) : 1, a.color ? a.color.getZ(i) : 1); } const I = o.geometry.index, cnt = I ? I.count : a.position.count; for (let i = 0; i < cnt; i += 3) { const q = I ? [I.getX(i), I.getX(i + 1), I.getX(i + 2)] : [i, i + 1, i + 2]; ix.push(i0 + q[0], i0 + q[fl ? 2 : 1], i0 + q[fl ? 1 : 2]); } }
      const geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(p, 3)); geo.setAttribute("normal", new T.Float32BufferAttribute(n, 3)); geo.setAttribute("uv", new T.Float32BufferAttribute(u, 2)); if (hasC) geo.setAttribute("color", new T.Float32BufferAttribute(c, 3)); geo.setIndex(ix); const q = new T.Mesh(geo, mt); q.castShadow = !!shadow; q.receiveShadow = false; g.add(q); }
    for (const o of hide) o.visible = false; g.position.copy(obj.position); g.quaternion.copy(obj.quaternion); g.scale.copy(obj.scale); return g;
  };

  /* ---------------- rock and ground shapes ---------------- */
  const hsh = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
  const n3 = (K.n3 = (x, y, z) => { const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w); const L = (a, b, t) => a + (b - a) * t; return L(L(L(hsh(xi, yi, zi), hsh(xi + 1, yi, zi), u), L(hsh(xi, yi + 1, zi), hsh(xi + 1, yi + 1, zi), u), v), L(L(hsh(xi, yi, zi + 1), hsh(xi + 1, yi, zi + 1), u), L(hsh(xi, yi + 1, zi + 1), hsh(xi + 1, yi + 1, zi + 1), u), v), w); });
  K.fbm = (x, y, z, o) => { let s = 0, w = 0.5; for (let i = 0; i < (o || 4); i++) { s += w * n3(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 1.7; z = z * 2.03 + 3.3; w *= 0.5; } return s; };
  K.ridge = (x, y, z, o) => { let s = 0, w = 0.5; for (let i = 0; i < (o || 5); i++) { const q = 1 - Math.abs(n3(x, y, z) * 2 - 1); s += w * q * q; x = x * 2.07 + 5.1; y = y * 2.07 + 2.7; z = z * 2.07 + 8.3; w *= 0.5; } return s; };
  /** a grid of ground between angles a0..a1 and radii r0..r1 seen from the middle (0 = +z). h(x, z, u, v) height, col(x, y, z, slope, v) → [r, g, b] */
  K.land = function (B, r0, r1, a0, a1, nr, na, h, col, o) {
    o = o || {}; const p = [], c = [], ix = []; for (let j = 0; j <= nr; j++) { const v = j / nr, r = r0 + (r1 - r0) * Math.pow(v, o.pow || 1.5); for (let i = 0; i <= na; i++) { const u = i / na, a = a0 + (a1 - a0) * u, x = Math.sin(a) * r + (o.x || 0), z = Math.cos(a) * r + (o.z || 0); p.push(x, h(x, z, u, v), z); if (i < na && j < nr) { const q = j * (na + 1) + i; ix.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); } } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const na2 = g.attributes.normal; for (let i = 0; i < p.length / 3; i++) { const q = col(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], na2.getY(i), Math.floor(i / (na + 1)) / nr); c.push(q[0], q[1], q[2]); } g.setAttribute("color", new T.Float32BufferAttribute(c, 3)); if (o.facet) { const q = g.toNonIndexed(); q.computeVertexNormals(); g.dispose(); return B.geo(q, 0, 0, 0, { m: o.m || "rock", vc: true, t: o.t || 1 }); } return B.geo(g, 0, 0, 0, { m: o.m || "rock", vc: true, t: o.t || 1 });
  };
  /** a wall with a round hole: from the hole (radius r, centre height cy) out to the outline out(angle) → distance. Faces -z at z */
  K.portal = function (B, r, cy, z, out, nr, na, o) {
    const p = [], ix = []; for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) { const a = -PI * 0.75 + i / na * PI * 1.5, q = r + (Math.max(r, out(a)) - r) * j / nr; p.push(Math.sin(a) * q, Math.max(0, cy + Math.cos(a) * q), z); if (i < na && j < nr) { const k = j * (na + 1) + i; ix.push(k, k + 1, k + na + 1, k + 1, k + na + 2, k + na + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(p.map((_, i) => (i % 3 === 2 ? -1 : 0)), 3)); g.setIndex(ix); return B.geo(g, 0, 0, 0, o);
  };
  /** a boulder / rock tower: a ball pushed about by noise */
  K.rock = function (B, x, y, z, sx, sy, sz, c, seed, o) { o = o || {}; const g = new T.IcosahedronGeometry(1, o.d == null ? 3 : o.d), pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { VX.fromBufferAttribute(pa, i); const q = 1 + (K.ridge(VX.x * 1.3 + seed, VX.y * 1.3, VX.z * 1.3, 4) - 0.45) * (o.rough || 0.7); pa.setXYZ(i, VX.x * q * sx, VX.y * q * sy, VX.z * q * sz); } g.computeVertexNormals(); return B.geo(g, x, y, z, { m: o.m || "rock", c, r: o.r, t: o.t }); };

  /* ---------------- the jet's contact shadow ---------------- */
  let CT = null;
  K.contact = function (model, w, d, plane) {
    const R = RJ.renderer; if (!R) return; const n = 256;
    if (!CT) { CT = { a: rtex(n, n), b: rtex(n, n), s: new T.Scene(), cam: new T.OrthographicCamera(-1, 1, 1, -1, 1, 600) }; for (const q of [CT.a, CT.b]) q.texture.wrapS = q.texture.wrapT = T.ClampToEdgeWrapping;
      CT.s.overrideMaterial = CT.m = new T.ShaderMaterial({ side: T.DoubleSide, depthTest: false, depthWrite: false, transparent: true, blending: T.CustomBlending, blendEquation: T.MaxEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, uniforms: { hh: { value: 4 } }, vertexShader: "varying float vY; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }", fragmentShader: "varying float vY; uniform float hh; void main(){ float k = clamp(1.0 - vY / hh, 0.0, 1.0); gl_FragColor = vec4(0.0, 0.0, 0.0, 0.52 + 0.46 * k * k); }" }); CT.cam.position.set(0, 300, 0); CT.cam.up.set(0, 0, -1); CT.cam.lookAt(0, 0, 0); }
    const cam = CT.cam; cam.left = -w / 2; cam.right = w / 2; cam.top = d / 2; cam.bottom = -d / 2; cam.updateProjectionMatrix(); CT.m.uniforms.hh.value = Math.max(2.5, w * 0.16);
    const par = model.parent, hid = []; model.traverse((o) => { if (o.visible && ((o.isMesh && (o.material.transparent && (o.material.opacity < 0.5 || o.material.blending === T.AdditiveBlending) || o.material.type === "ShaderMaterial")) || o.isSprite || o.isPoints || o.isLine)) { o.visible = false; hid.push(o); } });
    const prev = R.getRenderTarget(), cc = new T.Color(), ca = R.getClearAlpha(), sa = R.shadowMap.autoUpdate; R.getClearColor(cc); R.shadowMap.autoUpdate = false; CT.s.add(model); R.setClearColor(0x000000, 0); R.setRenderTarget(CT.a); R.clear(); R.render(CT.s, cam); if (par) par.add(model); else CT.s.remove(model); for (const o of hid) o.visible = true;
    const FS = "precision highp float; varying vec2 vUv; uniform sampler2D t; uniform vec2 st; void main(){ float s = 0.0, w = 0.0; for (int i = -7; i <= 7; i++) { float f = float(i), k = exp(-f * f / 22.0); s += texture2D(t, vUv + st * f).a * k; w += k; } vec2 e = smoothstep(0.0, 0.08, vUv) * smoothstep(0.0, 0.08, 1.0 - vUv); gl_FragColor = vec4(0.0, 0.0, 0.0, s / w * e.x * e.y); }";
    for (const [src, dst, x, y] of [[CT.a, CT.b, 1, 0], [CT.b, CT.a, 0, 1]]) paint(dst, "blur", FS, { t: src.texture, st: new T.Vector2(x * 0.75 / n * Math.max(1, d / w), y * 0.75 / n) });
    R.setRenderTarget(prev); R.setClearColor(cc, ca); R.shadowMap.autoUpdate = sa; plane.material.map = CT.a.texture; plane.scale.set(w, d, 1);
  };

  /* ---------------- leaves: one mesh of leaf cards, light baked in ---------------- */
  /** list of [x, y, z, size, turn, tilt, r, g, b, hanging 0/1] */
  K.leaves = function (G, list, o) {
    o = o || {}; const n = H.lite() ? 256 : 512, c = document.createElement("canvas"); c.width = n; c.height = n; const g = c.getContext("2d"); g.scale(n / 256, n / 256); let sd = 5; const rn = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const leaf = (x, y, a, l, w, s) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = `rgb(${s},${s},${s})`; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.45, -w, l, 0); g.quadraticCurveTo(l * 0.45, w, 0, 0); g.fill(); g.strokeStyle = `rgba(255,255,255,0.35)`; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.9, 0); g.stroke(); g.restore(); };
    for (let i = 0; i < 260; i++) { const a = rn() * 6.28, r = Math.sqrt(rn()) * 48, q = i / 260; leaf(64 + Math.cos(a) * r, 64 + Math.sin(a) * r, a + (rn() - 0.5) * 1.4, 9 + rn() * 5, 2.6 + rn() * 2, 90 + q * 150 | 0); }                                   // left top: a clump
    for (let i = 0; i < 46; i++) { const y = 6 + i * 5.3, s = i % 2 ? 1 : -1; leaf(192 + Math.sin(i * 0.3) * 6, y, s > 0 ? 0.5 : PI - 0.5, 20 + rn() * 12, 5 + rn() * 4, 120 + rn() * 130 | 0); }                                                    // right: a hanging vine
    for (let k = 0; k < 7; k++) { const a = -PI / 2 + (k - 3) * 0.36; for (let i = 0; i < 15; i++) { const t = i / 14, x = 64 + Math.cos(a) * t * 56, y = 250 + Math.sin(a) * t * 108 + t * t * 26 * Math.abs(k - 3) * 0.4; for (const s of [-1, 1]) leaf(x, y, a + s * 1.0, 13 * (1 - t * 0.7), 2.6, 110 + t * 130 | 0); } } // left bottom: a fern
    const t = new T.CanvasTexture(c); t.anisotropy = 4; const p = [], uv = [], co = [], ix = [];
    for (const [x, y, z, s, ry, tl, cr, cg, cb, kind] of list) { const i0 = p.length / 3, w = kind === 1 ? s * 0.28 : s * 0.5, h = kind === 1 ? s : s * 0.5, ca = Math.cos(ry), sa = Math.sin(ry), ct = Math.cos(tl), st = Math.sin(tl); const y0 = kind ? (kind === 1 ? -2 * h : 0) : -h, y1 = kind ? (kind === 1 ? 0 : 2 * h) : h; for (const [a, b] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { const X = a * w, Y = b ? y1 : y0, Z = Y * st; p.push(x + X * ca + Z * sa, y + Y * ct, z - X * sa + Z * ca); const k = b ? 1.15 : 0.72; co.push(cr * k, cg * k, cb * k); }
      if (kind === 1) uv.push(0.52, 0, 0.98, 0, 0.98, 1, 0.52, 1); else if (kind === 2) uv.push(0, 0, 0.5, 0, 0.5, 0.49, 0, 0.49); else uv.push(0, 0.51, 0.5, 0.51, 0.5, 1, 0, 1); ix.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3); }
    const ge = new T.BufferGeometry(); ge.setAttribute("position", new T.Float32BufferAttribute(p, 3)); ge.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); ge.setAttribute("color", new T.Float32BufferAttribute(co, 3)); ge.setIndex(ix);
    const m = new T.MeshBasicMaterial({ map: t, vertexColors: true, alphaTest: 0.45, side: T.DoubleSide }); (K.mats = K.mats || []).push(m); const q = new T.Mesh(ge, m); q.matrixAutoUpdate = false; G.add(q); return q;
  };

  /* ---------------- cumulus: soft lit cloud cards in one draw call, streaming past ---------------- */
  const PUFF_FS = "precision highp float; varying vec2 vUv;" + NOISE + `
  uniform vec2 sd;
  float blob(vec2 p, float s){ float d = -1.0; for (int i = 0; i < 11; i++) { float f = float(i); float cx = (hh(vec2(f + 1.0, s)) - 0.5) * 1.3; vec2 c = vec2(cx, -0.42 + hh(vec2(s, f + 3.0)) * 0.85 * (1.0 - abs(cx) * 1.15)); float r = mix(0.18, 0.36, hh(vec2(f + 5.0, s + 2.0))); d = max(d, 1.0 - length(p - c) / r); } return d; }
  float dn(vec2 p, float s){ vec2 w = vec2(fbt(p * 3.0 + s * 7.0 + 20.0, 4096.0), fbt(p * 3.0 + s * 3.0 + 40.0, 4096.0)) - 0.5; float f = fbt(p * 7.0 + s * 11.0 + 50.0, 4096.0) - 0.5; vec2 e = smoothstep(vec2(1.0), vec2(0.8), abs(p)); return clamp(blob(p + w * 0.3, s) * 1.9 + f * 1.5, 0.0, 1.0) * smoothstep(-0.72, -0.4, p.y + w.y * 0.5) * e.x * e.y; }
  void main(){ vec2 c = floor(vUv * 2.0), p = fract(vUv * 2.0) * 2.0 - 1.0; float s = c.x + c.y * 2.0 + 1.0, d = dn(p, s); vec2 l = sd; float o = dn(p + l * 0.07, s) + dn(p + l * 0.17, s) * 0.9 + dn(p + l * 0.32, s) * 0.8; gl_FragColor = vec4(exp(-o * 0.95) * 1.1, 0.5 + 0.5 * p.y, d, smoothstep(0.02, 0.5, d)); }`;
  /** list of [x, y, z, size, kind 0..3]; o: {speed, near, far (z range), lit, shade, haze, hazeD, op} */
  K.puffs = function (G, list, o) {
    const s = H.lite() ? 512 : 1024, rt = rtex(s, s, true); paint(rt, "puff", PUFF_FS, { sd: new T.Vector2(-0.5, 0.86) }); FREE.push(rt); const n = list.length, P = new Float32Array(n * 12), co = [], sz = [], uv = [], order = list.map((_, i) => i), zz = list.map((q) => q[2]), ds = new Float32Array(n), ix = new Uint16Array(n * 6);
    list.forEach((q) => { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { co.push(a, b * 0.72); sz.push(q[3]); uv.push(((q[4] & 1) + (a + 1) / 2) / 2, ((q[4] >> 1) + (b + 1) / 2) / 2); } });
    const g = new T.BufferGeometry(); const pa = new T.BufferAttribute(P, 3), ia = new T.BufferAttribute(ix, 1); pa.usage = ia.usage = T.DynamicDrawUsage; g.setAttribute("position", pa); g.setAttribute("co", new T.Float32BufferAttribute(co, 2)); g.setAttribute("sz", new T.Float32BufferAttribute(sz, 1)); g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2)); g.setIndex(ia);
    const U = { t: { value: rt.texture }, lit: { value: v3(o.lit) }, shade: { value: v3(o.shade) }, haze: { value: v3(o.haze) }, hd: { value: o.hazeD }, sun: { value: new T.Vector3(...o.sun).normalize() }, op: { value: o.op || 1 } };
    const m = new T.Mesh(g, new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, vertexShader: "attribute vec2 co; attribute float sz; varying vec2 vUv; varying float vD, vS; uniform vec3 sun; void main(){ vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vec4 v = viewMatrix * w; vD = length(v.xyz); vS = max(dot(normalize(w.xyz - cameraPosition), sun), 0.0); v.xy += co * sz; gl_Position = projectionMatrix * v; }", fragmentShader: "precision highp float; varying vec2 vUv; varying float vD, vS; uniform sampler2D t; uniform vec3 lit, shade, haze; uniform float hd, op; void main(){ vec4 q = texture2D(t, vUv); float k = clamp(q.r, 0.0, 1.0); vec3 c = mix(shade, lit, k) * (0.86 + 0.2 * q.g) + lit * pow(vS, 6.0) * (1.0 - q.b) * 0.7; c = mix(c, haze, 1.0 - exp(-vD / hd)); float a = q.a * op * smoothstep(60.0, 260.0, vD); if (a < 0.01) discard; gl_FragColor = vec4(c, a); }" }));
    m.frustumCulled = false; m.renderOrder = 1; G.add(m); const range = o.far - o.near; const place = (dt) => { for (let i = 0; i < n; i++) { zz[i] += o.speed * dt; if (zz[i] > o.far) zz[i] -= range; for (let k = 0; k < 4; k++) { const j = (i * 4 + k) * 3; P[j] = list[i][0]; P[j + 1] = list[i][1]; P[j + 2] = zz[i]; } } pa.needsUpdate = true; }; place(0);
    m.onBeforeRender = (r, sc, cam) => { const e = cam.matrixWorld.elements; for (let i = 0; i < n; i++) ds[i] = (list[i][0] - e[12]) ** 2 + (list[i][1] - e[13]) ** 2 + (zz[i] - e[14]) ** 2; order.sort((a, b) => ds[b] - ds[a]); order.forEach((i, k) => { const a = i * 4, q = k * 6; ix[q] = a; ix[q + 1] = a + 1; ix[q + 2] = a + 2; ix[q + 3] = a; ix[q + 4] = a + 2; ix[q + 5] = a + 3; }); ia.needsUpdate = true; };
    ds.fill(1); order.forEach((i, k) => { const a = i * 4, q = k * 6; ix.set([a, a + 1, a + 2, a, a + 2, a + 3], q); }); return place;
  };

  /* ---------------- begin / end of one hangar (called by hangars.js) ---------------- */
  K.begin = function () { FREE = []; SURF = {}; K.mats = []; };
  K.end = function (cfg) {
    const free = FREE, mats = K.mats || []; FREE = []; SURF = {}; K.mats = []; cfg.free = () => { for (const r of free) r.dispose(); };
    let last = -1; cfg.bakeK = (k, fl) => { const v = Math.round((k + (fl || 0)) * 200) / 200; if (v === last) return; last = v; for (const m of mats) m.color.setScalar(m.userData.glow ? Math.min(1, 0.25 + v * 0.75) : v); };
  };
})(window.RJ);

/* Jet City — the facades of every real-map city (New York and the OpenStreetMap cores).
 * One material draws all walls and roofs from a few numbers per building, in three ranges that melt into each other:
 *   close   windows set back into the wall with real parallax, lintel and reveal shadows, mullions, blinds, rooms behind
 *           the glass (lit after dark), shops with displays and invented lettering, balconies, brick and stone
 *   middle  the same facade without the depth
 *   far     windows in ever larger clusters, piers and plant floors, so a tower never turns into a plain box
 * What a building is (its family) is decided per building in js/osmcity.js and js/nyc.js:
 *   0 glass · 1 pre-war masonry · 2 row house · 3 ribbon office · 4 art deco · 5 cast iron · 6 brick walk-up · 7 concrete grid
 *   8 near detail geometry · 9 plain colour · 10 beacon · 11 balcony tower · 12 finned glass · 13 arched sand facade · 14 painted
 *   timber with bays · 15 small mixed block with signs · 16 beaux-arts stone · 17 Chicago windows · 18 deep concrete frame ·
 *   19 tropical stucco · 20 braced glass · 21 bare party wall · 22 sheds of ribbed sheet with roller doors
 * Attributes: aF = (u, v, wall length, tier top) or for family 8 (way back into the wall xyz, finish); aB = (seed, code);
 * aC = colour, 1 - strength. code = family * 10000 + floor height * 100 (dm) + bay (dm). */
(function (RJ) {
  "use strict";
  const F = (RJ.facade = {});
  /** Floor height and bay width (m) per family. */
  F.FLOOR = [4.0, 3.1, 3.4, 3.9, 3.6, 4.6, 3.0, 4.4, 3, 3, 3, 3.0, 3.9, 3.6, 3.4, 3.2, 4.2, 3.9, 3.4, 3.2, 4.0, 3.2, 4.0];
  F.BAY = [1.5, 3.0, 2.2, 1.5, 2.6, 3.4, 2.4, 3.2, 3, 3, 3, 3.6, 1.5, 3.2, 2.6, 3.0, 3.4, 5.4, 3.0, 3.2, 1.6, 6.0, 6.5];
  F.U = { uNight: { value: 0 }, uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.3, 0.8, 0.5) }, uDay: { value: 1 }, uDetail: { value: new THREE.Vector2(330, 450) }, uFine: { value: 1 }, uSigns: { value: null }, uSignV: { value: 0 } };

  const VS_HEAD = [
    "attribute vec4 aF; attribute vec2 aB; attribute vec4 aC; varying vec4 vF; varying vec3 vWP; varying vec3 vWN;",
    "flat varying vec4 vP0; flat varying vec4 vP1; flat varying vec4 vH; flat varying vec4 vW; flat varying vec4 vG;",
    "uniform vec4 uBlast; varying float vBurn; uniform vec2 uDetail; varying vec2 vQ;",
    "float vh2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }",
    "float vh1(float x){ return vh2(vec2(x, x * 0.6180339 + 17.17)); }",
    "vec3 pal5(float t, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){ return t < 0.2 ? a : t < 0.4 ? b : t < 0.6 ? c : t < 0.8 ? d : e; }"
  ].join("\n");
  // everything that is the same over one wall is worked out once per corner and handed over unblended
  const VS_FAM = [
    "{ float seed = floor(aB.x + 0.5), code = floor(aB.y + 0.5), st = floor(code / 10000.0 + 0.00001), fh = mod(floor(code / 100.0 + 0.0001), 100.0) / 10.0, by = mod(code, 100.0) / 10.0;",
    "  float hs = vh1(seed), hs2 = vh1(seed + 17.3), hs3 = vh1(seed + 41.9), dp = 0.22, gH = 4.6; vec4 w = vec4(0.27, 0.73, 0.2, 0.82); vec3 wl = vec3(0.6), gl = vec3(0.13, 0.165, 0.2);",
    // vW.a: 0 plain · 1 brick · 2 stone blocks · 3 metal and glass · 4 timber boards · 5 concrete panels
    "  float tx = 0.0;",
    "  if (st < 0.5) { gl = pal5(hs, vec3(0.26, 0.38, 0.43), vec3(0.32, 0.38, 0.44), vec3(0.4, 0.34, 0.26), vec3(0.17, 0.19, 0.22), vec3(0.38, 0.47, 0.53)); wl = mix(vec3(0.2, 0.21, 0.23), vec3(0.62, 0.63, 0.64), hs2); w = vec4(0.03, 0.97, 0.13, 0.985); dp = 0.06; gH = 0.0; tx = 3.0; }",
    "  else if (st < 1.5) { wl = pal5(hs, vec3(0.62, 0.55, 0.45), vec3(0.5, 0.33, 0.25), vec3(0.43, 0.28, 0.22), vec3(0.58, 0.56, 0.52), vec3(0.7, 0.64, 0.55)); w = vec4(0.25, 0.75, 0.2, 0.82); dp = 0.26; tx = hs < 0.6 && hs > 0.2 ? 1.0 : 2.0; }",
    "  else if (st < 2.5) { wl = vec3(0.4, 0.2, 0.15); w = vec4(0.27, 0.73, 0.14, 0.84); dp = 0.2; gH = 0.0; tx = 1.0; }",
    "  else if (st < 3.5) { wl = pal5(hs, vec3(0.78, 0.77, 0.73), vec3(0.42, 0.43, 0.45), vec3(0.3, 0.26, 0.21), vec3(0.16, 0.16, 0.17), vec3(0.6, 0.62, 0.64)); gl = mix(vec3(0.13, 0.17, 0.2), vec3(0.22, 0.28, 0.31), hs2); w = vec4(0.02, 0.98, 0.36 + hs3 * 0.08, 0.95); dp = 0.3; tx = 5.0; }",
    "  else if (st < 4.5) { wl = pal5(hs, vec3(0.7, 0.65, 0.56), vec3(0.6, 0.52, 0.42), vec3(0.74, 0.7, 0.62), vec3(0.55, 0.45, 0.36), vec3(0.64, 0.6, 0.55)); w = vec4(0.26, 0.74, 0.1, 0.84); dp = 0.35; tx = 2.0; }",
    "  else if (st < 5.5) { wl = pal5(hs, vec3(0.84, 0.82, 0.76), vec3(0.7, 0.72, 0.68), vec3(0.6, 0.64, 0.58), vec3(0.78, 0.74, 0.64), vec3(0.52, 0.55, 0.58)); w = vec4(0.13, 0.87, 0.1, 0.9); dp = 0.45; tx = 0.0; }",
    "  else if (st < 6.5) { wl = pal5(hs, vec3(0.45, 0.24, 0.18), vec3(0.52, 0.32, 0.24), vec3(0.38, 0.22, 0.17), vec3(0.6, 0.5, 0.4), vec3(0.42, 0.33, 0.28)); w = vec4(0.28, 0.72, 0.22, 0.8); dp = 0.2; tx = 1.0; }",
    "  else if (st < 7.5) { wl = vec3(0.8, 0.79, 0.76) * (0.82 + 0.2 * hs); w = vec4(0.11, 0.89, 0.1, 0.9); dp = 0.55; gH = hs2 < 0.5 ? 0.0 : 5.2; tx = 5.0; }",
    "  else if (st > 10.5 && st < 11.5) { wl = pal5(hs, vec3(0.86, 0.84, 0.8), vec3(0.74, 0.7, 0.63), vec3(0.62, 0.64, 0.66), vec3(0.82, 0.76, 0.68), vec3(0.9, 0.9, 0.89)); w = vec4(0.06, 0.94, 0.1, 0.9); dp = 1.3; }",
    "  else if (st > 11.5 && st < 12.5) { gl = pal5(hs, vec3(0.33, 0.24, 0.15), vec3(0.17, 0.29, 0.41), vec3(0.18, 0.34, 0.32), vec3(0.12, 0.135, 0.15), vec3(0.4, 0.46, 0.51)); wl = pal5(hs2, vec3(0.5, 0.38, 0.24), vec3(0.72, 0.73, 0.75), vec3(0.2, 0.2, 0.21), vec3(0.6, 0.6, 0.6), vec3(0.35, 0.4, 0.46)); w = vec4(0.1, 0.9, 0.1, 0.99); dp = 0.35; gH = 6.4; tx = 3.0; }",
    "  else if (st > 12.5 && st < 13.5) { wl = pal5(hs, vec3(0.8, 0.69, 0.52), vec3(0.88, 0.8, 0.66), vec3(0.72, 0.58, 0.42), vec3(0.9, 0.87, 0.8), vec3(0.78, 0.72, 0.62)); w = vec4(0.24, 0.76, 0.16, 0.9); dp = 0.4; }",
    "  else if (st > 13.5 && st < 14.5) { wl = pal5(hs, vec3(0.8, 0.84, 0.82), vec3(0.86, 0.78, 0.62), vec3(0.62, 0.7, 0.76), vec3(0.84, 0.66, 0.6), vec3(0.72, 0.76, 0.64)); w = vec4(0.24, 0.76, 0.14, 0.86); dp = 0.16; gH = hs3 < 0.6 ? 0.0 : 4.2; tx = 4.0; }",
    "  else if (st > 14.5 && st < 15.5) { wl = pal5(hs, vec3(0.8, 0.79, 0.75), vec3(0.6, 0.55, 0.48), vec3(0.72, 0.74, 0.76), vec3(0.5, 0.42, 0.36), vec3(0.88, 0.87, 0.84)); w = vec4(0.1, 0.9, 0.24 + hs3 * 0.1, 0.88); dp = 0.18; gH = 3.6; tx = 5.0; }",
    "  else if (st > 15.5 && st < 16.5) { wl = pal5(hs, vec3(0.74, 0.7, 0.61), vec3(0.8, 0.77, 0.7), vec3(0.68, 0.64, 0.57), vec3(0.77, 0.71, 0.6), vec3(0.72, 0.71, 0.68)); w = vec4(0.27, 0.73, 0.12, 0.86); dp = 0.42; gH = 5.6; tx = 2.0; }",
    "  else if (st > 16.5 && st < 17.5) { wl = pal5(hs, vec3(0.74, 0.68, 0.56), vec3(0.5, 0.3, 0.22), vec3(0.8, 0.78, 0.72), vec3(0.58, 0.42, 0.32), vec3(0.66, 0.62, 0.54)); w = vec4(0.1, 0.9, 0.24, 0.86); dp = 0.34; gH = 5.2; tx = hs < 0.4 && hs > 0.2 ? 1.0 : 2.0; }",
    "  else if (st > 17.5 && st < 18.5) { wl = pal5(hs, vec3(0.55, 0.52, 0.47), vec3(0.48, 0.47, 0.45), vec3(0.62, 0.58, 0.51), vec3(0.42, 0.4, 0.37), vec3(0.58, 0.56, 0.53)); w = vec4(0.16, 0.84, 0.2, 0.84); dp = 0.9; tx = 5.0; }",
    "  else if (st > 18.5 && st < 19.5) { wl = pal5(hs, vec3(0.92, 0.84, 0.7), vec3(0.88, 0.7, 0.6), vec3(0.94, 0.92, 0.86), vec3(0.68, 0.8, 0.78), vec3(0.93, 0.8, 0.56)); w = vec4(0.2, 0.8, 0.22, 0.82); dp = 0.25; gH = hs2 < 0.45 ? 0.0 : 4.2; }",
    "  else if (st > 19.5 && st < 20.5) { gl = pal5(hs, vec3(0.23, 0.33, 0.4), vec3(0.32, 0.38, 0.43), vec3(0.15, 0.18, 0.2), vec3(0.22, 0.34, 0.36), vec3(0.38, 0.42, 0.47)); wl = mix(vec3(0.7, 0.72, 0.74), vec3(0.3, 0.31, 0.33), step(0.6, hs2)); w = vec4(0.03, 0.97, 0.08, 0.99); dp = 0.06; gH = 7.0; tx = 3.0; }",
    "  else if (st > 21.5) { dp = 0.1; gH = 0.0; }",
    "  else if (st > 20.5) { wl = pal5(hs, vec3(0.46, 0.27, 0.21), vec3(0.52, 0.35, 0.27), vec3(0.6, 0.55, 0.48), vec3(0.42, 0.3, 0.25), vec3(0.55, 0.5, 0.45)); w = vec4(0.42, 0.58, 0.3, 0.72); dp = 0.12; gH = 0.0; tx = 1.0; }",
    // a colour of its own (from the map, or the city's palette); plain surfaces take it whole
    "  if (st > 7.5 && st < 10.5 || st > 21.5) { wl = aC.rgb; gH = 0.0; } else if (tx < 2.5 || tx > 3.5) wl = mix(wl, aC.rgb, 1.0 - aC.a); else { wl = mix(wl, aC.rgb, (1.0 - aC.a) * 0.6); gl = mix(gl, gl * (0.6 + aC.rgb), 1.0 - aC.a); }",
    "  wl *= 0.9 + 0.2 * hs2; vP0 = vec4(st, max(fh, 2.0), max(by, 1.0), seed); vP1 = w; vH = vec4(hs, hs2, hs3, dp); vW = vec4(wl, tx); vG = vec4(gl, gH); vF = aF; float cn = mod(code, 10.0); vQ = vec2(cn > 0.5 && cn < 2.5 ? 1.0 : 0.0, cn > 1.5 ? 1.0 : 0.0); }"
  ].join("\n");

  const FS_HEAD = [
    "uniform float uNight; uniform float uTime; uniform float uWet; uniform vec3 uSun; uniform float uDay; uniform float uFine;",
    "varying vec4 vF; varying vec3 vWP; varying vec3 vWN; varying float vBurn; varying vec2 vQ; uniform sampler2D uSigns; uniform float uSignV;",
    "flat varying vec4 vP0; flat varying vec4 vP1; flat varying vec4 vH; flat varying vec4 vW; flat varying vec4 vG;",
    "float fh2(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }",
    "float fh1(float x){ return fh2(vec2(x, x * 0.6180339 + 17.17)); }",
    "float fvn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);",
    "  return mix(mix(fh2(i), fh2(i + vec2(1.0, 0.0)), f.x), mix(fh2(i + vec2(0.0, 1.0)), fh2(i + vec2(1.0, 1.0)), f.x), f.y); }",
    "float fbox(vec2 p, vec2 a, vec2 b, vec2 w){ vec2 s = smoothstep(a - w, a + w, p) * (1.0 - smoothstep(b - w, b + w, p)); return s.x * s.y; }",
    "vec3 fpal(float t, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e){ return t < 0.2 ? a : t < 0.4 ? b : t < 0.6 ? c : t < 0.8 ? d : e; }",
    "vec3 fCol; float fRough; float fMetal; vec3 fEmis; vec3 fNW; float fGlass;",
    "uniform samplerCube uProbe; uniform float uProbeK;",
    // the room behind a window: q = place on the glass (m), r = way of the eye (into the wall = z), box w x h x d. Returns colour, and light of the lamps in it
    "vec3 fRoom(vec2 q, vec3 r, vec3 b, float id, out float lamp){",
    "  vec3 inv = 1.0 / (r + vec3(1e-5)); vec3 t3 = (step(vec3(0.0), r) * b - vec3(q, 0.0)) * inv; float t = min(min(t3.x, t3.y), t3.z); vec3 h = vec3(q, 0.0) + r * t; float fall = 1.0 - 0.55 * h.z / b.z; lamp = 0.0;",
    "  vec3 paint = fpal(fract(id * 7.31), vec3(0.75, 0.7, 0.62), vec3(0.62, 0.66, 0.68), vec3(0.8, 0.78, 0.74), vec3(0.62, 0.5, 0.4), vec3(0.7, 0.72, 0.66));",
    "  if (t == t3.y) { if (r.y > 0.0) { lamp = step(abs(fract(h.x / 1.8) - 0.5), 0.16) * step(abs(fract(h.z / 1.5) - 0.5), 0.36); return vec3(0.82) * fall; } return vec3(0.3, 0.26, 0.22) * fall; }",
    "  float f = step(h.y, b.y * (0.25 + 0.4 * fh2(floor(vec2(h.x / 0.9 + h.z, id * 31.0))))) * 0.55;", // furniture against the walls
    "  return paint * (1.0 - f) * fall * (t == t3.z ? 1.0 : 0.8); }",
    // shop names (F.signs): 24 of them, each four times as wide as high. q = place on the sign 0..1, a, b = its change per pixel
    "float fSign(float id, vec2 q, vec2 a, vec2 b){ if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) return 0.0; vec2 k = vec2(0.25, -0.125); return textureGrad(uSigns, vec2(mod(id, 4.0) + q.x, floor(id / 4.0) + 1.0 - q.y) * vec2(0.25, 0.125), a * k, b * k).r; }",
    // the same on an upright sign, four times as high as wide: turned, or one character above the other
    "float fSignV(float id, vec2 q, vec2 a, vec2 b){ if (abs(q.x - 0.5) > 0.5 || abs(q.y - 0.5) > 0.5) return 0.0; if (id < uSignV) { float p = (1.0 - q.y) * 4.0, c = min(floor(p), 3.0); return fSign(id, vec2((c + q.x) * 0.25, 1.0 - (p - c)), a * vec2(0.25, 4.0), b * vec2(0.25, 4.0)); } return fSign(id, vec2(1.0 - q.y, q.x), vec2(-a.y, a.x), vec2(-b.y, b.x)); }",
    "float fCut = 0.0; void rjFacade(){",
    "  float style = vP0.x, seed = vP0.w, fhgt = vP0.y, bay = vP0.z, hs = vH.x, hs2 = vH.y, hs3 = vH.z, gH = vG.w, tex = vW.w;",
    "  fNW = vec3(0.0); fEmis = vec3(0.0); fGlass = 0.0; fMetal = 0.0; vec3 N = normalize(vWN), wall = vW.rgb;",
    // 8: near geometry: finish 0 matte · 1 metal · 2 glass · 3 lamp lit after dark · 4 sign · 5 leaves · 6 water
    "  if (style > 7.5 && style < 8.5) { float q = floor(vF.w + 0.5); fCol = wall; fRough = 0.86;",
    "    if (q > 6.5) { float tt = mod(uTime + mod(seed, 100.0) + step(100.0, seed) * 20.0, 40.0), on = q < 7.5 ? step(18.0, tt) : q < 8.5 ? step(15.0, tt) * step(tt, 18.0) : step(tt, 15.0); fCol = wall * 0.25; fEmis = wall * on * (1.6 + 2.5 * uNight); return; }",
    "    if (q == 1.0) { fRough = 0.42; fMetal = 0.7; } else if (q == 2.0) { fRough = 0.08; fMetal = 0.6; fGlass = 0.6; } else if (q == 3.0) fEmis = wall * uNight * 2.6; else if (q == 4.0) { float id4 = mod(seed, 32.0), as4 = floor(seed / 32.0) / 16.0, t4 = 0.0; if (as4 > 0.0) { vec2 e = vQ - 0.5, g = as4 < 0.8 ? vec2(1.0) : vec2(0.84 * min(1.0, 4.0 / as4), 0.84 * min(1.0, as4 / 4.0)); if (as4 < 0.8) g = vec2(0.86 * min(1.0, 0.25 / as4), 0.92 * min(1.0, as4 * 4.0)); vec2 a4 = dFdx(vQ) / g, b4 = dFdy(vQ) / g; t4 = as4 < 0.8 ? fSignV(id4, e / g + 0.5, a4, b4) : fSign(id4, e / g + 0.5, a4, b4); } vec3 ink = dot(wall, vec3(0.33)) > 0.55 ? wall * 0.12 : vec3(0.95, 0.93, 0.86); fCol = mix(wall, ink, t4); fEmis = fCol * (0.12 + uNight * 1.3); }",
    "    else if (q == 5.0) { float pl = fwidth(vWP.x) + fwidth(vWP.y) + fwidth(vWP.z), fk = 1.0 - smoothstep(0.12, 0.5, pl); vec3 aN = abs(N); vec2 a5 = aN.y > max(aN.x, aN.z) ? vWP.xz : aN.x > aN.z ? vWP.zy + 7.3 : vWP.xy + 3.1; float l = fvn(a5 * 1.7), l2 = mix(0.5, fvn(a5.yx * 5.3), fk), l3 = mix(0.5, fvn(a5 * 14.0), 1.0 - smoothstep(0.04, 0.16, pl)); float rim = 1.0 - abs(dot(normalize(vWP - cameraPosition), N)); float cl = l * 0.45 + l2 * 0.35 + l3 * 0.3; fCol *= (0.25 + 1.45 * smoothstep(0.22, 0.85, cl)) * (0.78 + 0.3 * N.y); fCol = mix(fCol, fCol * vec3(1.35, 1.2, 0.7), smoothstep(0.62, 0.8, cl) * 0.6); fCut = (rim * 1.25 + (0.5 - l3) * 1.1 + (0.5 - l2) * 0.9) * fk; fCol *= 1.0 - 0.45 * smoothstep(0.6, 1.0, fCut); fNW = (vec3(l2, l3, l) - 0.5) * 1.3 * fk; } else if (q == 6.0) { fRough = 0.06; float l = fvn(vWP.xz * 1.3 + uTime * 0.4); fNW = vec3(l - 0.5, 0.0, 0.5 - l) * 0.12; fEmis = wall * uNight * 0.7; }",
    "    else fCol *= 0.93 + 0.12 * fvn(vWP.xz * 1.7 + vWP.y * 1.3); if (fhgt > 8.5) fEmis += fCol * vec3(1.0, 0.76, 0.48) * uNight * 0.34 * (0.7 + 0.3 * N.y); return; }",
    "  if (style > 8.5 && style < 10.5) { float gn = fvn(vF.xy * 0.7) * 0.06; fCol = wall * (0.94 + gn); fRough = 0.82; if (uNight > 0.01 && style > 9.5) fEmis = vec3(1.0, 0.25, 0.15) * step(0.5, fract(uTime * 0.5 + seed * 0.137)) * uNight * 3.0; return; }",
    // ---------- roofs ----------
    "  if (N.y > 0.6) {",
    "    float pr = fwidth(vF.x) + fwidth(vF.y); float g = mix(fvn(vF.xy * 0.9), 0.5, smoothstep(0.4, 1.6, pr)) * 0.4 + mix(fvn(vF.xy * 0.13 + seed), 0.5, smoothstep(3.0, 11.0, pr)) * 0.6;",
    "    vec3 c = hs < 0.2 ? vec3(0.55, 0.55, 0.53) : hs < 0.3 ? vec3(0.42, 0.33, 0.27) : hs < 0.56 ? vec3(0.37, 0.35, 0.32) : hs < 0.64 ? vec3(0.34, 0.38, 0.36) : vec3(0.23, 0.23, 0.235);",
    "    c *= 0.72 + g * 0.5; vec2 rq = vF.xy / (hs < 0.2 ? 5.0 : 2.4); vec2 rj = abs(fract(rq) - 0.5); float seam = smoothstep(0.485 - pr * 0.2, 0.5, max(rj.x, hs2 < 0.5 ? 0.0 : rj.y)); c *= 1.0 - 0.16 * seam * (1.0 - smoothstep(0.3, 1.0, pr));",
    "    float pud = smoothstep(0.62, 0.72, fvn(vF.xy * 0.11 + seed * 1.7)) * (1.0 - smoothstep(2.0, 8.0, pr)); c *= 1.0 - 0.22 * pud; fCol = c; fRough = mix(0.92, 0.2, uWet * (0.4 + 0.6 * pud)); return; }",
    "  vec3 T = normalize(vec3(-N.z, 0.0, N.x));",
    "  vec2 dUx = dFdx(vF.xy), dUy = dFdy(vF.xy); float u = vF.x, v = vF.y, fw = max(vF.z, 1.0), top = vF.w, nb = max(1.0, floor(fw / bay + 0.5)), bw = fw / nb;",
    "  float cu = u / bw, bi = floor(cu), fx = fract(cu), cv = (v - gH) / fhgt, fl = floor(cv), fy = fract(cv);",
    "  float pu = fwidth(cu), pv = fwidth(cv), pm = max(pu, pv), pw = fwidth(u); vec2 aa = vec2(pu, pv) * 0.75 + 0.004;",
    "  float far = smoothstep(0.32, 0.8, pm); bool glassy = tex > 2.5 && tex < 3.5; bool close = pv < 0.09 && pu < 0.25 && uFine > 0.5;",
    "  float wx0 = vP1.x, wx1 = vP1.y, wy0 = vP1.z, wy1 = vP1.w, dep = vH.w; vec3 glass = vG.rgb;",
    "  float gRough = glassy ? 0.05 + hs3 * 0.07 : 0.08, gMetal = glassy ? 0.75 : style == 3.0 || style == 7.0 ? 0.72 : 0.6, wRough = glassy ? 0.36 : 0.86, wMetal = glassy ? 0.65 : 0.0;",
    "  float glassFrac = (wx1 - wx0) * (wy1 - wy0), lot = 0.0; bool shop = v < gH && gH > 0.0;",
    // a shed: a concrete foot, ribbed sheet, roller doors with a lamp above, a strip of windows under the eaves
    "  if (style > 21.5) { float rb = 1.0 - smoothstep(0.08, 0.3, pw), hi = min(top - 1.1, 7.4), foot = 1.0 - smoothstep(0.9 - pw, 0.9 + pw, v), dr = step(fh2(vec2(bi, seed)), 0.42) * step(6.0, top), dx = abs(fx - 0.5) * bw;",
    "    float rust = mix(fvn(vec2(u * 0.5, v * 0.12) + seed), 0.5, smoothstep(1.0, 5.0, pw)), door = dr * (1.0 - smoothstep(1.95 - pw, 1.95 + pw, dx)) * (1.0 - smoothstep(4.1 - pw, 4.1 + pw, v)), strip = smoothstep(hi - 1.1 - pw, hi - 1.1 + pw, v) * (1.0 - smoothstep(hi - pw, hi + pw, v)) * step(5.0, top) * mix(step(0.06, abs(fract(u / 1.6) - 0.5)), 0.85, smoothstep(0.1, 0.5, pw));",
    "    fCol = wall * (0.86 + 0.24 * rust) * (1.0 - 0.3 * rb * smoothstep(0.25, 0.5, abs(fract(u / 0.36) - 0.5))); fCol = mix(fCol, vec3(0.5, 0.49, 0.46) * (0.8 + 0.3 * rust), foot); vec3 dc = fpal(fh2(vec2(bi, seed + 3.0)), vec3(0.62, 0.63, 0.64), vec3(0.16, 0.26, 0.36), vec3(0.5, 0.2, 0.12), vec3(0.2, 0.32, 0.22), vec3(0.4, 0.41, 0.42));",
    "    fCol = mix(fCol, dc * (1.0 - 0.25 * rb * step(0.8, fract(v / 0.3))), door); fCol = mix(fCol, vec3(0.1, 0.13, 0.15), strip); fRough = mix(0.62, 0.15, strip); fMetal = 0.25 * (1.0 - foot);",
    "    fEmis = vec3(1.0, 0.86, 0.62) * uNight * (strip * step(fh1(floor(u / 6.4) + seed), 0.4) * 0.5 + dr * exp(-(dx * dx + (v - 4.6) * (v - 4.6)) * 0.35) * 0.35); return; }",
    // ---------- what each family does with its wall ----------
    "  if (style == 2.0 || style == 14.0) { lot = floor(bi / 3.0); float lh = fh1(lot * 3.71 + seed);",
    "    if (style == 2.0) { wall = fpal(lh, vec3(0.34, 0.22, 0.17), vec3(0.46, 0.21, 0.15), vec3(0.62, 0.55, 0.43), vec3(0.4, 0.17, 0.12), vec3(0.3, 0.2, 0.16)); if (fl < 0.5) { wy0 = 0.08; wy1 = 0.9; } }",
    "    else { wall = mix(wall, fpal(lh, vec3(0.88, 0.88, 0.84), vec3(0.55, 0.66, 0.72), vec3(0.86, 0.72, 0.5), vec3(0.72, 0.5, 0.46), vec3(0.66, 0.74, 0.6)), 0.75); } }",
    "  if ((style == 1.0 || style == 16.0) && v < gH + fhgt * 2.0) { wall = mix(wall, vec3(0.7, 0.67, 0.6), 0.6); tex = 2.0; }",
    "  if (style == 21.0 && fh2(vec2(bi, fl) + seed) < 0.72) { wx0 = 0.9; wx1 = 0.1; glassFrac = 0.02; }",
    "  bool ribs = style == 4.0 || style == 12.0;",
    "  float edge = min(u, fw - u); float pier = glassy || style == 3.0 ? 0.0 : 1.0 - smoothstep(0.55 - pw, 0.55 + pw, edge);",
    // stone, brick, boards, panels: fine grain close by, broad stains everywhere
    "  float grain = 0.5, big = pw < 5.0 ? mix(fvn(vec2(u, v) * vec2(0.3, 0.22) + seed), 0.5, smoothstep(1.5, 5.0, pw)) : 0.5; if (pw < 0.35 && uFine > 0.5) grain = mix(fvn(vec2(u, v) * vec2(2.2, 5.0)), 0.5, smoothstep(0.08, 0.35, pw));",
    "  if (!glassy) { wall *= 0.82 + grain * 0.12 + big * 0.24; float run = uFine > 0.5 && pw < 2.5 ? mix(fvn(vec2(u * 0.8, v * 0.04 + seed)), 0.5, smoothstep(0.4, 2.5, pw)) : 0.5; wall *= 1.0 - 0.16 * smoothstep(0.5, 0.9, run);",
    "    if (pw < 0.12) { float k = 1.0 - smoothstep(0.03, 0.12, pw);",
    "      if (tex == 1.0) { vec2 b = vec2(u / 0.22, v / 0.075); b.x += mod(floor(b.y), 2.0) * 0.5; vec2 e = abs(fract(b) - 0.5); float kf = 1.0 - smoothstep(0.006, 0.03, pw); wall *= mix(1.0, 0.86 + 0.28 * fh2(floor(b)), k); wall = mix(wall, vec3(0.6, 0.57, 0.52), max(smoothstep(0.44, 0.47, e.x), smoothstep(0.38, 0.43, e.y)) * 0.4 * kf); }",
    "      else if (tex == 2.0 || tex == 5.0) { vec2 b = tex == 2.0 ? vec2(u / 1.1, v / 0.52) : vec2(u / bw, (v - gH) / fhgt); if (tex == 2.0) b.x += mod(floor(b.y), 2.0) * 0.5; vec2 e = (0.5 - abs(fract(b) - 0.5)) * (tex == 2.0 ? vec2(1.1, 0.52) : vec2(bw, fhgt)); float j = 1.0 - smoothstep(0.012, 0.03 + pw, min(e.x, e.y)); wall *= (0.93 + 0.12 * fh2(floor(b) + seed)) * (1.0 - 0.22 * j * k); }",
    "      else if (tex == 4.0) { float e = fract(v / 0.18); wall *= 1.0 - 0.3 * smoothstep(0.82, 1.0, e) * k; } } }",
    // ---------- the wall opening ----------
    "  float win = 0.0, ao = 1.0; vec3 col, gl = glass, room = vec3(0.0); float wh = fh2(vec2(bi, fl) + seed * 0.013), lamp = 0.0, seen = 0.0; vec2 q = vec2(fx, fy);",
    "  float shopLit = 0.0; vec3 shopC = vec3(0.0);",
    "  vec3 E = normalize(vWP - cameraPosition), tv = vec3(dot(E, T), E.y, max(-dot(E, N), 0.04)), sv = vec3(dot(uSun, T), uSun.y, dot(uSun, N));",
    "  if (far > 0.999) { col = wall; if (shop) { shopLit = 0.7; shopC = vec3(1.0, 0.86, 0.66); win = 0.6; } } else if (shop) {", // (from afar only the clusters of windows below are seen)
    //                                                               // ---- ground floor
    "    float sb = max(1.0, floor(fw / 5.6 + 0.5)), sw = fw / sb, si = floor(u / sw), sx = fract(u / sw) * sw, sh = fh1(si * 5.3 + seed), sg = gH - 1.15; bool lobby = glassy || style == 7.0 || style == 18.0;",
    "    vec2 s0 = vec2(0.35, 0.45), s1 = vec2(sw - 0.35, lobby ? gH - 0.5 : sg - 0.1), p = vec2(sx, v), w2 = vec2(pw, fwidth(v)) + 0.01; float door = !lobby ? step(abs(sx - sw * (0.3 + 0.4 * fh1(sh * 91.0))), 0.62) : 0.0; s0.y = mix(s0.y, 0.05, door);",
    "    win = fbox(p, s0, s1, w2); col = wall * 0.86; vec3 frame = mix(wall * 0.5, vec3(0.12, 0.12, 0.13), step(0.4, fh1(sh * 7.0)));",
    "    gl = vec3(0.12, 0.14, 0.16); shopLit = step(fh1(sh * 13.7), 0.82); shopC = fpal(fh1(sh * 3.3), vec3(1.0, 0.82, 0.58), vec3(0.9, 0.94, 1.0), vec3(1.0, 0.74, 0.44), vec3(1.0, 0.88, 0.7), vec3(0.8, 0.9, 1.0));",
    "    if (close && win > 0.5) { vec2 g2 = p + tv.xy / tv.z * 0.35; if (all(greaterThan(g2, s0)) && all(lessThan(g2, s1))) { float mull = min(abs(fract((g2.x - s0.x) / ((s1.x - s0.x) / 3.0) + 0.5) - 0.5) * (s1.x - s0.x) / 3.0, abs(g2.y - 2.55)); room = fRoom(vec2(g2.x, g2.y), tv, vec3(sw, gH - 0.4, 5.5), sh, lamp);",
    "        float shelf = step(fract(g2.y / 0.5), 0.75) * step(0.35, fh2(floor(vec2(g2.x / 0.35, g2.y / 0.5)) + sh * 40.0)); room = mix(room, fpal(fh2(floor(vec2(g2.x / 0.35, g2.y / 0.5)) + sh), vec3(0.8, 0.25, 0.2), vec3(0.9, 0.8, 0.5), vec3(0.2, 0.45, 0.6), vec3(0.85, 0.85, 0.8), vec3(0.3, 0.55, 0.35)), lobby ? 0.0 : shelf * 0.55 * step(g2.y, 1.9)); seen = 1.0; if (mull < 0.05 || (door > 0.5 && abs(abs(g2.x - sw * (0.3 + 0.4 * fh1(sh * 91.0))) - 0.56) < 0.06)) { gl = frame; seen = 0.0; win = 0.0; col = frame; } }",
    "      else { win = 0.0; col = wall * 0.6; } }",
    "    if (!lobby) { float inS = step(sg, v) * step(v, gH - 0.18) * step(0.25, sx) * step(sx, sw - 0.25); vec3 signC = fpal(sh, vec3(0.5, 0.1, 0.08), vec3(0.08, 0.2, 0.36), vec3(0.1, 0.27, 0.16), vec3(0.72, 0.62, 0.42), vec3(0.13, 0.13, 0.14)); vec3 ink = sh > 0.6 && sh < 0.8 ? vec3(0.15, 0.1, 0.08) : vec3(0.95, 0.9, 0.78);",
    "      float tw = min(sw - 0.7, 3.1); vec2 g0 = vec2(tw, tw * 0.25), q0 = vec2(sx - sw * 0.5, v - (sg + gH - 0.18) * 0.5) / g0 + 0.5; float tx0 = pw < 0.2 ? fSign(mod(si * 7.0 + floor(seed) + floor(fw), 24.0), q0, dUx / g0, dUy / g0) : 0.3; tx0 = mix(tx0, 0.3, smoothstep(0.1, 0.2, pw)); vec3 sc = mix(signC, ink, tx0); col = mix(col, sc, inS); fEmis += sc * inS * uNight * (0.35 + 1.1 * tx0) * shopLit; }",

    "  } else {",                                                                  // ---- upper floors
    "    float ar = style == 13.0 || (style == 16.0 && fl < 1.5) || style == 5.0 ? 1.0 : 0.0;",
    "    vec2 cell = vec2(bw, fhgt), a = vec2(wx0, wy0), b = vec2(wx1, wy1); bool hole = fx > wx0 && fx < wx1 && fy > wy0 && fy < wy1 && edge > 0.55 * step(0.5, 1.0 - float(glassy));",
    "    win = fbox(vec2(fx, fy), a, b, aa) * (1.0 - pier);",
    "    if (ar > 0.5) { float r0 = (wx1 - wx0) * 0.5 * bw, yy = (fy - wy1) * fhgt + r0; if (yy > 0.0) { float dl = length(vec2((fx - 0.5) * bw, yy)) / r0; win *= 1.0 - smoothstep(1.0 - aa.x * 2.0, 1.0 + aa.x * 2.0, dl); if (dl > 1.0) hole = false; } }",
    "    col = wall;",
    "    if (close && hole) {",
    "      q = vec2(fx, fy) + tv.xy / tv.z * dep / cell; vec2 lo = step(a, q) * step(q, b);",
    "      if (lo.x * lo.y > 0.5) {",
    "        vec2 lq = q + sv.xy / max(sv.z, 0.05) * dep / cell; float shade = sv.z > 0.0 ? 1.0 - step(a.x, lq.x) * step(lq.x, b.x) * step(a.y, lq.y) * step(lq.y, b.y) : 1.0; ao = 1.0 - 0.42 * shade * uDay;",
    // frames and glazing bars
    "        vec2 m = (q - a) / (b - a), wm = (b - a) * cell; float fr = min(min(m.x, 1.0 - m.x) * wm.x, min(m.y, 1.0 - m.y) * wm.y); float bars = 9.0;",
    "        if (style == 1.0 || style == 6.0 || style == 2.0 || style == 14.0) bars = abs(m.y - 0.5) * wm.y; else if (style == 17.0) bars = min(abs(m.x - 0.22), abs(m.x - 0.78)) * wm.x; else if (style == 16.0 || style == 5.0 || style == 13.0) bars = min(abs(m.x - 0.5) * wm.x, abs(m.y - 0.68) * wm.y); else if (style == 11.0) bars = min(abs(m.x - 0.33), abs(m.x - 0.67)) * wm.x; else if (!glassy) bars = abs(m.x - 0.5) * wm.x;",
    "        float bar = glassy ? 0.0 : max(1.0 - step(0.055, fr), 1.0 - step(0.028, bars)); vec3 frC = hs3 < 0.45 ? vec3(0.82, 0.81, 0.77) : hs3 < 0.75 ? vec3(0.1, 0.1, 0.11) : vec3(0.3, 0.22, 0.15);",
    "        float bl = fh2(vec2(bi * 1.7, fl * 2.3) + seed), down = bl < 0.42 ? (bl < 0.1 ? 1.0 : bl * 1.6) : 0.0, side = !glassy && bl > 0.62 && bl < 0.86 ? 0.2 : 0.0; float shd = max(step(1.0 - down, m.y), step(m.x, side) + step(1.0 - side, m.x));",
    "        room = fRoom(vec2(fract((bi + q.x) / 2.0) * 2.0 * bw, q.y * fhgt), tv, vec3(bw * 2.0, fhgt, style == 0.0 || style == 3.0 ? 8.0 : 5.0), fh2(vec2(floor(bi / 2.0), fl) + seed), lamp); seen = 1.0;",
    "        vec3 blind = mix(vec3(0.6, 0.57, 0.5), vec3(0.72, 0.72, 0.7), fh1(bl * 99.0)) * (0.8 + 0.2 * sin(m.y * wm.y * 60.0) * (1.0 - smoothstep(0.004, 0.02, pw))); if (shd > 0.5) { room = blind; gl = mix(glass, blind, 0.45); seen = 0.7; lamp = 0.0; }",
    "        if (bar > 0.5) { win = 0.0; col = frC; seen = 0.0; }",
    "      } else { win = 0.0; ao = q.y > b.y ? 0.42 : q.y < a.y ? 0.95 : (q.x < a.x) == (sv.x < 0.0) ? 0.9 : 0.58; col = wall * 1.04; if (style == 11.0 && q.y < a.y) col = vec3(0.5, 0.48, 0.45); }",
    "      if (style == 11.0) { float ry = q.y < a.y ? 9.0 : 0.0; if (fy < a.y + 0.34) { vec3 rail = hs2 < 0.55 ? vec3(0.4, 0.5, 0.52) : wall * 0.8; float k = hs2 < 0.55 ? 0.5 : step(0.35, fract(fx * bw / 0.14)); col = mix(mix(col, gl, win), rail, k); win *= 1.0 - k; seen *= 1.0 - k; ao = mix(ao, 1.0, k); } }",
    "    } else if (!close) { if (!glassy) { if (wh < 0.28) gl = mix(glass, vec3(0.3, 0.27, 0.22), 0.45); else if (wh > 0.93) gl = mix(glass, vec3(0.42, 0.42, 0.4), 0.3); } ao = 1.0 - win * (1.0 - smoothstep(0.0, 0.3, wy1 - fy)) * 0.4 * (1.0 - far); if (style == 11.0) { float rl = step(fy, wy0 + 0.34) * win; gl = mix(gl, mix(wall * 0.8, vec3(0.4, 0.5, 0.52), step(hs2, 0.55)), rl * 0.6); } }",
    // trim: sills, lintels, spandrels, belt courses, fins, braces
    "    if (!glassy && far < 0.98) { vec3 stone = hs3 < 0.5 ? wall * 1.2 + 0.03 : vec3(0.7, 0.66, 0.58); float ls = 0.0;",
    "      if (style == 1.0 || style == 6.0 || style == 2.0 || style == 14.0 || style == 16.0 || style == 19.0) ls = fbox(vec2(fx, fy), vec2(wx0 - 0.05, wy1), vec2(wx1 + 0.05, wy1 + 0.075), aa) * (1.0 - ar) + fbox(vec2(fx, fy), vec2(wx0 - 0.04, wy0 - 0.05), vec2(wx1 + 0.04, wy0), aa); if (style == 14.0) ls += fbox(vec2(fx, fy), vec2(wx0 - 0.07, wy0), vec2(wx0, wy1), aa) + fbox(vec2(fx, fy), vec2(wx1, wy0), vec2(wx1 + 0.07, wy1), aa);",
    "      col = mix(col, style == 14.0 ? vec3(0.93, 0.92, 0.88) : stone, clamp(ls, 0.0, 1.0) * (1.0 - far) * (1.0 - win) * (hole ? 0.0 : 0.88)); fNW.y += (fy < wy0 ? 0.4 : -0.1) * ls * (1.0 - far);",
    "      if ((style == 1.0 || style == 16.0) && hs2 > 0.35 && mod(fl, 4.0 + floor(hs3 * 3.0)) < 0.5 && fy > 0.9) { col = mix(col, stone, 1.0 - far); }",
    "      if (style == 4.0 && fx > wx0 && fx < wx1 && (fy < wy0 || fy > wy1)) { float zig = step(0.5, fract((fx - 0.5) * 6.0 + abs(fract(fy * 6.0) - 0.5))); col = mix(col, mix(vec3(0.2, 0.17, 0.14), wall * 0.62, zig * (1.0 - smoothstep(0.03, 0.1, pu)) * 0.7), 0.85); }",
    "      if (style == 13.0) { vec2 z = abs(fract(vec2(u, v) / 0.42) - 0.5); float lat = step(0.36, max(z.x, z.y)) + step(z.x + z.y, 0.2); float pan = step(0.5, fh2(vec2(bi, 3.0) + seed)) * step(wy1, fy); col = mix(col, wall * (0.62 + 0.45 * lat), pan * (1.0 - smoothstep(0.03, 0.12, pw))); }",
    "      if ((style == 1.0 || style == 6.0 || style == 15.0) && wh > 0.55 && wh < 0.68) { float ac = fbox(vec2(fx, fy), vec2(0.4, wy0 + 0.01), vec2(0.6, wy0 + 0.15), aa); col = mix(col, vec3(0.62, 0.62, 0.6) * (0.75 + 0.25 * step(0.5, fract(fy * 30.0))), ac * (1.0 - far)); win *= 1.0 - ac; seen *= 1.0 - ac; }",
    "      if (style == 15.0 && bi < 0.5 && fl < 6.0 && hs2 > 0.3) { float vs = fbox(vec2(fx, v), vec2(0.06, gH + 0.4), vec2(0.4, min(top - 1.0, gH + 2.0 + hs * 14.0)), vec2(aa.x, 0.05)); vec3 sc = fpal(hs3, vec3(0.75, 0.12, 0.1), vec3(0.1, 0.3, 0.6), vec3(0.9, 0.75, 0.15), vec3(0.1, 0.45, 0.3), vec3(0.9, 0.9, 0.88)); float vw = bw * 0.29, v1 = (v - gH - 0.6) / (vw * 4.3), tx1 = pw < 0.16 && v1 > 0.0 ? fSignV(mod(floor(seed) + floor(v1) * 5.0, 24.0), vec2((fx - 0.085) * bw / vw, fract(v1) * 1.075), dUx / vec2(vw, vw * 4.0), dUy / vec2(vw, vw * 4.0)) : 0.3; tx1 = mix(tx1, 0.3, smoothstep(0.09, 0.16, pw)); sc = mix(sc, hs3 > 0.8 ? vec3(0.7, 0.1, 0.1) : vec3(0.97), tx1); col = mix(col, sc, vs); win *= 1.0 - vs; seen *= 1.0 - vs; fEmis += sc * vs * uNight * 1.3; } }",
    "    if (glassy) { float mu = 1.0 - smoothstep(0.03, 0.03 + aa.x * 1.6, min(fx, 1.0 - fx)); if (fy < wy0) { col = mix(glass * 0.8, wall, style == 0.0 && hs2 > 0.7 ? 0.7 : 0.25); }",
    "      if (style == 12.0) { float fin = 1.0 - smoothstep(0.1, 0.1 + aa.x, min(fx, 1.0 - fx)); col = mix(col, wall * (fx > 0.5 ? 1.05 : 0.75), fin); fNW += T * (fx > 0.5 ? -0.6 : 0.6) * fin * (1.0 - far); }",
    "      else if (hs3 > 0.5) win *= 1.0 - mu * 0.8;",
    "      if (style == 20.0) { float D = fhgt * 6.0, d = min(abs(fract((u + v) / D) - 0.5), abs(fract((u - v) / D) - 0.5)) * D, dg = 1.0 - smoothstep(0.5, 0.5 + pw * 1.4, d); col = mix(col, wall * 1.1, dg); win *= 1.0 - dg; seen *= 1.0 - dg; }",
    "      float pj = fh2(vec2(bi, fl) * 1.7 + seed); gRough += (pj - 0.5) * 0.04 * (1.0 - far); gl *= 0.88 + 0.24 * pj; fNW += (T * (pj - 0.5) * 0.045 + vec3(0.0, fh2(vec2(fl, bi)) - 0.5, 0.0) * 0.035) * (1.0 - far); }",
    "  }",
    "  float band = !glassy && v > top - 1.1 ? 1.0 : 0.0; win *= 1.0 - band; seen *= 1.0 - band; if (band > 0.5) { col = wall * (v > top - 0.3 ? 1.12 : 0.84); ao = 1.0; }",
    // plant floors: a dark louvred storey every dozen floors on the tall ones
    "  if (top > 70.0 && !shop && (glassy || style == 3.0 || style == 7.0 || style == 18.0)) { float mf = mod(fl + floor(hs * 9.0), 13.0 + floor(hs2 * 6.0)); if (mf < 0.5) { float lv = mix(step(0.5, fract(fy * 9.0)), 0.5, smoothstep(0.03, 0.12, pv)); col = wall * (0.36 + 0.24 * lv); win = 0.0; seen = 0.0; } }",
    "  vec3 body = mix(col, gl, win); float wk = win;",
    // ---------- far: windows gather into clusters of 2, 4, 8 … that always cover a pixel or two ----------
    "  float clus = 0.5;",
    "  if (far > 0.001) { float lv = max(0.0, log2(pm * 1.2)), l0 = floor(lv), lf = lv - l0, m0 = exp2(l0); bool ofc = glassy || style == 3.0; vec2 cs = vec2(cu * (ofc ? 0.16 : 0.8), cv), mx = ofc ? vec2(max(1.0, m0 * 0.16), m0) : vec2(m0), c0 = floor(cs / mx), c1 = floor(cs / (ofc ? vec2(max(1.0, m0 * 0.32), m0 * 2.0) : mx * 2.0)); clus = mix(fh2(c0 + seed * 0.31), fh2(c1 + seed * 0.31), lf);",
    "    float gf = glassFrac * (0.78 + 0.44 * clus); vec3 avg = mix(wall, glass, clamp(gf, 0.0, 0.95)); avg *= 0.84 + 0.32 * clus;",
    "    if (!glassy) { float pg = abs(fract(cu / 4.0) - 0.5) * 4.0, pp = pu / 2.0; float pr = smoothstep(1.62 - pp, 1.72 + pp, pg) * (1.0 - smoothstep(0.5, 1.6, pu)); avg = mix(avg, wall * 1.06, pr * 0.55); }",
    "    if (top > 70.0 && (glassy || style == 3.0 || style == 7.0 || style == 18.0)) { float mf = mod(cv + floor(hs * 9.0), 13.0 + floor(hs2 * 6.0)); avg *= 1.0 - 0.45 * smoothstep(1.0 + pv, 1.0, mf) * smoothstep(-0.01, pv * 0.5, mf) * (1.0 - smoothstep(1.0, 3.0, pv)); }",
    "    avg *= mix(1.0, 0.82, smoothstep(2.5, 0.0, top - v)); body = mix(body, avg, far); wk = mix(win, gf, far); }",
    "  fRough = mix(wRough, gRough, wk); fMetal = mix(wMetal, gMetal, wk); fGlass = wk * (glassy ? 1.0 : style == 3.0 || style == 7.0 ? 0.8 : 0.55);",
    "  body *= mix(0.6, 1.0, smoothstep(0.0, 18.0, v)) * mix(1.0, ao, 1.0 - far);",
    "  fCol = body; if (seen > 0.01) fEmis += room * seen * win * uDay * (shop ? 0.16 : glassy ? 0.05 : 0.09) * (0.5 + lamp * 1.6);",
    // soft bevels at the openings catch the sun
    "  if (!glassy && far < 0.9 && !shop) { float dl = (1.0 - smoothstep(0.0, 0.05, abs(fx - wx0))) - (1.0 - smoothstep(0.0, 0.05, abs(fx - wx1))), db = (1.0 - smoothstep(0.0, 0.06, abs(fy - wy0))) * 0.9 - (1.0 - smoothstep(0.0, 0.05, abs(fy - wy1))) * 0.5; fNW += (T * dl * 0.35 + vec3(0.0, db * 0.4, 0.0)) * (1.0 - far) * (1.0 - band) * (1.0 - pier); }",
    // ---------- night ----------
    "  if (uNight > 0.01) {",
    "    bool office = glassy || style == 3.0 || style == 7.0 || style == 18.0;",
    "    float occ = fh1(seed + 3.71), litP = office ? mix(0.07, 0.6, occ * occ) : mix(0.16, 0.52, occ); if (style == 21.0) litP = 0.3;",
    "    float rh = office ? fh2(vec2(fl, floor(bi / 6.0)) + seed * 0.07) : fh2(vec2(floor(bi / 2.0) * 3.1, fl) + seed * 0.17), lit = step(rh, litP), warm = fh2(vec2(bi * 1.3, fl * 0.7) + seed);",
    "    if (!office) { float slot = floor(uTime / 45.0 + wh * 9.0); lit = abs(lit - step(0.93, fh2(vec2(bi * 0.71 + slot, fl * 1.37) + seed * 0.11))); lit *= 0.35 + 0.65 * step(0.2, warm); }",
    "    if (office && fh2(vec2(fl * 0.37, seed)) > 0.95) lit = 1.0;",
    "    vec3 lc = office ? fpal(hs2, vec3(0.86, 0.92, 1.0), vec3(1.0, 0.95, 0.85), vec3(1.0, 0.88, 0.66), vec3(0.8, 0.9, 1.0), vec3(1.0, 0.92, 0.76)) * (0.85 + warm * 0.3) : (warm < 0.68 ? vec3(1.0, 0.66, 0.34) : warm < 0.88 ? vec3(1.0, 0.82, 0.56) : warm < 0.96 ? vec3(0.84, 0.88, 1.0) : vec3(0.4, 0.55, 1.0) * (0.75 + 0.5 * fh1(floor(uTime * 3.0) + bi))) * (0.65 + 0.5 * fh2(vec2(bi, fl) * 0.9 + seed));",
    "    vec3 inside = seen > 0.01 ? room * (1.25 + lamp * 2.2) * seen : vec3(0.62 + 0.5 * smoothstep(0.2, 0.95, fy));",
    "    if (shop) fEmis += shopC * shopLit * win * (seen > 0.01 ? room * (1.7 + lamp * 2.5) : vec3(1.15)) * uNight;",
    "    else { vec3 nearL = lc * lit * inside * win * (0.75 + warm * 0.5); float cl = mix(litP * 0.55, step(clus, litP * 0.85) * (0.45 + 0.9 * fract(clus * 37.0)), 0.75); vec3 farC = office ? lc : fract(clus * 17.0) < 0.8 ? vec3(1.0, 0.7, 0.4) : vec3(0.9, 0.93, 1.0); fEmis += mix(nearL, farC * cl * glassFrac * (0.62 + 1.7 * smoothstep(2000.0, 9000.0, length(vWP - cameraPosition))), far) * uNight; }",
    "    fEmis += wall * vec3(1.0, 0.7, 0.4) * (0.3 * exp(-v / 7.0) + 0.05 * exp(-v / 45.0)) * uNight * (1.0 - wk * 0.6);",  // the street's light on the walls
    "    if (top > 95.0 && hs3 > 0.62) { float ch = top > 200.0 ? 26.0 : 13.0; vec3 cc = fpal(fh1(seed + 9.1), vec3(1.0, 0.93, 0.8), vec3(0.45, 0.68, 1.0), vec3(1.0, 0.74, 0.4), vec3(1.0, 0.88, 0.7), vec3(0.8, 0.88, 1.0)); float up = smoothstep(top - ch, top - 1.0, v); fEmis += cc * up * up * (glassy ? 0.55 : 0.8) * uNight * step(top - ch, v); }",
    "  }",
    "}"
  ].join("\n");

  /* ---------------- building in small steps, so nothing freezes in flight ---------------- */
  /** Run a generator to its end now. */
  F.run = (g) => { let q; while (!(q = g.next()).done); return q.value; };
  /** Give a generator at most ms of this frame; true when it has finished. */
  F.slice = (g, ms) => { const t = performance.now(); do { if (g.next().done) return true; } while (performance.now() - t < ms); return false; };
  /** Meshes of a finished city go to the graphics card a few at a time, nearest first, each drawn once even if out of view. */
  const held = [], fresh = [];
  F.hold = (m) => { if (m.userData.held) return; m.userData.held = m.layers.mask; m.layers.mask = 0; held.push(m); };
  F.release = (cam, verts) => {
    for (const m of fresh) m.frustumCulled = true; fresh.length = 0; let left = verts || 60000; const c = cam.position;
    while (held.length && left > 0) { let b = 0, bd = 1e18; for (let i = 0; i < held.length; i++) { const p = held[i].position, d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2; if (d < bd) { bd = d; b = i; } } const m = held[b]; held[b] = held[held.length - 1]; held.pop(); m.layers.mask = m.userData.held; m.userData.held = 0; m.visible = true; if (m.frustumCulled) { m.frustumCulled = false; fresh.push(m); } left -= m.geometry.attributes.position.count * (m.isInstancedMesh ? 3 : 1) + 1500; }
    return held.length;
  };

  /** Shaders and pictures before the first sight: compiled for the buffer the world is really drawn into, beside the frames
   *  where the browser can do that (r170), so nothing freezes when a city comes into view. what: meshes or groups. */
  const warmed = new WeakMap();
  /** The sky's reflection is taken again whenever the sun has moved on (every half minute or so). three.js makes a small background shader
   *  for that each time, throws it away afterwards, and stops the game while the next one is built. A twin of it that stays in the sky
   *  scene, far too small to see, keeps that shader alive for good. */
  F.steadyEnv = function () {
    const E = RJ.world.envScene; if (!E || F.envTwin) return; const m = (F.envTwin = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ name: "PMREM.Background", side: THREE.BackSide, depthWrite: false, depthTest: false })));
    m.scale.setScalar(1e-5); m.position.set(0, 5, 0); m.frustumCulled = false; m.name = "env-twin"; E.add(m);
  };
  F.warm = async function (what) {
    const r = RJ.renderer, L = [], tex = new Set(), W = RJ.world; if (!r || !r.compileAsync || !RJ.camera || !W || !W.scene) return;
    for (const o of [].concat(what)) if (o) o.traverse((m) => { if (!(m.isMesh || m.isPoints || m.isLine || m.isSprite) || !m.material) return; const g = m.geometry, k = (m.isInstancedMesh ? 1 : 0) + (m.instanceColor ? 2 : 0) + (g && g.attributes.color ? 4 * g.attributes.color.itemSize : 0) + (m.isSkinnedMesh ? 32 : 0); let nu = false;
      for (const t of [].concat(m.material)) { let s = warmed.get(t); if (!s) { warmed.set(t, (s = new Set())); for (const q in t) if (t[q] && t[q].isTexture && t[q].image) tex.add(t[q]); } if (!s.has(k)) { s.add(k); nu = true; } } if (nu) L.push(m); });
    if (!L.length) return; const nap = () => new Promise((q) => setTimeout(q, 8));
    try { if (r.initTexture) for (const t of tex) { r.initTexture(t); await nap(); }
      const all = []; for (let i = 0; i < L.length; i += 4) { const g = new THREE.Group(), P = RJ.post, t = r.getRenderTarget(); g.children = L.slice(i, i + 4); if (P && P.enabled && P.ok && P.rtScene) r.setRenderTarget(P.rtScene); try { all.push(r.compileAsync(g, RJ.camera, W.scene)); } finally { r.setRenderTarget(t); } await nap(); }
      await Promise.race([Promise.all(all), new Promise((q) => setTimeout(q, 9000))]);
    } catch (e) { /* compiles on first sight instead */ }
  };
  /** A finished city joins the scene once its shaders are ready (at once behind a loading screen). */
  const queue = [];
  F.join = (grp, now) => { const add = () => { if (grp.parent) return;
      if (!now) grp.traverse((m) => { if (m.geometry && m.geometry.attributes.position && m.layers.mask && !m.userData.held) { queue.push([m, m.layers.mask]); m.layers.mask = 0; } }); // (its meshes then appear, and reach the graphics card, a few per frame)
      RJ.world.scene.add(grp); }; if (now) add(); else F.warm(grp).then(add, add); };
  F.pump = () => { let left = 40000; while (queue.length && left > 0) { const [m, k] = queue.shift(); if (!m.layers.mask) m.layers.mask = k; const g = m.geometry; if (g && m.visible) left -= (g.attributes.position ? g.attributes.position.count : 0) + (m.isInstancedMesh ? m.count * 6 : 0) + 4000; } };

  /** Many small fixed meshes of a group become one per material: one upload and one draw instead of dozens. */
  F.fuse = function (g) {
    const by = new Map(); for (const m of g.children) if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !m.children.length && !Array.isArray(m.material)) { const k = m.material.uuid + m.castShadow + m.receiveShadow + m.layers.mask + m.renderOrder + !!m.geometry.attributes.color; if (!by.has(k)) by.set(k, []); by.get(k).push(m); }
    for (const L of by.values()) { if (L.length < 2) continue; const G = L.map((m) => { m.updateMatrix(); const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); q.applyMatrix4(m.matrix); return q; }), o = new THREE.BufferGeometry();
      for (const [a, n] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 3]]) { if (!G.every((q) => q.attributes[a] && q.attributes[a].itemSize === n)) continue; let c = 0; for (const q of G) c += q.attributes[a].count; const A = new Float32Array(c * n); c = 0; for (const q of G) { A.set(q.attributes[a].array, c); c += q.attributes[a].array.length; } o.setAttribute(a, new THREE.BufferAttribute(A, n)); }
      o.computeBoundingSphere(); const m0 = L[0], m = new THREE.Mesh(o, m0.material); m.castShadow = m0.castShadow; m.receiveShadow = m0.receiveShadow; m.layers.mask = m0.layers.mask; m.renderOrder = m0.renderOrder; m.name = "fused"; for (const q of L) { g.remove(q); q.geometry.dispose(); } g.add(m); }
    return g;
  };

  /* ---------------- shop names and leaves, drawn once into one picture ---------------- */
  // all invented or plain words for what is sold; the first uSignV of a city are written one character above the other on upright signs
  const NAMES = {
    all: "BAKERY|BOOKS|FLOWERS|PHARMACY|COFFEE|SHOES|TAILOR|BARBER|Oak & Fern|Marlow's|Blue Plum|HARDWARE|OPTICIAN|The Corner",
    nyc: "DELI|PIZZA|DINER|BAGELS|RECORDS|LAUNDRY|JEWELRY|Tilly's|NEWS|HATS", sf: "SOURDOUGH|Fog & Bean|SURF SHOP|VINYL|TACOS|BICYCLES|CHOCOLATE|Bay Lantern|TEA|KITES",
    chicago: "DEEP DISH|HOT DOGS|JAZZ ROOM|PIANOS|POPCORN|DINER|HATS|Lakeside|STEAKS|CAMERAS", tampa: "CUBAN CAFE|SEAFOOD|ICE CREAM|DIVE SHOP|KEY LIME|Palm & Pier|BOATS|TACKLE|SURF SHOP|JUICE",
    dubai: "GOLD|PERFUMES|SPICES|CARPETS|DATES|مقهى|مخبز|صيدلية|ذهب|عطور|توابل|كتب",
    rio: "PADARIA|FARMÁCIA|LIVRARIA|SUCOS|Café do Sol|FLORES|SAPATOS|SORVETES|PRAIA|MERCADO|DISCOS|Boa Onda|ÓTICA|MÚSICA|RESTAURANTE|LANCHES|BIQUÍNIS|Casa Azul|QUEIJOS|FRUTAS|PIZZARIA|RELÓGIOS|TOALHAS|BAR",
    tokyo: "ラーメン|すし|喫茶|薬局|書店|花屋|居酒屋|うどん|時計|文房具|焼き鳥|カメラ|パン|お茶|靴店|みどり湯|KARAOKE|CAFE|GAMES|RECORDS|BAR|HOTEL|CURRY|BOOKS",
    hk: "茶餐廳|藥房|書局|餅店|海味|酒樓|金行|涼茶|麵家|鐘錶|花店|粥麵|裁縫|眼鏡|玩具|雜貨店|TEA HOUSE|DIM SUM|JADE|SILK|TAILOR|CAMERAS|HERBS|NOODLES"
  };
  const FONTS = ["700 {}px 'Arial Narrow', Arial, sans-serif", "700 {}px Georgia, 'Times New Roman', serif", "900 {}px 'Arial Black', Arial, sans-serif", "italic 700 {}px Georgia, serif", "700 {}px 'Trebuchet MS', Verdana, sans-serif"];
  let cv = null, g2 = null, tx = null, sid = null;
  /** Does this computer have letters for a script, or would it show empty boxes? */
  const has = (ch) => { const c = document.createElement("canvas"); c.width = c.height = 24; const g = c.getContext("2d", { willReadFrequently: true }), px = (t) => { g.clearRect(0, 0, 24, 24); g.font = "20px sans-serif"; g.fillText(t, 2, 20); return g.getImageData(0, 0, 24, 24).data.join(); }; return px(ch) !== px("\u{10FFFE}") && px(ch) !== px("\uFFFF"); };
  /** The shop names of a city; the leaves are drawn the first time. */
  F.signs = function (id) {
    const K = RJ.settings && RJ.settings.quality === "low" ? 0.5 : 1;
    if (!cv) {
      cv = document.createElement("canvas"); cv.width = 2048 * K; cv.height = 1024 * K; g2 = cv.getContext("2d"); g2.scale(K, K); g2.fillStyle = "#000"; g2.fillRect(0, 0, 2048, 1024); let s = 7; const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const leaf = (x, y, l, w, a, b) => { g2.save(); g2.translate(x, y); g2.rotate(a); g2.fillStyle = `rgb(255,${Math.round(255 * b)},0)`; g2.beginPath(); g2.moveTo(-l, 0); g2.quadraticCurveTo(0, -w, l, 0); g2.quadraticCurveTo(0, w, -l, 0); g2.fill(); g2.restore(); };
      for (let t = 0; t < 4; t++) { const cx = t * 256 + 128, cy = 896; for (let i = 0; i < 1500; i++) { const a = R() * 6.283, r = Math.pow(R(), 0.56) * 112 * (0.8 + 0.2 * Math.sin(a * (5 + t) + t) * Math.cos(a * 3 - t)), k = i / 1500; leaf(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 5 + R() * 2.6, 3.4 + R() * 1.6, a + (R() - 0.5) * 2.2, 0.2 + 0.45 * k + R() * 0.3 - r / 900); } }
      // a palm frond in two halves: from the crown to the middle, from the middle to the tip
      g2.save(); g2.beginPath(); g2.rect(1024, 768, 512, 256); g2.clip(); for (let i = 0; i < 74; i++) { const x = 1034 + i * 6.6, k = i / 74, l = (22 + 92 * Math.sin(Math.min(1, k * 1.5 + 0.12) * 1.57) * (1 - Math.pow(k, 5) * 0.85)) * (0.88 + R() * 0.2); for (const d of [-1, 1]) leaf(x + l * 0.34, 896 + d * l * 0.5, l * 0.62, 7.5, d * 0.95, 0.35 + R() * 0.45); } g2.fillStyle = "rgb(255,200,0)"; g2.fillRect(1024, 892, 500, 7); g2.restore();
      tx = new THREE.CanvasTexture(cv); tx.flipY = false; tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.anisotropy = 4; F.U.uSigns.value = tx;
    }
    if (!id && sid || id === sid && sid) return; sid = id || "nyc"; let L = (NAMES[sid] || NAMES.nyc).split("|"), V = 0;
    if (sid === "tokyo" || sid === "hk") { if (has(L[2][0])) V = 16; else L = L.slice(16); } if (sid === "dubai" && !has("م")) L = L.slice(0, 5); L = L.concat(NAMES.all.split("|")).slice(0, 24); while (L.length < 24) L.push(L[L.length - 9]);
    g2.fillStyle = "#000"; g2.fillRect(0, 0, 2048, 768); g2.fillStyle = "#fff"; g2.textBaseline = "middle"; g2.textAlign = "center";
    L.forEach((t, i) => { const x = (i & 3) * 512, y = (i >> 2) * 128; if (i < V) { g2.font = "700 112px sans-serif"; [...t].slice(0, 4).forEach((c, k) => g2.fillText(c, x + 64 + k * 128, y + 68)); return; } let z = 112; const f = FONTS[(i * 7 + 3) % 5]; do { z -= 4; g2.font = f.replace("{}", z); } while (z > 30 && g2.measureText(t).width > 480); g2.fillText(t, x + 256, y + 66); });
    F.U.uSignV.value = V; tx.needsUpdate = true;
  };

  // painted and handed to the graphics card while the menu is up, not on the way to the first city
  { let n = 0; const early = () => { if (cv || ++n > 60) return; const r = RJ.renderer; if (!r || !r.initTexture || !RJ.settings || !RJ.camera) { setTimeout(early, 1000); return; } try { F.signs(); r.initTexture(tx); } catch (e) { /* then with the first city */ } }; setTimeout(early, 2500); }
  /** Trees: twig pictures cut out along the leaves, lit softly as round crowns. A plain material: many leaves lie over each other on the screen. */
  F.leaves = function () {
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide, name: "leaves" }); m.extensions = { derivatives: true }; F.signs(); m.customProgramCacheKey = () => "rjLeaves5";
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uSigns: F.U.uSigns, uNight: F.U.uNight, uDay: F.U.uDay });
      sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 aF; attribute vec2 aB; attribute vec4 aC; varying vec3 vQ; varying vec3 vWP; varying vec3 vWN; varying vec3 vCo; flat varying vec2 vK;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = objectNormal; vCo = aC.rgb; { float cn = mod(floor(aB.y + 0.5), 10.0), cd = step(15.0, mod(floor(aB.y + 0.5), 100.0)); vQ = vec3(cn > 0.5 && cn < 2.5 ? 0.99 : 0.01, cn > 1.5 ? 0.99 : 0.01, 0.0); vK = vec2(cd, mod(floor(aB.x + 0.5), 8.0)); if (aF.w < 4.5) vK.x = 2.0; }");
      // (one shadow sample instead of the wide soft filter: between leaves nobody sees the difference, and leaves lie many deep)
      sh.fragmentShader = ("#undef SHADOWMAP_TYPE_PCF_SOFT\n#undef SHADOWMAP_TYPE_PCF\n" + sh.fragmentShader).replace("#include <common>", "#include <common>\nuniform sampler2D uSigns; uniform float uNight; uniform float uDay; varying vec3 vQ; varying vec3 vWP; varying vec3 vWN; varying vec3 vCo; flat varying vec2 vK; float lh(vec2 p){ return fract(sin(dot(mod(p, 613.0), vec2(41.7, 289.3))) * 23758.5); }")
        .replace("#include <color_fragment>", ["#include <color_fragment>", "{ vec3 c = vCo; float up = 0.86 + 0.3 * vWN.y;",
          "if (vK.x > 0.5 && vK.x < 1.5) { vec4 lf = texture2D(uSigns, vec2((vK.y + vQ.x) * 0.125, 1.0 - 0.25 * vQ.y)); vec3 wx = dFdx(vWP), wy = dFdy(vWP), cn = cross(wx, wy), ve = cameraPosition - vWP; float pl = dot(abs(wx) + abs(wy), vec3(1.0)), ed = dot(cn, ve);", // ed: how flat the card is seen (round trees' cards on edge smear into streaks: they thin out)
          "ed = ed * ed / (dot(cn, cn) * dot(ve, ve) + 1e-12); if (lf.r < 0.5 - 0.24 * clamp(pl * 2.2 - 0.1, 0.0, 1.0) + (vK.y < 3.5 ? 0.6 * clamp(1.0 - ed * 7.0, 0.0, 1.0) : 0.0)) discard; c *= (0.35 + 1.25 * lf.g) * up; c = mix(c, c * vec3(1.4, 1.22, 0.7), smoothstep(0.62, 0.95, lf.g) * 0.5); }",
          "else if (vK.x < 0.5) { vec3 q = floor(vWP * 1.6); c *= (0.72 + 0.5 * mix(0.5, lh(q.xz + q.y * 7.0), 1.0 - smoothstep(0.4, 1.4, length(fwidth(vWP)) * 1.6))) * up; }",
          "diffuseColor.rgb = c * 1.25; }"].join("\n"))
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (vec3(1.0, 0.76, 0.48) * uNight * 0.3 * (0.75 - 0.25 * vWN.y) + vec3(0.42, 0.5, 0.62) * uDay * (0.62 + 0.38 * vWN.y));")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(vWN, 0.0)).xyz);").replace(/\( gl_FrontFacing \)/g, "( true )");
      if (RJ.world.addCloudShadows) RJ.world.addCloudShadows(sh, "vWP");
    };
    return m;
  };
  F.material = function (extra) {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.0, envMapIntensity: 1.0, name: "facade" });
    m.extensions = { derivatives: true };
    m.userData.u = Object.assign({}, F.U, { uWet: RJ.cityKit ? RJ.cityKit.WET : { value: 0 }, uProbe: { value: null }, uProbeK: { value: 0 }, uBlast: RJ.blastU || (RJ.blastU = { value: new THREE.Vector4(0, 0, 0, 0) }) }, extra || {});
    m.customProgramCacheKey = () => "rjFacade7";
    F.signs();
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, m.userData.u);
      sh.vertexShader = sh.vertexShader
        .replace("#include <common>", "#include <common>\n" + VS_HEAD)
        // near detail slides out of the wall (or up out of the roof) as you come close, so nothing pops up
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nif (aB.y > 79999.0 && aB.y < 89999.0) { vec3 dw = (modelMatrix * vec4(transformed, 1.0)).xyz; transformed += aF.xyz * smoothstep(uDetail.x, uDetail.y, distance(dw, cameraPosition)); }\n" +
          // atomic blast (nuke.js): blocks inside the passing shock front collapse to rubble and burn
          "vBurn = 0.0; if (uBlast.w > 0.0) { vec3 bw = (modelMatrix * vec4(transformed, 1.0)).xyz; float bd = distance(bw.xz, uBlast.xy); vBurn = step(bd, uBlast.z) * (1.0 - smoothstep(uBlast.w * 0.55, uBlast.w, bd)); float hh = fract(sin(dot(floor(bw.xz / 9.0), vec2(12.99, 78.23))) * 43758.5); transformed.y = mix(transformed.y, 4.0 + max(transformed.y - 4.0, 0.0) * (0.04 + 0.22 * hh), vBurn * step(4.5, transformed.y)); }")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);\n" + VS_FAM);
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\n" + FS_HEAD)
        .replace("#include <color_fragment>", "#include <color_fragment>\nrjFacade(); diffuseColor.rgb = mix(fCol, vec3(0.05, 0.045, 0.04), vBurn * 0.9);")
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = clamp(fRough * (1.0 - 0.45 * uWet), 0.04, 1.0); diffuseColor.rgb *= 1.0 - 0.18 * uWet * (1.0 - fGlass);")
        .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = fMetal;")
        .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + "normal = normalize(normal + (viewMatrix * vec4(fNW, 0.0)).xyz);")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += fEmis * (1.0 - vBurn) + vec3(1.0, 0.32, 0.08) * vBurn * 2.5 * step(0.9, fract(sin(dot(floor(vWP.xz / 5.0) + floor(vWP.y / 7.0), vec2(12.9, 78.2))) * 43758.5));")
        // glass mirrors the real surroundings from the city probe (Fresnel-weighted, darker at normal incidence)
        .replace(RJ.OUT_CHUNK, [
          "if (uProbeK > 0.5 && fGlass > 0.01) {",
          "  vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); vec3 Vw = normalize(vWP - cameraPosition);",
          "  vec3 Rw = reflect(Vw, Nw); float Fr = 0.12 + 0.88 * pow(1.0 - max(dot(-Vw, Nw), 0.0), 5.0);",
          "  vec3 pr = textureCube(uProbe, Rw).rgb;",
          "  outgoingLight = mix(outgoingLight, pr * 0.9, clamp(fGlass * (0.25 + Fr * 0.7), 0.0, 0.85) * (1.0 - fRough));",
          "}",
          // Medium has no probe: glass mirrors a plain sky over a ragged line of rooftops, worked out from the direction alone
          "#if NUM_HEMI_LIGHTS > 0",
          "else if (uFine > 0.5 && fGlass > 0.3) {",
          "  vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz), Vw = normalize(vWP - cameraPosition), Rw = reflect(Vw, Nw); float Fr = pow(1.0 - max(dot(-Vw, Nw), 0.0), 5.0);",
          "  float az = atan(Rw.z, Rw.x) * 14.0 + floor(vWP.y / 60.0) * 0.7, hz = fract(sin(floor(az) * 43.7) * 917.3), line = 0.02 + 0.20 * hz * hz; float up = smoothstep(line, line + 0.015 + fwidth(Rw.y), Rw.y);",
          "  vec3 sk = hemisphereLights[0].skyColor * mix(vec3(2.35, 2.25, 2.1), vec3(1.15, 1.45, 1.8), smoothstep(0.0, 0.7, Rw.y)); vec3 rf = mix(sk * (0.42 + 0.26 * hz) * (1.0 + 0.35 * smoothstep(-0.15, 0.0, Rw.y)), sk, up);",
          "  outgoingLight = mix(outgoingLight, rf, clamp(fGlass * (0.42 + 0.5 * Fr), 0.0, 0.85) * (1.0 - fRough)); }",
          "#endif",
          RJ.OUT_CHUNK].join("\n"));
      if (RJ.world.addCloudShadows) RJ.world.addCloudShadows(sh, "vWP");
    };
    return m;
  };
  /** Once a frame: the sun for the shadows in the openings, how much depth is drawn on this preset. */
  let lastT = -1;
  /** Loose stones and grass tufts around the camera (js/nearfield.js) are hidden one by one in a town, but the whole set is still
   *  sent to the graphics card: 540,000 triangles of nothing. When not one of a set stands, the set itself is switched off. */
  let bare = null;
  F.bare = function () {
    if (!bare) { bare = []; for (const o of RJ.world.scene.children) if (o.isInstancedMesh && !o.frustumCulled && o.count > 5000 && !o.name && (o.geometry.type === "IcosahedronGeometry" || o.geometry.attributes.aSl)) bare.push({ o, off: false, v: -1 }); if (!bare.length) { bare = null; return; } }
    for (const b of bare) { if (b.v !== b.o.instanceMatrix.version) { b.v = b.o.instanceMatrix.version; const A = b.o.instanceMatrix.array; b.off = true; for (let i = 0; i < A.length; i += 16) if (A[i] !== 0 || A[i + 1] !== 0 || A[i + 2] !== 0) { b.off = false; break; } } if (b.off) b.o.visible = false; }
  };
  F.update = function (dt) { F.pump();
    const W = RJ.world, now = performance.now(); if (now - lastT < 2) return; lastT = now; const el = W.sunElev == null ? 30 : W.sunElev;
    if (W.sunDir) F.U.uSun.value.copy(W.sunDir); const night = RJ.clamp(1 - RJ.smooth(-4, 6, el), 0, 1), dusk = RJ.clamp(1 - RJ.smooth(2, 14, el), 0, 1) * 0.35;
    F.U.uNight.value = Math.max(night, dusk * 0.6); F.U.uDay.value = RJ.smooth(-3, 12, el); F.U.uTime.value = (F.U.uTime.value + dt) % 7200; const md = RJ.settings.quality === "medium"; F.U.uDetail.value.set(md ? 225 : 330, md ? 320 : 450); F.U.uFine.value = RJ.settings.quality === "low" ? 0 : 1; F.bare();
  };
})(window.RJ);

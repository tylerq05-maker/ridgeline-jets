/* Jet City — Goalhaven, the soccer world: plan of the place, its colours and the tools it is built with.
 * A stadium with open ends that a jet can fly through while a match is being played in it (js/goal-stadium.js, js/goal-match.js), with
 * fan village, training pitches, colossal statues and a hotel shaped like a goal around it (js/goal-park.js).
 * The city, its two teams (Embers and Tide), their emblems, the trophy and the statues are designs of our own; none of it is a real club.
 * Local frame: the pitch lies along z, goals at the two ends; +z looks to where the jets take off. One metre of soccer is K metres here. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit, W = RJ.wild, EK = RJ.estate, CC = RJ.canyon; if (!LK || !W || !EK || !CC) return;
  const X = LK.fx, L = LK.L, { O, mix, hsh } = W, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  const GK = (RJ.goal = {}), K = (GK.K = 2.8), SITE = (GK.SITE = { x: -2050, z: -4620, y: 264, rot: -0.381 });
  const EMB = (GK.EMB = [1.15, 0.3, 0.05]), TID = (GK.TID = [0.04, 0.34, 0.95]), GOLD = (GK.GOLD = [1.1, 0.74, 0.28]); GK.WHITE = [1.12, 1.12, 1.1]; GK.INK = [0.1, 0.12, 0.17];
  GK.HX = 34 * K; GK.HZ = 52.5 * K; // half the pitch: across (x) and along (z)

  /* ======================= the plan of the bowl ======================= */
  const A0 = 108, B0 = 161, EX = 2 / 3.4;
  /** A point of the bowl: t = angle (0 at +z, growing towards +x), d = metres out from the edge of the grass. */
  const at = (GK.at = (t, d) => { const c = cos(t), s = sin(t); return [Math.sign(s) * Math.pow(abs(s), EX) * (A0 + d), Math.sign(c) * Math.pow(abs(c), EX) * (B0 + d)]; });
  /** Angles that cut the bowl into n parts of equal length, as a function of 0 … 1. */
  GK.even = (function () { const N = 1440, S = [0]; let p = at(0, 60); for (let i = 1; i <= N; i++) { const q = at((i / N) * TAU, 60); S.push(S[i - 1] + Math.hypot(q[0] - p[0], q[1] - p[1])); p = q; } GK.LEN = S[N]; return (u) => { const w = u * S[N]; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= w) a = m; else b = m; } return ((a + (w - S[a]) / (S[b] - S[a] || 1)) / N) * TAU; }; })();
  /** Is this part of the bowl one of the two gates the jets fly through? */
  GK.GATE = 0.05; GK.gate = (u) => { const v = (((u * 2) % 1) + 1) % 1; return Math.min(v, 1 - v) < GK.GATE * 2 - 1e-6; };
  // stands: from (d, y) to (d, y), rows
  GK.TIERS = [{ d0: 1, y0: 3.2, d1: 45, y1: 22, n: 24 }, { d0: 40, y0: 33, d1: 82, y1: 62, n: 22, gate: true }, { d0: 76, y0: 73, d1: 122, y1: 115, n: 25, gate: true }];

  /* ======================= materials ======================= */
  /** What the whole place shares: x: how loud the crowd is, y: cards held up 0 … 1, z: place of the wave 0 … 1 (or −9), w: which side is happier −1 … 1; gkG: colour and strength of the light show; gkS: the picture on the screens. */
  const U = (GK.U = { gkC: { value: new THREE.Vector4(0.35, 0, -9, 0) }, gkG: { value: new THREE.Vector4(1, 0.8, 0.4, 0) }, gkS: { value: null }, gkT: { value: null } });
  const solidFlat = (n, o) => RJ.vfx.flatMaterial(Object.assign({ name: "goal" + n, transparent: false, depthWrite: true, side: THREE.DoubleSide, blending: THREE.NormalBlending }, o)), mats = {};
  const one = (k, f) => () => mats[k] || (mats[k] = f());

  /** The spectators. Each row of a stand is one long strip; the people on it are drawn by the graphics card, everybody with a shirt, a skin
   *  and a temper of their own. They sit out quiet spells, sing with their arms up, jump, hold scarves and send waves round the bowl.
   *  aF: place along the row in people, row, way round the bowl 0 … 1, side −1 (Tide) … 1 (Embers); aG: place on the card picture, height 0 … 1 on the strip, 1 when the surface is a whole slope */
  const EMTI = { head: "", em: "mix(vec3(0.86, 0.13, 0.015), vec3(0.98, 0.42, 0.03), step(0.55, h2))", ti: "mix(vec3(0.012, 0.13, 0.55), vec3(0.03, 0.42, 0.72), step(0.55, h2))", mean: "(vF.w > 0.0 ? vec3(0.62, 0.17, 0.04) : vec3(0.05, 0.2, 0.46))" };
  /** The same people for another place: key: own name, S: its state (gkC, gkT …), C: colours as code, see EMTI. */
  GK.fansOf = (key, S, C) => LK.patch(solidFlat("Fans"), { key, cloud: false, uniforms: Object.assign({}, X.T, S), vsHead: "attribute vec4 aF; attribute vec4 aG; varying vec4 vF; varying vec4 vG;\n", vsBody: "vF = aF; vG = aG;\n",
    fsHead: C.head + "varying vec4 vF; varying vec4 vG; uniform vec4 gkC; uniform sampler2D gkT;\nfloat gkh(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }\nfloat gkb(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) - r; }\n" + X.LIT,
    fsMap: "float wF = max(fwidth(vF.x), 0.0005), row = floor(vF.y + 0.001), v = vG.w > 0.5 ? fract(vF.y) * 0.62 : vG.z; float cx = vF.x + mod(row, 2.0) * 0.5; vec2 id = vec2(floor(cx), row); float h = gkh(id), h2 = gkh(id + 41.7), h3 = gkh(id + 97.3), far = smoothstep(0.3, 0.85, wF);\n" +
      "float dw = abs(fract(vF.z - gkC.z + 0.5) - 0.5), wave = gkC.z < -1.0 ? 0.0 : smoothstep(0.045, 0.0, dw); float mine = vF.w * gkC.w; float hot = clamp(gkC.x * (0.72 + 0.6 * mine) + wave, 0.0, 1.0); float up = step(h2 * 0.92 + 0.06, hot), beat = vTime * (6.2 + h3 * 1.3) + h * 1.7; float jump = up * abs(sin(beat)) * 0.17 * step(0.45, hot);\n" +
      "vec2 p = vec2((fract(cx) - 0.5) * 1.12 + sin(vTime * 1.7 + h * 40.0) * 0.03, v * 2.6 - jump - (1.0 - up) * 0.18 * step(0.35, h3)); float sz = 0.94 + h3 * 0.12; p /= sz; float px2 = max(fwidth(p.x), 0.002) * 0.8;\n" +
      "float body = gkb(p - vec2(0.0, 0.72), vec2(0.25, 0.68), 0.16), head = length((p - vec2(0.0, 1.62)) * vec2(1.0, 0.86)) - 0.135; float sw = sin(beat * 0.5 + h * 6.0) * 0.12; vec2 q = vec2(abs(p.x), p.y); vec2 a0 = vec2(0.22, 1.28), a1 = vec2(0.36 + sw * sign(p.x), 1.98) - a0; float t = clamp(dot(q - a0, a1) / dot(a1, a1), 0.0, 1.0); float arm = up > 0.5 ? length(q - a0 - a1 * t) - 0.06 : 9.0; float scarf = up > 0.5 && h > 0.84 ? gkb(p - vec2(0.0, 2.04 + sw * 0.4), vec2(0.5, 0.085), 0.02) : 9.0; float card = step(h3, gkC.y * 1.15 - 0.1) * step(0.01, gkC.y); float cd = card > 0.5 ? gkb(p - vec2(0.0, 1.52), vec2(0.52, 0.44), 0.02) : 9.0;\n" +
      "float al = 1.0 - smoothstep(-px2, px2, min(min(min(body, head), min(arm, scarf)), cd)); float edge = vG.w > 0.5 ? 1.0 : mix(al, step(v, 0.6 + up * 0.08), far); float ais = abs(fract(vF.z * 48.0) - 0.5); if (edge < 0.5 || (vG.w < 0.5 && ais > 0.468)) discard;\n" +
      "vec3 em = " + C.em + ", ti = " + C.ti + ", nu = h2 < 0.3 ? vec3(0.72, 0.7, 0.66) : h2 < 0.5 ? vec3(0.05, 0.06, 0.09) : h2 < 0.68 ? vec3(0.62, 0.48, 0.2) : h2 < 0.84 ? vec3(0.09, 0.3, 0.2) : vec3(0.42, 0.42, 0.45); float own = abs(vF.w); vec3 sh = step(h3, 0.14 + 0.78 * own) > 0.5 ? (vF.w > 0.0 ? em : ti) : nu; vec3 sk = mix(vec3(0.62, 0.36, 0.22), vec3(0.16, 0.075, 0.04), h * h), hair = mix(vec3(0.03, 0.02, 0.015), vec3(0.4, 0.24, 0.09), step(0.8, h3));\n" +
      "vec3 c = p.y < 0.66 ? mix(vec3(0.05, 0.06, 0.1), vec3(0.16, 0.15, 0.14), h2) : sh; if (head < px2) c = p.y > 1.66 + abs(p.x) * 0.2 ? (h2 > 0.86 ? sh * 1.1 : hair) : sk; if (arm < min(body, head)) c = t > 0.42 ? sk : sh; if (scarf < px2) c = mix(sh, vec3(0.8, 0.78, 0.72), step(0.5, fract(p.x * 3.0))); vec3 mean = mix(mix(vec3(0.24, 0.2, 0.16), " + C.mean + ", 0.2 + 0.6 * own), sk, 0.12 + up * 0.14) * (0.72 + 0.5 * gkh(vec2(floor(vF.x / 3.0), row))); c = mix(c * (0.55 + 0.45 * smoothstep(0.0, 1.3, p.y)), mean, far);\n" +
      "if (gkC.y > 0.01) { vec3 tc = texture2D(gkT, vG.xy).rgb; tc *= tc; float k = mix(step(cd, 0.0), clamp(gkC.y * 1.15 - 0.1, 0.0, 1.0) * 0.9, far); c = mix(c, tc * (0.88 + 0.16 * h), k); }\n" +
      "if (vG.w > 0.5) c = mix(c, vec3(0.3, 0.31, 0.33), step(0.468, ais) * 0.8); float ph = step(0.9965, gkh(id + floor(vTime * 2.5) * 7.31)) * (0.25 + gkC.x) * (1.0 - far * 0.6); vec3 fl = vec3(0.62, 0.66, 0.74) * vNight * 0.85; diffuseColor = vec4(c * (lkLit() * 0.96 + fl) * (0.8 + 0.2 * smoothstep(0.0, 0.5, v)) + vec3(1.0, 1.0, 1.1) * ph * (0.5 + 1.6 * vNight) * step(0.8, p.y) + c * wave * 0.25, 1.0);\n" });
  GK.fans = one("fans", () => GK.fansOf("goalFans", U, EMTI));

  /** The skin of the stadium: hexagons like the panels of a ball, some of glass, some in ink. Lines of light run along the seams after dark
   *  and flash in the colours of the team that scored. uv: metres along and up; aS: side −1 … 1, glow 0 … 1 */
  GK.skin = one("skin", () => LK.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x6a6a68, shininess: 42, side: THREE.DoubleSide, name: "goalSkin" }), { key: "goalSkin", lite: 1, sky: true, uniforms: Object.assign({}, U), vsHead: "attribute vec2 aS; varying vec2 vS; varying vec2 vH;\n", vsBody: "vS = aS; vH = uv;\n",
    fsHead: "varying vec2 vS; varying vec2 vH; uniform vec4 gkC; uniform vec4 gkG; vec4 hx; float hid;\nvec4 gkx(vec2 p){ const vec2 s = vec2(1.0, 1.7320508); vec4 c = floor(vec4(p, p - vec2(0.5, 1.0)) / s.xyxy) + 0.5; vec4 h = vec4(p - c.xy * s, p - (c.zw + 0.5) * s); return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, c.xy) : vec4(h.zw, c.zw + 0.5); }\n",
    fsMap: "hx = gkx(vH / 15.0); vec2 ah = abs(hx.xy); float ed = 0.5 - max(ah.x, dot(ah, vec2(0.5, 0.8660254))); hid = vHash(hx.zw * 1.37 + 3.1); float fw3 = max(fwidth(vH.x), fwidth(vH.y)) / 15.0; float seam = 1.0 - smoothstep(0.022, 0.034 + fw3, ed), blur = smoothstep(0.25, 0.8, fw3); float ink = step(0.8, hid) * step(0.5, fract((hx.z + hx.w * 1.7) * 0.5)), gla = step(hid, 0.3); vec3 pc = mix(vec3(0.74, 0.76, 0.78), vec3(0.05, 0.065, 0.09), ink); pc = mix(pc, vec3(0.16, 0.3, 0.38), gla); float tri3 = max(abs(hx.x), dot(ah, vec2(0.5, 0.8660254))); pc *= 0.93 + 0.12 * smoothstep(0.1, 0.42, tri3) + 0.05 * hid; pc = mix(pc, vec3(0.34, 0.26, 0.12), seam * 0.85); pc = mix(pc, vec3(0.55, 0.57, 0.6), blur); diffuseColor.rgb = pc;\n",
    fsNormal: "{ vec2 tl = (vec2(vHash(hx.zw), vHash(hx.zw + 9.0)) - 0.5) * 0.24 + hx.xy * 0.24; normal = normalize(normal + (viewMatrix * vec4(tl.x, tl.y, -tl.x, 0.0)).xyz * (1.0 - smoothstep(0.25, 0.8, fwidth(vH.x) / 15.0))); }\n",
    fsEmis: "{ vec3 tm = mix(vec3(0.03, 0.34, 1.0), vec3(1.0, 0.27, 0.03), smoothstep(-0.3, 0.3, vS.x)); float run = 0.55 + 0.45 * sin(vH.x * 0.035 + vH.y * 0.05 - vTime * 1.6); float sp = 0.5 + 0.5 * sin(vTime * 13.0 + hid * 40.0); vec3 lt = tm * run * seam * 1.5 + tm * gla * 0.22 * (0.5 + 0.5 * vHash(hx.zw + floor(vTime * 0.4 + hid * 7.0))) + tm * 0.035; lt = mix(lt, gkG.rgb * (seam * 1.8 + step(0.45, sp) * (0.45 + ink * 0.5)), gkG.w); lt = mix(lt, tm * 0.42 * (0.6 + 0.4 * run), blur * (1.0 - gkG.w)); totalEmissiveRadiance += lt * vS.y * (vNight + gkG.w * 0.22 * (1.0 - vNight)); }\n",
    fsShade: "{ vec3 vd = normalize(vViewPosition), rw = inverseTransformDirection(reflect(-vd, normal), viewMatrix); float fr = pow(1.0 - max(dot(normal, vd), 0.0), 4.0); reflectedLight.indirectSpecular += mix(vEnv * 0.5, vSky, smoothstep(-0.2, 0.5, rw.y)) * (0.05 + step(hid, 0.3) * 0.28 + 0.4 * fr); }\n" }));

  /** The pitch: stripes and lines drawn by the graphics card from the real measures of a soccer field, sharp from any height. position.xz in metres / K. */
  GK.turf = one("turf", () => LK.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x0a0f06, shininess: 6, name: "goalTurf" }), { key: "goalTurf", lite: 1, sky: true, fill: 1.9, uniforms: Object.assign({}, U), vsHead: "attribute vec2 aP; varying vec2 vP2;\n", vsBody: "vP2 = aP;\n",
    fsHead: "varying vec2 vP2; uniform vec4 gkG;\nfloat gkl(float d, float w){ float a = max(fwidth(d), 0.0005); return (1.0 - smoothstep(w * 0.5, w * 0.5 + a, abs(d))) * min(1.0, w / a * 1.6 + 0.12); }\n",
    fsMap: "vec2 q = vP2, a = abs(q); float inn = step(a.x, 37.5) * step(a.y, 56.5); float st = step(0.5, fract(q.y / 10.5 + 0.0)), sx = step(0.5, fract(q.x / 11.34)); float sm = smoothstep(9.0, 2.5, max(fwidth(q.x), fwidth(q.y))); float n = vHash(floor(q * 9.0)) * 0.5 + vHash(floor(q * 2.3)) * 0.5; vec3 g = mix(vec3(0.135, 0.325, 0.07), vec3(0.195, 0.42, 0.105), st) * (0.92 + 0.14 * sx) * (0.9 + 0.2 * n * sm); g = mix(vec3(0.12, 0.27, 0.07) * (0.9 + 0.2 * n), g, inn);\n" +
      "float ln = 0.0, W2 = 0.2; float bx = step(a.x, 34.1) * step(a.y, 52.6); ln = max(ln, gkl(a.x - 34.0, W2) * step(a.y, 52.6)); ln = max(ln, gkl(a.y - 52.5, W2) * step(a.x, 34.1)); ln = max(ln, gkl(q.y, W2) * step(a.x, 34.0)); float r0 = length(q); ln = max(ln, gkl(r0 - 9.15, W2)); ln = max(ln, 1.0 - smoothstep(0.28, 0.36, r0)); vec2 b = vec2(a.x, 52.5 - a.y); ln = max(ln, gkl(b.x - 20.16, W2) * step(b.y, 16.6) * step(0.0, b.y)); ln = max(ln, gkl(b.y - 16.5, W2) * step(b.x, 20.26)); ln = max(ln, gkl(b.x - 9.16, W2) * step(b.y, 5.6) * step(0.0, b.y)); ln = max(ln, gkl(b.y - 5.5, W2) * step(b.x, 9.26)); float rp = length(vec2(q.x, b.y - 11.0)); ln = max(ln, 1.0 - smoothstep(0.28, 0.36, rp)); ln = max(ln, gkl(rp - 9.15, W2) * step(16.5, b.y)); ln = max(ln, gkl(length(vec2(a.x - 34.0, a.y - 52.5)) - 1.6, W2) * bx);\n" +
      "vec2 wr = (q - vec2(0.0, sign(q.y) * 49.5)) * vec2(0.3, 0.42); float worn = exp(-dot(wr, wr)) * 0.35 + exp(-r0 * r0 * 0.6) * 0.12; g = mix(g, vec3(0.34, 0.31, 0.13), worn * (0.6 + 0.5 * n)); diffuseColor.rgb = mix(g, vec3(0.86, 0.89, 0.86), ln * 0.92);\n",
    fsNormal: "", fsEmis: "totalEmissiveRadiance += diffuseColor.rgb * vNight * vec3(0.92, 0.98, 1.05) * (0.36 + 0.05 * sin(vP2.y * 0.08)) + gkG.rgb * gkG.w * 0.05 * vNight;\n" }));

  /** Screens: the picture of the match (js/goal-match.js draws it) or a running band of light. uv on the picture; aS.x: 1 for a band that runs. */
  GK.screen = one("screen", () => GK.screenOf(U)); GK.screenOf = (S) => LK.patch(solidFlat("Screen", { side: THREE.FrontSide }), { key: "goalScreen", cloud: false, uniforms: Object.assign({}, S), vsHead: "attribute vec2 aS; varying vec2 vS; varying vec2 vH;\n", vsBody: "vS = aS; vH = uv;\n", fsHead: "varying vec2 vS; varying vec2 vH; uniform sampler2D gkS; uniform vec4 gkG;\n",
    fsMap: "vec2 u2 = vS.x > 0.5 ? vec2(fract(vH.x - vTime * 0.03), 0.004 + vH.y * 0.117) : vec2(vH.x, 0.129 + vH.y * 0.868); vec3 c = texture2D(gkS, u2).rgb; c *= c; vec2 g = vH * vec2(vS.y, vS.y * 0.5); float n = smoothstep(0.5, 0.15, max(fwidth(g.x), fwidth(g.y))); vec2 d = abs(fract(g) - 0.5); c *= mix(1.0, 1.25 - 1.1 * max(d.x, d.y), n); if (vS.x > 0.5) c = mix(c, gkG.rgb * step(0.5, fract(vH.x * 60.0 - vTime * 3.0)), gkG.w * 0.55); diffuseColor = vec4(c * (1.15 + 0.35 * (1.0 - vNight)) + 0.006, 1.0);\n" });

  /** Big flags on poles: cloth that rolls in the wind. aS: height on the pole side 0 … 1, own time; colours in the vertices */
  GK.cloth = one("cloth", () => LK.patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x111111, shininess: 6, side: THREE.DoubleSide, name: "goalCloth" }), { key: "goalCloth", lite: 1, sky: true, vsHead: "attribute vec2 aS; varying float vS1;\n", vsBody: "{ float k = uv.x, p = vTime * 3.4 + aS.y * 9.0 - k * 7.5 + uv.y * 1.3; vec3 nn = normal; float am = k * aS.x; transformed += nn * (sin(p) * 0.16 + sin(p * 1.9 + 1.0) * 0.06) * am; transformed.y -= k * k * 0.07 * aS.x * (1.0 + 0.4 * sin(p * 0.5)); vS1 = cos(p) * k; }\n", fsHead: "varying float vS1;\n", fsNormal: "", fsMap: "diffuseColor.rgb *= 1.0 + vS1 * 0.22;\n", fsEmis: "totalEmissiveRadiance += diffuseColor.rgb * vNight * 0.42;\n" }));

  /** Collects corners for the materials above. */
  class Sheet {
    constructor(own) { this.p = []; this.n = []; this.i = []; this.own = {}; this.sz = own; for (const k in own) this.own[k] = []; }
    v(p, n, o) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); for (const k in this.sz) this.own[k].push(...o[k]); return this.p.length / 3 - 1; }
    /** A patch from four corners made with v(). */
    q(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
    get size() { return this.i.length; }
    geo() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); for (const k in this.sz) g.setAttribute(k, new THREE.Float32BufferAttribute(this.own[k], this.sz[k])); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
  }
  GK.Sheet = Sheet;
  /** Hang geometries of one of these materials into a place, as [near, middle, far]. */
  GK.hang = function (S, G, mat, o) { const g = new THREE.Group(), M = G.map((q) => { if (!q) return null; const m = new THREE.Mesh(q, mat); m.visible = false; m.receiveShadow = !!o.catch; g.add(m); return m; }); const b = (G[0] || G[1] || G[2]).boundingSphere; S.group.add(g); S.lods.push({ g, M, D: o.dist, x: b.center.x, y: b.center.y, z: b.center.z, r: b.radius, cur: -2 }); return M; };

  /* ======================= a ball of twelve pentagons and twenty hexagons ======================= */
  const PANELS = (function () { // corners of the cut icosahedron, sorted into faces
    const f = (1 + Math.sqrt(5)) / 2, V = []; for (const [a, b, c] of [[0, 1, 3 * f], [1, 2 + f, 2 * f], [f, 2, 2 * f + 1]]) for (const s1 of [1, -1]) for (const s2 of [1, -1]) for (const s3 of [1, -1]) for (let r = 0; r < 3; r++) { const p = [a * s1, b * s2, c * s3], q = [p[r], p[(r + 1) % 3], p[(r + 2) % 3]]; if (!V.some((w) => Math.hypot(w[0] - q[0], w[1] - q[1], w[2] - q[2]) < 1e-6)) V.push(q); }
    const D = [], ico = []; for (const s of [1, -1]) for (const t of [1, -1]) for (let r = 0; r < 3; r++) { const p = [0, s, t * f]; ico.push([p[r], p[(r + 1) % 3], p[(r + 2) % 3]]); } for (const c of ico) D.push([c, 5]); for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) for (let k = j + 1; k < 12; k++) { const d = (a, b) => Math.hypot(ico[a][0] - ico[b][0], ico[a][1] - ico[b][1], ico[a][2] - ico[b][2]); if (d(i, j) < 2.1 && d(j, k) < 2.1 && d(i, k) < 2.1) D.push([[0, 1, 2].map((e) => ico[i][e] + ico[j][e] + ico[k][e]), 6]); }
    const un = (p) => { const l = Math.hypot(...p); return p.map((e) => e / l); }; return D.map(([c, n]) => { const u = un(c), F = V.map((v) => [v, v[0] * u[0] + v[1] * u[1] + v[2] * u[2]]).sort((a, b) => b[1] - a[1]).slice(0, n).map((q) => un(q[0])), a = un([F[0][0] - u[0] * 0.9, F[0][1] - u[1] * 0.9, F[0][2] - u[2] * 0.9]), g = a[0] * u[0] + a[1] * u[1] + a[2] * u[2], e = un(a.map((x, k) => x - u[k] * g)), w = [u[1] * e[2] - u[2] * e[1], u[2] * e[0] - u[0] * e[2], u[0] * e[1] - u[1] * e[0]]; F.sort((p, q) => Math.atan2(p[0] * w[0] + p[1] * w[1] + p[2] * w[2], p[0] * e[0] + p[1] * e[1] + p[2] * e[2]) - Math.atan2(q[0] * w[0] + q[1] * w[1] + q[2] * w[2], q[0] * e[0] + q[1] * e[1] + q[2] * e[2])); return { c: u, F }; });
  })();
  /** Draw a ball. put([x, y, z] on the unit ball, extra radius, normal): hands over each corner; face(panel number, five or six, ring) → material or null; m rings per panel. */
  GK.panels = function (b, P, face, m, seam) {
    const un = (p) => { const l = Math.hypot(...p); return p.map((e) => e / l); }; PANELS.forEach((A, i) => { const n = A.F.length, cc = A.c; for (let k = 0; k < n; k++) { const p = A.F[k], q = A.F[(k + 1) % n], at2 = (r, s) => { const e = [0, 1, 2].map((j) => mix(cc[j], mix(p[j], q[j], s), r)); return un(e); }; for (let j = 0; j < m; j++) { const r0 = j / m, r1 = (j + 1) / m, M = face(i, n, j, k); if (!M) continue; const lift = (r) => (r > 0.99 ? -seam : 0), c = [at2(r0, 0), at2(r0, 1), at2(r1, 1), at2(r1, 0)], h = [lift(r0), lift(r0), lift(r1), lift(r1)], pts = c.map((e, z) => P(e, h[z])); if (!pts.every(Boolean)) continue; b.quad(pts[0], pts[3], pts[2], pts[1], Object.assign({ ns: [c[0], c[3], c[2], c[1]] }, M)); } } });
  };
  GK.ball = (b, x, y, z, r, o) => { o = o || {}; const c5 = [EMB, TID]; GK.panels(b, (e, h) => [x + e[0] * (r + h * r), y + e[1] * (r + h * r), z + e[2] * (r + h * r)], (i, n) => O(L.plain, n === 5 ? (o.c5 || c5)[i % 2] : o.c6 || GK.WHITE, { rep: [r, r], w: o.w || 0 }), b.lod ? (b.lod > 1 ? 1 : 2) : 3, 0.035); };

  /* ======================= the sculptor: figures cast in bronze ======================= */
  /** A limb with muscle on it: T = [[x, y, z, half width, half depth] …] smoothed into a round body; o: { m material, n round, step, dir: which way "width" points, col(t, a), cap } */
  GK.limb = function (b, T, o) {
    const n = [o.n || 14, 9, 6][b.lod], st = [o.step || 5, 3, 2][b.lod], cr = (a, c, d, e, u) => 0.5 * (2 * c + (d - a) * u + (2 * a - 5 * c + 4 * d - e) * u * u + (3 * c - a - 3 * d + e) * u * u * u), Q = []; for (let i = 0; i < T.length - 1; i++) { const p = [T[Math.max(0, i - 1)], T[i], T[i + 1], T[Math.min(T.length - 1, i + 2)]]; for (let k = 0; k < st; k++) Q.push(T[0].map((_, e) => cr(p[0][e], p[1][e], p[2][e], p[3][e], k / st))); } Q.push(T[T.length - 1].slice());
    const un = (v) => { const l = Math.hypot(...v) || 1; return v.map((e) => e / l); }, X3 = (a, c) => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]]; let w = o.dir || [1, 0, 0]; const G = Q.map((q, i) => { const a = Q[Math.max(0, i - 1)], c = Q[Math.min(Q.length - 1, i + 1)], d = un([c[0] - a[0], c[1] - a[1], c[2] - a[2]]), g = w[0] * d[0] + w[1] * d[1] + w[2] * d[2], e = un(w.map((v, k) => v - d[k] * g)), f = X3(d, e); w = e; const R = []; for (let j = 0; j <= n; j++) { const t = (j / n) * TAU, wob = o.fold ? 1 + o.fold(i / (Q.length - 1), t) : 1; R.push([0, 1, 2].map((k) => q[k] + e[k] * cos(t) * Math.max(0.01, q[3]) * wob + f[k] * sin(t) * Math.max(0.01, q[4]) * wob)); } return R; });
    CC.grid(b, G, { wj: true, l: o.m.l, col: o.col ? (i, j) => o.col(i / (Q.length - 1), (j / n) * TAU) : () => o.m.c, uv: (i, j, s) => [(j / n) * 6, s / 8], out: (i) => Q[Math.min(i, Q.length - 1)] });
    if (o.cap !== false) for (const e of [0, Q.length - 1]) { const c = Q[e].slice(0, 3); for (let j = 0; j < n; j++) { const p = G[e][j], q = G[e][j + 1]; const v = Q[e ? e - 1 : 1], out = [c[0] - v[0], c[1] - v[1], c[2] - v[2]]; b.q4(p, q, c, c, out, Object.assign({}, o.m)); } }
  };

  /* ======================= the ground ======================= */
  const HOME_OUT = [178, 188]; // two single houses stood where the stadium is
  GK.skipHome = (no) => HOME_OUT.includes(no);
  GK.R = 545;
  LK.plan((gen, plan, sites) => EK.works(sites, "goalhaven", SITE, 1300, [
    { op: "set", x0: 0, z0: 0, e0: 0, r: GK.R, fall: 150, wob: 0 }, { op: "set", x0: 0, z0: 300, x1: 0, z1: 660, e0: 0, r: 250, fall: 150, wob: 0 }, { op: "dry", x0: 0, z0: 0, r: GK.R + 20, fall: 0 }, { op: "open", x0: 0, z0: 0, r: GK.R + 6, fall: 20, wob: 8 }, { op: "open", x0: 0, z0: 300, x1: 0, z1: 720, r: 240, fall: 30, wob: 10 },
    { op: "mown", x0: 0, z0: 0, r: GK.R + 40, fall: 40, lush: true }, { op: "mown", x0: 0, z0: 300, x1: 0, z1: 720, r: 270, fall: 40, lush: true }]));
  void sin; void hsh; void PI;
})(window.RJ);

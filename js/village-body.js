/* Jet City — the village's people: eight original outfits modelled in code and one skeleton that lives in the vertex
 * shader. Script only writes sixteen joint angles per person; feet find the ground by themselves, because the shader
 * lowers the hips until the longer leg touches. Poses are blended, never switched. */
(function (RJ) {
  "use strict";
  const K = RJ.vkit, S = K.S, TAU = Math.PI * 2, B = (RJ.vbody = {}), PI = Math.PI;
  // joint order in a pose
  const J = (B.J = { pitch: 0, twist: 1, roll: 2, flip: 3, lsP: 4, lsO: 5, le: 6, hy: 7, rsP: 8, rsO: 9, re: 10, hp: 11, lh: 12, lk: 13, rh: 14, rk: 15 });
  // colour slots a vertex can wear
  const MAIN = 0, ACC = 1, SKIN = 2, HAIR = 3, DARK = 4, STEEL = 5, PALE = 6, STRAW = 7;
  // bones: 0 hips 1 chest 2 head 3,4 left arm 5,6 right arm 7,8 left leg 9,10 right leg 11 scarf 12 front skirt 13 back skirt 14 right-hand weapon 15 back
  function body(kind, lod) {
    const P = [], N = [], A = [], I = [], seg = lod === 0 ? 8 : lod === 1 ? 5 : 3, on = (l) => lod <= l;
    /** Rings [x, y, z, rx, rz] joined into a closed limb. */
    const limb = (bone, slot, rings, o) => { o = o || {}; const n = o.n || seg, st = P.length / 3; rings.forEach((r, j) => { const p = rings[Math.max(0, j - 1)], q = rings[Math.min(rings.length - 1, j + 1)], dy = q[1] - p[1] || 1e-3, sl = -((q[3] + q[4]) - (p[3] + p[4])) / 2 / dy; for (let k = 0; k < n; k++) { const a = ((k + 0.5) / n) * TAU, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(c, s, sl); P.push(r[0] + s * r[3], r[1], r[2] + c * r[4]); N.push(s / l, (sl * Math.sign(dy) * Math.sign(dy)) / l, c / l); A.push(bone, slot); } }); const up = rings[rings.length - 1][1] > rings[0][1]; for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < n; k++) { const a = st + j * n + k, b = st + j * n + ((k + 1) % n), c = a + n, d = b + n; if (up) I.push(a, b, d, a, d, c); else I.push(a, d, b, a, c, d); } for (const e of [0, rings.length - 1]) { if (o.open) break; const r = rings[e], m = P.length / 3, top = (e === 0) !== up; P.push(r[0], r[1], r[2]); N.push(0, top ? 1 : -1, 0); A.push(bone, slot); for (let k = 0; k < n; k++) { const a = st + e * n + k, b = st + e * n + ((k + 1) % n); if (top) I.push(m, a, b); else I.push(m, b, a); } } };
    /** Flat cloth panel, seen from both sides. */
    const panel = (bone, slot, q, n) => { for (const f of [1, -1]) { const s = P.length / 3; for (const p of q) { P.push(...p); N.push(n[0] * f, n[1] * f, n[2] * f); A.push(bone, slot); } for (let i = 1; i < q.length - 1; i++) if (f > 0) I.push(s, s + i, s + i + 1); else I.push(s, s + i + 1, s + i); } };
    const V = kind >= 4, robe = kind === 3 || kind === 4, child = kind === 7;
    // legs
    for (const s of [1, -1]) { const b = s > 0 ? 7 : 9, x = s * 0.1, tr = V ? DARK : MAIN; limb(b, kind === 2 ? DARK : tr, [[x, 0.98, 0, 0.1, 0.11], [x, 0.74, 0.01, V ? 0.09 : 0.115, V ? 0.1 : 0.12], [x, 0.48, 0.01, 0.07, 0.075]]); limb(b + 1, V ? SKIN : ACC, on(1) ? [[x, 0.52, 0.01, 0.068, 0.072], [x, 0.34, -0.012, 0.07, 0.078], [x, 0.09, 0, 0.048, 0.052]] : [[x, 0.52, 0.01, 0.07, 0.07], [x, 0.06, 0, 0.055, 0.055]]); if (on(1)) limb(b + 1, DARK, [[x, 0.1, 0.0, 0.055, 0.065], [x, 0.045, 0.045, 0.062, 0.12], [x, 0, 0.05, 0.062, 0.13]]); }
    // trunk
    if (robe) limb(0, MAIN, [[0, 0.42, 0, 0.26, 0.23], [0, 0.8, 0, 0.185, 0.16], [0, 1.03, 0, 0.16, 0.12]], { n: seg + 2 }); else limb(0, kind === 2 ? DARK : MAIN, [[0, 0.88, 0, 0.17, 0.125], [0, 1.04, 0, 0.16, 0.115]]);
    limb(1, MAIN, on(1) ? [[0, 1.0, 0, 0.16, 0.115], [0, 1.18, 0.01, 0.185, 0.135], [0, 1.34, 0.005, 0.215, 0.135], [0, 1.43, 0, 0.16, 0.1], [0, 1.48, 0, 0.065, 0.06]] : [[0, 1.0, 0, 0.165, 0.115], [0, 1.34, 0, 0.215, 0.135], [0, 1.47, 0, 0.09, 0.07]]);
    limb(1, ACC, [[0, 0.99, 0, 0.176, 0.132], [0, 1.09, 0, 0.182, 0.138]]);
    if (!robe && on(1)) { const w = 0.15; panel(12, kind === 2 ? ACC : MAIN, [[-w, 1.02, 0.125], [w, 1.02, 0.125], [w * 1.15, 0.66, 0.17], [-w * 1.15, 0.66, 0.17]].reverse(), [0, 0.1, 1]); panel(13, kind === 2 ? ACC : MAIN, [[-w, 1.02, -0.125], [w, 1.02, -0.125], [w * 1.2, 0.6, -0.18], [-w * 1.2, 0.6, -0.18]], [0, 0.1, -1]); }
    if (on(0)) { panel(1, ACC, [[-0.13, 1.42, 0.12], [-0.06, 1.44, 0.125], [0.1, 1.1, 0.146], [0.03, 1.1, 0.146]].reverse(), [0, 0.1, 1]); panel(1, PALE, [[0.13, 1.42, 0.118], [0.07, 1.44, 0.122], [-0.02, 1.26, 0.147], [0.03, 1.22, 0.147]], [0, 0.1, 1]); panel(12, ACC, [[0.05, 1.05, 0.16], [0.11, 1.05, 0.155], [0.14, 0.7, 0.2], [0.07, 0.68, 0.205]].reverse(), [0, 0, 1]); }
    // arms, hanging
    for (const s of [1, -1]) { const b = s > 0 ? 3 : 5, x = s * 0.245, sl = robe || kind === 1; limb(b, MAIN, [[x * 0.93, 1.43, 0, 0.075, 0.08], [x, 1.32, 0, sl ? 0.078 : 0.066, sl ? 0.08 : 0.068], [x, 1.13, 0, sl ? 0.08 : 0.05, sl ? 0.085 : 0.052]]); limb(b + 1, sl ? MAIN : V ? SKIN : ACC, [[x, 1.16, 0, sl ? 0.08 : 0.052, sl ? 0.085 : 0.054], [x, 0.93, 0, sl ? 0.1 : 0.042, sl ? 0.12 : 0.044]]); if (on(1)) limb(b + 1, SKIN, [[x, 0.94, 0.0, 0.036, 0.045], [x, 0.87, 0.01, 0.042, 0.05], [x, 0.8, 0.012, 0.025, 0.035]]); if (!V && on(0) && !sl) limb(b, DARK, [[x * 1.02, 1.46, 0, 0.05, 0.06], [x * 1.1, 1.41, 0, 0.1, 0.105], [x * 1.1, 1.33, 0, 0.088, 0.092]]); }
    // head
    limb(2, SKIN, on(1) ? [[0, 1.46, 0, 0.05, 0.05], [0, 1.54, 0.012, 0.075, 0.085], [0, 1.64, 0.01, 0.098, 0.112], [0, 1.74, 0, 0.09, 0.105], [0, 1.79, 0, 0.045, 0.05]] : [[0, 1.48, 0, 0.07, 0.075], [0, 1.64, 0.005, 0.1, 0.11], [0, 1.78, 0, 0.06, 0.065]]);
    if (on(0)) for (const s of [1, -1]) { panel(2, DARK, [[s * 0.04 - 0.02, 1.632, 0.121], [s * 0.04 + 0.02, 1.632, 0.119], [s * 0.04 + 0.02, 1.66, 0.12], [s * 0.04 - 0.02, 1.66, 0.122]], [0, 0, 1]); panel(2, HAIR, [[s * 0.045 - 0.028, 1.674, 0.122], [s * 0.045 + 0.028, 1.678, 0.117], [s * 0.045 + 0.028, 1.69, 0.117], [s * 0.045 - 0.028, 1.686, 0.122]], [0, 0, 1]); }
    const hair = (a) => limb(2, HAIR, a);
    if (kind === 0) { limb(2, DARK, [[0, 1.46, -0.01, 0.085, 0.085], [0, 1.585, 0.018, 0.095, 0.112], [0, 1.6, 0.02, 0.09, 0.105]]); limb(2, MAIN, [[0, 1.47, -0.03, 0.1, 0.09], [0, 1.64, -0.035, 0.122, 0.118], [0, 1.755, -0.012, 0.11, 0.13], [0, 1.83, -0.03, 0.05, 0.06]]); if (on(1)) { limb(15, STEEL, [[-0.17, 1.58, -0.17, 0.018, 0.018], [0.13, 1.02, -0.17, 0.02, 0.026]]); limb(15, DARK, [[-0.235, 1.7, -0.17, 0.018, 0.02], [-0.17, 1.58, -0.17, 0.02, 0.024]]); } }
    else if (kind === 1) { limb(2, STRAW, [[0, 1.67, 0, 0.36, 0.36], [0, 1.735, 0, 0.21, 0.21], [0, 1.84, 0, 0.03, 0.03]], { n: seg + 3 }); hair([[0, 1.53, -0.055, 0.07, 0.06], [0, 1.68, -0.03, 0.1, 0.1]]); if (on(1)) { panel(13, MAIN, [[-0.17, 1.05, -0.12], [-0.01, 1.05, -0.14], [-0.03, 0.3, -0.23], [-0.25, 0.3, -0.2]], [0, 0.1, -1]); panel(13, MAIN, [[0.01, 1.05, -0.14], [0.17, 1.05, -0.12], [0.25, 0.3, -0.2], [0.03, 0.3, -0.23]], [0, 0.1, -1]); } }
    else if (kind === 2) { hair([[0, 1.56, -0.045, 0.09, 0.08], [0, 1.68, -0.02, 0.112, 0.115], [0, 1.8, -0.01, 0.075, 0.09], [0, 1.83, -0.01, 0.03, 0.03]]); limb(11, HAIR, [[0, 1.76, -0.1, 0.035, 0.04], [0, 1.62, -0.2, 0.05, 0.045], [0, 1.36, -0.22, 0.015, 0.015]]); if (on(1)) { limb(2, ACC, [[0, 1.5, 0.02, 0.075, 0.095], [0, 1.6, 0.022, 0.092, 0.107]]); for (const s of [1, -1]) limb(0, STEEL, [[s * 0.18, 1.08, 0.03, 0.02, 0.02], [s * 0.24, 0.62, -0.2, 0.012, 0.016]]); limb(1, STEEL, [[0, 1.13, 0.0, 0.19, 0.143], [0, 1.33, 0.004, 0.222, 0.146]]); } }
    else if (kind === 3) { hair([[0, 1.56, -0.04, 0.09, 0.085], [0, 1.7, -0.015, 0.11, 0.115], [0, 1.8, 0, 0.07, 0.08], [0, 1.83, 0, 0.03, 0.03], [0, 1.9, -0.01, 0.045, 0.045], [0, 1.94, -0.01, 0.01, 0.01]]); limb(1, PALE, [[0, 1.4, -0.02, 0.17, 0.13], [0, 1.54, -0.04, 0.15, 0.13]], { open: true }); if (on(1)) for (const x of [-0.1, 0, 0.1]) panel(11, PALE, [[x - 0.035, 1.4, -0.14], [x + 0.035, 1.4, -0.14], [x + 0.045 + x * 0.6, 0.72, -0.24], [x - 0.045 + x * 0.6, 0.72, -0.24]], [0, 0.1, -1]); }
    else if (kind === 4) { hair([[0, 1.56, -0.045, 0.09, 0.085], [0, 1.7, -0.02, 0.112, 0.118], [0, 1.81, -0.01, 0.07, 0.08], [0, 1.83, -0.08, 0.055, 0.055], [0, 1.9, -0.09, 0.03, 0.03]]); if (on(1)) panel(12, PALE, [[-0.13, 1.04, 0.155], [0.13, 1.04, 0.155], [0.15, 0.55, 0.23], [-0.15, 0.55, 0.23]].reverse(), [0, 0.1, 1]); }
    else if (kind === 5) { limb(2, STRAW, [[0, 1.7, 0, 0.27, 0.27], [0, 1.75, 0, 0.14, 0.14], [0, 1.83, 0, 0.09, 0.09]], { n: seg + 2 }); if (on(1)) limb(15, STRAW, [[0, 1.02, -0.24, 0.14, 0.1], [0, 1.4, -0.26, 0.2, 0.15]]); }
    else if (kind === 6) { limb(2, ACC, [[0, 1.6, -0.03, 0.108, 0.108], [0, 1.73, -0.01, 0.112, 0.122], [0, 1.82, -0.01, 0.06, 0.07]]); if (on(1)) panel(12, ACC, [[-0.14, 1.36, 0.15], [0.14, 1.36, 0.15], [0.17, 0.62, 0.2], [-0.17, 0.62, 0.2]].reverse(), [0, 0.1, 1]); }
    else { hair([[0, 1.57, -0.04, 0.095, 0.09], [0, 1.7, -0.01, 0.116, 0.122], [0, 1.81, 0, 0.07, 0.08]]); for (const s of [1, -1]) if (on(1)) limb(2, HAIR, [[s * 0.1, 1.78, -0.02, 0.05, 0.05], [s * 0.14, 1.84, -0.02, 0.03, 0.03]]); }
    // scarf: two long tails that stream behind the runners
    if (kind < 3) { limb(1, ACC, [[0, 1.42, 0, 0.135, 0.125], [0, 1.52, 0.005, 0.12, 0.12]]); for (const s of kind === 0 ? [1, -1] : [1]) { const n = lod === 0 ? 5 : 2, L = kind === 0 ? 0.95 : 0.6; for (let i = 0; i < n; i++) { const a = i / n, b = (i + 1) / n, x = s * 0.06, w = 0.055; panel(11, ACC, [[x - w, 1.46 - a * L, -0.13 - a * 0.05], [x + w, 1.46 - a * L, -0.13 - a * 0.05], [x + w * 1.2, 1.46 - b * L, -0.13 - b * 0.05], [x - w * 1.2, 1.46 - b * L, -0.13 - b * 0.05]], [0, 0.2, -1]); } } }
    // weapon in the right hand, shown only when drawn
    if (kind === 1) limb(14, STRAW, [[-0.245, 0.88, -0.75, 0.018, 0.018], [-0.245, 0.881, 0.95, 0.018, 0.018]].map((r) => r), { n: 4 }); else if (kind < 4) { panel(14, STEEL, [[-0.245, 0.83, 0.1], [-0.245, 0.905, 0.1], [-0.245, 0.9, 0.86], [-0.245, 0.86, 0.95]], [1, 0, 0]); if (on(1)) panel(14, DARK, [[-0.28, 0.81, 0.07], [-0.21, 0.81, 0.07], [-0.21, 0.93, 0.07], [-0.28, 0.93, 0.07]], [0, 0, 1]); if (on(1)) limb(14, DARK, [[-0.245, 0.85, -0.1, 0.018, 0.02], [-0.245, 0.88, 0.07, 0.018, 0.02]]); }
    if (child) for (let i = 0; i < P.length / 3; i++) if (A[i * 2] === 2) { P[i * 3] *= 1.3; P[i * 3 + 1] = 1.46 + (P[i * 3 + 1] - 1.46) * 1.3; P[i * 3 + 2] *= 1.3; }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("aB", new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I); return g;
  }
  B.body = body;

  /* ---- the skeleton ---- */
  function material() {
    return K.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x181818, shininess: 14, side: THREE.DoubleSide, name: "villagePeople" }), { key: "people", lite: 1, fill: 2.3,
      vsHead: ["attribute vec2 aB; attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3; attribute vec4 i4; attribute vec4 i5; attribute vec4 i6; varying vec3 vCo; varying float vHeat;",
        RJ.vfx.UNP, "vec2 ro(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); }",
        "vec3 gN; vec3 pX(vec3 p, vec3 o, float a){ p -= o; p.yz = ro(p.yz, a); gN.yz = ro(gN.yz, a); return p + o; }", "vec3 pZ(vec3 p, vec3 o, float a){ p -= o; p.xy = ro(p.xy, a); gN.xy = ro(gN.xy, a); return p + o; }", "vec3 pY(vec3 p, vec3 o, float a){ p -= o; p.zx = ro(p.zx, a); gN.zx = ro(gN.zx, a); return p + o; }"].join("\n"),
      // i0 place, turn; i1 trunk pitch, twist, roll, flip; i2 left arm + head turn; i3 right arm + head nod; i4 hips and knees; i5 colours; i6 scale, speed, flags (weapon 1, seated 2), seed
      vsNormal: ["gN = normal; vec3 bp = position; float bn = aB.x; float spd = i6.y; bool wpn = mod(i6.z, 2.0) > 0.5; float sit = step(1.5, i6.z);", "float hL = i4.x, kL = i4.y, hR = i4.z, kR = i4.w;",
        "float lenL = 0.47 * cos(hL) + 0.48 * cos(hL - kL), lenR = 0.47 * cos(hR) + 0.48 * cos(hR - kR); float dropH = 0.95 - max(0.12, max(lenL, lenR));",
        "if (bn > 13.5 && bn < 14.5) { if (!wpn) bp = vec3(0.0, 1.0, 0.0); bn = 6.0; }",
        "if (bn > 6.5 && bn < 10.5) { bool L = bn < 8.5; float h = L ? hL : hR, k = L ? kL : kR; vec3 hp = vec3(L ? 0.1 : -0.1, 0.95, 0.0); if (bn == 8.0 || bn == 10.0) bp = pX(bp, vec3(hp.x, 0.48, 0.0), k); bp = pX(bp, hp, -h); }",
        "else if (bn > 11.5 && bn < 13.5) { float h = bn < 12.5 ? max(max(hL, hR) * 0.85, 0.02) : min(min(hL, hR) * 0.8, -0.02) - spd * 0.35; h += sin(vTime * 9.0 + i6.w * 40.0 + bp.y * 4.0) * (0.03 + spd * 0.09); bp = pX(bp, vec3(0.0, 1.02, bn < 12.5 ? 0.12 : -0.12), -h); }",
        "else if (bn > 0.5) { if (bn == 11.0) { float w = clamp((1.46 - bp.y), 0.0, 1.2); float ph = vTime * (5.0 + spd * 7.0) + i6.w * 40.0 - w * 5.0; bp = pX(bp, vec3(0.0, 1.46, -0.12), min(1.5, spd * 1.35 + 0.08) + i1.x * 0.6); bp.y += sin(ph) * w * (0.03 + 0.09 * spd); bp.x += cos(ph * 0.8) * w * (0.04 + 0.08 * spd); }",
        "if (bn == 2.0) { bp = pX(bp, vec3(0.0, 1.47, 0.0), i3.w); bp = pY(bp, vec3(0.0), i2.w); } if (bn == 4.0) bp = pX(bp, vec3(0.245, 1.145, 0.0), -i2.z); if (bn == 6.0) bp = pX(bp, vec3(-0.245, 1.145, 0.0), -i3.z);",
        "if (bn == 3.0 || bn == 4.0) { vec3 s = vec3(0.225, 1.41, 0.0); bp = pZ(bp, s, i2.y); bp = pX(bp, s, -i2.x); } if (bn == 5.0 || bn == 6.0) { vec3 s = vec3(-0.225, 1.41, 0.0); bp = pZ(bp, s, -i3.y); bp = pX(bp, s, -i3.x); }",
        "bp = pY(bp, vec3(0.0), i1.y); bp = pX(bp, vec3(0.0, 1.0, 0.0), i1.x); }", "bp.y -= dropH; bp = pZ(bp, vec3(0.0, 0.2, 0.0), i1.z); if (i1.w != 0.0) bp = pX(bp, vec3(0.0, 0.85, 0.0), i1.w); if (i1.w < 0.0) bp.y -= 0.72 * sin(min(1.57, -i1.w)); bp = pY(bp, vec3(0.0), i0.w); objectNormal = gN;"].join("\n"),
      vsBody: "transformed = bp * i6.x + i0.xyz; { vec3 cm = unp(i5.x), ca = unp(i5.y); float sl = aB.y; vCo = sl < 0.5 ? cm : sl < 1.5 ? ca : sl < 2.5 ? unp(i5.z) : sl < 3.5 ? unp(i5.w) : sl < 4.5 ? cm * 0.22 + vec3(0.05) : sl < 5.5 ? vec3(0.62, 0.65, 0.68) : sl < 6.5 ? vec3(0.86, 0.82, 0.72) : vec3(0.74, 0.6, 0.36); vCo += vec3(0.075, 0.075, 0.095) * smoothstep(0.42, 0.0, vCo.r + vCo.g + vCo.b); vCo *= 0.8 + 0.2 * smoothstep(0.0, 1.3, position.y); }\n",
      fsHead: "varying vec3 vCo;\n", fsMap: "diffuseColor.rgb = vCo;\n", fsNormal: "", fsShade: "float pS = vShade(vWp).r; reflectedLight.directDiffuse *= 1.0 - pS * 0.8; { float rm = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * rm * (vSky * 0.9 + 0.05); }\n" });
  }

  /* ---- drawing: a pool of instances per outfit and level ---- */
  const FL = 28, sets = []; B.sets = sets;
  B.build = function (group, cap) {
    const m = material(); for (let k = 0; k < 8; k++) { const row = []; for (let l = 0; l < 3; l++) { const n = l === 0 ? cap[0] : l === 1 ? cap[1] : cap[2], g = body(k, l), b = new THREE.InstancedInterleavedBuffer(new Float32Array(n * FL), FL, 1); b.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 7; i++) g.setAttribute("i" + i, new THREE.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); const h = new THREE.Mesh(g, m); h.frustumCulled = false; h.visible = false; h.name = "villagePeople" + k + ":" + l; group.add(h); row.push({ h, g, b, a: b.array, n: 0, cap: n, tris: g.index.count / 3 }); } sets.push(row); }
  };
  B.begin = () => { for (const r of sets) for (const e of r) e.n = 0; };
  /** Draw one person this frame. */
  B.put = function (kind, lod, x, y, z, yaw, P, c, scale, speed, flags, seed) {
    let e = sets[kind][lod]; if (e.n >= e.cap) { if (lod === 2) return; e = sets[kind][lod + 1]; if (e.n >= e.cap) return; } const a = e.a, o = e.n++ * FL; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = yaw; for (let i = 0; i < 16; i++) a[o + 4 + i] = P[i]; a[o + 20] = c[0]; a[o + 21] = c[1]; a[o + 22] = c[2]; a[o + 23] = c[3]; a[o + 24] = scale; a[o + 25] = speed; a[o + 26] = flags; a[o + 27] = seed;
  };
  B.flush = function () { let n = 0; for (const r of sets) for (const e of r) { e.g.instanceCount = e.n; e.h.visible = e.n > 0; n += e.n; if (e.n) { if (e.b.clearUpdateRanges) { e.b.clearUpdateRanges(); e.b.addUpdateRange(0, e.n * FL); } else if (e.b.updateRange) { e.b.updateRange.offset = 0; e.b.updateRange.count = e.n * FL; } e.b.needsUpdate = true; } } B.drawn = n; };

  /* ---- poses. Each writes 16 angles into P: t = seconds in the pose, f = stride phase, s = the person's own seed ---- */
  const sin = Math.sin, cos = Math.cos, ss = K.sstep, L = K.lerp;
  const set = (P, pitch, twist, roll, lsP, lsO, le, rsP, rsO, re, lh, lk, rh, rk, hy, hp) => { P[0] = pitch; P[1] = twist; P[2] = roll; P[3] = 0; P[4] = lsP; P[5] = lsO; P[6] = le; P[7] = hy || 0; P[8] = rsP; P[9] = rsO; P[10] = re; P[11] = hp || 0; P[12] = lh; P[13] = lk; P[14] = rh; P[15] = rk; };
  const mix = (P, a, b, t) => { for (let i = 0; i < 16; i++) P[i] = a[i] + (b[i] - a[i]) * t; }, ka = new Float32Array(16), kb = new Float32Array(16);
  /** Two- or three-key strike: wind-up until w, hit at h, follow-through after. */
  const strike = (P, t, w, h, A, H, E) => { if (t < w) { A(P); return; } A(ka); H(kb); if (t < h) { const q = (t - w) / (h - w); mix(P, ka, kb, q * q); return; } E(ka); mix(P, kb, ka, ss(h, h + 0.4, t)); };
  const guard = (P, t) => set(P, 0.16, 0.35, 0, 1.0, 0.2, 1.35, 0.75, 0.25, 1.6, 0.55, 0.62, -0.3, 0.55, -0.3, 0.02 + sin(t * 3) * 0.02);
  const C = (B.C = {
    idle(P, t, f, s) { const b = sin(t * 1.3 + s * 40) * 0.03, w = sin(t * 0.37 + s * 90); set(P, 0.03 + b * 0.5, w * 0.12, w * 0.03, 0.08 + b, 0.12, 0.22, 0.06 - b, 0.12, 0.25, 0.05, 0.08, -0.04, 0.06, w * 0.5, 0.02); },
    walk(P, t, f, s) { const a = sin(f), b = cos(f); set(P, 0.05, -a * 0.1, 0, -a * 0.42, 0.1, 0.3, a * 0.42, 0.1, 0.3, a * 0.48, Math.max(0, -b) * 0.75 + 0.05, -a * 0.48, Math.max(0, b) * 0.75 + 0.05, sin(t * 0.5 + s * 30) * 0.35, 0); },
    carry(P, t, f) { C.walk(P, t, f, 0.3); P[4] = P[8] = 0.75; P[5] = P[9] = 0.1; P[6] = P[10] = 1.15; },
    run(P, t, f) { const a = sin(f), b = cos(f); set(P, 0.36, -a * 0.24, a * 0.03, -a * 1.0 + 0.15, 0.16, 1.45, a * 1.0 + 0.15, 0.16, 1.45, a * 1.0 + 0.22, Math.max(0, -b) * 1.65 + 0.2, -a * 1.0 + 0.22, Math.max(0, b) * 1.65 + 0.2, 0, -0.26); },
    sprint(P, t, f) { const a = sin(f), b = cos(f); set(P, 0.62, -a * 0.2, a * 0.05, 1.25 - a * 0.35, 0.3, 0.9, a * 0.9 - 0.2, 0.3, 1.2, a * 1.15 + 0.4, Math.max(0, -b) * 1.8 + 0.25, -a * 1.15 + 0.4, Math.max(0, b) * 1.8 + 0.25, 0, -0.5); },
    crouch(P, t) { const k = 1 + sin(t * 2) * 0.02; set(P, 0.55 * k, 0.1, 0, 0.35, 0.35, 0.6, 0.2, 0.4, 0.8, 1.35, 2.0, 0.55, 1.95, 0.2, -0.4); },
    rise(P, t) { const q = ss(0, 0.22, t); set(P, 0.25, 0, 0, L(-0.6, 2.4, q), 0.4, 0.3, L(-0.7, 0.4, q), 0.5, 0.7, L(0.9, 1.45, q), L(1.6, 1.9, q), L(0.4, -0.45, q), L(1.4, 0.35, q), 0, -0.1); },
    glide(P, t, f, s) { const w = sin(t * 5 + s * 9) * 0.06; set(P, 0.55, 0.12, 0, 0.7 + w, 1.1, 0.35, -0.5 - w, 1.0, 0.4, 0.95, 1.35, -0.35, 0.6, 0, -0.4); },
    tuck(P) { set(P, 1.15, 0, 0, 1.4, 0.15, 1.5, 1.4, 0.15, 1.5, 2.05, 2.3, 2.05, 2.3, 0, 0.45); },
    fall(P, t) { const w = sin(t * 7) * 0.12; set(P, 0.1, 0, 0, 1.2 + w, 1.2, 0.3, 1.2 - w, 1.2, 0.3, 0.55, 0.9, 0.05, 0.6, 0, 0.3); },
    land(P, t) { const q = ss(0.12, 0.5, t); set(P, L(0.85, 0.2, q), 0.15, 0, L(1.0, 0.3, q), L(0.7, 0.2, q), 0.4, L(0.3, 0.1, q), L(0.9, 0.2, q), 0.5, L(1.6, 0.3, q), L(2.25, 0.5, q), L(0.7, 0.1, q), L(2.05, 0.4, q), 0, L(-0.5, 0, q)); },
    perch(P, t, f, s) { const w = sin(t * 0.6 + s * 50); set(P, 0.5, 0.15 * w, 0, 0.95, 0.12, 0.8, 0.45, 0.35, 0.5, 1.5, 2.15, 0.65, 2.0, w * 0.7, -0.35); },
    sit(P, t, f, s) { const w = sin(t * 0.7 + s * 50), k = sin(t * 1.6 + s * 20) * 0.12; set(P, -0.08 + w * 0.03, w * 0.1, 0, 0.45, 0.2, 0.5, 0.45, 0.2, 0.5, 1.5, 1.5 + k, 1.5, 1.5 - k, w * 0.6, 0.05); },
    kneel(P, t, f, s) { const b = sin(t * 0.9 + s * 20) * 0.02; set(P, 0.02 + b, 0, 0, 0.5, 0.1, 0.85, 0.5, 0.1, 0.85, 1.45, 2.75, 1.45, 2.75, 0, 0.2); },
    talk(P, t, f, s) { const a = sin(t * 2.1 + s * 60), b = sin(t * 1.3 + s * 31), g = ss(-0.2, 0.6, sin(t * 0.45 + s * 77)); set(P, 0.03, b * 0.12, 0, L(0.1, 0.8 + a * 0.3, g), 0.18, L(0.3, 1.3 + b * 0.3, g), 0.1, 0.14, 0.4 + b * 0.1, 0.05, 0.08, -0.05, 0.08, a * 0.15, b * 0.1); },
    vendor(P, t, f, s) { const g = sin(t * 0.8 + s * 40), a = sin(t * 2.6 + s * 9); if (g > 0.35) set(P, 0.12, 0.2, 0, 0.7, 0.2, 1.0, 2.3 + a * 0.35, 0.4, 0.5, 0.05, 0.08, -0.04, 0.08, 0.2, -0.05); else set(P, 0.25, a * 0.1, 0, 0.8 + a * 0.15, 0.12, 0.9, 0.8 - a * 0.15, 0.12, 0.9, 0.06, 0.1, -0.04, 0.1, a * 0.2, 0.25); },
    eat(P, t, f, s) { const a = ss(0, 0.6, sin(t * 1.5 + s * 30)); set(P, 0.22, 0, 0, 0.85, 0.05, 1.25, L(0.8, 1.15, a), 0.08, L(1.2, 2.1, a), 1.5, 1.5, 1.5, 1.5, 0, 0.3 - a * 0.2); },
    sweep(P, t, f, s) { const a = sin(t * 2.2 + s * 9); set(P, 0.3, a * 0.5, 0, 0.75, 0.1, 0.7, 0.95, 0.1, 0.9, 0.25, 0.2, -0.15, 0.2, 0, 0.3); },
    drum(P, t) { const a = Math.pow(Math.max(0, sin(t * 7)), 2), b = Math.pow(Math.max(0, sin(t * 7 + PI)), 2); set(P, 0.12, (a - b) * 0.2, 0, 1.2 + a * 1.5, 0.3, 0.9, 1.2 + b * 1.5, 0.3, 0.9, 0.4, 0.5, -0.25, 0.4, 0, 0.1); },
    guard, watch(P, t, f, s) { const w = sin(t * 0.4 + s * 40); set(P, 0, 0, 0, 0.1, 0.1, 0.2, 0.75, 0.25, 1.35, 0.08, 0.02, -0.06, 0.02, w * 0.9, 0); },
    seals(P, t, f, s) { const a = Math.floor(t * 7) % 4, b = [0.0, 0.25, -0.2, 0.12][a], k = sin(t * 44) * 0.03; set(P, 0.06, 0, 0, 1.02 + b, -0.32, 1.42 - b * 0.7 + k, 1.02 - b * 0.6, -0.32, 1.42 + b * 0.5 - k, 0.35, 0.4, -0.3, 0.4, 0, 0.12); },
    charge(P, t) { const k = sin(t * 50) * 0.02; set(P, -0.08 + k, -0.4, 0, 0.3, 0.55, 1.1, -0.35, 0.55, 1.2 + k, 0.55, 0.75, -0.4, 0.7, 0.35, 0.05); },
    cast(P, t) { const q = ss(0, 0.16, t), k = sin(t * 38) * 0.025; set(P, L(-0.1, 0.36, q) + k, 0, 0, L(0.4, 1.5, q), 0.02, L(1.4, 0.05, q) + k, L(0.4, 1.5, q), 0.02, L(1.4, 0.05, q) - k, 0.85, 0.9, -0.55, 0.35, 0, -0.2); },
    raise(P, t) { const q = ss(0, 0.5, t), k = sin(t * 30) * 0.02; set(P, L(0.4, -0.16, q), 0, 0, L(0.3, 2.65, q), L(0.3, 0.45, q), 0.35 + k, L(0.3, 2.65, q), L(0.3, 0.45, q), 0.35 - k, L(1.0, 0.35, q), L(1.5, 0.35, q), L(0.5, -0.25, q), L(1.4, 0.2, q), 0, -0.35); },
    slam(P, t) { strike(P, t, 0.22, 0.34, (Q) => set(Q, -0.2, 0, 0, 2.7, 0.2, 0.5, 2.7, 0.2, 0.5, 0.4, 0.4, -0.2, 0.3, 0, -0.2), (Q) => set(Q, 1.0, 0, 0, 1.15, 0.05, 0.1, 1.15, 0.05, 0.1, 1.45, 2.1, 0.6, 2.0, 0, -0.4), (Q) => set(Q, 0.8, 0, 0, 1.0, 0.1, 0.2, 1.0, 0.1, 0.2, 1.4, 2.05, 0.6, 1.95, 0, -0.3)); },
    shield(P, t) { const k = sin(t * 26) * 0.03; set(P, 0.5 + k, 0.25, 0, 1.5, -0.4, 1.7, 1.35, -0.4, 1.8, 1.0, 1.35, -0.2, 1.1, 0, 0.35); },
    fan(P, t) { const q = ss(0.15, 0.4, t); set(P, 0.15, L(-0.9, 0.9, q), 0, L(0.2, 1.4, q), 0.6, 0.3, L(0.4, 1.5, q), L(1.3, 0.2, q), 0.15, 0.75, 0.8, -0.45, 0.4, 0, 0); },
    jabL(P, t) { strike(P, t, 0.14, 0.23, (Q) => { guard(Q, 0); Q[1] = -0.3; Q[4] = 0.5; Q[6] = 2.0; }, (Q) => set(Q, 0.3, -0.75, 0, 1.55, 0.02, 0.05, 0.5, 0.2, 2.0, 0.95, 0.85, -0.55, 0.3, 0.6, 0), (Q) => guard(Q, 0)); },
    jabR(P, t) { strike(P, t, 0.14, 0.23, (Q) => { guard(Q, 0); Q[1] = -0.5; Q[8] = 0.2; Q[10] = 2.2; }, (Q) => set(Q, 0.35, 0.85, 0, 0.5, 0.2, 2.0, 1.55, 0.02, 0.05, 0.95, 0.9, -0.55, 0.3, -0.6, 0), (Q) => guard(Q, 0)); },
    rising(P, t) { strike(P, t, 0.16, 0.28, (Q) => set(Q, 0.6, -0.5, 0, 0.6, 0.2, 1.6, -0.4, 0.2, 1.4, 1.2, 1.7, 0.2, 1.4, 0.2, -0.3), (Q) => set(Q, -0.2, 0.7, 0, 0.3, 0.3, 1.4, 2.6, 0.05, 0.25, 0.3, 0.1, -0.35, 0.2, -0.4, -0.3), (Q) => guard(Q, 0)); },
    kick(P, t) { strike(P, t, 0.17, 0.28, (Q) => set(Q, 0.1, -0.5, 0, 0.7, 0.4, 1.4, 0.7, 0.4, 1.4, 0.1, 0.35, 1.3, 2.0, 0.3, 0), (Q) => set(Q, -0.55, 0.6, 0.12, 0.2, 0.9, 0.7, -0.4, 0.9, 0.5, -0.05, 0.2, 1.75, 0.05, -0.4, 0.35), (Q) => guard(Q, 0)); },
    sweepK(P, t) { strike(P, t, 0.18, 0.34, (Q) => set(Q, 0.7, -0.7, 0, 0.9, 0.5, 0.5, 0.3, 0.7, 0.5, 1.4, 2.2, 0.2, 1.5, 0.4, -0.3), (Q) => set(Q, 0.75, 0.9, 0.1, 1.0, 0.8, 0.2, -0.2, 0.9, 0.3, 1.45, 2.25, 0.85, 0.15, -0.6, -0.3), (Q) => guard(Q, 0)); },
    cut(P, t) { strike(P, t, 0.18, 0.29, (Q) => set(Q, -0.08, -0.7, 0, 1.6, 0.3, 1.2, 2.7, 0.3, 1.1, 0.5, 0.55, -0.35, 0.5, 0.5, 0), (Q) => set(Q, 0.45, 0.8, 0, 0.3, 0.5, 0.8, 0.9, -0.35, 0.1, 1.0, 1.0, -0.6, 0.35, -0.6, -0.1), (Q) => set(Q, 0.3, 0.6, 0, 0.5, 0.4, 1.0, 0.6, -0.2, 0.5, 0.7, 0.75, -0.4, 0.45, -0.4, 0)); },
    cutBack(P, t) { strike(P, t, 0.15, 0.26, (Q) => set(Q, 0.25, 0.9, 0, 0.6, 0.3, 1.1, 1.0, -0.6, 0.9, 0.6, 0.7, -0.35, 0.5, -0.6, 0), (Q) => set(Q, 0.15, -0.7, 0, 0.4, 0.4, 1.0, 1.5, 1.0, 0.05, 0.85, 0.8, -0.5, 0.35, 0.5, 0), (Q) => guard(Q, 0)); },
    hurl(P, t) { strike(P, t, 0.16, 0.26, (Q) => set(Q, -0.1, -0.8, 0, 1.5, 0.3, 0.3, 1.6, 1.2, 1.7, 0.6, 0.5, -0.3, 0.4, 0.7, 0), (Q) => set(Q, 0.4, 0.7, 0, 0.2, 0.5, 0.8, 1.4, 0.05, 0.05, 0.9, 0.9, -0.55, 0.3, -0.5, 0), (Q) => guard(Q, 0)); },
    block(P, t) { const k = Math.exp(-t * 9) * 0.25; set(P, 0.12 - k, 0.3, 0, 1.75 + k, -0.35, 1.45, 1.35 + k, -0.4, 1.7, 0.75, 0.95, -0.4, 0.75, -0.2, 0.1); },
    parry(P, t) { const k = ss(0, 0.12, t); set(P, 0.1, L(0.4, -0.5, k), 0, 0.6, 0.3, 1.4, L(1.0, 1.6, k), L(0.2, 0.75, k), 0.6, 0.65, 0.7, -0.35, 0.6, 0.2, 0); },
    duck(P, t) { const q = 1 - ss(0.35, 0.6, t); set(P, L(0.16, 0.95, q), 0.2, 0, 0.9, 0.3, 1.4, 0.8, 0.3, 1.5, L(0.5, 1.6, q), L(0.6, 2.35, q), L(-0.3, 0.75, q), L(0.5, 2.2, q), 0, L(0, -0.45, q)); },
    sway(P, t) { const q = 1 - ss(0.3, 0.55, t); set(P, -0.55 * q + 0.1, 0.5 * q, 0.28 * q, 0.5, 0.7 * q + 0.2, 1.2, 0.4, 0.6 * q + 0.2, 1.3, 0.6, 0.7, -0.2, 0.75, -0.3, 0.2); },
    hit(P, t) { const q = Math.exp(-t * 4.5); set(P, L(0.15, -0.5, q), 0.5 * q, 0.15 * q, L(0.6, 1.0, q), L(0.2, 0.8, q), L(1.2, 0.4, q), L(0.6, 0.6, q), L(0.2, 0.9, q), L(1.3, 0.3, q), L(0.5, 0.7, q), L(0.6, 0.9, q), L(-0.3, -0.1, q), 0.6, 0.4 * q, -0.4 * q); },
    down(P, t) { set(P, 0.12, 0.1, 0, 0.3, 1.1, 0.3, 0.2, 1.0, 0.5, 0.35, 0.7, 0.05, 0.25, 0.3, 0); P[3] = -1.5; },
    getUp(P, t) { const q = ss(0, 0.5, t), k = ss(0.35, 0.9, t); set(P, L(0.9, 0.16, k), 0, 0, L(0.4, 0.9, k), 0.4, L(0.2, 1.3, k), 0.8, 0.3, 1.4, L(1.7, 0.5, k), L(2.3, 0.6, k), L(0.8, -0.3, k), L(2.1, 0.5, k), 0, 0); P[3] = L(-1.5, 0, q); },
    bow(P, t) { const q = ss(0, 0.5, t) * (1 - ss(1.1, 1.6, t)); set(P, q * 0.95, 0, 0, q * 0.5, 0.08, 0.1, q * 0.5, 0.08, 0.1, 0.02, 0.02, -0.02, 0.02, 0, q * 0.3); },
    cheer(P, t, f, s) { const a = Math.abs(sin(t * 5 + s * 20)); set(P, -0.08, 0, 0, 2.5 + a * 0.3, 0.35, 0.4, 2.4 + a * 0.3, 0.4, 0.5, 0.1 + a * 0.2, 0.15 + a * 0.4, -0.05 + a * 0.2, 0.15 + a * 0.4, 0, -0.2); },
    climb(P, t, f) { const a = sin(f); set(P, 0.12, 0, 0, 2.3 + a * 0.55, 0.15, 0.9 - a * 0.5, 2.3 - a * 0.55, 0.15, 0.9 + a * 0.5, 1.2 - a * 0.6, 1.7 - a * 0.6, 1.2 + a * 0.6, 1.7 + a * 0.6, 0, -0.4); },
    form(P, t, f, s) { // slow training form, done in unison
      const u = (t % 6) / 1.5, k = Math.floor(u), q = ss(0, 0.45, u - k), Z = FORM[k], Y = FORM[(k + 3) % 4]; for (let i = 0; i < 16; i++) P[i] = Y[i] + (Z[i] - Y[i]) * q; },
  });
  const FORM = [0, 1, 2, 3].map((k) => { const P = new Float32Array(16); if (k === 0) guard(P, 0); else if (k === 1) set(P, 0.3, 0.8, 0, 0.5, 0.2, 2.0, 1.55, 0.02, 0.05, 1.05, 1.0, -0.6, 0.3, -0.6, 0); else if (k === 2) set(P, -0.05, -0.6, 0, 1.6, 0.9, 0.1, -0.6, 0.9, 0.2, 0.2, 0.4, 1.4, 1.9, 0.5, 0); else set(P, 0.3, -0.8, 0, 1.55, 0.02, 0.05, 0.5, 0.2, 2.0, -0.55, 0.4, 1.0, 1.0, 0.6, 0); return P; });
})(window.RJ);

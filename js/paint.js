/* Jet City — the paint shop.
 * One list of paint jobs (RJ.PAINTS) and one set of designs (GLSL, computed per pixel in the airframe's own space) for
 * every jet: aircraft.js uses them on the code-built airframes, RJ.paint.gltf() puts them on the detailed models.
 *   RJ.PAINTS[id]              { name, group, pattern, c: [c1, c2, c3], rough, metal, flip } or { body, trim, accent }
 *   RJ.paint.ensure(livery)    registers a player's own mix ("mix:<design>:<finish>:<hex>-<hex>-<hex>") and returns it
 *   RJ.paint.gltf(g, holder, id, livery)   paints a detailed model once it has arrived (models.js, Mo.apply)
 *   RJ.paint.renderUI(id) / bindUI(...)    the Paint section of the hangar
 * On a detailed model the file's own skin is kept for its detail: panel lines and stencils are the difference between
 * the picture and a blurred copy of it, laid over the new colour. Glass, lamps, tyres, intakes and nozzles stay bare.
 * Each design compiles to its own small program, so a jet only pays for the design it wears.
 * After changing a design or colour run tools/paint/swatches.js, which draws the picker's thumbnails. */
(function (RJ) {
  "use strict";
  const P = (RJ.paint = {});

  /* ---------------- designs ----------------
   * In: P (position, metres on a 16 m jet; nose -z, up +y), R (true position), u (0 nose, 1 tail), ny (surface facing up),
   * fwp (size of a pixel), rjC1..3. Out: col, and optionally rjPk (roughness, metalness) and rjGlowC (light given off). */
  const PATS = {
    // splinter: hard-edged angular shards
    1: [
      "    vec2 q = P.xz + P.y * 0.6; float a1 = floor(dot(q, vec2(0.82, 0.57)) * 0.55), a2 = floor(dot(q, vec2(-0.45, 0.89)) * 0.7), a3 = floor(dot(q, vec2(0.12, -0.99)) * 0.45);",
      "    float h = fract(sin(a1 * 12.9 + a2 * 78.2 + a3 * 37.7) * 43758.5); col = h < 0.36 ? rjC1 : (h < 0.7 ? rjC2 : rjC3);"
    ],
    // digital: pixelated three-tone camo
    2: [
      "    vec2 q = floor((P.xz + vec2(P.y * 0.8)) / 0.32) * 0.32; float n = rjVN(q * 0.55) * 0.65 + rjVN(q * 1.7 + 4.0) * 0.35;",
      "    col = n < 0.42 ? rjC1 : (n < 0.6 ? rjC2 : rjC3);"
    ],
    // woodland: soft-edged organic blobs
    3: [
      "    vec2 q = P.xz + vec2(P.y * 0.7, -P.y * 0.4); float n1 = rjVN(q * 0.42 + 3.0) * 0.7 + rjVN(q * 1.3) * 0.3, n2 = rjVN(q * 0.5 + 19.0) * 0.7 + rjVN(q * 1.5 + 7.0) * 0.3;",
      "    col = mix(rjC1, rjC2, smoothstep(0.52, 0.55, n1)); col = mix(col, rjC3, smoothstep(0.6, 0.63, n2));"
    ],
    // tiger: ragged dark stripes across the airframe
    4: [
      "    float s = sin(P.z * 2.6 + rjVN(P.xz * 0.8) * 5.0 + abs(P.x) * 1.4 + P.y * 2.0);",
      "    col = mix(rjC1, rjC2, smoothstep(0.42, 0.5, s) * smoothstep(0.35, 0.65, rjVN(P.xz * 0.35 + 2.0) + 0.3)); col = mix(col, rjC3, smoothstep(0.85, 0.9, s));"
    ],
    // hot-rod flames licking back from the nose
    5: [
      "    float lick = 0.34 + 0.09 * sin(P.x * 5.0 + P.y * 6.0) + 0.06 * sin(P.x * 11.0 - P.y * 9.0) + 0.04 * rjVN(P.xz * 2.0);",
      "    float f = 1.0 - smoothstep(lick - 0.015, lick + 0.015, u);",
      "    vec3 fl = mix(rjC3, rjC2, smoothstep(0.0, lick * 0.8, u)); fl = mix(fl, vec3(0.75, 0.08, 0.05), smoothstep(lick * 0.6, lick, u));",
      "    col = mix(rjC1, fl, f); col = mix(col, vec3(0.02), (1.0 - smoothstep(0.0, 0.012, abs(u - lick))) * 0.8);"
    ],
    // twin racing stripes over the spine and down the wings
    6: [
      "    float st = (1.0 - smoothstep(0.13, 0.15, abs(abs(P.x) - 0.42))) * step(0.0, ny + 0.2);",
      "    col = mix(rjC1, rjC2, st); col = mix(col, rjC3, (1.0 - smoothstep(0.02, 0.035, abs(abs(abs(P.x) - 0.42) - 0.15))) * step(0.0, ny + 0.2));"
    ],
    // checkered nose and tail
    7: [
      "    vec2 q = floor(P.xz / 0.7 + vec2(P.y)); float ch = mod(q.x + q.y, 2.0);",
      "    col = (u < 0.18 || u > 0.82) ? mix(rjC2, rjC3, ch) : rjC1; col = mix(col, rjC3, (1.0 - smoothstep(0.004, 0.012, abs(u - 0.18))) + (1.0 - smoothstep(0.004, 0.012, abs(u - 0.82))));"
    ],
    // lightning: neon zig-zag bolts along the airframe
    8: [
      "    float zig = abs(fract(P.z * 0.45) - 0.5) * 2.0 - 0.5; float d = abs(abs(P.x) - 0.6 - zig * 0.9) - 0.04 * (1.0 + u);",
      "    col = mix(rjC1, rjC2, 1.0 - smoothstep(0.0, 0.08, d)); col = mix(col, rjC3, 1.0 - smoothstep(0.0, 0.025, d));"
    ],
    // sunset fade from nose to tail
    9: [
      "    col = mix(rjC1, rjC2, smoothstep(0.0, 0.55, u)); col = mix(col, rjC3, smoothstep(0.5, 1.0, u)); col *= 0.82 + 0.18 * step(0.0, ny);"
    ],
    // galaxy: deep space, nebula clouds and stars
    10: [
      "    vec2 q = P.xz + vec2(P.y * 0.9); float n = rjVN(q * 0.6) * 0.5 + rjVN(q * 1.7 + 3.0) * 0.3 + rjVN(q * 4.3) * 0.2;",
      "    col = mix(rjC1, rjC2, smoothstep(0.45, 0.8, n)); col = mix(col, rjC3, smoothstep(0.6, 0.95, rjVN(q * 0.9 + 11.0)) * 0.8);",
      "    vec2 sc = floor(q * 6.0); float star = step(0.985, fract(sin(dot(sc, vec2(12.9, 78.2))) * 43758.5)) * (1.0 - smoothstep(0.12, 0.3, length(fract(q * 6.0) - 0.5)));",
      "    col += vec3(star) * (1.0 - smoothstep(0.02, 0.06, fwp));"
    ],
    // carbon fibre weave (fades to the weave's average far away)
    11: [
      "    vec2 q = P.xz * 9.0 + P.y * 9.0; vec2 c = floor(q); float w = mod(c.x + c.y, 2.0); vec2 f = fract(q);",
      "    float v = w > 0.5 ? smoothstep(0.0, 0.5, f.x) * smoothstep(1.0, 0.5, f.x) : smoothstep(0.0, 0.5, f.y) * smoothstep(1.0, 0.5, f.y);",
      "    col = mix(mix(rjC1, rjC2, v), mix(rjC1, rjC2, 0.5), smoothstep(0.004, 0.015, fwp));"
    ],
    // two-tone counter-shading: dark spine, pale belly
    12: [
      "    col = mix(rjC2, rjC1, smoothstep(-0.25, 0.35, ny + P.y * 0.15)); col = mix(col, rjC3, (1.0 - smoothstep(0.01, 0.03, abs(ny - 0.05))) * 0.6);"
    ],
    // neon paint splash on black
    13: [
      "    vec2 q = P.xz + vec2(P.y * 0.8); float a = rjVN(q * 0.9 + 5.0) * 0.7 + rjVN(q * 3.1) * 0.3, b = rjVN(q * 0.8 + 31.0) * 0.7 + rjVN(q * 2.7 + 9.0) * 0.3, c = rjVN(q * 1.1 + 57.0) * 0.7 + rjVN(q * 3.5 + 2.0) * 0.3;",
      "    col = mix(col, rjC2, smoothstep(0.66, 0.68, a)); col = mix(col, rjC3, smoothstep(0.68, 0.7, b)); col = mix(col, vec3(1.0, 0.92, 0.15), smoothstep(0.72, 0.74, c));"
    ],
    // dazzle: bold zebra geometry
    14: [
      "    vec2 q = (P.xz + vec2(P.y * 0.5)) * 0.5; float s1 = sin(dot(q, vec2(1.6, 0.9)) * 2.2), s2 = sin(dot(q, vec2(-1.1, 1.7)) * 1.6 + 1.3);",
      "    col = (s1 * s2 > 0.0) ? rjC1 : rjC2; col = mix(col, rjC3, step(0.93, abs(s2)));"
    ],
    // display team: coloured wing tips and fin tops, and a cheat line sweeping back from the nose
    15: [
      "    float sx = abs(R.x) / max(rjDim.z, 1.0), hy = R.y / max(rjDim.w, 0.5);",
      "    float tip = step(0.66 + 0.16 * u, sx) + step(0.6 - 0.25 * (u - 0.8), hy) * step(0.55, u); col = mix(rjC1, rjC2, min(1.0, tip));",
      "    float cl = abs(P.y - 0.12 + 0.9 * (u - 0.3) * (u - 0.3)) - 0.13 * smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(0.75, 1.0, u)); col = mix(col, rjC3, (1.0 - smoothstep(0.0, fwp + 0.01, cl)) * step(abs(ny), 0.75) * (1.0 - step(0.45, sx)));",
      "    col = mix(col, rjC3, 1.0 - smoothstep(0.0, 0.02, abs(sx - 0.64 - 0.16 * u) - 0.012));"
    ],
    // honeycomb: hexagon cells in three tones with thin gaps
    16: [
      "    vec2 q = (P.xz + vec2(P.y * 0.8)) / 0.8, s = vec2(1.0, 1.7320508); vec4 hc = floor(vec4(q, q - vec2(0.5, 1.0)) / s.xyxy) + 0.5; vec4 h = vec4(q - hc.xy * s, q - (hc.zw + 0.5) * s);",
      "    bool hb = dot(h.xy, h.xy) < dot(h.zw, h.zw); vec2 hp = abs(hb ? h.xy : h.zw), id = hb ? hc.xy : hc.zw + 17.5; float e = 0.5 - max(dot(hp, s * 0.5), hp.x), r = rjPH(id) * 0.6 + rjPN(id * 0.3) * 0.5;",
      "    col = r < 0.5 ? rjC1 : (r < 0.7 ? rjC2 : rjC3); col *= 1.0 - 0.45 * (1.0 - smoothstep(0.025, 0.045 + fwp * 1.5, e));"
    ],
    // dragon scales: overlapping rows with a dark root and a bright rim
    17: [
      "    vec2 q = (abs(ny) > 0.55 ? P.xz : P.yz) * vec2(1.55, 1.2); q.y = -q.y; float d = 9.0, sh = 0.0, id = 0.0;",
      "    for (int k = 0; k < 2; k++) { float ro = floor(q.y) + float(k); vec2 c = vec2(floor(q.x + 0.5 * mod(ro, 2.0)) + 0.5 - 0.5 * mod(ro, 2.0), ro); float l = length((q - c) * vec2(1.0, 0.95)); if (l < 0.72 && d > 1.0) { d = l / 0.72; sh = (c.y - q.y + 0.72) / 1.44; id = rjPH(c); } }",
      "    d = min(d, 1.0); col = mix(rjC1 * 0.45, mix(rjC1, rjC2, id * 0.7), smoothstep(0.1, 0.75, sh)); col = mix(col, rjC3, smoothstep(0.8, 0.97, d) * 0.8);",
      "    col = mix(col, mix(rjC1, rjC2, 0.3), smoothstep(0.15, 0.4, fwp));"
    ],
    // molten rock: dark plates with glowing cracks, hotter toward the tail
    18: [
      "    vec2 q = P.xz + vec2(P.y * 0.8); vec2 w = q + 0.35 * vec2(rjPN(q * 1.7), rjPN(q * 1.7 + 9.0)); vec2 v = rjPV(w * 0.95); float heat = smoothstep(0.15, 0.9, u * 0.8 + rjPN(q * 0.5) * 0.5);",
      "    float cr = 1.0 - smoothstep(0.02, 0.06 + 0.12 * heat, v.x), hot = 1.0 - smoothstep(0.0, 0.05 + 0.03 * heat, v.x); col = rjC1 * (0.7 + 0.6 * v.y); col = mix(col, rjC2, cr); col = mix(col, rjC3, hot * heat);",
      "    rjGlowC = mix(rjC2 * cr, rjC3, hot * heat) * (0.25 + 0.55 * heat); rjPk = vec2(0.8, 0.0);"
    ],
    // circuit: glowing traces and nodes on a dark board
    19: [
      "    vec2 q = (P.xz + vec2(P.y * 0.9)) * 1.35, id = floor(q), f = fract(q) - 0.5; float h = rjPH(id), aa = fwp * 2.2 + 0.012;",
      "    float a = h < 0.4 ? abs(f.x) : h < 0.65 ? abs(f.y) : h < 0.85 ? abs(length(f - vec2(0.5)) - 0.5) : 0.5; float ln = 1.0 - smoothstep(0.035, 0.035 + aa, a); float nd = step(0.72, rjPH(id + 7.0)) * (1.0 - smoothstep(0.13, 0.13 + aa, length(f)));",
      "    col = rjC1 * (0.85 + 0.3 * rjPH(id + 3.0)); col = mix(col, rjC2, ln); col = mix(col, rjC3, nd); rjGlowC = (rjC2 * ln * 0.45 + rjC3 * nd * 0.6) * (1.0 - smoothstep(0.1, 0.4, fwp));"
    ],
    // ocean swell: rolling bands with foam on the crests
    20: [
      "    vec2 q = P.xz + vec2(P.y * 0.7); float w = q.y * 0.85 + 0.7 * sin(q.x * 1.1 + q.y * 0.25) + 0.5 * rjPN(q * 0.7); float b = fract(w), r = rjPN(q * vec2(3.0, 5.0));",
      "    col = mix(rjC1, rjC2, smoothstep(0.0, 0.85, b)); col = mix(col, rjC3, smoothstep(0.8, 0.84 + fwp, b + 0.14 * r) * (1.0 - smoothstep(0.985 - fwp, 1.0, b)));"
    ],
    // blossom: five-petalled flowers drifting back along the airframe
    21: [
      "    vec2 q = (P.xz + vec2(P.y * 0.8)) * 0.82; col = mix(rjC1, rjC1 * 0.72, u);",
      "    for (int k = 0; k < 2; k++) { vec2 g = q * (k == 0 ? 1.0 : 1.9) + float(k) * 5.3, id = floor(g); float h = rjPH(id + float(k) * 31.0); vec2 f = fract(g) - 0.5 - 0.3 * (vec2(rjPH(id + 3.1), rjPH(id + 8.7)) - 0.5);",
      "      float an = atan(f.y, f.x) + h * 6.28, l = length(f), pe = 0.17 + 0.13 * pow(abs(cos(an * 2.5)), 0.7) - 0.035 * smoothstep(0.93, 1.0, abs(cos(an * 2.5))); float on = step(0.34, h) * (1.0 - smoothstep(pe, pe + 0.012 + fwp, l));",
      "      vec3 pc = mix(rjC3, rjC2, smoothstep(0.02, 0.2, l)); pc = mix(pc, vec3(1.0, 0.86, 0.35), 1.0 - smoothstep(0.035, 0.05, l)); col = mix(col, pc, on); }"
    ],
    // leopard rosettes
    22: [
      "    vec2 q = P.xz + vec2(P.y * 0.8); vec2 w = q * 1.05 + 0.4 * vec2(rjPN(q * 2.3), rjPN(q * 2.3 + 5.0)); vec2 v = rjPV(w); float n = rjPN(q * 5.0);",
      "    float ring = smoothstep(0.16, 0.2 + fwp, v.x + 0.1 * n) * (1.0 - smoothstep(0.42, 0.46 + fwp, v.x + 0.12 * n)) * step(0.3, n + 0.25 * v.y); col = mix(rjC1, rjC3, smoothstep(0.42, 0.5, v.x)); col = mix(col, rjC2, ring);"
    ],
    // golden cracks: polished lacquer mended with metal
    23: [
      "    vec2 q = P.xz + vec2(P.y * 0.8); vec2 w = q + 0.3 * vec2(rjPN(q * 1.3), rjPN(q * 1.3 + 9.0)); vec2 v = rjPV(w * 0.55); float cr = 1.0 - smoothstep(0.018, 0.028 + fwp, v.x * (0.7 + 0.8 * rjPN(q * 2.0)));",
      "    col = mix(rjC1, rjC3, step(0.8, v.y)); col = mix(col, rjC2, cr); rjPk = mix(rjPk, vec2(0.2, 1.0), cr);"
    ],
    // marble: soft clouds and thin veins
    24: [
      "    vec2 q = P.xz + vec2(P.y * 0.9); float n = rjPN(q * 0.8) * 0.5 + rjPN(q * 1.9 + 3.0) * 0.3 + rjPN(q * 4.1) * 0.2; float ve = abs(sin((q.x * 0.8 + q.y * 0.5 + n * 3.4) * 1.5)), v2 = abs(sin((q.x * -0.5 + q.y * 0.9 + n * 4.5) * 2.2));",
      "    col = mix(rjC1, rjC2, smoothstep(0.35, 0.8, n) * 0.55); col = mix(col, rjC2, (1.0 - smoothstep(0.0, 0.12, ve)) * 0.8); float th = 1.0 - smoothstep(0.01, 0.03 + fwp, v2); col = mix(col, rjC3, th * 0.85); rjPk = mix(rjPk, vec2(0.25, 0.9), th * 0.7);"
    ],
    // retro grid: a dusk fade with glowing grid lines toward the tail
    25: [
      "    vec2 q = P.xz + vec2(0.0, P.y * 0.6), g = abs(fract(q / 0.75) - 0.5) * 0.75; float ln = 1.0 - smoothstep(0.018, 0.03 + fwp, 0.375 - max(g.x, g.y)), k = smoothstep(0.3, 0.6, u);",
      "    col = mix(rjC1, rjC2, smoothstep(0.05, 0.95, u)); col = mix(col, rjC3, ln * k); float sun = 1.0 - smoothstep(0.0, 0.01, abs(u - 0.3) - 0.012); col = mix(col, rjC3, sun); rjGlowC = rjC3 * (ln * k * 0.5 + sun * 0.5);"
    ],
    // raptor feathers: long overlapping vanes, darker at the tips
    26: [
      "    vec2 q = vec2((abs(ny) > 0.55 ? P.x : P.y) * 1.9, -P.z * 0.62); float d = 9.0, sh = 0.0, id = 0.0, qx = 0.0;",
      "    for (int k = 0; k < 2; k++) { float ro = floor(q.y) + float(k), o = 0.5 * mod(ro, 2.0); vec2 c = vec2(floor(q.x + o) + 0.5 - o, ro); vec2 r = q - c; float l = length(r * vec2(1.0, 0.86)); if (l < 0.78 && d > 1.0) { d = l / 0.78; sh = (0.9 - r.y) / 1.8; id = rjPH(c); qx = r.x; } }",
      "    d = min(d, 1.0); float barb = 0.5 + 0.5 * sin((abs(qx) * 2.0 + sh * 3.0) * 26.0); col = mix(mix(rjC1, rjC2, u * u * 0.75), rjC2, smoothstep(0.35, 0.95, sh) * (0.7 + 0.3 * id)); col *= 0.92 + 0.12 * barb * (1.0 - smoothstep(0.02, 0.06, fwp)); col = mix(col, rjC3, (1.0 - smoothstep(0.015, 0.035 + fwp, abs(qx))) * 0.8); col *= 1.0 - 0.45 * smoothstep(0.86, 1.0, d);"
    ],
    // dipped: liquid metal running back from the nose in drips
    27: [
      "    float la = P.x + P.y * 0.9, ln = 0.3 + 0.16 * rjPN(vec2(la * 1.6, 3.0)) + 0.16 * pow(rjPN(vec2(la * 3.7, 8.0)), 2.0), e = u - ln; float m = 1.0 - smoothstep(-0.001, 0.001 + fwp * 0.06, e);",
      "    col = mix(rjC1, rjC2, m); col = mix(col, rjC3, (1.0 - smoothstep(0.0, 0.006, abs(e + 0.006))) * 0.8); rjPk = mix(rjPk, vec2(0.14, 1.0), m);"
    ],
    // brushstrokes: broad dry strokes across the airframe
    28: [
      "    vec2 q = vec2(P.x * 0.8 + P.z * 0.6, P.z * 0.8 - P.x * 0.6) + vec2(P.y * 0.8); float br = rjPN(vec2(q.x * 0.7, q.y * 9.0)) * 0.22;",
      "    float a = rjPN(vec2(q.x * 0.35, q.y * 1.5)) + br, b = rjPN(vec2(q.x * 0.4 + 13.0, q.y * 1.7 + 4.0)) + br; col = mix(rjC1, rjC2, smoothstep(0.6, 0.63 + fwp, a)); col = mix(col, rjC3, smoothstep(0.7, 0.73 + fwp, b));"
    ],
    // contour lines of an imaginary map
    29: [
      "    vec2 q = P.xz + vec2(P.y * 0.8); float n = (rjPN(q * 0.45) * 0.7 + rjPN(q * 1.1 + 6.0) * 0.3) * 13.0, w = fwidth(n) + 0.05; float l = 1.0 - smoothstep(0.5, 1.5, abs(fract(n) - 0.5) / w), m = step(fract(floor(n) / 4.0 + 0.01), 0.1);",
      "    col = mix(rjC1, rjC1 * 1.5, floor(n) / 13.0); col = mix(col, m > 0.5 ? rjC3 : rjC2, l * (1.0 - smoothstep(0.4, 0.9, w)));"
    ],
    // facets: triangles shading from colour to colour, like cut gemstone
    30: [
      "    vec2 q = (P.xz + vec2(P.y * 0.7)) / 1.15; q.x += q.y * 0.5; vec2 id = floor(q), f = fract(q); float tr = step(1.0, f.x + f.y), h = rjPH(id + tr * 41.0); float t = clamp(u * 1.15 + (h - 0.5) * 0.5, 0.0, 1.0);",
      "    col = t < 0.5 ? mix(rjC1, rjC2, t * 2.0) : mix(rjC2, rjC3, t * 2.0 - 1.0); col *= 0.72 + 0.5 * rjPH(id + tr * 41.0 + 5.0);"
    ],
    // split: one colour on each side, with a seam down the spine
    31: [
      "    float s = P.x + 0.12 * sin(P.z * 1.4); col = mix(rjC1, rjC2, smoothstep(-0.004 - fwp, 0.004 + fwp, s)); col = mix(col, rjC3, 1.0 - smoothstep(0.05, 0.06 + fwp, abs(s)));"
    ],
    // halftone: printed dots growing toward the tail
    32: [
      "    vec2 q = (P.xz + vec2(P.y * 0.8)) * 2.6; q = vec2(q.x + q.y, q.y - q.x) * 0.7071; float r = 0.62 * smoothstep(0.12, 0.95, u); float d = 1.0 - smoothstep(r - 0.03 - fwp * 2.0, r + 0.03 + fwp * 2.0, length(fract(q) - 0.5));",
      "    col = mix(rjC1, mix(rjC2, rjC3, smoothstep(0.45, 1.0, u)), d * step(0.02, r));"
    ]
  };
  const VARS = { rjVN: "rjPN" };
  P.designs = Object.keys(PATS).map(Number);
  P.DECL = "\n" + [
    "uniform vec3 rjC1; uniform vec3 rjC2; uniform vec3 rjC3; uniform vec4 rjDim; uniform vec4 rjPFx; uniform vec3 rjPF1; uniform vec3 rjPF2;",
    "vec3 rjPCol = vec3(0.0); vec3 rjGlowC = vec3(0.0); vec2 rjPk = vec2(0.5, 0.0); float rjPMask = 1.0;",
    "float rjPH(vec2 p){ p = mod(p, 289.0); return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }",
    "float rjPN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(rjPH(i), rjPH(i + vec2(1.0, 0.0)), f.x), mix(rjPH(i + vec2(0.0, 1.0)), rjPH(i + vec2(1.0, 1.0)), f.x), f.y); }",
    // cells: x = how far inside its cell a point is (0 on a border), y = the cell's random number
    "vec2 rjPV(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0, h = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 r = g + vec2(rjPH(i + g), rjPH(i + g + 19.7)) - f; float d = length(r); if (d < a) { b = a; a = d; h = rjPH(i + g + 5.3); } else if (d < b) b = d; } return vec2(b - a, h); }"
  ].join("\n") + "\n";
  /** The design as GLSL: fills rjPCol, rjPk and rjGlowC from a position and a normal in airframe space. */
  P.code = function (n, pos, nrm) {
    const body = (PATS[n] || []).join("\n").replace(/\brjVN\b/g, VARS.rjVN);
    return "{\n  vec3 R = " + pos + ", P = R * clamp(16.0 / rjDim.y, 0.4, 1.25); float u = clamp((R.z - rjDim.x) / rjDim.y, 0.0, 1.0), ny = normalize(" + nrm + ").y; vec3 col = rjC1; float fwp = length(fwidth(P.xz + vec2(P.y))) + 1e-4;\n" +
      "  rjPk = rjPFx.xy;\n" + body + "\n  rjPCol = col;\n}";
  };
  /** Colour-shift paint: the colour turns with the angle it is seen at (after the normal is final). */
  P.FLIP = "{ float rjFv = 1.0 - abs(dot(normalize(vViewPosition), normal)); vec3 rjFc = mix(rjPF1, rjPF2, smoothstep(0.25, 0.72, rjFv)); float rjFd = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) / max(dot(rjC1, vec3(0.3, 0.59, 0.11)), 0.004); diffuseColor.rgb = mix(diffuseColor.rgb, rjFc * clamp(rjFd, 0.45, 1.3), smoothstep(0.03, 0.3, rjFv) * rjPFx.z * rjPMask); }";

  /* ---------------- paint jobs ---------------- */
  // finish: roughness, metalness
  const FIN = (P.FINISH = { gloss: ["Gloss", 0.24, 0.05], satin: ["Satin", 0.46, 0.08], matte: ["Matte", 0.85, 0.02], pearl: ["Metallic", 0.3, 0.55], chrome: ["Chrome", 0.1, 1] });
  P.GROUPS = [["basic", "Basic"], ["camo", "Camo"], ["metal", "Metal"], ["shift", "Colour-shift"], ["design", "Designs"], ["team", "Teams"], ["earned", "Earned"], ["mix", "Mix your own"]];
  const L = (RJ.PAINTS = { factory: { name: "Factory", body: null, group: "basic" } });
  const add = (group, id, name, pattern, c, fin, more) => { const f = FIN[fin || "satin"]; L[id] = Object.assign({ name, group, pattern, c, accent: c[2], rough: f[1], metal: f[2] }, more || {}); };
  const dim = (h, k) => { const c = new THREE.Color(h); return ((c.r * k * 255) << 16) | ((c.g * k * 255) << 8) | (c.b * k * 255); };
  const solid = (group, id, name, h, fin, more) => { const f = FIN[fin || "gloss"]; L[id] = Object.assign({ name, group, body: h, trim: dim(h, 0.7), accent: dim(h, 0.45), rough: f[1], metal: f[2] }, more || {}); };
  for (const [id, name, h] of [["black", "Black", 0x0c0d0f], ["white", "White", 0xf1f2f0], ["silvergrey", "Light grey", 0xa9afb4], ["grey", "Dark grey", 0x4a4f55], ["red", "Red", 0xc4121c], ["maroon", "Maroon", 0x5c0f1a], ["orange", "Orange", 0xf06a0a], ["yellow", "Yellow", 0xf5c400], ["lime", "Lime", 0x86d115],
    ["green", "Green", 0x14803a], ["teal", "Teal", 0x0b8d8c], ["sky", "Sky blue", 0x4db1ee], ["blue", "Blue", 0x1550cf], ["navy", "Navy", 0x0c1f4f], ["purple", "Purple", 0x6420b4], ["pink", "Pink", 0xf2559f], ["tan", "Tan", 0xb8976a], ["brown", "Brown", 0x54361f]]) solid("basic", id, name, h);
  solid("basic", "matteblack", "Matte black", 0x141517, "matte"); solid("basic", "matteolive", "Matte olive", 0x4a5230, "matte"); solid("basic", "mattered", "Matte red", 0x9c1016, "matte"); solid("basic", "matteblue", "Matte blue", 0x1b3f7a, "matte");

  add("camo", "splinter", "Splinter", 1, [0x6b7a5a, 0x3d4a35, 0x9a9070]);
  add("camo", "digital", "Digital grey", 2, [0x8a9199, 0x5d656e, 0x3c434b]);
  add("camo", "digidesert", "Digital desert", 2, [0xc9ab7a, 0xa17f50, 0x6f5434]);
  add("camo", "digiocean", "Digital ocean", 2, [0x3f7fae, 0x1f4f7c, 0x0d2a47]);
  add("camo", "woodland", "Woodland", 3, [0x56653f, 0x2f3824, 0x7a6845]);
  add("camo", "desertcamo", "Desert", 3, [0xcbb084, 0x9b7a4d, 0xe2d2ae]);
  add("camo", "snowcamo", "Winter", 3, [0xe8ecef, 0xaab3bb, 0x6c757d]);
  add("camo", "navalcamo", "Naval", 3, [0x7f9db3, 0x4a6b85, 0x2b4257]);
  add("camo", "urbancamo", "Urban", 1, [0x8b8f93, 0x2a2c2f, 0xd2d4d4]);
  add("camo", "redcamo", "Crimson", 1, [0x8c1420, 0x1a1012, 0x4a0c14]);
  add("camo", "pinkcamo", "Pink", 3, [0xf58bbd, 0xd13f86, 0xffd3e6]);
  add("camo", "purplecamo", "Violet", 2, [0x7a4fc0, 0x43267f, 0x1c1038]);
  add("camo", "hexcamo", "Hex", 16, [0x5d6b58, 0x36423a, 0x8c8a68]);
  add("camo", "hexnight", "Hex night", 16, [0x23272e, 0x12151a, 0x3b4654]);
  add("camo", "brushcamo", "Brushstroke", 28, [0x6f7a4e, 0x2b3320, 0xa08a58]);
  add("camo", "tigercamo", "Tiger stripe", 4, [0x5f6b3b, 0x16190f, 0x2c3320]);
  add("camo", "ghost", "Ghost grey", 12, [0xb3b8bd, 0x7f868d, 0x9aa1a8]);
  add("camo", "arctic", "Arctic", 12, [0xe9edf0, 0x9aa4ad, 0xc0392b]);
  add("camo", "desert", "Sand", 12, [0xc4a77d, 0x8a6f4c, 0x5b4a33]);
  add("camo", "jungle", "Jungle", 12, [0x4b5a36, 0x2f3a22, 0xb59b3c]);
  add("camo", "dazzle", "Dazzle", 14, [0xf2f2ee, 0x15161a, 0x3d6fd8]);

  const metal = (id, name, h, r, more) => { solid("metal", id, name, h, "chrome", Object.assign({ rough: r }, more || {})); };
  metal("chrome", "Chrome", 0xe3e7ea, 0.07); metal("blackchrome", "Black chrome", 0x3a3d42, 0.08); metal("gold", "Gold", 0xffc65a, 0.16); metal("rosegold", "Rose gold", 0xeaa48c, 0.17); metal("copper", "Copper", 0xd9793f, 0.2); metal("bronze", "Bronze", 0x9a6b35, 0.28);
  metal("titanium", "Titanium", 0x8b8a88, 0.34); metal("brushed", "Brushed aluminium", 0xc6cacd, 0.4); metal("bluechrome", "Blue chrome", 0x2f74ff, 0.09); metal("redchrome", "Red chrome", 0xf0202c, 0.09); metal("greenchrome", "Green chrome", 0x1fc35a, 0.09); metal("purplechrome", "Purple chrome", 0x9238f0, 0.09); metal("pinkchrome", "Pink chrome", 0xff5fae, 0.1);
  add("metal", "goldhex", "Gold honeycomb", 16, [0xffc65a, 0xc98a1e, 0x8a5a12], "chrome", { rough: 0.2 });
  add("metal", "goldsplit", "Gold and black", 31, [0xffc65a, 0x0d0d0f, 0xf3e2b0], "chrome", { rough: 0.17 });

  const shift = (id, name, c, a, b, fin) => { const f = FIN[fin || "pearl"]; solid("shift", id, name, c, fin || "pearl", { flip: [a, b], rough: f[1], metal: f[2] }); };
  shift("chameleon", "Chameleon", 0x0f8a4c, 0x2036c8, 0x9a1fd0); shift("aurora", "Aurora", 0x0c9aa6, 0x7a3df0, 0xff4fa8); shift("inferno", "Inferno", 0x9c0d14, 0xff6a10, 0xffd23c); shift("midnight", "Midnight", 0x0a1238, 0x1d4fd8, 0x27d6ff);
  shift("oilslick", "Oil slick", 0x1c1730, 0x7a2fd0, 0x1fd0a0, "chrome"); shift("pearlwhite", "Pearl white", 0xe9e6ea, 0xf0a9d0, 0x8fc6ff); shift("sunburst", "Sunburst", 0xd99a10, 0xf0421c, 0xc01f8c); shift("beetle", "Beetle", 0x173a1c, 0x2fa63a, 0xe0c22a, "chrome");

  add("design", "tiger", "Tiger", 4, [0xf08c1a, 0x141414, 0xf7e7c6]);
  add("design", "whitetiger", "White tiger", 4, [0xeef0ee, 0x17191c, 0x9fb4c4]);
  add("design", "leopard", "Leopard", 22, [0xd9a352, 0x1d130c, 0x9a6328]);
  add("design", "flames", "Hot-rod flames", 5, [0x111215, 0xff8a1c, 0xffe14d], "gloss");
  add("design", "blueflames", "Blue flames", 5, [0x0b0d14, 0x1a6bff, 0x8df0ff], "gloss");
  add("design", "lava", "Lava", 18, [0x17110f, 0xe03a08, 0xffb52a], "matte");
  add("design", "ice", "Frozen core", 18, [0x16283a, 0x1f9be0, 0xc8f6ff], "matte");
  add("design", "dragon", "Dragon scales", 17, [0x8c1218, 0xc62a1a, 0xf0b440], "pearl");
  add("design", "seaserpent", "Serpent scales", 17, [0x0c5a52, 0x1a9c78, 0xb8f0a0], "pearl");
  add("design", "feathers", "Raptor feathers", 26, [0xb98a58, 0x3a2416, 0xf1e2c4]);
  add("design", "phoenix", "Phoenix", 26, [0xffb020, 0xb81410, 0xfff0a8], "gloss");
  add("design", "blossom", "Cherry blossom", 21, [0x1b2340, 0xffc4da, 0xf0629a], "gloss");
  add("design", "whiteblossom", "White blossom", 21, [0x9fd0e6, 0xffffff, 0xf7b7cf], "gloss");
  add("design", "swell", "Ocean swell", 20, [0x0a2c5c, 0x2a86c4, 0xf2fafc], "gloss");
  add("design", "galaxy", "Galaxy", 10, [0x070a1f, 0x5b2a9e, 0x1fb5c9], "gloss");
  add("design", "sunset", "Sunset fade", 9, [0x4b1d78, 0xe0367a, 0xffb347], "gloss");
  add("design", "retrogrid", "Retro grid", 25, [0x1a0b3c, 0xd0287e, 0x35e6ff], "gloss");
  add("design", "circuit", "Circuit", 19, [0x08130f, 0x16d67a, 0xd4ff5a]);
  add("design", "circuitred", "Red circuit", 19, [0x0e0c12, 0xff2a3a, 0xffc04a]);
  add("design", "goldcracks", "Golden cracks", 23, [0x101114, 0xffc65a, 0x191b20], "gloss");
  add("design", "whitecracks", "Ivory and gold", 23, [0xf0ece2, 0xe0a52a, 0xe2dccd], "gloss");
  add("design", "marble", "White marble", 24, [0xeeecea, 0x8c9096, 0xc99a3c], "gloss");
  add("design", "blackmarble", "Black marble", 24, [0x0f1012, 0x3c4046, 0xe0b04a], "gloss");
  add("design", "golddip", "Gold dip", 27, [0x111216, 0xffc65a, 0xfff0c0], "gloss");
  add("design", "chromedip", "Chrome dip", 27, [0xb81420, 0xe3e7ea, 0xffffff], "gloss");
  add("design", "gemstone", "Gemstone", 30, [0x1238b0, 0x8a28d8, 0xff4c98], "pearl");
  add("design", "emerald", "Emerald", 30, [0x04402a, 0x0f9a58, 0xb0f080], "pearl");
  add("design", "carbon", "Carbon fibre", 11, [0x1a1b1e, 0x3a3d43, 0x000000], "gloss", { rough: 0.3, metal: 0.4, accent: 0xd8ff2f });
  add("design", "contour", "Contour map", 29, [0x23352c, 0x8fc09a, 0xffc24a]);
  add("design", "halftone", "Halftone", 32, [0xf7d21a, 0xe0222c, 0x16181c], "gloss");
  add("design", "neon", "Neon splash", 13, [0x0d0d10, 0xff2fa8, 0x2bff88], "gloss", { accent: 0xffef2b });
  add("design", "lightning", "Lightning", 8, [0x18191f, 0x2fd3ff, 0xeaffff], "gloss");
  add("design", "stripes", "Racing stripes", 6, [0x1f4fbf, 0xf4f4f2, 0xc8102e], "gloss");
  add("design", "checkers", "Checkered", 7, [0xd8d9d6, 0x151515, 0xd4202a], "gloss");
  add("design", "split", "Fire and ice", 31, [0xd8201c, 0x1a6ee0, 0xf4f4f2], "gloss");

  add("team", "blueangels", "Blue Angels tribute", 15, [0x0d2c6c, 0xf2b705, 0xf2b705], "gloss");
  add("team", "thunderbirds", "Thunderbirds tribute", 15, [0xf2f2f0, 0xc8102e, 0x0d2c6c], "gloss");
  add("team", "redarrows", "Red Arrows tribute", 15, [0xc8102e, 0xf2f2f0, 0x0d2c6c], "gloss");
  add("team", "racer", "Racer", 15, [0xf2f2f0, 0xc8102e, 0x15161a], "gloss");
  add("team", "shadow", "Shadow", 15, [0x1f2226, 0x7d1f1f, 0x7d1f1f], "matte");
  add("team", "goldteam", "Night and gold", 15, [0x101114, 0xe0a52a, 0xe0a52a], "gloss");
  add("team", "mintteam", "Mint display", 15, [0x9fe3cc, 0x10403c, 0xffffff], "gloss");
  add("team", "sunteam", "Sunrise display", 15, [0xff7a1c, 0x5a1470, 0xffe08a], "gloss");
  const groupOf = (k, v) => v.group || (/^(ace|beast)_/.test(k) ? "earned" : "");

  /* ---------------- a player's own mix ---------------- */
  const hex6 = (n) => ("00000" + (n >>> 0).toString(16)).slice(-6);
  const MIX = /^mix:(\d{1,2}):([a-z]+):([0-9a-f]{6})-([0-9a-f]{6})-([0-9a-f]{6})$/;
  P.parseMix = function (s) {
    const m = MIX.exec(s || ""); if (!m || !FIN[m[2]] || (+m[1] && !PATS[+m[1]])) return null;
    return { pattern: +m[1], fin: m[2], c: [m[3], m[4], m[5]].map((h) => parseInt(h, 16)) };
  };
  P.mixId = (o) => "mix:" + o.pattern + ":" + o.fin + ":" + o.c.map(hex6).join("-");
  P.ensure = function (livery) {
    if (typeof livery !== "string" || livery.slice(0, 4) !== "mix:" || L[livery]) return livery;
    const o = P.parseMix(livery); if (!o) return null;
    const f = FIN[o.fin];
    for (const k in L) if (k.slice(0, 4) === "mix:" && Object.values((RJ.settings && RJ.settings.paint) || {}).indexOf(k) < 0) delete L[k]; // mixes no jet wears any more
    L[livery] = { name: "Your own mix", group: "mix", hidden: true, pattern: o.pattern, body: o.pattern ? undefined : o.c[0], trim: o.pattern ? undefined : o.c[1], c: o.c, accent: o.c[2], rough: f[1], metal: f[2] };
    return livery;
  };
  /** A paint colour as the shaders need it: picked on screen, mixed as light (the game keeps three's own conversion
   * off). The floor keeps black jets from swallowing their own shape. */
  P.color = (h) => { const c = new THREE.Color(h == null ? 0x808080 : h); if (!(THREE.ColorManagement && THREE.ColorManagement.enabled)) { c.r = Math.pow(c.r, 1.9); c.g = Math.pow(c.g, 1.9); c.b = Math.pow(c.b, 1.9); } c.r = Math.max(c.r, 0.008); c.g = Math.max(c.g, 0.008); c.b = Math.max(c.b, 0.008); return c; };
  P.uniforms = function (PJ, pattern) {
    const c = PJ.c || [PJ.body, PJ.trim, PJ.accent], C = (h) => ({ value: P.color(h) }), fl = PJ.flip || [0, 0];
    return { rjPat: { value: pattern != null ? pattern : PJ.pattern || 0 }, rjC1: C(c[0]), rjC2: C(c[1]), rjC3: C(c[2]), rjDim: { value: new THREE.Vector4(0, 16, 5, 2) },
      rjPFx: { value: new THREE.Vector4(PJ.rough != null ? PJ.rough : 0.46, PJ.metal != null ? PJ.metal : 0.08, PJ.flip ? 1 : 0, 0) }, rjPF1: C(fl[0]), rjPF2: C(fl[1]) };
  };
  /** Does this livery repaint a detailed model? (Airliners keep the paint they came with.) */
  P.applies = (livery) => { const p = livery && livery !== "factory" && !/^al_/.test(livery) && L[P.ensure(livery)]; return !!(p && (p.pattern || p.body != null)); };

  /* ---------------- detailed models ---------------- */
  const W3 = "vec3(0.2126, 0.7152, 0.0722)";
  const inject = function (sh, U, n, flip) {
    const C = RJ.custom, r = +THREE.REVISION, uv = r >= 151 ? "vMapUv" : "vUv", dec = r >= 152 ? (s) => s : (s) => "mapTexelToLinear(" + s + ")";
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + C.V_DECL).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + C.V_MAIN);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\n" + C.V_FRAG + "\nuniform vec2 rjPM;" + P.DECL)
      .replace("#include <color_fragment>", ["#include <color_fragment>",
        P.code(n, "vRjDP", "vRjDN"),
        "{ float rjTl = dot(diffuseColor.rgb, " + W3 + "), rjTb = rjTl; vec3 rjTc = diffuseColor.rgb;",
        "#ifdef USE_MAP",
        // the picture against a blurred copy of itself: what is left is panel lines, stencils and wear
        "  vec3 rjTv = " + dec("texture2D(map, " + uv + ", 4.0)") + ".rgb * diffuse; rjTb = dot(rjTv, " + W3 + "); rjTc = max(rjTc, rjTv);",
        "#endif",
        "  rjPMask = smoothstep(rjPM.x, rjPM.y, max(rjTc.r, max(rjTc.g, rjTc.b))); /* strong but dark colours are paint too, black rubber is not */ float rjDt = clamp(pow(max(rjTl, 1e-4) / max(rjTb, 1e-4), 0.65), 0.5, 1.3);",
        "  diffuseColor.rgb = mix(diffuseColor.rgb, min(rjPCol * rjDt, vec3(1.0)), rjPMask); rjGlowC *= rjPMask; }",
        "// RJ_DECAL_HERE"].join("\n"))
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, clamp(rjPk.x + (roughnessFactor - 0.5) * 0.12, 0.05, 1.0), rjPMask);")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, rjPk.y, rjPMask);")
      .replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n" + (flip ? P.FLIP : ""))
      // polished paint under a lamp: keep the glint, not a white blot that blooms over the whole jet
      .replace("#include <lights_fragment_end>", "#include <lights_fragment_end>\nreflectedLight.directSpecular = mix(reflectedLight.directSpecular, min(reflectedLight.directSpecular, vec3(0.45)), rjPMask);")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += rjGlowC;");
  };
  /** How bright a part's paint is where the part really uses its picture (sampled at its own vertices), so skin can be
   * told from tyres, bays and intakes. */
  const pics = new WeakMap(), lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  function picture(t) {
    if (pics.has(t)) return pics.get(t);
    let d = null;
    try { const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(t.image, 0, 0, 64, 64); d = x.getImageData(0, 0, 64, 64).data; } catch (e) { /* unreadable: assume mid grey */ }
    pics.set(t, d); return d;
  }
  function lumOf(m, parts) {
    const base = 0.2126 * m.color.r + 0.7152 * m.color.g + 0.0722 * m.color.b; if (!m.map || !m.map.image) return base;
    const d = picture(m.map), a = []; if (!d) return base * 0.2;
    for (const o of parts) { const uv = o.geometry.attributes.uv; if (!uv) continue; const step = Math.max(1, Math.floor(uv.count / 160)); for (let i = 0; i < uv.count; i += step) { let u = uv.getX(i), v = uv.getY(i); u -= Math.floor(u); v -= Math.floor(v); if (m.map.flipY) v = 1 - v; const k = (Math.min(63, Math.floor(v * 64)) * 64 + Math.min(63, Math.floor(u * 64))) * 4; a.push(0.2126 * lin(d[k]) + 0.7152 * lin(d[k + 1]) + 0.0722 * lin(d[k + 2])); } }
    a.sort((p, q) => p - q); return base * (a.length ? a[Math.floor(a.length * 0.6)] : 0.2);
  }
  const clones = new Map(), KEEP = 160; // painted copies of the shared materials, oldest dropped first
  P.gltf = function (g, holder, id, livery) {
    const C = RJ.custom; if (!C || !P.applies(livery)) return;
    const PJ = L[livery], n = PJ.pattern || (/^(ace|beast)_/.test(livery) ? 15 : 0), meshes = C.artMeshes(holder, g);
    if (!meshes.length) return;
    C.bakeModel(g, meshes, id);
    // the jet's own skin brightness, weighted by how much of the model wears each material
    const use = new Map(), parts = new Map(), lum = new Map(); let sum = 0;
    for (const o of meshes) for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (C.paintable(m)) { const w = o.geometry.attributes.position.count; use.set(m, (use.get(m) || 0) + w); sum += w; if (parts.has(m)) parts.get(m).push(o); else parts.set(m, [o]); }
    for (const [m, os] of parts) lum.set(m, lumOf(m, os));
    const rank = [...use].map(([m, w]) => [lum.get(m), w]).sort((p, q) => q[0] - p[0]); let ref = 0.05, acc = 0;
    for (const [l, w] of rank) { acc += w; ref = l; if (acc >= sum * 0.35) break; }
    const d = g.userData.dims || { minZ: -8, len: 16, span: 10, height: 4, minY: -2 }, U = P.uniforms(PJ, n), flip = !!PJ.flip;
    U.rjDim.value.set(d.minZ, Math.max(1, d.len), d.span / 2, d.minY + d.height);
    delete U.rjPat;
    const wear = (mt) => {
      if (!C.paintable(mt)) return mt;
      if (lum.get(mt) < ref * 0.12 && use.size > 1) return mt; // tyres, bays, intakes
      const k = mt.uuid + "|" + id + "|" + livery;
      let m = clones.get(k);
      if (m) { clones.delete(k); clones.set(k, m); return m; }
      m = mt.clone();
      const base = Math.max(mt.userData.rjEnvBase != null ? mt.userData.rjEnvBase : mt.envMapIntensity, PJ.metal > 0.7 ? 1.25 : PJ.rough < 0.35 ? 1.05 : 0.8);
      m.envMapIntensity = base; m.userData = Object.assign({}, mt.userData, { rjPainted: true, rjEnvBase: base });
      const own = Object.assign({ rjPM: { value: mt.map ? new THREE.Vector2(ref * 0.05, ref * 0.2) : new THREE.Vector2(-2, -1) } }, U), prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) { if (prev) prev.call(mt, sh, r); inject(sh, own, n, flip); };
      m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(mt) : "") + "|rjPaint" + n + (flip ? "f" : ""); };
      clones.set(k, m);
      if (clones.size > KEEP) { const old = clones.keys().next().value; clones.get(old).dispose(); clones.delete(old); }
      return m;
    };
    const made = new Set();
    for (const o of meshes) { o.material = Array.isArray(o.material) ? o.material.map(wear) : wear(o.material); for (const m of Array.isArray(o.material) ? o.material : [o.material]) if (m.userData.rjPainted) made.add(m); }
    if (RJ.lighting && RJ.lighting.track && made.size) RJ.lighting.track([...made]);
  };

  /* ---------------- hangar: the Paint section ---------------- */
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]), css = (h) => "#" + hex6(h);
  const ui = { tab: null, jet: null };
  function swatch(k, v) {
    const S = RJ.PAINT_SWATCHES, i = S ? S.ids.indexOf(k) : -1;
    if (i >= 0) return `background-image:url(${S.url});background-size:${S.cols * 100}% ${S.rows * 100}%;background-position:${(i % S.cols) / Math.max(1, S.cols - 1) * 100}% ${Math.floor(i / S.cols) / Math.max(1, S.rows - 1) * 100}%`;
    if (k === "factory") return "background:repeating-linear-gradient(135deg,#8b949c 0 8px,#79828a 8px 16px)";
    const c = v.c || [v.body, v.trim, v.accent]; return `background:linear-gradient(100deg,${css(c[0])} 0 55%,${css(c[1])} 55% 80%,${css(c[2] == null ? c[1] : c[2])} 80%)`;
  }
  const cur = (id) => ((RJ.settings.paint || {})[id]) || "factory";
  const start = (id) => P.parseMix(cur(id)) || (() => { const v = L[cur(id)] || {}, c = (v.c || [v.body, v.trim, v.accent]).map((h) => (h == null ? null : h)); return { pattern: v.pattern || 0, fin: "gloss", c: [c[0] == null ? 0x1550cf : c[0], c[1] == null ? 0xf4f4f2 : c[1], c[2] == null ? 0xf5c400 : c[2]] }; })();
  P.renderUI = function (id) {
    const box = document.getElementById("hg-paint"); if (!box) return;
    const now = P.ensure(cur(id)) || "factory", v = L[now] || L.factory;
    if (ui.jet !== id || !ui.tab) { ui.jet = id; ui.tab = now.slice(0, 4) === "mix:" ? "mix" : groupOf(now, v) || "basic"; }
    const has = (gr) => gr === "mix" || Object.entries(L).some(([k, p]) => !p.hidden && groupOf(k, p) === gr);
    let h = `<div class="pt-now"><span class="pt-sw" style="${swatch(now, v)}"></span><b>${esc(v.name)}</b></div><div class="pt-tabs" role="tablist">` + P.GROUPS.filter(([g]) => has(g)).map(([g, n]) => `<button class="chip" role="tab" data-ptab="${g}" aria-selected="${ui.tab === g}" aria-pressed="${ui.tab === g}">${esc(n)}</button>`).join("") + "</div>";
    const tile = (k, p, on, attr) => `<button class="pt-th" ${attr}="${k}" aria-pressed="${on}" title="${esc(p.name)}"><span class="pt-sw" style="${swatch(k, p)}"></span><span>${esc(p.name)}</span></button>`;
    if (ui.tab !== "mix") h += '<div class="pt-grid">' + (ui.tab !== "basic" ? tile("factory", L.factory, now === "factory", "data-paint") : "") + Object.entries(L).filter(([k, p]) => !p.hidden && groupOf(k, p) === ui.tab).map(([k, p]) => tile(k, p, k === now, "data-paint")).join("") + "</div>";
    else {
      const m = start(id), first = {}; for (const k in L) if (L[k].pattern && !L[k].hidden && !first[L[k].pattern]) first[L[k].pattern] = k;
      h += '<p class="cz-t">Colours</p><div class="cz-row">' + m.c.map((c, i) => `<label class="cz-sw cz-pick" title="Colour ${i + 1}" style="--sw:${css(c)}"><input type="color" data-pcol="${i}" value="${css(c)}" aria-label="Paint colour ${i + 1}"></label>`).join("") + '<button class="ghost small" data-pmix="random">Surprise me</button></div>' +
        '<p class="cz-t">Finish</p><div class="chips">' + Object.keys(FIN).map((f) => `<button class="chip" data-pfin="${f}" aria-pressed="${m.fin === f}">${FIN[f][0]}</button>`).join("") + "</div>" +
        '<p class="cz-t">Design</p><div class="pt-grid">' + `<button class="pt-th" data-pdes="0" aria-pressed="${!m.pattern}"><span class="pt-sw" style="background:${css(m.c[0])}"></span><span>One colour</span></button>` + P.designs.map((n) => tile(first[n], L[first[n]], m.pattern === n, `data-pdes="${n}" data-of`)).join("") + "</div>";
    }
    const at = box.scrollTop; box.innerHTML = h; box.scrollTop = at;
  };
  P.bindUI = function (sel, rebuild, rerender) {
    const box = document.getElementById("hg-paint"); if (!box) return;
    const wear = (id, k) => { RJ.settings.paint = Object.assign({}, RJ.settings.paint, { [id]: k === "factory" ? null : k }); P.ensure(k); RJ.saveSettings(); rerender(); rebuild(id); };
    const mix = (patch) => { const id = sel(), m = Object.assign(start(id), patch); wear(id, P.mixId(m)); };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button"); if (!b) return; const D = b.dataset;
      if (RJ.ui && RJ.ui.click) RJ.ui.click();
      if (D.ptab) { ui.tab = D.ptab; P.renderUI(sel()); } else if (D.paint) wear(sel(), D.paint); else if (D.pfin) mix({ fin: D.pfin }); else if (D.pdes != null) mix({ pattern: +D.pdes });
      else if (D.pmix) { const h0 = Math.random(), col = (h, s, l) => new THREE.Color().setHSL(h % 1, s, l), num = (c) => (Math.round(c.r * 255) << 16) | (Math.round(c.g * 255) << 8) | Math.round(c.b * 255), far = Math.random() < 0.5 ? 0.5 : 0.33;
        const dark = Math.random() < 0.5; mix({ pattern: P.designs[Math.floor(Math.random() * P.designs.length)], fin: ["gloss", "satin", "pearl"][Math.floor(Math.random() * 3)], c: [num(col(h0, 0.7, dark ? 0.08 : 0.42)), num(col(h0 + far, 0.85, 0.5)), num(col(h0 + far * 0.5, 0.9, 0.68))] }); }
    });
    box.addEventListener("change", (e) => { const i = e.target.dataset && e.target.dataset.pcol; if (i == null) return; const m = start(sel()); m.c[+i] = parseInt(e.target.value.slice(1), 16) || 0; mix({ c: m.c }); });
  };
})(window.RJ = window.RJ || {});

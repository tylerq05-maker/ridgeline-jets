/* Jet City — life kit: people. One figure with many wardrobes, one skeleton in the vertex shader (the village's own
 * joints and limits), and a table of actions kept in a small picture the shader reads: a thousand people walking,
 * talking, cheering or climbing cost no script time. Walkers move in straight pieces whose place is an exact function of
 * time and whose steps follow the distance covered, so feet never slide; script only hands out the next piece.
 * Three levels: full figures, simpler ones, and far ones that never shrink below a visible speck, so a crowd reads
 * as a crowd from the air. */
(function (RJ) {
  "use strict";
  const LK = RJ.lifekit; if (!LK) return;
  const K = RJ.vkit, VB = RJ.vbody, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, PP = (LK.people = { all: [], drawn: 0 });

  /* ======================= actions ======================= */
  const FR = 24, W_ = 5, C = VB.C, ss = K.sstep, L = K.lerp;
  const set = (P, pitch, twist, roll, lsP, lsO, le, rsP, rsO, re, lh, lk, rh, rk, hy, hp) => { P[0] = pitch; P[1] = twist; P[2] = roll; P[3] = 0; P[4] = lsP; P[5] = lsO; P[6] = le; P[7] = hy || 0; P[8] = rsP; P[9] = rsO; P[10] = re; P[11] = hp || 0; P[12] = lh; P[13] = lk; P[14] = rh; P[15] = rk; };
  const sit = (P, a) => set(P, -0.04, 0, 0, 0.5, 0.12, 0.7, 0.5, 0.12, 0.7, 1.5, 1.5, 1.5, 1.5, a * 0.3, 0.05);
  const std = (P, a) => set(P, 0.02, 0, 0, 0.06, 0.1, 0.18, 0.06, 0.1, 0.18, 0.05, 0.06, -0.04, 0.06, a, 0.02);
  // [name, seconds per loop, fn(P, a = angle round the loop, t = 0..1), extra height, metres per loop when walking]
  const ACT = [
    ["stand", 7, (P, a) => { set(P, 0.03 + sin(a * 2) * 0.012, sin(a) * 0.08, sin(a) * 0.025, 0.07, 0.11, 0.2, 0.05, 0.11, 0.22, 0.05, 0.08, -0.04, 0.06, sin(a) * 0.5, 0.02); }],
    ["shift", 9, (P, a) => { set(P, 0.02, 0.06, 0.04 * sin(a), 0.1, 0.1, 0.35, -0.12, 0.28, 0.95 + sin(a) * 0.1, 0.1 + sin(a) * 0.08, 0.2 + sin(a) * 0.14, -0.05, 0.05, cos(a) * 0.6, 0.04 + sin(a * 2) * 0.06); }],
    ["walk", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.05, -s * 0.1, 0, -s * 0.42, 0.09, 0.26 - s * 0.1, s * 0.42, 0.09, 0.26 + s * 0.1, s * 0.46, Math.max(0, -c) * 0.8 + 0.05, -s * 0.46, Math.max(0, c) * 0.8 + 0.05, 0, 0); }, 0, 1.42],
    ["stroll", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.02, -s * 0.07, 0, 0.12 - s * 0.12, 0.16, 0.75, s * 0.3, 0.09, 0.22, s * 0.38, Math.max(0, -c) * 0.62 + 0.05, -s * 0.38, Math.max(0, c) * 0.62 + 0.05, 0.25, 0); }, 0, 1.2],
    ["run", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.22, -s * 0.2, 0, -s * 0.85 + 0.1, 0.13, 1.45, s * 0.85 + 0.1, 0.13, 1.45, s * 0.85 + 0.15, Math.max(0, -c) * 1.5 + 0.2, -s * 0.85 + 0.15, Math.max(0, c) * 1.5 + 0.2, 0, -0.15); }, 0, 2.5],
    ["carry", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.0, -s * 0.05, 0, 0.72, 0.08, 1.05, 0.72, 0.08, 1.05, s * 0.4, Math.max(0, -c) * 0.7 + 0.08, -s * 0.4, Math.max(0, c) * 0.7 + 0.08, 0, 0.03); }, 0, 1.25],
    ["push", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.35, -s * 0.05, 0, 1.0, 0.05, 0.5, 1.0, 0.05, 0.5, s * 0.5 - 0.1, Math.max(0, -c) * 0.8 + 0.15, -s * 0.5 - 0.1, Math.max(0, c) * 0.8 + 0.15, 0, -0.2); }, 0, 1.2],
    ["hike", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.2, -s * 0.1, 0, 0.5 - s * 0.4, 0.14, 0.95, 0.5 + s * 0.4, 0.14, 0.95, s * 0.5 + 0.12, Math.max(0, -c) * 0.9 + 0.12, -s * 0.5 + 0.12, Math.max(0, c) * 0.9 + 0.12, 0, -0.12); }, 0, 1.3],
    ["talk", 5, (P, a) => { const g = ss(-0.3, 0.5, sin(a)); set(P, 0.03, sin(a * 2) * 0.09, 0, L(0.1, 0.75 + sin(a * 3) * 0.25, g), 0.16, L(0.3, 1.35 + cos(a * 3) * 0.3, g), 0.1, 0.14, 0.4, 0.05, 0.08, -0.05, 0.08, sin(a) * 0.2, sin(a * 2) * 0.09); }],
    ["listen", 6, (P, a) => { set(P, 0.0, 0.05, 0.015 * sin(a), 0.55, -0.12, 1.75, 0.5, -0.12, 1.85, 0.06, 0.05, -0.05, 0.08, sin(a) * 0.25, 0.04 + Math.max(0, sin(a * 3)) * 0.1); }],
    ["laugh", 3, (P, a) => { const g = Math.abs(sin(a * 3)); set(P, 0.08 - g * 0.12, 0, 0, 0.35, 0.1, 1.4, 0.2, 0.2, 0.6 + g * 0.2, 0.05, 0.1, -0.05, 0.1, 0.1, -0.12 - g * 0.12); }],
    ["phone", 8, (P, a) => { set(P, 0.05, 0, 0.02 * sin(a), 0.75, -0.1, 1.55, 0.72, -0.05, 1.6 + sin(a * 4) * 0.04, 0.08, 0.12, -0.05, 0.06, 0, 0.42); }],
    ["photo", 6, (P, a) => { const g = ss(-0.6, -0.2, sin(a)); set(P, 0.0, 0, 0, L(0.4, 1.35, g), L(0.1, -0.08, g), L(1.3, 1.1, g), L(0.4, 1.35, g), L(0.1, -0.08, g), L(1.3, 1.1, g), 0.12, 0.12, -0.12, 0.08, 0, L(0.25, -0.02, g)); }],
    ["point", 6, (P, a) => { const g = ss(-0.2, 0.3, sin(a)); set(P, 0.02, 0.1 * g, 0, 0.06, 0.1, 0.2, L(0.1, 1.55, g), 0.12, L(0.3, 0.05, g), 0.08, 0.08, -0.08, 0.06, -0.15 * g, -0.08 * g); }],
    ["lookup", 7, (P, a) => { set(P, -0.07, 0.05, 0, 0.05, 0.1, 0.2, L(0.1, 2.0, ss(0, 0.5, sin(a))), 0.25, L(0.2, 2.2, ss(0, 0.5, sin(a))), 0.05, 0.05, -0.05, 0.05, sin(a) * 0.3, -0.42); }],
    ["wave", 2.4, (P, a) => { set(P, 0, 0, 0, 0.06, 0.1, 0.2, 2.35, 0.25 + sin(a * 3) * 0.28, 0.45 + sin(a * 3) * 0.2, 0.05, 0.06, -0.05, 0.06, 0, -0.1); }],
    ["cheer", 2.2, (P, a) => { const g = Math.abs(sin(a * 2)); set(P, -0.06, 0, 0, 2.35 + g * 0.45, 0.35, 0.5, 2.3 + g * 0.45, 0.4, 0.55, 0.05 + g * 0.12, 0.1 + g * 0.3, -0.02 + g * 0.12, 0.1 + g * 0.3, 0, -0.22); }],
    ["jump", 1.3, (P, a) => { const g = Math.max(0, sin(a)); set(P, -0.02, 0, 0, 2.3 + g * 0.5, 0.35, 0.4, 2.3 + g * 0.5, 0.35, 0.4, 0.35 - g * 0.3, 0.7 - g * 0.6, 0.35 - g * 0.3, 0.7 - g * 0.6, 0, -0.25); P[16] = g * 0.42; }],
    ["clap", 1.1, (P, a) => { const g = Math.abs(sin(a * 2)); set(P, 0.02, 0, 0, 1.0, -0.38 + g * 0.3, 1.35, 1.0, -0.38 + g * 0.3, 1.35, 0.05, 0.06, -0.05, 0.06, 0, -0.05); }],
    ["dance", 2, (P, a) => { const s = sin(a), d = sin(a * 2); set(P, 0.06, s * 0.35, s * 0.08, 1.1 + s * 0.7, 0.35, 1.2, 1.1 - s * 0.7, 0.35, 1.2, 0.2 + s * 0.25, 0.4 + d * 0.3, 0.2 - s * 0.25, 0.4 - d * 0.3, -s * 0.3, d * 0.12); }],
    ["dance2", 1.7, (P, a) => { const s = sin(a), g = Math.abs(s); set(P, 0.1, -s * 0.2, s * 0.12, 2.2 + s * 0.4, 0.5, 0.6, 2.2 - s * 0.4, 0.5, 0.6, 0.15 + g * 0.35, 0.25 + g * 0.6, 0.1, 0.25 + (1 - g) * 0.4, s * 0.3, -0.05 + g * 0.1); }],
    ["sit", 8, (P, a) => { sit(P, sin(a)); P[13] += sin(a * 2) * 0.08; }],
    ["sittalk", 5, (P, a) => { sit(P, sin(a)); const g = ss(-0.2, 0.5, sin(a)); P[8] = L(0.5, 0.9 + sin(a * 3) * 0.2, g); P[10] = L(0.7, 1.4, g); P[1] = sin(a * 2) * 0.08; }],
    ["siteat", 4, (P, a) => { sit(P, 0); const g = ss(0, 0.6, sin(a)); P[0] = 0.12; P[4] = 0.85; P[6] = 1.2; P[8] = L(0.8, 1.15, g); P[10] = L(1.2, 2.15, g); P[11] = 0.22 - g * 0.15; }],
    ["sitcheer", 2, (P, a) => { sit(P, 0); const g = Math.abs(sin(a * 2)); P[4] = P[8] = 2.3 + g * 0.4; P[5] = P[9] = 0.35; P[6] = P[10] = 0.5; P[11] = -0.15; }],
    ["drive", 6, (P, a) => { sit(P, sin(a) * 0.6); P[4] = P[8] = 1.05; P[6] = P[10] = 0.55; P[1] = sin(a * 2) * 0.05; }],
    ["row", 2.6, (P, a) => { const s = sin(a); set(P, 0.12 + s * 0.38, 0, 0, 1.15 + s * 0.35, 0.1, 0.75 - s * 0.6, 1.15 + s * 0.35, 0.1, 0.75 - s * 0.6, 1.45, 1.05 + s * 0.25, 1.45, 1.05 + s * 0.25, 0, -0.15); }],
    ["paddle", 1.8, (P, a) => { const s = sin(a); set(P, 0.18, s * 0.55, s * 0.08, 1.35 + s * 0.45, 0.05, 0.8 - s * 0.4, 1.35 - s * 0.45, 0.05, 0.8 + s * 0.4, 1.35, 0.7, 1.35, 0.7, -s * 0.4, 0); }],
    ["lie", 9, (P, a) => { set(P, 0, 0, 0, 2.7, 0.5, 1.6, 0.1, 0.18, 0.2, 0.3 + sin(a) * 0.05, 0.7 + sin(a) * 0.1, 0, 0.05, sin(a) * 0.3, 0.1); P[3] = -1.5; }],
    ["swim", 1.8, (P, a) => { const q = (x) => ((x % TAU) + TAU) % TAU; set(P, 0, sin(a) * 0.35, 0, q(a) - 1.2 > 3.1 ? 3.0 - (q(a) - 4.3) * 0.9 : 3.0 - Math.abs(q(a) - 3.1) * 0.9, 0.12, 0.3, 3.0 - Math.abs(q(a + Math.PI) - 3.1) * 0.9, 0.12, 0.3, sin(a * 3) * 0.25, 0.15, -sin(a * 3) * 0.25, 0.15, sin(a) * 0.5, -0.5); P[3] = 1.5; P[16] = -0.85; }],
    ["float", 3, (P, a) => { set(P, 0.05, sin(a) * 0.1, 0, 0.9 + sin(a) * 0.3, 1.1, 0.5, 0.9 - sin(a) * 0.3, 1.1, 0.5, 0.4 + sin(a * 2) * 0.35, 0.5, 0.4 - sin(a * 2) * 0.35, 0.5, sin(a) * 0.5, -0.1); P[16] = -1.32; }],
    ["fish", 8, (P, a) => { const g = Math.pow(Math.max(0, sin(a)), 6); set(P, 0.04 - g * 0.1, 0.1, 0, 0.55, -0.1, 1.2, 0.7 + g * 0.7, 0, 1.1, 0.12, 0.12, -0.1, 0.08, 0.1, 0.15); }],
    ["hammer", 1.3, (P, a) => { const g = Math.pow(0.5 + 0.5 * sin(a), 2); set(P, 0.45, g * 0.2, 0, 0.8, 0.15, 0.6, 1.0 + g * 1.3, 0.12, 0.5 + g * 0.8, 0.35, 0.5, -0.1, 0.35, 0, 0.35); }],
    ["dig", 2.4, (P, a) => { const s = sin(a), g = ss(-0.2, 0.8, s); set(P, 0.65 - g * 0.35, g * 0.6 - 0.1, 0, 0.6 + g * 0.5, 0.05, 0.4, 0.4 + g * 0.6, 0.15, 0.9, 0.5, 0.75, -0.1, 0.5, 0, 0.3); }],
    ["sweep", 2.6, (P, a) => { const s = sin(a); set(P, 0.28, s * 0.45, 0, 0.75, 0.1, 0.7, 0.95, 0.1, 0.9, 0.22, 0.2, -0.14, 0.2, 0, 0.28); }],
    ["inspect", 7, (P, a) => { const g = ss(-0.2, 0.3, sin(a)); set(P, 0.1, 0, 0, 0.65, -0.05, 1.5, L(0.6, 0.95, g), 0, L(1.4, 1.1, g) + sin(a * 6) * 0.1 * g, 0.08, 0.1, -0.06, 0.08, L(0.3, 0, g), L(-0.1, 0.4, g)); }],
    ["signal", 2.4, (P, a) => { const s = sin(a); set(P, 0, 0, 0, 1.6 + s * 0.9, 0.3, 0.5, 1.6 + s * 0.9, 0.3, 0.5, 0.14, 0.05, -0.14, 0.05, 0, 0); }],
    ["haul", 2, (P, a) => { const s = sin(a); set(P, -0.12 + s * 0.3, 0, 0, 1.1 + s * 0.25, 0, 0.7 - s * 0.5, 0.9 + s * 0.3, 0, 1.0 - s * 0.5, 0.45, 0.6, -0.35, 0.35, 0, 0); }],
    ["climb", 1, (P, a) => { const s = sin(a); set(P, 0.1, 0, s * 0.05, 2.35 + s * 0.45, 0.22, 0.8 - s * 0.45, 2.35 - s * 0.45, 0.22, 0.8 + s * 0.45, 1.15 - s * 0.55, 1.6 - s * 0.55, 1.15 + s * 0.55, 1.6 + s * 0.55, s * 0.2, -0.4); }, 0, 0.75],
    ["cling", 6, (P, a) => { const s = sin(a); set(P, 0.12, 0, 0, 2.5, 0.25, 0.5, 1.5 + ss(0, 0.6, s) * 0.9, 0.4, 0.9, 0.7, 1.2, 1.25, 1.7, s * 0.5, -0.45); }],
    ["abseil", 2, (P, a) => { const s = sin(a); set(P, -0.45, 0, 0, 1.6, -0.05, 0.9, 0.3, 0.3, 0.9, 1.35, 0.35 + s * 0.2, 1.2, 0.5 - s * 0.2, 0.2, 0.3); }],
    ["kneel", 6, (P, a) => { set(P, 0.25, 0, 0, 0.8, 0.05, 0.9 + sin(a * 2) * 0.1, 0.8, 0.05, 0.9 - sin(a * 2) * 0.1, 1.5, 1.6, 0.1, 1.7, 0, 0.35); }],
    ["pray", 8, (P, a) => { set(P, 0.02 + sin(a) * 0.01, 0, 0, 0.5, 0.1, 0.85, 0.5, 0.1, 0.85, 1.45, 2.75, 1.45, 2.75, 0, 0.2); }],
    ["guard", 9, (P, a) => { set(P, -0.02, 0, 0, 0.02, 0.06, 0.08, 0.02, 0.06, 0.08, 0.02, 0.02, -0.02, 0.02, sin(a) * 0.5, 0); }],
    ["salute", 5, (P, a) => { const g = ss(-0.5, -0.1, sin(a)); set(P, -0.03, 0, 0, 0.02, 0.06, 0.08, L(0.02, 1.2, g), L(0.06, 0.7, g), L(0.08, 2.35, g), 0.02, 0.02, -0.02, 0.02, 0, 0); }],
    ["lean", 8, (P, a) => { set(P, 0.42, sin(a) * 0.08, 0, 0.75, 0.2, 1.0, 0.75, 0.2, 1.0, -0.12, 0.12, -0.3, 0.1, sin(a) * 0.5, -0.25); }],
    ["skydive", 1.6, (P, a) => { const s = sin(a) * 0.07; set(P, -0.25, 0, 0, 1.5 + s, 1.25, 1.1, 1.5 - s, 1.25, 1.1, -0.3, 0.8 + s, -0.3, 0.8 - s, 0, -0.5); P[3] = 1.45; }],
    ["wingsuit", 1.4, (P, a) => { const s = sin(a) * 0.04; set(P, -0.06, 0, s, 0.1, 1.15 + s, 0.05, 0.1, 1.15 - s, 0.05, -0.02, 0.1, -0.02, 0.1, 0, -0.55); P[3] = 1.42; }],
    ["hang", 3, (P, a) => { const s = sin(a); set(P, 0.02, s * 0.05, s * 0.05, 2.5, 0.35, 0.35, 2.5, 0.35, 0.35, 0.35 + s * 0.08, 0.45, 0.25 - s * 0.08, 0.4, 0, 0.1); }],
    ["dangle", 1.6, (P, a) => { const s = sin(a); set(P, 0, s * 0.1, 0, 1.4 + s * 0.4, 0.9, 0.6, 1.4 - s * 0.4, 0.9, 0.6, 0.3 + s * 0.4, 0.5, 0.3 - s * 0.4, 0.5, 0, 0.3); P[3] = 3.0; }],
    ["seat", 6, (P, a) => { sit(P, sin(a) * 1.5); P[3] = 0; P[4] = P[8] = 0.6; P[13] = P[15] = 0.9; }],
    ["play", 2, (P, a) => { const s = sin(a * 2); set(P, 0.05, 0.25, 0, 0.9, 0.25, 1.7 + s * 0.06, 0.45, 0.2, 1.4 + s * 0.35, 0.08, 0.1 + Math.abs(s) * 0.1, -0.05, 0.08, 0.2, 0.15); }],
    // soccer (js/goal-match.js): moves made once with p.once(), and two that go on
    ["ready", 1.6, (P, a) => { const s = sin(a); set(P, 0.34, 0, s * 0.03, 0.55, 0.55, 0.7, 0.55, 0.55, 0.7, 0.55 + s * 0.05, 0.95 + s * 0.08, 0.45 - s * 0.05, 0.95 - s * 0.08, 0, -0.3); }],
    ["kick", 1, (P, a, t) => { const w = ss(0, 0.34, t) * (1 - ss(0.34, 0.52, t)), h = ss(0.36, 0.56, t) * (1 - ss(0.68, 1, t)); set(P, 0.1 + w * 0.12 - h * 0.3, w * 0.45 - h * 0.4, -0.1 * (w + h), 0.3 + w * 1.1 - h * 0.5, 0.35 + w * 0.7, 0.5, 0.3 - w * 0.9 + h * 1.1, 0.35 + w * 0.3, 0.5, 0.12 - h * 0.15, 0.25, -w * 0.95 + h * 1.45, 0.15 + w * 1.5, 0, 0.12); }],
    ["head", 1, (P, a, t) => { const u = Math.max(0, sin(Math.PI * Math.min(1, t * 1.25))), b = ss(0.1, 0.4, t) * (1 - ss(0.42, 0.55, t)), f = ss(0.42, 0.55, t) * (1 - ss(0.75, 1, t)); set(P, -b * 0.42 + f * 0.5, 0, 0, 1.1 * u, 0.6, 0.9, 1.1 * u, 0.6, 0.9, -b * 0.45 + 0.1, 0.35 + b * 0.8, -b * 0.35, 0.35 + b * 0.7, 0, -b * 0.3 + f * 0.35); P[16] = u * 0.75; }],
    ["diveL", 1, (P, a, t) => { const g = ss(0.05, 0.42, t) * (1 - ss(0.86, 1, t)); set(P, 0.15, 0, g * -1.38, 0.5 + g * 2.2, 0.3, 0.5 - g * 0.35, 0.5 + g * 2.0, 0.2, 0.6 - g * 0.35, 0.5 - g * 0.3, 0.9 - g * 0.6, 0.5 + g * 0.35, 0.9 + g * 0.1, 0, -0.1); P[16] = sin(Math.PI * Math.min(1, t / 0.62)) * 0.75; }],
    ["diveR", 1, (P, a, t) => { const g = ss(0.05, 0.42, t) * (1 - ss(0.86, 1, t)); set(P, 0.15, 0, g * 1.38, 0.5 + g * 2.0, 0.2, 0.6 - g * 0.35, 0.5 + g * 2.2, 0.3, 0.5 - g * 0.35, 0.5 + g * 0.35, 0.9 + g * 0.1, 0.5 - g * 0.3, 0.9 - g * 0.6, 0, -0.1); P[16] = sin(Math.PI * Math.min(1, t / 0.62)) * 0.75; }],
    ["slide", 1, (P, a, t) => { const g = ss(0, 0.2, t) * (1 - ss(0.8, 1, t)); set(P, g * 0.35, 0, 0, 0.2 - g * 0.9, 0.5 + g * 0.4, 0.4, 0.2 + g * 0.6, 0.5, 0.6, g * 0.45, 0.15 + g * 1.5, g * 0.3, 0.1, 0, g * 0.5); P[3] = -g * 1.12; }],
    ["wings", 1, (P, a) => { const s = sin(a), c = cos(a); set(P, 0.2, -s * 0.1, s * 0.16, 0.05, 1.5, 0.06, 0.05, 1.5, 0.06, s * 0.8 + 0.15, Math.max(0, -c) * 1.4 + 0.2, -s * 0.8 + 0.15, Math.max(0, c) * 1.4 + 0.2, 0, -0.25); }, 0, 2.4],
  ];
  const ID = (PP.id = {}), LOOP = [], STRIDE = []; ACT.forEach((a, i) => { ID[a[0]] = i; LOOP.push(a[1]); STRIDE.push(a[4] || 0); });
  PP.actions = ACT.map((a) => a[0]); PP.STRIDE = STRIDE;
  function table() {
    const n = ACT.length * FR, D = new Float32Array(n * W_ * 4), P = new Float32Array(20);
    ACT.forEach((a, k) => { for (let f = 0; f < FR; f++) { P.fill(0); a[2](P, (f / FR) * TAU, f / FR); D.set(P, (k * FR + f) * W_ * 4); } });
    const t = new THREE.DataTexture(D, W_, n, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
  }

  /* ======================= the figure ======================= */
  // colour slots
  const TOP = 0, BOT = 1, SKIN = 2, HAIR = 3, ACC = 4, SHOE = 5, SLEEVE = 6, SHIN = 7, RAW = 8;
  // wardrobe parts: number = bit in the outfit's mask
  const PT = (PP.PART = { short: 1, long: 2, pony: 3, cap: 4, sunhat: 5, hardhat: 6, beanie: 7, hood: 8, beard: 9, skirt: 10, coat: 11, backpack: 12, bag: 13, umbrella: 14, vest: 15, float: 16, camera: 17, phone: 18, tool: 19, box: 20, glasses: 21,
    flag: 22, rod: 23, scarf: 24, helmet: 25, tank: 26, oar: 27, lantern: 28, balloon: 29, headband: 30, robe: 31, apron: 32, stick: 33, wings: 34, tie: 35, guitar: 36, capeback: 37, shield: 38, spear: 39, rope: 40, armband: 41, socks: 42, gloves: 43 });
  // bones: 0 hips 1 chest 2 head 3,4 left arm 5,6 right arm 7,8 left leg 9,10 right leg 11 skirt 12 back cloth
  function figure(lod) {
    const s = new LK.Shape(), n = lod === 0 ? 9 : 5; s.seg = n; s.lean = lod === 1; const B = (b, slot, part) => s.at(b, slot, part || 0, 0).c([1, 1, 1]), near = lod === 0;
    if (lod === 2) { // three soft blocks: legs, body, head
      B(0, BOT); s.limb([[0, 0.02, 0, 0.11, 0.12], [0, 0.95, 0, 0.16, 0.13]], 4); B(1, TOP); s.limb([[0, 0.92, 0, 0.19, 0.14], [0, 1.4, 0, 0.27, 0.16], [0, 1.47, 0, 0.12, 0.09]], 4); B(2, HAIR); s.limb([[0, 1.5, 0, 0.09, 0.09], [0, 1.78, 0, 0.1, 0.11]], 4); if (!LK.q()) return s.build(0.2, true); B(2, ACC, PT.sunhat); s.limb([[0, 1.7, 0, 0.27, 0.27], [0, 1.8, 0, 0.12, 0.12]], 4); B(2, ACC, PT.hardhat); s.ball(0, 1.76, 0, 0.15, 0.12, 0.17, 4, 3); B(1, ACC, PT.umbrella); s.limb([[0, 1.95, 0.1, 0.62, 0.62], [0, 2.25, 0.1, 0.03, 0.03]], 5); return s.build(0.2, true); }
    for (const d of [1, -1]) { const h = d > 0 ? 7 : 9, x = d * 0.095;
      B(h, BOT); s.limb(near ? [[x, 0.98, 0, 0.105, 0.115], [x, 0.86, 0.004, 0.1, 0.112], [x, 0.7, 0.008, 0.084, 0.095], [x, 0.5, 0.01, 0.063, 0.07], [x, 0.44, 0.01, 0.06, 0.066]] : [[x, 0.98, 0, 0.1, 0.11], [x, 0.5, 0.01, 0.066, 0.072]]);
      B(h + 1, SHIN); s.limb(near ? [[x, 0.52, 0.012, 0.06, 0.066], [x, 0.44, 0.008, 0.057, 0.063], [x, 0.34, -0.012, 0.061, 0.07], [x, 0.2, -0.004, 0.049, 0.053], [x, 0.09, 0, 0.044, 0.048]] : [[x, 0.52, 0.01, 0.064, 0.068], [x, 0.07, 0, 0.048, 0.052]]);
      B(h + 1, SHOE); if (near) { s.limb([[x, 0.13, -0.004, 0.048, 0.054], [x, 0.075, 0.03, 0.05, 0.1], [x, 0.03, 0.052, 0.052, 0.13], [x, 0, 0.05, 0.05, 0.13]]); } else s.limb([[x, 0.1, 0.02, 0.05, 0.07], [x, 0, 0.05, 0.055, 0.13]]); }
    B(0, BOT); s.limb(near ? [[0, 0.86, 0, 0.14, 0.115], [0, 0.93, -0.006, 0.17, 0.132], [0, 1.02, 0, 0.152, 0.112]] : [[0, 0.86, 0, 0.15, 0.12], [0, 1.02, 0, 0.155, 0.115]]);
    B(1, TOP); s.limb(near ? [[0, 0.96, 0, 0.158, 0.12], [0, 1.06, 0.002, 0.148, 0.11], [0, 1.18, 0.01, 0.168, 0.122], [0, 1.3, 0.012, 0.192, 0.13], [0, 1.39, 0.002, 0.186, 0.11], [0, 1.445, -0.004, 0.115, 0.08], [0, 1.475, -0.004, 0.062, 0.06]] : [[0, 0.96, 0, 0.158, 0.12], [0, 1.3, 0.01, 0.192, 0.128], [0, 1.45, 0, 0.09, 0.075]]);
    if (near) { B(0, SHOE); s.limb([[0, 0.985, 0, 0.162, 0.124], [0, 1.015, 0, 0.16, 0.121]]); }
    for (const d of [1, -1]) { const b = d > 0 ? 3 : 5, x = d * 0.225; B(b, TOP); s.limb(near ? [[x * 0.74, 1.44, 0, 0.034, 0.044], [x * 0.87, 1.42, 0, 0.052, 0.058], [x * 0.96, 1.37, 0, 0.057, 0.063], [x * 1.0, 1.29, 0, 0.052, 0.056], [x * 1.04, 1.16, 0, 0.043, 0.046]] : [[x * 0.84, 1.43, 0, 0.05, 0.058], [x * 0.98, 1.34, 0, 0.056, 0.06], [x * 1.05, 1.13, 0, 0.046, 0.048]]);
      B(b + 1, SLEEVE); s.limb(near ? [[x * 1.05, 1.18, 0, 0.044, 0.046], [x * 1.07, 1.08, 0.002, 0.042, 0.045], [x * 1.08, 0.93, 0, 0.032, 0.034]] : [[x * 1.05, 1.16, 0, 0.048, 0.05], [x * 1.08, 0.92, 0, 0.036, 0.038]]);
      B(b + 1, SKIN); if (near) { s.limb([[x * 1.08, 0.94, 0, 0.027, 0.03], [x * 1.08, 0.88, 0.004, 0.026, 0.042], [x * 1.08, 0.82, 0.008, 0.022, 0.04], [x * 1.08, 0.775, 0.012, 0.014, 0.026]], 6); s.limb([[x * 1.06, 0.9, 0.036, 0.013, 0.013], [x * 1.02, 0.845, 0.06, 0.01, 0.011]], 4); } else s.limb([[x * 1.08, 0.94, 0, 0.032, 0.036], [x * 1.08, 0.79, 0.01, 0.022, 0.034]], 4); }
    // head
    B(2, SKIN); s.limb(near ? [[0, 1.44, -0.012, 0.054, 0.056], [0, 1.51, -0.004, 0.05, 0.054], [0, 1.53, 0.016, 0.056, 0.076], [0, 1.57, 0.018, 0.072, 0.092], [0, 1.63, 0.01, 0.08, 0.1], [0, 1.69, 0.004, 0.082, 0.1], [0, 1.75, -0.004, 0.07, 0.086], [0, 1.785, -0.006, 0.03, 0.04]] : [[0, 1.45, 0, 0.052, 0.055], [0, 1.54, 0.008, 0.064, 0.08], [0, 1.66, 0.006, 0.086, 0.1], [0, 1.78, 0, 0.045, 0.05]]);
    if (near) { s.limb([[0, 1.655, 0.105, 0.008, 0.008], [0, 1.625, 0.122, 0.013, 0.014], [0, 1.61, 0.108, 0.015, 0.012]], 5); for (const d of [1, -1]) { s.ball(d * 0.082, 1.64, 0.0, 0.012, 0.024, 0.017, 5, 3); s.at(2, RAW).c([0.93, 0.92, 0.9]); s.ball(d * 0.031, 1.66, 0.092, 0.013, 0.0085, 0.009, 6, 3); s.c([0.07, 0.05, 0.05]); s.ball(d * 0.031, 1.66, 0.1, 0.006, 0.007, 0.004, 5, 3); B(2, HAIR); s.box(d * 0.032, 1.679, 0.096, 0.032, 0.006, 0.01); B(2, SKIN); } s.at(2, RAW).c([0.5, 0.2, 0.18]); s.box(0, 1.583, 0.101, 0.04, 0.008, 0.012, 0.8); }
    const hair = (p, r, k) => { B(2, HAIR, p); s.limb(r, k); };
    hair(PT.short, near ? [[0, 1.6, -0.045, 0.074, 0.062], [0, 1.67, -0.022, 0.09, 0.092], [0, 1.73, -0.006, 0.092, 0.107], [0, 1.785, -0.006, 0.07, 0.085], [0, 1.812, -0.008, 0.02, 0.03]] : [[0, 1.6, -0.03, 0.082, 0.08], [0, 1.74, -0.004, 0.094, 0.107], [0, 1.81, 0, 0.04, 0.05]]);
    hair(PT.long, near ? [[0, 1.34, -0.075, 0.07, 0.03], [0, 1.45, -0.07, 0.1, 0.05], [0, 1.6, -0.036, 0.1, 0.078], [0, 1.7, -0.012, 0.099, 0.1], [0, 1.78, -0.004, 0.078, 0.092], [0, 1.818, -0.006, 0.02, 0.03]] : [[0, 1.36, -0.07, 0.09, 0.045], [0, 1.62, -0.025, 0.1, 0.09], [0, 1.81, 0, 0.045, 0.05]]);
    hair(PT.pony, near ? [[0, 1.6, -0.045, 0.076, 0.064], [0, 1.69, -0.016, 0.091, 0.098], [0, 1.77, -0.005, 0.078, 0.092], [0, 1.81, -0.006, 0.02, 0.03]] : [[0, 1.6, -0.03, 0.082, 0.08], [0, 1.74, -0.004, 0.094, 0.107], [0, 1.81, 0, 0.04, 0.05]]); s.limb([[0, 1.74, -0.11, 0.03, 0.03], [0, 1.68, -0.15, 0.036, 0.034], [0, 1.52, -0.15, 0.014, 0.014]], 5);
    if (near) { B(2, HAIR, PT.beard); s.limb([[0, 1.5, 0.06, 0.036, 0.034], [0, 1.545, 0.045, 0.066, 0.066], [0, 1.595, 0.03, 0.08, 0.078]], 7); }
    B(2, ACC, PT.cap); s.limb([[0, 1.7, -0.004, 0.096, 0.112], [0, 1.77, -0.006, 0.088, 0.102], [0, 1.815, -0.006, 0.04, 0.05]]); s.loft([[[-0.07, 1.712, 0.09], [0.07, 1.712, 0.09], [0.07, 1.7, 0.09], [-0.07, 1.7, 0.09]], [[-0.05, 1.7, 0.19], [0.05, 1.7, 0.19], [0.05, 1.692, 0.19], [-0.05, 1.692, 0.19]]]);
    B(2, ACC, PT.sunhat); s.limb([[0, 1.7, 0, 0.25, 0.26], [0, 1.722, 0, 0.13, 0.14], [0, 1.8, 0, 0.1, 0.112], [0, 1.83, 0, 0.05, 0.06]]);
    B(2, ACC, PT.hardhat); s.limb([[0, 1.695, 0.006, 0.125, 0.15], [0, 1.712, 0.004, 0.108, 0.125], [0, 1.78, 0, 0.1, 0.116], [0, 1.83, 0, 0.055, 0.065]]);
    B(2, ACC, PT.beanie); s.limb([[0, 1.68, -0.012, 0.096, 0.112], [0, 1.76, -0.01, 0.094, 0.108], [0, 1.83, -0.012, 0.05, 0.06], [0, 1.85, -0.012, 0.012, 0.012]]);
    B(2, ACC, PT.helmet); s.limb([[0, 1.62, -0.04, 0.11, 0.1], [0, 1.71, -0.012, 0.122, 0.14], [0, 1.79, -0.006, 0.106, 0.124], [0, 1.84, -0.008, 0.05, 0.06]]);
    B(2, TOP, PT.hood); s.limb([[0, 1.45, -0.03, 0.12, 0.1], [0, 1.6, -0.04, 0.115, 0.1], [0, 1.74, -0.025, 0.108, 0.122], [0, 1.84, -0.04, 0.05, 0.06]]);
    if (near) { B(2, ACC, PT.headband); s.limb([[0, 1.7, -0.004, 0.097, 0.112], [0, 1.735, -0.004, 0.096, 0.112]]); }
    if (near) { s.at(2, RAW, PT.glasses).c([0.03, 0.03, 0.035]); for (const d of [1, -1]) s.box(d * 0.033, 1.645, 0.098, 0.05, 0.03, 0.012); }
    B(1, ACC, PT.scarf); s.limb([[0, 1.43, 0.004, 0.105, 0.095], [0, 1.5, 0.01, 0.088, 0.09]]); s.limb([[0.06, 1.44, 0.1, 0.035, 0.02], [0.07, 1.16, 0.142, 0.04, 0.014]], 4);
    // clothes
    B(11, BOT, PT.skirt); s.limb(near ? [[0, 1.03, 0, 0.155, 0.118], [0, 0.88, 0, 0.19, 0.155], [0, 0.7, 0, 0.225, 0.19], [0, 0.52, 0, 0.255, 0.215]] : [[0, 1.03, 0, 0.155, 0.118], [0, 0.52, 0, 0.255, 0.215]]);
    B(11, TOP, PT.robe); s.limb(near ? [[0, 1.05, 0, 0.165, 0.125], [0, 0.8, 0, 0.2, 0.165], [0, 0.45, 0, 0.235, 0.2], [0, 0.1, 0, 0.27, 0.235]] : [[0, 1.05, 0, 0.165, 0.125], [0, 0.1, 0, 0.27, 0.235]]);
    B(11, TOP, PT.coat); s.limb([[0, 1.05, 0, 0.17, 0.13], [0, 0.9, 0, 0.195, 0.155], [0, 0.66, 0, 0.215, 0.175]]);
    B(1, ACC, PT.vest); s.limb([[0, 0.95, 0, 0.17, 0.132], [0, 1.18, 0.01, 0.178, 0.132], [0, 1.32, 0.012, 0.202, 0.14], [0, 1.41, 0, 0.16, 0.112]]); if (near) { s.at(1, RAW, PT.vest).c([0.88, 0.9, 0.9]); for (const y of [1.04, 1.16]) s.limb([[0, y, 0.004, 0.18, 0.136], [0, y + 0.035, 0.006, 0.182, 0.137]]); for (const d of [1, -1]) s.box(d * 0.09, 1.2, 0.128, 0.03, 0.2, 0.02); }
    B(1, ACC, PT.float); s.limb([[0, 1.0, 0, 0.2, 0.17], [0, 1.2, 0.01, 0.215, 0.18], [0, 1.38, 0.005, 0.2, 0.155], [0, 1.44, 0, 0.13, 0.12]]); s.at(1, RAW, PT.float).c([0.08, 0.08, 0.09]); s.limb([[0, 1.1, 0, 0.215, 0.183], [0, 1.13, 0, 0.215, 0.183]]);
    B(1, ACC, PT.apron); s.panel([-0.12, 1.32, 0.15], [0.12, 1.32, 0.15], [0.16, 0.96, 0.155], [-0.16, 0.96, 0.155]); B(11, ACC, PT.apron); s.panel([-0.16, 0.97, 0.155], [0.16, 0.97, 0.155], [0.17, 0.6, 0.2], [-0.17, 0.6, 0.2]);
    if (near) { B(1, ACC, PT.tie); s.panel([-0.02, 1.43, 0.09], [0.02, 1.43, 0.09], [0.035, 1.12, 0.142], [-0.035, 1.12, 0.142]); }
    if (near) { B(3, ACC, PT.armband); s.limb([[0.234, 1.27, 0, 0.062, 0.066], [0.236, 1.21, 0, 0.056, 0.06]]); }
    // soccer: long socks, a keeper's gloves
    for (const d of [1, -1]) { const x = d * 0.095; B(d > 0 ? 8 : 10, ACC, PT.socks); s.limb([[x, 0.43, 0.006, 0.065, 0.072], [x, 0.33, -0.012, 0.067, 0.076], [x, 0.09, 0, 0.051, 0.055]]); const g = d * 0.243; B(d > 0 ? 4 : 6, ACC, PT.gloves); s.limb([[g, 0.95, 0, 0.04, 0.042], [g, 0.86, 0.006, 0.042, 0.062], [g, 0.75, 0.012, 0.026, 0.046]], 6); }
    // things carried
    B(1, ACC, PT.backpack); s.limb([[0, 1.03, -0.2, 0.13, 0.075], [0, 1.1, -0.215, 0.15, 0.095], [0, 1.34, -0.205, 0.145, 0.085], [0, 1.44, -0.18, 0.09, 0.05]], near ? 8 : 5); if (near) { s.box(0, 1.08, -0.325, 0.18, 0.14, 0.05); for (const d of [1, -1]) s.box(d * 0.11, 1.12, 0.118, 0.032, 0.3, 0.02); }
    B(1, ACC, PT.bag); s.box(0.2, 0.86, 0.02, 0.08, 0.2, 0.24, 0.9); s.panel([0.17, 1.06, 0.09], [0.2, 1.06, 0.06], [-0.1, 1.44, 0.09], [-0.13, 1.43, 0.09]);
    s.at(1, RAW, PT.capeback).c([1, 1, 1]); B(12, ACC, PT.capeback); s.panel([-0.17, 1.43, -0.1], [0.17, 1.43, -0.1], [0.27, 0.5, -0.24], [-0.27, 0.5, -0.24]);
    const HX = -0.243; // the right hand
    s.at(6, RAW, PT.umbrella).c([0.2, 0.2, 0.22]); s.bar([HX, 0.8, 0.02], [HX, 0.84, 1.05], 0.009, 4); B(6, ACC, PT.umbrella); { const r = [], k = near ? 10 : 6; for (const [q, h] of [[0.62, 0.78], [0.45, 0.93], [0.2, 1.03], [0.02, 1.06]]) r.push(Array.from({ length: k }, (_, i) => [HX + sin((i / k) * TAU) * q, 0.84 + cos((i / k) * TAU) * q, h])); s.loft(r, { caps: false }); }
    if (near) { s.at(1, RAW, PT.camera).c([0.06, 0.06, 0.07]); s.box(0, 1.16, 0.17, 0.12, 0.08, 0.06); s.drum(0, 1.2, 0.2, 0.034, 0.05, 6); }
    if (near) { s.at(6, RAW, PT.phone).c([0.05, 0.05, 0.06]); s.box(HX, 0.74, 0.03, 0.07, 0.012, 0.14); }
    s.at(6, RAW, PT.tool).c([0.45, 0.3, 0.16]); s.bar([HX, 0.82, -0.45], [HX, 0.82, 0.75], 0.016, 5); s.c([0.35, 0.37, 0.4]); s.box(HX, 0.72, 0.88, 0.02, 0.2, 0.28, 0.8);
    if (near) { s.at(6, RAW, PT.stick).c([0.4, 0.42, 0.45]); s.bar([HX, 0.86, -0.02], [HX, 0.8, 1.05], 0.009, 4); }
    B(4, ACC, PT.box); s.at(1, ACC, PT.box); s.box(0, 1.02, 0.4, 0.42, 0.3, 0.32);
    s.at(6, RAW, PT.flag).c([0.75, 0.7, 0.6]); s.bar([HX, 0.8, -0.1], [HX, 0.86, 1.1], 0.01, 4); B(6, ACC, PT.flag); s.panel([HX, 0.86, 1.08], [HX, 0.84, 0.72], [HX - 0.5, 0.82, 0.74], [HX - 0.5, 0.84, 1.06]);
    s.at(6, RAW, PT.rod).c([0.15, 0.12, 0.1]); s.bar([HX, 0.8, -0.2], [HX, 0.95, 2.6], 0.012, 4, 0.004);
    s.at(6, RAW, PT.oar).c([0.75, 0.55, 0.3]); s.bar([HX - 0.75, 0.82, 0.1], [HX + 1.25, 0.82, 0.1], 0.016, 4); B(6, ACC, PT.oar); s.box(HX - 0.9, 0.72, 0.1, 0.36, 0.18, 0.02); s.box(HX + 1.4, 0.72, 0.1, 0.36, 0.18, 0.02);
    s.at(6, RAW, PT.lantern, 1).c([1, 0.72, 0.32]); s.ball(HX, 0.6, 0.03, 0.09, 0.11, 0.09, 7, 4);
    s.at(6, RAW, PT.balloon).c([0.8, 0.8, 0.8]); s.bar([HX, 0.8, 0.02], [HX, 0.9, 1.3], 0.004, 3); B(6, ACC, PT.balloon); s.ball(HX, 0.9, 1.48, 0.17, 0.17, 0.2, 8, 5);
    s.at(6, RAW, PT.spear).c([0.36, 0.25, 0.15]); s.bar([HX, 0.82, -1.0], [HX, 0.82, 1.2], 0.015, 5); s.c([0.7, 0.72, 0.75]); s.bar([HX, 0.82, 1.2], [HX, 0.82, 1.45], 0.035, 4, 0.004);
    B(4, ACC, PT.shield); s.drum(0.3, 1.0, 0.03, 0.32, 0.05, 10);
    if (near) { B(1, ACC, PT.rope); for (let i = 0; i < 2; i++) s.push(0, 1.2, 0, 0, 0, 0.7).limb([[0, -0.03 + i * 0.05, 0, 0.23, 0.16], [0, 0.02 + i * 0.05, 0, 0.23, 0.16]]).pop(); }
    s.at(1, RAW, PT.tank).c([0.85, 0.75, 0.2]); s.limb([[0, 0.95, -0.21, 0.08, 0.08], [0, 1.4, -0.21, 0.08, 0.08], [0, 1.47, -0.21, 0.03, 0.03]], 7); s.at(2, RAW, PT.tank).c([0.04, 0.05, 0.06]); s.box(0, 1.6, 0.1, 0.15, 0.1, 0.05);
    B(4, ACC, PT.wings); s.panel([0.24, 1.18, 0], [0.245, 0.84, 0], [0.12, 0.6, 0], [0.12, 1.2, 0]); B(6, ACC, PT.wings); s.panel([-0.24, 1.18, 0], [-0.245, 0.84, 0], [-0.12, 0.6, 0], [-0.12, 1.2, 0]); B(0, ACC, PT.wings); s.panel([-0.1, 0.95, 0], [0.1, 0.95, 0], [0.16, 0.12, 0], [-0.16, 0.12, 0]);
    s.at(1, RAW, PT.guitar).c([0.55, 0.3, 0.12]); s.push(0.02, 1.08, 0.2, 0, 0, 1.2).limb([[0, -0.2, 0, 0.16, 0.05], [0, -0.05, 0, 0.12, 0.05], [0, 0.1, 0, 0.13, 0.05]], 8).box(0, 0.1, 0, 0.05, 0.5, 0.03).pop();
    return s.build(near ? 0.35 : 0.15, true);
  }
  PP.figure = figure;

  /* ======================= material ======================= */
  let tab = null, mats = null;
  const HEAD = ["attribute vec4 aB; attribute vec4 i0; attribute vec4 i1; attribute vec4 i2; attribute vec4 i3; attribute vec4 i4; attribute vec4 i5; varying vec3 vCo; varying float vGw; uniform sampler2D lkAct; uniform float lkEx[16];", RJ.vfx.UNP,
    "vec2 ro(vec2 v, float a){ float c = cos(a), s = sin(a); return vec2(v.x * c - v.y * s, v.x * s + v.y * c); } vec3 gN; vec3 pX(vec3 p, vec3 o, float a){ p -= o; p.yz = ro(p.yz, a); gN.yz = ro(gN.yz, a); return p + o; } vec3 pZ(vec3 p, vec3 o, float a){ p -= o; p.xy = ro(p.xy, a); gN.xy = ro(gN.xy, a); return p + o; } vec3 pY(vec3 p, vec3 o, float a){ p -= o; p.zx = ro(p.zx, a); gN.zx = ro(gN.zx, a); return p + o; }",
    "vec4 qA, qB, qC, qD; float qE; void lkPose(float act, float ph, float w){ float f = fract(ph) * " + FR + ".0, r = floor(f), k = f - r; int a = int(act * " + FR + ".0 + r), b = int(act * " + FR + ".0 + mod(r + 1.0, " + FR + ".0)); if (w >= 1.0) { qA = qB = qC = qD = vec4(0.0); qE = 0.0; } float u = 1.0 - w; qA = qA * u + w * mix(texelFetch(lkAct, ivec2(0, a), 0), texelFetch(lkAct, ivec2(0, b), 0), k); qB = qB * u + w * mix(texelFetch(lkAct, ivec2(1, a), 0), texelFetch(lkAct, ivec2(1, b), 0), k); qC = qC * u + w * mix(texelFetch(lkAct, ivec2(2, a), 0), texelFetch(lkAct, ivec2(2, b), 0), k); qD = qD * u + w * mix(texelFetch(lkAct, ivec2(3, a), 0), texelFetch(lkAct, ivec2(3, b), 0), k); qE = qE * u + w * mix(texelFetch(lkAct, ivec2(4, a), 0).x, texelFetch(lkAct, ivec2(4, b), 0).x, k); }",
    "bool lkHas(float p){ if (p < 0.5) return true; float m = p < 21.5 ? i5.y : i5.z, k = p < 21.5 ? p : p - 21.0; return mod(floor(m / exp2(k) + 1e-4), 2.0) > 0.5; }"].join("\n");
  // i0 start place, turn · i1 velocity, start time · i2 action, phase, phase per second, turn before · i3 reaction, its group, scale, build · i4 top, bottom, skin, hair · i5 accent, parts, parts, seed
  const POSE = (lod) => ["gN = normal; vec3 bp = position; float bn = aB.x, tm = max(0.0, vTime - i1.w); bool on = lkHas(aB.z); float yaw = i0.w, sc = i3.z; vec3 at = i0.xyz + i1.xyz * tm;",
    "{ float q = smoothstep(0.0, 0.45, tm), d = mod(i0.w - i2.w + 3.14159, 6.28318) - 3.14159; yaw = i0.w - d * (1.0 - q); }",
    "if (!on) { bp = vec3(0.0, 0.5, 0.0); bn = 0.0; }",
    lod === 2 ? "bp.x += (bn < 0.5 ? sin((i2.y + tm * i2.z) * 6.2832) * 0.05 * step(0.4, i2.z) : 0.0);" : [
      "lkPose(i2.x, i2.y + tm * i2.z, 1.0); { float ex = lkEx[int(mod(i3.y, 16.0))], w = smoothstep(fract(i5.w) * 0.6, fract(i5.w) * 0.6 + 0.3, ex); if (w > 0.001 && i3.x >= 0.0) lkPose(i3.x, i5.w * 7.0 + vTime * (0.42 + i5.w * 0.2), min(w, 0.999)); }",
      "float hL = qD.x, kL = qD.y, hR = qD.z, kR = qD.w, fem = step(1.5, i3.w), gir = i3.w - fem * 2.0, kid = step(sc, 0.8);",
      "float lenL = 0.47 * cos(hL) + 0.48 * cos(hL - kL), lenR = 0.47 * cos(hR) + 0.48 * cos(hR - kR), dropH = 0.95 - max(0.12, max(lenL, lenR));",
      "if (bn < 1.5) { float g = gir * mix(1.0, mix(1.1, 0.86, smoothstep(0.95, 1.1, bp.y)) + 0.02, fem); bp.x *= g; bp.z *= gir * (1.0 + (gir - 1.0) * 1.6 * smoothstep(1.4, 1.1, bp.y)); if (fem > 0.5 && bp.z > 0.05) bp.z += 0.03 * smoothstep(0.12, 0.0, abs(bp.y - 1.27)); } else if (bn > 2.5 && bn < 10.5 && aB.y < 7.5) { float cx = bn < 6.5 ? 0.232 : 0.095; cx *= bp.x > 0.0 ? 1.0 : -1.0; bp.x = cx + (bp.x - cx) * (gir * (1.0 - fem * 0.14)); bp.z *= gir * (1.0 - fem * 0.1); } if (bn == 2.0) { bp = vec3(0.0, 1.46, 0.0) + (bp - vec3(0.0, 1.46, 0.0)) * (1.0 + kid * 0.32); }",
      "if (bn > 6.5 && bn < 10.5) { bool L = bn < 8.5; float h = L ? hL : hR, k = L ? kL : kR; vec3 hp = vec3(L ? 0.095 : -0.095, 0.95, 0.0); if (bn == 8.0 || bn == 10.0) bp = pX(bp, vec3(hp.x, 0.48, 0.0), k); bp = pX(bp, hp, -h); }",
      "else if (bn == 11.0) { float t = clamp((1.03 - bp.y) * 1.6, 0.0, 1.0), h = (bp.z > 0.0 ? max(hL, hR) : min(hL, hR)) * 0.9; h = mix((hL + hR) * 0.45, h, 0.75); bp = pX(bp, vec3(0.0, 1.0, 0.0), -h * t); bp.x += sin(vTime * 2.4 + i5.w * 40.0 + bp.y * 5.0) * 0.012 * t; }",
      "else if (bn > 0.5) { if (bn == 12.0) { float w = clamp(1.43 - bp.y, 0.0, 1.0); bp = pX(bp, vec3(0.0, 1.43, -0.1), 0.12 + min(0.7, length(i1.xz) * 0.25) + sin(vTime * 2.6 + i5.w * 30.0 + bp.x * 3.0) * 0.06); }",
      "if (bn == 2.0) { bp = pX(bp, vec3(0.0, 1.47, 0.0), qC.w); bp = pY(bp, vec3(0.0), qB.w); } if (bn == 4.0) bp = pX(bp, vec3(0.236, 1.145, 0.0), -qB.z); if (bn == 6.0) bp = pX(bp, vec3(-0.236, 1.145, 0.0), -qC.z);",
      "if (bn == 3.0 || bn == 4.0) { vec3 s = vec3(0.205, 1.4, 0.0); bp = pZ(bp, s, qB.y); bp = pX(bp, s, -qB.x); } if (bn == 5.0 || bn == 6.0) { vec3 s = vec3(-0.205, 1.4, 0.0); bp = pZ(bp, s, -qC.y); bp = pX(bp, s, -qC.x); }",
      "bp = pY(bp, vec3(0.0), qA.y); bp = pX(bp, vec3(0.0, 1.0, 0.0), qA.x); }",
      "bp.y -= dropH; bp = pZ(bp, vec3(0.0, 0.2, 0.0), qA.z); if (abs(qA.w) > 0.01) bp = pX(bp, vec3(0.0, 0.85, 0.0), qA.w); if (qA.w < 0.0) bp.y -= 0.72 * sin(min(1.57, -qA.w)); bp.y += qE;"].join("\n"),
    "bp = pY(bp, vec3(0.0), yaw); objectNormal = gN;"].join("\n");
  const BODY = (lod) => "transformed = bp * sc + at;" + (lod === 2 ? "{ float d = distance((modelMatrix * vec4(at, 1.0)).xyz, cameraPosition), g = max(1.0, d * lkPix / (0.42 * sc)); transformed = at + vec3(bp.x * g, bp.y * mix(1.0, g, 0.42), bp.z * g) * sc; }" : "") +
    "{ vec3 ca = unp(i5.x); float sl = aB.y; vec3 top = unp(i4.x), bot = unp(i4.y), sk = unp(i4.z), wear = vec3(1.0); float bare = mod(floor(i5.y), 2.0), sho = i5.z - 2.0 * floor(i5.z * 0.5); if (sl > 7.5) wear = color; else if (sl < 0.5) wear = top; else if (sl < 1.5) wear = bot; else if (sl < 2.5) wear = sk; else if (sl < 3.5) wear = unp(i4.w); else if (sl < 4.5) wear = ca; else if (sl < 5.5) wear = bot * 0.25 + vec3(0.03, 0.026, 0.024) + 0.5 * step(0.7, fract(i5.w * 17.0)); else if (sl < 6.5) wear = bare > 0.5 ? sk : top; else wear = sho > 0.5 ? sk : bot; vCo = wear * (0.8 + 0.2 * smoothstep(0.0, 1.2, position.y)); vGw = max(aB.w, step(1.5, i5.w) * vNight * 0.24); }\n";
  function material(lod) {
    if (!tab) tab = { value: table() };
    return LK.patch(new THREE.MeshPhongMaterial({ color: 0xffffff, specular: 0x141414, shininess: 12, side: THREE.DoubleSide, name: "lifePeople" + lod }), { key: "people" + lod, lite: 1, fill: 2.0, uniforms: { lkAct: tab, lkPix: PP.pix },
      vsHead: "uniform float lkPix; attribute vec3 color;\n" + HEAD, vsNormal: POSE(lod), vsBody: BODY(lod), fsHead: "varying vec3 vCo; varying float vGw;\n", fsMap: "diffuseColor.rgb = vCo;\n", fsNormal: "", fsEmis: "totalEmissiveRadiance += vCo * vGw * (0.5 + vNight * 2.2);\n",
      fsShade: "{ float rm = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 3.0); reflectedLight.indirectDiffuse += diffuseColor.rgb * rm * (vSky * 0.6 + 0.04); }\n" });
  }
  PP.pix = { value: 0.0008 };

  /* ======================= wardrobe ======================= */
  const cl = (l) => l.map(LK.hex), SKINS = cl([0xf3cfae, 0xe8b990, 0xd9a478, 0xc08657, 0x9a6440, 0x74462b, 0x573423]), HAIRS = cl([0x15120f, 0x2a1b12, 0x4a2f1c, 0x7a5230, 0xb98a4e, 0x8c3b1e, 0x8e8c88, 0xd8d5cf]);
  const BRIGHT = cl([0xd8d4cb, 0xf2f0ea, 0xc8362f, 0x2f6db3, 0xe0a72e, 0x3c8a5a, 0x5c5f66, 0x1f2a3c, 0xd76a8a, 0x68a8c8, 0xe07a34, 0x7a4b8c, 0x9aa870, 0x20242a]), DARKS = cl([0x20242c, 0x2c3a52, 0x3a4c6a, 0x4a4238, 0x6b5d48, 0x8a7a5e, 0x33373c, 0x58606a, 0x1b1c1e]);
  const EARTH = cl([0x6b4a2c, 0x7c6440, 0x5a5a3a, 0x8a4a2e, 0x4a3a30, 0x9a8458, 0x3f4c3a, 0x7a2f28, 0x3c4a5e]), ONE = (h) => cl([h]), P_ = PT;
  /** Outfits: colours, parts always worn, parts drawn by lot [part, chance], hair and hat habits. */
  const SETS = (PP.SETS = {
    city: { top: BRIGHT, bot: DARKS, acc: BRIGHT, maybe: [[P_.bag, 0.25], [P_.glasses, 0.2], [P_.coat, 0.2], [P_.cap, 0.1], [P_.scarf, 0.1], [P_.backpack, 0.12], [P_.tie, 0.08]], bare: 0.45, shorts: 0.12, skirt: 0.35 },
    tourist: { top: BRIGHT, bot: cl([0x8a7a5e, 0xb9a888, 0x3a4c6a, 0x5a6a48, 0xd8d4cb]), acc: BRIGHT, maybe: [[P_.sunhat, 0.3], [P_.cap, 0.3], [P_.backpack, 0.4], [P_.camera, 0.35], [P_.glasses, 0.4], [P_.bag, 0.15]], bare: 0.85, shorts: 0.55, skirt: 0.3 },
    worker: { top: cl([0x2f4a72, 0x3a4048, 0x5a4a38]), bot: cl([0x2c3a52, 0x3a3c40, 0x4a4238]), acc: cl([0xf08a1c, 0xe8d820]), parts: [P_.vest, P_.hardhat], bare: 0.3, one: true },
    ground: { top: cl([0x2a3444, 0x3a4048]), bot: cl([0x2a3444]), acc: cl([0xd8e23a, 0xf08a1c]), parts: [P_.vest], maybe: [[P_.cap, 0.5], [P_.headband, 0.5]], one: true },
    soldier: { top: cl([0x5a6244, 0x6a6448]), bot: cl([0x545c40, 0x625c44]), acc: cl([0x4a5238]), parts: [P_.helmet], maybe: [[P_.backpack, 0.4]], one: true },
    sailor: { top: cl([0xf2f2ee, 0x24304c]), bot: cl([0x24304c, 0xf2f2ee]), acc: cl([0xf4f4f0, 0x24304c]), parts: [P_.cap], one: true },
    hiker: { top: cl([0xc8362f, 0xe07a34, 0x2f6db3, 0x3c8a5a, 0xe0a72e]), bot: cl([0x4a4238, 0x3a3c40, 0x6b5d48]), acc: cl([0x2f6db3, 0xc8362f, 0x3c8a5a, 0xe07a34]), parts: [P_.backpack], maybe: [[P_.stick, 0.6], [P_.cap, 0.3], [P_.beanie, 0.25], [P_.sunhat, 0.15]], bare: 0.4, shorts: 0.3 },
    climber: { top: cl([0xc8362f, 0xe0a72e, 0x2f6db3, 0x5c9a3a]), bot: cl([0x2a2c30, 0x3a4c6a, 0x6b5d48]), acc: cl([0xe8e4da, 0xe07a34, 0x2f9ab3]), parts: [P_.helmet], maybe: [[P_.rope, 0.5]], bare: 0.5 },
    monk: { top: cl([0x8c3b1e, 0xa8481e, 0x7a2a1c]), bot: cl([0x6a2a1c]), acc: cl([0xe0a72e]), parts: [P_.robe], bald: 1, bare: 0.5 },
    medieval: { top: EARTH, bot: EARTH, acc: EARTH, maybe: [[P_.hood, 0.25], [P_.capeback, 0.2], [P_.apron, 0.25], [P_.sunhat, 0.15]], skirt: 0.8, bare: 0.2 },
    knight: { top: cl([0x8a8f98, 0x7a808a]), bot: cl([0x6a707a]), acc: cl([0xa83028, 0x2a4c8a]), parts: [P_.helmet], maybe: [[P_.capeback, 0.6], [P_.spear, 0.5], [P_.shield, 0.5]], one: true },
    farmer: { top: cl([0xa83a30, 0x3a5a8a, 0x8a7a50, 0x5a6a48]), bot: cl([0x3a4c6a, 0x6b5d48]), acc: cl([0xd8b860, 0xc8a050]), parts: [P_.sunhat], maybe: [[P_.apron, 0.2]], bare: 0.5 },
    swimmer: { top: SKINS, bot: cl([0xc8362f, 0x2f6db3, 0xe0a72e, 0x20242a, 0x3c8a5a, 0xd76a8a]), acc: BRIGHT, swim: true, bare: 1, shorts: 1, maybe: [[P_.glasses, 0.2]] },
    diver: { top: cl([0x16181c]), bot: cl([0x16181c]), acc: cl([0xe0a72e, 0x2f9ab3]), parts: [P_.tank], one: true },
    fisher: { top: cl([0xe0b52e, 0x2f4a62, 0x3a5a4a]), bot: cl([0xd8a82e, 0x3a4048]), acc: cl([0xe0b52e, 0x24304c]), maybe: [[P_.beanie, 0.6], [P_.sunhat, 0.2], [P_.apron, 0.2]] },
    rescue: { top: cl([0xe8501c]), bot: cl([0xe8501c, 0x1f2a3c]), acc: cl([0xe8e23a, 0xf2f2ee]), parts: [P_.helmet, P_.float], one: true },
    rafter: { top: BRIGHT, bot: cl([0x20242a]), acc: cl([0xe8501c, 0xe8c81c, 0x2f8ad0]), parts: [P_.helmet, P_.float], bare: 0.6, shorts: 0.7 },
    wingsuit: { top: cl([0xe8501c, 0x20a0c8, 0xe0c02a, 0xc8306a]), bot: cl([0x20242a]), acc: cl([0xe8501c, 0x20a0c8, 0xe0c02a, 0xc8306a]), parts: [P_.wings, P_.helmet, P_.backpack], one: true },
    guide: { top: cl([0x2f6b52]), bot: cl([0x8a7a5e]), acc: cl([0xe0a72e]), parts: [P_.cap], maybe: [[P_.flag, 0.6]], bare: 0.8 },
    chef: { top: cl([0xf2f0ea]), bot: cl([0x33373c]), acc: cl([0xf2f0ea, 0xa83028]), parts: [P_.apron], bare: 0.6 },
    band: { top: cl([0xa83028]), bot: cl([0x20242a]), acc: cl([0xe0c060]), parts: [P_.cap], one: true },
    soccer: { top: cl([0xf4f4f0]), bot: cl([0x20242a]), acc: cl([0xf4f4f0]), parts: [P_.socks], bare: 1, shorts: 1, one: true },
    ski: { top: BRIGHT, bot: cl([0x20242a, 0x2f4a72, 0x5a2a3a, 0x3a4a3a, 0xe8e8ec, 0x2f6db3]), acc: BRIGHT, maybe: [[P_.beanie, 0.55], [P_.helmet, 0.25], [P_.scarf, 0.5], [P_.glasses, 0.35], [P_.coat, 0.2]], bare: 0 },
    formal: { top: cl([0x1b1c22, 0x2a2c34, 0x3a3c48]), bot: cl([0x1b1c22, 0x2a2c34]), acc: BRIGHT, maybe: [[P_.tie, 0.6], [P_.coat, 0.3]], skirt: 0.6 } });
  const pick = (l, R) => l[Math.floor(R() * l.length)];
  /** Dress one person: { c: [top, bottom, skin, hair], acc, ma, mb, girth, scale } */
  PP.dress = function (kind, R, o) {
    o = o || {}; const S = SETS[kind] || SETS.city, kid = o.child != null ? o.child : !S.one && R() < (o.kids == null ? 0.12 : o.kids), fem = R() < 0.5, parts = new Set(S.parts || []), old = !kid && R() < 0.14, top = pick(S.top, R), i = Math.floor(R() * S.top.length);
    const skin = pick(SKINS, R), hair = old ? HAIRS[6 + (R() < 0.5 ? 1 : 0)] : pick(HAIRS.slice(0, 6), R); let bare = R() < (S.bare || 0) ? 1 : 0, sho = R() < (S.shorts || 0) ? 1 : 0;
    for (const [p, ch] of S.maybe || []) if (R() < ch) parts.add(p); if (S.skirt && fem && R() < S.skirt) { parts.add(P_.skirt); sho = 1; }
    const hats = [P_.cap, P_.sunhat, P_.hardhat, P_.beanie, P_.hood, P_.helmet, P_.headband]; let hat = 0; for (const h of hats) if (parts.has(h)) { if (hat) parts.delete(h); hat = hat || h; }
    if (!S.bald) { if (fem) parts.add(R() < 0.55 && hat !== P_.hood ? P_.long : P_.pony); else if (R() < 0.9 && hat !== P_.hood) parts.add(P_.short); if (!fem && !kid && R() < 0.25) parts.add(P_.beard); }
    if (kid) { parts.delete(P_.tie); parts.delete(P_.beard); parts.delete(P_.stick); if (R() < 0.12) parts.add(P_.balloon); }
    if (o.add) for (const p of [].concat(o.add)) parts.add(P_[p] || p); if (o.drop) for (const p of [].concat(o.drop)) parts.delete(P_[p] || p);
    let ma = bare, mb = sho; for (const p of parts) if (p < 22) ma += Math.pow(2, p); else mb += Math.pow(2, p - 21);
    return { c: [S.swim ? (fem ? pick(S.bot, R) : skin) : S.one ? S.top[i] : top, S.one ? pick(S.bot, R) : pick(S.bot, R), skin, hair], acc: pick(S.acc, R), ma, mb, girth: (kid ? 0.94 : 0.92 + R() * R() * 0.42) + (fem ? 2 : 0), scale: kid ? 0.55 + R() * 0.2 : (fem ? 0.93 : 1) + (R() - 0.5) * 0.1 };
  };

  /* ======================= walking nets ======================= */
  /** Paths people may walk: lines [[x, z] or [x, y, z] …] in the location's metres, joined where their points meet.
   *  y missing: the ground (or o.y(x, z)). o.step: spacing on slopes, o.w: how far to either side people keep. */
  PP.net = function (S, lines, o) {
    o = o || {}; const N = [], near = o.weld || 1.5, H = o.y || S.ground, node = (x, y, z) => { for (const n of N) if (Math.abs(n.x - x) < near && Math.abs(n.z - z) < near && Math.abs(n.y - y) < 2.5) return n; const n = { x, y, z, to: [], stop: 0 }; N.push(n); return n; };
    for (const l0 of lines) { const l = l0.pts || l0, st = o.step || 7; let p = null; l.forEach((q, i) => { const Q = q.length > 2 ? q : [q[0], null, q[1]]; if (i) { const A = l[i - 1].length > 2 ? l[i - 1] : [l[i - 1][0], null, l[i - 1][1]], d = Math.hypot(Q[0] - A[0], Q[2] - A[2]), k = Math.max(1, Math.round(d / st)); for (let j = 1; j <= k; j++) { const t = j / k, x = A[0] + (Q[0] - A[0]) * t, z = A[2] + (Q[2] - A[2]) * t, y = A[1] != null && Q[1] != null ? A[1] + (Q[1] - A[1]) * t : H(x, z), n = node(x, y, z); if (p && n !== p && !p.to.includes(n)) { p.to.push(n); n.to.push(p); } n.w = p.w = l0.w || o.w || 1; p = n; } } else p = node(Q[0], Q[1] != null ? Q[1] : H(Q[0], Q[2]), Q[2]); }); }
    return { N, S };
  };

  /* ======================= crowds ======================= */
  const list = PP.all; let seed = 1; const RR = K.rng(90210);
  class Person { constructor() { this.x = this.y = this.z = this.yaw = this.vx = this.vy = this.vz = this.t0 = 0; this.act = 0; this.ph = 0; this.rate = 0; this.py = 0; this.react = -1; this.grp = 0; this.next = 1e9; this.lod = -1; this.slot = -1; this.hide = false; } }
  /** Put someone into an action, standing still (seconds in one loop vary a little between people). */
  Person.prototype.do = function (act, rate) { const a = typeof act === "string" ? ID[act] : act, now = LK.now; if (a == null) throw new Error("no action " + act); this.settle(now); this.act = a; this.rate = (rate || 1) * (0.88 + this.seed * 0.24) / LOOP[a]; this.ph = (this.seed * 13.7) % 1; this.dirty = true; return this; };
  /** A move made one time from its beginning, over `secs` seconds. It would start again: give the next order before that. */
  Person.prototype.once = function (act, secs) { this.do(act); this.ph = 0; this.rate = 0.985 / secs; return this; };
  /** Fold the way covered so far into the start point. */
  Person.prototype.settle = function (now) { const t = Math.max(0, now - this.t0); this.x += this.vx * t; this.y += this.vy * t; this.z += this.vz * t; this.ph = (this.ph + t * this.rate) % 1; this.vx = this.vy = this.vz = 0; this.t0 = now; if (t > 0.45) this.py = this.yaw; };
  /** Walk in a straight line to a point; returns the seconds it takes. */
  Person.prototype.go = function (x, y, z, speed, act) { const now = LK.now, a = act == null ? this.gait : typeof act === "string" ? ID[act] : act; this.settle(now); const d = Math.hypot(x - this.x, z - this.z), D = Math.hypot(d, y - this.y), t = D / speed || 0.01; if (this.act !== a) this.ph = 0; this.act = a; this.vx = (x - this.x) / t; this.vy = (y - this.y) / t; this.vz = (z - this.z) / t; this.py = this.yaw; if (d > 0.05) this.yaw = Math.atan2(x - this.x, z - this.z); this.rate = speed / ((STRIDE[a] || 1.4) * this.scale); this.dirty = true; return t; };
  /** Take someone out of the scene and back in (also when they ride on something). */
  Person.prototype.show = function (on) { this.gone = !on; if (this.hide !== !on) { this.hide = !on; PP.changed = true; } return this; };
  Person.prototype.face = function (x, z) { this.settle(LK.now); this.py = this.yaw; this.yaw = Math.atan2(x - this.x, z - this.z); this.dirty = true; return this; };
  Person.prototype.pos = function (o) { const t = Math.max(0, LK.now - this.t0); o[0] = this.x + this.vx * t; o[1] = this.y + this.vy * t; o[2] = this.z + this.vz * t; return o; };
  /** Add one person to a location. o: { kit, x, y, z, yaw, act, react, group, kids, child, add, scale } — all in the location's metres. */
  PP.add = function (S, o) { S.seen = LK.now;
    const p = new Person(), d = PP.dress(o.kit || "city", RR, o); p.S = S; p.c = d.c; p.acc = d.acc; p.ma = d.ma; p.mb = d.mb; p.girth = d.girth; p.scale = d.scale * (o.scale || 1); p.seed = RR(); p.id = seed++; if (o.top != null) p.c[0] = LK.hex(o.top); if (o.lit) p.lit = true; if (o.bot != null) p.c[1] = LK.hex(o.bot); if (o.acc != null) p.acc = LK.hex(o.acc);
    p.x = o.x; p.z = o.z; p.y = o.y != null ? o.y : S.ground(o.x, o.z); p.yaw = p.py = o.yaw || 0; p.t0 = LK.now; p.gait = ID[o.gait || "walk"]; p.speed = (o.speed || 1.05 + RR() * 0.5) * (p.scale < 0.8 ? 0.85 : 1); p.react = o.react === false ? -1 : ID[o.react || (RR() < 0.5 ? "cheer" : RR() < 0.5 ? "wave" : "photo")]; p.grp = o.group || S.crowd || 0; p.vip = !!o.vip; p.air = !!o.air || ["swim", "float", "climb", "cling", "abseil", "skydive", "wingsuit", "hang", "dangle"].includes(o.act); p.do(o.act || "stand"); S.people.push(p); list.push(p); PP.changed = true; return p;
  };
  PP.remove = function (p) { let i = list.indexOf(p); if (i >= 0) list.splice(i, 1); i = p.S.people.indexOf(p); if (i >= 0) p.S.people.splice(i, 1); PP.changed = true; };
  /** Everyone of a location leaves (it is being unloaded). */
  PP.drop = function (S) { let n = 0; for (const p of list) if (p.S !== S) list[n++] = p; list.length = n; S.people = []; PP.changed = true; };
  const count = (n) => Math.max(1, Math.round(n * LK.amount()));
  /** n walkers on a net. They keep to their side, stop now and then, turn at crossings and never all at once. o.stops: actions for the pauses. */
  PP.walkers = function (S, net, n, o) {
    o = o || {}; const R = RR, out = []; if (!net.N.length) return out; for (let i = 0; i < count(n); i++) { const a = pick(net.N, R), b = a.to.length ? pick(a.to, R) : a, t = R(), p = PP.add(S, Object.assign({}, o, { x: L(a.x, b.x, t), y: L(a.y, b.y, t), z: L(a.z, b.z, t) })); p.net = net; p.from = a; p.to = b; p.side = (0.25 + R() * 0.75) * (R() < 0.85 ? 1 : -1); p.stops = o.stops || ["stand", "photo", "phone", "lookup", "point"]; p.lazy = o.lazy == null ? 0.06 : o.lazy; p.next = LK.now + R() * 0.5; p.brain = roam; p.go(p.x + 0.01, p.y, p.z, p.speed); out.push(p);
      if (o.pairs !== 0 && R() < (o.pairs || 0.35)) { const q = PP.add(S, Object.assign({}, o, { x: p.x, y: p.y, z: p.z })); Object.assign(q, { net, from: a, to: b, side: p.side - Math.sign(p.side) * 0.62 / (a.w || 1), stops: p.stops, lazy: 0, next: p.next, brain: roam, speed: p.speed, lead: p }); out.push(q); } }
    return out;
  };
  function roam(p, now) {
    const l = p.lead; if (l && l.net) { if (l.act !== l.gait && l.next > now + 0.3) { p.do(now % 2 < 1 ? "talk" : "listen"); p.face(l.x, l.z); p.next = l.next + 0.05; return; } p.from = l.from; p.to = l.to; p.next = l.next + 0.02; }
    else { if (p.act !== p.gait) p.pause = 0; else if (RR() < p.lazy) { p.do(pick(p.stops, RR)); p.next = now + 4 + RR() * 10; p.yaw += (RR() - 0.5) * 2; p.dirty = true; return; } const c = p.to.to.filter((q) => q !== p.from), nx = c.length ? pick(c, RR) : p.from; p.from = p.to; p.to = nx; }
    const a = p.from, b = p.to, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, w = (b.w || 1) * p.side, x = b.x - (dz / d) * w, z = b.z + (dx / d) * w, q = p.pos(_p), D = Math.hypot(x - q[0], z - q[2]); if (l) { const t = Math.max(0.3, l.next - now); p.go(x, b.y, z, Math.max(0.3, Math.min(3, D / t))); p.next = l.next + 0.02; } else p.next = now + p.go(x, b.y, z, p.speed);
  }
  const _p = [0, 0, 0];
  /** People at ease in an area: groups that talk, lone watchers, some strolling from spot to spot.
   *  area: { x, z, r } or { x, z, w, d, ry }, y optional. o.avoid: [{ x, z, r } | { x, z, w, d }]; o.look: [x, z] most turn towards; o.acts */
  PP.crowd = function (S, area, n, o) {
    o = o || {}; const R = RR, out = [], c = Math.cos(area.ry || 0), s = Math.sin(area.ry || 0), bad = (x, z) => (o.avoid || []).some((a) => (a.r ? Math.hypot(x - a.x, z - a.z) < a.r + 0.4 : Math.abs(x - a.x) < a.w / 2 + 0.4 && Math.abs(z - a.z) < a.d / 2 + 0.4)); const spot = () => { for (let k = 0; k < 20; k++) { let x, z; if (area.r) { const a = R() * TAU, r = Math.sqrt(R()) * area.r; x = area.x + Math.cos(a) * r; z = area.z + Math.sin(a) * r; } else { const u = (R() - 0.5) * area.w, v = (R() - 0.5) * area.d; x = area.x + u * c + v * s; z = area.z - u * s + v * c; } if (!bad(x, z)) return [x, z]; } return null; };
    const Y = (x, z) => (area.y != null ? area.y : S.ground(x, z)), T = count(n); let i = 0; while (i < T) { const q = spot(); if (!q) break; const g = o.look && R() < 0.75 ? 1 : 1 + Math.floor(R() * R() * 5), roamer = o.stroll !== 0 && R() < (o.stroll == null ? 0.3 : o.stroll);
      if (g > 1 && !roamer) { const a0 = R() * TAU; for (let k = 0; k < g && i < T; k++, i++) { const a = a0 + (k / g) * TAU + R() * 0.4, r = 0.42 + g * 0.1 + R() * 0.12, x = q[0] + Math.sin(a) * r, z = q[1] + Math.cos(a) * r; if (bad(x, z)) continue; const p = PP.add(S, Object.assign({}, o, { x, z, y: Y(x, z), act: pick(o.acts || ["talk", "talk", "listen", "laugh", "shift", "phone"], R) })); p.yaw = p.py = Math.atan2(q[0] - x, q[1] - z) + (R() - 0.5) * 0.5; out.push(p); } }
      else { i++; const p = PP.add(S, Object.assign({}, o, { x: q[0], z: q[1], y: Y(q[0], q[1]), act: pick(o.solo || o.acts || ["stand", "shift", "photo", "phone", "lookup", "stand"], R) })); p.yaw = p.py = o.look ? Math.atan2(o.look[0] - q[0], o.look[1] - q[1]) + (R() - 0.5) * 0.6 : R() * TAU; out.push(p); if (roamer) { p.next = LK.now + R() * 9; p.brain = (p, now) => { if (p.act !== p.gait) { const t = spot(); p.next = now + (t ? p.go(t[0], Y(t[0], t[1]), t[1], p.speed) : 5); } else { p.do(pick(o.solo || ["stand", "photo", "phone", "shift", "point"], R)); if (o.look) p.face(o.look[0], o.look[1]); p.next = now + 5 + R() * 14; } }; } } }
    return out;
  };
  /** Rows of seats: seats = [[x, y, z, yaw] …] (y = seat height minus 0.5 m); fill: share taken. */
  PP.seated = function (S, seats, o) { o = o || {}; const out = []; for (const q of seats) if (RR() < (o.fill == null ? 0.8 : o.fill) * Math.min(1, LK.amount() + 0.1)) out.push(PP.add(S, Object.assign({ react: "sitcheer" }, o, { x: q[0], y: q[1], z: q[2], yaw: q[3] + (RR() - 0.5) * 0.25, act: pick(o.acts || ["sit", "sit", "sittalk", "siteat"], RR) }))); return out; };
  /** A queue along a line, first in front. Every o.every seconds the first one goes to o.exit and joins again at the back. */
  PP.queue = function (S, line, n, o) {
    o = o || {}; const gap = o.gap || 0.85, cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const len = cum[cum.length - 1], at = (d) => { d = Math.min(d, len - 0.01); let i = 0; while (i < cum.length - 2 && cum[i + 1] < d) i++; const t = (d - cum[i]) / (cum[i + 1] - cum[i] || 1), a = line[i], b = line[i + 1]; const x = L(a[0], b[0], t), z = L(a[1], b[1], t); return [x, o.y != null ? o.y : S.ground(x, z), z]; };
    n = Math.min(count(n), Math.floor(len / gap)); const Q = []; for (let i = 0; i < n; i++) { const q = at(i * gap + RR() * 0.2), f = at(Math.max(0, i * gap - 0.6)), p = PP.add(S, Object.assign({}, o, { x: q[0], y: q[1], z: q[2], yaw: Math.atan2(f[0] - q[0] || line[0][0] - line[1][0], f[2] - q[2] || line[0][1] - line[1][1]), act: pick(["stand", "shift", "phone", "listen", "talk"], RR) })); Q.push(p); p.brain = (p, now) => { p.do(pick(["stand", "shift", "phone", "listen", "talk"], RR)); p.next = 1e9; }; }
    const every = o.every || 9; S.ticks = S.ticks || []; let t = every; S.ticks.push((dt, now) => { if ((t -= dt) > 0 || !Q.length) return; t = every * (0.7 + RR() * 0.6); const f = Q.shift(), e = o.exit || line[0], back = at(Q.length * gap); f.next = now + f.go(e[0], o.y != null ? o.y : S.ground(e[0], e[1]), e[1], f.speed); f.brain = (p, now) => { p.settle(now); const b = at(Math.min(len, back ? (Q.length + 1.5) * gap : len)); p.x = b[0]; p.y = b[1]; p.z = b[2]; const q = at(Q.indexOf(p) * gap); p.brain = (p) => { p.do("shift"); p.next = 1e9; }; p.next = now + p.go(q[0], q[1], q[2], p.speed); }; Q.push(f); Q.forEach((p, i) => { if (p === f) return; const q = at(i * gap); p.at = now + i * 0.18; p.next = p.at; p.brain = (p, now) => { p.next = now + p.go(q[0], q[1], q[2], 0.9); p.brain = (p) => { p.do(pick(["stand", "shift", "phone", "talk"], RR)); p.next = 1e9; }; }; }); });
    return Q;
  };
  /* spectators react: each location gets a group number; the livelier the group, the more of it joins in */
  const EX = Array.from({ length: 16 }, () => ({ v: 0, to: 0, dec: 0.2 })); let grp = 1;
  PP.group = () => (grp = (grp % 15) + 1);
  /** Excite a group: level 0..1, dying away over about `secs`. */
  LK.excite = (g, level, secs) => { const e = EX[g]; e.to = Math.max(e.to, level); e.dec = 1 / Math.max(0.5, secs || 6); };
  /** Someone riding on something that moves: call each frame with place and turn in location metres. */
  PP.ride = function (p, x, y, z, yaw) { p.air = true; p.x = x; p.y = y; p.z = z; p.yaw = p.py = yaw; if (p.t0 > LK.now - 0.5) p.t0 -= 0.5; if (p.vx || p.vz) p.vx = p.vy = p.vz = 0; if (p.slot >= 0) { const e = pool[p.lod], o = p.slot * FL, a = e.a, w = p.S.world(x, y, z, _v); a[o] = w.x - org.x; a[o + 1] = w.y - org.y; a[o + 2] = w.z - org.z; a[o + 3] = yaw + p.S.rot; a[o + 11] = a[o + 3]; e.dirty = true; } };

  /* ======================= drawing ======================= */
  const FL = 24, pool = [], org = new THREE.Vector3(), _v = new THREE.Vector3(); let grpO = null, tt = 0, lastC = new THREE.Vector3(1e9, 0, 0);
  LK.prepare = async function () {
    if (grpO) return; const q = LK.q(), cap = [[26, 160, 1200], [70, 420, 2600], [130, 800, 4200], [200, 1200, 6000]][q]; grpO = new THREE.Group(); grpO.name = "lifePeople"; grpO.userData.moves = true;
    for (let l = 0; l < 3; l++) { const g = figure(l), b = new THREE.InstancedInterleavedBuffer(new Float32Array(cap[l] * FL), FL, 1); b.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < 6; i++) g.setAttribute("i" + i, new THREE.InterleavedBufferAttribute(b, 4, i * 4)); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); const m = new THREE.Mesh(g, material(l)); m.frustumCulled = false; m.visible = false; m.name = "lifePeople:" + l; m.castShadow = false; m.receiveShadow = l < 2; grpO.add(m); pool.push({ m, g, b, a: b.array, n: 0, cap: cap[l], who: [] }); await K.breathe(); }
    // soft shadows on the ground, stretched away from the sun, for everyone near enough to see them
    const sg = new THREE.BufferGeometry(); sg.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 0, 1, -1, 0, 1], 3)); sg.setIndex([0, 2, 1, 0, 3, 2]); const sm = LK.patch(RJ.vfx.flatMaterial({ name: "lifeShade", polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { key: "pshade", cloud: false, vsHead: "attribute vec4 i0; attribute vec4 i1; attribute vec4 i3; varying vec2 vq; varying float vK;\n",
      vsBody: "{ vec3 at = i0.xyz + i1.xyz * max(0.0, vTime - i1.w); float el = max(vSunD.y, 0.0), ln = min(3.2, 1.6 * i3.z * length(vSunD.xz) / max(el, 0.05)) + 0.35; vec2 d = -normalize(vSunD.xz + vec2(1e-4)); vec2 q = position.xz; vK = smoothstep(0.02, 0.2, el) * (1.0 - vNight) * (i3.y > 15.5 ? 0.0 : 1.0) * mix(1.0, 0.6, smoothstep(1.0, 3.0, ln)); vq = vec2(q.x, q.y); transformed = at + vec3(0.0, 0.035, 0.0); transformed.xz += d * (q.y * ln - 0.2) + vec2(-d.y, d.x) * q.x * 0.3 * i3.z; if (vK < 0.01) transformed = at; }\n",
      fsHead: "varying vec2 vq; varying float vK;\n", fsEnd: "{ float x = abs(vq.x), y = vq.y, w = mix(0.5, 0.95, smoothstep(0.05, 0.5, y)) * smoothstep(1.0, 0.86, y) * smoothstep(-0.02, 0.1, y); float a = smoothstep(w, w * 0.45, x) * vK * 0.46; gl_FragColor = vec4(0.0, 0.004, 0.012, 1.0) * a; }" });
    for (let l = 0; l < 2; l++) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute("position", sg.attributes.position); g.setIndex(sg.index); for (const k of ["i0", "i1", "i3"]) g.setAttribute(k, pool[l].g.attributes[k]); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9); const m = new THREE.Mesh(g, sm); m.frustumCulled = false; m.visible = false; m.renderOrder = 1; m.name = "lifePeople:shade"; grpO.add(m); pool[l].sh = m; }
    await LK.warm(grpO); grpO.visible = true; RJ.world.scene.add(grpO);
    if (LK.movesReady) await LK.movesReady(); if (LK.fxReady) await LK.fxReady();
  };
  function write(p, e, o, w) {
    const a = e.a, S = p.S, c = S.cr == null ? (S.cr = Math.cos(S.rot)) : S.cr, s = S.sr == null ? (S.sr = Math.sin(S.rot)) : S.sr; S.world(p.x, p.y, p.z, _v); a[o] = _v.x - org.x; a[o + 1] = _v.y - org.y; a[o + 2] = _v.z - org.z; a[o + 3] = p.yaw + S.rot; a[o + 4] = p.vx * c + p.vz * s; a[o + 5] = p.vy; a[o + 6] = -p.vx * s + p.vz * c; a[o + 7] = p.t0; a[o + 8] = p.act; a[o + 9] = p.ph; a[o + 10] = p.rate; a[o + 11] = p.py + S.rot; a[o + 12] = p.react; a[o + 13] = p.grp + (p.air ? 16 : 0); a[o + 14] = p.scale; a[o + 15] = p.girth; a[o + 16] = p.c[0]; a[o + 17] = p.c[1]; a[o + 18] = p.c[2]; a[o + 19] = p.c[3]; a[o + 20] = p.acc; a[o + 21] = p.ma; a[o + 22] = p.mb; a[o + 23] = p.seed + (p.lit ? 2 : 0); // + 2: stands in floodlight after dark
  }
  const near = [], cmp = (a, b) => a.d - b.d;
  function tier(cam) {
    const C = cam.position, zoom = Math.tan((cam.fov || 60) * 0.00873) / 0.577, D = [[20, 60, 450], [42, 190, 1300], [64, 320, 3600], [90, 460, 4500]][LK.q()]; for (const e of pool) { e.n = 0; e.who.length = 0; } near.length = 0; lastC.copy(C);
    org.set(Math.round(C.x / 512) * 512, 0, Math.round(C.z / 512) * 512); if (LK.near) org.y = Math.round(LK.near.y / 64) * 64; PP.pix.value = (1.15 / (RJ.renderer ? RJ.renderer.domElement.height || 720 : 720)) * 2 * Math.tan((cam.fov || 60) * 0.00873);
    for (const S of LK.sites) { if (!S.on || S.quiet) continue; const l = S.local(C.x, C.z), cy = C.y - S.y; for (const p of S.people) { p.slot = -1; if (p.hide) continue; const t = Math.max(0, LK.now - p.t0), dx = p.x + p.vx * t - l[0], dy = p.y + p.vy * t - cy, dz = p.z + p.vz * t - l[1]; p.d = (Math.sqrt(dx * dx + dy * dy + dz * dz) * zoom * (S.crowdLod || 1)) / (p.scale > 1.5 ? p.scale * 0.6 : 1); /* giants are seen from further away */ if (p.d < D[2] || (p.vip && p.d < D[2] * 2)) near.push(p); } }
    near.sort(cmp); for (const p of near) { let k = p.d < D[0] ? 0 : p.d < D[1] ? 1 : 2; while (k < 3 && pool[k].n >= pool[k].cap) k++; if (k > 2) continue; const e = pool[k]; p.lod = k; p.slot = e.n++; e.who.push(p); write(p, e, p.slot * FL); p.dirty = false; }
    let n = 0; for (const e of pool) { e.g.instanceCount = e.n; e.m.visible = e.n > 0; e.m.position.copy(org); e.m.updateMatrix(); e.m.updateMatrixWorld(true); if (e.sh) { e.sh.geometry.instanceCount = e.n; e.sh.visible = e.n > 0 && LK.night() < 0.9; e.sh.position.copy(org); e.sh.updateMatrixWorld(true); } e.dirty = e.n > 0; n += e.n; } PP.drawn = n; PP.tiers = pool.map((e) => e.n);
  }
  PP.update = function (dt, cam) {
    for (let i = 0; i < 16; i++) { const e = EX[i]; e.v += (e.to - e.v) * Math.min(1, dt * 2.5); e.to = Math.max(0, e.to - e.dec * dt); LK.U.lkEx.value[i] = e.v; }
    if (!grpO) return; const now = LK.now; let any = false;
    for (const S of LK.sites) { if (!S.on) continue; any = any || S.people.length > 0;
      // the place slept while you were away: everybody goes on from where they were, not from where they would have walked to
      const gap = S.seen == null ? 0 : now - S.seen; S.seen = now; if (gap > 1) { for (const p of S.people) { p.t0 += gap; if (p.next < 1e8) p.next += gap; } PP.changed = true; }
      if (S.ticks) for (const f of S.ticks) f(dt, now); for (const p of S.people) if (p.next <= now && p.brain) p.brain(p, Math.max(now, 0)); }
    tt -= dt; if (tt <= 0 || PP.changed || lastC.distanceToSquared(cam.position) > 900) { tt = 0.25; PP.changed = false; tier(cam); } else for (const e of pool) for (const p of e.who) if (p.dirty) { write(p, e, p.slot * FL); p.dirty = false; e.dirty = true; }
    for (const e of pool) if (e.dirty) { e.dirty = false; const b = e.b; if (b.clearUpdateRanges) { b.clearUpdateRanges(); b.addUpdateRange(0, e.n * FL); } else if (b.updateRange) { b.updateRange.offset = 0; b.updateRange.count = e.n * FL; } b.needsUpdate = true; }
  };
  LK.wrap = function (T) { for (const S of LK.sites) if (S.seen != null) S.seen -= T; for (const p of list) { p.t0 -= T; if (p.next < 1e8) p.next -= T; } PP.changed = true; if (LK.fxWrap) LK.fxWrap(T); };
})(window.RJ);

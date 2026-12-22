/* Jet City — village kit: everything the village is made with, generated in code (no downloads).
 *   · K.textures()   a layered material atlas: 26 tiling surfaces (plaster, timber, roof tile, stone, paper, cloth,
 *                    ground, rock, …) as two texture arrays, colour + roughness and normal + occlusion + glow mask
 *   · K.material()   one shared physically lit material that reads the atlas; the layer comes from the vertices, so a
 *                    whole house is a single draw call
 *   · K.Builder      modelling tools in life-size metres: framed walls with recessed openings, curved tiled roofs with
 *                    thickness, ridge caps, rafters, railings, stairs, lanterns, signs; three levels of detail
 *   · K.bakeAO       ambient occlusion baked per vertex from the model's own shape
 * Runs on three r128 and r170 (WebGL 2). */
(function (RJ) {
  "use strict";
  const K = (RJ.vkit = {});
  const TAU = Math.PI * 2;
  K.TAU = TAU;
  /** One life-size metre is S metres in the game: the imported village is built about nine times life size. */
  K.S = 9;
  K.angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
  K.sstep = (e0, e1, x) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
  K.lerp = (a, b, t) => a + (b - a) * t;
  /** The graphics step the village draws at; "smooth" is the game's lean Medium. */
  K.step = () => (RJ.settings && RJ.settings.quality === "medium" && RJ.settings.smooth ? "smooth" : (RJ.settings && RJ.settings.quality) || "medium");
  K.clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  K.rng = function (seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const hash2 = (x, z) => { let h = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  K.hash2 = hash2;
  K.vnoise = function (x, z) { const xi = Math.floor(x), zi = Math.floor(z), xf = x - xi, zf = z - zi, u = xf * xf * (3 - 2 * xf), w = zf * zf * (3 - 2 * zf);
    const a = hash2(xi, zi), b = hash2(xi + 1, zi), c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1); return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w; };
  K.fbm = (x, z, o) => { let s = 0, a = 0.5, n = 0; for (let i = 0; i < o; i++) { s += K.vnoise(x, z) * a; n += a; a *= 0.5; x = x * 2.03 + 17.1; z = z * 2.03 + 9.7; } return s / n; };
  K.ridged = (x, z, o) => { let s = 0, a = 0.5, n = 0, w = 1; for (let i = 0; i < o; i++) { const r = 1 - Math.abs(K.vnoise(x, z) * 2 - 1), q = r * r * w; s += q * a; n += a; w = Math.min(1, q * 1.6); a *= 0.5; x = x * 2.07 + 31.7; z = z * 2.07 + 13.3; } return s / n; };
  /** Give the page a breath: long work is cut into slices so the game keeps drawing while the village is made. */
  let sliceT = 0; K.urgent = false;
  K.breathe = async function (force) { const now = performance.now(); if (!force && now - sliceT < (K.urgent ? 60 : 7)) return; await new Promise((r) => setTimeout(r, 0)); sliceT = performance.now(); };
  const raf = () => new Promise((r) => { let d = false; const f = () => { if (!d) { d = true; r(); } }; requestAnimationFrame(f); setTimeout(f, 60); });
  K.nextFrame = () => (K.urgent ? K.breathe() : raf().then(() => { sliceT = performance.now(); }));

  /* ======================= THE ATLAS ======================= */
  const NAMES = ["plaster", "planks", "beam", "kawara", "bark_shingle", "plank_roof", "ashlar", "fieldstone", "shoji", "koshi", "cloth", "facade", "paving", "dirt", "grass", "forest", "rock", "sand", "goods", "signs", "bark", "crops", "leaves", "tatami", "ripple", "foam"];
  const L = (K.L = {}); NAMES.forEach((n, i) => (L[n] = i));
  /** Life-size metres covered by one repeat of each layer, across and up. */
  const REP = (K.REP = []);
  [[4, 4], [2.4, 3.2], [2.4, 1.2], [2.4, 2.4], [3, 2.2], [3, 4], [3.2, 2.4], [4, 4], [0.95, 1.9], [1.9, 1.9], [2, 2], [5.4, 2.7], [6, 6], [7, 7], [9, 9], [8, 8], [14, 14], [9, 9], [2.4, 2.4], [1, 1], [2, 4], [8, 8], [1.5, 1.5], [1.8, 1.8], [6, 6], [6, 6]].forEach((r) => REP.push(r));

  async function field(N, pu, pv, oct, seed) { // tiling value noise, 0..1
    const out = new Float32Array(N * N); let amp = 1, tot = 0;
    for (let o = 0; o < oct && pu <= N && pv <= N; o++) {
      const g = new Float32Array(pu * pv), r = K.rng(seed + o * 101); for (let i = 0; i < g.length; i++) g[i] = r();
      for (let y = 0; y < N; y++) { const fy = (y / N) * pv, y0 = Math.floor(fy), ty = fy - y0, wy = ty * ty * (3 - 2 * ty), r0 = (y0 % pv) * pu, r1 = ((y0 + 1) % pv) * pu;
        for (let x = 0; x < N; x++) { const fx = (x / N) * pu, x0 = Math.floor(fx), tx = fx - x0, wx = tx * tx * (3 - 2 * tx), xa = x0 % pu, xb = (x0 + 1) % pu;
          const a = g[r0 + xa] + (g[r0 + xb] - g[r0 + xa]) * wx, b = g[r1 + xa] + (g[r1 + xb] - g[r1 + xa]) * wx; out[y * N + x] += (a + (b - a) * wy) * amp; } if ((y & 63) === 63) await K.breathe(); }
      tot += amp; amp *= 0.55; pu *= 2; pv *= 2;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  }
  async function cells(N, c, seed) { // tiling Worley cells: edge distance and cell id
    const r = K.rng(seed), px = new Float32Array(c * c), py = new Float32Array(c * c), id = new Float32Array(c * c);
    for (let i = 0; i < c * c; i++) { px[i] = 0.12 + r() * 0.76; py[i] = 0.12 + r() * 0.76; id[i] = r(); }
    const E = new Float32Array(N * N), I = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if (x === 0 && (y & 31) === 31) await K.breathe();
      const fx = (x / N) * c, fy = (y / N) * c, cx = Math.floor(fx), cy = Math.floor(fy); let d1 = 9, d2 = 9, b = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const gx = (cx + i + c) % c, gy = (cy + j + c) % c, k = gy * c + gx, dx = cx + i + px[k] - fx, dy = cy + j + py[k] - fy, d = Math.sqrt(dx * dx + dy * dy); if (d < d1) { d2 = d1; d1 = d; b = k; } else if (d < d2) d2 = d; }
      E[y * N + x] = d2 - d1; I[y * N + x] = id[b];
    }
    return { E, I };
  }
  const sm = K.sstep;

  /** Invented characters: a few brush strokes on a 3 x 3 grid (no real words). */
  K.glyph = function (x, R, cx, cy, s) {
    x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = s * 0.12;
    const P = (u, v) => [cx + (u - 0.5) * s * 0.8, cy + (v - 0.5) * s * 0.8], n = 4 + Math.floor(R() * 4);
    for (let k = 0; k < n; k++) { const t = R(); x.beginPath();
      if (t < 0.32) { const v = Math.floor(R() * 4) / 3, u0 = R() * 0.3, u1 = 0.7 + R() * 0.3; x.moveTo(...P(u0, v)); x.lineTo(...P(u1, v + (R() - 0.5) * 0.08)); }
      else if (t < 0.58) { const u = Math.floor(R() * 4) / 3, v0 = R() * 0.3, v1 = 0.7 + R() * 0.3; x.moveTo(...P(u, v0)); x.lineTo(...P(u, v1)); if (R() < 0.4) x.lineTo(...P(u - 0.12, v1 - 0.1)); }
      else if (t < 0.82) { const u = R(), v = R() * 0.4; x.moveTo(...P(u, v)); x.quadraticCurveTo(...P(u + (R() - 0.5) * 0.4, v + 0.4), ...P(R() < 0.5 ? 0 : 1, 0.95)); }
      else { const [px, py] = P(R(), R()); x.moveTo(px, py); x.lineTo(px + s * 0.08, py + s * 0.1); }
      x.stroke(); }
    x.save(); x.lineWidth = Math.max(1.5, s * 0.07); x.beginPath(); x.arc(cx + s * 0.27, cy - s * 0.27, s * 0.1, 0.6, 5.4); x.stroke(); x.beginPath(); x.moveTo(cx - s * 0.34, cy + s * 0.36); x.quadraticCurveTo(cx, cy + s * 0.24, cx + s * 0.34, cy + s * 0.4); x.stroke(); x.restore(); // the script's own ring and ground stroke, so no glyph matches a real letter
  };
  /** The village's own emblem: a heron standing between two reeds inside a broken ring. */
  K.emblem = function (x, cx, cy, r) {
    x.lineCap = "round"; x.lineJoin = "round"; x.lineWidth = r * 0.12;
    x.beginPath(); x.arc(cx, cy, r * 0.9, -0.35, Math.PI * 1.35); x.stroke();
    x.lineWidth = r * 0.1; x.beginPath(); x.moveTo(cx - r * 0.1, cy + r * 0.62); x.lineTo(cx - r * 0.04, cy + r * 0.16); x.stroke();
    x.beginPath(); x.moveTo(cx - r * 0.42, cy + r * 0.2); x.quadraticCurveTo(cx - r * 0.05, cy - r * 0.22, cx + r * 0.2, cy + r * 0.02); x.quadraticCurveTo(cx + r * 0.02, cy + r * 0.26, cx - r * 0.42, cy + r * 0.2); x.fill();
    x.lineWidth = r * 0.09; x.beginPath(); x.moveTo(cx + r * 0.14, cy); x.quadraticCurveTo(cx + r * 0.34, cy - r * 0.2, cx + r * 0.12, cy - r * 0.42); x.quadraticCurveTo(cx + r * 0.2, cy - r * 0.62, cx + r * 0.58, cy - r * 0.42); x.stroke();
    x.lineWidth = r * 0.06; for (const k of [-0.55, 0.42]) { x.beginPath(); x.moveTo(cx + r * k, cy + r * 0.62); x.quadraticCurveTo(cx + r * (k + 0.03), cy + r * 0.2, cx + r * (k + 0.14), cy - r * 0.05); x.stroke(); }
  };
  /** The sign sheet: 4 x 4 cells. 0-7 upright boards with two characters, 8 emblem, 9-11 single characters,
   *  12-13 wide shop boards, 14 a bowl with steam, 15 a painted crane-and-pine screen. */
  function signCanvas(N) {
    const c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d", { willReadFrequently: true }), R = K.rng(5150), q = N / 4;
    x.fillStyle = "#f2ead6"; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 1400; i++) { x.fillStyle = "rgba(90,70,40," + R() * 0.05 + ")"; x.fillRect(R() * N, R() * N, 1 + R() * 30, 1); }
    x.strokeStyle = x.fillStyle = "#231a14";
    for (let i = 0; i < 8; i++) { const cx = (i % 4) * q + q / 2, cy = Math.floor(i / 4) * q; K.glyph(x, R, cx, cy + q * 0.28, q * 0.46); K.glyph(x, R, cx, cy + q * 0.74, q * 0.46); }
    K.emblem(x, q / 2, q * 2.5, q * 0.42);
    for (let i = 1; i < 4; i++) K.glyph(x, R, i * q + q / 2, q * 2.5, q * 0.8);
    for (let i = 0; i < 2; i++) for (let k = 0; k < 4; k++) K.glyph(x, R, i * q + q * (0.14 + k * 0.24), q * 3.5, q * 0.24);
    { const cx = q * 2.5, cy = q * 3.6; x.beginPath(); x.arc(cx, cy, q * 0.3, 0, Math.PI); x.closePath(); x.fill(); x.lineWidth = q * 0.05; for (let k = -1; k < 2; k++) { x.beginPath(); x.moveTo(cx + k * q * 0.14, cy - q * 0.08); x.bezierCurveTo(cx + k * q * 0.14 - q * 0.08, cy - q * 0.18, cx + k * q * 0.14 + q * 0.08, cy - q * 0.28, cx + k * q * 0.14, cy - q * 0.4); x.stroke(); } }
    { const ox = q * 3, oy = q * 3; x.fillStyle = "#d8c690"; x.fillRect(ox, oy, q, q); x.fillStyle = "#3d5a44"; for (let k = 0; k < 9; k++) { x.beginPath(); x.ellipse(ox + q * (0.1 + R() * 0.8), oy + q * (0.12 + R() * 0.3), q * 0.14, q * 0.045, 0, 0, TAU); x.fill(); } x.strokeStyle = "#4a3828"; x.lineWidth = q * 0.04; x.beginPath(); x.moveTo(ox + q * 0.15, oy + q); x.quadraticCurveTo(ox + q * 0.4, oy + q * 0.6, ox + q * 0.6, oy + q * 0.3); x.stroke(); x.strokeStyle = x.fillStyle = "#f7f4ec"; K.emblem(x, ox + q * 0.66, oy + q * 0.68, q * 0.24); }
    return x.getImageData(0, 0, N, N).data;
  }

  let tex = null;
  /** Build (once) the two texture arrays; the work is spread over frames. */
  K.textures = async function () {
    if (tex) return tex;
    const q = RJ.settings && RJ.settings.quality, N = q === "low" ? 256 : 512, n = NAMES.length, A = new Uint8Array(N * N * 4 * n), B = new Uint8Array(N * N * 4 * n);
    const F = {}; const mkf = async (k, ...a) => { F[k] = await field(N, ...a); await K.breathe(); };
    await mkf("a", 4, 4, 6, 11); await mkf("b", 12, 12, 5, 23); await mkf("c", 48, 48, 3, 37); await mkf("gv", 64, 3, 3, 41); await mkf("gu", 3, 64, 3, 43); await mkf("d", 3, 3, 3, 59);
    const W1 = await cells(N, 7, 71); await K.breathe(); const W2 = await cells(N, 14, 73); await K.breathe(); const W3 = await cells(N, 5, 79); const W4 = await cells(N, 34, 83); await K.breathe();
    const sg = signCanvas(N); const o = [0, 0, 0, 0, 0, 1, 0]; // r g b rough height ao glow
    const set = (r, g, b, ro, h, ao, em) => { o[0] = r; o[1] = g; o[2] = b; o[3] = ro; o[4] = h; o[5] = ao == null ? 1 : ao; o[6] = em || 0; };
    const H = new Float32Array(N * N), at = (f, x, y) => f[((y % N) + N) % N * N + ((x % N) + N) % N];
    const PAINT = {
      plaster(u, v, i) { const a = F.a[i], b = F.b[i], c = F.c[i], st = sm(0.5, 0.75, F.d[i]) * 0.14, cr = sm(0.02, 0.0, W3.E[i] + (b - 0.5) * 0.12) * sm(0.6, 0.72, a) * 0.14; const k = 0.93 - (0.5 - a) * 0.2 - st - cr - (0.5 - c) * 0.07; set(k, k * (0.985 - st * 0.2), k * (0.95 - st * 0.4), 0.92, a * 0.35 + c * 0.3 - cr * 1.5, 1 - cr); },
      planks(u, v, i) { const n = 8, f = u * n, k = Math.floor(f), t = f - k, e = Math.min(t, 1 - t), gap = sm(0.05, 0.012, e), g = F.gv[i], id = hash2(k, 7), wear = sm(0.45, 0.8, F.b[i]) * 0.1; const s = (0.74 + id * 0.24) * (0.72 + g * 0.5) * (1 - gap * 0.75) + wear; set(s, s * 0.985, s * 0.96, 0.85, (1 - gap) * 0.9 + g * 0.25, 1 - gap * 0.8); },
      beam(u, v, i) { const g = F.gu[i], kn = sm(0.09, 0.0, W3.E[i]) * 0; const s = 0.62 + g * 0.5 - sm(0.6, 0.8, F.a[i]) * 0.12; set(s, s * 0.98, s * 0.95, 0.82, g * 0.5 + kn, 0.92 + g * 0.08); },
      kawara(u, v, i) { // pan-and-cover roof tiles: rounded cover rows, stepped courses, each tile its own shade
        const nx = 8, ny = 9, fx = u * nx, kx = Math.floor(fx), tx = fx - kx, fy = v * ny, ky = Math.floor(fy), ty = fy - ky; const cov = Math.abs(tx - 0.5) < 0.24, prof = cov ? Math.sqrt(Math.max(0, 1 - Math.pow((tx - 0.5) / 0.25, 2))) : 0.22 * Math.pow(Math.abs(Math.abs(tx - 0.5) - 0.5) * 3.8, 2) * 0.4;
        const lip = sm(0.0, 0.1, ty), id = hash2(kx + 3, ky * 5 + (cov ? 1 : 0)), moss = sm(0.6, 0.82, F.b[i]) * (cov ? 0.2 : 0.75) * sm(0.35, 0.65, F.d[i]); const s = (0.74 + id * 0.3) * (0.72 + 0.28 * lip) * (cov ? 1 : 0.66) * (0.86 + F.c[i] * 0.28);
        set(s * (1 - moss * 0.35), s * (1 + moss * 0.05), s * (1 - moss * 0.45), 0.58 + moss * 0.35 + F.c[i] * 0.12, prof * 1.5 + (1 - ty) * 0.42 + F.c[i] * 0.05, (cov ? 1 : 0.62) * (0.7 + 0.3 * lip)); },
      bark_shingle(u, v, i) { const ny = 9, fy = v * ny + (F.b[i] - 0.5) * 0.3, ky = Math.floor(fy), ty = fy - ky, nx = 16, k = Math.floor(u * nx + hash2(ky, 3) * nx) % nx, id = hash2(k, ky), tx = (u * nx + hash2(ky, 3) * nx) % 1, e = sm(0.0, 0.07, Math.min(tx, 1 - tx)); const s = (0.62 + id * 0.3) * (0.66 + 0.34 * sm(0, 0.2, ty)) * (0.7 + F.gv[i] * 0.55) * (0.8 + 0.2 * e), m = sm(0.55, 0.8, F.a[i]) * 0.35; set(s * (1 - m * 0.4), s, s * (1 - m * 0.5), 0.95, (1 - ty) * 0.9 + F.gv[i] * 0.35 + e * 0.2, 0.6 + 0.4 * sm(0, 0.25, ty)); },
      plank_roof(u, v, i) { const n = 7, f = u * n, k = Math.floor(f), t = f - k, bat = Math.abs(t - 0.5) > 0.43, id = hash2(k, 19), g = F.gv[i], chip = sm(0.62, 0.72, F.b[i] * 0.7 + F.c[i] * 0.3) * 0.3, s = (0.78 + id * 0.2) * (0.76 + g * 0.42) * (bat ? 1.06 : 0.95) * (1 - 0.45 * sm(0.06, 0, Math.abs(Math.abs(t - 0.5) - 0.42))); set(s + chip * 0.25, s + chip * 0.2, s + chip * 0.12, 0.78, (bat ? 1.2 : 0.3) + g * 0.2, bat ? 1 : 0.82); },
      ashlar(u, v, i) { const ny = 5, ky = Math.floor(v * ny), ty = v * ny - ky, nx = 4, sh = (ky % 2) * 0.5 + hash2(ky, 5) * 0.2, fx = u * nx + sh, kx = ((Math.floor(fx) % nx) + nx) % nx, tx = fx - Math.floor(fx), e = Math.min(Math.min(tx, 1 - tx) * 1.35, Math.min(ty, 1 - ty)), j = sm(0.075, 0.02, e + (F.c[i] - 0.5) * 0.04), id = hash2(kx, ky + 31); const mo = sm(0.55, 0.85, F.b[i]) * 0.4, s = (0.68 + id * 0.26) * (0.8 + F.b[i] * 0.4) * (1 - j * 0.55); set(s * (1 - mo * 0.22), s, s * (1 - mo * 0.4), 0.93, (1 - j) * (0.9 + id * 0.2) + F.c[i] * 0.28, 1 - j * 0.65); },
      fieldstone(u, v, i) { const e = W1.E[i], id = W1.I[i], j = sm(0.12, 0.03, e), mo = sm(0.5, 0.8, F.a[i]) * 0.4, s = (0.58 + id * 0.36) * (0.8 + F.b[i] * 0.4) * (1 - j * 0.6); set(s * (1 - mo * 0.25), s, s * (1 - mo * 0.45), 0.95, Math.min(1, e * 3.2) * 1.5 + F.c[i] * 0.3, 1 - j * 0.7); },
      shoji(u, v, i) { const fr = Math.min(Math.min(u, 1 - u) * 0.95, Math.min(v, 1 - v) * 1.9), out = fr < 0.045, skirt = v < 0.2; const gx = Math.abs(((u * 3.999) % 1) - 0.5), gy = Math.abs(((v * 7.999) % 1) - 0.5), bar = gx > 0.455 || gy > 0.455; if (out || (bar && !skirt)) { const s = 0.36 + F.gv[i] * 0.16; set(s, s * 0.8, s * 0.6, 0.8, out ? 1.6 : 0.9, 0.95); } else if (skirt) { const s = 0.46 + F.gu[i] * 0.2; set(s, s * 0.8, s * 0.58, 0.8, 0.3, 0.85); } else { const s = 0.88 + F.b[i] * 0.1; set(s, s * 0.97, s * 0.88, 0.95, 0.05, 0.86 + 0.14 * sm(0.45, 0.3, Math.max(gx, gy)), 0.85); } },
      koshi(u, v, i) { const fr = Math.min(u, 1 - u, v, 1 - v), t = (u * 13) % 1, bar = Math.abs(t - 0.5) < 0.25, cross = Math.abs(((v * 3) % 1) - 0.5) > 0.465; if (fr < 0.035) { const s = 0.5 + F.gv[i] * 0.2; set(s, s * 0.86, s * 0.7, 0.8, 1.6, 0.95); } else if (bar || cross) { const s = 0.42 + F.gv[i] * 0.22; set(s, s * 0.84, s * 0.66, 0.82, 1.1, 0.9); } else { const s = 0.1 + v * 0.05; set(s * 1.1, s * 0.95, s * 0.8, 0.9, 0, 0.5, 0.75); } },
      cloth(u, v, i) { const w = Math.sin(u * TAU * 96) * Math.sin(v * TAU * 96), fold = Math.sin(u * TAU * 3 + F.d[i] * 4) * 0.5 + 0.5, s = 0.84 + w * 0.05 - (1 - fold) * 0.14 + (F.b[i] - 0.5) * 0.1; set(s, s, s, 0.96, fold * 1.6 + w * 0.12, 0.82 + 0.18 * fold); },
      facade(u, v, i) { // the far version of a wall: one storey, two bays, timber frame and a lit window in each
        const bx = (u * 2) % 1, post = Math.min(bx, 1 - bx) < 0.035 || v > 0.95 || v < 0.07, win = bx > 0.2 && bx < 0.8 && v > 0.3 && v < 0.8, wf = win && (bx < 0.235 || bx > 0.765 || v < 0.35 || v > 0.755), g = F.gv[i]; if (post) { const s = 0.36 + g * 0.16; set(s, s * 0.82, s * 0.66, 0.85, 1.4, 0.9); } else if (wf) set(0.3, 0.23, 0.17, 0.85, 1.3, 0.9); else if (win) { const bar = (((bx - 0.235) / 0.53) * 8) % 1 < 0.4; set(bar ? 0.36 : 0.62, bar ? 0.28 : 0.57, bar ? 0.2 : 0.45, 0.9, bar ? 0.6 : 0, 0.7, bar ? 0.1 : 0.8); } else { const s = 0.9 - (0.5 - F.a[i]) * 0.16 - sm(0.3, 0.05, v) * 0.14 - sm(0.8, 0.95, v) * 0.22; set(s, s * 0.97, s * 0.91, 0.93, 0.5, 1); } },
      paving(u, v, i) { const e = W1.E[i], id = W1.I[i], j = sm(0.07, 0.015, e), s = (0.74 + id * 0.2) * (0.84 + F.b[i] * 0.3) * (1 - j * 0.32), m = j * sm(0.45, 0.7, F.a[i]) * 0.5; set(s * (1 - m * 0.3), s * 0.985, s * (0.94 - m * 0.4), 0.92, Math.min(0.5, e * 2) + F.c[i] * 0.12, 1 - j * 0.5); },
      dirt(u, v, i) { const p = sm(0.3, 0.55, W2.E[i]) * (W2.I[i] > 0.72 ? 1 : 0), s = 0.72 + (F.a[i] - 0.5) * 0.34 + (F.c[i] - 0.5) * 0.16 + p * 0.1; set(s, s * 0.93, s * (0.8 + p * 0.1), 0.97, F.b[i] * 0.4 + F.c[i] * 0.25 + p * 0.6, 1); },
      grass(u, v, i) { const a = F.a[i], b = F.b[i], c = F.c[i], d = F.d[i], s = 0.55 + (b - 0.5) * 0.42 + (c - 0.5) * 0.44, dry = sm(0.5, 0.78, a) * 0.5, cl = W2.I[i] > 0.9 ? sm(0.2, 0.5, W2.E[i]) * 0.25 : 0; set(s * (0.72 + dry * 0.5) + cl * 0.4, s * (1 + dry * 0.08) + cl * 0.3, s * (0.42 + d * 0.14) + cl * 0.1, 0.98, b * 0.8 + c * 0.7, 0.66 + c * 0.34); },
      forest(u, v, i) { const a = F.a[i], b = F.b[i], c = F.c[i], lf = W2.I[i] * sm(0.05, 0.3, W2.E[i]), s = 0.34 + (b - 0.5) * 0.3 + (c - 0.5) * 0.3, m = sm(0.45, 0.65, a); set(s * (1.0 - m * 0.4) + lf * 0.05, s * (0.92 + m * 0.18) + lf * 0.03, s * 0.55, 0.98, b + lf * 0.5, 0.6 + c * 0.4); },
      rock(u, v, i) { const a = F.a[i], b = F.b[i], c = F.c[i], d = F.d[i], yy = ((v * N) | 0) + (((a - 0.5) * 0.34 + (d - 0.5) * 0.2) * N) | 0, st = at(F.gu, (u * N) | 0, yy), rg = (q, k) => Math.pow(1 - Math.abs(q * 2 - 1), k), cr = rg(a, 22) * 0.9 + rg(b, 26) * 0.5, fac = sm(0.42, 0.58, at(F.a, (u * N + N / 3) | 0, yy)), s = 0.55 + (fac - 0.5) * 0.16 + (st - 0.5) * 0.36 + (b - 0.5) * 0.24 + (c - 0.5) * 0.18 - cr * 0.2; set(s, s * 0.91, s * 0.81, 0.95, fac * 1.3 + st * 1.7 + a * 1.2 + b * 0.9 + c * 0.2 - cr * 1.1, 1 - Math.min(0.55, cr * 0.5) - (1 - fac) * 0.12); },
      sand(u, v, i) { const s = 0.86 + (F.a[i] - 0.5) * 0.2 + (F.c[i] - 0.5) * 0.1; set(s, s * 0.92, s * 0.76, 0.97, F.b[i] * 0.4 + Math.sin(v * TAU * 14 + F.a[i] * 9) * 0.12, 1); },
      goods(u, v, i) { // shop shelves: three boards of jars, bundles and boxes
        const fy = v * 3, ky = Math.floor(fy), ty = fy - ky; if (ty < 0.09) { const s = 0.42 + F.gu[i] * 0.2; set(s, s * 0.8, s * 0.6, 0.85, 1.6, 0.9); return; } const nx = 7 + ky * 2, fx = u * nx, kx = Math.floor(fx), tx = fx - kx, id = hash2(kx, ky + 57), id2 = hash2(kx + 40, ky), h = 0.42 + id * 0.42, jar = id2 > 0.45, w = jar ? 0.4 * Math.sqrt(Math.max(0.1, 1 - Math.pow((ty - 0.09 - h / 2) / (h * 0.62), 2))) : 0.43; if (ty - 0.09 < h && Math.abs(tx - 0.5) < w) { const p = [[0.62, 0.3, 0.2], [0.75, 0.62, 0.36], [0.3, 0.42, 0.44], [0.7, 0.68, 0.6], [0.42, 0.5, 0.3], [0.5, 0.28, 0.3]][Math.floor(id2 * 5.99)], s = 0.8 + 0.35 * (1 - Math.abs(tx - 0.42) * 2) * (jar ? 1 : 0.3); set(p[0] * s, p[1] * s, p[2] * s, jar ? 0.4 : 0.9, 1 + (jar ? w - Math.abs(tx - 0.5) : 0.2), 0.95, 0.12); } else set(0.13, 0.1, 0.075, 0.95, 0, 0.6, 0.25); },
      signs(u, v, i) { const k = ((N - 1 - ((v * N) | 0)) * N + ((u * N) | 0)) * 4, e = Math.min((u * 4) % 1, 1 - ((u * 4) % 1), (v * 4) % 1, 1 - ((v * 4) % 1)), fr = e < 0.035, s = fr ? 0.4 : 1; set(sg[k] / 255 * s, sg[k + 1] / 255 * s, sg[k + 2] / 255 * s, 0.7, fr ? 1 : 0.4 + sg[k] / 900, 1, 0.3); },
      bark(u, v, i) { const f = F.gv[i], r = Math.abs(f * 2 - 1), s = 0.42 + r * 0.55 + (F.b[i] - 0.5) * 0.2; set(s, s * 0.92, s * 0.82, 0.96, r * 2 + F.b[i] * 0.5, 0.55 + r * 0.45); },
      crops(u, v, i) { const n = 10, t = (u * n) % 1, row = Math.abs(t - 0.5) * 2, w = sm(0.95, 0.35, row + (F.c[i] - 0.5) * 0.9), s = 0.5 + F.c[i] * 0.4 + (F.b[i] - 0.5) * 0.3; if (w > 0.4) set(s * 0.78, s, s * 0.45, 0.97, 1.2 * w + F.c[i], 0.95); else set(s * 0.66, s * 0.54, s * 0.4, 0.97, 0, 0.6); },
      leaves(u, v, i) { const w = W4, e = w.E[i], id = w.I[i], c = F.c[i], b = F.b[i], s = (0.5 + id * 0.4) * (0.62 + 0.5 * sm(0.0, 0.4, e)) * (0.72 + b * 0.5) * (0.85 + c * 0.25); set(s * (0.9 + id * 0.1), s, s * 0.72, 0.92, sm(0, 0.5, e) * 1.1 + id * 0.8 + b, 0.4 + 0.6 * sm(0, 0.4, e)); },
      tatami(u, v, i) { const b = Math.min(u, 1 - u) < 0.04, s = 0.74 + F.gu[i] * 0.2; if (b) set(0.2, 0.26, 0.2, 0.9, 0.5, 1); else set(s, s * 0.94, s * 0.66, 0.92, F.gu[i] * 0.3, 1); },
      ripple(u, v, i) { set(1, 1, 1, 0.1, (F.a[i] * 0.9 + F.b[i] * 0.5 + F.c[i] * 0.08) * 1.7, 1); },
      foam(u, v, i) { const f = sm(0.42, 0.75, F.gv[i] * 0.55 + F.b[i] * 0.45); set(0.78 + f * 0.22, 0.86 + f * 0.14, 0.9 + f * 0.1, 0.5, f, 1, f); },
    };
    const STR = { plaster: 1.6, planks: 3, beam: 2, kawara: 4.2, bark_shingle: 3.4, plank_roof: 3, ashlar: 4, fieldstone: 4.4, shoji: 2.4, koshi: 3, cloth: 2.6, facade: 3, paving: 3.2, dirt: 2, grass: 2.6, forest: 3, rock: 6.5, sand: 1.4, goods: 3, signs: 1.4, bark: 4, crops: 3, leaves: 4, tatami: 1.4, ripple: 5, foam: 2 };
    for (let l = 0; l < n; l++) {
      const name = NAMES[l], f = PAINT[name], off = l * N * N * 4;
      for (let y = 0; y < N; y++) { for (let x = 0; x < N; x++) { const i = y * N + x; f((x + 0.5) / N, (y + 0.5) / N, i); const j = off + i * 4;
        A[j] = K.clamp(o[0], 0, 1) * 255; A[j + 1] = K.clamp(o[1], 0, 1) * 255; A[j + 2] = K.clamp(o[2], 0, 1) * 255; A[j + 3] = K.clamp(o[3], 0.04, 1) * 255; H[i] = o[4]; B[j + 2] = K.clamp(o[5], 0, 1) * 255; B[j + 3] = K.clamp(o[6], 0, 1) * 255; }
        if ((y & 31) === 31) await K.breathe(); }
      const s = STR[name] * 0.5 * (N / 512);
      for (let y = 0; y < N; y++) { const yu = ((y + 1) % N) * N, yd = ((y + N - 1) % N) * N, y0 = y * N; for (let x = 0; x < N; x++) { const dx = (H[y0 + (x + N - 1) % N] - H[y0 + (x + 1) % N]) * s, dy = (H[yd + x] - H[yu + x]) * s, l2 = 1 / Math.sqrt(dx * dx + dy * dy + 1), j = off + (y0 + x) * 4; B[j] = (dx * l2 * 0.5 + 0.5) * 255; B[j + 1] = (dy * l2 * 0.5 + 0.5) * 255; } if ((y & 63) === 63) await K.breathe(); }
      await K.breathe();
    }
    const Arr = THREE.DataArrayTexture || THREE.DataTexture2DArray, an = Math.min(RJ.aniso ? RJ.aniso() : 4, q === "medium" || q === "low" ? 2 : 8);
    const mk = (d) => { const t = new Arr(d, N, N, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.unpackAlignment = 4; t.needsUpdate = true; return t; };
    K.AVG = []; for (let l = 0; l < n; l++) { const q4 = [0, 0, 0, 0, 0]; let m = 0; for (let i = l * N * N * 4; i < (l + 1) * N * N * 4; i += 28, m++) { q4[0] += A[i]; q4[1] += A[i + 1]; q4[2] += A[i + 2]; q4[3] += B[i + 2]; q4[4] += B[i + 3]; } K.AVG.push(q4.map((x) => x / m / 255)); U.vAvg.value[l].set(K.AVG[l][3], K.AVG[l][4]); }
    tex = { alb: mk(A), nrm: mk(B), N };
    U.vTexN.value = N; U.vAlb.value = tex.alb; U.vNrm.value = tex.nrm;
    return tex;
  };

  /* ======================= MATERIALS ======================= */
  /** Uniforms shared by every village material: clock, night, wind, the glow of big techniques, the shadow map. */
  K.ENV = parseInt(THREE.REVISION, 10) < 152 ? 0.85 : 0.6; // (more in the Claude app, which has no sky photograph to light with). The open sky's share of the light on materials that do not sample the sky map
  const NG = (K.NGLOW = 4);
  const U = (K.U = { vAlb: { value: null }, vNrm: { value: null }, vTime: { value: 0 }, vNight: { value: 0 }, vWind: { value: new THREE.Vector4(1, 0.4, 1, 0) },
    vGlowP: { value: Array.from({ length: NG }, () => new THREE.Vector4(0, -1e6, 0, 1)) }, vGlowC: { value: Array.from({ length: NG }, () => new THREE.Vector3()) },
    vShTex: { value: null }, vLmTex: { value: null }, vLmXf: { value: new THREE.Vector3(0, 0, 0) }, vShXf: { value: new THREE.Vector4(0, 0, 1, 0) }, vShSh: { value: new THREE.Vector3(0, 0, 258) }, vTexN: { value: 256 }, vAvg: { value: Array.from({ length: 26 }, () => new THREE.Vector2(1, 0)) }, vEnv: { value: new THREE.Vector3(0.3, 0.33, 0.36) }, vSky: { value: new THREE.Color(0.5, 0.65, 0.85) }, vSunC: { value: new THREE.Color(1, 1, 1) } });
  K.GLSL_VS = "uniform float vTime; uniform float vNight; uniform vec4 vWind;\n";
  K.GLSL_LIT = [
    "uniform vec4 vGlowP[" + NG + "]; uniform vec3 vGlowC[" + NG + "]; uniform sampler2D vShTex; uniform sampler2D vLmTex; uniform vec3 vLmXf; uniform vec4 vShXf; uniform vec3 vShSh; uniform vec3 vSky; uniform vec3 vSunC; uniform vec3 vEnv; uniform float vTexN;",
    // light thrown by fires, lightning and lanterns of the big techniques (no scene lights: nothing recompiles)
    "vec3 vGlow(vec3 wp, vec3 wn){ vec3 s = vec3(0.0); if (dot(vGlowC[0], vec3(1.0)) <= 0.0) return s; for (int i = 0; i < " + NG + "; i++) { vec3 d = vGlowP[i].xyz - wp; float l = length(d), r = vGlowP[i].w; float a = max(0.0, 1.0 - l / r); if (a > 0.0) s += vGlowC[i] * a * a * (0.35 + 0.65 * max(0.0, dot(wn, d / max(l, 1.0)))); } return s; }",
    "vec3 vLamp(vec3 wp){ if (vNight < 0.02 || vLmXf.z == 0.0) return vec3(0.0); float l = texture2D(vLmTex, (wp.xz - vLmXf.xy) * vLmXf.z + 0.5).r; return vec3(1.0, 0.55, 0.23) * (l * l * 1.0 + l * 0.3) * vNight * exp(-max(0.0, wp.y - 285.0) * 0.022); }",
    "vec2 vShade(vec3 wp){ vec2 q = (wp.xz - vShSh.xy * (wp.y - vShSh.z) - vShXf.xy) * vShXf.z + 0.5; if (vShXf.w < 0.5 || q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) return vec2(0.0); return texture2D(vShTex, q).rg * vShXf.w; }"].join("\n");
  K.GLSL_FS = [
    "precision highp sampler2DArray;",
    "uniform sampler2DArray vAlb; uniform sampler2DArray vNrm; uniform float vTime; uniform float vNight;",
    K.GLSL_LIT,
    // tangent frame from screen derivatives, so meshes carry no tangents
    "vec3 vBump(vec3 N, vec3 vp, vec2 uv, vec2 m){ vec3 q0 = dFdx(vp), q1 = dFdy(vp); vec2 s0 = dFdx(uv), s1 = dFdy(uv); vec3 a = cross(q1, N), b = cross(N, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)); float s = d <= 0.0 ? 0.0 : inversesqrt(d); return normalize(T * (m.x * s) + B * (m.y * s) + N * sqrt(max(0.05, 1.0 - dot(m, m)))); }",
    "float vHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }", ""].join("\n");
  /* The lean light: the village is lit by one sun and one sky, so its materials skip three's general light loop. Haze and
   * cloud shadow change slowly over the ground and are worked out per vertex; the haze text is the game's own, run on black and
   * on white, which gives "colour x T + A" whatever the formula is. o.lite: 1 = sun and sky per pixel (with the game's near
   * shadows and the glow of explosions), 2 = the material brings its own light per vertex. */
  const CH = THREE.ShaderChunk, LC = THREE.RJ_LINEAR ? "rjDecL(" : "("; // both builds of the game use the older light scale (js/three-boot.js); LC follows its optional linear mode
  // the game's sun shadow map follows the aircraft (its own shadow, nearby trees); four reads here in place of the soft filter's seventeen
  const NEARSH_FN = "#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0\nfloat vNearSh(vec4 c){ vec3 p = c.xyz / c.w; if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0 || p.z > 1.0) return 1.0; p.z += directionalLightShadows[0].shadowBias; vec2 m = directionalLightShadows[0].shadowMapSize, q = p.xy * m - 0.5, f = fract(q), b = (floor(q) + 0.5) / m, e = 1.0 / m; return mix(mix(step(p.z, unpackRGBAToDepth(texture2D(directionalShadowMap[0], b))), step(p.z, unpackRGBAToDepth(texture2D(directionalShadowMap[0], b + vec2(e.x, 0.0)))), f.x), mix(step(p.z, unpackRGBAToDepth(texture2D(directionalShadowMap[0], b + vec2(0.0, e.y)))), step(p.z, unpackRGBAToDepth(texture2D(directionalShadowMap[0], b + e))), f.x), f.y); }\n#endif\n";
  K.LIGHT_VS = "struct DirectionalLight { vec3 direction; vec3 color; }; struct HemisphereLight { vec3 direction; vec3 skyColor; vec3 groundColor; }; uniform vec3 ambientLightColor;\n#if NUM_DIR_LIGHTS > 0\nuniform DirectionalLight directionalLights[NUM_DIR_LIGHTS];\n#endif\n#if NUM_HEMI_LIGHTS > 0\nuniform HemisphereLight hemisphereLights[NUM_HEMI_LIGHTS];\n#endif\n" +
    "vec3 vSunAt(vec3 n){\n#if NUM_DIR_LIGHTS > 0\n return " + LC + "directionalLights[0].color) * max(dot(n, directionalLights[0].direction), 0.0);\n#else\n return vec3(0.0);\n#endif\n}\nvec3 vSkyAt(vec3 n){ vec3 c = " + LC + "ambientLightColor);\n#if NUM_HEMI_LIGHTS > 0\n c += mix(" + LC + "hemisphereLights[0].groundColor), " + LC + "hemisphereLights[0].skyColor), 0.5 * dot(n, hemisphereLights[0].direction) + 0.5);\n#endif\n return c; }\n" + K.GLSL_LIT + "\nuniform vec2 vAvg[26];\n";
  const LITE_FS = ["float vSh = 1.0;", "#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0", "if (receiveShadow && vViewPosition.z < 1400.0) vSh = vNearSh(vDirectionalShadowCoord[0]);", "#endif",
    "vec3 vSunL = vec3(0.0), vSkyL = " + LC + "ambientLightColor);", "#if NUM_DIR_LIGHTS > 0", "vSunL = " + LC + "directionalLights[0].color) * (max(dot(normal, directionalLights[0].direction), 0.0) * vSh);", "#endif",
    "#if NUM_HEMI_LIGHTS > 0", "vSkyL += mix(" + LC + "hemisphereLights[0].groundColor), " + LC + "hemisphereLights[0].skyColor), 0.5 * dot(normal, hemisphereLights[0].direction) + 0.5);", "#endif",
    "reflectedLight.directDiffuse = vSunL * diffuseColor.rgb; reflectedLight.indirectDiffuse = vSkyL * diffuseColor.rgb;",
    "#if NUM_POINT_LIGHTS > 0", "if (vViewPosition.z < 2500.0) for (int i = 0; i < NUM_POINT_LIGHTS; i++) { vec3 pc = pointLights[i].color; if (pc.r + pc.g + pc.b <= 0.0) continue; vec3 d = pointLights[i].position + vViewPosition; float l = length(d), R = pointLights[i].distance; if (R > 0.0 && l > R) continue; float q = R > 0.0 ? 1.0 - l / R : 1.0; reflectedLight.directDiffuse += pc * diffuseColor.rgb * (max(0.0, dot(normal, d / max(l, 1.0))) * pow(q, pointLights[i].decay)); }", "#endif", ""].join("\n");
  function lean(v, f, o) { // rewrite one compiled pair of shaders
    const pars = CH.fog_pars_fragment.replace(/varying[^;]*;/g, "").replace(/#ifdef USE_FOG|#endif/g, ""), body = CH.fog_fragment.replace(/#ifdef USE_FOG|#endif/g, "").replace(/gl_FragColor/g, "vfC"), fog = /gl_FragColor/.test(CH.fog_fragment);
    const cs = o.cloud !== false && RJ.world && RJ.world.GLSL_CLOUDSHADOW;
    v = v.replace("#include <common>", "#include <common>\nvarying vec4 vHzA; varying vec4 vHzT;\n" + (cs ? cs + "\n" : "") + (fog ? "#ifdef USE_FOG\n" + pars + "\n#endif\n" : ""));
    v = v.replace("#include <fog_vertex>", "#include <fog_vertex>\nvHzA = vec4(0.0, 0.0, 0.0, 1.0); vHzT = vec4(1.0);\n" + (fog ? "#ifdef USE_FOG\n{ vec4 vfC = vec4(0.0, 0.0, 0.0, 1.0); " + body + " vHzA.rgb = vfC.rgb; vfC = vec4(1.0); " + body + " vHzT.rgb = vfC.rgb - vHzA.rgb; }\n#endif\n" : "") + (cs ? "vHzA.w = rjCloudShadow(vWp);\n" : ""));
    f = f.replace("#include <common>", "#include <common>\nvarying vec4 vHzA; varying vec4 vHzT;\n"); if (fog) f = f.replace("#include <fog_fragment>", "gl_FragColor.rgb = gl_FragColor.rgb * vHzT.rgb + vHzA.rgb;");
    f = f.replace("#include <lights_phong_fragment>", "").replace("#include <specularmap_fragment>", "").replace("#include <lights_fragment_maps>", "").replace("#include <lights_fragment_begin>", o.lite === 2 ? "" : LITE_FS); if (o.lite === 1) f = f.replace("#include <shadowmap_pars_fragment>", "#include <shadowmap_pars_fragment>\n" + NEARSH_FN);
    return [v, f];
  }
  /** Patch a built-in material: o.vsHead/vsBody (after begin_vertex)/fsHead/fsMap/fsNormal/fsRough/fsEmis/fsAO … */
  K.patch = function (m, o) {
    m.customProgramCacheKey = () => "rjvk|" + o.key;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U, o.uniforms || {}); if (o.cloud !== false && RJ.world && RJ.world.cloudShadowU) Object.assign(sh.uniforms, RJ.world.cloudShadowU);
      let v = sh.vertexShader, f = sh.fragmentShader;
      const cs = o.cloud !== false && RJ.world && RJ.world.GLSL_CLOUDSHADOW;
      v = v.replace("#include <common>", "#include <common>\n" + K.GLSL_VS + "varying vec3 vWp;\n" + (o.vsHead || ""));
      if (o.vsNormal) v = v.replace("#include <beginnormal_vertex>", "#include <beginnormal_vertex>\n" + o.vsNormal);
      if (o.vsColor) v = v.replace("#include <color_vertex>", o.vsColor);
      v = v.replace("#include <begin_vertex>", "#include <begin_vertex>\n" + (o.vsBody || ""));
      v = v.replace("#include <project_vertex>", (o.vsProject || "#include <project_vertex>") + "\n{ vec4 wq = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n wq = instanceMatrix * wq;\n#endif\n vWp = (modelMatrix * wq).xyz; }\n" + (o.vsEnd || ""));
      f = f.replace("#include <common>", "#include <common>\n" + ((!o.lite && cs) || "") + K.GLSL_FS + "varying vec3 vWp;\n" + (o.fsHead || ""));
      const rep = (a, b) => { if (b != null) f = f.replace("#include <" + a + ">", b); }; if (o.lite) [v, f] = lean(v, f, o);
      rep("map_fragment", o.fsMap); rep("color_fragment", o.fsColor); rep("roughnessmap_fragment", o.fsRough); rep("normal_fragment_maps", o.fsNormal); rep("emissivemap_fragment", o.fsEmis);
      rep("lights_fragment_end", o.lite === 2 ? o.fsLight : (o.lite ? "" : "#include <lights_fragment_end>\n") + "{ vec3 wN = inverseTransformDirection(normal, viewMatrix);\n" + (!cs ? "" : o.lite ? "float cS = vHzA.w; reflectedLight.directDiffuse *= cS; reflectedLight.directSpecular *= cS;\n" : "float cS = rjCloudShadow(vWp); reflectedLight.directDiffuse *= cS; reflectedLight.directSpecular *= cS;\n") +
        (o.fsShade || "") + (o.sky ? "reflectedLight.indirectDiffuse += diffuseColor.rgb * vEnv * (0.62 + 0.38 * wN.y);\n" : "") + "reflectedLight.indirectDiffuse *= " + (o.fill || 1.45).toFixed(2) + ";\nreflectedLight.indirectDiffuse += diffuseColor.rgb * (vGlow(vWp, wN) + vLamp(vWp)); }");
      if (o.fsAO) rep("aomap_fragment", "#include <aomap_fragment>\n" + o.fsAO);
      if (o.fsEnd) f = f.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n" + o.fsEnd);
      if (o.fsOut) { const c = RJ.OUT_CHUNK || "#include <output_fragment>"; f = f.replace(c, o.fsOut + "\n" + c); }
      // r128 leaves cameraPosition at zero for basic materials; the view matrix always has it
      if (m.isMeshBasicMaterial && v.includes("cameraPosition")) v = v.replace(/\bcameraPosition\b/g, "vCamAt()").replace("#include <common>", "#include <common>\nvec3 vCamAt(){ return -(viewMatrix[3].xyz * mat3(viewMatrix)); }");
      sh.vertexShader = v; sh.fragmentShader = f;
    };
    return m;
  };
  let houseMat = null, houseFar = null;
  /** The material of every building, wall, prop and bridge. Vertex attribute aM: layer, window id, occlusion, tint. */
  K.material = function (far) { // far: the same picture without mirror-like light, for everything a street or more away
    if (!far) return houseMat || (houseMat = buildMaterial(false)); return houseFar || (houseFar = buildMaterial(true));
  };
  function buildMaterial(far) {
    const VH = "attribute vec4 aM; varying vec4 vM; varying vec2 vTuv; varying float vSeed;\n", FH = "varying vec4 vM; varying vec2 vTuv; varying float vSeed; vec4 tN;\n";
    const VC = "vColor.xyz = color.xyz;\n#ifdef USE_COLOR_ALPHA\n vColor.w = 1.0;\n#endif\n#ifdef USE_INSTANCING_COLOR\n vColor.xyz *= mix(vec3(1.0), instanceColor.xyz, step(0.5, aM.w));\n#endif\n";
    const VB = "vM = aM; vTuv = uv; vSeed = 0.0;\n#ifdef USE_INSTANCING\n vSeed = fract(dot(instanceMatrix[3].xz, vec2(0.0137, 0.0291)));\n#endif\n";
    // windows: lamplight behind paper and lattice after dark (each window its own), a faint interior glow by day
    const EM = "float id = vM.y * 255.0; float on = id < 0.5 ? 0.0 : id > 254.5 ? 1.0 : step(vHash(vec2(id * 0.137, vSeed * 91.7)), 0.62); float g = tN.a * step(0.5, id); vec3 warm = mix(vec3(1.0, 0.52, 0.2), vec3(1.0, 0.72, 0.4), vHash(vec2(vSeed, id))); totalEmissiveRadiance += warm * g * (on * vNight * (id > 254.5 ? 1.7 : 1.05) + (id > 254.5 ? 0.35 : 0.09)) * (id > 254.5 ? diffuseColor.rgb + 0.25 : vec3(1.0));";
    if (far) return K.patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x000000, shininess: 1, name: "villageBuildFar" }), { key: "buildfar", lite: 2, vsColor: VC, vsBody: VB,
      // from a few hundred metres: light, shade and occlusion per corner, one picture read per pixel (two behind windows)
      vsHead: VH + "varying vec3 vLs; varying vec3 vLa;\n" + K.LIGHT_VS,
      vsEnd: "{ vec3 nV = normalize(transformedNormal + vec3(0.0, 1e-5, 0.0)), nW = normalize((vec4(nV, 0.0) * viewMatrix).xyz); vLs = vSunAt(nV) * (1.0 - vShade(vWp).g) * mix(1.0, aM.z, 0.4); vLa = (vSkyAt(nV) + vEnv * (0.62 + 0.38 * nW.y)) * 1.45 + vGlow(vWp, nW) + vLamp(vWp); vLa *= aM.z * vAvg[int(aM.x * 255.0 + 0.5)].x; }\n",
      fsHead: FH + "varying vec3 vLs; varying vec3 vLa;\n", fsMap: "float vLay = floor(vM.x * 255.0 + 0.5); diffuseColor.rgb *= texture(vAlb, vec3(vTuv, vLay)).rgb;\n", fsNormal: "",
      fsEmis: "if (vM.y > 0.001) { tN = texture(vNrm, vec3(vTuv, vLay)); " + EM + " }\n", fsLight: "reflectedLight.directDiffuse = diffuseColor.rgb * vLs * vHzA.w; reflectedLight.indirectDiffuse = diffuseColor.rgb * vLa;\n" });
    return K.patch(new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x3a3936, shininess: 16, name: "villageBuild" }), { key: "build", sky: true, lite: 1, vsHead: VH, vsColor: VC,
      // cloth (tint value 0.3) sways: door curtains, awnings, banners
      vsBody: VB + "if (aM.w > 0.2 && aM.w < 0.4) { float ph = vTime * 2.1 + position.x * 0.9 + position.z * 0.7 + vSeed * 40.0; transformed += normal * (sin(ph) * 0.05 + sin(ph * 2.3) * 0.02) * (1.0 - uv.y) * 2.0; }",
      fsHead: FH, fsMap: "float vLay = floor(vM.x * 255.0 + 0.5); vec4 tA = texture(vAlb, vec3(vTuv, vLay)); tN = texture(vNrm, vec3(vTuv, vLay)); diffuseColor.rgb *= tA.rgb;\n",
      fsNormal: "normal = vBump(normal, -vViewPosition, vTuv, tN.rg * 2.0 - 1.0);\n", fsEmis: "if (vM.y > 0.001) { " + EM + " }\n",
      fsShade: "#if NUM_DIR_LIGHTS > 0\n{ vec3 hV = normalize(directionalLights[0].direction + normalize(vViewPosition)); float hs = max(dot(normal, hV), 0.0); hs *= hs; hs *= hs; hs *= hs; hs *= hs; reflectedLight.directSpecular = vSunL * (hs * 0.51 * (1.0 - tA.a) * 2.2 * cS); }\n#endif\nfloat hS = vShade(vWp).g; reflectedLight.directDiffuse *= 1.0 - hS; reflectedLight.directSpecular *= 1.0 - hS; reflectedLight.directDiffuse *= mix(1.0, vM.z, 0.4);\n",
      fsAO: "reflectedLight.indirectDiffuse *= vM.z * tN.b;\n" });
  }

  /* ======================= THE MODELLING TOOLS ======================= */
  const V3 = (x, y, z) => [x, y, z];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  /** lod 0 near, 1 middle, 2 far. Units: life-size metres, y up, the front of a building faces +z. */
  function Builder(lod) { this.lod = lod || 0; this.p = []; this.n = []; this.u = []; this.m = []; this.c = []; this.ix = []; this.st = []; this.ox = this.oy = this.oz = 0; this.cs = 1; this.sn = 0; this.win = 1; this.nodes = []; }
  K.Builder = Builder;
  const Bp = Builder.prototype;
  Bp.push = function (x, y, z, ry) { this.st.push([this.ox, this.oy, this.oz, this.cs, this.sn]); const c = Math.cos(ry || 0), s = Math.sin(ry || 0); const nx = this.ox + this.cs * x + this.sn * z, nz = this.oz - this.sn * x + this.cs * z; this.ox = nx; this.oy += y; this.oz = nz; const cc = this.cs * c - this.sn * s, ss = this.sn * c + this.cs * s; this.cs = cc; this.sn = ss; return this; };
  Bp.pop = function () { [this.ox, this.oy, this.oz, this.cs, this.sn] = this.st.pop(); return this; };
  Bp.tp = function (a) { return [this.ox + this.cs * a[0] + this.sn * a[2], this.oy + a[1], this.oz - this.sn * a[0] + this.cs * a[2]]; };
  Bp.vert = function (a, n, u, v, lay, win, ao, tint, col) {
    this.p.push(this.ox + this.cs * a[0] + this.sn * a[2], this.oy + a[1], this.oz - this.sn * a[0] + this.cs * a[2]);
    this.n.push(this.cs * n[0] + this.sn * n[2], n[1], -this.sn * n[0] + this.cs * n[2]);
    this.u.push(u, v); this.m.push(lay, win || 0, ao == null ? 1 : ao, tint || 0); this.c.push(col[0], col[1], col[2]); return this.p.length / 3 - 1;
  };
  const WHITE = [1, 1, 1];
  /** A flat quad a b c d (anticlockwise from outside). o: { l layer, c colour, w window id, t tint, uv [[u,v] x4], ns smooth normals, ao [x4], rep } */
  Bp.quad = function (a, b, c, d, o) {
    const n = o.n || norm(cross(sub(b, a), sub(d, a))), lay = o.l || 0, r = o.rep || REP[lay], col = o.c || WHITE; let uv = o.uv;
    if (!uv) { const U0 = len(sub(b, a)) / r[0], V0 = len(sub(d, a)) / r[1], u0 = o.u0 || 0, v0 = o.v0 || 0; uv = [[u0, v0], [u0 + U0, v0], [u0 + U0, v0 + V0], [u0, v0 + V0]]; }
    const ns = o.ns, ao = o.ao, k = this.vert(a, ns ? ns[0] : n, uv[0][0], uv[0][1], lay, o.w, ao ? ao[0] : 1, o.t, col);
    this.vert(b, ns ? ns[1] : n, uv[1][0], uv[1][1], lay, o.w, ao ? ao[1] : 1, o.t, col); this.vert(c, ns ? ns[2] : n, uv[2][0], uv[2][1], lay, o.w, ao ? ao[2] : 1, o.t, col); this.vert(d, ns ? ns[3] : n, uv[3][0], uv[3][1], lay, o.w, ao ? ao[3] : 1, o.t, col);
    this.ix.push(k, k + 1, k + 2, k, k + 2, k + 3);
  };
  Bp.tri = function (a, b, c, o) { const n = o.n || norm(cross(sub(b, a), sub(c, a))), lay = o.l || 0, r = o.rep || REP[lay], col = o.c || WHITE, uv = o.uv || [[a[0] / r[0], a[1] / r[1]], [b[0] / r[0], b[1] / r[1]], [c[0] / r[0], c[1] / r[1]]]; const k = this.vert(a, n, uv[0][0], uv[0][1], lay, o.w, 1, o.t, col); this.vert(b, n, uv[1][0], uv[1][1], lay, o.w, 1, o.t, col); this.vert(c, n, uv[2][0], uv[2][1], lay, o.w, 1, o.t, col); this.ix.push(k, k + 1, k + 2); };
  /** An axis-aligned box standing on y (centre x, z). o.skip: faces to leave out ("b" bottom, "t" top, "n" "s" "e" "w"). */
  Bp.box = function (x, y, z, w, h, d, o) {
    if (o.max != null && this.lod > o.max) return; const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y + h, s = o.skip || "b";
    const q = (a, b, c, e) => this.quad(a, b, c, e, o);
    if (s.indexOf("s") < 0) q([x0, y, z1], [x1, y, z1], [x1, y1, z1], [x0, y1, z1]);
    if (s.indexOf("n") < 0) q([x1, y, z0], [x0, y, z0], [x0, y1, z0], [x1, y1, z0]);
    if (s.indexOf("e") < 0) q([x1, y, z1], [x1, y, z0], [x1, y1, z0], [x1, y1, z1]);
    if (s.indexOf("w") < 0) q([x0, y, z0], [x0, y, z1], [x0, y1, z1], [x0, y1, z0]);
    if (s.indexOf("t") < 0) q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]);
    if (s.indexOf("b") < 0) q([x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]);
  };
  /** A square beam between two points, w wide and h high (o.max: the last level of detail that has it). */
  Bp.beam = function (a, b, w, h, o) {
    if (o.max != null && this.lod > o.max) return; const d = norm(sub(b, a)), upv = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], s = norm(cross(d, upv)), t = cross(s, d), oo = Object.assign({ l: L.beam }, o), P = (e, i, j) => [e[0] + s[0] * i * w / 2 + t[0] * j * h / 2, e[1] + s[1] * i * w / 2 + t[1] * j * h / 2, e[2] + s[2] * i * w / 2 + t[2] * j * h / 2];
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; for (let k = 0; k < 4; k++) { const i = c[k], j = c[(k + 1) % 4]; this.quad(P(a, i[0], i[1]), P(b, i[0], i[1]), P(b, j[0], j[1]), P(a, j[0], j[1]), oo); }
    if (!o.open) { this.quad(P(a, -1, -1), P(a, -1, 1), P(a, 1, 1), P(a, 1, -1), oo); this.quad(P(b, 1, -1), P(b, 1, 1), P(b, -1, 1), P(b, -1, -1), oo); }
  };
  /** A round or many-sided drum: rings [[radius, y], …] from the bottom up. */
  Bp.lathe = function (x, z, rings, seg, o) {
    if (o.max != null && this.lod > o.max) return; const sc = this.lod === 0 ? 1 : this.lod === 1 ? 0.6 : 0.45; seg = o.exact ? seg : Math.max(o.min || 5, Math.round(seg * sc)); const r = o.rep || REP[o.l || 0]; let v = 0;
    for (let j = 0; j < rings.length - 1; j++) { const [r0, y0] = rings[j], [r1, y1] = rings[j + 1], sl = Math.hypot(r1 - r0, y1 - y0) || 1e-3, ny = (r0 - r1) / sl, nr = (y1 - y0) / sl, v1 = v + sl / r[1], per = Math.max(1, Math.round((TAU * Math.max(r0, r1)) / r[0]));
      for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU + (o.rot || 0), b = ((k + 1) / seg) * TAU + (o.rot || 0), sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b); const m = (a + b) / 2, na = o.flat ? [Math.sin(m) * nr, ny, Math.cos(m) * nr] : [sa * nr, ny, ca * nr], nb = o.flat ? na : [sb * nr, ny, cb * nr];
        this.quad([x + sa * r0, y0, z + ca * r0], [x + sb * r0, y0, z + cb * r0], [x + sb * r1, y1, z + cb * r1], [x + sa * r1, y1, z + ca * r1], Object.assign({}, o, { ns: [na, nb, nb, na], uv: [[(k / seg) * per, v], [((k + 1) / seg) * per, v], [((k + 1) / seg) * per, v1], [(k / seg) * per, v1]] })); }
      v = v1; }
    if (o.cap !== false) { const [r1, y1] = rings[rings.length - 1]; if (r1 > 0.01) for (let k = 0; k < seg; k++) { const a = (k / seg) * TAU + (o.rot || 0), b = ((k + 1) / seg) * TAU + (o.rot || 0); this.tri([x, y1, z], [x + Math.sin(a) * r1, y1, z + Math.cos(a) * r1], [x + Math.sin(b) * r1, y1, z + Math.cos(b) * r1], Object.assign({}, o, { n: [0, 1, 0], uv: [[x / r[0], z / r[1]], [(x + Math.sin(a) * r1) / r[0], (z + Math.cos(a) * r1) / r[1]], [(x + Math.sin(b) * r1) / r[0], (z + Math.cos(b) * r1) / r[1]]] })); } }
  };
  /** A lumpy ellipsoid: clipped shrubs, garden rocks. */
  Bp.lump = function (x, y, z, rx, ry, rz, o) {
    if (o.max != null && this.lod > o.max) return; const A = this.lod === 0 ? 9 : this.lod === 1 ? 6 : 4, E = this.lod === 0 ? 5 : this.lod === 1 ? 3 : 2, R = K.rng(((x * 71 + z * 37 + rx * 13) * 100) | 0), jt = []; for (let j = 0; j <= E; j++) { const row = []; for (let i = 0; i < A; i++) row.push(1 + (R() - 0.5) * (o.rough || 0.25)); jt.push(row); }
    const P = (i, j) => { const e = (j / E) * Math.PI * 0.5 - (o.sink ? 0.35 : 0) * (1 - j / E), a = (i / A) * TAU, k = j === E ? 1 : jt[j][i % A], c = Math.cos(e); return [x + Math.sin(a) * c * rx * k, y + Math.sin(e) * ry * k, z + Math.cos(a) * c * rz * k]; }, Nn = (q) => norm([(q[0] - x) / (rx * rx), (q[1] - y) / (ry * ry) + 0.1, (q[2] - z) / (rz * rz)]), r = REP[o.l || 0];
    for (let j = 0; j < E; j++) for (let i = 0; i < A; i++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), w = (TAU * rx) / r[0], hh = (ry * 1.6) / r[1]; this.quad(a, b, c, d, Object.assign({}, o, { ns: [Nn(a), Nn(b), Nn(c), Nn(d)], uv: [[(i / A) * w, (j / E) * hh], [((i + 1) / A) * w, (j / E) * hh], [((i + 1) / A) * w, ((j + 1) / E) * hh], [(i / A) * w, ((j + 1) / E) * hh]] })); }
  };

  const DARK = (K.DARK = [0.4, 0.31, 0.23]), MID = (K.MID = [0.56, 0.43, 0.3]);
  /** One window or door panel set into a wall: reveal, frame, sill and a paper, lattice or open infill.
   *  Local frame: x along the wall from its left end seen from outside, z outwards. */
  Bp.opening = function (t, y, w, h, type, tc, dep) {
    const x0 = t - w / 2, x1 = t + w / 2, y1 = y + h, D = dep || 0.16, id = (this.win = (this.win % 250) + 1), lod = this.lod, fr = { l: L.beam, c: tc };
    const rev = { l: L.beam, c: [tc[0] * 0.75, tc[1] * 0.75, tc[2] * 0.75] };
    if (lod < 2) { this.quad([x0, y, 0], [x0, y, -D], [x0, y1, -D], [x0, y1, 0], rev); this.quad([x1, y, -D], [x1, y, 0], [x1, y1, 0], [x1, y1, -D], rev); this.quad([x0, y, 0], [x1, y, 0], [x1, y, -D], [x0, y, -D], rev); this.quad([x0, y1, -D], [x1, y1, -D], [x1, y1, 0], [x0, y1, 0], rev); }
    const z = lod < 2 ? -D : 0.02;
    if (type === "open" || type === "shop") { // a real room behind: floor, back wall with shelves, warm light
      const dd = this.lod < 2 ? 2.4 : 0.6, wl = { l: L.planks, c: [0.62, 0.48, 0.34], w: 255 };
      this.quad([x0, y, -dd], [x1, y, -dd], [x1, y1, -dd], [x0, y1, -dd], { l: type === "shop" ? L.goods : L.shoji, c: [1, 0.95, 0.85], w: 255 });
      this.quad([x0, y, -D], [x0, y, -dd], [x0, y1, -dd], [x0, y1, -D], wl); this.quad([x1, y, -dd], [x1, y, -D], [x1, y1, -D], [x1, y1, -dd], wl); this.quad([x0, y, -D], [x1, y, -D], [x1, y, -dd], [x0, y, -dd], { l: L.tatami, c: [0.8, 0.72, 0.55], w: 0 }); if (lod < 2) this.quad([x0, y1, -dd], [x1, y1, -dd], [x1, y1, -D], [x0, y1, -D], wl);
    } else if (type === "koshi") {
      const n = Math.max(1, Math.round(w / 1.9)); this.quad([x0, y, z], [x1, y, z], [x1, y1, z], [x0, y1, z], { l: L.koshi, c: WHITE, w: id, uv: [[0, 0], [n, 0], [n, 1], [0, 1]] });
      if (lod === 0) { const m = Math.max(3, Math.round(w / 0.24)); for (let i = 1; i < m; i++) this.box(x0 + (i / m) * w, y, -0.05, 0.07, h, 0.06, { l: L.beam, c: tc, skip: "btn" }); }
    } else if (type === "door") { // sliding plank door, one leaf ajar
      const m = Math.max(1, Math.round(w / 0.95)); for (let i = 0; i < m; i++) { const a = x0 + (i / m) * w, b = x0 + ((i + 1) / m) * w, zz = z + (i % 2) * 0.05; this.quad([a, y, zz], [b, y, zz], [b, y1, zz], [a, y1, zz], { l: i % 2 ? L.shoji : L.planks, c: i % 2 ? WHITE : [0.5, 0.37, 0.26], w: i % 2 ? id : 0, uv: i % 2 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : null }); }
    } else { const m = Math.max(1, Math.round(w / 0.95)); // sliding paper screens on two tracks
      for (let i = 0; i < m; i++) { const a = x0 + (i / m) * w, b = x0 + ((i + 1) / m) * w, zz = z + (lod === 0 ? (i % 2) * 0.05 : 0); this.quad([a, y, zz], [b, y, zz], [b, y1, zz], [a, y1, zz], { l: L.shoji, c: WHITE, w: id, uv: [[0, h < 1.3 ? 0.22 : 0], [1, h < 1.3 ? 0.22 : 0], [1, 1], [0, 1]] }); } }
    if (lod === 0) { const f = 0.1, e = 0.07; this.box(x0 - f / 2, y - f, e / 2, f, h + f * 2, e, fr); this.box(x1 + f / 2, y - f, e / 2, f, h + f * 2, e, fr); this.box(t, y1, e / 2, w, f, e, Object.assign({ skip: "n" }, fr)); if (y > 0.3 || type === "koshi") this.box(t, y - f, e / 2 + 0.03, w + 0.3, f, e + 0.08, Object.assign({ skip: "n" }, fr)); }
    else if (lod === 1) { this.box(t, y1, 0.03, w + 0.2, 0.1, 0.07, Object.assign({ skip: "nb" }, fr)); }
  };
  /** A framed wall from (x0,z0) to (x1,z1), outside on the left of travel (front wall: left to right).
   *  ops: [centre, width, sill, height, type]. o: { l, c wall, tc timber, bay post spacing, dado, plinth } */
  Bp.wall = function (x0, z0, x1, z1, y, h, ops, o) {
    const W = Math.hypot(x1 - x0, z1 - z0), ry = Math.atan2(-(z1 - z0), x1 - x0); this.push(x0, y, z0, ry);
    const lay = o.l == null ? L.plaster : o.l, wo = { l: lay, c: o.c || [0.9, 0.87, 0.8], t: o.t || 0 }, tc = o.tc || DARK, lod = this.lod;
    if (lod === 2) { const big = (ops || []).find((q) => q[4] === "open" || q[4] === "shop"); const bays = Math.max(1, Math.round(W / 2.7)), fl = Math.max(1, Math.round(h / 2.7)); if (ops && ops.length) this.quad([0, 0, 0], [W, 0, 0], [W, h, 0], [0, h, 0], { l: L.facade, c: lay === L.plaster ? wo.c : [wo.c[0] * 0.85, wo.c[1] * 0.85, wo.c[2] * 0.85], w: (this.win = (this.win % 250) + 1), uv: [[0, 0], [bays / 2, 0], [bays / 2, fl], [0, fl]] }); else this.quad([0, 0, 0], [W, 0, 0], [W, h, 0], [0, h, 0], wo); if (big) this.quad([big[0] - big[1] / 2, big[2], 0.05], [big[0] + big[1] / 2, big[2], 0.05], [big[0] + big[1] / 2, big[2] + big[3], 0.05], [big[0] - big[1] / 2, big[2] + big[3], 0.05], { l: L.goods, w: 255, c: WHITE }); this.pop(); return; }
    const S = (ops || []).slice().sort((a, b) => a[0] - b[0]); let t = 0;
    const piece = (a, b, c, d) => { if (b - a > 0.01 && d - c > 0.01) this.quad([a, c, 0], [b, c, 0], [b, d, 0], [a, d, 0], Object.assign({ u0: a / REP[lay][0], v0: c / REP[lay][1] }, wo)); };
    for (const q of S) { const a = q[0] - q[1] / 2, b = q[0] + q[1] / 2; piece(t, a, 0, h); piece(a, b, 0, q[2]); piece(a, b, q[2] + q[3], h); this.opening(q[0], q[2], q[1], q[3], q[4] || "shoji", tc); t = b; }
    piece(t, W, 0, h);
    // the timber frame, clear of the openings: corner and bay posts, head and foot beams, a rail at door height
    const post = { l: L.beam, c: tc, rep: [1.2, 2.4], skip: "nbt" }, hits = (x) => S.some((q) => Math.abs(q[0] - x) < q[1] / 2 + 0.12), pw = 0.17, pd = lod === 0 ? 0.07 : 0.05, n = Math.max(1, Math.round(W / (o.bay || 1.9)));
    for (let i = 0; i <= n; i++) { const x = K.clamp((i / n) * W, pw / 2, W - pw / 2); if (i && i < n && (hits(x) || lod === 1)) continue; this.box(x, 0, pd / 2, pw, h, pd, post); }
    const rail = (yy, hh, all) => { let a = 0; const cut = all ? [] : S.filter((q) => q[2] < yy + hh && q[2] + q[3] > yy); for (const q of cut) { if (q[0] - q[1] / 2 - a > 0.05) this.box((a + q[0] - q[1] / 2) / 2, yy, pd / 2, q[0] - q[1] / 2 - a, hh, pd * 1.1, Object.assign({}, post, { skip: "neww", rep: [2.4, 1.2] })); a = q[0] + q[1] / 2; } if (W - a > 0.05) this.box((a + W) / 2, yy, pd / 2, W - a, hh, pd * 1.1, Object.assign({}, post, { skip: "new", rep: [2.4, 1.2] })); };
    rail(h - 0.2, 0.2, true); if (lod === 0) { rail(0, 0.16); if (h > 2.4 && o.rail !== false) rail(2.02, 0.11); }
    if (o.dado) { let a = 0; const dd = { l: L.planks, c: o.dado, rep: REP[1] }, put = (p, q) => { if (q - p > 0.1) this.quad([p, 0, 0.035], [q, 0, 0.035], [q, o.dadoH || 0.9, 0.035], [p, o.dadoH || 0.9, 0.035], dd); }; for (const q of S) if (q[2] < (o.dadoH || 0.9)) { put(a, q[0] - q[1] / 2 - 0.1); a = q[0] + q[1] / 2 + 0.1; } put(a, W); }
    this.pop();
  };
  /** Four walls round a rectangle: ops = { s, e, n, w } opening lists (front is s, facing +z). */
  Bp.room = function (x, z, w, d, y, h, ops, o) { const a = x - w / 2, b = x + w / 2, c = z - d / 2, e = z + d / 2; ops = ops || {}; this.wall(a, e, b, e, y, h, ops.s, o); this.wall(b, e, b, c, y, h, ops.e, o); this.wall(b, c, a, c, y, h, ops.n, o); this.wall(a, c, a, e, y, h, ops.w, o); };

  /** A curved roof over a rectangle. a, b: half length (along the ridge, x) and half depth including the eaves; h rise.
   *  type: "gable", "hip" (ridge half length r), "irimoya" (hipped skirt up to t0, gable above, half length r).
   *  curve 0..1 sag of the slopes, lift upturned corners, sag ridge dip (raised ends).
   *  Returns { y(x,z), ridge: [[x,y,z],[x,y,z]] } in the local frame. */
  Bp.roof = function (o) {
    const lod = this.lod, { a, b, h } = o, x0 = o.x || 0, y0 = o.y || 0, z0 = o.z || 0, type = o.type || "irimoya", cv = o.curve == null ? 0.42 : o.curve, lift = o.lift == null ? 0.35 : o.lift, sag = o.sag || 0, t0 = type === "irimoya" ? o.t0 || 0.45 : 1, r = type === "gable" ? a : o.r == null ? Math.max(0.2, a - b) : o.r;
    const lay = o.l == null ? L.kawara : o.l, col = o.c || [0.4, 0.42, 0.45], rc = o.rc || [col[0] * 0.78, col[1] * 0.78, col[2] * 0.78], tc = o.tc || DARK, th = o.th || 0.2, tint = o.t == null ? 1 : o.t, rp = REP[lay];
    if (o.ry) this.push(x0, y0, z0, o.ry); else this.push(x0, y0, z0, 0);
    const pf = (s) => s * (1 - cv) + cv * s * s, X = (s) => (type === "gable" ? a : type === "hip" ? a - (a - r) * s : s < t0 ? a - ((a - r) * s) / t0 : r);
    const Y = (e, s) => h * pf(s) + lift * Math.pow(Math.abs(e), 3.2) * Math.pow(Math.max(0, 1 - s), 1.5) + sag * e * e * (0.35 + 0.65 * s);
    const F = (e, s, g) => [e * X(s), Y(e, s), g * b * (1 - s)], EN = (e, s, g) => [g * X(s), Y(1, s) - (lift * (1 - Math.pow(Math.abs(e), 3.2)) * Math.pow(Math.max(0, 1 - s), 1.5)), e * b * (1 - s)];
    const NE = lod === 0 ? 10 : lod === 1 ? 6 : lift > 0.2 ? 4 : 2, NS = lod === 0 ? 7 : lod === 1 ? 4 : 2, slope = Math.hypot(b, h) / rp[1];
    const ro = { l: lay, c: col, t: tint }, un = { l: L.planks, c: [tc[0] * 1.05, tc[1] * 1.05, tc[2] * 1.05] };
    const nrm = (f, e, s, g) => { const d = 0.02, p = f(e, s, g), pe = f(Math.min(1, e + d), s, g), pe0 = f(Math.max(-1, e - d), s, g), ps = f(e, Math.min(1, s + d), g), ps0 = f(e, Math.max(0, s - d), g); let n = norm(cross(sub(pe, pe0), sub(ps, ps0))); if (n[1] < 0) n = [-n[0], -n[1], -n[2]]; return p && n; };
    const es = (i) => { const q = (i / NE) * 2 - 1; return Math.sign(q) * Math.pow(Math.abs(q), 0.75); }; // finer toward the corners, where the eaves turn up
    const patch = (f, g, s1, ends) => { const ns = Math.max(1, Math.round(NS * (ends ? s1 : 1))), ss = (j) => (j / ns) * s1, ref = (q) => (ends ? q[2] : q[0]) / rp[0];
      for (let j = 0; j < ns; j++) for (let i = 0; i < NE; i++) { const sA = ss(j), sB = ss(j + 1), eA = es(i), eB = es(i + 1); let q = [f(eA, sA, g), f(eB, sA, g), f(eB, sB, g), f(eA, sB, g)], nn = [nrm(f, eA, sA, g), nrm(f, eB, sA, g), nrm(f, eB, sB, g), nrm(f, eA, sB, g)], uv = [[ref(q[0]), sA * slope], [ref(q[1]), sA * slope], [ref(q[2]), sB * slope], [ref(q[3]), sB * slope]];
        const flip = ends ? g > 0 : g < 0; if (flip) { q = [q[1], q[0], q[3], q[2]]; nn = [nn[1], nn[0], nn[3], nn[2]]; uv = [uv[1], uv[0], uv[3], uv[2]]; }
        this.quad(q[0], q[1], q[2], q[3], Object.assign({ ns: nn, uv }, ro));
        if (lod < 2 && (sA < 0.55 || (type !== "hip" && !ends && (i < 2 || i > NE - 3)))) { const dn = (p) => [p[0], p[1] - th, p[2]]; this.quad(dn(q[1]), dn(q[0]), dn(q[3]), dn(q[2]), un); } // the boarded underside
        if (j === 0) { const dn = (p) => [p[0], p[1] - th, p[2]]; this.quad(dn(q[0]), dn(q[1]), q[1], q[0], { l: L.beam, c: lod === 0 ? tc : [(tc[0] + rc[0]) / 2, (tc[1] + rc[1]) / 2, (tc[2] + rc[2]) / 2] }); } } };
    for (const g of [1, -1]) { patch(F, g, 1, false); if (type !== "gable") patch(EN, g, type === "hip" ? 1 : t0, true); }
    // gable triangles, with a lattice vent, and barge boards along the verges
    if (type !== "hip") for (const g of [1, -1]) { const s0 = type === "gable" ? (o.wallS || 0.2) : t0, ins = type === "gable" ? (o.verge || 0.7) : Math.min(0.5, r * 0.2), xx = g * (r - ins), m = lod === 0 ? 5 : lod === 1 ? 3 : 1;
      for (let j = 0; j < m; j++) { const sA = s0 + ((1 - s0) * j) / m, sB = s0 + ((1 - s0) * (j + 1)) / m, ya = h * pf(sA) - 0.02, yb = h * pf(sB) - 0.02, za = b * (1 - sA) - 0.02, zb = b * (1 - sB) - 0.02, q = [[xx, ya, za], [xx, ya, -za], [xx, yb, -zb], [xx, yb, zb]]; const gr = REP[o.gl == null ? L.plaster : o.gl], gu = (p) => [p[2] / gr[0], p[1] / gr[1]], qq = g > 0 ? q : [q[1], q[0], q[3], q[2]]; this.quad(qq[0], qq[1], qq[2], qq[3], { l: o.gl == null ? L.plaster : o.gl, c: o.gc || [0.88, 0.85, 0.78], uv: qq.map(gu) }); }
      if (lod < 2) { const gy = h * pf(s0), vw = b * (1 - s0) * 0.55, vh = (h - gy) * 0.42, zz = xx + g * 0.04; if (vh > 0.3) { const y1 = gy + 0.12, q = [[zz, y1, vw / 2], [zz, y1, -vw / 2], [zz, y1 + vh, -vw / 2 * 0.7], [zz, y1 + vh, vw / 2 * 0.7]]; const oo = { l: L.koshi, w: 0, uv: [[0, 0], [1, 0], [1, 1], [0, 1]] }; if (g > 0) this.quad(...q, oo); else this.quad(q[1], q[0], q[3], q[2], oo); } }
      const vg = lod === 0 ? NS : lod === 1 ? 3 : 1; for (const k of [1, -1]) for (let j = 0; j < vg; j++) { const sA = type === "gable" ? j / vg : t0 + ((1 - t0) * j) / vg, sB = type === "gable" ? (j + 1) / vg : t0 + ((1 - t0) * (j + 1)) / vg, A = F(g, sA, k), B2 = F(g, sB, k), hh = 0.34, dn = (p, q) => [p[0], p[1] - q, p[2]]; const q = [dn(A, hh), dn(B2, hh), B2, A]; if (g * k > 0) this.quad(q[0], q[1], q[2], q[3], { l: L.beam, c: o.bc || tc }); else this.quad(q[1], q[0], q[3], q[2], { l: L.beam, c: o.bc || tc }); if (lod === 0) { const inn = (p) => [p[0] - g * 0.12, p[1], p[2]]; const w = [inn(q[0]), inn(q[1]), q[1], q[0]]; if (g * k > 0) this.quad(w[0], w[1], w[2], w[3], { l: L.beam, c: tc }); else this.quad(w[1], w[0], w[3], w[2], { l: L.beam, c: tc }); } } }
    // cover-tile ribs with round ends at the eaves (near only)
    if (lod === 0 && o.ribs !== false && lay === L.kawara) { const step = o.rib || 0.42, rw = 0.1, rh = 0.075, rib = (P0) => { for (let j = 0; j < P0.length - 1; j++) { const A = P0[j], B2 = P0[j + 1], [pa, na, sa] = A, [pb, nb, sb] = B2; const L0 = (p, s, k) => [p[0] + s[0] * rw * k, p[1] + s[1] * rw * k + 0.005, p[2] + s[2] * rw * k], T0 = (p, n) => [p[0] + n[0] * rh, p[1] + n[1] * rh, p[2] + n[2] * rh]; const q1 = [L0(pa, sa, 1), T0(pa, na), T0(pb, nb), L0(pb, sb, 1)], q2 = [T0(pa, na), L0(pa, sa, -1), L0(pb, sb, -1), T0(pb, nb)], ribO = { l: L.beam, c: [col[0] * 1.02, col[1] * 1.02, col[2] * 1.02], t: tint, rep: [3, 1] }; const fw = cross(sub(q1[1], q1[0]), sub(q1[3], q1[0])), up = fw[0] * (na[0] + sa[0]) + fw[1] * (na[1] + sa[1]) + fw[2] * (na[2] + sa[2]) > 0; if (up) { this.quad(...q1, ribO); this.quad(...q2, ribO); } else { this.quad(q1[1], q1[0], q1[3], q1[2], ribO); this.quad(q2[1], q2[0], q2[3], q2[2], ribO); } } };
      for (const g of [1, -1]) { const n = Math.floor((a * 2 - 0.3) / step); for (let i = 0; i <= n; i++) { const x = -a + 0.15 + i * ((a * 2 - 0.3) / n), P0 = []; let sm1 = 1; if (Math.abs(x) > X(1)) { sm1 = type === "hip" ? (a - Math.abs(x)) / (a - r) : ((a - Math.abs(x)) / (a - r)) * t0; if (type === "irimoya" && Math.abs(x) <= r) sm1 = 1; } if (sm1 < 0.08) continue; const m = Math.max(1, Math.round(5 * sm1)); for (let j = 0; j <= m; j++) { const s = (j / m) * sm1, e = K.clamp(x / Math.max(1e-4, X(s)), -1, 1); P0.push([F(e, s, g), nrm(F, e, s, g), [1, 0, 0]]); } rib(P0); }
        if (type !== "gable") { const n2 = Math.floor((b * 2 - 0.3) / step); for (let i = 0; i <= n2; i++) { const z = -b + 0.15 + i * ((b * 2 - 0.3) / n2), sm1 = Math.min(type === "hip" ? 1 : t0, 1 - Math.abs(z) / b), P0 = []; if (sm1 < 0.08) continue; const m = Math.max(1, Math.round(5 * sm1)); for (let j = 0; j <= m; j++) { const s = (j / m) * sm1, e = K.clamp(z / (b * Math.max(1e-4, 1 - s)), -1, 1); P0.push([EN(e, s, g), nrm(EN, e, s, g), [0, 0, 1]]); } rib(P0); } } } }
    // rafters under the eaves (near only)
    if (lod === 0 && o.rafters !== false) { const st = o.raft || 0.62, ro2 = { l: L.beam, c: tc, open: true }; for (const g of [1, -1]) { const n = Math.floor((a * 2 - 0.4) / st); for (let i = 0; i <= n; i++) { const x = -a + 0.2 + i * ((a * 2 - 0.4) / n), s1 = Math.min(o.eave || 0.3, type === "gable" ? 1 : ((a - Math.abs(x)) / Math.max(0.01, a - r)) * t0 + 0.02), A = F(K.clamp(x / X(0.02), -1, 1), 0.02, g), B2 = F(K.clamp(x / X(s1), -1, 1), s1, g); if (s1 > 0.05) this.beam([A[0], A[1] - th - 0.05, A[2]], [B2[0], B2[1] - th - 0.05, B2[2]], 0.09, 0.12, ro2); }
        if (type !== "gable") { const n2 = Math.floor((b * 2 - 0.4) / st); for (let i = 0; i <= n2; i++) { const z = -b + 0.2 + i * ((b * 2 - 0.4) / n2), s1 = Math.min(o.eave || 0.3, 1 - Math.abs(z) / b); if (s1 < 0.05) continue; const A = EN(K.clamp(z / (b * 0.98), -1, 1), 0.02, g), B2 = EN(K.clamp(z / (b * Math.max(1e-4, 1 - s1)), -1, 1), s1, g); this.beam([A[0], A[1] - th - 0.05, A[2]], [B2[0], B2[1] - th - 0.05, B2[2]], 0.09, 0.12, ro2); } } } }
    // ridge caps: stacked tiles along the ridge and hips, with raised ends
    const cap = (pts, w, hh, end) => { const co = { l: L.beam, c: rc, t: tint, rep: [1.4, 0.5] }; for (let i = 0; i < pts.length - 1; i++) { const p = pts[i], q = pts[i + 1], d = norm([q[0] - p[0], 0, q[2] - p[2]]), s = [-d[2], 0, d[0]], A = (e, k, y) => [e[0] + s[0] * w * 0.5 * k, e[1] + y, e[2] + s[2] * w * 0.5 * k]; this.quad(A(p, 1, -0.05), A(q, 1, -0.05), A(q, 0.8, hh), A(p, 0.8, hh), co); this.quad(A(q, -1, -0.05), A(p, -1, -0.05), A(p, -0.8, hh), A(q, -0.8, hh), co); this.quad(A(p, 0.8, hh), A(q, 0.8, hh), A(q, -0.8, hh), A(p, -0.8, hh), co); if (i === 0) this.quad(A(p, -1, -0.05), A(p, 1, -0.05), A(p, 0.8, hh), A(p, -0.8, hh), co); if (i === pts.length - 2) this.quad(A(q, 1, -0.05), A(q, -1, -0.05), A(q, -0.8, hh), A(q, 0.8, hh), co); }
      if (end && lod < 2) for (const e of end) this.box(e[0], e[1] - 0.05, e[2], w * 1.35, hh * 1.8, w * 1.35, co); };
    const nr = lod === 0 ? 8 : lod === 1 ? 4 : sag ? 2 : 1, R0 = X(1), rid = []; for (let i = 0; i <= nr; i++) { const e = (i / nr) * 2 - 1; rid.push([e * R0, Y(e, 1), 0]); }
    const rw = o.rw || 0.34, rh = o.rh || 0.34; if (R0 > 0.25) cap(rid, rw, rh, o.onig === false && o.ends === false ? null : [[-R0, Y(1, 1), 0], [R0, Y(1, 1), 0]]);
    if (type !== "gable" && lod < 2) { const m = lod === 0 ? 5 : 2, s1 = type === "hip" ? 1 : t0; for (const g of [1, -1]) for (const k of [1, -1]) { const pts = []; for (let j = 0; j <= m; j++) pts.push(F(g, (j / m) * s1, k)); cap(pts, rw * 0.72, rh * 0.62, [pts[0]]); if (type === "irimoya") { const p2 = []; for (let j = 0; j <= m; j++) p2.push(F(g * 0.985, t0 + ((1 - t0) * j) / m, k)); cap(p2, rw * 0.6, rh * 0.5); } } }
    if (o.onig !== false && lod < 2 && R0 > 0.25) for (const g of [1, -1]) { const p = [g * R0, Y(1, 1), 0]; this.tri([p[0] + g * 0.2, p[1] + rh * 0.6, -0.28], [p[0] + g * 0.05, p[1] + rh + 0.62, 0], [p[0] + g * 0.2, p[1] + rh * 0.6, 0.28], { l: L.beam, c: rc, t: tint }); this.tri([p[0] + g * 0.2, p[1] + rh * 0.6, 0.28], [p[0] + g * 0.05, p[1] + rh + 0.62, 0], [p[0] + g * 0.2, p[1] + rh * 0.6, -0.28], { l: L.beam, c: rc, t: tint }); }
    const w0 = this.tp([-R0 * 0.82, Y(0.82, 1) + rh, 0]), w1 = this.tp([R0 * 0.82, Y(0.82, 1) + rh, 0]); this.pop();
    const res = { ridge: [w0, w1], h, half: R0 }; if (o.walk !== false) this.nodes.push(res.ridge); return res;
  };
  /** A many-sided tent roof (4, 6, 8 sides, or round): pagodas, pavilions, watchtowers. */
  Bp.tent = function (o) {
    const lod = this.lod, { r, h } = o, n = o.n || 4, x = o.x || 0, y = o.y || 0, z = o.z || 0, cv = o.curve == null ? 0.5 : o.curve, lift = o.lift == null ? 0.35 : o.lift, r1 = o.r1 || 0, lay = o.l == null ? L.kawara : o.l, col = o.c || [0.4, 0.42, 0.45], rc = o.rc || [col[0] * 0.78, col[1] * 0.78, col[2] * 0.78], tc = o.tc || DARK, rp = REP[lay], th = o.th || 0.2, tint = o.t == null ? 1 : o.t, rot = o.rot == null ? Math.PI / n : o.rot;
    const NE = n > 8 ? 1 : lod === 0 ? 6 : lod === 1 ? 4 : 2, NS = lod === 0 ? 6 : lod === 1 ? 3 : 2, pf = (s) => s * (1 - cv) + cv * s * s; this.push(x, y, z, 0);
    for (let k = 0; k < n; k++) { const a0 = rot + (k / n) * TAU, a1 = rot + ((k + 1) / n) * TAU, C = (a) => [Math.sin(a), Math.cos(a)], c0 = C(a0), c1 = C(a1), P = (e, s) => { const R = r + (r1 - r) * s, w = (e + 1) / 2; return [(c0[0] * (1 - w) + c1[0] * w) * R, h * pf(s) + (n > 8 ? 0 : lift * Math.pow(Math.abs(e), 3) * Math.pow(Math.max(0, 1 - s), 1.5)), (c0[1] * (1 - w) + c1[1] * w) * R]; }; const nm = (e, s) => { s = Math.min(s, 0.95); if (n > 8) { const am = a0 + (a1 - a0) * (e + 1) / 2, sl = (h * (1 - cv + 2 * cv * s)) / (r - r1), q = norm([Math.sin(am) * sl, 1, Math.cos(am) * sl]); return q; } const d = 0.03; return norm(cross(sub(P(Math.min(1, e + d), s), P(Math.max(-1, e - d), s)), sub(P(e, Math.min(1, s + d)), P(e, Math.max(0, s - d))))); };
      const side = len(sub(P(1, 0), P(-1, 0))), sl = Math.hypot(r - r1, h) / rp[1]; for (let j = 0; j < NS; j++) for (let i = 0; i < NE; i++) { const sA = j / NS, sB = (j + 1) / NS, eA = (i / NE) * 2 - 1, eB = ((i + 1) / NE) * 2 - 1, q = [P(eA, sA), P(eB, sA), P(eB, sB), P(eA, sB)], uu = (e, s) => (e * side * 0.5 * (1 - s) + side * (n > 8 ? k : 0)) / rp[0]; this.quad(...q, { l: lay, c: col, t: tint, ns: [nm(eA, sA), nm(eB, sA), nm(eB, sB), nm(eA, sB)], uv: [[uu(eA, sA), sA * sl], [uu(eB, sA), sA * sl], [uu(eB, sB), sB * sl], [uu(eA, sB), sB * sl]] });
        const dn = (p) => [p[0], p[1] - th, p[2]]; if (j === 0) this.quad(dn(q[0]), dn(q[1]), q[1], q[0], { l: L.beam, c: tc }); if (lod < 2 && sA < 0.6) this.quad(dn(q[1]), dn(q[0]), dn(q[3]), dn(q[2]), { l: L.planks, c: tc }); }
      if (n <= 8 && lod < 2) { const m = lod === 0 ? 5 : 2; for (let j = 0; j < m; j++) this.beam((() => { const p = P(-1, j / m); return [p[0], p[1] + 0.06, p[2]]; })(), (() => { const p = P(-1, (j + 1) / m); return [p[0], p[1] + 0.06, p[2]]; })(), 0.22, 0.24, { l: L.beam, c: rc, t: tint, open: j > 0 }); }
      if (lod === 0 && n <= 8 && o.rafters !== false) { const m = Math.floor(side / 0.7); for (let i = 1; i < m; i++) { const e = (i / m) * 2 - 1, A = P(e, 0.02), B2 = P(e, 0.34); this.beam([A[0], A[1] - th - 0.05, A[2]], [B2[0], B2[1] - th - 0.05, B2[2]], 0.09, 0.12, { l: L.beam, c: tc, open: true }); } } }
    if (o.finial && lod < 2) this.lathe(0, 0, [[0.28, h - 0.1], [0.32, h + 0.2], [0.12, h + 0.35], [0.22, h + 0.55], [0.05, h + 0.9], [0.05, h + o.finial]], 8, { l: L.beam, c: o.fc || [0.62, 0.48, 0.24] });
    this.pop(); if (o.walk !== false) { const q = this.tp([x + r * 0.12, y + h * 0.9, z]); this.nodes.push([q, q]); }
  };
  /** Handrail along points [[x,y,z],…]. */
  Bp.rail = function (pts, o) {
    o = o || {}; const c = o.c || DARK, H = o.h || 0.95, lod = this.lod; if (lod === 2) return;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], d = len(sub(b, a)), n = Math.max(1, Math.round(d / (lod === 0 ? 0.9 : 3))), P = (t, y) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + y, a[2] + (b[2] - a[2]) * t]; this.beam(P(0, H), P(1, H), 0.11, 0.09, { c }); if (lod === 0) { this.beam(P(0, H * 0.62), P(1, H * 0.62), 0.06, 0.06, { c, open: true }); this.beam(P(0, H * 0.22), P(1, H * 0.22), 0.06, 0.06, { c, open: true }); } else this.quad(P(0, H * 0.25), P(1, H * 0.25), P(1, H * 0.7), P(0, H * 0.7), { l: L.beam, c });
      for (let k = 0; k <= n; k++) { const p = P(k / n, 0); this.box(p[0], p[1], p[2], 0.1, H + (o.cap ? 0.18 : 0.05), 0.1, { l: L.beam, c }); } }
  };
  /** Straight flight of stairs climbing toward -z from (x, y0, z) by rise over run. */
  Bp.stairs = function (x, y0, z, w, run, rise, o) {
    o = o || {}; const n = this.lod === 0 ? Math.max(2, Math.round(rise / 0.2)) : this.lod === 1 ? Math.max(2, Math.round(rise / 0.5)) : 2, lay = o.l == null ? L.ashlar : o.l, c = o.c || [0.62, 0.62, 0.6];
    for (let i = 0; i < n; i++) { const a = z - (i / n) * run, b = z - ((i + 1) / n) * run, y = y0 + ((i + 1) / n) * rise, yb = o.open ? y - 0.1 : y0; this.box(x, yb, (a + b) / 2 - (o.open ? 0 : (run - ((i + 1) / n) * run) / 2), w, y - yb, o.open ? run / n + 0.05 : Math.abs(b - (z - run)) + run / n, { l: lay, c, skip: o.open ? "" : "bn" }); }
    if (o.open) for (const k of [-1, 1]) this.beam([x + (k * w) / 2, y0, z], [x + (k * w) / 2, y0 + rise, z - run], 0.08, 0.26, { c }); if (o.rail) for (const k of [-1, 1]) this.rail([[x + (k * w) / 2, y0 + 0.1, z], [x + (k * w) / 2, y0 + rise + 0.05, z - run]], { c: o.rc || DARK });
  };
  /** Paper lantern hanging from (x, y, z). */
  Bp.lantern = function (x, y, z, s, c) { s = s || 1; if (this.lod === 2) return; this.lathe(x, z, [[0.08 * s, y - 0.62 * s], [0.2 * s, y - 0.5 * s], [0.24 * s, y - 0.3 * s], [0.2 * s, y - 0.1 * s], [0.08 * s, y]], 8, { l: L.shoji, c: c || [1, 0.42, 0.28], w: 255, min: 5, rep: [0.8, 9] }); if (this.lod === 0) { this.lathe(x, z, [[0.1 * s, y - 0.68 * s], [0.1 * s, y - 0.6 * s]], 6, { l: L.beam, c: DARK }); this.box(x, y, z, 0.03, 0.25, 0.03, { l: L.beam, c: DARK }); } };
  /** Stone garden lantern. */
  Bp.stoneLantern = function (x, y, z, s) { s = s || 1; if (this.lod === 2) return; const o = { l: L.fieldstone, c: [0.7, 0.71, 0.68], rep: [3, 3] }; this.lathe(x, z, [[0.34 * s, y], [0.3 * s, y + 0.18 * s], [0.13 * s, y + 0.24 * s], [0.13 * s, y + 0.95 * s], [0.32 * s, y + 1.1 * s]], 6, o); this.box(x, y + 1.1 * s, z, 0.36 * s, 0.34 * s, 0.36 * s, { l: L.shoji, c: [1, 0.8, 0.5], w: 255, uv: [[0.3, 0.3], [0.55, 0.3], [0.55, 0.5], [0.3, 0.5]] }); this.lathe(x, z, [[0.5 * s, y + 1.44 * s], [0.44 * s, y + 1.54 * s], [0.1 * s, y + 1.82 * s], [0.02, y + 2.02 * s]], 6, o); };
  /** Sign board: cell k of the sign sheet on a framed plank, facing +z of the current frame (two-sided with o.two). */
  Bp.sign = function (x, y, z, w, h, k, o) { o = o || {}; if (this.lod === 2 && !o.big) return; const u = (k % 4) / 4, v = 1 - (Math.floor(k / 4) + 1) / 4, uv = [[u, v], [u + 0.25, v], [u + 0.25, v + 0.25], [u, v + 0.25]], c = o.c || [0.95, 0.9, 0.8]; if (this.lod < 2) this.box(x, y, z, w + 0.1, h + 0.1, 0.08, { l: L.beam, c: o.fc || DARK, skip: "" }); const z1 = z + 0.05; this.quad([x - w / 2, y + 0.05, z1], [x + w / 2, y + 0.05, z1], [x + w / 2, y + h + 0.05, z1], [x - w / 2, y + h + 0.05, z1], { l: L.signs, c, uv, w: o.lit ? 255 : 0 }); if (o.two && this.lod < 2) this.quad([x + w / 2, y + 0.05, z - 0.05], [x - w / 2, y + 0.05, z - 0.05], [x - w / 2, y + h + 0.05, z - 0.05], [x + w / 2, y + h + 0.05, z - 0.05], { l: L.signs, c, uv }); };
  /** Split door curtain across width w hanging from y, facing +z. */
  Bp.noren = function (x, y, z, w, h, c, k) { if (this.lod === 2) return; const n = this.lod === 0 ? Math.max(2, Math.round(w / 0.7)) : 1; for (let i = 0; i < n; i++) { const a = x - w / 2 + (i / n) * w + 0.02, b = x - w / 2 + ((i + 1) / n) * w - 0.02, o = { l: L.cloth, c, t: 0.3, uv: [[0, 0], [0.5, 0], [0.5, 1], [0, 1]] }; this.quad([a, y - h, z], [b, y - h, z], [b, y, z], [a, y, z], o); this.quad([b, y - h, z - 0.01], [a, y - h, z - 0.01], [a, y, z - 0.01], [b, y, z - 0.01], o); if (k != null && this.lod === 0 && i % 2 === 0) { const u = (k % 4) / 4, v = 1 - (Math.floor(k / 4) + 1) / 4, s = Math.min(b - a, h) * 0.7, m = (a + b) / 2, yy = y - h * 0.5; this.quad([m - s / 2, yy - s / 2, z + 0.03], [m + s / 2, yy - s / 2, z + 0.03], [m + s / 2, yy + s / 2, z + 0.03], [m - s / 2, yy + s / 2, z + 0.03], { l: L.signs, c: [0.95, 0.92, 0.85], t: 0.3, uv: [[u, v], [u + 0.25, v], [u + 0.25, v + 0.25], [u, v + 0.25]] }); } } this.beam([x - w / 2 - 0.1, y, z], [x + w / 2 + 0.1, y, z], 0.05, 0.05, { max: 0 }); };
  /** Sloping cloth awning out from a wall at z, striped. */
  Bp.awning = function (x, y, z, w, d, drop, c1, c2) { const n = this.lod === 2 ? 1 : Math.max(2, Math.round(w / 0.6)); for (let i = 0; i < n; i++) { const a = x - w / 2 + (i / n) * w, b = x - w / 2 + ((i + 1) / n) * w, c = i % 2 && this.lod < 2 ? c2 : c1, o = { l: L.cloth, c }; this.quad([a, y - drop, z + d], [b, y - drop, z + d], [b, y, z], [a, y, z], o); this.quad([b, y - drop - 0.02, z + d], [a, y - drop - 0.02, z + d], [a, y - 0.02, z], [b, y - 0.02, z], o); if (this.lod < 2) this.quad([a, y - drop - 0.25, z + d], [b, y - drop - 0.25, z + d], [b, y - drop, z + d], [a, y - drop, z + d], { l: L.cloth, c, t: 0.3, uv: [[0, 0], [0.3, 0], [0.3, 0.2], [0, 0.2]] }); } if (this.lod < 2) for (const k of [-1, 1]) this.beam([x + (k * w) / 2, 0, z + d], [x + (k * w) / 2, y - drop, z + d], 0.09, 0.09, { c: DARK }); };
  /** Low fence: posts, two rails and pales (near), or a panel. */
  Bp.fence = function (pts, h, o) { o = o || {}; const c = o.c || MID; for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], d = Math.hypot(bx - ax, bz - az), P = (t, y) => [ax + (bx - ax) * t, y, az + (bz - az) * t]; if (this.lod > 0) { this.quad(P(0, 0), P(1, 0), P(1, h), P(0, h), { l: L.planks, c }); this.quad(P(1, 0), P(0, 0), P(0, h), P(1, h), { l: L.planks, c }); continue; } const n = Math.max(1, Math.round(d / 1.8)); for (let k = 0; k <= n; k++) { const p = P(k / n, 0); this.box(p[0], 0, p[2], 0.13, h + 0.12, 0.13, { l: L.beam, c }); } const m = Math.max(2, Math.round(d / 0.24)); for (let k = 0; k < m; k++) { const a = P((k + 0.12) / m, 0.08), b = P((k + 0.88) / m, 0.08), hh = h * (0.94 + (k % 3) * 0.03); this.quad(a, b, [b[0], hh, b[2]], [a[0], hh, a[2]], { l: L.planks, c, rep: [1.2, 3] }); this.quad(b, a, [a[0], hh, a[2]], [b[0], hh, b[2]], { l: L.planks, c, rep: [1.2, 3] }); } for (const y of [0.3, 0.8]) this.beam(P(0, h * y), P(1, h * y), 0.07, 0.09, { c, open: true }); } };
  /** Plastered garden wall with a tiled coping. */
  Bp.gwall = function (x0, z0, x1, z1, h, o) { o = o || {}; const W = Math.hypot(x1 - x0, z1 - z0); this.push((x0 + x1) / 2, o.y || 0, (z0 + z1) / 2, Math.atan2(-(z1 - z0), x1 - x0)); this.box(0, 0, 0, W, 0.4, 0.42, { l: L.fieldstone, c: [0.62, 0.61, 0.57] }); this.box(0, 0.4, 0, W, h - 0.4, 0.3, { l: L.plaster, c: o.c || [0.9, 0.87, 0.79] }); const rc = o.rc || [0.36, 0.38, 0.4], q = { l: L.kawara, c: rc, t: 1 }, w = 0.42; this.quad([-W / 2, h - 0.04, w], [W / 2, h - 0.04, w], [W / 2, h + 0.26, 0], [-W / 2, h + 0.26, 0], q); this.quad([W / 2, h - 0.04, -w], [-W / 2, h - 0.04, -w], [-W / 2, h + 0.26, 0], [W / 2, h + 0.26, 0], q); if (this.lod < 2) { this.quad([-W / 2, h - 0.04, -w], [W / 2, h - 0.04, -w], [W / 2, h - 0.04, w], [-W / 2, h - 0.04, w], { l: L.planks, c: DARK }); this.beam([-W / 2, h + 0.27, 0], [W / 2, h + 0.27, 0], 0.18, 0.14, { c: rc, t: 1 }); for (const k of [-1, 1]) { const s = [[k * W / 2, h - 0.04, w * k], [k * W / 2, h - 0.04, -w * k], [k * W / 2, h + 0.26, 0]]; this.tri(...s, { l: L.plaster }); } } this.pop(); };
  /** A thick low slab or terrace with a stone edge. */
  Bp.base = function (x, z, w, d, h, o) { o = o || {}; this.box(x, -(o.deep || 0.6), z, w, h + (o.deep || 0.6), d, { l: o.l == null ? L.ashlar : o.l, c: o.c || [0.66, 0.66, 0.63], skip: "bt" }); this.quad([x - w / 2, h, z + d / 2], [x + w / 2, h, z + d / 2], [x + w / 2, h, z - d / 2], [x - w / 2, h, z - d / 2], { l: o.tl == null ? L.paving : o.tl, c: o.tcol || o.c || [0.7, 0.69, 0.65] }); };
  /** Timber deck (veranda) with its bearers and short posts. */
  Bp.deck = function (x, z, w, d, y, o) { o = o || {}; const c = o.c || MID; this.box(x, y - 0.12, z, w, 0.12, d, { l: L.planks, c, skip: this.lod < 2 ? "" : "b", rep: [1.8, 3] }); if (this.lod < 2 && y > 0.25) { const nx = Math.max(1, Math.round(w / 2)), nz = Math.max(1, Math.round(d / 2)); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (i === 0 || i === nx || j === 0 || j === nz) this.box(x - w / 2 + 0.12 + (i / nx) * (w - 0.24), o.y0 || 0, z - d / 2 + 0.12 + (j / nz) * (d - 0.24), 0.16, y - 0.12 - (o.y0 || 0), 0.16, { l: L.beam, c: DARK }); } };
  /** Potted plant, barrel, crate, bench: small props of the near model. */
  Bp.pot = function (x, y, z, s, c) { this.lathe(x, z, [[0.16 * s, y], [0.24 * s, y + 0.3 * s], [0.2 * s, y + 0.34 * s]], 7, { l: L.plaster, c: c || [0.5, 0.34, 0.26], max: 0 }); this.lump(x, y + 0.3 * s, z, 0.32 * s, 0.42 * s, 0.32 * s, { l: L.leaves, c: [0.5, 0.62, 0.36], max: 0 }); };
  Bp.barrel = function (x, y, z, s) { this.lathe(x, z, [[0.26 * s, y], [0.33 * s, y + 0.35 * s], [0.27 * s, y + 0.72 * s]], 9, { l: L.planks, c: MID, max: 0, rep: [1.4, 2] }); };
  Bp.crate = function (x, y, z, s, c) { this.box(x, y, z, 0.6 * s, 0.5 * s, 0.6 * s, { l: L.planks, c: c || MID, max: 0, rep: [1.2, 1.2] }); };
  Bp.bench = function (x, z, w, ry) { if (this.lod > 0) return; this.push(x, 0, z, ry || 0); this.box(0, 0.38, 0, w, 0.08, 0.42, { l: L.planks, c: MID, skip: "" }); for (const k of [-1, 1]) this.box(k * (w / 2 - 0.15), 0, 0, 0.1, 0.38, 0.36, { l: L.beam, c: DARK }); this.pop(); };
  Bp.table = function (x, z, ry) { if (this.lod > 0) return; this.push(x, 0, z, ry || 0); this.box(0, 0.7, 0, 1.3, 0.08, 0.8, { l: L.planks, c: MID, skip: "" }); for (const i of [-1, 1]) for (const k of [-1, 1]) this.box(i * 0.55, 0, k * 0.3, 0.09, 0.7, 0.09, { l: L.beam, c: DARK }); for (const k of [-1, 1]) for (const i of [-0.35, 0.35]) this.lathe(i, k * 0.75, [[0.18, 0], [0.18, 0.42]], 7, { l: L.planks, c: MID }); this.lathe(0.2, 0.1, [[0.06, 0.78], [0.13, 0.9]], 7, { l: L.plaster, c: [0.75, 0.3, 0.22] }); this.pop(); };
  Bp.chimney = function (x, y, z, h) { this.box(x, y, z, 0.7, h, 0.7, { l: L.ashlar, c: [0.58, 0.56, 0.52], rep: [1.4, 1.2] }); if (this.lod < 2) { this.box(x, y + h, z, 0.95, 0.14, 0.95, { l: L.ashlar, c: [0.5, 0.49, 0.46], skip: "" }); this.box(x, y + h + 0.14, z, 0.5, 0.3, 0.5, { l: L.beam, c: [0.2, 0.18, 0.17] }); } this.smoke = this.tp([x, y + h + 0.5, z]); };

  /* ---- ambient occlusion baked from the shape itself ---- */
  /** March 14 rays per vertex through a voxel copy of the model; the ground plane counts as solid. */
  K.bakeAO = async function (b, res) {
    const P = b.p, N = b.n, I = b.ix, n = P.length / 3; if (!n) return; let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < P.length; i++) { const k = i % 3; if (P[i] < lo[k]) lo[k] = P[i]; if (P[i] > hi[k]) hi[k] = P[i]; } lo[1] = Math.max(lo[1], -0.3);
    const cs = Math.max(0.22, Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / (res || 72)), nx = Math.ceil((hi[0] - lo[0]) / cs) + 3, ny = Math.ceil((hi[1] - lo[1]) / cs) + 3, nz = Math.ceil((hi[2] - lo[2]) / cs) + 3, G = new Uint8Array(nx * ny * nz), ci = (x, k) => Math.floor((x - lo[k]) / cs) + 1;
    for (let t = 0; t < I.length; t += 3) { const a = I[t] * 3, q = I[t + 1] * 3, c = I[t + 2] * 3, e1 = Math.hypot(P[q] - P[a], P[q + 1] - P[a + 1], P[q + 2] - P[a + 2]), e2 = Math.hypot(P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]), m = Math.min(90, Math.max(1, Math.ceil(e1 / cs * 1.3))), k2 = Math.min(90, Math.max(1, Math.ceil(e2 / cs * 1.3))); if (t % 768 === 0) await K.breathe(); if (e1 * e2 < 0.02) continue;
      for (let i = 0; i <= m; i++) for (let j = 0; j <= k2; j++) { const u = i / m, v = j / k2; if (u + v > 1.001) break; const x = ci(P[a] + (P[q] - P[a]) * u + (P[c] - P[a]) * v, 0), y = ci(P[a + 1] + (P[q + 1] - P[a + 1]) * u + (P[c + 1] - P[a + 1]) * v, 1), z = ci(P[a + 2] + (P[q + 2] - P[a + 2]) * u + (P[c + 2] - P[a + 2]) * v, 2); if (x > 0 && y > 0 && z > 0 && x < nx && y < ny && z < nz) G[(y * nz + z) * nx + x] = 1; } }
    const D = []; for (let i = 0; i < 14; i++) { const y = 1 - (i + 0.5) / 7, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996; D.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
    for (let i = 0; i < n; i++) { if ((i & 255) === 255) await K.breathe(); const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], ax = N[i * 3], ay = N[i * 3 + 1], az = N[i * 3 + 2]; let s = 0, w = 0; for (const d of D) { const c = d[0] * ax + d[1] * ay + d[2] * az; if (c < 0.08) continue; w += c; let free = 1; for (let k = 1; k <= 7; k++) { const t = cs * (1.1 + k * k * 0.16 + k * 0.6), px = x + ax * cs * 0.9 + d[0] * t, py = y + ay * cs * 0.9 + d[1] * t, pz = z + az * cs * 0.9 + d[2] * t; if (py < 0) { free = 0.35 + 0.08 * k; break; } const gx = ci(px, 0), gy = ci(py, 1), gz = ci(pz, 2); if (gx < 0 || gy < 0 || gz < 0 || gx >= nx || gy >= ny || gz >= nz) break; if (G[(gy * nz + gz) * nx + gx]) { free = k / 11; break; } } s += c * free; }
      const ao = w > 0 ? s / w : 1; b.m[i * 4 + 2] *= 0.22 + 0.78 * Math.pow(ao, 0.85); }
  };
  /** Finish a Builder: scale from life size to the game and pack into a compact BufferGeometry. */
  K.geometry = function (b, scale) {
    const n = b.p.length / 3, s = scale || 1, g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), N = new Int8Array(n * 4), M = new Uint8Array(n * 4), C = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { P[i * 3 + k] = b.p[i * 3 + k] * s; N[i * 4 + k] = Math.round(K.clamp(b.n[i * 3 + k], -1, 1) * 127); C[i * 4 + k] = Math.round(K.clamp(b.c[i * 3 + k], 0, 1) * 255); } if (!N[i * 4] && !N[i * 4 + 1] && !N[i * 4 + 2]) N[i * 4 + 1] = 127; /* the tip of a gable has no side of its own: it faces up */ C[i * 4 + 3] = 255; M[i * 4] = b.m[i * 4]; M[i * 4 + 1] = b.m[i * 4 + 1]; M[i * 4 + 2] = Math.round(K.clamp(b.m[i * 4 + 2], 0, 1) * 255); M[i * 4 + 3] = Math.round(b.m[i * 4 + 3] * 255); }
    g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(N, 4, true)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.u, 2)); g.setAttribute("aM", new THREE.BufferAttribute(M, 4, true)); g.setAttribute("color", new THREE.BufferAttribute(C, 4, true));
    g.setIndex(n > 65535 ? new THREE.BufferAttribute(new Uint32Array(b.ix), 1) : new THREE.BufferAttribute(new Uint16Array(b.ix), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  };
})(window.RJ);

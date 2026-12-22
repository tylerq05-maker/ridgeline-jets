/* Ridgeline Jets — volumetric clouds.
 * A raymarched cloud layer rendered at reduced resolution inside the post pipeline:
 *   weather map (2D, tiling)  → where clouds are, how tall, where storms tower
 *   shape noise (3D Perlin-Worley) + detail noise (3D Worley) → billowing cumulus forms
 *   sun light march + dual-lobe phase + multiple-scattering approximation → silver linings, dark bases
 * Composited into the HDR scene with a depth-aware upsample, before transparent effects are drawn,
 * so flames and vapor in front of a cloud stay in front of it. Requires WebGL2; otherwise the
 * billboard clouds in world.js are used. The same weather map drives terrain cloud shadows and the
 * CPU-side density queries (in-cloud whiteout, buffet, sonic-boom humidity).
 * Marching is adaptive: coarse cheap probes through clear air, fine distance-scaled steps inside cloud, so
 * nearby cumulus stay crisp. Gameplay can also place single cumulus anywhere with addLocal() (see below). */
(function (RJ) {
  "use strict";
  const C = { ok: false, enabled: false };
  RJ.clouds = C;
  RJ.LATE = 3; // render layer for transparent effects drawn after the clouds

  const WMS = 32000;   // weather map tile size (m)
  const WN = 320;      // weather map resolution
  C.WMS = WMS;
  const SHAPE_TILE = 4600, DETAIL_TILE = 820;

  /* ---------------- tileable noise (CPU, generated once) ---------------- */
  function mulberry32(a) {
    return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const hash3 = (x, y, z, s) => { let h = (x * 374761393 + y * 668265263 + z * 2147483647 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  /** Periodic value-gradient noise in 3D, period P lattice cells. Returns ~[-1, 1]. */
  function perlin3(x, y, z, P, seed) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const u = fade(xf), v = fade(yf), w = fade(zf);
    const g = (ix, iy, iz, dx, dy, dz) => {
      const a = ((ix % P) + P) % P, b = ((iy % P) + P) % P, c = ((iz % P) + P) % P;
      const h1 = hash3(a, b, c, seed), h2 = hash3(a, b, c, seed + 7);
      const th = h1 * Math.PI * 2, ph = Math.acos(h2 * 2 - 1);
      return Math.sin(ph) * Math.cos(th) * dx + Math.sin(ph) * Math.sin(th) * dy + Math.cos(ph) * dz;
    };
    const L = (a, b, t) => a + (b - a) * t;
    const x0 = L(g(xi, yi, zi, xf, yf, zf), g(xi + 1, yi, zi, xf - 1, yf, zf), u);
    const x1 = L(g(xi, yi + 1, zi, xf, yf - 1, zf), g(xi + 1, yi + 1, zi, xf - 1, yf - 1, zf), u);
    const x2 = L(g(xi, yi, zi + 1, xf, yf, zf - 1), g(xi + 1, yi, zi + 1, xf - 1, yf, zf - 1), u);
    const x3 = L(g(xi, yi + 1, zi + 1, xf, yf - 1, zf - 1), g(xi + 1, yi + 1, zi + 1, xf - 1, yf - 1, zf - 1), u);
    return L(L(x0, x1, v), L(x2, x3, v), w) * 1.6;
  }
  /** Periodic Worley distance (nearest feature point), cells per tile = n, coordinates in [0,1). */
  function makeWorley(n, seed, dims) {
    const pts = new Float32Array(n * n * n * 3);
    const rnd = mulberry32(seed);
    for (let i = 0; i < pts.length; i++) pts[i] = rnd();
    return function (u, v, w) {
      const px = u * n, py = v * n, pz = dims === 3 ? w * n : 0;
      const cx = Math.floor(px), cy = Math.floor(py), cz = Math.floor(pz);
      let best = 9;
      const zr = dims === 3 ? 1 : 0;
      for (let k = -zr; k <= zr; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const ax = cx + i, ay = cy + j, az = cz + k;
        const wx = ((ax % n) + n) % n, wy = ((ay % n) + n) % n, wz = dims === 3 ? ((az % n) + n) % n : 0;
        const o = ((wz * n + wy) * n + wx) * 3;
        const dx = ax + pts[o] - px, dy = ay + pts[o + 1] - py, dz = dims === 3 ? az + pts[o + 2] - pz : 0;
        const d = dx * dx + dy * dy + dz * dz;
        if (d < best) best = d;
      }
      return Math.min(1, Math.sqrt(best));
    };
  }
  function normalize(arr) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < arr.length; i++) { if (arr[i] < lo) lo = arr[i]; if (arr[i] > hi) hi = arr[i]; }
    const k = 1 / Math.max(hi - lo, 1e-6);
    for (let i = 0; i < arr.length; i++) arr[i] = (arr[i] - lo) * k;
    return arr;
  }
  function buildShape(N) {
    const w1 = makeWorley(4, 11, 3), w2 = makeWorley(8, 12, 3), w3 = makeWorley(16, 13, 3);
    const out = new Float32Array(N * N * N);
    let o = 0;
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const u = x / N, v = y / N, w = z / N;
      const pf = 0.5 + 0.5 * (perlin3(u * 4, v * 4, w * 4, 4, 3) * 0.6 + perlin3(u * 8, v * 8, w * 8, 8, 4) * 0.28 + perlin3(u * 16, v * 16, w * 16, 16, 5) * 0.12);
      const wf = 1 - (w1(u, v, w) * 0.625 + w2(u, v, w) * 0.25 + w3(u, v, w) * 0.125);
      // Perlin-Worley: billowy cells with soft, connected structure
      out[o] = Math.max(0, pf * 0.45 + wf * 0.75 - 0.18);
    }
    return normalize(out);
  }
  function buildDetail(N) {
    const w1 = makeWorley(4, 21, 3), w2 = makeWorley(8, 22, 3), w3 = makeWorley(16, 23, 3);
    const out = new Float32Array(N * N * N);
    let o = 0;
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++, o++) {
      const u = x / N, v = y / N, w = z / N;
      out[o] = 1 - (w1(u, v, w) * 0.625 + w2(u, v, w) * 0.25 + w3(u, v, w) * 0.125);
    }
    return normalize(out);
  }
  /** Rounded domes scattered on a jittered grid (n cells per tile), each with its own size: the plan of a cumulus field. */
  function makeDomes(n, seed) {
    const rnd = mulberry32(seed), P = new Float32Array(n * n * 3);
    for (let i = 0; i < n * n; i++) { P[i * 3] = rnd(); P[i * 3 + 1] = rnd(); P[i * 3 + 2] = 0.35 + 0.65 * Math.pow(rnd(), 1.4); }
    return function (u, v) {
      const px = u * n, py = v * n, cx = Math.floor(px), cy = Math.floor(py); let best = 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const o = ((((cy + j) % n + n) % n) * n + ((cx + i) % n + n) % n) * 3, q = P[o + 2], dx = cx + i + P[o] - px, dy = cy + j + P[o + 1] - py;
        const d = q * (1 - (dx * dx + dy * dy) / (q * q)); if (d > best) best = d;
      }
      return best;
    };
  }
  function buildWeather(N) {
    const A1 = makeDomes(7, 31), B1 = makeDomes(15, 32), C1 = makeDomes(31, 35), storm = makeWorley(4, 33, 2), tow = makeDomes(6, 34);
    const R = new Float32Array(N * N), G = new Float32Array(N * N), B = new Float32Array(N * N), A = new Float32Array(N * N);
    // the smooth fields are worked out on a quarter grid
    const M = N / 4, F = new Float32Array(M * M), H = new Float32Array(M * M), Wx = new Float32Array(M * M);
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      const u = x / M, v = y / M, i = y * M + x;
      F[i] = perlin3(u * 5, v * 5, 0.5, 5, 41) * 0.6 + perlin3(u * 11, v * 11, 1.5, 11, 42) * 0.4;
      // cloud streets: the field lines up in long rows along one direction
      F[i] += perlin3((u + v) * 2, (v - u) * 9, 3.5, 2, 47) * 0.0 + Math.sin((u * 3 - v * 9 + F[i] * 0.22) * Math.PI * 2) * 0.16;
      H[i] = perlin3(u * 3, v * 3, 7.5, 3, 44) * 0.75 + perlin3(u * 12, v * 12, 9.5, 12, 45) * 0.25;
      Wx[i] = perlin3(u * 9, v * 9, 5.5, 9, 48);
    }
    const S = (T, x, y) => { const fx = x / 4, fy = y / 4, a = Math.floor(fx), b = Math.floor(fy), u = fx - a, v = fy - b, g = (i, j) => T[(j % M) * M + (i % M)]; return (g(a, b) * (1 - u) + g(a + 1, b) * u) * (1 - v) + (g(a, b + 1) * (1 - u) + g(a + 1, b + 1) * u) * v; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const w = S(Wx, x, y) * 0.014, u = x / N + w, v = y / N - w, i = y * N + x;
      const a = A1(u, v), b = B1(u, v) * 0.72, c = C1(u, v) * 0.42, m = Math.max(a, b, c);
      R[i] = m + (a + b + c - m) * 0.35 + S(F, x, y) * 0.62;
      G[i] = S(H, x, y); B[i] = 1 - storm(u, v, 0); A[i] = tow(u, v);
    }
    // R is levelled so that its value is a share of the sky: R > 0.6 covers 40 % of it
    const ord = new Uint32Array(N * N), key = new Float32Array(R); for (let i = 0; i < ord.length; i++) ord[i] = i; ord.sort((p, q) => key[p] - key[q]);
    for (let i = 0; i < ord.length; i++) R[ord[i]] = i / (ord.length - 1);
    normalize(G); normalize(B); normalize(A);
    const ss = (a, b, x) => { const s = (x - a) / (b - a); return s <= 0 ? 0 : s >= 1 ? 1 : s * s * (3 - 2 * s); };
    for (let i = 0; i < B.length; i++) { B[i] = Math.min(Math.max((B[i] - 0.55) / 0.40, 0), 1); A[i] = ss(0.35, 0.85, A[i]) * ss(0.55, 0.85, R[i]); }
    return { R, G, B, A };
  }

  /* ---------------- weather presets ---------------- */
  // cov: coverage bias, base/top: layer (m), den: extinction scale, storm: tower strength, flat: 1 = stratiform deck
  const PRESETS = {
    clear: { cov: -0.27, base: 2500, top: 3900, den: 0.85, storm: 0, flat: 0.15, tow: 900 },
    scattered: { cov: -0.07, base: 2100, top: 4000, den: 1.0, storm: 0, flat: 0.08, tow: 3000 },
    overcast: { cov: 0.42, base: 1700, top: 3500, den: 1.2, storm: 0, flat: 0.7, tow: 600 },
    storm: { cov: 0.36, base: 1300, top: 5200, den: 1.45, storm: 1, flat: 0.25, tow: 1500 },
    cloudsea: { cov: 0.42, base: 1500, top: 3000, den: 1.25, storm: 0, flat: 0.45, tow: 1900 },
    // stormTop: anvil height (m); sq: squall-line strength (a moving band of storm cells)
    lightrain: { cov: 0.38, base: 1200, top: 3300, den: 1.25, storm: 0, flat: 0.6 },
    heavyrain: { cov: 0.44, base: 900, top: 4300, den: 1.4, storm: 0.35, flat: 0.5, stormTop: 7500, tow: 1000 },
    thunder: { cov: 0.36, base: 1200, top: 5200, den: 1.5, storm: 1.2, flat: 0.25, stormTop: 12000, tow: 1500 },
    supercell: { cov: 0.16, base: 1000, top: 4400, den: 1.65, storm: 1.7, flat: 0.15, stormTop: 14500, tow: 2200 },
    squall: { cov: 0.06, base: 1100, top: 4600, den: 1.5, storm: 0.45, flat: 0.25, stormTop: 12500, sq: 1, tow: 1500 },
    windstorm: { cov: -0.14, base: 2500, top: 3700, den: 0.9, storm: 0, flat: 0.35, tow: 700 },
    fog: { cov: 0.5, base: 0, top: 420, den: 1.3, storm: 0, flat: 1 }
  };
  const KEYS = ["cov", "base", "top", "den", "storm", "flat", "stormTop", "sq", "tow"];
  for (const k in PRESETS) { const P = PRESETS[k]; P.stormTop = P.stormTop || (P.storm > 0 ? 11000 : P.top); P.sq = P.sq || 0; P.tow = P.tow || 0; }
  C.PRESETS = PRESETS;
  C.p = Object.assign({}, PRESETS.scattered);

  /* ---------------- GPU ---------------- */
  const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const COMMON = [
    "precision highp sampler3D;",
    "uniform sampler2D tLin; uniform sampler2D tWeather; uniform sampler3D tShape; uniform sampler3D tDetail;",
    "uniform mat4 invProj; uniform mat4 camWorld; uniform vec3 camPos; uniform float camNear; uniform float camFar;",
    "uniform vec4 slab;   // base, top, stormTop, maxDist",
    "uniform vec4 wx;     // coverage bias, extinction, storm, flatness",
    "uniform vec4 wmap;   // wind x, wind z, 1/weather tile, 1/shape tile",
    "uniform vec4 wt;     // towering-cumulus height (m), march ceiling, march floor, -",
    "uniform float detailScale; uniform float time; uniform float frame;",
    "uniform vec3 sunDir; uniform vec3 sunCol; uniform vec3 ambTop; uniform vec3 ambBot; uniform vec3 fogCol; uniform float fogDen;",
    "uniform vec4 holes[2]; uniform vec3 fogSunDir; uniform vec3 fogB; uniform vec3 fogC;",
    "uniform vec4 sq;     // squall band: dir x, dir z, offset along dir, half width",
    "uniform vec4 fl;     // lightning flash position + intensity",
    "uniform vec4 rn;     // rain shaft floor, rain amount, squall strength",
    "uniform vec4 lcA[8]; uniform vec4 lcB[8]; uniform int lcN; // local cumulus: x, z, radius, density | base, top, seed",
    "varying vec2 vUv;",
    "float viewZ(float d){ return (camNear * camFar) / ((camFar - camNear) * d - camFar); }",
    "vec3 rayDir(vec2 uv, out vec3 vdir){ vec4 v = invProj * vec4(uv * 2.0 - 1.0, 1.0, 1.0); vdir = normalize(v.xyz / v.w); return normalize((camWorld * vec4(vdir, 0.0)).xyz); }",
    "float sceneDist(vec2 uv, vec3 vdir){ float z = texture2D(tLin, uv).r; if (z > 59000.0) return 1e7; return z / max(-vdir.z, 1e-4); }",
    "vec2 slabT(vec3 ro, vec3 rd){",
    "  float lo = wt.z, hi = wt.y;",
    "  if (abs(rd.y) < 1e-4) { if (ro.y < lo || ro.y > hi) return vec2(1.0, 0.0); return vec2(0.0, slab.w); }",
    "  float ta = (lo - ro.y) / rd.y, tb = (hi - ro.y) / rd.y;",
    "  return vec2(max(min(ta, tb), 0.0), max(ta, tb));",
    "}"
  ].join("\n");
  // cloud density field shared by the march and the temporal resolve
  const DENS = [
    "float remap(float v, float a, float b, float c, float d){ return c + (v - a) * (d - c) / (b - a); }",
    // The weather map gives every column a strength c (0 at a cloud's edge, 1 at its heart). The body is a dome over that
    // plan, c > height^p, so small clouds stay low and big ones tower; billows and puffs then bite into its surface.
    // The broad pattern of clear and cloudy regions changes over tens of km: read once per step along the ray, not per probe
    "float gBig = 0.5; void readBig(vec2 xz){ gBig = texture2D(tWeather, (xz - wmap.xy) * wmap.z * 0.23 + 0.31).g; }",
    "float stW = 0.0, stK = 0.0;",
    "float coverAt(vec2 xz, out vec4 w, out float storm){",
    "  w = texture2D(tWeather, (xz - wmap.xy) * wmap.z);",
    "  stW = w.b; w.b = smoothstep(0.575, 1.0, w.b); storm = w.b * wx.z; stK = min(wx.z, 1.0);", // the map holds a wide cone round each cell: its core is the storm, its skirt carries the anvil
    "  if (rn.z > 0.0) { float x = (dot(xz, sq.xy) - sq.z) / sq.w, l = rn.z * exp(-x * x); storm = max(storm, l * smoothstep(0.1, 0.5, w.r)); stW = max(stW, (0.42 + 0.58 * exp(-x * x * 0.7)) * l * (0.62 + 0.55 * w.g)); stK = max(stK, l); }",
    // the strength levels off softly toward 1, so the heart of a large cloud keeps its own domes instead of a flat plateau
    "  float c = (w.r + (gBig - 0.5) * 0.55 - 0.5 + 1.1 * wx.x) * 1.7 + storm * 0.9; return c < 0.5 ? c : 1.0 - 0.5 * exp(1.0 - 2.0 * c);",
    "}",
    "float puffs(vec3 dp, float hf, float t){",
    "  if (t > 26000.0) return 0.5; vec3 wq = dp * detailScale; float det = texture(tDetail, wq).r;",
    "  float nf = 1.0 - smoothstep(1500.0, 7000.0, t);",
    "  if (nf > 0.01) det = mix(det, det * 0.66 + texture(tDetail, wq * 3.71 + 0.37).r * 0.34, nf);",
    "  return mix(1.0 - det, det, smoothstep(0.02, 0.22, hf));", // frayed at the base, rounded above
    "}",
    // returns the signed depth inside the cloud's surface (< 0 outside); den is the density there
    "float layerD(vec3 p, bool cheap, float t, out float hfo, out float den){",
    "  hfo = 0.0; den = 0.0; vec4 w; float storm; float c = coverAt(p.xz, w, storm);",
    "  if (p.y < slab.x) {",
    // rain shafts: grey curtains hanging from the base of strong cells down to the ground
    "    if (rn.y <= 0.0 || storm < 0.3) return -0.4;",
    "    float sh = texture(tShape, vec3(p.x - wmap.x * 1.1, p.y * 0.05, p.z - wmap.y * 1.1) * wmap.w * 2.3).r;",
    "    den = rn.y * 0.05 * smoothstep(0.3, 0.85, storm) * smoothstep(0.4, 0.75, sh) * (0.55 + 0.45 * smoothstep(rn.x, slab.x, p.y)); return den > 0.0 ? 0.1 : -0.2;",
    "  }",
    "  float top = slab.x + (slab.y - slab.x) * mix(mix(0.6, 1.0, w.g), 0.8, wx.w) + w.a * wt.x;",
    "  float hf = (p.y - slab.x) / max(top - slab.x, 1.0), s = c <= 0.0 ? c * 1.5 : hf >= 1.0 ? 0.92 - hf : c - pow(hf, mix(1.25, 3.2, wx.w)), calm = 1.0, big = 1.0; hfo = clamp(hf, 0.0, 1.0);",
    // a storm cell: a trunk that narrows as it climbs, spreading into an anvil under the ceiling
    "  if (stK > 0.05 && stW > 0.02) { float hT = (p.y - slab.x) / (mix(slab.y, slab.z, stK) - slab.x), an = smoothstep(0.66, 0.84, hT);",
    "    float sT = (stW - mix(0.62 + 0.14 * hT, 0.40, an) - 1.3 * smoothstep(0.86, 1.06, hT)) * 2.0 + 0.40;",
    "    if (sT > s) { s = sT; c = 1.0; hf = hfo = clamp(hT, 0.0, 1.0); calm = 1.0 - 0.25 * an; big = 0.62; } }",
    "  if (s <= 0.0) return s;",
    "  vec3 sp = vec3(p.x - wmap.x, p.y * 1.25, p.z - wmap.y) * wmap.w * big;",
    "  float amp = mix(0.80, 0.55, wx.w) * (0.42 + 0.58 * c); float bl = (0.525 - texture(tShape, sp).r * 0.75 - texture(tShape, sp * 2.83 + 0.3).r * 0.30) * calm;",
    // billows swell toward the crowns: gentle at the base, a few hundred metres of cauliflower on top
    "  s -= (0.5 + bl * (1.0 + 1.7 * smoothstep(0.08, 0.55, hf) * (1.0 - 0.6 * wx.w))) * amp;",
    "  if (s <= -0.12) return s;",
    "  s -= (cheap ? 0.5 : puffs(vec3(p.x - wmap.x * 1.15, p.y + time * 3.0, p.z - wmap.y * 1.15), hf, t)) * 0.20;",
    "  den = clamp(s * mix(7.0, 3.6, clamp(t / 9000.0 - 0.35, 0.0, 1.0)), 0.0, 1.0) * smoothstep(0.0, 0.035, hf) * mix(0.7, 1.1, hf);",
    "  return s;",
    "}",
    // placed cumulus (addLocal): flat base, near-vertical flanks, rounded crown; billows scale with the cloud
    "float localD(vec3 p, bool cheap, float t, out float hfo){",
    "  float best = 0.0; hfo = 0.0;",
    "  for (int i = 0; i < 8; i++) {",
    "    if (i >= lcN) break;",
    "    vec4 a = lcA[i]; vec4 b = lcB[i];",
    "    if (p.y < b.x || p.y > b.y) continue;",
    "    float r = length(p.xz - a.xy) / a.z;",
    "    if (r > 1.0) continue;",
    "    float hf = (p.y - b.x) / (b.y - b.x);",
    "    float rad = mix(0.82, 1.0, smoothstep(0.0, 0.25, hf)) * sqrt(max(1.0 - pow(hf, 2.2), 0.0));",
    "    float cov = 1.0 - smoothstep(rad * 0.4, rad, r);",
    "    if (cov <= 0.0) continue;",
    "    vec3 lp = p - vec3(a.x, b.x, a.y);",
    "    float shape = texture(tShape, lp / (a.z * 2.4) + vec3(b.z, b.z * 0.7, b.z * 1.3)).r;",
    "    float d = remap(shape * smoothstep(0.0, 0.06, hf), 1.0 - cov * 0.92, 1.0, 0.0, 1.0);",
    "    if (d <= 0.0) continue;",
    "    d = (d - (cheap ? 0.5 : puffs(lp + vec3(b.z * 97.0, time * 2.0, b.z * 61.0), hf, t)) * 0.4) * 2.2;",
    "    d = clamp(d, 0.0, 1.0) * a.w * mix(0.8, 1.15, hf);",
    "    if (d > best) { best = d; hfo = hf; }",
    "  }",
    "  return best;",
    "}",
    "float density(vec3 p, bool cheap, float t, out float hfo, out float sgn){",
    "  float d; sgn = layerD(p, cheap, t, hfo, d);",
    "  if (lcN > 0) { float h2; float l = localD(p, cheap, t, h2); sgn = max(sgn, -0.08); if (l > d) { d = l; hfo = h2; sgn = 0.1; } }",
    "  if (d <= 0.0) return 0.0;",
    "  for (int i = 0; i < 2; i++) { vec4 h = holes[i]; if (h.w > 1.0) d *= smoothstep(h.w * 0.6, h.w, distance(p, h.xyz)); }",
    "  return d;",
    "}"
  ].join("\n");
  const MARCH = [
    COMMON,
    DENS,
    "float hg(float c, float g){ float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }",
    "void main(){",
    "  vec3 vdir; vec3 rd = rayDir(vUv, vdir);",
    "  float sd = sceneDist(vUv, vdir);",
    // things close to the camera (the player's aircraft) are ignored here and left out by the composite, so no halo forms
    "  if (sd < NEARGEO) sd = 1e7;",
    "  vec2 tt = slabT(camPos, rd);",
    "  float t0 = tt.x, t1 = min(min(tt.y, sd), slab.w);",
    "  if (t1 <= t0) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }",
    "  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))) + frame * 0.6180339);",
    "  float cosT = dot(rd, sunDir), sigma = 0.020 * wx.y;",
    "  vec3 col = vec3(0.0); float T = 1.0, dsum = 0.0, wsum = 0.0, hd, sg, prev = t0; bool inside = false; float seg = 38.0, od = 0.0;",
    // March: through clear air the step follows the distance to the nearest cloud, so none is stepped over. At a surface the
    // crossing is found by bisection, which gives every pixel the true edge instead of a dithered guess.
    "  float t = t0 + MINSTEP * jit; int bis = 0;",
    "  for (int i = 0; i < STEPS; i++) {",
    "    if (t > t1 || T < 0.015) break;",
    "    float lod = max(clamp(t * LODK, MINSTEP, 1400.0), min((t1 - t) / float(STEPS - i) * 0.35, t * 0.05));",
    "    vec3 p = camPos + rd * t; float hf; readBig(p.xz);",
    "    if (!inside) {",
    "      if (density(p, true, t, hd, sg) <= 0.0) { prev = t; t += max(lod * 1.4, -sg * 1000.0); continue; }",
    "      float a = prev, b = t; for (int k = 0; k < 4; k++) { if (k > 2 && t > 7000.0) break; float m = 0.5 * (a + b); if (density(camPos + rd * m, true, m, hd, sg) > 0.0) b = m; else a = m; }",
    "      lod = min(lod, seg = 38.0); t = max(a - lod * 0.3, t0) + lod * 0.4 * jit; inside = true; bis = 0; continue;",
    "    }",
    // short steps just under the surface, growing with depth: seen from far away the light still falls on the skin of the cloud
    "    lod = min(lod, seg); seg *= 1.8;",
    "    float dens = density(p, false, t, hf, sg);",
    "    if (dens > 0.004) {",
    "      bis = 0; float si = max(sg, 0.0), fk = clamp(t / 6000.0 - 0.5, 0.0, 1.0);",
    // the light march; deep samples, which hardly show, carry the last one on. Far away two wide steps do
    "      if (T > 0.3) { od = 0.0; float ls = mix(45.0, 230.0, fk); vec3 lp = p; for (int k = 0; k < LSTEPS; k++) { if (k > 1 && fk > 0.99) break; lp += sunDir * ls; od += density(lp, k > 0, t, hd, sg) * ls; ls *= LGROW; } } else od += dens * lod * 0.6;",
    // multiple scattering (3 octaves): each bounce sees less extinction and a softer phase, which lights cloud
    // interiors and makes thin edges facing the sun glow (silver lining)
    "      float lum = 0.0, oa = 1.0, ob = 1.0, oc = 1.0;",
    "      for (int o = 0; o < 3; o++) { float ph = mix(hg(cosT, 0.72 * oc), hg(cosT, -0.2 * oc), 0.45) * 0.24 + 0.10; lum += oa * exp(-od * sigma * ob) * min(ph, 0.8); oa *= 0.55; ob *= 0.24; oc *= 0.5; }",
    "      float powder = mix(1.0 - exp(-(si + 0.02) * 9.0), 1.0, 0.18 + 0.55 * clamp(cosT, 0.0, 1.0));",
    // sky light: the flat base sits in its own shadow, crowns see the whole sky, folds between billows stay darker
    "      vec3 amb = mix(ambBot, ambTop, smoothstep(0.0, 0.75, hf)) * (0.62 + 0.38 * exp(-si * 6.0)) * (0.45 + 0.55 * exp(-od * sigma * 0.30));",
    "      vec3 S = sunCol * lum * powder * 1.75 + amb;",
    "      if (fl.w > 0.0) S += vec3(0.78, 0.82, 1.0) * fl.w * 3.5 * exp(-distance(p, fl.xyz) / 1800.0);",
    "      float Ts = exp(-dens * sigma * lod);",
    "      col += T * S * (1.0 - Ts); dsum += T * (1.0 - Ts) * t; wsum += T * (1.0 - Ts); T *= Ts;",
    "    } else if (++bis > 3) { inside = false; prev = t; }",
    "    t += lod;",
    "  }",
    // aerial perspective: distant clouds fade into the haze
    "  float dist = wsum > 1e-4 ? dsum / wsum : t0;",
    // (wavelength dependent, like the terrain fog: far cumulus go blue-grey before they melt into the horizon)
    "  vec3 fogF = max(1.0 - exp(-fogDen * dist * vec3(0.8, 0.96, 1.3)), vec3(0.92, 0.96, 1.0) * smoothstep(25000.0, 150000.0, dist));",
    "  float fm = dot(rd.xz, fogSunDir.xz) / max(length(rd.xz) * length(fogSunDir.xz), 0.001);",
    "  col = mix(col, (fogCol + (fogB + fogC * fm) * fm) * (1.0 - T), clamp(fogF, 0.0, 0.96));",
    "  float far = smoothstep(slab.w * 0.6, slab.w * 0.97, dist); col *= 1.0 - far; T = mix(T, 1.0, far);",
    "  if (!(col.r + col.g + col.b + T < 6.0e4)) { col = vec3(0.0); T = 1.0; }", // never into the history
    "  gl_FragColor = vec4(col, T);",
    "}"
  ].join("\n");
  // linear view depth copy, so the composite never samples the depth buffer it is drawing into
  const LINDEPTH = [
    "uniform sampler2D tDepth; uniform float camNear; uniform float camFar; varying vec2 vUv;",
    "void main(){ float d = texture2D(tDepth, vUv).x;",
    "  float z = d > 0.999999 ? 60000.0 : min(-(camNear * camFar) / ((camFar - camNear) * d - camFar), 60000.0);",
    "  gl_FragColor = vec4(z, 0.0, 0.0, 1.0); }"
  ].join("\n");
  // temporal resolve: reproject last frame's clouds and blend, clamped to this frame's neighborhood
  const RESOLVE = [
    COMMON,
    DENS,
    "uniform sampler2D tCur; uniform sampler2D tHist; uniform mat4 prevVP; uniform vec2 lowRes; uniform float histW;",
    "void main(){",
    "  vec4 cur = texture2D(tCur, vUv);",
    "  vec2 tx = 1.0 / lowRes;",
    "  vec4 mn = cur, mx = cur, av = vec4(0.0);",
    "  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 c = texture2D(tCur, vUv + vec2(float(i), float(j)) * tx); mn = min(mn, c); mx = max(mx, c); av += c; }",
    "  cur = mix(cur, av / 9.0, 0.3);",
    "  vec3 vdir; vec3 rd = rayDir(vUv, vdir);",
    "  vec2 tt = slabT(camPos, rd);",
    "  float sd = sceneDist(vUv, vdir);",
    "  float tr = clamp(mix(tt.x, min(tt.y, slab.w), 0.3), 0.0, min(sd, 40000.0));",
    // near the layer, reproject at the first cloud surface along the ray (a short cheap probe), not mid-slab:
    // otherwise nearby clouds smear sideways when the camera moves
    "  if (tt.x < 2500.0 && tt.y > tt.x) { float t = tt.x, hd, sg; readBig(camPos.xz); for (int i = 0; i < 12; i++) { if (t > min(tt.y, sd)) break; if (density(camPos + rd * t, true, t, hd, sg) > 0.0) { tr = t + 40.0; break; } t += max(80.0, max((t - tt.x) * 0.35, -sg * 1200.0)); } }",
    "  vec4 cp = prevVP * vec4(camPos + rd * max(tr, 50.0), 1.0);",
    "  vec2 puv = cp.xy / cp.w * 0.5 + 0.5;",
    "  float ok = (cp.w > 0.0 && puv.x > 0.0 && puv.y > 0.0 && puv.x < 1.0 && puv.y < 1.0) ? histW : 0.0;",
    "  vec4 hist = clamp(texture2D(tHist, puv), mn, mx);",
    "  cur = mix(cur, hist, ok); gl_FragColor = cur.r + cur.g + cur.b + cur.a < 6.0e4 ? cur : vec4(0.0, 0.0, 0.0, 1.0);",
    "}"
  ].join("\n");
  const COMPOSITE = [
    COMMON,
    "uniform sampler2D tCloud; uniform vec2 lowRes;",
    "float lin(vec2 uv, vec3 vdir){ return sceneDist(uv, vdir); }",
    "void main(){",
    "  vec3 vdir; vec3 rd = rayDir(vUv, vdir);",
    "  float d0 = sceneDist(vUv, vdir);",
    "  vec2 tt = slabT(camPos, rd);",
    // nothing can be in front of geometry that sits before the cloud layer starts
    "  if (tt.y <= tt.x || d0 < max(tt.x, NEARGEO)) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }",
    "  vec2 p = vUv * lowRes - 0.5; vec2 i0 = floor(p); vec2 f = p - i0;",
    "  vec4 acc = vec4(0.0); float ws = 0.0;",
    "  for (int k = 0; k < 4; k++) {",
    "    vec2 o = vec2(float(k - (k / 2) * 2), float(k / 2));",
    "    vec2 uv = (i0 + o + 0.5) / lowRes;",
    "    vec3 vd2; rayDir(uv, vd2);",
    "    float dk = sceneDist(uv, vd2);",
    "    float bw = (o.x > 0.5 ? f.x : 1.0 - f.x) * (o.y > 0.5 ? f.y : 1.0 - f.y);",
    "    float rel = abs(min(dk, 6e4) - min(d0, 6e4)) / max(min(d0, 6e4), 1.0);",
    "    float w = dk < NEARGEO ? 0.0 : bw / (0.02 + rel * 8.0);", // samples on nearer things were marched straight through them
    "    acc += texture2D(tCloud, uv) * w; ws += w;",
    "  }",
    "  gl_FragColor = ws > 1e-4 ? acc / ws : vec4(0.0, 0.0, 0.0, 1.0);",
    "}"
  ].join("\n");

  function mkMat(frag, U, defines, blend) {
    const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: U, defines: Object.assign({ NEARGEO: "260.0" }, defines), depthTest: false, depthWrite: false });
    if (blend) {
      m.transparent = true;
      m.blending = THREE.CustomBlending;
      m.blendEquation = THREE.AddEquation;
      m.blendSrc = THREE.OneFactor; m.blendDst = THREE.SrcAlphaFactor;
      m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneFactor;
    }
    return m;
  }

  C.init = function (renderer) {
    C.r = renderer;
    // weather map is needed for cloud shadows and density queries even without WebGL2 raymarching
    const t0 = performance.now();
    const Wm = buildWeather(WN);
    C.weather = Wm;
    const wdata = new Uint8Array(WN * WN * 4);
    for (let i = 0; i < WN * WN; i++) { wdata[i * 4] = Wm.R[i] * 255; wdata[i * 4 + 1] = Wm.G[i] * 255; wdata[i * 4 + 2] = Wm.B[i] * 255; wdata[i * 4 + 3] = Wm.A[i] * 255; }
    C.weatherTex = new THREE.DataTexture(wdata, WN, WN, THREE.RGBAFormat);
    C.weatherTex.wrapS = C.weatherTex.wrapT = THREE.RepeatWrapping;
    C.weatherTex.magFilter = C.weatherTex.minFilter = THREE.LinearFilter;
    C.weatherTex.needsUpdate = true;
    if (renderer.capabilities.isWebGL2 === false || !RJ.post.ok || !RJ.post.depthOK) { C.ok = false; return; }
    try {
      const N = 64, D = 64;
      const tex3 = (arr, n) => {
        const u8 = new Uint8Array(arr.length);
        for (let i = 0; i < arr.length; i++) u8[i] = arr[i] * 255;
        const t = new (THREE.Data3DTexture || THREE.DataTexture3D)(u8, n, n, n);
        t.format = THREE.RedFormat; t.type = THREE.UnsignedByteType;
        t.minFilter = t.magFilter = THREE.LinearFilter;
        t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
        t.unpackAlignment = 1; t.generateMipmaps = false;
        t.needsUpdate = true;
        return t;
      };
      C.shapeTex = tex3(buildShape(N), N);
      C.detailTex = tex3(buildDetail(D), D);
      const half = renderer.capabilities.isWebGL2 !== false ? THREE.HalfFloatType : THREE.UnsignedByteType;
      C.rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: half, depthBuffer: false, stencilBuffer: false });
      C.rt.texture.generateMipmaps = false;
      const U = {
        tDepth: { value: null }, tLin: { value: null }, tWeather: { value: C.weatherTex }, tShape: { value: C.shapeTex }, tDetail: { value: C.detailTex },
        invProj: { value: new THREE.Matrix4() }, camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() },
        camNear: { value: 0.5 }, camFar: { value: 20000 },
        slab: { value: new THREE.Vector4(2200, 3900, 9000, 45000) }, wx: { value: new THREE.Vector4(0, 1, 0, 0) },
        wmap: { value: new THREE.Vector4(0, 0, 1 / WMS, 1 / SHAPE_TILE) }, detailScale: { value: 1 / DETAIL_TILE }, time: { value: 0 },
        sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 1, 1) },
        ambTop: { value: new THREE.Color(0.5, 0.6, 0.8) }, ambBot: { value: new THREE.Color(0.3, 0.33, 0.4) },
        fogSunDir: { value: RJ.world.atmo.sunDir }, fogB: { value: RJ.world.atmo.fogB }, fogC: { value: RJ.world.atmo.fogC },
        fogCol: { value: new THREE.Color(0.7, 0.8, 0.9) }, fogDen: { value: 3e-5 },
        holes: { value: [new THREE.Vector4(), new THREE.Vector4()] },
        sq: { value: new THREE.Vector4(1, 0, 0, 3000) }, fl: { value: new THREE.Vector4() }, rn: { value: new THREE.Vector4(0, 0, 0, 0) },
        wt: { value: new THREE.Vector4(0, 3900, 2200, 0) },
        lcA: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4()) }, lcB: { value: [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Vector4()) }, lcN: { value: 0 },
        tCloud: { value: null }, lowRes: { value: new THREE.Vector2(4, 4) },
        frame: { value: 0 }, tCur: { value: null }, tHist: { value: null }, prevVP: { value: new THREE.Matrix4() }, histW: { value: 0 }
      };
      C.U = U;
      C.marchMats = {};
      C.marchFor = (q) => {
        const key = q.steps + "/" + q.lsteps + "/" + q.lodk;
        if (!C.marchMats[key]) C.marchMats[key] = mkMat(MARCH, U, { STEPS: q.steps, LSTEPS: q.lsteps, LODK: q.lodk.toFixed(4), MINSTEP: q.minStep.toFixed(1), LGROW: q.lsteps > 4 ? "1.75" : "2.3" });
        return C.marchMats[key];
      };
      C.comp = mkMat(COMPOSITE, U, {}, true);
      C.linMat = mkMat(LINDEPTH, U);
      C.resolveMat = mkMat(RESOLVE, U);
      C.hist = [0, 1].map(() => { const t = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: half, depthBuffer: false, stencilBuffer: false }); t.texture.generateMipmaps = false; return t; });
      C.hi = 0; C.prevVP = new THREE.Matrix4(); C.prevPos = new THREE.Vector3(); C.fresh = true;
      C.rtLin = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGBAFormat, type: half, depthBuffer: false, stencilBuffer: false });
      C.rtLin.texture.generateMipmaps = false;
      C.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), C.comp);
      C.quad.frustumCulled = false;
      C.qScene = new THREE.Scene(); C.qScene.add(C.quad);
      C.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      C.ok = true;
      console.info(`Volumetric clouds ready in ${Math.round(performance.now() - t0)} ms`);
    } catch (e) { console.warn("Volumetric clouds unavailable", e); C.ok = false; }
  };

  /* ---------------- cumulus atlas for the billboard clouds (Low quality) ----------------
   * Four cumulus shapes seen from the side (top row) and from above (bottom row), marched once out of the same noise.
   * RGB = how much light reaches the visible surface from the right, the left and above in the picture; A = cover. */
  C.puffAtlas = function (renderer) {
    if (C.atlas || !C.shapeTex) return C.atlas ? C.atlas.texture : null;
    const S = 256, rt = new THREE.WebGLRenderTarget(S * 4, S * 2, { minFilter: THREE.LinearMipmapNearestFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, depthBuffer: false, stencilBuffer: false });
    rt.texture.generateMipmaps = false;
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { tS: { value: C.shapeTex }, tD: { value: C.detailTex }, cell: { value: new THREE.Vector2() } },
      vertexShader: "varying vec2 vU; void main(){ vU = (uv * 2.0 - 1.0) * 1.14; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: ["precision highp sampler3D; uniform sampler3D tS; uniform sampler3D tD; uniform vec2 cell; varying vec2 vU;",
        "vec3 h3(float n){ return fract(sin(vec3(n, n + 1.7, n + 3.1) * 12.9898) * 43758.5453); }",
        "float dn(vec3 p, bool fine){ float s = -1.0; for (int i = 0; i < 9; i++) { vec3 h = h3(cell.x * 17.0 + float(i) * 5.3); float a = h.x * 6.283, q = i == 0 ? 0.0 : 0.22 + 0.36 * h.y, rr = i == 0 ? 0.46 : 0.20 + 0.20 * h.z; vec3 c = vec3(cos(a) * q, -0.42 + rr * 0.55 + (i == 0 ? 0.10 : 0.22 * h.y * (1.0 - q)), sin(a) * q); s = max(s, 1.3 * (1.0 - length((p - c) * vec3(1.0, 1.05, 1.0)) / (rr * 1.18))); }",
        "  if (s <= 0.0) return 0.0; s -= (1.0 - texture(tS, p * 0.55 + cell.x * 0.37).r) * 0.62 + (fine ? 1.0 - texture(tD, p * 1.1 + 0.2).r * 0.55 - texture(tD, p * 2.9).r * 0.45 : 0.5) * 0.52;",
        "  return clamp(s * (fine ? 3.4 : 7.0), 0.0, 1.0) * smoothstep(-0.46, -0.30, p.y); }",
        "float lt(vec3 p, vec3 l){ float o = 0.0, d = 0.035; for (int k = 0; k < 5; k++) { p += l * d; o += dn(p, k < 1) * d; d *= 1.7; } return exp(-o * 9.0) * 0.72 + exp(-o * 2.2) * 0.28; }",
        "void main(){ vec3 r = vec3(1.0, 0.0, 0.0), u = cell.y > 0.5 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0), f = cell.y > 0.5 ? vec3(0.0, -1.0, 0.0) : vec3(0.0, 0.0, -1.0);",
        "  vec3 o = r * vU.x + u * vU.y - f; float T = 1.0, od = 0.0; vec3 c = vec3(0.0); const float N = 44.0;",
        "  for (float i = 0.0; i < N; i++) { vec3 p = o + f * ((i + 0.5) * 2.0 / N); float d = dn(p, true); if (d <= 0.003) continue; od += d; if (T < 0.02) continue; float a = 1.0 - exp(-d * 1.3); c += T * a * vec3(lt(p, r), lt(p, -r), lt(p, u)); T *= 1.0 - a; }",
        "  float al = 1.0 - T, th = 1.0 - exp(-od * 0.42), fr = texture(tD, vec3(vU * 1.7, cell.x * 0.31 + cell.y * 0.17)).r; gl_FragColor = vec4(al > 0.001 ? c / al : vec3(0.7), smoothstep(0.03, 0.97, th + (fr - 0.6) * 0.9 * (1.0 - th) * min(th * 5.0, 1.0))); }"].join("\n") });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), sc = new THREE.Scene(); q.frustumCulled = false; sc.add(q);
    const prev = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.autoClear = false; rt.scissorTest = true;
    for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) { if (i + j * 4 === 7) rt.texture.generateMipmaps = true; rt.viewport.set(i * S, j * S, S, S); rt.scissor.set(i * S, j * S, S, S); m.uniforms.cell.value.set(i, j); renderer.setRenderTarget(rt); renderer.render(sc, C.qCam); }
    renderer.setRenderTarget(prev); renderer.autoClear = ac; m.dispose(); q.geometry.dispose();
    C.atlas = rt; return rt.texture;
  };

  /** Quality tiers: render-target scale/cap, march iterations (coarse probes + fine samples), fine step = clamp(t * lodk, minStep, 900 m). */
  const QUAL = {
    low: null,
    lite: { scale: 0.36, maxW: 560, steps: 52, lsteps: 3, lodk: 0.022, minStep: 34 }, // adaptive performance's "lighter clouds" step on Medium and Smooth
    medium: { scale: 0.40, maxW: 720, steps: 64, lsteps: 4, lodk: 0.016, minStep: 28 },
    high: { scale: 0.55, maxW: 1060, steps: 104, lsteps: 5, lodk: 0.010, minStep: 18 },
    ultra: { scale: 0.66, maxW: 1400, steps: 140, lsteps: 6, lodk: 0.008, minStep: 13 }
  };
  C.active = () => C.ok && C.enabled;
  C.setQuality = function (q) {
    C.q = QUAL[q] || null; C.fresh = true;
    C.enabled = C.ok && !!C.q && RJ.settings.volClouds !== false && RJ.post.enabled;
  };

  /** Switch weather. With blend (seconds) the cloud field morphs there gradually: storms build, decks thin out. */
  C.setWeather = function (id, blend) {
    C.target = Object.assign({}, PRESETS[id] || PRESETS.scattered);
    C.target.cov += (RJ.settings.clouds - 1) * 0.25;
    C.blendT = blend || 0;
    if (!blend) C.p = Object.assign({}, C.target);
    // a new squall line forms ~6 km upwind of the camera and marches across
    if (C.target.sq > 0 && (!blend || C.p.sq < 0.05)) { const c = RJ.world.camera ? RJ.world.camera.position : { x: 0, z: 0 }; C.sqBase = c.x * C.sqDir[0] + c.z * C.sqDir[1]; C.sqOff = -6000; }
  };
  /** Per frame: ease the live parameters toward the target preset, and advance the squall line. */
  C.step = function (dt) {
    const P = C.p, T = C.target;
    if (T && C.blendT > 0) {
      const k = Math.min(1, dt * 3 / C.blendT);
      for (const key of KEYS) P[key] += (T[key] - P[key]) * k;
    }
    // the squall line crosses the map with the wind, ~1 km a minute; it returns after passing
    C.sqOff = (C.sqOff == null ? -6000 : C.sqOff) + dt * 20;
    for (let i = C.locals.length - 1; i >= 0; i--) { const c = C.locals[i]; if (c.life > 0 && (c.life -= dt) <= 0) C.locals.splice(i, 1); }
    if (C.sqOff > 30000) C.sqOff = -30000;
  };
  C.sqDir = [0.8, 0.6];
  C.layer = () => ({ base: C.p.base, top: C.p.top, stormTop: Math.max(C.p.top, C.p.stormTop || 0), mid: (C.p.base + C.p.top) / 2 });
  /** Highest point any layer cloud can reach (storm anvils, towering cumulus). */
  const ceilTop = () => Math.max(C.p.top, C.p.stormTop || 0, C.p.top + (C.p.tow || 0) * (1 - C.p.flat));
  /** Storm strength (0..1.7) at world xz: the weather map's cells plus the squall band. */
  C.stormAt = function (x, z, w) {
    if (!C.weather) return 0;
    w = w || C.weatherAt(x, z);
    let s = w.b * C.p.storm;
    if (C.p.sq > 0.01) {
      const d = (x * C.sqDir[0] + z * C.sqDir[1] - (C.sqBase || 0) - C.sqOff) / 3200;
      s = Math.max(s, C.p.sq * Math.exp(-d * d) * RJ.smooth(0.1, 0.5, w.r));
    }
    return s;
  };

  /* ---------------- CPU queries ---------------- */
  /** Bilinear weather sample at world xz (accounts for wind drift). */
  C.weatherAt = function (x, z) {
    const W = RJ.world, wo = W.windOff || { x: 0, y: 0 };
    const u = (((x - wo.x) / WMS) % 1 + 1) % 1 * WN - 0.5, v = (((z - wo.y) / WMS) % 1 + 1) % 1 * WN - 0.5;
    const i0 = Math.floor(u), j0 = Math.floor(v), fu = u - i0, fv = v - j0;
    const S = (A) => {
      const g = (i, j) => A[(((j % WN) + WN) % WN) * WN + (((i % WN) + WN) % WN)];
      return (g(i0, j0) * (1 - fu) + g(i0 + 1, j0) * fu) * (1 - fv) + (g(i0, j0 + 1) * (1 - fu) + g(i0 + 1, j0 + 1) * fu) * fv;
    };
    const Wm = C.weather;
    const bw = S(Wm.B); return { r: S(Wm.R), g: S(Wm.G), b: RJ.smooth(0.575, 1, bw), bw, a: S(Wm.A), big: C.bigAt(x - wo.x, z - wo.y) };
  };
  C.bigAt = function (x, z) { const f = (q) => ((q / WMS * 0.23 + 0.31) % 1 + 1) % 1 * WN | 0; return C.weather.G[f(z) * WN + f(x)]; };
  /** Column strength c, as in the shader's coverAt(). */
  C.coverOf = (w, storm) => { const c = (w.r + (w.big - 0.5) * 0.55 - 0.5 + 1.1 * C.p.cov) * 1.7 + storm * 0.9; return c < 0.5 ? c : 1 - 0.5 * Math.exp(1 - 2 * c); };
  /** Approximate cloud density (0..1) at p, mirroring the shader without the 3D noise. pad > 1 also counts nearby air. */
  C.densityAt = function (p, pad = 1) {
    if (!C.weather) return 0;
    const loc = C.locals.length ? localAt(p, pad) : 0;
    const P = C.p;
    const lo = P.base - 160 * (pad - 1), hiMax = ceilTop() + 160 * (pad - 1);
    if (p.y < lo || p.y > hiMax) return loc;
    const w = C.weatherAt(p.x, p.z);
    const storm = C.stormAt(p.x, p.z, w);
    const c = C.coverOf(w, storm) + (pad - 1) * 0.12;
    const top = P.base + (P.top - P.base) * RJ.lerp(RJ.lerp(0.6, 1, w.g), 0.8, P.flat) + w.a * P.tow * (1 - P.flat) + 160 * (pad - 1);
    let hf = (p.y - lo) / Math.max(top - lo, 1), amp = RJ.lerp(0.80, 0.55, P.flat), s = hf < 0 || hf > 1 ? -1 : c - Math.pow(hf, RJ.lerp(1.25, 3.2, P.flat)) - 0.5 * amp * (0.42 + 0.58 * c) - 0.1;
    // the storm cell's trunk and anvil
    let sW = w.bw, sK = Math.min(P.storm, 1);
    if (P.sq > 0.01) { const x = (p.x * C.sqDir[0] + p.z * C.sqDir[1] - (C.sqBase || 0) - C.sqOff) / 3200, l = P.sq * Math.exp(-x * x); sW = Math.max(sW, (0.42 + 0.58 * Math.exp(-x * x * 0.7)) * l * (0.62 + 0.55 * w.g)); sK = Math.max(sK, l); }
    if (sK > 0.05) {
      const hT = (p.y - lo) / (RJ.lerp(P.top, C.layer().stormTop, sK) + 160 * (pad - 1) - lo);
      const sT = (sW - RJ.lerp(0.62 + 0.14 * hT, 0.40, RJ.smooth(0.66, 0.84, hT)) - 1.3 * RJ.smooth(0.86, 1.06, hT)) * 2 + 0.3 - 0.5 * amp + (pad - 1) * 0.12;
      if (hT >= 0 && sT > s) { s = sT; hf = hT; }
    }
    if (s <= 0) return loc;
    const d = s * 7 * RJ.smooth(0, 0.035, hf) / 1.6;
    return Math.max(loc, RJ.clamp(d * 1.6, 0, 1));
  };
  /** CPU mirror of the shader's placed-cumulus outline (no noise). */
  function localAt(p, pad) {
    let best = 0;
    const ext = 60 * (pad - 1);
    for (const c of C.locals) {
      if (p.y < c.base - ext || p.y > c.top + ext) continue;
      const r = Math.hypot(p.x - c.x, p.z - c.z) / (c.r * pad);
      if (r > 1) continue;
      const hf = RJ.clamp((p.y - c.base) / (c.top - c.base), 0, 1);
      const rad = RJ.lerp(0.82, 1, RJ.smooth(0, 0.25, hf)) * Math.sqrt(Math.max(1 - Math.pow(hf, 2.2), 0)) * (pad > 1 ? 1.15 : 1);
      const cov = 1 - RJ.smooth(rad * 0.4, Math.max(rad, 1e-3), r);
      const d = RJ.clamp((0.6 - (1 - 0.92 * cov)) / Math.max(0.92 * cov, 0.05) * 1.6, 0, 1) * c.density;
      if (d > best) best = d;
    }
    return Math.min(best, 1);
  }

  /* ---------------- placed clouds (gameplay / cinematics) ----------------
   * const h = RJ.clouds.addLocal({ x, z, r: 450, base: 350, top: 600, density: 1, life: 0 });
   *   x, z: centre (m, world, does not drift with the wind) · r: radius (m) · base/top: altitude (m)
   *   density: 0..3 (1 = normal cumulus) · life: seconds before it removes itself (0 = until removed)
   * Rendered as a volumetric cumulus by the raymarch (the 8 nearest to the camera); the CPU density queries
   * (in-cloud whiteout, buffet) see all of them. The handle's fields may be edited live (move it, grow it).
   * RJ.clouds.removeLocal(h) removes one; RJ.clouds.clearLocal() removes all. Not drawn on "low" quality. */
  C.locals = [];
  let lid = 0;
  C.addLocal = function (o) {
    o = o || {};
    const r = Math.max(40, +o.r || 400), base = o.base != null ? +o.base : 350;
    const h = {
      id: ++lid, x: +o.x || 0, z: +o.z || 0, r, base, top: Math.max(base + 40, o.top != null ? +o.top : base + r * 0.7),
      density: RJ.clamp(o.density != null ? +o.density : 1, 0, 3), life: +o.life || 0, seed: (lid * 0.618034) % 1
    };
    C.locals.push(h);
    return h;
  };
  C.removeLocal = function (h) {
    const i = C.locals.findIndex((c) => c === h || c.id === h);
    if (i < 0) return false;
    C.locals.splice(i, 1); return true;
  };
  C.clearLocal = () => { C.locals.length = 0; };
  /** Density of the placed clouds alone (for the billboard fallback's whiteout query). */
  C.localDensityAt = (p, pad = 1) => (C.locals.length ? localAt(p, pad) : 0);
  /** Fraction of sunlight blocked above ground point (x, z), same model as the GPU cloud shadows. */
  C.shadowAt = function (x, z) {
    const W = RJ.world, sd = W.lightDir || W.sunDir, sy = Math.max(sd.y, 0.12), mid = C.layer().mid;
    const w = C.weatherAt(x + sd.x / sy * mid, z + sd.z / sy * mid);
    return RJ.smooth(0.12, 0.5, C.coverOf(w, C.stormAt(x + sd.x / sy * mid, z + sd.z / sy * mid, w)));
  };

  /* ---------------- per-frame render ---------------- */
  const _v = new THREE.Vector3();
  C.render = function (renderer, camera, sceneRT, dt) {
    const q = C.q, U = C.U, W = RJ.world;
    const w = Math.max(64, Math.min(q.maxW, Math.round(sceneRT.width * q.scale)));
    const h = Math.max(36, Math.round(w * sceneRT.height / sceneRT.width));
    if (C.rt.width !== w || C.rt.height !== h) { C.rt.setSize(w, h); C.hist.forEach((t) => t.setSize(w, h)); C.fresh = true; }
    if (C.rtLin.width !== sceneRT.width || C.rtLin.height !== sceneRT.height) C.rtLin.setSize(sceneRT.width, sceneRT.height);
    U.tDepth.value = sceneRT.depthTexture;
    U.tLin.value = C.rtLin.texture;
    U.invProj.value.copy(camera.projectionMatrixInverse);
    U.camWorld.value.copy(camera.matrixWorld);
    U.camPos.value.copy(camera.position);
    U.camNear.value = camera.near; U.camFar.value = camera.far;
    const P = C.p, L = C.layer();
    U.slab.value.set(L.base, L.top, L.stormTop, 95000);
    U.wx.value.set(P.cov, P.den, P.storm, P.flat);
    U.sq.value.set(C.sqDir[0], C.sqDir[1], (C.sqBase || 0) + (C.sqOff || 0), 3200);
    const Wx = RJ.weather;
    U.rn.value.set(Wx && Wx.shafts ? Math.max(0, L.base - 1600) : L.base, Wx ? Wx.shafts : 0, P.sq || 0, 0);
    // placed cumulus: the 8 nearest to the camera; the march slab grows to include them
    let lo = Math.min(L.base, U.rn.value.x), hi = ceilTop();
    const cp = camera.position, near = C.locals.length > 8 ? C.locals.slice().sort((a, b) => Math.hypot(a.x - cp.x, a.z - cp.z) - Math.hypot(b.x - cp.x, b.z - cp.z)) : C.locals;
    let n = 0;
    for (const c of near) {
      if (n >= 8) break;
      if (Math.hypot(c.x - cp.x, c.z - cp.z) - c.r > 40000 || c.density <= 0) continue;
      U.lcA.value[n].set(c.x, c.z, c.r, c.density); U.lcB.value[n].set(c.base, c.top, c.seed, 0); n++;
      lo = Math.min(lo, c.base); hi = Math.max(hi, c.top);
    }
    U.lcN.value = n;
    U.wt.value.set((P.tow || 0) * (1 - P.flat), hi, lo, 0);
    if (Wx && Wx.bolt) U.fl.value.set(Wx.bolt.fx, Wx.bolt.fy, Wx.bolt.fz, Wx.bolt.glow); else U.fl.value.w = 0;
    const wo = W.windOff || { x: 0, y: 0 };
    U.wmap.value.set(wo.x, wo.y, 1 / WMS, 1 / SHAPE_TILE);
    U.time.value += dt || 0.016;
    // light: sun radiance plus sky ambient (warm at sunset, dim at night)
    U.sunDir.value.copy(W.lightDir || W.sunDir);
    const sunUp = W.night ? 0.9 : RJ.smooth(-5, 4, W.sunElev);
    U.sunCol.value.copy(W.sun.color).multiplyScalar((W.sunIntensity || 1) * 1.05 * sunUp + 0.02);
    if (W.night) { const c = U.sunCol.value, l = (c.r + c.g + c.b) / 3; c.lerp(new THREE.Color(l * 0.92, l, l * 1.16), 0.7).multiplyScalar(1.25); }
    // daylight and twilight: the sun's colour where the clouds actually are (redder, and still shining
    // on the clouds for a few minutes after the ground below has gone into shadow)
    if (W.cloudSun && !W.night) {
      // hue from the transmittance at cloud height; brightness follows the scene's sun, plus an afterglow term
      // that keeps the cloud layer lit (pink/red) after the sun has set for the ground
      const T = W.cloudSun, m = Math.max(T[0], T[1], T[2], 1e-4);
      const k = (W.sunIntensity || 1) * 1.05 * sunUp * (1 - 0.25 * RJ.smooth(16, 3, W.sunElev)) + (W.sunElev < 2 ? Math.min(m, 0.6) * RJ.smooth(-6, 0, W.sunElev) * 0.9 * (1 - sunUp) : 0);
      U.sunCol.value.setRGB(Math.pow(T[0] / m, 0.6) * k + 0.02, Math.pow(T[1] / m, 0.6) * k + 0.02, Math.pow(T[2] / m, 0.5) * k + 0.02); // softened: sunset clouds go gold-pink, not blood red
    }
    const sky = W.skyMat.uniforms;
    U.ambTop.value.copy(sky.top.value).lerp(sky.horizon.value, 0.45).multiplyScalar(0.62);
    U.ambBot.value.copy(sky.horizon.value).multiplyScalar(0.42).lerp(W.hemi.groundColor, 0.2);
    // seen from above, a storm's crowns stand in the open sun
    if (W.aboveDeck > 0) { const wx = W.wx(), k = W.aboveDeck; U.sunCol.value.multiplyScalar(RJ.lerp(1, Math.max(0.68 / Math.max(wx.sun, 0.2), 1), k)); U.ambTop.value.multiplyScalar(RJ.lerp(1, 0.85 / (1 - wx.dark * (0.45 + 0.42 * wx.dark)), k * Math.min(wx.dark * 3, 1))); }
    U.fogCol.value.copy(W.baseFog.color);
    U.fogDen.value = (W.atmo.params.x || 9e-5) * Math.exp(-L.mid / 2300) * 1.4 * (1 - 0.6 * (W.aboveDeck || 0) * Math.min(W.wx().dark * 3, 1));
    // shockwave holes (stored relative to the wind drift)
    for (let i = 0; i < 2; i++) {
      const hu = W.cloudMat && W.cloudMat.uniforms.holes.value[i];
      if (hu && hu.w > 1) U.holes.value[i].set(hu.x + wo.x, hu.y, hu.z + wo.y, hu.w); else U.holes.value[i].set(0, 0, 0, 0);
    }
    // 0) linear depth copy
    C.quad.material = C.linMat;
    renderer.setRenderTarget(C.rtLin);
    renderer.render(C.qScene, C.qCam);
    // 1) raymarch at low resolution
    C.quad.material = C.marchFor(q);
    renderer.setRenderTarget(C.rt);
    renderer.render(C.qScene, C.qCam);
    // 2) temporal resolve into the history buffer (reset after camera cuts and teleports)
    const jump = camera.position.distanceTo(C.prevPos) > 400 * Math.max(dt || 0.016, 0.016) * 60 / 60 + 300;
    U.frame.value = (U.frame.value + 1) % 64;
    U.tCur.value = C.rt.texture;
    U.tHist.value = C.hist[C.hi].texture;
    U.prevVP.value.copy(C.prevVP);
    U.histW.value = C.fresh || jump ? 0 : 0.78;
    const out = C.hist[1 - C.hi];
    C.quad.material = C.resolveMat;
    renderer.setRenderTarget(out);
    renderer.render(C.qScene, C.qCam);
    C.hi = 1 - C.hi; C.fresh = false;
    C.prevVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    C.prevPos.copy(camera.position);
    // 3) depth-aware upsample, blended over the HDR scene: dst = cloud + dst * transmittance
    U.tCloud.value = out.texture;
    U.lowRes.value.set(w, h);
    C.quad.material = C.comp;
    const ac = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(sceneRT);
    renderer.render(C.qScene, C.qCam);
    renderer.autoClear = ac;
    void _v;
  };
})(window.RJ);

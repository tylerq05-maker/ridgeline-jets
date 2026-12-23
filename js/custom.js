/* Jet City — Customize: nose art, tail / body art and afterburner colour for your own jet.
 *
 * Every design is painted procedurally onto a canvas and projected onto the airframe in its own space (nose on -Z
 * after fitting, see Mo.apply in models.js), so the same art hugs the procedural jets and the Sketchfab glTF jets:
 *   · nose art: a cylindrical projection around the nose. The fuselage's centre line and half-widths are measured
 *     slice by slice from the jet's real vertices, so the art wraps the chin and cheeks of each nose (A-10 bath tub,
 *     F-16 radome, P-51 cowling...) instead of floating as a sticker. Only outward-facing skin near that measured
 *     surface takes paint, so canopy frames, intakes and the cockpit inside stay clear.
 *   · tail art: a side projection onto the fin(s), found as the vertical surfaces standing above the rear fuselage.
 *   · body art: a small repeating tile, projected from the side and from above (tri-planar).
 * The art is mixed into the paint colour before panel lines, grime and lighting, so it reads as painted on.
 * No DecalGeometry is needed (three.js r128 in the Claude app has none): positions, normals and the nose
 * coordinates are baked into three vertex attributes once per model and the shader does the rest.
 *
 * Saved per jet in RJ.settings.custom[id] = { nose, tail, art, burner } next to RJ.settings.paint. Applied to the
 * hangar showroom, your jet in every mode (RJ.Aircraft with player: true) and your jet in replays. */
(function () {
  const C = (RJ.custom = {});
  const PI = Math.PI, TAU = PI * 2;

  /* ---------------- catalogue ---------------- */
  C.NOSE = [
    { id: "none", name: "None" },
    { id: "shark", name: "Shark mouth", c: "#c8102e" },
    { id: "hibiscus", name: "Hibiscus", c: "#e8336b" },
    { id: "dragon", name: "Dragon", c: "#1f9a4a" },
    { id: "flames", name: "Nose flames", c: "#ff7a1a" },
    { id: "skull", name: "Skull & bones", c: "#f2f2ee" },
    { id: "bolt", name: "Lightning", c: "#ffd21a" },
    { id: "checkers", name: "Checkered nose", c: "#151515" },
    { id: "raptor", name: "Eagle head", c: "#ffc21a" },
    { id: "sunburst", name: "Sunburst", c: "#ff9a1a" },
    { id: "tribal", name: "Tribal", c: "#121212" },
    { id: "tiger", name: "Tiger jaws", c: "#f08c1a" }
  ];
  C.TAIL = [
    { id: "none", name: "None" },
    { id: "star", name: "Star", c: "#f2c21b" },
    { id: "bolt", name: "Lightning bolt", c: "#ffd21a" },
    { id: "checkers", name: "Checkerboard", c: "#151515" },
    { id: "hibiscus", name: "Hibiscus", c: "#e8336b" },
    { id: "flames", name: "Tail flames", c: "#ff7a1a" },
    { id: "skull", name: "Skull", c: "#f2f2ee" },
    { id: "tribal", name: "Tribal", c: "#121212" },
    { id: "sun", name: "Sun", c: "#ff9a1a" },
    { id: "band", name: "Tail band", c: "#c8102e" },
    { id: "aloha", name: "Flowers (all over)", c: "#e8336b", body: true },
    { id: "stars", name: "Stars (all over)", c: "#f2c21b", body: true }
  ];
  C.ART_COLORS = [["auto", "Design colours", null], ["red", "Red", "#d0202a"], ["orange", "Orange", "#ff7a1a"], ["yellow", "Yellow", "#ffd21a"],
    ["green", "Green", "#2fa84a"], ["blue", "Blue", "#2f6fe0"], ["purple", "Purple", "#8a3ee0"], ["pink", "Pink", "#ff4fb0"], ["white", "White", "#f4f4f2"], ["black", "Black", "#151515"]];
  C.BURNERS = [["default", "Default", null], ["purple", "Purple", "#9b4dff"], ["blue", "Blue", "#3d8bff"], ["green", "Green", "#3dff7a"], ["red", "Red", "#ff3020"],
    ["pink", "Pink", "#ff4fd0"], ["white", "White", "#eef3ff"], ["gold", "Gold", "#ffc61a"]];
  const DEF = { nose: "none", tail: "none", art: "auto", burner: "default" };

  C.get = (id) => Object.assign({}, DEF, ((RJ.settings && RJ.settings.custom) || {})[id] || {});
  C.set = (id, patch) => {
    const all = Object.assign({}, RJ.settings.custom || {});
    all[id] = Object.assign(C.get(id), patch);
    RJ.settings.custom = all;
    RJ.saveSettings();
  };
  /** Afterburner colour as a hex number, or null for the realistic default. */
  C.burnerHex = (v) => {
    if (!v || v === "default") return null;
    if (v[0] === "#") return parseInt(v.slice(1), 16);
    const b = C.BURNERS.find((x) => x[0] === v);
    return b && b[2] ? parseInt(b[2].slice(1), 16) : null;
  };
  const artColor = (cfg, def) => { const a = C.ART_COLORS.find((x) => x[0] === cfg.art); return (a && a[2]) || def; };

  /* ---------------- canvas helpers ---------------- */
  const shade = (hex, k) => {
    const c = new THREE.Color(hex);
    if (k > 0) c.lerp(new THREE.Color(1, 1, 1), k); else c.multiplyScalar(1 + k);
    return "#" + c.getHexString();
  };
  const rnd = (s) => { const x = Math.sin(s * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const INK = "#141414";
  function poly(x, pts) { x.beginPath(); x.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) x.lineTo(pts[i][0], pts[i][1]); x.closePath(); }
  function rrect(x, X, Y, w, h, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); }
  function bez(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  }
  /** A row of teeth along a cubic lip, pointing toward (cx, cy). */
  function teeth(x, B, n, size, cx, cy, t0 = 0.05, t1 = 0.95, long = 1.5) {
    for (let i = 0; i < n; i++) {
      const t = t0 + (t1 - t0) * (i + 0.5) / n, p = bez(B[0], B[1], B[2], B[3], t), q = bez(B[0], B[1], B[2], B[3], t + 0.01);
      let tx = q[0] - p[0], ty = q[1] - p[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
      let nx = -ty, ny = tx; if (nx * (cx - p[0]) + ny * (cy - p[1]) < 0) { nx = -nx; ny = -ny; }
      const w = size * (0.85 + 0.3 * Math.sin(t * PI)), h = w * long;
      poly(x, [[p[0] - tx * w * 0.5, p[1] - ty * w * 0.5], [p[0] + tx * w * 0.5, p[1] + ty * w * 0.5], [p[0] + nx * h, p[1] + ny * h]]);
      const g = x.createLinearGradient(p[0], p[1], p[0] + nx * h, p[1] + ny * h); g.addColorStop(0, "#ffffff"); g.addColorStop(1, "#d9d6cc");
      x.fillStyle = g; x.fill(); x.strokeStyle = INK; x.lineWidth = 2.5; x.stroke();
    }
  }
  function curve(x, B) { x.moveTo(B[0][0], B[0][1]); x.bezierCurveTo(B[1][0], B[1][1], B[2][0], B[2][1], B[3][0], B[3][1]); }
  function eye(x, cx, cy, rx, ry, iris, slit) {
    x.save(); x.translate(cx, cy); x.rotate(-0.12);
    x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, TAU); x.fillStyle = "#ffffff"; x.fill();
    if (iris) { const g = x.createRadialGradient(-rx * 0.2, 0, 1, -rx * 0.2, 0, ry); g.addColorStop(0, shade(iris, 0.5)); g.addColorStop(1, iris); x.beginPath(); x.ellipse(-rx * 0.2, 0, ry * 0.95, ry * 0.95, 0, 0, TAU); x.fillStyle = g; x.fill(); }
    x.beginPath(); if (slit) x.ellipse(-rx * 0.2, 0, ry * 0.18, ry * 0.9, 0, 0, TAU); else x.arc(-rx * 0.28, 2, ry * 0.6, 0, TAU); x.fillStyle = INK; x.fill();
    x.beginPath(); x.arc(-rx * 0.42, -ry * 0.25, ry * 0.18, 0, TAU); x.fillStyle = "#ffffff"; x.fill();
    x.beginPath(); x.ellipse(0, 0, rx, ry, 0, 0, TAU); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
    // angry brow, slanting down toward the nose
    poly(x, [[-rx * 1.35, -ry * 0.55], [rx * 1.25, -ry * 1.7], [rx * 1.2, -ry * 1.15], [-rx * 1.25, -ry * 0.05]]); x.fillStyle = INK; x.fill();
    x.restore();
  }
  function hibiscus(x, cx, cy, R, col, rot) {
    for (let k = 0; k < 5; k++) {
      x.save(); x.translate(cx, cy); x.rotate(rot + k * TAU / 5);
      const g = x.createRadialGradient(0, 0, R * 0.05, 0, 0, R); g.addColorStop(0, shade(col, -0.6)); g.addColorStop(0.3, col); g.addColorStop(1, shade(col, 0.28));
      x.beginPath(); x.moveTo(0, 0);
      x.bezierCurveTo(R * 0.3, -R * 0.6, R * 0.95, -R * 0.72, R * 1.02, -R * 0.2);
      x.quadraticCurveTo(R * 0.94, -R * 0.08, R * 1.04, R * 0.04); x.quadraticCurveTo(R * 0.92, R * 0.14, R * 0.98, R * 0.28);
      x.bezierCurveTo(R * 0.85, R * 0.62, R * 0.32, R * 0.55, 0, 0);
      x.fillStyle = g; x.fill(); x.lineWidth = Math.max(1.5, R * 0.014); x.strokeStyle = shade(col, -0.45); x.stroke();
      x.globalAlpha = 0.45; x.lineWidth = Math.max(1, R * 0.012);
      for (const v of [-0.22, 0, 0.22]) { x.beginPath(); x.moveTo(R * 0.12, 0); x.quadraticCurveTo(R * 0.5, v * R * 0.6, R * 0.86, v * R * 1.2); x.stroke(); }
      x.globalAlpha = 1; x.restore();
    }
    x.beginPath(); x.arc(cx, cy, R * 0.14, 0, TAU); x.fillStyle = shade(col, -0.7); x.fill();
    // the long stamen with its pollen tip
    const a = rot + 0.55, ex = cx + Math.cos(a) * R * 0.85, ey = cy + Math.sin(a) * R * 0.85;
    x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a + 0.25) * R * 0.5, cy + Math.sin(a + 0.25) * R * 0.5, ex, ey);
    x.lineWidth = Math.max(2, R * 0.045); x.strokeStyle = "#f6e7a8"; x.stroke();
    for (let i = 0; i < 7; i++) { const b = a + (i - 3) * 0.5; x.beginPath(); x.arc(ex + Math.cos(b) * R * 0.08, ey + Math.sin(b) * R * 0.08, R * 0.035, 0, TAU); x.fillStyle = i % 2 ? "#ffd21a" : "#d0202a"; x.fill(); }
  }
  function leaf(x, cx, cy, L, ang) {
    x.save(); x.translate(cx, cy); x.rotate(ang);
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(L * 0.5, -L * 0.32, L, 0); x.quadraticCurveTo(L * 0.5, L * 0.32, 0, 0);
    const g = x.createLinearGradient(0, -L * 0.3, 0, L * 0.3); g.addColorStop(0, "#3fa34d"); g.addColorStop(1, "#1d6b2c");
    x.fillStyle = g; x.fill(); x.strokeStyle = "#174f22"; x.lineWidth = 2; x.stroke();
    x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.92, 0); x.stroke();
    x.restore();
  }
  function star(x, cx, cy, R, col, outline = true, rot = -PI / 2) {
    const pts = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? R * 0.42 : R, a = rot + i * PI / 5; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
    poly(x, pts);
    if (outline) { x.lineWidth = Math.max(2, R * 0.08); x.strokeStyle = INK; x.lineJoin = "round"; x.stroke(); }
    x.fillStyle = col; x.fill();
    if (outline) { x.globalAlpha = 0.25; x.fillStyle = "#000"; for (let i = 0; i < 10; i += 2) { const j = (i + 1) % 10; poly(x, [[cx, cy], pts[i], pts[j]]); x.fill(); } x.globalAlpha = 1; }
  }
  function skull(x, cx, cy, S, col) {
    x.lineJoin = "round";
    // crossbones behind
    for (const s of [-1, 1]) {
      x.save(); x.translate(cx, cy + S * 0.12); x.rotate(s * 0.62);
      rrect(x, -S * 0.85, -S * 0.07, S * 1.7, S * 0.14, S * 0.06);
      for (const e of [-1, 1]) { x.moveTo(e * S * 0.85 + S * 0.09, -S * 0.1); x.arc(e * S * 0.85, -S * 0.1, S * 0.09, 0, TAU); x.moveTo(e * S * 0.85 + S * 0.09, S * 0.1); x.arc(e * S * 0.85, S * 0.1, S * 0.09, 0, TAU); }
      x.lineWidth = S * 0.05; x.strokeStyle = INK; x.stroke(); x.fillStyle = col; x.fill(); x.restore();
    }
    x.beginPath(); x.ellipse(cx, cy - S * 0.12, S * 0.46, S * 0.42, 0, 0, TAU); rrect(x, cx - S * 0.27, cy + S * 0.12, S * 0.54, S * 0.3, S * 0.08);
    x.lineWidth = S * 0.05; x.strokeStyle = INK; x.stroke(); x.fillStyle = col; x.fill();
    x.beginPath(); x.ellipse(cx, cy - S * 0.12, S * 0.46, S * 0.42, 0, 0, TAU); x.fill();
    x.fillStyle = INK;
    for (const s of [-1, 1]) { x.beginPath(); x.ellipse(cx + s * S * 0.19, cy - S * 0.08, S * 0.13, S * 0.11, s * 0.3, 0, TAU); x.fill(); }
    poly(x, [[cx, cy + S * 0.04], [cx - S * 0.06, cy + S * 0.15], [cx + S * 0.06, cy + S * 0.15]]); x.fill();
    x.lineWidth = S * 0.025; x.strokeStyle = INK;
    for (let i = -2; i <= 2; i++) { x.beginPath(); x.moveTo(cx + i * S * 0.09, cy + S * 0.24); x.lineTo(cx + i * S * 0.09, cy + S * 0.4); x.stroke(); }
  }
  function blade(x, x0, y0, x1, y1, bend, w) {
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    x.beginPath(); x.moveTo(x0, y0 - w); x.quadraticCurveTo(mx, my - bend - w * 0.4, x1, y1); x.quadraticCurveTo(mx, my - bend + w * 0.9, x0, y0 + w); x.closePath(); x.fill();
  }
  /** Flame tongues growing from a base edge. dir: 1 = from the left edge to the right (nose art), -1 = up from the bottom (tail). */
  function flameTongues(x, W, H, col, n, len0, len1, vertical) {
    const path = () => {
      x.beginPath();
      for (let i = 0; i < n; i++) {
        const c = (i + 0.5) / n * (vertical ? W : H), half = (vertical ? W : H) / n * 0.62, L = len0 + (len1 - len0) * rnd(i + 3), off = (rnd(i + 11) - 0.5) * half * 1.4;
        const P = (a, b) => (vertical ? [c + b, H - a] : [a, c + b]);
        const p0 = P(0, -half), p1 = P(L * 0.45, -half * 1.3), p2 = P(L * 0.75, half * 0.2), p3 = P(L, off), p4 = P(L * 0.7, half * 0.7), p5 = P(L * 0.4, half * 1.4), p6 = P(0, half);
        x.moveTo(p0[0], p0[1]); x.bezierCurveTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1]); x.bezierCurveTo(p4[0], p4[1], p5[0], p5[1], p6[0], p6[1]);
      }
      x.lineTo(vertical ? 0 : 0, vertical ? H : 0); x.closePath();
    };
    x.lineJoin = "round"; path(); x.lineWidth = 12; x.strokeStyle = INK; x.stroke();
    const g = vertical ? x.createLinearGradient(0, H, 0, H - len1) : x.createLinearGradient(0, 0, len1, 0);
    g.addColorStop(0, "#fff6b0"); g.addColorStop(0.22, "#ffd21a"); g.addColorStop(0.55, col); g.addColorStop(1, shade(col, -0.5));
    path(); x.fillStyle = g; x.fill();
  }

  /* ---------------- the designs ----------------
   * Nose canvas (1024 x 512): x = distance back from the nose tip (0 → about 6.5 fuselage radii), y = position
   * around the fuselage: top centre line at y = 0, the side at y = 256, the belly centre line at y = 512.
   * The art is drawn as seen from the left side; the right side shows it mirrored, so it always faces forward. */
  const NOSE_DRAW = {
    shark(x, c) {
      const UP = [[24, 290], [200, 302], [400, 288], [566, 244]], LO = [[566, 244], [548, 420], [370, 528], [160, 524]];
      x.beginPath(); curve(x, UP); x.bezierCurveTo(LO[1][0], LO[1][1], LO[2][0], LO[2][1], LO[3][0], LO[3][1]); x.lineTo(40, 524); x.quadraticCurveTo(14, 400, 24, 290); x.closePath();
      const g = x.createRadialGradient(330, 430, 10, 330, 430, 330); g.addColorStop(0, shade(c, -0.8)); g.addColorStop(0.55, shade(c, -0.35)); g.addColorStop(1, c);
      x.fillStyle = g; x.fill();
      teeth(x, UP, 12, 36, 300, 470, 0.04, 0.93, 1.5);
      teeth(x, [[566, 244], [548, 420], [370, 528], [160, 524]], 10, 36, 330, 330, 0.08, 0.98, 1.4);
      x.beginPath(); curve(x, UP); x.moveTo(LO[0][0], LO[0][1]); x.bezierCurveTo(LO[1][0], LO[1][1], LO[2][0], LO[2][1], LO[3][0], LO[3][1]);
      x.lineWidth = 10; x.lineCap = "round"; x.strokeStyle = INK; x.stroke();
      // a curl at the corner of the mouth, gills and the eye
      x.beginPath(); x.arc(560, 262, 22, -PI * 0.5, PI * 0.35); x.lineWidth = 8; x.stroke();
      x.lineWidth = 7; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(700 + i * 34, 250); x.quadraticCurveTo(716 + i * 34, 320, 698 + i * 34, 392); x.stroke(); }
      eye(x, 610, 168, 46, 27, null, false);
    },
    hibiscus(x, c) {
      leaf(x, 300, 300, 230, 2.6); leaf(x, 520, 230, 260, -0.5); leaf(x, 640, 360, 190, 0.45);
      hibiscus(x, 400, 268, 175, c, 0.3);
      hibiscus(x, 700, 400, 95, shade(c, 0.15), 1.4);
      hibiscus(x, 680, 120, 80, shade(c, -0.1), 0.8);
    },
    dragon(x, c) {
      // scaly head with a spiky frill along its back edge
      const head = () => { x.beginPath(); x.moveTo(0, -4); x.lineTo(610, -4); for (let i = 0; i <= 8; i++) { const y = i * 66; x.lineTo(640 + 30 * Math.sin(i * 1.7), y); x.lineTo(735 + 25 * rnd(i), y + 33); } x.lineTo(600, 520); x.lineTo(0, 520); x.closePath(); };
      head(); const g = x.createLinearGradient(0, 0, 0, 512); g.addColorStop(0, shade(c, -0.25)); g.addColorStop(0.55, c); g.addColorStop(1, shade(c, 0.35)); x.fillStyle = g; x.fill();
      x.save(); head(); x.clip(); x.strokeStyle = shade(c, -0.5); x.lineWidth = 3;
      for (let r = 0; r < 16; r++) for (let k = 0; k < 18; k++) { const sx = k * 44 + (r % 2) * 22, sy = r * 34; x.beginPath(); x.arc(sx, sy, 22, 0.15 * PI, 0.85 * PI); x.stroke(); }
      x.restore(); head(); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
      // snarling mouth with fangs
      x.beginPath(); x.moveTo(20, 296); x.quadraticCurveTo(250, 318, 478, 292); x.lineTo(510, 308); x.quadraticCurveTo(250, 372, 20, 350); x.closePath();
      x.fillStyle = "#7a0c10"; x.fill(); x.lineWidth = 7; x.strokeStyle = INK; x.stroke();
      for (let i = 0; i < 9; i++) { const fx = 50 + i * 48, lg = i % 3 === 1 ? 46 : 28, y0 = 300 + Math.sin(fx / 480 * PI) * 14;
        poly(x, [[fx - 11, y0], [fx + 11, y0], [fx + 2, y0 + lg]]); x.fillStyle = "#fffdf2"; x.fill(); x.lineWidth = 2.5; x.stroke();
        const y1 = 350 - Math.sin(fx / 480 * PI) * 4 - 6; poly(x, [[fx + 13, y1 + 6], [fx + 33, y1 + 6], [fx + 22, y1 - (i % 3 === 2 ? 40 : 22)]]); x.fill(); x.stroke(); }
      x.beginPath(); x.ellipse(72, 252, 20, 9, -0.3, 0, TAU); x.fillStyle = INK; x.fill();
      eye(x, 470, 180, 50, 30, "#ffb21a", true);
      x.fillStyle = shade(c, -0.6); for (let i = 0; i < 3; i++) poly(x, [[430 + i * 60, 110 - i * 6], [470 + i * 60, 40 - i * 10], [470 + i * 60, 105 - i * 6]]), x.fill();
    },
    flames(x, c) { flameTongues(x, 1024, 512, c, 8, 430, 860, false); },
    skull(x, c) { skull(x, 420, 250, 230, c); },
    bolt(x, c) {
      const P = [[0, 222], [262, 192], [238, 238], [514, 200], [490, 262], [920, 252], [470, 304], [494, 254], [220, 290], [244, 244], [0, 282]];
      x.lineJoin = "miter"; x.shadowColor = c; x.shadowBlur = 30; poly(x, P); x.lineWidth = 12; x.strokeStyle = INK; x.stroke(); x.shadowBlur = 0;
      const g = x.createLinearGradient(0, 180, 0, 310); g.addColorStop(0, shade(c, 0.6)); g.addColorStop(0.5, c); g.addColorStop(1, shade(c, -0.25));
      x.fillStyle = g; x.fill();
      const B = [[514, 205], [640, 150], [626, 172], [760, 104], [700, 172], [716, 152], [540, 224]];
      poly(x, B); x.lineWidth = 7; x.stroke(); x.fill();
    },
    checkers(x, c) {
      const s = 64;
      for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? c : "#f4f4f2"; x.fillRect(i * s, j * s, s, s); }
      x.fillStyle = c; x.fillRect(384, 0, 18, 512); x.fillStyle = "#f4f4f2"; x.fillRect(402, 0, 10, 512);
    },
    raptor(x, c) {
      const head = () => { x.beginPath(); x.moveTo(0, -4); x.lineTo(560, -4); for (let i = 0; i <= 10; i++) { const y = i * 52; x.lineTo(560 + (i % 2 ? 70 : 0) + 20 * rnd(i), y); } x.lineTo(520, 520); x.lineTo(0, 520); x.closePath(); };
      head(); x.fillStyle = "#f6f4ee"; x.fill();
      x.save(); head(); x.clip(); x.strokeStyle = "#b9b6ad"; x.lineWidth = 3;
      for (let r = 0; r < 12; r++) for (let k = 0; k < 14; k++) { const fx = k * 46 + (r % 2) * 23, fy = r * 46; x.beginPath(); x.moveTo(fx, fy); x.quadraticCurveTo(fx + 22, fy + 10, fx + 34, fy + 30); x.stroke(); }
      x.restore(); head(); x.lineWidth = 5; x.strokeStyle = "#8d8a82"; x.stroke();
      // hooked beak over the nose tip
      x.beginPath(); x.moveTo(310, 228); x.quadraticCurveTo(70, 196, 6, 340); x.quadraticCurveTo(60, 304, 120, 320); x.lineTo(330, 320); x.closePath();
      const g = x.createLinearGradient(0, 200, 0, 330); g.addColorStop(0, shade(c, 0.35)); g.addColorStop(1, shade(c, -0.25));
      x.fillStyle = g; x.fill(); x.lineWidth = 6; x.strokeStyle = INK; x.stroke();
      x.beginPath(); x.moveTo(118, 330); x.quadraticCurveTo(220, 392, 330, 330); x.closePath(); x.fillStyle = shade(c, -0.2); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(120, 324); x.lineTo(332, 324); x.quadraticCurveTo(352, 322, 356, 300); x.lineWidth = 6; x.stroke();
      x.beginPath(); x.ellipse(70, 262, 14, 7, -0.4, 0, TAU); x.fillStyle = INK; x.fill();
      eye(x, 400, 210, 34, 24, "#ffc21a", false);
    },
    sunburst(x, c) {
      const ox = -80, oy = 256;
      for (let i = 0; i < 20; i++) { const a0 = -PI / 2 + i * PI / 19, a1 = a0 + PI / 38; poly(x, [[ox, oy], [ox + Math.cos(a0) * 1400, oy + Math.sin(a0) * 1400], [ox + Math.cos(a1) * 1400, oy + Math.sin(a1) * 1400]]); x.fillStyle = c; x.fill(); }
      x.globalCompositeOperation = "destination-in";
      const g = x.createRadialGradient(ox, oy, 0, ox, oy, 820); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.55, "rgba(0,0,0,1)"); g.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = g; x.fillRect(0, 0, 1024, 512); x.globalCompositeOperation = "source-over";
      const s = x.createRadialGradient(ox, oy, 0, ox, oy, 280); s.addColorStop(0, "#fff3a0"); s.addColorStop(0.7, "#ffd21a"); s.addColorStop(1, shade(c, -0.1));
      x.beginPath(); x.arc(ox, oy, 270, 0, TAU); x.fillStyle = s; x.fill(); x.lineWidth = 8; x.strokeStyle = shade(c, -0.5); x.stroke();
    },
    tribal(x, c) {
      x.fillStyle = c;
      blade(x, 0, 250, 720, 150, 80, 36); blade(x, 30, 300, 660, 390, -70, 28);
      blade(x, 250, 232, 560, 70, 60, 20); blade(x, 290, 314, 540, 470, -60, 18);
      blade(x, 470, 200, 640, 40, 30, 12); blade(x, 470, 330, 620, 490, -30, 11);
    },
    tiger(x, c) {
      // striped orange cheeks, white jaw and a toothy snarl
      x.fillStyle = c; x.fillRect(0, 0, 660, 300);
      x.fillStyle = "#f8f3e6"; x.beginPath(); x.moveTo(0, 300); x.lineTo(640, 300); x.quadraticCurveTo(660, 420, 560, 520); x.lineTo(0, 520); x.closePath(); x.fill();
      x.fillStyle = INK;
      for (let i = 0; i < 7; i++) { const sx = 120 + i * 80; poly(x, [[sx, -4], [sx + 34, -4], [sx + 10 + rnd(i) * 30, 120 + rnd(i + 4) * 90], [sx - 6, 40]]); x.fill(); }
      for (let i = 0; i < 4; i++) { const sx = 640 - i * 6; poly(x, [[sx, 30 + i * 70], [sx + 40, 40 + i * 70], [sx - 90 - rnd(i) * 40, 62 + i * 70]]); x.fill(); }
      // fade the back edge
      x.globalCompositeOperation = "destination-in"; const fg = x.createLinearGradient(560, 0, 700, 0); fg.addColorStop(0, "rgba(0,0,0,1)"); fg.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = fg; x.fillRect(0, 0, 1024, 512); x.globalCompositeOperation = "source-over";
      const UP = [[24, 300], [180, 316], [360, 300], [470, 270]], LO = [[470, 270], [450, 380], [320, 430], [120, 420]];
      x.beginPath(); curve(x, UP); x.bezierCurveTo(LO[1][0], LO[1][1], LO[2][0], LO[2][1], LO[3][0], LO[3][1]); x.quadraticCurveTo(30, 400, 24, 300); x.closePath();
      x.fillStyle = "#6a0a12"; x.fill(); x.lineWidth = 9; x.strokeStyle = INK; x.stroke();
      teeth(x, UP, 8, 30, 260, 400, 0.08, 0.9, 1.2); teeth(x, LO, 7, 30, 260, 320, 0.1, 0.92, 1.1);
      for (const [fx, fy, d] of [[110, 312, 1], [380, 300, 1]]) { poly(x, [[fx - 14, fy], [fx + 14, fy], [fx, fy + 70 * d]]); x.fillStyle = "#fff"; x.fill(); x.lineWidth = 3; x.stroke(); }
      eye(x, 520, 170, 44, 28, "#ffcf3a", false);
    }
  };
  /* Tail canvas (512 x 512) spans the fin(s): x from the fin's leading edge (0) to its trailing edge (512), y from
   * the fin tip (0) to its root on the fuselage (512). Swept fins fill the back and the top, so art sits right of centre. */
  const TAIL_DRAW = {
    star(x, c) { star(x, 300, 250, 170, c); },
    bolt(x, c) {
      const P = [[250, 20], [420, 20], [330, 200], [430, 200], [180, 500], [260, 270], [160, 270]];
      x.lineJoin = "miter"; poly(x, P); x.lineWidth = 12; x.strokeStyle = INK; x.stroke(); x.fillStyle = c; x.fill();
    },
    checkers(x, c) { const s = 64; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { x.fillStyle = (i + j) % 2 ? c : "#f4f4f2"; x.fillRect(i * s, j * s, s, s); } },
    hibiscus(x, c) { leaf(x, 250, 330, 190, 2.3); leaf(x, 330, 280, 200, -0.2); hibiscus(x, 300, 240, 165, c, 0.4); },
    flames(x, c) { flameTongues(x, 512, 512, c, 6, 220, 430, true); },
    skull(x, c) { skull(x, 300, 240, 190, c); },
    tribal(x, c) { x.fillStyle = c; blade(x, 120, 480, 430, 40, 70, 30); blade(x, 240, 500, 500, 200, 50, 22); blade(x, 60, 470, 200, 120, 40, 18); },
    sun(x, c) {
      for (let i = 0; i < 14; i++) { const a = i * TAU / 14, b = a + TAU / 28; poly(x, [[300 + Math.cos(a) * 120, 250 + Math.sin(a) * 120], [300 + Math.cos(a + TAU / 56) * 215, 250 + Math.sin(a + TAU / 56) * 215], [300 + Math.cos(b) * 120, 250 + Math.sin(b) * 120]]); x.fillStyle = shade(c, -0.15); x.fill(); }
      const g = x.createRadialGradient(280, 230, 10, 300, 250, 125); g.addColorStop(0, "#fff3a0"); g.addColorStop(1, c);
      x.beginPath(); x.arc(300, 250, 118, 0, TAU); x.fillStyle = g; x.fill(); x.lineWidth = 8; x.strokeStyle = INK; x.stroke();
    },
    band(x, c) {
      poly(x, [[0, 300], [512, 110], [512, 230], [0, 420]]); x.fillStyle = c; x.fill();
      x.lineWidth = 12; x.strokeStyle = "#f4f4f2"; x.beginPath(); x.moveTo(0, 282); x.lineTo(512, 92); x.moveTo(0, 438); x.lineTo(512, 248); x.stroke();
    },
    // all-over tiles (repeat across the airframe)
    aloha(x, c) {
      for (let i = 0; i < 9; i++) {
        const fx = rnd(i * 3 + 1) * 512, fy = rnd(i * 3 + 2) * 512, R = 38 + rnd(i * 7) * 30, col = i % 3 === 0 ? "#ffd21a" : i % 3 === 1 ? c : "#f4f4f2";
        for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) { leaf(x, fx + ox, fy + oy, R * 1.5, rnd(i) * TAU); hibiscus(x, fx + ox, fy + oy, R, col, rnd(i + 5) * TAU); }
      }
    },
    stars(x, c) {
      for (let i = 0; i < 18; i++) {
        const fx = rnd(i * 5 + 1) * 512, fy = rnd(i * 5 + 2) * 512, R = 10 + rnd(i * 5 + 3) * 26;
        for (const ox of [-512, 0, 512]) for (const oy of [-512, 0, 512]) star(x, fx + ox, fy + oy, R, c, R > 20, rnd(i) * TAU);
      }
    }
  };

  /* ---------------- textures (cached by design + colour) ---------------- */
  const texCache = new Map();
  function canvasFor(kind, id, col) {
    const k = kind + ":" + id + ":" + col;
    if (texCache.has(k)) return texCache.get(k);
    const c = document.createElement("canvas");
    c.width = kind === "nose" ? 1024 : 512; c.height = 512;
    const x = c.getContext("2d");
    (kind === "nose" ? NOSE_DRAW : TAIL_DRAW)[id](x, col);
    if (kind === "nose") { // keep the very nose tip and the canvas edges clear, so clamped samples stay transparent
      x.clearRect(0, 0, 4, 512); x.clearRect(1020, 0, 4, 512);
    } else if (!TAIL_FIND(id).body) { x.clearRect(0, 0, 512, 3); x.clearRect(0, 509, 512, 3); x.clearRect(0, 0, 3, 512); x.clearRect(509, 0, 3, 512); }
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    if (kind === "tail" && TAIL_FIND(id).body) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    else t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    const rec = { canvas: c, tex: t };
    texCache.set(k, rec);
    return rec;
  }
  const NOSE_FIND = (id) => C.NOSE.find((d) => d.id === id) || C.NOSE[0];
  const TAIL_FIND = (id) => C.TAIL.find((d) => d.id === id) || C.TAIL[0];
  let blankTex = null;
  const blank = () => {
    if (blankTex) return blankTex;
    blankTex = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); blankTex.needsUpdate = true;
    return blankTex;
  };

  /* ---------------- shader ---------------- */
  const V_DECL = (C.V_DECL = "attribute vec3 rjDP; attribute vec3 rjDN; attribute vec4 rjDA; varying vec3 vRjDP; varying vec3 vRjDN; varying vec4 vRjDA;");
  const V_MAIN = (C.V_MAIN = "vRjDP = rjDP; vRjDN = rjDN; vRjDA = rjDA;");
  const V_FRAG = (C.V_FRAG = "varying vec3 vRjDP; varying vec3 vRjDN; varying vec4 vRjDA;"); // shared with paint.js
  const F_DECL = "uniform sampler2D rjNoseT; uniform sampler2D rjTailT; uniform sampler2D rjBodyT; uniform vec4 rjDecOn; uniform vec4 rjFin; uniform float rjBodyS;";
  // samples are taken outside any branch (mip-mapped lookups need their derivatives) and masked instead
  const F_CODE = (gltf) => [
    "{",
    "  vec3 rjN = normalize(vRjDN); vec3 rjC = diffuseColor.rgb;",
    gltf === "paint" ? "  float rjOk = rjPMask;" : gltf ? "  float rjOk = smoothstep(0.008, 0.03, dot(rjC, vec3(0.3, 0.59, 0.11)));" : "  float rjOk = 1.0;", // tyres, intakes and black trim stay bare
    "  vec4 rjBa = texture2D(rjBodyT, vec2(vRjDP.z, vRjDP.y) / rjBodyS);",
    "  vec4 rjBb = texture2D(rjBodyT, vec2(vRjDP.x, vRjDP.z) / rjBodyS + 0.37);",
    "  rjC = mix(rjC, rjBa.rgb, rjBa.a * smoothstep(0.45, 0.75, abs(rjN.x)) * rjDecOn.z * rjOk);",
    "  rjC = mix(rjC, rjBb.rgb, rjBb.a * smoothstep(0.45, 0.75, abs(rjN.y)) * rjDecOn.z * rjOk);",
    "  vec4 rjNs = texture2D(rjNoseT, clamp(vRjDA.xy, 0.0, 1.0));",
    "  float rjNk = rjNs.a * step(0.0, vRjDA.x) * step(vRjDA.x, 1.0) * smoothstep(0.1, 0.3, vRjDA.w) * smoothstep(0.55, 0.75, vRjDA.z) * (1.0 - smoothstep(1.35, 1.6, vRjDA.z));",
    "  rjC = mix(rjC, rjNs.rgb, rjNk * rjDecOn.x * rjOk);",
    "  vec2 rjQ = vec2((vRjDP.z - rjFin.x) / (rjFin.y - rjFin.x), (vRjDP.y - rjFin.z) / (rjFin.w - rjFin.z));",
    "  vec4 rjTs = texture2D(rjTailT, clamp(rjQ, 0.0, 1.0));",
    "  float rjTk = rjTs.a * step(0.0, rjQ.x) * step(rjQ.x, 1.0) * step(0.0, rjQ.y) * step(rjQ.y, 1.0) * smoothstep(0.3, 0.6, abs(rjN.x));",
    "  rjC = mix(rjC, rjTs.rgb, rjTk * rjDecOn.y * rjOk);",
    "  diffuseColor.rgb = rjC;",
    "}"
  ].join("\n");
  /** Patch a standard-material shader. proc: the procedural airframe's panelized paint (aircraft.js), whose PANEL_CODE
   * carries a marker right after the paint design so the art goes on before panel lines and grime. */
  C.inject = function (sh, U, proc) {
    Object.assign(sh.uniforms, U);
    const has = sh.vertexShader.indexOf("vRjDP") >= 0; // the paint shop already passes the coordinates on
    if (!has) sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\n" + V_DECL).replace("#include <begin_vertex>", "#include <begin_vertex>\n" + V_MAIN);
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\n" + (has ? "" : V_FRAG + "\n") + F_DECL);
    if (sh.fragmentShader.indexOf("// RJ_DECAL_HERE") >= 0) sh.fragmentShader = sh.fragmentShader.replace("// RJ_DECAL_HERE", F_CODE(proc ? false : "paint"));
    else sh.fragmentShader = sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n" + F_CODE(!proc));
  };

  /* ---------------- geometry: bake airframe-space coordinates ---------------- */
  const geoInfo = (C._info = new Map()); // bake key -> measured nose profile and fin box (the same model always measures the same)
  function gather(g, meshes) {
    g.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(g.matrixWorld).invert(), v = new THREE.Vector3(), n = new THREE.Vector3();
    const recs = [];
    for (const m of meshes) {
      const geo = m.geometry, pos = geo.attributes.position, nrm = geo.attributes.normal;
      if (!pos || !nrm) continue;
      const M4 = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld), N3 = new THREE.Matrix3().getNormalMatrix(M4);
      const P = new Float32Array(pos.count * 3), N = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(M4); n.fromBufferAttribute(nrm, i).applyMatrix3(N3).normalize();
        P[i * 3] = v.x; P[i * 3 + 1] = v.y; P[i * 3 + 2] = v.z; N[i * 3] = n.x; N[i * 3 + 1] = n.y; N[i * 3 + 2] = n.z;
      }
      recs.push({ m, P, N });
    }
    return recs;
  }
  /** Measure the nose: centre height, half-height and half-width of the fuselage, slice by slice. */
  const INSIDE = /interior|cockpit|gun|barrel|seat|pilot|hud|instrument|panel_?in/i;
  function measure(all, dims, cockpit) {
    // the cockpit tub, seat and gun barrels would throw the outline off: measure the outer skin only
    const recs = all.filter((r) => !INSIDE.test(r.m.name || "") && !(Array.isArray(r.m.material) ? r.m.material : [r.m.material]).some((mt) => INSIDE.test(mt.name || "")));
    if (!recs.length) recs.push(...all);
    let minZ = Infinity, maxZ = -Infinity, maxY = -Infinity, maxX = 0;
    for (const r of recs) for (let i = 0; i < r.P.length; i += 3) { const z = r.P[i + 2]; if (z < minZ) minZ = z; if (z > maxZ) maxZ = z; if (r.P[i + 1] > maxY) maxY = r.P[i + 1]; maxX = Math.max(maxX, Math.abs(r.P[i])); }
    const len = Math.max(1, maxZ - minZ), NS = 36, zSpan = len * 0.5, xCap = Math.max(0.6, (dims && dims.span ? dims.span : maxX * 2) * 0.16);
    const sl = (z) => Math.min(NS - 1, Math.max(0, Math.floor((z - minZ) / zSpan * NS)));
    const ax = new Float32Array(NS);
    for (const r of recs) for (let i = 0; i < r.P.length; i += 3) { const z = r.P[i + 2]; if (z > minZ + zSpan) continue; const x = Math.abs(r.P[i]); if (x < xCap) { const s = sl(z); if (x > ax[s]) ax[s] = x; } }
    const y0 = new Float32Array(NS).fill(Infinity), y1 = new Float32Array(NS).fill(-Infinity);
    for (const r of recs) for (let i = 0; i < r.P.length; i += 3) { const z = r.P[i + 2]; if (z > minZ + zSpan) continue; const s = sl(z); if (Math.abs(r.P[i]) <= Math.max(0.05, ax[s] * 0.35)) { const y = r.P[i + 1]; if (y < y0[s]) y0[s] = y; if (y > y1[s]) y1[s] = y; } }
    const cy = new Float32Array(NS), ry = new Float32Array(NS), rx = new Float32Array(NS), ok = [];
    for (let s = 0; s < NS; s++) { ok[s] = y1[s] > y0[s]; if (ok[s]) { cy[s] = (y0[s] + y1[s]) / 2; ry[s] = Math.max(0.02, (y1[s] - y0[s]) / 2); } }
    for (const r of recs) for (let i = 0; i < r.P.length; i += 3) { const z = r.P[i + 2]; if (z > minZ + zSpan) continue; const s = sl(z); if (!ok[s]) continue; const x = Math.abs(r.P[i]); if (x < xCap && Math.abs(r.P[i + 1] - cy[s]) < ry[s] * 0.5 && x > rx[s]) rx[s] = x; }
    // fill gaps from the neighbours, keep the half-width sensible, then smooth along the nose
    for (let s = 0; s < NS; s++) if (!ok[s]) { let a = s - 1, b = s + 1; while (a >= 0 && !ok[a]) a--; while (b < NS && !ok[b]) b++; const A = a >= 0 ? a : b, B = b < NS ? b : a; if (A >= 0 && A < NS && ok[A]) { cy[s] = (cy[A] + cy[B]) / 2; ry[s] = (ry[A] + ry[B]) / 2; rx[s] = (rx[A] + rx[B]) / 2; } else { cy[s] = 0; ry[s] = 0.5; rx[s] = 0.5; } }
    for (let s = 0; s < NS; s++) rx[s] = Math.min(Math.max(rx[s] || ry[s], ry[s] * 0.55), ry[s] * 1.8);
    // the art ends ahead of the canopy: from there back the open cockpit, canopy rails and intakes make the outline
    // jumpy, so the nose's outline is held. In front of it the nose only grows (gun muzzles and probes can't pinch it).
    const zc = cockpit && cockpit.z > minZ + len * 0.06 && cockpit.z < minZ + len * 0.6 ? cockpit.z : minZ + len * 0.3;
    const hold = Math.max(2, sl(minZ + (zc - minZ) * 0.85));
    for (let s = hold + 1; s < NS; s++) { cy[s] = cy[hold]; ry[s] = ry[hold]; rx[s] = rx[hold]; }
    for (let s = 1; s <= hold; s++) { ry[s] = Math.max(ry[s], ry[s - 1]); rx[s] = Math.max(rx[s], rx[s - 1]); }
    const med = (a) => { const o = Float32Array.from(a); for (let s = 2; s < NS - 2; s++) o[s] = [a[s - 2], a[s - 1], a[s], a[s + 1], a[s + 2]].sort((p, q) => p - q)[2]; return o; };
    const sm = (a) => { const o = Float32Array.from(a); for (let s = 1; s < NS - 1; s++) o[s] = (a[s - 1] + a[s] * 2 + a[s + 1]) / 4; return o; };
    const CY = sm(sm(med(cy))), RY = sm(ry), RX = sm(rx);
    let Rmax = 0; for (let s = 0; s < NS * 0.6; s++) Rmax = Math.max(Rmax, (RX[s] + RY[s]) / 2);
    let z0 = minZ; for (let s = 0; s < NS; s++) if ((RX[s] + RY[s]) / 2 > Rmax * 0.3) { z0 = minZ + (s / NS) * zSpan; break; }
    let Rm = 0, cnt = 0; for (let s = 0; s < NS; s++) { const z = minZ + ((s + 0.5) / NS) * zSpan; if (z > minZ + len * 0.08 && z < minZ + len * 0.24) { Rm += (RX[s] + RY[s]) / 2; cnt++; } }
    Rm = cnt ? Rm / cnt : Rmax;
    const Lr = Math.min(len * 0.42, Math.max(len * 0.12, Math.max(Rm * 4.5, (zc - z0) * 0.95)));
    // fin(s): vertical surfaces standing above the rear fuselage's spine (measured along the centre line, so twin
    // fins, engine nacelles and the horizontal tail don't raise it)
    const half = Math.max(0.3, RX[NS - 1]), spineYs = [], vert = [];
    for (const r of recs) for (let i = 0; i < r.P.length; i += 3) {
      const z = r.P[i + 2]; if (z < minZ + len * 0.55) continue;
      if (r.N[i + 1] > 0.7 && Math.abs(r.P[i]) < half * 0.6) spineYs.push(r.P[i + 1]);
      if (Math.abs(r.N[i]) > 0.7) vert.push(r.P[i + 1], z);
    }
    spineYs.sort((p, q) => p - q);
    const spine = spineYs.length ? spineYs[Math.floor(spineYs.length * 0.5)] : CY[NS - 1] + RY[NS - 1];
    const fy = []; for (let k = 0; k < vert.length; k += 2) if (vert[k] > spine + 0.05) fy.push(vert[k]);
    fy.sort((p, q) => p - q);
    const fy1 = fy.length ? fy[Math.floor(fy.length * 0.995)] : spine, fh = fy1 - spine;
    // its chord from the top of the fin only (nacelles, canopy rails and the razorback stay below that), widened
    // forward for the longer root of a swept fin
    const fz = []; for (let k = 0; k < vert.length; k += 2) if (vert[k] > spine + fh * 0.72 && vert[k] < fy1 - fh * 0.03) fz.push(vert[k + 1]);
    fz.sort((p, q) => p - q);
    const few = fz.length < 60, za = fz.length ? fz[few ? 0 : Math.floor(fz.length * 0.01)] : 0, zb = fz.length ? fz[few ? fz.length - 1 : Math.floor(fz.length * 0.99)] : 0;
    const fin = fh > len * 0.05 && fz.length >= 3 && zb - za > len * 0.03 ? [za - (zb - za) * 0.45, zb, spine, fy1] : null;
    const dbg = { spine, fy1, nv: vert.length / 2, nfz: fz.length };
    return { minZ, len, zSpan, NS, CY, RY, RX, z0, Lr, fin, dbg };
  }
  function writeAttrs(recs, info, key) {
    const { minZ, zSpan, NS, CY, RY, RX, z0, Lr } = info;
    for (const r of recs) {
      const geo = r.m.geometry, n = r.P.length / 3, A = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) {
        const x = r.P[i * 3], y = r.P[i * 3 + 1], z = r.P[i * 3 + 2];
        const f = Math.min(NS - 1.001, Math.max(0, (z - minZ) / zSpan * NS - 0.5)), s0 = Math.floor(f), t = f - s0, s1 = Math.min(NS - 1, s0 + 1);
        const cy = CY[s0] + (CY[s1] - CY[s0]) * t, ry = RY[s0] + (RY[s1] - RY[s0]) * t, rx = RX[s0] + (RX[s1] - RX[s0]) * t;
        const X = Math.abs(x) / rx, Y = (y - cy) / ry, rr = Math.hypot(X, Y);
        let gx = X / rx, gy = Y / ry; const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
        A[i * 4] = (z - z0) / Lr;
        A[i * 4 + 1] = Math.atan2(Y, X) / PI + 0.5;      // 0 belly centre line, 0.5 the side, 1 the spine
        A[i * 4 + 2] = rr;
        A[i * 4 + 3] = r.N[i * 3] * Math.sign(x || 1) * gx + r.N[i * 3 + 1] * gy; // 1 = facing straight out of the fuselage
      }
      geo.setAttribute("rjDP", new THREE.BufferAttribute(r.P, 3));
      geo.setAttribute("rjDN", new THREE.BufferAttribute(r.N, 3));
      geo.setAttribute("rjDA", new THREE.BufferAttribute(A, 4));
      geo.userData.rjDecKey = key;
    }
  }
  /** Bake coordinates onto meshes; returns the measured info (cached per model). */
  function bake(g, meshes, key) {
    // one geometry drawn by several meshes (mirrored or repeated parts): each copy needs its own coordinates
    const used = new Set();
    for (const m of meshes) { if (used.has(m.geometry)) { m.geometry = m.geometry.clone(); m.geometry.userData = {}; } used.add(m.geometry); }
    const todo = meshes.filter((m) => !(m.geometry.userData.rjDecKey === key && m.geometry.attributes.rjDA));
    let info = geoInfo.get(key);
    if (!todo.length && info) return info;
    const recs = gather(g, info ? todo : meshes);
    if (!info) { info = measure(recs.filter((r) => !r.m.userData.rjHinged), g.userData.dims, g.userData.cockpit); geoInfo.set(key, info); }
    writeAttrs(recs.filter((r) => todo.indexOf(r.m) >= 0 || !r.m.geometry.attributes.rjDA || r.m.geometry.userData.rjDecKey !== key), info, key);
    return info;
  }
  function uniformsFor(cfg, info, dims) {
    const N = NOSE_FIND(cfg.nose), T = TAIL_FIND(cfg.tail);
    const noseOn = N.id !== "none", tailOn = T.id !== "none" && !T.body && !!info.fin, bodyOn = T.id !== "none" && !!T.body;
    return {
      rjNoseT: { value: noseOn ? canvasFor("nose", N.id, artColor(cfg, N.c)).tex : blank() },
      rjTailT: { value: tailOn ? canvasFor("tail", T.id, artColor(cfg, T.c)).tex : blank() },
      rjBodyT: { value: bodyOn ? canvasFor("tail", T.id, artColor(cfg, T.c)).tex : blank() },
      rjDecOn: { value: new THREE.Vector4(noseOn ? 1 : 0, tailOn ? 1 : 0, bodyOn ? 1 : 0, 0) },
      rjFin: { value: new THREE.Vector4(...(info.fin || [0, 1, 0, 1])) },
      rjBodyS: { value: Math.min(6, Math.max(2.2, ((dims && dims.len) || 15) * 0.2)) }
    };
  }
  const hasArt = (cfg) => cfg.nose !== "none" || cfg.tail !== "none";

  /* ---------------- applying to a jet ---------------- */
  /** Your jet: paint art onto the procedural airframe now, on the glTF skin when it arrives (models.js calls
   * C.gltf), and colour the afterburner. cfg defaults to the saved choice for this jet. */
  C.apply = function (g, id, cfg) {
    cfg = cfg || C.get(id);
    g.userData.rjCustom = cfg;
    C.burner(g, C.burnerHex(cfg.burner));
    if (!hasArt(cfg)) return;
    try {
      const M = g.userData.materials || {}, mats = new Set([M.body, M.trim, M.facet].filter(Boolean));
      const meshes = []; g.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && mats.has(o.material)) meshes.push(o); });
      if (!meshes.length) return;
      const info = bake(g, meshes, "proc:" + id + ":" + Math.round(((g.userData.dims || {}).len || 0) * 100));
      const U = uniformsFor(cfg, info, g.userData.dims);
      for (const m of mats) {
        m.userData.rjDec = U;
        if (!m.userData.rjDecKeyed) { const pk = m.customProgramCacheKey; m.customProgramCacheKey = () => (pk ? pk.call(m) : "") + "|rjDecal-proc"; m.userData.rjDecKeyed = true; }
        m.needsUpdate = true;
      }
    } catch (e) { console.warn("custom art skipped on the procedural airframe", e && e.message); }
  };
  const METAL = /metal|chrome|engine|nozzle|exhaust|steel|titan|burner|glass|canopy|window|light|lamp|pilot|seat|tire|tyre|wheel|rubber|interior|cockpit|instrument|hud/i;
  const paintable = (mt) => mt && mt.isMeshStandardMaterial && !mt.userData.rjGlass && !(mt.transparent && mt.opacity < 0.9) && !METAL.test(mt.name || "") && !(mt.emissive && mt.emissive.getHex() > 0x202020 && !mt.map);
  C.paintable = paintable;
  /** The visible painted parts of a detailed model. */
  C.artMeshes = function (holder, g) {
    const meshes = [], look = (root) => root.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || meshes.indexOf(o) >= 0) return;
      for (let q = o; q && q !== root; q = q.parent) if (!q.visible) return;
      const ms = Array.isArray(o.material) ? o.material : [o.material];
      if (ms.some(paintable)) meshes.push(o);
    });
    look(holder);
    // tails, flaps, rudders and swing wings hang on their own hinges beside the model (models.js)
    const U = (g && g.userData) || {}, own = new Set(Object.values(U.materials || {}));
    if (g) for (const c of g.children) if (c !== holder && c.visible && !c.userData.rjGear) c.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !own.has(o.material) && o.material.userData && o.material.userData.rjPBR && meshes.indexOf(o) < 0 && paintable(o.material)) { let v = true; for (let q = o; q && q !== g; q = q.parent) if (!q.visible) v = false; if (v) { o.userData.rjHinged = true; meshes.push(o); } } });
    return meshes;
  };
  C.bakeModel = (g, meshes, id) => bake(g, meshes, "gltf:" + id + ":" + Math.round(((g.userData.dims || {}).len || 0) * 100));
  /** The glTF skin arrived (models.js, Mo.apply): bake its coordinates and give its painted materials the art. */
  C.gltf = function (g, holder, id) {
    const cfg = g.userData.rjCustom;
    if (!cfg || !hasArt(cfg)) return;
    const meshes = C.artMeshes(holder, g);
    if (!meshes.length) return;
    const info = C.bakeModel(g, meshes, id);
    const U = uniformsFor(cfg, info, g.userData.dims), swap = new Map();
    const deco = (mt) => {
      if (!paintable(mt)) return mt;
      if (swap.has(mt)) return swap.get(mt);
      const m = mt.clone();
      m.userData = Object.assign({}, mt.userData, { rjDecal: true });
      const prev = mt.onBeforeCompile, prevKey = mt.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) { if (prev) prev.call(mt, sh, r); C.inject(sh, U, false); };
      m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(mt) : "") + "|rjDecal"; };
      swap.set(mt, m);
      return m;
    };
    const all = [];
    for (const o of meshes) { o.material = Array.isArray(o.material) ? o.material.map(deco) : deco(o.material); }
    for (const m of swap.values()) all.push(m);
    if (RJ.lighting && RJ.lighting.track && all.length) RJ.lighting.track(all);
  };

  /* ---------------- afterburner colour ---------------- */
  let neutralHalo = null;
  function haloWhite() {
    if (neutralHalo) return neutralHalo;
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.18, "rgba(255,255,255,0.75)"); gr.addColorStop(0.5, "rgba(255,255,255,0.22)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    return (neutralHalo = new THREE.CanvasTexture(c));
  }
  /** Tint a jet's exhaust: the flame shader (envelope, core, Mach diamonds, flame-holder ring, heat shimmer), the
   * glow disc, the bloom halo and (via userData.burner, read by main.js) the afterburner light. null = default. */
  C.burner = function (g, hex) {
    const U = g.userData;
    U.burner = hex == null ? null : hex;
    if (hex == null) return; // freshly built jets already carry the default exhaust
    const col = new THREE.Color(hex), hot = col.clone().lerp(new THREE.Color(1, 1, 1), 0.5);
    for (const f of U.flames || []) {
      if (f.rocket) continue;
      for (const mat of [f.mat, f.coreMat]) {
        if (!mat || !mat.uniforms) continue;
        const u = mat.uniforms;
        if (u.mid) u.mid.value.copy(col);
        if (u.hot) u.hot.value.copy(hot);
        if (u.tint) u.tint.value.copy(col);
        if (u.tintK) u.tintK.value = 1;
      }
      if (f.glow) f.glow.material.color.copy(col);
      if (f.halo) { f.halo.material.map = haloWhite(); f.halo.material.color.copy(col).lerp(new THREE.Color(1, 1, 1), 0.25); f.halo.material.needsUpdate = true; }
    }
  };
  /** Hangar: light the burner for a few seconds so a new colour can be seen on the parked jet. */
  let previewTok = 0;
  C.preview = function (g, secs = 3.2) {
    const fl = (g && g.userData.flames) || [];
    if (!fl.length) return;
    const tok = ++previewTok, saved = fl.map((f) => ({ v: f.flame.visible, s: f.flame.scale.clone(), o: f.glow.material.opacity, h: f.halo ? f.halo.visible : false, ho: f.halo ? f.halo.material.opacity : 0 }));
    const t0 = performance.now();
    const step = () => {
      if (tok !== previewTok || g.userData.disposed) return;
      const t = (performance.now() - t0) / 1000, k = Math.min(1, t * 3) * (1 - Math.max(0, (t - secs + 0.6) / 0.6));
      for (const f of fl) {
        if (f.small) continue;
        f.flame.visible = true; f.flame.scale.set(f.r * 1.15, f.r * 1.15, Math.max(0.01, (2.2 * Math.sqrt(f.r / 0.5)) * k * (0.94 + Math.random() * 0.08)));
        for (const mat of [f.mat, f.coreMat]) if (mat && mat.uniforms) { const u = mat.uniforms; u.time.value += 0.016; u.ab.value = k; u.power.value = 1; u.kick.value = 0; }
        if (f.core) f.core.visible = k > 0.05;
        f.glow.material.opacity = 0.25 + 0.7 * k;
        if (f.halo) { f.halo.visible = true; f.halo.material.opacity = 0.75 * k; f.halo.scale.setScalar(f.r * (2 + k * 1.8)); }
      }
      if (t < secs) requestAnimationFrame(step);
      else fl.forEach((f, i) => { const s = saved[i]; f.flame.visible = s.v; f.flame.scale.copy(s.s); f.glow.material.opacity = s.o; if (f.halo) { f.halo.visible = s.h; f.halo.material.opacity = s.ho; } if (f.core) f.core.visible = false; for (const mat of [f.mat, f.coreMat]) if (mat && mat.uniforms) mat.uniforms.ab.value = 0; });
    };
    requestAnimationFrame(step);
  };

  /* ---------------- hangar UI ---------------- */
  const thumbs = new Map();
  function thumb(kind, d, cfg) {
    if (d.id === "none") return "";
    const col = artColor(cfg, d.c), k = kind + d.id + col;
    if (thumbs.has(k)) return thumbs.get(k);
    const c = document.createElement("canvas"); c.width = 96; c.height = 48;
    const x = c.getContext("2d");
    x.fillStyle = "#8b949c"; x.fillRect(0, 0, 96, 48);
    const src = canvasFor(kind === "nose" ? "nose" : "tail", d.id, col).canvas;
    if (kind === "nose") x.drawImage(src, 0, 0, 96, 48); else x.drawImage(src, 24, 0, 48, 48);
    const url = c.toDataURL();
    thumbs.set(k, url);
    return url;
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
  const $ = (id) => document.getElementById(id);
  C.renderUI = function (id) {
    const box = $("hg-custom"); if (!box) return;
    const cfg = C.get(id);
    const tile = (kind, d, on) => `<button class="cz-th" data-cz="${kind}" data-v="${d.id}" aria-pressed="${on}" title="${esc(d.name)}">${d.id === "none" ? '<span class="cz-none">∅</span>' : `<img alt="" src="${thumb(kind, d, cfg)}">`}<span>${esc(d.name)}</span></button>`;
    const sw = (kind, v, name, hex, on) => `<button class="cz-sw" data-cz="${kind}" data-v="${v}" aria-pressed="${on}" title="${esc(name)}" aria-label="${esc(name)}" style="--sw:${hex || "transparent"}">${hex ? "" : kind === "burner" ? '<i class="cz-def"></i>' : '<i class="cz-auto"></i>'}</button>`;
    const isCustomBurner = cfg.burner && cfg.burner[0] === "#";
    box.innerHTML =
      `<p class="cz-t">Nose art</p><div class="cz-grid">${C.NOSE.map((d) => tile("nose", d, cfg.nose === d.id)).join("")}</div>` +
      `<p class="cz-t">Tail &amp; body art</p><div class="cz-grid">${C.TAIL.map((d) => tile("tail", d, cfg.tail === d.id)).join("")}</div>` +
      `<p class="cz-t">Art colour <span class="cz-n">${esc((C.ART_COLORS.find((a) => a[0] === cfg.art) || C.ART_COLORS[0])[1])}</span></p><div class="cz-row">${C.ART_COLORS.map(([v, n, h]) => sw("art", v, n, h, cfg.art === v)).join("")}</div>` +
      `<p class="cz-t">Afterburner <span class="cz-n">${esc(isCustomBurner ? "Custom " + cfg.burner : (C.BURNERS.find((b) => b[0] === cfg.burner) || C.BURNERS[0])[1])}</span></p><div class="cz-row">${C.BURNERS.map(([v, n, h]) => sw("burner", v, n, h || "#ff8a3a", cfg.burner === v)).join("")}` +
      `<label class="cz-sw cz-pick" aria-pressed="${!!isCustomBurner}" title="Custom colour" style="--sw:${isCustomBurner ? cfg.burner : "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)"}"><input type="color" id="cz-burner-pick" value="${isCustomBurner ? cfg.burner : "#9b4dff"}" aria-label="Custom afterburner colour"></label></div>` +
      `<button class="ghost small" data-cz="reset" data-v="1" style="margin-top:6px">Reset customizing</button>`;
  };
  /** Wire the Customize section once. sel() gives the hangar's selected jet; rebuild(id) rebuilds the showroom model. */
  C.bindUI = function (sel, rebuild, rerender) {
    const box = $("hg-custom"); if (!box) return;
    const change = (patch, burner) => {
      const id = sel();
      if (patch === "reset") { const all = Object.assign({}, RJ.settings.custom || {}); delete all[id]; RJ.settings.custom = all; RJ.saveSettings(); }
      else C.set(id, patch);
      rerender(); rebuild(id);
      if (burner && RJ.hangarView && RJ.hangarView.model) C.preview(RJ.hangarView.model);
    };
    box.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-cz]"); if (!b) return;
      if (RJ.ui && RJ.ui.click) RJ.ui.click();
      const k = b.dataset.cz, v = b.dataset.v;
      if (k === "reset") change("reset"); else change({ [k]: v }, k === "burner");
    });
    box.addEventListener("change", (e) => { if (e.target.id === "cz-burner-pick") change({ burner: e.target.value }, true); });
  };
})();

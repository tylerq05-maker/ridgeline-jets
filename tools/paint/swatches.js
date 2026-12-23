/* Draws the hangar's paint thumbnails with the real designs and packs them into js/paint-swatches.js.
 *   python3 -m http.server 9461   (in the repo), then: node tools/paint/swatches.js [url]
 * Run it again after changing a design or a colour in js/paint.js. */
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--mute-audio"] });
  const p = await b.newPage(); p.on("console", (m) => { if (m.type() === "error" && !/Failed to load/.test(m.text())) console.log(m.text().slice(0, 600)); });
  await p.goto((process.argv[2] || "http://localhost:9461/") + "?nointro", { waitUntil: "load" });
  await p.waitForFunction(() => window.RJ && RJ.paint && window.THREE && RJ.PAINTS, null, { polling: 300 });
  const out = await p.evaluate(() => {
    const W = 96, H = 48, S = 2, ids = Object.keys(RJ.PAINTS).filter((k) => k !== "factory" && RJ.PAINTS[k].group && !RJ.PAINTS[k].hidden), cols = 12, rows = Math.ceil(ids.length / cols);
    const sheet = document.createElement("canvas"); sheet.width = W * cols; sheet.height = H * rows; const g = sheet.getContext("2d"); g.imageSmoothingQuality = "high";
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(W * S, H * S, false);
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 2); cam.position.z = 1;
    ids.forEach((id, i) => {
      const PJ = RJ.PAINTS[id], U = RJ.paint.uniforms(PJ); U.rjDim.value.set(-7, 14, 3.4, 2.2); delete U.rjPat;
      const m = new THREE.ShaderMaterial({ uniforms: U, extensions: { derivatives: true }, vertexShader: "varying vec2 vQ; void main() { vQ = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
        fragmentShader: "varying vec2 vQ;" + RJ.paint.DECL + "void main() { vec3 vP = vec3((vQ.y - 0.5) * 6.0, 0.25, vQ.x * 12.0 - 6.2);" + RJ.paint.code(PJ.pattern || 0, "vP", PJ.pattern === 12 ? "vec3(0.3, vQ.y * 2.0 - 1.0, 0.0)" : "vec3(0.0, 1.0, 0.0)") +
          "vec3 c = rjPCol; float d = vQ.x * 0.8 + (1.0 - vQ.y) * 0.55;" +
          "if (rjPFx.z > 0.5) c = d < 0.62 ? mix(c, rjPF1, smoothstep(0.2, 0.62, d)) : mix(rjPF1, rjPF2, smoothstep(0.62, 1.1, d));" +
          "float sh = 0.72 + 0.5 * smoothstep(0.1, 0.45, d) - 0.55 * smoothstep(0.5, 0.62, d) + 0.75 * smoothstep(0.72, 0.95, d) - 0.4 * smoothstep(1.0, 1.25, d); c = mix(c, c * sh * 1.35 + 0.22 * max(0.0, sh - 0.95), rjPk.y > 0.6 ? 1.0 : 0.0);" +
          "c += (1.0 - smoothstep(0.0, 0.16, abs(d - 0.34))) * (1.0 - rjPk.x) * 0.1 + rjGlowC * 0.6; gl_FragColor = vec4(pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0); }" });
      const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q); r.render(sc, cam); sc.remove(q);
      g.drawImage(r.domElement, (i % cols) * W, Math.floor(i / cols) * H, W, H); m.dispose();
    });
    return { ids, cols, rows, url: sheet.toDataURL("image/webp", 0.86) };
  });
  fs.writeFileSync(path.join(__dirname, "../../js/paint-swatches.js"), "/* Paint thumbnails for the hangar, drawn by tools/paint/swatches.js. Do not edit by hand. */\n(function (RJ) { RJ.PAINT_SWATCHES = " + JSON.stringify(out) + "; })(window.RJ = window.RJ || {});\n");
  if (process.argv[3]) fs.writeFileSync(process.argv[3], Buffer.from(out.url.split(",")[1], "base64"));
  console.log(out.ids.length + " paints, " + Math.round(out.url.length / 1024) + " KB"); await b.close();
})().catch((e) => { console.log("FAIL", e.message); process.exit(1); });

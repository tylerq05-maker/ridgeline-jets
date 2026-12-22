/* node tools/world/nan.js <url> [quality] — looks for broken pixels (NaN, infinity, negative) in the sky dome and in the finished
 * HDR frame, and for see-through (transmissive) materials, which make three.js draw the whole scene twice.
 * R128=<three.min.js>: run the Claude app's page, whose three comes from a CDN, on that local copy. */
const fs = require("fs"), { boot } = require("./lib.js"), VIEWS = require("./views.js");
(async () => {
  const route = process.env.R128 ? async (p) => { await p.route("https://cdnjs.cloudflare.com/**/three.min.js", (r) => r.fulfill({ contentType: "text/javascript", body: fs.readFileSync(process.env.R128) })); } : null;
  const { b, p, errors } = await boot(process.argv[2], { route, quality: process.argv[3] || "medium", w: 640, h: 360 });
  await p.evaluate(() => {
    const R = RJ.renderer, W = RJ.world, rt = new THREE.WebGLRenderTarget(512, 512, { minFilter: 1003, magFilter: 1003, type: THREE.FloatType, format: THREE.RGBAFormat }), out = new THREE.WebGLRenderTarget(512, 512, { minFilter: 1003, magFilter: 1003 });
    const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null } }, vertexShader: "varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: "uniform sampler2D t; varying vec2 u; void main(){ vec4 c = texture2D(t, u); uvec3 e = (floatBitsToUint(c.rgb) >> 23u) & 255u; bool bad = e.r == 255u || e.g == 255u || e.b == 255u; gl_FragColor = vec4(bad ? 1.0 : 0.0, !bad && min(c.r, min(c.g, c.b)) < 0.0 ? 1.0 : 0.0, !bad && max(c.r, max(c.g, c.b)) > 6.0e4 ? 1.0 : 0.0, 1.0); }" });
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); q.frustumCulled = false; sc.add(q);
    const count = (tex, w, h) => { out.setSize(w, h); m.uniforms.t.value = tex; const old = R.getRenderTarget(); R.setRenderTarget(out); R.render(sc, cam); const px = new Uint8Array(w * h * 4); R.readRenderTargetPixels(out, 0, 0, w, h, px); R.setRenderTarget(old);
      const n = [0, 0, 0]; for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) if (px[i + k] > 127) n[k]++; return n; };
    // the dome alone, looking exactly along a direction (the poles of its maths are single pixels)
    V.dome = (dir, fov, env) => { const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(fov, 1, 0.1, 100), k = new THREE.Mesh(W.skyGeo, W.skyMat); k.frustumCulled = false; s.add(k); if (Math.abs(dir.y) > 0.99) c.up.set(0, 0, 1); c.lookAt(dir.x, dir.y, dir.z); c.updateMatrixWorld();
      const u = W.skyMat.uniforms, e = u.envPass.value; u.envPass.value = env || 0; const old = R.getRenderTarget(); rt.setSize(511, 511); R.setRenderTarget(rt); R.render(s, c); R.setRenderTarget(old); u.envPass.value = e; return count(rt.texture, 511, 511); };
    V.sceneBad = () => count(RJ.post.rtScene.texture, RJ.post.w || 640, RJ.post.h || 360);
    // deliberately broken: a sky with a NaN in it, and a small object that writes NaN / infinity into the frame
    V.badSky = () => { const u = W.skyMat.uniforms.haze, v = u.value; u.value = NaN; const n = V.dome(new THREE.Vector3(0, 0.3, 1), 60); u.value = v; return n; };
    V.spread = (inf) => { const m2 = new THREE.ShaderMaterial({ side: 2, fragmentShader: "void main(){ gl_FragColor = vec4(vec3(uintBitsToFloat(" + (inf ? "0x7f800000u" : "0x7fc00000u") + ")), 1.0); }" }), k = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.4), m2), cam = RJ.camera, gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      k.position.set(0, 0, -20).applyMatrix4(cam.matrixWorld); k.quaternion.copy(cam.quaternion); k.frustumCulled = false;
      const grab = () => { V.frame(3); const a = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const a = grab(); W.scene.add(k); const b2 = grab(), sc2 = V.sceneBad(); W.scene.remove(k); const c = grab(); const diff = (x, y) => { let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i] - y[i]) + Math.abs(x[i + 1] - y[i + 1]) + Math.abs(x[i + 2] - y[i + 2]) > 90) n++; return n; };
      return { brokenInFrame: sc2[0], changedOnScreen: diff(a, b2), stillChangedAfter: diff(a, c) }; };
    V.lutBad = () => count(W.skyLut.rt.texture, 128, 128);
    V.glass = () => { const o = new Set(); RJ.scene.traverse((x) => { for (const y of [].concat(x.material || [])) if (y && y.transmission > 0) o.add((x.name || x.type) + "/" + y.name + "=" + y.transmission); }); return [...o]; };
  });
  const tot = {}, add = (k, n, at) => { const t = (tot[k] = tot[k] || { frames: 0, nan: 0, negative: 0, huge: 0, where: [] }); t.frames++; t.nan += n[0]; t.negative += n[1]; t.huge += n[2]; if (n[0] + n[2]) t.where.push(at + ":" + n); };
  for (const elev of [-60, -18, -8, -3, -0.5, 0, 0.5, 5, 30, 60, 89.9]) for (const y of [60, 4000, 14000, 45000]) for (const wx of ["clear", "storm"]) {
    const r = await p.evaluate(({ elev, y, wx }) => { const W = RJ.world, cam = RJ.camera; W.setEnvironment({ time: elev < -5 ? "night" : "noon", weather: wx, sunElev: elev, sunAz: 140 }); cam.position.y = y; cam.updateMatrixWorld(); W.update(0.016, cam, cam.position.clone(), new THREE.Vector3(), y); V.frame(1);
      const v3 = (a, b, c) => new THREE.Vector3(a, b, c).normalize(), gp = v3(0.42, 0.55, 0.72), U = W.skyMat.uniforms, sd = U.sunDir.value.clone(), md = U.moonDir.value.clone(), o = [["lut", V.lutBad()]];
      for (const [n, d] of [["up", v3(0, 1, 0)], ["down", v3(0, -1, 0)], ["sun", sd], ["antisun", sd.clone().negate()], ["moon", md], ["starpole", gp], ["starpole2", gp.clone().negate()], ["horizon", v3(1, 0, 0.3)]]) for (const f of [70, 0.5]) o.push([n, V.dome(d, f)]);
      U.moonDir.value.set(0, 1, 0); o.push(["moon at zenith", V.dome(v3(0, 1, 0), 2)]); U.moonDir.value.copy(md); o.push(["environment map", V.dome(v3(0, 1, 0), 90, 1)]); o.push(["frame", V.sceneBad()]); return o; }, { elev, y, wx });
    for (const [n, c] of r) add(n, c, elev + "/" + y + "/" + wx);
  }
  for (const n of ["low300", "high12k", "cloudin", "coast", "night", "dusk", "storm", "sunset"]) { await p.evaluate((v) => V.set(v), VIEWS[n]); const c = await p.evaluate(() => { V.frame(4); return V.sceneBad(); }); add("view " + n, c, n); }
  console.log("injected: broken sky", await p.evaluate(() => V.badSky()), "NaN object", await p.evaluate(() => V.spread(false)), "infinite object", await p.evaluate(() => V.spread(true)));
  for (const k in tot) { tot[k].where = tot[k].where.slice(0, 4); console.log(k.padEnd(16), JSON.stringify(tot[k])); }
  console.log("three", await p.evaluate(() => THREE.REVISION), "| see-through materials:", JSON.stringify(await p.evaluate(() => V.glass())), "| errors:", errors.length, [...new Set(errors)].slice(0, 3).join("\n"));
  await b.close();
})();

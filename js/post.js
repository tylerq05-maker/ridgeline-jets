/* Ridgeline Jets — post-processing: HDR scene target, bloom, heat haze, shockwave refraction,
 * radial speed blur, depth of field, color grading, film tone curve and FXAA.
 * Falls back to direct rendering when disabled or unsupported. */
(function (RJ) {
  "use strict";
  // cinematic: optional restrained filmic grade (teal shadows / warm highlights, soft S-curve, deeper vignette,
  // a touch more bloom), eased in and out. Off by default; the Combat Simulator spectator turns it on.
  const P = { enabled: false, ok: false, cinematic: false, _cine: 0 };
  RJ.post = P;

  const PB = (n) => { if (RJ.prof && RJ.prof.on) RJ.prof.begin(n); }, PE = () => { if (RJ.prof && RJ.prof.on) RJ.prof.end(); };
  const VERT = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
  const mk = (frag, uniforms) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false });

  P.init = function (renderer) {
    P.r = renderer;
    try {
      const gl = renderer.getContext();
      const isGL2 = renderer.capabilities.isWebGL2 !== false; // r163+ is WebGL2-only and no longer reports it
      let type = THREE.UnsignedByteType;
      if (isGL2 && renderer.extensions.get("EXT_color_buffer_float")) type = THREE.HalfFloatType;
      else if (!isGL2 && renderer.extensions.get("OES_texture_half_float") && renderer.extensions.get("OES_texture_half_float_linear") && renderer.extensions.get("EXT_color_buffer_half_float")) type = THREE.HalfFloatType;
      P.type = type;
      P.depthOK = isGL2 || !!renderer.extensions.get("WEBGL_depth_texture");
      const opt = (t) => ({ minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: t, depthBuffer: false, stencilBuffer: false });
      P.rtScene = new THREE.WebGLRenderTarget(4, 4, Object.assign(opt(type), { depthBuffer: true }));
      if (P.depthOK) { P.rtScene.depthTexture = new THREE.DepthTexture(4, 4); P.rtScene.depthTexture.type = THREE.UnsignedIntType; }
      P.rtHalf = new THREE.WebGLRenderTarget(4, 4, opt(type));
      P.rtQ1 = new THREE.WebGLRenderTarget(4, 4, opt(type)); P.rtQ2 = new THREE.WebGLRenderTarget(4, 4, opt(type));
      P.rtE1 = new THREE.WebGLRenderTarget(4, 4, opt(type)); P.rtE2 = new THREE.WebGLRenderTarget(4, 4, opt(type));
      P.rtD1 = new THREE.WebGLRenderTarget(4, 4, opt(type)); P.rtD2 = new THREE.WebGLRenderTarget(4, 4, opt(type));
      P.rtComp = new THREE.WebGLRenderTarget(4, 4, opt(THREE.UnsignedByteType));
      [P.rtScene, P.rtHalf, P.rtQ1, P.rtQ2, P.rtE1, P.rtE2, P.rtD1, P.rtD2, P.rtComp].forEach((rt) => { rt.texture.generateMipmaps = false; });

      P.bright = mk([
        "uniform sampler2D tDiffuse; uniform vec2 texel; uniform float threshold; varying vec2 vUv;",
        "void main(){",
        "  vec3 c = texture2D(tDiffuse, vUv + texel * vec2(-0.5, -0.5)).rgb + texture2D(tDiffuse, vUv + texel * vec2(0.5, -0.5)).rgb",
        "         + texture2D(tDiffuse, vUv + texel * vec2(-0.5, 0.5)).rgb + texture2D(tDiffuse, vUv + texel * vec2(0.5, 0.5)).rgb;",
        "  c *= 0.25;",
        // an overflowed (Inf) or NaN pixel would turn the whole blur chain black: drop it here
        "  if (!(c.r + c.g + c.b < 6.0e4)) c = vec3(0.0);",
        "  float l = max(c.r, max(c.g, c.b));",
        "  float k = max(l - threshold, 0.0); k = k * k / (k + 0.25);",
        "  gl_FragColor = vec4(c * (k / max(l, 0.0001)), 1.0);",
        "}"
      ].join("\n"), { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() }, threshold: { value: 0.9 } });
      P.copy = mk([
        "uniform sampler2D tDiffuse; uniform vec2 texel; varying vec2 vUv;",
        "void main(){ vec3 c = texture2D(tDiffuse, vUv + texel * vec2(-0.5, -0.5)).rgb + texture2D(tDiffuse, vUv + texel * vec2(0.5, -0.5)).rgb",
        "  + texture2D(tDiffuse, vUv + texel * vec2(-0.5, 0.5)).rgb + texture2D(tDiffuse, vUv + texel * vec2(0.5, 0.5)).rgb; c *= 0.25; if (!(c.r + c.g + c.b < 6.0e4)) c = vec3(0.0); gl_FragColor = vec4(c, 1.0); }"
      ].join("\n"), { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() } });
      P.blur = mk([
        "uniform sampler2D tDiffuse; uniform vec2 dir; varying vec2 vUv;",
        "void main(){",
        "  vec3 c = texture2D(tDiffuse, vUv).rgb * 0.2270270270;",
        "  c += texture2D(tDiffuse, vUv + dir * 1.3846153846).rgb * 0.3162162162;",
        "  c += texture2D(tDiffuse, vUv - dir * 1.3846153846).rgb * 0.3162162162;",
        "  c += texture2D(tDiffuse, vUv + dir * 3.2307692308).rgb * 0.0702702703;",
        "  c += texture2D(tDiffuse, vUv - dir * 3.2307692308).rgb * 0.0702702703;",
        "  gl_FragColor = vec4(c, 1.0);",
        "}"
      ].join("\n"), { tDiffuse: { value: null }, dir: { value: new THREE.Vector2() } });

      const heat = [], shock = [];
      for (let i = 0; i < 6; i++) heat.push(new THREE.Vector4());
      for (let i = 0; i < 3; i++) shock.push(new THREE.Vector4());
      P.comp = mk([
        "uniform sampler2D tScene; uniform sampler2D tDepth; uniform sampler2D tBloom1; uniform sampler2D tBloom2; uniform sampler2D tBlur; uniform float cine;",
        "uniform float ao;",
        "uniform vec2 resolution; uniform float time; uniform float aspect;",
        "uniform float exposure; uniform float bloomStrength; uniform float saturation; uniform float contrast; uniform vec3 tint;",
        "uniform float vignette; uniform float grain; uniform float flash; uniform vec3 flashCol;",
        "uniform float motion; uniform vec2 motionCenter; uniform float chroma;",
        "uniform float roll; uniform vec4 heat[6]; uniform vec4 shock[3]; uniform float shockWidth;",
        "uniform float useDepth; uniform vec3 dof; uniform float camNear; uniform float camFar;",
        "uniform vec3 sunP; uniform vec3 sunC; uniform float rays; uniform float flare;",
        "varying vec2 vUv;",
        "float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }",
        "float linDepth(float d){ float z = d * 2.0 - 1.0; return 2.0 * camNear * camFar / (camFar + camNear - z * (camFar - camNear)); }",
        // screen-space ambient occlusion from the depth buffer alone (no normal pass): 8 taps in a rotated ring whose
        // radius shrinks with distance; a neighbour that sits 0.3-12 m in front darkens this pixel (contact shadows
        // between buildings, under wings, in cockpit corners). Fades out with distance and never touches the sky.
        "float ssao(vec2 uv){",
        "  float dr = texture2D(tDepth, uv).x; if (dr > 0.99999) return 1.0;",
        "  float d = linDepth(dr); if (d > 2500.0) return 1.0;",
        // opposite pairs, and both must stand in front: a flat surface (even a steep one) never shades itself and the
        // background behind a silhouette gets no halo; only real creases and contact areas darken. Eight fixed pairs and no noise keep it clean.
        "  float a0 = 0.2;",
        "  float r = clamp(14.0 / d, 0.0025, 0.03), occ = 0.0;",
        "  for (int i = 0; i < 8; i++) { float fi = float(i); float an = a0 + fi * 0.3927; float rr = r * (0.5 + 0.5 * fract(fi * 0.618 + 0.3));",
        "    vec2 o = vec2(cos(an) / aspect, sin(an)) * rr;",
        "    float df = d - max(linDepth(texture2D(tDepth, uv + o).x), linDepth(texture2D(tDepth, uv - o).x));",
        "    occ += smoothstep(0.15, 1.2 + d * 0.003, df) * (1.0 - smoothstep(6.0 + d * 0.02, 16.0 + d * 0.04, df)); }",
        "  return 1.0 - occ / 8.0 * ao * (1.0 - smoothstep(900.0, 2500.0, d));",
        "}",
        // ACES filmic (Narkowicz fit) applied in linear light; the buffer holds display-referred values
        // with a gentler toe than the stock fit, which crushed shaded woods, cliffs and streets to black
// (one rational curve fitted to the whole chain, pow 2.2 -> filmic -> pow 1/2.2: within 0.8/255 of it everywhere)
        "vec3 tone(vec3 c){ c = max(c, 0.0); return clamp(c * (0.88962 + c * (1.0422 + c * 5.501)) / (1.0 + c * (0.70049 + c * (1.0446 + c * 5.4848))), 0.0, 1.0); }",
        "void main(){",
        "  vec2 uv = vUv;",
        // shockwave refraction rings
        "  for (int i = 0; i < 3; i++) { vec4 s = shock[i]; if (s.w > 0.0001) {",
        "    vec2 d = uv - s.xy; d.x *= aspect; float r = length(d);",
        "    float x = (r - s.z) / shockWidth; float ring = exp(-x * x) * x;",
        "    vec2 n = d / max(r, 0.0001); n.x /= aspect; uv -= n * ring * s.w; } }",
        // engine heat haze
        "  for (int i = 0; i < 6; i++) { vec4 h = heat[i]; if (h.w > 0.0001) {",
        "    vec2 d = uv - h.xy; d.x *= aspect; float f = exp(-dot(d, d) / (h.z * h.z));",
        // hot air boiling off the exhaust: small, fast, irregular cells sized to the plume (several waves that never line
        // up), so edges behind it tremble instead of bending into a regular zig-zag
        "    vec2 l = d / h.z; float tt = time * 9.0;",
        "    vec2 w = vec2(sin(l.y * 9.0 + tt * 2.3 + sin(l.x * 6.1 - tt)) + 0.6 * sin(l.y * 21.0 - tt * 3.7 + l.x * 13.0), cos(l.x * 8.3 - tt * 1.9 + sin(l.y * 7.7 + tt * 1.3)) + 0.6 * cos(l.x * 19.0 + tt * 3.1 - l.y * 15.0));",
        "    uv += w * f * min(h.w, 1.2) * min(h.z * 0.045, 0.0019) * (1.0 - 0.9 * smoothstep(0.05, 0.16, h.z)); } }",
        "  vec3 col;",
        "  if (motion > 0.0001 || abs(roll) > 0.0004) {",
        // speed: radial streaks from the point you're flying toward; rolling: an arc around the screen centre
        // (blur grows toward the edges, as it does when the whole view swings round the nose)
        "    vec2 dv = (uv - motionCenter) * motion; col = vec3(0.0);",
        "    vec2 rc = uv - vec2(0.5); rc.x *= aspect; vec2 tg = vec2(-rc.y, rc.x); tg.x /= aspect;",
        "    float jt = fract(sin(dot(uv * resolution, vec2(12.9898, 78.233))) * 43758.5) - 0.5;",
        "    for (int i = 0; i < 8; i++) { float t = (float(i) + jt) / 7.0 - 0.5; col += texture2D(tScene, uv - dv * (t + 0.5) + tg * roll * t).rgb; }",
        "    col /= 8.0;",
        "  } else col = texture2D(tScene, uv).rgb;",
        "  if (chroma > 0.0001) { vec2 cd = (uv - 0.5) * chroma; col.r = mix(col.r, texture2D(tScene, uv + cd).r, 0.7); col.b = mix(col.b, texture2D(tScene, uv - cd).b, 0.7); }",
        "  if (useDepth > 0.5 && dof.z > 0.001) {",
        "    float z = linDepth(texture2D(tDepth, uv).x);",
        "    float coc = clamp(abs(z - dof.x) / dof.y, 0.0, 1.0) * dof.z;",
        "    col = mix(col, texture2D(tBlur, uv).rgb, coc);",
        "  }",
        "  if (ao > 0.001 && useDepth > 0.5) col *= ssao(uv);",
        "  if (bloomStrength > 0.0) col += (texture2D(tBloom1, uv).rgb * 0.55 + texture2D(tBloom2, uv).rgb * 0.75) * bloomStrength;",
        // sun shafts: march toward the sun through sky / bright-cloud pixels; lens flare ghosts along the optical axis
        "  if (sunP.z > 0.001 && useDepth > 0.5) {",
        "    float vis = 0.0;",
        "    for (int k = 0; k < 5; k++) { vec2 o = vec2(float(k - 2) * 0.004, float((k * 3) % 5 - 2) * 0.004); vec2 sq = sunP.xy + o;",
        "      vis += step(0.99999, texture2D(tDepth, sq).x) * smoothstep(0.55, 1.2, dot(texture2D(tScene, sq).rgb, vec3(0.333))); }",
        "    vis = vis / 5.0 * sunP.z;",
        "    if (rays > 0.0) {",
        "      vec2 dl = (sunP.xy - uv) / 20.0; vec2 q = uv; float acc = 0.0, w = 1.0;",
        "      for (int i = 0; i < 20; i++) { q += dl; vec3 sc = texture2D(tScene, q).rgb; float sky = step(0.99999, texture2D(tDepth, q).x);",
        "        acc += sky * smoothstep(0.5, 1.5, dot(sc, vec3(0.333))) * w; w *= 0.95; }",
        "      vec2 dd = (uv - sunP.xy) * vec2(aspect, 1.0);",
        "      col += sunC * acc / 20.0 * rays * sunP.z * (1.0 - smoothstep(0.0, 1.1, length(dd)));",
        "    }",
        "    if (flare > 0.0 && vis > 0.01) {",
        "      vec2 ax = vec2(0.5) - sunP.xy;",
        "      vec3 fl = vec3(0.0);",
        "      for (int g = 0; g < 5; g++) { float f = 0.35 + float(g) * 0.42; vec2 gp = sunP.xy + ax * f * 2.0; float r = 0.025 + 0.02 * float(g % 3);",
        "        float dg = length((uv - gp) * vec2(aspect, 1.0)); fl += mix(vec3(0.4, 0.6, 1.0), vec3(1.0, 0.7, 0.4), fract(f)) * smoothstep(r, r * 0.6, dg) * 0.05; }",
        "      float dh = length((uv - sunP.xy) * vec2(aspect, 1.0)); fl += sunC * 0.06 * smoothstep(0.012, 0.0, abs(dh - 0.28));", // halo ring
        "      fl += sunC * 0.35 * exp(-dh * 9.0) * 0.4;",
        "      col += fl * vis * flare;",
        "    }",
        "  }",
        "  col = mix(col, flashCol, flash);",
        "  col *= exposure;",
        "  if (!(col.r + col.g + col.b < 6.0e4)) col = vec3(0.0);", // an overflowed or NaN pixel stays one dark pixel
        "  col = tone(col);",
        "  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));",
        "  col = mix(vec3(l), col, saturation);",
        "  col = (col - 0.5) * contrast + 0.5;",
        "  col *= tint;",
        "  if (cine > 0.001) {",
        "    vec3 lw = vec3(0.2126, 0.7152, 0.0722); float lc = dot(col, lw);",
        "    vec3 g2 = col + vec3(-0.03, 0.008, 0.04) * (1.0 - smoothstep(0.0, 0.5, lc)) + vec3(0.045, 0.012, -0.035) * smoothstep(0.42, 1.0, lc);",
        "    g2 = clamp(g2, 0.0, 1.0); g2 = mix(g2, g2 * g2 * (3.0 - 2.0 * g2), 0.2);",
        "    g2 = mix(vec3(dot(g2, lw)), g2, 1.04);",
        "    col = mix(col, g2, cine);",
        "  }",
        "  vec2 v = vUv - 0.5; col *= 1.0 - dot(v, v) * (vignette + cine * 0.22) * (1.0 + cine * 0.4 * dot(v, v));",
        "  col += (hash(vUv * resolution + fract(time * 7.13)) - 0.5) * grain;",
        "  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);",
        "}"
      ].join("\n"), {
        tScene: { value: null }, tDepth: { value: null }, tBloom1: { value: null }, tBloom2: { value: null }, tBlur: { value: null },
        resolution: { value: new THREE.Vector2() }, time: { value: 0 }, aspect: { value: 1 },
        exposure: { value: 1 }, bloomStrength: { value: 0.6 }, saturation: { value: 1.06 }, contrast: { value: 1.05 }, tint: { value: new THREE.Vector3(1, 1, 1) },
        vignette: { value: 0.32 }, grain: { value: 0.006 }, flash: { value: 0 }, flashCol: { value: new THREE.Vector3(1, 1, 1) },
        motion: { value: 0 }, roll: { value: 0 }, motionCenter: { value: new THREE.Vector2(0.5, 0.5) }, chroma: { value: 0 },
        heat: { value: heat }, shock: { value: shock }, shockWidth: { value: 0.035 },
        useDepth: { value: 0 }, dof: { value: new THREE.Vector3(100, 200, 0) }, camNear: { value: 0.5 }, camFar: { value: 20000 },
        ao: { value: 0 }, sunP: { value: new THREE.Vector3() }, sunC: { value: new THREE.Vector3(1, 0.9, 0.8) }, rays: { value: 0 }, flare: { value: 0 }, cine: { value: 0 }
      });
      P.fxaa = mk([
        "uniform sampler2D tDiffuse; uniform vec2 resolution; uniform float sharp; varying vec2 vUv;",
        "void main(){",
        "  vec2 inv = 1.0 / resolution;",
        "  vec3 rgbNW = texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * inv).rgb;",
        "  vec3 rgbNE = texture2D(tDiffuse, vUv + vec2(1.0, -1.0) * inv).rgb;",
        "  vec3 rgbSW = texture2D(tDiffuse, vUv + vec2(-1.0, 1.0) * inv).rgb;",
        "  vec3 rgbSE = texture2D(tDiffuse, vUv + vec2(1.0, 1.0) * inv).rgb;",
        "  vec3 rgbM = texture2D(tDiffuse, vUv).rgb;",
        "  vec3 luma = vec3(0.299, 0.587, 0.114);",
        "  float lNW = dot(rgbNW, luma), lNE = dot(rgbNE, luma), lSW = dot(rgbSW, luma), lSE = dot(rgbSE, luma), lM = dot(rgbM, luma);",
        "  float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE)));",
        "  float lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));",
        // sharpening in the same pass, from the samples already taken: flat areas (most of the screen) stop here
        "  vec3 mn = min(rgbM, min(min(rgbNW, rgbNE), min(rgbSW, rgbSE))), mx = max(rgbM, max(max(rgbNW, rgbNE), max(rgbSW, rgbSE)));",
        "  vec3 w = sharp > 0.0 ? sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0)) * (-1.0 / mix(8.0, 4.5, sharp)) : vec3(0.0), sum = rgbNW + rgbNE + rgbSW + rgbSE;",
        "  if (lMax - lMin < max(0.05, lMax * 0.13)) { gl_FragColor = vec4(clamp((rgbM + sum * w) / (1.0 + 4.0 * w), 0.0, 1.0), 1.0); return; }",
        "  vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), ((lNW + lSW) - (lNE + lSE)));",
        "  float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);",
        "  float rcp = 1.0 / (min(abs(dir.x), abs(dir.y)) + red);",
        "  dir = clamp(dir * rcp, vec2(-8.0), vec2(8.0)) * inv;",
        "  vec3 a = 0.5 * (texture2D(tDiffuse, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture2D(tDiffuse, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);",
        "  vec3 b = a * 0.5 + 0.25 * (texture2D(tDiffuse, vUv - dir * 0.5).rgb + texture2D(tDiffuse, vUv + dir * 0.5).rgb);",
        "  float lB = dot(b, luma);",
        "  vec3 q = (lB < lMin || lB > lMax) ? a : b; w *= 0.6;",
        "  gl_FragColor = vec4(clamp((q + sum * w) / (1.0 + 4.0 * w), 0.0, 1.0), 1.0);",
        "}"
      ].join("\n"), { tDiffuse: { value: null }, resolution: { value: new THREE.Vector2() }, sharp: { value: 0 } });

      // SMAA 1x (three.js r128 shaders, vendored): edge detection -> blend weights -> neighbourhood blend.
      // Sharper and steadier than FXAA on wing edges, skyline and distant buildings; FXAA stays as the fallback.
      if (THREE.SMAAEdgesShader && THREE.SMAATextures) {
        const rtOpt = (f) => ({ depthBuffer: false, stencilBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: f });
        P.smEdges = new THREE.WebGLRenderTarget(4, 4, rtOpt(THREE.RGBAFormat));
        P.smWeights = new THREE.WebGLRenderTarget(4, 4, rtOpt(THREE.RGBAFormat));
        const tex = (src, near) => {
          const img = new Image(), t = new THREE.Texture(img);
          img.onload = () => { t.needsUpdate = true; P.smReady = (P.smReady || 0) + 1; };
          img.src = src;
          t.flipY = false; t.generateMipmaps = false;
          t.minFilter = near ? THREE.NearestFilter : THREE.LinearFilter; t.magFilter = near ? THREE.NearestFilter : THREE.LinearFilter;
          return t;
        };
        const area = tex(THREE.SMAATextures.area, false), search = tex(THREE.SMAATextures.search, true);
        const sm = (S) => new THREE.ShaderMaterial({ defines: Object.assign({}, S.defines), uniforms: THREE.UniformsUtils.clone(S.uniforms), vertexShader: S.vertexShader, fragmentShader: S.fragmentShader, depthTest: false, depthWrite: false });
        P.smaaE = sm(THREE.SMAAEdgesShader); P.smaaW = sm(THREE.SMAAWeightsShader); P.smaaB = sm(THREE.SMAABlendShader);
        P.smaaW.uniforms.tDiffuse.value = P.smEdges.texture; P.smaaW.uniforms.tArea.value = area; P.smaaW.uniforms.tSearch.value = search;
        P.smaaB.uniforms.tDiffuse.value = P.smWeights.texture;
      }
      // Temporal AA: the camera is nudged by a sub-pixel amount each frame and the result is blended with the previous
      // frames, reprojected through the depth buffer (camera motion), with the history clamped to the colours around
      // each pixel so moving things don't smear. Close geometry (your own jet, the cockpit) keeps the current frame.
      if (P.depthOK) {
        const o2 = { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat, type: THREE.UnsignedByteType };
        P.rtHist = [new THREE.WebGLRenderTarget(4, 4, o2), new THREE.WebGLRenderTarget(4, 4, o2)];
        P.rtHist.forEach((rt) => { rt.texture.generateMipmaps = false; });
        P.taa = mk([
          "uniform sampler2D tCur; uniform sampler2D tHist; uniform sampler2D tDepth; uniform mat4 invProj; uniform mat4 reproj; uniform vec2 texel;",
          "uniform float hasHist; uniform float camNear; uniform float camFar; varying vec2 vUv;",
          "float linDepth(float d){ float z = d * 2.0 - 1.0; return 2.0 * camNear * camFar / (camFar + camNear - z * (camFar - camNear)); }",
          "void main(){",
          "  vec3 c = texture2D(tCur, vUv).rgb;",
          "  vec3 m1 = c, m2 = c * c, mn = c, mx = c;",
          "  for (int i = 0; i < 8; i++) { vec2 o = vec2(float(i == 0 || i == 3 || i == 5 ? -1 : i == 1 || i == 6 ? 0 : 1), float(i < 3 ? -1 : i < 5 ? 0 : 1));",
          "    vec3 s = texture2D(tCur, vUv + o * texel).rgb; m1 += s; m2 += s * s; mn = min(mn, s); mx = max(mx, s); }",
          "  m1 /= 9.0; m2 /= 9.0; vec3 sg = sqrt(max(m2 - m1 * m1, 0.0));",
          "  vec3 lo = max(mn, m1 - sg * 1.25), hi = min(mx, m1 + sg * 1.25);",
          "  float d = texture2D(tDepth, vUv).x;",
          "  vec4 vp = invProj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); vp /= vp.w;",
          "  vec4 pc = reproj * vp; vec2 puv = pc.xy / pc.w * 0.5 + 0.5;",
          "  float inb = step(0.0, puv.x) * step(puv.x, 1.0) * step(0.0, puv.y) * step(puv.y, 1.0) * step(0.0, pc.w);",
          "  vec3 h = clamp(texture2D(tHist, puv).rgb, lo, hi);",
          "  float mv = length((puv - vUv) / texel);",
          "  float k = hasHist * inb * 0.86 * smoothstep(30.0, 90.0, linDepth(d)) * mix(1.0, 0.55, smoothstep(1.5, 24.0, mv));",
          "  gl_FragColor = vec4(mix(c, h, k), 1.0);",
          "}"
        ].join("\n"), { tCur: { value: null }, tHist: { value: null }, tDepth: { value: null }, invProj: { value: new THREE.Matrix4() }, reproj: { value: new THREE.Matrix4() },
          texel: { value: new THREE.Vector2() }, hasHist: { value: 0 }, camNear: { value: 0.5 }, camFar: { value: 20000 } });
        P.taaI = 0; P.taaPrevView = new THREE.Matrix4(); P.taaPrevProj = new THREE.Matrix4(); P.taaHas = false;
      }
      // Contrast-adaptive sharpening (after AMD FidelityFX CAS): a 5-tap cross whose sharpening weight backs off where
      // local contrast is already high, so edges get crisper without halos and flat areas don't turn grainy.
      P.rtAA = new THREE.WebGLRenderTarget(4, 4, opt(THREE.UnsignedByteType)); P.rtAA.texture.generateMipmaps = false;
      P.cas = mk([
        "uniform sampler2D tDiffuse; uniform vec2 texel; uniform float sharp; varying vec2 vUv;",
        "void main(){",
        "  vec3 e = texture2D(tDiffuse, vUv).rgb;",
        "  vec3 b = texture2D(tDiffuse, vUv + vec2(0.0, -texel.y)).rgb, d = texture2D(tDiffuse, vUv + vec2(-texel.x, 0.0)).rgb;",
        "  vec3 f = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb, h = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;",
        "  vec3 mn = min(e, min(min(b, d), min(f, h))), mx = max(e, max(max(b, d), max(f, h)));",
        "  vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0));",
        "  vec3 w = amp * (-1.0 / mix(8.0, 4.5, sharp));",
        "  vec3 c = (e + (b + d + f + h) * w) / (1.0 + 4.0 * w);",
        "  gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);",
        "}"
      ].join("\n"), { tDiffuse: { value: null }, texel: { value: new THREE.Vector2() }, sharp: { value: 0.45 } });
      P.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), P.copy);
      P.quad.frustumCulled = false;
      P.qScene = new THREE.Scene(); P.qScene.add(P.quad);
      P.qCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      P.ok = true;
    } catch (e) { console.warn("Post-processing unavailable", e); P.ok = false; }
    // per-frame inputs set by the game
    P.fx = { sun: null, motion: 0, motionCenter: [0.5, 0.5], chroma: 0, heat: [], shocks: [], flash: 0, flashCol: [1, 1, 1], dof: null };
  };

  P.setSize = function (w, h) {
    if (!P.ok) return;
    P.w = w; P.h = h;
    P.rtScene.setSize(w, h);
    if (P.rtScene.depthTexture) { P.rtScene.depthTexture.image.width = w; P.rtScene.depthTexture.image.height = h; }
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1);
    P.rtHalf.setSize(hw, hh);
    P.rtQ1.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); P.rtQ2.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    P.rtE1.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3)); P.rtE2.setSize(Math.max(1, w >> 3), Math.max(1, h >> 3));
    P.rtD1.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2)); P.rtD2.setSize(Math.max(1, w >> 2), Math.max(1, h >> 2));
    P.rtComp.setSize(w, h);
    if (P.rtAA) P.rtAA.setSize(w, h);
    if (P.rtHist) { P.rtHist[0].setSize(w, h); P.rtHist[1].setSize(w, h); P.taaHas = false; }
    if (P.smEdges) {
      P.smEdges.setSize(w, h); P.smWeights.setSize(w, h);
      for (const m of [P.smaaE, P.smaaW, P.smaaB]) m.uniforms.resolution.value.set(1 / w, 1 / h);
    }
  };

  function pass(mat, target) {
    P.quad.material = mat;
    P.r.setRenderTarget(target);
    P.r.render(P.qScene, P.qCam);
  }
  function blurInto(src, a, b, scale) {
    P.blur.uniforms.tDiffuse.value = src.texture;
    P.blur.uniforms.dir.value.set(scale / src.width, 0);
    pass(P.blur, b);
    P.blur.uniforms.tDiffuse.value = b.texture;
    P.blur.uniforms.dir.value.set(0, scale / b.height);
    pass(P.blur, a);
  }

  /**
   * Render a frame. overlays: optional [{scene, camera}] drawn after the world with a cleared depth
   * buffer (the 3D cockpit). grade: {exposure, sat, contrast, tint, bloom}.
   */
  P.render = function (scene, camera, overlays, grade, dt, opts) {
    const r = P.r;
    const world = !!(opts && opts.world);
    // world scenes: sky + far horizon first (long-range camera), then the detailed world on top
    const drawWorld = () => {
      const ac = r.autoClear;
      if (world && RJ.world.underwater) {
        // under the sea nothing past ~500 m is visible: skip the sky/far-horizon pass, clear to the water colour
        const cc = r.getClearColor(P._cc || (P._cc = new THREE.Color())).clone(), ca = r.getClearAlpha();
        r.setClearColor(RJ.world.scene.fog.color, 1); r.clear(); r.setClearColor(cc, ca); r.autoClear = false;
      } else if (world) { r.clear(); RJ.world.renderBackdrop(r, camera); r.autoClear = false; }
      if (world && P.enabled && P.ok && RJ.clouds && RJ.clouds.active() && !RJ.world.underwater) {
        // opaque world → volumetric clouds → transparent effects (flames, vapor, smoke) on top with depth
        const mask = camera.layers.mask;
        camera.layers.disable(RJ.LATE);
        PB("World (terrain, city, trees)"); r.render(scene, camera); PE();
        RJ.clouds.render(r, camera, P.rtScene, dt);
        camera.layers.set(RJ.LATE);
        const sm = r.shadowMap.autoUpdate;
        r.autoClear = false; r.shadowMap.autoUpdate = false;
        r.setRenderTarget(P.rtScene);
        PB("Effects & particles"); r.render(scene, camera); PE();
        r.shadowMap.autoUpdate = sm;
        camera.layers.mask = mask;
      } else { PB("World (terrain, city, trees)"); r.render(scene, camera); PE(); }
      r.autoClear = ac;
    };
    if (!P.enabled || !P.ok) {
      r.setRenderTarget(null);
      drawWorld();
      PB("Cockpit");
      if (overlays) for (const o of overlays) { r.autoClear = false; r.clearDepth(); r.render(o.scene, o.camera); r.autoClear = true; }
      PE();
      return;
    }
    const S = RJ.settings, fx = P.fx;
    // temporal AA: sub-pixel camera jitter (Halton 2,3) for the world pass only
    const taaOn = !!(P.taa && world && S.taa !== false && S.aa !== "off" && S.quality !== "low" && !RJ.world.underwater);
    let pm = null;
    if (taaOn) {
      const hal = (i, b) => { let f = 1, x = 0; while (i > 0) { f /= b; x += f * (i % b); i = Math.floor(i / b); } return x; };
      const n = (P.taaI = (P.taaI + 1) % 8) + 1, jx = hal(n, 2) - 0.5, jy = hal(n, 3) - 0.5;
      pm = camera.projectionMatrix.clone();
      camera.projectionMatrix.elements[8] += (jx * 2) / P.w; camera.projectionMatrix.elements[9] += (jy * 2) / P.h;
      if (camera.projectionMatrixInverse) camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    } else P.taaHas = false;
    r.setRenderTarget(P.rtScene);
    drawWorld();
    if (pm) { camera.projectionMatrix.copy(pm); if (camera.projectionMatrixInverse) camera.projectionMatrixInverse.copy(pm).invert(); }
    PB("Cockpit");
    if (overlays) for (const o of overlays) { r.autoClear = false; r.clearDepth(); r.render(o.scene, o.camera); r.autoClear = true; }
    PE();
    PB("Post-processing");
    // bloom chain
    const lowQ = S.quality === "low"; // Low: a light pipeline (grade, FXAA, sharpening) without bloom, AO or sun shafts
    const bloomOn = S.bloom !== false && !P.bloomShed && !lowQ;
    if (bloomOn) {
      P.bright.uniforms.tDiffuse.value = P.rtScene.texture;
      P.bright.uniforms.texel.value.set(1 / P.w, 1 / P.h);
      pass(P.bright, P.rtHalf);
      P.copy.uniforms.tDiffuse.value = P.rtHalf.texture; P.copy.uniforms.texel.value.set(1 / P.rtHalf.width, 1 / P.rtHalf.height);
      pass(P.copy, P.rtQ1);
      blurInto(P.rtQ1, P.rtQ1, P.rtQ2, 1.0);
      P.copy.uniforms.tDiffuse.value = P.rtQ1.texture; P.copy.uniforms.texel.value.set(1 / P.rtQ1.width, 1 / P.rtQ1.height);
      pass(P.copy, P.rtE1);
      blurInto(P.rtE1, P.rtE1, P.rtE2, 1.5);
      blurInto(P.rtE1, P.rtE1, P.rtE2, 2.5);
    }
    // depth of field blur source
    const dofOn = fx.dof && S.dof !== false && P.depthOK;
    if (dofOn) {
      P.copy.uniforms.tDiffuse.value = P.rtScene.texture; P.copy.uniforms.texel.value.set(1 / P.w, 1 / P.h);
      pass(P.copy, P.rtD1);
      blurInto(P.rtD1, P.rtD1, P.rtD2, 1.0);
      blurInto(P.rtD1, P.rtD1, P.rtD2, 2.0);
    }
    const U = P.comp.uniforms;
    U.tScene.value = P.rtScene.texture;
    U.tDepth.value = P.rtScene.depthTexture || null;
    U.tBloom1.value = P.rtQ1.texture; U.tBloom2.value = P.rtE1.texture; U.tBlur.value = P.rtD1.texture;
    U.resolution.value.set(P.w, P.h);
    U.aspect.value = P.w / Math.max(1, P.h);
    U.time.value += dt || 0.016;
    const g = world && P.gradeMod ? P.gradeMod(grade || {}) : grade || {};
    U.exposure.value = (g.exposure || 1) * (S.exposure || 1);
    P._cine += ((P.cinematic ? 1 : 0) - P._cine) * Math.min(1, (dt || 0.016) * 2.5);
    if (P._cine < 0.002 && !P.cinematic) P._cine = 0;
    U.cine.value = P._cine;
    U.bloomStrength.value = bloomOn ? (g.bloom != null ? g.bloom : 0.6) * (world ? 0.8 : 1) * (1 + P._cine * 0.12) : 0;
    U.saturation.value = g.sat || 1.05; U.contrast.value = g.contrast || 1.04;
    const tn = g.tint || [1, 1, 1]; U.tint.value.set(tn[0], tn[1], tn[2]);
    U.motion.value = S.motionBlur !== false ? fx.motion : 0;
    U.roll.value = S.motionBlur !== false && fx.rollT && performance.now() - fx.rollT < 120 ? fx.roll || 0 : 0;
    U.motionCenter.value.set(fx.motionCenter[0], fx.motionCenter[1]);
    U.chroma.value = fx.chroma;
    U.flash.value = fx.flash; U.flashCol.value.set(fx.flashCol[0], fx.flashCol[1], fx.flashCol[2]);
    for (let i = 0; i < 6; i++) { const h = S.heatHaze !== false && fx.heat[i]; if (h) U.heat.value[i].set(h[0], h[1], h[2], h[3]); else U.heat.value[i].set(0, 0, 0, 0); }
    for (let i = 0; i < 3; i++) { const s = fx.shocks[i]; if (s) U.shock.value[i].set(s[0], s[1], s[2], s[3]); else U.shock.value[i].set(0, 0, 0, 0); }
    const sunOn = S.sunFx !== false && fx.sun && P.depthOK && !lowQ;
    // ambient occlusion: an Ultra-quality extra (or forced with settings.ao = true); needs the depth texture
    const aoOn = P.depthOK && S.ao !== false && (S.ao === true || S.quality === "ultra" || S.quality === "high") && !(opts && opts.noAO) && !P.aoShed;
    U.ao.value = aoOn ? 0.6 : 0;
    U.useDepth.value = dofOn || sunOn || aoOn ? 1 : 0;
    if (!dofOn) U.dof.value.set(0, 1, 0);
    if (sunOn) { U.sunP.value.set(fx.sun[0], fx.sun[1], fx.sun[2]); U.sunC.value.set(fx.sun[3], fx.sun[4], fx.sun[5]); U.rays.value = fx.sun[6]; U.flare.value = fx.sun[7]; } else U.sunP.value.z = 0;
    if (dofOn) U.dof.value.set(fx.dof[0], fx.dof[1], fx.dof[2]);
    U.camNear.value = camera.near; U.camFar.value = camera.far;
    // anti-aliasing: SMAA (default), FXAA (also while the SMAA lookup textures load), or off
    const want = lowQ && S.aa !== "off" ? "fxaa" : S.aa || (S.fxaa === false ? "off" : "smaa");
    const aa = want === "off" ? "off" : want === "fxaa" || !P.smaaE || (P.smReady || 0) < 2 ? "fxaa" : "smaa";
    const fxaaOn = aa === "fxaa";
    pass(P.comp, aa !== "off" ? P.rtComp : null);
    let src = P.rtComp;
    if (taaOn && aa !== "off") {
      // reprojection: this frame's view space -> last frame's clip space, built relative to the camera (precision)
      const T = P.taa.uniforms, out = P.rtHist[P.taaI & 1], hist = P.rtHist[(P.taaI & 1) ^ 1];
      camera.updateMatrixWorld();
      T.invProj.value.copy(camera.projectionMatrix).invert();
      T.reproj.value.copy(P.taaPrevProj).multiply(P.taaPrevView).multiply(camera.matrixWorld);
      T.tCur.value = P.rtComp.texture; T.tHist.value = hist.texture; T.tDepth.value = P.rtScene.depthTexture;
      T.texel.value.set(1 / P.w, 1 / P.h); T.hasHist.value = P.taaHas ? 1 : 0; T.camNear.value = camera.near; T.camFar.value = camera.far;
      pass(P.taa, out);
      P.taaPrevProj.copy(camera.projectionMatrix); P.taaPrevView.copy(camera.matrixWorldInverse); P.taaHas = true;
      src = out;
    }
    // contrast-adaptive sharpening last (Settings ▸ Sharpness); 0 skips the pass
    const sharp0 = S.sharpen != null ? +S.sharpen : 0.45;
    const sharp = P.cas ? RJ.clamp(sharp0 > 0.01 ? sharp0 + (P.sharpBoost || 0) : 0, 0, 1) : 0;
    const casOn = sharp > 0.01 && aa === "smaa"; // FXAA sharpens in its own pass
    const finalRT = casOn ? P.rtAA : null;
    if (aa === "smaa") {
      P.smaaE.uniforms.tDiffuse.value = src.texture;
      pass(P.smaaE, P.smEdges);
      pass(P.smaaW, P.smWeights);
      P.smaaB.uniforms.tColor.value = src.texture;
      pass(P.smaaB, finalRT);
    }
    if (fxaaOn) {
      P.fxaa.uniforms.tDiffuse.value = src.texture;
      P.fxaa.uniforms.resolution.value.set(P.w, P.h); P.fxaa.uniforms.sharp.value = sharp;
      pass(P.fxaa, finalRT);
    }
    if (casOn) {
      P.cas.uniforms.tDiffuse.value = P.rtAA.texture;
      P.cas.uniforms.texel.value.set(1 / P.w, 1 / P.h);
      P.cas.uniforms.sharp.value = sharp;
      pass(P.cas, null);
    }
    PE();
  };
})(window.RJ);

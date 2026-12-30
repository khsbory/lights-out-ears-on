/* Wet planar-reflection ground with puddles/ripples, and GPU-animated falling rain streaks. */
(function (root) {
  'use strict';

  // Software preset ground: one simple unlit MeshBasicMaterial (shares the mapped vertex-colour
  // program with the signs). No Reflector, custom shader or noise lookups; neon puddle reflections
  // and landmark colour pools are baked straight into the ground canvas before first upload.
  function buildGroundSoftware(layout, fogColor, fogDensity) {
    var maps = LOSTextures.ground(layout, true);
    var albedo = maps.albedo, cv = albedo.image, ctx = cv.getContext('2d');
    var W = layout.width, L = layout.length, cw = cv.width, ch = cv.height;
    function mx(x) { return (x / W + 0.5) * cw; }
    function mz(z) { return (0.5 - z / L) * ch; }
    function pool(x, z, rxM, rzM, rgb, alpha) {
      var px = mx(x), py = mz(z), prx = Math.max(1, (rxM / W) * cw), prz = Math.max(1, (rzM / L) * ch), r = Math.max(prx, prz);
      ctx.save(); ctx.translate(px, py); ctx.scale(prx / r, prz / r);
      var g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + alpha + ')');
      g.addColorStop(0.55, 'rgba(' + rgb + ',' + (alpha * 0.42) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = g; ctx.fillRect(-r, -r, r * 2, r * 2); ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    // Soft neon reflections hugging both facades in the wet asphalt.
    var pal = ['255,46,136', '0,229,255', '255,181,46', '157,92,255'], pi = 0;
    for (var z = -L / 2 + 2.0; z < L / 2 - 1.5; z += 2.9, pi++) {
      pool(-W / 2 + 2.1, z, 2.8, 2.3, pal[pi % 4], 0.30);
      pool(W / 2 - 2.1, z + 1.4, 2.8, 2.3, pal[(pi + 1) % 4], 0.30);
    }
    // Brighter coloured pools inside puddles.
    for (var i = 0; i < (layout.groundZones || []).length; i++) {
      var gz = layout.groundZones[i];
      if (gz.material !== 'puddle') continue;
      pool(gz.x, gz.z, gz.w * 0.62, gz.d * 0.62, pal[i % 4], 0.46);
      pool(gz.x, gz.z, gz.w * 0.34, gz.d * 0.34, pal[(i + 1) % 4], 0.24);
    }
    var dest = layout.destination || { x: 0, z: -L / 2 };
    var vend = (layout.soundSources && layout.soundSources.vending) || { x: 0, z: 0 };
    pool(dest.x * 0.85, dest.z, 3.4, 3.2, '255,148,51', 0.52);
    pool(vend.x + (vend.x > 0 ? -1.1 : 1.1), vend.z, 2.5, 2.5, '95,216,255', 0.42);
    ctx.globalCompositeOperation = 'source-over';

    albedo.flipY = false; // align canvas rows directly with plane UV v = 0.5 - z/L
    albedo.encoding = THREE.sRGBEncoding;
    albedo.anisotropy = 1;
    albedo.needsUpdate = true;

    var geo = new THREE.PlaneGeometry(W, L);
    var n = geo.attributes.position.count, cols = new Float32Array(n * 3);
    for (var k = 0; k < cols.length; k++) cols[k] = 1;
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    var mat = new THREE.MeshBasicMaterial({
      map: albedo, color: new THREE.Color(1.3, 1.35, 1.5), vertexColors: true, fog: true
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.0;
    return {
      mesh: mesh,
      update: function () {},
      setQuality: function () {}
    };
  }

  function buildGround(layout, fogColor, fogDensity, initialQuality, preset) {
    if (preset === 'software') return buildGroundSoftware(layout, fogColor, fogDensity);
    var maps = LOSTextures.ground(layout), noise = LOSTextures.noise();
    var size0 = initialQuality === 'low' ? 384 : 768;
    var shader = {
      uniforms: {
        color: { value: new THREE.Color(0xffffff) },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uAlbedo: { value: maps.albedo },
        uMask: { value: maps.mask },
        uNoise: { value: noise },
        uSize: { value: new THREE.Vector2(layout.width, layout.length) },
        uTime: { value: 0 },
        uRain: { value: 1.0 },
        uFogColor: { value: fogColor },
        uFogDensity: { value: fogDensity },
        uBrightness: { value: 1.0 },
        uReflBoost: { value: 1.0 },
        uReveal: { value: 0.0 }
      },
      vertexShader: [
        'uniform mat4 textureMatrix;',
        'varying vec4 vUv;',
        'varying vec3 vWorld;',
        'varying vec3 vViewDir;',
        'void main() {',
        '  vUv = textureMatrix * vec4(position, 1.0);',
        '  vec4 wp = modelMatrix * vec4(position, 1.0);',
        '  vWorld = wp.xyz;',
        '  vViewDir = cameraPosition - wp.xyz;',
        '  gl_Position = projectionMatrix * viewMatrix * wp;',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 color;',
        'uniform sampler2D tDiffuse;',
        'uniform sampler2D uAlbedo;',
        'uniform sampler2D uMask;',
        'uniform sampler2D uNoise;',
        'uniform vec2 uSize;',
        'uniform float uTime;',
        'uniform float uRain;',
        'uniform vec3 uFogColor;',
        'uniform float uFogDensity;',
        'uniform float uBrightness;',
        'uniform float uReflBoost;',
        'uniform float uReveal;',
        'varying vec4 vUv;',
        'varying vec3 vWorld;',
        'varying vec3 vViewDir;',
        'float hash21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }',
        'vec3 rippleCell(vec2 p, float t) {',
        '  vec2 cell = floor(p), f = fract(p) - 0.5;',
        '  float h = hash21(cell);',
        '  float life = fract(t * 0.72 + h);',
        '  vec2 centre = (vec2(h, fract(h * 17.31)) - 0.5) * 0.45;',
        '  vec2 dv = f - centre;',
        '  float d = length(dv) + 0.0001;',
        '  float band = (d - life * 0.46) * 32.0;',
        '  float ring = exp(-band * band) * (1.0 - life) * smoothstep(0.0, 0.1, life);',
        '  return vec3(ring, (dv / d) * band * ring);',
        '}',
        'void main() {',
        '  vec2 guv = vec2(vWorld.x / uSize.x + 0.5, 0.5 - vWorld.z / uSize.y);',
        '  vec3 alb = texture2D(uAlbedo, guv).rgb;',
        '  vec3 mask = texture2D(uMask, guv).rgb;',
        '  float puddle = smoothstep(0.32, 0.9, mask.r);',
        '  vec2 n1 = texture2D(uNoise, vWorld.xz * 0.32 + vec2(uTime * 0.014, -uTime * 0.011)).rg - 0.5;',
        '  vec2 n2 = texture2D(uNoise, vWorld.xz * 0.83 - vec2(uTime * 0.018, uTime * 0.016)).rg - 0.5;',
        '  vec2 micro = (n1 * 0.65 + n2 * 0.35) * mix(0.012, 0.0022, puddle);',
        '  vec3 r1 = rippleCell(vWorld.xz * 2.5, uTime);',
        '  vec3 r2 = rippleCell(vWorld.xz * 3.3 + 11.7, uTime * 0.87 + 3.1);',
        '  vec2 distort = micro + (r1.yz + r2.yz) * 0.00045 * uRain;',
        '  vec4 pUv = vUv;',
        '  pUv.xy += distort * pUv.w;',
        '  vec3 sharp = texture2DProj(tDiffuse, pUv).rgb;',
        '  vec2 bs = vec2(0.0042, 0.0042) * pUv.w;',
        '  vec3 blur = (texture2DProj(tDiffuse, pUv + vec4(bs.x, bs.y, 0.0, 0.0)).rgb',
        '    + texture2DProj(tDiffuse, pUv + vec4(-bs.x, bs.y, 0.0, 0.0)).rgb',
        '    + texture2DProj(tDiffuse, pUv + vec4(bs.x, -bs.y, 0.0, 0.0)).rgb',
        '    + texture2DProj(tDiffuse, pUv + vec4(-bs.x, -bs.y, 0.0, 0.0)).rgb) * 0.25;',
        '  vec3 refl = mix(blur, sharp, puddle);',
        '  float ndv = clamp(normalize(vViewDir).y, 0.0, 1.0);',
        '  float fresnel = pow(1.0 - ndv, 3.0);',
        '  float strength = mix(0.3, 0.72, puddle) + fresnel * 0.12;',
        '  vec3 base = pow(alb, vec3(2.2)) * 1.8 * (0.75 + mask.g * 0.6) + vec3(0.004, 0.007, 0.013) * (1.0 - puddle * 0.5);',
        '  float rim = (r1.x + r2.x) * puddle * 0.012 * uRain;',
        '  vec3 col = base * (1.0 - strength * 0.5) + refl * color * strength * uReflBoost + vec3(0.35, 0.5, 0.7) * rim * uReflBoost;',
        '  float dist = length(vViewDir);',
        '  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);',
        '  col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0)) * uBrightness;',
        '  if (uReveal > 0.5) {',
        '    float texL = dot(alb, vec3(0.3, 0.5, 0.2));',
        '    float grain = (texture2D(uNoise, vWorld.xz * 0.55).r - 0.5) * 0.12;',
        '    vec3 darkBase = vec3(0.021, 0.030, 0.046) * (0.78 + texL * 1.7 + grain);',
        '    col = darkBase * uBrightness;',
        '  }',
        '  gl_FragColor = vec4(col, 1.0);',
        '}'
      ].join('\n')
    };

    var geo = new THREE.PlaneGeometry(layout.width, layout.length);
    var ground = new THREE.Reflector(geo, {
      textureWidth: size0, textureHeight: size0,
      clipBias: 0.003, color: 0xffffff, shader: shader, multisample: 0
    });
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = 0.0;

    return {
      mesh: ground,
      update: function (time, reduced) {
        ground.material.uniforms.uTime.value = time;
        ground.material.uniforms.uRain.value = reduced ? 0.0 : 1.0;
      },
      setQuality: function (q) {
        var sz = q === 'low' ? 384 : 768, rt = ground.getRenderTarget && ground.getRenderTarget();
        if (rt && rt.setSize && (rt.width !== sz || rt.height !== sz)) rt.setSize(sz, sz);
      }
    };
  }

  function buildRain(layout, preset) {
    var N = preset === 'software' ? 480 : 1500;
    var H = 18, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), spd = new Float32Array(N * 2);
    var seed = 777, rnd = function () { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (var i = 0; i < N; i++) {
      var x = (rnd() - 0.5) * (layout.width + 4), y = rnd() * H, z = (rnd() - 0.5) * (layout.length + 4), s = 8.5 + rnd() * 5.5;
      for (var k = 0; k < 2; k++) {
        var v = i * 2 + k;
        pos[v * 3] = x; pos[v * 3 + 1] = y; pos[v * 3 + 2] = z;
        end[v] = k; spd[v] = s;
      }
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(spd, 1));
    var mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uHeight: { value: H }, uColor: { value: new THREE.Color(0x8fc2ff) } },
      vertexShader: [
        'uniform float uTime; uniform float uHeight;',
        'attribute float aEnd; attribute float aSpeed;',
        'varying float vAlpha;',
        'void main() {',
        '  float y = mod(position.y - uTime * aSpeed, uHeight);',
        '  float len = 0.28 + aSpeed * 0.02;',
        '  vec3 p = vec3(position.x + aEnd * 0.05, y + aEnd * len, position.z + aEnd * 0.03);',
        '  vec4 mv = modelViewMatrix * vec4(p, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  vAlpha = clamp(1.0 - (-mv.z) / 58.0, 0.06, 0.55) * (1.0 - aEnd * 0.65);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'uniform vec3 uColor; varying float vAlpha;',
        'void main() { gl_FragColor = vec4(uColor, vAlpha * 0.5); }'
      ].join('\n'),
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending
    });
    var rain = new THREE.LineSegments(geo, mat);
    rain.frustumCulled = false;
    rain.renderOrder = 3;
    var countScale = 1;

    return {
      mesh: rain,
      update: function (time, reduced, quality) {
        mat.uniforms.uTime.value = time;
        var base = preset === 'software' ? (quality === 'low' ? 360 : 480) : (quality === 'low' ? 650 : N);
        if (reduced) base = 320;
        base = Math.min(N, base);
        geo.setDrawRange(0, Math.floor(base * countScale) * 2);
      },
      setCountScale: function (s) { countScale = s; }
    };
  }

  root.LOSEffects = { buildGround: buildGround, buildRain: buildRain };
})(window);

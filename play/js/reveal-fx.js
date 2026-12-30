/* Reveal FX: thick luminous cyan path (~2.5x core) with hot bright core, soft glow, always on top; spark pool. */
(function (root) {
  'use strict';

  function makeRibbon(curve, seg, yPos, isGlow) {
    var positions = new Float32Array(seg * 6 * 3), sides = new Float32Array(seg * 6 * 3), uvs = new Float32Array(seg * 6 * 2);
    var p = new THREE.Vector3(), t = new THREE.Vector3();
    function pushVertex(idx, pt, sx, sz, sideSign, u, v) {
      positions[idx * 3] = pt.x; positions[idx * 3 + 1] = yPos; positions[idx * 3 + 2] = pt.z;
      sides[idx * 3] = sx * sideSign; sides[idx * 3 + 1] = 0; sides[idx * 3 + 2] = sz * sideSign;
      uvs[idx * 2] = v; uvs[idx * 2 + 1] = u;
    }
    for (var i = 0; i < seg; i++) {
      var u0 = i / seg, u1 = (i + 1) / seg;
      curve.getPointAt(Math.max(0, Math.min(1, u0)), p);
      curve.getTangentAt(Math.max(0, Math.min(1, u0)), t);
      var len0 = Math.hypot(t.x, t.z) || 1, sx0 = -t.z / len0, sz0 = t.x / len0, pt0 = p.clone();
      curve.getPointAt(Math.max(0, Math.min(1, u1)), p);
      curve.getTangentAt(Math.max(0, Math.min(1, u1)), t);
      var len1 = Math.hypot(t.x, t.z) || 1, sx1 = -t.z / len1, sz1 = t.x / len1, pt1 = p.clone();
      var base = i * 6;
      pushVertex(base, pt0, sx0, sz0, -1, u0, 0);
      pushVertex(base + 1, pt0, sx0, sz0, 1, u0, 1);
      pushVertex(base + 2, pt1, sx1, sz1, -1, u1, 0);
      pushVertex(base + 3, pt0, sx0, sz0, 1, u0, 1);
      pushVertex(base + 4, pt1, sx1, sz1, 1, u1, 1);
      pushVertex(base + 5, pt1, sx1, sz1, -1, u1, 0);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aSide', new THREE.BufferAttribute(sides, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setDrawRange(0, 0);

    var mat = new THREE.ShaderMaterial({
      uniforms: { uHalfW: { value: 0.3 } },
      vertexShader: [
        'attribute vec3 aSide; uniform float uHalfW;',
        'varying vec2 vUv;',
        'void main() {',
        '  vUv = uv;',
        '  vec3 wp = position + aSide * uHalfW;',
        '  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);',
        '}'
      ].join('\n'),
      fragmentShader: isGlow ? [
        'varying vec2 vUv;',
        'void main() {',
        '  float d = abs(vUv.x - 0.5) * 2.0;',
        '  float k = max(0.0, 1.0 - d);',
        '  float a = pow(k, 2.1) * 0.88;',
        '  vec3 col = mix(vec3(0.02, 0.5, 0.95), vec3(0.12, 0.95, 1.25), k * k);',
        '  gl_FragColor = vec4(col, a);',
        '}'
      ].join('\n') : [
        'varying vec2 vUv;',
        'void main() {',
        '  float d = abs(vUv.x - 0.5) * 2.0;',
        '  float a = 1.0 - smoothstep(0.88, 1.0, d);',
        '  float centre = exp(-d * d * 13.0);',
        '  vec3 cyan = vec3(0.08, 0.92, 1.15);',
        '  vec3 hot = vec3(1.1, 1.5, 1.6);',
        '  gl_FragColor = vec4(mix(cyan, hot, centre), a);',
        '}'
      ].join('\n'),
      transparent: true,
      blending: isGlow ? THREE.AdditiveBlending : THREE.NormalBlending,
      depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false
    });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    return { mesh: mesh, geo: geo, mat: mat };
  }

  function createPathFX(group, curve, disposables) {
    curve.arcLengthDivisions = Math.max(400, curve.arcLengthDivisions || 400);
    curve.updateArcLengths();
    var curveLen = Math.max(1, curve.getLength());
    var seg = Math.max(48, Math.min(2000, Math.ceil(curveLen * 26)));
    var glow = makeRibbon(curve, seg, 0.16, true);
    var core = makeRibbon(curve, seg, 0.18, false);
    glow.mesh.renderOrder = 30; core.mesh.renderOrder = 31;
    group.add(glow.mesh); group.add(core.mesh);
    disposables.push(glow.geo, glow.mat, core.geo, core.mat);

    return {
      setWidth: function (coreHalfW) {
        var chw = Math.max(0.1, Math.min(0.8, coreHalfW || 0.375));
        var ghw = chw * 2.4;
        core.mat.uniforms.uHalfW.value = chw;
        glow.mat.uniforms.uHalfW.value = ghw;
      },
      setProgress: function (p) {
        var segsDrawn = p <= 0 ? 0 : Math.min(seg, Math.floor(seg * Math.min(1, p) + 1e-4));
        if (p >= 1) segsDrawn = seg;
        core.geo.setDrawRange(0, segsDrawn * 6);
        glow.geo.setDrawRange(0, segsDrawn * 6);
      }
    };
  }

  function createSparks(maxCount) {
    var N = maxCount || 400;
    var pos = new Float32Array(N * 3), col = new Float32Array(N * 3), sz = new Float32Array(N);
    var vx = new Float32Array(N), vy = new Float32Array(N), vz = new Float32Array(N);
    var age = new Float32Array(N), life = new Float32Array(N);
    var br = new Float32Array(N), bg = new Float32Array(N), bb = new Float32Array(N), baseSz = new Float32Array(N), grav = new Float32Array(N);
    for (var i = 0; i < N; i++) { life[i] = 1; age[i] = 1; }

    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));

    var mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 1400 } },
      vertexShader: [
        'attribute vec3 aColor; attribute float aSize; uniform float uScale;',
        'varying vec3 vColor;',
        'void main() {',
        '  vColor = aColor;',
        '  vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        '  gl_Position = projectionMatrix * mv;',
        '  gl_PointSize = clamp(aSize * uScale / max(0.5, -mv.z), 0.0, 11.0);',
        '}'
      ].join('\n'),
      fragmentShader: [
        'varying vec3 vColor;',
        'void main() {',
        '  float d = length(gl_PointCoord - 0.5) * 2.0;',
        '  if (d >= 1.0) discard;',
        '  float a = 1.0 - d * d;',
        '  vec3 c = min(vColor, vec3(1.3));',
        '  gl_FragColor = vec4(c * a * a, 1.0);',
        '}'
      ].join('\n'),
      transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false
    });
    var points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    points.renderOrder = 34;

    var cursor = 0;
    return {
      points: points,
      setViewScale: function (s) { mat.uniforms.uScale.value = s; },
      emit: function (x, y, z, ivx, ivy, ivz, r, g, b, lifeSec, size, gravity) {
        var k = cursor;
        cursor = (cursor + 1) % N;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        vx[k] = ivx; vy[k] = ivy; vz[k] = ivz;
        age[k] = 0; life[k] = Math.max(0.05, lifeSec || 0.5);
        br[k] = r; bg[k] = g; bb[k] = b;
        baseSz[k] = Math.min(0.2, size || 0.13); grav[k] = gravity === undefined ? 8 : gravity;
        col[k * 3] = r; col[k * 3 + 1] = g; col[k * 3 + 2] = b; sz[k] = baseSz[k];
      },
      update: function (dt) {
        dt = Math.min(0.1, Math.max(0, dt || 0));
        var damp = Math.exp(-dt * 2.8);
        for (var i = 0; i < N; i++) {
          if (age[i] >= life[i]) { if (sz[i] !== 0) { sz[i] = 0; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; } continue; }
          age[i] += dt;
          if (age[i] >= life[i]) { sz[i] = 0; col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 0; continue; }
          var k = 1 - age[i] / life[i];
          vx[i] *= damp; vz[i] *= damp;
          vy[i] = vy[i] * damp - grav[i] * dt;
          pos[i * 3] += vx[i] * dt; pos[i * 3 + 1] += vy[i] * dt; pos[i * 3 + 2] += vz[i] * dt;
          if (pos[i * 3 + 1] < 0.06) { pos[i * 3 + 1] = 0.06; vy[i] = Math.abs(vy[i]) * 0.35; }
          col[i * 3] = br[i] * k; col[i * 3 + 1] = bg[i] * k; col[i * 3 + 2] = bb[i] * k;
          sz[i] = baseSz[i] * (0.4 + 0.6 * k);
        }
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aColor.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
      },
      dispose: function () { geo.dispose(); mat.dispose(); }
    };
  }

  root.LOSRevealFx = { createPathFX: createPathFX, createSparks: createSparks };
})(typeof window !== 'undefined' ? window : globalThis);

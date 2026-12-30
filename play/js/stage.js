/* Stage helpers: grade shader, HDR/MSAA composer targets, renderer quality control, disposal. */
(function (root) {
  'use strict';

  function gradeShader() {
    return {
      uniforms: { tDiffuse: { value: null }, uExposure: { value: 1.0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: [
        'uniform sampler2D tDiffuse; uniform float uExposure; varying vec2 vUv;',
        'vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }',
        'float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }',
        'void main() {',
        '  vec3 col = max(texture2D(tDiffuse, vUv).rgb, vec3(0.0)) * uExposure;',
        '  col = aces(col); col = pow(col, vec3(1.0 / 2.2));',
        '  vec2 d = vUv - 0.5; col *= 1.0 - dot(d, d) * 0.35;',
        '  float n1 = hash12(gl_FragCoord.xy), n2 = hash12(gl_FragCoord.xy + vec2(19.19, 47.77));',
        '  col += (n1 + n2 - 1.0) * (1.1 / 255.0);',
        '  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);',
        '}'
      ].join('\n')
    };
  }

  var hdrState = null;
  function hdrInfo(renderer) {
    if (hdrState) return hdrState;
    hdrState = { ok: false, samples: 0 };
    try {
      if (!renderer.capabilities || !renderer.capabilities.isWebGL2) return hdrState;
      var gl = renderer.getContext();
      if (!gl) return hdrState;
      var ext = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float');
      if (!ext) return hdrState;
      var maxS = gl.getParameter(gl.MAX_SAMPLES) || 0;
      var samples = Math.min(4, maxS);
      var rt = new THREE.WebGLRenderTarget(16, 16, {
        type: THREE.HalfFloatType, samples: samples, depthBuffer: true, stencilBuffer: false
      });
      var prev = renderer.getRenderTarget();
      try {
        renderer.setRenderTarget(rt);
        hdrState.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
        hdrState.samples = samples;
      } finally {
        renderer.setRenderTarget(prev);
        rt.dispose();
      }
    } catch (e) {
      hdrState = { ok: false, samples: 0 };
    }
    return hdrState;
  }

  function makeTarget(w, h, hdr, samples) {
    var opts = { depthBuffer: true, stencilBuffer: false };
    if (hdr) { opts.type = THREE.HalfFloatType; opts.samples = samples; }
    else { opts.type = THREE.UnsignedByteType; opts.samples = 0; }
    return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), opts);
  }

  function syncBloomType(composer, hdr) {
    for (var i = 0; i < composer.passes.length; i++) {
      var p = composer.passes[i];
      if (!p || !p.renderTargetBright || !p.renderTargetsHorizontal) continue;
      var type = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
      var rts = [p.renderTargetBright].concat(p.renderTargetsHorizontal, p.renderTargetsVertical || []);
      for (var j = 0; j < rts.length; j++) {
        if (rts[j] && rts[j].texture && rts[j].texture.type !== type) {
          rts[j].texture.type = type;
          rts[j].dispose();
        }
      }
    }
  }

  function resetComposerTargets(composer, renderer, w, h, pixelRatio, quality) {
    var useHdr = quality === 'high' && hdrInfo(renderer).ok;
    var samples = useHdr ? hdrInfo(renderer).samples : 0;
    var pw = Math.max(1, Math.round(w * pixelRatio)), ph = Math.max(1, Math.round(h * pixelRatio));
    var rt1 = makeTarget(pw, ph, useHdr, samples), rt2 = makeTarget(pw, ph, useHdr, samples);
    rt1.texture.name = 'EffectComposer.rt1'; rt2.texture.name = 'EffectComposer.rt2';
    var old1 = composer.renderTarget1, old2 = composer.renderTarget2;
    composer.renderTarget1 = rt1; composer.renderTarget2 = rt2;
    composer.readBuffer = rt2; composer.writeBuffer = rt1;
    if (old1 && old1 !== rt1) old1.dispose();
    if (old2 && old2 !== rt2) old2.dispose();
    syncBloomType(composer, useHdr);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
  }

  function fovForAspect(aspect) {
    if (aspect >= 1.25) return 62;
    return Math.min(102, 62 * Math.pow(1.25 / Math.max(aspect, 0.2), 0.62));
  }

  // Detect software WebGL rasterizers via WEBGL_debug_renderer_info (before building heavy assets).
  function detectSoftware(gl) {
    var rendererStr = '', vendorStr = '';
    if (gl) {
      try {
        var ext = gl.getExtension('WEBGL_debug_renderer_info');
        if (ext) {
          rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
          vendorStr = String(gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) || '');
        }
      } catch (e) { /* ignore unmasked query failures */ }
      if (!rendererStr) {
        try { rendererStr = String(gl.getParameter(gl.RENDERER) || ''); } catch (e2) { /* ignore */ }
      }
    }
    var software = /swiftshader|llvmpipe|software|basic render/i.test(rendererStr + ' ' + vendorStr);
    return { software: software, renderer: rendererStr };
  }

  function createQuality(renderer, composer, camera, mode, hooks) {
    hooks = hooks || {};
    var software = hooks.preset === 'software' && mode !== 'high';
    var current = software ? 'low' : ((mode === 'low' || mode === 'high') ? mode : 'high');
    var scale = software ? 0.5 : (current === 'low' ? 0.72 : 1.0);
    var baseDpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var autoDone = mode !== 'auto';
    var w = window.innerWidth || 1280, h = window.innerHeight || 720;
    var bootDoneAt = performance.now(), lastNow = bootDoneAt, slowWindows = 0, windowFrames = 0, windowTimeMs = 0;
    var targetQ = null;

    function pr(q) { return q === 'low' ? (software ? scale : Math.max(0.45, baseDpr * scale)) : baseDpr * scale; }

    function applySizes() {
      camera.aspect = w / h; camera.fov = fovForAspect(camera.aspect); camera.updateProjectionMatrix();
      renderer.setPixelRatio(pr(current)); renderer.setSize(w, h);
      if (composer) { composer.setPixelRatio(pr(current)); composer.setSize(w, h); }
    }

    function syncTarget() {
      targetQ = current;
      if (composer) resetComposerTargets(composer, renderer, w, h, pr(current), current);
    }

    function apply(q, newScale, world) {
      if (q !== 'high' && q !== 'low') return;
      var qChanged = q !== current || targetQ !== q;
      current = q;
      scale = typeof newScale === 'number' ? newScale : (q === 'low' ? (software ? 0.5 : 0.72) : 1.0);
      if (qChanged) syncTarget();
      applySizes();
      if (world) world.setQuality(q);
      if (hooks && hooks.onChange) hooks.onChange(q);
    }

    function resize(nw, nh) { w = nw || 800; h = nh || 600; applySizes(); }

    function auto(now, canRun) {
      var dt = Math.max(0, now - lastNow);
      lastNow = now; // Always keep lastNow current, even during boot wait or non-title phases.
      if (autoDone) return;
      if (!canRun || now - bootDoneAt < 700) {
        windowFrames = 0; windowTimeMs = 0; slowWindows = 0;
        return;
      }
      if (dt > 180) {
        // Ignore isolated stalls / tab switches instead of counting them as sustained slow frames.
        windowFrames = 0; windowTimeMs = 0;
        return;
      }
      windowFrames++; windowTimeMs += dt;
      if (windowTimeMs >= 850 && windowFrames >= 20) {
        var avgMs = windowTimeMs / windowFrames;
        windowFrames = 0; windowTimeMs = 0;
        var slow = avgMs > 36 || (avgMs > 29.5 && slowWindows >= 1);
        if (slow) slowWindows++; else if (avgMs <= 29.5) slowWindows = 0;
        // Require sustained slowness across consecutive windows before stepping down.
        if ((avgMs > 36 && slowWindows >= 2) || slowWindows >= 3) {
          if (current === 'high') apply('low', 0.72, hooks.getWorld());
          else if (scale > 0.53) apply('low', Math.max(0.5, scale - 0.14), hooks.getWorld());
          else { apply('low', 0.5, hooks.getWorld()); autoDone = true; }
          slowWindows = 0;
        } else if (avgMs <= 24 && now - bootDoneAt > 6000) {
          autoDone = true;
        }
      }
    }

    syncTarget();
    applySizes();

    return {
      initial: function () { return current; },
      get: function () { return current; },
      applySizes: applySizes,
      resize: resize,
      apply: apply,
      auto: auto,
      markBootDone: function () { bootDoneAt = performance.now(); lastNow = bootDoneAt; windowFrames = 0; windowTimeMs = 0; slowWindows = 0; },
      force: function (q) { autoDone = true; apply(q, undefined, hooks.getWorld()); }
    };
  }

  function disposeSceneChildren(scene, renderer) {
    var geos = [], mats = [], texs = [];
    function dispTex(tx) {
      if (tx && tx.isTexture && texs.indexOf(tx) < 0) { texs.push(tx); try { tx.dispose(); } catch (e) {} }
    }
    function dispMat(m) {
      if (!m || mats.indexOf(m) >= 0) return;
      mats.push(m);
      for (var k in m) if (m[k] && m[k].isTexture) dispTex(m[k]);
      if (m.uniforms) {
        for (var u in m.uniforms) {
          var v = m.uniforms[u] && m.uniforms[u].value;
          if (v && v.isTexture) dispTex(v);
        }
      }
      try { m.dispose(); } catch (e) {}
    }
    scene.children.slice().forEach(function (child) {
      child.traverse(function (obj) {
        if (obj.isReflector && obj.getRenderTarget) {
          var rt = obj.getRenderTarget();
          if (rt) { if (rt.texture) dispTex(rt.texture); try { rt.dispose(); } catch (e) {} }
        }
        if (obj.geometry && geos.indexOf(obj.geometry) < 0) {
          geos.push(obj.geometry);
          try { obj.geometry.dispose(); } catch (e) {}
        }
        if (obj.material) (Array.isArray(obj.material) ? obj.material : [obj.material]).forEach(dispMat);
      });
      scene.remove(child);
    });
    if (renderer && renderer.renderLists) renderer.renderLists.dispose();
  }

  root.LOSStage = {
    gradeShader: gradeShader, createQuality: createQuality, disposeSceneChildren: disposeSceneChildren,
    makeTarget: makeTarget, resetComposerTargets: resetComposerTargets, hdrInfo: hdrInfo,
    detectSoftware: detectSoftware
  };
})(typeof window !== 'undefined' ? window : globalThis);

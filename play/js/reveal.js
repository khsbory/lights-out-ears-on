/* Lights-on reveal: cut straight from black to overhead view (0.35 s fade from black), <=5% gentle settle
   over 1.5 s along the same view ray, thick bright path drawn in 1.5 s, markers on the same timing. */
(function (root) {
  'use strict';

  if (typeof document !== 'undefined' && document.body && root.LOSI18n && root.LOSI18n.queryParam) {
    var vq = root.LOSI18n.queryParam('video');
    if (vq === '1' || vq === 'true') document.body.classList.add('reveal-video');
  }

  function isVideoMode() {
    if (root.LOSRevealCamera && root.LOSRevealCamera.isVideoMode) return root.LOSRevealCamera.isVideoMode();
    return false;
  }

  function create(opts) {
    var scene = opts.scene, camera = opts.camera, getWorld = opts.getWorld, bloomPass = opts.bloomPass;
    var t = function (k) { return root.LOSI18n ? root.LOSI18n.t(k) : k; };
    var FOV = 26, FADE_SEC = 0.35, SETTLE_SEC = 1.5, TRACE_SEC = 1.5;
    var active = false, startMs = 0, progress = 1, layout = null, arrived = false, reducedNow = false, videoMode = false;
    var group = null, markers = null, labelLayer = document.getElementById('reveal-labels'), fadeEl = document.getElementById('reveal-fade');
    var curve = null, pathFX = null, headGroup = null, sparks = null, ownDisposables = [];
    var hideState = [], revOnlyState = null, activeWorld = null, lastFree = null;
    var savedFog = 0.014, savedGroundFog = 0.014, savedGroundBright = 1, savedReflBoost = 1, savedGroundReveal = 0;
    var savedBloom = 0.5, savedBloomRadius = 0.45, savedBloomThreshold = 0.85;
    var overheadFar = 360, pathHalfW = 0.375, lastTickMs = 0, lastDist = 60, lastStats = null;
    var toPos = new THREE.Vector3(), toQuat = new THREE.Quaternion(), toUp = new THREE.Vector3(0, 1, 0), viewDir = new THREE.Vector3(0, 1, 0);
    var scratch = new THREE.PerspectiveCamera(FOV, 1, 0.1, 600);

    function isReduced() { return opts.isReduced ? !!opts.isReduced() : false; }

    function ensureFadeEl() {
      if (!fadeEl) fadeEl = document.getElementById('reveal-fade');
      if (!fadeEl) { fadeEl = document.createElement('div'); fadeEl.id = 'reveal-fade'; fadeEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(fadeEl); }
      fadeEl.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;background:#000;opacity:0;pointer-events:none;z-index:26;display:none;';
      return fadeEl;
    }
    function showFade(a) { var el = ensureFadeEl(); el.style.display = 'block'; el.style.opacity = String(a); }
    function hideFade() {
      var el = document.getElementById('reveal-fade');
      if (el) { el.style.display = 'none'; el.style.opacity = '0'; fadeEl = el; }
    }

    function computeOverhead() {
      var extraRings = [];
      if (videoMode && lastStats) {
        (lastStats.bumpItems || []).forEach(function (it) {
          var o = it.obj, w = o.w || 0.5, d = o.d || 0.5, rr = (Math.max(w, d) * 0.62 + 0.42) * 1.45;
          extraRings.push({ x: o.x, z: o.z, r: rr * 1.06 + 0.15 });
        });
        (lastStats.nearItems || []).forEach(function (it) {
          var o = it.obj, w = o.w || 0.5, d = o.d || 0.5, rr = (Math.max(w, d) * 0.62 + 0.34) * 1.35 + 0.32;
          extraRings.push({ x: o.x, z: o.z, r: rr + 0.15 });
        });
      }
      var res = root.LOSRevealCamera.fit(layout, FOV, toPos, toQuat, toUp, scratch, extraRings);
      overheadFar = res.far; lastFree = res.free; lastDist = res.dist || 60;
      viewDir.set(0, 0, 1).applyQuaternion(toQuat).normalize();
      pathHalfW = 0.375; // 2.5x the original 0.15 m half-width.
      if (pathFX) pathFX.setWidth(pathHalfW);
    }

    function applyPose(elapsedSec, reduced) {
      camera.up.copy(toUp);
      if (reduced) camera.position.copy(toPos);
      else {
        var sk = Math.min(1, Math.max(0, elapsedSec / SETTLE_SEC)), se = sk * sk * (3 - 2 * sk);
        var off = 0.05 * lastDist * (1 - se); // Starts at most 5% farther along exact view direction.
        camera.position.copy(toPos).addScaledVector(viewDir, off);
      }
      camera.quaternion.copy(toQuat);
      camera.fov = FOV; camera.far = overheadFar; camera.aspect = (window.innerWidth || 1) / (window.innerHeight || 1);
      camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    }

    function fracForTime(pts, cum, total, tEv) {
      if (!pts.length || total < 1e-4) return 0;
      tEv = Math.max(pts[0].t, tEv || 0);
      var i = 0;
      while (i < pts.length - 2 && pts[i + 1].t < tEv) i++;
      var a = pts[i], b = pts[i + 1], dt = b.t - a.t;
      var k = dt > 1e-6 ? Math.max(0, Math.min(1, (tEv - a.t) / dt)) : 1;
      var dist = cum[i] + (cum[i + 1] - cum[i]) * k;
      return Math.max(0.01, Math.min(0.995, dist / total));
    }

    function buildPath(rec, stats) {
      var raw = (rec.path && rec.path.length ? rec.path : [{ t: 0, x: layout.start.x, z: layout.start.z }]).map(function (p) {
        return { t: p.t || 0, x: p.x, z: p.z };
      });
      var ex = stats.endX, ez = stats.endZ, last = raw[raw.length - 1];
      if (Math.hypot(last.x - ex, last.z - ez) > 0.01) raw.push({ t: Math.max(last.t, rec.elapsed || 0), x: ex, z: ez });
      else last.t = Math.max(last.t, rec.elapsed || 0);

      var cum = [0], total = 0;
      for (var i = 1; i < raw.length; i++) {
        total += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].z - raw[i - 1].z);
        cum.push(total);
      }
      var vecs = [];
      for (var j = 0; j < raw.length; j++) {
        var v = new THREE.Vector3(raw[j].x, 0.15, raw[j].z);
        if (!vecs.length || vecs[vecs.length - 1].distanceTo(v) >= 0.03) vecs.push(v);
      }
      if (vecs.length < 2) {
        var h = layout.start.heading || 0;
        vecs.push(new THREE.Vector3(vecs[0].x + Math.sin(h) * 0.08 + 0.04, 0.15, vecs[0].z - Math.cos(h) * 0.08));
      }
      curve = new THREE.CatmullRomCurve3(vecs, false, 'centripetal', 0.5);
      curve.arcLengthDivisions = Math.max(300, vecs.length * 6);
      curve.updateArcLengths();

      pathFX = root.LOSRevealFx.createPathFX(group, curve, ownDisposables);
      pathFX.setWidth(pathHalfW);

      headGroup = new THREE.Group();
      var headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 1.8, 2.0), depthTest: false, depthWrite: false, fog: false });
      var sphere = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), headMat); sphere.renderOrder = 32;
      var spriteMat = new THREE.SpriteMaterial({
        map: root.LOSTextures ? root.LOSTextures.glow() : null, color: new THREE.Color(0.1, 0.8, 1.0),
        blending: THREE.AdditiveBlending, transparent: true, opacity: 0.6, depthWrite: false, depthTest: false, fog: false
      });
      var sprite = new THREE.Sprite(spriteMat); sprite.scale.set(1.5, 1.5, 1); sprite.renderOrder = 33;
      headGroup.add(sphere); headGroup.add(sprite);
      headGroup.position.set(vecs[0].x, 0.22, vecs[0].z);
      group.add(headGroup);
      ownDisposables.push(sphere.geometry, headMat, spriteMat);
      return { raw: raw, cum: cum, total: total };
    }

    function setDrawProgress(p) {
      if (!curve || !pathFX) return;
      pathFX.setProgress(p);
      if (headGroup) {
        var hp = curve.getPointAt(Math.max(0, Math.min(1, p)));
        headGroup.position.set(hp.x, 0.22, hp.z);
        headGroup.visible = p > 0.002 && p < 0.995 && !reducedNow;
      }
    }

    function emitHeadSparks(reduced) {
      if (!sparks || reduced || progress <= 0.004 || progress >= 0.995 || !headGroup) return;
      var a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.2;
      sparks.emit(headGroup.position.x, 0.24, headGroup.position.z,
        Math.cos(a) * sp, 0.4 + Math.random() * 1.0, Math.sin(a) * sp,
        0.1, 0.95, 1.25, 0.18 + Math.random() * 0.18, 0.09 + Math.random() * 0.04, 7);
    }

    var tmpP = new THREE.Vector3(), tmpQ = new THREE.Vector3();
    function computePathScreen() {
      var W = window.innerWidth || 1, H = window.innerHeight || 1, pts = [], N = 110, i;
      for (i = 0; i <= N; i++) {
        curve.getPointAt(i / N, tmpP);
        tmpP.project(camera);
        pts.push({ x: (tmpP.x * 0.5 + 0.5) * W, y: (-tmpP.y * 0.5 + 0.5) * H });
      }
      curve.getPointAt(0.5, tmpP); tmpQ.set(tmpP.x + 1, 0.18, tmpP.z).project(camera);
      var x0 = (tmpP.x * 0.5 + 0.5) * W, y0 = (-tmpP.y * 0.5 + 0.5) * H;
      var x1 = (tmpQ.x * 0.5 + 0.5) * W, y1 = (-tmpQ.y * 0.5 + 0.5) * H;
      var pxPerM = Math.hypot(x1 - x0, y1 - y0) || 40;
      return { pts: pts, halfPx: Math.max(12, (pathHalfW * 1.35 + 0.25) * pxPerM) };
    }

    function updateLabels() {
      if (!markers) return;
      var pi = computePathScreen();
      var world = activeWorld || getWorld(), meta = world && world.revealMeta;
      var f = lastFree || root.LOSRevealCamera.freeArea();
      var isLand = (window.innerWidth || 1280) >= (window.innerHeight || 720);
      if (meta && meta.facadeSets) { meta.facadeSets.land.visible = isLand; meta.facadeSets.port.visible = !isLand; }
      var cardEl = document.getElementById('result-panel');
      var cr = (!videoMode && cardEl && cardEl.style.display !== 'none') ? cardEl.getBoundingClientRect() : null;
      var rects = (meta && root.LOSRevealFocus) ? root.LOSRevealFocus.place(meta, camera) : null;
      markers.layoutLabels(camera, cr, { x: f.left, y: f.top, w: f.availW, h: f.availH },
        { path: pi.pts, pathHalfW: pi.halfPx, rects: rects ? [rects.signRect, rects.doorRect] : [] });
    }

    function begin(rec, layoutArg, stats, optsB) {
      end();
      active = true; arrived = !!(optsB && optsB.arrived); layout = layoutArg;
      videoMode = isVideoMode(); lastStats = stats || null;
      startMs = performance.now(); lastTickMs = startMs;
      reducedNow = isReduced(); progress = reducedNow ? 1 : 0;

      var world = getWorld();
      if (world && world.ensureReveal) world.ensureReveal();
      activeWorld = world;
      savedFog = scene.fog ? scene.fog.density : 0.014;
      if (scene.fog) scene.fog.density = 0.0012;
      var gu = world.ground && world.ground.material && world.ground.material.uniforms;
      if (gu && gu.uFogDensity) { savedGroundFog = gu.uFogDensity.value; gu.uFogDensity.value = 0.0012; }
      if (gu && gu.uBrightness) { savedGroundBright = gu.uBrightness.value; gu.uBrightness.value = 0.88; }
      if (gu && gu.uReflBoost) { savedReflBoost = gu.uReflBoost.value; gu.uReflBoost.value = 0.75; }
      if (gu && gu.uReveal) { savedGroundReveal = gu.uReveal.value; gu.uReveal.value = 0.0; }
      if (bloomPass) {
        savedBloom = bloomPass.strength; savedBloomRadius = bloomPass.radius; savedBloomThreshold = bloomPass.threshold;
        bloomPass.strength = 0.45; bloomPass.radius = 0.3; bloomPass.threshold = 0.85;
      }

      hideState = [];
      (world.revealHide || []).forEach(function (m) { hideState.push([m, m.visible]); m.visible = false; });
      revOnlyState = null;
      if (world.revealOnly) {
        revOnlyState = [world.revealOnly, world.revealOnly.visible];
        world.revealOnly.visible = true;
      } else {
        (world.revealLow || []).forEach(function (m) { hideState.push([m, m.visible]); m.visible = true; });
      }

      group = new THREE.Group(); scene.add(group);
      sparks = root.LOSRevealFx.createSparks(400);
      group.add(sparks.points);

      var pd = buildPath(rec, stats);
      computeOverhead();
      pathFX.setWidth(pathHalfW);

      if (labelLayer) { labelLayer.style.display = 'block'; labelLayer.innerHTML = ''; }
      markers = root.LOSRevealMarkers.create({ group: group, labelLayer: labelLayer, t: t, layout: layout, sparks: sparks, video: videoMode });

      var chosen = [];
      if (videoMode && stats.bumpItems.length) {
        chosen.push(stats.bumpItems[0]);
        while (chosen.length < 3 && chosen.length < stats.bumpItems.length) {
          var bestIt = null, bestD = -1;
          for (var bi = 0; bi < stats.bumpItems.length; bi++) {
            var cand = stats.bumpItems[bi];
            if (chosen.indexOf(cand) !== -1) continue;
            var minD = Infinity;
            for (var ci = 0; ci < chosen.length; ci++) minD = Math.min(minD, Math.hypot(cand.obj.x - chosen[ci].obj.x, cand.obj.z - chosen[ci].obj.z));
            if (minD > bestD) { bestD = minD; bestIt = cand; }
          }
          if (bestIt) chosen.push(bestIt); else break;
        }
      }
      stats.bumpItems.forEach(function (it) {
        markers.addBump(it, fracForTime(pd.raw, pd.cum, pd.total, it.t), !videoMode || chosen.indexOf(it) !== -1);
      });
      stats.nearItems.forEach(function (it) { markers.addAvoid(it, fracForTime(pd.raw, pd.cum, pd.total, it.t)); });

      applyPose(0, reducedNow);
      if (reducedNow) hideFade(); else showFade(1);
      markers.update(progress, 0, reducedNow, !arrived);
      setDrawProgress(progress);
      updateLabels(0);
      if (sparks) sparks.update(0);
    }

    function update(nowMs) {
      if (!active) return;
      var reduced = isReduced(); reducedNow = reduced;
      var dt = Math.min(0.06, Math.max(0, (nowMs - lastTickMs) / 1000));
      lastTickMs = nowMs;
      var elapsedSec = Math.max(0, (nowMs - startMs) / 1000);

      if (reduced) {
        progress = 1;
        applyPose(elapsedSec, true);
        hideFade();
      } else {
        if (elapsedSec < FADE_SEC) showFade(Math.max(0, 1 - elapsedSec / FADE_SEC));
        else hideFade();
        progress = Math.min(1, elapsedSec / TRACE_SEC);
        applyPose(elapsedSec, false);
      }
      setDrawProgress(progress);
      if (sparks) {
        sparks.setViewScale((window.innerHeight || 1080) / (2 * Math.tan(camera.fov * Math.PI / 360)));
        emitHeadSparks(reduced);
        sparks.update(reduced ? 0 : dt);
      }
      if (markers) markers.update(progress, elapsedSec, reduced, !arrived);
      updateLabels(elapsedSec);
      reducedNow = reduced;
    }

    function resize() {
      if (!active) return;
      computeOverhead();
      update(performance.now());
    }

    function end() {
      if (!active) return;
      active = false;
      var world = activeWorld || getWorld();
      activeWorld = null;
      for (var j = 0; j < hideState.length; j++) if (hideState[j][0]) hideState[j][0].visible = hideState[j][1];
      hideState = [];
      if (revOnlyState) { revOnlyState[0].visible = revOnlyState[1]; revOnlyState = null; }
      if (scene.fog) scene.fog.density = savedFog;
      var gu = world.ground && world.ground.material && world.ground.material.uniforms;
      if (gu && gu.uFogDensity) gu.uFogDensity.value = savedGroundFog;
      if (gu && gu.uBrightness) gu.uBrightness.value = savedGroundBright;
      if (gu && gu.uReflBoost) gu.uReflBoost.value = savedReflBoost;
      if (gu && gu.uReveal) gu.uReveal.value = savedGroundReveal; // restored for street view
      if (bloomPass) { bloomPass.strength = savedBloom; bloomPass.radius = savedBloomRadius; bloomPass.threshold = savedBloomThreshold; }
      if (markers) { markers.dispose(); markers = null; }
      if (group && group.parent) group.parent.remove(group);
      for (var k = 0; k < ownDisposables.length; k++) { try { ownDisposables[k].dispose(); } catch (err) { /* ignore */ } }
      ownDisposables = []; group = null; curve = null; pathFX = null; headGroup = null;
      if (sparks) { sparks.dispose(); sparks = null; }
      if (labelLayer) { labelLayer.style.display = 'none'; labelLayer.innerHTML = ''; }
      hideFade();
    }

    return {
      begin: begin, update: update, resize: resize, end: end,
      isActive: function () { return active; },
      getProgress: function () { return progress; }
    };
  }

  root.LOSReveal = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);

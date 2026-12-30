/* Lights Out, Ears On entry: renderer, phases (title/intro/dark/result), input, reveal, LOS test interface. */
(function () {
  'use strict';

  var i18n = window.LOSI18n;
  function param(name) { return i18n ? i18n.queryParam(name) : null; }
  var videoMode = param('video') === '1';
  if (videoMode && document.body) document.body.classList.add('los-video');
  function t(key) { return i18n ? i18n.t(key) : key; }
  function $(id) { return document.getElementById(id); }
  function normalizeSeed(s) {
    if (typeof s === 'string' && s.trim() !== '' && isFinite(Number(s))) return Number(s);
    return s;
  }
  function seedNumber(s) {
    var n = Number(s);
    if (isFinite(n) && n !== 0) return n;
    var h = 2166136261 >>> 0, str = String(s);
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0) % 1000000 + 1;
  }

  var seedParam = param('seed');
  var seed = normalizeSeed(seedParam === null || seedParam === '' ? 1 : seedParam);
  var layout = window.LOSLayout.makeLayout(seed);
  var qParam = param('quality');
  var qualityMode = (qParam === 'high' || qParam === 'low') ? qParam : 'auto';

  // Touch-only devices get touch instructions instead of keyboard instructions.
  var touchOnly = param('touch') === '1' ||
    !!(window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches);
  if (touchOnly) {
    var touchKeys = { titleKeys: true, introControls: true, darkKeyHint: true, resultHint: true };
    document.querySelectorAll('[data-i18n]').forEach(function (el) {
      var k = el.getAttribute('data-i18n');
      if (touchKeys[k]) el.setAttribute('data-i18n', k + 'Touch');
    });
    var boEl = $('blackout');
    if (boEl) boEl.setAttribute('data-i18n-aria', 'appLabelTouch');
  }

  // Paint localised title card first; Start stays disabled and loading note shows until ready.
  if (i18n) {
    document.documentElement.lang = i18n.lang;
    document.title = t('title');
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    $('game-title').textContent = t('title');
  }
  $('seed-label').textContent = 'Seed ' + seed;
  var startBtn = $('start-btn');
  startBtn.disabled = true;

  // Nothing WebGL is created at top level: no renderer, no context, no software detection.
  // All of it lives in buildAll(), deferred until after the title card has painted.
  var renderer = null, gpuInfo = { software: false, renderer: '' }, softwarePreset = false;
  var scene = null, camera = null, world = null, composer = null, bloomPass = null, qualityCtl = null;
  var basePos = new THREE.Vector3(), baseQuat = new THREE.Quaternion();
  var debugApi = null, soundView = null, player = null, inputCtl = null, revealCtl = null;
  var phase = 'title', ready = false, arrived = false, endReason = null, elapsed = 0, lastRecording = null;
  var phaseStartMs = 0, walkStartMs = 0, lastWalkMs = 0, introExternal = false;
  var introFromPos = new THREE.Vector3(), introToPos = new THREE.Vector3(), camPrevPos = new THREE.Vector3();
  var introFromQuat = new THREE.Quaternion(), introToQuat = new THREE.Quaternion();
  var camPrevQuat = new THREE.Quaternion(), camDirTmp = new THREE.Vector3();
  var tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ'), tmpQuat = new THREE.Quaternion();
  var rmMedia = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var isTouch = (navigator.maxTouchPoints > 0) || ('ontouchstart' in window) ||
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || param('touch') === '1';
  var lastNow = performance.now(), animTime = 0;
  var titleDolly = window.LOSTitleCamera ? window.LOSTitleCamera.createDolly() : null;

  function applyTitlePose() {
    if (window.LOSTitleCamera) {
      window.LOSTitleCamera.applyTitlePose(camera, layout, basePos, baseQuat);
      return;
    }
    var dest = layout.destination, lookX = dest.wall === 'far' ? dest.x * 0.35 : 0;
    camera.up.set(0, 1, 0);
    basePos.set(layout.start.x, 1.6, layout.start.z);
    camera.position.copy(basePos);
    camera.lookAt(lookX, 3.0, -layout.length / 2 + 1.5);
    baseQuat.copy(camera.quaternion);
  }
  function focusEl(el) {
    if (!el || !el.focus) return;
    try { el.focus({ preventScroll: true }); } catch (e) { el.focus(); }
  }
  function showOnly() {
    var ids = ['ui', 'intro-banner', 'blackout', 'result-panel', 'touch-controls'];
    for (var i = 0; i < ids.length; i++) $(ids[i]).style.display = 'none';
    for (var j = 0; j < arguments.length; j++) {
      var el = $(arguments[j]);
      if (el) el.style.display = 'block';
    }
  }
  function restoreStreetCamera() {
    camera.up.set(0, 1, 0); camera.far = 170;
    qualityCtl.resize(window.innerWidth, window.innerHeight);
  }
  function syncBloomPass(on) {
    if (!bloomPass || !composer) return;
    bloomPass.enabled = !!on;
    var idx = composer.passes.indexOf(bloomPass);
    if (on && idx === -1) composer.insertPass(bloomPass, Math.max(1, composer.passes.length - 1));
    else if (!on && idx !== -1) composer.removePass(bloomPass);
  }

  function startRound() {
    revealCtl.end();
    inputCtl.clear();
    var swWarn = $('sound-warning');
    if (swWarn) swWarn.hidden = true;
    if (soundView) soundView.reset();
    introExternal = false;
    restoreStreetCamera();
    introFromPos.copy(camera.position); introFromQuat.copy(camera.quaternion);
    camPrevPos.copy(camera.position); camPrevQuat.copy(camera.quaternion);
    player.reset();
    LOSAudio.resume(); LOSAudio.setLayout(layout); LOSAudio.beginRound();
    arrived = false; endReason = null; elapsed = 0;
    introToPos.set(layout.start.x, 1.6, layout.start.z);
    introToQuat.setFromEuler(tmpEuler.set(0, -layout.start.heading, 0, 'YXZ'));
    $('intro-count').textContent = '4';
    showOnly('intro-banner');
    renderer.domElement.style.display = 'block';
    focusEl($('intro-banner'));
    phase = 'intro'; phaseStartMs = performance.now();
    window.LOSResultUI.announceSequence([t('liveWarn')], 1300);
  }

  function rebuildStreet(newSeed) {
    revealCtl.end();
    LOSStage.disposeSceneChildren(scene, renderer);
    seed = normalizeSeed(newSeed);
    layout = window.LOSLayout.makeLayout(seed);
    world = window.LOSWorld.build(scene, layout, { seed: seedNumber(seed), quality: qualityCtl.get(), preset: softwarePreset ? 'software' : undefined });
    world.setQuality(qualityCtl.get());
    if (world.showDeferred) world.showDeferred();
    restoreStreetCamera();
    applyTitlePose();
    player.setLayout(layout);
    LOSAudio.setLayout(layout);
    $('seed-label').textContent = 'Seed ' + seed;
    if (debugApi) { debugApi.layout = layout; debugApi.world = world; debugApi.ground = world.ground; debugApi.seed = seed; }
  }

  function playAgain() {
    var n = Number(seed), next;
    if (seed !== '' && seed !== null && isFinite(n)) next = n + 1;
    else next = String(seed) + ':' + String(Math.floor(performance.now()) % 100000);
    rebuildStreet(next);
    startRound();
  }

  function endRound(didArrive, reason, nowMs) {
    if (phase !== 'dark') return;
    elapsed = reason === 'time' ? 45 : Math.min(45, Math.max(0, (nowMs - walkStartMs) / 1000));
    arrived = !!didArrive; endReason = reason;
    var rec = player.finishRecording();
    rec.arrived = arrived; rec.reason = reason; rec.elapsed = elapsed; rec.seed = seed;
    rec.endX = player.state.x; rec.endZ = player.state.z;
    lastRecording = rec;
    debugApi.recording = rec; debugApi.lastRecording = rec;
    LOSAudio.endRound(arrived);
    inputCtl.clear();
    player.applyToCamera(camera);
    phase = 'result';
    showOnly('result-panel');
    renderer.domElement.style.display = 'block';
    var info = { arrived: arrived, reason: reason, elapsed: elapsed, finalX: player.state.x, finalZ: player.state.z };
    var stats = window.LOSResultUI.computeStats(rec, layout, info);
    window.LOSResultUI.populate(stats, info);
    debugApi.summary = stats.summary; debugApi.stats = stats;
    revealCtl.begin(rec, layout, stats, { arrived: arrived, reason: reason });
    revealCtl.update(performance.now());
    focusEl($('result-title'));
    var endKey = arrived ? 'liveArrived' : reason === 'gaveup' ? 'liveGaveUp' : 'liveTimeUp';
    window.LOSResultUI.announceSequence([t(endKey), stats.summary], 1350);
  }

  function losStart(seedArg) {
    if (!ready) return;
    if (seedArg !== undefined && seedArg !== null) {
      var target = normalizeSeed(seedArg);
      if (String(target) !== String(seed)) rebuildStreet(target);
    }
    startRound();
  }

  function renderStreet() {
    renderer.info.reset();
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function tick(now) {
    window.requestAnimationFrame(tick);
    var rawMs = now - lastNow; lastNow = now;
    var dt = rawMs / 1000;
    if (dt < 0 || dt > 0.5) dt = 0.5;
    var reduced = rmMedia ? rmMedia.matches : false;
    if (!reduced) animTime += dt;

    if (phase === 'title') {
      if (videoMode) {
        if (titleDolly) titleDolly.update(now, camera, basePos, baseQuat, reduced);
        else { camera.position.copy(basePos); camera.quaternion.copy(baseQuat); }
      } else if (reduced) { camera.position.copy(basePos); camera.quaternion.copy(baseQuat); }
      else {
        tmpEuler.set(Math.sin(animTime * 0.24 + 1.1) * 0.024, Math.sin(animTime * 0.33) * 0.055, Math.sin(animTime * 0.29) * 0.006, 'YXZ');
        tmpQuat.setFromEuler(tmpEuler);
        camera.position.copy(basePos);
        camera.quaternion.copy(baseQuat).multiply(tmpQuat);
      }
      world.update(animTime, reduced, qualityCtl.get());
      renderStreet();
    } else if (phase === 'intro') {
      var tSec = (now - phaseStartMs) / 1000;
      if (!introExternal && (camera.position.distanceTo(camPrevPos) > 0.003 || 1 - Math.abs(camera.quaternion.dot(camPrevQuat)) > 1e-5)) introExternal = true;
      if (!introExternal) {
        var k = Math.min(1, Math.max(0, tSec / 2.4)), e = k * k * (3 - 2 * k);
        camera.position.lerpVectors(introFromPos, introToPos, e);
        camera.quaternion.copy(introFromQuat).slerp(introToQuat, e);
        camPrevPos.copy(camera.position); camPrevQuat.copy(camera.quaternion);
      } else {
        camera.getWorldDirection(camDirTmp);
        player.state.x = camera.position.x; player.state.z = camera.position.z;
        player.state.heading = Math.atan2(camDirTmp.x, -camDirTmp.z);
      }
      world.update(animTime, reduced, qualityCtl.get());
      renderStreet();
      $('intro-count').textContent = String(Math.max(1, Math.ceil(4 - tSec)));
      if (tSec >= 4.0) {
        phase = 'dark'; walkStartMs = now; lastWalkMs = now; elapsed = 0;
        showOnly('blackout');
        if (isTouch) $('touch-controls').style.display = 'block';
        renderer.domElement.style.display = 'none';
        LOSAudio.lightsOut();
        player.applyToCamera(camera);
        focusEl($('blackout'));
        if (soundView) { soundView.enterDark(); soundView.update(0, now, 45); }
        window.LOSResultUI.announceSequence([t('liveLightsOut')], 1200);
      }
    } else if (phase === 'dark') {
      player.checkExternalCamera(camera);
      elapsed = Math.min(45, (now - walkStartMs) / 1000);
      var simDt = Math.min(0.5, Math.max(0, (now - lastWalkMs) / 1000));
      lastWalkMs = now;
      player.update(simDt, elapsed);
      player.applyToCamera(camera);
      var dDoor = Math.hypot(player.state.x - layout.destination.x, player.state.z - layout.destination.z);
      if (dDoor <= 1.4) endRound(true, 'arrived', now);
      else if ((now - walkStartMs) / 1000 >= 45) endRound(false, 'time', now);
      if (phase === 'dark' && soundView) soundView.update(simDt, now, Math.max(0, 45 - (now - walkStartMs) / 1000));
      if (phase === 'dark') {
        var swWarnEl = $('sound-warning');
        if (swWarnEl) {
          var silent = (now - walkStartMs) > 1000 &&
            (typeof LOSAudio === 'undefined' || typeof LOSAudio.isRunning !== 'function' || !LOSAudio.isRunning());
          if (swWarnEl.hidden === silent) {
            swWarnEl.hidden = !silent;
            if (silent && window.LOSResultUI) window.LOSResultUI.announceSequence([t('noSound')]);
          }
        }
      }
    } else if (phase === 'result') {
      world.update(animTime, reduced, qualityCtl.get());
      revealCtl.update(now);
      renderStreet();
    }
    LOSAudio.update(player.state.x, player.state.z, player.state.heading, player.wallDistance());
    qualityCtl.auto(now, phase === 'title' || phase === 'intro');
  }

  function buildAll() {
    // Deferred WebGL creation: runs only after the title card has painted.
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    renderer.info.autoReset = false;
    renderer.domElement.id = 'game-canvas';
    document.body.insertBefore(renderer.domElement, document.body.firstChild);

    // Software WebGL preset chosen from renderer info before textures, targets or geometry are built.
    gpuInfo = LOSStage.detectSoftware(renderer.getContext());
    softwarePreset = gpuInfo.software && qParam !== 'high';
    if (softwarePreset) {
      if (window.LOSGeo) window.LOSGeo.setLowPoly(true);
      // Direct renderer.render() to screen: sRGB output with simple (no curve) tone mapping.
      renderer.outputEncoding = THREE.sRGBEncoding;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.toneMappingExposure = 1.0;
      document.body.classList.add('software-gl');
    }
    renderer.setPixelRatio(softwarePreset ? 0.5 : Math.min(window.devicePixelRatio || 1, 1.5) * (qualityMode === 'low' ? 0.72 : 1.0));
    renderer.setSize(window.innerWidth || 1280, window.innerHeight || 720);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(62, 1, 0.1, 170);
    camera.rotation.order = 'YXZ';
    applyTitlePose();

    world = window.LOSWorld.build(scene, layout, { seed: seedNumber(seed), quality: (softwarePreset || qualityMode === 'low') ? 'low' : 'high', preset: softwarePreset ? 'software' : undefined });
    if (!softwarePreset) {
      var initQ = qualityMode === 'low' ? 'low' : 'high';
      var initDpr = initQ === 'low' ? 0.72 : 1.0;
      var initPR = Math.min(window.devicePixelRatio || 1, 1.5) * initDpr;
      composer = new THREE.EffectComposer(renderer, LOSStage.makeTarget(
        (window.innerWidth || 1280) * initPR, (window.innerHeight || 720) * initPR,
        initQ === 'high' && LOSStage.hdrInfo(renderer).ok, initQ === 'high' ? LOSStage.hdrInfo(renderer).samples : 0
      ));
      composer.addPass(new THREE.RenderPass(scene, camera));
      bloomPass = new THREE.UnrealBloomPass(new THREE.Vector2(window.innerWidth || 1280, window.innerHeight || 720), 0.5, 0.45, 0.85);
      composer.addPass(bloomPass);
      composer.addPass(new THREE.ShaderPass(LOSStage.gradeShader()));
    }

    qualityCtl = LOSStage.createQuality(renderer, composer, camera, qualityMode, {
      preset: softwarePreset ? 'software' : undefined,
      getWorld: function () { return world; },
      onChange: function (q) { if (softwarePreset) syncBloomPass(q === 'high'); if (debugApi) debugApi.quality = q; }
    });
    qualityCtl.applySizes();
    world.setQuality(qualityCtl.get());
    window.addEventListener('resize', function () {
      qualityCtl.resize(window.innerWidth, window.innerHeight);
      if (revealCtl && phase === 'result') revealCtl.resize();
    });

    player = window.LOSPlayer.create({
      onStep: function (mat) { LOSAudio.footstep(mat); if (soundView) soundView.onStep(mat); },
      onBump: function (type) {
        LOSAudio.bump(type);
        if (soundView) {
          var bList = player.getRecording().bumps, lastB = bList.length ? bList[bList.length - 1] : null;
          soundView.onBump(lastB && lastB.name ? lastB.name : type);
        }
      }
    });
    player.setLayout(layout);
    player.reset();
    LOSAudio.setLayout(layout);
    lastRecording = player.getRecording();
    soundView = window.LOSSoundView.create({
      player: player, getLayout: function () { return layout; }, getPhase: function () { return phase; },
      isReduced: function () { return rmMedia ? rmMedia.matches : false; },
      isTouchControlsVisible: function () { var tc = $('touch-controls'); return !!(tc && tc.style.display !== 'none'); }
    });
    revealCtl = window.LOSReveal.create({
      scene: scene, camera: camera, bloomPass: bloomPass, getWorld: function () { return world; },
      isReduced: function () { return rmMedia ? rmMedia.matches : false; }
    });

    startBtn.addEventListener('click', function () { losStart(); });
    $('again-btn').addEventListener('click', function () { playAgain(); });
    $('same-btn').addEventListener('click', function () { startRound(); });
    inputCtl = window.LOSInput.attach({
      player: player, onResumeAudio: function () { LOSAudio.resume(); },
      onEnter: function () {
        if (!ready) return;
        if (phase === 'title') losStart();
        else if (phase === 'result') playAgain();
      },
      onSpace: function () { if (phase === 'dark') endRound(false, 'gaveup', performance.now()); }
    });

    debugApi = {
      layout: layout, scene: scene, camera: camera, renderer: renderer,
      composer: composer, bloom: bloomPass, world: world, ground: world.ground,
      qualityMode: qualityMode, quality: qualityCtl.get(), seed: seed,
      preset: softwarePreset ? 'software' : 'default', softwareRenderer: gpuInfo.renderer,
      player: player.state, input: player.input, recording: lastRecording, lastRecording: null,
      reveal: revealCtl, soundView: soundView, summary: '', stats: null,
      setQuality: function (q) { if (softwarePreset) syncBloomPass(q === 'high'); qualityCtl.force(q); },
      getRecording: function () { return player.getRecording(); },
      teleport: function (x, z, heading) {
        player.state.x = x; player.state.z = z;
        if (heading !== undefined) player.state.heading = heading;
        player.applyToCamera(camera);
        LOSAudio.update(player.state.x, player.state.z, player.state.heading, player.wallDistance());
      },
      startDolly: function () {
        if (!titleDolly) return;
        var nowMs = performance.now();
        titleDolly.start(nowMs);
        if (videoMode && phase === 'title') {
          titleDolly.update(nowMs, camera, basePos, baseQuat, !!(rmMedia && rmMedia.matches));
        }
      }
    };
    Object.defineProperty(debugApi, 'phase', { get: function () { return phase; } });

    // Render the first street frame completely before announcing readiness.
    world.update(0, rmMedia ? rmMedia.matches : false, qualityCtl.get());
    renderStreet();
    try { renderer.getContext().finish(); } catch (e) { /* ignore */ }
    if (world.showDeferred) world.showDeferred();
    qualityCtl.markBootDone();

    ready = true;
    if (titleDolly && videoMode) titleDolly.start(performance.now());
    var ln = $('loading-note');
    if (ln && ln.parentNode) ln.parentNode.removeChild(ln);
    startBtn.disabled = false;
    window.LOSDebug = debugApi;
    window.LOS = {
      start: function (seedArg) { losStart(seedArg); },
      ears: function () { return LOSAudio.ears(); },
      state: function () { return { phase: phase, arrived: !!arrived, elapsed: elapsed, bumps: player.getRecording().bumps.length }; },
      audio: function () { return { context: LOSAudio.getContext(), output: LOSAudio.getOutput() }; }
    };
    if (phase === 'title') focusEl(startBtn);
    lastNow = performance.now();
    window.requestAnimationFrame(tick);
    // Prebuild lazy reveal cutaway set once idle, well before any round can end.
    setTimeout(function () {
      if (world && world.ensureReveal && (!revealCtl || !revealCtl.isActive())) world.ensureReveal();
    }, 2000);
  }

  window.addEventListener('load', function () {
    if (ready && phase === 'title' && (!document.activeElement || document.activeElement === document.body)) focusEl(startBtn);
  });

  // Two rAFs + setTimeout guarantee the title card and loading note have painted first.
  window.requestAnimationFrame(function () {
    window.requestAnimationFrame(function () { setTimeout(buildAll, 0); });
  });
})();

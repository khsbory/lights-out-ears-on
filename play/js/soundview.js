/* Sound view controller: toggle state, aria-pressed, V key, world-space sound ripples and ear levels. */
(function (root) {
  'use strict';

  var STYLES = root.LOSEarWorld.STYLES;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function t(k) { return root.LOSI18n ? root.LOSI18n.t(k) : k; }
  function query(name) {
    if (root.LOSI18n && root.LOSI18n.queryParam) return root.LOSI18n.queryParam(name);
    if (typeof location === 'undefined' || !location.search) return null;
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    return m ? decodeURIComponent(m[1]) : null;
  }
  function isVideoMode() { var v = query('video'); return v === '1' || v === 'true'; }

  if (typeof document !== 'undefined' && document.body && isVideoMode()) document.body.classList.add('sv-video');

  function create(opts) {
    opts = opts || {};
    var doc = document;
    var blackout = doc.getElementById('blackout');
    var canvas = doc.getElementById('ear-canvas');
    var ctx = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    var hud = doc.getElementById('listening-hud');
    var timeEl = doc.getElementById('listening-time');
    var btnTitle = doc.getElementById('sv-btn-title');
    var btnWalk = doc.getElementById('sv-btn-walk');
    var videoMode = isVideoMode();
    var earsSense = root.LOSSoundSense.createEars();

    var enabled = query('soundview') === '1' || query('soundview') === 'true';
    var ripples = [], geom = null, geomLayout = null;
    var time = 0, bellPulse = 0, fbBell = 0, fbTraffic = 0, fbDrip = 0, vendTimer = 0.85;
    var dpr = 1, viewW = 0, viewH = 0, hasDrawn = false, lastTimeText = '';

    function getPhase() { return opts.getPhase ? opts.getPhase() : 'title'; }
    function getLayout() { return opts.getLayout ? opts.getLayout() : null; }

    function focusBlackout() {
      if (getPhase() !== 'dark' || !blackout) return;
      try { blackout.focus({ preventScroll: true }); } catch (e) {
        try { blackout.focus(); } catch (e2) { /* ignore */ }
      }
    }

    function setDisp(el, v) { if (el && el.style.display !== v) el.style.display = v; }
    function setOp(el, v) { if (el && el.style.opacity !== v) el.style.opacity = v; }

    function syncDom() {
      var val = enabled ? 'true' : 'false', active = enabled && getPhase() === 'dark';
      if (doc.body && doc.body.classList.contains('sv-video') !== videoMode) doc.body.classList.toggle('sv-video', videoMode);
      if (blackout && blackout.classList.contains('sv-on') !== active) blackout.classList.toggle('sv-on', active);
      setDisp(hud, enabled ? 'none' : '');
      setDisp(timeEl, enabled ? 'none' : '');

      [btnTitle, btnWalk].forEach(function (b) {
        if (!b) return;
        if (b.getAttribute('aria-pressed') !== val) b.setAttribute('aria-pressed', val);
        if (b.title !== t('soundView') + ' (V)') b.title = t('soundView') + ' (V)';
        if (b.getAttribute('aria-label') !== t('soundView') + ' (V)') b.setAttribute('aria-label', t('soundView') + ' (V)');
      });
      if (btnTitle) {
        if (btnTitle.textContent !== t('soundView')) btnTitle.textContent = t('soundView');
        setDisp(btnTitle, videoMode ? 'none' : '');
        setOp(btnTitle, '');
      }
      if (btnWalk) {
        if (videoMode) {
          setDisp(btnWalk, 'none'); setOp(btnWalk, '');
          if (btnWalk.textContent !== t('soundView')) btnWalk.textContent = t('soundView');
        } else if (active) {
          setDisp(btnWalk, 'block'); setOp(btnWalk, '0');
          if (btnWalk.textContent !== '') btnWalk.textContent = '';
        } else {
          setDisp(btnWalk, ''); setOp(btnWalk, '');
          if (btnWalk.textContent !== t('soundView')) btnWalk.textContent = t('soundView');
        }
      }
    }

    function clearCanvas() {
      if (ctx && canvas && (hasDrawn || canvas.width)) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      hasDrawn = false;
    }

    function setEnabled(on) {
      var next = !!on;
      if (next === enabled) { syncDom(); return; }
      enabled = next;
      if (!enabled) clearCanvas();
      else if (getPhase() === 'dark') seedField();
      syncDom();
      focusBlackout();
    }
    function toggle() { setEnabled(!enabled); }

    if (btnTitle) btnTitle.addEventListener('click', function () { toggle(); });
    if (btnWalk) {
      btnWalk.addEventListener('pointerdown', function (e) { if (e && e.preventDefault) e.preventDefault(); });
      btnWalk.addEventListener('mousedown', function (e) { if (e && e.preventDefault) e.preventDefault(); });
      btnWalk.addEventListener('click', function () { toggle(); focusBlackout(); });
    }
    root.addEventListener('keydown', function (e) {
      if (!e || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      var code = e.code || '', key = e.key || '';
      if (code !== 'KeyV' && key !== 'v' && key !== 'V') return;
      if (e.preventDefault) e.preventDefault();
      toggle();
    });
    root.addEventListener('resize', function () { if (!enabled) clearCanvas(); });

    function getGeom() {
      var l = getLayout();
      if (!l) return null;
      if (geomLayout !== l) { geom = root.LOSEarWorld.build(l); geomLayout = l; }
      return geom;
    }

    function sourcePos(kind) {
      var l = getLayout(), ss = (l && l.soundSources) || {}, p = null;
      if (l) {
        if (kind === 'bell') p = l.destination;
        else if (kind === 'traffic') p = ss.trafficLight;
        else if (kind === 'drip') p = ss.drip;
        else if (kind === 'vending') p = ss.vending;
      }
      var ps = opts.player ? opts.player.state : { x: 0, z: 0 };
      return p && isFinite(p.x) && isFinite(p.z) ? { x: p.x, z: p.z } : { x: ps.x, z: ps.z };
    }

    function addRipple(kind, x, z, age, objIndex) {
      var st = STYLES[kind];
      if (!st || !isFinite(x) || !isFinite(z)) return;
      age = Math.max(0, age || 0);
      if (age >= st.life) return;
      var count = 0, oldIdx = -1, oldAge = -1;
      for (var i = 0; i < ripples.length; i++) {
        if (ripples[i].kind !== kind) continue;
        count++;
        if (ripples[i].age > oldAge) { oldAge = ripples[i].age; oldIdx = i; }
      }
      if (count >= st.maxCount && oldIdx >= 0) ripples.splice(oldIdx, 1);
      ripples.push({ kind: kind, x: x, z: z, age: age, objIndex: objIndex === undefined ? -1 : objIndex });
      if (kind === 'bell') bellPulse = Math.max(bellPulse, Math.exp(-age * 7));
    }

    function spawnSource(kind, age) {
      var p = sourcePos(kind);
      addRipple(kind, p.x, p.z, age);
    }

    function countKind(kind) {
      var n = 0, minAge = 99;
      for (var i = 0; i < ripples.length; i++) if (ripples[i].kind === kind) { n++; if (ripples[i].age < minAge) minAge = ripples[i].age; }
      return { n: n, minAge: minAge };
    }

    function consumeAudio() {
      var evs = [], running = false;
      if (root.LOSAudio) {
        try { if (root.LOSAudio.consumeSoundEvents) evs = root.LOSAudio.consumeSoundEvents() || []; } catch (e) { evs = []; }
        try { running = root.LOSAudio.isRunning ? !!root.LOSAudio.isRunning() : false; } catch (e2) { running = false; }
      }
      return { evs: evs, running: running };
    }

    function seedField() {
      ripples.length = 0; bellPulse = 0;
      var got = consumeAudio(), i;
      for (i = 0; i < got.evs.length; i++) if (got.evs[i] && got.evs[i].kind) spawnSource(got.evs[i].kind, got.evs[i].age);
      var bellAges = [0.08, 0.34], bc = countKind('bell').n;
      for (i = 0; i < bellAges.length && bc < 2; i++) {
        var a = bellAges[i], dup = false;
        for (var j = 0; j < ripples.length; j++) if (ripples[j].kind === 'bell' && Math.abs(ripples[j].age - a) < 0.15) dup = true;
        if (!dup || bc === 0) { spawnSource('bell', a); bc++; }
      }
      if (!countKind('bell').n) spawnSource('bell', 0.08);
      if (!countKind('traffic').n) spawnSource('traffic', 0.34);
      if (!countKind('drip').n) spawnSource('drip', 0.52);
      if (!countKind('vending').n) spawnSource('vending', 0.85);
      fbBell = countKind('bell').minAge % 0.51;
      fbTraffic = 0.34; fbDrip = 0.52; vendTimer = 0.85;
      earsSense.reset();
    }

    function stepWorld(dt, reduced) {
      time += dt;
      var i;
      for (i = ripples.length - 1; i >= 0; i--) {
        var r = ripples[i], st = STYLES[r.kind];
        r.age += dt;
        var keepLife = reduced ? Math.max(st.life, st.redOut) : st.life + 0.5;
        if (r.age >= keepLife) ripples.splice(i, 1);
      }
      bellPulse *= Math.exp(-dt * (reduced ? 4.8 : 7.5));

      var audio = consumeAudio();
      for (i = 0; i < audio.evs.length; i++) {
        var ev = audio.evs[i];
        if (ev && STYLES[ev.kind]) spawnSource(ev.kind, ev.age);
      }
      if (!audio.running) {
        fbBell += dt; if (fbBell >= 0.51) { var a = fbBell % 0.51; fbBell = a; spawnSource('bell', a); }
        fbTraffic += dt; if (fbTraffic >= 1.0) { var ta = fbTraffic % 1.0; fbTraffic = ta; spawnSource('traffic', ta); }
        fbDrip += dt; if (fbDrip >= 1.55) { var da = fbDrip % 1.55; fbDrip = da; spawnSource('drip', da); }
      }
      vendTimer += dt;
      if (vendTimer >= 2.4) { var va = vendTimer % 2.4; vendTimer = va; spawnSource('vending', va); }
    }

    function ensureSize() {
      viewW = Math.max(1, Math.floor(root.innerWidth || 1280));
      viewH = Math.max(1, Math.floor(root.innerHeight || 720));
      dpr = Math.min(root.devicePixelRatio || 1, 1.5);
      var bw = Math.round(viewW * dpr), bh = Math.round(viewH * dpr);
      if (canvas && (canvas.width !== bw || canvas.height !== bh)) { canvas.width = bw; canvas.height = bh; }
    }

    function update(dt, nowMs, remainingSec) {
      var ko = root.LOSI18n && root.LOSI18n.lang === 'ko';
      var rem = Math.max(0, remainingSec !== undefined ? remainingSec : 45);
      var timeText = t('timeLeft') + ': ' + rem.toFixed(1) + (ko ? '초' : ' s');
      if (timeEl && timeText !== lastTimeText) { timeEl.textContent = timeText; lastTimeText = timeText; }

      if (getPhase() !== 'dark') {
        if (hasDrawn) clearCanvas();
        syncDom();
        return;
      }
      syncDom();
      if (!enabled || !ctx || !opts.player) {
        if (!enabled && hasDrawn) clearCanvas();
        return;
      }
      ensureSize();
      dt = clamp(dt || 0, 0, 0.25);
      var reduced = !!(opts.isReduced && opts.isReduced());
      stepWorld(dt, reduced);
      var ears = earsSense.update(dt, reduced, opts.player, getLayout(), bellPulse);
      if (!getLayout()) return;
      var ps = opts.player.state;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      root.LOSEarDraw.drawFrame(ctx, {
        W: viewW, H: viewH, x: ps.x, z: ps.z, heading: ps.heading || 0,
        reduced: reduced, time: time, geom: getGeom(), ripples: ripples, ears: ears
      });
      hasDrawn = true;
    }

    syncDom();

    return {
      update: update,
      reset: function () {
        ripples.length = 0; bellPulse = 0; fbBell = fbTraffic = fbDrip = 0; vendTimer = 0.85;
        earsSense.reset(); clearCanvas(); syncDom();
      },
      enterDark: function () { clearCanvas(); if (enabled) seedField(); syncDom(); },
      onStep: function () {
        if (!enabled || getPhase() !== 'dark' || !opts.player) return;
        addRipple('step', opts.player.state.x, opts.player.state.z, 0);
      },
      onBump: function (name) {
        if (!enabled || getPhase() !== 'dark' || !opts.player) return;
        var b = root.LOSSoundSense.bumpOrigin(opts.player, getLayout(), getGeom(), name, sourcePos);
        addRipple('bump', b.x, b.z, 0, b.objIndex);
      },
      setEnabled: setEnabled,
      toggle: toggle,
      isEnabled: function () { return enabled; }
    };
  }

  root.LOSSoundView = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);

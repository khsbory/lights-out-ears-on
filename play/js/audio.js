/* Audio engine for Lights Out Street: chime scheduler, rain, landmarks, end sounds, ears probe. */
(function (root) {
  'use strict';

  var ctx = null, G = null;
  var destX = 0, destZ = 0;
  var running = false;
  var pendingEvents = []; // scheduled audio-clock sound onsets for visualisation (no effect on sound)
  var nextChime = 0, nextTick = 0, nextDrip = 0, dripCount = 0, stepSide = false, schedSeed = 13579;
  var currentWet = 0.05, lastCutoff = 18000, lastGainLin = 1, lastNear = 0;
  var lastLayout = null, lastPose = null, trustedGesture = false;
  var DEG = Math.PI / 180;

  function schedRand() { schedSeed = (schedSeed * 1664525 + 1013904223) >>> 0; return schedSeed / 4294967296; }

  function setPannerPos(p, x, y, z) {
    if (!p) return;
    if (p.positionX) { p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; }
    else if (p.setPosition) p.setPosition(x, y, z);
  }

  function applyLayout(layout) {
    var d = layout.destination, s = layout.soundSources || {};
    destX = d.x; destZ = d.z;
    setPannerPos(G.chimePanner, d.x, 1.6, d.z);
    if (s.trafficLight) setPannerPos(G.tlPanner, s.trafficLight.x, s.trafficLight.y || 3.4, s.trafficLight.z);
    if (s.vending) setPannerPos(G.vendPanner, s.vending.x, s.vending.y || 1.0, s.vending.z);
    if (s.drip) setPannerPos(G.dripPanner, s.drip.x, s.drip.y || 4.0, s.drip.z);
  }

  function buildGraph() {
    G = root.LOSAudioGraph.build(ctx);
    G.streetBus.gain.value = running ? 1 : 0;
    if (running) { nextTick = ctx.currentTime + 0.2; nextDrip = ctx.currentTime + 0.45; }
    if (lastLayout) applyLayout(lastLayout);
    nextChime = ctx.currentTime + 0.08;
    if (lastPose) update(lastPose[0], lastPose[1], lastPose[2], lastPose[3]);
    root.setInterval(schedule, 40);
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    var now = ctx.currentTime, horizon = now + 0.22;
    if (running) {
      if (nextChime < now - 0.05) nextChime = now + 0.02;
      while (nextChime < horizon) {
        var tC = nextChime;
        root.LOSSfx.chime(ctx, G.chimeBus, tC, G.noiseBuf, lastNear);
        pendingEvents.push({ kind: 'bell', time: tC });
        nextChime += 32768 / ctx.sampleRate;
      }
      if (nextTick < now - 0.2) nextTick = now + 0.05;
      while (nextTick < horizon) {
        var tT = Math.max(nextTick, now + 0.005);
        root.LOSSfx.tick(ctx, G.tlBus, tT, G.noiseBuf);
        pendingEvents.push({ kind: 'traffic', time: tT });
        nextTick += 1.0;
      }
      if (nextDrip < now - 0.3) nextDrip = now + 0.15;
      while (nextDrip < horizon) {
        var tD = Math.max(nextDrip, now + 0.01);
        dripCount++;
        root.LOSSfx.drip(ctx, G.dripBus, tD, 0.92 + (dripCount % 5) * 0.035);
        pendingEvents.push({ kind: 'drip', time: tD });
        nextDrip += 1.35 + (dripCount % 3) * 0.22;
      }
    }
    if (pendingEvents.length > 128) pendingEvents.splice(0, pendingEvents.length - 128);
  }

  function hasUserGesture() {
    if (trustedGesture) return true;
    var nav = root.navigator;
    if (nav && nav.userActivation) return !!(nav.userActivation.hasBeenActive || nav.userActivation.isActive);
    return false;
  }

  function resumeCtx() {
    if (ctx && ctx.state === 'suspended') {
      try { var p = ctx.resume(); if (p && p.catch) p.catch(function () {}); } catch (e) { /* ignore */ }
    }
  }

  function init(explicit) {
    if (!ctx) {
      // Never create AudioContext before a real click/key press, except explicit LOS.audio() / getContext().
      if (!explicit && !hasUserGesture()) return null;
      var AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) {
        try { ctx = new AC(); } catch (e2) { return null; }
      }
      buildGraph();
    }
    if (explicit || hasUserGesture()) resumeCtx();
    return ctx;
  }

  function rampStreet(target, dur) {
    if (!ctx || !G || !G.streetBus) return;
    var now = ctx.currentTime, g = G.streetBus.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else { var v = g.value; g.cancelScheduledValues(now); g.setValueAtTime(v, now); }
    g.linearRampToValueAtTime(target, now + dur);
  }

  function rampChime(target, dur) {
    if (!ctx || !G || !G.chimeBus) return;
    var now = ctx.currentTime, g = G.chimeBus.gain;
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now);
    else { var v = g.value; g.cancelScheduledValues(now); g.setValueAtTime(v, now); }
    g.linearRampToValueAtTime(target, now + dur);
  }

  function setLayout(layout) {
    if (!layout) return;
    lastLayout = layout;
    if (ctx && G && G.chimePanner) applyLayout(layout);
  }

  function updateListener(px, pz, heading) {
    var L = ctx.listener;
    var fx = Math.sin(heading), fz = -Math.cos(heading);
    if (L.positionX) {
      L.positionX.value = px; L.positionY.value = 1.6; L.positionZ.value = pz;
      L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz;
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else {
      if (L.setPosition) L.setPosition(px, 1.6, pz);
      if (L.setOrientation) L.setOrientation(fx, 0, fz, 0, 1, 0);
    }
    return { fx: fx, fz: fz };
  }

  function update(px, pz, heading, wallDist) {
    lastPose = [px, pz, heading, wallDist];
    if (!ctx) return;
    var now = ctx.currentTime;
    var f = updateListener(px, pz, heading);

    // Smooth angle-dependent muffle when destination door is behind the listener.
    var dx = destX - px, dz = destZ - pz, dist = Math.sqrt(dx * dx + dz * dz) || 1e-6;
    var near = Math.log(12.0 / dist) / Math.log(12.0 / 1.5);
    if (near < 0) near = 0; else if (near > 1) near = 1;
    lastNear = near;
    if (G.chimeHighShelf) G.chimeHighShelf.gain.setTargetAtTime(-7.0 * near, now, 0.05);
    var cosA = (f.fx * dx + f.fz * dz) / dist;
    if (cosA > 1) cosA = 1; else if (cosA < -1) cosA = -1;
    var angle = Math.acos(cosA);
    var t = (angle - 80 * DEG) / (100 * DEG);
    if (t < 0) t = 0; else if (t > 1) t = 1;
    var s = t * t * (3 - 2 * t);
    var cutoff = 18000 * Math.pow(900 / 18000, s);
    var gainLin = Math.pow(10, (-4 * s) / 20);
    if (Math.abs(cutoff - lastCutoff) > 0.5) {
      G.chimeLP.frequency.setTargetAtTime(cutoff, now, 0.035);
      lastCutoff = cutoff;
    }
    if (Math.abs(gainLin - lastGainLin) > 0.0005) {
      G.chimeBehindGain.gain.setTargetAtTime(gainLin, now, 0.035);
      lastGainLin = gainLin;
    }

    // Wall proximity drives reverb wet gain and early reflections.
    var d = Math.max(0, wallDist || 0), ex = Math.max(0, d - 0.3);
    currentWet = d <= 0.3 ? 0.6 : 0.05 + 0.55 * Math.exp(-ex / 0.45);
    G.wetGain.gain.value = currentWet;
    G.earlyGain.gain.value = 0.03 + 0.35 * Math.exp(-ex / 0.45);
    G.earlyDelay.delayTime.value = 0.012 + 0.02 * Math.min(1, d / 3);

    schedule();
  }

  function rmsOf(analyser, len) {
    // Always read the full 32768-sample window; a short array returns the OLDEST samples.
    var fullLen = Math.max(32768, analyser.fftSize || 0);
    var full = new Float32Array(fullLen);
    if (analyser.getFloatTimeDomainData) analyser.getFloatTimeDomainData(full);
    else {
      var b = new Uint8Array(fullLen); analyser.getByteTimeDomainData(b);
      for (var j = 0; j < fullLen; j++) full[j] = (b[j] - 128) / 128;
    }
    var n = Math.min(fullLen, Math.max(1, Math.round(len)));
    var start = fullLen - n, sum = 0;
    for (var i = start; i < fullLen; i++) sum += full[i] * full[i];
    return n ? Math.sqrt(sum / n) : 0;
  }

  if (root.addEventListener) {
    var onGesture = function (e) {
      if (e && e.isTrusted) trustedGesture = true;
      if (trustedGesture || hasUserGesture()) init(false);
    };
    root.addEventListener('keydown', onGesture, true);
    root.addEventListener('pointerdown', onGesture, true);
    root.addEventListener('touchstart', onGesture, true);
  }

  root.LOSAudio = {
    init: init,
    resume: function () { return init(false); },
    setLayout: setLayout,
    beginRound: function () {
      pendingEvents.length = 0;
      running = true;
      if (!init(false)) return;
      var now = ctx.currentTime;
      if (G.chimeBus) { G.chimeBus.gain.cancelScheduledValues(now); G.chimeBus.gain.setValueAtTime(1, now); }
      nextChime = now + 0.05;
      rampStreet(1, 0.2);
      nextTick = now + 0.2;
      nextDrip = now + 0.45;
      schedule();
    },
    endRound: function (didArrive) {
      running = false;
      pendingEvents.length = 0;
      if (!ctx) return;
      // Fade fixed street sounds (including vending hum) to exact zero within 0.25 s: no drone after arriving.
      rampStreet(0, 0.25);
      rampChime(0, 0.3);
      var tOn = ctx.currentTime + 0.015;
      root.LOSSfx.lightsOn(ctx, G.master, tOn, G.noiseBuf);
      if (didArrive) {
        root.LOSSfx.doorOpen(ctx, G.master, tOn + 0.25, G.noiseBuf);
        root.LOSSfx.arrivalChord(ctx, G.master, tOn + 0.45, G.noiseBuf);
      }
    },
    lightsOut: function () {
      if (!ctx) return;
      root.LOSSfx.lightsOut(ctx, G.master, ctx.currentTime + 0.01, G.noiseBuf);
    },
    isRunning: function () { return !!(ctx && running && ctx.state === 'running'); },
    consumeSoundEvents: function () {
      var due = [];
      if (!ctx) { pendingEvents.length = 0; return due; }
      var now = ctx.currentTime, i, ev;
      for (i = pendingEvents.length - 1; i >= 0; i--) {
        ev = pendingEvents[i];
        if (now - ev.time > 1.5) { pendingEvents.splice(i, 1); continue; }
        if (ev.time <= now + 0.012) {
          due.push({ kind: ev.kind, age: Math.max(0, now - ev.time) });
          pendingEvents.splice(i, 1);
        }
      }
      due.sort(function (a, b) { return b.age - a.age; });
      return due;
    },
    update: update,
    footstep: function (material) {
      if (!ctx || ctx.state !== 'running') return;
      stepSide = !stepSide;
      root.LOSSfx.footstep(ctx, G.stepBus, material, ctx.currentTime + 0.005, G.noiseBuf, stepSide);
    },
    bump: function (type) {
      if (!ctx || ctx.state !== 'running') return;
      root.LOSSfx.bump(ctx, G.bumpBus, type, ctx.currentTime + 0.005, G.noiseBuf);
    },
    ears: function () {
      if (!ctx || !G) return { left: 0, right: 0, reverb: currentWet };
      var len = 32768;
      return { left: rmsOf(G.earsAnalyserL, len), right: rmsOf(G.earsAnalyserR, len), reverb: G.wetGain.gain.value };
    },
    getContext: function () { return init(true); },
    getOutput: function () { return G ? G.limiter : null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);

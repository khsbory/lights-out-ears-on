/* Sound view sensing helpers: bump world origin from physics records and exaggerated L/R ear levels. */
(function (root) {
  'use strict';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function bumpOrigin(player, layout, geom, name, sourcePos) {
    var ps = player.state, px = ps.x, pz = ps.z;
    var rec = player.getRecording ? player.getRecording() : null;
    var list = rec && rec.bumps, b = list && list.length ? list[list.length - 1] : null;
    if (b && Math.hypot(b.x - px, b.z - pz) < 1.6) {
      if (b.index >= 0 && layout && layout.obstacles && layout.obstacles[b.index]) {
        var o = layout.obstacles[b.index];
        return { x: o.x, z: o.z, objIndex: b.index };
      }
      var minX = geom ? geom.minX : -5.5, maxX = geom ? geom.maxX : 5.5;
      var minZ = geom ? geom.minZ : -16, maxZ = geom ? geom.maxZ : 16, key = b.key || '';
      if (key === 'wall:left') return { x: minX + 0.1, z: clamp(pz, minZ, maxZ), objIndex: -1 };
      if (key === 'wall:right') return { x: maxX - 0.1, z: clamp(pz, minZ, maxZ), objIndex: -1 };
      if (key === 'wall:far') return { x: clamp(px, minX, maxX), z: minZ + 0.1, objIndex: -1 };
      if (key === 'wall:near') return { x: clamp(px, minX, maxX), z: maxZ - 0.1, objIndex: -1 };
      if (key === 'vending' || b.type === 'vending machine') { var vp = sourcePos('vending'); return { x: vp.x, z: vp.z, objIndex: -1 }; }
      if (key === 'trafficLight' || b.type === 'traffic light') { var tp = sourcePos('traffic'); return { x: tp.x, z: tp.z, objIndex: -1 }; }
    }
    var obs = (layout && layout.obstacles) || [], best = null, bestD = 1.7, bestIdx = -1;
    for (var i = 0; i < obs.length; i++) {
      var d = Math.hypot(obs[i].x - px, obs[i].z - pz) - (name === obs[i].type ? 0.5 : 0);
      if (d < bestD) { bestD = d; best = obs[i]; bestIdx = i; }
    }
    if (best) return { x: best.x, z: best.z, objIndex: bestIdx };
    var h = ps.heading || 0;
    return { x: px + Math.sin(h) * 0.6, z: pz - Math.cos(h) * 0.6, objIndex: -1 };
  }

  function createEars() {
    var rawL = 0, rawR = 0, timer = 1, smL = -45, smR = -45, init = false;
    var out = { left: { h: 0.5, bright: 0.5 }, right: { h: 0.5, bright: 0.5 } };

    function update(dt, reduced, player, layout, pulse) {
      timer += dt;
      if (timer >= 0.05 || !init) {
        timer = 0;
        try {
          var A = root.LOSAudio, raw = A && A.ears ? A.ears() : (root.LOS && root.LOS.ears ? root.LOS.ears() : null);
          if (raw) { rawL = raw.left || 0; rawR = raw.right || 0; }
        } catch (e) { rawL = rawR = 0; }
      }
      var dbL, dbR;
      if (rawL > 1e-6 || rawR > 1e-6) {
        dbL = clamp(20 * Math.log10(Math.max(rawL, 1e-7)), -90, -8);
        dbR = clamp(20 * Math.log10(Math.max(rawR, 1e-7)), -90, -8);
      } else {
        var ps = player.state, h = ps.heading || 0;
        var dx = layout ? layout.destination.x - ps.x : 0, dz = layout ? layout.destination.z - ps.z : -20;
        var dist = Math.hypot(dx, dz) || 1, pan = clamp((dx * Math.cos(h) + dz * Math.sin(h)) / dist, -1, 1);
        var base = -38 - Math.min(dist, 30) * 0.28 + pulse * 4;
        dbL = base - pan * 12; dbR = base + pan * 12;
      }
      if (!init) { smL = dbL; smR = dbR; init = true; }
      else {
        smL += (dbL - smL) * (1 - Math.exp(-dt * 18));
        smR += (dbR - smR) * (1 - Math.exp(-dt * 18));
      }
      // d = leftDb - rightDb mapped linearly from [-6, +6] dB to k in [0, 1]; d = 0 -> k = 0.5.
      var d = smL - smR, t = clamp(d / 6, -1, 1), kL = (t + 1) * 0.5;
      var p = reduced ? pulse * 0.55 : pulse;
      for (var i = 0; i < 2; i++) {
        var k = i === 0 ? kL : 1 - kL;
        var side = i === 0 ? out.left : out.right;
        side.k = k;
        side.w = clamp(0.04 + 0.20 * k + 0.008 * p, 0.04, 0.24);
        side.h = clamp(0.25 + 0.65 * k + 0.025 * p, 0.25, 0.90);
        side.bright = clamp(0.12 + 0.73 * k + 0.05 * p, 0.12, 0.85);
      }
      return out;
    }

    return { update: update, reset: function () { init = false; timer = 1; } };
  }

  root.LOSSoundSense = { bumpOrigin: bumpOrigin, createEars: createEars };
})(typeof window !== 'undefined' ? window : globalThis);

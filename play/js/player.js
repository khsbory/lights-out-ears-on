/* First-person player physics, collision sliding, footsteps and walk recording. No DOM. */
(function (root) {
  'use strict';

  var RADIUS = 0.3, FWD_SPEED = 2.0, BACK_SPEED = 1.2, TURN_RATE = (100 * Math.PI) / 180;
  var EYE = 1.6;
  var NAME_KEYS = {
    crate: 'nameCrate', bicycle: 'nameBicycle', bollard: 'nameBollard', bin: 'nameBin',
    wall: 'nameWall', 'vending machine': 'nameVending', 'traffic light': 'nameTraffic'
  };

  function r3(v) { return Math.round(v * 1000) / 1000; }
  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }
  function angDiff(a, b) { return wrapAngle(a - b); }

  function localName(type) {
    var I = root.LOSI18n, key = NAME_KEYS[type];
    return I && key ? I.t(key) : String(type);
  }

  function create(opts) {
    opts = opts || {};
    var layout = null, minX = 0, maxX = 1, minZ = 0, maxZ = 1;
    var solids = [], trackers = [], specialSolids = [], specialTrackers = [], groundZones = [];
    var state = { x: 0, z: 0, heading: 0, radius: RADIUS };
    var input = { forward: false, back: false, left: false, right: false };
    var stepAccum = 0, lastBumpAt = -10, lastBumpKeyAt = {}, lastPathT = 0;
    var recording = { path: [], bumps: [], passed: [], specialPassed: [] };
    var lastCamX = 0, lastCamZ = 0, lastCamHeading = 0;
    var lastSX = 0, lastSZ = 0, lastSH = 0;
    var tmpDir = null;

    function rectClearanceDist(x, z, o) {
      var dx = Math.max(Math.abs(x - o.x) - o.w / 2, 0);
      var dz = Math.max(Math.abs(z - o.z) - o.d / 2, 0);
      return Math.sqrt(dx * dx + dz * dz);
    }

    function makeTracker() { return { active: false, minDist: Infinity, minClear: Infinity, touched: false, time: 0, x: 0, z: 0 }; }

    function setLayout(l) {
      layout = l;
      var W = l.width, L = l.length;
      minX = l.bounds ? l.bounds.minX : -W / 2; maxX = l.bounds ? l.bounds.maxX : W / 2;
      minZ = l.bounds ? l.bounds.minZ : -L / 2; maxZ = l.bounds ? l.bounds.maxZ : L / 2;
      groundZones = l.groundZones || l.zones || [];
      solids = []; specialSolids = [];
      for (var i = 0; i < l.obstacles.length; i++) {
        var o = l.obstacles[i];
        solids.push({ x: o.x, z: o.z, w: o.w, d: o.d, type: o.type, index: i, key: o.type + '#' + i });
      }
      if (l.soundSources) {
        if (l.soundSources.vending) {
          var v = l.soundSources.vending, mx = v.x + (v.x > 0 ? -0.12 : 0.12);
          var vs = { x: mx, z: v.z, w: 0.72, d: 0.98, h: 1.9, type: 'vending machine', index: -1, key: 'vending' };
          solids.push(vs); specialSolids.push(vs);
        }
        if (l.soundSources.trafficLight) {
          var t = l.soundSources.trafficLight;
          var ts = { x: t.x, z: t.z, w: 0.3, d: 0.3, h: 0.4, type: 'traffic light', index: -1, key: 'trafficLight' };
          solids.push(ts); specialSolids.push(ts);
        }
      }
      trackers = l.obstacles.map(makeTracker);
      specialTrackers = specialSolids.map(makeTracker);
    }

    function reset() {
      state.x = layout.start.x;
      state.z = layout.start.z;
      state.heading = layout.start.heading || 0;
      input.forward = input.back = input.left = input.right = false;
      stepAccum = 0; lastBumpAt = -10; lastBumpKeyAt = {}; lastPathT = 0;
      recording = {
        path: [{ t: 0, x: r3(state.x), z: r3(state.z), heading: Math.round(state.heading * 10000) / 10000 }],
        bumps: [], passed: [], specialPassed: []
      };
      for (var i = 0; i < trackers.length; i++) trackers[i] = makeTracker();
      for (var j = 0; j < specialTrackers.length; j++) specialTrackers[j] = makeTracker();
      rememberSync();
    }

    function rememberSync() {
      lastCamX = state.x; lastCamZ = state.z; lastCamHeading = state.heading;
      lastSX = state.x; lastSZ = state.z; lastSH = state.heading;
    }

    function applyToCamera(camera) {
      camera.position.set(state.x, EYE, state.z);
      camera.up.set(0, 1, 0);
      camera.rotation.set(0, -state.heading, 0);
      camera.rotation.order = 'YXZ';
      rememberSync();
    }

    // Adopt external teleports on either LOSDebug.player or LOSDebug.camera.
    function checkExternalCamera(camera) {
      if (!tmpDir) tmpDir = new THREE.Vector3();
      camera.getWorldDirection(tmpDir);
      var camH = Math.atan2(tmpDir.x, -tmpDir.z);
      var camMoved = Math.hypot(camera.position.x - lastCamX, camera.position.z - lastCamZ) > 0.002 || Math.abs(angDiff(camH, lastCamHeading)) > 0.002;
      var stChanged = Math.abs(state.x - lastSX) > 1e-6 || Math.abs(state.z - lastSZ) > 1e-6 || Math.abs(state.heading - lastSH) > 1e-6;
      if (!stChanged && camMoved) {
        state.x = camera.position.x;
        state.z = camera.position.z;
        state.heading = camH;
        rememberSync();
      }
    }

    function groundMaterial() {
      for (var i = 0; i < groundZones.length; i++) {
        var g = groundZones[i];
        if (Math.abs(state.x - g.x) <= g.w / 2 + 1e-6 && Math.abs(state.z - g.z) <= g.d / 2 + 1e-6) return g.material;
      }
      return 'asphalt';
    }

    function wallDistance() {
      return Math.max(0, Math.min(state.x - minX, maxX - state.x, state.z - minZ, maxZ - state.z));
    }

    // Circle of radius RADIUS against AABBs + street walls, pushing out along penetration normals.
    function moveAndCollide(stepX, stepZ) {
      var nx = state.x + stepX, nz = state.z + stepZ, hits = [];
      if (nx < minX + RADIUS) { nx = minX + RADIUS; hits.push({ nx: 1, nz: 0, type: 'wall', index: -1, key: 'wall:left' }); }
      else if (nx > maxX - RADIUS) { nx = maxX - RADIUS; hits.push({ nx: -1, nz: 0, type: 'wall', index: -1, key: 'wall:right' }); }
      if (nz < minZ + RADIUS) { nz = minZ + RADIUS; hits.push({ nx: 0, nz: 1, type: 'wall', index: -1, key: 'wall:far' }); }
      else if (nz > maxZ - RADIUS) { nz = maxZ - RADIUS; hits.push({ nx: 0, nz: -1, type: 'wall', index: -1, key: 'wall:near' }); }

      for (var pass = 0; pass < 3; pass++) {
        for (var i = 0; i < solids.length; i++) {
          var s = solids[i], hx = s.w / 2, hz = s.d / 2;
          var cx = Math.max(s.x - hx, Math.min(s.x + hx, nx));
          var cz = Math.max(s.z - hz, Math.min(s.z + hz, nz));
          var dx = nx - cx, dz = nz - cz, d2 = dx * dx + dz * dz;
          if (d2 < RADIUS * RADIUS - 1e-10) {
            var ox, oz, push, pen;
            if (d2 > 1e-12) {
              var d = Math.sqrt(d2); ox = dx / d; oz = dz / d; pen = RADIUS - d;
            } else {
              var dl = nx - (s.x - hx), dr = (s.x + hx) - nx, dt = nz - (s.z - hz), db = (s.z + hz) - nz;
              var m = Math.min(dl, dr, dt, db);
              ox = m === dl ? -1 : (m === dr ? 1 : 0);
              oz = m === dt ? -1 : (m === db ? 1 : 0);
              pen = m + RADIUS;
            }
            push = pen; nx += ox * push; nz += oz * push;
            hits.push({ nx: ox, nz: oz, type: s.type, index: s.index, key: s.key });
          }
        }
      }
      // Record unique impacts where the attempted motion went into the surface.
      var best = null, bestImpact = 0;
      for (var j = 0; j < hits.length; j++) {
        var h = hits[j], into = -(stepX * h.nx + stepZ * h.nz);
        if (h.index >= 0 && into > 1e-6 && trackers[h.index]) trackers[h.index].touched = true;
        if (into > 1e-6) {
          for (var sp = 0; sp < specialSolids.length; sp++) {
            if (specialSolids[sp].key === h.key && specialTrackers[sp]) specialTrackers[sp].touched = true;
          }
        }
        if (into > bestImpact + 1e-9) { bestImpact = into; best = h; }
      }
      nx = Math.max(minX + RADIUS, Math.min(maxX - RADIUS, nx));
      nz = Math.max(minZ + RADIUS, Math.min(maxZ - RADIUS, nz));
      state.x = nx; state.z = nz;
      return bestImpact > 1e-5 ? best : null;
    }

    function closeTracker(i) {
      var tr = trackers[i];
      if (!tr.active) return;
      var touched = tr.touched;
      tr.active = false; tr.touched = false;
      if (!touched && tr.minDist <= 1.0) {
        var o = layout.obstacles[i];
        recording.passed.push({
          obstacle: o, index: i, type: o.type, name: localName(o.type),
          minDistance: r3(tr.minDist), minClearance: r3(tr.minClear), distance: r3(tr.minDist),
          time: r3(tr.time), t: r3(tr.time), x: r3(tr.x), z: r3(tr.z)
        });
      }
    }

    function closeSpecialTracker(i) {
      var tr = specialTrackers[i], s = specialSolids[i];
      if (!tr || !tr.active) return;
      var touched = tr.touched;
      tr.active = false; tr.touched = false;
      if (!touched && tr.minDist <= 1.0) {
        recording.specialPassed.push({
          obstacle: { x: s.x, z: s.z, w: s.w, d: s.d, h: s.h, type: s.type },
          index: -1, key: s.key, type: s.type, name: localName(s.type),
          minDistance: r3(tr.minDist), minClearance: r3(tr.minClear), distance: r3(tr.minDist),
          time: r3(tr.time), t: r3(tr.time), x: r3(tr.x), z: r3(tr.z)
        });
      }
    }

    function trackProximity(list, trList, isSpecial, dtElapsed) {
      for (var i = 0; i < list.length; i++) {
        var o = list[i], tr = trList[i];
        var dSurf = rectClearanceDist(state.x, state.z, o);
        if (!tr.active && dSurf <= 1.0) {
          tr.active = true; tr.minDist = dSurf; tr.minClear = Math.max(0, dSurf - RADIUS); tr.time = dtElapsed; tr.x = state.x; tr.z = state.z;
        } else if (tr.active) {
          if (dSurf < tr.minDist) { tr.minDist = dSurf; tr.minClear = Math.max(0, dSurf - RADIUS); tr.time = dtElapsed; tr.x = state.x; tr.z = state.z; }
          if (dSurf > 1.3) { if (isSpecial) closeSpecialTracker(i); else closeTracker(i); }
        }
      }
    }

    function update(dt, elapsed) {
      if (!layout || dt <= 0) return;
      var turn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      var dirMove = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
      var speed = dirMove > 0 ? FWD_SPEED : (dirMove < 0 ? BACK_SPEED : 0);

      var n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n;
      for (var k = 0; k < n; k++) {
        if (turn) state.heading = wrapAngle(state.heading + turn * TURN_RATE * h);
        var stepX = Math.sin(state.heading) * dirMove * speed * h;
        var stepZ = -Math.cos(state.heading) * dirMove * speed * h;
        var beforeX = state.x, beforeZ = state.z;
        var hit = moveAndCollide(stepX, stepZ);
        var actual = Math.hypot(state.x - beforeX, state.z - beforeZ);
        stepAccum += actual;
        while (stepAccum >= 0.5) {
          stepAccum -= 0.5;
          if (opts.onStep && actual > 0.0005) opts.onStep(groundMaterial());
        }
        if (hit) {
          var key = hit.key;
          if (elapsed - lastBumpAt >= 0.35 && elapsed - (lastBumpKeyAt[key] !== undefined ? lastBumpKeyAt[key] : -10) >= 0.75) {
            lastBumpAt = elapsed; lastBumpKeyAt[key] = elapsed;
            var tR = r3(elapsed);
            recording.bumps.push({
              obstacle: hit.index >= 0 ? layout.obstacles[hit.index] : key,
              index: hit.index, type: hit.type, key: key, name: localName(hit.type),
              x: r3(state.x), z: r3(state.z), time: tR, t: tR
            });
            if (opts.onBump) opts.onBump(hit.type === 'vending machine' ? 'wall' : hit.type === 'traffic light' ? 'bollard' : hit.type);
          }
        }
      }

      if (elapsed - lastPathT >= 0.1) {
        lastPathT = elapsed;
        recording.path.push({ t: Math.round(elapsed * 1000) / 1000, x: r3(state.x), z: r3(state.z), heading: Math.round(state.heading * 10000) / 10000 });
      }

      trackProximity(layout.obstacles, trackers, false, elapsed);
      trackProximity(specialSolids, specialTrackers, true, elapsed);
    }

    function finishRecording() {
      for (var i = 0; i < trackers.length; i++) closeTracker(i);
      for (var j = 0; j < specialTrackers.length; j++) closeSpecialTracker(j);
      return recording;
    }

    return {
      state: state,
      input: input,
      getRecording: function () { return recording; },
      setLayout: setLayout,
      reset: reset,
      update: update,
      groundMaterial: groundMaterial,
      wallDistance: wallDistance,
      applyToCamera: applyToCamera,
      checkExternalCamera: checkExternalCamera,
      finishRecording: finishRecording
    };
  }

  root.LOSPlayer = { create: create, RADIUS: RADIUS };
})(typeof window !== 'undefined' ? window : globalThis);

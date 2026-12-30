/* Title & ?video=1 street camera: centered down-street view, clear prop corridor, 1.5 m/s dolly. */
(function (root) {
  'use strict';

  var HEIGHT = 2.6;                 // within the requested 2.4-2.8 m eye height
  var PITCH = -8 * Math.PI / 180;    // shallow tilt keeps hanging neon signs in frame
  var DOLLY_SPEED = 1.0;            // m/s forward (along -Z into the street)
  var DOLLY_SEC = 4.0;              // 4 s of motion (4 m), then hold

  function isVideoMode() {
    var I = root.LOSI18n;
    return !!(I && I.queryParam && I.queryParam('video') === '1');
  }

  function boxPointDist(x, z, r) {
    var dx = Math.max(Math.abs(x - r.x) - r.w / 2, 0);
    var dz = Math.max(Math.abs(z - r.z) - r.d / 2, 0);
    return Math.sqrt(dx * dx + dz * dz);
  }

  // Exact 2D distance from the axis-aligned dolly segment (x = x0, z in [z1, z0]) to box r.
  function boxSegmentDist(x0, z0, z1, r) {
    var dx = Math.max(Math.abs(x0 - r.x) - r.w / 2, 0);
    var rMinZ = r.z - r.d / 2, rMaxZ = r.z + r.d / 2;
    var dz = Math.max(0, rMinZ - z0, z1 - rMaxZ);
    return Math.sqrt(dx * dx + dz * dz);
  }

  function propBoxes(layout) {
    var boxes = [], i;
    for (i = 0; i < (layout.obstacles || []).length; i++) boxes.push(layout.obstacles[i]);
    var ss = layout.soundSources || {};
    if (ss.vending) {
      var v = ss.vending, mx = v.x + (v.x > 0 ? -0.12 : 0.12);
      boxes.push({ x: mx, z: v.z, w: 0.78, d: 1.06 });
    }
    if (ss.trafficLight) {
      var t = ss.trafficLight;
      boxes.push({ x: t.x, z: t.z, w: 0.4, d: 0.4 });
    }
    return boxes;
  }

  // Pick a centered (x near 0) spot near the near end of the street with no prop close to the
  // camera or along the whole 6 m forward dolly line. Deterministic for every layout/seed.
  function chooseSpot(layout) {
    var halfL = layout.length / 2, boxes = propBoxes(layout);
    var xs = [0, -0.2, 0.2, -0.4, 0.4];
    var best = { x: 0, z: halfL - 4 }, bestScore = -1;
    for (var xi = 0; xi < xs.length; xi++) {
      var x0 = xs[xi];
      for (var z0 = halfL - 3.6; z0 >= halfL - 12.01; z0 -= 0.3) {
        var startClear = Infinity, segClear = Infinity;
        for (var i = 0; i < boxes.length; i++) {
          var sp = boxPointDist(x0, z0, boxes[i]);
          if (sp < startClear) startClear = sp;
          var sg = boxSegmentDist(x0, z0, z0 - DOLLY_SPEED * DOLLY_SEC, boxes[i]);
          if (sg < segClear) segClear = sg;
        }
        if (startClear >= 1.8 && segClear >= 1.25) return { x: x0, z: z0 };
        var score = Math.min(startClear / 1.8, segClear / 1.25);
        if (score > bestScore) { bestScore = score; best = { x: x0, z: Math.round(z0 * 1000) / 1000 }; }
      }
    }
    return best;
  }

  function applyTitlePose(camera, layout, basePos, baseQuat) {
    var spot = chooseSpot(layout);
    camera.up.set(0, 1, 0);
    basePos.set(spot.x, HEIGHT, spot.z);
    camera.position.copy(basePos);
    camera.rotation.set(PITCH, 0, 0, 'YXZ');
    baseQuat.copy(camera.quaternion);
  }

  function createDolly() {
    var startMs = 0, running = false;
    function holdBase(camera, basePos, baseQuat) {
      camera.position.copy(basePos);
      camera.quaternion.copy(baseQuat);
    }
    return {
      start: function (nowMs) {
        startMs = nowMs !== undefined ? nowMs : (root.performance ? performance.now() : Date.now());
        running = true;
      },
      stop: function () { running = false; },
      isRunning: function () { return running; },
      update: function (nowMs, camera, basePos, baseQuat, reduced) {
        if (reduced || !running) { holdBase(camera, basePos, baseQuat); return; }
        var t = (nowMs - startMs) / 1000;
        if (t < 0) t = 0;
        if (t > DOLLY_SEC) t = DOLLY_SEC;
        camera.position.set(basePos.x, basePos.y, basePos.z - DOLLY_SPEED * t);
        camera.quaternion.copy(baseQuat);
      }
    };
  }

  root.LOSTitleCamera = {
    HEIGHT: HEIGHT,
    DOLLY_SPEED: DOLLY_SPEED,
    DOLLY_SEC: DOLLY_SEC,
    isVideoMode: isVideoMode,
    chooseSpot: chooseSpot,
    applyTitlePose: applyTitlePose,
    createDolly: createDolly
  };
})(typeof window !== 'undefined' ? window : globalThis);

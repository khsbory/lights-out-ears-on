/* Reveal camera fit: fixed overhead view (no street flight). Video mode fills x=40..1880 or y=20..840
   (whichever limits first) and keeps bottom 22% free of floor, path, rings and labels. */
(function (root) {
  'use strict';

  function isVideoMode() {
    var q = root.LOSI18n && root.LOSI18n.queryParam ? root.LOSI18n.queryParam('video') : null;
    return q === '1' || q === 'true';
  }

  function computeFreeArea() {
    var winW = window.innerWidth || 1280, winH = window.innerHeight || 720, landscape = winW >= winH;
    if (isVideoMode()) {
      var leftV = 28, rightV = winW - 28, topV = 26, bottomV = Math.floor(winH * 0.78);
      return {
        landscape: landscape, left: leftV, right: rightV, top: topV, bottom: bottomV,
        availW: Math.max(80, rightV - leftV), availH: Math.max(80, bottomV - topV),
        availCx: (leftV + rightV) / 2, availCy: (topV + bottomV) / 2,
        hasCard: false, cardLeft: winW, cardTop: bottomV, video: true
      };
    }
    var cardEl = document.getElementById('result-panel');
    var cr = cardEl && cardEl.style.display !== 'none' ? cardEl.getBoundingClientRect() : null;
    var hasCard = !!(cr && cr.width > 0 && cr.height > 0);
    var left = 22, right = winW - 22, top = 22, bottom = winH - 22;
    if (hasCard) {
      if (landscape) right = Math.max(left + 100, Math.min(winW - 24, cr.left - 24));
      else bottom = Math.max(top + 100, Math.min(winH - 16, cr.top - 22));
    }
    var availW = Math.max(80, right - left), availH = Math.max(80, bottom - top);
    return {
      landscape: landscape, left: left, right: right, top: top, bottom: bottom,
      availW: availW, availH: availH, availCx: (left + right) / 2, availCy: (top + bottom) / 2,
      hasCard: hasCard, cardLeft: hasCard && landscape ? cr.left : winW,
      cardTop: hasCard && !landscape ? cr.top : winH, video: false
    };
  }

  function fit(layout, fov, toPos, toQuat, toUp, scratch, extraRings) {
    var winW = window.innerWidth || 1280, winH = window.innerHeight || 720, aspect = winW / winH;
    var free = computeFreeArea();
    var tilt = root.LOSGeo.revealTilt(layout, free.landscape);
    var C = new THREE.Vector3(tilt.cx, tilt.cy, tilt.cz).normalize();
    toUp.set(0, 1, 0);
    scratch.fov = fov; scratch.aspect = aspect; scratch.up.copy(toUp);
    scratch.position.copy(C).multiplyScalar(100); scratch.lookAt(0, 0, 0); scratch.updateMatrixWorld(true);
    toQuat.copy(scratch.quaternion);
    var me = scratch.matrixWorld.elements;
    var R = new THREE.Vector3(me[0], me[1], me[2]);
    var U = new THREE.Vector3(me[4], me[5], me[6]);
    var tanH = Math.tan(fov * Math.PI / 360), tanW = tanH * aspect;
    var LW = layout.width, LL = layout.length, hw = LW / 2, hl = LL / 2, big = Math.min(winW, winH) >= 700;
    var mE = big ? 60 : 8;

    var floorPts = [
      new THREE.Vector3(-hw, 0.05, -hl), new THREE.Vector3(hw, 0.05, -hl),
      new THREE.Vector3(hw, 0.05, hl), new THREE.Vector3(-hw, 0.05, hl)
    ];
    var curbPts = [
      new THREE.Vector3(-hw - 0.32, 0.12, -hl - 0.32), new THREE.Vector3(hw + 0.32, 0.12, -hl - 0.32),
      new THREE.Vector3(hw + 0.32, 0.12, hl + 0.32), new THREE.Vector3(-hw - 0.32, 0.12, hl + 0.32)
    ];

    var keyPts = [], k;
    function addRingPts(cx, cz, r, n, y) {
      for (var a = 0; a < n; a++) {
        var th = (a / n) * Math.PI * 2;
        keyPts.push(new THREE.Vector3(cx + Math.cos(th) * r, y, cz + Math.sin(th) * r));
      }
    }
    addRingPts(layout.start.x, layout.start.z, free.video ? 1.4 : 1.15, 12, 0.12);
    addRingPts(layout.destination.x, layout.destination.z, free.video ? 2.1 : 1.25, 14, 0.12);

    var dest = layout.destination, cwx = 0, cwz = 0, cnx = 0, cnz = 1;
    if (dest.wall === 'left') { cwx = -hw; cwz = dest.z; cnx = 1; cnz = 0; }
    else if (dest.wall === 'right') { cwx = hw; cwz = dest.z; cnx = -1; cnz = 0; }
    else { cwx = dest.x; cwz = -hl; cnx = 0; cnz = 1; }
    var tx = cnz, tz = cnx, cafePts = [];
    function addCafePt(dOff, y, sOff) {
      cafePts.push(new THREE.Vector3(cwx + cnx * dOff + tx * sOff, y, cwz + cnz * dOff + tz * sOff));
    }
    var doorYs = [0.0, 1.3, 2.7], doorXs = [-1.2, 0, 1.2], i, j;
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) addCafePt(0.35, doorYs[i], doorXs[j]);
    var signYs = [3.9, 5.0, 6.7], signXs = [-2.3, 0, 2.3];
    for (i = 0; i < 3; i++) for (j = 0; j < 3; j++) addCafePt(0.4, signYs[i], signXs[j]);
    var poolDs = [1.2, 3.4], poolXs = [-2.0, 0, 2.0];
    for (i = 0; i < 2; i++) for (j = 0; j < 3; j++) addCafePt(poolDs[i], 0.05, poolXs[j]);

    // Exact outer top edges of the cutaway facades and cap trim (y up to ~8.95 m, cap depth up to 0.09 m).
    var facadeTopPts = [], sideIsLeft = C.x >= 0, fsx = sideIsLeft ? -hw + 0.09 : hw - 0.09;
    for (k = 0; k <= 6; k++) {
      var zz = -hl + (LL * k) / 6;
      facadeTopPts.push(new THREE.Vector3(fsx, 9.0, zz));
      var xx = -hw + (LW * k) / 6;
      facadeTopPts.push(new THREE.Vector3(xx, 9.0, -hl + 0.09));
    }
    var portPts = floorPts.concat(keyPts), videoRingPts = [];
    if (extraRings) {
      for (var er = 0; er < extraRings.length; er++) {
        var rg = extraRings[er];
        for (var ra = 0; ra < 8; ra++) {
          var rth = (ra / 8) * Math.PI * 2;
          videoRingPts.push(new THREE.Vector3(rg.x + Math.cos(rth) * rg.r, 0.14, rg.z + Math.sin(rth) * rg.r));
        }
      }
    }
    var setPts = floorPts.concat(curbPts, keyPts, videoRingPts, cafePts, facadeTopPts);

    function measureSet(pts, look, dist) {
      var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (var p = 0; p < pts.length; p++) {
        var px = pts[p].x - look.x, py = pts[p].y - look.y, pz = pts[p].z - look.z;
        var vx = px * R.x + py * R.y + pz * R.z, vy = px * U.x + py * U.y + pz * U.z;
        var depth = Math.max(2, dist - (px * C.x + py * C.y + pz * C.z));
        var sx = ((vx / (depth * tanW)) * 0.5 + 0.5) * winW, sy = (0.5 - (vy / (depth * tanH)) * 0.5) * winH;
        if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
      }
      return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
    }
    function centerPts(pts, look, dist, tx0, ty0) {
      for (var it = 0; it < 12; it++) {
        var b = measureSet(pts, look, dist);
        var dxPx = tx0 - (b.minX + b.maxX) * 0.5, dyPx = ty0 - (b.minY + b.maxY) * 0.5;
        if (Math.abs(dxPx) < 0.02 && Math.abs(dyPx) < 0.02) break;
        look.addScaledVector(R, -dxPx * (dist * tanW) / (0.5 * winW)).addScaledVector(U, dyPx * (dist * tanH) / (0.5 * winH));
      }
    }
    function inBox(b, x0, y0, x1, y1) { return b.minX >= x0 && b.maxX <= x1 && b.minY >= y0 && b.maxY <= y1; }

    var look = new THREE.Vector3(0, 0, 0), tmpLook = new THREE.Vector3(0, 0, 0), D = 60, lo = 12, hi = 1200;

    if (free.video) {
      // Target box reaches x=40..1880 or y=20..840 (whichever limits first); bottom 22% stays free.
      var x0 = Math.round(winW * (40 / 1920)), x1 = Math.round(winW * (1880 / 1920));
      var y0 = Math.round(winH * (20 / 1080)), y1 = Math.min(Math.round(winH * (836 / 1080)), free.bottom - 6);
      var tcx = (x0 + x1) * 0.5, tcy = (y0 + y1) * 0.5;
      var okVideo = function (dist) {
        centerPts(setPts, tmpLook, dist, tcx, tcy);
        return inBox(measureSet(setPts, tmpLook, dist), x0, y0, x1, y1);
      };
      for (k = 0; k < 34; k++) { var vm = (lo + hi) * 0.5; if (okVideo(vm)) hi = vm; else lo = vm; }
      D = hi;
      centerPts(setPts, look, D, tcx, tcy);
    } else {
      var ok = function (dist) {
        centerPts(floorPts, tmpLook, dist, free.availCx, free.availCy);
        var fb = measureSet(floorPts, tmpLook, dist), kb = measureSet(keyPts, tmpLook, dist);
        var cb = measureSet(cafePts, tmpLook, dist), tb = measureSet(facadeTopPts, tmpLook, dist);
        if (free.landscape) {
          if (!inBox(fb, Math.max(8, free.left - 12), 8, Math.min(winW - 8, free.right + 10), winH - 8)) return false;
          if (!inBox(kb, 8, 8, free.cardLeft - 12, winH - 8)) return false;
          if (!inBox(cb, free.left + mE, free.top + mE, free.right - mE, free.bottom - mE)) return false;
          if (!inBox(tb, 12, 12, winW - 12, winH - 20)) return false;
          return true;
        }
        if (!inBox(measureSet(portPts, tmpLook, dist), free.left, free.top, free.right, free.cardTop - 10)) return false;
        var pb = measureSet(portPts, tmpLook, dist);
        if (pb.maxX - pb.minX > free.availW * 0.97 || pb.maxY - pb.minY > free.availH * 0.95) return false;
        if (!inBox(cb, free.left + mE, free.top + mE, free.right - mE, free.bottom - mE)) return false;
        if (tb.minY < 10) return false;
        return true;
      };
      for (k = 0; k < 32; k++) { var mid = (lo + hi) * 0.5; if (ok(mid)) hi = mid; else lo = mid; }
      D = hi;
      centerPts(floorPts, look, D, free.availCx, free.availCy);
    }

    toPos.copy(look).addScaledVector(C, D);
    if (!isFinite(toPos.x)) toPos.x = C.x * D;
    if (!isFinite(toPos.y)) toPos.y = Math.max(12, C.y * D);
    if (!isFinite(toPos.z)) toPos.z = C.z * D;
    return { far: Math.max(360, D * 2.4 + 240), free: free, dist: D, look: look.clone(), dir: C.clone() };
  }

  root.LOSRevealCamera = { freeArea: computeFreeArea, fit: fit, isVideoMode: isVideoMode };
})(typeof window !== 'undefined' ? window : globalThis);

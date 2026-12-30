/* Reveal labels: placed directly beside their own ring (nearest edge <= 30 px from ring, 1920x1080)
   without covering path, door, CAFE sign, other rings or labels, with a short leader line to the ring. */
(function (root) {
  'use strict';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function overlaps(a, b, pad) {
    pad = pad || 0;
    return a.x < b.x + b.w + pad && a.x + a.w > b.x - pad && a.y < b.y + b.h + pad && a.y + a.h > b.y - pad;
  }
  function overlapArea(a, b, pad) {
    pad = pad || 0;
    var w = Math.min(a.x + a.w, b.x + b.w + pad) - Math.max(a.x, b.x - pad);
    var h = Math.min(a.y + a.h, b.y + b.h + pad) - Math.max(a.y, b.y - pad);
    return w > 0 && h > 0 ? w * h : 0;
  }
  function distRectPoint(r, px, py) {
    var dx = px - clamp(px, r.x, r.x + r.w), dy = py - clamp(py, r.y, r.y + r.h);
    return Math.sqrt(dx * dx + dy * dy);
  }
  function ringScreenData(ring, camera, W, H) {
    var v = new THREE.Vector3(), pts = [], i, a;
    function proj(x, z) {
      v.set(x, 0.12, z).project(camera);
      return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
    }
    var c = proj(ring.x, ring.z), minR = Infinity, sumR = 0;
    for (i = 0; i < 32; i++) {
      a = (i / 32) * Math.PI * 2;
      var p = proj(ring.x + Math.cos(a) * ring.r, ring.z + Math.sin(a) * ring.r);
      pts.push(p);
      var d = Math.hypot(p.x - c.x, p.y - c.y);
      if (d < minR) minR = d;
      sumR += d;
    }
    return { cx: c.x, cy: c.y, pts: pts, rAvg: sumR / 32, rIn: minR };
  }

  function layout(labels, camera, layoutCfg) {
    var video = !!layoutCfg.video, layoutStreet = layoutCfg.layout;
    var avoidRect = layoutCfg.avoidRect, boundsRect = layoutCfg.boundsRect, avoidData = layoutCfg.avoidData;
    var allRings = layoutCfg.allRings || [];
    var W = window.innerWidth || 800, H = window.innerHeight || 600, M = 8;
    var ringScreens = allRings.map(function (rg) { return ringScreenData(rg, camera, W, H); });

    var i, l;
    for (i = 0; i < labels.length; i++) if (labels[i].line) labels[i].line.style.display = 'none';
    var ordered = labels.filter(function (lb) { return lb.visible; }).sort(function (a, b) { return a.priority - b.priority; });
    if (!ordered.length) return;

    if (avoidRect) {
      avoidRect = {
        x: avoidRect.left !== undefined ? avoidRect.left : (avoidRect.x || 0),
        y: avoidRect.top !== undefined ? avoidRect.top : (avoidRect.y || 0),
        w: avoidRect.width !== undefined ? avoidRect.width : (avoidRect.w || 0),
        h: avoidRect.height !== undefined ? avoidRect.height : (avoidRect.h || 0)
      };
    }

    var ratio = Math.min(1, Math.min(W / 1920, H / 1080)), minFs, fs;
    if (video) {
      fs = Math.max(18, Math.round(48 * Math.min(W / 1920, H / 1080)));
      minFs = fs;
    } else {
      minFs = W < 520 ? 10 : 11;
      fs = W < 520 ? 12.5 : Math.round(Math.max(13, 20 * Math.sqrt(ratio)) * 2) / 2;
    }
    var boundsArea = boundsRect ? Math.max(100, boundsRect.w * boundsRect.h) : W * H;
    var cardArea = avoidRect ? Math.max(0, avoidRect.w * avoidRect.h) : 0;
    var budget = Math.max(boundsArea * 0.55, Math.max(boundsArea, W * H - cardArea) * 0.42);

    function styleAll(fontSize) {
      var padCss = fontSize >= 36 ? '6px 16px' : (fontSize >= 16 ? '4px 11px' : (fontSize <= 11 ? (W < 520 ? '1.5px 6px' : '2px 7px') : (W < 520 ? '2px 6px' : '3px 8px')));
      var lhCss = fontSize <= 11 ? '1.15' : '1.2';
      for (var k = 0; k < ordered.length; k++) {
        var L = ordered[k];
        if (L.appliedFs !== fontSize || !L.lw || L.lhCss !== lhCss) {
          L.el.style.fontSize = fontSize + 'px';
          L.el.style.padding = padCss;
          L.el.style.lineHeight = lhCss;
          L.lw = L.el.offsetWidth || 120;
          L.lh = L.el.offsetHeight || 26;
          L.appliedFs = fontSize;
          L.lhCss = lhCss;
        }
      }
    }
    styleAll(fs);
    if (!video) {
      for (var fitIt = 0; fitIt < 4 && fs > minFs; fitIt++) {
        var sumArea = 0;
        for (var ai = 0; ai < ordered.length; ai++) sumArea += (ordered[ai].lw + 4) * (ordered[ai].lh + 4);
        if (sumArea <= budget) break;
        var scaled = Math.floor(fs * Math.sqrt(budget / sumArea) * 0.96 * 2) / 2;
        fs = Math.max(minFs, Math.min(fs - 0.5, scaled));
        styleAll(fs);
      }
    }

    var bx = Math.max(M, boundsRect ? (boundsRect.x || 0) : M), by = Math.max(M, boundsRect ? (boundsRect.y || 0) : M);
    var bxEnd = Math.min(W - M, bx + (boundsRect ? (boundsRect.w || W) : (W - 2 * M)));
    var byEnd = Math.min(H - M, by + (boundsRect ? (boundsRect.h || H) : (H - 2 * M)));
    if (video) byEnd = Math.min(byEnd, Math.floor(H * 0.78) - 4);

    var hardRects = avoidData && avoidData.rects ? avoidData.rects : [];
    var pathPts = avoidData && avoidData.path ? avoidData.path : [];
    var pathR = avoidData && avoidData.pathHalfW ? avoidData.pathHalfW : 14;
    function pathHits(rr) {
      for (var pi = 0; pi < pathPts.length; pi++) if (distRectPoint(rr, pathPts[pi].x, pathPts[pi].y) < pathR) return true;
      return false;
    }

    var placed = [];
    var gaps = [8, 5, 13, 18, 24];

    for (var i2 = 0; i2 < ordered.length; i2++) {
      var L = ordered[i2], el = L.el, own = ringScreens[L.ringIdx];
      if (!own) continue;
      var lw = L.lw || 120, lh = L.lh || 26, best = null, cands = [], m, a;

      function ownGapInfo(r) {
        var dMin = Infinity;
        for (var k = 0; k < 32; k++) {
          var d = distRectPoint(r, own.pts[k].x, own.pts[k].y);
          if (d < dMin) dMin = d;
          if (dMin < 2.5) return { dMin: dMin, dc: distRectPoint(r, own.cx, own.cy) };
        }
        return { dMin: dMin, dc: distRectPoint(r, own.cx, own.cy) };
      }

      function validClose(r) {
        if (r.x < bx - 0.5 || r.y < by - 0.5 || r.x + r.w > bxEnd + 0.5 || r.y + r.h > byEnd + 0.5) return false;
        var gi = ownGapInfo(r);
        if (gi.dMin < 2.5 || gi.dMin > 28 || gi.dc <= own.rIn * 0.95) return false;
        for (var h = 0; h < hardRects.length; h++) if (hardRects[h] && overlaps(r, hardRects[h], 10)) return false;
        if (avoidRect && overlaps(r, avoidRect, 8)) return false;
        if (pathHits(r)) return false;
        for (var ri = 0; ri < ringScreens.length; ri++) {
          if (ri === L.ringIdx) continue;
          var os = ringScreens[ri];
          if (distRectPoint(r, os.cx, os.cy) < os.rAvg * 0.95) return false;
        }
        for (var p = 0; p < placed.length; p++) if (overlaps(r, placed[p], 5)) return false;
        return true;
      }

      // Candidate positions around the ring at controlled gaps (all close to the ring).
      for (var gIdx = 0; gIdx < gaps.length; gIdx++) {
        var gap = gaps[gIdx];
        for (a = 0; a < 24; a++) {
          var th = (a / 24) * Math.PI * 2, ct = Math.cos(th), st = Math.sin(th), rDir = 0;
          for (var k2 = 0; k2 < 32; k2++) {
            var dot = (own.pts[k2].x - own.cx) * ct + (own.pts[k2].y - own.cy) * st;
            if (dot > rDir) rDir = dot;
          }
          var rad = rDir + gap + (lw * 0.5) * Math.abs(ct) + (lh * 0.5) * Math.abs(st);
          var x = clamp(own.cx + ct * rad - lw * 0.5, bx, Math.max(bx, bxEnd - lw));
          var y = clamp(own.cy + st * rad - lh * 0.5, by, Math.max(by, byEnd - lh));
          var r = { x: x, y: y, w: lw, h: lh };
          cands.push(r);
          if (validClose(r)) {
            var gi = ownGapInfo(r);
            if (!best || gi.dMin < best.score) { best = r; best.score = gi.dMin; }
          }
        }
      }

      if (!best) {
        var bestCost = Infinity;
        for (m = 0; m < cands.length; m++) {
          var rr = cands[m], gi2 = ownGapInfo(rr);
          if (gi2.dMin > 30) continue; // Never place a label farther than 30 px from its ring.
          var rClamped = rr, cost = gi2.dMin < 2.5 ? 60000 : 0;
          if (hardRects.length) for (var h2 = 0; h2 < hardRects.length; h2++) if (hardRects[h2]) cost += overlapArea(rClamped, hardRects[h2], 10) * 5000;
          if (avoidRect) cost += overlapArea(rClamped, avoidRect, 8) * 5000;
          if (pathHits(rClamped)) cost += 1000000;
          cost += Math.max(0, bx - rr.x) * 500 + Math.max(0, by - rr.y) * 500 + Math.max(0, rr.x + lw - bxEnd) * 500 + Math.max(0, rr.y + lh - byEnd) * 500;
          for (var p2 = 0; p2 < placed.length; p2++) cost += overlapArea(rClamped, placed[p2], 2) * 100;
          for (var ri2 = 0; ri2 < ringScreens.length; ri2++) {
            if (ri2 === L.ringIdx) continue;
            var os2 = ringScreens[ri2];
            cost += overlapArea(rClamped, { x: os2.cx - os2.rAvg, y: os2.cy - os2.rAvg, w: os2.rAvg * 2, h: os2.rAvg * 2 }, 0) * 500;
          }
          if (cost < bestCost) { bestCost = cost; best = rClamped; }
        }
        if (!best) {
          var r0 = cands[0];
          best = { x: clamp(r0.x, M, Math.max(M, W - M - lw)), y: clamp(r0.y, M, Math.max(M, H - M - lh)), w: lw, h: lh };
        }
      }

      placed.push(best);
      el.style.transform = 'translate(' + Math.round(best.x) + 'px,' + Math.round(best.y) + 'px)';

      if (L.line) {
        var lx = clamp(own.cx, best.x, best.x + best.w), ly = clamp(own.cy, best.y, best.y + best.h);
        var rx = own.cx, ry = own.cy, bestD = Infinity;
        for (var k3 = 0; k3 < 32; k3++) {
          var dd = Math.hypot(own.pts[k3].x - lx, own.pts[k3].y - ly);
          if (dd < bestD) { bestD = dd; rx = own.pts[k3].x; ry = own.pts[k3].y; }
        }
        L.line.setAttribute('x1', lx.toFixed(1)); L.line.setAttribute('y1', ly.toFixed(1));
        L.line.setAttribute('x2', rx.toFixed(1)); L.line.setAttribute('y2', ry.toFixed(1));
        L.line.setAttribute('stroke-width', fs >= 36 ? '3' : '2');
        L.line.style.display = '';
      }
    }
  }

  root.LOSRevealLabels = { layout: layout };
})(typeof window !== 'undefined' ? window : globalThis);

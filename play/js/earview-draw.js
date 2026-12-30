/* First-person Canvas 2D renderer for Sound view: black street, ground ripples, brief sound-lit outlines. */
(function (root) {
  'use strict';

  var STYLES = root.LOSEarWorld.STYLES;
  var KINDS = ['vending', 'step', 'drip', 'traffic', 'bell', 'bump'];
  var NB = 24, BSTEP = 0.024, TAU = Math.PI * 2;
  var NEAR = 0.22;

  var buckets = {}, coreColor = {}, glowColor = {};
  for (var k = 0; k < KINDS.length; k++) {
    var kind = KINDS[k], st = STYLES[kind];
    buckets[kind] = []; coreColor[kind] = []; glowColor[kind] = [];
    for (var b = 0; b < NB; b++) {
      buckets[kind].push([]);
      var a = (b + 0.5) * BSTEP;
      coreColor[kind].push('rgba(' + st.rgb + ',' + a.toFixed(4) + ')');
      glowColor[kind].push('rgba(' + st.rgb + ',' + (a * 0.22).toFixed(4) + ')');
    }
  }

  function circleTable(n) {
    var c = [], s = [];
    for (var i = 0; i < n; i++) { var a = (i / n) * TAU; c.push(Math.cos(a)); s.push(Math.sin(a)); }
    return { c: c, s: s };
  }
  var C64 = circleTable(64), C96 = circleTable(96);

  function rgba(rgb, a) { return 'rgba(' + rgb + ',' + Math.max(0, Math.min(1, a)).toFixed(4) + ')'; }
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var ox0 = 0, oy0 = 0, ox1 = 0, oy1 = 0;

  function clip2D(x0, y0, x1, y1, xmin, ymin, xmax, ymax) {
    var dx = x1 - x0, dy = y1 - y0, u0 = 0, u1 = 1, i, p, q, r;
    for (i = 0; i < 4; i++) {
      if (i === 0) { p = -dx; q = x0 - xmin; }
      else if (i === 1) { p = dx; q = xmax - x0; }
      else if (i === 2) { p = -dy; q = y0 - ymin; }
      else { p = dy; q = ymax - y0; }
      if (p === 0) { if (q < 0) return false; }
      else {
        r = q / p;
        if (p < 0) { if (r > u1) return false; if (r > u0) u0 = r; }
        else { if (r < u0) return false; if (r < u1) u1 = r; }
      }
    }
    ox0 = x0 + u0 * dx; oy0 = y0 + u0 * dy;
    ox1 = x0 + u1 * dx; oy1 = y0 + u1 * dy;
    return ox1 > ox0 || oy1 > oy0 || u1 > u0;
  }

  function traceSeg(ctx, x0, y0, z0, x1, y1, z1, cam) {
    var dx0 = x0 - cam.x, dz0 = z0 - cam.z, dx1 = x1 - cam.x, dz1 = z1 - cam.z;
    var ax = dx0 * cam.cos + dz0 * cam.sin, ay = y0 - cam.eye, az = dx0 * cam.sin - dz0 * cam.cos;
    var bx = dx1 * cam.cos + dz1 * cam.sin, by = y1 - cam.eye, bz = dx1 * cam.sin - dz1 * cam.cos;
    if (az < NEAR && bz < NEAR) return false;
    var t;
    if (az < NEAR) { t = (NEAR - az) / (bz - az); ax += (bx - ax) * t; ay += (by - ay) * t; az = NEAR; }
    else if (bz < NEAR) { t = (NEAR - az) / (bz - az); bx = ax + (bx - ax) * t; by = ay + (by - ay) * t; bz = NEAR; }
    var sx0 = cam.cx + (ax / az) * cam.f, sy0 = cam.cy - (ay / az) * cam.f;
    var sx1 = cam.cx + (bx / bz) * cam.f, sy1 = cam.cy - (by / bz) * cam.f;
    var m = cam.margin;
    if (!clip2D(sx0, sy0, sx1, sy1, -m, -m, cam.W + m, cam.H + m)) return false;
    ctx.moveTo(ox0, oy0);
    ctx.lineTo(ox1, oy1);
    return true;
  }

  function traceRing(ctx, x, z, radius, cam, tab) {
    var n = tab.c.length, i, any = false;
    var wx0 = x + tab.c[0] * radius, wz0 = z + tab.s[0] * radius;
    for (i = 1; i <= n; i++) {
      var j = i % n, wx1 = x + tab.c[j] * radius, wz1 = z + tab.s[j] * radius;
      if (traceSeg(ctx, wx0, 0.014, wz0, wx1, 0.014, wz1, cam)) any = true;
      wx0 = wx1; wz0 = wz1;
    }
    return any;
  }

  function strokeRing(ctx, x, z, radius, cam, st, alpha, pxScale, widthMul, brightCore) {
    if (alpha < 0.005 || radius < 0.07) return;
    ctx.beginPath();
    if (!traceRing(ctx, x, z, radius, cam, brightCore ? C96 : C64)) return;
    ctx.lineWidth = st.width * pxScale * widthMul * 3.8;
    ctx.strokeStyle = rgba(st.rgb, alpha * 0.14);
    ctx.stroke();
    ctx.lineWidth = st.width * pxScale * widthMul;
    ctx.strokeStyle = rgba(st.rgb, alpha);
    ctx.stroke();
    if (brightCore) {
      ctx.lineWidth = Math.max(1, st.width * 0.42 * pxScale * widthMul);
      ctx.strokeStyle = rgba(st.coreRgb, alpha * 0.62);
      ctx.stroke();
    }
  }

  function drawRadial(ctx, wx, wy, wz, worldRad, cam, rgb, alpha, W, H) {
    if (alpha < 0.004) return;
    var dx = wx - cam.x, dz = wz - cam.z;
    var cz = dx * cam.sin - dz * cam.cos;
    if (cz < 0.35) return;
    var cx = dx * cam.cos + dz * cam.sin;
    var sx = cam.cx + (cx / cz) * cam.f, sy = cam.cy - ((wy - cam.eye) / cz) * cam.f;
    var r = clamp(worldRad * cam.f / cz, 8, Math.min(W, H) * 0.72);
    if (sx < -r || sx > W + r || sy < -r || sy > H + r) return;
    var g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    g.addColorStop(0, rgba(rgb, alpha));
    g.addColorStop(0.45, rgba(rgb, alpha * 0.38));
    g.addColorStop(1, rgba(rgb, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, TAU);
    ctx.fill();
  }

  function reducedEnv(age, life) {
    if (age < 0 || age >= life) return 0;
    var t = age / life;
    return t < 0.22 ? t / 0.22 : Math.pow(1 - (t - 0.22) / 0.78, 1.35);
  }

  function collectOutlines(groups, ripples, reduced) {
    var i, j, q, l, k;
    for (k = 0; k < KINDS.length; k++) {
      var lists = buckets[KINDS[k]];
      for (q = 0; q < NB; q++) lists[q].length = 0;
    }
    for (i = 0; i < groups.length; i++) {
      var g = groups[i];
      for (j = 0; j < ripples.length; j++) {
        var r = ripples[j], st = STYLES[r.kind];
        if (!st) continue;
        var d = Math.hypot(g.cx - r.x, g.cz - r.z) - g.reach;
        if (d < 0) d = 0;
        var alpha = 0;
        if (reduced) {
          var env = reducedEnv(r.age, st.redOut);
          if (env > 0 && d < st.reach) alpha = st.outAlpha * 1.18 * env * (1 - 0.5 * d / st.reach) * g.mul;
          if (r.kind === 'bump' && ((r.objIndex >= 0 && g.objIndex === r.objIndex) || d < 0.8)) {
            alpha += st.outAlpha * 0.95 * env;
          }
        } else {
          var maxR = st.speed * st.life, since = r.age - d / st.speed;
          if (d <= maxR && since >= 0 && since < 0.5) {
            var atk = since < 0.03 ? since / 0.03 : 1;
            var dec = Math.pow(1 - since / 0.5, 2.5);
            var fall = clamp(1.2 - 0.65 * d / maxR, 0.3, 1);
            alpha = st.outAlpha * atk * dec * fall * g.mul;
          }
          if (r.kind === 'bump' && r.objIndex >= 0 && g.objIndex === r.objIndex && r.age < 0.6) {
            alpha += st.outAlpha * 1.65 * Math.pow(1 - r.age / 0.6, 1.4);
          }
        }
        if (alpha < 0.011) continue;
        q = clamp(Math.floor(alpha / BSTEP), 0, NB - 1);
        var bucket = buckets[r.kind][q], lines = g.lines;
        for (l = 0; l < lines.length; l++) bucket.push(lines[l]);
      }
    }
  }

  function drawOutlines(ctx, cam, pxScale) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (var k = 0; k < KINDS.length; k++) {
      var kind = KINDS[k], st = STYLES[kind], lists = buckets[kind];
      for (var b = 0; b < NB; b++) {
        var arr = lists[b];
        if (!arr.length) continue;
        ctx.beginPath();
        for (var s = 0; s < arr.length; s++) {
          var l = arr[s];
          traceSeg(ctx, l.x0, l.y0, l.z0, l.x1, l.y1, l.z1, cam);
        }
        ctx.lineWidth = st.lineW * pxScale * 3.0;
        ctx.strokeStyle = glowColor[kind][b];
        ctx.stroke();
        ctx.lineWidth = st.lineW * pxScale;
        ctx.strokeStyle = coreColor[kind][b];
        ctx.stroke();
      }
    }
  }

  function drawRippleRings(ctx, ripples, reduced, cam, pxScale, pass) {
    for (var i = 0; i < ripples.length; i++) {
      var r = ripples[i], isBell = r.kind === 'bell', isBump = r.kind === 'bump';
      if ((pass === 0 && (isBell || isBump)) || (pass === 1 && !isBell) || (pass === 2 && !isBump)) continue;
      var st = STYLES[r.kind];
      if (!st) continue;
      var k = r.age / st.life;
      if (k < 0 || k >= 1) continue;
      var R = reduced ? st.fixedR : r.age * st.speed;
      var alpha = st.alpha * (reduced ? Math.sin(Math.PI * k) : Math.pow(1 - k, 1.35));
      strokeRing(ctx, r.x, r.z, R, cam, st, alpha, pxScale, 1, isBell || isBump);
      if (!reduced && isBump) {
        if (R > 1.0) strokeRing(ctx, r.x, r.z, R - 0.95, cam, st, alpha * 0.68, pxScale, 0.8, false);
        if (R > 2.2) strokeRing(ctx, r.x, r.z, R - 2.1, cam, st, alpha * 0.38, pxScale, 0.65, false);
      }
    }
  }

  function drawBumpGlow(ctx, r, cam, alpha, W, H) {
    var dx = r.x - cam.x, dz = r.z - cam.z;
    var cz = dx * cam.sin - dz * cam.cos;
    if (cz < 0.25 || alpha < 0.004) return;
    var cx = dx * cam.cos + dz * cam.sin;
    var sx = clamp(cam.cx + (cx / cz) * cam.f, W * 0.12, W * 0.88);
    var sy = clamp(cam.cy - ((1.1 - cam.eye) / cz) * cam.f, H * 0.30, H * 0.86);
    var rad = clamp(Math.min(W, H) * 0.30, 90, 320);
    var g = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
    g.addColorStop(0, rgba('255,59,78', alpha));
    g.addColorStop(0.4, rgba('255,40,64', alpha * 0.36));
    g.addColorStop(1, rgba('255,30,50', 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, TAU);
    ctx.fill();
  }

  function drawFlashes(ctx, ripples, reduced, cam, W, H) {
    for (var i = 0; i < ripples.length; i++) {
      var r = ripples[i], st = STYLES[r.kind];
      if (!st) continue;
      if (r.kind === 'bump') {
        var fade = reduced ? reducedEnv(r.age, st.life) : Math.exp(-r.age * 5.6) * Math.max(0, 1 - r.age / st.life);
        drawBumpGlow(ctx, r, cam, 0.40 * fade, W, H);
        drawRadial(ctx, r.x, 0.85, r.z, 2.6, cam, st.rgb, 0.40 * fade, W, H);
        drawRadial(ctx, r.x, 0.08, r.z, 3.6, cam, st.rgb, 0.24 * fade, W, H);
      } else if (r.age < 0.24 && r.kind !== 'step' && r.kind !== 'vending') {
        var a = reduced ? Math.sin(Math.PI * r.age / 0.24) * 0.5 : (1 - r.age / 0.24);
        var rad = reduced ? 1.8 : 1.5 + r.age * 5;
        drawRadial(ctx, r.x, 0.05, r.z, rad, cam, st.rgb, (r.kind === 'bell' ? 0.28 : 0.16) * a, W, H);
      }
    }
  }

  function drawFrame(ctx, scene) {
    var W = scene.W, H = scene.H, reduced = !!scene.reduced;
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    var h = scene.heading || 0;
    var cam = {
      x: scene.x, z: scene.z, eye: 1.6, sin: Math.sin(h), cos: Math.cos(h),
      f: W * 0.5, cx: W * 0.5, cy: H * 0.5, W: W, H: H, margin: Math.min(W, H) * 0.25
    };
    var pxScale = clamp(W / 1440, 0.85, 1.3);
    var ripples = scene.ripples || [];

    drawFlashes(ctx, ripples, reduced, cam, W, H);
    drawRippleRings(ctx, ripples, reduced, cam, pxScale, 0);
    drawRippleRings(ctx, ripples, reduced, cam, pxScale, 1);
    drawRippleRings(ctx, ripples, reduced, cam, pxScale, 2);
    if (scene.geom) {
      collectOutlines(scene.geom.groups, ripples, reduced);
      drawOutlines(ctx, cam, pxScale);
    }
    root.LOSEarHud.drawEars(ctx, W, H, scene.ears);
    ctx.restore();
  }

  root.LOSEarDraw = { drawFrame: drawFrame };
})(typeof window !== 'undefined' ? window : globalThis);

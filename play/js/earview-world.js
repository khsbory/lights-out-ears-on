/* Sound view street geometry (simple world-space lines) and per-sound ripple styles. Built once per layout. */
(function (root) {
  'use strict';

  var STYLES = {
    bell:    { speed: 16.2, life: 0.70, width: 3.0, alpha: 0.96, rgb: '255,196,77',  coreRgb: '255,241,194', outAlpha: 0.48, lineW: 1.45, fixedR: 4.6,  reach: 7.5, redOut: 0.85, maxCount: 2 },
    traffic: { speed: 16.0, life: 0.78, width: 2.0, alpha: 0.86, rgb: '53,242,155', coreRgb: '196,255,228', outAlpha: 0.38, lineW: 1.25, fixedR: 3.4,  reach: 5.8, redOut: 0.72, maxCount: 2 },
    drip:    { speed: 14.2, life: 0.75, width: 2.0, alpha: 0.86, rgb: '69,170,255', coreRgb: '204,236,255', outAlpha: 0.40, lineW: 1.25, fixedR: 3.0,  reach: 5.4, redOut: 0.70, maxCount: 2 },
    vending: { speed: 12.2, life: 1.30, width: 1.5, alpha: 0.28, rgb: '181,109,255', coreRgb: '232,206,255', outAlpha: 0.21, lineW: 1.1, fixedR: 5.2, reach: 6.8, redOut: 0.95, maxCount: 1 },
    step:    { speed: 14.0, life: 0.45, width: 1.6, alpha: 0.74, rgb: '212,236,255', coreRgb: '255,255,255', outAlpha: 0.22, lineW: 1.1, fixedR: 1.45, reach: 2.8, redOut: 0.45, maxCount: 3 },
    bump:    { speed: 17.2, life: 0.85, width: 3.2, alpha: 0.98, rgb: '255,59,78',  coreRgb: '255,214,218', outAlpha: 0.58, lineW: 1.8, fixedR: 2.5,  reach: 4.8, redOut: 0.65, maxCount: 1 }
  };

  function ln(x0, y0, z0, x1, y1, z1) { return { x0: x0, y0: y0, z0: z0, x1: x1, y1: y1, z1: z1 }; }

  function addGroup(groups, kind, cx, cz, lines, mul, objIndex, wallName) {
    if (!lines.length) return;
    var rad = 0, i, l, d;
    for (i = 0; i < lines.length; i++) {
      l = lines[i];
      d = Math.hypot(l.x0 - cx, l.z0 - cz); if (d > rad) rad = d;
      d = Math.hypot(l.x1 - cx, l.z1 - cz); if (d > rad) rad = d;
    }
    groups.push({
      kind: kind, cx: cx, cz: cz, rad: rad, reach: Math.min(0.7, rad * 0.45),
      mul: mul, lines: lines, objIndex: objIndex === undefined ? -1 : objIndex, wallName: wallName || ''
    });
  }

  function boxLines(out, x, z, w, d, h, y0) {
    var x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, y1 = y0 + h, i, c = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
    for (i = 0; i < 4; i++) {
      var a = c[i], b = c[(i + 1) % 4];
      out.push(ln(a[0], y0, a[1], b[0], y0, b[1]), ln(a[0], y1, a[1], b[0], y1, b[1]), ln(a[0], y0, a[1], a[0], y1, a[1]));
    }
  }

  function polyRing(out, n, y, fn, r) {
    var i, a0, a1, p0, p1;
    for (i = 0; i < n; i++) {
      a0 = (i / n) * Math.PI * 2; a1 = ((i + 1) / n) * Math.PI * 2;
      p0 = fn(Math.cos(a0) * r, y, Math.sin(a0) * r);
      p1 = fn(Math.cos(a1) * r, y, Math.sin(a1) * r);
      out.push(ln(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]));
    }
  }

  function wallPoint(wd, s, y, inset) {
    return wd.axis === 'z' ? [wd.fixed + wd.inward * inset, y, s] : [s, y, wd.fixed + wd.inward * inset];
  }

  function wallSeg(out, wd, s0, y0, s1, y1, inset) {
    var a = wallPoint(wd, s0, y0, inset), b = wallPoint(wd, s1, y1, inset);
    out.push(ln(a[0], a[1], a[2], b[0], b[1], b[2]));
  }

  function wallRect(out, wd, s, y0, w, h, inset, cross) {
    wallSeg(out, wd, s - w / 2, y0, s + w / 2, y0, inset);
    wallSeg(out, wd, s - w / 2, y0 + h, s + w / 2, y0 + h, inset);
    wallSeg(out, wd, s - w / 2, y0, s - w / 2, y0 + h, inset);
    wallSeg(out, wd, s + w / 2, y0, s + w / 2, y0 + h, inset);
    if (cross) {
      wallSeg(out, wd, s, y0, s, y0 + h, inset);
      wallSeg(out, wd, s - w / 2, y0 + h * 0.52, s + w / 2, y0 + h * 0.52, inset);
    }
  }

  function buildWalls(groups, layout, minX, maxX, minZ, maxZ) {
    var dest = layout.destination;
    var defs = [
      { name: 'left', axis: 'z', fixed: minX, inward: 1, min: minZ, max: maxZ },
      { name: 'right', axis: 'z', fixed: maxX, inward: -1, min: minZ, max: maxZ },
      { name: 'far', axis: 'x', fixed: minZ, inward: 1, min: minX, max: maxX },
      { name: 'near', axis: 'x', fixed: maxZ, inward: -1, min: minX, max: maxX }
    ];
    for (var w = 0; w < defs.length; w++) {
      var wd = defs[w], len = wd.max - wd.min, step = 1.5, n = Math.ceil(len / step), i, s0, s1, sm, lines, p, mx, mz;
      for (i = 0; i < n; i++) {
        s0 = wd.min + i * step; s1 = Math.min(wd.max, s0 + step); sm = (s0 + s1) * 0.5;
        lines = [];
        wallSeg(lines, wd, s0, 0.02, s1, 0.02, 0.03);
        wallSeg(lines, wd, s0, 5.8, s1, 5.8, 0.03);
        wallSeg(lines, wd, s0, 3.35, s1, 3.35, 0.06);
        wallSeg(lines, wd, s0, 0.04, s0, 3.35, 0.07);
        if (i % 2 === 0) wallSeg(lines, wd, s0, 3.35, s0, 5.8, 0.07);
        p = wallPoint(wd, sm, 0, 0.04); mx = p[0]; mz = p[2];
        addGroup(groups, 'wall', mx, mz, lines, 0.85, -1, wd.name);
      }
      // Ground-floor shopfronts (doors and windows as simple frames, skipping the cafe bay).
      for (i = 0, s0 = wd.min + 1.75; s0 < wd.max - 1.2; i++, s0 += 3.2) {
        if (wd.name === dest.wall && Math.abs(s0 - (wd.axis === 'z' ? dest.z : dest.x)) < 3.35) continue;
        lines = [];
        if (i % 3 === 0) {
          wallRect(lines, wd, s0, 0.04, 1.44, 2.45, 0.09, false);
          wallSeg(lines, wd, s0 - 0.72, 2.02, s0 + 0.72, 2.02, 0.09);
        } else {
          wallRect(lines, wd, s0, 0.78, 1.9, 1.67, 0.09, true);
        }
        p = wallPoint(wd, s0, 0, 0.09);
        addGroup(groups, 'frame', p[0], p[2], lines, 1.05, -1, wd.name);
      }
      // Sparse upper-storey window frames.
      for (s0 = wd.min + 2.3; s0 < wd.max - 1.2; s0 += 4.6) {
        if (wd.name === dest.wall && Math.abs(s0 - (wd.axis === 'z' ? dest.z : dest.x)) < 2.8) continue;
        lines = [];
        wallRect(lines, wd, s0, 4.38, 1.1, 1.28, 0.09, true);
        p = wallPoint(wd, s0, 0, 0.09);
        addGroup(groups, 'frame', p[0], p[2], lines, 0.72, -1, wd.name);
      }
    }

    // Cafe door, shop windows and simple storefront outline on its real wall.
    var cwd = defs[0];
    for (i = 0; i < defs.length; i++) if (defs[i].name === dest.wall) cwd = defs[i];
    var cs = cwd.axis === 'z' ? dest.z : dest.x;
    lines = [];
    wallRect(lines, cwd, cs, 0.03, 1.72, 2.52, 0.10, false);
    wallSeg(lines, cwd, cs, 0.28, cs, 2.48, 0.10);
    wallSeg(lines, cwd, cs - 0.86, 2.15, cs + 0.86, 2.15, 0.10);
    wallSeg(lines, cwd, cs - 0.86, 0.28, cs + 0.86, 0.28, 0.10);
    p = wallPoint(cwd, cs, 0, 0.1);
    addGroup(groups, 'door', p[0], p[2], lines, 1.22, -2, cwd.name);

    for (var side = -1; side <= 1; side += 2) {
      lines = [];
      wallRect(lines, cwd, cs + side * 1.5, 0.82, 1.12, 1.36, 0.11, true);
      p = wallPoint(cwd, cs + side * 1.5, 0, 0.11);
      addGroup(groups, 'frame', p[0], p[2], lines, 1.12, -2, cwd.name);
    }
    lines = [];
    wallSeg(lines, cwd, cs - 2.38, 0.05, cs - 2.38, 3.5, 0.12);
    wallSeg(lines, cwd, cs + 2.38, 0.05, cs + 2.38, 3.5, 0.12);
    wallSeg(lines, cwd, cs - 2.4, 3.5, cs + 2.4, 3.5, 0.12);
    wallSeg(lines, cwd, cs - 2.3, 2.68, cs + 2.3, 2.68, 1.25);
    wallSeg(lines, cwd, cs - 2.3, 2.68, cs - 2.3, 3.15, 0.5);
    wallSeg(lines, cwd, cs + 2.3, 2.68, cs + 2.3, 3.15, 0.5);
    p = wallPoint(cwd, cs, 0, 0.3);
    addGroup(groups, 'frame', p[0], p[2], lines, 0.95, -2, cwd.name);
  }

  function buildProps(groups, layout) {
    var obs = layout.obstacles || [];
    for (var i = 0; i < obs.length; i++) {
      var o = obs[i], lines = [], j, a, fn;
      if (o.type === 'crate') {
        boxLines(lines, o.x, o.z, o.w, o.d, o.h, 0);
      } else if (o.type === 'bicycle') {
        var ax = o.w >= o.d, ux = ax ? 1 : 0, uz = ax ? 0 : 1, lx = ax ? 0 : 1, lz = ax ? 1 : 0;
        var len = ax ? o.w : o.d, wid = ax ? o.d : o.w;
        fn = function (al, y, lat) { return [o.x + ux * al + lx * lat, y, o.z + uz * al + lz * lat]; };
        var r = Math.min(0.32, len * 0.22), wb = Math.min(0.6, len / 2 - r - 0.03), yW = r + 0.02;
        for (var wh = -1; wh <= 1; wh += 2) {
          (function (wc) {
            for (var k = 0; k < 10; k++) {
              var a0 = k * Math.PI / 5, a1 = (k + 1) * Math.PI / 5;
              var p0 = fn(wc + Math.cos(a0) * r, yW + Math.sin(a0) * r, 0), p1 = fn(wc + Math.cos(a1) * r, yW + Math.sin(a1) * r, 0);
              lines.push(ln(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]));
            }
          })(wh * wb);
        }
        var rods = [[-wb, yW, 0, 0.27], [0, 0.27, -wb * 0.45, 0.76], [-wb, yW, -wb * 0.45, 0.76], [-wb * 0.45, 0.76, wb * 0.55, 0.8],
          [0, 0.27, wb * 0.55, 0.8], [wb * 0.55, 0.8, wb, yW], [-wb * 0.45, 0.76, -wb * 0.45, 0.93], [wb * 0.55, 0.8, wb * 0.6, 0.98]];
        for (j = 0; j < rods.length; j++) {
          a = rods[j]; var q0 = fn(a[0], a[1], 0), q1 = fn(a[2], a[3], 0);
          lines.push(ln(q0[0], q0[1], q0[2], q1[0], q1[1], q1[2]));
        }
        var hb = Math.min(0.25, wid / 2 - 0.04), h0 = fn(wb * 0.6, 0.98, -hb), h1 = fn(wb * 0.6, 0.98, hb);
        lines.push(ln(h0[0], h0[1], h0[2], h1[0], h1[1], h1[2]));
      } else {
        var rr = Math.min(o.w, o.d) * 0.45, sides = o.type === 'bin' ? 8 : 6, yy = o.type === 'bin' ? o.h * 0.78 : o.h - 0.03;
        fn = function (px, y, pz) { return [o.x + px, y, o.z + pz]; };
        polyRing(lines, sides, 0.03, fn, rr);
        polyRing(lines, sides, yy, fn, rr);
        for (j = 0; j < 4; j++) {
          var ang = j * Math.PI / 2 + 0.3, cx = Math.cos(ang) * rr * 0.92, cz = Math.sin(ang) * rr * 0.92;
          lines.push(ln(o.x + cx, 0.03, o.z + cz, o.x + cx, yy, o.z + cz));
        }
      }
      addGroup(groups, 'prop', o.x, o.z, lines, 1.05, i, '');
    }

    var ss = layout.soundSources || {}, v = ss.vending;
    if (v) {
      var vx = v.x + (v.x > 0 ? -0.12 : 0.12), inward = v.x > 0 ? -1 : 1, fx = vx + inward * 0.365;
      lines = [];
      boxLines(lines, vx, v.z, 0.72, 0.98, 1.9, 0);
      boxLines(lines, fx, v.z, 0.02, 0.62, 0.78, 0.75);
      lines.push(ln(fx, 1.64, v.z - 0.43, fx, 1.64, v.z + 0.43), ln(fx, 1.78, v.z - 0.43, fx, 1.78, v.z + 0.43));
      addGroup(groups, 'prop', vx, v.z, lines, 1.0, -3, '');
    }
    var t = ss.trafficLight;
    if (t) {
      var ti = t.x > 0 ? -1 : 1;
      lines = [ln(t.x, 0.05, t.z, t.x, 4.8, t.z), ln(t.x, 4.25, t.z, t.x + ti * 2.6, 4.25, t.z), ln(t.x, 3.5, t.z, t.x + ti * 1.35, 4.25, t.z)];
      boxLines(lines, t.x, t.z, 0.34, 0.34, 0.05, 0.02);
      boxLines(lines, t.x + ti * 1.35, t.z, 0.34, 0.24, 1.0, 3.28);
      boxLines(lines, t.x + ti * 2.35, t.z, 0.34, 0.24, 1.0, 3.28);
      addGroup(groups, 'prop', t.x, t.z, lines, 1.0, -4, '');
    }
  }

  function buildGround(groups, layout, minX, maxX, minZ, maxZ) {
    var W = maxX - minX, xs = [-W * 0.28, 0, W * 0.28], x, z0, z1, x0, x1;
    for (var i = 0; i < xs.length; i++) {
      x = xs[i];
      for (z0 = minZ + 0.6; z0 < maxZ - 0.6; z0 += 2.4) {
        z1 = Math.min(maxZ - 0.6, z0 + 2.4);
        addGroup(groups, 'ground', x, (z0 + z1) / 2, [ln(x, 0.012, z0, x, 0.012, z1)], 0.42);
      }
    }
    for (var z = minZ + 2.0; z < maxZ - 1; z += 4.0) {
      for (x0 = minX + 0.5; x0 < maxX - 0.5; x0 += 2.4) {
        x1 = Math.min(maxX - 0.5, x0 + 2.4);
        addGroup(groups, 'ground', (x0 + x1) / 2, z, [ln(x0, 0.012, z, x1, 0.012, z)], 0.42);
      }
    }
  }

  function build(layout) {
    var groups = [], W = layout.width, L = layout.length;
    var minX = layout.bounds ? layout.bounds.minX : -W / 2, maxX = layout.bounds ? layout.bounds.maxX : W / 2;
    var minZ = layout.bounds ? layout.bounds.minZ : -L / 2, maxZ = layout.bounds ? layout.bounds.maxZ : L / 2;
    buildWalls(groups, layout, minX, maxX, minZ, maxZ);
    buildProps(groups, layout);
    buildGround(groups, layout, minX, maxX, minZ, maxZ);
    return { groups: groups, minX: minX, maxX: maxX, minZ: minZ, maxZ: maxZ };
  }

  root.LOSEarWorld = { STYLES: STYLES, build: build };
})(typeof window !== 'undefined' ? window : globalThis);

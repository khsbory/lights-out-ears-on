/* Reveal facades & mounted neon signs: far-side wall and far end wall behind the floor (never covering
   floor/path). Solid ~8.2-8.8 m facades with lit windows, shopfronts, ledges, mounted flat neon signs,
   neon borders, soft halos and colourful floor pools. Near-side walls left to low kerbs. */
(function (root) {
  'use strict';

  var FACADE_COLS = [0x2d374a, 0x322f44, 0x2b3d4c, 0x3a3242, 0x2b3c44, 0x38323e];

  function wbox(col, wd, s, y, depth, lenS, h, thick, color, opts) {
    var x = wd.axis === 'z' ? wd.base + wd.nx * depth : s, z = wd.axis === 'z' ? s : wd.base + wd.nz * depth;
    col.box(x, y, z, wd.axis === 'z' ? thick : lenS, h, wd.axis === 'z' ? lenS : thick, color, opts);
  }

  function buildOne(layout, ctx, isLand, poolMat) {
    var G = root.LOSGeo, W = layout.width, L = layout.length, hw = W / 2, hl = L / 2, dest = layout.destination;
    var tilt = G.revealTilt(layout, isLand), kx = tilt.kx, kz = tilt.kz;
    var wallDefs = [
      { name: 'left', axis: 'z', base: -hw, nx: 1, nz: 0, min: -hl, max: hl },
      { name: 'right', axis: 'z', base: hw, nx: -1, nz: 0, min: -hl, max: hl },
      { name: 'far', axis: 'x', base: -hl, nx: 0, nz: 1, min: -hw, max: hw }
    ];
    // Walls whose inner faces point toward camera: far-side wall and far end wall only.
    var fWalls = wallDefs.filter(function (wd) { return wd.nx * tilt.cx + wd.nz * tilt.cz > 0.05; });
    var wallNames = {};
    fWalls.forEach(function (wd) { wallNames[wd.name] = true; });
    var cafeWall = dest.wall, cafeS = cafeWall === 'far' ? dest.x : dest.z;

    function projClear(x0, x1, y0, y1, z0, z1) {
      var minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (var i = 0; i < 2; i++) for (var m = 0; m < 2; m++) for (var j = 0; j < 2; j++) {
        var x = i ? x1 : x0, y = m ? y1 : y0, z = j ? z1 : z0;
        var gx = x - y * kx, gz = z - y * kz;
        if (gx < minX) minX = gx; if (gx > maxX) maxX = gx;
        if (gz < minZ) minZ = gz; if (gz > maxZ) maxZ = gz;
      }
      return maxX < -hw + 0.22 || minX > hw - 0.22 || maxZ < -hl + 0.22 || minZ > hl - 0.22;
    }

    function wallSpanFor(b) {
      for (var i = 0; i < fWalls.length; i++) {
        var wd = fWalls[i], d0, d1, s0, s1;
        if (wd.axis === 'z') { d0 = (b.x0 - wd.base) * wd.nx; d1 = (b.x1 - wd.base) * wd.nx; s0 = b.z0; s1 = b.z1; }
        else { d0 = (b.z0 - wd.base) * wd.nz; d1 = (b.z1 - wd.base) * wd.nz; s0 = b.x0; s1 = b.x1; }
        var dMin = Math.min(d0, d1), dMax = Math.max(d0, d1), sMid = (s0 + s1) * 0.5;
        if (sMid >= wd.min - 0.2 && sMid <= wd.max + 0.2 && dMin >= -0.7 && dMax <= 0.28) return { wd: wd, sMid: sMid };
      }
      return null;
    }

    function keepDetail(b) {
      if (b.y0 < -0.02 || b.y1 > 8.95) return false;
      var hit = wallSpanFor(b);
      if (!hit) return false;
      var cy = (b.y0 + b.y1) * 0.5;
      if (hit.wd.name === cafeWall) {
        if (Math.abs(hit.sMid - cafeS) < 3.2 && b.y1 < 4.15) return false; // cafe storefront drawn separately
        if (Math.abs(hit.sMid - cafeS) < 2.4 && cy > 3.65 && cy < 6.2) return false; // clean wall behind CAFE sign
      }
      return projClear(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1);
    }

    // Continuous solid facade slabs per building segment (height ~8.2-8.8 m) with washes, cap trim, pilasters.
    var wCol = new G.Collector(), trimOpt = ctx.washFn ? { fn: ctx.washFn } : undefined;
    fWalls.forEach(function (wd, wi) {
      var segs = [];
      (layout.buildings || []).forEach(function (bb) {
        var ok = wd.axis === 'z' ? (wd.name === 'left' ? bb.x < 0 : bb.x > 0) && Math.abs(bb.z) < L / 2 - 1 : bb.z < -L / 2 - 1;
        if (!ok) return;
        var s0 = bb.z !== undefined && wd.axis === 'z' ? bb.z - bb.d / 2 : bb.x - bb.w / 2;
        var s1 = wd.axis === 'z' ? bb.z + bb.d / 2 : bb.x + bb.w / 2;
        segs.push({ s0: Math.max(wd.min, s0), s1: Math.min(wd.max, s1), h: bb.h });
      });
      segs.sort(function (a, c) { return a.s0 - c.s0; });
      if (!segs.length) segs.push({ s0: wd.min, s1: wd.max, h: 12 });
      for (var g = 0; g < segs.length; g++) {
        var s0 = segs[g].s0, s1 = segs[g].s1;
        if (g + 1 < segs.length) s1 = Math.min(wd.max, Math.max(s1, segs[g + 1].s0));
        var lenS = s1 - s0;
        if (lenS < 0.6) continue;
        var midS = (s0 + s1) * 0.5, hSeg = Math.min(segs[g].h, 8.2 + (g % 3) * 0.3), col = FACADE_COLS[(g + wi * 2) % FACADE_COLS.length];
        wbox(wCol, wd, midS, hSeg / 2, -0.33, lenS, hSeg, 0.6, col, trimOpt);
        wbox(wCol, wd, midS, hSeg + 0.06, 0.02, lenS, 0.14, 0.14, 0x4a556e, trimOpt);
        wbox(wCol, wd, s0 + 0.14, hSeg / 2, 0.03, 0.26, hSeg, 0.1, 0x3b455c, trimOpt);
      }
    });

    // Flat neon signs mounted on those facades.
    var sCol = new G.Collector(), bCol = new G.Collector(), tCol = new G.Collector(), hCol = new G.Collector(), pCol = new G.Collector();
    var signItems = ctx.signItems || [];
    for (var i = 0; i < signItems.length; i++) {
      var it = signItems[i];
      if (!it || it.blade || it.roof || it.cafe || !it.wd || !it.cell || !wallNames[it.wd.name]) continue;
      var nx = it.nx || 0, nz = it.nz || 0;
      if (nx * tilt.cx + nz * tilt.cz <= 0.05 || it.y + it.h / 2 > 8.6) continue;
      var ex = Math.abs(Math.cos(it.ry)) * it.w * 0.5 + 0.12, ez = Math.abs(Math.sin(it.ry)) * it.w * 0.5 + 0.12;
      var y0 = it.y - it.h / 2 - 0.12, y1 = it.y + it.h / 2 + 0.12;
      if (!projClear(it.x - ex, it.x + ex, y0, y1, it.z - ez, it.z + ez)) continue;
      var sPos = it.wd.axis === 'z' ? it.z : it.x;
      if (it.wd.name === cafeWall && Math.abs(sPos - cafeS) < 3.0 && it.y - it.h / 2 < 6.3) continue;

      sCol.quad(it.x, it.y, it.z, it.w, it.h, 0xffffff, { ry: it.ry, uvRect: [it.cell.u0, it.cell.v0, it.cell.u1, it.cell.v1] });
      var bk = bCol.sub(it.x, it.y, it.z, it.ry);
      bk.box(0, 0, -0.11, it.w + 0.14, it.h + 0.14, 0.06, 0x1b2232);
      for (var st2 = -1; st2 <= 1; st2 += 2) {
        var sy = it.y + st2 * it.h * 0.25;
        bCol.rod(it.x - nx * 0.82, sy, it.z - nz * 0.82, it.x - nx * 0.04, sy, it.z - nz * 0.04, 0.028, 0x2a3244);
      }
      var cc = G.toLinear(it.cell.color), tubeCol = [cc.r * 1.25, cc.g * 1.25, cc.b * 1.25];
      var fs = tCol.sub(it.x, it.y, it.z, it.ry), lz = -0.03, td = 0.03;
      fs.box(0, it.h / 2 + 0.03, lz, it.w + 0.08, 0.035, td, tubeCol);
      fs.box(0, -it.h / 2 - 0.03, lz, it.w + 0.08, 0.035, td, tubeCol);
      fs.box(-it.w / 2 - 0.03, 0, lz, 0.035, it.h + 0.08, td, tubeCol);
      fs.box(it.w / 2 + 0.03, 0, lz, 0.035, it.h + 0.08, td, tubeCol);
      hCol.quad(it.x - nx * 0.055, it.y, it.z - nz * 0.055, it.w * 1.5, it.h * 1.7, [cc.r * 0.22, cc.g * 0.22, cc.b * 0.22], { ry: it.ry });
      if (it.wd.axis === 'z') pCol.quad(it.wd.base + nx * 1.3, 0.028, it.z, 2.4, Math.max(2.5, it.w * 1.3), [cc.r * 0.14, cc.g * 0.14, cc.b * 0.14], { rx: -Math.PI / 2 });
      else pCol.quad(it.x, 0.028, it.wd.base + nz * 1.3, Math.max(2.5, it.w * 1.3), 2.4, [cc.r * 0.14, cc.g * 0.14, cc.b * 0.14], { rx: -Math.PI / 2 });
    }

    var g = new THREE.Group();
    g.add(wCol.build(ctx.matteMat));
    g.add(ctx.cols.matte.buildFiltered(ctx.matteMat, keepDetail));
    g.add(ctx.cols.metal.buildFiltered(ctx.metalMat, keepDetail));
    g.add(ctx.cols.emissive.buildFiltered(ctx.emisMat, keepDetail));
    if (sCol.pos.length) {
      g.add(sCol.build(ctx.signMat));
      g.add(bCol.build(ctx.metalMat));
      g.add(tCol.build(ctx.emisMat));
      var hm = hCol.build(ctx.haloMat); hm.renderOrder = 3; g.add(hm);
      var pm = pCol.build(poolMat); pm.renderOrder = 2; g.add(pm);
    }
    return g;
  }

  function build(layout, ctx) {
    var poolMat = new THREE.MeshBasicMaterial({
      map: ctx.glowTex, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    var land = buildOne(layout, ctx, true, poolMat), port = buildOne(layout, ctx, false, poolMat);
    var isLand = (window.innerWidth || 1280) >= (window.innerHeight || 720);
    land.visible = isLand; port.visible = !isLand;
    return { land: land, port: port };
  }

  root.LOSRevealFacades = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);

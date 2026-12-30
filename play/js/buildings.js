/* Building facades with 3D depth: windows, ledges, pipes, AC units, awnings, shutters, balconies, roofs. */
(function (root) {
  'use strict';

  function build(layout, cols, washFn, rng) {
    var W = layout.width, L = layout.length, matte = cols.matte, metal = cols.metal, emis = cols.emissive;
    var V3 = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    var wallDefs = [
      { name: 'left', axis: 'z', base: -W / 2, nx: 1, nz: 0, min: -L / 2, max: L / 2, ry: Math.PI / 2 },
      { name: 'right', axis: 'z', base: W / 2, nx: -1, nz: 0, min: -L / 2, max: L / 2, ry: -Math.PI / 2 },
      { name: 'far', axis: 'x', base: -L / 2, nx: 0, nz: 1, min: -W / 2, max: W / 2, ry: 0 },
      { name: 'near', axis: 'x', base: L / 2, nx: 0, nz: -1, min: -W / 2, max: W / 2, ry: Math.PI }
    ];
    var facadeCols = [0x2d374a, 0x322f44, 0x2b3d4c, 0x3a3242, 0x2b3c44, 0x38323e];
    var winLit = [[1.2, 0.68, 0.26], [0.78, 0.44, 0.16], [0.42, 0.24, 0.09], [0.92, 0.53, 0.2], [0.26, 0.38, 0.5]];
    var awnCols = [0x5c1b29, 0x174236, 0x192d52, 0x614719, 0x432053];
    var trim = { fn: washFn };

    function pt(wd, s, y, depth) {
      return wd.axis === 'z' ? [wd.base + wd.nx * depth, y, s] : [s, y, wd.base + wd.nz * depth];
    }
    function wbox(col, wd, s, y, depth, lenS, h, thick, color, opts) {
      var p = pt(wd, s, y, depth);
      col.box(p[0], p[1], p[2], wd.axis === 'z' ? thick : lenS, h, wd.axis === 'z' ? lenS : thick, color, opts);
    }
    function rodW(col, wd, s1, y1, d1, s2, y2, d2, r, color) {
      var a = pt(wd, s1, y1, d1), b = pt(wd, s2, y2, d2);
      col.rod(a[0], a[1], a[2], b[0], b[1], b[2], r, color);
    }
    function beam(col, p0, p1, acrossW, thick, tangent, color, opts) {
      var a = V3(p0[0], p0[1], p0[2]), b = V3(p1[0], p1[1], p1[2]);
      var zA = a.clone().sub(b), len = zA.length(); zA.normalize();
      var xA = V3(tangent[0], tangent[1], tangent[2]);
      var yA = new THREE.Vector3().crossVectors(zA, xA).normalize();
      var xB = new THREE.Vector3().crossVectors(yA, zA).normalize();
      var m = new THREE.Matrix4().makeBasis(xB, yA, zA);
      m.scale(new THREE.Vector3(acrossW, thick, len));
      m.setPosition((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      col.pushGeo(LOSGeo.boxTemplate(), m, color, opts || trim);
    }
    function awning(wd, s, yTop, widthS, proj, drop, colHex) {
      var tangent = wd.axis === 'z' ? [0, 0, 1] : [1, 0, 0], strips = 6;
      for (var i = 0; i < strips; i++) {
        var s0 = s - widthS / 2 + widthS * i / strips, s1 = s - widthS / 2 + widthS * (i + 1) / strips;
        var shade = i % 2 ? colHex : 0xd8cfc0; // alternating coloured and cream stripes
        var c = i % 2 ? colHex : new THREE.Color(colHex).lerp(new THREE.Color(0xd8cfc0), 0.55).getHex();
        beam(matte, pt(wd, (s0 + s1) / 2, yTop, -0.02), pt(wd, (s0 + s1) / 2, yTop - drop, proj), (s1 - s0) + 0.01, 0.045, tangent, c, trim);
        wbox(matte, wd, (s0 + s1) / 2, yTop - drop - 0.1, proj, s1 - s0 + 0.01, 0.2, 0.04, c, trim);
      }
      wbox(metal, wd, s, yTop - drop, proj, widthS, 0.04, 0.04, 0x2b3240);
      wbox(emis, wd, s, yTop - 0.16, 0.18, widthS * 0.8, 0.035, 0.04, [0.75, 0.45, 0.16]);
    }

    var signSpots = [], bladeSpots = [], roofSpots = [];
    var dest = layout.destination;
    var destS = dest.wall === 'left' || dest.wall === 'right' ? dest.z : dest.x;

    for (var w = 0; w < wallDefs.length; w++) {
      var wd = wallDefs[w], segs = [];
      for (var b = 0; b < layout.buildings.length; b++) {
        var bb = layout.buildings[b], ok = false, s0 = 0, s1 = 0;
        if (wd.axis === 'z') {
          ok = (wd.name === 'left' ? bb.x < 0 : bb.x > 0) && Math.abs(bb.z) < L / 2 - 1;
          s0 = bb.z - bb.d / 2; s1 = bb.z + bb.d / 2;
        } else {
          ok = wd.name === 'far' ? bb.z < -L / 2 - 1 : bb.z > L / 2 + 1;
          s0 = bb.x - bb.w / 2; s1 = bb.x + bb.w / 2;
        }
        if (ok) segs.push({ s0: Math.max(wd.min, s0), s1: Math.min(wd.max, s1), h: bb.h });
      }
      segs.sort(function (a, c) { return a.s0 - c.s0; });
      if (!segs.length) segs.push({ s0: wd.min, s1: wd.max, h: 20 });

      for (var g = 0; g < segs.length; g++) {
        var seg = segs[g], s0 = seg.s0, s1 = seg.s1, h = seg.h;
        if (g + 1 < segs.length) s1 = Math.min(wd.max, Math.max(s1, segs[g + 1].s0));
        var lenS = s1 - s0, midS = (s0 + s1) / 2;
        if (lenS < 0.6) continue;
        var baseCol = facadeCols[(g + w * 2) % facadeCols.length];
        wbox(matte, wd, midS, h / 2, -0.3, lenS, h, 0.6, baseCol, trim);

        // Vertical pilasters and floor ledges give real relief along the wall.
        wbox(matte, wd, s0 + 0.14, h / 2, 0.05, 0.28, h, 0.12, 0x3b4358, trim);
        wbox(matte, wd, s1 - 0.14, h / 2, 0.05, 0.28, h, 0.12, 0x3b4358, trim);
        for (var ly = 3.45; ly < h - 0.3; ly += 3.0) {
          wbox(matte, wd, midS, ly, 0.09, lenS, 0.14, 0.22, 0x4a5368, trim);
        }
        // Cornice and roof parapet.
        wbox(matte, wd, midS, h - 0.08, 0.14, lenS, 0.22, 0.34, 0x46506a, trim);
        wbox(matte, wd, midS, h + 0.35, -0.1, lenS, 0.7, 0.3, 0x252c3d, trim);

        // Upper-storey windows with frames, mullions, sills and AC units.
        var nb = Math.max(1, Math.floor((lenS - 0.8) / 1.85));
        for (var fl = 0, wy = 4.85; wy + 0.85 < h - 0.5; fl++, wy += 3.0) {
          for (var i = 0; i < nb; i++) {
            var ws = s0 + lenS * (i + 0.5) / nb, ww = 1.05, wh = 1.4;
            wbox(matte, wd, ws, wy, 0.03, ww + 0.2, wh + 0.2, 0.08, 0x1a202e, trim);
            if (rng() < 0.22) {
              var lc = winLit[Math.floor(rng() * winLit.length)];
              wbox(emis, wd, ws, wy, 0.065, ww, wh, 0.02, lc);
            } else {
              wbox(matte, wd, ws, wy, 0.065, ww, wh, 0.02, 0x0a111e, trim);
            }
            wbox(matte, wd, ws, wy, 0.095, 0.045, wh, 0.03, 0x1c2332, trim);
            wbox(matte, wd, ws, wy + 0.08, 0.095, ww, 0.045, 0.03, 0x1c2332, trim);
            wbox(matte, wd, ws, wy - wh / 2 - 0.07, 0.11, ww + 0.3, 0.09, 0.26, 0x4c556c, trim);
            if (rng() < 0.26 && fl >= 0) {
              var acy = wy - 1.05, acs = ws + 0.2, acp = pt(wd, acs, acy, 0.22);
              wbox(metal, wd, acs, acy, 0.22, 0.84, 0.52, 0.34, 0x8a94a4);
              var fanP = pt(wd, acs - 0.1, acy, 0.395);
              metal.cyl(fanP[0], fanP[1], fanP[2], 0.18, 0.025, 0x1a1f29, { segs: 12, rz: wd.axis === 'z' ? Math.PI / 2 : 0, rx: wd.axis === 'z' ? 0 : Math.PI / 2 });
              wbox(metal, wd, acs, acy - 0.29, 0.18, 0.9, 0.04, 0.36, 0x3a4252);
            }
          }
        }

        // Ground-floor shopfronts (skipping the cafe bay, which gets its own storefront).
        var nbG = Math.max(1, Math.round(lenS / 2.7));
        for (var j = 0; j < nbG; j++) {
          var ss = s0 + lenS * (j + 0.5) / nbG, sw = lenS / nbG - 0.35;
          var nearCafe = wd.name === dest.wall && Math.abs(ss - destS) < 3.5;
          if (nearCafe) continue;
          var kind = rng();
          if (kind < 0.42) {
            wbox(matte, wd, ss, 1.4, 0.03, sw, 2.8, 0.08, 0x131924, trim);
            for (var sl = 0; sl < 10; sl++) wbox(metal, wd, ss, 0.2 + sl * 0.26, 0.075, sw - 0.1, 0.23, 0.03, sl % 2 ? 0x2a3344 : 0x222b3a);
            wbox(matte, wd, ss, 3.0, 0.08, sw + 0.1, 0.42, 0.14, awnCols[(j + w) % awnCols.length], trim);
          } else {
            wbox(matte, wd, ss, 1.4, 0.04, sw, 2.8, 0.1, 0x121824, trim);
            wbox(emis, wd, ss - sw * 0.15, 1.45, 0.095, sw * 0.55, 2.1, 0.02, rng() < 0.5 ? [0.15, 0.1, 0.05] : [0.06, 0.1, 0.15]);
            wbox(matte, wd, ss + sw * 0.28, 1.25, 0.1, sw * 0.3, 2.3, 0.04, 0x1b2334, trim);
            wbox(metal, wd, ss + sw * 0.35, 1.1, 0.13, 0.04, 0.35, 0.04, 0x7a8698);
            wbox(matte, wd, ss - sw * 0.15, 0.85, 0.11, sw * 0.5, 0.05, 0.03, 0x0c101a, trim);
          }
          if (rng() < 0.48) awning(wd, ss, 3.25, sw + 0.15, 1.15, 0.45, awnCols[Math.floor(rng() * awnCols.length)]);
          else if (rng() < 0.5) wbox(emis, wd, ss, 2.95, 0.12, sw * 0.6, 0.05, 0.05, [0.8, 0.48, 0.18]);

          // Sign anchor spots on this bay.
          if (sw > 1.2) signSpots.push({ wd: wd, s: ss, y: 3.85 + (j % 2) * 0.35, maxW: Math.min(3.2, sw + 0.3), kind: 'h' });
          if (rng() < 0.65) signSpots.push({ wd: wd, s: ss + sw * 0.3, y: 5.8 + rng() * 3.4, maxW: 2.8, kind: rng() < 0.45 ? 'v' : 'h' });
        }

        // Drain pipes with brackets and junction boxes.
        var pipeS = s0 + 0.42, pp = pt(wd, pipeS, h / 2, 0.13);
        metal.cyl(pp[0], pp[1], pp[2], 0.055, h - 0.2, 0x485264, { segs: 8 });
        for (var cy = 1.0; cy < h; cy += 3.2) metal.cyl(pp[0], cy, pp[2], 0.075, 0.08, 0x323a49, { segs: 8 });
        wbox(metal, wd, pipeS + 0.25, 2.15, 0.09, 0.28, 0.38, 0.14, 0x4b5568);

        // Fire-escape balconies and ladders on some segments.
        if (rng() < 0.55 && lenS > 4) {
          var bs = s0 + lenS * (rng() < 0.5 ? 0.3 : 0.7);
          for (var by = 6.45; by < h - 2.0 && by < 13; by += 3.0) {
            wbox(metal, wd, bs, by, 0.38, 2.3, 0.07, 0.76, 0x252c38);
            wbox(metal, wd, bs, by + 0.92, 0.74, 2.3, 0.04, 0.04, 0x2f3848);
            for (var k = 0; k <= 8; k++) wbox(metal, wd, bs - 1.1 + k * 0.275, by + 0.46, 0.74, 0.03, 0.9, 0.03, 0x2b3342);
            for (var rr = 0; rr < 7; rr++) rodW(metal, wd, bs + 0.85, by + 0.2 + rr * 0.42, 0.45, bs + 1.12, by + 0.2 + rr * 0.42, 0.45, 0.018, 0x3a4456);
            rodW(metal, wd, bs + 0.85, by + 0.1, 0.45, bs + 0.85, by + 3.0, 0.45, 0.024, 0x3a4456);
            rodW(metal, wd, bs + 1.12, by + 0.1, 0.45, bs + 1.12, by + 3.0, 0.45, 0.024, 0x3a4456);
          }
        }

        // Rooftop water tank / antenna silhouettes.
        if (rng() < 0.5 && lenS > 4) {
          var rp = pt(wd, midS, h + 1.55, -1.7);
          metal.cyl(rp[0], rp[1], rp[2], 0.9, 1.5, 0x2b3344, { segs: 12 });
          metal.taper(rp[0], h + 2.5, rp[2], 0.05, 0.98, 0.45, 12, 0x222939);
          metal.cyl(rp[0], h + 0.7, rp[2], 0.95, 0.14, 0x1d2330, { segs: 8 });
        }
        if (rng() < 0.45) {
          var ap = pt(wd, midS + 1.2, h + 1.8, -1.2);
          metal.cyl(ap[0], ap[1], ap[2], 0.035, 3.2, 0x4b556b, { segs: 6 });
          metal.box(ap[0], h + 2.9, ap[2], 0.9, 0.03, 0.03, 0x4b556b);
        }
        roofSpots.push({ wd: wd, s: midS, y: Math.min(h + 1.5, 23), maxW: Math.min(lenS - 1, 6.5), h: h });
      }

      // Vertical blade sign anchors (perpendicular to left/right walls) and upper wall spots.
      if (wd.axis === 'z') {
        for (var bs2 = wd.min + 3.2; bs2 < wd.max - 3.0; bs2 += 5.4) {
          if (wd.name === dest.wall && Math.abs(bs2 - destS) < 3.8) continue;
          bladeSpots.push({ wd: wd, s: bs2 + (rng() - 0.5) * 1.2, y: 3.9 + rng() * 4.6 });
        }
      }
    }
    return { signSpots: signSpots, bladeSpots: bladeSpots, roofSpots: roofSpots, wallDefs: wallDefs };
  }

  root.LOSBuildings = { build: build };
})(window);

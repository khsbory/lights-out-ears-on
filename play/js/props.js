/* Recognisable props: slatted crates, bicycles, bollards, bins, traffic light, vending machine, cafe. */
(function (root) {
  'use strict';

  function buildObstacles(layout, cols, washFn, rng) {
    var matte = cols.matte, metal = cols.metal, emis = cols.emissive, fnOpt = { fn: washFn };
    var bikeCols = [0x1fb8a6, 0xd63848, 0xe0aa2a, 0x2e6be6, 0xe86a3c];
    var binCols = [0x275c3b, 0x2b4b63, 0x3a414f];

    for (var i = 0; i < layout.obstacles.length; i++) {
      var o = layout.obstacles[i], w = o.w, d = o.d, h = o.h;

      if (o.type === 'crate') {
        var s = matte.sub(o.x, 0, o.z, 0), woodA = rng() < 0.5 ? 0x7a4f2c : 0x704828, woodB = 0x8c5e36;
        s.box(0, h / 2, 0, w - 0.06, h - 0.04, d - 0.06, 0x53351e, fnOpt);
        for (var cx = -1; cx <= 1; cx += 2) {
          for (var cz = -1; cz <= 1; cz += 2) s.box(cx * (w / 2 - 0.043), h / 2, cz * (d / 2 - 0.043), 0.086, h, 0.086, woodB, fnOpt);
        }
        var rows = 4, pitch = (h - 0.1) / rows, rh = pitch - 0.022;
        for (var r = 0; r < rows; r++) {
          var yy = 0.05 + (r + 0.5) * pitch, cc = r % 2 ? woodA : woodB;
          for (var side = -1; side <= 1; side += 2) {
            s.box(0, yy, side * (d / 2 - 0.012), w - 0.12, rh, 0.028, cc, fnOpt);
            s.box(side * (w / 2 - 0.012), yy, 0, 0.028, rh, d - 0.12, cc, fnOpt);
          }
        }
        var bl = Math.sqrt(Math.pow(w - 0.2, 2) + Math.pow(h - 0.24, 2)), ang = Math.atan2(h - 0.24, w - 0.2);
        for (var f = -1; f <= 1; f += 2) {
          s.box(0, h / 2, f * (d / 2 + 0.004), bl, 0.075, 0.026, 0x8f6038, { rz: f * ang, fn: washFn });
        }
        for (var p = 0; p < 4; p++) s.box(-w / 2 + (p + 0.5) * (w / 4), h - 0.012, 0, w / 4 - 0.018, 0.028, d - 0.05, woodB, fnOpt);

      } else if (o.type === 'bicycle') {
        var alongX = w >= d, len = alongX ? w : d, wid = alongX ? d : w;
        var ry = alongX ? Math.PI / 2 : 0, b = metal.sub(o.x, 0, o.z, ry);
        var r = Math.min(0.32, len * 0.22), wb = Math.min(0.6, len / 2 - r - 0.03), yW = r + 0.02;
        var frameCol = bikeCols[Math.floor(rng() * bikeCols.length)], bm = cols.matte.sub(o.x, 0, o.z, ry);
        var hb = Math.min(0.25, wid / 2 - 0.04);
        for (var wheel = -1; wheel <= 1; wheel += 2) {
          var wz = wheel * wb;
          b.torus(0, yW, wz, r, 0.026, 0x14171d, { ry: Math.PI / 2 });
          b.torus(0, yW, wz, r * 0.85, 0.011, 0xb8c4d4, { ry: Math.PI / 2 });
          b.cyl(0, yW, wz, 0.025, 0.13, 0x6f7b8c, { rz: Math.PI / 2, segs: 8 });
          for (var sp = 0; sp < 6; sp++) {
            var a = sp * Math.PI / 3 + 0.2;
            b.rod(0, yW, wz, 0, yW + Math.sin(a) * r * 0.85, wz + Math.cos(a) * r * 0.85, 0.0045, 0x8d99ab);
          }
        }
        // Diamond frame, fork, seat post and handlebar stem.
        var bb = [0, 0.27, -0.05], st = [0, 0.76, -wb * 0.45], ht = [0, 0.8, wb * 0.55], hb0 = [0, 0.64, wb * 0.66];
        b.rod(0, yW, -wb, bb[0], bb[1], bb[2], 0.018, frameCol);
        b.rod(0, yW, -wb, st[0], st[1], st[2], 0.015, frameCol);
        b.rod(bb[0], bb[1], bb[2], st[0], st[1], st[2], 0.02, frameCol);
        b.rod(bb[0], bb[1], bb[2], hb0[0], hb0[1], hb0[2], 0.022, frameCol);
        b.rod(st[0], st[1], st[2], ht[0], ht[1], ht[2], 0.02, frameCol);
        b.rod(hb0[0], hb0[1], hb0[2], ht[0], ht[1], ht[2], 0.026, 0x2b3240);
        for (var fx = -1; fx <= 1; fx += 2) b.rod(fx * 0.04, hb0[1], hb0[2], fx * 0.04, yW, wb, 0.014, frameCol);
        b.rod(0, st[1], st[2], 0, 0.9, st[2] - 0.02, 0.016, 0xb8c4d4);
        bm.box(0, 0.92, st[2] - 0.03, 0.13, 0.055, 0.25, 0x191c24, fnOpt);
        b.rod(0, ht[1], ht[2], 0, 0.97, ht[2] + 0.04, 0.016, 0xb8c4d4);
        b.rod(-hb, 0.97, ht[2] + 0.04, hb, 0.97, ht[2] + 0.04, 0.014, 0xb8c4d4);
        for (var gx = -1; gx <= 1; gx += 2) {
          b.cyl(gx * hb, 0.97, ht[2] + 0.04, 0.02, 0.1, 0x1c202a, { rz: Math.PI / 2, segs: 8 });
          b.cyl(gx * 0.1, 0.27, -0.05 + gx * 0.05, 0.035, 0.03, 0x222834, { rz: Math.PI / 2, segs: 8 });
        }
        b.rod(0.04, 0.26, -0.06, Math.min(0.17, wid / 2 - 0.03), 0.01, -0.15, 0.011, 0x6f7b8c);
        cols.emissive.sub(o.x, 0, o.z, ry).box(0, 0.55, -wb - 0.03, 0.05, 0.045, 0.02, [2.2, 0.4, 0.12]);

      } else if (o.type === 'bollard') {
        var rr = Math.min(w, d) * 0.42, ms = metal.sub(o.x, 0, o.z, 0);
        ms.box(0, 0.025, 0, w * 1.15, 0.05, d * 1.15, 0x2b3240);
        ms.cyl(0, h / 2, 0, rr, h - 0.04, 0x384152, { segs: 12 });
        ms.sphere(0, h - 0.03, 0, rr, 0x465066, { sy: rr * 0.55 });
        metal.cyl(o.x, h * 0.64, o.z, rr * 1.03, 0.065, 0xcab448, { segs: 12 });
        metal.cyl(o.x, h * 0.8, o.z, rr * 1.03, 0.05, 0xcab448, { segs: 12 });

      } else if (o.type === 'bin') {
        var br = Math.min(w, d) * 0.47, bc = binCols[Math.floor(rng() * binCols.length)], bs = cols.matte.sub(o.x, 0, o.z, 0);
        var bodyH = h * 0.74;
        bs.taper(0, bodyH / 2 + 0.05, 0, br, br * 0.84, bodyH, 14, bc, fnOpt);
        bs.cyl(0, bodyH + 0.05, 0, br * 1.04, 0.055, 0x202833, { segs: 14 });
        bs.taper(0, bodyH + 0.12, 0, br * 0.4, br * 1.08, 0.12, 14, 0x323b49);
        bs.box(0, bodyH + 0.19, 0, br * 0.8, 0.03, 0.06, 0x1e2530);
        for (var band = 0; band < 2; band++) bs.cyl(0, bodyH * (0.3 + band * 0.36), 0, br * (0.89 + band * 0.055), 0.03, 0x1f2833, { segs: 14 });
        for (var hd = -1; hd <= 1; hd += 2) bs.box(hd * (br + 0.02), bodyH * 0.85, 0, 0.05, 0.1, 0.16, 0x1c222c);
        for (var wh = -1; wh <= 1; wh += 2) metal.cyl(o.x + wh * br * 0.6, 0.06, o.z - br * 0.6, 0.06, 0.05, 0x151920, { rz: Math.PI / 2, segs: 8 });
      }
    }
  }

  function buildTrafficLight(layout, cols) {
    var tp = layout.soundSources.trafficLight, metal = cols.metal, emis = cols.emissive;
    var ry = tp.x > 0 ? -Math.PI / 2 : Math.PI / 2, s = metal.sub(tp.x, 0, tp.z, ry);
    s.box(0, 0.12, 0, 0.36, 0.24, 0.36, 0x3a4252);
    s.cyl(0, 2.4, 0, 0.065, 4.8, 0x5b667c, { segs: 12 });
    s.rod(0, 4.25, 0, 0, 4.25, 2.6, 0.048, 0x5b667c);
    s.rod(0, 3.6, 0, 0, 4.25, 1.35, 0.026, 0x4b5568);
    // Signal heads face along the street (lenses on local +/-X faces).
    var e = emis.sub(tp.x, 0, tp.z, ry);
    for (var k = 0; k < 2; k++) {
      var za = k === 0 ? 1.35 : 2.35, lensY = [4.06, 3.78, 3.5];
      s.box(0, 3.78, za, 0.24, 1.0, 0.34, 0x1b2029);
      s.box(0, 4.29, za, 0.26, 0.04, 0.37, 0xd8a922);
      for (var l = 0; l < 3; l++) {
        for (var dir = -1; dir <= 1; dir += 2) {
          s.box(dir * 0.15, lensY[l] + 0.11, za, 0.12, 0.03, 0.25, 0x141820); // visor hood
          s.cyl(dir * 0.125, lensY[l], za, 0.108, 0.02, 0x0c0f15, { rz: Math.PI / 2, segs: 12 });
          if (l === 2) e.cyl(dir * 0.14, lensY[l], za, 0.09, 0.025, [0.08, 1.6, 0.45], { rz: Math.PI / 2, segs: 12 });
          else s.cyl(dir * 0.14, lensY[l], za, 0.088, 0.025, l === 0 ? 0x521619 : 0x543812, { rz: Math.PI / 2, segs: 12 });
        }
      }
    }
    // Pedestrian signal and blue street-name blade on pole.
    s.box(0.14, 2.55, 0, 0.18, 0.38, 0.26, 0x1a202b);
    e.box(0.235, 2.62, 0, 0.025, 0.1, 0.1, [0.12, 1.3, 0.38]);
    s.box(0, 3.05, 0.42, 0.04, 0.22, 0.85, 0x1d4f91);
    s.box(0, 3.05, 0.42, 0.05, 0.02, 0.8, 0xdce8ff);
    return { x: tp.x, y: 3.5, z: tp.z, lightPos: new THREE.Vector3(tp.x + (tp.x > 0 ? -1.6 : 1.6), 3.4, tp.z) };
  }

  function buildVending(layout, cols, rng) {
    var v = layout.soundSources.vending, matte = cols.matte, metal = cols.metal, emis = cols.emissive;
    var inward = v.x > 0 ? -1 : 1, ry = v.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    var mx = v.x + inward * 0.12, mz = v.z, bodyCol = rng() < 0.5 ? 0xc42b35 : 0x2155a8;
    var s = matte.sub(mx, 0, mz, ry), m = metal.sub(mx, 0, mz, ry), e = emis.sub(mx, 0, mz, ry);
    s.box(0, 0.96, 0, 0.98, 1.88, 0.72, bodyCol);
    s.box(0, 0.04, 0, 0.9, 0.08, 0.66, 0x181c26);
    s.box(0, 1.89, 0, 1.0, 0.05, 0.74, 0x222938);
    e.box(0, 1.66, 0.362, 0.86, 0.25, 0.02, [0.65, 0.95, 1.25]); // illuminated brand header
    for (var t = -1; t <= 1; t++) s.box(t * 0.22, 1.66, 0.374, 0.14, 0.07, 0.01, bodyCol); // stylised logo blocks
    // Backlit drink display with rows of colourful cans and shelves.
    e.box(-0.1, 1.12, 0.36, 0.62, 0.76, 0.02, [0.38, 0.58, 0.82]);
    s.box(-0.1, 1.12, 0.375, 0.66, 0.04, 0.04, 0x1b2230);
    s.box(-0.1, 1.5, 0.375, 0.66, 0.04, 0.04, 0x1b2230);
    s.box(-0.1, 0.73, 0.375, 0.66, 0.04, 0.04, 0x1b2230);
    var canCols = [0xe04338, 0x3ac96b, 0x3a86e8, 0xf2b63b, 0xd84ab8];
    for (var row = 0; row < 3; row++) {
      for (var c = 0; c < 5; c++) {
        m.cyl(-0.34 + c * 0.12, 0.82 + row * 0.23, 0.385, 0.034, 0.1, canCols[(row + c) % canCols.length], { segs: 8 });
        s.box(-0.1, 0.765 + row * 0.23, 0.39, 0.6, 0.012, 0.015, 0xdde8ff);
      }
    }
    // Payment panel, glowing buttons, coin slot and pickup flap.
    s.box(0.33, 1.15, 0.366, 0.2, 0.56, 0.03, 0x1c2330);
    e.box(0.33, 1.36, 0.385, 0.12, 0.04, 0.01, [0.1, 1.0, 0.35]);
    for (var b = 0; b < 6; b++) s.box(0.3 + (b % 2) * 0.06, 1.24 - Math.floor(b / 2) * 0.06, 0.386, 0.035, 0.035, 0.01, 0xc8d4e8);
    m.box(0.33, 1.03, 0.386, 0.03, 0.11, 0.01, 0x8d99ad);
    s.box(-0.06, 0.28, 0.366, 0.66, 0.24, 0.03, 0x10141d);
    s.box(-0.06, 0.31, 0.378, 0.56, 0.15, 0.015, 0x222a38);
    return { x: mx, z: mz, lightPos: new THREE.Vector3(mx + inward * 1.0, 1.45, mz), bodyCol: bodyCol };
  }

  function buildCafe(layout, cols, washFn) {
    var W = layout.width, L = layout.length, dest = layout.destination;
    var wx = dest.wall === 'left' ? -W / 2 : dest.wall === 'right' ? W / 2 : dest.x;
    var wz = dest.wall === 'far' ? -L / 2 : dest.z;
    var ry = dest.wall === 'left' ? Math.PI / 2 : dest.wall === 'right' ? -Math.PI / 2 : 0;
    var nx = Math.sin(ry), nz = Math.cos(ry); // inward normal into street
    var s = cols.matte.sub(wx, 0, wz, ry), m = cols.metal.sub(wx, 0, wz, ry), e = cols.emissive.sub(wx, 0, wz, ry);
    var fn = { fn: washFn }, wood = 0x4d3222, woodDark = 0x2f1e15;

    s.box(0, 1.95, 0.03, 4.9, 3.9, 0.08, 0x2c2029, fn);
    for (var px = -1; px <= 1; px += 2) {
      s.box(px * 2.38, 1.95, 0.12, 0.24, 3.9, 0.24, wood, fn);
      s.box(px * 0.86, 1.28, 0.1, 0.12, 2.56, 0.16, woodDark, fn);
    }
    s.box(0, 3.55, 0.16, 4.95, 0.68, 0.18, 0x1b1320, fn); // fascia board for cafe sign
    s.box(0, 3.93, 0.2, 5.05, 0.1, 0.28, wood);

    // Warm glowing glass door aligned exactly with destination along the wall.
    e.box(0, 1.22, 0.08, 1.52, 2.4, 0.04, [1.08, 0.45, 0.11]);
    e.box(0, 2.15, 0.085, 1.5, 0.52, 0.045, [1.18, 0.55, 0.14]);
    s.box(0, 0.14, 0.115, 1.52, 0.28, 0.05, wood); // wooden kick panel
    s.box(0, 2.47, 0.1, 1.86, 0.13, 0.18, woodDark, fn);
    s.box(0, 1.88, 0.115, 1.52, 0.06, 0.05, woodDark);
    s.box(0, 0.88, 0.115, 1.52, 0.06, 0.05, woodDark);
    for (var mn = -1; mn <= 1; mn += 2) s.box(mn * 0.26, 1.2, 0.115, 0.04, 2.2, 0.045, woodDark);
    m.box(0.56, 1.06, 0.15, 0.035, 0.34, 0.035, 0xe8bc62);
    m.box(0.56, 1.2, 0.135, 0.03, 0.03, 0.05, 0xe8bc62);
    m.box(0.56, 0.92, 0.135, 0.03, 0.03, 0.05, 0xe8bc62);
    s.box(0, 0.025, 0.35, 2.0, 0.05, 0.7, 0x3a3f4c, fn); // stone threshold step

    // Two warm shop windows with mullions, silhouettes and planters.
    for (var side = -1; side <= 1; side += 2) {
      var wxl = side * 1.5;
      e.box(wxl, 1.5, 0.08, 1.12, 1.36, 0.04, [0.72, 0.35, 0.09]);
      s.box(wxl, 0.38, 0.09, 1.2, 0.76, 0.1, wood, fn);
      s.box(wxl, 1.5, 0.12, 0.05, 1.38, 0.05, woodDark);
      s.box(wxl, 1.62, 0.12, 1.14, 0.05, 0.05, woodDark);
      s.box(wxl, 0.8, 0.16, 1.24, 0.08, 0.22, wood);
      // Table and lamp silhouette against the warm interior.
      s.box(wxl - 0.15, 1.05, 0.105, 0.42, 0.04, 0.02, 0x2a1810);
      s.sphere(wxl + 0.2, 1.62, 0.105, 0.11, 0x2a1810, fn);
      s.box(wxl, 0.72, 0.26, 1.14, 0.2, 0.26, wood, fn);
      for (var pl = 0; pl < 5; pl++) s.sphere(wxl - 0.44 + pl * 0.22, 0.9, 0.26, 0.12, pl % 2 ? 0x2e7a42 : 0x3f9450, fn);
    }

    // Striped burgundy-and-cream awning with warm string of bulbs underneath.
    var stripes = 12, aw = 4.9 / stripes;
    for (var i = 0; i < stripes; i++) {
      var c = i % 2 ? 0x9a263c : 0xe8d8b8;
      s.box(-2.45 + (i + 0.5) * aw, 2.78, 0.67, aw + 0.005, 0.05, 1.335, c, { rx: 0.335, fn: washFn });
      s.box(-2.45 + (i + 0.5) * aw, 2.46, 1.29, aw + 0.005, 0.2, 0.04, c, fn);
    }
    m.rod(-2.3, 2.34, 1.22, 2.3, 2.34, 1.22, 0.008, 0x1a1a20);
    for (var b = 0; b < 11; b++) e.sphere(-2.25 + b * 0.45, 2.31, 1.22, 0.036, [1.4, 0.75, 0.23]);

    // A-frame menu chalkboard off to the side of the door (outside door path).
    s.box(-2.0, 0.5, 1.05, 0.52, 0.95, 0.04, 0x2a1f19, { rx: -0.2, fn: washFn });
    s.box(-2.0, 0.5, 0.85, 0.52, 0.95, 0.04, 0x2a1f19, { rx: 0.2, fn: washFn });
    s.box(-2.0, 0.56, 1.01, 0.38, 0.03, 0.012, 0xe8dcc0, { rx: -0.2 });
    s.box(-2.0, 0.4, 1.04, 0.3, 0.025, 0.012, 0xe8dcc0, { rx: -0.2 });

    return {
      lightPos: new THREE.Vector3(wx + nx * 1.6, 2.2, wz + nz * 1.6),
      signPos: new THREE.Vector3(wx + nx * 0.28, 3.55, wz + nz * 0.28),
      signRy: ry, nx: nx, nz: nz, wx: wx, wz: wz
    };
  }

  function buildDripPipe(layout, cols) {
    var d = layout.soundSources.drip, W = layout.width;
    if (!d) return;
    var sideX = d.x >= 0 ? W / 2 - 0.05 : -W / 2 + 0.05;
    cols.metal.rod(sideX, d.y + 0.3, d.z, d.x, d.y + 0.3, d.z, 0.06, 0x5a3d2e);
    cols.metal.rod(d.x, d.y + 0.3, d.z, d.x, d.y + 0.08, d.z, 0.05, 0x4d3326);
    cols.metal.cyl(d.x, d.y + 0.06, d.z, 0.065, 0.06, 0x2d2320, { segs: 8 });
  }

  function build(layout, cols, washFn, rng) {
    buildObstacles(layout, cols, washFn, rng);
    var tl = buildTrafficLight(layout, cols);
    var vend = buildVending(layout, cols, rng);
    var cafe = buildCafe(layout, cols, washFn);
    buildDripPipe(layout, cols);
    return { trafficLight: tl, vending: vend, cafe: cafe };
  }

  root.LOSProps = { build: build, buildCafe: buildCafe };
})(window);

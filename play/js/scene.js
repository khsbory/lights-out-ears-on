/* Scene assembly: fog, lights, facades, neon atlas signs, cables/lamps, light cones, halos, ground, rain. */
(function (root) {
  'use strict';

  function rngFor(seed) {
    var a = ((Number(seed) || 1) * 2654435761) >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function build(scene, layout, opts) {
    var rng = rngFor(opts.seed || 1), G = LOSGeo, W = layout.width, L = layout.length;
    var fogCol = new THREE.Color(0x121c33).convertSRGBToLinear(), fogDensity = 0.014;
    scene.fog = new THREE.FogExp2(0x121c33, fogDensity);
    scene.fog.color.copy(fogCol);
    scene.background = fogCol.clone();

    var cols = { matte: new G.Collector(), metal: new G.Collector(), emissive: new G.Collector() };
    var signs = new G.Collector(), halos = new G.Collector(), cones = new G.Collector();
    var fastTex = opts.preset === 'software';
    var wash = new G.WashList(), washFn = G.makeWashFn(wash.items);
    var atlas = LOSTextures.neonAtlas(fastTex), glowTex = LOSTextures.glow(), coneTex = LOSTextures.cone();

    var wallDefs = [
      { name: 'left', axis: 'z', base: -W / 2, nx: 1, nz: 0, ry: Math.PI / 2 },
      { name: 'right', axis: 'z', base: W / 2, nx: -1, nz: 0, ry: -Math.PI / 2 },
      { name: 'far', axis: 'x', base: -L / 2, nx: 0, nz: 1, ry: 0 }
    ];
    function wallPoint(wd, s, depth) { return wd.axis === 'z' ? { x: wd.base + wd.nx * depth, z: s } : { x: s, z: wd.base + wd.nz * depth }; }

    var signItems = [], placed = { left: [], right: [], far: [] };
    function fits(wn, s, y, w, h) {
      var arr = placed[wn];
      for (var i = 0; i < arr.length; i++) {
        var a = arr[i];
        if (Math.abs(a.s - s) < (a.w + w) / 2 + 0.12 && Math.abs(a.y - y) < (a.h + h) / 2 + 0.12) return false;
      }
      arr.push({ s: s, y: y, w: w, h: h });
      return true;
    }
    function addWallSign(wd, s, y, w, cell) {
      var p = wallPoint(wd, s, 0.88), h = w / cell.aspect;
      signItems.push({ x: p.x, y: y, z: p.z, w: w, h: h, ry: wd.ry, nx: wd.nx, nz: wd.nz, cell: cell, wd: wd });
      wash.add(p.x, y, p.z, cell.color, 0.7, 5.5);
    }

    // 8 signs taken directly from layout.signs.
    for (var ls = 0; ls < layout.signs.length; ls++) {
      var sg = layout.signs[ls], wd = sg.x < -W / 2 + 1 ? wallDefs[0] : sg.x > W / 2 - 1 ? wallDefs[1] : wallDefs[2];
      var sw = Math.max(sg.w, sg.d), cell = atlas.cells[(ls * 3) % 16], sc0 = wd.axis === 'z' ? sg.z : sg.x;
      if (fits(wd.name, sc0, sg.y, sw, sw / cell.aspect)) addWallSign(wd, sc0, sg.y, sw, cell);
    }
    // Extra wall-mounted neon signs across three tiers.
    var dest = layout.destination, destS = (dest.wall === 'left' || dest.wall === 'right') ? dest.z : dest.x;
    for (var wi = 0; wi < 3; wi++) {
      var wdef = wallDefs[wi], minS = wdef.axis === 'z' ? -L / 2 + 2.4 : -W / 2 + 2.2, maxS = wdef.axis === 'z' ? L / 2 - 2.4 : W / 2 - 2.2;
      var step = wdef.axis === 'z' ? 3.2 : 2.9, idx = 0;
      for (var sv = minS; sv <= maxS; sv += step, idx++) {
        for (var tier = 0; tier < 3; tier++) {
          if (rng() > 0.66) continue;
          var yy = [4.6, 7.4, 10.2][tier] + (rng() - 0.5) * 0.7 + ((idx + tier) % 2) * 0.8;
          if (wdef.name === dest.wall && Math.abs(sv - destS) < 3.3 && yy < 6.0) continue;
          var ch = atlas.cells[Math.floor(rng() * 16)], ww = 1.7 + rng() * 1.5, ss = sv + (rng() - 0.5) * 0.7;
          if (fits(wdef.name, ss, yy, ww, ww / ch.aspect)) addWallSign(wdef, ss, yy, ww, ch);
        }
      }
    }
    // Vertical projecting blade signs perpendicular to side walls.
    for (var bs = -L / 2 + 3.2; bs < L / 2 - 3.0; bs += 4.2) {
      var bwd = (Math.round((bs + L / 2) / 4.2) % 2 === 0) ? wallDefs[0] : wallDefs[1];
      if (bwd.name === dest.wall && Math.abs(bs - destS) < 3.4) continue;
      var vc = atlas.cells[16 + Math.floor(rng() * 16)], bh = 2.3 + rng() * 0.9, bw = bh * vc.aspect;
      var bp = wallPoint(bwd, bs + (rng() - 0.5) * 0.8, 1.2 + bw / 2);
      signItems.push({ x: bp.x, y: 4.5 + rng() * 4.4, z: bp.z, w: bw, h: bh, ry: 0, nx: 0, nz: 1, cell: vc, blade: true, sideWall: bwd });
      wash.add(bp.x, 6, bp.z, vc.color, 0.3, 5);
    }
    // Rooftop neon billboards against the night sky.
    for (var rs = 0; rs < 6; rs++) {
      var rwd = rs % 3 === 2 ? wallDefs[2] : (rs % 2 ? wallDefs[0] : wallDefs[1]);
      var rc = rwd.axis === 'z' ? (-L / 2 + 4.5 + rs * 4.6) : (rs === 2 ? -W / 2 + 2.8 : W / 2 - 2.8);
      var rcell = atlas.cells[rs % 16], rw = 4.6 + rng() * 1.8, rp = wallPoint(rwd, rc, 1.1);
      signItems.push({ x: rp.x, y: 15.2 + (rs % 3) * 2.4, z: rp.z, w: rw, h: rw / rcell.aspect, ry: rwd.ry, nx: rwd.nx, nz: rwd.nz, cell: rcell, roof: true, wd: rwd });
      wash.add(rp.x, 14, rp.z, rcell.color, 0.35, 9);
    }
    // Cafe destination sign on its fascia board.
    var cafeWx = dest.wall === 'left' ? -W / 2 : dest.wall === 'right' ? W / 2 : dest.x;
    var cafeWz = dest.wall === 'far' ? -L / 2 : dest.z;
    var cafeNx = dest.wall === 'left' ? 1 : dest.wall === 'right' ? -1 : 0, cafeNz = dest.wall === 'far' ? 1 : 0;
    signItems.push({ x: cafeWx + cafeNx * 0.36, y: 3.62, z: cafeWz + cafeNz * 0.36, w: 2.25, h: 1.125,
      ry: Math.atan2(cafeNx, cafeNz), nx: cafeNx, nz: cafeNz, cell: atlas.cells[0], cafe: true });
    wash.add(cafeWx + cafeNx * 1.6, 2.2, cafeWz + cafeNz * 1.6, 0xffa43c, 0.9, 7.5);

    // A few signs on the near wall so foreground puddles reflect neon from behind too.
    var nearWd = { name: 'near', axis: 'x', base: L / 2, nx: 0, nz: -1, ry: Math.PI };
    for (var ns = 0; ns < 4; ns++) {
      var ncell = atlas.cells[(ns * 5 + 1) % 16], nxPos = -W / 2 + 2.2 + ns * ((W - 4.4) / 3), np = wallPoint(nearWd, nxPos, 0.88);
      signItems.push({ x: np.x, y: 5.2 + (ns % 2) * 2.6, z: np.z, w: 2.4, h: 1.2, ry: nearWd.ry, nx: 0, nz: -1, cell: ncell, wd: nearWd });
    }

    // Hanging lamp positions and ambient bounce washes before facade baking.
    var lampZs = [];
    for (var lz = -L / 2 + 3.5; lz < L / 2 - 3.0; lz += 5.2) lampZs.push(lz);
    for (var li = 0; li < lampZs.length; li++) wash.add(li % 2 ? -0.8 : 0.8, 4.7, lampZs[li], li % 3 === 0 ? 0x9fd8ff : 0xffc06a, 0.25, 6);
    var vs = layout.soundSources.vending;
    wash.add(vs.x + (vs.x > 0 ? -1 : 1), 1.4, vs.z, 0x5fd8ff, 0.45, 5);

    LOSBuildings.build(layout, cols, washFn, rng);
    var propsInfo = LOSProps.build(layout, cols, washFn, rng);

    // Render planned signs into merged batches (+ two standalone flicker signs).
    var flatIdx = [];
    for (var fi0 = 0; fi0 < signItems.length; fi0++) if (!signItems[fi0].blade && !signItems[fi0].cafe) flatIdx.push(fi0);
    if (flatIdx.length > 3) { signItems[flatIdx[2]].flicker = true; signItems[flatIdx[Math.floor(flatIdx.length / 2)]].flicker = true; }
    var flickerMats = [], flickerMeshes = [];

    for (var si = 0; si < signItems.length; si++) {
      var it = signItems[si], uv = [it.cell.u0, it.cell.v0, it.cell.u1, it.cell.v1];
      var cc = LOSGeo.toLinear(it.cell.color), tubeCol = [cc.r * 1.2, cc.g * 1.2, cc.b * 1.2];
      if (it.flicker) {
        var fm = new THREE.MeshBasicMaterial({ map: atlas.texture, color: new THREE.Color(1.05, 1.05, 1.05), vertexColors: !!fastTex });
        var qg = new THREE.PlaneGeometry(it.w, it.h);
        if (fastTex) {
          var fnv = qg.attributes.position.count * 3, fca = new Float32Array(fnv);
          for (var fk = 0; fk < fnv; fk++) fca[fk] = 1;
          qg.setAttribute('color', new THREE.BufferAttribute(fca, 3));
        }
        var qm = new THREE.Mesh(qg, fm);
        qm.position.set(it.x, it.y, it.z); qm.rotation.y = it.ry;
        scene.add(qm); flickerMats.push(fm); flickerMeshes.push(qm);
      } else if (!it.blade) {
        signs.quad(it.x, it.y, it.z, it.w, it.h, 0xffffff, { ry: it.ry, uvRect: uv });
      }
      if (it.blade) {
        signs.quad(it.x, it.y, it.z + 0.06, it.w, it.h, 0xffffff, { ry: 0, uvRect: uv });
        signs.quad(it.x, it.y, it.z - 0.06, it.w, it.h, 0xffffff, { ry: Math.PI, uvRect: uv });
      }

      var fs = cols.emissive.sub(it.x, it.y, it.z, it.ry), lzOff = it.blade ? 0.01 : -0.02, td = it.blade ? 0.18 : 0.12;
      fs.box(0, it.h / 2 + 0.03, lzOff, it.w + 0.1, 0.035, td, tubeCol);
      fs.box(0, -it.h / 2 - 0.03, lzOff, it.w + 0.1, 0.035, td, tubeCol);
      fs.box(-it.w / 2 - 0.03, 0, lzOff, 0.035, it.h + 0.1, td, tubeCol);
      fs.box(it.w / 2 + 0.03, 0, lzOff, 0.035, it.h + 0.1, td, tubeCol);

      var back = cols.metal.sub(it.x, it.y, it.z, it.ry);
      back.box(0, 0, it.blade ? -0.005 : -0.075, it.w + 0.12, it.h + 0.12, 0.08, 0x1b2232);
      if (it.blade) {
        var swd = it.sideWall, xWall = swd.base, xIn = swd.base + swd.nx * 1.2;
        cols.metal.rod(xWall, it.y + it.h * 0.38, it.z, xIn, it.y + it.h * 0.38, it.z, 0.022, 0x3a4458);
        cols.metal.rod(xWall, it.y - it.h * 0.38, it.z, xIn, it.y - it.h * 0.38, it.z, 0.022, 0x3a4458);
      } else if (it.roof) {
        for (var sd = -1; sd <= 1; sd += 2) {
          var px = it.x + (it.wd.axis === 'z' ? 0 : sd * it.w * 0.32), pz = it.z + (it.wd.axis === 'z' ? sd * it.w * 0.32 : 0);
          cols.metal.rod(px, it.y + it.h * 0.3, pz, px - it.nx * 1.3, it.y - 6.5, pz - it.nz * 1.3, 0.05, 0x2d3648);
        }
      } else if (it.wd) {
        for (var sd2 = -1; sd2 <= 1; sd2 += 2) {
          var oy = sd2 * it.h * 0.3;
          cols.metal.rod(it.x - it.nx * 0.88, it.y + oy, it.z - it.nz * 0.88, it.x - it.nx * 0.12, it.y + oy, it.z - it.nz * 0.12, 0.026, 0x333c50);
        }
      }
      // Soft haze halo around each sign (additive glow quad, one merged draw call).
      var hcol = [cc.r * 0.16, cc.g * 0.16, cc.b * 0.16];
      if (it.blade) halos.quad(it.x, it.y, it.z + 0.08, it.w * 1.9, it.h * 1.35, hcol, { ry: 0 });
      else halos.quad(it.x - it.nx * 0.2, it.y, it.z - it.nz * 0.2, it.w * 1.5, it.h * 1.75, hcol, { ry: it.ry });
    }

    // Overhead sagging cables across and along the street.
    for (var zc = -L / 2 + 2.6, ci = 0; zc < L / 2 - 2.0; zc += 3.2, ci++) {
      var y0 = 7.6 + (ci % 3) * 1.1, sag = 0.8 + (ci % 2) * 0.4, prev = null;
      for (var k = 0; k <= 12; k++) {
        var t = k / 12, px = -W / 2 + W * t, py = y0 - sag * (1 - (2 * t - 1) * (2 * t - 1)), pz = zc + (t - 0.5) * 1.1;
        if (prev) cols.matte.rod(prev[0], prev[1], prev[2], px, py, pz, 0.013, 0x111622, { segs: 4 });
        prev = [px, py, pz];
      }
    }
    for (var sideX = -1; sideX <= 1; sideX += 2) {
      var lx0 = sideX * W * 0.24, prevZ = -L / 2;
      for (var lz2 = -L / 2 + 1.5; lz2 <= L / 2 + 0.1; lz2 += 1.5) {
        var spanT = ((lz2 + L / 2) % 7.5) / 7.5, yy0 = 8.6 - 0.45 * (1 - (2 * spanT - 1) * (2 * spanT - 1));
        cols.matte.rod(lx0, 8.5, prevZ, lx0, yy0, Math.min(lz2, L / 2), 0.011, 0x111622, { segs: 4 });
        prevZ = lz2;
      }
    }

    // Hanging street lamps with shades, glowing bulbs, faint halos and subtle light cones.
    for (var li2 = 0; li2 < lampZs.length; li2++) {
      var lx = li2 % 2 ? -0.8 : 0.8, lz3 = lampZs[li2], ly = 4.65 + (li2 % 3) * 0.25, warm = li2 % 3 !== 0;
      cols.matte.rod(lx, ly + 3.4, lz3, lx, ly + 0.14, lz3, 0.012, 0x10141e, { segs: 4 });
      cols.metal.taper(lx, ly + 0.1, lz3, 0.05, 0.25, 0.18, 10, 0x1e2533);
      cols.emissive.sphere(lx, ly - 0.02, lz3, 0.075, warm ? [1.7, 1.05, 0.38] : [1.2, 1.55, 1.85]);
      var hc = warm ? [0.2, 0.12, 0.045] : [0.05, 0.09, 0.14];
      halos.quad(lx, ly, lz3, 1.4, 1.4, hc, { ry: 0 });
      cones.taper(lx, (ly + 0.05) / 2, lz3, 0.08, 1.6, ly - 0.2, 14, hc, { open: true });
    }
    // Faint warm cone and small warm aura by the cafe doorway.
    var cinfo = propsInfo.cafe;
    cones.taper(cinfo.lightPos.x, 1.3, cinfo.lightPos.z, 0.3, 1.6, 2.4, 14, [0.28, 0.14, 0.04], { open: true });
    halos.quad(cinfo.lightPos.x - cinfo.nx * 1.3, 1.7, cinfo.lightPos.z - cinfo.nz * 1.3, 2.6, 2.6, [0.2, 0.09, 0.02], { ry: Math.atan2(cinfo.nx, cinfo.nz) });

    // Materials and merged meshes. Software preset uses unlit MeshBasicMaterial only (no lights,
    // few shared tiny programs); GPU preset keeps the exact lit Phong / Basic materials.
    var matteMat, metalMat, emisMat, signMat, haloMat, coneMat;
    if (fastTex) {
      matteMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.9, 2.0, 2.3) });
      metalMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1.7, 1.85, 2.15) });
      emisMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      signMat = new THREE.MeshBasicMaterial({ map: atlas.texture, color: new THREE.Color(1.05, 1.05, 1.05), vertexColors: true });
      haloMat = new THREE.MeshBasicMaterial({ map: glowTex, vertexColors: true, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
      coneMat = new THREE.MeshBasicMaterial({ map: coneTex, vertexColors: true, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    } else {
      matteMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 14, specular: 0x111827 });
      metalMat = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60, specular: 0x5a6c88 });
      emisMat = new THREE.MeshBasicMaterial({ vertexColors: true });
      signMat = new THREE.MeshBasicMaterial({ map: atlas.texture, color: new THREE.Color(1.05, 1.05, 1.05) });
      haloMat = new THREE.MeshBasicMaterial({ map: glowTex, vertexColors: true, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      coneMat = new THREE.MeshBasicMaterial({ map: coneTex, vertexColors: true, transparent: true, opacity: 0.06, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    }

    var matteMesh = cols.matte.build(matteMat), metalMesh = cols.metal.build(metalMat), emisMesh = cols.emissive.build(emisMat);
    var signMesh = signs.build(signMat);
    scene.add(matteMesh); scene.add(metalMesh); scene.add(emisMesh); scene.add(signMesh);
    var coneMesh = cones.build(coneMat); coneMesh.renderOrder = 1; scene.add(coneMesh);
    var haloMesh = halos.build(haloMat); haloMesh.renderOrder = 2; scene.add(haloMesh);
    // Reveal-only cutaway set: built up-front on GPU, lazily on software so title frame skips it.
    var revSet = null, worldObj = null;
    function ensureReveal() {
      if (revSet) return;
      revSet = root.LOSRevealScene.build(layout, {
        cols: cols, signItems: signItems, propsInfo: propsInfo, glowTex: glowTex, washFn: washFn,
        matteMat: matteMat, metalMat: metalMat, emisMat: emisMat, signMat: signMat, haloMat: haloMat
      });
      scene.add(revSet.group);
      if (worldObj) { worldObj.revealOnly = revSet.group; worldObj.revealLow = revSet.cutMeshes; worldObj.revealMeta = revSet; }
    }
    if (!fastTex) ensureReveal();

    // Night lights only on GPU preset; software preset is fully unlit (baked vertex-colour washes).
    if (!fastTex) {
      scene.add(new THREE.HemisphereLight(0x6a8fd8, 0x283048, 0.85));
      scene.add(new THREE.AmbientLight(0xbfd4ff, 1.1));
      var dir = new THREE.DirectionalLight(0x8aa8e8, 0.3); dir.position.set(-7, 26, 9); scene.add(dir);
      var plCafe = new THREE.PointLight(0xff9433, 3.8, 14, 2); plCafe.position.copy(cinfo.lightPos); scene.add(plCafe);
      var plVend = new THREE.PointLight(0x5fd8ff, 1.6, 10, 2); plVend.position.copy(propsInfo.vending.lightPos); scene.add(plVend);
      var plN1 = new THREE.PointLight(0xff2e88, 3.2, 20, 2); plN1.position.set(-W / 2 + 2.4, 4.4, -L * 0.08); scene.add(plN1);
      var plN2 = new THREE.PointLight(0x00d9ff, 3.2, 20, 2); plN2.position.set(W / 2 - 2.4, 4.6, -L * 0.32); scene.add(plN2);
    }

    var ground = LOSEffects.buildGround(layout, scene.fog.color, fogDensity, opts.quality || 'high', opts.preset);
    scene.add(ground.mesh);
    var rain = LOSEffects.buildRain(layout, opts.preset);
    scene.add(rain.mesh);
    // Skip optional atmospheric objects on the first software frame; revealed right after it.
    if (fastTex) { coneMesh.visible = false; rain.mesh.visible = false; }

    worldObj = {
      ground: ground.mesh,
      rain: rain.mesh,
      revealLow: revSet ? revSet.cutMeshes : [],
      revealOnly: revSet ? revSet.group : null,
      revealMeta: revSet,
      ensureReveal: ensureReveal,
      showDeferred: function () { coneMesh.visible = true; rain.mesh.visible = true; },
      revealHide: [matteMesh, metalMesh, emisMesh, signMesh, coneMesh, haloMesh, rain.mesh].concat(flickerMeshes),
      signCount: signItems.length,
      update: function (time, reduced, quality) {
        ground.update(time, reduced);
        rain.update(time, reduced, quality);
        for (var f = 0; f < flickerMats.length; f++) {
          if (reduced) { flickerMats[f].color.setRGB(1.05, 1.05, 1.05); continue; }
          var ph = time * 1.7 + f * 4.3;
          var dip = Math.sin(ph * 0.83 + f) > 0.93 ? (Math.sin(ph * 29.0) > 0 ? 0.5 : 0.8) : 1.0;
          var boost = 1.05 * (0.93 + 0.07 * Math.sin(ph * 19.0)) * dip;
          flickerMats[f].color.setRGB(boost, boost, boost);
        }
      },
      setQuality: function (q) {
        ground.setQuality(q);
        coneMat.opacity = q === 'low' ? 0.045 : 0.06;
      }
    };
    return worldObj;
  }

  root.LOSWorld = { build: build };
})(window);

/* Reveal-only street set: ground props, low kerbs, cafe storefront, facades + mounted neon signs on the
   far walls, and cafe door + CAFE sign mounted flat on the cafe facade. No overhead clutter. */
(function (root) {
  'use strict';

  function makeDoorTexture() {
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 200;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#2c1b12'; ctx.fillRect(0, 0, 128, 200);
    var g = ctx.createRadialGradient(64, 72, 6, 64, 96, 120);
    g.addColorStop(0, '#ffe49e'); g.addColorStop(0.45, '#ffad45'); g.addColorStop(1, '#d96618');
    ctx.fillStyle = g; ctx.fillRect(8, 8, 112, 172);
    ctx.fillStyle = '#3a2316';
    ctx.fillRect(8, 44, 112, 6);
    ctx.fillRect(46, 8, 5, 172); ctx.fillRect(77, 8, 5, 172);
    ctx.fillRect(8, 154, 112, 26);
    ctx.fillStyle = 'rgba(255,236,180,0.35)'; ctx.fillRect(12, 12, 30, 28); ctx.fillRect(52, 12, 22, 28);
    ctx.fillStyle = '#f6cf6a'; ctx.fillRect(86, 106, 5, 22);
    ctx.strokeStyle = '#1e120b'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, 124, 196);
    var tex = new THREE.CanvasTexture(cv);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 2;
    return tex;
  }

  function build(layout, ctx) {
    var G = root.LOSGeo, W = layout.width, L = layout.length;
    var group = new THREE.Group();
    group.name = 'reveal-street';
    group.visible = false;

    var apronMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.011, 0.016, 0.028), fog: false });
    var apron = new THREE.Mesh(new THREE.PlaneGeometry(W + 400, L + 400), apronMat);
    apron.rotation.x = -Math.PI / 2; apron.position.y = -0.05; apron.renderOrder = -1;
    group.add(apron);

    // Far-side and far-end building facades with windows, shopfronts, ledges and mounted neon signs.
    var facadeSets = root.LOSRevealFacades.build(layout, ctx);
    group.add(facadeSets.land); group.add(facadeSets.port);

    // Grounded obstacles and the vending machine only (no poles, wires, beams, traffic light).
    var boxes = [];
    (layout.obstacles || []).forEach(function (o) { boxes.push({ x: o.x, z: o.z, hx: o.w / 2 + 0.14, hz: o.d / 2 + 0.14 }); });
    var vend = layout.soundSources && layout.soundSources.vending;
    if (vend) boxes.push({ x: vend.x + (vend.x > 0 ? -0.12 : 0.12), z: vend.z, hx: 0.45, hz: 0.55 });
    function keepProp(b) {
      if (b.y0 < -0.05 || b.y1 > 1.95) return false;
      var cx = (b.x0 + b.x1) * 0.5, cz = (b.z0 + b.z1) * 0.5;
      for (var i = 0; i < boxes.length; i++) {
        var bx = boxes[i];
        if (Math.abs(cx - bx.x) <= bx.hx && Math.abs(cz - bx.z) <= bx.hz) return true;
      }
      return false;
    }
    var pMatte = ctx.cols.matte.buildFiltered(ctx.matteMat, keepProp);
    var pMetal = ctx.cols.metal.buildFiltered(ctx.metalMat, keepProp);
    var pEmis = ctx.cols.emissive.buildFiltered(ctx.emisMat, keepProp);
    group.add(pMatte); group.add(pMetal); group.add(pEmis);

    // Cafe storefront (no awning, valance, string bulbs or A-frame chalkboard).
    var fCols = { matte: new G.Collector(), metal: new G.Collector(), emissive: new G.Collector() };
    var wl = new G.WashList();
    var preC = layout.destination, cwx0 = preC.wall === 'left' ? -W / 2 : preC.wall === 'right' ? W / 2 : preC.x;
    var cwz0 = preC.wall === 'far' ? -L / 2 : preC.z, cnx0 = preC.wall === 'left' ? 1 : preC.wall === 'right' ? -1 : 0, cnz0 = preC.wall === 'far' ? 1 : 0;
    wl.add(cwx0 + cnx0 * 1.6, 2.2, cwz0 + cnz0 * 1.6, 0xffb066, 0.9, 7.5);
    var cInfo = root.LOSProps.buildCafe(layout, fCols, G.makeWashFn(wl.items));
    var wx = cInfo.wx, wz = cInfo.wz, nx = cInfo.nx, nz = cInfo.nz, ry = cInfo.signRy;
    function keepCafe(b) {
      var cx = (b.x0 + b.x1) * 0.5, cy = (b.y0 + b.y1) * 0.5, cz = (b.z0 + b.z1) * 0.5;
      var dx = cx - wx, dz = cz - wz;
      var lx = dx * nz - dz * nx, lz = dx * nx + dz * nz;
      if (lz > 0.32 && cy > 2.0) return false;
      if (Math.abs(lx + 2.0) < 0.42 && lz > 0.58 && cy < 1.2) return false;
      return b.y1 <= 4.05;
    }
    var cMatte = fCols.matte.buildFiltered(ctx.matteMat, keepCafe);
    var cMetal = fCols.metal.buildFiltered(ctx.metalMat, keepCafe);
    var cEmis = fCols.emissive.buildFiltered(ctx.emisMat, keepCafe);
    group.add(cMatte); group.add(cMetal); group.add(cEmis);

    // Low street kerbs outside the floor quad (near-side walls kept low).
    var curbCol = new G.Collector();
    curbCol.box(0, 0.06, -L / 2 - 0.16, W + 0.64, 0.12, 0.32, 0x2b3648);
    curbCol.box(0, 0.06, L / 2 + 0.16, W + 0.64, 0.12, 0.32, 0x2b3648);
    curbCol.box(-W / 2 - 0.16, 0.06, 0, 0.32, 0.12, L + 0.64, 0x2b3648);
    curbCol.box(W / 2 + 0.16, 0.06, 0, 0.32, 0.12, L + 0.64, 0x2b3648);
    group.add(curbCol.build(ctx.metalMat));

    // Warm light spill pools on the floor in front of the cafe door.
    var pools = new G.Collector();
    var ax = nx !== 0 ? 3.2 : 4.4, az = nx !== 0 ? 4.4 : 3.2;
    pools.quad(wx + nx * 1.7, 0.034, wz + nz * 1.7, ax, az, [0.2, 0.09, 0.025], { rx: -Math.PI / 2 });
    pools.quad(wx + nx * 0.95, 0.04, wz + nz * 0.95, ax * 0.58, az * 0.58, [0.26, 0.12, 0.03], { rx: -Math.PI / 2 });
    var poolMat = new THREE.MeshBasicMaterial({
      map: ctx.glowTex, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false
    });
    var poolMesh = pools.build(poolMat); poolMesh.renderOrder = 2;
    group.add(poolMesh);

    // Warm cafe door mounted flat on the cafe wall (door glass inside real wooden frame).
    var doorW = 1.58, doorH = 2.44, doorTex = makeDoorTexture();
    var doorMat = new THREE.MeshBasicMaterial({
      map: doorTex, color: new THREE.Color(1.15, 1.1, 1.05), side: THREE.DoubleSide,
      depthTest: false, depthWrite: false, fog: false
    });
    var doorMesh = new THREE.Mesh(new THREE.PlaneGeometry(doorW, doorH), doorMat);
    doorMesh.renderOrder = 22; doorMesh.frustumCulled = false;
    var doorHaloMat = new THREE.MeshBasicMaterial({
      map: ctx.glowTex, color: new THREE.Color(0.5, 0.2, 0.04), transparent: true, opacity: 0.55,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false
    });
    var doorHalo = new THREE.Mesh(new THREE.PlaneGeometry(doorW * 2.1, doorH * 1.45), doorHaloMat);
    doorHalo.position.z = -0.04; doorHalo.renderOrder = 19; doorHalo.frustumCulled = false;
    var doorGroup = new THREE.Group();
    doorGroup.add(doorHalo); doorGroup.add(doorMesh);
    doorGroup.position.set(wx + nx * 0.24, 1.25, wz + nz * 0.24);
    doorGroup.rotation.y = ry;
    group.add(doorGroup);

    // CAFE sign box mounted on the cafe facade above the door (back of box 6 cm from facade wall).
    var cafeItem = null;
    (ctx.signItems || []).forEach(function (it) { if (it.cafe && !cafeItem) cafeItem = it; });
    var cell = cafeItem ? cafeItem.cell : { u0: 0, v0: 0.875, u1: 0.25, v1: 1 };
    var signW = 3.8, signH = 1.9;
    var faceGeo = new THREE.PlaneGeometry(signW, signH), uvAttr = faceGeo.attributes.uv;
    for (var ui = 0; ui < uvAttr.count; ui++) {
      var u = uvAttr.getX(ui), v = uvAttr.getY(ui);
      uvAttr.setXY(ui, cell.u0 + u * (cell.u1 - cell.u0), cell.v0 + v * (cell.v1 - cell.v0));
    }
    uvAttr.needsUpdate = true;
    var faceMat = new THREE.MeshBasicMaterial({
      map: ctx.signMat.map, color: new THREE.Color(1.25, 1.25, 1.25), side: THREE.DoubleSide,
      depthTest: false, depthWrite: false, fog: false
    });
    var face = new THREE.Mesh(faceGeo, faceMat); face.position.z = 0.004;
    face.renderOrder = 21; face.frustumCulled = false;
    var backMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.006, 0.009, 0.018), side: THREE.DoubleSide,
      depthTest: false, depthWrite: false, fog: false
    });
    var back = new THREE.Mesh(new THREE.BoxGeometry(signW + 0.2, signH + 0.2, 0.28), backMat);
    back.position.z = -0.14; back.renderOrder = 20; back.frustumCulled = false;
    var sHaloMat = new THREE.MeshBasicMaterial({
      map: ctx.glowTex, color: new THREE.Color(0.6, 0.12, 0.3), transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthTest: false, depthWrite: false, fog: false
    });
    var sHalo = new THREE.Mesh(new THREE.PlaneGeometry(signW * 1.6, signH * 2.0), sHaloMat);
    sHalo.position.z = -0.295; sHalo.renderOrder = 18; sHalo.frustumCulled = false;

    var signGroup = new THREE.Group();
    signGroup.add(sHalo); signGroup.add(back); signGroup.add(face);
    signGroup.position.set(wx + nx * 0.34, 4.95, wz + nz * 0.34);
    signGroup.rotation.y = ry;
    group.add(signGroup);

    return {
      group: group, cutMeshes: [pMatte, pMetal, pEmis, cMatte, cMetal, cEmis], facadeSets: facadeSets,
      signGroup: signGroup, doorGroup: doorGroup, doorMesh: doorMesh, faceMesh: face,
      signW: signW, signH: signH, doorW: doorW, doorH: doorH,
      cafe: { wx: wx, wz: wz, nx: nx, nz: nz }
    };
  }

  root.LOSRevealScene = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);

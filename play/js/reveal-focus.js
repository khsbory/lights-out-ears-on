/* Reveal focus screen rects: cafe door and CAFE sign are mounted flat on the cafe facade in 3D;
   this reports their exact projected screen rectangles so labels keep clear of them. */
(function (root) {
  'use strict';

  var tmpV = new THREE.Vector3();

  function screenRectOf(mesh, hw, hh, camera) {
    mesh.updateMatrixWorld(true);
    var W = window.innerWidth || 1, H = window.innerHeight || 1;
    var xs = [-hw, hw, -hw, hw], ys = [-hh, hh, hh, -hh], minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (var i = 0; i < 4; i++) {
      tmpV.set(xs[i], ys[i], 0).applyMatrix4(mesh.matrixWorld).project(camera);
      var sx = (tmpV.x * 0.5 + 0.5) * W, sy = (-tmpV.y * 0.5 + 0.5) * H;
      if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
    }
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  }

  function placeFocus(meta, camera) {
    if (!meta || !meta.signGroup || !meta.doorGroup) return null;
    return {
      signRect: screenRectOf(meta.faceMesh, meta.signW / 2, meta.signH / 2, camera),
      doorRect: screenRectOf(meta.doorMesh, meta.doorW / 2, meta.doorH / 2, camera)
    };
  }

  root.LOSRevealFocus = { place: placeFocus };
})(typeof window !== 'undefined' ? window : globalThis);

/* Fast static geometry batching with vertex colours (few draw calls, baked neon colour washes). */
(function (root) {
  'use strict';

  var templates = {}, lowPoly = false;
  function setLowPoly(v) { lowPoly = !!v; }
  var _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
  var _m = new THREE.Matrix4(), _nm = new THREE.Matrix3(), _up = new THREE.Vector3(0, 1, 0), _dir = new THREE.Vector3();
  var _out = [0, 0, 0];

  function toLinear(c) {
    if (typeof c === 'number' || typeof c === 'string') return new THREE.Color(c).convertSRGBToLinear();
    if (c && c.isColor) return c.clone();
    if (Array.isArray(c)) return new THREE.Color(c[0], c[1], c[2]);
    return new THREE.Color(0xffffff);
  }

  function template(key, make) {
    if (templates[key]) return templates[key];
    var g = make();
    if (g.index) g = g.toNonIndexed();
    var t = { pos: g.attributes.position.array, norm: g.attributes.normal.array, uv: g.attributes.uv ? g.attributes.uv.array : null };
    templates[key] = t;
    g.dispose();
    return t;
  }

  function boxTemplate() {
    return template('box', function () { return new THREE.BoxGeometry(1, 1, 1); });
  }

  function Collector() {
    this.pos = []; this.norm = []; this.uv = []; this.col = [];
    this.meta = []; // flat triples: [startVertex, vertexCount, maxWorldY] per primitive
  }

  Collector.prototype.pushGeo = function (t, matrix, color, opts) {
    opts = opts || {};
    var c = toLinear(color), r0 = c.r, g0 = c.g, b0 = c.b;
    _nm.getNormalMatrix(matrix);
    var me = matrix.elements, ne = _nm.elements;
    var p = t.pos, n = t.norm, uv = t.uv, fn = opts.fn, rect = opts.uvRect;
    var count = p.length / 3, vStart = this.pos.length / 3, maxY = -Infinity;
    for (var i = 0; i < count; i++) {
      var i3 = i * 3, i2 = i * 2;
      var px = p[i3], py = p[i3 + 1], pz = p[i3 + 2];
      var wx = me[0] * px + me[4] * py + me[8] * pz + me[12];
      var wy = me[1] * px + me[5] * py + me[9] * pz + me[13];
      if (wy > maxY) maxY = wy;
      var wz = me[2] * px + me[6] * py + me[10] * pz + me[14];
      this.pos.push(wx, wy, wz);
      var nx = n[i3], ny = n[i3 + 1], nz = n[i3 + 2];
      var tx = ne[0] * nx + ne[3] * ny + ne[6] * nz;
      var ty = ne[1] * nx + ne[4] * ny + ne[7] * nz;
      var tz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
      var len = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      this.norm.push(tx / len, ty / len, tz / len);
      if (uv) {
        var u = uv[i2], v = uv[i2 + 1];
        if (rect) this.uv.push(rect[0] + u * (rect[2] - rect[0]), rect[1] + v * (rect[3] - rect[1]));
        else this.uv.push(u, v);
      } else this.uv.push(0, 0);
      if (fn) { fn(r0, g0, b0, wx, wy, wz, _out); this.col.push(_out[0], _out[1], _out[2]); }
      else this.col.push(r0, g0, b0);
    }
    this.meta.push(vStart, count, maxY);
  };

  Collector.prototype.matrix = function (x, y, z, sx, sy, sz, rx, ry, rz) {
    _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0));
    return _m.compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz)).clone();
  };

  Collector.prototype.box = function (x, y, z, w, h, d, color, opts) {
    opts = opts || {};
    this.pushGeo(boxTemplate(), this.matrix(x, y, z, w, h, d, opts.rx, opts.ry, opts.rz), color, opts);
  };

  Collector.prototype.cyl = function (x, y, z, r, h, color, opts) {
    opts = opts || {};
    var segs = opts.segs || 10;
    if (lowPoly) segs = Math.max(4, Math.min(segs, 6));
    var key = 'cyl' + segs;
    var t = template(key, function () { return new THREE.CylinderGeometry(1, 1, 1, segs, 1, false); });
    this.pushGeo(t, this.matrix(x, y, z, r, h, r, opts.rx, opts.ry, opts.rz), color, opts);
  };

  Collector.prototype.taper = function (x, y, z, rt, rb, h, segs, color, opts) {
    opts = opts || {};
    if (lowPoly) segs = Math.max(4, Math.min(segs, 8));
    var key = 'tap' + rt.toFixed(3) + '_' + rb.toFixed(3) + '_' + h.toFixed(3) + '_' + segs + '_' + (opts.open ? 1 : 0);
    var t = template(key, function () { return new THREE.CylinderGeometry(rt, rb, h, segs, 1, !!opts.open); });
    this.pushGeo(t, this.matrix(x, y, z, 1, 1, 1, opts.rx, opts.ry, opts.rz), color, opts);
  };

  Collector.prototype.sphere = function (x, y, z, r, color, opts) {
    opts = opts || {};
    var ik = lowPoly ? 'ico0' : 'ico1', det = lowPoly ? 0 : 1;
    var t = template(ik, function () { return new THREE.IcosahedronGeometry(1, det); });
    this.pushGeo(t, this.matrix(x, y, z, r, opts.sy || r, r, opts.rx, opts.ry, opts.rz), color, opts);
  };

  Collector.prototype.torus = function (x, y, z, radius, tube, color, opts) {
    opts = opts || {};
    var arc = opts.arc || Math.PI * 2;
    var key = 'tor' + radius.toFixed(3) + '_' + tube.toFixed(3) + '_' + arc.toFixed(2) + (lowPoly ? '_l' : '');
    var t = template(key, function () { return new THREE.TorusGeometry(radius, tube, lowPoly ? 4 : 6, lowPoly ? 10 : 20, arc); });
    this.pushGeo(t, this.matrix(x, y, z, 1, 1, 1, opts.rx, opts.ry, opts.rz), color, opts);
  };

  Collector.prototype.quad = function (x, y, z, w, h, color, opts) {
    opts = opts || {};
    var t = template('plane', function () { return new THREE.PlaneGeometry(1, 1); });
    this.pushGeo(t, this.matrix(x, y, z, w, h, 1, opts.rx, opts.ry, opts.rz), color, opts);
  };

  // Thin 3D rod between two points (pipes, bicycle frames, cables, brackets).
  Collector.prototype.rod = function (x1, y1, z1, x2, y2, z2, r, color, opts) {
    opts = opts || {};
    var segs = opts.segs || 6;
    if (lowPoly) segs = Math.max(4, Math.min(segs, 4));
    var key = 'rod' + segs;
    var t = template(key, function () { return new THREE.CylinderGeometry(1, 1, 1, segs, 1, false); });
    _dir.set(x2 - x1, y2 - y1, z2 - z1);
    var len = _dir.length() || 0.001;
    _dir.divideScalar(len);
    _q.setFromUnitVectors(_up, _dir);
    var mat = new THREE.Matrix4().compose(_p.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2), _q, _s.set(r, len, r));
    this.pushGeo(t, mat, color, opts);
  };

  // Child batch in a local frame translated to (x,y,z) and rotated by ry around Y.
  Collector.prototype.sub = function (x, y, z, ry) {
    var parent = this, M = new THREE.Matrix4().makeRotationY(ry || 0);
    M.setPosition(x || 0, y || 0, z || 0);
    function lm(sx, sy, sz, o, px, py, pz) {
      o = o || {};
      var q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.rx || 0, o.ry || 0, o.rz || 0));
      return new THREE.Matrix4().compose(new THREE.Vector3(px, py, pz), q, new THREE.Vector3(sx, sy, sz)).premultiply(M);
    }
    return {
      box: function (px, py, pz, w, h, d, c, o) { parent.pushGeo(boxTemplate(), lm(w, h, d, o, px, py, pz), c, o); },
      cyl: function (px, py, pz, r, h, c, o) {
        o = o || {}; var sg = o.segs || 10;
        if (lowPoly) sg = Math.max(4, Math.min(sg, 6));
        parent.pushGeo(template('cyl' + sg, function () { return new THREE.CylinderGeometry(1, 1, 1, sg, 1, false); }), lm(r, h, r, o, px, py, pz), c, o);
      },
      taper: function (px, py, pz, rt, rb, h, sg, c, o) {
        o = o || {}; if (lowPoly) sg = Math.max(4, Math.min(sg, 8));
        var key = 'tap' + rt.toFixed(3) + '_' + rb.toFixed(3) + '_' + h.toFixed(3) + '_' + sg + '_' + (o.open ? 1 : 0);
        parent.pushGeo(template(key, function () { return new THREE.CylinderGeometry(rt, rb, h, sg, 1, !!o.open); }), lm(1, 1, 1, o, px, py, pz), c, o);
      },
      sphere: function (px, py, pz, r, c, o) {
        o = o || {};
        var ik = lowPoly ? 'ico0' : 'ico1', det = lowPoly ? 0 : 1;
        parent.pushGeo(template(ik, function () { return new THREE.IcosahedronGeometry(1, det); }), lm(r, o.sy || r, r, o, px, py, pz), c, o);
      },
      torus: function (px, py, pz, rad, tube, c, o) {
        o = o || {}; var arc = o.arc || Math.PI * 2;
        var key = 'tor' + rad.toFixed(3) + '_' + tube.toFixed(3) + '_' + arc.toFixed(2) + (lowPoly ? '_l' : '');
        parent.pushGeo(template(key, function () { return new THREE.TorusGeometry(rad, tube, lowPoly ? 4 : 6, lowPoly ? 10 : 20, arc); }), lm(1, 1, 1, o, px, py, pz), c, o);
      },
      rod: function (x1, y1, z1, x2, y2, z2, r, c, o) {
        var a = new THREE.Vector3(x1, y1, z1).applyMatrix4(M), b = new THREE.Vector3(x2, y2, z2).applyMatrix4(M);
        parent.rod(a.x, a.y, a.z, b.x, b.y, b.z, r, c, o);
      }
    };
  };

  Collector.prototype.build = function (material) {
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    var mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    return mesh;
  };

  // Cutaway mesh containing only whole primitives whose top is at or below maxY (reveal view).
  Collector.prototype.buildLow = function (material, maxY) {
    var pos = [], norm = [], uv = [], col = [], meta = this.meta;
    for (var i = 0; i < meta.length; i += 3) {
      if (meta[i + 2] > maxY) continue;
      var s3 = meta[i] * 3, e3 = (meta[i] + meta[i + 1]) * 3;
      for (var k = s3; k < e3; k++) { pos.push(this.pos[k]); norm.push(this.norm[k]); col.push(this.col[k]); }
      var s2 = meta[i] * 2, e2 = (meta[i] + meta[i + 1]) * 2;
      for (var j = s2; j < e2; j++) uv.push(this.uv[j]);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    var mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.visible = false;
    return mesh;
  };

  // Filtered mesh containing only whole primitives accepted by keepFn(bbox).
  Collector.prototype.buildFiltered = function (material, keepFn) {
    var pos = [], norm = [], uv = [], col = [], meta = this.meta;
    for (var i = 0; i < meta.length; i += 3) {
      var vs = meta[i], vc = meta[i + 1], x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (var v = vs; v < vs + vc; v++) {
        var px = this.pos[v * 3], py = this.pos[v * 3 + 1], pz = this.pos[v * 3 + 2];
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (py < y0) y0 = py; if (py > y1) y1 = py;
        if (pz < z0) z0 = pz; if (pz > z1) z1 = pz;
      }
      if (!keepFn({ x0: x0, x1: x1, y0: y0, y1: y1, z0: z0, z1: z1, maxY: meta[i + 2] })) continue;
      var s3 = vs * 3, e3 = (vs + vc) * 3;
      for (var k = s3; k < e3; k++) { pos.push(this.pos[k]); norm.push(this.norm[k]); col.push(this.col[k]); }
      var s2 = vs * 2, e2 = (vs + vc) * 2;
      for (var j = s2; j < e2; j++) uv.push(this.uv[j]);
    }
    var g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.computeBoundingSphere();
    var mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    return mesh;
  };

  // Shared reveal camera orientation: landscape looks across the street (~60 deg elevation, 5 deg off
  // pure side view) so the Z long axis lies within ~4.3 deg of screen-horizontal and the door/far wall
  // sits above the floor; portrait looks along -Z so the long axis is vertical. Cutaway uses kx/kz.
  function revealTilt(layout, landscape) {
    var dest = (layout && layout.destination) || { wall: 'far' }, isLand = landscape !== false;
    var hx = dest.wall === 'right' ? -1 : 1;
    var elevDeg = 60, elev = elevDeg * Math.PI / 180, c = Math.cos(elev), s = Math.sin(elev);
    // Keep the street near-horizontal (landscape) / near-vertical (portrait), but always view the
    // cafe wall from its street-facing side so the door and CAFE sign look toward the camera.
    var thetaDeg = 0;
    if (isLand) thetaDeg = dest.wall === 'far' ? 48 : hx * 78;
    else thetaDeg = dest.wall === 'left' ? 24 : dest.wall === 'right' ? -24 : 0;
    var theta = thetaDeg * Math.PI / 180;
    var cx = c * Math.sin(theta), cz = c * Math.cos(theta);
    var psi = (90 - thetaDeg) * Math.PI / 180;
    return { hx: hx, elev: elev, elevDeg: elevDeg, psi: psi, theta: theta, thetaDeg: thetaDeg,
      cx: cx, cy: s, cz: cz, kx: cx / s, kz: cz / s };
  }

  // Baked coloured bounce light from neon signs and lamps onto nearby surfaces.
  // Lazily indexed in 3D cells (built on first vertex query, after all washes are added).
  // Cell lists keep wash insertion order and include every wash sphere overlapping the cell,
  // so per-vertex sums are identical to scanning the full list, just with far fewer tests.
  function makeWashFn(washes) {
    var built = false, CS = 3, cells = null, nx = 0, ny = 0, nz = 0, ox = 0, oy = 0, oz = 0;
    function buildIndex() {
      built = true;
      if (!washes.length) return;
      var x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, i, w;
      for (i = 0; i < washes.length; i++) {
        w = washes[i];
        if (w.x - w.rad < x0) x0 = w.x - w.rad; if (w.x + w.rad > x1) x1 = w.x + w.rad;
        if (w.y - w.rad < y0) y0 = w.y - w.rad; if (w.y + w.rad > y1) y1 = w.y + w.rad;
        if (w.z - w.rad < z0) z0 = w.z - w.rad; if (w.z + w.rad > z1) z1 = w.z + w.rad;
      }
      ox = Math.floor(x0 / CS) * CS - CS; oy = Math.floor(y0 / CS) * CS - CS; oz = Math.floor(z0 / CS) * CS - CS;
      nx = Math.ceil((x1 - ox) / CS) + 2; ny = Math.ceil((y1 - oy) / CS) + 2; nz = Math.ceil((z1 - oz) / CS) + 2;
      var nx1 = nx - 1, ny1 = ny - 1, nz1 = nz - 1, total = nx * ny * nz;
      if (total <= 0 || total > 250000) { cells = null; return; }
      cells = new Array(total);
      for (i = 0; i < washes.length; i++) {
        w = washes[i];
        var ix0 = Math.max(0, Math.floor((w.x - w.rad - ox) / CS)), ix1 = Math.min(nx1, Math.floor((w.x + w.rad - ox) / CS));
        var iy0 = Math.max(0, Math.floor((w.y - w.rad - oy) / CS)), iy1 = Math.min(ny1, Math.floor((w.y + w.rad - oy) / CS));
        var iz0 = Math.max(0, Math.floor((w.z - w.rad - oz) / CS)), iz1 = Math.min(nz1, Math.floor((w.z + w.rad - oz) / CS));
        for (var iz = iz0; iz <= iz1; iz++) {
          for (var iy = iy0; iy <= iy1; iy++) {
            var base = (iz * ny + iy) * nx;
            for (var ix = ix0; ix <= ix1; ix++) {
              var c = base + ix, arr = cells[c];
              if (!arr) cells[c] = [w]; else arr.push(w);
            }
          }
        }
      }
    }
    return function (r, g, b, wx, wy, wz, out) {
      if (!built) buildIndex();
      var list = washes;
      if (cells) {
        var ix = Math.floor((wx - ox) / CS), iy = Math.floor((wy - oy) / CS), iz = Math.floor((wz - oz) / CS);
        if (ix >= 0 && ix < nx && iy >= 0 && iy < ny && iz >= 0 && iz < nz) list = cells[(iz * ny + iy) * nx + ix];
      }
      var ar = 0.8, ag = 0.84, ab = 0.95;
      if (list) {
        for (var i = 0; i < list.length; i++) {
          var w = list[i], dx = wx - w.x, dy = wy - w.y, dz = wz - w.z;
          var d2 = dx * dx + dy * dy + dz * dz;
          if (d2 > w.rad2) continue;
          var t = 1 - Math.sqrt(d2) / w.rad;
          var att = t * t * w.power;
          ar += w.r * att; ag += w.g * att; ab += w.b * att;
        }
      }
      out[0] = r * ar; out[1] = g * ag; out[2] = b * ab;
    };
  }

  function WashList() { this.items = []; }
  WashList.prototype.add = function (x, y, z, hex, power, rad) {
    var c = toLinear(hex);
    this.items.push({ x: x, y: y, z: z, r: c.r, g: c.g, b: c.b, power: power, rad: rad, rad2: rad * rad });
  };

  root.LOSGeo = { Collector: Collector, WashList: WashList, makeWashFn: makeWashFn, toLinear: toLinear, boxTemplate: boxTemplate, revealTilt: revealTilt, setLowPoly: setLowPoly };
})(window);

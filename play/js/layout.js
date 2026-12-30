/* Pure world-layout generator for Lights Out Street. No DOM, no THREE, no Math.random. */
(function (root) {
  'use strict';
  var TYPES = ['crate', 'bicycle', 'bollard', 'bin'];
  var MATS = ['asphalt', 'puddle', 'grate', 'wood'];
  var NEON = [0xff2e88, 0x00e5ff, 0xffb300, 0x8b5cf6, 0x39ff88];
  var MIN_WALL_GAP = 1.65, MIN_PAIR_GAP = 1.7;

  function hashString(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function r3(v) { return Math.round(v * 1000) / 1000; }
  function rand(rng, a, b) { return a + rng() * (b - a); }

  function rectPointDist(x, z, w, d, px, pz) {
    var dx = Math.max(Math.abs(px - x) - w / 2, 0), dz = Math.max(Math.abs(pz - z) - d / 2, 0);
    return Math.sqrt(dx * dx + dz * dz);
  }
  // Minimum separation between boxes: requires an axis with >= MIN_PAIR_GAP clearance.
  // This also implies Euclidean edge-to-edge distance >= MIN_PAIR_GAP and no overlap.
  function pairGap(a, b) {
    var gx = Math.abs(a.x - b.x) - (a.w + b.w) / 2, gz = Math.abs(a.z - b.z) - (a.d + b.d) / 2;
    return Math.max(gx, gz);
  }
  function obstacleOk(o, list, W, L, start, dest) {
    if (o.x - o.w / 2 < -W / 2 + MIN_WALL_GAP || o.x + o.w / 2 > W / 2 - MIN_WALL_GAP ||
        o.z - o.d / 2 < -L / 2 + MIN_WALL_GAP || o.z + o.d / 2 > L / 2 - MIN_WALL_GAP) return false;
    if (rectPointDist(o.x, o.z, o.w, o.d, start.x, start.z) < 1.6) return false;
    if (rectPointDist(o.x, o.z, o.w, o.d, dest.x, dest.z) < 1.8) return false;
    for (var i = 0; i < list.length; i++) if (pairGap(o, list[i]) < MIN_PAIR_GAP) return false;
    return true;
  }

  function makeObstacles(rng, W, L, start, dest) {
    var list = [], bag = TYPES.slice();
    for (var s = bag.length - 1; s > 0; s--) {
      var j = Math.floor(rng() * (s + 1)), tmp = bag[s]; bag[s] = bag[j]; bag[j] = tmp;
    }
    var target = 14 + Math.floor(rng() * 3);
    for (var t = 0; t < 4500 && list.length < target; t++) {
      var type = list.length < 4 ? bag[list.length] : TYPES[Math.floor(rng() * 4)], w, d, h;
      if (type === 'crate') { w = rand(rng, 0.8, 1.1); d = rand(rng, 0.8, 1.1); h = rand(rng, 0.8, 1.25); }
      else if (type === 'bicycle') {
        w = rand(rng, 1.4, 1.75); d = rand(rng, 0.55, 0.7); h = rand(rng, 1.05, 1.2);
        if (rng() >= 0.5) { var tw = w; w = d; d = tw; }
      } else if (type === 'bollard') { w = rand(rng, 0.28, 0.34); d = w; h = rand(rng, 0.85, 1.0); }
      else { w = rand(rng, 0.7, 0.9); d = rand(rng, 0.7, 0.9); h = rand(rng, 1.0, 1.2); }
      w = r3(w); d = r3(d); h = r3(h);
      var m = rng(), x;
      if (m < 0.47) x = rand(rng, -W / 2 + 2.55, -W / 2 + 3.75);
      else if (m < 0.94) x = rand(rng, W / 2 - 3.75, W / 2 - 2.55);
      else x = rand(rng, -W / 2 + 5.0, W / 2 - 5.0);
      var z = rand(rng, -L / 2 + 2.45 + d / 2, L / 2 - 2.45 - d / 2);
      var o = { type: type, x: r3(x), z: r3(z), w: w, d: d, h: h };
      if (obstacleOk(o, list, W, L, start, dest)) list.push(o);
    }
    for (var row = 0; row < 12 && list.length < 12; row++) {
      for (var lane = 0; lane < 2 && list.length < 12; lane++) {
        var fo = { type: 'bollard', x: lane ? W / 2 - 3 : -W / 2 + 3, z: r3(-L / 2 + 4 + row * 2.3), w: 0.3, d: 0.3, h: 0.95 };
        if (obstacleOk(fo, list, W, L, start, dest)) list.push(fo);
      }
    }
    return list;
  }

  function overlapArea(a, b) {
    var ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
    var oz = Math.min(a.z + a.d / 2, b.z + b.d / 2) - Math.max(a.z - a.d / 2, b.z - b.d / 2);
    return ox > 1e-4 && oz > 1e-4 ? ox * oz : 0;
  }
  function subtractRect(base, hole) {
    var bx0 = base.x - base.w / 2, bx1 = base.x + base.w / 2, bz0 = base.z - base.d / 2, bz1 = base.z + base.d / 2;
    if (overlapArea(base, hole) <= 0) return [base];
    var lx = Math.max(bx0, hole.x - hole.w / 2), rx = Math.min(bx1, hole.x + hole.w / 2);
    var tz = Math.max(bz0, hole.z - hole.d / 2), bz = Math.min(bz1, hole.z + hole.d / 2), out = [];
    function add(x0, x1, z0, z1) {
      if (x1 - x0 > 0.01 && z1 - z0 > 0.01) {
        out.push({ material: 'asphalt', x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 });
      }
    }
    add(bx0, lx, bz0, bz1); add(rx, bx1, bz0, bz1); add(lx, rx, bz0, tz); add(lx, rx, bz, bz1);
    return out;
  }

  function makeGroundZones(rng, W, L, dest, start) {
    var special = [];
    if (dest.wall === 'left') special.push({ material: 'wood', x: -W / 2 + 0.8, z: dest.z, w: 1.6, d: 2.4 });
    else if (dest.wall === 'right') special.push({ material: 'wood', x: W / 2 - 0.8, z: dest.z, w: 1.6, d: 2.4 });
    else special.push({ material: 'wood', x: dest.x, z: -L / 2 + 0.8, w: 2.4, d: 1.6 });
    function place(mat, w, d) {
      w = r3(w); d = r3(d);
      for (var t = 0; t < 300; t++) {
        var x = r3(rand(rng, -W / 2 + 0.6 + w / 2, W / 2 - 0.6 - w / 2));
        var z = r3(rand(rng, -L / 2 + 0.6 + d / 2, L / 2 - 0.6 - d / 2));
        var zc = { material: mat, x: x, z: z, w: w, d: d }, clash = rectPointDist(x, z, w, d, start.x, start.z) < 0.8;
        for (var i = 0; i < special.length && !clash; i++) {
          if (overlapArea(zc, { x: special[i].x, z: special[i].z, w: special[i].w + 0.12, d: special[i].d + 0.12 }) > 0) clash = true;
        }
        if (!clash) { special.push(zc); return; }
      }
    }
    for (var p = 0; p < 6; p++) place('puddle', rand(rng, 1.6, 3.2), rand(rng, 1.3, 2.6));
    for (var g = 0; g < 3; g++) place('grate', rand(rng, 0.9, 1.3), rand(rng, 1.1, 1.6));
    place('wood', rand(rng, 1.8, 2.6), rand(rng, 1.6, 2.2));
    var zones = [{ material: 'asphalt', x: 0, z: 0, w: W, d: L }];
    for (var s = 0; s < special.length; s++) {
      var next = [];
      for (var z = 0; z < zones.length; z++) {
        var parts = subtractRect(zones[z], special[s]);
        for (var k = 0; k < parts.length; k++) next.push(parts[k]);
      }
      zones = next;
    }
    return zones.concat(special);
  }

  function makeBuildingsAndSigns(rng, W, L) {
    var buildings = [], signs = [], cuts = [-L / 2];
    for (var i = 1; i < 5; i++) cuts.push(r3(-L / 2 + (L * i) / 5 + rand(rng, -1.1, 1.1)));
    cuts.push(L / 2);
    for (var c = 0; c < 5; c++) {
      var z = r3((cuts[c] + cuts[c + 1]) / 2), d = r3(cuts[c + 1] - cuts[c]);
      var wl = r3(rand(rng, 5, 7.5)), wr = r3(rand(rng, 5, 7.5));
      buildings.push({ x: r3(-W / 2 - 0.5 - wl / 2), z: z, w: wl, d: d, h: r3(rand(rng, 11, 24)) });
      buildings.push({ x: r3(W / 2 + 0.5 + wr / 2), z: z, w: wr, d: d, h: r3(rand(rng, 11, 24)) });
    }
    for (var e = 0; e < 3; e++) {
      var w = r3((W + 1) / 3), x = r3(-W / 2 - 0.5 + w * (e + 0.5));
      buildings.push({ x: x, z: r3(-L / 2 - 3.5), w: w, d: 6, h: r3(rand(rng, 12, 25)) });
      buildings.push({ x: x, z: r3(L / 2 + 3.5), w: w, d: 6, h: r3(rand(rng, 12, 25)) });
    }
    for (var s = 0; s < 8; s++) {
      var col = NEON[(s + Math.floor(rng() * NEON.length)) % NEON.length];
      var h = r3(rand(rng, 0.55, 1.05)), y = r3(rand(rng, 3.1, 5.0)), len = r3(rand(rng, 1.5, 2.9));
      if (s < 3) signs.push({ x: -W / 2 + 0.07, y: y, z: r3(rand(rng, -L / 2 + 3, L / 2 - 3)), w: 0.14, d: len, h: h, color: col });
      else if (s < 6) signs.push({ x: W / 2 - 0.07, y: y, z: r3(rand(rng, -L / 2 + 3, L / 2 - 3)), w: 0.14, d: len, h: h, color: col });
      else signs.push({ x: r3(rand(rng, -W / 2 + 2, W / 2 - 2)), y: y, z: -L / 2 + 0.07, w: len, d: 0.14, h: h, color: col });
    }
    return { buildings: buildings, signs: signs };
  }

  function makeSoundSources(rng, W, L, dest, start, zones) {
    var side = dest.wall === 'left' ? 'right' : dest.wall === 'right' ? 'left' : (rng() < 0.5 ? 'left' : 'right');
    var vx = side === 'left' ? -W / 2 + 0.75 : W / 2 - 0.75, vz = 2;
    for (var i = 0; i < 40; i++) {
      var cand = rand(rng, Math.max(0.5, dest.z + 6.5), L / 2 - 4);
      if (Math.hypot(vx - start.x, cand - start.z) >= 2.5) { vz = cand; break; }
    }
    var puddle = null;
    for (var p = 0; p < zones.length; p++) if (zones[p].material === 'puddle') { puddle = zones[p]; break; }
    return {
      trafficLight: { x: start.x >= 0 ? r3(-W / 2 + 1.2) : r3(W / 2 - 1.2), y: 3.4, z: r3(L / 2 - 2.2) },
      vending: { x: r3(vx), y: 1.0, z: r3(vz) },
      drip: { x: puddle ? puddle.x : 0, y: r3(rand(rng, 3.8, 5.2)), z: puddle ? puddle.z : 0 }
    };
  }

  function floodFillReaches(start, dest, obstacles, W, L) {
    var step = 0.25, minX = -W / 2 + 0.2, minZ = -L / 2 + 0.2;
    var cols = Math.floor((W - 0.4) / step) + 1, rows = Math.floor((L - 0.4) / step) + 1;
    var seen = new Uint8Array(cols * rows), queue = new Int32Array(cols * rows);
    function open(x, z) {
      if (x < -W / 2 + 0.16 || x > W / 2 - 0.16 || z < -L / 2 + 0.16 || z > L / 2 - 0.16) return false;
      for (var k = 0; k < obstacles.length; k++) {
        var o = obstacles[k];
        if (Math.abs(x - o.x) < o.w / 2 + 0.3 && Math.abs(z - o.z) < o.d / 2 + 0.3) return false;
      }
      return true;
    }
    var si = Math.max(0, Math.min(cols - 1, Math.round((start.x - minX) / step)));
    var sj = Math.max(0, Math.min(rows - 1, Math.round((start.z - minZ) / step)));
    if (!open(minX + si * step, minZ + sj * step)) return false;
    var head = 0, tail = 0, dirs = [-1, 0, 1, 0, 0, -1, 0, 1];
    queue[tail++] = sj * cols + si; seen[sj * cols + si] = 1;
    while (head < tail) {
      var cur = queue[head++], ci = cur % cols, cj = Math.floor(cur / cols);
      var cx = minX + ci * step, cz = minZ + cj * step;
      if (Math.hypot(cx - dest.x, cz - dest.z) <= 0.85) return true;
      for (var d = 0; d < 4; d++) {
        var ni = ci + dirs[d * 2], nj = cj + dirs[d * 2 + 1];
        if (ni < 0 || ni >= cols || nj < 0 || nj >= rows) continue;
        var idx = nj * cols + ni;
        if (!seen[idx] && open(minX + ni * step, minZ + nj * step)) { seen[idx] = 1; queue[tail++] = idx; }
      }
    }
    return false;
  }

  function buildCandidate(rng) {
    var W = 11 + Math.floor(rng() * 3), L = 32 + Math.floor(rng() * 4), T = 0.5, H = 6; // 11-13 m x 32-35 m
    var walls = [
      { x: 0, z: -L / 2 - T / 2, w: W + 2 * T, d: T, h: H },
      { x: 0, z: L / 2 + T / 2, w: W + 2 * T, d: T, h: H },
      { x: -W / 2 - T / 2, z: 0, w: T, d: L, h: H },
      { x: W / 2 + T / 2, z: 0, w: T, d: L, h: H }
    ];
    var wall = ['left', 'right', 'far'][Math.floor(rng() * 3)], dx, dz;
    if (wall === 'left') { dx = -W / 2 + 0.4; dz = rand(rng, -L / 2 + 3.5, -6); }
    else if (wall === 'right') { dx = W / 2 - 0.4; dz = rand(rng, -L / 2 + 3.5, -6); }
    else { dx = rand(rng, -W / 2 + 2.2, W / 2 - 2.2); dz = -L / 2 + 0.4; }
    var dest = { x: r3(dx), z: r3(dz), wall: wall }, sx = 0, sz = 0;
    for (var i = 0; i < 300; i++) {
      sx = rand(rng, -W / 2 + 2.2, W / 2 - 2.2);
      sz = wall === 'far'
        ? rand(rng, Math.max(-L / 2 + 3, dest.z + 18), Math.min(L / 2 - 3, dest.z + 26))
        : rand(rng, Math.max(-L / 2 + 3.5, dest.z + 13), L / 2 - 3);
      if (Math.hypot(sx - dest.x, sz - dest.z) >= 17.5 && Math.hypot(sx - dest.x, sz - dest.z) <= 26.8) break;
    }
    sx = r3(sx); sz = r3(sz);
    var bearing = Math.atan2(dest.x - sx, -(dest.z - sz)), heading = 0;
    for (var hTry = 0; hTry < 100; hTry++) {
      heading = rng() * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(heading - bearing), Math.cos(heading - bearing))) > 0.65) break;
    }
    var start = { x: sx, z: sz, heading: r3(Math.atan2(Math.sin(heading), Math.cos(heading))) };
    var obstacles = makeObstacles(rng, W, L, start, dest);
    var groundZones = makeGroundZones(rng, W, L, dest, start);
    var extra = makeBuildingsAndSigns(rng, W, L);
    var soundSources = makeSoundSources(rng, W, L, dest, start, groundZones);
    return {
      width: W, length: L, street: { width: W, length: L },
      bounds: { minX: -W / 2, maxX: W / 2, minZ: -L / 2, maxZ: L / 2 },
      start: start, destination: dest, obstacles: obstacles, walls: walls,
      groundZones: groundZones, zones: groundZones, ground: groundZones,
      soundSources: soundSources, sounds: soundSources,
      buildings: extra.buildings, signs: extra.signs
    };
  }

  function validate(l) {
    var W = l.width, L = l.length, i, j, dist = Math.hypot(l.destination.x - l.start.x, l.destination.z - l.start.z);
    if (W < 10 || W > 14 || L < 30 || L > 36 || dist < 16 || dist > 28 || l.obstacles.length < 10) return false;
    if (l.destination.wall === 'left' && Math.abs(l.destination.x + W / 2) > 0.5) return false;
    if (l.destination.wall === 'right' && Math.abs(l.destination.x - W / 2) > 0.5) return false;
    if (l.destination.wall === 'far' && Math.abs(l.destination.z + L / 2) > 0.5) return false;
    for (i = 0; i < l.obstacles.length; i++) {
      var o = l.obstacles[i];
      if (TYPES.indexOf(o.type) < 0 || o.w <= 0 || o.d <= 0 || o.h <= 0) return false;
      if (!obstacleOk(o, l.obstacles.slice(0, i), W, L, l.start, l.destination)) return false;
    }
    for (i = 0; i < MATS.length; i++) {
      var found = false;
      for (j = 0; j < l.groundZones.length; j++) if (l.groundZones[j].material === MATS[i]) found = true;
      if (!found) return false;
    }
    for (i = 0; i < l.groundZones.length; i++) {
      var z = l.groundZones[i];
      if (MATS.indexOf(z.material) < 0 || z.w <= 0 || z.d <= 0) return false;
      if (Math.abs(z.x) + z.w / 2 > W / 2 + 0.002 || Math.abs(z.z) + z.d / 2 > L / 2 + 0.002) return false;
      for (j = 0; j < i; j++) if (overlapArea(z, l.groundZones[j]) > 1e-6) return false;
    }
    return floodFillReaches(l.start, l.destination, l.obstacles, W, L);
  }

  function makeLayout(seed) {
    var num = Number(seed), empty = seed === undefined || seed === null || seed === '';
    var key = empty ? '1' : (isFinite(num) ? String(num) : String(seed)), last = null;
    for (var attempt = 0; attempt < 40; attempt++) {
      last = buildCandidate(mulberry32(hashString('LightsOutStreet:' + key + ':' + attempt)));
      if (validate(last)) return last;
    }
    return last;
  }
  root.LOSLayout = { makeLayout: makeLayout };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.LOSLayout;
})(typeof window !== 'undefined' ? window : globalThis);

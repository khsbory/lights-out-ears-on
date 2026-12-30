/* Canvas-generated textures: wet ground maps, glow/cone gradients, and a saturated neon sign atlas. */
(function (root) {
  'use strict';

  var KR_FONT = '"Noto Sans CJK KR", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function tex(c, repeat) {
    var t = new THREE.CanvasTexture(c);
    if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
    t.needsUpdate = true;
    return t;
  }

  function noiseTexture(fast) {
    var S = fast ? 64 : 128, grid = 16, g = [], r = rng(9917), i, j, k;
    for (i = 0; i < 3 * grid * grid; i++) g.push(r());
    var c = canvas(S, S), ctx = c.getContext('2d'), img = ctx.createImageData(S, S);
    function smp(ch, gx, gy) { return g[ch * grid * grid + (gy % grid) * grid + (gx % grid)]; }
    for (j = 0; j < S; j++) for (i = 0; i < S; i++) {
      var u = (i / S) * grid, v = (j / S) * grid, x0 = Math.floor(u), y0 = Math.floor(v);
      var fx = u - x0, fy = v - y0; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      for (k = 0; k < 3; k++) {
        var a = smp(k, x0, y0), b = smp(k, x0 + 1, y0), d = smp(k, x0, y0 + 1), e = smp(k, x0 + 1, y0 + 1);
        var val = (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
        img.data[(j * S + i) * 4 + k] = Math.max(0, Math.min(255, Math.round(val * 255)));
      }
      img.data[(j * S + i) * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return tex(c, true);
  }

  function glowTexture() {
    var c = canvas(128, 128), ctx = c.getContext('2d');
    var g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.14, 'rgba(255,255,255,0.5)');
    g.addColorStop(0.34, 'rgba(255,255,255,0.16)'); g.addColorStop(0.65, 'rgba(255,255,255,0.025)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    return tex(c, false);
  }

  function coneTexture() {
    var c = canvas(64, 256), ctx = c.getContext('2d');
    var g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, 'rgba(255,255,255,0.8)'); g.addColorStop(0.3, 'rgba(255,255,255,0.32)');
    g.addColorStop(0.75, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 64, 256);
    return tex(c, false);
  }

  function groundTextures(layout, fast) {
    var W = layout.width, L = layout.length, cw = fast ? 256 : 512, ch = fast ? 512 : 1024, r = rng(4242);
    var ca = canvas(cw, ch), cm = canvas(cw, ch), a = ca.getContext('2d'), m = cm.getContext('2d'), i;
    a.fillStyle = '#171c26'; a.fillRect(0, 0, cw, ch);
    m.fillStyle = 'rgb(74,112,128)'; m.fillRect(0, 0, cw, ch);
    var specks = fast ? 3200 : 14000;
    for (i = 0; i < specks; i++) {
      var x = r() * cw, y = r() * ch, s = 0.6 + r() * 1.8;
      if (fast) s *= 0.5;
      a.fillStyle = r() < 0.5 ? 'rgba(6,9,14,0.4)' : 'rgba(70,85,110,0.14)'; a.fillRect(x, y, s, s);
    }
    for (i = 0; i < (fast ? 24 : 60); i++) {
      var dx = r() * cw, dy = r() * ch, dr = 14 + r() * 45;
      var dg = a.createRadialGradient(dx, dy, 0, dx, dy, dr);
      dg.addColorStop(0, 'rgba(7,11,18,0.42)'); dg.addColorStop(1, 'rgba(7,11,18,0)');
      a.fillStyle = dg; a.beginPath(); a.arc(dx, dy, dr, 0, Math.PI * 2); a.fill();
    }
    function mapX(x) { return (x / W + 0.5) * cw; }
    function mapY(z) { return (0.5 - z / L) * ch; }
    a.fillStyle = 'rgba(7,10,16,0.6)';
    a.fillRect(0, 0, mapX(-W / 2 + 0.45), ch); a.fillRect(mapX(W / 2 - 0.45), 0, cw, ch);
    a.fillStyle = 'rgba(110,125,150,0.2)';
    a.fillRect(mapX(-W / 2 + 0.45), 0, 2, ch); a.fillRect(mapX(W / 2 - 0.45), 0, 2, ch);
    var crossZ = layout.soundSources.trafficLight ? layout.soundSources.trafficLight.z : L / 2 - 3;
    for (i = 0; i < 11; i++) {
      var sx = -W / 2 + 1.0 + i * ((W - 2.0) / 11);
      a.fillStyle = 'rgba(160,172,190,0.38)';
      a.fillRect(mapX(sx), mapY(crossZ + 1.1), (W - 2) / 22, (2.2 / L) * ch);
    }
    function blob(ctx, cx, cz, rw, rd, scale, fill, strokeCol) {
      ctx.beginPath();
      for (var k = 0; k <= 22; k++) {
        var th = (k / 22) * Math.PI * 2;
        var rad = scale * (0.86 + 0.1 * Math.sin(th * 3 + rw * 7) + 0.06 * Math.cos(th * 5 + rd * 9));
        var X = mapX(cx + Math.cos(th) * rw * rad), Y = mapY(cz + Math.sin(th) * rd * rad);
        if (k === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
      }
      ctx.closePath();
      if (fill) { ctx.fillStyle = fill; ctx.fill(); }
      if (strokeCol) { ctx.strokeStyle = strokeCol; ctx.lineWidth = 1.4; ctx.stroke(); }
    }
    for (var z = 0; z < layout.groundZones.length; z++) {
      var gz = layout.groundZones[z];
      if (gz.material === 'puddle') {
        blob(a, gz.x, gz.z, gz.w / 2, gz.d / 2, 1.0, '#070d18', 'rgba(80,130,175,0.24)');
        blob(m, gz.x, gz.z, gz.w / 2, gz.d / 2, 1.14, 'rgb(120,150,90)', null);
        blob(m, gz.x, gz.z, gz.w / 2, gz.d / 2, 1.06, 'rgb(185,185,110)', null);
        blob(m, gz.x, gz.z, gz.w / 2, gz.d / 2, 1.0, 'rgb(250,210,140)', null);
      } else if (gz.material === 'grate') {
        var gx0 = mapX(gz.x - gz.w / 2), gx1 = mapX(gz.x + gz.w / 2), gy0 = mapY(gz.z + gz.d / 2), gy1 = mapY(gz.z - gz.d / 2);
        a.fillStyle = '#3a4354'; a.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
        a.fillStyle = '#10141c'; a.fillRect(gx0 + 3, gy0 + 3, gx1 - gx0 - 6, gy1 - gy0 - 6);
        a.fillStyle = '#04060a';
        for (var s = 1; s < 8; s++) a.fillRect(gx0 + 5, gy0 + (gy1 - gy0) * s / 8 - 1.5, gx1 - gx0 - 10, 3);
        m.fillStyle = 'rgb(62,170,200)'; m.fillRect(gx0, gy0, gx1 - gx0, gy1 - gy0);
      } else if (gz.material === 'wood') {
        var wx0 = mapX(gz.x - gz.w / 2), wx1 = mapX(gz.x + gz.w / 2), wy0 = mapY(gz.z + gz.d / 2), wy1 = mapY(gz.z - gz.d / 2);
        a.fillStyle = '#4d3220'; a.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
        a.strokeStyle = '#28190f'; a.lineWidth = 2;
        for (var p = 0; p <= 6; p++) {
          var yy = wy0 + (wy1 - wy0) * p / 6;
          a.beginPath(); a.moveTo(wx0, yy); a.lineTo(wx1, yy); a.stroke();
        }
        m.fillStyle = 'rgb(84,130,120)'; m.fillRect(wx0, wy0, wx1 - wx0, wy1 - wy0);
      }
    }
    var albedo = tex(ca, false), mask = tex(cm, false);
    albedo.wrapS = albedo.wrapT = THREE.ClampToEdgeWrapping;
    mask.wrapS = mask.wrapT = THREE.ClampToEdgeWrapping;
    return { albedo: albedo, mask: mask };
  }

  // Saturated neon lettering: coloured fill + glow, only a thin lighter core stroke.
  function glowText(ctx, text, x, y, font, color, lineW, bs) {
    bs = bs || 1;
    ctx.font = font; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    if (bs < 1) {
      // Fast preset: fillText is far cheaper than blurred strokes in software canvas; keep glow + bright core.
      ctx.shadowColor = color; ctx.fillStyle = color; ctx.shadowBlur = 7;
      ctx.fillText(text, x, y);
      ctx.shadowBlur = 0; ctx.fillText(text, x, y);
      ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = Math.max(1, lineW * 0.2); ctx.strokeText(text, x, y);
      return;
    }
    ctx.shadowColor = color; ctx.strokeStyle = color;
    ctx.shadowBlur = 13 * bs; ctx.lineWidth = lineW * 1.5; ctx.strokeText(text, x, y);
    ctx.shadowBlur = 5 * bs; ctx.lineWidth = lineW; ctx.strokeText(text, x, y);
    ctx.shadowBlur = 0; ctx.fillStyle = color; ctx.fillText(text, x, y);
    ctx.strokeStyle = 'rgba(255,255,255,0.42)'; ctx.lineWidth = Math.max(1, lineW * 0.2); ctx.strokeText(text, x, y);
  }

  function neonPass(ctx, color, width, bs) {
    bs = bs || 1;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.shadowColor = color; ctx.strokeStyle = color;
    if (bs < 1) {
      ctx.shadowBlur = 7; ctx.lineWidth = width * 1.3; ctx.stroke();
      ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = width * 0.3; ctx.stroke();
      return;
    }
    ctx.shadowBlur = 14 * bs; ctx.lineWidth = width * 1.4; ctx.stroke();
    ctx.shadowBlur = 5 * bs; ctx.lineWidth = width; ctx.stroke();
    ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = width * 0.26; ctx.stroke();
  }

  function createNeonAtlas(fast) {
    var LS = 1024, S = fast ? 512 : LS, bs = fast ? 0.28 : 1;
    var c = canvas(S, S), ctx = c.getContext('2d'), cells = [];
    if (fast) ctx.scale(S / LS, S / LS);
    ctx.fillStyle = '#03050a'; ctx.fillRect(0, 0, LS, LS);
    var PAL = ['#ff2e88', '#00e5ff', '#ffb52e', '#9d5cff', '#3dff88', '#ff4a3d', '#ffe066', '#3d8bff'];

    function panel(x, y, w, h, color, kind) {
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = '#04060d'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#1c2438'; ctx.lineWidth = 2; ctx.strokeRect(3, 3, w - 6, h - 6);
      ctx.strokeStyle = color; ctx.lineWidth = 2.5; ctx.shadowColor = color; ctx.shadowBlur = fast ? 2 : 7;
      ctx.strokeRect(9, 9, w - 18, h - 18); ctx.shadowBlur = 0;
      ctx.restore();
      cells.push({ u0: x / LS, v0: 1 - (y + h) / LS, u1: (x + w) / LS, v1: 1 - y / LS, aspect: w / h, color: color, kind: kind });
      return { cx: x + w / 2, cy: y + h / 2, w: w, h: h, color: color };
    }

    // 16 horizontal signs (256x128). All Korean words use system sans-serif fillText and exact spelling.
    var horiz = [
      { t: 'CAFE', c: 0, size: 58 }, { t: '카페', c: 2, kr: true, size: 64 }, { t: '호텔', c: 7, kr: true, size: 64 },
      { t: '라면', c: 5, kr: true, size: 64 }, { t: '편의점', c: 4, kr: true, size: 50 }, { t: '노래', c: 0, kr: true, size: 64 },
      { t: 'OPEN', c: 1, size: 56 }, { t: 'BAR', c: 2, kind: 'bar', size: 60 }, { t: '24H', c: 4, size: 58 },
      { t: 'HOTEL', c: 7, size: 50 }, { t: 'JAZZ', c: 3, size: 58 }, { kind: 'cross', c: 4 },
      { t: 'BEER', c: 6, kind: 'beer', size: 50 }, { kind: 'arrows', c: 1 }, { t: 'RAMEN', c: 5, size: 50 }, { t: 'CLUB', c: 3, size: 56 }
    ];
    for (var i = 0; i < 16; i++) {
      var spec = horiz[i], col = PAL[spec.c], info = panel((i % 4) * 256, Math.floor(i / 4) * 128, 256, 128, col, 'h');
      ctx.save();
      if (spec.kind === 'bar') {
        glowText(ctx, 'BAR', info.cx + 40, info.cy, 'bold ' + spec.size + 'px sans-serif', col, 7, bs);
        ctx.beginPath(); ctx.moveTo(info.cx - 96, info.cy - 28); ctx.lineTo(info.cx - 50, info.cy - 28); ctx.lineTo(info.cx - 73, info.cy - 4); ctx.closePath();
        ctx.moveTo(info.cx - 73, info.cy - 4); ctx.lineTo(info.cx - 73, info.cy + 30); ctx.moveTo(info.cx - 88, info.cy + 30); ctx.lineTo(info.cx - 58, info.cy + 30);
        neonPass(ctx, '#ff2e88', 4, bs);
      } else if (spec.kind === 'cross') {
        ctx.beginPath(); ctx.rect(info.cx - 24, info.cy - 38, 48, 76); ctx.rect(info.cx - 38, info.cy - 24, 76, 48);
        neonPass(ctx, '#3dff88', 5, bs);
      } else if (spec.kind === 'beer') {
        glowText(ctx, 'BEER', info.cx + 24, info.cy, 'bold ' + spec.size + 'px sans-serif', col, 6, bs);
        ctx.beginPath(); ctx.rect(info.cx - 96, info.cy - 24, 36, 52); ctx.moveTo(info.cx - 60, info.cy - 12); ctx.lineTo(info.cx - 46, info.cy - 12); ctx.lineTo(info.cx - 46, info.cy + 16); ctx.lineTo(info.cx - 60, info.cy + 16);
        neonPass(ctx, '#ffe066', 4, bs);
      } else if (spec.kind === 'arrows') {
        for (var a = 0; a < 3; a++) {
          var ax = info.cx - 70 + a * 52;
          ctx.beginPath(); ctx.moveTo(ax - 18, info.cy - 28); ctx.lineTo(ax + 16, info.cy); ctx.lineTo(ax - 18, info.cy + 28);
          neonPass(ctx, a % 2 ? '#ff2e88' : '#00e5ff', 6, bs);
        }
      } else {
        var font = 'bold ' + spec.size + 'px ' + (spec.kr ? KR_FONT : 'sans-serif');
        glowText(ctx, spec.t, info.cx, info.cy + 2, font, col, spec.kr ? 6 : 7, bs);
      }
      ctx.restore();
    }

    // 16 vertical blade signs (128x256): Latin stacked letters and correctly stacked Korean syllables.
    var vLatin = ['CAFE', 'HOTEL', 'BAR', 'MOTEL', 'OPEN', '24H', 'CLUB', 'JAZZ'];
    var vKorean = [['카페', 2], ['호텔', 7], ['노래', 1], ['라면', 5], ['편의점', 4], ['카페', 0], ['노래', 3], ['호텔', 2]];
    for (var v = 0; v < 16; v++) {
      var isKr = v >= 8, vcol = PAL[isKr ? vKorean[v - 8][1] : (v * 3 + 1) % PAL.length];
      var vi = panel((v % 8) * 128, 512 + Math.floor(v / 8) * 256, 128, 256, vcol, 'v');
      ctx.save();
      if (!isKr) {
        var label = vLatin[v], n = label.length;
        for (var L = 0; L < n; L++) {
          glowText(ctx, label[L], vi.cx, vi.cy - (n - 1) * 21 + L * 42, 'bold 34px sans-serif', vcol, 5, bs);
        }
      } else {
        var word = vKorean[v - 8][0], chars = word.split(''), cn = chars.length, stepY = cn > 2 ? 56 : 70, sz = cn > 2 ? 42 : 50;
        for (var q = 0; q < cn; q++) {
          glowText(ctx, chars[q], vi.cx, vi.cy - (cn - 1) * stepY / 2 + q * stepY, 'bold ' + sz + 'px ' + KR_FONT, vcol, 5, bs);
        }
      }
      ctx.restore();
    }
    var t = tex(c, false);
    t.encoding = THREE.sRGBEncoding;
    t.anisotropy = fast ? 1 : 4;
    return { texture: t, cells: cells, palette: PAL };
  }

  root.LOSTextures = {
    noise: noiseTexture,
    glow: glowTexture,
    cone: coneTexture,
    ground: groundTextures,
    neonAtlas: createNeonAtlas,
    palette: ['#ff2e88', '#00e5ff', '#ffb52e', '#9d5cff', '#3dff88', '#ff4a3d', '#ffe066', '#3d8bff']
  };
})(window);

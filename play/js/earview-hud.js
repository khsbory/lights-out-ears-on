/* Sound view ear field: strong solid half-ellipse glows from screen edges and large L / R letters. */
(function (root) {
  'use strict';

  var FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function drawSolidGlow(ctx, W, H, isLeft, data) {
    var wPx = W * clamp(data.w !== undefined ? data.w : 0.14, 0.04, 0.24);
    var hPx = H * clamp(data.h !== undefined ? data.h : 0.575, 0.25, 0.90);
    var alpha = clamp(data.bright !== undefined ? data.bright : 0.485, 0.12, 0.85);
    var dir = isLeft ? 1 : -1, edgeX = isLeft ? 0 : W;

    ctx.save();
    ctx.translate(edgeX, H * 0.5);
    ctx.scale(dir * wPx, hPx * 0.5);
    var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, 'rgba(255,202,96,' + alpha.toFixed(4) + ')');
    g.addColorStop(0.52, 'rgba(255,190,74,' + (alpha * 0.94).toFixed(4) + ')');
    g.addColorStop(0.80, 'rgba(255,176,56,' + (alpha * 0.46).toFixed(4) + ')');
    g.addColorStop(1, 'rgba(255,168,48,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.arc(0, 0, 1, -Math.PI / 2, Math.PI / 2, false);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawLetter(ctx, ch, x, y, fontPx, k) {
    var alpha = 0.26 + 0.70 * k;
    ctx.font = '800 ' + Math.round(fontPx) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(0,0,0,' + (0.12 + 0.62 * k).toFixed(4) + ')';
    ctx.lineWidth = fontPx * 0.13;
    ctx.strokeText(ch, x, y);
    ctx.fillStyle = 'rgba(255,246,224,' + alpha.toFixed(4) + ')';
    ctx.fillText(ch, x, y);
  }

  function drawEars(ctx, W, H, ears) {
    if (!ears) return;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    drawSolidGlow(ctx, W, H, true, ears.left);
    drawSolidGlow(ctx, W, H, false, ears.right);

    var kl = clamp(ears.left.k !== undefined ? ears.left.k : 0.5, 0, 1);
    var kr = clamp(ears.right.k !== undefined ? ears.right.k : 1 - kl, 0, 1);
    var basePx = Math.min(150, W * 0.24, H * 0.139);
    var lx = Math.max(basePx * 0.56, W * 0.065);
    drawLetter(ctx, 'L', lx, H * 0.5, basePx * (0.74 + 0.26 * kl), kl);
    drawLetter(ctx, 'R', W - lx, H * 0.5, basePx * (0.74 + 0.26 * kr), kr);
    ctx.restore();
  }

  root.LOSEarHud = { drawEars: drawEars, clamp: clamp };
})(typeof window !== 'undefined' ? window : globalThis);

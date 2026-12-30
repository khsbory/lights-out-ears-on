/* Held-key and hold-to-move touch input for Lights Out Street. */
(function (root) {
  'use strict';

  function mapKey(e) {
    var c = e.code || '', k = e.key || '';
    if (c === 'ArrowUp' || c === 'KeyW' || k === 'ArrowUp' || k === 'w' || k === 'W') return 'forward';
    if (c === 'ArrowDown' || c === 'KeyS' || k === 'ArrowDown' || k === 's' || k === 'S') return 'back';
    if (c === 'ArrowLeft' || c === 'KeyA' || k === 'ArrowLeft' || k === 'a' || k === 'A') return 'left';
    if (c === 'ArrowRight' || c === 'KeyD' || k === 'ArrowRight' || k === 'd' || k === 'D') return 'right';
    if (c === 'Space' || k === ' ' || k === 'Spacebar') return 'space';
    if (c === 'Enter' || k === 'Enter') return 'enter';
    return null;
  }

  // Buttons and links keep native Enter / Space activation (never hijack them).
  function isNativeActivatorTarget(el) {
    if (!el || typeof el.closest !== 'function') return false;
    var hit = el.closest('button, a, [role="button"], input, select, textarea, summary');
    return !!hit && !hit.disabled;
  }

  function attach(opts) {
    var player = opts.player, keysDown = {}, touchHeld = {};

    function refresh() {
      for (var k in player.input) player.input[k] = !!(keysDown[k] || touchHeld[k]);
    }
    function clear() {
      keysDown = {}; touchHeld = {}; refresh();
      var btns = document.querySelectorAll('.tc-btn.held');
      for (var i = 0; i < btns.length; i++) btns[i].classList.remove('held');
    }

    window.addEventListener('keydown', function (e) {
      if (opts.onResumeAudio) opts.onResumeAudio();
      var a = mapKey(e);
      if (!a) return;
      if (a === 'enter' || a === 'space') {
        if (isNativeActivatorTarget(e.target)) return; // browser fires click on the focused button/link
        e.preventDefault();
        if (!e.repeat) {
          if (a === 'enter' && opts.onEnter) opts.onEnter();
          if (a === 'space' && opts.onSpace) opts.onSpace();
        }
        return;
      }
      // Movement and arrow keys: always prevent page scrolling and drive player input.
      e.preventDefault();
      keysDown[a] = true; refresh();
    });
    window.addEventListener('keyup', function (e) {
      var a = mapKey(e);
      if (a && (a === 'forward' || a === 'back' || a === 'left' || a === 'right')) { keysDown[a] = false; refresh(); }
    });
    window.addEventListener('blur', clear);
    window.addEventListener('pointerdown', function () { if (opts.onResumeAudio) opts.onResumeAudio(); });
    window.addEventListener('pointerup', function (e) {
      var onBtn = e.target && e.target.closest && e.target.closest('.tc-btn');
      if (!onBtn && (touchHeld.forward || touchHeld.back || touchHeld.left || touchHeld.right)) {
        touchHeld.forward = touchHeld.back = touchHeld.left = touchHeld.right = false;
        refresh();
      }
    });
    window.addEventListener('pointercancel', function () {
      touchHeld.forward = touchHeld.back = touchHeld.left = touchHeld.right = false;
      refresh();
    });

    document.querySelectorAll('.tc-btn[data-act]').forEach(function (btn) {
      var act = btn.getAttribute('data-act');
      function press(e) {
        if (e && e.preventDefault) e.preventDefault();
        touchHeld[act] = true; refresh(); btn.classList.add('held');
        if (opts.onResumeAudio) opts.onResumeAudio();
        if (root.PointerEvent && e && e.pointerId !== undefined) {
          try { btn.setPointerCapture(e.pointerId); } catch (err) {}
        }
      }
      function release() { touchHeld[act] = false; refresh(); btn.classList.remove('held'); }
      function preventTouchClick(e) { e.preventDefault(); }
      if (root.PointerEvent) {
        btn.addEventListener('pointerdown', press);
        btn.addEventListener('pointerup', release);
        btn.addEventListener('pointercancel', release);
        btn.addEventListener('lostpointercapture', release);
        btn.addEventListener('touchend', preventTouchClick, { passive: false });
      } else {
        btn.addEventListener('touchstart', press, { passive: false });
        btn.addEventListener('touchend', release);
        btn.addEventListener('touchcancel', release);
        btn.addEventListener('mousedown', press);
        btn.addEventListener('mouseup', release);
        btn.addEventListener('mouseleave', release);
        btn.addEventListener('touchend', preventTouchClick, { passive: false });
      }
      btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    });

    var giveup = document.getElementById('tc-giveup');
    if (giveup) giveup.addEventListener('click', function () { if (opts.onSpace) opts.onSpace(); });

    return { clear: clear, refresh: refresh };
  }

  root.LOSInput = { attach: attach };
})(typeof window !== 'undefined' ? window : globalThis);

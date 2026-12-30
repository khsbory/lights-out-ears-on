/* Overhead reveal markers: cyan start rings, warm gold door rings, red bump / green avoid rings, labels
   and per-label leader lines in label colour. */
(function (root) {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var STROKES = { start: '#68dcee', door: '#ecae44', bumped: '#ee4452', avoided: '#28de7c' };

  function create(opts) {
    var labelLayer = opts.labelLayer, t = opts.t, layout = opts.layout, sparks = opts.sparks || null;
    var video = !!opts.video;
    var root3d = new THREE.Group();
    opts.group.add(root3d);
    var events = [], labels = [], allRings = [], disposables = [], doorPulseRing = null;

    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '100%'); svg.setAttribute('height', '100%');
    svg.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;overflow:hidden;pointer-events:none;';
    labelLayer.appendChild(svg);

    function track(obj) {
      root3d.add(obj);
      obj.traverse(function (o) {
        if (o.geometry) disposables.push(o.geometry);
        if (o.material) disposables.push(o.material);
      });
      return obj;
    }
    function flatRing(x, z, r, thickness, colorArr, opacity, renderOrder) {
      var g = new THREE.RingGeometry(Math.max(0.05, r - thickness / 2), r + thickness / 2, 64);
      var m = new THREE.MeshBasicMaterial({
        color: new THREE.Color(colorArr[0], colorArr[1], colorArr[2]), side: THREE.DoubleSide,
        transparent: true, opacity: opacity === undefined ? 1 : opacity, depthWrite: false, depthTest: false, fog: false
      });
      var mesh = new THREE.Mesh(g, m);
      mesh.rotation.x = -Math.PI / 2; mesh.position.set(x, 0.12, z); mesh.renderOrder = renderOrder || 14;
      return mesh;
    }
    function outlineBox(x, z, w, h, d, colorArr) {
      var bg = new THREE.BoxGeometry(w, h, d), g = new THREE.EdgesGeometry(bg);
      bg.dispose();
      var m = new THREE.LineBasicMaterial({
        color: new THREE.Color(colorArr[0], colorArr[1], colorArr[2]),
        depthTest: false, depthWrite: false, transparent: true, fog: false
      });
      var l = new THREE.LineSegments(g, m);
      l.position.set(x, h / 2 + 0.03, z); l.renderOrder = 13;
      return l;
    }
    function pushLabel(text, cls, kind, ringIdx, priority, visible) {
      var el = document.createElement('div');
      el.className = 'reveal-label ' + cls;
      el.textContent = text;
      el.setAttribute('data-kind', kind);
      el.style.display = visible ? 'block' : 'none';
      labelLayer.appendChild(el);
      var line = document.createElementNS(SVG_NS, 'line');
      line.setAttribute('stroke', STROKES[cls] || '#ffffff');
      line.setAttribute('stroke-width', video ? '3' : '2');
      line.setAttribute('stroke-linecap', 'round');
      line.setAttribute('stroke-opacity', '0.92');
      line.style.display = 'none';
      svg.appendChild(line);
      labels.push({ el: el, line: line, ringIdx: ringIdx, visible: !!visible, priority: priority, appliedFs: 0, lw: 0, lh: 0 });
      return labels[labels.length - 1];
    }

    var st = layout.start, dest = layout.destination, startGroup = new THREE.Group();
    startGroup.add(flatRing(st.x, st.z, video ? 1.08 : 0.66, video ? 0.22 : 0.14, [0.12, 1.0, 1.25], 1, 14));
    startGroup.add(flatRing(st.x, st.z, video ? 0.52 : 0.32, video ? 0.14 : 0.09, [0.2, 1.05, 1.25], 0.9, 14));
    track(startGroup);
    var startRingIdx = allRings.length;
    allRings.push({ x: st.x, z: st.z, r: video ? 1.19 : 0.73 });
    pushLabel(t('markerStart'), 'start', 'start', startRingIdx, 1, true);

    var doorGroup = new THREE.Group();
    doorGroup.add(flatRing(dest.x, dest.z, video ? 1.12 : 0.68, video ? 0.22 : 0.15, [1.12, 0.5, 0.06], 1, 14));
    doorPulseRing = flatRing(dest.x, dest.z, video ? 1.72 : 1.02, video ? 0.13 : 0.09, [1.05, 0.48, 0.06], 0.85, 14);
    doorGroup.add(doorPulseRing);
    track(doorGroup);
    var doorRingIdx = allRings.length;
    allRings.push({ x: dest.x, z: dest.z, r: video ? 1.88 : 1.12 });
    pushLabel(t('markerDoor'), 'door', 'door', doorRingIdx, 1, true);

    function emitRedBurst(ox, oz, r) {
      if (!sparks) return;
      for (var i = 0; i < 10; i++) {
        var a = (i / 10) * Math.PI * 2 + Math.random() * 0.3, sp = 1.2 + Math.random() * 2.0, up = 0.5 + Math.random() * 1.6;
        sparks.emit(ox + Math.cos(a) * r * 0.35, 0.3, oz + Math.sin(a) * r * 0.35, Math.cos(a) * sp, up, Math.sin(a) * sp,
          1.2, 0.12, 0.08, 0.2 + Math.random() * 0.15, 0.09 + Math.random() * 0.04, 8);
      }
    }

    function addBump(item, triggerFrac, withLabel) {
      var o = item.obj, ox = o.x, oz = o.z, w = o.w || 0.5, d = o.d || 0.5, h = Math.min(2.2, Math.max(0.45, o.h || 0.8));
      var r = (Math.max(w, d) * 0.62 + 0.42) * (video ? 1.45 : 1), g = new THREE.Group();
      var ring = flatRing(ox, oz, r, video ? 0.24 : 0.15, [1.12, 0.05, 0.04], 1, 15);
      g.add(ring);
      g.add(outlineBox(ox, oz, w + 0.12, h + 0.06, d + 0.12, [1.15, 0.06, 0.05]));
      g.visible = false; track(g);

      var burstRing = flatRing(ox, oz, 1.0, video ? 0.12 : 0.08, [1.15, 0.08, 0.06], 0.8, 16);
      burstRing.position.y = 0.14; burstRing.visible = false; track(burstRing);

      var rIdx = allRings.length;
      allRings.push({ x: ox, z: oz, r: r + (video ? 0.14 : 0.09) });
      var ev = { kind: 'bumped', group: g, ring: ring, labelEl: null, labelInfo: null, shown: false, triggeredAt: 0,
        triggerFrac: triggerFrac || 0, burstRing: burstRing, r: r, ox: ox, oz: oz };
      events.push(ev);
      if (withLabel !== false) {
        ev.labelEl = pushLabel(video ? t('tagBump') : (t('tagBumped') + ': ' + item.name), 'bumped', 'bumped', rIdx, 2, false).el;
        ev.labelInfo = labels[labels.length - 1];
      }
    }

    function addAvoid(item, triggerFrac) {
      var o = item.obj, ox = o.x, oz = o.z, w = o.w || 0.5, d = o.d || 0.5, h = Math.min(2.2, Math.max(0.4, o.h || 0.8));
      var r = (Math.max(w, d) * 0.62 + 0.34) * (video ? 1.35 : 1), g = new THREE.Group();
      g.add(flatRing(ox, oz, r, video ? 0.2 : 0.14, [0.06, 1.08, 0.14], 1, 14));
      var outerR = r + (video ? 0.32 : 0.22);
      g.add(flatRing(ox, oz, outerR, video ? 0.12 : 0.08, [0.06, 1.0, 0.14], 0.8, 14));
      g.add(outlineBox(ox, oz, w + 0.08, h + 0.05, d + 0.08, [0.08, 1.12, 0.16]));
      g.visible = false; track(g);
      var rIdx = allRings.length;
      allRings.push({ x: ox, z: oz, r: outerR + (video ? 0.07 : 0.05) });
      var ev = { kind: 'avoided', group: g, ring: null, labelEl: null, labelInfo: null, shown: false, triggeredAt: 0, triggerFrac: triggerFrac || 0 };
      events.push(ev);
      if (!video) {
        ev.labelEl = pushLabel(t('tagAvoided') + ': ' + item.name, 'avoided', 'avoided', rIdx, 3, false).el;
        ev.labelInfo = labels[labels.length - 1];
      }
    }

    function showEvent(ev, elapsedSec, reduced) {
      if (ev.shown) return;
      ev.shown = true; ev.triggeredAt = elapsedSec;
      ev.group.visible = true;
      if (ev.labelEl) { ev.labelEl.style.display = 'block'; if (ev.labelInfo) ev.labelInfo.visible = true; }
      if (ev.kind === 'bumped') {
        if (!reduced) emitRedBurst(ev.ox, ev.oz, ev.r);
        ev.burstRing.visible = !reduced;
      }
    }

    function update(progress, elapsedSec, reduced, pulseDoor) {
      for (var i = 0; i < events.length; i++) {
        var ev = events[i];
        if (!ev.shown && (reduced || progress >= ev.triggerFrac - 1e-5 || progress >= 1)) showEvent(ev, elapsedSec, reduced);
        if (!ev.shown || ev.kind !== 'bumped') continue;
        if (reduced) {
          ev.ring.material.opacity = 1; ev.ring.scale.set(1, 1, 1); ev.burstRing.visible = false;
          continue;
        }
        var age = Math.max(0, elapsedSec - ev.triggeredAt);
        if (age < 1.2) {
          var pulse = Math.max(0, 1 - age / 1.2);
          ev.ring.material.opacity = 1 - 0.2 * pulse * (0.5 + 0.5 * Math.sin(age * 20));
          ev.ring.scale.set(1 + 0.04 * pulse, 1 + 0.04 * pulse, 1);
        } else { ev.ring.material.opacity = 1; ev.ring.scale.set(1, 1, 1); }
        if (age < 0.45) {
          var k = age / 0.45, rs = ev.r * (0.7 + (1 - Math.pow(1 - k, 3)) * 1.2);
          ev.burstRing.visible = true; ev.burstRing.scale.set(rs, rs, 1);
          ev.burstRing.material.opacity = 0.8 * Math.pow(1 - k, 1.3);
        } else ev.burstRing.visible = false;
      }
      if (pulseDoor && !reduced) {
        var p = 0.5 + 0.5 * Math.sin(elapsedSec * 4.2), ds = 1 + 0.1 * p;
        doorPulseRing.scale.set(ds, ds, 1); doorPulseRing.material.opacity = 0.55 + 0.4 * p;
      } else {
        doorPulseRing.scale.set(1.06, 1.06, 1); doorPulseRing.material.opacity = 0.85;
      }
    }

    function layoutLabels(camera, avoidRect, boundsRect, avoidData) {
      if (!root.LOSRevealLabels) return;
      root.LOSRevealLabels.layout(labels, camera, {
        video: video, layout: layout, avoidRect: avoidRect, boundsRect: boundsRect, avoidData: avoidData, allRings: allRings
      });
    }

    function dispose() {
      if (root3d.parent) root3d.parent.remove(root3d);
      for (var i = 0; i < disposables.length; i++) { try { disposables[i].dispose(); } catch (e) { /* ignore */ } }
      disposables = [];
      if (svg && svg.parentNode) svg.parentNode.removeChild(svg);
      for (var j = 0; j < labels.length; j++) if (labels[j].el.parentNode) labels[j].el.parentNode.removeChild(labels[j].el);
      labels = []; events = []; allRings = [];
    }

    return { addBump: addBump, addAvoid: addAvoid, update: update, layoutLabels: layoutLabels, dispose: dispose, events: events };
  }

  root.LOSRevealMarkers = { create: create };
})(typeof window !== 'undefined' ? window : globalThis);

/* Round statistics, localised result card, one-sentence summary and aria-live announcements. */
(function (root) {
  'use strict';

  var TYPE_KEYS = {
    crate: 'nameCrate', bicycle: 'nameBicycle', bollard: 'nameBollard', bin: 'nameBin',
    wall: 'nameWall', 'vending machine': 'nameVending', 'traffic light': 'nameTraffic'
  };

  function t(k) { return root.LOSI18n ? root.LOSI18n.t(k) : k; }
  function $(id) { return document.getElementById(id); }

  function nameFor(type, key) {
    if (key === 'vending' || type === 'vending machine') return t('nameVending');
    if (key === 'trafficLight' || type === 'traffic light') return t('nameTraffic');
    var k = TYPE_KEYS[type];
    return k ? t(k) : String(type || t('nameWall'));
  }

  function specialBox(layout, kind) {
    var ss = layout.soundSources || {};
    if (kind === 'vending' && ss.vending) {
      var v = ss.vending, mx = v.x + (v.x > 0 ? -0.12 : 0.12);
      return { x: mx, z: v.z, w: 0.72, d: 0.98, h: 1.9, type: 'vending machine' };
    }
    if (ss.trafficLight) {
      var tl = ss.trafficLight;
      return { x: tl.x, z: tl.z, w: 0.34, d: 0.34, h: 0.4, type: 'traffic light' };
    }
    return { x: 0, z: 0, w: 0.5, d: 0.5, h: 0.5 };
  }

  function objectKey(item, fallback) {
    if (item.index !== undefined && item.index >= 0) return 'obs:' + item.index;
    if (item.key === 'vending' || item.type === 'vending machine') return 'key:vending';
    if (item.key === 'trafficLight' || item.type === 'traffic light') return 'key:trafficLight';
    if (item.key && String(item.key).indexOf('wall:') === 0) {
      return item.key + '@' + Math.round((item.x || 0) * 1.5) + ':' + Math.round((item.z || 0) * 1.5);
    }
    return item.key ? 'key:' + item.key : 'other:' + fallback;
  }

  function bumpObjFor(layout, b) {
    if (b.index >= 0 && layout.obstacles[b.index]) return layout.obstacles[b.index];
    if (b.key === 'vending' || b.type === 'vending machine') return specialBox(layout, 'vending');
    if (b.key === 'trafficLight' || b.type === 'traffic light') return specialBox(layout, 'trafficLight');
    return { x: b.x, z: b.z, w: 0.45, d: 0.45, h: 0.5, isWall: true };
  }

  function uniqueNames(items) {
    var out = [];
    for (var i = 0; i < items.length; i++) if (out.indexOf(items[i].name) < 0) out.push(items[i].name);
    return out;
  }

  function computeStats(rec, layout, info) {
    info = info || {};
    var path = rec.path || [], last = path.length ? path[path.length - 1] : null;
    var start = path.length ? { x: path[0].x, z: path[0].z } : { x: layout.start.x, z: layout.start.z };
    var endX = info.finalX !== undefined ? info.finalX : (last ? last.x : start.x);
    var endZ = info.finalZ !== undefined ? info.finalZ : (last ? last.z : start.z);
    var len = 0;
    for (var i = 1; i < path.length; i++) len += Math.hypot(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z);
    if (last) len += Math.hypot(endX - last.x, endZ - last.z);
    var straight = Math.hypot(endX - start.x, endZ - start.z);

    var rawBumps = rec.bumps || [], bumpsById = {}, bumpItems = [], bumpedIds = {};
    for (var b = 0; b < rawBumps.length; b++) {
      var br = rawBumps[b], id = objectKey(br, 'b' + b);
      bumpedIds[id] = true;
      if (bumpsById[id]) { bumpsById[id].count++; continue; }
      var item = {
        id: id, obj: bumpObjFor(layout, br), type: br.type, key: br.key,
        name: nameFor(br.type, br.key), t: br.t !== undefined ? br.t : (br.time || 0),
        x: br.x, z: br.z, count: 1
      };
      bumpsById[id] = item; bumpItems.push(item);
    }

    var nearItems = [], seenNear = {};
    function addNear(list) {
      for (var i = 0; i < (list || []).length; i++) {
        var p = list[i], id = objectKey(p, 'n' + i + ':' + nearItems.length);
        if (bumpedIds[id] || seenNear[id]) continue;
        if (p.minDistance !== undefined && p.minDistance > 1.0) continue;
        var obj = (p.obstacle && typeof p.obstacle === 'object') ? p.obstacle : specialBox(layout, p.key === 'vending' ? 'vending' : 'trafficLight');
        seenNear[id] = true;
        nearItems.push({
          id: id, obj: obj, type: p.type, key: p.key,
          name: nameFor(p.type, p.key), t: p.t !== undefined ? p.t : (p.time || 0), x: p.x, z: p.z
        });
      }
    }
    addNear(rec.passed); addNear(rec.specialPassed);

    var elapsed = info.elapsed !== undefined ? info.elapsed : (rec.elapsed || 0);
    var arrived = !!info.arrived, reason = info.reason || 'time';
    var bNames = uniqueNames(bumpItems), nNames = uniqueNames(nearItems);
    var bumpCount = rawBumps.length, nearCount = nearItems.length;
    var doorWas = Math.hypot(layout.destination.x - layout.start.x, layout.destination.z - layout.start.z);
    var stillToGo = Math.hypot(endX - layout.destination.x, endZ - layout.destination.z);
    var doorWasStr = doorWas.toFixed(2), stillStr = stillToGo.toFixed(2);
    var sec = Math.round(elapsed);
    var lang = root.LOSI18n ? root.LOSI18n.lang : 'en';
    var doorLabel = t('labelDoorWas'), stillLabel = t('labelStillToGo'), summary;
    if (lang === 'ko') {
      var leadKo = arrived ? '카페에 도착했습니다' : (reason === 'time' ? '시간이 초과되어 카페에 도착하지 못했습니다' : '포기하여 카페에 도착하지 못했습니다');
      summary = Math.round(elapsed) + '초 동안 ' + Math.round(len) + 'm를 걸었고 ' + leadKo +
        '. 부딪힘은 ' + bumpCount + '회' + (bNames.length ? '(' + bNames.join(', ') + ')' : '') +
        ', 가까이 피한 장애물은 ' + nearCount + '회' + (nNames.length ? '(' + nNames.join(', ') + ')' : '') + '입니다. ' +
        doorLabel + ' ' + doorWasStr + ' m' + (arrived ? '.' : ', ' + stillLabel + ' ' + stillStr + ' m.');
    } else {
      var leadEn = arrived ? 'You arrived at the cafe' : (reason === 'time' ? 'You did not arrive at the cafe because time ran out' : 'You did not arrive at the cafe because you gave up');
      summary = leadEn + ' after ' + sec + (sec === 1 ? ' second' : ' seconds') + ', walking ' + Math.round(len) + ' meters, with ' +
        bumpCount + (bumpCount === 1 ? ' bump' : ' bumps') +
        (bNames.length ? ' (' + bNames.join(', ') + ')' : '') + ' and ' + nearCount + (nearCount === 1 ? ' near miss' : ' near misses') +
        (nNames.length ? ' (' + nNames.join(', ') + ')' : '') + '. ' +
        doorLabel + ' ' + doorWasStr + ' m from the start' + (arrived ? '.' : '. ' + stillLabel + ' ' + stillStr + ' m.');
    }

    return {
      pathLength: len, straightDistance: straight, doorWas: doorWas, stillToGo: stillToGo,
      bumpCount: bumpCount, nearCount: nearCount,
      bumpItems: bumpItems, nearItems: nearItems, bumpNames: bNames, nearNames: nNames,
      endX: endX, endZ: endZ, summary: summary
    };
  }

  function populate(stats, info) {
    var arrived = !!info.arrived, reason = info.reason || 'time', elapsed = info.elapsed || 0;
    $('result-title').textContent = arrived ? t('arrivedTitle') : t('notArrivedTitle');
    $('result-arrived').textContent = arrived ? t('yes') : t('no');
    $('result-time').textContent = elapsed.toFixed(2) + ' s';
    $('result-length').textContent = stats.pathLength.toFixed(2) + ' m';
    $('result-straight').textContent = stats.doorWas.toFixed(2) + ' m';
    var stillRow = $('result-still-row');
    if (stillRow) stillRow.style.display = arrived ? 'none' : '';
    if ($('result-still')) $('result-still').textContent = stats.stillToGo.toFixed(2) + ' m';
    $('result-bumps').textContent = String(stats.bumpCount);
    $('result-bump-names').textContent = stats.bumpNames.length ? '(' + stats.bumpNames.join(', ') + ')' : '(' + t('none') + ')';
    $('result-near').textContent = String(stats.nearCount);
    $('result-near-names').textContent = stats.nearNames.length ? '(' + stats.nearNames.join(', ') + ')' : '(' + t('none') + ')';
    $('result-reason').textContent = t(reason === 'arrived' ? 'reasonArrived' : reason === 'gaveup' ? 'reasonGaveUp' : 'reasonTime');
    $('result-summary').textContent = stats.summary;
    $('result-bumps').setAttribute('data-names', stats.bumpNames.join(', '));
    $('result-near').setAttribute('data-names', stats.nearNames.join(', '));
    var panel = $('result-panel');
    panel.setAttribute('data-summary', stats.summary);
    panel.setAttribute('data-path-length', stats.pathLength.toFixed(2));
    panel.setAttribute('data-straight-distance', stats.straightDistance.toFixed(2));
    panel.setAttribute('data-door-was', stats.doorWas.toFixed(2));
    if (arrived) panel.removeAttribute('data-still-to-go');
    else panel.setAttribute('data-still-to-go', stats.stillToGo.toFixed(2));
  }

  var liveTimer = null, token = 0;

  function setLive(text) {
    var el = $('live-region');
    if (!el) return;
    if (el.textContent === text) {
      el.textContent = '';
      setTimeout(function () { if (el.textContent === '') el.textContent = text; }, 30);
    } else el.textContent = text;
  }

  function announceSequence(texts, gapMs) {
    token++;
    var myToken = token;
    if (liveTimer) { clearTimeout(liveTimer); liveTimer = null; }
    if (!texts || !texts.length) return;
    setLive(texts[0]);
    if (texts.length > 1) {
      liveTimer = setTimeout(function () {
        if (myToken !== token) return;
        setLive(texts[1]);
      }, gapMs || 1300);
    }
  }

  root.LOSResultUI = {
    computeStats: computeStats,
    populate: populate,
    nameFor: nameFor,
    announceSequence: announceSequence
  };
})(typeof window !== 'undefined' ? window : globalThis);

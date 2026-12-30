(function (root) {
  'use strict';

  var strings = {
    en: {
      title: 'Lights Out, Ears On',
      start: 'Start',
      eyebrow: 'NEON ALLEY · AFTER RAIN',
      tagline: 'The lights will go out. Find the cafe door by ear.',
      titleBlackoutNote: 'Headphones on. The screen will go black a few seconds after Start. Find the cafe door by listening.',
      titleKeys: 'Keys: W / ↑ forward · S / ↓ back · A D / ← → turn · Space give up · Enter start',
      loadingStreet: 'Loading the street...',
      introEyebrow: 'GET READY · LISTEN FOR THE BELL',
      introWarn: 'Headphones on. The screen will go dark in a moment. Follow the cafe bell to the door.',
      introControls: 'W / ↑ forward · S / ↓ back · A D / ← → turn · Space give up · 45 s limit',
      introLights: 'Lights out in',
      secondsShort: 's',
      touchGiveUp: 'Give up',
      touchLeft: 'Turn left',
      touchRight: 'Turn right',
      touchForward: 'Move forward',
      touchBack: 'Move back',
      appLabel: 'Walking in the dark. W or Up Arrow: forward. S or Down Arrow: back. A or Left Arrow: turn left. D or Right Arrow: turn right. Space: give up.',
      liveWarn: 'The screen will go black in a few seconds. Walk to the cafe door by listening.',
      liveLightsOut: 'Lights out!',
      liveArrived: 'You arrived at the cafe!',
      liveGaveUp: 'You gave up. Round over.',
      liveTimeUp: "Time's up. Time limit reached.",
      resultEyebrow: 'ROUND OVER',
      arrivedTitle: 'You found the cafe!',
      notArrivedTitle: 'You did not reach the cafe',
      labelArrived: 'Arrived',
      labelTime: 'Time',
      labelLength: 'Path length',
      labelStraight: 'Straight line',
      labelBumps: 'Bumps',
      labelNear: 'Near misses',
      yes: 'Yes',
      no: 'No',
      none: 'none',
      playAgain: 'Play again',
      sameStreet: 'Same street',
      resultHint: 'Enter: Play again (next seed)',
      reasonArrived: 'Arrived',
      reasonGaveUp: 'Gave up',
      reasonTime: 'Time limit reached',
      reasonLabel: 'Ended by',
      tagBumped: 'Bumped',
      tagBump: 'Bump',
      tagAvoided: 'Avoided',
      markerStart: 'Start',
      markerDoor: 'Cafe door',
      nameCrate: 'crate',
      nameBicycle: 'bicycle',
      nameBollard: 'bollard',
      nameBin: 'bin',
      nameWall: 'wall',
      nameVending: 'vending machine',
      nameTraffic: 'traffic light',
      soundView: 'Sound view',
      listeningText: 'Listening... follow the bell',
      darkKeyHint: 'W/↑ move · A D turn · V sound view · Space give up',
      timeLeft: 'Time left',
      labelDoorWas: 'Door was',
      labelStillToGo: 'Still to go',
      srcBell: 'Cafe bell',
      srcTraffic: 'Traffic light',
      srcVending: 'Vending machine',
      srcDrip: 'Drip',
      leftEar: 'Left ear',
      rightEar: 'Right ear',
      matPuddle: 'puddle',
      matGrate: 'grate',
      matWood: 'wood',
      matAsphalt: 'asphalt',
      noSound: 'No sound: the browser did not start audio. Tap or press a key. If it stays silent, try another browser.',
      titleKeysTouch: 'Hold ◀ ▶ to turn and ▲ ▼ to walk. The Give up button ends the round.',
      introControlsTouch: 'Hold ◀ ▶ to turn, ▲ ▼ to walk · 45 s limit',
      darkKeyHintTouch: 'Hold ◀ ▶ turn · ▲ ▼ walk',
      resultHintTouch: 'Tap Play again for the next street',
      appLabelTouch: 'Walking in the dark. Hold Turn left, Turn right, Move forward or Move back. The Give up button ends the round.'
    },
    ko: {
      title: 'Lights Out, Ears On',
      start: '시작',
      eyebrow: '비 갠 뒤 · 네온 골목',
      tagline: '곧 불이 꺼집니다. 소리만 듣고 카페 문을 찾아가세요.',
      titleBlackoutNote: '이어폰을 끼세요. 시작을 누른 후 몇 초 뒤 화면이 어두워집니다. 소리를 듣고 카페 문을 찾아가세요.',
      titleKeys: '키: W / ↑ 앞으로 · S / ↓ 뒤로 · A D / ← → 회전 · Space 포기 · Enter 시작',
      loadingStreet: '거리를 불러오는 중...',
      introEyebrow: '준비하세요 · 종소리에 귀를 기울이세요',
      introWarn: '이어폰을 끼세요. 잠시 후 화면이 완전히 어두워집니다. 카페 종소리를 따라 문을 찾아가세요.',
      introControls: 'W / ↑ 앞으로 · S / ↓ 뒤로 · A D / ← → 회전 · Space 포기 · 제한시간 45초',
      introLights: '불 꺼지기까지',
      secondsShort: '초',
      touchGiveUp: '포기',
      touchLeft: '왼쪽으로 회전',
      touchRight: '오른쪽으로 회전',
      touchForward: '앞으로 이동',
      touchBack: '뒤로 이동',
      appLabel: '어두운 거리 걷기. W 또는 위쪽 화살표: 앞으로. S 또는 아래쪽 화살표: 뒤로. A 또는 왼쪽 화살표: 왼쪽 회전. D 또는 오른쪽 화살표: 오른쪽 회전. Space: 포기.',
      liveWarn: '몇 초 후 화면이 완전히 어두워집니다. 카페 문으로 걸어가며 소리에 귀를 기울이세요.',
      liveLightsOut: '불이 꺼졌습니다!',
      liveArrived: '카페에 도착했습니다!',
      liveGaveUp: '포기했습니다. 라운드가 끝났습니다.',
      liveTimeUp: '시간이 끝났습니다. 제한시간을 초과했습니다.',
      resultEyebrow: '라운드 종료',
      arrivedTitle: '카페에 도착했습니다!',
      notArrivedTitle: '카페에 도착하지 못했습니다',
      labelArrived: '도착 여부',
      labelTime: '시간',
      labelLength: '걸은 거리',
      labelStraight: '직선 거리',
      labelBumps: '부딪힘',
      labelNear: '가까이 피함',
      yes: '예',
      no: '아니요',
      none: '없음',
      playAgain: '다시 하기',
      sameStreet: '같은 길',
      resultHint: 'Enter: 다시 하기 (다음 시드)',
      reasonArrived: '도착',
      reasonGaveUp: '포기',
      reasonTime: '시간 초과',
      reasonLabel: '종료 사유',
      tagBumped: '부딪힘',
      tagBump: '부딪힘',
      tagAvoided: '피함',
      markerStart: '출발',
      markerDoor: '카페 문',
      nameCrate: '나무 상자',
      nameBicycle: '자전거',
      nameBollard: '차단봉',
      nameBin: '쓰레기통',
      nameWall: '벽',
      nameVending: '자판기',
      nameTraffic: '신호등',
      soundView: '소리 보기',
      listeningText: '듣고 있어요... 종소리를 따라가세요',
      darkKeyHint: 'W/↑ 이동 · A D 회전 · V 소리 보기 · Space 포기',
      timeLeft: '남은 시간',
      labelDoorWas: '출발 시 문까지',
      labelStillToGo: '남은 거리',
      srcBell: '카페 종',
      srcTraffic: '신호등',
      srcVending: '자판기',
      srcDrip: '물방울',
      leftEar: '왼쪽 귀',
      rightEar: '오른쪽 귀',
      matPuddle: '웅덩이',
      matGrate: '배수구',
      matWood: '나무',
      matAsphalt: '아스팔트',
      noSound: '소리가 나지 않습니다. 브라우저가 오디오를 켜지 못했습니다. 화면을 누르거나 키를 눌러 주세요. 그래도 안 되면 다른 브라우저를 써 주세요.',
      titleKeysTouch: '◀ ▶를 누르고 있으면 회전, ▲ ▼는 이동합니다. 포기 단추를 누르면 끝납니다.',
      introControlsTouch: '◀ ▶ 회전, ▲ ▼ 이동 (누르고 있기) · 제한시간 45초',
      darkKeyHintTouch: '길게 ◀ ▶ 회전 · ▲ ▼ 이동',
      resultHintTouch: '다시 하기를 누르면 다음 거리입니다',
      appLabelTouch: '어두운 거리 걷기. 왼쪽으로 회전, 오른쪽으로 회전, 앞으로 이동, 뒤로 이동 단추를 누르고 있으세요. 포기 단추를 누르면 끝납니다.'
    }
  };

  function queryParam(name) {
    if (typeof location === 'undefined' || !location.search) return null;
    var parts = location.search.replace(/^\?/, '').split('&');
    for (var i = 0; i < parts.length; i++) {
      var pair = parts[i].split('=');
      if (decodeURIComponent(pair[0] || '') === name) {
        return decodeURIComponent(pair.slice(1).join('=') || '');
      }
    }
    return null;
  }

  function detectLang() {
    var override = queryParam('lang');
    if (override === 'en' || override === 'ko') return override;
    var nav = (typeof navigator !== 'undefined' && navigator.language) || 'en';
    return String(nav).toLowerCase().indexOf('ko') === 0 ? 'ko' : 'en';
  }

  var lang = detectLang();

  root.LOSI18n = {
    lang: lang,
    strings: strings,
    queryParam: queryParam,
    t: function (key) {
      if (strings[lang] && Object.prototype.hasOwnProperty.call(strings[lang], key)) {
        return strings[lang][key];
      }
      return strings.en[key] || key;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);

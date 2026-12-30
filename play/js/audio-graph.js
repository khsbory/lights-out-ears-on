/* Web Audio graph construction for Lights Out Street (called once when AudioContext is created). */
(function (root) {
  'use strict';

  function makePanner(ctx, refDist, rolloff) {
    var p = ctx.createPanner();
    p.panningModel = 'HRTF';
    p.distanceModel = 'inverse';
    p.refDistance = refDist || 1;
    p.rolloffFactor = rolloff === undefined ? 1 : rolloff;
    p.maxDistance = 10000;
    p.coneInnerAngle = 360;
    p.coneOuterAngle = 360;
    p.coneOuterGain = 1;
    return p;
  }

  function build(ctx) {
    var o = {}, now = ctx.currentTime;
    o.master = ctx.createGain();
    o.master.gain.value = 0.9;
    o.limiter = ctx.createDynamicsCompressor();
    o.limiter.threshold.value = -7;
    o.limiter.knee.value = 0;
    o.limiter.ratio.value = 20;
    o.limiter.attack.value = 0.003;
    o.limiter.release.value = 0.14;
    o.master.connect(o.limiter);
    o.limiter.connect(ctx.destination);

    o.noiseBuf = root.LOSSfx.makeNoiseBuffer(ctx, 2.0);
    o.rainBuf = root.LOSSfx.makeRainBuffer(ctx, 8.0);

    // Chime: chime -> distance high-shelf -> behind low-pass + gain -> HRTF panner -> ear gains -> master. Stays dry (no reverb).
    o.chimeBus = ctx.createGain(); o.chimeBus.gain.value = 1;
    o.chimeHighShelf = ctx.createBiquadFilter(); o.chimeHighShelf.type = 'highshelf';
    o.chimeHighShelf.frequency.value = 2500; o.chimeHighShelf.gain.value = 0;
    o.chimeLP = ctx.createBiquadFilter(); o.chimeLP.type = 'lowpass'; o.chimeLP.frequency.value = 18000; o.chimeLP.Q.value = 0.5;
    o.chimeBehindGain = ctx.createGain(); o.chimeBehindGain.gain.value = 1;
    o.chimePanner = makePanner(ctx, 1, 1);
    o.chimeSplit = ctx.createChannelSplitter(2);
    o.earGainL = ctx.createGain(); o.earGainL.gain.value = 1;
    o.earGainR = ctx.createGain(); o.earGainR.gain.value = 1;
    o.chimeMerge = ctx.createChannelMerger(2);
    o.chimeBus.connect(o.chimeHighShelf); o.chimeHighShelf.connect(o.chimeLP); o.chimeLP.connect(o.chimeBehindGain); o.chimeBehindGain.connect(o.chimePanner);
    o.chimePanner.connect(o.chimeSplit);
    o.chimeSplit.connect(o.earGainL, 0, 0); o.chimeSplit.connect(o.earGainR, 1, 0);
    o.earGainL.connect(o.chimeMerge, 0, 0); o.earGainR.connect(o.chimeMerge, 0, 1);
    o.chimeMerge.connect(o.master);

    // Real-graph measurement tap right after panner + ear gains: chime channel ONLY (no rain, bumps or landmarks).
    o.earsSplitter = ctx.createChannelSplitter(2);
    o.earsAnalyserL = ctx.createAnalyser(); o.earsAnalyserL.fftSize = 32768;
    o.earsAnalyserR = ctx.createAnalyser(); o.earsAnalyserR.fftSize = 32768;
    o.earsAnalyserL.channelCount = 1; o.earsAnalyserL.channelCountMode = 'explicit';
    o.earsAnalyserR.channelCount = 1; o.earsAnalyserR.channelCountMode = 'explicit';
    o.earsSink = ctx.createGain(); o.earsSink.gain.value = 0;
    o.chimeMerge.connect(o.earsSplitter);
    o.earsSplitter.connect(o.earsAnalyserL, 0, 0);
    o.earsSplitter.connect(o.earsAnalyserR, 1, 0);
    o.earsAnalyserL.connect(o.earsSink); o.earsAnalyserR.connect(o.earsSink);
    o.earsSink.connect(o.master);

    // Room acoustics: footsteps, bumps and step echo feed convolver + early reflections. Chime never connects here.
    o.roomBus = ctx.createGain(); o.roomBus.gain.value = 1;
    o.convolver = ctx.createConvolver();
    o.convolver.buffer = root.LOSSfx.makeImpulse(ctx, 1.25);
    o.wetGain = ctx.createGain(); o.wetGain.gain.value = 0.05;
    o.roomBus.connect(o.convolver); o.convolver.connect(o.wetGain); o.wetGain.connect(o.master);

    o.earlyDelay = ctx.createDelay(0.25); o.earlyDelay.delayTime.value = 0.02;
    o.earlyGain = ctx.createGain(); o.earlyGain.gain.value = 0.03;
    o.roomBus.connect(o.earlyDelay); o.earlyDelay.connect(o.earlyGain); o.earlyGain.connect(o.master);

    o.stepBus = ctx.createGain(); o.stepBus.gain.value = 0.55;
    o.stepBus.connect(o.master); o.stepBus.connect(o.roomBus);
    o.bumpBus = ctx.createGain(); o.bumpBus.gain.value = 0.8;
    o.bumpBus.connect(o.master); o.bumpBus.connect(o.roomBus);

    // Click-like echo of footsteps (slapback loop) fed into the convolver via roomBus.
    o.echoDelay = ctx.createDelay(1.0); o.echoDelay.delayTime.value = 0.078;
    o.echoFilter = ctx.createBiquadFilter(); o.echoFilter.type = 'bandpass'; o.echoFilter.frequency.value = 1450; o.echoFilter.Q.value = 2.0;
    o.echoSend = ctx.createGain(); o.echoSend.gain.value = 0.6;
    o.echoFb = ctx.createGain(); o.echoFb.gain.value = 0.32;
    o.echoDry = ctx.createGain(); o.echoDry.gain.value = 0.15;
    o.stepBus.connect(o.echoDelay); o.echoDelay.connect(o.echoFilter); o.echoFilter.connect(o.echoSend);
    o.echoSend.connect(o.roomBus); o.echoSend.connect(o.echoFb); o.echoFb.connect(o.echoDelay); o.echoSend.connect(o.echoDry); o.echoDry.connect(o.master);

    // Fixed street landmarks share streetBus: silent (gain exactly 0) on title and result, active only in intro/dark.
    o.streetBus = ctx.createGain(); o.streetBus.gain.value = 0; o.streetBus.connect(o.master);
    o.tlPanner = makePanner(ctx, 1, 1.5); o.tlPanner.connect(o.streetBus);
    o.tlBus = ctx.createGain(); o.tlBus.gain.value = 0.6; o.tlBus.connect(o.tlPanner);

    o.vendPanner = makePanner(ctx, 1, 1.5); o.vendPanner.connect(o.streetBus);
    o.vendGain = ctx.createGain(); o.vendGain.gain.value = 0.14;
    var vendLP = ctx.createBiquadFilter(); vendLP.type = 'lowpass'; vendLP.frequency.value = 360;
    o.vendGain.connect(vendLP); vendLP.connect(o.vendPanner);
    [[120, 0.55], [240, 0.26], [360, 0.08]].forEach(function (pair) {
      var osc = ctx.createOscillator(), g = ctx.createGain();
      osc.type = 'sine'; osc.frequency.value = pair[0]; g.gain.value = pair[1];
      osc.connect(g); g.connect(o.vendGain); osc.start();
    });

    o.dripPanner = makePanner(ctx, 1, 1.5); o.dripPanner.connect(o.streetBus);
    o.dripBus = ctx.createGain(); o.dripBus.gain.value = 0.65; o.dripBus.connect(o.dripPanner);

    // Rich rain ambience from context start through title, round and result; not panned and never on chime bus.
    var rainSrc = ctx.createBufferSource(); rainSrc.buffer = o.rainBuf; rainSrc.loop = true;
    var rainLP = ctx.createBiquadFilter(); rainLP.type = 'lowpass'; rainLP.frequency.value = 7200; rainLP.Q.value = 0.5;
    var rainHP = ctx.createBiquadFilter(); rainHP.type = 'highpass'; rainHP.frequency.value = 160;
    o.rainGain = ctx.createGain(); o.rainGain.gain.value = 0;
    o.rainGain.gain.setValueAtTime(0, now);
    o.rainGain.gain.linearRampToValueAtTime(0.038, now + 0.6);
    rainSrc.connect(rainHP); rainHP.connect(rainLP); rainLP.connect(o.rainGain); o.rainGain.connect(o.master);
    rainSrc.start();

    return o;
  }

  root.LOSAudioGraph = { build: build };
})(typeof window !== 'undefined' ? window : globalThis);
